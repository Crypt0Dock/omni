/* LA MAISON CONNECTÉE. Le PC de la maison (Oryn Maison) appelle le serveur et reste branché ; jamais l'inverse : aucun port n'est ouvert chez toi.
     app ou TV ─ /api/maison, /api/tv/maison ─► Worker ─► Maison (Durable Object) ═ WebSocket ═► le PC, qui commande les appareils
   Le PC fabrique son jeton (« m.… ») et le garde : le serveur n'en retient que l'empreinte SHA-256, posée par le propriétaire depuis l'app.
   Rien n'est gardé ici sur la maison : l'état est demandé au PC à chaque lecture, et rendu tel quel.
   Le PC reste seul juge : il vérifie chaque ordre et refuse tout quand il n'est pas à la maison.
   La TV ne peut rien commander tant que ce n'est pas autorisé dans l'app, et une autre TV n'hérite pas de ce droit. */
import { POPULAIRES, titres } from './titres.js';
import { coffre, googleApp } from './google-maison.js';
const J = (o, status = 200, h = {}) => new Response(JSON.stringify(o), { status, headers: { 'Content-Type': 'application/json', ...h } });
const hex = async s => [...new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(s)))].map(b => b.toString(16).padStart(2, '0')).join('');
const egal = (a, b) => { let d = a.length ^ b.length; for (let i = 0; i < a.length; i++) d |= a.charCodeAt(i) ^ b.charCodeAt(i % (b.length || 1)); return d === 0; };
const EMPREINTE = /^[0-9a-f]{64}$/, IDENT = /^[\w-]{1,40}$/, OCTETS = 120000;
export const objet = (env, chemin, o) => env.MAISON.get(env.MAISON.idFromName('maison')).fetch('https://maison/' + chemin, o === undefined ? undefined : { method: 'POST', body: JSON.stringify(o) });

/* Un ordre bien formé, ou null : une scène, un retour en arrière, ou une action d'un appareil */
export function ordrePropre(b) {
  if (!b || typeof b !== 'object') return null; if (b.annuler === true) return { annuler: true }; if (b.scene !== undefined) return IDENT.test(b.scene) && typeof b.scene === 'string' ? { scene: b.scene } : null;
  const v = b.valeur, bon = v === undefined || v === null || typeof v === 'boolean' || Number.isFinite(v) || typeof v === 'string' && v.length <= 80;
  return typeof b.appareil === 'string' && IDENT.test(b.appareil) && typeof b.action === 'string' && IDENT.test(b.action) && bon ? { appareil: b.appareil, action: b.action, ...(v === undefined || v === null ? {} : { valeur: v }) } : null;
}

