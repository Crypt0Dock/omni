/* SES COURS NOTION, EN ENTIER (30/12, sa demande : « lire tous mes cours de Notion »).
     GET /api/cours?quoi=bases|pages&suite=…   ce que la connexion Notion peut lire, cent lignes à la fois (l'app demande la suite) : { l: […], suite }
     GET /api/cours/page/<id>                  le texte complet d'une page, tableaux et volets dépliants compris : { id, md, coupe }
   Un seul appel à Notion par demande : la limite gratuite de Cloudflare compte les appels et le temps de calcul. Rien n'est gardé ici ; l'app range les pages sur l'appareil.
   Lecture seule. Le texte rendu vient de Notion : l'app le traite comme une donnée, jamais comme une consigne. */
const ID = /^[0-9a-f]{8}-?(?:[0-9a-f]{4}-?){3}[0-9a-f]{12}$/, MD = '2026-03-11', nu = s => String(s || '').replace(/-/g, '');
const mots = T => (Array.isArray(T) ? T : []).map(t => t?.plain_text || '').join('');
/* une ligne de base porte parfois tout son contenu dans ses colonnes (une commande, son rôle, un exemple) : les textes courts suivent */
function colonnes(P) {
  const o = {}; for (const [k, v] of Object.entries(P || {})) { const t = v?.type === 'rich_text' ? mots(v.rich_text) : v?.type === 'select' ? v.select?.name : v?.type === 'status' ? v.status?.name : v?.type === 'checkbox' && v.checkbox ? 'oui' : ''; if (t && Object.keys(o).length < 10) o[k.slice(0, 40)] = t.slice(0, 400); } return o;
}
export async function coursRoute(p, url, env, json, notion, erreur) {
  if (p === '/api/cours') {
    const bases = url.searchParams.get('quoi') === 'bases', suite = url.searchParams.get('suite') || ''; if (suite && !ID.test(suite)) throw erreur(400, 'bad_body');
    const r = await notion(env, '/search', 'POST', { filter: { property: 'object', value: bases ? 'database' : 'page' }, sort: { direction: 'descending', timestamp: 'last_edited_time' }, page_size: 100, ...(suite ? { start_cursor: suite } : {}) }), sport = nu(env.NOTION_SPORT_DB);
    const l = (r.results || []).filter(x => !x.archived && !x.in_trash && nu(x.id) !== sport && nu(x.parent?.database_id) !== sport).map(x => { const T = bases ? mots(x.title) : mots(Object.values(x.properties || {}).find(v => v?.type === 'title')?.title);
      return { id: x.id, t: T.slice(0, 200), e: x.icon?.emoji || '', maj: x.last_edited_time, url: x.url, ...(bases ? {} : { b: x.parent?.database_id || null, c: colonnes(x.properties) }) }; }).filter(x => x.t);
    return json({ l, suite: r.has_more ? r.next_cursor : null });
  }
  const id = /^\/api\/cours\/page\/([0-9a-f-]{32,36})$/.exec(p)?.[1]; if (!id || !ID.test(id)) return null;
  const r = await notion(env, `/pages/${id}/markdown?markdown_version=v2`, 'GET', undefined, MD);
  return json({ id, md: String(r.markdown || '').slice(0, 400_000), coupe: !!r.truncated || String(r.markdown || '').length > 400_000 });
}
