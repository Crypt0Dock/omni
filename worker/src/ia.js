/* L'assistant, côté serveur : quatre routes, toutes derrière la clé d'accès (elles passent par route() dans index.js).
     GET  /api/ia          ce qui est disponible (jamais de clé dans la réponse)
     POST /api/ia/tour     un tour de conversation : le modèle répond, ou demande des outils. Il n'exécute RIEN : c'est l'app qui vérifie, demande l'accord et agit
     POST /api/ia/ecoute   du son vers du texte (Whisper, Workers AI)
     GET  /api/ia/page     le texte d'une page web publique
   Fournisseurs, du plus prioritaire au moins prioritaire (ou forcé par IA_FOURNISSEUR) :
     anthropic   si le secret ANTHROPIC_API_KEY existe (payant, facturé par Anthropic)
     compatible  si IA_URL existe : OpenAI, ou un modèle local exposé en HTTPS (secrets IA_URL, IA_CLE, IA_MODELE)
     cloudflare  par défaut : Workers AI, dans la limite gratuite quotidienne. Au-delà, Cloudflare refuse ; rien n'est facturé sur le plan gratuit */

export class IaErreur extends Error { constructor(status, code, detail) { super(code); this.status = status; this.code = code; this.detail = detail; } }

const CF = ['@cf/google/gemma-4-26b-a4b-it', '@cf/openai/gpt-oss-120b', '@cf/zai-org/glm-4.7-flash'], OUIE = '@cf/openai/whisper-large-v3-turbo', CLAUDE = 'claude-opus-5-6';
const quel = env => { const f = String(env.IA_FOURNISSEUR || ''); if (f === 'anthropic' && env.ANTHROPIC_API_KEY || f === 'compatible' && env.IA_URL || f === 'cloudflare' && env.AI) return f; return env.ANTHROPIC_API_KEY ? 'anthropic' : env.IA_URL ? 'compatible' : env.AI ? 'cloudflare' : null; };
const modeleDe = (env, f) => f === 'anthropic' ? env.IA_MODELE || CLAUDE : f === 'compatible' ? env.IA_MODELE || '' : CF[0];

/* Limite simple, par instance du Worker : elle arrête une boucle folle, pas un attaquant (qui n'a de toute façon pas la clé). */
const passages = {};
function limite(k, n) { const t = Date.now(), L = (passages[k] || []).filter(x => t - x < 6e4); if (L.length >= n) throw new IaErreur(429, 'ia_trop'); L.push(t); passages[k] = L; }

/* ---------- ce que l'app envoie, vérifié avant tout appel ---------- */
const txt = (s, n) => String(s ?? '').slice(0, n);
function lis(b) {
  const M = Array.isArray(b.messages) ? b.messages : [], O = Array.isArray(b.outils) ? b.outils : []; if (!M.length || M.length > 60) throw new IaErreur(400, 'bad_body');
  const messages = M.map(m => { const role = m?.role; if (!['system', 'user', 'assistant', 'tool'].includes(role)) throw new IaErreur(400, 'bad_body');
    return { role, content: txt(m.content, 16000), ...(role === 'tool' ? { id: txt(m.id, 120), nom: txt(m.nom, 60) } : {}), ...(role === 'assistant' && Array.isArray(m.appels) ? { appels: m.appels.slice(0, 8).map(a => ({ id: txt(a?.id, 120), nom: txt(a?.nom, 60), args: a?.args && typeof a.args === 'object' ? a.args : {} })), brut: Array.isArray(m.brut) ? m.brut : null } : {}) }; });
  const outils = O.slice(0, 64).filter(o => /^[a-z][a-z0-9_]{2,40}$/.test(o?.nom)).map(o => ({ nom: o.nom, desc: txt(o.desc, 400), params: o.params && typeof o.params === 'object' ? o.params : { type: 'object', properties: {} } }));
  if (JSON.stringify(messages).length + JSON.stringify(outils).length > 160000) throw new IaErreur(413, 'ia_trop_long'); return { messages, outils };
}
const args = a => { if (a && typeof a === 'object') return a; try { const x = JSON.parse(a || '{}'); return x && typeof x === 'object' ? x : {}; } catch { return {}; } };

