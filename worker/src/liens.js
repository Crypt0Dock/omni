/* Les services reliés depuis l'app (Holo › Mise en service). Tout passe derrière la clé d'accès.
     gemini   le moteur de l'assistant (voir ia.js)          jules    l'agent de Google qui modifie le code et ouvre une proposition sur GitHub
     github   lancer un workflow, mettre en ligne            todoist  les tâches
     GET    /api/liens                 ce qui est relié (jamais un jeton)
     PUT    /api/liens/:nom {jeton}    vérifie le jeton auprès du service, puis le range chiffré
     DELETE /api/liens/:nom            l'oublie
     GET    /api/dev/workflows?depot=  POST /api/dev/lancer {depot, workflow}  GET /api/dev/execution?depot=&id=
     GET    /api/atelier/vm            les modifications confiées à la machine de la personne   POST /api/atelier/vm {ordre, id, texte, direct, gouts, sha}
     GET    /api/atelier               les travaux de Jules   POST /api/atelier {depot, demande}   GET /api/atelier/depots   GET /api/atelier/:id
     POST   /api/atelier/:id/message   GET /api/atelier/pr?depot=&pr=   POST /api/atelier/publier {depot, pr, action}
     GET    /api/todoist[?q=]          POST /api/todoist {texte, jour?, instant?}   POST /api/todoist/:id/(close|reopen)   DELETE /api/todoist/:id
   Le jeton est chiffré (AES-GCM) avec une clé tirée d'OMNI_KEY : lire le stockage KV ne suffit pas pour s'en servir. */
import { pontEtat, atelierListe, atelierOrdre } from './pont.js';
const enc = new TextEncoder(), dec = new TextDecoder(), b64 = u => btoa(String.fromCharCode(...u)), un64 = s => Uint8Array.from(atob(s), c => c.charCodeAt(0));
const NOMS = ['gemini', 'jules', 'github', 'todoist'], JU = 'https://jules.googleapis.com/v1alpha', GM = 'https://generativelanguage.googleapis.com/v1beta', GH = 'https://api.github.com', TD = 'https://api.todoist.com/api/v1', DEPOT = /^[A-Za-z0-9][A-Za-z0-9-]{0,38}\/[A-Za-z0-9._-]{1,100}$/;

async function cleDe(env, nom) { const k = await crypto.subtle.importKey('raw', enc.encode(env.OMNI_KEY), 'HKDF', false, ['deriveKey']); return crypto.subtle.deriveKey({ name: 'HKDF', hash: 'SHA-256', salt: enc.encode('oryn-liens-v1'), info: enc.encode(nom) }, k, { name: 'AES-GCM', length: 256 }, false, ['encrypt', 'decrypt']); }
async function range(env, nom, jeton, plus) { const iv = crypto.getRandomValues(new Uint8Array(12)), c = new Uint8Array(await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, await cleDe(env, nom), enc.encode(jeton))); await env.OMNI.put('lien:' + nom, JSON.stringify({ iv: b64(iv), c: b64(c), at: Date.now(), ...plus })); }

/* Le jeton d'un service, ou null. « perdu » : la clé d'accès a changé depuis, il faut le saisir de nouveau. */
export async function jetonLien(env, nom) { const x = await env.OMNI.get('lien:' + nom, { type: 'json' }); if (!x) return null; try { return dec.decode(await crypto.subtle.decrypt({ name: 'AES-GCM', iv: un64(x.iv) }, await cleDe(env, nom), un64(x.c))); } catch (e) { return undefined; } }

