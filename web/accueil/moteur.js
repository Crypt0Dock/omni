/* Le moteur des trois accueils d'Oryn (Révolution, Marée, Boréale). WebGL 2, sans bibliothèque. Trois parties : NOYAU, ATELIER, VERRE.
   Les scènes (revolution.js, maree.js, boreale.js) et la page (module AC de index.html) ne parlent qu'à lui ; la page de présentation l'emploie aussi,
   avec deux scènes que l'app ne propose plus (horizon.js, orbite.js).

   Une image, dans cet ordre et dans la même boucle :
     1. l'heure est lue UNE fois et figée (A.fige)
     2. l'environnement lumineux est recalculé si l'heure ou l'ambiance a changé
     3. la scène se dessine en lumière réelle (valeurs > 1 permises)
     4. halo, tons, puis le verre des menus, qui réfracte l'image finie
     5. les textes de la page sont posés
   Rien ne lisse l'heure : ce que montre l'image N est l'heure du doigt à l'image N. */
window.OrynScenes = {};
window.OrynNoyau = (cv, opts) => {
  const A = opts.A, gl = cv.getContext('webgl2', { antialias: false, alpha: false, depth: false, stencil: false, powerPreference: 'high-performance' });
  if (!gl) return null;
  const HDR = !!(gl.getExtension('EXT_color_buffer_float') || gl.getExtension('EXT_color_buffer_half_float'));
  gl.getExtension('OES_texture_float_linear');
  /* grand écran, avec une souris ou un pavé : l'image vise les pixels exacts de l'écran (voir « GRAND ÉCRAN »). Téléphone, tablette et page de présentation : rien ne change. */
  const GRAND = !!opts.finesse && matchMedia('(hover:hover) and (pointer:fine)').matches;
  const PAR = gl.getExtension('KHR_parallel_shader_compile'), ANI = gl.getExtension('EXT_texture_filter_anisotropic'), CHR = gl.getExtension('EXT_disjoint_timer_query_webgl2');
  const FMT = HDR ? gl.RGBA16F : gl.RGBA8, TYP = HDR ? gl.HALF_FLOAT : gl.UNSIGNED_BYTE;

  /* ---------- morceaux de programme partagés ---------- */
  const TETE = `#version 300 es
precision highp float;
#define DEP int(min(gl_FragCoord.x,0.))
precision highp int;precision highp sampler2D;precision highp samplerCube;
#define PI 3.14159265
#define TAU 6.2831853
#define sat(x) clamp(x,0.,1.)
` + (GRAND ? /* mêler une matière très vive à son fond : ramenées sous 1 d'abord, sinon le bord reste crénelé. LAR : le moindre détail qu'un pixel sache montrer. */ /* sans « if » : chaque branche s'ajoute au temps d'ouverture */ `vec3 mel(vec3 a,vec3 b,float w){a=max(a,0.);b=max(b,0.);vec3 c=mix(a/(1.+max(a.r,max(a.g,a.b))),b/(1.+max(b.r,max(b.g,b.b))),w);return c/max(1.-max(c.r,max(c.g,c.b)),1e-4);}
#define LAR(a,b) max(a,b)
#define SERRE(c) ((c)/(1.+max((c).r,max((c).g,(c).b))))
` : `#define mel mix
#define LAR(a,b) max(a,0.)
#define SERRE(c) (c)
`);
  /* les quatre couleurs exactes de l'ambiance, et les réglages de matière qui vont avec */
  const PALETTE = `
uniform vec3 uP[4];uniform vec3 uFd[3];uniform vec4 uMa;
#define C1 uP[0]
#define C2 uP[1]
#define C3 uP[2]
#define C4 uP[3]
/* uFd : les trois fonds de l'ambiance ; uMa : part d'irisé, teinte du verre fumé, éclat des reflets, chaleur du métal */
vec3 iris(float t){t=fract(t)*4.;return t<1.?mix(C1,C2,t):t<2.?mix(C2,C3,t-1.):t<3.?mix(C3,C4,t-2.):mix(C4,C1,t-3.);}
vec3 rampe(float t){t=sat(t)*3.;return t<1.?mix(C1,C2,t):t<2.?mix(C2,C3,t-1.):mix(C3,C4,t-2.);}
`;
  /* Le petit décalage évite que le point 0 de la grille tombe pile sur la coupure de fract() : selon la carte graphique, deux cellules voisines y lisaient 0 et 0,9999, d'où des lignes droites dans les textures. */
  const BRUIT = `
float ha(vec3 p){p=fract(p*vec3(.1031,.1030,.0973)+5e-5);p+=dot(p,p.yxz+33.33);return fract((p.x+p.y)*p.z);}
float ha2(vec2 p){vec3 q=fract(vec3(p.xyx)*.1031+5e-5);q+=dot(q,q.yzx+33.33);return fract((q.x+q.y)*q.z);}
vec2 ha22(vec2 p){vec3 q=fract(vec3(p.xyx)*vec3(.1031,.1030,.0973)+5e-5);q+=dot(q,q.yzx+33.33);return fract((q.xx+q.yz)*q.zy);}
vec3 ha33(vec3 p){p=fract(p*vec3(.1031,.1030,.0973)+5e-5);p+=dot(p,p.yxz+33.33);return fract((p.xxy+p.yxx)*p.zyx);}
float br(vec3 p){vec3 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(mix(ha(i),ha(i+vec3(1,0,0)),f.x),mix(ha(i+vec3(0,1,0)),ha(i+vec3(1,1,0)),f.x),f.y),mix(mix(ha(i+vec3(0,0,1)),ha(i+vec3(1,0,1)),f.x),mix(ha(i+vec3(0,1,1)),ha(i+vec3(1,1,1)),f.x),f.y),f.z);}
float br2(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(ha2(i),ha2(i+vec2(1,0)),f.x),mix(ha2(i+vec2(0,1)),ha2(i+vec2(1,1)),f.x),f.y);}
float ign(vec2 p){return fract(52.9829189*fract(dot(p,vec2(.06711056,.00583715))));}
`;
  /* Matières : ce qu'un métal ou un verre fait de la lumière. uEnv = l'environnement en cube, flouté par étages (rugosité). */
  const MATIERE = `
uniform samplerCube uEnv;
vec3 env(vec3 d,float r){return textureLod(uEnv,d,r*5.).rgb;}
float fres(float c,float f0){float k=1.-sat(c),k2=k*k;return f0+(1.-f0)*k2*k2*k;}
vec2 brdf(float nv,float r){vec4 c0=vec4(-1.,-.0275,-.572,.022),c1=vec4(1.,.0425,1.04,-.04);vec4 q=r*c0+c1;float a=min(q.x*q.x,exp2(-9.28*nv))*q.x+q.y;return vec2(-1.04,1.04)*a+q.zw;}
/* métal poli ou brossé : reflet de l'environnement + éclat de l'astre */
vec3 metal(vec3 n,vec3 v,vec3 f0,float r,vec3 l,vec3 lc){float nv=max(dot(n,v),1e-3);vec2 b=brdf(nv,r);vec3 h=normalize(v+l);float nl=max(dot(n,l),0.),nh=max(dot(n,h),0.),a=max(r*r,.002),a2=a*a,dn=nh*nh*(a2-1.)+1.,D=a2/(PI*dn*dn),V=.25/mix(max(nl*nv,.02),1.,a*.5);
 return env(reflect(-v,n),r)*(f0*b.x+b.y)*uMa.z+lc*nl*min(D*V,60.)*(f0+(1.-f0)*pow(1.-max(dot(v,h),0.),5.));}
/* métal brossé en rond ou en long : t = sens du brossage */
vec3 brosse(vec3 n,vec3 v,vec3 t,vec3 f0,float r,float an,vec3 l,vec3 lc){vec3 b=cross(n,t),g=cross(b,v),na=normalize(mix(n,normalize(cross(g,b)),an*.75));vec3 h=normalize(v+l);float th=dot(t,h),k=sqrt(max(0.,1.-th*th)),nl=max(dot(n,l),0.);vec2 q=brdf(max(dot(n,v),1e-3),r);
 return env(reflect(-v,na),r)*(f0*q.x+q.y)*uMa.z+lc*f0*nl*pow(k,mix(12.,90.,1.-r))*1.4;}
/* film mince : la couleur glisse avec l'angle, comme la peinture multichrome de l'ambiance Chrome */
vec3 film(float c,float d){return mix(vec3(1.),iris(.08+d+(1.-c)*.92)*1.9,uMa.x);}
`;
  /* rendu des tons : les couleurs de l'app restent exactes jusqu'à 80 % de l'échelle, seules les hautes lumières sont adoucies */
  const TON = `
vec3 ton(vec3 c){c=max(c,0.);float p=max(c.r,max(c.g,c.b));const float s=.76;if(p>s){float d=1.-s,n=1.-d*d/(p+d-s);c*=n/p;float g=1.-1./(.13*(p-n)+1.);c=mix(c,vec3(n),g);}return mix(c*12.92,1.055*pow(max(c,1e-5),vec3(1./2.4))-.055,step(.0031308,c));}
`;
  const PLEIN = '#version 300 es\nin vec2 p;out vec2 v;void main(){v=p*.5+.5;gl_Position=vec4(p,0.,1.);}';

  /* ---------- outils ---------- */
  const PR = new Map();
  /* un même programme n'est préparé qu'une fois ; revenir à une scène déjà vue est donc immédiat */
  /* Le compilateur de Windows recopie le corps de chaque boucle dont il connaît la longueur : jusqu'à 13 s d'attente à la première visite.
     Un départ qu'il ne peut pas deviner (toujours 0) l'en empêche. Les arrondis changent un peu : seules les scènes qui le demandent (depart: true) l'emploient. */
  const DEPART = s => s.replace(/for\(int (\w+)=0;/g, 'for(int $1=int(min(gl_FragCoord.x,0.));');
  function prog(vs, fs, attr) {
    const cle = (vs || '') + '§' + fs; let o = PR.get(cle); if (o) return o;
    const p = gl.createProgram(), S = [[gl.VERTEX_SHADER, vs || PLEIN], [gl.FRAGMENT_SHADER, fs]].map(([k, s]) => { const x = gl.createShader(k); gl.shaderSource(x, s); gl.compileShader(x); gl.attachShader(p, x); return x; });
    (attr || (vs ? [] : ['p'])).forEach((n, i) => gl.bindAttribLocation(p, i, n)); gl.linkProgram(p); PR.set(cle, o = { p, S, u: {}, pret: false, pal: null }); return o;
  }
  function pret(o) { if (o.pret) return true; if (gl.isContextLost()) return false; if (PAR && !gl.getProgramParameter(o.p, PAR.COMPLETION_STATUS_KHR)) return false;
    if (!gl.getProgramParameter(o.p, gl.LINK_STATUS)) { console.error('programme', o.S.map(s => gl.getShaderInfoLog(s)).join(' ') || gl.getProgramInfoLog(o.p)); throw Error('programme graphique refusé'); }
    const n = gl.getProgramParameter(o.p, gl.ACTIVE_UNIFORMS); for (let i = 0; i < n; i++) { const a = gl.getActiveUniform(o.p, i).name.replace('[0]', ''); o.u[a] = gl.getUniformLocation(o.p, a); } return o.pret = true; }
  const prets = L => { let k = true; for (const o of L) if (!pret(o)) k = false; return k; };
  const params = (c, L) => { for (const [k, v] of L) gl.texParameteri(c, k, v); };
  const BORD = [[gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE]];
  let octets = 0; const POIDS = new Map(), pese = (o, n) => { octets += n; POIDS.set(o, n); return o; }, jette = (o, f) => { if (!o) return; octets -= POIDS.get(o) || 0; POIDS.delete(o); f.call(gl, o); };
  function cible(w, h, { n = 1, prof = false, fmt = FMT, typ = TYP, lin = true, ms = 0, rep = false, mip = false } = {}) {
    const f = gl.createFramebuffer(), T = [], X = [], o = fmt === gl.RGBA32F ? 16 : fmt === gl.RGBA16F ? 8 : 4; gl.bindFramebuffer(gl.FRAMEBUFFER, f);
    for (let i = 0; i < n; i++) { const t = pese(gl.createTexture(), w * h * o * (mip ? 1.33 : 1)); gl.bindTexture(gl.TEXTURE_2D, t); gl.texImage2D(gl.TEXTURE_2D, 0, fmt, w, h, 0, gl.RGBA, typ, null);
      params(gl.TEXTURE_2D, [[gl.TEXTURE_MIN_FILTER, lin ? mip ? gl.LINEAR_MIPMAP_LINEAR : gl.LINEAR : gl.NEAREST], [gl.TEXTURE_MAG_FILTER, lin ? gl.LINEAR : gl.NEAREST], [gl.TEXTURE_WRAP_S, rep ? gl.REPEAT : gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE]]);
      gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0 + i, gl.TEXTURE_2D, t, 0); T.push(t); }
    if (n > 1) gl.drawBuffers(T.map((_, i) => gl.COLOR_ATTACHMENT0 + i));
    let m = null; ms = ms ? Math.max(0, ...[...(gl.getInternalformatParameter(gl.RENDERBUFFER, fmt, gl.SAMPLES) || [])].filter(k => k <= ms)) : 0;
    const rb = (k, a, s) => { const r = pese(gl.createRenderbuffer(), w * h * (k === fmt ? o : 4) * Math.max(1, s)); gl.bindRenderbuffer(gl.RENDERBUFFER, r); s ? gl.renderbufferStorageMultisample(gl.RENDERBUFFER, s, k, w, h) : gl.renderbufferStorage(gl.RENDERBUFFER, k, w, h); gl.framebufferRenderbuffer(gl.FRAMEBUFFER, a, gl.RENDERBUFFER, r); X.push(r); };
    if (ms > 1) { m = gl.createFramebuffer(); gl.bindFramebuffer(gl.FRAMEBUFFER, m); rb(fmt, gl.COLOR_ATTACHMENT0, ms); rb(gl.DEPTH_COMPONENT24, gl.DEPTH_ATTACHMENT, ms);
      if (gl.checkFramebufferStatus(gl.FRAMEBUFFER) !== gl.FRAMEBUFFER_COMPLETE) { gl.deleteFramebuffer(m); X.splice(0).forEach(r => jette(r, gl.deleteRenderbuffer)); m = null; gl.bindFramebuffer(gl.FRAMEBUFFER, f); } }
    if (!m && prof) rb(gl.DEPTH_COMPONENT24, gl.DEPTH_ATTACHMENT, 0);
    return { f, m, T, X, w, h };
  }
  const libere = c => { if (!c) return; [c.net, c.demi, c.annexe].forEach(libere); c.T.forEach(t => jette(t, gl.deleteTexture)); c.X.forEach(r => jette(r, gl.deleteRenderbuffer)); gl.deleteFramebuffer(c.f); if (c.m) gl.deleteFramebuffer(c.m); };
  const tri = gl.createVertexArray(); gl.bindVertexArray(tri); { const b = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, b); gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW); gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0); } gl.bindVertexArray(null);
  const vise = (c, ms) => { gl.bindFramebuffer(gl.FRAMEBUFFER, c ? (ms && c.m) || c.f : null); gl.viewport(0, 0, c ? c.w : cv.width, c ? c.h : cv.height); };
  const tex = (n, t, u, k = gl.TEXTURE_2D) => { if (u === undefined) return; gl.activeTexture(gl.TEXTURE0 + n); gl.bindTexture(k, t); gl.uniform1i(u, n); };
  let traces = 0;
  /* prépare un programme : palette et environnement compris */
  const sers = g => { gl.useProgram(g.p); const u = g.u; if (u.uP !== undefined && g.pal !== A.cle) { gl.uniform3fv(u.uP, A.pal); if (u.uFd) gl.uniform3fv(u.uFd, A.fonds); if (u.uMa) gl.uniform4fv(u.uMa, A.mat); g.pal = A.cle; } if (u.uEnv !== undefined) tex(7, E.t, u.uEnv, gl.TEXTURE_CUBE_MAP); return u; };
  const plein = (g, c, f) => { vise(c); const u = sers(g); f?.(u); gl.bindVertexArray(tri); gl.drawArrays(gl.TRIANGLES, 0, 3); traces++; };
  /* texture peinte avec un canvas 2D : textes gravés, cadrans */
  function toile(w, h, { mip = true, k = gl.RGBA } = {}) { const c = document.createElement('canvas'); c.width = w; c.height = h; const x = c.getContext('2d'), t = pese(gl.createTexture(), w * h * (k === gl.RED ? 1.33 : 5.3));
    gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, t); params(gl.TEXTURE_2D, [...BORD, [gl.TEXTURE_MIN_FILTER, mip ? gl.LINEAR_MIPMAP_LINEAR : gl.LINEAR]]); if (ANI) gl.texParameterf(gl.TEXTURE_2D, ANI.TEXTURE_MAX_ANISOTROPY_EXT, 8);
    return { c, x, t, w, h, libere: () => jette(t, gl.deleteTexture), envoie() { gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, t); gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, true); gl.pixelStorei(gl.UNPACK_ALIGNMENT, k === gl.RED ? 1 : 4); gl.texImage2D(gl.TEXTURE_2D, 0, k === gl.RED ? gl.R8 : gl.RGBA, k, gl.UNSIGNED_BYTE, c); if (mip) gl.generateMipmap(gl.TEXTURE_2D); gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, false); gl.pixelStorei(gl.UNPACK_ALIGNMENT, 4); } }; }
  /* les 24 heures, « 00 » à « 23 », sur une ligne ; deux fois plus fines sur grand écran, où l'anneau les montre en grand */
  function heures(e) { const k = GRAND ? 2 : 1, o = toile(3072 * k, 64 * k, { k: gl.RED }), x = o.x; x.fillStyle = '#000'; x.fillRect(0, 0, o.w, o.h); x.fillStyle = '#fff'; x.scale(k, k); x.font = `400 ${e}px Michroma`; x.textAlign = 'center'; x.textBaseline = 'middle'; for (let i = 0; i < 24; i++) x.fillText(String(i).padStart(2, '0'), i * 128 + 64, 35); o.envoie(); return o; }
  /* texture calculée une fois par la carte graphique (bruits, matières), avec ses étages de détail */
  function peinte(w, h, fs, reglages, { fmt = gl.RGBA8, typ = gl.UNSIGNED_BYTE, carreau = false, depart = false } = {}) { const g = prog(null, depart ? DEPART(fs) : fs); let c = null; return { g, get t() { return c?.T[0]; }, get prete() { return !!c; }, fais() { if (c || !pret(g)) return !!c; c = cible(w, h, { fmt, typ, rep: true, mip: true }); plein(g, c, reglages); gl.bindTexture(gl.TEXTURE_2D, c.T[0]); if (carreau) gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.REPEAT); if (ANI) gl.texParameterf(gl.TEXTURE_2D, ANI.TEXTURE_MAX_ANISOTROPY_EXT, 8); gl.generateMipmap(gl.TEXTURE_2D); return true; }, libere() { libere(c); c = null; } }; }

  /* ---------- l'environnement : ce que reflètent toutes les matières ----------
     Chaque scène donne sa fonction « vec3 monde(vec3 d) » ; on la peint sur un cube de 128, puis on la floute étage par étage. */
  const FACE = `in vec2 v;out vec4 o;uniform int uF;vec3 dir(vec2 q){q=q*2.-1.;return normalize(uF==0?vec3(1.,-q.y,-q.x):uF==1?vec3(-1.,-q.y,q.x):uF==2?vec3(q.x,1.,q.y):uF==3?vec3(q.x,-1.,-q.y):uF==4?vec3(q.x,-q.y,1.):vec3(-q.x,-q.y,-1.));}`;
  const FLOUC = prog(null, TETE + `uniform samplerCube uX;uniform float uL,uR;` + FACE + `
void main(){vec3 n=dir(v),a=normalize(cross(abs(n.y)<.9?vec3(0.,1.,0.):vec3(1.,0.,0.),n)),b=cross(n,a),c=textureLod(uX,n,uL).rgb*1.4;float w=1.4;for(int i=0;i<18;i++){float k=float(i)+.5,r=sqrt(k/18.)*uR,t=k*2.399963;vec3 d=normalize(n+(a*cos(t)+b*sin(t))*r);float p=exp(-r*r/(uR*uR)*1.6);c+=textureLod(uX,d,uL).rgb*p;w+=p;}o=vec4(c/w,1.);}`);
  const E = { t: null, b: null, n: 128, f: gl.createFramebuffer(), g: null, cle: null, fs: null };
  /* deux cubes : on écrit dans l'un en lisant l'autre (lire et écrire la même texture est interdit) */
  for (const n of ['t', 'b']) { E[n] = pese(gl.createTexture(), 128 * 128 * 6 * 8 * 1.33); gl.bindTexture(gl.TEXTURE_CUBE_MAP, E[n]); for (let l = 0; l < 6; l++) for (let i = 0; i < 6; i++) gl.texImage2D(gl.TEXTURE_CUBE_MAP_POSITIVE_X + i, l, FMT, 128 >> l, 128 >> l, 0, gl.RGBA, TYP, null);
    params(gl.TEXTURE_CUBE_MAP, [...BORD, [gl.TEXTURE_WRAP_R, gl.CLAMP_TO_EDGE], [gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR], [gl.TEXTURE_MAG_FILTER, gl.LINEAR], [gl.TEXTURE_MAX_LEVEL, 5]]); }
  function environnement() { const g = E.g; if (!g) return; const cle = X.envCle?.() ?? A.h.toFixed(3) + A.cle; if (cle === E.cle) return; E.cle = cle;
    gl.bindFramebuffer(gl.FRAMEBUFFER, E.f); gl.bindVertexArray(tri);
    const faces = (w, l) => { gl.viewport(0, 0, 128 >> l, 128 >> l); for (let i = 0; i < 6; i++) { gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_CUBE_MAP_POSITIVE_X + i, E.t, l); gl.uniform1i(w.uF, i); gl.drawArrays(gl.TRIANGLES, 0, 3); if (l < 5) { gl.activeTexture(gl.TEXTURE6); gl.bindTexture(gl.TEXTURE_CUBE_MAP, E.b); gl.copyTexSubImage2D(gl.TEXTURE_CUBE_MAP_POSITIVE_X + i, l, 0, 0, 0, 0, 128 >> l, 128 >> l); } } };
    const u = sers(g); X.env?.(u); faces(u, 0); const w = sers(FLOUC); for (let l = 1; l < 6; l++) { tex(0, E.b, w.uX, gl.TEXTURE_CUBE_MAP); gl.uniform1f(w.uL, l - 1); gl.uniform1f(w.uR, [0, .035, .075, .16, .34, .70][l]); faces(w, l); } }

  /* ---------- halo : l'image descend de moitié en moitié (ces étages servent aussi au verre dépoli), puis remonte ---------- */
  const BAISSE = prog(null, TETE + `in vec2 v;out vec4 o;uniform sampler2D x;uniform vec2 d;uniform float s;
vec3 p(vec2 q){return texture(x,v+q*d).rgb;}
vec3 k(vec3 c){return s>0.?c/(1.+max(c.r,max(c.g,c.b))*.35):c;}
void main(){vec3 c=k(p(vec2(0.)))*.25+(k(p(vec2(-1.,-1.)))+k(p(vec2(1.,-1.)))+k(p(vec2(-1.,1.)))+k(p(vec2(1.,1.))))*.125+(k(p(vec2(-2.,0.)))+k(p(vec2(2.,0.)))+k(p(vec2(0.,2.)))+k(p(vec2(0.,-2.))))*.0625;
 if(s>0.)c=c/(1.-min(max(c.r,max(c.g,c.b))*.35,.96));o=vec4(min(max(c,0.),vec3(60.)),1.);}`);
  const MONTE = prog(null, TETE + `in vec2 v;out vec4 o;uniform sampler2D x;uniform vec2 d;uniform float g;
void main(){vec3 c=texture(x,v).rgb*4.;c+=2.*(texture(x,v+vec2(d.x,0.)).rgb+texture(x,v-vec2(d.x,0.)).rgb+texture(x,v+vec2(0.,d.y)).rgb+texture(x,v-vec2(0.,d.y)).rgb);
 c+=texture(x,v+d).rgb+texture(x,v-d).rgb+texture(x,v+vec2(d.x,-d.y)).rgb+texture(x,v+vec2(-d.x,d.y)).rgb;o=vec4(c/16.*g,g);}`);
  const FIN = prog(null, TETE + BRUIT + TON + `in vec2 v;out vec4 o;uniform sampler2D x,b,f1,f2,f3;uniform vec4 k;uniform float t,re;
vec3 doux(sampler2D s,vec2 q,vec2 e){return (texture(s,q+e*vec2(-.75,-.25)).rgb+texture(s,q+e*vec2(.25,-.75)).rgb+texture(s,q+e*vec2(.75,.25)).rgb+texture(s,q+e*vec2(-.25,.75)).rgb)*.25;}
void main(){vec2 q=v-.5;float e=dot(q,q);vec2 a=q*e*k.y;vec2 w=.5+q*(1.-.06*re);vec3 c=k.y>0.?vec3(texture(x,w-a).r,texture(x,w).g,texture(x,w+a).b):texture(x,w).rgb;
 c=mix(c,texture(b,w).rgb,k.x);
 /* re : la page défile, la scène recule, se floute et s'assombrit derrière elle */
 if(re>.003){float l=re*3.;vec2 u=1./vec2(textureSize(x,0));vec3 g=l<1.?mix(c,doux(f1,w,u*2.),l):l<2.?mix(doux(f1,w,u*2.),doux(f2,w,u*4.),l-1.):mix(doux(f2,w,u*4.),doux(f3,w,u*18.),l-2.);c=g*(1.-.50*re);}
c*=1.-k.z*smoothstep(.10,.62,e);c=ton(c*k.w);float g=ign(gl_FragCoord.xy+fract(t*7.)*61.)-.5;o=vec4(c+g/150.,1.);}`);

  /* Grand écran seulement. LISSE : les marches d'escalier (bord de l'anneau, arêtes de l'heure) sont fondues le long du contour ; les couleurs se mêlent une fois ramenées sous 1, sinon une arête très vive reste crantée.
     FING : la même fin d'image que FIN, mais lue avec un filtre cubique. Il ne sert qu'au repos, quand la carte ne tient pas tous les pixels de l'écran (4K) : il garde les contours nets là où une simple moyenne les floute. */
  const NET = `vec3 kp(vec3 c){return c/(1.+max(c.r,max(c.g,c.b)));}
vec3 kd(vec3 c){return c/max(1.-max(c.r,max(c.g,c.b)),.008);}
`;
  const LISSE = GRAND && prog(null, TETE + NET + `in vec2 v;out vec4 o;uniform sampler2D x;uniform float se_;
vec3 lx(vec3 c){return se_>.5?kd(c):c;}
float lu(vec3 c){float m=dot(c,vec3(.3,.59,.11));return sqrt(m/(1.+m));}
float li(vec2 q){return lu(lx(textureLod(x,q,0.).rgb));}
void main(){vec2 e=1./vec2(textureSize(x,0));vec3 A=lx(texelFetch(x,ivec2(gl_FragCoord.xy),0).rgb);o=vec4(A,1.);
 float M=lu(A),n=li(v+vec2(0.,e.y)),s=li(v-vec2(0.,e.y)),d=li(v+vec2(e.x,0.)),g=li(v-vec2(e.x,0.)),hi=max(M,max(max(n,s),max(d,g))),lo=min(M,min(min(n,s),min(d,g))),ra=hi-lo;
 if(ra<max(.04,hi*.11))return;
 float nd=li(v+e),sg=li(v-e),ng=li(v+vec2(-e.x,e.y)),sd=li(v+vec2(e.x,-e.y));
 bool H=abs(n+s-2.*M)*2.+abs(nd+sd-2.*d)+abs(ng+sg-2.*g)>=abs(d+g-2.*M)*2.+abs(nd+ng-2.*n)+abs(sd+sg-2.*s);
 float a=H?s:g,b=H?n:d,ga=abs(a-M),gb=abs(b-M);bool P=gb>=ga;vec2 N=(H?vec2(0.,e.y):vec2(e.x,0.))*(P?1.:-1.),T=H?vec2(e.x,0.):vec2(0.,e.y);
 float lm=.5*(M+(P?b:a)),se=max(ga,gb)*.25;vec2 q=v+N*.5;float x1=0.,x2=0.,e1=0.,e2=0.;bool f1=false,f2=false;
 for(int i=0;i<9;i++){float k=i<3?1.:i<6?2.:4.;if(!f1){x1+=k;e1=li(q-T*x1)-lm;f1=abs(e1)>=se;}if(!f2){x2+=k;e2=li(q+T*x2)-lm;f2=abs(e2)>=se;}if(f1&&f2)break;}
 float ou=0.;if((x1<x2?e1:e2)<0.!=(M<lm))ou=.5-min(x1,x2)/(x1+x2);
 float w=sat(abs((2.*(n+s+d+g)+nd+sg+ng+sd)/12.-M)/ra);w=w*w*(3.-2.*w);ou=max(ou,w*w*.5);
 o.rgb=kd(mix(kp(A),kp(lx(textureLod(x,v+N,0.).rgb)),ou));}`);
  const FING = GRAND && prog(null, TETE + BRUIT + TON + NET + `in vec2 v;out vec4 o;uniform sampler2D x,b,f1,f2,f3;uniform vec4 k;uniform float t,re;
vec3 doux(sampler2D s,vec2 q,vec2 e){return (texture(s,q+e*vec2(-.75,-.25)).rgb+texture(s,q+e*vec2(.25,-.75)).rgb+texture(s,q+e*vec2(.75,.25)).rgb+texture(s,q+e*vec2(-.25,.75)).rgb)*.25;}
vec3 cub(vec2 q){vec2 s=vec2(textureSize(x,0)),p=q*s,c=floor(p-.5)+.5,f=p-c;vec2 w0=f*(-.5+f*(1.-.5*f)),w1=1.+f*f*(-2.5+1.5*f),w2=f*(.5+f*(2.-1.5*f)),w3=f*f*(-.5+.5*f),w=w1+w2,m=(c+w2/w)/s,a=(c-1.)/s,z=(c+2.)/s;
 vec3 C=kp(textureLod(x,m,0.).rgb),B=kp(textureLod(x,vec2(m.x,a.y),0.).rgb),H=kp(textureLod(x,vec2(m.x,z.y),0.).rgb),G=kp(textureLod(x,vec2(a.x,m.y),0.).rgb),D=kp(textureLod(x,vec2(z.x,m.y),0.).rgb);
 float b0=w.x*w0.y,h0=w.x*w3.y,g0=w0.x*w.y,d0=w3.x*w.y,c0=w.x*w.y;vec3 r=(C*c0+B*b0+H*h0+G*g0+D*d0)/(c0+b0+h0+g0+d0),i=min(C,min(min(B,H),min(G,D))),j=max(C,max(max(B,H),max(G,D)));return kd(clamp(r,i,j));}
void main(){vec2 q=v-.5;float e=dot(q,q);vec2 a=q*e*k.y;vec2 w=.5+q*(1.-.06*re);vec3 c=re>.05?texture(x,w).rgb:vec3(cub(w-a).r,cub(w).g,cub(w+a).b);
 c=mix(c,texture(b,w).rgb,k.x);
 if(re>.003){float l=re*3.;vec2 u=1./vec2(textureSize(f1,0))*.5;vec3 g=l<1.?mix(c,doux(f1,w,u*2.),l):l<2.?mix(doux(f1,w,u*2.),doux(f2,w,u*4.),l-1.):mix(doux(f2,w,u*4.),doux(f3,w,u*18.),l-2.);c=g*(1.-.50*re);}
c*=1.-k.z*smoothstep(.10,.62,e);c=ton(c*k.w);float g=ign(gl_FragCoord.xy+fract(t*7.)*61.)-.5;o=vec4(c+g/150.,1.);}`);

  const M = { gl, HDR, TETE, PALETTE, BRUIT, MATIERE, TON, prog, prets, pret, cible, libere, vise, tex, plein, sers, tri, toile, heures, peinte, E, A, params, BORD, jette, pese,
    ent: 1, W: 1, H: 1, w: 1, h: 1, q: 1, dpr: 1, t: 0, dt: 0, compte: 0, scene: null, lumiere: [.3, .8, .5], base: [1, 0, 0, 0, 1, 0, 0, 0, 1], get octets() { return octets; }, get traces() { return traces; }, grand: GRAND, im: null, /* serre : la scène écrit ses couleurs ramenées sous 1 (SERRE) ; les bords d'une matière très vive sont alors bien fondus par la carte. Grand écran seulement. */ serre: false,
    post: {}, ms: 0, prof: false, pix: 1.5e6, perf: { on: false, gpu: 0, cpu: 0, ips: 0, pire: 0, ech: [] }, couches: [] };
  /* une toile de plus à la taille de la scène ; elle est rendue avec elle */
  M.annexe = () => M.scene.annexe ||= cible(M.w, M.h);
  const NEUF = () => Object.assign(M.post, { halo: .085, frange: .006, vignette: .42, expo: 1 });
  M.fabEnv = fs => { E.g = prog(null, TETE + PALETTE + BRUIT + 'uniform float uT;uniform vec4 uAst;' + fs + FACE + 'void main(){o=vec4(min(max(monde(dir(v)),0.),vec3(80.)),1.);}'); E.cle = null; return E.g; };

  let D = [], R = [], X = null, raf = 0, dern = 0, vif = 0, act = performance.now(), nb = 0, change = 0, ref = null, fige = false, dimW = 0, dimH = 0, mort = false, pas = 16.7;
  /* ---------- GRAND ÉCRAN ----------
     La cause d'une image molle au bureau : un même budget de pixels pour tous (1,3 million), étiré ensuite sur l'écran entier. Ici, deux finesses, chacune avec ses toiles :
       repos : rien ne bouge vite ; les pixels exacts de l'écran, à 30 images/s si la carte a besoin de ce temps ;
       geste : on glisse, on voyage, la scène entre ; le plus fin qui tienne la pleine cadence, jamais moins que le budget d'avant.
     Le temps de la carte graphique est chronométré en continu : c'est lui qui choisit, pas une liste d'appareils. Si des images se perdent quand même, on baisse et on n'y revient pas avant un moment.
     Le halo et les verres dépolis gardent leurs toiles d'avant (base) : leur largeur à l'écran ne dépend pas de la finesse, et le dessin non plus. */
  const E2 = { r: 'geste', J: {}, s: {}, cap: {}, gel: {}, ech: [], sans: 3e6, der: 0, deb: 0, vu: 0, chg: 0, nb: 0, lentes: 0, pas: 16.7, W: 0, H: 0 }, PMAX = 9.3e6;
  const socle = () => { const d = Math.min(opts.finesse(), devicePixelRatio || 1), a = Math.round(dimW * d), b = Math.round(dimH * d), k = Math.min(1, Math.sqrt(M.pix / (a * b))); return [Math.max(2, Math.round(a * k)), Math.max(2, Math.round(b * k))]; };
  /* ms de carte graphique par million de pixels : le quart le plus rapide des dernières images, car les autres programmes de l'ordinateur ralentissent les suivantes */
  const cout = () => { const L = E2.ech; return L.length < 8 ? 0 : [...L].sort((a, b) => a - b)[L.length >> 2]; };
  function vise2(r) { const mp = cv.width * cv.height / 1e6, bas = Math.min(1, socle()[0] / cv.width), haut = Math.min(1, Math.sqrt(PMAX / 1e6 / mp)), c = cout(), repos = r === 'repos', cap = E2.cap[r] ?? 1; if (M.ms && r === 'geste') return vise2('repos');
    /* un geste ne part plus fin qu'avant que si la carte a une vraie marge : baisser en pleine course se voit */ let s = c ? Math.sqrt((repos ? M.ms ? Math.max(8, E2.pas * .63) : 20 : Math.max(5.5, E2.pas * .42)) / c / mp) : repos ? Math.sqrt(E2.sans / 1e6 / mp) : bas; s = Math.min(haut, cap, Math.max(s, bas)); return s > .94 && cap === 1 ? haut : s; }
  function jeu(r, s) { const w = Math.max(2, Math.round(cv.width * s)), h = Math.max(2, Math.round(cv.height * s)), J = E2.J, o = r === 'repos' ? 'geste' : 'repos', a = J[r]; E2.s[r] = s; if (a && a.w === w && a.h === h) return;
    if (J[o] && J[o].w === w && J[o].h === h) J[r] = J[o]; else { if (a && a !== J[o]) libere(a); const c = J[r] = cible(w, h, { prof: M.prof, ms: M.ms > 2 && w * h > 2.7e6 ? 2 : M.ms }); c.net = cible(w, h); if (w > D[0].w * 3.2) c.demi = cible(w >> 1, h >> 1); return; }
    if (a && a !== J[o]) libere(a); }
  const passe = r => { if (!E2.J[r]) jeu(r, vise2(r)); E2.r = r; const j = E2.J[r]; M.scene = j; M.w = j.w; M.h = j.h; M.dpr = j.w / dimW; M.q = E2.s[r]; E2.nb = E2.lentes = 0; E2.chg = performance.now(); };
  const vide = () => { for (const c of new Set(Object.values(E2.J))) libere(c); E2.J = {}; M.scene = null; };
  function grande() { M.W = dimW; M.H = dimH; const d = Math.min(3, devicePixelRatio || 1), t = Math.min(1, Math.sqrt(9.3e6 / (dimW * dimH * d * d))), W = t < 1 || !E2.W ? Math.round(dimW * d * t) : E2.W, H = t < 1 || !E2.H ? Math.round(dimH * d * t) : E2.H; if (cv.width !== W || cv.height !== H) { cv.width = W; cv.height = H; }
    const [a, b] = socle(); vide(); D.forEach(libere); R.forEach(libere); etages(a, b); passe(E2.r); sale = true; X?.taille?.(); opts.taille?.(); reveille(); }
  /* à chaque image : quelle finesse ? Un sursaut très bref (un chiffre qui change) ne suffit pas à quitter celle du repos. */
  function choisit(t, f) { const b = !f && (G.bas && G.bouge || M.ent < 1 || opts.bouge?.() || X.bouge?.()); if (b) { if (!E2.deb) E2.deb = t; E2.der = t; } else if (t - E2.der > 200) E2.deb = 0;
    if (E2.r === 'repos') { if (b && (G.bas && G.bouge || M.ent < 1 || t - E2.deb > 600)) passe('geste'); } else if (f || t - E2.der > 420) passe('repos');
    if (E2.r === 'repos' && t - E2.vu > 1500 && t - E2.chg > 1200) { E2.vu = t; for (const r of ['repos', 'geste']) { if ((E2.gel[r] || 0) < t && E2.cap[r] < 1) E2.cap[r] = Math.min(1, E2.cap[r] * 1.18); let s = vise2(r); if (r === 'geste' && s > E2.s.repos * .93) s = E2.s.repos; const v = E2.s[r] || 0; if (s > v * 1.06 || s < v * .86) { jeu(r, s); if (r === 'repos') passe('repos'); } } } }
  function cadence2(ms, but, t) { if (but < 20 && ms < 40) E2.pas += (ms - E2.pas) * (ms < E2.pas ? .2 : .004); if (ms > 140 || t - E2.chg < 900 || M.ent < 1 || fige) return; if (ms > but * 1.35) E2.lentes++; if (++E2.nb < 45) return; const p = E2.lentes / E2.nb, calme = E2.r === 'repos' && but > 30; E2.nb = E2.lentes = 0;
    if (p > (calme ? .22 : .45)) { const c = cout(); if (c && c * M.w * M.h / 1e6 < but * (calme ? .28 : .5)) return; /* la carte n'y est pour rien : économie d'énergie, ou page occupée */ const r = E2.r, s = Math.max(Math.min(1, socle()[0] / cv.width) * (calme ? 1 : .55), E2.s[r] * .86); if (s >= E2.s[r]) return; E2.cap[r] = s; E2.gel[r] = t + 45e3; E2.sans = Math.max(1.3e6, E2.sans * .7); jeu(r, s); passe(r); }
    else if (p < .08 && !CHR) E2.sans = Math.min(9.3e6, E2.sans * 1.25); }
  function etages(w, h) { D = []; R = []; let a = w, b = h; for (let i = 0; i < 6 && Math.min(a, b) > 12; i++) { a = Math.max(2, a >> 1); b = Math.max(2, b >> 1); D.push(cible(a, b)); if (i < 5) R.push(cible(a, b)); } while (R.length >= D.length) libere(R.pop()); /* petite fenêtre : un étage de moins à la descente, donc aussi à la remontée */ M.D = D; }
  function taille(force) { if (!dimW) return; if (GRAND) return grande(); const d = Math.min(opts.finesse?.() || 2, devicePixelRatio || 1); M.W = dimW; M.H = dimH; const W = Math.round(dimW * d), H = Math.round(dimH * d), k = Math.min(1, Math.sqrt(M.pix * (d > 2 ? 1.4 : 1) / (W * H))) * M.q, w = Math.max(2, Math.round(W * k)), h = Math.max(2, Math.round(H * k));
    if (cv.width !== W || cv.height !== H) { cv.width = W; cv.height = H; }
    if (force || M.w !== w || M.h !== h || !M.scene) { M.w = w; M.h = h; M.dpr = w / dimW; libere(M.scene); D.forEach(libere); R.forEach(libere); M.scene = cible(w, h, { prof: M.prof, ms: M.ms }); etages(w, h); sale = true; }
    X?.taille?.(); opts.taille?.(); reveille(); }

  /* ---------- une image ---------- */
  const Q = []; function chrono(f) { if (!CHR || !M.perf.on && !GRAND || Q.length > 6) return f(); const q = gl.createQuery(); q.px = M.w * M.h / 1e6; gl.beginQuery(CHR.TIME_ELAPSED_EXT, q); f(); gl.endQuery(CHR.TIME_ELAPSED_EXT); Q.push(q); }
  function releve() { while (Q.length && gl.getQueryParameter(Q[0], gl.QUERY_RESULT_AVAILABLE)) { const q = Q.shift(); if (!gl.getParameter(CHR.GPU_DISJOINT_EXT)) { const n = gl.getQueryParameter(q, gl.QUERY_RESULT) / 1e6; M.perf.gpu += (n - M.perf.gpu) * .12; if (GRAND && n > .2) { E2.ech.push(n / q.px); if (E2.ech.length > 40) E2.ech.shift(); } } gl.deleteQuery(q); } }
  function rend() {
    traces = 0; gl.disable(gl.BLEND); gl.disable(gl.DEPTH_TEST); gl.disable(gl.CULL_FACE);
    environnement(); X.dessine(M);
    gl.disable(gl.BLEND); gl.disable(gl.DEPTH_TEST); gl.disable(gl.CULL_FACE); gl.depthMask(true);
    if (M.scene.m) { gl.bindFramebuffer(gl.READ_FRAMEBUFFER, M.scene.m); gl.bindFramebuffer(gl.DRAW_FRAMEBUFFER, M.scene.f); gl.blitFramebuffer(0, 0, M.w, M.h, 0, 0, M.w, M.h, gl.COLOR_BUFFER_BIT, gl.NEAREST); }
    X.apres?.(M); gl.disable(gl.BLEND);
    let s = M.scene, w = s.w, h = s.h; M.im = s.T[0];
    if (GRAND) { plein(LISSE, s.net, u => { tex(0, s.T[0], u.x); gl.uniform1f(u.se_, M.serre ? 1 : 0); }); M.im = s.net.T[0]; w = D[0].w * 2; h = D[0].h * 2; const de = s.demi; s = s.net; if (de) { gl.bindFramebuffer(gl.READ_FRAMEBUFFER, s.f); gl.bindFramebuffer(gl.DRAW_FRAMEBUFFER, de.f); gl.blitFramebuffer(0, 0, s.w, s.h, 0, 0, de.w, de.h, gl.COLOR_BUFFER_BIT, gl.LINEAR); s = de; } }
    D.forEach((c, i) => { plein(BAISSE, c, u => { tex(0, s.T[0], u.x); gl.uniform2f(u.d, 1 / w, 1 / h); gl.uniform1f(u.s, i ? 0 : 1); }); s = c; w = c.w; h = c.h; });
    /* remontée : chaque étage = sa propre image mêlée à l'étage du dessous, élargi */
    for (let i = R.length - 1; i >= 0; i--) { const bas = i === D.length - 2 ? D[i + 1] : R[i + 1]; gl.bindFramebuffer(gl.READ_FRAMEBUFFER, D[i].f); gl.bindFramebuffer(gl.DRAW_FRAMEBUFFER, R[i].f); gl.blitFramebuffer(0, 0, D[i].w, D[i].h, 0, 0, D[i].w, D[i].h, gl.COLOR_BUFFER_BIT, gl.NEAREST);
      gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA); plein(MONTE, R[i], u => { tex(0, bas.T[0], u.x); gl.uniform2f(u.d, 1.1 / bas.w, 1.1 / bas.h); gl.uniform1f(u.g, .72); }); gl.disable(gl.BLEND); }
    M.halo = R[0].T[0]; sale = false; compose();
  }
  /* La fin de l'image : tons, recul, verre. Rejouée seule pendant un défilement : la scène, elle, n'est pas recalculée. */
  function compose() { gl.disable(gl.BLEND); const p = M.post, n = R.length - 1; plein(GRAND && (recul > .003 || E2.r === 'repos' && M.w < cv.width * .98) ? FING : FIN, null, u => { tex(0, M.im, u.x); tex(1, R[0].T[0], u.b); tex(2, D[0].T[0], u.f1); tex(3, R[Math.min(1, n)].T[0], u.f2); tex(4, R[Math.min(3, n)].T[0], u.f3); gl.uniform4f(u.k, p.halo, p.frange, p.vignette, p.expo); gl.uniform1f(u.t, M.t); gl.uniform1f(u.re, recul); });
    opts.habits?.(M.dt); for (const c of M.couches) c.dessine(); gl.disable(gl.BLEND); }
  /* r de 0 (page en haut) à 1 (la scène n'est plus qu'un fond). Pendant le défilement, puis tant que la page reste basse, seule la fin de l'image est refaite, et seulement si r change. */
  let recul = 0, defT = -1e9, sale = true; M.recule = r => { recul = r; defT = performance.now(); lance(); };
  /* Cadence : tout pendant un geste, un voyage ou une transition ; plein régime tant qu'on regarde, 30 images/s après quelques secondes sans toucher (opts.veille), 15 après deux minutes ; rien si l'écran est caché. */
  const VEILLE = opts.veille || 25e3;
  function image(t) {
    raf = 0; if (mort || !X || !opts.actif()) { dern = 0; return; }
    const f = opts.fixe(), v = t < vif || M.ent < 1 && !f; if (!f || v || !M.lance) raf = requestAnimationFrame(image);
    if (!prets(GRAND ? [BAISSE, MONTE, FIN, LISSE, FING, FLOUC] : [BAISSE, MONTE, FIN, FLOUC]) || E.g && !pret(E.g) || !prets(X.progs) || !prets(M.couches.flatMap(c => c.progs)) || X.pret && !X.pret()) return;
    const vient = t - defT < 420; if (M.lance && !v && !sale && M.scene && recul > .001 && (vient || recul > .55)) { if (vient) { M.dt = .016; compose(); } else { cancelAnimationFrame(raf); raf = 0; } dern = 0; return; }
    const sage = t - act; if (M.lance && !v && (f || sage > VEILLE && t - dern < (sage > 12e4 ? 62 : 30))) return;
    /* au repos, à pleine finesse : une image sur deux si la carte met plus de la moitié d'un tour d'écran à la calculer */
    const lent = GRAND && E2.r === 'repos' && M.lance && !f && cout() * M.w * M.h / 1e6 > 9.5; if (lent && t - dern < 30) return;
    const a = performance.now(), ms = dern ? t - dern : 16, dt = Math.min(.05, ms / 1e3); dern = t; if (!M.scene) taille(); if (!M.scene) return; if (GRAND && !fige) choisit(t, f);
    M.compte++; M.dt = f ? .016 : dt; if (!f) M.t += dt; else M.t ||= 3; M.ent = f ? 1 : Math.min(1, M.ent + Math.min(dt, .034) / (X.duree || 2.2));
    opts.avant(M.dt); chrono(rend); opts.apres(); if (CHR && (M.perf.on || GRAND)) releve();
    if (G.bas || X.bouge?.() || opts.bouge?.()) vif = Math.max(vif, t + 160);
    if (!M.lance) { M.lance = true; cv.classList.add('pret'); opts.pret?.(); }
    const c = performance.now() - a, P = M.perf; P.cpu += (c - P.cpu) * .1; if (P.on) { P.ech.push(ms); if (P.ech.length > 90) P.ech.shift(); }
    if (GRAND) return cadence2(ms, E2.r === 'repos' && (lent || !v && sage > VEILLE) ? sage > 12e4 ? 66 : 34 : Math.max(8.2, Math.min(17, E2.pas)), t);
    cadence(ms, v || sage < VEILLE ? Math.max(8.2, Math.min(17, pas)) : sage > 12e4 ? 66 : 34, t); }
  /* Une machine qui peine perd en finesse, jamais en fluidité. On compte les images lentes sur une seconde environ : une rafale de travail de la page
     (démarrage, synchronisation) ne suffit donc pas. Si baisser n'aide pas (économie d'énergie à 30 images/s), on revient ; et si tout va bien pendant dix secondes, on remonte. */
  let lentes = 0, bien = 0, plafond = 1; const palier = (q, t) => { M.q = q; nb = lentes = bien = 0; change = t; taille(true); };
  function cadence(ms, but, t) { if (ms < 60) pas += (ms - pas) * (ms < pas ? .2 : .002); if (fige || ms > 140 || t - change < 2500 || M.ent < 1) return; if (ms > but * 1.35) lentes++; if (++nb < 70) return; const part = lentes / nb; nb = lentes = 0;
    if (part > .45) { bien = 0; if (ref && part > ref.p * .8) { plafond = ref.q; fige = true; palier(ref.q, t); } else if (M.q > .55) { ref = { p: part, q: M.q }; if (M.q < plafond) plafond = M.q; palier(M.q * .86, t); } else fige = true; }
    else if (part < .08) { ref = null; if (M.q < 1 && ++bien >= 9) { const q = Math.min(1, M.q / .86); if (q < plafond || !M.monte) { M.monte = 1; plafond = 1; palier(q, t); } else bien = 0; } } else bien = 0; }
  const lance = () => { if (!raf && !mort && X) raf = requestAnimationFrame(image); };
  const reveille = (ms = 60) => { vif = Math.max(vif, performance.now() + ms); lance(); };
  M.reveille = reveille; M.fige = q => { fige = true; if (q && GRAND) { for (const r of ['repos', 'geste']) jeu(r, q); passe('repos'); } else if (q) { M.q = q; taille(true); } };
  /* si la carte graphique reprend la toile, un autre noyau la remplace : tout ce que celui-ci écoutait dans la page est rendu avec lui */
  const fil = new AbortController(), signal = fil.signal;
  addEventListener('pointerdown', () => { act = performance.now(); }, { passive: true, capture: true, signal });

  /* ---------- gestes : la scène reçoit appui, glisse, lache, touche, pince ---------- */
  const G = M.g = { x: 0, y: 0, X: 0, Y: 0, bas: false, vx: 0, vy: 0, bouge: false }, DO = new Map(); let id = null, x0 = 0, y0 = 0, tp = 0, ecart = 0;
  const pos = e => { const r = cv.getBoundingClientRect(); G.X = e.clientX - r.left; G.Y = e.clientY - r.top; G.x = G.X / r.width * 2 - 1; G.y = 1 - G.Y / r.height * 2; };
  const larg = () => { const [a, b] = [...DO.values()]; return Math.hypot(a.x - b.x, a.y - b.y); };
  cv.addEventListener('pointerdown', e => { DO.set(e.pointerId, { x: e.clientX, y: e.clientY }); if (DO.size === 2) { ecart = larg(); G.bouge = true; return; } if (id !== null) return; id = e.pointerId; try { cv.setPointerCapture(id); } catch (_) {} pos(e); G.bas = true; G.bouge = false; G.vx = G.vy = 0; x0 = e.clientX; y0 = e.clientY; tp = e.timeStamp; reveille(400); X?.appui?.(G); });
  addEventListener('pointermove', e => { const d = DO.get(e.pointerId); if (!d) { if (e.pointerType === 'mouse' && e.target === cv) { pos(e); X?.survol?.(G); } return; } const dx = e.clientX - d.x, dy = e.clientY - d.y; d.x = e.clientX; d.y = e.clientY;
    if (DO.size === 2) { const l = larg(); X?.pince?.(l / Math.max(1, ecart)); ecart = l; reveille(200); return; } if (e.pointerId !== id) return; pos(e); if (!G.bouge && Math.hypot(e.clientX - x0, e.clientY - y0) > 6) G.bouge = true; const dt = Math.max(3, e.timeStamp - tp) / 1e3; tp = e.timeStamp; if (!G.bouge) return;
    G.vx += (dx / dt - G.vx) * .4; G.vy += (dy / dt - G.vy) * .4; X?.glisse?.(dx, dy, dt, G); reveille(200); }, { passive: true, signal });
  const fin = e => { DO.delete(e.pointerId); if (e.pointerId !== id) return; id = null; G.bas = false; if (performance.now() - tp > 90) G.vx = G.vy = 0; if (!G.bouge && e.type === 'pointerup') X?.touche?.(G); X?.lache?.(G); reveille(400); };
  addEventListener('pointerup', fin, { signal }); addEventListener('pointercancel', fin, { signal });
  cv.addEventListener('wheel', e => { if (X?.molette && (opts.molette !== false && !opts.defile || e.ctrlKey || Math.abs(e.deltaX) > Math.abs(e.deltaY))) { e.preventDefault(); act = performance.now(); X.molette(e.deltaX, e.deltaY, e.ctrlKey); reveille(300); } }, { passive: false });
  document.addEventListener('visibilitychange', () => { if (!document.hidden) { dern = 0; lance(); } }, { signal });
  const regle = new ResizeObserver(L => { const r = L[L.length - 1].contentRect; if (!r.width) return; dimW = r.width; dimH = r.height; if (GRAND) { const p = L[L.length - 1].devicePixelContentBoxSize?.[0]; const k = devicePixelRatio || 1, ok = p && Math.abs(p.inlineSize - dimW * k) < 2 && Math.abs(p.blockSize - dimH * k) < 2; E2.W = ok ? p.inlineSize : 0; E2.H = ok ? p.blockSize : 0; } if (X) taille(); }); regle.observe(cv);
  cv.addEventListener('webglcontextlost', e => { e.preventDefault(); mort = true; regle.disconnect(); fil.abort(); opts.perdu?.(); });

  /* Préparer un univers sans l'afficher : ses programmes sont compilés à l'avance, tout le reste est rendu aussitôt. Rend une fonction qui dit si c'est prêt. */
  M.prepare = fab => { const post = { ...M.post }, pix = M.pix, g = E.g, cle = E.cle, base = M.base, lum = M.lumiere; let L = []; try { const x = fab(M, A); L = [...x.progs, E.g].filter(Boolean); x.libere?.(); } finally { Object.assign(M.post, post); M.pix = pix; E.g = g; E.cle = cle; M.base = base; M.lumiere = lum; } return () => prets(L); };
  /* Changer d'univers : tout ce que l'ancien gardait en mémoire est rendu, sauf ses programmes (quelques Ko). */
  M.montre = (fab, entree = true) => { X?.libere?.(); /* l'image précédente reste affichée jusqu'à la première du nouvel univers */ opts.attend?.(); M.lance = false; M.q = 1; nb = lentes = bien = 0; plafond = 1; M.monte = 0; ref = null; fige = false; change = performance.now() + 1500; M.ent = entree && !opts.fixe() ? 0 : 1; NEUF(); M.ms = 0; M.serre = M.prof = false; M.pix = 1.5e6; E.g = null; E.cle = null; if (GRAND) { vide(); Object.assign(E2, { r: opts.fixe() ? 'repos' : 'geste', s: {}, cap: {}, gel: {}, ech: [], der: performance.now() }); } else libere(M.scene); M.scene = null; X = null; const x = fab(M, A); X = x; if (dimW) taille(true); lance(); return x; };
  /* Une scène qu'on ne voit plus rend sa mémoire graphique ; ses programmes (quelques Ko) restent, M.montre() la refait donc vite. */
  M.repos = () => { cancelAnimationFrame(raf); raf = 0; X?.libere?.(); X = null; M.lance = false; if (GRAND) vide(); else libere(M.scene); M.scene = null; D.forEach(libere); R.forEach(libere); D = []; R = []; E.g = null; E.cle = null; };
  M.lisse = (x, a, b) => { const k = Math.max(0, Math.min(1, (x - a) / (b - a))); return k * k * (3 - 2 * k); };
  return M;
};
/* petites matrices 4 × 4 (colonnes d'abord) et vecteurs */
window.Mat = {
  mul(a, b) { const o = new Float32Array(16); for (let c = 0; c < 4; c++) for (let r = 0; r < 4; r++) o[c * 4 + r] = a[r] * b[c * 4] + a[4 + r] * b[c * 4 + 1] + a[8 + r] * b[c * 4 + 2] + a[12 + r] * b[c * 4 + 3]; return o; },
  id: () => new Float32Array([1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1]),
  tr: (x, y, z) => new Float32Array([1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, x, y, z, 1]),
  ech: (x, y, z) => new Float32Array([x, 0, 0, 0, 0, y ?? x, 0, 0, 0, 0, z ?? x, 0, 0, 0, 0, 1]),
  rx(a) { const c = Math.cos(a), s = Math.sin(a); return new Float32Array([1, 0, 0, 0, 0, c, s, 0, 0, -s, c, 0, 0, 0, 0, 1]); },
  ry(a) { const c = Math.cos(a), s = Math.sin(a); return new Float32Array([c, 0, -s, 0, 0, 1, 0, 0, s, 0, c, 0, 0, 0, 0, 1]); },
  rz(a) { const c = Math.cos(a), s = Math.sin(a); return new Float32Array([c, s, 0, 0, -s, c, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1]); },
  persp(f, a, n, l) { return new Float32Array([f / a, 0, 0, 0, 0, f, 0, 0, 0, 0, (l + n) / (n - l), -1, 0, 0, 2 * l * n / (n - l), 0]); },
  pt(m, x, y, z, w = 1) { return [0, 1, 2, 3].map(i => m[i] * x + m[4 + i] * y + m[8 + i] * z + m[12 + i] * w); },
  suite(...L) { return L.reduce((a, b) => Mat.mul(a, b)); },
  n: v => { const l = Math.hypot(...v) || 1; return v.map(a => a / l); }, x: (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]], d: (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2],
  /* base d'une caméra qui regarde de o vers c : droite, haut, arrière */
  vers(o, c, h = [0, 1, 0]) { const z = Mat.n([o[0] - c[0], o[1] - c[1], o[2] - c[2]]), x = Mat.n(Mat.x(h, z)), y = Mat.x(z, x); return [...x, ...y, ...z]; },
};
/* un ressort : masse, retour et amorti ; f = pulsation, z = amorti (1 = sans rebond) */
window.Ressort = class { constructor(x = 0, f = 14, z = .85) { this.x = this.b = x; this.v = 0; this.f = f; this.z = z; } va(b) { this.b = b; return this; } pose(x) { this.x = this.b = x; this.v = 0; return this; }
  pas(dt) { let r = Math.min(dt, .05); while (r > 0) { const h = Math.min(r, .006); this.v += ((this.b - this.x) * this.f * this.f - 2 * this.z * this.f * this.v) * h; this.x += this.v * h; r -= h; } return this.x; } get bouge() { return Math.abs(this.b - this.x) > 5e-4 * (1 + Math.abs(this.b)) || Math.abs(this.v) > 2e-3 * (1 + Math.abs(this.b)); } };
