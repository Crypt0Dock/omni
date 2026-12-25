/* Le service worker, joué hors du navigateur : ouverture sans réseau ou avec un réseau muet, ce qui entre dans la copie gardée, le ménage, les notifications.
   node tests/sw.mjs */
import fs from 'node:fs';
import vm from 'node:vm';
import assert from 'node:assert/strict';

const SITE = 'https://exemple.test', S = SITE + '/omni/', source = fs.readFileSync(new URL('../web/sw.js', import.meta.url), 'utf8');
let n = 0; const test = async (nom, f) => { try { await f(); n++; console.log('ok    ' + nom); } catch (e) { console.log('ÉCHEC ' + nom + ' : ' + e.message); process.exitCode = 1; } };

/* un navigateur réduit à ce que sw.js utilise ; « reseau(url, requête) » rend une réponse, une erreur, ou ne répond jamais */
function monde(reseau) {
  const C = new Map(), abs = u => new URL(typeof u === 'string' ? u : u.url, S).href, ecoute = {}, demandes = [], ouvertes = [];
  const rep = (corps, o = {}) => { const r = new Response(corps, { status: o.status || 200, headers: { 'content-type': o.type || 'text/html; charset=utf-8' } }); Object.defineProperty(r, 'type', { value: 'basic' }); const cl = r.clone.bind(r); r.clone = () => { const x = cl(); Object.defineProperty(x, 'type', { value: 'basic' }); return x; }; return r; };
  class Req { constructor(u, o = {}) { this.url = abs(u); this.cache = o.cache; this.method = o.method || 'GET'; this.mode = o.mode || 'no-cors'; } }
  const va = async r => { demandes.push(r); return reseau(abs(r), r, rep); };
  const cache = nom => { if (!C.has(nom)) C.set(nom, new Map()); const m = C.get(nom); return { match: async r => m.get(abs(r))?.clone(), put: async (r, x) => { m.set(abs(r), x); }, add: async r => { const x = await va(r); if (!x.ok) throw Error('add'); m.set(abs(r), x); }, addAll: async L => { for (const r of L) { const x = await va(r); if (!x.ok) throw Error('addAll ' + abs(r)); m.set(abs(r), x); } } }; };
  const g = { URL, Response, Request: Req, Promise, Date, setTimeout, clearTimeout, console, location: new URL(S + 'sw.js'), fetch: va, caches: { open: async k => cache(k), keys: async () => [...C.keys()], delete: async k => C.delete(k) },
    clients: { liste: [], matchAll: async () => g.clients.liste, openWindow: async u => { ouvertes.push(u); }, claim() {} }, registration: { scope: S, getNotifications: async () => [], showNotification: async (t, o) => { ouvertes.push([t, o]); } }, addEventListener: (k, f) => { ecoute[k] = f; }, skipWaiting() {} };
  g.self = g; vm.createContext(g); vm.runInContext(source + '\n;self.__ = { CACHE, COQUILLE, SUITE };', g);
  const lance = async (k, o = {}) => { const att = []; let r; ecoute[k]({ waitUntil: p => att.push(p), respondWith: p => { r = p; }, ...o }); const x = r && await r; await Promise.all(att); return x; };
  return { g, C, demandes, ouvertes, rep, cache, lance, ouvre: (u, mode = 'navigate') => lance('fetch', { request: new Req(u, { mode }) }) };
}
const jamais = () => new Promise(() => {});

