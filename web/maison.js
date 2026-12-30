/* LA MAISON CONNECTÉE : en haut de la rubrique Maison, les scènes et les appareils de chez toi, commandés par le PC de la maison (Oryn Maison).
   L'état est demandé toutes les trois secondes, seulement tant que cet écran est ouvert ; rien n'est gardé sur l'appareil.
   Les routines et les réveils se modifient dans maison-atelier.js, tout ce qu'on demande à l'enceinte est dans maison-enceinte.js : chargés au premier besoin.
   window.OrynMaison(hote, app) → { rend(), relier(empreinte), ouvre(quoi) } ; app : ce que la page prête (api, esc, ic, toast, feuilles…). */
window.OrynMaison = (hote, app) => {
  'use strict';
  const { api, esc, ic, toast, DEMO } = app, CADENCE = 3000;
  const P = { film: '<rect x="3" y="5" width="18" height="14" rx="3"/><path d="M8 5v14M16 5v14M3 12h18"/>', note: '<path d="M9 18V6l10-2v12"/><circle cx="6.5" cy="18" r="2.5"/><circle cx="16.5" cy="16" r="2.5"/>', muet: '<path d="M4 10v4h4l5 4V6l-5 4zM17 10l4 4M21 10l-4 4"/>', table: '<path d="M7 3v7a2 2 0 0 0 4 0V3M9 12v9M17 3c-2 2-2.500 5-2 9h2zM17 12v9"/>', soleil: '<circle cx="12" cy="12" r="4"/><path d="M12 3v2M12 19v2M3 12h2M19 12h2M5.600 5.600L7 7M17 17l1.400 1.400M18.400 5.600L17 7M7 17l-1.400 1.400"/>', porte: '<path d="M14 4H6v16h8M11 12h10M18 9l3 3-3 3"/>', lune: '<path d="M19 14.500A7.500 7.500 0 0 1 9.500 5 7.500 7.500 0 1 0 19 14.500z"/>', arret: '<path d="M12 4v8M7 7a7 7 0 1 0 10 0"/>', etoile: '<path d="M12 4l2.400 5 5.600.700-4 3.900 1 5.400-5-2.700-5 2.700 1-5.400-4-3.900 5.600-.700z"/>', coeur: '<path d="M12 20S4 15 4 9.500A4 4 0 0 1 12 8a4 4 0 0 1 8 1.500C20 15 12 20 12 20z"/>', ordi: '<rect x="3" y="5" width="18" height="12" rx="2"/><path d="M8 21h8M12 17v4"/>', tv: '<rect x="3" y="6" width="18" height="12" rx="2"/><path d="M8 21h8M9 3l3 3 3-3"/>',
    google: '<rect x="7" y="3" width="10" height="18" rx="5"/><path d="M10 8h.01M12 8h.01M14 8h.01"/>', player: '<rect x="3" y="9" width="18" height="7" rx="3"/><path d="M7 12.500h.01M11 12.500h6"/>', freebox: '<path d="M4 10a12 12 0 0 1 16 0M7 13.500a7.500 7.500 0 0 1 10 0M10 17a3 3 0 0 1 4 0"/>', stop: '<rect x="7" y="7" width="10" height="10" rx="2"/>', lire: '<path d="M8 5l11 7-11 7z"/>', pause: '<path d="M8 5v14M16 5v14"/>', cadenas: '<rect x="5" y="11" width="14" height="9" rx="2"/><path d="M8 11V8a4 4 0 0 1 8 0v3"/>', son: '<path d="M4 10v4h4l5 4V6l-5 4zM16.500 9a4 4 0 0 1 0 6"/>',
    croix: '<rect x="7" y="2.500" width="10" height="19" rx="4"/><path d="M12 6.500v5M9.500 9h5M12 16.500h.01"/>', temps: '<circle cx="12" cy="13.500" r="7.500"/><path d="M12 9.500v4l2.500 2M9.500 2.500h5"/>', noir: '<rect x="3" y="5" width="18" height="12" rx="2"/><path d="M8 21h8M5 3l14 16"/>', mot: '<path d="M20 5H4v11h4v4l5-4h7z"/>', prog: '<rect x="4" y="5" width="16" height="15" rx="3"/><path d="M8 3v4M16 3v4M4 10h16M9 15l2 2 4-4"/>', barres: '<path d="M5 20v-7M12 20V5M19 20v-10"/>',
    haut: '<path d="M6 15l6-6 6 6"/>', bas: '<path d="M6 9l6 6 6-6"/>', gauche: '<path d="M15 6l-6 6 6 6"/>', droite: '<path d="M9 6l6 6-6 6"/>', retour: '<path d="M8 5L4 9l4 4M4 9h11a5 5 0 0 1 0 10h-4"/>', accueil: '<path d="M4 11l8-7 8 7v9h-5v-5H9v5H4z"/>', envoyer: '<path d="M5 12h13M12 6l6 6-6 6"/>', plus: '<path d="M12 5v14M5 12h14"/>', moins: '<path d="M5 12h14"/>',
    recul: '<path d="M11 6l-7 6 7 6zM20 6l-7 6 7 6z"/>', avance: '<path d="M4 6l7 6-7 6zM13 6l7 6-7 6z"/>', infos: '<circle cx="12" cy="12" r="8.500"/><path d="M12 11v5M12 8h.01"/>', menu: '<path d="M4 8h9M17 8h3M4 16h3M11 16h9"/><circle cx="15" cy="8" r="2"/><circle cx="9" cy="16" r="2"/>', guide: '<rect x="4" y="5" width="16" height="14" rx="2"/><path d="M4 10h16M10 10v9"/>', sortir: '<path d="M7 7l10 10M17 7L7 17"/>', loupe: '<circle cx="11" cy="11" r="6.500"/><path d="M16 16l4 4"/>',
    chaines: '<rect x="3" y="7" width="18" height="12" rx="2"/><path d="M8 3l4 4 4-4M7 11h5M7 15h8"/>', chiffres: '<path d="M6 6h.01M12 6h.01M18 6h.01M6 12h.01M12 12h.01M18 12h.01M6 18h.01M12 18h.01M18 18h.01"/>', pave: '<rect x="4" y="5" width="16" height="14" rx="3"/><path d="M11 10l6 2.500-2.600 1-1 2.500z"/>', clavier: '<rect x="3" y="6" width="18" height="12" rx="2"/><path d="M7 10h.01M11 10h.01M15 10h.01M8 14h8"/>', derniere: '<path d="M4 12a8 8 0 1 0 2.500-5.800M4 4v4h4M12 8v4l3 2"/>', effacer: '<path d="M9 6h11v12H9l-5-6zM12 10l4 4M16 10l-4 4"/>' };
  Object.assign(P, { reveil: '<circle cx="12" cy="13" r="7"/><path d="M12 9.500V13l2.500 1.500M4.500 6.500L7 4M19.500 6.500L17 4M7 19l-1.500 2M17 19l1.500 2"/>', jeux: '<rect x="2.500" y="7" width="19" height="11" rx="5.500"/><path d="M7.500 10.500v4M5.500 12.500h4M15 11.500h.01M18 13.500h.01"/>', web: '<circle cx="12" cy="12" r="8.500"/><path d="M3.500 12h17M12 3.500c5 5 5 12 0 17M12 3.500c-5 5-5 12 0 17"/>', suivant: '<path d="M6 6l9 6-9 6zM18 6v12"/>', precedent: '<path d="M18 6l-9 6 9 6zM6 6v12"/>', relance: '<path d="M19 12a7 7 0 1 1-2.200-5M19 4v4h-4"/>', });
  P.pc = P.ordi; P.films = P.film; P.site = P.web; P.autres = P.arret;
  const dessin = n => `<svg class="i" viewBox="0 0 24 24" aria-hidden="true">${P[n] || P.etoile}</svg>`;
  let E = null, panne = '', minuterie = 0, tour = 0, signature = '', enVol = false, occupe = '', retouche = 0, propose = '', ouvert = {}, neuf = '', doigt = null, jour = 6, pressees = 0, file = Promise.resolve();
  const mots = {};   // les petits mots en cours d'écriture : une mise à jour de l'écran ne les efface pas

  /* la maison de la journée fictive : elle obéit, sans rien toucher */
  const FAUX = DEMO && { relie: true, branche: true, tv: true, etat: { maison: true, demo: true, annulable: false, scenes: [['film', 'Soirée film'], ['note', 'Musique'], ['muet', 'Silence'], ['porte', 'Je pars'], ['lune', 'Bonne nuit']].map(([picto, nom]) => ({ id: picto, nom, picto })), radios: [['fip', 'FIP'], ['inter', 'France Inter'], ['info', 'franceinfo'], ['musique', 'France Musique']], applis: [['netflix', 'Netflix'], ['youtube', 'YouTube'], ['com.disney.disneyplus-prod', 'Disney+'], ['canal', 'CANAL+'], ['arte', 'ARTE'], ['spotify', 'Spotify']],
    plus: { version: 4, assistant: false, reveils: { liste: [{ id: 'w1', nom: 'Lever', actif: true, heure: '07:30', jours: [0, 1, 2, 3, 4], date: null, son: 'son:aube', volume: 35, montee: 60, dire: true, phrase: '', routine: null, prochain: 0 }], sonne: null, repete: null }, tele: true, box: false, favorites: [], annonces: true, applis_player: [], minuteurs: [], usage: [95, 140, 62, 0, 185, 210, 48].map((m, i) => [new Date(Date.now() - (6 - i) * 864e5).toLocaleDateString('sv'), m]), programmes: [{ id: '_nuit', nom: 'Nuit douce', quand: 'De 22:30 à 08:00, la musique démarre à 25 au plus', actif: true }, { id: 'reveil', nom: 'Réveil en semaine', quand: 'Quand quelqu’un rentre', scene: 'Musique', scene_id: 'note', actif: false }, { id: 'soir', nom: 'Extinction du soir', quand: 'Tous les jours à 00:30', scene: 'Bonne nuit', scene_id: 'lune', actif: true }] },
    appareils: [{ id: 'tv', genre: 'tv', nom: 'TV du salon', statut: 'connecte', etat: { allumee: true, ecran: true, volume: 14, muet: false, appli_nom: 'Netflix' } }, { id: 'google', genre: 'google', nom: 'Enceinte', statut: 'connecte', etat: { volume: 30, muet: false, lecture: 'lecture', titre: 'FIP', radio: 'fip', quoi: 'radio:fip' } }, { id: 'fixe', genre: 'ordi', nom: 'PC fixe', statut: 'connecte', etat: { allumee: true, compagnon: true, version: 2, session: true, attend: '', jeu: '', cpu: 14, ram: 46, gpu: 8, temp: 47, volume: 40, muet: false } }, { id: 'freebox', genre: 'freebox', nom: 'Box', statut: 'connecte', etat: { ligne: true, debit_down: 42.5, debit_up: 3.1 } }] } };
  const FENCEINTE = () => ({ radios: [...FAUX.etat.radios.map(([k, n]) => [k, n, { inter: 'Infos et débats', info: 'Infos et débats', musique: 'Classique et jazz' }[k] || 'Musique']), ['tsf', 'TSF Jazz', 'Classique et jazz'], ['nostalgie', 'Nostalgie', 'Hits']], ambiances: [['pluie', 'Pluie', 'Pluie et orage'], ['orage', 'Orage', 'Pluie et orage'], ['ocean', 'Océan', 'Eau'], ['brun', 'Bruit brun', 'Bruits pour dormir'], ['foret', 'Forêt', 'Nature'], ['cheminee', 'Feu de cheminée', 'Lieux']], podcasts: [['journal', 'Le dernier journal', 'Journaux'], ['affaires', 'Affaires sensibles', 'Histoires et enquêtes'], ['oli', 'Une histoire et… Oli', 'Pour les enfants']], bruitages: [['chien', 'Un chien'], ['chat', 'Un chat'], ['mouton', 'Des moutons']], notes: [['la', 'La (diapason, 440 Hz)']], ajouts: FAUX.ajouts = FAUX.ajouts || [], google: { relie: false, installe: true }, parle: true });
  const FJEUX = [['steam:1', 'Les Marches du ciel', 'Steam'], ['steam:2', 'Course de nuit', 'Steam'], ['epic:3', 'Bâtisseurs', 'Epic'], ['app:4', 'Discord', ''], ['app:5', 'Spotify', ''], ['app:6', 'Bloc-notes', '']];
  const FATELIER = () => { const e = FAUX.etat, n = (nom, o) => ({ nom, genre: 'aucun', ...o }), v = n('Régler le volume', { genre: 'entier', maxi: 100 }), m = n('Couper le son', { genre: 'booleen' }); return { personnes: true, parle: true, sons: [['son:aube', 'Aube'], ['son:oiseaux', 'Oiseaux'], ...e.radios.map(([k, x]) => ['radio:' + k, x])], routines: e.scenes.map(s => ({ ...s, etapes: s.etapes || [{ appareil: 'tv', action: 'eteindre' }, { appareil: 'google', action: 'volume', valeur: 20 }], declencheurs: e.plus.programmes.filter(p => p.scene_id === s.id).map(p => ({ id: p.id, actif: p.actif, quand: p.q || { type: 'heure', heure: '00:30', jours: [0, 1, 2, 3, 4, 5, 6] } })) })), appareils: [{ id: 'tv', nom: 'TV du salon', actions: { allumer: n('Allumer'), eteindre: n('Éteindre'), volume: v, muet: m, appli: n('Ouvrir une appli', { genre: 'choix', choix: e.applis }) } }, { id: 'google', nom: 'Enceinte', actions: { radio: n('Écouter une radio', { genre: 'choix', choix: e.radios }), volume: v, annonce: n('Annoncer à voix haute', { genre: 'texte' }), arret: n('Arrêter la musique') } }, { id: 'fixe', nom: 'PC fixe', actions: { allumer: n('Allumer'), eteindre: n('Éteindre'), lancer: n('Lancer un jeu ou une appli', { genre: 'choix', choix: FJEUX.map(j => j.slice(0, 2)) }) } }, { id: 'maison', nom: 'Attendre', actions: { attendre: n('Attendre (minutes)', { genre: 'entier', mini: 1, maxi: 180 }) } }] }; };
  const GUIDE = [[1, 'TF1', 'Le grand voyage', 'Film'], [2, 'France 2', 'Un soir à l’opéra', 'Spectacle'], [3, 'France 3', 'Les îles du Ponant', 'Documentaire'], [5, 'France 5', 'La science en marche', 'Magazine'], [6, 'M6', 'Le meilleur atelier', 'Divertissement'], [7, 'Arte', 'Nuits polaires', 'Documentaire'], [10, 'TMC', 'La brigade du port', 'Série'], [12, 'Gulli', 'Les petits robots', 'Jeunesse'], [13, 'BFM TV', 'Le direct', 'Information'], [21, 'La chaîne L’Équipe', 'Cyclo-cross', 'Sport']];
  const FILMS = [['Stranger Things', 2016, 'Série', 'Drame', [{ nom: 'Netflix', appli: 'netflix', titre: 'netflix:80057281' }]], ['Le Voyage dans la Lune', 1902, 'Film', 'Science-fiction', [{ nom: 'Prime Video', appli: 'amazon', titre: 'prime:amzn1.dv.gti.00000000-0000-0000-0000-000000000000' }]], ['Free Solo', 2018, 'Film', 'Documentaire', [{ nom: 'Disney+', appli: 'com.disney.disneyplus-prod' }]]].map(([nom, annee, genre, style, offres]) => ({ nom, annee, genre, style, offres, affiche: '' }));
  const fauxGuide = soir => { const m = Math.floor(Date.now() / 1000), d = soir ? m + 14400 : m; return { suite: null, chaines: GUIDE.map(([n, nom, t, g], i) => [n, nom, t, g, d - 600 * (i % 5 + 1), d + 900 * (i % 4 + 1), 'La suite', d + 900 * (i % 4 + 1), false]) }; };
  function simule(o) {
    const e = FAUX.etat, a = e.appareils.find(x => x.id === o.appareil), t = a?.etat, v = o.valeur, L = e.plus.minuteurs;
    if (o.minuteur) { const { appareil: i, minutes } = o.minuteur; e.plus.minuteurs = [...L.filter(m => m.appareil !== i), { id: 'm' + i, appareil: i, nom: '', reste: minutes * 60 }]; }
    if (o.annuler_minuteur) e.plus.minuteurs = L.filter(m => m.id !== o.annuler_minuteur);
    if (o.rappel) e.plus.minuteurs = [...L, { id: 'r' + Date.now().toString(36), appareil: null, rappel: true, nom: o.rappel.texte, reste: Math.round(o.rappel.minutes * 60) }]; if (o.ajout) FAUX.ajouts = o.actif ? [...(FAUX.ajouts || []), { id: o.ajout, genre: 'radio', nom: 'Radio trouvée', detail: 'Démonstration' }] : (FAUX.ajouts || []).filter(x => x.id !== o.ajout);
    if (['ambiance', 'podcast', 'trouve', 'metronome'].includes(o.action)) Object.assign(t, { lecture: 'lecture', radio: null, quoi: `${o.action}:${v}`, titre: o.action === 'metronome' ? 'Métronome' : (FENCEINTE()[o.action + 's'] || []).find(x => x[0] === v)?.[1] || 'Radio trouvée' });
    if (o.pendant) e.plus.minuteurs = [...e.plus.minuteurs.filter(m => m.appareil !== o.appareil), { id: 'm' + o.appareil, appareil: o.appareil, nom: '', reste: o.pendant * 60 }];
    if (o.favori) e.plus.favorites = [...e.plus.favorites.filter(n => n !== o.favori), ...(o.actif ? [o.favori] : [])];
    if (['chaine', 'titre', 'appli'].includes(o.action)) { t.allumee = true; a.statut = 'connecte'; t.chaine = null; e.plus.box = o.action === 'chaine'; }
    if (o.programme) for (const p of e.plus.programmes) if (p.id === o.programme || p.scene_id === o.programme) p.actif = o.actif;
    const W = e.plus.reveils, R = o.routine; if (o.reveil) W.liste = [...W.liste.filter(r => r.id !== o.reveil.id), { ...o.reveil, prochain: 0 }]; if (o.supprimer_reveil) W.liste = W.liste.filter(r => r.id !== o.supprimer_reveil);
    if (R) { const s = { id: R.id, nom: R.nom, picto: R.picto, etapes: R.etapes }, i = e.scenes.findIndex(x => x.id === R.id); if (i < 0) e.scenes.push(s); else e.scenes[i] = s; e.plus.programmes = [...e.plus.programmes.filter(p => p.scene_id !== R.id), ...R.declencheurs.map(d => ({ id: d.id, nom: R.nom, q: d.quand, quand: d.quand.heure ? `À ${d.quand.heure}` : 'Quand la maison change', scene: R.nom, scene_id: R.id, actif: d.actif }))]; }
    if (o.supprimer_routine) { e.scenes = e.scenes.filter(s => s.id !== o.supprimer_routine); e.plus.programmes = e.plus.programmes.filter(p => p.scene_id !== o.supprimer_routine); } if (o.action === 'lancer') { t.allumee = t.compagnon = true; const j = FJEUX.find(j => j[0] === v); t.jeu = j?.[2] ? j[1] : ''; } if (o.action === 'fermer') t.jeu = '';
    if (a) ({ allumer: () => { t.allumee = true; a.statut = 'connecte'; }, eteindre: () => { t.allumee = false; a.statut = 'veille'; }, volume: () => { t.volume = v; }, muet: () => { t.muet = v; }, radio: () => { t.radio = v; t.titre = FENCEINTE().radios.find(r => r[0] === v)[1]; t.lecture = 'lecture'; t.quoi = 'radio:' + v; }, pause: () => { t.lecture = 'pause'; }, lecture: () => { t.lecture = 'lecture'; }, arret: () => { t.lecture = 'arret'; t.radio = null; t.titre = ''; t.quoi = null; }, appli: () => { t.appli_nom = e.applis.find(x => x[0] === v)?.[1] || t.appli_nom; }, ecran: () => { t.ecran = v; }, chaine: () => { t.chaine = v; t.appli_nom = 'Box Free'; }, titre: () => { t.appli_nom = { netflix: 'Netflix', prime: 'Prime Video', youtube: 'YouTube' }[String(v).split(':')[0]]; } })[o.action]?.();
    return { ok: true, dit: o.scene ? 'Scène jouée (démo)' : '' };
  }

  /* ---------- lire et commander ---------- */
  async function lire() {
    const n = ++tour; clearTimeout(minuterie); minuterie = 0; enVol = true;
    try { const r = DEMO ? FAUX : await api('/api/maison'); if (n !== tour) return; E = r; panne = ''; } catch (e) { if (n !== tour) return; panne = e.code === 'network' ? 'Serveur injoignable. Vérifie ta connexion.' : e.code === 'maison_absente' || e.status === 404 ? 'absente' : 'La maison ne répond pas pour l’instant.'; }
    if (panne === 'absente') E = null; enVol = false; tard(); peindre(); suivre(); EN?.maj(); if (!DEMO && app.actif() && !document.hidden) minuterie = setTimeout(lire, E?.branche ? CADENCE : CADENCE * 4);
  }
  const raison = e => e.code === 'maison_refus' && e.detail || { network: 'Serveur injoignable. Vérifie ta connexion.', maison_absente: 'Le PC de la maison est éteint ou hors ligne.', maison_muette: 'Le PC de la maison ne répond pas. L’ordre n’est peut-être pas passé.' }[e.code] || 'L’ordre n’est pas passé. Réessaie.';
  /* la télécommande : chaque appui part tout de suite, dans l'ordre, sans figer l'écran ni attendre le nouvel état */
  function appuie(o) {
    if (pressees > 7) return; pressees++;
    file = file.then(() => DEMO || api('/api/maison', { method: 'POST', body: o })).catch(e => toast(raison(e))).finally(() => { pressees--; });
  }
  /* un ordre long répond « en cours » : s'il échoue ensuite, on le dit, une seule fois et seulement si l'écran était déjà ouvert */
  let echecVu = null;
  function tard() { const p = E?.etat?.plus; if (!p) return; const e = p.echec; if (echecVu != null && e && e.t > echecVu) toast(e.texte); echecVu = e?.t || 0; }
  const touche = (appareil, valeur) => appuie({ appareil, action: 'touche', valeur });
  /* le pavé tactile : les petits déplacements s'additionnent pendant qu'un envoi est en route, le pointeur ne prend donc jamais de retard */
  let px = 0, py = 0, bouge = false;
  async function pointe(appareil, dx, dy) {
    px += dx; py += dy; if (bouge) return; bouge = true; const borne = v => Math.max(-400, Math.min(400, Math.round(v)));
    while (borne(px) || borne(py)) { const x = borne(px), y = borne(py); px -= x; py -= y; try { if (!DEMO) await api('/api/maison', { method: 'POST', body: { appareil, action: 'pointeur', valeur: `${x},${y}` } }); } catch (e) { px = py = 0; toast(raison(e)); } }
    bouge = false;
  }
  /* une chaîne ou un titre : la TV peut mettre une demi-minute à s'allumer, l'écran reste donc libre. La dernière demande gagne, ici comme sur le PC */
  let attente = '';
  async function lance(o, cle, fait) {
    attente = cle; signature = ''; peindre(true); tour++; clearTimeout(minuterie);
    try { const r = DEMO ? simule(o) : await api('/api/maison', { method: 'POST', body: o }); if (attente === cle && (r.dit || fait)) toast(r.dit || fait); } catch (e) { if (attente === cle) toast(raison(e)); }
    if (attente === cle) attente = ''; signature = ''; lire();
  }

  /* ---------- les chaînes et leurs programmes ---------- */
  const LOGO = new Map(), TL = { direct: { L: [], lu: 0, suite: null }, soir: { L: [], lu: 0, suite: null }, quand: 'direct', q: '', n: 12, dit: '' }, FS = { q: '', sur: '', L: null, vol: false, dit: '' }, mode = {};
  const FRAIS = 24e4, heure = t => new Date(t * 1000).toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit', timeZone: 'Europe/Paris' }), voit = quoi => Object.values(ouvert).includes(quoi);
  async function chaines(k, tout) {
    const t = TL[k]; if (t.vol) return; let de = Date.now() - t.lu > FRAIS ? 0 : tout && t.suite != null ? t.suite : null; if (de == null) return logos();
    t.vol = true; let L = de ? t.L : []; const neuve = !t.L.length;
    try {
      do { const r = DEMO ? fauxGuide(k === 'soir') : (await api(`/api/maison/tele?de=${de}${k === 'soir' ? '&soir=1' : ''}`)).tele; L = [...L, ...r.chaines]; t.suite = de = r.suite; if (neuve || !tout) { t.L = L; liste(); } } while (tout && de != null && L.length < 1500);
      t.L = L; t.lu = Date.now(); TL.dit = '';
    } catch (e) { TL.dit = raison(e); t.lu = Date.now() - FRAIS + 2e4; }   // nouvel essai dans vingt secondes
    t.vol = false; liste(); logos();
  }
  /* appelé à chaque nouvel état : rien ne repart tant que ce qu'on a est frais */
  function suivre() { if (!E?.branche || !plus()?.tele || panne) return; chaines('direct', voit('chaines') && TL.quand === 'direct'); if (voit('chaines') && TL.quand === 'soir') chaines('soir', true); }
  let cherche = false;
  async function logos() {
    if (cherche || DEMO) return; cherche = true;
    for (let i = 0; i < 40; i++) {
      const vus = new Set([...hote.querySelectorAll('[data-logo]')].map(x => +x.dataset.logo)), n = [...vus].filter(n => !LOGO.has(n)).slice(0, 8); if (!n.length) break; for (const x of n) LOGO.set(x, '');
      try { for (const [x, png] of (await api('/api/maison/logos?n=' + n)).logos) if (/^[\w+/=]+$/.test(png)) LOGO.set(x, 'data:image/png;base64,' + png); } catch { break; }
      for (const x of hote.querySelectorAll('[data-logo]')) if (n.includes(+x.dataset.logo)) x.innerHTML = image(+x.dataset.logo);
    }
    cherche = false;
  }
  const simple = s => String(s).normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[’']/g, ' ').toLowerCase();
  /* les deux listes se redessinent seules : on peut écrire dans la recherche sans être interrompu */
  function liste() { signature = ''; for (const [q, f] of [['[data-liste]', lignes], ['[data-titres]', trouves]]) { const el = hote.querySelector(q); if (el) el.innerHTML = f(); } if (!hote.querySelector('[data-liste],[data-titres]')) peindre(); else if (!hote.contains(document.activeElement)) peindre(); }

  /* ---------- les films et les séries ---------- */
  const LIEN = [[/(?:youtu\.be\/|youtube\.com\/(?:watch\?(?:[^#\s]*&)?v=|shorts\/|live\/))([\w-]{11})/, 'youtube:'], [/netflix\.com\/(?:[a-z-]+\/)?(?:title|watch)\/(\d{5,10})/, 'netflix:']];
  async function chercher(sur) {
    const q = FS.q.trim(), id = E.etat.appareils.find(a => a.genre === 'tv')?.id; if (!sur) for (const [r, s] of LIEN) { const m = r.exec(q); if (m) return lance({ appareil: id, action: 'titre', valeur: s + m[1] }, 'lien', 'Ça se lance sur la TV'); }
    if (!sur && q.length < 2) return; const moi = FS.tour = (FS.tour || 0) + 1; Object.assign(FS, { sur: sur || '', vol: true, dit: '', L: null }); signature = ''; peindre(true);
    try { const L = DEMO ? FILMS.filter(f => sur || simple(f.nom).includes(simple(q))) : (await api('/api/maison/titres?' + (sur ? 'sur=' + sur : 'q=' + encodeURIComponent(q.slice(0, 80))))).titres; if (moi === FS.tour) FS.L = L; }
    catch (e) { if (moi === FS.tour) FS.dit = e.code === 'network' ? raison(e) : 'La recherche ne répond pas pour l’instant. Les applis et les chaînes marchent toujours.'; }
    if (moi === FS.tour) { FS.vol = false; liste(); }
  }
  async function ordre(o, cle) {
    if (occupe) return false; let bien = true; occupe = cle; peindre(true); tour++; clearTimeout(minuterie);   // une lecture partie avant l'ordre dirait l'ancien état
    try { const r = DEMO ? simule(o) : await api('/api/maison', { method: 'POST', body: o }); if (r.dit) toast(r.dit); }
    catch (e) { bien = false; toast(raison(e)); }
    occupe = ''; signature = ''; await lire(); return bien;
  }

  /* ---------- dessiner ---------- */
  const envoi = (o, cle, dedans, nom, cl = 'btn') => `<button class="${cl}" data-mc="${esc(JSON.stringify(o))}" data-cle="${esc(cle)}"${nom ? ` aria-label="${esc(nom)}"` : ''}${occupe === cle ? ' aria-busy="true"' : ''}${occupe ? ' disabled' : ''}>${dedans}</button>`;
  const bt = (a, x, v, dedans, nom, cl) => envoi({ appareil: a, action: x, ...(v === undefined ? {} : { valeur: v }) }, a + x + (v ?? ''), dedans, nom, cl);
  const niveau = a => Math.max(0, Math.min(100, Math.round(+a.etat.volume) || 0)), volume = a => a.etat.volume == null ? '' : `<div class="foy-v">${bt(a.id, 'muet', !a.etat.muet, dessin(a.etat.muet ? 'muet' : 'son'), a.etat.muet ? `Remettre le son : ${a.nom}` : `Couper le son : ${a.nom}`, 'btn ic ghost')}<input type="range" min="0" max="100" value="${niveau(a)}" data-vol="${esc(a.id)}" aria-label="Volume : ${esc(a.nom)}"${occupe ? ' disabled' : ''}><output>${a.etat.muet ? 'Muet' : niveau(a)}</output></div>`;
  const marche = a => bt(a.id, a.etat.allumee ? 'eteindre' : 'allumer', undefined, a.etat.allumee ? 'Éteindre' : 'Allumer', `${a.etat.allumee ? 'Éteindre' : 'Allumer'} : ${a.nom}`, 'btn' + (a.etat.allumee ? '' : ' pri'));
  /* sur téléphone, un grand volet s'ouvre sous le pouce, pas sous l'écran */
  const enVue = q => { const p = ['croix', 'chaines', 'films', 'jeux'].includes(q) && hote.querySelector('.foy-p'); if (p && p.getBoundingClientRect().bottom > innerHeight - 100) p.scrollIntoView({ block: 'start', behavior: matchMedia('(prefers-reduced-motion:reduce)').matches ? 'auto' : 'smooth' }); };
  /* les options d'un appareil : un bouton chacune, et un seul volet ouvert à la fois */
  const plus = () => E.etat.plus, v3 = () => plus()?.version >= 3, v4 = () => plus()?.version >= 4, choisi = (b, oui) => b.replace('<button', `<button aria-pressed="${!!oui}"`);
  const outil = (a, quoi, titre) => `<button class="btn foy-o" data-volet="${quoi}" data-de="${esc(a.id)}" data-cle="v${quoi}${esc(a.id)}" aria-expanded="${ouvert[a.id] === quoi}">${dessin(quoi)}${titre}</button>`;
  const bande = (cle, nom, L) => `<div class="chips fx-chips" role="group" data-bande="${esc(cle)}" aria-label="${esc(nom)}">${L.join('')}</div>`;
  const applis = (a, L) => L?.length ? bande(a.id + 'applis', `Applis : ${a.nom}`, L.map(([k, n]) => choisi(bt(a.id, 'appli', k, esc(n), '', 'chip'), a.etat.appli_nom === n))) : '';
  const enClair = m => m < 60 ? `${m} min` : `${Math.floor(m / 60)} h${m % 60 ? ' ' + String(m % 60).padStart(2, '0') : ''}`;
  const T = (a, k, nom, dedans) => `<button class="foy-t-${k}" data-touche="${k}" data-de="${esc(a.id)}" data-cle="t${k}${esc(a.id)}" aria-label="${nom} : ${esc(a.nom)}">${dedans || (k === 'ok' ? 'OK' : dessin(k))}</button>`;
  const image = n => LOGO.get(n) ? `<img src="${LOGO.get(n)}" alt="">` : `<b>${n}</b>`, avance = c => Math.max(0, Math.min(100, Math.round((Date.now() / 1000 - c[4]) / Math.max(1, c[5] - c[4]) * 20) * 5));
  const tvDe = () => E.etat.appareils.find(a => a.genre === 'tv'), surCh = n => tvDe()?.etat.chaine === n;
  /* « En ce moment » : tes chaînes favorites, ou les premières de la box. Un appui, et la TV y va */
  function bandeCh() {
    const L = TL.direct.L, F = plus().favorites, C = F.length ? F.map(n => L.find(c => c[0] === n)).filter(Boolean) : L.slice(0, 12); if (!C.length) return '';
    return `<div class="foy-bc" role="group" data-bande="chaines" aria-label="En ce moment${F.length ? ' sur tes chaînes' : ' à la télé'}">${C.map(c => `<button data-ch="${c[0]}" data-cle="fv${c[0]}" aria-pressed="${surCh(c[0])}"${attente === 'ch' + c[0] ? ' aria-busy="true"' : ''} aria-label="${esc(c[1] + (c[2] ? ' : ' + c[2] : ''))}"><span class="foy-lo" data-logo="${c[0]}">${image(c[0])}</span><small>${esc(c[2] || c[1])}</small><i><u style="width:${c[2] ? avance(c) : 0}%"></u></i></button>`).join('')}</div>`;
  }
  function ligneCh(c) {
    const [n, nom, t, , deb, fin, s, sd] = c, soir = TL.quand === 'soir', quand = t || (s ? `À ${heure(sd)} : ${s}` : 'Programme non annoncé'), h = t ? soir ? `à ${heure(deb)}` : `jusqu’à ${heure(fin)}` : '', fav = plus().favorites.includes(n);
    return `<div class="foy-cl"><button data-ch="${n}" data-cle="ch${n}" aria-pressed="${surCh(n)}"${attente === 'ch' + n ? ' aria-busy="true"' : ''}><span class="foy-lo" data-logo="${n}">${image(n)}</span><span class="foy-ct"><b><span>${esc(nom)}</span><em>${n}</em>${h ? `<em class="h">${h}</em>` : ''}</b><small>${esc(quand)}</small>${t && !soir ? `<i><u style="width:${avance(c)}%"></u></i>` : ''}</span></button><button class="foy-fa" data-fav="${n}" data-cle="fa${n}" aria-pressed="${fav}" aria-label="${fav ? 'Retirer des favorites' : 'Mettre en favorite'} : ${esc(nom)}">${dessin('etoile')}</button></div>`;
  }
  function lignes() {
    const t = TL[TL.quand], q = simple(TL.q).trim(), F = plus().favorites, L = q ? t.L.filter(c => simple(`${c[0]} ${c[1]} ${c[2]} ${c[3]}`).includes(q)) : [...F.map(n => t.L.find(c => c[0] === n)).filter(Boolean), ...t.L.filter(c => !F.includes(c[0]))];
    if (!t.L.length) return `<p class="dim foy-vd">${esc(TL.dit || 'Lecture des chaînes…')}</p>`; if (!L.length) return `<p class="dim foy-vd">Aucune chaîne ni programme de ce nom${TL.quand === 'soir' ? ' ce soir' : ' en ce moment'}.</p>`;
    return L.slice(0, TL.n).map(ligneCh).join('') + (L.length > TL.n ? `<button class="btn ghost" data-suite data-cle="suite">Afficher d’autres chaînes</button>` : '');
  }
  function trouves() {
    if (FS.vol) return '<p class="dim foy-vd">Recherche…</p>'; if (FS.dit) return `<p class="dim foy-vd">${esc(FS.dit)}</p>`; if (!FS.L) return ''; if (!FS.L.length) return '<p class="dim foy-vd">Rien trouvé. Essaie avec moins de mots.</p>';
    const la = new Set(E.etat.applis.map(a => a[0])), tv = tvDe();
    return FS.L.map((f, i) => { const O = f.offres.filter(o => la.has(o.appli)); return `<div class="foy-ti"><span class="foy-af">${/^data:image\/webp;base64,[\w+/=]+$/.test(f.affiche) ? `<img src="${f.affiche}" alt="">` : dessin('film')}</span><div><b>${esc(f.nom)}</b><small>${esc([f.genre, f.annee, f.style].filter(Boolean).join(', '))}</small>${O.length ? `<div class="chips">${O.map(o => { const cle = `ti${i}${o.nom}`; return `<button class="chip${o.titre ? ' foy-go' : ''}" data-lance="${esc(JSON.stringify(o.titre ? { appareil: tv.id, action: 'titre', valeur: o.titre } : { appareil: tv.id, action: 'appli', valeur: o.appli }))}" data-cle="${esc(cle)}"${attente === cle ? ' aria-busy="true"' : ''}>${o.titre ? dessin('lire') + 'Lancer sur ' : 'Ouvrir '}${esc(o.nom)}</button>`; }).join('')}</div>` : `<small>${f.offres.length ? `Sur ${esc(f.offres.map(o => o.nom).join(', '))}, pas installé sur ta TV` : 'Dans aucun de tes services'}</small>`}</div></div>`; }).join('');
  }
  /* la télécommande : la croix ou le pavé, le son, les chaînes, la lecture ; puis chiffres et clavier à la demande */
  function telecommande(a) {
    const tv = a.genre === 'tv', box = tv && plus().box, m = mode[a.id] || '', pave = m === 'pave' && tv && !box, pile = (h, b, nh, nb, nom) => `<div class="foy-i" role="group" aria-label="${nom}">${T(a, h, nh, dessin('plus'))}<span aria-hidden="true">${nom}</span>${T(a, b, nb, dessin('moins'))}</div>`;
    const choix = (k, t) => `<button class="btn foy-o" data-mode="${k}" data-de="${esc(a.id)}" data-cle="m${k}${esc(a.id)}" aria-pressed="${m === k}">${dessin(k)}${t}</button>`, C = { rouge: 'Rouge', vert: 'Vert', jaune: 'Jaune', bleu: 'Bleu' };
    return `<div class="foy-tl" role="group" aria-label="Télécommande : ${esc(a.nom)}">${box ? '<p class="dim foy-vd">Tu pilotes la box. Le son reste celui de la TV.</p>' : ''}
      <div class="foy-x${pave ? ' pv' : ''}">${pave ? `<div class="foy-pv" data-pave="${esc(a.id)}" role="img" aria-label="Pavé tactile : glisse pour déplacer le pointeur, touche pour cliquer"><span>Glisse pour viser, touche pour cliquer</span></div>` : `<div class="foy-r">${T(a, 'haut', 'Haut')}${T(a, 'gauche', 'Gauche')}${T(a, 'ok', 'OK')}${T(a, 'droite', 'Droite')}${T(a, 'bas', 'Bas')}</div>`}${T(a, 'retour', 'Retour')}${T(a, 'accueil', 'Accueil')}</div>
      <div class="foy-z">${pile('son_plus', 'son_moins', 'Monter le son', 'Baisser le son', 'Son')}<div class="foy-zz">${T(a, 'infos', 'Infos')}${T(a, 'menu', 'Réglages rapides')}${T(a, 'guide', 'Guide')}${tv && !box ? T(a, 'sortir', 'Quitter') : T(a, 'derniere', 'Dernière chaîne')}</div>${pile('chaine_plus', 'chaine_moins', 'Chaîne suivante', 'Chaîne précédente', 'Chaîne')}</div>
      <div class="foy-w">${T(a, 'recul', 'Retour rapide')}${T(a, 'lire', 'Lecture')}${T(a, 'pause', 'Pause')}${T(a, 'stop', 'Stop')}${T(a, 'avance', 'Avance rapide')}</div>
      <div class="foy-md">${choix('chiffres', 'Chiffres')}${choix('clavier', 'Clavier')}${tv && !box ? choix('pave', 'Pavé tactile') : ''}</div>
      ${m === 'chiffres' ? `<div class="foy-n9">${[1, 2, 3, 4, 5, 6, 7, 8, 9].map(n => T(a, n, `Chiffre ${n}`, n)).join('')}<span></span>${T(a, 0, 'Chiffre 0', '0')}<span></span></div><div class="foy-co">${Object.entries(C).map(([k, n]) => T(a, k, `Touche ${n.toLowerCase()}`, `<i></i>${n}`)).join('')}</div>` : ''}
      ${m === 'clavier' ? `<form class="foy-f" data-ecrit="${esc(a.id)}"><input maxlength="80" enterkeyhint="send" autocomplete="off" data-cle="ecr${esc(a.id)}" value="${esc(mots['e' + a.id] || '')}" placeholder="Texte à écrire sur la TV" aria-label="Texte à écrire : ${esc(a.nom)}"><button class="btn ic pri" aria-label="Écrire sur la TV">${dessin('envoyer')}</button></form><div class="foy-l">${T(a, 'effacer', 'Effacer', dessin('effacer') + 'Effacer')}${T(a, 'valider', 'Valider', 'Valider')}</div><p class="dim foy-vd">Ouvre d’abord une recherche sur la TV : le texte s’écrit là où elle l’attend.</p>` : ''}</div>`;
  }
  const MOTS = ['À table !', 'J’arrive', 'Au lit !'], DUREES = [15, 30, 45, 60, 90, 120];
  const JX = {};   /* par ordinateur : { L, lu, q, tout, dit } */
  async function jeux(id) { const j = JX[id] = JX[id] || { L: null, lu: 0, q: '', tout: false, dit: '' }; if (j.vol || Date.now() - j.lu < 3e5) return; j.vol = true; try { j.L = DEMO ? FJEUX : (await api('/api/maison/jeux?de=' + encodeURIComponent(id))).jeux; j.lu = Date.now(); j.dit = ''; } catch (e) { j.dit = raison(e); j.lu = Date.now() - 28e4; } j.vol = false; signature = ''; const el = hote.querySelector(`[data-jeux="${CSS.escape(id)}"]`); if (el) el.innerHTML = lesJeux(id); }
  function lesJeux(id) {
    const j = JX[id] || {}; if (!j.L) return `<p class="dim foy-vd">${esc(j.dit || 'Lecture de la liste…')}</p>`; const q = simple(j.q || '').trim(), J = j.L.filter(x => x[2]), A = j.L.filter(x => !x[2]), L = q ? j.L.filter(x => simple(x[1]).includes(q)) : j.tout || !J.length ? [...J, ...A] : J.slice(0, 8), reste = j.L.length - L.length;
    return (L.length ? L.slice(0, 80).map(([k, n, par]) => { const cle = 'jx' + id + k; return `<button class="foy-jx" data-lance="${esc(JSON.stringify({ appareil: id, action: 'lancer', valeur: k }))}" data-nom="${esc(n)}" data-cle="${esc(cle)}"${attente === cle ? ' aria-busy="true"' : ''}>${dessin(par ? 'jeux' : 'lire')}<span><b>${esc(n)}</b>${par ? `<small>${esc(par)}</small>` : ''}</span></button>`; }).join('') : '<p class="dim foy-vd">Rien de ce nom sur ce PC.</p>') + (!q && reste > 0 ? `<button class="btn ghost" data-toutjeu="${esc(id)}" data-cle="tj${esc(id)}">Tout afficher (${j.L.length})</button>` : '');
  }
  const mesure = (n, v, u) => v == null ? '' : `<div><small>${n}</small><b>${v}${u}</b></div>`;
  function ordinateur(a) {
    const e = a.etat, neuf2 = e.version >= 2, pc = a.genre === 'pc', la = e.allumee !== false && (pc || e.allumee), pret2 = la && e.compagnon;
    /* la box le dit allumé, mais il ne répond pas : un portable en veille reste accroché au Wi-Fi. Un « signal » n'a de sens que pour réveiller un fixe */
    const muet = la && !e.compagnon ? e.silence || 'veille' : '', MUET = { session: 'Allumé, en attente de ta session', compagnon: 'Allumé, mais Oryn ne peut pas lui parler', cle: 'Allumé, mais Oryn ne peut pas lui parler' };
    const dit = e.attend ? `${e.attend} démarrera dès que ta session sera ouverte` : !la ? 'Éteint' : muet ? MUET[muet] || 'En veille, ou session fermée' : e.jeu ? `En jeu : ${e.jeu}` : 'Allumé' + (e.batterie == null ? '' : `, batterie ${e.batterie} %${e.secteur ? ', branché' : ''}`);
    const L = [...(neuf2 || JX[a.id]?.L || !la ? [outil(a, 'jeux', 'Jeux et applis')] : []), ...(pret2 ? [...(neuf2 ? [outil(a, 'site', 'Ouvrir un site')] : []), outil(a, 'mot', 'Envoyer un mot'), outil(a, 'temps', 'Éteindre dans…'), outil(a, 'autres', 'Veille et arrêt')] : [])];
    return [dit, `${pret2 && neuf2 ? `<div class="foy-st">${mesure('Processeur', e.cpu, ' %')}${mesure('Mémoire', e.ram, ' %')}${mesure('Carte graphique', e.gpu, ' %' + (e.temp == null ? '' : ` · ${e.temp}°`))}</div>` : ''}${pret2 ? volume(a) : ''}<div class="foy-b">${pret2 ? (e.jeu ? `<button class="btn" data-quitte="${esc(a.id)}" data-cle="qj${esc(a.id)}">Fermer le jeu</button>` : '') : pc || la && muet !== 'veille' ? '' : bt(a.id, 'allumer', undefined, la ? 'Réveiller' : 'Allumer', `${la ? 'Réveiller' : 'Allumer'} : ${a.nom}`, 'btn' + (la ? '' : ' pri'))}${pret2 ? `${neuf2 ? bt(a.id, 'precedent', undefined, dessin('precedent'), `Morceau précédent : ${a.nom}`, 'btn ic') : ''}${bt(a.id, 'lecture', undefined, dessin('lire'), `Lecture ou pause : ${a.nom}`, 'btn ic')}${neuf2 ? bt(a.id, 'suivant', undefined, dessin('suivant'), `Morceau suivant : ${a.nom}`, 'btn ic') : ''}${bt(a.id, 'verrouiller', undefined, dessin('cadenas'), `Verrouiller : ${a.nom}`, 'btn ic')}` : ''}</div>${pret2 && !neuf2 ? '<p class="dim foy-vd">Jeux, applis et sites : installe le nouveau compagnon sur ce PC.</p>' : ''}${['compagnon', 'cle'].includes(muet) ? '<p class="dim foy-vd">Lance une fois « Installer.bat » sur ce PC, session ouverte : Oryn pourra ensuite le commander.</p>' : ''}${options(a, L)}`];
  }
  const VOLETS = {
    jeux: a => `<form class="foy-f" data-cherchejeu="${esc(a.id)}"><input type="search" maxlength="40" enterkeyhint="search" autocomplete="off" data-cle="cj${esc(a.id)}" value="${esc(JX[a.id]?.q || '')}" placeholder="Jeu ou appli" aria-label="Chercher un jeu ou une appli"></form>${a.etat.allumee === false && a.genre !== 'pc' ? '<p class="dim foy-vd">Le PC s’allumera, et le jeu démarrera quand tu auras ouvert ta session.</p>' : ''}<div class="foy-li" data-jeux="${esc(a.id)}">${lesJeux(a.id)}</div>`,
    site: a => `<form class="foy-f" data-site="${esc(a.id)}"><input inputmode="url" maxlength="280" enterkeyhint="go" autocomplete="off" autocapitalize="none" data-cle="si${esc(a.id)}" value="${esc(mots['s' + a.id] || '')}" placeholder="youtube.com" aria-label="Site à ouvrir : ${esc(a.nom)}"><button class="btn ic pri" aria-label="Ouvrir"${occupe ? ' disabled' : ''}>${dessin('envoyer')}</button></form>`,
    autres: a => `<div class="foy-l">${bt(a.id, 'veille', undefined, dessin('lune') + 'Veille', `Mettre en veille : ${a.nom}`, 'btn')}${bt(a.id, 'ecran_off', undefined, dessin('noir') + 'Écran noir', `Éteindre l’écran : ${a.nom}`, 'btn')}${a.etat.version >= 2 ? bt(a.id, 'redemarrer', undefined, dessin('relance') + 'Redémarrer', `Redémarrer : ${a.nom}`, 'btn') : ''}${bt(a.id, 'eteindre', undefined, dessin('arret') + 'Éteindre', `Éteindre : ${a.nom}`, 'btn')}</div><p class="dim foy-vd">Le PC prévient 30 secondes avant, et on peut annuler devant l’écran. La veille se rallume plus sûrement qu’un arrêt complet.</p>`,
    chaines: () => `<form class="foy-f" data-filtre><input type="search" maxlength="40" enterkeyhint="search" autocomplete="off" data-cle="filtre" value="${esc(TL.q)}" placeholder="Chaîne ou programme" aria-label="Chercher une chaîne ou un programme"></form>${+heure(Date.now() / 1000).slice(0, 2) < 20 ? `<div class="chips" role="group" aria-label="Moment">${[['direct', 'En ce moment'], ['soir', 'Ce soir']].map(([k, n]) => `<button class="chip" data-quand="${k}" data-cle="q${k}" aria-pressed="${TL.quand === k}">${n}</button>`).join('')}</div>` : ''}<div class="foy-li" data-liste>${lignes()}</div>`,
    films: () => `<form class="foy-f" data-cherche><input type="search" maxlength="300" enterkeyhint="search" autocomplete="off" data-cle="cherche" value="${esc(FS.q)}" placeholder="Titre, ou lien YouTube ou Netflix" aria-label="Chercher un film ou une série"><button class="btn ic pri" aria-label="Chercher">${dessin('loupe')}</button></form><div class="chips" role="group" aria-label="Populaire en ce moment">${[['netflix', 'Netflix'], ['prime', 'Prime Video'], ['disney', 'Disney+'], ['crunchyroll', 'Crunchyroll']].map(([k, n]) => `<button class="chip" data-sur="${k}" data-cle="sur${k}" aria-pressed="${FS.sur === k}">${n}</button>`).join('')}</div>${FS.L || FS.vol || FS.dit ? '' : '<p class="dim foy-vd">Cherche un titre, ou touche un service pour voir ce qui y marche en ce moment.</p>'}<div class="foy-li" data-titres>${trouves()}</div>`,
    croix: a => plus().version >= 2 ? telecommande(a) : `<div class="foy-x" role="group" aria-label="Télécommande : ${esc(a.nom)}"><div class="foy-r">${T(a, 'haut', 'Haut')}${T(a, 'gauche', 'Gauche')}${T(a, 'ok', 'OK')}${T(a, 'droite', 'Droite')}${T(a, 'bas', 'Bas')}</div>${T(a, 'retour', 'Retour')}${T(a, 'accueil', 'Accueil')}</div>`,
    temps: a => `<div class="chips foy-d" role="group" aria-label="Durée">${DUREES.map(m => envoi({ minuteur: { appareil: a.id, minutes: m } }, `d${m}${a.id}`, enClair(m), '', 'chip')).join('')}</div>`,
    mot: a => `<form class="foy-f" data-mot="${esc(a.id)}"><input maxlength="80" enterkeyhint="send" autocomplete="off" data-cle="mot${esc(a.id)}" value="${esc(mots[a.id] || '')}" placeholder="${a.genre === 'google' ? 'Ce que l’enceinte doit dire' : 'Ton message'}" aria-label="Message : ${esc(a.nom)}"><button class="btn ic pri" aria-label="Envoyer"${occupe ? ' disabled' : ''}>${dessin('envoyer')}</button></form><div class="chips">${MOTS.map(m => bt(a.id, a.genre === 'google' ? 'annonce' : 'message', m, esc(m), '', 'chip')).join('')}</div>`
  };
  function options(a, L) {
    if (!plus()) return ''; const m = plus().minuteurs.find(x => x.appareil === a.id), q = ouvert[a.id], la = L.some(x => x.includes(`data-volet="${q}"`));
    return `${m ? `<div class="foy-m">${dessin('temps')}<span>${a.genre === 'google' ? 'S’arrête' : 'S’éteint'} ${m.reste < 60 ? 'dans moins d’une minute' : `dans ${enClair(Math.ceil(m.reste / 60))}`}</span>${envoi({ annuler_minuteur: m.id }, 'am' + a.id, 'Annuler', `Annuler la minuterie : ${a.nom}`, 'chip')}</div>` : ''}${L.length ? `<div class="foy-l">${L.join('')}</div>` : ''}${la ? `<div class="foy-p${neuf === a.id ? ' neuf' : ''}">${VOLETS[q](a)}</div>` : ''}`;
  }
  const tele = a => plus()?.version >= 2 ? [...(plus().tele ? [outil(a, 'chaines', 'Chaînes')] : []), outil(a, 'films', 'Films et séries')] : [];
  const DIT = { a_associer: 'À associer sur le PC de la maison', association: 'Association en cours', attente: 'Connexion…', absent: 'Hors de la maison' };
  const debit = v => (v >= 100 ? Math.round(v) : v).toLocaleString('fr-FR');
  function carte(a) {
    const e = a.etat, pret = ['connecte', 'veille'].includes(a.statut); let dit = DIT[a.statut] || a.detail || '', corps = '';
    if (pret) {
      if (a.genre === 'tv' || a.genre === 'player') { const tv = a.genre === 'tv'; dit = !e.allumee ? tv ? 'Éteinte' : 'Éteint' : e.ecran === false ? 'Écran noir, le son continue' : tv && e.chaine && TL.direct.L.find(c => c[0] === e.chaine)?.[1] || e.appli_nom || (tv ? 'Allumée' : 'Allumé'); corps = `${tv && plus()?.tele ? bandeCh() : ''}${e.allumee && plus() ? applis(a, tv ? E.etat.applis : plus().applis_player) : ''}${e.allumee && tv ? volume(a) : ''}<div class="foy-b">${marche(a)}${e.allumee ? bt(a.id, 'lecture', undefined, dessin('lire'), `Lecture : ${a.nom}`, 'btn ic') : ''}${e.allumee && a.genre === 'tv' ? bt(a.id, 'pause', undefined, dessin('pause'), `Pause : ${a.nom}`, 'btn ic') : ''}${e.allumee && !tv && plus() ? bt(a.id, 'moins', undefined, dessin('moins'), `Baisser le son : ${a.nom}`, 'btn ic') + bt(a.id, 'plus', undefined, dessin('plus'), `Monter le son : ${a.nom}`, 'btn ic') : ''}</div>${!e.allumee && tv && plus()?.version >= 2 ? options(a, tele(a)) : ''}${e.allumee ? options(a, [outil(a, 'croix', 'Télécommande'), ...(tv ? tele(a) : []), outil(a, 'temps', 'Éteindre dans…'), ...(tv ? [choisi(bt(a.id, 'ecran', e.ecran === false, dessin('noir') + 'Écran noir', '', 'btn foy-o'), e.ecran === false), outil(a, 'mot', 'Envoyer un mot')] : [])]) : ''}`; }
      if (a.genre === 'google') { const joue = e.lecture === 'lecture', la = e.lecture && e.lecture !== 'arret' && e.titre; dit = la ? `${joue ? 'Joue' : 'En pause'} : ${e.titre}` : 'Prêt'; corps = `${bande(a.id + 'radios', 'Radios', E.etat.radios.map(([k, n]) => choisi(bt(a.id, 'radio', k, esc(n), '', 'chip'), joue && e.radio === k)))}${volume(a)}${la ? `<div class="foy-b">${bt(a.id, joue ? 'pause' : 'lecture', undefined, dessin(joue ? 'pause' : 'lire') + (joue ? 'Pause' : 'Reprendre'))}${bt(a.id, 'arret', undefined, dessin('stop') + 'Arrêter')}</div>` : ''}${v4() ? `<div class="foy-b"><button class="btn pri en-ouvre" data-enceinte data-cle="enc${esc(a.id)}">${dessin('mot')}Demander à l’enceinte</button></div>${plus().minuteurs.filter(m => m.rappel).map(rang1).join('')}` : ''}${options(a, [...(la ? [outil(a, 'temps', 'Arrêter dans…')] : []), ...(plus()?.annonces ? [outil(a, 'mot', 'Dire un mot')] : [])])}`; }
      if ((a.genre === 'ordi' || a.genre === 'pc' && e.version) && v3()) [dit, corps] = ordinateur(a);
      else if (a.genre === 'ordi') { dit = e.allumee ? 'Allumé' : 'Éteint'; corps = `${e.compagnon ? volume(a) : ''}${e.allumee && !e.compagnon ? '' : `<div class="foy-b">${marche(a)}${e.allumee ? bt(a.id, 'verrouiller', undefined, dessin('cadenas'), `Verrouiller : ${a.nom}`, 'btn ic') + (plus() ? bt(a.id, 'lecture', undefined, dessin('lire'), `Lecture ou pause : ${a.nom}`, 'btn ic') + bt(a.id, 'veille', undefined, dessin('lune') + 'Veille', `Mettre en veille : ${a.nom}`) : '') : ''}</div>`}${e.allumee && e.compagnon ? options(a, [outil(a, 'temps', 'Éteindre dans…'), outil(a, 'mot', 'Envoyer un mot')]) : ''}`; }
      else if (a.genre === 'pc') { dit = e.batterie == null ? 'Allumé' : `Batterie ${e.batterie} %${e.secteur ? ', branché' : ''}`; corps = `${volume(a)}<div class="foy-b">${bt(a.id, 'verrouiller', undefined, dessin('cadenas') + 'Verrouiller')}${bt(a.id, 'ecran_off', undefined, 'Éteindre l’écran')}</div>`; }
      if (a.genre === 'freebox') dit = e.ligne === false ? 'Internet est coupé' : e.debit_down == null ? 'Connectée' : `Internet marche, ${debit(e.debit_down)} Mb/s reçus, ${debit(e.debit_up)} envoyés`;
    }
    return `<div class="tile foy-c"><div class="foy-t">${dessin(a.genre)}<span><b>${esc(a.nom)}</b><small>${esc(dit)}</small></span></div>${corps}</div>`;
  }
  const rang1 = m => `<div class="foy-m">${dessin('temps')}<span>${esc(m.nom.charAt(0).toUpperCase() + m.nom.slice(1))} dans ${m.reste < 60 ? 'moins d’une minute' : enClair(Math.ceil(m.reste / 60))}</span>${envoi({ annuler_minuteur: m.id }, 'am' + m.id, 'Annuler', `Annuler : ${m.nom}`, 'chip')}</div>`;
  /* les programmes de la maison, et le temps de TV des sept derniers jours */
  const JOUR = (d, long) => new Date(d + 'T12:00').toLocaleDateString('fr-FR', { weekday: long ? 'long' : 'short' }).replace('.', ''), maj1 = s => s[0].toUpperCase() + s.slice(1);
  /* « demain à 07:30 », « lundi à 07:30 » */
  const bientot = t => { const d = new Date(t * 1000), h = heure(t), j = Math.round((new Date(d).setHours(0, 0, 0, 0) - new Date().setHours(0, 0, 0, 0)) / 864e5); return `${j <= 0 ? 'aujourd’hui' : j === 1 ? 'demain' : j < 7 ? d.toLocaleDateString('fr-FR', { weekday: 'long' }) : d.toLocaleDateString('fr-FR', { day: 'numeric', month: 'long' })} à ${h}`; };
  const LJ = ['lun', 'mar', 'mer', 'jeu', 'ven', 'sam', 'dim'], joursDe = r => r.jours.length ? { 7: 'Tous les jours', 5: r.jours.includes(5) || r.jours.includes(6) ? '' : 'En semaine', 2: r.jours.includes(5) && r.jours.includes(6) ? 'Le week-end' : '' }[r.jours.length] || r.jours.map(j => LJ[j]).join(', ') : 'Une fois';
  function reveils() {
    const W = plus().reveils, p = W.liste.filter(r => r.prochain).sort((a, b) => a.prochain - b.prochain)[0];
    return `<div class="tile foy-c" data-carte="reveils"><div class="foy-t">${dessin('reveil')}<span><b>Réveils</b><small>${p ? `Le prochain sonne ${bientot(p.prochain)}` : W.liste.length ? 'Sur l’enceinte' : 'La radio ou une sonnerie douce, sur l’enceinte'}</small></span></div>${W.liste.length ? `<div>${W.liste.map(r => `<div class="li foy-ra${r.actif ? '' : ' non'}"><button data-reveil="${esc(r.id)}" data-cle="r${esc(r.id)}" aria-label="Modifier le réveil de ${esc(r.heure)}"><b>${esc(r.heure)}</b><small>${esc([r.nom !== 'Réveil' && r.nom, joursDe(r)].filter(Boolean).join(' · '))}</small></button><input type="checkbox" class="tgl" data-rv="${esc(r.id)}" data-cle="rt${esc(r.id)}" aria-label="Réveil de ${esc(r.heure)}"${r.actif ? ' checked' : ''}${occupe ? ' disabled' : ''}></div>`).join('')}</div>` : ''}<div class="foy-b"><button class="btn" data-reveil="" data-cle="r+">${dessin('plus')}Ajouter un réveil</button></div></div>`;
  }
  function routines() {
    const L = plus().programmes, nuit = L.find(p => p.id === '_nuit'), seules = L.filter(p => p.id !== '_nuit' && !p.scene_id), rang = s => { const D = L.filter(p => p.scene_id === s.id), manque = D.some(p => p.manque); return `<div class="li foy-ra"><button data-routine="${esc(s.id)}" data-cle="ro${esc(s.id)}" aria-label="Modifier : ${esc(s.nom)}">${dessin(s.picto)}<span><b>${esc(s.nom)}</b><small>${esc(D.length ? manque ? 'Choisis d’abord les téléphones de la maison, dans Oryn Maison' : D.map(p => p.quand).join(' · ') : 'À la main')}</small></span></button>${D.length ? `<input type="checkbox" class="tgl" data-prog="${esc(s.id)}" data-cle="p${esc(s.id)}" aria-label="${esc(s.nom)}, toute seule"${D.some(p => p.actif) ? ' checked' : ''}${occupe ? ' disabled' : ''}>` : ''}</div>`; };
    const suites = plus().minuteurs.filter(m => !m.appareil && !m.rappel), S = E.etat.scenes.slice().sort((a, b) => L.some(p => p.scene_id === b.id) - L.some(p => p.scene_id === a.id));
    return `<div class="tile foy-c" data-carte="routines"><div class="foy-t">${dessin('prog')}<span><b>Routines</b><small>Touche une routine pour la modifier</small></span></div>${suites.map(rang1).join('')}<div class="foy-b"><button class="btn pri" data-routine="" data-cle="ro+">${dessin('plus')}Créer une routine</button></div><div>${S.map(rang).join('')}${[...seules, ...(nuit ? [nuit] : [])].map(p => `<label class="li"><span class="t">${esc(p.nom)}<small>${esc(p.quand)}</small></span><input type="checkbox" class="tgl" data-prog="${esc(p.id)}" data-cle="p${esc(p.id)}"${p.actif ? ' checked' : ''}${occupe ? ' disabled' : ''}></label>`).join('')}</div></div>`;
  }
  /* un réveil sonne, ou va sonner de nouveau : tout en haut, avec de grands boutons */
  function alerte() {
    const { sonne: s, repete: r } = plus()?.reveils || {}; if (s) return `<div class="foy-re" role="alert">${dessin('reveil')}<span><b>${esc(s.heure)}</b><small>${esc(s.nom)} sonne</small></span><div>${envoi({ reveil_geste: 'repeter' }, 'rr', 'Encore 9 min')}${envoi({ reveil_geste: 'arreter' }, 'ra', 'Arrêter', '', 'btn pri')}</div></div>`;
    return r ? `<div class="foy-re">${dessin('reveil')}<span><b>${heure(r.a)}</b><small>${esc(r.nom)} sonnera de nouveau</small></span>${envoi({ reveil_geste: 'arreter' }, 'ra', 'Annuler')}</div>` : '';
  }
  let AT = null, atVol = null;
  /* les éditeurs : chargés, et l'atelier relu, à chaque ouverture */
  async function edite(quoi, id, avec) {
    if (atVol) return; atVol = true;
    try {
      if (!AT) { await app.charge('../maison-atelier'); AT = window.OrynMaisonAtelier({ esc, dessin, toast, feuille: app.feuille, fermer: app.fermer, confirmer: app.confirmer, reveils: () => plus()?.reveils?.liste || [], envoie: async o => { let bien = true; try { const r = DEMO ? simule(o) : await api('/api/maison', { method: 'POST', body: o }); if (r.dit) toast(r.dit); } catch (e) { bien = false; toast(raison(e)); } signature = ''; lire(); return bien; } }); }
      AT[quoi](DEMO ? FATELIER() : (await api('/api/maison/atelier')).atelier, id, avec);
    } catch (e) { toast(raison(e)); } atVol = null;
  }
  /* tout ce qu'on peut demander à l'enceinte. Le catalogue est relu au bout de dix minutes ; l'assistant s'en sert aussi, sans ouvrir la feuille */
  let EN = null, CA = null, caLu = 0; const parleur = () => E?.etat?.appareils.find(a => a.genre === 'google');
  const demande = async o => { try { return DEMO ? simule(o) : await api('/api/maison', { method: 'POST', body: o }); } catch (e) { throw Object.assign(Error('maison'), { dit: raison(e) }); } };
  async function catalogue() { if (DEMO) return FENCEINTE(); if (!CA || Date.now() - caLu > 6e5 || !CA.google.relie) { CA = (await api('/api/maison/enceinte')).enceinte; caLu = Date.now(); } return CA; }
  async function enceinte() {
    if (!EN) { await app.charge('../maison-enceinte'); EN = window.OrynMaisonEnceinte({ esc, dessin, toast, enClair, LS: app.LS, feuille: app.feuille, fermer: app.fermer, va: app.va, virgile: app.virgile, wiki: app.wiki, meteo: app.meteo, tache: app.tache, catalogue, etat: () => E?.etat, id: () => parleur()?.id, envoie: demande, relis: () => { signature = ''; lire(); }, reveil: () => edite('reveil', ''), routine: () => edite('routine', ''),
      cherche: async (genre, texte) => { if (DEMO) return [{ id: 'demo1', genre, nom: `${texte} (exemple)`, detail: 'Démonstration' }]; try { return (await api(`/api/maison/cherche?genre=${genre}&q=${encodeURIComponent(texte)}`)).cherche; } catch (e) { throw Object.assign(Error('maison'), { dit: raison(e) }); } } }); }
    return EN;
  }
  async function demander(cat) { if (atVol) return; atVol = true; try { await (await enceinte()).ouvre(cat); } catch (e) { toast(e.dit || raison(e)); } atVol = null; }
  /* « Ok Google » : la liaison avec Google Home */
  let GH = null;
  async function googleHome() { try { if (!GH) { await app.charge('../maison-google'); GH = window.OrynMaisonGoogle({ esc, toast, api, demo: DEMO, base: app.base(), errTx: app.errTx, feuille: app.feuille, confirmer: app.confirmer, noms: () => ({ pc: E?.etat?.appareils.find(a => a.genre === 'ordi')?.nom, scene: E?.etat?.scenes[0]?.nom }) }); } await GH.ouvre(); } catch (e) { toast(app.errTx(e)); } }
  function programmes(L) {
    return L.length ? `<div class="tile foy-c"><div class="foy-t">${dessin('prog')}<span><b>Programmes</b><small>Pour en créer un, ouvre Oryn Maison sur le PC</small></span></div><div>${L.map(p => `<label class="li"><span class="t">${esc(p.nom)}<small>${esc(p.manque ? 'Choisis d’abord les téléphones de la maison, dans Oryn Maison' : p.quand + (p.scene ? ` : ${p.scene}` : ''))}</small></span><input type="checkbox" class="tgl" data-prog="${esc(p.id)}" data-cle="p${esc(p.id)}"${p.actif ? ' checked' : ''}${occupe || p.manque && !p.actif ? ' disabled' : ''}></label>`).join('')}</div></div>` : '';
  }
  function temps(U) {
    const max = Math.max(60, ...U.map(u => u[1])), [d, m] = U[jour] || U.at(-1), total = U.reduce((a, u) => a + u[1], 0);
    return `<div class="tile foy-c"><div class="foy-t">${dessin('barres')}<span><b>Temps de TV</b><small>${total ? `${enClair(total)} en sept jours` : 'Le compte commence : rien encore cette semaine'}</small></span></div><div class="foy-g"><p aria-live="polite">${jour === 6 ? 'Aujourd’hui' : maj1(JOUR(d, 1))} <b>${m ? enClair(m) : 'rien'}</b></p><div class="foy-j" role="group" aria-label="Temps de TV par jour">${U.map(([j, v], i) => `<button data-jour="${i}" data-cle="j${i}" aria-pressed="${i === jour}" aria-label="${maj1(JOUR(j, 1))} : ${v ? enClair(v) : 'rien'}"><span><i style="height:${v ? Math.max(4, Math.round(100 * v / max)) : 0}%"></i></span>${JOUR(j).slice(0, 1).toUpperCase()}</button>`).join('')}</div></div></div>`;
  }
  /* sur grand écran, trois colonnes indépendantes : ouvrir un volet n'étire pas les cartes voisines. La place dépend du genre, jamais de l'état : rien ne saute */
  const large = matchMedia('(min-width:1160px)'), POIDS = { tv: 5, google: 4, player: 3.5, prog: 4, routines: 7, reveils: 3, temps: 3.5, freebox: 1 };
  function ranger(L) {
    if (!large.matches || L.length < 4) return `<div class="fx-g foy-3">${L.map(x => x[1]).join('')}</div>`; const C = [0, 1, 2].map(() => ({ p: 0, h: '' }));
    for (const [g, h] of L) { const c = C.reduce((a, b) => b.p < a.p ? b : a); c.p += POIDS[g] || 3; c.h += h; } return `<div class="fx-g foy-3">${C.map(c => `<div class="foy-k">${c.h}</div>`).join('')}</div>`;
  }
  large.addEventListener('change', () => { if (E && app.actif()) peindre(true); });
  function peindre(force) {
    if (!force && (retouche || doigt || hote.contains(document.activeElement) && document.activeElement.closest('.foy-f') && document.activeElement.type !== 'submit' || hote.contains(document.activeElement) && document.activeElement.type === 'range' && Date.now() - glisse < 1500)) return;
    let h = '';
    if (panne === 'absente' && !E) h = '';
    else if (!E) h = panne ? `<div class="banner"><span>${esc(panne)}</span></div>` : '';
    else if (!E.relie) h = `<details class="aide foy-a"><summary>Commander ma maison d’ici</summary><p>Télévision, enceinte, ordinateurs : Oryn peut les commander par le PC de la maison. Sur ce PC, ouvre Oryn Maison, puis Réglages, et choisis « Relier à Oryn ».</p></details>`;
    else {
      const s = E.etat, ici = E.branche && s && !panne;
      h = `<div class="foy-h"><h2>Chez moi</h2><span class="foy-e${ici && s.maison ? ' on' : ''}">${esc(panne || (!E.branche ? 'Le PC de la maison est éteint ou hors ligne' : s.demo ? 'Appareils simulés' : s.maison ? 'En direct' : 'Le PC n’est pas à la maison'))}</span></div>`;
      if (ici && s.maison) h += `${alerte()}<div class="foy-s" role="group" aria-label="Scènes">${s.scenes.map(x => `<button class="btn" data-mc="${esc(JSON.stringify({ scene: x.id }))}" data-cle="s${esc(x.id)}"${occupe === 's' + x.id || s.en_cours === x.id ? ' aria-busy="true"' : ''}${occupe ? ' disabled' : ''}>${dessin(x.picto)}${esc(x.nom)}</button>`).join('')}${s.annulable ? `<button class="btn ghost" data-mc='{"annuler":true}' data-cle="annuler"${occupe ? ' disabled' : ''}>Annuler la scène</button>` : ''}</div>${ranger([...s.appareils.map(a => [a.genre, carte(a)]), ...(v3() ? [['reveils', reveils()], ['routines', routines()]] : []), ...(s.plus ? [...(v3() ? [] : [['prog', programmes(s.plus.programmes)]]), ['temps', temps(s.plus.usage)]] : [])])}${s.plus ? '' : '<p class="dim foy-n">Télécommande, minuterie et programmes : relance Oryn Maison sur le PC pour les avoir ici.</p>'}`;
      h += `<details class="aide foy-a"${reglages ? ' open' : ''}><summary>Accès à la maison</summary><label class="li"><span class="t">Ma TV peut commander la maison<small>Depuis Oryn TV, dans la tuile Maison</small></span><input type="checkbox" class="tgl" id="mcTv"${E.tv ? ' checked' : ''}></label><div class="li"><span class="t">Google Home<small>« Ok Google, allume le PC », « active Soirée film »</small></span><button class="btn" id="mcGoogle">Ouvrir</button></div><button class="btn ghost" id="mcOubli">${ic('trash')}Retirer le PC de la maison</button></details>`;
    }
    if (h === signature) return; signature = h;
    const f = document.activeElement?.dataset?.cle, defile = hote.querySelector('.foy-s')?.scrollLeft || 0, bandes = [...hote.querySelectorAll('[data-bande]')].map(b => [b.dataset.bande, b.scrollLeft]); hote.hidden = !h; hote.innerHTML = h;
    if (defile) hote.querySelector('.foy-s').scrollLeft = defile; for (const [k, x] of bandes) if (x) { const b = hote.querySelector(`[data-bande="${CSS.escape(k)}"]`); if (b) b.scrollLeft = x; } neuf = '';
    if (f) { const b = [...hote.querySelectorAll('[data-cle]')].find(b => b.dataset.cle === f); b?.focus({ preventScroll: true }); if (b?.maxLength > 0) b.setSelectionRange(b.value.length, b.value.length); }
  }

  /* ---------- gestes ---------- */
  let glisse = 0, reglages = false, repete = 0, tenue = false;
  /* garder le doigt sur une flèche, le son ou une chaîne : la touche se répète */
  const TIENT = new Set(['haut', 'bas', 'gauche', 'droite', 'son_plus', 'son_moins', 'chaine_plus', 'chaine_moins', 'effacer']), lache = () => { clearTimeout(repete); repete = 0; doigt = null; };
  hote.addEventListener('pointerdown', e => {
    const k = e.target.closest('[data-touche]'), v = e.target.closest('[data-pave]'); tenue = false;
    if (v) { doigt = { id: v.dataset.pave, x: e.clientX, y: e.clientY, t: Date.now(), loin: 0 }; try { v.setPointerCapture(e.pointerId); } catch { /* pointeur déjà parti */ } return; }
    if (!k || !TIENT.has(k.dataset.touche) || e.button) return; doigt = {}; const suite = () => { tenue = true; if (pressees < 3) touche(k.dataset.de, k.dataset.touche); repete = setTimeout(suite, 170); }; repete = setTimeout(suite, 420);
  });
  hote.addEventListener('pointermove', e => { if (!doigt?.id) return; const dx = e.clientX - doigt.x, dy = e.clientY - doigt.y; doigt.x = e.clientX; doigt.y = e.clientY; doigt.loin += Math.abs(dx) + Math.abs(dy); if (doigt.loin > 6) pointe(doigt.id, dx * 2.4, dy * 2.4); });
  addEventListener('pointerup', () => { if (doigt?.id && doigt.loin <= 6 && Date.now() - doigt.t < 400) appuie({ appareil: doigt.id, action: 'clic' }); lache(); }); addEventListener('pointercancel', lache); addEventListener('blur', lache);
  hote.addEventListener('contextmenu', e => { if (e.target.closest('.foy-tl')) e.preventDefault(); });
  hote.addEventListener('click', e => {
    const k = e.target.closest('[data-touche]'); if (k) { if (tenue) { tenue = false; return; } return touche(k.dataset.de, k.dataset.touche); }
    const c = e.target.closest('[data-ch]'); if (c) return lance({ appareil: tvDe().id, action: 'chaine', valeur: +c.dataset.ch }, 'ch' + c.dataset.ch);
    const f = e.target.closest('[data-fav]'); if (f) { const n = +f.dataset.fav, oui = !plus().favorites.includes(n), o = { favori: n, actif: oui }; if (!DEMO) plus().favorites = [...plus().favorites.filter(x => x !== n), ...(oui ? [n] : [])]; peindre(true); file = file.then(() => DEMO ? simule(o) : api('/api/maison', { method: 'POST', body: o })).then(() => toast(oui ? 'Ajoutée à tes chaînes' : 'Retirée de tes chaînes'), e => toast(raison(e))).finally(lire); return; }
    const g = e.target.closest('[data-reveil],[data-routine]'); if (g) return 'reveil' in g.dataset ? edite('reveil', g.dataset.reveil) : edite('routine', g.dataset.routine);
    if (e.target.closest('[data-enceinte]')) return demander();
    const y = e.target.closest('[data-toutjeu]'); if (y) { JX[y.dataset.toutjeu].tout = true; return peindre(true); }
    const x1 = e.target.closest('[data-quitte]'); if (x1) { const a = E.etat.appareils.find(a => a.id === x1.dataset.quitte); return app.confirmer(`Fermer ${a.etat.jeu} sur ${a.nom} ? Ce qui n’est pas sauvegardé peut être perdu.`, 'Fermer', () => ordre({ appareil: a.id, action: 'fermer' }, 'qj' + a.id)); }
    const l = e.target.closest('[data-lance]'); if (l) { const o = JSON.parse(l.dataset.lance); if (o.action === 'lancer') return lance(o, l.dataset.cle, `${l.dataset.nom} se lance`); return lance(o, l.dataset.cle, o.action === 'titre' ? 'Ça se lance sur la TV' : 'L’appli s’ouvre : choisis le titre sur la TV'); }
    const d = e.target.closest('[data-mode]'); if (d) { const { de, mode: m } = d.dataset; mode[de] = mode[de] === m ? '' : m; peindre(true); if (mode[de] === 'clavier') hote.querySelector(`[data-ecrit="${CSS.escape(de)}"] input`)?.focus(); return; }
    const w = e.target.closest('[data-quand]'); if (w) { TL.quand = w.dataset.quand; TL.n = 12; peindre(true); return suivre(); }
    if (e.target.closest('[data-suite]')) { TL.n += 30; peindre(true); return logos(); }
    const u = e.target.closest('[data-sur]'); if (u) { FS.q = ''; return chercher(u.dataset.sur); }
    const o = e.target.closest('[data-volet]'); if (o) { const { de, volet } = o.dataset; ouvert[de] = ouvert[de] === volet ? '' : volet; neuf = de; peindre(true); if (ouvert[de] && !large.matches) enVue(volet); if (volet === 'mot' && ouvert[de]) hote.querySelector(`[data-mot="${CSS.escape(de)}"] input`)?.focus(); if (volet === 'jeux' && ouvert[de]) jeux(de); if (volet === 'site' && ouvert[de]) hote.querySelector(`[data-site="${CSS.escape(de)}"] input`)?.focus(); if (volet === 'chaines') { TL.q = ''; TL.n = 12; peindre(true); suivre(); logos(); } return; }
    const j = e.target.closest('[data-jour]'); if (j) { jour = +j.dataset.jour; return peindre(true); }
    const b = e.target.closest('[data-mc]'); if (b) { const x = JSON.parse(b.dataset.mc); if (x.minuteur) ouvert[x.minuteur.appareil] = ''; return ordre(x, b.dataset.cle); }
    if (e.target.closest('#mcGoogle')) return googleHome();
    if (e.target.closest('#mcOubli')) app.confirmer('Retirer le PC de la maison ? L’app et la TV ne pourront plus commander tes appareils. Tu pourras le relier à nouveau.', 'Retirer', async () => { if (DEMO) return toast('Mode démo'); try { await api('/api/maison/acces', { method: 'DELETE' }); toast('PC de la maison retiré'); } catch (x) { toast(app.errTx(x)); } lire(); });
  });
  hote.addEventListener('toggle', e => { if (e.target.matches?.('.foy-a')) reglages = e.target.open; }, true);
  hote.addEventListener('submit', async e => {
    if (e.target.dataset.cherchejeu) { e.preventDefault(); return document.activeElement.blur(); }
    if (e.target.dataset.site) { e.preventDefault(); const de = e.target.dataset.site, u = (mots['s' + de] || '').trim().replace(/^http:/i, 'https:'); if (u && await ordre({ appareil: de, action: 'site', valeur: /^https:\/\//i.test(u) ? u : 'https://' + u }, 'si' + de)) { mots['s' + de] = ''; signature = ''; peindre(true); toast('Le site s’ouvre sur le PC'); } return; }
    if (e.target.matches('[data-filtre]')) { e.preventDefault(); return document.activeElement.blur(); }
    if (e.target.matches('[data-cherche]')) { e.preventDefault(); document.activeElement.blur(); return chercher(); }
    if (e.target.dataset.ecrit) { e.preventDefault(); const de = e.target.dataset.ecrit, t = (mots['e' + de] || '').trim(); if (!t) return; mots['e' + de] = ''; e.target.querySelector('input').value = ''; signature = ''; return appuie({ appareil: de, action: 'texte', valeur: t }); }
    const id = e.target.dataset.mot, dit = (mots[id] || '').trim(); e.preventDefault(); if (!id || !dit) return;
    const a = E.etat.appareils.find(x => x.id === id); if (a && await ordre({ appareil: id, action: a.genre === 'google' ? 'annonce' : 'message', valeur: dit }, 'mot' + id)) { mots[id] = ''; signature = ''; peindre(true); toast('C’est envoyé'); }
  });
  /* au clavier, les flèches guident la télécommande */
  hote.addEventListener('keydown', e => { const r = e.target.closest?.('.foy-x'), k = { ArrowUp: 'haut', ArrowDown: 'bas', ArrowLeft: 'gauche', ArrowRight: 'droite' }[e.key]; if (!r || !k) return; e.preventDefault(); const b = r.querySelector(`[data-touche=${k}]`); b?.focus(); b?.click(); });
  hote.addEventListener('input', e => { const m = e.target.closest('[data-mot]'), t = e.target.closest('[data-ecrit]'); if (m) mots[m.dataset.mot] = e.target.value; if (t) mots['e' + t.dataset.ecrit] = e.target.value;
    const si = e.target.closest('[data-site]'), cj = e.target.closest('[data-cherchejeu]'); if (si) mots['s' + si.dataset.site] = e.target.value; if (cj) { const id = cj.dataset.cherchejeu; (JX[id] = JX[id] || { L: null, lu: 0 }).q = e.target.value; hote.querySelector(`[data-jeux="${CSS.escape(id)}"]`).innerHTML = lesJeux(id); return; }
    if (e.target.closest('[data-filtre]')) { TL.q = e.target.value; TL.n = 12; liste(); return logos(); } if (e.target.closest('[data-cherche]')) { FS.q = e.target.value; return; } if (!e.target.dataset.vol) return; glisse = Date.now(); retouche = 1; e.target.nextElementSibling.textContent = e.target.value; });
  hote.addEventListener('change', async e => {
    const v = e.target.dataset.vol; if (v) { retouche = 0; glisse = 0; return ordre({ appareil: v, action: 'volume', valeur: +e.target.value }, 'vol' + v); }
    if (e.target.dataset.rv) { const { prochain, ...r } = plus().reveils.liste.find(r => r.id === e.target.dataset.rv); return ordre({ reveil: { ...r, actif: e.target.checked } }, 'rt' + r.id); }
    if (e.target.dataset.prog) return ordre({ programme: e.target.dataset.prog, actif: e.target.checked }, 'p' + e.target.dataset.prog);
    if (e.target.id !== 'mcTv') return; const oui = e.target.checked;
    try { if (DEMO) FAUX.tv = oui; else await api('/api/maison/tv', { method: 'PUT', body: { oui } }); toast(oui ? 'Ta TV peut commander la maison' : 'Ta TV ne peut plus commander la maison'); } catch (x) { toast(x.code === 'tv_absente' ? 'Relie d’abord ta TV : sur Oryn TV, choisis « Relier Oryn ».' : app.errTx(x)); }
    signature = ''; lire();
  });
  document.addEventListener('visibilitychange', () => { if (!document.hidden && app.actif()) lire(); });

  /* le PC de la maison demande l'accès : on montre son code, à comparer avec celui affiché là-bas */
  function relier(empreinte) {
    let hex = ''; try { hex = [...atob(empreinte.replace(/-/g, '+').replace(/_/g, '/'))].map(c => c.charCodeAt(0).toString(16).padStart(2, '0')).join(''); } catch { /* lien abîmé */ }
    if (hex.length !== 64 || propose === hex) return; propose = hex;
    app.feuille('Relier le PC de la maison', `<p style="margin:0">Vérifie que le PC affiche <b>exactement ce code</b> :</p><div class="foy-code">${hex.slice(0, 3).toUpperCase()} ${hex.slice(3, 6).toUpperCase()}</div><p class="dim" style="margin:0">Oryn pourra commander les appareils de ta maison à travers lui. Un PC déjà relié sera remplacé.</p><div class="row" style="justify-content:flex-end"><button class="btn" data-act="close">Annuler</button><button class="btn pri" id="mcOui">Autoriser</button></div>`, s => {
      s.querySelector('#mcOui').onclick = async e => { e.target.disabled = true; try { await api('/api/maison/acces', { method: 'PUT', body: { empreinte: hex } }); app.fermer(); toast('PC de la maison relié'); signature = ''; setTimeout(lire, 1500); setTimeout(lire, 6000); } catch (x) { propose = ''; e.target.disabled = false; toast(app.errTx(x)); } };
    });
  }
  return { ouvre: (quoi, ...x) => quoi === 'enceinte' ? demander(x[0]) : edite(quoi, ...x), enceinte: async () => { const [X, C] = await Promise.all([enceinte(), catalogue()]); return { X, C }; }, cherche: async (genre, texte) => DEMO ? [] : (await api(`/api/maison/cherche?genre=${genre}&q=${encodeURIComponent(texte)}`)).cherche, jeux: async id => DEMO ? FJEUX : (await api('/api/maison/jeux?de=' + encodeURIComponent(id))).jeux, rend: () => { if (!minuterie && !enVol && !occupe) lire(); else peindre(); }, relier,
    /* pour l'assistant, dans la journée fictive : le même état et les mêmes ordres simulés */
    ...(DEMO ? { lit: () => FAUX, agit: o => simule(o) } : {}) };
};
