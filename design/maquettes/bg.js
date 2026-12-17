(function(){
const ic={
home:'<circle cx="12" cy="12" r="8.5"/><circle cx="12" cy="12" r="2.5"/>',
cal:'<rect x="3.5" y="5" width="17" height="15.5" rx="3"/><path d="M3.5 10h17M8 3v4M16 3v4"/>',
pulse:'<path d="M3 12h4l2.5-6 4 12 2.5-6H21"/>',
cap:'<path d="M2.5 9.5 12 5l9.5 4.5L12 14z"/><path d="M6.5 11.5V16c0 1.5 2.5 3 5.5 3s5.5-1.5 5.5-3v-4.5"/>',
note:'<rect x="5" y="3.5" width="14" height="17" rx="3"/><path d="M9 8.5h6M9 12h6M9 15.5h4"/>',
vault:'<rect x="3.5" y="5" width="17" height="14" rx="3"/><circle cx="12" cy="12" r="3"/><path d="M12 9v-.6M15 12h.6M12 15v.6M9 12h-.6"/>',
sliders:'<path d="M4 7h10M18 7h2M4 17h4M12 17h8"/><circle cx="16" cy="7" r="2"/><circle cx="10" cy="17" r="2"/>',
search:'<circle cx="11" cy="11" r="6.5"/><path d="m20 20-4.2-4.2"/>',
plus:'<path d="M12 5v14M5 12h14"/>',
arrow:'<path d="M7 17 17 7M9 7h8v8"/>',
check:'<path d="m5 12.5 4.5 4.5L19 7.5"/>',
sun:'<circle cx="12" cy="12" r="4"/><path d="M12 2.5v2M12 19.5v2M2.5 12h2M19.5 12h2M5.3 5.3l1.4 1.4M17.3 17.3l1.4 1.4M5.3 18.7l1.4-1.4M17.3 6.7l1.4-1.4"/>',
cloud:'<path d="M7 18h10a4 4 0 0 0 .5-8 5.5 5.5 0 0 0-10.6 1.5A3.3 3.3 0 0 0 7 18z"/>',
phone:'<path d="M5 4h3.5l1.5 4-2 1.5a11 11 0 0 0 6.5 6.5L16 14l4 1.5V19a1.5 1.5 0 0 1-1.6 1.5A16 16 0 0 1 3.5 5.6 1.5 1.5 0 0 1 5 4z"/>',
id:'<rect x="3" y="5.5" width="18" height="13" rx="2.5"/><circle cx="8.5" cy="11" r="2"/><path d="M5.8 15.5c.6-1.3 1.6-2 2.7-2s2.1.7 2.7 2M14 10h4M14 13.5h3"/>',
health:'<rect x="3" y="5.5" width="18" height="13" rx="2.5"/><path d="M12 9v6M9 12h6"/>',
doc:'<path d="M7.5 3.5H14l4 4V19a1.5 1.5 0 0 1-1.5 1.5h-9A1.5 1.5 0 0 1 6 19V5a1.5 1.5 0 0 1 1.5-1.5z"/><path d="M14 3.5V8h4"/>',
car:'<path d="M4 15.5V13l2-4.5A2 2 0 0 1 7.8 7h8.4a2 2 0 0 1 1.8 1.5L20 13v2.5a1 1 0 0 1-1 1h-1.5a1 1 0 0 1-1-1V15h-9v.5a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1zM4 13h16"/>',
plane:'<path d="M21 12.5c0-.8-.7-1.5-1.5-1.5H15L10 3.5H8l2.5 7.5H6L4.5 9H3l1 3.5L3 16h1.5L6 14h4.5L8 21.5h2l5-7.5h4.5c.8 0 1.5-.7 1.5-1.5z"/>',
scan:'<path d="M4 8V6a2 2 0 0 1 2-2h2M16 4h2a2 2 0 0 1 2 2v2M20 16v2a2 2 0 0 1-2 2h-2M8 20H6a2 2 0 0 1-2-2v-2M4 12h16"/>',
pin:'<path d="M12 21s-6.5-5.6-6.5-11a6.5 6.5 0 0 1 13 0c0 5.4-6.5 11-6.5 11z"/><circle cx="12" cy="10" r="2.3"/>',
flame:'<path d="M12 21c-3.6 0-6-2.4-6-5.6 0-3.4 2.6-5.2 3.6-8.4 2 1.4 2.6 3.2 2.4 4.6 1-.6 1.8-1.8 2-3.2 2 1.8 4 4.3 4 7 0 3.2-2.4 5.6-6 5.6z"/>',
mic:'<rect x="9" y="3" width="6" height="11" rx="3"/><path d="M5.5 11a6.5 6.5 0 0 0 13 0M12 17.5V21"/>',
bell:'<path d="M6 16V11a6 6 0 0 1 12 0v5l1.5 2h-15zM10 20.5a2 2 0 0 0 4 0"/>',
moon:'<path d="M19 14.5A7.5 7.5 0 0 1 9.5 5a7.5 7.5 0 1 0 9.5 9.5z"/>',
foot:'<path d="M8 14.5c-1.7 0-3-1.6-3-4.2C5 7 6.3 4 8.3 4s2.7 2.7 2.4 5.6c-.2 2-1 4.9-2.7 4.9zM8.4 16.5c1.3 0 2.1 1 2.1 2.2S9.6 21 8.4 21s-2-1-2-2.3 1-2.2 2-2.2zM16 18.5c-1.7 0-2.6-3-2.8-5-.3-2.8.4-5.5 2.4-5.5s3.4 3 3.4 6.3c0 2.6-1.3 4.2-3 4.2z"/>'
};
let s='<svg width="0" height="0" style="position:absolute"><defs>';
for(const k in ic)s+=`<symbol id="i-${k}" viewBox="0 0 24 24">${ic[k]}</symbol>`;
s+='</defs></svg>';
const space=`<div class="space"><div class="o o1"></div><div class="o o2"></div><div class="o o3"></div>
<svg class="flow" viewBox="0 0 1440 900" preserveAspectRatio="xMidYMid slice" aria-hidden="true"><defs>
<filter id="fb" filterUnits="userSpaceOnUse" x="-300" y="-300" width="2040" height="1500"><feGaussianBlur stdDeviation="18"/></filter>
<linearGradient id="fg1" x1="0" y1="1" x2="1" y2="0"><stop offset="0" style="stop-color:#ffc65a;stop-opacity:0"/><stop offset=".35" style="stop-color:#2fe3cf"/><stop offset=".7" style="stop-color:#8b5cff"/><stop offset="1" style="stop-color:#8b5cff;stop-opacity:0"/></linearGradient>
<linearGradient id="fg2" x1="0" y1="0" x2="1" y2="0"><stop offset="0" style="stop-color:#ff5fd2;stop-opacity:0"/><stop offset=".45" style="stop-color:#ff5fd2"/><stop offset="1" style="stop-color:#8b5cff;stop-opacity:0"/></linearGradient>
<linearGradient id="fg3" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#fff" stop-opacity="0"/><stop offset=".5" stop-color="#fff" stop-opacity=".9"/><stop offset="1" stop-color="#fff" stop-opacity="0"/></linearGradient></defs>
<path class="r soft" d="M-80 760 C 260 620, 420 300, 760 330 S 1220 520, 1540 120" stroke="url(#fg1)" stroke-width="150" opacity=".55"/>
<path class="r" d="M-80 760 C 260 620, 420 300, 760 330 S 1220 520, 1540 120" stroke="url(#fg1)" stroke-width="34" opacity=".9"/>
<path class="r" d="M-80 790 C 280 650, 440 340, 770 365 S 1230 560, 1540 160" stroke="url(#fg3)" stroke-width="1.6" opacity=".7"/>
<path class="r soft b2" d="M-60 180 C 300 260, 520 120, 860 200 S 1300 80, 1520 260" stroke="url(#fg2)" stroke-width="90" opacity=".45"/>
<path class="r b2" d="M-60 180 C 300 260, 520 120, 860 200 S 1300 80, 1520 260" stroke="url(#fg2)" stroke-width="10" opacity=".85"/>
<circle cx="1120" cy="640" r="120" style="fill:#2fe3cf" class="soft" opacity=".16"/></svg>
<div class="vig"></div><div class="grain"></div></div>`;
document.body.insertAdjacentHTML('afterbegin',s+space);
})();
// données communes des maquettes
window.D={now:9+41/60,
 ev:[{s:9,e:12.5,t:'Cours · Réseaux TCP/IP',l:'ENI · salle 3'},{s:13.5,e:17,t:'TP Ansible',l:'ENI · labo 2'},{s:18,e:19.33,t:'Tapis + sac',l:'Maison'},{s:19.5,e:20,t:'Appel famille',l:'FaceTime'}],
 hm:h=>{const H=Math.floor(h),M=Math.round((h-H)*60);return String(H%24).padStart(2,'0')+':'+String(M).padStart(2,'0')}};
window.I=n=>`<svg class="i"><use href="#i-${n}"/></svg>`;
