/* « OK GOOGLE, ALLUME LE PC FIXE » (30/12, sa demande). Oryn se présente à Google Home comme une marque d'appareils (intégration privée « cloud-to-cloud », jamais publiée).
     enceinte ─► Google ─► POST /api/google/maison ─► Maison (Durable Object) ═► le PC de la maison, qui reste seul juge
   La liaison suit OAuth, comme Google l'exige :
     1. l'app fabrique l'identifiant et le secret à recopier dans la console de Google ; ici, seule l'empreinte du secret est gardée
     2. Google ouvre GET /api/google/lier : la personne y tape le code à huit chiffres lu dans son app (dix minutes, une fois, cinq essais)
     3. Google échange ce qu'il a reçu contre un jeton d'une heure (POST /api/google/jeton), renouvelé tant que la liaison n'est pas coupée
   Google apprend : le nom de la TV, des ordinateurs et des routines, s'ils sont allumés, le volume, l'appli ouverte, la liste des applis et des chaînes. Ni mail, ni note, ni agenda, ni présence.
   « Éteins le PC » le met en veille : « éteins tout » ne doit rien faire perdre.
   Ouvrir une appli (AppSelector) n'est garanti par Google qu'en anglais : chaque grande appli existe donc aussi comme une scène, « Netflix sur la télé ». */
import { ordreApp, objet } from './maison.js';
const J = (o, status = 200, h = {}) => new Response(JSON.stringify(o), { status, headers: { 'Content-Type': 'application/json; charset=utf-8', ...h } });
const hex = async s => [...new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(s)))].map(b => b.toString(16).padStart(2, '0')).join('');
const egal = (a, b) => { a = String(a ?? ''); b = String(b ?? ''); let d = a.length ^ b.length; for (let i = 0; i < a.length; i++) d |= a.charCodeAt(i) ^ b.charCodeAt(i % (b.length || 1)); return d === 0; };
const jeton = p => p + btoa(String.fromCharCode(...crypto.getRandomValues(new Uint8Array(32)))).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
const RETOUR = /^https:\/\/oauth-redirect(?:-sandbox)?\.googleusercontent\.com\/r\/[a-z0-9-]{4,60}$/, IDENT = /^oryn-[a-z0-9]{12,40}$/, EMPREINTE = /^[0-9a-f]{64}$/, HEURE = 3600;

/* ================= DANS LE DURABLE OBJECT « Maison » : la liaison, et rien que des empreintes ================= */
export async function coffre(S, b) {
  const g = await S.get('google') || null, t = Date.now(), pose = o => S.put('google', o);
  if (b.op === 'etat') return { pret: !!g, relie: !!g?.r.length, depuis: g?.depuis || null, vu: g?.vu || null };
  if (b.op === 'preparer') { await pose({ id: b.id, h: b.h, c: null, k: [], a: [], r: [], depuis: null, vu: null }); return { ok: true }; }
  if (b.op === 'oublier') { await S.delete('google'); return { ok: true }; }
  if (!g) return { non: 'pas_pret' };
  if (b.op === 'code') { await pose({ ...g, c: { h: b.h, fin: t + 6e5, n: 0 } }); return { ok: true, fin: t + 6e5 }; }
  if (b.op === 'quitter') { await pose({ ...g, a: [], r: [], k: [], depuis: null }); return { ok: true }; }
  if (b.op === 'entrer') { const x = g.a.find(x => x.fin > t && egal(b.h, x.h)); if (!x) return { non: 'jeton' }; if (!g.vu || t - g.vu > 6e5) await pose({ ...g, vu: t }); return { ok: true, qui: g.id }; }
  if (!egal(b.id, g.id)) return { non: 'client' }; if (b.op === 'client') return { ok: true };
  if (b.op === 'accorder') {
    if (!g.c || g.c.fin < t) return { non: 'perime' };
    if (!egal(b.h, g.c.h)) { const n = g.c.n + 1; await pose({ ...g, c: n >= 5 ? null : { ...g.c, n } }); return { non: n >= 5 ? 'perime' : 'code' }; }
    await pose({ ...g, c: null, k: [...g.k.filter(x => x.fin > t), { h: b.k, u: b.u, fin: t + 6e5 }].slice(-3) }); return { ok: true };
  }
  if (b.op === 'echanger') {
    if (!egal(b.secret, g.h)) return { non: 'secret' }; const a = [...g.a.filter(x => x.fin > t), { h: b.a, fin: t + (HEURE + 60) * 1e3 }].slice(-8);
    if (b.quoi === 'code') { const k = g.k.find(x => egal(b.k, x.h)); if (!k) return { non: 'code' }; const reste = g.k.filter(x => x !== k); if (k.fin < t || k.u !== b.u) { await pose({ ...g, k: reste }); return { non: 'code' }; } await pose({ ...g, k: reste, a, r: [...g.r, b.r].slice(-3), depuis: g.depuis || t }); return { ok: true }; }
    if (!g.r.some(x => egal(b.r, x))) return { non: 'jeton' }; await pose({ ...g, a }); return { ok: true };
  }
  return { non: 'inconnu' };
}
const demande = async (env, op, o = {}) => (await objet(env, 'google', { op, ...o })).json();

