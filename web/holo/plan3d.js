/* LA CONSTRUCTION : un objet que personne n'a modélisé est décrit par Gemini, une pièce par ligne, et monté ici sous les yeux.
     app ─ POST /api/ia/objet ─► serveur (worker/src/objet.js) ─► la machine (agent vm/fichiers/objet.md) ─► des lignes JSON ─► verifie() ─► batit() ─► une pièce
   Le plan ne contient que des nombres et des mots : aucun code, aucun HTML n'en sort. Une ligne fausse est ignorée, jamais fatale.
   Les objets courants ont leur plan tout prêt dans plans.json, écrit dans le même langage : pas d'attente, pas de quota.

   LE LANGAGE (la version donnée au modèle est dans worker/src/objet.js, recopiée dans vm/fichiers/objet.md)
     Première ligne : { titre, unite: 'mm'|'cm'|'m', taille: [largeur, hauteur, profondeur], pose?: [rx, ry, rz], axe?: 'x'|'y'|'z' (le sens du démontage) }
     Puis une ligne par pièce : { f: forme, nom, mat, couleur?, pos?, rot?, axe?, sort?, dedans?, role?, etage?, ens?, ligne?, cercle?, miroir?, … }
       tour        profil [[rayon, hauteur, arrondi?]…], lisse?, epais?, coupe?, cotes?
       cyl         r, h, r2? (cône), trou?, bord?, cotes?, coupe?          boite   t [l, h, p], r?
       sphere      r, ou t [demi-axes], garde? [bas, haut] de 0 à 1        tore    r, e, arc? (axe z)
       tube        chemin [[x, y, z]…], r (ou une liste), lisse?, coude?, ferme?, section? [l, h]
       ressort     r, h, e, tours, r2?                                      engrenage  r, dents, prof?, h, trou?, bras?
       plaque      contour, trous?, h, bord?, lisse?                        peau    sections [[p, l, h, y | [x, y], n, haut, tourne]…], bouts?
       texte       texte, h, e?, courbe?
     Un contour : [[x, y, arrondi?]…], { rond: [x, y, r] }, { rect: [x, y, l, h, arrondi] } ou { poly: [x, y, r, n, angle] }.
     « axe » dit où pointe la hauteur (ou l'épaisseur) ; les autres nombres sont alors directement ceux du monde : axe z → [x, y], axe y → [x, z], axe x → [z, y].

   OrynPlan3D = { verifie(ligne) → pièce propre ou null, entete(ligne) → en-tête ou null, batit(pièce, ctx?) → pièce du format commun ou null, lis(texte) → lignes,
                  maillage(lignes) → tout l'objet, trouve(sujet, { interieur }) → plan tout prêt ou null, construit(app, sujet, { interieur, debut, piece, fini, signal, compte, neuf, soigne }), chauffe(app) }
   Une pièce rendue porte en plus du format commun : jumelle (l'autre côté d'une pièce en miroir : un seul nom à montrer pour les deux), sort [x, y, z] (de combien elle s'écarte dans l'éclaté), dedans (cachée quand l'objet est fermé), role (à quoi elle sert). */
