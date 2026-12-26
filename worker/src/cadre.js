/* LA MINI-FENÊTRE WEB, côté serveur (web/holo/web.js la montre).
     GET /api/ia/cadre?url=…[&lire=1]   → { url, titre, site, cadre, image?, blocs?, resultats?, coupe? }
         cadre     : le site accepte-t-il d'être affiché dans Oryn ? S'il refuse, on ne contourne rien : on rend son texte
         blocs     : l'article en données simples, jamais de HTML : { t: 'h' | 'p' | 'li' | 'img', x, href?, l?, code?, a? }
                     x : le texte, ou l'adresse de l'image ; href : tout le bloc est un lien ; l : [[début, longueur, adresse]], les liens dans la phrase ; code : à garder tel quel ; a : ce que montre l'image
         resultats : pour une recherche Bing seulement, [{ titre, url, extrait }]
     GET /api/ia/cadre/image?url=…      → une image de cet article. Elle passe par ici pour que la politique de la page n'ait pas à s'ouvrir à toutes les images du web
   Les adresses internes, les redirections, les tailles et les délais : suis() et lisTexte() dans ia.js, les mêmes que la lecture d'une page. */
import { IaErreur, suis, lisTexte, LISIBLE } from './ia.js';

/* ---------- accepte-t-il d'être affiché ? Les deux règles que le navigateur appliquera, lues comme il les lit ---------- */
function admis(s, o) {
  if (s === '*' || /^https?:$/.test(s)) return true; const m = /^(?:(https?):\/\/)?(\*|(?:\*\.)?[a-z0-9.-]+)(?::(\d+|\*))?(?:\/.*)?$/.exec(s); if (!m) return false;
  if (m[3] && m[3] !== '*' && m[3] !== '443' && !(m[1] === 'http' && m[3] === '80')) return false; return m[2] === '*' || (m[2].startsWith('*.') ? o.endsWith(m[2].slice(1)) : o === m[2]);
}
export function accepte(entetes, chez) {
  const P = (entetes.get('Content-Security-Policy') || '').split(',').map(p => /(?:^|;)\s*frame-ancestors(?=[\s;]|$)([^;]*)/i.exec(p)).filter(Boolean);
  if (P.length) return P.every(m => m[1].toLowerCase().split(/\s+/).some(s => s && admis(s, chez))); /* elle remplace X-Frame-Options */
  const X = [...new Set((entetes.get('X-Frame-Options') || '').toLowerCase().split(',').map(x => x.trim()).filter(Boolean))]; return !(X.length > 1 ? X.some(x => /^(?:deny|sameorigin|allowall)$/.test(x)) : /^(?:deny|sameorigin)$/.test(X[0] || ''));
}