/* ---------- Jules : une demande, un travail, une proposition (pull request) ---------- */
const ETATS = { QUEUED: 'attente', PLANNING: 'plan', AWAITING_PLAN_APPROVAL: 'accord', AWAITING_USER_FEEDBACK: 'question', IN_PROGRESS: 'code', PAUSED: 'pause', FAILED: 'echec', COMPLETED: 'fini' }, FINIS = ['fini', 'echec'];
const court = (s, n) => String(s ?? '').slice(0, n);
export function travail(s) { const pr = (s.outputs || []).map(o => o.pullRequest).find(Boolean), m = /^https:\/\/github\.com\/([^/]+\/[^/]+)\/pull\/(\d+)$/.exec(pr?.url || ''); return { id: court(s.id || String(s.name || '').split('/').pop(), 60), titre: court(s.title || s.prompt, 120), etat: ETATS[s.state] || 'attente', url: /^https:\/\/jules\.google(?:\.com)?\//.test(s.url || '') ? s.url : null, depot: court(String(s.sourceContext?.source || '').replace(/^sources\/github\//, ''), 140), at: s.createTime || null, maj: s.updateTime || null, pr: m ? { n: +m[2], depot: m[1], url: pr.url, titre: court(pr.title, 160), texte: court(pr.description, 1500) } : null }; }
/* Toutes les cinq minutes : prévient quand le travail demandé depuis l'app est fini, bloqué, ou attend une réponse */
export async function atelierVeille(env, pousse) {
  const v = await env.OMNI.get('atelier:suivi', { type: 'json' }); if (!v) return; const j = await jetonLien(env, 'jules'); if (!j || Date.now() - v.at > 2 * 864e5) return env.OMNI.delete('atelier:suivi');
  const r = await fetch(`${JU}/sessions/${v.id}`, { headers: { 'X-Goog-Api-Key': j }, signal: AbortSignal.timeout(15e3) }); if (!r.ok) return; const t = travail(await r.json()); if (t.etat === v.etat) return;
  const T = { fini: t.pr ? 'La modification est prête à être vérifiée' : 'Travail terminé, sans modification du code', echec: 'La modification a échoué', question: 'Jules a une question', accord: 'Le plan attend votre accord' }[t.etat]; if (T) await pousse({ title: T, body: t.titre, tag: 'atelier', url: '#holo?atelier=' + t.id });
  if (FINIS.includes(t.etat)) await env.OMNI.delete('atelier:suivi'); else await env.OMNI.put('atelier:suivi', JSON.stringify({ ...v, etat: t.etat }));
}

export async function liensRoute(p, M, url, env, corps, json, HttpError) {
  const ko = (s, code, d) => { throw new HttpError(s, code, d); };
  const lis = nom => env.OMNI.get('lien:' + nom, { type: 'json' });
  async function jetonDe(nom) { const j = await jetonLien(env, nom); return j || ko(409, j === null ? 'lien_absent' : 'lien_perdu', nom); }
  /* un appel : une panne pendant une écriture n'est jamais présentée comme un échec certain */
  async function appel(u, jeton, { method = 'GET', body, entetes = {}, brut } = {}) {
    let r; try { r = await fetch(u, { method, headers: { ...(jeton ? { Authorization: 'Bearer ' + jeton } : {}), 'User-Agent': 'oryn', ...(body ? { 'Content-Type': 'application/json' } : {}), ...entetes }, ...(body ? { body: JSON.stringify(body) } : {}), signal: AbortSignal.timeout(15e3) }); } catch (e) { return ko(502, method === 'GET' ? 'lien_injoignable' : 'lien_incertain'); }
    if (r.status === 401) ko(502, 'lien_refuse'); if (r.status === 429 || r.status === 403 && r.headers.get('x-ratelimit-remaining') === '0') ko(429, 'lien_limite'); if (r.status === 403) ko(403, 'lien_droit'); if (r.status === 404) ko(404, 'lien_introuvable'); if (r.status === 422) ko(422, 'lien_manuel');
    /* Google répond 400, et non 401, quand la clé est fausse */
    if (r.status === 400) ko(502, /API_KEY_INVALID/.test(await r.text().catch(() => '')) ? 'lien_refuse' : 'lien_demande');
    if (!r.ok) ko(502, r.status >= 500 && method !== 'GET' ? 'lien_incertain' : 'lien_injoignable', 'HTTP ' + r.status); if (brut) return r; if (r.status === 204) return null; return r.json().catch(() => null);
  }
  const gh = (chemin, j, o = {}) => appel(GH + chemin, j, { ...o, entetes: { Accept: 'application/vnd.github+json', 'X-GitHub-Api-Version': '2022-11-28' } }), td = (chemin, j, o) => appel(TD + chemin, j, o), ju = (chemin, j, o = {}) => appel(JU + chemin, null, { ...o, entetes: { 'X-Goog-Api-Key': j } });

  if (p === '/api/liens' && M === 'GET') { const o = {}, vm = await pontEtat(env); if (vm?.depot) o.vm = { depot: vm.depot, branche: vm.branche }; for (const n of NOMS) { const x = await lis(n); o[n] = x ? { at: x.at, ...(x.qui ? { qui: x.qui } : {}), ...(x.fin ? { fin: x.fin } : {}) } : null; } return json(o); }
  let m = /^\/api\/liens\/([a-z]+)$/.exec(p);
  if (m) { const nom = m[1]; if (!NOMS.includes(nom)) ko(404, 'not_found');
    if (M === 'DELETE') { await env.OMNI.delete('lien:' + nom); return json({ ok: true }); }
    if (M === 'PUT') { const j = String((await corps()).jeton || '').trim(); if (!/^[A-Za-z0-9._-]{20,400}$/.test(j)) ko(400, 'lien_forme');
      if (nom === 'github') { if (!j.startsWith('github_pat_')) ko(400, 'lien_large'); /* un jeton classique ouvre tous les dépôts : refusé */
        const r = await gh('/user', j, { brut: 1 }), u = await r.json(), fin = r.headers.get('github-authentication-token-expiration'); await range(env, nom, j, { qui: String(u.login || '').slice(0, 60), ...(fin ? { fin: fin.slice(0, 10) } : {}) }); }
      else if (nom === 'gemini') { await appel(GM + '/models?pageSize=1', null, { entetes: { 'x-goog-api-key': j } }); await range(env, nom, j, {}); }
      else if (nom === 'jules') { const r = await ju('/sources?pageSize=50', j); await range(env, nom, j, {}); return json({ ok: true, depots: (r?.sources || []).length }); }
      else { await td('/tasks/filter?limit=1&query=today', j); await range(env, nom, j, {}); }
      return json({ ok: true }); }
  }

  /* ---------- GitHub : seulement les dépôts que le jeton couvre, seulement la branche par défaut ---------- */
  const depotDe = s => DEPOT.test(s || '') && !s.includes('..') ? s : ko(400, 'bad_body');
  if (p === '/api/dev/workflows' && M === 'GET') { const d = depotDe(url.searchParams.get('depot')), r = await gh(`/repos/${d}/actions/workflows?per_page=50`, await jetonDe('github')); return json((r?.workflows || []).filter(w => w.state === 'active' && String(w.path).startsWith('.github/workflows/')).map(w => ({ id: w.id, nom: w.name, fichier: w.path.split('/').pop() }))); }
  if (p === '/api/dev/lancer' && M === 'POST') { const b = await corps(), d = depotDe(b.depot), w = +b.workflow; if (!Number.isSafeInteger(w) || w <= 0) ko(400, 'bad_body'); const j = await jetonDe('github'), ref = (await gh('/repos/' + d, j)).default_branch, t0 = new Date(Date.now() - 5e3).toISOString().slice(0, 19) + 'Z';
    const r = await gh(`/repos/${d}/actions/workflows/${w}/dispatches`, j, { method: 'POST', body: { ref, return_run_details: true } }); let id = r?.workflow_run_id || null, lien = r?.html_url || null;
    if (!id) { await new Promise(f => setTimeout(f, 1500)); const x = (await gh(`/repos/${d}/actions/workflows/${w}/runs?event=workflow_dispatch&per_page=1&created=${encodeURIComponent('>=' + t0)}`, j).catch(() => null))?.workflow_runs?.[0]; id = x?.id || null; lien = x?.html_url || null; }
    return json({ ok: true, id, url: lien, branche: ref }); }
  if (p === '/api/dev/execution' && M === 'GET') { const d = depotDe(url.searchParams.get('depot')), id = +url.searchParams.get('id'); if (!Number.isSafeInteger(id) || id <= 0) ko(400, 'bad_body'); const r = await gh(`/repos/${d}/actions/runs/${id}`, await jetonDe('github')); return json({ etat: r.status, resultat: r.conclusion, url: r.html_url, nom: r.name }); }

  /* ---------- l'atelier de la machine (vm/) : Gemini écrit avec le compte de la personne, GitHub vérifie, le gardien du dépôt met en ligne ---------- */
  const ordre = async o => { const r = await atelierOrdre(env, o); if (r.error) ko({ atelier_occupe: 409, atelier_etat: 409, atelier_muet: 504 }[r.error] || 503, r.error); };
  if (p === '/api/atelier/vm') { if (M === 'GET') return json(await atelierListe(env)); if (M !== 'POST') ko(405, 'bad_method');
    const b = await corps(), o = String(b.ordre || ''), g = (Array.isArray(b.gouts) ? b.gouts : []).slice(0, 12).map(x => court(x, 300)); if (!['modifier', 'corriger', 'publier', 'revenir', 'retirer', 'arreter'].includes(o)) ko(400, 'bad_body');
    const id = o === 'modifier' ? 'v-' + Date.now().toString(36) + Math.floor(Math.random() * 1296).toString(36) : String(b.id || ''), q = court(b.texte, 4000).trim(); if (!/^v-[a-z0-9]{4,20}$/.test(id) || /^(?:modifier|corriger)$/.test(o) && q.length < 3) ko(400, 'bad_body');
    await ordre({ ordre: o, atelier: id, ...(o === 'modifier' ? { demande: q } : o === 'corriger' ? { texte: q } : {}), ...(typeof b.direct === 'boolean' ? { direct: b.direct } : {}), ...(g.length ? { gouts: g } : {}), ...(/^[0-9a-f]{40}$/.test(b.sha || '') ? { sha: b.sha } : {}) }); return json({ ok: true, id }); }

  /* ---------- l'atelier par Jules, quand il n'y a pas de machine : Jules écrit, GitHub vérifie, la personne met en ligne ---------- */
  if (p === '/api/atelier/depots' && M === 'GET') { const r = await ju('/sources?pageSize=100', await jetonDe('jules')); return json((r?.sources || []).map(s => String(s.name || '').replace(/^sources\/github\//, '')).filter(d => DEPOT.test(d))); }
  if (p === '/api/atelier' && M === 'GET') { const r = await ju('/sessions?pageSize=10', await jetonDe('jules')); return json((r?.sessions || []).map(travail)); }
  if (p === '/api/atelier' && M === 'POST') { const b = await corps(), d = depotDe(b.depot), q = court(b.demande, 6000).trim(); if (q.length < 8) ko(400, 'bad_body');
    const prompt = `Demande du propriétaire de l'application :\n${q}\n\nConsignes : lis d'abord AGENTS.md puis CLAUDE.md à la racine, et respecte-les. Écris en français dans l'interface et dans la description de la proposition. Fais une modification aussi petite que possible, sans toucher au dossier .github, sans rien publier et sans jamais écrire de secret. Lance les tests indiqués avant de terminer. Le titre de la proposition dit ce qui change pour la personne ; la description dit comment le vérifier sur téléphone.`;
    const s = travail(await ju('/sessions', await jetonDe('jules'), { method: 'POST', body: { prompt, title: court(q.replace(/\s+/g, ' '), 80), sourceContext: { source: 'sources/github/' + d, githubRepoContext: { startingBranch: /^[\w./-]{1,100}$/.test(b.branche || '') ? b.branche : 'main' } }, automationMode: 'AUTO_CREATE_PR' } }));
    await env.OMNI.put('atelier:suivi', JSON.stringify({ id: s.id, etat: s.etat, at: Date.now() })).catch(() => {}); return json(s); }
  if (p === '/api/atelier/pr' && M === 'GET') { const d = depotDe(url.searchParams.get('depot')), n = +url.searchParams.get('pr'); if (!Number.isSafeInteger(n) || n <= 0) ko(400, 'bad_body'); const j = await jetonDe('github'), x = await gh(`/repos/${d}/pulls/${n}`, j), [f, r] = await Promise.all([gh(`/repos/${d}/pulls/${n}/files?per_page=100`, j), gh(`/repos/${d}/actions/runs?head_sha=${x.head.sha}&per_page=20`, j)]), v = (r?.workflow_runs || []).find(w => String(w.path).startsWith('.github/workflows/jarvis-verifie.yml'));
    return json({ n, titre: court(x.title, 160), etat: x.merged ? 'enligne' : x.state === 'open' ? 'ouverte' : 'fermee', conflit: x.mergeable_state === 'dirty', url: x.html_url, sha: x.head.sha, plus: x.additions, moins: x.deletions, fichiers: (f || []).map(y => court(y.filename, 200)), verif: v ? { etat: v.status, resultat: v.conclusion, url: v.html_url } : null }); }
  if (p === '/api/atelier/publier' && M === 'POST') { const b = await corps(), d = depotDe(b.depot), n = +b.pr; if (!Number.isSafeInteger(n) || n <= 0 || !['publier', 'revenir', 'retirer'].includes(b.action)) ko(400, 'bad_body'); const j = await jetonDe('github'), ref = (await gh('/repos/' + d, j)).default_branch;
    const r = await gh(`/repos/${d}/actions/workflows/jarvis-publier.yml/dispatches`, j, { method: 'POST', body: { ref, inputs: { pr: String(n), action: b.action, ...(/^[0-9a-f]{40}$/.test(b.sha || '') ? { sha: b.sha } : {}) }, return_run_details: true } }); return json({ ok: true, id: r?.workflow_run_id || null, url: r?.html_url || null }); }
  m = /^\/api\/atelier\/([A-Za-z0-9_-]{4,60})(?:\/(message))?$/.exec(p);
  if (m && !m[2] && M === 'GET') { const j = await jetonDe('jules'), s = travail(await ju('/sessions/' + m[1], j)), A = []; let suite = ''; for (let i = 0; i < 4; i++) { const r = await ju(`/sessions/${m[1]}/activities?pageSize=100${suite ? '&pageToken=' + encodeURIComponent(suite) : ''}`, j); A.push(...(r?.activities || [])); suite = r?.nextPageToken; if (!suite) break; }
    A.sort((a, b) => String(a.createTime || '').localeCompare(String(b.createTime || ''))); const der = k => A.filter(a => a[k]).at(-1)?.[k];
    return json({ ...s, plan: (der('planGenerated')?.plan?.steps || []).slice(0, 12).map(e => court(e.title || e.description, 160)), etape: court(der('progressUpdated')?.title || der('progressUpdated')?.description, 200), message: court(der('agentMessaged')?.agentMessage, 1500), raison: court(der('sessionFailed')?.reason, 400) }); }
  if (m && m[2] && M === 'POST') { const j = await jetonDe('jules'), t = court((await corps()).texte, 4000).trim(); if (!t) ko(400, 'bad_body'); await ju(`/sessions/${m[1]}:sendMessage`, j, { method: 'POST', body: { prompt: t } }); await env.OMNI.put('atelier:suivi', JSON.stringify({ id: m[1], etat: 'code', at: Date.now() })).catch(() => {}); return json({ ok: true }); }

  /* ---------- Todoist ---------- */
  const tache = t => ({ id: t.id, texte: t.content, du: t.due?.date || null, prio: t.priority });
  if (p === '/api/todoist' && M === 'GET') { const q = (url.searchParams.get('q') || '').replace(/[&|()!,\\*:#@/]/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 100), r = await td(`/tasks/filter?limit=50&query=${encodeURIComponent(q ? 'search: ' + q : 'today | overdue')}`, await jetonDe('todoist')); return json({ taches: (r?.results || []).map(tache), suite: !!r?.next_cursor }); }
  if (p === '/api/todoist' && M === 'POST') { const b = await corps(), texte = String(b.texte || '').trim().slice(0, 500); if (!texte) ko(400, 'bad_body'); const jour = /^\d{4}-\d{2}-\d{2}$/.test(b.jour) ? b.jour : null, inst = b.instant && !isNaN(new Date(b.instant)) ? new Date(b.instant).toISOString().replace(/\.\d+/, '') : null;
    return json(tache(await td('/tasks', await jetonDe('todoist'), { method: 'POST', body: { content: texte, ...(inst ? { due_datetime: inst } : jour ? { due_date: jour } : {}) } }))); }
  m = /^\/api\/todoist\/([A-Za-z0-9]{4,40})(?:\/(close|reopen))?$/.exec(p);
  if (m && (m[2] ? M === 'POST' : M === 'DELETE')) { await td('/tasks/' + m[1] + (m[2] ? '/' + m[2] : ''), await jetonDe('todoist'), { method: m[2] ? 'POST' : 'DELETE' }); return json({ ok: true }); }
  return null;
}
