/**
 * Omni API — Cloudflare Worker
 * Garde les secrets (Notion, iCloud) côté serveur et sert l'app GitHub Pages.
 *
 * Secrets (wrangler secret put / GitHub Actions) :
 *   OMNI_KEY            clé d'accès de l'app (openssl rand -hex 32)
 *   NOTION_TOKEN         jeton d'intégration interne Notion
 *   NOTION_SPORT_DB      id de la base « Journal des séances »
 *   NOTION_COURS_DB      id de la base « Cours & fiches de révision »
 *   ICLOUD_USER          identifiant Apple (e-mail)
 *   ICLOUD_APP_PASSWORD  mot de passe pour app (appleid.apple.com)
 * Variables (wrangler.toml) : ALLOWED_ORIGIN
 * Liaison KV : OMNI
 */

const LISTS = ['notes', 'tasks', 'docs', 'prefs'];
const MAX_FILE = 20 * 1024 * 1024; // 20 Mo (limite KV : 25 Mio)
const NOTION_WRITABLE = { 'Fait': 'checkbox', 'Pas du jour': 'number', 'Tapis (min)': 'number', 'Ressenti': 'select', 'Révision': 'select' };
const CALDAV = 'https://caldav.icloud.com';

class HttpError extends Error {
  constructor(status, code, detail) { super(code); this.status = status; this.code = code; this.detail = detail; }
}

export default {
  async fetch(req, env) {
    const url = new URL(req.url);
    const cors = corsHeaders(req, env);
    if (req.method === 'OPTIONS') return new Response(null, { status: 204, headers: cors });
    try {
      if (!(await authorized(req, env))) throw new HttpError(401, 'unauthorized');
      const res = await route(req, env, url);
      const h = new Headers(res.headers);
      for (const [k, v] of Object.entries(cors)) h.set(k, v);
      h.set('Cache-Control', h.get('Cache-Control') || 'no-store');
      return new Response(res.body, { status: res.status, headers: h });
    } catch (e) {
      const status = e instanceof HttpError ? e.status : 500;
      const code = e instanceof HttpError ? e.code : 'server_error';
      if (status >= 500) console.error(code, e.detail || e.message);
      return json({ error: code, detail: e.detail || undefined }, status, cors);
    }
  },
};

/* ---------------- sécurité ---------------- */

function corsHeaders(req, env) {
  const allowed = String(env.ALLOWED_ORIGIN || '').split(',').map(s => s.trim()).filter(Boolean);
  const origin = req.headers.get('Origin') || '';
  return {
    'Access-Control-Allow-Origin': allowed.includes(origin) ? origin : (allowed[0] || 'null'),
    'Access-Control-Allow-Methods': 'GET, POST, PUT, PATCH, DELETE, OPTIONS',
    'Access-Control-Allow-Headers': 'Authorization, Content-Type, X-File-Name',
    'Access-Control-Max-Age': '86400',
    'Vary': 'Origin',
  };
}

async function sha256(s) {
  return new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(s)));
}

async function authorized(req, env) {
  if (!env.OMNI_KEY || env.OMNI_KEY.length < 20) throw new HttpError(500, 'omni_key_missing');
  const m = /^Bearer\s+(.+)$/.exec(req.headers.get('Authorization') || '');
  if (!m) return false;
  const [a, b] = await Promise.all([sha256(m[1].trim()), sha256(env.OMNI_KEY)]);
  return crypto.subtle.timingSafeEqual(a, b);
}

/* ---------------- routes ---------------- */