/* ================= DEPUIS L'APP : préparer, donner un code, délier ================= */
export async function googleApp(M, sous, env, body, HttpError) {
  if (sous === '' && M === 'GET') return J(await demande(env, 'etat'));
  if (sous === '' && M === 'PUT') { const { id, empreinte } = await body(); if (!IDENT.test(id) || !EMPREINTE.test(empreinte)) throw new HttpError(400, 'bad_empreinte'); return J(await demande(env, 'preparer', { id, h: empreinte })); }
  if (sous === '' && M === 'DELETE') return J(await demande(env, 'oublier'));
  if (sous === '/code' && M === 'POST') { const n = String(1e7 + crypto.getRandomValues(new Uint32Array(1))[0] % 9e7), r = await demande(env, 'code', { h: await hex('code:' + n) }); if (!r.ok) throw new HttpError(409, 'google_pas_pret'); return J({ code: n, fin: r.fin }); }
  throw new HttpError(404, 'not_found');
}

/* ================= DEPUIS GOOGLE ================= */
export async function googleRoute(p, req, env, lire) {
  if (!env.MAISON) return J({ error: 'not_found' }, 404); const M = req.method;
  if (p === '/api/google/lier' && M === 'GET') return accueil(env, new URL(req.url).searchParams);
  if (p === '/api/google/lier' && M === 'POST') return accorde(env, new URLSearchParams(await lire(8000)));
  if (p === '/api/google/jeton' && M === 'POST') return echange(req, env, new URLSearchParams(await lire(8000)));
  if (p === '/api/google/maison' && M === 'POST') {
    const t = /^Bearer (g\.[\w-]{43})$/.exec(req.headers.get('Authorization') || '')?.[1], r = t && await demande(env, 'entrer', { h: await hex(t) });
    if (!r?.ok) return J({ error: 'invalid_token' }, 401, { 'WWW-Authenticate': 'Bearer error="invalid_token"' });
    let b; try { b = JSON.parse(await lire(60000)); } catch { return J({ payload: { errorCode: 'protocolError', status: 'ERROR' } }); }
    return J({ requestId: String(b?.requestId || '').slice(0, 80), payload: await intention(env, b?.inputs?.[0], r.qui) });
  }
  return J({ error: 'not_found' }, 404);
}

