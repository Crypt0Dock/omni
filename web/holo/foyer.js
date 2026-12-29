/* LA MAISON CONNECTÉE, par l'assistant : ce qui est allumé, un ordre à un appareil, une scène.
     « éteins la télé et mets FIP » ─► règles d'ici ─► app.maison (index.html) ─► /api/maison ─► le PC de la maison, qui juge et commande
   Trois règles :
     1. les noms (appareils, pièces, radios, applis, scènes) viennent de l'état reçu, jamais du code. Ici, seulement des mots de tous les jours : « télé », « enceinte », « ordi » ;
     2. l'état n'est gardé qu'en mémoire, relu avant chaque ordre et avant chaque réponse ;
     3. une phrase est comprise en entier ou pas du tout : un mot de trop (« n'éteins pas », « rappelle-moi d'éteindre ») et elle passe à la règle suivante.
   K.foyer = { attend(phrase), resume() } : le cerveau attend l'état si on lui parle avant qu'il soit arrivé ; le menu affiche le résumé. */
window.OrynFoyer = (app, K) => {
  'use strict';
  const R = K.registre, C = K.contexte, nz = app.nz, non = (dit, x) => Object.assign(Error('maison'), { dit, ...x }), dort = ms => new Promise(r => setTimeout(r, ms)), cap = s => s ? s[0].toUpperCase() + s.slice(1) : s;
  const T = (description, x = {}) => ({ type: 'string', description, ...x }), P = (properties, required = []) => ({ type: 'object', properties, required });
  const etc = L => L.length < 2 ? L.join('') : L.slice(0, -1).join(', ') + ' et ' + L.at(-1), HAUT = 60, PAS = 6; /* au-dessus de 60, on demande ; « monte le son » : le même pas que le PC de la maison */

  /* ================= L'ÉTAT ================= */
  let E = null, S = null, lu = -1e9, vol = null, lex = null, envois = 0; /* E : la dernière réponse ; S : le dernier état complet, pour les noms ; vol : une lecture en route ; envois : une lecture partie avant un ordre est déjà périmée */
  const PANNE = { network: 'Le serveur est injoignable{M}. Vérifiez votre connexion.', unauthorized: 'Votre clé d’accès a été refusée{M}.', maison_absente: 'Le PC de la maison est éteint ou hors ligne{M}.', maison_muette: 'Le PC de la maison ne répond pas{M}. L’ordre n’est peut-être pas passé.' };
  const age = () => performance.now() - lu, permis = () => K.perm.droit('maison') !== 'non' && (app.demo || app.enLigne());
  /* tout ce que l'enceinte sait jouer et dire (web/maison-enceinte.js) : lu une fois, dès que la maison est assez à jour. X : ce qui comprend et fait ; CAT : les noms */
  let X = null, CAT = null, catVol = null, catLu = 0; const v4 = () => S?.plus?.version >= 4, radios = () => v4() && CAT ? CAT.radios : S?.radios || [];
  const monte4 = () => catVol = catVol || app.maison.enceinte().then(r => { X = r.X; CAT = r.C; catLu = performance.now(); }, () => {}).finally(() => { catVol = null; });
  function lis() {
    return vol = vol || (async () => { const parti = envois;
      try { E = app.demo || app.enLigne() ? await app.maison.lit() : { relie: false }; if (E.etat) { S = E.etat; lex = null; if (v4() && (!X || performance.now() - catLu > 6e5)) monte4(); } }
      catch (e) { if (e.code === 'maison_absente' || e.code === 'offline' || e.status === 404) E = { relie: false }; else throw non(PANNE[e.code] || 'La maison ne répond pas pour l’instant{M}.'); }
      finally { vol = null; lu = parti === envois ? performance.now() : -1e9; } K.bus.dit('foyer', E); return E;
    })();
  }
  /* pourquoi on ne peut rien faire, ou true. Un ordre veut un état tout frais : « relit » le redemande juste avant de demander l'accord et d'agir */
  const pret = a => !E ? 'Je n’ai pas encore de nouvelles de votre maison{M}.' : !E.relie ? 'Votre maison n’est pas encore reliée{M}. Sur le PC de la maison, ouvrez Oryn Maison, puis Réglages, « Relier à Oryn ».' : !E.branche || !E.etat ? 'Le PC de la maison est éteint ou hors ligne{M}. Je ne peux rien commander d’ici.' : !E.etat.maison ? 'Le PC de la maison n’est pas chez vous{M} : vos appareils sont verrouillés.' : Object.keys(a || {}).length && age() > 4e3 ? 'État à relire{M}.' : true;
  pret.relit = async () => { await lis(); if (age() > 4e3) await lis(); };
  async function envoie(ordre) { envois++; lu = -1e9; try { return await app.maison.agit(ordre); } catch (e) { throw e.code === 'maison_refus' && e.detail ? non(`Le PC de la maison refuse{M} : « ${String(e.detail).slice(0, 240)} »`) : non(PANNE[e.code] || 'L’ordre n’est pas passé{M}. Rien ne me permet d’affirmer le contraire.', { panne: 1 }); } finally { envois++; lu = -1e9; } }
  if (permis()) lis().catch(() => {});
  /* on lui parle : les noms se tiennent à jour, sans faire attendre */
  let tour = 0; K.bus.sur('entendu', () => { tour++; if (permis() && age() > 3e5) lis().catch(() => {}); });

  /* ================= LES MOTS ================= */
  const plat = s => nz(s).replace(/[’'‘`´-]/g, ' ').replace(/%/g, ' pour cent ').replace(/\+/g, ' plus ').replace(/,/g, ' , ').replace(/[^a-z0-9, ]+/g, ' ').replace(/\s+/g, ' ').trim();
  const MOTS = { /* par genre d'appareil, du plus précis au plus vague */
    tv: 'tele|tv|television|televiseur', player: 'player freebox|freebox player|player|boitier sous la tele|boitier tele|boitier|decodeur|box tele|box tv', google: 'enceinte connectee|enceinte|haut parleur|google home|google', freebox: 'box internet|freebox|box|internet|wifi|routeur|modem',
    pc: 'pc portable|ordi portable|ordinateur portable|portable|pc|ordi|ordinateur', ordi: 'pc fixe|ordi fixe|ordinateur fixe|unite centrale|tour|fixe|pc|ordi|ordinateur' };
  const PIECES = 'salon|sejour|cuisine|chambre|bureau|entree|garage|couloir|salle a manger|salle de bains?', OUTILS = '(?:de|du|des|d|sur|a|au|aux|dans|en|pour)', ART = '(?:la|le|l|les|ma|mon|mes|cette|ce|cet|notre|nos|sa)';
  const nu = s => plat(s).replace(new RegExp(`^(?:${OUTILS} )?(?:${ART} )?`), ''), ex = s => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const CH = { zero: 0, un: 1, une: 1, deux: 2, trois: 3, quatre: 4, cinq: 5, six: 6, sept: 7, huit: 8, neuf: 9, dix: 10, onze: 11, douze: 12, treize: 13, quatorze: 14, quinze: 15, seize: 16, vingt: 20, vingts: 20, trente: 30, quarante: 40, cinquante: 50, soixante: 60, cent: 100 }, NB = `\\d{1,3}|(?:${Object.keys(CH).join('|')})(?: (?:et )?(?:${Object.keys(CH).join('|')}))*`;
  const nombre = s => /fond|max/.test(s) ? 100 : /moitie/.test(s) ? 50 : /min/.test(s) ? 0 : /^\d/.test(s) ? +s : s.split(' ').reduce((n, w) => w === 'et' ? n : /^vingts?$/.test(w) && n === 4 ? 80 : n + CH[w], 0);
  /* ce que l'état permet de nommer : refait quand l'état change */
  function lexique() {
    if (lex) return lex; const A = (S?.appareils || Object.keys(MOTS).map(g => ({ id: g, genre: g, nom: '' }))).filter(a => MOTS[a.genre]).map(a => { const nom = nu(a.nom || ''), piece = / (?:du|de la|de l|des|au|a la|dans la) (.+)$/.exec(' ' + nom)?.[1] || ''; return { a, noyaux: [...(nom ? [nom] : []), ...MOTS[a.genre].split('|')].sort((x, y) => y.length - x.length), piece: piece === 'maison' ? '' : piece }; });
    const pieces = [...new Set([...A.map(x => x.piece).filter(Boolean).map(ex), ...PIECES.split('|')])].sort((x, y) => y.length - x.length).join('|'), N = [...new Set(A.flatMap(x => x.noyaux))].sort((x, y) => y.length - x.length).map(ex).join('|');
    const ou = `(?: (?:(?:de|du|dans|en|a|au) (?:(?:la|le|l|ma|mon) )?(?:${pieces}|maison|appart(?:ement)?)|chez (?:moi|nous)|ici))`, D = `(?:${ART} )?(?:${N})${ou}*`, X = `(?:${OUTILS} )?(${D}|(?:${ART} )?(?:${pieces}))`, Q = {};
    /* dans les modèles : @ un appareil ou une pièce, # un niveau */
    const rx = m => Q[m] = Q[m] || new RegExp('^' + m.replace(/@/g, X).replace(/#/g, `(?:(?:a|sur|jusqu a) (?:la )?(${NB}|fond|moitie)|au (max|maximum|min|minimum))(?: pour cent)?`) + '$');
    return lex = { A, pieces, ou, X, rx, seule: new RegExp(`^(?:${pieces})$`) };
  }
  /* les appareils dont parle ce bout de phrase : le nom le plus long l'emporte, la pièce départage */
  function vise(x) {
    const L = lexique(); x = nu(x); if (L.seule.test(x)) { const l = L.A.filter(d => d.piece === x); return (l.length ? l : L.A.filter(d => d.a.genre === 'google' && !d.piece)).map(d => d.a); }
    let l = L.A.map(d => { const k = d.noyaux.find(k => x === k || x.startsWith(k + ' ')); return k && { d, n: k.length, r: x.slice(k.length) }; }).filter(Boolean), m = Math.max(0, ...l.map(o => o.n)); l = l.filter(o => o.n === m);
    const p = new RegExp(`\\b(${L.pieces})\\b`).exec(l[0]?.r || '')?.[1]; if (p) { const la = l.filter(o => o.d.piece === p); l = la.length ? la : l.filter(o => !o.d.piece); } return l.map(o => o.d.a);
  }
  /* « phip », « netflixe », « disney plus » : ce que la transcription a entendu, pas ce qui est écrit */
  const cle = s => (' ' + plat(s) + ' ').replace(/ (?:tele|television) /g, ' tv ').replace(/ /g, '').replace(/ph/g, 'f').replace(/ch/g, 'C').replace(/qu|c|k/g, 'k').replace(/y/g, 'i').replace(/h/g, '').replace(/([a-z])\1/g, '$1').replace(/e$/, '');
  function ecart(a, b) { let L = [...Array(b.length + 1).keys()]; for (let i = 1; i <= a.length; i++) { const N = [i]; for (let j = 1; j <= b.length; j++) N[j] = Math.min(L[j] + 1, N[j - 1] + 1, L[j - 1] + (a[i - 1] !== b[j - 1])); L = N; } return L[b.length]; }
  const pareil = (a, b) => { a = cle(a); b = cle(b); const n = Math.min(a.length, b.length); return !!n && (a === b ? 2 : n > 6 && ecart(a, b) <= (n > 11 ? 2 : 1) ? 1 : 0); };
  const choisit = (L, x, nom) => { let r = null, m = 0; for (const o of L) for (const n of nom(o)) { const p = pareil(n, x); if (p > m) { m = p; r = o; } } return r; };
  const radio = (x, large) => choisit(radios(), x, r => [r[1], ...(large && !/musique/i.test(r[1]) ? [r[1].replace(/^france /i, '')] : [])]), appli = x => choisit(S?.applis || [], x, r => [r[1], r[1].replace(/ ?\+$/, '')]);
  const scene = (x, large) => { const L = S?.scenes || [], n = plat(x); return choisit(L, x, s => [s.nom, ...(large ? [s.id] : [])]) || (large && n.length > 3 ? (l => l.length === 1 ? l[0] : null)(L.filter(s => ` ${plat(s.nom)} `.includes(` ${n} `))) : null); };

  /* ================= TOUT DEMANDER À L'ENCEINTE =================
     « mets la pluie pour dormir pendant 30 minutes », « raconte une blague sur l'enceinte », « demande à Google… » : la même compréhension que la rubrique Maison.
     Ce qui la règle seulement (pause, volume, arrêt) reste plus bas, avec les autres appareils. Une question dite sur elle est cherchée ici ; ses affaires ne partent jamais chez Google */
  const pret4 = a => { const r = pret(a); return r !== true ? r : !v4() ? 'Oryn Maison est à mettre à jour pour cela{M}.' : X ? true : 'Je n’ai pas encore lu ce que l’enceinte sait faire{M}. Redemandez-le-moi dans un instant.'; }; pret4.relit = async () => { await pret.relit(); if (v4() && !X) await monte4(); };
  const lui = () => (E?.etat || S)?.appareils.find(a => a.genre === 'google'), dun = d => d.replace(/([.!?…])(?= |$)/, '{M}$1');
  const demandeA = (t, question) => { if (!X || !v4() || !lui()) return null; const a = X.comprend(t, CAT, false); if (!a || a.app || a.k === 'volume' || a.k === 'joue' && a.genre === 'radio' && !a.pendant /* une radio, sans plus : l'ordre de toujours, plus bas */ || a.k === 'geste' && (a.action !== 'avancer' || a.vague && !/^(?:podcast|trouve):/.test(lui().etat?.quoi || '')) || a.k === 'question' !== question || question && !a.chez || /^(?:mets|remets|lance|joue|allume|passe)(?: moi)? (?:la |de la )?(?:radio|musique)(?: (?:sur|dans) l .*)?$/.test(plat(t))) return null; return { phrase: t, no: ++numero }; }; /* « phrase », jamais « demande » : ce nom-là veut dire « l'assistant pose une question » (questionne, cerveau.js) */
  /* « dis à table sur l'enceinte » : le cerveau a retiré « dis », comme dans « dis, quelle heure est-il ? » */
  const dite = (n, t, b) => /^dis(?:-leur|-lui)? (?!moi|nous)/.test(b) && !/^dis/.test(n) ? 'dis ' + t : t;
  const REFUS = { affaire: 'Je n’ai pas la réponse{M}, et rien de personnel ne part ailleurs.', accord: 'Cette question demande l’intelligence artificielle{M}. Posez-la-moi d’abord sans parler de l’enceinte : je vous demanderai votre accord, une seule fois.', muet: 'Je ne sais pas répondre à cela pour l’instant{M}.' };
  R.ajoute({ nom: 'maison_enceinte', entier: true, perm: 'maison', risque: 'ecriture', enCours: 'Je le demande à l’enceinte', delai: 45e3, quand: pret4, desc: 'Tout ce que l’enceinte de la maison joue ou dit : radio, son pour dormir, podcast, journal, minuteur ou rappel à voix haute, annonce, blague, réponse à une question. Donner la demande comme la personne la dirait',
    params: P({ phrase: T('par exemple « mets la pluie pendant 30 minutes », « annonce que le repas est prêt », « minuteur de 9 minutes pour les pâtes »', { maxLength: 760 }), no: { type: 'integer', description: 'réservé à Oryn : laisser vide' } }, ['phrase']),
    phrases: [[/^[^]{3,760}$/, (m, p, n, t, b) => demandeA(dite(n, t, b), false)]], apercu: a => ({ titre: 'Le demander à l’enceinte ?', lignes: [['Demande', a.phrase]], oui: 'Demander' }),
    async run({ phrase }) {
      if (age() > 4e3) await lis(); const g = lui(); if (!g) return { ok: false, dit: 'Je ne vois pas d’enceinte chez vous{M}.' }; if (SANS[g.statut]) throw non(SANS[g.statut](g)); C.pose('foyer', g.id);
      let a = X.comprend(phrase, CAT, false), r; if (!a || a.app) a = X.comprend(phrase, CAT, true); const avant = g.etat.lecture === 'lecture' && g.etat.quoi || '', ids = new Set((S.plus.minuteurs || []).map(m => m.id));
      const io = { envoie, virgile: q => K.replique(q), wiki: sujet => R.get('info_chercher').run({ sujet }), meteo: v => app.maison.meteo(v), cherche: (x, y) => app.maison.cherche(x, y), id: () => g.id, etat: () => E?.etat };
      try { r = await X.fais(a, CAT, io); if (r.liste) { const x = r.liste[0]; r = await X.fais({ k: 'joue', genre: 'trouve', cle: x.id, nom: x.nom, pendant: a.pendant }, CAT, io); } } catch (e) { if (!e.dit) throw e; return { ok: false, ...(e.panne ? { panne: 1 } : {}), dit: REFUS[e.raison] || (/\{M\}/.test(e.dit) ? e.dit : dun(e.dit)) }; }
      const rejoue = async () => { const i = avant.indexOf(':'); await envoie(i > 0 && !/^(?:metronome|note|bruitage)/.test(avant) ? { appareil: g.id, action: avant.slice(0, i), valeur: avant.slice(i + 1) } : { appareil: g.id, action: 'arret' }); };
      const retire = async () => { await lis(); const m = (S.plus.minuteurs || []).find(m => !ids.has(m.id)); if (!m) throw non('Ce minuteur n’est déjà plus là{M}.'); await envoie({ annuler_minuteur: m.id }); };
      const defaire = /^(?:joue|cherche)$/.test(a.k) && a.genre !== 'bruitage' ? rejoue : /^(?:minuteur|rappel|dans)$/.test(a.k) ? retire : null;
      return { dit: dun(r.voix && a.k !== 'dire' ? r.reponse ? 'L’enceinte pose la question. Voici la réponse, rien que pour vous.' : 'L’enceinte répond.' : r.dit) + simule(), ...(r.voix && a.k !== 'dire' ? { vue: { k: 'texte', titre: r.reponse ? 'La réponse' : 'Dit par l’enceinte', texte: r.reponse || r.voix } } : {}), ...(defaire ? { defaire } : {}) };
    } });

  /* ================= COMPRENDRE UN ORDRE ================= */
  const er = r => `(?:${r})(?:e|es|er|ez|ons)`, VERBES = Object.entries({
    mute: 'mutes?|muter|mutez', eteins: 'eteins|eteint|eteinds|eteindre|eteignez|eteignons|eteignes?|eteigniez', allume: er('r?allum|reveill|demarr'), coupe: er('coup|enlev'), arrete: er('arret|stopp') + '|stop', monte: er('(?:re)?mont|augment|hauss|pouss'), baisse: er('(?:re)?baiss|diminu') + '|descends|descendre|reduis|reduire',
    remets: 'remets|remet|remettre|remettez|retablis|retablir|rends|' + er('reactiv'), reprends: 'reprends|reprendre|reprenez|' + er('relanc|continu'), verrouille: er('verrouill'), endors: 'endors|endormir|endormez', mets: 'mets|met|mettre|mettez|mettes?|mettiez|regle|regler|reglez|fais', lance: er('lanc'), ouvre: 'ouvre|ouvrir|ouvrez', change: er('chang'), joue: er('balanc|jou|ecout|pass') + '|voir|regarder' })
    .map(([v, r]) => [v, new RegExp(`^(?:(?:tu|vous|on) )?(?:(?:me|m|nous) )?(?:${r})(?: moi| nous)?(?: (.*))?$`)]);
  const POLI = /^(?:est ce que )?(?:(?:tu|vous) (?:peux|pourrais|pouvez|pourriez)|(?:peux|pourrais) tu|(?:pouvez|pourriez) vous|il faut|faut|(?:je (?:veux|voudrais)|j aimerais)(?: que (?:tu|vous))?) (?:me |m |nous )?/, CHEVILLES = /\b(?:un tout petit peu|un petit peu|un peu|encore|maintenant|tout de suite|immediatement|vite|juste|legerement|s il (?:te|vous) plait|stp|svp|merci|d abord|aussi|bien)\b/g;
  /* ce qu'on dit avant l'ordre, et qui n'en est pas un */
  const AVANT = /^(?:bonne nuit|bonsoir|bonjour|on va [a-z ]{3,30}|c est (?:pret|bon|parti|l heure)|je (?:vais (?:me coucher|dormir|au lit|partir|sortir)|m en vais|pars|sors|rentre|reviens|suis (?:la|rentree?|de retour))|il est tard|bon|ok|voila|tiens|allez|alors|finalement(?: [a-z ]{3,30})?)$/, PASNOUS = /\b(?:rappels?|reunions?|rendez|rdv|taches?|notes?|agenda|alarmes?|minuteur|listes?|focus|mails?|messages?)\b/;
  const GENS = 'film|serie|musique|radio|video|emission|episode|morceau|chanson', bouts = n => n.split(/ ?, ?| (?:et puis|et|puis|ensuite) /).map(x => x.replace(POLI, '').replace(CHEVILLES, ' ').replace(/\s+/g, ' ').trim()).filter(Boolean);
  const seul = x => x && lexique().seule.test(nu(x)), genre = x => vise(x)[0]?.genre;
  /* un bout de phrase → { appareil?, action, niveau?, quoi? } ; « x » : les mots qui désignent l'appareil. avant : l'ordre qui précède, pour « et éteins son écran », « et le PC fixe » */
  function ordre(c, avant) {
    const { rx } = lexique(), o = (action, x, plus) => ({ action, ...(x ? { x } : {}), ...plus }); let m;
    /* « monte la radio », « la musique moins fort » : c'est le son de l'enceinte qu'on règle */
    if ((m = /\b((?:le )?(?:son|volume) de )?la (radio|musique)\b/.exec(c))) { const r = ordre(c.replace(m[0], 'le son'), avant); if (r && !r.x && (/^(?:volume|plus|moins)$/.test(r.action) || m[1] && /^(?:muet|son)$/.test(r.action))) return { ...r, [m[2]]: 1, fort: undefined }; m = null; }
    if (avant && (m = rx('@').exec(c)) && !seul(m[1])) return { ...avant, x: m[1], id: undefined };
    if ((m = rx('(?:(?:(?:le |la )?(?:son|volume))(?: @)?|@) #').exec(c)) || (m = rx('volume(?: @)? ' + `(${NB})(?: pour cent)?`).exec(c))) return genre(m[1] || m[2]) === 'freebox' ? null : o('volume', m[1] || (m.length > 4 ? m[2] : ''), { niveau: nombre(m.slice(m.length > 4 ? 3 : 2).find(Boolean)) });
    if ((m = rx('(?:(?:le )?son(?: @)? |@ )?(plus|moins) fort(?: @)?').exec(c))) return o(m[3], m[1] || m[2] || m[4], { fort: 1 });
    if ((m = rx('(?:(?:le )?son )?@ (?:est|c est) (?:beaucoup |vraiment |quand meme )?trop (forte?|bas(?:se)?)').exec(c))) return o(/^f/.test(m[2]) ? 'moins' : 'plus', m[1]);
    if ((m = rx('(?:sur |en |la |fais )?pause(?: @)?').exec(c))) return o('pause', m[1]); if ((m = rx('(?:lecture|play)(?: @)?').exec(c))) return o('lecture', m[1]);
    const v = VERBES.find(([, r]) => r.test(c)); if (!v) return null; const k = v[0], r = (v[1].exec(c)[1] || '').trim(), M = s => (m = rx(s).exec(r));
    /* « rallume-la », « et baisse-le » : l'appareil dont on vient de parler */
    if (/^(?:la|le|les)$/.test(r)) { const id = avant?.id || avant?.x || C.lit('foyer'), a = { eteins: 'eteindre', coupe: 'eteindre', arrete: 'eteindre', allume: 'allumer', monte: 'plus', baisse: 'moins', reprends: 'lecture', verrouille: 'verrouiller', endors: 'veille' }[k]; return id && a ? { action: a, x: id } : null; }
    if ((k === 'monte' || k === 'baisse') && !r) return avant && /^(?:plus|moins)$/.test(avant.action) ? { ...avant, encore: 1 } : null;
    if (/^(?:mets|monte|baisse|joue)$/.test(k)) {
      if (M('(?:(?:le |la )?(?:son|volume)(?: @)?|@) #')) return genre(m[1] || m[2]) === 'freebox' || m[2] && genre(m[2]) === 'tv' && / sur (?:la )?\d+$/.test(c) /* une chaîne */ ? null : o('volume', m[1] || m[2], { niveau: nombre(m[3] || m[4]) }); if (M('(?:le |la )?(?:son|volume) #(?: @)?')) return o('volume', m[3], { niveau: nombre(m[1] || m[2]) });
    }
    if (k === 'monte' || k === 'baisse') return M(`(?:(?:le |la )?(?:son|volume)(?: @)?|@)(?: de (${NB}))?`) ? o(k === 'monte' ? 'plus' : 'moins', m[1] || m[2], m[3] ? { niveau: nombre(m[3]) } : {}) : null;
    if (k === 'mute') return M('(?:(?:le )?son(?: @)?|@)?') ? o('muet', m[1] || m[2]) : null; if (k === 'change') return /^de (?:radio|station)$/.test(r) ? o('radio') : null;
    if (k === 'verrouille') return M('(?:la session )?@') && !seul(m[1]) ? o('verrouiller', m[1]) : null;
    if (k === 'endors') return M('@') && !seul(m[1]) ? o('veille', m[1]) : null;
    if (/^(?:remets|allume)$/.test(k) && M('(?:le |du )?(?:son|volume)(?: @)?')) return o('son', m[1]);
    if (/^(?:eteins|coupe|arrete)$/.test(k)) {
      if (M('(?:l |son |les |mon )?ecrans?(?: @)?')) return m[1] ? o(genre(m[1]) === 'tv' ? 'eteindre' : 'ecran_off', m[1]) : avant && !/^l /.test(r) ? { action: 'ecran_off', x: avant.x, id: avant.id } : null;
      if (M('(?:le |tout le )?(?:son|volume)(?: @)?')) return o('muet', m[1]); if (M('(?:la |le |l )?(radio|musique|lecture|morceau|chanson)(?: @)?')) return o('arret', m[2], m[1] === 'radio' ? { radio: 1 } : { musique: 1 });
      return M('@') && !seul(m[1]) ? o(k !== 'eteins' && genre(m[1]) === 'google' ? 'arret' : 'eteindre', m[1]) : null;
    }
    if (k === 'allume' && M('@') && !seul(m[1])) return o('allumer', m[1]);
    if (k === 'mets') {
      if (M('(?:(?:le )?son(?: @)? |@ )?(plus|moins) fort(?: @)?')) return o(m[3], m[1] || m[2] || m[4], { fort: 1 });
      if (M('@ en (?:mode )?(?:sourdine|muet|silencieux)') || M('(?:le )?son(?: @)? en (?:sourdine|muet)') || M('en (?:sourdine|muet)(?: @)?')) return o('muet', m[1]);
      if (M('@ (?:en|sur) pause') || M(`(?:sur |en |la )?pause(?: @)?`) || M(`(?:la |le |l )?(?:${GENS}) (?:en|sur) pause(?: @)?`)) return o('pause', m[1]);
      if (M('@ en veille') || M('en veille @')) return seul(m[1]) ? null : o('veille', m[1]); if (M('@ en (?:marche|route)')) return seul(m[1]) ? null : o('allumer', m[1]); if (M('(?:la )?lecture(?: @)?')) return o('lecture', m[1]);
    }
    if (/^(?:reprends|remets)$/.test(k) && r && M(`(?:(?:la |le |l )?(lecture|${GENS}))?(?: ?@)?`)) return o('lecture', m[2], /radio|musique|morceau|chanson/.test(m[1] || '') ? { musique: 1 } : {});
    return contenu(k, r);
  }
  /* une radio ou une appli, sur un appareil nommé ou non */
  function contenu(k, r) {
    if (!r || PASNOUS.test(r)) return null; const { rx } = lexique(), net = x => x.replace(/^sur /, '').replace(/^(?:(?:la |une |l |le )?(?:radio|station|chaine|appli(?:cation)?) (?:sur )?)?(?:(?:la|le|les|l|du|de la|de l) )?/, ''); let m, x = '', q = r;
    /* « la TV en direct » est une appli : on cherche le nom entier avant de chercher un appareil dedans */
    let ra = radio(net(r), /^(?:sur )?(?:la )?radio /.test(r)), ap = !ra && appli(net(r)); if (!ra && !ap) { if ((m = rx('@ sur (.+)').exec(r))) { x = m[1]; q = m[2]; } else if ((m = rx('(.+?) @').exec(r)) || (m = rx('(la radio|(?:de )?la musique)').exec(r))) { q = m[1]; x = m[2] || ''; } else return null; ra = radio(net(q), true); ap = appli(net(q)); }
    const g = x && genre(x), M = (action, quoi) => ({ action, ...(x ? { x } : {}), ...(quoi ? { quoi } : {}) }); if (x && !g) return null;
    if (/^(?:(?:de )?la |une )?(?:radio|musique)$/.test(q)) return (!x && k !== 'allume' && !/radio/.test(q)) || g && g !== 'google' && !seul(x) ? null : M('radio');
    if (/^(?:la|le|l|ma|mon|cette|ce)$/.test(q)) return g === 'tv' || g === 'player' ? { action: 'allumer', x: q + ' ' + x } : null;
    if (ra && k === 'ouvre' && !x && !/\bradio\b/.test(r)) return null; /* « ouvre franceinfo » : le site */
    if (ra && (!g || g === 'google' || seul(x))) return M('radio', ra[1]); if (ap && (!g || g === 'tv' || g === 'player' || seul(x))) { if (x && seul(x) && g !== 'tv' && vise(x).every(a => a.genre !== 'tv')) return null;
      /* sans dire « à la télé », « ouvre YouTube » reste le site ; « lance YouTube » va à la télé quand elle est allumée */
      return x || !/^(?:ouvre|lance|allume)$/.test(k) || k === 'lance' && (/\b(?:tv|hdmi)\b/i.test(ap[1]) || S?.appareils.some(a => a.genre === 'tv' && a.etat?.allumee)) ? M('appli', ap[1]) : null; }
    /* un appareil nommé, un contenu inconnu : on répondra qu'on ne le trouve pas, avec ce qui existe */
    return S && (g === 'tv' || g === 'google') && !seul(x) && q.split(' ').length < 4 && !/\d/.test(q) ? M(g === 'tv' ? 'appli' : 'radio', q) : null;
  }
  const CAP = { tv: 'allumer eteindre volume plus moins muet son appli lecture pause', player: 'allumer eteindre plus moins muet son lecture pause appli', google: 'radio volume plus moins muet son lecture pause arret eteindre', pc: 'volume plus moins muet son lecture pause verrouiller ecran_off', ordi: 'allumer eteindre veille volume plus moins muet son lecture pause verrouiller', freebox: '' }, sait = (g, a) => ` ${CAP[g]} `.includes(` ${a} `);
  const restreint = (L, action) => { const l = L.filter(a => sait(a.genre, action)); return l.length ? l : L; };
  let question = null; /* « Sur quel appareil ? » : la phrase suivante, et elle seule, peut y répondre */
  function ordres(n) {
    const p = plat(n), O = []; if (!p) return null; const relie = !E || E.relie, ambiance = app.son?.joue?.(), { rx } = lexique();
    if (question && question.tour === tour) { const m = rx('@').exec(p); if (m) return fini([{ ...question.o, x: m[1] }]); const r = question.o.action === 'radio' && radio(p.replace(/^(?:la radio |la |le )/, ''), true); if (r) return fini([{ ...question.o, quoi: r[1] }]); }
    for (const c of bouts(p)) { if (AVANT.test(c)) continue; const o = ordre(c, O.at(-1)); if (!o) return null; if (o.encore) continue; const av = O.at(-1);
      /* « allume la télé et monte le son » : le son dont on parle est celui de l'ordre d'avant */
      if (!o.x && !o.radio && !o.musique && av && !/^(?:eteindre|veille|arret)$/.test(av.action) && /^(?:plus|moins|volume|muet|son|pause)$/.test(o.action)) { if (av.x) Object.assign(o, { x: av.x, id: av.id }); else if (av.action === 'radio' || av.radio || av.musique) o.musique = 1; else if (av.action === 'appli') o.x = 'la tele'; }
      if (o.x) { const l = o.x === C.lit('foyer') ? [] : restreint(vise(o.x), o.action); if (!l.length && !S?.appareils.some(a => a.id === o.x)) { if (!S) o.id = nu(o.x); else if (seul(o.x) && o.action !== 'radio') return null; } if (l.length === 1) o.id = S ? l[0].id : nu(o.x); } O.push(o); }
    if (!O.length) return null;
    /* aucun appareil nommé : un son d'ambiance de l'app passe d'abord, et rien ne vise une maison qui n'est pas reliée */
    if (O.some(o => !o.x && !o.quoi && (!E?.branche || ambiance && !o.radio || o.fort && !joue().length)) || !relie && O.some(o => !o.x || genre(o.x) === 'freebox')) return null;
    return fini(O);
  }
  function fini(O) { const G = (S?.appareils || []).filter(a => a.genre === 'google'), L = O.map(o => ({ ...(o.id || o.x ? { appareil: o.id || nu(o.x) } : o.radio || o.musique ? { appareil: G.length === 1 ? G[0].id : 'enceinte' } : {}), action: o.action, ...(o.niveau != null ? { niveau: o.niveau } : {}), ...(o.quoi ? { quoi: o.quoi } : {}) })), [a, ...b] = L; return { ...a, ...(b.length ? { puis: JSON.stringify(b) } : {}), no: ++numero }; }
  let numero = 0; /* deux « monte le son » de suite sont deux demandes : sans ce numéro, le cerveau croirait à un doublon */

  /* ================= FAIRE ================= */
  const GENRE = { tv: 'f', tele: 'f', television: 'f', box: 'f', freebox: 'f', enceinte: 'fe', pc: 'm', player: 'm', ordi: 'me', ordinateur: 'me', ecran: 'me' }, sorte = a => GENRE[plat(a.nom).split(' ')[0]] || '', e = a => /f/.test(sorte(a)) ? 'e' : '';
  const nom = a => /^(?:Enceinte|Box|Ordi|Écran|Télé)/.test(a.nom) ? a.nom[0].toLowerCase() + a.nom.slice(1) : a.nom, le = a => { const g = sorte(a); return (!g ? '' : /e/.test(g) ? 'l’' : g === 'f' ? 'la ' : 'le ') + nom(a); }, de = a => { const g = sorte(a); return (g === 'm' ? 'du ' + nom(a) : (/^[aeiouyéè]/i.test(le(a)) && !g ? 'd’' : 'de ') + le(a)); };
  const PRETS = ['connecte', 'veille'], JOUE = a => PRETS.includes(a.statut) && (a.genre === 'google' ? a.etat.lecture === 'lecture' : a.genre === 'tv' && a.etat.allumee), joue = () => (S?.appareils || []).filter(JOUE);
  /* l'appareil visé, ou la question à poser */
  function cible(o) {
    const A = E.etat.appareils, d = o.appareil && A.find(a => a.id === o.appareil); if (d) return d; let L = o.appareil ? restreint(vise(o.appareil), o.action) : [];
    if (!o.appareil) { const G = g => A.filter(a => a.genre === g); L = /^(?:radio|arret)$/.test(o.action) ? G('google') : o.action === 'appli' ? G('tv') : o.action === 'ecran_off' ? G('pc') : o.action === 'son' ? A.filter(a => a.etat.muet && sait(a.genre, 'son')) : o.action === 'lecture' ? A.filter(a => a.genre === 'google' && a.etat.lecture === 'pause' || a.genre === 'tv' && a.etat.allumee) : joue().filter(a => sait(a.genre, o.action));
      if (!L.length) throw non(/^(?:radio|appli|arret)$/.test(o.action) ? 'Je ne vois aucun appareil pour cela chez vous{M}.' : 'Rien ne joue chez vous{M}. Dites-moi quel appareil, par exemple « la télé à 20 ».'); }
    if (!L.length) throw non(`Je ne connais pas « ${o.appareil} » chez vous{M}. Je vois ${etc(A.map(le))}.`);
    if (L.length > 1) throw non(`Sur quel appareil{M} ? ${cap(L.slice(0, 4).map(le).join(', ').replace(/, (?!.*, )/, ' ou '))}.`, { question: o, choix: L }); return L[0];
  }
  const SANS = { a_associer: a => `${cap(le(a))} est à associer sur le PC de la maison{M}. Je ne peux pas ${a.genre === 'player' ? 'le' : 'l’'} commander avant.`, association: a => `L’association ${de(a)} est en cours{M}.`, attente: a => `${cap(le(a))} se connecte encore{M}.`, absent: a => `Je ne vois pas ${le(a)} à la maison{M}.` };
  /* ce qui part vraiment vers le PC : { ordre, dit, retour } ; ou { deja } quand il n'y a rien à faire ; ou la raison du refus */
  function prepare(o, a) {
    const t = a.etat || {}, X = (action, valeur) => ({ appareil: a.id, action, ...(valeur === undefined ? {} : { valeur }) }), v0 = t.volume == null ? null : Math.round(+t.volume), rend = (x, dit, retour, trait) => ({ ordre: x, dit, retour, trait }), au = `${cap(le(a))} est`; let q = o.action;
    if (a.genre === 'freebox') throw non(`Je ne peux pas commander ${le(a)} d’ici{M}. Je peux seulement vous dire si Internet marche.`);
    if (SANS[a.statut]) throw non(SANS[a.statut](a)); if (!PRETS.includes(a.statut)) throw non(`${cap(le(a))} ne répond pas{M}.`);
    if (a.genre === 'pc' && /^(?:eteindre|veille)$/.test(q)) throw non(`Je n’éteins pas ${le(a)}{M} : c’est lui qui commande la maison. Je peux éteindre son écran, ou le verrouiller.`); if (/^(?:pc|google)$/.test(a.genre) && q === 'allumer') return { deja: a.genre === 'pc' ? `${au} déjà allumé${e(a)}{M}.` : `${au} toujours prêt${e(a)}{M}. Dites-moi quelle radio y mettre.` };
    if (q === 'veille' && a.genre !== 'ordi') q = 'eteindre'; const s = a.genre === 'ordi' ? ' ou en veille' : '';
    if (a.genre !== 'google' && a.genre !== 'pc') { if (q === 'eteindre' && !t.allumee) return { deja: `${au} déjà éteint${e(a)}${s}{M}.` }; if (q !== 'allumer' && !t.allumee) throw non(`${au} éteint${e(a)}${s}{M}. Dites « allume ${le(a)} » d’abord.`); if (q === 'allumer' && t.allumee && a.genre !== 'tv') return { deja: `${au} déjà allumé${e(a)}{M}.` }; }
    if (!sait(a.genre, q) && q !== 'volume') throw non(`${cap(le(a))} ne sait pas faire cela à distance{M}.`); if (a.genre === 'ordi' && q !== 'allumer' && !t.compagnon) throw non(`Je ne peux qu’allumer ${le(a)}{M}. Pour le reste, son compagnon est à installer : voir Réglages, dans Oryn Maison.`);
    if (q === 'eteindre' && a.genre === 'google') q = 'arret'; const memo = t.volume != null && t.radio && t.lecture === 'lecture' ? X('radio', t.radio) : null;
    if (/^(?:volume|plus|moins)$/.test(q)) {
      if (a.genre === 'player') { if (q === 'volume') throw non(`Le son ${de(a)} se règle cran par cran{M}. Dites « monte le son ${de(a)} ».`); return rend(X(q), `J’ai ${q === 'plus' ? 'monté' : 'baissé'} le son ${de(a)} d’un cran{M}.`, X(q === 'plus' ? 'moins' : 'plus')); }
      if (q === 'volume' ? o.niveau == null : v0 == null) throw non(q === 'volume' ? 'À quel volume{M} ?' : `Je ne connais pas le volume actuel ${de(a)}{M}. Donnez-moi un niveau.`); if (o.niveau > 100) throw non('Le volume va de 0 à 100{M}.');
      const v = q === 'volume' ? o.niveau : Math.max(0, Math.min(100, v0 + (q === 'plus' ? 1 : -1) * (o.niveau || PAS))); return v === v0 && !t.muet ? { deja: `Le son ${de(a)} est déjà à ${v}{M}.` } : rend(X('volume', v), `Le son ${de(a)} est à ${v}{M}.`, v0 == null ? null : X('volume', v0), { i: '', t: String(v) }); }
    if (q === 'muet' || q === 'son') { const m = q === 'muet'; return t.muet === m ? { deja: `Le son ${de(a)} est déjà ${m ? 'coupé' : 'actif'}{M}.` } : rend(X('muet', m), `J’ai ${m ? 'coupé' : 'remis'} le son ${de(a)}{M}.`, X('muet', !m)); }
    if (q === 'radio') { const r = o.quoi && radios().find(r => r[1] === o.quoi) || o.quoi && radio(o.quoi, true); if (r) return rend(X('radio', r[0]), `${r[1]} joue sur ${le(a)}{M}.`, memo || X('arret')); if (!(E.etat.radios || []).length) throw non(`${cap(le(a))} ne me propose aucune radio{M}.`); throw non(o.quoi ? `Je n’ai pas de radio « ${o.quoi} »{M}. Laquelle vous ferait plaisir ?` : 'Quelle radio{M} ?', { question: { appareil: a.id, action: 'radio' }, radios: E.etat.radios }); }
    if (q === 'appli') { if (a.genre !== 'tv') throw non(`D’ici, je n’ouvre une application que sur la télévision{M}.`); const r = appli(o.quoi || ''); if (!r) throw non(`Je ne trouve pas « ${o.quoi || '?'} » sur ${le(a)}{M}. J’y vois ${etc((E.etat.applis || []).slice(0, 5).map(x => x[1]))}.`); const av = appli(t.appli_nom || ''); return rend(X('appli', r[0]), `${r[1]} est ouvert sur ${le(a)}{M}.`, av && av !== r ? X('appli', av[0]) : null); }
    if (q === 'pause' || q === 'lecture') { if (a.genre !== 'tv' && a.genre !== 'google') return rend(X('lecture'), `J’ai appuyé sur « lecture ou pause » ${de(a)}{M}.`, X('lecture')); if (a.genre === 'google' && (!t.lecture || t.lecture === 'arret')) throw non(`${cap(le(a))} ne joue rien{M}. Dites par exemple « mets ${(E.etat.radios || [['', 'la radio']])[0][1]} ».`); return q === 'pause' ? rend(X(q), `${au} en pause{M}.`, X('lecture')) : rend(X(q), `La lecture reprend sur ${le(a)}{M}.`, X('pause')); }
    if (q === 'arret') return a.genre === 'google' && t.lecture === 'arret' ? { deja: `${cap(le(a))} ne joue déjà plus rien{M}.` } : rend(X(q), `J’ai arrêté la lecture sur ${le(a)}{M}.`, memo);
    return { eteindre: () => rend(X(q), `J’ai éteint ${le(a)}{M}.`, a.genre === 'ordi' ? null : X('allumer')), allumer: () => rend(X(q), `J’ai allumé ${le(a)}{M}.`, a.genre === 'ordi' ? null : X('eteindre')), veille: () => rend(X(q), `J’ai mis ${le(a)} en veille{M}.`), verrouiller: () => rend(X(q), `J’ai verrouillé ${le(a)}{M}.`), ecran_off: () => rend(X(q), `J’ai éteint l’écran ${de(a)}{M}.`) }[q]();
  }
  const liste = a => { let b = []; try { b = a.puis ? JSON.parse(a.puis) : []; } catch (x) { /* une suite abîmée ne part pas */ } return [{ appareil: a.appareil, action: a.action, niveau: a.niveau, quoi: a.quoi }, ...(Array.isArray(b) ? b : []).filter(o => o && ACTIONS.includes(o.action)).slice(0, 5)]; };
  const vers = (o, a) => o.action === 'volume' ? o.niveau : o.action === 'plus' && a.etat.volume != null ? Math.min(100, a.etat.volume + (o.niveau || PAS)) : null;
  /* un ordinateur qu'on éteint, un son qui monte au-dessus de 60 : on demande avant. Baisser de 90 à 70 ne dérange personne */
  const grave = o => { try { const a = cible(o); return a.genre === 'ordi' && /^(?:eteindre|veille)$/.test(o.action) && !!a.etat.allumee || a.genre !== 'player' && vers(o, a) > HAUT && !(vers(o, a) <= a.etat.volume); } catch (x) { return false; } };
  const FAIRE = { allumer: 'Allumer', eteindre: 'Éteindre', veille: 'Mettre en veille', muet: 'Couper le son', son: 'Remettre le son', lecture: 'Reprendre la lecture', pause: 'Mettre en pause', arret: 'Arrêter la lecture', plus: 'Monter le son', moins: 'Baisser le son', verrouiller: 'Verrouiller', ecran_off: 'Éteindre l’écran' }, ACTIONS = [...Object.keys(FAIRE), 'volume', 'radio', 'appli'], quoiFaire = o => o.action === 'volume' ? `Volume à ${o.niveau}` : o.quoi ? `Mettre ${o.quoi}` : o.action === 'radio' ? 'Mettre la radio' : FAIRE[o.action], simule = () => app.demo || E?.etat?.demo ? ' (Appareils simulés.)' : '';
  const defait = L => async () => { if (!L.length || L.includes(null)) throw non('Cet ordre ne s’annule pas{M}. Dites-moi plutôt ce que vous voulez.'); for (const x of [...L].reverse()) { const r = await envoie(x); if (/en cours/i.test(r?.dit || '')) throw non('Le retour en arrière est en cours{M}.'); } };
  R.ajoute({ nom: 'maison_agir', entier: true, perm: 'maison', risque: 'ecriture', enCours: 'Je commande la maison', delai: 45e3, quand: pret, desc: 'Commande un appareil de la maison connectée (télévision, enceinte, Player, ordinateurs) : allumer, éteindre, volume, radio, appli de la télé… Ne sait pas changer de chaîne',
    params: P({ appareil: T('identifiant ou nom de l’appareil, tel que donné par maison_etat', { maxLength: 60 }), action: T('action ; « muet » coupe le son, « son » le remet', { enum: ACTIONS }), niveau: { type: 'integer', description: 'volume de 0 à 100, ou écart pour plus et moins', minimum: 0, maximum: 999 }, quoi: T('nom de la radio ou de l’appli', { maxLength: 60 }), puis: T('réservé à Oryn : laisser vide', { maxLength: 900 }), no: { type: 'integer', description: 'réservé à Oryn : laisser vide' } }, ['action']),
    phrases: [[/^.{3,200}$/, (m, p, n) => ordres(n)]], confirme: a => liste(a).some(grave),
    apercu(a) {
      const L = liste(a); if (L.length > 1) return { titre: 'Envoyer ces ordres à la maison ?', lignes: L.map(o => { let n = 'Maison'; try { n = cible(o).nom; } catch (x) { /* dit au moment d'agir */ } return [n, quoiFaire(o)]; }), oui: 'Envoyer' };
      const o = L[0]; let d; try { d = cible(o); const x = prepare(o, d); if (x.deja) return x.deja; } catch (x) { if (x.dit) return x.dit; throw x; } const v = vers(o, d);
      if (v != null) return { titre: `Mettre ${le(d)} à ${v} ?`, lignes: [...(d.etat.volume == null ? [] : [['Actuellement', String(d.etat.volume)]]), ['Volume', `${v} sur 100`]], oui: 'Mettre' }; return { titre: `${quoiFaire(o)} : ${le(d)} ?`, ...(d.genre === 'ordi' && o.action === 'eteindre' ? { texte: 'Ce qui n’y est pas enregistré pourrait être perdu.' } : {}), oui: quoiFaire(o).split(' ')[0] };
    },
    async run(a, { coupe = () => false } = {}) {
      const L = liste(a), dits = [], retours = []; let ok = true, panne = 0, trait = null, x = null;
      for (let i = 0; i < L.length && !coupe(); i++) try {
        if (i || age() > 4e3) await lis(); if (coupe()) break; const r = pret(); if (r !== true) throw non(r); const d = cible(L[i]); C.pose('foyer', d.id); x = prepare(L[i], d); if (x.deja) { dits.push(x.deja); continue; }
        const rep = await envoie(x.ordre); if (rep?.dit) { ok = false; dits.push(/en cours/i.test(rep.dit) ? `C’est en cours{M} : ${quoiFaire(L[i]).toLowerCase()}, ${le(d)}. Je n’ai pas encore la confirmation.` : `Le PC de la maison répond{M} : « ${rep.dit} »`); continue; }
        dits.push(x.dit); retours.push(x.retour || null); trait = x.trait || trait;
      } catch (y) { if (!y.dit) throw y; ok = false; panne = panne || y.panne; dits.push(y.dit); if (y.question) { question = { o: y.question, tour: tour + 1 }; return { ok: false, question: true, attend: 1, dit: un(dits), vue: { k: 'liste', titre: y.radios ? 'Radios' : 'Quel appareil ?', l: y.radios ? y.radios.map(r => ({ t: r[1], dis: r[1] })) : y.choix.map(c => ({ t: c.nom, s: bref(c), dis: c.nom })) } }; } if (i < L.length - 1) dits.push('Je m’arrête là.'); break; }
      /* « stop » : rien d'autre ne part, et ce qui était déjà parti est dit */
      if (coupe()) { if (dits.length) app.ui.toast?.(K.persona.mets('Déjà fait : ' + un(dits))); return { ok: false, dit: '' }; }
      return { ok, ...(panne ? { panne } : {}), dit: un(dits) + simule(), ...(trait ? { trait } : {}), ...(ok && retours.length ? { defaire: defait(retours) } : {}) };
    } });
  /* une seule civilité par réponse */
  const un = L => L.map((t, i) => i ? t.replace(/\{M\}/g, '') : t).join(' ');

  /* ================= LES SCÈNES ================= */
  const JOUER = er('lanc|activ|jou|demarr|declench|enclench|pass|execut') + '|mets|mettre|mettez|fais', ANNULER = er('annul|arret|desactiv|stopp|quitt|coup|enlev|termin');
  function jouee(n) {
    let chez = 0; const B = bouts(plat(n).replace(/\broutine\b/g, 'scene')).filter((c, i, L) => !(AVANT.test(c) && L.length > 1)); if (B.length !== 1 || E && !E.relie && !/\bscene\b/.test(B[0])) return null; const c = B[0].replace(/^(?:me |m |nous )/, '').replace(/ (?:a la maison|chez moi)$/, x => { chez = 1; return ''; }); let m, s;
    if (new RegExp(`^(?:${ANNULER})(?: moi)? (?:la |cette |ma |l )?(?:derniere )?scene(?: .{2,30})?$`).test(c)) return { annuler: true };
    if ((m = new RegExp(`^(?:${ANNULER}) (?:la |le |l )?(.{4,40})$`).exec(c)) && / /.test(m[1]) && scene(m[1])) { const w = K.mots(m[1]); return app.connus().some(x => [...K.mots(x.title)].some(y => w.has(y))) ? null : { annuler: true }; }
    if (/^(?:re)?(?:mets|met|mettre|mettez)(?: moi)?(?: tout| la maison)? comme avant$/.test(c)) return S?.annulable ? { annuler: true } : null;
    if (/^(?:(?:eteins|eteindre|eteignez) tout|tout eteindre)(?: (?:dans la maison|les appareils))?$/.test(c)) return E?.relie ? { scene: 'tout éteindre' } : null;
    if ((m = new RegExp(`^(?:(?:${JOUER})(?: moi| nous)? )?(?:(?:la|une|ma|le) )?scene(?: (?:de |du |d )?(.{2,40}))?$`).exec(c)) && (m[1] || /^(?:lance|active|mets|joue)/.test(c))) return { scene: (s = m[1] && scene(m[1], true)) ? s.nom : m[1] || '?' };
    if ((m = /^(?:mets|mettre|mettez|passe|passer|passez|bascule|basculer)(?: moi)? (?:la maison|l appart(?:ement)?|chez moi)(?: (?:en|sur))?( mode| ambiance)?(?: (?:la |le ))? ?(.{2,40})$/.exec(c)) && ((s = scene(m[2], true)) || m[1])) return { scene: s ? s.nom : m[2] };
    if ((m = new RegExp(`^(?:${JOUER})(?: moi| nous)?(?: (?:le|en))? mode (.{2,40})$`).exec(c)) && chez && (s = scene(m[1], true))) return { scene: s.nom };
    /* sans le mot « scène », il faut le nom entier, en plusieurs mots : « lance la soirée film ». « Bonne nuit » et « je pars », seuls, restent des politesses */
    if ((m = new RegExp(`^(?:${JOUER})(?: moi| nous)? (?:la |le |l |ma |mon )?(.{4,40})$`).exec(c)) && / /.test(m[1]) && (s = scene(m[1]))) return { scene: s.nom }; return null;
  }
  R.ajoute({ nom: 'maison_scene', perm: 'maison', risque: 'ecriture', enCours: 'Je prépare la maison', delai: 45e3, quand: pret, desc: 'Lance une scène de la maison connectée (plusieurs appareils à la fois), ou annule la dernière', params: P({ scene: T('nom de la scène, tel que donné par maison_etat', { maxLength: 60 }), annuler: { type: 'boolean' }, no: { type: 'integer', description: 'réservé à Oryn : laisser vide' } }),
    phrases: [[/^.{3,200}$/, (m, p, n) => { const r = jouee(n); return r && { ...r, no: ++numero }; }]],
    apercu({ scene: x, annuler }) { if (annuler) return { titre: 'Remettre la maison comme avant la scène ?', oui: 'Remettre' }; const s = scene(x || '', true); return s ? { titre: `Lancer la scène « ${s.nom} » ?`, oui: 'Lancer' } : inconnue(x).dit; },
    async run({ scene: x, annuler }) {
      const annule = [['Annuler la scène', 'annule la scène']];
      if (annuler) { if (!E.etat.annulable && !S.annulable) return { ok: false, dit: 'Il n’y a aucune scène à annuler{M}.' }; const r = await envoie({ annuler: true }); S.annulable = E.etat.annulable = false; return /interrompue/i.test(r?.dit || '') ? { ok: false, dit: `Le PC de la maison répond{M} : « ${r.dit} »` } : /en cours/i.test(r?.dit || '') ? { ok: false, dit: 'Le retour en arrière est en cours{M}.' } : { dit: 'La maison est revenue comme avant la scène{M}.' + simule() }; }
      const s = scene(x || '', true); if (!s) return inconnue(x); const r = await envoie({ scene: s.id }), d = String(r?.dit || '').replace(/^.*\(démo\)$/, ''); S.annulable = true;
      if (/^c.est en cours/i.test(d)) return { ok: false, dit: `La scène « ${s.nom} » est en cours{M}. Je n’ai pas encore la confirmation.`, suites: annule }; if (d) return { ok: false, dit: `La scène « ${s.nom} » est lancée{M}, mais tout n’a pas suivi : ${d}`, suites: annule };
      return { dit: `La scène « ${s.nom} » est en place{M}.` + simule(), defaire: defait([{ annuler: true }]) };
    } });
  const inconnue = x => { const L = (E?.etat || S)?.scenes || []; return { ok: false, dit: !L.length ? 'Aucune scène n’est réglée sur le PC de la maison{M}.' : x && x !== '?' ? `Je ne connais pas la scène « ${x} »{M}. Voici les vôtres.` : 'Laquelle{M} ? Voici vos scènes.', vue: L.length ? { k: 'liste', titre: 'Vos scènes', l: L.map(s => ({ t: s.nom, dis: 'lance la scène ' + s.nom })) } : null }; };

  /* ================= L'ÉTAT, DIT ================= */
  const debit = v => (v >= 100 ? Math.round(v) : v).toLocaleString('fr-FR'), SANS2 = { a_associer: 'À associer sur le PC de la maison', association: 'Association en cours', attente: 'Connexion en cours', absent: 'Hors de la maison' };
  /* une ligne de liste */
  const bref = a => { const t = a.etat || {}; return SANS2[a.statut] || (!PRETS.includes(a.statut) ? a.detail || 'Ne répond pas' : a.genre === 'freebox' ? t.ligne === false ? 'Internet est coupé' : 'Internet marche' : a.genre === 'google' ? t.titre && t.lecture !== 'arret' ? `${t.lecture === 'pause' ? 'En pause' : 'Joue'} : ${t.titre}` : 'Ne joue rien' : a.genre === 'pc' ? t.batterie == null ? 'Allumé' : `Batterie ${t.batterie} %` : t.allumee ? t.appli_nom || 'Allumé' + e(a) : a.genre === 'ordi' ? 'Éteint ou en veille' : 'Éteint' + e(a)); };
  function phrase(a, sujet) {
    const t = a.etat || {}, X = cap(le(a)); if (SANS[a.statut]) return SANS[a.statut](a); if (!PRETS.includes(a.statut)) return `${X} ne répond pas{M}.`; const son = t.muet ? ', son coupé' : t.volume != null ? `, volume ${Math.round(t.volume)}` : '';
    if (sujet === 'volume') return a.genre !== 'google' && a.genre !== 'pc' && !t.allumee ? `${X} est éteint${e(a)}{M}.` : t.volume == null ? `Je ne connais pas le volume ${de(a)}{M}.` : `Le son ${de(a)} est à ${Math.round(t.volume)}${t.muet ? ', mais il est coupé' : ''}{M}.`;
    if (a.genre === 'freebox') return t.ligne === false ? 'Internet est coupé{M}, d’après votre box.' : `Internet marche{M}${t.debit_down == null ? '' : ` : ${debit(t.debit_down)} mégabits reçus par seconde en ce moment, ${debit(t.debit_up)} envoyés`}.`;
    if (a.genre === 'google') return t.titre && t.lecture !== 'arret' ? `${X} ${t.lecture === 'pause' ? 'est en pause sur' : 'joue'} ${t.titre}{M}${son}.` : `${X} ne joue rien{M}.`; if (a.genre === 'pc') return `${X} est allumé${e(a)}{M}${t.batterie == null ? '' : `, batterie à ${t.batterie} %${t.secteur ? ', branché' + e(a) : ''}`}${son}.`;
    return t.allumee ? `${X} est allumé${e(a)}{M}${t.appli_nom ? `, sur ${t.appli_nom}` : ''}${son}.${sujet === 'lecture' && a.genre === 'tv' ? ' Le programme des chaînes, je ne le connais pas.' : ''}` : `${X} est éteint${e(a)}${a.genre === 'ordi' ? ' ou en veille' : ''}{M}.`;
  }
  const ETRE = '(?:est|sont|est elle|est il|est ce que c est)', ETATS = '(?:allumee?s?|eteinte?s?|en (?:marche|veille|route|pause|ligne)|connectee?s?|branchee?s?|associee?s?)';
  function etat(n) {
    const p = plat(n).replace(/ , /g, ' '), q = /^(?:est ce qu(?:e|))/.test(p), c = p.replace(/^(?:est ce qu(?:e|) |dis moi si |tu sais si |sais tu si |(?:et )?donc )/, '').replace(CHEVILLES, ' ').replace(/\s+/g, ' ').trim(), { rx, ou } = lexique(), M = s => (m = rx(s).exec(c)); let m, x = null, sujet = null;
    if (M(`@ ${ETRE} (?:deja |toujours |)${ETATS}${ou}?`) || M(`@ (?:marche|fonctionne|repond|tourne)(?: toujours)?${ou}?`)) x = m[1];
    else if ((q || /\bbien\b/.test(p)) && M('j ai (?:pense a )?(?:eteint|eteindre|allume|coupe|arrete) @')) x = m[1];
    else if ((m = /^(?:(?:quelles?|quels?) (?:sont )?(?:les |mes |tes |vos )?|(?:montre|liste|donne)(?: moi)? (?:les |mes |la liste des )|(?:les |mes ))(scenes|radios)(?: (?:sont )?(?:disponibles|existent|as tu|avez vous|tu as|j ai|y a t il|il y a|de la maison|a la maison|puis je (?:lancer|ecouter|mettre)))*$/.exec(c)) && (E?.relie || m[1] === 'scenes')) sujet = m[1];
    else if (M('(?:quelle est |quel est le niveau de |il reste combien de |combien de |ou en est )?(?:la |le niveau de )?batterie (?:@)(?: est)?(?: a)?(?: combien)?')) x = m[1];
    else if (M('(?:quel est |c est quoi |a combien est )?(?:le )?(?:son|volume) @(?: est)?(?: a)?(?: combien| quel niveau)?') && /combien|quel|quoi/.test(c)) { x = m[1]; sujet = 'volume'; }
    else if (M(`(?:c est quoi|quelle est|quel est|qu est ce que c est)? ?(?:que )?(?:quelle |la |le |l )?(?:radio|musique|chanson|morceau|titre|station|qu est ce) (?:qui |qu on )?(?:passe|joue|ecoute|tourne)(?: @)?`) || M('qu est ce qui (?:passe|joue)(?: @)?')) { x = m[1]; sujet = 'lecture'; if (!x && !joue().length) return null; if (!x && joue().some(a => a.genre === 'google') && /radio|musique|chanson|morceau|station|titre/.test(c)) x = joue().find(a => a.genre === 'google').nom; }
    else if (M(`(?:il )?(?:y a quoi|qu est ce qu il y a|qu y a t il|c est quoi) (?:a|sur) (la tele|la tv|la television)${ou}?`) || M(`(?:y a quoi|qu est ce qu il y a|qu y a t il|qu est ce qui passe) @`)) { if (genre(m[1]) !== 'tv') return null; x = m[1]; sujet = 'lecture'; }
    else if (M(`(?:qu est ce qui|quels? appareils?|(?:il y a|y a t il|y a) (?:quelque chose|des trucs|un truc)(?: d)?|quoi) ?(?:est |sont |reste |restent )?(?:allumee?s?|en marche|en route)${ou}?`)) sujet = 'tout';
    else if (M(`(?:tout|toute la maison) est eteinte?${ou}?`) || M(`j ai tout eteint${ou}?`)) sujet = 'eteint';
    else if (/^(?:(?:montre|affiche|donne|dis)(?: moi)? )?(?:l |quel est l )?etat (?:de la maison|des appareils|de mes appareils)$|^(?:comment va|ou en est) la maison$|^(?:(?:montre|affiche)(?: moi)? )?mes appareils$|^qu est ce qui se passe (?:a la maison|chez moi)$/.test(c)) sujet = 'tout'; else return null;
    if (E && !E.relie && x && genre(x) === 'freebox') return null; const l = x ? vise(x) : []; if (x && S && !l.length && seul(x)) return null; return { ...(x ? { appareil: S && l.length === 1 ? l[0].id : nu(x) } : {}), ...(sujet ? { sujet } : {}) };
  }
  R.ajoute({ nom: 'maison_etat', perm: 'maison', risque: 'lecture', enCours: 'Je demande à la maison', quand: pret, desc: 'État de la maison connectée : appareils (allumé, volume, ce qui joue), scènes, radios et applis disponibles, connexion Internet', params: P({ appareil: T('identifiant ou nom d’un appareil ; vide pour toute la maison', { maxLength: 60 }), sujet: T('ce qui est demandé', { enum: ['tout', 'volume', 'lecture', 'eteint', 'scenes', 'radios'] }) }),
    phrases: [[/^.{3,160}$/, (m, p, n) => etat(n)]],
    async run({ appareil, sujet }) {
      if (age() > 1500) await lis(); const r = pret(); if (r !== true) return { ok: false, dit: r }; const s = E.etat, A = s.appareils, D = appareil ? A.filter(a => a.id === appareil).concat(vise(appareil)).filter((a, i, L) => L.indexOf(a) === i).slice(0, appareil && A.some(a => a.id === appareil) ? 1 : 3) : [];
      const vue = L => ({ k: 'liste', titre: 'Chez vous' + (s.demo || app.demo ? ' · simulé' : ''), l: L.map(a => ({ t: a.nom, s: bref(a) + (a.etat?.volume != null && PRETS.includes(a.statut) && (a.genre === 'google' || a.genre === 'pc' || a.etat.allumee) ? a.etat.muet ? ', son coupé' : `, volume ${Math.round(a.etat.volume)}` : ''), act: 'go', id: 'maison' })) }), donnees = { appareils: A.map(({ id, nom, genre, statut, etat }) => ({ id, nom, genre, statut, ...etat })), scenes: s.scenes.map(x => x.nom), radios: radios().map(x => x[1]), applis_tv: (s.applis || []).map(x => x[1]) };
      if (appareil && !D.length) return { ok: false, dit: `Je ne connais pas « ${appareil} » chez vous{M}.`, vue: vue(A), externe: 1, donnees }; if (D.length) { if (D.length === 1) C.pose('foyer', D[0].id); return { dit: un(D.map(a => phrase(a, sujet))), vue: vue(D), externe: 1, donnees, ...(sujet === 'volume' && D[0].etat?.volume != null ? { trait: { i: '', t: String(Math.round(D[0].etat.volume)) } } : {}) }; }
      if (sujet === 'scenes') return s.scenes.length ? { dit: `Vous avez ${s.scenes.length} scène${s.scenes.length > 1 ? 's' : ''}{M}.`, vue: { k: 'liste', titre: 'Vos scènes', l: s.scenes.map(x => ({ t: x.nom, dis: 'lance la scène ' + x.nom })) }, donnees } : { ok: false, dit: 'Aucune scène n’est réglée sur le PC de la maison{M}.' };
      if (sujet === 'radios') return s.radios?.length ? { dit: `Vous avez ${radios().length} radio${radios().length > 1 ? 's' : ''}{M}.${v4() ? ' Voici les plus connues.' : ''}`, vue: { k: 'liste', titre: 'Radios', l: s.radios.map(x => ({ t: x[1], dis: 'mets la radio ' + x[1] })) }, donnees } : { ok: false, dit: 'Aucune radio n’est réglée{M}.' };
      /* le PC de la maison est forcément allumé : c'est lui qui répond. Il ne compte pas dans « tout est éteint » */
      const oui = A.filter(a => PRETS.includes(a.statut) && (a.genre === 'google' ? a.etat.lecture === 'lecture' : /^(?:tv|player|ordi)$/.test(a.genre) && a.etat.allumee)), dit = a => le(a) + (a.genre === 'google' ? ` (${a.etat.titre || 'en lecture'})` : a.etat.appli_nom ? ` (${a.etat.appli_nom})` : ''), muets = A.filter(a => !PRETS.includes(a.statut) && a.genre !== 'freebox' && a.statut !== 'a_associer'), seuls = A.filter(a => a.statut === 'a_associer');
      const ligne = A.find(a => a.genre === 'freebox')?.etat?.ligne === false ? ' Attention, Internet est coupé.' : '', aveugle = (muets.length ? ` Je n’ai pas de nouvelles ${etc(muets.map(de))}.` : '') + (seuls.length ? ` ${cap(etc(seuls.map(le)))} ${seuls.length > 1 ? 'restent' : 'reste'} à associer.` : '');
      return { dit: `${sujet === 'eteint' ? oui.length ? 'Non{M} : ' : 'Oui{M}, ' : oui.length ? '' : 'Rien n’est allumé chez vous{M}, '}${oui.length ? `${sujet === 'eteint' ? etc(oui.map(dit)) : cap(etc(oui.map(dit)))} ${oui.length > 1 ? 'sont en marche' : 'est en marche'}${sujet === 'eteint' ? '' : '{M}'}.` : A.some(a => a.genre === 'pc') ? 'sauf le PC de la maison, qui me répond.' : 'd’après le PC de la maison.'}${aveugle}${ligne}`, vue: vue(A), externe: 1, donnees };
    } });

  /* ================= LES RÉVEILS DE L'ENCEINTE, LES JEUX, LES ROUTINES =================
     « réveille-moi à 7 h » reste une alarme de l'iPhone (outils.js) : ici, seulement quand on nomme l'enceinte ou une radio */
  const v3 = () => S?.plus?.version >= 3, pret3 = a => { const r = pret(a); return r !== true ? r : v3() || 'Oryn Maison est à mettre à jour pour cela{M}.'; }, LJ = ['lundi', 'mardi', 'mercredi', 'jeudi', 'vendredi', 'samedi', 'dimanche']; pret3.relit = pret.relit;
  const BOITE = /(?: |^)(?:sur|avec|par|dans|de) (?:l'|la |le |ma |mon )?(?:enceinte|google(?: home)?(?: mini)?|home mini|haut[- ]parleur)(?: connectee)?(?: (?:de la|du|de l'|dans la|a la) ?[a-z]+)?(?= |$)/;
  /* on cherche sans accents, on coupe dans le texte d'origine : même longueur */
  const ote = (t, re) => { const m = re.exec(nz(t)); return m ? (t.slice(0, m.index) + ' ' + t.slice(m.index + m[0].length)).replace(/\s+/g, ' ').trim() : t; };
  const FOIS = [[/\b(?:tous les (?:jours|matins)|chaque (?:jour|matin))\b(?! de)/, '0123456'], [/\b(?:en semaine|(?:tous )?les jours de (?:la )?semaine|du lundi au vendredi)\b/, '01234'], [/\b(?:le|les|chaque|tous les) week[- ]?ends?\b/, '56']];
  const dirH = h => { const [a, b] = h.split(':'); return `${+a} h${+b ? ' ' + b : ''}`; }, dirJ = J => ({ '0,1,2,3,4,5,6': 'tous les jours', '0,1,2,3,4': 'en semaine', '5,6': 'le week-end' })[J.join()] || etc(J.map(j => 'le ' + LJ[j]));
  function reveilDe(texte) {
    let t = ote(texte, /\b(?:s'il te plait|s'il vous plait|stp|svp|merci)\b/), jours = ''; const dit = BOITE.test(nz(t)), r = [...radios()].sort((a, b) => b[1].length - a[1].length).map(r => [r, new RegExp(`\\b(?:avec|sur|en mettant) (?:la radio )?${ex(nz(r[1]).replace(/[’']$/, ''))}['’]?(?= |$)`)]).find(x => x[1].test(nz(t)));
    if (!dit && !r) return null; if (r) t = ote(t, r[1]); t = ote(t, BOITE);
    const f = FOIS.find(x => x[0].test(nz(t))); if (f) { jours = f[1]; t = ote(t, f[0]); } else { const re = new RegExp(`\\b(?:tous les|chaque|les) (${LJ.join('|')})s?\\b`), m = re.exec(nz(t)); if (m) { jours = String(LJ.indexOf(m[1])); t = ote(t, re); } }
    const q = app.parseQuick('zq ' + t); if (q?.kind !== 'event' || q.allDay || !(q.heureDite || q.relatif) || !/^zq$/i.test(q.title)) return null;
    return { heure: `${String(q.h).padStart(2, '0')}:${String(q.mi).padStart(2, '0')}`, ...(jours ? { jours } : q.jourDit ? { date: q.day } : {}), ...(r ? { radio: r[0][1] } : {}) };
  }
  const sonne = () => S?.plus?.reveils?.sonne, heureDans = n => { const q = app.parseQuick('zq à ' + n); return q?.kind === 'event' && !q.allDay ? `${String(q.h).padStart(2, '0')}:${String(q.mi).padStart(2, '0')}` : ''; };
  R.ajoute({ nom: 'maison_reveil', perm: 'maison', risque: 'ecriture', enCours: 'Je règle le réveil', delai: 45e3, quand: pret3, desc: 'Règle, montre, supprime ou arrête un réveil qui sonne sur l’enceinte de la maison. Pour une alarme sur le téléphone : rappel_creer',
    params: P({ geste: T('ce qu’il faut faire ; vide pour régler un nouveau réveil', { enum: ['regler', 'voir', 'supprimer', 'arreter', 'repeter'] }), heure: T('heure, HH:MM', { maxLength: 5 }), jours: T('jours répétés, en chiffres de 0 (lundi) à 6 (dimanche), par exemple 01234 ; vide pour une seule fois', { maxLength: 7 }), date: T('AAAA-MM-JJ, pour une seule fois', { maxLength: 10 }), radio: T('radio qui réveille ; vide pour une sonnerie', { maxLength: 60 }), no: { type: 'integer', description: 'réservé à Oryn : laisser vide' } }),
    phrases: [[/^(?:(?:mets|programme|regle|cree|ajoute)(?:-moi)? (?:un |une |le |mon )?(?:reveil|alarme)|(?:reveille|reveillez)[- ](?:moi|nous)) (.+)$/, (m, p) => S && !v3() ? null : reveilDe(p(1))],
      [/^(?:arrete|stoppe|stop|coupe|eteins|fais taire)(?:-moi)? (?:le |ce |mon |la |l')?(?:reveil|alarme|sonnerie)$/, () => v3() ? { geste: 'arreter', no: ++numero } : null], [/^(?:stop|je suis (?:reveillee?|leve?e?|debout)|ca va,? je me leve)$/, () => sonne() ? { geste: 'arreter', no: ++numero } : null],
      [/^(?:(?:laisse[- ]moi )?(?:encore )?(?:un peu|quelques minutes|(?:\d+|cinq|neuf|dix) minutes)(?: de plus| encore)?|(?:laisse[- ]moi dormir|repete)(?: le reveil| encore)?.{0,12}|plus tard)$/, () => sonne() ? { geste: 'repeter', no: ++numero } : null],
      [/^(?:quels sont |montre(?:-moi)? |affiche(?:-moi)? |liste )?(?:mes|les) (?:reveils|alarmes)(.*)$/, m => v3() && (!m[1] || BOITE.test(m[1])) ? { geste: 'voir' } : null], [/^(?:supprime|annule|enleve|retire) (?:le |mon )?reveil(?: (?:de |a |d')(.+?))?$/, (m, p) => { if (!v3()) return null; const h = m[1] ? heureDans(ote(p(1), BOITE)) : '', L = S.plus.reveils.liste; return h ? L.some(r => r.heure === h) ? { geste: 'supprimer', heure: h } : null : L.length && !m[1] ? { geste: 'supprimer' } : null; }]],
    apercu: a => a.geste === 'supprimer' ? { titre: 'Supprimer ce réveil ?', oui: 'Supprimer' } : { titre: 'Régler ce réveil sur l’enceinte ?', lignes: [['Heure', a.heure || '?']], oui: 'Régler' },
    async run({ geste = 'regler', heure = '', jours = '', date = '', radio: quelle }) {
      if (age() > 4e3) await lis(); const W = S.plus.reveils, L = W.liste, ligne = r => ({ h: r.heure, t: r.nom, s: (r.jours.length ? dirJ(r.jours) : 'une fois') + (r.actif ? '' : ', coupé') }), vue = { k: 'liste', titre: 'Réveils de l’enceinte', l: L.map(ligne) };
      if (geste === 'voir') return L.length ? { dit: `Vous avez ${L.length} réveil${L.length > 1 ? 's' : ''} sur l’enceinte{M}.`, vue } : { dit: 'Aucun réveil n’est réglé sur l’enceinte{M}.' };
      if (/^(?:arreter|repeter)$/.test(geste)) { if (!W.sonne && !(W.repete && geste === 'arreter')) return { ok: false, dit: 'Aucun réveil ne sonne{M}.' }; await envoie({ reveil_geste: geste }); return { dit: geste === 'arreter' ? 'Le réveil est arrêté{M}.' : 'Je vous laisse neuf minutes de plus{M}.' }; }
      if (geste === 'supprimer') { const l = heure ? L.filter(r => r.heure === heure) : L; if (l.length !== 1) return { ok: false, dit: l.length ? 'Lequel{M} ? Dites-moi son heure.' : 'Je ne trouve pas ce réveil{M}.', vue }; const { prochain, ...r } = l[0]; await envoie({ supprimer_reveil: r.id }); return { dit: `Le réveil de ${dirH(r.heure)} est supprimé{M}.`, defaire: async () => { await envoie({ reveil: r }); } }; }
      if (!/^(?:[01]\d|2[0-3]):[0-5]\d$/.test(heure)) return { ok: false, dit: 'À quelle heure{M} ?' }; const r = quelle && radio(quelle, true); if (quelle && !r) return { ok: false, dit: `Je n’ai pas de radio « ${quelle} »{M}.` };
      const J = [...new Set(jours.replace(/[^0-6]/g, ''))].map(Number).sort(), id = 'w-' + Date.now().toString(36), av = L.at(-1); await envoie({ reveil: { id, nom: 'Réveil', actif: true, heure, jours: J, date: !J.length && /^\d{4}-\d\d-\d\d$/.test(date) ? date : null, son: r ? 'radio:' + r[0] : av?.son.startsWith('son:') ? av.son : 'son:aube', volume: av?.volume ?? 35, montee: av?.montee ?? 60, dire: !!av?.dire, phrase: '', routine: null } });
      const d = date && new Date(date + 'T12:00'), n = new Date(app.maintenant()), quand = J.length ? dirJ(J) + ' ' : d ? d.toDateString() === n.toDateString() ? 'aujourd’hui ' : d.toDateString() === new Date(+n + 864e5).toDateString() ? 'demain ' : `${d.toLocaleDateString('fr-FR', { weekday: 'long', day: 'numeric', month: 'long' })} ` : '';
      return { dit: `L’enceinte vous réveillera ${quand}à ${dirH(heure)}${r ? `, avec ${r[1]}` : ''}{M}.` + simule(), defaire: async () => { await envoie({ supprimer_reveil: id }); } };
    } });

  /* un jeu ou une appli de l'ordinateur. La liste est lue chez lui à chaque demande, et ne sort pas de l'app */
  const ordis = () => (S?.appareils || []).filter(a => a.genre === 'ordi' || a.genre === 'pc' && a.etat?.version >= 2), surPC = x => { const l = vise(x).filter(a => ordis().includes(a)); return l.find(a => a.genre === 'ordi') || l[0]; };
  function jeuDe(n) {
    if (!v3() || !ordis().length) return null; let c = plat(n).replace(CHEVILLES, ' ').replace(/\s+/g, ' ').trim(), m, a = null; const { rx } = lexique();
    if ((m = rx('(?:ferme|fermer|quitte|quitter|arrete|coupe) (?:le |mon |ce )?jeu(?: @)?').exec(c))) { a = m[1] ? surPC(m[1]) : ordis().find(x => x.etat?.jeu) || ordis()[0]; return a ? { appareil: a.id, fermer: true, no: ++numero } : null; }
    if ((m = rx('(?:allume|demarre) @ (?:et|puis) ((?:lance|ouvre|mets|demarre) .+)').exec(c))) { if (!(a = surPC(m[1]))) return null; c = m[2].replace(/ dessus$/, ''); }
    if (!a && (m = rx('(.+?) @').exec(c)) && (a = surPC(m[2]))) c = m[1]; const v = /^(?:re)?(?:lance|demarre|ouvre|mets|execute)(?: moi| nous)? (?:(?:le|la|l) )?(?:(?:jeu|jeux|appli|application|logiciel) )?(.{2,60})$/.exec(c), j = /^(?:(?:je (?:veux|voudrais|vais)|on va|on) )?(?:jouer?|joue) (?:a|au|aux) (.{2,60})$/.exec(c);
    if (a ? !(v || j) : !j || /\b(?:musique|radio|piano|guitare|cartes)\b/.test(j[1])) return null; a = a || ordis().find(x => x.genre === 'ordi') || ordis()[0]; return { appareil: a.id, jeu: (j || v)[1], no: ++numero };
  }
  R.ajoute({ nom: 'maison_jeu', perm: 'maison', risque: 'ecriture', enCours: 'Je regarde sur l’ordinateur', delai: 45e3, quand: pret3, desc: 'Lance un jeu ou une appli installés sur un ordinateur de la maison, ou ferme le jeu en cours', params: P({ appareil: T('identifiant de l’ordinateur, tel que donné par maison_etat', { maxLength: 60 }), jeu: T('nom du jeu ou de l’appli', { maxLength: 60 }), fermer: { type: 'boolean' }, no: { type: 'integer', description: 'réservé à Oryn : laisser vide' } }),
    phrases: [[/^.{5,160}$/, (m, p, n) => jeuDe(n)]], confirme: a => !!a.fermer, apercu(a) { const d = ordis().find(x => x.id === a.appareil) || ordis()[0]; if (!a.fermer) return { titre: `Lancer « ${a.jeu || '?'} » ?`, oui: 'Lancer' }; return d?.etat.jeu ? { titre: `Fermer ${d.etat.jeu} ?`, texte: 'Ce qui n’est pas sauvegardé pourrait être perdu.', oui: 'Fermer' } : `Aucun jeu n’est ouvert{M}.`; },
    async run({ appareil, jeu = '', fermer }) {
      if (age() > 4e3) await lis(); const a = ordis().find(x => x.id === appareil) || ordis()[0]; if (!a) return { ok: false, dit: 'Je ne vois aucun ordinateur capable de cela{M}.' }; C.pose('foyer', a.id); if (fermer) { await envoie({ appareil: a.id, action: 'fermer' }); return { dit: `J’ai demandé au jeu de se fermer{M}.` + simule() }; }
      let L; try { L = await app.maison.jeux(a.id); } catch (e) { throw non(e.detail ? `${cap(le(a))} ne me donne pas sa liste{M} : « ${String(e.detail).slice(0, 200)} »` : `Je n’ai pas pu lire la liste ${de(a)}{M}.`); }
      const n = plat(jeu), M = n.split(' ').filter(w => w.length > 1), exact = choisit(L, jeu, j => [j[1]]), l = exact ? [exact] : L.filter(j => { const w = plat(j[1]).split(' '); return M.length && M.every(x => w.some(y => y === x || x.length > 3 && y.startsWith(x))); });
      if (!l.length) return { ok: false, dit: `Je ne trouve pas « ${jeu} » sur ${le(a)}{M}.`, vue: L.length ? { k: 'liste', titre: 'Jeux et applis', l: L.slice(0, 8).map(j => ({ t: j[1], s: j[2], dis: `lance ${j[1]} sur ${le(a)}` })) } : null };
      if (l.length > 1) return { ok: false, dit: 'Lequel{M} ?', vue: { k: 'liste', titre: 'Plusieurs noms correspondent', l: l.slice(0, 8).map(j => ({ t: j[1], s: j[2], dis: `lance ${j[1]} sur ${le(a)}` })) } };
      const r = await envoie({ appareil: a.id, action: 'lancer', valeur: l[0][0] }); return r?.dit ? { dit: `${r.dit.replace(/\.$/, '')}{M}.` } : { dit: `${l[0][1]} se lance sur ${le(a)}{M}.` + simule() };
    } });

  /* créer et modifier se font à l'écran : l'assistant ouvre le bon formulaire */
  R.ajoute({ nom: 'maison_routine', perm: 'maison', risque: 'lecture', enCours: 'J’ouvre la rubrique Maison', delai: 45e3, quand: pret3, desc: 'Ouvre le formulaire pour créer ou modifier une routine de la maison', params: P({ routine: T('nom de la routine à modifier ; vide pour en créer une', { maxLength: 60 }) }),
    phrases: [[/^(?:cree|ajoute|fais|programme|invente|prepare)(?:-moi)? (?:une )?(?:nouvelle )?routine(?: .{0,60})?$|^nouvelle routine$/, () => ({})], [/^(?:modifie|change|corrige|ouvre|edite|regle)(?:-moi)? (?:la |ma )?routine (?:de |du )?(.{2,50})$/, (m, p) => ({ routine: p(1) })],
      /* en dernier : une question à laquelle l'enceinte doit répondre. Tout ce qui précède a eu sa chance (« qu'est-ce qui joue sur l'enceinte ») */
      [/^.{4,200}$/, (m, p, n, t, b) => { const a = demandeA(dite(n, t, b), true); return a && { versOutil: 'maison_enceinte', entier: true, args: a }; }]],
    async run({ routine: x }) { const s = x && scene(x, true); if (x && !s) return inconnue(x); app.va('maison'); app.maison.ouvre('routine', s ? s.id : ''); return { dit: s ? `Voici la routine « ${s.nom} »{M}.` : 'Choisissez un modèle ou partez de zéro{M}.' }; } });

  R.ajoute({ nom: 'maison_catalogue', perm: 'maison', risque: 'lecture', ia: false, enCours: 'J’ouvre la rubrique Maison', quand: pret4, desc: 'Ouvre tout ce qu’on peut demander à l’enceinte', phrases: [[/^(?:(?:montre|affiche|ouvre|dis)(?:-moi)? )?(?:tout )?(?:ce que|qu'est-ce que|que) (?:je peux|on peut|peut-on|puis-je|sait|peut) .*(?:enceinte|google home|google)\b[^]*$|^(?:ouvre|montre|affiche)(?:-moi)? (?:le catalogue|tout) (?:de|pour) (?:l'enceinte|(?:le |mon )?google home)$/, () => v4() ? {} : null]],
    async run() { app.va('maison'); app.maison.ouvre('enceinte'); return { dit: 'Voici tout ce que vous pouvez lui demander{M}.' }; } });

  K.foyer = {
    /* avant de répondre pour l'enceinte : un état de la maison, s'il manque */
    tient: () => permis() && (!E || age() > 3e5) ? lis().then(() => {}, () => {}) : null,
    /* on parle à l'assistant avant que les noms soient arrivés : « mets FIP » attend un court instant, le reste n'attend jamais */
    attend: q => (vol && !S || catVol && !X) && /\b(?:enceinte|google|annonce\w*|journal|infos|mets|met|mettre|mettez|remets|lanc\w+|pass\w+|balanc\w+|ecout\w+|jou\w+|activ\w+|scene|routine|reveil\w*|voir|regarder|mode)\b/.test(plat(q)) ? Promise.race([Promise.resolve(vol).catch(() => {}).then(() => X ? null : catVol), dort(2500)]) : null,
    /* pour le menu : ce qu'on sait déjà, ou rien. Jamais une lecture juste pour l'affichage */
    resume() { if (!E || age() > 3e5) return ''; if (!E.relie) return 'Pas encore reliée'; if (!E.branche || !E.etat) return 'PC de la maison éteint'; if (!E.etat.maison) return 'Verrouillée'; const J = joue(); return J.length > 1 ? `${J.length} en marche` : J.length ? bref(J[0]) : 'Rien ne joue'; },
  };
};
