// Ce que Cloudflare fournit au serveur, en faux mais fidèle : KV en mémoire, Durable Object avec un vrai SQLite (celui de Node). Partagé par tests/*.mjs.
import { webcrypto as W } from 'node:crypto';
import { DatabaseSync } from 'node:sqlite';
W.subtle.timingSafeEqual = (a, b) => { const x = new Uint8Array(a), y = new Uint8Array(b); if (x.length !== y.length) throw Error('longueurs'); return x.every((v, i) => v === y[i]); };
/* retard : une lecture rend la valeur d'avant la dernière écriture, comme KV peut le faire pendant une minute */
export function kv(KV = {}, ecrits = []) {
  let vieux = {}, lent = false; const o = { KV, ecrits, get retard() { return lent; }, set retard(v) { lent = v; vieux = {}; },
    get: async (k, t) => { const v = lent && k in vieux ? vieux[k] : KV[k]; return v == null ? null : t === 'json' || t?.type === 'json' ? JSON.parse(v) : v; },
    put: async (k, v) => { ecrits.push(k); vieux[k] = KV[k]; KV[k] = v; }, delete: async k => { ecrits.push('-' + k); vieux[k] = KV[k]; delete KV[k]; },
    list: async ({ prefix = '' } = {}) => ({ keys: Object.keys(KV).filter(k => k.startsWith(prefix)).map(name => ({ name })), list_complete: true }) };
  return o;
}
/* Un Durable Object : une base par nom, une alarme qu'on déclenche à la main */
export function objet(Classe, env) {
  const T = {}, fais = n => T[n] ??= (() => {
    const db = new DatabaseSync(':memory:'), m = new Map(), etat = { alarme: null };
    const storage = { sql: { exec: (q, ...p) => { const s = db.prepare(q), L = /^\s*select/i.test(q) ? s.all(...p) : (s.run(...p), []); return { toArray: () => L }; } },
      transactionSync: f => { db.exec('BEGIN'); try { const r = f(); db.exec('COMMIT'); return r; } catch (e) { db.exec('ROLLBACK'); throw e; } },
      getAlarm: async () => etat.alarme, setAlarm: async t => { etat.alarme = t; }, get: async k => m.get(k), put: async (k, v) => { m.set(k, v); }, delete: async k => { m.delete(k); }, deleteAll: async () => m.clear() };
    const x = new Classe({ storage }, env); return { x, etat, sonne: async () => { if (etat.alarme == null) return false; etat.alarme = null; await x.alarm(); return true; } };
  })();
  return { idFromName: n => n, get: n => ({ fetch: (u, i) => fais(n).x.fetch(new Request(u, i)) }), fais };
}
export const compteur = () => { let n = 0, r = 0; return { dit: (k, v) => { n++; if (!v) { r++; console.log('RATÉ :', k); } }, fin: () => { console.log(`${n - r}/${n} vérifications réussies`); process.exit(r ? 1 : 0); } }; };
export const jeton = l => l + '.' + Buffer.from(W.getRandomValues(new Uint8Array(32))).toString('base64url');
export const empreinte = async t => Buffer.from(await W.subtle.digest('SHA-256', new TextEncoder().encode(t))).toString('hex');
