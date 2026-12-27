/* LES CARTES : une vraie carte Google Maps dans une fenêtre de l'assistant, qu'on déplace et qu'on agrandit du doigt.
   C'est le cadre que Google donne pour « Intégrer une carte » : gratuit, sans clé, et c'est lui qui calcule les durées. Oryn ne peut pas lire
   ce qu'il affiche (autre site) : l'assistant ne doit donc jamais annoncer une durée, seulement dire qu'elle est sur la carte.
   Une vue : { k: 'carte', titre, vers, de?, ici?, mode?, l? }
     vers : le lieu ou la recherche ; de : le départ (adresse ou « latitude,longitude ») ; ici : la position, pour chercher autour ;
     fond : « satellite » pour la vue du ciel ; z : le zoom, quand on l'a demandé à la voix ;
     deIci : le départ est la position du moment ; trajet : un trajet dont le départ est inconnu, que l'app Google Maps complétera ; l : les adresses d'une réponse, { t, s, lieu? }. Toucher un lieu le montre sur la carte.
   La carte prend toute la hauteur libre ; les moyens de transport et les boutons tiennent sur une ligne, toujours visibles (fenetres.css). */
window.OrynCarte = (() => {
  'use strict';
  const B = 'https://www.google.com/maps', MODES = { voiture: ['d', 'driving', 'Voiture'], transports: ['r', 'transit', 'Transports'], pied: ['w', 'walking', 'À pied'], velo: ['b', 'bicycling', 'Vélo'] };
  const svg = d => `<svg class="i" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="${d}"/></svg>`;
  const IC = { voiture: 'M5 16.500V12l1.800-5h10.400L19 12v4.500zM5 12h14M7.500 16.500V19M16.500 16.500V19M8 14.200h.01M16 14.200h.01', transports: 'M7 4h10a1.500 1.500 0 0 1 1.500 1.500V17h-13V5.500A1.500 1.500 0 0 1 7 4ZM5.500 12h13M8 17v2.500M16 17v2.500M8.500 14.600h.01M15.500 14.600h.01', pied: 'M13 4.600h.01M11.600 8.200 9.800 13l3.400 2.600.8 4.900M9.800 13l-.6 3.600-2.700 3.700M11.600 8.200l-3.300 1.900-.7 2.700M11.600 8.200l1.900.4 1.500 2.500 2.500.9', velo: 'M9.300 16a3.300 3.300 0 1 1-6.600 0 3.300 3.300 0 0 1 6.600 0ZM21.300 16a3.300 3.300 0 1 1-6.600 0 3.300 3.300 0 0 1 6.600 0ZM6 16l3.200-6.500h6L18 16M9.200 9.500 12 16l3.200-6.500L14.200 7h2.300M7.900 7h2.400', ailleurs: 'M10 6H6.500A1.500 1.500 0 0 0 5 7.500v10A1.500 1.500 0 0 0 6.500 19h10a1.500 1.500 0 0 0 1.500-1.500V14M13.500 5H19v5.500M19 5l-8 8' };
  const mode = v => MODES[v.mode] ? v.mode : 'voiture', suite = o => new URLSearchParams(o).toString();
  const cadre = v => B + '?' + suite({ ...(v.de ? { saddr: v.de, daddr: v.vers, dirflg: MODES[mode(v)][0] } : { q: v.vers, ...(v.ici ? { ll: v.ici, z: 14 } : {}), ...(v.z ? { z: v.z } : {}) }), ...(v.fond === 'satellite' ? { t: 'k' } : {}), hl: 'fr', output: 'embed' });
  /* le lien officiel : sur le téléphone, il ouvre l'app Google Maps. Parti de sa position, on la laisse la retrouver elle-même, plus précise que la nôtre */
  const lien = v => v.de || v.trajet ? B + '/dir/?' + suite({ api: 1, ...(!v.de || v.deIci ? {} : { origin: v.de }), destination: v.vers, travelmode: MODES[mode(v)][1] }) : B + '/search/?' + suite({ api: 1, query: v.vers });
  function html(v, esc) {
    const L = v.l || [];
    return `<div class="gm${L.length ? ' gm-l' : ''}"><div class="gm-c"></div>`
      + (L.length ? `<div class="jv-l">${L.map((x, i) => { const g = x.lieu || x.dis ? 'button' : 'div'; return `<${g} ${g === 'button' ? 'type="button"' : ''} ${x.lieu ? `data-lieu="${i}" aria-pressed="false"` : x.dis ? `data-dis="${esc(x.dis)}"` : ''} class="jv-o"><span>${esc(x.t)}${x.s ? `<small>${esc(x.s)}</small>` : ''}</span></${g}>`; }).join('')}</div>` : '')
      + `<div class="gm-p">${v.de ? `<div class="gm-t" role="group" aria-label="Moyen de transport">${Object.entries(MODES).map(([k, x]) => `<button type="button" data-mode="${k}" aria-pressed="${k === mode(v)}" title="${x[2]}">${svg(IC[k])}<span>${x[2]}</span></button>`).join('')}</div>` : ''}`
      + `<div class="gm-a"><button type="button" data-aller>Y aller</button><a target="_blank" rel="noopener noreferrer" title="Ouvrir Google Maps">${svg(IC.ailleurs)}<span>Ouvrir Google Maps</span></a></div></div></div>`;
  }
  /* « aller » : demander le trajet vers le lieu montré */
  function branche(el, v, aller) {
    const m = el.querySelector('.gm-c'), a = el.querySelector('.gm-a a'), y = el.querySelector('[data-aller]');
    const pose = () => {
      /* un cadre neuf à chaque fois : changer l'adresse de l'ancien ajouterait une page à l'historique, et « Retour » ne quitterait plus l'assistant */
      const f = document.createElement('iframe'); f.title = v.de ? 'Trajet sur Google Maps' : 'Carte Google Maps : ' + v.vers; f.setAttribute('sandbox', 'allow-scripts allow-same-origin allow-popups allow-popups-to-escape-sandbox'); f.referrerPolicy = 'no-referrer'; f.src = cadre(v); m.replaceChildren(f); a.href = lien(v); y.hidden = !!(v.de || v.trajet);
      el.querySelectorAll('[data-mode]').forEach(b => b.setAttribute('aria-pressed', b.dataset.mode === mode(v))); el.querySelectorAll('[data-lieu]').forEach(b => b.setAttribute('aria-pressed', v.l[b.dataset.lieu].lieu === v.vers));
    };
    el.querySelectorAll('[data-mode]').forEach(b => { b.onclick = () => { if (b.dataset.mode !== mode(v)) { v.mode = b.dataset.mode; pose(); } }; });
    el.querySelectorAll('[data-lieu]').forEach(b => { b.onclick = () => { const x = v.l[b.dataset.lieu]; if (x.lieu !== v.vers) { v.vers = x.lieu; pose(); } }; });
    y.onclick = () => aller(v.vers); pose(); return pose;
  }
  /* « zoome » : Google choisit lui-même l'échelle et ne la dit pas. On part de celle qu'il prend d'ordinaire : un monument ou une rue, une ville, un pays */
  const echelle = v => v.z || (v.ici ? 14 : /^(?:la |le |les |l['’])\p{Lu}/u.test(v.vers) ? 6 : /^\p{Lu}[\p{L}-]*$/u.test(v.vers) ? 11 : 16);
  /* sa fenêtre : elle reste quand une autre réponse arrive. Même destination = même fenêtre (« et à vélo ? », « Y aller ») */
  (window.OrynGenres = window.OrynGenres || {}).carte = { icone: 'boussole', signe: v => v.de || v.trajet ? 'route' : 'boussole', garde: true, plein: true, sujet: v => v.l?.length ? 'adresses' : String(v.vers).replace(/^(?:la |le |les |l[’'])/i, ''),
    monte(el, v, ctx) { if (v.attend) { el.innerHTML = '<div class="gm"><div class="gm-c gm-at" role="status"><p>Je cherche votre position…</p></div></div>'; return {}; } el.innerHTML = html(v, ctx.esc); const pose = branche(el, v, ou => ctx.dit('itinéraire vers ' + ou)); return {
      geste(q, x) { if (q === 'dehors') return ctx.app.ouvre(lien(v)) ? { ok: true, dit: 'Je l’ouvre dans Google Maps{M}.' } : { ok: false, dit: 'Touchez « Ouvrir Google Maps »{M} : le navigateur a retenu la fenêtre.' };
        if (q !== 'zoom') return null; if (v.de) return { ok: false, dit: 'Un trajet se cadre tout seul{M}. Pincez la carte pour vous approcher.' }; const z = Math.max(3, Math.min(20, echelle(v) + 2 * Math.sign(x))); if (z === v.z) return { ok: false, dit: 'Je ne peux pas aller plus loin{M}.' }; v.z = z; pose(); return { ok: true, dit: '' }; },
      retire: () => el.querySelector('iframe')?.remove() }; } };
  return { MODES, cadre, lien, html, branche };
})();
