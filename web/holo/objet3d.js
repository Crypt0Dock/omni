/* L'OBJET EN 3D : ce que Virgile montre quand on lui dit « montre-moi un stylo en 3D ». WebGL 2, sans bibliothèque. Un seul objet à la fois, sur une toile transparente posée devant la page.
   Trois parties : le LECTEUR (un fichier GLB devient des pièces), le STUDIO (lumière, matières, ombre, trait), la MAIN (gestes, cadence, API).

   M = OrynObjet3D(toile, { app, K })          null sans WebGL 2
     await M.glb(ArrayBuffer) → maillage        erreur propre { code: 'abime' | 'lourd' | 'vide' | 'format' | 'lent' } ; le fichier est lu dans un Worker, la page ne fige pas
     M.pose(maillage, { matiere: 'reel' | 'holo' | 'fil', entree: true, pose: [rx, ry, rz] en degrés, lacet, tangage })
     M.ajoute(piece)                            une pièce arrive (construction). Sans maillage posé, elle commence l'objet
     M.rendu('reel' | 'holo' | 'fil')  M.matiere('or' | 'chrome' | 'cuivre' | 'verre' | 'bois' | null)  M.teinte([r, g, b] | null, id?)
     M.eclate(0 à 1) → nombre de morceaux       1 = l'objet est d'un seul bloc, rien à écarter
     M.tourne(dx, dy)  M.auto(oui)  M.face('devant' | 'derriere' | 'gauche' | 'droite' | 'dessus' | 'dessous')  M.zoom(facteur)  M.recadre()
     M.vise(id | null)  M.isole([ids] | null) : ces pièces seules, au centre et en grand  M.anime(oui) → bouge-t-il ?  M.maillage()  M.infos()  await M.image() → Blob PNG
     M.quand(f) : { t: 'pret' } l'objet est entré, { t: 'piece', id, nom } au toucher (id null : à côté), { t: 'geste' } au premier mouvement du doigt, { t: 'perdu' } la carte graphique a lâché
     M.etiquettes(f) : après chaque image, f([{ id, nom, x, y, vu, cote }]) en pixels de la toile, pour les pièces nommées
     M.montre()  M.cache()  M.retire()

   Le maillage est celui du cahier ({ pieces, boite, triangles }). En plus, facultatifs : piece.couleurs (3 par sommet, linéaire), piece.groupe (les pièces d'un même groupe bougent ensemble),
   piece.sort (de combien elle s'écarte), matiere.masque (seuil de découpe), matiere.fondu (transparence dans l'image), matiere.cuit (la lumière est déjà peinte dans l'image : photo d'un objet réel).

   Une image, dans cet ordre : ombre du studio, profondeur (pour les creux), sol, matière ou trait, verre, puis les bords fondus. Au repos, les images s'ajoutent les unes aux autres
   (24 lumières et 24 décalages d'un dixième de pixel) : l'ombre devient douce, les bords parfaits, puis plus rien n'est calculé. */
{
/* ================= LE LECTEUR =================
   Une fonction pure, sans page ni toile : son texte est aussi celui du Worker. Le fichier vient d'un inconnu : chaque nombre est vérifié avant de servir d'adresse. */
const LECTEUR = () => {
  const ERR = (code, m) => Object.assign(new Error(m || code), { code }), { min, max, abs, hypot, floor, round, sqrt } = Math;
  const TAILLES = { SCALAR: 1, VEC2: 2, VEC3: 3, VEC4: 4, MAT2: 4, MAT3: 9, MAT4: 16 };
  const GENRE = { 5120: [Int8Array, 'getInt8', 127], 5121: [Uint8Array, 'getUint8', 255], 5122: [Int16Array, 'getInt16', 32767], 5123: [Uint16Array, 'getUint16', 65535], 5125: [Uint32Array, 'getUint32', 4294967295], 5126: [Float32Array, 'getFloat32', 1] };
  const LIMITE = { triangles: 1.6e6, noeuds: 30000, octets: 96e6, cote: 12000 };

  /* ---------- matrices 4 × 4, en colonnes ---------- */
  const ID = [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1];
  const mul = (a, b) => { const o = new Array(16); for (let i = 0; i < 4; i++) for (let j = 0; j < 4; j++) o[i * 4 + j] = a[j] * b[i * 4] + a[4 + j] * b[i * 4 + 1] + a[8 + j] * b[i * 4 + 2] + a[12 + j] * b[i * 4 + 3]; return o; };
  const trs = (t, q, s) => { const [x, y, z, w] = q, [a, b, c] = s; return [(1 - 2 * (y * y + z * z)) * a, 2 * (x * y + z * w) * a, 2 * (x * z - y * w) * a, 0, 2 * (x * y - z * w) * b, (1 - 2 * (x * x + z * z)) * b, 2 * (y * z + x * w) * b, 0, 2 * (x * z + y * w) * c, 2 * (y * z - x * w) * c, (1 - 2 * (x * x + y * y)) * c, 0, t[0], t[1], t[2], 1]; };
  const det3 = m => m[0] * (m[5] * m[10] - m[9] * m[6]) - m[4] * (m[1] * m[10] - m[9] * m[2]) + m[8] * (m[1] * m[6] - m[5] * m[2]);
  /* la transposée de l'inverse, pour les normales (au facteur près) */
  const cof = m => [m[5] * m[10] - m[6] * m[9], m[6] * m[8] - m[4] * m[10], m[4] * m[9] - m[5] * m[8], m[2] * m[9] - m[1] * m[10], m[0] * m[10] - m[2] * m[8], m[1] * m[8] - m[0] * m[9], m[1] * m[6] - m[2] * m[5], m[2] * m[4] - m[0] * m[6], m[0] * m[5] - m[1] * m[4]];
  const nombre = (v, d) => typeof v === 'number' && isFinite(v) ? v : d, borne = (v, a, b) => max(a, min(b, v)), liste = v => Array.isArray(v) ? v : [];
  const vec = (v, d) => Array.isArray(v) && v.length >= d.length && v.every(x => typeof x === 'number' && isFinite(x)) ? v : d;

  /* ---------- le conteneur ---------- */
  function ouvre(buf) {
    if (!(buf instanceof ArrayBuffer) || buf.byteLength < 28) throw ERR('abime', 'fichier vide ou coupé'); if (buf.byteLength > LIMITE.octets) throw ERR('lourd', 'fichier trop lourd');
    const d = new DataView(buf); if (d.getUint32(0, true) !== 0x46546C67) throw ERR('format', 'ce n’est pas un GLB'); if (d.getUint32(4, true) !== 2) throw ERR('format', 'version de glTF non prise en charge');
    let o = 12, json = null, bin = null; while (o + 8 <= buf.byteLength) { const n = d.getUint32(o, true), t = d.getUint32(o + 4, true); o += 8; if (n > buf.byteLength - o) { if (t === 0x4E4F534A || !json) throw ERR('abime', 'fichier coupé'); throw ERR('abime', 'données coupées'); }
      if (t === 0x4E4F534A && !json) json = new Uint8Array(buf, o, n); else if (t === 0x004E4942 && !bin) bin = { o, n }; o += n + (4 - n % 4) % 4; }
    if (!json) throw ERR('abime', 'description absente'); let j; try { j = JSON.parse(new TextDecoder().decode(json)); } catch { throw ERR('abime', 'description illisible'); } if (!j || typeof j !== 'object' || Array.isArray(j)) throw ERR('abime', 'description illisible');
    for (const x of liste(j.extensionsRequired)) if (/draco|meshopt|basisu/i.test(x) && !/basisu/i.test(x)) throw ERR('format', 'géométrie compressée : ' + String(x).slice(0, 40));
    /* un GLB n'a qu'un bloc binaire ; un autre tampon ne peut venir que d'une adresse « data: », jamais du réseau */
    const T = liste(j.buffers).map((b, i) => { if (typeof b?.uri === 'string') { const m = /^data:[^,]*;base64,(.*)$/s.exec(b.uri); if (!m) return null; try { const s = atob(m[1]), u = new Uint8Array(s.length); for (let k = 0; k < s.length; k++) u[k] = s.charCodeAt(k); return { b: u.buffer, o: 0, n: u.length }; } catch { return null; } } return i === 0 && bin ? { b: buf, o: bin.o, n: bin.n } : null; });
    return { j, T };
  }
  const vueDe = (g, i) => { const v = g.j.bufferViews?.[i], t = v && g.T[v.buffer]; if (!t) throw ERR('abime', 'bloc absent'); const o = nombre(v.byteOffset, 0), n = nombre(v.byteLength, -1); if (o < 0 || n < 0 || o + n > t.n) throw ERR('abime', 'bloc hors du fichier'); return { b: t.b, o: t.o + o, n, pas: nombre(v.byteStride, 0) }; };
  /* un accesseur devient un tableau serré : tous les types, normalisés, entrelacés, creux */
  function acces(g, i, brut) {
    const a = g.j.accessors?.[i]; if (!a) throw ERR('abime', 'accesseur absent'); const c = TAILLES[a.type], G = GENRE[a.componentType], n = a.count; if (!c || !G || !Number.isInteger(n) || n < 0 || n > 6e6) throw ERR('abime', 'accesseur faux');
    const [T, lit, plein] = G, oc = T.BYTES_PER_ELEMENT, O = brut ? T : Float32Array; let o;
    const tire = (vi, de, nb, comp, Tt, li, sort, k) => { const v = vueDe(g, vi), ot = Tt.BYTES_PER_ELEMENT, pas = v.pas || ot * comp; if (pas < 0 || de < 0 || nb && de + (nb - 1) * pas + ot * comp > v.n) throw ERR('abime', 'accesseur hors du bloc');
      const p0 = v.o + de; if (pas === ot * comp && p0 % ot === 0) { const src = new Tt(v.b, p0, nb * comp); if (k === 1 && sort instanceof Tt) sort.set(src); else for (let q = 0; q < src.length; q++) sort[q] = src[q] * k; return sort; }
      const d = new DataView(v.b); for (let e = 0; e < nb; e++) for (let q = 0; q < comp; q++) sort[e * comp + q] = d[li](p0 + e * pas + q * ot, true) * k; return sort; };
    const k = a.normalized && !brut ? 1 / plein : 1; o = new O(n * c); if (a.bufferView != null) tire(a.bufferView, nombre(a.byteOffset, 0), n, c, T, lit, o, k);
    if (a.normalized && !brut && plein !== 255 && plein !== 65535) for (let q = 0; q < o.length; q++) if (o[q] < -1) o[q] = -1;
    if (a.sparse) { const s = a.sparse, m = s.count, Gi = GENRE[s.indices?.componentType]; if (!Number.isInteger(m) || m < 0 || m > n || !Gi) throw ERR('abime', 'accesseur creux faux');
      const id = tire(s.indices.bufferView, nombre(s.indices.byteOffset, 0), m, 1, Gi[0], Gi[1], new Uint32Array(m), 1), va = tire(s.values.bufferView, nombre(s.values.byteOffset, 0), m, c, T, lit, new O(m * c), k); for (let e = 0; e < m; e++) { if (id[e] >= n) throw ERR('abime', 'accesseur creux faux'); for (let q = 0; q < c; q++) o[id[e] * c + q] = va[e * c + q]; } }
    return o;
  }

  /* ---------- les noms ----------
     Une pièce n'a de nom que s'il veut dire quelque chose. Les fichiers sont en anglais : on ne garde que ce que l'on sait dire en français, et rien d'autre (un inconnu a pu écrire n'importe quoi). */
  /* seulement des mots qui n'ont qu'un sens : « head », « hand », « leg » ou « trunk » changent d'un objet à l'autre (un phare s'est appelé « Tête »). Dans le doute, pas de nom */
  const MOTS = Object.fromEntries('wheel:Roue|tire:Pneu|tyre:Pneu|rim:Jante|spoke:Rayons|hub:Moyeu|axle:Essieu|body:Corps|frame:Cadre|chassis:Châssis|engine:Moteur|motor:Moteur|door:Porte|window:Vitre|windshield:Pare-brise|windscreen:Pare-brise|bumper:Pare-chocs|headlight:Phare|headlamp:Phare|taillight:Feu arrière|lamp:Lampe|bulb:Ampoule|filament:Filament|mirror:Miroir|seat:Siège|saddle:Selle|pedal:Pédale|chain:Chaîne|handlebar:Guidon|brake:Frein|exhaust:Échappement|muffler:Silencieux|gearbox:Boîte de vitesses|gear:Engrenage|cog:Engrenage|piston:Piston|cylinder head:Culasse|crankshaft:Vilebrequin|propeller:Hélice|rotor:Rotor|wing:Aile|tail:Queue|fuselage:Fuselage|cockpit:Cockpit|cabin:Cabine|hull:Coque|mast:Mât|sail:Voile|anchor:Ancre|rudder:Gouvernail|steering wheel:Volant|dashboard:Tableau de bord|grille:Calandre|fender:Garde-boue|roof:Toit|wall:Mur|chimney:Cheminée|stairs:Escalier|foot:Pied|feet:Pieds|armrest:Accoudoir|backrest:Dossier|cushion:Coussin|pillow:Coussin|drawer:Tiroir|shelf:Étagère|table top:Plateau|tabletop:Plateau|base:Socle|stand:Pied|pedestal:Socle|handle:Poignée|knob:Bouton|button:Bouton|buttons:Boutons|keyboard:Clavier|switch:Interrupteur|lever:Levier|crank:Manivelle|hinge:Charnière|screw:Vis|screws:Vis|bolt:Boulon|spring:Ressort|pipe:Tuyau|tube:Tube|hose:Tuyau|cable:Câble|wire:Fil|cord:Cordon|lid:Couvercle|cork:Bouchon|stopper:Bouchon|spout:Bec|label:Étiquette|bottle:Bouteille|glass:Verre|buckle:Boucle|dial:Cadran|bezel:Lunette|hour hand:Aiguille des heures|minute hand:Aiguille des minutes|second hand:Trotteuse|screen:Écran|display:Écran|antenna:Antenne|speaker:Haut-parleur|microphone:Micro|battery:Batterie|viewfinder:Viseur|flash:Flash|tripod:Trépied|strings:Cordes|fretboard:Touche|fingerboard:Touche|fret:Frettes|frets:Frettes|headstock:Tête|tuning peg:Mécaniques|tuning head:Mécaniques|tuner:Mécaniques|pickguard:Plaque de protection|chin rest:Mentonnière|chinrest:Mentonnière|soundhole:Rosace|mouthpiece:Embouchure|hammer:Marteau|sole:Semelle|insole:Semelle intérieure|lace:Lacets|laces:Lacets|shoelace:Lacets|heel:Talon|zipper:Fermeture éclair|pocket:Poche|brim:Bord|visor:Visière|stem:Tige|leaf:Feuille|leaves:Feuilles|leafs:Feuilles|petal:Pétale|petals:Pétales|stamen:Étamines|flower:Fleur|flowers:Fleurs|branch:Branche|roots:Racines|soil:Terre|pot:Pot|vase:Vase|eye:Œil|eyes:Yeux|ear:Oreille|ears:Oreilles|nose:Nez|mouth:Bouche|teeth:Dents|tooth:Dent|beak:Bec|feather:Plumes|paw:Patte|mane:Crinière|nib:Plume|clip:Agrafe|tip:Pointe|ink:Encre|eraser:Gomme|hilt:Garde|pommel:Pommeau|sheath:Fourreau|turntable:Plateau|tonearm:Bras de lecture|tone arm:Bras de lecture|vinyl:Disque|balloon:Ballon|rope:Corde|ropes:Cordes|flame:Flamme|candle:Bougie|wick:Mèche|lampshade:Abat-jour|gem:Pierre|diamond:Diamant|ring:Anneau|pendulum:Balancier|eyepiece:Oculaire|objective:Objectif|arrow:Flèche|globe:Globe|bun:Pain|cheese:Fromage|lettuce:Salade|tomato:Tomate|meat:Viande|patty:Steak|bread:Pain|sesame:Sésame|bacon:Bacon|onion:Oignon|mattress:Matelas|blanket:Couverture|curtain:Rideau|logo:Logo|carpet:Tapis|rug:Tapis|faucet:Robinet|sink:Évier|ladder:Échelle|bucket:Godet|cannon:Canon|turret:Tourelle|trigger:Gâchette|radiator:Radiateur|filter:Filtre|fuel tank:Réservoir|bag:Sac|head light:Phare|head lamp:Phare|headlights:Phares|head lights:Phares|tail light:Feu arrière|taillights:Feux arrière|wheels:Roues|tires:Pneus|tyres:Pneus|windows:Vitres|doors:Portes|seats:Sièges|mirrors:Miroirs|pedals:Pédales|wings:Ailes'.split('|').map(x => x.split(':')));
  const OU = { left: 'gauche', right: 'droite', front: 'avant', rear: 'arrière', l: 'gauche', r: 'droite' };
  function nomme(s) {
    if (typeof s !== 'string' || s.length > 90) return null; let L = s.replace(/([a-z])([A-Z])/g, '$1 $2').toLowerCase().replace(/[^a-z]+/g, ' ').trim().split(' ').filter(w => !/^(?:low|high|poly|lp|hp|geo|geometry|mesh|obj|object|group|grp|model|material|mat|default|lambert|phong|blinn|the|of|a|main|shape|root|rootnode|scene|part|final|new|old|copy|retopo|sm|sk|\w)$/.test(w) || w === 'l' || w === 'r');
    const cote = []; L = L.filter(w => OU[w] ? (cote.push(OU[w]), false) : true); if (!L.length || L.length > 3) return null;
    for (let n = L.length; n > 0; n--) { const t = L.slice(-n).join(' '); if (Object.hasOwn(MOTS, t) && (n === L.length || Object.hasOwn(MOTS, L.join(' ').slice(0, -t.length - 1)))) return MOTS[t] + (cote.length === 1 ? ' ' + (cote[0] === 'droite' && !/e$/i.test(MOTS[t].split(' ')[0]) ? 'droit' : cote[0]) : ''); } return null;
  }

  /* ---------- géométrie ---------- */
  /* les sommets confondus ne font qu'un : un fichier exporté sépare presque toujours ses triangles */
  function soude(P, eps) {
    const n = P.length / 3, id = new Uint32Array(n); let t = 1; while (t < n * 2) t <<= 1; const T = new Int32Array(t).fill(-1), R = new Uint32Array(n), k = 1 / eps; let m = 0; t--;
    for (let i = 0; i < n; i++) { const x = round(P[i * 3] * k), y = round(P[i * 3 + 1] * k), z = round(P[i * 3 + 2] * k); let h = (Math.imul(x | 0, 73856093) ^ Math.imul(y | 0, 19349663) ^ Math.imul(z | 0, 83492791)) & t;
      for (;;) { const j = T[h]; if (j < 0) { T[h] = m; R[m] = i; id[i] = m++; break; } const q = R[j] * 3; if (round(P[q] * k) === x && round(P[q + 1] * k) === y && round(P[q + 2] * k) === z) { id[i] = j; break; } h = h + 1 & t; } }
    return { id, n: m, R };
  }
  const faceN = (P, a, b, c, o) => { a *= 3; b *= 3; c *= 3; const ux = P[b] - P[a], uy = P[b + 1] - P[a + 1], uz = P[b + 2] - P[a + 2], vx = P[c] - P[a], vy = P[c + 1] - P[a + 1], vz = P[c + 2] - P[a + 2]; o[0] = uy * vz - uz * vy; o[1] = uz * vx - ux * vz; o[2] = ux * vy - uy * vx; return hypot(o[0], o[1], o[2]); };
  /* Des normales pour un modèle qui n'en a pas : lisses là où la surface tourne doucement, franches au-delà de 40 degrés. Chaque triangle reprend ses propres sommets. */
  function normales(g, eps) {
    const { P, I } = g, nt = I.length / 3, S = soude(P, eps), N = new Float32Array(I.length * 3), F = new Float32Array(nt * 4), o = [0, 0, 0], de = new Uint32Array(S.n + 1); for (let t = 0; t < nt; t++) { const l = faceN(P, I[t * 3], I[t * 3 + 1], I[t * 3 + 2], o), k = l > 0 ? 1 / l : 0; F[t * 4] = o[0] * k; F[t * 4 + 1] = o[1] * k; F[t * 4 + 2] = o[2] * k; F[t * 4 + 3] = l; }
    for (let i = 0; i < I.length; i++) de[S.id[I[i]] + 1]++; for (let i = 0; i < S.n; i++) de[i + 1] += de[i]; const pl = de.slice(), V = new Uint32Array(I.length); for (let i = 0; i < I.length; i++) V[pl[S.id[I[i]]]++] = i / 3 | 0;
    for (let i = 0; i < I.length; i++) { const t = (i / 3 | 0) * 4, s = S.id[I[i]]; let x = 0, y = 0, z = 0; const fin = min(de[s + 1], de[s] + 64); for (let q = de[s]; q < fin; q++) { const u = V[q] * 4; if (F[u] * F[t] + F[u + 1] * F[t + 1] + F[u + 2] * F[t + 2] > .766) { x += F[u] * F[u + 3]; y += F[u + 1] * F[u + 3]; z += F[u + 2] * F[u + 3]; } } const l = hypot(x, y, z) || 1; N[i * 3] = x / l; N[i * 3 + 1] = y / l; N[i * 3 + 2] = z / l || (l === 1 && !x && !y ? 1 : 0); }
    const eclate = (A, c) => { if (!A) return null; const o = new A.constructor(I.length * c); for (let i = 0; i < I.length; i++) for (let k = 0; k < c; k++) o[i * c + k] = A[I[i] * c + k]; return o; };
    g.P = eclate(P, 3); g.U = eclate(g.U, 2); g.C = eclate(g.C, 3); g.N = N; g.I = Uint32Array.from({ length: I.length }, (_, i) => i); return g;
  }
  /* Les arêtes : là où la forme tourne franchement ET où le modèle ne l'a pas lissée. Un cylindre à douze pans, lissé, n'a donc que ses deux cercles : c'est le dessin de l'objet, pas celui de ses triangles. */
  function aretes(P, N, I, eps, S = soude(P, eps)) {
    const nt = I.length / 3, id = S.id, F = new Float32Array(nt * 3), o = [0, 0, 0]; let t = 1; while (t < nt * 3) t <<= 1; const CA = new Uint32Array(t), CB = new Uint32Array(t), FA = new Int32Array(t).fill(-1), FB = new Int32Array(t).fill(-1), M = t - 1;
    for (let f = 0; f < nt; f++) { const l = faceN(P, I[f * 3], I[f * 3 + 1], I[f * 3 + 2], o) || 1; F[f * 3] = o[0] / l; F[f * 3 + 1] = o[1] / l; F[f * 3 + 2] = o[2] / l;
      for (let k = 0; k < 3; k++) { let a = id[I[f * 3 + k]], b = id[I[f * 3 + (k + 1) % 3]]; if (a === b) continue; if (a > b) { const c = a; a = b; b = c; } let h = (Math.imul(a, 2654435761) ^ Math.imul(b, 1597334677)) & M; for (;;) { if (FA[h] < 0) { CA[h] = a; CB[h] = b; FA[h] = f * 3 + k; break; } if (CA[h] === a && CB[h] === b) { FB[h] = FB[h] === -1 ? f * 3 + k : -2; break; } h = h + 1 & M; } } }
    const autre = (c, s) => { const f = c - c % 3; for (let k = 0; k < 3; k++) if (id[I[f + k]] === s) return I[f + k]; return I[c]; }, dn = (a, b) => N[a * 3] * N[b * 3] + N[a * 3 + 1] * N[b * 3 + 1] + N[a * 3 + 2] * N[b * 3 + 2];
    const L = []; let total = 0; for (let h = 0; h < t; h++) { const a = FA[h]; if (a < 0) continue; total++; const b = FB[h]; if (b === -2) continue; let w = 1;
      if (b >= 0) { const p = (a / 3 | 0) * 3, q = (b / 3 | 0) * 3, c = F[p] * F[q] + F[p + 1] * F[q + 1] + F[p + 2] * F[q + 2]; if (c > .88 || c < -.9999) continue; const s = CA[h], r = CB[h]; if (dn(autre(a, s), autre(b, s)) > .92 && dn(autre(a, r), autre(b, r)) > .92) continue; w = min(1, (1 - c) * 2.2 + .25); }
      L.push(h, w); }
    /* un objet scanné n'est fait que de cassures : on ne garde que les plus nettes */
    const serre = L.length / 2 > total * .3 && nt > 3000; const G = []; for (let k = 0; k < L.length; k += 2) { if (serre && L[k + 1] < .95) continue; const a = S.R[CA[L[k]]] * 3, b = S.R[CB[L[k]]] * 3; G.push(P[a], P[a + 1], P[a + 2], L[k + 1], P[b], P[b + 1], P[b + 2], L[k + 1]); if (G.length > 8 * 140000) break; }
    return new Float32Array(G);
  }

  /* ---------- la scène : nœuds, os, primitives ---------- */
  function scene(g) {
    const { j } = g, NO = liste(j.nodes); if (NO.length > LIMITE.noeuds) throw ERR('lourd', 'trop de nœuds'); const local = n => Array.isArray(n.matrix) && n.matrix.length === 16 && n.matrix.every(isFinite) ? n.matrix : trs(vec(n.translation, [0, 0, 0]), vec(n.rotation, [0, 0, 0, 1]), vec(n.scale, [1, 1, 1]));
    const monde = new Array(NO.length), parent = new Int32Array(NO.length).fill(-1), ordre = [], racines = liste(j.scenes?.[nombre(j.scene, 0)]?.nodes ?? j.scenes?.[0]?.nodes), fils = new Set(NO.flatMap(n => liste(n?.children)));
    const pile = (racines.length ? racines : NO.map((_, i) => i).filter(i => !fils.has(i))).map(i => [i, ID, -1]).reverse();
    while (pile.length) { const [i, m, p] = pile.pop(), n = NO[i]; if (!n || monde[i]) continue; /* un nœud déjà vu : une boucle dans le fichier */ monde[i] = mul(m, local(n)); parent[i] = p; ordre.push(i); for (const c of liste(n.children)) if (Number.isInteger(c)) pile.push([c, monde[i], i]); }
    return { NO, monde, parent, ordre, local };
  }
  function primitives(g, sc) {
    const { j } = g, { NO, monde, ordre } = sc, L = []; let total = 0;
    for (const i of ordre) { const n = NO[i], me = j.meshes?.[n.mesh]; if (!me) continue; const peau = n.skin != null && j.skins?.[n.skin]; let os = null;
      if (peau) { const J = liste(peau.joints); let B = null; try { B = peau.inverseBindMatrices != null ? acces(g, peau.inverseBindMatrices) : null; } catch { B = null; } os = J.map((q, k) => monde[q] ? B && B.length >= k * 16 + 16 ? mul(monde[q], Array.from(B.subarray(k * 16, k * 16 + 16))) : monde[q] : ID); }
      liste(me.primitives).forEach((p, pi) => { const mode = nombre(p?.mode, 4), A = p?.attributes; if (mode < 4 || mode > 6 || A?.POSITION == null) return; if (p.extensions?.KHR_draco_mesh_compression) throw ERR('format', 'géométrie compressée');
        const nv = nombre(j.accessors?.[A.POSITION]?.count, 0), ni = p.indices != null ? nombre(j.accessors?.[p.indices]?.count, 0) : nv; total += mode === 4 ? ni / 3 : max(0, ni - 2); if (total > LIMITE.triangles) throw ERR('lourd', 'trop de triangles'); if (nv < 3 || ni < 3) return;
        let P = acces(g, A.POSITION), N = null, U = null, C = null, I; if (P.length !== nv * 3) throw ERR('abime', 'positions fausses');
        const att = (k, c) => { if (A[k] == null) return null; try { const x = acces(g, A[k]); return x.length === nv * c ? x : null; } catch { return null; } }; N = att('NORMAL', 3);
        const mat = j.materials?.[p.material], uvi = uvDe(mat); U = att('TEXCOORD_' + uvi, 2) || att('TEXCOORD_0', 2);
        if (A.COLOR_0 != null) { const c = nombre(TAILLES[j.accessors?.[A.COLOR_0]?.type], 0), x = c > 2 ? att('COLOR_0', c) : null; if (x) { let pale = true; C = new Float32Array(nv * 3); for (let v = 0; v < nv; v++) for (let k = 0; k < 3; k++) { const y = C[v * 3 + k] = borne(x[v * c + k], 0, 1); if (y < .985) pale = false; } if (pale) C = null; } }
        const Ib = p.indices != null ? acces(g, p.indices, true) : null, id = k => Ib ? Ib[k] : k;
        if (mode === 4) { const m = ni - ni % 3; I = new Uint32Array(m); for (let k = 0; k < m; k++) I[k] = id(k); } else { I = new Uint32Array((ni - 2) * 3); for (let k = 0; k < ni - 2; k++) { I[k * 3] = id(mode === 6 ? 0 : k); I[k * 3 + 1] = id(k + (mode === 5 && k & 1 ? 2 : 1)); I[k * 3 + 2] = id(k + (mode === 5 && k & 1 ? 1 : 2)); } }
        for (let k = 0; k < I.length; k++) if (I[k] >= nv) throw ERR('abime', 'indice hors des sommets');
        /* la forme choisie par l'auteur (morph) */
        const W = vec(n.weights ?? me.weights, []); liste(p.targets).forEach((t, k) => { const w = nombre(W[k], 0); if (!w) return; try { if (t.POSITION != null) { const d = acces(g, t.POSITION); if (d.length === P.length) for (let q = 0; q < P.length; q++) P[q] += d[q] * w; } if (t.NORMAL != null && N) { const d = acces(g, t.NORMAL); if (d.length === N.length) for (let q = 0; q < N.length; q++) N[q] += d[q] * w; } } catch { /* sans cette forme */ } });
        const J0 = os && att('JOINTS_0', 4), W0 = os && att('WEIGHTS_0', 4), m = monde[i];
        if (J0 && W0) { const O = new Float32Array(P.length), Q = N && new Float32Array(P.length), K = os.map(cof); for (let v = 0; v < nv; v++) { const x = P[v * 3], y = P[v * 3 + 1], z = P[v * 3 + 2]; let s = 0; for (let k = 0; k < 4; k++) { const w = W0[v * 4 + k], M = os[J0[v * 4 + k] | 0]; if (!w || !M) continue; s += w; O[v * 3] += w * (M[0] * x + M[4] * y + M[8] * z + M[12]); O[v * 3 + 1] += w * (M[1] * x + M[5] * y + M[9] * z + M[13]); O[v * 3 + 2] += w * (M[2] * x + M[6] * y + M[10] * z + M[14]);
            if (N) { const c = K[J0[v * 4 + k] | 0], a = N[v * 3], b = N[v * 3 + 1], d = N[v * 3 + 2]; Q[v * 3] += w * (c[0] * a + c[3] * b + c[6] * d); Q[v * 3 + 1] += w * (c[1] * a + c[4] * b + c[7] * d); Q[v * 3 + 2] += w * (c[2] * a + c[5] * b + c[8] * d); } } if (s > 0) for (let k = 0; k < 3; k++) O[v * 3 + k] /= s; else { O[v * 3] = x; O[v * 3 + 1] = y; O[v * 3 + 2] = z; } } P = O; N = Q; }
        else { const c = cof(m), O = new Float32Array(P.length); for (let v = 0; v < nv * 3; v += 3) { const x = P[v], y = P[v + 1], z = P[v + 2]; O[v] = m[0] * x + m[4] * y + m[8] * z + m[12]; O[v + 1] = m[1] * x + m[5] * y + m[9] * z + m[13]; O[v + 2] = m[2] * x + m[6] * y + m[10] * z + m[14]; } P = O;
          const s = det3(m) < 0 ? -1 : 1; if (N) { const Q = new Float32Array(N.length); for (let v = 0; v < nv * 3; v += 3) { const x = N[v], y = N[v + 1], z = N[v + 2]; Q[v] = s * (c[0] * x + c[3] * y + c[6] * z); Q[v + 1] = s * (c[1] * x + c[4] * y + c[7] * z); Q[v + 2] = s * (c[2] * x + c[5] * y + c[8] * z); } N = Q; }
          if (s < 0) for (let k = 0; k < I.length; k += 3) { const a = I[k + 1]; I[k + 1] = I[k + 2]; I[k + 2] = a; } }
        if (N) { let nuls = 0; for (let v = 0; v < N.length; v += 3) { const l = hypot(N[v], N[v + 1], N[v + 2]); if (l > 1e-12) { N[v] /= l; N[v + 1] /= l; N[v + 2] /= l; } else nuls++; } if (nuls > nv * .02) N = null; }
        for (let v = 0; v < P.length; v++) if (!isFinite(P[v])) throw ERR('abime', 'position qui n’est pas un nombre');
        L.push({ P, N, U, C, I, mat: Number.isInteger(p.material) && j.materials?.[p.material] ? p.material : -1, no: i, prim: pi }); }); }
    if (!L.length) throw ERR('vide', 'aucune surface à montrer'); return L;
  }

  /* ---------- les pièces ----------
     1. ce que l'auteur a séparé (nœud par nœud) ; 2. dans un bloc fondu, ce qui ne se touche pas ; 3. les miettes rejoignent leur voisine. */
  function morceaux(I, S) { const n = S.n, p = new Uint32Array(n); for (let i = 0; i < n; i++) p[i] = i; const r = a => { while (p[a] !== a) { p[a] = p[p[a]]; a = p[a]; } return a; };
    for (let k = 0; k < I.length; k += 3) { const a = r(S.id[I[k]]), b = r(S.id[I[k + 1]]); if (a !== b) p[max(a, b)] = min(a, b); const c = r(S.id[I[k + 2]]), d = r(a); if (c !== d) p[max(c, d)] = min(c, d); }
    const no = new Map(), T = new Uint32Array(I.length / 3); for (let k = 0; k < T.length; k++) { const a = r(S.id[I[k * 3]]); let c = no.get(a); if (c === undefined) no.set(a, c = no.size); T[k] = c; } return { T, n: no.size }; }
  function decoupe(L, sc, diag, eps) {
    const { NO, parent } = sc, o = [0, 0, 0], cle = L.map(p => { const n = p.no, q = parent[n], a = String(NO[n].name || ''), b = q >= 0 ? String(NO[q].name || '') : ''; return b.length > 2 && a.startsWith(b) ? 'n' + q : 'n' + n; });
    /* tous les morceaux de même famille (même nœud) partent ensemble, sauf si l'auteur a tout mis dans la même */
    let G = new Map(); const nouv = () => ({ min: [1e30, 1e30, 1e30], max: [-1e30, -1e30, -1e30], aire: 0, c: [0, 0, 0], T: [], nom: null }), familles = new Set(cle).size, seul = familles < 4;
    const aires = L.map(p => { let s = 0; for (let k = 0; k < p.I.length; k += 3) s += faceN(p.P, p.I[k], p.I[k + 1], p.I[k + 2], o); return s; }), tout = aires.reduce((a, b) => a + b, 0) || 1;
    L.forEach((p, pi) => { const k = seul ? 'p' + pi : cle[pi], fend = (seul ? L.length : familles) < 8 || aires[pi] > tout * .5; let M = null; if (fend && p.I.length < 3 * 900000) { M = morceaux(p.I, p.S ||= soude(p.P, eps)); if (M.n > 60000) M = null; }
      const nt = p.I.length / 3, B = new Map(); for (let t = 0; t < nt; t++) { const m = M ? M.T[t] : 0; let b = B.get(m); if (!b) { const cl = M && M.n > 1 ? k + '/' + pi + '/' + m : k; b = G.get(cl); if (!b) { G.set(cl, b = nouv()); b.k = k; } B.set(m, b); b.T.push({ p: pi, l: [] }); }
        b.T[b.T.length - 1].l.push(t); const a = faceN(p.P, p.I[t * 3], p.I[t * 3 + 1], p.I[t * 3 + 2], o); b.aire += a; for (let c = 0; c < 3; c++) { let s = 0; for (let q = 0; q < 3; q++) { const v = p.P[p.I[t * 3 + q] * 3 + c]; s += v; if (v < b.min[c]) b.min[c] = v; if (v > b.max[c]) b.max[c] = v; } b.c[c] += a * s / 3; } } });
    G = [...G.values()]; for (const g of G) { g.d = hypot(...g.max.map((v, i) => v - g.min[i])); g.c = g.aire > 0 ? g.c.map(v => v / g.aire) : g.min.map((v, i) => (v + g.max[i]) / 2); }
    /* la taille compte plus que le nombre : une vis disparaîtrait à l'écran, elle suit la pièce qui la porte */
    const PMAX = 72, poids = g => g.d / diag + .6 * sqrt(g.aire / tout), tri = [...G].sort((a, b) => poids(b) - poids(a)), grands = tri.filter((g, i) => i < PMAX && (i < 2 || g.d > diag * .05 && poids(g) > .07)), miettes = tri.slice(0).filter(g => !grands.includes(g));
    const ecart = (a, b) => { let s = 0, v = 0; for (let c = 0; c < 3; c++) { const e = max(0, a.min[c] - b.max[c], b.min[c] - a.max[c]); s += e * e; v += ((a.min[c] + a.max[c]) / 2 - borne((a.min[c] + a.max[c]) / 2, b.min[c], b.max[c])) ** 2; } return sqrt(s) + sqrt(v) * .5 + b.d * .06; };
    if (miettes.length * grands.length < 4e6) for (const m of miettes) { let b = grands[0], e = 1e30; for (const g of grands) { const x = ecart(m, g) - (g.k === m.k ? diag * .02 : 0); if (x < e) { e = x; b = g; } } b.T.push(...m.T); (b.plus ||= []).push(m); } else for (const m of miettes) grands[0].T.push(...m.T);
    for (const g of grands) { for (const m of g.plus || []) for (let c = 0; c < 3; c++) { g.min[c] = min(g.min[c], m.min[c]); g.max[c] = max(g.max[c], m.max[c]); } }
    /* un nom : celui du nœud, à défaut celui de son parent ou de sa matière, s'il ne sert qu'à une pièce */
    const nom = g => { const p = L[g.T[0].p], n = NO[p.no]; return nomme(String(n.name || '').replace(/_[^_]*material[^_]*_\d+$/i, '')) || nomme(n.name) || (parent[p.no] >= 0 ? nomme(NO[parent[p.no]].name) : null) || (g.T.length === 1 || new Set(g.T.map(t => L[t.p].mat)).size === 1 ? nomme(sc.mats?.[p.mat]?.name) : null); };
    if (grands.length > 1) for (const g of grands) g.nom = nom(g); const pris = {}; for (const g of grands) if (g.nom) pris[g.nom] = (pris[g.nom] || 0) + 1; /* le même nom sur la moitié des pièces ne dit rien */ for (const g of grands) if (g.nom && grands.length > 3 && pris[g.nom] > grands.length * .5) g.nom = null;
    return grands;
  }

  /* ---------- matières et images ---------- */
  const texDe = m => { const p = m?.pbrMetallicRoughness || {}, s = m?.extensions?.KHR_materials_pbrSpecularGlossiness; return { c: s ? s.diffuseTexture : p.baseColorTexture, sg: s?.specularGlossinessTexture, mr: s ? null : p.metallicRoughnessTexture, n: m?.normalTexture, e: m?.emissiveTexture }; };
  const uvInfo = t => { const x = t?.extensions?.KHR_texture_transform; return { i: nombre(x?.texCoord, nombre(t?.texCoord, 0)), o: vec(x?.offset, [0, 0]), s: vec(x?.scale, [1, 1]), r: nombre(x?.rotation, 0) }; };
  const uvDe = m => { const t = texDe(m), p = t.c || t.n || t.mr || t.sg || t.e; return p ? borne(uvInfo(p).i | 0, 0, 7) : 0; };
  function matieres(g) {
    const { j } = g; return [...liste(j.materials), null].map(m => { m ||= {}; const X = m.extensions || {}, p = m.pbrMetallicRoughness || {}, sg = X.KHR_materials_pbrSpecularGlossiness, t = texDe(m), src = sg ? vec(sg.diffuseFactor, [1, 1, 1, 1]) : vec(p.baseColorFactor, [1, 1, 1, 1]), nom = String(m.name || '');
      const o = { couleur: src.slice(0, 3).map(v => borne(v, 0, 1)), alpha: borne(nombre(src[3], 1), 0, 1), metal: borne(nombre(p.metallicFactor, 1), 0, 1), rugosite: borne(nombre(p.roughnessFactor, 1), 0, 1), emission: vec(m.emissiveFactor, [0, 0, 0]).map(v => borne(v, 0, 1) * borne(nombre(X.KHR_materials_emissive_strength?.emissiveStrength, 1), 0, 4)), double: !!m.doubleSided, verre: false, image: null, imageNormale: null, imageMR: null, imageEmission: null };
      /* sans rien écrire, glTF dit « métal brut » : c'est presque toujours un oubli */
      if (!m.pbrMetallicRoughness && !sg) { o.metal = 0; o.rugosite = .6; } else if (!sg && p.metallicFactor == null && !p.metallicRoughnessTexture) o.metal = 0;
      if (sg) { const s = vec(sg.specularFactor, [1, 1, 1]), f = max(...s); o.rugosite = 1 - borne(nombre(sg.glossinessFactor, 1), 0, 1); o.metal = 0; o.sg = { s, g: borne(nombre(sg.glossinessFactor, 1), 0, 1) }; if (!t.sg && f > .25) { o.metal = borne((f - .2) / .35, 0, 1); if (!t.c && max(...o.couleur) < .12) o.couleur = s.slice(); } }
      const tr = nombre(X.KHR_materials_transmission?.transmissionFactor, 0); if (nombre(X.KHR_materials_clearcoat?.clearcoatFactor, 0) > .3) o.vernis = borne(X.KHR_materials_clearcoat.clearcoatFactor, 0, 1);
      if (m.alphaMode === 'MASK') o.masque = borne(nombre(m.alphaCutoff, .5), .02, .98); else if (m.alphaMode === 'BLEND') o.fondu = true; else o.alpha = 1;
      const nv = /glass|verre|vitre|windshield|crystal|cristal|lens\b|lenses/i.test(nom); if (tr > .3 || o.fondu && (o.alpha < .62 || nv) && o.metal < .6 && (o.rugosite < .55 || nv)) { o.verre = true; o.alpha = tr > .3 ? min(o.alpha, .25) : o.alpha; o.fondu = false; }
      if (X.KHR_materials_unlit) { o.metal = 0; o.rugosite = .85; if (t.c) o.cuit = true; } o.tex = t; return o; });
  }
  /* la taille d'une image se lit dans son en-tête : rien n'est décodé avant de savoir qu'elle est raisonnable */
  function mesure(u) { const d = new DataView(u.buffer, u.byteOffset, u.byteLength), n = u.length; if (n < 32) return null; if (d.getUint32(0) === 0x89504E47) return [d.getUint32(16), d.getUint32(20), 'image/png'];
    if (d.getUint16(0) === 0xFFD8) { let o = 2; while (o + 9 < n) { if (u[o] !== 255) { o++; continue; } const k = u[o + 1]; if (k === 255) { o++; continue; } if (k >= 0xC0 && k <= 0xCF && k !== 0xC4 && k !== 0xC8 && k !== 0xCC) return [d.getUint16(o + 7), d.getUint16(o + 5), 'image/jpeg']; if (k === 0xD8 || k >= 0xD0 && k <= 0xD9) { o += 2; continue; } o += 2 + d.getUint16(o + 2); } return null; }
    if (d.getUint32(0) === 0x52494646 && d.getUint32(8) === 0x57454250) { const k = d.getUint32(12); if (k === 0x56503820) return [d.getUint16(26, true) & 0x3fff, d.getUint16(28, true) & 0x3fff, 'image/webp']; if (k === 0x5650384C) { const b = d.getUint32(21, true); return [(b & 0x3fff) + 1, (b >> 14 & 0x3fff) + 1, 'image/webp']; } if (k === 0x56503858) return [(d.getUint32(24, true) & 0xffffff) + 1, (d.getUint32(27, true) & 0xffffff) + 1, 'image/webp']; } return null; }
  async function images(g, M, opts) {
    const { j } = g, faites = new Map(), nb = new Set(M.flatMap(m => m.sert ? Object.values(m.tex).filter(Boolean).map(t => t.index) : [])).size, plaf = nb > 12 ? 512 : opts.cote || 1024;
    const octets = t => { const x = j.textures?.[t?.index], s = x?.extensions?.EXT_texture_webp?.source ?? x?.source, i = j.images?.[s]; if (!i) return null; if (i.bufferView != null) { const v = vueDe(g, i.bufferView); return [s, new Uint8Array(v.b, v.o, v.n)]; } const m = /^data:[^,]*;base64,(.*)$/s.exec(i.uri || ''); if (!m) return null; const b = atob(m[1]), u = new Uint8Array(b.length); for (let k = 0; k < b.length; k++) u[k] = b.charCodeAt(k); return [s, u]; };
    const lit = async (t, cote) => { if (!t || typeof createImageBitmap !== 'function') return null; let x; try { x = octets(t); } catch { return null; } if (!x) return null; const k = x[0] + '/' + cote; if (!faites.has(k)) faites.set(k, (async () => { const s = mesure(x[1]); if (!s || !s[0] || !s[1] || s[0] > LIMITE.cote || s[1] > LIMITE.cote) return null; const f = min(1, cote / max(s[0], s[1])), b = new Blob([x[1]], { type: s[2] }), o = { premultiplyAlpha: 'none', colorSpaceConversion: 'none' };
        try { return await createImageBitmap(b, f < 1 ? { ...o, resizeWidth: max(1, round(s[0] * f)), resizeHeight: max(1, round(s[1] * f)), resizeQuality: 'high' } : o); } catch { try { return await createImageBitmap(b); } catch { return null; } } })()); return faites.get(k); };
    const pix = b => { try { const c = new OffscreenCanvas(b.width, b.height), x = c.getContext('2d', { willReadFrequently: true }); x.drawImage(b, 0, 0); return x.getImageData(0, 0, b.width, b.height); } catch { return null; } };
    for (const m of M) { const t = m.tex; delete m.tex; if (!m.sert) continue; m.image = await lit(t.c, plaf); const b0 = uvInfo(t.c || t.n || t.mr || t.sg || t.e); const meme = x => { if (!x) return null; const u = uvInfo(x); return u.i === b0.i ? x : null; }; m.uvt = b0;
      m.imageNormale = await lit(meme(t.n), plaf); m.imageMR = await lit(meme(t.mr), min(plaf, 1024)); m.imageEmission = max(...m.emission) > .003 ? await lit(meme(t.e), min(plaf, 1024)) : null;
      /* l'ancienne écriture « reflet et brillance » : on la traduit en « métal et rugosité », pixel par pixel */
      const sg = m.sg; delete m.sg; if (sg && t.sg) { const b = await lit(meme(t.sg), min(plaf, 1024)), S = b && pix(b); if (S) { const lin = v => (v / 255) ** 2.2, srg = v => 255 * borne(v, 0, 1) ** (1 / 2.2); let D = null; if (m.image) { try { const r = await createImageBitmap(m.image, { resizeWidth: S.width, resizeHeight: S.height, resizeQuality: 'high' }); D = pix(r); r.close(); } catch { D = null; } } const O = new ImageData(S.width, S.height), a = S.data, r = O.data; let met = 0;
            for (let k = 0; k < a.length; k += 4) { const s = max(lin(a[k]) * sg.s[0], lin(a[k + 1]) * sg.s[1], lin(a[k + 2]) * sg.s[2]), d = D ? max(lin(D.data[k]), lin(D.data[k + 1]), lin(D.data[k + 2])) : .5, q = borne((s - .16) / .3, 0, 1) * borne(1.35 - d * 1.6, 0, 1); met += q; r[k] = 255; r[k + 1] = 255 * (1 - a[k + 3] / 255 * sg.g); r[k + 2] = 255 * q; r[k + 3] = 255; if (D && q > .02) for (let c = 0; c < 3; c++) D.data[k + c] = srg(lin(D.data[k + c]) * (1 - q) + lin(a[k + c]) * sg.s[c] * q); }
            m.imageMR = await createImageBitmap(O); m.metal = 1; m.rugosite = 1; if (D && met > a.length / 4 * .02) m.image = await createImageBitmap(D, { premultiplyAlpha: 'none' }); } } }
    for (const m of M) if (m.sert) { let c = m.couleur; if (m.image) try { const k = new OffscreenCanvas(8, 8), x = k.getContext('2d', { willReadFrequently: true }); x.drawImage(m.image, 0, 0, 8, 8); const d = x.getImageData(0, 0, 8, 8).data, s = [0, 0, 0]; let w = 1e-6; for (let i = 0; i < 256; i += 4) { const a = d[i + 3] / 255; w += a; for (let q = 0; q < 3; q++) s[q] += (d[i + q] / 255) ** 2.2 * a; } c = s.map((v, q) => v / w * m.couleur[q]); } catch { /* sans mesure */ } m.moyenne = c; }
    /* transparence annoncée mais image pleine : le cas le plus courant, à traiter comme une matière pleine */
    for (const m of M) if (m.sert && (m.fondu || m.masque) && m.image) { try { const c = new OffscreenCanvas(64, 64), x = c.getContext('2d', { willReadFrequently: true }); x.drawImage(m.image, 0, 0, 64, 64); const d = x.getImageData(0, 0, 64, 64).data; let creux = 0; for (let k = 3; k < d.length; k += 4) if (d[k] < 250) creux++; if (!creux && m.alpha > .99) { m.fondu = false; m.masque = 0; } } catch { /* on ne sait pas : on garde */ } } else if (m.fondu && m.alpha > .985) m.fondu = false;
  }

  /* ---------- le mouvement : seulement celui des nœuds (une hélice, des roues), pas celui des os ---------- */
  function animation(g, sc, L) { const a = liste(g.j.animations)[0]; if (!a) return null; try { const C = []; let fin = 0; for (const c of liste(a.channels).slice(0, 400)) { const s = a.samplers?.[c.sampler], n = c.target?.node, q = c.target?.path; if (!s || !sc.monde[n] || !['translation', 'rotation', 'scale'].includes(q)) continue; const T = acces(g, s.input), V = acces(g, s.output), d = q === 'rotation' ? 4 : 3, cub = s.interpolation === 'CUBICSPLINE'; if (!T.length || V.length < T.length * d * (cub ? 3 : 1)) continue; fin = max(fin, T[T.length - 1]); C.push({ n, q, d, T, V, cub, pas: s.interpolation === 'STEP' }); }
      const touche = new Set(C.map(c => c.n)); if (!(fin > .05) || !C.length || !L.some(p => { for (let n = p.no; n >= 0; n = sc.parent[n]) if (touche.has(n)) return true; return false; }) || L.some(p => g.j.nodes[p.no].skin != null)) return null;
      return { C, fin, noeuds: sc.ordre.map(i => ({ i, p: sc.parent[i], t: vec(sc.NO[i].translation, [0, 0, 0]), r: vec(sc.NO[i].rotation, [0, 0, 0, 1]), s: vec(sc.NO[i].scale, [1, 1, 1]), m: Array.isArray(sc.NO[i].matrix) ? sc.NO[i].matrix : null, w: sc.monde[i] })) }; } catch { return null; } }

  /* ---------- la mise en paquet : un seul bloc de mémoire par propriété, rangé par matière, prêt pour la carte graphique ---------- */
  /* une roue à rayons ou un feuillage : trop d'arêtes au même endroit feraient une tache blanche. Plus elles sont serrées, plus chacune est légère. */
  function apaise(a, p, eps) { const P = p.positions, I = p.indices; let aire = 0; for (let t = 0; t + 2 < I.length; t += 3) { const x = I[t] * 3, y = I[t + 1] * 3, z = I[t + 2] * 3, ux = P[y] - P[x], uy = P[y + 1] - P[x + 1], uz = P[y + 2] - P[x + 2], vx = P[z] - P[x], vy = P[z + 1] - P[x + 1], vz = P[z + 2] - P[x + 2]; aire += hypot(uy * vz - uz * vy, uz * vx - ux * vz, ux * vy - uy * vx) / 2; } const mn = [1e30, 1e30, 1e30], mx = [-1e30, -1e30, -1e30]; for (let i = 0; i < P.length; i += 3) for (let c = 0; c < 3; c++) { const v = P[i + c]; if (v < mn[c]) mn[c] = v; if (v > mx[c]) mx[c] = v; } const d = mx.map((v, i) => v - mn[i]).sort((x, y) => y - x); let L = 0; for (let i = 0; i < a.length; i += 8) L += hypot(a[i] - a[i + 4], a[i + 1] - a[i + 5], a[i + 2] - a[i + 6]); /* un cordon enroulé a une grande boîte mais peu de surface : la plus petite des deux mesures décide */ const s = L * eps * 90 / (min(d[0] * max(d[1], d[0] * .08), aire * .5) || 1), k = s > .09 ? max(a.length < 8000 ? .4 : a.length < 24000 ? .2 : .012, .09 / s) : 1; /* une aiguille est fine mais n'a que quelques arêtes : elle les garde */ if (s > 2.2 && a.length > 24000) return new Float32Array(0); if (k < 1) for (let i = 3; i < a.length; i += 4) a[i] *= k; return a; }
  const rang = m => m.verre ? 3 : m.fondu ? 2 : m.masque ? 1 : 0;
  function emballe(pieces, eps, base = 0) {
    const Q = pieces.map((p, i) => ({ p, i, r: rang(p.matiere) })).sort((a, b) => a.r - b.r || a.p.mi - b.p.mi || a.i - b.i); let nv = 0, ni = 0; for (const { p } of Q) { nv += p.positions.length / 3; ni += p.indices.length; }
    const uv = pieces.some(p => p.uv && (p.matiere.image || p.matiere.imageNormale || p.matiere.imageMR || p.matiere.imageEmission)), co = pieces.some(p => p.couleurs), pos = new Float32Array(nv * 3), nor = new Float32Array(nv * 3), UV = uv ? new Float32Array(nv * 2) : null, CO = co ? new Uint8Array(nv * 4).fill(255) : null, G = new Uint16Array(nv), idx = new Uint32Array(ni), loc = new Uint32Array(ni), lots = [], AR = []; let v = 0, k = 0, na = 0;
    const srgb = x => round(255 * (x <= .0031308 ? x * 12.92 : 1.055 * x ** (1 / 2.4) - .055));
    for (const { p, i } of Q) { const n = p.positions.length / 3, d = p.lot = lots[lots.length - 1]?.mat === p.matiere && lots[lots.length - 1] || (lots.push({ mat: p.matiere, de: k, n: 0, r: rang(p.matiere) }), lots[lots.length - 1]); pos.set(p.positions, v * 3); nor.set(p.normales, v * 3); if (UV && p.uv) UV.set(p.uv, v * 2); if (CO && p.couleurs) for (let q = 0; q < n; q++) for (let c = 0; c < 3; c++) CO[(v + q) * 4 + c] = srgb(p.couleurs[q * 3 + c]); G.fill(base + i, v, v + n); for (let q = 0; q < p.indices.length; q++) idx[k + q] = p.indices[q] + v; loc.set(p.indices, k); d.n += p.indices.length;
      p.positions = pos.subarray(v * 3, (v + n) * 3); p.normales = nor.subarray(v * 3, (v + n) * 3); if (UV && p.uv) p.uv = UV.subarray(v * 2, (v + n) * 2); p.indices = loc.subarray(k, k + p.indices.length); delete p.lot; { let a = aretes(p.positions, p.normales, p.indices, eps); a = apaise(a, p, eps); AR.push([a, base + i]); na += a.length / 8; } v += n; k += p.indices.length; }
    const ar = new Float32Array(na * 8); let q = 0; for (const [a, g] of AR) for (let i = 0; i < a.length; i += 8) { ar[q] = a[i]; ar[q + 1] = a[i + 1]; ar[q + 2] = a[i + 2]; ar[q + 3] = a[i + 4]; ar[q + 4] = a[i + 5]; ar[q + 5] = a[i + 6]; ar[q + 6] = a[i + 3]; ar[q + 7] = g; q += 8; }
    const n8 = new Int8Array(nv * 4); for (let i = 0; i < nv; i++) for (let c = 0; c < 3; c++) n8[i * 4 + c] = round(borne(nor[i * 3 + c], -1, 1) * 127); return { pos, nor: n8, uv: UV, col: CO, grp: G, idx, lots, ar, nv, ni };
  }

  async function lit(buf, opts = {}) {
    const g = ouvre(buf), sc = scene(g); sc.mats = liste(g.j.materials); const L = primitives(g, sc), M = matieres(g), mn = [1e30, 1e30, 1e30], mx = [-1e30, -1e30, -1e30];
    /* des nœuds perdus très loin (repère, sol infini) écraseraient l'objet : la boîte est celle des surfaces visibles */
    for (const p of L) for (let k = 0; k < p.I.length; k++) for (let c = 0; c < 3; c++) { const v = p.P[p.I[k] * 3 + c]; if (v < mn[c]) mn[c] = v; if (v > mx[c]) mx[c] = v; } const diag = hypot(...mx.map((v, i) => v - mn[i])); if (!(diag > 0) || !isFinite(diag)) throw ERR('vide', 'objet sans volume'); const eps = diag * 2e-5;
    for (const p of L) { if (!p.N) normales(p, eps); const m = M[p.mat < 0 ? M.length - 1 : p.mat]; m.sert = true; p.m = m; p.mi = p.mat < 0 ? M.length - 1 : p.mat; }
    await images(g, M, opts); for (const p of L) { const u = p.m.uvt; if (p.U && u && (u.o[0] || u.o[1] || u.s[0] !== 1 || u.s[1] !== 1 || u.r)) { const c = Math.cos(u.r), s = Math.sin(u.r); for (let k = 0; k < p.U.length; k += 2) { const x = p.U[k] * u.s[0], y = p.U[k + 1] * u.s[1]; p.U[k] = c * x + s * y + u.o[0]; p.U[k + 1] = -s * x + c * y + u.o[1]; } } if (p.C && p.m.cuit && !p.m.image) p.m.cuit = false; }
    const anim = animation(g, sc, L), Gr = decoupe(L, sc, diag, eps), pieces = []; let tri = 0;
    /* une pièce du format commun n'a qu'une matière : un groupe à trois matières donne trois pièces, qui bougent ensemble */
    Gr.forEach((gr, gi) => { const par = new Map(); for (const t of gr.T) { const p = L[t.p], k = p.mi + (p.U ? 'u' : '') + (p.C ? 'c' : '') + (anim ? '@' + p.no : ''); let x = par.get(k); if (!x) par.set(k, x = []); x.push(t); }
      const prin = 'p' + pieces.length; let prem = true; for (const T of [...par.values()].sort((a, b) => b.reduce((s, t) => s + t.l.length, 0) - a.reduce((s, t) => s + t.l.length, 0))) { let n = 0; for (const t of T) n += t.l.length; const P = [], N = [], U = [], C = [], I = new Uint32Array(n * 3); let nv = 0, q = 0, uv = false, co = false;
        for (const t of T) { const p = L[t.p], vu = t.vu = p.vu ||= new Int32Array(p.P.length / 3), jeton = p.jt = (p.jt || 0) + 1; p.vb ||= new Uint32Array(p.P.length / 3); uv ||= !!p.U; co ||= !!p.C; for (const f of t.l) for (let c = 0; c < 3; c++) { const s = p.I[f * 3 + c]; if (vu[s] !== jeton) { vu[s] = jeton; p.vb[s] = nv++; P.push(p.P[s * 3], p.P[s * 3 + 1], p.P[s * 3 + 2]); N.push(p.N[s * 3], p.N[s * 3 + 1], p.N[s * 3 + 2]); if (p.U) U.push(p.U[s * 2], p.U[s * 2 + 1]); if (p.C) C.push(p.C[s * 3], p.C[s * 3 + 1], p.C[s * 3 + 2]); } I[q++] = p.vb[s]; } }
        tri += n; const p0 = L[T[0].p]; pieces.push({ id: prem ? prin : 'p' + pieces.length, nom: gr.nom, groupe: prin, g: gi, mi: p0.mi, no: p0.no, positions: Float32Array.from(P), normales: Float32Array.from(N), uv: uv ? Float32Array.from(U) : null, couleurs: co ? Float32Array.from(C) : null, indices: I, matiere: p0.m }); prem = false; } });
    for (const m of M) { delete m.sert; delete m.uvt; delete m.tex; delete m.sg; } const gpu = emballe(pieces, eps); return { pieces, boite: { min: mn, max: mx }, triangles: tri, gpu, anim, groupes: Gr.length };
  }
  return { lit, emballe, aretes, soude, normales, nomme, mul, trs };
};

/* ================= LE STUDIO : lumière, matières, ombre, trait ================= */
const { min, max, abs, sin, cos, PI, hypot, sqrt, exp, round } = Math, borne = (v, a, b) => max(a, min(b, v)), LIS = (x, a = 0, b = 1) => { const k = borne((x - a) / (b - a), 0, 1); return k * k * (3 - 2 * k); }, sortie = x => 1 - (1 - borne(x, 0, 1)) ** 4;
const L0 = LECTEUR(), M4 = L0.mul, rotX = a => [1, 0, 0, 0, 0, cos(a), sin(a), 0, 0, -sin(a), cos(a), 0, 0, 0, 0, 1], rotY = a => [cos(a), 0, -sin(a), 0, 0, 1, 0, 0, sin(a), 0, cos(a), 0, 0, 0, 0, 1], rotZ = a => [cos(a), sin(a), 0, 0, -sin(a), cos(a), 0, 0, 0, 0, 1, 0, 0, 0, 0, 1], tran = (x, y, z) => [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, x, y, z, 1], ech = s => [s, 0, 0, 0, 0, s, 0, 0, 0, 0, s, 0, 0, 0, 0, 1];
const persp = (f, a, n, l, jx = 0, jy = 0) => [f / a, 0, 0, 0, 0, f, 0, 0, jx, jy, (l + n) / (n - l), -1, 0, 0, 2 * l * n / (n - l), 0], ortho = (r, n, f) => [1 / r, 0, 0, 0, 0, 1 / r, 0, 0, 0, 0, -2 / (f - n), 0, 0, 0, -(f + n) / (f - n), 1];
const pt = (m, x, y, z) => [m[0] * x + m[4] * y + m[8] * z + m[12], m[1] * x + m[5] * y + m[9] * z + m[13], m[2] * x + m[6] * y + m[10] * z + m[14], m[3] * x + m[7] * y + m[11] * z + m[15]];
const nrm = v => { const l = hypot(...v) || 1; return v.map(x => x / l); }, croix = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]], sca = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const regarde = (o, c, h) => { const z = nrm([o[0] - c[0], o[1] - c[1], o[2] - c[2]]), x = nrm(croix(h, z)), y = croix(z, x); return [x[0], y[0], z[0], 0, x[1], y[1], z[1], 0, x[2], y[2], z[2], 0, -sca(x, o), -sca(y, o), -sca(z, o), 1]; };
const inv = m => { const o = new Array(16), [a, b, c, d, e, f, g, h, i, j, k, l, q, n, p, r] = m, A = a * f - b * e, B = a * g - c * e, C = a * h - d * e, D = b * g - c * f, E = b * h - d * f, F = c * h - d * g, G = i * n - j * q, H = i * p - k * q, I = i * r - l * q, J = j * p - k * n, K = j * r - l * n, L = k * r - l * p; let t = A * L - B * K + C * J + D * I - E * H + F * G; t = t ? 1 / t : 0;
  o[0] = (f * L - g * K + h * J) * t; o[1] = (c * K - b * L - d * J) * t; o[2] = (n * F - p * E + r * D) * t; o[3] = (k * E - j * F - l * D) * t; o[4] = (g * I - e * L - h * H) * t; o[5] = (a * L - c * I + d * H) * t; o[6] = (p * C - q * F - r * B) * t; o[7] = (i * F - k * C + l * B) * t; o[8] = (e * K - f * I + h * G) * t; o[9] = (b * I - a * K - d * G) * t; o[10] = (q * E - n * C + r * A) * t; o[11] = (j * C - i * E - l * A) * t; o[12] = (f * H - e * J - g * G) * t; o[13] = (a * J - b * H + c * G) * t; o[14] = (n * B - q * D - p * A) * t; o[15] = (i * D - j * B + k * A) * t; return o; };