/* ---------- la page où l'on tape son code ---------- */
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => `&#${c.charCodeAt(0)};`);
const page = (corps, status = 200) => new Response(`<!doctype html><html lang="fr"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="robots" content="noindex"><title>Oryn et Google Home</title><style>
*{box-sizing:border-box}body{margin:0;min-height:100vh;display:grid;place-items:center;padding:24px;background:radial-gradient(90% 60% at 50% 0,#1b1a30,#07070d 70%) fixed;color:#f3f3f8;font:400 17px/1.5 system-ui,-apple-system,sans-serif}
main{width:100%;max-width:400px}h1{margin:0 0 10px;font-size:25px;line-height:1.2;font-weight:600}p{margin:0 0 16px;color:#b9bacb}b{color:#f3f3f8;font-weight:600}label{display:block;margin:22px 0 8px;font-weight:500}
input{width:100%;height:64px;border:1px solid #4a4b62;border-radius:20px;background:#12121d;color:#fff;font:400 28px/1 ui-monospace,Menlo,Consolas,monospace;letter-spacing:4px;text-align:center}input:focus{outline:2px solid #fff;outline-offset:2px}
button{width:100%;height:54px;margin-top:14px;border:0;border-radius:27px;background:#f4f4f8;color:#0a0b12;font:600 17px system-ui,sans-serif;cursor:pointer}.non{padding:12px 16px;border-radius:16px;background:#3a1f22;color:#ffd0c7}small{display:block;margin-top:20px;color:#9a9bb0;font-size:14px}
</style><main>${corps}</main></html>`, { status, headers: { 'Content-Type': 'text/html; charset=utf-8', 'X-Frame-Options': 'DENY', 'Content-Security-Policy': "default-src 'none'; style-src 'unsafe-inline'; base-uri 'none'; frame-ancestors 'none'; form-action 'self' https://oauth-redirect.googleusercontent.com https://oauth-redirect-sandbox.googleusercontent.com" } });
const refus = t => page(`<h1>Liaison impossible</h1><p>${t}</p>`, 400);
const formulaire = (u, id, etat, non = '') => page(`<h1>Relier Google Home à ta maison</h1><p>Dans l’app Oryn, ouvre <b>Maison</b>, puis <b>Accès à la maison</b> et <b>Google Home</b>. Choisis <b>Obtenir un code</b>.</p>${non ? `<p class="non" role="alert">${non}</p>` : ''}<form method="post" action="/api/google/lier"><input type="hidden" name="u" value="${esc(u)}"><input type="hidden" name="id" value="${esc(id)}"><input type="hidden" name="etat" value="${esc(etat)}"><label for="c">Code à huit chiffres</label><input id="c" name="code" inputmode="numeric" autocomplete="one-time-code" maxlength="11" required autofocus><button>Relier</button></form><small>Google pourra commander ta télé, tes ordinateurs et tes routines. Il saura leurs noms, s’ils sont allumés, le volume, l’appli ouverte, et la liste de tes applis et de tes chaînes. Rien d’autre ne lui est transmis : ni mails, ni notes, ni agenda.</small>`);
const bonne = (u, id, etat) => RETOUR.test(u || '') && IDENT.test(id || '') && String(etat || '').length <= 3000;
async function accueil(env, q) {
  const u = q.get('redirect_uri'), id = q.get('client_id'), etat = q.get('state') || ''; if (!bonne(u, id, etat) || q.get('response_type') !== 'code') return refus('Cette adresse s’ouvre seulement depuis l’app Google Home.');
  return (await demande(env, 'client', { id })).ok ? formulaire(u, id, etat) : refus('Les identifiants donnés à Google ne sont plus ceux d’Oryn. Dans l’app, refais la préparation, puis recopie-les dans la console de Google.');
}
async function accorde(env, q) {
  const u = q.get('u'), id = q.get('id'), etat = q.get('etat') || '', n = (q.get('code') || '').replace(/\D/g, ''); if (!bonne(u, id, etat)) return refus('Recommence depuis l’app Google Home.');
  if (n.length !== 8) return formulaire(u, id, etat, 'Le code a huit chiffres.');
  const k = jeton('k.'), r = await demande(env, 'accorder', { id, h: await hex('code:' + n), k: await hex(k), u });
  if (r.ok) { const v = new URL(u); v.searchParams.set('code', k); v.searchParams.set('state', etat); return new Response(null, { status: 303, headers: { Location: v.href } }); }
  return r.non === 'client' ? refus('Recommence depuis l’app Google Home.') : formulaire(u, id, etat, r.non === 'code' ? 'Ce n’est pas le bon code. Vérifie-le dans Oryn.' : 'Ce code n’est plus valable. Demandes-en un nouveau dans Oryn.');
}
async function echange(req, env, q) {
  let id = q.get('client_id'), sec = q.get('client_secret'); const base = /^Basic ([A-Za-z0-9+/=]{4,400})$/.exec(req.headers.get('Authorization') || '')?.[1];
  if (base) try { const [a, ...b] = atob(base).split(':'); id = decodeURIComponent(a); sec = decodeURIComponent(b.join(':')); } catch { /* en-tête illisible : refusé plus bas */ }
  const quoi = q.get('grant_type'), non = () => J({ error: 'invalid_grant' }, 400); if (!IDENT.test(id || '') || !sec || !['authorization_code', 'refresh_token'].includes(quoi)) return non();
  const a = jeton('g.'), neuf = quoi === 'authorization_code' ? jeton('r.') : '', r = await demande(env, 'echanger', { id, secret: await hex(sec), a: await hex(a), ...(neuf ? { quoi: 'code', k: await hex(q.get('code') || ''), u: q.get('redirect_uri') || '', r: await hex(neuf) } : { quoi: 'jeton', r: await hex(q.get('refresh_token') || '') }) });
  return r.ok ? J({ token_type: 'Bearer', access_token: a, ...(neuf ? { refresh_token: neuf } : {}), expires_in: HEURE }) : non();
}

