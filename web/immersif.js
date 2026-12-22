/* =========================================================
   NAVIGATEUR IMMERSIF (trou noir + roue classique), chargé à la première ouverture seulement.
   index.html fournit le registre des modules, les préférences et les résumés : rien n'est redéfini ici.
   ========================================================= */
window.OmniImmersif=ctx=>{
const{$,esc,ic,S,LS,RNAMES,MOD,modsOn,modInfo,cfg,setCfg,favs,still,toast}=ctx;
let ITEMS=[];
const items=()=>modsOn().filter(m=>m.id!=='explorer').map(m=>m.id);
const nom=r=>RNAMES[r];
/* =========================================================
   TROU NOIR : lancer de rayons (WebGL), caméra libre. Chaque pixel suit un rayon courbé par la gravité
   (approximation de Schwarzschild) : ombre, anneau de photons, disque vu dessus et dessous, effet Doppler.
   Image, gestes, élan, zoom : identiques à la v1. Nouveau : placement des étiquettes en coordonnées écran
   (favoris prioritaires, places mémorisées), sélection puis ouverture, lien continu vers l'aperçu fixe.
   ========================================================= */
const SG=(()=>{
  let cv,gl,prog,U={},W=0,H=0,run=false,raf=0,T=0,last=0,ok=null,cols=[],onGo=null,scale=.7,fAvg=16,lastRes=0,dirty=true;
  const cam={yaw:.6,pitch:.22,dist:24,tyaw:.6,tpitch:.22,tdist:24,vy:0,vp:0};let ptrs=new Map(),drag=null,pinch=null,idle=0,tapT=0,fall=null,focus=0,ORB=[],flash=0,intro=0,spd=1,selAt=0;
  const CHUTE=850;
  const VS='attribute vec2 p;void main(){gl_Position=vec4(p,0.,1.);}';
  const FS=`precision highp float;
uniform vec2 R;uniform float T,fl,fx,stp;uniform vec3 cp,cf,cr,cu,c1,c2,c3,c4;
float h(vec2 p){return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5453);}
float n(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(h(i),h(i+vec2(1,0)),f.x),mix(h(i+vec2(0,1)),h(i+vec2(1,1)),f.x),f.y);}
float fbm(vec2 p){float v=0.,a=.5;for(int i=0;i<4;i++){v+=a*n(p);p=p*2.07+3.1;a*=.5;}return v;}
vec3 pal(float t){t=fract(t)*3.;return t<1.?mix(c1,c2,t):t<2.?mix(c2,c3,t-1.):mix(c3,c4,t-2.);}
vec3 sky(vec3 d){vec2 s=vec2(atan(d.z,d.x),asin(clamp(d.y,-1.,1.)));vec3 col=vec3(.003,.004,.01);
  float nb=fbm(s*vec2(1.3,2.2)+vec2(T*.004,0.)),nb2=fbm(s*vec2(2.7,3.4)-1.7);col+=pal(nb*1.2+.1)*pow(nb,3.)*.5+pal(nb2+.55)*pow(nb2,4.)*.3;
  float band=exp(-pow(d.y*3.2+.3*sin(s.x*2.),2.));col+=mix(c2,c1,.5)*band*.05*fbm(s*9.);
  vec2 g=s*vec2(70.,70.),id=floor(g),f=fract(g)-.5;float r=h(id);if(r>.975){float b=pow(max(0.,1.-length(f)*2.4),3.)*(.6+.4*sin(T*2.+r*70.));col+=b*mix(vec3(1.),pal(r*7.),.4)*1.2;}
  vec2 g2=s*vec2(24.,24.),id2=floor(g2),f2=fract(g2)-.5;if(h(id2+7.3)>.988)col+=vec3(pow(max(0.,1.-length(f2)*2.2),5.))*2.;return col;}
void main(){vec2 uv=(gl_FragCoord.xy-.5*R)/min(R.x,R.y);
  vec3 v=normalize(cf*fl+cr*uv.x+cu*uv.y),p=cp,col=vec3(0.);float a=0.;bool hit=false;vec3 hv=cross(p,v);float h2=dot(hv,hv);
  for(int i=0;i<140;i++){if(float(i)>stp)break;float r=length(p);if(r<1.){hit=true;break;}if(r>80.&&dot(p,v)>0.)break;
    float dt=clamp(.09*r*r/(r+1.5),.02,3.);v+=-1.5*h2*p/pow(r,5.)*dt;vec3 np=p+v*dt;
    if(p.y*np.y<0.){vec3 x=mix(p,np,p.y/(p.y-np.y));float rr=length(x.xz);
      if(rr>2.5&&rr<14.5){float t=(rr-2.5)/12.;float ang=atan(x.z,x.x)-T*.9*pow(rr,-1.5)*6.;
        float sw=fbm(vec2(ang*3.,rr*1.9))*.75+fbm(vec2(ang*9.,rr*5.))*.35;vec3 tg=normalize(vec3(-x.z,0.,x.x));float g=1.+.55*dot(tg,-normalize(v))/sqrt(max(rr-1.,.5))*1.4;g=max(g,.25);
        float dens=smoothstep(0.,.05,t)*smoothstep(1.,.6,t)*(.12+sw*1.1);vec3 dc=mix(vec3(1.,.95,.88)*1.25,pal(t*.95+sw*.25+.05),smoothstep(0.,.22,t))*pow(1.-t,1.5)*1.45*g*g*g;
        float al=clamp(dens*1.05,0.,1.);col+=(1.-a)*dc*al;a+=(1.-a)*al;if(a>.97)break;}}
    p=np;}
  if(!hit)col+=(1.-a)*sky(normalize(v));
  float r0=length(uv);col+=fx*vec3(1.,.95,.9)*exp(-r0*r0*6.);
  col*=1.-.22*dot(uv,uv);col=1.-exp(-col*1.15);col=pow(col,vec3(.95));gl_FragColor=vec4(col,1.);}`;
  const hex=h=>{h=String(h||'').trim();if(!h.startsWith('#'))return[1,1,1];if(h.length===4)h='#'+[...h.slice(1)].map(x=>x+x).join('');return[1,3,5].map(i=>parseInt(h.slice(i,i+2),16)/255)};
  const v3={sub:(a,b)=>[a[0]-b[0],a[1]-b[1],a[2]-b[2]],dot:(a,b)=>a[0]*b[0]+a[1]*b[1]+a[2]*b[2],cross:(a,b)=>[a[1]*b[2]-a[2]*b[1],a[2]*b[0]-a[0]*b[2],a[0]*b[1]-a[1]*b[0]],norm:a=>{const l=Math.hypot(...a)||1;return a.map(x=>x/l)}};
  function basis(){const cpp=Math.cos(cam.pitch),P=[cam.dist*cpp*Math.sin(cam.yaw),cam.dist*Math.sin(cam.pitch),cam.dist*cpp*Math.cos(cam.yaw)],f=v3.norm(P.map(x=>-x)),r=v3.norm(v3.cross(f,[0,1,0])),u=v3.cross(r,f);return{P,f,r,u}}
  const FL=()=>1.55;
  function init(){if(ok!==null)return ok;cv=$('sgC');gl=cv.getContext('webgl',{antialias:false,alpha:false,powerPreference:'high-performance',preserveDrawingBuffer:false});if(!gl)return ok=false;
    const sh=(t,src)=>{const o=gl.createShader(t);gl.shaderSource(o,src);gl.compileShader(o);if(!gl.getShaderParameter(o,gl.COMPILE_STATUS))throw new Error(gl.getShaderInfoLog(o));return o};
    try{prog=gl.createProgram();gl.attachShader(prog,sh(gl.VERTEX_SHADER,VS));gl.attachShader(prog,sh(gl.FRAGMENT_SHADER,FS));gl.linkProgram(prog);if(!gl.getProgramParameter(prog,gl.LINK_STATUS))throw new Error(gl.getProgramInfoLog(prog));gl.useProgram(prog)}catch(e){console.warn('SG',e);return ok=false}
    const b=gl.createBuffer();gl.bindBuffer(gl.ARRAY_BUFFER,b);gl.bufferData(gl.ARRAY_BUFFER,new Float32Array([-1,-1,3,-1,-1,3]),gl.STATIC_DRAW);const loc=gl.getAttribLocation(prog,'p');gl.enableVertexAttribArray(loc);gl.vertexAttribPointer(loc,2,gl.FLOAT,false,0,0);
    ['R','T','fl','fx','stp','cp','cf','cr','cu','c1','c2','c3','c4'].forEach(k=>U[k]=gl.getUniformLocation(prog,k));
    cv.addEventListener('webglcontextlost',e=>{e.preventDefault();ok=false;stop();RU.secours()});
    bind();return ok=true}
  function res(){const mob=innerWidth<=760,d=Math.min(devicePixelRatio||1,mob?2:1.5);W=innerWidth;H=innerHeight;cv.width=Math.max(160,Math.round(W*d*scale));cv.height=Math.max(160,Math.round(H*d*scale));dirty=true;zones()}
  /* zones occupées par les commandes : aucune étiquette ne s'y pose */
  let Z={t:80,b:200};function zones(){const p=document.querySelector('.ru-panel').getBoundingClientRect(),x=$('ruX').getBoundingClientRect();Z={t:x.bottom+10,b:Math.min(p.top||H,$('sgZi').getBoundingClientRect().top||H)-10,p:p}}
  /* ---- qualité dynamique : seuils relatifs à la cadence de l'écran, plafond mémorisé (pas d'oscillation) ---- */
  let base=16.7,dts=[],bad=0,downAt=0,plafond=1;
  function qualite(now,dt){dts.push(dt);if(dts.length>90)dts.shift();fAvg=fAvg*.92+dt*.08;if(now-lastRes<900||dts.length<45)return;lastRes=now;
    base=Math.max(6,[...dts].sort((a,b)=>a-b)[Math.floor(dts.length*.2)]);const s0=scale,lent=fAvg>base*1.42&&fAvg>12;
    if(lent){if(++bad>=2&&scale>.3){scale=Math.max(.3,scale-.1);plafond=scale;downAt=now;bad=0;LS.set('omni.sgQ',plafond)}}
    else{bad=0;if(fAvg<base*1.07&&base<17.5&&scale<plafond-.001&&now-downAt>8000&&!ptrs.size)scale=Math.min(plafond,scale+.05)}
    if(s0!==scale)res()}
  function build(L0){const n=L0.length,L=$('sgL'),cs=getComputedStyle($('roue')),fv=favs();cols=['--h1','--h2','--h3','--h4'].map(v=>cs.getPropertyValue(v).trim()||'#2fe3cf');
    ORB=L0.map((r,i)=>{const rr=4.2+i/Math.max(1,n-1)*9.4;return{r,rr,a:i*2.39996,w:.9*Math.pow(rr,-1.5)*3,y:.25+((i*7)%3)*.12,c:cols[i%4],fav:fv.includes(r)||r==='aujourdhui',sl:0,dx:0,dy:0,full:false}});
    L.innerHTML=ORB.map((o,i)=>`<i class="sg-ln" style="--c:${o.c}"></i>`).join('')+ORB.map((o,i)=>`<button class="sg-lab mini" data-i="${i}" style="--c:${o.c}" aria-label="${esc(nom(o.r)+', '+modInfo(o.r))}"><span class="sg-in">${ic(MOD[o.r].i)}<b>${esc(nom(o.r))}</b><small>${esc(modInfo(o.r))}</small></span></button>`).join('');
    ORB.forEach((o,i)=>{o.el=L.children[n+i];o.ln=L.children[i]});mesure()}
  /* tailles mesurées une fois (pas de lecture de mise en page à chaque image) */
  function mesure(){ORB.forEach(o=>{o.el.classList.remove('mini');o.fw=o.el.offsetWidth;o.fh=o.el.offsetHeight;o.el.classList.add('mini');o.mw=o.el.offsetWidth;o.mh=o.el.offsetHeight;o.el.classList.toggle('mini',!o.full)})}
  function setFocus(i,tourne){focus=(i+ORB.length)%ORB.length;ORB.forEach((o,j)=>{o.el.classList.toggle('on',j===focus);o.el.setAttribute('aria-pressed',j===focus)});const o=ORB[focus];RU.apercu(o.r,o.c);selAt=performance.now();dirty=true;placeT=0;
    if(tourne){cam.tyaw=Math.atan2(Math.cos(o.a),Math.sin(o.a));idle=performance.now()}}
  function drop(i){if(fall)return;setFocus(i);const o=ORB[i];fall={i,t:performance.now()-(still()?CHUTE:0),rr:o.rr};cam.tdist=Math.max(7,cam.dist*.45);cam.tpitch=Math.max(.25,cam.pitch);navigator.vibrate?.([8,40,12])}
  function project(B,X){const d=v3.sub(X,B.P),z=v3.dot(d,B.f);if(z<.3)return null;const m=Math.min(W,H),k=FL()/z*m;return{x:W/2+v3.dot(d,B.r)*k,y:H/2-v3.dot(d,B.u)*k,z}}
  /* ---- étiquettes : placement en pixels, places mémorisées ----
     Ordre : sélection, favoris (du plus proche au plus loin), puis les autres au premier plan. La place déjà occupée est toujours essayée en premier. */
  const SLOTS=[[0,0],[0,-34],[0,-68],[-58,-20],[58,-20],[0,-102],[-84,-52],[84,-52],[0,46]];let placeT=0;
  function place(now){const manip=ptrs.size>0;if(now-placeT<(manip?140:240))return;placeT=now;
    const box=(o,sl,m)=>{const s=o.s,w=(m?o.mw:o.fw)*s,h=(m?o.mh:o.fh)*s,[dx,dy]=m?[0,0]:SLOTS[sl];let x=o.px+dx,y=o.py+dy;x=Math.max(w/2+6,Math.min(W-w/2-6,x));y=Math.max(Z.t+h,Math.min(Z.b,y));return{x0:x-w/2,x1:x+w/2,y0:y-h,y1:y-14*s,x,y}};
    const R=[],hit=(b,g=5)=>R.some(r=>b.x0<r.x1+g&&b.x1>r.x0-g&&b.y0<r.y1+g&&b.y1>r.y0-g);
    const vis=ORB.map((o,i)=>({o,i})).filter(x=>x.o.vu),ord=vis.filter(x=>x.i===focus).concat(vis.filter(x=>x.i!==focus&&x.o.fav).sort((a,b)=>(b.o.full-a.o.full)*3+a.o.z-b.o.z),vis.filter(x=>x.i!==focus&&!x.o.fav).sort((a,b)=>a.o.z-b.o.z));
    let autres=W<=760?1:5;
    for(const{o,i}of ord){let sl=-1;const prio=i===focus||o.fav;
      if(prio||(autres>0&&o.z<cam.dist*.95)||(o.full&&manip)){for(const k of[o.sl,...SLOTS.keys()]){const b=box(o,k,false);if(!hit(b,k===o.sl&&o.full?1:7)){sl=k;R.push(b);break}}
        if(sl<0&&i===focus){sl=o.sl;R.push(box(o,sl,false))}}
      if(sl>=0){if(!prio)autres--;o.sl=sl}else{const b=box(o,0,true);o.cache=hit(b,-6);R.push(b)}
      const f=sl>=0;if(f)o.cache=false;if(f!==o.full){o.full=f;o.el.classList.toggle('mini',!f)}}}
  function frame(now){if(!run)return;raf=requestAnimationFrame(frame);const raw=now-(last||now),dt=Math.min(.05,raw/1000);last=now;const calme=still(),mv=!calme;if(mv)T+=dt;
    if(raw>0&&raw<200)qualite(now,raw);
    // caméra : élan, aimantation douce, auto-orbite au repos
    if(!drag&&!pinch){cam.tyaw+=cam.vy;cam.tpitch+=cam.vp;const k=Math.pow(.05,dt);cam.vy*=k;cam.vp*=k;if(mv&&now-idle>3500&&!fall)cam.tyaw+=dt*.06}
    cam.tpitch=Math.max(-1.4,Math.min(1.4,cam.tpitch));if(Math.abs(cam.tpitch)>1.32&&!drag)cam.vp*=-.4;
    if(intro<1&&mv){intro=Math.min(1,intro+dt/1.8);}else intro=1;
    const e=1-Math.pow(1-intro,3),kk=Math.min(1,dt*7);const y0=cam.yaw,p0=cam.pitch,d0=cam.dist;cam.yaw+=(cam.tyaw-cam.yaw)*kk;cam.pitch+=(cam.tpitch-cam.pitch)*kk;cam.dist+=(cam.tdist-cam.dist)*Math.min(1,dt*4);
    // mode calme : on ne redessine que si quelque chose a bougé
    if(calme&&!fall&&!flash&&!dirty&&Math.abs(cam.yaw-y0)+Math.abs(cam.pitch-p0)<1e-4&&Math.abs(cam.dist-d0)<1e-3)return;dirty=false;
    const D=cam.dist*(1+(1-e)*2.6),Y=cam.yaw-(1-e)*2.2;const saveD=cam.dist,saveY=cam.yaw;cam.dist=D;cam.yaw=Y;const B=basis();cam.dist=saveD;cam.yaw=saveY;
    flash=Math.max(0,flash-dt*1.6);
    gl.viewport(0,0,cv.width,cv.height);gl.uniform2f(U.R,cv.width,cv.height);gl.uniform1f(U.T,T);gl.uniform1f(U.fl,FL());gl.uniform1f(U.fx,flash);gl.uniform1f(U.stp,scale<.55?90:130);
    gl.uniform3fv(U.cp,B.P);gl.uniform3fv(U.cf,B.f);gl.uniform3fv(U.cr,B.r);gl.uniform3fv(U.cu,B.u);cols.forEach((c,k)=>gl.uniform3fv(U['c'+(k+1)],hex(c)));gl.drawArrays(gl.TRIANGLES,0,3);
    // orbites : ralenties quand le doigt est posé ou qu'on vient de choisir (la cible ne fuit pas)
    spd+=((ptrs.size||now-selAt<2600?0:1)-spd)*Math.min(1,dt*6);
    const m=Math.min(W,H),shR=2.65/Math.max(1,D)*FL()*m;
    ORB.forEach((o,i)=>{const tombe=fall&&fall.i===i;if(mv&&!tombe)o.a+=o.w*dt*.35*spd;let rr=o.rr,y=o.y,al=1;
      if(tombe){const f=Math.min(1,(now-fall.t)/CHUTE),q=f*f;rr=fall.rr*(1-q)+1.05*q;o.a+=dt*(1+q*14);y=o.y*(1-q);al=1-Math.max(0,(f-.7)/.3)}
      const X=[Math.cos(o.a)*rr,y,Math.sin(o.a)*rr],p=project(B,X);if(!p){o.vu=false;o.al=0;return}
      const dc=Math.hypot(p.x-W/2,p.y-H/2),behind=v3.dot(v3.sub(X,B.P),B.f)>D*.98&&dc<shR*1.15;
      o.px=p.x;o.py=p.y;o.z=p.z;o.s=Math.max(.8,Math.min(1.12,14/p.z));o.vu=!behind&&p.x>-60&&p.x<W+60&&p.y>-40&&p.y<H+60;o.al=o.vu?al*Math.max(.55,Math.min(1,22/p.z)):0});
    place(now);
    ORB.forEach((o,i)=>{const el=o.el,on=i===focus;if(!o.al||(o.cache&&!on)){if(o.op!==0){o.op=0;el.style.opacity='0';el.style.visibility='hidden';o.ln.style.opacity='0'}return}
      const[sx,sy]=o.full?SLOTS[o.sl]:[0,0],k=Math.min(1,dt*9);o.dx+=(sx-o.dx)*k;o.dy+=(sy-o.dy)*k;
      const w=(o.full?o.fw:o.mw)*o.s,h=(o.full?o.fh:o.mh)*o.s;let x=o.px+o.dx,yy=o.py+o.dy;x=Math.max(w/2+6,Math.min(W-w/2-6,x));yy=Math.max(Z.t+h,Math.min(Z.b,yy));
      const op=on?1:o.al*(o.full?1:.8);if(o.op===0)el.style.visibility='';o.op=op;
      el.style.transform=`translate(${x.toFixed(1)}px,${yy.toFixed(1)}px) translate(-50%,-100%) scale(${o.s.toFixed(3)})`;el.style.opacity=op.toFixed(2);const zi=on?2000:1000-Math.round(o.z*10);if(zi!==o.zi)el.style.zIndex=o.zi=zi;
      trait(o.ln,x,yy-18*o.s,o.px,o.py,op*.8)});
    // lien continu : de l'objet sélectionné à son aperçu fixe
    const f=ORB[focus],lk=$('sgK');if(f&&Z.p){const ty=Z.p.top+1,tx=(Z.p.left+Z.p.right)/2;if(f.vu&&f.py<ty-4){trait(lk,f.px,f.py,tx,ty,.95);lk.classList.remove('loin')}else{trait(lk,Math.max(12,Math.min(W-12,f.px||W/2)),Math.max(Z.t,Math.min(ty-40,f.py||0)),tx,ty,.35);lk.classList.add('loin')}}
    const hud=$('sgHud');if(!hud.hidden)hud.textContent=`DIST ${cam.dist.toFixed(1)} Rs · INCL ${Math.round(cam.pitch*57.3)}° · Q ${Math.round(scale*100)}%`;
    if(fall&&now-fall.t>=CHUTE){const r=ORB[fall.i].r;fall=null;flash=1;onGo&&onGo(r)}}
  function trait(el,x0,y0,x1,y1,op){const l=Math.hypot(x1-x0,y1-y0);el.style.opacity=op.toFixed(2);el.style.transform=`translate(${x0.toFixed(1)}px,${y0.toFixed(1)}px) rotate(${Math.atan2(y1-y0,x1-x0).toFixed(4)}rad) scaleX(${Math.max(.1,l).toFixed(1)})`}
  let downLab=null;
  const recentre=()=>{cam.tyaw=cam.yaw+(((.6-cam.yaw)%(Math.PI*2))+Math.PI*3)%(Math.PI*2)-Math.PI;cam.tpitch=innerWidth<=760?.3:.22;cam.tdist=innerWidth<=760?21:24;cam.vy=cam.vp=0;idle=performance.now()};
  /* toucher : premier = choisir, second (ou « Ouvrir ») = ouvrir ; « ouverture directe » garde le geste v1 */
  const touche=i=>{if(i===focus||cfg().tn.direct)drop(i);else{setFocus(i);navigator.vibrate?.(6)}};
  function bind(){const host=$('sgHost');
    const xy=e=>[e.clientX,e.clientY];
    host.addEventListener('pointerdown',e=>{if(e.pointerType==='mouse'&&e.button!==0)return;if(e.target.closest('.sg-zoom'))return;downLab=e.target.closest?.('.sg-lab')||null;host.setPointerCapture?.(e.pointerId);ptrs.set(e.pointerId,xy(e));idle=performance.now();
      if(ptrs.size===2){const[a,b]=[...ptrs.values()];pinch={d:Math.hypot(a[0]-b[0],a[1]-b[1]),z:cam.tdist};drag=null}else{drag={x:e.clientX,y:e.clientY,t:performance.now(),lx:e.clientX,ly:e.clientY,lt:performance.now(),moved:false,seuil:e.pointerType==='mouse'?6:9};cam.vy=cam.vp=0}});
    host.addEventListener('pointermove',e=>{if(!ptrs.has(e.pointerId)){ // souris : survoler choisit, seulement si c'est la souris qui bouge (pas la balise)
        if(e.pointerType==='mouse'&&(e.movementX||e.movementY)&&!fall){const b=e.target.closest?.('.sg-lab');if(b&&+b.dataset.i!==focus)setFocus(+b.dataset.i)}return}
      ptrs.set(e.pointerId,xy(e));idle=performance.now();
      if(pinch&&ptrs.size===2){const[a,b]=[...ptrs.values()];cam.tdist=Math.max(5,Math.min(70,pinch.z*pinch.d/Math.max(20,Math.hypot(a[0]-b[0],a[1]-b[1]))));return}
      if(!drag)return;const dx=e.clientX-drag.lx,dy=e.clientY-drag.ly,now=performance.now(),dtt=Math.max(8,now-drag.lt);if(Math.hypot(e.clientX-drag.x,e.clientY-drag.y)>drag.seuil)drag.moved=true;
      cam.tyaw-=dx*.0065;cam.tpitch+=dy*.0055;cam.vy=-dx*.0065*16/dtt;cam.vp=dy*.0055*16/dtt;drag.lx=e.clientX;drag.ly=e.clientY;drag.lt=now});
    const up=e=>{if(!ptrs.has(e.pointerId))return;ptrs.delete(e.pointerId);if(ptrs.size<2)pinch=null;
      if(drag&&!ptrs.size){if(!drag.moved&&e.type==='pointerup'){const now=performance.now(),lb=downLab||(document.elementFromPoint(e.clientX,e.clientY)||e.target).closest?.('.sg-lab');downLab=null;if(lb){touche(+lb.dataset.i);drag=null;return}if(now-tapT<320){recentre();tapT=0}else tapT=now;cam.vy=cam.vp=0}
        else if(performance.now()-drag.lt>90){cam.vy=cam.vp=0}else{cam.vy=Math.max(-.12,Math.min(.12,cam.vy));cam.vp=Math.max(-.08,Math.min(.08,cam.vp))}drag=null}};
    host.addEventListener('pointerup',up);host.addEventListener('pointercancel',up);
    host.addEventListener('wheel',e=>{e.preventDefault();idle=performance.now();if(e.ctrlKey||Math.abs(e.deltaY)>=1)cam.tdist=Math.max(5,Math.min(70,cam.tdist*(1+e.deltaY*(e.ctrlKey?.01:.0015))))},{passive:false});
    $('sgL').addEventListener('click',e=>{const b=e.target.closest('.sg-lab');if(b&&e.detail===0)touche(+b.dataset.i)});
    addEventListener('resize',()=>{if(run)res()})}
  function start(L0,cur,go){if(!init())return false;onGo=go;plafond=Math.max(.4,Math.min(1,LS.get('omni.sgQ',1)));scale=Math.min(plafond,innerWidth<=760?.6:.75);dts=[];bad=0;res();build(L0);fall=null;flash=0;placeT=0;
    Object.assign(cam,{yaw:.6,tyaw:.6,pitch:.22,tpitch:innerWidth<=760?.3:.22,dist:24,tdist:innerWidth<=760?21:24,vy:0,vp:0});intro=still()?1:0;idle=performance.now();setFocus(Math.max(0,cur));zones();
    if(!run){run=true;last=0;raf=requestAnimationFrame(frame)}return true}
  function stop(){run=false;cancelAnimationFrame(raf);fall=null;ptrs.clear();drag=pinch=null}
  const libere=()=>{if(run||!cv)return;cv.width=cv.height=1;$('sgL').innerHTML='';ORB=[]};
  return{start,stop,libere,pause:p=>{if(p){run=false;cancelAnimationFrame(raf)}else if(!run&&ORB.length){run=true;last=0;raf=requestAnimationFrame(frame)}},step:d=>setFocus(focus+d,true),enter:()=>drop(focus),aller:r=>{const i=ORB.findIndex(o=>o.r===r);if(i>=0)setFocus(i,true)},zoom:f=>{cam.tdist=Math.max(5,Math.min(70,cam.tdist*f));idle=performance.now()},recentre,redo:()=>{dirty=true;zones()},
    cam:()=>({...cam,ptrs:ptrs.size,drag:!!drag,scale}),etat:()=>ORB.map((o,i)=>({r:o.r,full:o.full,fav:o.fav,on:i===focus,op:o.op,b:o.op?(b=>[b.left,b.top,b.right,b.bottom])(o.el.querySelector('.sg-in').getBoundingClientRect()):null})),supported:()=>init()};
})();
/* =========================================================
   ROUE CLASSIQUE + commandes communes
   ========================================================= */
const RU=(()=>{
  let n=1,step=360,pos=0,vel=0,target=null,raf=0,drag=null,lastIdx=-1,open=false,R=0,H=0,lastT=0,retour=null,secours=false;
  const el=()=>$('roue'),drum=()=>$('ruDrum');
  const idx=()=>((Math.round(pos)%n)+n)%n;
  function apercu(r,c){$('ruName').textContent=nom(r);$('ruSub').textContent=modInfo(r);$('ruIc').innerHTML=ic(MOD[r].i);const p=document.querySelector('.ru-panel');p.style.setProperty('--c',c||'var(--acc)');$('sgK').style.setProperty('--c',c||'var(--acc)');$('ruGo').setAttribute('aria-label','Ouvrir '+nom(r))}
  function build(){
    const d=drum(),mob=innerWidth<=760;n=ITEMS.length;step=360/n;H=mob?70:78;R=Math.round(H*1.12/2/Math.tan(Math.PI/n));
    d.innerHTML=ITEMS.map((r,i)=>`<button class="ru-it" data-i="${i}" style="transform:rotateX(${-i*step}deg) translateZ(${R}px)">${ic(MOD[r].i)}<b>${esc(nom(r))}</b><small>${esc(modInfo(r))}</small></button>`).join('');
    d.style.height=H+'px';
  }
  function paint(){
    drum().style.transform=`translateZ(${-R}px) rotateX(${pos*step}deg)`;
    const i=idx();if(i!==lastIdx){lastIdx=i;drum().querySelectorAll('.ru-it').forEach((b,j)=>b.classList.toggle('on',j===i));
      if(open&&lastT)navigator.vibrate?.(4);apercu(ITEMS[i])}
    // inclinaison douce des faces lointaines : opacité selon l'angle
    drum().querySelectorAll('.ru-it').forEach((b,j)=>{let a=((j-pos)%n+n)%n;if(a>n/2)a-=n;const v=Math.abs(a)/(n/4);b.style.opacity=String(Math.max(0,1-v*.75).toFixed(3))});
  }
  function loop(now){
    const dt=Math.min(.05,(now-(lastT||now))/1000);lastT=now;
    if(!drag){
      if(target==null&&Math.abs(vel)<.6)target=Math.round(pos);
      if(target!=null){const k=still()?1:1-Math.pow(.0009,dt);pos+=(target-pos)*k;vel=0;if(Math.abs(target-pos)<.002){pos=target;paint();raf=0;return}}
      else{pos+=vel*dt;vel*=Math.pow(.06,dt)}
    }
    paint();raf=requestAnimationFrame(loop);
  }
  const kick=()=>{if(!raf){lastT=0;raf=requestAnimationFrame(loop)}};
  function goTo(i){const cur=target??pos;let d=((i-cur)%n+n)%n;if(d>n/2)d-=n;target=Math.round(cur+d);kick()}
  let mode=LS.get('omni.ruMode','sg');
  const depart=()=>Math.max(0,ITEMS.indexOf(S.route));
  function setMode(m,garde=true){mode=m;if(garde)LS.set('omni.ruMode',m);const e=el();e.classList.toggle('sgm',m==='sg');$('ruMode').querySelector('span').textContent=m==='sg'?'Roue classique':'Trou noir';$('ruMode').querySelector('use').setAttribute('href',m==='sg'?'#i-wheel':'#i-orbit');
    e.setAttribute('aria-label',m==='sg'?'Trou noir : choisir un module':'Roue : choisir un module');
    $('ruHelp').textContent=m==='sg'?'Glisse pour tourner · pince pour zoomer · touche pour choisir':'Fais tourner la roue · touche la carte du centre pour ouvrir';
    $('sgHud').hidden=!(m==='sg'&&cfg().tn.expert);
    if(open){if(m==='sg'){cancelAnimationFrame(raf);raf=0;if(!SG.start(ITEMS,depart(),r=>hide(r)))repli()}else{SG.stop();SG.libere();build();lastIdx=-1;pos=target=depart();paint()}}}
  /* WebGL indisponible : roue classique pour cette fois, sans changer la préférence enregistrée */
  function repli(){if(!secours){secours=true;toast('Trou noir indisponible sur cet appareil : roue classique')}setMode('roue',false)}
  function show(m){
    if(open)return;ITEMS=items();retour=document.activeElement;open=true;const e=el();e.hidden=false;e.classList.remove('out');liste(false);options(false);document.documentElement.classList.add('immersif');
    if(m)mode=m;else mode=secours?'roue':LS.get('omni.ruMode','sg');setMode(mode,!!m);
    if(mode!=='sg'){const i=depart();pos=still()?i:i-n*.75;lastIdx=-1;target=i;paint();if(!still())kick();else{pos=i;paint()}}
    $('ruGo').focus({preventScroll:true});
  }
  function hide(go){
    if(!open)return;open=false;cancelAnimationFrame(raf);raf=0;SG.pause(true);document.documentElement.classList.remove('immersif');
    const e=el();e.classList.add('out');setTimeout(()=>{if(!open){e.hidden=true;e.classList.remove('out');SG.stop();SG.libere();drum().innerHTML=''}},still()?0:220);
    const r=typeof go==='string'?go:go?ITEMS[idx()]:null;if(r&&r!==S.route)location.hash='#'+r;else if(retour?.isConnected)retour.focus?.({preventScroll:true});retour=null;
  }
  /* liste complète, sans 3D */
  function liste(on){const L=$('ruList');L.hidden=!on;$('ruLst').setAttribute('aria-expanded',on);if(!on){if(open&&mode==='sg')SG.pause(false);return}options(false);if(mode==='sg')SG.pause(true);
    L.innerHTML=`<input type="search" id="ruQ" placeholder="Chercher un module" aria-label="Chercher un module" autocomplete="off"><div class="ru-li"></div>`;
    const q=$('ruQ'),out=L.querySelector('.ru-li'),z=s=>s.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g,''),go=()=>{const t=z(q.value.trim()),fv=favs();out.innerHTML=ITEMS.filter(r=>!t||z(nom(r)).includes(t)).sort((a,b)=>fv.includes(b)-fv.includes(a)).map(r=>`<button data-r="${r}">${ic(MOD[r].i)}<b>${esc(nom(r))}</b><small>${esc(modInfo(r))}</small></button>`).join('')||'<p>Aucun module à ce nom.</p>'};
    q.oninput=go;q.onkeydown=e=>{if(e.key==='Enter')out.querySelector('button')?.click();e.stopPropagation();if(e.key==='Escape')liste(false)};out.onclick=e=>{const b=e.target.closest('[data-r]');if(b)hide(b.dataset.r)};go();q.focus({preventScroll:true})}
  /* options : ce qui était affiché en permanence devient un choix */
  function options(on){const O=$('ruOpt');O.hidden=!on;$('ruSet').setAttribute('aria-expanded',on);if(!on)return;const t=cfg().tn,row=(k,a,b,v)=>`<label class="li"><span class="t">${a}<small>${b}</small></span><input type="checkbox" class="tgl" data-k="${k}" ${v?'checked':''}></label>`;
    O.innerHTML=row('direct','Ouvrir au premier toucher','Sinon : toucher choisit, « Ouvrir » ouvre',t.direct)+row('priv','Masquer les aperçus privés','Montants et documents',cfg().priv)+row('expert','Mode expert','Distance, inclinaison et qualité de rendu',t.expert)+`<button class="btn" data-k="centre">Recentrer la vue</button>`;
    O.onchange=e=>{const k=e.target.dataset.k,v=e.target.checked;if(k==='priv')setCfg({priv:v});else setCfg({tn:{...cfg().tn,[k]:v}});$('sgHud').hidden=!(mode==='sg'&&cfg().tn.expert);if(k==='priv')setTimeout(()=>{const r=mode==='sg'?SG.etat().find(x=>x.on)?.r:ITEMS[idx()];if(r)$('ruSub').textContent=modInfo(r)},0)};
    O.onclick=e=>{if(e.target.dataset.k==='centre'){SG.recentre();options(false)}}}
  {const e=el();
    e.addEventListener('pointerdown',ev=>{if(!$('ruOpt').hidden&&!ev.target.closest('#ruOpt,#ruSet'))options(false);if(mode==='sg'||ev.target.closest('.ru-x,.ru-panel,.ru-mode,.ru-bt,#ruList,#ruOpt'))return;drag={y:ev.clientY,p:pos,t:performance.now(),moved:false,last:ev.clientY,lt:performance.now()};vel=0;target=null;cancelAnimationFrame(raf);raf=0;e.setPointerCapture?.(ev.pointerId)});
    e.addEventListener('pointermove',ev=>{if(!drag)return;const dy=ev.clientY-drag.y;if(Math.abs(dy)>6)drag.moved=true;pos=drag.p-dy/H;const now=performance.now();if(now-drag.lt>0){vel=(drag.last-ev.clientY)/H/((now-drag.lt)/1000);drag.last=ev.clientY;drag.lt=now}paint()});
    const up=ev=>{const was=drag;drag=null;if(!was)return;
      if(!was.moved&&ev.type==='pointerup'){const tg=document.elementFromPoint(ev.clientX,ev.clientY)||ev.target,it=tg.closest('.ru-it');if(it){const i=+it.dataset.i;if(i===idx())hide(true);else goTo(i)}else if(!tg.closest('.ru-panel,.ru-drum'))hide();else{target=Math.round(pos);kick()}return}
      vel=Math.max(-14,Math.min(14,vel*.7));target=null;kick()};
    e.addEventListener('pointerup',up);e.addEventListener('pointercancel',up);
    e.addEventListener('wheel',ev=>{if(ev.target.closest('#ruList,#ruOpt'))return;ev.preventDefault();if(mode==='sg')return;target=Math.round(target??pos)+(ev.deltaY>0?1:-1)*(Math.abs(ev.deltaY)>140?2:1);kick()},{passive:false});
    $('ruGo').onclick=()=>mode==='sg'?SG.enter():hide(true);$('ruX').onclick=()=>hide();$('ruMode').onclick=()=>{liste(false);setMode(mode==='sg'?'roue':'sg')};$('sgZi').onclick=()=>SG.zoom(.75);$('sgZo').onclick=()=>SG.zoom(1.33);
    $('ruLst').onclick=()=>liste($('ruList').hidden);$('ruSet').onclick=()=>options($('ruOpt').hidden);
    $('ruPv').onclick=()=>mode==='sg'?SG.step(-1):goTo(Math.round(target??pos)-1);$('ruNx').onclick=()=>mode==='sg'?SG.step(1):goTo(Math.round(target??pos)+1);
    document.addEventListener('keydown',ev=>{if(!open)return;const T=document.activeElement?.tagName;
      if(ev.key==='Escape'){ev.preventDefault();ev.stopPropagation();if(!$('ruList').hidden)liste(false);else if(!$('ruOpt').hidden)options(false);else hide()}
      else if(T==='INPUT')return;
      else if(ev.key==='ArrowDown'||ev.key==='ArrowRight'){ev.preventDefault();$('ruNx').click()}else if(ev.key==='ArrowUp'||ev.key==='ArrowLeft'){ev.preventDefault();$('ruPv').click()}
      else if(mode==='sg'&&(ev.key==='+'||ev.key==='-')){ev.preventDefault();SG.zoom(ev.key==='+'?.75:1.33)}
      else if(ev.key==='Enter'){if(document.activeElement?.closest?.('.sg-lab,.ru-mode,.ru-x,.ru-bt,#ruList,#ruOpt,.sg-zoom'))return;ev.preventDefault();$('ruGo').click()}
      else if(ev.key==='Tab'){const F=[...el().querySelectorAll('button,input')].filter(x=>x.offsetParent!==null&&x.style.visibility!=='hidden'),i=F.indexOf(document.activeElement);if(F.length&&(i<0||(!ev.shiftKey&&i===F.length-1)||(ev.shiftKey&&i===0))){ev.preventDefault();F[ev.shiftKey?F.length-1:0].focus()}}},true);
    addEventListener('resize',()=>{if(open&&mode!=='sg'){build();lastIdx=-1;paint()}});
  }
  return{show,hide,apercu,secours:repli,isOpen:()=>open,mode:setMode,SG};
})();
return RU;
};