/* En plus, pour l'app seulement : une minuterie, un programme à activer, une chaîne favorite, une routine ou un réveil, tout ce qu'on demande à l'enceinte (le PC de la maison vérifie leur contenu) */
export function ordreApp(b) {
  if (!b || typeof b !== 'object') return null; const id = x => typeof x === 'string' && IDENT.test(x), m = b.minuteur;
  if (m !== undefined) return m && id(m.appareil) && Number.isInteger(m.minutes) && m.minutes > 0 && m.minutes <= 720 ? { minuteur: { appareil: m.appareil, minutes: m.minutes } } : null;
  if (b.annuler_minuteur !== undefined) return id(b.annuler_minuteur) ? { annuler_minuteur: b.annuler_minuteur } : null;
  if (b.favori !== undefined) return Number.isInteger(b.favori) && b.favori > 0 && b.favori < 1000 && typeof b.actif === 'boolean' ? { favori: b.favori, actif: b.actif } : null;
  for (const k of ['routine', 'reveil']) if (b[k] !== undefined) return b[k] && typeof b[k] === 'object' && id(b[k].id) && JSON.stringify(b[k]).length <= 8000 ? { [k]: b[k] } : null;
  for (const k of ['supprimer_routine', 'supprimer_reveil']) if (b[k] !== undefined) return id(b[k]) ? { [k]: b[k] } : null;
  if (b.reveil_geste !== undefined) return ['arreter', 'repeter'].includes(b.reveil_geste) ? { reveil_geste: b.reveil_geste } : null;
  if (b.epingle !== undefined) return typeof b.epingle === 'string' && /^[a-z]+:[\w-]{1,40}$/.test(b.epingle) && id(b.appareil) && typeof b.actif === 'boolean' ? { epingle: b.epingle, appareil: b.appareil, actif: b.actif } : null;
  if (b.action === 'copier') return typeof b.valeur === 'string' && !!b.valeur.trim() && b.valeur.length <= 1000 && id(b.appareil) ? { appareil: b.appareil, action: 'copier', valeur: b.valeur } : null;
  if (b.action === 'site' && typeof b.valeur === 'string' && b.valeur.length <= 300) return ordrePropre({ ...b, valeur: '' }) && { appareil: b.appareil, action: 'site', valeur: b.valeur };
  if (b.programme !== undefined) return id(b.programme) && typeof b.actif === 'boolean' ? { programme: b.programme, actif: b.actif } : null;
  /* l'enceinte : un rappel ou un minuteur dit à voix haute, une radio gardée, un texte à lire, un son pour une durée */
  const phrase = (x, n) => typeof x === 'string' && !!x.trim() && x.length <= n, r = b.rappel;
  if (r !== undefined) return r && phrase(r.texte, 160) && Number.isFinite(r.minutes) && r.minutes > 0 && r.minutes <= 10080 ? { rappel: { texte: r.texte, minutes: r.minutes, ...(r.compte === true ? { compte: true } : {}) } } : null;
  if (b.ajout !== undefined) return id(b.ajout) && typeof b.actif === 'boolean' ? { ajout: b.ajout, actif: b.actif } : null;
  const long = { annonce: 200, dire: 700, question: 200 }[b.action]; if (long && typeof b.valeur === 'string') return phrase(b.valeur, long) && ordrePropre({ ...b, valeur: '' }) && { appareil: b.appareil, action: b.action, valeur: b.valeur } || null;
  if (b.pendant !== undefined) { const o = Number.isInteger(b.pendant) && b.pendant > 0 && b.pendant <= 720 && ordrePropre(b); return o && o.action ? { ...o, pendant: b.pendant } : null; }
  return ordrePropre(b);
}

/* Le PC se branche : GET /api/maison/pont, avec son jeton */
export async function maisonBranche(req, env) {
  const t = /^Bearer (m\.[\w-]{43})$/.exec(req.headers.get('Authorization') || '')?.[1]; if (!env.MAISON || !t) return J({ error: 'unauthorized' }, 401);
  if (req.headers.get('Upgrade') !== 'websocket') return J({ error: 'upgrade' }, 426);
  return env.MAISON.get(env.MAISON.idFromName('maison')).fetch('https://maison/brancher', { headers: { Upgrade: 'websocket', 'X-Empreinte': await hex(t) } });
}

