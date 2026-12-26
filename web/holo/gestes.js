/* LES GESTES DITS : ce que la main fait aux fenêtres, la voix le fait aussi. Et le menu, une fenêtre de grandes tuiles.
     « fenêtre suivante », « reviens à la carte », « agrandis », « ferme tout » ─► K.fenetres (fenetres.js, facultatif)
     « ouvre le menu » ─► OrynGenres.menu : chaque tuile dit une phrase, exactement comme si la personne l'avait dite
   Ces règles passent avant toutes les autres : elles ne prennent que des phrases sans ambiguïté. « Annule », « ferme-la », « reviens en arrière » et « la suite » gardent leur sens.
   Une tuile n'affiche que ce que l'app sait déjà : jamais une valeur devinée, jamais un appel au serveur pour décorer. */
window.OrynGestes = (app, K) => {
  'use strict';
  const outil = o => K.registre.ajoute(o), F = () => K.fenetres, L = () => F()?.liste() || [], la = () => L().find(w => w.courante), voix = /^(?:suivante|precedente|autre)$/;

  /* ================= LES FENÊTRES ================= */
  const ART = "(?:la |le |les |l'|ma |mon |mes |cette |ce |ces )?", QUOI = '(carte|plan|page(?: web| internet)?|site(?: web| internet)?|web|images?|photos?|videos?|menu|reponse|derniere fenetre|premiere fenetre|fenetre (?:de |du |des |d\'|de la |de l\')?.{2,30})', RX = s => new RegExp('^(?:' + s.replace(/ART/g, ART).replace(/QUOI/g, QUOI) + ')$');
  const VOIR = '(?:montre|montrer|montrez|affiche|afficher|affichez|remontre|remets|rouvre|fais voir)(?:-moi)?', RETOUR = '(?:reviens|revenir|revenez|retourne|retourner|retournez|repasse|bascule|passe|va|aller)', FERME = '(?:ferme|fermer|fermez|range|cache|masque|enleve|quitte)(?:-moi)?', GRAND = '(?:agrandis|agrandir|agrandissez|elargis|grossis)', PETIT = '(?:reduis|reduire|reduisez|retrecis|rapetisse)', PLEIN = '(?:en )?(?:plein ecran|grand)', DITE = /^fenetre (?:suivante|precedente|d'apres|d'avant)$/;
  const NOMS = { carte: 'carte', plan: 'carte', page: 'page web', site: 'page web', web: 'page web', image: 'image', photo: 'image', video: 'vidéo', menu: 'menu', reponse: 'réponse' }, nomme = q => NOMS[q.split(' ')[0].replace(/s$/, '')] || '';
  /* « la page web » : son genre d'abord, puis son titre */
  const trouve = q => q && L().length ? F().trouve(q) : null, ici = (sens, q) => trouve(q) ? { sens, quoi: q } : null, va = (sens, x) => ({ sens, ...x });
  /* « ferme la carte » sans aucune fenêtre : on le dit pour un nom que nous connaissons, sinon la phrase n'est pas pour nous */
  const ouDire = (sens, q) => ici(sens, q) || (F() && nomme(q) ? { sens, quoi: q } : null);
  outil({ nom: 'fenetre', perm: 'app', risque: 'lecture', ia: false, desc: 'Passe d’une fenêtre à l’autre, agrandit, réduit ou ferme une fenêtre',
    params: { type: 'object', properties: { sens: { type: 'string', enum: ['suivante', 'precedente', 'autre', 'aller', 'agrandir', 'reduire', 'fermer', 'fermer_tout', 'ensemble'], description: 'le geste' }, quoi: { type: 'string', description: 'la fenêtre visée', maxLength: 60 } }, required: ['sens'] },
    phrases: [
      [RX(`(?:(?:${RETOUR}|${VOIR}) (?:a |sur )?)?(?:la |une )?(?:fenetre (suivante|d'apres|precedente|d'avant)|(prochaine|autre) fenetre)`), m => va(m[2] ? m[2] === 'autre' ? 'autre' : 'suivante' : /^(?:s|d'ap)/.test(m[1]) ? 'suivante' : 'precedente')], [/^(?:change|changer|changez) de fenetre$/, () => va('autre')],
      [RX(`(?:(?:${VOIR}|vois) )?(?:toutes )?(?:les|mes|tes|vos) fenetres(?: ouvertes)?(?: d'un coup)?|(?:${VOIR} )?(?:la |une )?vue d'ensemble|quelles fenetres sont ouvertes`), () => va('ensemble')],
      [RX(`${FERME} (?:tout(?: ca| cela)?|(?:toutes )?(?:les|mes) fenetres|tout ce qui est ouvert)`), () => va('fermer_tout')], [RX(`${FERME} ART(?:fenetre|ca|cela)|(?:ferme|fermer|fermez)`), () => va('fermer')], [RX(`${FERME} ARTQUOI`), m => ouDire('fermer', m[1])],
      [RX(`(?:quitte|quitter|sors|sortir|enleve) (?:du |le )?plein ecran|(?:remets|remettre|reviens|revenir) (?:en petit|a la taille normale)|${PETIT}(?:-la|-le)?(?: ART(?:fenetre|ca))?`), () => va('reduire')], [RX(`${PETIT} ARTQUOI`), m => ici('reduire', m[1])],
      [RX(`(?:${GRAND}(?:-la|-le)?(?: ART(?:fenetre|ca))?|(?:mets|mettre|passe|passer|affiche|afficher)(?:-la|-le|-moi)?(?: ART(?:fenetre|ca))? ${PLEIN}|(?:en )?plein ecran|en grand)`), () => va('agrandir')], [RX(`(?:${GRAND} ARTQUOI|(?:mets|mettre|passe|passer|affiche|afficher|montre|montrer)(?:-moi)? ARTQUOI ${PLEIN})`), m => ici('agrandir', m[1] || m[2])],
      /* « montre la carte » : celle qui est ouverte, sinon la phrase continue vers les cartes. « Reviens à la carte » ne peut parler que d'une fenêtre, « va sur le web » non */
      [RX(`${VOIR} ARTQUOI`), m => DITE.test(m[1]) ? null : ici('aller', m[1])], [RX(`${RETOUR} (?:a |au |aux |sur |vers )?ART(.{3,40})`), m => /arriere/.test(m[1]) || /^menu\b/.test(m[1]) && !trouve('menu') ? null : /^(?:passe|va|aller)/.test(m[0]) ? new RegExp(`^${QUOI}$`).test(m[1]) ? ici('aller', m[1]) : null : ouDire('aller', m[1])],
    ],
    run({ sens, quoi }) {
      const f = F(), dit = (d, ok = true) => ({ ok, dit: d, bref: 1, fenetre: 1, prive: 1 }) /* un titre vient d'un site ou d'un mail : il se dit, et ne part jamais à l'IA */, aucune = dit('Aucune fenêtre n’est ouverte{M}.', false); if (!L().length) return aucune; const id = quoi ? trouve(quoi) : null; if (quoi && !id) { const n = nomme(quoi); return dit(n ? `Je n’ai pas de ${n} ouverte{M}.`.replace('de image', 'd’image').replace('menu ouverte', 'menu ouvert') : `Je ne vois pas cette fenêtre{M}.`, false); }
      const titre = () => `${la()?.titre || 'Voici'}{M}.`;
      if (sens === 'fermer_tout') { f.fermeTout(); return dit('Tout est fermé{M}.'); } if (sens === 'ensemble') { f.ensemble(true); const n = L().length; return dit(n > 1 ? `Vos ${n} fenêtres{M}.` : 'Votre seule fenêtre{M}.'); }
      if (sens === 'fermer') { f.ferme(id || la()?.id); return dit(L().length ? `C’est fermé{M}. ${la()?.titre || ''}${la()?.titre ? '.' : ''}`.trim() : 'C’est fermé{M}.'); }
      if (sens === 'agrandir' || sens === 'reduire') { if (id) f.va(id); f.agrandit(sens === 'agrandir'); return dit('Voilà{M}.'); }
      const r = sens === 'aller' ? f.va(id) : sens === 'precedente' ? f.va(-1) : f.va(1) || (sens === 'autre' ? f.va(-1) : null); return r ? dit(titre()) : dit(L().length < 2 ? 'C’est la seule fenêtre ouverte{M}.' : sens === 'precedente' ? 'C’est la première{M}.' : 'C’est la dernière{M}.', false);
    } });

  /* ================= LE MENU ================= */
  outil({ nom: 'menu', perm: 'app', risque: 'lecture', ia: false, desc: 'Ouvre le menu de l’assistant', params: { type: 'object', properties: {} }, phrases: [[/^(?:(?:ouvre|ouvrir|ouvrez|affiche|afficher|affichez|montre|montrer|fais voir|reviens|retourne|va|donne)(?:-moi)? )?(?:au |le |ton |votre |mon )?menu(?: principal)?$/, () => ({})]],
    run: () => ({ dit: 'Que puis-je faire{M} ?', bref: 1, attend: 1, vue: { k: 'menu', titre: 'Menu', l: [] } }) });
  /* la tuile « Web » : il faut encore dire lequel. La réponse redevient une phrase ordinaire */
  outil({ nom: 'site_demander', perm: 'web', risque: 'lecture', ia: false, desc: 'Demande quel site ouvrir', params: { type: 'object', properties: { site: { type: 'string', description: 'nom ou adresse du site', maxLength: 200 } } },
    phrases: [[/^(?:ouvre|ouvrir|ouvrez|montre|affiche|va sur)(?:-moi)? un (?:autre )?site(?: web| internet)?$/, () => ({ demande: 'Quel site{M} ?', suite: s => { const t = s.replace(/^(?:ouvre|va sur|le site|sur) /i, '').trim(); return t ? { site: t } : null; } })]],
    async run({ site }) { if (!site) return { ok: false, dit: 'Quel site{M} ? Dites par exemple « ouvre Wikipédia ».' }; const x = K.comprend('ouvre ' + site); return x && /^web_/.test(x.nom) ? K.execute(x.nom, x.args) : { ok: false, dit: `Je ne connais pas le site « ${site} »{M}. Donnez-moi son adresse, ou dites « cherche ${site} ».` }; } });

  const ouvert = d => K.perm.droit(d) !== 'non';
  function journee() {
    if (!ouvert('agenda') || app.calEtat() !== 'ok') return ''; const n = app.maintenant(), E = app.connus(), J = E.filter(e => !e.allDay && new Date(e.end) > n && app.ymd(new Date(e.start)) === app.ymd(n)).sort((a, b) => new Date(a.start) - new Date(b.start)), e = J[0];
    return e ? new Date(e.start) <= n ? `${e.title}, jusqu’à ${app.hm(new Date(e.end))}` : `${app.hm(new Date(e.start))}, ${e.title}` : E.length ? 'Plus rien de prévu aujourd’hui' : '';
  }
  /* [icône, nom, ce qu'on en sait à cet instant, ce qu'elle fait, la phrase] : sans valeur connue, la tuile dit seulement ce qu'elle fait */
  const TUILES = () => { const n = ouvert('taches') ? app.taches().filter(t => !t.done).length : 0, w = app.meteoVue?.(), m = ouvert('mails') ? app.nonLus() : 0, v = app.ville(), f = app.focus.encours(); return [
    ['cal', 'Ma journée', journee(), 'Rendez-vous, tâches et mails', 'résume ma journée'],
    [w?.icone || 'cloud', 'Météo', w ? `${Math.round(w.t)}°, ${w.ciel.toLowerCase()}` : '', 'Prévisions', 'quel temps fait-il ?'],
    ['mail', 'Mails', m ? `${m} non lu${m > 1 ? 's' : ''}` : '', 'Les derniers reçus', 'mes mails'],
    ['check', 'Tâches', n ? `${n} à faire` : '', 'Votre liste', 'mes tâches'],
    ['boussole', 'Carte', v || '', 'Lieux et trajets', 'ouvre la carte'],
    ['globe', 'Web', '', 'Ouvrir un site', 'ouvre un site'],
    ['camera', 'Images', '', 'Chercher des photos', 'montre-moi des images'],
    ['home', 'Maison', ouvert('maison') ? K.foyer?.resume() || '' : '', 'Vos appareils', 'état de la maison'],
    ['timer', 'Focus', f ? 'Session en cours' : '', 'Se concentrer', f ? 'ouvre le focus' : 'lance un focus']]; };
  const CSS = `.v-menu{container-type:size}.mn{box-sizing:border-box;display:grid;grid-template-columns:repeat(2,minmax(0,1fr));grid-auto-rows:minmax(64px,1fr);gap:8px;height:100%;max-height:560px;margin:auto 0;padding:4px 12px 12px;overflow:auto;overscroll-behavior:contain;scrollbar-width:none;touch-action:pan-y}
.mn button{display:flex;align-items:center;gap:12px;min-width:0;min-height:64px;padding:8px 14px;border:0;border-radius:20px;background:rgba(255,255,255,.065);box-shadow:inset 0 0 0 1px rgba(255,255,255,.08);color:var(--ink);font:400 15px/1.3 var(--body);text-align:left;cursor:pointer;-webkit-tap-highlight-color:transparent;transition:transform .16s cubic-bezier(.2,.8,.2,1)}
.mn button:active{transform:scale(.97)}.mn button:focus-visible{outline:2px solid var(--ink);outline-offset:2px}.mn .i{flex:none;width:23px;height:23px;color:var(--ink)}.mn span{min-width:0;flex:1}.mn b{display:block;font:600 16px/1.3 var(--body);overflow-wrap:anywhere}
.mn small{display:-webkit-box;-webkit-box-orient:vertical;-webkit-line-clamp:2;overflow:hidden;font-size:13.5px;line-height:1.3;color:var(--dim)}.mn .su small{color:color-mix(in srgb,var(--ink) 92%,transparent)}
.mn button:first-child{grid-column:1/-1;background:rgba(255,255,255,.12)}.mn button:first-child small{-webkit-line-clamp:1}@media (hover:hover){.mn button:hover{background:rgba(255,255,255,.15)}}
.mn button:last-child:nth-child(2n){grid-column:1/-1}
.mn.neuf button{animation:mnv .42s cubic-bezier(.2,.85,.25,1) both;animation-delay:calc(var(--r)*28ms)}@keyframes mnv{from{opacity:0;transform:translateY(12px) scale(.97)}}
@container (min-width:560px){.mn{gap:12px;padding:6px 18px 18px;max-height:none;grid-template-rows:minmax(84px,.7fr)}.mn button{gap:18px;padding:12px 24px;border-radius:24px}.mn b{font-size:18px}.mn small{font-size:14.5px}.mn .i{width:27px;height:27px}}
@container (min-width:900px){.mn{grid-template-columns:repeat(4,minmax(0,1fr))}.mn button:not(:first-child){flex-direction:column;align-items:flex-start;justify-content:space-between;padding:24px}.mn button:not(:first-child) span{flex:none;width:100%}.mn button:last-child:nth-child(2n){grid-column:auto}.mn button:last-child:nth-child(4n){grid-column:span 2}}
@media (prefers-reduced-motion:reduce){.mn.neuf button{animation:none}.mn button{transition:none}}`;
  (window.OrynGenres = window.OrynGenres || {}).menu = { icone: 'dots', garde: true, plein: true, sujet: () => 'menu', mots: /^menu$/,
    monte(el, v, ctx) {
      if (!document.getElementById('mnCss')) { const s = document.createElement('style'); s.id = 'mnCss'; s.textContent = CSS; document.head.append(s); }
      const { esc, ic } = ctx; let fins = [], tic = 0, der = '';
      /* une tuile dont la phrase ne serait pas comprise n'est pas proposée (images : seulement si leur fenêtre est là) */
      const T = TUILES().map(t => t[4]).filter(p => K.comprend(p)), nu = document.createElement('div'); nu.className = 'mn' + (app.ui.calme() ? '' : ' neuf'); nu.setAttribute('role', 'group'); nu.setAttribute('aria-label', 'Menu'); el.append(nu);
      /* seules les valeurs qui ont changé sont réécrites : rien ne clignote, et le doigt garde sa tuile */
      const peint = () => { const L = TUILES().filter(t => T.includes(t[4]) || t[1] === 'Focus'), cle = JSON.stringify(L); if (cle === der) return; der = cle;
        L.forEach(([i, n, val, quoi, phrase], k) => { let b = nu.children[k]; if (!b) { b = document.createElement('button'); b.type = 'button'; b.style.setProperty('--r', k); nu.append(b); } const h = `${ic(i)}<span><b>${esc(n)}</b><small>${esc(val || quoi)}</small></span>`; if (b.dataset.h !== h) { b.dataset.h = h; b.innerHTML = h; } b.dataset.dit = phrase; b.classList.toggle('su', !!val); }); };
      const touche = e => { const b = e.target.closest('[data-dit]'); if (b) ctx.dit(b.dataset.dit); }, dort = () => { fins.forEach(f => f()); fins = []; clearInterval(tic); tic = 0; };
      nu.addEventListener('click', touche); peint(); setTimeout(() => nu.classList.remove('neuf'), 900);
      return { montre() { dort(); peint(); fins = ['foyer', 'journal'].map(k => K.bus.sur(k, peint)); tic = setInterval(peint, 6e4); }, cache: dort, retire() { dort(); nu.removeEventListener('click', touche); nu.remove(); } };
    } };
};
