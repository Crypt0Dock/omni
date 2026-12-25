/* La page : logo, liens vers la démonstration, téléphones en 3D, ambiances. Aucun appel extérieur, rien n'est enregistré. */
{
const $ = i => document.getElementById(i), R = document.documentElement, tous = s => [...document.querySelectorAll(s)];
const LOGO = '<svg viewBox="0 0 40 40" aria-hidden="true"><defs><linearGradient id="oA" x1="0" y1=".7" x2="1" y2=".3"><stop offset="0" style="stop-color:var(--c1)"/><stop offset=".46" style="stop-color:var(--c2)"/><stop offset="1" style="stop-color:var(--c3)"/></linearGradient></defs><g transform="rotate(20 20 21)" fill="none"><ellipse cx="20" cy="21" rx="13.6" ry="12.4" stroke="url(#oA)" stroke-width="5.400"/><path d="M7.100 25.200A13.600 12.400 0 0 1 21.500 8.700" stroke="#fff" stroke-width="1.300" stroke-linecap="round" opacity=".85"/><path d="M31.900 27.100A13.600 12.400 0 0 1 21 33.400" stroke="#fff" stroke-width=".9" stroke-linecap="round" opacity=".55"/></g><circle cx="31.400" cy="10.400" r="3.900" fill="#fff"/></svg>';
const MOT = '<svg viewBox="0 0 85 16" role="img" aria-label="Oryn"><g fill="none" stroke="currentColor" stroke-width="1.350" stroke-linecap="square"><circle cx="8.300" cy="8" r="6.900"/><path d="M27.800 14.300V1.700h5.700a4 4 0 0 1 0 8h-5.700M33.800 9.700l4.300 4.600"/><path d="M48.200 1.700l5.400 6.700v5.900M59 1.700l-5.400 6.700"/><path d="M70.500 14.300V1.700l11.200 12.600V1.700"/></g></svg>';
tous('.logo').forEach(e => { e.innerHTML = LOGO + MOT; });
/* Les liens mènent à l'app sur une journée fictive, avec l'accueil et l'ambiance que l'on vient de choisir. */
const DEMO = window.ORYN_DEMO || '../?demo', choix = { accueil: 'revolution', look: 'chrome' };
const liens = () => { const s = (choix.accueil === 'revolution' ? '' : '&accueil=' + choix.accueil) + (choix.look === 'chrome' ? '' : '&look=' + choix.look); tous('[data-demo]').forEach(e => { e.href = DEMO + s; }); };

const PAL = { chrome: ['#2fe3cf', '#8b5cff', '#ff5fd2', '#ffc65a'], nuit: ['#5fd4ff', '#4d8dff', '#7a7cff', '#9ff0ff'], rouge: ['#ff4038', '#c8141c', '#ff7a5c', '#ffc65a'] };
/* Fond : un studio noir, une grande lueur derrière le téléphone, une poussière d'étoiles très fine. */
const fond = `in vec2 v;out vec4 o;uniform vec2 uR;uniform vec4 uO,uX;
float h2(vec2 p){return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5453);}
void main(){float a=uR.x/uR.y;vec2 s=(v*2.-1.)*vec2(a,1.),q=s-vec2(uO.x,uO.y*.6);float n=ns(vec3(q*1.1,uT*.05)),d=length(q*vec2(.9,1.));
 vec3 t=mix(c1,c3,smoothstep(-.8,.8,q.x*.85+q.y*.4));t=mix(t,c2,.6*exp(-d*1.1));
 float g=.36*exp(-d*d*1.5)+.10*exp(-d*.95);vec3 k=vec3(.010,.011,.018)+t*g*(.55+.75*n);
 vec2 e=s*uR.y/7.+uX.yz*3.,id=floor(e),f=fract(e)-.5-(vec2(h2(id+3.),h2(id+9.))-.5)*.6;float r=h2(id);if(r>.991)k+=vec3(.75,.8,1.)*pow(max(0.,1.-length(f)*2.6),3.)*(.25+.4*fract(r*91.))*(1.-exp(-d*1.4));
 o=vec4(k,0.);}`;
const secours = () => tous('.secours').forEach(e => { e.src = ECRANS[e.dataset.e + (choix.look === 'chrome' || !ECRANS[e.dataset.e + '-' + choix.look] ? '' : '-' + choix.look)]; });
const m = window.TEL = Moteur($('toile'), { fond, pal: PAL.chrome, halo: .85, bords: .45, qFond: .5, cote: ['maree', 'boreale'] });

/* L'ambiance habille toute la page : le fond, la scène en direct, les écrans du téléphone, la galerie. */
function ambiance(l) { choix.look = l; R.dataset.look = l; tous('[data-l]').forEach(b => b.setAttribute('aria-pressed', b.dataset.l === l)); m?.palette(PAL[l]); m?.ambiance(l); if (!m || R.classList.contains('sans3d')) secours();
  tous('[data-v]').forEach(i => { const n = l + '/' + i.dataset.v; i.src = window.VIGNETTES?.[n] || '../vignettes/' + n + '.webp'; }); liens(); dispatchEvent(new CustomEvent('oryn:look', { detail: l })); }
tous('[data-l]').forEach(b => b.addEventListener('click', () => ambiance(b.dataset.l)));
window.PAGE = { choix, ambiance, liens }; liens(); if (!m || R.classList.contains('sans3d')) secours(); new MutationObserver(() => { if (R.classList.contains('sans3d')) secours(); }).observe(R, { attributes: true, attributeFilter: ['class'] });

/* la page montrée dans le téléphone */
const G = tous('[data-p]'), SG = G[0].closest('section'); let page = 'meteo';
const voir = n => { page = n; G.forEach(b => b.setAttribute('aria-pressed', b.dataset.p === n)); m?.ecran(n === 'meteo' ? null : n); $('pageImg').dataset.e = n; if (R.classList.contains('sans3d')) secours(); };
G.forEach(b => b.addEventListener('click', () => voir(b.dataset.p)));
addEventListener('scroll', () => { if (!m || page === 'meteo') return; const q = SG.getBoundingClientRect(); if (q.top > innerHeight * .75 || q.bottom < innerHeight * .25) voir('meteo'); }, { passive: true });

/* la galerie glisse avec la page */
const RG = tous('.rgl'); if (!matchMedia('(prefers-reduced-motion: reduce)').matches) { const g = () => RG.forEach((e, k) => { const r = e.getBoundingClientRect(); if (r.bottom < -100 || r.top > innerHeight + 100) return; e.firstElementChild.style.transform = `translate3d(${((r.top + r.height / 2 - innerHeight / 2) * (k % 2 ? -.34 : .34)).toFixed(1)}px,0,0)`; }); addEventListener('scroll', g, { passive: true }); g(); }
}
