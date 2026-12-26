/* LE TRAIT, la présence de l'assistant : une seule ligne, jamais levée, et la perle du logo.
   Il écrit ce qu'il dit : l'heure, la température, le nombre de mails, la courbe de la journée. Au repos, il signe son nom ; le point des « i », c'est la perle.
   Entre deux lettres, la ligne passe derrière : de face on lit, de côté on voit qu'il n'y a qu'un trait.
   OrynTrace = la ligne elle-même (aucun écran, aucune carte graphique) ; OrynScenes.trait = la même en 3D sur le noyau d'accueil/moteur.js ; OrynTrait2D = le secours.
   La page donne l'état (va), les données à écrire (dis), le doigt (appui, glisse, lache), la place et le son. */
{
/* ================= LES DESSINS ================= */
const lisse = (L, n = 5) => { if (L.length < 3) return L; const o = [], g = i => L[Math.max(0, Math.min(L.length - 1, i))]; for (let i = 0; i < L.length - 1; i++) { const [a, b, c, d] = [g(i - 1), g(i), g(i + 1), g(i + 2)]; for (let k = 0; k < n; k++) { const t = k / n, u = t * t, v = u * t; o.push([0, 1].map(j => .5 * (2 * b[j] + (c[j] - a[j]) * t + (2 * a[j] - 5 * b[j] + 4 * c[j] - d[j]) * u + (3 * b[j] - a[j] - 3 * c[j] + d[j]) * v))); } } o.push(L[L.length - 1]); return o; };
/* La police est posée sur une grille grossière : ses courbes gardent des à-coups, invisibles sur un téléphone, à facettes sur un grand écran. On les adoucit sans rétrécir la lettre ; les vrais angles et les bouts ne bougent pas. */
const doux = L => { const n = L.length; if (n < 4) return L; const ferme = Math.hypot(L[0][0] - L[n - 1][0], L[0][1] - L[n - 1][1]) < .01, fixe = L.map((b, i) => { const a = L[i - 1], c = L[i + 1]; if (!a || !c) return true; const u = [b[0] - a[0], b[1] - a[1]], v = [c[0] - b[0], c[1] - b[1]]; return (u[0] * v[0] + u[1] * v[1]) / ((Math.hypot(...u) * Math.hypot(...v)) || 1) < .42; }); let P = L;
  for (let k = 0; k < 6; k++) { const f = k & 1 ? -.52 : .5; P = P.map((p, i) => fixe[i] ? p : [0, 1].map(j => p[j] + f * ((P[i - 1][j] + P[i + 1][j]) / 2 - p[j]))); } return P; };
/* angles arrondis, comme les chiffres de l'app */
const rond = (L, r = .2, ferme) => { const o = [], n = L.length; for (let i = 0; i < n; i++) { const b = L[i], a = L[i - 1] || (ferme && L[n - 2]), c = L[i + 1] || (ferme && L[1]); if (!a || !c) { o.push(b); continue; } const u = [a[0] - b[0], a[1] - b[1]], v = [c[0] - b[0], c[1] - b[1]], lu = Math.hypot(...u) || 1e-6, lv = Math.hypot(...v) || 1e-6, k = Math.min(r, lu / 2, lv / 2), p = [b[0] + u[0] / lu * k, b[1] + u[1] / lu * k], q = [b[0] + v[0] / lv * k, b[1] + v[1] / lv * k]; for (let j = 0; j <= 8; j++) { const t = j / 8, s = 1 - t; o.push([s * s * p[0] + 2 * s * t * b[0] + t * t * q[0], s * s * p[1] + 2 * s * t * b[1] + t * t * q[1]]); } } return o; };
const arc = (x, y, r, a, b, n = 26, ry = r) => Array.from({ length: n + 1 }, (_, i) => { const t = (a + (b - a) * i / n) * Math.PI / 180; return [x + Math.cos(t) * r, y + Math.sin(t) * ry]; });
const W = .98, m = .53, CH = {
  0: [W, [rond([[W / 2, 1], [W, 1], [W, 0], [0, 0], [0, 1], [W / 2, 1]], .26)]], 1: [.40, [rond([[0, .74], [.36, 1], [.36, 0]], .05)]],
  2: [W, [rond([[0, 1], [W, 1], [W, m], [0, m], [0, 0], [W, 0]], .22)]], 3: [W, [rond([[0, 1], [W, 1], [W, m], [.24, m]], .22), rond([[W - .2, m], [W, m], [W, 0], [0, 0]], .2)]],
  4: [W, [rond([[.72, 0], [.72, 1], [0, .27], [W, .27]], .07)]], 5: [W, [rond([[W, 1], [0, 1], [0, m + .04], [W, m + .04], [W, 0], [0, 0]], .2)]],
  6: [W, [rond([[W, 1], [0, 1], [0, 0], [W, 0], [W, m + .04], [0, m + .04]], .22)]], 7: [W, [rond([[0, 1], [W, 1], [.40, 0]], .14)]],
  8: [W, [rond([[.2, m], [W, m], [W, 1], [0, 1], [0, m], [0, m]], .2).slice(0, -9), rond([[.2, m], [0, m], [0, 0], [W, 0], [W, m], [.2, m]], .2)]], 9: [W, [rond([[W, m - .04], [0, m - .04], [0, 1], [W, 1], [W, 0], [0, 0]], .22)]],
  ':': [.10, [arc(.05, .72, .045, 90, 450, 10), arc(.05, .28, .045, 90, 450, 10)]], '°': [.30, [arc(.15, .86, .13, 90, 450, 18)]], ' ': [.34, []] };
/* une lettre accentuée s'écrit sans son accent ; ce qui n'existe pas dans la police est sauté */
const simple = t => String(t).normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[\u00a0\u202f]/g, ' ').replace(/’/g, "'");
const ecris = (t, h) => { const S = []; let c = 0, der = 0; for (const k of simple(t)) { const g = CH[k]; if (g) { for (const s of g[1]) S.push(s.map(p => [c + p[0] * h, p[1] * h])); c += (g[0] + .26) * h; der = .26 * h; } else { const l = LETTRES[k]; if (!l) continue; const e = h / 21; for (const s of l[1]) if (s.length) S.push(lisse(s.map(p => [c + p[0] * e, p[1] * e]))); c += l[0] * e; der = 0; } } return [S, c - der]; };
const nuage = (y = 0, e = 1) => [lisse([[-.46, -.20], [-.53, -.02], [-.38, .13], [-.20, .15], [-.06, .36], [.17, .33], [.27, .13], [.47, .08], [.51, -.10], [.40, -.20], [-.46, -.20]].map(p => [p[0] * e, p[1] * e + y]), 6)];
const ICONES = {
  soleil: () => { const L = [arc(0, 0, .25, 90, 450, 34)]; for (let i = 0; i < 8; i++) { const a = (90 + i * 45) * Math.PI / 180; L.push([[Math.cos(a) * .37, Math.sin(a) * .37], [Math.cos(a) * .52, Math.sin(a) * .52]]); } return L; },
  nuage: () => nuage(), pluie: () => [...nuage(.14, .92), ...[-.24, 0, .24].map(x => [[x + .04, -.16], [x - .06, -.44]])], orage: () => [...nuage(.14, .92), rond([[.10, -.10], [-.10, -.27], [.08, -.27], [-.08, -.50]], .02)],
  neige: () => [0, 60, 120].map(a => { const c = Math.cos(a * Math.PI / 180) * .46, s = Math.sin(a * Math.PI / 180) * .46; return [[-c, -s], [c, s]]; }), brume: () => [.26, .02, -.22].map((y, i) => lisse(Array.from({ length: 9 }, (_, k) => [(k / 8 - .5) * (.98 - (i & 1) * .2), y + .05 * Math.sin(k * 1.6 + i)]), 4)),
  lune: () => [[...arc(0, 0, .42, 58, 302, 34), ...arc(.30, 0, .365, 257, 103, 26)]],
  lettre: () => [rond([[-.50, 0], [-.50, -.30], [.50, -.30], [.50, .30], [-.50, .30], [-.50, 0]], .10) /* il se referme sur un côté : en haut, la couture se verrait */, rond([[-.44, .24], [0, -.10], [.44, .24]], .08)],
  jour: () => [rond([[-.42, .12], [-.42, -.40], [.42, -.40], [.42, .36], [-.42, .36], [-.42, .12]], .12), [[-.40, .12], [.40, .12]], [[.20, .26], [.20, .48]], [[-.20, .48], [-.20, .26]]],
  tache: () => [arc(0, 0, .43, 140, 500, 40), rond([[-.20, .01], [-.05, -.15], [.22, .17]], .04)],
  note: () => [rond([[-.36, .16], [-.36, -.44], [.36, -.44], [.36, .44], [-.36, .44], [-.36, .16]], .12), [[-.17, .16], [.17, .16]], [[.17, -.04], [-.17, -.04]], [[-.17, -.24], [.05, -.24]]],
  pouls: () => [rond([[-.54, 0], [-.26, 0], [-.10, .42], [.12, -.42], [.26, 0], [.54, 0]], .06)],
  heure: () => [arc(0, 0, .43, 90, 450, 40), rond([[0, .27], [0, 0], [.18, -.12]], .02)],
  carte: () => [rond([[-.50, 0], [-.50, -.32], [.50, -.32], [.50, .32], [-.50, .32], [-.50, 0]], .10), arc(-.22, .02, .11, 90, 450, 16), [[.06, .08], [.34, .08]], [[.06, -.10], [.24, -.10]]],
};

