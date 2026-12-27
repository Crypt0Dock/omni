/* LES FENÊTRES de l'assistant : tout ce qu'il montre (une réponse, une carte, un site, des images) est une fenêtre, et l'on passe de l'une à l'autre d'un glissement.
   La fenêtre courante est au centre, les voisines dépassent sur les côtés, en retrait. Rien ne quitte Oryn, rien ne touche à l'historique du navigateur.

   Un genre de contenu s'inscrit lui-même : OrynGenres.<k> = { icone, garde, plein, monte(el, v, ctx) → { montre, cache, retire } }, et au besoin :
     sujet(v) : ce dont elle parle (même genre et même sujet = la même fenêtre, mise à jour) ; mots : une expression régulière, pour la retrouver à la voix ;
     signe(v) : une icône plus précise que celle du genre (un trajet, un lieu) ;
     nu : la fenêtre n'a ni verre ni bord, son contenu flotte devant la page (un objet en 3D) ; la projection trace alors son sol, pas un cadre.
   Un contenu sans genre inscrit est une réponse ordinaire : elles partagent la fenêtre « Réponse » (ctx.reponse), remplacée à chaque fois.

   ctx, donné par la page : esc, ic, app, K, dit(phrase), reponse (le genre des réponses ordinaires), depuis() (où est Le Trait, à l'écran), scene() (sa scène, pour la projection), change({ fermee }) (la page se remesure).
   Les contenus en cadre (carte, site) gardent le doigt pour eux : le glissement part donc de la barre de titre, des bords et du rail du bas.
   Un cadre déplacé dans la page se recharge : les fenêtres ne changent jamais de place dans le document, seul leur « transform » bouge. */