/* ATELIER : ce que les trois scènes se partagent. Rien de visible : des dessins convertis en distances, l'astre du moment, quelques formules.
   Un dessin « à distance » donne en chaque point l'écart au bord : on peut donc graver, gonfler, broder, percer ou faire luire un chiffre sans perdre sa netteté. */
window.OrynAtelier = (M, A) => {
  const { gl } = M, ME = M.memoire ||= {}, G = 1e9;
  /* distance au bord, en pixels ; négative à l'intérieur (ou seulement dehors, pour un trait) */
  function distances(px, w, h, dehors) { const n = w * h, L = Math.max(w, h), O = new Float32Array(n), I = new Float32Array(n), f = new Float64Array(L), v = new Int32Array(L), z = new Float64Array(L + 1);
    for (let i = 0; i < n; i++) { const a = px[i * 4]; if (!a) O[i] = G; else if (a === 255) I[i] = G; else { const b = a / 255 - .5; if (b < 0) O[i] = b * b; else I[i] = b * b; } }
    /* une ligne uniforme (le vide entre deux chiffres) ne change pas : inutile de la calculer */
    const ligne = (g, o, pas, m) => { let plat = true; for (let q = 0, i = o, a = g[o]; q < m; q++, i += pas) if ((f[q] = g[i]) !== a) plat = false; if (plat) return; let k = 0; v[0] = 0; z[0] = -G; z[1] = G; for (let q = 1; q < m; q++) { const c = f[q] + q * q; let s; do { const r = v[k]; s = (c - f[r] - r * r) / (q - r) / 2; } while (s <= z[k] && --k > -1); k++; v[k] = q; z[k] = s; z[k + 1] = G; } for (let q = 0, k = 0, i = o; q < m; q++, i += pas) { while (z[k + 1] < q) k++; const r = v[k], d = q - r; g[i] = f[r] + d * d; } };
    for (const g of dehors ? [O] : [O, I]) { for (let x = 0; x < w; x++) ligne(g, x, w, h); for (let y = 0; y < h; y++) ligne(g, y * w, 1, w); }
    for (let i = 0; i < n; i++) O[i] = Math.sqrt(O[i]) - (dehors ? 0 : Math.sqrt(I[i])); return O; }
  function lisse(D, w, h) { const n = D.length, o = new Float32Array(n); for (let a = 0; a < n; a += w) { const b = a + w - 1; o[a] = (3 * D[a] + D[a + 1]) / 4; for (let i = a + 1; i < b; i++) o[i] = (D[i - 1] + 2 * D[i] + D[i + 1]) / 4; o[b] = (D[b - 1] + 3 * D[b]) / 4; }
    for (let i = 0; i < w; i++) D[i] = (3 * o[i] + o[i + w]) / 4; for (let i = w; i < n - w; i++) D[i] = (o[i - w] + 2 * o[i] + o[i + w]) / 4; for (let i = n - w; i < n; i++) D[i] = (o[i - w] + 3 * o[i]) / 4; return D; }
  function envoieF(w, h, D, k) { const t = gl.createTexture(), o = new Float32Array(w * h); for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) o[(h - 1 - y) * w + x] = D[y * w + x] * k; gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, t); gl.pixelStorei(gl.UNPACK_ALIGNMENT, 4); gl.texImage2D(gl.TEXTURE_2D, 0, gl.R16F, w, h, 0, gl.RED, gl.FLOAT, o); for (const [a, c] of [[gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE], [gl.TEXTURE_MIN_FILTER, gl.LINEAR]]) gl.texParameteri(gl.TEXTURE_2D, a, c); return t; }
  const feuille = (w, h) => { const c = document.createElement('canvas'); c.width = w; c.height = h; const x = c.getContext('2d', { willReadFrequently: true }); x.fillStyle = '#000'; x.fillRect(0, 0, w, h); x.fillStyle = x.strokeStyle = '#fff'; return x; };

  const T = { distances, lisse, envoieF, feuille,
    /* Les dix chiffres d'une police : cases de 240 × 240, chiffre haut de 156 pixels. Distance en hauteurs de chiffre. `retouche(x)` permet de les redessiner (pochoir…).
       Rend { t, larg[10] (largeurs en hauteurs de chiffre), D (les distances brutes) }. */
    chiffres(police, poids = 500, retouche, cle = '') { const k = 'ch' + police + poids + cle; if (ME[k]) return ME[k]; const x = feuille(2400, 240), f = e => x.font = `${poids} ${e}px ${police}`; f(100); const m = x.measureText('0'), e = 156 / (m.actualBoundingBoxAscent + m.actualBoundingBoxDescent) * 100; f(e); x.textAlign = 'center'; x.textBaseline = 'alphabetic';
      const b = x.measureText('0'), dy = 120 + (b.actualBoundingBoxAscent - b.actualBoundingBoxDescent) / 2, larg = []; for (let i = 0; i < 10; i++) { const q = x.measureText(String(i)); x.fillText(i, i * 240 + 120 - (q.actualBoundingBoxRight - q.actualBoundingBoxLeft) / 2, dy); larg[i] = (q.actualBoundingBoxRight + q.actualBoundingBoxLeft) / 156; } retouche?.(x);
      const D = lisse(lisse(lisse(distances(x.getImageData(0, 0, 2400, 240).data, 2400, 240), 2400, 240), 2400, 240), 2400, 240); return ME[k] = { t: envoieF(2400, 240, D, 1 / 156), larg, D }; },
    /* distance au chiffre n ; q part de son centre, en hauteurs de chiffre */
    CHIF: `uniform sampler2D uCh;
float chiffre(vec2 q,float n){vec2 c=q*.65;if(abs(c.x)>.495||abs(c.y)>.495)return .25+max(abs(c.x),abs(c.y))-.495;return textureLod(uCh,vec2((n+.5+c.x)/10.,.5+c.y),0.).r;}
`,
    /* L'heure entière : k part du centre, en hauteurs de chiffre ; e = écart entre chiffres. Rend distance au bord (négative dedans) et pente.
       Quand un chiffre change, sa forme glisse vers la suivante (m de 0 à 1). */
    HEURE: `vec3 heure(vec2 k,vec4 nb,vec4 na,float m,float e){float d=9.;vec2 G=vec2(0.,1.);const vec2 h=vec2(.012,0.);
 for(int i=0;i<4;i++){float x=k.x-(float(i)-1.5)*e-(i<2?-.17:.17)*e;if(abs(x)<.5*e+.12){vec2 z=vec2(x,k.y);float a=nb[i],b=na[i],q=chiffre(z,a);if(q<d||a!=b){vec2 g=vec2(chiffre(z+h.xy,a),chiffre(z+h.yx,a))-q;if(a!=b&&m<1.){float p=chiffre(z,b),n=m*m*(3.-2.*m);vec2 g2=vec2(chiffre(z+h.xy,b),chiffre(z+h.yx,b))-p;q=mix(p,q,n)+.05*sin(n*PI);g=mix(g2,g,n);}if(q<d){d=q;G=g/.012;}}}}
 vec2 z=vec2(k.x,abs(k.y)-.20),b=max(abs(z)-.028,0.);float r=length(b)-.030;if(r<d){d=r;G=normalize(sign(z)*b+1e-4);}return vec3(d,G);}
`,
    /* L'heure EN VOLUME : le dessin des chiffres est extrudé (demi-épaisseur e, arête arrondie r) et le rayon s'arrête vraiment dessus.
       Espace de l'heure : centre à l'origine, hauteur de chiffre 1, z vers l'œil. touche() rend la distance (−1 si rien) ; sort() la distance de sortie, pour le verre. */
    VOLUME: `uniform vec4 uVn,uVa,uVm;/* chiffres, chiffres d'avant, (mélange, écart, demi-épaisseur, arête) */
float plat2(vec2 k){float e=uVm.y,b=k.x<0.?-.17:.17,i=clamp(floor(k.x/e-b+2.),k.x<0.?0.:2.,k.x<0.?1.:3.),x=k.x-(i-1.5)*e-b*e;int n=int(i);vec2 z=vec2(x,k.y);float d=chiffre(z,uVn[n]);
 if(uVm.x<1.&&uVn[n]!=uVa[n]){float m=uVm.x;d=mix(chiffre(z,uVa[n]),d,m*m*(3.-2.*m))+.05*sin(m*PI);}
 vec2 p=vec2(k.x,abs(k.y)-.20);return min(d,length(max(abs(p)-.028,0.))-.030);}
float vol(vec3 p){float r=uVm.w;vec2 w=vec2(plat2(p.xy)+r,abs(p.z)-uVm.z+r);return min(max(w.x,w.y),0.)+length(max(w,0.))-r;}
/* DEP : départ de boucle toujours nul mais inconnu du compilateur, qui ne recopie donc pas le corps */
vec3 vnorm(vec3 p){vec3 n=vec3(0.);for(int i=DEP;i<4;i++){vec3 e=i==0?vec3(1.,-1.,-1.):i==1?vec3(-1.,-1.,1.):i==2?vec3(-1.,1.,-1.):vec3(1.);n+=e*vol(p+e*.012);}return normalize(n);}
vec2 vboite(vec3 o,vec3 d){vec3 b=vec3(uVm.y*2.+.40,.56,uVm.z+.01),m=1./d,n=m*o,k=abs(m)*b,a=-n-k,z=-n+k;return vec2(max(max(a.x,a.y),a.z),min(min(z.x,z.y),z.z));}
/* vfro : part du pixel couverte quand le rayon frôle le bord (w = largeur d'un pixel à cette distance, par unité) ; les contours sont donc lisses */
float vfro;float touche(vec3 o,vec3 d,float w){vfro=0.;vec2 t=vboite(o,d);if(t.x>t.y||t.y<0.)return -1.;float x=max(t.x,0.),m=9.,mx=0.;for(int i=DEP;i<34;i++){float h=vol(o+d*x);if(h<m){m=h;mx=x;}if(h<.0022)break;x+=max(h*.92,.004);if(x>t.y)break;}vfro=m<.0022?1.:max(1.-m/(w*mx*1.3),0.);return vfro>0.?mx:-1.;}
float sort(vec3 o,vec3 d){float x=.03;for(int i=0;i<14;i++){float h=-vol(o+d*x);if(h<.004)break;x+=max(h,.012);}return x;}
`,
    /* règle les chiffres en volume : nb = compteur(), e = demi-épaisseur, r = arête */
    volume(u, nb, ecart = 1.19, e = .16, r = .035) { gl.uniform4f(u.uVn, ...nb.nb); gl.uniform4f(u.uVa, ...nb.na); gl.uniform4f(u.uVm, nb.m, ecart, e, r); },
    /* les chiffres affichés, et ceux d'avant pendant la transition ; jamais de transition pendant un geste */
    compteur() { let cle = ''; const c = { nb: [0, 0, 0, 0], na: [0, 0, 0, 0], m: 1, pas(dt) { const t = A.txt(); if (t !== cle) { const vif = !cle || A.tenu || A.elan || A.calme; c.na = vif ? T.quatre(t) : c.nb; c.m = vif ? 1 : 0; c.nb = T.quatre(t); cle = t; c.neuf?.(); } if (A.tenu || A.elan) c.m = 1; if (c.m < 1) c.m = Math.min(1, c.m + dt / .55); } }; return c; },
    /* les icônes : distance au milieu du trait (cases de 192, dessin de 24 unités sur 144 pixels, 8 par ligne) */
    icones(L, cle = 'ic') { if (ME[cle]) return ME[cle]; const l = Math.ceil(L.length / 8), H = l * 192, x = feuille(1536, H); x.lineCap = x.lineJoin = 'round'; L.forEach((d, i) => { x.save(); x.beginPath(); x.rect(i % 8 * 192, (i >> 3) * 192, 192, 192); x.clip(); x.translate(i % 8 * 192 + 24, (i >> 3) * 192 + 24); x.scale(6, 6); x.lineWidth = .34; x.stroke(new Path2D(d)); x.restore(); });
      return ME[cle] = envoieF(1536, H, lisse(distances(x.getImageData(0, 0, 1536, H).data, 1536, H, true), 1536, H), 1 / 144); },
    /* distance au trait de l'icône n (2 lignes), en parts de sa largeur ; q entre −.5 et .5 */
    ICO: `uniform sampler2D uIc;
float icone(vec2 q,float n){vec2 c=q*.75;if(abs(c.x)>.495||abs(c.y)>.495)return .27;return textureLod(uIc,vec2((mod(n,8.)+.5+c.x)/8.,(1.5-floor(n/8.+.001)+c.y)/2.),0.).r;}
`,
    /* texture en volume, calculée tranche par tranche par la carte graphique. fs reçoit p (0 à 1 dans les trois axes) et rend o. Refaite quand on l'appelle. */
    cube(n, fs, { rep = false, deux = false } = {}) { const g = M.prog(null, M.TETE + 'precision highp sampler3D;' + M.BRUIT + 'in vec2 v;out vec4 o;uniform float uZ;' + fs), t = M.pese(gl.createTexture(), n * n * n * (deux ? 2 : 1)), f = gl.createFramebuffer(), w = rep ? gl.REPEAT : gl.CLAMP_TO_EDGE; let fait = false;
      gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_3D, t); gl.texStorage3D(gl.TEXTURE_3D, 1, deux ? gl.RG8 : gl.R8, n, n, n); M.params(gl.TEXTURE_3D, [[gl.TEXTURE_MIN_FILTER, gl.LINEAR], [gl.TEXTURE_MAG_FILTER, gl.LINEAR], [gl.TEXTURE_WRAP_S, w], [gl.TEXTURE_WRAP_T, w], [gl.TEXTURE_WRAP_R, w]]);
      return { g, t, get fait() { return fait; }, peint(regle) { if (!M.pret(g)) return false; const u = M.sers(g); regle?.(u); gl.bindVertexArray(M.tri); gl.disable(gl.BLEND); gl.bindFramebuffer(gl.FRAMEBUFFER, f); gl.viewport(0, 0, n, n); for (let z = 0; z < n; z++) { gl.framebufferTextureLayer(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, t, 0, z); gl.uniform1f(u.uZ, (z + .5) / n); gl.drawArrays(gl.TRIANGLES, 0, 3); } return fait = true; }, libere() { M.jette(t, gl.deleteTexture); gl.deleteFramebuffer(f); } }; },
    /* « 16:28 » → [1, 6, 2, 8] */
    quatre: t => [t[0], t[1], t[3], t[4]].map(Number),
    norme: (...q) => { const l = Math.hypot(...q) || 1; return q.map(a => a / l); },
    /* L'astre qui éclaire à l'heure h : le soleil le jour, la lune la nuit. x va de l'est (−) à l'ouest (+), y monte ; j jour, c crépuscule. */
    astre(h) { const q = ((h % 24) + 24) % 24, l = A.LIS, j = A.jour(h), c = A.crep(h), s = (q - A.lever) / (A.coucher - A.lever), n = ((q < A.lever ? q + 24 : q) - A.coucher) / (24 - A.coucher + A.lever), jo = s > -.05 && s < 1.05, cl = x => Math.sin(Math.PI * Math.max(0, Math.min(1, x)));
      const f = jo ? s : n, az = (f - .5) * 2.1, el = jo ? .05 + .75 * cl(s) : .20 + .55 * cl(n), chaud = jo ? 1 - l(cl(s), .05, .75) : 0;
      return { soleil: jo, f, az, el, j, c, n: 1 - j, force: jo ? l(s, -.05, .06) * (1 - l(s, .95, 1.05)) : l(n, 0, .1) * (1 - l(n, .9, 1)), chaud, dir: [Math.sin(az) * Math.cos(el), Math.sin(el), Math.cos(az) * Math.cos(el)] }; } };
  return T;
};
/* VERRE : la matière des menus. Ce n'est pas un flou posé sur la page : chaque forme est une lentille épaisse, calculée par la carte graphique,
   qui dévie l'image de la scène, la disperse un peu sur la tranche, renvoie l'environnement et prend la lumière du même astre que la 3D.
   Une forme = un centre, une demi-taille, un arrondi, un biseau, une épaisseur ; plus une bulle (l'élément choisi) et un doigt qui l'enfonce. */