/* ================= LA LIGNE ================= */
const DITES = ['repos', 'parle', 'veille', 'coupe']; /* les états où une donnée affichée reste écrite */
const LU = { repos: .55, ecoute: .8, pense: .9, parle: .8, cherche: .9, agit: 1, confirme: .9, reussi: 1.3, erreur: .5, veille: .30, coupe: .26 }, TE = { confirme: 1, erreur: 2, coupe: 3 };
window.OrynTrace = (A, N, petit) => {
  const P = new Float32Array((N + 3) * 4), CUR = new Float32Array(N * 4), SNAP = new Float32Array(N * 4), O = new Float32Array(N * 3), OV = new Float32Array(N * 3), V = new Float32Array(64), pe = [-1.3, 0, 0], q = [0, 0, 0, 0];
  const his = x => { x = x < 0 ? 0 : x > 62 ? 62 : x; const i = x | 0; return V[i] + (V[i + 1] - V[i]) * (x - i); };
  /* un dessin = des tracés reliés par derrière, répartis en N points ; rep = où se pose la perle ; bo = sa hauteur, pour qu'il occupe toute la place */
  function dessin(S, rep) { const L = []; let y0 = 9, y1 = -9; S = S.filter(s => s.length); if (!S.length) S = [[[-.01, 0], [.01, 0]]]; S.forEach((s, j) => { if (j) { const a = S[j - 1][S[j - 1].length - 1], b = s[0], d = Math.hypot(a[0] - b[0], a[1] - b[1]), z = -Math.min(.42, .05 + d * .55); for (let k = 1; k < 12; k++) { const t = k / 12, e = t * t * (3 - 2 * t); L.push([a[0] + (b[0] - a[0]) * e, a[1] + (b[1] - a[1]) * e, Math.sin(Math.PI * t) ** .7 * z, 0]); } } s.forEach(p => { if (p[1] < y0) y0 = p[1]; if (p[1] > y1) y1 = p[1]; L.push([p[0], p[1], 0, 1]); }); });
    const c = [0]; for (let i = 1; i < L.length; i++) c.push(c[i - 1] + Math.hypot(L[i][0] - L[i - 1][0], L[i][1] - L[i - 1][1], L[i][2] - L[i - 1][2])); const T = c[c.length - 1], o = new Float32Array(N * 4); let k = 0; for (let i = 0; i < N; i++) { const d = T * i / (N - 1); while (k < L.length - 2 && c[k + 1] < d) k++; const f = Math.max(0, Math.min(1, (d - c[k]) / Math.max(1e-6, c[k + 1] - c[k]))); for (let j = 0; j < 4; j++) o[i * 4 + j] = L[k][j] + (L[k + 1][j] - L[k][j]) * f; } return { o, rep, bo: [y0, y1] }; }
  const fixe = D => Object.assign((s, t, i, q) => { const j = i * 4, o = D.o; q[0] = o[j]; q[1] = o[j + 1] + .010 * Math.sin(t * .8 + s * 7); q[2] = o[j + 2] + .055 * Math.sin(t * .55 + s * 9); q[3] = o[j + 3]; }, { bo: D.bo });
  /* son nom, à la plume : le point des i, c'est la perle, qui passe de l'un à l'autre */
  function signe(nom) { const S = [], Q = []; let c = 0; for (const k of simple(nom)) { const l = LETTRES[k]; if (!l) continue; let T = l[1]; if (k === 'i' || k === 'j') { const pt = T.find(s => s.length < 6 && Math.min(...s.map(p => p[1])) > 8); if (pt) { Q.push([c + pt.reduce((a, p) => a + p[0], 0) / pt.length, 13.5]); T = T.filter(s => s !== pt); } } T.forEach(s => s.length && S.push(s.map(p => [c + p[0], p[1]]))); c += l[0]; }
    if (!S.length) return nom === 'Oryn' ? { D: dessin([]), P: [] } : signe('Oryn');
    /* les lettres liées se rejoignent : on soude les bouts proches */
    const J = [S[0].slice()]; for (const s of S.slice(1)) { const a = J[J.length - 1], z = a[a.length - 1], d = Math.hypot(z[0] - s[0][0], z[1] - s[0][1]); if (d < 4.5) a.push(...s.slice(d < .6 ? 1 : 0)); else J.push(s.slice()); }
    const k = Math.min(1.86 / c, .052); return { D: dessin(J.map(s => lisse(petit ? s : doux(s), 8).map(p => [(p[0] - c / 2) * k, (p[1] - 4) * k]))), P: Q.map(p => [(p[0] - c / 2) * k, (p[1] - 4) * k + .02]) }; }
  let nom = A.nom || 'Virgile', NOM = signe(nom);
  const bo = (y0, y1, f) => Object.assign(f, { bo: [y0, y1] });
  /* chaque état : où se trouve le point s de la ligne à l'instant t */
  const G = { repos: fixe(NOM.D),
    /* une corde tendue vers vous, que votre voix fait vibrer */
    ecoute: bo(-.46, .46, (s, t, i, q) => { const u = s * 2 - 1, b = 1 - u * u, v = his(Math.abs(u) * 44); q[0] = u * 1.12; q[1] = b * v * .52 * Math.sin(s * 58 - t * 30) + .012 * Math.sin(t * 2 + s * 5); q[2] = u * -.55 + b * v * .30 * Math.cos(s * 58 - t * 30); q[3] = .62; }),
    pense: bo(-.60, .60, (s, t, i, q) => { const a = s * 2 * Math.PI, w = t * .55; q[0] = .80 * Math.cos(3 * a + w); q[1] = .62 * Math.cos(4 * a + w * .7 + 1.1); q[2] = .70 * Math.sin(7 * a + w * .4); q[3] = .72; }),
    /* sa voix s'écrit : chaque syllabe est une boucle, haute si elle est forte */
    parle: bo(-.46, .46, (s, t, i, q) => { const n = (1 - s) * 60, v = his(n), f = (t - n * .014) * 15.5; q[0] = -1.02 + s * 2.04 + Math.cos(f) * (.035 + .055 * v); q[1] = Math.sin(f) * (.045 + .50 * v) * (.35 + .65 * Math.sin(Math.PI * Math.min(1, s * 1.02))); q[2] = Math.cos(f * .5) * .22 * v; q[3] = .55 + .5 * v; }),
    /* il balaie le terrain, ligne après ligne ; une crête suit son regard */
    cherche: bo(-.62, .50, (s, t, i, q) => { const n = 13, l = s * n, r = Math.min(n - 1, l | 0), f = l - r, tr = f > .9 ? (f - .9) / .1 : 0, x0 = Math.min(1, f / .9) * 2 - 1, x = (r & 1 ? -1 : 1) * x0, z = -1 + 2 * (r + tr) / (n - 1), b = 1 - x * x * .9, c = Math.sin(t * .9) * .95, h = .22 * Math.sin(x * 3.1 + z * 2.2 + t * .35) * Math.cos(z * 2.7 - x * 1.4 - t * .22) + .15 * Math.sin(x * 6.3 - z * 4.1 + 1) + .46 * Math.exp(-((z - c) ** 2) * 9 - ((x - .55 * Math.sin(t * .61)) ** 2) * 7); q[0] = x * .96; q[2] = z * .95; q[1] = -.34 + h * b; q[3] = .52; }),
    agit: bo(-.40, .40, (s, t, i, q) => { const a = s * 2 * Math.PI, w = 1 / (1 + Math.sin(a) ** 2); q[0] = 1.0 * Math.cos(a) * w; q[1] = .95 * Math.sin(a) * Math.cos(a) * w; q[2] = .30 * Math.sin(a) + .06 * Math.sin(a * 6 - t * 8); q[3] = .85; }),
    /* la perle est le point de la question */
    confirme: Object.assign(fixe(dessin([[...arc(0, .30, .34, 172, -52, 44), ...rond([[.21, .03], [0, -.16], [0, -.36]], .14)]])), { bo: [-.64, .66] }), reussi: fixe(dessin([rond([[-.62, .02], [-.18, -.44], [.66, .52]], .10)])),
    /* rompu : les deux bouts retombent, la perle roule au sol */
    erreur: bo(-.72, .44, (s, t, i, q) => { const g = s < .5 ? -1 : 1, u = s < .5 ? s * 2 : (1 - s) * 2; q[0] = g * (1.02 - .74 * u ** 1.5); q[1] = .30 - .78 * u * u + .015 * Math.sin(t * 1.4 + s * 6); q[2] = g * .10 * u; q[3] = Math.abs(s - .5) < .003 ? 0 : .8; }) };
  G.veille = G.coupe = G.repos;
  const signature = t => { const L = NOM.P; if (!L.length) return null; const c = t / 3.4, i = Math.floor(c) % L.length, j = (i + 1) % L.length, f = Math.max(0, Math.min(1, (c % 1 - .62) / .38)), e = f * f * (3 - 2 * f), a = L[i], b = L[j]; return [a[0] + (b[0] - a[0]) * e, a[1] + (b[1] - a[1]) * e + (i === j ? 0 : Math.sin(Math.PI * f) * .30), .03]; };
  /* la perle : un point de l'espace, ou une place sur la ligne (de 0 à 1) */
  const PE = { repos: signature, veille: signature, coupe: signature, confirme: t => [0, -.58 + .02 * Math.sin(t * 2.4), 0], erreur: (t, d) => { const y = .34 - Math.min(1, d * 1.9) ** 2 * 1.02; return [.02 + Math.min(.42, Math.max(0, d - .5) * .22), y + (d > .52 && d < .9 ? Math.sin((d - .52) / .38 * Math.PI) * .16 : 0), .16]; },
    cherche: t => { const z = Math.sin(t * .9) * .95, x = .55 * Math.sin(t * .61); return [x * 1.06, .28 + .1 * Math.sin(t * 2.1), z * .95]; }, agit: t => t * .62 % 1, pense: t => t * .13 % 1, ecoute: () => .5, parle: () => 1, reussi: () => 1 };
  const T3 = [0, 1, 2].map(() => new Ressort(0, 8, 1)), F = { lu: new Ressort(.6, 7, 1), ax: new Ressort(0, 5, .8), ha: new Ressort(.5, 6.5, 1), mi: new Ressort(0, 6.5, 1) };
  let etat = 'repos', gen = G.repos, u = 0, dur = 1.5, t0 = 0, tm = 0, don = null, gd = null, prise = -1, ow = false, acc = 0, lac = 0, tan = 0, vl = 0, vt = 0, tenu = false;
  for (let i = 0; i < N; i++) { const s = i / (N - 1); SNAP[i * 4] = s * 2.6 - 1.3; SNAP[i * 4 + 1] = -.1; SNAP[i * 4 + 3] = .4; } CUR.set(SNAP);
  /* il se cadre sur ce qu'il écrit : un chiffre seul prend toute la place, un dessin haut se recule */
  const cadre = g => { const [a, b] = g.bo; F.ha.va(Math.max(.30, (b - a) / 2 + .09)); F.mi.va((a + b) / 2); };
  const vers = (g, d) => { SNAP.set(CUR); gen = g; u = 0; dur = A.fixe?.() ? .001 : d; t0 = tm; cadre(g); if (A.fixe?.()) for (const k of ['ha', 'mi']) F[k].pose(F[k].b); T.bouge_(d * 1000 + 400); };
  const ecrit = () => !!gd && DITES.includes(etat);
  function suit(d) { const g = ecrit() ? gd : G[etat]; if (g !== gen) vers(g, d); }
  const T = { P, V, pe, N, F, T3, bouge_: () => {}, get etat() { return etat; }, get t() { return tm; }, get ecrit() { return ecrit(); }, get lac() { return lac; }, get tan() { return tan; }, get tourne() { return etat === 'pense'; },
    va(k) { if (!PE[k]) return; const p = etat; etat = k; T3.forEach((r, i) => r.va(TE[k] === i + 1 ? 1 : 0)); F.lu.va(LU[k]); F.ax.va(k === 'cherche' ? .52 : 0); if (k !== p) suit(k === 'ecoute' ? .42 : k === 'reussi' ? .55 : k === 'parle' ? .6 : k === 'erreur' ? .7 : 1.15); T.bouge_(1200); },
    /* une donnée : un pictogramme, un texte court, puis une courbe de valeurs de 0 à 1 ; la perle se pose à « repere » (0 à 1 le long de la courbe) */
    dis(o) { if (!o || !(o.texte || o.icone || o.courbe?.length > 1)) { if (gd) { don = gd = null; suit(1); } return; }
      const S = [], h = .50, crb = o.courbe?.length > 1, [L, wt] = ecris(o.texte || '', h), ic = ICONES[o.icone]?.(), wi = ic ? .56 : 0, tr = ic && wt ? .20 : 0, larg = wi + tr + wt, fin = crb ? 0 : .16, e = Math.min(crb ? 1 : 1.35, (1.86 - fin) / Math.max(.1, larg)); let x = -(larg * e + fin) / 2; /* fin : la place de la perle, après le dernier signe */ const y0 = crb ? .14 : -.25 * e;
      if (ic) { ic.forEach(s => S.push(s.map(p => [x + (wi / 2 + p[0] * .53) * e, y0 + (h / 2 + p[1] * .53) * e]))); x += (wi + tr) * e; } L.forEach(s => S.push(s.map(p => [x + p[0] * e, y0 + p[1] * e])));
      let rep = [x + wt * e + .10, y0, 0]; if (crb) { const c = o.courbe.map((v, i) => [-1 + 2 * i / (o.courbe.length - 1), -.62 + Math.max(0, Math.min(1, v)) * .46]), z = o.marches ? rond(c.flatMap(([x, y], i) => { const a = c[i - 1], d = 1 / (c.length - 1); return a && a[1] !== y ? [[x - d, a[1]], [x - d, y]] : i === 0 || i === c.length - 1 ? [[x, y]] : []; }), .035) : lisse(c, 6); S.push(z.slice().reverse());
        if (o.repere != null) { const X = -1 + 2 * Math.max(0, Math.min(1, o.repere)); let i = 0; while (i < z.length - 2 && z[i + 1][0] < X) i++; const a = z[i], b = z[i + 1], k = Math.max(0, Math.min(1, (X - a[0]) / Math.max(1e-6, b[0] - a[0]))); rep = [X, a[1] + (b[1] - a[1]) * k, .03]; } }
      don = dessin(S, rep); don.bo = [crb ? -.70 : don.bo[0], don.bo[1]]; gd = fixe(don); suit(1.35); },
    /* un point de la courbe écrite, dans le repère du trait : c'est là que la page pose les heures */
    point: (c, h, n) => [-1 + 2 * c / Math.max(1, n - 1), -.62 + h * .46, 0],
    nomme(n) { n ||= 'Virgile'; if (n === nom) return; nom = n; NOM = signe(n); const g = gen === G.repos; G.repos = G.veille = G.coupe = fixe(NOM.D); if (g) suit(1.2); },
    get bouge() { return u < 1 || ow || tenu || T3.some(r => r.bouge) || Object.values(F).some(r => r.bouge) || Math.abs(vl) + Math.abs(vt) > .02 || Math.abs(lac) + Math.abs(tan) > .01 || ['ecoute', 'pense', 'cherche', 'agit', 'parle'].includes(etat) || etat === 'erreur' && tm - t0 < 3; },
    /* le doigt : sur la ligne, il la pince, elle le suit sans le moindre retard puis vibre ; à côté, il fait tourner le dessin */
    appui(i) { tenu = true; vl = vt = 0; prise = i ?? -1; if (prise >= 0) { ow = true; OV.fill(0); } },
    tire(dx, dy) { const w = N * .035; for (let i = Math.max(0, prise - w * 4 | 0); i < Math.min(N, prise + w * 4); i++) { const g = Math.exp(-(((i - prise) / w) ** 2) * .7); O[i * 3] += dx * g; O[i * 3 + 1] += dy * g; } },
    tourner(dx, dy, vx, vy) { lac += dx * .0085; tan = Math.max(-.9, Math.min(.9, tan + dy * .0065)); vl = vx * .0085; vt = vy * .0065; },
    get prise() { return prise; }, lache() { prise = -1; tenu = false; },
    avant(dt, t) { tm = t; T3.forEach(r => r.pas(dt)); for (const k in F) F[k].pas(dt);
      /* la voix, telle qu'elle était il y a n pas de 14 ms : V[0] = maintenant */
      const n = A.son ? A.son() : 0; acc += dt; while (acc > .014) { acc -= .014; V.copyWithin(1, 0, 63); V[0] += (n - V[0]) * .62; }
      if (!tenu) { lac += vl * dt; tan += vt * dt; const f = Math.exp(-dt * 2.4); vl *= f; vt *= f; const r = Math.exp(-dt * (Math.abs(vl) + Math.abs(vt) < .35 ? 1.5 : .1)); lac *= r; tan *= r; }
      const sp = .85, e0 = u < 1 ? (u = Math.min(1, u + dt / dur)) : 1;
      if (ow && prise < 0) { let max = 0; const n = 4, h = Math.min(dt, .033) / n; for (let k = 0; k < n; k++) { for (let j = 0; j < 3; j++) for (let i = 0; i < N; i++) { const x = O[i * 3 + j], a = i ? O[(i - 1) * 3 + j] : 0, b = i < N - 1 ? O[(i + 1) * 3 + j] : 0; OV[i * 3 + j] += ((a + b - 2 * x) * 13000 - 230 * x - 3.2 * OV[i * 3 + j]) * h; } for (let i = 0; i < N * 3; i++) O[i] += OV[i] * h; }
        for (let i = 0; i < N * 3; i++) { const m = Math.abs(O[i]) + Math.abs(OV[i]) * .05; if (m > max) max = m; } if (max < .0012) { O.fill(0); OV.fill(0); ow = false; } }
      for (let i = 0; i < N; i++) { const s = i / (N - 1), j = i * 4; gen(s, t, i, q); if (e0 < 1) { let k = (e0 * (1 + sp) - s * sp); k = k < 0 ? 0 : k > 1 ? 1 : k; k = k * k * k * (k * (k * 6 - 15) + 10); const b = Math.sin(Math.PI * k), g = 1 - k; CUR[j] = SNAP[j] * g + q[0] * k; CUR[j + 1] = SNAP[j + 1] * g + q[1] * k + b * .10; CUR[j + 2] = SNAP[j + 2] * g + q[2] * k + b * .55; CUR[j + 3] = SNAP[j + 3] * g + q[3] * k; } else { CUR[j] = q[0]; CUR[j + 1] = q[1]; CUR[j + 2] = q[2]; CUR[j + 3] = q[3]; } }
      /* l'épaisseur suit l'inclinaison de la plume, et la voix la gonfle en passant */
      const r0 = petit ? .0205 : .0175, nib = 38 * Math.PI / 180, cn = Math.cos(nib), sn = Math.sin(nib), gv = ecrit() ? .55 : .85; for (let i = 0; i < N; i++) { const j = i * 4, a = Math.max(0, i - 1) * 4, b = Math.min(N - 1, i + 1) * 4, dx = CUR[b] - CUR[a], dy = CUR[b + 1] - CUR[a + 1], l = Math.hypot(dx, dy) + 1e-6, si = Math.abs((dy * cn - dx * sn) / l), w = CUR[j + 3], v = his(i / N * 59), k = (i + 1) * 4; P[k] = CUR[j] + O[i * 3]; P[k + 1] = CUR[j + 1] + O[i * 3 + 1]; P[k + 2] = CUR[j + 2] + O[i * 3 + 2]; P[k + 3] = r0 * (w < .02 ? .16 : .16 + .84 * w * (.50 + .72 * si)) * (1 + v * gv * w); }
      for (let c = 0; c < 4; c++) { P[c] = P[4 + c]; P[(N + 1) * 4 + c] = P[(N + 2) * 4 + c] = P[N * 4 + c]; }
      /* la perle mène le trait tant qu'il se dessine, puis va où elle sert */
      const sa = s => { const f = Math.max(0, Math.min(1, s)) * (N - 1), i = Math.min(N - 2, f | 0), k = f - i, a = (i + 1) * 4; return [0, 1, 2].map(c => P[a + c] + (P[a + 4 + c] - P[a + c]) * k); }; let b; if (e0 < 1 && etat !== 'erreur') b = sa((e0 * (1 + sp) - .5) / sp); else { const r = ecrit() ? don.rep : PE[etat](t, t - t0); b = r == null ? sa(1) : typeof r === 'number' ? sa(r) : r; } const h = Math.min(dt, .04), x = A.fixe?.() ? 1 : 1 - Math.exp(-h * (etat === 'ecoute' || etat === 'parle' && !ecrit() ? 60 : 21)); for (let c = 0; c < 3; c++) pe[c] += (b[c] - pe[c]) * x; } };
  cadre(gen); for (const k of ['ha', 'mi']) F[k].pose(F[k].b); return T;
};
/* le point de la ligne le plus proche du doigt, ou rien s'il est à plus de 34 pixels */
const sous = (T, ecran, X, Y) => { let m = 34, k = -1; for (let i = 0; i < T.N; i += 3) { const j = (i + 1) * 4, [x, y] = ecran(T.P[j], T.P[j + 1], T.P[j + 2]), d = Math.hypot(x - X, y - Y); if (d < m) { m = d; k = i; } } return k; };

