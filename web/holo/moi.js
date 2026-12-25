/* À QUI EST CETTE VOIX ? L'assistant peut n'écouter que la personne à qui il appartient.
   Un petit réseau (CAM++ du projet 3D-Speaker, licence Apache 2.0) résume une phrase en 192 nombres : deux phrases de la même personne se
   ressemblent, celles de deux personnes différentes non. Tout est calculé sur l'appareil : la voix des autres n'en sort pas, l'empreinte non plus.
   Elle est gardée dans « omni.jv.moi », jamais synchronisée, effacée au changement de compte. Ce n'est PAS une serrure : une imitation ou un
   enregistrement peuvent passer. Cela sert à ne pas répondre à la télévision ou au voisin, rien d'autre. */
window.OrynMoi = (app, K) => {
  const PV = app.ui.PV, CA = 'omni-voix', FI = { js: PV.RT.js, wasm: PV.RT.wasm, moi: PV.MOI }, SR = 16000;
  const { fbank, utile } = window.OrynMoi, faux = () => window.OrynBanc && window.OrynMoiFaux; /* bancs de test : aucun téléchargement */
  const SRC = `const FI=${JSON.stringify(FI)},C=()=>caches.open('${CA}');let S=null,P=null;${fbank.toString()}
async function lire(k,t){const h=await(await C()).match(FI[k][0]);if(!h)throw Error('absent');const b=await h.arrayBuffer();return t?URL.createObjectURL(new Blob([b],{type:t})):new Uint8Array(b)}
const pret=()=>P=P||(async()=>{importScripts(await lire('js','text/javascript'));ort.env.wasm.numThreads=1;ort.env.wasm.wasmPaths={'ort-wasm-simd.wasm':await lire('wasm','application/wasm')};S=await ort.InferenceSession.create(await lire('moi'),{executionProviders:['wasm']})})();
async function installe(id){const c=await C(),tot=Object.values(FI).reduce((a,x)=>a+x[1],0);let n=0,t=0;const note=f=>{if(f||Date.now()-t>150){t=Date.now();postMessage({id,prog:Math.min(1,n/tot)})}};
  for(const k in FI){const[u,oct,sha]=FI[k],n0=n;if(!await c.match(u)){const r=await fetch(u);if(!r.ok||!r.body)throw Error('http '+r.status);
      await c.put(u,new Response(r.body.pipeThrough(new TransformStream({transform(x,o){n+=x.length;note();o.enqueue(x)}}))));
      const h=[...new Uint8Array(await crypto.subtle.digest('SHA-256',await(await c.match(u)).arrayBuffer()))].map(b=>b.toString(16).padStart(2,'0')).join('');if(h!==sha){await c.delete(u);throw Error('fichier abîmé')}}n=n0+oct;note(1)}}
onmessage=async e=>{const{id,op,x}=e.data;try{if(op==='installe')await installe(id);else{await pret();if(op==='voix'){const f=fbank(x),r=(await S.run({x:new ort.Tensor('float32',f.d,[1,f.n,80])})).embedding.data.slice();postMessage({id,ok:1,r},[r.buffer]);return}}postMessage({id,ok:1})}catch(z){postMessage({id,ko:String(z&&z.message||z)})}};`;

  /* ---------- le calcul, dans un fil à part ; rendu à l'appareil après trois minutes sans servir ---------- */
  let W = null, n = 0, oisif = 0, vif = false, panne = null; const att = new Map();
  function libere() { clearTimeout(oisif); W?.terminate(); W = null; vif = false; const L = [...att.values()]; att.clear(); L.forEach(a => a.ko(Error('arrêt'))); }
  function appel(m, prog) { return new Promise((ok, ko) => { if (!W) { const u = URL.createObjectURL(new Blob([SRC], { type: 'text/javascript' })); W = new Worker(u); setTimeout(() => URL.revokeObjectURL(u), 1e4); W.onmessage = e => { const r = e.data, a = att.get(r.id); if (!a) return; if (r.prog != null) return a.prog?.(r.prog); att.delete(r.id); clearTimeout(oisif); if (!att.size) oisif = setTimeout(libere, 18e4); r.ko ? a.ko(Error(r.ko)) : a.ok(r.r); }; W.onerror = e => { e.preventDefault(); libere(); }; } const id = ++n; clearTimeout(oisif); att.set(id, { ok, ko, prog }); W.postMessage({ ...m, id }); }); }
  /* si l'appareil ferme la page faute de mémoire, l'essai reste noté : au deuxième, on n'insiste pas */
  let cha = null; const charge = () => faux() ? (vif = true, Promise.resolve()) : vif ? Promise.resolve() : cha = cha || (async () => { const e = K.lit('moiEssai', 0); if (e > 1) throw Error('memoire'); K.ecrit('moiEssai', e + 1); try { await appel({ op: 'charge' }); vif = true; panne = null; } finally { K.ecrit('moiEssai', 0); cha = null; } })().catch(e => { panne = e.message; throw e; });
  const capable = () => typeof Worker !== 'undefined' && 'caches' in window && typeof WebAssembly !== 'undefined' && typeof TransformStream !== 'undefined';

  /* ---------- l'empreinte ---------- */
  const b64 = f => btoa(String.fromCharCode(...new Uint8Array(f.buffer, f.byteOffset, f.byteLength))), f32 = s => new Float32Array(Uint8Array.from(atob(s), c => c.charCodeAt(0)).buffer);
  const unit = v => { let s = 0; for (const x of v) s += x * x; s = Math.sqrt(s) || 1; return v.map(x => x / s); }, cos = (a, b) => { let s = 0; for (let i = 0; i < a.length; i++) s += a[i] * b[i]; return s; }, somme = L => unit(L.reduce((a, v) => a.map((x, i) => x + v[i]), new Float32Array(L[0].length)));
  let P = null; const lis = () => { const p = K.lit('moi', null); P = p?.e ? { ...p, base: f32(p.e), va: p.a ? f32(p.a) : null } : null; if (P) P.v = P.va ? somme([P.base, P.base, P.va]) : P.base; return P; }; lis();
  const range = () => { K.ecrit('moi', { v: 1, on: P.on, at: P.at, e: b64(P.base), a: P.va ? b64(P.va) : null }); lis(); };
  /* effacée avec le reste au changement de compte : on relit plutôt que de s'y fier */
  const connu = () => { if (K.lit('moi', null)?.at !== P?.at) lis(); return !!P; }, actif = () => connu() && !!P.on && (!!faux() || capable()) && panne !== 'memoire';
  /* « va » suit doucement la voix de tous les jours (rhume, micro, pièce) ; la voix apprise garde toujours le plus grand poids */
  function suit(e, k) { P.va = P.va ? unit(P.va.map((x, i) => x * (1 - k) + e[i] * k)) : e; range(); }
  const voix = async x => unit(await (faux() ? faux()(x) : appel({ op: 'voix', x })));

  /* ---------- est-ce sa voix ? Seuils mesurés (voir CLAUDE.md) : plus la phrase est courte, moins on peut être sûr, donc plus on est indulgent ---------- */
  const seuil = window.OrynMoi.seuil, FEN = 2 * SR;
  /* rend { ok, c, pcm } : pcm = seulement sa part, si quelqu'un d'autre parlait avant ou après */
  async function juge(pcm, { tri, essai } = {}) {
    if (!(essai ? connu() : actif())) return { ok: true, pcm }; try { await charge(); } catch (e) { return { ok: true, pcm, panne: 1 }; } /* sans le calcul, il écoute tout le monde : jamais sourd */
    try {
      const u = utile(pcm), ref = window.OrynMoi.fort, d = u.length / SR; if (d < .25) return { ok: true, pcm, c: 0, d }; const e = await voix(u), c = cos(e, P.v), ok = c >= seuil(d);
      if (ok && !tri) { if (c > .62 && d > 1.6) suit(e, .06); return { ok, c, d, pcm }; } if (pcm.length < 1.6 * FEN) return { ok, c, d, pcm };
      let a = -1, z = 0, m = c; for (let o = 0; o + FEN * .6 < pcm.length; o += FEN / 2) { const f = utile(pcm.subarray(o, o + FEN), ref); if (f.length < SR) continue; const k = cos(await voix(f), P.v); m = Math.max(m, k); if (k >= seuil(f.length / SR) + .08) { if (a < 0) a = o; z = Math.min(pcm.length, o + FEN); } }
      return a < 0 ? { ok, c: m, d, pcm } : { ok: true, c: m, d, pcm: pcm.slice(a, z) };
    } catch (e) { return { ok: true, pcm, panne: 1 }; }
  }
  /* la ressemblance brute d'un petit morceau, ou null si l'on ne peut rien en dire */
  async function note(pcm, ref) { if (!actif() || !vif) return null; const u = utile(pcm, ref); if (u.length < SR * .7) return null; try { return cos(await voix(u), P.v); } catch (e) { return null; } }

  /* ---------- apprendre ---------- */
  async function apprends(L) { P = { on: true, at: Date.now(), base: somme(L), va: null }; range(); }
  const pareil = (e, L) => !L.length || cos(e, somme(L)) >= .3;
  return { get MO() { return Math.round((FI.moi[1] + (PV.installee() ? 0 : FI.js[1] + FI.wasm[1])) / 1e6); }, capable: () => !!faux() || capable(), connu, actif, get vif() { return vif; }, get panne() { return panne; }, charge, installe: async p => { K.ecrit('moiEssai', 0); panne = null; if (!faux()) await appel({ op: 'installe' }, p); await charge(); }, note, juge, voix: async pcm => { const u = utile(pcm); return { e: u.length > SR * .5 ? await voix(u) : null, d: u.length / SR }; }, apprends, pareil,
    ajoute: async pcm => { if (!P) return; const u = utile(pcm); if (u.length < SR * .5) return; await charge(); suit(await voix(u), .25); }, met: on => { if (P) { P.on = !!on; range(); } if (on) charge().catch(() => {}); else libere(); }, oublie: () => { P = null; K.ecrit('moi', null); libere(); }, libere };
};
/* 80 bandes de fréquences toutes les 10 ms, comme à l'entraînement du modèle (Kaldi), moyenne retirée */
window.OrynMoi.fbank = function fbank(x) {
  const N = 512, L = 400, H = 160, B = 80, T = Math.max(1, 1 + Math.floor((x.length - L) / H)), G = self.__fb = self.__fb || (() => {
    const mel = f => 1127 * Math.log(1 + f / 700), a = mel(20), d = (mel(8000) - a) / (B + 1), W = [], w = new Float64Array(L), c = new Float64Array(N / 2), s = new Float64Array(N / 2), r = new Uint16Array(N);
    for (let i = 0; i < B; i++) { const l = a + i * d, P = []; for (let k = 0; k < N / 2; k++) { const f = mel(k * 16000 / N); if (f > l && f < l + 2 * d) P.push(k, f <= l + d ? (f - l) / d : (l + 2 * d - f) / d); } W.push(P); }
    for (let i = 0; i < L; i++) w[i] = Math.pow(.5 - .5 * Math.cos(2 * Math.PI * i / (L - 1)), .85); for (let i = 0; i < N / 2; i++) { c[i] = Math.cos(2 * Math.PI * i / N); s[i] = -Math.sin(2 * Math.PI * i / N); } for (let i = 0; i < N; i++) { let j = 0; for (let b = 0; b < 9; b++) j |= (i >> b & 1) << (8 - b); r[i] = j; } return { W, w, c, s, r }; })();
  let pk = 1e-4; for (let i = 0; i < x.length; i++) pk = Math.max(pk, Math.abs(x[i])); const g = .5 / pk, D = new Float32Array(T * B), M = new Float64Array(B), re = new Float64Array(N), im = new Float64Array(N), F = new Float64Array(L);
  for (let t = 0; t < T; t++) { let m = 0; for (let i = 0; i < L; i++) { F[i] = (x[t * H + i] || 0) * g; m += F[i]; } m /= L; re.fill(0); im.fill(0); for (let i = 0; i < L; i++) re[G.r[i]] = ((F[i] - m) - .97 * (F[Math.max(0, i - 1)] - m)) * G.w[i];
    for (let q = 1; q < N; q *= 2) for (let k = 0, p = N / 2 / q; k < q; k++) { const c = G.c[k * p], s = G.s[k * p]; for (let i = k; i < N; i += 2 * q) { const j = i + q, a = re[j] * c - im[j] * s, b = re[j] * s + im[j] * c; re[j] = re[i] - a; im[j] = im[i] - b; re[i] += a; im[i] += b; } }
    for (let b = 0; b < B; b++) { const P = G.W[b]; let e = 0; for (let k = 0; k < P.length; k += 2) { const j = P[k]; e += (re[j] * re[j] + im[j] * im[j]) * P[k + 1]; } M[b] += D[t * B + b] = Math.log(Math.max(e, 1.1920929e-7)); } }
  for (let t = 0; t < T; t++) for (let b = 0; b < B; b++) D[t * B + b] -= M[b] / T; return { d: D, n: T };
};
/* la parole seule : les silences, au début, à la fin et entre les mots, ne disent rien de la personne */
window.OrynMoi.utile = (x, ref = 0) => { /* ref : la force de la voix dans la phrase entière ; sans elle, un morceau de silence passerait pour une voix */
  const h = 320, n = Math.floor(x.length / h), R = new Float32Array(n); for (let i = 0; i < n; i++) { let s = 0; for (let k = i * h; k < (i + 1) * h; k++) s += x[k] * x[k]; R[i] = Math.sqrt(s / h); } if (n < 3) return x;
  const fort = [...R].sort((a, b) => a - b)[Math.floor(n * .9)], G = new Uint8Array(n); for (let i = 0; i < n; i++) if (R[i] > Math.max(fort, ref) * .12) for (let k = Math.max(0, i - 4); k <= Math.min(n - 1, i + 4); k++) G[k] = 1;
  window.OrynMoi.fort = fort; let m = 0; for (const g of G) m += g; if (m === n) return x; const S = new Float32Array(m * h); for (let i = 0, o = 0; i < n; i++) if (G[i]) { S.set(x.subarray(i * h, (i + 1) * h), o); o += h; } return S;
};
/* ressemblance exigée selon la durée de parole : réglée pour refuser la bonne personne moins d'une fois sur trente (78 voix, son net, bruit, pièce) */
window.OrynMoi.seuil = d => { const T = [[.5, .15], [1, .3], [1.5, .4], [2, .45], [3, .48]]; if (d <= .5) return .15; for (let i = 1; i < 5; i++) if (d <= T[i][0]) return T[i - 1][1] + (d - T[i - 1][0]) / (T[i][0] - T[i - 1][0]) * (T[i][1] - T[i - 1][1]); return .48; };
/* Y a-t-il une voix là-dedans ? Durée où le son est périodique comme une voyelle (70 à 420 Hz), en secondes : une porte, un choc, un moteur n'en ont pas */
window.OrynMoi.voise = x => {
  const n = Math.floor(x.length / 4), y = new Float32Array(n); for (let i = 0; i < n; i++) y[i] = (x[4 * i] + x[4 * i + 1] + x[4 * i + 2] + x[4 * i + 3]) / 4; let mx = 0, V = 0; const L = 160, H = 80, E = []; for (let o = 0; o + L + 58 < n; o += H) { let e = 0; for (let i = 0; i < L; i++) e += y[o + i] * y[o + i]; E.push(e); mx = Math.max(mx, e); }
  E.forEach((e, k) => { if (e < mx * .02 || !e) return; const o = k * H; let b = 0; for (let l = 9; l < 58; l++) { let s = 0, q = 0; for (let i = 0; i < L; i++) { s += y[o + i] * y[o + i + l]; q += y[o + i + l] * y[o + i + l]; } b = Math.max(b, s / Math.sqrt(e * q || 1)); } if (b > .62) V++; }); return V * H / 4000;
};