/* ---------- format « chat completion » : Workers AI et les services compatibles OpenAI ---------- */
const enChat = ({ messages, outils }) => ({
  messages: messages.map(m => m.role === 'tool' ? { role: 'tool', tool_call_id: m.id, name: m.nom, content: m.content } : m.appels?.length ? { role: 'assistant', content: m.content || '', tool_calls: m.appels.map(a => ({ id: a.id, type: 'function', function: { name: a.nom, arguments: JSON.stringify(a.args) } })) } : { role: m.role, content: m.content }),
  ...(outils.length ? { tools: outils.map(o => ({ type: 'function', function: { name: o.nom, description: o.desc, parameters: o.params } })), tool_choice: 'auto' } : {}),
});
function deChat(r, modele) {
  const m = r?.choices?.[0]?.message || r?.result?.choices?.[0]?.message || r?.result || r || {}, L = m.tool_calls || r?.tool_calls || [], brut = m.content ?? m.response ?? '';
  const texte = (typeof brut === 'string' ? brut : Array.isArray(brut) ? brut.map(x => x?.text || '').join('') : '').replace(/<think>[\s\S]*?<\/think>/g, '').trim();
  const appels = L.map((c, i) => ({ id: txt(c.id || 'a' + i + Date.now().toString(36), 120), nom: txt(c.function?.name || c.name, 60), args: args(c.function?.arguments ?? c.arguments) })).filter(a => a.nom); if (!texte && !appels.length) throw new Error('réponse vide'); return { texte, appels, modele };
}
async function cloudflare(env, q) {
  const e = []; for (const m of CF) { try { return deChat(await env.AI.run(m, { ...enChat(q), max_completion_tokens: 1200, temperature: .3 }), m); } catch (x) { const t = String(x?.message || x); e.push(m.split('/').pop() + ' : ' + t.slice(0, 140)); if (/neurons|daily|quota|4006/i.test(t)) throw new IaErreur(429, 'ia_quota'); } }
  throw new IaErreur(502, 'ia_erreur', e.join(' | '));
}
async function compatible(env, q) {
  const u = String(env.IA_URL).replace(/\/+$/, ''); if (!/^https:\/\//.test(u)) throw new IaErreur(500, 'ia_config'); const m = modeleDe(env, 'compatible'); if (!m) throw new IaErreur(500, 'ia_config', 'IA_MODELE manque');
  const r = await fetch(u + (/\/chat\/completions$/.test(u) ? '' : '/chat/completions'), { method: 'POST', headers: { 'Content-Type': 'application/json', ...(env.IA_CLE ? { Authorization: 'Bearer ' + env.IA_CLE } : {}) }, body: JSON.stringify({ model: m, ...enChat(q) }), signal: AbortSignal.timeout(45e3) });
  if (!r.ok) throw new IaErreur(r.status === 429 ? 429 : 502, r.status === 401 || r.status === 403 ? 'ia_cle' : r.status === 429 ? 'ia_quota' : 'ia_erreur', 'HTTP ' + r.status); return deChat(await r.json(), m);
}
/* ---------- Claude : SDK officiel. Les blocs de réflexion doivent revenir tels quels au tour suivant : ils voyagent dans « brut » ---------- */
async function anthropic(env, q) {
  const { default: Anthropic } = await import('@anthropic-ai/sdk'), client = new Anthropic({ apiKey: env.ANTHROPIC_API_KEY, maxRetries: 1, timeout: 45e3 }), model = modeleDe(env, 'anthropic'), messages = [];
  for (const m of q.messages) { if (m.role === 'system') continue;
    if (m.role === 'tool') { const b = { type: 'tool_result', tool_use_id: m.id, content: m.content }, d = messages.at(-1); if (d?.role === 'user' && Array.isArray(d.content)) d.content.push(b); else messages.push({ role: 'user', content: [b] }); }
    else if (m.appels?.length) messages.push({ role: 'assistant', content: m.brut || [...(m.content ? [{ type: 'text', text: m.content }] : []), ...m.appels.map(a => ({ type: 'tool_use', id: a.id, name: a.nom, input: a.args }))] }); else if (m.content) messages.push({ role: m.role, content: m.content }); }
  try {
    const r = await client.beta.messages.create({ model, max_tokens: 16000, thinking: { type: 'adaptive' }, output_config: { effort: 'low' }, betas: ['server-side-fallback-2026-07-01'], fallbacks: 'default', cache_control: { type: 'ephemeral' }, system: q.messages.filter(m => m.role === 'system').map(m => m.content).join('\n'), messages, tools: q.outils.map(o => ({ name: o.nom, description: o.desc, input_schema: o.params })) });
    if (r.stop_reason === 'refusal') return { texte: 'Je ne peux pas répondre à cette demande.', appels: [], modele: r.model }; const appels = r.stop_reason === 'tool_use' ? r.content.filter(b => b.type === 'tool_use').map(b => ({ id: b.id, nom: b.name, args: b.input || {} })) : [];
    return { texte: r.content.filter(b => b.type === 'text').map(b => b.text).join('').trim(), appels, modele: r.model, ...(appels.length ? { brut: r.content } : {}) };
  } catch (e) { if (e instanceof Anthropic.AuthenticationError || e instanceof Anthropic.PermissionDeniedError) throw new IaErreur(502, 'ia_cle'); if (e instanceof Anthropic.RateLimitError) throw new IaErreur(429, 'ia_quota'); throw new IaErreur(502, 'ia_erreur', String(e.message || e).slice(0, 200)); }
}
const FOURNIS = { cloudflare, compatible, anthropic };

/* ---------- écouter ---------- */
async function ecoute(env, b) {
  if (!env.AI) throw new IaErreur(503, 'ia_absente'); const a = String(b.audio || ''); if (a.length < 2000 || a.length > 2_000_000 || !/^[A-Za-z0-9+/]+=*$/.test(a)) throw new IaErreur(400, 'bad_audio');
  let r; try { r = await env.AI.run(OUIE, { audio: a, language: 'fr', task: 'transcribe', condition_on_previous_text: false, initial_prompt: 'Oryn, ajoute un rendez-vous dans mon agenda demain à 16h30. Mes tâches, mes mails, un focus, Notion, GitHub.' }); }
  catch (e) { const t = String(e?.message || e); throw /neurons|daily|quota|4006/i.test(t) ? new IaErreur(429, 'ia_quota') : new IaErreur(502, 'ecoute_erreur', t.slice(0, 160)); }
  return { texte: txt(r?.text ?? r?.result?.text, 2000).trim() };
}

/* ---------- lire une page publique : HTTPS seulement, jamais une adresse interne, chaque redirection revérifiée ---------- */
function adresse(s) { let u; try { u = new URL(s); } catch { throw new IaErreur(400, 'page_adresse'); } const h = u.hostname.toLowerCase();
  if (u.protocol !== 'https:' || u.username || u.password || u.port || !h.includes('.') || /^[\d.]+$|^\[|:/.test(h) || /(^|\.)(localhost|local|internal|intranet|lan|home|corp|arpa|onion|workers\.dev)$/.test(h)) throw new IaErreur(400, 'page_adresse'); return u; }
const ENT = { amp: '&', lt: '<', gt: '>', quot: '"', apos: '\'', nbsp: ' ', eacute: 'é', egrave: 'è', agrave: 'à', ecirc: 'ê', ccedil: 'ç', rsquo: '’', laquo: '«', raquo: '»', hellip: '…', ndash: '–', mdash: '—', euro: '€' };
const code = n => n > 31 && n < 0x110000 && !(n >= 0xd800 && n < 0xe000) ? String.fromCodePoint(n) : ' ';
const nature = h => h.replace(/<!--[\s\S]*?-->/g, ' ').replace(/<(script|style|noscript|svg|nav|footer|header|form|aside|iframe|template)\b[\s\S]*?<\/\1\s*>/gi, ' ').replace(/<(?:br|\/p|\/h\d|\/li|\/div|\/tr)\b[^>]*>/gi, '\n').replace(/<[^>]+>/g, ' ').replace(/&#x([0-9a-f]{1,6});/gi, (m, x) => code(parseInt(x, 16))).replace(/&#(\d{1,7});/g, (m, x) => code(+x)).replace(/&([a-z]{2,8});/gi, (m, x) => ENT[x.toLowerCase()] || ' ').replace(/[ \t\u00a0]+/g, ' ').replace(/\s*\n\s*/g, '\n').trim();
async function page(s) {
  let u = adresse(s), r; for (let i = 0; ; i++) { try { r = await fetch(u.href, { redirect: 'manual', headers: { 'User-Agent': 'Mozilla/5.0 (compatible; lecteur de page)', Accept: 'text/html,text/plain;q=.9' }, signal: AbortSignal.timeout(10e3) }); } catch { throw new IaErreur(502, 'page_injoignable'); } const l = r.headers.get('Location'); if (r.status >= 300 && r.status < 400 && l) { if (i >= 4) throw new IaErreur(502, 'page_injoignable'); u = adresse(new URL(l, u).href); continue; } break; }
  if (!r.ok) throw new IaErreur(502, 'page_injoignable', 'HTTP ' + r.status); if (!/^text\/(html|plain)|application\/xhtml/.test(r.headers.get('Content-Type') || '')) throw new IaErreur(415, 'page_type');
  const L = r.body.getReader(), P = []; let n = 0; while (n < 1_500_000) { const { done, value } = await L.read(); if (done) break; P.push(value); n += value.length; } L.cancel().catch(() => {}); const T = new Uint8Array(n); let o = 0; for (const p of P) { T.set(p, o); o += p.length; }
  const cs = /charset=["']?([\w-]+)/i.exec(r.headers.get('Content-Type') || '')?.[1] || /<meta[^>]+charset=["']?([\w-]+)/i.exec(new TextDecoder().decode(T.subarray(0, 2048)))?.[1] || 'utf-8'; let h; try { h = new TextDecoder(cs).decode(T); } catch { h = new TextDecoder().decode(T); }
  const corps = /<(?:main|article)\b[\s\S]*<\/(?:main|article)>/i.exec(h)?.[0] || h; return { url: u.href, titre: nature(/<title[^>]*>([\s\S]*?)<\/title>/i.exec(h)?.[1] || '').slice(0, 200), texte: nature(corps).slice(0, 12000) };
}

/* ---------- essai de chaque modèle, lancé après un déploiement : un vrai appel d'outil, puis le résultat, sans aucune donnée personnelle ---------- */
async function diag(env) {
  const q = { messages: [{ role: 'system', content: 'Utilise les outils quand c’est utile. Réponds en français.' }, { role: 'user', content: 'Ajoute une tâche : acheter du pain.' }], outils: [{ nom: 'tache_ajouter', desc: 'Ajoute une tâche', params: { type: 'object', properties: { texte: { type: 'string' } }, required: ['texte'] } }] }, o = { fournisseur: quel(env) };
  const F = { ...(env.AI ? Object.fromEntries(CF.map(m => [m.split('/').pop(), async () => deChat(await env.AI.run(m, { ...enChat(q), max_completion_tokens: 600 }), m)])) : {}), ...(env.ANTHROPIC_API_KEY ? { anthropic: () => anthropic(env, q) } : {}), ...(env.IA_URL ? { compatible: () => compatible(env, q) } : {}) };
  await Promise.all(Object.entries(F).map(async ([k, f]) => { const t = Date.now(); try { const r = await f(); o[k] = { outil: r.appels[0]?.nom === 'tache_ajouter' && /pain/i.test(JSON.stringify(r.appels[0].args)), ms: Date.now() - t }; } catch (e) { o[k] = { erreur: String(e.detail || e.code || e.message).slice(0, 160), ms: Date.now() - t }; } })); return o;
}

export async function iaRoute(p, M, url, env, corps, json) {
  if (p === '/api/ia' && M === 'GET') { const f = quel(env); return json({ pret: !!f, fournisseur: f, modele: f && modeleDe(env, f).split('/').pop(), ecoute: Boolean(env.AI) }); }
  if (p === '/api/ia/tour' && M === 'POST') { limite('tour', 40); const f = quel(env); if (!f) throw new IaErreur(503, 'ia_absente'); return json(await FOURNIS[f](env, lis(await corps()))); }
  if (p === '/api/ia/ecoute' && M === 'POST') { limite('ecoute', 40); return json(await ecoute(env, await corps())); }
  if (p === '/api/ia/page' && M === 'GET') { limite('page', 20); return json(await page(url.searchParams.get('url') || '')); }
  if (p === '/api/ia/diag' && M === 'POST') { limite('diag', 2); return json(await diag(env)); }
  return null;
}