/* Les matières que l'on peut lui demander : couleur, métal, rugosité */
const MATIERES = { or: [[1, .66, .23], 1, .17], chrome: [[.90, .91, .94], 1, .05], cuivre: [[.93, .46, .27], 1, .2], verre: [[.93, .97, 1], 0, .02], bois: [[.42, .21, .09], 0, .42] };

/* ---------- morceaux de programme partagés ---------- */
const TETE = `#version 300 es
precision highp float;precision highp int;precision highp sampler2D;precision highp samplerCube;precision highp sampler2DShadow;
#define PI 3.14159265
#define sat(x) clamp(x,0.,1.)
uniform vec3 uP[4];uniform vec3 uFd[3];
vec3 iris(float t){t=fract(t)*4.;return t<1.?mix(uP[0],uP[1],t):t<2.?mix(uP[1],uP[2],t-1.):t<3.?mix(uP[2],uP[3],t-2.):mix(uP[3],uP[0],t-3.);}
float ign(vec2 p){return fract(52.9829189*fract(dot(p,vec2(.06711056,.00583715))));}
/* les couleurs restent exactes jusqu'à 76 %, seules les hautes lumières sont adoucies (même réglage que les accueils) */
vec3 ton(vec3 c){c=max(c,0.);float p=max(c.r,max(c.g,c.b));const float s=.72;if(p>s){float d=1.-s,n=1.-d*d/(p+d-s);c*=n/p;float g=1.-1./(.11*(p-n)+1.);c=mix(c,vec3(n),g);}return mix(c*12.92,1.055*pow(max(c,1e-5),vec3(1./2.4))-.055,step(.0031308,c));}
`;
/* Le studio du Trait, monté pour un objet : une grande fenêtre douce en haut à gauche, un plafond, deux lames de contre-jour (une blanche, une aux couleurs de l'ambiance), un reflet chaud en bas à droite.
   uNe : de 0 (les couleurs du Trait) à 1 (lumière presque blanche, pour que les matières réelles gardent leur vraie couleur). uCl : la fenêtre principale est-elle comprise ? (elle est éclairée à part, avec son ombre) */