/* ================= EN 3D ================= */
window.OrynScenes.trait = { fab(M, A) {
  const { gl, TETE, PALETTE, BRUIT, MATIERE } = M, petit = matchMedia('(max-width:760px)').matches, N = petit ? 860 : 1100, R = petit ? 10 : 12, T = OrynTrace(A, N, petit), { P, V, pe, F, T3 } = T; T.bouge_ = ms => M.reveille(ms);
  M.ms = 4; M.prof = true; M.serre = M.grand; M.pix = petit ? 1.8e6 : 2.6e6; Object.assign(M.post, { halo: .13, vignette: .36, frange: .003, expo: 1 });
  /* teinte : ambre s'il demande, rouge en panne, gris hors réseau */
  const GLSL = `uniform vec4 uTe;uniform float uT,uV[64];
float voix(float s){float x=clamp(s,0.,1.)*62.;int i=int(x);return mix(uV[i],uV[i+1],fract(x));}
vec3 humeur(vec3 c){c=mix(c,vec3(1.,.56,.15)*max(dot(c,vec3(.6)),.25),uTe.x);c=mix(c,vec3(1.,.13,.10)*max(dot(c,vec3(.6)),.25),uTe.y);return mix(c,vec3(dot(c,vec3(.33))),uTe.z);}
`;
  /* le studio : une grande fenêtre douce, un contre-jour coloré, l'horizon de l'ambiance */
  M.fabEnv(`uniform vec4 uTe;
vec3 monde(vec3 d){float y=d.y;vec3 c=mix(uFd[2]*.4,uFd[1]*.9,smoothstep(-.7,.9,y));
 vec3 f=normalize(vec3(-.50,.74,.45));float k=smoothstep(.62,.93,dot(d,f));c+=vec3(1.)*k*k*3.0;
 float l=smoothstep(.13,.015,abs(dot(d,normalize(vec3(.92,.08,.40)))))*smoothstep(-.3,.5,-d.z);c+=mix(C1,C2,.5+.5*y)*l*4.6;
 float b=smoothstep(.66,.98,dot(d,normalize(vec3(.80,-.10,.45))));c+=mix(C3,C4,.35)*b*2.1;
 float g=smoothstep(.74,.99,dot(d,normalize(vec3(-.90,-.25,-.2))));c+=C1*g*1.6;
 c+=iris(.1+y*.4+d.x*.15)*exp(-y*y*16.)*.5;
 c=mix(c,vec3(1.,.56,.15)*dot(c,vec3(.45)),uTe.x*.8);c=mix(c,vec3(1.,.16,.12)*dot(c,vec3(.45)),uTe.y*.85);return mix(c,vec3(dot(c,vec3(.33))),uTe.z);}`);
  const gF = M.prog(null, TETE + PALETTE + BRUIT + GLSL + `in vec2 v;out vec4 o;uniform vec4 uCo;uniform vec2 uRa;
void main(){vec2 p=(v*2.-1.)*uRa,q=p-uCo.xy;float d=length(q*vec2(.85,1.1)),w=br2(p*1.5+vec2(uT*.02,0.))*.6+br2(p*3.4-vec2(0.,uT*.03))*.4;
 vec3 c=mix(uFd[2],uFd[1],smoothstep(1.5,-1.3,p.y+.3*w))*.42;c+=uFd[0]*.34*exp(-d*d*.8);
 vec3 te=humeur(mix(C2,C1,smoothstep(-.9,.9,q.x+.4*q.y+w-.5)));c+=te*uCo.w*(.030*exp(-d*2.2)+.030*exp(-d*d*4.))*(.6+.8*w)*(1.+uV[2]*1.1);
 o=vec4(SERRE(c*uCo.z),1.);}`);
  /* uMi = 1 : le reflet, sous le plan uY */
  const gT = M.prog(`#version 300 es
precision highp float;precision highp int;
in vec4 p0,p1,p2,p3;in vec2 a;uniform mat4 uVP,uW;uniform vec3 uO;uniform float uTa,uN,uY,uMi,uPx;out vec3 vN,vP,vT;out vec2 vS;${M.grand ? 'flat out float vB;' : ''}
void main(){${M.grand ? /* entre deux points, une vraie courbe : sur grand écran, on verrait les cordes */ 'float x=a.x,y=x*x,z=y*x;vec3 c=.5*(2.*p1.xyz+(p2.xyz-p0.xyz)*x+(2.*p0.xyz-5.*p1.xyz+4.*p2.xyz-p3.xyz)*y+(3.*p1.xyz-p0.xyz-3.*p2.xyz+p3.xyz)*z),t=.5*((p2.xyz-p0.xyz)+2.*(2.*p0.xyz-5.*p1.xyz+4.*p2.xyz-p3.xyz)*x+3.*(3.*p1.xyz-p0.xyz-3.*p2.xyz+p3.xyz)*y);if(dot(t,t)<1e-12)t=p2.xyz-p1.xyz;' : 'vec3 c=mix(p1.xyz,p2.xyz,a.x),t=mix(p2.xyz-p0.xyz,p3.xyz-p1.xyz,a.x);'}float w=mix(p1.w,p2.w,a.x),r=w*uTa;if(w>.004)r=max(r,uPx);${M.grand ? 'vB=min(.42,.62*sqrt(uPx/max(r,1e-5)));' : ''}
 vec3 P=(uW*vec4(c,1.)).xyz,T=normalize(mat3(uW)*t+vec3(1e-6,0.,0.));if(uMi>0.){P.y=2.*uY-P.y;T.y=-T.y;}vec3 V=normalize(uO-P),S=normalize(cross(T,V)),F=cross(S,T);
 float an=a.y*6.2831853;vN=S*cos(an)+F*sin(an);P+=vN*r;vP=P;vT=T;vS=vec2((float(gl_InstanceID)+a.x)/uN,w);gl_Position=uVP*vec4(P,1.);}`, TETE + PALETTE + MATIERE + GLSL + `in vec3 vN,vP,vT;in vec2 vS;out vec4 o;uniform vec3 uO;uniform vec4 uL;uniform float uY,uMi,uTa;uniform vec3 uPe;${M.grand ? 'flat in float vB;' : ''}
void main(){vec3 N=normalize(vN),V=normalize(uO-vP);${M.grand ? /* au bord du tube, un pixel couvre tout un pan de reflet : on garde sa moyenne, sinon il sème des pointillés */ '{float tv=dot(normalize(vT),V);N=normalize(N+V*max(0.,vB*sqrt(max(0.,1.-tv*tv))-dot(N,V)));}' : ''}float nv=max(dot(N,V),0.),s=vS.x;
 vec3 te=humeur(iris(s*.80+uT*.012));
 /* chrome sombre : il reflète le studio, et sa couleur glisse avec l'angle */
 vec3 fi=mix(vec3(1.),te*1.75,(.35+.65*uMa.x)*(.16+.66*pow(1.-nv,1.5)));vec3 c=env(reflect(-V,N),.09)*mix(.55,1.,fres(nv,.3))*fi*1.25;
 vec3 l=normalize(vec3(-.45,.72,.55));float an=pow(max(sqrt(max(1.-pow(dot(normalize(vT),l),2.),0.))*sqrt(max(1.-pow(dot(normalize(vT),V),2.),0.))-dot(normalize(vT),l)*dot(normalize(vT),V),0.),60.);c+=fi*an*.9*nv;
 /* la voix le parcourt ; la perle l'éclaire en passant */
 float ve=voix(s*.95);c+=mix(te,vec3(1.),.30)*ve*ve*uL.x*(.5+1.1*nv);
 float dp=length(vP-uPe)/uTa;c+=mix(te,vec3(1.),.55)*uL.y*(.05/(dp*dp+.02))*(.3+.7*max(dot(N,normalize(uPe-vP)),0.));
 c+=te*uL.z*pow(nv,2.);
 float k=mix(.45,1.,smoothstep(-.75,.55,(vP.z)/uTa));k*=smoothstep(.001,.010,vS.y);if(uMi>0.)k*=.15*exp(-(uY-vP.y)/uTa*4.4);
 c*=k*uL.w;c=min(c,vec3(24.));o=vec4(SERRE(c),1.);}`, ['p0', 'p1', 'p2', 'p3', 'a']);
  const gP = M.prog(`#version 300 es
precision highp float;in vec3 a;uniform mat4 uVP;uniform vec3 uPe,uO;uniform float uRp,uY,uMi;out vec3 vN,vP;void main(){vN=a;vec3 P=uPe+a*uRp;if(uMi>0.){P.y=2.*uY-P.y;vN.y=-vN.y;}vP=P;gl_Position=uVP*vec4(P,1.);}`,
    TETE + PALETTE + MATIERE + GLSL + `in vec3 vN,vP;out vec4 o;uniform vec3 uO;uniform vec4 uL;uniform float uMi,uY,uTa;
void main(){vec3 N=normalize(vN),V=normalize(uO-vP);float nv=max(dot(N,V),0.);vec3 c=env(reflect(-V,N),.05)*(.3+.7*fres(nv,.2));c+=humeur(mix(vec3(1.),iris(.5+.5*N.y+.3*N.x),.35*(1.-nv)+.08))*(.55+.9*uV[1])*(.35+.65*nv)*1.5;if(uMi>0.)c*=.18*exp(-(uY-vP.y)/uTa*4.4);o=vec4(SERRE(c*uL.w),1.);}`, ['a']);

  /* géométrie : chaque morceau de tube lit quatre points voisins de la ligne */
  const va = gl.createVertexArray(), bP = gl.createBuffer(), bA = gl.createBuffer(), vb = gl.createVertexArray(), bB = gl.createBuffer(); let nB;
  gl.bindVertexArray(va); gl.bindBuffer(gl.ARRAY_BUFFER, bP); gl.bufferData(gl.ARRAY_BUFFER, P, gl.DYNAMIC_DRAW); for (let i = 0; i < 4; i++) { gl.enableVertexAttribArray(i); gl.vertexAttribPointer(i, 4, gl.FLOAT, false, 16, 16 * i); gl.vertexAttribDivisor(i, 1); }
  const K = M.grand ? 2 : 1; { const v = []; for (let k = 0; k < K; k++) { if (k) v.push(k / K, 1, k / K, 0); for (let i = 0; i <= R; i++) v.push(k / K, i / R, (k + 1) / K, i / R); } gl.bindBuffer(gl.ARRAY_BUFFER, bA); gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(v), gl.STATIC_DRAW); gl.enableVertexAttribArray(4); gl.vertexAttribPointer(4, 2, gl.FLOAT, false, 0, 0); }
  gl.bindVertexArray(vb); { const v = [], q = (i, j) => { const a = i / 16 * Math.PI, b = j / 24 * 2 * Math.PI; return [Math.sin(a) * Math.cos(b), Math.cos(a), Math.sin(a) * Math.sin(b)]; }; for (let i = 0; i < 16; i++) for (let j = 0; j < 24; j++) v.push(...q(i, j), ...q(i + 1, j), ...q(i + 1, j + 1), ...q(i, j), ...q(i + 1, j + 1), ...q(i, j + 1)); nB = v.length / 3; gl.bindBuffer(gl.ARRAY_BUFFER, bB); gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(v), gl.STATIC_DRAW); gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0, 3, gl.FLOAT, false, 0, 0); } gl.bindVertexArray(null);

  /* place à l'écran, donnée par la page : centre (x, y), demi-largeur (l) et hauteur (h) permises, de 0 à 1 */
  const cam = { f: 3.1, d: 4.6 }; let hw = 1, hh = 1, cx = 0, cy = 0, ta = 1, vp = Mat.id(), w = Mat.id(), mv = Mat.id();
  function place() { const as = M.w / M.h, p = A.place, i = A.incl || [0, 0], t = A.fixe?.() ? 0 : M.t; hh = cam.d / cam.f; hw = hh * as; ta = Math.min(p.l * hw, p.h * hh / F.ha.x); cx = (p.x * 2 - 1) * hw; cy = (1 - p.y * 2) * hh - F.mi.x * ta; vp = Mat.mul(Mat.persp(cam.f, as, .1, 30), Mat.tr(0, 0, -cam.d));
    const ry = Math.sin(t * .21) * (T.tourne ? .5 : .16) + i[0] * .22 + T.lac, rx = .05 + Math.sin(t * .17) * .04 - i[1] * .12 + F.ax.x + T.tan; w = Mat.suite(Mat.tr(cx, cy, 0), Mat.rx(rx), Mat.ry(ry), Mat.ech(ta)); mv = Mat.mul(vp, w); }
  const ecran = (x, y, z) => { const q = Mat.pt(mv, x, y, z); return [(q[0] / q[3] * .5 + .5) * M.W, (.5 - q[1] / q[3] * .5) * M.H]; };
  const com = u => { if (u.uTe) gl.uniform4f(u.uTe, T3[0].x, T3[1].x, T3[2].x, 0); if (u.uT) gl.uniform1f(u.uT, M.t); if (u.uV) gl.uniform1fv(u.uV, V); if (u.uVP) gl.uniformMatrix4fv(u.uVP, false, vp); if (u.uW) gl.uniformMatrix4fv(u.uW, false, w); if (u.uO) gl.uniform3f(u.uO, 0, 0, cam.d); if (u.uTa) gl.uniform1f(u.uTa, ta); };
  return { duree: 1.6, progs: [gF, gT, gP], T, env(u) { gl.uniform4f(u.uTe, T3[0].x, T3[1].x, T3[2].x, 0); }, envCle: () => A.cle + T3.map(r => r.x.toFixed(1)).join(),
    va: T.va, dis: T.dis, nomme: T.nomme, get etat() { return T.etat; }, get ecrit() { return T.ecrit; }, bouge: () => T.bouge, ou: (c, h, n) => ecran(...T.point(c, h, n)),
    appui(G) { T.appui(sous(T, ecran, G.X, G.Y)); }, glisse(dx, dy, dt, G) { if (T.prise < 0) return T.tourner(dx, dy, G.vx, G.vy); const e = 2 * hw / M.W / ta; T.tire(dx * e, -dy * e); }, lache: T.lache,
    avant(dt) { T.avant(dt, M.t); if (M.w) place(); },
    dessine() { const en = M.lisse(M.ent, 0, .5), lu = F.lu.x; place(); gl.bindBuffer(gl.ARRAY_BUFFER, bP); gl.bufferSubData(gl.ARRAY_BUFFER, 0, P);
      M.vise(M.scene, 1); gl.clearColor(0, 0, 0, 1); gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT); gl.depthMask(false); { const u = M.sers(gF); com(u); gl.uniform2f(u.uRa, M.w / M.h, 1); gl.uniform4f(u.uCo, cx / hh, (cy + F.mi.x * ta) / hh, en, lu); gl.bindVertexArray(M.tri); gl.drawArrays(gl.TRIANGLES, 0, 3); } gl.depthMask(true); gl.enable(gl.DEPTH_TEST); gl.depthFunc(gl.LEQUAL);
      const y = cy + (F.mi.x - F.ha.x) * ta, W = Mat.pt(w, pe[0], pe[1], pe[2]), px = 1.15 * 2 * hh / M.H;
      for (const mi of [1, 0]) { let g = M.sers(gT); com(g); gl.uniform1f(g.uN, N); gl.uniform1f(g.uPx, px); gl.uniform1f(g.uY, y); gl.uniform1f(g.uMi, mi); gl.uniform4f(g.uL, 2.6, lu * .5, .05 * lu, en * (.35 + .65 * Math.min(1, lu * 1.6))); gl.uniform3f(g.uPe, W[0], W[1], W[2]); gl.bindVertexArray(va); gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, (R + 1) * 2 * K + (K - 1) * 2, N - 1);
        g = M.sers(gP); com(g); gl.uniform3f(g.uPe, W[0], W[1], W[2]); gl.uniform1f(g.uRp, .052 * ta * (T.perle ?? 1) * (1 + V[1] * .25)); gl.uniform1f(g.uY, y); gl.uniform1f(g.uMi, mi); gl.uniform4f(g.uL, 0, 0, 0, en * (.25 + .75 * Math.min(1, lu * 1.6))); gl.bindVertexArray(vb); gl.drawArrays(gl.TRIANGLES, 0, nB); if (mi) gl.clear(gl.DEPTH_BUFFER_BIT); }
      gl.disable(gl.DEPTH_TEST); gl.bindVertexArray(null); },
    libere() { gl.deleteVertexArray(va); gl.deleteVertexArray(vb); [bP, bA, bB].forEach(b => gl.deleteBuffer(b)); } };
} };

