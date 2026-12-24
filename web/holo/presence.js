/* LA PRÉSENCE : le corps de l'assistant, dans Holo. Une scène du moteur des accueils (accueil/moteur.js).
   C'est un champ : des milliers de fibres de verre suivent les lignes d'un aimant vivant, partent du cœur et y reviennent.
   Aucune forme n'est dessinée à l'avance. Un état de l'assistant = un jeu de réglages du même champ (table ETATS) ; des ressorts passent de l'un à l'autre.
   Le cœur n'est jamais montré : on ne voit que ce qu'il éclaire.
   Le son est le vrai : A.son(t) donne la force de la voix (micro ou lecture), qui voyage le long des fibres.
   Les données sont vraies aussi : une projection détache des fibres du champ et les tend jusqu'à leur valeur (A.trame). */
window.OrynScenes.presence = {
  /* r taille · e ventre des boucles · f où finit la fibre (π = elle revient au cœur) · tw torsade · lo pétales · no souffle · ri rigueur · ex élancement · gr abandon · fe deux moitiés · lu cœur · pu influx · vi vitesse · te teinte (0 ambiance, 1 ambre, 2 rouge, 3 gris) · ax inclinaison (0 = face à vous) · ro rotation */
  ETATS: {
    repos:     { r: 1.00, e: 1.75, f: 3.05, tw: .75, lo: .62, no: .08, ri: 0, ex: 1.12, gr: 0, fe: 0, lu: .75, pu: .30, vi: .16, te: 0, ax: .92, ro: .10 },
    ecoute:    { r: 1.00, e: 1.35, f: 1.95, tw: .30, lo: .34, no: .05, ri: 0, ex: .90, gr: 0, fe: 0, lu: 1.0, pu: .20, vi: -.35, te: 0, ax: .30, ro: .05 },
    pense:     { r: .92, e: 1.55, f: 3.05, tw: 5.4, lo: .85, no: .03, ri: 0, ex: 1.75, gr: 0, fe: 0, lu: 1.15, pu: 1.0, vi: .85, te: 0, ax: 1.10, ro: .55 },
    parle:     { r: .92, e: 1.55, f: 2.70, tw: .70, lo: .62, no: .06, ri: 0, ex: 1.02, gr: 0, fe: 0, lu: 1.25, pu: .45, vi: .40, te: 0, ax: .66, ro: .10 },
    cherche:   { r: 1.32, e: .75, f: 1.05, tw: 1.9, lo: .95, no: .03, ri: 0, ex: 1.05, gr: 0, fe: 0, lu: 1.2, pu: .9, vi: .9, te: 0, ax: .80, ro: .85 },
    agit:      { r: .96, e: 1.7, f: 3.05, tw: 0, lo: 0, no: 0, ri: 1, ex: 1.35, gr: 0, fe: 0, lu: 1.2, pu: 1.0, vi: .7, te: 0, ax: 1.02, ro: .30 },
    confirme:  { r: .84, e: 1.7, f: 3.05, tw: .25, lo: .35, no: .02, ri: .35, ex: 1.2, gr: 0, fe: .62, lu: 1.1, pu: .14, vi: .10, te: 1, ax: .95, ro: 0 },
    reussi:    { r: 1.18, e: 1.2, f: 2.25, tw: .40, lo: .70, no: .04, ri: 0, ex: 1.0, gr: 0, fe: 0, lu: 1.9, pu: .8, vi: .8, te: 0, ax: .50, ro: .20 },
    erreur:    { r: .92, e: 1.8, f: 2.30, tw: -.5, lo: .30, no: .16, ri: 0, ex: .80, gr: .75, fe: 0, lu: .55, pu: .10, vi: .1, te: 2, ax: 1.15, ro: .02 },
    veille:    { r: .52, e: 2.2, f: 3.05, tw: 1.6, lo: .55, no: .03, ri: 0, ex: 1.25, gr: 0, fe: 0, lu: .40, pu: .05, vi: .05, te: 0, ax: 1.10, ro: .04 },
    coupe:     { r: .80, e: 1.6, f: 2.50, tw: .1, lo: .10, no: .03, ri: 0, ex: .55, gr: 1.0, fe: 0, lu: .10, pu: 0, vi: 0, te: 3, ax: 1.25, ro: 0 },
  },
  fab(M, A) {
    const { gl, TETE, PALETTE, BRUIT, MATIERE, tex } = M, E = window.OrynScenes.presence.ETATS, CL = Object.keys(E.repos), petit = matchMedia('(max-width:760px)').matches;
    M.ms = 4; M.prof = true; M.pix = petit ? 1.7e6 : 2.1e6; M.post.halo = .16; M.post.vignette = .34; M.post.frange = .004; M.post.expo = 1;
    const NF = petit ? 1500 : 2300, NS = petit ? 46 : 58;

    /* ---- le studio que reflètent les fibres : une grande fenêtre douce, un contre-jour, l'ambiance ---- */
    const gE = M.fabEnv(`uniform vec4 uTe;
vec3 monde(vec3 d){float y=d.y;vec3 c=mix(uFd[2]*.5,uFd[1],smoothstep(-.6,.9,y));
 float k=smoothstep(.55,.95,dot(d,normalize(vec3(-.55,.70,.55))));c+=vec3(1.)*k*k*3.4;
 float l=smoothstep(.16,.02,abs(dot(d,normalize(vec3(.90,.05,.42)))))*smoothstep(-.2,.6,-d.z);c+=mix(C1,C2,.5+.5*y)*l*4.2;
 float b=smoothstep(.70,.98,dot(d,normalize(vec3(.75,-.35,-.55))));c+=mix(C3,C4,.3)*b*2.6;
 c+=iris(.1+y*.4+d.x*.15)*exp(-y*y*14.)*.45;return mix(c,vec3(dot(c,vec3(.33))),uTe.z);}`);

    const COMMUN = `
uniform vec4 uA,uB2,uC2,uD2,uTe,uVu;uniform mat3 uR;uniform float uT,uV[24],uZ;
/* la force de la voix, telle qu'elle était quand elle a quitté le cœur */
float voix(float s){float x=clamp(s,0.,1.)*22.;int i=int(x);return mix(uV[i],uV[i+1],fract(x));}`;
    const FIB = `#version 300 es
precision highp float;precision highp int;
#define PI 3.14159265
#define TAU 6.2831853
in vec2 a;in vec4 g;
uniform mat4 uM;uniform vec3 uO;uniform vec4 uL2;uniform vec4 uPj,uPb;uniform float uXc;uniform float uDo[48];
out vec4 vA,vG;out vec3 vP,vT,vC;out float vK;
${COMMUN}
/* uA : taille, ventre, fin, torsade · uB2 : pétales, souffle, rigueur, élancement · uC2 : abandon, moitiés, cœur, influx */
vec3 champ(float s,vec4 g,out float cr){
 float ri=uB2.z,u=g.x,co=g.y;/* co : la coquille, de l'intérieur vers l'extérieur */
 float ph=u*TAU*mix(1.,1.,ri);ph=mix(ph,floor(u*36.+.5)/36.*TAU,ri);co=mix(co,floor(co*5.)/4.,ri);
 float n5=cos(ph*5.+uT*.11),L=uA.x*mix(.34,1.,co)*(1.+uB2.x*.22*n5*co);
 ph+=uB2.x*.17*sin(ph*5.+uT*.11);
 float t0=.06+.05*g.z*(1.-ri),th=mix(t0,uA.z-(uA.z>3.?t0-.09:.35*g.z*(1.-ri)),s);
 float sn=sin(th),ve=voix(s*.92+.04);
 float r=L*pow(max(sn,1e-3),uA.y);
 /* la voix gonfle la boucle là où elle passe */
 r*=1.+ve*(.10+.32*co)*sn*uVu.x;
 ph+=uA.w*(s-.5)*(1.1-.5*co)+ve*.16*uVu.x*sin(s*9.+g.w*6.);
 vec3 p=vec3(r*sn*cos(ph),r*cos(th)*uB2.w*(1.+.0*co),r*sn*sin(ph));
 /* le souffle : le champ respire et ondule comme sous l'eau */
 vec3 q=p*2.1+vec3(0.,uT*.22,0.)+g.w*.35;vec3 w=vec3(sin(q.y*1.7+q.z*1.3+uT*.5),sin(q.x*1.9+uT*.37)*.6,sin(q.x*1.5+q.y*1.2-uT*.43));p+=w*uB2.y*s*(1.4-s*.6)*(.4+co*.8);
 /* l'abandon : les fibres perdent leur tenue et retombent */
 float ab=uC2.x*smoothstep(.05,1.,s);p.xz*=1.+.25*ab;p.y=mix(p.y,-.34-.20*g.z+.08*w.x,ab*.82);
 cr=sn;return p;}
/* deux moitiés qui s'écartent autour de ce qu'elles présentent */
vec3 place(vec3 p,vec4 g){vec3 q=uR*p;float c=sin(g.x*TAU)>0.?1.:-1.;if(uC2.y>.001){q.x=q.x*(1.-.35*uC2.y)+c*uC2.y*.86;q.y*=1.+.12*uC2.y;}return q;}
/* la trame : une fibre quitte le cœur, rejoint sa colonne et s'y tend jusqu'à la valeur */
vec3 trame(float s,vec4 g,float k){float n=uPj.y,i=floor(g.w*n),x=(i+.5+(g.z-.5)*(n>20.?.82:.56))/n*2.-1.,h=uDo[int(i)]*(.94+.06*g.y);vec3 b=vec3(x*uPb.x+uXc,uPb.y,uPb.z+(g.y-.5)*.10);
 float m=.52;if(s<m){float t=s/m;vec3 c1=vec3(x*uPb.x*.25+uXc,-.35,.1),c2=vec3(x*uPb.x+uXc,uPb.y-.34*(1.-t*.0),uPb.z);float o=1.-t;return c1*3.*o*o*t+c2*3.*o*t*t+b*t*t*t;}
 return b+vec3(0.,(s-m)/(1.-m)*max(h,.004)*uPb.w,0.);}
void main(){float s=a.x,cr,c2;vec4 G=g;
 vec3 p=place(champ(s,G,cr),G),p2=place(champ(s+.012,G,c2),G);p*=uL2.w;p2*=uL2.w;p+=uL2.xyz;p2+=uL2.xyz;
 float pj=0.;if(uPj.x>.001&&fract(g.w*7.31+g.z*3.7)<uPj.z){float d=g.y*.35;pj=smoothstep(d,d+.65,uPj.x);vec3 t1=trame(s,G,0.),t2=trame(min(s+.012,1.),G,0.);if(s>.985)t2=t1+vec3(0.,.012,0.);p=mix(p,t1+uL2.xyz*(1.-smoothstep(0.,.5,s)),pj);p2=mix(p2,t2+uL2.xyz*(1.-smoothstep(0.,.5,s+.012)),pj);}
 vec3 T=normalize(p2-p+vec3(1e-5,0.,0.)),V=normalize(uO-p),S=normalize(cross(T,V));
 float z=max(dot(uO-p,vec3(0.,0.,1.)),.2),px=uZ*z;/* un pixel, à cette distance */
 float ep=mix(.0030,.0052,g.z)*(1.-.45*s)*(1.+pj*.25);float vrai=ep;ep=max(ep,px*.62);vK=min(1.,vrai/ep);
 p+=S*a.y*ep;vA=vec4(s,a.y,cr,pj);vG=g;vP=p;vT=T;vC=S;gl_Position=uM*vec4(p,1.);}`;
    const FFS = TETE + PALETTE + MATIERE + COMMUN + `
in vec4 vA,vG;in vec3 vP,vT,vC;in float vK;out vec4 o;uniform vec3 uO;uniform vec4 uL2,uPj;
void main(){float s=vA.x,co=vG.y;vec3 V=normalize(uO-vP),T=normalize(vT),S=normalize(vC),F=normalize(cross(S,T));if(dot(F,V)<0.)F=-F;
 float x=clamp(vA.y,-1.,1.);vec3 N=normalize(S*x+F*sqrt(max(1.-x*x,0.)));
 vec3 q=(vP-uL2.xyz)/uL2.w;float d=length(q),pj=vA.w;vec3 lc=-q/max(d,1e-3);
 /* ce que la fibre voit du studio ; les coquilles intérieures sont dans l'ombre des autres */
 float nv=max(dot(N,V),0.),om=mix(.16,1.,smoothstep(.15,.95,co))*mix(.35,1.,smoothstep(.05,.55,d));om=mix(om,1.,pj);
 /* le volume : la face tournée vers la fenêtre est claire, l'autre s'enfonce */
 vec3 l1=normalize(vec3(-.55,.70,.55)),ou=q/max(d,1e-3);float vo=mix(.10,1.,smoothstep(-.55,.85,dot(ou,l1)+.25*ou.z));vo=mix(vo,1.,pj);om*=vo;
 vec3 fi=mix(vec3(1.),iris(vG.x+co*.16+s*.22+uT*.008),mix(uMa.x,.55,.35)*(1.-uTe.z)*(.42+.55*pow(1.-nv,1.5)));
 vec3 c=env(reflect(-V,N),.22)*(.05+.95*fres(nv,.05))*fi*om*.85;
 /* éclat soyeux : la lumière glisse le long de la fibre */
 float tl=dot(T,l1),tv=dot(T,V),sp=max(sqrt(max(1.-tl*tl,0.))*sqrt(max(1.-tv*tv,0.))-tl*tv,0.);c+=fi*(pow(sp,150.)*1.25+pow(sp,18.)*.11)*om;
 /* le cœur éclaire par dedans : la lumière traverse le verre vers nous */
 float at=uC2.z*exp(-d*4.6)*1.5,dv=sqrt(max(1.-pow(dot(T,lc),2.),0.)),tr=pow(max(dot(-V,lc)*.5+.5,0.),3.);
 vec3 cc=mix(mix(vec3(1.),C4,.30),C1,.12);cc=mix(cc,vec3(1.,.62,.20),uTe.x);cc=mix(cc,vec3(1.,.16,.13),uTe.y);cc=mix(cc,vec3(.6),uTe.z);
 c+=cc*at*dv*(.25+1.5*tr)*(1.-.75*pj);
 /* la fibre conduit : lueur propre près du cœur, influx, et la voix */
 vec3 te=iris(vG.x+co*.10+.02*uT*.3);te=mix(te,vec3(1.,.58,.16),uTe.x);te=mix(te,vec3(1.,.13,.10),uTe.y);te=mix(te,vec3(.5),uTe.z);
 float ga=exp(-s*15.)*(1.-pj);c+=mix(cc,te,.35)*ga*uC2.z*.8;
 float vi=uD2.x,f=fract(s*.9-uD2.y+vG.w*13.7),pu=exp(-pow(f-.5,2.)*900.)*step(fract(vG.w*57.3+vG.z*9.1),uC2.w*.55);c+=te*pu*(2.6+3.*uC2.z)*mix(1.,.35,pj);
 float ve=voix(s*.92+.04)*uVu.x;c+=mix(te,vec3(1.),.25)*ve*ve*(.10+.55*co*co)*smoothstep(0.,.25,vA.z);
 /* bout libre : la section de la fibre s'allume */
 float li=1.-smoothstep(2.7,3.0,uA.z);c+=mix(te,vec3(1.),.45)*smoothstep(.965,1.,s)*li*(1.6+2.2*uC2.z+4.*ve)*(1.-pj);
 /* la trame : la valeur se lit dans la partie dressée */
 if(pj>.01){float h=smoothstep(.50,.56,s),y=sat((s-.52)/.48),cx=(floor(vG.w*uPj.y)+.5)/uPj.y;vec3 tc=iris(uPj.w+cx*.62);float br2=.35+.65*fract(vG.z*7.7+vG.y*3.1);
  vec3 b=c*.55*h+mix(tc,vec3(1.),.10)*h*br2*(.10+.42*y*y+.9*pow(y,14.))+mix(tc,vec3(1.),.65)*smoothstep(.975,1.,s)*2.1;c=mix(c,b*(.35+.65*sqrt(max(1.-x*x,0.)))+(te*.05+c*.30)*(1.-h)*mix(1.,.40,smoothstep(.04,.26,s)),pj);}
 /* l'air : ce qui est loin se fond dans le noir */
 float br=smoothstep(-1.35,.95,vP.z-uL2.z);c*=mix(.16,1.,mix(br,1.,pj*.8));
 c*=vK*uD2.z;o=vec4(min(c,vec3(30.)),1.);}`;
    const gF = M.prog(FIB, FFS, ['a', 'g']);

    /* ---- le fond : l'obscurité de l'ambiance, et la lumière que le cœur jette dans l'air ---- */
    const gB = M.prog(null, TETE + PALETTE + BRUIT + COMMUN + `in vec2 v;out vec4 o;uniform vec4 uCo;uniform vec2 uRa;
void main(){vec2 p=(v*2.-1.)*uRa,q=p-uCo.xy;float d=length(q),w=br2(p*1.6+vec2(uT*.02,0.))*.6+br2(p*3.7-vec2(0.,uT*.03))*.4;
 vec3 c=mix(uFd[2],uFd[1],smoothstep(1.4,-1.2,p.y+.35*w))*.34;c+=uFd[0]*.22*exp(-d*d*.9);
 vec3 te=mix(C2,C1,smoothstep(-.8,.8,q.x+.5*q.y+w-.5));te=mix(te,vec3(1.,.52,.14),uTe.x);te=mix(te,vec3(1.,.10,.08),uTe.y);te=mix(te,vec3(.45),uTe.z);
 c+=te*uC2.z*uCo.w*(.040*exp(-d*2.4)+.045*exp(-d*d*6.))*(.6+.8*w)*(1.+uV[2]*1.2*uVu.x);
 o=vec4(c*uD2.z,1.);}`);
    /* ---- la poussière : elle suit le champ, et ne se voit que dans la lumière du cœur ---- */
    const gP = M.prog(`#version 300 es
precision highp float;precision highp int;
#define TAU 6.2831853
in vec4 g;uniform mat4 uM;uniform vec4 uL2;uniform vec2 uPx;out float vI;out vec3 vN;${COMMUN}
void main(){float L=uA.x*(1.05+.95*g.y),s=fract(g.z+uT*(.008+.012*g.w)*(uA.x<.6?.3:1.)),th=.2+2.75*s,sn=sin(th),r=L*sn*sn,ph=g.x*TAU+uA.w*.3*(s-.5)+uT*.02;
 vec3 p=uR*vec3(r*sn*cos(ph),r*cos(th),r*sn*sin(ph));p*=uL2.w;p+=uL2.xyz;gl_Position=uM*vec4(p,1.);float d=length(p-uL2.xyz);vI=uC2.z*(.9/(1.+d*d*5.))*smoothstep(0.,.1,s)*smoothstep(1.,.9,s)*(.4+.6*sin(uT*(.6+g.w)+g.x*40.)*.5+.3);gl_PointSize=uPx.x*(1.+2.2*g.w*g.w)/gl_Position.w;vN=vec3(g.x,g.y,g.w);}`,
      TETE + PALETTE + COMMUN + `in float vI;in vec3 vN;out vec4 o;void main(){float r=length(gl_PointCoord*2.-1.);vec3 te=mix(vec3(1.),iris(vN.x*.5+vN.y*.4),.55);te=mix(te,vec3(1.,.6,.2),uTe.x);te=mix(te,vec3(1.,.2,.15),uTe.y);o=vec4(te*vI*exp(-r*r*3.5)*step(r,1.)*uD2.z,0.);}`, ['g']);
    /* ---- la lumière dans l'air : des rais partent du cœur et passent entre les fibres ---- */
    const gR = M.prog(null, TETE + PALETTE + BRUIT + COMMUN + `in vec2 v;out vec4 o;uniform sampler2D x;uniform vec4 uCo;uniform vec2 uCv;
void main(){vec2 d=(uCv-v);float j=ign(gl_FragCoord.xy+fract(uT*3.)*37.);vec3 c=vec3(0.);float w=1.,t=0.;for(int i=0;i<28;i++){vec2 q=v+d*(float(i)+j)/28.*.80;c+=min(max(texture(x,q).rgb-.10,0.),vec3(1.4))*w;t+=w;w*=.955;}c/=t;
 float r=length(d*uCo.xy);o=vec4(c*uCo.z*exp(-r*r*2.6),0.);}`);

    /* ---- géométrie : une fibre = un ruban ; g = place autour de l'axe, coquille, hasard, hasard ---- */
    const vaF = gl.createVertexArray(), bA = gl.createBuffer(), bG = gl.createBuffer(), vaP = gl.createVertexArray(), bP = gl.createBuffer(), NP = petit ? 260 : 420;
    let gr = 7; const al = () => (gr = (gr * 16807) % 2147483647) / 2147483647;
    gl.bindVertexArray(vaF); { const v = new Float32Array((NS + 1) * 4); for (let i = 0; i <= NS; i++) v.set([i / NS, -1, i / NS, 1], i * 4); gl.bindBuffer(gl.ARRAY_BUFFER, bA); gl.bufferData(gl.ARRAY_BUFFER, v, gl.STATIC_DRAW); gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);
      const f = new Float32Array(NF * 4); for (let i = 0; i < NF; i++) f.set([(i * .61803398875) % 1, Math.pow((i + .5) / NF, .62), al(), al()], i * 4); gl.bindBuffer(gl.ARRAY_BUFFER, bG); gl.bufferData(gl.ARRAY_BUFFER, f, gl.STATIC_DRAW); gl.enableVertexAttribArray(1); gl.vertexAttribPointer(1, 4, gl.FLOAT, false, 0, 0); gl.vertexAttribDivisor(1, 1); }
    gl.bindVertexArray(vaP); { const f = new Float32Array(NP * 4); for (let i = 0; i < f.length; i++) f[i] = al(); gl.bindBuffer(gl.ARRAY_BUFFER, bP); gl.bufferData(gl.ARRAY_BUFFER, f, gl.STATIC_DRAW); gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0, 4, gl.FLOAT, false, 0, 0); }
    gl.bindVertexArray(null);

    /* ---- ce qui vit : un ressort par réglage ---- */
    const RAIDE = { r: 7, f: 6, e: 6, tw: 4.2, ax: 4.6, lu: 9, fe: 8, gr: 3.2, te: 9 }, S = {}; for (const k of CL) S[k] = new Ressort(E.repos[k], RAIDE[k] || 6, k === 'r' || k === 'f' ? .62 : .9);
    const T3 = [new Ressort(0, 8, 1), new Ressort(0, 8, 1), new Ressort(0, 8, 1)], V = new Float32Array(24), DO = new Float32Array(48), DOc = new Float32Array(48), pj = new Ressort(0, 5.2, .95), ex = new Ressort(1, 7, .8), ey = new Ressort(0, 6, .9);
    let etat = 'repos', tour = 0, flux = 0, lac = 0, tan = 0, dl = 0, dt2 = 0, vl = 0, vt = 0, rx = 0, ry = 0, acc = 0, nc = 7, tp = 0;
    const reg = (x, y) => { rx = x; ry = y; };
    function va(k) { if (!E[k]) return; etat = k; for (const c of CL) S[c].va(E[k][c]); [1, 2, 3].forEach((n, i) => T3[i].va(E[k].te === n ? 1 : 0)); M.reveille(1200); }
    /* place à l'écran : centre (0 à 1, depuis le haut) et taille, données par la page */
    const cam = { fov: 3.1, d: 4.6 }; let mvp = Mat.id(), base = [1, 0, 0, 0, 1, 0, 0, 0, 1], cx = 0, cy = 0;
    const X = { duree: 2.4, progs: [gF, gB, gP, gR],
      env(u) { gl.uniform4f(u.uTe, T3[0].x, T3[1].x, T3[2].x, 0); }, envCle: () => A.cle + (T3[2].x > .5 ? 'g' : ''),
      va, reg, get etat() { return etat; },
      /* projection : L = valeurs de 0 à 1 ; teinte = décalage de couleur */
      trame(L, o = {}) { if (!L?.length) { pj.va(0); M.reveille(1500); return; } nc = Math.min(48, L.length); for (let i = 0; i < 48; i++) DOc[i] = Math.max(0, Math.min(1, L[i] || 0)); if (pj.x < .05) DO.set(DOc); tp = o.teinte || 0; pj.va(1); M.reveille(2500); },
      get projette() { return pj.b > .5; },
      /* où se trouve, à l'écran, un point de la trame : c'est là que la page pose ses textes */
      ou(c, h) { const [bx, by, bz, bh] = X.cadreT, q = Mat.pt(mvp, ((c + .5) / nc * 2 - 1) * bx + (X.xc || 0), by + h * bh, bz); return [(q[0] / q[3] * .5 + .5) * M.W, (.5 - q[1] / q[3] * .5) * M.H]; }, cadreT: [1, -1, .2, .5],
      bouge: () => Math.abs(vl) + Math.abs(vt) > .02 || pj.bouge || S.r.bouge || S.tw.bouge || S.ax.bouge || etat !== 'repos' && etat !== 'veille' && etat !== 'coupe',
      appui() { vl = vt = 0; }, glisse(dx, dy, dt, G) { lac += dx * .0085; tan += dy * .0065; vl = G.vx * .0085; vt = G.vy * .0065; }, touche(G) { A.touche?.(G); }, survol(G) { reg(G.x, G.y); },
      pince(k) { ex.x *= Math.max(.8, Math.min(1.25, k)); },
      avant(dt) {
        for (const k of CL) S[k].pas(dt); T3.forEach(r => r.pas(dt)); pj.pas(dt); ex.pas(dt); for (let i = 0; i < 48; i++) DO[i] += (DOc[i] - DO[i]) * Math.min(1, dt * 7);
        tour += S.ro.x * dt; flux += S.vi.x * dt; if (!M.g.bas) { lac += vl * dt; tan += vt * dt; const f = Math.exp(-dt * 2.2); vl *= f; vt *= f; const r = Math.exp(-dt * (Math.abs(vl) + Math.abs(vt) < .3 ? .9 : .1)); lac *= r; tan *= r; }
        /* la voix quitte le cœur et file le long des fibres : 24 pas de 14 ms */
        const n = A.son ? A.son() : 0; acc += dt; while (acc > .014) { acc -= .014; for (let i = 23; i > 0; i--) V[i] = V[i - 1]; V[0] += (n - V[0]) * .6; }
      },
      dessine() {
        const W = M.w, H = M.h, as = W / H, P = A.place || { x: .5, y: .45, t: .4 }, en = M.lisse(M.ent, 0, 1), f = cam.fov, D = cam.d;
        /* la caméra ne bouge pas ; le champ, lui, se tourne vers vous */
        const pr = Mat.persp(f, as, .1, 30); mvp = Mat.mul(pr, Mat.tr(0, 0, -D)); const hh = D / f, hw = hh * as; cx = (P.x * 2 - 1) * hw; cy = (1 - P.y * 2) * hh; const ta = P.t * 2 * hh * (.72 + .28 * en) * ex.x;
        const re = 1 - S.ax.x / 1.6, B = Mat.suite(Mat.rx(Math.PI / 2 - S.ax.x + tan + ry * -.10 * re), Mat.rz(Math.sin(M.t * .13) * .10 - rx * .12), Mat.ry(tour + lac + (1 - en) * 1.6)); base = [B[0], B[1], B[2], B[4], B[5], B[6], B[8], B[9], B[10]];
        const com = u => { gl.uniform4f(u.uA, S.r.x * (.35 + .65 * en), S.e.x, S.f.x, S.tw.x); gl.uniform4f(u.uB2, S.lo.x, S.no.x, Math.max(0, Math.min(1, S.ri.x)), S.ex.x); gl.uniform4f(u.uC2, S.gr.x, S.fe.x, S.lu.x * (1 + V[0] * .35), Math.max(0, S.pu.x)); gl.uniform4f(u.uD2, S.vi.x, flux, en, 0); gl.uniform4f(u.uTe, T3[0].x, T3[1].x, T3[2].x, 0); gl.uniform4f(u.uVu, 1, 0, 0, 0); if (u.uT) gl.uniform1f(u.uT, M.t); if (u.uV) gl.uniform1fv(u.uV, V); if (u.uR) gl.uniformMatrix3fv(u.uR, false, base); if (u.uL2) gl.uniform4f(u.uL2, cx, cy, 0, ta); if (u.uM) gl.uniformMatrix4fv(u.uM, false, mvp); if (u.uO) gl.uniform3f(u.uO, 0, 0, D); if (u.uZ) gl.uniform1f(u.uZ, 2 / (f * H)); };
        M.vise(M.scene, 1); gl.clearColor(0, 0, 0, 1); gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT); gl.depthMask(false);
        { const u = M.sers(gB); com(u); gl.uniform2f(u.uRa, as, 1); gl.uniform4f(u.uCo, cx / hh, cy / hh, 0, ta / hh / .9); gl.bindVertexArray(M.tri); gl.drawArrays(gl.TRIANGLES, 0, 3); }
        gl.depthMask(true); gl.enable(gl.DEPTH_TEST); gl.depthFunc(gl.LEQUAL);
        { const u = M.sers(gF), q = P.trame || { x: .8, y: .8, h: .2 }; com(u); X.cadreT = [q.x * hw, (1 - q.y * 2) * hh, .25, q.h * 2 * hh]; gl.uniform4f(u.uPj, Math.max(0, pj.x), nc, .30, tp); gl.uniform4f(u.uPb, ...X.cadreT); X.xc = (q.c || 0) * hw; if (u.uXc) gl.uniform1f(u.uXc, X.xc); gl.uniform1fv(u.uDo, DO); gl.bindVertexArray(vaF); gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, (NS + 1) * 2, Math.round(NF * (M.q < .8 ? .7 : 1))); }
        gl.depthMask(false); gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE);
        { const u = M.sers(gP); com(u); gl.uniform2f(u.uPx, M.h * .010, 0); gl.bindVertexArray(vaP); gl.drawArrays(gl.POINTS, 0, NP); }
        gl.disable(gl.BLEND); gl.disable(gl.DEPTH_TEST); gl.depthMask(true); gl.bindVertexArray(null);
      },
      /* les rais se calculent sur l'image finie, à un quart de sa taille, puis s'ajoutent */
      apres() { const w = Math.max(2, M.w >> 2), h = Math.max(2, M.h >> 2); if (!X.r1 || X.r1.w !== w || X.r1.h !== h) { M.libere(X.r1); X.r1 = M.cible(w, h); } const hh = cam.d / cam.fov, hw = hh * M.w / M.h, cv = [cx / hw * .5 + .5, cy / hh * .5 + .5], P2 = Math.max(.2, (A.place?.t || .4) * hh * 2);
        M.plein(gR, X.r1, u => { tex(0, M.D[1]?.T[0] && M.compte > 2 ? M.D[1].T[0] : M.scene.T[0], u.x); if (u.uT) gl.uniform1f(u.uT, M.t); gl.uniform2f(u.uCv, cv[0], cv[1]); gl.uniform4f(u.uCo, hw / P2, hh / P2, .50 * Math.min(1.6, S.lu.x), 0); });
        gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE); M.plein(gA, M.scene, u => tex(0, X.r1.T[0], u.x)); gl.disable(gl.BLEND); },
      libere() { M.libere(X.r1); gl.deleteVertexArray(vaF); gl.deleteVertexArray(vaP); [bA, bG, bP].forEach(b => gl.deleteBuffer(b)); },
    };
    const gA = M.prog(null, TETE + `in vec2 v;out vec4 o;uniform sampler2D x;void main(){o=vec4(texture(x,v).rgb,0.);}`); X.progs.push(gA);
    if (A.etat) va(A.etat); return X;
  },
};