const MONDE = `uniform float uNe,uCl;
float fen(vec3 d,vec3 c,vec3 u,vec2 t,float f){float z=dot(d,c);if(z<=.01)return 0.;vec3 v=cross(c,u);vec2 q=abs(vec2(dot(d,u),dot(d,v))/z);vec2 e=smoothstep(t+f,t-f,q);return e.x*e.y;}
vec3 ne(vec3 c,float k){float l=dot(c,vec3(.3,.5,.2));return mix(c,vec3(l),k*uNe);}
vec3 monde(vec3 d){float y=d.y;
 vec3 c=mix(mix(uFd[2]*.35+.004,uFd[1]*.8+.012,smoothstep(-.8,.0,y)),uFd[0]*.35+vec3(.055),smoothstep(-.05,.95,y));c=ne(c,.75);
 vec3 k=normalize(vec3(-.52,.66,.54)),u=normalize(cross(vec3(0.,1.,0.),k));
 if(uCl>.5){float f=fen(d,k,u,vec2(.46,.36),.05);c+=vec3(1.,.985,.96)*f*(3.4+1.2*sat(dot(d,k)*4.-3.));}
 c+=vec3(.95,.97,1.)*fen(d,normalize(vec3(.12,1.,-.10)),vec3(1.,0.,0.),vec2(.75,.20),.09)*1.7;
 c+=ne(uP[0]*.35+vec3(.75),.7)*fen(d,normalize(vec3(-.92,.16,-.50)),normalize(vec3(.50,0.,-.92)),vec2(.10,.85),.05)*2.6;
 c+=ne(mix(uP[0],uP[1],.5+.5*y),.55)*fen(d,normalize(vec3(.93,.12,-.42)),normalize(vec3(.42,0.,.93)),vec2(.13,.95),.06)*4.2;
 c+=ne(mix(uP[2],uP[3],.45),.62)*smoothstep(.70,1.,dot(d,normalize(vec3(.86,-.18,.50))))*1.05;
 c+=vec3(.62,.66,.74)*smoothstep(.45,1.,dot(d,normalize(vec3(.55,.20,.85))))*.34;
 c+=ne(iris(.1+y*.4+d.x*.15),.6)*exp(-y*y*30.)*.20;return c;}
`;
const FACE = `in vec2 v;out vec4 o;uniform int uF;vec3 dir(vec2 q){q=q*2.-1.;return normalize(uF==0?vec3(1.,-q.y,-q.x):uF==1?vec3(-1.,-q.y,q.x):uF==2?vec3(q.x,1.,q.y):uF==3?vec3(q.x,-1.,-q.y):uF==4?vec3(q.x,-q.y,1.):vec3(-q.x,-q.y,-1.));}
`;
const PLEIN = '#version 300 es\nin vec2 p;out vec2 v;void main(){v=p*.5+.5;gl_Position=vec4(p,0.,1.);}';
/* Un sommet de l'objet. Chaque pièce a sa ligne dans la table uG : sa place (éclaté, mouvement), son arrivée, sa teinte.
   vA : de combien le front est passé sur ce point (négatif : pas encore). C'est lui qui fait naître l'objet et changer sa matière. */
const SOMMET = `#version 300 es
precision highp float;precision highp int;precision highp sampler2D;
in vec3 aP;in vec4 aN;in vec2 aU;in vec4 aC;in uint aG;
uniform sampler2D uG;uniform mat4 uVP,uMo;uniform vec4 uFr;
out vec3 vP,vN,vO;out vec2 vU;out vec3 vC;out float vA;flat out vec4 vT;flat out float vW;
void main(){int g=int(aG);vec4 a=texelFetch(uG,ivec2(0,g),0),b=texelFetch(uG,ivec2(1,g),0),c=texelFetch(uG,ivec2(2,g),0);vec4 e=texelFetch(uG,ivec2(3,g),0);vT=texelFetch(uG,ivec2(4,g),0);vW=texelFetch(uG,ivec2(5,g),0).x;
 vec4 p=vec4(aP,1.);vec3 q=vec3(dot(a,p),dot(b,p),dot(c,p));vec4 w=uMo*vec4(q,1.);vP=w.xyz;vO=aP;
 vN=mat3(uMo)*vec3(dot(a.xyz,aN.xyz),dot(b.xyz,aN.xyz),dot(c.xyz,aN.xyz));vU=aU;vC=aC.rgb;
 float s=(w.y*uFr.w-uFr.y)*uFr.z;vA=uFr.x-s;if(e.x<1.)vA=min(vA,(e.x*1.24-.12-(s-e.y)*e.z)/max(e.z,1.));
 if(e.w>.5)gl_Position=vec4(2.,2.,2.,1.);else gl_Position=uVP*w;}`;
