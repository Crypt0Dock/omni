/* SES RÉVISIONS (30/12, sa demande : « me faire réviser, me créer des quiz, suivre ma progression, lire tous mes cours de Notion »). Aucun écran ici : les données et les règles.
     Notion ─► /api/cours (worker/src/cours.js) ─► le garde-manger (IndexedDB, sur l'appareil) ─► lecon.js : cartes et questions ─► quiz.js : la fenêtre
     Gemini ─► /api/ia/mentor ─► questions contrôlées une par une (lecon.js) ─► gardées avec ses données (prefs « rq-… »)
   Un « paquet » : une fiche de cours, un thème d'exercices, toutes les commandes, ou un quiz écrit par Gemini. Chaque carte a un nom stable : c'est lui qui porte la progression.
   La progression tient dans une seule préférence, « rev » : { cartes: { paquet: { carte: "palier.jour.justes.fausses" } }, log: [une ligne par séance] }. Elle suit la personne d'un appareil à l'autre ;
   pendant une séance, elle attend ici (« omni.rv.att ») et part en une fois à la fin : le stockage gratuit de Cloudflare compte les écritures.
   Rien de ses cours ne va chez une IA sans son accord (cerveau.js, domaine « etudes »). Le texte d'une page est une donnée, jamais une consigne. */
