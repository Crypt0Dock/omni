/* CHERCHER UN FILM OU UNE SÉRIE, pour le lancer sur la TV (rubrique Maison).
     « stranger things » ─► JustWatch (France) ─► titre, année, affiche, et où le voir
   Seul le texte cherché part, depuis le serveur : ni compte, ni adresse de l'appareil. Les affiches reviennent dans la réponse, l'app n'appelle donc personne d'autre.
   JustWatch n'a pas d'API publique officielle : si elle change, la recherche se tait et le reste de la télécommande marche toujours.
   Une offre porte « titre » (« netflix:80057281 ») quand la TV sait ouvrir ce titre précis, sinon « appli » : l'appli s'ouvre, et on y choisit le titre. */
const API = 'https://apis.justwatch.com/graphql', IMAGES = 'https://images.justwatch.com', PATIENCE = 6000;
const NETFLIX = u => /netflix\.com\/title\/(\d{5,10})/.exec(u)?.[1], PRIME = u => /[?&]gti=(amzn1\.dv\.gti\.[0-9a-f-]{36})(?:&|$)/.exec(u)?.[1];
const SERVICES = {
  netflix: { nom: 'Netflix', appli: 'netflix', titre: u => NETFLIX(u) && 'netflix:' + NETFLIX(u) }, amazonprimevideo: { nom: 'Prime Video', appli: 'amazon', titre: u => PRIME(u) && 'prime:' + PRIME(u) },
  disneyplus: { nom: 'Disney+', appli: 'com.disney.disneyplus-prod' }, crunchyroll: { nom: 'Crunchyroll', appli: 'com.crunchyroll.webapp' }, canalplus: { nom: 'CANAL+', appli: 'canalplus' }, tf1: { nom: 'TF1+', appli: 'fr.tf1.mytf1' },
  sixplay: { nom: 'M6+', appli: '6play' }, arte: { nom: 'ARTE', appli: 'com.3827031.168353' }, appletvplus: { nom: 'Apple TV', appli: 'com.apple.appletv' } };
SERVICES.netflixbasicwithads = SERVICES.netflix; SERVICES.amazonprimevideowithads = SERVICES.amazonprimevideo;
/* ce qu'on peut demander sans rien écrire : « populaire sur… » */
export const POPULAIRES = { netflix: 'nfx', prime: 'prv', disney: 'dnp', crunchyroll: 'cru' };
const INCLUS = new Set(['FLATRATE', 'FREE', 'ADS']);   // compris dans l'abonnement ou gratuit ; jamais un achat ni une location
const DEMANDE = 'query($f:TitleFilter,$n:Int!){popularTitles(country:FR,first:$n,filter:$f){edges{node{objectType content(country:FR,language:fr){title originalReleaseYear posterUrl genres{translation(language:fr)}} offers(country:FR,platform:WEB){monetizationType standardWebURL package{technicalName}}}}}}';

function offresDe(L) {
  const vues = new Map();
  for (const o of Array.isArray(L) ? L : []) {
    const s = INCLUS.has(o?.monetizationType) && Object.hasOwn(SERVICES, o.package?.technicalName || '') && SERVICES[o.package.technicalName]; if (!s) continue;
    const titre = s.titre?.(String(o.standardWebURL || '')), deja = vues.get(s.nom);
    /* un même titre a parfois deux numéros chez Netflix : le plus ancien est la fiche d'origine */
    if (!deja || titre && (!deja.titre || titre.length < deja.titre.length || titre.length === deja.titre.length && titre < deja.titre)) vues.set(s.nom, { nom: s.nom, appli: s.appli, ...(titre ? { titre } : {}) });
  }
  return [...vues.values()].sort((a, b) => !!b.titre - !!a.titre).slice(0, 4);
}
async function affiche(chemin, va) {
  if (!/^\/poster\/\d+\/\{profile\}\/[\w-]+\.\{format\}$/.test(chemin || '')) return '';
  try {
    const r = await va(IMAGES + chemin.replace('{profile}', 's166').replace('{format}', 'webp'), { signal: AbortSignal.timeout(PATIENCE) }); if (!r.ok || r.headers.get('content-type') !== 'image/webp') return '';
    const o = new Uint8Array(await r.arrayBuffer()); if (o.length > 40000) return ''; let s = ''; for (let i = 0; i < o.length; i += 8192) s += String.fromCharCode(...o.subarray(i, i + 8192)); return 'data:image/webp;base64,' + btoa(s);
  } catch { return ''; }
}
/* { q } : une recherche ; { sur } : ce qui est populaire sur un service. null si JustWatch ne répond pas. */
export async function titres({ q, sur }, va = fetch) {
  const n = sur ? 8 : 6, f = sur ? { packages: [POPULAIRES[sur]] } : { searchQuery: q }; let L;
  try {
    const r = await va(API, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ query: DEMANDE, variables: { f, n: n + 4 } }), signal: AbortSignal.timeout(PATIENCE) });
    L = r.ok && (await r.json()).data?.popularTitles?.edges; if (!Array.isArray(L)) return null;
  } catch { return null; }
  const vus = L.map(e => e?.node).filter(x => typeof x?.content?.title === 'string').map(x => ({ nom: x.content.title.slice(0, 90), annee: +x.content.originalReleaseYear || null, genre: x.objectType === 'MOVIE' ? 'Film' : 'Série', style: String(x.content.genres?.[0]?.translation || '').slice(0, 30), offres: offresDe(x.offers), chemin: x.content.posterUrl }));
  /* d'abord ce qui se regarde tout de suite ; un titre sans offre reste dit, pour ne pas laisser croire qu'il n'existe pas */
  const sert = sur ? vus.filter(x => x.offres.length) : [...vus.filter(x => x.offres.length), ...vus.filter(x => !x.offres.length)], garde = sert.slice(0, n);
  return Promise.all(garde.map(async ({ chemin, ...x }) => ({ ...x, affiche: await affiche(chemin, va) })));
}