const MATIERE = `uniform samplerCube uEnv,uIr;uniform mat3 uLu;
vec3 env(vec3 d,float r){return textureLod(uEnv,uLu*d,r*6.).rgb;}
vec3 irr(vec3 d){return textureLod(uIr,uLu*d,0.).rgb;}
vec2 brdf(float nv,float r){vec4 c0=vec4(-1.,-.0275,-.572,.022),c1=vec4(1.,.0425,1.04,-.04);vec4 q=r*c0+c1;float a=min(q.x*q.x,exp2(-9.28*nv))*q.x+q.y;return vec2(-1.04,1.04)*a+q.zw;}
float ha(vec3 p){p=fract(p*vec3(.1031,.1030,.0973)+5e-5);p+=dot(p,p.yxz+33.33);return fract((p.x+p.y)*p.z);}
float br(vec3 p){vec3 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(mix(ha(i),ha(i+vec3(1,0,0)),f.x),mix(ha(i+vec3(0,1,0)),ha(i+vec3(1,1,0)),f.x),f.y),mix(mix(ha(i+vec3(0,0,1)),ha(i+vec3(1,0,1)),f.x),mix(ha(i+vec3(0,1,1)),ha(i+vec3(1,1,1)),f.x),f.y),f.z);}
`;
/* ce que tout programme de matière reçoit d'un point : sa normale (peinte ou non), tournée vers l'œil */
const POINT = `in vec3 vP,vN,vO;in vec2 vU;in vec3 vC;in float vA;flat in vec4 vT;flat in float vW;layout(location=0) out vec4 o;
uniform vec3 uO;uniform float uCo_;uniform vec4 uC,uMR,uEm,uDr,uOb,uFi;uniform sampler2D tC,tN,tM,tE;
/* uC couleur et alpha ; uMR métal, rugosité, vernis, lumière déjà peinte ; uDr seuil bas, normale peinte, couleurs par sommet, bois ; uOb échelle du bois, seuil haut, fondu ; uFi force et finesse du front, pièce désignée */
/* uCo_ : 1 = ce qui est derrière le front, −1 = ce qui est devant, 0 = tout */
void coupe(){if(uCo_*vA<0.)discard;}
vec3 geo(){return normalize(cross(dFdx(vP),dFdy(vP)));}
vec3 normale(vec3 V,out vec3 G){G=geo();if(dot(G,V)<0.)G=-G;vec3 N=normalize(vN+1e-9);if(dot(N,G)<0.)N=-N;
 if(uDr.y>.5){vec3 dp=dFdx(vP),dq=dFdy(vP);vec2 du=dFdx(vU),dv=dFdy(vU);vec3 a=cross(dq,N),b=cross(N,dp),T=a*du.x+b*dv.x,B=a*du.y+b*dv.y;float m=max(dot(T,T),dot(B,B));if(m>1e-20){vec3 n=texture(tN,vU).xyz*2.-1.;float k=inversesqrt(m);N=normalize(T*k*n.x-B*k*n.y+N*max(n.z,.2));}}
 return N;}
`;

const FS_REEL = `uniform sampler2D tAo;uniform sampler2DShadow tOm;uniform mat4 uOm;uniform vec4 uAo,uL,uBal;uniform float uN_,uRe,uSe;
/* le bois : des cernes et des veines dans la masse, comme si l'objet y était taillé */
vec3 bois(vec3 p,out float r){p*=uOb.x;vec3 q=p+.10*vec3(br(p*2.3),br(p*2.3+7.),0.);float d=length(q.xy*vec2(1.,1.3)+vec2(.55,1.3))*24.+br(p*vec3(2.4,2.4,.6))*3.4;float c=fract(d),n=br(vec3(floor(d)*1.7,2.,5.));c=smoothstep(0.,.86,c)*smoothstep(1.,.93,c);float f=br(p*vec3(95.,95.,4.)),g=br(p*vec3(230.,230.,7.));r=.30+.22*f;return mix(vec3(.115,.046,.018),vec3(.40,.195,.082),(.30+.45*c)*(.7+.6*n))*(.62+.42*f+.26*g);}
/* l'ombre des creux est calculée deux fois moins fine ; on ne la lit qu'à la même profondeur, sinon elle bave sur les bords */
float creux(){vec2 s=vec2(textureSize(tAo,0));vec2 q=gl_FragCoord.xy*uAo.xy*s-.5,f=fract(q);ivec2 i=ivec2(floor(q)),m=ivec2(s)-1;float z=1./gl_FragCoord.w,a=0.,w=0.;for(int k=0;k<4;k++){ivec2 e=ivec2(k&1,k>>1);vec2 t=texelFetch(tAo,clamp(i+e,ivec2(0),m),0).xy;vec2 g=mix(1.-f,f,vec2(e));float p=(g.x*g.y+.02)*exp(-abs(t.y-z)*uAo.z);a+=t.x*p;w+=p;}return w>1e-4?a/w:1.;}
float ombre(vec3 G,float nl){vec4 q=uOm*vec4(vP+G*uL.w*(1.6-nl),1.);vec3 p=q.xyz*.5+.5;p.z-=.0012;if(any(greaterThan(abs(p-.5),vec3(.499))))return 1.;float a=ign(gl_FragCoord.xy+uN_*5.588)*6.2832,s=0.;mat2 R=mat2(cos(a),sin(a),-sin(a),cos(a));
 for(int i=0;i<9;i++){float r=sqrt((float(i)+.5)/9.),t=float(i)*2.399963;s+=texture(tOm,vec3(p.xy+R*(vec2(cos(t),sin(t))*r)*uBal.w,p.z));}return s/9.;}
void main(){coupe();vec4 im=texture(tC,vU);float al=uC.a*im.a;if(uDr.x>0.&&al<uDr.x||uOb.y>0.&&al>=uOb.y)discard;
 vec3 V=normalize(uO-vP),G,N=normale(V,G);
 vec3 alb=min(uC.rgb*im.rgb*mix(vec3(1.),pow(vC,vec3(2.2)),uDr.z),vec3(.90));vec4 mr=texture(tM,vU);float me=uMR.x*mr.b,ru=uMR.y*mr.g,cuit=uMR.w;
 if(uDr.w>.5){float r2;alb=bois(vO,r2);ru=r2;me=0.;}
 alb=mix(alb,vT.rgb*mix(1.,.35+.65*sqrt(dot(alb,vec3(.33))),.55*(1.-me)),vT.a);
 /* une normale qui tremble d'un pixel à l'autre sème des étincelles : on élargit le reflet d'autant */
 vec3 dx=dFdx(N),dy=dFdy(N);ru=clamp(ru,.045,1.);ru=sqrt(sqrt(ru*ru*ru*ru+min(.6*(dot(dx,dx)+dot(dy,dy)),.16)));
 vec3 L=uL.xyz;float nv=clamp(dot(N,V),1e-3,1.),nl=dot(N,L),gl=dot(G,L),ao=creux();
 if(uAo.w>0.)ao*=1.-uAo.w*exp(-max(vP.y,0.)*5.)*sat(.55-.65*N.y);
 float om=gl>0.&&nl>0.?ombre(G,gl):0.;
 vec3 f0=mix(vec3(.04),alb,me),di=alb*(1.-me);vec2 b=brdf(nv,ru);vec3 fs=f0*b.x+b.y;fs*=1.+f0*(1./max(b.x+b.y,.05)-1.);
 /* la lumière rebondit dans les creux : ils prennent la couleur de la matière, pas du noir */
 vec3 aa=max(vec3(ao),((ao*(2.0404*alb-.3324)-(4.7951*alb-.6417))*ao+(2.7552*alb+.6903))*ao);
 vec3 R=reflect(-V,N);float so=sat(pow(nv+ao,exp2(-16.*ru-1.))-1.+ao)*sat(1.+1.6*dot(R,G));
 /* la grande fenêtre se reflète aussi : à l'ombre, son reflet s'éteint en partie */
 float ck=sat(dot(R,L)*3.-1.9);vec3 sp=env(R,ru)*mix(1.,mix(.25,1.,om),ck*(.35+.65*ru)),K=vec3(1.,.985,.96)*uBal.x;
 vec3 c=di*(irr(N)*uSe*aa+K*sat(nl)*om)+sp*fs*so;
 if(cuit>0.)c=mix(c,di*(.62+.55*irr(N)*aa+.38*K*sat(nl*.6+.4)*mix(.72,1.,om))+sp*fs*so*.5,cuit);
 if(uMR.z>0.){float k=uMR.z*(.04+.96*pow(1.-nv,5.));c=c*(1.-k)+env(R,.03)*k*so;}
 /* un liseré : une matière noire se détache du fond noir */
 c+=uBal.y*pow(1.-nv,3.5)*env(normalize(R+N*.35-V*.5),.45)*so*(1.-.5*me);
 c+=uEm.rgb*texture(tE,vU).rgb*1.35;c*=uBal.z;
 /* la pièce désignée : la lumière du Trait en suit le bord ; les autres s'effacent */
 c=mix(c,vec3(dot(c,vec3(.3,.5,.2)))*.24,uFi.z*(1.-vW)*.92)+iris(.15+vP.y*.35)*(.06+1.5*pow(1.-nv,2.4))*uFi.z*vW;
 if(uFi.x>0.)c+=mix(iris(vP.x*.22+vP.y*.3+.1),vec3(1.),.45)*exp(-abs(vA)*uFi.y)*uFi.x;
 float a=mix(1.,al,uOb.z);if(uRe>0.)a*=exp(vP.y*uRe);o=vec4(ton(c)*a,a);}`;

/* LE VERRE : ce qui est derrière, dévié et teinté, et le studio qui glisse dessus. uVe : 0 = parois du fond, 1 = paroi de devant ; uOp : ce qu'il a d'opaque (un liquide) */
const FS_VERRE = `uniform sampler2D tFo;uniform vec4 uVe;uniform mat3 uVu;
void main(){coupe();vec3 V=normalize(uO-vP),G,N=normale(V,G);vec4 im=texture(tC,vU);vec3 t=mix(uC.rgb*im.rgb*mix(vec3(1.),pow(vC,vec3(2.2)),uDr.z),vT.rgb,vT.a);float op=uVe.y,ru=max(uMR.y*texture(tM,vU).g,.02),nv=clamp(abs(dot(N,V)),1e-3,1.),k=1.-nv,k2=k*k,F=.045+.955*k2*k2*k;
 vec3 R=reflect(-V,N),s=env(R,ru)*F*1.5+env(refract(-V,N,.75),max(ru,.10))*(.07+.24*k2);
 vec3 abso=pow(clamp(t,.02,1.),vec3(mix(.35,1.6,k2)));
 if(uVe.x<.5){float a=(.05+.30*k2*k)*(1.-.4*op);o=vec4(ton(s*.8*uVe.w),a);}
 else{vec3 n=uVu*N;vec2 q=gl_FragCoord.xy*uVe.z*vec2(1.)/vec2(textureSize(tFo,0));/* le bord d'un verre plie l'image, son centre la laisse passer */vec2 d=-n.xy*(.012+.085*k2*k);vec4 f=textureLod(tFo,q+d,ru*6.);
  vec3 c=f.rgb*abso*(1.-F);c=mix(c,ton(t*(irr(N)*.9+.25)),op*op*.85);float a=max(f.a,max(op*op*.9,.10+.55*k2*k));
  vec3 e=s*uVe.w;e=mix(e,vec3(dot(e,vec3(.33)))*.3,uFi.z*(1.-vW)*.9)+iris(.15+vP.y*.35)*(.05+1.3*k2)*uFi.z*vW;if(uFi.x>0.)e+=mix(iris(vP.x*.22+vP.y*.3+.1),vec3(1.),.45)*exp(-abs(vA)*uFi.y)*uFi.x;
  o=vec4(c+ton(e)*(1.-c*.6),a);}}`;

/* LE RENDU « HOLO » : l'objet dans la matière du Trait. Un verre fumé que la lumière dessine : irisé là où la surface fuit, presque rien de face, et les arêtes en fil de chrome par-dessus. */
/* uHo : passe (0 le fond, 1 la surface, 2 l'esquisse de l'entrée), éclat, opacité de face, fondu du reflet ; uEs : de combien l'esquisse devance la matière */
const FS_HOLO = `uniform vec4 uHo;uniform float uEs;
void main(){coupe();vec4 im=texture(tC,vU);if(uDr.x>0.&&uC.a*im.a<uDr.x)discard;vec3 V=normalize(uO-vP),G,N=normale(V,G);float nv=clamp(dot(N,V),0.,1.),k=1.-nv;
 vec3 te=mix(iris(.04+.13*vP.y+.24*vP.x+.34*k),vT.rgb*1.4,vT.a);te=mix(te,vec3(dot(te,vec3(.33))),.28);
 N=normalize(mix(G,N,.4));nv=clamp(dot(N,V),0.,1.);k=1.-nv;
 if(uHo.x>1.5){float f=smoothstep(-uEs,-uEs+.16,vA);vec3 c=(mix(vec3(.9,.93,1.),te,.55)*(.9*pow(k,4.4)+.35*exp(-abs(vA+uEs-.05)*18.)*k)+te*.004)*f*uHo.y;c=ton(c);o=vec4(c,f*pow(k,2.)*.5);return;}
 if(uHo.x<.5){/* ce qui est derrière : à peine deviné */float g=pow(k,3.);o=vec4(te*g*.10*uHo.y*(1.-uFi.z*(1.-vW)*.8),0.);return;}
 vec3 R=reflect(-V,N),s=env(R,.07);float F=.075+.925*pow(k,4.);
 vec3 c=s*F*mix(vec3(.93,.96,1.),te*1.5,.05+.45*k*k)*1.15+te*(.30*pow(k,3.4)+.012)+env(N,.85)*mix(vec3(.5,.52,.56),te,.25)*.06;
 /* une matière imprimée (cadran, étiquette, touches) est gravée dans le verre */if(textureSize(tC,0).x>8){float l=dot(im.rgb,vec3(.3,.55,.15));c+=mix(vec3(.9,.94,1.),te,.4)*smoothstep(.12,1.,pow(l,.45))*.20*(1.-.6*k);}
 c=mix(c,c*.22,uFi.z*(1.-vW))+te*uFi.z*vW*(.12+.8*k*k);if(uFi.x>0.)c+=mix(te,vec3(1.),.4)*exp(-abs(vA)*uFi.y)*uFi.x;
 c=ton(c*uHo.y);float a=mix(uHo.z,.94,pow(k,2.2));if(uHo.w>0.)a*=exp(vP.y*uHo.w);o=vec4(c*(uHo.w>0.?exp(vP.y*uHo.w):1.),a);}`;

/* LE TRAIT : chaque arête de l'objet est un fil de chrome de largeur constante. Il accroche la lumière comme le Trait lui-même : l'éclat court dessus quand l'objet tourne. */
const VS_TRAIT = `#version 300 es
precision highp float;precision highp int;precision highp sampler2D;
in vec2 aQ;in vec4 iA;in vec4 iB;uniform sampler2D uG;uniform mat4 uVP,uMo;uniform vec4 uFr,uTr;uniform vec3 uO,uLs;out float vX,vA,vL;out vec3 vP;flat out vec4 vT;flat out float vW;
/* iA = départ + x de l'arrivée ; iB = suite, netteté, pièce */
void main(){int g=int(iB.w);vec4 a=texelFetch(uG,ivec2(0,g),0),b=texelFetch(uG,ivec2(1,g),0),c=texelFetch(uG,ivec2(2,g),0),e=texelFetch(uG,ivec2(3,g),0);vT=texelFetch(uG,ivec2(4,g),0);vW=texelFetch(uG,ivec2(5,g),0).x;
 vec4 p=vec4(iA.xyz,1.),q=vec4(iA.w,iB.xy,1.);vec3 A=(uMo*vec4(dot(a,p),dot(b,p),dot(c,p),1.)).xyz,B=(uMo*vec4(dot(a,q),dot(b,q),dot(c,q),1.)).xyz,P=mix(A,B,aQ.x),T=normalize(B-A+1e-9),V=normalize(uO-P);
 vec4 u=uVP*vec4(A,1.),v=uVP*vec4(B,1.),w=mix(u,v,aQ.x);vec2 d=(v.xy/v.w-u.xy/u.w)*uTr.xy;float l=length(d);d=l>1e-5?d/l:vec2(1.,0.);vec2 n=vec2(-d.y,d.x);
 float s=(P.y-uFr.y)*uFr.z;vA=uFr.x-s;if(e.x<1.)vA=min(vA,e.x*1.24-.12-(s-e.y)*e.z);vX=aQ.y;vP=P;
 vec3 H=normalize(uLs+V);float th=dot(T,H);vL=iB.z*(.34+1.25*pow(max(1.-th*th,0.),46.));
 w.xy+=(n*aQ.y*uTr.z+d*(aQ.x*2.-1.)*uTr.z*.6)/uTr.xy*w.w*2.;w.z-=uTr.w*w.w;gl_Position=e.w>.5?vec4(2.,2.,2.,1.):w;}`;
const FS_TRAIT = `in float vX,vA,vL;in vec3 vP;flat in vec4 vT;flat in float vW;out vec4 o;uniform vec4 uTi,uFi;
/* uTi : intensité, part d'irisé, avance du trait sur la matière, ce qu'il en reste derrière elle */
void main(){float a=1.-smoothstep(.35,1.,abs(vX));vec3 te=mix(iris(.10+.13*vP.y+.24*vP.x),vT.rgb*1.4,vT.a);vec3 c=mix(vec3(.93,.95,1.),te*1.35,uTi.y)*vL*uTi.x;
 float f=1.;if(uTi.z>0.){f=smoothstep(-uTi.z,-uTi.z+.10,vA);f*=mix(1.,uTi.w,smoothstep(-.01,.10,vA));f+=.9*exp(-abs(vA+uTi.z-.05)*22.)*step(-uTi.z,vA);}
 c*=f*mix(1.,mix(.25,1.5,vW),uFi.z);c=ton(c)*a;o=vec4(c,max(c.r,max(c.g,c.b))*.6);}`;

/* LE SOL : pas de plateau, pas d'anneau. Une nappe de lumière à peine posée, l'ombre de contact, et le reflet de l'objet comme sur du verre noir. */
const VS_SOL = `#version 300 es
precision highp float;in vec2 aQ;uniform mat4 uVP;uniform vec4 uSo;out vec3 vP;out vec2 vQ;void main(){vQ=aQ;vP=vec3(aQ.x*uSo.x,0.,aQ.y*uSo.x);gl_Position=uVP*vec4(vP,1.);}`;
const FS_SOL = `in vec3 vP;in vec2 vQ;out vec4 o;uniform sampler2D tCo,tRe;uniform sampler2DShadow tOm;uniform mat4 uOm;uniform vec4 uSo,uSl;uniform float uPo;uniform mat2 uTo;uniform vec2 uEc;uniform vec3 uO;uniform float uN_;
void main(){float d=length(vP.xz)/uSo.y,bord=smoothstep(1.,.35,length(vQ));vec2 q=uTo*vP.xz/uSo.z*.5+.5;vec2 s=texture(tCo,q).rg;if(any(greaterThan(abs(q-.5),vec2(.5))))s=vec2(0.);
 float om=1.-(1.-.86*s.r)*(1.-.62*s.g);om*=uSl.x*uSl.y;
 float a0=ign(gl_FragCoord.xy+uN_*5.588)*6.2832;mat2 R=mat2(cos(a0),sin(a0),-sin(a0),cos(a0));
 if(uPo>0.){vec4 w=uOm*vec4(vP,1.);vec3 p=w.xyz*.5+.5;p.z-=.002;float s2=0.;for(int i=0;i<8;i++){float k=sqrt((float(i)+.5)/8.),t=float(i)*2.399963;s2+=texture(tOm,vec3(p.xy+R*vec2(cos(t),sin(t))*k*.022,p.z));}vec2 z=smoothstep(.5,.42,abs(p.xy-.5));om=max(om,(1.-s2/8.)*uPo*z.x*z.y*uSl.y);}
 vec3 l=(uFd[0]*.75+vec3(.018))*exp(-d*d*1.5)*uSl.w*uSl.y*bord;
 /* le reflet s'élargit et s'éteint en s'éloignant du contact */
 vec4 r=vec4(0.);if(uSl.z>0.){vec2 e=gl_FragCoord.xy*uEc,px=1./vec2(textureSize(tRe,0));for(int i=0;i<8;i++){float k=sqrt((float(i)+.5)/8.),t=float(i)*2.399963;r+=texture(tRe,e+R*vec2(cos(t),sin(t))*k*px*uSo.w);}r/=8.;vec3 V=normalize(uO-vP);r*=uSl.z*uSl.y*(.16+.84*pow(1.-V.y,3.))*bord;}
 float g=(ign(gl_FragCoord.xy+uN_*3.1)-.5)/255.;l=ton(l*(1.-om*.9)*(1.-r.a));
 /* la lueur s'éteint avant le bord de la toile : jamais de rectangle visible dans la page */
 vec2 ec=gl_FragCoord.xy*uEc*2.-1.;ec*=ec;float b1=(1.-ec.x)*(1.-ec.x)*(1.-ec.x*.5)*(1.-ec.y),b2=(1.-ec.x*ec.x)*(1.-ec.y*ec.y);o=vec4(max(l*b1+r.rgb*b2+g*b1,0.),max(om*.88,r.a*.6)*b2);}`;

/* ---------- passes de service ---------- */
const FS_PROF = `uniform mat3 uVu;void main(){coupe();if(uDr.x>0.&&uC.a*texture(tC,vU).a<uDr.x)discard;vec3 G=geo(),N=normalize(vN+1e-9);if(dot(G,uO-vP)<0.)G=-G;if(dot(N,G)<0.)N=-N;o=vec4(uVu*N,1./gl_FragCoord.w);}`;
const FS_RIEN = `void main(){coupe();if(uDr.x>0.&&uC.a*texture(tC,vU).a<uDr.x)discard;o=vec4(0.);}`;
/* vue de dessous : à quelle hauteur commence l'objet, au-dessus de chaque point du sol */
const FS_SOUS = `uniform float uHa;void main(){coupe();if(uDr.x>0.&&uC.a*texture(tC,vU).a<uDr.x)discard;float h=max(vP.y,0.)/uHa;o=vec4(exp(-h*26.),exp(-h*3.4)*uOb.w,0.,1.);}`;
/* l'ombre des creux (McGuire, « Scalable Ambient Obscurance ») : douze regards autour de chaque point */
const FS_AO = `in vec2 v;out vec4 o;uniform sampler2D x;uniform vec4 uPj;uniform vec3 uAp;uniform float uN_;
vec3 po(ivec2 p,float z){vec2 q=(vec2(p)+.5)/vec2(textureSize(x,0))*2.-1.;return vec3(q*uPj.xy*z,-z);}
void main(){ivec2 p=ivec2(gl_FragCoord.xy),m=textureSize(x,0)-1;vec4 t=texelFetch(x,p,0);if(t.w<=0.){o=vec4(1.,0.,0.,1.);return;}vec3 P=po(p,t.w),N=normalize(t.xyz);float R=uAp.x,r2=R*R,px=uPj.z*R/t.w,a=ign(gl_FragCoord.xy+uN_*5.588)*6.2832,s=0.;
 for(int i=0;i<12;i++){float k=(float(i)+.5+.4*fract(a*3.))/12.5,g=a+k*6.2832*5.;k=k*k*.75+k*.25;ivec2 q=p+ivec2(vec2(cos(g),sin(g))*max(k*px,1.+float(i)*.4));if(any(lessThan(q,ivec2(0)))||any(greaterThan(q,m)))continue;float z=texelFetch(x,q,0).w;if(z<=0.)continue;vec3 d=po(q,z)-P;float d2=dot(d,d),n=dot(d,N),f=max(r2-d2,0.)/r2;s+=f*f*f*max((n-uAp.y*t.w)/(sqrt(d2)+.004),0.);}
 o=vec4(pow(sat(1.-s*uAp.z/12.),1.25),t.w,0.,1.);}`;