window.OrynPlan3D = (() => {
  'use strict';
  const PIECES = 240, TRIANGLES = 150000, UNPIECE = 9000, COPIES = 160, PI = Math.PI, RAD = PI / 180, { min, max, abs, cos, sin, hypot, sqrt, round, sign } = Math;
  const borne = (v, a, b) => max(a, min(b, v));

  /* ================= CONTRÔLER : rien n'entre sans être un nombre fini et raisonnable, ou un mot d'une liste ================= */
  const MATIERES = { /* couleur, métal, rugosité, puis le reste */
    acier: ['#c3c7cd', 1, .3], inox: ['#cdd0d4', 1, .24], chrome: ['#e6e9ee', 1, .07], alu: ['#d3d6da', 1, .38], titane: ['#9b9a98', 1, .4], laiton: ['#d9b25c', 1, .24], or: ['#f2c25b', 1, .18], cuivre: ['#d88a62', 1, .26], bronze: ['#a9793f', 1, .36], argent: ['#edeef0', 1, .16], fonte: ['#46494d', .85, .62], 'acier noir': ['#2b2e33', 1, .36],
    plastique: ['#2a2d33', 0, .36], 'plastique mat': ['#2a2d33', 0, .68], caoutchouc: ['#191a1c', 0, .86], verre: ['#eaf4f8', 0, .03, { alpha: .2, verre: true }], cristal: ['#f4fbff', 0, .02, { alpha: .34, verre: true }], liquide: ['#7a3b12', 0, .05, { alpha: .72, verre: true }], bois: ['#a5713f', 0, .52], cuir: ['#4a2d1c', 0, .62], tissu: ['#6b7078', 0, .94], papier: ['#f1eee6', 0, .9], carton: ['#b98d5c', 0, .9],
    peinture: ['#c8202b', 0, .2], 'peinture metal': ['#7f8894', .55, .26], ceramique: ['#f3f1ec', 0, .14], pierre: ['#8f8b84', 0, .82], carbone: ['#22242a', .35, .3], ecran: ['#07090d', .1, .1], lumiere: ['#fff2d6', 0, .5, { lueur: 1 }], mousse: ['#3a3d42', 0, .96], aimant: ['#5b6068', .9, .34] };
  const COULEURS = { noir: '#17181b', blanc: '#f2f2ef', gris: '#8b9097', 'gris clair': '#c4c8cd', 'gris fonce': '#474b51', rouge: '#c8202b', orange: '#ec7a1c', jaune: '#f2c21d', vert: '#2f8f4e', bleu: '#1f55c4', 'bleu marine': '#16284f', 'bleu clair': '#6fb2e8', violet: '#6a3fb5', rose: '#e88aa8', marron: '#6a4326', beige: '#d8c6a2', or: '#f2c25b', argent: '#edeef0', cuivre: '#d88a62', turquoise: '#2bb8ad' };
  const FORMES = { tour: 'tour', revolution: 'tour', cyl: 'cyl', cylindre: 'cyl', cone: 'cyl', disque: 'cyl', boite: 'boite', pave: 'boite', cube: 'boite', sphere: 'sphere', ellipsoide: 'sphere', boule: 'sphere', tore: 'tore', anneau: 'tore', tube: 'tube', tuyau: 'tube', fil: 'tube', ressort: 'ressort', plaque: 'plaque', extrusion: 'plaque', peau: 'peau', coque: 'peau', loft: 'peau', engrenage: 'engrenage', pignon: 'engrenage', texte: 'texte' };
  const plat = s => String(s ?? '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[’']/g, ' ').replace(/\s+/g, ' ').trim();
  const nb = v => { const x = typeof v === 'number' ? v : typeof v === 'string' && /^\s*-?\d*\.?\d+(e-?\d+)?\s*$/i.test(v) ? +v : NaN; return Number.isFinite(x) && abs(x) <= 1e5 ? x : NaN; };
  class Faux extends Error {}
  const faux = () => { throw new Faux(); };
  const taille = (v, d) => { if (v == null && d !== undefined) return d; const x = nb(v); return x > 1e-5 ? x : faux(); }, libre = (v, a, b, d) => { const x = nb(v); return Number.isNaN(x) ? d : borne(x, a, b); };
  const trois = (v, d) => { if (v == null) return d; if (!Array.isArray(v) || v.length !== 3) return faux(); return v.map(x => { const y = nb(x); return Number.isNaN(y) ? faux() : y; }); };
  const points = (v, dim, a, z) => { if (!Array.isArray(v) || v.length < a || v.length > z) return faux(); return v.map(p => { if (!Array.isArray(p) || p.length < dim || p.length > dim + 1) return faux(); return p.map(x => { const y = nb(x); return Number.isNaN(y) ? faux() : y; }); }); };
  /* un texte montré à la personne : des lettres et une ponctuation simple, rien d'autre. Un nom de fichier (« Object_12 ») n'est pas un nom */
  const mot = (v, n) => { const s = String(v ?? '').replace(/[^\p{L}\p{N} .,'’()°×/+%:-]/gu, ' ').replace(/\s+/g, ' ').trim().slice(0, n).trim(); return s && !/^(?:object|mesh|node|piece|pièce|part|cube|cylinder)[\s_.-]*\d*$/i.test(s) ? s : null; };
  const oui = v => v === true || v === 1 || v === 'oui' || v === 'true';
  const rgb = h => [1, 3, 5].map(i => { const c = parseInt(h.slice(i, i + 2), 16) / 255; return c <= .04045 ? c / 12.92 : ((c + .055) / 1.055) ** 2.4; });
  const teinte = v => { const s = plat(v); if (/^#[0-9a-f]{6}$/.test(s)) return s; if (/^#[0-9a-f]{3}$/.test(s)) return '#' + [...s.slice(1)].map(c => c + c).join(''); return Object.hasOwn(COULEURS, s) ? COULEURS[s] : null; };
  const AXES = ['x', 'y', 'z'], axe = (v, d) => AXES.includes(plat(v)) ? plat(v) : d;
  /* un seul trou écrit sans sa liste se comprend quand même : l'ignorer faisait perdre toute la plaque */
  const trous = t => { if (t == null) return []; const T = !Array.isArray(t) || typeof t[0]?.[0] === 'number' ? [t] : t; return T.length <= 60 ? T.map(contour) : faux(); };
  function contour(c) { if (Array.isArray(c)) return points(c, 2, 3, 160); if (!c || typeof c !== 'object') return faux(); const [k] = Object.keys(c), v = Array.isArray(c[k]) ? c[k].map(nb) : []; if (v.some(Number.isNaN)) return faux();
    if (k === 'rond' && v.length === 3 && v[2] > 0) return { rond: v }; if (k === 'rect' && (v.length === 4 || v.length === 5) && v[2] > 0 && v[3] > 0) return { rect: [...v.slice(0, 4), max(0, v[4] || 0)] }; if (k === 'poly' && v.length >= 4 && v[2] > 0) return { poly: [v[0], v[1], v[2], borne(round(v[3]), 3, 24), v[4] || 0] }; return faux(); }

  const LIT = {
    tour: o => ({ profil: points(o.profil, 2, 2, 120).map(p => [max(0, p[0]), ...p.slice(1)]), lisse: oui(o.lisse), epais: o.epais == null ? 0 : taille(o.epais) }),
    cyl: o => ({ r: o.r == null && o.r2 != null ? 0 : taille(o.r), r2: o.r2 == null ? null : libre(o.r2, 0, 1e5, 0), h: taille(o.h), trou: o.trou == null ? 0 : libre(o.trou, 0, 1e5, 0), bord: libre(o.bord, 0, 1e5, null) }),
    boite: o => ({ t: trois(o.t).map(x => x > 1e-5 ? x : faux()), r: libre(o.r, 0, 1e5, null) }),
    sphere: o => ({ t: o.t ? trois(o.t).map(x => x > 1e-5 ? x : faux()) : [0, 0, 0].fill(taille(o.r)), garde: Array.isArray(o.garde) && o.garde.length === 2 ? [libre(o.garde[0], 0, 1, 0), libre(o.garde[1], 0, 1, 1)] : null }),
    tore: o => ({ r: taille(o.r), e: taille(o.e), arc: libre(o.arc, 1, 360, 360) }),
    tube: o => ({ chemin: points(o.chemin, 3, 2, 160), r: o.section ? 0 : Array.isArray(o.r) ? o.r.length && o.r.length < 161 ? o.r.map(x => taille(x)) : faux() : taille(o.r), section: o.section ? [taille(o.section[0]), taille(o.section[1])] : null, lisse: o.lisse == null ? true : oui(o.lisse), coude: libre(o.coude, 0, 1e5, 0), ferme: oui(o.ferme), rond: plat(o.bouts) === 'rond' }),
    ressort: o => ({ r: taille(o.r), r2: o.r2 == null ? null : taille(o.r2), h: taille(o.h), e: taille(o.e), tours: libre(o.tours, .25, 60, 8) }),
    plaque: o => ({ contour: contour(o.contour), trous: trous(o.trous), h: taille(o.h), bord: libre(o.bord, 0, 1e5, null), lisse: oui(o.lisse) }),
    engrenage: o => ({ r: taille(o.r), dents: borne(round(taille(o.dents)), 4, 120), prof: libre(o.prof, 0, o.r * .8, null), h: taille(o.h), trou: libre(o.trou, 0, o.r * .8, 0), bras: round(libre(o.bras, 0, 12, 0)), bord: libre(o.bord, 0, 1e5, null) }),
    peau: o => { if (!Array.isArray(o.sections) || o.sections.length < 2 || o.sections.length > 60) return faux(); const S = o.sections.map(s => { if (!Array.isArray(s) || s.length < 3 || s.length > 7) return faux(); const [de, ha] = Array.isArray(s[3]) ? s[3].map(nb) : [0, nb(s[3])], v = s.map(nb); if (v.slice(0, 3).some(Number.isNaN)) return faux(); return [v[0], max(0, v[1]), max(0, v[2]), ha || 0, borne(v[4] || 2, .8, 14), v[5] >= 0 ? borne(v[5], 0, 3) : 1, v[6] || 0, de || 0]; }).sort((a, b) => a[0] - b[0]);
      if (S.at(-1)[0] - S[0][0] < 1e-5) return faux(); const B = Array.isArray(o.bouts) ? o.bouts : [o.bouts, o.bouts]; return { sections: S, bouts: [0, 1].map(i => plat(B[i]) === 'rond' ? 'rond' : libre(B[i], 0, 1e5, 0)), lisse: o.lisse == null ? true : oui(o.lisse) }; },
    texte: o => { const t = plat(o.texte).toUpperCase().replace(/[^A-Z0-9 .:/+-]/g, '').trim().slice(0, 18); return t ? { texte: t, h: taille(o.h), e: taille(o.e, null), courbe: o.courbe == null ? 0 : libre(o.courbe, -1e5, 1e5, 0) } : faux(); },
  };
  const brut = l => { if (typeof l === 'string') { if (l.length > 9000) return null; try { l = JSON.parse(l); } catch { return null; } } return l && typeof l === 'object' && !Array.isArray(l) ? l : null; };
  const PROPRES = new WeakSet(); /* les pièces sorties d'ici : les seules que l'on monte sans les relire */
  function verifie(ligne) {
    const o = brut(ligne), f = o && FORMES[plat(o.f ?? o.forme)]; if (!f || !Object.hasOwn(FORMES, plat(o.f ?? o.forme))) return null;
    try {
      const m = plat(o.mat), mat = Object.hasOwn(MATIERES, m) ? m : 'plastique', p = { f, nom: mot(o.nom, 42), mat, couleur: teinte(o.couleur), alpha: o.alpha == null ? null : libre(o.alpha, .05, 1, null), lueur: libre(o.lueur, 0, 1, null), pos: trois(o.pos, [0, 0, 0]), rot: trois(o.rot, [0, 0, 0]), axe: axe(o.axe, f === 'plaque' || f === 'peau' || f === 'tore' ? 'z' : 'y'), sort: trois(o.sort, null), etage: o.etage == null || Number.isNaN(nb(o.etage)) ? null : borne(round(nb(o.etage)), -40, 40), ens: mot(o.ens, 28), dedans: oui(o.dedans), role: mot(o.role, 110), facettes: oui(o.facettes),
        coupe: libre(o.coupe, 0, 330, 0), cotes: o.cotes == null ? 0 : borne(round(nb(o.cotes)) || 0, 3, 64), ...LIT[f](o) };
      if (o.ligne != null) { /* une file [n, dx, dy, dz], ou deux files qui se croisent : une grille */ const G = Array.isArray(o.ligne) && Array.isArray(o.ligne[0]) ? o.ligne.slice(0, 2) : [o.ligne]; p.lignes = []; for (const g of G) { const v = Array.isArray(g) && g.length === 4 ? g.map(nb) : []; if (v.length !== 4 || v.some(Number.isNaN)) return null; p.lignes.push([borne(round(v[0]), 1, COPIES), ...v.slice(1)]); } }
      if (o.cercle != null) { const c = typeof o.cercle === 'object' ? o.cercle : { n: o.cercle }, n = nb(c.n); if (!(n >= 1)) return null; p.cercle = { n: borne(round(n), 1, COPIES), axe: axe(c.axe, 'y'), centre: trois(c.centre, [0, 0, 0]), angle: libre(c.angle, -360, 360, 360) }; }
      if (o.miroir != null) { const v = [...new Set([...plat(o.miroir)].filter(x => AXES.includes(x)))]; if (v.length) p.miroir = v; }
      return (p.lignes || []).reduce((n, l) => n * l[0], 1) * (p.cercle?.n || 1) * 2 ** (p.miroir?.length || 0) > COPIES ? null : (PROPRES.add(p), p);
    } catch (e) { if (e instanceof Faux || e instanceof TypeError) return null; throw e; }
  }
  const METRES = { mm: .001, cm: .01, m: 1 };
  function entete(ligne) { const o = brut(ligne); if (!o || o.f || o.forme || !('titre' in o || 'taille' in o)) return null; let t = null, pose = [0, 0, 0]; try { t = trois(o.taille, null); pose = trois(o.pose, pose); } catch { /* sans taille, l'objet se cadre tout seul */ }
    return { titre: mot(o.titre, 48) || 'Objet', unite: Object.hasOwn(METRES, plat(o.unite)) ? plat(o.unite) : 'cm', taille: t && t.every(x => x > 0) ? t : null, pose, axe: axe(o.axe, 'z') }; }

  /* Les objets d'un texte qui arrive par morceaux : on prend chaque accolade refermée, que le modèle ait mis une pièce par ligne ou non. Rend [lignes complètes, ce qui reste] */
  function decoupe(t) { const L = []; let d = 0, a = -1, q = false, fin = 0; for (let i = 0; i < t.length; i++) { const c = t[i]; if (q) { if (c === '\\') i++; else if (c === '"') q = false; continue; } if (c === '"') q = d > 0; else if (c === '{') { if (!d++) a = i; } else if (c === '}' && d && !--d) { L.push(t.slice(a, i + 1)); fin = i + 1; } } return [L, t.slice(d ? a : fin)]; }

  /* ================= LA GÉOMÉTRIE : des points et des triangles, avant les normales ================= */
  const maille = () => ({ p: [], i: [] }), sommet = (g, v) => g.p.push(v[0], v[1], v[2]) / 3 - 1, carre = (g, a, b, c, d) => g.i.push(a, b, c, a, c, d);
  const place = { x: (a, b, c) => [c, b, a], y: (a, b, c) => [a, c, b], z: (a, b, c) => [a, b, c] };
  /* deux anneaux de n sommets, reliés */
  const bande = (g, A, B, ferme = true) => { for (let k = 0, n = A.length; k < (ferme ? n : n - 1); k++) { const l = (k + 1) % n; carre(g, A[k], A[l], B[l], B[k]); } };
  /* les coins d'une ligne brisée, arrondis : chaque point peut porter son rayon, sinon « r » */
  function arrondis(P, ferme, r = 0, dim = 2) {
    const O = []; P.forEach((p, i) => { const R = p[dim] ?? r, a = P[(i + P.length - 1) % P.length], b = P[(i + 1) % P.length], q = p.slice(0, dim); if (!(R > 0) || !ferme && (i === 0 || i === P.length - 1)) return O.push(q);
      const u = [], v = []; let lu = 0, lv = 0, s = 0; for (let k = 0; k < dim; k++) { u.push(a[k] - p[k]); v.push(b[k] - p[k]); lu += u[k] ** 2; lv += v[k] ** 2; } lu = sqrt(lu); lv = sqrt(lv); if (lu < 1e-9 || lv < 1e-9) return O.push(q); for (let k = 0; k < dim; k++) s += u[k] * v[k] / lu / lv;
      const an = Math.acos(borne(s, -1, 1)); if (an > PI - .05 || an < .02) return O.push(q); const t = min(R / Math.tan(an / 2), lu * .499, lv * .499), n = max(2, Math.ceil((PI - an) / .42));
      /* arc de cercle entre les deux points de contact, tracé dans la base (bissectrice, tangente) */
      const A = q.map((x, k) => x + u[k] / lu * t), B = q.map((x, k) => x + v[k] / lv * t), rr = t * Math.tan(an / 2), bis = q.map((x, k) => (A[k] + B[k]) / 2 - x), lb = hypot(...bis) || 1, C = q.map((x, k) => x + bis[k] / lb * hypot(t, rr)), tour = PI - an, ca = A.map((x, k) => x - C[k]), cb = B.map((x, k) => x - C[k]);
      for (let k = 0; k <= n; k++) { const w = k / n, x = sin((1 - w) * tour) / sin(tour), y = sin(w * tour) / sin(tour); O.push(C.map((c, j) => c + ca[j] * x + cb[j] * y)); } }); return O;
  }
  /* une courbe douce qui passe par tous les points (tangentes selon les distances : pas de boucle quand deux points sont proches) */
  function spline(P, ferme, k, dim = 2) {
    const n = P.length; if (n < 3) return P.map(p => p.slice(0, dim)); const D = P.map((p, i) => { const q = P[(i + 1) % n]; let s = 0; for (let j = 0; j < dim; j++) s += (q[j] - p[j]) ** 2; return sqrt(s) || 1e-9; });
    const T = P.map((p, i) => { const a = P[(i + n - 1) % n], b = P[(i + 1) % n], da = D[(i + n - 1) % n], db = D[i]; return Array.from({ length: dim }, (_, j) => !ferme && i === 0 ? (b[j] - p[j]) / db : !ferme && i === n - 1 ? (p[j] - a[j]) / da : ((b[j] - p[j]) / db * da + (p[j] - a[j]) / da * db) / (da + db)); });
    const O = []; for (let i = 0; i < (ferme ? n : n - 1); i++) { const q = P[(i + 1) % n], m = T[(i + 1) % n], d = D[i]; for (let s = 0; s < k; s++) { const t = s / k, t2 = t * t, t3 = t2 * t; O.push(Array.from({ length: dim }, (_, j) => (2 * t3 - 3 * t2 + 1) * P[i][j] + (t3 - 2 * t2 + t) * d * T[i][j] + (3 * t2 - 2 * t3) * q[j] + (t3 - t2) * d * m[j])); } } if (!ferme) O.push(P[n - 1].slice(0, dim)); return O;
  }
  /* un profil doux garde vifs les points écrits [x, y, 0] */
  function doux(P, ferme, k) { const V = P.map((p, i) => p[2] === 0 ? i : -1).filter(i => i >= 0); if (!V.length) return spline(P, ferme, k); if (ferme) { P = [...P.slice(V[0]), ...P.slice(0, V[0]), P[V[0]]]; } const O = []; let L = []; P.forEach((p, i) => { L.push(p); if (p[2] === 0 && i || i === P.length - 1) { const S = spline(L, false, k); O.push(...(O.length ? S.slice(1) : S)); L = [p]; } }); if (ferme) O.pop(); return O; }
  const uniques = (P, ferme) => { const O = P.filter((p, i) => !i || hypot(p[0] - P[i - 1][0], p[1] - P[i - 1][1]) > 1e-7); if (ferme && O.length > 1 && hypot(O[0][0] - O.at(-1)[0], O[0][1] - O.at(-1)[1]) < 1e-7) O.pop(); return O; };
  const aire = P => P.reduce((s, p, i) => { const q = P[(i + 1) % P.length]; return s + p[0] * q[1] - q[0] * p[1]; }, 0) / 2;

  /* Découper une face plane en triangles : on ôte les « oreilles » une à une ; un trou est d'abord relié au bord par une coupure. P : contour dans le sens direct, H : trous dans l'autre sens. Rend des triplets d'indices dans [P, ...H] */
  function triangule(P, H = []) {
    const T = [P, ...H].flat(), cr = (a, b, c) => (T[b][0] - T[a][0]) * (T[c][1] - T[a][1]) - (T[b][1] - T[a][1]) * (T[c][0] - T[a][0]); let S = P.map((_, i) => i), base = P.length;
    const coupe = (a, b, c, d) => { const x = cr(a, b, c), y = cr(a, b, d), z = cr(c, d, a), w = cr(c, d, b); return x * y < 0 && z * w < 0; };
    const trous = H.map(h => { const L = h.map((_, i) => base + i); base += h.length; return L; }).sort((a, b) => max(...b.map(i => T[i][0])) - max(...a.map(i => T[i][0])));
    trous.forEach((L, n) => { const m = L.reduce((a, i, k) => T[i][0] > T[L[a]][0] ? k : a, 0), M = L[m], B = [S, ...trous.slice(n)];
      const C = S.map((v, k) => [k, hypot(T[v][0] - T[M][0], T[v][1] - T[M][1]) + (T[v][0] < T[M][0] ? 1e3 : 0)]).sort((a, b) => a[1] - b[1]); let k = C[0][0];
      for (const [c] of C) { const v = S[c], av = S[(c + S.length - 1) % S.length], ap = S[(c + 1) % S.length], dans = cr(av, v, ap) >= 0 ? cr(v, ap, M) > 0 && cr(av, v, M) > 0 : cr(v, ap, M) > 0 || cr(av, v, M) > 0; if (dans && !B.some(R => R.some((x, i) => coupe(v, M, x, R[(i + 1) % R.length])))) { k = c; break; } }
      S = [...S.slice(0, k + 1), ...L.slice(m), ...L.slice(0, m + 1), ...S.slice(k)]; });
    const O = [], meme = (a, b) => abs(T[a][0] - T[b][0]) + abs(T[a][1] - T[b][1]) < 1e-9; let tours = 0;
    while (S.length > 3 && tours <= S.length) { const n = S.length; let ok = false;
      for (let k = 0; k < n; k++) { const i = (k + tours) % n, a = S[(i + n - 1) % n], b = S[i], c = S[(i + 1) % n], z = cr(a, b, c); if (z < 1e-14) { if (abs(z) < 1e-14 && (meme(a, b) || meme(b, c))) { S.splice(i, 1); ok = true; break; } continue; }
        if (S.some(v => v !== a && v !== b && v !== c && !meme(v, a) && !meme(v, b) && !meme(v, c) && cr(a, b, v) >= 0 && cr(b, c, v) >= 0 && cr(c, a, v) >= 0)) continue; O.push(a, b, c); S.splice(i, 1); tours = i; ok = true; break; }
      if (!ok) { O.push(S.at(-1), S[0], S[1]); S.splice(0, 1); } /* contour qui se croise : on finit quand même */ if (tours >= S.length) tours = 0; }
    if (S.length === 3) O.push(...S); return O;
  }

  /* Un profil [rayon, hauteur] tourné autour de l'axe. boucle : le profil se referme sur lui-même (un anneau) ; coupe : l'angle retiré, pour voir dedans */
  function tourne(P, n, ax, { boucle = false, coupe = 0, a0 = 0 } = {}) {
    P = uniques(P, boucle); const g = maille(), pl = place[ax], A = (360 - coupe) * RAD, plein = !coupe, m = plein ? n : max(3, round(n * (1 - coupe / 360))) + 1;
    /* la coupe s'ouvre vers l'avant et la droite, face à celui qui regarde */
    const R = P.map(([r, y]) => r < 1e-7 ? new Array(m).fill(sommet(g, pl(0, 0, y))) : Array.from({ length: m }, (_, k) => { const t = a0 + (plein ? 0 : (45 + coupe / 2) * RAD) + k / (plein ? n : m - 1) * A; return sommet(g, pl(r * cos(t), r * sin(t), y)); }));
    for (let k = 0; k < (boucle ? P.length : P.length - 1); k++) bande(g, R[k], R[(k + 1) % P.length], plein);
    if (!plein) { const C = aire(P) < 0 ? P.map((_, i) => P.length - 1 - i) : P.map((_, i) => i), T = triangule(C.map(i => P[i])); for (const [k, s] of [[0, 1], [m - 1, -1]]) for (let i = 0; i < T.length; i += 3) { const t = [0, 1, 2].map(j => R[C[T[i + j]]][k]); g.i.push(...(s * (aire(P) < 0 ? 1 : 1) > 0 ? t : t.reverse())); } }
    return g;
  }
  /* un profil qui part vers l'extérieur et en revient décrit un anneau (une lunette de montre) : le milieu reste vide, même si le modèle a oublié de refermer */
  const creux = P => { const [a, b] = P, y = P.at(-2), z = P.at(-1), m = max(...P.map(p => p[0])) * .15; return P.length > 3 && a[0] > m && z[0] > m && (abs(a[1] - z[1]) < abs(a[0] - z[0]) * .2 || b[0] > a[0] * 1.01 && y[0] > z[0] * 1.01 && abs(b[1] - a[1]) <= (b[0] - a[0]) * .5 && abs(y[1] - z[1]) <= y[0] - z[0]); };
  const ferme = P => { const O = [...P]; if (O[0][0] > 1e-7) O.unshift([0, O[0][1]]); if (O.at(-1)[0] > 1e-7) O.push([0, O.at(-1)[1]]); return O; };

  /* Un anneau de points promené le long d'un chemin sans se tordre */
  function balaye(C, R, section, boucle, rond, plat) {
    const g = maille(), n = C.length, sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]], nor = v => { const l = hypot(...v) || 1; return [v[0] / l, v[1] / l, v[2] / l]; }, x = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]], dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
    const T = C.map((_, i) => nor(sub(boucle ? C[(i + 1) % n] : C[min(n - 1, i + 1)], boucle ? C[(i + n - 1) % n] : C[max(0, i - 1)]))); let N = nor(x(T[0], abs(T[0][1]) > .9 ? [0, 0, 1] : [0, 1, 0]));
    /* une sangle, un arceau : la largeur est en travers de la courbe, quel que soit le plan où elle tourne */
    if (plat) { const S = [0, 0, 0]; for (let i = 1; i < n; i++) x(T[i - 1], T[i]).forEach((v, k) => { S[k] += v; }); const v = sub(S, T[0].map(c => c * dot(S, T[0]))); if (hypot(...v) > .15) N = nor(v); } const base = [N];
    for (let i = 1; i < n; i++) { const v = sub(N, T[i].map(c => c * dot(N, T[i]))); N = hypot(...v) > 1e-6 ? nor(v) : N; base.push(N); }
    let vr = 0; if (boucle) { const v = sub(N, T[0].map(c => c * dot(N, T[0]))), e = nor(v); vr = Math.atan2(dot(x(e, base[0]), T[0]), dot(e, base[0])); }
    const anneau = (c, t, nn, s, w = 0) => { const b = x(t, nn), cw = cos(w), sw = sin(w); return section.map(([a, d]) => { const p = (a * cw - d * sw) * s, q = (a * sw + d * cw) * s; return sommet(g, [c[0] + nn[0] * p + b[0] * q, c[1] + nn[1] * p + b[1] * q, c[2] + nn[2] * p + b[2] * q]); }); };
    const A = C.map((c, i) => anneau(c, T[i], base[i], R[i], boucle ? vr * i / n : 0)); for (let i = 0; i < (boucle ? n : n - 1); i++) bande(g, A[i], A[(i + 1) % n]);
    if (!boucle) for (const [i, s] of [[0, -1], [n - 1, 1]]) { let D = A[i]; if (rond) for (let k = 1; k < 4; k++) { const a = k * PI / 8, E = anneau(C[i].map((c, j) => c + T[i][j] * s * R[i] * sin(a)), T[i], base[i], R[i] * cos(a)); s > 0 ? bande(g, D, E) : bande(g, E, D); D = E; }
      const m = sommet(g, rond ? C[i].map((c, j) => c + T[i][j] * s * R[i]) : C[i]); D.forEach((v, k) => { const w = D[(k + 1) % D.length]; s > 0 ? g.i.push(v, w, m) : g.i.push(w, v, m); }); }
    return g;
  }
  const cercle = n => Array.from({ length: n }, (_, k) => [cos(k / n * 2 * PI), sin(k / n * 2 * PI)]);

  /* les bords d'une plaque, rentrés de « d » vers la matière */
  const rentre = (P, d) => P.map((p, i) => { const a = P[(i + P.length - 1) % P.length], b = P[(i + 1) % P.length], u = [p[0] - a[0], p[1] - a[1]], v = [b[0] - p[0], b[1] - p[1]], lu = hypot(...u) || 1, lv = hypot(...v) || 1, n = [-u[1] / lu - v[1] / lv, u[0] / lu + v[0] / lv], l2 = n[0] ** 2 + n[1] ** 2; if (l2 < .2) return p; const k = d * 2 / l2; return [p[0] + n[0] * k, p[1] + n[1] * k]; });
  /* la distance entre deux contours : un arrondi plus large que la moitié d'une paroi la retournerait et boucherait le trou */
  const ecart = (A, B) => { let m = 1e9; for (const [P, Q] of [[A, B], [B, A]]) for (const p of P) for (let i = 0; i < Q.length; i++) { const a = Q[i], b = Q[(i + 1) % Q.length], u = b[0] - a[0], v = b[1] - a[1], t = borne(((p[0] - a[0]) * u + (p[1] - a[1]) * v) / (u * u + v * v || 1), 0, 1); m = min(m, hypot(p[0] - a[0] - t * u, p[1] - a[1] - t * v)); } return m; };
  function plaque(P, H, h, bord, ax) {
    P = uniques(P, true); if (aire(P) < 0) P = [...P].reverse(); H = H.map(t => { t = uniques(t, true); return aire(t) > 0 ? [...t].reverse() : t; }).filter(t => t.length > 2); if (P.length < 3) return null;
    const g = maille(), pl = place[ax], C = [P, ...H]; let paroi = 1e9; if (bord > 0) for (let i = 1; i < C.length; i++) for (let j = 0; j < i; j++) paroi = min(paroi, ecart(C[i], C[j])); const b = min(bord, h * .49, paroi * .4), E = b > 0 ? [[b, 0], [b * .293, b * .293], [0, b], [0, h - b], [b * .293, h - b * .293], [b, h]] : [[0, 0], [0, h]];
    const N = E.map(([d, z]) => C.map(c => (d ? rentre(c, d) : c).map(p => sommet(g, pl(p[0], p[1], z - h / 2))))); for (let k = 0; k < N.length - 1; k++) C.forEach((_, j) => bande(g, N[k][j], N[k + 1][j]));
    const F = b > 0 ? C.map(c => rentre(c, b)) : C, T = triangule(F[0], F.slice(1)), dos = N[0].flat(), face = N.at(-1).flat(); for (let i = 0; i < T.length; i += 3) { g.i.push(face[T[i]], face[T[i + 1]], face[T[i + 2]], dos[T[i + 2]], dos[T[i + 1]], dos[T[i]]); } return g;
  }

  /* Les lettres : des traits simples sur une grille de 8 sur 12, coins arrondis (*), refermés (o). De quoi graver une marque ou un repère, pas composer une page */
  const LETTRES = { A: '004c80|1474', B: '000c7c*76*06|0686*80*00', C: '898c*0c*00*80*83', D: '000c8c*80*00', E: '8c0c0080|0666', F: '8c0c00|0666', G: '898c*0c*00*80*8656', H: '000c|808c|0686', I: '404c', J: '8c80*00*03', K: '000c|8c05|2780', L: '0c0080', M: '000c458c80', N: '000c808c', O: '00*0c*8c*80*o', P: '000c8c*85*05', Q: '00*0c*8c*80*o|5380', R: '000c8c*85*05|4580', S: '8a8c*0c*06*86*80*00*02', T: '0c8c|4c40', U: '0c00*80*8c', V: '0c408c', W: '0c2048608c', X: '008c|0c80', Y: '0c468c|4640', Z: '0c8c0080',
    0: '00*0c*8c*80*o', 1: '194c40', 2: '0a0c*8c*86*0080', 3: '0b0c*8c*86*26|5686*80*00*01', 4: '606c0383', 5: '8c0c0787*80*00*01', 6: '8b8c*0c*00*80*87*07', 7: '0c8c30', 8: '06*0c*8c*86*o|06*00*80*86*o', 9: '0100*80*8c*0c*05*85', '-': '1676', '.': '3040', ':': '3343|3949', '/': '008c', '+': '1676|4943' };
  function lettres({ texte, h, e, courbe }) {
    const g = maille(), u = h / 12, w = u * .85, ep = e ?? h * .08; let x = 0; const large = c => c === ' ' ? 5 : 'I1.:'.includes(c) ? 6 : 11, L = [...texte].reduce((s, c) => s + large(c), 0) - 3;
    const met = (a, b, z) => { a -= L * u / 2; b -= h / 2; if (!courbe) return sommet(g, [a, b, z]); const R = courbe, t = a / R; return sommet(g, [(R + z) * sin(t), b, (R + z) * cos(t) ]); };
    for (const c of texte) { const o = 'I1.:'.includes(c) ? -2 : 0; for (const s of LETTRES[c]?.split('|') || []) { const rond = s.endsWith('o'); let P = [...s.matchAll(/([0-9a-c])([0-9a-c])(\*?)/g)].map(m => [(parseInt(m[1], 16) + o + x) * u, parseInt(m[2], 16) * u, m[3] ? 3.2 * u : 0]); P = uniques(arrondis(P, rond), rond);
        /* un angle aigu (le haut du A, le N) se fait de deux traits qui se croisent : en un seul, il s'amincissait jusqu'à disparaître */
        const T = [[]]; P.forEach((p, i) => { const L = T.at(-1), a = P[i - 1], b = P[i + 1]; L.push(p); if (!rond && a && b && ((p[0] - a[0]) * (b[0] - p[0]) + (p[1] - a[1]) * (b[1] - p[1])) / hypot(p[0] - a[0], p[1] - a[1]) / hypot(b[0] - p[0], b[1] - p[1]) < -.2) T.push([p]); });
        for (const P of T) {
        /* un ruban : les deux bords du trait, dessus et côtés ; le dessous ne se voit jamais */
        const n = P.length, B = P.map((p, i) => { const a = rond || i ? P[(i + n - 1) % n] : null, b = rond || i < n - 1 ? P[(i + 1) % n] : null, d1 = a && [p[0] - a[0], p[1] - a[1]], d2 = b && [b[0] - p[0], b[1] - p[1]], n1 = d1 && [-d1[1] / hypot(...d1), d1[0] / hypot(...d1)], n2 = d2 && [-d2[1] / hypot(...d2), d2[0] / hypot(...d2)], m = [((n1 || n2)[0] + (n2 || n1)[0]) / 2, ((n1 || n2)[1] + (n2 || n1)[1]) / 2], k = w / max(.35, m[0] ** 2 + m[1] ** 2), bout = !a ? [-d2[0] / hypot(...d2) * w, -d2[1] / hypot(...d2) * w] : !b ? [d1[0] / hypot(...d1) * w, d1[1] / hypot(...d1) * w] : [0, 0];
          return [1, -1].map(s => [p[0] + m[0] * k * s + bout[0], p[1] + m[1] * k * s + bout[1]]); });
        const V = B.map(([a, b]) => [met(...a, 0), met(...a, ep), met(...b, ep), met(...b, 0)]); for (let i = 0; i < (rond ? n : n - 1); i++) { const a = V[i], b = V[(i + 1) % n]; carre(g, a[1], a[2], b[2], b[1]); carre(g, a[0], a[1], b[1], b[0]); carre(g, a[2], a[3], b[3], b[2]); }
        if (!rond) { const a = V[0], b = V[n - 1]; carre(g, a[0], a[3], a[2], a[1]); carre(g, b[0], b[1], b[2], b[3]); } } } x += large(c); } return g;
  }

  /* ---- chaque forme. q : finesse (1 = normale), R : la demi-taille de l'objet, pour ne pas donner mille facettes à un rivet ---- */
  const tranches = (r, c, a = 14) => { const n = round((14 + 82 * sqrt(borne(c.R ? r / c.R : .3, 0, 1))) * c.q / 2) * 2; return borne(n, a, 96); };
  const points2 = (c, k, r) => Array.isArray(c) ? c : c.rond ? cercle(borne(round(k * (r ? sqrt(borne(c.rond[2] / r, .04, 1)) : 1)), 10, 96)).map(([x, y]) => [c.rond[0] + x * c.rond[2], c.rond[1] + y * c.rond[2], 0]) : c.rect ? arrondis([[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([x, y]) => [c.rect[0] + x * c.rect[2] / 2, c.rect[1] + y * c.rect[3] / 2, min(c.rect[4], c.rect[2] / 2, c.rect[3] / 2)]), true) : Array.from({ length: c.poly[3] }, (_, i) => { const t = (i / c.poly[3] * 360 + 90 + c.poly[4]) * RAD; return [c.poly[0] + c.poly[2] * cos(t), c.poly[1] + c.poly[2] * sin(t)]; });
  const etendue = P => { let a = 1e9, b = -1e9, c = 1e9, d = -1e9; for (const p of P) { a = min(a, p[0]); b = max(b, p[0]); c = min(c, p[1]); d = max(d, p[1]); } return max(b - a, d - c); };
  const FAIT = {
    tour(o, c) { const k = max(3, round(7 * c.q)); let P = o.lisse ? doux(o.profil, false, k) : arrondis(o.profil, false); const boucle = o.profil.length > 3 && hypot(o.profil[0][0] - o.profil.at(-1)[0], o.profil[0][1] - o.profil.at(-1)[1]) < 1e-6 || !o.epais && creux(o.profil); P = P.map(p => [max(0, p[0]), p[1]]);
      if (o.epais) { /* une paroi : le profil, puis son double rentré, du haut vers le bas */ const D = P.map((p, i) => { const a = P[max(0, i - 1)], b = P[min(P.length - 1, i + 1)], u = b[0] - a[0], v = b[1] - a[1], l = hypot(u, v) || 1; return [max(0, p[0] - v / l * o.epais), p[1] + u / l * o.epais]; }); if (P[0][0] < 1e-6) D[0] = [0, P[0][1] + o.epais * (P[1][1] >= P[0][1] - 1e-6 ? 1 : -1)]; P = [...P, ...D.reverse()]; if (P[0][0] < 1e-6) return tourne(P, o.cotes || tranches(max(...P.map(p => p[0])), c), o.axe, { coupe: o.coupe }); return tourne(P, o.cotes || tranches(max(...P.map(p => p[0])), c), o.axe, { boucle: true, coupe: o.coupe }); }
      return tourne(boucle ? P : ferme(P), o.cotes || tranches(max(...P.map(p => p[0])), c), o.axe, { boucle, coupe: o.coupe }); },
    cyl(o, c) { const a = o.r, b = o.r2 ?? o.r, h = o.h / 2, m = max(a, b), e = o.bord ?? min(m * .06, o.h * .06), bo = min(e, o.h * .49), n = o.cotes || tranches(m, c), a0 = o.cotes ? PI / o.cotes : 0; if (o.trou > 0 && o.trou < m) { const t = min(o.trou, m * .995), f = min(bo, (m - t) * .45); return tourne(arrondis([[t, -h, f], [max(a, t + 1e-6), -h, f], [max(b, t + 1e-6), h, f], [t, h, f]], true), n, o.axe, { boucle: true, coupe: o.coupe, a0 }); }
      return tourne(ferme(arrondis([[0, -h], [a, -h, min(bo, a * .9)], [b, h, min(bo, b * .9)], [0, h]], false)), n, o.axe, { coupe: o.coupe, a0 }); },
    boite(o, c) { const [x, y, z] = o.t.map(v => v / 2), m = min(x, y, z), r0 = min(o.r ?? m * .09, m), r = c.n > 15 && r0 < c.R * .006 ? 0 : r0 /* trente lamelles n'ont pas besoin d'un arrondi que l'on ne verra pas */, g = maille(), k = r > 0 ? max(1, round(min(4, .8 + 9 * sqrt(c.R ? r / c.R : .08)) * min(1, c.q * 1.15))) : 0, G = h => r > 0 ? [...Array.from({ length: k + 1 }, (_, i) => -h + r * (1 - Math.tan((1 - i / k) * PI / 4))), ...Array.from({ length: k + 1 }, (_, i) => h - r + r * Math.tan(i / k * PI / 4))] : [-h, h], D = [x, y, z];
      for (let a = 0; a < 3; a++) for (const s of [1, -1]) { const b = (a + 1) % 3, d = (a + 2) % 3, U = G(D[b]), V = G(D[d]), N = U.map(u => V.map(v => { const p = []; p[a] = s * D[a]; p[b] = u; p[d] = v; if (!(r > 0)) return sommet(g, p); const q = p.map((w, i) => borne(w, r - D[i], D[i] - r)), e = p.map((w, i) => w - q[i]), l = hypot(...e) || 1; return sommet(g, q.map((w, i) => w + e[i] / l * r)); })); for (let i = 0; i < U.length - 1; i++) for (let j = 0; j < V.length - 1; j++) s > 0 ? carre(g, N[i][j], N[i + 1][j], N[i + 1][j + 1], N[i][j + 1]) : carre(g, N[i][j + 1], N[i + 1][j + 1], N[i + 1][j], N[i][j]); } return g; },
    sphere(o, c) { const n = tranches(max(...o.t), c, 16), [b, t] = o.garde || [0, 1], a = Math.asin(borne(min(b, t) * 2 - 1, -1, 1)), z = Math.asin(borne(max(b, t) * 2 - 1, -1, 1)), k = max(4, round(n / 2 * (z - a) / PI)), g = tourne(ferme(Array.from({ length: k + 1 }, (_, i) => { const w = a + (z - a) * i / k; return [abs(abs(w) - PI / 2) < 1e-6 ? 0 : cos(w), sin(w)]; })), o.cotes || n, o.axe, { coupe: o.coupe }); for (let i = 0; i < g.p.length; i++) g.p[i] *= o.t[i % 3]; return g; },
    tore(o, c) { const n = tranches(o.r, c, 20), pl = place[o.axe], plein = o.arc >= 359.9, m = plein ? n : max(4, round(n * o.arc / 360)); return balaye(Array.from({ length: plein ? m : m + 1 }, (_, i) => { const t = i / m * o.arc * RAD; return pl(o.r * cos(t), o.r * sin(t), 0); }), new Array(m + 1).fill(o.e), cercle(borne(round(tranches(o.e, c, 8) * .6), 8, 28)), plein, !plein); },
    tube(o, c) { const P = o.chemin, n = P.length, d = 3; let C = n < 3 ? P.map(p => p.slice(0, 3)) : o.lisse && !o.coude ? spline(P, o.ferme, borne(round(90 * c.q / n), 3, 8), d) : arrondis(P, o.ferme, o.coude, d); C = C.filter((p, i) => !i || hypot(p[0] - C[i - 1][0], p[1] - C[i - 1][1], p[2] - C[i - 1][2]) > 1e-7); if (C.length < 2) return null; const Rs = Array.isArray(o.r) ? o.r : [o.r || 1], R = C.map((_, i) => { const t = i / (C.length - 1) * (Rs.length - 1), a = Math.floor(t); return Rs[a] + ((Rs[a + 1] ?? Rs[a]) - Rs[a]) * (t - a); });
      const S = o.section ? arrondis([[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([x, y]) => [x * o.section[0] / 2, y * o.section[1] / 2, min(...o.section) * .22]), true) : cercle(borne(round(tranches(max(...R), c, 8) * .7), 7, 40)); return balaye(C, R, S, o.ferme && n > 2, o.rond && !o.section, !!o.section); },
    ressort(o, c) { const k = max(10, round(18 * c.q)), n = round(o.tours * k), pl = place[o.axe], b = o.r2 ?? o.r; return balaye(Array.from({ length: n + 1 }, (_, i) => { const t = i / n, a = t * o.tours * 2 * PI, r = o.r + (b - o.r) * t; return pl(r * cos(a), r * sin(a), (t - .5) * o.h); }), new Array(n + 1).fill(o.e), cercle(c.q > .6 ? 8 : 6), false, true); },
    plaque(o, c) { const k = max(3, round(7 * c.q)), T = points2(o.contour, tranches(o.contour.rond?.[2] || 1, c)), P = Array.isArray(T[0]) && o.lisse && Array.isArray(o.contour) ? doux(T, true, k) : arrondis(T, true), t = etendue(P), H = o.trous.map(h => { const V = points2(h, tranches(h.rond?.[2] || 1, c)); return o.lisse && Array.isArray(h) ? doux(V, true, k) : arrondis(V, true); }); return plaque(P, H, o.h, o.bord ?? min(o.h * .14, t * .012), o.axe); },
    engrenage(o, c) { const r = o.r, p = o.prof ?? min(r * .18, 4.4 * r / o.dents), P = [], pas = 2 * PI / o.dents, m = c.q < .5; for (let i = 0; i < o.dents; i++) for (const [a, x] of m ? [[-.25, 0], [0, 1], [.25, 0]] : [[-.29, 0], [-.13, 1], [.13, 1], [.29, 0]]) { const t = (i + a) * pas, q = r - p + p * x; P.push([q * cos(t), q * sin(t)]); }
      const H = [], n = tranches(o.trou || r * .1, c, 12); if (o.trou > 0) H.push(cercle(n).map(([x, y]) => [x * o.trou, y * o.trou])); if (o.bras > 1) { /* des jours entre les bras, bords arrondis */ const a = max(o.trou * 1.7, (r - p) * .26), b = (r - p) * .82, w = (r - p) * .055, k = max(3, round(24 / o.bras)); for (let i = 0; i < o.bras; i++) { const u = i / o.bras * 2 * PI, v = (i + 1) / o.bras * 2 * PI, J = []; for (let s = 0; s <= k; s++) { const f = Math.asin(min(.9, w / b)), t = u + f + (v - u - 2 * f) * s / k; J.push([b * cos(t), b * sin(t), s && s < k ? 0 : (b - a) * .16]); } for (let s = k; s >= 0; s--) { const f = Math.asin(min(.9, w / a)), t = u + f + (v - u - 2 * f) * s / k; J.push([a * cos(t), a * sin(t), s && s < k ? 0 : (b - a) * .16]); } H.push(arrondis(J, true)); } }
      return plaque(P, H, o.h, o.bord ?? 0, o.axe); },
    peau(o, c) { const S = o.sections, pl = place[o.axe], m = max(...S.map(s => max(s[1], s[2]))) / 2, n = borne(round(tranches(m, c, 20) / 4) * 4, 16, 80), g = maille(), k = S.length < 3 || !o.lisse ? 1 : max(2, round(26 * c.q / (S.length - 1))), V = [];
      /* entre deux sections, chaque mesure suit une courbe qui ne dépasse jamais les valeurs écrites : pas de bosse inattendue */
      const D = S.slice(1).map((s, i) => s.map((x, j) => (x - S[i][j]) / (s[0] - S[i][0] || 1e-9))), M = S.map((_, i) => S[0].map((_, j) => { const a = D[i - 1]?.[j], b = D[i]?.[j]; return a === undefined ? b : b === undefined ? a : a * b <= 0 ? 0 : 2 * a * b / (a + b); }));
      for (let i = 0; i < S.length - 1; i++) { const h = S[i + 1][0] - S[i][0]; for (let s = 0; s < k; s++) { const t = s / k, t2 = t * t, t3 = t2 * t; V.push(S[i].map((x, j) => j ? k === 1 ? x : (2 * t3 - 3 * t2 + 1) * x + (t3 - 2 * t2 + t) * h * M[i][j] + (3 * t2 - 2 * t3) * S[i + 1][j] + (t3 - t2) * h * M[i + 1][j] : x + h * t)); } } V.push(S.at(-1));
      const anneau = ([p, l, h, y, e, haut, w, x]) => { const cw = cos(w * RAD), sw = sin(w * RAD); return Array.from({ length: n }, (_, i) => { const t = (i + .5) / n * 2 * PI, a = cos(t), b = sin(t); let u = sign(a) * abs(a) ** (2 / e), v = sign(b) * abs(b) ** (2 / e); u *= 1 + (haut - 1) * (v + 1) / 2; u *= max(l, 1e-6) / 2; v *= max(h, 1e-6) / 2; return sommet(g, pl(u * cw - v * sw + x, u * sw + v * cw + y, p)); }); };
      const bout = (s, b, d) => { const L = [], r = b === 'rond' ? min(s[1], s[2]) / 2 : min(b, min(s[1], s[2]) * .48); if (r > 1e-6) for (let i = 1; i <= 5; i++) { const a = i / 5 * PI / 2, t = r * sin(a), f = b === 'rond' ? [s[1] * max(.004, cos(a)), s[2] * max(.004, cos(a))] : [s[1] - 2 * r * (1 - cos(a)), s[2] - 2 * r * (1 - cos(a))]; L.push([s[0] + d * t, f[0], f[1], ...s.slice(3)]); } return L; };
      const T = [...bout(V[0], o.bouts[0], -1).reverse(), ...V, ...bout(V.at(-1), o.bouts[1], 1)], A = T.map(anneau); for (let i = 0; i < A.length - 1; i++) bande(g, A[i], A[i + 1]);
      for (const [i, s] of [[0, -1], [A.length - 1, 1]]) { const x = sommet(g, pl(T[i][7], T[i][3], T[i][0])); A[i].forEach((v, k) => { const w = A[i][(k + 1) % n]; s > 0 ? g.i.push(v, w, x) : g.i.push(w, v, x); }); } return g; },
    texte: o => lettres(o),
  };

  /* Le sens des faces : le volume d'un objet fermé est positif quand elles regardent dehors */
  function oriente(g) { let v = 0; const { p, i } = g; for (let k = 0; k < i.length; k += 3) { const a = i[k] * 3, b = i[k + 1] * 3, c = i[k + 2] * 3; v += p[a] * (p[b + 1] * p[c + 2] - p[b + 2] * p[c + 1]) - p[a + 1] * (p[b] * p[c + 2] - p[b + 2] * p[c]) + p[a + 2] * (p[b] * p[c + 1] - p[b + 1] * p[c]); } if (v < 0) for (let k = 0; k < i.length; k += 3) { const t = i[k + 1]; i[k + 1] = i[k + 2]; i[k + 2] = t; } }

  /* Les normales : lisses là où la surface tourne doucement, cassées sur les arêtes vives. Chaque face compte selon sa surface : le plat reste plat à côté d'un petit arrondi */
  function normales({ p, i }, angle) {
    const n = p.length / 3, id = new Int32Array(n), cle = new Map(); let a = 1e9, b = -1e9; for (const x of p) { if (!Number.isFinite(x)) return null; a = min(a, x); b = max(b, x); } const e = (b - a) * 2e-6 || 1e-9;
    for (let k = 0; k < n; k++) { const c = round(p[k * 3] / e) + ',' + round(p[k * 3 + 1] / e) + ',' + round(p[k * 3 + 2] / e), v = cle.get(c); if (v === undefined) { cle.set(c, k); id[k] = k; } else id[k] = v; }
    const F = [], N = [], W = []; for (let k = 0; k < i.length; k += 3) { const x = id[i[k]], y = id[i[k + 1]], z = id[i[k + 2]]; if (x === y || y === z || x === z) continue; const [ax, ay, az, bx, by, bz] = [p[y * 3] - p[x * 3], p[y * 3 + 1] - p[x * 3 + 1], p[y * 3 + 2] - p[x * 3 + 2], p[z * 3] - p[x * 3], p[z * 3 + 1] - p[x * 3 + 1], p[z * 3 + 2] - p[x * 3 + 2]], nx = ay * bz - az * by, ny = az * bx - ax * bz, nz = ax * by - ay * bx, l = hypot(nx, ny, nz); if (l < e * e * 1e-3) continue; F.push(x, y, z); N.push(nx / l, ny / l, nz / l); W.push(l); }
    const nf = W.length; if (!nf) return null; const deb = new Int32Array(n + 1); for (const v of F) deb[v + 1]++; for (let k = 0; k < n; k++) deb[k + 1] += deb[k]; const suite = deb.slice(), autour = new Int32Array(F.length); F.forEach((v, k) => { autour[suite[v]++] = k / 3 | 0; });
    const P = [], O = [], I = new Uint32Array(F.length), vus = new Map(), seuil = cos(angle * RAD);
    for (let k = 0; k < F.length; k++) { const v = F[k], f = k / 3 | 0, fx = N[f * 3], fy = N[f * 3 + 1], fz = N[f * 3 + 2]; let x = 0, y = 0, z = 0; for (let j = deb[v]; j < deb[v + 1]; j++) { const h = autour[j]; if (fx * N[h * 3] + fy * N[h * 3 + 1] + fz * N[h * 3 + 2] >= seuil) { x += N[h * 3] * W[h]; y += N[h * 3 + 1] * W[h]; z += N[h * 3 + 2] * W[h]; } }
      const l = hypot(x, y, z) || 1; x /= l; y /= l; z /= l; const c = v * 4096 * 64 + (round(x * 31) + 32) * 4096 + (round(y * 31) + 32) * 64 + round(z * 31) + 32; let s = vus.get(c); if (s === undefined) { s = P.length / 3; vus.set(c, s); P.push(p[v * 3], p[v * 3 + 1], p[v * 3 + 2]); O.push(x, y, z); } I[k] = s; }
    return { p: P, n: O, i: I };
  }

  /* ---- la place de chaque exemplaire ---- */
  const mat3 = ([x, y, z]) => { const [a, b, c, d, e, f] = [cos(x * RAD), sin(x * RAD), cos(y * RAD), sin(y * RAD), cos(z * RAD), sin(z * RAD)]; return [e * c, e * d * b - f * a, e * d * a + f * b, f * c, f * d * b + e * a, f * d * a - e * b, -d, c * b, c * a]; };
  const fois = (m, v) => [m[0] * v[0] + m[1] * v[1] + m[2] * v[2], m[3] * v[0] + m[4] * v[1] + m[5] * v[2], m[6] * v[0] + m[7] * v[1] + m[8] * v[2]], prod = (a, b) => { const o = []; for (let i = 0; i < 3; i++) for (let j = 0; j < 3; j++) o.push(a[i * 3] * b[j] + a[i * 3 + 1] * b[3 + j] + a[i * 3 + 2] * b[6 + j]); return o; };
  function places(o, pose) {
    let L = [{ m: mat3(o.rot), t: o.pos, s: o.sort, d: 1 }]; for (const l of o.lignes || []) L = L.flatMap(e => Array.from({ length: l[0] }, (_, k) => ({ ...e, t: e.t.map((x, i) => x + l[i + 1] * k) })));
    if (o.cercle) { const { n, axe: a, centre: c, angle } = o.cercle, plein = abs(angle) >= 359.9; L = L.flatMap(x => Array.from({ length: n }, (_, k) => { const r = [0, 0, 0]; r[AXES.indexOf(a)] = (n > 1 ? k / (plein ? n : n - 1) : 0) * angle; const m = mat3(r), t = fois(m, x.t.map((v, i) => v - c[i])); return { m: prod(m, x.m), t: t.map((v, i) => v + c[i]), s: x.s, d: x.d }; })); }
    for (const a of o.miroir || []) { const i = AXES.indexOf(a); L = L.flatMap(x => { const m = [...x.m]; m[i * 3] *= -1; m[i * 3 + 1] *= -1; m[i * 3 + 2] *= -1; const t = [...x.t]; t[i] *= -1; return [x, { m, t, s: x.s && x.s.map((v, k) => k === i ? -v : v), d: -x.d }]; }); }
    if (pose && pose.some(x => x)) { const m = mat3(pose); L = L.map(x => ({ m: prod(m, x.m), t: fois(m, x.t), s: x.s && fois(m, x.s), d: x.d })); } return L;
  }
  function matiere(o) { const [c, metal, rug, x = {}] = MATIERES[o.mat], h = rgb(o.couleur || c), l = o.lueur ?? x.lueur ?? 0, a = o.alpha ?? x.alpha ?? 1; return { couleur: h, alpha: a, metal, rugosite: rug, emission: h.map(v => v * l), double: a < 1, verre: !!x.verre || a < 1 && metal < .5, image: null, imageNormale: null, imageMR: null, imageEmission: null, nature: o.mat }; }

  let no = 0;
  /* ctx : { R (demi-taille de l'objet), pose, reste (triangles encore permis) }. Rend null si la pièce ne donne rien de propre.
     batitTout : la même chose en plusieurs pièces quand le miroir les fait sortir de deux côtés (les deux coques d'un casque) ; la seconde porte « jumelle », l'id de la première */
  const batit = (ligne, ctx) => forme(ligne, ctx, false)?.[0] || null, batitTout = (ligne, ctx) => forme(ligne, ctx, true) || [];
  function forme(ligne, ctx = {}, separe) {
    const o = PROPRES.has(ligne) ? ligne : verifie(ligne); if (!o) return null; const L = places(o, ctx.pose), reste = ctx.reste ?? TRIANGLES, permis = min(UNPIECE, max(240, reste * (reste > 3e4 ? .3 : .14))); /* on ne sait pas combien de pièces viendront : plus il en est venu, plus elles sont sobres */ let q = (L.length > 24 ? .5 : L.length > 6 ? .7 : 1) * (reste > 36e3 ? 1 : reste > 2e4 ? .85 : .7), g = null;
    for (let essai = 0; essai < 5; essai++, q *= .6) { let b; try { b = FAIT[o.f](o, { q, R: ctx.R || 0, n: L.length }); } catch (e) { console.warn('Plan', o.f, e); return null; } if (!b?.i.length) return null; oriente(b); g = normales(b, o.facettes ? 1 : o.cotes && o.cotes < 12 ? min(33, 360 / o.cotes - 2) : 33); if (!g) return null; if (g.i.length / 3 * L.length <= permis) break; }
    if (g.i.length / 3 * L.length > max(permis * 1.5, min(2400, reste * .5))) return null;
    const G = new Map(), id = 'p' + (ctx.no ?? no++); for (const x of L) { const k = separe && x.s ? x.s.map(v => round(v / (ctx.R || 1) * 1e3)).join() : ''; if (!G.has(k)) G.set(k, []); G.get(k).push(x); } return [...G.values()].slice(0, 8).map((L, j) => copies(o, g, L, id + (j ? 'bcdefgh'[j - 1] : ''), j ? id : null)); }
  function copies(o, g, L, id, jumelle) {
    const n = g.p.length, P = new Float32Array(n * L.length), N = new Float32Array(n * L.length), I = new Uint32Array(g.i.length * L.length); L.forEach(({ m, t, d }, k) => { for (let i = 0; i < n; i += 3) { const v = fois(m, [g.p[i], g.p[i + 1], g.p[i + 2]]), w = fois(m, [g.n[i], g.n[i + 1], g.n[i + 2]]); for (let j = 0; j < 3; j++) { P[k * n + i + j] = v[j] + t[j]; N[k * n + i + j] = w[j]; } } for (let i = 0; i < g.i.length; i += 3) { const b = k * g.i.length + i, s = k * n / 3; I[b] = g.i[i] + s; I[b + 1] = g.i[i + (d > 0 ? 1 : 2)] + s; I[b + 2] = g.i[i + (d > 0 ? 2 : 1)] + s; } });
    /* une pièce répétée de part et d'autre ne sort pas d'un seul côté : elle reste en place, ou suit la direction commune */
    const S = L.map(x => x.s).filter(Boolean), sort = S.length ? S[0].map((_, j) => S.reduce((a, s) => a + s[j], 0) / S.length) : null;
    return { id, ...(jumelle ? { jumelle } : {}), nom: o.nom, ...(o.ens ? { ens: o.ens } : {}), ...(o.etage != null ? { etage: o.etage } : {}), positions: P, normales: N, uv: null, indices: I, matiere: matiere(o), sort, dedans: o.dedans, role: o.role };
  }
  const boiteDe = (L, b = { min: [1e9, 1e9, 1e9], max: [-1e9, -1e9, -1e9] }) => { for (const { positions: P } of L) for (let i = 0; i < P.length; i++) { const k = i % 3; if (P[i] < b.min[k]) b.min[k] = P[i]; if (P[i] > b.max[k]) b.max[k] = P[i]; } return b; };

  /* L'ÉCLATÉ PAR ÉTAGES : le plan ne dit que l'ordre du démontage (« etage » : 0 reste, 1, 2, 3… partent d'un côté, -1, -2… de l'autre), et c'est ici que l'on calcule de combien chaque étage s'éloigne.
     Un étage dépasse tout ce qu'il recouvre, avec un jour entre les deux : jamais une pièce dans une autre, ce qu'aucun modèle ne sait garantir de tête. « sort » s'y ajoute, pour écarter une pièce sur le côté.
     Deux étages côte à côte ne se gênent pas : ils ne s'éloignent alors que d'un pas. Rend l'axe du démontage, dans le repère de l'objet posé */
  const COINS = new WeakMap(), AUTOUR = new WeakMap();
  /* une paroi sur trois côtés au moins, vue du milieu de la pièce, en travers de l'axe : un tuyau qui fait le tour n'enferme rien */
  function entoure(p, m, B) { const P = p.positions, I = p.indices, vu = [0, 0, 0, 0], X = [[], [], []]; for (let i = 0; i < I.length; i += 3) { for (let s = 0; s < 3; s++) for (let k = 0, j = I[i + s] * 3; k < 3; k++) X[s][k] = P[j] * B[k][0] + P[j + 1] * B[k][1] + P[j + 2] * B[k][2] - m[k];
      for (const [k, w] of [[1, 2], [2, 1]]) { const [a, b, c] = X, d = (b[0] - a[0]) * (c[w] - a[w]) - (c[0] - a[0]) * (b[w] - a[w]); if (abs(d) < 1e-12) continue; const s = (-a[0] * (c[w] - a[w]) + (c[0] - a[0]) * a[w]) / d, t = (-(b[0] - a[0]) * a[w] + a[0] * (b[w] - a[w])) / d; if (s >= 0 && t >= 0 && s + t <= 1) vu[k * 2 - 2 + (a[k] + s * (b[k] - a[k]) + t * (c[k] - a[k]) > 0)] = 1; } }
    return vu[0] + vu[1] + vu[2] + vu[3] > 2; }
  /* UNE CAISSE NE RESTE JAMAIS AUTOUR DE CE QU'ELLE CONTIENT : un modèle range souvent la carrosserie au même étage que la chaudière ou le compresseur qu'elle enferme, et l'éclaté les laissait cachés.
     Elle prend alors un rang à elle, un demi-étage plus loin, du côté opposé à celui par où son contenu dépasse, avec ce qui est vissé dessus (socle, poignées, couvercle). Un boîtier lui-même caché dans la caisse part seul, d'un quart */
  function ecarteCaisses(R, B) { for (const n of new Set(R.map(r => r.n))) { const G = R.filter(r => r.n === n), tient = (c, g) => { if (g === c || !g.p.dedans || ![0, 1, 2].every(k => { const m = (g.a[k] + g.b[k]) / 2, l = c.b[k] - c.a[k]; return m > c.a[k] - l * .01 && m < c.b[k] + l * .01 && g.b[k] - g.a[k] <= l * 1.02; })) return false;
        let M = AUTOUR.get(c.p); if (!M) AUTOUR.set(c.p, M = new Map()); let v = M.get(g.p); if (v == null) M.set(g.p, v = entoure(c.p, [0, 1, 2].map(k => (g.a[k] + g.b[k]) / 2), B)); return v; };
      const va = [], pris = new Set(); for (const c of G) { const D = G.filter(g => tient(c, g)); if (D.filter(g => g.p.nom).length < (c.p.dedans ? 3 : 2)) continue; const l = (c.b[0] - c.a[0]) * .05, e = D.reduce((s, g) => s + g.a[0] + g.b[0], 0) / D.length / 2 - (c.a[0] + c.b[0]) / 2;
        va.push([c, n ? sign(n) * (e * sign(n) > l ? -1 : 1) : e < -l ? 1 : -1]); if (!c.p.dedans) D.forEach(g => pris.add(g)); }
      const s = va.find(([c]) => !c.p.dedans)?.[1]; for (const [c, d] of va) c.n = n + (c.p.dedans ? .25 * d : .5 * s); if (s) for (const g of G) if (!g.p.dedans && !pris.has(g)) g.n = n + .5 * s; } }
  function etages(L, E) {
    if (!L.some(p => p.etage)) { /* un plan d'avant, sans étages : le sens où sortent presque toutes ses pièces */ const s = [0, 0, 0]; for (const p of L) p.sort?.forEach((v, i) => { s[i] += abs(v); }); const k = s.indexOf(max(...s)); return s[k] > .6 * (s[0] + s[1] + s[2]) && L.length > 3 ? [0, 1, 2].map(i => +(i === k)) : null; } const m = mat3(E?.pose || [0, 0, 0]), k0 = AXES.indexOf(E?.axe || 'z'), base = i => fois(m, [0, 1, 2].map(j => j === (k0 + i) % 3 ? 1 : 0)), B = [base(0), base(1), base(2)];
    /* rejoué à chaque pièce qui arrive : la place de chacune n'est mesurée qu'une fois */
    const coins = p => { let c = COINS.get(p); if (!c) { const a = [1e9, 1e9, 1e9], b = [-1e9, -1e9, -1e9], P = p.positions; for (let i = 0; i < P.length; i += 3) for (let k = 0; k < 3; k++) { const v = P[i] * B[k][0] + P[i + 1] * B[k][1] + P[i + 2] * B[k][2]; if (v < a[k]) a[k] = v; if (v > b[k]) b[k] = v; } COINS.set(p, c = [a, b]); } return c; }, T = max(...[0, 1, 2].map(k => max(...L.map(p => coins(p)[1][k])) - min(...L.map(p => coins(p)[0][k]))));
    const R = L.map(p => { const [a, b] = coins(p).map(v => v.slice()), s = p.lat ||= p.sort || [0, 0, 0]; for (let k = 0; k < 3; k++) { const d = s[0] * B[k][0] + s[1] * B[k][1] + s[2] * B[k][2]; a[k] += d; b[k] += d; } return { p, a, b, n: p.etage || 0, o: 0 }; }); ecarteCaisses(R, B);
    const N = [...new Set(R.map(r => r.n))], /* de fines couches s'écartent plus que des blocs : la file entière fait à peu près une fois et demie l'objet */ jour = T * borne((1.7 - N.reduce((s, n) => s + max(...R.filter(r => r.n === n).map(r => r.b[0] - r.a[0])), 0) / T) / max(1, N.length - 1), .035, .13), jeu = T * .004, la = R.filter(r => !r.n);
    for (const s of [1, -1]) { const poses = [...la]; let avant = 0; for (const n of N.filter(n => n * s > 0).sort((x, y) => abs(x) - abs(y))) { const G = R.filter(r => r.n === n); let o = avant + (poses.length > la.length ? jour * .5 : jour);
        for (const g of G) for (const q of poses) { if (g.a[1] >= q.b[1] - jeu || g.b[1] <= q.a[1] + jeu || g.a[2] >= q.b[2] - jeu || g.b[2] <= q.a[2] + jeu) continue; o = max(o, s > 0 ? q.b[0] + q.o - g.a[0] + jour : g.b[0] - q.a[0] + q.o + jour); }
        for (const g of G) g.o = o; poses.push(...G); avant = o; } }
    for (const r of R) { const o = r.o * sign(r.n); r.p.sort = r.p.lat.map((v, i) => v + B[0][i] * o); } return B[0]; }

  /* « dedans » cache une pièce quand l'objet est fermé, à condition qu'une coque la couvre vraiment : une carte nue n'a pas d'enveloppe, et sans son support ses connecteurs flotteraient */
  function couvre(L, ax) { const D = L.filter(p => p.dedans), S = L.filter(p => !p.dedans); for (const p of D) p.vu = false; if (!D.length) return; const k = ax ? ax.findIndex(v => abs(v) > .5) : 2, [u, w] = [0, 1, 2].filter(i => i !== k), b = boiteDe(L), N = 28, G = new Uint8Array(N * N), du = (b.max[u] - b.min[u]) / N || 1, dw = (b.max[w] - b.min[w]) / N || 1;
    const peint = (L, m) => { for (const { positions: P, indices: I } of L) for (let i = 0; i < I.length; i += 3) { const X = [0, 1, 2].map(j => (P[I[i + j] * 3 + u] - b.min[u]) / du - .5), Y = [0, 1, 2].map(j => (P[I[i + j] * 3 + w] - b.min[w]) / dw - .5), d = (X[1] - X[0]) * (Y[2] - Y[0]) - (X[2] - X[0]) * (Y[1] - Y[0]); if (abs(d) < 1e-9) continue; for (let x = max(0, Math.ceil(min(...X))); x <= min(N - 1, Math.floor(max(...X))); x++) for (let y = max(0, Math.ceil(min(...Y))); y <= min(N - 1, Math.floor(max(...Y))); y++) { const s = ((x - X[0]) * (Y[2] - Y[0]) - (X[2] - X[0]) * (y - Y[0])) / d, t = ((X[1] - X[0]) * (y - Y[0]) - (x - X[0]) * (Y[1] - Y[0])) / d; if (s >= -1e-6 && t >= -1e-6 && s + t <= 1 + 1e-6) G[y * N + x] |= m; } } };
    peint(S, 1); peint(D, 2); let n = 0, nu = 0; for (const g of G) if (g & 2) { n++; if (!(g & 1)) nu++; } if (n && nu / n > .4) for (const p of D) p.vu = true; }

  /* Le chantier : reçoit les lignes une à une, tient le compte des pièces et des triangles, et sait dire où il en est */
  function chantier({ debut, piece } = {}) {
    let E = null, tri = 0, no = 0, fausses = 0, sorties = false; const L = []; const ctx = () => ({ R: E?.taille ? max(...E.taille) / 2 : 0, pose: E?.pose, reste: TRIANGLES - tri, no });
    return { L, get sorties() { return sorties; }, non: null,
      ligne(l) { const o = brut(l); if (!o) { fausses++; return null; } if (typeof o.refus === 'string') { this.non = mot(o.refus, 160) || 'refus'; return null; } if (!E) { E = entete(o); if (E) { debut?.({ ...E, taille: E.taille && E.taille.map(x => x * METRES[E.unite]) }); return null; } E = { titre: '', unite: 'cm', taille: null, pose: null }; }
        const v = L.length < PIECES && tri < TRIANGLES - 60 ? verifie(o) : null, N = v ? batitTout(v, ctx()) : []; if (!N.length) { fausses++; return null; } no++; const neuves = []; for (const p of N) { /* sans « sort », la pièce reste à sa place quand les autres s'écartent */ sorties ||= !!p.sort || !!p.etage; p.sort ||= [0, 0, 0]; tri += p.indices.length / 3; L.push(p); neuves.push(p); } const ax = E.axe && L.some(p => p.etage) ? etages(L, E) : null; for (const p of neuves) piece?.(p, ax); return N[0]; },
      bilan() { const ax = etages(L, E); couvre(L, ax); const b = L.length ? boiteDe(L) : { min: [0, 0, 0], max: [0, 0, 0] }, u = METRES[E?.unite || 'cm']; return { titre: E?.titre || 'Objet', taille: b.max.map((x, i) => (x - b.min[i]) * u), pose: E?.pose || [0, 0, 0], pieces: L.length, nommees: L.filter(p => p.nom && !p.jumelle).length, triangles: tri, ignorees: fausses, boite: b, interieur: L.some(p => p.dedans), ...(ax ? { axe: ax } : {}) }; } };
  }
  function maillage(lignes) { const c = chantier(); (typeof lignes === 'string' ? decoupe(lignes)[0] : lignes).forEach(l => c.ligne(l)); /* un plan sans aucun « sort » : le moteur écartera les pièces à sa façon */ if (!c.sorties) c.L.forEach(p => { p.sort = null; }); const i = c.bilan(); return { pieces: c.L, boite: i.boite, triangles: i.triangles, taille: i.taille, infos: i }; }

  /* ================= LES PLANS TOUT PRÊTS ================= */
  let PLANS = null; const dort = (ms, s) => new Promise((ok, non) => { const h = setTimeout(ok, ms); s?.addEventListener('abort', () => { clearTimeout(h); non(arret()); }, { once: true }); }), arret = () => Object.assign(new Error('arrete'), { code: 'arrete' });
  const BASE = document.currentScript?.src || location.href, V = '?v=82';
  const plans = () => PLANS = PLANS || fetch(new URL('plans.json' + V, BASE)).then(r => r.ok ? r.json() : Promise.reject(new Error('plans'))).then(j => j.plans).catch(e => { PLANS = null; throw e; });
  const nomDe = s => plat(s).replace(/[^a-z0-9 ]+/g, ' ').replace(/^(?:(?:un|une|le|la|les|l|des|du|de|d|mon|ma|mes|ton|ta|votre|vieux|vieil|vieille|simple|beau|belle|bel)\s+)+/, '').replace(/\s+(?:en|a|classique|simple)(?:\s+(?:3d|trois dimensions))?$/, '').replace(/\b(\w{3,})[sx]\b/g, '$1').replace(/\s+/g, ' ').trim();
  /* le même objet, pas un voisin : le nom doit être l'une des clés, mot pour mot. Un crayon n'est pas un stylo-plume */
  /* une marque ou un mot de tous les jours n'en fait pas un autre objet : « une télé Samsung 4K », « une manette sans fil » */
  const NEUTRE = /\b(?:lg|samsung|sony|philips|panasonic|tcl|hisense|xiaomi|bosch|miele|siemens|whirlpool|electrolux|brandt|grohe|hansgrohe|asus|msi|gigabyte|dell|hp|lenovo|acer|apple|nvidia|amd|intel|logitech|moderne|recente?|neuve?|gamer|gaming|normale?|standard|ordinaire|banale?|connectee?|sans fil|bluetooth|usb c|hd|4k|8k|oled|qled|led|lcd|ecran plat|blanche?|noire?|grise?|en (?:plastique|pvc|laiton|inox|metal|chrome)|de (?:salon|maison|la maison|cuisine|salle de bain|bureau)|entiere?|complete?|detaillee?|technique|\d+ pouces?)\b/g;
  async function trouve(sujet, { interieur } = {}) { const n = nomDe(sujet), L = await plans().catch(() => []), va = n => n && L.find(p => p.cles.some(c => nomDe(c) === n) && (!interieur || p.interieur)); return va(n) || va(n.replace(NEUTRE, ' ').replace(/\s+/g, ' ').trim()) || null; }

  /* ================= CONSTRUIRE ================= */
  /* À appeler dès qu'on parle d'un objet en 3D, avant même de chercher un modèle : la machine se prépare (trois à quatre secondes gagnées), rien n'est demandé au modèle */
  let chaud = 0; const chauffe = app => { if (app.demo || Date.now() - chaud < 24e4) return; chaud = Date.now(); Promise.resolve().then(() => app.api('/api/ia/objet', { method: 'POST', body: { chauffe: 1 } })).catch(() => { chaud = 0; }); };
  /* debut(en-tête) dès que l'on connaît le titre et la taille ; piece(p) à chaque pièce ; fini(infos) une fois. Rend les infos, ou lève { code } :
     arrete, objet_refus (avec .raison), objet_vide (rien d'exploitable), ou l'erreur du serveur (compte_quota, ia_quota, ia_absente…). neuf : ne pas se servir d'un plan tout prêt. soigne : plus lent, plus juste (« refais-le mieux »). compte: false tant que la personne n'a pas accepté que Gemini réponde */
  async function construit(app, sujet, { interieur = false, debut, piece, fini, signal, neuf = false, soigne = false, compte = true } = {}) {
    const t0 = performance.now(), c = chantier({ debut, piece }), stop = () => { if (signal?.aborted) throw arret(); }, rend = x => { const b = c.bilan(), i = { ...b, mail: { pieces: c.L, boite: b.boite, triangles: b.triangles, taille: b.taille, infos: b }, ms: round(performance.now() - t0), ...x }; fini?.(i); return i; };
    const P = neuf || soigne ? null : await trouve(sujet, { interieur }); stop();
    if (P) { const pas = app?.ui?.calme?.() ? 0 : min(110, 1500 / P.lignes.length); for (const l of P.lignes) { const p = c.ligne(l); if (p && pas) await dort(pas, signal); stop(); } return rend({ source: 'plan', incomplet: false }); }
    if (app.demo) throw Object.assign(new Error('demo'), { code: 'objet_demo' });
    let reste = '', r = null, err = null; const arretee = new Promise((_, non) => signal?.addEventListener('abort', () => non(arret()), { once: true }));
    try { r = await Promise.race([app.flux('/api/ia/objet', { sujet: String(sujet).slice(0, 160), interieur: !!interieur, ...(soigne ? { soigne: 1 } : {}), ...(compte ? {} : { compte: false }) }, m => { if (signal?.aborted) return false; if (!m) return; const [L, q] = decoupe(reste + m); reste = q.length > 9000 ? '' : q; for (const l of L) c.ligne(l); if (c.non) return false; }), arretee]); }
    catch (e) { if (signal?.aborted) throw arret(); err = e; }
    if (c.non && !c.L.length) throw Object.assign(new Error('refus'), { code: 'objet_refus', raison: c.non });
    if (c.L.length < 2) throw err && err.code !== 'arrete' ? err : Object.assign(new Error('vide'), { code: 'objet_vide' });
    /* coupé en route : ce qui est monté reste, et on le dit */
    return rend({ source: r?.relais ? 'relais' : 'gemini', relais: r?.relais || null, modele: r?.modele || '', incomplet: !!err });
  }
  return { verifie, entete, batit, batitTout, lis: t => decoupe(String(t))[0], maillage, chantier, trouve, plans, chauffe, construit, MATIERES: Object.keys(MATIERES), FORMES: Object.keys(LIT) };
})();