async function route(req, env, url) {
  const p = url.pathname.replace(/\/+$/, '');
  const M = req.method;
  let m;

  if (p === '/api/health') return json({
    ok: true,
    notion: Boolean(env.NOTION_TOKEN && env.NOTION_SPORT_DB),
    icloud: Boolean(env.ICLOUD_USER && env.ICLOUD_APP_PASSWORD),
    storage: Boolean(env.OMNI),
  });

  // Stockage privé (notes, tâches, documents, réglages)
  if (p === '/api/store' && M === 'GET') {
    const out = {};
    await Promise.all(LISTS.map(async l => { out[l] = await readList(env, l); }));
    return json(out);
  }
  if ((m = /^\/api\/store\/(\w+)\/([\w-]{1,64})$/.exec(p))) {
    const [, list, id] = m;
    if (!LISTS.includes(list)) throw new HttpError(404, 'unknown_list');
    if (M === 'PUT') {
      const item = await req.json();
      if (!item || typeof item !== 'object' || Array.isArray(item)) throw new HttpError(400, 'bad_item');
      const body = JSON.stringify(item);
      if (body.length > 200_000) throw new HttpError(413, 'item_too_large');
      const arr = await readList(env, list);
      const next = { ...item, id, updated: Date.now() };
      const i = arr.findIndex(x => x.id === id);
      if (i < 0) arr.push(next); else arr[i] = next;
      await env.OMNI.put('list:' + list, JSON.stringify(arr));
      return json(next);
    }
    if (M === 'DELETE') {
      const arr = (await readList(env, list)).filter(x => x.id !== id);
      await env.OMNI.put('list:' + list, JSON.stringify(arr));
      return json({ ok: true });
    }
  }

  // Fichiers du coffre (KV privé, jamais public)
  if (p === '/api/files' && M === 'POST') {
    const type = (req.headers.get('Content-Type') || '').split(';')[0];
    if (!/^(image\/(jpeg|png|webp|gif)|application\/pdf)$/.test(type)) throw new HttpError(415, 'unsupported_type');
    const buf = await req.arrayBuffer();
    if (!buf.byteLength) throw new HttpError(400, 'empty_file');
    if (buf.byteLength > MAX_FILE) throw new HttpError(413, 'file_too_large');
    const key = crypto.randomUUID();
    const name = decodeURIComponent(req.headers.get('X-File-Name') || 'document').slice(0, 120);
    await env.OMNI.put('file:' + key, buf, { metadata: { type, name, size: buf.byteLength } });
    return json({ key, type, size: buf.byteLength });
  }
  if ((m = /^\/api\/files\/([0-9a-f-]{36})$/.exec(p))) {
    if (M === 'GET') {
      const { value, metadata } = await env.OMNI.getWithMetadata('file:' + m[1], { type: 'stream' });
      if (!value) throw new HttpError(404, 'not_found');
      return new Response(value, { headers: { 'Content-Type': metadata?.type || 'application/octet-stream', 'Cache-Control': 'private, max-age=86400' } });
    }
    if (M === 'DELETE') { await env.OMNI.delete('file:' + m[1]); return json({ ok: true }); }
  }

  // Notion
  if (p === '/api/notion/sport' && M === 'GET') return json(await notionQuery(env, env.NOTION_SPORT_DB));
  if (p === '/api/notion/cours' && M === 'GET') return json(await notionQuery(env, env.NOTION_COURS_DB));
  if (p === '/api/notion/search' && M === 'GET') {
    const q = (url.searchParams.get('q') || '').slice(0, 100);
    if (!q) return json([]);
    const r = await notion(env, '/search', 'POST', { query: q, page_size: 10 });
    return json(r.results.map(x => ({ id: x.id, url: x.url, type: x.object, title: titleOf(x) })));
  }
  if ((m = /^\/api\/notion\/pages\/([0-9a-f-]{32,36})$/.exec(p)) && M === 'PATCH') {
    const { props } = await req.json();
    const properties = {};
    for (const [k, v] of Object.entries(props || {})) {
      const t = NOTION_WRITABLE[k];
      if (!t) throw new HttpError(400, 'property_not_allowed', k);
      if (t === 'checkbox') properties[k] = { checkbox: Boolean(v) };
      if (t === 'number') properties[k] = { number: v === null || v === '' ? null : Number(v) };
      if (t === 'select') properties[k] = { select: v ? { name: String(v) } : null };
    }
    await notion(env, '/pages/' + m[1], 'PATCH', { properties });
    return json({ ok: true });
  }

  // Calendrier iCloud (CalDAV)
  if (p === '/api/calendar/calendars' && M === 'GET') return json((await calendars(env)).map(({ url, name, color }) => ({ url, name, color })));
  if (p === '/api/calendar/events' && M === 'GET') {
    const start = new Date(url.searchParams.get('start')), end = new Date(url.searchParams.get('end'));
    if (isNaN(start) || isNaN(end) || end <= start || end - start > 62 * 864e5) throw new HttpError(400, 'bad_range');
    return json(await events(env, start, end));
  }
  if (p === '/api/calendar/events' && M === 'POST') return json(await createEvent(env, await req.json()));
  if (p === '/api/calendar/events' && M === 'DELETE') return json(await deleteEvent(env, url.searchParams.get('href')));

  // Widget iPhone : un seul appel, données compactes
  if (p === '/api/widget' && M === 'GET') return json(await widget(env));

  throw new HttpError(404, 'not_found');
}

