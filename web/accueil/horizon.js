/* HORIZON : l'heure est au centre d'un trou noir, la journée tourne autour.
   Les rayons sont vraiment courbés : on résout une fois l'équation de la lumière près d'un trou noir (u″ = −u + 3/2·u², u = rayon de l'horizon / distance),
   on range le résultat dans une table, et chaque pixel y lit où son rayon coupe le disque, jusqu'à trois fois. C'est pour cela que l'on voit l'arrière du disque passer au-dessus.
   Le disque est le cadran : 24 heures sur un tour, l'instant affiché est devant, et l'heure opposée apparaît au-dessus du trou, renvoyée par la gravité. */
window.OrynScenes.horizon = {
  fab(M, A) {
    const { gl, TETE, PALETTE, BRUIT, MATIERE, tex } = M, T = window.OrynAtelier(M, A), CH = T.chiffres('Michroma', 400), bc = 2.598076;
    M.post.vignette = .34; M.post.halo = .10; M.pix = 1.35e6;

    /* ---- la table des rayons : 512 paramètres d'impact × 512 angles ---- */
    const NB = 512, NP = 512, PM = 3.2 * Math.PI;
    const table = M.memoire?.trou || (() => { const u = new Float32Array(NB * NP * 1), f = new Float32Array(NB);
      for (let j = 0; j < NB; j++) { const s = (j + .5) / NB * 2 - 1, b = bc * (1 + (s > 0 ? 7 * s ** 3 : s ** 3 * .9999)); let x = 0, v = 1 / b, h = PM / (NP - 1) / 6, fuite = 0; const g = x => -x + 1.5 * x * x;
        for (let i = 0; i < NP; i++) { u[j * NP + i] = fuite ? Math.max(-1, -(i * h * 6 - fuite) / b) : Math.min(x, 1.6); if (!fuite && x < 1.6) for (let k = 0; k < 6; k++) { const a1 = g(x), v2 = v + a1 * h / 2, a2 = g(x + v * h / 2), v3 = v + a2 * h / 2, a3 = g(x + v2 * h / 2), v4 = v + a3 * h, a4 = g(x + v3 * h), xa = x; x += h * (v + 2 * v2 + 2 * v3 + v4) / 6; v += h * (a1 + 2 * a2 + 2 * a3 + a4) / 6; if (x < 0 && (i || k)) { fuite = (i * 6 + k) * h + h * xa / (xa - x); break; } if (x > 1.6) break; } }
        f[j] = fuite || 0; } return (M.memoire ||= {}).trou = { u, f }; })();
    const flot = (w, h, fi, ty, d, lin) => { const t = gl.createTexture(); gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, t); gl.texImage2D(gl.TEXTURE_2D, 0, fi, w, h, 0, gl.RED, ty, d); M.params(gl.TEXTURE_2D, [...M.BORD, [gl.TEXTURE_MIN_FILTER, lin ? gl.LINEAR : gl.NEAREST], [gl.TEXTURE_MAG_FILTER, lin ? gl.LINEAR : gl.NEAREST]]); return t; };
    const tU = flot(NP, NB, gl.R16F, gl.FLOAT, table.u, true), tF = flot(NB, 1, gl.R32F, gl.FLOAT, table.f, false);

    /* ---- la matière du disque : filaments étirés par la rotation (sans raccord sur un tour) ---- */
    const gaz = M.peinte(2048, 512, TETE + BRUIT + `in vec2 v;out vec4 o;
float f(vec3 p){float s=0.,a=.5;for(int i=0;i<5;i++){s+=a*br(p);p=p*2.03+7.1;a*=.5;}return s;}
void main(){float a=v.x*TAU,r=v.y;vec3 c=vec3(cos(a),sin(a),0.);float w=f(vec3(c.xy*1.6,r*3.)+3.),w2=f(vec3(c.xy*3.1,r*7.)+11.);
 float fil=f(vec3(c.xy*(2.2+w*.6),r*26.+w*7.));float fin=f(vec3(c.xy*5.,r*88.+w*20.+w2*9.));float nu=f(vec3(c.xy*7.,r*10.+w2*4.));
 float k=smoothstep(.30,.74,fil);o=vec4(k,smoothstep(.25,.80,fin),smoothstep(.30,.72,nu),smoothstep(.42,.70,w*.55+fil*.45));}`);
    const neb = M.peinte(512, 512, TETE + BRUIT + `in vec2 v;out vec4 o;
float f(vec3 p){float s=0.,a=.5;for(int i=0;i<6;i++){s+=a*br(p);p=p*2.07+5.3;a*=.5;}return s;}
void main(){vec2 q=v*2.-1.;vec3 d=vec3(q,1.-abs(q.x)-abs(q.y));if(d.z<0.)d.xy=(1.-abs(d.yx))*vec2(d.x>=0.?1.:-1.,d.y>=0.?1.:-1.);d=normalize(d);
 float a=f(d*2.3+1.),b=f(d*4.1+a*2.2+9.),c=f(d*9.+b*3.);float bande=exp(-pow(dot(d,normalize(vec3(.55,.75,.2)))*2.6+(a-.5)*1.6,2.));
 o=vec4(smoothstep(.42,.80,b)*(.35+.65*bande),smoothstep(.45,.75,c)*bande,smoothstep(.40,.72,a),bande);}`);
    /* les heures gravées sur l'anneau, étirées pour être lues en perspective rasante */
    const HE = M.toile(3072, 128, { k: gl.RED }); { const x = HE.x; x.fillStyle = '#000'; x.fillRect(0, 0, 3072, 128); x.fillStyle = '#fff'; x.font = '400 44px Michroma'; x.textAlign = 'center'; x.textBaseline = 'middle'; for (let i = 0; i < 24; i++) { x.save(); x.translate(i * 128 + 64, 66); x.scale(1, 2.3); x.fillText(String(i).padStart(2, '0'), 0, 0); x.restore(); } HE.envoie(); }

    /* ---- le monde autour : ce que reflètent les lunes, les chiffres et les menus ---- */
    const gE = M.fabEnv(`uniform vec4 uJo;
vec3 monde(vec3 d){vec3 s=uAst.xyz;float y=d.y;vec3 c=mix(uFd[1],uFd[0],smoothstep(-.7,.6,y))*1.2;
 float a=atan(d.x,d.z)/TAU;c+=mix(vec3(1.),rampe(fract(a+.62)),.62)*exp(-pow(y*7.5,2.))*(1.5+uJo.x);c+=rampe(.35+.3*sin(a*TAU))*exp(-pow(y*2.2,2.))*.16;
 /* deux grandes sources douces, comme dans un studio photo : une nappe blanche en haut, une lame colorée à droite */
 vec3 k=normalize(vec3(-.55,.75,.62));float n=smoothstep(.80,.93,dot(d,k));c+=vec3(1.)*n*(2.1+1.4*uJo.x);
 float l=smoothstep(.10,.03,abs(dot(d,normalize(vec3(.86,-.10,-.50)))))*smoothstep(.1,.5,dot(d,normalize(vec3(.4,.2,.9))));c+=iris(.12+y*.35)*l*1.3;
 c+=mix(vec3(1.),C4,uJo.y*.8)*uAst.w*(60.*smoothstep(.996,.9995,dot(d,s))+1.2*pow(max(dot(d,s),0.),24.));return c;}`);

    /* ---- l'image ---- */
    const g = M.prog(null, TETE + PALETTE + BRUIT + MATIERE + T.CHIF + `in vec2 v;out vec4 o;
uniform sampler2D uU,uF1,uGa,uNe,uHe;uniform mat3 uB;uniform vec4 uC,uH,uJo,uEt,uLu[6],uDo,uOn,uTx,uNb,uNa,uMo;uniform vec4 uEv[8];uniform vec2 uR;uniform float uT,uIg;
/* uC centre, échelle (pixels par rayon), distance · uH heure, phase du gaz 1 et 2, mélange · uJo jour, crépuscule, nuages, pluie · uEt étoile : x, y, force, taille · uLu lunes : x, y, rayon, appui */
const float BC=2.598076;
float rangB(float b){float x=b/BC-1.;return x>0.?.5+.5*pow(min(x/7.,1.),.33333):.5-.5*pow(min(-x,1.),.33333);}
float finB(float s){float x=s*512.-.5;int i=int(floor(x));float f=x-float(i);float a=texelFetch(uF1,ivec2(clamp(i,0,511),0),0).r,b=texelFetch(uF1,ivec2(clamp(i+1,0,511),0),0).r;return a==0.?b:mix(a,b,f);}
vec3 etoiles(vec3 d,float px){vec3 c=vec3(0.);for(int k=0;k<2;k++){float e=k==0?70.:150.;vec3 p=d*e,i=floor(p),h=ha33(i+float(k)*37.);if(h.z<(k==0?.90:.93))continue;vec3 s=normalize((i+.3+.4*ha33(i+5.))/e);float r=length(d-s)/px,m=(h.z-(k==0?.90:.93))*11.;c+=mix(vec3(1.),mix(C1,C4,h.x),.45)*exp(-r*r*(k==0?.55:1.3))*(k==0?2.6:1.1)*m*(.75+.25*sin(uT*(.6+h.y*2.)+h.x*40.));}return c;}
vec2 oct(vec3 d){d/=abs(d.x)+abs(d.y)+abs(d.z);vec2 q=d.z>=0.?d.xy:(1.-abs(d.yx))*vec2(d.x>=0.?1.:-1.,d.y>=0.?1.:-1.);return q*.5+.5;}
vec3 ciel(vec3 d,float px){vec4 n=textureLod(uNe,oct(d),0.);float j=uJo.x,cr=uJo.y;vec3 c=uFd[2]*.55+uFd[1]*.35;
 c+=mix(C2,C1,n.y)*n.x*(.055+.10*j+.05*uJo.z)+C3*n.y*n.z*.05+mix(C3,C4,.6)*n.x*n.z*cr*.16;c+=uFd[0]*n.w*(.5+1.2*j);c*=.55+.9*n.z;return c+etoiles(d,px)*(1.-.55*j)*(.4+.6*n.w+.3);}
/* le gaz : deux instants du même écoulement, fondus l'un dans l'autre ; l'intérieur tourne plus vite que l'extérieur */
vec4 matiere(float a,float r){float om=1.5*pow(r*.45,-1.5),y=sqrt(sat((r-1.7)/5.2)),x=a/TAU;vec4 p=texture(uGa,vec2(x-om*uH.y*.16+log(r)*.13,y)),q=texture(uGa,vec2(x-om*uH.z*.16+log(r)*.13+.37,y));return mix(p,q,uH.w);}
vec4 disque(vec3 P,vec3 e,float px,float ordre,bool grave){float r=length(P.xz);vec4 S=vec4(0.);float a=atan(P.x,P.z);
 /* le gaz */
 float bord=smoothstep(1.75,2.25,r)*(1.-smoothstep(3.6,6.1,r));
 if(bord>0.){vec4 m=matiere(a,r);float sl=max(abs(e.y),.10);vec3 t=normalize(vec3(P.z,0.,-P.x));float be=sqrt(.5/max(r-1.,.6))*.80,gg=sqrt(1.-be*be)/(1.-be*dot(t,-e));
  float x=(r-1.75)/4.3,chaud=pow(2.25/r,2.4);float k=.05+1.5*m.r*m.r*(.45+.75*m.g)+.26*m.g*m.b;k*=1.-.80*m.a*smoothstep(.10,.45,x);float gz=pow(gg,2.7);
  vec3 co=rampe(clamp(1.02-x*1.05+(gg-1.)*.42,0.,1.));co=mix(co,co*co*1.5+co*.06,.6);float bl=smoothstep(.45,1.15,chaud*gg*(.72+.45*m.g));co=mix(co,vec3(1.,.985,.97),bl*.94);
  float I=k*(pow(chaud,1.5)*3.6+.40)*gz*(.72+.62*uJo.x)*uMa.z;I*=smoothstep(uIg,uIg-.35,x);S.rgb=co*I*bord;S.a=sat(bord*(.10+1.15*m.r*m.r+.35*m.b*m.r)*(.36+.22/sl)*smoothstep(uIg,uIg-.2,x));}
 /* l'anneau des heures */
 float w=px/max(abs(e.y),.12),wa=px/r,h=fract((uH.x+a*3.8197186)/24.)*24.;
 if(grave&&r>5.9&&r<8.2){float vi=smoothstep(uIg-.15,uIg-.5,.95),li=0.,ff=1./(1.+ordre*1.5);
  li+=smoothstep(w*1.3,0.,abs(r-6.32))*.55+smoothstep(w*1.3,0.,abs(r-6.78))*.35;
  float q=abs(fract(h*4.+.5)-.5)/4.*.2617994,hr=abs(fract(h+.5)-.5)*.2617994;li+=smoothstep(wa*1.2,0.,q)*step(6.32,r)*step(r,6.50)*.55+smoothstep(wa*1.5,0.,hr)*step(6.32,r)*step(r,6.78)*1.3;
  float he=floor(h+.5),dx=(h-he)*1.0;if(r>6.9&&r<7.95&&abs(dx)<.34&&ordre<.5){li+=textureGrad(uHe,vec2((mod(he,24.)+.5+dx*1.25)/24.,1.-(r-6.9)/1.05),vec2(wa*3.82*1.25/24.*.6,0.),vec2(0.,w/1.05*.6)).r*1.25;}
  /* les rendez-vous : des segments de lumière dans la gorge de l'anneau */
  vec3 ev=vec3(0.);float ea=0.;for(int i=0;i<8;i++){vec4 z=uEv[i];if(z.w<=0.)continue;float da=mod(a-z.x+PI,TAU)-PI,l=smoothstep(wa*1.5,-wa*1.5,abs(da)-z.y)*smoothstep(w,-w,abs(r-6.55)-.15);float hal=exp(-max(abs(da)-z.y,0.)*9.)*exp(-abs(r-6.55)*2.6);vec3 cc=mix(iris(z.z),vec3(1.),.30);ev+=cc*(l*3.6+hal*.42)*z.w;ea=max(ea,l*z.w);}
  float de=.55+.45*smoothstep(-.4,.9,cos(a));S.rgb=S.rgb*(1.-ea)+(vec3(li)*mix(vec3(1.),C1*.5+.6,.25)*.85*de+ev)*vi*ff;S.a=max(S.a,max(ea*.9,li*.5)*vi*ff);}
 return S;}
/* tout ce que voit un rayon qui part du point q de l'écran (en rayons de trou noir) */
vec3 trou(vec2 q,float px,float fin){float b=max(length(q),1e-3);vec3 er=uB[2],et=normalize(uB[0]*q.x+uB[1]*q.y);float D=uC.w;b=b*D/sqrt(D*D+b*b);float s=rangB(b),p0=asin(min(b/D,1.)),pc=mod(atan(-er.y,et.y),PI);vec3 c=vec3(0.);float T=1.;
 float pf=b>BC?finB(s):99.;
 for(int k=0;k<3;k++){float f=pc+float(k)*PI,fi=f+p0;if(fi>pf-.004||fi>10.)break;float u=textureLod(uU,vec2((fi/10.0530965*511.+.5)/512.,s),0.).r;if(u>=1.)break;if(u<.09)continue;
  float u2=textureLod(uU,vec2(((fi+.03)/10.0530965*511.+.5)/512.,s),0.).r;vec3 P=(er*cos(f)+et*sin(f))/u,P2=(er*cos(f+.03)+et*sin(f+.03))/max(u2,.03),e=normalize(P2-P);float gp=px*(k==0?1.:k==1?1.4:6.);
  /* une épaisseur : trois nappes traversées, décalées le long du rayon */
  float sl=max(abs(e.y),.16);int n=k==0&&fin>.5?3:1;vec4 S=vec4(0.);for(int j=0;j<n;j++){float z=n==1?0.:(float(j)-1.)*.085;vec4 m=disque(P+e*z/sl,e,gp,float(k),n==1||j==1);if(n>1&&length(P.xz)<6.2){m.rgb/=3.;m.a=1.-pow(1.-min(m.a,.995),1./3.);}S.rgb+=m.rgb*(1.-S.a);S.a+=m.a*(1.-S.a);}
  c+=S.rgb*T;T*=1.-S.a;if(T<.01)break;}
 if(b>BC&&T>.01){float df=pf-PI,y=df-p0;vec3 d=normalize(-er*cos(y)-et*sin(y));c+=ciel(d,px/D*1.1)*T;
  /* l'étoile compagne, juste derrière : alignée, elle devient un anneau */
  if(uEt.z>0.&&cos(y)>.25){vec2 z=normalize(q)*(b-6.2*tan(y));float r=length(z-uEt.xy)/uEt.w,mag=sat(1.6-abs(y)*.4);vec3 ce=mix(vec3(1.),C4,uJo.y*.55);c+=ce*(20.*smoothstep(1.,.72,r)+.9*exp(-max(r-1.,0.)*2.2)+.10*exp(-max(r-1.,0.)*.6))*uEt.z*mag*T;}}
 /* l'anneau de photons : le bord où la lumière tourne en rond */
 c+=mix(vec3(1.),rampe(.55+.45*sin(atan(q.y,q.x)+uT*.05)),.45)*exp(-abs(b-BC*1.012)/max(px*.9,.018))*(.65+.6*uJo.x)*T*smoothstep(0.,.3,uIg);
 return c;}
void main(){vec2 P=v*uR,p=P-uC.xy;
 /* le doigt et les ondes plissent l'espace */
 if(uDo.z>.002){vec2 k=P-uDo.xy;float r2=dot(k,k);p-=k*uDo.z*.85*exp(-r2/2600.)*1.2;}
 if(uOn.z>.002){vec2 k=P-uOn.xy;float r=length(k),w=r-uOn.w;p+=k/max(r,1.)*sin(w*.085)*exp(-w*w/2600.)*uOn.z*11.;}
 vec3 c;float px=1./uC.z,lu=0.;vec2 q=p/uC.z;vec3 pose=vec3(0.);float F=0.;vec3 n=vec3(0.,0.,1.);float bo=0.,R=1.;vec2 lq=vec2(0.);
 for(int i=0;i<6;i++){vec4 l=uLu[i];vec2 k=P-l.xy;float r=length(k)/l.z;if(r<1.04){lu=smoothstep(1.+1.2/l.z,1.-1.2/l.z,r);lq=k/l.z;R=l.z;n=vec3(lq,sqrt(max(1.-r*r,0.)));bo=r;break;}}
 if(lu>0.){/* une bille de verre : le rayon entre, traverse, ressort retourné */
  float r=min(bo,.999);vec3 I=vec3(0.,0.,-1.),N=normalize(vec3(lq,sqrt(1.-r*r)));vec3 t=refract(I,N,1./1.46);float L=-2.*dot(t,N);vec3 X=N+t*L,s=refract(t,-X,1.46);if(dot(s,s)<.1)s=reflect(t,-X);
  vec2 q2=(P+X.xy*R*.0-uC.xy)/uC.z+s.xy/max(-s.z,.12)*uC.w*.46;vec3 a=trou(q2,px*3.,0.);vec3 V=vec3(0.,0.,1.),W=uB*reflect(-V,N);F=fres(N.z,.045);
  float dis=smoothstep(.55,1.,r);a=a*mix(vec3(1.),iris(atan(lq.y,lq.x)/TAU+.2)*1.7,dis*.45*uMa.x)*.95+uFd[0]*.35;a*=1.-.66*smoothstep(.85,.25,r);
  vec3 rf=env(W,.04)*F*1.15+env(uB*refract(I,N,1./1.46),.5)*.05;float an=pow(sat(1.-N.z),5.);a+=rf+mix(vec3(1.),iris(lq.x*.3+lq.y*.2+.2),.7)*an*.22;
  /* caustique : la lumière rassemblée au fond de la bille */
  a+=mix(vec3(1.),C4,.25)*exp(-dot(lq-vec2(.28,-.62),lq-vec2(.28,-.62))*16.)*.35*(.5+uJo.x);
  c=a;if(lu<1.)c=mix(trou(q,px,0.),a,lu);}
 else{c=trou(q,px,1.);for(int i=0;i<6;i++){vec4 l=uLu[i];float r=length(P-l.xy)/l.z;c*=1.-.35*exp(-max(r-1.,0.)*5.);}}
 /* la perle : maintenant */
 {vec2 k=P-uMo.xy;float r=length(k)/uMo.z;if(r<5.){float z=smoothstep(1.+1./uMo.z,1.-1./uMo.z,r);vec3 N=vec3(k/uMo.z,sqrt(max(1.-r*r,0.)));vec3 pe=vec3(.92)*(.55+.75*sat(N.y*.55+N.z*.6))+env(uB*reflect(vec3(0.,0.,-1.),N),.15)*.25;c=mix(c,pe*1.5,z)+vec3(1.)*exp(-r*1.15)*.40*(1.-z);}}
 /* l'heure : quatre chiffres de chrome, à l'intérieur de l'ombre */
 if(uTx.w>.01){vec2 k=(P-uTx.xy)/uTx.z;if(abs(k.y)<.75&&abs(k.x)<3.2){vec2 e=vec2(.012,0.);float d=9.;vec2 G=vec2(0.);float w=1./uTx.z;
  for(int i=0;i<4;i++){float x=k.x-(float(i)-1.5)*1.17-(i<2?-.20:.20);if(abs(x)<.62){vec2 z=vec2(x,k.y);float a=uNb[i],b=uNa[i],m=uMo.w;d=chiffre(z,a);G=vec2(chiffre(z+e.xy,a),chiffre(z+e.yx,a))-d;if(a!=b&&m<1.){float d2=chiffre(z,b);vec2 G2=vec2(chiffre(z+e.xy,b),chiffre(z+e.yx,b))-d2;float mm=m*m*(3.-2.*m);d=mix(d2,d,mm)+.05*sin(mm*PI);G=mix(G2,G,mm);}}}
  {vec2 z=vec2(k.x,abs(k.y)-.20);float r=length(max(abs(z)-.028,0.))-.030;if(r<d){d=r;vec2 s=sign(z)*max(abs(z)-.028,0.);G=normalize(s+1e-4)*.012;}}
  float al=smoothstep(w*.75,-w*.75,d);if(al>0.){float pr=smoothstep(0.,.052,-d);vec3 N=normalize(vec3(G/.012*(1.-pr)*1.15+vec2(k.x*.05,k.y*.20),1.));vec3 V=vec3(0.,0.,1.),W=uB*reflect(-V,N);
   float y=k.y+.5+k.x*.06;vec3 ch=mix(vec3(.93,.92,.96),vec3(.50,.47,.62),smoothstep(.62,.42,y)*smoothstep(.20,.42,y));ch=mix(ch,vec3(1.),smoothstep(.60,1.,y));ch=mix(ch,mix(vec3(1.),C2*.5+.55,.55),smoothstep(.22,0.,y));
   vec3 m=ch*.80+env(W,.06)*.55*(1.-.55*pr);m+=env(W,.0)*fres(N.z,.05)*(1.-pr)*1.2;c=mix(c,m*uMa.z,al*uTx.w);}
}}
 o=vec4(max(c,0.),1.);}`);

    /* ---- mise en place ---- */
    const L = { x: 0, y: 0, s: 44, moon: [] }, ouv = new Ressort(0, 6.5, 1), inc = new Ressort(.285, 9, .9), zoom = new Ressort(1, 9, .9), roul = -.235, press = Array.from({ length: 6 }, () => new Ressort(0, 16, .6));
    let ch = [0, 0, 0, 0], av = [0, 0, 0, 0], mor = 1, cleT = '', onde = 0, ox = 0, oy = 0, fT = 0, doigt = new Ressort(0, 12, .8), dX = 0, dY = 0, choix = null, B = [1, 0, 0, 0, 1, 0, 0, 0, 1], perle = [0, 0], tir = 0;
    function placer() { const z = A.zone(), W = M.W, H = M.H, mob = A.mob; L.s = mob ? Math.min(W * .1135, z.h * .094) : Math.min(H * .079, W * .055); L.x = mob ? W / 2 : z.x + z.w / 2; L.pl = A.immersif ? .93 : 1; L.y = H - (z.y + z.h * (mob ? A.immersif ? .47 : .435 : A.immersif ? .48 : .46)); }
    /* base de la caméra dans le repère du disque (y = axe du disque, z = vers nous), avec le roulis du logo */
    function base(el, ro) { const ce = Math.cos(el), se = Math.sin(el), c = Math.cos(ro), s = Math.sin(ro), ar = [0, se, ce], h = [0, ce, -se], d = [1, 0, 0]; return [...d.map((x, i) => x * c + h[i] * s), ...h.map((x, i) => x * c - d[i] * s), ...ar]; }
    const projette = (P, s) => { const d = (i) => P[0] * B[i] + P[1] * B[i + 1] + P[2] * B[i + 2], k = 30 / (30 - d(6)); return [d(0) * k * s, d(3) * k * s]; };
    const etoile = () => { const q = ((A.h % 24) + 24) % 24, f = (q - A.lever) / (A.coucher - A.lever), t = Math.max(-.12, Math.min(1.12, f)) * Math.PI; const l = A.LIS(f, -.10, .0) * (1 - A.LIS(f, 1., 1.10)); return [-Math.sin(2 * t) * 1.5 - Math.cos(t) * .10 + Math.sin(t) * .75, Math.sin(t) * 4.9, l * (.55 + .45 * A.crep(q)), .34]; };
    const X = { progs: [g, gaz.g, neb.g], duree: 3, pret: () => gaz.fais() & neb.fais(), taille: placer,
      envCle: () => (A.h * 6 | 0) + A.cle, env(u) { const e = etoile(), v = Mat.n([e[0] * .2, .4 + e[1] * .1, .75]); gl.uniform4f(u.uAst, ...v, e[2]); gl.uniform4f(u.uJo, A.jour(A.h), A.crep(A.h), 0, 0); },
      libere() { for (const t of [tU, tF]) gl.deleteTexture(t); gaz.libere(); neb.libere(); HE.libere(); },
      ambiance() {}, menus() { placer(); },
      glisse(dx, dy) { A.tire(-dx / (L.s * zoom.x * 1.35)); tir += Math.abs(dx); inc.pose(Math.max(.10, Math.min(1.0, inc.x + dy * .0032))); if (tir > 26) { tir = 0; } }, lache(g) { A.lance(-g.vx / (L.s * zoom.x * 1.35)); doigt.va(0); inc.va(.285); zoom.va(1); },
      appui(g) { dX = g.X; dY = M.H - g.Y; doigt.va(1); }, pince(k) { zoom.pose(Math.max(.55, Math.min(2.4, zoom.x * k))); }, molette(x, y, c) { if (c) { zoom.pose(Math.max(.55, Math.min(2.4, zoom.x * Math.exp(-y * .004)))); setTimeout(() => zoom.va(1), 900); } else A.tire((Math.abs(x) > Math.abs(y) ? x : y) / 90); },
      /* toucher un rendez-vous sur l'anneau y emmène ; ailleurs, l'espace ondule */
      touche(g) { const x = g.X, y = M.H - g.Y, s = L.s * zoom.x; let best = null, bd = 34; for (const e of A.autour(12, 12)) { const a = ((e.a + e.b) / 2 - A.h) * .2618, q = projette([Math.sin(a) * 6.55, 0, Math.cos(a) * 6.55], s), d = Math.hypot(L.x + q[0] - x, L.y + q[1] - y); if (d < bd) { bd = d; best = e; } } if (best) { A.aller(A.dec + best.a - A.h + .02); A.son('choisit'); } ox = x; oy = y; onde = .001; A.son('onde'); },
      bouge: () => ouv.bouge || inc.bouge || zoom.bouge || doigt.bouge || mor < 1 || onde > 0, ouvre(i) { ouv.va(i === null && !A.page ? 0 : 1); if (i !== null) choix = i; },
      avant(dt) { ouv.pas(dt); inc.pas(dt); zoom.pas(dt); doigt.pas(dt); fT += dt; if (onde > 0) { onde += dt; if (onde > 1.6) onde = 0; } if (M.g.bas) { dX = M.g.X; dY = M.H - M.g.Y; }
        const t = A.txt(); if (t !== cleT) { if (cleT && !A.tenu && !A.elan && !A.calme) { av = ch; mor = 0; } else { av = T.quatre(t); mor = 1; } ch = T.quatre(t); cleT = t; } if (mor < 1) mor = Math.min(1, mor + dt / .55); if (A.tenu || A.elan) mor = 1; },
      dessine() { const e = M.ent, en = A.LIS(e, 0, 1), o = ouv.x, W = M.W, H = M.H, mob = A.mob, resp = A.calme ? 0 : Math.sin(M.t * .21) * .010; B = base(inc.x + resp + (1 - en) * .5 + o * .10, roul + (A.calme ? 0 : Math.sin(M.t * .13) * .008)); M.base = B;
        /* ouvrir un module, c'est passer l'horizon : l'anneau de photons s'élargit jusqu'à border la page */
        const s = L.s * zoom.x * (.42 + .58 * (1 - (1 - en) ** 3)) * (1 + o * (mob ? 1.15 : .9)), x = L.x + (mob ? 0 : -W * .12) * o, y = L.y + o * (mob ? H * .10 : 0), et = etoile(), j = A.jour(A.h), cr = A.crep(A.h);
        M.lumiere = [et[0] * .3 - .35 * (1 - et[2]), .8, .5];
        const u = (M.vise(M.scene), M.sers(g)); tex(0, tU, u.uU); tex(1, tF, u.uF1); tex(2, gaz.t, u.uGa); tex(3, neb.t, u.uNe); tex(4, HE.t, u.uHe); tex(5, CH.t, u.uCh);
        gl.uniformMatrix3fv(u.uB, false, B); gl.uniform4f(u.uC, x, y, s, 30); gl.uniform2f(u.uR, W, H); const cy = 16, f1 = fT / cy % 1, f2 = (f1 + .5) % 1; gl.uniform4f(u.uH, ((A.h % 24) + 24) % 24, f1 * cy, f2 * cy, Math.abs(f1 * 2 - 1)); gl.uniform4f(u.uJo, j, cr, A.nua(A.h), A.plu(A.h)); gl.uniform4f(u.uEt, ...et); gl.uniform1f(u.uT, M.t); gl.uniform1f(u.uIg, e < 1 ? A.LIS(e, .12, .95) * 1.7 : 1.7);
        /* les lunes : un collier devant le disque, qui se resserre quand on ouvre */
        const rm = mob ? Math.min(28, W * .0715) : 42, lu = [], NM = A.MODS.length; L.rm = rm; for (let i = 0; i < 6; i++) { const a = (i - (NM - 1) / 2) / 2.5 * (mob ? .80 : .92), ea = i < NM ? A.LIS(e, .45 + i * .05, .8 + i * .04) : 0, Rx = mob ? W * .575 : L.s * 7.4, Ry = Math.min(L.s * (mob ? 4.75 : 4.5), L.y - (M.H - A.zone().y - A.zone().h) - rm - (mob ? 34 : 56)), px = L.x + Math.sin(a) * Rx, py = L.y - Math.cos(a) * Ry + Math.sin(a) * Rx * (mob ? .10 : .12) + (A.calme ? 0 : Math.sin(M.t * .5 + i * 1.7) * 1.6), p = press[i]; p.pas(M.dt); const k = Math.max(0, ea * (1 - o)) * (1 + .10 * p.x); L.moon[i] = [px, py, rm * k, i < NM ? ea * (1 - o) : 0]; lu.push(px + (x - L.x) * .0, py - (1 - ea) * 60, Math.max(.01, rm * k), p.x); } if (A.immersif) for (let i = 0; i < 6; i++) lu[i * 4 + 2] = .01; gl.uniform4fv(u.uLu, lu);
        gl.uniform4f(u.uDo, dX, dY, doigt.x * (M.g.bas && !M.g.bouge ? .7 : .45), 0); const on = onde > 0 ? 1 - onde / 1.6 : 0; gl.uniform4f(u.uOn, ox, oy, on * on, onde * 330);
        const th = L.s * .94 * zoom.x * L.pl; gl.uniform4f(u.uTx, L.x, L.y + L.s * zoom.x * .72, th, A.LIS(e, .5, .85) * Math.max(0, 1 - o * 1.6)); gl.uniform4f(u.uNb, ...ch); gl.uniform4f(u.uNa, ...av);
        perle = projette([0, 0, 6.55], s); gl.uniform4f(u.uMo, x + perle[0], y + perle[1], (mob ? 6.2 : 8.5) * Math.max(.01, A.LIS(e, .6, .9)), mor);
        const E = [], h = A.h; for (const v of A.autour(11.5, 11.5)) { if (E.length >= 32) break; const a = (Math.max(v.a, h - 11.9) - h) * .2618, b = (Math.min(v.b, h + 11.9) - h) * .2618; E.push((a + b) / 2, (b - a) / 2, .08 + v.i % 4 * .22, v.b <= h ? .35 : v.a <= h ? 1.5 : 1); } while (E.length < 32) E.push(0); gl.uniform4fv(u.uEv, E);
        gl.bindVertexArray(M.tri); gl.drawArrays(gl.TRIANGLES, 0, 3); },
      apresDom() { L.moon.forEach((m, i) => A.place(i, m[0], M.H - m[1], L.rm, m[3])); } };
    placer(); return X;
  } };
