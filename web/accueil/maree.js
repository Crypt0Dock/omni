/* MARÉE : une arche de verre plantée dans une mer de chrome liquide.
   L'arche est le trajet du soleil : 24 heures sur un cercle, dont ne sort de l'eau que la durée du jour (en décembre, elle est donc basse et courte).
   La perle du logo la parcourt et c'est elle qui éclaire tout. À l'aube elle sort de l'eau, au crépuscule elle y rentre, et la nuit elle luit sous la surface.
   Rien n'est peint : la mer renvoie vraiment le ciel, l'arche et l'heure, en suivant ses propres vagues. */
window.OrynScenes.maree = {
  fab(M, A) {
    const { gl, TETE, PALETTE, BRUIT, MATIERE, tex } = M, T = window.OrynAtelier(M, A), CH = T.chiffres('Michroma', 400), TAU = Math.PI * 2, RA = 4.55, ZA = -6.4;
    M.post.vignette = .36; M.post.halo = .10; M.pix = 1.3e6;
    /* nuages (R), leur détail (G), vagues (pentes en BA) : une seule texture sans raccord */
    const bru = M.peinte(1024, 1024, TETE + BRUIT + `in vec2 v;out vec4 o;
float b(vec2 p,float n){vec2 q=p*n,i=floor(q),f=fract(q);f=f*f*f*(f*(f*6.-15.)+10.);return mix(mix(ha2(mod(i,n)),ha2(mod(i+vec2(1,0),n)),f.x),mix(ha2(mod(i+vec2(0,1),n)),ha2(mod(i+vec2(1,1),n)),f.x),f.y);}
float f(vec2 p,float n,int k){float s=0.,a=.5;for(int i=0;i<k;i++){s+=a*b(p+float(i)*.173,n);n*=2.;a*=.5;}return s;}
float h(vec2 p){return b(p,9.)*.5+b(p+.31,19.)*.27+b(p+.57,37.)*.15+b(p+.11,79.)*.07;}
void main(){vec2 w=vec2(f(v+.21,4.,5),f(v+.67,4.,5))-.5;float c=f(v+w*.20,5.,8),d=f(v+w*.35+.4,14.,6);vec2 e=vec2(1./1024.,0.);float h0=h(v);o=vec4(smoothstep(.30,.74,c),smoothstep(.25,.75,d),.5+(h(v+e.xy)-h0)*14.,.5+(h(v+e.yx)-h0)*14.);}`);
    const HE = M.heures(40);

    const gE = M.fabEnv(`uniform vec4 uJo;
vec3 monde(vec3 d){float y=d.y,j=uJo.x,cr=uJo.y;vec3 s=uAst.xyz;vec3 c=y>0.?mix(uFd[0]*1.3+vec3(.10)*j+mix(C3,C4,.6)*cr*.30,uFd[1]*.8,smoothstep(0.,.55,y)):mix(uFd[0]*.7+vec3(.05)*j,uFd[2]*.4,smoothstep(0.,-.4,y));
 c+=mix(vec3(1.),mix(C1,C4,cr),.4)*exp(-pow(y*11.,2.))*(.35+1.1*max(j,cr));vec3 k=normalize(vec3(-.55,.70,.60));c+=vec3(1.)*smoothstep(.78,.93,dot(d,k))*(1.5+1.1*j);
 float l=smoothstep(.10,.03,abs(dot(d,normalize(vec3(.86,-.10,-.50)))))*smoothstep(.1,.5,dot(d,normalize(vec3(.4,.2,.9))));c+=iris(.12+y*.35)*l*1.3;
 c+=mix(vec3(1.),C4,cr*.6)*uAst.w*(22.*smoothstep(.992,.999,dot(d,s))+1.4*pow(max(dot(d,s),0.),16.));c+=rampe(.5+.5*d.x)*smoothstep(-.15,-.9,y)*.18*(1.-j);return c;}`);

    const g = M.prog(null, TETE + PALETTE + BRUIT + MATIERE + T.CHIF + `in vec2 v;out vec4 o;
uniform sampler2D uBr,uHe;uniform mat3 uB;uniform vec4 uJo,uC,uPe,uLu[6],uNb,uNa,uH,uAr,uOn,uEv[8],uLn;uniform vec3 uO;uniform vec2 uR;uniform float uT;
/* uC : point de fuite (px), focale, hauteur de l'eau · uPe : la perle, son éclat · uH : place de l'heure x, z, taille, mélange · uAr : arche x, z, cos/sin de son orientation · uOn : onde du doigt */
const float RA=${RA.toFixed(2)};
vec2 mod2(vec2 p){return p;}
/* l'arche hors de l'eau couvre exactement le jour ; la nuit occupe la part immergée */
uniform vec2 uSl;/* demi-durée du jour, midi solaire */
#define DJ uSl.x
const float TJ=1.80;float heureDe(float th){float a=abs(th);return uSl.y+sign(th)*(a<TJ?a/TJ*DJ:DJ+(a-TJ)/(PI-TJ)*(12.-DJ));}float parH(float th){return abs(th)<TJ?TJ/DJ:(PI-TJ)/(12.-DJ);}
float ridge(float x){return .012+.030*pow(textureLod(uBr,vec2(x*.23+.37,.61),0.).r,1.5)*smoothstep(.02,.35,abs(x+.05))+.006*textureLod(uBr,vec2(x*1.1,.21),0.).g;}
float duP(float a,float b){return abs(mod(a-b+PI,TAU)-PI);}
/* ---- le ciel ---- */
/* la lumière seule : ce que voient les rayons déviés, et le raccord de l'horizon */
vec3 air(vec3 d,vec3 sd,float az){float y=max(d.y,0.),j=uJo.x,cr=uJo.y;vec3 c=mix(uFd[0]*1.05+C2*.018,uFd[2]*.45+uFd[1]*.30,smoothstep(0.,.42,y));
 c+=(C2*.150+C1*.085+vec3(.012))*j*exp(-y*7.5)+(C2*.022+uFd[0]*.28)*j*exp(-y*1.8);
 c+=(mix(C3,C4,.72)*exp(-y*17.)*.62+C3*exp(-pow((y-.05)*11.,2.))*.17+C2*exp(-pow((y-.15)*7.,2.))*.085)*cr*(.28+.85*az);return c;}
float azim(vec3 d,vec3 sd){return pow(max(dot(normalize(d.xz+1e-4),normalize(sd.xz)),0.),3.);}
vec3 lueur(vec3 d,vec3 sd){float so=max(dot(d,sd),0.);return mix(vec3(1.),C4,.25+.55*uJo.y)*uPe.w*(.10*pow(so,34.)+.022*pow(so,7.));}
vec3 soleil(){return normalize(uPe.xyz-vec3(0.,.8,9.));}
vec3 cielF(vec3 d){vec3 sd=soleil();return air(d,sd,azim(d,sd))+lueur(d,sd);}
vec3 ciel(vec3 d,float lod){float y=max(d.y,0.),j=uJo.x,cr=uJo.y,nu=1.-max(j,cr*.8);vec3 sd=soleil();float az=azim(d,sd);
 vec2 ta=d.xy/max(-d.z,.2);vec3 c=air(d,sd,az);
 /* Voie lactée et étoiles */
 {vec2 m=mat2(.80,.60,-.60,.80)*(ta-vec2(.06,.36));float n0=textureLod(uBr,m*.7+.3,lod).r,n9=textureLod(uBr,m*1.9+.1,lod).g,vo=exp(-pow(m.y*6.+(n0-.5)*1.7,2.));c+=mix(C2,mix(C1,C3,n9),.55)*vo*(.03+.13*n0*n9)*nu;}
 if(lod<2.){for(int k=0;k<2;k++){vec2 p=ta*(k==0?26.:58.),i=floor(p),h=ha22(i+float(k)*17.);float m=ha2(i+3.+float(k)*9.);if(m>.66){float r=length(fract(p)-.2-.6*h)/(k==0?26.:58.)*uC.z;c+=mix(vec3(1.),mix(C1,C4,h.x),.45)*exp(-r*r*(k==0?1.1:2.4))*(m-.60)*(k==0?4.:2.2)*(1.-.97*max(j,cr*.6))*smoothstep(.02,.2,y)*(.7+.3*sin(uT*(1.+h.y*2.)+h.x*40.));}}}
 /* la lune, face au soleil */
 {vec2 m=ta-vec2(.030,.112);float r=length(m)/.036;vec3 n=vec3(m/.036,sqrt(max(1.-r*r,0.)));float t=texture(uBr,m*3.+.3).r*.5+texture(uBr,m*9.).g*.3;float ph=smoothstep(-.1,.5,dot(n,normalize(vec3(.62,.25,.6))));c+=vec3(.92,.94,1.)*(smoothstep(1.,.94,r)*(.12+1.05*t)*ph*1.05+.05*exp(-max(r-1.,0.)*.9))*nu;}
 /* nuages : une nappe plate vue par en dessous, éclairée par la perle */
 vec2 p=d.xz/(d.y+.10)*.052+vec2(uT*.0007,uLn.w*.012);float n1=textureLod(uBr,p,lod).r,n2=textureLod(uBr,p*2.7+.2,lod).g,cv=uJo.z,k=smoothstep(.72-cv*.62,1.36-cv*.62,n1+n2*.42),om=textureLod(uBr,p+normalize(sd.xz)*vec2(1.,-1.)*.012,lod).r;
 float re=clamp((n1-om)*3.4+.36,0.,1.3);vec3 nc=uFd[0]*.42+uFd[1]*.5+(vec3(.13)+C2*.10+C1*.03)*j*(.10+re)+mix(C3,C4,.5)*cr*(.04+.62*re*(.25+az))*exp(-y*3.4)+C2*.03*cr+vec3(.042,.046,.062)*nu*re;c=mix(c,nc,k*smoothstep(.02,.16,y)*.94);
 /* relief lointain, pour l'échelle */
 {float r=ridge(ta.x+uAr.x*.01);float e=smoothstep(.0016,-.0016,ta.y-r)*step(0.,ta.y);c=mix(c,uFd[1]*.55+mix(C2,mix(C3,C4,.6),cr)*(.012+.05*cr+.03*j)*(.4+ta.y/r),e*(1.-.35*smoothstep(1.,2.,lod)));}
 return c+lueur(d,sd);}
/* ---- l'arche ---- */
/* coupe d'un rayon avec le tore ; rend la distance, ou −1 */
float tore(vec3 o,vec3 d,out vec3 N,out float th){float t=-o.z/d.z;if(t<0.)return -1.;vec3 p=o+d*t;const float r=.36;float q=length(p.xy)-RA;if(abs(q)>r*1.7)return -1.;t-=r*1.15/abs(d.z);for(int i=0;i<9;i++){p=o+d*t;float s=length(vec2(length(p.xy)-RA,p.z))-r;t+=s;if(s<.004)break;}p=o+d*t;vec2 a=normalize(p.xy);float s=length(vec2(length(p.xy)-RA,p.z))-r;if(s>.05)return -1.;N=normalize(vec3(a*(length(p.xy)-RA),p.z));th=atan(p.x,p.y);return t;}
vec3 toL(vec3 p){return vec3(p.x*uAr.z-p.z*uAr.w,p.y,p.x*uAr.w+p.z*uAr.z);}vec3 toM(vec3 p){return vec3(p.x*uAr.z+p.z*uAr.w,p.y,-p.x*uAr.w+p.z*uAr.z);}
/* l'arche et la perle, par-dessus ce que voit déjà le rayon ; tm : distance à ne pas dépasser */
vec3 arche(vec3 ro,vec3 rd,float lod,float tm,vec3 c){vec3 o=toL(ro-vec3(uAr.x,uLn.x,uAr.y)),d=toL(rd);vec3 N;float th;
 float t0=-o.z/d.z;if(t0>0.&&t0<tm){vec3 p=o+d*t0;float R=length(p.xy),a=atan(p.x,p.y),h=heureDe(a),ph=parH(a);
  if(lod<2.&&p.y+uLn.x>-.3){/* les heures, posées dans l'air contre l'arche */float he=floor(h+.5),dx=(h-he)*ph*R/.60,dy=(R-(RA-.82))/.60;if(abs(dx)<1.&&abs(dy)<.5)c+=vec3(1.)*texture(uHe,vec2((mod(he,24.)+.5+dx*.5)/24.,.5+dy)).r*.55*uLn.z;}
  for(int i=0;i<8;i++){vec4 z=uEv[i];if(z.w<=0.)continue;float k=max(duP(a,z.x)-z.y,0.)*RA;c+=mix(iris(z.z),vec3(1.),.2)*z.w*exp(-abs(R-RA)*2.4)*exp(-k*3.)*.22*uLn.z;}
  float gl=length(p.xy-uLn.xy*0.-vec2(sin(uH.y*0.),0.)*0.-uOn.zw*0.);gl=0.;}
 float t=tore(o,d,N,th);if(t>0.&&t<tm){vec3 p=o+d*t;if(p.y+uLn.x>-.02){vec3 n=toM(N),W=reflect(rd,n);float cv=max(dot(-rd,n),0.),F=fres(cv,.045),h=heureDe(th);
  /* verre : on voit le ciel au travers, dévié ; la tranche s'irise ; des cannelures fines le parcourent */
  vec3 rf=normalize(rd-n*(.22+.55*(1.-cv)));float ca=.5+.5*cos(th*RA*17.);vec3 ir=iris(th*.42+.30);vec3 g=cielF(vec3(rf.x,abs(rf.y),rf.z))*mix(vec3(1.),ir,.35)*.80;
  g+=ir*(.035+.10*ca*ca*cv)*(.7+.8*uJo.x)+ir*pow(1.-cv,1.8)*.85;g+=min(env(W,.03),vec3(5.))*(F*1.5+.05)*uMa.z;
  float q=abs(fract(h*4.+.5)-.5)/4.,hr=abs(fract(h+.5)-.5),w=.012;g+=vec3(1.)*(smoothstep(w*1.6,w*.4,q)*smoothstep(.12,.05,abs(N.z*.36-.30))*.6+smoothstep(w*2.2,w*.6,hr)*smoothstep(.0,.5,cv)*.9)*uLn.z*.75;
  /* les rendez-vous allument le cœur du verre */
  float co=exp(-dot(cross(N,vec3(0.,0.,1.)).xy,cross(N,vec3(0.,0.,1.)).xy)*2.6);for(int i=0;i<8;i++){vec4 z=uEv[i];if(z.w<=0.)continue;float k=duP(th,z.x)-z.y;g+=mix(iris(z.z),vec3(1.),.28)*z.w*(smoothstep(.006,-.006,k)*(.16+2.5*co*co)+.5*exp(-max(k,0.)*16.))*uLn.z;}
  /* la lumière de la perle file dans le jonc */
  float k=duP(th,uOn.w);g+=mix(vec3(1.),C4,.25+.5*uJo.y)*(exp(-k*13.)*2.6+exp(-k*3.2)*.42*co)*uLn.z*(.35+.65*uPe.w);
  float ap=smoothstep(uJo.w*4.6+.0,uJo.w*4.6-.25,abs(th));c=mix(c,g,ap*smoothstep(-.02,.05,p.y+uLn.x));}}
 /* la perle */
 {vec3 e=uPe.xyz-ro;float b=dot(e,rd);if(b>0.){float r=length(e-rd*b)/.46;float y=uPe.y+(ro+rd*b-uPe.xyz).y;float vi=smoothstep(-.05,.05,y);vec3 pc=mix(vec3(1.),C4,.18+.42*uJo.y);c+=mix(pc,C2,.55)*.13*exp(-max(r-1.,0.)*.34)*uPe.w*vi*uLn.z;c+=pc*(smoothstep(1.,.9,r)*9.+1.5*exp(-max(r-1.,0.)*1.3))*uPe.w*vi*uLn.z;}}
 return c;}

/* ---- l'heure : quatre volumes de métal liquide debout dans l'eau ---- */
float hd(vec2 k){float s=k.x<0.?-1.:1.,i=clamp(floor((k.x-s*.17*1.19)/1.19+2.),0.,3.);vec2 z=vec2(k.x-(i-1.5)*1.19-(i<1.5?-.17:.17)*1.19,k.y);int n=int(i);float d=chiffre(z,uNb[n]);if(uH.w<1.&&uNb[n]!=uNa[n]){/* le chiffre fond, puis l'autre se dresse */float m=uH.w,a=chiffre(z+vec2(sin(k.y*9.+k.x*4.)*.05*m,m*1.5),uNa[n]),b=chiffre(z+vec2(0.,(1.-smoothstep(.35,1.,m))*1.3),uNb[n]);d=min(a,b);}vec2 q=vec2(k.x,abs(k.y)-.20);return min(d,length(max(abs(q)-.028,0.))-.030);}
const float EP=.30,ROT=.20;
/* rend la couverture du pixel (0 à 1) : les bords sont adoucis sans suréchantillonner */
float chiffres(vec3 ro,vec3 rd,int pas,float w,out vec3 K,out vec3 N,out float t){vec3 o=ro-vec3(0.,.5*uH.z+uH.x,uH.y);float c=cos(ROT),s=sin(ROT);o=vec3(o.x*c-o.z*s,o.y,o.x*s+o.z*c)/uH.z;vec3 d=vec3(rd.x*c-rd.z*s,rd.y,rd.x*s+rd.z*c);float t0=(EP*.5-o.z)/d.z,t1=(-EP*.5-o.z)/d.z;if(t0<0.||t1<t0)return 0.;vec3 p=o+d*t0;if(abs(p.x)>3.4||p.y>.9||p.y<-1.2)return 0.;
 float dt=(t1-t0)/float(pas);bool ok=false;float tt=t0,dd=9.,mi=9.,tm=t0,al=1.;for(int i=0;i<=pas;i++){tt=t0+dt*float(i);p=o+d*tt;dd=hd(p.xy);if(dd<mi){mi=dd;tm=tt;}if(dd<0.){ok=true;break;}}if(!ok){al=smoothstep(w*1.1,0.,mi);if(al<=.01)return 0.;tt=tm;p=o+d*tt;}
 if(ok&&tt>t0){float a=tt-dt,b=tt;for(int i=0;i<4;i++){float m=.5*(a+b);if(hd((o+d*m).xy)<0.)b=m;else a=m;}tt=b;p=o+d*tt;}
 const vec2 e=vec2(.014,0.);vec2 G=vec2(hd(p.xy+e.xy)-hd(p.xy-e.xy),hd(p.xy+e.yx)-hd(p.xy-e.yx));G/=max(length(G),1e-4);float pr=smoothstep(0.,.070,-hd(p.xy));bool av=tt<=t0;N=av?normalize(vec3(G*(1.-pr)*1.2+vec2(p.x*.03,p.y*.18),1.)):normalize(vec3(G,.10));
 N=normalize(N+vec3(sin(p.y*7.+uT*.8+p.x*3.),cos(p.x*5.-uT*.6+p.y*4.),0.)*.055);/* le métal reste un peu liquide */N=vec3(N.x*c+N.z*s,N.y,-N.x*s+N.z*c);K=vec3(p.xy,av?1.:0.);t=tt*uH.z;return al;}
vec3 metalH(vec3 K,vec3 N,vec3 rd){float y=K.y+.5;vec3 ch=mix(vec3(.93,.93,.97),vec3(.42,.40,.54),smoothstep(.66,.46,y)*smoothstep(.16,.42,y));ch=mix(ch,vec3(1.),smoothstep(.62,1.,y));ch=mix(ch,mix(vec3(1.),mix(C1,C4,uJo.y),.45),smoothstep(.22,0.,y));vec3 e=min(env(reflect(rd,N),.05),vec3(5.));
 vec3 c=K.z>.5?ch*(.80+.12*uJo.x)+e*.42:ch*.10+e*.70+iris(K.y*.4+.2)*.10;vec3 l=normalize(uPe.xyz-vec3(uH.x,.5,uH.y));c+=mix(vec3(1.),C4,.3+.5*uJo.y)*pow(max(dot(N,l),0.),3.)*uPe.w*.55;return c*uMa.z;}
/* ---- la mer ---- */
vec3 vague(vec2 p,float d,float px){/* pente de la surface : houle lente, rides, et ce que le doigt et les gouttes y dessinent */
 vec2 q=p+vec2(sin(p.y*.35+uT*.22),cos(p.x*.31-uT*.19))*.8;vec2 n=vec2(cos(q.x*.95+q.y*.38+uT*.55)*.55+cos(q.x*.42-q.y*1.25-uT*.48)*.35,sin(q.y*1.55-q.x*.52+uT*.62)*.75+cos(q.y*.72+q.x*.9-uT*.33)*.45)*.060;
 vec4 a=texture(uBr,p*.055+vec2(uT*.0045,-uT*.0031)),b=texture(uBr,p*.021-vec2(uT*.0022,uT*.0030)+.4);n+=((a.ba-.5)*.62+(b.ba-.5)*.85)*(1.+1.6*uJo.w*0.);
 if(uLn.w>=0.){float pl=uB[2].z*0.+uAr.x*0.;}return vec3(n,0.);}
void main(){vec2 P=v*uR;vec3 rd=normalize(vec3((P-uC.xy)/uC.z,-1.)),ro=uO,c;float px=1./uC.z;vec3 K,N;float t;
 float ts=rd.y<-1e-4?-ro.y/rd.y:1e5,h=chiffres(ro,rd,9,px*9.4/uH.z,K,N,t);if(t>ts)h=0.;
 /* un seul regard vers le ciel par point : direct au-dessus de l'horizon, renvoyé par l'eau en dessous */
 bool eau=rd.y<-1e-4;vec3 p=ro,W=rd,M=vec3(0.,1.,0.);vec2 n=vec2(0.);float F=1.,di=ts,lod=0.;c=vec3(0.);
 if(h<=.995){if(eau){p=ro+rd*ts;lod=1.2;float at=1./(1.+di*.055);n=vague(p.xz,di,px).xy*mix(.35,1.,at);
  /* l'onde partie du doigt */
  if(uOn.z>0.){vec2 k=p.xz-uOn.xy;float r=length(k),w=r-uOn.z*5.2;n+=k/max(r,.1)*sin(w*4.2)*exp(-w*w*1.1)*.30*exp(-uOn.z*1.5);}
  /* chaque goutte creuse son ménisque */
  for(int i=0;i<6;i++){vec4 l=uLu[i];if(l.z<1.)continue;vec2 k=(P-l.xy+vec2(0.,l.z*.42))/l.z*vec2(1.,2.5);float r=length(k);n+=normalize(k+1e-3)*vec2(1.,-1.)*(exp(-max(r-1.,0.)*2.4)*.30+sin(r*7.-uT*2.2-float(i))*exp(-r*1.15)*.10)*step(1.,r+.2);}
  if(uLn.w>.02){vec2 g=p.xz*2.6,i=floor(g);vec2 h2=ha22(i);float ph=fract(uT*.9+h2.x*7.),r=length(fract(g)-.25-.5*h2);n+=normalize(fract(g)-.25-.5*h2+1e-3)*sin((r-ph*.5)*44.)*exp(-pow((r-ph*.45)*13.,2.))*(1.-ph)*uLn.w*.5*at;}
  M=normalize(vec3(-n.x,1.,-n.y));W=reflect(rd,M);W.y=abs(W.y)+.004;W=normalize(W);F=mix(.62,1.,pow(1.-max(dot(-rd,M),0.),3.));}
 c=ciel(W,lod);{float pr=eau?smoothstep(3.1,5.6,di):1.;if(pr>0.)c=mix(c,arche(p,W,lod,1e4,c),pr);}
 if(eau){vec3 K2,N2;float t2,h2=chiffres(p,W,3,.03,K2,N2,t2);if(h2>0.)c=mix(c,metalH(K2,N2,W)*.80,h2);
  c=c*F*vec3(.93,.94,1.)+uFd[1]*.10;
  /* chemin de lumière : la perle étalée par les rides */
  vec3 L=uPe.xyz-p,H=normalize(normalize(L)-rd);float sp=pow(max(dot(normalize(M*vec3(1.,1.,.35)),normalize(H*vec3(1.,1.,.35))),0.),900.);c+=mix(vec3(1.),C4,.25+.55*uJo.y)*sp*uPe.w*1.5*uLn.z*smoothstep(1.5,7.,di);
  /* la nuit, la perle est sous l'eau : elle éclaire la mer par en dessous */
  {float so=smoothstep(.15,-.5,uPe.y);vec2 k=(p.xz-uPe.xz)*vec2(1.,.42);float r=length(k+n*3.5);vec3 ir=rampe(clamp(r*.13,0.,.62));c+=(ir*exp(-r*r*.050)*.40+vec3(1.)*exp(-r*r*.9)*.75)*so*uLn.z*(.8+.2*sin(uT*.7));}
  c=mix(c,cielF(vec3(rd.x,.004,rd.z))*.9,smoothstep(24.,150.,di));if(di>9.)c=arche(ro,rd,1.,ts,c);}}
 if(h>0.)c=mel(c,metalH(K,N,rd),h);
 /* brume à l'horizon */
 {float y=abs(rd.y);c+=(mix(C3,C4,.7)*uJo.y*.30+vec3(.10)*uJo.x+C2*.030)*exp(-y*46.);}
 /* les catégories : des gouttes de chrome sombre */
 for(int i=0;i<6;i++){vec4 l=uLu[i];if(l.z<1.)continue;vec2 k=(P-l.xy)/l.z;float r=length(k*vec2(1.,1.10));if(k.y<0.&&r>1.)c*=1.-.35*exp(-(r-1.)*4.);if(r<1.03){vec3 n=vec3(k.x,k.y*1.10,sqrt(max(1.-r*r,0.)));vec3 W=reflect(vec3(0.,0.,-1.),n);float F=fres(n.z,.10);vec3 m=uFd[0]*.22+vec3(.010)+min(env(W,.02),vec3(7.))*(F*1.3)*uMa.z;float an=pow(1.-n.z,2.);m+=iris(k.x*.25+k.y*.35+.12)*an*.62;
  /* le bas de la goutte renvoie la ligne d'horizon */m+=mix(vec3(1.),mix(C1,C4,uJo.y),.35)*exp(-pow((k.y+.30+.12*k.x*k.x)*9.,2.))*.16*(.6+uJo.x);m+=vec3(1.)*pow(max(dot(n,normalize(vec3(-.40,.70,.60))),0.),110.)*2.2;m+=C2*exp(-r*r*3.)*(.06+.30*l.w);c=mel(c,m,smoothstep(1.+.8/l.z,1.-.8/l.z,r));}}
 if(uLn.w>.02){vec2 q=P*vec2(.11,.012)+vec2(P.y*.004,uT*7.);float s=smoothstep(.988,1.,ha2(floor(q)))*smoothstep(.5,.1,abs(fract(q.x)-.5));c+=vec3(.55,.6,.7)*s*uLn.w*.09;}
 o=vec4(max(c,0.),1.);}`.replace('vec2 mod2(vec2 p){return p;}\n', '').replace("  float gl=length(p.xy-uLn.xy*0.-vec2(sin(uH.y*0.),0.)*0.-uOn.zw*0.);gl=0.;}\n", "  }\n").replace(" if(uLn.w>=0.){float pl=uB[2].z*0.+uAr.x*0.;}return vec3(n,0.);}", " return vec3(n,0.);}").replace('*(1.+1.6*uJo.w*0.)', ''));

    const L = { moon: [] }, ouv = new Ressort(0, 6, 1), alt = new Ressort(1.35, 8, .9), nb = T.compteur(), press = Array.from({ length: 6 }, () => new Ressort(0, 16, .6)), SO = { d: 4.3, m: 12.7 }; let onde = 0, ox = 0, oz = 0, pe = [0, 0, 0], F = 620;
    nb.neuf = () => {};
    function placer() { const z = A.zone(), W = M.W, H = M.H, mob = A.mob; L.hz = H - (z.y + z.h * (mob ? A.immersif ? .50 : .47 : A.immersif ? .50 : .52)); L.F = mob ? Math.min(W * 1.60, z.h * 1.2) : Math.min(H * 1.02, W * .72); L.x = mob ? W / 2 : z.x + z.w / 2; }
    /* l'arche : son centre est sous l'eau, juste assez pour que le soleil en sorte au lever et y rentre au coucher */
    const TJ = 1.80, enfonce = RA * Math.cos(TJ), oriente = -.36, an = h => { const DJ = SO.d, VER = SO.m, k = (((h - VER) % 24) + 36) % 24 - 12; const a = Math.abs(k); return Math.sign(k) * (a < DJ ? a / DJ * TJ : TJ + (a - DJ) / (12 - DJ) * (Math.PI - TJ)); }, de = t => { const DJ = SO.d, VER = SO.m, a = Math.abs(t); return VER + Math.sign(t) * (a < TJ ? a / TJ * DJ : DJ + (a - TJ) / (Math.PI - TJ) * (12 - DJ)); };
    const X = { progs: [g, bru.g], duree: 3, pret: () => bru.fais(), taille: placer, menus: placer, envCle: () => (A.h * 8 | 0) + A.cle,
      env(u) { const a = an(A.h); gl.uniform4f(u.uAst, ...Mat.n([Math.sin(a) * .8, Math.max(.12, Math.cos(a)), .35]), Math.min(1, A.jour(A.h) + .6 * A.crep(A.h))); gl.uniform4f(u.uJo, A.jour(A.h), A.crep(A.h), 0, 0); },
      libere() { bru.libere(); HE.libere(); },
      glisse(dx, dy) { A.tire(dx / 46); alt.pose(Math.max(.55, Math.min(4.2, alt.x + dy * .008))); }, lache(e) { A.lance(e.vx / 46); alt.va(1.35); }, molette(x, y) { A.tire((Math.abs(x) > Math.abs(y) ? x : y) / 90); },
      /* toucher l'arche y conduit le soleil ; toucher l'eau y fait naître une onde */
      touche(e) { const d = [(e.X - L.x) / F, (M.H - e.Y - L.hz) / F, -1], ro = [0, alt.x, 9]; const co = Math.cos(oriente), si = Math.sin(oriente), px = ro[0] - L.ax, pz = ro[2] - ZA, o = [px * co - pz * si, ro[1] + enfonce, px * si + pz * co], q = [d[0] * co - d[2] * si, d[1], d[0] * si + d[2] * co], t = -o[2] / q[2], p = [o[0] + q[0] * t, o[1] + q[1] * t], r = Math.hypot(...p);
        if (Math.abs(r - RA) < .9 && p[1] > enfonce - .2) { const h = de(Math.atan2(p[0], p[1])), base = Math.floor(A.h / 24) * 24, v = JR().find(v => h + base > v.a - .2 && h + base < v.b + .2); A.aller(A.dec + (v ? v.a + .02 : h + base) - A.h); A.son('choisit'); } else if (d[1] < 0) { const t = -ro[1] / d[1]; ox = d[0] * t; oz = 9 - t; onde = .001; A.son('onde'); } },
      bouge: () => ouv.bouge || alt.bouge || nb.m < 1 || onde > 0, ouvre(i) { ouv.va(i === null && !A.page ? 0 : 1); },
      avant(dt) { SO.d = Math.max(2.5, Math.min(9.5, (A.coucher - A.lever) / 2)); SO.m = (A.lever + A.coucher) / 2; ouv.pas(dt); alt.pas(dt); nb.pas(dt); if (onde) { onde += dt; if (onde > 2.6) onde = 0; } },
      dessine() { const e = M.ent, o = ouv.x, W = M.W, H = M.H, mob = A.mob, z = A.zone(), en = 1 - (1 - A.LIS(e, 0, .9)) ** 2, j = A.jour(A.h), cr = A.crep(A.h); F = L.F * (1 + .9 * o + (1 - en) * .25); const hz = L.hz + o * H * (mob ? .17 : .05), y0 = alt.x + (A.calme ? 0 : Math.sin(M.t * .43) * .035) + (1 - en) * 2.2;
        L.ax = mob ? -.06 : 0; const a = an(A.h), co = Math.cos(oriente), si = Math.sin(oriente), lx = Math.sin(a) * RA, ly = Math.cos(a) * RA - enfonce; pe = [L.ax + lx * co, ly, ZA - lx * si]; const hors = A.LIS(ly, -.5, .25);
        M.base = [1, 0, 0, 0, 1, 0, 0, 0, 1]; const sx = pe[0] / (9 - pe[2]) * F, sy = (ly - y0) / (9 - pe[2]) * F; M.lumiere = hors > .02 ? [sx / W * 1.6, .25 + Math.max(0, sy) / H, .5] : [-.35, .85, .5];
        const u = (M.vise(M.scene), M.sers(g)); tex(0, bru.t, u.uBr); tex(1, HE.t, u.uHe); tex(2, CH.t, u.uCh); gl.uniform4f(u.uC, L.x - (mob ? 0 : o * W * .12), hz, F, 0); gl.uniform3f(u.uO, 0, y0, 9); gl.uniform2f(u.uR, W, H); gl.uniform1f(u.uT, A.calme ? 3 : M.t);
        gl.uniform4f(u.uJo, j, cr, A.nua(A.h), A.LIS(e, .15, .8)); gl.uniform4f(u.uPe, ...pe, hors); gl.uniform4f(u.uAr, L.ax, ZA, co, si); gl.uniform2f(u.uSl, SO.d, SO.m); gl.uniform4f(u.uLn, -enfonce, SO.m, A.LIS(e, .5, .95), A.plu(A.h)); gl.uniform4f(u.uOn, ox, oz, onde, a % TAU);
        const ht = mob ? .985 : 1.14, zh = mob ? -.4 : .2; L.zh = zh; /* à l'arrivée, l'heure sort de l'eau */ gl.uniform4f(u.uH, -(1 - A.LIS(e, .30, .92)) * 1.45 * ht, zh, ht, nb.m); gl.uniform4f(u.uNb, ...nb.nb); gl.uniform4f(u.uNa, ...nb.na);
        const E = [], base = Math.floor(A.h / 24) * 24, h = A.h; for (const v of A.JOUR.filter(v => v.b > base && v.a < base + 24)) { if (E.length >= 32) break; { const a = an(Math.max(v.a, base + SO.m - 12 + .005)), b = an(Math.min(v.b, base + SO.m + 11.995)), l = ((b - a) % TAU + TAU) % TAU; E.push(a + l / 2, l / 2, .08 + v.i % 4 * .22, v.b <= h ? .28 : v.a <= h ? 1.3 : .85); } } while (E.length < 32) E.push(0); gl.uniform4fv(u.uEv, E);
        /* les gouttes, de 0 à 6 : posées en arc, comme le reflet de l'arche. À quatre, elles sont assez grosses pour se lire d'un coup d'œil et tiennent toute la largeur. */
        const NM = Math.min(6, A.MODS.length), serre = NM > 4, gr = Math.min(1, L.F / 979) /* au bureau, elles gardent leur taille face à l'heure */, rm = mob ? serre ? Math.min(26, W * .067) : Math.min(35, W * .09, z.h * .085) : (serre ? 40 : 48) * gr, lu = [], bas = H - z.y - z.h, pas = mob ? Math.min(serre ? 99 : 2.9 * rm, (W - 2 * rm - 20) / Math.max(1, NM - 1)) : (serre ? 150 : 245) * gr, t1 = Math.max(1.5, (NM - 1) / 2); L.rm = rm;
        for (let i = 0; i < 6; i++) { const p = press[i], ei = A.immersif || i >= NM ? 0 : A.LIS(e, .5 + i * .05, .85 + i * .03) * Math.max(0, 1 - o * 1.6); p.pas(M.dt); const t = i - (NM - 1) / 2, x = L.x + t * pas, y = bas + rm + (mob ? 44 : 50) + (t / t1) ** 2 * (mob ? 20 : (serre ? 34 : 46) * gr) + (A.calme ? 0 : Math.sin(M.t * .9 + i * 1.3) * 2.2); L.moon[i] = [x, y, rm, ei]; lu.push(x, y, rm * ei, p.x); } gl.uniform4fv(u.uLu, lu);
        gl.bindVertexArray(M.tri); gl.drawArrays(gl.TRIANGLES, 0, 3); },
      apresDom() { L.moon.forEach((m, i) => A.place(i, m[0], M.H - m[1], L.rm, m[3])); } };
    function JR() { const b = Math.floor(A.h / 24) * 24; return A.JOUR.filter(v => v.b > b && v.a < b + 24); }
    placer(); return X;
  } };
