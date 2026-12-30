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
 *   GMAIL_CLIENT_ID      OAuth Google (client « Application Web »)
 *   GMAIL_CLIENT_SECRET  OAuth Google
 *   IA_URL, IA_CLE, IA_MODELE, IA_FOURNISSEUR   facultatifs : autre moteur pour l'assistant (voir ia.js)
 * Variables (wrangler.toml) : ALLOWED_ORIGIN
 * Liaisons : OMNI (KV), LISTES, PONT et MAISON (Durable Objects), AI
 *
 * Accès : soit la clé OMNI_KEY, soit un jeton de session (« s.… ») obtenu par Face ID (passkey WebAuthn).
 * Notifications : Web Push (VAPID généré au premier usage et gardé dans KV), envoyées par le cron toutes les 5 min.
 */

import { iaRoute, IaErreur, sans } from './ia.js';
import { liensRoute, atelierVeille } from './liens.js';
import { Pont, pontBranche } from './pont.js';
import { coursRoute } from './cours.js';
import { googleRoute, ditLeSoir } from './google-maison.js';
import { ideeDuSoir } from './idee.js';
import { Maison, maisonBranche, maisonRoute, maisonTv } from './maison.js';
import { virgileDroit, virgilePermis, virgileTv } from './tv-virgile.js';
import { Listes, LISTES as LISTS, stock, cleServeur, premiereFois } from './listes.js';

const MAX_FILE = 20 * 1024 * 1024; // 20 Mo (limite KV : 25 Mio)
const NOTION_WRITABLE = { 'Fait': 'checkbox', 'Pas du jour': 'number', 'Tapis (min)': 'number', 'Ressenti': 'select', 'Révision': 'select' };
const CALDAV = 'https://caldav.icloud.com';

class HttpError extends Error {
  constructor(status, code, detail) { super(code); this.status = status; this.code = code; this.detail = detail; }
}

Pont.pousse = (env, m) => pushAll(env, m); // l'atelier a fini, même app fermée
export { Pont }; // Durable Object : la connexion de la machine de l'assistant
export { Maison }; // Durable Object : la connexion du PC de la maison
export { Listes }; // Durable Object : notes, tâches, documents, réglages, santé

