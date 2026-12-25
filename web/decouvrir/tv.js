/* Autorise la TV à lire la journée. L'adresse contient l'empreinte (SHA-256) du jeton de la TV, jamais le jeton lui-même.
   Face ID ou la clé ne servent qu'à cette action : la session ouverte ici est refermée aussitôt, rien n'est gardé sur l'appareil. */
(() => {
  'use strict';
  const $ = id => document.getElementById(id), API = window.OMNI_API || '', m = /^#([\w-]{43})$/.exec(location.hash);
  const oct = s => Uint8Array.from(atob(s.replace(/-/g, '+').replace(/_/g, '/')), c => c.charCodeAt(0)), b64 = b => btoa(String.fromCharCode(...new Uint8Array(b))).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
  const hex = m ? [...oct(m[1])].map(x => x.toString(16).padStart(2, '0')).join('') : '';
  let parCle = false;
  const dit = t => { $('etat').textContent = t; };
  const MOTS = { unauthorized: 'Clé refusée.', no_passkey: 'Face ID n’est pas encore activé dans Oryn : utilise ta clé d’accès.', reseau: 'Serveur injoignable. Vérifie ta connexion.', NotAllowedError: 'Face ID annulé.' };
  async function api(chemin, methode, corps, jeton) {
    let r; try { r = await fetch(API + chemin, { method: methode, headers: { ...(jeton ? { Authorization: 'Bearer ' + jeton } : {}), ...(corps ? { 'Content-Type': 'application/json' } : {}) }, body: corps ? JSON.stringify(corps) : undefined, cache: 'no-store' }); } catch { throw Error('reseau'); }
    const j = await r.json().catch(() => ({})); if (!r.ok) throw Error(j.error || 'erreur'); return j;
  }
  async function entrer() {
    if (parCle) { const c = $('cle').value.trim(); if (!c) throw Error('unauthorized'); return c; }
    const o = await api('/api/passkey/login/options', 'POST', {});
    const a = await navigator.credentials.get({ publicKey: { ...o, challenge: oct(o.challenge), allowCredentials: (o.allowCredentials || []).map(c => ({ ...c, id: oct(c.id) })) } }), r = a.response;
    return (await api('/api/passkey/login', 'POST', { id: a.id, clientDataJSON: b64(r.clientDataJSON), authenticatorData: b64(r.authenticatorData), signature: b64(r.signature) })).token;
  }
  function mode(cle) { parCle = cle; $('parCle').hidden = !cle; $('oui').textContent = (m ? 'Autoriser' : 'Retirer l’accès') + (cle ? '' : ' avec Face ID'); $('autre').textContent = cle ? 'Utiliser Face ID' : 'Utiliser ma clé d’accès'; if (cle) $('cle').focus(); }
  async function agir() {
    $('oui').disabled = true; dit('Vérification…'); let j = '';
    try {
      j = await entrer(); await api('/api/tv/acces', m ? 'PUT' : 'DELETE', m ? { empreinte: hex } : null, j);
      $('titre').textContent = m ? 'C’est fait' : 'Accès retiré'; for (const id of ['lier', 'sans', 'parCle', 'oui', 'autre']) $(id).hidden = true; dit(m ? 'Ta TV affichera ta journée d’ici une minute.' : 'La TV ne peut plus rien lire.'); history.replaceState(null, '', location.pathname);
    } catch (e) { dit(MOTS[e.message] || MOTS[e.name] || 'Ça n’a pas marché (' + e.message + ').'); if (e.message === 'no_passkey') mode(true); }
    finally { if (j.startsWith('s.')) api('/api/session', 'DELETE', null, j).catch(() => {}); $('cle').value = ''; $('oui').disabled = false; }
  }
  if (window.top !== window.self) { document.body.textContent = ''; return; }   // jamais dans le cadre d'un autre site
  if (m) { $('lier').hidden = false; $('code').textContent = hex.slice(0, 3).toUpperCase() + ' ' + hex.slice(3, 6).toUpperCase(); } else { $('titre').textContent = 'Ma TV'; $('sans').hidden = false; }
  mode(false); if (!API) { $('oui').disabled = true; dit('Adresse du serveur absente.'); }
  $('oui').onclick = agir; $('autre').onclick = () => { dit(''); mode(!parCle); }; $('cle').onkeydown = e => { if (e.key === 'Enter') agir(); }; window.addEventListener('hashchange', () => location.reload());
})();
