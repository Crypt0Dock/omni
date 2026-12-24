/* LE PONT vers la machine de l'assistant (dossier vm/). C'est elle qui appelle le serveur, jamais l'inverse : aucun port n'est ouvert chez elle.
     app ─ POST /api/ia/compte ─► Worker ─► Pont (Durable Object) ═ WebSocket ═► la machine, où tourne l'outil officiel de Google avec le compte de la personne
   On lui confie une demande ENTIÈRE et elle rend une réponse. Elle ne reçoit aucun outil d'Oryn et ne peut rien faire ici.
   La machine a son propre mot de passe (« v.… »), créé chez elle et qui n'en sort jamais : le serveur n'en connaît que l'empreinte SHA-256 (secret PONT_EMPREINTE).
   La réponse passe au fil de l'eau, une ligne JSON par morceau : { m: 'texte' } ou { c: 1 } quand une recherche web commence, puis { fin: 1, texte, recherche, modele } ou { error }.
   Rien n'est gardé : ni question, ni réponse. */
const J = (o, status = 200) => new Response(JSON.stringify(o), { status, headers: { 'Content-Type': 'application/json' } });
const hex = async s => [...new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(s)))].map(b => b.toString(16).padStart(2, '0')).join('');
const egal = (a, b) => { let d = a.length ^ b.length; for (let i = 0; i < a.length; i++) d |= a.charCodeAt(i) ^ b.charCodeAt(i % (b.length || 1)); return d === 0; };
const txt = (s, n) => String(s ?? '').slice(0, n), pret = env => !!env.PONT && /^[0-9a-f]{64}$/.test(env.PONT_EMPREINTE || ''), objet = env => env.PONT.get(env.PONT.idFromName('virgile'));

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
  const c = { q, quand: txt(b.quand, 80), lieu: txt(b.lieu, 160), nom: txt(b.nom, 24), civ: txt(b.civ, 24), avant: (Array.isArray(b.avant) ? b.avant : []).slice(-3).map(x => ({ q: txt(x?.q, 600), r: txt(x?.r, 900) })), donnees: (Array.isArray(b.donnees) ? b.donnees : []).slice(0, 4).map(x => ({ d: txt(x?.d, 60), t: txt(x?.t, 4000) })) };
  try { const r = await objet(env).fetch('https://pont/demande', { method: 'POST', body: JSON.stringify(c) }); return /ndjson/.test(r.headers.get('Content-Type') || '') ? r : await r.json(); } catch { return { error: 'compte_absent' }; }
}

const ERR = { quota: 'compte_quota', connexion: 'compte_connexion', delai: 'compte_delai', remplacee: 'compte_remplacee' };
export class Pont {
  /* l'objet s'endort entre deux messages sans couper la connexion : rien ne tourne quand personne ne parle */
  constructor(ctx) { this.ctx = ctx; this.attente = new Map(); ctx.setWebSocketAutoResponse(new WebSocketRequestResponsePair('ping', 'pong')); }
  /* une connexion muette depuis 90 s est morte, même si personne ne l'a dit */
  vivante() { return this.ctx.getWebSockets('vm').find(w => w.readyState === 1 && Date.now() - Math.max(this.ctx.getWebSocketAutoResponseTimestamp(w)?.getTime() || 0, w.deserializeAttachment()?.t || 0) < 9e4); }
  async fetch(req) {
    const p = new URL(req.url).pathname;
    if (p === '/brancher') { const { 0: elle, 1: moi } = new WebSocketPair(); for (const w of this.ctx.getWebSockets('vm')) try { w.close(4000, 'remplacee'); } catch {} this.ctx.acceptWebSocket(moi, ['vm']); moi.serializeAttachment({ t: Date.now() }); return new Response(null, { status: 101, webSocket: elle }); }
    const w = this.vivante(), e = w?.deserializeAttachment() || {}; if (p === '/etat') return J(w ? { branche: true, modele: e.modele, reste: e.reste, remise: e.remise } : { branche: false });
    if (!w) return J({ error: 'compte_absent' }); const c = await req.json(), id = crypto.randomUUID();
    const { readable, writable } = new TransformStream(), W = writable.getWriter(), enc = new TextEncoder(), ecrit = o => { W.write(enc.encode(JSON.stringify(o) + '\n')).catch(() => {}); };
    const fin = o => { if (!this.attente.delete(id)) return; clearTimeout(h); ecrit(o); W.close().catch(() => {}); }, h = setTimeout(() => fin({ error: 'compte_delai' }), 55e3); this.attente.set(id, { suite: (m, c) => ecrit(c ? { c: 1 } : { m }), fin });
    W.closed.catch(() => { if (!this.attente.delete(id)) return; clearTimeout(h); try { w.send(JSON.stringify({ stop: id })); } catch {} }); /* l'app a raccroché : la machine s'arrête aussi */
    try { w.send(JSON.stringify({ id, ...c })); } catch { fin({ error: 'compte_absent' }); } return new Response(readable, { headers: { 'Content-Type': 'application/x-ndjson; charset=utf-8', 'Cache-Control': 'no-store, no-transform' } });
  }
  webSocketMessage(w, m) {
    if (typeof m !== 'string' || m.length > 40000) return; let o; try { o = JSON.parse(m); } catch { return; } const a = w.deserializeAttachment() || {};
    if (o.etat) return w.serializeAttachment({ ...a, t: Date.now(), modele: txt(o.modele, 60), reste: typeof o.reste === 'number' ? Math.min(1, Math.max(0, o.reste)) : a.reste ?? null, remise: txt(o.remise, 40) || a.remise || null });
    const x = this.attente.get(o.id); if (!x) return; if (typeof o.suite === 'string') return x.suite(txt(o.suite, 4000), !!o.cherche); x.fin(o.erreur ? { error: ERR[o.erreur] || 'compte_erreur' } : { fin: 1, texte: txt(o.texte, 8000), recherche: !!o.recherche, modele: txt(o.modele, 60) });
  }
  webSocketClose(w) { try { w.close(); } catch {} if (!this.vivante()) for (const x of [...this.attente.values()]) x.fin({ error: 'compte_absent' }); }
  webSocketError(w) { this.webSocketClose(w); }
}
