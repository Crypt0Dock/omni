/* LA MAISON CONNECTÉE : en haut de la rubrique Maison, les scènes et les appareils de chez toi, commandés par le PC de la maison (Oryn Maison).
   L'état est demandé toutes les trois secondes, seulement tant que cet écran est ouvert ; rien n'est gardé sur l'appareil.
   window.OrynMaison(hote, app) → { rend(), relier(empreinte) } ; app : ce que la page prête (api, esc, ic, toast, feuilles…). */
window.OrynMaison = (hote, app) => {
  'use strict';
  const { api, esc, ic, toast, DEMO } = app, CADENCE = 3000;
  const P = { film: '<rect x="3" y="5" width="18" height="14" rx="3"/><path d="M8 5v14M16 5v14M3 12h18"/>', note: '<path d="M9 18V6l10-2v12"/><circle cx="6.5" cy="18" r="2.5"/><circle cx="16.5" cy="16" r="2.5"/>', muet: '<path d="M4 10v4h4l5 4V6l-5 4zM17 10l4 4M21 10l-4 4"/>', table: '<path d="M7 3v7a2 2 0 0 0 4 0V3M9 12v9M17 3c-2 2-2.500 5-2 9h2zM17 12v9"/>', soleil: '<circle cx="12" cy="12" r="4"/><path d="M12 3v2M12 19v2M3 12h2M19 12h2M5.600 5.600L7 7M17 17l1.400 1.400M18.400 5.600L17 7M7 17l-1.400 1.400"/>', porte: '<path d="M14 4H6v16h8M11 12h10M18 9l3 3-3 3"/>', lune: '<path d="M19 14.500A7.500 7.500 0 0 1 9.500 5 7.500 7.500 0 1 0 19 14.500z"/>', arret: '<path d="M12 4v8M7 7a7 7 0 1 0 10 0"/>', etoile: '<path d="M12 4l2.400 5 5.600.700-4 3.900 1 5.400-5-2.700-5 2.700 1-5.400-4-3.900 5.600-.700z"/>', coeur: '<path d="M12 20S4 15 4 9.500A4 4 0 0 1 12 8a4 4 0 0 1 8 1.500C20 15 12 20 12 20z"/>', ordi: '<rect x="3" y="5" width="18" height="12" rx="2"/><path d="M8 21h8M12 17v4"/>', tv: '<rect x="3" y="6" width="18" height="12" rx="2"/><path d="M8 21h8M9 3l3 3 3-3"/>',
    google: '<rect x="7" y="3" width="10" height="18" rx="5"/><path d="M10 8h.01M12 8h.01M14 8h.01"/>', player: '<rect x="3" y="9" width="18" height="7" rx="3"/><path d="M7 12.500h.01M11 12.500h6"/>', freebox: '<path d="M4 10a12 12 0 0 1 16 0M7 13.500a7.500 7.500 0 0 1 10 0M10 17a3 3 0 0 1 4 0"/>', stop: '<rect x="7" y="7" width="10" height="10" rx="2"/>', lire: '<path d="M8 5l11 7-11 7z"/>', pause: '<path d="M8 5v14M16 5v14"/>', cadenas: '<rect x="5" y="11" width="14" height="9" rx="2"/><path d="M8 11V8a4 4 0 0 1 8 0v3"/>', son: '<path d="M4 10v4h4l5 4V6l-5 4zM16.500 9a4 4 0 0 1 0 6"/>',
    croix: '<rect x="7" y="2.500" width="10" height="19" rx="4"/><path d="M12 6.500v5M9.500 9h5M12 16.500h.01"/>', temps: '<circle cx="12" cy="13.500" r="7.500"/><path d="M12 9.500v4l2.500 2M9.500 2.500h5"/>', noir: '<rect x="3" y="5" width="18" height="12" rx="2"/><path d="M8 21h8M5 3l14 16"/>', mot: '<path d="M20 5H4v11h4v4l5-4h7z"/>', prog: '<rect x="4" y="5" width="16" height="15" rx="3"/><path d="M8 3v4M16 3v4M4 10h16M9 15l2 2 4-4"/>', barres: '<path d="M5 20v-7M12 20V5M19 20v-10"/>',
    haut: '<path d="M6 15l6-6 6 6"/>', bas: '<path d="M6 9l6 6 6-6"/>', gauche: '<path d="M15 6l-6 6 6 6"/>', droite: '<path d="M9 6l6 6-6 6"/>', retour: '<path d="M8 5L4 9l4 4M4 9h11a5 5 0 0 1 0 10h-4"/>', accueil: '<path d="M4 11l8-7 8 7v9h-5v-5H9v5H4z"/>', envoyer: '<path d="M5 12h13M12 6l6 6-6 6"/>', plus: '<path d="M12 5v14M5 12h14"/>', moins: '<path d="M5 12h14"/>',
    recul: '<path d="M11 6l-7 6 7 6zM20 6l-7 6 7 6z"/>', avance: '<path d="M4 6l7 6-7 6zM13 6l7 6-7 6z"/>', infos: '<circle cx="12" cy="12" r="8.500"/><path d="M12 11v5M12 8h.01"/>', menu: '<path d="M4 8h9M17 8h3M4 16h3M11 16h9"/><circle cx="15" cy="8" r="2"/><circle cx="9" cy="16" r="2"/>', guide: '<rect x="4" y="5" width="16" height="14" rx="2"/><path d="M4 10h16M10 10v9"/>', sortir: '<path d="M7 7l10 10M17 7L7 17"/>', loupe: '<circle cx="11" cy="11" r="6.500"/><path d="M16 16l4 4"/>',
    chaines: '<rect x="3" y="7" width="18" height="12" rx="2"/><path d="M8 3l4 4 4-4M7 11h5M7 15h8"/>', chiffres: '<path d="M6 6h.01M12 6h.01M18 6h.01M6 12h.01M12 12h.01M18 12h.01M6 18h.01M12 18h.01M18 18h.01"/>', pave: '<rect x="4" y="5" width="16" height="14" rx="3"/><path d="M11 10l6 2.500-2.600 1-1 2.500z"/>', clavier: '<rect x="3" y="6" width="18" height="12" rx="2"/><path d="M7 10h.01M11 10h.01M15 10h.01M8 14h8"/>', derniere: '<path d="M4 12a8 8 0 1 0 2.500-5.800M4 4v4h4M12 8v4l3 2"/>', effacer: '<path d="M9 6h11v12H9l-5-6zM12 10l4 4M16 10l-4 4"/>' };
  P.pc = P.ordi; P.films = P.film;
  const dessin = n => `<svg class="i" viewBox="0 0 24 24" aria-hidden="true">${P[n] || P.etoile}</svg>`;
  let E = null, panne = '', minuterie = 0, tour = 0, signature = '', enVol = false, occupe = '', retouche = 0, propose = '', ouvert = {}, neuf = '', doigt = null, jour = 6, pressees = 0, file = Promise.resolve();
  const mots = {};   // les petits mots en cours d'écriture : une mise à jour de l'écran ne les efface pas

  /* la maison de la journée fictive : elle obéit, sans rien toucher */
  const FAUX = DEMO && { relie: true, branche: true, tv: true, etat: { maison: true, demo: true, annulable: false, scenes: [['film', 'Soirée film'], ['note', 'Musique'], ['muet', 'Silence'], ['porte', 'Je pars'], ['lune', 'Bonne nuit']].map(([picto, nom]) => ({ id: picto, nom, picto })), radios: [['fip', 'FIP'], ['inter', 'France Inter'], ['info', 'franceinfo'], ['musique', 'France Musique']], applis: [['netflix', 'Netflix'], ['youtube', 'YouTube'], ['com.disney.disneyplus-prod', 'Disney+'], ['canal', 'CANAL+'], ['arte', 'ARTE'], ['spotify', 'Spotify']],
    plus: { version: 2, tele: true, box: false, favorites: [], annonces: true, applis_player: [], minuteurs: [], usage: [95, 140, 62, 0, 185, 210, 48].map((m, i) => [new Date(Date.now() - (6 - i) * 864e5).toLocaleDateString('sv'), m]), programmes: [{ id: '_nuit', nom: 'Nuit douce', quand: 'De 22:30 à 08:00, la musique démarre à 25 au plus', actif: true }, { id: 'reveil', nom: 'Réveil en semaine', quand: 'En semaine à 07:30', scene: 'Réveil doux', actif: false }, { id: 'soir', nom: 'Extinction du soir', quand: 'Tous les jours à 00:30', scene: 'Bonne nuit', actif: true }] },
    appareils: [{ id: 'tv', genre: 'tv', nom: 'TV du salon', statut: 'connecte', etat: { allumee: true, ecran: true, volume: 14, muet: false, appli_nom: 'Netflix' } }, { id: 'google', genre: 'google', nom: 'Enceinte', statut: 'connecte', etat: { volume: 30, muet: false, lecture: 'lecture', titre: 'FIP', radio: 'fip' } }, { id: 'fixe', genre: 'ordi', nom: 'PC fixe', statut: 'veille', etat: { allumee: false } }, { id: 'freebox', genre: 'freebox', nom: 'Box', statut: 'connecte', etat: { ligne: true, debit_down: 42.5, debit_up: 3.1 } }] } };
  const GUIDE = [[1, 'TF1', 'Le grand voyage', 'Film'], [2, 'France 2', 'Un soir à l’opéra', 'Spectacle'], [3, 'France 3', 'Les îles du Ponant', 'Documentaire'], [5, 'France 5', 'La science en marche', 'Magazine'], [6, 'M6', 'Le meilleur atelier', 'Divertissement'], [7, 'Arte', 'Nuits polaires', 'Documentaire'], [10, 'TMC', 'La brigade du port', 'Série'], [12, 'Gulli', 'Les petits robots', 'Jeunesse'], [13, 'BFM TV', 'Le direct', 'Information'], [21, 'La chaîne L’Équipe', 'Cyclo-cross', 'Sport']];
  const FILMS = [['Stranger Things', 2016, 'Série', 'Drame', [{ nom: 'Netflix', appli: 'netflix', titre: 'netflix:80057281' }]], ['Le Voyage dans la Lune', 1902, 'Film', 'Science-fiction', [{ nom: 'Prime Video', appli: 'amazon', titre: 'prime:amzn1.dv.gti.00000000-0000-0000-0000-000000000000' }]], ['Free Solo', 2018, 'Film', 'Documentaire', [{ nom: 'Disney+', appli: 'com.disney.disneyplus-prod' }]]].map(([nom, annee, genre, style, offres]) => ({ nom, annee, genre, style, offres, affiche: '' }));
  const fauxGuide = soir => { const m = Math.floor(Date.now() / 1000), d = soir ? m + 14400 : m; return { suite: null, chaines: GUIDE.map(([n, nom, t, g], i) => [n, nom, t, g, d - 600 * (i % 5 + 1), d + 900 * (i % 4 + 1), 'La suite', d + 900 * (i % 4 + 1), false]) }; };
  function simule(o) {
    const e = FAUX.etat, a = e.appareils.find(x => x.id === o.appareil), t = a?.etat, v = o.valeur, L = e.plus.minuteurs;
    if (o.minuteur) { const { appareil: i, minutes } = o.minuteur; e.plus.minuteurs = [...L.filter(m => m.appareil !== i), { id: 'm' + i, appareil: i, nom: '', reste: minutes * 60 }]; }
    if (o.annuler_minuteur) e.plus.minuteurs = L.filter(m => m.id !== o.annuler_minuteur);
    if (o.favori) e.plus.favorites = [...e.plus.favorites.filter(n => n !== o.favori), ...(o.actif ? [o.favori] : [])];
    if (['chaine', 'titre', 'appli'].includes(o.action)) { t.allumee = true; a.statut = 'connecte'; t.chaine = null; e.plus.box = o.action === 'chaine'; }
    if (o.programme) e.plus.programmes.find(p => p.id === o.programme).actif = o.actif;
    if (a) ({ allumer: () => { t.allumee = true; a.statut = 'connecte'; }, eteindre: () => { t.allumee = false; a.statut = 'veille'; }, volume: () => { t.volume = v; }, muet: () => { t.muet = v; }, radio: () => { t.radio = v; t.titre = e.radios.find(r => r[0] === v)[1]; t.lecture = 'lecture'; }, pause: () => { t.lecture = 'pause'; }, lecture: () => { t.lecture = 'lecture'; }, arret: () => { t.lecture = 'arret'; t.radio = null; t.titre = ''; }, appli: () => { t.appli_nom = e.applis.find(x => x[0] === v)?.[1] || t.appli_nom; }, ecran: () => { t.ecran = v; }, chaine: () => { t.chaine = v; t.appli_nom = 'Box Free'; }, titre: () => { t.appli_nom = { netflix: 'Netflix', prime: 'Prime Video', youtube: 'YouTube' }[String(v).split(':')[0]]; } })[o.action]?.();
    return { ok: true, dit: o.scene ? 'Scène jouée (démo)' : '' };
  }

  /* ---------- lire et commander ---------- */
  async function lire() {
    const n = ++tour; clearTimeout(minuterie); minuterie = 0; enVol = true;
    try { const r = DEMO ? FAUX : await api('/api/maison'); if (n !== tour) return; E = r; panne = ''; } catch (e) { if (n !== tour) return; panne = e.code === 'network' ? 'Serveur injoignable. Vérifie ta connexion.' : e.code === 'maison_absente' || e.status === 404 ? 'absente' : 'La maison ne répond pas pour l’instant.'; }
    if (panne === 'absente') E = null; enVol = false; tard(); peindre(); suivre(); if (!DEMO && app.actif() && !document.hidden) minuterie = setTimeout(lire, E?.branche ? CADENCE : CADENCE * 4);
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
  const enVue = q => { const p = ['croix', 'chaines', 'films'].includes(q) && hote.querySelector('.foy-p'); if (p && p.getBoundingClientRect().bottom > innerHeight - 100) p.scrollIntoView({ block: 'start', behavior: matchMedia('(prefers-reduced-motion:reduce)').matches ? 'auto' : 'smooth' }); };
  /* les options d'un appareil : un bouton chacune, et un seul volet ouvert à la fois */
  const plus = () => E.etat.plus, choisi = (b, oui) => b.replace('<button', `<button aria-pressed="${!!oui}"`);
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
  const VOLETS = {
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
      if (a.genre === 'google') { const joue = e.lecture === 'lecture', la = e.lecture && e.lecture !== 'arret' && e.titre; dit = la ? `${joue ? 'Joue' : 'En pause'} : ${e.titre}` : 'Prêt'; corps = `${bande(a.id + 'radios', 'Radios', E.etat.radios.map(([k, n]) => choisi(bt(a.id, 'radio', k, esc(n), '', 'chip'), joue && e.radio === k)))}${volume(a)}${la ? `<div class="foy-b">${bt(a.id, joue ? 'pause' : 'lecture', undefined, dessin(joue ? 'pause' : 'lire') + (joue ? 'Pause' : 'Reprendre'))}${bt(a.id, 'arret', undefined, dessin('stop') + 'Arrêter')}</div>` : ''}${options(a, [...(la ? [outil(a, 'temps', 'Arrêter dans…')] : []), ...(plus()?.annonces ? [outil(a, 'mot', 'Dire un mot')] : [])])}`; }
      if (a.genre === 'ordi') { dit = e.allumee ? 'Allumé' : 'Éteint'; corps = `${e.compagnon ? volume(a) : ''}${e.allumee && !e.compagnon ? '' : `<div class="foy-b">${marche(a)}${e.allumee ? bt(a.id, 'verrouiller', undefined, dessin('cadenas'), `Verrouiller : ${a.nom}`, 'btn ic') + (plus() ? bt(a.id, 'lecture', undefined, dessin('lire'), `Lecture ou pause : ${a.nom}`, 'btn ic') + bt(a.id, 'veille', undefined, dessin('lune') + 'Veille', `Mettre en veille : ${a.nom}`) : '') : ''}</div>`}${e.allumee && e.compagnon ? options(a, [outil(a, 'temps', 'Éteindre dans…'), outil(a, 'mot', 'Envoyer un mot')]) : ''}`; }
      if (a.genre === 'pc') { dit = e.batterie == null ? 'Allumé' : `Batterie ${e.batterie} %${e.secteur ? ', branché' : ''}`; corps = `${volume(a)}<div class="foy-b">${bt(a.id, 'verrouiller', undefined, dessin('cadenas') + 'Verrouiller')}${bt(a.id, 'ecran_off', undefined, 'Éteindre l’écran')}</div>`; }
      if (a.genre === 'freebox') dit = e.ligne === false ? 'Internet est coupé' : e.debit_down == null ? 'Connectée' : `Internet marche, ${debit(e.debit_down)} Mb/s reçus, ${debit(e.debit_up)} envoyés`;
    }
    return `<div class="tile foy-c"><div class="foy-t">${dessin(a.genre)}<span><b>${esc(a.nom)}</b><small>${esc(dit)}</small></span></div>${corps}</div>`;
  }
  /* les programmes de la maison, et le temps de TV des sept derniers jours */
  const JOUR = (d, long) => new Date(d + 'T12:00').toLocaleDateString('fr-FR', { weekday: long ? 'long' : 'short' }).replace('.', ''), maj1 = s => s[0].toUpperCase() + s.slice(1);
  function programmes(L) {
    return L.length ? `<div class="tile foy-c"><div class="foy-t">${dessin('prog')}<span><b>Programmes</b><small>Pour en créer un, ouvre Oryn Maison sur le PC</small></span></div><div>${L.map(p => `<label class="li"><span class="t">${esc(p.nom)}<small>${esc(p.manque ? 'Choisis d’abord les téléphones de la maison, dans Oryn Maison' : p.quand + (p.scene ? ` : ${p.scene}` : ''))}</small></span><input type="checkbox" class="tgl" data-prog="${esc(p.id)}" data-cle="p${esc(p.id)}"${p.actif ? ' checked' : ''}${occupe || p.manque && !p.actif ? ' disabled' : ''}></label>`).join('')}</div></div>` : '';
  }
  function temps(U) {
    const max = Math.max(60, ...U.map(u => u[1])), [d, m] = U[jour] || U.at(-1), total = U.reduce((a, u) => a + u[1], 0);
    return `<div class="tile foy-c"><div class="foy-t">${dessin('barres')}<span><b>Temps de TV</b><small>${total ? `${enClair(total)} en sept jours` : 'Le compte commence : rien encore cette semaine'}</small></span></div><div class="foy-g"><p aria-live="polite">${jour === 6 ? 'Aujourd’hui' : maj1(JOUR(d, 1))} <b>${m ? enClair(m) : 'rien'}</b></p><div class="foy-j" role="group" aria-label="Temps de TV par jour">${U.map(([j, v], i) => `<button data-jour="${i}" data-cle="j${i}" aria-pressed="${i === jour}" aria-label="${maj1(JOUR(j, 1))} : ${v ? enClair(v) : 'rien'}"><span><i style="height:${v ? Math.max(4, Math.round(100 * v / max)) : 0}%"></i></span>${JOUR(j).slice(0, 1).toUpperCase()}</button>`).join('')}</div></div></div>`;
  }
  /* sur grand écran, trois colonnes indépendantes : ouvrir un volet n'étire pas les cartes voisines. La place dépend du genre, jamais de l'état : rien ne saute */
  const large = matchMedia('(min-width:1160px)'), POIDS = { tv: 5, google: 4, player: 3.5, prog: 4, temps: 3.5, freebox: 1 };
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
      if (ici && s.maison) h += `<div class="foy-s" role="group" aria-label="Scènes">${s.scenes.map(x => `<button class="btn" data-mc="${esc(JSON.stringify({ scene: x.id }))}" data-cle="s${esc(x.id)}"${occupe === 's' + x.id || s.en_cours === x.id ? ' aria-busy="true"' : ''}${occupe ? ' disabled' : ''}>${dessin(x.picto)}${esc(x.nom)}</button>`).join('')}${s.annulable ? `<button class="btn ghost" data-mc='{"annuler":true}' data-cle="annuler"${occupe ? ' disabled' : ''}>Annuler la scène</button>` : ''}</div>${ranger([...s.appareils.map(a => [a.genre, carte(a)]), ...(s.plus ? [['prog', programmes(s.plus.programmes)], ['temps', temps(s.plus.usage)]] : [])])}${s.plus ? '' : '<p class="dim foy-n">Télécommande, minuterie et programmes : relance Oryn Maison sur le PC pour les avoir ici.</p>'}`;
      h += `<details class="aide foy-a"${reglages ? ' open' : ''}><summary>Accès à la maison</summary><label class="li"><span class="t">Ma TV peut commander la maison<small>Depuis Oryn TV, dans la tuile Maison</small></span><input type="checkbox" class="tgl" id="mcTv"${E.tv ? ' checked' : ''}></label><button class="btn ghost" id="mcOubli">${ic('trash')}Retirer le PC de la maison</button></details>`;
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
    const l = e.target.closest('[data-lance]'); if (l) { const o = JSON.parse(l.dataset.lance); return lance(o, l.dataset.cle, o.action === 'titre' ? 'Ça se lance sur la TV' : 'L’appli s’ouvre : choisis le titre sur la TV'); }
    const d = e.target.closest('[data-mode]'); if (d) { const { de, mode: m } = d.dataset; mode[de] = mode[de] === m ? '' : m; peindre(true); if (mode[de] === 'clavier') hote.querySelector(`[data-ecrit="${CSS.escape(de)}"] input`)?.focus(); return; }
    const w = e.target.closest('[data-quand]'); if (w) { TL.quand = w.dataset.quand; TL.n = 12; peindre(true); return suivre(); }
    if (e.target.closest('[data-suite]')) { TL.n += 30; peindre(true); return logos(); }
    const u = e.target.closest('[data-sur]'); if (u) { FS.q = ''; return chercher(u.dataset.sur); }
    const o = e.target.closest('[data-volet]'); if (o) { const { de, volet } = o.dataset; ouvert[de] = ouvert[de] === volet ? '' : volet; neuf = de; peindre(true); if (ouvert[de] && !large.matches) enVue(volet); if (volet === 'mot' && ouvert[de]) hote.querySelector(`[data-mot="${CSS.escape(de)}"] input`)?.focus(); if (volet === 'chaines') { TL.q = ''; TL.n = 12; peindre(true); suivre(); logos(); } return; }
    const j = e.target.closest('[data-jour]'); if (j) { jour = +j.dataset.jour; return peindre(true); }
    const b = e.target.closest('[data-mc]'); if (b) { const x = JSON.parse(b.dataset.mc); if (x.minuteur) ouvert[x.minuteur.appareil] = ''; return ordre(x, b.dataset.cle); }
    if (e.target.closest('#mcOubli')) app.confirmer('Retirer le PC de la maison ? L’app et la TV ne pourront plus commander tes appareils. Tu pourras le relier à nouveau.', 'Retirer', async () => { if (DEMO) return toast('Mode démo'); try { await api('/api/maison/acces', { method: 'DELETE' }); toast('PC de la maison retiré'); } catch (x) { toast(app.errTx(x)); } lire(); });
  });
  hote.addEventListener('toggle', e => { if (e.target.matches?.('.foy-a')) reglages = e.target.open; }, true);
  hote.addEventListener('submit', async e => {
    if (e.target.matches('[data-filtre]')) { e.preventDefault(); return document.activeElement.blur(); }
    if (e.target.matches('[data-cherche]')) { e.preventDefault(); document.activeElement.blur(); return chercher(); }
    if (e.target.dataset.ecrit) { e.preventDefault(); const de = e.target.dataset.ecrit, t = (mots['e' + de] || '').trim(); if (!t) return; mots['e' + de] = ''; e.target.querySelector('input').value = ''; signature = ''; return appuie({ appareil: de, action: 'texte', valeur: t }); }
    const id = e.target.dataset.mot, dit = (mots[id] || '').trim(); e.preventDefault(); if (!id || !dit) return;
    const a = E.etat.appareils.find(x => x.id === id); if (a && await ordre({ appareil: id, action: a.genre === 'google' ? 'annonce' : 'message', valeur: dit }, 'mot' + id)) { mots[id] = ''; signature = ''; peindre(true); toast('C’est envoyé'); }
  });
  /* au clavier, les flèches guident la télécommande */
  hote.addEventListener('keydown', e => { const r = e.target.closest?.('.foy-x'), k = { ArrowUp: 'haut', ArrowDown: 'bas', ArrowLeft: 'gauche', ArrowRight: 'droite' }[e.key]; if (!r || !k) return; e.preventDefault(); const b = r.querySelector(`[data-touche=${k}]`); b?.focus(); b?.click(); });
  hote.addEventListener('input', e => { const m = e.target.closest('[data-mot]'), t = e.target.closest('[data-ecrit]'); if (m) mots[m.dataset.mot] = e.target.value; if (t) mots['e' + t.dataset.ecrit] = e.target.value;
    if (e.target.closest('[data-filtre]')) { TL.q = e.target.value; TL.n = 12; liste(); return logos(); } if (e.target.closest('[data-cherche]')) { FS.q = e.target.value; return; } if (!e.target.dataset.vol) return; glisse = Date.now(); retouche = 1; e.target.nextElementSibling.textContent = e.target.value; });
  hote.addEventListener('change', async e => {
    const v = e.target.dataset.vol; if (v) { retouche = 0; glisse = 0; return ordre({ appareil: v, action: 'volume', valeur: +e.target.value }, 'vol' + v); }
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
  return { rend: () => { if (!minuterie && !enVol && !occupe) lire(); else peindre(); }, relier,
    /* pour l'assistant, dans la journée fictive : le même état et les mêmes ordres simulés */
    ...(DEMO ? { lit: () => FAUX, agit: o => simule(o) } : {}) };
};