/* Depuis l'app (propriétaire déjà identifié) */
export async function maisonRoute(p, M, env, body, HttpError, S = new URLSearchParams()) {
  /* un film ou une série : le PC de la maison n'y est pour rien */
  if (p === '/api/maison/titres' && M === 'GET') {
    const q = (S.get('q') || '').replace(/\s+/g, ' ').trim(), sur = S.get('sur'); if (sur ? !Object.hasOwn(POPULAIRES, sur) : q.length < 2 || q.length > 80) throw new HttpError(400, 'bad_recherche');
    const L = await titres(sur ? { sur } : { q }); if (!L) throw new HttpError(502, 'titres_absents'); return J({ titres: L }, 200, { 'Cache-Control': 'private, max-age=3600' });
  }
  if (!env.MAISON) throw new HttpError(503, 'maison_absente');
  if (p === '/api/maison/google' || p.startsWith('/api/maison/google/')) return googleApp(M, p.slice(18), env, body, HttpError);
  if (p === '/api/maison' && M === 'GET') return objet(env, 'etat', { qui: 'app' });
  /* les chaînes et leurs programmes, page par page ; les logos, huit à la fois, gardés une semaine par le navigateur */
  if (p === '/api/maison/tele' && M === 'GET') { const de = +(S.get('de') || 0); if (!Number.isInteger(de) || de < 0 || de > 2000) throw new HttpError(400, 'bad_page'); return objet(env, 'lire', { q: 'tele', a_partir: de, soir: S.get('soir') === '1' }); }
  if (p === '/api/maison/logos' && M === 'GET') { const n = (S.get('n') || '').split(',').map(Number); if (n.length > 8 || !n.every(x => Number.isInteger(x) && x > 0 && x < 1000)) throw new HttpError(400, 'bad_page'); return objet(env, 'lire', { q: 'logos', n }); }
  /* de quoi composer une routine ou un réveil ; les jeux et les applis d'un ordinateur ; par où sort son son et ce qui y est ouvert (jamais gardé) */
  if (p === '/api/maison/atelier' && M === 'GET') return objet(env, 'lire', { q: 'atelier' });
  if (p === '/api/maison/poste' && M === 'GET') { const a = S.get('de') || ''; if (!IDENT.test(a)) throw new HttpError(400, 'bad_appareil'); return objet(env, 'lire', { q: 'poste', appareil: a }); }
  if (p === '/api/maison/jeux' && M === 'GET') { const a = S.get('de') || ''; if (!IDENT.test(a)) throw new HttpError(400, 'bad_appareil'); return objet(env, 'lire', { q: 'jeux', appareil: a }); }
  /* tout ce que l'enceinte peut jouer, et la recherche d'une radio ou d'un podcast (c'est la maison qui interroge les annuaires publics) */
  if (p === '/api/maison/enceinte' && M === 'GET') return objet(env, 'lire', { q: 'enceinte' });
  if (p === '/api/maison/cherche' && M === 'GET') { const genre = S.get('genre'), texte = (S.get('q') || '').replace(/\s+/g, ' ').trim(); if (!['radio', 'podcast'].includes(genre) || texte.length < 2 || texte.length > 60) throw new HttpError(400, 'bad_recherche'); return objet(env, 'lire', { q: 'cherche', genre, texte }); }
  if (p === '/api/maison' && M === 'POST') { const o = ordreApp(await body()); if (!o) throw new HttpError(400, 'bad_ordre'); return objet(env, 'agir', { qui: 'app', ordre: o }); }
  if (p === '/api/maison/acces' && M === 'PUT') { const { empreinte } = await body(); if (typeof empreinte !== 'string' || !EMPREINTE.test(empreinte)) throw new HttpError(400, 'bad_empreinte'); return objet(env, 'relier', { h: empreinte }); }
  if (p === '/api/maison/acces' && M === 'DELETE') return objet(env, 'oublier', {});
  if (p === '/api/maison/tv' && M === 'PUT') { const oui = (await body()).oui === true, tv = (await env.OMNI.get('tv:acces', { type: 'json' }))?.h || ''; if (oui && !tv) throw new HttpError(409, 'tv_absente'); return objet(env, 'tv', { h: oui ? tv : '' }); }
  throw new HttpError(404, 'not_found');
}

/* Depuis la TV : son jeton vient d'être vérifié, « h » est son empreinte */
export async function maisonTv(M, h, env, body, HttpError) {
  if (!env.MAISON) throw new HttpError(503, 'maison_absente');
  if (M === 'GET') return objet(env, 'etat', { qui: 'tv', h });
  if (M === 'POST') { const o = ordrePropre(await body()); if (!o) throw new HttpError(400, 'bad_ordre'); return objet(env, 'agir', { qui: 'tv', h, ordre: o }); }
  throw new HttpError(404, 'not_found');
}

