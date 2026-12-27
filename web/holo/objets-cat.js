/* LE CATALOGUE D'OBJETS : du nom français d'un objet à un vrai modèle 3D qui est bien cet objet, ou à rien. Un faux est pire qu'un rien.
   OrynCatalogue(app) rend { cherche, charge, mots, pret, pese, vide } :
     cherche({ fr, en }, n) → Promise<[{ id, u, nom, auteur, licence, page, ko, tri, pose, sur, sens? }]>, le plus beau en tête, [] si l'on n'a rien ;
        « sur » ≥ 0,8 : c'est bien cet objet (0,95 et 0,9 : la vignette a été regardée). « sens » : le mot en a plusieurs (« souris »), l'autre sens suit dans la liste ;
     charge(o, progres(0..1), { signal }) → Promise<ArrayBuffer> : le fichier GLB, gardé sur l'appareil (80 Mo au plus). Erreurs : code 'annule' | 'reseau' | 'delai' | 'fichier' ;
     mots(debut) → ['stylo', …] : les noms du catalogue qui commencent ainsi, tout de suite (vide tant que pret() n'a pas abouti).
   Trois étages, un ou deux petits fichiers par recherche :
     1. objets/cat.json : les objets courants, choisis à l'œil ;
     2. objets/i/X.json : l'index étendu, rangé par nom (les noms français viennent de Wikipédia, pris d'avance : dans la plupart des cas rien ne sort de l'appareil) ;
     3. Wikipédia, seulement pour un nom inconnu : il donne le nom exact et le mot anglais.
   Les modèles : Objaverse 1.0 (Allen AI), licences CC BY, CC BY-SA et CC0. Le nom d'un auteur est écrit par un inconnu : du texte, jamais du HTML. */
