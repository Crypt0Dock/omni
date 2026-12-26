/* LA MAISON CONNECTÉE : en haut de la rubrique Maison, les scènes et les appareils de chez toi, commandés par le PC de la maison (Oryn Maison).
   L'état est demandé toutes les trois secondes, seulement tant que cet écran est ouvert ; rien n'est gardé sur l'appareil.
   window.OrynMaison(hote, app) → { rend(), relier(empreinte) } ; app : ce que la page prête (api, esc, ic, toast, feuilles…). */
window.OrynMaison = (hote, app) => {
  'use strict';
  const { api, esc, ic, toast, DEMO } = app, CADENCE = 3000;
  const P = { film: '<rect x="3" y="5" width="18" height="14" rx="3"/><path d="M8 5v14M16 5v14M3 12h18"/>', note: '<path d="M9 18V6l10-2v12"/><circle cx="6.5" cy="18" r="2.5"/><circle cx="16.5" cy="16" r="2.5"/>', muet: '<path d="M4 10v4h4l5 4V6l-5 4zM17 10l4 4M21 10l-4 4"/>', table: '<path d="M7 3v7a2 2 0 0 0 4 0V3M9 12v9M17 3c-2 2-2.500 5-2 9h2zM17 12v9"/>', soleil: '<circle cx="12" cy="12" r="4"/><path d="M12 3v2M12 19v2M3 12h2M19 12h2M5.600 5.600L7 7M17 17l1.400 1.400M18.400 5.600L17 7M7 17l-1.400 1.400"/>', porte: '<path d="M14 4H6v16h8M11 12h10M18 9l3 3-3 3"/>', lune: '<path d="M19 14.500A7.500 7.500 0 0 1 9.500 5 7.500 7.500 0 1 0 19 14.500z"/>', arret: '<path d="M12 4v8M7 7a7 7 0 1 0 10 0"/>', etoile: '<path d="M12 4l2.400 5 5.600.700-4 3.900 1 5.400-5-2.700-5 2.700 1-5.400-4-3.900 5.600-.700z"/>', coeur: '<path d="M12 20S4 15 4 9.500A4 4 0 0 1 12 8a4 4 0 0 1 8 1.500C20 15 12 20 12 20z"/>', ordi: '<rect x="3" y="5" width="18" height="12" rx="2"/><path d="M8 21h8M12 17v4"/>', tv: '<rect x="3" y="6" width="18" height="12" rx="2"/><path d="M8 21h8M9 3l3 3 3-3"/>',
    google: '<rect x="7" y="3" width="10" height="18" rx="5"/><path d="M10 8h.01M12 8h.01M14 8h.01"/>', player: '<rect x="3" y="9" width="18" height="7" rx="3"/><path d="M7 12.500h.01M11 12.500h6"/>', freebox: '<path d="M4 10a12 12 0 0 1 16 0M7 13.500a7.500 7.500 0 0 1 10 0M10 17a3 3 0 0 1 4 0"/>', stop: '<rect x="7" y="7" width="10" height="10" rx="2"/>', lire: '<path d="M8 5l11 7-11 7z"/>', pause: '<path d="M8 5v14M16 5v14"/>', cadenas: '<rect x="5" y="11" width="14" height="9" rx="2"/><path d="M8 11V8a4 4 0 0 1 8 0v3"/>', son: '<path d="M4 10v4h4l5 4V6l-5 4zM16.500 9a4 4 0 0 1 0 6"/>' };
  P.pc = P.ordi;
  const dessin = n => `<svg class="i" viewBox="0 0 24 24" aria-hidden="true">${P[n] || P.etoile}</svg>`;
  let E = null, panne = '', minuterie = 0, tour = 0, signature = '', enVol = false, occupe = '', retouche = 0, propose = '';

  /* la maison de la journée fictive : elle obéit, sans rien toucher */
  const FAUX = DEMO && { relie: true, branche: true, tv: true, etat: { maison: true, demo: true, annulable: false, scenes: [['film', 'Soirée film'], ['note', 'Musique'], ['muet', 'Silence'], ['porte', 'Je pars'], ['lune', 'Bonne nuit']].map(([picto, nom]) => ({ id: picto, nom, picto })), radios: [['fip', 'FIP'], ['inter', 'France Inter'], ['info', 'franceinfo'], ['musique', 'France Musique']], applis: [['netflix', 'Netflix'], ['youtube', 'YouTube']],
    appareils: [{ id: 'tv', genre: 'tv', nom: 'TV du salon', statut: 'connecte', etat: { allumee: true, volume: 14, muet: false, appli_nom: 'Netflix' } }, { id: 'google', genre: 'google', nom: 'Enceinte', statut: 'connecte', etat: { volume: 30, muet: false, lecture: 'lecture', titre: 'FIP', radio: 'fip' } }, { id: 'fixe', genre: 'ordi', nom: 'PC fixe', statut: 'veille', etat: { allumee: false } }, { id: 'freebox', genre: 'freebox', nom: 'Box', statut: 'connecte', etat: { ligne: true, debit_down: 42.5, debit_up: 3.1 } }] } };
  function simule(o) {
    const e = FAUX.etat, a = e.appareils.find(x => x.id === o.appareil), t = a?.etat, v = o.valeur;
    if (a) ({ allumer: () => { t.allumee = true; a.statut = 'connecte'; }, eteindre: () => { t.allumee = false; a.statut = 'veille'; }, volume: () => { t.volume = v; }, muet: () => { t.muet = v; }, radio: () => { t.radio = v; t.titre = e.radios.find(r => r[0] === v)[1]; t.lecture = 'lecture'; }, pause: () => { t.lecture = 'pause'; }, lecture: () => { t.lecture = 'lecture'; }, arret: () => { t.lecture = 'arret'; t.radio = null; t.titre = ''; } })[o.action]?.();
    return { ok: true, dit: o.scene ? 'Scène jouée (démo)' : '' };
  }

  /* ---------- lire et commander ---------- */
  async function lire() {
    const n = ++tour; clearTimeout(minuterie); minuterie = 0; enVol = true;
    try { const r = DEMO ? FAUX : await api('/api/maison'); if (n !== tour) return; E = r; panne = ''; } catch (e) { if (n !== tour) return; panne = e.code === 'network' ? 'Serveur injoignable. Vérifie ta connexion.' : e.code === 'maison_absente' || e.status === 404 ? 'absente' : 'La maison ne répond pas pour l’instant.'; }
    if (panne === 'absente') E = null; enVol = false; peindre(); if (!DEMO && app.actif() && !document.hidden) minuterie = setTimeout(lire, E?.branche ? CADENCE : CADENCE * 4);
  }
  async function ordre(o, cle) {
    if (occupe) return; occupe = cle; peindre(true); tour++; clearTimeout(minuterie);   // une lecture partie avant l'ordre dirait l'ancien état
    try { const r = DEMO ? simule(o) : await api('/api/maison', { method: 'POST', body: o }); if (r.dit) toast(r.dit); }
    catch (e) { toast(e.code === 'maison_refus' && e.detail || { network: 'Serveur injoignable. Vérifie ta connexion.', maison_absente: 'Le PC de la maison est éteint ou hors ligne.', maison_muette: 'Le PC de la maison ne répond pas. L’ordre n’est peut-être pas passé.' }[e.code] || 'L’ordre n’est pas passé. Réessaie.'); }
    occupe = ''; signature = ''; await lire();
  }

  /* ---------- dessiner ---------- */
  const bt = (a, x, v, dedans, nom, cl = 'btn') => { const cle = a + x + (v ?? ''); return `<button class="${cl}" data-mc="${esc(JSON.stringify({ appareil: a, action: x, ...(v === undefined ? {} : { valeur: v }) }))}" data-cle="${esc(cle)}"${nom ? ` aria-label="${esc(nom)}"` : ''}${occupe === cle ? ' aria-busy="true"' : ''}${occupe ? ' disabled' : ''}>${dedans}</button>`; };
  const niveau = a => Math.max(0, Math.min(100, Math.round(+a.etat.volume) || 0)), volume = a => a.etat.volume == null ? '' : `<div class="foy-v">${bt(a.id, 'muet', !a.etat.muet, dessin(a.etat.muet ? 'muet' : 'son'), a.etat.muet ? `Remettre le son : ${a.nom}` : `Couper le son : ${a.nom}`, 'btn ic ghost')}<input type="range" min="0" max="100" value="${niveau(a)}" data-vol="${esc(a.id)}" aria-label="Volume : ${esc(a.nom)}"${occupe ? ' disabled' : ''}><output>${a.etat.muet ? 'Muet' : niveau(a)}</output></div>`;
  const marche = a => bt(a.id, a.etat.allumee ? 'eteindre' : 'allumer', undefined, a.etat.allumee ? 'Éteindre' : 'Allumer', `${a.etat.allumee ? 'Éteindre' : 'Allumer'} : ${a.nom}`, 'btn' + (a.etat.allumee ? '' : ' pri'));
  const DIT = { a_associer: 'À associer sur le PC de la maison', association: 'Association en cours', attente: 'Connexion…', absent: 'Hors de la maison' };
  const debit = v => (v >= 100 ? Math.round(v) : v).toLocaleString('fr-FR');
  function carte(a) {
    const e = a.etat, pret = ['connecte', 'veille'].includes(a.statut); let dit = DIT[a.statut] || a.detail || '', corps = '';
    if (pret) {
      if (a.genre === 'tv' || a.genre === 'player') { dit = e.allumee ? e.appli_nom || 'Allumée' : 'Éteinte'; corps = `${e.allumee && a.genre === 'tv' ? volume(a) : ''}<div class="foy-b">${marche(a)}${e.allumee ? bt(a.id, 'lecture', undefined, dessin('lire'), `Lecture : ${a.nom}`, 'btn ic') : ''}${e.allumee && a.genre === 'tv' ? bt(a.id, 'pause', undefined, dessin('pause'), `Pause : ${a.nom}`, 'btn ic') : ''}</div>`; }
      if (a.genre === 'google') { const joue = e.lecture === 'lecture', la = e.lecture && e.lecture !== 'arret' && e.titre; dit = la ? `${joue ? 'Joue' : 'En pause'} : ${e.titre}` : 'Prêt'; corps = `<div class="chips fx-chips" role="group" aria-label="Radios">${E.etat.radios.map(([k, n]) => bt(a.id, 'radio', k, esc(n), '', 'chip').replace('<button', `<button aria-pressed="${joue && e.radio === k}"`)).join('')}</div>${volume(a)}${la ? `<div class="foy-b">${bt(a.id, joue ? 'pause' : 'lecture', undefined, dessin(joue ? 'pause' : 'lire') + (joue ? 'Pause' : 'Reprendre'))}${bt(a.id, 'arret', undefined, dessin('stop') + 'Arrêter')}</div>` : ''}`; }
      if (a.genre === 'ordi') { dit = e.allumee ? 'Allumé' : 'Éteint'; corps = `${e.compagnon ? volume(a) : ''}${e.allumee && !e.compagnon ? '' : `<div class="foy-b">${marche(a)}${e.allumee ? bt(a.id, 'verrouiller', undefined, dessin('cadenas'), `Verrouiller : ${a.nom}`, 'btn ic') : ''}</div>`}`; }
      if (a.genre === 'pc') { dit = e.batterie == null ? 'Allumé' : `Batterie ${e.batterie} %${e.secteur ? ', branché' : ''}`; corps = `${volume(a)}<div class="foy-b">${bt(a.id, 'verrouiller', undefined, dessin('cadenas') + 'Verrouiller')}${bt(a.id, 'ecran_off', undefined, 'Éteindre l’écran')}</div>`; }
      if (a.genre === 'freebox') dit = e.ligne === false ? 'Internet est coupé' : e.debit_down == null ? 'Connectée' : `Internet marche, ${debit(e.debit_down)} Mb/s reçus, ${debit(e.debit_up)} envoyés`;
    }
    return `<div class="tile foy-c"><div class="foy-t">${dessin(a.genre)}<span><b>${esc(a.nom)}</b><small>${esc(dit)}</small></span></div>${corps}</div>`;
  }
  function peindre(force) {
    if (!force && (retouche || hote.contains(document.activeElement) && document.activeElement.type === 'range' && Date.now() - glisse < 1500)) return;
    let h = '';
    if (panne === 'absente' && !E) h = '';
    else if (!E) h = panne ? `<div class="banner"><span>${esc(panne)}</span></div>` : '';
    else if (!E.relie) h = `<details class="aide foy-a"><summary>Commander ma maison d’ici</summary><p>Télévision, enceinte, ordinateurs : Oryn peut les commander par le PC de la maison. Sur ce PC, ouvre Oryn Maison, puis Réglages, et choisis « Relier à Oryn ».</p></details>`;
    else {
      const s = E.etat, ici = E.branche && s && !panne;
      h = `<div class="foy-h"><h2>Chez moi</h2><span class="foy-e${ici && s.maison ? ' on' : ''}">${esc(panne || (!E.branche ? 'Le PC de la maison est éteint ou hors ligne' : s.demo ? 'Appareils simulés' : s.maison ? 'En direct' : 'Le PC n’est pas à la maison'))}</span></div>`;
      if (ici && s.maison) h += `<div class="foy-s" role="group" aria-label="Scènes">${s.scenes.map(x => `<button class="btn" data-mc="${esc(JSON.stringify({ scene: x.id }))}" data-cle="s${esc(x.id)}"${occupe === 's' + x.id || s.en_cours === x.id ? ' aria-busy="true"' : ''}${occupe ? ' disabled' : ''}>${dessin(x.picto)}${esc(x.nom)}</button>`).join('')}${s.annulable ? `<button class="btn ghost" data-mc='{"annuler":true}' data-cle="annuler"${occupe ? ' disabled' : ''}>Annuler la scène</button>` : ''}</div><div class="fx-g">${s.appareils.map(carte).join('')}</div>`;
      h += `<details class="aide foy-a"${reglages ? ' open' : ''}><summary>Accès à la maison</summary><label class="li"><span class="t">Ma TV peut commander la maison<small>Depuis Oryn TV, dans la tuile Maison</small></span><input type="checkbox" class="tgl" id="mcTv"${E.tv ? ' checked' : ''}></label><button class="btn ghost" id="mcOubli">${ic('trash')}Retirer le PC de la maison</button></details>`;
    }
    if (h === signature) return; signature = h;
    const f = document.activeElement?.dataset?.cle, defile = hote.querySelector('.foy-s')?.scrollLeft || 0, radios = hote.querySelector('.fx-chips')?.scrollLeft || 0; hote.hidden = !h; hote.innerHTML = h;
    if (defile) hote.querySelector('.foy-s').scrollLeft = defile; const R = hote.querySelector('.fx-chips'); if (radios && R) R.scrollLeft = radios;
    if (f) [...hote.querySelectorAll('[data-cle]')].find(b => b.dataset.cle === f)?.focus({ preventScroll: true });
  }

  /* ---------- gestes ---------- */
  let glisse = 0, reglages = false;
  hote.addEventListener('click', e => {
    const b = e.target.closest('[data-mc]'); if (b) return ordre(JSON.parse(b.dataset.mc), b.dataset.cle);
    if (e.target.closest('#mcOubli')) app.confirmer('Retirer le PC de la maison ? L’app et la TV ne pourront plus commander tes appareils. Tu pourras le relier à nouveau.', 'Retirer', async () => { if (DEMO) return toast('Mode démo'); try { await api('/api/maison/acces', { method: 'DELETE' }); toast('PC de la maison retiré'); } catch (x) { toast(app.errTx(x)); } lire(); });
  });
  hote.addEventListener('toggle', e => { if (e.target.matches?.('.foy-a')) reglages = e.target.open; }, true);
  hote.addEventListener('input', e => { if (!e.target.dataset.vol) return; glisse = Date.now(); retouche = 1; e.target.nextElementSibling.textContent = e.target.value; });
  hote.addEventListener('change', async e => {
    const v = e.target.dataset.vol; if (v) { retouche = 0; glisse = 0; return ordre({ appareil: v, action: 'volume', valeur: +e.target.value }, 'vol' + v); }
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