await test('chaque fichier annoncé existe, et rien n’est rangé deux fois', () => {
  const { g } = monde(), L = [...g.__.COQUILLE, ...g.__.SUITE]; assert.equal(new Set(L).size, L.length);
  for (const f of L) if (!['./', './config.js'].includes(f)) assert.ok(fs.existsSync(new URL('../web/' + f, import.meta.url)), f + ' manque');
  const html = fs.readFileSync(new URL('../web/index.html', import.meta.url), 'utf8'); for (const f of html.matchAll(/url\((fonts\/[^)]+)\)/g)) assert.ok(L.includes('./' + f[1]), f[1] + ' : police utilisée mais pas gardée');
});
await test('installation : fichiers relus sur le site ; une scène absente ne bloque pas, la coquille si', async () => {
  const m = monde((u, r, rep) => rep('x', { status: u.endsWith('boreale.js') ? 404 : 200 })); await m.lance('install'); const c = m.C.get(m.g.__.CACHE);
  assert.ok(c.has(S) && c.has(S + 'holo/page.js') && !c.has(S + 'accueil/boreale.js')); assert.ok(m.demandes.every(r => r.cache === 'no-cache'));
  const k = monde((u, r, rep) => rep('x', { status: u.endsWith('moteur.js') ? 500 : 200 })); await assert.rejects(k.lance('install'));
});
await test('ménage : seules nos anciennes versions partent', async () => {
  const m = monde(); for (const k of ['omni-v12', 'omni-voix', 'omni-reglages', 'autre-app', m.g.__.CACHE]) m.cache(k); await m.lance('activate'); assert.deepEqual([...m.C.keys()].sort(), ['autre-app', 'omni-reglages', 'omni-voix', m.g.__.CACHE].sort());
});
await test('avec du réseau : la dernière version, et sa copie gardée', async () => {
  const m = monde((u, r, rep) => rep('neuve')); m.cache(m.g.__.CACHE).put('./', m.rep('ancienne')); assert.equal(await (await m.ouvre(S + '?demo')).text(), 'neuve'); assert.equal(await m.C.get(m.g.__.CACHE).get(S).clone().text(), 'neuve');
});
await test('sans réseau, ou site en panne : la copie gardée', async () => {
  for (const reseau of [async () => { throw TypeError('hors ligne'); }, (u, r, rep) => rep('panne', { status: 503 })]) { const m = monde(reseau); m.cache(m.g.__.CACHE).put('./', m.rep('gardée')); assert.equal(await (await m.ouvre(S)).text(), 'gardée'); assert.equal(await m.C.get(m.g.__.CACHE).get(S).clone().text(), 'gardée', 'une panne ne remplace pas la copie'); }
});
await test('réseau muet : 2,5 s puis la copie, et tout de suite pour les fichiers suivants', async () => {
  const m = monde(jamais), c = m.cache(m.g.__.CACHE); c.put('./', m.rep('gardée')); c.put('anneau.js', m.rep('code', { type: 'text/javascript' })); let t = Date.now(); assert.equal(await (await m.ouvre(S)).text(), 'gardée'); const d = Date.now() - t; assert.ok(d > 2300 && d < 3500, d + ' ms');
  t = Date.now(); assert.equal(await (await m.ouvre(S + 'anneau.js', 'no-cors')).text(), 'code'); assert.ok(Date.now() - t < 200, 'pas une seconde attente');
});
await test('seule l’app prend la place de l’app', async () => {
  const m = monde((u, r, rep) => rep('image', { type: 'image/webp' })), c = m.cache(m.g.__.CACHE); c.put('./', m.rep('app'));
  for (const u of ['decouvrir/', 'confidentialite/', 'accueil/maree.webp', 'nulle-part', 'voix/lea.bin']) assert.equal(await m.ouvre(S + u), undefined, u + ' : laissé au navigateur'); assert.equal(await m.ouvre('https://ailleurs.test/'), undefined);
  await m.ouvre(S); assert.equal(await m.C.get(m.g.__.CACHE).get(S).clone().text(), 'app', 'une réponse qui n’est pas une page n’est pas gardée comme page');
});
await test('notification touchée : la fenêtre de l’app, jamais une autre adresse', async () => {
  const m = monde(), vu = [], f = (url, k) => ({ url, navigate: async u => { vu.push([k, u]); }, focus: async () => {} }), touche = url => m.lance('notificationclick', { notification: { close() {}, data: { url } } });
  m.g.clients.liste = [f(S + 'decouvrir/', 'vitrine'), f(SITE + '/autre/', 'autre'), f(S + '#agenda', 'app')]; await touche('./#mails'); assert.deepEqual(vu, [['app', S + '#mails']]);
  m.g.clients.liste = []; await touche('https://piege.test/'); assert.equal(m.ouvertes.at(-1), S);
});
console.log(n + ' réussis');
