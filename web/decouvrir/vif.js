/* Les trois accueils d'Oryn, en direct et plein écran : les mêmes fichiers que l'app (../accueil/), une journée fictive.
   Faire défiler la page fait avancer l'heure ; glisser l'image la fait avancer ou reculer à la main. */
{
const $ = i => document.getElementById(i), cv = $('scene'), SEC = [...document.querySelectorAll('.vif')], NOMS = { revolution: 'Révolution', maree: 'Marée', boreale: 'Boréale' }, ORDRE = Object.keys(NOMS), calme = matchMedia('(prefers-reduced-motion: reduce)'), MQ = matchMedia('(max-width:760px)');
const LIS = (x, a, b) => { const k = Math.max(0, Math.min(1, (x - a) / (b - a))); return k * k * (3 - 2 * k); }, q24 = h => ((h % 24) + 24) % 24;
/* ---------- la journée fictive, la même que dans la démonstration ---------- */
const hh = x => +x.slice(0, 2) + x.slice(3) / 60;
const PAIR = [['09:30', '11:00', 'Cours de statistiques', 'Salle 12'], ['14:15', '15:35', 'Atelier photo', 'Studio 2'], ['17:15', '18:15', 'Point projet', 'En visio'], ['20:15', '21:45', 'Escalade', 'Bloc du canal']],
  IMPAIR = [['08:45', '10:15', 'Révision d’anglais', 'Bibliothèque'], ['12:30', '13:30', 'Déjeuner avec Léa', 'Les Halles'], ['16:00', '16:45', 'Dentiste', 'Rue des Lilas'], ['18:50', '19:35', 'Appel avec Camille', 'Montréal']];
const JOUR = [-2, -1, 0, 1, 2].flatMap(j => (j & 1 ? IMPAIR : PAIR).map(([a, b, t, l], k) => ({ a: hh(a) + 24 * j, b: hh(b) + 24 * j, t, l, i: ((j + 4) % 4 + k) % 4, hm: a, w: Math.max(56, t.length * 7.6 + 10) })));
/* les quatre catégories de l'accueil, avec des chiffres fictifs ; la page que chacune ouvre dans la démonstration */
const I = { forme: 'M3 12h4l3-7 4 14 3-7h4', savoir: 'M3 8.500l9-4 9 4-9 4zM7 10.500v5c3 2.500 7 2.500 10 0v-5', perso: 'M12 3.800a4.200 4.200 0 1 0 0 8.400a4.200 4.200 0 1 0 0-8.400zM4.200 20.300c.7-3.900 3.800-6 7.800-6s7.100 2.100 7.800 6', monde: 'M12 3.500a8.500 8.500 0 1 0 0 17a8.500 8.500 0 1 0 0-17zM3.500 12h17M12 3.500c2.600 2.400 3.600 5.200 3.600 8.500s-1 6.100-3.600 8.500c-2.600-2.400-3.600-5.200-3.600-8.500s1-6.100 3.600-8.500z' };
const MODS = [['forme', 'Forme', '5 420', 'corps'], ['savoir', 'Études', '2/8', 'etudes'], ['perso', 'Perso', '4', 'maison'], ['monde', 'Monde', '13°', 'meteo']].map(([id, n, v, to]) => ({ id, n, v, to }));
const hm = h => { const m = Math.floor(q24(h) * 60 + .02); return String(Math.floor(m / 60)).padStart(2, '0') + ':' + String(m % 60).padStart(2, '0'); }, duree = h => { const m = Math.max(1, Math.round(h * 60)); return m < 60 ? m + ' min' : Math.floor(m / 60) + ' h' + (m % 60 ? ' ' + String(m % 60).padStart(2, '0') : ''); };
/* une averse en fin de journée, des nuages qui l'annoncent */
const plu = h => { const j = Math.floor(h / 24), k = h - j * 24; return j & 1 ? 0 : .8 * LIS(k, 18.4, 19.4) * (1 - LIS(k, 21.2, 22.2)); }, nua = h => { const j = Math.floor(h / 24), k = h - j * 24; return .26 + .10 * Math.sin(k * .9 + j) + (j & 1 ? 0 : .5 * LIS(k, 17, 19) * (1 - LIS(k, 21.4, 23.4))); };
/* ---------- couleurs : les valeurs des thèmes de l'app ---------- */
const lin = x => (x /= 255) <= .04045 ? x / 12.92 : ((x + .055) / 1.055) ** 2.4, hex = s => [1, 3, 5].map(i => lin(parseInt(s.slice(i, i + 2), 16)));
const PAL = { chrome: { c: ['#2fe3cf', '#8b5cff', '#ff5fd2', '#ffc65a'], f: ['#1a1030', '#0a0814', '#040406'], v: ['#0e0c16', .95, 1], m: [1, .10, 1, 0] },
  nuit: { c: ['#5fd4ff', '#7a7cff', '#3fa0ff', '#9ff0ff'], f: ['#061022', '#040a16', '#03060e'], v: ['#080b10', 1, .75], m: [.55, .06, 1.1, -.35] },
  rouge: { c: ['#ff4038', '#c8141c', '#ff7a5c', '#ffc65a'], f: ['#2b060b', '#110204', '#050101'], v: ['#1c1012', .9, .6], m: [.42, .22, .95, .6] } };
/* ---------- l'heure : celle du défilement, plus celle du doigt ---------- */
const K = [...document.querySelectorAll('[data-k]')], deb = K.indexOf(SEC[0]), fin = K.indexOf(SEC[SEC.length - 1]), FIN = 24;
const PAS = [[deb - .30, 14.87], ...SEC.map((s, i) => [deb + i, +s.dataset.h]), [fin + .5, +SEC[SEC.length - 1].dataset.h + .4]];
const page = p => { let i = 0; while (i < PAS.length - 2 && p > PAS[i + 1][0]) i++; const [a, x] = PAS[i], [b, y] = PAS[i + 1]; return x + (y - x) * Math.max(0, Math.min(1, (p - a) / (b - a))); };
let M = null, V = null, X = null, no = '', voulu = '', vis = 0, pc = 0, raf = 0, der = 0, sec = -1, sortie = 0, dec = 0, vise = 0, elan = 0, lent = 0, main = false, hf = null, clef = '', rl = 0;
const zone = { x: 0, y: 0, w: 1, h: 1 }, LAB = [], EVS = [], SOU = { la: false, x: 0, y: 0 }, borne = v => Math.max(-FIN, Math.min(FIN, v)), bouge = () => M?.reveille(260);
const A = { LIS, lever: 8.35, coucher: 17, JOUR, MODS, incl: [0, 0], immersif: false, page: null, sel: null, pal: null, fonds: null, mat: null, matVerre: null, cle: '', zone: () => zone, son() {}, nua, plu,
  get h() { return hf ?? page(pc) + dec; }, get dec() { return dec; }, get tenu() { return main; }, get elan() { return elan; }, get calme() { return calme.matches; }, get mob() { return MQ.matches; }, txt: () => hm(A.h),
  jour: h => { h = q24(h); return LIS(h, A.lever - .7, A.lever + 1) * (1 - LIS(h, A.coucher - 1, A.coucher + .7)); }, crep: h => { h = q24(h); return Math.min(1, Math.exp(-(((h - A.coucher) / .85) ** 2)) + Math.exp(-(((h - A.lever) / .85) ** 2))); },
  autour: (a, b, h = A.h) => JOUR.filter(e => e.b > h - a && e.a < h + b),
  tire(d) { main = true; elan = 0; lent = 0; dec = vise = borne(dec + d); bouge(); }, lance(v) { main = false; elan = calme.matches || Math.abs(v) < .25 ? 0 : Math.max(-26, Math.min(26, v)); bouge(); }, aller(d) { vise = borne(d); elan = 0; lent = calme.matches ? 0 : 1; if (!lent) dec = vise; bouge(); },
  place(i, x, y, r, a, h = 2 * r) { const e = LAB[i]; if (!e) return; if (r + h * 1e4 !== rl) { rl = r + h * 1e4; const s = $('lab').style; s.setProperty('--r', r.toFixed(1) + 'px'); s.setProperty('--h', h.toFixed(1) + 'px'); } const k = `translate(${x.toFixed(1)}px,${y.toFixed(1)}px)`, o = a.toFixed(2); if (e.k !== k) e.style.transform = e.k = k; if (e.o !== o) { e.style.opacity = e.o = o; e.style.pointerEvents = a < .25 ? 'none' : ''; } },
  /* les rendez-vous écrits dans la scène : [[rendez-vous, x, y, présence]], le plus proche d'abord, jamais l'un sur l'autre */
  marques(L) { const G = []; if (no === 'revolution' && innerWidth < 1100) L = [];   // pas la place entre les plaques
     for (const [v, x, y, a] of L) if (a >= .02 && G.length < EVS.length && !G.some(g => Math.abs(y - g.y) < 40 && x < g.x + g.v.w && g.x < x + v.w)) G.push({ v, x, y, a });
    const pris = new Set(G.map(g => EVS.find(s => s.v === g.v)).filter(Boolean));
    for (const g of G) { let s = EVS.find(s => s.v === g.v); if (!s) { s = EVS.find(s => !pris.has(s)); pris.add(s); s.v = g.v; s.e.children[0].textContent = g.v.hm; s.e.children[1].textContent = g.v.t; }
      const t = `translate(${g.x.toFixed(1)}px,${g.y.toFixed(1)}px)`, o = g.a.toFixed(2); if (s.t !== t) s.e.style.transform = s.t = t; if (s.o !== o) s.e.style.opacity = s.o = o; }
    for (const s of EVS) if (!pris.has(s) && s.o !== '0') s.e.style.opacity = s.o = '0'; } };
/* inclinaison, de −1 à 1 : la souris, sinon une respiration lente */
function penche(dt) { const f = calme.matches, t = M.t, k = f ? 1 : 1 - Math.exp(-dt * 4), v = f ? [0, 0] : SOU.la ? [SOU.x, SOU.y] : [Math.sin(t * .31) * .35, Math.sin(t * .23 + 1) * .3]; for (const i of [0, 1]) A.incl[i] += (v[i] - A.incl[i]) * k; }
addEventListener('pointermove', e => { if (e.pointerType === 'mouse') { SOU.la = true; SOU.x = e.clientX / innerWidth * 2 - 1; SOU.y = e.clientY / innerHeight * 2 - 1; } }, { passive: true });
function temps(dt) { if (elan && !main) { dec = vise = borne(dec + elan * dt); elan *= Math.exp(-dt * 3.4); if (Math.abs(elan) < .05 || Math.abs(dec) >= FIN) elan = 0; } else if (lent) { const d = vise - dec; dec = Math.abs(d) < .012 ? vise : dec + d * (1 - Math.exp(-dt * 7)); if (dec === vise) lent = 0; } }

/* ---------- mesures : la place laissée par le texte et par la barre ---------- */
const FO = {}, bul = {};
/* sur téléphone, le haut du texte de la section : la scène s'arrête juste au-dessus */
const texte = () => { const t = SEC[Math.max(0, sec)].firstElementChild, L = [...t.children].filter(e => e.offsetHeight); return $('hud').offsetHeight - parseFloat(getComputedStyle(t).paddingBottom) - (L[L.length - 1].getBoundingClientRect().bottom - L[0].getBoundingClientRect().top); };
function mesure() { const W = innerWidth, H = innerHeight, m = MQ.matches, d = SEC[Math.max(0, sec)].dataset.cote === 'd', b = $('barre').getBoundingClientRect(), r = (voulu || no) === 'revolution' /* ses plaques bordent l'image : elles laissent le texte tranquille */;
  Object.assign(zone, m ? { x: 0, y: 62, w: W, h: Math.max(190, Math.min(H * .60, texte() - 12) - 62) } : { x: d ? 0 : W * (r ? .36 : .30), y: 76, w: W * (r ? .62 : .70), h: b.top - 76 - 8 });
  if (!V) return; const q = { x: b.left, y: b.top, w: b.width, h: b.height, r: m ? 28 : 99 }; FO.barre ? Object.assign(FO.barre, q) : FO.barre = V.forme({ ...q, biseau: m ? 16 : 20, epais: 34, depoli: 2.3, teinte: .55, calme: 9, bulle: { x: 0, y: 0, w: 60, h: 44, r: 22, a: 1 } }); const t = $('onglets').children[Math.max(0, ORDRE.indexOf(voulu || no))].getBoundingClientRect(); const x = t.left + t.width / 2, y = t.top + t.height / 2; if (!bul.x) { bul.x = new Ressort(x, 17, .74); bul.w = new Ressort(t.width, 20, .8); } bul.x.va(x); bul.w.va(t.width); bul.y = y; bul.h = t.height; }
function suivant() { const h = A.h, e = JOUR.find(e => e.a <= h + .008 && e.b > h) || JOUR.find(e => e.a > h); return e ? { e, cur: e.a <= h + .008, d: e.a <= h + .008 ? e.b - h : e.a - h } : null; }
function textes() { const h = A.h, n = suivant(), k = hm(h) + Math.floor(h / 24); if (k === clef) return; clef = k; const j = Math.floor(h / 24), q = j < 0 ? 'Hier, ' : j > 0 ? 'Demain, ' : ''; $('quoi').textContent = n ? n.e.t : 'Journée libre'; $('quand').textContent = n ? n.cur ? `en cours, reste ${duree(n.d)}` : `${q}dans ${duree(n.d)}` : ''; $('ret').hidden = Math.abs(vise) < .03 && Math.abs(dec) < .03; $('cur').value = Math.round(dec * 60); $('cur').setAttribute('aria-valuetext', `${q}${hm(h)}. ${n ? n.e.t : ''}`); }

/* Un voile sous le texte, peint avant le verre : la barre garde sa transparence. */
function voile(M) { const g = M.prog(null, M.TETE + `in vec2 v;out vec4 o;uniform vec4 k;void main(){float a=k.x>.5?k.z*smoothstep(.44,.70,1.-v.y):k.z*(1.-smoothstep(.20,.50,k.y>.5?1.-v.x:v.x));o=vec4(vec3(.012,.013,.028)*a,a);}`), gl = M.gl;
  return { progs: [g], dessine() { const m = MQ.matches, d = SEC[Math.max(0, sec)].dataset.cote === 'd'; gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA); M.plein(g, null, u => gl.uniform4f(u.k, m ? 1 : 0, d ? 1 : 0, m ? .92 : d ? .66 : .84, 0)); gl.disable(gl.BLEND); } }; }

