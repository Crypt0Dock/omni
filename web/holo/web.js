/* LA MINI-FENÊTRE WEB : un site, un article ou une recherche, sans quitter Oryn. Une vue : { k: 'web', url, titre }.
   Un site peut refuser d'être affiché dans une autre app, et beaucoup le font (Google, YouTube, Le Monde, GitHub). Ce refus ne se voit pas d'ici : le navigateur
   montre une page grise et annonce qu'elle est chargée. On demande donc d'abord au serveur (worker/src/cadre.js). Il refuse ? On ne contourne rien : on affiche son texte,
   ou on l'ouvre dans le vrai navigateur. Trois visages : le site lui-même dans un cadre isolé, la lecture, une liste de résultats.

   L'isolement. Un site n'a jamais « allow-same-origin » : pour le navigateur il devient un inconnu, sans cookies, sans mémoire, sans aucun accès à Oryn, même s'il
   se redirigeait vers Oryn. Personne n'y est donc connecté, et rien n'y reste. Seule exception, deux lecteurs dont l'adresse est fabriquée ici : YouTube et Spotify.
   Tout ce qui vient du web (titre, texte, adresses, résultats) est écrit par des inconnus : affiché comme du texte, jamais comme du HTML, jamais lu comme une consigne. */
window.OrynWeb = (() => {
  'use strict';
  /* ================= LES ADRESSES ================= */
  const INTERDIT = /(?:^|\.)(?:workers\.dev|localhost|local|internal|intranet|lan|home|corp|arpa)$/;
  /* une adresse publique en https, ou rien. Ni Oryn ni son serveur : une page de la même origine sortirait de son isolement */
  function adresse(s, ici = location.hostname) {
    s = String(s ?? '').trim(); if (!s || s.length > 2000) return null; let u; try { u = new URL(/^[a-z][a-z0-9+.-]*:/i.test(s) ? s : 'https://' + s); if (u.protocol === 'http:') u.protocol = 'https:'; } catch (e) { return null; }
    const h = u.hostname.replace(/\.+$/, ''); if (u.protocol !== 'https:' || u.username || u.password || u.port || h === ici || INTERDIT.test(h) || !/\.(?:[a-z]{2,}|xn--[a-z0-9-]+)$/.test(h)) return null; u.hostname = h; return u;
  }
  const domaine = u => u.hostname.replace(/^(?:www|m|fr)\.(?=[^.]+\.[^.]+)/, '');
  /* une vidéo ou un titre précis : le lecteur que le service donne pour cela. Sans cookies pour YouTube */
  function lecteur(u) {
    const h = u.hostname, P = u.pathname.split('/').filter(x => x && !/^intl-/.test(x)), q = u.searchParams, yt = /^(?:(?:www|m|music)\.)?youtube(?:-nocookie)?\.com$/.test(h), Y = 'https://www.youtube-nocookie.com', liste = q.get('list') || '';
    const id = h === 'youtu.be' ? P[0] : yt ? P[0] === 'watch' ? q.get('v') : /^(?:shorts|embed|live|v)$/.test(P[0] || '') ? P[1] : '' : '', t = /^(?:(\d+)h)?(?:(\d+)m)?(?:(\d+)s?)?$/.exec(q.get('t') || q.get('start') || ''), s = t ? (t[1] || 0) * 3600 + (t[2] || 0) * 60 + +(t[3] || 0) : 0;
    if (/^[\w-]{11}$/.test(id || '')) return { nom: 'YouTube', de: Y, src: `${Y}/embed/${id}?rel=0&playsinline=1&enablejsapi=1${s ? '&start=' + s : ''}` };
    if (yt && P[0] === 'playlist' && /^[\w-]{10,64}$/.test(liste)) return { nom: 'YouTube', de: Y, src: `${Y}/embed/videoseries?list=${liste}&rel=0&playsinline=1&enablejsapi=1` };
    if (h === 'open.spotify.com' && /^(?:track|album|playlist|artist|episode|show)$/.test(P[0] || '') && /^[A-Za-z0-9]{22}$/.test(P[1] || '')) return { nom: 'Spotify', src: `https://open.spotify.com/embed/${P[0]}/${P[1]}` };
    return null;
  }
  /* une recherche, quel que soit le moteur demandé. Les résultats viennent de Bing : Google refuse d'être affiché ailleurs que chez lui */
  const requete = u => { const h = u.hostname; return (/(?:^|\.)google\.[a-z.]{2,6}$/.test(h) && u.pathname === '/search' || /(?:^|\.)bing\.com$/.test(h) && u.pathname === '/search' || /(?:^|\.)duckduckgo\.com$/.test(h)) && (u.searchParams.get('q') || '').trim().slice(0, 200) || ''; };
  const cherche = q => 'https://www.bing.com/search?q=' + encodeURIComponent(q), google = q => 'https://www.google.com/search?q=' + encodeURIComponent(q);

  /* vérifiés à la main : ils acceptent, on n'attend pas la réponse du serveur. En cas de changement, il corrige juste après */
  const CONNUS = /^(?:(?:[a-z-]+\.)*wikipedia\.org|www\.franceinfo\.fr|www\.allocine\.fr|www\.20minutes\.fr)$/;
  /* ils acceptent, mais restent blancs sans leurs cookies : autant les lire */
  const BLANCS = /^www\.leparisien\.fr$/;
  const ISOLE = 'allow-scripts allow-forms allow-popups allow-popups-to-escape-sandbox', REPIT = 1400;

  const CSS = `.wb{--ink:#f6f6fa;--dim:rgba(240,241,248,.72);position:relative;display:flex;flex-direction:column;flex:1 1 auto;width:100%;height:100%;min-height:0;color:var(--ink);font-family:var(--body)}
.wb-b{position:relative;z-index:5;display:flex;align-items:center;flex:none;min-height:46px;padding:0 6px}.wb-b button{display:grid;place-items:center;flex:none;width:44px;height:44px;padding:0;border:0;border-radius:22px;background:none;color:var(--ink);font:500 15px var(--body);cursor:pointer}.wb-b button .i{width:20px;height:20px}.wb-b [hidden]{display:none}.wb-b button:disabled{opacity:.3;cursor:default}.wb-b [aria-pressed=true]{background:rgba(255,255,255,.16)}
.wb-b .dehors{width:auto;padding:0 12px;font-weight:600}
.wb-n{flex:1;min-width:0;padding:0 6px;line-height:1.25}.wb-n b,.wb-n small{display:block;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}.wb-n b{font-weight:600;font-size:14.5px}.wb-n small{color:var(--dim);font-size:13px}
.wb-p{position:absolute;z-index:1;left:0;right:0;bottom:0;height:2px;overflow:hidden;opacity:0;transition:opacity .3s}.wb-p::after{content:"";position:absolute;inset:0;width:36%;border-radius:2px;background:linear-gradient(90deg,transparent,#fff,transparent);transform:translateX(-100%)}.wb.charge .wb-p{opacity:1}.wb.charge .wb-p::after{animation:wbp 1.25s linear infinite}@keyframes wbp{to{transform:translateX(380%)}}
.wb-c{position:relative;flex:1 1 auto;min-height:0;overflow:hidden}.wb-f{position:absolute;inset:0;display:block;width:100%;height:100%;border:0;background:#fff;opacity:0;transition:opacity .35s}.wb-f.la{opacity:1}.wb-f.noir{background:#000}
.wb-l{position:absolute;inset:0;overflow:auto;overscroll-behavior:contain;scrollbar-width:none;outline:0;touch-action:pan-y pinch-zoom}.wb-l>div{max-width:680px;margin:0 auto;padding:14px 20px 28px}.wb-l.neuf>div{animation:wbl .38s cubic-bezier(.2,.8,.2,1)}@keyframes wbl{from{opacity:0;transform:translateY(12px)}}
.wb-l h3{margin:2px 0 10px;font:400 26px/1.22 var(--disp);letter-spacing:-.018em;overflow-wrap:anywhere;text-wrap:balance}.wb-l h4{margin:28px 0 10px;font:600 19px/1.32 var(--body);letter-spacing:-.006em;overflow-wrap:anywhere}
.wb-l p{margin:0 0 16px;font:400 17px/1.62 var(--body);overflow-wrap:anywhere}.wb-l ul{margin:0 0 18px;padding:0 0 0 20px}.wb-l li{margin:0 0 8px;font:400 17px/1.55 var(--body);overflow-wrap:anywhere}.wb-l li::marker{color:var(--dim)}
.wb-l p.wb-s{margin:0 0 6px;color:var(--dim);font-size:14px;line-height:1.4}.wb-l p.wb-o{margin:0 0 20px;color:var(--dim);font-size:14px;line-height:1.5}
.wb-l pre{margin:0 0 18px;padding:14px 16px;overflow:auto;border-radius:14px;background:rgba(0,0,0,.36);font:400 14px/1.55 ui-monospace,Menlo,Consolas,monospace;scrollbar-width:none}
.wb-l :is(p,li) a{color:inherit;text-decoration:underline;text-decoration-color:color-mix(in srgb,var(--ink) 45%,transparent);text-underline-offset:3px}
.wb-l figure{margin:6px 0 22px;min-height:170px;border-radius:18px;background:rgba(255,255,255,.05);overflow:hidden}.wb-l figure img{display:block;width:100%;max-height:70vh;object-fit:cover;opacity:0;transition:opacity .35s}.wb-l figure.la{min-height:0}.wb-l figure.la img{opacity:1}.wb-l figcaption{padding:9px 14px 11px;color:var(--dim);font-size:13.5px;line-height:1.4}
.wb-l>div>.wb-r:first-child{border-top:0}.wb-r{display:flex;align-items:center;gap:12px;min-height:52px;padding:12px 0;border-top:1px solid rgba(255,255,255,.1);color:var(--ink);text-decoration:none;font:400 16px/1.4 var(--body);overflow-wrap:anywhere}.wb-r>span{flex:1;min-width:0}.wb-r>.i{flex:none;width:15px;height:15px;color:var(--dim)}.wb-r.h{font-weight:600}.wb-r b{display:block;font:600 16.5px/1.35 var(--body)}.wb-r small{display:block;color:var(--dim);font-size:13.5px;line-height:1.4}.wb-r em{display:-webkit-box;margin-top:4px;-webkit-line-clamp:3;-webkit-box-orient:vertical;overflow:hidden;color:color-mix(in srgb,var(--ink) 82%,transparent);font-style:normal;font-size:14.5px;line-height:1.45}
.wb-e{position:absolute;inset:0;display:grid;align-content:center;justify-items:center;gap:10px;padding:20px 24px;overflow:auto;text-align:center}.wb-e h3{margin:0;font:400 21px/1.3 var(--disp);letter-spacing:-.01em;text-wrap:balance;overflow-wrap:anywhere}.wb-e p{max-width:420px;margin:0 0 8px;color:var(--dim);font:400 15.5px/1.5 var(--body);text-wrap:pretty}
.wb-a{display:flex;flex-wrap:wrap;justify-content:center;gap:8px}.wb-a button{min-height:48px;padding:0 20px;border:0;border-radius:24px;background:rgba(255,255,255,.12);color:var(--ink);font:500 15.5px var(--body);cursor:pointer}.wb-a button:first-child{background:#fff;color:#07070c;font-weight:600}.wb-l .wb-a{margin-top:26px}
.wb-q{position:absolute;inset:0;padding:22px 20px;opacity:.8}.wb-q i{display:block;height:14px;margin:0 0 14px;border-radius:7px;background:rgba(255,255,255,.08);animation:wbq 1.6s ease-in-out infinite alternate}.wb-q i:first-child{width:72%;height:26px;margin-bottom:22px;border-radius:10px}.wb-q i:nth-child(4n){width:58%}@keyframes wbq{to{opacity:.45}}
.wb.calme *,.wb.calme *::after{animation:none!important;transition:none!important}.wb.calme.charge .wb-p::after{width:100%;transform:none;opacity:.6}
@media (min-width:761px){.wb-l>div{padding:26px 28px 40px}.wb-l h3{font-size:32px}}`;

  /* ================= LA FENÊTRE ================= */
  const MEM = new WeakMap(); /* où l'on en était : une fenêtre mise de côté pour alléger la page revient sur la même page */
  function monte(el, v, ctx) {
    const { esc, ic, app } = ctx, mets = t => ctx.K?.persona ? ctx.K.persona.mets(t) : String(t).replace(/\{Mm?\},? ?/g, ''), calme = () => !!app.ui?.calme?.(), nav = app.navigateur(), NAV = nav === 'votre navigateur' ? 'Navigateur' : nav, DANS = nav === 'votre navigateur' ? 'le navigateur' : nav;
    if (!document.getElementById('wbCss')) { const s = document.createElement('style'); s.id = 'wbCss'; s.textContent = CSS; document.head.append(s); }
    let E = MEM.get(v); if (!E) { const u = adresse(v.url), q = u && requete(u); MEM.set(v, E = { i: 0, pile: [{ url: u ? u.href : String(v.url || ''), titre: String(v.titre || ''), lire: !!v.lire, ...(q ? { q } : {}) }] }); }
    const W = document.createElement('div'); W.className = 'wb'; W.classList.toggle('calme', calme());
    W.innerHTML = `<div class="wb-b" role="toolbar" aria-label="Page web"><button type="button" data-wb="retour" aria-label="Page précédente">${ic('left')}</button><div class="wb-n"><b></b><small role="status"></small></div><button type="button" data-wb="lire" aria-label="Mode lecture" aria-pressed="false" title="Mode lecture">Aa</button><button type="button" data-wb="encore" aria-label="Recharger" title="Recharger">${ic('refresh')}</button><button type="button" class="dehors" data-wb="dehors" aria-label="Ouvrir dans ${esc(DANS)}">${esc(NAV)}</button><i class="wb-p"></i></div><div class="wb-c"></div>`; el.append(W);
    const C = W.querySelector('.wb-c'), B = n => W.querySelector(`.wb-b [data-wb=${n}]`), nom = W.querySelector('.wb-n b'), etat = W.querySelector('.wb-n small'), page = () => E.pile[E.i];
    let tour = 0, cadre = null, charges = 0, jeu = null, oeil = null, attend = 0, coupee = false, suivi = false, fini = false, U = []; /* U : les images prêtées par le navigateur, à lui rendre */

    /* ---------- la barre ---------- */
    function barre(tx, { lire = false } = {}) {
      const p = page(), u = adresse(p.url), parti = charges > 1; /* on a suivi un lien dans le site : le navigateur ne dit pas où, on ne fait pas semblant de le savoir */
      nom.textContent = p.q ? 'Bing' : u ? (parti ? 'Depuis ' : '') + domaine(u) : 'Adresse refusée'; etat.textContent = parti ? 'Vous avez suivi un lien' : tx;
      B('retour').disabled = !E.i && !parti; B('retour').setAttribute('aria-label', parti ? 'Revenir à la page ouverte au départ' : 'Page précédente'); const l = B('lire'); l.hidden = !lire; l.setAttribute('aria-pressed', !!p.lire);
    }
    const titre = t => { t = String(t || '').trim(); if (t) ctx.titre?.(t.slice(0, 160)); }, charge = o => W.classList.toggle('charge', !!o);
    function vide() { clearTimeout(attend); oeil?.disconnect(); oeil = null; if (cadre) { cadre.onload = null; cadre.remove(); cadre = null; } jeu = null; charges = 0; U.forEach(x => URL.revokeObjectURL(x)); U = []; C.replaceChildren(); }

    /* ---------- le site lui-même ---------- */
    function encadre(src, joueur) {
      vide(); charge(1); const f = cadre = document.createElement('iframe'), p = page(); f.className = 'wb-f' + (joueur ? ' noir' : ''); f.title = joueur ? 'Lecteur ' + joueur.nom : 'Page web : ' + domaine(adresse(p.url));
      /* un cadre neuf à chaque adresse : changer celle de l'ancien ajouterait une page à l'historique, et « Retour » ne quitterait plus l'assistant */
      f.setAttribute('sandbox', ISOLE + (joueur ? ' allow-same-origin allow-presentation' : '')); f.referrerPolicy = joueur ? 'strict-origin-when-cross-origin' : 'no-referrer'; /* YouTube refuse de jouer (erreur 153) s'il ne sait pas quel site l'affiche */
      f.allow = joueur ? 'encrypted-media; picture-in-picture; fullscreen' : 'fullscreen'; if (joueur) jeu = joueur;
      const voir = () => { f.classList.add('la'); }; attend = setTimeout(voir, REPIT);
      f.onload = () => { charges++; charge(0); voir(); if (charges > 1 && !joueur) barre(); }; f.src = src; C.append(f);
    }
    const site = p => { encadre(adresse(p.fin || p.url).href); barre(p.force ? 'Essai, sans garantie' : 'Le site lui-même', { lire: !p.q && app.enLigne() }); };

    /* ---------- dire où l'on en est ---------- */
    const NOMS = { encore: 'Réessayer', ici: 'Essayer ici', dehors: 'Ouvrir dans ' + DANS, retour: 'Page précédente', lire: 'Revoir le site' };
    function dis(t, x, B2, court) { vide(); charge(0); const d = document.createElement('div'); d.className = 'wb-e'; d.innerHTML = `<h3>${esc(mets(t))}</h3>${x ? `<p>${esc(mets(x))}</p>` : ''}<div class="wb-a">${B2.filter(Boolean).map(b => `<button type="button" data-wb="${b}">${esc(NOMS[b])}</button>`).join('')}</div>`; C.append(d); barre(court || 'Rien à afficher'); }
    const sortable = p => /^https?:\/\//i.test(p.url) ? 'dehors' : '';
    function inconnu(p, e) { const u = adresse(p.url), d = domaine(u), pq = app.demo ? 'Dans la démonstration, votre serveur n’est pas relié' : e ? 'Votre serveur ne connaît pas encore cette fonction' : 'Votre serveur n’est pas relié';
      if (p.q) return dis('Je ne peux pas chercher ici pour le moment{M}.', `${pq}, et c’est lui qui rapporte les résultats.`, ['dehors', 'ici']);
      dis(`Je ne sais pas si ${d} accepte de s’afficher ici{M}.`, `${pq}, et c’est lui qui le vérifie. Vous pouvez essayer : si le site refuse, la fenêtre restera vide.`, ['dehors', 'ici'], 'Non vérifié'); }
    function echec(p, e) {
      const d = domaine(adresse(p.url)), c = e?.code;
      if (c === 'offline' || c === 'not_found') return inconnu(p, c === 'not_found'); if (c === 'network' && !app.reseau()) return coupure();
      if (c === 'page_refus') return dis(`${d} n’a pas voulu me répondre{M}.`, 'Ce site écarte les lectures automatiques. Je n’insiste pas : ouvrez-le directement.', ['dehors', 'ici']);
      if (c === 'page_absente') return dis('Cette page n’existe pas, ou plus{M}.', `${d} répond qu’il n’y a rien à cette adresse.`, [E.i ? 'retour' : 'dehors', E.i && 'dehors']);
      if (c === 'page_injoignable') return dis(`${d} ne répond pas{M}.`, 'Le site est peut-être en panne, ou l’adresse n’est pas la bonne.', ['encore', 'dehors']);
      if (c === 'page_type') return dis('Ce n’est pas une page web{M}.', 'C’est sans doute un fichier, un PDF par exemple. Votre navigateur saura l’ouvrir.', ['dehors']);
      if (c === 'page_adresse') return refusee(p); dis('Je n’ai pas pu ouvrir cette page{M}.', app.errTx(e), ['encore', sortable(p)]);
    }
    const refusee = p => dis('Je n’affiche pas cette adresse ici{M}.', 'Cette fenêtre est réservée aux sites publics : ni Oryn lui-même, ni votre serveur, ni une adresse de votre réseau.', [E.i ? 'retour' : '', sortable(p)]);
    function coupure() { coupee = true; dis('Vous êtes hors ligne{M}.', 'La page s’ouvrira d’elle-même au retour du réseau.', ['encore'], 'Hors ligne'); }

    /* ---------- la lecture ---------- */
    /* un texte et ses liens ; tout est échappé, et une adresse douteuse redevient du texte */
    const lien = (h, tx, cl = '') => { const u = adresse(h); return u ? `<a ${cl}href="${esc(u.href)}" target="_blank" rel="noopener noreferrer">${tx}</a>` : tx; };
    function phrase(b) { const x = String(b.x ?? ''); let i = 0, h = ''; for (const [d, n, u] of [...(Array.isArray(b.l) ? b.l : [])].sort((a, c) => a[0] - c[0])) { if (!(d >= i) || !(n > 0) || d + n > x.length) continue; h += esc(x.slice(i, d)) + lien(u, esc(x.slice(d, d + n))); i = d + n; } return h + esc(x.slice(i)); }
    const photo = b => adresse(b.x) ? `<figure data-im="${esc(b.x)}"><img alt="${esc(b.a || '')}">${b.a && b.a.length > 12 ? `<figcaption>${esc(b.a)}</figcaption>` : ''}</figure>` : '';
    function corps(L) { let h = '', liste = false; for (const b of L) { const li = b.t === 'li' && !b.href; if (liste !== li) { h += li ? '<ul>' : '</ul>'; liste = li; }
      h += b.t === 'img' ? photo(b) : b.code ? `<pre>${esc(b.x)}</pre>` : b.href && adresse(b.href) ? lien(b.href, `<span>${esc(b.x)}</span>${ic('right')}`, `class="wb-r${b.t === 'h' ? ' h' : ''}" `) : b.t === 'h' ? `<h4>${phrase(b)}</h4>` : li ? `<li>${phrase(b)}</li>` : `<p>${phrase(b)}</p>`; } return h + (liste ? '</ul>' : ''); }
    function feuille(h, p) { vide(); charge(0); const l = document.createElement('div'); l.className = 'wb-l' + (calme() ? '' : ' neuf'); l.tabIndex = -1; l.innerHTML = `<div>${h}</div>`; C.append(l); l.scrollTop = p.y || 0; if (suivi) { suivi = false; l.focus({ preventScroll: true }); } const n = tour;
      l.onclick = e => { const a = e.target.closest('a'); if (!a || !l.contains(a) || e.button || e.metaKey || e.ctrlKey || e.shiftKey) return; e.preventDefault(); va(a.href); };
      /* les images passent par le serveur : la page n'a le droit d'en charger d'aucun autre site */
      const F = [...l.querySelectorAll('[data-im]')]; if (!F.length) return l; oeil = new IntersectionObserver(L => L.forEach(x => { if (!x.isIntersecting) return; const f = x.target; oeil?.unobserve(f);
        app.api('/api/ia/cadre/image?url=' + encodeURIComponent(f.dataset.im), { raw: 1 }).then(r => r.blob()).then(b => { if (n !== tour || fini) return; const s = URL.createObjectURL(b), im = f.querySelector('img'); U.push(s); im.onload = () => f.classList.add('la'); im.onerror = () => f.remove(); im.src = s; }).catch(() => f.remove()); }), { root: l, rootMargin: '500px 0px' }); F.forEach(f => oeil.observe(f)); return l; }
    function lecture(p, r) {
      const u = adresse(p.fin || p.url), d = domaine(u), L = (Array.isArray(r.blocs) ? r.blocs : []).slice(0, 700).filter(b => b && typeof b.x === 'string' && b.x), n = L.reduce((s, b) => s + (b.t === 'img' ? 0 : b.x.length), 0);
      if (n < 140) return dis(`${d} ne se lit pas ici{M}.`, r.cadre ? 'Cette page n’a presque pas de texte à lire.' : 'Le site refuse d’être affiché dans une autre app, et sa page n’a presque pas de texte : elle se construit dans le navigateur, ou demande un compte.', [r.cadre && !BLANCS.test(u.hostname) && 'lire', 'dehors']);
      const blanc = BLANCS.test(u.hostname), accueil = u.pathname === '/' && !u.search, im = !accueil && r.image && !L.slice(0, 4).some(b => b.t === 'img') ? [{ t: 'img', x: r.image }] : [], raison = p.depuis ? 'Voici le texte de la page ouverte au départ : je ne peux pas savoir où vos liens vous ont mené dans ce site.' : blanc ? `${d} reste vide dans une autre app. Voici son texte, sans mise en page.` : r.cadre ? '' : `${d} refuse d’être affiché dans une autre app. Voici son texte, sans mise en page.`;
      feuille(`${accueil ? '' : `<p class="wb-s">${esc(r.site || d)}</p>`}<h3>${esc((accueil ? r.site : r.titre) || p.titre || d)}</h3>${raison ? `<p class="wb-o">${esc(raison)}</p>` : ''}${corps([...im, ...L])}${r.coupe ? '<p class="wb-o">La suite est sur le site : la page est trop longue pour être reprise en entier.</p>' : ''}<div class="wb-a"><button type="button" data-wb="dehors">${esc(NOMS.dehors)}</button></div>`, p); barre('Mode lecture', { lire: !!r.cadre && !blanc });
    }
    function resultats(p, r) { const L = r.resultats.filter(x => x && adresse(x.url)).slice(0, 20); if (!L.length) return dis(`Aucun résultat pour « ${p.q} »{M}.`, 'Essayez avec d’autres mots.', ['dehors']);
      feuille(`${L.map(x => lien(x.url, `<span><small>${esc(domaine(adresse(x.url)))}</small><b>${esc(x.titre)}</b>${x.extrait ? `<em>${esc(x.extrait)}</em>` : ''}</span>${ic('right')}`, 'class="wb-r" ')).join('')}<div class="wb-a"><button type="button" data-wb="dehors">Voir sur Google</button></div>`, p); barre(`${L.length} résultat${L.length > 1 ? 's' : ''}`); }

    /* ---------- ouvrir ---------- */
    function rend(p, r) {
      p.r = r; const f = adresse(r.url); if (!f) return refusee(p); p.fin = f.href; const u = adresse(p.url); if (p.q) titre(p.q); else titre((f.pathname === '/' || u.pathname === '/') && !f.search ? p.titre || r.site || r.titre || domaine(u) : r.titre || p.titre || domaine(u)); /* l'accueil d'un site s'appelle comme le site, pas « Toute l'actualité en continu » */
      if (p.q && Array.isArray(r.resultats)) return resultats(p, r); if (r.cadre && !p.lire && !BLANCS.test(f.hostname)) { if (!cadre) site(p); return; } lecture(p, r);
    }
    async function ouvre(neuf) {
      const p = page(), n = ++tour, u = adresse(p.url); coupee = false; vide(); if (neuf) { delete p.r; delete p.force; } if (!u) return refusee(p); const j = lecteur(u);
      if (!app.reseau()) { return p.r && !j && (!p.r.cadre || p.lire || p.r.resultats) ? rend(p, p.r) : coupure(); } /* un article déjà lu reste lisible sans réseau */
      if (j) { titre(p.titre || j.nom); encadre(j.src, j); return barre('Lecteur intégré'); } if (p.force) return site(p); if (p.r) return rend(p, p.r);
      const vite = CONNUS.test(u.hostname) && !p.lire && !p.q; if (vite) { titre(p.titre || domaine(u)); site(p); } else if (!app.enLigne()) { titre(p.titre || p.q || domaine(u)); return inconnu(p); } if (!app.enLigne()) return;
      if (!vite) { charge(1); const q = document.createElement('div'); q.className = 'wb-q'; q.setAttribute('aria-hidden', 'true'); q.innerHTML = '<i></i>'.repeat(9); C.append(q); barre(p.q ? 'Je cherche' : 'Je demande au site'); }
      let r; try { r = await app.api('/api/ia/cadre?url=' + encodeURIComponent(p.q ? cherche(p.q) : u.href) + (p.lire || BLANCS.test(u.hostname) ? '&lire=1' : '')); if (!r || typeof r !== 'object') throw Object.assign(Error('forme'), { code: 'not_found' }); } catch (e) { if (n === tour && !fini && !vite) echec(p, e); return; }
      if (n === tour && !fini) rend(p, r);
    }
    function va(s) { const l = C.querySelector('.wb-l'); if (l) page().y = l.scrollTop; const u = adresse(s), q = u && requete(u); E.pile.length = E.i + 1; E.pile.push({ url: u ? u.href : String(s), titre: '', ...(q ? { q } : {}) }); if (E.pile.length > 40) E.pile.shift(); E.i = E.pile.length - 1; suivi = true; /* le clavier suit : le lien touché n'existe plus */ ouvre(); }
    const dehors = p => p.q ? google(p.q) : (adresse(p.url) || { href: p.url }).href;
    const FAIT = {
      retour() { if (charges > 1) return ouvre(); if (E.i) { E.i--; ouvre(); } }, encore() { page().y = 0; ouvre(1); },
      lire() { const p = page(); p.depuis = !p.lire && charges > 1; p.lire = !p.lire; p.y = 0; delete p.r; ouvre(); }, ici() { const p = page(); p.force = true; if (p.q) p.fin = cherche(p.q); ouvre(); },
      dehors() { const h = dehors(page()); if (!/^https?:/i.test(h)) return; if (!app.ouvre(h)) app.ui.toast?.(`${NAV} a retenu la fenêtre : autorisez les fenêtres pop-up pour Oryn.`); },
    };
    /* ---------- à la voix (gestes.js). Un site dans son cadre isolé ne se fait ni défiler ni lire d'ici : on le dit, et le mode lecture, lui, le permet ---------- */
    const OK = { ok: true, dit: '' }, NON = (dit, lire) => ({ ok: false, dit, ...(lire ? { suites: [['Mode lecture', 'mode lecture']] } : {}) }), liens = l => [...l.querySelectorAll(page().r?.resultats ? 'a.wb-r' : 'a')];
    async function texte() {
      const p = page(), u = adresse(p.fin || p.url); if (!u || jeu || lecteur(u)) return { non: 'Il n’y a pas de texte à lire ici{M}.' }; const d = domaine(u); if (p.q) { const R = (p.r?.resultats || []).slice(0, 5); return R.length ? { titre: p.q, texte: R.map((x, i) => `${i + 1}. ${x.titre}.`).join('\n') } : { non: 'Je n’ai pas encore de résultats{M}.' }; }
      let r = p.r; if (!Array.isArray(r?.blocs) || !r.blocs.length) { if (!app.enLigne()) return { non: 'La lecture d’une page passe par votre serveur, qui n’est pas relié{M}.' }; try { r = await app.api('/api/ia/cadre?url=' + encodeURIComponent(u.href) + '&lire=1'); } catch (e) { return { non: e.code === 'page_refus' ? `${d} ne se laisse pas lire{M}. Je n’insiste pas.` : app.errTx(e) }; } }
      const t = (Array.isArray(r?.blocs) ? r.blocs : []).filter(b => b && typeof b.x === 'string' && b.t !== 'img' && !b.code && !b.href).map(b => b.x.trim() + (/[.!?…:]$/.test(b.x.trim()) ? '' : '.')).join('\n'); return t.length < 140 ? { non: `${d} n’a presque pas de texte à lire{M}.` } : { titre: r.titre || p.titre || d, texte: t, url: u.href };
    }
    function geste(q, x) { const l = C.querySelector('.wb-l'), p = page(), u = adresse(p.url), d = u ? domaine(u) : '';
      if (q === 'texte') return texte(); if (q === 'liens') return l ? liens(l).map(a => a.textContent + ' ' + a.href) : [];
      if (/^(?:descend|monte|haut|bas)$/.test(q)) { if (!l) return cadre && !jeu ? NON(`${d} s’affiche dans son propre cadre{M} : faites-le défiler du doigt, ou passons en mode lecture.`, 1) : NON('Il n’y a rien à faire défiler{M}.'); const h = l.clientHeight * .82; l.scrollTo({ top: q === 'haut' ? 0 : q === 'bas' ? l.scrollHeight : l.scrollTop + (q === 'monte' ? -h : h), behavior: calme() ? 'auto' : 'smooth' }); return OK; }
      if (q === 'retour') { if (!E.i && charges < 2) return NON('C’est la première page{M}.'); FAIT.retour(); return OK; } if (q === 'recharge') { FAIT.encore(); return OK; }
      if (q === 'lire') { if (p.lire || l && p.r?.blocs) return NON('Elle est déjà en mode lecture{M}.'); if (p.q || jeu) return NON('Il n’y a pas de texte à mettre en page ici{M}.'); FAIT.lire(); return OK; }
      if (q === 'dehors') { const h = dehors(p); return /^https?:/i.test(h) && app.ouvre(h) ? { ok: true, dit: `Je l’ouvre dans ${DANS}{M}.` } : NON(`Touchez « ${NAV} » en haut de la page{M} : le navigateur a retenu la fenêtre.`); }
      if (q === 'pause') { if (jeu?.de && cadre) { cadre.contentWindow?.postMessage('{"event":"command","func":"pauseVideo","args":""}', jeu.de); return OK; } return null; }
      if (q === 'lien') { if (!l) return NON(cadre ? `Je ne vois pas les liens de ${d}{M} : touchez celui que vous voulez, ou passons en mode lecture.` : 'Les résultats arrivent{M}. Redites-le dans un instant.', cadre); const A = liens(l), nz = app.nz, a = typeof x === 'string' ? A.find(a => nz(a.textContent + ' ' + a.href).includes(nz(x))) : x < 0 ? A.at(x) : A[x - 1]; if (!a) return NON(A.length ? `Il n’y en a que ${A.length}{M}.` : 'Je ne vois aucun lien ici{M}.'); const o = adresse(a.href); if (!o) return NON('Je n’affiche pas cette adresse ici{M}.'); va(o.href); return { ok: true, dit: `J’ouvre ${domaine(o)}{M}.` }; }
      return null; }
    const touche = e => { const b = e.target.closest('[data-wb]'); if (b && W.contains(b) && !b.disabled) FAIT[b.dataset.wb]?.(); }, revient = () => { if (coupee) ouvre(); };
    W.addEventListener('click', touche); window.addEventListener('online', revient); ouvre();
    return {
      geste,
      montre() { W.classList.toggle('calme', calme()); if (coupee && app.reseau()) ouvre(); },
      /* passée derrière : la vidéo s'arrête. Un autre site garde sa page, mais personne ne peut l'arrêter d'ici */
      cache() { if (jeu && !jeu.de && cadre) { vide(); coupee = true; return; } /* Spotify ne se met pas en pause d'ici : il est rendu, et rouvert au retour */ if (jeu?.de && cadre) cadre.contentWindow?.postMessage('{"event":"command","func":"pauseVideo","args":""}', jeu.de); },
      retire() { const l = C.querySelector('.wb-l'); if (l) page().y = l.scrollTop; fini = true; tour++; W.removeEventListener('click', touche); window.removeEventListener('online', revient); vide(); W.remove(); },
    };
  }
  (window.OrynGenres = window.OrynGenres || {}).web = { icone: 'globe', garde: true, plein: true, mots: /^(?:web|sites?|pages?|internet|navigateur|articles?|recherches?|resultats?|liens?)$/, monte };
  return { adresse, lecteur, requete, cherche, google, domaine };
})();
