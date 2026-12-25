/* LE STOCKAGE DE L'APP : notes, tâches, documents, réglages, mesures de santé. Un seul objet (Durable Object, SQLite), donc une seule vérité.
   Avant, chaque liste était une valeur KV relue puis réécrite en entier. KV peut rendre une valeur vieille d'une minute : deux écritures proches
   pouvaient s'effacer l'une l'autre. Ici, une ligne par élément, et une lecture voit toujours la dernière écriture.
   KV garde une copie (« list:<nom> », « sante:days »), refaite 20 s après une écriture : le widget et la TV s'en servent si l'objet ne répond pas,
   et une version plus ancienne du serveur y retrouve tout. À la première utilisation, les listes KV sont reprises, puis gardées telles quelles sous « avant:… ».
     GET /tout             les quatre listes          GET /liste?l=        une liste            GET /sante     les mesures, par jour
     POST /ecrit {l,id,item}   POST /efface {l,id}    POST /sante {jours}  ajoute des mesures
     POST /cle {n}         une clé au hasard, créée une fois, jamais montrée à l'app       POST /unique {c}   vrai la première fois seulement (dix minutes) */
export const LISTES = ['notes', 'tasks', 'docs', 'prefs'];
const J = (o, status = 200) => new Response(typeof o === 'string' ? o : JSON.stringify(o), { status, headers: { 'Content-Type': 'application/json; charset=utf-8' } });
const COPIE = 20e3, MAX_LISTE = 20e6, KV = { sante: 'sante:days', ...Object.fromEntries(LISTES.map(l => [l, 'list:' + l])) };

export class Listes {
  constructor(ctx, env) {
    this.ctx = ctx; this.env = env; this.sql = ctx.storage.sql;
    this.sql.exec('CREATE TABLE IF NOT EXISTS e (l TEXT NOT NULL, id TEXT NOT NULL, v TEXT NOT NULL, PRIMARY KEY (l, id))');
    this.sql.exec('CREATE TABLE IF NOT EXISTS m (k TEXT PRIMARY KEY, v TEXT NOT NULL)');
  }
  lit(k) { return this.sql.exec('SELECT v FROM m WHERE k = ?', k).toArray()[0]?.v; }
  pose(k, v) { this.sql.exec('INSERT INTO m (k, v) VALUES (?, ?) ON CONFLICT (k) DO UPDATE SET v = excluded.v', k, v); }

  /* Une seule reprise depuis KV, même si dix demandes arrivent ensemble. En cas de panne : rien n'est marqué, la demande suivante réessaie. */
  pret() { return this.reprise ??= this.reprend().catch(e => { this.reprise = null; throw e; }); }
  async reprend() {
    if (this.lit('repris')) return;
    const noms = [...LISTES, 'sante'], T = await Promise.all(noms.map(n => this.env.OMNI.get(KV[n])));
    await Promise.all(noms.map((n, i) => T[i] == null ? null : this.env.OMNI.put('avant:' + KV[n], T[i])));
    this.ctx.storage.transactionSync(() => {
      noms.forEach((n, i) => {
        if (T[i] == null) return; const v = JSON.parse(T[i]);
        if (n === 'sante') { if (v && typeof v === 'object') this.pose('sante', T[i]); return; }
        for (const x of Array.isArray(v) ? v : []) if (typeof x?.id === 'string') this.sql.exec('INSERT OR REPLACE INTO e (l, id, v) VALUES (?, ?, ?)', n, x.id, JSON.stringify(x));
      });
      this.pose('repris', String(Date.now()));
    });
  }
  liste(l) { return '[' + this.sql.exec('SELECT v FROM e WHERE l = ? ORDER BY rowid', l).toArray().map(x => x.v).join(',') + ']'; }
  async copie(n) { this.pose('sale:' + n, '1'); if (await this.ctx.storage.getAlarm() == null) await this.ctx.storage.setAlarm(Date.now() + COPIE); }
  async alarm() {
    await this.pret(); let rate;
    for (const n of [...LISTES, 'sante']) {
      if (!this.lit('sale:' + n)) continue; const v = n === 'sante' ? this.lit('sante') : this.liste(n); this.sql.exec('DELETE FROM m WHERE k = ?', 'sale:' + n);
      try { await this.env.OMNI.put(KV[n], v); } catch (e) { this.pose('sale:' + n, '1'); rate = e; }
    }
    if (rate) throw rate; // Cloudflare relance l'alarme, de plus en plus espacée
  }

  async fetch(req) {
    const u = new URL(req.url), p = u.pathname, b = req.method === 'POST' ? await req.json() : {};
    if (p === '/cle') { let v = this.lit('cle:' + b.n); if (!v) this.pose('cle:' + b.n, v = btoa(String.fromCharCode(...crypto.getRandomValues(new Uint8Array(32))))); return J({ v }); }
    if (p === '/unique') { const t = Date.now(); this.sql.exec("DELETE FROM m WHERE k LIKE 'vu:%' AND CAST(v AS INTEGER) < ?", t); if (this.lit('vu:' + b.c)) return J({ neuf: false }); this.pose('vu:' + b.c, String(t + 6e5)); return J({ neuf: true }); }
    await this.pret();
    if (p === '/tout') return J('{' + LISTES.map(l => `"${l}":${this.liste(l)}`).join(',') + '}');
    if (p === '/liste') return J(this.liste(u.searchParams.get('l')));
    if (p === '/ecrit') {
      const v = { ...b.item, id: b.id, updated: Date.now() }, t = JSON.stringify(v), plein = this.sql.exec('SELECT COALESCE(SUM(LENGTH(v)), 0) AS n FROM e WHERE l = ? AND id <> ?', b.l, b.id).toArray()[0].n;
      if (plein + t.length > MAX_LISTE) return J({ error: 'list_too_large' }, 413);
      this.sql.exec('INSERT INTO e (l, id, v) VALUES (?, ?, ?) ON CONFLICT (l, id) DO UPDATE SET v = excluded.v', b.l, b.id, t); await this.copie(b.l); return J(t);
    }
    if (p === '/efface') { this.sql.exec('DELETE FROM e WHERE l = ? AND id = ?', b.l, b.id); await this.copie(b.l); return J({ ok: true }); }
    if (p === '/sante') {
      const D = JSON.parse(this.lit('sante') || '{}'); if (req.method === 'GET') return J(D);
      for (const [d, v] of Object.entries(b.jours)) D[d] = { ...D[d], ...v, at: Date.now() };
      for (const d of Object.keys(D).sort().slice(0, -120)) delete D[d];
      this.pose('sante', JSON.stringify(D)); await this.copie('sante'); return J({ ok: true });
    }
    return J({ error: 'not_found' }, 404);
  }
}

/* Côté serveur : une demande à l'objet. Une panne remonte, elle n'est jamais prise pour une liste vide. */
export async function stock(env, chemin, corps) {
  const r = await env.LISTES.get(env.LISTES.idFromName('moi')).fetch('https://listes/' + chemin, corps === undefined ? undefined : { method: 'POST', body: JSON.stringify(corps) });
  if (!r.ok && r.status !== 413) throw new Error('stockage ' + r.status); return r;
}
const cles = {};
export async function cleServeur(env, n) { return cles[n] ??= Uint8Array.from(atob((await (await stock(env, 'cle', { n })).json()).v), c => c.charCodeAt(0)); }
export const premiereFois = async (env, c) => (await (await stock(env, 'unique', { c })).json()).neuf === true;
