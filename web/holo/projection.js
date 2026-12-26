/* LA PROJECTION, le geste signature de l'assistant : quand il ouvre une fenêtre, sa ligne se déroule et en devient le contour.
   La perle quitte Le Trait en tirant un fil de chrome, touche la fenêtre à un coin et file d'un côté ; l'autre bout du fil la suit, puis part de l'autre.
   Le verre est tendu entre ces deux bouts, comme un film de savon : il s'allume à mesure qu'ils s'écartent. Ils se rejoignent, la boucle est fermée, le métal s'efface.
   Rien n'est peint « façon chrome » : la ligne et la perle reflètent le studio de trait.js, calculé une fois ici (matiere), avec les couleurs exactes de l'ambiance.
     const P = OrynProjection(hote, ctx);             ctx.app : couleurs et « animations réduites » ; ctx.scene (ou ctx.trait) : () => la scène du Trait, pour partir de sa vraie perle
     await P.ouvre(duTrait, versLaFenetre, { r })     tenue dès que le contenu peut apparaître ; la fenêtre reste cachée jusque-là, puis vient en 160 ms
     await P.ferme(deLaFenetre, versLeTrait, { r })   tenue quand tout est rangé ; la fenêtre se cache dès l'appel
     P.coupe()                                        arrête net, promesse tenue
   Les rectangles sont ceux de getBoundingClientRect(). r : le rayon des coins (26). La promesse est toujours tenue, et le canvas toujours retiré. */