window.OrynFenetres = (hote, ctx) => {
  'use strict';
  const { esc, ic, app, K } = ctx, PAGE = hote.parentNode, MAX = 6, LOURDS = 4, GENRES = () => window.OrynGenres || {};
  const calme = () => app.ui.calme(), borne = (v, a, b) => Math.max(a, Math.min(b, v)), mots = t => app.nz(String(t ?? '')).replace(/[^a-z0-9]+/g, ' ').trim(), dort = ms => new Promise(r => setTimeout(r, ms));
  const trace = d => `<svg class="i" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="${d}"/></svg>`;
  const SV = { grand: trace('M14.5 5H19v4.500M19 5l-5.500 5.500M9.500 19H5v-4.500M5 19l5.500-5.500'), petit: trace('M19 10h-5V5M14 10l5.500-5.500M5 14h5v5M10 14l-5.500 5.500'), tout: trace('M5 5h5.500v5.500H5zM13.500 5H19v5.500h-5.500zM5 13.500h5.500V19H5zM13.500 13.500H19V19h-5.500z'), cote: trace('M4.500 5.500h6.500v13H4.500zM13 5.500h6.500v13H13z') };
  hote.setAttribute('role', 'region'); hote.setAttribute('aria-label', 'Fenêtres de l’assistant');
  hote.innerHTML = '<div class="fn-s"></div><div class="fn-r" role="group" aria-label="Fenêtres ouvertes" hidden></div><p class="sr-only fn-dit" role="status" aria-live="polite"></p>';
  const scene = hote.querySelector('.fn-s'), rail = hote.querySelector('.fn-r'), oral = hote.querySelector('.fn-dit');

  /* L : les fenêtres, dans l'ordre où elles sont arrivées ; cur : la courante ; pos : où en est le carrousel (une fenêtre = 1) ; cible : où il va.
     f fait fondre les écarts « d » : quand une fenêtre s'en va, les autres glissent à leur nouvelle place au lieu d'y sauter */
  const L = []; let cur = 0, pos = 0, cible = 0, vit = 0, f = 0, ecart = 0, raf = 0, der = 0, S = 0, H = 0, cote = 0, no = 0, tic = 0, prise = false, grande = false, tout = false, recul = false, mortes = 0, PJ;
  const libre = () => L.some(w => w.g || w.tenue), la = () => L[cur], ou = id => L.findIndex(w => w.id === id);
  /* CO : les fenêtres posées côte à côte, dans l'ordre, sur un grand écran ({ ids, r : la part de la première colonne }) ; null : le carrousel. duo() : c'est ce que l'on voit en ce moment */
  let CO = null; const LARGE = matchMedia('(min-width:1080px)'), DUO = 4, duo = () => !!CO && !grande && !tout && LARGE.matches, vues = () => CO ? CO.ids.map(id => L[ou(id)]).filter(Boolean) : [];

  /* ================= LE CONTENU ================= */
  const cle = v => { const g = GENRES()[v.k]; return g ? v.k + '|' + mots(g.sujet ? g.sujet(v) : v.sujet ?? v.url ?? v.href ?? v.titre) : 'reponse'; }, tenue = v => 'tenue|' + mots(v.titre); /* une réponse que l'on garde à l'écran a sa propre fenêtre, sous son titre */
  const signe = (g, v) => g?.signe?.(v) || (g || ctx.reponse).icone || 'list';
  const boite = w => ({ esc, ic, app, K, dit: ctx.dit, titre: t => { w.titre = String(t || w.titre); w.nu.querySelector('h2').textContent = w.titre; garnit(); }, ferme: () => { ferme(w.id); }, agrandit: o => { if (va(w.id)) agrandit(o); } });
  function monte(w) { if (w.vie) return; const el = document.createElement('div'); el.className = 'fn-c v-' + String(w.v.k).replace(/[^\w-]/g, ''); w.pan.querySelector('.fn-c')?.remove(); w.pan.append(el); w.el = el;
    try { w.vie = (w.g || ctx.reponse).monte(el, w.v, boite(w)) || {}; } catch (e) { console.warn('Fenêtre', w.v.k, e); w.vie = {}; el.className = 'fn-c'; el.innerHTML = '<p class="jv-tx">Cette fenêtre n’a pas pu s’ouvrir.</p>'; }
    w.vue = false; }
  const appelle = (w, quoi) => { try { w.vie?.[quoi]?.(); } catch (e) { console.warn('Fenêtre', w.v.k, quoi, e); } };
  function demonte(w) { if (!w.vie) return; appelle(w, 'retire'); w.vie = null; w.vue = false; w.el.remove(); w.el = null; }
  /* un cadre vivant (carte, site) pèse des dizaines de mégaoctets : au-delà de quatre, les plus anciens sont rendus, et refaits au retour */
  function allege(max = LOURDS) { const V = L.filter(w => w.el?.querySelector('iframe')).sort((a, b) => b.t - a.t); for (const w of V.slice(max)) if (!S || w !== la() && !(duo() && CO.ids.includes(w.id))) demonte(w); }
  /* chacune sait si on la regarde : une vidéo ou une horloge s'arrêtent quand elles passent derrière */
  function regarde() { const D = duo(); L.forEach((w, i) => { const v = i === cur || D && CO.ids.includes(w.id), o = v && S > 0 && !recul; if (o) { if (i === cur) w.t = ++tic; monte(w); } if (w.vie && w.vue !== o) { w.vue = o; appelle(w, o ? 'montre' : 'cache'); } w.nu.classList.toggle('la', i === cur); w.nu.inert = !v || tout; }); allege(); }

  /* ================= LE CARROUSEL ================= */
  const TOUR = 15 * Math.PI / 180, PROF = 1100, RETRAIT = 100;
  const large = w => Math.min(w.g ? 1e4 : 560, S - 2 * cote);
  /* de combien une fenêtre s'écarte pour devenir la voisine : son bord proche reste visible au bord de la scène */
  const pas = w => { const l = large(w) / 2, plat = calme(); return S / 2 - Math.max(8, cote - 7) + (plat ? l : l * Math.cos(TOUR) * PROF / (PROF + RETRAIT + l * Math.sin(TOUR))); };
  function taille() { S = scene.clientWidth; H = scene.clientHeight; const c = libre() ? S < 560 ? 20 : S < 760 ? 32 : 44 : 0; if (c !== cote) { cote = c; hote.style.setProperty('--cote', c + 'px'); H = scene.clientHeight; } }
  function pose() {
    if (duo()) return tuiles(); if (tout) return; const plat = calme(); L.forEach(range1);
    L.forEach((w, i) => { const o = i - pos + (w.d || 0) * f, m = Math.min(1, Math.abs(o)), vu = Math.abs(o) < 1.6, s = w.nu.style; if (w.vu !== vu) { w.vu = vu; s.visibility = vu ? '' : 'hidden'; } if (!vu) return;
      /* au repos, aucune transformation : le texte et les cadres restent nets */
      s.transform = m < 1e-3 ? 'none' : `translateX(${(o * w.pas).toFixed(1)}px)` + (plat ? '' : ` perspective(${PROF}px) translateZ(${(-RETRAIT * m).toFixed(1)}px) rotateY(${(-borne(o, -1, 1) * 15).toFixed(2)}deg)`);
      s.opacity = (1 - .4 * m).toFixed(3); s.zIndex = Math.abs(o) < .5 ? 3 : 2; });
    const c = rail.querySelector('.fn-ci'); if (c) c.style.transform = `translateX(${(borne(pos + ecart * f, 0, L.length - 1) * 48).toFixed(1)}px)`;
  }
  const mesurePas = () => L.forEach(w => { w.pas = pas(w); });
  function bouge() { if (raf) return; if (calme() && !prise || duo()) return arrive(); der = 0; hote.classList.add('bouge'); raf = requestAnimationFrame(image); }
  function image(t) { raf = 0; let dt = der ? Math.min(.05, (t - der) / 1e3) : 1 / 60; der = t;
    if (!prise) while (dt > 0) { const h = Math.min(dt, 1 / 120); vit += ((cible - pos) * 190 - vit * 26) * h; pos += vit * h; f *= Math.exp(-h * 11); dt -= h; }
    if (!prise && (calme() || Math.abs(cible - pos) < .001 && Math.abs(vit) < .02 && f < .004)) return arrive();
    pose(); raf = requestAnimationFrame(image); }
  function arrive() { cancelAnimationFrame(raf); raf = 0; pos = cible; vit = f = 0; pose(); hote.classList.remove('bouge'); if (!prise) invite(); }
  /* la première fois qu'il y en a deux : un léger va-et-vient montre que cela se glisse */
  function invite() { if (L.length < 2 || duo() || recul || tout || calme() || K.lit?.('fenVu')) return; K.ecrit?.('fenVu', 1); setTimeout(() => { if (L.length > 1 && !raf && !prise && !tout) { vit = cur ? -2.6 : 2.6; bouge(); } }, 500); }
  function vers(i, v) { cible = cur = borne(i, 0, L.length - 1); if (v != null) vit = v; regarde(); marque(); bouge(); }

  /* ================= CÔTE À CÔTE, SUR UN GRAND ÉCRAN =================
     Deux à quatre fenêtres se partagent la place, bord à bord, sans jamais se recouvrir. On en déplace une par sa barre de titre : elle prend la place de celle qu'elle survole. Entre deux colonnes, une poignée règle le partage.
     Une fenêtre garde sa place dans le document (un cadre déplacé se recharge) : seules sa taille et sa position changent */
  const JEU = 14, partage = v => borne(Math.abs(v - .5) < .02 ? .5 : v, Math.max(.28, 300 / S), Math.min(.72, 1 - 300 / S));
  function cases(n) { const r = partage(CO.r), a = Math.round(S * r - JEU / 2), b = a + JEU, d = Math.round((H - JEU) / 2), e = d + JEU; return n < 2 ? [[0, 0, S, H]] : n === 2 ? [[0, 0, a, H], [b, 0, S - b, H]] : n === 3 ? [[0, 0, a, H], [b, 0, S - b, d], [b, e, S - b, H - e]] : [[0, 0, a, d], [b, 0, S - b, d], [0, e, a, H - e], [b, e, S - b, H - e]]; }
  function tuiles(vif) {
    const c0 = la(); if (c0 && !CO.ids.includes(c0.id)) prend(c0.id); const V = vues(), C = cases(V.length); L.forEach(w => { if (!V.includes(w)) { range1(w); w.nu.style.visibility = 'hidden'; w.vu = false; } });
    V.forEach((w, i) => { const c = C[i], n = w.nu, k = c.join(); if (w.tu === k || g?.tu === w && g.sens) return; const de = !vif && !calme() && w.vu && S ? n.getBoundingClientRect() : null; w.tu = k; w.case = c; w.vu = true; w.an?.cancel(); w.an = null;
      Object.assign(n.style, { justifySelf: 'start', alignSelf: 'start', width: c[2] + 'px', height: c[3] + 'px', maxHeight: 'none', visibility: '', opacity: 1, zIndex: 2, transform: `translate(${c[0]}px,${c[1]}px)` }); if (de) glisse(w, de, c); });
    let p = scene.querySelector('.fn-po'); if (V.length < 2) return p?.remove(); if (!p) { p = document.createElement('div'); p.className = 'fn-po'; p.tabIndex = 0; p.setAttribute('role', 'separator'); p.setAttribute('aria-orientation', 'vertical'); p.setAttribute('aria-label', 'Partage entre les fenêtres'); p.setAttribute('aria-valuemin', 28); p.setAttribute('aria-valuemax', 72); scene.append(p); }
    p.style.transform = `translateX(${C[0][2] + JEU / 2}px)`; p.setAttribute('aria-valuenow', Math.round(partage(CO.r) * 100)); }
  /* elle va de là où l'œil la voit à sa place. Une grande différence de taille se fond, au lieu d'étirer le texte */
  function glisse(w, de, c) { const s = scene.getBoundingClientRect(), k = borne(de.width / c[2], .9, 1.1), x = de.left - s.left + (de.width - c[2] * k) / 2, y = de.top - s.top + (Math.abs(de.height - c[3]) < 40 ? 0 : (de.height - c[3] * k) / 2), gros = Math.abs(de.width / c[2] - 1) > .1 || Math.abs(de.height / c[3] - 1) > .1;
    w.an = w.nu.animate([{ transformOrigin: '0 0', transform: `translate(${x.toFixed(1)}px,${y.toFixed(1)}px) scale(${k.toFixed(4)})`, opacity: gros ? .3 : 1 }, { transformOrigin: '0 0', transform: `translate(${c[0]}px,${c[1]}px)`, opacity: 1 }], { duration: 440, easing: 'cubic-bezier(.2,.9,.25,1)' }); w.an.onfinish = () => { w.an = null; }; }
  /* retour au carrousel : elle reprend sa taille */
  function range1(w) { if (!w.tu) return; w.tu = w.case = null; w.an?.cancel(); w.an = null; for (const k of ['justifySelf', 'alignSelf', 'width', 'height', 'maxHeight', 'zIndex']) w.nu.style[k] = ''; w.vu = null; scene.querySelector('.fn-po')?.remove(); }
  /* ids : lesquelles, dans l'ordre ; sans rien, toutes (quatre au plus, les dernières regardées). auto : on ne l'a pas demandé, la prochaine fenêtre y met fin. false : l'écran est trop étroit, ou il n'y en a qu'une */
  function aCote(ids, { auto } = {}) { if (!LARGE.matches || recul || L.length < 2) return false; if (auto && CO && !CO.auto) return true; const RE = [...L].sort((a, b) => b.t - a.t); let W = [...new Set((ids || []).map(id => L[ou(id)]).filter(Boolean))]; if (W.length === 1) W.unshift(W[0] === la() ? RE.find(w => w !== W[0]) : la()); if (W.length < 2) W = RE.slice(0, DUO).sort((a, b) => L.indexOf(a) - L.indexOf(b)); W = W.slice(0, DUO);
    if (tout) ensemble(false); if (grande) agrandit(false); if (!auto) for (const w of W) garde(w.id); /* posée là exprès : la prochaine réponse ne l'efface pas */ CO = { ids: W.map(w => w.id), r: CO?.r || .5, auto: !!auto }; if (!CO.ids.includes(la().id)) cur = ou(CO.ids[0]); arret(); garnit(); maj(); regarde(); return true; }
  const arret = () => { cancelAnimationFrame(raf); raf = 0; pos = cible = cur; vit = f = 0; hote.classList.remove('bouge'); };
  function empile() { if (!CO) return false; CO = null; arret(); garnit(); maj(); regarde(); const w = la(); if (w && !calme()) w.pan.animate([{ opacity: .3, transform: 'scale(.97)' }, { opacity: 1, transform: 'none' }], { duration: 320, easing: 'cubic-bezier(.2,.85,.25,1)' }); return true; }
  /* « la carte à gauche » : la première, ou la dernière de la rangée du haut */
  function place(id, cle) { if (!CO && !aCote([id]) || !duo() || ou(id) < 0) return false; let I = CO.ids; if (!I.includes(id)) { I = [...I]; I[I.indexOf(la().id)] = id; } const i = I.indexOf(id), j = { gauche: 0, droite: 1, haut: Math.min(i, 1), bas: I.length > 3 ? i % 2 + 2 : I.length - 1 }[cle] ?? 0; I = [...I]; [I[i], I[j]] = [I[j], I[i]]; CO.ids = I; vers(ou(id)); return true; }
  function echange() { if (!duo()) return false; const I = CO.ids; CO.ids = I.length === 3 ? [I[1], I[0], I[2]] : I.map((x, i) => I[i ^ 1] ?? x); tuiles(); return true; }
  const dit = () => { const w = la(); oral.textContent = w ? w.titre + (L.length > 1 ? `, fenêtre ${cur + 1} sur ${L.length}` : '') : 'Fenêtres fermées'; };

  /* le rail : une icône par fenêtre, le repère suit le doigt. Il sert aussi de poignée */
  function garnit() { const n = L.length; rail.hidden = n < 2; rail.innerHTML = n < 2 ? '' : `<div class="fn-ra"><i class="fn-ci"></i>${L.map(w => `<button type="button" data-fn="va" data-id="${w.id}" aria-label="${esc(w.titre)}" title="${esc(w.titre)}">${ic(w.icone)}</button>`).join('')}${LARGE.matches ? `<button type="button" data-fn="cote" aria-label="Côte à côte" title="Côte à côte" aria-pressed="${!!CO}">${SV.cote}</button>` : ''}<button type="button" data-fn="tout" aria-label="Voir toutes les fenêtres" title="Tout voir">${SV.tout}</button></div>`; marque();
    if (!tout) return; if (n) grille(); else ensemble(false); }
  function marque() { rail.querySelectorAll('[data-fn=va]').forEach((b, i) => { if (i === cur && !tout) b.setAttribute('aria-current', 'true'); else b.removeAttribute('aria-current'); b.classList.toggle('vue', duo() && CO.ids.includes(b.dataset.id)); }); rail.querySelector('[data-fn=tout]')?.setAttribute('aria-pressed', tout); L.forEach((w, i) => w.nu.setAttribute('aria-label', w.titre + (L.length > 1 ? `, ${i + 1} sur ${L.length}` : ''))); }
  /* la place qu'elles prennent dans la page */
  function maj(fermee) { const n = L.length, reste = n || mortes; if (CO) { CO.ids = CO.ids.filter(id => ou(id) >= 0); if (CO.ids.length < 2) { CO = null; setTimeout(regarde); } } if (!n) { grande = tout = false; hote.classList.remove('tout'); } hote.hidden = !reste; hote.classList.toggle('seule', n < 2);
    if (n || !mortes) for (const [c, o] of [['charge', reste || recul], ['grand', libre() && !recul], ['agrandi', grande]]) PAGE.classList.toggle(c, !!o); if (!grande) PAGE.classList.remove('tait'); hote.classList.toggle('cote', duo()); PAGE.classList.toggle('duo', !!CO && libre() && !recul && LARGE.matches);
    taille(); mesurePas(); pose(); ctx.change?.({ fermee }); }

  /* ================= OUVRIR, FERMER ================= */
  /* le contour vient du Trait quand la projection est là ; sinon une entrée sobre */
  const projection = () => PJ === undefined ? PJ = window.OrynProjection ? window.OrynProjection(PAGE, { app, trait: ctx.scene }) : null : PJ; setTimeout(() => { if (!calme()) projection(); }, 800); /* prête avant la première fenêtre */
  const cadre = (w, trait) => { const r = scene.getBoundingClientRect(), n = w.nu; if (w.case) return new DOMRect(r.left + w.case[0], r.top + w.case[1], w.case[2], w.case[3]); if (trait && w.g?.nu) { const l = n.offsetWidth * .5; return new DOMRect(r.left + (r.width - l) / 2, r.top + n.offsetTop + n.offsetHeight * .66, l, 8); } return new DOMRect(r.left + (r.width - n.offsetWidth) / 2, r.top + n.offsetTop, n.offsetWidth, n.offsetHeight); };
  async function entre(w, de) { if (calme() || !S) return; const J = de && projection(), p = w.pan;
    if (J) { p.classList.add('attend'); await Promise.race([new Promise(requestAnimationFrame), dort(60)]); /* la page a fini de lui faire sa place */ try { await Promise.race([J.ouvre(de, cadre(w, 1)), dort(1200)]); } catch (e) { console.warn('Projection', e); } p.classList.remove('attend'); }
    p.animate(J ? [{ opacity: 0 }, { opacity: 1 }] : [{ opacity: 0, transform: 'translateY(18px) scale(.97)' }, { opacity: 1, transform: 'none' }], { duration: J ? 260 : 420, easing: 'cubic-bezier(.2,.85,.25,1)' }); }
  function cree(w) { const n = w.nu = document.createElement('section'); n.className = 'fn-w' + (w.g?.plein ? ' plein' : '') + (w.g?.nu ? ' nu' : ''); n.setAttribute('role', 'group'); n.setAttribute('aria-roledescription', 'fenêtre');
    n.innerHTML = `<div class="fn-i"><header class="fn-t jv-h">${w.g ? `<i class="fn-ic" aria-hidden="true">${ic(w.icone)}</i>` : ''}<h2>${esc(w.titre)}</h2>${w.g?.plein ? `<button type="button" class="jv-x" data-fn="grand" aria-label="Agrandir">${SV.grand}</button>` : ''}<button type="button" class="jv-x" data-fn="ferme" aria-label="Fermer">${ic('x')}</button></header></div><i class="fn-b g"></i><i class="fn-b d"></i>`; w.pan = n.firstChild; scene.append(n); }
  function ouvre(v, { reste, tient } = {}) {
    if (!v) return null; const g = GENRES()[v.k] || null, c = tient && !g ? tenue(v) : cle(v); let w = L.find(x => x.cle === c || !g && x.cle === tenue(v)); if (tout) ensemble(false);
    /* attend : elle s'ouvre avant d'avoir son contenu ; ce qui arrive ensuite, du même genre, la remplit */
    if (v.attend && w && !w.prov) { vers(L.indexOf(w)); return null; } w ||= L.find(x => x.prov && x.k === v.k); if (w?.prov) { w.cle = c; if (v.attend) w.id = 'f' + ++no; else w.prov = false; }
    if (w) { const y = w.el?.scrollTop, meme = w.v === v; w.v = v; w.titre = v.titre || w.titre; w.icone = signe(w.g, v); if (w.g) w.nu.querySelector('.fn-ic').innerHTML = ic(w.icone); w.nu.querySelector('h2').textContent = v.titre || '';
      if (!meme || !w.vie) { demonte(w); monte(w); if (reste) w.el.scrollTop = y || 0; else if (!calme() && w === la()) w.el.animate([{ opacity: 0 }, { opacity: 1 }], 260); }
    } else { const de = ctx.depuis?.();
      /* une réponse de passage ne s'empile pas ; au-delà de six, la plus ancienne s'en va */
      for (const x of L.filter(x => x.g && !x.g.garde)) ferme(x.id, { net: 1 }); while (L.length >= MAX) ferme([...L].sort((a, b) => a.t - b.t)[0].id, { net: 1 });
      if (!g && grande) agrandit(false); if (CO?.auto) CO = null;
      w = { id: g || tient ? 'f' + ++no : 'reponse', cle: c, v, g, tenue: !g && !!tient, prov: !!v.attend, k: v.k, titre: v.titre || 'Réponse', icone: signe(g, v), t: ++tic, d: 0 }; cree(w); taillePlein(); L.push(w); monte(w); if (CO && !reste) prend(w.id); if (L.length === 1) pos = cible = cur = 0;
      if (!reste) { /* elle est tout de suite à sa place, là où le contour se dessine ; ce sont les autres qui s'écartent */
        const O = L.map((x, k) => k - pos + x.d * f), a = pos; cur = cible = pos = L.length - 1; vit = 0; f = L.length > 1 ? 1 : 0; ecart = a - pos; L.forEach((x, k) => { x.d = x === w ? de && projection() ? 0 : .9 : O[k] - (k - pos); }); }
      garnit(); maj(); regarde(); if (L.length > 1) bouge(); entre(w, de); return w.id; }
    garnit(); if (CO && !reste) prend(w.id); if (!reste) vers(L.indexOf(w)); maj(); return w.id;
  }
  /* côte à côte, une nouvelle venue prend une place libre, sinon celle que l'on n'a pas regardée depuis le plus longtemps */
  function prend(id) { const I = CO.ids; if (I.includes(id)) return; if (I.length < DUO) return void I.push(id); const v = vues().sort((a, b) => a.t - b.t)[0]; I[I.indexOf(v.id)] = id; }
  /* net : sans effet, quand la réponse suivante arrive */
  function ferme(id, { net } = {}) {
    const i = id == null ? cur : ou(id), w = L[i]; if (!w) return false; const avant = L.map((x, k) => k - pos + x.d * f), de = !net && !calme() && ctx.depuis?.(), foyer = w.nu.contains(document.activeElement), r = de && projection() && S ? cadre(w, 1) : null;
    L.splice(i, 1); avant.splice(i, 1); if (i < cur) cur--; cur = borne(cur, 0, Math.max(0, L.length - 1)); if (duo() && vues().length) cur = L.indexOf(vues().sort((a, b) => b.t - a.t)[0]); pos = cible = cur; vit = ecart = 0; L.forEach((x, k) => { x.d = avant[k] - (k - pos); }); f = L.length ? 1 : 0;
    const fin = () => { demonte(w); w.nu.remove(); };
    if (net || calme() || !S) fin(); else { mortes++; w.nu.inert = true; w.nu.classList.remove('la'); w.nu.style.zIndex = 4; if (r) projection().ferme(r, de).catch(() => {}); w.pan.animate([{ opacity: r ? 0 : 1 }, { opacity: 0, transform: `translateY(${w.y ? Math.max(60, w.y + 60) : 10}px) scale(.95)` }], { duration: 190, easing: 'ease-in', fill: 'forwards' }).finished.catch(() => {}).then(() => { mortes--; fin(); if (!L.length) maj(); }); }
    regarde(); garnit(); maj(w.v); if (L.length) bouge(); if (foyer && !net) (la()?.nu.querySelector('[data-fn=ferme]') || PAGE.querySelector('.jv-p'))?.focus({ preventScroll: true }); return true;
  }
  const fermeTout = o => { while (L.length) ferme(L[L.length - 1].id, o); };
  /* une autre demande commence : ce qui n'est que de passage s'efface, le reste demeure */
  const efface = () => { for (const w of L.filter(x => x.prov || !x.g?.garde && !x.tenue)) ferme(w.id, { net: 1 }); maj(); };
  /* « garde-la à l'écran » : la réponse de passage devient une fenêtre comme les autres */
  function garde(id) { const w = L[id == null ? cur : ou(id)]; if (!w || w.g || w.tenue) return false; w.tenue = true; w.cle = tenue(w.v); w.id = 'f' + ++no; garnit(); maj(); return true; }
  /* ce que la voix demande au contenu : descendre, zoomer, ouvrir le deuxième lien. Chaque genre répond { ok, dit }, ou rien s'il ne sait pas (vie.geste) */
  const geste = (q, x, id) => { const w = L[id == null ? cur : ou(id)]; if (!w) return null; monte(w); return w.vie?.geste?.(q, x) ?? null; };
  /* suivante, précédente, ou celle-là ; null s'il n'y a rien de ce côté */
  function va(q) { const i = q !== 1 && q !== -1 ? ou(q) : duo() && CO.ids.length === L.length ? ou(CO.ids[CO.ids.indexOf(la().id) + q]) : cur + q; if (!L[i]) { if (L[cur] && !recul && (q === 1 || q === -1)) { vit = q * 3; bouge(); } return null; } if (tout) ensemble(false); if (duo() && !CO.ids.includes(L[i].id)) CO.ids[Math.max(0, CO.ids.indexOf(la().id))] = L[i].id; vers(i); return L[i].id; }

  /* ================= AGRANDIR, TOUT VOIR ================= */
  function agrandit(oui = !grande) { const w = la(); oui = !!oui && !!w && !recul; if (oui === grande) return grande; if (tout) ensemble(false); const p = w?.pan, a = p?.getBoundingClientRect(); grande = oui; if (oui) PAGE.classList.add('tait'); maj(); taillePlein();
    if (w && !calme() && !duo()) { const z = cadre(w); p.animate([{ transformOrigin: '0 0', transform: `translate(${(a.left - z.left).toFixed(1)}px,${(a.top - z.top).toFixed(1)}px) scale(${(a.width / Math.max(1, z.width)).toFixed(4)})` }, { transformOrigin: '0 0', transform: 'none' }], { duration: 380, easing: 'cubic-bezier(.2,.85,.25,1)' }); }
    return grande; }
  const taillePlein = () => scene.querySelectorAll('[data-fn=grand]').forEach(b => { b.innerHTML = grande ? SV.petit : SV.grand; b.setAttribute('aria-label', grande ? 'Réduire' : 'Agrandir'); });
  /* toutes en petit, là où elles sont : aucun cadre n'est déplacé dans la page, donc aucun ne se recharge */
  function grille() { taille(); const n = L.length, E = 12, NOM = 34, h = Math.max(...L.map(w => w.nu.offsetHeight), 1); let b = null;
    for (let c = 1; c <= n; c++) { const r = Math.ceil(n / c), l = (S - E * (c + 1)) / c, t = (H - E * r) / r - NOM, e = Math.min(l / (S - 2 * cote), t / h, .8); if (!b || e > b.e + .001) b = { c, r, l, t, e }; }
    const ht = Math.max(44, h * b.e), pile = b.r * (ht + NOM) + (b.r - 1) * E, haut = (H - pile) / 2, der = n - (b.r - 1) * b.c; let boites = scene.querySelector('.fn-e'); if (!boites) { boites = document.createElement('div'); boites.className = 'fn-e'; scene.append(boites); }
    boites.innerHTML = L.map((w, i) => { const r = Math.floor(i / b.c), k = r === b.r - 1 ? der : b.c, x = S / 2 + (i % b.c - (k - 1) / 2) * (b.l + E), y = haut + r * (ht + NOM + E) + ht / 2, l = Math.max(88, large(w) * b.e), hw = Math.max(44, w.nu.offsetHeight * b.e); Object.assign(w.nu.style, { visibility: '', zIndex: 2, opacity: 1, transform: `translate(${(x - S / 2).toFixed(1)}px,${(y - (w.nu.offsetTop + w.nu.offsetHeight / 2)).toFixed(1)}px) scale(${b.e.toFixed(4)})` }); w.vu = true;
      return `<div class="fn-ce" data-id="${w.id}" style="left:${(x - l / 2).toFixed(1)}px;top:${(y - hw / 2).toFixed(1)}px;width:${l.toFixed(1)}px"><button type="button" class="fn-ca" data-fn="va" data-id="${w.id}" aria-label="Aller à : ${esc(w.titre)}" style="height:${hw.toFixed(1)}px"></button><button type="button" class="fn-cx" data-fn="ferme" data-id="${w.id}" aria-label="Fermer : ${esc(w.titre)}">${ic('x')}</button><span aria-hidden="true">${ic(w.icone)}<em>${esc(w.titre)}</em></span></div>`; }).join(''); }
  function ensemble(oui = !tout) { oui = !!oui && L.length > 0 && !recul; if (oui === tout) return tout; if (oui) { cancelAnimationFrame(raf); raf = 0; pos = cible; f = vit = 0; hote.classList.remove('bouge'); } tout = oui; hote.classList.toggle('tout', oui); hote.classList.add('range'); clearTimeout(ensemble.t); ensemble.t = setTimeout(() => hote.classList.remove('range'), 420);
    if (oui) { L.forEach(range1); grille(); } else { scene.querySelector('.fn-e')?.remove(); L.forEach(w => { w.nu.style.translate = ''; }); pose(); } regarde(); marque(); return tout; }

  /* L'accord passe devant : elles s'effacent sans changer de taille (un cadre redimensionné perd son cadrage) et reviennent telles quelles */
  function recule(oui) { if (oui === recul) return; if (oui && L.length) { agrandit(false); ensemble(false); Object.assign(hote.style, { left: hote.offsetLeft + 'px', top: hote.offsetTop + 'px', width: hote.offsetWidth + 'px', height: hote.offsetHeight + 'px' }); } recul = oui; hote.classList.toggle('recul', oui); hote.inert = oui; if (!oui) for (const k of ['left', 'top', 'width', 'height']) hote.style[k] = ''; if (L.length) { maj(); regarde(); } }
  K.bus.sur('confirme', c => recule(!!c));

  /* ================= AU DOIGT, À LA SOURIS, AU CLAVIER ================= */
  let g = null; const passe = v => { const n = L.length - 1; return v < 0 ? v * .32 : v > n ? n + (v - n) * .32 : v; };
  const non = e => e.closest?.('input,textarea,select,[contenteditable],[data-fn-non]'), sansClic = () => { const s = e => { e.stopPropagation(); e.preventDefault(); }; hote.addEventListener('click', s, true); setTimeout(() => hote.removeEventListener('click', s, true), 60); };
  const tire = (w, y, o) => { w.y = y; w.pan.style.transform = y ? `translateY(${y.toFixed(1)}px)` : ''; w.pan.style.opacity = o < 1 ? o.toFixed(3) : ''; };
  function pointe(e) { if (e.button || !e.isPrimary || g || recul || !L.length) return; const t = e.target, ce = tout && t.closest('.fn-ce'), z = tout ? ce ? 'case' : t.closest('.fn-r') ? 'rail' : null : t.closest('.fn-t') ? 'titre' : t.closest('.fn-r') ? 'rail' : t.closest('.fn-b') ? 'bord' : t.closest('.fn-c') ? 'corps' : 'fond';
    /* côte à côte : celle que l'on touche devient la courante ; la barre de titre la déplace, la poignée règle le partage */
    if (duo()) { const w = L.find(w => w.nu.contains(t)), po = t.closest('.fn-po'); if (w && w !== la()) vers(L.indexOf(w)); if (!po && (!w || z !== 'titre' || t.closest('button'))) return; g = { id: e.pointerId, z: po ? 'partage' : 'tuile', tu: w || null, x0: e.clientX, y0: e.clientY, x: e.clientX, y: e.clientY, t: e.timeStamp, sens: '' }; hote.classList.add('prise'); addEventListener('pointermove', suitT, { passive: true }); addEventListener('pointerup', lacheT); addEventListener('pointercancel', lacheT); return; }
    /* dans le contenu, seul un doigt glisse : à la souris, on y sélectionne du texte */
    if (!z || z === 'corps' && (e.pointerType === 'mouse' || non(t))) return;
    g = { id: e.pointerId, z, ce, x0: e.clientX, y0: e.clientY, x: e.clientX, y: e.clientY, t: e.timeStamp, vx: 0, vy: 0, sens: '', p0: pos, i0: cur }; if (z !== 'corps') hote.classList.add('prise'); /* les cadres laissent passer la souris */
    if (raf && !tout && L.length > 1 && Math.abs(pos - cible) > .02) { g.sens = 'x'; g.vol = 1; prise = true; vit = 0; }
    addEventListener('pointermove', suit, { passive: true }); addEventListener('pointerup', lache); addEventListener('pointercancel', lache); }
  let iT = 0; function suitT(e) { if (e.pointerId !== g?.id) return; g.x = e.clientX; g.y = e.clientY; if (!g.sens) { if (g.tu && Math.hypot(g.x - g.x0, g.y - g.y0) < 8) return; g.sens = 'xy'; if (g.tu) { g.de = g.tu.case; g.tu.an?.cancel(); g.tu.nu.classList.add('tenu'); g.tu.nu.style.zIndex = 5; } } iT ||= requestAnimationFrame(imageT); }
  function imageT() { iT = 0; if (!g || !duo()) return; const s = scene.getBoundingClientRect(), x = g.x - s.left, y = g.y - s.top, w = g.tu; if (!w) { CO.r = partage(x / S); return tuiles(true); }
    w.nu.style.transform = `translate(${(g.de[0] + g.x - g.x0).toFixed(1)}px,${(g.de[1] + g.y - g.y0).toFixed(1)}px)`; const I = CO.ids, i = I.indexOf(w.id), j = cases(I.length).findIndex(c => x >= c[0] && x <= c[0] + c[2] && y >= c[1] && y <= c[1] + c[3]); if (j >= 0 && i >= 0 && j !== i) { [I[i], I[j]] = [I[j], I[i]]; tuiles(); } }
  function lacheT(e) { if (e.pointerId !== g?.id) return; removeEventListener('pointermove', suitT); removeEventListener('pointerup', lacheT); removeEventListener('pointercancel', lacheT); if (iT) { cancelAnimationFrame(iT); imageT(); } const a = g; g = null; hote.classList.remove('prise'); if (a.sens) sansClic(); if (a.tu) { a.tu.nu.classList.remove('tenu'); if (a.sens) a.tu.tu = null; } if (duo()) tuiles(); }
  /* un clic dans un cadre ne nous parvient pas : le navigateur dit seulement que la page a perdu le clavier */
  addEventListener('blur', () => setTimeout(() => { const a = document.activeElement, w = duo() && a?.tagName === 'IFRAME' && L.find(w => w.nu.contains(a)); if (w && w !== la()) vers(L.indexOf(w)); }));
  LARGE.addEventListener('change', () => { if (L.length) { garnit(); maj(); regarde(); } });
  function suit(e) { if (e.pointerId !== g?.id) return; const dt = Math.max(4, e.timeStamp - g.t); g.vx += ((e.clientX - g.x) / dt - g.vx) * .5; g.vy += ((e.clientY - g.y) / dt - g.vy) * .5; g.x = e.clientX; g.y = e.clientY; g.t = e.timeStamp; let dx = g.x - g.x0, dy = g.y - g.y0; const w = la();
    if (!g.sens) { if (Math.hypot(dx, dy) < 8) return; const s = Math.abs(dx) > Math.abs(dy) ? 'x' : 'y'; if (g.z !== 'case' && (s === 'y' ? !['titre', 'rail'].includes(g.z) : L.length < 2 && g.z !== 'titre')) return relache(); g.sens = s; g.x0 = g.x; g.y0 = g.y; dx = dy = 0; hote.classList.remove('range'); if (s === 'x' && g.z !== 'case') { prise = true; g.p0 = pos; hote.classList.add('prise'); } try { hote.setPointerCapture(g.id); } catch (x) {} /* le geste continue hors de la fenêtre, et si ce qu'on touchait change */ }
    if (g.z === 'case') { const o = 1 - Math.min(.8, Math.hypot(dx, dy) / 260), n = L[ou(g.ce.dataset.id)]; if (n) { n.nu.style.translate = g.ce.style.translate = `${dx}px ${dy}px`; n.nu.style.opacity = g.ce.style.opacity = o; } }
    else if (g.sens === 'x') { pos = passe(g.p0 - dx / w.pas); bouge(); }
    else if (g.z === 'titre' && !calme()) tire(w, dy < 0 ? grande ? 0 : Math.max(-46, dy * .4) : grande ? dy * .6 : dy, dy > 0 ? 1 - Math.min(.55, dy / 420) : 1); }
  function relache() { removeEventListener('pointermove', suit); removeEventListener('pointerup', lache); removeEventListener('pointercancel', lache); hote.classList.remove('prise'); const a = g; g = null; prise = false; return a; }
  function lache(e) { if (e.pointerId !== g?.id) return; const a = relache(), nul = e.type === 'pointercancel', dx = a.x - a.x0, dy = a.y - a.y0, w = la(); if (e.timeStamp - a.t > 90) a.vx = a.vy = 0;
    if (!a.sens) { if (a.z === 'fond' && !nul && L.length > 1) { const r = scene.getBoundingClientRect(); va(a.x < r.left + r.width / 2 ? -1 : 1); dit(); } return; } if (!a.vol || Math.hypot(dx, dy) > 8) sansClic(); /* rattrapée en mouvement par un simple toucher : c'est un clic, pas un glissement */
    if (a.z === 'case') { const id = a.ce.dataset.id, n = L[ou(id)]; if (!n) return; if (!nul && (Math.hypot(dx, dy) > 70 || Math.hypot(a.vx, a.vy) > .5)) { ferme(id); return dit(); } a.ce.style.translate = a.ce.style.opacity = n.nu.style.translate = ''; n.nu.style.opacity = 1; return; }
    if (a.sens === 'x') { const v = nul ? 0 : -a.vx / w.pas; let i = Math.round(pos + v * 170); if (i === a.i0 && Math.abs(pos - i) > .38 && v * Math.sign(pos - i) > -.0004) i += Math.sign(pos - i); /* lâchée sans élan, un gros tiers suffit */ else if (i === a.i0 && Math.abs(a.vx) > .28 && Math.sign(v) === Math.sign(pos - a.p0)) i += Math.sign(v); const m = Math.abs(a.vx) > 1.7 ? 2 : 1; i = borne(borne(i, a.i0 - m, a.i0 + m), 0, L.length - 1); const autre = i !== cur; vers(i, borne(v * 1e3, -14, 14)); if (autre) dit(); return; }
    if (a.z === 'rail') { if (!nul && (dy < -24 || a.vy < -.4)) ensemble(true); else if (!nul && tout && (dy > 24 || a.vy > .4)) ensemble(false); return; }
    if (!nul && (dy > 96 || dy > 20 && a.vy > .6)) { if (grande) { tire(w, 0, 1); agrandit(false); } else { ferme(w.id); dit(); } return; }
    const y = w.y || 0; tire(w, 0, 1); if (!nul && !grande && (dy < -48 || dy < -14 && a.vy < -.45)) return agrandit(true); if (y && !calme()) w.pan.animate([{ transform: `translateY(${y}px)` }, { transform: 'none' }], { duration: 260, easing: 'cubic-bezier(.2,.85,.25,1)' }); }
  hote.addEventListener('pointerdown', pointe);
  hote.addEventListener('click', e => { const b = e.target.closest('[data-fn]'), q = b?.dataset.fn, id = b?.dataset.id; if (!b) { if (tout && e.target.closest('.fn-s')) ensemble(false); return; } if (q === 'va') { va(id); dit(); } else if (q === 'ferme') { ferme(id || L.find(w => w.nu.contains(b))?.id || la()?.id); dit(); } else if (q === 'grand') { if (id == null && duo()) { const w = L.find(w => w.nu.contains(b)); if (w) vers(L.indexOf(w)); } agrandit(); } else if (q === 'cote') { if (CO) empile(); else aCote(); } else if (q === 'tout') ensemble(); });
  hote.addEventListener('dblclick', e => { if (duo() && e.target.closest('.fn-po')) { CO.r = .5; tuiles(); } });
  hote.addEventListener('keydown', e => { const d = { ArrowLeft: -.04, ArrowRight: .04 }[e.key]; if (!d || !duo() || !e.target.closest?.('.fn-po')) return; e.preventDefault(); e.stopPropagation(); CO.r = partage(partage(CO.r) + d); tuiles(); });

  /* molette horizontale et pavé tactile : elle suit, puis se cale ; l'élan du pavé, qui continue après le geste, n'en fait pas passer deux */
  let rT = 0, rA = 0, rV = false, rM = 0; const defile = (e, d) => { for (let n = e; n && n !== hote; n = n.parentElement) if (n.scrollWidth > n.clientWidth + 1 && /auto|scroll/.test(getComputedStyle(n).overflowX) && (d < 0 ? n.scrollLeft > 0 : n.scrollLeft + n.clientWidth < n.scrollWidth - 1)) return true; return false; };
  hote.addEventListener('wheel', e => { const d = e.shiftKey && !e.deltaX ? e.deltaY : e.deltaX; if (g || tout || duo() || recul || L.length < 2 || Math.abs(d) <= Math.abs(e.shiftKey ? 0 : e.deltaY) || defile(e.target, d)) return; e.preventDefault(); const neuf = e.timeStamp - rT > 150; rT = e.timeStamp; if (neuf) { rA = 0; rV = false; } if (rV) return; rA += e.deltaMode ? d * 40 : d; clearTimeout(rM);
    const p = rA / la().pas; if (Math.abs(p) > .16) { rV = true; prise = false; va(Math.sign(p)); return dit(); } prise = true; pos = passe(cur + p); bouge(); rM = setTimeout(() => { prise = false; rA = 0; vers(cur); }, 130); }, { passive: false });
  addEventListener('keydown', e => { if ((e.key !== 'ArrowLeft' && e.key !== 'ArrowRight') || !S || L.length < 2 || tout || recul || e.defaultPrevented || e.altKey || e.ctrlKey || e.metaKey || e.shiftKey || app.ui.feuille()) return; const t = e.target; if (t.closest?.('[role=slider],[role=listbox],textarea,select,[contenteditable]') || t.matches?.('input') && t.value) return; e.preventDefault(); if (va(e.key === 'ArrowRight' ? 1 : -1)) dit(); });
  /* Échap : la vue d'ensemble, puis le plein écran, puis la fenêtre */
  const echap = () => { if (!L.length) return false; if (tout) ensemble(false); else if (grande) agrandit(false); else { ferme(); dit(); } return true; };

  /* la page est quittée : les contenus se taisent, puis rendent leur mémoire au bout d'une minute */
  /* la page s'en va ou revient : celle qu'on regardait est prévenue (une vidéo s'arrête). La page l'appelle elle-même : ouverte puis quittée avant d'être dessinée, aucune taille n'aurait changé */
  let oubli = 0, sA = 0, hA = 0; function veille() { taille(); if (!L.length) return; if (!S && L.some(w => w.vue)) { regarde(); clearTimeout(oubli); oubli = setTimeout(() => { if (!S) allege(0); }, 6e4); } else if (S && !recul && !la()?.vue) { clearTimeout(oubli); regarde(); } }
  new ResizeObserver(() => { const s = sA, h = hA; sA = scene.clientWidth; hA = scene.clientHeight; if (!L.length || !scene.isConnected) return; veille(); hA = H; if (S && (S !== s || H !== h)) { mesurePas(); tout ? grille() : duo() ? tuiles(true) : pose(); } }).observe(scene);

  /* « la carte », « la page web », « les images », « la deuxième », ou un mot du titre */
  const MOTS = { carte: /^(?:cartes?|plans?|trajets?|itineraires?|maps)$/, web: /^(?:web|sites?|pages?|internet|navigateur)$/, images: /^(?:images?|photos?)$/, menu: /^menu$/, reponse: /^(?:reponses?|resultats?|listes?)$/ }, VIDE = /^(?:l|la|le|les|un|une|des|de|du|d|sur|a|au|aux|fenetres?|ma|mon|mes|celle|qui|montre|avec|en)$/, RANG = [/^premiere?$/, /^(?:deuxieme|seconde?)$/, /^troisieme$/, /^quatrieme$/, /^cinquieme$/, /^sixieme$/];
  function trouve(mot) { const T = mots(mot).split(' ').filter(x => x && !VIDE.test(x)); if (!T.length || !L.length) return null; if (/^derniere?$/.test(T.at(-1))) return L.at(-1).id; const r = RANG.findIndex(x => x.test(T[0])); if (r >= 0 && T.length === 1) return L[r]?.id || null;
    const R = [...L].sort((a, b) => b.t - a.t), genre = (w, t) => { const k = w.g ? w.k : 'reponse', m = w.g?.mots || MOTS[k]; return t === k || !!m?.test(t); }, titre = w => ' ' + mots(w.titre) + ' ';
    return (R.find(w => T.every(t => titre(w).includes(' ' + t + ' '))) || R.find(w => T.some(t => genre(w, t)) && T.every(t => genre(w, t) || titre(w).includes(' ' + t))) || R.find(w => T.every(t => t.length > 3 && titre(w).includes(t))))?.id || null; }

  return { ouvre, va, ferme, fermeTout, garde, geste, cote: aCote, place, echange, empile, vue: id => (id == null ? la() : L[ou(id)])?.v || null, agrandit, ensemble, efface, echap, trouve, veille, liste: () => L.map((w, i) => ({ id: w.id, k: w.v.k, titre: w.titre, icone: w.icone, courante: i === cur, attente: !!w.prov })), get duo() { return duo(); }, get grande() { return grande; }, get tout() { return tout; } };
};
