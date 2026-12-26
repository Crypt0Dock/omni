// L'assistant sur la TV : `node tests/virgile-tv.mjs`. Serveur réel, machine de l'assistant et stockage simulés, aucune donnée personnelle.
import { webcrypto as W } from 'node:crypto';
import { objet } from './aide/faux.mjs';
W.subtle.timingSafeEqual ??= (a, b) => { const x = new Uint8Array(a), y = new Uint8Array(b); return x.length === y.length && x.every((v, i) => v === y[i]); };
const { default: S, Listes } = await import('../worker/src/index.js'), KV = {}, cle = 'cle-de-test-synthetique-0001'; let recu = [], pont = 'ok';
const PONT = { idFromName: n => n, get: () => ({ fetch: async (u, i) => { const p = new URL(u).pathname, b = i?.body ? JSON.parse(i.body) : null; recu.push([p, b]);
  if (p === '/etat') return Response.json({ branche: true, voix: true }); if (pont !== 'ok') return Response.json({ error: pont });
  if (p === '/voix') return new Response(new Uint8Array([1, 2, 3]), { headers: { 'Content-Type': 'audio/mpeg' } });
  return new Response('{"m":"Il fera beau"}\n{"fin":1,"texte":"Il fera beau, Monsieur."}\n', { headers: { 'Content-Type': 'application/x-ndjson; charset=utf-8', 'Cache-Control': 'no-store, no-transform' } }); } }) };
const env = { OMNI_KEY: cle, ALLOWED_ORIGIN: 'https://x.example', PONT, PONT_EMPREINTE: 'a'.repeat(64), OMNI: { get: async (k, t) => { const v = KV[k]; return v == null ? null : t === 'json' || t?.type === 'json' ? JSON.parse(v) : v; }, put: async (k, v) => { KV[k] = v; }, delete: async k => { delete KV[k]; } } };
env.LISTES = objet(Listes, env);
const reglages = jv => { KV['list:prefs'] = JSON.stringify([{ id: 'main', name: 'Alex', city: { name: 'Lyon', lat: 45.75, lon: 4.85 } }, { id: 'jv', souvenirs: ['PRIVEE'], ...jv }]); env.LISTES = objet(Listes, env); };
KV['list:tasks'] = JSON.stringify([{ id: '1', text: 'TACHE PRIVEE' }]); KV['list:notes'] = JSON.stringify([{ id: 'n', text: 'NOTE SECRETE' }]); reglages({ iaCo: 'oui', civ: 'Madame', nom: 'Virgile', debit: 1.3 });
const q = async (p, j, m = 'GET', b) => { const r = await S.fetch(new Request('https://api.example' + p, { method: m, headers: { Origin: 'file://', ...(j ? { Authorization: 'Bearer ' + j } : {}) }, body: b === undefined ? undefined : JSON.stringify(b) }), env), t = await r.text(); let o = null; try { o = JSON.parse(t); } catch {} return { s: r.status, h: r.headers, t, j: o }; };
const neuf = () => 't.' + Buffer.from(W.getRandomValues(new Uint8Array(32))).toString('base64url'), emp = async t => Buffer.from(await W.subtle.digest('SHA-256', new TextEncoder().encode(t))).toString('hex');
let n = 0, rate = 0; const dit = (k, v) => { n++; if (!v) { rate++; console.log('RATÉ :', k); } }, V = '/api/tv/virgile', X = '/api/tv/voix', D = '/api/tv/acces/virgile', T = neuf(), U = neuf(), demandes = () => recu.filter(x => x[0] === '/demande');