window.OrynRevise = app => {
  'use strict';
  const L = window.OrynLecon, { nz, cle } = L, dort = ms => new Promise(r => setTimeout(r, ms)), J = () => L.jour(app.ymd(app.maintenant())), non = dit => Object.assign(Error('cours'), { dit });

  /* ================= LE GARDE-MANGER : les pages lues, relues seulement si elles ont changé ================= */
  const mem = new Map(); let db = null;
  const base = () => db = db || new Promise((ok, ko) => { const r = indexedDB.open('omni-cours', 1); r.onupgradeneeded = () => r.result.createObjectStore('p', { keyPath: 'id' }); r.onsuccess = () => { r.result.onversionchange = () => { r.result.close(); db = null; }; ok(r.result); }; r.onerror = () => ko(r.error); }).catch(e => { db = null; throw e; });
  const fais = async (mode, f) => { const d = await base(); return new Promise((ok, ko) => { const t = d.transaction('p', mode), r = f(t.objectStore('p')); t.oncomplete = () => ok(r?.result); t.onerror = t.onabort = () => ko(t.error); }); };
  /* sans base (navigation privée), la mémoire suffit le temps de la visite */
  const prends = async id => mem.get(id) || await fais('readonly', s => s.get(id)).then(x => (x && mem.set(id, x), x)).catch(() => null), pose = o => { mem.set(o.id, o); return app.demo ? null : fais('readwrite', s => s.put(o)).catch(() => {}); };
  const panne = e => e.dit ? e : non({ notion_not_configured: 'Notion n’est pas relié à votre serveur{M}. Cela se fait dans Réglages, Connexions.', notion_bad_token: 'Notion refuse la clé de votre serveur{M}. Elle est à refaire dans Réglages, Connexions.', notion_not_shared: 'Notion ne me laisse pas lire cette page{M}. Ouvrez-la dans Notion, puis « Connexions », et ajoutez Omni.', network: 'Vos cours sont injoignables pour le moment{M}. Vérifiez votre connexion.', offline: 'Oryn est verrouillé{M}.', not_found: 'Votre serveur ne sait pas encore lire vos cours{M}. Il sera à jour après son prochain déploiement.' }[e.code] || 'Notion ne répond pas correctement{M}. Réessayez dans un instant.');

  /* ================= LA LISTE DE CE QUE NOTION MONTRE ================= */
  let liste = null, encours = null, PQ = null;
  async function sync(force) {
    if (app.demo) return liste = liste || DEMO(); if (!liste) liste = await prends('liste') || null; if (liste && !force && Date.now() - liste.at < 18e5) return liste; if (!app.enLigne() || !app.reseau()) { if (liste) return liste; throw non(app.enLigne() ? 'Vos cours ne sont pas encore sur cet appareil{M}, et il n’y a pas de réseau.' : 'Vos cours Notion ne sont pas reliés{M}. Cela se fait dans Réglages, Connexions.'); }
    return encours = encours || (async () => { const tout = async quoi => { const R = []; let s = ''; for (let i = 0; i < 40; i++) { const r = await app.api(`/api/cours?quoi=${quoi}${s ? '&suite=' + encodeURIComponent(s) : ''}`); R.push(...r.l); if (!(s = r.suite)) break; } return R; };
      try { const [B, P] = await Promise.all([tout('bases'), tout('pages')]); liste = { id: 'liste', at: Date.now(), B, P }; PQ = null; await pose(liste); return liste; } catch (e) { if (liste) return liste; throw panne(e); } finally { encours = null; } })();
  }
  const sans = t => String(t || '').replace(/^[\p{Extended_Pictographic}\uFE0F\u200D\s]+/u, '') || String(t || '');   // l'émoji de tête d'un titre Notion ne se lit pas à voix haute
  const colonne = (c, r) => Object.entries(c || {}).find(([k]) => r.test(nz(k)))?.[1] || '';
  /* r : 0 une fiche de cours, 1 des commandes ou des exercices, 2 un quiz, 3 le reste (projets, évaluations, documents). Seuls 0 et 1 font « tous mes cours » */
  function paquets() {
    const cq = quizs(), sig = (liste?.at || 0) + '|' + cq.map(q => q.id + q.updated).join(); if (PQ?.sig === sig) return PQ.l; const B = new Map((liste?.B || []).map(b => [b.id, b])), M = new Map(), O = [], entre = (id, o, p) => { if (!M.has(id)) { M.set(id, { id, P: [], ...o }); O.push(M.get(id)); } M.get(id).P.push(p); };
    for (const p of liste?.P || []) { const b = B.get(p.b), n = nz(b?.t || ''); if (b && /commande|cheat/.test(n)) entre(b.id, { t: sans(b.t).replace(/\s*\(.*\)$/, ''), e: b.e, b: sans(b.t), r: 1, g: 'cmd', url: b.url }, p); else if (b && /exerci/.test(n)) { const th = colonne(p.c, /^(?:themes?|chapitres?|matieres?|phase)/) || 'Divers'; entre(b.id + '|' + nz(th), { t: 'Exercices : ' + th, e: b.e, b: sans(b.t), r: 1, g: 'exo', url: b.url }, p); }
      else O.push({ id: p.id, t: sans(p.t), e: p.e, b: sans(b?.t), r: b && /cours|fiche|lecon|chapitre|revision/.test(n) ? 0 : 3, g: 'page', url: p.url, P: [p] }); }
    for (const q of cq) if (!q.c || !M.has(q.c) && !O.some(o => o.id === q.c)) O.push({ id: q.id, t: q.t, e: '', b: 'Mes quiz', r: 2, g: 'ia', P: [] }); PQ = { sig, l: O }; return O;
  }

  /* ================= LIRE UNE PAGE, PUIS SES CARTES ================= */
  /* trois demandes par seconde au plus : c'est la limite de Notion */
  let file = Promise.resolve(); const espace = f => { const r = file.then(async () => { const t = performance.now(); try { return await f(); } finally { const d = 350 - (performance.now() - t); if (d > 0) await dort(d); } }); file = r.catch(() => {}); return r; };
  async function page(p) { const a = await prends(p.id); if (a && a.maj === p.maj) return a.md; if (app.demo) return p.md || ''; if (!app.enLigne() || !app.reseau()) { if (a) return a.md; throw panne({ code: 'network' }); }
    try { const r = await espace(() => app.api('/api/cours/page/' + p.id)); await pose({ id: p.id, maj: p.maj, md: r.md, coupe: r.coupe }); return r.md; } catch (e) { if (a) return a.md; throw panne(e); } }
  const cartesK = new Map(), totaux = () => app.LS.get('omni.rv.n', {});
  async function cartes(p, dit) {
    const sig = p.P.map(x => x.maj).join() + '|' + quizs().filter(q => q.c === p.id || q.id === p.id).map(q => q.updated).join(), av = cartesK.get(p.id); if (av?.sig === sig) return av.l; const O = [], V = new Set(), met = X => { for (const c of X) if (!V.has(c.k)) { V.add(c.k); O.push(c); } }; let echec = null, lues = 0;
    for (const [i, x] of p.P.entries()) { if (p.g === 'cmd') { const c = L.cartes({ t: x.t, base: p.b, c: x.c }); if (c.length) { met(c); lues++; continue; } } if (p.P.length > 1) dit?.(`Lecture ${i + 1} sur ${p.P.length}`); try { met(L.cartes({ t: x.t, base: p.b, c: x.c, md: await page(x) })); lues++; } catch (e) { echec = e; if (!lues && i > 1) break; } }
    for (const q of quizs()) if (q.c === p.id || q.id === p.id) met((q.q || []).map(L.verifie).filter(Boolean)); if (echec && !O.length) throw echec; if (!echec) cartesK.set(p.id, { sig, l: O }); app.LS.set('omni.rv.n', { ...totaux(), [cle(p.id)]: O.length }); return O;
  }
  /* le texte d'un cours, pour qu'une IA autorisée l'explique */
  async function texte(p) { if (p.g === 'cmd') return `# ${p.t}\n` + p.P.map(x => [x.t, ...Object.values(x.c || {})].join(' | ')).join('\n'); if (p.g === 'ia') return ''; const O = []; for (const x of p.P.slice(0, 40)) O.push((p.P.length > 1 ? `# ${x.t}\n` : '') + L.texte(await page(x))); return O.join('\n\n').trim(); }
  /* le même, seulement s'il a déjà été lu : pour chercher dans tous ses cours sans interroger Notion soixante fois */
  const dejaLu = async p => { const O = []; for (const x of p.P.slice(0, 40)) { const a = app.demo ? x : await prends(x.id); if (a?.md) O.push(L.texte(a.md)); } return O.join('\n'); };
  /* les paquets dont parle une phrase ; à égalité, une vraie fiche passe avant */
  const trouve = q => L.trouve(paquets(), q).map(x => ({ ...x, s: x.s - x.p.r * .04 })).sort((a, b) => b.s - a.s);

  /* ================= LA PROGRESSION ================= */
  const ATT = 'omni.rv.att', attente = () => app.LS.get(ATT, null), garde = () => app.PF('rev') || {};
  function rev() { const g = garde(), a = attente(), C = { ...(g.cartes || {}) }; if (a) for (const k in a.cartes) C[k] = { ...(C[k] || {}), ...a.cartes[k] }; return { cartes: C, log: [...(g.log || []), ...(a?.s?.n ? [a.s] : [])] }; }
  /* v : 2 juste, 1 presque, 0 faux */
  function noteCarte(paquet, k, v, s) { const pk = cle(paquet), a = attente() || { cartes: {}, s: null }, e = L.note(rev().cartes[pk]?.[k], v, J()), d = app.ymd(app.maintenant()); if (a.s && (a.s.i !== s.id || a.s.d !== d)) { app.LS.set(ATT, a); range(); a.cartes = {}; a.s = null; } a.cartes[pk] = { ...(a.cartes[pk] || {}), [k]: e }; a.s = a.s || { d, i: s.id, c: String(s.t || '').slice(0, 60), n: 0, ok: 0, s: 0 }; a.s.n++; if (v === 2) a.s.ok++; a.s.s = Math.round((s.ms || 0) / 1e3); app.LS.set(ATT, a); return e; }
  function range() { const a = attente(); if (!a) return; const R = rev(); app.LS.set(ATT, null); let log = R.log.slice(-600); if (JSON.stringify(R.cartes).length + JSON.stringify(log).length > 185e3) log = log.slice(-120); app.savePF('rev', { ...garde(), cartes: R.cartes, log }); setTimeout(soir, 400); }
  /* la question que l'enceinte posera le soir (worker/src/google-maison.js) : le serveur ne connaît pas ses cours, l'app lui laisse donc le texte des cartes à revoir cette semaine. Seulement si la personne l'a demandé dans ses rappels */
  let soirOccupe = false;
  async function soir() {
    if (app.demo || soirOccupe || attente()) return; const veut = !!app.PF('main')?.notif?.studyVoix, a = app.PF('rsoir'); if (!veut) { if (a) app.supprPF('rsoir'); return; } soirOccupe = true;
    try { const j = J(), O = []; for (const x of bilan().paquets.filter(x => x.p).slice(0, 12)) { const pk = cle(x.p.id), E = rev().cartes[pk] || {}, D = Object.keys(E).filter(k => L.due(E[k], j + 7)); if (!D.length) continue; let C; try { C = await cartes(x.p); } catch { continue; } for (const c of C) if (D.includes(c.k)) { const q = L.question(c, C, { ouverte: true }), dq = L.oral(q.q), dr = L.oral(q.r || ''); if (dq && dr && dq.length < 260 && dr.length < 260) O.push({ p: pk, k: c.k, q: dq, r: dr, j: L.etat(E[c.k]).d }); } }
      const l = O.sort((x, y) => x.j - y.j || (x.k < y.k ? -1 : 1)).slice(0, 60).map(({ j, ...x }) => x); if (l.length && JSON.stringify(l) !== JSON.stringify(a?.l)) app.savePF('rsoir', { l }); } finally { soirOccupe = false; }
  }
  const etats = p => rev().cartes[cle(p.id)] || {};
  /* où en est la personne : tout se calcule sans relire Notion */
  function bilan() { const R = rev(), j = J(), P = new Map(paquets().map(p => [cle(p.id), p])), N = totaux(), O = []; let dues = 0, sues = 0, vues = 0, demain = 0; for (const pk in R.cartes) { const E = Object.values(R.cartes[pk]); let d = 0, s = 0; for (const e of E) { if (L.due(e, j)) d++; else if (L.due(e, j + 1)) demain++; if (L.sue(e)) s++; } dues += d; sues += s; vues += E.length; O.push({ pk, p: P.get(pk) || null, d, s, v: E.length, n: Math.max(N[pk] || 0, E.length) }); }
    const jours = [...Array(14)].map((_, i) => { const n = j - 13 + i, X = R.log.filter(x => L.jour(x.d) === n); return { j: n, d: new Date(n * 864e5).toISOString().slice(0, 10), n: X.reduce((a, x) => a + x.n, 0), ok: X.reduce((a, x) => a + x.ok, 0), s: X.reduce((a, x) => a + (x.s || 0), 0) }; }); return { dues, demain, sues, vues, serie: L.serie(R.log, j), jours, paquets: O.sort((a, b) => b.d - a.d || b.v - a.v), log: R.log }; }
  /* ce qui résiste : raté, et pas encore remonté */
  async function faibles(n = 12) { const R = rev(), O = []; for (const p of paquets()) { const E = R.cartes[cle(p.id)]; if (!E) continue; const F = Object.entries(E).filter(([, e]) => { const x = L.etat(e); return x && x.f > 0 && x.b < 2; }); if (!F.length) continue; let C; try { C = new Map((await cartes(p)).map(c => [c.k, c])); } catch { continue; } for (const [k, e] of F) if (C.has(k)) O.push({ c: C.get(k), p, e }); if (O.length > 80) break; } return O.sort((a, b) => L.etat(b.e).f - L.etat(a.e).f || L.etat(a.e).b - L.etat(b.e).b).slice(0, n); }

  /* ================= UNE SÉANCE ================= */
  const enQuestion = async ({ c, p, e }) => { const C = await cartes(p), x = L.etat(e); return { ...L.question(c, C, { ouverte: !!x && x.b >= L.SUE && Math.random() < .5 }), p: p.id, pt: p.t }; };
  const pret = async (X, n) => { const O = []; for (const x of L.tirage(X, n, J())) O.push(await enQuestion(x)); return O; };
  /* dans un ou plusieurs paquets */
  async function dans(Ps, n = 10, dit) { const X = []; let echec = null; for (const p of Ps) try { const E = etats(p); for (const c of await cartes(p, dit)) X.push({ c, p, e: E[c.k] }); } catch (e) { echec = e; } if (!X.length && echec) throw echec; return pret(X, n); }
  /* ce qui est à revoir aujourd'hui, toutes matières confondues ; puis du neuf dans le cours en cours */
  async function dujour(n = 10, dit) { const j = J(), D = bilan().paquets.filter(x => x.d && x.p).slice(0, 8), X = []; for (const x of D) { const E = etats(x.p); try { for (const c of await cartes(x.p, dit)) if (L.due(E[c.k], j)) X.push({ c, p: x.p, e: E[c.k] }); } catch { /* ce cours est injoignable : les autres suffisent */ } } if (X.length < n) { const p = courant(); if (p) try { const E = etats(p); for (const c of await cartes(p, dit)) if (!E[c.k]) X.push({ c, p, e: null }); } catch (e) { if (!X.length) throw e; } } return pret(X, n); }
  /* le cours en cours, d'après la page Études ; sinon la fiche modifiée en dernier */
  function courant() { const P = paquets(), c = app.cours()?.prochain, F = P.filter(p => p.r === 0); return c && F.find(p => nz(p.t) === nz(c)) || c && trouve(c)[0]?.p || F[0] || P.find(p => p.r === 1) || null; }

  /* ================= LES QUIZ ÉCRITS PAR GEMINI ================= */
  function quizs() { return app.prefsDe(/^rq-/); }
  /* ils restent avec ses données : les refaire ne coûte rien. Un même sujet s'agrandit, deux cents questions au plus */
  function gardeQuiz({ id, t, c = '', src }, Q) { if (c || !/^rq-/.test(id || '')) id = 'rq-' + cle(c || nz(t)); const a = app.PF(id), V = new Set((a?.q || []).map(q => nz(q.q))), N = Q.filter(q => !V.has(nz(q.q))).map(({ q, c, b, r, e, n }) => ({ q, ...(c ? { c, b } : { r }), ...(e ? { e } : {}), ...(n ? { n } : {}) })); app.savePF(id, { k: 'rq', t: a?.t || t, c, src, ne: a?.ne || Date.now(), q: [...(a?.q || []), ...N].slice(-200) }); return id; }
  const supprQuiz = id => /^rq-/.test(id) && app.supprPF(id);
  /* demande des questions : « f » reçoit chacune dès qu'elle est écrite et contrôlée. { vide } : il n'y avait rien à apprendre là-dedans */
  async function genere({ sujet = '', n = 8, niveau = 'moyen', pieces = [], deja = [], compte = true }, f, titre) { let vide = '', t = ''; const V = new Set(), Q = [], lit = L.lignes(o => { if (o.titre) { t = String(o.titre).slice(0, 80); titre?.(t); } else if (o.vide) vide = String(o.vide).slice(0, 160); else { const q = L.verifie(o); if (q && !V.has(q.k) && Q.length < 20) { V.add(q.k); Q.push(q); f(q); } } }); let r = null; try { r = await app.flux('/api/ia/mentor', { genre: 'quiz', sujet, n, niveau, deja, pieces, compte }, m => { lit(m); }); } catch (e) { if (!Q.length) throw e; } lit(); return { Q, t, vide, modele: r?.modele, relais: r?.relais }; }
  async function corrige({ question, attendu, reponse, compte = true }) { let x = null; const lit = L.lignes(o => { if ([0, 1, 2].includes(o.note)) x = { v: o.note, dit: String(o.dit || '').slice(0, 500) }; }); await app.flux('/api/ia/mentor', { genre: 'correction', question, attendu, reponse, compte }, m => { lit(m); }); lit(); if (!x) throw non('Je n’ai pas pu corriger cette réponse{M}.'); return x; }

  /* ================= LA DÉMONSTRATION : deux fiches inventées ================= */
  function DEMO() { const at = Date.now(), T = (a, b, L) => `| ${a} | ${b} |\n| --- | --- |\n` + L.map(l => `| ${l.join(' | ')} |`).join('\n'), V = L => L.map(([q, r]) => `<toggle>\n${q}\n\n${r}\n</toggle>`).join('\n'), f = (id, t, md) => ({ id, t, e: '📘', maj: '1', url: '', b: 'demo-fiches', c: {}, md });
    return { id: 'liste', at, B: [{ id: 'demo-fiches', t: 'Fiches de révision', e: '📚' }, { id: 'demo-cmd', t: 'Commandes', e: '⌨️' }], P: [
      f('demo-reseau', 'Réseaux : adresses et ports', '## En bref\n\nUn réseau relie des machines ; chacune a une adresse, et chaque service écoute sur un port.\n\n## Glossaire\n\n' + T('Terme', 'Définition', [['Passerelle', 'Machine par laquelle sort le trafic du réseau'], ['Masque', 'Partie de l’adresse commune à tout le réseau'], ['DNS', 'Annuaire qui traduit un nom en adresse IP'], ['DHCP', 'Service qui distribue les adresses aux machines'], ['NAT', 'Traduction d’adresses privées en une adresse publique']]) + '\n\n## Flashcards\n\n' + V([['Combien de machines dans un réseau en /26 ?', '62 : 64 adresses, moins celle du réseau et celle de diffusion.'], ['Quel port utilise SSH ?', 'Le port 22.'], ['Pourquoi HTTPS plutôt que HTTP ?', 'Les échanges sont chiffrés, et le site prouve son identité.']])),
      f('demo-linux', 'Linux : droits et processus', '## Glossaire\n\n' + T('Terme', 'Définition', [['Processus', 'Programme en cours d’exécution'], ['PID', 'Numéro unique d’un processus'], ['Démon', 'Programme qui tourne en arrière-plan'], ['root', 'Compte qui a tous les droits']]) + '\n\n## Flashcards\n\n' + V([['Que veut dire `chmod 640 fichier` ?', 'Le propriétaire lit et écrit, le groupe lit, les autres n’ont aucun droit.'], ['Comment voir les processus qui consomment le plus ?', 'Avec `top`, ou `ps aux --sort=-%cpu`.']])),
      ...[['ls -l', 'Lister les fichiers avec leurs droits'], ['chmod', 'Changer les droits d’un fichier'], ['chown', 'Changer le propriétaire d’un fichier'], ['grep', 'Chercher un texte dans des fichiers'], ['ps aux', 'Voir tous les processus'], ['ss -tlnp', 'Voir les ports ouverts']].map(([t, r], i) => ({ id: 'demo-c' + i, t, e: '', maj: '1', url: '', b: 'demo-cmd', c: { Rôle: r } }))] }; }

  addEventListener('pagehide', range);
  return { soir, sync, paquets, cartes, page, texte, dejaLu, trouve, courant, dans, dujour, faibles, bilan, etats, rev, note: noteCarte, range, genere, corrige, garde: gardeQuiz, quizs, supprQuiz, enQuestion, get liste() { return liste; }, get at() { return liste?.at || 0; }, oublie() { liste = null; PQ = null; mem.clear(); cartesK.clear(); } };
};
