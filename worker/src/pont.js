/* LE PONT vers la machine de l'assistant (dossier vm/). C'est elle qui appelle le serveur, jamais l'inverse : aucun port n'est ouvert chez elle.
     app ─ POST /api/ia/compte ─► Worker ─► Pont (Durable Object) ═ WebSocket ═► la machine, où tourne l'outil officiel de Google avec le compte de la personne
   On lui confie une demande ENTIÈRE et elle rend une réponse. Elle ne reçoit aucun outil d'Oryn et ne peut rien faire ici.
   La machine a son propre mot de passe (« v.… »), créé chez elle et qui n'en sort jamais : le serveur n'en connaît que l'empreinte SHA-256 (secret PONT_EMPREINTE).
   La réponse passe au fil de l'eau, une ligne JSON par morceau : { m: 'texte' } ou { c: 1 } quand une recherche web commence, puis { fin: 1, texte, recherche, modele } ou { error }.
   Rien n'est gardé : ni question, ni réponse.
   La voix passe par le même chemin : { voix, t, v, d, p, s, f } dans un sens (f : phrase préparée d'avance), le MP3 dans l'autre (36 caractères d'identifiant, puis le son). Voir vm/fichiers/voix.py.
   Un objet à construire en 3D aussi : { objet: 'stylo', interieur } dans un sens, son plan ligne à ligne dans l'autre (objet.js).
   Le mentor aussi (mentor.js) : { mentor: 1, q, pieces }. Une pièce jointe est un texte { n, t } ou une photo { n, m } ; les photos partent d'abord, en morceaux { piece: id, i, d }, car un message ne dépasse pas la taille admise par la machine.
   L'atelier passe par la même connexion : { ordre: 'modifier' | 'corriger' | 'publier' | 'revenir' | 'retirer' | 'arreter' } dans un sens, son avancement dans l'autre.
   Le serveur ne fait que transmettre et retenir le dernier état connu : la clé GitHub reste chez la machine (vm/fichiers/depot.py). */
const J = (o, status = 200) => new Response(JSON.stringify(o), { status, headers: { 'Content-Type': 'application/json' } });
const hex = async s => [...new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(s)))].map(b => b.toString(16).padStart(2, '0')).join('');
const egal = (a, b) => { let d = a.length ^ b.length; for (let i = 0; i < a.length; i++) d |= a.charCodeAt(i) ^ b.charCodeAt(i % (b.length || 1)); return d === 0; };
const txt = (s, n) => String(s ?? '').slice(0, n), pret = env => !!env.PONT && /^[0-9a-f]{64}$/.test(env.PONT_EMPREINTE || ''), objet = env => env.PONT.get(env.PONT.idFromName('virgile'));

/* Ce que la personne joint à sa demande : des textes (36 000 caractères en tout) et des photos (2,6 Mo en tout). null : quelque chose n'est pas ce qu'il prétend être, rien ne part */
const PHOTO = /^image\/(?:jpeg|png|webp)$/, B64 = /^[A-Za-z0-9+/]+={0,2}$/, MORCEAU = 96_000;
export function piecesDe(P) {
  let t = 0, o = 0; const L = []; if (P == null) return L; if (!Array.isArray(P) || P.length > 8) return null;
  for (const x of P) { const n = txt(x?.n, 80); if (typeof x?.t === 'string') { const s = x.t.slice(0, 36_000 - t); if (s.trim()) { t += s.length; L.push({ n, t: s }); } } else if (PHOTO.test(x?.m) && typeof x.d === 'string' && x.d.length > 60 && (o += x.d.length) <= 2.6e6 && B64.test(x.d)) L.push({ n, m: x.m, d: x.d }); else return null; }
  return L;
}