/* ================= SANS WEBGL 2 : la même ligne, tracée à plat ================= */
window.OrynTrait2D = (cv, A, { couleurs, actif }) => {
  const c = cv.getContext('2d'), T = OrynTrace(A, 460, true), { P, F, T3, pe } = T, hex = s => [1, 3, 5].map(i => parseInt(s.slice(i, i + 2), 16)), HUM = [[255, 176, 74], [255, 90, 74], [138, 143, 153]]; let raf = 0, dern = 0, t = 0, vif = 0, W = 0, H = 0, ta = 1, cx = 0, cy = 0, ry = 0, rx = 0;
  const ecran = (x, y, z) => { const a = Math.cos(ry), b = Math.sin(ry), X = x * a + z * b, Z = z * a - x * b, d = Math.cos(rx), e = Math.sin(rx), Y = y * d - Z * e, k = 1 / (1 - (Z * d + y * e) * .16); return [cx + X * ta * k, cy - Y * ta * k, k]; };
  function image(n) { raf = 0; if (!actif()) { dern = 0; return; } const f = A.fixe?.(); if (n - dern < 30 && dern) return lance(); const dt = Math.min(.05, dern ? (n - dern) / 1e3 : .016); dern = n; if (!f) t += dt; T.avant(f ? .2 : dt, t); dessine(); X.apres?.(); if (f ? T.bouge && n < vif : true) lance(); else dern = 0; }
  const lance = () => { raf = raf || requestAnimationFrame(image); };
  function dessine() { const r = Math.min(2, devicePixelRatio || 1); W = innerWidth; H = innerHeight; if (cv.width !== Math.round(W * r) || cv.height !== Math.round(H * r)) { cv.width = Math.round(W * r); cv.height = Math.round(H * r); } c.setTransform(r, 0, 0, r, 0, 0); c.clearRect(0, 0, W, H); const p = A.place; ta = Math.min(p.l * W / 2, p.h * H / 2 / F.ha.x); cx = p.x * W; cy = p.y * H + F.mi.x * ta; ry = Math.sin(t * .21) * .14 + T.lac; rx = F.ax.x + T.tan;
    const C = couleurs().map(hex), te = u => { const q = u * (C.length - 1), i = Math.min(C.length - 2, q | 0); let o = C[i].map((v, k) => v + (C[i + 1][k] - v) * (q - i)); T3.forEach((s, j) => { o = o.map((v, k) => v + (HUM[j][k] - v) * Math.max(0, Math.min(1, s.x))); }); return o.map(v => Math.round(v + (255 - v) * .38)).join(); }; c.lineCap = c.lineJoin = 'round'; const lu = .35 + .65 * Math.min(1, F.lu.x * 1.5), pas = 5;
    for (let i = 0; i < T.N - 1; i += pas) { let w = 0; c.beginPath(); for (let k = 0; k <= pas && i + k < T.N; k++) { const j = (i + k + 1) * 4, q = ecran(P[j], P[j + 1], P[j + 2]); w += P[j + 3]; k ? c.lineTo(q[0], q[1]) : c.moveTo(q[0], q[1]); } w /= pas + 1; c.lineWidth = Math.max(.8, w * ta * 2); c.strokeStyle = `rgba(${te(i / T.N)},${(lu * Math.min(1, .16 + w * 90)).toFixed(3)})`; c.stroke(); }
    const q = ecran(...pe), R = .052 * ta * (T.perle ?? 1), g = c.createRadialGradient(q[0], q[1], 0, q[0], q[1], R * 3); g.addColorStop(0, `rgba(255,255,255,${lu})`); g.addColorStop(.32, `rgba(255,255,255,${lu * .9})`); g.addColorStop(.36, `rgba(${te(.5)},${lu * .3})`); g.addColorStop(1, `rgba(${te(.5)},0)`); c.fillStyle = g; c.beginPath(); c.arc(q[0], q[1], R * 3, 0, 7); c.fill(); }
  const X = { va: T.va, dis: T.dis, nomme: T.nomme, get etat() { return T.etat; }, get ecrit() { return T.ecrit; }, ou: (a, h, n) => ecran(...T.point(a, h, n)), T, reveille(ms = 300) { vif = Math.max(vif, performance.now() + ms); lance(); }, appui(G) { T.appui(sous(T, ecran, G.X, G.Y)); X.reveille(); }, glisse(dx, dy, dt, G) { if (T.prise < 0) T.tourner(dx, dy, G.vx, G.vy); else T.tire(dx / ta, -dy / ta); X.reveille(); }, lache() { T.lache(); X.reveille(900); } };
  T.bouge_ = X.reveille; lance(); return X;
};
}
