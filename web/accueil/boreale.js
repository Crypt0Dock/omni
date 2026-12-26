/* BORÉALE : l'heure est écrite dans le ciel par une aurore, au-dessus d'un lac de glace noire.
   L'horizon est la frise du temps : neuf degrés par heure. Glisser, c'est tourner la tête vers plus tard ou plus tôt. Chaque rendez-vous est un rideau de lumière posé sur la rive, large comme sa durée.
   Le jour, le soleil rase les montagnes et la glace en suspension dessine autour de lui un halo de 22 degrés et ses deux faux soleils : l'anneau et la perle d'Oryn, tels que la nature les fait. La nuit, la lune prend sa place.
   Les montagnes sont un vrai relief parcouru par les rayons ; la glace reflète tout ce qui est au-dessus d'elle. */
window.OrynScenes.boreale = {
  fab(M, A) {
    const { gl, TETE, PALETTE, BRUIT, MATIERE, tex } = M, T = window.OrynAtelier(M, A), CH = T.chiffres('Michroma', 400), TAU = Math.PI * 2, PH = TAU / 40, HC = .18, RH = .40;
    M.post.vignette = .30; M.post.halo = .14; M.pix = 1.45e6;
    const FR = `float b(vec2 p,float n){vec2 q=p*n,i=floor(q),f=fract(q);f=f*f*f*(f*(f*6.-15.)+10.);return mix(mix(ha2(mod(i,n)),ha2(mod(i+vec2(1,0),n)),f.x),mix(ha2(mod(i+vec2(0,1),n)),ha2(mod(i+vec2(1,1),n)),f.x),f.y);}
float f(vec2 p,float n,int k){float s=0.,a=.5;for(int i=0;i<k;i++){s+=a*b(p+float(i)*.173,n);n*=2.;a*=.5;}return s;}
`;
    /* R nuages, G détail, B crêtes de montagne, A filaments d'aurore */
    const bru = M.peinte(1024, 1024, TETE + BRUIT + 'in vec2 v;out vec4 o;' + FR + `void main(){vec2 w=vec2(f(v+.21,4.,5),f(v+.67,4.,5))-.5;float c=f(v+w*.22,5.,8),d=f(v+w*.35+.4,14.,6),r=0.,a=.5,n=5.,m=1.;for(int i=0;i<7;i++){float k=1.-abs(2.*b(v+w*.10+float(i)*.27,n)-1.);k*=k;r+=a*k*m;m=clamp(k*1.6,0.,1.);n*=2.;a*=.5;}
 float l=0.;a=.62;n=4.;for(int i=0;i<3;i++){float k=1.-abs(2.*b(v+w*.42+float(i)*.31,n)-1.);l+=a*pow(k,9.);n*=2.;a*=.55;}o=vec4(smoothstep(.30,.74,c),smoothstep(.25,.75,d),clamp(r*1.25,0.,1.),clamp(l,0.,1.));}`, null, { carreau: true, depart: true });
    /* R grandes fissures, G fines fissures, B givre, A bulles prises dans la glace */
    const gla = M.peinte(1024, 1024, TETE + BRUIT + 'in vec2 v;out vec4 o;' + FR + `vec2 hv(vec2 i,float n){return ha22(mod(i,n)+n*3.1);}
float vor(vec2 p,float n){vec2 q=p*n,i=floor(q),g0=fract(q),mr=vec2(0.);float md=8.;for(int y=-1;y<=1;y++)for(int x=-1;x<=1;x++){vec2 g=vec2(x,y),r=g+hv(i+g,n)-g0;float d=dot(r,r);if(d<md){md=d;mr=r;}}md=8.;for(int y=-2;y<=2;y++)for(int x=-2;x<=2;x++){vec2 g=vec2(x,y),r=g+hv(i+g,n)-g0;vec2 e=r-mr;if(dot(e,e)>1e-5)md=min(md,dot(.5*(mr+r),normalize(e)));}return md/n;}
void main(){vec2 w=vec2(f(v+.31,6.,5),f(v+.77,6.,5))-.5;vec2 p=v+w*.10;float a=vor(p,3.),b1=vor(p+.37,8.),m=f(v+.5,4.,3),m2=f(v+.13,7.,4);float R=exp(-a*420.)*.9+exp(-a*70.)*.16;float G=(exp(-b1*700.)*.9+exp(-b1*150.)*.12)*smoothstep(.42,.60,m);float gi=smoothstep(.50,.78,f(v+w*.3,5.,8));
 float bu=0.;vec2 q=v*22.,i=floor(q);for(int y=-1;y<=1;y++)for(int x=-1;x<=1;x++){vec2 g=vec2(x,y);vec2 h=ha22(mod(i+g,22.)+5.);float s=ha2(mod(i+g,22.)+9.);if(s>.62){float r=length(fract(q)-g-h)/(.10+.30*(s-.62));bu=max(bu,smoothstep(1.,.86,r)*(.35+.65*smoothstep(.45,.95,r)));}}o=vec4(R,G,gi,bu*smoothstep(.42,.6,m2));}`, null, { carreau: true, depart: true });
    const HE = M.heures(42);

    const CIEL = `uniform sampler2D uBr;uniform vec4 uJo,uSo;uniform float uAz;
/* s : direction à l'écran (tangentes) ; w : la même, tournée avec l'heure. uSo : astre (x, y, force, 1 soleil ou 0 lune) */
vec3 ciel(vec2 s,vec3 w){float j=uJo.x,cr=uJo.y,nu=1.-max(j,cr*.85),y=max(s.y,0.);vec2 so=s-uSo.xy;float ds=length(so),pr=exp(-ds*ds*3.);
 vec3 c=mix((C1*.24+C2*.12+vec3(.155))*j,(C2*.20+uFd[0]*1.1+vec3(.006))*j,smoothstep(0.,.75,y));c+=(mix(C4,C3,smoothstep(.0,.30,y))*exp(-y*4.2)*(.42+.80*pr)+C2*.17*exp(-pow((y-.42)*3.4,2.)))*cr;c+=(uFd[2]*.6+uFd[0]*.22+C2*.018*smoothstep(.9,.0,y)+C1*.022*exp(-y*7.))*nu;return max(mix(vec3(dot(c,vec3(.3,.5,.2))),c,1.+.42*j),0.);}
vec3 astre(vec2 s){float cr=uJo.y;vec2 so=s-uSo.xy;float ds=length(so),q=uSo.w;vec3 ch=mix(vec3(1.),mix(C4,C3,.12),.12+.60*cr);vec3 c=ch*uSo.z*(mix(1.4,7.,q)*smoothstep(.030,.024,ds)+.75*exp(-ds*9.)+.17*exp(-ds*2.6));
 /* halo de 22 degrés : bord intérieur net et chaud, extérieur doux et froid */
 float e=ds-${RH.toFixed(2)},a=e<0.?exp(-e*e*9000.):exp(-e*26.);vec3 ir=mix(mix(C4,C3,.35),mix(vec3(1.),C1,.55),smoothstep(-.006,.034,e));float an=so.y/max(ds,.001);float ha=a*(.26+.40*pow(max(an,0.),14.)+.12*abs(so.x)/max(ds,.001))+.035*exp(-abs(e)*7.);c+=mix(ir,vec3(1.),.25)*ha*uSo.z*mix(.9,1.5,q);
 /* les deux faux soleils, avec leur traîne vers l'extérieur */
 float x=abs(so.x)-${(RH * 1.05).toFixed(3)},yy=so.y+x*x*.2;float p=exp(-yy*yy*2600.)*(x<0.?exp(-x*x*3800.):exp(-x*13.));c+=mix(mix(C4,vec3(1.),.4),mix(C1,vec3(1.),.5),smoothstep(-.01,.05,x))*p*uSo.z*mix(.55,1.9,q);
 c+=ch*exp(-abs(so.x)*95.)*exp(-abs(so.y)*6.)*.28*uSo.z;return c;}
`;
    const gE = M.fabEnv(CIEL + `vec3 monde(vec3 d){vec3 c;if(d.y>0.)c=ciel(vec2(d.x,d.y)*1.1,d);else c=ciel(vec2(d.x,-d.y)*1.1,d)*.30+uFd[1]*.3;float s=dot(d,normalize(vec3(uSo.x,.15,1.)));c+=vec3(1.)*uSo.z*(14.*smoothstep(.985,.996,s)+.5*pow(max(s,0.),8.));float n=textureLod(uBr,vec2(atan(d.x,d.z)*.4,.3),1.).r;c+=mix(C1,C2,smoothstep(.2,.8,d.y+.3*n))*smoothstep(.12,.30,d.y+.2*n)*smoothstep(.95,.5,d.y)*n*(.30+1.1*(1.-uJo.x));vec3 k=normalize(vec3(-.6,.66,.45));c+=vec3(1.)*smoothstep(.86,.95,dot(d,k))*1.8;c+=vec3(.8)*exp(-abs(d.y)*60.)*.4;return c;}`);

    const REL = `
/* le relief : des chaînes de montagnes autour du lac ; la rive serpente */
float rive(vec2 p){return 4.6+2.2*(textureLod(uBr,p*.021+.4,1.).r-.5);}
float mont(vec2 p,float l){float r=length(p),e=r-rive(p);if(e<0.)return -.02;vec4 t=textureLod(uBr,p*.043,l),t2=textureLod(uBr,p*.163+.2,l);float k=smoothstep(0.,5.5,e);return e*.012+k*(.10+1.38*t.b*t.b*(.55+.9*t.r))+.16*t2.b*k+smoothstep(10.5,15.,r)*.42+.05*t2.g*smoothstep(0.,1.2,e);}
`;
    /* passe du haut : ciel, astre, aurores, heure, montagnes. Sert aussi de reflet. */
    const gH = M.prog(null, TETE + PALETTE + BRUIT + MATIERE + T.CHIF + T.VOLUME + CIEL + REL + `in vec2 v;out vec4 o;uniform vec4 uC,uH,uEv[8],uEn;uniform vec2 uR;uniform float uT,uHr;
/* uC : centre, horizon, focale · uH : heure (x, y, hauteur, présence) · uEn : allumage, souffle du doigt, ouverture, éclat */
vec3 etoiles(vec3 d){vec3 c=vec3(0.);vec2 m=vec2(atan(d.x,d.z)*1.6,d.y*2.15/(.35+length(d.xz)));for(int k=0;k<3;k++){float f=k==0?15.:k==1?37.:83.;vec2 p=m*f,i=floor(p),h=ha22(i+float(k)*17.);float w=ha2(i+3.+float(k)*9.);if(w>.74){float r=length(fract(p)-.2-.6*h)/f*uC.z;c+=mix(vec3(1.),mix(C1,C4,h.x),.35)*exp(-r*r*(k==0?.55:1.7))*(w-.72)*(k==0?6.5:k==1?3.6:2.)*h.y*(.75+.25*sin(uT*(1.+h.y*2.)+h.x*40.));}}return c;}
/* aurores : un champ de filaments lu à travers seize altitudes */
vec3 aurore(vec3 d,float g){vec3 c=vec3(0.);float av=0.;vec2 wa=(textureLod(uBr,d.xz/(d.y+.10)*.085+uT*.0011,2.).rg-.5)*.17;for(int i=0;i<20;i++){float f=float(i)+g,t=(.62+f*.050+f*f*.0022)/(d.y+.10);vec2 p=d.xz*t*.115+vec2(uT*.0016,uT*.0009);p+=wa;float a=textureLod(uBr,p,1.2).a;av=mix(av,a,.52);float z=f/20.;vec3 k=mix(mix(C1,vec3(1.),.10),mix(C2,C3,smoothstep(.45,1.,z)),smoothstep(.10,.62,z));c+=k*av*exp(-f*.115)*smoothstep(0.,2.5,f+.6);}return c*c*smoothstep(.02,.20,d.y)*.30+c*smoothstep(.02,.22,d.y)*.20;}
void main(){vec2 P=v*uR;o=vec4(0.);if(P.y<uC.y-uC.z*.075)return;vec2 s=(P-uC.xy)/uC.z;vec3 rd=normalize(vec3(s,1.));float ca=cos(uAz),sa=sin(uAz);vec3 w=vec3(rd.x*ca+rd.z*sa,rd.y,-rd.x*sa+rd.z*ca);float j=uJo.x,cr=uJo.y,nu=1.-max(j,cr*.85),g=ign(gl_FragCoord.xy);
 vec3 c=ciel(s,w);
 if(nu>.02)c+=etoiles(w)*nu*smoothstep(-.01,.12,s.y)*(1.-.8*uJo.z*.6);
 float ta=max(nu,cr*.30)*uEn.x;if(ta>.02&&w.y>.0)c+=aurore(w,g)*ta*(1.+1.4*uEn.y)*(1.-.35*uJo.z);
 /* nuages d'altitude, vus en perspective */
 if(w.y>.005){vec2 p=w.xz/(w.y+.16)*.085+vec2(uT*.0007,0.);float a=textureLod(uBr,p*vec2(1.,1.6),.0).r,b=textureLod(uBr,p*2.9+.2,0.).g,k=smoothstep(.80-uJo.z*.55,1.35-uJo.z*.50,a+b*.40);vec2 so=s-uSo.xy;float li=exp(-dot(so,so)*5.);vec3 nc=(vec3(.42,.42,.48)+C1*.08)*j*(.55+.7*b)+mix(C3,C4,li)*cr*(.14+.9*li)+(uFd[0]*.30+vec3(.008,.009,.013))*nu+vec3(1.)*li*uSo.z*.35;c=mix(c,nc,k*smoothstep(.01,.10,w.y)*.80);}
 c+=astre(s)*(1.-.55*uJo.z*.7)*uEn.x;
 /* les rendez-vous : des rideaux de lumière sur la rive */
 {float h=uHr+atan(s.x)/${PH.toFixed(6)},el=s.y+.030;for(int i=0;i<8;i++){vec4 e=uEv[i];if(e.w<=0.||el<0.)continue;float a=(h-e.x)*${PH.toFixed(6)}*uC.z,b=(e.y-h)*${PH.toFixed(6)}*uC.z,in1=smoothstep(-1.,1.5,min(a,b));vec3 k=iris(e.z);float r=textureLod(uBr,vec2(h*1.9+uT*.010,.31+float(i)*.11),0.).g,r2=textureLod(uBr,vec2(h*.55-uT*.006,.7),0.).r;float ht=.10+.11*r2;vec3 co=mix(mix(k,vec3(1.),.45),k,smoothstep(0.,.5*ht,el));c+=co*e.w*(in1*(.30+.95*r*r)*exp(-el/ht*1.9)*1.9+exp(-max(-min(a,b),0.)*.05)*exp(-el*16.)*.22);c+=mix(k,vec3(1.),.6)*e.w*(exp(-a*a*.30)+.45*exp(-b*b*.30))*exp(-el*7.5)*1.7;}}
 /* l'heure : un rideau d'aurore qui suit le tracé des chiffres */
 if(uH.w>.01){vec2 K=(P-uH.xy)/uH.z;/* l'aurore écrit de gauche à droite */float pr=smoothstep(0.,1.,uH.w*2.6-(K.x+3.)*.267),fr=pr*(1.-pr)*4.;if(abs(K.x)<3.7&&K.y>-1.1&&K.y<4.2){vec2 V=vec2(0.,11.),di=normalize(K-V);float id=K.x/(11.-K.y)*11.;float r1=textureLod(uBr,vec2(id*.19+uT*.004,.21),0.).g,r2=textureLod(uBr,vec2(id*.53-uT*.007,.64),0.).g,r3=textureLod(uBr,vec2(id*.045+uT*.003,.45),0.).r;float ray=.22+1.25*r1*r2+.35*r2*r2;float lg=(.75+1.9*r3)*(.7+.6*uEn.y+1.6*fr);vec3 a=vec3(0.);const int N=18;for(int i=0;i<N;i++){float t=(float(i)+g)/float(N);vec2 q=K+di*t*2.5;if(q.y<-.75)break;if(q.y>.75)continue;float d=plat2(q),z=t*2.5/lg;float ed=exp(-abs(d)*17.)*.9+smoothstep(.02,-.05,d)*.55;vec3 k=mix(mix(C1,vec3(1.),.25),C2,smoothstep(.12,.55,z));k=mix(k,C3,smoothstep(.50,1.15,z));a+=k*ed*exp(-z*2.3);}
   float d0=plat2(K);c*=1.-pr*smoothstep(-1.1,-.62,K.y)*smoothstep(3.7,3.0,abs(K.x))*smoothstep(4.,1.2,K.y)*(.40*exp(-max(d0,0.)*2.4)+.20*exp(-max(abs(K.y)-.5,0.)*2.4)*smoothstep(3.4,2.3,abs(K.x)));c+=a/float(N)*ray*(pr*(3.1+1.6*nu+1.2*uEn.w)+fr*9.);c+=mix(C1,vec3(1.),.35)*exp(-max(d0,0.)*13.)*.26*pr;float pxk=1.1/uH.z,f=smoothstep(pxk,-pxk,d0);vec3 h1=mix(mix(vec3(1.),C1,.42),vec3(1.),smoothstep(-.52,-.10,K.y));h1=mix(h1,mix(vec3(1.),C2,.16),smoothstep(.1,.5,K.y));c=mix(c,h1*(1.02+.10*r2+fr*1.6)*uMa.z,f*pr);}}
 /* les montagnes */
 if(s.y<.26){vec3 ro=vec3(0.,${HC},0.);float t=3.4,h=0.,tm=15.5,pt=t;bool ok=false;for(int i=0;i<84;i++){vec3 p=ro+w*t;if(p.y>1.75&&w.y>0.){t=99.;break;}h=p.y-mont(p.xz,1.3);if(h<0.){ok=true;break;}pt=t;t+=clamp(h*.46,.010+.0042*t,.8);if(t>tm)break;}if(!ok&&t<tm)ok=true;
  if(ok){for(int i=0;i<5;i++){float m=.5*(pt+t);vec3 p=ro+w*m;if(p.y<mont(p.xz,1.3))t=m;else pt=m;}vec3 p=ro+w*t;if(length(p.xz)>=rive(p.xz)){float e=.004*t+.012,l=clamp(log2(t*.10),0.,2.)*.6,h0=mont(p.xz,l);vec3 N=normalize(vec3(h0-mont(p.xz+vec2(e,0.),l),e,h0-mont(p.xz+vec2(0.,e),l)));
    float sn=smoothstep(.42,.70,N.y+.28*(textureLod(uBr,p.xz*.9,1.).g-.5)),h2=p.y;vec3 so=normalize(vec3(uSo.x,.10+uSo.y,1.));so=vec3(so.x*ca+so.z*sa,so.y,-so.x*sa+so.z*ca);vec3 co=normalize(vec3(-ca*.85-sa*.1,.42,sa*.85-ca*.1));float di=max(dot(N,co),0.),ri=max(dot(N,so),0.);
    vec3 al=mix(vec3(.055,.055,.070),vec3(.86,.88,.95),sn);vec3 ch=mix(vec3(1.),mix(C4,C3,.35),.20+.75*cr);vec3 li=ch*(di*.85+ri*.65)*(j*.95+cr*.70)+(C2*.16+C1*.12+vec3(.20))*(.35+.65*N.y)*j+(C2*.22+C3*.12)*cr*N.y+(C1*.10+C2*.055)*(.25+N.y)*nu*(1.+1.2*uEn.y)+vec3(.9,.92,1.)*(di*.14+ri*.10)*nu*uSo.z;
    vec3 m=al*li;vec3 fo=ciel(vec2(s.x,.03),w);m=mix(m,fo*.9,1.-exp(-max(t-4.,0.)*(.035+.05*uJo.z+.05*uJo.w)));/* brume posée sur la rive */m=mix(m,fo*1.05+vec3(.02),.55*exp(-h2*22.));c=m;}
    else if(s.y<0.)return;}
  else if(s.y<0.)return;}
 o=vec4(max(c,0.),1.);}`);

    const g = M.prog(null, TETE + PALETTE + BRUIT + MATIERE + `in vec2 v;out vec4 o;uniform sampler2D uHa,uGl,uBr,uHe;uniform vec4 uC,uJo,uSo,uMd[6],uOn,uEn;uniform vec2 uR;uniform float uT,uHr,uAz,uMh,uMn;
vec3 haut(vec2 P){vec2 q=P/uR;return texture(uHa,vec2(q.x,min(q.y,.998))).rgb;}
void main(){vec2 P=v*uR;vec4 h=texture(uHa,v);float j=uJo.x,cr=uJo.y,nu=1.-max(j,cr*.85);vec3 c=h.rgb;float vv=(uC.y-P.y)/uC.z;
 if(h.a<.999&&vv>.001){float d=${HC}/vv,ca=cos(uAz),sa=sin(uAz);vec2 p=vec2((P.x-uC.x)/uC.z*d,d),w=vec2(p.x*ca+p.y*sa,-p.x*sa+p.y*ca),dw=w/length(w),dp=p/length(p);float fl=exp(-d*.55);
  vec4 g0=texture(uGl,w*.62),g1=texture(uGl,(w+dw*.045)*.62),g2=texture(uGl,(w+dw*.11)*.62+.31),g3=texture(uGl,(w+dw*.20)*.62+.57);vec4 b0=texture(uBr,w*1.7);float givre=smoothstep(.35,.95,g0.b)*(.35+.65*b0.g);float loin=smoothstep(1.6,4.2,d);givre=max(givre*.75,loin*.85*(.6+.4*b0.r));
  /* ce que la glace renvoie : le ciel, un peu tremblé, plus flou là où elle est givrée */
  vec2 n=(vec2(b0.g,texture(uBr,w*1.7+.37).g)-.5)*vec2(5.,10.)*(1.+2.*givre)*min(1.,vv*5.);vec2 Q=vec2(P.x,2.*uC.y-P.y)+n;float fo=2.+34.*givre*min(1.,vv*4.)+vv*9.;vec3 re=(haut(Q)*2.+haut(Q+vec2(0.,fo))+haut(Q-vec2(0.,fo))+haut(Q+vec2(fo*.4,fo*2.))+haut(Q-vec2(fo*.4,-fo*3.)))/6.;
  float cs=vv/sqrt(1.+vv*vv),F=mix(.17,1.,pow(1.-cs,3.2))*(1.-.45*givre);
  /* l'intérieur : noir profond, veiné de fissures sur trois niveaux, ponctué de bulles */
  vec3 am=(C1*.30+C2*.20+vec3(.34))*j+mix(C3,C4,.45)*.42*cr+(C1*.20+C2*.14+vec3(.04))*nu;vec3 pr=uFd[2]*.5+(uFd[0]*.22+C2*.010+C1*.010)*(.4+j)+am*.016;
  vec3 ve=vec3(.95,.97,1.)*(g0.r*.75+g0.g*.42)+mix(C1,vec3(1.),.45)*(g1.r*.46+g1.g*.30+g1.a*.34)+mix(C1,C2,.35)*(g2.r*.32+g2.g*.20+g2.a*.26)+C2*(g3.r*.24+g3.a*.20);vec3 de=pr+ve*am*fl*1.05;de+=(vec3(.80,.84,.95)*am+vec3(.004))*givre*.34;
  c=de*(1.-F*.55)+re*F*1.12;
  /* l'onde du doigt : la glace craque et la lumière court dans les fissures */
  if(uOn.w>0.){float r=distance(p,uOn.xy)-uOn.z;c+=(ve*1.7+.05)*mix(C1,vec3(1.),.35)*exp(-r*r*60./max(uOn.z,.15))*uOn.w*1.6;}
  c+=ve*C1*uEn.w*.25;
  /* les catégories : des bulles de gaz prises en piles dans la glace, éclairées par-dessous */
  for(int i=0;i<6;i++){vec4 m=uMd[i];if(m.w<.01)continue;vec2 k0=p-m.xy;float R=m.z;{/* un creux d'ombre derrière l'étiquette */vec2 e=(P-vec2(uC.x+m.x/m.y*uC.z,uC.y-${HC}/m.y*uC.z+uMh*2.9))/(uMh*vec2(4.2,3.3));c*=1.-.52*m.w*exp(-dot(e,e)*1.1);}if(abs(k0.x)>R*2.4||abs(k0.y)>R*9.)continue;vec3 k1=iris(.10+float(i)/uMn),k2=iris(.28+float(i)/uMn);float lu=0.;for(int z=4;z>=0;z--){float f=float(z);vec2 q=k0+dp*f*R*.66+vec2(sin(f*2.1+float(i)*1.7),0.)*R*.10*step(.5,f);float a=atan(q.y,q.x),r=length(q)/(R*(z==0?1.:z==1?.74:z==2?.88:z==3?.56:.70))*(1.+.025*(textureLod(uBr,vec2(a*.16+.3*f,.2+float(i)*.13),1.).g-.5));float an=smoothstep(1.02,.97,r)*smoothstep(.74,.98,r),di=smoothstep(1.,.94,r);vec3 kk=mix(mix(vec3(1.),k1,.45),k2,f/4.);float at=exp(-f*.50);if(z==0){c*=1.-.35*di*m.w;c+=(mix(vec3(1.),k1,.35)*an*1.15+k1*di*(.10+.10*smoothstep(.2,1.,r))+k1*exp(-max(r-1.,0.)*7.)*.16*step(1.,r))*m.w;}else c+=(kk*an*.42+kk*di*(.10+.12*smoothstep(.2,1.,r)))*at*m.w;}}
 }
 /* gravées près de la rive : les heures */
 {float hh=uHr+atan((P.x-uC.x)/uC.z)/${PH.toFixed(6)},hn=floor(hh+.5),x=(hh-hn)*${PH.toFixed(6)}*uC.z,y=P.y-(uC.y-uMh*2.65);vec2 k=vec2(x,y)/uMh;float li=smoothstep(.65,.30,abs(P.x-uC.x)/uR.x)*uEn.x*(1.-uEn.z);float b=0.;if(abs(k.x)<1.3&&abs(k.y)<.62)b=textureLod(uHe,vec2((mod(hn,24.)+.5+k.x*.36)/24.,.5+k.y*.72),1.).r;c=mix(c,vec3(1.),b*li*.86);float yt=P.y-(uC.y-uMh*1.72);c+=vec3(1.)*exp(-x*x*.9)*smoothstep(uMh*.34,uMh*.26,abs(yt))*li*.55;}
 /* la rampe du soir : ombre légère sous les étiquettes du haut */
 if(uJo.w>.02){/* neige */for(int k=0;k<3;k++){float f=float(k),e=mix(26.,92.,f/2.);vec2 q=P/e;q.y+=uT*(1.5-.32*f);q.x+=sin(uT*.45+f*2.+q.y*.5)*.35;vec2 i=floor(q),z=ha22(i+f*13.);float r=length(fract(q)-.2-.6*z)*e;float s=mix(1.2,3.4,f/2.)*(.6+.7*z.x);if(z.y<.25+.6*uJo.w)c+=vec3(.92,.95,1.)*smoothstep(s,s*.35,r)*(.60-.14*f)*(.35+.65*j+.3*cr)*min(1.,uJo.w*2.);}}
 o=vec4(max(c,0.),1.);}`);

    const L = { m: [] }, ouv = new Ressort(0, 6.5, 1), alt = new Ressort(0, 8, .85), br = new Ressort(0, 5, .8), nb = T.compteur(); let onde = 0, ox = 0, od = 1, eclat = 0;
    function placer() { const z = A.zone(), W = M.W, H = M.H, mob = A.mob; L.F = mob ? Math.max(W * 1.06, 380) : Math.max(W * .62, H * .92); L.hz = H - (z.y + z.h * (mob ? A.immersif ? .66 : z.h < 420 ? .43 : .55 : z.h < 600 ? .48 : .575)); L.x = mob ? W / 2 : z.x + z.w / 2; L.px = mob ? Math.min(W * .176, z.h * .16, 76) : Math.min(H * .135, W * .088, 132); L.hy = H - (z.y + z.h * (mob ? A.immersif ? .36 : z.h < 420 ? .22 : .265 : .25)); }
    const T9 = PH;
    const X = { progs: [g, gH, bru.g, gla.g], duree: 3.4, pret() { const a = bru.fais(), b = a && gla.fais(); return a && b; }, taille: placer, libere() { bru.libere(); gla.libere(); HE.libere(); },
      envCle: () => (A.h * 8 | 0) + A.cle, env(u) { tex(3, bru.t, u.uBr); regl(u); },
      glisse(dx, dy) { A.tire(-dx / (L.F * T9)); alt.pose(Math.max(-1, Math.min(1, alt.x + dy * .005))); br.v = Math.min(8, br.v + Math.hypot(dx, dy) * .04); }, lache(e) { A.lance(-e.vx / (L.F * T9)); alt.va(0); }, molette(x, y) { A.tire((Math.abs(x) > Math.abs(y) ? x : y) / 90); },
      touche(e) { const Y = M.H - e.Y, x = (e.X - L.cx) / L.f; if (Y > L.cy + L.f * .16) { br.v += 9; eclat = 1; A.son('onde'); return; } if (Y > L.cy - 34) { const h = A.h + Math.atan(x) / T9, v = A.JOUR.find(v => h > v.a - .25 && h < v.b + .25); A.aller(A.dec + (v ? v.a + .02 : Math.round(h * 4) / 4) - A.h); A.son('choisit'); return; } const vv = (L.cy - Y) / L.f; od = HC / vv; ox = x * od; onde = .001; A.son('onde'); },
      bouge: () => ouv.bouge || alt.bouge || br.bouge || nb.m < 1 || onde > 0 || eclat > .02, ouvre(i) { ouv.va(i === null && !A.page ? 0 : 1); if (i !== null || A.page) { eclat = 1; onde = .001; ox = 0; od = .35; } },
      avant(dt) { ouv.pas(dt); alt.pas(dt); br.pas(dt); nb.pas(dt); eclat *= Math.exp(-dt * 2.4); if (eclat < .01) eclat = 0; if (onde) { onde += dt; if (onde > 2.2) onde = 0; } },
      dessine() { const e = M.ent, o = ouv.x, W = M.W, H = M.H, mob = A.mob, [ix, iy] = A.incl, en = 1 - (1 - A.LIS(e, 0, .9)) ** 2; L.f = L.F * (1 + .16 * o + .22 * (1 - en)); L.cx = L.x - (mob ? 0 : o * W * .13) + ix * 6; L.cy = L.hz + (mob ? o * H * .20 : 0) + iy * 10 - alt.x * H * .05 - (1 - en) * H * .10; M.base = [1, 0, 0, 0, 1, 0, 0, 0, 1];
        const s = T.astre(A.h); M.lumiere = [Math.sin(s.az) * .5, .3 + s.el * .4, .6]; const haut = M.annexe();
        const al = A.LIS(e, .05, .55), E = [], h = A.h; for (const v of A.autour(6, 6)) { if (E.length >= 32) break; E.push(v.a, v.b, .08 + v.i % 4 * .22, (v.b <= h ? .38 : v.a <= h ? 1.15 : .9) * A.LIS(e, .5, .9)); } while (E.length < 32) E.push(0);
        const commun = u => { regl(u); gl.uniform4f(u.uC, L.cx, L.cy, L.f, 0); gl.uniform2f(u.uR, W, H); gl.uniform1f(u.uHr, h); gl.uniform1f(u.uT, A.calme ? 3 : M.t); gl.uniform4f(u.uEn, al, A.calme ? 0 : Math.min(1.4, br.x), o, eclat); };
        M.plein(gH, haut, u => { tex(0, bru.t, u.uBr); tex(2, CH.t, u.uCh); commun(u); gl.uniform4fv(u.uEv, E); L.ho = L.hy + (mob ? o * H * .075 : 0) + iy * 6 - alt.x * H * .035; gl.uniform4f(u.uH, L.cx + ix * 5, L.ho, L.px, A.LIS(e, .28, .85)); T.volume(u, nb, 1.19, .20, .022); });
        const u = (M.vise(M.scene), M.sers(g)); tex(0, haut.T[0], u.uHa); tex(1, gla.t, u.uGl); tex(2, bru.t, u.uBr); tex(3, HE.t, u.uHe); commun(u); gl.uniform1f(u.uMh, mob ? A.zone().h < 420 ? 10 : 12.5 : 15); gl.uniform1f(u.uMn, Math.max(1, A.MODS.length));
        gl.uniform4f(u.uOn, ox, od, onde * (mob ? .75 : 1), onde ? Math.exp(-onde * 1.5) * (A.calme ? 0 : 1) : 0);
        /* de 0 à 6 catégories. Jusqu'à quatre : un arc sur la glace, ouvert vers toi, celles des bords plus près. À cinq ou six : deux rangs. Chaque rang est centré. */
        const z = A.zone(), b0 = H - z.y - z.h, md = [], NM = Math.min(6, A.MODS.length), serre = NM > 4, bas = z.h < 600, prof = L.cy - b0, rg = mob ? serre ? [.51, .86] : [.66, .88] : serre ? bas ? [.56, .95] : [.45, .92] : bas ? [.58, .80] : [.52, .80];
        for (let i = 0; i < 6; i++) { const r = serre && i >= NM - 3 ? 1 : 0, m = serre ? r ? 3 : NM - 3 : NM, k = i - (r ? NM - 3 : 0) - (m - 1) / 2, q = serre ? r : (k / 1.5) ** 2, ei = A.immersif || i >= NM ? 0 : A.LIS(e, .5 + i * .06, .82 + i * .035) * Math.max(0, 1 - o * 1.8), y = L.cy - prof * (rg[0] + (rg[1] - rg[0]) * q), vv = Math.max(.03, (L.cy - y) / L.f), d = HC / vv, x = k * (serre ? mob ? r ? W * .325 : W * .275 : r ? 250 : 200 : mob ? W * .24 : Math.min(230, W * .152)), rp = mob ? serre ? r ? 45 : 36 : 37 + 5 * q : serre ? r ? 74 : 58 : 74 + 12 * q; L.m[i] = [L.cx + x, y + rp * vv / Math.sqrt(1 + vv * vv) * .35 + (mob ? 11 : 16), ei]; md.push(x / L.f * d, d, rp / L.f * d, ei); } gl.uniform4fv(u.uMd, md);
        gl.bindVertexArray(M.tri); gl.drawArrays(gl.TRIANGLES, 0, 3); },
      apresDom() { L.m.forEach((m, i) => A.place(i, m[0], M.H - m[1], 30, m[2]));
        const h = A.h, V = M.ent < .95 ? [] : A.JOUR.filter(v => v.b > h - 4 && v.a < h + 4.5).sort((a, b) => Math.abs(a.a - h) - Math.abs(b.a - h)); A.marques(V.map(v => { const x = L.cx + Math.tan((v.a - h) * T9) * L.f; return [v, Math.min(M.W - 146, x + 5), M.H - L.ho + L.px * .6 + 13, (1 - A.LIS(Math.abs(x - L.cx), M.W * .40, M.W * .56)) * (v.b <= h ? .62 : 1)]; })); } };
    function regl(u) { const s = T.astre(A.h), so = s.soleil !== false && s.j + s.c > .02; gl.uniform4f(u.uJo, s.j, s.c * (1 - .45 * s.j), A.nua(A.h), A.plu(A.h)); gl.uniform4f(u.uSo, Math.sin(s.az) * .10, (s.soleil ? -.02 : .02) + Math.max(0, Math.sin(s.el)) * (s.soleil ? .20 : .17), s.soleil ? .35 + .65 * s.force : .42, s.soleil ? 1 : 0); gl.uniform1f(u.uAz, A.h * T9); }
    placer(); L.cx = L.x; L.cy = L.hz; L.f = L.F; return X;
  } };
