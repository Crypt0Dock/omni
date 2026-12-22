/* Les trois accueils d'Oryn, en direct et plein écran : les mêmes scènes que l'app (../accueil/), une journée fictive.
   Le défilement choisit la scène et l'heure ; la main reprend l'heure quand elle veut. */
{
const $ = i => document.getElementById(i), cv = $('scene'), SEC = [...document.querySelectorAll('[data-scene]')], calme = matchMedia('(prefers-reduced-motion: reduce)'), MQ = matchMedia('(max-width:760px)');
const LIS = (x, a, b) => { const k = Math.max(0, Math.min(1, (x - a) / (b - a))); return k * k * (3 - 2 * k); };
const JOUR = [[9, 11.5, 'Atelier photo', 'Studio 2'], [14.25, 15.6, 'Cours de statistiques', 'Salle 12'], [16.4, 17.4, 'Point projet', 'En visio'], [18.85, 19.6, 'Appel avec Camille', 'Montréal'], [20.25, 21.75, 'Escalade', 'Bloc du canal']].map(([a, b, t, l], n) => ({ a, b, t, l, n: n + 1 }));
const I = { agenda: 'M4 6h16v14H4zM4 10h16M8 3v5M16 3v5', mails: 'M3 6h18v13H3zM3 7l9 7 9-7', taches: 'M4 5h16v14H4zM8 12l3 3 5-6', corps: 'M3 12h4l3-7 4 14 3-7h4', etudes: 'M3 8.5l9-4 9 4-9 4zM7 10.5v5c3 2.5 7 2.5 10 0v-5', meteo: 'M7 18h10a4 4 0 0 0 0-8 6 6 0 0 0-11-1 4.5 4.5 0 0 0 1 9z' };
const MODS = [['agenda', 'Agenda', '4', '4 rendez-vous aujourd’hui'], ['mails', 'Mails', '3', '3 mails non lus'], ['taches', 'À faire', '2', '2 tâches en attente'], ['corps', 'Corps', '5 420', '5 420 pas sur 10 000'], ['etudes', 'Études', '2/8', '2 cours maîtrisés sur 8'], ['meteo', 'Météo', '13<u>°</u>', '13°, pluie vers 18 h']].map(([id, n, v, s], i) => ({ id, n, v, s, p: [.66, .3, .5, .542, .25, .54][i] }));
const hm = h => { const m = Math.round(h * 60) % 1440; return String(Math.floor(m / 60)).padStart(2, '0') + ':' + String(m % 60).padStart(2, '0'); }, duree = h => { const m = Math.round(h * 60); return m < 60 ? m + ' min' : Math.floor(m / 60) + ' h' + (m % 60 ? ' ' + String(m % 60).padStart(2, '0') : ''); };
let M = null, cur = -1, choisi = -1, vis = 0, h = 14.87, vise = 14.87, raf = 0, der = 0, pc = 0, main = false, clef = '', sortie = 0;
const zone = { x: 0, y: 0, w: 1, h: 1 }, LAB = [], ET = [];
const A = { get h() { return h; }, txt: () => hm(h), sec: () => Date.now() / 1e3 % 60, lever: 8.08, coucher: 17.13, get plu() { return .75 * LIS(h, 17.9, 18.7) * LIS(21.5, h, h + .8); }, get nua() { return .30 + .55 * LIS(h, 16.6, 18.6); },
  pal: [.08, .80, .66, .27, .12, 1, 1, .12, .62, 1, .56, .13], fond: [.010, .010, .018], fondu: 0, mob: MQ.matches, EV: JOUR, MODS, sel: null, zone: () => zone,
  place(i, x, y, a, s = 1) { const e = LAB[i]; if (!e) return; e.style.transform = `translate(${x.toFixed(1)}px,${y.toFixed(1)}px) translate(-50%,-50%) scale(${s.toFixed(3)})`; e.style.opacity = a.toFixed(2); },
  et(i, x, y, o, c) { const e = ET[i]; if (!e) return; e.style.transform = o > .02 ? `translate(${Math.max(56, Math.min(zone.x + zone.w - 56, x)).toFixed(1)}px,${y.toFixed(1)}px) translate(-50%,-50%)` : 'translate(-400px,0)'; e.style.opacity = o.toFixed(2); e.classList.toggle('cur', !!c); },
  touche(q, i) { if (q !== 'mod') { if (cur === 0) { const n = JOUR.find(e => e.a > vise + .02); aller(n ? n.a + .01 : JOUR[0].a + .01); } return; } A.sel = A.sel === i ? null : i; LAB.forEach((e, k) => e.classList.toggle('sel', k === A.sel)); $('dit').textContent = A.sel === null ? '' : MODS[i].s; } };
const aller = (x, m = true) => { vise = Math.max(6, Math.min(24, x)); main ||= m; $('cur').value = Math.round(vise * 60); suivre(); };
function mesure() { const W = innerWidth, m = A.mob = MQ.matches, d = SEC[Math.max(0, cur)]?.dataset.cote === 'd'; Object.assign(zone, m ? { x: 0, y: 74, w: W, h: Math.max(250, innerHeight * .56 - 74) } : { x: d ? 0 : W * .30, y: 78, w: W * .70, h: innerHeight - 78 - 142 }); }
function dire() { const s = hm(h); if (s === clef) return; clef = s; const e = JOUR.find(e => e.a <= h + .008 && e.b > h + .008), n = e || JOUR.find(e => e.a > h); $('hh').textContent = s; $('quoi').textContent = !n ? 'Plus rien de prévu' : e ? `${n.t}, reste ${duree(n.b - h)}` : `${n.t} dans ${duree(n.a - h)}`; $('cur').setAttribute('aria-valuetext', s + ', ' + $('quoi').textContent); }
/* Installer une scène : fondu au noir, changement, entrée. Les programmes se préparent sans bloquer la page. */
function montre(i) { cur = i; choisi = i; cv.classList.remove('la'); A.sel = null; $('dit').textContent = ''; const c = OrynScenes.find(x => x.id === SEC[i].dataset.scene); document.documentElement.dataset.vif = c.id; LAB.forEach(e => e.classList.remove('sel')); $('lab').classList.toggle('rang', !!c.rang); $('ets').hidden = c.id !== 'monolithes'; mesure(); M.montre(c.fab); [...$('onglets').children].forEach((b, k) => b.setAttribute('aria-pressed', k === i)); }
function demande(i) { if (!M || i === choisi) return; choisi = i; cv.classList.remove('la'); clearTimeout(sortie); sortie = setTimeout(() => montre(i), cur < 0 ? 0 : 260); }
function installe() { if (M || !window.OrynMoteur3D) return; $('lab').innerHTML = MODS.map(m => `<span class="m"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="${I[m.id]}"/></svg><i>${m.n}</i><b>${m.v}</b></span>`).join(''); LAB.push(...$('lab').children); $('ets').innerHTML = JOUR.map(e => `<span class="e"><b>${hm(e.a)}</b><i>${e.t}</i></span>`).join(''); ET.push(...$('ets').children);
  M = OrynMoteur3D(cv, { A, actif: () => vis > .01 && !document.hidden, fixe: () => calme.matches, incl: () => null, mesure, pret: () => { cv.classList.add('la'); }, perdu: () => { M = null; cv.classList.remove('la'); } }); if (M) { montre(0); suivre(); } }
/* Où en est-on dans la page : B (le téléphone) laisse la place, puis la reprend. */
const K = [...document.querySelectorAll('[data-k]')], deb = K.indexOf(SEC[0]), fin = K.indexOf(SEC[SEC.length - 1]);
function suivre() { if (!raf) raf = requestAnimationFrame(image); }
function image(t) { raf = 0; const dt = Math.min(.05, der ? (t - der) / 1e3 : .016); der = t; const B = window.TEL; if (!B) return void suivre(); const p = B.E.p, f = calme.matches ? 1 : 1 - Math.exp(-dt * 6.5); pc += (p - pc) * f;
  const v = M && cv.classList.contains('la') || cur >= 0 ? LIS(pc, deb - .40, deb - .22) * (1 - LIS(pc, fin + .22, fin + .50)) : 0; if (Math.abs(v - vis) > .0005 || v === 0 !== (vis === 0)) { const av = vis; vis = v; cv.style.opacity = cv.classList.contains('la') ? v : 0; $('hud').style.opacity = LIS(v, .5, 1); $('hud').classList.toggle('on', v > .6); document.documentElement.classList.toggle('envif', v > .6); if (av <= .01 && v > .01) M?.lancer(); } if (cv.classList.contains('la')) cv.style.opacity = v;
  const plein = v > .995 && cv.classList.contains('la'); if (B.pret() && !plein) B.E.pc = Math.abs(B.E.pc - pc) > .4 ? pc : B.E.pc; B.pause(plein);
  const i = Math.max(0, Math.min(SEC.length - 1, Math.round(pc) - deb)); if (i !== choisi && M) { demande(i); main = false; }
  if (!main) { vise = i || v > .9 ? +SEC[i].dataset.h : 14.87; $('cur').value = Math.round(vise * 60); }   // on entre à l'heure du téléphone, puis la journée avance
  const d = vise - h; h = Math.abs(d) < .002 || calme.matches ? vise : h + d * (1 - Math.exp(-dt * 3.4)); if (d) M?.reveille(80); dire();
  if (Math.abs(p - pc) > .0005 || Math.abs(d) > .002 || vis > 0 && vis < 1 || !cv.classList.contains('la') && vis > 0) suivre(); else der = 0; }
addEventListener('scroll', suivre, { passive: true }); addEventListener('resize', () => { mesure(); M?.mesure(); suivre(); });
$('cur').addEventListener('input', e => aller(e.target.value / 60));
$('onglets').addEventListener('click', e => { const b = e.target.closest('button'); if (b) scrollTo({ top: SEC[[...$('onglets').children].indexOf(b)].getBoundingClientRect().top + scrollY + innerHeight * .25, behavior: calme.matches ? 'auto' : 'smooth' }); });
/* d'abord le téléphone, puis on prépare la première scène pendant que l'on lit le titre */
const pret = () => { if (!window.TEL) return; if (!TEL.pret()) return void setTimeout(pret, 120); (document.fonts ? Promise.race([document.fonts.load('400 80px Michroma', '0123456789:'), new Promise(r => setTimeout(r, 1500))]) : Promise.resolve()).then(() => setTimeout(installe, 350)); };
addEventListener('load', pret);
/* la galerie glisse avec la page */
const RG = [...document.querySelectorAll('.rgl')]; if (!calme.matches) { const g = () => RG.forEach((e, k) => { const r = e.getBoundingClientRect(); if (r.bottom < -100 || r.top > innerHeight + 100) return; e.firstElementChild.style.transform = `translate3d(${((r.top + r.height / 2 - innerHeight / 2) * (k % 2 ? -.34 : .34) ).toFixed(1)}px,0,0)`; }); addEventListener('scroll', g, { passive: true }); g(); }
}
