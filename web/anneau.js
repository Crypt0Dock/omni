/* L'anneau : la journée sur un cadran de verre de 24 h. Midi en haut, minuit en bas, la perle est l'heure affichée.
   Deux couches : un cadran peint à plat (graduations, rendez-vous, pluie), refait seulement quand les données changent,
   et un corps de verre calculé par la carte graphique, sur lequel ce cadran est plaqué. Sans WebGL, une version peinte
   en 2D garde la même géométrie. Le moteur ne lance aucune boucle : c'est la page (module AN) qui décide quand dessiner. */
window.OrynAnneau=(opt={})=>{
  const DY=.085,TAU=Math.PI*2,D=document.documentElement;
  let cv=document.createElement('canvas'),gl=null,c2=null;
  try{gl=opt.plat?null:cv.getContext('webgl',{alpha:true,premultipliedAlpha:true,antialias:false,depth:false,stencil:false})}catch(e){}
  const N=1024,plan=document.createElement('canvas');plan.width=plan.height=N;const c=plan.getContext('2d');
  /* Pose de l'anneau : roulis (dans l'image), bascule (profondeur). Les mêmes valeurs servent au dessin et aux touchers. */
  const st={roll:.60,tilt:-.80,dx:0,dy:0,der:0,h:12,nuit:0,t:3,W:0,H:0,mg:0,sale:true,pal:null,q:1};
  const VS='attribute vec2 p;void main(){gl_Position=vec4(p,0.,1.);}';
  const FS=`precision highp float;
uniform vec2 uR;uniform float uY,uK,uT,uA,uL,uN;uniform mat3 uM;uniform vec3 c1,c2,c3,c4,ink;uniform sampler2D uC;
const float R=.905,HW=.085,HD=.15,RR=.062;
float bx(vec2 q){vec2 d=abs(q)-vec2(HW,HD)+RR;return length(max(d,0.))+min(max(d.x,d.y),0.)-RR;}
float sd(vec3 p){return bx(vec2(length(p.xy)-R,p.z+HD-.02));}
vec3 nr(vec3 p){vec2 e=vec2(.0016,0.);return normalize(vec3(sd(p+e.xyy)-sd(p-e.xyy),sd(p+e.yxy)-sd(p-e.yxy),sd(p+e.yyx)-sd(p-e.yyx)));}
float h1(vec3 p){return fract(sin(dot(p,vec3(12.99,78.23,37.72)))*43758.55);}
float ns(vec3 p){vec3 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);
 return mix(mix(mix(h1(i),h1(i+vec3(1,0,0)),f.x),mix(h1(i+vec3(0,1,0)),h1(i+vec3(1,1,0)),f.x),f.y),mix(mix(h1(i+vec3(0,0,1)),h1(i+vec3(1,0,1)),f.x),mix(h1(i+vec3(0,1,1)),h1(i+vec3(1,1,1)),f.x),f.y),f.z);}
float lob(vec2 a,vec2 b,float w){return exp(-(1.-dot(a,normalize(b)))/w);}
float sp(vec3 d,vec3 a,float w){return exp(-(1.-dot(d,normalize(a)))/w);}
/* La lumière autour du verre : quatre sources colorées de l'ambiance et deux néons blancs très fins. */
vec3 env(vec3 d){
 vec3 o=c1*sp(d,vec3(-.95,-.35,.25),.16)*1.5+c3*sp(d,vec3(.75,.75,.2),.15)*1.35+c2*sp(d,vec3(.25,-.95,.1),.17)*1.25+c2*sp(d,vec3(-.35,.9,.3),.10)*.75+c4*sp(d,vec3(.95,-.35,-.1),.045)*1.0;
 float l=abs(d.y*.8+d.x*.35-.42);o+=ink*.9*exp(-l*l*420.)*smoothstep(-.6,.5,d.x+d.z);
 l=abs(d.x*.9-d.y*.3+.55);o+=ink*.55*exp(-l*l*500.);
 return o;}
void main(){
 vec2 s=(gl_FragCoord.xy-.5*uR)/uK-vec2(0.,uY);
 vec3 ro=uM*vec3(s,3.),rd=uM*vec3(0.,0.,-1.);
 vec3 col=vec3(0.);float al=0.;float px=1./uK;
 // halo autour de l'anneau
 float tz=-ro.z/rd.z;vec3 pp=ro+rd*tz;float r=length(pp.xy);
 vec2 nd=pp.xy/max(r,.001);vec3 hc=mix(c1,c3,smoothstep(-.8,.8,nd.x*.8+nd.y*.6));hc=mix(hc,c2,.55*smoothstep(.1,1.,abs(nd.x*.6-nd.y*.8)));
 float ho=max(r-1.,0.),hi=max(.62-r,0.);
 float halo=(r>.8?.28*exp(-ho*7.)+.09*exp(-ho*2.4):.10*exp(-hi*9.))*(1.-uL*.55);vec2 eb=abs(gl_FragCoord.xy/uR-.5)*2.;eb*=eb;halo*=1.-smoothstep(.45,1.,sqrt(dot(eb*eb,vec2(1.))));
 col+=hc*mix(halo,1.,uL);al+=halo*.42*uL;
 // verre : on entre, on traverse, on sort, chaque couleur plie un peu différemment
 float t=2.4,dm=1e3;bool hit=false;vec3 p;
 vec2 pb=(ro+rd*((-.30-ro.z)/rd.z)).xy,sg=pb-pp.xy;float sm=length(pp.xy+sg*clamp(-dot(pp.xy,sg)/max(dot(sg,sg),1e-5),0.,1.));
 if(sm<1.03&&max(r,length(pb))>.78)for(int i=0;i<54;i++){p=ro+rd*t;float d=sd(p);dm=min(dm,d);if(d<.0009){hit=true;break;}t+=d*.92;if(t>4.2)break;}
 float cov=hit?1.:clamp(1.-dm/(px*1.3),0.,1.);
 if(cov>0.){
  if(!hit){t=3.;}
  vec3 n=nr(p);float ndv=clamp(dot(n,-rd),0.,1.),fr=.04+.96*pow(1.-ndv,4.2);
  float w=ns(p*3.1+vec3(0.,0.,uT*.10))-.5,w2=ns(p*6.3+vec3(uT*.07,3.,0.))-.5;
  vec3 nn=normalize(n+vec3(w,w2,w-w2)*.34);
  vec3 q=refract(rd,nn,1./1.42);vec3 pi=p+q*.012;float ti=0.;
  for(int i=0;i<40;i++){float d=-sd(pi+q*ti);if(d<.0010)break;ti+=max(d,.002);}
  vec3 po=pi+q*ti,m=-nr(po);m=normalize(m+vec3(w2,-w,w)*.22);
  vec3 o1=refract(q,m,1.38);if(dot(o1,o1)<.01)o1=reflect(q,m);
  vec3 o2=refract(q,m,1.43);if(dot(o2,o2)<.01)o2=reflect(q,m);
  vec3 o3=refract(q,m,1.48);if(dot(o3,o3)<.01)o3=reflect(q,m);
  vec3 tr=vec3(env(o1).r,env(o2).g,env(o3).b);
  vec3 rf=env(reflect(rd,n));
  float na=ns(vec3(p.xy*2.3,p.z*3.+uT*.06)),nb=ns(vec3(p.yx*4.7+na*2.2,p.z*7.-uT*.05)),fl=smoothstep(.46,.92,na*.55+nb*.6);
  vec2 sc0=normalize(s);
  vec3 lq=c1*lob(sc0,vec2(-.93,-.36),.42)+c2*lob(sc0,vec2(-.20,-.98),.34)*1.1+c3*lob(sc0,vec2(.86,.50),.42)+c4*lob(sc0,vec2(.62,-.78),.10)*.75+c2*lob(sc0,vec2(-.45,.89),.26)*.55+c1*lob(sc0,vec2(-.62,-.79),.10)*.5;
  float a=atan(p.y,p.x);vec3 teinte=mix(c1,c3,smoothstep(-.8,.8,p.x*.8+p.y*.6));
  float vei=.5+.5*sin(a*3.+w*7.+ti*9.+p.z*14.+uT*.12);vei=vei*vei;
  vec3 g=tr*(.22+.80*vei+.30*w)*.8+lq*(fl*.74+.03+.42*fr)+rf*(.24+1.1*fr)+ink*pow(fr,1.6)*.40;
  // arêtes : un filet de lumière là où le verre tourne
  float ed=smoothstep(.55,1.,1.-ndv);g+=mix(teinte,ink,.55)*ed*.30;
  g=g/(1.+max(max(g.r,g.g),g.b)*.32);
  float ga=mix(.86,.52+.42*fr,uL);if(uL>.5)g=mix(vec3(.955,.975,1.),clamp(lq*.95+teinte*.12,0.,1.),clamp(.16+fl*.42+.62*fr,0.,.9))+vec3(.5)*smoothstep(.55,1.,rf.g)*.3;
  col=mix(col,g,cov*mix(1.,.9,uL));al=mix(al,ga,cov);}
 // cadran : une couronne de métal sombre posée devant le verre
 float ri=.585,re=.842;float aa=px*1.4;
 float k=smoothstep(ri-aa,ri+aa,r)*(1.-smoothstep(re-aa,re+aa,r));
 // tranche intérieure
 vec3 p2=ro+rd*((-.07-ro.z)/rd.z);float r2=length(p2.xy);float tr2=(1.-smoothstep(ri-aa,ri+aa,r))*smoothstep(ri-aa,ri+aa,r2);
 vec3 tc=mix(vec3(.015,.018,.03),hc*.35,.5)+hc*.5*pow(clamp(dot(nd,normalize(vec2(.5,-.8))),0.,1.),2.);
 col=mix(col,tc,tr2*(1.-uL*.6));al=mix(al,.92-uL*.5,tr2);
 if(k>0.){
  vec3 n=normalize(vec3(nd*mix(.16,-.10,(r-ri)/(re-ri)),1.)),v=-rd,hv=reflect(rd,n);
  float an=pow(abs(dot(normalize(vec3(-nd.y,nd.x,0.)),normalize(hv+vec3(0.,0.,.001)))),2.);
  float br=.5+.5*ns(vec3(r*260.,nd*1.4));                                  // métal brossé
  vec3 base=mix(vec3(.030,.034,.050),vec3(.93,.95,.985),uL);
  float A1=smoothstep(.10,1.,dot(nd,normalize(vec2(-.82,-.58)))),A2=smoothstep(.10,1.,dot(nd,normalize(vec2(.72,.70)))),A3=smoothstep(.55,1.,dot(nd,normalize(vec2(-.55,.83)))),A4=smoothstep(.6,1.,dot(nd,normalize(vec2(.62,-.78))));
  vec3 lm=c1*A1*A1*.50+c3*A2*A2*.46+c2*A3*.12+c2*A4*.10;
  vec3 m=base+lm*(.62+.46*br)*(mix(1.,.36,uL))+ink*(an*.05+.028)*br*(1.-uL);
  m+=ink*.05*smoothstep(.9,0.,r)*(1.-uL);
  // filets des bords
  float f1=exp(-pow((r-ri)/.006,2.)),f2=exp(-pow((r-re)/.007,2.));m+=mix(hc,ink,.5)*(f1*.55+f2*.75)*mix(1.,.5,uL);
  // le cadran peint
  vec4 ca=texture2D(uC,vec2(.5+pp.x*.5,.5+pp.y*.5));m=m*(1.-ca.a)+ca.rgb;
  col=mix(col,m,k);al=mix(al,mix(.94,.80,uL),k);}
 // la perle
 float ang=uA;vec3 pc=vec3(cos(ang)*.842,sin(ang)*.842,.085);vec3 oc=ro-pc;float b=dot(oc,rd),c0=dot(oc,oc)-.062*.062,di=b*b-c0;
 vec3 q3=ro+rd*(-b);float ds=length(q3-pc);
 float gp=(.55*exp(-max(ds-.05,0.)*17.)+.20*exp(-ds*5.));vec3 gc=mix(hc,ink,.35);col+=gc*gp*(1.-uL);al=max(al,gp*.5*uL);
 if(ds<.064){vec3 pn=normalize(ro+rd*(-b-sqrt(max(di,0.)))-pc);float c5=smoothstep(.0635,.0605,ds);float f=pow(1.-clamp(dot(pn,-rd),0.,1.),2.2);
  float li=.62+.38*dot(pn,normalize(uM*vec3(-.45,.6,.7)));vec3 ns3=mix(mix(vec3(1.,.97,.93),vec3(.80,.86,1.),uN),mix(c3,ink,.4),f*.8)*li+c1*f*.35*clamp(-pn.x*.5+.5,0.,1.);ns3+=vec3(1.)*pow(clamp(dot(pn,normalize(uM*vec3(-.4,.5,.85))),0.,1.),40.)*.7;
  col=mix(col,ns3,c5);al=mix(al,1.,c5);}
 al=clamp(max(al,max(max(col.r,col.g),col.b)*mix(.9,.0,uL)),0.,1.);
 col=min(col,vec3(1.));if(uL>.5)col*=al;
 gl_FragColor=vec4(col,al);}`;
  let U=null,tex=null,pret=false,P=null;
  /* Compilation en parallèle quand le navigateur sait le faire : la page ne se fige pas pendant ce temps. */
  function prep(){pret=false;if(!gl)return;P=gl.createProgram();const S=[[gl.VERTEX_SHADER,VS],[gl.FRAGMENT_SHADER,FS]].map(([k,s])=>{const o=gl.createShader(k);gl.shaderSource(o,s);gl.compileShader(o);gl.attachShader(P,o);return o});gl.linkProgram(P);
    const x=gl.getExtension('KHR_parallel_shader_compile'),fin=()=>{if(gl.isContextLost())return;if(!gl.getProgramParameter(P,gl.LINK_STATUS)){console.warn('anneau',S.map(o=>gl.getShaderInfoLog(o)).join(' ')||gl.getProgramInfoLog(P));plat();return}
      gl.useProgram(P);const b=gl.createBuffer();gl.bindBuffer(gl.ARRAY_BUFFER,b);gl.bufferData(gl.ARRAY_BUFFER,new Float32Array([-1,-1,3,-1,-1,3]),gl.STATIC_DRAW);const l=gl.getAttribLocation(P,'p');gl.enableVertexAttribArray(l);gl.vertexAttribPointer(l,2,gl.FLOAT,false,0,0);
      const m={};U=k=>m[k]||(m[k]=gl.getUniformLocation(P,k));tex=gl.createTexture();gl.bindTexture(gl.TEXTURE_2D,tex);gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL,true);gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL,true);
      gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_S,gl.CLAMP_TO_EDGE);gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_T,gl.CLAMP_TO_EDGE);gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MIN_FILTER,gl.LINEAR_MIPMAP_LINEAR);
      const a=gl.getExtension('EXT_texture_filter_anisotropic');if(a)gl.texParameterf(gl.TEXTURE_2D,a.TEXTURE_MAX_ANISOTROPY_EXT,4);pret=true;peindre();opt.pret?.()};
    if(!x){fin();return}const voir=()=>{if(gl.isContextLost())return;gl.getProgramParameter(P,x.COMPLETION_STATUS_KHR)?fin():setTimeout(voir,16)};voir()}
  /* Pas de WebGL, ou une carte graphique qui refuse le programme : même anneau, peint en 2D sur un canvas neuf. */
  function plat(){const n=document.createElement('canvas');n.className=cv.className;cv.replaceWith(n);cv=n;gl=null;c2=cv.getContext('2d');pret=!!c2;taille();if(st.pal)peindre();opt.pret?.()}
  function ecoute(){cv.addEventListener('webglcontextlost',e=>{e.preventDefault();pret=false});cv.addEventListener('webglcontextrestored',()=>prep())}
  // rotation plan → écran : roulis · bascule · (petites inclinaisons du téléphone)
  function mat(){const a=st.roll,b=st.tilt+st.dy,g=st.dx,ca=Math.cos(a),sa=Math.sin(a),cb=Math.cos(b),sb=Math.sin(b),cg=Math.cos(g),sg=Math.sin(g);
    // écran = Rz(a)·Ry(g)·Rx(b) · plan, puis on « déroule » le cadran pour que midi reste en haut
    const m=[[ca*cg,ca*sg*sb-sa*cb,ca*sg*cb+sa*sb],[sa*cg,sa*sg*sb+ca*cb,sa*sg*cb-ca*sb],[-sg,cg*sb,cg*cb]],u=st.der,cu=Math.cos(u),su=Math.sin(u);
    return m.map(r=>[r[0]*cu+r[1]*su,-r[0]*su+r[1]*cu,r[2]])}
  function caler(){st.der=0;const m=mat(),a=m[0][0],b=m[0][1],c=m[1][0],d=m[1][1],k=a*d-b*c;st.der=Math.atan2(a/k,-b/k)-Math.PI/2}
  const ech=()=>Math.min(st.W/2.36,(st.H-2*st.mg)/1.98)*(opt.zoom||1);
  /* angle du cadran pour une heure (0–24) : midi en haut, sens horaire */
  const angle=h=>Math.PI/2-(h-12)/24*TAU;
  /* positions rendues dans le repère de la zone (la toile la dépasse de « mg » en haut et en bas, pour que le halo s'éteigne sans être coupé) */
  function pos(h,r=.842,z=.085){const m=mat(),a=angle(h),x=Math.cos(a)*r,y=Math.sin(a)*r,k=ech();return{x:st.W/2+(m[0][0]*x+m[0][1]*y+m[0][2]*z)*k,y:st.H/2-st.mg-(m[1][0]*x+m[1][1]*y+m[1][2]*z+DY)*k}}
  /* point de l'écran → { h, r } sur le cadran */
  function lire(X,Y){const m=mat(),k=ech(),x=(X-st.W/2)/k,y=-(Y+st.mg-st.H/2)/k-DY,a=m[0][0],b=m[0][1],c=m[1][0],d=m[1][1],dt=a*d-b*c,u=(d*x-b*y)/dt,v=(-c*x+a*y)/dt;return{h:((12-(Math.atan2(v,u)-Math.PI/2)/TAU*24)%24+24)%24,r:Math.hypot(u,v)}}
  function taille(w0,h0){const r=w0?{width:w0,height:h0}:{width:st.W,height:st.H},d=Math.min(2,devicePixelRatio||1)*st.q;if(!r.width)return false;st.W=r.width;st.H=r.height;const w=Math.round(r.width*d),h=Math.round(r.height*d);if(cv.width!==w||cv.height!==h){cv.width=w;cv.height=h}st.sale=true;return true}
  const rgb=s=>{s=String(s).trim();if(s[0]==='#'){let h=s.slice(1);if(h.length===3)h=[...h].map(x=>x+x).join('');const n=parseInt(h,16);return[(n>>16&255)/255,(n>>8&255)/255,(n&255)/255]}const m=s.match(/[\d.]+/g)||[1,1,1];return m.slice(0,3).map(x=>x/255)};
  function pal(){const s=getComputedStyle(D),g=k=>s.getPropertyValue(k);st.pal={c1:rgb(g('--an1')||'#2fe3cf'),c2:rgb(g('--an2')||'#8b5cff'),c3:rgb(g('--an3')||'#ff5fd2'),c4:rgb(g('--an4')||'#ffc65a'),ink:rgb(g('--ink')||'#fff'),l:D.dataset.look==='givre'?1:0};peindre()}
  /* ---- le cadran à plat ---- */
  let dat={arcs:[],pluie:[],jour:null,nums:[[12,'12'],[18,'18'],[0,'0'],[6,'6']],pas:96,gros:8,zero:0};
  function peindre(){if(!st.pal)return;const P=st.pal,css=(v,a=1)=>`rgba(${v.map(x=>Math.round(x*255)).join()},${a})`,O=N/2,X=(h,r)=>O+Math.cos(angle(h))*r*O,Y=(h,r)=>O-Math.sin(angle(h))*r*O;c.clearRect(0,0,N,N);
    const arc=(h0,h1,r,w,co,cap='butt')=>{c.beginPath();c.lineCap=cap;c.arc(O,O,r*O,-angle(h0),-angle(h1)+(angle(h1)>angle(h0)?TAU:0));c.strokeStyle=co;c.lineWidth=w*O;c.stroke()};
    // rendez-vous : une incrustation lumineuse
    dat.arcs.forEach(a=>{const h1=Math.max(a.h1,a.h0+.28);if(a.c==='fin'){arc(a.h0,h1,.796,.010,css(P.ink,.30),'round');return}
      const co=a.c==='cur'?P.c1:a.c==='suite'?P.ink:P.c2,f=a.c==='cur'?1:a.c==='suite'?.95:.8;
      c.save();c.shadowColor=css(co,.9);c.shadowBlur=26;arc(a.h0,h1,.713,.150,css(co,.26*f));c.restore();arc(a.h0,h1,.713,.150,css(co,.16*f));
      c.save();c.shadowColor=css(co,1);c.shadowBlur=14;arc(a.h0,h1,.796,.020,css(co,f),'round');c.restore();arc(a.h0,h1,.796,.010,css(P.l?co:P.ink,.9*f),'round')});
    // pluie prévue : un pointillé bleu au bord intérieur
    dat.pluie.forEach(h=>{for(let i=0;i<4;i++){const x=h+i/4+.125;c.beginPath();c.arc(X(x,.622),Y(x,.622),4.4,0,TAU);c.fillStyle=css(P.l?P.c1:[.55,.80,1],.9);c.fill()}});
    // graduations : plus claires le jour, plus discrètes la nuit
    const n=dat.pas;for(let i=0;i<n;i++){const h=(dat.zero+i/n*24)%24,g=i%dat.gros===0;if(dat.nums.some(x=>{const d=Math.abs(x[0]-h);return Math.min(d,24-d)<(dat.vide||.52)}))continue;const nuit=dat.jour&&(h<dat.jour[0]||h>dat.jour[1]),m=dat.gros%2===0&&i%(dat.gros/2)===0;
      const r0=g?.655:m?.700:.708,r1=.752;c.beginPath();c.lineCap='round';c.moveTo(X(h,r0),Y(h,r0));c.lineTo(X(h,r1),Y(h,r1));c.lineWidth=g?6:3;c.strokeStyle=css(P.ink,(g?.98:.62)*(nuit?.62:1));c.stroke()}
    c.textAlign='center';c.textBaseline='middle';c.fillStyle=css(P.ink,.96);c.font=`400 ${dat.num||34}px Michroma, sans-serif`;
    dat.nums.forEach(([h,s])=>{const a=angle(h);c.save();c.translate(X(h,.706),Y(h,.706));{const m=mat(),a=m[0][0],b=m[0][1],d=m[1][0],e=m[1][1],k=a*e-b*d;c.transform(e/k,d/k,b/k,a/k,0,0)}c.fillText(s,0,2);c.restore()});
    if(gl&&pret){gl.bindTexture(gl.TEXTURE_2D,tex);gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA,gl.RGBA,gl.UNSIGNED_BYTE,plan);gl.generateMipmap(gl.TEXTURE_2D)}st.sale=true}
  function dessine(){if(!pret||!st.W||!st.pal)return false;if(c2)return peint();const m=mat(),d=cv.width/st.W,P=st.pal;gl.viewport(0,0,cv.width,cv.height);
    // la matrice du shader va de l'écran vers le plan : la transposée
    gl.uniformMatrix3fv(U('uM'),false,new Float32Array([m[0][0],m[0][1],m[0][2],m[1][0],m[1][1],m[1][2],m[2][0],m[2][1],m[2][2]]));
    gl.uniform2f(U('uR'),cv.width,cv.height);gl.uniform1f(U('uK'),ech()*d);gl.uniform1f(U('uY'),DY);gl.uniform1f(U('uT'),st.t);gl.uniform1f(U('uA'),angle(st.h));gl.uniform1f(U('uL'),P.l);gl.uniform1f(U('uN'),st.nuit);
    for(const k of['c1','c2','c3','c4','ink'])gl.uniform3fv(U(k),P[k]);gl.uniform1i(U('uC'),0);gl.clearColor(0,0,0,0);gl.clear(gl.COLOR_BUFFER_BIT);gl.drawArrays(gl.TRIANGLES,0,3);st.sale=false;return true}
  /* La version 2D : tranche en plusieurs passes décalées, cadran plaqué par la même matrice, perle en dégradé. */
  function peint(){const m=mat(),d=cv.width/st.W,k=ech()*d,X0=cv.width/2,Y0=cv.height/2,P=st.pal,css=(v,a)=>`rgba(${v.map(x=>Math.round(x*255)).join()},${a})`,
      pose=(z,s=1)=>c2.setTransform(m[0][0]*k,-m[1][0]*k,s*m[0][1]*k,-s*m[1][1]*k,X0+m[0][2]*z*k,Y0-(m[1][2]*z+DY)*k),
      iris=a=>{const L=[P.c2,P.c1,P.c1,P.c2,P.c3,P.c3,P.c2];if(!c2.createConicGradient)return css(P.c2,a);const g=c2.createConicGradient(-st.der+.6,0,0);L.forEach((v,i)=>g.addColorStop(i/(L.length-1),css(v,a)));return g},
      rond=(r,w,s)=>{c2.beginPath();c2.arc(0,0,r,0,TAU);c2.lineWidth=w;c2.strokeStyle=s;c2.stroke()};
    c2.setTransform(1,0,0,1,0,0);c2.clearRect(0,0,cv.width,cv.height);
    pose(-.12);if(!P.l)for(let i=5;i;i--)rond(.905,.17+i*.05,iris(.035));
    for(let i=7;i>=0;i--){pose(-.27+i*.036);rond(.905,.168,iris(P.l?.10:.085))}
    pose(-.27);rond(.985,.008,css(P.ink,.30));pose(.01);rond(.985,.010,css(P.ink,.62));rond(.846,.010,iris(.9));
    c2.beginPath();c2.arc(0,0,.842,0,TAU);c2.arc(0,0,.585,0,TAU,true);c2.fillStyle=P.l?'rgba(246,250,255,.92)':'rgba(9,10,15,.95)';c2.fill();c2.fillStyle=iris(P.l?.12:.26);c2.fill();rond(.585,.008,iris(.8));
    pose(.01,-1);c2.drawImage(plan,-1,-1,2,2);c2.setTransform(1,0,0,1,0,0);
    const p=pos(st.h),x=p.x*d,y=(p.y+st.mg)*d,R=.062*k,h=c2.createRadialGradient(x,y,R*.5,x,y,R*2.6);h.addColorStop(0,css(P.ink,P.l?.2:.45));h.addColorStop(1,css(P.ink,0));c2.fillStyle=h;c2.beginPath();c2.arc(x,y,R*2.6,0,TAU);c2.fill();
    const b=c2.createRadialGradient(x-R*.35,y-R*.4,R*.1,x,y,R);b.addColorStop(0,'#fff');b.addColorStop(1,st.nuit>.5?'#aebbe0':'#cfc8c4');c2.fillStyle=b;c2.beginPath();c2.arc(x,y,R,0,TAU);c2.fill();st.sale=false;return true}
  caler();
  return{st,pos,lire,taille,pal,peindre,dessine,ech,set:x=>{Object.assign(dat,x);peindre()},DY,
    monte(h){if(cv.parentNode!==h){h.append(cv);st.sale=true}},lance(){gl?(ecoute(),prep()):plat()},get pret(){return pret},get plat(){return!!c2},get toile(){return cv}};
};