async function readList(env, list) {
  const v = await env.OMNI.get('list:' + list, { type: 'json' });
  return Array.isArray(v) ? v : [];
}

/* ---------------- Notion ---------------- */

async function notion(env, path, method = 'GET', body) {
  if (!env.NOTION_TOKEN) throw new HttpError(503, 'notion_not_configured');
  const r = await fetch('https://api.notion.com/v1' + path, {
    method,
    headers: { 'Authorization': 'Bearer ' + env.NOTION_TOKEN, 'Notion-Version': '2022-06-28', 'Content-Type': 'application/json' },
    body: body ? JSON.stringify(body) : undefined,
  });
  const j = await r.json().catch(() => ({}));
  if (r.status === 401) throw new HttpError(502, 'notion_bad_token');
  if (r.status === 404) throw new HttpError(502, 'notion_not_shared', 'Partage la base avec ton intégration Notion');
  if (!r.ok) throw new HttpError(502, 'notion_error', j.message);
  return j;
}

function plain(p) {
  switch (p?.type) {
    case 'title': return p.title.map(t => t.plain_text).join('');
    case 'rich_text': return p.rich_text.map(t => t.plain_text).join('');
    case 'number': return p.number;
    case 'select': return p.select?.name ?? null;
    case 'status': return p.status?.name ?? null;
    case 'multi_select': return p.multi_select.map(s => s.name);
    case 'checkbox': return p.checkbox;
    case 'date': return p.date?.start ?? null;
    case 'formula': return p.formula?.[p.formula.type] ?? null;
    case 'url': return p.url;
    default: return null;
  }
}

function titleOf(page) {
  if (page.object === 'database') return (page.title || []).map(t => t.plain_text).join('') || 'Base sans titre';
  const t = Object.values(page.properties || {}).find(p => p.type === 'title');
  return t ? plain(t) || 'Sans titre' : 'Sans titre';
}

async function notionQuery(env, db) {
  if (!db) throw new HttpError(503, 'notion_not_configured');
  const rows = [];
  let cursor;
  for (let i = 0; i < 5; i++) {
    const r = await notion(env, `/databases/${db}/query`, 'POST', { page_size: 100, ...(cursor ? { start_cursor: cursor } : {}) });
    for (const pg of r.results) {
      const row = { id: pg.id, url: pg.url };
      for (const [k, v] of Object.entries(pg.properties)) row[k] = plain(v);
      rows.push(row);
    }
    if (!r.has_more) break;
    cursor = r.next_cursor;
  }
  return rows;
}

/* ---------------- iCloud CalDAV ---------------- */

function davAuth(env) {
  if (!env.ICLOUD_USER || !env.ICLOUD_APP_PASSWORD) throw new HttpError(503, 'icloud_not_configured');
  return 'Basic ' + btoa(`${env.ICLOUD_USER}:${env.ICLOUD_APP_PASSWORD}`);
}

async function dav(env, url, method, body, depth, extra = {}) {
  const r = await fetch(url, {
    method,
    headers: { 'Authorization': davAuth(env), 'Content-Type': 'application/xml; charset=utf-8', ...(depth != null ? { 'Depth': String(depth) } : {}), ...extra },
    body,
  });
  if (r.status === 401 || r.status === 403) throw new HttpError(502, 'icloud_auth', 'Vérifie ton identifiant Apple et ton mot de passe pour app');
  if (!r.ok && r.status !== 207) throw new HttpError(502, 'icloud_error', `${method} ${r.status}`);
  return r.text();
}

