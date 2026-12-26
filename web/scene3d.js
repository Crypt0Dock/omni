/* Le rendu 3D commun à toutes les scènes d'Oryn.
   Les scènes (index.html, module S3) décrivent des formes : prismes, plaques, arcs, billes, traits, lueurs, sol. Ce fichier les dessine
   en verre éclairé, avec réfraction, reflet au sol et halo. Un seul contexte WebGL 2 sert à toutes les pages : l'image est ensuite
   posée sur le canvas de la scène, sous ses étiquettes. Sans WebGL 2, S3 garde son dessin d'origine.

   Le sol est une eau noire : ce qui est posé dessus s'y reflète, brouillé par des rides lentes (comme sur l'accueil Monolithes).
   Une image : 1. le fond (reflets, eau, traits, lueurs) · 2. une copie floutable du fond · 3. le verre, du plus loin au plus près, qui plie
   cette copie · 4. les traits passés devant le verre · 5. le halo. La caméra est celle de S3 (st.P) : les touchers tombent juste. */
window.OrynScene=(()=>{
  const TAU=Math.PI*2,cv=document.createElement('canvas');let gl=null,pret=false,mort=false,P={},M={},F={},attente=[];
  try{gl=cv.getContext('webgl2',{alpha:true,premultipliedAlpha:true,antialias:false,depth:false,stencil:false,powerPreference:'default'})}catch(e){}
  if(!gl)return null;
  /* GRAND ÉCRAN (souris ou pavé). L'image est calculée plus finement que l'écran, puis réduite : les biseaux et les filets, plus minces qu'un pixel,
     ne font plus d'escaliers ni de tirets. Le temps de la carte graphique est chronométré : il décide de la finesse (voir « finesse »).
     uK = finesse / finesse d'avant : traits, halo et verre dépoli gardent la même largeur à l'écran. Sur téléphone, uK vaut 1 et rien ne change. */
  const GRAND=matchMedia('(hover:hover) and (pointer:fine)').matches,CHR=GRAND&&gl.getExtension('EXT_disjoint_timer_query_webgl2');
  const HD='#version 300 es\nprecision highp float;precision highp int;'+(GRAND?'uniform float uK;\n#define FL(l) ((l)+log2(uK))\n':'\n#define uK 1.\n#define FL(l) (l)\n');
  /* ---- caméra : la même projection que st.P ---- */
  const CAM=`uniform vec4 uV,uC;uniform vec2 uM;uniform vec2 uR;uniform float uOx;
vec3 vue(vec3 p){if(uM.x>.5)p.y=2.*uM.y-p.y;float x=p.x*uV.x-p.z*uV.y,z=p.x*uV.y+p.z*uV.x;return vec3(x,p.y*uV.z+z*uV.w,-p.y*uV.w+z*uV.z);}
vec3 dirv(vec3 p){if(uM.x>.5)p.y=-p.y;float x=p.x*uV.x-p.z*uV.y,z=p.x*uV.y+p.z*uV.x;return vec3(x,p.y*uV.z+z*uV.w,-p.y*uV.w+z*uV.z);}
vec4 proj(vec3 q){float w=uC.x+q.z;return vec4(q.x*uC.y+uOx*w,q.y*uC.z+uC.w*w,1.0364*w-.5091,w);}
`;
  /* ---- lumière : un studio, une grande boîte blanche au-dessus, deux bandes colorées sur les côtés ---- */
  const LUM=`uniform vec3 h1,h2,h3,ink;uniform float uL,uT;uniform vec4 uV;
float bo(vec3 d,vec3 a,vec3 u,vec3 w,vec2 s,float f){float k=dot(d,a);if(k<=0.)return 0.;vec2 q=abs(vec2(dot(d,u),dot(d,w))/k)-s;return (1.-smoothstep(-f,f,q.x))*(1.-smoothstep(-f,f,q.y));}
vec3 env(vec3 d,float f){vec3 c=mix(vec3(.010,.012,.022),vec3(.05,.06,.10),smoothstep(-.6,.9,d.y));
 c+=vec3(1.,.985,.96)*bo(d,normalize(vec3(-.25,.92,-.30)),vec3(1.,0.,0.),normalize(vec3(0.,.31,.95)),vec2(.75,.26),f)*1.7;
 c+=h1*bo(d,normalize(vec3(-.95,.10,-.25)),vec3(0.,1.,0.),normalize(vec3(.25,0.,-.95)),vec2(.85,.20),f)*1.5;
 c+=h2*bo(d,normalize(vec3(.95,.06,-.10)),vec3(0.,1.,0.),normalize(vec3(-.10,0.,-.95)),vec2(.95,.26),f)*1.5;
 c+=h3*bo(d,normalize(vec3(.35,-.75,-.55)),vec3(1.,0.,0.),normalize(vec3(0.,.55,-.75)),vec2(.7,.18),f)*.8;
 c+=vec3(.55,.65,.85)*pow(max(0.,1.-abs(d.y+.05)*3.),3.)*.16;return c;}
float spec(vec3 r,float p){return pow(max(dot(r,normalize(vec3(-.42,.80,-.43))),0.),p);}
`;
  /* Verre : prismes, plaques et arcs partagent la même matière. vD = coordonnées locales, vM = (opacité, éclat, matière, -) */
  const VER=HD+LUM+`uniform sampler2D uA;uniform vec2 uR;uniform vec4 uC;uniform vec2 uM;in vec3 vN,vP,vD;in vec4 vK,vM;in float vY;out vec4 o;
void main(){vec3 N=normalize(vN),V=normalize(vec3(0.,0.,-uC.x)-vP);float nv=max(dot(N,V),0.);vec3 R=reflect(-V,N);float f=.045+.955*pow(1.-nv,4.2),a=vM.x,e=vM.y;vec3 c=vK.rgb;
 float g=clamp(vD.y*.5+.5,0.,1.),bord=smoothstep(.55,1.,max(abs(vD.x),max(abs(vD.y),abs(vD.z)*.0)));
 if(uM.x>.5){float d=vY;if(d<0.)discard;float k=uL>.5?.42*exp(-d*3.2):.95*exp(-d*1.55);vec3 z=(c*(.16+.55*g*g)*a+env(R,.3)*f*.8+c*e*.35)*k;o=uL>.5?vec4(mix(vec3(1.),c,.5)*k*.5,k*.5):vec4(z,0.);return;}
 if(vM.z>1.5){ // coque vide : seuls les bords accrochent la lumière
  float b=pow(1.-nv,2.6);if(uL>.5){float k=(b*.55+.07)*a;o=vec4(mix(vec3(1.),c,.6)*k,k);return;}vec3 z=(c*(b*.75+.045)+env(R,.05)*f*.75+spec(R,200.)*1.2)*a;o=vec4(z,clamp(b*.25*a,0.,.5));return;}
 if(uL>.5){ // ambiance claire : un verre laiteux, teinté dans l'épaisseur
  vec3 b=mix(vec3(1.),c,.20+.34*g*min(a,1.)+.42*pow(1.-nv,2.)+.25*e);b*=.90+.10*N.y;b+=spec(R,60.)*.6+env(R,.2)*f*.25;float al=clamp(.62+.30*a*.6+.3*e,0.,.95);o=vec4(min(b,vec3(1.))*al,al);return;}
 vec2 q=gl_FragCoord.xy/uR,of=-N.xy*vec2(uC.y,uC.z)*.035;vec3 bg=vec3(textureLod(uA,q+of*.92,FL(1.6)).r,textureLod(uA,q+of,FL(1.6)).g,textureLod(uA,q+of*1.08,FL(1.6)).b);
 float dedans=.10+.62*pow(g,1.7)+.20*pow(1.-g,5.);
 vec3 col=bg*mix(vec3(1.),c*1.5,.55)*.95+c*dedans*a*.62+c*e*(.30+.55*g)+c*pow(1.-nv,2.)*.55*a;
 col+=env(R,.05)*(f*1.15+.035)+(spec(R,220.)*1.7+spec(R,26.)*.10)*vec3(1.,.98,.95);
 if(vM.z>.5){col+=c*bord*.16*a;} // plaque : un filet de lumière au bord
 float al=clamp(.60+.30*min(a,1.)+f*.3,0.,.96);o=vec4(col*min(1.,al+.12),al);}`;
  const SH={
    boite:[HD+CAM+`in vec3 aS,aN;in vec4 i0,i1,i2,i3;out vec3 vN,vP,vD;out vec4 vK,vM;out float vY;
void main(){vec3 h=i1.xyz;float r=min(i1.w,min(h.x,min(h.y,h.z))*.98);vec3 l=aS*(h-r)+aN*r;float c=cos(i0.w),s=sin(i0.w);vec3 w=vec3(l.x*c-l.z*s,l.y,l.x*s+l.z*c)+i0.xyz,n=vec3(aN.x*c-aN.z*s,aN.y,aN.x*s+aN.z*c);
 vY=w.y-uM.y;vD=l/max(h,vec3(1e-4));vK=i2;vM=i3;vP=vue(w);vN=dirv(n);gl_Position=proj(vP);}`,VER],
    // arc : i0 = rayon, demi-largeur, y bas, y haut · i1 = a0, a1, arrondi, cy local · aS = (position sur l'arc, profil x, profil y) · aN = (nx, ny, bout)
    arc:[HD+CAM+`in vec3 aS,aN;in vec4 i0,i1,i2,i3;out vec3 vN,vP,vD;out vec4 vK,vM;out float vY;
void main(){float a=mix(i1.x,i1.y,aS.x),hy=(i0.w-i0.z)*.5,r=min(i1.z,min(i0.y,hy)*.98);vec2 q=sign(aS.yz)*(vec2(i0.y,hy)-r)+aN.xy*r;if(abs(aN.z)>1.5)q=vec2(0.);
 float R=i0.x+q.x;vec3 w=vec3(cos(a)*R,(i0.z+i0.w)*.5+q.y,sin(a)*R),t=vec3(-sin(a),0.,cos(a)),ra=vec3(cos(a),0.,sin(a)),n=aN.z==0.?ra*aN.x+vec3(0.,1.,0.)*aN.y:t*sign(aN.z);
 vY=w.y-uM.y;vD=vec3(q.x/max(i0.y,1e-4),q.y/max(hy,1e-4),0.);vK=i2;vM=i3;vP=vue(w);vN=dirv(n);gl_Position=proj(vP);}`,VER],
    // bille : un disque face à la caméra, sur lequel la sphère est calculée au pixel
    bille:[HD+CAM+`in vec2 aQ;in vec4 i0,i2,i3;out vec2 vQ;out vec4 vK,vM;out float vY;out vec3 vC;flat out float vR;
void main(){vec3 c=vue(i0.xyz);vQ=aQ*1.12;vR=i0.w;vC=c;vY=i0.y-uM.y;vK=i2;vM=i3;gl_Position=proj(vec3(c.xy+vQ*i0.w,c.z-i0.w*.3));}`,
      HD+LUM+`uniform sampler2D uA;uniform vec2 uR;uniform vec4 uC;uniform vec2 uM;in vec2 vQ;in vec4 vK,vM;in float vY;in vec3 vC;flat in float vR;out vec4 o;
float ha(vec3 p){p=fract(p*vec3(.1031,.1030,.0973));p+=dot(p,p.yxz+33.33);return fract((p.x+p.y)*p.z);}float no(vec3 p){vec3 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(mix(ha(i),ha(i+vec3(1,0,0)),f.x),mix(ha(i+vec3(0,1,0)),ha(i+vec3(1,1,0)),f.x),f.y),mix(mix(ha(i+vec3(0,0,1)),ha(i+vec3(1,0,1)),f.x),mix(ha(i+vec3(0,1,1)),ha(i+vec3(1,1,1)),f.x),f.y),f.z);}
void main(){float d=dot(vQ,vQ),aa=fwidth(d)*1.2;if(d>1.+aa)discard;float ma=1.-smoothstep(1.-aa,1.+aa,d);vec3 N=vec3(vQ,-sqrt(max(0.,1.-min(d,1.)))),V=vec3(0.,0.,-1.);if(uM.x>.5)N.y=-N.y;
 float nv=-N.z,a=vM.x,e=vM.y,k=vM.z;vec3 c=vK.rgb,R=reflect(-V,N);float f=.05+.95*pow(1.-nv,3.2);
 if(uM.x>.5){float t=(uL>.5?.34*exp(-vY*3.):.85*exp(-vY*1.5))*ma*a;o=uL>.5?vec4(mix(vec3(1.),c,.6)*t*.5,t*.5):vec4(c*(.3+.6*e)*t,0.);return;}
 if(k>2.5){ // nuage : une boule de vapeur, mate, au bord effiloché
  float b=no(vec3(vQ*2.6+vC.xy*5.,vC.z*3.+uT*.12))*.62+no(vec3(vQ*6.5+vC.xy*9.,uT*.2))*.38,m=smoothstep(.02,.62,nv+(b-.5)*.95)*ma;vec3 M=normalize(N+vec3(b-.5,b-.4,0.)*.9);float df=.5+.5*dot(M,normalize(vec3(-.42,.80,-.42)));
  vec3 z=mix(c*vec3(.30,.36,.52),c,smoothstep(.12,.92,df))*(uL>.5?1.04:.94)+c*e*.12;m*=a;o=vec4(z*m,m);return;}
 vec2 q=gl_FragCoord.xy/uR;vec3 col;float al;
 if(k>1.5){ // membrane : une bulle, presque rien au centre
  float irise=.5+.5*sin(nv*9.+vQ.y*3.+uT*.4);vec3 cc=mix(c,mix(h1,h3,irise),.35);if(uL>.5){al=(pow(1.-nv,2.2)*.75+.06)*a;o=vec4(mix(vec3(1.),cc,.75)*al,al)*ma;return;}
  col=cc*(pow(1.-nv,2.6)*1.25+.035)*a+env(R,.06)*f*.75*a+spec(R,160.)*1.4*a+c*e*pow(nv,3.)*.4;al=clamp(pow(1.-nv,2.)*.35*a,0.,.6);o=vec4(col,al)*ma;return;}
 if(uL>.5){vec3 b=mix(vec3(1.),c,.55+.25*(1.-nv))*(.80+.20*dot(N,normalize(vec3(-.4,.8,-.45))));b+=spec(R,50.)*.8;al=min(1.,.35+a*.7);o=vec4(min(b,vec3(1.))*al,al)*ma;return;}
 if(k>.5){ // bille de verre : le fond se retourne dedans, un cœur coloré luit au centre
  vec2 of=N.xy*vec2(uC.y,uC.z)*vR*-.9/max(uC.x+vC.z,.4);vec3 bg=textureLod(uA,q+of,FL(1.5)).rgb;col=bg*.95+c*(.20+.55*pow(max(0.,dot(N,normalize(vec3(.35,-.75,-.55)))),2.)+e*pow(nv,4.)*1.1)*a+env(R,.05)*(f*1.2+.03)+spec(R,260.)*2.+c*pow(1.-nv,3.)*.8*a;al=.86*min(1.,.4+a);}
 else{ // perle pleine
  float df=max(dot(N,normalize(vec3(-.42,.78,-.46))),0.);col=c*(.10+.62*df)*a+env(R,.12)*(f*.95+.05)*(.35+.65*a)+spec(R,90.)*.9*a+c*e*(.35+.65*nv);al=min(1.,.25+a);}
 o=vec4(col*al,al)*ma;}`],
    // montagne de cristal : un cône sculpté par le bruit ; i1 = hauteur, graine, avancement ; la lumière monte jusqu'à l'avancement
    mont:[HD+CAM+`in vec2 aQ;in vec4 i0,i1,i2,i3;out vec3 vP,vD;out vec4 vK,vM;out float vY;
float h(vec2 p){return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5453);}float n(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(h(i),h(i+vec2(1,0)),f.x),mix(h(i+vec2(0,1)),h(i+vec2(1,1)),f.x),f.y);}
void main(){float r=aQ.x,a=aQ.y;vec2 p=vec2(cos(a),sin(a))*r;float s=i1.y*17.3,ar=1.-abs(n(p*3.1+s)*2.-1.),y=pow(1.-r,1.18)*(.58+.62*ar)+(n(p*8.+s)-.5)*.34*r*(1.-r)*2.;y=mix(y,1.,smoothstep(.10,0.,r));y*=smoothstep(1.,.86,r);
 vec3 w=vec3(i0.x+p.x*i0.w*(1.+.22*(n(vec2(a*1.6,s))-.5)),i0.y+max(y,0.)*i1.x,i0.z+p.y*i0.w);vY=w.y-uM.y;vD=vec3(y,i1.z,r);vK=i2;vM=i3;vP=vue(w);gl_Position=proj(vP);}`,
      HD+LUM+`uniform vec4 uC;uniform vec2 uM;in vec3 vP,vD;in vec4 vK,vM;in float vY;out vec4 o;void main(){vec3 N=normalize(cross(dFdx(vP),dFdy(vP))),V=normalize(vec3(0.,0.,-uC.x)-vP);if(dot(N,V)<0.)N=-N;float nv=max(dot(N,V),0.),lit=1.-smoothstep(vD.y-.015,vD.y+.015,vD.x),a=vM.x;vec3 c=vK.rgb,R=reflect(-V,N);float f=.05+.95*pow(1.-nv,4.),df=max(dot(N,normalize(vec3(-.45,.75,-.48))),0.),l=exp(-pow((vD.x-vD.y)/.012,2.))*step(.005,vD.y)*step(vD.y,.995);
 if(uM.x>.5){float k=uL>.5?.30*exp(-vY*3.):.9*exp(-vY*1.5);o=uL>.5?vec4(mix(vec3(1.),c,.5)*k*.5,k*.5):vec4((c*(.08+.4*lit)+l*c)*k,0.);return;}
 if(uL>.5){vec3 b=mix(mix(vec3(.93,.95,.98),c,.18),mix(vec3(1.),c,.72),lit)*(.72+.36*df)+spec(R,40.)*.4+l*.3;o=vec4(min(b,vec3(1.)),1.)*.94;return;}
 vec3 col=mix(vec3(.050,.055,.078)+c*.06,c*.46,lit)*(.10+1.25*df*df+.25*df)+env(R,.10)*(f*.8+.05)+spec(R,60.)*.6+c*l*1.6+c*lit*vM.y*.25;col+=c*pow(1.-nv,3.)*.25;o=vec4(col,1.)*.97;}`],
    // la Terre : masque des terres, jour et nuit réels, nuages, villes
    terre:[HD+CAM+`in vec2 aQ;uniform vec4 uG;out vec3 vP;void main(){vP=vec3(aQ*uG.x*1.32,0.);gl_Position=proj(vP);}`,
      HD+LUM+`uniform sampler2D uTe;uniform vec4 uC,uG;uniform vec3 uSo,uMe,uT1,uT2,uVi,uAi;in vec3 vP;out vec4 o;
float h(vec3 p){p=fract(p*vec3(.1031,.1030,.0973));p+=dot(p,p.yxz+33.33);return fract((p.x+p.y)*p.z);}float n(vec3 p){vec3 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(mix(h(i),h(i+vec3(1,0,0)),f.x),mix(h(i+vec3(0,1,0)),h(i+vec3(1,1,0)),f.x),f.y),mix(mix(h(i+vec3(0,0,1)),h(i+vec3(1,0,1)),f.x),mix(h(i+vec3(0,1,1)),h(i+vec3(1,1,1)),f.x),f.y),f.z);}
float fb(vec3 p){float s=0.,a=.5;for(int i=0;i<4;i++){s+=a*n(p);p=p*2.07+vec3(1.7,9.2,3.1);a*=.5;}return s;}
vec3 mon(vec3 d){float y=d.y*uV.z-d.z*uV.w,z=d.y*uV.w+d.z*uV.z;return vec3(d.x*uV.x+z*uV.y,y,-d.x*uV.y+z*uV.x);}
void main(){vec3 r0=vec3(0.,0.,-uC.x),rd=normalize(vP-r0);float R=uG.x,b=dot(r0,rd),c0=dot(r0,r0),hh=b*b-c0+R*R,dm=sqrt(max(0.,c0-b*b))/R;vec3 L=uSo;float A=uG.z;
 vec3 pm=normalize(mon(r0+rd*-b));float jl=smoothstep(-.35,.45,dot(pm,L));
 if(hh<0.){float g=exp(-(dm-1.)*13.)*.62+exp(-(dm-1.)*46.)*.7;vec3 c=uAi*g*(.12+.95*jl)*A;gl_FragDepth=.9999;o=uL>.5?vec4(uAi*g*.5*A,g*.5*A):vec4(c,0.);return;}
 float t=-b-sqrt(hh);vec3 q=r0+rd*t,nn=q/R,w=mon(nn);float zz=uC.x+q.z;gl_FragDepth=clamp((1.0364*zz-.5091)/zz*.5+.5,0.,1.);
 float la=asin(clamp(w.y,-1.,1.)),lo=atan(w.x,-w.z)+uG.y;vec3 g=vec3(cos(la)*sin(lo),w.y,cos(la)*cos(lo));float d1=fb(g*9.),d2=n(g*46.);vec2 uv=vec2(lo/6.28318+.5,.5-la/3.14159)+(vec2(d1,fb(g*9.+7.))-.47)*vec2(.012,.018)+(d2-.5)*.003;float m=textureLod(uTe,uv,0.).r,k=smoothstep(.42,.58,m);
 float nl=dot(w,L),jr=smoothstep(-.10,.22,nl),nv=max(-dot(nn,rd),0.);float glace=smoothstep(1.13,1.24,abs(la)+(d1-.5)*.25);
 vec3 ter=mix(uT1,uT2,smoothstep(.30,.68,d1+(.5-abs(abs(la)-.40))*.35));ter=mix(ter,vec3(.86,.91,.96),glace);vec3 mer=mix(uMe*.75,uMe*2.1,smoothstep(.06,.42,m));mer=mix(mer,vec3(.80,.87,.94),glace*.8);
 float cw=fb(g*5.5+vec3(uT*.006,0.,2.)+d1*.8),cl=smoothstep(.50,.74,cw);vec3 su=mix(mer,ter*(.75+.5*d2),k);su=mix(su,vec3(.95,.97,1.),cl*.80);
 vec3 lum=mix(vec3(1.3,.66,.32),vec3(1.16,1.12,1.06),smoothstep(0.,.30,nl))*max(nl,0.)*1.25+jr*vec3(.035,.05,.08);vec3 c=su*lum;vec3 H=normalize(L-mon(rd));c+=(1.-k)*(1.-cl)*pow(max(dot(w,H),0.),130.)*vec3(1.,.9,.75)*1.1*jr;
 float nu=1.-smoothstep(-.16,.03,nl);c+=nu*k*(1.-cl*.7)*(1.-glace)*uVi*(pow(n(g*110.),6.)*3.4+smoothstep(.56,.80,fb(g*17.))*.55)*smoothstep(.38,.62,fb(g*6.+3.));c+=nu*(su*.028+uAi*.010);
 float fr=pow(1.-nv,2.6);c=mix(c,uAi*(.10+1.05*jr),fr*.72);
 if(uL>.5){vec3 z=mix(mix(vec3(.62,.79,.95),vec3(.93,.955,.97),k),vec3(1.),cl*.7);z*=mix(vec3(.66,.72,.90),vec3(1.),jr);z+=nu*k*vec3(.10,.06,.0)*.5;c=mix(z,vec3(.80,.90,1.),fr*.6);}
 float aa=smoothstep(0.,.02,hh/(R*R));o=vec4(c,1.)*A*mix(.7,1.,aa);}`],
    // facettes libres (st.poly) : une feuille de verre mince
    face:[HD+CAM+`in vec3 aP,aN;in vec4 aK;out vec3 vN,vP;out vec4 vK;void main(){vP=aP;vN=aN;vK=aK;gl_Position=proj(aP);}`,
      HD+LUM+`uniform vec4 uC;in vec3 vN,vP;in vec4 vK;out vec4 o;void main(){vec3 N=normalize(vN),V=normalize(vec3(0.,0.,-uC.x)-vP);if(dot(N,V)<0.)N=-N;float nv=max(dot(N,V),0.);vec3 R=reflect(-V,N);float f=.04+.96*pow(1.-nv,5.);
 if(uL>.5){float a=clamp(vK.a*1.25,0.,1.);o=vec4(mix(vK.rgb,vec3(1.),.25)*a,a);return;}
 vec3 c=vK.rgb*vK.a*1.25+env(R,.16)*(f*.55+.02)*min(1.,.25+vK.a*3.);o=vec4(c,clamp(vK.a*.55,0.,.9));}`],
    trait:[HD+CAM+`in vec2 aQ;in vec4 i0,i1,i2;out vec4 vK;out float vE;flat out float vW;void main(){vec4 a=proj(i0.xyz),b=proj(i1.xyz);vec2 A=a.xy/a.w*uR,B=b.xy/b.w*uR,d=B-A;float l=max(length(d),1e-3);d/=l;float w=i0.w*.5*uK+1.2;vW=i0.w*.5*uK;
 vec4 p=mix(a,b,aQ.x);vec2 s=mix(A,B,aQ.x)+vec2(-d.y,d.x)*aQ.y*w*2.+d*(aQ.x*2.-1.)*.35;vE=aQ.y*w;vK=i2;gl_Position=vec4(s/uR*p.w,p.z-.004*p.w,p.w);}`,
      HD+`uniform float uL;in vec4 vK;in float vE;flat in float vW;out vec4 o;void main(){float a=(1.-smoothstep(max(vW-.6,0.),vW+1.,abs(vE)))*vK.a*min(1.,vW/uK*1.6);o=vec4(vK.rgb*a,uL>.5?a:a*.25);}`],
    lueur:[HD+`uniform vec2 uR;in vec2 aQ;in vec4 i0,i2;out vec2 vQ;out vec4 vK;void main(){vQ=aQ;vK=i2;gl_Position=vec4((i0.xy+aQ*i0.zw)/uR*2.-1.,0.,1.);}`,
      HD+`uniform float uL;in vec2 vQ;in vec4 vK;out vec4 o;float h(vec2 p){return fract(sin(dot(p,vec2(12.9898,78.233)))*43758.5453);}void main(){float d=length(vQ);if(d>1.)discard;float a=vK.a*(exp(-d*d*4.2)-.015)*(1.-smoothstep(.75,1.,d));a+=(h(gl_FragCoord.xy)-.5)/255.;a=max(a,0.);o=vec4(vK.rgb*a,uL>.5?a:0.);}`],
    // sol : une eau noire. Les reflets (déjà dessinés à l'envers) sont relus à travers des rides ; la lumière des objets s'étale dessus. Ambiance claire : grille fine.
    sol:[HD+CAM+`in vec2 aQ;uniform vec4 uS;out vec2 vQ;void main(){vec2 p=aQ*uS.y;vQ=p;gl_Position=proj(vue(vec3(p.x,uS.x,p.y)));}`,
      HD+`uniform sampler2D uA;uniform vec4 uS;uniform vec2 uR;uniform float uL,uOf,uT;uniform vec3 h1,h2,ink;uniform vec4 uFl[24];uniform vec4 uFc[24];uniform int uNf;in vec2 vQ;out vec4 o;
float ha(vec2 p){return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5453);}float no(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(ha(i),ha(i+vec2(1,0)),f.x),mix(ha(i+vec2(0,1)),ha(i+vec2(1,1)),f.x),f.y);}
float gr(vec2 p,float s){vec2 q=p/s,w=fwidth(q),g=abs(fract(q-.5)-.5)/max(w,1e-4);return (1.-min(min(g.x,g.y),1.))*(1.-smoothstep(.25,.7,max(w.x,w.y)));}
void main(){float d=length(vQ)/uS.y;if(d>1.)discard;float fa=pow(1.-d,1.4);
 if(uL>.5){vec2 p=vQ-vec2(0.,uOf);float g=gr(p,uS.z)*.9+gr(p,uS.z*.25)*.20;vec3 c=texelFetch(uA,ivec2(gl_FragCoord.xy),0).rgb+h1*g*uS.w*fa*2.2;float a=texelFetch(uA,ivec2(gl_FragCoord.xy),0).a+g*uS.w*fa*2.2;
  for(int i=0;i<uNf;i++){vec2 q=(vQ-uFl[i].xy)/uFl[i].zw;float z=exp(-dot(q,q)*1.7)*uFc[i].a*.35;c+=uFc[i].rgb*z;a+=z;}o=vec4(c,min(a,1.));return;}
 float r1=no(vQ*vec2(3.1,5.3)+vec2(uT*.16,uT*.24))-.5,r2=no(vQ*vec2(8.7,13.)+vec2(-uT*.34,uT*.29))-.5,on=r1*.65+r2*.35;vec2 uv=gl_FragCoord.xy/uR,of=vec2(on*.016,on*.034);
 vec3 r=textureLod(uA,uv+of,FL(1.)).rgb*.62+textureLod(uA,uv+of*1.9,FL(2.6)).rgb*.34,c=r*(.55+.45*smoothstep(1.,.55,d));
 for(int i=0;i<uNf;i++){vec2 q=(vQ+vec2(r1,r2)*.10-uFl[i].xy)/uFl[i].zw;c+=uFc[i].rgb*exp(-dot(q,q)*1.7)*uFc[i].a*(.26+.55*max(on,0.));}
 c+=mix(h1,h2,.5+on)*fa*(.012+.05*smoothstep(.10,.34,on));o=vec4(c,0.);}`],
    flou:[HD+`in vec2 aQ;out vec2 v;void main(){v=aQ*.5+.5;gl_Position=vec4(aQ,0.,1.);}`,HD+`uniform sampler2D uA;uniform vec2 uZ;uniform float uS;in vec2 v;out vec4 o;void main(){vec4 s=vec4(0.);float W=0.;for(int i=-6;i<=6;i++){float w=exp(-float(i*i)/13.);vec4 c=texture(uA,v+uZ*float(i));if(uS>0.){float l=max(c.r,max(c.g,c.b));c*=smoothstep(uS,1.05,l);}s+=c*w;W+=w;}o=s/W;}`],
    fin:[HD+`in vec2 aQ;out vec2 v;void main(){v=aQ*.5+.5;gl_Position=vec4(aQ,0.,1.);}`,HD+`uniform sampler2D uA,uB,uD;uniform float uL,uT,uFo;uniform vec2 uR;in vec2 v;out vec4 o;float h(vec2 p){return fract(sin(dot(p,vec2(12.9898,78.233)))*43758.5453);}
void main(){vec4 a=texture(uA,v);float fo=uFo>0.?smoothstep(0.,uFo,v.y)*smoothstep(0.,.05,min(v.x,1.-v.x)):1.;if(uL>.5){o=a*fo;return;}vec3 b=texture(uB,v).rgb*.60+texture(uD,v).rgb*.95,c=a.rgb+b;float l=max(c.r,max(c.g,c.b));c=l>1.?mix(c/l,vec3(1.),clamp((l-1.)*.35,0.,.6)):c;
 vec2 e=min(v,1.-v)*uR;c*=smoothstep(0.,26.*uK,min(e.x,e.y))*fo;c+=(h(v*uR+fract(uT))-.5)/255.*uK*step(.002,l);c=max(c,0.);float m=max(c.r,max(c.g,c.b));o=vec4(c,clamp(max(a.a*fo,m),0.,1.));}`]
  };
  /* ---- programmes ---- */
  const uni=(p,n)=>p.u[n]!==undefined?p.u[n]:(p.u[n]=gl.getUniformLocation(p.p,n));
  const ATT={aQ:0,aS:0,aP:0,aN:1,aK:2,i0:3,i1:4,i2:5,i3:6};
  function prep(){const t0=performance.now();pret=false;P={};F={};A.tT=null;for(const k in SH){const p=gl.createProgram(),s=[gl.VERTEX_SHADER,gl.FRAGMENT_SHADER].map((t,i)=>{const o=gl.createShader(t);gl.shaderSource(o,SH[k][i]);gl.compileShader(o);gl.attachShader(p,o);return o});for(const a in ATT)if(new RegExp('\\b'+a+'\\b').test(SH[k][0]))gl.bindAttribLocation(p,ATT[a],a);gl.linkProgram(p);P[k]={p,s,u:{}}}
    const x=gl.getExtension('KHR_parallel_shader_compile'),L=Object.entries(P),fin=()=>{if(gl.isContextLost())return;for(const[k,g]of L)if(!gl.getProgramParameter(g.p,gl.LINK_STATUS)){console.warn('scene3d',k,g.s.map(o=>gl.getShaderInfoLog(o)).join(' ')||gl.getProgramInfoLog(g.p));mort=true;return}
      formes();pret=true;cv.prepMs=performance.now()-t0;attente.splice(0).forEach(f=>f())};
    if(!x){fin();return}const voir=()=>{if(gl.isContextLost())return;L.every(([,g])=>gl.getProgramParameter(g.p,x.COMPLETION_STATUS_KHR))?fin():setTimeout(voir,16)};voir()}
  cv.addEventListener('webglcontextlost',e=>{e.preventDefault();pret=false});cv.addEventListener('webglcontextrestored',prep);
  /* ---- formes de base, une fois pour toutes ---- */
  function forme(verts,idx,nb,inst,lay){const vao=gl.createVertexArray();gl.bindVertexArray(vao);const b=gl.createBuffer();gl.bindBuffer(gl.ARRAY_BUFFER,b);gl.bufferData(gl.ARRAY_BUFFER,new Float32Array(verts),gl.STATIC_DRAW);let o=0;const pas=lay.reduce((a,x)=>a+x[1],0)*4;lay.forEach(([l,n])=>{gl.enableVertexAttribArray(l);gl.vertexAttribPointer(l,n,gl.FLOAT,false,pas,o);o+=n*4});
    let ib=null;if(idx){ib=gl.createBuffer();gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER,ib);gl.bufferData(gl.ELEMENT_ARRAY_BUFFER,new Uint16Array(idx),gl.STATIC_DRAW)}
    const vb=gl.createBuffer();const f={vao,n:idx?idx.length:nb,idx:!!idx,vb,inst,pas:inst.length*16};gl.bindVertexArray(null);return f}
  function branche(f,dec){gl.bindBuffer(gl.ARRAY_BUFFER,f.vb);f.inst.forEach((l,i)=>{gl.enableVertexAttribArray(l);gl.vertexAttribPointer(l,4,gl.FLOAT,false,f.pas,dec*f.pas+i*16);gl.vertexAttribDivisor(l,1)})}
  function formes(){
    { // boîte arrondie : cube dont les coins sont des portions de sphère
      const s=3,V=[],I=[],n=2*s+2,t=i=>i<=s?[-1,-(1-i/s)]:[1,(i-s-1)/s];
      for(const[ax,sg]of[[0,1],[0,-1],[1,1],[1,-1],[2,1],[2,-1]]){const b0=V.length/6;for(let j=0;j<n;j++)for(let i=0;i<n;i++){const[sa,ta]=t(i),[sb,tb]=t(j),a=Math.tan(ta*Math.PI/4),b=Math.tan(tb*Math.PI/4),l=Math.hypot(a,b,1),S=[0,0,0],N=[0,0,0],u=(ax+1)%3,w=(ax+2)%3;S[ax]=sg;S[u]=sa*sg;S[w]=sb;N[ax]=sg/l;N[u]=a*sg/l;N[w]=b/l;V.push(...S,...N)}
        for(let j=0;j<n-1;j++)for(let i=0;i<n-1;i++){const p=b0+j*n+i;I.push(p,p+1,p+n,p+1,p+n+1,p+n)}}
      M.boite=forme(V,I,0,[3,4,5,6],[[0,3],[1,3]])}
    { // arc : profil rectangulaire arrondi balayé le long d'un cercle, fermé aux deux bouts
      const V=[],I=[],pr=[],sg=48;for(const[sx,sy,a0]of[[1,1,0],[-1,1,90],[-1,-1,180],[1,-1,270]])for(let i=0;i<=3;i++){const a=(a0+i*30)*Math.PI/180;pr.push([sx,sy,Math.cos(a),Math.sin(a)])}
      const m=pr.length,rang=(u,z)=>{const b=V.length/6;pr.forEach(q=>V.push(u,q[0],q[1],q[2],q[3],z));return b};let av=rang(0,0);for(let k=1;k<=sg;k++){const b=rang(k/sg,0);for(let i=0;i<m;i++){const j=(i+1)%m;I.push(av+i,av+j,b+i,av+j,b+j,b+i)}av=b}
      for(const[u,z]of[[0,-1],[1,1]]){const b=rang(u,z),c=V.length/6;V.push(u,1,1,0,0,z*2);for(let i=0;i<m;i++){const j=(i+1)%m;z<0?I.push(c,b+j,b+i):I.push(c,b+i,b+j)}}
      M.arc=forme(V,I,0,[3,4,5,6],[[0,3],[1,3]])}
    { // disque polaire, sculpté dans le shader en montagne
      const V=[],I=[],nr=16,na=44;for(let i=0;i<=nr;i++)for(let j=0;j<=na;j++)V.push(Math.pow(i/nr,1.15),j/na*TAU);for(let i=0;i<nr;i++)for(let j=0;j<na;j++){const p=i*(na+1)+j;I.push(p,p+1,p+na+1,p+1,p+na+2,p+na+1)}M.mont=forme(V,I,0,[3,4,5,6],[[0,2]])}
    const Q=[-1,-1,1,-1,-1,1,1,1],T=[0,-.5,1,-.5,0,.5,1,.5];M.bille=forme(Q,null,4,[3,5,6],[[0,2]]);M.lueur=forme(Q,null,4,[3,5],[[0,2]]);M.trait=forme(T,null,4,[3,4,5],[[0,2]]);M.plein=forme(Q,null,4,[],[[0,2]]);
    const vao=gl.createVertexArray();gl.bindVertexArray(vao);const vb=gl.createBuffer();gl.bindBuffer(gl.ARRAY_BUFFER,vb);[[0,3,0],[1,3,12],[2,4,24]].forEach(([l,n,o])=>{gl.enableVertexAttribArray(l);gl.vertexAttribPointer(l,n,gl.FLOAT,false,40,o)});gl.bindVertexArray(null);M.face={vao,vb}}
  /* ---- toiles intermédiaires (2 tailles gardées au plus) ---- */
  function toiles(w,h,w0,h0){const k=w+'x'+h+'x'+w0;if(F[k]){F[k].u=performance.now();return F[k]}const L=Object.keys(F);if(L.length>1){const v=L.sort((a,b)=>F[a].u-F[b].u)[0],x=F[v];[x.ms.f,x.a.f,x.b.f,x.c.f,x.d.f,x.e.f].forEach(f=>gl.deleteFramebuffer(f));[x.ms.c,x.ms.z].forEach(r=>gl.deleteRenderbuffer(r));[x.a,x.b,x.c,x.d,x.e].forEach(t=>gl.deleteTexture(t.t));delete F[v]}
    const tx=(w,h,mip)=>{w=Math.max(2,Math.round(w));h=Math.max(2,Math.round(h));const t=gl.createTexture(),f=gl.createFramebuffer();gl.bindTexture(gl.TEXTURE_2D,t);gl.texStorage2D(gl.TEXTURE_2D,mip?GRAND?5:4:1,gl.RGBA8,w,h);gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MIN_FILTER,mip?gl.LINEAR_MIPMAP_LINEAR:gl.LINEAR);gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_S,gl.CLAMP_TO_EDGE);gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_T,gl.CLAMP_TO_EDGE);gl.bindFramebuffer(gl.FRAMEBUFFER,f);gl.framebufferTexture2D(gl.FRAMEBUFFER,gl.COLOR_ATTACHMENT0,gl.TEXTURE_2D,t,0);return{t,f,w,h}};
    const n=Math.min(w*h>4.6e6?2:4,gl.getParameter(gl.MAX_SAMPLES)),rb=(fmt)=>{const r=gl.createRenderbuffer();gl.bindRenderbuffer(gl.RENDERBUFFER,r);gl.renderbufferStorageMultisample(gl.RENDERBUFFER,n,fmt,w,h);return r},c=rb(gl.RGBA8),z=rb(gl.DEPTH24_STENCIL8),f=gl.createFramebuffer();gl.bindFramebuffer(gl.FRAMEBUFFER,f);gl.framebufferRenderbuffer(gl.FRAMEBUFFER,gl.COLOR_ATTACHMENT0,gl.RENDERBUFFER,c);gl.framebufferRenderbuffer(gl.FRAMEBUFFER,gl.DEPTH_STENCIL_ATTACHMENT,gl.RENDERBUFFER,z);
    return F[k]={u:performance.now(),ms:{f,c,z},a:tx(w,h,true),b:tx(w0/4,h0/4),c:tx(w0/4,h0/4),d:tx(w0/14,h0/14),e:tx(w0/14,h0/14)}}
  /* ---- finesse ---- pixels calculés par pixel de page. d0 : celle d'avant, et toujours celle du téléphone. Au bureau, on vise 1,6 fois l'écran (jamais plus de 6 millions de pixels),
     dans la limite de 9 ms de carte graphique par image ; on ne descend sous les pixels de l'écran que si la carte ne les tient pas, et jamais sous d0. Par crans, sans va-et-vient. */
  const CR=[1.6,1.4,1.2,1,.85,.7],QT=[];
  function finesse(st,d0){if(!GRAND)return d0;const n=performance.now(),q=st.fi||(st.fi={i:3,L:[],t:n}),e=devicePixelRatio||1,de=i=>Math.max(d0,Math.min(e*CR[i],Math.sqrt(6e6/(st.W*st.H)))),mp=i=>(de(i)*de(i)*st.W*st.H)/1e6;
    if(!CHR)return de(3);if(q.L.length>11&&n-q.t>(q.vu?2500:500)){const c=[...q.L].sort((a,b)=>a-b)[q.L.length>>2];let i=q.i;while(i<CR.length-1&&mp(i)*c>9)i++;if(i===q.i)while(i>0&&mp(i-1)*c<7)i--;if(i!==q.i){q.i=i;q.t=n;q.L=[]}else q.L.splice(0,6);q.vu=1}return de(q.i)}
  function releve(){while(QT.length&&gl.getQueryParameter(QT[0].q,gl.QUERY_RESULT_AVAILABLE)){const{q,st,mp}=QT.shift();if(!gl.getParameter(CHR.GPU_DISJOINT_EXT)&&st.fi)st.fi.L.push(gl.getQueryParameter(q,gl.QUERY_RESULT)/1e6/mp);gl.deleteQuery(q)}}
  /* ---- couleurs CSS → nombres ---- */
  const CO=new Map();function co(s){if(Array.isArray(s))return s;let v=CO.get(s);if(v)return v;const t=String(s).trim();if(t[0]==='#'){let h=t.slice(1);if(h.length===3)h=[...h].map(x=>x+x).join('');const n=parseInt(h.slice(0,6),16);v=[(n>>16&255)/255,(n>>8&255)/255,(n&255)/255,1]}else if(t.startsWith('hsl')){const[H,Sa,Lu,Al]=t.match(/[\d.]+/g).map(Number),a=Sa/100*Math.min(Lu/100,1-Lu/100),f=n=>{const k=(n+H/30)%12;return Lu/100-a*Math.max(-1,Math.min(k-3,9-k,1))};v=[f(0),f(8),f(4),Al==null?1:Al]}else{const m=t.match(/[\d.]+/g)||[255,255,255];v=[m[0]/255,m[1]/255,m[2]/255,m[3]==null?1:+m[3]]}if(CO.size>4000)CO.clear();CO.set(s,v);return v}
  /* ---- enregistrement d'une image ---- */
  let E=null;
  function debut(st){if(!pret||mort||gl.isContextLost()||!st.W)return null;E={st,O:[],T:[],L0:[],L1:[],V:[],sol:null,fl:[],v:st.vue()};return A}
  const z2=(x,y,z)=>{const v=E.v,z1=x*v.sy+z*v.cy;return-y*v.sp+z1*v.cp};
  const vu=p=>p.X!==undefined?p:(()=>{const v=E.v,s=2.6/v.D*v.k;return{X:(p.x-v.ox)/s,Y:(v.oy-p.y)/s,z:0}})();
  const flaque=(x,z,rx,rz,c,a)=>{if(E.fl.length<24&&a>.02)E.fl.push([x,z,rx,rz,c[0],c[1],c[2],a])};
  const A={
    /* prisme ou plaque arrondie ; o : lacet, r (arrondi), e (éclat 0–1), plaque, sol (hauteur du sol pour la flaque) */
    boite(cx,cy,cz,hx,hy,hz,c,a=1,o={}){if(hy<=.0005||a<=.003)return;const k=co(c);E.O.push({t:'boite',z:z2(cx,cy,cz),d:[cx,cy,cz,o.lacet||0,Math.max(hx,.002),Math.max(hy,.002),Math.max(hz,.002),o.r??Math.min(.035,Math.min(hx,hy,hz)*.6),k[0],k[1],k[2],1,a,o.e||0,o.vide?2:o.plaque?1:0,0]});if(o.vide)E.O[E.O.length-1].z-=.2;if(E.sol&&!o.vide)flaque(cx,cz,hx*1.9+.05,hz*1.9+.05,k,(.22+.5*(o.e||0))*Math.min(1,a)*Math.exp(-Math.max(0,cy-hy-E.sol.y)*4))},
    arc(R,l,y0,y1,a0,a1,c,a=1,o={}){if(a1-a0<.002||y1-y0<.001)return;const k=co(c),n=Math.max(1,Math.ceil((a1-a0)/1.9));for(let i=0;i<n;i++){const b0=a0+(a1-a0)*i/n,b1=a0+(a1-a0)*(i+1)/n,m=(b0+b1)/2;E.O.push({t:'arc',z:z2(Math.cos(m)*R,(y0+y1)/2,Math.sin(m)*R),d:[R,l,y0,y1,b0,b1,o.r??Math.min(.03,l*.6),0,k[0],k[1],k[2],1,a,o.e||0,0,0]});if(E.sol&&o.e)flaque(Math.cos(m)*R,Math.sin(m)*R,.28,.28,k,.4*o.e)}},
    /* bille ; genre 0 perle, 1 verre, 2 membrane, 3 nuage */
    bille(x,y,z,r,c,a=1,o={}){if(r<=0||a<=.003)return;const k=co(c);E.O.push({t:'bille',z:z2(x,y,z)-(o.g===2?-r*.9:0),d:[x,y,z,r,k[0],k[1],k[2],1,a,o.e||0,o.g||0,0]});if(E.sol)flaque(x,z,r*2.4,r*2.4,k,(.12+.4*(o.e||0))*a*Math.exp(-Math.max(0,y-r-E.sol.y)*3))},
    mont(x,y,z,R,h,graine,av,c,a=1,o={}){const k=co(c);if(h<.002)return;E.O.push({t:'mont',z:z2(x,y+h*.4,z),d:[x,y,z,R,h,graine,av,0,k[0],k[1],k[2],1,a,o.e||0,0,0]});if(E.sol)flaque(x,z,R*1.7,R*1.7,k,.22+.3*(o.e||0))},
    /* la Terre, centrée sur l'origine : rayon, longitude du centre (rad), soleil (repère du monde), masque des terres 180 × 90 */
    terre(R,lon0,so,masque,a=1){if(!A.tT){const t=A.tT=gl.createTexture();gl.activeTexture(gl.TEXTURE3);gl.bindTexture(gl.TEXTURE_2D,t);gl.pixelStorei(gl.UNPACK_ALIGNMENT,1);gl.texImage2D(gl.TEXTURE_2D,0,gl.R8,180,90,0,gl.RED,gl.UNSIGNED_BYTE,masque);gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MIN_FILTER,gl.LINEAR);gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_S,gl.REPEAT);gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_T,gl.CLAMP_TO_EDGE);gl.activeTexture(gl.TEXTURE0)}E.O.push({t:'terre',z:0,g:[R,lon0,a,0],so})},
    trait(p,q,c,w=1){if(!p.ok||!q.ok)return;const k=co(c);if(k[3]<=.004)return;const a=vu(p),b=vu(q);E.T.push(a.X,a.Y,a.z,w,b.X,b.Y,b.z,0,k[0],k[1],k[2],k[3])},
    lueur(x,y,r,c,a){if(!(r>0)||a<=.004)return;const k=co(c),st=E.st;(r>70?E.L0:E.L1).push(x,st.H-y,r,r,k[0],k[1],k[2],a*k[3])},
    face(pts,c){const k=co(c);if(k[3]<=.004)return;const v=pts.map(vu),a=v[0],b=v[1],d=v[v.length>3?3:2],u=[b.X-a.X,b.Y-a.Y,b.z-a.z],w=[d.X-a.X,d.Y-a.Y,d.z-a.z],n=[u[1]*w[2]-u[2]*w[1],u[2]*w[0]-u[0]*w[2],u[0]*w[1]-u[1]*w[0]],i=E.V.length/10,p=x=>E.V.push(x.X,x.Y,x.z,n[0],n[1],n[2],k[0],k[1],k[2],k[3]);
      for(let j=1;j<v.length-1;j++){p(v[0]);p(v[j]);p(v[j+1])}E.O.push({t:'face',z:v.reduce((s,x)=>s+x.z,0)/v.length,i,n:E.V.length/10-i})},
    sol(y,demi,pas,dec,a){E.sol={y,demi,pas,dec,a}},flaque(x,z,r,c,a){flaque(x,z,r,r,co(c),a)}
  };
  const st0=()=>({look:document.documentElement.dataset.look});
  const TER={chrome:{uMe:[.012,.085,.17],uT1:[.10,.17,.07],uT2:[.42,.34,.20],uVi:[1,.68,.32],uAi:[.30,.62,1]},nuit:{uMe:[.008,.07,.21],uT1:[.08,.14,.20],uT2:[.30,.36,.44],uVi:[.75,.9,1],uAi:[.25,.55,1]},
    rouge:{uMe:[.050,.016,.014],uT1:[.30,.085,.055],uT2:[.58,.25,.15],uVi:[1,.45,.22],uAi:[1,.34,.22]},givre:{uMe:[.1,.3,.5],uT1:[.8,.8,.8],uT2:[.9,.9,.9],uVi:[1,.7,.3],uAi:[.55,.78,1]}};
  /* ---- dessin ---- */
  let uS=null;
  function prog(k,mir=0){const p=P[k];gl.useProgram(p.p);const v=E.v,st=E.st,W=E.w,H=E.h,U=n=>uni(p,n),l=st.pal.light?1:0;
    if(U('uV'))gl.uniform4f(U('uV'),v.cy,v.sy,v.cp,v.sp);if(U('uC'))gl.uniform4f(U('uC'),v.D,5.2*v.k/st.W,5.2*v.k/st.H,1-2*v.oy/st.H);if(U('uM'))gl.uniform2f(U('uM'),mir,E.sol?E.sol.y:-9);if(U('uR'))gl.uniform2f(U('uR'),k==='lueur'?st.W:W,k==='lueur'?st.H:H);
    if(U('uOx'))gl.uniform1f(U('uOx'),2*v.ox/st.W-1);if(U('uL'))gl.uniform1f(U('uL'),l);if(U('uK'))gl.uniform1f(U('uK'),E.kf);if(U('uT'))gl.uniform1f(U('uT'),st.t);for(const n of['h1','h2','h3','ink'])if(U(n)){const c=co(st.pal[n]);gl.uniform3f(U(n),c[0],c[1],c[2])}if(U('uA'))gl.uniform1i(U('uA'),0);return p}
  const lot=(k,L,larg)=>{if(!L.length)return;const f=M[k];gl.bindVertexArray(f.vao);gl.bindBuffer(gl.ARRAY_BUFFER,f.vb);gl.bufferData(gl.ARRAY_BUFFER,new Float32Array(L),gl.STREAM_DRAW);branche(f,0);gl.drawArraysInstanced(gl.TRIANGLE_STRIP,0,4,L.length/larg)};
  /* les objets triés, dessinés par paquets de même forme */
  function objets(mir){const O=E.O;let i=0;while(i<O.length){const t=O[i].t;let j=i;while(j<O.length&&O[j].t===t)j++;
      if(t==='face'){if(!mir){prog('face');gl.disable(gl.CULL_FACE);gl.depthMask(false);gl.bindVertexArray(M.face.vao);for(let k=i;k<j;k++)gl.drawArrays(gl.TRIANGLES,O[k].i,O[k].n);gl.depthMask(true)}}
      else if(t==='terre'){if(!mir){const p=prog('terre'),G=O[i],T=TER[st0().look]||TER.chrome;gl.disable(gl.CULL_FACE);gl.uniform4f(uni(p,'uG'),...G.g);gl.uniform3f(uni(p,'uSo'),...G.so);for(const n in T)gl.uniform3f(uni(p,n),...T[n]);gl.activeTexture(gl.TEXTURE3);gl.bindTexture(gl.TEXTURE_2D,A.tT);gl.uniform1i(uni(p,'uTe'),3);gl.activeTexture(gl.TEXTURE0);gl.bindVertexArray(M.plein.vao);gl.drawArrays(gl.TRIANGLE_STRIP,0,4)}}
      else{prog(t,mir);const f=M[t];gl.bindVertexArray(f.vao);branche(f,E.pos[t]+(O[i].k));if(t==='bille'){gl.disable(gl.CULL_FACE);gl.drawArraysInstanced(gl.TRIANGLE_STRIP,0,4,j-i)}else if(t==='mont'){gl.disable(gl.CULL_FACE);gl.drawElementsInstanced(gl.TRIANGLES,f.n,gl.UNSIGNED_SHORT,0,j-i)}else{gl.enable(gl.CULL_FACE);gl.frontFace(gl.CW);gl.cullFace(mir?gl.FRONT:gl.BACK);gl.drawElementsInstanced(gl.TRIANGLES,f.n,gl.UNSIGNED_SHORT,0,j-i)}}
      i=j}}
  function plein(k,c,f){gl.bindFramebuffer(gl.FRAMEBUFFER,c?c.f:null);gl.viewport(0,0,c?c.w:E.w,c?c.h:E.h);const p=prog(k);f(n=>uni(p,n));gl.bindVertexArray(M.plein.vao);gl.drawArrays(gl.TRIANGLE_STRIP,0,4)}
  const tex=(n,t)=>{gl.activeTexture(gl.TEXTURE0+n);gl.bindTexture(gl.TEXTURE_2D,t)};
  function fin(st,ctx){const e=E;if(!e||e.st!==st){E=null;return false}const d0=Math.min(2,devicePixelRatio||1,Math.sqrt(2.2e6/(st.W*st.H))),d=finesse(st,d0),w=Math.max(8,Math.round(st.W*d)),h=Math.max(8,Math.round(st.H*d)),l=st.pal.light;e.w=w;e.h=h;e.kf=d/d0;
    if(cv.width<w||cv.height<h||cv.width>w*2.2||cv.height>h*2.2){cv.width=w;cv.height=h}const B=toiles(w,h,Math.round(st.W*d0),Math.round(st.H*d0));let q=null;if(CHR){releve();if(QT.length<5){q=gl.createQuery();gl.beginQuery(CHR.TIME_ELAPSED_EXT,q)}}
    e.O.sort((a,b)=>b.z-a.z);e.pos={};for(const t of['boite','arc','bille','mont']){const L=[];let n=0;for(const o of e.O)if(o.t===t){o.k=n++;for(const x of o.d)L.push(x)}e.pos[t]=0;if(n){gl.bindBuffer(gl.ARRAY_BUFFER,M[t].vb);gl.bufferData(gl.ARRAY_BUFFER,new Float32Array(L),gl.STREAM_DRAW)}}
    if(e.V.length){gl.bindBuffer(gl.ARRAY_BUFFER,M.face.vb);gl.bufferData(gl.ARRAY_BUFFER,new Float32Array(e.V),gl.STREAM_DRAW)}
    gl.bindFramebuffer(gl.FRAMEBUFFER,B.ms.f);gl.viewport(0,0,w,h);gl.clearColor(0,0,0,0);gl.stencilMask(255);gl.depthMask(true);gl.clear(gl.COLOR_BUFFER_BIT|gl.DEPTH_BUFFER_BIT|gl.STENCIL_BUFFER_BIT);gl.enable(gl.BLEND);gl.blendFunc(gl.ONE,gl.ONE_MINUS_SRC_ALPHA);tex(0,B.b.t);
    // 1. le fond : reflets, sol, grandes lueurs, traits
    if(e.sol){gl.enable(gl.DEPTH_TEST);gl.depthFunc(gl.LEQUAL);objets(1);gl.bindFramebuffer(gl.READ_FRAMEBUFFER,B.ms.f);gl.bindFramebuffer(gl.DRAW_FRAMEBUFFER,B.a.f);gl.blitFramebuffer(0,0,w,h,0,0,w,h,gl.COLOR_BUFFER_BIT,gl.NEAREST);tex(0,B.a.t);gl.generateMipmap(gl.TEXTURE_2D);gl.bindFramebuffer(gl.FRAMEBUFFER,B.ms.f);gl.clear(gl.COLOR_BUFFER_BIT|gl.DEPTH_BUFFER_BIT);gl.disable(gl.DEPTH_TEST);gl.disable(gl.CULL_FACE);const p=prog('sol'),s=e.sol;gl.uniform4f(uni(p,'uS'),s.y,s.demi,s.pas,s.a);gl.uniform1f(uni(p,'uOf'),s.dec);gl.uniform1i(uni(p,'uNf'),e.fl.length);if(e.fl.length){gl.uniform4fv(uni(p,'uFl[0]'),new Float32Array(e.fl.flatMap(f=>f.slice(0,4))));gl.uniform4fv(uni(p,'uFc[0]'),new Float32Array(e.fl.flatMap(f=>f.slice(4))))}gl.bindVertexArray(M.plein.vao);gl.drawArrays(gl.TRIANGLE_STRIP,0,4)}
    gl.disable(gl.DEPTH_TEST);gl.disable(gl.CULL_FACE);if(e.L0.length){prog('lueur');lot('lueur',e.L0,8)}if(e.T.length){prog('trait');lot('trait',e.T,12)}
    // 2. la copie que le verre va plier
    if(e.O.length){gl.bindFramebuffer(gl.READ_FRAMEBUFFER,B.ms.f);gl.bindFramebuffer(gl.DRAW_FRAMEBUFFER,B.a.f);gl.blitFramebuffer(0,0,w,h,0,0,w,h,gl.COLOR_BUFFER_BIT,gl.NEAREST);tex(0,B.a.t);gl.generateMipmap(gl.TEXTURE_2D);gl.bindFramebuffer(gl.FRAMEBUFFER,B.ms.f);
      // 3. le verre
      gl.enable(gl.DEPTH_TEST);gl.depthFunc(gl.LEQUAL);gl.enable(gl.STENCIL_TEST);gl.stencilFunc(gl.ALWAYS,1,255);gl.stencilOp(gl.KEEP,gl.KEEP,gl.REPLACE);objets(0);
      // 4. les traits qui passent devant
      gl.disable(gl.CULL_FACE);if(e.T.length){gl.stencilFunc(gl.EQUAL,1,255);gl.stencilOp(gl.KEEP,gl.KEEP,gl.KEEP);gl.depthMask(false);prog('trait');lot('trait',e.T,12);gl.depthMask(true)}gl.disable(gl.STENCIL_TEST);gl.disable(gl.DEPTH_TEST)}
    if(e.L1.length){prog('lueur');lot('lueur',e.L1,8)}
    gl.bindFramebuffer(gl.READ_FRAMEBUFFER,B.ms.f);gl.bindFramebuffer(gl.DRAW_FRAMEBUFFER,B.a.f);gl.blitFramebuffer(0,0,w,h,0,0,w,h,gl.COLOR_BUFFER_BIT,gl.NEAREST);gl.invalidateFramebuffer(gl.READ_FRAMEBUFFER,[gl.COLOR_ATTACHMENT0,gl.DEPTH_STENCIL_ATTACHMENT]);
    // 5. le halo
    gl.disable(gl.BLEND);tex(0,B.a.t);gl.generateMipmap(gl.TEXTURE_2D);
    if(!l){const fl=(c,t,x,y,s)=>{tex(0,t);plein('flou',c,U=>{gl.uniform2f(U('uZ'),x,y);gl.uniform1f(U('uS'),s)})};fl(B.b,B.a.t,1.3/B.b.w,0,.42);fl(B.c,B.b.t,0,1.3/B.b.h,0);fl(B.d,B.c.t,1.2/B.d.w,0,0);fl(B.e,B.d.t,0,1.2/B.d.h,0);tex(1,B.c.t);tex(2,B.e.t);tex(0,B.a.t)}
    plein('fin',null,U=>{gl.uniform1f(U('uFo'),st.fondu||0);gl.uniform1i(U('uB'),1);gl.uniform1i(U('uD'),2)});gl.activeTexture(gl.TEXTURE0);gl.bindVertexArray(null);
    if(q){gl.endQuery(CHR.TIME_ELAPSED_EXT);QT.push({q,st,mp:w*h/1e6})}
    ctx.drawImage(cv,0,cv.height-h,w,h,0,0,st.W,st.H);E=null;return true}
  prep();
  return{debut,fin,cv,get pret(){return pret&&!mort},quand:f=>pret?f():attente.push(f),jeter(){E=null},co}
})();
