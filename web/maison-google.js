/* « OK GOOGLE, ALLUME LE PC FIXE » : relier Oryn à Google Home. Chargé au premier besoin par maison.js.
   Trois temps : préparer (l'identifiant et le secret naissent ici, le serveur ne garde que l'empreinte du secret), recopier dans la console de Google, donner un code à la page de liaison.
   window.OrynMaisonGoogle(app) → { ouvre() } ; app : { esc, dessin, toast, feuille, fermer, confirmer, api, base, simule, noms() → { pc, scene } } */
window.OrynMaisonGoogle = app => {
  'use strict';
  const { esc, toast } = app, CONSOLE = 'https://console.home.google.com/projects', ALPHA = 'abcdefghijkmnpqrstuvwxyz23456789'; let G = null, sec = null, code = null, tic = 0, S = null;
  const alea = n => [...crypto.getRandomValues(new Uint8Array(n))].map(x => ALPHA[x % 32]).join(''), hex = async t => [...new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(t)))].map(b => b.toString(16).padStart(2, '0')).join('');
  const champ = (nom, v) => `<div class="mg-c"><span><small>${nom}</small><code>${esc(v)}</code></span><button class="btn" data-copie="${esc(v)}" aria-label="Copier : ${nom}">Copier</button></div>`;
  const quand = t => new Date(t).toLocaleDateString('fr-FR', { day: 'numeric', month: 'long' }), n = () => app.noms();
  const phrases = () => { const { pc, scene } = n(); return `<ul class="mg-p">${[pc && `allume le ${pc}`, scene && `active ${scene}`, 'mets la chaîne 6 sur la télé', 'baisse le son de la télé', 'active Netflix sur la télé'].filter(Boolean).map(t => `<li>« Ok Google, ${esc(t)} »</li>`).join('')}</ul>`; };
  const leCode = () => code && code.fin > Date.now() ? `<div class="foy-code" aria-live="polite">${code.code.slice(0, 4)} ${code.code.slice(4)}</div><p class="dim mg-n">À taper dans la page qui s’ouvre depuis Google Home. Valable encore <span data-reste>${Math.ceil((code.fin - Date.now()) / 6e4)}</span> min, une seule fois.</p>` : '';
  const bCode = (pri = true) => `<button class="btn${pri ? ' pri' : ''} full" data-mg="code">${code ? 'Un autre code' : 'Obtenir un code'}</button>`;
  function corps() {
    if (G.relie) return `<p class="mg-n">Relié${G.depuis ? ` depuis le ${quand(G.depuis)}` : ''}. ${G.vu ? `Dernière demande de Google le ${quand(G.vu)}.` : ''}</p>${phrases()}<p class="dim mg-n">Une routine ajoutée ou renommée ? Dis « Ok Google, synchronise mes appareils ». « Éteins le PC » le met en veille : rien n’est perdu.</p>${leCode()}<div class="row mg-b"><button class="btn" data-mg="code">Nouveau code</button><button class="btn" data-mg="refaire">Refaire la préparation</button><button class="btn ghost" data-mg="delier">Délier</button></div>`;
    if (!G.pret) return `<p class="mg-n">Ton Google Home pourra commander ta télé, tes ordinateurs et tes routines :</p>${phrases()}<p class="dim mg-n">Google saura leurs noms, s’ils sont allumés, le volume, l’appli ouverte, et la liste de tes applis et de tes chaînes. Compte dix minutes, une seule fois, de préférence sur un ordinateur.</p><button class="btn pri full" data-mg="preparer">Préparer la liaison</button>`;
    return `<ol class="mg-e"><li><b>Crée un projet chez Google</b><p>Ouvre la console avec le compte de ton Google Home. Crée un projet nommé « Oryn », puis « Add cloud-to-cloud integration », « Next: Develop », « Next: Setup ».</p><a class="btn" href="${CONSOLE}" target="_blank" rel="noopener noreferrer">Ouvrir la console de Google</a></li>
      <li><b>Recopie ces valeurs</b>${sec ? `${champ('Integration name', 'Oryn')}${champ('OAuth Client ID', sec.id)}${champ('Client secret', sec.s)}${champ('Authorization URL', app.base + '/api/google/lier')}${champ('Token URL', app.base + '/api/google/jeton')}${champ('Cloud fulfillment URL', app.base + '/api/google/maison')}${champ('Scope', 'maison')}<p>Types d’appareils : TV, Switch et Scene. Icône : <a href="icons/google-144.png" download="oryn-144.png">télécharger l’image</a>. Puis « Save ». Garde cette feuille ouverte jusque-là : le secret ne sera plus affiché.</p>` : '<p>Déjà fait ? Passe à la suite. Sinon, refais la préparation : le secret ne s’affiche qu’une fois.</p><button class="btn" data-mg="preparer">Refaire la préparation</button>'}</li>
      <li><b>Relie-le dans l’app Google Home</b><p>Appareils, « Ajouter », puis les appareils compatibles avec Google Home. Choisis « [test] Oryn » et tape ce code :</p>${leCode()}${bCode()}</li></ol>`;
  }
  const beau = h => h.replace(/« /g, '«\u00a0').replace(/ (?=[»?!:;])/g, '\u00a0');   // un guillemet ne passe pas seul à la ligne
  const dessine = haut => { if (!S?.isConnected) return; S.innerHTML = beau(corps()); if (haut) for (let x = S; x && x !== document.body; x = x.parentElement) x.scrollTop = 0; };
  async function relis() { try { const x = await app.api('/api/maison/google'), bouge = !G || x.relie !== G.relie || x.pret !== G.pret; if (G && x.relie && !G.relie) { toast('Google Home est relié'); code = null; sec = null; } G = x; if (bouge) dessine(true); } catch { /* on garde ce qu'on sait */ } }
  async function prepare() { const id = 'oryn-' + alea(20), s = alea(40); await app.api('/api/maison/google', { method: 'PUT', body: { id, empreinte: await hex(s) } }); sec = { id, s }; code = null; G = { pret: true, relie: false, depuis: null, vu: null }; dessine(true); }
  const FAIT = {
    preparer: prepare,
    refaire: () => app.confirmer('Refaire la préparation ? La liaison actuelle sera coupée, et il faudra recopier les nouvelles valeurs dans la console de Google.', 'Refaire', async () => { try { await prepare(); ouvre(); } catch (e) { toast(app.errTx(e)); } }),
    delier: () => app.confirmer('Délier Google Home ? Il ne pourra plus commander ta maison. Retire aussi « Oryn » dans l’app Google Home.', 'Délier', async () => { try { await app.api('/api/maison/google', { method: 'DELETE' }); G = sec = code = null; toast('Google Home est délié'); } catch (e) { toast(app.errTx(e)); } }),
    code: async () => { code = await app.api('/api/maison/google/code', { method: 'POST', body: {} }); dessine(); },
  };
  async function ouvre() {
    if (app.demo) G = { pret: false, relie: false }; else { G = null; try { G = await app.api('/api/maison/google'); } catch (e) { return toast(app.errTx(e)); } }
    app.feuille('Google Home', '<div id="mgC"></div>', q => {
      S = q.querySelector('#mgC'); dessine(); clearInterval(tic); let k = 0;
      /* pendant que la personne est chez Google, la feuille guette la liaison */
      tic = setInterval(() => { if (!S.isConnected) { clearInterval(tic); sec = code = null; return; } const r = S.querySelector('[data-reste]'); if (r) { if (code.fin > Date.now()) r.textContent = Math.ceil((code.fin - Date.now()) / 6e4); else { code = null; dessine(); } } if (++k % 3 === 0 && G.pret && !G.relie && !document.hidden && !app.demo) relis(); }, 2000);
      S.onclick = async e => {
        const c = e.target.closest('[data-copie]'); if (c) { try { await navigator.clipboard.writeText(c.dataset.copie); c.textContent = 'Copié'; setTimeout(() => { c.textContent = 'Copier'; }, 1600); } catch { getSelection().selectAllChildren(c.parentNode.querySelector('code')); toast('Copie le texte sélectionné'); } return; }
        const b = e.target.closest('[data-mg]'); if (!b) return; if (app.demo) return toast('Mode démo'); b.disabled = true; try { await FAIT[b.dataset.mg](); } catch (x) { toast(x.code === 'google_pas_pret' ? 'Prépare d’abord la liaison.' : app.errTx(x)); } b.disabled = false;
      };
    });
  }
  return { ouvre };
};
