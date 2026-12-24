/* ORBITE : ta journée est un monde, et tu en fais le tour.
   L'heure se lève derrière la courbe de la planète ; son bord est la frise du temps (les heures y sont gravées, les rendez-vous s'y allument).
   Le soleil passe vraiment derrière l'horizon : l'aube, le plein jour, le crépuscule et la nuit viennent de sa position, pas d'un filtre.
   Au premier plan, l'anneau du logo, à l'échelle de la planète : un jonc de verre qui dévie le paysage et porte les six modules. */
window.OrynScenes.orbite = {
  fab(M, A) {
    const { gl, TETE, PALETTE, BRUIT, MATIERE, tex } = M, T = window.OrynAtelier(M, A), CH = T.chiffres('Michroma', 400), DH = .1047 /* 6° de planète par heure */;
    M.post.vignette = .30; M.post.halo = .11; M.pix = 1.35e6;

    /* ---- la planète : relief, villes, nuages, calculés une fois sur la calotte visible (sans raccord) ---- */
    const sol = M.peinte(2048, 2048, TETE + BRUIT + `in vec2 v;out vec4 o;
float f(vec3 p,int n){float s=0.,a=.5;for(int i=0;i<n;i++){s+=a*br(p);p=p*2.04+vec3(7.1,3.7,5.9);a*=.5;}return s;}
void main(){vec2 q=v*2.-1.;float c=length(q)*1.05;vec3 d=vec3(q/max(length(q),1e-4)*sin(c),cos(c));
 float w=f(d*3.4+3.,4),h=f(d*5.2+w*1.7,8);float terre=smoothstep(.495,.52,h);float re=f(d*34.+w*3.,5);
 float cote=smoothstep(.475,.51,h)*smoothstep(.60,.52,h);float pop=smoothstep(.40,.64,f(d*13.+2.,4))*(.30+cote);float gr=f(d*260.,3);
 float ru=pow(1.-abs(2.*fract(f(d*70.,3)*5.)-1.),10.)*.55+pow(1.-abs(2.*fract(f(d*120.+4.,3)*5.)-1.),12.)*.5;float vi=terre*pop*(smoothstep(.55,.80,gr)*1.25+ru*.62);
 vec3 t=vec3(d.xy*rotM(.0),d.z);vec3 dw=d+vec3(f(d*4.+31.,3),f(d*4.+47.,3),0.)*.34;float s1=f(dw*vec3(5.,8.5,5.)+20.,7),s2=f(dw*24.+s1*5.+40.,6);float nu=smoothstep(.42,.78,s1*.66+s2*.42)*.95;
 o=vec4(terre*(.28+.72*re),clamp(vi,0.,1.),nu,h);}`.replace(' vec3 t=vec3(d.xy*rotM(.0),d.z);', ''));

    const gE = M.fabEnv(`uniform vec4 uJo;
vec3 monde(vec3 d){float y=d.y;vec3 c=mix(uFd[2],uFd[1],smoothstep(-.2,.9,y));
 /* dessous : la planète ; à l'horizon, son bord irisé */
 float j=uJo.x;c=mix(c,mix(uFd[0]*.8,vec3(.20,.22,.27),j*.8),smoothstep(.02,-.25,y));c+=(C1*.8+vec3(.5))*exp(-pow((y+.02)*13.,2.))*(.5+1.5*j)+mix(C2,C3,.5+.5*d.x)*exp(-pow((y-.10)*6.,2.))*(.35+.5*uJo.y);
 vec3 k=normalize(vec3(-.5,.80,.62));c+=vec3(1.)*smoothstep(.80,.94,dot(d,k))*(1.7+1.2*j);float l=smoothstep(.10,.03,abs(dot(d,normalize(vec3(.86,-.10,-.50)))))*smoothstep(.1,.5,dot(d,normalize(vec3(.4,.2,.9))));c+=iris(.12+y*.35)*l*1.2;
 vec3 s=uAst.xyz;c+=mix(vec3(1.),C4,uJo.y*.7)*uAst.w*(26.*smoothstep(.995,.9992,dot(d,s))+1.6*pow(max(dot(d,s),0.),18.));return c;}`);

    const g = M.prog(null, TETE + PALETTE + BRUIT + MATIERE + T.CHIF + T.HEURE + `in vec2 v;out vec4 o;
uniform sampler2D uSo,uHe;uniform mat3 uB;uniform vec4 uC,uS,uJo,uH,uTx,uNb,uNa,uAn,uAr,uLu[6],uEv[8],uMo;uniform vec3 uL;uniform vec2 uR;uniform float uT;
/* uC centre et rayon de la planète, tan de son demi-angle · uS soleil à l'écran, force, taille · uJo jour, crépuscule, nuages, pluie · uH tour de planète, dérive des nuages, cos/sin du roulis · uL direction du soleil
   uAn anneau : demi-axes, épaisseur, roulis · uAr : arrivée, mélange */
vec2 oct(vec3 d){return d.xy;}
/* la frise : de gauche à droite, le passé et la suite */
float ang(vec2 q){return atan(q.x,q.y);}
vec3 etoiles(vec2 p){vec3 c=vec3(0.);for(int k=0;k<2;k++){float e=k==0?46.:21.;vec2 q=p/e,i=floor(q),h=ha22(i+float(k)*91.);float m=ha2(i+7.+float(k)*31.);if(m<(k==0?.62:.70))continue;float r=length(q-i-.15-.7*h)*e;c+=mix(vec3(1.),mix(C1,C4,h.x),.5)*exp(-r*r*(k==0?1.1:2.6))*(k==0?1.8:.8)*(m-.55)*2.4*(.7+.3*sin(uT*(.5+h.y*2.)+h.x*40.));}return c;}
vec3 air(float al,vec3 n,vec2 q){/* couleur de l'atmosphère à l'altitude al, vue de côté : le dégradé de l'ambiance, du blanc au bord jusqu'au vide */
 float x=max(al,0.);vec3 c=vec3(1.)*exp(-x*150.)*1.15+C1*exp(-x*62.)*.95+C2*exp(-pow(max(x-.012,0.)*34.,1.3))*.52*smoothstep(0.,.02,x)+C3*exp(-pow(max(x-.026,0.)*24.,1.4))*.20*smoothstep(.005,.05,x);return c;}
vec3 fond(vec2 P,float net){vec2 q=(P-uC.xy)/uC.z;float R=length(q);float j=uJo.x,cr=uJo.y;vec3 c=vec3(0.);vec2 sq=uS.xy;
 vec3 lim=normalize(vec3(q/max(R,1e-3)*.832,.555));/* point du limbe, vu de la caméra */float ens=smoothstep(-.42,.40,dot(lim,uL)),pr=max(dot(normalize(q),normalize((sq-uC.xy)/uC.z)),0.);float av=exp(-length(P-sq)/(uC.z*.42))*uS.z;
 if(R>1.){float al=R-1.;c=mix(uFd[2]*.55,uFd[1]*.8,smoothstep(.9,.05,al))+uFd[0]*exp(-al*3.4)*(.35+1.1*j);
  /* Voie lactée et étoiles, éteintes par le jour */
  vec2 m=mat2(.82,.57,-.57,.82)*(P-uR*vec2(.5,.78))/uC.z;float vo=exp(-pow(m.y*3.4+(br2(m*3.+4.)-.5)*1.3,2.)),gn=br2(m*7.+1.)*.6+br2(m*19.)*.4;c+=mix(C2,mix(C1,C3,gn),.5)*vo*gn*.13*(1.-.8*j);c+=etoiles(P)*(1.-.75*j)*(.35+.9*vo)*smoothstep(0.,.09,al);
  c+=air(al,lim,q)*(ens*1.25+.10+.55*av)*(1.+.9*cr*pow(pr,18.));c+=mix(C3,C4,.65)*exp(-al*11.)*cr*pow(pr,5.)*.80*uS.w;
  /* aurores : la nuit, le long du bord */
  float a=ang(q),nu=1.-j-cr*.8;if(nu>.02&&al<.36){float w=br2(vec2(a*7.+uT*.05,uT*.07+uH.x*2.)),pl=pow(br2(vec2(a*34.+w*9.,uT*.16)),2.);float z=al-.030-.035*w,ri=smoothstep(0.,.012,z)*exp(-z*(17.-9.*pl));c+=mix(C1,mix(C2,C3,smoothstep(.10,.24,z)),smoothstep(.0,.13,z))*ri*(.16+1.1*pl)*smoothstep(.32,.62,w)*nu*.62;}
  /* le soleil */
  float d=length(P-sq)/uC.z;vec3 so=mix(vec3(1.),C4,cr*.45);c+=so*uS.z*(42.*smoothstep(.040,.030,d)+.55*exp(-d*9.))+c.r*0.+uS.z*mix(C3,C2,smoothstep(.2,1.1,d))*.13*exp(-d*2.1);}
 if(R<1.004){/* la surface : on coupe vraiment la sphère depuis la caméra */
  vec3 r=normalize(vec3(q*uC.w,-1.));float D=1.8,b=-r.z*D,h=max(b*b-(D*D-1.),0.);vec3 n=vec3(0.,0.,D)+r*(b-sqrt(h));n=normalize(n);
  float lo=atan(n.x,n.y),co=acos(clamp(n.z,-1.,1.))/2.1;vec2 di0=n.xy/max(length(n.xy),1e-4);
  /* la calotte est rangée à plat, pôle au centre : tourner la planète, c'est tourner ces coordonnées */
  float a1=uH.x*TAU,a2=(uH.x+uH.y)*TAU;mat2 m1=mat2(cos(a1),-sin(a1),sin(a1),cos(a1)),m2=mat2(cos(a2),-sin(a2),sin(a2),cos(a2));vec2 k=.5+m1*di0*co,kn=.5+m2*di0*co;
  vec2 rd=m1*di0,tg=vec2(rd.y,-rd.x),rn=m2*di0,tn=vec2(rn.y,-rn.x);vec4 s=texture(uSo,k);float cv=.36+.42*uJo.z+.22*uJo.w;
  vec3 e1=vec3(di0.y,-di0.x,0.),e2=cross(n,e1);/* e1 : le long du bord ; −e2 : vers le bord */float lx=dot(uL,e1),ly=-dot(uL,e2);
  float nz=texture(uSo,1.-abs(mod(kn*3.1+.31,2.)-1.)).b,tc=1.04-cv,nb0=texture(uSo,kn).b+.34*nz;float nb=smoothstep(tc,tc+.42,nb0),nr=smoothstep(tc,tc+.42,texture(uSo,kn+(tn*lx+rn*ly)*.0042).b+.34*nz),om=smoothstep(tc,tc+.42,texture(uSo,kn+(tn*lx+rn*ly)*.0075).b+.28);
  float hx=texture(uSo,k+tg*.0009).r-s.r,hy=texture(uSo,k+rd*.0009).r-s.r;vec3 N=normalize(n-(e1*hx-e2*hy)*2.2*step(.02,s.r));
  float nl=dot(n,uL),jo=smoothstep(-.10,.22,nl),di=max(dot(N,uL),0.)*.85+.15*jo,V=max(dot(n,-r),0.);float lim2=pow(1.-V,3.);
  vec3 mer=uFd[0]*.55+C2*.012+vec3(.004,.005,.008),te=mix(vec3(.028,.028,.036),vec3(.125,.122,.14),s.r*s.r)+uFd[0]*.35;vec3 al=s.r>.01?mix(mer,te,smoothstep(.02,.12,s.r)):mer;
  c=al*(di*(2.5)+.05)*(1.-.55*om*jo);vec3 H=normalize(uL-r);float ec=pow(max(dot(n,H),0.),90.)*(1.-smoothstep(0.,.1,s.r));float ec3=pow(max(dot(n,H),0.),22.);c+=mix(vec3(1.),C4,cr*.7)*(ec*.40+ec3*.11)*(1.-smoothstep(0.,.1,s.r))*jo*uS.w*(1.-nb);c+=min(env(uB*reflect(r,n),.35),vec3(.8))*fres(V,.02)*(1.-smoothstep(0.,.1,s.r))*.35;
  /* terminateur : la lumière rasante prend la couleur chaude de l'ambiance */
  float ra=exp(-pow((nl-.03)*7.,2.));c+=mix(C3,C4,.6)*(al*1.6+.015)*ra*.9;
  float nui=smoothstep(.10,-.16,nl);vec3 vl=mix(C4,vec3(1.,.93,.82),.35);float vv=s.g*s.g;c+=vl*(vv*7.+s.g*.10)*nui*(1.-.8*nb)*(.85+.15*sin(uT*3.+lo*900.));
  /* les nuages prennent la lumière du côté du soleil et s'assombrissent de l'autre */
  float rel=clamp((nb-nr)*1.7+.62,.14,1.25);vec3 nc=vec3(.74,.76,.83)*(max(nl,0.)*.92*rel+.05*jo)+mix(C3,C4,.55)*ra*.50*rel+uFd[0]*(.06+.26*jo)+C2*.006;c=mix(c,nc,nb*(.72+.24*nb));
  if(uJo.w>.05){float ec2=pow(ha2(floor(vec2(uT*7.,lo*9.))),26.)*nui;c+=mix(vec3(1.),C2,.4)*ec2*nb*uJo.w*2.4*exp(-pow(fract(lo*9.)-.5,2.)*14.);}
  /* l'air entre la caméra et le sol, plus épais vers le bord */
  float ep=pow(1.-V,4.2);c+=(C1*.55+C2*.28+vec3(.25))*ep*(ens*.95+.06+.5*av);c+=C2*pow(1.-V,2.)*.10*ens;c+=vec3(1.)*pow(1.-V,14.)*(ens*1.1+.10+av);
  /* l'ombre de l'anneau */
  c*=1.-.42*smoothstep(16.,0.,abs(P.y-uAr.z-(P.x-uR.x*.5)*uAr.w+pow((P.x-uC.x)/uC.z,2.)*uC.z*.12))*jo;
  float aa=smoothstep(1.004,.9985,R);if(aa<1.){c=mix(air(0.,lim,q)*(ens*1.25+.10+.55*av),c,aa);}}
 return c;}
/* la frise gravée dans l'air, au bord de la planète */
vec3 frise(vec2 P,vec3 c){vec2 q=(P-uC.xy)/uC.z;float R=length(q);if(R<.90||R>1.16)return c;float a=ang(q),h=uH.z+a/${DH.toFixed(5)},pa=1./uC.z,w=pa*1.1,at=smoothstep(.95,.55,abs(a)/uH.w);
 float li=0.,qh=abs(fract(h*4.+.5)-.5)/4.*${DH.toFixed(5)},hr=abs(fract(h+.5)-.5)*${DH.toFixed(5)};li+=smoothstep(w*1.1,0.,qh)*step(.965,R)*step(R,.975)*.55+smoothstep(w*1.4,0.,hr)*step(.958,R)*step(R,.975);
 float he=floor(h+.5),dx=(h-he)*${DH.toFixed(5)}*uC.z/uAr.y,dy=((R-.933)*uC.z)/uAr.y;if(abs(dx)<.9&&abs(dy)<.5)li+=texture(uHe,vec2((mod(he,24.)+.5+dx*.5)/24.,.5+dy)).r*.95;
 c+=vec3(li)*at*.62;
 for(int i=0;i<8;i++){vec4 z=uEv[i];if(z.w<=0.)continue;float da=a-z.x,k=abs(da)-z.y;if(k>.25)continue;float l=smoothstep(w,-w,k);vec3 cc=mix(iris(z.z),vec3(1.),.35);
  c+=cc*z.w*(l*(3.2*smoothstep(.0045,.0015,abs(R-1.0005))+.42*exp(-max(R-1.,0.)*70.)*step(1.,R)*smoothstep(0.,.03,-k))+.16*exp(-max(k,0.)*26.)*exp(-abs(R-1.)*26.));
  /* un pilier de lumière se dresse là où le rendez-vous commence */
  float x=(a-z.x+z.y)*uC.z;float hh=(R-1.)*uC.z;if(hh>0.)c+=cc*z.w*(exp(-x*x*.55)*1.5+exp(-abs(x)*.22)*.20)*exp(-hh/uAr.y*1.05)*smoothstep(0.,2.,hh);}
 return c;}
void main(){vec2 P=v*uR,P0=P;vec3 c;
 /* l'anneau : le point le plus proche de l'ellipse, puis la coupe ronde du jonc */
 vec2 cp=P-uC.xy;{float s=sin(uAn.w),k=cos(uAn.w);cp=vec2(cp.x*k+cp.y*s,-cp.x*s+cp.y*k);}float t=clamp(cp.x/uAn.x,-.96,.96);t=asin(t);for(int i=0;i<3;i++){vec2 e=vec2(uAn.x*sin(t),uAn.y*cos(t)),d1=vec2(uAn.x*cos(t),-uAn.y*sin(t)),d2=-e;float f=dot(e-cp,d1),f1=dot(d1,d1)+dot(e-cp,d2);t-=clamp(f/max(f1,1.),-.4,.4);}
 vec2 e=vec2(uAn.x*sin(t),uAn.y*cos(t)),nn=normalize(vec2(uAn.y*sin(t),uAn.x*cos(t)));float ep=uAn.z*mix(.62,1.,cos(t)*cos(t))*uAr.x,y=dot(cp-e,nn)/max(ep,.01);bool an=abs(y)<1.&&uAr.x>.01&&abs(t)<1.45;
 {float s=sin(uAn.w),k=cos(uAn.w);nn=vec2(nn.x*k-nn.y*s,nn.x*s+nn.y*k);}
 vec3 N=vec3(0.,0.,1.);float z=0.;
 if(an){z=sqrt(max(1.-y*y,0.));N=vec3(nn*y,z);/* tube épais : la paroi dévie, le cœur laisse passer */float x=1.-abs(y),s=min(pow(1.-x,3.)*2.2,3.);/* cannelures : la surface ondule un peu le long du jonc */vec2 tt=vec2(nn.y,-nn.x);float on=t*uAn.x/ep;P=P-nn*sign(y)*ep*s*.95-nn*y*ep*.85+tt*sin(on*5.2)*ep*.16*z;N=normalize(N+vec3(tt,0.)*cos(on*5.2)*.20*z);}
 c=fond(P,1.);
 /* l'heure, debout derrière l'horizon */
 if(uTx.w>.01){vec2 k=(P-uTx.xy)/uTx.z;vec2 q=(P-uC.xy)/uC.z;float R=length(q);
  if(abs(k.y)<1.&&abs(k.x)<3.4&&R>.99){vec3 h=heure(k,uNb,uNa,uMo.w,1.19);float w=.8/uTx.z,a=smoothstep(w,-w,h.x);
   if(a>0.){float pr=smoothstep(0.,.055,-h.x);vec3 n=normalize(vec3(h.yz*(1.-pr)*1.35+vec2(k.x*.04,k.y*.22),1.));vec3 W=uB*reflect(vec3(0.,0.,-1.),n);vec2 so=normalize(uS.xy-P+1e-3);float ds=length(uS.xy-P)/uC.z;
    float yy=k.y+.5;vec3 ch=mix(vec3(.90,.90,.95),vec3(.40,.38,.52),smoothstep(.66,.44,yy)*smoothstep(.16,.42,yy));ch=mix(ch,vec3(1.),smoothstep(.62,1.,yy));ch=mix(ch,mix(vec3(1.),C1,.40)*1.1,smoothstep(.20,0.,yy));
    vec3 m=ch*(.74+.16*uJo.x)+env(W,.05)*.55;/* à contre-jour, le soleil court sur les arêtes et traverse le métal poli par la tranche */
    m+=mix(vec3(1.),C4,uJo.y*.6)*uS.z*(1.-pr)*pow(max(dot(h.yz,so),0.),2.)*exp(-ds*3.)*5.;c=mix(c,m*uMa.z,a*uTx.w);}
   /* rayons : l'ombre des chiffres dans l'air éclairé par le soleil */
   }
  float ps=length(P-uS.xy)/uC.z;if(uS.z>.05&&uS.w>.05&&ps<1.3&&R>1.){float oc=0.;float g0=ign(gl_FragCoord.xy);for(int i=0;i<9;i++){vec2 p=mix(P,uS.xy,(float(i)+g0)/9.*.92),kk=(p-uTx.xy)/uTx.z;if(abs(kk.y)<.62&&abs(kk.x)<3.2){float x=kk.x,b=9.;for(int n=0;n<4;n++){float u=x-(float(n)-1.5)*1.19-(n<2?-.17:.17)*1.19;if(abs(u)<.6)b=chiffre(vec2(u,kk.y),uNb[n]);}oc+=smoothstep(.02,-.02,b);}}
   c+=mix(mix(vec3(1.),C4,.35+.35*uJo.y),C3,smoothstep(.10,.75,ps)*.75)*uS.z*uS.w*exp(-ps*4.6)*smoothstep(1.3,.4,ps)*.42*pow(max(1.-oc/9.*1.9,0.),1.5)*uTx.w;}}
 c=frise(P,c);
 if(an){float a=t/TAU*96.,F=fres(z,.045);vec3 I=vec3(0.,0.,-1.),W=uB*reflect(I,N),W2=uB*reflect(I,normalize(vec3(-N.xy*.75,N.z)));
  /* dedans : des cannelures, une fibre lumineuse, la couleur de l'ambiance qui file le long du jonc */
  float on=t*uAn.x/ep,ca=.5+.5*cos(on*5.2),co=exp(-y*y*60.);vec3 ir=iris(t*.62+.16+uT*.004);
  vec3 vt=mix(vec3(1.),ir*1.25,.42);c*=vt*mix(.55,.92,z);/* la couleur s'accumule là où le verre est épais */
  c+=ir*(.050+.115*z*ca*ca)*(1.+.8*uJo.x)+ir*pow(1.-z,1.7)*.62;c+=mix(ir,vec3(1.),.5)*co*(.55+.35*ca);c+=mix(ir,vec3(1.),.3)*exp(-pow((y+.62)*9.,2.))*.30;
  c+=min(env(W,.03),vec3(5.))*(F*1.6+.05)*uMa.z+min(env(W2,.12),vec3(2.))*.10;c+=vec3(1.)*pow(max(dot(N,normalize(vec3(-.12,.86,.50))),0.),46.)*1.35;c+=vec3(1.)*pow(max(dot(N,normalize(vec3(.1,-.80,.60))),0.),60.)*.30;
  float bo=smoothstep(1.,1.-1.6/ep,abs(y));c=mix(fond(P0,0.),c,bo);}
 /* les modules : six perles d'obsidienne enfilées sur l'anneau */
 for(int i=0;i<6;i++){vec4 l=uLu[i];vec2 k=(P0-l.xy)/l.z;float r=length(k);{vec2 s=(k+vec2(0.,1.62))*vec2(.9,1.35);c*=1.-.62*exp(-dot(s,s)*1.1)*step(.05,l.z);}if(r<1.8){c*=1.-.55*exp(-max(r-1.,0.)*6.)*step(1.,r);if(r<1.03){vec3 n=vec3(k,sqrt(max(1.-r*r,0.)));vec3 W=uB*reflect(vec3(0.,0.,-1.),n);float F=fres(n.z,.06);vec3 m=uFd[0]*.16+vec3(.006);m+=min(env(W,.02),vec3(9.))*(F*1.25)*uMa.z;m+=iris(.1+k.x*.18+k.y*.3+float(i)*.04)*pow(1.-n.z,2.4)*.75*mix(.5,1.,uMa.x);m+=vec3(1.)*pow(max(dot(n,normalize(vec3(-.42,.66,.62))),0.),120.)*2.;m+=(C2*.35+uFd[0])*(.25+.6*l.w)*exp(-r*r*2.);c=mix(c,m,smoothstep(1.+.7/l.z,1.-.7/l.z,r));}}}
 o=vec4(max(c,0.),1.);}`);

    const HE = M.toile(3072, 64, { k: gl.RED }); { const x = HE.x; x.fillStyle = '#000'; x.fillRect(0, 0, 3072, 64); x.fillStyle = '#fff'; x.font = '400 40px Michroma'; x.textAlign = 'center'; x.textBaseline = 'middle'; for (let i = 0; i < 24; i++) x.fillText(String(i).padStart(2, '0'), i * 128 + 64, 35); HE.envoie(); }

    /* ---- mise en place ---- */
    const L = { moon: [] }, ouv = new Ressort(0, 6, 1), roulis = new Ressort(-.16, 8, .9), haut = new Ressort(0, 8, .9), nb = T.compteur(), press = Array.from({ length: 6 }, () => new Ressort(0, 16, .6)); let derive = 0, px = 0;
    function placer() { const z = A.zone(), W = M.W, H = M.H, mob = A.mob; L.R = mob ? W * .98 : Math.max(W * .56, H * .80); L.lim = H - (z.y + z.h * (mob ? A.immersif ? .52 : .455 : A.immersif ? .52 : .50)); L.x = mob ? W / 2 : z.x + z.w / 2; L.y = L.lim - L.R; L.ht = mob ? W * .172 : Math.min(W * .105, H * .155); px = L.R * DH; }
    const soleil = () => { const q = ((A.h % 24) + 24) % 24, f = (q - A.lever) / (A.coucher - A.lever); let t = f; if (f < -.55) t = -.55; if (f > 1.55) t = 1.55; const s = Math.sin(Math.PI * Math.max(0, Math.min(1, t))), b = t < 0 ? t : t > 1 ? 1 - t : 0; const an = .5890 + .02 + 1.45 * s ** .8 + b * 1.2, az = (.5 - t) * .62; return { an, az, dir: [Math.sin(an) * Math.sin(az), Math.sin(an) * Math.cos(az), -Math.cos(an)], f: A.LIS(f, -.05, 0) * (1 - A.LIS(f, 1, 1.05)) }; };
    const X = { progs: [g, sol.g], duree: 3, pret: () => sol.fais(), taille: placer, menus: placer,
      envCle: () => (A.h * 8 | 0) + A.cle, env(u) { const s = soleil(); gl.uniform4f(u.uAst, ...Mat.n([s.dir[0] - .12, Math.max(s.dir[1], .1) + .25, Math.max(-.6, Math.min(.30, s.dir[2]))]), Math.min(1, A.jour(A.h) + A.crep(A.h) * .5)); gl.uniform4f(u.uJo, A.jour(A.h), A.crep(A.h), 0, 0); },
      libere() { sol.libere(); HE.libere(); },
      glisse(dx, dy) { A.tire(-dx / px); roulis.pose(Math.max(-.42, Math.min(.16, roulis.x - dy * .0009))); haut.pose(Math.max(-60, Math.min(60, haut.x - dy * .22))); }, lache(e) { A.lance(-e.vx / px); roulis.va(-.16); haut.va(0); }, molette(x, y) { A.tire((Math.abs(x) > Math.abs(y) ? x : y) / 90); },
      touche(e) { const dx = e.X - L.x, dy = M.H - e.Y - L.y, r = Math.hypot(dx, dy), a = Math.atan2(dx, dy); if (Math.abs(r - L.R) < 46) { const h = A.h + a / DH, v = A.autour(8, 8).find(v => h > v.a - .3 && h < v.b + .3); A.aller(A.dec + (v ? v.a + .02 : h) - A.h); A.son('choisit'); } },
      bouge: () => ouv.bouge || roulis.bouge || haut.bouge || nb.m < 1, ouvre(i) { ouv.va(i === null && !A.page ? 0 : 1); },
      avant(dt) { ouv.pas(dt); roulis.pas(dt); haut.pas(dt); nb.pas(dt); derive += dt; },
      dessine() { const e = M.ent, mob = A.mob, o = ouv.x, W = M.W, H = M.H, en = 1 - (1 - A.LIS(e, 0, .9)) ** 2, s = soleil(), j = A.jour(A.h), cr = A.crep(A.h), z = 1 + o * 1.5 + (1 - en) * .35;
        const R = L.R * z, cy = L.y + (L.lim - L.y) * (1 - z) + haut.x - (1 - en) * H * .16 + o * H * (mob ? .16 : .06), cx = L.x - (mob ? 0 : o * W * .12), k = Math.tan(s.an) / Math.tan(.5890), loin = s.an > 1.35 ? 1e4 : k * R;
        const B = [1, 0, 0, 0, .985, -.17, 0, .17, .985]; M.base = B; const sx = cx + Math.sin(s.az) * loin, sy = cy + Math.cos(s.az) * loin; const sl = Math.hypot(sx - W / 2, sy - H / 2); M.lumiere = s.f > .02 && sl < 5e3 ? [(sx - W / 2) / W, (sy - H * .35) / H + .2, .4] : [-.35, .85, .5];
        const u = (M.vise(M.scene), M.sers(g)); tex(0, sol.t, u.uSo); tex(1, HE.t, u.uHe); tex(2, CH.t, u.uCh); gl.uniformMatrix3fv(u.uB, false, B); gl.uniform4f(u.uC, cx, cy, R, Math.tan(.5890)); gl.uniform4f(u.uS, sx, sy, sl < 5e3 ? s.f * (.7 + .3 * cr) : 0, Math.min(1, s.f + .2 * cr) * (sl < 5e3 ? 1 : .6)); gl.uniform4f(u.uJo, j, cr, A.nua(A.h), A.plu(A.h)); gl.uniform3fv(u.uL, s.dir);
        gl.uniform4f(u.uH, (A.h * DH + derive * .0006) / 6.2831853, derive * .00022, ((A.h % 24) + 24) % 24, Math.min(1.2, W / 2 / L.R * 1.25)); gl.uniform2f(u.uR, W, H); gl.uniform1f(u.uT, M.t);
        /* l'anneau et ses perles */
        const mb = A.zone().y + A.zone().h, bas = H - mb, ax = L.R * (mob ? 1.34 : 1.22) * z, yr = L.y + haut.x * .5, dec = mob ? -.50 : -.44, cible = bas + (mob ? 96 : 168), ro = roulis.x * -1, ea = A.LIS(e, .25, .75), ay = Math.max(20, (cible + (mob ? 28 : 30) - cy)) * (1 - o * .9) , ep = (mob ? 21 : 33) * (1 + o * 1.4), mil = ay * Math.tan(ro);
        gl.uniform4f(u.uAn, ax, ay, ep, ro); gl.uniform4f(u.uAr, ea * Math.max(0, 1 - o * 1.3), (mob ? 26 : 34), cible - 46, Math.tan(ro)); void yr; void dec;
        const lu = [], NM = A.MODS.length, rm = L.rm = mob ? Math.min(26, W * .066) : 40, pas = mob ? Math.min(64, (W - 2 * rm - 14) / 5) : 150; for (let i = 0; i < 6; i++) { const t = Math.asin(Math.max(-1, Math.min(1, ((i - (NM - 1) / 2) * pas / Math.cos(ro) + mil) / ax))), x0 = ax * Math.sin(t), y0 = ay * Math.cos(t), c = Math.cos(ro), n = Math.sin(ro), p = press[i], ei = A.immersif || i >= NM ? 0 : A.LIS(e, .45 + i * .05, .8 + i * .04) * Math.max(0, 1 - o * 1.6); p.pas(M.dt); const X1 = cx + x0 * c - y0 * n, Y1 = cy + x0 * n + y0 * c, xx = X1 + (cy !== 0 ? 0 : 0); L.moon[i] = [xx, Y1, rm, ei]; lu.push(xx, Y1, Math.max(.01, rm * ei), p.x); }
        /* le roulis tourne autour du centre de la planète : on recentre l'anneau sous la main */
        gl.uniform4fv(u.uLu, lu);
        gl.uniform4f(u.uTx, L.x, L.lim + haut.x * .7 + L.ht * (mob ? .86 : .80) - (1 - A.LIS(e, .34, 1)) * L.ht * 3.4, L.ht, Math.max(0, 1 - o * 1.7) * A.LIS(e, .22, .36)); gl.uniform4f(u.uNb, ...nb.nb); gl.uniform4f(u.uNa, ...nb.na); gl.uniform4f(u.uMo, 0, 0, 0, nb.m);
        const E = [], h = A.h; for (const v of A.autour(9, 9)) { if (E.length >= 32) break; const a = (v.a - h) * DH, b = (v.b - h) * DH; E.push((a + b) / 2, (b - a) / 2, .08 + v.i % 4 * .22, v.b <= h ? .35 : v.a <= h ? 1.4 : 1); } while (E.length < 32) E.push(0); gl.uniform4fv(u.uEv, E);
        gl.bindVertexArray(M.tri); gl.drawArrays(gl.TRIANGLES, 0, 3); },
      apresDom() { L.moon.forEach((m, i) => A.place(i, m[0], M.H - m[1], L.rm, m[3])); } };
    placer(); return X;
  } };
