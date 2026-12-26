/* L'anneau de Focus : un cadran de verre, la perle est le temps écoulé. Deux couches : l'anneau, avec le cadran peint à plat plaqué dessus,
   et son halo, ajouté à la fin. Sans WebGL 2, une version peinte en 2D garde la même géométrie.
   Le moteur ne lance aucune boucle : c'est la page (module AN) qui dessine. */
window.OrynAnneau=(opt={})=>{
  const DY=.085,TAU=Math.PI*2,D=document.documentElement;
  let cv=document.createElement('canvas'),gl=null,c2=null;
  try{gl=opt.plat?null:cv.getContext('webgl2',{alpha:true,premultipliedAlpha:true,antialias:false,depth:false,stencil:false})}catch(e){}
  /* Grand écran (souris ou pavé) : cadran peint deux fois plus fin, anneau calculé 1,4 fois plus finement que l'écran puis réduit (arêtes et reflets sans escaliers).
     Le halo garde ses toiles d'avant, donc sa largeur. Si la carte peine, st.q baisse, comme sur téléphone (module AN). */
  const GRAND=matchMedia('(hover:hover) and (pointer:fine)').matches;
  const N=1024,FN=GRAND?2:1,plan=document.createElement('canvas');plan.width=plan.height=N*FN;const c=plan.getContext('2d');c.scale(FN,FN);let base=null;
  /* Pose de l'anneau : roulis (dans l'image), bascule (profondeur). Les mêmes valeurs servent au dessin et aux touchers.
     La toile dépasse la zone de l'anneau : « mt » au-dessus, « mb » en dessous, « ml » et « mr » sur les côtés. */
  const st={roll:.60,tilt:-.80,dx:0,dy:0,der:0,h:12,nuit:0,t:3,W:0,H:0,mt:0,mb:0,ml:0,mr:0,sale:true,pal:null,q:1,
    lib:null};
  const VS='#version 300 es\nin vec2 p;out vec2 v;void main(){v=p*.5+.5;gl_Position=vec4(p,0.,1.);}';
  const TT=`#version 300 es
precision highp float;precision highp sampler2D;in vec2 v;out vec4 o;
float h1(vec3 p){p=fract(p*vec3(.1031,.1030,.0973));p+=dot(p,p.yxz+33.33);return fract((p.x+p.y)*p.z);}
float ns(vec3 p){vec3 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);
 return mix(mix(mix(h1(i),h1(i+vec3(1,0,0)),f.x),mix(h1(i+vec3(0,1,0)),h1(i+vec3(1,1,0)),f.x),f.y),mix(mix(h1(i+vec3(0,0,1)),h1(i+vec3(1,0,1)),f.x),mix(h1(i+vec3(0,1,1)),h1(i+vec3(1,1,1)),f.x),f.y),f.z);}
`;
  /* ---- L'anneau. alpha de sortie = ce qui doit rayonner (halo). ---- */
  const FA=TT.replace('out vec4 o;','layout(location=0)out vec4 o;layout(location=1)out vec4 oE;')+`uniform vec2 uR,uC0;uniform float uY,uK,uT,uA,uL,uN,uEt;uniform vec3 uSd,uSc;uniform mat3 uM,uE;uniform float uLi;uniform vec3 c1,c2,c3,c4,ink;uniform sampler2D uC;
const float R=.905,HW=.085,HD=.15,RR=.062;
float bx(vec2 q){vec2 d=abs(q)-vec2(HW,HD)+RR;return length(max(d,0.))+min(max(d.x,d.y),0.)-RR;}
float sd(vec3 p){return bx(vec2(length(p.xy)-R,p.z+HD-.02));}
vec3 nr(vec3 p){vec2 e=vec2(.0016,0.);return normalize(vec3(sd(p+e.xyy)-sd(p-e.xyy),sd(p+e.yxy)-sd(p-e.yxy),sd(p+e.yyx)-sd(p-e.yyx)));}
float lob(vec2 a,vec2 b,float w){return exp(-(1.-dot(a,normalize(b)))/w);}
float sp(vec3 d,vec3 a,float w){return exp(-(1.-dot(d,normalize(a)))/w);}
/* La lumière autour du verre : quatre sources colorées de l'ambiance et deux néons blancs très fins. */
vec3 env(vec3 d0){vec3 d=uE*d0;   // les lampes restent dans la pièce : quand l'anneau tourne, ses reflets glissent
 vec3 o=c1*sp(d,vec3(-.95,-.35,.25),.16)*1.5+c3*sp(d,vec3(.75,.75,.2),.15)*1.35+c2*sp(d,vec3(.25,-.95,.1),.17)*1.25+c2*sp(d,vec3(-.35,.9,.3),.10)*.75+c4*sp(d,vec3(.95,-.35,-.1),.045)*1.0;
 float l=abs(d.y*.8+d.x*.35-.42);o+=ink*.9*exp(-l*l*420.)*smoothstep(-.6,.5,d.x+d.z);
 l=abs(d.x*.9-d.y*.3+.55);o+=ink*.55*exp(-l*l*500.);
 return o;}
float et(vec2 q,float s,float seuil){q*=s;vec2 i=floor(q),f=fract(q)-.5-(vec2(h1(vec3(i,1.)),h1(vec3(i,2.)))-.5)*.6;float r=h1(vec3(i,3.));return r>seuil?pow(max(0.,1.-length(f)*3.4),3.)*(.10+1.1*pow(h1(vec3(i,5.)),7.))*(.75+.25*sin(uT*(1.+3.*h1(vec3(i,6.)))+r*90.)):0.;}
void main(){
 vec2 s=(gl_FragCoord.xy-uC0)/uK-vec2(0.,uY);
 vec3 fd=vec3(0.);if(uEt>0.){vec2 q=gl_FragCoord.xy/uR.x+vec2(uT*.0006,0.);fd+=uEt*(vec3(.82,.90,1.)*et(q,46.,.90)+vec3(1.,.9,.8)*et(q+7.,24.,.95)*1.3);}
 vec3 ro=uM*vec3(s,3.),rd=uM*vec3(0.,0.,-1.);
 vec3 col=vec3(0.);float al=0.;float px=1./uK;
 // halo autour de l'anneau
 float tz=-ro.z/(abs(rd.z)<1e-3?1e-3:rd.z);bool dev=rd.z<0.;vec3 pp=ro+rd*tz;float r=length(pp.xy);
 vec2 nd=pp.xy/max(r,.001);vec3 hc=mix(c1,c3,smoothstep(-.8,.8,nd.x*.8+nd.y*.6));hc=mix(hc,c2,.55*smoothstep(.1,1.,abs(nd.x*.6-nd.y*.8)));
 float ho=max(r-1.,0.),hi=max(.62-r,0.);
 float halo=(r>.8?.28*exp(-ho*7.)+.09*exp(-ho*2.4):.10*exp(-hi*9.))*(1.-uL*.55);vec2 eb=abs(gl_FragCoord.xy-uC0)/vec2(.5*uR.x,uK*1.45);eb*=eb;halo*=(1.-smoothstep(.45,1.,sqrt(dot(eb*eb,vec2(1.)))));
 col+=hc*mix(halo,1.,uL);al+=halo*.42*uL;
 // verre : on entre, on traverse, on sort, chaque couleur plie un peu différemment
 float t=uLi>0.?1.85:2.4,dm=1e3;bool hit=false;vec3 p;
 vec2 pb=(ro+rd*((-.30-ro.z)/rd.z)).xy,sg=pb-pp.xy;float sm=length(pp.xy+sg*clamp(-dot(pp.xy,sg)/max(dot(sg,sg),1e-5),0.,1.));
 vec3 pq=ro-rd*dot(ro,rd);
 if(uLi>0.?dot(pq,pq)<1.14:sm<1.03&&max(r,length(pb))>.78)for(int i=0;i<96;i++){if(i>53&&uLi<=0.)break;p=ro+rd*t;float d=sd(p);dm=min(dm,d);if(d<.0009){hit=true;break;}t+=d*.92;if(t>4.2)break;}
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

  vec3 sl=uM*uSd;tr+=uSc*(sp(o2,sl,.012)*1.6+sp(o2,sl,.09)*.35);
  vec3 rr=reflect(rd,n),rf=env(rr)+uSc*(sp(rr,sl,.004)*5.+sp(rr,sl,.05)*.7);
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
 vec3 p2=ro+rd*((-.07-ro.z)/rd.z);float r2=length(p2.xy);float tr2=(1.-smoothstep(ri-aa,ri+aa,r))*smoothstep(ri-aa,ri+aa,r2)*(dev?1.:0.);
 // en rotation libre, le verre peut passer devant le cadran
 if(uLi>0.&&hit&&t<tz-.004){k*=1.-.80*uLi;tr2*=1.-uLi;}
 vec3 tc=mix(vec3(.015,.018,.03),hc*.35,.5)+hc*.5*pow(clamp(dot(nd,normalize(vec2(.5,-.8))),0.,1.),2.);
 col=mix(col,tc,tr2*(1.-uL*.6));al=mix(al,.92-uL*.5,tr2);
 if(k>0.){
  vec3 n=normalize(vec3(nd*mix(.16,-.10,(r-ri)/(re-ri)),dev?1.:-1.)),v=-rd,hv=reflect(rd,n);
  float an=pow(abs(dot(normalize(vec3(-nd.y,nd.x,0.)),normalize(hv+vec3(0.,0.,.001)))),2.);
  float br=.5+.5*ns(vec3(r*260.,nd*1.4));                                  // métal brossé
  vec3 base=mix(vec3(.030,.034,.050),vec3(.93,.95,.985),uL);
  float A1=smoothstep(.10,1.,dot(nd,normalize(vec2(-.82,-.58)))),A2=smoothstep(.10,1.,dot(nd,normalize(vec2(.72,.70)))),A3=smoothstep(.55,1.,dot(nd,normalize(vec2(-.55,.83)))),A4=smoothstep(.6,1.,dot(nd,normalize(vec2(.62,-.78))));
  vec3 lm=c1*A1*A1*.50+c3*A2*A2*.46+c2*A3*.12+c2*A4*.10;
  vec3 m=base+lm*(.62+.46*br)*(mix(1.,.36,uL))+ink*(an*.05+.028)*br*(1.-uL);
  m+=ink*.05*smoothstep(.9,0.,r)*(1.-uL);m+=uSc*pow(max(dot(hv,normalize(uM*uSd+vec3(0.,0.,.25))),0.),14.)*br*.42*(1.-uL);
  // filets des bords
  float f1=exp(-pow((r-ri)/.006,2.)),f2=exp(-pow((r-re)/.007,2.));m+=mix(hc,ink,.5)*(f1*.55+f2*.75)*mix(1.,.5,uL);
  // le cadran peint
  vec4 ca=dev?texture(uC,vec2(.5+pp.x*.5,.5+pp.y*.5)):vec4(0.);if(!dev){float g1=exp(-pow((fract((r-ri)*31.)-.5)/.09,2.));m+=hc*g1*.16+hc*.10;}m=m*(1.-ca.a)+ca.rgb;
  col=mix(col,m,k);al=mix(al,mix(.94,.80,uL),k);}
 // verre fumé au centre : l'heure se lit même quand le soleil passe derrière
 // la perle
 float ang=uA;vec3 pc=vec3(cos(ang)*.842,sin(ang)*.842,.085);vec3 oc=ro-pc;float b=dot(oc,rd),c0=dot(oc,oc)-.062*.062,di=b*b-c0;
 vec3 q3=ro+rd*(-b);float ds=length(q3-pc);
 float gp=(.55*exp(-max(ds-.05,0.)*17.)+.20*exp(-ds*5.));float tp=-b-sqrt(max(di,0.)),cp=1.;if(uLi>0.){if(hit&&t<tp)cp=1.-.8*uLi;if(k>.5&&tz<tp)cp=1.-uLi;}gp*=.35+.65*cp;vec3 gc=mix(hc,ink,.35);col+=gc*gp*(1.-uL);al=max(al,gp*.5*uL);
 if(ds<.064){vec3 pn=normalize(ro+rd*(-b-sqrt(max(di,0.)))-pc);float c5=smoothstep(.0635,.0605,ds)*cp;float f=pow(1.-clamp(dot(pn,-rd),0.,1.),2.2);
  float li=.62+.38*dot(pn,normalize(uM*vec3(-.45,.6,.7)));vec3 ns3=mix(mix(vec3(1.,.97,.93),vec3(.80,.86,1.),uN),mix(c3,ink,.4),f*.8)*li+c1*f*.35*clamp(-pn.x*.5+.5,0.,1.);ns3+=vec3(1.)*pow(clamp(dot(pn,normalize(uM*vec3(-.4,.5,.85))),0.,1.),40.)*.7;
  col=mix(col,ns3,c5);al=mix(al,1.,c5);}
 al=clamp(max(al,max(max(col.r,col.g),col.b)*mix(.9,.0,uL)),0.,1.);
 col=min(col,vec3(1.));if(uL>.5)col*=al;
 float br2=max(max(col.r,col.g),col.b);
 {o=vec4(col+fd*(1.-al),max(al,max(max(fd.r,fd.g),fd.b)));oE=vec4(col*smoothstep(.62,1.,br2)*.5*(1.-uL),1.);}}`;
  const FL=`#version 300 es
precision highp float;in vec2 v;out vec4 o;uniform sampler2D uX;uniform vec2 uZ;void main(){vec4 s=vec4(0.);float W=0.;for(int i=-6;i<=6;i++){float w=exp(-float(i*i)/14.);s+=texture(uX,v+uZ*float(i))*w;W+=w;}o=s/W;}`;
  const FF=`#version 300 es
precision highp float;in vec2 v;out vec4 o;uniform sampler2D uX,uB1,uB2;uniform vec4 uF;uniform vec2 uR;uniform vec3 uBg;uniform float uT;
float h(vec2 p){return fract(sin(dot(p,vec2(12.9898,78.233)))*43758.5453);}
void main(){vec4 a=texture(uX,v);vec3 b=texture(uB1,v).rgb*.75+texture(uB2,v).rgb*1.15;vec3 c=a.rgb+b*uF.w;float al=clamp(max(a.a,max(max(b.r,b.g),b.b)*uF.w),0.,1.);
 // le paysage s'éteint vers le bas : la suite de la page se lit sur le fond habituel
 float f=smoothstep(uF.x,uF.y,v.y);c=mix(uBg*al,c,mix(1.,f,uF.z));al*=mix(1.,smoothstep(0.,uF.x,v.y),uF.z);c*=mix(1.,smoothstep(0.,uF.x,v.y),uF.z);
 c+=(h(v*uR+fract(uT)*61.)-.5)/200.*al;o=vec4(c,al);}`;
  let tex=null,pret=false,G=null,CB={};
  /* Au bord du verre, un rayon frôle sans toucher : on l'éclaire à l'endroit où il passe le plus près, au lieu d'un point quelconque qui semait des tirets blancs. */
  const FAG=GRAND?FA.replace('float t=uLi>0.?1.85:2.4,dm=1e3;','float t=uLi>0.?1.85:2.4,dm=1e3,tm=3.;').replace('dm=min(dm,d);','if(d<dm){dm=d;tm=t;}').replace('if(!hit){t=3.;}','if(!hit){t=tm;p=ro+rd*t;}'):FA;
  /* Compilation en parallèle quand le navigateur sait le faire : la page ne se fige pas pendant ce temps. */
  function prep(){pret=false;if(!gl)return;CB={};
    const mk=f=>{const p=gl.createProgram(),S=[[gl.VERTEX_SHADER,VS],[gl.FRAGMENT_SHADER,f]].map(([k,s])=>{const o=gl.createShader(k);gl.shaderSource(o,s);gl.compileShader(o);gl.attachShader(p,o);return o});gl.bindAttribLocation(p,0,'p');gl.linkProgram(p);return{p,S,u:{}}};
    G={ann:mk(FAG),flou:mk(FL),fin:mk(FF)};const x=gl.getExtension('KHR_parallel_shader_compile');
    const bon=g=>{if(!gl.getProgramParameter(g.p,gl.LINK_STATUS)){console.warn('anneau',g.S.map(o=>gl.getShaderInfoLog(o)).join(' ')||gl.getProgramInfoLog(g.p));return false}const n=gl.getProgramParameter(g.p,gl.ACTIVE_UNIFORMS);for(let i=0;i<n;i++){const a=gl.getActiveUniform(g.p,i).name;g.u[a]=gl.getUniformLocation(g.p,a)}return true};
    const attends=(M,f)=>{const v=()=>{if(gl?.isContextLost()!==false)return;!x||M.every(g=>gl.getProgramParameter(g.p,x.COMPLETION_STATUS_KHR))?f():setTimeout(v,16)};v()};
    const fin=()=>{if(![G.ann,G.flou,G.fin].every(bon)){plat();return}
      const b=gl.createBuffer();gl.bindBuffer(gl.ARRAY_BUFFER,b);gl.bufferData(gl.ARRAY_BUFFER,new Float32Array([-1,-1,3,-1,-1,3]),gl.STATIC_DRAW);gl.enableVertexAttribArray(0);gl.vertexAttribPointer(0,2,gl.FLOAT,false,0,0);
      tex=gl.createTexture();gl.bindTexture(gl.TEXTURE_2D,tex);gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL,true);gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL,true);
      gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_S,gl.CLAMP_TO_EDGE);gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_T,gl.CLAMP_TO_EDGE);gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MIN_FILTER,gl.LINEAR_MIPMAP_LINEAR);
      const a=gl.getExtension('EXT_texture_filter_anisotropic');if(a)gl.texParameterf(gl.TEXTURE_2D,a.TEXTURE_MAX_ANISOTROPY_EXT,4);pret=true;cibles();peindre();opt.pret?.()};
    attends([G.ann,G.flou,G.fin],fin)}
  /* Toiles intermédiaires : l'image et ce qui rayonne en grand, deux flous. */
  function cible(w,h,n=1){const f=gl.createFramebuffer(),T=[];gl.bindFramebuffer(gl.FRAMEBUFFER,f);for(let i=0;i<n;i++){const t=gl.createTexture();gl.activeTexture(gl.TEXTURE7);gl.bindTexture(gl.TEXTURE_2D,t);gl.texStorage2D(gl.TEXTURE_2D,1,gl.RGBA8,w,h);gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MIN_FILTER,gl.LINEAR);[gl.TEXTURE_WRAP_S,gl.TEXTURE_WRAP_T].forEach(k=>gl.texParameteri(gl.TEXTURE_2D,k,gl.CLAMP_TO_EDGE));gl.framebufferTexture2D(gl.FRAMEBUFFER,gl.COLOR_ATTACHMENT0+i,gl.TEXTURE_2D,t,0);T.push(t)}
    gl.drawBuffers(T.map((_,i)=>gl.COLOR_ATTACHMENT0+i));gl.activeTexture(gl.TEXTURE0);return{f,T,w,h}}
  function cibles(){if(!gl||!pret||!cv.width||!base)return; /* le programme peut être prêt avant la première mesure : taille() refera l'appel */for(const k in CB){CB[k].T.forEach(t=>gl.deleteTexture(t));gl.deleteFramebuffer(CB[k].f)}const[w,h]=base,a=v=>Math.max(4,Math.round(v));
    CB={im:cible(cv.width,cv.height,2),a:cible(a(w/4),a(h/4)),b:cible(a(w/4),a(h/4)),c:cible(a(w/16),a(h/16)),d:cible(a(w/16),a(h/16))};st.sale=true}
  /* Pas de WebGL, ou une carte graphique qui refuse le programme : même anneau, peint en 2D sur un canvas neuf. */
  function plat(){const n=document.createElement('canvas');n.className=cv.className;cv.replaceWith(n);cv=n;gl=null;c2=cv.getContext('2d');pret=!!c2;taille();if(st.pal)peindre();opt.pret?.()}
  function ecoute(){cv.addEventListener('webglcontextlost',e=>{e.preventDefault();pret=false});cv.addEventListener('webglcontextrestored',()=>{CB={};prep()})}
  // rotation plan → écran : roulis · bascule · (petites inclinaisons du téléphone)
  /* repos = true : la pose de lecture, sans la rotation donnée à la main (st.lib, un quaternion) */
  function mat(repos){const a=st.roll,b=st.tilt+(repos?0:st.dy),g=repos?0:st.dx,ca=Math.cos(a),sa=Math.sin(a),cb=Math.cos(b),sb=Math.sin(b),cg=Math.cos(g),sg=Math.sin(g);
    // écran = Rz(a)·Ry(g)·Rx(b) · plan, puis on « déroule » le cadran pour que midi reste en haut
    const m=[[ca*cg,ca*sg*sb-sa*cb,ca*sg*cb+sa*sb],[sa*cg,sa*sg*sb+ca*cb,sa*sg*cb-ca*sb],[-sg,cg*sb,cg*cb]],u=st.der,cu=Math.cos(u),su=Math.sin(u);
    const R=m.map(r=>[r[0]*cu+r[1]*su,-r[0]*su+r[1]*cu,r[2]]);if(repos||!st.lib)return R;
    const[x,y,z,w]=st.lib,L=[[1-2*(y*y+z*z),2*(x*y-z*w),2*(x*z+y*w)],[2*(x*y+z*w),1-2*(x*x+z*z),2*(y*z-x*w)],[2*(x*z-y*w),2*(y*z+x*w),1-2*(x*x+y*y)]];
    return L.map(l=>[0,1,2].map(j=>l[0]*R[0][j]+l[1]*R[1][j]+l[2]*R[2][j]))}
  function caler(){st.der=0;const m=mat(),a=m[0][0],b=m[0][1],c=m[1][0],d=m[1][1],k=a*d-b*c;st.der=Math.atan2(a/k,-b/k)-Math.PI/2}
  const zone=()=>st.H-st.mt-st.mb,large=()=>st.W-st.ml-st.mr,ech=()=>Math.min(large()/2.36,zone()/1.98)*(opt.zoom||1);
  /* angle du cadran pour une heure (0–24) : midi en haut, sens horaire */
  const angle=h=>Math.PI/2-(h-12)/24*TAU;
  /* positions rendues dans le repère de la zone, que la toile dépasse en haut et en bas */
  function pos(h,r=.842,z=.085){const m=mat(),a=angle(h),x=Math.cos(a)*r,y=Math.sin(a)*r,k=ech();return{x:large()/2+(m[0][0]*x+m[0][1]*y+m[0][2]*z)*k,y:zone()/2-(m[1][0]*x+m[1][1]*y+m[1][2]*z+DY)*k}}
  /* point de l'écran → { h, r } sur le cadran */
  function lire(X,Y){const m=mat(),k=ech(),x=(X-large()/2)/k,y=-(Y-zone()/2)/k-DY,a=m[0][0],b=m[0][1],c=m[1][0],d=m[1][1],dt0=a*d-b*c,dt=Math.abs(dt0)<.06?(dt0<0?-.06:.06):dt0,u=(d*x-b*y)/dt,v=(-c*x+a*y)/dt;return{h:((12-(Math.atan2(v,u)-Math.PI/2)/TAU*24)%24+24)%24,r:Math.hypot(u,v)}}
  function taille(w0,h0){const r=w0?{width:w0,height:h0}:{width:st.W,height:st.H},S=(r.width||1)*(r.height||1),e=devicePixelRatio||1,d0=Math.min(2,e,Math.sqrt(2.3e6/S)),d=(GRAND?Math.max(d0,Math.min(e*1.4,Math.sqrt(3.4e6/S))):d0)*st.q;if(!r.width)return false;base=[Math.round(r.width*d0*st.q),Math.round(r.height*d0*st.q)];st.W=r.width;st.H=r.height;const w=Math.round(r.width*d),h=Math.round(r.height*d);if(cv.width!==w||cv.height!==h){cv.width=w;cv.height=h;cibles()}st.sale=true;return true}
  const rgb=s=>{s=String(s).trim();if(s[0]==='#'){let h=s.slice(1);if(h.length===3)h=[...h].map(x=>x+x).join('');const n=parseInt(h,16);return[(n>>16&255)/255,(n>>8&255)/255,(n&255)/255]}const m=s.match(/[\d.]+/g)||[1,1,1];return m.slice(0,3).map(x=>x/255)};
  function pal(){const s=getComputedStyle(D),g=k=>s.getPropertyValue(k);st.pal={c1:rgb(g('--an1')||'#2fe3cf'),c2:rgb(g('--an2')||'#8b5cff'),c3:rgb(g('--an3')||'#ff5fd2'),c4:rgb(g('--an4')||'#ffc65a'),ink:rgb(g('--ink')||'#fff'),bg:rgb(g('--bg')||'#000'),l:D.dataset.look==='givre'?1:0};peindre()}
  /* ---- le cadran à plat ---- */
  let dat={arcs:[],pluie:[],jour:null,nums:[[12,'12'],[18,'18'],[0,'0'],[6,'6']],pas:96,gros:8,zero:0};
  function peindre(){if(!st.pal)return;const P=st.pal,css=(v,a=1)=>`rgba(${v.map(x=>Math.round(x*255)).join()},${a})`,O=N/2,X=(h,r)=>O+Math.cos(angle(h))*r*O,Y=(h,r)=>O-Math.sin(angle(h))*r*O;c.clearRect(0,0,N,N);
    const arc=(h0,h1,r,w,co,cap='butt')=>{c.beginPath();c.lineCap=cap;c.arc(O,O,r*O,-angle(h0),-angle(h1)+(angle(h1)>angle(h0)?TAU:0));c.strokeStyle=co;c.lineWidth=w*O;c.stroke()};
    // rendez-vous : une incrustation lumineuse
    dat.arcs.forEach(a=>{const h1=Math.max(a.h1,a.h0+.28);if(a.c==='fin'){arc(a.h0,h1,.796,.010,css(P.ink,.30),'round');return}
      const co=a.c==='cur'?P.c1:a.c==='suite'?P.ink:P.c2,f=a.c==='cur'?1:a.c==='suite'?.95:.8;
      c.save();c.shadowColor=css(co,.9);c.shadowBlur=26*FN;arc(a.h0,h1,.713,.150,css(co,.26*f));c.restore();arc(a.h0,h1,.713,.150,css(co,.16*f));
      c.save();c.shadowColor=css(co,1);c.shadowBlur=14*FN;arc(a.h0,h1,.796,.020,css(co,f),'round');c.restore();arc(a.h0,h1,.796,.010,css(P.l?co:P.ink,.9*f),'round')});
    // pluie prévue : un pointillé bleu au bord intérieur
    dat.pluie.forEach(h=>{for(let i=0;i<4;i++){const x=h+i/4+.125;c.beginPath();c.arc(X(x,.622),Y(x,.622),4.4,0,TAU);c.fillStyle=css(P.l?P.c1:[.55,.80,1],.9);c.fill()}});
    // graduations : plus claires le jour, plus discrètes la nuit
    const n=dat.pas;for(let i=0;i<n;i++){const h=(dat.zero+i/n*24)%24,g=i%dat.gros===0;if(dat.nums.some(x=>{const d=Math.abs(x[0]-h);return Math.min(d,24-d)<(dat.vide||.52)}))continue;const nuit=dat.jour&&(h<dat.jour[0]||h>dat.jour[1]),m=dat.gros%2===0&&i%(dat.gros/2)===0;
      const r0=g?.655:m?.700:.708,r1=.752;c.beginPath();c.lineCap='round';c.moveTo(X(h,r0),Y(h,r0));c.lineTo(X(h,r1),Y(h,r1));c.lineWidth=g?6:3;c.strokeStyle=css(P.ink,(g?.98:.62)*(nuit?.62:1));c.stroke()}
    c.textAlign='center';c.textBaseline='middle';c.fillStyle=css(P.ink,.96);c.font=`400 ${dat.num||34}px Michroma, sans-serif`;
    dat.nums.forEach(([h,s])=>{const a=angle(h);c.save();c.translate(X(h,.706),Y(h,.706));{const m=mat(true),a=m[0][0],b=m[0][1],d=m[1][0],e=m[1][1],k=a*e-b*d;c.transform(e/k,d/k,b/k,a/k,0,0)}c.fillText(s,0,2);c.restore()});
    if(gl&&pret){gl.activeTexture(gl.TEXTURE0);gl.bindTexture(gl.TEXTURE_2D,tex);gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA,gl.RGBA,gl.UNSIGNED_BYTE,plan);gl.generateMipmap(gl.TEXTURE_2D)}st.sale=true}
  const quad=(g,b,f)=>{gl.useProgram(g.p);gl.bindFramebuffer(gl.FRAMEBUFFER,b?b.f:null);gl.viewport(0,0,b?b.w:cv.width,b?b.h:cv.height);f(g.u);gl.drawArrays(gl.TRIANGLES,0,3)},lie=(n,t,l)=>{gl.activeTexture(gl.TEXTURE0+n);gl.bindTexture(gl.TEXTURE_2D,t);gl.uniform1i(l,n)};
  function dessine(){if(!pret||!st.W||!st.pal)return false;if(c2)return peint();const m=mat(),d=cv.width/st.W,P=st.pal;gl.disable(gl.BLEND);
    quad(G.ann,CB.im,u=>{lie(0,tex,u.uC);
      // la matrice du shader va de l'écran vers le plan : la transposée
      gl.uniformMatrix3fv(u.uM,false,new Float32Array([m[0][0],m[0][1],m[0][2],m[1][0],m[1][1],m[1][2],m[2][0],m[2][1],m[2][2]]));
      // plan actuel → pièce → plan au repos : ce qui sert à lire les lampes (colonnes en premier)
      {const Z=mat(true),E=[];for(let j=0;j<3;j++)for(let i=0;i<3;i++)E.push(Z[0][i]*m[0][j]+Z[1][i]*m[1][j]+Z[2][i]*m[2][j]);gl.uniformMatrix3fv(u.uE,false,new Float32Array(E));gl.uniform1f(u.uLi,st.lib?Math.min(1,2*Math.acos(Math.min(1,Math.abs(st.lib[3])))/.35):0)}
      gl.uniform2f(u.uR,cv.width,cv.height);gl.uniform2f(u.uC0,(st.ml+large()/2)*d,(st.mb+zone()/2)*d);gl.uniform1f(u.uK,ech()*d);gl.uniform1f(u.uY,DY);gl.uniform1f(u.uT,st.t);gl.uniform1f(u.uA,angle(st.h));gl.uniform1f(u.uL,P.l);gl.uniform1f(u.uN,st.nuit);gl.uniform1f(u.uEt,P.l?0:.55);
      gl.uniform3f(u.uSd,-.103,.928,-.357);gl.uniform3f(u.uSc,0,0,0);for(const k of['c1','c2','c3','c4','ink'])gl.uniform3fv(u[k],P[k])});
    const fl=(b,t,x,y)=>quad(G.flou,b,u=>{lie(0,t,u.uX);gl.uniform2f(u.uZ,x,y)});fl(CB.a,CB.im.T[1],1.4/CB.a.w,0);fl(CB.b,CB.a.T[0],0,1.4/CB.a.h);fl(CB.c,CB.b.T[0],1.3/CB.c.w,0);fl(CB.d,CB.c.T[0],0,1.3/CB.c.h);
    quad(G.fin,null,u=>{lie(0,CB.im.T[0],u.uX);lie(1,CB.b.T[0],u.uB1);lie(2,CB.d.T[0],u.uB2);gl.uniform4f(u.uF,Math.max(0,(st.mb-205)/st.H),Math.max(.12,(st.mb-40)/st.H),0,P.l?.35:.9);gl.uniform2f(u.uR,cv.width,cv.height);gl.uniform3fv(u.uBg,P.bg);gl.uniform1f(u.uT,st.t)});
    st.sale=false;return true}
  /* La version 2D : tranche en plusieurs passes décalées, cadran plaqué par la même matrice, perle en dégradé. */
  function peint(){const m=mat(),d=cv.width/st.W,k=ech()*d,X0=(st.ml+large()/2)*d,Y0=(st.mt+zone()/2)*d,P=st.pal,css=(v,a)=>`rgba(${v.map(x=>Math.round(x*255)).join()},${a})`,
      pose=(z,s=1)=>c2.setTransform(m[0][0]*k,-m[1][0]*k,s*m[0][1]*k,-s*m[1][1]*k,X0+m[0][2]*z*k,Y0-(m[1][2]*z+DY)*k),
      iris=a=>{const L=[P.c2,P.c1,P.c1,P.c2,P.c3,P.c3,P.c2];if(!c2.createConicGradient)return css(P.c2,a);const g=c2.createConicGradient(-st.der+.6,0,0);L.forEach((v,i)=>g.addColorStop(i/(L.length-1),css(v,a)));return g},
      rond=(r,w,s)=>{c2.beginPath();c2.arc(0,0,r,0,TAU);c2.lineWidth=w;c2.strokeStyle=s;c2.stroke()};
    c2.setTransform(1,0,0,1,0,0);c2.clearRect(0,0,cv.width,cv.height);
    pose(-.12);if(!P.l)for(let i=5;i;i--)rond(.905,.17+i*.05,iris(.035));
    for(let i=7;i>=0;i--){pose(-.27+i*.036);rond(.905,.168,iris(P.l?.10:.085))}
    pose(-.27);rond(.985,.008,css(P.ink,.30));pose(.01);rond(.985,.010,css(P.ink,.62));rond(.846,.010,iris(.9));
    c2.beginPath();c2.arc(0,0,.842,0,TAU);c2.arc(0,0,.585,0,TAU,true);c2.fillStyle=P.l?'rgba(246,250,255,.92)':'rgba(9,10,15,.95)';c2.fill();c2.fillStyle=iris(P.l?.12:.26);c2.fill();rond(.585,.008,iris(.8));
    pose(.01,-1);c2.drawImage(plan,-1,-1,2,2);c2.setTransform(1,0,0,1,0,0);
    const p=pos(st.h),x=(p.x+st.ml)*d,y=(p.y+st.mt)*d,R=.062*k,h=c2.createRadialGradient(x,y,R*.5,x,y,R*2.6);h.addColorStop(0,css(P.ink,P.l?.2:.45));h.addColorStop(1,css(P.ink,0));c2.fillStyle=h;c2.beginPath();c2.arc(x,y,R*2.6,0,TAU);c2.fill();
    const b=c2.createRadialGradient(x-R*.35,y-R*.4,R*.1,x,y,R);b.addColorStop(0,'#fff');b.addColorStop(1,st.nuit>.5?'#aebbe0':'#cfc8c4');c2.fillStyle=b;c2.beginPath();c2.arc(x,y,R,0,TAU);c2.fill();st.sale=false;return true}
  caler();
  return{st,pos,lire,taille,pal,peindre,dessine,ech,set:x=>{Object.assign(dat,x);peindre()},DY,
    monte(h){if(cv.parentNode!==h){h.append(cv);st.sale=true}},lance(){gl?(ecoute(),prep()):plat()},get pret(){return pret},get plat(){return!!c2},get toile(){return cv}};
};