/* La machine se branche : GET /api/pont, avec son mot de passe */
export async function pontBranche(req, env) {
  if (!pret(env)) return J({ error: 'not_found' }, 404); const t = /^Bearer (v\.[A-Za-z0-9_-]{40,90})$/.exec(req.headers.get('Authorization') || '')?.[1];
  if (!t || !egal(await hex(t), env.PONT_EMPREINTE)) return J({ error: 'unauthorized' }, 401); if (req.headers.get('Upgrade') !== 'websocket') return J({ error: 'upgrade' }, 426);
  return objet(env).fetch('https://pont/brancher', { headers: { Upgrade: 'websocket' } });
}
/* null : pas de machine installée. Sinon { branche, modele, reste, remise } ; « reste » = part du quota de la semaine, de 0 à 1 */
export async function pontEtat(env) { if (!pret(env)) return null; try { return await (await objet(env).fetch('https://pont/etat')).json(); } catch { return { branche: false }; } }
export async function pontDemande(env, b) {
  if (!pret(env)) return { error: 'compte_absent' }; const q = txt(b.q, 1200).trim(); if (!q) return { error: 'bad_body' };
  const c = { q, quand: txt(b.quand, 80), lieu: txt(b.lieu, 160), nom: txt(b.nom, 24), civ: txt(b.civ, 24), longueur: ['court', 'detail'].includes(b.longueur) ? b.longueur : '', gouts: (Array.isArray(b.gouts) ? b.gouts : []).slice(-24).map(x => txt(x, 240)), ...(b.projet ? { projet: 1 } : {}), ...(b.niveau === 'fort' ? { niveau: 'fort', ...(b.toujours ? { toujours: 1 } : {}) } : {}), avant: (Array.isArray(b.avant) ? b.avant : []).slice(-3).map(x => ({ q: txt(x?.q, 600), r: txt(x?.r, 900) })), donnees: (Array.isArray(b.donnees) ? b.donnees : []).slice(0, 4).map(x => ({ d: txt(x?.d, 60), t: txt(x?.t, 4000) })) }, pieces = piecesDe(b.pieces); if (!pieces) return { error: 'piece_refusee' }; if (pieces.length) c.pieces = pieces;
  try { const r = await objet(env).fetch('https://pont/demande', { method: 'POST', body: JSON.stringify(c) }); return /ndjson/.test(r.headers.get('Content-Type') || '') ? r : await r.json(); } catch { return { error: 'compte_absent' }; }
}

/* Le plan d'un objet à construire en 3D (objet.js) : elle reçoit un nom d'objet, rien d'autre. « objet_absent » : la machine n'a pas encore cet agent */
export async function pontObjet(env, { sujet, interieur, soigne }) {
  if (!pret(env)) return { error: 'compte_absent' };
  try { const r = await objet(env).fetch('https://pont/demande', { method: 'POST', body: JSON.stringify({ objet: txt(sujet, 160), ...(interieur ? { interieur: 1 } : {}), ...(soigne ? { soigne: 1 } : {}) }) }); return /ndjson/.test(r.headers.get('Content-Type') || '') ? r : await r.json(); } catch { return { error: 'compte_absent' }; }
}

/* Le mentor : une demande déjà rédigée (mentor.js) et ce qui est joint. « mentor_absent » : la machine n'a pas encore cet agent */
export async function pontMentor(env, { q, pieces, soigne }) {
  if (!pret(env)) return { error: 'compte_absent' };
  try { const r = await objet(env).fetch('https://pont/demande', { method: 'POST', body: JSON.stringify({ mentor: 1, q, ...(pieces.length ? { pieces } : {}), ...(soigne ? { soigne: 1 } : {}) }) }); return /ndjson/.test(r.headers.get('Content-Type') || '') ? r : await r.json(); } catch { return { error: 'compte_absent' }; }
}

/* On parle d'un objet en 3D : la machine lance l'outil d'avance. Rien n'est envoyé à Google */
export async function pontChauffe(env) { if (!pret(env)) return { ok: false }; try { return await (await objet(env).fetch('https://pont/chauffe')).json(); } catch { return { ok: false }; } }

/* Une phrase à dire, déjà écrite en toutes lettres : rend le MP3. Sans texte : la voix est seulement réveillée. */
export async function pontVoix(env, b) {
  if (!pret(env)) return { error: 'voix_absente' }; const t = txt(b.t, 400).trim(), n = (x, a, z, d) => typeof x === 'number' && x >= a && x <= z ? x : d;
  try { const r = await objet(env).fetch('https://pont/voix', { method: 'POST', body: JSON.stringify({ t, v: ['lea', 'hugo', 'marc'].includes(b.v) ? b.v : 'lea', d: n(b.d, .8, 1.4, 1), p: Math.round(n(b.p, 5, 8, 5)), s: txt(b.s, 24), ...(b.f ? { f: 1 } : {}) }) }); return /^audio/.test(r.headers.get('Content-Type') || '') ? r : await r.json(); } catch { return { error: 'voix_absente' }; }
}

/* Les modifications de l'app confiées à la machine : les dix dernières, la plus récente en premier */
export async function atelierListe(env) { if (!pret(env)) return []; try { return await (await objet(env).fetch('https://pont/atelier')).json(); } catch { return []; } }
/* {} si la machine a accepté l'ordre, sinon { error } : « occupe », « etat » ou « absent » */
export async function atelierOrdre(env, o) { if (!pret(env)) return { error: 'atelier_absent' }; try { return await (await objet(env).fetch('https://pont/ordre', { method: 'POST', body: JSON.stringify(o) })).json(); } catch { return { error: 'atelier_absent' }; } }
const AVIS = { prete: 'La modification est prête', enligne: 'La modification est en ligne', defait: 'La version d’avant est de nouveau en ligne', technique: 'C’est à faire avec Claude Code', question: 'Une question sur votre modification', echec: 'La modification n’a pas abouti' };