/* ---------- installer une scène : fondu, changement, entrée ---------- */
function montre(id) { no = id; voulu = ''; cv.classList.remove('la'); document.documentElement.dataset.vif = id; clef = ''; for (const k in FO) if (FO[k].la != null) { V.retire(FO[k]); delete FO[k]; } A.marques([]);
  X = M.montre(OrynScenes[id].fab); for (const [n, o] of X.formes?.() || []) FO[n] = V.forme({ ...o, la: 0, a: 0 }); X.menus?.(FO); X.duree = 1.9; onglets(id); mesure(); X.taille?.(); choisie(); }
function onglets(id) { [...$('onglets').children].forEach(b => b.setAttribute('aria-pressed', b.dataset.a === id)); mesure(); M?.reveille(900); }
function demande(id) { if (!M || id === (voulu || no)) return; voulu = id; onglets(id); cv.classList.remove('la'); cv.style.opacity = 0; clearTimeout(sortie); sortie = setTimeout(() => montre(id), no ? 230 : 0); }
function choisie() { const p = PAGE.choix, duo = sec === SEC.length - 1; if (duo && no) p.accueil = no; $('duo').textContent = `Essayer ${NOMS[no || 'boreale']} en ${{ chrome: 'Chrome', nuit: 'Nuit', rouge: 'Rouge' }[p.look]}`; PAGE.liens(); }
function look() { const l = PAGE.choix.look, p = PAL[l]; A.cle = l; A.pal = p.c.flatMap(hex); A.fonds = p.f.flatMap(hex); A.mat = p.m; A.matVerre = [...hex(p.v[0]), p.v[1], p.v[2]]; X?.ambiance?.(); M?.reveille(900); choisie(); }
function installe() { if (M || !window.OrynNoyau) return; const D = document.querySelector('[data-demo]').getAttribute('href').split('&')[0];
  $('lab').innerHTML = MODS.map(m => `<a class="m" href="${D}#${m.to}" aria-label="${m.n} : ouvrir dans la démonstration"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="${I[m.id]}"/></svg><span>${m.n}</span><b>${m.v.replace('°', '<u>°</u>')}</b></a>`).join(''); LAB.push(...$('lab').children); $('evs').innerHTML = '<p class="e"><b></b><span></span></p>'.repeat(4); EVS.push(...[...$('evs').children].map(e => ({ e, v: null, t: '', o: '0' }))); look();
  M = OrynNoyau(cv, { A, defile: true, veille: 9e3, actif: () => vis > .01 && !document.hidden, fixe: () => calme.matches, bouge: () => elan || lent || bul.x?.bouge || bul.w?.bouge || V?.bouge, taille: () => mesure(),
    avant(dt) { temps(dt); hf = page(pc) + dec; for (const k in FO) if (FO[k].la != null) FO[k].a = FO[k].la * vis; if (FO.barre && bul.x) { bul.x.pas(dt); bul.w.pas(dt); const v = Math.min(16, Math.abs(bul.x.v) * .02); Object.assign(FO.barre.bulle, { x: bul.x.x, y: bul.y, w: bul.w.x + v * 1.5, h: bul.h - v * .6, r: bul.h / 2 }); } penche(dt); X?.avant?.(dt); },
    apres() { textes(); X?.apresDom?.(); hf = null; }, pret: () => { cv.classList.add('la'); cv.style.opacity = vis; suivre(); }, perdu: () => { M = V = X = null; no = voulu = ''; for (const k in FO) delete FO[k]; LAB.length = EVS.length = 0; vis = 0; cv.classList.remove('la'); $('hud').classList.remove('on'); window.TEL?.pause(false); } });
  if (!M) return; V = OrynVerre(M, A); M.couches.push(voile(M), V); montre(SEC[Math.max(0, sec)].dataset.scene || 'revolution') /* on a pu descendre avant que tout soit prêt */; document.documentElement.classList.add('verre'); suivre(); }

