/* LES IMAGES : « montre-moi des images de la tour Eiffel », « à quoi ressemble un tatou ? ».
   Deux moitiés qui ne se connaissent que par la vue { k: 'images', titre, l: [{ src, grand, alt, auteur, licence, page, w, h }], source, autres } :
     1. OrynImages(app, K) : l'outil. Il cherche sur Wikimedia Commons (gratuit, sans clé), et dans l'article de Wikipédia quand Commons est débordé ;
     2. OrynGenres.images et OrynGenres.video : ce que la fenêtre montre. Une mosaïque, puis une image en grand, au doigt, à la souris ou au clavier.
   Tout ce qui vient de là-bas (légende, auteur, nom de fichier) est écrit par des inconnus : du texte seulement, jamais du HTML. */
(() => {
  'use strict';
  const COM = 'https://commons.wikimedia.org/w/api.php?', WIK = 'https://fr.wikipedia.org/w/api.php?', CHEZ = /^https:\/\/(?:upload|thumb)\.wikimedia\.org\//;
  /* les seules largeurs que Wikimedia prépare : toute autre est refusée */
  const PAS = [330, 500, 960, 1280, 1920, 3840], ENPX = /\/\d+px-(?=[^/]+$)/;
  /* la vignette juste assez grande pour px points d'écran */
  const vign = (x, px) => { const u = x.src; if (!CHEZ.test(u) || !ENPX.test(u)) return u; let p = PAS.find(n => n >= px * .92) || 3840; if (x.w && p > x.w) p = PAS.filter(n => n <= x.w).pop() || PAS[0]; return u.replace(ENPX, `/${p}px-`); };
  const borne = (v, a, b) => Math.max(a, Math.min(b, v)), dort = ms => new Promise(r => setTimeout(r, ms));

  /* ============================================================ 1. L'OUTIL ============================================================ */
  window.OrynImages = (app, K) => {
    const nz = app.nz, PAGE = 18, DEMANDE = 24, cap = s => s ? s[0].toUpperCase() + s.slice(1) : s, ko = t => { throw Object.assign(Error(t), { dit: t }); };

    /* ---------- ce qu'on lui demande ---------- */
    const IMG = '(?:images?|photos?|photographies?|cliches?|illustrations?)', VOIR = "(?:(?:(?:re)?(?:montre|affiche|cherche|trouve|donne|ouvre|projette|regarde)|fais)(?:-moi|-nous)? )?(?:voir )?", BEAU = '(?:(?:tres |plus )?(?:belles?|beaux|jolis?|jolies?|bonnes?|vraies?|superbes?|magnifiques?|grandes?|nouvelles?) )*';
    const DET = `((?:encore |plus )?(?:d'autres |une autre |des |de |d'|les |quelques |plusieurs |une? |\\d{1,2} )?(?:autres )?)${BEAU}`, PREP = "(de la |de l'|des |du |de |d'|sur (?:la |le |les |l')?|avec (?:une? |des |la |le )?)";
    /* à quelqu'un, ou à soi : ce n'est pas une image publique, et ce mot ne doit pas partir sur Internet */
    const PRIVE = /\b(?:mon|ma|mes|moi|nous|notre(?![- ]dame)|nos|toi|ton|ta|tes|vous|votre|vos|lui|eux|profil|pellicule|phototheque|telephone|iphone|passeport|permis de conduire|carte (?:d'identite|vitale|grise|bancaire|de credit)|piece d'identite|ordonnance|captures? d'ecran)\b/;
    const PERSO = /^(?:(?:la|le|les|l'|cette|ce|cet) ?)?(?:vacances|hier|semaine|week-?end|anniversaire|mariage|soiree|famille|classe|groupe|couverture|jour|matin|soir|notes?|taches?|mails?|agenda|factures?|documents?|coffre)\b(?! (?:de |d'|du |au |a |en ))|^(?:hier|ce|cet|cette|ca|cela|celui|celle|ceux|il|elle|ils|elles)\b/;
    const AILLEURS = / (?:sur|dans|avec|depuis) (?:(?:google|pinterest|instagram|facebook|flickr|safari|brave|chrome|firefox|bing)\b.*|(?:(?:google )?maps|(?:la|une) carte))$/;
    /* « à quoi ressemble ma journée ? », « … le marché de l'emploi ? » : une question, pas une image */
    const IDEE = /^(?:(?:la|le|les|l'|une?|un|des|cette|ce|cet) ?)?(?:journee|semaine|mois|annee|week-?end|matinee|soiree|apres-midi|planning|programme|emploi du temps|agenda|temps|meteo|vie|quotidien|futur|avenir|marche (?:de l'|du |immobilier)|economie|formation|metier|travail|poste|entretien|salaire|budget|app(?:li(?:cation)?)?|oryn|omni|code|fichiers?|commandes?|syntaxe|scripts?|requetes?|fonctions?|boucles?|playbooks?|json|yaml|dockerfile|cv|lettre|contrat|mail|message|phrase|exemple|suite|reste)\b|^(?:demain|aujourd'hui|ce soir|lundi|mardi|mercredi|jeudi|vendredi|samedi|dimanche)\b/;
    const SEXE = /\b(?:porno\w*|sexe|sexuel\w*|erotiques?|hentai|nude|nudes|a poil|seins?|penis|vulve|vagin|fesses?)\b/;
    function sujetDe(s, art = '') {
      s = s.replace(/^[\s"«»]+|[\s"«»]+$/g, '').replace(/,? (?:en (?:hd|4k|haute (?:qualit[ée]|d[ée]finition|r[ée]solution)|grand)|(?:sur|depuis) (?:internet|le web|le net|wikip[ée]dia|wikimedia|commons))$/i, ''); const n = nz(s);
      if (n.length < 2 || s.length > 90 || PRIVE.test(n) || PERSO.test(n) || AILLEURS.test(' ' + n) || K.estNom(n) || K.memoire.contact(s)) return null; return art + s;
    }
    const fin = (t, m, k) => t.slice(t.length - m[k].length), ARTI = { 'de la ': 'la ', "de l'": 'l’', 'des ': 'les ', 'du ': 'le ' };
    const phrases = [
      [new RegExp(`^${VOIR}${DET}${IMG} (?:en (?:hd|4k) )?${PREP}(.+)$`), (m, p, n, t) => { if (/ sur (?:la |ma |l'|mon )?(?:tele|tv|television|ecran)$/.test(n)) return null; const s = sujetDe(fin(t, m, 3), ARTI[m[2]] || ''); return s && !/^(?:la |le |l'|sa |son |ses )/.test(m[1]) ? { sujet: s, ...(/autre|encore|^plus/.test(m[1]) ? { autres: true } : {}) } : null; }],
      [/^(?:(?:montre|dis|fais voir)(?:-moi)? )?(?:a quoi (?:ca |peut bien |peut |peuvent |pouvait )?(?:ressemble(?:nt|r|e?)|ressemblai(?:t|ent))(?: donc)?|ca ressemble a quoi,?|de quoi (?:a|ont|avait|avaient) l'air|quelle tete (?:a|ont|avait|avaient)),? (.+)$/, (m, p, n, t) => { if (IDEE.test(m[1])) return null; const s = sujetDe(fin(t, m, 1)); return s ? { sujet: s } : null; }],
      [/^(.+?),? (?:ca )?ressemble(?:nt)? a quoi$/, (m, p, n, t) => { if (IDEE.test(m[1])) return null; const s = sujetDe(t.slice(0, m[1].length)); return s ? { sujet: s } : null; }],
      /* la suite de la dernière recherche */
      [new RegExp(`^${VOIR}(?:(?:encore |plus )?(?:d'autres|d'|des|de) ?(?:autres )?|encore (?:des |d')|la suite des |plus d')${IMG}$|^(?:montre|donne|affiche)-m'en (?:d'autres|plus|encore)$`), () => { const d = K.contexte.lit('images'); return d ? { sujet: d, autres: true } : { demande: 'Des images de quoi{M} ?', suite: s => { const x = sujetDe(s.replace(/^(?:de la |de l['’]|des |du |de |d['’])/i, '')); return x ? { sujet: x } : null; } }; }],
      [new RegExp(`^(?:montre|affiche|cherche|trouve|donne)(?:-moi)? (?:une|quelques|des) ${BEAU}${IMG}$`), () => ({ demande: 'Des images de quoi{M} ?', suite: s => { const x = sujetDe(s.replace(/^(?:de la |de l['’]|des |du |de |d['’])/i, '')); return x ? { sujet: x } : null; } })],
    ];

    /* ---------- comprendre le sujet : le nom de l'article de Wikipédia donne le mot anglais, dans lequel Commons est rangé ---------- */
    const SANSART = /^(?:la |le |les |une |un |des |l['’])/i, sansArt = s => s.replace(SANSART, '');
    const PRECIS = [[/ (?:de |la |en pleine )?nuit$/, 'at night'], [/ (?:en |l')hiver$/, 'winter'], [/ (?:sous|dans) la neige$| enneigee?s?$/, 'snow'], [/ (?:au |en )printemps$/, 'spring'], [/ (?:en |l')ete$/, 'summer'], [/ (?:en |a l'|l')automne$/, 'autumn'], [/ au coucher (?:du|de) soleil$/, 'sunset'], [/ (?:au lever (?:du|de) soleil|a l'aube)$/, 'sunrise'], [/ (?:vue?s? )?(?:du ciel|d'avion|d'en haut)$| aerienne?s?$/, 'aerial view'], [/ (?:vue?s? de|depuis) l'espace$/, 'from space'], [/ (?:de|a) l'interieur$/, 'interior'], [/ sous la pluie$/, 'rain'], [/ en noir et blanc$/, 'black and white'], [/ (?:de pres|en gros plan)$/, 'close-up'], [/ (?:en|de) ((?:1[5-9]|20)\d\d)$/, '$1'], [/ dans les annees ((?:1[89]|20)\d0)$/, '$1s']];
    function coeur(s) { const n = nz(s).replace(/’/g, '\''); for (const [re, en] of PRECIS) { const m = re.exec(n); if (m && m.index > 1) return { s: s.slice(0, m.index), en: en.replace('$1', m[1] || '') }; } return { s, en: '' }; }
    const PETITS = /^(?:de|du|des|la|le|les|et|en|sur|au|aux|a|d|l)$/, enTitre = s => s.replace(/[\p{L}\d]+/gu, (w, i) => i && PETITS.test(nz(w)) ? w : cap(w)), seul = s => s.replace(/\p{L}{3,}[sx](?!\p{L})/gu, w => w.slice(0, -1));
    const brut = h => { const t = String(h ?? ''); if (!/[<&]/.test(t)) return t.replace(/\s+/g, ' ').trim(); const d = new DOMParser().parseFromString(t, 'text/html'); d.querySelectorAll('style,script,template').forEach(e => e.remove()); return d.body.textContent.replace(/\s+/g, ' ').trim(); };
    const suite = o => new URLSearchParams({ action: 'query', format: 'json', formatversion: 2, origin: '*', maxage: 3600, smaxage: 3600, ...o }).toString(), patient = (p, ms) => { let k; return Promise.race([p, new Promise((_, r) => { k = setTimeout(() => r(Error('délai')), ms); })]).finally(() => clearTimeout(k)); };
    /* « Search is currently too busy » : Commons le dit souvent et cela passe. Un second essai, pas davantage : au-delà, c'est l'article de Wikipédia qui répond */
    async function lit(u, ms = 9e3) { for (let i = 0; ; i++) { const r = await patient(app.json(u), ms); if (!r?.error) return r; if (i || !/busy|ratelimited|maxlag|readonly/.test(r.error.code || '')) throw Error(r.error.code || 'commons'); await dort(700 + Math.random() * 500); } }
    const INFO = { prop: 'imageinfo', iiprop: 'url|size|mime|extmetadata', iiurlwidth: 500, iiextmetadatalanguage: 'fr', iiextmetadatafilter: 'Assessments|Artist|LicenseShortName|ImageDescription|Categories|NonFree' };
    const commons = (q, langue) => lit(COM + suite({ generator: 'search', gsrnamespace: 6, gsrlimit: DEMANDE, gsrsearch: q, uselang: langue, ...INFO })).then(r => (r.query?.pages || []).sort((a, b) => a.index - b.index));
    const article = titre => lit(WIK + suite({ generator: 'images', titles: titre, gimlimit: 50, redirects: 1, ...INFO })).then(r => (r.query?.pages || []).filter(p => p.imagerepository !== 'local')); /* un fichier resté sur Wikipédia n'est souvent pas libre */
    async function connu(sujet, s, c) { /* sans moteur de recherche : l'article qui porte ce nom, ou aucun. « Tour Eiffel » avant « La Tour Eiffel », qui est un tableau ; mais « La Joconde » quand « Joconde » désigne plusieurs choses. Celui qu'on retrouve en anglais d'abord : « Chats » mène à un article sur le mot, « Chat » à l'animal */
      const V = [...new Set([s, c.s, sujet].flatMap(x => { x = x.replace(/’/g, '\''); return [cap(x), enTitre(x), cap(seul(x)), enTitre(seul(x))]; }))], r = await lit(WIK + suite({ titles: V.join('|'), redirects: 1, prop: 'langlinks|pageprops|pageimages', lllang: 'en', lllimit: 50, ppprop: 'disambiguation', piprop: 'name' }), 5e3), q = r.query || {}, vers = (L, x) => (L || []).find(o => o.from === x);
      for (const strict of [1, 0]) for (const v of V) { const a = vers(q.normalized, v)?.to || v, d = vers(q.redirects, a); if (d?.tofragment) continue; const p = (q.pages || []).find(x => x.title === (d?.to || a)); if (p && !p.missing && !p.invalid && (p.langlinks || !strict) && !(p.pageprops && 'disambiguation' in p.pageprops)) return { titre: p.title, en: (p.langlinks?.[0]?.title || '').replace(/ \(.*\)$/, ''), image: p.pageimage || '' }; }
      return null; }

    /* ---------- trier : de belles photos du sujet d'abord ---------- */
    const FIGURE = /\b(?:cartes?|plans?|logos?|drapeaux?|blasons?|schemas?|diagrammes?|graphiques?|organigrammes?|icones?|symboles?|emblemes?|sigles?|panneaux?|partitions?|signatures?|timbres?|billets?|affiches?|couvertures?)\b/, PEINT = /\b(?:dessins?|gravures?|peintures?|tableaux?|illustrations?|estampes?|aquarelles?|croquis|fresques?|oeuvres?|enluminures?)\b/;
    const NOTPHOTO = /\b(?:(?:locator |distribution |range |relief |location |city |road |old |topographic |tourist )?maps?(?: of\b|$)|logos?|icons?|pictograms?|flags? of|coats? of arms|diagrams?|charts?|graphs?|screenshots?|signatures?|sheet music|book covers?|title pages?|texts?|documents)\b/, ART = /\b(?:illustrations?|engravings?|woodcuts?|paintings?|drawings?|lithographs?|sketches|watercolou?rs?|pd-art|in art|prints|caricatures?|miniatures|artworks?)\b/;
    /* rien de choquant pour une demande ordinaire : Commons range tout, y compris le corps médical et la guerre */
    const CRU = /\b(?:nud(?:e|es|ity|ists?|ism)|naked|topless|genitals?|genitalia|penis\w*|vulvas?|vaginas?|scrotum|anus|buttocks|nipples?|sex(?:ual\w*)?|porn\w*|erotic\w*|bdsm|fetish\w*|masturbat\w*|hentai|corpses?|cadavers?|dead (?:bod(?:y|ies)|people|animals|humans)|human remains|roadkill|slaughter\w*|autops\w*|gore|wounds?|injuries|surger\w*|tumou?rs?|gangrene|necrosis|beheadings?|lynchings?|mutilat\w*|torture)\b/;
    const MORT = /\b(?:skelet\w*|squelettes?|skulls?|cranes?|taxiderm\w*|empailles?|fossils?|fossiles?|specimens?|dissect\w*)\b/;
    function trie(lots, { s, art, c }) {
      const dit = nz(s), figure = FIGURE.test(dit), M = new Map(), ECH = w => w.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
      const nom = [c.s, art?.titre.replace(/ \(.*\)$/, ''), art?.en].filter(Boolean).map(x => nz(x).split(/[^a-z0-9]+/).filter(w => w.length > 2 && !PETITS.test(w)).map(w => new RegExp('\\b' + ECH(w.length > 4 ? w.replace(/(?:es|s|x)$/, '') : w) + '(?:s|es|x)?\\b'))).filter(L => L.length);
      /* « Tatou Pizza », « Armadillo Aerospace » : le mot suivi d'un nom propre désigne autre chose que l'animal. Sans effet quand le sujet est lui-même un nom propre */
      const propre = /\p{Lu}[^\s]*$/u.test(c.s), compose = b => nom.some(L => { const m = L[L.length - 1].exec(nz(b)); return !!m && /^ (?:\p{Lu}\p{L}{2,}|\p{Lu}{2,})/u.test(b.slice(m.index + m[0].length)); });
      const an = /\b(1[5-9]\d\d|20\d\d)\b/.exec(dit)?.[1], deTete = f => !!art?.image && art.image.replace(/_/g, ' ') === f.replace(/_/g, ' ') && !/montage|collage/i.test(f), nu = t => t.replace(/^[^:]+:/, '');
      /* l'image de tête de l'article est un tableau : le sujet est une œuvre, et les peintures sont ce qu'on demande */
      const peint = figure || PEINT.test(dit) || lots.flat().some(p => deTete(nu(p.title)) && ART.test(nz(String(p.imageinfo?.[0]?.extmetadata?.Categories?.value || ''))));
      lots.forEach((L, k) => L.forEach((p, i) => { const x = M.get(nu(p.title)); if (x) { x.n += 12 + 10 * (1 - i / DEMANDE); return; }
        const f = p.imageinfo?.[0], m = k => f.extmetadata?.[k]?.value, W = f?.width, H = f?.height; if (!f || !W || !H || !CHEZ.test(f.thumburl || '') || !/^https:\/\//.test(f.descriptionurl || '')) return;
        const fic = nu(p.title), svg = /svg/.test(f.mime); if (!/^image\/(?:jpeg|png|webp)$/.test(f.mime) && !(figure && svg) || /true/i.test(m('NonFree') || '')) return; if (!svg && (Math.max(W, H) < 640 || Math.min(W, H) < 360) || svg && Math.max(W, H) < 200 || W / H > 4 || W / H < .3) return;
        const cats = nz(String(m('Categories') || '')).split('|').filter(x => !/pages with maps|artworks (?:with|without)|files? with|images? with/.test(x)), leg = brut(m('ImageDescription')), base = fic.replace(/\.[a-z]{3,4}$/i, '').replace(/_/g, ' '), tx = nz(base + ' | ' + leg) + ' | ' + cats.join(' | '); if (CRU.test(tx)) return;
        if (!figure && (NOTPHOTO.test(nz(base)) || cats.some(x => NOTPHOTO.test(x)))) return; const e = String(m('Assessments') || ''), dedans = x => nom.some(L => L.every(r => r.test(x))), parle = dedans(tx), tete = deTete(fic);
        const n = 10 * (1 - i / Math.max(DEMANDE, L.length)) + (/featured/.test(e) ? 7 : 0) + (/quality/.test(e) ? 4 : 0) + (/valued/.test(e) ? 2 : 0) + (parle ? dedans(nz(base + ' | ' + leg)) ? 8 : 3 : 0) + (tete ? 12 : 0) - (an && !tx.includes(an) ? 20 : 0) - (!peint && !an && (ART.test(tx) || /(?:^|\D)1[0-8]\d\d(?:\D|$)/.test(base)) ? 12 : 0) - (/png/.test(f.mime) && !figure ? 6 : 0) - (Math.max(W, H) < 1200 ? 5 : 0) - (/\b(?:montages?|collages?)\b/.test(tx) ? 9 : 0) - (!MORT.test(dit) && MORT.test(tx) ? 14 : 0) - (!propre && compose(base) ? 12 : 0);
        const aut = brut(m('Artist')).replace(/^(.{4,}?)\s*\1$/, '$1').slice(0, 80); M.set(fic, { n, parle, cle: nz(aut).slice(0, 20) + '|' + nz(base).replace(/[^a-z]+/g, ' ').trim().split(' ').filter(w => w.length > 1).join(' ').slice(0, 26), x: legende({ base, leg, aut, f, m, W, H }) }); }));
      let R = [...M.values()].sort((a, b) => b.n - a.n); if (R.filter(o => o.parle).length > 7) R = R.filter(o => o.parle); if (R.filter(o => o.n > 4).length > 7) R = R.filter(o => o.n > 0);
      /* dix fois la même vue par le même photographe : une seule d'abord, les autres à la fin */
      const vu = new Set(), un = [], bis = []; for (const o of R) (vu.has(o.cle) ? bis : (vu.add(o.cle), un)).push(o.x); return un.length > 7 ? un : [...un, ...bis];
    }
    function legende({ base, leg, aut, f, m, W, H }) {
      const nomF = base.replace(/\s*[([]?\b\d{5,}\b[)\]]?/g, ' ').replace(/\s+/g, ' ').trim() || base; let t = leg.length > 3 ? leg : nomF; if (t.length > 190) t = (/^.{60,190}?[.!?](?=\s)/.exec(t)?.[0] || t.slice(0, 180).replace(/\s\S*$/, '') + '…'); const src = f.thumburl.split('?')[0], x = { src, alt: cap(t), auteur: aut || 'Auteur non précisé', licence: brut(m('LicenseShortName')).slice(0, 40).replace(/^public domain$/i, 'Domaine public') || 'Licence sur la page', page: f.descriptionurl.replace(/^http:/, 'https:'), w: W, h: H };
      x.grand = vign(x, 1920); return x;
    }

    /* ---------- chercher ---------- */
    const GARDE = new Map(); /* les dernières recherches, le temps de la visite : « d'autres images » ne redemande rien */
    async function cherche(sujet) {
      const s = sansArt(sujet).replace(/’/g, '\''), k = nz(s), g = GARDE.get(k); if (g && Date.now() - g.t < 6e5) return g; const c = coeur(s), art = await connu(sujet, s, c).catch(() => null), en = art?.en || '', Q = [];
      if (c.en) Q.push(commons((en || c.s) + ' ' + c.en, 'en')); else { Q.push(commons(s, 'fr')); if (en && nz(en) !== nz(s)) Q.push(commons(en, 'en')); }
      /* Commons met parfois dix secondes : passé cinq, on continue avec ce qui est arrivé */
      const lots = [], tout = Promise.allSettled(Q.map(p => p.then(L => { lots.push(L); }))); await Promise.race([tout, dort(art ? 5e3 : 1e5)]); let l = trie(lots, { s, art, c }), source = 'Wikimedia Commons', vague = false;
      /* Commons débordé, ou presque rien : les images de l'article */
      if (l.length < 4 && art) { const P = await article(art.titre).catch(() => null); if (P) { const deja = l.length; l = trie([...lots, P], { s, art, c }); lots.push(P); if (!deja && l.length) { source = `l’article « ${art.titre} » de Wikipédia`; vague = !!c.en; } } }
      if (!lots.length) { await tout; l = trie(lots, { s, art, c }); } if (!lots.length) ko('Wikimedia est très sollicité en ce moment{M}. Redemandez-moi ces images dans un instant.');
      const r = { t: Date.now(), l, source, n: 0, vague }; if (l.length) { GARDE.delete(k); GARDE.set(k, r); if (GARDE.size > 6) GARDE.delete(GARDE.keys().next().value); } return r;
    }
    const MUET = /^h(?:abit|eli|erbe|eure|ippo|irond|istoi|iver|omme|onneur|opita|orlog|otel|uitre|umain)/, voici = s => /^(?:la |le |les |une? |l['’])/i.test(s) ? 'Voici ' + s : 'Voici des images ' + (/^[aeiouy]/.test(nz(s)) || MUET.test(nz(s)) ? 'd’' : 'de ') + s;
    K.registre.ajoute({ nom: 'images_montrer', perm: 'web', risque: 'lecture', sort: 1, enCours: 'Je cherche des images', delai: 4e4, desc: 'Montre des photos d’un sujet public (lieu, animal, objet, personne célèbre, œuvre) trouvées sur Wikimedia Commons', quand: () => app.reseau() ? true : 'Sans réseau, je ne peux pas chercher d’images{M}.',
      params: { type: 'object', properties: { sujet: { type: 'string', description: 'le sujet, en quelques mots, avec son article (« la tour Eiffel », « Kyoto la nuit »)', maxLength: 90 }, autres: { type: 'boolean', description: 'vrai pour en montrer d’autres du même sujet' } }, required: ['sujet'] }, phrases,
      devant: ({ sujet, autres }) => autres || SEXE.test(nz(sansArt(sujet))) ? null : { k: 'images', titre: cap(sansArt(sujet)), sujet: nz(sansArt(sujet)), l: [] },
      async run({ sujet, autres }) { const s = sansArt(sujet); if (SEXE.test(nz(s))) return { ok: false, dit: 'Je préfère ne pas chercher ce genre d’images{M}.' }; const r = await cherche(sujet); if (!r.l.length) return { ok: false, dit: `Je n’ai trouvé aucune image de ce sujet{M} : ${s}.` };
        if (autres && r.n * PAGE + PAGE >= r.l.length) return { ok: false, dit: 'Je vous ai montré tout ce que j’ai trouvé{M}.' }; r.n = autres ? r.n + 1 : 0; const l = r.l.slice(r.n * PAGE, r.n * PAGE + PAGE); K.contexte.pose('images', sujet); const large = r.vague ? coeur(sujet).s : sujet; /* l'article ne connaît pas « au coucher du soleil » : on n'annonce que ce qu'on montre */
        return { dit: autres ? 'En voici d’autres{M}.' : voici(large) + '{M}.', vue: { k: 'images', titre: cap(sansArt(large)), sujet: nz(s), source: r.source, autres: r.l.length > (r.n + 1) * PAGE, l }, nonfiable: 1, donnees: { sujet: s, nombre: l.length, legendes: l.slice(0, 6).map(x => x.alt) } }; } });

    /* une vidéo dont la personne a donné l'adresse. L'IA n'a pas cet outil : elle inventerait l'identifiant */
    K.registre.ajoute({ nom: 'video_montrer', perm: 'web', risque: 'lecture', ia: false, desc: 'Montre une vidéo YouTube dont l’adresse est donnée', params: { type: 'object', properties: { adresse: { type: 'string', maxLength: 300 } }, required: ['adresse'] },
      phrases: [[/^(?:(?:ouvre|montre|affiche|lis|joue|lance|mets|regarde|voir)(?:-moi)? )?(?:(?:la |cette |une )?video )?((?:https?:\/\/)?(?:www\.|m\.)?(?:youtube(?:-nocookie)?\.com|youtu\.be)\/\S+)$/, (m, p, n, t) => { const a = fin(t, m, 1); return ident(a) ? { adresse: a } : null; }]],
      run({ adresse }) { const id = ident(adresse); return id ? { dit: 'Voici la vidéo{M}.', vue: { k: 'video', titre: 'Vidéo YouTube', id } } : { ok: false, dit: 'Je ne reconnais pas l’adresse de cette vidéo{M}.' }; } });

    /* « cherche des photos de Kyoto » : les règles des images passent avant la recherche web, qui prend tout. Elles exigent le mot « image » ou « ressemble » : rien d'autre ne leur appartient */
    for (const o of K.registre.tous()) if (!['images_montrer', 'video_montrer'].includes(o.nom)) K.registre.fin(o); for (const o of K.registre.tous()) if (o.nom !== 'fenetre') K.registre.fin(o); /* et avant elles, ce que l'écran donne à comprendre : « des photos » devant la carte de Lyon */
    /* « la tour Eiffel la nuit » : son sujet sans la précision, et ce qui n'est qu'une précision (gestes.js) */
    K.images = { base: s => coeur(sansArt(String(s || ''))).s, precise: n => PRECIS.some(([re]) => re.exec(' ' + n)?.index === 0) };
    return { cherche, ident };
  };
  const ident = u => { const m = /^(?:https?:\/\/)?(?:www\.|m\.)?(?:youtu\.be\/|youtube(?:-nocookie)?\.com\/(?:watch\?(?:[^#]*&)?v=|embed\/|shorts\/|live\/))([\w-]{11})(?![\w-])/i.exec(String(u || '').trim()); return m ? m[1] : null; };

  /* ============================================================ 2. LES GENRES ============================================================ */
  const CSS = `
.imv{position:relative;width:100%;height:100%;min-height:200px;overflow:hidden;color:var(--ink,#f6f6fa);user-select:none;-webkit-user-select:none;-webkit-touch-callout:none}.imv [hidden]{display:none!important}
.im-at{display:grid;grid-template:2fr 1fr 1fr 1fr/1fr 1fr;gap:8px;padding:10px;box-sizing:border-box}.im-at i{border-radius:14px;background:rgba(255,255,255,.07);animation:imat 1.5s ease-in-out infinite alternate}.im-at i:first-of-type{grid-column:1/-1}.im-at i:nth-of-type(2n){animation-delay:.22s}.im-at i:nth-of-type(3n){animation-delay:.4s}@keyframes imat{to{background:rgba(255,255,255,.14)}}@media (prefers-reduced-motion:reduce){.im-at i{animation:none}}
.im-m{position:absolute;inset:0;overflow:hidden auto;overscroll-behavior:contain;scrollbar-width:none;touch-action:pan-y pinch-zoom;outline:0}.im-m::-webkit-scrollbar{display:none}.im-g{position:relative}
.im-t{position:absolute;display:block;padding:0;border:0;border-radius:16px;overflow:hidden;background:linear-gradient(150deg,rgba(255,255,255,.105),rgba(255,255,255,.035));cursor:zoom-in;-webkit-tap-highlight-color:transparent}
.im-t img{position:absolute;left:0;top:-14px;width:100%;height:calc(100% + 28px);object-fit:cover;object-position:50% 24%;opacity:0;transition:opacity .5s}.im-t.la img{opacity:1}
.im-t::after{content:"";position:absolute;inset:0;border-radius:inherit;box-shadow:inset 0 0 0 1px rgba(255,255,255,.13),inset 0 1px 0 rgba(255,255,255,.16);transition:background .2s}.im-t:active::after{background:rgba(255,255,255,.1)}
.imv :is(button,a):focus-visible,.im-s:focus-visible{outline:2px solid #fff;outline-offset:-3px}
@media(hover:hover){.im-t:hover::after{background:rgba(255,255,255,.07)}}
.im-n{display:flex;flex-wrap:wrap;align-items:center;gap:4px 14px;margin:0;padding:10px 16px 14px;font:400 13.5px/1.45 var(--body);color:var(--dim,rgba(240,241,248,.72))}.im-n span{flex:1 1 180px}
.im-n button,.im-o button{min-height:44px;padding:0 18px;border:0;border-radius:22px;background:rgba(255,255,255,.12);color:inherit;color:var(--ink,#f6f6fa);font:500 14.5px var(--body);cursor:pointer}
.im-o{position:absolute;inset:0;display:grid;place-content:center;justify-items:center;gap:14px;padding:20px;text-align:center;font:400 15.5px/1.5 var(--body);color:var(--dim,rgba(240,241,248,.72))}.im-o p{margin:0}
.im-v{position:absolute;inset:0;display:flex;flex-direction:column}.im-fo{position:absolute;inset:0;background:#07080e;overflow:hidden;pointer-events:none}
.im-fo img{position:absolute;left:50%;top:50%;width:64px;height:64px;margin:-32px;object-fit:cover;transform:scale(var(--k,12));filter:blur(6px) saturate(1.4) brightness(.42);opacity:0;transition:opacity .6s}.im-fo img.la{opacity:1}
.im-s{position:relative;flex:1 1 0;min-height:0;touch-action:none;outline:0;cursor:zoom-in}.im-s.zoom{cursor:grab}.im-s.zoom:active{cursor:grabbing}
.im-d{position:absolute;inset:0;display:grid;place-items:center;pointer-events:none}.im-i{position:relative;flex:none}.imv.bouge .im-i{will-change:transform}
.im-i img{position:absolute;inset:0;width:100%;height:100%;border-radius:6px;object-fit:contain}.im-i img+img{opacity:0;transition:opacity .3s}.im-i img+img.la{opacity:1}
.im-l{position:relative;flex:none;display:flex;flex-direction:column;justify-content:flex-end;box-sizing:border-box;height:104px;padding:10px 16px 6px;font:400 15px/1.4 var(--body);transition:opacity .2s}.im-l::before{content:"";position:absolute;inset:0;z-index:-1;background:rgba(9,10,16,.88);opacity:0;transition:opacity .2s}.im-s.zoom~.im-l{z-index:1}.im-s.zoom~.im-l::before{opacity:1}.im-l p{margin:0;overflow:hidden;display:-webkit-box;-webkit-box-orient:vertical;-webkit-line-clamp:2;overflow-wrap:anywhere}
.im-l div{display:flex;align-items:center;gap:12px;min-height:44px;font-size:13.5px;color:var(--dim,rgba(240,241,248,.72))}.im-l span{flex:1;min-width:0;display:-webkit-box;-webkit-box-orient:vertical;-webkit-line-clamp:2;overflow:hidden;line-height:1.35;overflow-wrap:anywhere}.im-l a{flex:none;display:grid;place-items:center;min-height:44px;padding:0 4px;color:var(--ink,#f6f6fa);font:600 14px var(--body);text-decoration:none}
.im-b{position:absolute;z-index:2;top:10px;display:grid;place-items:center;width:44px;height:44px;padding:0;border:0;border-radius:50%;background:rgba(14,15,24,.62);box-shadow:inset 0 0 0 1px rgba(255,255,255,.16);color:#fff;cursor:pointer;transition:opacity .2s}.im-b svg{width:20px;height:20px}.im-b.r{left:18px}.im-b.g,.im-b.d{display:none;top:calc(50% - 68px)}.im-b.g{left:26px}.im-b.d{right:26px}.im-b:disabled{opacity:.25;cursor:default}
.im-c{position:absolute;z-index:2;top:16px;right:18px;padding:0 12px;border-radius:16px;background:rgba(14,15,24,.62);font:500 13.5px/32px var(--body);font-variant-numeric:tabular-nums;pointer-events:none;transition:opacity .2s}
@media(hover:hover) and (pointer:fine){.im-b.g,.im-b.d{display:grid}}
.imv.tait :is(.im-l,.im-b,.im-c){opacity:0;pointer-events:none}
.imy{position:relative;display:flex;flex-direction:column;width:100%;height:100%;min-height:200px;background:#000}.imy iframe{flex:1 1 0;width:100%;min-height:0;border:0}.imy a{flex:none;display:grid;place-items:center;min-height:48px;color:#fff;font:500 14.5px var(--body);text-decoration:none}.imy p{margin:auto;padding:20px;color:#fff;font:400 15.5px/1.5 var(--body);text-align:center}
@media(prefers-reduced-motion:reduce){.im-t img,.im-i img+img,.im-fo img{transition:none}}`;
  const style = () => { if (document.getElementById('imCss')) return; const s = document.createElement('style'); s.id = 'imCss'; s.textContent = CSS; document.head.append(s); };
  const TOUTES = '<svg class="i" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linejoin="round" aria-hidden="true"><path d="M5 5h5.500v5.500H5zM13.500 5H19v5.500h-5.500zM5 13.500h5.500V19H5zM13.500 13.500H19V19h-5.500z"/></svg>';
  const DOUX = 'cubic-bezier(.2,.85,.25,1)', E = 8; /* l'écart entre deux images de la mosaïque */

  /* La mosaïque : une grande image d'abord, puis des rangs de même largeur. Les proportions sont connues d'avance : rien ne bouge quand les images arrivent */
  function range(L, W) {
    const petit = W < 640, M = petit ? 10 : 14, w = W - 2 * M, vrai = L.map(x => (x.w || 4) / (x.h || 3)), r = vrai.map(x => borne(x, .7, 2)), C = [], but = petit ? borne(w * .4, 118, 190) : borne(w * .2, 150, 250), N = L.length; let y = M, i = 0;
    /* un rang : autant d'images qu'il en faut pour la largeur, à la même hauteur (ou à la hauteur dite) */
    const somme = (i, n) => { let s = 0; for (let k = 0; k < n; k++) s += r[i + k]; return s; }, haut = (i, n, l) => (l - E * (n - 1)) / somme(i, n);
    const combien = (i, l, but, max) => { let n = 1; while (i + n < N && n < max && haut(i, n, l) > but && Math.abs(haut(i, n + 1, l) - but) < Math.abs(haut(i, n, l) - but)) n++; return Math.min(n, N - i); };
    const rang = (x, y, l, n, h) => { const s = somme(i, n); for (let k = 0; k < n; k++, i++) { const a = r[i] / s * (l - E * (n - 1)); C.push([x, y, a, h]); x += a + E; } };
    if (N > 2 && vrai[0] < .95) { /* une photo en hauteur se voit entière : deux colonnes, deux rangs à côté d'elle */
      const a = borne(vrai[0], .58, .95), h = petit ? Math.min(w * .57 / a, W * .98) : borne(w * .46, 280, 520), l = Math.min(h * a, w * .6), x = M + l + E, d = w - l - E, b = (h - E) / 2; C.push([M, y, l, h]); i = 1; rang(x, y, d, petit ? 1 : combien(i, d, b, Math.max(1, Math.min(4, N - 2))), b); rang(x, y + b + E, d, petit ? 1 : combien(i, d, b, 4), b); y += h + E; }
    else if (!petit && N > 4) { const h = borne(w * .36, 260, 460), l = borne(h * r[0], w * .34, w * .58), x = M + l + E, d = w - l - E, b = (h - E) / 2; C.push([M, y, l, h]); i = 1; rang(x, y, d, combien(i, d, b, Math.min(4, N - 2)), b); rang(x, y + b + E, d, combien(i, d, b, 4), b); y += h + E; }
    else if (N > 2) { const h = Math.min(w / borne(r[0], 1.05, 1.9), W * .92); C.push([M, y, w, h]); y += h + E; i = 1; }
    const R = []; for (let k = i; k < N;) { const n = combien(k, w, but, 6); R.push([k, n]); k += n; }
    /* le dernier rang, s'il est trop court, rejoint celui d'avant : une image seule serait étirée sur toute la largeur */
    if (R.length > 1) { const [k, n] = R.at(-1), [a, m] = R.at(-2); if (haut(k, n, w) > but * 1.4 && haut(a, m + n, w) > but * .55) R.splice(-2, 2, [a, m + n]); }
    for (const [k, n] of R) { const h = Math.min(haut(k, n, w), but * 1.7); rang(M, y, w, n, h); y += h + E; }
    return { C, h: y - E + 2 };
  }

  function monte(el, v, ctx) {
    if (v.attend) { style(); el.innerHTML = `<div class="imv im-at" role="status"><p class="sr-only">Je cherche des images.</p>${'<i></i>'.repeat(7)}</div>`; return {}; }
    style(); const { esc, ic, app } = ctx, calme = () => app.ui.calme(), stop = new AbortController(), sur = (e, k, f, o) => e.addEventListener(k, f, { signal: stop.signal, ...o });
    const NEUF = () => (Array.isArray(v.l) ? v.l : []).filter(x => x && /^(?:https:\/\/|data:image\/|blob:)/.test(x.src || '')).map(x => ({ ...x, alt: String(x.alt || ''), page: /^https:\/\//.test(x.page || '') ? x.page : '' }));
    let L = NEUF(), W = 0, H = 0, C = [], cur = -1, vivant = true, vu = true, entree = false;
    const R = document.createElement('div'); R.className = 'imv';
    R.innerHTML = `<div class="im-m" role="group" aria-label="${esc('Images : ' + (v.titre || ''))}"><div class="im-g"></div><div class="im-n"><span>${esc(v.source ? `Images : ${v.source}. Auteur et licence sous chacune.` : 'Auteur et licence sous chaque image.')}</span>${v.autres ? '<button type="button">D’autres images</button>' : ''}</div></div><div class="im-o" hidden><p></p><button type="button">Réessayer</button></div>
     <div class="im-v" hidden><div class="im-fo" aria-hidden="true"><img alt=""><img alt=""></div><div class="im-s" tabindex="0" role="group" data-fn-non>${'<div class="im-d"><div class="im-i"><img alt="" draggable="false" referrerpolicy="no-referrer"><img alt="" draggable="false" decoding="async" referrerpolicy="no-referrer"></div></div>'.repeat(3)}</div>
      <button type="button" class="im-b r" aria-label="Revenir à toutes les images">${TOUTES}</button><button type="button" class="im-b g" aria-label="Image précédente">${ic('left')}</button><button type="button" class="im-b d" aria-label="Image suivante">${ic('right')}</button><b class="im-c" aria-hidden="true"></b>
      <div class="im-l"><p></p><div><span></span><a target="_blank" rel="noopener noreferrer">Voir la page</a></div></div><p class="sr-only" aria-live="polite"></p></div>`;
    el.append(R); const q = s => R.querySelector(s), m = q('.im-m'), g = q('.im-g'), O = q('.im-o'), V = q('.im-v'), S = q('.im-s'), fo = q('.im-fo'), FO = [...fo.children], leg = q('.im-l'), oral = V.lastElementChild;

    /* ================= LA MOSAÏQUE ================= */
    function tuile(x, i) { const b = x.b = document.createElement('button'), im = x.im = document.createElement('img'); b.type = 'button'; b.className = 'im-t'; b.setAttribute('aria-label', x.alt || 'Image ' + (i + 1)); im.alt = ''; im.draggable = false; im.referrerPolicy = 'no-referrer'; im.decoding = 'async';
      im.onload = () => { x.la = true; if (!x.w) { x.w = im.naturalWidth; x.h = im.naturalHeight; } b.classList.add('la'); }; im.onerror = () => perdue(x); b.append(im); return b; }
    function remplit() { g.replaceChildren(...L.map(tuile)); vide(); }
    /* une image qui manque s'en va, et les autres reprennent sa place ; plus aucune : on le dit */
    function perdue(x) { if (!vivant) return; const c = L[cur]; x.im.onload = x.im.onerror = null; x.b.remove(); L = L.filter(y => y !== x); if (!L.length) { if (cur >= 0) sort(true); return vide(); } dispose(); if (c === x) { cur = Math.min(cur, L.length - 1); montreIci(); } else if (c) { cur = L.indexOf(c); garnit(); } }
    function vide() { const n = !L.length; O.hidden = !n; m.hidden = n; if (n) O.firstElementChild.textContent = app.reseau?.() === false ? 'Sans réseau, les images ne peuvent pas s’afficher.' : 'Les images n’ont pas pu être chargées.'; }
    function dispose() { if (!W || !L.length) return; const r = range(L, W); C = r.C; g.style.height = r.h + 'px'; L.forEach((x, i) => { const [a, b, c, d] = C[i]; x.b.style.cssText = `left:${a.toFixed(1)}px;top:${b.toFixed(1)}px;width:${c.toFixed(1)}px;height:${d.toFixed(1)}px`; x.k = -1; }); defile();
      if (!entree) { entree = true; if (!calme()) L.forEach((x, i) => C[i][1] < H && x.b.animate([{ opacity: 0, transform: 'translateY(30px) scale(.9)' }, { opacity: 1, transform: 'none' }], { duration: 560, delay: i * 42, easing: DOUX, fill: 'backwards' })); } }
    /* pendant qu'on fait défiler : les photos glissent un peu dans leur cadre, et celles du bas se lèvent en arrivant. Seules celles qu'on va voir sont chargées */
    let fD = 0; const defile = () => { fD = fD || requestAnimationFrame(() => { fD = 0; if (!vivant || cur >= 0 && !V.hidden && !tenu) return; const y = m.scrollTop, plat = calme(), px = Math.min(2, devicePixelRatio || 1);
      L.forEach((x, i) => { const [, t, w, h] = C[i] || [0, 0, 0, 0]; if (t > y + H * 1.9) return; if (!x.im.src) x.im.src = vign(x, Math.max(w, (h + 28) * (x.w || 4) / (x.h || 3)) * px); if (plat || t > y + H || t + h < y) return;
        x.im.style.transform = `translate3d(0,${(borne((t + h / 2 - y) / H - .5, -.7, .7) * -20).toFixed(1)}px,0)`; const k = borne((y + H - t) / Math.min(h, 150), 0, 1); if (k !== x.k) { x.k = k; x.b.style.transform = k < 1 ? `translateY(${((1 - k) * 22).toFixed(1)}px) scale(${(.93 + .07 * k).toFixed(3)})` : ''; x.b.style.opacity = k < 1 ? (.45 + .55 * k).toFixed(2) : ''; } }); }); };
    sur(m, 'scroll', defile, { passive: true }); sur(g, 'click', e => { const b = e.target.closest('.im-t'), i = L.findIndex(x => x.b === b); if (i >= 0) ouvre(i); });
    q('.im-n button')?.addEventListener('click', () => ctx.dit('montre-moi d’autres images de ' + (v.titre || '')), { signal: stop.signal }); sur(O.lastElementChild, 'click', () => { L = NEUF(); entree = false; remplit(); dispose(); });
    /* aux flèches, dans l'ordre où l'œil les voit */
    function clavierM(e) { const i = L.findIndex(x => x.b === document.activeElement), k = { ArrowRight: 1, ArrowLeft: -1, ArrowDown: 2, ArrowUp: -2, Home: 3, End: 4 }[e.key]; if (!k) return; if (i < 0) return; let j = i; if (k === 3) j = 0; else if (k === 4) j = L.length - 1; else if (Math.abs(k) === 1) j = i + k; else { const s = Math.sign(k), [a, b, c, d] = C[i], P = C.map((o, n) => ({ n, dy: (o[1] + o[3] / 2 - b - d / 2) * s, dx: Math.abs(o[0] + o[2] / 2 - a - c / 2) })).filter(o => s > 0 ? C[o.n][1] >= b + d : C[o.n][1] + C[o.n][3] <= b); P.sort((x, y) => x.dy + x.dx * .6 - y.dy - y.dx * .6); j = P.length ? P[0].n : i; }
      e.preventDefault(); j = borne(j, 0, L.length - 1); L[j].b.focus({ preventScroll: true }); m.scrollTo({ top: C[j][1] + C[j][3] / 2 - H / 2, behavior: calme() ? 'auto' : 'smooth' }); }

    /* ================= UNE IMAGE EN GRAND =================
       Trois places tournantes : la précédente, celle-ci, la suivante. Un seul état, poussé par le doigt ou par des ressorts :
       x : la bande ; s, tx, ty : l'agrandissement et le déplacement ; d : l'image qu'on tire vers le bas pour revenir */
    const D = [...S.querySelectorAll('.im-d')].map(e => ({ e, i: e.firstElementChild, p: e.querySelector('img'), g: e.querySelector('img+img'), x: null, w: 0, h: 0 })), Z = { x: 0, s: 1, tx: 0, ty: 0, d: 0 }, B = { ...Z }, VI = { x: 0, s: 0, tx: 0, ty: 0, d: 0 }, ECART = 18, MAXI = 5;
    let hS = 0, raf = 0, der = 0, tenu = false, vol = false, no = 0; const P = new Map(); let G = null, tap = null, roue = 0, rT = 0;
    const ici = () => D.find(d => d.x && d.x === L[cur]), bornes = (d, s) => [Math.max(0, (d.w * s - W) / 2), Math.max(0, (d.h * s - hS) / 2)];
    const cadre = d => { const r = (d.x.w || 4) / (d.x.h || 3), k = Math.min(W, hS * r); d.w = k; d.h = k / r; d.i.style.width = d.w.toFixed(1) + 'px'; d.i.style.height = d.h.toFixed(1) + 'px'; };
    function pose(d, x) { d.g.onload = d.g.onerror = null; d.x = x; for (const im of [d.p, d.g]) { im.removeAttribute('src'); im.classList.remove('la'); } d.i.querySelector('.im-z')?.remove(); d.e.hidden = !x; if (!x) return; cadre(d); d.p.src = x.im?.currentSrc || x.im?.src || vign(x, 500); }
    /* la petite est déjà là ; la grande se pose dessus une fois prête, exactement au même endroit */
    const prete = im => new Promise(ok => { im.onload = () => { im.classList.add('la'); ok(); }; im.onerror = () => ok(); }); /* pas decode() : coupé en route, il garde toute la fenêtre en mémoire (Chrome) */
    async function grande(d) { const x = d.x; if (!x || d.g.src) return; const u = CHEZ.test(x.src) && ENPX.test(x.src) ? vign(x, d.w * Math.min(3, devicePixelRatio || 1)) : /^(?:https:\/\/|data:image\/|blob:)/.test(x.grand || '') ? x.grand : x.src; if (u === d.p.src) return; const p = prete(d.g); d.g.src = u; return p; }
    /* on regarde un détail : la plus grande version, le temps de le regarder */
    function detail(d) { const x = d.x, u = vign(x, 3840); if (d.i.querySelector('.im-z') || !CHEZ.test(u) || u === d.g.src || u === d.p.src) return; const im = new Image(); im.className = 'im-z'; im.alt = ''; im.draggable = false; im.decoding = 'async'; im.referrerPolicy = 'no-referrer'; prete(im); im.src = u; d.i.append(im); }
    function garnit() { const veut = [L[cur], L[cur - 1], L[cur + 1]], libre = D.filter(d => !d.x || !veut.includes(d.x)); for (const x of veut) if (x && !D.some(d => d.x === x)) pose(libre.shift(), x); for (const d of libre) if (d.x) pose(d, null); }
    function montreIci(anime) { garnit(); const x = L[cur], my = ++no; for (const o of L) o.b.style.visibility = o === x ? 'hidden' : ''; /* l'image est sortie de la mosaïque : sa place y reste vide */ q('.im-b.g').disabled = !cur; q('.im-b.d').disabled = cur === L.length - 1; q('.im-c').textContent = `${cur + 1} / ${L.length}`; const [p, l] = leg.children; p.textContent = x.alt; p.title = x.alt; l.firstElementChild.textContent = [x.auteur, x.licence].filter(Boolean).join(' · '); l.lastElementChild.hidden = !x.page; if (x.page) l.lastElementChild.href = x.page; else l.lastElementChild.removeAttribute('href');
      S.setAttribute('aria-label', x.alt || 'Image'); oral.textContent = `Image ${cur + 1} sur ${L.length}. ${x.alt}${x.auteur ? '. ' + x.auteur : ''}`; if (anime && !calme()) leg.animate([{ opacity: .2 }, { opacity: 1 }], 260);
      const [a, b] = FO[0].classList.contains('la') ? [FO[1], FO[0]] : FO, u = x.im?.src || x.src; if (b.dataset.u !== u) { a.dataset.u = u; a.referrerPolicy = 'no-referrer'; a.src = u; a.classList.add('la'); b.classList.remove('la'); }
      const d = ici(); (async () => { await grande(d); if (my !== no || !vivant || V.hidden) return; for (const o of D) if (o !== d) grande(o); })(); rend(); }
    function rend() { const bande = W + ECART, bas = borne(Math.abs(Z.d) / Math.max(1, hS), 0, 1); for (const d of D) { if (!d.x) continue; const j = L.indexOf(d.x) - cur, x = j * bande + Z.x, c = !j; d.e.style.visibility = Math.abs(x) < bande ? '' : 'hidden'; d.e.style.transform = x ? `translate3d(${x.toFixed(1)}px,0,0)` : ''; d.i.style.transform = c && (Z.s !== 1 || Z.tx || Z.ty || Z.d) ? `translate3d(${Z.tx.toFixed(1)}px,${(Z.ty + Z.d).toFixed(1)}px,0) scale(${(Z.s * (1 - .4 * bas)).toFixed(4)})` : ''; }
      fo.style.opacity = bas || Z.s < 1 ? borne(1 - bas * 1.5 - Math.max(0, 1 - Z.s) * 1.2, 0, 1).toFixed(3) : ''; R.classList.toggle('tait', bas > .04 || Z.s < .97); m.style.visibility = bas || Z.s < 1 ? '' : 'hidden'; S.classList.toggle('zoom', Z.s > 1.02); }
    function lance() { if (raf || !vivant) return; der = 0; R.classList.add('bouge'); raf = requestAnimationFrame(image); }
    function image(t) { raf = 0; if (V.hidden) return R.classList.remove('bouge'); let dt = der ? Math.min(.05, (t - der) / 1e3) : 1 / 60, vit = false; der = t;
      if (!tenu) { if (calme()) for (const k in Z) { Z[k] = B[k]; VI[k] = 0; } while (dt > 0) { const h = Math.min(dt, 1 / 120); for (const k in Z) { VI[k] += ((B[k] - Z[k]) * 260 - VI[k] * 31) * h; Z[k] += VI[k] * h; } dt -= h; } for (const k in Z) { const e = k === 's' ? .002 : .3; if (Math.abs(B[k] - Z[k]) > e || Math.abs(VI[k]) > e * 12) vit = true; } if (!vit) for (const k in Z) { Z[k] = B[k]; VI[k] = 0; } }
      rend(); if (vit) raf = requestAnimationFrame(image); else if (!tenu) { R.classList.remove('bouge'); if (Z.s > 1.6) detail(ici()); } }
    /* de l'une à l'autre : la bande change de repère, et finit sa course là où le doigt l'a laissée */
    function va(n, v = 0) { const j = cur + n; if (!L[j]) { VI.x = -n * 900; B.x = 0; return lance(); } cur = j; Z.x += n * (W + ECART); VI.x = v; Z.s = B.s = 1; Z.tx = Z.ty = B.tx = B.ty = Z.d = B.d = B.x = 0; VI.s = VI.tx = VI.ty = VI.d = 0; if (Math.abs(Z.x) > W * 1.3) Z.x = Math.sign(Z.x) * (W + ECART); montreIci(true); lance(); }
    /* agrandir autour d'un point : ce qui est sous le doigt y reste */
    const autour = (o, s, x, y) => { const k = s / Z.s; o.tx = x - (x - Z.tx) * k; o.ty = y - (y - Z.ty) * k; o.s = s; };
    const cale = () => { const d = ici(); if (!d) return; B.s = borne(B.s, 1, MAXI); const [a, b] = bornes(d, B.s); B.tx = borne(B.tx, -a, a); B.ty = borne(B.ty, -b, b); };
    function zoome(s, x = 0, y = 0) { autour(B, borne(s, 1, MAXI), x, y); cale(); B.x = B.d = 0; lance(); }
    /* un peu plus que « remplir la fenêtre », pour que le double toucher serve toujours à quelque chose */
    const bascule = (x, y) => { const d = ici(); if (Math.max(B.s, Z.s) > 1.05) { B.s = 1; B.tx = B.ty = 0; lance(); } else zoome(borne(Math.max(2.3, W / d.w, hS / d.h), 2.3, 4), x, y); };

    /* ---------- au doigt ---------- */
    let boite = null; const pt = e => [e.clientX - boite.left - W / 2, e.clientY - boite.top - hS / 2], deux = () => { const [a, b] = [...P.values()]; return { x: (a[0] + b[0]) / 2, y: (a[1] + b[1]) / 2, d: Math.max(20, Math.hypot(a[0] - b[0], a[1] - b[1])) }; }, mou = (v, m) => Math.abs(v) <= m ? v : Math.sign(v) * (m + (Math.abs(v) - m) * .35);
    sur(S, 'pointerdown', e => { if (e.button || vol || P.size > 1) return; if (!P.size) boite = S.getBoundingClientRect(); P.set(e.pointerId, pt(e)); try { S.setPointerCapture(e.pointerId); } catch (x) {} tenu = true; for (const k in Z) { VI[k] = 0; B[k] = Z[k]; } S.focus({ preventScroll: true });
      if (P.size === 2) { const c = deux(); G = { q: 'pince', s: Z.s, d: c.d, x: c.x, y: c.y, tx: Z.tx, ty: Z.ty }; tap = null; } else { const [x, y] = pt(e); G = { q: '', x0: x, y0: y, z: { ...Z }, T: [[e.timeStamp, x, y]], type: e.pointerType }; } });
    sur(S, 'pointermove', e => { if (!P.has(e.pointerId) || !G) return; P.set(e.pointerId, pt(e)); const [x, y] = pt(e);
      if (G.q === 'pince') { if (P.size < 2) return; const c = deux(), n = G.s * c.d / G.d, s = n < 1 ? 1 - (1 - n) * .7 : n > MAXI ? MAXI + (n - MAXI) * .25 : n, k = s / G.s; Z.s = s; Z.tx = c.x - (G.x - G.tx) * k; Z.ty = c.y - (G.y - G.ty) * k; Z.x = Z.d = 0; return lance(); }
      G.T.push([e.timeStamp, x, y]); if (G.T.length > 8) G.T.shift(); let dx = x - G.x0, dy = y - G.y0;
      if (!G.q) { const l = Math.hypot(dx, dy); if (l < 7) return; G.q = Z.s > 1.02 ? 'deplace' : Math.abs(dx) > Math.abs(dy) ? 'bande' : 'tire'; G.x0 += dx * 7 / l; G.y0 += dy * 7 / l; dx = x - G.x0; dy = y - G.y0; } /* les 7 pixels du seuil, pas plus : sur un téléphone chargé, tout le geste peut arriver d'un coup */
      if (G.q === 'deplace') { const [a, b] = bornes(ici(), Z.s); Z.tx = mou(G.z.tx + dx, a); Z.ty = mou(G.z.ty + dy, b); } else if (G.q === 'bande') Z.x = G.z.x + (L[cur + (dx + G.z.x < 0 ? 1 : -1)] ? dx : dx * .32); else { Z.d = dy > 0 ? dy : dy * .2; Z.tx = dy > 0 ? dx : 0; } lance(); });
    const lache = e => { if (!P.has(e.pointerId)) return; const [x, y] = pt(e); P.delete(e.pointerId); const a = G, nul = e.type === 'pointercancel';
      if (a?.q === 'pince') { if (P.size) { const [k] = P.keys(), [X, Y] = P.get(k); G = { q: 'reste', x0: X, y0: Y, z: { ...Z }, T: [] }; if (Z.s > 1.02) G.q = 'deplace'; return; } }
      if (P.size) return; tenu = false; G = null; if (!a) return; const T = a.T || [], t0 = T.find(o => e.timeStamp - o[0] < 90), dt = t0 ? Math.max(8, e.timeStamp - t0[0]) : 1, vx = t0 && !nul ? (x - t0[1]) / dt * 1e3 : 0, vy = t0 && !nul ? (y - t0[2]) / dt * 1e3 : 0; Object.assign(B, { x: 0, d: 0, s: Z.s, tx: Z.tx, ty: Z.ty });
      if (Z.s < .74 && !nul) return sort(); if (Z.s <= 1.02) { B.s = 1; B.tx = B.ty = 0; }
      if (!a.q && !nul) return touche(e, x, y, a.type); if (a.q === 'bande' && !nul) { const n = Z.x + vx * .16 < -W * .3 || vx < -420 && Z.x < 0 ? 1 : Z.x + vx * .16 > W * .3 || vx > 420 && Z.x > 0 ? -1 : 0; if (n) return va(n, vx); VI.x = vx; } if (a.q === 'tire' && !nul && (Z.d > borne(hS * .22, 60, 110) || Z.d > 16 && vy > 520)) return sort();
      if (a.q === 'deplace') { B.tx += vx * .16; B.ty += vy * .16; VI.tx = vx; VI.ty = vy; cale(); } else cale(); lance(); };
    sur(S, 'pointerup', lache); sur(S, 'pointercancel', lache);
    /* deux touchers : agrandir, ou revenir. À la souris, un clic à côté de l'image ramène à la mosaïque */
    function touche(e, x, y, type) { const d = ici(); if (tap && e.timeStamp - tap.t < 320 && Math.hypot(x - tap.x, y - tap.y) < 34) { tap = null; return bascule(x, y); } tap = { t: e.timeStamp, x, y }; cale(); lance(); if (type === 'mouse' && Z.s <= 1.02 && d && (Math.abs(x) > d.w / 2 + 12 || Math.abs(y) > d.h / 2 + 12)) sort(); }
    /* molette : agrandir ; pavé tactile : glisser de côté pour passer à la suivante. L'élan du pavé n'en fait pas passer deux */
    sur(S, 'wheel', e => { e.preventDefault(); e.stopPropagation(); if (vol) return; const b = S.getBoundingClientRect(), k = e.deltaMode ? 30 : 1, x = e.clientX - b.left - W / 2, y = e.clientY - b.top - hS / 2; if (!e.ctrlKey && Math.abs(e.deltaX) > Math.abs(e.deltaY)) { if (Z.s > 1.02) { B.tx -= e.deltaX * k; cale(); return lance(); } if (e.timeStamp - rT > 160) roue = 0; rT = e.timeStamp; if (roue === null) return; roue += e.deltaX * k; if (Math.abs(roue) > 50) { const n = Math.sign(roue); roue = null; va(n); } return; } const s = borne(B.s * Math.exp(-e.deltaY * k * (e.ctrlKey ? .011 : .0016)), 1, MAXI); autour(B, s, x, y); cale(); lance(); }, { passive: false });
    /* une image est en grand : les flèches et Échap sont pour elle, même si l'on vient de toucher un bouton de la fenêtre. Écoutées avant le système de fenêtres */
    sur(R, 'keydown', e => { if (V.hidden && !e.altKey && !e.ctrlKey && !e.metaKey) clavierM(e); });
    sur(window, 'keydown', e => { if (V.hidden || !vu || e.altKey || e.ctrlKey || e.metaKey || e.target.closest?.('input,textarea,select,[contenteditable]') || app.ui.feuille?.() || !R.getClientRects().length || R.closest('[inert]')) return; const k = e.key, f = { ArrowRight: () => Z.s > 1.02 ? (B.tx -= 90, cale(), lance()) : va(1), ArrowLeft: () => Z.s > 1.02 ? (B.tx += 90, cale(), lance()) : va(-1), ArrowDown: () => { if (Z.s > 1.02) { B.ty -= 90; cale(); lance(); } }, ArrowUp: () => { if (Z.s > 1.02) { B.ty += 90; cale(); lance(); } }, Home: () => cur && va(-cur), End: () => cur < L.length - 1 && va(L.length - 1 - cur), '+': () => zoome(B.s * 1.5), '=': () => zoome(B.s * 1.5), '-': () => zoome(B.s / 1.5), 0: () => zoome(1), Escape: () => B.s > 1.02 ? zoome(1) : sort() }[k]; if (!f) return; e.preventDefault(); e.stopPropagation(); if (!vol) f(); }, { capture: true });
    sur(q('.im-b.r'), 'click', () => sort()); sur(q('.im-b.g'), 'click', () => va(-1)); sur(q('.im-b.d'), 'click', () => va(1));

    /* ---------- de la mosaïque à l'image, et retour : la photo elle-même fait le voyage ---------- */
    /* la fin d'un voyage se compte à l'horloge : la promesse d'une animation coupée en route garderait la fenêtre en mémoire */
    let fT = 0; const apres = (ms, f) => { clearTimeout(fT); fT = setTimeout(f, ms); };
    const depuis = (d, i) => { const [a, b, w, h] = C[i], y = b - m.scrollTop, s = Math.max(w / d.w, h / d.h); return `translate3d(${(a + w / 2 - W / 2).toFixed(1)}px,${(y + h / 2 - hS / 2).toFixed(1)}px,0) scale(${s.toFixed(4)})`; };
    function ouvre(i) { if (vol || !L[i]) return; cur = i; for (const k in Z) { Z[k] = B[k] = k === 's' ? 1 : 0; VI[k] = 0; } V.hidden = false; mesure(); montreIci(); S.focus({ preventScroll: true }); const d = ici(); if (calme() || !d) return; vol = true; m.style.visibility = '';
      fo.animate([{ opacity: 0 }, { opacity: 1 }], { duration: 300, easing: 'ease-out' }); for (const e of [leg, ...V.querySelectorAll('.im-b,.im-c')]) e.animate([{ opacity: 0 }, { opacity: 0, offset: .4 }, {}], 420); d.i.animate([{ transform: depuis(d, i) }, { transform: 'none' }], { duration: 380, easing: DOUX }); apres(380, () => { vol = false; if (cur >= 0) rend(); }); }
    function sort(net) { if (vol || cur < 0) return; const i = cur, d = ici(), x = L[i], foyer = V.contains(document.activeElement) || document.activeElement === document.body, fini = () => { vol = false; if (!vivant) return; m.style.visibility = ''; for (const o of L) o.b.style.visibility = ''; if (foyer && x) x.b.focus({ preventScroll: true }); V.hidden = true; for (const o of D) pose(o, null); for (const f of FO) { f.removeAttribute('src'); delete f.dataset.u; f.classList.remove('la'); } fo.style.opacity = ''; R.classList.remove('tait', 'bouge'); cur = -1; defile(); };
      cancelAnimationFrame(raf); raf = 0; no++; if (net || !d || !x) return fini(); const [, b, , h] = C[i]; if (b < m.scrollTop || b + h > m.scrollTop + H) m.scrollTop = b + h / 2 - H / 2; tenu = true; defile();
      if (calme()) { tenu = false; return fini(); } vol = true; m.style.visibility = ''; R.classList.add('tait'); x.b.style.visibility = 'hidden'; const a = +getComputedStyle(fo).opacity; fo.animate([{ opacity: a }, { opacity: 0 }], { duration: 250, easing: 'ease-out', fill: 'forwards' });
      d.i.animate([{ transform: d.i.style.transform || 'none', opacity: 1 }, { opacity: 1, offset: .72 }, { transform: depuis(d, i), opacity: 1 }], { duration: 300, easing: DOUX, fill: 'forwards' }); apres(300, () => { tenu = false; for (const e of [fo, d.i]) e.getAnimations().forEach(z => z.cancel()); fini(); }); }

    /* ---------- la fenêtre change de taille ---------- */
    function mesure() { fo.style.setProperty('--k', (Math.max(W, H) / 48).toFixed(1)); hS = V.hidden ? 0 : S.clientHeight; if (V.hidden) return; for (const d of D) if (d.x) cadre(d); }
    const ro = new ResizeObserver(() => { const w = R.clientWidth, h = R.clientHeight; if (!w || !h || w === W && h === H) return; W = w; H = h; dispose(); if (!V.hidden) { mesure(); Object.assign(Z, { x: 0, s: 1, tx: 0, ty: 0, d: 0 }); Object.assign(B, Z); rend(); } });
    /* ---------- à la voix : « la suivante », « la deuxième », « fais défiler » (gestes.js). Le diaporama s'arrête dès qu'on touche, et quand on regarde ailleurs ---------- */
    let film = 0; const coupe = () => { clearInterval(film); film = 0; }, RIEN = { ok: true, dit: '' }; for (const n of ['pointerdown', 'keydown', 'wheel']) sur(R, n, coupe, { passive: true, capture: true });
    function geste(q, x) { if (q === 'enGrand') return cur >= 0; if (q === 'defileVa') return !!film; if (!L.length) return { ok: false, dit: 'Il n’y a plus d’image ici{M}.' }; if (vol) { setTimeout(() => vivant && geste(q, x), 440); return RIEN; }
      if (q === 'mosaique') { coupe(); sort(); return RIEN; } if (q === 'arrete') { coupe(); return RIEN; }
      if (q === 'image') { coupe(); const i = x === 'suivante' ? cur + 1 : x === 'precedente' ? cur - 1 : x < 0 ? L.length + x : x - 1; if (!L[i]) return { ok: false, dit: x === 'suivante' ? 'C’est la dernière{M}.' : x === 'precedente' ? cur < 0 ? 'Choisissez d’abord une image{M}, par exemple « la deuxième ».' : 'C’est la première{M}.' : `Il n’y a que ${L.length} images{M}.` }; if (cur < 0) ouvre(i); else if (i !== cur) va(i - cur); return RIEN; }
      if (q === 'credit') { const o = L[cur]; return o ? { ok: true, nonfiable: 1, dit: `${o.auteur}{M}${o.licence ? ', ' + o.licence : ''}.` } : { ok: false, dit: 'Laquelle{M} ? Dites par exemple « la deuxième », puis « qui l’a prise ? ».' }; }
      if (q === 'defile') { coupe(); if (cur < 0) ouvre(0); film = setInterval(() => { if (!vivant || document.hidden || !vu) return; if (cur < 0) return coupe(); if (!vol && !tenu) cur < L.length - 1 ? va(1) : va(-cur); }, 4200); return { ok: true, dit: 'Je les fais défiler{M}. Touchez pour arrêter.' }; }
      return null; }
    remplit(); ro.observe(R);
    return { geste, montre() { vu = true; defile(); }, cache() { vu = false; coupe(); cancelAnimationFrame(raf); raf = 0; P.clear(); tenu = false; G = null; if (!V.hidden && !vol) { Object.assign(Z, B); rend(); } },
      retire() { vivant = false; coupe(); stop.abort(); ro.disconnect(); cancelAnimationFrame(raf); cancelAnimationFrame(fD); raf = fD = 0; clearTimeout(fT); R.getAnimations({ subtree: true }).forEach(a => a.cancel()); for (const x of L) { x.im.onload = x.im.onerror = null; x.b = x.im = null; } R.querySelectorAll('img').forEach(i => i.removeAttribute('src')); R.remove(); L = []; C = []; D.length = 0; P.clear(); } };
  }

  /* Une vidéo : le lecteur de YouTube dans sa version sans cookie de suivi. Rien ne part tout seul : on touche pour lire. Une fenêtre qui passe derrière se met en pause */
  function monteVideo(el, v, ctx) {
    style(); const R = document.createElement('div'), id = /^[\w-]{11}$/.test(v.id || '') ? v.id : ident(v.id); R.className = 'imy'; el.append(R); if (!id) { R.innerHTML = '<p>Cette vidéo n’est pas disponible.</p>'; return { retire() { R.remove(); } }; }
    const f = document.createElement('iframe'), a = document.createElement('a'); f.title = v.titre || 'Vidéo YouTube'; f.setAttribute('sandbox', 'allow-scripts allow-same-origin allow-presentation allow-popups allow-popups-to-escape-sandbox'); f.allow = 'fullscreen; picture-in-picture; encrypted-media'; f.allowFullscreen = true;
    /* YouTube refuse de lire si la page qui l'accueille est inconnue : il reçoit l'adresse du site, rien de plus */
    f.referrerPolicy = 'strict-origin-when-cross-origin'; f.src = `https://www.youtube-nocookie.com/embed/${id}?` + new URLSearchParams({ autoplay: 0, playsinline: 1, rel: 0, hl: 'fr', enablejsapi: 1, origin: location.origin });
    a.href = 'https://www.youtube.com/watch?v=' + id; a.target = '_blank'; a.rel = 'noopener noreferrer'; a.textContent = 'Voir sur YouTube'; R.append(f, a);
    return { geste: q => q === 'dehors' ? ctx.app.ouvre(a.href) ? { ok: true, dit: 'Je l’ouvre sur YouTube{M}.' } : { ok: false, dit: 'Touchez « Voir sur YouTube »{M} : le navigateur a retenu la fenêtre.' } : q === 'pause' ? (f.contentWindow?.postMessage('{"event":"command","func":"pauseVideo","args":""}', 'https://www.youtube-nocookie.com'), { ok: true, dit: '' }) : null,
      cache() { try { f.contentWindow?.postMessage(JSON.stringify({ event: 'command', func: 'pauseVideo', args: [] }), 'https://www.youtube-nocookie.com'); } catch (e) {} }, retire() { R.remove(); } };
  }

  const GEN = window.OrynGenres = window.OrynGenres || {};
  GEN.images = { icone: 'camera', garde: true, plein: true, sujet: v => v.sujet || v.titre, mots: /^(?:images?|photos?|mosaique|galerie)$/, monte };
  GEN.video = { icone: 'lire', garde: true, plein: true, sujet: v => v.id, mots: /^(?:videos?|youtube|film)$/, monte: monteVideo };
})();