const ERR = { quota: 'compte_quota', connexion: 'compte_connexion', delai: 'compte_delai', remplacee: 'compte_remplacee' };
export class Pont {
  /* l'objet s'endort entre deux messages sans couper la connexion : rien ne tourne quand personne ne parle */
  constructor(ctx, env) { this.ctx = ctx; this.env = env; this.attente = new Map(); this.recus = new Map(); this.sons = new Map(); ctx.setWebSocketAutoResponse(new WebSocketRequestResponsePair('ping', 'pong')); }
  /* une connexion muette depuis 90 s est morte, même si personne ne l'a dit */
  vivante() { return this.ctx.getWebSockets('vm').find(w => w.readyState === 1 && Date.now() - Math.max(this.ctx.getWebSocketAutoResponseTimestamp(w)?.getTime() || 0, w.deserializeAttachment()?.t || 0) < 9e4); }
  async fetch(req) {
    const p = new URL(req.url).pathname;
    if (p === '/brancher') { const { 0: elle, 1: moi } = new WebSocketPair(); for (const w of this.ctx.getWebSockets('vm')) try { w.close(4000, 'remplacee'); } catch {} this.ctx.acceptWebSocket(moi, ['vm']); moi.serializeAttachment({ t: Date.now() });
      for (const x of [...this.attente.values()]) x.fin({ error: 'compte_absent' }); for (const f of [...this.sons.values()]) f({ error: 'voix_absente' }); /* ce qu'attendait l'ancienne connexion ne viendra plus : l'app prend le relais tout de suite */
      return new Response(null, { status: 101, webSocket: elle }); }
    const w = this.vivante(), e = w?.deserializeAttachment() || {}; if (p === '/etat') return J(w ? { branche: true, modele: e.modele, reste: e.reste, remise: e.remise, depot: e.depot, voix: !!e.voix, objet: !!e.objet, mentor: !!e.mentor } : { branche: false, depot: await this.ctx.storage.get('depot') });
    if (p === '/atelier') return J(await this.ctx.storage.get('atelier') || []);
    if (p === '/ordre') return this.ordre(w, await req.json());
    if (p === '/chauffe') { if (w && e.objet) try { w.send(JSON.stringify({ chauffe: 1 })); return J({ ok: true }); } catch {} return J({ ok: false }); }
    if (p === '/voix') return this.voix(w, await req.json());
    if (!w) return J({ error: 'compte_absent' }); const c = await req.json(), id = crypto.randomUUID(); if (c.objet && !e.objet) return J({ error: 'objet_absent' }); if ((c.mentor || c.pieces) && !e.mentor) return J({ error: 'mentor_absent' });
    const { readable, writable } = new TransformStream(), W = writable.getWriter(), enc = new TextEncoder(), ecrit = o => { W.write(enc.encode(JSON.stringify(o) + '\n')).catch(() => {}); };
    const fin = o => { if (!this.attente.delete(id)) return; clearTimeout(h); ecrit(o); W.close().catch(() => {}); }, h = setTimeout(() => fin({ error: 'compte_delai' }), c.objet || c.mentor ? 125e3 : c.niveau || c.pieces ? 105e3 : 55e3); this.attente.set(id, { suite: (m, c) => ecrit(c ? { c: 1 } : { m }), fin });
    W.closed.catch(() => { if (!this.attente.delete(id)) return; clearTimeout(h); try { w.send(JSON.stringify({ stop: id })); } catch {} }); /* l'app a raccroché : la machine s'arrête aussi */
    try { c.pieces?.forEach((x, i) => { for (let k = 0; x.d && k < x.d.length; k += MORCEAU) w.send(JSON.stringify({ piece: id, i, d: x.d.slice(k, k + MORCEAU) })); }); w.send(JSON.stringify({ id, ...c, ...(c.pieces ? { pieces: c.pieces.map(({ d, ...x }) => x) } : {}) })); } catch { fin({ error: 'compte_absent' }); } return new Response(readable, { headers: { 'Content-Type': 'application/x-ndjson; charset=utf-8', 'Cache-Control': 'no-store, no-transform' } });
  }
  async voix(w, o) { if (!w || !w.deserializeAttachment()?.voix) return J({ error: 'voix_absente' }); const id = crypto.randomUUID(); return new Promise(ok => { const fin = r => { if (!this.sons.delete(id)) return; clearTimeout(h); ok(r instanceof ArrayBuffer ? new Response(r, { headers: { 'Content-Type': 'audio/mpeg', 'Cache-Control': 'no-store' } }) : J(r)); }, h = setTimeout(() => fin({ error: 'voix_muette' }), o.t ? 2e4 : 4e4); this.sons.set(id, fin); try { w.send(JSON.stringify({ voix: id, ...(o.t ? o : {}) })); } catch { fin({ error: 'voix_absente' }); } }); }
  /* un ordre est accepté ou refusé par la machine ; sans réponse, on ne prétend pas qu'il est passé */
  async ordre(w, o) { if (!w) return J({ error: 'atelier_absent' }); const id = crypto.randomUUID(); return J(await new Promise(ok => { const h = setTimeout(() => { this.recus.delete(id); ok({ error: 'atelier_muet' }); }, 12e3); this.recus.set(id, r => { clearTimeout(h); this.recus.delete(id); ok(r.non ? { error: 'atelier_' + (['occupe', 'etat'].includes(r.non) ? r.non : 'refus') } : {}); }); try { w.send(JSON.stringify({ ...o, id })); } catch { this.recus.get(id)({ non: 'refus' }); } })); }
  async suivi(t, avis) { if (!/^v-[a-z0-9]{4,20}$/.test(t?.id || '')) return; const o = {}; for (const k in t) { const v = t[k]; o[k] = typeof v === 'string' ? txt(v, k === 'guide' ? 6000 : k === 'demande' ? 4000 : 1500) : Array.isArray(v) ? v.slice(0, 20).map(x => txt(x, 500)) : typeof v === 'number' || typeof v === 'boolean' ? v : null; }
    const L = (await this.ctx.storage.get('atelier') || []).filter(x => x.id !== o.id), av = (await this.ctx.storage.get('avis')) || ''; await this.ctx.storage.put('atelier', [o, ...L].sort((a, b) => (b.ne || 0) - (a.ne || 0)).slice(0, 10));
    const cle = o.id + o.etat + (o.sha || '') + (o.maj || ''); if (avis && AVIS[o.etat] && cle !== av) { await this.ctx.storage.put('avis', cle); await Pont.pousse?.(this.env, { title: AVIS[o.etat], body: txt(o.titre || o.demande, 120), tag: 'atelier', url: './#holo?atelier=' + o.id }); } }
  async webSocketMessage(w, m) {
    if (m instanceof ArrayBuffer) return m.byteLength > 36 && m.byteLength < 9e5 ? this.sons.get(new TextDecoder().decode(m.slice(0, 36)))?.(m.slice(36)) : undefined;
    if (typeof m !== 'string' || m.length > 40000) return; let o; try { o = JSON.parse(m); } catch { return; } const a = w.deserializeAttachment() || {};
    if (o.atelier) return this.suivi(o.atelier, !!o.avis).catch(() => {}); if (o.recu) return this.recus.get(o.recu)?.(o);
    if (this.sons.has(o.id)) return this.sons.get(o.id)(o.fin ? { ok: true } : { error: o.erreur === 'remplacee' ? 'voix_remplacee' : 'voix_muette' });
    if (o.etat && typeof o.depot === 'string') { a.depot = /^\w[\w-]{0,59}\/\w[\w.-]{0,99}$/.test(o.depot) ? o.depot : null; await this.ctx.storage.put('depot', a.depot); }
    if (o.etat) return w.serializeAttachment({ ...a, t: Date.now(), modele: txt(o.modele, 60), reste: typeof o.reste === 'number' ? Math.min(1, Math.max(0, o.reste)) : a.reste ?? null, remise: txt(o.remise, 40) || a.remise || null, voix: o.voix === true, objet: o.objet === true, mentor: o.mentor === true });
    const x = this.attente.get(o.id); if (!x) return; if (typeof o.suite === 'string') return x.suite(txt(o.suite, 4000), !!o.cherche); x.fin(o.erreur ? { error: ERR[o.erreur] || 'compte_erreur' } : { fin: 1, texte: txt(o.texte, 8000), recherche: !!o.recherche, modele: txt(o.modele, 60) });
  }
  webSocketClose(w) { try { w.close(); } catch {} if (!this.vivante()) { for (const x of [...this.attente.values()]) x.fin({ error: 'compte_absent' }); for (const f of [...this.sons.values()]) f({ error: 'voix_absente' }); } }
  webSocketError(w) { this.webSocketClose(w); }
}