const FS_AOF = `in vec2 v;out vec4 o;uniform sampler2D x;uniform vec2 d;uniform float uZ;
void main(){ivec2 p=ivec2(gl_FragCoord.xy),m=textureSize(x,0)-1,e=ivec2(d);vec2 c=texelFetch(x,p,0).xy;if(c.y<=0.){o=vec4(1.,0.,0.,1.);return;}float a=c.x*.22,w=.22;for(int i=1;i<4;i++){float g=i==1?.19:i==2?.13:.07;for(int s=-1;s<2;s+=2){vec2 t=texelFetch(x,clamp(p+e*i*s,ivec2(0),m),0).xy;float k=t.y>0.?g*exp(-abs(t.y-c.y)*uZ):0.;a+=t.x*k;w+=k;}}o=vec4(a/w,c.y,0.,1.);}`;
const FS_FLOU = `in vec2 v;out vec4 o;uniform sampler2D x;uniform vec2 d;uniform vec2 uRa;void main(){vec2 c=vec2(0.);float w=0.;for(int i=-7;i<8;i++){float t=float(i)/7.,g=exp(-t*t*2.4);c.r+=texture(x,v+d*t*uRa.x).r*g;c.g+=texture(x,v+d*t*uRa.y).g*g;w+=g;}o=vec4(c/w,0.,1.);}`;
/* l'environnement, flouté comme le ferait une surface de plus en plus rugueuse (GGX) ; puis la lumière qui arrive de partout sur une face mate */
const FS_GGX = `uniform samplerCube uX;uniform float uR,uT_;`+ FACE + `void main(){vec3 n=dir(v),a=normalize(cross(abs(n.y)<.9?vec3(0.,1.,0.):vec3(1.,0.,0.),n)),b=cross(n,a),c=vec3(0.);float w=0.,al=uR*uR;for(int i=0;i<48;i++){float u=(float(i)+.5)/48.,f=float(i)*2.399963,ct=sqrt((1.-u)/(1.+(al*al-1.)*u)),st=sqrt(1.-ct*ct);vec3 h=a*cos(f)*st+b*sin(f)*st+n*ct,l=2.*ct*h-n;float nl=dot(n,l);if(nl>0.){float d=ct*ct*(al*al-1.)+1.,D=al*al/(PI*d*d),pdf=D*.25+1e-4,lod=.5*log2(6.*uT_*uT_/(48.*pdf*4.*PI));c+=textureLod(uX,l,max(lod+.5,0.)).rgb*nl;w+=nl;}}o=vec4(c/max(w,1e-3),1.);}`;
const FS_IRR = `uniform samplerCube uX;`+ FACE + `void main(){vec3 n=dir(v),a=normalize(cross(abs(n.y)<.9?vec3(0.,1.,0.):vec3(1.,0.,0.),n)),b=cross(n,a),c=vec3(0.);for(int i=0;i<64;i++){float u=(float(i)+.5)/64.,f=float(i)*2.399963,r=sqrt(u);c+=textureLod(uX,a*cos(f)*r+b*sin(f)*r+n*sqrt(1.-u),4.).rgb;}o=vec4(c/64.,1.);}`;
const FS_COPIE = `in vec2 v;out vec4 o;uniform sampler2D x;void main(){o=texture(x,v);}`;
const FS_BAISSE = `in vec2 v;out vec4 o;uniform sampler2D x;uniform vec4 d;void main(){vec4 c=texture(x,v)*.25;for(int i=0;i<4;i++){vec2 e=vec2(float(i&1)*2.-1.,float(i>>1)*2.-1.);c+=texture(x,v+e*d.xy)*.1875;}c*=d.w;if(d.z>0.){float m=max(c.r,max(c.g,c.b));c.rgb*=smoothstep(.84,1.,m);}o=vec4(c.rgb,1.);}`;
const FS_FIN = `in vec2 v;out vec4 o;uniform sampler2D x,b,b2;uniform vec4 k;void main(){vec4 c=texture(x,v)*k.x;vec3 h=(texture(b,v).rgb*.55+texture(b2,v).rgb*.45)*k.y;c.rgb+=h*(1.-c.rgb);c.rgb+=(ign(gl_FragCoord.xy)-.5)/255.*step(.002,c.a+c.g);o=vec4(max(c.rgb,0.),c.a)*k.z;}`;
/* quelle pièce sous le doigt ? */
const FS_QUI = `flat in float vI;in vec3 vP;layout(location=0) out vec4 o;void main(){o=vec4(mod(vI,256.)/255.,floor(vI/256.)/255.,0.,1.);}`;
const VS_QUI = `#version 300 es
precision highp float;precision highp int;precision highp sampler2D;
in vec3 aP;in uint aG;uniform sampler2D uG;uniform mat4 uVP,uMo;flat out float vI;out float vZ;void main(){int g=int(aG);vec4 p=vec4(aP,1.);gl_Position=uVP*uMo*vec4(dot(texelFetch(uG,ivec2(0,g),0),p),dot(texelFetch(uG,ivec2(1,g),0),p),dot(texelFetch(uG,ivec2(2,g),0),p),1.);vI=float(g);if(texelFetch(uG,ivec2(3,g),0).w>.5)gl_Position=vec4(2.,2.,2.,1.);}`;

/* ---------- la carte graphique ---------- */
function carte(gl) {
  const HDR = !!(gl.getExtension('EXT_color_buffer_float') || gl.getExtension('EXT_color_buffer_half_float')), PAR = gl.getExtension('KHR_parallel_shader_compile'), ANI = gl.getExtension('EXT_texture_filter_anisotropic');
  const F16 = HDR ? gl.RGBA16F : gl.RGBA8, T16 = HDR ? gl.HALF_FLOAT : gl.UNSIGNED_BYTE; let octets = 0; const POIDS = new Map(), pese = (o, n) => { octets += n; POIDS.set(o, n); return o; }, jette = (o, f) => { if (!o) return; octets -= POIDS.get(o) || 0; POIDS.delete(o); f.call(gl, o); };
  const prog = (vs, fs, attr = ['p']) => { const p = gl.createProgram(), S = [[gl.VERTEX_SHADER, vs], [gl.FRAGMENT_SHADER, fs]].map(([k, s]) => { const x = gl.createShader(k); gl.shaderSource(x, s); gl.compileShader(x); gl.attachShader(p, x); return x; }); attr.forEach((n, i) => gl.bindAttribLocation(p, i, n)); gl.linkProgram(p); return { p, S, u: {}, pret: false }; };
  const pret = o => { if (o.pret) return true; if (gl.isContextLost()) return false; if (PAR && !gl.getProgramParameter(o.p, PAR.COMPLETION_STATUS_KHR)) return false; if (!gl.getProgramParameter(o.p, gl.LINK_STATUS)) { console.error('programme', o.S.map(s => gl.getShaderInfoLog(s)).join(' ') || gl.getProgramInfoLog(o.p)); throw Error('programme graphique refusé'); }
    for (let i = gl.getProgramParameter(o.p, gl.ACTIVE_UNIFORMS); i--;) { const a = gl.getActiveUniform(o.p, i).name.replace('[0]', ''); o.u[a] = gl.getUniformLocation(o.p, a); } o.S.forEach(s => gl.deleteShader(s)); return o.pret = true; };
  const tri = gl.createVertexArray(), bt = gl.createBuffer(); gl.bindVertexArray(tri); gl.bindBuffer(gl.ARRAY_BUFFER, bt); gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW); gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0); gl.bindVertexArray(null);
  function cible(w, h, { fmt = gl.RGBA8, typ = gl.UNSIGNED_BYTE, ms = 0, prof = 0, lin = true, mip = false } = {}) { w = max(2, round(w)); h = max(2, round(h)); const f = gl.createFramebuffer(), oc = fmt === gl.RGBA16F ? 8 : 4, t = pese(gl.createTexture(), w * h * oc * (mip ? 1.33 : 1)), X = []; gl.bindTexture(gl.TEXTURE_2D, t); gl.texStorage2D(gl.TEXTURE_2D, mip ? 1 + Math.floor(Math.log2(max(w, h))) : 1, fmt, w, h);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, mip ? gl.LINEAR_MIPMAP_LINEAR : lin ? gl.LINEAR : gl.NEAREST); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, lin ? gl.LINEAR : gl.NEAREST); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    gl.bindFramebuffer(gl.FRAMEBUFFER, f); gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, t, 0); const rb = (k, a, s, o) => { const r = pese(gl.createRenderbuffer(), w * h * o * max(1, s)); gl.bindRenderbuffer(gl.RENDERBUFFER, r); s ? gl.renderbufferStorageMultisample(gl.RENDERBUFFER, s, k, w, h) : gl.renderbufferStorage(gl.RENDERBUFFER, k, w, h); gl.framebufferRenderbuffer(gl.FRAMEBUFFER, a, gl.RENDERBUFFER, r); X.push(r); };
    let m = null; if (ms) { ms = max(0, ...[...(gl.getInternalformatParameter(gl.RENDERBUFFER, fmt, gl.SAMPLES) || [])].filter(k => k <= ms)); if (ms > 1) { m = gl.createFramebuffer(); gl.bindFramebuffer(gl.FRAMEBUFFER, m); rb(fmt, gl.COLOR_ATTACHMENT0, ms, oc); rb(gl.DEPTH_COMPONENT24, gl.DEPTH_ATTACHMENT, ms, 4); } } if (!m && prof) rb(gl.DEPTH_COMPONENT24, gl.DEPTH_ATTACHMENT, 0, 4); return { f, m, t, X, w, h, mip }; }
  const libere = c => { if (!c) return; jette(c.t, gl.deleteTexture); c.X.forEach(r => jette(r, gl.deleteRenderbuffer)); gl.deleteFramebuffer(c.f); if (c.m) gl.deleteFramebuffer(c.m); };
  function ombre(n) { const t = pese(gl.createTexture(), n * n * 4), f = gl.createFramebuffer(); gl.bindTexture(gl.TEXTURE_2D, t); gl.texStorage2D(gl.TEXTURE_2D, 1, gl.DEPTH_COMPONENT24, n, n); for (const [k, v] of [[gl.TEXTURE_MIN_FILTER, gl.LINEAR], [gl.TEXTURE_MAG_FILTER, gl.LINEAR], [gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE], [gl.TEXTURE_COMPARE_MODE, gl.COMPARE_REF_TO_TEXTURE], [gl.TEXTURE_COMPARE_FUNC, gl.LEQUAL]]) gl.texParameteri(gl.TEXTURE_2D, k, v);
    gl.bindFramebuffer(gl.FRAMEBUFFER, f); gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.TEXTURE_2D, t, 0); gl.drawBuffers([gl.NONE]); gl.readBuffer(gl.NONE); return { f, t, X: [], w: n, h: n }; }
  const vise = (c, ms) => { gl.bindFramebuffer(gl.FRAMEBUFFER, c ? ms && c.m || c.f : null); if (c) gl.viewport(0, 0, c.w, c.h); }, tex = (n, t, u, k = gl.TEXTURE_2D) => { if (u === undefined) return; gl.activeTexture(gl.TEXTURE0 + n); gl.bindTexture(k, t); gl.uniform1i(u, n); };
  const plein = () => { gl.bindVertexArray(tri); gl.drawArrays(gl.TRIANGLES, 0, 3); }, pixel = (r, g, b, a) => { const t = pese(gl.createTexture(), 4); gl.bindTexture(gl.TEXTURE_2D, t); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, 1, 1, 0, gl.RGBA, gl.UNSIGNED_BYTE, new Uint8Array([r, g, b, a])); return t; };
  return { gl, HDR, ANI, F16, T16, prog, pret, cible, libere, ombre, vise, tex, plein, pixel, pese, jette, get octets() { return octets; } };
}

/* Le lecteur travaille dans un Worker : une page qui lit 13 Mo ne perd pas une image. Un fichier piégé qui tournerait sans fin est coupé au bout de vingt secondes. */
let atelier = null, suite = 0; const attente = new Map();
function lis(buf, opts) {
  if (atelier === null) { try { const u = URL.createObjectURL(new Blob(['"use strict";const L=(' + LECTEUR + ')();onmessage=async e=>{const{n,b,o}=e.data;try{const m=await L.lit(b,o),T=new Set();const vu=x=>{if(x&&x.buffer instanceof ArrayBuffer)T.add(x.buffer);else if(typeof ImageBitmap==="function"&&x instanceof ImageBitmap)T.add(x)};for(const p of m.pieces){[p.positions,p.normales,p.uv,p.couleurs,p.indices].forEach(vu);Object.values(p.matiere).forEach(vu)}Object.values(m.gpu).forEach(vu);postMessage({n,m},[...T])}catch(x){postMessage({n,e:{code:x.code||"abime",m:String(x.message||x).slice(0,160)}})}}'], { type: 'text/javascript' })); atelier = new Worker(u); setTimeout(() => URL.revokeObjectURL(u), 4000);
      atelier.onmessage = ({ data: { n, m, e } }) => { const a = attente.get(n); if (!a) return; attente.delete(n); clearTimeout(a.t); e ? a.non(Object.assign(Error(e.m), { code: e.code })) : a.oui(m); }; atelier.onerror = e => { e.preventDefault?.(); coupe('abime'); }; } catch { atelier = false; } }
  if (!atelier) return L0.lit(buf, opts).catch(e => { throw e.code ? e : Object.assign(Error(String(e.message || e)), { code: 'abime' }); });
  return new Promise((oui, non) => { const n = ++suite; attente.set(n, { oui, non, t: setTimeout(() => coupe('lent'), 20000) }); try { atelier.postMessage({ n, b: buf, o: opts }); } catch (e) { attente.delete(n); non(Object.assign(Error('mémoire insuffisante'), { code: 'lourd' })); } });
}
function coupe(code) { atelier?.terminate?.(); atelier = null; for (const a of attente.values()) { clearTimeout(a.t); a.non(Object.assign(Error('lecture interrompue'), { code })); } attente.clear(); }

