/* RÉVOLUTION : tu es à l'intérieur de ta journée.
   Un monde enroulé sur lui-même : ses 24 heures en font le tour. Sous tes pieds, maintenant ; à droite, ce qui vient ; au-dessus de ta tête, dans douze heures.
   En plein jour, on voit donc au plafond la nuit et ses villes allumées. Glisser fait rouler le monde entier.
   La rivière du bas, c'est le présent : l'heure s'y reflète. L'anneau de verre qui ferme le monde porte les 24 heures, et la perle y marque midi.
   Le monde peut se dérouler (à l'arrivée, en pinçant, quand une page s'ouvre) : pli = 1 fermé, 0 à plat. */
window.OrynScenes.revolution = {
  fab(M, A) {
    const { gl, TETE, PALETTE, BRUIT, MATIERE, tex } = M, T = window.OrynAtelier(M, A), CH = T.chiffres('Michroma', 400), TAU = Math.PI * 2, L0 = 3.7, ZD = 1.45, HD = .234, YD = -.60;
    M.post.vignette = .34; M.post.halo = .12; M.pix = 1.3e6;
    /* le sol : relief (R), lumières des villes (G), nuages (B), détail (A). Calculé sur le cylindre lui-même, donc sans raccord. */
    const sol = M.peinte(2048, 1280, TETE + BRUIT + `in vec2 v;out vec4 o;
float f(vec3 p,int n){float s=0.,a=.5;for(int i=0;i<n;i++){s+=a*br(p);p=p*2.03+vec3(7.1,3.7,5.9);a*=.5;}return s;}
float cr(vec3 p,int n){float s=0.,a=.5,w=1.;for(int i=0;i<n;i++){float k=1.-abs(2.*br(p)-1.);k*=k;s+=a*k*w;w=clamp(k*1.6,0.,1.);p=p*2.05+vec3(3.1,8.7,1.9);a*=.5;}return s;}
vec2 vor(vec2 p,float n){vec2 i=floor(p),f=fract(p);float a=9.,b=9.;for(int y=-1;y<2;y++)for(int x=-1;x<2;x++){vec2 g=vec2(x,y),c=i+g;c.x=mod(c.x,n);vec2 r=g+ha22(c)*.86-f;float d=dot(r,r);if(d<a){b=a;a=d;}else if(d<b)b=d;}return vec2(sqrt(a),sqrt(b)-sqrt(a));}
void main(){float t=v.x*TAU,z=v.y*4.;vec3 p=vec3(cos(t),sin(t),0.)*1.;p.z=z;vec3 w=p+vec3(f(p*2.3+9.,4),f(p*2.3+19.,4),f(p*2.3+29.,4))*.42-.2;
 float co=f(w*1.9+3.,6),mo=cr(w*3.1+1.,7);float terre=smoothstep(.44,.50,co);float h=terre*(.10+.24*smoothstep(.45,.62,co)+.95*mo*smoothstep(.47,.66,co));
 float pop=smoothstep(.40,.62,f(p*4.6+41.,4))*smoothstep(.435,.47,co)*(1.-smoothstep(.20,.46,h));
 vec2 q=vec2(v.x*96.,z*96./TAU);vec2 a=vor(q,96.),b=vor(q*3.,288.),c=vor(q*7.,672.);
 float ru=smoothstep(.055,.0,a.y)*.9+smoothstep(.07,.0,b.y)*.55*pop+smoothstep(.10,.0,c.y)*.30*pop*pop;float pt=smoothstep(.34,.0,c.x)*step(.45,ha2(floor(q*7.)));float vi=pop*(ru+pt*.8+.10);
 vec3 d=p+vec3(f(p*3.+31.,4),f(p*3.+47.,4),f(p*3.+61.,4))*.55;float n1=f(d*vec3(3.1)+20.,7),n2=f(d*11.+n1*4.+40.,5);
 o=vec4(h,clamp(vi,0.,1.),smoothstep(.30,.78,n1*.74+n2*.34),f(p*26.,5));}`, null, { depart: true, ...(M.HDR ? { fmt: gl.RGBA16F, typ: gl.HALF_FLOAT } : {}) });
    const HE = M.heures(40);
    /* le temps qu'il fait et la lumière, heure par heure, tout autour : nuages, pluie, jour, crépuscule */
    const CIEL = `uniform vec4 uMe[25];
vec4 met(float s){float x=clamp(s/TAU*24.+12.,0.,23.999);int i=int(x);x-=float(i);return mix(uMe[i],uMe[i+1],x*x*(3.-2.*x));}
vec3 brume(vec4 m){return (C1*.20+C2*.17+vec3(.10))*m.z+(mix(C3,C4,.42)*.40)*m.w+(uFd[0]*.55+C2*.012)*(1.-m.z)*(1.-m.w*.6);}
`;
    const gE = M.fabEnv(CIEL + `vec3 monde(vec3 d){float s=atan(d.x,-d.y),r=length(d.xy);vec4 m=met(s);vec3 c=brume(m)*(1.1+1.2*r);
 c+=(vec3(.62)+C1*.20)*m.z*smoothstep(.35,.9,r)*.9+mix(C3,C4,.45)*m.w*.9*r+mix(vec3(1.,.85,.6),C4,.5)*(1.-m.z)*pow(ha(floor(d*26.)),9.)*2.2*r;
 float a=max(-d.z,0.);c=mix(c,uFd[1]*.6,smoothstep(.93,.985,a));c+=iris(s/TAU+.6)*exp(-pow((a-.955)*52.,2.))*3.;c+=vec3(1.)*24.*smoothstep(.995,.9985,dot(d,uAst.xyz));
 vec3 k=normalize(vec3(-.50,.66,.72));c+=vec3(1.)*smoothstep(.86,.95,dot(d,k))*2.4;c+=vec3(.9)*smoothstep(.05,.01,abs(d.y-.42+d.x*.3))*smoothstep(.2,.7,d.z)*1.2;return c;}`);

    const g = M.prog(null, TETE + PALETTE + BRUIT + MATIERE + T.CHIF + T.VOLUME + CIEL + `in vec2 v;out vec4 o;
uniform sampler2D uSo,uHe;uniform vec4 uC,uPl,uEv[8],uLn,uOn;uniform vec3 uO;uniform vec2 uR,uSj;uniform float uT,uHr;
/* uC : point de fuite, focale, longueur du monde · uPl : pli, rayon de courbure, demi-tour visible, apparition de l'heure · uEv : milieu et demi-largeur (tours), couleur, force · uLn : entrée, perle (angle), présence de l'anneau, élan · uSj : lever et durée du jour */
const float RE=.082;/* hauteur des montagnes */
vec2 cen(){return vec2(0.,uPl.y-1.);}
float arc(vec2 p){vec2 q=p-cen();return uPl.y*atan(q.x,-q.y);}
/* distance jusqu'à la paroi de rayon « a en moins » ; on est toujours dedans */
float paroi(vec3 ro,vec3 rd,float a){vec2 q=ro.xy-cen();float R=uPl.y-a,A=dot(rd.xy,rd.xy),b=dot(q,rd.xy),c=dot(q,q)-R*R,d=b*b-A*c;if(d<0.||A<1e-9)return 1e4;return (sqrt(d)-b)/A;}
vec2 lieu(float s,float z){return vec2(fract(uHr/24.+s/TAU+.5),-z*.25);}
/* la rivière du présent : le terrain s'y enfonce quand son heure passe */
float riv(float s,float z){float m=.085*sin(-z*1.9+.6)+.035*sin(-z*4.3);return smoothstep(.10,.30,abs(s-m*smoothstep(.6,2.2,-z)));}
float haut(float s,float z,float l){return textureLod(uSo,lieu(s,z),l).r*riv(s,z);}
float nuage(float s,float z,float cv,float l){float n=textureLod(uSo,lieu(s,z)*vec2(1.,1.)+vec2(uT*.00055,.13),l).b*.72+textureLod(uSo,lieu(s,z)*vec2(3.,3.)+vec2(-uT*.0009,.4),l).b*.34;return smoothstep(.98-cv*.72,1.36-cv*.62,n);}
vec3 ville(){return mix(vec3(1.,.80,.52),C4,.55);}
/* le sol vu de loin (reflets) */
vec3 loin(float s,float z,float l){vec4 m=met(s),x=textureLod(uSo,lieu(s,z),l);float nu=(1.-m.z)*(1.-m.w*.55);vec3 c=(vec3(.30,.30,.36)+.4*x.r)*m.z+mix(C3,C4,.45)*(.30+.5*x.r)*m.w+ville()*x.g*nu*1.7+uFd[0]*.3;return mix(c,brume(m)*1.3+vec3(.35)*m.z,nuage(s,z,m.x,l+1.)*.55);}
vec3 soleil(float s,vec4 m){return vec3(1.,.97,.93)*m.z*2.2+mix(C4,C3,.30)*m.w*1.7+mix(vec3(.7,.8,1.),C2,.5)*(1.-m.z)*.050;}
float evs(float s,out vec3 K){float f=0.;K=vec3(0.);for(int i=0;i<8;i++){vec4 e=uEv[i];if(e.w<=0.)continue;float d=s-e.x;d-=TAU*floor(d/TAU+.5);d=abs(d)-e.y;vec3 k=mix(iris(e.z),vec3(1.),.16);float b=exp(-abs(d)*abs(d)*5200.)+.35*exp(-abs(d)*46.);float w=(d<0.?.20:0.)+b;K+=k*w*e.w;f=max(f,w*e.w);}return f;}
vec3 fond(vec3 rd,vec2 p){vec3 c=uFd[2]*.7;vec2 m=mat2(.8,.6,-.6,.8)*rd.xy/max(-rd.z,.15);float n=textureLod(uSo,m*.21+.2,0.).b,n2=textureLod(uSo,m*.53+.6,0.).b;c+=mix(C2,C3,n2)*exp(-pow(m.y*2.7+(n-.5)*1.4,2.))*n*.10+uFd[0]*n2*.35;
 for(int k=0;k<2;k++){vec2 q=m*(k==0?34.:80.),i=floor(q),h=ha22(i+float(k)*17.);float w=ha2(i+3.+float(k)*9.);if(w>.80){float r=length(fract(q)-.2-.6*h)/(k==0?34.:80.)*uC.z;c+=mix(vec3(1.),mix(C1,C4,h.x),.4)*exp(-r*r*(k==0?1.1:2.2))*(w-.78)*(k==0?9.:3.6)*h.y;}}return c;}
/* l'anneau qui ferme le monde, ses heures et la perle */
vec4 anneau(vec3 ro,vec3 rd,float tm){float t=(-uC.w-ro.z)/rd.z;if(t<0.||t>tm)return vec4(0.);vec3 p=ro+rd*t;vec2 q=p.xy-cen();float r=uPl.y-length(q)-.085,s=arc(p.xy);if(abs(s)>PI+.02)return vec4(0.);vec4 c=vec4(0.);const float w=.058;
 float px=t/uC.z;float k=abs(r)/w;if(k<1.12){float n1=clamp(r/w,-1.,1.);vec2 u=normalize(-q);vec3 N=normalize(vec3(u*n1,sqrt(LAR(1.-n1*n1,px/w*.45))));float cv=max(dot(N,-rd),0.),F=fres(cv,.05);vec3 ir=iris(s/TAU+.62);
  vec3 x=refract(rd,N,.70);vec3 g=ir*(.10+.70*pow(1.-cv,1.6))+env(x,.10)*.30+min(env(reflect(rd,N),.04),vec3(6.))*(F*1.4+.05)*uMa.z;float h=uHr+s/TAU*24.,m=abs(fract(h+.5)-.5)/24.*TAU,m4=abs(fract(h*4.+.5)-.5)/96.*TAU;g+=vec3(1.)*(smoothstep(.014,.004,m)*.9+smoothstep(.007,.002,m4)*.35*step(.2,n1));
  vec3 K;evs(s,K);g+=K*1.5;float dp=s-uLn.y;dp-=TAU*floor(dp/TAU+.5);g+=vec3(1.)*(1.8*exp(-abs(dp)*7.)+.4*exp(-abs(dp)*2.));c=vec4(g,smoothstep(1.+px/w,1.-px/w,k));}
 {/* les heures paires, posées à l'intérieur */float h=uHr+s/TAU*24.,he=floor(h*.5+.5)*2.,dx=(h-he)/24.*TAU*(uPl.y>3.?1.:.78)/.21,dy=(r-.135)/.21;if(abs(dx)<1.&&abs(dy)<.5)c.rgb+=vec3(1.)*texture(uHe,vec2((mod(he,24.)+.5+dx*.5)/24.,.5+dy)).r*.80;}
 return c*uLn.z;}
void main(){vec2 P=v*uR;vec3 rd=normalize(vec3((P-uC.xy)/uC.z,-1.));vec3 ro=uO,c;float px=1./uC.z;
 float te=rd.z<0.?(-uC.w-ro.z)/rd.z:1e4,t1=paroi(ro,rd,0.),tt=min(t1,te);bool mur=t1<te;float s=0.;vec3 p=ro+rd*t1;if(mur){s=arc(p.xy);if(abs(s)>PI||p.z>1.)mur=false;}
 vec3 vol3=vec3(0.);c=vec3(0.);
 if(mur){float t0=paroi(ro,rd,RE);if(t0>t1)t0=t1*.9;float n=11.,a=t0,dt=(t1-t0)/n,pr=1.,pp=t0;float lod=clamp(log2(t1*px*326.)-.2,0.,5.);
  for(int i=0;i<=11;i++){float x=t0+dt*float(i);vec3 q=ro+rd*x;float al=(uPl.y-length(q.xy-cen()))-haut(arc(q.xy),q.z,lod)*RE;if(al<0.){float w=pr/(pr-al);t1=mix(pp,x,w);break;}pr=al;pp=x;}
  p=ro+rd*t1;s=arc(p.xy);vec2 q=p.xy-cen();vec3 up=vec3(-normalize(q),0.),et=vec3(-up.y,up.x,0.)*-1.;et=vec3(normalize(vec2(-q.y,q.x)),0.);vec4 m=met(s),x=textureLod(uSo,lieu(s,p.z),lod);
  float rv=riv(s,p.z),e=.0055*(1.+t1*.6),h0=x.r*rv,hs=haut(s+e,p.z,lod)-haut(s-e,p.z,lod),hz=haut(s,p.z-e,lod)-haut(s,p.z+e,lod);vec3 ez=vec3(0.,0.,-1.);
  vec3 N=normalize(up-(et*hs+ez*hz)*RE/(2.*e)*1.5);float fi=(uHr+s/TAU*24.),ho=mod(fi,24.),ph=clamp((ho-uSj.x)/uSj.y,0.,1.),nuit=(1.-m.z)*(1.-m.w*.55);
  /* l'astre du lieu : il passe d'un horizon à l'autre pendant la journée de cet endroit-là */
  vec3 Ld=normalize(et*cos(ph*PI)*-1.2+up*(.18+.85*sin(ph*PI))+ez*.55);/* de la lune au soleil sans saut */Ld=normalize(mix(normalize(up+ez*.6),Ld,smoothstep(.02,.30,m.z+m.w)));float nl=max(dot(N,Ld),0.);
  float om=1.-.62*nuage(s+Ld.x*.03,p.z-.05,m.x,2.);bool mer=h0<.028;vec3 S=soleil(s,m)*om,am=brume(m)*1.25;
  vec3 al=mix(uFd[0]*1.6+vec3(.055),vec3(.34,.335,.37),smoothstep(.03,.40,h0));al=mix(al,vec3(.88,.88,.94),smoothstep(.42,.66,h0+(x.a-.5)*.25)*smoothstep(.4,.85,dot(N,up)));al*=.70+.62*x.a;al+=C1*.035*smoothstep(.16,.03,h0);
  if(mer){/* l'eau : elle renvoie le plafond du monde, et l'heure */float at=1./(1.+t1*.8),w1=sin(p.z*31.+sin(s*23.+uT*.7)*1.7+uT*1.1)*.5+sin(p.z*53.-s*19.-uT*1.4+sin(s*41.))*.3,w2=textureLod(uSo,vec2(s*.61+uT*.003,p.z*.52),3.).a-.5,w3=textureLod(uSo,vec2(s*1.31-uT*.004,p.z*1.1),2.5).a-.5;vec3 n2=normalize(up+(et*(w2*.10+w3*.06+w1*.004)+ez*(w1*.006+w2*.05-w3*.10))*at),R=reflect(rd,n2);float F=mix(.34,1.,pow(1.-max(dot(-rd,n2),0.),4.));
   float tr=paroi(p+up*.01,R,0.),tz=R.z<0.?(-uC.w-p.z)/R.z:1e4;vec3 pr2=p+R*min(tr,tz);vec3 rf=mix(loin(arc(pr2.xy),clamp(pr2.z,-uC.w,1.),2.5),fond(R,pr2.xy)*.7+iris(arc(pr2.xy)/TAU+.62)*exp(-pow((uPl.y-length(pr2.xy-cen())-.06)*7.,2.))*.55*uLn.z,smoothstep(-.7,.7,tr-tz));
   c=rf*F+uFd[1]*.5+(C1*.050+C2*.02)*m.z+mix(C3,C4,.5)*m.w*.05;vec3 H=normalize(Ld-rd);c+=S*pow(max(dot(n2,H),0.),180.)*1.2;
   c+=vec3(1.)*exp(-pow((s-.085*sin(-p.z*1.9+.6)*smoothstep(.6,2.2,-p.z)-.035*sin(-p.z*4.3))*30.,2.))*.05;}
  else{c=al*(S*nl+am*(.55+.45*dot(N,up)));/* neige au soleil, liseré d'altitude */c+=S*pow(1.-max(dot(N,-rd),0.),4.)*.12;float vi=x.g*rv;c+=ville()*vi*(nuit*3.0+m.w*.9)*(.75+.25*ha2(floor(lieu(s,p.z)*900.)));c+=ville()*smoothstep(.0,.8,textureLod(uSo,lieu(s,p.z),lod+4.).g)*nuit*.55;}
  /* les rendez-vous : des territoires éclairés, de l'entrée jusqu'au fond */
  {vec3 K;evs(s,K);float z=-p.z;float w=smoothstep(.55,1.1,z)*smoothstep(uC.w,uC.w-.7,z);float gr=.65+.35*smoothstep(.10,.0,abs(fract(z*7.)-.5)-.02);c+=K*w*gr*(mer?.55:.80);}
  if(uOn.z>0.){float d=length(vec2(s-uOn.x,p.z-uOn.y)),w=d-uOn.z*1.5;c+=mix(C1,vec3(1.),.5)*exp(-w*w*600.)*exp(-uOn.z*2.2)*1.6;}
  vec3 bc=brume(m);c=mix(c,bc*1.25,1.-exp(-t1*mix(.11,.20,m.x)));tt=t1;
  /* pluie : elle tombe vers le sol de son heure, en rideaux */
  if(m.y>.02){float a=0.;for(int i=0;i<3;i++){float al2=.03+.04*float(i),x3=paroi(ro,rd,al2);vec3 q3=ro+rd*x3;float s3=arc(q3.xy);vec4 m3=met(s3);float st=textureLod(uSo,vec2(s3*5.3+float(i)*.31,q3.z*2.1+uT*.0),1.).a;a+=m3.y*smoothstep(.42,.75,st)*.34;}c=mix(c,(brume(m)*1.6+vec3(.10,.11,.14)),sat(a)*.62);}
 }else{c=fond(rd,(ro+rd*te).xy);tt=1e4;}
 /* les nuages, entre toi et le sol */
 {float t3=paroi(ro,rd,.135);vec3 q=ro+rd*t3;float s3=arc(q.xy);if(t3<te&&t3<tt&&abs(s3)<PI&&q.z<1.){vec4 m=met(s3);float l=clamp(log2(t3*px*326.),0.,5.),k=nuage(s3,q.z,m.x,l);if(k>.003){float k2=nuage(s3+.035,q.z-.02,m.x,l+1.);float re=clamp(.55+(k-k2)*1.1,.15,1.25);vec3 nc=(vec3(.98,.97,1.)*re+.10)*m.z*1.0+mix(C3,mix(C4,vec3(1.),.25),re)*m.w*re*1.05+(vec3(.030,.032,.045)+C2*.012+ville()*.05*textureLod(uSo,lieu(s3,q.z),5.).g)*(1.-m.z);nc=mix(nc,brume(m)*.9,m.y*.55);nc=mix(nc,brume(m)*1.25,1.-exp(-t3*.12));c=mix(c,nc,k*.90*smoothstep(.45,1.0,t3));}}}
 {vec4 a=anneau(ro,rd,tt);c=mel(c,a.rgb,a.a)+a.rgb*(1.-step(.001,a.a))*step(a.a,.001);}
 /* la perle et la lumière qui en part */
 if(uLn.z>0.){vec2 pc=cen()+(uPl.y-.085)*vec2(sin(uLn.y/uPl.y),-cos(uLn.y/uPl.y));vec3 e=vec3(pc,-uC.w+.05)-ro;float b=dot(e,rd),r=length(e-rd*b)/.052;c+=(vec3(1.)*(smoothstep(1.,.86,r)*8.+1.1*exp(-max(r-1.,0.)*1.1))+mix(C2,C3,.4)*.10*exp(-r*.13))*uLn.z*step(0.,b);}
 /* l'heure, en volume, au-dessus de la rivière */
 if(uPl.w>.01){{/* une ombre douce détache l'heure des nuages clairs */vec3 q=(ro+rd*(-(${ZD}+ro.z)/rd.z)-vec3(0.,${YD},-${ZD}))/${HD};if(rd.z<0.&&abs(q.x)<4.&&abs(q.y)<1.8)c*=1.-uPl.w*(.34*exp(-max(max(abs(q.y)-.55,abs(q.x)-2.5),0.)*2.2)+.38*exp(-max(plat2(q.xy),0.)*4.2));}vec3 oh=(ro-vec3(0.,${YD}-(1.-uPl.w)*.55,-${ZD}))/${HD};float th=touche(oh,rd,px);if(th>0.&&th*${HD}<tt+.2){float vf=vfro;vec3 k=oh+rd*th,N=vnorm(k),W=reflect(rd,N);float y=k.y+.5,av=smoothstep(.7,.98,N.z),F=fres(max(dot(N,-rd),0.),.5);vec4 m=met(0.);
   vec3 ch=mix(vec3(.96,.96,1.),vec3(.50,.48,.60),smoothstep(.62,.46,y)*smoothstep(.20,.42,y));ch=mix(ch,mix(vec3(1.),mix(C1,C4,m.w),.42),smoothstep(.24,0.,y));vec3 e=min(env(W,.06),vec3(6.));
   vec3 d=mix(ch*.12+e*.78+iris(k.x*.10+k.y*.35)*.12,ch*.84+e*.34,av)*uMa.z;d+=iris(k.x*.12+.3)*pow(1.-max(dot(N,-rd),0.),3.)*.6;c=mel(c,d,uPl.w*vf);}}
 o=vec4(max(c,0.),1.);}`);

    const L = { m: [], n: [], nb: -1, w: 60, h: 78 }, ouv = new Ressort(0, 7, 1), pli = new Ressort(1, 5.5, .92), alt = new Ressort(0, 8, .9), nb = T.compteur(), midi = () => (A.lever + A.coucher) / 2, ME = new Float32Array(100); let F = 420, onde = 0, ox = 0, oz = 0, pinc = 1, FO = null;
    function placer() { const z = A.zone(), W = M.W, H = M.H, mob = A.mob; L.hz = H - (z.y + z.h * (mob ? A.immersif ? .43 : .37 : .43)); L.F = mob ? Math.min(W * 1.06, z.h * .92) : Math.min(H * .72, W * .5); L.x = mob ? W / 2 : z.x + z.w / 2; range(); }
    /* Les nacelles : une colonne de chaque côté de l'anneau, centrée sur lui et penchée vers l'axe comme si elle suivait la paroi. De 0 à 6 :
       quatre font deux et deux, hautes comme l'anneau ; un nombre impair en met une de plus à gauche, et chaque colonne reste centrée : jamais de place vide. */
    function range() { const z = A.zone(), W = M.W, n = L.nb = Math.min(6, A.MODS.length), mob = A.mob, k = L.F / L0, ra = .975 * k, serre = n > 4, R = Math.ceil(n / 2) || 1, lh = M.H - L.hz, ay = lh - .06 * k;
      /* entre le haut de la zone (au bureau : la date et la météo) et, sur téléphone, le haut de l'heure */
      const y0 = z.y + (mob ? 2 : 138), y1 = mob ? lh + L.F * .258 : z.y + z.h, gap = mob ? serre ? 8 : 14 : 26, place = (y1 - y0 - (R - 1) * gap) / R;
      L.w = mob ? serre ? 58 : Math.max(60, Math.min(84, W / 2 - ra - (n > 2 ? 9 : 16))) : serre ? 96 : 118; L.h = Math.max(mob ? 58 : 90, Math.min(place, L.w * (serre ? 1.28 : 1.24)));
      const dx = mob ? W / 2 - 7 - L.w / 2 : Math.min(478 * Math.min(1, W / 1440) + 40, z.w / 2 - L.w / 2 - 8);
      L.n = A.MODS.slice(0, 6).map((_, i) => { const c = i % 2 ? 1 : -1, r = i >> 1, m = i % 2 ? n >> 1 : n + 1 >> 1, t = r - (m - 1) / 2, H2 = (m * L.h + (m - 1) * gap) / 2, yc = Math.max(y0 + H2, Math.min(y1 - H2, ay)); return { c, r, x: L.x + c * dx, y: yc + t * (L.h + gap), rot: -c * t * (serre ? .16 : .20) }; }); }
    /* un point du monde (angle, profondeur, altitude) à l'écran */
    const vers = (s, z, a) => { const R = 1 / Math.max(.02, pli.x), t = s / R, x = Math.sin(t) * (R - a), y = R - 1 - Math.cos(t) * (R - a); const k = F / (z + L.o[2]); return [L.cx + (x - L.o[0]) * k, L.cy + (y - L.o[1]) * k]; };
    const X = { tex: () => sol.t, progs: [g, sol.g], duree: 3.2, pret: () => sol.fais(), taille: placer, libere() { sol.libere(); HE.libere(); },
      menus(f) { FO = f; },
      formes: () => Array.from({ length: 6 }, (_, i) => ['m' + i, { r: 99, carre: 2, biseau: 15, epais: 24, depoli: 1.4, teinte: .30, calme: 9, z: 1, elastique: true }]),
      envCle: () => (A.h * 6 | 0) + A.cle, env(u) { const s = (midi() - A.h) / 24 * TAU; gl.uniform4f(u.uAst, ...Mat.n([Math.sin(s) * .93, -Math.cos(s) * .93, -L0]), 1); gl.uniform4fv(u.uMe, meteo()); },
      glisse(dx, dy) { A.tire(-dx / 34); alt.pose(Math.max(-.35, Math.min(.5, alt.x + dy * .0022))); }, lache(e) { A.lance(-e.vx / 34); alt.va(0); }, molette(x, y, c) { if (c) { X.pince(1 - y * .004); return; } A.tire((Math.abs(x) > Math.abs(y) ? x : y) / 90); }, pince(k) { pinc = Math.max(.16, Math.min(1, pinc * k)); if (pinc > .93) pinc = 1; pli.va(pinc); },
      /* toucher une heure du monde l'amène sous tes pieds */
      touche(e) { const d = [(e.X - L.cx) / F, (M.H - e.Y - L.cy) / F, -1], R = 1 / pli.x, q = [L.o[0], L.o[1] - (R - 1)], a = d[0] ** 2 + d[1] ** 2, b = q[0] * d[0] + q[1] * d[1], c = q[0] ** 2 + q[1] ** 2 - R * R, t = (Math.sqrt(b * b - a * c) - b) / a, x = q[0] + d[0] * t, y = q[1] + d[1] * t, s = R * Math.atan2(x, -y); if (t > L0) { A.aller(0); return; } if (Math.abs(s) > Math.PI) return; ox = s; oz = -t; onde = .001; let h = s / TAU * 24; const v = A.JOUR.find(v => A.h + h > v.a - .15 && A.h + h < v.b + .15); if (Math.abs(h) < .5) { A.son('onde'); return; } if (v) h = v.a + .02 - A.h; A.aller(A.dec + h); A.son('choisit'); },
      bouge: () => ouv.bouge || alt.bouge || pli.bouge || nb.m < 1 || onde > 0, ouvre(i) { ouv.va(i === null && !A.page ? 0 : 1); pli.va(i === null && !A.page ? pinc : Math.min(pinc, .58)); },
      avant(dt) { ouv.pas(dt); alt.pas(dt); pli.pas(dt); nb.pas(dt); if (onde) { onde += dt; if (onde > 2) onde = 0; } },
      dessine() { if (L.nb !== A.MODS.length) range(); const e = M.ent, o = ouv.x, W = M.W, H = M.H, mob = A.mob, en = 1 - (1 - A.LIS(e, 0, .85)) ** 2, [ix, iy] = A.incl, P = Math.max(.02, pli.x * (.03 + .97 * A.LIS(e, .12, .80))); L.P = P; F = L.F * (1 + .12 * o);
        L.o = [ix * .07, -.06 + alt.x * .5 - iy * .05 + (1 - en) * .55, .0]; L.cx = L.x; L.cy = L.hz + o * H * (mob ? .16 : .02) - (1 - en) * H * .05 - alt.x * 60; const R = 1 / P;
        const sp = ((midi() - A.h) % 24 + 36) % 24 - 12, pa = sp / 24 * TAU; M.base = [1, 0, 0, 0, 1, 0, 0, 0, 1]; M.lumiere = [Math.sin(pa) * .55, -Math.cos(pa) * .4 + .55, .5];
        const u = (M.vise(M.scene), M.sers(g)); tex(0, sol.t, u.uSo); tex(1, HE.t, u.uHe); tex(2, CH.t, u.uCh); gl.uniform4f(u.uC, L.cx, L.cy, F, L0); gl.uniform3f(u.uO, ...L.o); gl.uniform2f(u.uR, W, H); gl.uniform2f(u.uSj, A.lever, Math.max(1, A.coucher - A.lever)); gl.uniform1f(u.uT, A.calme ? 3 : M.t); gl.uniform1f(u.uHr, A.h);
        gl.uniform4f(u.uPl, P, R, Math.PI, A.LIS(e, .55, .95) * (1 - o * .0)); gl.uniform4f(u.uLn, e, pa, A.LIS(e, .45, .85), 0); gl.uniform4f(u.uOn, ox, oz, onde, 0); gl.uniform4fv(u.uMe, meteo()); T.volume(u, nb, 1.19, .17, .034);
        const E = [], h = A.h; for (const v of A.autour(12, 12)) { if (E.length >= 32) break; E.push(((v.a + v.b) / 2 - h) / 24 * TAU, (v.b - v.a) / 48 * TAU, .08 + v.i % 4 * .22, (v.b <= h ? .20 : v.a <= h ? 1.05 : .62) * A.LIS(e, .6, 1)); } while (E.length < 32) E.push(0); gl.uniform4fv(u.uEv, E);
        gl.bindVertexArray(M.tri); gl.drawArrays(gl.TRIANGLES, 0, 3);
        for (let i = 0; i < 6; i++) { const q = L.n[i], ei = q ? A.LIS(e, .55 + q.r * .08, .85 + q.r * .05) : 0, la = ei * Math.max(0, 1 - o * 2) * (A.immersif ? 0 : 1), x = q ? q.x + q.c * (1 - ei) * 70 + ix * 5 : 0, y = q ? q.y + (A.calme ? 0 : Math.sin(M.t * .8 + i * 1.7) * 2) + iy * 5 : 0; L.m[i] = [x, y, la]; const f = FO?.['m' + i]; if (f) { f.w = L.w; f.h = L.h; f.x = x - L.w / 2; f.y = y - L.h / 2; f.rot = q ? q.rot : 0; f.la = la; } } },
      apresDom() { L.m.forEach((m, i) => A.place(i, m[0], m[1], L.w / 2, m[2], L.h));
        /* les rendez-vous proches, écrits au-dessus de leur territoire, jamais sur une plaque */
        const h = A.h, mob = A.mob, V = mob || M.ent < .95 ? [] : A.JOUR.filter(v => v.b > h - 5 && v.a < h + 9 && !(v.a <= h && v.b > h)).sort((a, b) => Math.abs(a.a - h) - Math.abs(b.a - h)).slice(0, 3); A.marques(V.map(v => { const s = ((v.a + v.b) / 2 - h) / 24 * TAU, [x, y] = vers(s, 2.1, .10); const X = Math.max(12, Math.min(M.W - 146, x - 50)), Y = M.H - y, libre = L.n.every(q => Math.abs(Y - q.y) > L.h / 2 + 22 || X > q.x + L.w / 2 + 6 || X + v.w < q.x - L.w / 2 - 6); return [v, X, Y, libre ? (1 - A.LIS(Math.abs(s), 1.5, 2.3)) * A.LIS(Math.abs(s), .85, 1.05) * (v.b <= h ? .6 : 1) : 0]; })); } };
    function meteo() { for (let i = 0; i < 25; i++) { const h = A.h - 12 + i; ME[i * 4] = A.nua(h); ME[i * 4 + 1] = A.plu(h); ME[i * 4 + 2] = A.jour(h); ME[i * 4 + 3] = A.crep(h) * (1 - .5 * A.jour(h)); } return ME; }
    placer(); L.o = [0, 0, 0]; L.cx = L.x; L.cy = L.hz; return X;
  } };
