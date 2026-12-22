/* MONOLITHES — une mer noire, une stèle de verre qui porte l'heure, le vrai soleil du jour derrière elle.
   Les rendez-vous sont des stèles posées dans la profondeur : avancer dans la journée, c'est avancer sur l'eau.
   À l'ouverture, la stèle sort de l'eau et les modules émergent un par un. */
OrynScenes.push({ id: 'monolithes', nom: 'Monolithes', h3d: true, rang: true, geste: 'Touche une stèle au loin pour y aller', fab(M, A) {
  const { gl, TETE, BRUIT, STUDIO, tex } = M, N = 6, NE = 5, NB = 1 + NE + N, F = 1.6, HC = .92, Z0 = 6;
  const g = M.prog(null, TETE + BRUIT + STUDIO + `
#define NB ${NB}
#define F 1.6
in vec2 v;out vec4 o;uniform vec2 uC;uniform int uAA;uniform float uK,uT,uJ,uCr,uPl,uNu,uN,uAv;uniform vec3 uS,uL,uO;uniform vec2 uCam;uniform vec4 uB[NB],uD[NB];uniform vec4 uRe;uniform float uH,uLo;uniform sampler2D uTx;
float fbm(vec2 p,int n){float a=.5,s=0.;for(int i=0;i<n;i++){s+=a*br2(p);p=mat2(1.6,1.2,-1.2,1.6)*p;a*=.5;}return s;}
vec3 cSol(){return mix(vec3(1.,.93,.82),vec3(1.,.46,.14),clamp(1.-uS.y*2.6,0.,1.));}
vec3 lueur(vec3 d,out vec3 h,out vec3 z){float y=max(d.y,0.),a=max(dot(d,uS),0.),so=smoothstep(-.10,.05,uS.y);
 h=mix(vec3(.016,.026,.062),vec3(.082,.150,.232),uJ);z=mix(vec3(.004,.007,.021),vec3(.007,.036,.112),uJ);
 vec3 c=mix(h,z,1.-exp(-y*4.2));c*=mix(vec3(1.),vec3(.74,1.,1.42),uJ*clamp(.6-uNu*6.,0.,1.));float ver=.35+.65*pow(a,1.5);
 c+=uCr*ver*(C4*.62*exp(-y*11.)+vec3(1.,.16,.26)*.24*exp(-abs(y-.13)*8.)+C2*.17*exp(-abs(y-.34)*5.));
 c+=so*cSol()*(.30*pow(a,30.)+.022*pow(a,4.)*uJ)*(1.-.75*uPl);return c;}
vec3 ciel(vec3 d,int n){float y=max(d.y,0.),a=max(dot(d,uS),0.),l=max(dot(d,uL),0.),so=smoothstep(-.10,.05,uS.y);vec3 h,z,c=lueur(d,h,z);
 float nu=1.-max(uJ,uCr*.7);
 if(nu>.01){vec2 q=d.xy/max(.25,abs(d.z))*62.;vec2 i=floor(q);float e=ha2(i);if(e>.972)c+=nu*(1.-uPl)*vec3(.85,.92,1.)*(e-.972)*46.*smoothstep(.34,.0,length(fract(q)-.5-.3*(vec2(ha2(i+3.),ha2(i+9.))-.5)))*smoothstep(.02,.25,y)*(.6+.4*sin(uT*2.+e*900.));
  float w=d.x/max(.3,-d.z)*2.2,r=br2(vec2(w*1.6+uT*.03,uT*.05)),b=y-.20-.20*r;float cu=exp(-abs(b)*(b>0.?5.:20.))*(.35+.65*br2(vec2(w*13.+uT*.25,uT*.10)));c+=nu*(1.-uPl)*mix(C1,C2,smoothstep(-.02,.30,b))*cu*.34;}
 // nuages : un plafond qui prend la lumière par en dessous
 vec2 p=d.xz/(y+.14);p+=vec2(uT*.012,-uAv*.10);float f=fbm(p*.62,n)+uNu,de=smoothstep(.46,.86,f)*smoothstep(.0,.10,y);float f2=fbm(p*.62-uS.xz*.16,n);
 vec3 lu=mix(h*.42+z*.6,mix(cSol()*1.15,vec3(1.,.32,.36),.45*uCr),clamp((.16+pow(a,mix(16.,7.,uCr))*.8)*so*(uJ*.40+uCr*.85),0.,1.));lu*=.55+1.5*clamp(f-f2+.18,0.,1.);lu+=nu*vec3(.12,.16,.26)*pow(l,6.);c=mix(c,lu,de*mix(.80,.96,uPl));
 c=mix(c,h*.55*(.7+.3*uJ),uPl*.45*exp(-y*5.));
 c+=so*cSol()*(smoothstep(.99925,.99962,a)*34.+pow(a,900.)*2.4)*(1.-uPl*.9)*(1.-de*.55);
 float dl=dot(d,uL);if(dl>.999){float m=smoothstep(.99955,.99967,dl);c+=uN*m*vec3(.86,.92,1.)*(1.5+1.2*br(d*70.))*(1.-de*.8);}c+=uN*vec3(.35,.45,.7)*(pow(l,260.)*.7+pow(l,18.)*.07);
 return c;}
bool bo(vec3 ro,vec3 rd,vec4 b,vec4 e,inout float t,inout vec3 n){vec3 c=vec3(b.xy,b.z),m=1./rd,q=m*(ro-c),k=abs(m)*e.xyz,t1=-q-k,t2=-q+k;float a=max(max(t1.x,t1.y),t1.z),z=min(min(t2.x,t2.y),t2.z);if(a>z||z<0.||a<.001||a>t)return false;t=a;n=-sign(rd)*step(t1.yzx,t1.xyz)*step(t1.zxy,t1.xyz);return true;}
vec3 stele(vec3 p,vec3 n,int i,bool fin){vec4 b=uB[i],e=uD[i];vec3 l=p-b.xyz;
 vec3 c=vec3(.0035,.004,.007);if(n.z>.5){c+=(mix(vec3(.02,.028,.05),vec3(.09,.115,.16),uJ)+C4*uCr*.05)*(.10+.16*smoothstep(-1.,1.,l.y/e.y))*(1.+.8*smoothstep(.3,-.4,l.x/e.x+l.y/e.y*.5));}
 // liseré : la lumière court sur l'arête
 vec3 a=e.xyz-abs(l);float ar=n.z>.5?min(a.x,a.y):n.y>.5?min(a.x,a.z):min(a.z,a.y);float dist=length(p-uO),w=.0035*dist/3.+.004;
 vec3 co=i==0?iris(.02+.55*(l.y/e.y*.5+.5)+.10*l.x+uT*.015):i<=${NE}?(e.w>.5?C1*1.4:e.w<0.?vec3(.16,.17,.22):C2*1.5+.1):iris(.02+float(i-${NE + 1})*.128);
 float fo=i==0?1.:i<=${NE}?.9:.55+1.9*e.w;c+=co*(smoothstep(w,0.,ar)*1.7+exp(-ar*(i==0?16.:26.))*.13)*fo;
 if(i==0&&n.z>.5){vec2 u=vec2(l.x/e.x*.5+.5,(l.y-e.y)/(e.x*2.)+1.);if(u.y>0.&&u.y<1.&&u.x>0.&&u.x<1.){float t=textureLod(uTx,u,uLo).a;t*=uH;c=mix(c,mix(vec3(1.05),iris(.02+u.y*.5)*1.6,.12)*.98,t);if(fin)c+=iris(.02+u.y*.55)*textureLod(uTx,u,5.).a*.05*uH;}}
 if(i>${NE}&&n.z>.5)c+=co*(.03+.10*e.w)*(1.-.5*length(l.xy/e.xy));
 return c;}
/* Un rayon : la première chose rencontrée (stèle, mer, ciel) ; la mer renvoie le rayon une fois. Le ciel et la stèle ne sont écrits qu'une fois : le programme se prépare cinq fois plus vite. */
vec3 vois(vec2 s){vec3 rd=normalize(vec3(s,-F));float cy=cos(uCam.x),sy=sin(uCam.x);rd.xz=mat2(cy,-sy,sy,cy)*rd.xz;vec3 ro=uO,n=vec3(0.),h,z;float t=1e4;int id=-1;for(int i=0;i<NB;i++)if(bo(ro,rd,uB[i],uD[i],t,n))id=i;
 float tw=rd.y<-.0005?-ro.y/rd.y:1e5;vec3 hz=lueur(normalize(vec3(rd.x,.012,rd.z)),h,z);bool mer=!(id>=0&&t<tw)&&rd.y<-.0005,vu=!mer&&id>=0;float f=1.;int nn=5;vec3 P=ro+rd*t,D=rd;
 if(mer){vec3 p=ro+rd*tw;vec2 q=p.xz+vec2(0.,-uAv*1.6);float A0=mix(.018,.040,uPl)/(1.+tw*.05);vec2 g1=vec2(br2(q*vec2(1.3,3.1)+vec2(uT*.35,uT*.5))-.5,br2(q*vec2(1.1,2.7)+vec2(9.-uT*.3,uT*.6))-.5),g2=vec2(br2(q*vec2(4.,9.)-uT*.9)-.5,br2(q*vec2(4.,9.)+uT*.8+5.)-.5);vec2 on=(g1*1.6+g2*.8)*A0*3.2;
  if(uPl>.02){vec2 w=q*2.6,j=floor(w);for(int k=0;k<4;k++){vec2 c=j+vec2(k&1,k>>1);float a=ha2(c+floor(uT*1.7+ha2(c)*9.)),f=fract(uT*1.7+ha2(c)*9.);vec2 dd=w-c-vec2(ha2(c+3.),ha2(c+7.))*.8;float l=length(dd),m=(l-f*1.2);on+=dd/max(l,.01)*uPl*.10*sin(m*26.)*exp(-abs(m)*11.)*(1.-f)*step(.4,a)*exp(-tw*.12);}}
  vec3 nm=normalize(vec3(on.x,1.,on.y));D=reflect(rd,nm);D.y=abs(D.y)+.002;f=.03+.97*pow(1.-max(dot(nm,-rd),0.),4.2);nn=3;t=1e4;id=-1;for(int i=0;i<NB;i++)if(bo(p,D,uB[i],uD[i],t,n))id=i;vu=id>=0;P=p+D*t;}
 vec3 c=vec3(0.);float g=1.;if(vu){c=stele(P,n,id,!mer);float e=.045+.955*pow(1.-max(dot(n,-D),0.),5.);D=reflect(D,n);D.y=abs(D.y);g=e*.9;nn=2;}
 c+=ciel(D,nn)*g;
 if(mer){c=vec3(.0016,.0030,.0058)*(1.+3.*uJ)+min(c,vec3(7.))*f*mix(.92,.75,uPl);return mix(c,hz*.9,1.-exp(-max(tw-9.,0.)*.016));}
 return vu?mix(c,hz*.8,1.-exp(-max(t-7.,0.)*.030)):c;}
void main(){
 vec2 s=(gl_FragCoord.xy-uC)/uK,e=vec2(.25,.27)/uK;vec3 col=vec3(0.);for(int k=0;k<uAA;k++)col+=min(vois(s+e*(1.-2.*float(k))),vec3(40.));col/=float(uAA);
 // rayons : la stèle principale coupe la lumière
 float so=smoothstep(-.12,.02,uS.y);vec3 S0=uS;float cy=cos(uCam.x),sy=sin(uCam.x);S0.xz=mat2(cy,sy,-sy,cy)*S0.xz;vec2 S=S0.xy/max(.05,-S0.z)*F;float ac=0.,j=ha2(gl_FragCoord.xy+fract(uT)*37.);
 for(int i=0;i<14;i++){vec2 q=mix(s,S,(float(i)+j)/14.);vec2 w=abs(q-uRe.xy)-uRe.zw;ac+=smoothstep(-.004,.004,max(w.x,w.y))*step(-.02,q.y);}
 float ds=length(s-S);col+=cSol()*so*(ac/14.)*(.30*exp(-ds*1.9)+.05*exp(-ds*.7))*(1.-.8*uPl)*(.55+.75*uCr);
 if(uPl>.02){for(int k=0;k<2;k++){float z=1.+float(k);vec2 q=vec2((s.x+s.y*.05)*70.*z,s.y*3.2*z+uT*(7.+2.*z));vec2 i=floor(q);float a=ha2(i);if(a>.86)col+=uPl*vec3(.30,.36,.46)*.20/z*smoothstep(.5,.0,abs(fract(q.x)-.5)*2.4)*smoothstep(0.,.5,fract(q.y))*smoothstep(1.,.5,fract(q.y));}}
 o=vec4(max(col,0.),1.);}`);
  const T = M.toile(1024, 1024); let der = ''; const B = new Float32Array(NB * 4), Dm = new Float32Array(NB * 4), C = [0, 0], up = new Float32Array(N), cou = new Float32Array(NE); let k = 1, mob = true, px = [], py = 0, W0 = 1.1, H0 = 2.2, cam = [0, HC, 0], yaw = 0, tp = 22;
  const ecrit = () => { const s = A.txt(); if (s === der) return; der = s; const x = T.x; x.clearRect(0, 0, 1024, 1024); x.font = '400 380px Michroma'; x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillStyle = '#fff'; const e = Math.min(1, 800 / x.measureText('00').width); [s.slice(0, 2), s.slice(3)].forEach((c, i) => { x.save(); x.translate(512, 300 + i * 420); x.scale(e, e * 1.10); x.fillText(c, 0, 0); x.restore(); }); T.envoie(); };
  const proj = (x, y, z) => { const c = Math.cos(yaw), s = Math.sin(yaw), a = x - cam[0], b = z - cam[2], X = a * c - b * s, Z = a * s + b * c; return Z > -.3 ? null : [C[0] + X / -Z * F * k, C[1] - (y - cam[1]) / -Z * F * k]; };
  const cub = (e, a) => { const q = M.lisse(e, a, a + .55); return q; };   // chaque élément sort de l'eau à son tour
  M.pix = 1.15e6; Object.assign(M.post, { halo: .46, seuil: 1.05, frange: .010, vignette: .55, expo: 1.18 }); M.g.bornes = [.42, .8]; M.g.ressort = 4;
  return { progs: [g],
    taille() { const z = A.zone(); mob = A.mob; C[0] = z.x + z.w * (mob ? .5 : .53); C[1] = z.y + z.h * (mob ? .70 : .695); k = mob ? Math.min(z.w / 1.12, z.h * .70 / .90) : z.h * .695 / .93; W0 = mob ? 1.16 : 1.24; H0 = (.86 / F * Z0 + HC) / 2; tp = mob ? 23 : 32; py = z.y + z.h - (mob ? 50 : 46); const n = Math.max(1, A.MODS.length), l = (mob ? z.w - 16 : Math.min(740, z.w * .50)) * n / N, cx = z.x + (mob ? z.w / 2 : z.w * .575); px = A.MODS.map((m, i) => cx - l / 2 + l * (i + .5) / n); },
    dessine() { ecrit(); const t = M.t, G = M.g, dt = M.dt, h = A.h, si = A.sel ?? -1, E = M.ent, e0 = M.lisse(E, 0, .8), J = M.jour(h), Cr = M.crep(h); yaw = -(G.yaw * .55 + Math.sin(t * .23) * .02 + M.incl[0] * .07); const hy = Math.max(-.35, Math.min(.9, G.pit * .9 - M.incl[1] * .07)) - (1 - e0) * .45;
      cam = [Z0 * Math.sin(yaw), HC + hy + Math.sin(t * .5) * .015, Z0 * Math.cos(yaw) - Z0 + (1 - e0) * 2.6]; const v = 1 - Math.exp(-dt * 6);
      const bx = (i, x, y, z, a, b, c, w) => { B.set([x, y, z, 0], i * 4); Dm.set([a, b, c, w], i * 4); }; bx(0, 0, H0 - (1 - e0) * H0 * 1.7, -Z0, W0, H0, .17, 1);
      const PL = []; A.EV.forEach((e, i) => { if (!e) { bx(1 + i, 0, -9, -30, .1, .1, .1, 0); A.et(i, 0, 0, 0); return; } const d = e.a - h, en = e.a <= h && e.b > h, pa = e.b <= h, su = Math.min(4, e.b - e.a), so = cub(E, .15 + i * .05); cou[i] += ((en ? 1 : 0) - cou[i]) * v; const z = -Z0 - .8 - (en ? 0 : d) * 1.75, H = .75 + .62 * Math.min(3.2, su), x = (e.n % 2 ? -1 : 1) * (W0 + .62 + .10 * (e.n % 5) + (d > 0 ? d * .10 : 0)); const vu = z < -3.2; bx(1 + i, x, vu ? H / 2 - (1 - so) * H * 1.2 : -9, z, .24 + .03 * su, H / 2, .10, pa ? -1 : cou[i]);
        const p = vu ? proj(x, H, z) : null, ok = p && !pa && p[0] > 26 && p[0] < M.W - 26 && p[1] > (mob ? 0 : 60) && (z > -Z0 - .81 || Math.abs(p[0] - (proj(0, HC, -Z0) || C)[0]) > W0 / Z0 * F * k - 6) && !PL.some(q => Math.abs(q[0] - p[0]) < (mob ? 46 : 116) && Math.abs(q[1] - p[1]) < 40) && (PL.push(p), 1), tr = Math.max(0, Math.min(1, (14 + z) / 4 + 1)); if (ok) A.et(i, p[0], p[1] - 22, (.45 + .55 * tr) * so, en); else A.et(i, 0, 0, 0); });
      const zt = 2.7, m0 = F * k / zt, c = Math.cos(yaw), s = Math.sin(yaw); for (let i = A.MODS.length; i < N; i++) bx(1 + NE + i, 0, -9, -30, .1, .1, .1, 0);
      A.MODS.forEach((m, i) => { const so = cub(E, .3 + i * .03); up[i] += ((i === si ? 1 : 0) - up[i]) * v; const X = (px[i] - C[0]) / m0, fl = Math.sin(t * .9 + i * 1.1) * .012, Y = -(py - C[1]) / m0 + HC + fl + up[i] * .22 - (1 - so) * .5, w = [cam[0] + X * c - zt * s, Y + cam[1] - HC, cam[2] - X * s - zt * c], T2 = tp / m0; bx(1 + NE + i, w[0], w[1], w[2], T2, T2, .030, up[i]); const p = proj(w[0], w[1], w[2] + .03) || [-99, -99]; A.place(i, p[0], p[1], so); });
      const hj = (h % 24 + 24) % 24, hn = hj < 12 ? hj + 24 : hj, sx = (hj - A.coucher) * -.085 + .015, el = hj > A.lever - 1.2 && hj < A.coucher + 1.2 ? .60 * Math.sin(Math.PI * (hj - A.lever) / (A.coucher - A.lever)) : -.5, no = (...q) => { const l = Math.hypot(...q); return q.map(a => a / l); }, S = no(sx, el, -1), nuit = M.lisse(hj, A.coucher + .3, A.coucher + 1.6) + 1 - M.lisse(hj, A.lever - 1.6, A.lever - .3), L = no((mob ? -.275 : -.46) + (hn - 21) * .012, .10 + .40 * M.lisse(hn, 17, 23.5) - .28 * M.lisse(hn, 27, 33), -1), a = proj(-W0, H0 * 2, -Z0), b = proj(W0, 0, -Z0), R = M.dpr;
      const re = a && b ? [((a[0] + b[0]) / 2 - C[0]) / k, -((a[1] + b[1]) / 2 - C[1]) / k, (b[0] - a[0]) / 2 / k, (b[1] - a[1]) / 2 / k] : [9, 9, 0, 0];
      M.plein(g, M.scene, u => { gl.uniform2f(u.uC, C[0] * R, (M.H - C[1]) * R); gl.uniform1f(u.uK, k * R); gl.uniform1f(u.uT, t); gl.uniform1f(u.uJ, J); gl.uniform1f(u.uCr, Cr); gl.uniform1f(u.uPl, M.plu); gl.uniform1f(u.uNu, (M.nua - .4) * .30); gl.uniform1i(u.uAA, M.q < .6 ? 1 : 2); gl.uniform1f(u.uLo, Math.max(0, Math.log2(1024 / (2 * W0 * F / Z0 * k * R)))); gl.uniform1f(u.uH, M.lisse(E, .45, .95)); gl.uniform1f(u.uN, Math.min(1, nuit)); gl.uniform1f(u.uAv, h); gl.uniform3f(u.uS, ...S); gl.uniform3f(u.uL, ...L); gl.uniform3f(u.uO, ...cam); gl.uniform2f(u.uCam, yaw, 0); gl.uniform4fv(u.uB, B); gl.uniform4fv(u.uD, Dm); gl.uniform4f(u.uRe, ...re); tex(0, T.t, u.uTx); }); },
    touche(G) { const i = px.findIndex(x => Math.abs(G.X - x) < tp + 6); if (i >= 0 && Math.abs(G.Y - py) < tp + 16) A.touche('mod', i); else A.touche('scene'); },
    libere() { gl.deleteProgram(g.p); gl.deleteTexture(T.t); } };
} });
