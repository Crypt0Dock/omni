/* Moteur des accueils 3D d'Oryn (Monolithes, Mercure, Calibre) et de la page de présentation. WebGL 2, sans bibliothèque.
   Chaque scène dessine en lumière réelle (valeurs > 1 permises) dans M.scene ; ici : halo, tons, grain, gestes, cadence.

   Hôte (opts) :  A       ce qu'il faut montrer (heure, rendez-vous, modules, ciel, palette) : voir A ci-dessous
                  actif() vrai si l'écran est visible ; sinon aucune image n'est calculée
                  fixe()  vrai si les animations sont réduites : une image seulement quand quelque chose change
                  incl()  inclinaison du téléphone [x, y] ou null
                  pret(), perdu(), mesure()
   A : h (heures continues depuis minuit, dépasse 24 le lendemain), txt() « 14:52 », EV[5] {a,b,t,cur} ou null, MODS[≤6] {id,n,v,p},
       lever, coucher, plu et nua (0–1, visés), direct (vrai pendant un voyage : le ciel suit l'heure sans rattrapage), pal[12], fond[3], mob, zone(), place(i,x,y,a,s), et(i,x,y,op,cur), touche(quoi, i) */
window.OrynScenes = [];
window.OrynMoteur3D = (cv, opts) => {
  const TAU = Math.PI * 2, A = opts.A;
  const gl = cv.getContext('webgl2', { antialias: false, alpha: false, depth: false, stencil: false, powerPreference: 'high-performance' });
  if (!gl) return null;
  const HDR = !!(gl.getExtension('EXT_color_buffer_float') || gl.getExtension('EXT_color_buffer_half_float'));
  gl.getExtension('OES_texture_float_linear');
  const PAR = gl.getExtension('KHR_parallel_shader_compile'), ANI = gl.getExtension('EXT_texture_filter_anisotropic');
  const FMT = HDR ? gl.RGBA16F : gl.RGBA8, TYP = HDR ? gl.HALF_FLOAT : gl.UNSIGNED_BYTE;

  /* ---------- morceaux de programme partagés ---------- */
  const TETE = `#version 300 es
precision highp float;precision highp int;precision highp sampler2D;
#define TAU 6.2831853
`;
  const BRUIT = `
float ha(vec3 p){p=fract(p*vec3(.1031,.1030,.0973));p+=dot(p,p.yxz+33.33);return fract((p.x+p.y)*p.z);}
float ha2(vec2 p){vec3 q=fract(vec3(p.xyx)*.1031);q+=dot(q,q.yzx+33.33);return fract((q.x+q.y)*q.z);}
float br(vec3 p){vec3 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(mix(ha(i),ha(i+vec3(1,0,0)),f.x),mix(ha(i+vec3(0,1,0)),ha(i+vec3(1,1,0)),f.x),f.y),mix(mix(ha(i+vec3(0,0,1)),ha(i+vec3(1,0,1)),f.x),mix(ha(i+vec3(0,1,1)),ha(i+vec3(1,1,1)),f.x),f.y),f.z);}
float br2(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(ha2(i),ha2(i+vec2(1,0)),f.x),mix(ha2(i+vec2(0,1)),ha2(i+vec2(1,1)),f.x),f.y);}
`;
  /* Les quatre couleurs de l'ambiance (Chrome : de la turquoise à l'or), et un studio photo : des panneaux de lumière dans une pièce noire.
     r = rugosité de la matière : plus elle est grande, plus les bords des panneaux sont flous. */
  const STUDIO = `
uniform vec3 uP[4];
#define C1 uP[0]
#define C2 uP[1]
#define C3 uP[2]
#define C4 uP[3]
vec3 iris(float t){t=fract(t)*4.;return t<1.?mix(C1,C2,t):t<2.?mix(C2,C3,t-1.):t<3.?mix(C3,C4,t-2.):mix(C4,C1,t-3.);}
float pan(vec3 d,vec3 n,vec3 u,float su,float sv,float r){float t=dot(d,n);if(t<.02)return 0.;vec3 v=cross(n,u);float a=abs(dot(d,u)/t),b=abs(dot(d,v)/t),e=.015+r*.75;
 return smoothstep(su+e,su-e,a)*smoothstep(sv+e,sv-e,b)/(1.+r*1.7);}
vec3 studio(vec3 d,float r){
 vec3 c=mix(vec3(.010,.011,.020),vec3(.045,.050,.085),smoothstep(-.6,1.,d.y));
 c+=vec3(1.,.98,.96)*4.6*pan(d,normalize(vec3(-.25,1.,.35)),normalize(vec3(1.,.25,0.)),1.5,.16,r);
 c+=vec3(.92,.96,1.)*2.2*pan(d,normalize(vec3(.9,.55,.65)),normalize(vec3(-.6,.1,.75)),.10,.95,r);
 c+=C1*5.2*pan(d,normalize(vec3(-1.,.05,.30)),normalize(vec3(.3,0.,1.)),.30,1.05,r);
 c+=C3*4.8*pan(d,normalize(vec3(.95,-.18,-.10)),normalize(vec3(.1,0.,1.)),.42,.80,r);
 c+=C2*5.6*pan(d,normalize(vec3(-.15,-.35,-1.)),normalize(vec3(1.,0.,0.)),1.7,.34,r);
 c+=C2*2.4*pan(d,normalize(vec3(.1,-1.,.45)),normalize(vec3(1.,0.,0.)),1.1,.30,r);
 c+=C4*4.2*pan(d,normalize(vec3(.55,.25,-.9)),normalize(vec3(.9,0.,.5)),.16,.55,r);
 return c;}
`;
  const PLEIN = '#version 300 es\nin vec2 p;out vec2 v;void main(){v=p*.5+.5;gl_Position=vec4(p,0.,1.);}';

  /* ---------- outils ---------- */
  const L = [];
  function prog(vs, fs, tf) {
    const p = gl.createProgram(), S = [[gl.VERTEX_SHADER, vs || PLEIN], [gl.FRAGMENT_SHADER, fs]].map(([k, s]) => { const o = gl.createShader(k); gl.shaderSource(o, s); gl.compileShader(o); gl.attachShader(p, o); return o; });
    if (tf) gl.transformFeedbackVaryings(p, tf, gl.SEPARATE_ATTRIBS);
    if (!vs) gl.bindAttribLocation(p, 0, 'p');
    gl.linkProgram(p); const o = { p, S, u: {}, pret: false }; L.push(o); return o;
  }
  /* true quand tous les programmes de la liste sont prêts ; sans bloquer la page si le navigateur compile en parallèle */
  function prets(list) {
    for (const o of list) { if (o.pret) continue; if (PAR && !gl.getProgramParameter(o.p, PAR.COMPLETION_STATUS_KHR)) return false;
      if (!gl.getProgramParameter(o.p, gl.LINK_STATUS)) { console.error('programme', o.S.map(s => gl.getShaderInfoLog(s)).join(' ') || gl.getProgramInfoLog(o.p)); throw Error('programme graphique refusé'); }
      const n = gl.getProgramParameter(o.p, gl.ACTIVE_UNIFORMS); for (let i = 0; i < n; i++) { const a = gl.getActiveUniform(o.p, i).name.replace('[0]', ''); o.u[a] = gl.getUniformLocation(o.p, a); } o.pret = true; }
    return true;
  }
  function cible(w, h, { n = 1, prof = false, fmt = FMT, typ = TYP, lin = true, ms = 0 } = {}) {
    const f = gl.createFramebuffer(), T = [], X = []; gl.bindFramebuffer(gl.FRAMEBUFFER, f);
    for (let i = 0; i < n; i++) { const t = gl.createTexture(); gl.bindTexture(gl.TEXTURE_2D, t); gl.texImage2D(gl.TEXTURE_2D, 0, fmt, w, h, 0, gl.RGBA, typ, null);
      for (const [k, v] of [[gl.TEXTURE_MIN_FILTER, lin ? gl.LINEAR : gl.NEAREST], [gl.TEXTURE_MAG_FILTER, lin ? gl.LINEAR : gl.NEAREST], [gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE]]) gl.texParameteri(gl.TEXTURE_2D, k, v);
      gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0 + i, gl.TEXTURE_2D, t, 0); T.push(t); }
    let m = null;
    if (ms) { m = gl.createFramebuffer(); gl.bindFramebuffer(gl.FRAMEBUFFER, m); const c = gl.createRenderbuffer(), d = gl.createRenderbuffer(), k = Math.min(ms, gl.getParameter(gl.MAX_SAMPLES)); gl.bindRenderbuffer(gl.RENDERBUFFER, c); gl.renderbufferStorageMultisample(gl.RENDERBUFFER, k, fmt, w, h); gl.framebufferRenderbuffer(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.RENDERBUFFER, c);
      gl.bindRenderbuffer(gl.RENDERBUFFER, d); gl.renderbufferStorageMultisample(gl.RENDERBUFFER, k, gl.DEPTH_COMPONENT24, w, h); gl.framebufferRenderbuffer(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.RENDERBUFFER, d); X.push(c, d); }
    else if (prof) { const d = gl.createRenderbuffer(); gl.bindRenderbuffer(gl.RENDERBUFFER, d); gl.renderbufferStorage(gl.RENDERBUFFER, gl.DEPTH_COMPONENT24, w, h); gl.framebufferRenderbuffer(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.RENDERBUFFER, d); X.push(d); }
    return { f, m, T, X, w, h };
  }
  const libere = c => { if (!c) return; c.T.forEach(t => gl.deleteTexture(t)); c.X.forEach(r => gl.deleteRenderbuffer(r)); gl.deleteFramebuffer(c.f); if (c.m) gl.deleteFramebuffer(c.m); };
  const tri = gl.createVertexArray(); gl.bindVertexArray(tri); { const b = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, b); gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW); gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0); } gl.bindVertexArray(null);
  const vise = (c, ms) => { gl.bindFramebuffer(gl.FRAMEBUFFER, c ? (ms && c.m) || c.f : null); gl.viewport(0, 0, c ? c.w : cv.width, c ? c.h : cv.height); };
  const tex = (n, t, u) => { gl.activeTexture(gl.TEXTURE0 + n); gl.bindTexture(gl.TEXTURE_2D, t); gl.uniform1i(u, n); };
  const plein = (g, c, f) => { gl.useProgram(g.p); vise(c); f?.(g.u); gl.bindVertexArray(tri); gl.drawArrays(gl.TRIANGLES, 0, 3); };
  /* texture peinte avec un canvas 2D : texte gravé, cadrans */
  function toile(w, h, { mip = true } = {}) { const c = document.createElement('canvas'); c.width = w; c.height = h; const x = c.getContext('2d'), t = gl.createTexture();
    gl.bindTexture(gl.TEXTURE_2D, t); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, mip ? gl.LINEAR_MIPMAP_LINEAR : gl.LINEAR);
    if (ANI) gl.texParameterf(gl.TEXTURE_2D, ANI.TEXTURE_MAX_ANISOTROPY_EXT, 8);
    return { c, x, t, envoie() { gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, t); gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, true); gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, true); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, c); if (mip) gl.generateMipmap(gl.TEXTURE_2D); gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, false); gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, false); } }; }

  /* Les 60 couples de chiffres (00 à 59), peints une seule fois : l'heure change sans renvoyer d'image à la carte graphique.
     q = place dans la case (0 au centre, 1 = la case entière), n = le nombre, l = niveau de flou. Les chiffres occupent les trois quarts de la largeur de la case. */
  const COUPLE = `uniform sampler2D uCo;
float couple(vec2 q,float n,float l){if(abs(q.x)>.5||abs(q.y)>.5)return 0.;return textureLod(uCo,vec2(mod(n,6.)+.5+q.x,9.5-floor(n/6.+.001)+q.y)/vec2(6.,10.),l).r;}
`;
  let CO = null;
  function couples() { if (CO) return CO; const c = document.createElement('canvas'); c.width = 1920; c.height = 2000; const x = c.getContext('2d'); x.fillStyle = '#000'; x.fillRect(0, 0, 1920, 2000); x.font = '400 100px Michroma'; const em = 240 / x.measureText('00').width; x.font = `400 ${em * 100}px Michroma`; x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillStyle = '#fff';
    for (let n = 0; n < 60; n++) x.fillText(String(n).padStart(2, '0'), n % 6 * 320 + 160, Math.floor(n / 6) * 200 + 100);
    const t = gl.createTexture(); gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, t); for (const [k, v] of [[gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE], [gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR]]) gl.texParameteri(gl.TEXTURE_2D, k, v);
    gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, true); gl.pixelStorei(gl.UNPACK_ALIGNMENT, 1); gl.texImage2D(gl.TEXTURE_2D, 0, gl.R8, gl.RED, gl.UNSIGNED_BYTE, c); gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, false); gl.pixelStorei(gl.UNPACK_ALIGNMENT, 4); gl.generateMipmap(gl.TEXTURE_2D); return CO = { t, em }; }

  /* ---------- halo et rendu final ---------- */
  const BAISSE = prog(null, TETE + `in vec2 v;out vec4 o;uniform sampler2D x;uniform vec2 d;uniform float s;
void main(){vec3 c=texture(x,v).rgb*4.+texture(x,v+d*vec2(1.,1.)).rgb+texture(x,v+d*vec2(-1.,1.)).rgb+texture(x,v+d*vec2(1.,-1.)).rgb+texture(x,v+d*vec2(-1.,-1.)).rgb;c/=8.;
 if(s>0.){c=min(c,vec3(24.));float l=max(c.r,max(c.g,c.b));c*=smoothstep(s*.55,s*1.6,l);}o=vec4(max(c,0.),1.);}`);
  const MONTE = prog(null, TETE + `in vec2 v;out vec4 o;uniform sampler2D x;uniform vec2 d;uniform float g;
void main(){vec3 c=vec3(0.);c+=texture(x,v+vec2(-2.,0.)*d).rgb+texture(x,v+vec2(2.,0.)*d).rgb+texture(x,v+vec2(0.,2.)*d).rgb+texture(x,v+vec2(0.,-2.)*d).rgb;
 c+=2.*(texture(x,v+vec2(-1.,1.)*d).rgb+texture(x,v+vec2(1.,1.)*d).rgb+texture(x,v+vec2(-1.,-1.)*d).rgb+texture(x,v+vec2(1.,-1.)*d).rgb);o=vec4(c/12.*g,1.);}`);
  const FIN = prog(null, TETE + BRUIT + `in vec2 v;out vec4 o;uniform sampler2D x,b;uniform vec4 k,f;uniform float t;
vec3 ton(vec3 c){c*=.82;return clamp((c*(2.51*c+.03))/(c*(2.43*c+.59)+.14),0.,1.);}
void main(){vec2 q=v-.5;float e=dot(q,q);vec2 a=q*e*k.y;vec3 c=vec3(texture(x,v-a).r,texture(x,v).g,texture(x,v+a).b);
 c+=texture(b,v).rgb*k.x;c*=1.-k.z*smoothstep(.12,.62,e);c=pow(ton(c*k.w),vec3(1./2.2));
 c+=(ha2(gl_FragCoord.xy+fract(t)*71.)-.5)/110.;c=mix(f.rgb,c,smoothstep(0.,1.,min(1.,v.y/max(f.w,1e-4))));o=vec4(c,1.);}`);   // le bas de l'image se fond dans la page

  const M = { gl, HDR, TETE, BRUIT, STUDIO, prog, prets, cible, libere, vise, tex, plein, tri, toile, couples, COUPLE, A, incl: [0, 0], ent: 1, W: 1, H: 1, w: 1, h: 1, q: 1, dpr: 1, t: 0, dt: 0, plu: 0, nua: .4, scene: null,
    post: { halo: .55, seuil: 1., frange: .010, vignette: .55, expo: 1. }, ech: 1, ms: 0, prof: false };
  let N = [], X = null, raf = 0, dern = 0, vif = 0, act = 0, moy = 0, nb = 0, change = 0, ref = null, fige = false, dimW = 0, dimH = 0, mort = false;
  function taille(force) {
    const d = Math.min(2, devicePixelRatio || 1); if (!dimW) return;
    M.W = dimW; M.H = dimH; const W = Math.round(dimW * d), H = Math.round(dimH * d), k = Math.min(1, Math.sqrt(M.pix * (A.mob ? .7 : 1) / (W * H))) * M.q, w = Math.max(2, Math.round(W * k)), h = Math.max(2, Math.round(H * k));
    if (cv.width !== W || cv.height !== H) { cv.width = W; cv.height = H; }
    if (force || M.w !== w || M.h !== h || !M.scene) { M.w = w; M.h = h; M.dpr = w / dimW; libere(M.scene); N.forEach(libere); M.scene = cible(w, h, { prof: M.prof, ms: M.ms });
      N = []; let a = w, b = h; for (let i = 0; i < 6 && Math.min(a, b) > 12; i++) { a = Math.max(2, a >> 1); b = Math.max(2, b >> 1); N.push(cible(a, b)); } }
    X?.taille?.(); reveille(); }
  M.pix = 1.5e6;
  function rend() {
    gl.disable(gl.BLEND); gl.disable(gl.DEPTH_TEST); gl.disable(gl.CULL_FACE);
    X.dessine(M);
    gl.disable(gl.BLEND); gl.disable(gl.DEPTH_TEST); gl.disable(gl.CULL_FACE); gl.depthMask(true);
    if (M.scene.m) { gl.bindFramebuffer(gl.READ_FRAMEBUFFER, M.scene.m); gl.bindFramebuffer(gl.DRAW_FRAMEBUFFER, M.scene.f); gl.blitFramebuffer(0, 0, M.w, M.h, 0, 0, M.w, M.h, gl.COLOR_BUFFER_BIT, gl.NEAREST); }
    let s = M.scene; N.forEach((c, i) => { plein(BAISSE, c, u => { tex(0, s.T[0], u.x); gl.uniform2f(u.d, 1 / s.w, 1 / s.h); gl.uniform1f(u.s, i ? 0 : M.post.seuil); }); s = c; });
    gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE); for (let i = N.length - 1; i > 0; i--) plein(MONTE, N[i - 1], u => { tex(0, N[i].T[0], u.x); gl.uniform2f(u.d, .5 / N[i].w, .5 / N[i].h); gl.uniform1f(u.g, .92); }); gl.disable(gl.BLEND);
    plein(FIN, null, u => { tex(0, M.scene.T[0], u.x); tex(1, N[0].T[0], u.b); gl.uniform4f(u.f, ...A.fond, (A.fondu || 0) / M.H); gl.uniform4f(u.k, M.post.halo / N.length * 2, M.post.frange, M.post.vignette, M.post.expo); gl.uniform1f(u.t, M.t); });
  }
  /* Cadence : tout pendant un geste, un voyage ou l'entrée en scène ; 30 images/s au repos, 15 après une minute sans toucher ; rien si on ne voit pas l'écran. */
  function image(t) {
    raf = 0; if (mort || !X || !opts.actif()) { dern = 0; return; }
    const f = opts.fixe(), v = t < vif || M.ent < 1 && !f; if (!f || v || !M.lance) raf = requestAnimationFrame(image);
    if (!prets([BAISSE, MONTE, FIN]) || !prets(X.progs)) return;
    if (M.lance && !v && (f || t - dern < (t - act > 6e4 ? 62 : 30))) return;
    const ms = dern ? t - dern : 16, dt = Math.min(.05, ms / 1e3); dern = t; if (!M.scene) taille(); if (!M.scene) return;
    if (X.pal !== A.pal) { X.pal = A.pal; for (const g of X.progs) if (g.u.uP) { gl.useProgram(g.p); gl.uniform3fv(g.u.uP, A.pal); } }
    M.dt = dt; if (!f) M.t += dt; else M.t ||= 3; M.ent = f ? 1 : Math.min(1, M.ent + Math.min(dt, .034) / 1.7);
    const l = !M.lance || f || A.direct ? 1 : 1 - Math.exp(-dt * 2.2); M.plu += (A.plu - M.plu) * l; M.nua += (A.nua - M.nua) * l;
    const q = !f && opts.incl?.() || [Math.sin(M.t * .21) * .35, Math.sin(M.t * .17 + 1) * .3], kq = 1 - Math.exp(-dt * 5); M.incl[0] += (q[0] - M.incl[0]) * kq; M.incl[1] += (q[1] - M.incl[1]) * kq;
    gestes(dt); rend(); if (G.bas || Math.abs(G.vy) + Math.abs(G.vp) > .02 || X.bouge?.()) vif = Math.max(vif, t + 120);
    if (!M.lance) { M.lance = true; cv.classList.add('pret'); opts.pret?.(); }
    cadence(ms, v ? 17 : 34, t); }
  /* Une machine qui peine perd en finesse, jamais en fluidité ; si cela n'aide pas (économie d'énergie à 30 images/s), on revient. */
  function cadence(ms, but, t) { if (fige || ms > 140 || t - change < 1500 || M.ent < 1) return; moy += (ms / but - moy) * .07; if (++nb < 45) return; nb = 0; if (moy < 1.4) return;
    if (ref && moy > ref.m * .92) { M.q = ref.q; fige = true; } else if (M.q > .5) { ref = { m: moy, q: M.q }; M.q *= .8; } else fige = true; moy = 1; change = t; taille(true); }
  const lance = () => { if (!raf && !mort && X) raf = requestAnimationFrame(image); };
  const reveille = (ms = 60) => { vif = Math.max(vif, performance.now() + ms); lance(); };
  M.reveille = reveille; M.lancer = lance; M.stop = () => { cancelAnimationFrame(raf); raf = 0; dern = 0; };
  addEventListener('pointerdown', () => { act = performance.now(); }, { passive: true });

  /* ---------- gestes : une prise en main avec élan, un ressort qui ramène à la pose de lecture ---------- */
  const G = M.g = { x: 0, y: 0, X: 0, Y: 0, bas: false, force: 0, yaw: 0, pit: 0, vy: 0, vp: 0, dx: 0, dy: 0, dernier: -9, bornes: [1.2, .6], ressort: 6 };
  function gestes(dt) { const t = performance.now() / 1e3; G.force += ((G.bas ? 1 : 0) - G.force) * (1 - Math.exp(-dt * (G.bas ? 9 : 4)));
    if (!G.bas) { const r = Math.max(0, Math.min(1, (t - G.dernier - .25) / 1.2)) * G.ressort; G.vy += (-G.yaw * r - G.vy * 2.4) * dt; G.vp += (-G.pit * r - G.vp * 2.4) * dt; G.yaw += G.vy * dt; G.pit += G.vp * dt; }
    const [a, b] = G.bornes; if (Math.abs(G.yaw) > a) { G.yaw = Math.sign(G.yaw) * a; G.vy *= -.2; } if (Math.abs(G.pit) > b) { G.pit = Math.sign(G.pit) * b; G.vp *= -.2; } }
  let id = null, px = 0, py = 0, tp = 0, x0 = 0, y0 = 0, bouge = false;
  const pos = e => { const r = cv.getBoundingClientRect(); G.X = e.clientX - r.left; G.Y = e.clientY - r.top; G.x = G.X / r.width * 2 - 1; G.y = 1 - G.Y / r.height * 2; };
  cv.addEventListener('pointerdown', e => { if (id !== null) return; id = e.pointerId; try { cv.setPointerCapture(id); } catch (_) {} pos(e); G.bas = true; bouge = false; reveille(400); px = x0 = e.clientX; py = y0 = e.clientY; tp = e.timeStamp; G.vy = G.vp = 0; X?.appui?.(G); });
  addEventListener('pointermove', e => { if (e.pointerId !== id) { if (e.pointerType === 'mouse' && e.target === cv) { pos(e); X?.survol?.(G); } return; } pos(e); const dx = e.clientX - px, dy = e.clientY - py, dt = Math.max(4, e.timeStamp - tp) / 1e3; px = e.clientX; py = e.clientY; tp = e.timeStamp;
    if (!bouge && Math.hypot(e.clientX - x0, e.clientY - y0) > 7) bouge = true; if (!bouge) return; G.dernier = performance.now() / 1e3;
    if (X?.glisse?.(dx, dy, dt, G)) return; const k = 3.2 / Math.min(M.W, M.H, 700); G.yaw += dx * k; G.pit += dy * k; G.vy += (dx * k / dt - G.vy) * .35; G.vp += (dy * k / dt - G.vp) * .35; }, { passive: true });
  const fin = e => { if (e.pointerId !== id) return; id = null; G.bas = false; G.dernier = performance.now() / 1e3; if (!bouge && e.type === 'pointerup') X?.touche?.(G); X?.lache?.(G, bouge); };
  addEventListener('pointerup', fin); addEventListener('pointercancel', fin);
  document.addEventListener('visibilitychange', () => { if (!document.hidden) lance(); });
  const regle = new ResizeObserver(L => { const r = L[L.length - 1].contentRect; if (!r.width) return; dimW = r.width; dimH = r.height; opts.mesure?.(); if (X) taille(); }); regle.observe(cv);
  M.mesure = () => { if (X && dimW) { X.taille?.(); reveille(); } };
  cv.addEventListener('webglcontextlost', e => { e.preventDefault(); mort = true; regle.disconnect(); opts.perdu?.(); });

  /* Changer d'accueil : on libère l'ancien, on installe le nouveau dans le même contexte graphique. */
  M.montre = (fab, entree = true) => { X?.libere?.(); cv.classList.remove('pret'); M.lance = false; M.q = 1; moy = 1; nb = 0; ref = null; fige = false; change = performance.now(); M.ent = entree && !opts.fixe() ? 0 : 1; Object.assign(M.post, { halo: .55, seuil: 1., frange: .010, vignette: .55, expo: 1. }); M.ms = 0; M.prof = false; M.pix = 1.5e6;
    Object.assign(G, { yaw: 0, pit: 0, vy: 0, vp: 0, force: 0, bornes: [1.2, .6], ressort: 6 }); libere(M.scene); M.scene = null; X = null; const x = fab(M, A); X = x; if (dimW) taille(true); lance(); return x; };
  M.jour = h => { h = (h % 24 + 24) % 24; const s = (x, a, b) => { const k = Math.max(0, Math.min(1, (x - a) / (b - a))); return k * k * (3 - 2 * k); }; return s(h, A.lever - .7, A.lever + 1) * (1 - s(h, A.coucher - 1, A.coucher + .7)); };
  M.crep = h => { h = (h % 24 + 24) % 24; return Math.min(1, Math.exp(-(((h - A.coucher) / .8) ** 2)) + Math.exp(-(((h - A.lever) / .8) ** 2))); };
  M.lisse = (x, a, b) => { const k = Math.max(0, Math.min(1, (x - a) / (b - a))); return k * k * (3 - 2 * k); };
  M.TAU = TAU; return M;
};
/* petites matrices 4 × 4 (colonnes d'abord) */
window.Mat = {
  mul(a, b) { const o = new Float32Array(16); for (let c = 0; c < 4; c++) for (let r = 0; r < 4; r++) o[c * 4 + r] = a[r] * b[c * 4] + a[4 + r] * b[c * 4 + 1] + a[8 + r] * b[c * 4 + 2] + a[12 + r] * b[c * 4 + 3]; return o; },
  id: () => new Float32Array([1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1]),
  tr: (x, y, z) => new Float32Array([1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, x, y, z, 1]),
  ech: (x, y, z) => new Float32Array([x, 0, 0, 0, 0, y, 0, 0, 0, 0, z, 0, 0, 0, 0, 1]),
  rx(a) { const c = Math.cos(a), s = Math.sin(a); return new Float32Array([1, 0, 0, 0, 0, c, s, 0, 0, -s, c, 0, 0, 0, 0, 1]); },
  ry(a) { const c = Math.cos(a), s = Math.sin(a); return new Float32Array([c, 0, -s, 0, 0, 1, 0, 0, s, 0, c, 0, 0, 0, 0, 1]); },
  rz(a) { const c = Math.cos(a), s = Math.sin(a); return new Float32Array([c, s, 0, 0, -s, c, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1]); },
  persp(f, a, n, l) { return new Float32Array([f / a, 0, 0, 0, 0, f, 0, 0, 0, 0, (l + n) / (n - l), -1, 0, 0, 2 * l * n / (n - l), 0]); },
  pt(m, x, y, z, w = 1) { return [0, 1, 2, 3].map(i => m[i] * x + m[4 + i] * y + m[8 + i] * z + m[12 + i] * w); },
  suite(...L) { return L.reduce((a, b) => Mat.mul(a, b)); },
};