/* ================= LA MAIN : l'objet posé, tourné, écarté ================= */
window.OrynObjet3D = (cv, { app, K } = {}) => {
  const gl = cv.getContext('webgl2', { alpha: true, antialias: false, depth: false, stencil: false, premultipliedAlpha: true, powerPreference: 'high-performance' }); if (!gl) return null;
  const ui = app?.ui || {}, petit = matchMedia('(max-width:760px),(hover:none)').matches, calme = () => !!ui.calme?.(), actif = () => vu && !mort && !document.hidden && (ui.enScene ? ui.enScene() : true) && !ui.feuille?.();
  const dit = new Set(), etiq = new Set(), parle = e => { for (const f of dit) try { f(e); } catch (x) { console.warn('objet', x); } };
  let G = null, P = {}, vu = true, mort = false, raf = 0, dern = 0, W = 0, H = 0, dpr = 1, perdu = false;
  const A = { cle: '', pal: null, fonds: null, mat: null };

  /* ---------- ce qui est posé ---------- */
  const NT = 512; let mail = null, PI_ = [], GR = [], paquets = [], tab = new Float32Array(NT * 24), tabSale = true, k0 = 1, Rp = L0.trs([0, 0, 0], [0, 0, 0, 1], [1, 1, 1]), cen = [0, 0, 0], prof0 = [], prof1 = [], bas0 = 0, bas1 = 0, haut0 = 1, flotte = 0, texs = new Map(), file = [];
  const V = { yaw: 0, tan: .2, vy: 0, vt: 0, zo: 1, px: 0, py: 0, ecl: 0, eclV: 0, auto: false, vise: 0, D: 5, ty: .5, spin: 0 }, B = { yaw: null, tan: null, zo: null, px: null, py: null, ecl: 0, vise: null }, REP = { yaw: -.55, tan: .2 };
  const RIEN = { r: 'rien', m: null }; let look = { r: 'reel', m: null }, ancien = null, fr = { v: 9, t: 0, d: 0, entree: false }, entre = 0, sens = 1, dernGeste = -1e9, dernAuto = 0, sale = { env: true, sol: true }, animT = 0, anime = false;
  let n = 0, q = 1, lents = 0, vues = 0, dernT = null; const NB = 24, stats = { ms: 0, images: 0, lire: 0, poser: 0, passes: 0 };

  /* ---------- la carte graphique, refaite à neuf si elle est reprise ---------- */
  function prepare() {
    G = carte(gl); const o = ['aP', 'aN', 'aU', 'aC', 'aG'], T = TETE + POINT;
    P = { monde: G.prog(PLEIN, TETE + MONDE + FACE + 'void main(){o=vec4(min(max(monde(dir(v)),0.),vec3(60.)),1.);}'), ggx: G.prog(PLEIN, TETE + FS_GGX), irr: G.prog(PLEIN, TETE + FS_IRR), fin: G.prog(PLEIN, TETE + FS_FIN), copie: G.prog(PLEIN, TETE + FS_COPIE), trait: G.prog(VS_TRAIT, TETE + FS_TRAIT, ['aQ', 'iA', 'iB']), sol: G.prog(VS_SOL, TETE + FS_SOL, ['aQ']), rien: G.prog(SOMMET, T + FS_RIEN, o), reel: G.prog(SOMMET, T + MATIERE + FS_REEL, o), prof: G.prog(SOMMET, T + FS_PROF, o), sous: G.prog(SOMMET, T + FS_SOUS, o), ao: G.prog(PLEIN, TETE + FS_AO), aof: G.prog(PLEIN, TETE + FS_AOF), flou: G.prog(PLEIN, TETE + FS_FLOU), baisse: G.prog(PLEIN, TETE + FS_BAISSE), holo: G.prog(SOMMET, T + MATIERE + FS_HOLO, o), verre: G.prog(SOMMET, T + MATIERE + FS_VERRE, o), qui: G.prog(VS_QUI, TETE + FS_QUI.replace('in vec3 vP;', ''), o) };
    G.blanc = G.pixel(255, 255, 255, 255); G.bleu = G.pixel(128, 128, 255, 255); G.vide = G.pixel(0, 0, 0, 0);
    const c = (nb, lv) => { const t = G.pese(gl.createTexture(), nb * nb * 6 * 8 * 1.33); gl.bindTexture(gl.TEXTURE_CUBE_MAP, t); gl.texStorage2D(gl.TEXTURE_CUBE_MAP, lv, G.F16, nb, nb); for (const [k, v] of [[gl.TEXTURE_MIN_FILTER, lv > 1 ? gl.LINEAR_MIPMAP_LINEAR : gl.LINEAR], [gl.TEXTURE_MAG_FILTER, gl.LINEAR], [gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_R, gl.CLAMP_TO_EDGE]]) gl.texParameteri(gl.TEXTURE_CUBE_MAP, k, v); return t; };
    G.env = c(256, 7); G.ir = c(16, 1); G.cube = c; G.fe = gl.createFramebuffer(); G.om = G.ombre(petit ? 1024 : 2048); G.so = [G.cible(256, 256), G.cible(256, 256)]; G.qu = G.cible(160, 160, { prof: 1, lin: false });
    G.tg = G.pese(gl.createTexture(), NT * 6 * 16); gl.bindTexture(gl.TEXTURE_2D, G.tg); gl.texStorage2D(gl.TEXTURE_2D, 1, gl.RGBA32F, 6, NT); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.NEAREST); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.NEAREST);
    G.quad = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, G.quad); gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([0, -1, 1, -1, 0, 1, 1, 1]), gl.STATIC_DRAW); G.vsol = gl.createVertexArray(); gl.bindVertexArray(G.vsol); const bs = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, bs); gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]), gl.STATIC_DRAW); gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0); gl.bindVertexArray(null);
    G.J = {}; sale.env = sale.sol = tabSale = true; texs = new Map(); perdu = false; }
  function couleurs() { if (ui.couleurs) ui.couleurs(A); if (!A.pal) { A.cle = 'chrome'; const h = s => [1, 3, 5].map(i => { const c = parseInt(s.slice(i, i + 2), 16) / 255; return c <= .04045 ? c / 12.92 : ((c + .055) / 1.055) ** 2.4; }); A.pal = ['#2fe3cf', '#8b5cff', '#ff5fd2', '#ffc65a'].flatMap(h); A.fonds = ['#1a1030', '#0a0814', '#040406'].flatMap(h); } sale.env = true; reveille(); }
  const sers = g => { gl.useProgram(g.p); const u = g.u; if (u.uP !== undefined && g.pal !== A.cle) { gl.uniform3fv(u.uP, A.pal); if (u.uFd) gl.uniform3fv(u.uFd, A.fonds); g.pal = A.cle; } return u; };
  function studio() { const S = G.cube(256, 9); const pass = (g, t, l, nb, f) => { const u = sers(g); f?.(u); gl.bindFramebuffer(gl.FRAMEBUFFER, G.fe); gl.viewport(0, 0, nb, nb); for (let i = 0; i < 6; i++) { gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_CUBE_MAP_POSITIVE_X + i, t, l); gl.uniform1i(u.uF, i); G.plein(); } }; gl.disable(gl.BLEND); gl.disable(gl.DEPTH_TEST);
    const ne = .8, m = cl => u => { gl.uniform1f(u.uNe, ne); gl.uniform1f(u.uCl, cl); }, mips = () => { gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_CUBE_MAP, S); gl.generateMipmap(gl.TEXTURE_CUBE_MAP); };
    pass(P.monde, S, 0, 256, m(0)); mips(); pass(P.irr, G.ir, 0, 16, u => G.tex(0, S, u.uX, gl.TEXTURE_CUBE_MAP)); pass(P.monde, S, 0, 256, m(1)); pass(P.monde, G.env, 0, 256, m(1)); mips(); for (let l = 1; l < 7; l++) pass(P.ggx, G.env, l, 256 >> l, u => { G.tex(0, S, u.uX, gl.TEXTURE_CUBE_MAP); gl.uniform1f(u.uR, max(l / 6, .06)); gl.uniform1f(u.uT_, 256); });
    gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_CUBE_MAP_POSITIVE_X, null, 0); G.jette(S, gl.deleteTexture); sale.env = false; }

  /* ---------- géométrie et images vers la carte ---------- */
  function envoie(g) { const v = gl.createVertexArray(), T = [], b = (d, i, c, t, no, ent) => { const x = G.pese(gl.createBuffer(), d.byteLength); gl.bindBuffer(gl.ARRAY_BUFFER, x); gl.bufferData(gl.ARRAY_BUFFER, d, gl.STATIC_DRAW); gl.enableVertexAttribArray(i); ent ? gl.vertexAttribIPointer(i, c, t, 0, 0) : gl.vertexAttribPointer(i, c, t, no, 0, 0); T.push(x); }; gl.bindVertexArray(v);
    b(g.pos, 0, 3, gl.FLOAT, false); b(g.nor, 1, 4, gl.BYTE, true); if (g.uv) b(g.uv, 2, 2, gl.FLOAT, false); if (g.col) b(g.col, 3, 4, gl.UNSIGNED_BYTE, true); b(g.grp, 4, 1, gl.UNSIGNED_SHORT, false, true); const ib = G.pese(gl.createBuffer(), g.idx.byteLength); gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, ib); gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, g.idx, gl.STATIC_DRAW); T.push(ib);
    const w = gl.createVertexArray(); gl.bindVertexArray(w); gl.bindBuffer(gl.ARRAY_BUFFER, G.quad); gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0); const ab = G.pese(gl.createBuffer(), g.ar.byteLength); T.push(ab); gl.bindBuffer(gl.ARRAY_BUFFER, ab); gl.bufferData(gl.ARRAY_BUFFER, g.ar, gl.STATIC_DRAW); for (const i of [1, 2]) { gl.enableVertexAttribArray(i); gl.vertexAttribPointer(i, 4, gl.FLOAT, false, 32, (i - 1) * 16); gl.vertexAttribDivisor(i, 1); } gl.bindVertexArray(null);
    let pl = 0; for (const l of g.lots) if (l.r === 0) pl += l.n; return { g, v, w, T, plein: pl, traits: g.ar.length / 8 }; }
  const oublie = p => { p.T.forEach(b => G.jette(b, gl.deleteBuffer)); gl.deleteVertexArray(p.v); gl.deleteVertexArray(p.w); };
  /* une image partagée par trois matières n'est envoyée qu'une fois */
  const demande = m => { for (const [k, s] of [['image', 1], ['imageNormale', 0], ['imageMR', 0], ['imageEmission', 1]]) { const b = m[k]; if (b && b.width && !texs.has(b)) { texs.set(b, null); file.push([b, s, m]); } } };
  function charge([b, srgb]) { try { const t = G.pese(gl.createTexture(), b.width * b.height * 5.33); gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, t); gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, false); gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, false); gl.pixelStorei(gl.UNPACK_COLORSPACE_CONVERSION_WEBGL, gl.NONE); gl.texImage2D(gl.TEXTURE_2D, 0, srgb ? gl.SRGB8_ALPHA8 : gl.RGBA8, gl.RGBA, gl.UNSIGNED_BYTE, b); gl.generateMipmap(gl.TEXTURE_2D); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR); if (G.ANI) gl.texParameterf(gl.TEXTURE_2D, G.ANI.TEXTURE_MAX_ANISOTROPY_EXT, 8); texs.set(b, t); } catch (e) { console.warn('image', e); texs.delete(b); } }

  /* ---------- la place des pièces ---------- */
  const boiteDe = p => { const a = [1e30, 1e30, 1e30], b = [-1e30, -1e30, -1e30], x = p.positions; for (let i = 0; i < x.length; i += 3) for (let c = 0; c < 3; c++) { const v = x[i + c]; if (v < a[c]) a[c] = v; if (v > b[c]) b[c] = v; } return [a, b]; };
  /* L'ÉCLATÉ : chaque morceau s'éloigne du centre, puis ceux qui se chevauchent se poussent par le côté le plus court, les petits plus que les gros. Rien ne se cache derrière rien. */
  function ecarte() {
    const c = mail.boite.min.map((v, i) => (v + mail.boite.max[i]) / 2), D = hypot(...mail.boite.max.map((v, i) => v - mail.boite.min[i])) || 1; const L = GR.map(g => { const m = g.min.map((v, i) => (v + g.max[i]) / 2), h = g.max.map((v, i) => (v - g.min[i]) / 2); return { g, m, h, o: g.sort ? g.sort.slice() : m.map((v, i) => (v - c[i]) * .55), v: h[0] * h[1] * h[2] + 1e-9 * D ** 3, d: hypot(...h) }; });
    if (L.length > 1 && !L.some(x => x.g.sort)) for (let t = 0; t < 40; t++) { let bouge = false; const pas = D * .035; for (let i = 0; i < L.length; i++) for (let j = i + 1; j < L.length; j++) { const a = L[i], b = L[j]; let ax = -1, e = 1e30, s = 1; for (let k = 0; k < 3; k++) { const d = b.m[k] + b.o[k] - a.m[k] - a.o[k], r = a.h[k] + b.h[k] + pas * .5 - abs(d); if (r <= 0) { ax = -1; e = 0; break; } /* de préférence le long de l'axe où l'écart existe déjà */ const cout = r * (abs(d) > .1 * (a.h[k] + b.h[k]) ? 1 : 1.5); if (cout < e) { e = cout; ax = k; s = d < 0 || d === 0 && b.m[k] < c[k] ? -1 : 1; } }
          if (ax < 0) continue; const r = a.h[ax] + b.h[ax] + pas * .5 - abs(b.m[ax] + b.o[ax] - a.m[ax] - a.o[ax]), wa = a.d > b.d * 1.6 ? .12 : b.d > a.d * 1.6 ? .88 : .5, f = min(r, D * .12) * .6; a.o[ax] -= s * f * wa; b.o[ax] += s * f * (1 - wa); bouge = true; } if (!bouge) break; }
    const mx = max(...L.map(x => hypot(...x.o.map((v, i) => v + x.m[i] - c[i])) + x.d * .5), 1e-9), lim = D * 1.35; let f = mx > lim ? lim / mx : 1; /* deux ou trois morceaux presque en place : on les écarte assez pour que cela se voie */ const dm = max(...L.map(x => hypot(...x.o))) * f; if (dm > 0 && dm < D * .22) f *= min(3, D * .22 / dm); for (const x of L) x.g.off = x.o.map(v => v * (x.g.sort ? 1 : f)); }
  /* le contour vu de profil, à huit hauteurs : c'est lui qui règle le cadrage */
  function profil(L) { let a = 1e30, b = -1e30; for (const [, y] of L) { if (y < a) a = y; if (y > b) b = y; } const T = Array.from({ length: 9 }, () => 0), h = b - a || 1; for (const [r, y] of L) { const i = borne(round((y - a) / h * 8), 0, 8); if (r > T[i]) T[i] = r; } return { a, b, T: T.map((r, i) => [r, a + h * i / 8]) }; }
  /* un scan laisse souvent quelques points perdus en l'air, loin de l'objet : ils ne règlent ni la taille, ni le sol, ni l'angle. Il faut un vrai vide, et presque rien au-delà */
  function poussieres(Q, mn, mx) { const N = 64, seuil = Q.length * .003; let coupe = false; for (let c = 0; c < 3; c++) { const d = mx[c] - mn[c]; if (!(d > 0)) continue; const H = new Uint32Array(N); for (const v of Q) H[min(N - 1, (v[c] - mn[c]) / d * N | 0)]++; const bord = s => { let n = 0, vide = 0, k = 0; for (let i = 0; i < N; i++) { const h = H[s ? N - 1 - i : i]; if (h) { if (vide > 3 && n) k = i; vide = 0; n += h; if (n > seuil) break; } else vide++; } return k; }; const a = bord(0), b = bord(1); if (a) { mn[c] += d * a / N; coupe = true; } if (b) { mx[c] -= d * b / N; coupe = true; } } if (!coupe) return Q; const R = Q.filter(v => { for (let c = 0; c < 3; c++) if (v[c] < mn[c] || v[c] > mx[c]) return false; return true; }); if (!R.length) return Q; for (let c = 0; c < 3; c++) { mn[c] = 1e30; mx[c] = -1e30; for (const v of R) { if (v[c] < mn[c]) mn[c] = v[c]; if (v[c] > mx[c]) mx[c] = v[c]; } } return R; }
  function mesure(neuf) {
    if (!PI_.length) return; const mn = [1e30, 1e30, 1e30], mx = [-1e30, -1e30, -1e30], pas = max(1, Math.floor(PI_.reduce((s, p) => s + p.p.positions.length / 3, 0) / 60000)); let Q = []; for (const p of PI_) { if (p.p.dedans) continue; const x = p.p.positions; for (let i = 0; i < x.length; i += 3 * pas) { const v = pt(Rp, x[i], x[i + 1], x[i + 2]); for (let c = 0; c < 3; c++) { if (v[c] < mn[c]) mn[c] = v[c]; if (v[c] > mx[c]) mx[c] = v[c]; } Q.push(v); } } if (!Q.length) return; if (Q.length > 3000) Q = poussieres(Q, mn, mx);
    ext = mx.map((v, i) => v - mn[i]); cen = [(mn[0] + mx[0]) / 2, mn[1], (mn[2] + mx[2]) / 2]; let R = 0; for (const v of Q) R = max(R, hypot(v[0] - cen[0], v[1] - (mn[1] + mx[1]) / 2, v[2] - cen[2])); const k = 1 / (R || 1); if (neuf || !mail.sup) { k0 = k; }
    const pr = profil(Q.map(v => [hypot(v[0] - cen[0], v[2] - cen[2]) * k0, (v[1] - cen[1]) * k0])); bas0 = 0; haut0 = pr.b; prof0 = pr.T; flotteH = flotte ? .16 : 0;
    const E = []; for (const g of GR) { const o = g.off || [0, 0, 0]; for (let i = 0; i < 8; i++) { const v = pt(Rp, (i & 1 ? g.max : g.min)[0] + o[0], (i & 2 ? g.max : g.min)[1] + o[1], (i & 4 ? g.max : g.min)[2] + o[2]); E.push([hypot(v[0] - cen[0], v[2] - cen[2]) * k0 * .93, (v[1] - cen[1]) * k0]); } } const pe = profil(E); bas1 = pe.a; prof1 = pe.T; }
  let flotteH = 0, expo = 1, ext = [1, 1, 1];
  /* de trois quarts, mais en montrant toujours le grand côté : un vélo se regarde de profil, une chaise de face */
  const troisQuarts = () => { const r = ext[0] / (ext[2] || 1e-9), k = x => { const t = borne((x - 1.25) / 1.6, 0, 1); return t * t * (3 - 2 * t); }; return r < 1 ? .55 + .52 * k(1 / r) : .55 - .17 * k(r); };
  const aire = p => { const x = p.positions, I = p.indices, pas = 3 * max(1, Math.floor(I.length / 9000)); let s = 0; for (let i = 0; i + 2 < I.length; i += pas) { const a = I[i] * 3, b = I[i + 1] * 3, c = I[i + 2] * 3, u = [x[b] - x[a], x[b + 1] - x[a + 1], x[b + 2] - x[a + 2]], v = [x[c] - x[a], x[c + 1] - x[a + 1], x[c + 2] - x[a + 2]]; s += hypot(...croix(u, v)); } return s * pas; };
  /* la pose du photographe : un objet blanc ne brûle pas, un objet noir ne se perd pas dans le fond */
  function pose_lumiere() { let s = 0, w = 1e-9; for (const { p } of PI_) { const c = p.matiere.moyenne || p.matiere.couleur, k = p.poids ??= aire(p); let l = c[0] * .3 + c[1] * .55 + c[2] * .15; if (p.couleurs) { let q = 0, n = 0; for (let i = 0; i < p.couleurs.length; i += 300) { q += p.couleurs[i] * .3 + p.couleurs[i + 1] * .55 + p.couleurs[i + 2] * .15; n++; } l *= q / max(1, n); } s += l * k; w += k; } expo = borne(.60 / (s / w + .22), .56, 1.5); }
  /* la distance qui fait tenir ce contour dans la toile, quel que soit le côté montré */
  const marge = { h: .13, b: .15, c: .05 };
  function cadre(T, tan, asp) { const f = FOC(asp), s = sin(tan), c = cos(tan), hx = asp * (1 - marge.c * 2), hh = 1 - marge.h - marge.b; let D = 4, ty = (T[0][1] + T[8][1]) / 2; for (let it = 0; it < 7; it++) { let need = 0, lo = 1e9, hi = -1e9; for (const [r, y] of T) for (let a = 0; a < 8; a++) { const x = r * cos(a * PI / 4), z = r * sin(a * PI / 4), Y = y - ty, d = D - (Y * s + z * c), u = Y * c - z * s; need = max(need, abs(x) * f / hx + (Y * s + z * c)); const v = u * f / max(d, .1); if (v < lo) lo = v; if (v > hi) hi = v; } const e = (hi - lo) / 2 / hh; D = max(need, D * (e > 0 ? max(.35, e) ** .92 : 1), 1.4); ty += (hi + lo) / 2 * D / f / max(c, .35) * .8; } return [D, ty]; }
  const FOC = asp => asp < .8 ? 3.6 : 4.0;

  /* la table lue par la carte : une ligne par pièce */
  /* une pièce seule vient au milieu de la toile : le décalage qui l'y amène, dans le repère du modèle */
  let ISO = null; const auCentre = e => { const a = [1e30, 1e30, 1e30], b = [-1e30, -1e30, -1e30]; for (const g of ISO.G) for (let i = 0; i < 8; i++) { const v = pt(Rp, ...[0, 1, 2].map(c => (i >> c & 1 ? g.max : g.min)[c] + (g.off || [0, 0, 0])[c] * e)); for (let c = 0; c < 3; c++) { a[c] = min(a[c], v[c]); b[c] = max(b[c], v[c]); } } const asp = W / H, [d0, t0] = cadre(prof0, V.tan, asp), [d1, t1] = GR.length > 1 && e > 0 ? cadre(prof1, V.tan, asp) : [d0, t0], y = t0 + (t1 - t0) * e, w = [cen[0], cen[1] + y / k0, cen[2]].map((v, c) => v - (a[c] + b[c]) / 2);
    ISO.zo = borne(.6 * min(1, asp) * (d0 + (max(d1, d0) - d0) * e) / (FOC(asp) * max(1e-6, hypot(...b.map((v, c) => v - a[c])) / 2 * k0)), 1, 7); return [0, 1, 2].map(i => Rp[i * 4] * w[0] + Rp[i * 4 + 1] * w[1] + Rp[i * 4 + 2] * w[2]); };
  function table() { const e = V.ecl, ce = ISO ? ISO.s = auCentre(e).map(v => v * ISO.k) : [0, 0, 0]; for (const p of PI_) { const o = p.i * 24, d0 = p.gr.off || [0, 0, 0], a = p.a < 1 ? 1 - sortie(p.a) : 0, s = p.p.sort || p.gr.dir || [0, 0, 0], x = d0[0] * e + ce[0] + s[0] * a * .9, y = d0[1] * e + ce[1] + s[1] * a * .9 + a * p.saut, z = d0[2] * e + ce[2] + s[2] * a * .9, m = p.m; if (m) for (let r = 0; r < 3; r++) { tab[o + r * 4] = m[r]; tab[o + r * 4 + 1] = m[4 + r]; tab[o + r * 4 + 2] = m[8 + r]; tab[o + r * 4 + 3] = m[12 + r] + [x, y, z][r]; } else { tab.fill(0, o, o + 12); tab[o] = tab[o + 5] = tab[o + 10] = 1; tab[o + 3] = x; tab[o + 7] = y; tab[o + 11] = z; }
      tab[o + 12] = p.a; tab[o + 13] = p.y0; tab[o + 14] = p.y1; tab[o + 15] = ISO ? ISO.G.has(p.gr) ? 0 : 1 : p.p.dedans && e < .02 && !p.montre ? 1 : 0; for (let c = 0; c < 3; c++) tab[o + 16 + c] = p.t[c]; tab[o + 19] = p.ta; tab[o + 20] = p.w; } gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, G.tg); gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, 0, 6, max(1, PI_.length), gl.RGBA, gl.FLOAT, tab.subarray(0, max(1, PI_.length) * 24)); tabSale = false; }
  function inscrit(p, i) { const [a, b] = boiteDe(p), k = p.groupe || p.id; let g = GR.find(g => g.k === k); if (!g) GR.push(g = { k, id: p.id, nom: p.nom || null, min: a.slice(), max: b.slice(), P: [], sort: p.sort || null, off: [0, 0, 0] }); else for (let c = 0; c < 3; c++) { g.min[c] = min(g.min[c], a[c]); g.max[c] = max(g.max[c], b[c]); } g.nom ||= p.nom || null; const x = { p, i, gr: g, min: a, max: b, a: 1, w: 0, t: [1, 1, 1], ta: 0, tb: 0, m: null, saut: 0, y0: 0, y1: 1 }; g.P.push(x); return x; }

  /* ---------- la caméra de l'image ---------- */
  function vue(jx = 0, jy = 0) {
    const asp = W / H, e = V.ecl, f = FOC(asp); const [d0, t0] = cadre(prof0, V.tan, asp); let D = d0, ty = t0; if (GR.length > 1 && (e > 0 || B.ecl > 0)) { const [d1, t1] = cadre(prof1, V.tan, asp); D = d0 + (max(d1, d0) - d0) * e; ty = t0 + (t1 - min(0, bas1) - t0) * e; } D = min(D, 60); ty += flotteH; const decal = (marge.b - marge.h) * D / f;
    ty -= decal; const s = sin(V.tan), c = cos(V.tan), dz = D / V.zo, o = [V.px, ty + V.py * c + dz * s, dz * c - V.py * s], cb = [V.px, ty + V.py * c, -V.py * s], h = [0, c, -s];
    const vw = regarde(o, cb, h), n0 = max(.05, dz - 3.4), pj = persp(f, asp, n0, dz + 5, jx, jy), dy = -min(0, bas1) * e; const Mo = M4(rotY(V.yaw), M4(tran(0, flotteH + dy, 0), M4(ech(k0 * (1 - .05 * (1 - entre))), M4(tran(-cen[0], -cen[1], -cen[2]), Rp))));
    /* le studio suit en partie le regard : vu de dessus ou de dessous, l'objet reste éclairé */
    const lu = rotX((V.tan - .2) * .55), Lk = nrm([-.52, .66, .54]), il = [lu[0], lu[4], lu[8], lu[1], lu[5], lu[9], lu[2], lu[6], lu[10]], L = [0, 1, 2].map(i => lu[i * 4] * Lk[0] + lu[i * 4 + 1] * Lk[1] + lu[i * 4 + 2] * Lk[2]);
    return { asp, f, D: dz, o, vw, pj, VP: M4(pj, vw), Mo, L, il: [lu[0], lu[1], lu[2], lu[4], lu[5], lu[6], lu[8], lu[9], lu[10]], vu3: [vw[0], vw[1], vw[2], vw[4], vw[5], vw[6], vw[8], vw[9], vw[10]], ray: 1 + e * .9, cy: haut0 / 2 + flotteH }; }

  /* ---------- dessiner des pièces ---------- */
  const estVerre = (l, lk) => lk.m ? lk.m === 'verre' : l.r === 3, solide = (l, lk) => !estVerre(l, lk);
  /* une couleur unie et mate, c'est un modèle dont l’auteur n’a pas réglé la matière (seulement pour un fichier lu ici, une pièce construite sait ce qu’elle est) : un vernis léger lui rend la lumière du studio */
  const uni_ = m => m.moyenne && !m.image && !m.imageMR && !m.cuit && (m.metal ?? 0) < .1 && !m.verre;
  function matiere(u, m, lk) { const x = lk.m && MATIERES[lk.m], im = (k, d) => (!x || k === 'imageNormale') && m[k] && texs.get(m[k]) || d;
    if (u.uC) gl.uniform4f(u.uC, ...(x ? x[0] : m.couleur), x ? 1 : m.alpha ?? 1); if (u.uMR) gl.uniform4f(u.uMR, x ? x[1] : m.metal ?? 0, x ? x[2] : uni_(m) ? min(m.rugosite ?? .6, .46) : m.rugosite ?? .6, x ? lk.m === 'bois' ? .35 : 0 : max(m.vernis || 0, uni_(m) ? .45 : 0), x ? 0 : m.cuit ? .85 : 0); if (u.uEm) gl.uniform4f(u.uEm, ...(x ? [0, 0, 0] : m.emission || [0, 0, 0]), 0);
    if (u.uDr) gl.uniform4f(u.uDr, x ? 0 : m.masque || (m.fondu ? .6 : 0), m.imageNormale && texs.get(m.imageNormale) ? 1 : 0, x ? 0 : 1, lk.m === 'bois' ? 1 : 0); if (u.uOb) gl.uniform4f(u.uOb, k0, 0, 0, 1); G.tex(0, im('image', G.blanc), u.tC); G.tex(1, im('imageNormale', G.bleu), u.tN); G.tex(2, im('imageMR', G.blanc), u.tM); G.tex(3, im('imageEmission', G.blanc), u.tE); }
  function commun(u, c, cote, mi = 1) { gl.uniformMatrix4fv(u.uVP, false, c.VP); gl.uniformMatrix4fv(u.uMo, false, c.Mo); if (u.uO) gl.uniform3fv(u.uO, c.o); G.tex(8, G.tg, u.uG); if (u.uFr) gl.uniform4f(u.uFr, fr.v, fr.y0 ?? 0, fr.ih ?? 1, mi); if (u.uCo_) gl.uniform1f(u.uCo_, cote); if (u.uFi) gl.uniform4f(u.uFi, cote ? fr.lum ?? 1.1 : 0, 190, V.vise, 0); if (u.uEnv) { G.tex(5, G.env, u.uEnv, gl.TEXTURE_CUBE_MAP); G.tex(6, G.ir, u.uIr, gl.TEXTURE_CUBE_MAP); gl.uniformMatrix3fv(u.uLu, false, c.il); } }
  function dessine(u, lk, filtre, avant) { for (const p of paquets) { gl.bindVertexArray(p.v); if (!p.g.uv) gl.vertexAttrib2f(2, 0, 0); if (!p.g.col) gl.vertexAttrib4f(3, 1, 1, 1, 1); for (const l of p.g.lots) if (filtre(l, lk)) { matiere(u, l.mat, lk); avant?.(l); gl.drawElements(gl.TRIANGLES, l.n, gl.UNSIGNED_INT, l.de * 4); } } }
  /* profondeur seule : les matières pleines partent d'un seul tracé */
  function silhouette(g, c, lk, cote, filtre = solide, plus) { const u = sers(g); commun(u, c, cote); plus?.(u); for (const p of paquets) { gl.bindVertexArray(p.v); if (!p.g.uv) gl.vertexAttrib2f(2, 0, 0); const uni = lk.m ? lk.m !== 'verre' || filtre !== solide : false; if (uni || filtre !== solide) { matiere(u, p.g.lots[0].mat, { m: 'or' }); gl.drawElements(gl.TRIANGLES, p.g.ni, gl.UNSIGNED_INT, 0); continue; } if (lk.m === 'verre') continue; if (p.plein) { matiere(u, p.g.lots[0].mat, { m: 'or' }); gl.drawElements(gl.TRIANGLES, p.plein, gl.UNSIGNED_INT, 0); } for (const l of p.g.lots) if (l.r && l.r < 3) { matiere(u, l.mat, lk); gl.drawElements(gl.TRIANGLES, l.n, gl.UNSIGNED_INT, l.de * 4); } } }

  /* ---------- les toiles ---------- */
  function jeu(nom, w, h) { const j = G.J[nom]; if (j && j.w === w && j.h === h) return j; if (j) quitte(nom); const ms = w * h > 3.2e6 ? 2 : 4, a = w >> 1, b = h >> 1; return G.J[nom] = { w, h, sc: G.cible(w, h, { ms, prof: 1 }), pr: G.cible(a, b, { fmt: G.F16, prof: 1, lin: false }), a1: G.cible(a, b, { fmt: G.F16, lin: false }), a2: G.cible(a, b, { fmt: G.F16, lin: false }), h1: G.cible(w >> 2, h >> 2), h2: G.cible(w >> 3, h >> 3), h3: G.cible(w >> 4, h >> 4), re: null, ve: null, ac: null }; }
  const quitte = nom => { const j = G.J[nom]; if (j) for (const k in j) if (j[k]?.f) G.libere(j[k]); delete G.J[nom]; };

  /* ---------- UNE IMAGE ---------- */
  const halton = (i, b) => { let f = 1, r = 0; while (i > 0) { f /= b; r += f * (i % b); i = i / b | 0; } return r; };
  function rend(J, no) {
    const jx = no ? (halton(no, 2) - .5) * 2 / J.w : 0, jy = no ? (halton(no, 3) - .5) * 2 / J.h : 0, c = vue(jx, jy), L2 = [], arr = PI_.some(p => p.a < 1), cote = arr || ancien ? 1 : 0; dernT = c; if (ancien && (ancien.r !== 'rien')) L2.push([ancien, -1]); L2.push([look, cote]);
    if (tabSale) table(); gl.disable(gl.BLEND); gl.disable(gl.CULL_FACE); gl.enable(gl.DEPTH_TEST); gl.depthFunc(gl.LEQUAL); gl.depthMask(true); gl.colorMask(true, true, true, true); gl.clearColor(0, 0, 0, 0);
    const reels = L2.filter(([l]) => l.r === 'reel' && G.pret(P.reel)), traces = L2.some(([l]) => l.r === 'holo' || l.r === 'fil') || ancien || arr;
    /* 1. l'ombre de contact : refaite seulement si les pièces ont bougé */
    const Rs = 2.1 + V.ecl * .9; if (sale.sol && G.pret(P.sous) && G.pret(P.flou)) { G.vise(G.so[0]); gl.clear(gl.COLOR_BUFFER_BIT); gl.disable(gl.DEPTH_TEST); gl.enable(gl.BLEND); gl.blendEquation(gl.MAX); gl.blendFunc(gl.ONE, gl.ONE); const bas = M4(ortho(Rs, .0, 8), [1, 0, 0, 0, 0, 0, 1, 0, 0, 1, 0, 0, 0, 0, -4, 1]), cs = { ...c, VP: bas, Mo: M4(rotY(-V.yaw), c.Mo) }; for (const [l] of [[look]]) silhouette(P.sous, cs, l, 0, () => true, u => { gl.uniform1f(u.uHa, 1.); }); gl.blendEquation(gl.FUNC_ADD); gl.disable(gl.BLEND);
      const G2 = [[.012, .085], [.008, .06]]; for (const [ra, rb] of G2) for (const d of [[1, 0], [0, 1]]) { G.vise(G.so[1]); const u = sers(P.flou); G.tex(0, G.so[0].t, u.x); gl.uniform2f(u.d, ...d); gl.uniform2f(u.uRa, ra, rb); G.plein(); G.so.reverse(); } sale.sol = false; }
    /* 2. l'ombre du studio sur l'objet lui-même : au repos, chaque image prend un autre point de la fenêtre, la pénombre devient vraie */
    let om = null; if (reels.length) { let L = c.L; if (no) { const a = no * 2.399963, r = sqrt((no - .5) / NB) * .20, x = nrm(croix([0, 1, 0], L)), y = croix(L, x); L = nrm(L.map((v, i) => v + (x[i] * cos(a) + y[i] * sin(a)) * r)); } const r = c.ray * 1.04, ce = [0, c.cy, 0]; om = M4(ortho(r, .1, 4 + r * 2), regarde(ce.map((v, i) => v + L[i] * (2 + r)), ce, abs(L[1]) > .95 ? [0, 0, 1] : [0, 1, 0]));
      G.vise(G.om); gl.enable(gl.DEPTH_TEST); gl.clear(gl.DEPTH_BUFFER_BIT); gl.enable(gl.POLYGON_OFFSET_FILL); gl.polygonOffset(1.5, 2); for (const [l, co] of reels) if (G.pret(P.rien)) silhouette(P.rien, { ...c, VP: om }, l, co); gl.disable(gl.POLYGON_OFFSET_FILL);
      /* 3. les creux */
      if (G.pret(P.prof) && G.pret(P.ao) && G.pret(P.aof)) { G.vise(J.pr); gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT); for (const [l, co] of reels) silhouette(P.prof, c, l, co, solide, u => gl.uniformMatrix3fv(u.uVu, false, c.vu3)); gl.disable(gl.DEPTH_TEST);
        G.vise(J.a1); { const u = sers(P.ao); G.tex(0, J.pr.t, u.x); gl.uniform4f(u.uPj, c.asp / c.f, 1 / c.f, J.a1.h / 2 * c.f, 0); const wide = no ? [.34, .14, .55, .22][no % 4] : .30; gl.uniform3f(u.uAp, wide, .0022, no ? 2.5 : 2.6); gl.uniform1f(u.uN_, no); G.plein(); } for (const d of [[1, 0], [0, 1]]) { G.vise(J.a2); const u = sers(P.aof); G.tex(0, J.a1.t, u.x); gl.uniform2f(u.d, ...d); gl.uniform1f(u.uZ, 26); G.plein(); [J.a1, J.a2] = [J.a2, J.a1]; } J.aoOK = true; } else J.aoOK = false; }
    const lum = (u, mi) => { const w = mi ? J.re : J; G.tex(4, J.aoOK && !mi ? J.a1.t : G.blanc, u.tAo); G.tex(7, G.om.t, u.tOm); gl.uniformMatrix4fv(u.uOm, false, mi ? M4(om, [1, 0, 0, 0, 0, -1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1]) : om); gl.uniform4f(u.uAo, 1 / w.w, 1 / w.h, J.aoOK && !mi ? 30 : 0, flotteH || mi ? 0 : .5 * (1 - V.ecl) * solV); gl.uniform4f(u.uL, ...(mi || c).L, .010 * c.ray); gl.uniform4f(u.uBal, 1.7, .9, look.m ? 1 : expo, .0045); gl.uniform1f(u.uSe, .66); gl.uniform1f(u.uN_, no); gl.uniform1f(u.uRe, 0); };
    /* 4. le reflet : le même objet, dans un monde retourné, deux fois et demie moins fin */
    const solV = LIS(sin(V.tan), -.02, .14) * (fr.sol ?? 1); let miroir = false; if (solV > .01 && mail.triangles < (petit ? 2.2e5 : 6e5) && (reels.length || G.pret(P.holo))) { J.re ||= G.cible(J.w / 2.5, J.h / 2.5, { prof: 1 }); G.vise(J.re); gl.enable(gl.DEPTH_TEST); gl.depthMask(true); gl.disable(gl.BLEND); gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT); const s3 = [1, 0, 0, 0, 0, -1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1], cm = { ...c, Mo: M4(s3, c.Mo), L: [c.L[0], -c.L[1], c.L[2]], il: [c.il[0], c.il[1], c.il[2], -c.il[3], -c.il[4], -c.il[5], c.il[6], c.il[7], c.il[8]] };
      for (const [l, co] of L2) if (l.r === 'reel' && G.pret(P.reel)) { const u = sers(P.reel); commun(u, cm, co, -1); lum(u, cm); gl.uniform1f(u.uRe, 2.6); dessine(u, l, l.m === 'verre' ? () => false : solide); miroir = true; if (paquets.some(p => p.g.lots.some(x => estVerre(x, l))) && G.pret(P.verre)) { const w = sers(P.verre); commun(w, cm, co, -1); gl.uniformMatrix3fv(w.uVu, false, c.vu3); G.tex(9, G.vide, w.tFo); gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA); gl.depthMask(false); dessine(w, l, estVerre, x => gl.uniform4f(w.uVe, 0, x.mat.alpha < .5 ? 0 : x.mat.alpha, 1, .5)); gl.depthMask(true); gl.disable(gl.BLEND); } }
        else if (l.r === 'holo' && G.pret(P.holo)) { const u = sers(P.holo); commun(u, cm, co, -1); gl.uniform4f(u.uHo, 1, 1, .34, 2.6); dessine(u, l, () => true); miroir = true; } }
    /* 5. la scène */
    const S = J.sc; G.vise(S, 1); gl.enable(gl.DEPTH_TEST); gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT); gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
    if (solV > .003 && G.pret(P.sol)) { const u = sers(P.sol), Rf = 3.4 + V.ecl * 1.4; gl.depthMask(false); gl.uniformMatrix4fv(u.uVP, false, c.VP); gl.uniform4f(u.uSo, Rf, max(.5, prof0.reduce((s, x) => max(s, x[0]), 0)) * 1.6, Rs, 3.2); const a = -V.yaw; gl.uniformMatrix2fv(u.uTo, false, [cos(a), -sin(a), sin(a), cos(a)]); gl.uniform4f(u.uSl, look.r === 'reel' ? 1 : .4, solV * (1 - .5 * V.vise), miroir ? .85 : 0, look.r === 'reel' ? 1 : .7); gl.uniform1f(u.uPo, om && look.r === 'reel' ? .62 * (1 - .6 * V.ecl) : 0); G.tex(7, G.om.t, u.tOm); if (om) gl.uniformMatrix4fv(u.uOm, false, om); gl.uniform2f(u.uEc, 1 / J.w, 1 / J.h); gl.uniform3fv(u.uO, c.o); gl.uniform1f(u.uN_, no); G.tex(0, G.so[0].t, u.tCo); G.tex(1, miroir ? J.re.t : G.vide, u.tRe); gl.bindVertexArray(G.vsol); gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4); gl.depthMask(true); }
    for (const [l, co] of reels) { gl.disable(gl.BLEND); const u = sers(P.reel); commun(u, c, co); lum(u); dessine(u, l, solide); }
    /* ce qui est en verre laisse voir ce qu'il contient, sauf si tout est en verre */
    const plein3 = paquets.some(p => p.plein || p.g.lots.some(x => x.r < 3)), creux = plein3 && paquets.some(p => p.g.lots.some(x => x.r === 3));
    for (const [l, co] of L2) if (l.r === 'holo' || l.r === 'fil') { const h = l.r === 'holo' && G.pret(P.holo); if (h) { const u = sers(P.holo); commun(u, c, co); gl.uniform4f(u.uHo, 0, 1, .2, 0); gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE); gl.depthMask(false); gl.disable(gl.DEPTH_TEST); dessine(u, l, () => true); gl.enable(gl.DEPTH_TEST); gl.depthMask(true); }
      if (G.pret(P.rien)) { gl.colorMask(false, false, false, false); gl.disable(gl.BLEND); silhouette(P.rien, c, l, co, plein3 ? solide : () => true); gl.colorMask(true, true, true, true); } if (h) { const u = sers(P.holo); commun(u, c, co); gl.uniform4f(u.uHo, 1, 1, .34, 0); gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA); gl.depthMask(false); dessine(u, l, creux ? solide : () => true); if (creux) { gl.uniform4f(u.uHo, 1, .42, .05, 0); gl.enable(gl.CULL_FACE); dessine(u, l, estVerre); gl.disable(gl.CULL_FACE); } gl.depthMask(true); } }
    /* l'esquisse : pendant l'entrée, la surface n'est qu'un liseré que la matière rattrape */
    if (ancien?.r === 'rien' && G.pret(P.holo)) { if (G.pret(P.rien)) { gl.colorMask(false, false, false, false); gl.disable(gl.BLEND); silhouette(P.rien, c, { r: 'fil', m: null }, -1, () => true); gl.colorMask(true, true, true, true); } const u = sers(P.holo); commun(u, c, -1); gl.uniform4f(u.uFi, 0, 60, V.vise, 0); gl.uniform4f(u.uHo, 2, 1, 0, 0); gl.uniform1f(u.uEs, max(fr.avance || 0, .001)); gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA); gl.depthMask(false); dessine(u, look, () => true); gl.depthMask(true); }
    /* 6. le verre, puis ce qui est à moitié transparent dans son image */
    for (const [l, co] of reels) { if (paquets.some(p => p.g.lots.some(x => estVerre(x, l))) && G.pret(P.verre)) verre(J, c, l, co);
      if (!l.m && paquets.some(p => p.g.lots.some(x => x.r === 2))) { const u = sers(P.reel); commun(u, c, co); lum(u); gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA); gl.depthMask(false); dessine(u, l, x => x.r === 2, () => { gl.uniform4f(u.uOb, k0, .6, 1, 1); const d = .004; gl.uniform4f(u.uDr, d, 0, 1, 0); }); gl.depthMask(true); } }
    /* 7. le trait */
    if (traces && G.pret(P.trait)) { const a = ancien ? ancien.r === 'holo' || ancien.r === 'fil' : false, b = look.r === 'holo' || look.r === 'fil', u = sers(P.trait); gl.uniformMatrix4fv(u.uVP, false, c.VP); gl.uniformMatrix4fv(u.uMo, false, c.Mo); gl.uniform3fv(u.uO, c.o); gl.uniform3fv(u.uLs, c.L); G.tex(8, G.tg, u.uG); gl.uniform4f(u.uFr, fr.v, fr.y0 ?? 0, fr.ih ?? 1, 0); gl.uniform4f(u.uFi, 0, 0, V.vise, 0); gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA); gl.depthMask(false); const lg = (petit ? .72 : .62) * dpr * J.w / cv.width, av = !ancien && !arr ? 0 : a ? 9 : fr.avance ?? .14;
      for (const [f, k] of [[gl.GREATER, .13], [gl.LEQUAL, 1]]) { gl.depthFunc(f); gl.uniform4f(u.uTr, J.w, J.h, lg * (k < 1 ? .8 : 1), k < 1 ? 0 : .0009); gl.uniform4f(u.uTi, k * (b || a ? 1 : 1.1), .42, av, b ? 1 : 0); for (const p of paquets) if (p.traits) { gl.bindVertexArray(p.w); gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, 4, p.traits); } } gl.depthFunc(gl.LEQUAL); gl.depthMask(true); }
    gl.bindVertexArray(null); gl.disable(gl.DEPTH_TEST); gl.disable(gl.BLEND); resout(S); }
  const resout = S => { if (!S.m) return; gl.bindFramebuffer(gl.READ_FRAMEBUFFER, S.m); gl.bindFramebuffer(gl.DRAW_FRAMEBUFFER, S.f); gl.blitFramebuffer(0, 0, S.w, S.h, 0, 0, S.w, S.h, gl.COLOR_BUFFER_BIT, gl.NEAREST); };
  function verre(J, c, l, co) { const u = sers(P.verre), f = x => estVerre(x, l), y = m => gl.uniform4f(u.uVe, passe, l.m ? 0 : m.alpha < .5 ? 0 : m.alpha, 1 / 1, 1); let passe = 0; commun(u, c, co); gl.uniformMatrix3fv(u.uVu, false, c.vu3); gl.enable(gl.DEPTH_TEST); gl.enable(gl.CULL_FACE); gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA); gl.depthMask(false); gl.cullFace(gl.FRONT); G.tex(9, G.vide, u.tFo); dessine(u, l, f, x => y(x.mat));
    J.ve ||= G.cible(J.w, J.h, { mip: true }); gl.bindFramebuffer(gl.READ_FRAMEBUFFER, J.sc.m || J.sc.f); gl.bindFramebuffer(gl.DRAW_FRAMEBUFFER, J.ve.f); gl.blitFramebuffer(0, 0, J.w, J.h, 0, 0, J.w, J.h, gl.COLOR_BUFFER_BIT, gl.NEAREST); gl.activeTexture(gl.TEXTURE9); gl.bindTexture(gl.TEXTURE_2D, J.ve.t); gl.generateMipmap(gl.TEXTURE_2D);
    G.vise(J.sc, 1); passe = 1; gl.disable(gl.BLEND); gl.depthMask(true); gl.cullFace(gl.BACK); G.tex(9, J.ve.t, u.tFo); dessine(u, l, f, x => y(x.mat)); gl.disable(gl.CULL_FACE); gl.enable(gl.BLEND); }
  /* de la scène à l'écran : la moyenne des images au repos, un halo discret sur les éclats */
  function montre(J, src, k) { gl.disable(gl.BLEND); gl.disable(gl.DEPTH_TEST); let s = { t: src, w: J.w, h: J.h }; if (G.pret(P.baisse)) [J.h1, J.h2, J.h3].forEach((d, i) => { G.vise(d); const u = sers(P.baisse); G.tex(0, s.t, u.x); gl.uniform4f(u.d, 1.2 / s.w, 1.2 / s.h, i ? 0 : 1, i ? 1 : k); G.plein(); s = d; }); gl.bindFramebuffer(gl.FRAMEBUFFER, null); gl.viewport(0, 0, cv.width, cv.height); const u = sers(P.fin); G.tex(0, src, u.x); G.tex(1, J.h2.t, u.b); G.tex(2, J.h3.t, u.b2); gl.uniform4f(u.k, k, .55 * (src === J.sc.t ? 1 : 1), 1, 0); G.plein(); }

  /* ---------- la vie de l'objet entre deux images ---------- */
  const PRETS = () => ['monde', 'ggx', 'irr', 'fin', 'trait'].every(k => G.pret(P[k]));
  function vit(dt) { let b = false; const f = calme(), va = (k, r = 9) => { if (B[k] == null) return; const d = B[k] - V[k]; if (f || abs(d) < 1e-4 * (1 + abs(B[k]))) { V[k] = B[k]; B[k] = null; } else V[k] += d * (1 - exp(-dt * r)); b = true; };
    for (const k of ['yaw', 'tan', 'zo', 'px', 'py']) va(k, douce ? 2.9 : 7.5);
    /* l'élan */ if (!DO.size && (V.vy || V.vt)) { V.yaw += V.vy * dt; V.tan = borne(V.tan + V.vt * dt, TMIN, TMAX); const e = exp(-dt * 3.1); V.vy *= e; V.vt *= e * (V.tan <= TMIN || V.tan >= TMAX ? 0 : 1); if (abs(V.vy) + abs(V.vt) < .012) V.vy = V.vt = 0; b = true; }
    if (V.auto && !DO.size && !f && performance.now() - dernGeste > 5000 && B.yaw == null) { dernAuto = min(1, dernAuto + dt * .8); V.yaw += dt * .34 * dernAuto * sens; b = true; } else dernAuto = 0;
    if (V.ecl !== B.ecl) { const d = B.ecl - V.ecl; if (f || abs(d) < .0006 && abs(V.eclV) < .01) { V.ecl = B.ecl; V.eclV = 0; } else { /* un ressort bien amorti : les pièces partent vite et se posent */ let t = dt; while (t > 0) { const h = min(t, 1 / 120); V.eclV += ((B.ecl - V.ecl) * 70 - V.eclV * 15.5) * h; V.ecl += V.eclV * h; t -= h; } } tabSale = sale.sol = b = true; }
    let vb = 0; for (const p of PI_) { const w = B.vise && p.gr.P.some(x => x.p.id === B.vise) ? 1 : 0; if (abs(p.w - w) > .004) { p.w += (w - p.w) * (f ? 1 : 1 - exp(-dt * 12)); tabSale = b = true; } else if (p.w !== w) { p.w = w; tabSale = true; } if (p.ta !== p.tb) { const d = p.tb - p.ta; p.ta = f || abs(d) < .004 ? p.tb : p.ta + d * (1 - exp(-dt * 9)); tabSale = b = true; } if (p.a < 1) { p.a = f ? 1 : min(1, p.a + dt / .75); tabSale = sale.sol = b = true; } } vb = B.vise ? 1 : 0; if (V.vise !== vb) { const d = vb - V.vise; V.vise = f || abs(d) < .004 ? vb : V.vise + d * (1 - exp(-dt * 10)); b = true; }
    if (ISO) { if (ISO.k < 1) { ISO.k = f || ISO.k > .996 ? 1 : ISO.k + (1 - ISO.k) * (1 - exp(-dt * 9)); b = true; } if (b) tabSale = sale.sol = true; }
    if (file.length) b = true; if (entre < 1) { entre = f ? 1 : min(1, entre + dt / 1.5); b = true; }
    if (ancien) { b = true; const attend = fr.entree && (file.length || !G.pret(P.reel) && look.r === 'reel' || !G.pret(P.holo) && look.r === 'holo'); fr.t += dt; if (f) fr.t = 99; if (fr.entree) { /* le trait court d'abord ; la matière le suit, et l'attend s'il le faut */ fr.avance = 1.5 * LIS(fr.t, 0, .62); if (!attend) fr.m = (fr.m || 0) + dt; const x = borne(((fr.m || 0) - .22) / .70, 0, 1); fr.v = -.06 + 1.16 * (x * x * (3 - 2 * x)); fr.sol = LIS(fr.t, .1, .8); if (x >= 1 || f && !attend) finit(); } else { const x = borne(fr.t / .85, 0, 1); fr.v = -.06 + 1.16 * (x * x * (3 - 2 * x)); if (x >= 1) finit(); } }
    if (anime && mail?.anim) { animT += dt; pose_(animT); b = true; } return b; }
  function finit() { const e = fr.entree; ancien = null; fr = { v: 99, y0: fr.y0, ih: fr.ih }; if (e) parle({ t: 'pret' }); }
  function image(t) { raf = 0; if (!actif() || !G || perdu || !W) { dern = 0; return; } raf = requestAnimationFrame(image); if (!PRETS()) return; if (!PI_.length) { if (stats.images) { gl.bindFramebuffer(gl.FRAMEBUFFER, null); gl.clearColor(0, 0, 0, 0); gl.clear(gl.COLOR_BUFFER_BIT); } cancelAnimationFrame(raf); raf = 0; dern = 0; return; }
    const ms = dern ? t - dern : 16.7, repos = V.auto && performance.now() - dernGeste > 12e3 && !ancien && B.ecl === V.ecl; if (repos && dern && ms < 30) return; dern = t; if (sale.env) studio(); const b = vit(min(.05, ms / 1e3)) || DO.size > 0 || sale.vue; sale.vue = false; if (file.length) for (let i = 0; i < 2 && file.length; i++) charge(file.shift());
    if (b) { n = 0; cadence(ms, repos ? 34 : 17); const J = jeu('geste', round(cv.width * q), round(cv.height * q)); rend(J, 0); montre(J, J.sc.t, 1); }
    else { /* au repos, l'image s'affine toute seule, puis plus rien n'est calculé */ if (n >= (G.HDR ? NB : 1)) { cancelAnimationFrame(raf); raf = 0; dern = 0; if (q < 1) quitte('geste'); visibles(); return; } n++; const J = q < 1 ? jeu('repos', cv.width, cv.height) : jeu('geste', cv.width, cv.height); rend(J, n); if (G.HDR && G.pret(P.copie)) { const neuf = !J.ac; J.ac ||= G.cible(J.w, J.h, { fmt: G.F16, lin: false }); G.vise(J.ac); if (n === 1 || neuf) { gl.clearColor(0, 0, 0, 0); gl.clear(gl.COLOR_BUFFER_BIT); } gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE); const u = sers(P.copie); G.tex(0, J.sc.t, u.x); G.plein(); gl.disable(gl.BLEND); montre(J, J.ac.t, 1 / n); } else montre(J, J.sc.t, 1); }
    stats.images++; stats.ms += (ms - stats.ms) * .1; etiquette(); }
  /* une machine qui peine perd en finesse pendant le geste, jamais au repos */
  function cadence(ms, but) { if (ms > 140 || ms < 1) return; vues++; if (ms > but * 1.4) lents++; if (vues < 36) return; const p = lents / vues; vues = lents = 0; /* en mouvement depuis un moment : la grande image du repos rend sa mémoire */ if (G.J.repos) quitte('repos'); if (p > .4 && q > .5) q = max(.5, q * (p > .75 ? .72 : .84)); else if (p < .03 && q < 1 && ++bien > 5) { q = min(1, q / .92); bien = 0; } }
  let bien = 0, douce = false; const lance = () => { if (!raf && !mort && G && !perdu) raf = requestAnimationFrame(image); }, reveille = () => { n = 0; sale.vue = true; lance(); };

  /* ---------- le mouvement du modèle ---------- */
  function pose_(t) { const a = mail.anim, N = a.noeuds, S = new Map(); t %= a.fin; for (const c of a.C) { const T = c.T, d = c.d; let i = 0, j = T.length - 1; while (i < j - 1) { const m = i + j >> 1; T[m] <= t ? i = m : j = m; } const k = c.pas ? 0 : borne((t - T[i]) / max(1e-6, T[min(j, T.length - 1)] - T[i]), 0, 1), p = c.cub ? 3 : 1, u = c.cub ? d : 0; let v = Array.from({ length: d }, (_, q) => c.V[i * d * p + u + q]), w = Array.from({ length: d }, (_, q) => c.V[j * d * p + u + q]); if (d === 4 && v.reduce((s, x, q) => s + x * w[q], 0) < 0) w = w.map(x => -x); v = v.map((x, q) => x + (w[q] - x) * k); if (d === 4) { const l = hypot(...v) || 1; v = v.map(x => x / l); } S.set(c.n + c.q[0], v); }
    const Mw = new Map(); for (const x of N) { const l = x.m && !S.has(x.i + 't') && !S.has(x.i + 'r') && !S.has(x.i + 's') ? x.m : L0.trs(S.get(x.i + 't') || x.t, S.get(x.i + 'r') || x.r, S.get(x.i + 's') || x.s); Mw.set(x.i, x.p >= 0 ? M4(Mw.get(x.p), l) : l); } for (const p of PI_) { const x = N.find(x => x.i === p.p.no); if (x) p.m = M4(Mw.get(x.i), x.inv ||= inv(x.w)); } tabSale = sale.sol = true; }

  /* ---------- quelle pièce, où ---------- */
  function identites(VP, Mo, w, h) { if (!G.pret(P.qui)) return null; const Q = G.qu; G.vise(Q); gl.viewport(0, 0, w, h); gl.disable(gl.BLEND); gl.enable(gl.DEPTH_TEST); gl.depthMask(true); gl.clearColor(1, 1, 1, 0); gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT); const u = sers(P.qui); gl.uniformMatrix4fv(u.uVP, false, VP); gl.uniformMatrix4fv(u.uMo, false, Mo); G.tex(8, G.tg, u.uG); for (const p of paquets) { gl.bindVertexArray(p.v); gl.drawElements(gl.TRIANGLES, p.g.ni, gl.UNSIGNED_INT, 0); } gl.bindVertexArray(null); const o = new Uint8Array(w * h * 4); gl.readPixels(0, 0, w, h, gl.RGBA, gl.UNSIGNED_BYTE, o); return o; }
  function sous(X, Y) { if (!dernT || !PI_.length) return null; const r = 15, x = X / W * 2 - 1, y = 1 - Y / H * 2, sx = W / (2 * r), sy = H / (2 * r), Z = [sx, 0, 0, 0, 0, sy, 0, 0, 0, 0, 1, 0, -x * sx, -y * sy, 0, 1], o = identites(M4(Z, dernT.VP), dernT.Mo, 32, 32); if (!o) return null; let b = null, e = 1e9; for (let i = 0; i < 1024; i++) if (o[i * 4 + 3]) { const d = hypot((i & 31) - 15.5, (i >> 5) - 15.5); if (d < e) { e = d; b = o[i * 4] + o[i * 4 + 1] * 256; } } return b == null ? null : PI_[b]; }
  /* au repos, on regarde où chaque pièce se voit : c'est là que sa légende s'accroche */
  function visibles() { if (!etiq.size || !GR.some(g => g.nom)) return; const o = identites(dernT.VP, dernT.Mo, 160, 160); if (!o) return; const C = new Map(); for (let i = 0; i < 25600; i++) if (o[i * 4 + 3]) { const g = PI_[o[i * 4] + o[i * 4 + 1] * 256]?.gr; if (!g) continue; let c = C.get(g); if (!c) C.set(g, c = { n: 0, x: 0, y: 0 }); c.n++; c.x += i % 160; c.y += i / 160 | 0; } for (const g of GR) { const c = C.get(g); g.vu = c ? c.n / 25600 : 0; if (c) { const cx = c.x / c.n, cy = c.y / c.n; let e = 1e9; for (let i = 0; i < 25600; i++) if (o[i * 4 + 3] && PI_[o[i * 4] + o[i * 4 + 1] * 256]?.gr === g) { const d = hypot(i % 160 - cx, (i / 160 | 0) - cy); if (d < e) { e = d; g.ecran = [(i % 160 + .5) / 160 * W, (1 - ((i / 160 | 0) + .5) / 160) * H]; } } } } etiquette(true); }
  function etiquette(net) { if (!etiq.size || !dernT) return; const T = M4(dernT.VP, dernT.Mo), L = []; let sx = 0; for (const g of GR) if (g.nom && (!ISO || ISO.G.has(g))) { const o = g.off, e = V.ecl, c = [0, 1, 2].map(i => (g.min[i] + g.max[i]) / 2 + o[i] * e + (ISO?.s?.[i] || 0)), q_ = pt(T, ...c); let x = (q_[0] / q_[3] * .5 + .5) * W, y = (.5 - q_[1] / q_[3] * .5) * H; if (net && g.ecran && g.vu) { [x, y] = g.ecran; g.dx = [x, y]; } L.push({ id: g.id, nom: g.nom, x, y, aire: g.vu || 0, vu: net ? g.vu > 4e-4 : g.vu == null || g.vu > 4e-4, cote: x < W / 2 ? -1 : 1 }); } for (const f of etiq) try { f(L, !!net); } catch (x) { console.warn('objet', x); } }

  /* ---------- LES GESTES ---------- */
  const DO = new Map(), TMIN = -1.35, TMAX = 1.5; let id = null, tp = 0, bougeait = false, x0 = 0, y0 = 0, ecart = 0, mx = 0, my = 0, tapT = 0, tapX = 0, tapY = 0, HIS = [];
  /* un point de l'objet reste sous le doigt : on tourne d'autant d'angle que le doigt a parcouru de rayon */
  const angle = () => { const r = dernT ? .62 * V.zo * dernT.f / (dernT.D * V.zo) * H / 2 * V.zo : 160; return 1 / borne(r, 110, 420); };
  const stoppe = () => { douce = false; B.yaw = B.tan = null; V.vy = V.vt = 0; };
  cv.style.touchAction = 'none'; if (!cv.hasAttribute('tabindex')) cv.tabIndex = 0;
  const appui = e => { if (e.button > 0) return; try { cv.setPointerCapture(e.pointerId); } catch { /* déjà parti */ } DO.set(e.pointerId, [e.clientX, e.clientY]); dernGeste = performance.now(); stoppe(); if (DO.size === 1) { id = e.pointerId; bougeait = false; x0 = e.clientX; y0 = e.clientY; HIS = [[e.timeStamp, x0, y0]]; } else if (DO.size === 2) { bougeait = true; const [a, b] = [...DO.values()]; ecart = hypot(a[0] - b[0], a[1] - b[1]); mx = (a[0] + b[0]) / 2; my = (a[1] + b[1]) / 2; } B.zo = B.px = B.py = null; lance(); };
  const glisse = e => { const d = DO.get(e.pointerId); if (!d) return; const dx = e.clientX - d[0], dy = e.clientY - d[1]; d[0] = e.clientX; d[1] = e.clientY; dernGeste = performance.now();
    if (DO.size === 2) { const [a, b] = [...DO.values()], l = hypot(a[0] - b[0], a[1] - b[1]), x = (a[0] + b[0]) / 2, y = (a[1] + b[1]) / 2, r = cv.getBoundingClientRect(), u = 2 * (dernT?.D || 5) / (dernT?.f || 4) / H; zoomVers(l / max(1, ecart), x - r.left, y - r.top); V.px -= (x - mx) * u; V.py += (y - my) * u; ecart = l; mx = x; my = y; } else if (e.pointerId === id) { if (!bougeait) { if (hypot(e.clientX - x0, e.clientY - y0) < 5) return; bougeait = true; parle({ t: 'geste' }); } HIS.push([e.timeStamp, e.clientX, e.clientY]); if (HIS.length > 8) HIS.shift(); const k = angle(); V.yaw += dx * k; V.tan = borne(V.tan + dy * k, TMIN, TMAX); sens = dx < 0 ? -1 : 1; } n = 0; lance(); };
  const lache = e => { if (!DO.delete(e.pointerId)) return; dernGeste = performance.now(); if (DO.size === 1) { id = [...DO.keys()][0]; HIS = []; return; } if (e.type === 'pointercancel') { lance(); return; } const r = cv.getBoundingClientRect(), x = e.clientX - r.left, y = e.clientY - r.top;
    if (bougeait) { const L = HIS.filter(h => e.timeStamp - h[0] < 90); if (L.length > 1 && !calme()) { const a = L[0], b = L[L.length - 1], t = max(8, b[0] - a[0]) / 1e3, k = angle(); if (e.timeStamp - b[0] < 60) { V.vy = borne((b[1] - a[1]) / t * k, -14, 14); V.vt = borne((b[2] - a[2]) / t * k, -8, 8); } } }
    else { const t = performance.now(); if (t - tapT < 320 && hypot(x - tapX, y - tapY) < 26) { tapT = 0; M.recadre(); } else { tapT = t; tapX = x; tapY = y; const p = sous(x, y); parle({ t: 'piece', id: p ? p.gr.id : null, nom: p ? p.gr.nom : null }); } } lance(); };
  /* le point visé par les doigts reste sous les doigts */
  function zoomVers(k, x, y) { const z = borne(V.zo * k, .55, 7), u = dernT ? 2 * dernT.D / dernT.f / H : .01, dx = (x - W / 2) * u, dy = (H / 2 - y) * u, r = 1 - V.zo / z; V.px += dx * r; V.py += dy * r; V.zo = z; const l = 1.2; V.px = borne(V.px, -l, l); V.py = borne(V.py, -l, l); }
  const molette = e => { e.preventDefault(); dernGeste = performance.now(); const r = cv.getBoundingClientRect(); B.zo = B.px = B.py = null; zoomVers(exp(-borne(e.deltaY * (e.deltaMode === 1 ? 24 : 1), -240, 240) * (e.ctrlKey ? .012 : .0017)), e.clientX - r.left, e.clientY - r.top); reveille(); };
  const touche = e => { const k = e.key, a = { ArrowLeft: [-.35, 0], ArrowRight: [.35, 0], ArrowUp: [0, -.25], ArrowDown: [0, .25] }[k]; if (a) M.tourne(...a); else if (k === '+' || k === '=') M.zoom(1.25); else if (k === '-') M.zoom(.8); else if (k === '0' || k === 'Home') M.recadre(); else return; e.preventDefault(); e.stopPropagation(); };
  const E_ = [['pointerdown', appui], ['pointermove', glisse], ['pointerup', lache], ['pointercancel', lache], ['wheel', molette, { passive: false }], ['keydown', touche]]; for (const [k, f, o] of E_) cv.addEventListener(k, f, o);
  const visible = () => { if (!document.hidden) { dern = 0; reveille(); } }; document.addEventListener('visibilitychange', visible);
  const veilleur = new MutationObserver(() => { const l = document.documentElement.dataset.look || ''; if (l !== veilleur.l) { veilleur.l = l; couleurs(); } else lance(); }); veilleur.l = document.documentElement.dataset.look || ''; veilleur.observe(document.documentElement, { attributes: true, attributeFilter: ['data-look', 'class'] });
  const regle = new ResizeObserver(L => { const r = L[L.length - 1], p = r.devicePixelContentBoxSize?.[0]; taille(r.contentRect.width, r.contentRect.height, p?.inlineSize, p?.blockSize); });
  /* les pixels exacts de l'écran au bureau ; sur téléphone, 2,2 par point suffisent à l'œil et ménagent la batterie */
  function taille(w, h, pw, ph) { if (!w || !h) return; W = w; H = h; const d = devicePixelRatio || 1, k = petit ? min(d, 2.2) : min(d, 3), lim = petit ? 1.9e6 : 5.2e6; let a = round(w * k), b = round(h * k); if (!petit && pw && abs(pw - w * d) < 2 && abs(ph - h * d) < 2) { a = pw; b = ph; } const s = min(1, sqrt(lim / (a * b))); a = max(2, round(a * s)); b = max(2, round(b * s)); dpr = a / w; if (cv.width !== a || cv.height !== b) { cv.width = a; cv.height = b; if (G) for (const k of Object.keys(G.J)) quitte(k); } reveille(); }
  cv.addEventListener('webglcontextlost', e => { e.preventDefault(); perdu = true; cancelAnimationFrame(raf); raf = 0; if (!mort) parle({ t: 'perdu' }); }); cv.addEventListener('webglcontextrestored', () => { if (mort) return; prepare(); const g = paquets.map(p => p.g); paquets = g.map(envoie); file = []; for (const p of PI_) demande(p.p.matiere); reveille(); });

  /* ---------- L'API ---------- */
  function nettoie() { paquets.forEach(oublie); paquets = []; ISO = null; texs.forEach(t => t && G.jette(t, gl.deleteTexture)); texs.clear(); file = []; PI_ = []; GR = []; anime = false; animT = 0; }
  const change = nv => { if (nv.r === look.r && nv.m === look.m) return; const y = V.ecl ? -.4 : 0; if (!PI_.length || calme()) { look = nv; ancien = null; fr.v = 99; } else if (ancien && fr.entree) look = nv; else { ancien = look; look = nv; fr = { v: -.06, t: 0, y0: flotteH + y, ih: 1 / (haut0 + (V.ecl ? .8 : 0)) }; } reveille(); };
  const repos = () => { const T = haut0, large = max(...prof0.map(x => x[0]), .01) * 2; /* un objet plat se regarde d'un peu plus haut */ return borne(.16 + .22 * (1 - min(1, T / large)), .12, .42); };
  const trouve = i => PI_.find(p => p.p.id === i);
  /* démonté en file, un objet se regarde de biais : de face, chaque étage cacherait le suivant. Sur un écran debout, la file monte en diagonale */
  function presente(a) { const v = nrm([0, 1, 2].map(i => Rp[i] * a[0] + Rp[4 + i] * a[1] + Rp[8 + i] * a[2])), haut = W && H && W / H < .9, k = v.map(abs), z = k[2] >= k[0] && k[2] >= k[1], x = !z && k[0] >= k[1], c = z ? haut ? [.82, .72] : [1.02, .34] : x ? haut ? [.95, .74] : [.42, .3] : [REP.yaw, haut ? .2 : .24];
    douce = false; V.vy = V.vt = 0; dernGeste = performance.now(); const t = 2 * PI; B.yaw = c[0] + round((V.yaw - c[0]) / t) * t; B.tan = c[1]; B.zo = haut && (z || x) ? 1.08 : 1; B.px = B.py = 0; }
  const M = {
    async glb(buf) { const t = performance.now(), m = await lis(buf, { cote: petit ? 1024 : 2048 }); stats.lire = performance.now() - t; return m; },
    pose(m, { matiere = 'reel', entree = true, pose = null, lacet = null, tangage = null, droit = false, doux = false } = {}) { const av = [V.yaw, V.tan];
      if (mort) return M; /* un objet lourd ne laisse pas sa finesse réduite au suivant */ if (q < .84) q = .84; bien = lents = vues = 0;
      if (!m?.pieces?.length) throw Object.assign(Error('objet vide'), { code: 'vide' }); const t = performance.now(); nettoie(); mail = m; const D = hypot(...m.boite.max.map((v, i) => v - m.boite.min[i])) || 1; m.pieces.forEach((p, i) => { if (i < NT) PI_.push(inscrit(p, i)); }); const g = m.gpu || L0.emballe(PI_.map(p => p.p), D * 2e-5); if (!m.gpu) Object.defineProperty(m, 'gpu', { value: g, configurable: true, enumerable: false }); paquets = [envoie(g)]; for (const p of PI_) demande(p.p.matiere);
      const a = (pose || [0, 0, 0]).map(x => x * PI / 180); Rp = M4(rotZ(a[2]), M4(rotY(a[1]), rotX(a[0]))); flotte = 0; if (!droit) incline(); ecarte(); mesure(true); pose_lumiere(); look = { r: ['holo', 'fil'].includes(matiere) ? matiere : 'reel', m: null }; Object.assign(V, { yaw: 0, tan: 0, vy: 0, vt: 0, zo: 1, px: 0, py: 0, ecl: 0, eclV: 0, vise: 0 }); Object.assign(B, { yaw: null, tan: null, zo: null, px: null, py: null, ecl: 0, vise: null }); REP.yaw = lacet ?? (flotte ? .25 : troisQuarts()); REP.tan = tangage ?? repos(); V.yaw = REP.yaw; V.tan = REP.tan;
      if (entree && !calme()) { ancien = RIEN; entre = 0; fr = { v: -.06, t: 0, m: 0, entree: true, y0: flotteH, ih: 1 / haut0, avance: 0, sol: 0 }; V.yaw = REP.yaw - 1.25; B.yaw = REP.yaw; douce = true; } else { ancien = null; entre = 1; fr = { v: 99, y0: flotteH, ih: 1 / haut0 }; setTimeout(() => parle({ t: 'pret' })); } if (doux) { [V.yaw, V.tan] = av; B.yaw = REP.yaw + round((V.yaw - REP.yaw) / (2 * PI)) * 2 * PI; B.tan = REP.tan; douce = true; } sale.sol = tabSale = true; stats.poser = performance.now() - t; n = 0; reveille(); return M; },
    ajoute(p) { if (mort || !p?.positions?.length || PI_.length >= NT) return; if (!mail || !PI_.length || !mail.sup) { nettoie(); mail = { pieces: [], boite: { min: [1e30, 1e30, 1e30], max: [-1e30, -1e30, -1e30] }, triangles: 0, sup: true }; Rp = rotX(0); flotte = 0; ancien = null; entre = 1; Object.assign(V, { yaw: .55, tan: .24, vy: 0, vt: 0, zo: 1, px: 0, py: 0, ecl: 0, vise: 0 }); B.ecl = 0; REP.yaw = .55; REP.tan = .24; k0 = 0; }
      mail.pieces.push(p); mail.triangles += p.indices.length / 3; const x = inscrit(p, PI_.length); PI_.push(x); for (let c = 0; c < 3; c++) { mail.boite.min[c] = min(mail.boite.min[c], x.min[c]); mail.boite.max[c] = max(mail.boite.max[c], x.max[c]); } const D = hypot(...mail.boite.max.map((v, i) => v - mail.boite.min[i])) || 1; paquets.push(envoie(L0.emballe([p], D * 2e-5, x.i))); demande(p.matiere); delete mail.gpu; ecarte(); mesure(true); pose_lumiere(); fr = { v: 99, y0: 0, ih: 1 / max(haut0, 1e-6) }; const h = (x.max[1] - x.min[1]) * k0; x.y0 = (x.min[1] - cen[1]) * k0 * fr.ih; x.y1 = 1 / max(h * fr.ih, .02); x.a = calme() ? 1 : 0; x.saut = p.sort ? 0 : D * .16; sale.sol = tabSale = true; reveille(); },
    rendu(r) { change({ r: ['holo', 'fil'].includes(r) ? r : 'reel', m: look.m }); }, matiere(m) { change({ r: look.r === 'reel' || !m ? look.r : 'reel', m: m && MATIERES[m] ? m : null }); },
    teinte(c, i) { for (const p of PI_) if (i == null || p.gr.P.some(x => x.p.id === i)) { if (c) { p.t = c.map(v => borne(+v || 0, 0, 1)); p.tb = 1; } else p.tb = 0; } tabSale = true; reveille(); },
    eclate(k) { if (GR.length > 1) { const a = B.ecl > .2; B.ecl = borne(+k || 0, 0, 1); if (!a && B.ecl > .2 && mail?.infos?.axe) presente(mail.infos.axe); } reveille(); return GR.length; },
    tourne(dx, dy = 0) { douce = false; dernGeste = performance.now(); V.vy = V.vt = 0; B.yaw = (B.yaw ?? V.yaw) + (+dx || 0); if (dy) B.tan = borne((B.tan ?? V.tan) + dy, TMIN, TMAX); reveille(); }, auto(o) { V.auto = !!o; if (o) dernGeste = -1e9; reveille(); },
    face(f) { const F = { devant: [0, .06], derriere: [PI, .06], gauche: [PI / 2, .06], droite: [-PI / 2, .06], dessus: [0, 1.45], dessous: [0, -1.25] }[f]; if (!F) return; douce = false; dernGeste = performance.now(); V.vy = V.vt = 0; const t = 2 * PI; B.yaw = F[0] + round((V.yaw - F[0]) / t) * t; B.tan = F[1]; B.px = B.py = 0; B.zo = 1; reveille(); },
    zoom(k) { B.zo = borne((B.zo ?? V.zo) * (+k || 1), .55, 7); reveille(); }, recadre() { const t = 2 * PI; douce = false; dernGeste = performance.now(); V.vy = V.vt = 0; B.yaw = REP.yaw + round((V.yaw - REP.yaw) / t) * t; B.tan = REP.tan; B.zo = 1; B.px = B.py = 0; reveille(); },
    vise(i) { B.vise = i != null && trouve(i) ? i : null; reveille(); },
    isole(L) { const G_ = new Set((L || []).map(i => trouve(i)?.gr).filter(Boolean)), a = ISO; ISO = G_.size ? { G: G_, k: a ? 1 : 0, zo: 1, s: null } : null; if (!ISO && !a) return false; douce = false; if (ISO && W) { auCentre(B.ecl); B.zo = ISO.zo; } else B.zo = 1; B.px = B.py = 0; tabSale = sale.sol = true; reveille(); return !!ISO; }, anime(o) { anime = !!(o && mail?.anim) && !calme(); if (!o) for (const p of PI_) { p.m = null; tabSale = sale.sol = true; } reveille(); return !!mail?.anim; },
    /* l'objet tel qu'on le voit : couleur et matière demandées comprises */
    maillage() { if (!mail) return null; const x = look.m && MATIERES[look.m]; return { ...mail, pieces: PI_.map(({ p, tb, t }) => ({ ...p, matiere: x || tb ? { ...p.matiere, ...(x ? { couleur: x[0], metal: x[1], rugosite: x[2], verre: look.m === 'verre', alpha: look.m === 'verre' ? .25 : 1, image: null, imageMR: null, imageEmission: null, emission: [0, 0, 0] } : {}), ...(tb ? { couleur: t.slice(), image: null } : {}) } : p.matiere, couleurs: x || tb ? null : p.couleurs })) }; },
    infos: () => mail && { pieces: PI_.length, morceaux: GR.length, nommees: GR.filter(g => g.nom).map(g => ({ id: g.id, nom: g.nom })), triangles: mail.triangles, traits: paquets.reduce((s, p) => s + p.traits, 0), anime: !!mail.anim, octets: G.octets, ...stats, q, taille: [cv.width, cv.height], repos: n >= NB && !raf, look: { ...look }, eclate: V.ecl, lacet: V.yaw, tangage: V.tan, zoom: V.zo },
    async image() { if (!G || !PI_.length) return null; const J = jeu('photo', cv.width, cv.height); J.ac = G.cible(J.w, J.h, { fmt: G.F16, lin: false }); const nb = G.HDR ? 16 : 1; for (let i = 1; i <= nb; i++) { rend(J, i); G.vise(J.ac); if (i === 1) { gl.clearColor(0, 0, 0, 0); gl.clear(gl.COLOR_BUFFER_BIT); } gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE); const u = sers(P.copie); G.tex(0, J.sc.t, u.x); G.plein(); gl.disable(gl.BLEND); } montre(J, J.ac.t, 1 / nb); const c = document.createElement('canvas'); c.width = cv.width; c.height = cv.height; const x = c.getContext('2d'), s = i => '#' + [0, 1, 2].map(k => { const v = A.fonds[i * 3 + k]; return round(255 * (v <= .0031308 ? v * 12.92 : 1.055 * v ** (1 / 2.4) - .055)).toString(16).padStart(2, '0'); }).join(''), g = x.createRadialGradient(c.width / 2, c.height * .45, 0, c.width / 2, c.height * .5, max(c.width, c.height) * .75); g.addColorStop(0, s(0)); g.addColorStop(.6, s(1)); g.addColorStop(1, s(2)); x.fillStyle = g; x.fillRect(0, 0, c.width, c.height); x.drawImage(cv, 0, 0); quitte('photo'); reveille(); return new Promise(r => c.toBlob(r, 'image/png')); },
    marges(h, b, c) { if (h != null) marge.h = borne(h, 0, .4); if (b != null) marge.b = borne(b, 0, .4); if (c != null) marge.c = borne(c, 0, .3); reveille(); },
    quand(f) { dit.add(f); return () => dit.delete(f); }, etiquettes(f) { if (f) etiq.add(f); else etiq.clear(); reveille(); return () => etiq.delete(f); }, montre() { vu = true; dern = 0; reveille(); }, cache() { vu = false; cancelAnimationFrame(raf); raf = 0; dern = 0; },
    /* tout est rendu : mémoire de la carte, écouteurs, et la carte elle-même */
    retire() { if (mort) return; mort = true; cancelAnimationFrame(raf); raf = 0; for (const [k, f] of E_) cv.removeEventListener(k, f); document.removeEventListener('visibilitychange', visible); veilleur.disconnect(); regle.disconnect(); dit.clear(); etiq.clear(); if (G && !gl.isContextLost()) { nettoie(); for (const k of Object.keys(G.J)) quitte(k); } mail = null; tab = null; G = null; gl.getExtension('WEBGL_lose_context')?.loseContext(); } };
  /* un objet long et couché (un stylo, une épée) flotterait en trait au milieu de l'écran : on le présente en diagonale, comme on le tiendrait devant soi */
  function incline() { const mn = [1e30, 1e30, 1e30], mx = [-1e30, -1e30, -1e30]; for (const p of PI_) { const x = p.p.positions, pas = max(3, 3 * Math.floor(x.length / 3 / 4000)); for (let i = 0; i + 2 < x.length; i += pas) { const v = pt(Rp, x[i], x[i + 1], x[i + 2]); for (let c = 0; c < 3; c++) { mn[c] = min(mn[c], v[c]); mx[c] = max(mx[c], v[c]); } } } const d = mx.map((v, i) => v - mn[i]), l = d[0] >= d[2] ? 0 : 2, o = l ? 0 : 2; if (d[l] < 3.1 * max(d[1], d[o])) return; const a = (W && H ? W / H : 1) < .9 ? 56 : 34; Rp = M4(rotX(.18), M4(rotZ(a * PI / 180), M4(l === 2 ? rotY(PI / 2) : rotX(0), Rp))); flotte = 1; }
  couleurs(); prepare(); try { regle.observe(cv, { box: 'device-pixel-content-box' }); } catch { regle.observe(cv); } { const r = cv.getBoundingClientRect(); taille(r.width, r.height); }
  return M;
};
window.OrynObjet3D.lis = lis; window.OrynObjet3D.lecteur = L0;
}
