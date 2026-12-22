/* Barre et logo communs. Les liens mènent à l'app, sur une journée fictive. */
{if(self!==top)document.documentElement.classList.add('cadre');
const DEMO=window.ORYN_DEMO||'../?demo';
const LOGO='<svg viewBox="0 0 40 40" aria-hidden="true"><defs><linearGradient id="oA" x1="0" y1=".7" x2="1" y2=".3"><stop offset="0" stop-color="#2fe3cf"/><stop offset=".46" stop-color="#8b5cff"/><stop offset="1" stop-color="#ff5fd2"/></linearGradient></defs><g transform="rotate(20 20 21)" fill="none"><ellipse cx="20" cy="21" rx="13.6" ry="12.4" stroke="url(#oA)" stroke-width="6.2"/><path d="M7.1 25.2A13.6 12.4 0 0 1 21.5 8.7" stroke="#d9d4ff" stroke-width="1.5" stroke-linecap="round" opacity=".85"/><path d="M31.9 27.1A13.6 12.4 0 0 1 21 33.4" stroke="#d9d4ff" stroke-width="1" stroke-linecap="round" opacity=".6"/></g><circle cx="31.4" cy="10.4" r="4.1" fill="#fff"/></svg>';
const MOT='<svg viewBox="0 0 85 16" role="img" aria-label="Oryn"><g fill="none" stroke="currentColor" stroke-width="1.35" stroke-linecap="square"><circle cx="8.3" cy="8" r="6.9"/><path d="M27.8 14.3V1.7h5.7a4 4 0 0 1 0 8h-5.7M33.8 9.7l4.3 4.6"/><path d="M48.2 1.7l5.4 6.7v5.9M59 1.7l-5.4 6.7"/><path d="M70.5 14.3V1.7l11.2 12.6V1.7"/></g></svg>';
document.querySelectorAll('.logo').forEach(e=>e.innerHTML=LOGO+MOT);
document.querySelectorAll('[data-demo]').forEach(e=>{e.href=DEMO});
document.querySelectorAll('.secours').forEach(e=>{if(document.documentElement.classList.contains('sans3d'))e.src=ECRANS[e.dataset.e]});
window.secours=()=>document.querySelectorAll('.secours').forEach(e=>e.src=ECRANS[e.dataset.e])}
