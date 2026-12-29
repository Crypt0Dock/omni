/* L'assistant, côté serveur : quatre routes, toutes derrière la clé d'accès (elles passent par route() dans index.js).
     GET  /api/ia          ce qui est disponible (jamais de clé dans la réponse)
     POST /api/ia/tour     un tour de conversation : le modèle répond, ou demande des outils. Il n'exécute RIEN : c'est l'app qui vérifie, demande l'accord et agit
     POST /api/ia/ecoute   du son vers du texte (Whisper, Workers AI)
     GET  /api/ia/page     le texte d'une page web publique
     GET  /api/ia/cadre    ce site accepte-t-il d'être affiché dans Oryn ? sinon, son texte en données simples ; /api/ia/cadre/image : une image de cet article (cadre.js)
     POST /api/ia/voix     une phrase à dire, calculée par cette même machine : { t, v, d, p, s } → MP3 ; sans texte, la voix est seulement réveillée
     POST /api/ia/compte   une question entière, confiée à Gemini par le compte de la personne (la machine de vm/, voir pont.js) ; aucune clé, aucun coût
     POST /api/ia/objet    un objet à construire en 3D, décrit pièce par pièce par la même machine, Workers AI en relais (objet.js)
   Fournisseurs, du plus prioritaire au moins prioritaire (ou forcé par IA_FOURNISSEUR) :
     gemini      si une clé Gemini a été reliée depuis l'app (Holo › Mise en service). En panne ou à court de quota, Cloudflare prend le relais et l'app le dit
     compatible  si IA_URL existe : OpenAI, ou un modèle local exposé en HTTPS (secrets IA_URL, IA_CLE, IA_MODELE)
     cloudflare  par défaut : Workers AI, dans la limite gratuite quotidienne. Au-delà, Cloudflare refuse ; rien n'est facturé sur le plan gratuit */

import { virgileDroit } from './tv-virgile.js';
import { jetonLien } from './liens.js';
import { pontEtat, pontDemande, pontVoix } from './pont.js';
import { cadre, image } from './cadre.js';
import { objetRoute } from './objet.js';
import { mentorRoute } from './mentor.js';

export class IaErreur extends Error { constructor(status, code, detail) { super(code); this.status = status; this.code = code; this.detail = detail; } }

const CF = ['@cf/google/gemma-4-26b-a4b-it', '@cf/openai/gpt-oss-120b', '@cf/zai-org/glm-4.7-flash'], OUIE = '@cf/openai/whisper-large-v3-turbo', GEMINI = ['gemini-3.8-flash', 'gemini-3.5-flash-lite'];
const quel = async env => { const f = String(env.IA_FOURNISSEUR || ''); if (f === 'compatible' && env.IA_URL || f === 'cloudflare' && env.AI) return f; if (await jetonLien(env, 'gemini')) return 'gemini'; return env.IA_URL ? 'compatible' : env.AI ? 'cloudflare' : null; };
const modeleDe = (env, f) => f === 'gemini' ? GEMINI[0] : f === 'compatible' ? env.IA_MODELE || '' : CF[0];

/* Limite simple, par instance du Worker : elle arrête une boucle folle, pas un attaquant (qui n'a de toute façon pas la clé). */
export const passages = {};
function limite(k, n) { const t = Date.now(), L = (passages[k] || []).filter(x => t - x < 6e4); if (L.length >= n) throw new IaErreur(429, 'ia_trop'); L.push(t); passages[k] = L; }

