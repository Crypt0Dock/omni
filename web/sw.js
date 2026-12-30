// Service worker : l'app s'ouvre même hors ligne (coquille en cache).
// Les appels à l'API ne sont jamais mis en cache ici.
const CACHE = 'omni-v85';
// COQUILLE : sans elle, Oryn ne s'ouvre pas. SUITE : le reste, rangé au mieux ; un fichier manquant n'empêche pas la mise à jour.
// profil-v1.json n'est PAS dans les listes : seul un compte venant de la v1 le demande.
const COQUILLE = ['./', './config.js', './manifest.webmanifest', './accueil/moteur.js', './accueil/revolution.js',
  './fonts/inter-latin-400-normal.woff2', './fonts/inter-latin-500-normal.woff2', './fonts/inter-latin-600-normal.woff2',
  './fonts/inter-tight-latin-300-normal.woff2', './fonts/inter-tight-latin-400-normal.woff2', './fonts/inter-tight-latin-500-normal.woff2', './fonts/inter-tight-latin-600-normal.woff2',
  './fonts/michroma-latin-400-normal.woff2'];
const SUITE = ['./icons/icon-192.webp', './accueil/maree.js', './accueil/boreale.js', './accueil/revolution.webp', './accueil/maree.webp', './accueil/boreale.webp', './anneau.js', './scene3d.js', './maison.js', './maison-atelier.js', './maison-enceinte.js', './maison-google.js',
  './holo/holo.css', './holo/fenetres.css', './holo/fenetres.js', './holo/projection.js', './holo/lettres.js', './holo/trait.js', './holo/carte.js', './holo/web.js', './holo/gestes.js', './holo/foyer.js', './holo/lecon.js', './holo/revise.js', './holo/quiz.js', './holo/pieces.js', './holo/mentor.css', './holo/idees.js', './holo/cerveau.js', './holo/atelier.js', './holo/outils.js', './holo/images.js', './holo/objets.js', './holo/objets.css', './holo/ar3d.js', './holo/objet3d.js', './holo/objets-cat.js', './objets/cat.json', './holo/plan3d.js', './holo/plans.json?v=75', './holo/service.js', './holo/moi.js', './holo/oreille.js', './holo/page.js'];
const RACINE = new URL('./', self.registration.scope).pathname, AILLEURS = /\/(?:decouvrir|confidentialite)\//;
// « no-cache » : le navigateur vérifie chaque fichier auprès du site au lieu de reprendre une copie qu'il croit encore bonne
const neuf = u => new Request(u, { cache: 'no-cache' });
self.addEventListener('install', e => { e.waitUntil(caches.open(CACHE).then(async c => { await c.addAll(COQUILLE.map(neuf)); await Promise.allSettled(SUITE.map(u => c.add(neuf(u)))); })); self.skipWaiting(); });
// on n'efface que nos anciennes versions : les voix, le silence et tout autre cache de cette adresse restent
self.addEventListener('activate', e => { e.waitUntil(caches.keys().then(ks => Promise.all(ks.filter(k => k !== CACHE && /^omni-v\d+$/.test(k)).map(k => caches.delete(k))))); self.clients.claim(); });