window.OrynProjection = (hote, ctx = {}) => {
  const OUVRE = 600, BOUCLE = 410, VU = 340, FERME = 270 /* ms : tout l'effet, la boucle fermée, le contenu permis, le rangement */, PART = .58 /* du tour, faite par la perle ; l'autre bout fait le reste */;
  const borne = (x, a = 0, b = 1) => x < a ? a : x > b ? b : x, doux = x => (x = borne(x)) * x * (3 - 2 * x), entre = (a, b, x) => doux((x - a) / (b - a)), calme = () => { try { return ctx.app.ui.calme(); } catch (e) { const h = document.documentElement.classList; return matchMedia('(prefers-reduced-motion:reduce)').matches || h.contains('calm') || !h.contains('fx3d'); } };

  /* ================= LA MATIÈRE : le studio de trait.js, au crayon ================= */
  let MA = null;
  function matiere() {
    const A = {}, st = getComputedStyle(hote), lin = v => (v /= 255) <= .04045 ? v / 12.92 : ((v + .055) / 1.055) ** 2.4, hex = s => [1, 3, 5].map(i => lin(parseInt(s.slice(i, i + 2), 16)));
    try { ctx.app.ui.couleurs(A); } catch (e) {} if (!A.pal) { const v = [1, 2, 3, 4].map(i => st.getPropertyValue('--an' + i).trim()); A.pal = (v.every(x => /^#[\da-f]{6}$/i.test(x)) ? v : ['#2fe3cf', '#8b5cff', '#ff5fd2', '#ffc65a']).flatMap(hex); }
    const cle = A.pal.join() + st.getPropertyValue('--carte'); if (MA?.cle === cle) return MA;
    const F = A.fonds || ['#1a1030', '#0a0814', '#040406'].flatMap(hex), ir = A.mat?.[0] ?? 1, C = [0, 1, 2, 3].map(i => A.pal.slice(i * 3, i * 3 + 3)), mele = (a, b, k) => [a[0] + (b[0] - a[0]) * k, a[1] + (b[1] - a[1]) * k, a[2] + (b[2] - a[2]) * k], U = [1, 1, 1], BAS = F.slice(6).map(v => v * .4), HAUT = F.slice(3, 6).map(v => v * .9), CHAUD = mele(C[2], C[3], .35);
    const iris = t => { t = (t - Math.floor(t)) * 4; const i = Math.min(3, t | 0); return mele(C[i], C[(i + 1) % 4], t - i); }, L = [[-.50, .74, .45], [.92, .08, .40], [.80, -.10, .45], [-.90, -.25, -.2], [-.45, .72, .55]].map(v => v.map(x => x / Math.hypot(...v)));
    /* ce que le métal voit dans la direction (x, y, z) : la grande fenêtre, le contre-jour coloré, l'horizon de l'ambiance */
    const monde = (x, y, z) => { const c = mele(BAS, HAUT, entre(-.7, .9, y)), pose = (a, k) => { if (k > .002) { c[0] += a[0] * k; c[1] += a[1] * k; c[2] += a[2] * k; } }, face = i => L[i][0] * x + L[i][1] * y + L[i][2] * z;
      pose(U, entre(.62, .93, face(0)) ** 2 * 3); pose(mele(C[0], C[1], .5 + .5 * y), entre(.13, .015, Math.abs(face(1))) * entre(-.3, .5, -z) * 4.6); pose(CHAUD, entre(.66, .98, face(2)) * 2.1); pose(C[0], entre(.74, .99, face(3)) * 1.6); pose(iris(.1 + y * .4 + x * .15), Math.exp(-y * y * 16) * .5); return c; };
    const fres = (c, f) => f + (1 - f) * (1 - c) ** 5, ton = c => { const p = Math.max(c[0], c[1], c[2]), s = .76, haut = p > s, d = 1 - s, n = 1 - d * d / (p + d - s), g = 1 - 1 / (.13 * (p - n) + 1); for (let i = 0; i < 3; i++) { let v = c[i]; if (haut) { v *= n / p; v += (n - v) * g; } c[i] = Math.round(255 * borne(v <= .0031308 ? v * 12.92 : 1.055 * v ** (1 / 2.4) - .055)); } return c; };
    /* la couleur d'un tube dont (nx, ny) regarde vers le dehors, à la hauteur u de sa tranche (-1 à 1), au point s de la ligne ; retenue, car les fenêtres se ressemblent */
    const DEJA = new Map(), tube = (nx, ny, u, s) => { const id = Math.round(Math.atan2(ny, nx) * 30) + ',' + Math.round(u * 50) + ',' + Math.round(s * 24); let r = DEJA.get(id); if (r) return r;
      const nv = Math.sqrt(Math.max(0, 1 - u * u)), x = nx * u, y = -ny * u, te = iris(s * .8), k = (.35 + .65 * ir) * (.16 + .66 * (1 - nv) ** 1.5), c = monde(2 * nv * x, 2 * nv * y, 2 * nv * nv - 1), f = (.55 + .45 * fres(nv, .3)) * 1.25, tl = ny * L[4][0] + nx * L[4][1], an = Math.sqrt(Math.max(0, 1 - tl * tl)) ** 60 * .9 * nv; for (let i = 0; i < 3; i++) { const fi = 1 + (te[i] * 1.75 - 1) * k; c[i] = c[i] * f * fi + fi * an + te[i] * .05 * nv * nv; } if (DEJA.size > 4000) DEJA.clear(); DEJA.set(id, r = `rgb(${ton(c)})`); return r; };
    /* la perle : même calcul, un point à la fois ; gardée tant que l'ambiance ne change pas */
    const n = 32, pe = document.createElement('canvas'); pe.width = pe.height = n; { const g = pe.getContext('2d'), I = g.createImageData(n, n), D = I.data; for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) { const x = (i + .5) / n * 2 - 1, y = 1 - (j + .5) / n * 2, d = Math.hypot(x, y), a = borne((1 - d) * n / 2 + .5); if (!a) continue; const r = Math.min(1, d), nv = Math.sqrt(1 - r * r), c = monde(2 * nv * x, 2 * nv * y, 2 * nv * nv - 1), f = .3 + .7 * fres(nv, .2), b = mele(U, iris(.5 + .5 * y + .3 * x), .35 * (1 - nv) + .08), o = (j * n + i) * 4; for (let k = 0; k < 3; k++) c[k] = c[k] * f + b[k] * .825 * (.35 + .65 * nv); ton(c); D[o] = c[0]; D[o + 1] = c[1]; D[o + 2] = c[2]; D[o + 3] = a * 255; } g.putImageData(I, 0, 0); }
    const ve = st.getPropertyValue('--carte').match(/rgba?\([^)]*\)/g) || ['rgba(27,29,44,.66)', 'rgba(10,11,19,.76)'];
    return MA = { cle, tube, pe, verre: [ve[0], ve[ve.length - 1]], te: [0, 1, 2, 3].map(i => ton(mele(C[i], U, .35)).join()) };
  }

  /* ================= LE CHEMIN : de la perle au coin, puis le tour ================= */
  /* p : la perle (ou rien) ; R : le rayon. On prend le coin et le sens où le fil arrive presque sans tourner ; à égalité, le plus proche */
  function chemin(p, { x, y, w, h }, R) {
    const O = [[x + R, y + R, 180], [x + w - R, y + R, 270], [x + w - R, y + h - R, 0], [x + R, y + h - R, 90]].map(([a, b, d]) => Array.from({ length: 9 }, (_, i) => { const t = (d + 11.25 * i) * Math.PI / 180, c = Math.cos(t), s = Math.sin(t); return [a + c * R, b + s * R, c, s]; })), L = [];
    for (let k = 0; k < 4; k++) for (const sens of [1, -1]) { const s = [1, 2, 3].flatMap(i => O[(k + i) % 4]), T = sens > 0 ? [O[k][8], ...s, ...O[k]] : [O[k][0], ...[...O[k], ...s].reverse()], a = T[0], d = [-a[3] * sens, a[2] * sens]; let c = 0; if (p) { const u = a[0] - p.x, v = a[1] - p.y, l = Math.hypot(u, v) || 1; c = (1 - (u * d[0] + v * d[1]) / l) * 260 + l; } L.push({ T, sens, d, c }); }
    const G = L.sort((a, b) => a.c - b.c)[0], a = G.T[0], F = [], N = [], l = p ? Math.hypot(a[0] - p.x, a[1] - p.y) : 0;
    if (l > 10) { const k = borne(l * .5, 20, 170), q = [a[0] - G.d[0] * k, a[1] - G.d[1] * k]; for (let i = 0; i < 20; i++) { const t = i / 20, u = 1 - t, X = u * (q[0] - p.x) + t * (a[0] - q[0]), Y = u * (q[1] - p.y) + t * (a[1] - q[1]), m = Math.hypot(X, Y) || 1; F.push([u * u * p.x + 2 * u * t * q[0] + t * t * a[0], u * u * p.y + 2 * u * t * q[1] + t * t * a[1], Y / m * G.sens, -X / m * G.sens]); } }
    /* M : les points du dessin, [x, y, vers le dehors] ; N : les mêmes, resserrés sur les bords droits, avec leur distance le long du chemin. Le tour commence à 0, le fil est avant */
    const M = [...F, ...G.T], D = [0]; for (let i = 1; i < M.length; i++) D.push(D[i - 1] + Math.hypot(M[i][0] - M[i - 1][0], M[i][1] - M[i - 1][1])); const f = D[F.length];
    M.forEach((m, i) => { const e = i ? D[i] - D[i - 1] : 0, n = Math.ceil(e / 24); for (let k = 1; k < n; k++) N.push([...[0, 1, 2, 3].map(j => M[i - 1][j] + (m[j] - M[i - 1][j]) * k / n), D[i - 1] + e * k / n - f]); N.push([...m, D[i] - f]); });
    const bord = new Path2D(); G.T.forEach((m, i) => bord[i ? 'lineTo' : 'moveTo'](m[0], m[1])); bord.closePath(); return { M, D, N, nt: G.T.length, bord, fil: f, tour: D[D.length - 1] - f, sens: G.sens, a };
  }

  /* ================= UN EFFET ================= */
  let cours = null;
  const nombres = (...L) => L.every(Number.isFinite);
  function effet(ouvrir, trait, fen, o) {
    let tenir; const promesse = new Promise(ok => { tenir = ok; });
    cours?.passe(); const v = fen && { x: fen.left ?? fen.x, y: fen.top ?? fen.y, w: fen.width, h: fen.height };
    if (!v || !nombres(v.x, v.y, v.w, v.h) || v.w < 8 || v.h < 8 || !hote.isConnected || document.hidden) { tenir(); return promesse; }
    const sage = calme(), X = sage ? null : (ctx.scene || ctx.trait)?.(), T = X?.T, petit = innerWidth < 761, ep = petit ? 5 : 6.6, RP = petit ? 7.5 : 10; let p = null, rp = RP;
    /* la vraie perle, là où elle est à l'image, profondeur comprise ; sans elle, le milieu du rectangle donné. X.ou() met à l'écran ce que dit T.point : on lui fait dire, le temps d'un appel, le point voulu */
    const ici = () => { if (!T?.pe || !T.point || !X.ou) return null; const vrai = T.point, q = (...k) => { T.point = () => k; return X.ou(); }; try { const a = q(...T.pe), b = q(0, 0, 0), c = q(1, 0, 0); return nombres(...a, ...b, ...c) ? { x: a[0], y: a[1], r: borne(.052 * Math.hypot(c[0] - b[0], c[1] - b[1]), 3, 18) } : null; } finally { T.point = vrai; } };
    p = ici(); if (p) rp = p.r;
    if (!p && trait && !sage) { p = { x: (trait.left ?? trait.x) + (trait.width || 0) / 2, y: (trait.top ?? trait.y) + (trait.height || 0) / 2 }; if (!nombres(p.x, p.y)) p = null; }
    const m = matiere(), B = { x: v.x + .5, y: v.y + .5, w: v.w - 1, h: v.h - 1 }, Z = chemin(p, B, borne((o.r ?? 26) - .5, .5, Math.min(B.w, B.h) / 2));
    /* le canvas ne couvre que ce qui bouge, dans l'écran */
    const suivie = !ouvrir && T && p && Z.fil > 0 /* au rangement, Le Trait reprend sa place pendant l'effet : le fil le suit, il lui faut de l'espace */, etendue = (k, max) => { const L = Z.N.map(a => a[k]); if (suivie) L.push(p[k ? 'y' : 'x'] - 170, p[k ? 'y' : 'x'] + 170); const a = Math.floor(borne(Math.min(...L) - 30, 0, max)); return [a, Math.ceil(borne(Math.max(...L) + 30, 0, max)) - a]; }, [x0, W] = etendue(0, innerWidth), [y0, H] = etendue(1, innerHeight); if (W < 2 || H < 2) { tenir(); return promesse; }
    const e = Math.min(2, devicePixelRatio || 1, Math.sqrt(2.6e6 / (W * H))), toile = () => { const k = document.createElement('canvas'); k.width = Math.round(W * e); k.height = Math.round(H * e); return k; }, cv = toile(), c = cv.getContext('2d'), net = g => g.setTransform(e, 0, 0, e, -x0 * e, -y0 * e);
    cv.className = 'jv-pj'; cv.setAttribute('aria-hidden', 'true'); Object.assign(cv.style, { position: 'fixed', left: x0 + 'px', top: y0 + 'px', width: W + 'px', height: H + 'px', zIndex: o.z ?? 6, pointerEvents: 'none' }); hote.append(cv);
    const verre = c.createLinearGradient(0, B.y, 0, B.y + B.h); verre.addColorStop(0, m.verre[0]); verre.addColorStop(1, m.verre[1]);
    let raf = 0, dern = 0, t = 0, fini = false, acier = null, secours = 0;
    const range = () => { if (fini) return; fini = true; cancelAnimationFrame(raf); clearTimeout(secours); removeEventListener('resize', range); document.removeEventListener('visibilitychange', cache); if (cours === moi) { cours = null; if (T) { T.perle = 1; T.bouge_?.(300); } } cv.remove(); for (const k of [cv, acier]) if (k) k.width = k.height = 0; /* Safari garde longtemps la mémoire d'un canvas retiré */ tenir(); }, cache = () => document.hidden && range();
    const fond = (a, b, ms, fin) => { cv.animate([{ opacity: a }, { opacity: b }], { duration: ms, fill: 'forwards' }).onfinish = fin; };
    /* passe : une autre fenêtre s'ouvre, celle-ci s'efface en 90 ms ; coupe : tout de suite */
    const moi = { coupe: range, passe: () => { cancelAnimationFrame(raf); raf = 0; if (cours === moi) cours = null; tenir(); fond(1, 0, 90, range); } }; cours = moi; addEventListener('resize', range); document.addEventListener('visibilitychange', cache);
    secours = setTimeout(() => { tenir(); secours = setTimeout(range, 900); }, (ouvrir ? VU : FERME) + 160); /* une page qui se fige ne retient jamais le contenu */

    if (sage) { net(c); c.fillStyle = verre; c.fill(Z.bord); c.strokeStyle = `rgba(${m.te[0]},.3)`; c.lineWidth = 1; c.stroke(Z.bord); if (ouvrir) fond(0, 1, 120, () => { tenir(); fond(1, 0, 120, range); }); else fond(1, 0, 120, range); return promesse; }

    /* le métal, dessiné une fois en entier, tranche par tranche ; chaque image n'en découvre que la part entre les deux bouts */
    function forge() { acier = toile(); const g = acier.getContext('2d'); net(g); coule(g, Z.M, Z.M.length); }
    function coule(g, M, fin) { const n = Math.round(borne(ep * e * .75, 5, 8)), S = Z.D[Z.D.length - 1]; g.lineWidth = ep / n + .7;
      for (let i = 1; i < fin; i++) { const a = M[i - 1], b = M[i], l = Math.hypot(b[0] - a[0], b[1] - a[1]); if (l < .01) continue; const nx = a[2] + b[2], ny = a[3] + b[3], z = Math.hypot(nx, ny) || 1, tx = (b[0] - a[0]) / l * .4, ty = (b[1] - a[1]) / l * .4;
        for (let j = 0; j < n; j++) { const u = (j + .5) / n * 2 - 1, d = u * ep / 2, ton = f => m.tube(nx / z, ny / z, u, (Z.D[i - 1] + l * f) / S); if (l > 60) { const G = g.createLinearGradient(a[0], a[1], b[0], b[1]); for (const f of [0, .5, 1]) G.addColorStop(f, ton(f)); g.strokeStyle = G; } else g.strokeStyle = ton(.5); g.beginPath(); g.moveTo(a[0] + a[2] * d - tx, a[1] + a[3] * d - ty); g.lineTo(b[0] + b[2] * d + tx, b[1] + b[3] * d + ty); g.stroke(); } } }

    /* V : de combien la vraie perle a bougé depuis le début ; le fil se plie d'autant, tout au bout de son côté, pas du tout à la fenêtre */
    const V = [0, 0], plie = (k, s) => { if (s < 0 && suivie) { const f = doux(-s / Z.fil); k[0] += V[0] * f; k[1] += V[1] * f; } return k; };
    const N = Z.N, la = s => { let i = 1; while (i < N.length - 1 && N[i][4] < s) i++; const a = N[i - 1], b = N[i], f = borne((s - a[4]) / Math.max(1e-6, b[4] - a[4])); return plie([0, 1, 2, 3].map(j => a[j] + (b[j] - a[j]) * f), s); };
    /* les points visibles, du bout qui suit (q) à la perle (h), avec leur distance à la perle. q > 0 : il a passé le coin et file de l'autre côté */
    const suite = (q, h) => { const S = [], prend = (a, b, d) => { S.push([...la(a), d - a]); for (const k of N) if (k[4] > a && k[4] < b) S.push(plie([k[0], k[1], k[2], k[3], d - k[4]], k[4])); S.push([...la(b), d - b]); }; if (q > 0) { prend(Z.tour - q, Z.tour, h + Z.tour); prend(0, h, h); } else prend(q, h, h); return S; };
    const ruban = (S, l) => { c.beginPath(); S.forEach((k, i) => { const d = l(k[4]) / 2; c[i ? 'lineTo' : 'moveTo'](k[0] + k[2] * d, k[1] + k[3] * d); }); for (let i = S.length; i--;) { const k = S[i], d = l(k[4]) / 2; c.lineTo(k[0] - k[2] * d, k[1] - k[3] * d); } c.closePath(); };
    const lueur = (x, y, r, L, r0 = 0) => { const G = c.createRadialGradient(x, y, r0, x, y, r); for (const [k, a] of L) G.addColorStop(k, `rgba(255,255,255,${borne(a)})`); c.fillStyle = G; };
    const but = Z.tour * PART, bout = la(but), axe = [bout[0] - Z.a[0], bout[1] - Z.a[1]], la1 = Math.hypot(...axe) || 1, coins = [0, 1, 2, 3].map(i => [B.x + (i & 1) * B.w, B.y + (i >> 1) * B.h]), LARGE = 110; let hp = null;

    /* x : où en est le déroulé (0 : tout est sur Le Trait, 1 : la boucle est fermée) ; metal, film, perle : ce qui reste de chacun ; onde : l'éclat de la fermeture, de 0 à 1 ; dt : depuis l'image d'avant */
    function image(x, metal, film, perle, onde, dt) {
      if (suivie) { const z = ici(); if (z) { V[0] = z.x - p.x; V[1] = z.y - p.y; rp = z.r; } }
      const h = -Z.fil + (Z.fil + but) * doux(x ** .74), q = -Z.fil + (Z.fil + Z.tour - but) * doux(borne((x - .16) / .84) ** .9), P = la(h), vite = hp == null || !dt ? 0 : Math.abs(h - hp) / Math.max(4, dt) * 16.7; hp = h; /* en points par soixantième de seconde : la traînée ne dépend pas de la cadence de l'écran */
      /* le fil vient vers nous : fin et petit au départ, à sa taille au bord de la fenêtre */
      const pres = s => borne(1 + s / Math.max(90, Z.fil)), r = (rp + (RP - rp) * pres(h)) * perle;
      c.setTransform(1, 0, 0, 1, 0, 0); c.clearRect(0, 0, cv.width, cv.height); net(c);

      if (h > 0 && film > 0) { const A = q > 0 ? la(Z.tour - q) : Z.a, u = P[0] - A[0], w = P[1] - A[1], mx = (A[0] + P[0]) / 2, my = (A[1] + P[1]) / 2, lg = Math.hypot(u, w); let nx = -w * Z.sens + axe[0] / la1 * 70, ny = u * Z.sens + axe[1] / la1 * 70; const l = Math.hypot(nx, ny) || 1; nx /= l; ny /= l;
        /* n : vers le côté pas encore couvert ; d : où en est le film dans ce sens, poussé jusqu'au coin le plus loin à la fin */
        const plein = entre(.62, 1, x), a = film * (1 - .6 * plein); let d = mx * nx + my * ny; d += (Math.max(...coins.map(k => k[0] * nx + k[1] * ny)) + LARGE - d) * plein;
        c.globalAlpha = film; c.fillStyle = verre; c.fill(Z.bord); c.globalAlpha = 1; c.save(); c.clip(Z.bord);
        if (perle > 0) { c.globalCompositeOperation = 'source-atop'; lueur(P[0], P[1], 170, [[0, .2 * perle], [.35, .07 * perle], [1, 0]]); c.fillRect(P[0] - 170, P[1] - 170, 340, 340); }
        /* devant les deux bouts, pas encore de verre ; juste derrière, il prend la lumière et les couleurs de l'ambiance */
        c.transform(nx, ny, -ny, nx, 0, 0); const E = 4e3, y = my * nx - mx * ny - E, passe = (a, b, L) => { const G = c.createLinearGradient(a, 0, b, 0); for (const [k, v] of L) G.addColorStop(k, `rgba(${v})`); c.fillStyle = G; };
        if (plein < 1) { c.globalCompositeOperation = 'destination-out'; passe(d - LARGE, d, [[0, '0,0,0,0'], [1, '0,0,0,1']]); c.fillRect(d - LARGE, y, E, 2 * E); }
        c.globalCompositeOperation = 'lighter'; passe(d - LARGE * 1.9, d, [[0, m.te[0] + ',0'], [.36, m.te[0] + ',' + .05 * a], [.58, m.te[1] + ',' + .12 * a], [.78, m.te[2] + ',' + .10 * a], [1, m.te[3] + ',0']]); c.fillRect(d - LARGE * 1.9, y, LARGE * 1.9, 2 * E); net(c);
        /* le bord du film : un reflet, d'un bout du fil à l'autre */
        if (plein < 1 && lg > 1) { const b = .3 * (1 - plein) * borne(lg / 60), G = c.createLinearGradient(A[0], A[1], P[0], P[1]); [[0, 0, b], [.5, 1, b * .35], [1, 2, b]].forEach(([k, i, v]) => G.addColorStop(k, `rgba(${m.te[i]},${v})`)); c.strokeStyle = G; c.lineWidth = 1.2; c.beginPath(); c.moveTo(A[0], A[1]); c.lineTo(P[0], P[1]); c.stroke(); } c.restore(); }

      if (metal > 0) { const S = suite(q, h), long = S[0][4], ferme = entre(.9, 1, x), fin = ep * (.28 + .72 * metal); c.save(); c.globalAlpha = Math.min(1, metal * 1.3);
        /* la plume : pleine sous la perle, plus fine en s'éloignant, en pointe à l'autre bout tant que la boucle est ouverte */
        ruban(S, d => fin * (q > 0 ? 1 : .35 + .65 * pres(h - d)) * (.52 + .48 * Math.exp(-Math.min(d, long - d + (1 - ferme) * 900) / 210)) * (ferme + (1 - ferme) * borne((long - d) / 110) ** .5)); c.clip(); c.setTransform(1, 0, 0, 1, 0, 0); if (suivie && q < 0 && Math.hypot(...V) > 1) { /* plié, le fil n'est plus là où il a été coulé : on le refait, lui seul */ if (h > 0) { c.save(); c.beginPath(); c.rect((B.x - ep - x0) * e, (B.y - ep - y0) * e, (B.w + 2 * ep) * e, (B.h + 2 * ep) * e); c.clip(); c.drawImage(acier, 0, 0); c.restore(); } net(c); coule(c, Z.M.map((k, i) => plie([...k], Z.D[i] - Z.fil)), Z.M.length - (Z.nt - 1)); } else c.drawImage(acier, 0, 0); net(c); c.globalCompositeOperation = 'lighter';
        if (perle > 0) { const l = 26 + vite * .7; lueur(P[0], P[1], l, [[0, .7 * perle], [.4, .3 * perle], [1, 0]]); c.fillRect(P[0] - l, P[1] - l, 2 * l, 2 * l); }
        /* la boucle vient de se fermer : un éclat court file sur le métal, des deux côtés, et s'éteint */
        if (onde > 0 && onde < 1) { const l = 40 + onde * Math.max(B.w, B.h) * 1.1; lueur(P[0], P[1], l, [[0, 0], [.6, .45 * (1 - onde)], [1, 0]], Math.max(0, l - 120)); c.fillRect(P[0] - l, P[1] - l, 2 * l, 2 * l); } c.restore(); }

      /* la perle, et sa traînée : trois rubans l'un dans l'autre, pour un bord doux sans flou */
      if (r > .3) { const tr = Math.min(90, vite * 1.1); if (tr > r) { const S = suite(Math.max(q, h - tr), h); c.save(); c.globalCompositeOperation = 'lighter'; lueur(P[0], P[1], tr, [[0, .26], [1, 0]]); for (const k of [1.5, 1, .55]) { ruban(S, d => r * k * borne(1 - d / tr) ** .8); c.fill(); } c.restore(); }
        lueur(P[0], P[1], r * 2.2, [[0, .2 * perle], [1, 0]], r * .7); c.beginPath(); c.arc(P[0], P[1], r * 2.2, 0, 7); c.fill(); c.drawImage(m.pe, P[0] - r, P[1] - r, 2 * r, 2 * r); }
      /* celle du Trait est partie, puis revient. Au rangement, elle grossit sous la nôtre, qui rapetisse ensuite : Le Trait ne se redessine pas à chaque image et les deux canvas peuvent s'afficher avec une image d'écart ; ainsi, ni trou ni perle double */
      if (T && cours === moi) T.perle = !ouvrir && x <= 0 ? entre(FERME - 46, FERME - 20, t) : 1 - perle;
    }
    /* le temps avance d'au plus deux images à la fois : si la page peine au départ, on ne manque pas le moment où la perle s'en va */
    const projette = n => { raf = 0; if (fini) return; if (!cv.isConnected) return range(); const dt = dern ? Math.min(34, n - dern) : 0; t += dt; dern = n; if (ouvrir && t >= VU) tenir(); if (t >= (ouvrir ? OUVRE : FERME)) return range();
      try { if (!acier) forge();
        if (ouvrir) image(borne(t / BOUCLE), 1 - entre(BOUCLE - 10, OUVRE, t), 1 - entre(VU, VU + 130, t), 1 - entre(BOUCLE - 20, BOUCLE + 110, t), (t - BOUCLE + 10) / 150, dt);
        else image(1 - borne((t - 10) / (FERME - 56)), entre(-60, 40, t), 1 - entre(FERME * .55, FERME * .9, t), entre(-40, 40, t) * (1 - entre(FERME - 28, FERME, t)), 0, dt);
      } catch (x) { console.warn('Projection', x); return range(); } raf = requestAnimationFrame(projette); };
    T?.bouge_?.((ouvrir ? OUVRE : FERME) + 200); raf = requestAnimationFrame(projette); return promesse; /* dans cet ordre : Le Trait avance d'abord, puis on lit où est sa perle ; sinon la nôtre a une image de retard */
  }
  setTimeout(() => { if (hote.isConnected && !cours) matiere(); }, 1500); /* prête d'avance : la première fenêtre n'attend pas ce calcul */
  return { ouvre: (de, vers, o = {}) => effet(true, de, vers, o), ferme: (de, vers, o = {}) => effet(false, vers, de, o), coupe: () => cours?.coupe() };
};
