/* L'ATELIER DE LA MAISON : créer et modifier une routine (des actions, et ce qui les lance) ou un réveil de l'enceinte.
   Chargé au premier besoin par maison.js. Ce que chaque appareil sait faire vient de GET /api/maison/atelier : rien n'est écrit ici, et le PC de la maison revérifie tout.
   window.OrynMaisonAtelier(app) → { routine(R, id), reveil(R, id) } ; R : l'atelier reçu ; app : { esc, dessin, toast, feuille, fermer, confirmer, envoie(ordre) → vrai si c'est passé, reveils() } */
window.OrynMaisonAtelier = app => {
  'use strict';
  const { esc, dessin } = app, copie = o => JSON.parse(JSON.stringify(o)), neuf = p => p + '-' + Date.now().toString(36) + Math.random().toString(36).slice(2, 5), J = ['L', 'M', 'M', 'J', 'V', 'S', 'D'], JL = ['lundi', 'mardi', 'mercredi', 'jeudi', 'vendredi', 'samedi', 'dimanche'];
  const PICTOS = { etoile: 'Étoile', film: 'Film', note: 'Musique', soleil: 'Soleil', lune: 'Lune', porte: 'Porte', table: 'Table', ordi: 'Ordinateur', tv: 'Télé', coeur: 'Cœur', muet: 'Silence', arret: 'Arrêt' };
  const opt = (L, v) => L.map(([k, n]) => `<option value="${esc(k)}"${String(k) === String(v) ? ' selected' : ''}>${esc(n)}</option>`).join('');
  const jours = (L, i = '') => `<div class="ma-j" role="group" aria-label="Jours">${J.map((j, k) => `<button type="button" data-jr="${k}" data-i="${i}" aria-pressed="${L.includes(k)}" aria-label="${JL[k]}">${j}</button>`).join('')}</div>`;
  const dire = L => ({ '0,1,2,3,4,5,6': 'Tous les jours', '0,1,2,3,4': 'En semaine', '5,6': 'Le week-end' })[[...L].sort().join()] || [...L].sort().map(k => JL[k]).join(', ').replace(/^./, c => c.toUpperCase());

  /* ---------- une routine ---------- */
  const TYPES = [['heure', 'À une heure précise'], ['arrivee', 'Quand quelqu’un rentre'], ['depart', 'Quand tout le monde est parti']];
  /* des départs tout prêts : seules restent les actions que les appareils d'ici savent faire */
  function modeles(R) {
    const pc = R.appareils.find(a => a.actions.allumer && a.actions.lancer)?.id, jeu = pc && R.appareils.find(a => a.id === pc).actions.lancer.choix[0]?.[0], e = (appareil, action, valeur) => ({ appareil, action, ...(valeur === undefined ? {} : { valeur }) }), h = (heure, L) => [{ type: 'heure', heure, jours: L }];
    const L = [['Soirée jeu', 'ordi', 'Le PC s’allume, ton jeu se lance, la télé s’éteint', [...(pc ? [e(pc, 'allumer'), ...(jeu ? [e(pc, 'lancer', jeu)] : [])] : []), e('tv', 'eteindre'), e('google', 'arret')]],
      ['Au lit', 'lune', 'La musique baisse, puis tout s’éteint après 30 minutes', [e('google', 'volume', 15), e('tv', 'volume', 8), e('maison', 'attendre', 30), e('tv', 'eteindre'), e('google', 'arret')], h('23:00', [0, 1, 2, 3, 6])],
      ['Je pars', 'porte', 'Tout s’éteint quand il n’y a plus personne', [e('tv', 'eteindre'), e('player', 'eteindre'), e('google', 'arret'), ...(pc ? [e(pc, 'eteindre')] : [])], R.personnes ? [{ type: 'depart' }] : []],
      ['Retour à la maison', 'coeur', 'La radio t’accueille', [e('google', 'volume', 25), e('google', 'radio', 'fip')], R.personnes ? [{ type: 'arrivee', entre: { de: '16:00', a: '21:00' } }] : []]];
    return L.map(([nom, picto, dit, etapes, quand = []]) => ({ nom, picto, dit, etapes: etapes.filter(x => R.appareils.find(a => a.id === x.appareil)?.actions[x.action]), quand })).filter(m => !R.routines.some(r => r.nom === m.nom) && m.etapes.filter(x => x.appareil !== 'maison').length > 1 && m.etapes.at(-1).appareil !== 'maison');
  }
  function choisir(R) {
    const M = modeles(R);
    app.feuille('Nouvelle routine', `<p class="dim" style="margin:0">Une routine enchaîne plusieurs actions, à la main ou toute seule.</p><div class="ma-m"><button data-m="-1">${dessin('plus')}<span><b>Partir de zéro</b><small>Tu choisis chaque action</small></span></button>${M.map((m, i) => `<button data-m="${i}">${dessin(m.picto)}<span><b>${esc(m.nom)}</b><small>${esc(m.dit)}</small></span></button>`).join('')}</div>`, s => {
      s.addEventListener('click', function f(ev) { const b = ev.target.closest('[data-m]'); if (!b) return; s.removeEventListener('click', f); const m = M[+b.dataset.m]; editer(R, { id: neuf('r'), nom: m?.nom || '', picto: m?.picto || 'etoile', etapes: m?.etapes || [], declencheurs: (m?.quand || []).map(quand => ({ id: neuf('d'), actif: true, quand })) }, true); });
    });
  }
  const acte = (R, e) => R.appareils.find(a => a.id === e.appareil)?.actions[e.action];
  function defaut(a) { return !a || a.genre === 'aucun' ? undefined : a.genre === 'entier' ? Math.max(a.mini || 0, Math.min(a.maxi ?? 100, a.maxi === 180 ? 10 : 20)) : a.genre === 'booleen' ? true : a.genre === 'choix' ? a.choix[0]?.[0] ?? '' : ''; }
  function valeur(R, e, i) {
    const a = acte(R, e), nom = esc(a?.nom || ''); if (!a || a.genre === 'aucun') return '';
    if (a.genre === 'entier') return e.appareil === 'maison' ? `<div class="ma-v"><input type="number" inputmode="numeric" min="1" max="180" value="${+e.valeur}" data-v="${i}" aria-label="Minutes"><span>minutes, puis la suite</span></div>` : `<div class="foy-v"><input type="range" min="${a.mini || 0}" max="${a.maxi ?? 100}" value="${+e.valeur}" data-v="${i}" aria-label="${nom}"><output>${+e.valeur}</output></div>`;
    if (a.genre === 'booleen') return `<select data-v="${i}" aria-label="${nom}">${opt([['true', 'Oui'], ['false', 'Non']], e.valeur)}</select>`;
    if (a.genre === 'choix') return a.choix.length ? `<select data-v="${i}" aria-label="${nom}">${a.choix.some(c => c[0] === e.valeur) ? '' : `<option value="${esc(e.valeur)}" selected>Choix actuel</option>`}${opt(a.choix, e.valeur)}</select>` : '<p class="dim foy-vd">Ouvre une fois « Jeux et applis » sur la carte de cet ordinateur pour remplir la liste.</p>';
    return `<input data-v="${i}" maxlength="160" value="${esc(e.valeur || '')}" placeholder="${e.action === 'site' ? 'youtube.com' : 'Ce qu’il faut dire'}" aria-label="${nom}">`;
  }
  function editer(R, r, nouvelle) {
    r = copie(r); const app2 = R.appareils.filter(a => a.id !== 'maison' && Object.keys(a.actions).length), suivis = R.appareils.filter(a => a.id !== 'maison' && a.id !== 'pc' && (a.actions.allumer || a.id === 'google')).map(a => [a.id, a.id === 'google' ? 'Quand la musique change' : `Quand ${a.nom} s’allume ou s’éteint`]);
    const quand = (d, i) => { const q = d.quand, etat = !['heure', 'arrivee', 'depart', 'nouveau'].includes(q.type);
      return `<div class="ma-b"><div class="ma-l"><select data-q="${i}" aria-label="Déclencheur">${opt([...TYPES, ...suivis, ...(q.type === 'nouveau' ? [['nouveau', 'Quand un appareil inconnu arrive']] : [])], q.type)}</select><button type="button" class="btn ic ghost" data-qx="${i}" aria-label="Retirer ce déclencheur">${dessin('sortir')}</button></div>${q.type === 'heure' ? `<input type="time" required value="${esc(q.heure)}" data-qh="${i}" aria-label="Heure">${jours(q.jours, i)}` : `${etat ? `<select data-qe="${i}" aria-label="État">${opt(q.type === 'google' ? [['allumee', 'Elle démarre'], ['eteinte', 'Elle s’arrête']] : [['allumee', 'Il s’allume'], ['eteinte', 'Il s’éteint']], q.etat)}</select>` : ''}<label class="li"><span class="t">Seulement à certaines heures</span><input type="checkbox" class="tgl" data-qp="${i}"${q.entre ? ' checked' : ''}></label>${q.entre ? `<div class="ma-l"><input type="time" value="${esc(q.entre.de)}" data-qd="${i}" aria-label="À partir de"><span class="dim">à</span><input type="time" value="${esc(q.entre.a)}" data-qa="${i}" aria-label="Jusqu’à"></div>` : ''}${/^(?:arrivee|depart)$/.test(q.type) && !R.personnes ? '<p class="dim foy-vd">Pour l’instant, la maison ne sait pas quels téléphones suivre : ils se choisissent dans Oryn Maison, Réglages.</p>' : ''}`}</div>`; };
    const HAUT = i => `<button type="button" class="btn ic ghost" data-haut="${i}" aria-label="Monter l’action ${i + 1}">${dessin('haut')}</button>`;
    const etape = (e, i) => { const A = R.appareils.find(a => a.id === e.appareil), t = e.appareil === 'maison'; return `<div class="ma-b"><div class="ma-l"><i class="ma-n">${t ? dessin('temps') : i + 1}</i>${t ? '<b class="ma-t">Attendre</b>' : `<select data-a="${i}" aria-label="Appareil, action ${i + 1}">${A ? '' : '<option selected disabled>Appareil retiré</option>'}${opt(app2.map(a => [a.id, a.nom]), e.appareil)}</select>`}${t && i ? HAUT(i) : ''}<button type="button" class="btn ic ghost" data-x="${i}" aria-label="Retirer l’action ${i + 1}">${dessin('sortir')}</button></div>${t || !A ? '' : `<div class="ma-l"><select data-ac="${i}" aria-label="Action ${i + 1}">${opt(Object.entries(A.actions).map(([k, a]) => [k, a.nom]), e.action)}</select>${i ? HAUT(i) : ''}</div>`}${valeur(R, e, i)}</div>`; };
    const corps = () => `<label class="f">Nom<input data-nom maxlength="40" value="${esc(r.nom)}" placeholder="Soirée jeu"></label><div class="ma-p" role="group" aria-label="Dessin">${Object.entries(PICTOS).map(([k, n]) => `<button type="button" data-p="${k}" aria-pressed="${r.picto === k}" aria-label="${n}">${dessin(k)}</button>`).join('')}</div>
      <h4>Actions</h4>${r.etapes.map(etape).join('') || '<p class="dim foy-vd">Ajoute ce que la routine doit faire. Les appareils différents partent en même temps.</p>'}<div class="row"><button type="button" class="btn" data-plus>${dessin('plus')}Une action</button>${r.etapes.length ? `<button type="button" class="btn ghost" data-pause>${dessin('temps')}Une attente</button>` : ''}</div>
      <h4>Se lance toute seule</h4>${r.declencheurs.map(quand).join('') || '<p class="dim foy-vd">Non : tu la lances d’ici, ou en le demandant à Virgile.</p>'}${r.declencheurs.length < 4 ? `<div class="row"><button type="button" class="btn" data-qplus>${dessin('prog')}Un déclencheur</button></div>` : ''}
      <div class="ma-f">${nouvelle ? '' : `<button type="button" class="btn ghost" data-suppr>Supprimer</button>`}<button type="button" class="btn" data-essai>Enregistrer et essayer</button><button type="button" class="btn pri" data-ok>Enregistrer</button></div>`;
    app.feuille(nouvelle ? 'Nouvelle routine' : 'Modifier la routine', '<div class="ma" data-ma></div>', s => {
      const z = s.querySelector('[data-ma]'), T = s, peint = () => { const y = T.scrollTop, k = document.activeElement?.closest?.('[data-ma]') && [...(document.activeElement.attributes || [])].find(a => /^data-/.test(a.name)); z.innerHTML = corps(); T.scrollTop = y; if (k) z.querySelector(`[${k.name}="${k.value}"]`)?.focus({ preventScroll: true }); };
      const garde = async essai => {
        r.nom = r.nom.trim(); if (!r.nom) { app.toast('Donne un nom à la routine'); return z.querySelector('[data-nom]').focus(); } if (!r.etapes.length) return app.toast('Ajoute au moins une action');
        const vide = r.etapes.findIndex(e => { const a = acte(R, e); return !a || a.genre === 'texte' && !String(e.valeur || '').trim() || a.genre === 'choix' && !e.valeur; }); if (vide >= 0) return app.toast(`Complète l’action ${vide + 1}`); if (r.etapes.at(-1).appareil === 'maison') return app.toast('Ajoute une action après la dernière attente');
        const nul = r.declencheurs.find(d => d.quand.type === 'heure' && (!d.quand.jours.length || !d.quand.heure)); if (nul) return app.toast('Choisis une heure et au moins un jour');
        for (const b of z.querySelectorAll('.ma-f button')) b.disabled = true;
        if (await app.envoie({ routine: r })) { app.fermer(); if (essai) app.envoie({ scene: r.id }); } else for (const b of z.querySelectorAll('.ma-f button')) b.disabled = false;
      };
      peint(); s.scrollTop = 0; if (r.nom) s.querySelector('h3')?.focus({ preventScroll: true });   /* un nom déjà prêt : pas de clavier d'emblée */
      z.addEventListener('click', ev => {
        const b = ev.target.closest('button'); if (!b) return; const d = b.dataset, i = +(d.i || 0);
        if ('p' in d) r.picto = d.p; else if ('plus' in d) { const a = app2[0], [k, x] = Object.entries(a.actions)[0], v = defaut(x); r.etapes.push({ appareil: a.id, action: k, ...(v === undefined ? {} : { valeur: v }) }); }
        else if ('pause' in d) r.etapes.push({ appareil: 'maison', action: 'attendre', valeur: 10 }); else if ('x' in d) r.etapes.splice(+d.x, 1); else if ('haut' in d) r.etapes.splice(+d.haut - 1, 0, r.etapes.splice(+d.haut, 1)[0]);
        else if ('qplus' in d) r.declencheurs.push({ id: neuf('d'), actif: true, quand: { type: 'heure', heure: '08:00', jours: [0, 1, 2, 3, 4] } }); else if ('qx' in d) r.declencheurs.splice(+d.qx, 1);
        else if ('jr' in d) { const q = r.declencheurs[i].quand, n = +d.jr; q.jours = q.jours.includes(n) ? q.jours.filter(x => x !== n) : [...q.jours, n].sort(); b.setAttribute('aria-pressed', q.jours.includes(n)); return; }
        else if ('ok' in d) return garde(); else if ('essai' in d) return garde(true); else if ('suppr' in d) return app.confirmer(`Supprimer la routine « ${r.nom} » ?`, 'Supprimer', () => app.envoie({ supprimer_routine: r.id })); else return;
        peint();
      });
      z.addEventListener('input', ev => { const t = ev.target, d = t.dataset; if ('nom' in d) r.nom = t.value; else if ('v' in d && t.tagName === 'INPUT') { const e = r.etapes[+d.v]; e.valeur = t.type === 'range' || t.type === 'number' ? +t.value : t.value; if (t.type === 'range') t.nextElementSibling.textContent = t.value; } });
      z.addEventListener('change', ev => {
        const t = ev.target, d = t.dataset, D = k => r.declencheurs[+d[k]];
        if ('a' in d) { const a = R.appareils.find(x => x.id === t.value), e = r.etapes[+d.a], k = a.actions[e.action] ? e.action : Object.keys(a.actions)[0], v = a.actions[e.action] && a.actions[k].genre !== 'choix' ? e.valeur : defaut(a.actions[k]); r.etapes[+d.a] = { appareil: a.id, action: k, ...(v === undefined ? {} : { valeur: v }) }; }
        else if ('ac' in d) { const e = r.etapes[+d.ac], v = defaut(R.appareils.find(x => x.id === e.appareil).actions[t.value]); r.etapes[+d.ac] = { appareil: e.appareil, action: t.value, ...(v === undefined ? {} : { valeur: v }) }; }
        else if ('v' in d && t.tagName === 'SELECT') { r.etapes[+d.v].valeur = acte(R, r.etapes[+d.v]).genre === 'booleen' ? t.value === 'true' : t.value; return; } else if ('v' in d && t.type === 'number') { t.value = r.etapes[+d.v].valeur = Math.max(1, Math.min(180, Math.round(+t.value) || 1)); return; } /* sans redessiner : le bouton qu'on touche au même instant doit rester en place */
        else if ('q' in d) { const k = t.value; D('q').quand = k === 'heure' ? { type: k, heure: '08:00', jours: [0, 1, 2, 3, 4] } : /^(?:arrivee|depart|nouveau)$/.test(k) ? { type: k } : { type: k, etat: 'allumee' }; }
        else if ('qh' in d) { D('qh').quand.heure = t.value; return; } else if ('qe' in d) { D('qe').quand.etat = t.value; return; } else if ('qp' in d) { const q = D('qp').quand; if (t.checked) q.entre = { de: '18:00', a: '23:00' }; else delete q.entre; } else if ('qd' in d) { D('qd').quand.entre.de = t.value; return; } else if ('qa' in d) { D('qa').quand.entre.a = t.value; return; } else return;
        peint();
      });
    });
  }

  /* ---------- un réveil ---------- */
  const MONTEE = [[0, 'Tout de suite au volume choisi'], [30, 'En 30 secondes'], [60, 'En une minute'], [300, 'En 5 minutes'], [600, 'En 10 minutes']];
  function editerReveil(R, r, neuf1) {
    r = copie(r); const S = R.sons, g = (k, n) => `<optgroup label="${n}">${opt(S.filter(x => x[0].startsWith(k)), r.son)}</optgroup>`, fois = () => { if (r.jours.length) return dire(r.jours); const [h, m] = (r.heure || '07:30').split(':'), d = new Date(); d.setHours(+h, +m, 0, 0); return `Une seule fois, ${d > new Date() ? 'aujourd’hui' : 'demain'}`; };
    app.feuille(neuf1 ? 'Nouveau réveil' : 'Modifier le réveil', `<div class="ma"><input type="time" class="ma-h" required value="${esc(r.heure)}" data-r="heure" aria-label="Heure du réveil"><div data-jj>${jours(r.jours)}</div><p class="dim foy-vd" data-fois>${fois()}</p>
      <label class="f">Son<select data-r="son">${g('son:', 'Sonneries')}${g('radio:', 'Radios')}</select></label>
      <label class="f">Volume<span class="foy-v"><input type="range" min="5" max="100" value="${+r.volume}" data-r="volume"><output>${+r.volume}</output></span></label><label class="f">Il monte<select data-r="montee">${opt(MONTEE, r.montee)}</select></label>
      ${R.parle ? `<label class="li"><span class="t">Dire l’heure et le jour<small>Une fois le son monté</small></span><input type="checkbox" class="tgl" data-r="dire"${r.dire ? ' checked' : ''}></label><label class="f" data-ph${r.dire ? '' : ' hidden'}>Et ajouter<input data-r="phrase" maxlength="160" value="${esc(r.phrase || '')}" placeholder="N’oublie pas ton sac de sport."></label>` : ''}
      <label class="f">Quand je l’arrête<select data-r="routine">${opt([['', 'Ne rien lancer'], ...R.routines.map(x => [x.id, `Lancer « ${x.nom} »`])], r.routine || '')}</select></label><label class="f">Nom<input data-r="nom" maxlength="40" value="${esc(r.nom || '')}" placeholder="Réveil"></label>
      <div class="ma-f">${neuf1 ? '' : '<button type="button" class="btn ghost" data-suppr>Supprimer</button>'}<button type="button" class="btn pri" data-ok>Enregistrer</button></div></div>`, s => {
      s.scrollTop = 0; s.querySelector('h3')?.focus({ preventScroll: true }); const z = s.querySelector('.ma'), Q = q => z.querySelector(q), maj = () => { Q('[data-fois]').textContent = fois(); };
      z.addEventListener('input', ev => { const t = ev.target, k = t.dataset.r; if (!k) return; r[k] = t.type === 'checkbox' ? t.checked : t.type === 'range' || k === 'montee' ? +t.value : t.value; if (t.type === 'range') t.nextElementSibling.textContent = t.value; if (k === 'heure') { r.date = null; maj(); } if (k === 'dire') Q('[data-ph]').hidden = !t.checked; });
      z.addEventListener('click', async ev => {
        const b = ev.target.closest('button'); if (!b) return; const d = b.dataset;
        if ('jr' in d) { const n = +d.jr; r.jours = r.jours.includes(n) ? r.jours.filter(x => x !== n) : [...r.jours, n].sort(); b.setAttribute('aria-pressed', r.jours.includes(n)); r.date = null; return maj(); }
        if ('suppr' in d) return app.confirmer(`Supprimer le réveil de ${r.heure} ?`, 'Supprimer', () => app.envoie({ supprimer_reveil: r.id }));
        if (!('ok' in d)) return; if (!r.heure) return app.toast('Choisis une heure'); b.disabled = true; const { prochain, ...o } = r; if (await app.envoie({ reveil: { ...o, actif: true, routine: r.routine || null } })) { app.fermer(); app.toast(`Réveil réglé : ${fois().toLowerCase()} à ${r.heure}`); } else b.disabled = false;
      });
    });
  }
  return {
    dire, routine: (R, id) => { const r = R.routines.find(x => x.id === id); return r ? editer(R, r) : choisir(R); },
    reveil: (R, id, plus) => { const r = app.reveils().find(x => x.id === id); editerReveil(R, r || { id: neuf('w'), nom: '', heure: '07:30', jours: [], son: 'son:aube', volume: 35, montee: 60, dire: false, phrase: '', routine: null, ...plus }, !r); }
  };
};
