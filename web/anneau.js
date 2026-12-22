/* L'anneau : la journée sur un cadran de verre de 24 h. Midi en haut, minuit en bas, la perle est l'heure affichée.
   Sur l'accueil, il flotte au-dessus d'une planète imaginaire éclairée par le soleil de la ville : l'aube, le plein jour, le couchant
   et la nuit sont ceux de l'heure affichée, et la couche de nuages suit la prévision. Trois couches :
   · le ciel (planète, air, nuages, villes), calculé en petit et rarement : il ne bouge presque pas ;
   · l'anneau de verre, qui plie le ciel derrière lui, avec le cadran peint à plat plaqué dessus ;
   · le halo, ajouté à la fin.
   Sans WebGL 2, une version peinte en 2D garde la même géométrie. Le moteur ne lance aucune boucle : c'est la page (module AN) qui dessine. */
window.OrynAnneau=(opt={})=>{
  const DY=.085,TAU=Math.PI*2,D=document.documentElement;
  let cv=document.createElement('canvas'),gl=null,c2=null;
  try{gl=opt.plat?null:cv.getContext('webgl2',{alpha:true,premultipliedAlpha:true,antialias:false,depth:false,stencil:false})}catch(e){}
  const N=1024,plan=document.createElement('canvas');plan.width=plan.height=N;const c=plan.getContext('2d');
  /* Pose de l'anneau : roulis (dans l'image), bascule (profondeur). Les mêmes valeurs servent au dessin et aux touchers.
     La toile dépasse la zone de l'anneau : « mt » au-dessus, « mb » en dessous, « ml » et « mr » sur les côtés. ciel = 1 : la planète est dessinée. */
  const st={roll:.60,tilt:-.80,dx:0,dy:0,der:0,h:12,nuit:0,t:3,W:0,H:0,mt:0,mb:0,ml:0,mr:0,sale:true,pal:null,q:1,
    lib:null,ciel:0,hs:12,rise:7.5,set:19.5,nua:.4,orage:0,bas:.62};
  const VS='#version 300 es\nin vec2 p;out vec2 v;void main(){v=p*.5+.5;gl_Position=vec4(p,0.,1.);}';
  const TT=`#version 300 es
precision highp float;precision highp sampler2D;in vec2 v;out vec4 o;
float h1(vec3 p){p=fract(p*vec3(.1031,.1030,.0973));p+=dot(p,p.yxz+33.33);return fract((p.x+p.y)*p.z);}
float ns(vec3 p){vec3 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);
 return mix(mix(mix(h1(i),h1(i+vec3(1,0,0)),f.x),mix(h1(i+vec3(0,1,0)),h1(i+vec3(1,1,0)),f.x),f.y),mix(mix(h1(i+vec3(0,0,1)),h1(i+vec3(1,0,1)),f.x),mix(h1(i+vec3(0,1,1)),h1(i+vec3(1,1,1)),f.x),f.y),f.z);}
`;
  /* ---- Le ciel. uP : bord de la planète (hauteur à l'écran), couverture nuageuse, orage, part de lumière claire (ambiance Givre).
     L'air est intégré le long du rayon : bleu en plein jour, il rougit quand la lumière rase. alpha = ce qui laisse voir les étoiles. ---- */
  const FC=TT+`uniform vec2 uR;uniform vec3 uS,uB,uSol,uMer,uTe1,uTe2,uNu,uVi,c1,c3;uniform vec4 uP;uniform float uT,uH,uAu;
const float ALT=1.24,F=1.5;
float f5(vec3 p){float s=0.,a=.5;for(int i=0;i<5;i++){s+=a*ns(p);p=p*2.03+vec3(1.7,9.2,3.1);a*=.5;}return s;}
float f3(vec3 p){float s=0.,a=.55;for(int i=0;i<3;i++){s+=a*ns(p);p=p*2.11+vec3(4.7,1.2,7.1);a*=.5;}return s;}
vec2 sph(vec3 r0,vec3 d,float r){float b=dot(r0,d),c=dot(r0,r0)-r*r,h=b*b-c;if(h<0.)return vec2(1e9,-1e9);h=sqrt(h);return vec2(-b-h,-b+h);}
void main(){vec2 s=(v*2.-1.)*vec2(uR.x/uR.y,1.);float ro2=-.13;s-=vec2(0.,uP.x);s=mat2(cos(ro2),sin(ro2),-sin(ro2),cos(ro2))*s;
 float ta=-acos(1./ALT);vec3 r0=vec3(0.,ALT,0.),Fw=vec3(0.,sin(ta),cos(ta)),U=vec3(0.,cos(ta),-sin(ta)),rd=normalize(Fw*F+vec3(1.,0.,0.)*s.x+U*s.y),L=uS;
 vec2 g=sph(r0,rd,1.),at=sph(r0,rd,1.06);bool sol=g.x<1e8&&g.x>0.;vec3 c=vec3(0.);float mu=dot(rd,L),clair=uP.w,voile=0.,brume=0.;vec3 gi=vec3(0.);
 if(sol){vec3 n=r0+rd*g.x;float a=uT*.0035+uH*.05,ca=cos(a),sa=sin(a);vec3 q=vec3(n.x,ca*n.y-sa*n.z,sa*n.y+ca*n.z);vec3 Lq=vec3(L.x,ca*L.y-sa*L.z,sa*L.y+ca*L.z);
  float ld=f5(q*4.6+3.),dt=f3(q*23.),k=smoothstep(.485,.505,ld+(dt-.5)*.03),mt=smoothstep(.52,.72,ld+(dt-.5)*.16);
  float couv=mix(.62,.34,uP.y),cw=f5(q*7.4+vec3(uT*.005,0.,2.)+dt*.30)+(dt-.5)*.12,cd=smoothstep(couv,couv+.22,cw),som=smoothstep(couv,couv+.22,f5((q+Lq*.018)*7.4+vec3(uT*.005,0.,2.)+dt*.30));
  float nl=dot(n,L),jr=smoothstep(-.07,.24,nl);vec3 ter=mix(uTe1,uTe2,smoothstep(.36,.64,dt));ter=mix(ter,uNu*.66,mt*smoothstep(.5,.72,dt));vec3 mer=mix(uMer*.45,uMer*1.35,smoothstep(.41,.495,ld));
  // relief : la pente du terrain accroche la lumière rasante
  float re=(f3((q+Lq*.004)*23.)-dt)*3.2;vec3 lum=mix(uSol*vec3(1.35,.62,.26),uSol*vec3(1.25,1.22,1.16),smoothstep(-.02,.32,nl))*max(nl+k*(1.-cd)*re*-.10,0.)*1.7+jr*vec3(.030,.048,.085);
  vec3 su=mix(mer,ter,k)*lum*(1.-som*.55);vec3 hh=normalize(L-rd);float nh=max(dot(n,hh)-ns(q*170.)*.002,0.);
  su+=(1.-k)*(1.-cd)*uSol*(vec3(1.,.82,.60)*pow(nh,420.)*3.2+vec3(1.,.62,.34)*pow(nh,34.)*.40)*jr;
  float ep=smoothstep(couv+.05,couv+.42,cw);su=mix(su,uNu*lum*(.60+.42*(dt-.25)+.25*(1.-ep))+jr*.015,cd*.94);
  float nu=(1.-smoothstep(-.18,.02,nl))*uAu;if(nu>0.){float gr=smoothstep(.40,.72,f3(q*9.+7.)),gg=smoothstep(.62,.90,f3(q*37.+3.)+ns(q*18.+5.)*.12),pr=smoothstep(.15,.55,g.x),pt=pow(ns(q*430.),7.)*3.4*mix(.25,1.,pr)+pow(ns(q*210.+9.),6.)*1.1,rt=pow(1.-abs(ns(q*26.+2.)-.5)*2.,30.)*.10;su+=nu*k*(1.-cd*.85)*uVi*(gr*(pt+rt+gg*.55)+gg*gr*gr*1.1)*2.3;su+=nu*(uVi*.004+vec3(.010,.018,.042))*(.5+cd*2.6+k*re*.12);
   if(uP.z>0.){float ec=step(.965,h1(vec3(floor(uT*3.),floor(q.xz*5.))))*fract(uT*3.)*uP.z;su+=nu*cd*ec*vec3(.65,.75,1.)*pow(ns(q*11.+floor(uT*3.)),3.)*5.;}}
  if(clair>0.){gi=mix(mix(vec3(.47,.68,.92),vec3(.62,.79,.95),smoothstep(.41,.495,ld)),mix(vec3(.80,.87,.92),vec3(.90,.92,.93),dt),k);gi=mix(gi,vec3(1.),cd*.92)-som*.05*(1.-cd);gi=mix(gi*vec3(.74,.79,.95)+vec3(.02,.02,.04),gi,jr);gi+=vec3(.10,.03,-.05)*(1.-smoothstep(.02,.34,nl))*jr;}
  c=su;voile=1.;}
 float t0=max(at.x,0.),t1=sol?g.x:at.y;if(at.x<1e8&&t1>t0){float dt=(t1-t0)/12.;vec3 ac=vec3(0.);float od=0.;
  for(int i=0;i<12;i++){vec3 p=r0+rd*(t0+(float(i)+.5)*dt);float r=length(p),de=exp(-(r-1.)/.0115)*dt;od+=de;float x=dot(p/r,L),om=smoothstep(-.18,.10,x),ch=mix(.115,.006,smoothstep(-.12,.45,x));ac+=de*om*exp(-uB*(ch*(.10+1.25*exp(-(r-1.)/.008))+od*.45));}
  float ra=.75*(1.+mu*mu),mi=.028/pow(1.055-mu*.93,1.6);c=c*exp(-uB*od*.60)+uSol*ac*(uB*ra*.62+vec3(9.,7.6,6.)*mi)*1.5;voile=max(voile,1.-exp(-od*26.));brume=1.-exp(-od*(sol?1.3:9.));
  // la nuit, un mince filet d'air luit encore
  {float hm=max(length(r0-rd*dot(r0,rd))-1.,0.);vec3 lu=uB/max(uB.r,max(uB.g,uB.b));c+=(1.-smoothstep(-.25,.05,uS.y+.59))*(sol?.30*exp(-(-dot(r0+rd*g.x,rd))*9.):exp(-hm/.0085)+.18*exp(-hm/.026))*mix(lu,vec3(1.),.12)*.34;}
  // aurore : un rideau au-dessus de l'horizon, la nuit seulement
  if(uAu>0.&&!sol){float bz=dot(r0,rd),hm=length(r0-rd*bz)-1.,az=rd.x/rd.z,on=ns(vec3(az*3.2,uT*.04,1.)),fr=.72+.28*ns(vec3(az*34.+on*6.,uT*.12,5.)),bs=.014+.012*on,ri=smoothstep(bs-.010,bs+.004,hm)*exp(-max(0.,hm-bs)/(.014+.016*on))*smoothstep(.40,.85,on)*fr;float nn=1.-smoothstep(-.32,-.06,dot(normalize(r0-rd*bz),L));c+=nn*uAu*ri*mix(c1,c3,smoothstep(.012,.060,hm))*.30;}}
 float av=smoothstep(-.02,.012,length(r0+L*max(-dot(r0,L),0.))-1.)*step(0.,dot(L,Fw));
 c+=(sol?0.:1.)*uSol*vec3(1.,.95,.86)*smoothstep(.99955,.9998,mu)*9.*av;c+=av*uSol*(vec3(1.,.76,.50)*exp(-(1.-mu)*230.)*1.05+vec3(1.,.56,.32)*exp(-(1.-mu)*30.)*.20);
 // Givre : le même paysage, vu de l'intérieur de l'air ; tout reste clair, l'encre foncée reste lisible
 if(clair>0.){float jo=smoothstep(-.25,.10,uS.y+.59);vec3 z=mix(mix(vec3(.80,.84,.96),vec3(.95,.975,1.),jo),mix(vec3(.66,.73,.92),vec3(.74,.85,.97),jo),clamp(v.y*1.2-.15,0.,1.)),h=mix(vec3(.90,.92,.99),vec3(1.),jo);float s1=exp(-(1.-mu)*26.)*jo*step(-.12,uS.y+.59);vec3 cl=sol?mix(gi,h,clamp(brume*1.1,0.,.85)):mix(z,h,brume);cl=mix(cl,vec3(1.,.90,.78),s1*.55*exp(-max(0.,uS.y+.59)*3.));c=mix(c,cl,clair);voile=max(voile,clair);}
 else{float l=max(c.r,max(c.g,c.b))+1e-4;c=mix(c/l,vec3(1.),smoothstep(1.1,4.,l)*.75)*(1.-exp(-l*1.12));c=pow(c,vec3(.88));}
 o=vec4(c,voile);}`;
  /* ---- L'anneau, posé sur le ciel. alpha de sortie = ce qui doit rayonner (halo). ---- */
  const FA=TT.replace('out vec4 o;','layout(location=0)out vec4 o;layout(location=1)out vec4 oE;')+`uniform vec2 uR,uC0;uniform float uY,uK,uT,uA,uL,uN,uG,uEt;uniform vec3 uSd,uSc;uniform sampler2D uCi;uniform mat3 uM,uE;uniform float uLi;uniform vec3 c1,c2,c3,c4,ink;uniform sampler2D uC;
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
/* ce qu'on voit à travers le verre : le ciel, à l'endroit où le rayon ressort */
vec3 der(vec3 d,float l){vec3 e=d*uM;return textureLod(uCi,clamp(v+e.xy*vec2(uK/uR.x,uK/uR.y)*.62,.004,.996),l).rgb;}
float et(vec2 q,float s,float seuil){q*=s;vec2 i=floor(q),f=fract(q)-.5-(vec2(h1(vec3(i,1.)),h1(vec3(i,2.)))-.5)*.6;float r=h1(vec3(i,3.));return r>seuil?pow(max(0.,1.-length(f)*3.4),3.)*(.10+1.1*pow(h1(vec3(i,5.)),7.))*(.75+.25*sin(uT*(1.+3.*h1(vec3(i,6.)))+r*90.)):0.;}
void main(){
 vec2 s=(gl_FragCoord.xy-uC0)/uK-vec2(0.,uY);
 vec4 ci=uG>0.?texture(uCi,v)*uG:vec4(0.);vec3 fd=ci.rgb;if(uEt>0.){vec2 q=gl_FragCoord.xy/uR.x+vec2(uT*.0006,0.);fd+=(1.-ci.a)*uEt*(vec3(.82,.90,1.)*et(q,46.,.90)+vec3(1.,.9,.8)*et(q+7.,24.,.95)*1.3);}
 vec3 ro=uM*vec3(s,3.),rd=uM*vec3(0.,0.,-1.);
 vec3 col=vec3(0.);float al=0.;float px=1./uK;
 // halo autour de l'anneau
 float tz=-ro.z/(abs(rd.z)<1e-3?1e-3:rd.z);bool dev=rd.z<0.;vec3 pp=ro+rd*tz;float r=length(pp.xy);
 vec2 nd=pp.xy/max(r,.001);vec3 hc=mix(c1,c3,smoothstep(-.8,.8,nd.x*.8+nd.y*.6));hc=mix(hc,c2,.55*smoothstep(.1,1.,abs(nd.x*.6-nd.y*.8)));
 float ho=max(r-1.,0.),hi=max(.62-r,0.);
 float halo=(r>.8?.28*exp(-ho*7.)+.09*exp(-ho*2.4):.10*exp(-hi*9.))*(1.-uL*.55);vec2 eb=abs(gl_FragCoord.xy-uC0)/vec2(.5*uR.x,uK*1.45);eb*=eb;halo*=(1.-smoothstep(.45,1.,sqrt(dot(eb*eb,vec2(1.)))))*(1.-uG*.45);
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
  if(uG>0.)tr=tr*.72+vec3(der(o1,1.5).r,der(o2,1.5).g,der(o3,1.5).b)*uG*1.15;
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
 if(uG>0.){float fu=max(1.-smoothstep(ri-.03,ri+.01,r),uLi*(1.-smoothstep(.36,.66,length(s))));fd=mix(fd,uL>.5?vec3(.94,.965,1.):vec3(.012,.014,.024),fu*mix(.60,.55,uL)*uG);}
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
 if(uG>0.){vec3 z=fd*(1.-al)+col;float ao=mix(al,1.,uG);float ec=clamp(max(max(fd.r,fd.g),fd.b)-.72,0.,1.)*(1.-al)*1.3;o=vec4(z,ao);oE=vec4(z*clamp(smoothstep(.62,1.,br2)*.55+ec,0.,1.)*(1.-uL*.8),1.);}
 else{o=vec4(col+fd*(1.-al),max(al,max(max(fd.r,fd.g),fd.b)));oE=vec4(col*smoothstep(.62,1.,br2)*.5*(1.-uL),1.);}}`;
  const FL=`#version 300 es
precision highp float;in vec2 v;out vec4 o;uniform sampler2D uX;uniform vec2 uZ;void main(){vec4 s=vec4(0.);float W=0.;for(int i=-6;i<=6;i++){float w=exp(-float(i*i)/14.);s+=texture(uX,v+uZ*float(i))*w;W+=w;}o=s/W;}`;
  const FF=`#version 300 es
precision highp float;in vec2 v;out vec4 o;uniform sampler2D uX,uB1,uB2;uniform vec4 uF;uniform vec2 uR;uniform vec3 uBg;uniform float uT;
float h(vec2 p){return fract(sin(dot(p,vec2(12.9898,78.233)))*43758.5453);}
void main(){vec4 a=texture(uX,v);vec3 b=texture(uB1,v).rgb*.75+texture(uB2,v).rgb*1.15;vec3 c=a.rgb+b*uF.w;float al=clamp(max(a.a,max(max(b.r,b.g),b.b)*uF.w),0.,1.);
 // le paysage s'éteint vers le bas : la suite de la page se lit sur le fond habituel
 float f=smoothstep(uF.x,uF.y,v.y);c=mix(uBg*al,c,mix(1.,f,uF.z));al*=mix(1.,smoothstep(0.,uF.x,v.y),uF.z);c*=mix(1.,smoothstep(0.,uF.x,v.y),uF.z);
 c+=(h(v*uR+fract(uT)*61.)-.5)/200.*al;o=vec4(c,al);}`;
  let tex=null,pret=false,vuCiel=0,G=null,cielH=-9,cielT=0,CB={};
  /* Couleurs de la planète par ambiance : sol, mer, nuages, villes, et la façon dont l'air disperse la lumière. */
  const PLA={chrome:{B:[5.6,12.6,31],sol:[1,1,1],mer:[.016,.085,.165],t1:[.075,.115,.055],t2:[.30,.235,.15],nu:[.93,.95,1],vi:[1,.66,.30],au:1},
    nuit:{B:[4,12,34],sol:[.86,.95,1.1],mer:[.010,.075,.19],t1:[.05,.09,.13],t2:[.20,.25,.33],nu:[.84,.93,1],vi:[.62,.86,1],au:1},
    rouge:{B:[25,8.5,5.4],sol:[1.08,.93,.82],mer:[.055,.018,.014],t1:[.20,.058,.030],t2:[.46,.17,.085],nu:[1,.60,.44],vi:[1,.36,.16],au:.8},
    givre:{B:[5.6,12.6,31],sol:[1,1,1],mer:[.10,.24,.42],t1:[.42,.52,.60],t2:[.72,.78,.84],nu:[1,1,1],vi:[1,.8,.6],au:0}};
  /* Compilation en parallèle quand le navigateur sait le faire : la page ne se fige pas pendant ce temps. */
  function prep(){pret=false;vuCiel=0;if(!gl)return;CB={};
    const mk=f=>{const p=gl.createProgram(),S=[[gl.VERTEX_SHADER,VS],[gl.FRAGMENT_SHADER,f]].map(([k,s])=>{const o=gl.createShader(k);gl.shaderSource(o,s);gl.compileShader(o);gl.attachShader(p,o);return o});gl.bindAttribLocation(p,0,'p');gl.linkProgram(p);return{p,S,u:{}}};
    G={ann:mk(FA),flou:mk(FL),fin:mk(FF),ciel:mk(FC)};const x=gl.getExtension('KHR_parallel_shader_compile');
    const bon=g=>{if(!gl.getProgramParameter(g.p,gl.LINK_STATUS)){console.warn('anneau',g.S.map(o=>gl.getShaderInfoLog(o)).join(' ')||gl.getProgramInfoLog(g.p));return false}const n=gl.getProgramParameter(g.p,gl.ACTIVE_UNIFORMS);for(let i=0;i<n;i++){const a=gl.getActiveUniform(g.p,i).name;g.u[a]=gl.getUniformLocation(g.p,a)}return true};
    // l'anneau se montre dès qu'il est prêt ; la planète, plus longue à préparer, apparaît derrière en fondu
    const attends=(M,f)=>{const v=()=>{if(gl?.isContextLost()!==false)return;!x||M.every(g=>gl.getProgramParameter(g.p,x.COMPLETION_STATUS_KHR))?f():setTimeout(v,16)};v()};
    const fin=()=>{if(![G.ann,G.flou,G.fin].every(bon)){plat();return}
      const b=gl.createBuffer();gl.bindBuffer(gl.ARRAY_BUFFER,b);gl.bufferData(gl.ARRAY_BUFFER,new Float32Array([-1,-1,3,-1,-1,3]),gl.STATIC_DRAW);gl.enableVertexAttribArray(0);gl.vertexAttribPointer(0,2,gl.FLOAT,false,0,0);
      tex=gl.createTexture();gl.bindTexture(gl.TEXTURE_2D,tex);gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL,true);gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL,true);
      gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_S,gl.CLAMP_TO_EDGE);gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_T,gl.CLAMP_TO_EDGE);gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MIN_FILTER,gl.LINEAR_MIPMAP_LINEAR);
      const a=gl.getExtension('EXT_texture_filter_anisotropic');if(a)gl.texParameterf(gl.TEXTURE_2D,a.TEXTURE_MAX_ANISOTROPY_EXT,4);pret=true;cibles();peindre();opt.pret?.();const mien=G;attends([G.ciel],()=>{if(G===mien&&bon(G.ciel)){vuCiel=performance.now();cielH=-9;st.sale=true;opt.ciel?.()}})};
    attends([G.ann,G.flou,G.fin],fin)}
  /* Toiles intermédiaires : le ciel en petit, l'image et ce qui rayonne en grand, deux flous. */
  function cible(w,h,n=1,mip=false){const f=gl.createFramebuffer(),T=[];gl.bindFramebuffer(gl.FRAMEBUFFER,f);for(let i=0;i<n;i++){const t=gl.createTexture();gl.activeTexture(gl.TEXTURE7);gl.bindTexture(gl.TEXTURE_2D,t);gl.texStorage2D(gl.TEXTURE_2D,mip?4:1,gl.RGBA8,w,h);gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MIN_FILTER,mip?gl.LINEAR_MIPMAP_LINEAR:gl.LINEAR);[gl.TEXTURE_WRAP_S,gl.TEXTURE_WRAP_T].forEach(k=>gl.texParameteri(gl.TEXTURE_2D,k,gl.CLAMP_TO_EDGE));gl.framebufferTexture2D(gl.FRAMEBUFFER,gl.COLOR_ATTACHMENT0+i,gl.TEXTURE_2D,t,0);T.push(t)}
    gl.drawBuffers(T.map((_,i)=>gl.COLOR_ATTACHMENT0+i));gl.activeTexture(gl.TEXTURE0);return{f,T,w,h}}
  function cibles(){if(!gl||!pret||!cv.width)return;for(const k in CB){CB[k].T.forEach(t=>gl.deleteTexture(t));gl.deleteFramebuffer(CB[k].f)}const w=cv.width,h=cv.height,a=v=>Math.max(4,Math.round(v)),k=Math.min(.5,Math.sqrt(3.2e5/(w*h)));
    CB={ciel:cible(a(w*k),a(h*k),1,true),im:cible(w,h,2),a:cible(a(w/4),a(h/4)),b:cible(a(w/4),a(h/4)),c:cible(a(w/16),a(h/16)),d:cible(a(w/16),a(h/16))};cielH=-9;st.sale=true}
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
  function taille(w0,h0){const r=w0?{width:w0,height:h0}:{width:st.W,height:st.H},d=Math.min(2,devicePixelRatio||1,Math.sqrt(2.3e6/((r.width||1)*(r.height||1))))*st.q;if(!r.width)return false;st.W=r.width;st.H=r.height;const w=Math.round(r.width*d),h=Math.round(r.height*d);if(cv.width!==w||cv.height!==h){cv.width=w;cv.height=h;cibles()}st.sale=true;return true}
  const rgb=s=>{s=String(s).trim();if(s[0]==='#'){let h=s.slice(1);if(h.length===3)h=[...h].map(x=>x+x).join('');const n=parseInt(h,16);return[(n>>16&255)/255,(n>>8&255)/255,(n&255)/255]}const m=s.match(/[\d.]+/g)||[1,1,1];return m.slice(0,3).map(x=>x/255)};
  function pal(){const s=getComputedStyle(D),g=k=>s.getPropertyValue(k);st.pal={c1:rgb(g('--an1')||'#2fe3cf'),c2:rgb(g('--an2')||'#8b5cff'),c3:rgb(g('--an3')||'#ff5fd2'),c4:rgb(g('--an4')||'#ffc65a'),ink:rgb(g('--ink')||'#fff'),bg:rgb(g('--bg')||'#000'),l:D.dataset.look==='givre'?1:0,pla:PLA[D.dataset.look]||PLA.chrome};cielH=-9;peindre()}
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
    dat.nums.forEach(([h,s])=>{const a=angle(h);c.save();c.translate(X(h,.706),Y(h,.706));{const m=mat(true),a=m[0][0],b=m[0][1],d=m[1][0],e=m[1][1],k=a*e-b*d;c.transform(e/k,d/k,b/k,a/k,0,0)}c.fillText(s,0,2);c.restore()});
    if(gl&&pret){gl.activeTexture(gl.TEXTURE0);gl.bindTexture(gl.TEXTURE_2D,tex);gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA,gl.RGBA,gl.UNSIGNED_BYTE,plan);gl.generateMipmap(gl.TEXTURE_2D)}st.sale=true}
  /* Le soleil : à l'horizon gauche au lever, au-dessus du cadre en journée, à droite au coucher, derrière la planète la nuit. */
  function soleil(){const d=((st.hs-st.rise)%24+24)%24,L=((st.set-st.rise)%24+24)%24||12,A=Math.acos(1/1.24),j=d/L,n=(d-L)/(24-L),larg=Math.min(st.W>st.H?.46:.21,Math.atan(.62*st.W/st.H/1.5));let e,z;
    if(d<=L){e=-.012+1.25*Math.sin(j*Math.PI);z=-larg+2*larg*j}else{e=-.012-1.15*Math.sin(n*Math.PI);z=larg-2*larg*n}
    const el=e-A;return[Math.sin(z)*Math.cos(el),Math.sin(el),Math.cos(z)*Math.cos(el),e]}
  const quad=(g,b,f)=>{gl.useProgram(g.p);gl.bindFramebuffer(gl.FRAMEBUFFER,b?b.f:null);gl.viewport(0,0,b?b.w:cv.width,b?b.h:cv.height);f(g.u);gl.drawArrays(gl.TRIANGLES,0,3)},lie=(n,t,l)=>{gl.activeTexture(gl.TEXTURE0+n);gl.bindTexture(gl.TEXTURE_2D,t);gl.uniform1i(l,n)};
  function dessine(){if(!pret||!st.W||!st.pal)return false;if(c2)return peint();const m=mat(),d=cv.width/st.W,P=st.pal,K=P.pla,S=soleil(),A=Math.acos(1/1.24),bord=1-2*(st.mt+zone()*st.bas)/st.H;gl.disable(gl.BLEND);
    // le ciel n'est refait que si l'heure change, ou quelques fois par seconde pour les nuages
    const now=performance.now(),dh=Math.abs(st.hs-cielH),ce=vuCiel?st.ciel*Math.min(1,(now-vuCiel)/700):0;if(ce&&(dh>.004||now-cielT>210)){cielH=st.hs;cielT=now;
      quad(G.ciel,CB.ciel,u=>{gl.uniform2f(u.uR,CB.ciel.w,CB.ciel.h);gl.uniform3f(u.uS,S[0],S[1],S[2]);gl.uniform3fv(u.uB,K.B);gl.uniform3fv(u.uSol,K.sol);gl.uniform3fv(u.uMer,K.mer);gl.uniform3fv(u.uTe1,K.t1);gl.uniform3fv(u.uTe2,K.t2);gl.uniform3fv(u.uNu,K.nu);gl.uniform3fv(u.uVi,K.vi);gl.uniform3fv(u.c1,P.c1);gl.uniform3fv(u.c3,P.c3);gl.uniform4f(u.uP,bord,st.nua,st.orage,P.l);gl.uniform1f(u.uT,st.t);gl.uniform1f(u.uH,st.hs);gl.uniform1f(u.uAu,K.au)});
      gl.activeTexture(gl.TEXTURE0);gl.bindTexture(gl.TEXTURE_2D,CB.ciel.T[0]);gl.generateMipmap(gl.TEXTURE_2D)}
    const ec=Math.sin(S[1]+A),so=st.ciel?Math.max(0,Math.min(1,(S[3]+.10)/.14)):0,bas=Math.exp(-Math.max(0,S[3])*5),cs=[so*(K.sol[0]),so*K.sol[1]*(1-.36*bas),so*K.sol[2]*(1-.62*bas)].map(x=>x*(.55+.45*bas)),L3=[S[0]*2.2,Math.sin(Math.max(-.1,S[3])),-.35],ln=Math.hypot(...L3);
    quad(G.ann,CB.im,u=>{lie(0,tex,u.uC);lie(1,CB.ciel.T[0],u.uCi);
      // la matrice du shader va de l'écran vers le plan : la transposée
      gl.uniformMatrix3fv(u.uM,false,new Float32Array([m[0][0],m[0][1],m[0][2],m[1][0],m[1][1],m[1][2],m[2][0],m[2][1],m[2][2]]));
      // plan actuel → pièce → plan au repos : ce qui sert à lire les lampes (colonnes en premier)
      {const Z=mat(true),E=[];for(let j=0;j<3;j++)for(let i=0;i<3;i++)E.push(Z[0][i]*m[0][j]+Z[1][i]*m[1][j]+Z[2][i]*m[2][j]);gl.uniformMatrix3fv(u.uE,false,new Float32Array(E));gl.uniform1f(u.uLi,st.lib?Math.min(1,2*Math.acos(Math.min(1,Math.abs(st.lib[3])))/.35):0)}
      gl.uniform2f(u.uR,cv.width,cv.height);gl.uniform2f(u.uC0,(st.ml+large()/2)*d,(st.mb+zone()/2)*d);gl.uniform1f(u.uK,ech()*d);gl.uniform1f(u.uY,DY);gl.uniform1f(u.uT,st.t);gl.uniform1f(u.uA,angle(st.h));gl.uniform1f(u.uL,P.l);gl.uniform1f(u.uN,st.nuit);gl.uniform1f(u.uG,ce);gl.uniform1f(u.uEt,P.l?0:st.ciel?1:.55);
      gl.uniform3f(u.uSd,L3[0]/ln,L3[1]/ln,L3[2]/ln);gl.uniform3fv(u.uSc,cs);for(const k of['c1','c2','c3','c4','ink'])gl.uniform3fv(u[k],P[k])});
    const fl=(b,t,x,y)=>quad(G.flou,b,u=>{lie(0,t,u.uX);gl.uniform2f(u.uZ,x,y)});fl(CB.a,CB.im.T[1],1.4/CB.a.w,0);fl(CB.b,CB.a.T[0],0,1.4/CB.a.h);fl(CB.c,CB.b.T[0],1.3/CB.c.w,0);fl(CB.d,CB.c.T[0],0,1.3/CB.c.h);
    quad(G.fin,null,u=>{lie(0,CB.im.T[0],u.uX);lie(1,CB.b.T[0],u.uB1);lie(2,CB.d.T[0],u.uB2);gl.uniform4f(u.uF,Math.max(0,(st.mb-205)/st.H),Math.max(.12,(st.mb-40)/st.H),ce,P.l?.35:.9);gl.uniform2f(u.uR,cv.width,cv.height);gl.uniform3fv(u.uBg,P.bg);gl.uniform1f(u.uT,st.t)});
    st.sale=st.ciel>0&&vuCiel>0&&ce<1;return true}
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