/* ---------- où en est-on dans la page : le téléphone laisse la place, puis la reprend ---------- */
function suivre() { if (!raf) raf = requestAnimationFrame(image); }
function image(t) { raf = 0; const dt = Math.min(.05, der ? (t - der) / 1e3 : .016); der = t; const B = window.TEL; if (!B) return; const p = B.E.p, f = calme.matches ? 1 : 1 - Math.exp(-dt * 6.5), av = pc; pc += (p - pc) * f; if (Math.abs(p - pc) < .0004) pc = p;
  const i = Math.max(0, Math.min(SEC.length - 1, Math.round(pc) - deb)); if (i !== sec) { sec = i; if (dec) A.aller(0); const s = SEC[i].dataset.scene; if (s) demande(s); mesure(); X?.taille?.(); choisie(); }
  const la = cv.classList.contains('la'), v = no ? LIS(pc, deb - .40, deb - .20) * (1 - LIS(pc, fin + .24, fin + .50)) : 0;
  if (v !== vis) { const a = vis; vis = v; $('hud').style.opacity = LIS(v, .5, 1); $('hud').classList.toggle('on', v > .6); document.documentElement.classList.toggle('envif', v > .6); if (a <= .01 && v > .01) M?.reveille(600); } cv.style.opacity = la ? v : 0;
  const plein = v > .995 && la; if (B.pret() && !plein) B.E.pc = Math.abs(B.E.pc - pc) > .4 ? pc : B.E.pc; B.pause(plein);
  if (pc !== av) M?.reveille(120); if (pc !== p || vis > 0 && vis < 1 || vis > 0 && !la) suivre(); else der = 0; }