const decodeXml = s => s.replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, '$1')
  .replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&apos;/g, "'")
  .replace(/&#(\d+);/g, (_, n) => String.fromCodePoint(+n)).replace(/&#x([0-9a-f]+);/gi, (_, n) => String.fromCodePoint(parseInt(n, 16)))
  .replace(/&amp;/g, '&');
const tag = (xml, name) => {
  const m = new RegExp(`<(?:[\\w-]+:)?${name}(?:\\s[^>]*)?>([\\s\\S]*?)</(?:[\\w-]+:)?${name}>`, 'i').exec(xml);
  return m ? m[1] : null;
};
const responses = xml => xml.match(/<(?:[\w-]+:)?response(?:\s[^>]*)?>[\s\S]*?<\/(?:[\w-]+:)?response>/gi) || [];
const hrefIn = s => { const h = s && tag(s, 'href'); return h ? decodeXml(h.trim()) : null; };

async function calendarHome(env) {
  const cached = await env.OMNI.get('cal:home');
  if (cached) return cached;
  const x1 = await dav(env, CALDAV + '/', 'PROPFIND',
    '<?xml version="1.0" encoding="utf-8"?><d:propfind xmlns:d="DAV:"><d:prop><d:current-user-principal/></d:prop></d:propfind>', 0);
  const principal = hrefIn(tag(x1, 'current-user-principal'));
  if (!principal) throw new HttpError(502, 'icloud_error', 'principal introuvable');
  const x2 = await dav(env, new URL(principal, CALDAV).href, 'PROPFIND',
    '<?xml version="1.0" encoding="utf-8"?><d:propfind xmlns:d="DAV:" xmlns:c="urn:ietf:params:xml:ns:caldav"><d:prop><c:calendar-home-set/></d:prop></d:propfind>', 0);
  const homeHref = hrefIn(tag(x2, 'calendar-home-set'));
  if (!homeHref) throw new HttpError(502, 'icloud_error', 'calendar-home-set introuvable');
  const home = new URL(homeHref, CALDAV).href;
  await env.OMNI.put('cal:home', home, { expirationTtl: 7 * 86400 });
  return home;
}

async function calendars(env, fresh = false) {
  if (!fresh) {
    const c = await env.OMNI.get('cal:list', { type: 'json' });
    if (c) return c;
  }
  const home = await calendarHome(env);
  const xml = await dav(env, home, 'PROPFIND',
    '<?xml version="1.0" encoding="utf-8"?><d:propfind xmlns:d="DAV:" xmlns:c="urn:ietf:params:xml:ns:caldav" xmlns:a="http://apple.com/ns/ical/"><d:prop><d:displayname/><d:resourcetype/><a:calendar-color/><c:supported-calendar-component-set/></d:prop></d:propfind>', 1);
  const list = [];
  for (const r of responses(xml)) {
    const rt = tag(r, 'resourcetype') || '';
    if (!/<(?:[\w-]+:)?calendar[\s/>]/i.test(rt)) continue;
    const comps = tag(r, 'supported-calendar-component-set');
    if (comps && !/VEVENT/i.test(comps)) continue;
    const href = hrefIn(r);
    if (!href) continue;
    const color = (tag(r, 'calendar-color') || '').trim().slice(0, 7);
    list.push({ url: new URL(href, home).href, name: decodeXml(tag(r, 'displayname') || 'Calendrier').trim(), color: /^#[0-9a-f]{6}$/i.test(color) ? color : null });
  }
  await env.OMNI.put('cal:list', JSON.stringify(list), { expirationTtl: 6 * 3600 });
  return list;
}

const utcStamp = d => d.toISOString().replace(/[-:]/g, '').replace(/\.\d{3}/, '');

async function events(env, start, end) {
  const cals = await calendars(env);
  const S = utcStamp(start), E = utcStamp(end);
  const body = `<?xml version="1.0" encoding="utf-8"?><c:calendar-query xmlns:d="DAV:" xmlns:c="urn:ietf:params:xml:ns:caldav"><d:prop><d:getetag/><c:calendar-data><c:expand start="${S}" end="${E}"/></c:calendar-data></d:prop><c:filter><c:comp-filter name="VCALENDAR"><c:comp-filter name="VEVENT"><c:time-range start="${S}" end="${E}"/></c:comp-filter></c:comp-filter></c:filter></c:calendar-query>`;
  const out = [];
  await Promise.all(cals.map(async cal => {
    let xml;
    try { xml = await dav(env, cal.url, 'REPORT', body, 1); } catch (e) { return; }
    for (const r of responses(xml)) {
      const data = tag(r, 'calendar-data');
      if (!data) continue;
      for (const ev of parseIcs(decodeXml(data))) {
        out.push({ ...ev, href: new URL(hrefIn(r), cal.url).href, calendar: cal.name, color: cal.color });
      }
    }
  }));
  return out.filter(e => new Date(e.end) > start && new Date(e.start) < end).sort((a, b) => a.start.localeCompare(b.start));
}

function parseIcs(text) {
  const lines = text.replace(/\r\n[ \t]/g, '').replace(/\n[ \t]/g, '').split(/\r?\n/);
  const evs = [];
  let cur = null, depth = 0;
  for (const line of lines) {
    if (line === 'BEGIN:VEVENT') { cur = {}; depth = 0; continue; }
    if (!cur) continue;
    if (/^BEGIN:/.test(line)) { depth++; continue; }      // VALARM…
    if (/^END:/.test(line) && line !== 'END:VEVENT') { depth--; continue; }
    if (line === 'END:VEVENT') { evs.push(cur); cur = null; continue; }
    if (depth > 0) continue;
    const i = line.indexOf(':');
    if (i < 0) continue;
    const [name, ...params] = line.slice(0, i).split(';');
    cur[name.toUpperCase()] = { value: line.slice(i + 1), params: Object.fromEntries(params.map(x => x.split('='))) };
  }
  const unesc = s => (s || '').replace(/\\n/gi, '\n').replace(/\\([,;\\])/g, '$1');
  return evs.filter(e => e.DTSTART && e.STATUS?.value !== 'CANCELLED').map(e => {
    const s = icsDate(e.DTSTART);
    let en = e.DTEND ? icsDate(e.DTEND) : null;
    if (!en) en = { iso: new Date(new Date(s.iso).getTime() + (s.allDay ? 864e5 : 36e5)).toISOString(), allDay: s.allDay };
    return {
      uid: e.UID?.value || crypto.randomUUID(),
      title: unesc(e.SUMMARY?.value) || 'Sans titre',
      location: unesc(e.LOCATION?.value),
      start: s.iso, end: en.iso, allDay: s.allDay,
      recurring: Boolean(e['RECURRENCE-ID'] || e.RRULE),
    };
  });
}

function icsDate(prop) {
  const v = prop.value;
  if (prop.params.VALUE === 'DATE' || /^\d{8}$/.test(v)) {
    return { iso: `${v.slice(0, 4)}-${v.slice(4, 6)}-${v.slice(6, 8)}`, allDay: true };
  }
  const m = /^(\d{4})(\d{2})(\d{2})T(\d{2})(\d{2})(\d{2})(Z?)$/.exec(v);
  if (!m) return { iso: new Date().toISOString(), allDay: false };
  const [, y, mo, d, h, mi, s, z] = m.map((x, i) => (i && i < 7 ? +x : x));
  if (z === 'Z') return { iso: new Date(Date.UTC(y, mo - 1, d, h, mi, s)).toISOString(), allDay: false };
  return { iso: zonedToUtc(y, mo, d, h, mi, s, prop.params.TZID || 'Europe/Paris').toISOString(), allDay: false };
}

function zonedToUtc(y, mo, d, h, mi, s, tz) {
  const guess = Date.UTC(y, mo - 1, d, h, mi, s);
  const off = t => {
    try {
      const p = Object.fromEntries(new Intl.DateTimeFormat('en-US', { timeZone: tz, hourCycle: 'h23', year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', second: '2-digit' }).formatToParts(new Date(t)).map(x => [x.type, x.value]));
      return Date.UTC(+p.year, +p.month - 1, +p.day, +p.hour, +p.minute, +p.second) - t;
    } catch { return 0; }
  };
  const first = guess - off(guess);
  return new Date(guess - off(first));
}

const icsEsc = s => String(s || '').replace(/\\/g, '\\\\').replace(/\n/g, '\\n').replace(/([,;])/g, '\\$1').slice(0, 500);

async function createEvent(env, ev) {
  const title = String(ev?.title || '').trim();
  if (!title) throw new HttpError(400, 'title_required');
  const cals = await calendars(env);
  const cal = cals.find(c => c.url === ev.calendar) || cals[0];
  if (!cal) throw new HttpError(502, 'no_calendar');
  const uid = crypto.randomUUID();
  let dt;
  if (ev.allDay) {
    const d = String(ev.date || '').replace(/-/g, '');
    if (!/^\d{8}$/.test(d)) throw new HttpError(400, 'bad_date');
    const next = new Date(Date.UTC(+d.slice(0, 4), +d.slice(4, 6) - 1, +d.slice(6, 8) + 1)).toISOString().slice(0, 10).replace(/-/g, '');
    dt = [`DTSTART;VALUE=DATE:${d}`, `DTEND;VALUE=DATE:${next}`];
  } else {
    const s = new Date(ev.start), e = new Date(ev.end || new Date(s.getTime() + 36e5));
    if (isNaN(s) || isNaN(e) || e <= s) throw new HttpError(400, 'bad_date');
    dt = [`DTSTART:${utcStamp(s)}`, `DTEND:${utcStamp(e)}`];
  }
  const ics = ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//Omni//FR', 'CALSCALE:GREGORIAN', 'BEGIN:VEVENT',
    `UID:${uid}`, `DTSTAMP:${utcStamp(new Date())}`, ...dt, `SUMMARY:${icsEsc(title)}`,
    ev.location ? `LOCATION:${icsEsc(ev.location)}` : null, 'END:VEVENT', 'END:VCALENDAR'].filter(Boolean).join('\r\n');
  const href = new URL(uid + '.ics', cal.url.endsWith('/') ? cal.url : cal.url + '/').href;
  await dav(env, href, 'PUT', ics, null, { 'Content-Type': 'text/calendar; charset=utf-8', 'If-None-Match': '*' });
  return { ok: true, href, uid };
}

async function deleteEvent(env, href) {
  const cals = await calendars(env);
  let target;
  try { target = new URL(href); } catch { throw new HttpError(400, 'bad_href'); }
  // Ne supprime que dans tes propres calendriers iCloud
  if (!cals.some(c => target.href.startsWith(c.url))) throw new HttpError(403, 'forbidden_href');
  await dav(env, target.href, 'DELETE', null, null);
  return { ok: true };
}

/* ---------------- widget ---------------- */

async function widget(env) {
  const now = new Date();
  const end = new Date(now.getTime() + 36 * 3600e3);
  const [ev, sport, tasks] = await Promise.allSettled([
    events(env, new Date(now.getTime() - 3 * 3600e3), end),
    notionQuery(env, env.NOTION_SPORT_DB),
    readList(env, 'tasks'),
  ]);
  const wd = new Intl.DateTimeFormat('en-US', { timeZone: 'Europe/Paris', weekday: 'short' }).format(now);
  const dow = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'].indexOf(wd) + 1;
  const row = sport.status === 'fulfilled' ? sport.value.find(r => String(r.Jour || '').trim().startsWith(dow + ' ')) : null;
  return {
    now: now.toISOString(),
    events: ev.status === 'fulfilled' ? ev.value.filter(e => new Date(e.end) > now).slice(0, 4).map(({ title, start, end, allDay, location }) => ({ title, start, end, allDay, location })) : null,
    sport: row ? { seance: row['Séance'], fait: Boolean(row.Fait), pas: row['Pas du jour'] ?? null } : null,
    tasks: tasks.status === 'fulfilled' ? tasks.value.filter(t => !t.done).slice(0, 4).map(t => t.text) : null,
  };
}

function json(data, status = 200, headers = {}) {
  return new Response(JSON.stringify(data), { status, headers: { 'Content-Type': 'application/json; charset=utf-8', ...headers } });
}
