/* Moteur 3D des pages d'accueil d'Oryn. WebGL2 sans bibliothèque.
   Un fond calculé (propre à chaque page), un téléphone en volume qui affiche les vrais écrans, un anneau de verre
   qui plie ce qui se trouve derrière lui, puis un halo. Le défilement choisit la pose, l'inertie fait le reste. */
window.Moteur=(cv,opt)=>{
  const D=document,R=D.documentElement,TAU=Math.PI*2,calme=matchMedia('(prefers-reduced-motion: reduce)'),mob=()=>innerWidth<=760;
  const gl=cv.getContext('webgl2',{antialias:false,alpha:false,depth:false,powerPreference:'high-performance'});
  if(!gl){R.classList.add('sans3d');return null}
  /* ---------- petites maths ---------- */
  const mul=(a,b)=>{const o=new Float32Array(16);for(let c=0;c<4;c++)for(let r=0;r<4;r++)o[c*4+r]=a[r]*b[c*4]+a[4+r]*b[c*4+1]+a[8+r]*b[c*4+2]+a[12+r]*b[c*4+3];return o};
  const pose=(x,y,z,yaw,pit,rol,s)=>{const cy=Math.cos(yaw),sy=Math.sin(yaw),cx=Math.cos(pit),sx=Math.sin(pit),cz=Math.cos(rol),sz=Math.sin(rol);
    const Z=[cz,sz,0,0,-sz,cz,0,0,0,0,1,0,0,0,0,1],X=[1,0,0,0,0,cx,sx,0,0,-sx,cx,0,0,0,0,1],Y=[cy,0,-sy,0,0,1,0,0,sy,0,cy,0,0,0,0,1];
    const m=mul(Z,mul(X,Y));for(let i=0;i<12;i++)m[i]*=s;m[12]=x;m[13]=y;m[14]=z;return m};
  const hex=h=>[1,3,5].map(i=>parseInt(h.slice(i,i+2),16)/255);
  /* ---------- formes ---------- */
  const forme=(P,N,I)=>{const v=gl.createVertexArray();gl.bindVertexArray(v);[P,N].forEach((A,k)=>{const b=gl.createBuffer();gl.bindBuffer(gl.ARRAY_BUFFER,b);gl.bufferData(gl.ARRAY_BUFFER,new Float32Array(A),gl.STATIC_DRAW);gl.enableVertexAttribArray(k);gl.vertexAttribPointer(k,3,gl.FLOAT,false,0,0)});
    const e=gl.createBuffer();gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER,e);gl.bufferData(gl.ELEMENT_ARRAY_BUFFER,new Uint16Array(I),gl.STATIC_DRAW);gl.bindVertexArray(null);return{v,n:I.length}};
  const PW=.5,PH=1.055,PR=.158,PE=.052;
  const telephone=()=>{const P=[],N=[],I=[],C=[],K=18;[[1,1,0],[-1,1,1],[-1,-1,2],[1,-1,3]].forEach(([sx,sy,q])=>{for(let i=0;i<=K;i++){const a=(q+i/K)*Math.PI/2;C.push([sx*(PW-PR),sy*(PH-PR),Math.cos(a),Math.sin(a)])}});
    const n=C.length,prof=[];const B=.03;for(let i=0;i<=8;i++){const a=i/8*Math.PI/2;prof.push([PR-B+B*Math.sin(a),PE-B+B*Math.cos(a),Math.sin(a),Math.cos(a)])}for(let i=0;i<=8;i++){const a=i/8*Math.PI/2;prof.push([PR-B+B*Math.cos(a),-PE+B-B*Math.sin(a),Math.cos(a),-Math.sin(a)])}
    prof.forEach(([r,z,nr,nz])=>C.forEach(([cx,cy,dx,dy])=>{P.push(cx+dx*r,cy+dy*r,z);N.push(dx*nr,dy*nr,nz)}));
    for(let j=0;j<prof.length-1;j++)for(let i=0;i<n;i++){const a=j*n+i,b=j*n+(i+1)%n,c=a+n,d=b+n;I.push(a,c,b,b,c,d)}
    [[0,1],[prof.length-1,-1]].forEach(([j,s])=>{const k=P.length/3;P.push(0,0,s*PE);N.push(0,0,s);const o=P.length/3;for(let i=0;i<n;i++){P.push(P[(j*n+i)*3],P[(j*n+i)*3+1],s*PE);N.push(0,0,s)}for(let i=0;i<n;i++){const a=o+i,b=o+(i+1)%n;s>0?I.push(k,a,b):I.push(k,b,a)}});return forme(P,N,I)};
  const HW=.085,HD=.075,RR=.05,RA=1;
  const anneau=()=>{const P=[],N=[],I=[],S=220,pr=[];[[1,1,0],[-1,1,1],[-1,-1,2],[1,-1,3]].forEach(([sx,sy,q])=>{for(let i=0;i<=9;i++){const a=(q+i/9)*Math.PI/2;pr.push([sx*(HW-RR)+RR*Math.cos(a),sy*(HD-RR)+RR*Math.sin(a),Math.cos(a),Math.sin(a)])}});const n=pr.length;
    for(let s=0;s<=S;s++){const a=s/S*TAU,c=Math.cos(a),d=Math.sin(a);pr.forEach(([r,z,nr,nz])=>{P.push((RA+r)*c,(RA+r)*d,z);N.push(nr*c,nr*d,nz)})}
    for(let s=0;s<S;s++)for(let i=0;i<n;i++){const a=s*n+i,b=s*n+(i+1)%n;I.push(a,a+n,b,b,a+n,b+n)}return forme(P,N,I)};
  const perle=()=>{const P=[],N=[],I=[],A=24,B=32;for(let i=0;i<=A;i++)for(let j=0;j<=B;j++){const t=i/A*Math.PI,f=j/B*TAU,v=[Math.sin(t)*Math.cos(f),Math.cos(t),Math.sin(t)*Math.sin(f)];P.push(...v);N.push(...v)}for(let i=0;i<A;i++)for(let j=0;j<B;j++){const a=i*(B+1)+j,b=a+B+1;I.push(a,a+1,b,b,a+1,b+1)}return forme(P,N,I)};
  /* ---------- programmes ---------- */
  const BASE=`#version 300 es
precision highp float;precision highp sampler2D;
uniform vec3 c1,c2,c3,c4;uniform float uT,uJ;
float h1(vec3 p){return fract(sin(dot(p,vec3(12.99,78.23,37.72)))*43758.55);}
float ns(vec3 p){vec3 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);
 return mix(mix(mix(h1(i),h1(i+vec3(1,0,0)),f.x),mix(h1(i+vec3(0,1,0)),h1(i+vec3(1,1,0)),f.x),f.y),mix(mix(h1(i+vec3(0,0,1)),h1(i+vec3(1,0,1)),f.x),mix(h1(i+vec3(0,1,1)),h1(i+vec3(1,1,1)),f.x),f.y),f.z);}
float sp(vec3 d,vec3 a,float w){return exp(-(1.-dot(d,normalize(a)))/w);}
/* Le studio : deux grands panneaux blancs, un filet, et les lumières de couleur de l'ambiance. */
vec3 studio(vec3 d,float flou){
 vec3 o=c1*sp(d,vec3(-1.,-.25,.35),.20)*1.25+c3*sp(d,vec3(.95,.55,.25),.18)*1.2+c2*sp(d,vec3(.1,-1.,.2),.22)*1.0+c2*sp(d,vec3(-.35,.95,.1),.12)*.6+c4*sp(d,vec3(1.,-.45,-.1),.05)*.8;
 float a=smoothstep(.50-flou,.56+flou,d.y+d.x*.18)*smoothstep(.96+flou,.88-flou,d.y+d.x*.18)*smoothstep(-.75,.1,d.z);
 o+=vec3(.95,.97,1.)*a*.85;
 float l=abs(d.x*.92-d.y*.28+.62);o+=vec3(1.)*.8*exp(-l*l/(.0022+flou*.03))*smoothstep(-.8,.2,d.y);
 return o+vec3(.72,.82,.95)*uJ*(.35+.35*d.y);}`;
  const VQ=`#version 300 es
in vec2 p;out vec2 v;void main(){v=p*.5+.5;gl_Position=vec4(p,0.,1.);}`;
  const VM=`#version 300 es
layout(location=0)in vec3 p;layout(location=1)in vec3 n;uniform mat4 uM,uP;out vec3 L,W,Nl,Nw;
void main(){vec4 w=uM*vec4(p,1.);L=p;W=w.xyz;Nl=n;Nw=mat3(uM)*n;gl_Position=uP*w;}`;
  const prog=(vs,fs)=>{const p=gl.createProgram(),s=[[gl.VERTEX_SHADER,vs],[gl.FRAGMENT_SHADER,fs]].map(([t,x])=>{const o=gl.createShader(t);gl.shaderSource(o,x);gl.compileShader(o);gl.attachShader(p,o);return o});gl.bindAttribLocation(p,0,'p');gl.linkProgram(p);return{p,s,u:{}}};
  const fini=o=>{if(!gl.getProgramParameter(o.p,gl.LINK_STATUS)){const e=o.s.map(s=>gl.getShaderInfoLog(s)).join('\n')||gl.getProgramInfoLog(o.p);throw new Error(e)}const n=gl.getProgramParameter(o.p,gl.ACTIVE_UNIFORMS);for(let i=0;i<n;i++){const a=gl.getActiveUniform(o.p,i).name.replace('[0]','');o.u[a]=gl.getUniformLocation(o.p,a)}return o};
  const FP=BASE+`in vec3 L,W,Nl,Nw;out vec4 o;uniform sampler2D uA,uB;uniform float uMx,uD,uLum,uRg;uniform vec3 uS;uniform mat4 uA2;
float rr(vec2 p,vec2 b,float r){vec2 d=abs(p)-b+r;return length(max(d,0.))+min(max(d.x,d.y),0.)-r;}
float ombre(){if(uRg<.01)return 1.;mat3 m=mat3(uA2);float s=length(m[0]);vec3 q=transpose(m)*(W-uA2[3].xyz)/(s*s);float d=length(vec2(length(q.xy)-1.,q.z+.03));return 1.-.62*uRg*exp(-max(d-.085,0.)*9.);}
void main(){vec3 n=normalize(Nw),v=normalize(vec3(0.,0.,uD)-W);float om=ombre();float nv=clamp(dot(n,v),0.,1.),fr=.035+.965*pow(1.-nv,5.);vec3 r=reflect(-v,n);
 if(Nl.z>.985){float aa=fwidth(L.x)*.9;vec2 b=vec2(.4775,1.0325);float d=rr(L.xy,b,.138);vec2 u=L.xy/b*.5+.5;u.y=1.-u.y;
  float w=smoothstep(-.10,.10,uMx*1.5-.25-(u.y*.8+u.x*.2));vec3 t=mix(texture(uA,u,-.35).rgb,texture(uB,u,-.35).rgb,w);t+=mix(c1,c3,u.x)*exp(-pow((uMx*1.5-.25-(u.y*.8+u.x*.2))/.05,2.))*.55*step(.001,uMx)*step(uMx,.999);
  float isl=rr(L.xy-vec2(0.,.9425),vec2(.142,.041),.041);t*=smoothstep(-aa,aa,isl);
  vec3 c=mix(vec3(.004),t*uLum,1.-smoothstep(-aa,aa,d));c+=vec3(.20,.21,.24)*exp(-pow((rr(L.xy,vec2(.4995,1.0545),.158))/.0035,2.))*.6;
  c*=om;c+=studio(r,.05)*fr*.55+studio(r,.0)*.018;o=vec4(c,(1.-uJ)*.10*(1.-.75*step(.55,dot(t,vec3(.33))))*(1.-smoothstep(-aa,aa,d))*dot(t,vec3(.33)));return;}
 vec3 base=vec3(.115,.12,.135);if(Nl.z<-.985){vec2 q=L.xy-vec2(0.,.12);float d=length(q);base=vec3(.028,.03,.038);float k=exp(-pow((d-.135)/.013,2.));vec2 e=mat2(.96,.28,-.28,.96)*q;float el=abs(length(e*vec2(1.,5.2))-.27);
   vec3 lg=mix(c1,c3,clamp(.5-q.x*2.6,0.,1.));base+=lg*(k*.9+exp(-pow(el/.016,2.))*.8*step(e.y,.0)*smoothstep(.29,.2,abs(e.x)))*1.2;}
 float br=.94+.06*ns(vec3(L.z*260.,L.xy*3.));vec3 e=studio(r,.10);o=vec4(base*.55+e*(.34+.5*fr)*br*(Nl.z<-.985?.30:1.)+base*max(dot(n,normalize(vec3(-.4,.7,.6))),0.)*.8+uS*max(dot(n,normalize(vec3(.8,.4,.2))),0.),.0);o.rgb*=om;}`;
  const FA=BASE+`in vec3 L,W,Nl,Nw;out vec4 o;uniform sampler2D uSc;uniform mat4 uM,uP;uniform vec2 uR;uniform float uD,uH,uCl,uV,uGr;uniform vec3 uE[5];
const float HW=${HW},HD=${HD},RR=${RR};
float sd(vec3 p){vec2 d=abs(vec2(length(p.xy)-1.,p.z))-vec2(HW,HD)+RR;return length(max(d,0.))+min(max(d.x,d.y),0.)-RR;}
vec3 nr(vec3 p){vec2 e=vec2(.002,0.);return normalize(vec3(sd(p+e.xyy)-sd(p-e.xyy),sd(p+e.yxy)-sd(p-e.yxy),sd(p+e.yyx)-sd(p-e.yyx)));}
vec3 vu(vec3 pl,vec3 dl,float k,float lod){vec4 q=uP*uM*vec4(pl+dl*k,1.);vec2 u=clamp(q.xy/q.w*.5+.5,.002,.998);return textureLod(uSc,u,lod).rgb;}
void main(){mat3 m3=mat3(uM);float s=length(m3[0]);mat3 it=transpose(m3)/(s*s);vec3 vl=normalize(it*(W-vec3(0.,0.,uD))),n=normalize(Nl);
 float ndv=clamp(dot(n,-vl),0.,1.),fr=.04+.96*pow(1.-ndv,4.5);
 float w=ns(L*3.1+vec3(0.,0.,uT*.10))-.5,w2=ns(L*6.3+vec3(uT*.07,3.,0.))-.5;vec3 nn=normalize(n+vec3(w,w2,w-w2)*.26);
 vec3 q=refract(vl,nn,1./1.42),p=L+q*.006;float t=0.;for(int i=0;i<22;i++){float d=-sd(p+q*t);if(d<.0012)break;t+=max(d,.002);}
 vec3 po=p+q*t,m=normalize(-nr(po)+vec3(w2,-w,w)*.12);
 vec3 o1=refract(q,m,1.38),o2=refract(q,m,1.42),o3=refract(q,m,1.47);if(dot(o1,o1)<.01)o1=reflect(q,m);if(dot(o2,o2)<.01)o2=reflect(q,m);if(dot(o3,o3)<.01)o3=reflect(q,m);
 vec3 tr=vec3(vu(po,o1,.55,1.2).r,vu(po,o2,.55,1.2).g,vu(po,o3,.55,1.2).b);
 vec3 ev=vec3(studio(m3*o1/s,.02).r,studio(m3*o2/s,.02).g,studio(m3*o3/s,.02).b),rf=studio(reflect(m3*vl/s,m3*n/s),.0);
 float a=atan(L.y,L.x),vei=.5+.5*sin(a*3.+w*7.+t*9.+L.z*14.+uT*.12);vei*=vei;vec2 nd=L.xy/length(L.xy);vec3 te=mix(c1,c3,smoothstep(-.8,.8,nd.x*.8+nd.y*.6));te=mix(te,c2,.5*smoothstep(.1,1.,abs(nd.x*.6-nd.y*.8)));
 float na=ns(vec3(L.xy*2.3,L.z*3.+uT*.06)),nb=ns(vec3(L.yx*4.7+na*2.2,L.z*7.-uT*.05)),fl=smoothstep(.46,.92,na*.55+nb*.6);
 vec3 g=tr*mix(vec3(1.),te*1.2+.3,.36)*(.96-fr*.6)*mix(1.,.62,vei)+ev*(.05+.85*vei*vei)*.62+te*(fl*fl*.62+.30*fr)+rf*(.12+1.35*fr)+vec3(1.)*pow(fr,1.7)*.40;
 g+=mix(te,vec3(1.),.5)*smoothstep(.55,1.,1.-ndv)*.26;
 float em=clamp(dot(g,vec3(.33))-.52,0.,1.)*.9;
 if(uV>.5&&n.z>.6){float r=length(L.xy),h=mod(12.-a*24./6.2831853+6.+48.,24.);float aa=fwidth(r)*.9;        // midi en haut
  float dt=abs(fract(h*4.+.5)-.5)/4.*.2618,big=step(abs(fract(h/3.+.5)-.5)*3.,.10);float tk=(1.-smoothstep(.0016+big*.0022,.0016+big*.0022+aa,dt*r))*smoothstep(.945-big*.02-aa,.945-big*.02+aa,r)*(1.-smoothstep(.985-aa,.985+aa,r));
  g+=vec3(1.)*tk*(.55+big*.5);em+=tk*.35;
  for(int i=0;i<5;i++){vec3 e=uE[i];float in1=smoothstep(e.x-.03,e.x+.03,h)*(1.-smoothstep(e.y-.03,e.y+.03,h));float bd=smoothstep(1.005-aa,1.005+aa,r)*(1.-smoothstep(1.045-aa,1.045+aa,r));vec3 ce=e.z<.5?c1:e.z<1.5?c2:e.z<2.5?c3:vec3(.95,.97,1.);float al=in1*bd;g=mix(g,ce*1.25,al*.92);em+=al*.75;}}
 g=g/(1.+max(max(g.r,g.g),g.b)*.22);
 if(uCl>.01){vec3 cl=tr*mix(vec3(1.),te*.75+.25,.30+.40*vei)*.97;cl=mix(cl,te*.55,.42*smoothstep(.45,1.,1.-ndv))+rf*.12*fr+vec3(1.)*pow(max(dot(rf,vec3(.33))-.35,0.),1.)*.7;if(n.z>.6&&em>.2)cl=mix(cl,g*.9,.85);g=mix(g,cl,uCl);em*=1.-uCl;}
 o=vec4(g*uGr,clamp(em,0.,1.));}`;
  const FB=BASE+`in vec3 L,W,Nl,Nw;out vec4 o;uniform float uD;void main(){vec3 n=normalize(Nw),v=normalize(vec3(0.,0.,uD)-W);float f=pow(1.-max(dot(n,v),0.),2.2);vec3 c=mix(vec3(1.,.985,.96)*(.70+.3*n.y),mix(c3,vec3(1.),.3),f*.8)+c1*f*.4*max(-n.x,0.)+pow(max(dot(n,normalize(vec3(-.4,.6,.7))),0.),40.);o=vec4(c,.75);}`;
  const FQ=`#version 300 es
precision highp float;in vec2 v;out vec4 o;uniform sampler2D uX;void main(){o=texture(uX,v);}`;
  const FL=`#version 300 es
precision highp float;in vec2 v;out vec4 o;uniform sampler2D uX;uniform vec2 uZ;uniform float uE;void main(){vec4 s=vec4(0.);float W=0.;for(int i=-6;i<=6;i++){float w=exp(-float(i*i)/14.);vec4 c=texture(uX,v+uZ*float(i));s+=(uE>.5?vec4(c.rgb*c.a,1.):c)*w;W+=w;}o=s/W;}`;
  const FF=`#version 300 es
precision highp float;in vec2 v;out vec4 o;uniform sampler2D uX,uB1,uB2;uniform float uG,uT,uVg,uNo;uniform vec2 uR;float h(vec2 p){return fract(sin(dot(p,vec2(12.9898,78.233)))*43758.5453);}
void main(){vec3 c=texture(uX,v).rgb;c+=(texture(uB1,v).rgb*1.0+texture(uB2,v).rgb*1.5)*uG;vec2 q=v-.5;c*=1.-uVg*dot(q,q)*1.1;c*=1.-uNo;c+=(h(v*uR+fract(uT)*61.)-.5)/160.;o=vec4(c,1.);}`;
  let G=null,perdu=false,pret=false,ko=false;
  const monte=()=>{const q=gl.createBuffer(),va=gl.createVertexArray();gl.bindVertexArray(va);gl.bindBuffer(gl.ARRAY_BUFFER,q);gl.bufferData(gl.ARRAY_BUFFER,new Float32Array([-1,-1,3,-1,-1,3]),gl.STATIC_DRAW);gl.enableVertexAttribArray(0);gl.vertexAttribPointer(0,2,gl.FLOAT,false,0,0);gl.bindVertexArray(null);
    G={q:va,tel:telephone(),ann:anneau(),per:perle(),fond:prog(VQ,BASE+opt.fond),pt:prog(VM,FP),pa:prog(VM,FA),pb:prog(VM,FB),copie:prog(VQ,FQ),flou:prog(VQ,FL),fin:prog(VQ,FF),tx:{},f:{}}};
  const PROGS=['fond','pt','pa','pb','copie','flou','fin'];
  /* ---------- toiles intermédiaires ---------- */
  const tex=(w,h,mip)=>{const t=gl.createTexture();gl.bindTexture(gl.TEXTURE_2D,t);gl.texStorage2D(gl.TEXTURE_2D,mip?Math.floor(Math.log2(Math.max(w,h)))+1:1,gl.RGBA8,w,h);gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MIN_FILTER,mip?gl.LINEAR_MIPMAP_LINEAR:gl.LINEAR);gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MAG_FILTER,gl.LINEAR);gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_S,gl.CLAMP_TO_EDGE);gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_T,gl.CLAMP_TO_EDGE);return t};
  const cible=(w,h,mip)=>{const t=tex(w,h,mip),f=gl.createFramebuffer();gl.bindFramebuffer(gl.FRAMEBUFFER,f);gl.framebufferTexture2D(gl.FRAMEBUFFER,gl.COLOR_ATTACHMENT0,gl.TEXTURE_2D,t,0);return{t,f,w,h}};
  let W=0,H=0,dpr=1,qF=opt.qFond||.6,qE=1;
  const libere=()=>{const f=G.f;for(const k in f){const x=f[k];if(!x)continue;if(x.t)gl.deleteTexture(x.t);if(x.c)gl.deleteRenderbuffer(x.c);if(x.z)gl.deleteRenderbuffer(x.z);gl.deleteFramebuffer(x.f)}G.f={}};
  const taille=()=>{W=cv.clientWidth||innerWidth;H=cv.clientHeight||innerHeight;dpr=Math.min(devicePixelRatio||1,2)*qE;const w=Math.max(2,Math.round(W*dpr)),h=Math.max(2,Math.round(H*dpr));cv.width=w;cv.height=h;libere();
    const ms=gl.createFramebuffer(),c=gl.createRenderbuffer(),z=gl.createRenderbuffer(),n=Math.min(4,gl.getParameter(gl.MAX_SAMPLES));gl.bindFramebuffer(gl.FRAMEBUFFER,ms);gl.bindRenderbuffer(gl.RENDERBUFFER,c);gl.renderbufferStorageMultisample(gl.RENDERBUFFER,n,gl.RGBA8,w,h);gl.framebufferRenderbuffer(gl.FRAMEBUFFER,gl.COLOR_ATTACHMENT0,gl.RENDERBUFFER,c);gl.bindRenderbuffer(gl.RENDERBUFFER,z);gl.renderbufferStorageMultisample(gl.RENDERBUFFER,n,gl.DEPTH_COMPONENT24,w,h);gl.framebufferRenderbuffer(gl.FRAMEBUFFER,gl.DEPTH_ATTACHMENT,gl.RENDERBUFFER,z);
    const a=Math.max(2,w>>2),b=Math.max(2,h>>2);G.f={ms:{f:ms,c,z},sc:cible(w,h,true),fi:cible(w,h),b1:cible(a,b),b1b:cible(a,b),b2:cible(Math.max(2,a>>2),Math.max(2,b>>2)),b2b:cible(Math.max(2,a>>2),Math.max(2,b>>2)),bg:cible(Math.max(2,Math.round(w*qF)),Math.max(2,Math.round(h*qF)))}};
  const AN=gl.getExtension('EXT_texture_filter_anisotropic');let suf='',ava='';
  const img=n=>{const a=ECRANS[n+suf]?n+suf:n;charge(a);const x=G.tx[a];if(x)return x;const b=n+ava;return G.tx[b]||G.tx[n]};
  const charge=n=>{if(!n||G.tx[n]!==undefined)return;G.tx[n]=null;const i=new Image(),g=G;i.onload=()=>{if(g!==G)return;(i.decode?i.decode().catch(()=>{}):Promise.resolve()).then(()=>{if(g!==G)return;const t=tex(i.width,i.height,true);gl.texSubImage2D(gl.TEXTURE_2D,0,0,0,gl.RGBA,gl.UNSIGNED_BYTE,i);gl.generateMipmap(gl.TEXTURE_2D);if(AN)gl.texParameterf(gl.TEXTURE_2D,AN.TEXTURE_MAX_ANISOTROPY_EXT,8);G.tx[n]=t;E.sale=true})};i.src=ECRANS[n]};
  /* ---------- état : poses lues dans la page, défilement, pointeur ---------- */
  const E={sale:true,p:0,pc:0,mx:0,my:0,mcx:0,mcy:0,tour:0,vt:0,pal:opt.pal,cible:opt.pal.map(hex),c:opt.pal.map(hex),clair:0,clairC:0,ecran:null,k:{}};
  const CL=['duo','ec1','dy','dt','dr','x','y','s','yaw','pit','rol','rx','ry','rs','rt','rr','rg','h','nuit','lum','a','b','c','d','e','no'];
  const DEF={duo:0,ec1:.5,dy:0,dt:20,dr:3,x:0,y:0,s:.7,yaw:0,pit:0,rol:0,rx:0,ry:0,rs:.7,rt:-72,rr:-16,rg:1,h:9,nuit:0,lum:1,a:0,b:0,c:0,d:0,e:0,no:0};
  let S=[],Y=[];
  const lit=()=>{const m=mob();S=[...D.querySelectorAll('[data-k]')].map((e,i)=>{const k={...DEF,...JSON.parse(e.dataset.k),...(m&&e.dataset.m?JSON.parse(e.dataset.m):{})};if(m&&!i&&innerHeight<740&&k.s>.1){const b=innerHeight<620?.44:.30;k.y-=b;k.ry-=b}return{e,k}});place()};
  const place=()=>{const y=scrollY;Y=S.map(({e})=>{const r=e.getBoundingClientRect(),v=innerHeight;return Math.max(0,r.top+y+Math.min(r.height,v*1.0)/2-v/2)});defile()};
  const defile=()=>{const y=scrollY;let i=0;while(i<Y.length-1&&y>=Y[i+1])i++;const a=Y[i],b=Y[i+1]??a+1;E.p=i+(b>a?Math.min(1,Math.max(0,(y-a)/(b-a))):0);E.sale=true;dem()};
  const dou=t=>t*t*(3-2*t);
  const calcule=()=>{const n=S.length-1,i=Math.min(n,Math.floor(E.pc)),f=E.pc-i,A=S[i].k,B=S[Math.min(n,i+1)].k,pl=opt.palier??.16,t=dou(Math.min(1,Math.max(0,(f-pl)/(1-2*pl))));for(const c of CL)E.k[c]=A[c]+(B[c]-A[c])*t;E.k.ea=A.ec;E.k.eb=B.ec;E.k.mx=t;return E.k};
  const VUE=26*Math.PI/180,DI=6;
  const proj=()=>{const f=1/Math.tan(VUE/2),n=.5,z=40,a=W/H;return new Float32Array([f/a,0,0,0,0,f,0,0,0,0,(z+n)/(n-z),-1,0,0,2*z*n/(n-z),0])};
  const vueCam=P=>mul(P,new Float32Array([1,0,0,0,0,1,0,0,0,0,1,0,0,0,-DI,1]));
  const quad=(o,t,set)=>{gl.useProgram(o.p);gl.bindFramebuffer(gl.FRAMEBUFFER,t?t.f:null);gl.viewport(0,0,t?t.w:cv.width,t?t.h:cv.height);set(o.u);gl.bindVertexArray(G.q);gl.drawArrays(gl.TRIANGLES,0,3)};
  const lie=(n,t,l)=>{gl.activeTexture(gl.TEXTURE0+n);gl.bindTexture(gl.TEXTURE_2D,t);gl.uniform1i(l,n)};
  const pals=u=>{['c1','c2','c3','c4'].forEach((k,i)=>u[k]&&gl.uniform3fv(u[k],E.c[i]));u.uT&&gl.uniform1f(u.uT,E.t);u.uJ&&gl.uniform1f(u.uJ,E.clair)};
  const rad=Math.PI/180;
  const dessine=()=>{const k=calcule(),P=vueCam(proj()),h2=Math.tan(VUE/2)*DI,w2=h2*W/H,f=G.f;
    const M=pose(k.x*w2,k.y*h2,0,k.yaw*rad+E.mcx*.16+E.tour,k.pit*rad+E.mcy*.10,k.rol*rad,k.s*h2/PH),MA=pose(k.rx*w2,k.ry*h2,0,0,k.rt*rad+E.mcy*.12,k.rr*rad+E.mcx*.08,k.rs*h2),tel=k.s>.02,ann=k.rs>.02&&k.rg>.01;
    gl.disable(gl.DEPTH_TEST);gl.disable(gl.BLEND);gl.disable(gl.CULL_FACE);
    quad(G.fond,f.bg,u=>{pals(u);u.uR&&gl.uniform2f(u.uR,f.bg.w,f.bg.h);u.uK&&gl.uniform4f(u.uK,k.a,k.b,k.c,k.d);u.uX&&gl.uniform4f(u.uX,k.e,E.mcx,E.mcy,k.h);u.uO&&gl.uniform4f(u.uO,k.x*w2/h2,k.y,k.s,k.nuit)});
    quad(G.copie,{f:f.ms.f,w:cv.width,h:cv.height},u=>lie(0,f.bg.t,u.uX));gl.clear(gl.DEPTH_BUFFER_BIT);gl.enable(gl.DEPTH_TEST);
    /* un téléphone au centre ; au début de la page, deux autres se tiennent derrière lui et s'écartent quand on entre dans le premier */
    if(tel){const o=G.pt,un=(m,a,b,mx,lum)=>{const A=img(a),B=img(b)||A;lie(0,A||G.noir,o.u.uA);lie(1,B||G.noir,o.u.uB);gl.uniformMatrix4fv(o.u.uM,false,m);gl.uniform1f(o.u.uMx,mx);gl.uniform1f(o.u.uLum,lum);gl.drawElements(gl.TRIANGLES,G.tel.n,gl.UNSIGNED_SHORT,0)};
      gl.useProgram(o.p);pals(o.u);gl.uniformMatrix4fv(o.u.uP,false,P);gl.uniform1f(o.u.uD,DI);gl.uniform1f(o.u.uRg,ann?k.rg:0);gl.uniformMatrix4fv(o.u.uA2,false,MA);gl.uniform3fv(o.u.uS,opt.soleil?opt.soleil(k):[0,0,0]);gl.bindVertexArray(G.tel.v);
      if(k.duo>.01)[-1,1].forEach((c,i)=>un(pose((k.x+c*k.ec1)*w2,k.y*h2+(k.dy+(1-k.duo)*-.5)*h2,-.62,(k.yaw-c*k.dt)*rad+E.mcx*.12+E.tour*.6,k.pit*rad+E.mcy*.08,-c*k.dr*rad,k.s*h2/PH*.96),opt.cote[i],opt.cote[i],0,k.lum*(.35+.65*k.duo)));
      un(M,E.ecran||k.ea,E.ecran||k.eb,k.ea===k.eb||E.ecran?0:k.mx,k.lum)}
    const blit=(a,b)=>{gl.bindFramebuffer(gl.READ_FRAMEBUFFER,a);gl.bindFramebuffer(gl.DRAW_FRAMEBUFFER,b);gl.blitFramebuffer(0,0,cv.width,cv.height,0,0,cv.width,cv.height,gl.COLOR_BUFFER_BIT,gl.NEAREST)};
    if(ann){blit(f.ms.f,f.sc.f);gl.activeTexture(gl.TEXTURE0);gl.bindTexture(gl.TEXTURE_2D,f.sc.t);gl.generateMipmap(gl.TEXTURE_2D);gl.bindFramebuffer(gl.FRAMEBUFFER,f.ms.f);gl.viewport(0,0,cv.width,cv.height);
      const o=G.pa;gl.useProgram(o.p);pals(o.u);lie(0,f.sc.t,o.u.uSc);gl.uniformMatrix4fv(o.u.uM,false,MA);gl.uniformMatrix4fv(o.u.uP,false,P);gl.uniform2f(o.u.uR,cv.width,cv.height);gl.uniform1f(o.u.uD,DI);gl.uniform1f(o.u.uH,k.h);gl.uniform1f(o.u.uCl,E.clair);gl.uniform1f(o.u.uV,1);gl.uniform1f(o.u.uGr,k.rg);gl.uniform3fv(o.u.uE,opt.arcs||[9,10.5,1,13.5,17,0,18,18.5,3,19.5,21,2,0,0,0]);gl.bindVertexArray(G.ann.v);gl.drawElements(gl.TRIANGLES,G.ann.n,gl.UNSIGNED_SHORT,0);
      const b=G.pb,an=(12-k.h)/24*TAU+Math.PI/2,q=mul(MA,new Float32Array([.058,0,0,0,0,.058,0,0,0,0,.058,0,Math.cos(an)*1.0,Math.sin(an)*1.0,HD+.035,1]));gl.useProgram(b.p);pals(b.u);gl.uniformMatrix4fv(b.u.uM,false,q);gl.uniformMatrix4fv(b.u.uP,false,P);gl.uniform1f(b.u.uD,DI);gl.bindVertexArray(G.per.v);gl.drawElements(gl.TRIANGLES,G.per.n,gl.UNSIGNED_SHORT,0)}
    blit(f.ms.f,f.fi.f);gl.disable(gl.DEPTH_TEST);
    quad(G.flou,f.b1,u=>{lie(0,f.fi.t,u.uX);gl.uniform2f(u.uZ,1.4/f.b1.w,0);gl.uniform1f(u.uE,1)});quad(G.flou,f.b1b,u=>{lie(0,f.b1.t,u.uX);gl.uniform2f(u.uZ,0,1.4/f.b1.h);gl.uniform1f(u.uE,0)});
    quad(G.flou,f.b2,u=>{lie(0,f.b1b.t,u.uX);gl.uniform2f(u.uZ,1.3/f.b2.w,0);gl.uniform1f(u.uE,0)});quad(G.flou,f.b2b,u=>{lie(0,f.b2.t,u.uX);gl.uniform2f(u.uZ,0,1.3/f.b2.h);gl.uniform1f(u.uE,0)});
    quad(G.fin,null,u=>{lie(0,f.fi.t,u.uX);lie(1,f.b1b.t,u.uB1);lie(2,f.b2b.t,u.uB2);gl.uniform1f(u.uG,opt.halo??.8);gl.uniform1f(u.uT,E.t);gl.uniform1f(u.uVg,opt.bords??.5);gl.uniform1f(u.uNo,k.no);gl.uniform2f(u.uR,cv.width,cv.height)});
    opt.apres&&opt.apres(k,E,{W,H,w2,h2,P,M,MA})};
  /* ---------- boucle : seulement si la page est visible, finesse ajustée au téléphone ---------- */
  let raf=0,last=0,D0=[],dernier=0,arret=false;
  const boucle=now=>{raf=0;if(perdu||ko||D.hidden||arret&&pret)return;
    if(!pret){const x=gl.getExtension('KHR_parallel_shader_compile');if(x&&PROGS.some(p=>!gl.getProgramParameter(G[p].p,x.COMPLETION_STATUS_KHR))){dem();return}try{PROGS.forEach(p=>fini(G[p]))}catch(e){console.error(e);ko=true;R.classList.add('sans3d');return}
      const o=G.noir=tex(1,1);gl.texSubImage2D(gl.TEXTURE_2D,0,0,0,1,1,gl.RGBA,gl.UNSIGNED_BYTE,new Uint8Array([4,4,8,255]));taille();S.forEach(s=>s.k.ec&&img(s.k.ec));(opt.cote||[]).forEach(img);pret=true;R.classList.add('prete3d')}
    const dt=Math.min(.05,last?(now-last)/1000:.016),brut=now-last;last=now;const fige=calme.matches;
    const k=fige?1:1-Math.exp(-dt*6.5);E.pc+=(E.p-E.pc)*k;E.mcx+=(E.mx-E.mcx)*(fige?1:1-Math.exp(-dt*4));E.mcy+=(E.my-E.mcy)*(fige?1:1-Math.exp(-dt*4));
    if(!tire){E.tour+=(-E.tour)*(1-Math.exp(-dt*2.6))}for(let i=0;i<4;i++)for(let j=0;j<3;j++)E.c[i][j]+=(E.cible[i][j]-E.c[i][j])*(1-Math.exp(-dt*5));E.clair+=(E.clairC-E.clair)*(1-Math.exp(-dt*5));
    E.t=fige?8:(E.t||8)+dt;dessine();
    if(!fige){if(brut<200)D0.push(brut);if(D0.length>50){const m=[...D0].sort((a,b)=>a-b)[25];D0=[];if(m>24&&now-dernier>1200){dernier=now;if(qF>.36)qF*=.8;else if(qE>.55)qE*=.85;taille()}}dem()}
    else if(E.sale||Math.abs(E.clair-E.clairC)>.01||tire||Math.abs(E.tour)>.002){E.sale=false;dem()}};
  const dem=()=>{if(!raf)raf=requestAnimationFrame(boucle)};
  let tire=null;
  addEventListener('scroll',defile,{passive:true});addEventListener('resize',()=>{if(!pret)return lit();const w=cv.clientWidth,h=cv.clientHeight;if(w!==W||h!==H)taille();lit()});new ResizeObserver(()=>place()).observe(D.body);
  D.addEventListener('visibilitychange',()=>{last=0;D0=[];if(!D.hidden)dem()});
  addEventListener('pointermove',e=>{if(e.pointerType==='mouse'){E.mx=e.clientX/innerWidth*2-1;E.my=e.clientY/innerHeight*2-1}if(tire){E.tour+=(e.clientX-tire)*.007;tire=e.clientX;dem()}},{passive:true});
  /* tourner le téléphone à la main : on tire à côté du texte ; il revient tout seul */
  addEventListener('pointerdown',e=>{if(e.target.closest('a,button,input,nav,p,h1,h2,h3'))return;tire=e.clientX});['pointerup','pointercancel'].forEach(n=>addEventListener(n,()=>{tire=null}));
  cv.addEventListener('webglcontextlost',e=>{e.preventDefault();perdu=true;pret=false});cv.addEventListener('webglcontextrestored',()=>{perdu=false;monte();dem()});
  monte();lit();E.pc=E.p;dem();
  return{E,ambiance:l=>{ava=suf;suf=l==='chrome'?'':'-'+l;E.sale=true;dem()},palette:(p,clair)=>{E.cible=p.map(hex);E.clairC=clair?1:0;dem()},ecran:n=>{E.ecran=n;n&&img(n);E.sale=true;dem()},relire:lit,pause:v=>{if(v===arret)return;arret=v;if(!v){last=0;D0=[];dem()}},pret:()=>pret,va:i=>scrollTo({top:Y[i],behavior:calme.matches?'auto':'smooth'}),fige:()=>{E.pc=E.p}}
};