addEventListener('scroll', suivre, { passive: true }); addEventListener('resize', () => { mesure(); suivre(); }); addEventListener('oryn:look', look);
$('cur').addEventListener('input', e => { dec = vise = borne(e.target.value / 60); elan = lent = 0; bouge(); }); $('ret').onclick = () => A.aller(0);
addEventListener('pointerup', () => { main = false; }); addEventListener('pointercancel', () => { main = false; });
/* un onglet mène à sa section ; dans la dernière, il change l'accueil sur place */
const vers = e => scrollTo({ top: e.getBoundingClientRect().top + scrollY + Math.min(e.offsetHeight, innerHeight) / 2 - innerHeight / 2 + 1, behavior: calme.matches ? 'auto' : 'smooth' });
$('onglets').onclick = e => { const b = e.target.closest('button'); if (!b) return; if (sec === SEC.length - 1) demande(b.dataset.a); else vers($(b.dataset.a)); };
document.querySelectorAll('a[href="#revolution"]').forEach(a => a.addEventListener('click', e => { e.preventDefault(); vers($('revolution')); }));
addEventListener('pointerdown', e => { const m = e.target.closest?.('.m'), f = m ? FO['m' + LAB.indexOf(m)] : e.target.closest?.('#barre button') && FO.barre; if (V && f) { V.presse(f, e.clientX, e.clientY); M.reveille(500); } }, { passive: true }); for (const n of ['pointerup', 'pointercancel']) addEventListener(n, () => { V?.relache(); });
/* d'abord les téléphones, puis on prépare la première scène pendant que l'on lit le titre */
const pret = () => { if (!window.TEL || document.documentElement.classList.contains('sans3d')) return; if (!TEL.pret()) return void setTimeout(pret, 120); (document.fonts ? Promise.race([document.fonts.load('400 80px Michroma', '0123456789:'), new Promise(r => setTimeout(r, 1500))]) : Promise.resolve()).then(() => setTimeout(installe, 350)); };
addEventListener('load', pret);
}