/* ---------- du texte ---------- */
const ENT = { amp: '&', lt: '<', gt: '>', quot: '"', apos: '\'', nbsp: '\u00a0', ensp: ' ', emsp: ' ', thinsp: ' ', shy: '', zwnj: '', zwj: '', rsquo: '’', lsquo: '‘', ldquo: '“', rdquo: '”', laquo: '«', raquo: '»', hellip: '…', ndash: '–', mdash: '—', bull: '•', middot: '·', euro: '€', copy: '©', reg: '®', trade: '™', deg: '°', oelig: 'œ', OElig: 'Œ', aelig: 'æ', times: '×', frac12: '½', frac14: '¼', frac34: '¾', rarr: '→', larr: '←' }, ACC = { acute: '\u0301', grave: '\u0300', circ: '\u0302', uml: '\u0308', cedil: '\u0327', tilde: '\u0303', ring: '\u030a' };
const signe = n => n > 31 && n < 0x110000 && !(n >= 0xd800 && n < 0xe000) ? String.fromCodePoint(n) : ' ';
const clair = t => t.includes('&') ? t.replace(/&(?:#x([0-9a-f]{1,6})|#(\d{1,7})|([a-z][a-z0-9]{1,8}));/gi, (m, x, d, n) => { if (x || d) return signe(x ? parseInt(x, 16) : +d); if (Object.hasOwn(ENT, n)) return ENT[n]; const a = /^([a-zA-Z])(acute|grave|circ|uml|cedil|tilde|ring)$/.exec(n); return a ? (a[1] + ACC[a[2]]).normalize('NFC') : m; }) : t;
/* retire ce qui ne se voit pas et sert à tromper : sens d'écriture inversé, caractères invisibles */
const propre = t => t.replace(/[\u0000-\u0008\u000b-\u001f\u007f\u00ad\u061c\u180e\u200b\u200e\u200f\u202a-\u202e\u2060-\u2064\u2066-\u2069\ufeff]/g, '');
const net = (t, n) => propre(clair(String(t || ''))).replace(/\s+/g, ' ').trim().slice(0, n);
const lien = (h, base) => { h = clair(String(h || '')).trim(); if (!h || h[0] === '#' || h.length > 1500) return ''; try { const u = new URL(h, base); if (!/^https?:$/.test(u.protocol) || u.username || u.password) return ''; if (u.origin === base.origin && u.pathname === base.pathname && u.search === base.search) return ''; return u.href; } catch { return ''; } };

/* ---------- l'article : une seule lecture de la page, sans jamais revenir en arrière plus de quatre fois ---------- */
const LIGNE = new Set('a abbr acronym b bdi bdo big cite code data del dfn em font i ins kbd mark math q rp rt ruby s samp small span strike strong sub sup time tt u var wbr img picture source input path use g'.split(' ')), /* tout le reste coupe le paragraphe */
  SAUTE = new Set('nav aside footer svg button select template dialog object video audio canvas label menu'.split(' ')), BRUT = new Set('script style noscript iframe textarea title xmp noembed noframes'.split(' ')), CLOS = new Set('area base br col embed hr img input link meta param source track wbr'.split(' '));
const attr = s => { const o = {}; for (const m of s.slice(0, 4000).matchAll(/([^\s=>"'/]+)(?:\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s>]+)))?/g)) { const k = m[1].toLowerCase(); if (!(k in o)) o[k] = m[2] ?? m[3] ?? m[4] ?? ''; } return o; };
/* la plus grande image utile d'une liste « adresse 640w, adresse 1280w », sans dépasser ce qu'une fenêtre montre */
const taille = s => { let b = ['', 0]; for (const x of String(s || '').split(/,\s+/)) { const [u, w] = x.trim().split(/\s+/), n = parseFloat(w) * (/x$/.test(w || '') ? 600 : 1) || 1; if (u && !/^data:/.test(u) && (n <= 1400 ? n > b[1] || b[1] > 1400 : !b[1])) b = [u, n]; } return b[0]; };

export function article(h, base) {
  const M = {}, B = [], C = {}, LD = []; let titre = '', i = 0, t = '', type = 'p', pre = 0, L = [], a = null, im = '', Z = [], nArt = 0, saut = null, reprises = 0, total = 0, coupe = false; const tolere = new Set(), sansFin = new Set();
  const zone = k => Z.find(z => z.k === k), ajoute = s => { if (saut || t.length > 20000) return; /* au-delà ce n'est plus un paragraphe, et le relire sans cesse bloquerait le serveur */ s = propre(clair(s.slice(0, 40000))); if (!pre) { s = s.replace(/[^\S\u00a0]+/g, ' '); if (!t || /\s/.test(t.at(-1))) s = s.trimStart(); } t += s; };
  function pose() {
    const x = pre ? t.replace(/^\n+|\s+$/g, '') : t.replace(/[\s·]+$/, ''), P = pre ? [] : L.filter(l => l[0] < x.length).map(l => [l[0], Math.min(l[1], x.length - l[0]), l[2]]); if (a && !pre && x.length > a.i) P.push([a.i, x.length - a.i, a.h]); if (a) a.i = 0; t = ''; L = [];
    if (!/[\p{L}\p{N}]/u.test(x)) return; if (total > 60000 || B.length > 500) { coupe = true; return; } total += x.length; const u = new Set(P.map(l => l[2])), tout = u.size === 1 && P.reduce((n, l) => n + l[1], 0) > x.length * .8, art = zone('article');
    B.push({ t: type, x: x.slice(0, 5000), ...(pre ? { code: 1 } : tout ? { href: P[0][2] } : P.length ? { l: P.slice(0, 20) } : {}), z: art ? art.n : zone('main') ? 'm' : zone('header') ? 'e' : '', ...(zone('header') && type === 'li' ? { m: 1 } : {}) }); /* m : une liste dans un en-tête est un menu */
  }
  function photo(A) {
    let s = A['data-src'] || A['data-lazy-src'] || A['data-original'] || ''; if (!s) s = A.src && !/^data:/.test(A.src) ? A.src : ''; s = taille(A['data-srcset'] || A.srcset) || s || im; im = ''; if (!s || +A.width < 120 && A.width || +A.height < 80 && A.height || /^data:|\.svg(?:$|\?)|(?:^|[/_.-])(?:sprite|pixel|logo|avatar|icone?s?|badge|spacer|blank|emoji)(?:[/_.-]|$)/i.test(s)) return;
    const u = lien(s, base).replace(/^http:/, 'https:'); if (!u) return; if (t.trim()) pose(); const art = zone('article'); B.push({ t: 'img', x: u, a: net(A.alt, 200), ...(a?.h ? { href: a.h } : {}), z: art ? art.n : zone('main') ? 'm' : zone('header') ? 'e' : '' });
  }
  while (!coupe) {
    let j = h.indexOf('<', i);
    if (j < 0 || j > h.length - 3) { ajoute(h.slice(i)); /* un menu jamais refermé ne doit pas emporter la suite : on reprend juste après lui */
      if (saut && reprises++ < 4) { const s = saut; tolere.add(s.p); i = s.p; Object.keys(C).forEach(k => delete C[k]); Object.assign(C, s.C); Z = s.Z; saut = null; continue; } break; }
    if (j > i) ajoute(h.slice(i, j)); i = j;
    if (h.startsWith('<!--', i)) { const f = h.indexOf('-->', i + 4); i = f < 0 ? h.length : f + 3; continue; }
    const m = /^<(\/?)([a-z][a-z0-9-]{0,30})/i.exec(h.slice(i, i + 34)); if (!m) { const c = h[i + 1]; if (c === '!' || c === '?' || c === '/') { const f = h.indexOf('>', i); i = f < 0 ? h.length : f + 1; } else { ajoute('<'); i++; } continue; }
    /* la fin de la balise : un « > » entre guillemets n'en est pas une */
    let k = i + m[0].length; const d = k; for (;;) { const f = h.slice(k, k + 4096).search(/[>"']/); if (f < 0) { k += 4096; if (k >= h.length) { k = h.length; break; } continue; } k += f; const c = h[k]; if (c === '>') break; if (!/=\s*$/.test(h.slice(Math.max(d, k - 8), k))) { k++; continue; } const g = h.indexOf(c, k + 1); if (g < 0) { k = h.length; break; } k = g + 1; }
    const n = m[2].toLowerCase(), ferme = m[1] === '/', s = h.slice(d, Math.min(k, d + 6000)), p = i; i = Math.min(h.length, k + 1);
    if (!ferme && BRUT.has(n)) { let f = -1; if (!sansFin.has(n)) { const R = new RegExp(`</${n}(?=[\\s/>])`, 'gi'); R.lastIndex = i; f = R.exec(h)?.index ?? -1; if (f < 0) sansFin.add(n); } if (f < 0) { if (n === 'script' || n === 'style') break; continue; } /* du code jamais refermé : la page s'arrête là */ const x = h.slice(i, f); if (n === 'title' && !titre && !C.svg) titre = net(x, 300); else if (n === 'script' && /ld\+json/i.test(s) && x.length < 2e5 && LD.length < 8) LD.push(x); const g = h.indexOf('>', f); i = g < 0 ? h.length : g + 1; continue; }
    if (n === 'meta') { const A = attr(s), q = (A.property || A.name || '').toLowerCase(); if (/^(?:og:(?:title|site_name|image|description)|description|twitter:image)$/.test(q) && !M[q]) M[q] = A.content; continue; }
    if (ferme) { if (!C[n]) { if (n === 'p' || n === 'br') { if (!saut) pose(); } continue; } C[n]--; if (saut) { if (saut.n === n && C[n] < saut.c) saut = null; continue; }
      if (n === 'a') { if (a && t.length > a.i && L.length < 40) L.push([a.i, t.trimEnd().length - a.i, a.h]); a = null; } else if (!LIGNE.has(n)) { if ((n === 'td' || n === 'th') && t.trim()) { ajoute(' · '); } else pose(); if (n === 'pre') pre = 0; if (/^(?:h[1-6]|li|dt|summary)$/.test(n)) type = C.li ? 'li' : 'p'; } Z = Z.filter(z => z.b !== n || C[n] >= z.c); continue; }
    if (!CLOS.has(n) && !/\/\s*$/.test(s)) C[n] = (C[n] || 0) + 1;
    if (saut) continue;
    const cache = /hidden|display\s*:\s*none/i.test(s) && !CLOS.has(n) ? attr(s) : null;
    if ((SAUTE.has(n) || cache && ('hidden' in cache && cache.hidden !== 'until-found' || cache['aria-hidden'] === 'true' || /display\s*:\s*none/i.test(cache.style || ''))) && !tolere.has(i) && C[n]) { if (!LIGNE.has(n)) pose(); saut = { n, c: C[n], p: i, C: { ...C }, Z: Z.slice() }; continue; }
    if (n === 'a') { if (a && t.length > a.i && L.length < 40) L.push([a.i, t.trimEnd().length - a.i, a.h]); const u = lien(attr(s).href, base); a = u ? { h: u, i: t.length } : null; continue; }
    if (n === 'img') { photo(attr(s)); continue; } if (n === 'source') { const A = attr(s); if (C.picture && !im) im = taille(A.srcset || A['data-srcset']); continue; }
    if (n === 'br') { if (pre) t += '\n'; else if (t.trim()) pose(); continue; } if (LIGNE.has(n)) continue;
    if (n === 'td' || n === 'th') { type = 'p'; continue; } pose();
    if (n === 'pre') { pre = 1; type = 'p'; } else if (/^h[1-6]$|^summary$|^dt$/.test(n)) type = 'h'; else if (n === 'li') type = 'li'; else if (!C.li && type !== 'li') type = 'p';
    if (n === 'article' || n === 'main' || n === 'header') { if (!zone(n)) Z.push({ k: n, b: n, c: C[n], n: ++nArt }); } else if (/role|itemprop/i.test(s)) { const A = attr(s), q = A.role === 'main' ? 'main' : /(?:^|\s)(?:articleBody|recipeInstructions)(?:\s|$)/.test(A.itemprop || '') ? 'article' : ''; if (q && !zone(q) && C[n]) Z.push({ k: q, b: n, c: C[n], n: ++nArt }); }
  }
  if (!coupe) pose(); return choisis({ titre, M, B, LD, coupe }, base);
}

/* Une page d'accueil a vingt petits articles, une page d'article en a un grand : on garde le grand s'il l'est vraiment, sinon le milieu de la page */
function choisis({ titre, M, B, LD, coupe }, base) {
  const poids = L => L.reduce((n, b) => n + (b.t === 'img' || b.href || b.code ? 0 : b.x.length), 0), G = new Map(); for (const b of B) if (typeof b.z === 'number') G.set(b.z, (G.get(b.z) || []).concat(b));
  const R = [...G.values()].map(L => [poids(L), L]).sort((x, y) => y[0] - x[0]), somme = R.reduce((n, r) => n + r[0], 0), M2 = B.filter(b => b.z !== '' && b.z !== 'e'), lit = R[0] && R[0][0] > 500 && R[0][0] > somme * .45;
  let L = lit ? R[0][1] : M2.length > 5 && poids(M2) + M2.length * 20 > 300 ? M2 : B.filter(b => b.z !== 'e'); if (L.length < 4 && B.length > L.length) L = B; const plat = s => s.toLowerCase().normalize('NFD').replace(/[^a-z0-9]+/g, '');
  const T = net(M['og:title'], 300) || titre, site = net(M['og:site_name'], 60) || base.hostname.replace(/^www\./, ''), image = lien(M['og:image'] || M['twitter:image'], base).replace(/^http:/, 'https:'), nom = u => u.split('?')[0].split('/').pop(), vus = new Set(), o = []; let nImg = 0;
  for (const { z, m, ...b } of L) { if (m) continue; if (b.t === 'img') { if (b.x === image || image && nom(b.x) === nom(image) || vus.has(b.x) || nImg > 11) continue; nImg++; vus.add(b.x); o.push(b); continue; }
    const k = plat(b.x) + (b.href || ''); if (!b.code && (vus.has(k) && b.x.length > 3 || !k)) continue; vus.add(k); if (/^(?:(?:passer la )?publicit[ée]|partager|copier le lien|imprimer|s[’']abonner|se connecter|fermer|lire plus tard|ajouter à mes favoris|passer au contenu|aller au contenu|skip to (?:main )?content)$/i.test(b.x)) continue; if (b.t === 'h' && !o.some(x => x.t !== 'img') && plat(T).startsWith(plat(b.x))) continue;
    /* une carte de page d'accueil : l'heure, la rubrique et le titre mènent au même article, une seule ligne suffit */
    const av = o.at(-1); if (b.href && av?.href === b.href && av.t !== 'img') { const [c, g] = av.x.length < b.x.length ? [av.x, b] : [b.x, av]; o[o.length - 1] = { ...g, t: av.t === 'h' || b.t === 'h' ? 'h' : g.t, x: /^\d{1,2}[h:]\d{2}$/.test(c) ? c + ' · ' + g.x : g.x }; continue; }
    o.push(b); }
  while (o.length && o.at(-1).t === 'h' && !o.at(-1).href) o.pop(); /* un intertitre sans rien dessous */
  const r = recette(LD, base); return { titre: T, site, ...(image ? { image } : {}), blocs: r && (!lit || poids(o) < r.n * 3) ? r.blocs : o, ...(coupe ? { coupe: true } : {}) };
}
/* Une recette se décrit souvent aussi en clair (schema.org) : ingrédients et étapes, sans la publicité qui les entoure */
function recette(LD, base) {
  for (const x of LD) { let j; try { j = JSON.parse(x); } catch { continue; } const f = [].concat(j, j?.['@graph'] || []).flat().find(o => o && [].concat(o['@type'] || []).includes('Recipe')); if (!f) continue;
    const E = [].concat(f.recipeInstructions || []).flatMap(e => typeof e === 'string' ? e.split(/\n+/) : [].concat(e?.itemListElement || e || []).map(y => y?.text || y?.name || '')).map(s => net(String(s).replace(/<[^<>]*>/g, ' '), 2000)).filter(Boolean), I = [].concat(f.recipeIngredient || []).map(s => net(s, 200)).filter(Boolean); if (!E.length || !I.length) continue;
    const mn = s => { const m = /^PT?(?:(\d+)H)?(?:(\d+)M)?/.exec(String(s || '').replace(/^P0D/, 'P')); const n = m ? (m[1] || 0) * 60 + +(m[2] || 0) : 0; return n ? n < 60 ? n + ' min' : `${Math.floor(n / 60)} h${n % 60 ? ' ' + n % 60 : ''}` : ''; }, tete = [f.recipeYield && 'Pour ' + net([].concat(f.recipeYield).at(-1), 40).replace(/^(\d+)$/, '$1 personnes'), mn(f.prepTime) && 'Préparation ' + mn(f.prepTime), mn(f.cookTime) && 'Cuisson ' + mn(f.cookTime)].filter(Boolean).join(' · ');
    const blocs = [...(tete ? [{ t: 'p', x: tete }] : []), { t: 'h', x: 'Ingrédients' }, ...I.map(x => ({ t: 'li', x })), { t: 'h', x: 'Préparation' }, ...E.map(x => ({ t: 'p', x }))]; return { blocs, n: E.join('').length }; }
  return null;
}
const brut = t => { const P = propre(t).split(/\n\s*\n/).map(x => x.trim()).filter(Boolean); return { blocs: P.slice(0, 400).map(x => ({ t: 'p', x: x.slice(0, 5000) })), ...(P.length > 400 ? { coupe: true } : {}) }; };

/* ---------- chercher : Bing donne ses résultats en données (RSS), à qui les affiche pour son usage personnel. Dans un cadre, ses résultats mènent à des sites qui refusent presque tous d'y être ---------- */
async function cherche(q) {
  const page = 'https://www.bing.com/search?' + new URLSearchParams({ q }), rien = { url: page, titre: q, site: 'Bing', cadre: true }; let x; try { const { r } = await suis(page + '&format=rss&setlang=fr', 'application/rss+xml,text/xml;q=.9'); if (!r.ok || !/xml/.test(r.headers.get('Content-Type') || '')) return rien; x = await lisTexte(r, 300_000); } catch { return rien; }
  const c = (s, n) => net((new RegExp(`<${n}>([\\s\\S]{0,3000}?)</${n}>`).exec(s)?.[1] || '').replace(/^<!\[CDATA\[|\]\]>$/g, ''), 1500), resultats = x.split('<item>').slice(1, 21).map(s => ({ titre: c(s, 'title'), url: lien(c(s, 'link'), new URL(page)), extrait: c(s, 'description').slice(0, 320) })).filter(o => o.titre && o.url && !/(^|\.)bing\.com$/.test(new URL(o.url).hostname));
  return resultats.length ? { ...rien, resultats } : rien;
}

/* ---------- les deux routes ---------- */
const PORTE = { 401: 1, 402: 1, 403: 1, 406: 1, 429: 1, 451: 1, 503: 1 }; /* « je ne parle pas aux robots » : le navigateur, lui, y arrivera peut-être */
export async function cadre(env, q) {
  const s = q.get('url') || ''; try { const b = new URL(s); if (/^(?:www\.)?bing\.com$/.test(b.hostname) && b.pathname === '/search' && b.searchParams.get('q')) return cherche(b.searchParams.get('q').slice(0, 300)); } catch { /* adresse() le dira */ }
  const { u, r } = await suis(s, 'text/html,application/xhtml+xml;q=.9,*/*;q=.1'), chez = String(env.ALLOWED_ORIGIN || '').split(',').map(x => x.trim()).find(x => /^https:/.test(x)) || 'https://oryn.invalid', la = new URL(chez); if (u.hostname === la.hostname) { r.body?.cancel().catch(() => {}); throw new IaErreur(400, 'page_adresse'); } /* Oryn dans Oryn : jamais */
  if (!r.ok) { r.body?.cancel().catch(() => {}); throw new IaErreur(502, PORTE[r.status] ? 'page_refus' : r.status === 404 || r.status === 410 ? 'page_absente' : 'page_injoignable', 'HTTP ' + r.status); }
  const genre = r.headers.get('Content-Type') || ''; if (!LISIBLE.test(genre)) { r.body?.cancel().catch(() => {}); throw new IaErreur(415, 'page_type'); }
  const oui = accepte(r.headers, la.hostname), site = u.hostname.replace(/^www\./, ''); if (/^text\/plain/.test(genre)) return { url: u.href, titre: decodeURIComponent(u.pathname.split('/').pop().replace(/%(?![0-9a-f]{2})/gi, '%25')).slice(0, 200) || site, site, cadre: false, ...brut(await lisTexte(r, 400_000)) };
  if (oui && !q.get('lire')) { const h = await lisTexte(r, 200_000, /<\/title/i), a = article(h, u); if (!a.titre && h.length < 20_000) throw new IaErreur(502, 'page_refus', 'page de contrôle'); /* une page sans titre et presque vide : le site vérifie qu'on n'est pas un robot, et la vraie page a peut-être d'autres règles */
    return { url: u.href, titre: a.titre || site, site: a.site, cadre: true }; }
  const a = article(await lisTexte(r), u); return { url: u.href, ...a, titre: a.titre || site, cadre: oui };
}
const IMAGE = /^image\/(?:jpeg|jpg|png|webp|gif|avif)\b/i, POIDS = 6_000_000; /* jamais de SVG : c'est du code */
export async function image(s) {
  const { r } = await suis(s, 'image/avif,image/webp,image/*;q=.8'), g = r.headers.get('Content-Type') || ''; if (!r.ok || !IMAGE.test(g) || +(r.headers.get('Content-Length') || 0) > POIDS) { r.body?.cancel().catch(() => {}); throw new IaErreur(r.ok ? 415 : 502, r.ok ? 'page_type' : 'page_injoignable'); }
  const L = r.body.getReader(), P = []; let n = 0; for (;;) { const { done, value } = await L.read(); if (done) break; n += value.length; if (n > POIDS) { L.cancel().catch(() => {}); throw new IaErreur(415, 'page_type'); } P.push(value); }
  return new Response(new Blob(P), { headers: { 'Content-Type': g.split(';')[0], 'Cache-Control': 'private, max-age=86400' } });
}
