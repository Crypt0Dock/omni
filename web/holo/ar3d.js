/* LA RÉALITÉ AUGMENTÉE : l'objet montré par l'assistant, posé sur la vraie table par l'aperçu d'Apple (AR Quick Look). Rien à installer, rien n'est envoyé :
   le fichier USDZ est fabriqué ici, dans la page, et l'iPhone l'ouvre par-dessus Oryn.

   OrynAR = {
     possible()                          vrai seulement là où l'aperçu existe (iPhone et iPad, Safari ou app installée). Ailleurs : ne rien proposer.
     mesure(maillage, options)           → { l, h, p, vraie, reduit }, en mètres. « vraie » faux : la taille est inconnue ou réduite, l'assistant ne doit pas dire « à sa vraie taille ».
     usdz(maillage, options)             → Promise<Blob>, avec blob.mesure (la même chose, exacte). Options, toutes facultatives :
                                           taille : [l, h, p] ou la plus grande dimension, en mètres (sinon 30 cm) ; max : plafond en mètres (une voiture sur une table : .4) ;
                                           pose : [rx, ry, rz] en degrés, celle du catalogue ; signal : pour abandonner ;
                                           credit : { nom, auteur, licence, page }, écrit dans le fichier : une licence CC BY suit l'objet partout.
     lien(blob, titre, { image, texte }) → le vrai lien à toucher (ou null). C'est la voie la plus sûre : le doigt touche le lien lui-même. Le retirer = lien.rend().
     ouvre(blob, titre)                  → 'ar' | 'toucher' (pas de geste en cours, à la voix par exemple : montrer le lien) | null (impossible ici)
     enregistre(blob, titre)             → Promise 'partage' | 'fichier' | 'annule' | null : le repli, « Enregistrer dans Fichiers » puis l'ouvrir de là.
     nom(titre)                          'stylo-plume.usdz'
   }

   Ce que l'on sait de l'aperçu (source de WebKit lue le 26/12) : un lien rel="ar" dont le PREMIER enfant est une image, avec deux enfants au plus, ne quitte pas la page ;
   sinon c'est un lien ordinaire et l'app s'en irait. Jamais de lien « download » dans l'app installée, pour la même raison. */