window.OrynVerre = (M, A) => {
  const { gl, TETE, PALETTE, BRUIT, TON, tex } = M, MARGE = 30;
  const g = M.prog(null, TETE + PALETTE + BRUIT + TON + `
out vec4 o;uniform sampler2D uX,uX1,uX2,uX3,uHa;uniform samplerCube uEnv;
uniform vec4 uF,uM,uN,uT,uB,uBb,uD,uL,uE,uPo,uG,uS,uSs;uniform mat3 uR;uniform float uTe;
/* uG genre, nombre, pas, réglage · uS goutte liée : centre, demi-taille · uSs arrondi, force du lien, rotation */
/* uF centre et demi-taille · uM arrondi, biseau, épaisseur, dépoli · uN carrure, présence, irisé, éclat · uT teinte · uB bulle · uBb arrondi, force, étirement · uD doigt · uL lumière · uE écran, finesse */
float coin(vec2 m,float n){return n>2.05?pow(pow(m.x,n)+pow(m.y,n),1./n):length(m);}
float boite(vec2 p,vec2 b,float r,float n){r=min(r,min(b.x,b.y));vec2 q=abs(p)-b+r;return min(max(q.x,q.y),0.)+coin(max(q,0.),n)-r;}
float smi(float a,float b,float k){float h=max(k-abs(a-b),0.)/k;return min(a,b)-h*h*k*.25;}
float hexa(vec2 p,float r){const vec3 k=vec3(-.8660254,.5,.57735);p=abs(p.yx);p-=2.*min(dot(k.xy,p),0.)*k.xy;p-=vec2(clamp(p.x,-k.z*r,k.z*r),r);return length(p)*sign(p.y);}
/* les corps possibles : 0 galet, 1 barre courbée, 2 chaîne d'hexagones, 3 lentilles qui fusionnent, 4 éclat taillé, 5 rail en perspective */
float corps(vec2 p){float g=uG.x;if(g<.5)return boite(p,uF.zw,uM.x,uN.x);
 if(g<1.5){float R=abs(uG.w);p.y*=sign(uG.w);vec2 q=vec2(R*atan(p.x,R-p.y),length(vec2(p.x,R-p.y))-R);return boite(vec2(q.x,q.y),uF.zw,uM.x,uN.x);}
 float n=uG.y;if(g<2.5){float i=clamp(floor(p.x/uG.z+n*.5),0.,n-1.),d=9e3;for(int k=DEP-1;k<2;k++){float j=i+float(k);if(j<0.||j>n-1.)continue;d=smi(d,hexa(p-vec2((j-(n-1.)*.5)*uG.z,0.),uG.w)-5.,10.);}return d;}
 if(g<3.5){float i=clamp(floor(p.x/uG.z+n*.5),0.,n-1.),d=9e3;for(int k=DEP-1;k<2;k++){float j=i+float(k);if(j<0.||j>n-1.)continue;float x=(j-(n-1.)*.5)*uG.z,e=uBb.y>.01?exp(-pow((x-uB.x)/(uG.z*.6),2.)):0.;d=smi(d,length(p-vec2(x,0.))-uG.w*(1.+.10*e),30.);}return d;}
 if(g<4.5){p.x+=p.y*uG.w*sign(p.x);return boite(p,uF.zw,uM.x,2.)*.94;}
 float e=1.+uG.w*(p.y/uF.w);p.x/=e;return boite(p,uF.zw,uM.x,uN.x);}
float forme(vec2 p){if(uSs.z!=0.){float s=sin(uSs.z),c=cos(uSs.z);p=vec2(p.x*c+p.y*s,-p.x*s+p.y*c);}float d=corps(p);if(uSs.y>.5)d=smi(d,boite(p-uS.xy,uS.zw,uSs.x,2.),uSs.y);if(uD.z>.01)d=smi(d,length(p-uD.xy)-uD.w,34.*uD.z);return d;}
/* l'image de la scène, plus ou moins dépolie */
vec3 flou(sampler2D x,vec2 q,vec2 e){return (textureLod(x,q+e*vec2(-.75,-.25),0.).rgb+textureLod(x,q+e*vec2(.25,-.75),0.).rgb+textureLod(x,q+e*vec2(.75,.25),0.).rgb+textureLod(x,q+e*vec2(-.25,.75),0.).rgb)*.25;}
vec3 vue(vec2 p,float l){vec2 q=clamp(vec2(p.x,uE.y-p.y)/uE.xy,.002,.998),u=1./(uE.xy*uE.z);if(l<.02)return textureLod(uX,q,0.).rgb;
 if(l<1.)return mix(textureLod(uX,q,0.).rgb,flou(uX1,q,u*2.),l);if(l<2.)return mix(flou(uX1,q,u*2.),flou(uX2,q,u*4.),l-1.);return mix(flou(uX2,q,u*4.),flou(uX3,q,u*8.),min(l-2.,1.));}
/* pente d'une goutte posée à plat : raide au bord, nulle au centre */
float pente(float x){float a=1.-x,b=1.-a*a*a*a;return min(a*a*a/pow(max(b,1e-3),.75),7.);}
float decal(float s,float e,float n){float t=atan(s);return e*tan(t-asin(sin(t)/n));}
float bul(vec2 k,float r){return uG.x>1.5&&uG.x<2.5?hexa(k,uB.w-4.)-4.:boite(k,uB.zw,r,2.);}
void main(){vec2 P=vec2(gl_FragCoord.x,uE.w-gl_FragCoord.y)/uE.z,p=P-uF.xy;float d=0.,om=0.,px=1./uE.z;vec2 n=vec2(0.);
 /* le contour : la même mesure au point, puis autour de lui pour la pente (ou plus haut, pour l'ombre) */
 for(int i=DEP;i<5;i++){vec2 e=i==0?vec2(0.):d>px?vec2(0.,-7.):i==1?vec2(.75,0.):i==2?vec2(-.75,0.):i==3?vec2(0.,.75):vec2(0.,-.75);float f=forme(p+e);if(i==0)d=f;else if(d>px){om=f;break;}else if(i==1)n.x+=f;else if(i==2)n.x-=f;else if(i==3)n.y+=f;else n.y-=f;}
 float ex=max(uN.y,0.);
 /* ombre portée : le verre est posé au-dessus de la scène */
 if(d>px){float a=(.34*exp(-max(om,0.)*.085)*step(0.,d))*ex;o=vec4(0.,0.,0.,a);return;}
 vec2 h=vec2(.75,0.);n/=max(length(n),1e-3);
 float x=sat(-d/uM.y),s=pente(x),dp=decal(s,uM.z,1.48);
 vec2 q=P-n*dp;float li=0.,bi=0.,bx=1.,bs=0.;vec2 bn=vec2(0.);
 if(uBb.y>.01){vec2 k=p-uB.xy;float r=uBb.x,db=bul(k,r);if(db<1.){bn=vec2(bul(k+h.xy,r)-bul(k-h.xy,r),bul(k+h.yx,r)-bul(k-h.yx,r));bn/=max(length(bn),1e-3);bx=sat(-db/13.);bs=pente(bx);bi=smoothstep(px,-px,db)*uBb.y;q-=(bn*decal(bs,15.,1.45)+k*.10)*bi;}li=smoothstep(1.5,.0,abs(db+.8))*uBb.y;}
 /* la tranche est claire et disperse ; le cœur est légèrement dépoli */
 float fl=uM.w*smoothstep(.15,1.,x)*(1.-.75*bi)+min(s*.45,1.2);vec2 di=n*dp*.085+bn*bs*bi*.55;
 vec3 c=vec3(0.);for(int i=DEP;i<3;i++){vec3 k=vue(q+di*float(i-1),fl);if(i==0)c.r=k.r;else if(i==1)c.g=k.g;else c.b=k.b;}
 {vec2 w=vec2(P.x,uE.y-P.y)/uE.xy;c=mix(c,texture(uHa,w).rgb,uPo.x);}
 float gr=dot(c,vec3(.2,.7,.1));c=max(mix(vec3(gr),c,1.22),0.);
 /* absorption : le verre fumé garde la couleur des hautes lumières mais calme les fonds clairs */
 c*=mix(1.,.62,uT.a);{float m=max(c.r,max(c.g,c.b)),k=mix(9.,.30,uT.a);c*=1./(1.+m/k*.55);}c=mix(c,uT.rgb,uT.a*mix(1.,.62,bi));
 /* fond trop clair derrière un texte : seul l'excès de lumière est retenu, la couleur reste */
 if(uSs.w>0.)c*=1./(1.+max(dot(c,vec3(.25,.65,.1))-.07,0.)*uSs.w*(1.-.6*x*x));
 vec3 N=normalize(vec3(n*s*.9+bn*bs*bi*.8,1.)),R=reflect(vec3(0.,0.,-1.),vec3(N.x,-N.y,N.z)),W=uR*R;float F=.035+.965*pow(1.-N.z,3.2);
 vec3 re=min(textureLod(uEnv,W,1.2).rgb,vec3(1.8));c+=re*F*.75*uN.w;
 /* liseré : une seule ligne de lumière, plus vive face à l'astre, irisée en Chrome */
 float bo=smoothstep(2.1,.2,abs(d+1.05)),fa=dot(n,uL.xy),an=atan(n.y,n.x)/TAU;vec3 ir=mix(vec3(1.),iris(an+uTe*.012+.1)*1.35,uN.z);
 float ec=.10+.95*pow(max(fa,0.),2.2)+.42*pow(max(-fa,0.),3.);c+=ir*bo*ec*uL.z*uN.w;c+=ir*exp(d*.20)*(.018+.10*pow(max(fa,0.),3.))*uL.z*uN.w;
 if(bi>0.||li>0.){float f2=dot(bn,uL.xy);c+=mix(vec3(1.),ir,.5)*li*(.12+.75*pow(max(f2,0.),2.)+.35*pow(max(-f2,0.),2.))*uL.z;c+=vec3(.030)*bi*(1.-.6*bx);}
 /* le doigt : la lumière s'allume sous lui et s'étale dans l'épaisseur */
 if(uD.z>.01){float r=length(p-uD.xy);c+=mix(vec3(1.),ir,.35)*uD.z*(.16*exp(-r*r/1100.)+.05*exp(-r*r/9000.));}
 {vec2 v=vec2(P.x/uE.x,P.y/uE.y)-.5;c*=1.-uPo.z*.55*smoothstep(.10,.62,dot(v,v));}
 c=ton(c*uPo.w);c+=(ign(gl_FragCoord.xy)-.5)/160.;
 float a=smoothstep(px*.6,-px*.6,d)*sat(ex);o=vec4(c*a,a);}`);

  const F = [], V = { progs: [g], F, doigt: null,
    /* o : {x,y,w,h} en pixels (coin haut gauche), r, et les réglages de matière ; tout peut changer à chaque image */
    forme(o) { const f = Object.assign({ x: 0, y: 0, w: 0, h: 0, r: 20, biseau: 16, epais: 26, depoli: 2.2, carre: 2, a: 1, teinte: .42, irise: 1, eclat: 1, bulle: null, z: 0, vu: true, genre: 0, nombre: 4, pas: 60, regle: 0, rot: 0, goutte: null, appui: new Ressort(0, 18, .7), dx: 0, dy: 0 }, o); F.push(f); F.sort((a, b) => a.z - b.z); return f; },
    retire(f) { const i = F.indexOf(f); if (i >= 0) F.splice(i, 1); },
    presse(f, x, y) { f.dx = x; f.dy = y; f.appui.va(1); }, relache() { F.forEach(f => f.appui.va(0)); },
    get bouge() { return F.some(f => f.vu && f.appui.bouge); },
    dessine() { const L = F.filter(f => f.vu && f.a > .004 && f.w > 2 && f.h > 2); if (!L.length) return; const u = (M.vise(null), M.sers(g)), d = gl.drawingBufferWidth / M.W, l = M.lumiere, ll = Math.hypot(l[0], l[1]) || 1, mt = A.matVerre;
      tex(0, M.im, u.uX); tex(1, M.D[0].T[0], u.uX1); tex(2, M.D[1].T[0], u.uX2); tex(3, M.D[2].T[0], u.uX3); tex(4, M.halo, u.uHa); gl.uniform4f(u.uE, M.W, M.H, d, gl.drawingBufferHeight); gl.uniformMatrix3fv(u.uR, false, M.base); gl.uniform1f(u.uTe, M.t);
      gl.uniform4f(u.uPo, M.post.halo, 0, M.post.vignette, M.post.expo); gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA); gl.enable(gl.SCISSOR_TEST); gl.bindVertexArray(M.tri);
      for (const f of L) { const p = f.appui.pas(M.dt), k = f.elastique === false ? 0 : p, w = f.w * (1 + .012 * k), h = f.h * (1 + .03 * k), cx = f.x + f.w / 2, cy = f.y + f.h / 2, G = f.goutte && f.goutte.a > .01 ? f.goutte : null, m = MARGE + 12 * Math.max(0, k) + (f.genre === 1 ? f.w * f.w / (8 * Math.abs(f.regle)) : 0) + Math.abs(Math.sin(f.rot)) * w * .5, gx = G ? G.x + G.w / 2 - cx : 0, gy = G ? G.y + G.h / 2 - cy : 0;
        const X0 = Math.min(-w / 2, G ? gx - G.w / 2 : 0) - m, X1 = Math.max(w / 2, G ? gx + G.w / 2 : 0) + m, Y0 = Math.min(-h / 2, G ? gy - G.h / 2 : 0) - m, Y1 = Math.max(h / 2, G ? gy + G.h / 2 : 0) + m;
        const x0 = Math.max(0, Math.floor((cx + X0) * d)), y0 = Math.max(0, Math.floor(gl.drawingBufferHeight - (cy + Y1) * d)); gl.scissor(x0, y0, Math.ceil((X1 - X0) * d), Math.ceil((Y1 - Y0) * d));
        gl.uniform4f(u.uG, f.genre, f.nombre, f.pas, f.regle || 1); gl.uniform4f(u.uS, gx, gy, G ? G.w / 2 : 1, G ? G.h / 2 : 1); gl.uniform4f(u.uSs, G ? G.r : 1, G ? Math.max(1, G.lien) : 0, f.rot, f.calme || 0);
        gl.uniform4f(u.uF, cx, cy, w / 2, h / 2); gl.uniform4f(u.uM, f.r, f.biseau, f.epais, f.depoli); gl.uniform4f(u.uN, f.carre, f.a, f.irise * mt[4], f.eclat); gl.uniform4f(u.uT, mt[0], mt[1], mt[2], f.teinte * mt[3]);
        const b = f.bulle; gl.uniform4f(u.uB, b ? b.x - cx : 0, b ? b.y - cy : 0, b ? b.w / 2 : 1, b ? b.h / 2 : 1); gl.uniform4f(u.uBb, b ? b.r : 1, b ? b.a : 0, 0, 0);
        gl.uniform4f(u.uD, f.dx - cx, f.dy - cy, Math.max(0, k), Math.min(f.h * .42, 30)); gl.uniform4f(u.uL, l[0] / ll, -l[1] / ll, f.lum ?? 1, 0); gl.drawArrays(gl.TRIANGLES, 0, 3); }
      gl.disable(gl.SCISSOR_TEST); } };
  return V;
};