export default {
  async fetch(req, env) {
    const url = new URL(req.url);
    if (url.pathname === '/api/pont') return pontBranche(req, env); // connexion de la machine : son propre mot de passe, et une réponse WebSocket à rendre telle quelle
    if (url.pathname === '/api/maison/pont') return maisonBranche(req, env); // connexion du PC de la maison : pareil
    const cors = url.pathname === '/api/tv' ? TV_CORS : TV_ORDRES.includes(url.pathname) ? TV_MAISON_CORS : corsHeaders(req, env);
    if (req.method === 'OPTIONS') return new Response(null, { status: 204, headers: cors });
    try {
      const chemin = url.pathname.replace(/\/+$/, ''), pub = PUBLIC_ROUTES.includes(chemin);
      // le widget a son propre jeton (« w.… »), qui n'ouvre que sa lecture à lui
      const wid = chemin === '/api/widget' && req.method === 'GET' && await jetonVaut(req, 'w', () => env.OMNI.get('widget:tok'));
      if (!pub && !wid && !(await authorized(req, env))) throw new HttpError(401, 'unauthorized');
      const res = pub ? await publicRoute(req, env, url) : await route(req, env, url);
      const h = new Headers(res.headers);
      h.set('X-Content-Type-Options', 'nosniff'); h.set('Referrer-Policy', 'no-referrer');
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
  async scheduled(event, env, ctx) {
    ctx.waitUntil(runNotifications(env).catch(e => console.error('cron', e.message)));
    ctx.waitUntil(voixDuSoir(env).catch(e => console.error('cron voix', e.message)));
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
  const tok = m[1].trim();
  if (tok.startsWith('s.')) return Boolean(await sessionOf(env, tok));
  const [a, b] = await Promise.all([sha256(tok), sha256(env.OMNI_KEY)]);
  return crypto.subtle.timingSafeEqual(a, b);
}
/* Un jeton à usage unique de fonction : « w.… » le widget, « h.… » la santé, « t.… » la TV. Le serveur n'en garde que l'empreinte SHA-256. */
async function jetonVaut(req, lettre, ref) {
  const m = /^Bearer\s+(([a-z])\.[\w-]{20,64})$/.exec(req.headers.get('Authorization') || '');
  if (!m || m[2] !== lettre) return false;
  const r = await ref(), a = enc.encode(hex(await sha256(m[1]))), b = enc.encode(r || '');
  return a.length === b.length && crypto.subtle.timingSafeEqual(a, b);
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
    gmail: Boolean(env.GMAIL_CLIENT_ID && env.GMAIL_CLIENT_SECRET),
    voice: Boolean(env.AI),
    // le même identifiant tant que c'est le même stockage : l'app sait qu'une nouvelle clé n'est pas un autre compte
    compte: hex((await hmac(await cleServeur(env, 'compte'), enc.encode('oryn'))).slice(0, 12)),
  });

  // Les connexions, essayées pour de vrai : un code par service, jamais un contenu
  if (p === '/api/connexions' && M === 'GET') {
    const essaie = async (pret, f) => { if (!pret) return { ok: false, code: 'non_configure' }; try { return { ok: true, ...await f() }; } catch (e) { return { ok: false, code: e.code || 'erreur' }; } };
    const [icloud, mail] = await Promise.all([
      essaie(env.ICLOUD_USER && env.ICLOUD_APP_PASSWORD, async () => { const L = await calendars(env, true); return { calendriers: L.length, ecriture: L.filter(c => !c.ro).length }; }),
      essaie(env.GMAIL_CLIENT_ID && env.GMAIL_CLIENT_SECRET, async () => { await gmail(env, '/profile'); return {}; }),
    ]);
    return json({ icloud, gmail: mail });
  }

  // Gmail
  if (p === '/api/gmail/status' && M === 'GET') {
    const [a, perdu] = await Promise.all([env.OMNI.get('gmail:auth', { type: 'json' }), env.OMNI.get('gmail:perdu', { type: 'json' })]);
    // projet : le numéro public du projet Google, pour ouvrir directement la bonne page de réglage
    return json({ configured: Boolean(env.GMAIL_CLIENT_ID && env.GMAIL_CLIENT_SECRET), connected: Boolean(a?.refresh), email: a?.email || null, projet: /^(\d{6,})-/.exec(env.GMAIL_CLIENT_ID || '')?.[1] || null, ...(perdu && !a?.refresh ? { perdu } : {}) });
  }
  if (p === '/api/gmail/auth' && M === 'POST') return json(await gmailAuthUrl(req, env, url));
  if (p === '/api/gmail' && M === 'DELETE') {
    const a = await env.OMNI.get('gmail:auth', { type: 'json' });
    if (a?.refresh) await fetch('https://oauth2.googleapis.com/revoke?token=' + encodeURIComponent(a.refresh), { method: 'POST' }).catch(() => {});
    await env.OMNI.delete('gmail:auth'); await env.OMNI.delete('gmail:at'); await env.OMNI.delete('gmail:perdu'); gmTok = null;
    return json({ ok: true });
  }
  if (p === '/api/gmail/messages' && M === 'GET') return json(await gmailList(env, url.searchParams.get('q') || 'in:inbox', Math.max(1, Math.min(30, +url.searchParams.get('n') || 15)), url.searchParams.get('page') || ''));
  if (p === '/api/gmail/batch' && M === 'POST') return json(await gmailBatch(env, await souple(req)));
  if (p === '/api/gmail/readall' && M === 'POST') return json(await gmailReadAll(env, await souple(req)));
  if (p === '/api/gmail/send' && M === 'POST') return json(await gmailSend(env, await souple(req)));
  if ((m = /^\/api\/gmail\/messages\/([0-9a-f]{8,32})$/.exec(p)) && M === 'GET') return json(await gmailRead(env, m[1]));
  if ((m = /^\/api\/gmail\/messages\/([0-9a-f]{8,32})\/(read|unread|archive|inbox|trash|untrash)$/.exec(p)) && M === 'POST') {
    return json(await gmailBatch(env, { ids: [m[1]], action: m[2] }));
  }

  // Assistant (page Holo) : passerelle IA, écoute, lecture de page
  if (p === '/api/ia' || p.startsWith('/api/ia/')) {
    try { const r = await iaRoute(p, M, url, env, () => body(req), json); if (r) return r; }
    catch (e) { if (e instanceof IaErreur) throw new HttpError(e.status, e.code, e.detail); throw e; }
  }

  // Santé (iPhone) : données envoyées par le raccourci iOS
  if (p === '/api/sante' && M === 'GET') {
    const days = await (await stock(env, 'sante')).json();
    return json({ days, hasToken: Boolean(await env.OMNI.get('sante:tok')) });
  }
  if (p === '/api/sante/token' && M === 'POST') {
    const tok = 'h.' + b64u(crypto.getRandomValues(new Uint8Array(24)));
    await env.OMNI.put('sante:tok', hex(await sha256(tok)));
    return json({ token: tok, endpoint: url.origin + '/api/sante/ingest' });
  }
  if (p === '/api/sante/token' && M === 'DELETE') { await env.OMNI.delete('sante:tok'); return json({ ok: true }); }

  // Stockage privé (notes, tâches, documents, réglages)
  if (p === '/api/store' && M === 'GET') return stock(env, 'tout');
  if ((m = /^\/api\/store\/(\w+)\/([\w-]{1,64})$/.exec(p))) {
    const [, list, id] = m;
    if (!LISTS.includes(list)) throw new HttpError(404, 'unknown_list');
    if (M === 'PUT') {
      const item = await body(req);
      if (JSON.stringify(item).length > 200_000) throw new HttpError(413, 'item_too_large');
      return stock(env, 'ecrit', { l: list, id, item });
    }
    if (M === 'DELETE') return stock(env, 'efface', { l: list, id });
  }

  // Fichiers du coffre (KV privé, jamais public)
  if (p === '/api/files' && M === 'POST') {
    const type = (req.headers.get('Content-Type') || '').split(';')[0];
    if (!/^(image\/(jpeg|png|webp|gif)|application\/pdf)$/.test(type)) throw new HttpError(415, 'unsupported_type');
    const buf = await lireCorps(req, MAX_FILE, 'file_too_large');
    if (!buf.byteLength) throw new HttpError(400, 'empty_file');
    const key = crypto.randomUUID();
    let name = req.headers.get('X-File-Name') || 'document';
    try { name = decodeURIComponent(name); } catch { name = 'document'; }
    name = name.slice(0, 120);
    await env.OMNI.put('file:' + key, buf, { metadata: { type, name, size: buf.byteLength } });
    return json({ key, type, size: buf.byteLength });
  }
  if ((m = /^\/api\/files\/([0-9a-f-]{36})$/.exec(p))) {
    if (M === 'GET') {
      const { value, metadata } = await env.OMNI.getWithMetadata('file:' + m[1], { type: 'stream' });
      if (!value) throw new HttpError(404, 'not_found');
      return new Response(value, { headers: { 'Content-Type': metadata?.type || 'application/octet-stream', 'Cache-Control': 'private, no-store' } });
    }
    if (M === 'DELETE') { await env.OMNI.delete('file:' + m[1]); return json({ ok: true }); }
  }

  // Notion
  if (p.startsWith('/api/cours') && M === 'GET') { const r = await coursRoute(p, url, env, json, notion, (s, c) => new HttpError(s, c)); if (r) return r; }
  if (p === '/api/notion/sport' && M === 'GET') return json(await notionQuery(env, env.NOTION_SPORT_DB));
  if (p === '/api/notion/cours' && M === 'GET') return json(await notionQuery(env, env.NOTION_COURS_DB));
  if (p === '/api/notion/search' && M === 'GET') {
    const q = (url.searchParams.get('q') || '').slice(0, 100);
    if (!q) return json([]);
    const r = await notion(env, '/search', 'POST', { query: q, page_size: 10 });
    return json(r.results.map(x => ({ id: x.id, url: x.url, type: x.object, title: titleOf(x) })));
  }
  if ((m = /^\/api\/notion\/pages\/([0-9a-f-]{32,36})$/.exec(p)) && M === 'PATCH') {
    const { props } = await body(req);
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
  if (p === '/api/calendar/events' && M === 'POST') return json(await createEvent(env, await body(req)));
  // Services reliés depuis l'app : Gemini, Jules (l'atelier), GitHub
  if (/^\/api\/(?:liens|dev|atelier)(?:\/|$)/.test(p)) { const r = await liensRoute(p, M, url, env, () => body(req), json, HttpError); if (r) return r; }

  if (p === '/api/calendar/events' && M === 'PUT') return json(await updateEvent(env, await body(req)));
  if (p === '/api/calendar/events' && M === 'DELETE') return json(await deleteEvent(env, url.searchParams.get('href')));
  if (p === '/api/calendar/alarms' && M === 'PUT') { const b = await body(req); return json(await setAlarms(env, b.href, b.alarms)); }

  // Téléviseur : autoriser (empreinte de son jeton), consulter ou retirer l'accès. La lecture elle-même est dans publicRoute.
  if (p === '/api/tv/acces' && M === 'GET') { const a = await env.OMNI.get('tv:acces', { type: 'json' }); return json({ ...virgileDroit(a), depuis: a?.at || null }); }
  if (p === '/api/tv/acces/virgile' && M === 'PUT') return virgilePermis(env, await body(req), HttpError);
  if (p === '/api/tv/acces' && M === 'PUT') {
    const { empreinte } = await body(req);
    if (!/^[0-9a-f]{64}$/.test(empreinte || '')) throw new HttpError(400, 'bad_empreinte');
    await env.OMNI.put('tv:acces', JSON.stringify({ h: empreinte, at: Date.now() }));
    return json({ ok: true });
  }
  if (p === '/api/tv/acces' && M === 'DELETE') { await env.OMNI.delete('tv:acces'); return json({ ok: true }); }

  // Maison connectée : état, ordres, PC relié, droit de la TV
  if (/^\/api\/maison(?:\/|$)/.test(p)) return maisonRoute(p, M, env, () => body(req), HttpError, url.searchParams);

  // Widget iPhone : un seul appel, données compactes ; son jeton est montré une fois, puis remplacé ou retiré
  if (p === '/api/widget' && M === 'GET') return json(await widget(env));
  if (p === '/api/widget/token' && M === 'GET') return json({ existe: Boolean(await env.OMNI.get('widget:tok')) });
  if (p === '/api/widget/token' && M === 'POST') {
    const tok = 'w.' + b64u(crypto.getRandomValues(new Uint8Array(24)));
    await env.OMNI.put('widget:tok', hex(await sha256(tok)));
    return json({ token: tok, api: url.origin });
  }
  if (p === '/api/widget/token' && M === 'DELETE') { await env.OMNI.delete('widget:tok'); return json({ ok: true }); }

  // Tout déconnecter : appareils avec Face ID, notifications, santé, widget, TV, PC de la maison. Seule la clé d'accès reste valable.
  if (p === '/api/acces' && M === 'DELETE') {
    let curseur, n = 0;
    do { const L = await env.OMNI.list({ prefix: 'sess:', cursor: curseur }); n += L.keys.length; await Promise.all(L.keys.map(k => env.OMNI.delete(k.name))); curseur = L.list_complete ? null : L.cursor; } while (curseur);
    await Promise.all(['passkeys', 'push:subs', 'sante:tok', 'widget:tok', 'tv:acces'].map(k => env.OMNI.delete(k)));
    if (env.MAISON) await maisonRoute('/api/maison/acces', 'DELETE', env, null, HttpError);
    return json({ ok: true, sessions: n });
  }

  // Face ID (passkeys)
  if (p === '/api/passkey/register/options' && M === 'POST') return json(await passkeyRegisterOptions(req, env));
  if (p === '/api/passkey/register' && M === 'POST') return json(await passkeyRegister(req, env));
  if (p === '/api/passkey' && M === 'GET') return json((await readPasskeys(env)).map(({ id, name, created }) => ({ id, name, created })));
  if ((m = /^\/api\/passkey\/([\w-]{16,512})$/.exec(p)) && M === 'DELETE') {
    await env.OMNI.put('passkeys', JSON.stringify((await readPasskeys(env)).filter(k => k.id !== m[1])));
    return json({ ok: true });
  }
  if (p === '/api/session' && M === 'DELETE') {
    const tok = (/^Bearer\s+(s\..+)$/.exec(req.headers.get('Authorization') || '') || [])[1];
    if (tok) await env.OMNI.delete('sess:' + hex(await sha256(tok)));
    return json({ ok: true });
  }

  // Notifications (Web Push)
  if (p === '/api/push/key' && M === 'GET') return json({ key: (await vapid(env)).pub });
  if (p === '/api/push/subscribe' && M === 'POST') {
    const sub = await body(req);
    if (!/^https:\/\//.test(sub?.endpoint || '') || !sub.keys?.p256dh || !sub.keys?.auth) throw new HttpError(400, 'bad_subscription');
    const subs = (await readSubs(env)).filter(x => x.endpoint !== sub.endpoint);
    subs.push({ endpoint: sub.endpoint, keys: { p256dh: sub.keys.p256dh, auth: sub.keys.auth }, ua: String(sub.ua || '').slice(0, 80), created: Date.now() });
    await env.OMNI.put('push:subs', JSON.stringify(subs.slice(-10)));
    return json({ ok: true, count: subs.length });
  }
  if (p === '/api/push/subscribe' && M === 'DELETE') {
    const { endpoint } = await body(req);
    await env.OMNI.put('push:subs', JSON.stringify((await readSubs(env)).filter(x => x.endpoint !== endpoint)));
    return json({ ok: true });
  }
  if (p === '/api/push/test' && M === 'POST') {
    const n = await pushAll(env, { title: 'Oryn', body: 'Les notifications sont activées.', url: './#reglages', tag: 'test' });
    return json({ ok: true, sent: n });
  }

  throw new HttpError(404, 'not_found');
}

/* Une liste, pour le widget, la TV et les rappels : si le stockage ne répond pas, sa copie KV (vieille de quelques secondes) suffit. */
async function readList(env, list) {
  let v; try { v = await (await stock(env, 'liste?l=' + list)).json(); } catch (e) { console.error('liste', e.message); v = await env.OMNI.get('list:' + list, { type: 'json' }); }
  return Array.isArray(v) ? v : [];
}
/* Le corps d'une requête, jamais plus gros que prévu : la lecture s'arrête dès que la limite est passée. */
async function lireCorps(req, max, code = 'too_large') {
  if (+req.headers.get('Content-Length') > max) throw new HttpError(413, code);
  const L = req.body?.getReader(), P = []; let n = 0;
  while (L) { const { done, value } = await L.read(); if (done) break; n += value.length; if (n > max) { L.cancel().catch(() => {}); throw new HttpError(413, code); } P.push(value); }
  return concat(...P);
}
/* Corps JSON d'une requête : objet attendu, sinon 400 propre (au lieu d'une 500). */
async function body(req, max = 3e6) {
  const o = await lireCorps(req, max); let b;
  try { b = JSON.parse(new TextDecoder().decode(o)); } catch { throw new HttpError(400, 'bad_json'); }
  if (!b || typeof b !== 'object' || Array.isArray(b)) throw new HttpError(400, 'bad_body');
  return b;
}
/* Pareil, mais un corps vide ou illisible vaut {} : la route dira elle-même ce qui manque. */
const souple = (req, max) => body(req, max).catch(e => { if (e.status === 413) throw e; return {}; });
/* Base64url venant du client : invalide → 400. */
function b64In(s) { try { return unb64u(String(s || '')); } catch { throw new HttpError(400, 'bad_base64'); } }

/* ---------------- Notion ---------------- */

async function notion(env, path, method = 'GET', body, version = '2022-06-28') {
  if (!env.NOTION_TOKEN) throw new HttpError(503, 'notion_not_configured');
  const r = await fetch('https://api.notion.com/v1' + path, {
    method,
    headers: { 'Authorization': 'Bearer ' + env.NOTION_TOKEN, 'Notion-Version': version, 'Content-Type': 'application/json' },
    body: body ? JSON.stringify(body) : undefined, signal: AbortSignal.timeout(15e3),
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
      const row = { id: pg.id, url: pg.url, edited: pg.last_edited_time };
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

/* Le mot de passe d'app ne part que vers iCloud, en HTTPS, quoi que dise une réponse. */
async function dav(env, url, method, body, depth, extra = {}) {
  const u = new URL(url); if (u.protocol !== 'https:' || !/(^|\.)icloud\.com$/.test(u.hostname)) throw new HttpError(502, 'icloud_error', 'adresse inattendue');
  const r = await fetch(url, {
    method, signal: AbortSignal.timeout(20e3),
    headers: { 'Authorization': davAuth(env), 'Content-Type': 'application/xml; charset=utf-8', ...(depth != null ? { 'Depth': String(depth) } : {}), ...extra },
    body,
  });
  // un refus d'écrire (calendrier en lecture seule) n'est pas un mauvais mot de passe
  if (r.status === 403 && (method === 'PUT' || method === 'DELETE')) throw new HttpError(409, 'calendar_readonly', `${method} 403`);
  if (r.status === 401 || r.status === 403) throw new HttpError(502, 'icloud_auth', 'Vérifie ton identifiant Apple et ton mot de passe pour app');
  if (r.status === 412) throw new HttpError(409, 'event_conflit', `${method} 412`);
  if (r.status === 404 && /\.ics$/i.test(url)) throw new HttpError(404, 'event_gone', `${method} 404`);
  if (!r.ok && r.status !== 207) throw new HttpError(502, 'icloud_error', `${method} ${r.status}`);
  return r.text();
}

const cp = c => (c > 0 && c <= 0x10ffff && !(c >= 0xd800 && c <= 0xdfff) ? String.fromCodePoint(c) : '\ufffd');
const decodeXml = s => s.replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, '$1')
  .replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&apos;/g, "'")
  .replace(/&#(\d+);/g, (_, n) => cp(+n)).replace(/&#x([0-9a-f]+);/gi, (_, n) => cp(parseInt(n, 16)))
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
  // l'adresse du compte est retenue sept jours : si elle ne répond plus (compte changé), on l'oublie pour la redemander
  const oublie = e => { env.OMNI.delete('cal:home').catch(() => {}); throw e; };
  const xml = await dav(env, home, 'PROPFIND',
    '<?xml version="1.0" encoding="utf-8"?><d:propfind xmlns:d="DAV:" xmlns:c="urn:ietf:params:xml:ns:caldav" xmlns:a="http://apple.com/ns/ical/"><d:prop><d:displayname/><d:resourcetype/><d:current-user-privilege-set/><a:calendar-color/><c:supported-calendar-component-set/></d:prop></d:propfind>', 1).catch(oublie);
  const list = [];
  for (const r of responses(xml)) {
    const rt = tag(r, 'resourcetype') || '';
    if (!/<(?:[\w-]+:)?calendar[\s/>]/i.test(rt)) continue;
    const comps = tag(r, 'supported-calendar-component-set');
    if (comps && !/VEVENT/i.test(comps)) continue;
    const href = hrefIn(r);
    if (!href) continue;
    const droits = tag(r, 'current-user-privilege-set'), ro = !!droits && !/<(?:[\w-]+:)?(?:write|write-content|bind|all)[\s/>]/i.test(droits);
    const color = (tag(r, 'calendar-color') || '').trim().slice(0, 7);
    list.push({ url: new URL(href, home).href, name: decodeXml(tag(r, 'displayname') || 'Calendrier').trim(), color: /^#[0-9a-f]{6}$/i.test(color) ? color : null, ...(ro ? { ro } : {}) });
  }
  await env.OMNI.put('cal:list', JSON.stringify(list), { expirationTtl: 6 * 3600 });
  return list;
}

const utcStamp = d => d.toISOString().replace(/[-:]/g, '').replace(/\.\d{3}/, '');

async function events(env, start, end) {
  const cals = await calendars(env);
  const S = utcStamp(start), E = utcStamp(end);
  const body = `<?xml version="1.0" encoding="utf-8"?><c:calendar-query xmlns:d="DAV:" xmlns:c="urn:ietf:params:xml:ns:caldav"><d:prop><d:getetag/><c:calendar-data><c:expand start="${S}" end="${E}"/></c:calendar-data></d:prop><c:filter><c:comp-filter name="VCALENDAR"><c:comp-filter name="VEVENT"><c:time-range start="${S}" end="${E}"/></c:comp-filter></c:comp-filter></c:filter></c:calendar-query>`;
  const out = []; let fails = 0, firstErr = null;
  await Promise.all(cals.map(async cal => {
    let xml;
    try { xml = await dav(env, cal.url, 'REPORT', body, 1); } catch (e) { fails++; firstErr = firstErr || e; return; }
    for (const r of responses(xml)) {
      const data = tag(r, 'calendar-data');
      if (!data) continue;
      for (const ev of parseIcs(decodeXml(data))) {
        out.push({ ...ev, href: new URL(hrefIn(r), cal.url).href, calendar: cal.name, color: cal.color });
      }
    }
  }));
  // tous les calendriers en échec (mot de passe d'app révoqué…) : on le dit au lieu de renvoyer un agenda vide
  if (cals.length && fails === cals.length) { await Promise.all(['cal:list', 'cal:home'].map(k => env.OMNI.delete(k).catch(() => {}))); throw firstErr; }
  return out.filter(e => new Date(e.end) > start && new Date(e.start) < end).sort((a, b) => a.start.localeCompare(b.start));
}

function parseIcs(text) {
  const lines = text.replace(/\r\n[ \t]/g, '').replace(/\n[ \t]/g, '').split(/\r?\n/);
  const evs = [];
  let cur = null, depth = 0, al = null;
  for (const line of lines) {
    if (line === 'BEGIN:VEVENT') { cur = { _al: [] }; depth = 0; continue; }
    if (!cur) continue;
    if (/^BEGIN:/.test(line)) { depth++; if (line === 'BEGIN:VALARM' && depth === 1) al = {}; continue; }
    if (/^END:/.test(line) && line !== 'END:VEVENT') { if (line === 'END:VALARM' && al) { cur._al.push(al); al = null; } depth--; continue; }
    if (line === 'END:VEVENT') { evs.push(cur); cur = null; continue; }
    if (depth > 0) {   // propriétés d'une alarme (VALARM)
      if (al) { const j = line.indexOf(':'); if (j > 0) { const k = line.slice(0, j).split(';'); al[k[0].toUpperCase()] = { value: line.slice(j + 1), params: k.slice(1).join(';') }; } }
      continue;
    }
    const i = line.indexOf(':');
    if (i < 0) continue;
    const [name, ...params] = line.slice(0, i).split(';');
    cur[name.toUpperCase()] = { value: line.slice(i + 1), params: Object.fromEntries(params.map(x => { const j = x.indexOf('='); return j < 0 ? [x.toUpperCase(), ''] : [x.slice(0, j).toUpperCase(), x.slice(j + 1).replace(/^"|"$/g, '')]; })) };
  }
  const unesc = s => (s || '').replace(/\\n/gi, '\n').replace(/\\([,;\\])/g, '$1');
  const out = evs.filter(e => e.DTSTART && e.STATUS?.value !== 'CANCELLED').map(e => {
    const s = icsDate(e.DTSTART);
    let en = e.DTEND ? icsDate(e.DTEND) : null;
    const duree = !en && e.DURATION ? -trigMin(e.DURATION.value) : 0;   // « PT1H30M » : certains agendas donnent une durée au lieu d'une fin
    if (duree > 0) en = { iso: s.allDay ? new Date(Date.parse(s.iso) + duree * 6e4).toISOString().slice(0, 10) : new Date(Date.parse(s.iso) + duree * 6e4).toISOString(), allDay: s.allDay };
    if (!en) en = { iso: new Date(new Date(s.iso).getTime() + (s.allDay ? 864e5 : 36e5)).toISOString(), allDay: s.allDay };
    return {
      uid: e.UID?.value || crypto.randomUUID(),
      title: unesc(e.SUMMARY?.value) || 'Sans titre',
      location: unesc(e.LOCATION?.value),
      ...(e.DESCRIPTION?.value ? { description: unesc(e.DESCRIPTION.value).slice(0, 1500) } : {}),
      start: s.iso, end: en.iso, allDay: s.allDay,
      recurring: Boolean(e['RECURRENCE-ID'] || e.RRULE),
      ...(e['RECURRENCE-ID'] && !e['RECURRENCE-ID'].params.RANGE ? { rid: icsDate(e['RECURRENCE-ID']).iso } : {}),   // sa place d'origine dans la série : c'est elle qui la désigne
      alarms: alarmsOf(e._al, s),
    };
  });
  if (out.some(e => e.recurring)) for (const e of out) if (!e.recurring) { e.recurring = true; e.rid = e.start; }   // la première date d'une série arrive parfois sans sa marque
  return out;
}

/* VALARM → [{ m: minutes avant le début, sound }] (déclencheurs relatifs au début, ou date absolue) */
function trigMin(v) {
  const m = /^([+-])?P(?:(\d+)W)?(?:(\d+)D)?(?:T(?:(\d+)H)?(?:(\d+)M)?(?:(\d+)S)?)?$/.exec(String(v || '').trim());
  if (!m) return null;
  const t = (+m[2] || 0) * 10080 + (+m[3] || 0) * 1440 + (+m[4] || 0) * 60 + (+m[5] || 0) + (+m[6] || 0) / 60;
  return m[1] === '-' ? t : -t;           // « -PT15M » = 15 min AVANT le début
}
function alarmsOf(list, start) {
  const out = [];
  for (const a of list || []) {
    if (!a.TRIGGER) continue;
    if (/RELATED=END/i.test(a.TRIGGER.params)) continue;
    let m;
    if (/VALUE=DATE-TIME/i.test(a.TRIGGER.params)) { const d = icsDate({ value: a.TRIGGER.value, params: {} }); m = Math.round((Date.parse(start.iso) - Date.parse(d.iso)) / 6e4); }
    else m = trigMin(a.TRIGGER.value);
    if (m == null || !isFinite(m) || m < -1440 || m > 20160) continue;
    const sound = String(a.ACTION?.value || '').toUpperCase() === 'AUDIO';
    if (!out.some(x => x.m === Math.round(m))) out.push({ m: Math.round(m), sound });
  }
  return out.sort((a, b) => a.m - b.m).slice(0, 5);
}
/* Alarmes demandées par l'app : au plus 3, entre « à l'heure » et 14 jours avant */
function cleanAlarms(a) {
  return (Array.isArray(a) ? a : []).map(x => ({ m: Math.round(+x?.m), sound: Boolean(x?.sound) }))
    .filter(x => isFinite(x.m) && x.m >= 0 && x.m <= 20160).slice(0, 3);
}
function valarms(alarms, title) {
  return cleanAlarms(alarms).flatMap(a => ['BEGIN:VALARM', `UID:${crypto.randomUUID()}`,
    a.sound ? 'ACTION:AUDIO' : 'ACTION:DISPLAY', a.sound ? 'ATTACH;VALUE=URI:Chord' : `DESCRIPTION:${icsEsc(title || 'Rappel')}`,
    `TRIGGER:${a.m ? '-PT' + a.m + 'M' : 'PT0S'}`, 'X-OMNI:1', 'END:VALARM']);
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

/* Créer un formateur coûte cent fois plus que s'en servir : un par fuseau, gardé. Fuseau inconnu (« Romance Standard Time » d'Outlook) : Paris plutôt qu'UTC. */
const FUSEAUX = new Map();
function fuseau(tz) {
  if (!FUSEAUX.has(tz)) {
    const f = z => new Intl.DateTimeFormat('en-US', { timeZone: z, hourCycle: 'h23', year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', second: '2-digit' });
    let x; try { x = f(tz); } catch { x = f('Europe/Paris'); }
    if (FUSEAUX.size > 60) FUSEAUX.clear(); FUSEAUX.set(tz, x);
  }
  return FUSEAUX.get(tz);
}
function zonedToUtc(y, mo, d, h, mi, s, tz) {
  const F = fuseau(tz), guess = Date.UTC(y, mo - 1, d, h, mi, s);
  const off = t => {
    const p = {}; for (const x of F.formatToParts(new Date(t))) p[x.type] = +x.value;
    return Date.UTC(p.year, p.month - 1, p.day, p.hour, p.minute, p.second) - t;
  };
  const first = guess - off(guess);
  return new Date(guess - off(first));
}

const icsEsc = (s, n = 500) => String(s || '').slice(0, n).replace(/\\/g, '\\\\').replace(/\r\n?|\n/g, '\\n').replace(/([,;])/g, '\\$1');
/* Un rendez-vous d'un de tes calendriers : une seule adresse juste en dessous du calendrier, jamais le calendrier lui-même. */
function rdvDe(cals, href) {
  let u; try { u = new URL(href); } catch { throw new HttpError(400, 'bad_href'); }
  const dedans = cals.some(c => { const b = c.url.endsWith('/') ? c.url : c.url + '/'; return u.href.startsWith(b) && /^[^/?#]+$/.test(u.href.slice(b.length)) && !/%2f/i.test(u.href.slice(b.length)); });
  if (!dedans) throw new HttpError(403, 'forbidden_href'); return u;
}
const icsPli = l => l.replace(/(.{73})(?=.)/gu, '$1\r\n ');

/* Répéter : une liste blanche de champs, et la règle s'écrit ici. Une RRULE venue du client n'est jamais recopiée. */
const FREQ = { jour: 'DAILY', semaine: 'WEEKLY', mois: 'MONTHLY', an: 'YEARLY' }, JOURS = ['MO', 'TU', 'WE', 'TH', 'FR', 'SA', 'SU'];
const compact = d => d.toISOString().slice(0, 10).replace(/-/g, '');
function jourVrai(v) {
  const d = /^\d{4}-\d{2}-\d{2}$/.test(String(v)) ? new Date(v + 'T00:00:00Z') : new Date(NaN);
  if (isNaN(d) || d.toISOString().slice(0, 10) !== v) throw new HttpError(400, 'bad_date');   // « 2027-02-31 » n'est pas le 3 mars
  return d;
}
function regle(r, debut, tz) {   // debut : le premier jour, à minuit UTC ; tz : null pour une journée entière
  const non = () => { throw new HttpError(400, 'bad_repeat'); };
  if (!r || typeof r !== 'object' || Array.isArray(r) || Object.keys(r).some(k => !['tous', 'intervalle', 'jours', 'rang', 'fin'].includes(k)) || !Object.hasOwn(FREQ, r.tous)) non();
  const k = r.intervalle ?? 1; if (!Number.isInteger(k) || k < 1 || k > 30) non();
  const R = [`FREQ=${FREQ[r.tous]}`]; if (k > 1) R.push(`INTERVAL=${k}`);
  if (r.fin != null) {
    const f = jourVrai(r.fin); if (f < debut || f - debut > 3660 * 864e5) non();
    R.push('UNTIL=' + (tz ? utcStamp(zonedToUtc(f.getUTCFullYear(), f.getUTCMonth() + 1, f.getUTCDate(), 23, 59, 59, tz)) : compact(f)));
  }
  if (r.rang != null) {   // chaque mois : du premier (1) au quatrième (4) « jour » de la semaine, ou le dernier (-1) ; sans jour, le dernier jour du mois
    const j = r.jours?.[0], n = debut.getUTCDate(), max = new Date(Date.UTC(debut.getUTCFullYear(), debut.getUTCMonth() + 1, 0)).getUTCDate();
    if (r.tous !== 'mois' || ![-1, 1, 2, 3, 4].includes(r.rang) || (r.jours == null ? r.rang !== -1 : !Array.isArray(r.jours) || r.jours.length !== 1 || !Number.isInteger(j) || j < 1 || j > 7 || (debut.getUTCDay() + 6) % 7 + 1 !== j)) non();
    if (r.rang < 0 ? n <= max - (j ? 7 : 1) : Math.ceil(n / 7) !== r.rang) non();   // là aussi, la première date fait partie de la série
    R.push(j ? `BYDAY=${r.rang}${JOURS[j - 1]}` : 'BYMONTHDAY=-1');
  } else if (r.jours != null) {
    if (r.tous !== 'semaine' || !Array.isArray(r.jours) || !r.jours.length || r.jours.length > 7 || r.jours.some(j => !Number.isInteger(j) || j < 1 || j > 7)) non();
    const J = [...new Set(r.jours)].sort(); if (!J.includes((debut.getUTCDay() + 6) % 7 + 1)) non();   // la première date fait partie de la série
    R.push('BYDAY=' + J.map(j => JOURS[j - 1]).join(','), 'WKST=MO');
  }
  return 'RRULE:' + R.join(';');
}
/* L'heure affichée à une date, dans un fuseau : [année, mois, jour, heure, minute, seconde] */
const murale = (t, tz) => { const p = {}; for (const x of fuseau(tz).formatToParts(new Date(t))) p[x.type] = +x.value; return [p.year, p.month, p.day, p.hour, p.minute, p.second]; };
const mur = ([y, mo, d, h, mi, s]) => [y, mo, d].map((x, i) => String(x).padStart(i ? 2 : 4, '0')).join('') + 'T' + [h, mi, s].map(x => String(x).padStart(2, '0')).join('');
/* Une série garde son heure d'été comme d'hiver : elle s'écrit dans son fuseau, dont voici la définition, calculée sur les changements d'heure de deux années */
function vtimezone(tz, an) {
  const ec = t => { const [y, mo, d, h, mi, s] = murale(t, tz); return Date.UTC(y, mo - 1, d, h, mi, s) - t; }, sig = o => (o < 0 ? '-' : '+') + [Math.abs(o) / 36e5 | 0, Math.abs(o) / 6e4 % 60 | 0].map(x => String(x).padStart(2, '0')).join('');
  const X = []; let a = Date.UTC(an - 1, 0, 1), oa = ec(a);
  for (let i = 1; i <= 24; i++) {
    const b = Date.UTC(an - 1, i, 1), ob = ec(b);
    if (ob !== oa) { let g = a, d = b; while (d - g > 6e4) { const m = Math.floor((g + d) / 12e4) * 6e4; if (ec(m) === oa) g = m; else d = m; } const l = new Date(d + oa), j = l.getUTCDate(), nj = new Date(Date.UTC(l.getUTCFullYear(), l.getUTCMonth() + 1, 0)).getUTCDate(); X.push({ l, de: oa, a: ob, r: `FREQ=YEARLY;BYMONTH=${l.getUTCMonth() + 1};BYDAY=${j + 7 > nj ? -1 : Math.ceil(j / 7)}${JOURS[(l.getUTCDay() + 6) % 7]}` }); }
    a = b; oa = ob;
  }
  const fixe = X.length === 4 && X[0].r === X[2].r && X[1].r === X[3].r, L = !X.length ? [{ l: new Date(0), de: oa, a: oa }] : fixe ? X.slice(0, 2) : X;
  return ['BEGIN:VTIMEZONE', `TZID:${tz}`, ...L.flatMap(x => { const n = x.a > x.de ? 'DAYLIGHT' : 'STANDARD'; return [`BEGIN:${n}`, `DTSTART:${utcStamp(x.l).slice(0, 15)}`, `TZOFFSETFROM:${sig(x.de)}`, `TZOFFSETTO:${sig(x.a)}`, ...(fixe ? [`RRULE:${x.r}`] : []), `END:${n}`]; }), 'END:VTIMEZONE'];
}

/* Facultatifs : « dernier » (dernier jour, pour une période de journées entières), « repete » { tous, intervalle, jours, fin } et « fuseau » */
async function createEvent(env, ev) {
  const title = String(ev?.title || '').trim();
  if (!title) throw new HttpError(400, 'title_required');
  const cals = await calendars(env);
  const cal = cals.find(c => c.url === ev.calendar) || cals.find(c => !c.ro) || cals[0];
  if (!cal) throw new HttpError(502, 'no_calendar');
  const uid = crypto.randomUUID();
  let dt, zone = [];
  if (ev.allDay) {
    const d = String(ev.date || '').replace(/-/g, '');
    if (!/^\d{8}$/.test(d)) throw new HttpError(400, 'bad_date');
    let next = new Date(Date.UTC(+d.slice(0, 4), +d.slice(4, 6) - 1, +d.slice(6, 8) + 1));
    if (ev.dernier != null || ev.repete != null) {
      const a = jourVrai(ev.date), z = ev.dernier != null ? jourVrai(ev.dernier) : a;
      if (z < a || z - a > 366 * 864e5) throw new HttpError(400, 'bad_date');
      next = new Date(z.getTime() + 864e5);
    }
    dt = [`DTSTART;VALUE=DATE:${d}`, `DTEND;VALUE=DATE:${compact(next)}`, ...(ev.repete != null ? [regle(ev.repete, jourVrai(ev.date), null)] : [])];
  } else {
    const s = new Date(ev.start), e = new Date(ev.end || new Date(s.getTime() + 36e5));
    if (isNaN(s) || isNaN(e) || e <= s) throw new HttpError(400, 'bad_date');
    dt = [`DTSTART:${utcStamp(s)}`, `DTEND:${utcStamp(e)}`];
    if (ev.repete != null) {
      const tz = String(ev.fuseau || 'Europe/Paris'); let connu = /^[A-Za-z_]+(?:\/[A-Za-z0-9_+-]+){0,2}$/.test(tz); try { new Intl.DateTimeFormat('en-US', { timeZone: tz }); } catch { connu = false; }
      if (!connu) throw new HttpError(400, 'bad_repeat');
      const a = murale(s, tz), z = murale(e, tz);
      dt = [`DTSTART;TZID=${tz}:${mur(a)}`, `DTEND;TZID=${tz}:${mur(z)}`, regle(ev.repete, new Date(Date.UTC(a[0], a[1] - 1, a[2])), tz)]; zone = vtimezone(tz, a[0]);
    }
  }
  const ics = ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//Omni//FR', 'CALSCALE:GREGORIAN', ...zone, 'BEGIN:VEVENT',
    `UID:${uid}`, `DTSTAMP:${utcStamp(new Date())}`, ...dt, `SUMMARY:${icsEsc(title)}`,
    ev.location ? `LOCATION:${icsEsc(ev.location)}` : null, ev.description ? icsPli(`DESCRIPTION:${icsEsc(ev.description, 1800)}`) : null, ...valarms(ev.alarms, title), 'END:VEVENT', 'END:VCALENDAR'].filter(Boolean).join('\r\n');
  const href = new URL(uid + '.ics', cal.url.endsWith('/') ? cal.url : cal.url + '/').href;
  await dav(env, href, 'PUT', ics, null, { 'Content-Type': 'text/calendar; charset=utf-8', 'If-None-Match': '*' });
  return { ok: true, href, uid, ...(ev.repete != null ? { serie: true } : {}), ...(ev.allDay && ev.dernier != null ? { dernier: ev.dernier } : {}) };   // l'app vérifie que ces champs ont bien été compris
}

/* Lire, transformer, réécrire un rendez-vous, sans jamais écraser une modification faite entre-temps. Son empreinte est lue dans la réponse XML
 * de PROPFIND : dans l'en-tête ETag, un intermédiaire peut la rendre « faible » (W/), et iCloud refuse alors toute écriture (412). */
async function retouche(env, href, f) {
  for (let essai = 0; ; essai++) {
    const x = await dav(env, href, 'PROPFIND', '<?xml version="1.0" encoding="utf-8"?><d:propfind xmlns:d="DAV:"><d:prop><d:getetag/></d:prop></d:propfind>', 0);
    let etag = decodeXml((tag(x, 'getetag') || '').trim()).replace(/^W\//, ''); if (etag && !etag.startsWith('"')) etag = `"${etag}"`;
    const ics = f(await dav(env, href, 'GET', undefined, null));
    try { await dav(env, href, 'PUT', ics, null, { 'Content-Type': 'text/calendar; charset=utf-8', ...(etag ? { 'If-Match': etag } : {}) }); return { ok: true }; }
    catch (e) { if (e.code !== 'event_conflit' || essai) throw e; }
  }
}

const lignes = t => t.replace(/\r?\n[ \t]/g, '').split(/\r?\n/).filter(l => l !== ''), ecrit = L => L.map(icsPli).join('\r\n') + '\r\n';
/* Les lignes d'un rendez-vous, seules celles de `neuf` changent (null : retirée) ; `ajout` complète la description */
function reecris(L, neuf, ajout) {
  const out = []; let dans = false, fond = 0; const vus = new Set(), nom = l => /^[A-Z-]+/.exec(l)?.[0];
  for (let l of L) {
    if (l === 'BEGIN:VEVENT') { dans = true; out.push(l); continue; }
    if (dans && /^BEGIN:/.test(l)) fond++;
    if (dans && l === 'END:VEVENT') {
      for (const k in neuf) if (!vus.has(k) && neuf[k]) out.push(neuf[k]);
      if (ajout && !vus.has('DESCRIPTION')) out.push(`DESCRIPTION:${icsEsc(ajout, 1800)}`);
      if (!vus.has('SEQUENCE')) out.push('SEQUENCE:1');
      dans = false; out.push(l); continue;
    }
    if (dans && !fond) {
      const k = nom(l);
      if (k === 'DURATION' && neuf.DTEND || 'LOCATION' in neuf && /^(GEO|X-APPLE-STRUCTURED-LOCATION)$/.test(k)) continue;   // l'ancien point sur la carte ne va pas avec le nouveau lieu
      if (k in neuf) { vus.add(k); if (neuf[k]) out.push(neuf[k]); continue; }
      if (k === 'DESCRIPTION' && ajout) { vus.add(k); out.push(l + '\\n' + icsEsc(ajout, 1800)); continue; }
      if (k === 'SEQUENCE') { vus.add(k); out.push('SEQUENCE:' + ((parseInt(l.split(':')[1], 10) || 0) + 1)); continue; }
      if (k === 'DTSTAMP' || k === 'LAST-MODIFIED') { out.push(`${k}:${utcStamp(new Date())}`); continue; }
    }
    if (dans && /^END:/.test(l)) fond--;
    out.push(l);
  }
  return out;
}

/* Une seule date d'une série, désignée par sa place d'origine (« rid »). La retirer : cette date rejoint les EXDATE. La changer : une copie du rendez-vous,
 * sans la règle, qui porte cette date (RECURRENCE-ID). La remettre : l'une et l'autre s'effacent. Tout s'écrit dans la forme exacte de DTSTART (fuseau, UTC ou
 * journée entière), sans quoi un agenda ne reconnaît pas la date. La règle et les autres dates ne sont jamais réécrites. Au moindre doute, refus. */
function uneDate(text, seul, ch, neuf, ajout) {
  const non = () => { throw new HttpError(409, 'event_recurring'); }, T = []; let bloc = null;
  for (const l of lignes(text)) { if (l === 'BEGIN:VEVENT') T.push(bloc = []); (bloc || T).push(l); if (l === 'END:VEVENT') bloc = null; }
  const V = T.filter(Array.isArray), haut = b => { let n = 0; return b.slice(1, -1).filter(l => { if (/^BEGIN:/.test(l)) n++; const r = !n; if (/^END:/.test(l)) n--; return r; }); };
  const lis = (b, k) => haut(b).filter(l => l.startsWith(k) && /[:;]/.test(l[k.length])).map(l => { const i = l.indexOf(':'), P = l.slice(0, i).split(';').slice(1); return { l, tete: l.slice(0, i), value: l.slice(i + 1), params: Object.fromEntries(P.map(x => { const j = x.indexOf('='); return [x.slice(0, j).toUpperCase(), x.slice(j + 1).replace(/^"|"$/g, '')]; })) }; });
  const M = V.filter(b => !lis(b, 'RECURRENCE-ID').length), m = M[0];
  if (bloc || M.length !== 1 || lis(m, 'RRULE').length !== 1 || new Set(V.map(b => lis(b, 'UID')[0]?.value)).size !== 1) non();
  // des invités recevraient un message ; une règle inhabituelle ne se vérifie pas ici
  if (V.some(b => ['ATTENDEE', 'ORGANIZER', 'RDATE', 'EXRULE'].some(k => lis(b, k).length) || lis(b, 'RECURRENCE-ID').some(x => x.params.RANGE))) non();
  const d = lis(m, 'DTSTART'), D = /^DTSTART((?:;TZID="?([\w+/-]+)"?)?(;VALUE=DATE)?):(\d{8})(?:T(\d{6})(Z?))?$/.exec(d[0]?.l || ''), R = Object.fromEntries(lis(m, 'RRULE')[0].value.toUpperCase().split(';').map(x => x.split('=')));
  if (d.length !== 1 || !D || !!D[3] === !!D[5] || (D[3] ? D[2] : !!D[2] === !!D[6]) || !['DAILY', 'WEEKLY', 'MONTHLY', 'YEARLY'].includes(R.FREQ) || R.BYHOUR || R.BYMINUTE || R.BYSECOND) non();
  const [, forme, tz, jour] = D; if (tz) try { new Intl.DateTimeFormat('en-US', { timeZone: tz }); } catch { non(); }
  const q = jour ? jourVrai(seul) : new Date(seul); if (isNaN(q) || !jour && !/T/.test(seul)) throw new HttpError(400, 'bad_date');
  const ici = t => jour ? compact(t) : tz ? mur(murale(t, tz)) : utcStamp(t), id = ici(q), sem = v => (new Date(Date.UTC(+v.slice(0, 4), +v.slice(4, 6) - 1, +v.slice(6, 8))).getUTCDay() + 6) % 7, cle = x => +new Date(icsDate(x).iso) === +q;
  // cette date appartient-elle à la série ? même heure, pas avant le début, et le bon jour de la semaine
  if (id < D[4] || !jour && id.slice(9, 15) !== D[5] || R.FREQ === 'WEEKLY' && !(R.BYDAY ? R.BYDAY.split(',') : [JOURS[sem(D[4])]]).includes(JOURS[sem(id)])) non();
  const ote = lis(m, 'EXDATE').flatMap(x => x.value.split(',').map(v => ({ ...x, value: v }))).some(cle), autre = V.find(b => b !== m && cle(lis(b, 'RECURRENCE-ID')[0])), remplace = (a, b) => T.splice(T.indexOf(a), 1, ...(b ? [b] : []));
  if (ch.retirer || ch.remettre) {
    if (autre) remplace(autre);
    let n = m; if (ch.remettre && ote) n = m.flatMap(l => { const x = /^EXDATE[:;]/.test(l) && lis(['', l, ''], 'EXDATE')[0]; if (!x) return [l]; const R = x.value.split(',').filter(v => !cle({ ...x, value: v })); return R.length ? [x.tete + ':' + R.join(',')] : []; });
    if (ch.retirer && !ote) n = m.flatMap(l => /^RRULE[:;]/.test(l) ? [l, `EXDATE${forme}:${id}`] : [l]);
    if (n !== m) remplace(m, reecris(n, {}, ''));
    return ecrit(T.flat());
  }
  if (ote) throw new HttpError(404, 'event_gone');
  if (jour ? ch.start || ch.end : ch.jour) non();
  const N = { ...neuf }; if (ch.start) { N.DTSTART = `DTSTART${forme}:${ici(new Date(ch.start))}`; N.DTEND = `DTEND${forme}:${ici(new Date(ch.end))}`; }
  if (autre) { remplace(autre, reecris(autre, N, ajout)); return ecrit(T.flat()); }
  const fin = lis(m, 'DTEND')[0], duree = fin && new Date(icsDate(fin).iso) - new Date(icsDate(d[0]).iso); let al = 0, cl;
  const copie = m.flatMap(l => {
    if (l === 'BEGIN:VALARM') { al++; cl = crypto.randomUUID().toUpperCase(); } if (l === 'END:VALARM') al--;
    if (al) return /^(UID|X-WR-ALARMUID):/.test(l) ? [l.slice(0, l.indexOf(':') + 1) + cl] : /^ACKNOWLEDGED[:;]/.test(l) ? [] : [l];
    if (/^(RRULE|EXDATE)[:;]/.test(l)) return []; if (/^DTSTART[:;]/.test(l)) return [`RECURRENCE-ID${forme}:${id}`, `DTSTART${forme}:${id}`]; if (/^DTEND[:;]/.test(l)) return [`DTEND${forme}:${ici(new Date(+q + duree))}`]; return [l];
  });
  T.splice(T.lastIndexOf(V[V.length - 1]) + 1, 0, reecris(copie, N, ajout)); return ecrit(T.flat());
}

/* Modifie un événement existant (heure, titre, lieu, notes) : GET de l'ICS, seules les lignes concernées changent, PUT avec If-Match
 * (jamais d'écrasement d'une modification faite entre-temps). Une série n'est jamais touchée en entier : avec `seul` (le « rid » d'une date),
 * cette date-là change, ou se retire (`retirer`), ou retrouve sa place (`remettre`). `ajout` complète la description. */
async function updateEvent(env, ch) {
  const target = rdvDe(await calendars(env), ch.href);
  const neuf = {};
  if (ch.jour) {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(ch.jour)) throw new HttpError(400, 'bad_date');
    const d = new Date(ch.jour + 'T00:00:00Z'); if (isNaN(d)) throw new HttpError(400, 'bad_date');
    const j = x => x.toISOString().slice(0, 10).replace(/-/g, '');
    neuf.DTSTART = `DTSTART;VALUE=DATE:${j(d)}`; neuf.DTEND = `DTEND;VALUE=DATE:${j(new Date(d.getTime() + 864e5))}`;
  } else if (ch.start || ch.end) {
    const s = new Date(ch.start), e = new Date(ch.end);
    if (isNaN(s) || isNaN(e) || e <= s || e - s > 31 * 864e5) throw new HttpError(400, 'bad_date');
    neuf.DTSTART = `DTSTART:${utcStamp(s)}`; neuf.DTEND = `DTEND:${utcStamp(e)}`;
  }
  if (typeof ch.title === 'string' && ch.title.trim()) neuf.SUMMARY = `SUMMARY:${icsEsc(ch.title.trim())}`;
  if (typeof ch.location === 'string') neuf.LOCATION = ch.location.trim() ? `LOCATION:${icsEsc(ch.location.trim())}` : null;
  if (typeof ch.description === 'string') neuf.DESCRIPTION = ch.description.trim() ? `DESCRIPTION:${icsEsc(ch.description.trim(), 1800)}` : null;
  const ajout = typeof ch.ajout === 'string' ? ch.ajout.trim().slice(0, 1500) : '';
  const seul = ch.seul != null ? String(ch.seul).slice(0, 40) : '';
  if (!Object.keys(neuf).length && !ajout && !(seul && (ch.retirer === true || ch.remettre === true))) throw new HttpError(400, 'nothing_to_change');
  return retouche(env, target.href, text => {
  if (seul) return uneDate(text, seul, ch, neuf, ajout);
  const L = lignes(text);
  // une répétition se lit dans le rendez-vous seulement : l'iPhone joint la définition du fuseau, qui a sa propre règle (le changement d'heure)
  const v = L.slice(L.indexOf('BEGIN:VEVENT'), L.indexOf('END:VEVENT'));
  if (L.filter(l => l === 'BEGIN:VEVENT').length !== 1 || v.some(l => /^(RRULE|RDATE|RECURRENCE-ID)[:;]/.test(l))) throw new HttpError(409, 'event_recurring');
  return ecrit(reecris(L, neuf, ajout));
  });
}

async function deleteEvent(env, href) {
  const target = rdvDe(await calendars(env), href);
  try { await dav(env, target.href, 'DELETE', null, null); } catch (e) { if (e.code !== 'event_gone') throw e; } // déjà supprimé : c'est ce qu'on voulait
  return { ok: true };
}

/* Remplace les alarmes d'un événement existant (toutes ses occurrences) : GET de l'ICS, VALARM retirés puis
 * ajoutés avant chaque END:VEVENT, PUT avec If-Match (jamais d'écrasement d'une modification faite entre-temps). */
async function setAlarms(env, href, alarms) {
  const target = rdvDe(await calendars(env), href);
  await retouche(env, target.href, text => {
  const unf = text.replace(/\r\n[ \t]/g, '').replace(/\n[ \t]/g, '').split(/\r?\n/);
  const out = []; let skip = 0, title = '';
  for (const l of unf) {
    if (l === 'BEGIN:VALARM') { skip++; continue; }
    if (skip) { if (l === 'END:VALARM') skip--; continue; }
    if (/^SUMMARY[:;]/.test(l)) title = l.slice(l.indexOf(':') + 1).replace(/\\([,;\\])/g, '$1').replace(/\\n/gi, ' ');
    if (l === 'END:VEVENT') out.push(...valarms(alarms, title));
    if (l !== '') out.push(l);
  }
  return out.map(l => l.replace(/(.{73})(?=.)/gu, '$1\r\n ')).join('\r\n') + '\r\n';
  });
  return { ok: true, alarms: cleanAlarms(alarms) };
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

/* ---------------- téléviseur (lecture seule) ----------------
 * La TV fabrique elle-même son jeton (« t.… ») et le garde : le serveur n'en connaît que l'empreinte SHA-256, posée par le propriétaire.
 * Ce jeton n'ouvre que GET /api/tv : agenda de deux jours, tâches à faire, sport, ville. Ni mails, ni notes, ni documents, aucune écriture.
 * Deux exceptions, coupées au départ et permises une par une dans l'app : /api/tv/maison, pour commander la maison connectée (maison.js),
 * et /api/tv/virgile + /api/tv/voix, pour poser une question à l'assistant et entendre sa réponse (tv-virgile.js).
 * Une page de TV n'a pas d'origine web, d'où le CORS ouvert : il n'y a pas de cookie, seul le jeton donne accès. */
const TV_CORS = { 'Access-Control-Allow-Origin': '*', 'Access-Control-Allow-Methods': 'GET, OPTIONS', 'Access-Control-Allow-Headers': 'Authorization', 'Access-Control-Max-Age': '86400' };
const TV_ORDRES = ['/api/tv/maison', '/api/tv/virgile', '/api/tv/voix'];
const TV_MAISON_CORS = { ...TV_CORS, 'Access-Control-Allow-Methods': 'GET, POST, OPTIONS', 'Access-Control-Allow-Headers': 'Authorization, Content-Type' };

/* L'empreinte de la TV si son jeton est le bon, sinon 401 */
async function tvAcces(req, env) {
  const tok = (/^Bearer\s+(t\.[\w-]{43})$/.exec(req.headers.get('Authorization') || '') || [])[1];
  if (!tok) throw new HttpError(401, 'unauthorized');
  const ref = await env.OMNI.get('tv:acces', { type: 'json' });
  if (!ref?.h) throw new HttpError(401, 'unauthorized');
  const a = enc.encode(hex(await sha256(tok))), b = enc.encode(ref.h);
  if (a.length !== b.length || !crypto.subtle.timingSafeEqual(a, b)) throw new HttpError(401, 'unauthorized');
  return ref.h;
}

async function tvLire(req, env) {
  await tvAcces(req, env);
  const now = new Date(), P = parisNow(now), minuit = new Date(Math.floor(now.getTime() / 6e4) * 6e4 - P.min * 6e4);
  const [ev, sport, tasks, prefs, sante] = await Promise.allSettled([
    events(env, minuit, new Date(minuit.getTime() + 48 * 3600e3)), notionQuery(env, env.NOTION_SPORT_DB),
    readList(env, 'tasks'), readList(env, 'prefs'), stock(env, 'sante').then(r => r.json())]);
  const ok = x => x.status === 'fulfilled' ? x.value : null, court = (x, n) => String(x || '').slice(0, n);
  const moi = (ok(prefs) || []).find(x => x.id === 'main') || {}, jours = ok(sante) || {}, lignes = ok(sport) || [], c = moi.city;
  const lundi = Date.parse(P.date + 'T00:00:00Z') - (P.dow - 1) * 864e5, ligne = n => lignes.find(x => String(x.Jour || '').trim().startsWith(n + ' '));
  const semaine = [1, 2, 3, 4, 5, 6, 7].map(n => n > P.dow ? 0 : Math.round(Math.max(+ligne(n)?.['Pas du jour'] || 0, +jours[new Date(lundi + (n - 1) * 864e5).toISOString().slice(0, 10)]?.steps || 0)));
  const seance = ligne(P.dow);
  return {
    now: now.toISOString(), prenom: court(moi.name, 40) || null,
    ville: c?.name && Number.isFinite(+c.lat) && Number.isFinite(+c.lon) ? { nom: court(c.name, 60), lat: +(+c.lat).toFixed(2), lon: +(+c.lon).toFixed(2) } : null,
    events: ok(ev)?.slice(0, 40).map(e => ({ title: court(e.title, 120), start: e.start, end: e.end, allDay: Boolean(e.allDay), location: court(e.location, 120) })) ?? null,
    tasks: ok(tasks)?.filter(t => !t.done).slice(0, 30).map(t => court(t.text, 160)) ?? null,
    sport: { seance: seance ? court(seance['Séance'], 80) || null : null, fait: Boolean(seance?.Fait), pas: semaine[P.dow - 1], but: +moi.stepGoal || null, semaine },
  };
}

/* ---------------- encodages ---------------- */

const enc = new TextEncoder();
const b64u = buf => btoa(String.fromCharCode(...new Uint8Array(buf))).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
const unb64u = s => { s = String(s).replace(/-/g, '+').replace(/_/g, '/'); const b = atob(s + '==='.slice((s.length + 3) % 4)), u = new Uint8Array(b.length); for (let i = 0; i < b.length; i++) u[i] = b.charCodeAt(i); return u; };
const hex = buf => [...new Uint8Array(buf)].map(x => x.toString(16).padStart(2, '0')).join('');
const concat = (...a) => { const out = new Uint8Array(a.reduce((n, x) => n + x.length, 0)); let o = 0; for (const x of a) { out.set(x, o); o += x.length; } return out; };
const eqBytes = (a, b) => { let d = a.length ^ b.length; for (let i = 0; i < a.length; i++) d |= a[i] ^ b[i % (b.length || 1)]; return d === 0; };   // même durée, que la différence soit au début ou à la fin
async function hmac(key, data) {
  const k = await crypto.subtle.importKey('raw', key, { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']);
  return new Uint8Array(await crypto.subtle.sign('HMAC', k, data));
}

/* CBOR minimal (lecture seule) : suffisant pour attestationObject et les clés COSE */
function cbor(bytes) {
  let o = 0;
  const len = ai => ai < 24 ? ai : ai === 24 ? bytes[o++] : ai === 25 ? (o += 2, (bytes[o - 2] << 8) | bytes[o - 1])
    : ai === 26 ? (o += 4, ((bytes[o - 4] << 24) >>> 0) + (bytes[o - 3] << 16) + (bytes[o - 2] << 8) + bytes[o - 1]) : (() => { throw new HttpError(400, 'bad_cbor'); })();
  const item = () => {
    const b = bytes[o++], mt = b >> 5, n = len(b & 31);
    if (mt === 0) return n;
    if (mt === 1) return -1 - n;
    if (mt === 2) { const v = bytes.slice(o, o + n); o += n; return v; }
    if (mt === 3) { const v = new TextDecoder().decode(bytes.slice(o, o + n)); o += n; return v; }
    if (mt === 4) return Array.from({ length: n }, item);
    if (mt === 5) { const m = new Map(); for (let i = 0; i < n; i++) { const k = item(); m.set(k, item()); } return m; }
    if (mt === 7) return n === 20 ? false : n === 21 ? true : null;
    throw new HttpError(400, 'bad_cbor');
  };
  const v = item();
  return { value: v, end: o };
}

/* ---------------- Face ID (passkeys WebAuthn) ---------------- */

const PUBLIC_ROUTES = ['/api/passkey/login/options', '/api/passkey/login', '/api/gmail/callback', '/api/sante/ingest', '/api/tv', '/api/tv/maison', '/api/tv/virgile', '/api/tv/voix', '/api/google/lier', '/api/google/jeton', '/api/google/maison'];
const SESSION_TTL = 12 * 3600;   // une session Face ID dure 12 h, puis Face ID est redemandé
const CHALLENGE_TTL = 300e3;

async function publicRoute(req, env, url) {
  const p = url.pathname.replace(/\/+$/, '');
  if (p === '/api/passkey/login/options' && req.method === 'POST') {
    const { rpId } = originInfo(req, env);
    const keys = await readPasskeys(env);
    if (!keys.length) throw new HttpError(404, 'no_passkey');
    return json({ challenge: await newChallenge(env, 'get'), rpId, timeout: 60000, userVerification: 'required', allowCredentials: keys.map(k => ({ type: 'public-key', id: k.id })) });
  }
  if (p === '/api/passkey/login' && req.method === 'POST') return json(await passkeyLogin(req, env));
  if (p === '/api/gmail/callback' && req.method === 'GET') return gmailCallback(env, url);
  if (p === '/api/sante/ingest' && req.method === 'POST') return json(await santeIngest(req, env));
  if (p.startsWith('/api/google/')) return googleRoute(p, req, env, async max => new TextDecoder().decode(await lireCorps(req, max))); // « Ok Google » : son propre jeton, ou un code à usage unique
  if (p === '/api/tv' && req.method === 'GET') return json(await tvLire(req, env));
  if (p === '/api/tv/maison') return maisonTv(req.method, await tvAcces(req, env), env, () => body(req), HttpError);
  if ((p === '/api/tv/virgile' || p === '/api/tv/voix') && req.method === 'POST') { await tvAcces(req, env); return virgileTv(p, env, await readList(env, 'prefs'), () => body(req), HttpError); }
  throw new HttpError(404, 'not_found');
}

function originInfo(req, env) {
  const origin = req.headers.get('Origin') || '';
  const allowed = String(env.ALLOWED_ORIGIN || '').split(',').map(s => s.trim()).filter(Boolean);
  if (!allowed.includes(origin)) throw new HttpError(403, 'bad_origin');
  return { origin, rpId: new URL(origin).hostname };
}

// Défi sans état : horodatage + aléa + HMAC. Sa clé est tirée au hasard et ne doit rien à OMNI_KEY : ce que voit un inconnu n'aide pas à deviner la clé d'accès.
const challengeKey = env => cleServeur(env, 'defi');
async function newChallenge(env, kind) {
  const ts = new Uint8Array(8); new DataView(ts.buffer).setBigUint64(0, BigInt(Date.now()));
  const body = concat(enc.encode(kind), ts, crypto.getRandomValues(new Uint8Array(16)));
  return b64u(concat(body, (await hmac(await challengeKey(env), body)).slice(0, 16)));
}
async function checkChallenge(env, ch, kind) {
  let raw; try { raw = unb64u(String(ch || '')); } catch { return false; }
  const kl = kind.length;
  if (raw.length !== kl + 8 + 16 + 16) return false;
  const body = raw.slice(0, -16), mac = raw.slice(-16);
  if (new TextDecoder().decode(body.slice(0, kl)) !== kind) return false;
  if (!eqBytes((await hmac(await challengeKey(env), body)).slice(0, 16), mac)) return false;
  const ts = Number(new DataView(body.buffer, body.byteOffset + kl, 8).getBigUint64(0));
  return Math.abs(Date.now() - ts) < CHALLENGE_TTL;
}

/* Chaque passkey porte la marque de la clé d'accès sous laquelle elle a été créée : changer OMNI_KEY déconnecte donc aussi les appareils avec Face ID. */
const marque = async env => hex((await sha256('oryn-marque:' + env.OMNI_KEY)).slice(0, 8));
async function readPasskeys(env) {
  const v = await env.OMNI.get('passkeys', { type: 'json' }), L = Array.isArray(v) ? v : [], k = await marque(env);
  if (L.some(x => !x.k)) { for (const x of L) x.k ||= k; await env.OMNI.put('passkeys', JSON.stringify(L)).catch(() => {}); } // créées avant cette marque
  return L.filter(x => x.k === k);
}

async function passkeyRegisterOptions(req, env) {
  const { rpId } = originInfo(req, env);
  const keys = await readPasskeys(env);
  return {
    challenge: await newChallenge(env, 'create'),
    rp: { id: rpId, name: 'Oryn' },
    user: { id: b64u(enc.encode('omni-owner')), name: 'Oryn', displayName: 'Oryn' },
    pubKeyCredParams: [{ type: 'public-key', alg: -7 }, { type: 'public-key', alg: -257 }],
    authenticatorSelection: { authenticatorAttachment: 'platform', residentKey: 'preferred', userVerification: 'required' },
    attestation: 'none', timeout: 60000,
    excludeCredentials: keys.map(k => ({ type: 'public-key', id: k.id })),
  };
}

async function checkClientData(env, b64, type, origin, kind) {
  let cd;
  try { cd = JSON.parse(new TextDecoder().decode(unb64u(b64))); } catch { throw new HttpError(400, 'bad_client_data'); }
  if (cd.type !== type) throw new HttpError(400, 'bad_client_data');
  if (cd.origin !== origin) throw new HttpError(403, 'bad_origin');
  if (!(await checkChallenge(env, cd.challenge, kind))) throw new HttpError(400, 'challenge_expired');
  return cd;
}

async function parseAuthData(ad, rpId) {
  if (ad.length < 37) throw new HttpError(400, 'bad_auth_data');
  if (!eqBytes(ad.slice(0, 32), await sha256(rpId))) throw new HttpError(403, 'bad_rp');
  const flags = ad[32];
  if (!(flags & 0x01) || !(flags & 0x04)) throw new HttpError(403, 'user_not_verified');
  return { flags, signCount: new DataView(ad.buffer, ad.byteOffset + 33, 4).getUint32(0), rest: ad.slice(37) };
}

function coseToJwk(cose) {
  const kty = cose.get(1), alg = cose.get(3);
  if (kty === 2 && alg === -7 && cose.get(-1) === 1) return { alg: -7, jwk: { kty: 'EC', crv: 'P-256', x: b64u(cose.get(-2)), y: b64u(cose.get(-3)) } };
  if (kty === 3 && alg === -257) return { alg: -257, jwk: { kty: 'RSA', n: b64u(cose.get(-1)), e: b64u(cose.get(-2)), alg: 'RS256' } };
  throw new HttpError(400, 'unsupported_key');
}

async function passkeyRegister(req, env) {
  const { origin, rpId } = originInfo(req, env);
  const b = await body(req, 16e3);
  await checkClientData(env, b.clientDataJSON, 'webauthn.create', origin, 'create');
  let att; try { att = cbor(b64In(b.attestationObject)).value; } catch (e) { if (e instanceof HttpError) throw e; throw new HttpError(400, 'bad_attestation'); }
  if (!(att instanceof Map)) throw new HttpError(400, 'bad_attestation');
  const ad = att.get('authData');
  if (!(ad instanceof Uint8Array) || ad.length < 37) throw new HttpError(400, 'bad_attestation');
  const { flags, signCount, rest } = await parseAuthData(ad, rpId);
  if (!(flags & 0x40)) throw new HttpError(400, 'no_credential');
  const idLen = (rest[16] << 8) | rest[17];
  const credId = rest.slice(18, 18 + idLen);
  const { alg, jwk } = coseToJwk(cbor(rest.slice(18 + idLen)).value);
  const id = b64u(credId);
  const keys = (await readPasskeys(env)).filter(k => k.id !== id);
  keys.push({ id, alg, jwk, signCount, name: String(b.name || 'iPhone').slice(0, 40), created: Date.now(), k: await marque(env) });
  await env.OMNI.put('passkeys', JSON.stringify(keys.slice(-10)));
  return { ok: true, ...(await newSession(env, id)) };
}

// Signature ECDSA WebAuthn (DER) → format brut r||s attendu par WebCrypto
function derToRaw(der) {
  let o = 2; if (der[1] & 0x80) o += der[1] & 0x7f;
  const int = () => { o++; const l = der[o++]; let v = der.slice(o, o + l); o += l; while (v.length > 32 && v[0] === 0) v = v.slice(1); const out = new Uint8Array(32); out.set(v, 32 - v.length); return out; };
  return concat(int(), int());
}

async function passkeyLogin(req, env) {
  const { origin, rpId } = originInfo(req, env);
  const b = await body(req, 16e3);
  const key = (await readPasskeys(env)).find(k => k.id === b.id);
  if (!key) throw new HttpError(401, 'unknown_passkey');
  const cd = await checkClientData(env, b.clientDataJSON, 'webauthn.get', origin, 'get');
  const ad = b64In(b.authenticatorData);
  if (ad.length < 37) throw new HttpError(400, 'bad_auth_data');
  await parseAuthData(ad, rpId);
  const data = concat(ad, await sha256(new TextDecoder().decode(b64In(b.clientDataJSON))));
  const ec = key.alg === -7;
  const pub = await crypto.subtle.importKey('jwk', key.jwk, ec ? { name: 'ECDSA', namedCurve: 'P-256' } : { name: 'RSASSA-PKCS1-v1_5', hash: 'SHA-256' }, false, ['verify']);
  const sig = b64In(b.signature);
  const ok = await crypto.subtle.verify(ec ? { name: 'ECDSA', hash: 'SHA-256' } : 'RSASSA-PKCS1-v1_5', pub, ec ? derToRaw(sig) : sig, data);
  if (!ok) throw new HttpError(401, 'bad_signature');
  if (!(await premiereFois(env, hex(await sha256(cd.challenge))))) throw new HttpError(400, 'challenge_used');
  return newSession(env, key.id);
}

async function newSession(env, cred) {
  const token = 's.' + b64u(crypto.getRandomValues(new Uint8Array(32)));
  const expires = Date.now() + SESSION_TTL * 1000;
  await env.OMNI.put('sess:' + hex(await sha256(token)), JSON.stringify({ cred, expires }), { expirationTtl: SESSION_TTL });
  return { token, expires, cred };
}
async function sessionOf(env, token) {
  const s = await env.OMNI.get('sess:' + hex(await sha256(token)), { type: 'json' });
  if (!s || s.expires < Date.now()) return null;
  // une passkey supprimée invalide aussitôt ses sessions
  return (await readPasskeys(env)).some(k => k.id === s.cred) ? s : null;
}

/* ---------------- Web Push (RFC 8291 + VAPID RFC 8292) ---------------- */

async function vapid(env) {
  let v = await env.OMNI.get('push:vapid', { type: 'json' });
  if (!v) {
    const kp = await crypto.subtle.generateKey({ name: 'ECDSA', namedCurve: 'P-256' }, true, ['sign', 'verify']);
    v = { jwk: await crypto.subtle.exportKey('jwk', kp.privateKey), pub: b64u(await crypto.subtle.exportKey('raw', kp.publicKey)) };
    await env.OMNI.put('push:vapid', JSON.stringify(v));
  }
  return v;
}
async function readSubs(env) { const v = await env.OMNI.get('push:subs', { type: 'json' }); return Array.isArray(v) ? v : []; }

async function vapidAuth(env, endpoint) {
  const v = await vapid(env);
  const key = await crypto.subtle.importKey('jwk', v.jwk, { name: 'ECDSA', namedCurve: 'P-256' }, false, ['sign']);
  const sub = (String(env.ALLOWED_ORIGIN || '').split(',')[0].trim() || 'https://example.com') + '/omni/';
  const head = b64u(enc.encode(JSON.stringify({ typ: 'JWT', alg: 'ES256' })));
  const body = b64u(enc.encode(JSON.stringify({ aud: new URL(endpoint).origin, exp: Math.floor(Date.now() / 1000) + 12 * 3600, sub })));
  const sig = await crypto.subtle.sign({ name: 'ECDSA', hash: 'SHA-256' }, key, enc.encode(head + '.' + body));
  return `vapid t=${head}.${body}.${b64u(sig)}, k=${v.pub}`;
}

async function encryptPush(sub, payload) {
  const uaPub = unb64u(sub.keys.p256dh), secret = unb64u(sub.keys.auth);
  const eph = await crypto.subtle.generateKey({ name: 'ECDH', namedCurve: 'P-256' }, true, ['deriveBits']);
  const asPub = new Uint8Array(await crypto.subtle.exportKey('raw', eph.publicKey));
  const uaKey = await crypto.subtle.importKey('raw', uaPub, { name: 'ECDH', namedCurve: 'P-256' }, false, []);
  const shared = new Uint8Array(await crypto.subtle.deriveBits({ name: 'ECDH', public: uaKey }, eph.privateKey, 256));
  const prkKey = await hmac(secret, shared);
  const ikm = await hmac(prkKey, concat(enc.encode('WebPush: info\0'), uaPub, asPub, new Uint8Array([1])));
  const salt = crypto.getRandomValues(new Uint8Array(16));
  const prk = await hmac(salt, ikm);
  const cek = (await hmac(prk, concat(enc.encode('Content-Encoding: aes128gcm\0'), new Uint8Array([1])))).slice(0, 16);
  const nonce = (await hmac(prk, concat(enc.encode('Content-Encoding: nonce\0'), new Uint8Array([1])))).slice(0, 12);
  const k = await crypto.subtle.importKey('raw', cek, 'AES-GCM', false, ['encrypt']);
  const ct = new Uint8Array(await crypto.subtle.encrypt({ name: 'AES-GCM', iv: nonce }, k, concat(enc.encode(JSON.stringify(payload)), new Uint8Array([2]))));
  const rs = new Uint8Array(4); new DataView(rs.buffer).setUint32(0, 4096);
  return concat(salt, rs, new Uint8Array([asPub.length]), asPub, ct);
}

async function pushAll(env, payload) {
  const subs = await readSubs(env);
  let sent = 0; const dead = [];
  await Promise.all(subs.map(async s => {
    try {
      const r = await fetch(s.endpoint, { method: 'POST', body: await encryptPush(s, payload), headers: {
        'Authorization': await vapidAuth(env, s.endpoint), 'Content-Encoding': 'aes128gcm', 'Content-Type': 'application/octet-stream', 'TTL': '3600', 'Urgency': 'high' } });
      if (r.status === 404 || r.status === 410) dead.push(s.endpoint); else if (r.ok) sent++; else console.error('push', r.status, await r.text());
    } catch (e) { console.error('push', e.message); }
  }));
  // relire juste avant d'écrire : un abonnement créé pendant l'envoi n'est pas perdu
  if (dead.length) await env.OMNI.put('push:subs', JSON.stringify((await readSubs(env)).filter(s => !dead.includes(s.endpoint))));
  return sent;
}

/* ---------------- rappels (cron toutes les 5 min) ---------------- */

const NOTIF_DEFAULT = { ev: true, evMin: 15, sport: true, sportTime: '18:00', docs: true, study: false, studyTime: '20:00', studyVoix: false, mail: true, mailFrom: [], idee: true, ideeTime: '18:30' };

function parisNow(d = new Date()) {
  const p = Object.fromEntries(new Intl.DateTimeFormat('en-CA', { timeZone: 'Europe/Paris', hourCycle: 'h23', year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', weekday: 'short' }).formatToParts(d).map(x => [x.type, x.value]));
  return { date: `${p.year}-${p.month}-${p.day}`, min: +p.hour * 60 + +p.minute, dow: ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'].indexOf(p.weekday) + 1 };
}
const hm2min = s => { const m = /^(\d{1,2}):(\d{2})$/.exec(s || ''); return m ? +m[1] * 60 + +m[2] : null; };
// Une seule fois par clé : la marque n'est écrite que lorsqu'on envoie vraiment.
/* ---------------- Gmail (OAuth 2.0) ----------------
 * Le jeton de rafraîchissement reste dans KV (gmail:auth), jamais côté navigateur.
 * Portée gmail.modify : lire, marquer lu/non lu, archiver, mettre à la corbeille (récupérable 30 jours), envoyer.
 * Jamais de suppression définitive (il faudrait la portée complète mail.google.com). */
const GMAIL_SCOPE = 'https://www.googleapis.com/auth/gmail.modify';
const GAPI = 'https://gmail.googleapis.com/gmail/v1/users/me';
const stateKey = env => cleServeur(env, 'gmail');
async function gmailAuthUrl(req, env, url) {
  if (!env.GMAIL_CLIENT_ID || !env.GMAIL_CLIENT_SECRET) throw new HttpError(503, 'gmail_not_configured');
  const { ret } = await souple(req, 16e3);
  const allowed = String(env.ALLOWED_ORIGIN || '').split(',').map(x => x.trim()).filter(Boolean);
  const back = allowed.some(o => String(ret || '').startsWith(o + '/')) ? String(ret).slice(0, 300) : allowed[0] + '/';
  const body = enc.encode(JSON.stringify({ t: Date.now(), r: back }));
  const state = b64u(body) + '.' + b64u((await hmac(await stateKey(env), body)).slice(0, 16));
  const q = new URLSearchParams({ client_id: env.GMAIL_CLIENT_ID, redirect_uri: url.origin + '/api/gmail/callback', response_type: 'code', scope: GMAIL_SCOPE, access_type: 'offline', prompt: 'consent', include_granted_scopes: 'true', state });
  return { url: 'https://accounts.google.com/o/oauth2/v2/auth?' + q };
}
async function gmailCallback(env, url) {
  const [b, mac] = String(url.searchParams.get('state') || '').split('.');
  let st = null;
  try { const body = unb64u(b); if (eqBytes((await hmac(await stateKey(env), body)).slice(0, 16), unb64u(mac))) st = JSON.parse(new TextDecoder().decode(body)); } catch (e) {}
  if (!st || Date.now() - st.t > 15 * 60e3) throw new HttpError(400, 'bad_state');
  const back = (ok, why) => new Response(null, { status: 302, headers: { Location: st.r.replace(/#.*$/, '') + '#reglages?gmail=' + (ok ? 'ok' : encodeURIComponent(why || 'erreur')) } });
  if (url.searchParams.get('error')) return back(false, url.searchParams.get('error'));
  const r = await fetch('https://oauth2.googleapis.com/token', { method: 'POST', headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({ code: url.searchParams.get('code') || '', client_id: env.GMAIL_CLIENT_ID, client_secret: env.GMAIL_CLIENT_SECRET, redirect_uri: url.origin + '/api/gmail/callback', grant_type: 'authorization_code' }) });
  const t = await r.json().catch(() => ({}));
  if (!r.ok || !t.refresh_token) { console.error('gmail token', r.status, t.error); return back(false, t.error || 'no_refresh_token'); }
  await env.OMNI.put('gmail:at', t.access_token, { expirationTtl: Math.max(60, (t.expires_in || 3600) - 120) });
  const prof = await fetch(GAPI + '/profile', { headers: { Authorization: 'Bearer ' + t.access_token } }).then(x => x.json()).catch(() => ({}));
  await env.OMNI.put('gmail:auth', JSON.stringify({ refresh: t.refresh_token, email: prof.emailAddress || null, at: Date.now() }));
  await env.OMNI.delete('gmail:perdu'); gmTok = { v: t.access_token, exp: Date.now() + 6e5 };
  return back(true);
}
/* Jeton d'accès Gmail : un seul renouvellement à la fois (les appels parallèles partagent la même promesse),
 * gardé aussi en mémoire de l'isolat ; l'écriture du cache KV ne fait jamais échouer l'appel. */
let gmTok = null, gmTokP = null;
async function gmailToken(env, refuse) {   // refuse : le jeton que Google vient de rejeter, à ne pas reprendre
  if (gmTok && gmTok.exp > Date.now() && gmTok.v !== refuse) return gmTok.v;
  if (gmTokP) return gmTokP;
  gmTokP = (async () => {
    const c = await env.OMNI.get('gmail:at');
    if (c && c !== refuse) { gmTok = { v: c, exp: Date.now() + 120e3 }; return c; }
    const a = await env.OMNI.get('gmail:auth', { type: 'json' });
    if (!a?.refresh) throw new HttpError(409, 'gmail_not_connected');
    const r = await fetch('https://oauth2.googleapis.com/token', { method: 'POST', headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      body: new URLSearchParams({ client_id: env.GMAIL_CLIENT_ID, client_secret: env.GMAIL_CLIENT_SECRET, refresh_token: a.refresh, grant_type: 'refresh_token' }), signal: AbortSignal.timeout(15e3) });
    const t = await r.json().catch(() => ({}));
    if (!r.ok) { if (t.error === 'invalid_grant') { await env.OMNI.put('gmail:perdu', JSON.stringify({ le: Date.now(), depuis: a.at || null }), { expirationTtl: 60 * 86400 }); await env.OMNI.delete('gmail:auth'); } throw new HttpError(502, 'gmail_auth_failed', t.error); }
    const ttl = Math.max(60, (t.expires_in || 3600) - 120);
    await env.OMNI.put('gmail:at', t.access_token, { expirationTtl: ttl }).catch(() => {});
    gmTok = { v: t.access_token, exp: Date.now() + Math.min(ttl, 600) * 1000 };
    return t.access_token;
  })().finally(() => { gmTokP = null; });
  return gmTokP;
}
async function gmail(env, path, method = 'GET', body) {
  const va = jeton => fetch(GAPI + path, { method, headers: { Authorization: 'Bearer ' + jeton, ...(body ? { 'Content-Type': 'application/json' } : {}) }, body: body ? JSON.stringify(body) : undefined, signal: AbortSignal.timeout(20e3) });
  let j = await gmailToken(env), r = await va(j);
  if (r.status === 401) { await env.OMNI.delete('gmail:at').catch(() => {}); r = await va(j = await gmailToken(env, j)); } // jeton refusé avant l'heure : un neuf, une seule fois (rien n'a été fait)
  if (!r.ok) throw new HttpError(502, 'gmail_error', r.status + ' ' + (await r.text()).slice(0, 200));
  const t = await r.text();
  return t ? JSON.parse(t) : {};
}
const hdr = (m, n) => (m.payload?.headers || []).find(h => h.name.toLowerCase() === n.toLowerCase())?.value || '';
function fromParts(v) { const m = /^\s*"?([^"<]*?)"?\s*<([^>]+)>/.exec(v || ''); return m ? { name: m[1].trim() || m[2], email: m[2].toLowerCase() } : { name: v || '', email: String(v || '').toLowerCase() }; }
const slim = m => ({ id: m.id, thread: m.threadId, from: fromParts(hdr(m, 'From')), subject: hdr(m, 'Subject') || '(sans objet)', date: Number(m.internalDate) || Date.parse(hdr(m, 'Date')) || null, snippet: decodeXml(m.snippet || ''), unread: (m.labelIds || []).includes('UNREAD'), important: (m.labelIds || []).includes('IMPORTANT') });
const GM_FRESH = 'in:inbox is:unread category:primary newer_than:7d';
async function gmailList(env, q, n, page = '') {
  const pg = /^[\w-]{1,200}$/.test(page) ? '&pageToken=' + page : '';
  const [list, inbox, fresh] = await Promise.all([gmail(env, `/messages?maxResults=${n}${pg}&q=${encodeURIComponent(String(q).slice(0, 200))}`), gmail(env, '/labels/INBOX'),
    pg ? null : gmail(env, '/messages?maxResults=100&fields=messages(id),nextPageToken&q=' + encodeURIComponent(GM_FRESH)).catch(() => null)]);
  const msgs = await Promise.all((list.messages || []).map(x => gmail(env, `/messages/${x.id}?format=metadata&metadataHeaders=From&metadataHeaders=To&metadataHeaders=Subject&metadataHeaders=Date`)));
  // badge : non lus de la boîte Principale reçus ces 7 derniers jours (le compteur INBOX inclut Promotions/Réseaux sociaux et les vieux mails jamais ouverts)
  return { unread: fresh ? (fresh.messages || []).length : inbox.messagesUnread || 0, unreadMore: !!fresh?.nextPageToken, unreadAll: inbox.messagesUnread || 0, total: inbox.messagesTotal || 0, estimate: list.resultSizeEstimate || 0, next: list.nextPageToken || null, messages: msgs.map(x => ({ ...slim(x), to: fromParts(hdr(x, 'To')) })) };
}
/* Actions groupées. lu/non lu/archiver/remettre en réception : un seul appel batchModify (≤ 500 ids).
 * Corbeille / restaurer : un appel par mail (≤ 40, limite de sous-requêtes du plan gratuit) ; le navigateur découpe. */
const GM_MOD = { read: { removeLabelIds: ['UNREAD'] }, unread: { addLabelIds: ['UNREAD'] }, archive: { removeLabelIds: ['INBOX'] }, inbox: { addLabelIds: ['INBOX'] } };
async function gmailBatch(env, b) {
  const ids = [...new Set(Array.isArray(b?.ids) ? b.ids : [])];
  const a = b?.action;
  if (!ids.length || !ids.every(i => typeof i === 'string' && /^[0-9a-f]{8,32}$/.test(i))) throw new HttpError(400, 'bad_ids');
  if (GM_MOD[a]) {
    if (ids.length > 500) throw new HttpError(400, 'too_many');
    await gmail(env, '/messages/batchModify', 'POST', { ids, ...GM_MOD[a] });
  } else if (a === 'trash' || a === 'untrash') {
    if (ids.length > 40) throw new HttpError(400, 'too_many');
    await gmailToken(env);
    await Promise.all(ids.map(i => gmail(env, `/messages/${i}/${a}`, 'POST')));
  } else throw new HttpError(400, 'bad_action');
  return { ok: true, n: ids.length };
}
/* « Tout marquer comme lu » sur toute la boîte (pas seulement les mails chargés à l'écran) :
 * liste d'abord tous les non-lus de la recherche par pages de 500 (marquer en route ferait sauter des mails à la page suivante), puis un batchModify par page
 * (≤ 10 pages = 5 000 mails, ≤ 21 sous-requêtes). Rend les identifiants marqués, pour pouvoir revenir en arrière ; « reste » : il y en a encore. */
async function gmailReadAll(env, b) {
  const q = (String(b?.q || 'in:inbox').slice(0, 200) + ' is:unread').trim();
  const L = [], ids = []; let page = '', reste = false;
  for (let i = 0; i < 10; i++) {
    const r = await gmail(env, '/messages?maxResults=500&fields=messages(id),nextPageToken&q=' + encodeURIComponent(q) + (page ? '&pageToken=' + page : ''));
    L.push(...(r.messages || []).map(m => m.id));
    page = /^[\w-]{1,200}$/.test(r.nextPageToken || '') ? r.nextPageToken : '';
    if (!page) break;
  }
  reste = !!page;
  for (let i = 0; i < L.length; i += 500) {
    const lot = L.slice(i, i + 500);
    try { await gmail(env, '/messages/batchModify', 'POST', { ids: lot, ...GM_MOD.read }); ids.push(...lot); }
    catch (e) { if (!ids.length) throw e; reste = true; break; } // une partie est faite : le dire, plutôt qu'une erreur
  }
  return { ok: true, n: ids.length, ids, reste };
}
/* Envoi : message MIME construit ici (en-têtes reconstruits, jamais recopiés tels quels → pas d'injection d'en-tête). */
const EMAIL_RE = /^[^\s@<>",;:()\[\]\\]+@[^\s@<>",;:()\[\]\\]+\.[^\s@<>",;:()\[\]\\]{2,}$/;
const utf8 = s => enc.encode(s);
function b64(bytes) { let s = ''; for (let i = 0; i < bytes.length; i += 0x8000) s += String.fromCharCode(...bytes.subarray(i, i + 0x8000)); return btoa(s); }
function mimeWord(s) {
  s = String(s).replace(/[\r\n\t]+/g, ' ').trim();
  if (/^[\x20-\x7e]*$/.test(s)) return s;
  const out = []; let cur = '';
  for (const ch of s) { if (utf8(cur + ch).length > 45) { out.push(cur); cur = ''; } cur += ch; }
  if (cur) out.push(cur);
  return out.map(c => '=?UTF-8?B?' + b64(utf8(c)) + '?=').join('\r\n ');
}
function addrList(v) {
  const parts = (Array.isArray(v) ? v : String(v || '').split(/[,;\n]+/)).map(x => String(x).trim()).filter(Boolean);
  if (parts.length > 20) throw new HttpError(400, 'mail_bad_to', 'max 20');
  return parts.map(x => {
    const m = /^\s*"?([^"<]*?)"?\s*<([^>]+)>\s*$/.exec(x), email = (m ? m[2] : x).trim(), name = m ? m[1].replace(/["\\]/g, '').trim() : '';
    if (!EMAIL_RE.test(email) || email.length > 254) throw new HttpError(400, 'mail_bad_to', email.slice(0, 80));
    return name ? (/^[\x20-\x7e]*$/.test(name) ? `"${name}" <${email}>` : `${mimeWord(name)} <${email}>`) : email;
  });
}
const cleanHdr = v => String(v || '').replace(/[\r\n]+/g, ' ').slice(0, 2000);
async function gmailSend(env, b) {
  const to = addrList(b?.to), cc = addrList(b?.cc);
  if (!to.length) throw new HttpError(400, 'mail_bad_to', 'vide');
  const text = String(b?.text || '').slice(0, 100000);
  let subject = String(b?.subject || '').slice(0, 300).trim();
  if (!text.trim() && !subject) throw new HttpError(400, 'mail_empty');
  const H = [];
  let threadId;
  if (b?.reply) {
    if (!/^[0-9a-f]{8,32}$/.test(b.reply)) throw new HttpError(400, 'bad_ids');
    const o = await gmail(env, `/messages/${b.reply}?format=metadata&metadataHeaders=Message-ID&metadataHeaders=References&metadataHeaders=Subject`);
    const mid = cleanHdr(hdr(o, 'Message-ID')), refs = cleanHdr(hdr(o, 'References'));
    if (mid) { H.push('In-Reply-To: ' + mid, 'References: ' + (refs ? refs + ' ' : '') + mid); }
    threadId = o.threadId;
    if (!subject) subject = hdr(o, 'Subject');
    if (subject && !/^re\s*:/i.test(subject)) subject = 'Re: ' + subject;
  }
  const body = b64(utf8(text.replace(/\r?\n/g, '\r\n'))).replace(/.{76}/g, '$&\r\n');
  const msg = ['To: ' + to.join(', '), ...(cc.length ? ['Cc: ' + cc.join(', ')] : []), 'Subject: ' + mimeWord(subject || '(sans objet)'), ...H,
    'MIME-Version: 1.0', 'Content-Type: text/plain; charset=UTF-8', 'Content-Transfer-Encoding: base64', '', body].join('\r\n');
  const raw = b64(utf8(msg)).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
  const r = await gmail(env, '/messages/send', 'POST', threadId ? { raw, threadId } : { raw });
  return { ok: true, id: r.id, thread: r.threadId };
}
function partText(part, mime) {
  if (!part) return '';
  if (part.mimeType === mime && part.body?.data) return new TextDecoder().decode(unb64u(part.body.data));
  for (const p of part.parts || []) { const t = partText(p, mime); if (t) return t; }
  return '';
}
const ENTITES = { nbsp: ' ', ensp: ' ', emsp: ' ', thinsp: ' ', zwnj: '', zwj: '', shy: '', lrm: '', rlm: '', rsquo: '’', lsquo: '‘', ldquo: '“', rdquo: '”', laquo: '«', raquo: '»', hellip: '…', ndash: '–', mdash: '—', bull: '•', middot: '·', euro: '€', copy: '©', reg: '®', trade: '™', deg: '°', oelig: 'œ', OElig: 'Œ', aelig: 'æ', AElig: 'Æ', szlig: 'ß', times: '×', rarr: '→', larr: '←' };
const ACCENTS = { acute: '\u0301', grave: '\u0300', circ: '\u0302', uml: '\u0308', cedil: '\u0327', tilde: '\u0303', ring: '\u030a' };
const entites = t => t.replace(/&([a-zA-Z]{2,8});/g, (x, n) => { if (Object.hasOwn(ENTITES, n)) return ENTITES[n]; const a = /^([a-zA-Z])(acute|grave|circ|uml|cedil|tilde|ring)$/.exec(n); return a ? (a[1] + ACCENTS[a[2]]).normalize('NFC') : x; });
const htmlToText = h => decodeXml(entites(sans(h, ['script', 'style', 'head'], '').replace(/<br\s*\/?>/gi, '\n').replace(/<\/(p|div|tr|li|h\d)>/gi, '\n').replace(/<[^<>]+>/g, ''))).replace(/\n{3,}/g, '\n\n').trim();
async function gmailRead(env, id) {
  const m = await gmail(env, `/messages/${id}?format=full`);
  let text = partText(m.payload, 'text/plain');
  if (!text) text = htmlToText(partText(m.payload, 'text/html'));
  return { ...slim(m), to: hdr(m, 'To'), text: text.slice(0, 60000) };
}
async function gmailAlerts(env, N, now) {
  const from = (N.mailFrom || []).map(x => String(x).toLowerCase().trim()).filter(Boolean);
  if (!N.mail || !from.length || !(await env.OMNI.get('gmail:auth'))) return;
  // recherche ciblée sur les expéditeurs suivis (peu de sous-requêtes : plan gratuit = 50 par passage du cron)
  const q = `in:inbox is:unread newer_than:1d {${from.slice(0, 20).map(f => 'from:"' + f.replace(/"/g, '') + '"').join(' ')}}`;
  const list = await gmail(env, `/messages?maxResults=5&q=${encodeURIComponent(q)}`);
  let n = 0;
  for (const x of list.messages || []) {
    if (await env.OMNI.get('sent:mail:' + x.id)) continue;
    if (++n > 3) break;                                   // le reste au passage suivant (5 min)
    const m = slim(await gmail(env, `/messages/${x.id}?format=metadata&metadataHeaders=From&metadataHeaders=Subject`));
    if (!from.some(f => m.from.email.includes(f) || m.from.name.toLowerCase().includes(f))) continue;
    await once(env, 'mail:' + m.id, 3 * 86400, () => pushAll(env, { title: m.from.name || m.from.email, body: m.subject, url: './#mails', tag: 'mail-' + m.id }));
  }
}

/* ---------------- Santé (raccourci iOS → Omni) ----------------
 * Jeton dédié « h.… » (seul son SHA-256 est gardé) : il ne permet QUE d'envoyer des mesures. */
const SANTE_SUM = ['steps', 'distance', 'energy', 'exercise', 'sleep'];
const SANTE_KEYS = [...SANTE_SUM, 'weight', 'hr'];
/* Durée écrite en toutes lettres (« 7 h 20 min », « 45 min », « 1 h », « 30 s ») → secondes ; null si ce n'en est pas une. */
function durSec(s) {
  const re = /(\d+(?:[.,]\d+)?)\s*(heures?|hours?|hrs?|h|minutes?|mins?|mn|min|secondes?|seconds?|secs?|s)(?![a-zà-ü])/gi;
  let m, t = 0, any = false;
  const rest = s.replace(re, '').replace(/[\s\u00a0\u202f,et&+-]/gi, '');
  if (rest) return null;
  while ((m = re.exec(s))) { any = true; const n = parseFloat(m[1].replace(',', '.')), u = m[2].toLowerCase(); t += n * (u[0] === 'h' ? 3600 : u[0] === 'm' ? 60 : 1); }
  return any ? t : null;
}
function num(v, mode, unit) {
  if (Array.isArray(v)) { const a = v.map(x => num(x, null, unit)).filter(x => x != null); if (!a.length) return null; return mode === 'sum' ? a.reduce((x, y) => x + y, 0) : mode === 'min' ? Math.min(...a) : a[a.length - 1]; }
  if (v == null || v === '') return null;
  if (typeof v === 'number') return isFinite(v) ? v : null;
  const lines = String(v).split(/[\n;]+/).map(x => x.trim()).filter(Boolean);
  if (lines.length > 1) return num(lines, mode, unit);
  if (unit) { const d = durSec(String(v)); if (d != null) return unit === 'h' ? d / 3600 : d / 60; }
  const s = String(v).replace(/[\s\u00a0\u202f]/g, '');
  const hms = /^(\d+):(\d{2})(?::(\d{2}))?$/.exec(s);                 // durée « 7:15:00 » → heures
  if (hms) { const h = +hms[1] + +hms[2] / 60 + +(hms[3] || 0) / 3600; return unit === 'min' ? h * 60 : h; }
  const hm = /^(\d{1,2})h(\d{1,2})$/i.exec(s);                          // « 7h20 »
  if (hm) { const h = +hm[1] + +hm[2] / 60; return unit === 'min' ? h * 60 : h; }
  const n = parseFloat(s.replace(/[^\d,.-]/g, '').replace(/,(?=\d+$)/, '.').replace(/,/g, ''));
  return isFinite(n) ? n : null;
}
async function santeIngest(req, env) {
  if (!(await jetonVaut(req, 'h', () => env.OMNI.get('sante:tok')))) throw new HttpError(401, 'unauthorized');
  const raw = await body(req, 8e6);
  const today = parisNow().date;
  // Deux formats : l'app « Health Auto Export » ({data:{metrics:[…]}}) ou le raccourci iOS (clés à plat).
  const metrics = raw.data?.metrics || raw.metrics;
  let perDay;
  if (Array.isArray(metrics)) perDay = haeParse(metrics);
  else {
    const date = /^\d{4}-\d{2}-\d{2}$/.test(raw.date || '') ? raw.date : today;
    const v = {};
    for (const k of SANTE_KEYS) { const x = num(raw[k], SANTE_SUM.includes(k) ? 'sum' : k === 'hr' ? 'min' : 'last', k === 'sleep' ? 'h' : k === 'exercise' ? 'min' : null); if (x != null && x >= 0) v[k] = x; }
    if (v.distance > 200) v.distance /= 1000;                       // mètres → km
    if (v.sleep > 24) v.sleep /= 60; if (v.sleep > 24) v.sleep /= 60; // minutes ou secondes → heures
    perDay = { [date]: v };
  }
  const min = new Date(Date.parse(today) - 120 * 864e5).toISOString().slice(0, 10), max = new Date(Date.parse(today) + 864e5).toISOString().slice(0, 10);
  for (const d of Object.keys(perDay)) {
    const v = perDay[d];
    if (d < min || d > max || !Object.keys(v).length) { delete perDay[d]; continue; }
    if (v.steps != null) v.steps = Math.round(v.steps);
    for (const k of ['distance', 'sleep', 'weight']) if (v[k] != null) v[k] = Math.round(v[k] * 100) / 100;
    for (const k of ['energy', 'exercise', 'hr']) if (v[k] != null) v[k] = Math.round(v[k]);
  }
  if (!Object.keys(perDay).length) {
    if (Array.isArray(metrics)) return { ok: true, saved: {}, note: 'aucune mesure reconnue' }; // l'app peut envoyer un lot vide : pas d'erreur
    throw new HttpError(400, 'no_values');
  }
  await stock(env, 'sante', { jours: perDay });
  // recopie des pas du jour dans Notion (ligne du jour de la semaine type)
  let notionOk = null;
  const st = perDay[today]?.steps;
  if (st != null && env.NOTION_TOKEN && env.NOTION_SPORT_DB) {
    try {
      const rows = await notionQuery(env, env.NOTION_SPORT_DB);
      const row = rows.find(r => String(r.Jour || '').trim().startsWith(parisNow().dow + ' '));
      if (row && Number(row['Pas du jour'] || 0) !== st) await notion(env, '/pages/' + row.id, 'PATCH', { properties: { 'Pas du jour': { number: st } } });
      notionOk = Boolean(row);
    } catch (e) { notionOk = false; console.error('sante notion', e.message); }
  }
  const ds = Object.keys(perDay).sort();
  return { ok: true, date: ds[ds.length - 1], saved: perDay[ds[ds.length - 1]], days: ds.length, notion: notionOk };
}
/* Format JSON de l'app « Health Auto Export » (REST API, version 2) :
 * {data:{metrics:[{name:'step_count', units:'count', data:[{date:'2026-12-17 00:00:00 +0100', qty:6420}]}, …]}}
 * La date est à l'heure du téléphone : ses 10 premiers caractères donnent le jour. Unités converties (mi, kJ, lb…). */
const HAE = { step_count: 'steps', walking_running_distance: 'distance', active_energy: 'energy', apple_exercise_time: 'exercise', resting_heart_rate: 'hrRest', heart_rate: 'hrMin', body_mass: 'weight', weight_body_mass: 'weight', sleep_analysis: 'sleep' };
function haeConv(k, u) {
  u = String(u || '').toLowerCase();
  if (k === 'distance') return u === 'mi' ? 1.609344 : u === 'm' ? 0.001 : u === 'ft' ? 0.0003048 : u === 'yd' ? 0.0009144 : 1;
  if (k === 'energy') return u === 'kj' ? 1 / 4.184 : 1;
  if (k === 'exercise') return u === 'hr' || u === 'h' ? 60 : u === 's' ? 1 / 60 : 1;
  if (k === 'weight') return u === 'lb' || u === 'lbs' ? 0.45359237 : u === 'g' ? 0.001 : u === 'st' ? 6.35029 : 1;
  if (k === 'sleep') return u === 'min' ? 1 / 60 : u === 's' ? 1 / 3600 : 1;
  return 1;
}
function haeParse(metrics) {
  const out = {};
  const day = x => { const d = String(x || '').slice(0, 10); return /^\d{4}-\d{2}-\d{2}$/.test(d) ? d : null; };
  const put = (d, k, f) => { if (!d) return; const o = out[d] || (out[d] = {}); o[k] = f(o[k]); };
  for (const m of metrics.slice(0, 300)) {
    const k = HAE[m?.name];
    if (!k || !Array.isArray(m.data)) continue;
    const c = haeConv(k, m.units);
    const pts = m.data.slice(0, 20000).filter(p => p && typeof p === 'object').sort((a, b) => String(a.date).localeCompare(String(b.date)));
    for (const p of pts) {
      if (k === 'sleep') {
        if (p.totalSleep != null || p.asleep != null || p.core != null || p.deep != null || p.rem != null) {  // données résumées : une ligne par nuit
          const t = Number(p.totalSleep) || ['asleep', 'core', 'deep', 'rem'].reduce((s, f) => s + (Number(p[f]) || 0), 0);
          if (t > 0) put(day(p.sleepEnd || p.inBedEnd || p.date), 'sleep', x => (x || 0) + t * c);
        } else if (p.qty != null && /asleep|core|rem|deep|unspecified/i.test(p.value || '')) {               // segments
          const q = Number(p.qty); if (q > 0) put(day(p.endDate || p.end || p.date), 'sleep', x => (x || 0) + q * c);
        }
        continue;
      }
      if (k === 'hrMin') { const v = Number(p.Min ?? p.min ?? p.qty); if (v > 0) put(day(p.date), k, x => x == null ? v : Math.min(x, v)); continue; }
      const v = Number(p.qty);
      if (!isFinite(v) || v < 0) continue;
      if (k === 'weight') put(day(p.date), k, () => v * c);
      else if (k === 'hrRest') put(day(p.date), k, x => x == null ? v : Math.min(x, v));
      else put(day(p.date), k, x => (x || 0) + v * c);
    }
  }
  const res = {};
  for (const [d, o] of Object.entries(out)) {
    const v = {};
    for (const k of ['steps', 'distance', 'energy', 'exercise', 'sleep', 'weight']) if (o[k] != null) v[k] = o[k];
    const hr = o.hrRest ?? o.hrMin;
    if (hr != null) v.hr = hr;
    res[d] = v;
  }
  return res;
}

async function once(env, key, ttl, fn) {
  if (await env.OMNI.get('sent:' + key)) return;
  const r = await fn();
  // marqué « envoyé » seulement si au moins une notification est partie (ou s'il n'y avait rien à envoyer : true)
  if (r === true || r > 0) await env.OMNI.put('sent:' + key, '1', { expirationTtl: ttl });
}
const due = (now, at) => at != null && now.min >= at && now.min < at + 120;

/* la question du soir, dite par l'enceinte : une fois, dans le quart d'heure choisi, jamais plus tard */
async function voixDuSoir(env, now = parisNow(), pause) {
  const P = await readList(env, 'prefs'), N = { ...NOTIF_DEFAULT, ...((P.find(p => p.id === 'main') || {}).notif || {}) }, at = hm2min(N.studyTime);
  if (!N.studyVoix || at == null || now.min < at || now.min >= at + 15) return false;
  await once(env, 'voix:' + now.date, 86400, () => ditLeSoir(env, P, Math.round(Date.parse(now.date + 'T00:00:00Z') / 864e5), pause)); return true;
}

async function runNotifications(env) {
  const subs = await readSubs(env);
  if (!subs.length) return;
  const prefs = (await readList(env, 'prefs')).find(p => p.id === 'main') || {};
  const N = { ...NOTIF_DEFAULT, ...(prefs.notif || {}) };
  const now = parisNow();

  // chaque bloc est isolé : une panne (Notion, iCloud, Gmail) n'empêche pas les autres rappels
  const safe = (name, p) => p.catch(e => console.error('cron ' + name, e.message));
  await safe('mail', gmailAlerts(env, N, now));
  await safe('atelier', atelierVeille(env, x => pushAll(env, x)));

  // Agenda : rappel général (N.evMin, si activé) + alarmes propres à chaque événement (VALARM iCloud, réglées dans Omni ou sur l'iPhone)
  if (env.ICLOUD_USER) await safe('ev', (async () => {
    const t = new Date(), lead = N.ev ? Math.max(0, Math.min(120, +N.evMin || 15)) : null;
    const evs = await events(env, new Date(t.getTime() - 15 * 60e3), new Date(t.getTime() + 25 * 3600e3));
    const hhmm = d => new Intl.DateTimeFormat('fr-FR', { timeZone: 'Europe/Paris', hour: '2-digit', minute: '2-digit' }).format(d);
    let sent = 0;
    for (const e of evs) {
      // journée entière : l'alarme se cale sur minuit (heure de Paris)
      const st = e.allDay ? zonedToUtc(+e.start.slice(0, 4), +e.start.slice(5, 7), +e.start.slice(8, 10), 0, 0, 0, 'Europe/Paris') : new Date(e.start);
      const trig = (e.alarms || []).map(a => ({ ...a }));
      if (lead != null && !e.allDay && !trig.some(a => a.m === lead)) trig.push({ m: lead, sound: false, gen: true });
      for (const a of trig) {
        const at = st.getTime() - a.m * 60e3;
        if (t < at || t - at > 10 * 60e3) continue;            // fenêtre de 10 min (cron toutes les 5 min)
        if (sent >= 4) return;                                  // plafond par passage (sous-requêtes), le reste au suivant
        const mins = Math.round((st - t) / 60e3);
        const when = e.allDay ? 'toute la journée' : `${hhmm(st)}${mins > 0 ? ` · dans ${mins >= 60 ? Math.floor(mins / 60) + ' h ' + String(mins % 60).padStart(2, '0') : mins + ' min'}` : ' · maintenant'}`;
        const key = 'ev:' + hex(await sha256(e.uid + e.start + ':' + a.m));
        await once(env, key, 2 * 86400, async () => {
          const n = await pushAll(env, { title: (a.sound ? '⏰ ' : '') + e.title, body: `${when}${e.location ? ' · ' + e.location : ''}`, url: './#agenda', tag: 'ev-' + e.uid + '-' + a.m, alarm: a.sound });
          if (n > 0) sent++;
          return n;
        });
      }
    }
  })());
  if (N.sport && due(now, hm2min(N.sportTime)) && env.NOTION_TOKEN) {
    await safe('sport', once(env, 'sport:' + now.date, 86400, async () => {
      const rows = await notionQuery(env, env.NOTION_SPORT_DB);
      const row = rows.find(r => String(r.Jour || '').trim().startsWith(now.dow + ' '));
      if (!row || row.Fait || /repos/i.test(row['Séance'] || '')) return true;
      return pushAll(env, { title: 'Séance du jour', body: `${row['Séance'] || 'Séance'} · le chrono est prêt.`, url: './#chrono', tag: 'sport' });
    }));
  }
  // l'idée du soir : ce que l'assistant a remarqué dans l'agenda. Une par jour au plus, jamais deux soirs de suite la même
  if (N.idee && env.ICLOUD_USER && due(now, hm2min(N.ideeTime))) await safe('idee', once(env, 'idee:' + now.date, 86400, async () => {
    const P = await readList(env, 'prefs'), jv = P.find(p => p.id === 'jv') || {}, off = (P.find(p => p.id === 'jvidees') || {}).off || {};
    if (jv.proactif === 0 || (jv.perm || {}).agenda === 'non') return true;
    const t = new Date(), i = ideeDuSoir(await events(env, t, new Date(t.getTime() + 8 * 864e5)), t, off); if (!i) return true;
    const cle = 'idee:' + hex(await sha256(i.cle)).slice(0, 32);
    if (await env.OMNI.get('sent:' + cle)) return true;
    const n = await pushAll(env, { title: `${String(jv.nom || '').trim().slice(0, 20) || 'Virgile'} a une idée`, body: i.body, url: './#holo?idee=1', tag: 'idee' });
    if (n > 0) await env.OMNI.put('sent:' + cle, '1', { expirationTtl: 5 * 86400 });
    return n;
  }));
  if (N.docs && due(now, 9 * 60)) {
    await safe('docs', once(env, 'docs:' + now.date, 86400, async () => {
      const today = Date.parse(now.date + 'T00:00:00Z');
      const soon = (await readList(env, 'docs')).map(d => ({ d, n: d.expires ? Math.round((Date.parse(d.expires + 'T00:00:00Z') - today) / 864e5) : null }))
        .filter(x => x.n != null && [60, 30, 7, 1, 0].includes(x.n));
      if (!soon.length) return true;
      return pushAll(env, { title: 'Coffre · document à renouveler', body: soon.map(x => `${x.d.name} : ${x.n ? 'expire dans ' + x.n + ' j' : 'expire aujourd’hui'}`).join('\n'), url: './#coffre', tag: 'docs' });
    }));
  }
  if (N.study && due(now, hm2min(N.studyTime)) && env.NOTION_TOKEN) {
    await safe('study', once(env, 'study:' + now.date, 86400, async () => {
      const ST = ['📥 À lire', '📖 Lu', '🗂️ Fiche relue'];
      const rows = (await notionQuery(env, env.NOTION_COURS_DB)).filter(r => ST.includes(r['Révision']));
      rows.sort((a, b) => ST.indexOf(a['Révision']) - ST.indexOf(b['Révision']));
      if (!rows.length) return true;
      return pushAll(env, { title: 'Révision du soir', body: `${rows[0].Cours} · ${rows[0]['Révision'].replace(/^\S+\s/, '')}. 25 min de focus ?`, url: './#etudes', tag: 'study' });
    }));
  }
}

function json(data, status = 200, headers = {}) {
  return new Response(JSON.stringify(data), { status, headers: { 'Content-Type': 'application/json; charset=utf-8', ...headers } });
}