window.OrynAR = (() => {
  'use strict';
  const TYPE = 'model/vnd.usdz+zip', COTE = 1024, GRILLE = 20000, DEFAUT = .3, PLAFOND = 4e5, TRANCHE = 6, LOT = 1 << 18;
  const PIXEL = 'data:image/gif;base64,R0lGODlhAQABAIAAAAAAAP///yH5BAEAAAAALAAAAAABAAEAAAIBRAA7';
  const borne = (v, a, b) => v > a ? v < b ? v : b : a, f4 = v => String(+(+v || 0).toFixed(4)), f7 = v => String(+(+v || 0).toPrecision(7));

  /* ================= NE PAS FIGER LA PAGE ================= */
  /* on rend la main toutes les 6 ms, par un canal : setTimeout attendrait 4 ms à chaque fois */
  let canal = null; const file = [];
  const passe = () => new Promise(r => { if (!canal) { canal = new MessageChannel(); canal.port1.onmessage = () => file.shift()?.(); } file.push(r); canal.port2.postMessage(0); });
  function rythme(signal) { let fin = performance.now() + TRANCHE; const stop = () => { if (signal?.aborted) throw new DOMException('Annulé', 'AbortError'); }; stop();
    return { plein: () => performance.now() > fin, souffle: async () => { await passe(); stop(); fin = performance.now() + TRANCHE; } }; }

  /* ================= LA TAILLE ================= */
  function echelle(dims, { taille, max } = {}) { const L = (Array.isArray(taille) ? taille : [taille]).map(Number).filter(v => v > 0 && v < 1e4), vu = Math.max(...dims) || 1;
    const vraie = L.length > 0, veut = vraie ? Math.max(...L) : DEFAUT, m = max > 0 ? Math.min(max, veut) : veut; return { k: m / vu, vraie: vraie && m === veut, reduit: vraie && m < veut }; }
  /* la pose du catalogue redresse un modèle couché : autour de x, puis de y, puis de z. Rend les trois lignes de la rotation */
  function tourne(pose) { const [a, b, c] = [0, 1, 2].map(i => (+pose?.[i] || 0) * Math.PI / 180), [ca, sa, cb, sb, cc, sc] = [Math.cos(a), Math.sin(a), Math.cos(b), Math.sin(b), Math.cos(c), Math.sin(c)]; return [[cc * cb, cc * sb * sa - sc * ca, cc * sb * ca + sc * sa], [sc * cb, sc * sb * sa + cc * ca, sc * sb * ca - cc * sa], [-sb, cb * sa, cb * ca]]; }
  const mesures = (d, e) => ({ l: d[0] * e.k, h: d[1] * e.k, p: d[2] * e.k, vraie: e.vraie, reduit: e.reduit });
  function mesure(M, o = {}) { const { min, max } = M.boite, s = [0, 1, 2].map(i => Math.max(0, max[i] - min[i]) || 0), d = tourne(o.pose).map(l => l.reduce((t, v, i) => t + Math.abs(v) * s[i], 0)); return mesures(d, echelle(d, { ...o, taille: o.taille ?? M.taille })); }

  /* ================= LES FACES ================= */
  /* L'aperçu d'Apple ne dessine que l'avant des faces et ignore « doubleSided ». Une coque ouverte (feuille, abat-jour, vase) y serait trouée : on lui écrit un envers.
     Une forme fermée, à l'endroit, n'en a pas besoin : son envers doublerait le fichier sans jamais se voir. On soude donc les points confondus, on sépare les morceaux, et l'on
     mesure le bord libre de chacun (les arêtes sans voisine). Un trou minuscule ne compte pas ; un modèle qui porte déjà
     ses envers a toutes ses arêtes appariées et un volume nul. Rend, pour un point : faut-il un envers, et dans quel sens tourner ses normales (certains modèles les ont vers l'intérieur). */
  async function envers(P, N, I, q, R) {
    const n = P.length / 3, id = new Int32Array(n).fill(-1), table = k => { let t = 16; while (t < k) t <<= 1; return t; }; let t = table(n * 2), masque = t - 1; const T = new Int32Array(t).fill(-1), hors = i => !bon(I, i, n);
    const soude = v => { if (id[v] >= 0) return id[v]; const x = q(P[v * 3], 0), y = q(P[v * 3 + 1], 1), z = q(P[v * 3 + 2], 2); let h = Math.imul(x, 73856093) ^ Math.imul(y, 19349663) ^ Math.imul(z, 83492791); h = (h ^ h >>> 15) & masque;
      for (; T[h] >= 0; h = h + 1 & masque) { const o = T[h] * 3; if (q(P[o], 0) === x && q(P[o + 1], 1) === y && q(P[o + 2], 2) === z) return id[v] = T[h]; } T[h] = v; return id[v] = v; };
    const pere = new Int32Array(n); for (let i = 0; i < n; i++) pere[i] = i; const chef = i => { while (pere[i] !== i) i = pere[i] = pere[pere[i]]; return i; };
    for (let i = 0; i + 2 < I.length; i += 3) { if (!(i & 1023) && R.plein()) await R.souffle(); if (hors(i)) continue; const a = chef(soude(I[i])); pere[chef(soude(I[i + 1]))] = a; pere[chef(soude(I[i + 2]))] = chef(a); }
    /* les arêtes : + 1 dans un sens, - 1 dans l'autre ; zéro = deux faces voisines */
    const m = table(I.length * 1.4), A = new Int32Array(m).fill(-1), B = new Int32Array(m), S = new Int8Array(m), V = new Float64Array(n), aire = new Float64Array(n), sens = new Float64Array(n), bord = new Float64Array(n);
    const arete = (a, b) => { if (a === b) return; const p = a < b ? a : b, g = a < b ? b : a; let h = Math.imul(p, 73856093) ^ Math.imul(g, 19349663); h = (h ^ h >>> 15) & m - 1; while (A[h] >= 0 && (A[h] !== p || B[h] !== g)) h = h + 1 & m - 1; A[h] = p; B[h] = g; S[h] += a < b ? 1 : -1; };
    for (let i = 0; i + 2 < I.length; i += 3) { if (!(i & 1023) && R.plein()) await R.souffle(); if (hors(i)) continue; const a = id[I[i]], b = id[I[i + 1]], c = id[I[i + 2]], r = chef(a); arete(a, b); arete(b, c); arete(c, a);
      const ax = P[a * 3], ay = P[a * 3 + 1], az = P[a * 3 + 2], ux = P[b * 3] - ax, uy = P[b * 3 + 1] - ay, uz = P[b * 3 + 2] - az, vx = P[c * 3] - ax, vy = P[c * 3 + 1] - ay, vz = P[c * 3 + 2] - az, x = uy * vz - uz * vy, y = uz * vx - ux * vz, z = ux * vy - uy * vx;
      V[r] += (ax - P[r * 3]) * x + (ay - P[r * 3 + 1]) * y + (az - P[r * 3 + 2]) * z; aire[r] += Math.hypot(x, y, z); if (N) for (const k of [I[i], I[i + 1], I[i + 2]]) sens[r] += x * N[k * 3] + y * N[k * 3 + 1] + z * N[k * 3 + 2]; }
    for (let h = 0; h < m; h++) { if (!(h & 8191) && R.plein()) await R.souffle(); if (A[h] < 0 || !S[h]) continue; const a = A[h] * 3, b = B[h] * 3; bord[chef(A[h])] += Math.hypot(P[a] - P[b], P[a + 1] - P[b + 1], P[a + 2] - P[b + 2]); }
    return v => { const r = chef(id[v]); return { dos: bord[r] * bord[r] > aire[r] * .06 || V[r] < aire[r] ** 1.5 * -1e-3, sens: sens[r] < 0 ? -1 : 1 }; };
  }

  /* ================= L'ÉCRITURE ================= */
  /* le texte s'écrit directement en octets, par lots : cent cinquante mille triangles font dix mégaoctets, une chaîne de cette taille doublerait la mémoire */
  function encre() { const lots = [], te = new TextEncoder(); let b = new Uint8Array(LOT), n = 0;
    const vide = () => { if (n) lots.push(b.subarray(0, n)); b = new Uint8Array(LOT); n = 0; };
    const E = { lots, vide, place() { if (n > LOT - 128) vide(); }, dit(s) { const o = te.encode(s); if (o.length > LOT - n) vide(); if (o.length > LOT) lots.push(o); else { b.set(o, n); n += o.length; } }, octet(c) { b[n++] = c; },
      entier(v) { if (v < 0) { b[n++] = 45; v = -v; } let d = v < 10 ? 1 : v < 100 ? 2 : v < 1e3 ? 3 : v < 1e4 ? 4 : v < 1e5 ? 5 : v < 1e6 ? 6 : v < 1e7 ? 7 : v < 1e8 ? 8 : v < 1e9 ? 9 : 10; for (let i = n + d - 1; i >= n; i--) { const r = v / 10 | 0; b[i] = 48 + v - r * 10; v = r; } n += d; },
      /* v en dix-millièmes : 12345 → 1.2345, zéros de fin retirés */
      dixmil(v) { if (v < 0) { b[n++] = 45; v = -v; } const e = v / 1e4 | 0; let f = v - e * 1e4; E.entier(e); if (!f) return; b[n++] = 46; for (let p = 1e3; f; p /= 10) { const c = f / p | 0; b[n++] = 48 + c; f -= c * p; } } };
    return E; }
  /* nom, auteur et titre viennent d'ailleurs : rien qui puisse fermer la chaîne et ajouter une ligne au fichier */
  const texte = s => '"' + String(s ?? '').replace(/[\u0000-\u001f\u007f"\\@<>]/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 300) + '"';

  /* ================= LES IMAGES ================= */
  /* la couleur est cuite dans l'image : l'aperçu d'Apple ne tient pas toujours compte d'un multiplicateur. 1 024 points au plus, 512 si l'objet en a beaucoup */
  const code = v => { v = borne(+v || 0, 0, 1); return Math.round(255 * (v <= .0031308 ? 12.92 * v : 1.055 * v ** (1 / 2.4) - .055)); };
  const bonne = i => !!i && (i.naturalWidth ?? i.width) > 0;
  /* un objet peint sommet par sommet : l'aperçu ignore ces couleurs. Chaque triangle prend la sienne dans une palette de 32 768 teintes, une image d'un point par teinte */
  function palette() { const c = document.createElement('canvas'), I = new ImageData(256, 128); c.width = 256; c.height = 128; for (let i = 0; i < 32768; i++) { I.data[i * 4] = (i >> 10) * 255 / 31; I.data[i * 4 + 1] = (i >> 5 & 31) * 255 / 31; I.data[i * 4 + 2] = (i & 31) * 255 / 31; I.data[i * 4 + 3] = 255; } c.getContext('2d').putImageData(I, 0, 0); return c; }
  /* c : la toile, de la page ou du Worker. alpha nul = image opaque, dont une transparence éventuelle ne veut rien dire : effacée sans perdre la couleur.
     Point par point : les mélanges de la toile teintent mal ce qui est à demi transparent */
  function cuit(c, img, { teinte: t, alpha, net }) { const plein = alpha == null, lit = plein && !net || alpha < 1 || !!t && t.some(v => v < 255), g = c.getContext('2d', { willReadFrequently: lit }), w = c.width, h = c.height; g.imageSmoothingQuality = 'high'; g.drawImage(img, 0, 0, w, h); if (!lit) return;
    const I = g.getImageData(0, 0, w, h), d = I.data, [r, v, b] = t || [255, 255, 255]; for (let i = 0; i < d.length; i += 4) { d[i] = d[i] * r / 255; d[i + 1] = d[i + 1] * v / 255; d[i + 2] = d[i + 2] * b / 255; d[i + 3] = plein ? 255 : d[i + 3] * alpha; } g.putImageData(I, 0, 0); }
  async function sort(c, ext) { const type = ext === 'png' ? 'image/png' : 'image/jpeg', b = c.convertToBlob ? await c.convertToBlob({ type, quality: .92 }) : await new Promise(ok => c.toBlob(ok, type, .92)); c.width = c.height = 0; if (!b) throw Error('image'); return new Uint8Array(await b.arrayBuffer()); }
  /* WebKit encode un PNG sur place, jusqu'à une demi-seconde : les images partent dans un Worker, et ne se font ici que s'il manque */
  function atelier() { let W = null, n = 0; const att = new Map(), mort = () => { W?.terminate(); W = null; att.forEach(f => f({})); att.clear(); };
    try { if (window.OffscreenCanvas) { const u = URL.createObjectURL(new Blob([`const cuit=${cuit};const sort=${sort};onmessage=async e=>{const{n,img,w,h,x}=e.data;try{const c=new OffscreenCanvas(w,h);cuit(c,img,x);const o=await sort(c,x.ext);postMessage({n,o},[o.buffer])}catch(k){postMessage({n})}finally{img.close()}}`], { type: 'text/javascript' })); W = new Worker(u); URL.revokeObjectURL(u); W.onmessage = e => { att.get(e.data.n)?.(e.data); att.delete(e.data.n); }; W.onerror = mort; } } catch (e) { W = null; }
    return { mort, async image(img, x, cote) { const w0 = img.naturalWidth ?? img.width, h0 = img.naturalHeight ?? img.height, r = Math.min(1, cote / Math.max(w0, h0)), w = Math.max(1, Math.round(w0 * r)), h = Math.max(1, Math.round(h0 * r)); x = { teinte: x.teinte, alpha: x.alpha, net: x.net, ext: x.png || x.alpha != null ? 'png' : 'jpg' };
      if (W && img instanceof ImageBitmap) { const o = (await new Promise(ok => { const k = n++; att.set(k, ok); try { W.postMessage({ n: k, img, w, h, x }); } catch (e) { att.delete(k); ok({}); } })).o; if (o) return { ext: x.ext, octets: o }; }
      const c = document.createElement('canvas'); c.width = w; c.height = h; cuit(c, img, x); return { ext: x.ext, octets: await sort(c, x.ext) }; } }; }

  /* ================= L'ARCHIVE ================= */
  const CRC = new Uint32Array(256).map((_, i) => { for (let k = 0; k < 8; k++) i = i & 1 ? 0xedb88320 ^ i >>> 1 : i >>> 1; return i; });
  /* un zip sans compression, où chaque fichier commence à un multiple de 64 octets : c'est ce que demande le format USDZ */
  async function archive(L, R) { const te = new TextEncoder(), B = [], D = []; let o = 0, tailleD = 0; const pose = a => { B.push(a); o += a.length; };
    for (const f of L) { const nom = te.encode(f.nom); let crc = -1, poids = 0; for (const lot of f.lots) { for (let i = 0; i < lot.length;) { const z = Math.min(lot.length, i + 65536); for (; i < z; i++) crc = CRC[(crc ^ lot[i]) & 255] ^ crc >>> 8; if (R.plein()) await R.souffle(); } poids += lot.length; } crc = ~crc >>> 0;
      let vide = (64 - (o + 30 + nom.length) % 64) % 64; if (vide && vide < 4) vide += 64;
      const tete = (sig, central) => { const h = new DataView(new ArrayBuffer(central ? 46 : 30)), d = central ? 2 : 0; h.setUint32(0, sig, true); if (central) h.setUint16(4, 20, true); h.setUint16(4 + d, 20, true); h.setUint16(12 + d, 0x5c21, true); // 1er janvier 2026 : même objet, même fichier
        h.setUint32(14 + d, crc, true); h.setUint32(18 + d, poids, true); h.setUint32(22 + d, poids, true); h.setUint16(26 + d, nom.length, true); if (central) h.setUint32(42, o, true); else h.setUint16(28, vide, true); return new Uint8Array(h.buffer); };
      D.push(tete(0x02014b50, true), nom); tailleD += 46 + nom.length; pose(tete(0x04034b50, false)); pose(nom); if (vide) { const e = new Uint8Array(vide); new DataView(e.buffer).setUint16(0, 0x1986, true); new DataView(e.buffer).setUint16(2, vide - 4, true); pose(e); } for (const lot of f.lots) pose(lot); }
    const fin = new DataView(new ArrayBuffer(22)); fin.setUint32(0, 0x06054b50, true); fin.setUint16(8, L.length, true); fin.setUint16(10, L.length, true); fin.setUint32(12, tailleD, true); fin.setUint32(16, o, true); return new Blob([...B, ...D, new Uint8Array(fin.buffer)], { type: TYPE }); }

  /* ================= LE FICHIER ================= */
  async function usdz(M, o = {}) {
    const R = rythme(o.signal), min = [Infinity, Infinity, Infinity], max = [-Infinity, -Infinity, -Infinity], L = [];
    /* 1. la boîte des points vraiment utilisés : des pièces partagent parfois un même grand tableau de points */
    for (const p of M.pieces) { const P = p.positions, I = p.indices, n = P.length / 3, vu = new Uint8Array(n); let tri = 0;
      for (let i = 0; i + 2 < I.length; i += 3) { if (!(i & 1023) && R.plein()) await R.souffle(); const a = I[i], b = I[i + 1], c = I[i + 2]; if (a >= n || b >= n || c >= n || a === b || b === c || a === c) continue; vu[a] = vu[b] = vu[c] = 1; tri++; }
      for (let v = 0; v < n; v++) if (vu[v]) for (let k = 0; k < 3; k++) { const x = P[v * 3 + k]; if (x < min[k]) min[k] = x; if (x > max[k]) max[k] = x; }
      if (tri) L.push({ p, vu, tri }); }
    const dims = max.map((v, i) => v - min[i]), grand = Math.max(...dims); if (!L.length || !(grand > 0) || !isFinite(grand)) throw Error('objet vide');
    /* la boîte une fois redressée : c'est elle qui touche le sol, et qui donne la taille */
    const droit = !o.pose?.some(v => +v), Rot = tourne(o.pose), bas0 = droit ? [0, 0, 0] : [Infinity, Infinity, Infinity], haut0 = droit ? dims : [-Infinity, -Infinity, -Infinity];
    if (!droit) for (const { p, vu } of L) { const P = p.positions; for (let v = 0; v < vu.length; v++) { if (!(v & 1023) && R.plein()) await R.souffle(); if (vu[v]) for (let c = 0; c < 3; c++) { const e = Rot[c][0] * (P[v * 3] - min[0]) + Rot[c][1] * (P[v * 3 + 1] - min[1]) + Rot[c][2] * (P[v * 3 + 2] - min[2]); if (e < bas0[c]) bas0[c] = e; if (e > haut0[c]) haut0[c] = e; } } }
    const vues = haut0.map((v, i) => v - bas0[i]), ech = echelle(vues, { taille: o.taille ?? M.taille, max: o.max }), { k } = ech, pas = grand / GRILLE, borneK = dims.map(d => Math.round(d / pas)), q = (x, i) => { const v = Math.round((x - min[i]) / pas); return v > 0 ? v < borneK[i] ? v : borneK[i] : 0; };

    /* 2. les matières. Même matière = un seul maillage, moins lourd à dessiner ; une pièce transparente reste à part, pour que l'aperçu les trie de l'arrière vers l'avant */
    const images = new Map(), G = new Map(), num = new Map(); let clairs = 0, teintes = null; const no = i => { if (!num.has(i)) num.set(i, num.size); return num.get(i); };
    for (const x of L) { const m = x.p.matiere || {}, uv = x.p.uv?.length >= x.p.positions.length / 3 * 2 ? x.p.uv : null, im = c => uv && !(x.p.couleurs?.length && !bonne(m.image)) && bonne(m[c]) ? m[c] : null, verre = !!m.verre, C = (m.couleur || [.6, .6, .6]).map(v => borne(+v || 0, 0, 1)), Em = (m.emission || [0, 0, 0]).map(v => borne(+v || 0, 0, 1));
      const base = im('image'), alpha = verre ? Math.min(m.alpha ?? 1, .28) : borne(m.alpha ?? 1, 0, 1), peint = !base && x.p.couleurs?.length === x.p.positions.length, mode = base && !verre ? m.masque ? 'masque' : m.fondu ? 'fondu' : null : null, clair = alpha < .996 || mode === 'fondu'; if (alpha <= .004) continue;
      const metal = verre ? 0 : borne(m.metal ?? 0, 0, 1), rug = borne(m.rugosite ?? .6, .02, 1), mr = im('imageMR'), nor = im('imageNormale'), lum = Em.some(v => v) ? im('imageEmission') : null;
      const tient = (img, r) => { const c = no(img) + '|' + r.role + '|' + (r.teinte || '') + '|' + (r.alpha ?? ''); if (!images.has(c)) images.set(c, { img, ...r, nom: 'i' + images.size }); return c; };
      const mat = { C, Em, alpha, metal, rug, verre, seuil: mode === 'masque' ? borne(+m.masque || .5, .02, .98) : 0, vernis: borne(+m.vernis || 0, 0, 1), peint, base: peint ? tient(teintes ||= palette(), { role: 'p', alpha: null, png: true, net: true }) : base && tient(base, { role: 'c', teinte: C.map(code), alpha: mode ? alpha : null }), aImage: !!mode, mr: mr && !verre && tient(mr, { role: 'm', teinte: [255, Math.round(rug * 255), Math.round(metal * 255)], alpha: null, png: true }), nor: nor && tient(nor, { role: 'n', alpha: null, png: true, net: true }), lum: lum && tient(lum, { role: 'e', teinte: Em.map(code), alpha: null }) };
      const cle = JSON.stringify(mat) + (clair && ++clairs < 40 ? '|' + clairs : ''); if (!G.has(cle)) G.set(cle, { mat, l: [], uv: !!(mat.base || mat.mr || mat.nor || mat.lum) }); const g = G.get(cle); g.l.push(x); if (R.plein()) await R.souffle(); }
    if (!G.size) throw Error('objet invisible');

    /* 3. les points : numéros serrés, puis l'envers des coques ouvertes */
    for (const g of G.values()) for (const x of g.l) { const { positions: P, indices: I } = x.p, n = P.length / 3, rang = new Int32Array(n); let c = 0; for (let v = 0; v < n; v++) rang[v] = x.vu[v] ? c++ : -1; x.rang = rang; x.n = c; x.d = x.envers = 0;
      if (x.p.matiere?.double) { const E = await envers(P, x.p.normales, I, q, R), dos = new Int32Array(n).fill(-1), sens = new Int8Array(n).fill(1); for (let v = 0; v < n; v++) if (x.vu[v]) { const e = E(v); sens[v] = e.sens; if (e.dos) dos[v] = x.d++; } x.sens = sens; if (x.d) { x.dos = dos; for (let i = 0; i + 2 < I.length; i += 3) if (bon(I, i, n) && dos[I[i]] >= 0) x.envers++; } } if (R.plein()) await R.souffle(); }
    /* un objet énorme ferait tomber l'aperçu : on renonce d'abord aux envers les plus lourds */
    let total = L.reduce((n, x) => n + x.tri + (x.envers || 0), 0); for (const x of [...L].sort((a, b) => (b.envers || 0) - (a.envers || 0))) if (total > PLAFOND && x.dos) { total -= x.envers; x.dos = null; x.d = 0; }

    /* 4. les images, avant le texte : leur extension dépend de ce qu'elles contiennent */
    const cote = images.size > 16 ? COTE / 2 : COTE, At = images.size ? atelier() : null; try { for (const x of images.values()) { Object.assign(x, await At.image(x.img, x, cote)); x.fichier = `images/${x.nom}.${x.ext}`; await R.souffle(); } } finally { At?.mort(); }

    /* 5. le texte. Les points sont des entiers ; l'échelle qui en refait des mètres est dans la transformation, une seule fois */
    const T = encre(), cr = o.credit || {}, W = T.octet, sig = [['creator', 'Oryn'], ['nom', cr.nom], ['auteur', cr.auteur], ['licence', cr.licence], ['page', cr.page]].filter(x => x[1]);
    T.dit(`#usda 1.0\n(\n    customLayerData = {\n${sig.map(([c, v]) => `        string ${c} = ${texte(v)}\n`).join('')}    }\n    defaultPrim = "Objet"\n    metersPerUnit = 1\n    upAxis = "Y"\n)\n\ndef Xform "Objet" (\n    kind = "component"\n)\n{\n    def Xform "Forme"\n    {\n        double3 xformOp:translate = (${f7(-(bas0[0] + haut0[0]) * k / 2)}, ${f7(-bas0[1] * k)}, ${f7(-(bas0[2] + haut0[2]) * k / 2)})\n${droit ? '' : `        float3 xformOp:rotateXYZ = (${o.pose.slice(0, 3).map(f4)})\n`}        float3 xformOp:scale = (${f7(pas * k)}, ${f7(pas * k)}, ${f7(pas * k)})\n        uniform token[] xformOpOrder = ["xformOp:translate", ${droit ? '' : '"xformOp:rotateXYZ", '}"xformOp:scale"]\n`);
    const unite = v => { T.dixmil(Math.round(borne(v, -1, 1) * 1e3) * 10); }, st = v => { T.dixmil(Math.round(borne(+v || 0, -9999, 9999) * 1e4)); }; let g0 = 0;
    for (const g of G.values()) { const id = g0++, bas = [Infinity, Infinity, Infinity], haut = [-Infinity, -Infinity, -Infinity]; g.id = id;
      T.dit(`\n        def Mesh "m${id}" (\n            prepend apiSchemas = ["MaterialBindingAPI"]\n        )\n        {\n            rel material:binding = </Objet/Matieres/m${id}>\n            uniform token subdivisionScheme = "none"\n            point3f[] points = [`);
      /* chaque pièce, puis son envers : la même liste de points, écrite une seconde fois */
      const points = async f => { let un = true; for (const x of g.l) for (const r of x.dos ? [x.rang, x.dos] : [x.rang]) for (let v = 0; v < r.length; v++) { if (r[v] < 0) continue; if (!(v & 511) && R.plein()) await R.souffle(); T.place(); if (!un) W(44); un = false; W(40); f(x.p, v, (x.sens ? x.sens[v] : 1) * (r === x.dos ? -1 : 1)); W(41); } };
      await points((p, v) => { for (let c = 0; c < 3; c++) { const e = q(p.positions[v * 3 + c], c); if (e < bas[c]) bas[c] = e; if (e > haut[c]) haut[c] = e; if (c) W(44); T.entier(e); } });
      T.dit(`]\n            float3[] extent = [(${bas}), (${haut})]\n`);
      if (g.l.every(x => x.p.normales?.length === x.p.positions.length)) { T.dit('            normal3f[] normals = ['); await points((p, v, sens) => { const N = p.normales; let a = N[v * 3], b = N[v * 3 + 1], c = N[v * 3 + 2], l = Math.hypot(a, b, c); if (!(l > 1e-6) || !isFinite(l)) { a = c = 0; b = l = 1; } l *= sens; unite(a / l); W(44); unite(b / l); W(44); unite(c / l); }); T.dit('] (\n                interpolation = "vertex"\n            )\n'); }
      /* l'origine d'une image est en haut à gauche dans un GLB, en bas à gauche ici */
      if (g.uv && !g.mat.peint) { T.dit('            texCoord2f[] primvars:st = ['); await points((p, v) => { st(p.uv[v * 2]); W(44); st(1 - p.uv[v * 2 + 1]); }); T.dit('] (\n                interpolation = "vertex"\n            )\n'); }
      const faces = async f => { let d = 0, un = true; for (const x of g.l) { const I = x.p.indices, n = x.rang.length; for (const r of x.dos ? [x.rang, x.dos] : [x.rang]) { const dos = r === x.dos; for (let i = 0; i + 2 < I.length; i += 3) { if (!(i & 1023) && R.plein()) await R.souffle(); if (!bon(I, i, n) || r[I[i]] < 0) continue; T.place(); if (!un) W(44); un = false; f(r, I, i, d, dos, x.p); } d += dos ? x.d : x.n; } } };
      T.dit('            int[] faceVertexCounts = ['); await faces(() => W(51)); T.dit(']\n            int[] faceVertexIndices = ['); await faces((r, I, i, d, dos) => { T.entier(d + r[I[i]]); W(44); T.entier(d + r[I[dos ? i + 2 : i + 1]]); W(44); T.entier(d + r[I[dos ? i + 1 : i + 2]]); }); T.dit(']\n');
      if (g.mat.peint) { const [a, b, c] = g.mat.C, s5 = (K, i, e, m) => code((K[i[0] * 3 + e] + K[i[1] * 3 + e] + K[i[2] * 3 + e]) / 3 * m) * 31 / 255 + .5 | 0; T.dit('            texCoord2f[] primvars:st = ['); await faces((r, I, i, d, dos, p) => { const K = p.couleurs, t = [I[i], I[i + 1], I[i + 2]], n = s5(K, t, 0, a) << 10 | s5(K, t, 1, b) << 5 | s5(K, t, 2, c), u = ((n & 255) + .5) / 256, v = 1 - ((n >> 8) + .5) / 128; for (let k = 0; k < 3; k++) { if (k) W(44); W(40); st(u); W(44); st(v); W(41); } }); T.dit('] (\n                interpolation = "faceVarying"\n            )\n'); }
      T.dit('        }\n'); }
    T.dit('    }\n\n    def Scope "Matieres"\n    {\n'); for (const g of G.values()) T.dit(matiere(g, images)); T.dit('    }\n}\n'); T.vide();
    const blob = await archive([{ nom: 'objet.usda', lots: T.lots }, ...[...images.values()].map(x => ({ nom: x.fichier, lots: [x.octets] }))], R); blob.mesure = mesures(vues, ech); return blob;
  }
  const bon = (I, i, n) => { const a = I[i], b = I[i + 1], c = I[i + 2]; return a < n && b < n && c < n && a !== b && b !== c && a !== c; };

  function matiere({ id, mat: m, uv }, images) { const ici = `/Objet/Matieres/m${id}`, S = [], N = []; const c3 = v => `(${v.map(f4)})`;
    const prise = (cle, nom, sortie, brut, plus = '') => { const x = images.get(cle); if (!N.some(n => n.nom === nom)) N.push({ nom, t: `            def Shader "${nom}"\n            {\n                uniform token info:id = "UsdUVTexture"\n                asset inputs:file = @${x.fichier}@\n                float2 inputs:st.connect = <${ici}/st.outputs:result>\n                token inputs:sourceColorSpace = "${brut ? 'raw' : 'sRGB'}"\n                token inputs:wrapS = "repeat"\n                token inputs:wrapT = "repeat"\n${plus}                float3 outputs:rgb\n                float outputs:r\n                float outputs:g\n                float outputs:b\n                float outputs:a\n            }\n` }); return `.connect = <${ici}/${nom}.outputs:${sortie}>`; };
    S.push('color3f inputs:diffuseColor' + (m.base ? prise(m.base, 'couleur', 'rgb') : ' = ' + c3(m.C)));
    S.push('float inputs:metallic' + (m.mr ? prise(m.mr, 'metal', 'b', true) : ' = ' + f4(m.metal)), 'float inputs:roughness' + (m.mr ? prise(m.mr, 'metal', 'g', true) : ' = ' + f4(m.rug)));
    if (m.nor) S.push('normal3f inputs:normal' + prise(m.nor, 'relief', 'rgb', true, '                float4 inputs:scale = (2, 2, 2, 1)\n                float4 inputs:bias = (-1, -1, -1, 0)\n'));
    if (m.lum) S.push('color3f inputs:emissiveColor' + prise(m.lum, 'lueur', 'rgb')); else if (m.Em.some(v => v)) S.push('color3f inputs:emissiveColor = ' + c3(m.Em));
    if (m.aImage) S.push('float inputs:opacity' + prise(m.base, 'couleur', 'a')); else if (m.alpha < 1) S.push('float inputs:opacity = ' + f4(m.alpha)); if (m.seuil) S.push('float inputs:opacityThreshold = ' + f4(m.seuil)); if (m.vernis) S.push('float inputs:clearcoat = ' + f4(m.vernis), 'float inputs:clearcoatRoughness = 0.05'); if (m.verre) S.push('float inputs:ior = 1.5');
    return `        def Material "m${id}"\n        {\n            token outputs:surface.connect = <${ici}/surface.outputs:surface>\n\n            def Shader "surface"\n            {\n                uniform token info:id = "UsdPreviewSurface"\n${S.map(s => '                ' + s + '\n').join('')}                int inputs:useSpecularWorkflow = 0\n                token outputs:surface\n            }\n` + (uv ? `            def Shader "st"\n            {\n                uniform token info:id = "UsdPrimvarReader_float2"\n                string inputs:varname = "st"\n                float2 outputs:result\n            }\n` : '') + N.map(n => n.t).join('') + '        }\n'; }

  /* ================= L'OUVERTURE ================= */
  /* la seule question fiable : le navigateur connaît-il rel="ar" ? Vrai dans Safari et dans l'app installée, faux dans Chrome, sur un ordinateur, sur Android et en mode Isolement */
  const possible = () => { try { return document.createElement('a').relList.supports('ar') === true; } catch (e) { return false; } };
  const nom = t => (String(t || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/œ/gi, 'oe').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 40).replace(/-$/, '') || 'objet') + '.usdz';
  function lien(blob, titre, { image, texte: t } = {}) { if (!possible() || !blob) return null; const L = [], adresse = b => { const u = URL.createObjectURL(b); L.push(u); return u; }, a = document.createElement('a'), i = new Image(); a.rel = 'ar';
    /* le fichier pèse des mégaoctets : son adresse est rendue avec le lien. WebKit garde le sien le temps de l'aperçu */
    a.rend = () => { L.splice(0).forEach(u => URL.revokeObjectURL(u)); a.remove(); }; a.href = adresse(blob.type === TYPE ? blob : new Blob([blob], { type: TYPE })); a.setAttribute('aria-label', `Voir ${titre || 'l’objet'} en réalité augmentée`);
    i.alt = ''; i.src = image ? adresse(image) : PIXEL; a.append(i); if (t) { const s = document.createElement('span'); s.textContent = t; a.append(s); } return a; }
  let cache = null;
  function ouvre(blob, titre) { if (!possible() || !blob) return null; if (navigator.userActivation && !navigator.userActivation.isActive) return 'toucher'; cache?.rend(); const a = lien(blob, titre); if (!a) return cache = null;
    /* l'aperçu grandit depuis l'image : elle est posée, invisible, au milieu de l'écran */
    a.style.cssText = 'position:fixed;left:50%;top:50%;width:1px;height:1px;opacity:0;pointer-events:none'; a.tabIndex = -1; a.setAttribute('aria-hidden', 'true'); document.body.append(cache = a); a.click(); return 'ar'; }
  async function enregistre(blob, titre) { if (!blob) return null; const f = new File([blob], nom(titre), { type: TYPE });
    if (navigator.canShare?.({ files: [f] })) try { await navigator.share({ files: [f] }); return 'partage'; } catch (e) { if (e.name === 'AbortError') return 'annule'; }
    if (navigator.standalone === true || matchMedia('(display-mode: standalone)').matches && /iPhone|iPad|Macintosh/.test(navigator.userAgent) && navigator.maxTouchPoints > 1) return null;
    const a = document.createElement('a'), u = URL.createObjectURL(blob); a.href = u; a.download = f.name; a.click(); setTimeout(() => URL.revokeObjectURL(u), 6e4); return 'fichier'; }

  return { possible, mesure, usdz, lien, ouvre, enregistre, nom };
})();
