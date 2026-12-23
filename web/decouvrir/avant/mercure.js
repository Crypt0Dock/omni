/* MERCURE — l'heure en relief dans une goutte de métal liquide ; six gouttes la rejoignent et s'en détachent, une par module.
   Surface calculée point par point (champ de distance), reflets d'un studio de lumière, film irisé, bassin noir en dessous. */
OrynScenes.push({ id: 'mercure', nom: 'Mercure', h3d: true, geste: 'Pose le doigt, le métal vient à toi', fab(M, A) {
  const { gl, TETE, BRUIT, STUDIO, tex } = M, N = 6;
  const g = M.prog(null, TETE + BRUIT + STUDIO + `
in vec2 v;out vec4 o;uniform vec2 uR,uC;uniform float uK,uT,uJ,uCr,uSol,uPl;uniform vec4 uS[6];uniform vec4 uF;uniform float uH;uniform sampler2D uTx;
const float D=5.2,RA=.80;
float smi(float a,float b,float k){float h=max(k-abs(a-b),0.)/k;return min(a,b)-h*h*h*k/6.;}
float cl(vec3 p){float w=.030*sin(p.x*3.3+uT*.9)*sin(p.y*2.9-uT*.7)*sin(p.z*3.1+uT*.6)+.012*sin(p.x*7.1-uT*1.3+p.y*5.)*sin(p.z*6.3+uT);float d=length(p*vec3(.96,1.05,1.))-RA+w;
 for(int i=0;i<6;i++)d=smi(d,length(p-uS[i].xyz)-uS[i].w,.42);
 if(uF.w>.01)d=smi(d,length(p-uF.xyz)-uF.w,.62);return d;}
vec2 tu(vec3 p){return vec2(p.x/1.42+.5,p.y/.473+.5);}
float map(vec3 p){float d=cl(p);if(p.z>.2&&abs(p.y)<.24&&abs(p.x)<.72&&d<.12){float h=textureLod(uTx,tu(p),2.7).a*uH;d-=h*.024*smoothstep(.2,.45,p.z);}return d;}
vec3 nor(vec3 p){vec2 e=vec2(1.,-1.)*.0022;return normalize(e.xyy*map(p+e.xyy)+e.yyx*map(p+e.yyx)+e.yxy*map(p+e.yxy)+e.xxx*map(p+e.xxx));}
vec3 piece(vec3 d,float r){vec3 c=studio(d,r)*.62;c=mix(c,vec3(dot(c,vec3(.3,.5,.2))),.34);c*=mix(.72,1.05,uJ);c+=C4*uCr*2.6*pan(d,normalize(vec3(-.7,.02,-.75)),vec3(0.,1.,0.),.07,1.6,r+.05);return c;}
/* lumière renvoyée par la peau de métal ; le film fin d'oxyde donne les couleurs */
vec3 peau(vec3 p,vec3 n,vec3 rd,vec3 env){float c=max(dot(n,-rd),0.),f=pow(1.-c,5.);vec3 film=iris(.62-.42*c+.16*n.y-.10*n.x+.20*br(p*1.7+vec3(0.,uT*.12,0.)));
 return env*mix(mix(vec3(.90,.92,.98),film*1.7,.16+.34*(1.-c)),vec3(1.),f)+film*(.006+.075*pow(1.-c,3.));}
void main(){
 vec2 s=(gl_FragCoord.xy-uC)/uK;vec3 ro=vec3(0.,.30,D),rd=normalize(vec3(s,0.)-ro);
 vec3 col=vec3(.0055,.006,.011),fond;float dc=length(s*vec2(.8,1.));
 col+=(C2*.050*exp(-dc*1.0)+C1*.026*exp(-length(s-vec2(-1.5,.3))*1.15)+C3*.026*exp(-length(s-vec2(1.5,-.1))*1.15))*(.8+.6*uJ)+C4*uCr*.05*exp(-abs(s.y+.3)*2.4);fond=col;
 // la goutte
 float b=dot(ro,rd),c=dot(ro,ro)-3.4,h=b*b-c;float t=0.;bool hit=false;
 if(h>0.){t=-b-sqrt(h);float t1=-b+sqrt(h);for(int i=0;i<84;i++){float d=map(ro+rd*t);if(d<.0008*t*.35){hit=true;break;}t+=d*.86;if(t>t1)break;}}
 // le bassin
 float tw=(uSol-ro.y)/rd.y;bool eau=!hit&&rd.y<0.&&tw>0.;
 if(eau){vec3 p=ro+rd*tw;float r=length(p.xz);vec2 dir=p.xz/max(r,.01);
  float on=sin(r*11.-uT*2.6)*.030*exp(-r*.42)+(br(vec3(p.xz*2.4,uT*.35))-.5)*.05;
  if(uPl>0.){vec2 q=p.xz*3.2,i=floor(q);for(int k=0;k<4;k++){vec2 j=i+vec2(k&1,k>>1);float a=ha2(j+floor(uT*1.6+ha2(j)*9.)),l=length(q-j-vec2(ha2(j+3.),ha2(j+7.))*.8);float f=fract(uT*1.6+ha2(j)*9.);on+=uPl*.10*sin((l-f*1.3)*22.)*exp(-abs(l-f*1.3)*9.)*(1.-f)*step(.45,a);}}
  vec3 n=normalize(vec3(-dir.x*on*2.4,1.,-dir.y*on*2.4)),r2=reflect(rd,n);float f=.05+.95*pow(1.-max(dot(n,-rd),0.),4.);
  vec3 e=vec3(0.);float tt=.02;bool h2=false;vec3 q;float bb=dot(p,r2),cc=dot(p,p)-3.4,hh=bb*bb-cc;
  if(hh>0.){tt=max(.02,-bb-sqrt(hh));float t1=-bb+sqrt(hh);for(int i=0;i<44;i++){q=p+r2*tt;float d=cl(q);if(d<.004){h2=true;break;}tt+=d*.95;if(tt>t1)break;}}
  if(h2){vec2 ee=vec2(1.,-1.)*.004;vec3 nn=normalize(ee.xyy*cl(q+ee.xyy)+ee.yyx*cl(q+ee.yyx)+ee.yxy*cl(q+ee.yxy)+ee.xxx*cl(q+ee.xxx));e=peau(q,nn,r2,piece(reflect(r2,nn),.05));}
  else e=piece(r2,.30)*.10;
  float lo=exp(-r*.52);col=col*.5*lo+e*f*(.35+.65*lo)*1.15;col+=iris(.3+r*.14)*.012*lo;col=mix(col,fond,smoothstep(7.,17.,tw));}
 if(hit){vec3 p=ro+rd*t,n=nor(p),r=reflect(rd,n);
  // une goutte se reflète dans l'autre
  vec3 env=piece(r,.015);float tt=.05;bool h2=false;vec3 q;for(int i=0;i<26;i++){q=p+n*.012+r*tt;float d=cl(q);if(d<.004){h2=true;break;}tt+=max(d,.012);if(tt>2.6)break;}
  if(h2){vec3 nn=normalize(vec3(cl(q+vec3(.006,0,0))-cl(q-vec3(.006,0,0)),cl(q+vec3(0,.006,0))-cl(q-vec3(0,.006,0)),cl(q+vec3(0,0,.006))-cl(q-vec3(0,0,.006))));env=peau(q,nn,r,piece(reflect(r,nn),.06))*.9;}
  if(r.y<-.02){float k=smoothstep(-.02,-.5,r.y);env=mix(env,env*.45+C2*.04,k*(h2?0.:1.));}
  col=peau(p,n,rd,env);
  // l'heure : le métal s'illumine de l'intérieur le long des chiffres
  if(p.z>.2){vec2 u=tu(p);if(all(greaterThan(u,vec2(0.)))&&all(lessThan(u,vec2(1.)))){float a=texture(uTx,u).a*uH,ha=uH*max(textureLod(uTx,u,4.6).a*1.7,textureLod(uTx,u,3.).a);vec3 k=mix(vec3(1.),iris(.02+u.x*.72)*1.5,.16);col=mix(col,min(col,vec3(.6))*.07,smoothstep(.03,.46,ha)*.97);col=mix(col,k*1.25,a);}}
 }
 // poussières en suspension
 for(int i=0;i<2;i++){float z=2.5+float(i)*3.;vec2 q=s*z+vec2(uT*.05,-uT*.08)*(float(i)+1.),j=floor(q),f=fract(q)-.5;float a=ha2(j+float(i)*17.);if(a>.86)col+=iris(a*7.)*.10*smoothstep(.09,.0,length(f-vec2(ha2(j+2.)-.5,ha2(j+5.)-.5)*.7))*(.5+.5*sin(uT*1.4+a*40.));}
 o=vec4(max(col,0.),1.);}`);
  const T = M.toile(1536, 512); let der = '', dq = 0; const S = new Float32Array(N * 4), P = [0, 0, 0, 0], C = [0, 0], taille = [], pos = []; let k = 1, phase = .5, rx = 1.2, ry = 1.2, tour = 0;
  const ecrit = () => { const s = A.txt(), n = performance.now(); if (s === der || A.direct && n - dq < 70) return; der = s; dq = n; const x = T.x; x.clearRect(0, 0, 1536, 512); x.font = '400 262px Michroma'; x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillStyle = '#fff'; const w = x.measureText('00:00').width, e = Math.min(1, 1400 / w); x.save(); x.translate(768, 262); x.scale(e, e * 1.18); x.fillText(s, 0, 0); x.restore(); T.envoie(); };
  M.pix = 9.5e5; Object.assign(M.post, { halo: .26, seuil: 1.6, frange: .010, vignette: .5, expo: 1.12 }); M.g.bornes = [99, .7]; M.g.ressort = 0;
  return { progs: [g],
    taille() { const z = A.zone(); k = Math.min(z.w / 2.80, z.h / 3.02, 300); C[0] = z.x + z.w * (A.mob ? .5 : .53); C[1] = z.y + z.h * (A.mob ? .49 : .50); rx = Math.min(1.36, z.w / 2 / k - .30); ry = A.mob ? 1.18 : 1.12; },
    dessine() { ecrit(); const t = M.t, G = M.g, dt = M.dt; tour += dt * .10; const sel = A.sel ?? -1, E = M.ent, nm = A.MODS.length;
      phase = tour + G.yaw * .9 + (1 - M.lisse(E, 0, 1)) * -1.6;
      for (let i = 0; i < N; i++) { if (i >= nm) { S.set([0, -40, 0, .001], i * 4); continue; } const a = phase + i / nm * M.TAU, z0 = Math.cos(a * 1 + .6) * .34, br = 1 + .05 * Math.sin(t * .8 + i * 2.1); let c = [Math.cos(a) * rx * br, Math.sin(a) * ry * br + .02, z0], r = .150 + .055 * (A.MODS[i].p || 0) + .010 * Math.sin(t * 1.3 + i);
        if (i === sel) { c = [0, ry * .98, .55]; r = .33; } if (!pos[i]) { pos[i] = E < 1 ? [0, 0, 0] : c.slice(); taille[i] = E < 1 ? .05 : r; } if (E < .18 + i * .05) { c = [0, 0, 0]; r = .05; } const v = 1 - Math.exp(-dt * (i === sel ? 3.2 : 5)); c.forEach((x, j) => pos[i][j] += (x - pos[i][j]) * v); taille[i] += (r - taille[i]) * v; S.set([...pos[i], taille[i]], i * 4);
        const f = 5.2 / (5.2 - pos[i][2]), X = C[0] + pos[i][0] * f * k, Y = C[1] - (pos[i][1] - .3 * (1 - 1 / f) * f) * k; const bas = pos[i][1] < -.25, lx = Math.max(40, Math.min(M.W - 40, X)); A.place(i, lx, Y + (bas ? 1 : -1) * (taille[i] * f * k + 24), M.lisse(E, .45 + i * .06, .75 + i * .04), .94 + .12 * z0); }
      const fx = (G.X - C[0]) / k, fy = -(G.Y - C[1]) / k, l = 1 - Math.exp(-dt * 11); P[0] += (fx * .93 - P[0]) * l; P[1] += (fy * .93 - P[1]) * l; P[2] = .42; const ix = M.incl[0], iy = M.incl[1]; P[3] = .30 * G.force;
      const R = M.dpr; M.plein(g, M.scene, u => { gl.uniform2f(u.uR, M.w, M.h); gl.uniform2f(u.uC, (C[0] + ix * 5) * R, (M.H - C[1] + iy * 5) * R); gl.uniform1f(u.uH, M.lisse(E, .35, .95)); gl.uniform1f(u.uK, k * R); gl.uniform1f(u.uT, t); gl.uniform1f(u.uJ, M.jour(A.h)); gl.uniform1f(u.uCr, M.crep(A.h)); gl.uniform1f(u.uPl, M.plu); gl.uniform1f(u.uSol, -1.62); gl.uniform4fv(u.uS, S); gl.uniform4f(u.uF, ...P); tex(0, T.t, u.uTx); }); },
    appui(G) { P[0] = (G.X - C[0]) / k; P[1] = -(G.Y - C[1]) / k; },
    glisse(dx) { M.g.yaw += dx * .0016; return true; },
    touche(G) { let b = -1, m = 1e9; for (let i = 0; i < A.MODS.length; i++) { const f = 5.2 / (5.2 - pos[i][2]), d = Math.hypot(G.X - C[0] - pos[i][0] * f * k, G.Y - C[1] + pos[i][1] * f * k); if (d < m) { m = d; b = i; } } if (b >= 0 && m < Math.max(30, taille[b] * k * 1.5)) A.touche('mod', b); else A.touche('scene'); },
    libere() { gl.deleteProgram(g.p); gl.deleteTexture(T.t); } };
} });
