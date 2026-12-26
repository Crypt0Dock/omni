/* L'ASSISTANT SUR LA TV. La phrase dite à la télécommande arrive ici, la réponse repart au fil de l'eau, puis sa voix en MP3.
     TV ─ POST /api/tv/virgile { q, avant } ─► Pont ─► la machine de l'assistant        TV ─ POST /api/tv/voix { t } ─► la même machine ─► MP3
   Coupé tant que le propriétaire ne l'a pas permis dans l'app (Réglages › Assistant) ; le droit est attaché à cette TV, une autre n'en hérite pas.
   La TV ne fait que poser une question : ni outil, ni agenda, ni mail, ni note, ni souvenir ne partent d'ici. Son agenda, elle le lit elle-même (GET /api/tv) sans passer par l'IA.
   Rien n'est gardé : ni question, ni réponse. */
import { pontDemande, pontVoix } from './pont.js';
const J = (o, status = 200) => new Response(JSON.stringify(o), { status, headers: { 'Content-Type': 'application/json' } }), txt = (s, n) => String(s ?? '').slice(0, n);
const passages = {}, limite = (k, n) => { const t = Date.now(), L = (passages[k] || []).filter(x => t - x < 6e4); if (L.length >= n) return false; L.push(t); passages[k] = L; return true; };
const CODES = { bad_body: 400, compte_quota: 429, compte_delai: 504, compte_remplacee: 409, voix_remplacee: 409 };

/* Depuis l'app (propriétaire déjà identifié) */
export const virgileDroit = a => ({ relie: Boolean(a?.h), virgile: Boolean(a?.h && a.v === true) });
export async function virgilePermis(env, b, HttpError) {
  const a = await env.OMNI.get('tv:acces', { type: 'json' }), oui = b?.oui === true; if (!a?.h) throw new HttpError(409, 'tv_absente');
  await env.OMNI.put('tv:acces', JSON.stringify({ h: a.h, at: a.at, ...(oui ? { v: true } : {}) })); return J({ ok: true, virgile: oui });
}

/* Depuis la TV : son jeton vient d'être vérifié ; « prefs » = les réglages du propriétaire, dont la fiche « jv » de l'assistant */
export async function virgileTv(p, env, prefs, body, HttpError) {
  if ((await env.OMNI.get('tv:acces', { type: 'json' }))?.v !== true) throw new HttpError(403, 'virgile_interdit');
  const jv = prefs.find(x => x.id === 'jv') || {}, ville = prefs.find(x => x.id === 'main')?.city?.name, b = await body(); if (!b || typeof b !== 'object') throw new HttpError(400, 'bad_body');
  if (p === '/api/tv/voix') {
    if (!limite('voix', 60)) throw new HttpError(429, 'ia_trop'); const t = txt(b.t, 400).trim(); if (!t) throw new HttpError(400, 'bad_body');
    const r = await pontVoix(env, { t, v: b.v, d: jv.debit }); if (r instanceof Response) return r; throw new HttpError(CODES[r.error] || 503, r.error || 'voix_absente');
  }
  if (jv.iaCo !== 'oui') throw new HttpError(403, 'virgile_accord'); // répondre par le compte Gemini : l'accord se donne dans l'app, une fois
  if (!limite('compte', 10)) throw new HttpError(429, 'ia_trop');
  const n = new Date(), F = o => new Intl.DateTimeFormat('fr-FR', { timeZone: 'Europe/Paris', ...o }).format(n);
  const r = await pontDemande(env, { q: b.q, avant: b.avant, nom: jv.nom, civ: jv.civ ?? 'Monsieur', longueur: jv.longueur, lieu: ville ? 'ville habituelle : ' + txt(ville, 60) : '', quand: `${F({ weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' })}, ${F({ hour: '2-digit', minute: '2-digit' })}` });
  if (r instanceof Response) return r; throw new HttpError(CODES[r.error] || 503, r.error || 'compte_absent');
}