/* ================= CE QUE GOOGLE DEMANDE ================= */
const T = 'action.devices.types.', C = 'action.devices.commands.', X = 'action.devices.traits.', nz = s => String(s ?? '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9+]+/g, ' ').trim();
const GRANDES = ['netflix', 'youtube.leanback.v4', 'amazon', 'com.disney.disneyplus-prod', 'canalplus', 'spotify-beehive'], PAS = 5;
/* l'enceinte se lasse vite : au-delà, on dit que c'est en route, et la maison continue */
const vite = (p, ms, sinon) => Promise.race([p, new Promise(r => setTimeout(r, ms, sinon))]);
const lisEtat = async env => { const r = await vite(objet(env, 'etat', { qui: 'app' }).then(r => r.json()), 4500, null); return r?.branche && r.etat?.maison ? r.etat : null; };
const chaines = async env => { const r = await vite(objet(env, 'lire', { q: 'tele', a_partir: 0, soir: false }).then(r => r.json()).catch(() => null), 3500, null); return Array.isArray(r?.tele?.chaines) ? r.tele.chaines.map(c => [c[0], String(c[1] || '')]).filter(c => Number.isInteger(c[0]) && c[1]) : []; };
const court = s => String(s || '').replace(/\s+/g, ' ').trim().slice(0, 50);

export function appareils(e, ch = []) {
  const O = [], pose = (id, type, traits, name, nicknames = [], attributes = {}, model = '') => O.push({ id, type: T + type, traits: traits.map(t => X + t), name: { name: court(name), nicknames: [...new Set(nicknames.map(court))].filter(n => n && n !== court(name)), defaultNames: [] }, willReportState: false, attributes, deviceInfo: { manufacturer: 'Oryn', model: model || type } });
  const applis = (e.applis || []).filter(a => a[0] !== 'fr.salon.accueil').slice(0, 30), fav = new Set(e.plus?.favorites || []), C30 = [...ch.filter(c => fav.has(c[0])), ...ch.filter(c => !fav.has(c[0]))].slice(0, 30);
  for (const a of e.appareils || []) {
    if (a.genre === 'tv') {
      pose(a.id, 'TV', ['OnOff', 'Volume', 'TransportControl', 'AppSelector', ...(e.plus?.tele ? ['Channel'] : [])], 'Télé', ['TV', 'Télévision', a.nom], {
        commandOnlyOnOff: false, volumeMaxLevel: 100, volumeCanMuteAndUnmute: true, levelStepSize: PAS, commandOnlyVolume: false, transportControlSupportedCommands: ['PAUSE', 'RESUME'],
        availableApplications: applis.map(([key, n]) => ({ key, names: [{ name_synonym: [n], lang: 'fr' }, { name_synonym: [n], lang: 'en' }] })),
        ...(e.plus?.tele ? { commandOnlyChannels: true, availableChannels: C30.map(([n, nom]) => ({ key: String(n), names: [nom], number: String(n) })) } : {}) });
      for (const k of GRANDES) { const x = applis.find(y => y[0] === k); if (x) pose('appli:' + k, 'SCENE', ['Scene'], `${x[1]} sur la télé`, [`${x[1]} à la télé`], { sceneReversible: false }, 'Appli'); }
    } else if (a.genre === 'ordi') pose(a.id, 'SWITCH', ['OnOff'], a.nom, [a.nom.replace(/\bPC\b/i, 'ordinateur')], { commandOnlyOnOff: false }, 'Ordinateur');
  }
  for (const s of e.scenes || []) pose('scene:' + s.id, 'SCENE', ['Scene'], s.nom, [], { sceneReversible: false }, 'Routine');
  return O;
}
export function etatDe(e, id) {
  if (/^(?:scene|appli):/.test(id)) return { online: true, status: 'SUCCESS' }; const a = (e.appareils || []).find(a => a.id === id); if (!a) return { status: 'ERROR', errorCode: 'deviceNotFound' }; const s = a.etat || {};
  return { online: true, status: 'SUCCESS', on: !!s.allumee, ...(a.genre === 'tv' ? { currentVolume: Math.max(0, Math.min(100, Math.round(+s.volume) || 0)), isMuted: !!s.muet, currentApplication: (e.applis || []).find(x => x[1] === s.appli_nom)?.[0] || '' } : {}) };
}
/* une commande de Google → un ordre de la maison ; { deja } : rien à faire ; { non } : pas possible */
export function ordreDe(e, id, commande, v = {}, ch = []) {
  const c = String(commande || '').replace(C, ''); let m;
  if (c === 'ActivateScene') { if (v.deactivate) return { non: 'functionNotSupported' }; if ((m = /^scene:(.+)$/.exec(id))) return { scene: m[1] }; const tv = (e.appareils || []).find(a => a.genre === 'tv'); return (m = /^appli:(.+)$/.exec(id)) && tv ? { appareil: tv.id, action: 'appli', valeur: m[1] } : { non: 'functionNotSupported' }; }
  const a = (e.appareils || []).find(a => a.id === id), o = (action, valeur) => ({ appareil: id, action, ...(valeur === undefined ? {} : { valeur }) }); if (!a) return { non: 'deviceNotFound' };
  if (c === 'OnOff') { if (!!a.etat?.allumee === !!v.on) return { deja: true }; return o(v.on ? 'allumer' : a.genre === 'ordi' ? 'veille' : 'eteindre'); }
  if (a.genre !== 'tv') return { non: 'functionNotSupported' }; const borne = n => Math.max(0, Math.min(100, Math.round(n)));
  if (c === 'setVolume' && Number.isFinite(v.volumeLevel)) return o('volume', borne(v.volumeLevel));
  if (c === 'volumeRelative' && Number.isFinite(v.relativeSteps)) return o('volume', borne((+a.etat?.volume || 0) + (Math.abs(v.relativeSteps) < 3 ? v.relativeSteps * PAS : v.relativeSteps)));
  if (c === 'mute') return o('muet', v.mute === true); if (c === 'mediaPause') return o('pause'); if (c === 'mediaResume') return o('lecture');
  if (c === 'appSelect') { const x = (e.applis || []).find(x => x[0] === v.newApplication || v.newApplicationName && nz(x[1]) === nz(v.newApplicationName)); return x ? o('appli', x[0]) : { non: 'noAvailableApp' }; }
  if (c === 'selectChannel') { const n = +(v.channelCode || v.channelNumber || ch.find(x => nz(x[1]) === nz(v.channelName))?.[0]); return Number.isInteger(n) && n > 0 && n < 1000 ? o('chaine', n) : { non: 'noAvailableChannel' }; }
  if (c === 'relativeChannel' && v.relativeChannelChange) return o('touche', v.relativeChannelChange > 0 ? 'chaine_plus' : 'chaine_moins'); if (c === 'returnChannel') return o('touche', 'derniere');
  return { non: 'functionNotSupported' };
}
async function agit(env, e, id, x, ch) {
  const o = ordreDe(e, id, x.command, x.params, ch), dit = (status, plus = {}) => ({ ids: [id], status, ...plus }), v = x.params || {};
  const apres = { online: true, ...(typeof v.on === 'boolean' ? { on: v.on } : {}), ...(o.action === 'volume' ? { currentVolume: o.valeur } : {}), ...(o.action === 'muet' ? { isMuted: o.valeur } : {}), ...(o.action === 'appli' && !id.startsWith('appli:') ? { currentApplication: o.valeur } : {}) };
  if (o.deja) return dit('SUCCESS', { states: apres }); if (o.non) return dit('ERROR', { errorCode: o.non }); const propre = ordreApp(o); if (!propre) return dit('ERROR', { errorCode: 'functionNotSupported' });
  const r = await vite(objet(env, 'agir', { qui: 'app', ordre: propre }).then(r => r.json()), 4000, 'attend'); if (r === 'attend') return dit('PENDING', { states: apres });
  return r.ok ? dit('SUCCESS', { states: apres }) : dit('ERROR', { errorCode: r.error === 'maison_refus' ? 'actionNotAvailable' : 'deviceOffline' });
}
async function intention(env, x, qui) {
  const quoi = String(x?.intent || '').replace('action.devices.', ''), P = x?.payload || {}, muette = { errorCode: 'deviceOffline', status: 'ERROR' };
  if (quoi === 'DISCONNECT') { await demande(env, 'quitter'); return {}; }
  if (!['SYNC', 'QUERY', 'EXECUTE'].includes(quoi)) return { errorCode: 'protocolError', status: 'ERROR' }; const e = await lisEtat(env);
  if (quoi === 'SYNC') return e ? { agentUserId: (await hex('google:' + qui)).slice(0, 32), devices: appareils(e, e.plus?.tele ? await chaines(env) : []) } : muette;
  if (quoi === 'QUERY') return { devices: Object.fromEntries((P.devices || []).slice(0, 60).map(d => [String(d.id), e ? etatDe(e, String(d.id)) : { online: false, status: 'OFFLINE' }])) };
  const L = (P.commands || []).slice(0, 20).flatMap(c => (c.devices || []).slice(0, 60).map(d => [String(d.id), (c.execution || []).slice(0, 5)])).slice(0, 60); if (!e) return { commands: L.map(([id]) => ({ ids: [id], status: 'OFFLINE', errorCode: 'deviceOffline' })) };
  const ch = L.some(([, E]) => E.some(y => y.params?.channelName && !y.params.channelCode && !y.params.channelNumber)) ? await chaines(env) : [];
  /* un appareil reçoit ses ordres dans l'ordre ; les appareils avancent ensemble */
  return { commands: await Promise.all(L.map(async ([id, E]) => { let r = { ids: [id], status: 'ERROR', errorCode: 'functionNotSupported' }; for (const y of E) { r = await agit(env, e, id, y, ch); if (r.status === 'ERROR') break; } return r; })) };
}

/* ================= LA QUESTION DU SOIR, À VOIX HAUTE ================= */
const NOMBRE = n => n === 1 ? 'Une carte est' : `${n} cartes sont`, dort = ms => new Promise(r => setTimeout(r, ms));
/* ce qu'il y a à dire : d'après la progression (« rev ») et les questions préparées par l'app (« rsoir », web/holo/revise.js). null : rien à revoir, silence */
export function questionDuSoir(P, jour) {
  const C = P.find(p => p.id === 'rev')?.cartes || {}, due = e => { const j = +String(e ?? '').split('.')[1]; return Number.isFinite(j) && j <= jour; }; let n = 0; for (const k in C) for (const e of Object.values(C[k] || {})) if (due(e)) n++; if (!n) return null;
  const civ = String((P.find(p => p.id === 'jv') || {}).civ ?? ((P.find(p => p.id === 'main') || {}).seeded ? 'Monsieur' : '')).trim().slice(0, 30), L = (P.find(p => p.id === 'rsoir')?.l || []).filter(x => x && x.q && x.r && due(C[x.p]?.[x.k])), x = L.length ? L[jour % L.length] : null, net = (s, m) => String(s).replace(/[<>|{}\\`]/g, ' ').replace(/\s+/g, ' ').trim().slice(0, m);
  const debut = `Bonsoir${civ ? ' ' + civ : ''}. ${NOMBRE(n)} à revoir ce soir.`; return x ? { un: `${debut} Une question pour commencer. ${net(x.q, 300)} Prenez le temps d'y réfléchir.`, deux: `La réponse : ${net(x.r, 300)}${/[.!?]$/.test(net(x.r, 300)) ? '' : '.'}${n > 1 ? ' La suite vous attend dans Oryn.' : ''}` } : { un: `${debut} Elles vous attendent dans Oryn.` };
}
/* vrai : c'est dit, ou il n'y a rien à dire ; faux : la maison ne répond pas, on réessaiera au passage suivant */
export async function ditLeSoir(env, P, jour, pause = dort) {
  const d = questionDuSoir(P, jour); if (!d || !env.MAISON) return true; const e = await lisEtat(env), g = e?.appareils.find(a => a.genre === 'google'); if (!g) return false;
  const parle = async t => (await (await objet(env, 'agir', { qui: 'app', ordre: ordreApp({ appareil: g.id, action: 'dire', valeur: t }) })).json()).ok === true; if (!await parle(d.un)) return false;
  /* le temps de dire la question (treize signes par seconde environ), puis douze secondes pour y penser */
  if (d.deux) { await pause(Math.min(6e4, d.un.length * 75 + 12e3)); await parle(d.deux); } return true;
}