/* LA FEUILLE « Ta voix » : lire quatre phrases, une seule fois, puis essayer pour de vrai */
window.OrynMoiFeuille = (app, K, O, fin) => {
  const U = app.ui, { esc } = U, Moi = O.moi, nom = K.cfg().nom, LIRE = [`Bonjour ${nom}, montre-moi ma journée et mes rendez-vous de demain.`, 'Ajoute une tâche : acheter du pain, du fromage et quelques fruits.', 'Quel temps fera-t-il ce week-end au bord de la mer ?', 'Je préfère les réponses courtes, et je n’aime pas attendre longtemps.'];
  let vivant = true, box = null, tour = 0; const la = () => vivant && box?.isConnected, bt = (a, t, p) => `<button class="btn${p ? ' pri' : ''}" type="button" data-a="${a}">${t}</button>`, err = e => K.persona.mets(e?.dit || (/http|abîmé|fetch|network/i.test(e?.message) ? 'Le téléchargement n’a pas abouti. Vérifie ta connexion, puis recommence.' : 'Cet appareil n’a pas pu lancer le calcul. L’assistant écoute donc tout le monde.'));
  const pose = h => { if (la()) box.innerHTML = (U.SH('Ta voix') + `<div class="jv-mo">${h}</div>`).replace(/« /g, '«\u00a0').replace(/ »/g, '\u00a0»').replace(/ ([:?!])/g, '\u00a0$1'); }, dit = (t, k) => { const e = la() && box.querySelector('.jv-mo-e'); if (e) { e.textContent = t; e.classList.toggle('ko', !!k); } };
  const debut = m => pose(`<p>Lis quatre phrases, comme tu parles d’habitude. Ensuite, ${esc(nom)} n’écoute que toi : la télévision, les collègues et les passants sont ignorés.</p><p class="jv-n">L’empreinte de ta voix reste sur cet appareil : elle n’est ni envoyée, ni synchronisée. À télécharger une seule fois : ${Moi.MO} Mo.</p>${m ? `<p class="jv-mo-e ko" role="status">${esc(m)}</p>` : ''}<div class="row">${bt('go', 'Commencer', 1)}</div>`);
  const pret = m => pose(`<label class="li"><span class="t">N’écouter que ma voix<small>${Moi.actif() ? 'Les autres voix sont ignorées, et ne quittent pas cet appareil' : 'Il écoute tout le monde'}</small></span><input type="checkbox" class="tgl" data-on ${Moi.actif() ? 'checked' : ''}></label><p class="jv-mo-e" role="status">${esc(m || '')}</p><div class="row">${bt('essai', 'Essayer', 1)}${bt('go', 'Réapprendre')}${bt('oublie', 'Oublier ma voix')}</div><p class="jv-n">Essaie avec ta voix, puis fais parler quelqu’un d’autre. Une phrase très courte est plus difficile à reconnaître. S’il se trompe, touche « C’était moi » : il s’en souvient.</p>`);
  async function apprend() {
    const id = ++tour, L = []; pose(`<p class="jv-mo-e" role="status">Préparation…</p><progress max="1" value="0" aria-label="Téléchargement"></progress>`);
    try { await Moi.installe(p => { const e = la() && box.querySelector('progress'); if (e) { e.value = p; dit(p < 1 ? `Téléchargement, ${Math.round(p * 100)} %` : 'Préparation…'); } }); } catch (e) { return id === tour && debut(err(e)); }
    let rate = 0; while (L.length < LIRE.length) { if (!la() || id !== tour) return; pose(`<p class="jv-n">Phrase ${L.length + 1} sur ${LIRE.length}. Lis à voix haute :</p><p class="jv-mo-p">« ${esc(LIRE[L.length])} »</p><p class="jv-mo-e" role="status">Je t’écoute…</p>`); if (rate) dit(rate, 1);
      let a; try { a = await O.capture(12e3); } catch (e) { return id === tour && debut(err(e)); } if (!la() || id !== tour) return; if (!a) { rate = 'Je n’ai rien entendu. Rapproche-toi un peu, puis relis la phrase.'; if (L.vide = (L.vide || 0) + 1, L.vide > 2) return debut('Je n’entends rien. Vérifie le micro, puis recommence.'); continue; }
      dit('Reçu.'); let v; try { v = await Moi.voix(a.pcm); } catch (e) { return id === tour && debut(err(e)); } if (id !== tour) return; if (v.d < 1.5) { rate = 'C’était un peu court. Relis la phrase en entier.'; continue; } if (!Moi.pareil(v.e, L)) { rate = 'Je n’ai pas reconnu la même voix. Relis la phrase, au calme si possible.'; if ((L.autre = (L.autre || 0) + 1) > 2) return debut('Les phrases ne se ressemblent pas assez. Recommence au calme, toujours la même personne.'); continue; }
      rate = 0; L.push(v.e); await new Promise(r => setTimeout(r, 450)); /* le temps de lire « Reçu » */ }
    await Moi.apprends(L); pret('C’est retenu. Il n’écoute plus que toi.'); }
  async function essai() { const id = ++tour; dit('Je t’écoute…'); try { const a = await O.capture(9e3); if (!la() || id !== tour) return; if (!a) return dit('Je n’ai rien entendu.', 1); const j = await Moi.juge(a.pcm, { essai: 1 }); if (id === tour) j.panne ? dit(err({}), 1) : j.d < .5 ? dit('Trop court pour en être sûr. Dis une phrase entière.', 1) : dit(j.ok ? 'C’est toi : je répondrais.' : 'Une autre voix : je l’ignorerais.', !j.ok); } catch (e) { if (id === tour) dit(err(e), 1); } }
  U.sheet('', s => { box = s; s.onclick = e => { const a = e.target.closest('[data-a]')?.dataset.a; if (a === 'go') apprend(); else if (a === 'essai') essai(); else if (a === 'oublie') { tour++; Moi.oublie(); debut(); } }; s.onchange = e => { if ('on' in e.target.dataset) { Moi.met(e.target.checked); pret(); } }; Moi.connu() ? pret() : debut(); setTimeout(() => s.querySelector('[data-a]')?.focus({ preventScroll: true }), 0); });
  const t = setInterval(() => { if (box?.isConnected && box.querySelector('.jv-mo') && U.feuille()) return; clearInterval(t); vivant = false; tour++; O.coupe(); fin?.(); }, 400);
};
