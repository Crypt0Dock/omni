// Service worker : l'app s'ouvre même hors ligne (coquille en cache).
// Les appels à l'API ne sont jamais mis en cache ici.
const CACHE = 'omni-v62';
// accueil/ (les trois accueils 3D) et anneau.js (Focus) : en cache avec la coquille, lus à la première ouverture seulement.
// scene3d.js (relief des pages), maison.js (maison connectée) et holo/ (l'assistant) : pareil.
// profil-v1.json n'est PAS dans la liste : seul un compte venant de la v1 le demande.
const SHELL = ['./', './index.html', './accueil/moteur.js', './accueil/revolution.js', './accueil/maree.js', './accueil/boreale.js', './accueil/revolution.webp', './accueil/maree.webp', './accueil/boreale.webp', './anneau.js', './scene3d.js', './maison.js', './holo/holo.css', './holo/presence.js', './holo/cerveau.js', './holo/atelier.js', './holo/outils.js', './holo/service.js', './holo/moi.js', './holo/oreille.js', './holo/page.js', './config.js', './manifest.webmanifest', './icons/icon-192.png', './icons/icon-180.png',
  './fonts/inter-latin-400-normal.woff2', './fonts/inter-latin-500-normal.woff2', './fonts/inter-latin-600-normal.woff2',
  './fonts/inter-tight-latin-300-normal.woff2', './fonts/inter-tight-latin-400-normal.woff2', './fonts/inter-tight-latin-500-normal.woff2',
  './fonts/michroma-latin-400-normal.woff2'];
self.addEventListener('install', e => { e.waitUntil(caches.open(CACHE).then(c => c.addAll(SHELL))); self.skipWaiting(); });
self.addEventListener('activate', e => { e.waitUntil(caches.keys().then(ks => Promise.all(ks.filter(k => k !== CACHE && k !== 'omni-voix' && k !== 'omni-reglages').map(k => caches.delete(k))))); self.clients.claim(); });
self.addEventListener('fetch', e => {
  const u = new URL(e.request.url);
  if (e.request.method !== 'GET' || u.origin !== location.origin) return;
  // la présentation et la page de confidentialité ne sont pas l'app : sans cette ligne, elles prendraient sa place dans le cache hors ligne
  if (/\/(?:decouvrir|confidentialite)\//.test(u.pathname)) return;
  // les voix sont rangées par la page elle-même, dans « omni-voix »
  if (u.pathname.includes('/voix/')) return;
  const nav = e.request.mode === 'navigate';
  // Réseau d'abord (toujours la dernière version), cache en secours.
  // Seules les réponses 200 complètes sont gardées (jamais une 404/5xx ni une 206), et une seule entrée pour la page.
  e.respondWith(fetch(e.request).then(r => {
    if (r.status === 200 && r.type === 'basic') {
      const copy = r.clone();
      e.waitUntil(caches.open(CACHE).then(c => c.put(nav ? './' : e.request, copy)).catch(() => {}));
    }
    return r;
  }).catch(() => caches.match(e.request, { ignoreSearch: nav })
    .then(r => r || (nav ? caches.match('./').then(x => x || caches.match('./index.html')) : Response.error()))));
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
    body, tag, renotify: Boolean(tag) && !muet, silent: muet, data, icon: 'icons/icon-192.png', badge: 'icons/icon-192.png',
    // alarme : reste affichée jusqu'à ce qu'on la touche, et vibre (là où c'est pris en charge)
    ...(d.alarm ? { requireInteraction: true, vibrate: [400, 200, 400, 200, 800] } : {}),
  });
}
self.addEventListener('notificationclick', e => {
  e.notification.close();
  const url = new URL(e.notification.data?.url || './', self.registration.scope).href;
  e.waitUntil(clients.matchAll({ type: 'window', includeUncontrolled: true }).then(cs => {
    for (const c of cs) if ('focus' in c) { c.navigate(url).catch(() => {}); return c.focus(); }
    return clients.openWindow(url);
  }));
});