for (const p of [V, X]) { dit('sans jeton ' + p, (await q(p, null, 'POST', { q: 'a', t: 'a' })).s === 401); dit('TV inconnue ' + p, (await q(p, T, 'POST', { q: 'a', t: 'a' })).s === 401); }
dit('droit sans TV', (await q(D, cle, 'PUT', { oui: true })).s === 409); await q('/api/tv/acces', cle, 'PUT', { empreinte: await emp(T) });
for (const [p, b] of [[V, { q: 'Quel temps ?' }], [X, { t: 'Bonjour' }]]) { const r = await q(p, T, 'POST', b); dit('coupé au départ ' + p, r.s === 403 && r.j.error === 'virgile_interdit'); }
dit('la TV ne se le donne pas', (await q(D, T, 'PUT', { oui: true })).s === 401 && (await q(D, null, 'PUT', { oui: true })).s === 401); dit('rien n’est parti', !recu.length);
let r = await q('/api/tv/acces', cle); dit('état avant', r.j.relie === true && r.j.virgile === false); for (const oui of ['true', 1, null]) { await q(D, cle, 'PUT', { oui }); dit('seul « true » permet ' + oui, (await q(V, T, 'POST', { q: 'a' })).s === 403); }
dit('permis', (await q(D, cle, 'PUT', { oui: true })).j.virgile === true); r = await q('/api/tv/acces', cle); dit('état après, sans empreinte', r.j.virgile === true && !r.t.includes(await emp(T))); dit('visible dans l’app', (await q('/api/ia', cle)).j.tv.virgile === true); dit('la lecture de la journée marche toujours', (await q('/api/tv', T)).s === 200);
recu = []; r = await q(V, T, 'POST', { q: 'Quel temps demain ?', avant: [{ q: 'Salut', r: 'Bonsoir' }], donnees: [{ d: 'agenda', t: 'INTRUS' }], projet: true, niveau: 'fort', gouts: ['INTRUS'], lieu: 'INTRUS', civ: 'INTRUS' });
dit('réponse au fil de l’eau', r.s === 200 && /ndjson/.test(r.h.get('Content-Type')) && r.t.trim().split('\n').length === 2 && r.h.get('Access-Control-Allow-Origin') === '*' && r.h.get('Access-Control-Allow-Methods').includes('POST'));
const c = demandes()[0][1]; dit('question transmise', c.q === 'Quel temps demain ?' && c.avant[0].r === 'Bonsoir' && c.civ === 'Madame' && c.nom === 'Virgile' && c.lieu === 'ville habituelle : Lyon' && /\d{4}, \d\d:\d\d/.test(c.quand)); dit('rien de privé, rien de glissé par la TV', !/PRIVEE|SECRETE|INTRUS|Alex|45\.7/.test(JSON.stringify(c)) && !c.projet && !c.niveau && !c.donnees.length && !c.gouts.length);
recu = []; r = await q(X, T, 'POST', { t: 'Il fera beau.', v: 'hugo' }); dit('voix en MP3', r.s === 200 && r.h.get('Content-Type') === 'audio/mpeg' && r.h.get('Access-Control-Allow-Origin') === '*' && recu[0][1].v === 'hugo' && recu[0][1].d === 1.3);
for (const b of [{ t: '' }, {}, null]) dit('phrase vide', (await q(X, T, 'POST', b)).s === 400); dit('question vide', (await q(V, T, 'POST', { q: ' ' })).s === 400);
for (const m of ['GET', 'PUT', 'DELETE']) dit('méthode ' + m, (await q(V, T, m, m === 'PUT' ? {} : undefined)).s === 404);
for (const [e, s] of [['compte_quota', 429], ['compte_absent', 503], ['compte_delai', 504]]) { pont = e; r = await q(V, T, 'POST', { q: 'a' }); dit('panne ' + e, r.s === s && r.j.error === e); } pont = 'ok';
dit('le jeton de la TV n’ouvre rien d’autre', (await Promise.all(['/api/ia', '/api/store', '/api/gmail/messages', '/api/liens', '/api/atelier'].map(p => q(p, T)))).every(x => x.s === 401) && (await q('/api/ia/compte', T, 'POST', { q: 'a' })).s === 401);
recu = []; reglages({ civ: 'Madame' }); r = await q(V, T, 'POST', { q: 'a' }); dit('sans accord pour Gemini, rien ne part', r.s === 403 && r.j.error === 'virgile_accord' && !demandes().length); reglages({ iaCo: 'oui' });
let trop = 0; for (let i = 0; i < 14; i++) if ((await q(V, T, 'POST', { q: 'a' })).s === 429) trop++; dit('pas plus de dix questions par minute', trop >= 4);
await q(D, cle, 'PUT', { oui: false }); dit('retiré', (await q(X, T, 'POST', { t: 'a' })).s === 403 && (await q('/api/tv', T)).s === 200); await q(D, cle, 'PUT', { oui: true });
await q('/api/tv/acces', cle, 'PUT', { empreinte: await emp(U) }); dit('une autre TV n’hérite pas', (await q(X, U, 'POST', { t: 'a' })).s === 403 && (await q(X, T, 'POST', { t: 'a' })).s === 401); dit('rien n’est gardé', !/beau|temps demain/.test(JSON.stringify(KV)));
console.log(`${n - rate}/${n} vérifications réussies`); process.exit(rate ? 1 : 0);