(() => {
  'use strict';
  const DEPOT = 'https://huggingface.co/datasets/allenai/objaverse/resolve/main/', WIK = 'https://fr.wikipedia.org/w/api.php?', CACHE = 'omni-objets', PLEIN = 80 * 1048576, SEAUX = 16;
  const LIC = ['CC BY 4.0', 'CC BY-SA 4.0', 'CC0 1.0'];

  window.OrynCatalogue = app => {
    const ici = (document.querySelector('script[src*="objets-cat.js"]')?.src || new URL('holo/objets-cat.js', document.baseURI).href).replace(/holo\/objets-cat\.js.*$/, 'objets/');
    const nz = s => String(s || '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/œ/g, 'oe').replace(/æ/g, 'ae').replace(/[’`]/g, '\'').replace(/\s+/g, ' ').trim();

    /* ---------- la clé d'un nom : la même que dans design/objets/commun.py. Sans article ni petit mot, au singulier ---------- */
    const PETIT = new Set('un une le la les l d de du des a au aux en et'.split(' ')), PETITEN = new Set('a an the of and s'.split(' ')), PLUR = { yeux: 'oeil', travaux: 'travail', vitraux: 'vitrail', aieux: 'aieul' };
    const seul = w => PLUR[w] || (w.length > 3 ? w.replace(/[sx]$/, '') : w);
    const cle = (s, petit = PETIT) => { const L = nz(s).split(/[^a-z0-9]+/).filter(Boolean), g = L.filter(w => !petit.has(w)); return (g.length ? g : L).map(seul).join(' '); };
    const cleEn = s => 'en:' + cle(String(s || '').replace(/ \(.*\)$/, ''), PETITEN).split(' ').sort().join(' ');
    /* « chevaux », « animaux » : la clé dit « cheval », le mot perd son x et devient « chevau » */
    const variantes = s => { const k = cle(s); return [...new Set([k, k.replace(/au(?= |$)/g, 'al')])]; };
    const seau = k => { let h = 2166136261; for (let i = 0; i < k.length; i++) { h ^= k.charCodeAt(i); h = Math.imul(h, 16777619) >>> 0; } return (h % SEAUX).toString(16); };

    /* ---------- les fichiers ---------- */
    const lus = new Map();
    const lit = f => { if (!lus.has(f)) lus.set(f, fetch(ici + f, { credentials: 'omit' }).then(r => { if (!r.ok) throw Error(String(r.status)); return r.json(); }).catch(e => { lus.delete(f); throw e; })); return lus.get(f); };
    let cat = null, attente = null;
    const pret = () => cat ? Promise.resolve(true) : attente ||= lit('cat.json').then(d => {
      const M = new Map(), E = new Map(), noms = [], pose = (m, k, v) => { const L = m.get(k); if (!L) m.set(k, [v]); else if (!L.some(x => x.i === v.i)) L.push(v); };
      d.c.forEach(([mots, en], i) => {
        mots.split(';').forEach((m, j) => { const p = /^(.*?) \((.+)\)$/.exec(m), mot = p ? p[1] : m; pose(M, cle(mot), { i, sens: p?.[2] || '', j }); noms.push(mot); if (p && p[2] !== '≈') pose(M, cle(`${mot} ${p[2]}`), { i, sens: '', j }); });
        en.split(';').filter(Boolean).forEach(m => pose(E, cleEn(m), { i, sens: '', j: 9 }));
      });
      cat = { d, M, E, noms: [...new Set(noms)] }; return true;
    }).finally(() => { attente = null; });

    /* un objet, tel que tout le monde le connaît. [identifiant sur 22 signes, dossier, licence, Ko, triangles, auteur, pose ?] */
    const hexa = s => { const b = atob(s.replace(/-/g, '+').replace(/_/g, '/')); let h = ''; for (let i = 0; i < 16; i++) h += b.charCodeAt(i).toString(16).padStart(2, '0'); return h; };
    const objet = (x, nom, sur, sens) => { const id = hexa(x[0]); return { id, u: `glbs/000-${String(x[1]).padStart(3, '0')}/${id}.glb`, nom, auteur: typeof x[5] === 'number' ? cat.d.a[x[5]] : String(x[5]), licence: LIC[x[2]] || LIC[0], page: 'https://sketchfab.com/3d-models/' + id, ko: x[3], tri: x[4], pose: x[6] || [0, 0, 0], sur, ...(sens ? { sens } : {}) }; };
    const cap = s => s && !/^[a-z][A-Z]/.test(s) ? s[0].toUpperCase() + s.slice(1) : s; // « iPhone » garde son i

    /* ---------- 1. le catalogue ---------- */
    function courant(ks, baisse = 1) {
      for (const [m, k] of ks) {
        const L = m.get(k); if (!L) continue; const plusieurs = L.length > 1 && L.some(x => x.sens), R = [];
        /* « lion (≈) » : pas de vrai lion, une statue de lion, et on le dit */
        /* « souris » : la souris d'ordinateur, puis l'animal. Le premier de chaque sens d'abord, pour que l'autre soit à portée d'un geste */
        const lots = L.map(x => { const [mots, , sur0, objets] = cat.d.c[x.i], P = mots.split(';'), pres = x.sens === '≈', sur = pres ? 80 : sur0, nom = cap((pres ? P[0] : P[x.j] || P[0]).replace(/ \(.*\)$/, '')), sens = plusieurs && !pres ? x.sens || P[0].replace(/ \(.*\)$/, '') : ''; return objets.map(o => objet(o, sens && nz(sens) !== nz(nom) ? `${nom} (${sens.replace(/^.*\(|\)$/g, '')})` : nom, Math.round(sur * baisse) / 100, sens)); });
        for (let i = 0; lots.some(l => i < l.length); i++) for (const l of lots) if (l[i] && !R.some(o => o.id === l[i].id)) R.push(l[i]);
        return R;
      }
      return null;
    }
    /* ---------- 2. l'index étendu ---------- */
    async function etendu(ks, baisse = 1) {
      for (const k of ks) {
        let e = (await lit(`i/${seau(k)}.json`))[k]; if (typeof e === 'string') e = (await lit(`i/${seau(e)}.json`))[e];
        if (Array.isArray(e)) return e[2].map((o, i) => objet(o, e[0], Math.round((e[1] - (i ? 3 : 0)) * baisse) / 100));
      }
      return null;
    }
    /* ---------- 3. Wikipédia : l'article qui porte ce nom, ou aucun (la méthode d'images.js) ---------- */
    const enTitre = s => s.replace(/[\p{L}\d]+/gu, (w, i) => i && PETIT.has(nz(w)) ? w : cap(w)), sing = s => s.replace(/\p{L}{3,}[sx](?!\p{L})/gu, w => w.slice(0, -1)), sansArt = s => s.replace(/^(?:la |le |les |une |un |des |l['’])/i, '');
    async function article(s) {
      const V = [...new Set([sansArt(s), s].flatMap(x => { x = x.replace(/’/g, '\'').trim(); return [cap(x), enTitre(x), cap(sing(x)), enTitre(sing(x))]; }))].slice(0, 8);
      const q = (await app.json(WIK + new URLSearchParams({ action: 'query', format: 'json', formatversion: 2, origin: '*', maxage: 86400, smaxage: 86400, titles: V.join('|'), redirects: 1, prop: 'langlinks|pageprops|categories', lllang: 'en', lllimit: 50, ppprop: 'disambiguation', cllimit: 500, clshow: '!hidden' })))?.query || {}, vers = (L, x) => (L || []).find(o => o.from === x);
      for (const v of V) {
        const a = vers(q.normalized, v)?.to || v, d = vers(q.redirects, a); if (d?.tofragment) continue; const p = (q.pages || []).find(x => x.title === (d?.to || a));
        if (!p || p.missing || p.invalid || p.pageprops && 'disambiguation' in p.pageprops) continue;
        /* une vraie personne : ni modèle, ni reconstitution */
        if ((p.categories || []).some(c => /:(?:Naissance|Décès) /.test(c.title))) return { personne: true };
        const en = (p.langlinks?.[0]?.title || '').replace(/ \(.*\)$/, ''); if (!en && !d) continue;
        /* un renvoi vers un article qui n'a aucun mot en commun mène souvent à plus large que ce qu'on a demandé */
        const A = cle(p.title).split(' '), S = cle(s).split(' '); if (d && A.length < S.length && A.every(w => S.includes(w))) return null; /* « bombe atomique » mène à « Bombe A », « valise à roulettes » à « Valise » : plus large, donc peut-être faux */
        const loin = !!d && !cle(s).split(' ').some(w => A.includes(w)); return { titre: p.title.replace(/ \(.*\)$/, ''), en, loin };
      }
      return null;
    }

    /* une couleur ou une taille ne change pas l'objet ; sauf là où elle fait le nom */
    const SANS = /^(?:petite?s?|grande?s?|gros(?:se)?s?|vrai[es]*|beau|belle|joli[es]*|simple|ordinaire|classique|moderne|ancien(?:ne)?s?|vieux|vieille|vieil|neuf|neuve|rouge|bleue?|verte?|jaune|noire?|blanc(?:he)?|grise?|rose|orange|violette?|marron|doree?|argentee?)$/, FAIT = /^(?:boite noir|trou noir|carte (?:grise?|bleu|vert)|feu |chou |vin |ours |panda |nain |geant |fer |casque bleu|tableau |or |peau |livre blanc|grand (?:roue|huit)|petit (?:pois|pain|dejeuner))/;
    const CRU = /\b(?:porno\w*|sexe|sexuel\w*|erotiques?|hentai|nue?s?|seins?|penis|vulve|vagin|sextoy|godemichet|nazis?|hitler|croix gammee)\b/;
    const vus = new Map();
    async function cherche({ fr = '', en = '' } = {}, n = 6) {
      fr = String(fr || '').slice(0, 90).trim(); en = String(en || '').slice(0, 90).trim(); if (!fr && !en || CRU.test(nz(fr))) return [];
      const c = cle(fr) + '|' + en; if (vus.has(c)) return vus.get(c).slice(0, n); await pret(); let R = null, sur = true;
      const F = fr ? variantes(fr) : [], enM = k => [cat.E, cleEn(k)], frM = k => [cat.M, k];
      R = courant(F.map(frM)) || await etendu(F).catch(e => { sur = false; return null; });
      /* « un petit stylo rouge » : un stylo */
      if (!R && F[0]) { const L = F[0].split(' '), m = L.filter(w => !SANS.test(w)); if (m.length && m.length < L.length && !FAIT.test(F[0] + ' ')) { const k = m.join(' '); R = courant([frM(k)], .9) || await etendu([k], .9).catch(() => null); } }
      /* le mot anglais donné par l'appelant */
      if (!R && en) R = courant([enM(en)]) || await etendu([cleEn(en)]).catch(() => null);
      if (!R && fr && !app.demo && app.reseau?.() !== false) {
        const a = await article(fr).catch(() => { sur = false; return null; });
        if (a?.personne) R = [];
        else if (a) { const b = a.loin ? .8 : 1, k = cle(a.titre); R = courant([frM(k), ...(a.en ? [enM(a.en)] : [])], b) || await etendu([k, ...(a.en ? [cleEn(a.en)] : [])], b).catch(() => null); }
        /* « casque de Dark Vador » : le mot anglais de chacun, puis les deux ensemble */
        const m = !R && /^(.+?) (?:de la |de l['’]|du |des |de |d['’])(.+)$/i.exec(sansArt(fr)), t = m && cat.M.get(cle(m[1])); if (t) { const b = await article(m[2]).catch(() => null); if (b?.en && !b.personne) R = await etendu(cat.d.c[t[0].i][1].split(';').map(x => cleEn(`${b.en} ${x}`))).catch(() => null); }
      }
      R ||= []; if (sur || R.length) { vus.set(c, R); if (vus.size > 60) vus.delete(vus.keys().next().value); } return R.slice(0, n);
    }

    /* ---------- le fichier ---------- */
    const non = (code, t) => Object.assign(Error(t || code), { code }), boite = () => app.demo || !window.caches ? Promise.resolve(null) : caches.open(CACHE).catch(() => null);
    const bon = b => b.byteLength > 20 && new DataView(b).getUint32(0, true) === 0x46546c67 && new DataView(b).getUint32(8, true) <= b.byteLength;
    async function range(c, u, b) {
      try {
        await c.put(u, new Response(b, { headers: { 'content-type': 'model/gltf-binary', 'x-taille': String(b.byteLength) } })); /* les clés d'un cache restent dans l'ordre où on les a posées : les premières sont les plus anciennes */
        const L = []; let t = 0; for (const k of await c.keys()) { const n = +((await c.match(k))?.headers.get('x-taille') || 0); L.push([k, n]); t += n; }
        while (t > PLEIN && L.length > 1) { const [k, n] = L.shift(); await c.delete(k); t -= n; }
      } catch { /* plus de place sur l'appareil : le modèle est là, il ne sera pas gardé */ }
    }
    async function prend(u, o, progres, signal) {
      const a = new AbortController(); let garde = 0, tard = false; const stop = () => a.abort(), veille = ms => { clearTimeout(garde); garde = setTimeout(() => { tard = true; stop(); }, ms); };
      if (signal?.aborted) throw non('annule'); signal?.addEventListener('abort', stop, { once: true });
      try {
        veille(15e3); const r = await fetch(u, { signal: a.signal, credentials: 'omit', referrerPolicy: 'no-referrer' }); if (!r.ok) throw non(r.status === 404 ? 'fichier' : 'reseau', 'HTTP ' + r.status);
        const total = +r.headers.get('content-length') || (o.ko || 1000) * 1024; if (total > 12 * 1048576) throw non('fichier', 'trop lourd');
        if (!r.body) { const b = await r.arrayBuffer(); progres?.(1); return b; }
        /* le délai porte sur le silence, pas sur la durée : un téléphone lent finit, une ligne coupée s'arrête */
        const L = [], lect = r.body.getReader(); let n = 0; for (;;) { veille(12e3); const { done, value } = await lect.read(); if (done) break; L.push(value); n += value.length; progres?.(Math.min(.99, n / total)); }
        const b = new Uint8Array(n); let i = 0; for (const m of L) { b.set(m, i); i += m.length; } return b.buffer;
      } catch (e) { throw signal?.aborted ? non('annule') : tard ? non('delai') : e.code && typeof e.code === 'string' ? e : non('reseau', e.message); }
      finally { clearTimeout(garde); signal?.removeEventListener('abort', stop); }
    }
    async function charge(o, progres, { signal } = {}) {
      if (!/^glbs\/000-\d{3}\/[0-9a-f]{32}\.glb$/.test(o?.u || '')) throw non('fichier', 'adresse'); const u = DEPOT + o.u, c = await boite();
      const g = c && await c.match(u).catch(() => null); if (g) { const b = await g.arrayBuffer().catch(() => null); if (b && bon(b)) { progres?.(1); c.delete(u).then(() => range(c, u, b.slice(0))).catch(() => {}); return b; } }
      for (let k = 0; ; k++) try { const b = await prend(u, o, progres, signal); if (!bon(b)) throw non('fichier', 'pas un GLB complet'); progres?.(1); if (c) range(c, u, b.slice(0)); return b; }
      catch (e) { if (k || e.code !== 'reseau' || app.reseau?.() === false) throw e; await new Promise(r => setTimeout(r, 600)); if (signal?.aborted) throw non('annule'); }
    }

    return {
      cherche, charge, pret,
      mots: d => { if (!cat) { pret().catch(() => {}); return []; } const k = nz(d); return k ? cat.noms.filter(m => nz(m).startsWith(k)).slice(0, 12) : []; },
      /* ce que l'appareil garde, en octets, et de quoi le rendre */
      pese: async () => { const c = await boite(); let t = 0; if (c) for (const k of await c.keys()) t += +((await c.match(k))?.headers.get('x-taille') || 0); return t; },
      vide: () => window.caches ? caches.delete(CACHE) : Promise.resolve(false),
      cle, cleEn, seau
    };
  };
})();