// Réseau d'abord (toujours la dernière version), copie gardée en secours : tout de suite sans réseau, au bout de 2,5 s s'il ne répond pas
// (tunnel, Wi-Fi qui ne mène nulle part). Après un tel silence, la copie sert directement pendant 15 s, le temps qu'il revienne.
const PATIENCE = 2500, REPIT = 15000; let muet = 0;
async function sert(e, page) {
  const garde = async () => (await caches.open(CACHE)).match(page ? './' : e.request);
  const reseau = fetch(e.request).then(r => {
    muet = 0;
    // seules les réponses complètes sont gardées (jamais une 404/5xx ni une 206) ; à la place de l'app, seulement une page
    if (r.status === 200 && r.type === 'basic' && (!page || /^text\/html/.test(r.headers.get('content-type') || ''))) { const copie = r.clone(); e.waitUntil(caches.open(CACHE).then(c => c.put(page ? './' : e.request, copie)).catch(() => {})); }
    return r;
  });
  reseau.catch(() => {});
  if (Date.now() < muet) { const g = await garde(); if (g) return g; }
  let mn; const delai = new Promise(ok => { mn = setTimeout(ok, PATIENCE); });
  try { const r = await Promise.race([reseau, delai]); if (r) return r.status >= 500 && await garde() || r; }
  catch (_) { return await garde() || Response.error(); }
  finally { clearTimeout(mn); }
  const g = await garde(); if (!g) return reseau; muet = Date.now() + REPIT; return g;
}
self.addEventListener('fetch', e => {
  const u = new URL(e.request.url);
  if (e.request.method !== 'GET' || u.origin !== location.origin) return;
  // la présentation et la page de confidentialité ne sont pas l'app ; les voix sont rangées par la page elle-même, dans « omni-voix »
  if (AILLEURS.test(u.pathname) || u.pathname.includes('/voix/')) return;
  const nav = e.request.mode === 'navigate', page = nav && (u.pathname === RACINE || u.pathname === RACINE + 'index.html');
  if (nav && !page) return; // une image ouverte seule, une adresse fausse : le navigateur s'en charge
  e.respondWith(sert(e, page));
});

// Notifications envoyées par le Worker (Web Push chiffré, RFC 8291)
self.addEventListener('push', e => {
  let d = {};
  try { d = e.data ? e.data.json() : {}; } catch (_) { d = { body: e.data ? e.data.text() : '' }; }
  e.waitUntil(affiche(d));
});
// Silence choisi sur cet appareil (écrit par la page dans « omni-reglages ») : heures calmes ou Focus en cours.
async function enSilence() {
  try {
    const r = await (await caches.open('omni-reglages')).match('./silence'); if (!r) return false;
    const s = await r.json(), n = new Date(), m = n.getHours() * 60 + n.getMinutes(), x = v => +v.slice(0, 2) * 60 + +v.slice(3), a = x(s.a), b = x(s.b);
    return Boolean((s.focus && s.fin > Date.now()) || (s.on && (a <= b ? m >= a && m < b : m >= a || m < b)));
  } catch (_) { return false; }
}
async function affiche(d) {
  let title = d.title || 'Oryn', body = d.body || '', tag = d.tag, data = { url: d.url || './' };
  // Mails : une seule notification pour toute la source. Un mail seul s'ouvre directement ; plusieurs ouvrent la liste.
  const id = /^mail-([\w-]{4,64})$/.exec(d.tag || '');
  if (id) {
    const deja = (await self.registration.getNotifications({ tag: 'mails' }))[0], L = (deja?.data?.L || []).filter(x => x.id !== id[1]);
    L.unshift({ id: id[1], t: title, b: body });
    tag = 'mails'; data = { url: L.length > 1 ? './#mails' : './#mails?m=' + id[1], L: L.slice(0, 10) };
    if (L.length > 1) { title = L.length + ' mails importants'; body = L.slice(0, 3).map(x => x.t + ' : ' + x.b).join('\n'); }
  }
  const muet = !d.alarm && await enSilence();
  return self.registration.showNotification(title, {
    body, tag, renotify: Boolean(tag) && !muet, silent: muet, data, icon: 'icons/icon-192.webp', badge: 'icons/icon-192.webp',
    // alarme : reste affichée jusqu'à ce qu'on la touche, et vibre (là où c'est pris en charge)
    ...(d.alarm ? { requireInteraction: true, vibrate: [400, 200, 400, 200, 800] } : {}),
  });
}
self.addEventListener('notificationclick', e => {
  e.notification.close();
  const S = self.registration.scope; let url = new URL(e.notification.data?.url || './', S).href; if (!url.startsWith(S)) url = S;
  e.waitUntil(clients.matchAll({ type: 'window', includeUncontrolled: true }).then(cs => {
    // une fenêtre de l'app, pas la page de présentation ouverte à côté
    for (const c of cs) if ('focus' in c && c.url.startsWith(S) && !AILLEURS.test(new URL(c.url).pathname)) { c.navigate(url).catch(() => {}); return c.focus(); }
    return clients.openWindow(url);
  }));
});