/* ---------- ce que l'app envoie, vérifié avant tout appel ---------- */
const txt = (s, n) => String(s ?? '').slice(0, n);
function lis(b) {
  const M = Array.isArray(b.messages) ? b.messages : [], O = Array.isArray(b.outils) ? b.outils : []; if (!M.length || M.length > 60) throw new IaErreur(400, 'bad_body');
  const messages = M.map(m => { const role = m?.role; if (!['system', 'user', 'assistant', 'tool'].includes(role)) throw new IaErreur(400, 'bad_body');
    return { role, content: txt(m.content, 16000), ...(role === 'tool' ? { id: txt(m.id, 120), nom: txt(m.nom, 60) } : {}), ...(role === 'assistant' && Array.isArray(m.appels) ? { appels: m.appels.slice(0, 8).map(a => ({ id: txt(a?.id, 120), nom: txt(a?.nom, 60), args: a?.args && typeof a.args === 'object' ? a.args : {} })), brut: Array.isArray(m.brut) ? m.brut : null } : {}) }; });
  const outils = O.slice(0, 96).filter(o => /^[a-z][a-z0-9_]{2,40}$/.test(o?.nom)).map(o => ({ nom: o.nom, desc: txt(o.desc, 400), params: o.params && typeof o.params === 'object' ? o.params : { type: 'object', properties: {} } }));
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
/* ---------- Gemini (API generateContent). Les appels d'outils portent une signature de réflexion qui doit revenir telle quelle : elle voyage dans « brut » ---------- */
const schema = s => { if (!s || typeof s !== 'object') return s; const o = {}; for (const k of ['type', 'description', 'enum', 'required', 'minimum', 'maximum']) if (s[k] != null) o[k] = s[k]; if (s.properties) o.properties = Object.fromEntries(Object.entries(s.properties).map(([k, v]) => [k, schema(v)])); if (s.items) o.items = schema(s.items); return o; };
export function enGemini({ messages, outils }) {
  const C = []; let ids = null; const mets = (role, parts) => { const d = C.at(-1); if (d?.role === role) d.parts.push(...parts); else C.push({ role, parts }); };
  for (const m of messages) { if (m.role === 'system') continue;
    if (m.role === 'tool') { if (ids?.has(m.id)) mets('user', [{ functionResponse: { ...(ids.get(m.id) ? { id: ids.get(m.id) } : {}), name: m.nom, response: { resultat: m.content } } }]); else mets('user', [{ text: `[Résultat de ${m.nom}] ${m.content}` }]); continue; }
    if (m.appels?.length) { const B = (m.brut || []).filter(x => x && (x.functionCall || typeof x.text === 'string')).map(x => ({ ...(x.functionCall ? { functionCall: x.functionCall } : { text: x.text }), ...(x.thought ? { thought: true } : {}), ...(x.thoughtSignature ? { thoughtSignature: x.thoughtSignature } : {}) })), f = B.filter(x => x.functionCall); if (f.length === m.appels.length) { ids = new Map(m.appels.map((a, i) => [a.id, f[i].functionCall.id || ''])); mets('model', B); } else { ids = null; if (m.content) mets('model', [{ text: m.content }]); } continue; } /* un tour joué par un autre moteur n'a pas de signature : il est résumé en texte */
    if (m.content) mets(m.role === 'assistant' ? 'model' : 'user', [{ text: m.content }]); }
  return { systemInstruction: { parts: [{ text: messages.filter(m => m.role === 'system').map(m => m.content).join('\n') }] }, contents: C, ...(outils.length ? { tools: [{ functionDeclarations: outils.map(o => ({ name: o.nom, description: o.desc, ...(Object.keys(o.params?.properties || {}).length ? { parameters: schema(o.params) } : {}) })) }] } : {}), generationConfig: { maxOutputTokens: 4096, thinkingConfig: { thinkingLevel: 'LOW' } } };
}
async function gemini(env, q) {
  const cle = await jetonLien(env, 'gemini'); if (!cle) throw new IaErreur(502, 'ia_cle'); const corps = JSON.stringify(enGemini(q)), e = []; let quota = 0;
  for (const m of GEMINI) { let r; try { r = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${m}:generateContent`, { method: 'POST', headers: { 'Content-Type': 'application/json', 'x-goog-api-key': cle }, body: corps, signal: AbortSignal.timeout(30e3) }); } catch (x) { e.push(m + ' : injoignable'); continue; }
    if (!r.ok) { const t = (await r.text().catch(() => '')).slice(0, 400); if (r.status === 401 || r.status === 403 || /API_KEY_INVALID/.test(t)) throw new IaErreur(502, 'ia_cle'); if (r.status === 429) quota++; e.push(`${m} : HTTP ${r.status}`); continue; }
    const j = await r.json(), c = j.candidates?.[0], P = c?.content?.parts || [], texte = P.filter(x => typeof x.text === 'string' && !x.thought).map(x => x.text).join('').trim(), F = P.filter(x => x.functionCall), appels = F.map((x, i) => ({ id: x.functionCall.id || 'g' + i + Date.now().toString(36), nom: txt(x.functionCall.name, 60), args: args(x.functionCall.args) }));
    if (appels.length) return { texte, appels, modele: m, brut: P }; if (texte) return { texte, appels, modele: m }; if (j.promptFeedback?.blockReason || /SAFETY|PROHIBITED|BLOCKLIST/.test(c?.finishReason || '')) return { texte: 'Je ne peux pas répondre à cette demande.', appels: [], modele: m }; e.push(`${m} : ${c?.finishReason || 'réponse vide'}`); }
  throw quota === GEMINI.length ? new IaErreur(429, 'ia_quota') : new IaErreur(502, 'ia_erreur', e.join(' | '));
}
const FOURNIS = { gemini, cloudflare, compatible };
/* Le relais n'est jamais silencieux : « relais » dit pourquoi Gemini n'a pas répondu */
async function tour(env, q) { const f = await quel(env); if (!f) throw new IaErreur(503, 'ia_absente'); try { return { ...await FOURNIS[f](env, q), fournisseur: f }; } catch (e) { if (f !== 'gemini' || !env.AI || !(e instanceof IaErreur)) throw e; return { ...await cloudflare(env, q), fournisseur: 'cloudflare', relais: e.code }; } }

/* ---------- écouter ---------- */
const octets = s => { const b = atob(s), u = new Uint8Array(b.length); for (let i = 0; i < b.length; i++) u[i] = b.charCodeAt(i); return u; }; // huit fois plus vite que Uint8Array.from sur un long son
/* Deux oreilles, toutes deux chez Cloudflare et dans la même part gratuite : nova-3 rend le texte bien plus vite mais compte dix fois plus, Whisper le reste du temps
   (appel par le nom, budget du jour atteint, panne). L'app demande « vite » quand on lui parle. */
const VITE = '@cf/deepgram/nova-3';
async function vite(env, a) {
  const r = await env.AI.run(VITE, { audio: { body: new Response(octets(a)).body, contentType: 'audio/wav' }, language: 'fr', punctuate: true, numerals: true, mip_opt_out: true });
  const t = r?.results?.channels?.[0]?.alternatives?.[0]?.transcript; if (!t || typeof t !== 'string') throw Error('sans texte'); return t.replace(/\b(quoi|rien) de 9\b/gi, '$1 de neuf'); /* les nombres sont rendus en chiffres : c'est le seul contresens courant */
}
async function ecoute(env, b) {
  if (!env.AI) throw new IaErreur(503, 'ia_absente'); const a = String(b.audio || ''); if (a.length < 2000 || a.length > 2_000_000 || !/^[A-Za-z0-9+/]+=*$/.test(a)) throw new IaErreur(400, 'bad_audio');
  const t0 = Date.now(); let r, non; if (b.vite) try { return { texte: txt(await vite(env, a), 2000).trim(), ms: Date.now() - t0, vite: 1 }; } catch (e) { non = String(e?.message || e).slice(0, 160); }
  try { r = await env.AI.run(OUIE, { audio: a, language: 'fr', task: 'transcribe', condition_on_previous_text: false, initial_prompt: 'Oryn, ajoute un rendez-vous dans mon agenda demain à 16h30. Mes tâches, mes mails, un focus, Notion, GitHub.' }); }
  catch (e) { const t = String(e?.message || e); throw /neurons|daily|quota|4006/i.test(t) ? new IaErreur(429, 'ia_quota') : new IaErreur(502, 'ecoute_erreur', t.slice(0, 160)); }
  return { texte: txt(r?.text ?? r?.result?.text, 2000).trim(), ms: Date.now() - t0, ...(non ? { non } : {}) };
}

/* ---------- lire une page publique : HTTPS seulement, jamais une adresse interne, chaque redirection revérifiée ---------- */
function adresse(s) { let u; try { u = new URL(s); } catch { throw new IaErreur(400, 'page_adresse'); } const h = u.hostname.toLowerCase().replace(/\.+$/, '');
  if (u.protocol !== 'https:' || u.username || u.password || u.port || !h.includes('.') || /^[\d.]+$|^\[|:/.test(h) || /(^|\.)(localhost|local|internal|intranet|lan|home|corp|arpa|onion|workers\.dev)$/.test(h)) throw new IaErreur(400, 'page_adresse'); return u; }
const ENT = { amp: '&', lt: '<', gt: '>', quot: '"', apos: '\'', nbsp: ' ', eacute: 'é', egrave: 'è', agrave: 'à', ecirc: 'ê', ccedil: 'ç', rsquo: '’', laquo: '«', raquo: '»', hellip: '…', ndash: '–', mdash: '—', euro: '€' };
const code = n => n > 31 && n < 0x110000 && !(n >= 0xd800 && n < 0xe000) ? String.fromCodePoint(n) : ' ';
/* Retire des éléments entiers, en une seule lecture : une page qui ouvre mille balises sans les fermer ne bloque pas le serveur. Une balise jamais fermée ne fait pas perdre la suite. */
export function sans(h, noms, par = ' ') {
  h = h.replace(/<!--[\s\S]*?(?:-->|$)/g, par);
  for (const n of noms) { const O = new RegExp(`<${n}\\b`, 'gi'), F = new RegExp(`</${n}\\s*>`, 'gi'); let o = '', i = 0, m; while ((O.lastIndex = i, m = O.exec(h))) { F.lastIndex = m.index; if (!F.exec(h)) break; o += h.slice(i, m.index) + par; i = F.lastIndex; } h = o + h.slice(i); }
  return h;
}
const nature = h => sans(h, ['script', 'style', 'noscript', 'svg', 'nav', 'footer', 'header', 'form', 'aside', 'iframe', 'template']).replace(/<(?:br|\/p|\/h\d|\/li|\/div|\/tr)\b[^<>]*>/gi, '\n').replace(/<[^<>]+>/g, ' ').replace(/&#x([0-9a-f]{1,6});/gi, (m, x) => code(parseInt(x, 16))).replace(/&#(\d{1,7});/g, (m, x) => code(+x)).replace(/&([a-z]{2,8});/gi, (m, x) => ENT[x.toLowerCase()] || ' ').replace(/[ \t\u00a0]+/g, ' ').replace(/\s*\n\s*/g, '\n').trim();
/* Les deux moitiés de cette lecture servent aussi à la mini-fenêtre web (cadre.js) : suivre une adresse, puis lire ce qu'elle rend, sans dépasser une taille ni un délai */
export async function suis(s, Accept = 'text/html,text/plain;q=.9') {
  let u = adresse(s), r; for (let i = 0; ; i++) { try { r = await fetch(u.href, { redirect: 'manual', headers: { 'User-Agent': 'Mozilla/5.0 (compatible; lecteur de page)', Accept, 'Accept-Language': 'fr-FR,fr;q=.9,en;q=.5' }, signal: AbortSignal.timeout(10e3) }); } catch { throw new IaErreur(502, 'page_injoignable'); } const l = r.headers.get('Location'); if (r.status >= 300 && r.status < 400 && l) { r.body?.cancel().catch(() => {}); if (i >= 4) throw new IaErreur(502, 'page_injoignable'); let v; try { v = new URL(l, u).href; } catch { throw new IaErreur(502, 'page_injoignable'); } u = adresse(v); continue; } return { u, r }; }
}
/* « assez » : une expression ; dès que le texte reçu la contient, on arrête de lire. Un envoi coupé en route garde ce qui est arrivé */
export async function lisTexte(r, max = 1_500_000, assez) {
  const L = r.body.getReader(), P = [], vu = assez && new TextDecoder(); let n = 0, q = ''; while (n < max) { let x; try { x = await L.read(); } catch { if (!n) throw new IaErreur(502, 'page_injoignable'); break; } if (x.done) break; P.push(x.value); n += x.value.length; if (assez) { q = q.slice(-200) + vu.decode(x.value, { stream: true }); if (assez.test(q)) break; } } L.cancel().catch(() => {}); const T = new Uint8Array(n); let o = 0; for (const p of P) { T.set(p, o); o += p.length; }
  const cs = /charset=["']?([\w-]+)/i.exec(r.headers.get('Content-Type') || '')?.[1] || /<meta[^>]+charset=["']?([\w-]+)/i.exec(new TextDecoder().decode(T.subarray(0, 2048)))?.[1] || 'utf-8'; try { return new TextDecoder(cs).decode(T); } catch { return new TextDecoder().decode(T); }
}
export const LISIBLE = /^text\/(html|plain)|application\/xhtml/;
async function page(s) {
  const { u, r } = await suis(s); if (!r.ok) throw new IaErreur(502, 'page_injoignable', 'HTTP ' + r.status); if (!LISIBLE.test(r.headers.get('Content-Type') || '')) throw new IaErreur(415, 'page_type');
  const h = await lisTexte(r), corps = /<(?:main|article)\b[\s\S]*<\/(?:main|article)>/i.exec(h)?.[0] || h; return { url: u.href, titre: nature(/<title[^>]*>([\s\S]*?)<\/title>/i.exec(h)?.[1] || '').slice(0, 200), texte: nature(corps).slice(0, 12000) };
}

/* ---------- essai de chaque modèle, lancé après un déploiement : un vrai appel d'outil, puis le résultat, sans aucune donnée personnelle ---------- */
async function diag(env) {
  const q = { messages: [{ role: 'system', content: 'Utilise les outils quand c’est utile. Réponds en français.' }, { role: 'user', content: 'Ajoute une tâche : acheter du pain.' }], outils: [{ nom: 'tache_ajouter', desc: 'Ajoute une tâche', params: { type: 'object', properties: { texte: { type: 'string' } }, required: ['texte'] } }] }, o = { fournisseur: await quel(env) };
  const F = { ...(env.AI ? Object.fromEntries(CF.map(m => [m.split('/').pop(), async () => deChat(await env.AI.run(m, { ...enChat(q), max_completion_tokens: 600 }), m)])) : {}), ...(o.fournisseur === 'gemini' ? { gemini: () => gemini(env, q) } : {}), ...(env.IA_URL ? { compatible: () => compatible(env, q) } : {}) };
  await Promise.all(Object.entries(F).map(async ([k, f]) => { const t = Date.now(); try { const r = await f(); o[k] = { outil: r.appels[0]?.nom === 'tache_ajouter' && /pain/i.test(JSON.stringify(r.appels[0].args)), ms: Date.now() - t }; } catch (e) { o[k] = { erreur: String(e.detail || e.code || e.message).slice(0, 160), ms: Date.now() - t }; } })); return o;
}

export async function iaRoute(p, M, url, env, corps, json) {
  if (p === '/api/ia' && M === 'GET') { const [f, compte, tv] = await Promise.all([quel(env), pontEtat(env), env.OMNI?.get('tv:acces', { type: 'json' })]); return json({ pret: !!f, compte, tv: virgileDroit(tv), fournisseur: f, modele: f && modeleDe(env, f).split('/').pop(), ecoute: Boolean(env.AI) }); }
  if (p === '/api/ia/tour' && M === 'POST') { limite('tour', 40); return json(await tour(env, lis(await corps()))); }
  if (p === '/api/ia/compte' && M === 'POST') { limite('compte', 15); const r = await pontDemande(env, await corps()); if (r instanceof Response) return r; if (r.error) throw new IaErreur({ bad_body: 400, compte_quota: 429, compte_delai: 504, compte_remplacee: 409, piece_refusee: 400 }[r.error] || 503, r.error); return json(r); }
  if (p === '/api/ia/objet' && M === 'POST') { limite('objet', 8); return objetRoute(env, await corps()); }
  if (p === '/api/ia/mentor' && M === 'POST') { limite('mentor', 20); return mentorRoute(env, await corps()); }
  if (p === '/api/ia/voix' && M === 'POST') { limite('voix', 150); const r = await pontVoix(env, await corps()); if (r instanceof Response) return r; if (r.error) throw new IaErreur(r.error === 'voix_remplacee' ? 409 : 503, r.error); return json(r); }
  if (p === '/api/ia/ecoute' && M === 'POST') { limite('ecoute', 40); return json(await ecoute(env, await corps())); }
  if (p === '/api/ia/page' && M === 'GET') { limite('page', 20); return json(await page(url.searchParams.get('url') || '')); }
  if (p === '/api/ia/cadre' && M === 'GET') { limite('page', 20); return json(await cadre(env, url.searchParams)); }
  if (p === '/api/ia/cadre/image' && M === 'GET') { limite('image', 120); return image(url.searchParams.get('url') || ''); }
  if (p === '/api/ia/diag' && M === 'POST') { limite('diag', 2); return json(await diag(env)); }
  return null;
}