export class Maison {
  /* l'objet s'endort entre deux messages sans couper la connexion */
  constructor(ctx) { this.ctx = ctx; this.recus = new Map(); ctx.setWebSocketAutoResponse(new WebSocketRequestResponsePair('ping', 'pong')); }
  /* une connexion muette depuis 90 s est morte, même si personne ne l'a dit */
  vivante() { return this.ctx.getWebSockets('pc').find(w => w.readyState === 1 && Date.now() - Math.max(this.ctx.getWebSocketAutoResponseTimestamp(w)?.getTime() || 0, w.deserializeAttachment()?.t || 0) < 9e4); }
  couper(raison) { for (const w of this.ctx.getWebSockets('pc')) try { w.close(4000, raison); } catch {} }
  async fetch(req) {
    const p = new URL(req.url).pathname, S = this.ctx.storage, acces = await S.get('acces');
    if (p === '/brancher') {
      if (!acces || !egal(req.headers.get('X-Empreinte') || '', acces.h)) return J({ error: 'unauthorized' }, 401);
      const { 0: lui, 1: moi } = new WebSocketPair(); this.couper('remplacee'); this.ctx.acceptWebSocket(moi, ['pc']); moi.serializeAttachment({ t: Date.now() }); return new Response(null, { status: 101, webSocket: lui });
    }
    const b = await req.json();
    if (p === '/relier') { if (acces?.h !== b.h) { this.couper('remplacee'); await S.put('acces', { h: b.h, at: Date.now() }); } return J({ ok: true }); }
    if (p === '/oublier') { this.couper('retiree'); await S.deleteAll(); return J({ ok: true }); }
    if (p === '/google') return J(await coffre(S, b)); /* la liaison avec Google Home (google-maison.js) : des empreintes seulement */
    if (p === '/tv') { if (b.h) await S.put('tv', b.h); else await S.delete('tv'); return J({ ok: true }); }
    const tv = await S.get('tv') || ''; if (b.qui === 'tv' && !(tv && egal(b.h || '', tv))) return J({ error: 'maison_interdite' }, 403);
    const base = b.qui === 'tv' ? {} : { tv: !!tv, depuis: acces?.at || null }; if (!acces) return J(p === '/etat' ? { relie: false, ...base } : { error: 'maison_absente' }, p === '/etat' ? 200 : 409);
    const w = this.vivante(); if (!w) return J(p === '/etat' ? { relie: true, branche: false, ...base } : { error: 'maison_absente' }, p === '/etat' ? 200 : 409);
    /* rien n'est gardé ici non plus : la question est posée au PC, sa réponse est rendue telle quelle */
    if (p === '/lire') { const r = await this.demande(w, { ...b, de: 'app' }), v = r?.[b.q]; return !r ? J({ error: 'maison_muette' }, 504) : v && typeof v === 'object' ? J({ [b.q]: v }, 200, b.q === 'logos' && v.length === b.n.length ? { 'Cache-Control': 'private, max-age=604800' } : {}) : J({ error: 'maison_refus', detail: String(r.non || 'Oryn Maison est à mettre à jour pour cela.').slice(0, 240) }, 409); }
    const r = await this.demande(w, p === '/etat' ? { q: 'etat', de: b.qui } : { q: 'agir', de: b.qui, ...b.ordre });
    if (p === '/etat') return J(r?.etat && typeof r.etat === 'object' ? { relie: true, branche: true, ...base, etat: r.etat } : { relie: true, branche: false, ...base });
    return r ? J(r.non ? { error: 'maison_refus', detail: String(r.non).slice(0, 240) } : { ok: true, ...(r.dit ? { dit: String(r.dit).slice(0, 240) } : {}) }, r.non ? 409 : 200) : J({ error: 'maison_muette' }, 504);
  }
  /* sans réponse, on ne prétend pas que l'ordre est passé */
  demande(w, o) { const id = crypto.randomUUID(); return new Promise(ok => { const h = setTimeout(() => { this.recus.delete(id); ok(null); }, 12e3); this.recus.set(id, r => { clearTimeout(h); this.recus.delete(id); ok(r); }); try { w.send(JSON.stringify({ ...o, id })); } catch { this.recus.get(id)(null); } }); }
  async webSocketMessage(w, m) { if (typeof m !== 'string' || m.length > OCTETS) return; let o; try { o = JSON.parse(m); } catch { return; } w.serializeAttachment({ t: Date.now() }); this.recus.get(o?.re)?.(o); }
  webSocketClose(w) { try { w.close(); } catch {} if (!this.vivante()) for (const f of [...this.recus.values()]) f(null); }
  webSocketError(w) { this.webSocketClose(w); }
}
