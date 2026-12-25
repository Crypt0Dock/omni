/* L'OREILLE de l'assistant : elle n'écoute que lorsqu'on le lui demande, et s'arrête d'elle-même quand la phrase est finie.
   Deux moteurs : « serveur » (le son est découpé ici, puis transcrit par VOTRE Worker Cloudflare : nova-3, ou Whisper en relais) et « navigateur »
   (la reconnaissance vocale du navigateur, qui envoie le son à son éditeur : Google ou Apple). Aucun son n'est enregistré.
   Sur iPhone, une page web ne peut pas écouter en arrière-plan ni écran éteint : l'écoute s'arrête dès qu'Oryn n'est plus à l'écran.
   Sur iPhone, l'app installée perd l'accord du micro à chaque fermeture (WebKit 327237 : aucune page ne peut l'éviter) et quelques minutes après
   que le micro a été fermé. Entre deux phrases il est donc mis en sourdine (le son n'est plus transmis) au lieu d'être fermé, si le réglage « Garder
   le micro prêt » le permet. Dans Safari, l'accord peut être permanent (« acquis ») : le micro est alors rendu à chaque fois, comme ailleurs.
   Qui parle ? Si la personne a appris sa voix (moi.js), chaque phrase est reconnue ICI, avant tout envoi : celle d'un autre n'est ni envoyée,
   ni transcrite, et l'écoute continue. Sans apprentissage, un choc ou un bruit sans voyelle est ignoré, et une voix de fond ne prolonge plus la phrase. */
window.OrynOreille = (app, Moi) => {
  const voise = window.OrynMoi.voise, qui = () => !!Moi?.actif();
  const SR = 16000, ATT = 7000, MAX = 30000; let ctx = null, flux = null, src = null, noeud = null, puits = null, charge = null, vad = null, niv = 0, rec = null, libT = 0;
  const RS = window.SpeechRecognition || window.webkitSpeechRecognition, err = (code, dit) => Object.assign(Error(code), { code, dit });
  const peutServeur = () => !!(app.ecouteServeur() && navigator.mediaDevices?.getUserMedia && (window.AudioContext || window.webkitAudioContext));
  const moteur = () => { const c = app.moteurEcoute(); return c === 'navigateur' && RS ? 'navigateur' : peutServeur() ? 'serveur' : RS ? 'navigateur' : null; };

  /* ---------- capture ---------- */
  const PORTE = `registerProcessor('oryn-micro',class extends AudioWorkletProcessor{constructor(){super();this.b=new Float32Array(1024);this.n=0}process(i){const x=i[0][0];if(!x)return true;for(let k=0;k<x.length;k++){this.b[this.n++]=x[k];if(this.n===1024){this.port.postMessage(this.b.slice());this.n=0}}return true}})`;
  /* une seule ouverture à la fois ; si l'on part pendant qu'elle se fait, le micro est rendu aussitôt */
  /* sourdine : la piste reste accordée par l'iPhone, mais ne livre que du silence */
  /* un accord permanent se lit avant la toute première ouverture ; dans l'app installée, il n'existe pas */
  let acquis = false; if (navigator.standalone !== true) try { navigator.permissions?.query({ name: 'microphone' }).then(p => { acquis = p.state === 'granted'; }, () => {}); } catch (e) {}
  const DORT = 60 * 6e4; let sourd = false; const vif = () => !!flux && flux.getAudioTracks().some(t => t.readyState === 'live'), son = v => { sourd = !v; flux?.getAudioTracks().forEach(t => { t.enabled = v; }); };
  /* Safari a retenu l'accord : rouvrir ne redemande rien, mais prend jusqu'à une seconde, avant chaque phrase et chaque réponse. Le temps d'un échange, il reste donc prêt ; rendu dès qu'on quitte la page */
  const repos = () => app.gardeMicro?.() ? DORT : acquis && app.microPret?.() && !document.hidden ? 9e4 : 0;
  function pose() { const g = repos(); if (!g || !vif()) return ferme(); son(false); niv = 0; clearTimeout(libT); libT = setTimeout(() => { if (!vad) ferme(); }, g); }
  /* de retour dans l'app, l'iPhone rend le son au bout d'un instant ; s'il ne le rend pas, la piste est morte et il faut la rouvrir */
  const muette = () => flux.getAudioTracks().every(t => t.muted), rendue = ms => new Promise(ok => { const T = flux.getAudioTracks(), fin = () => { clearTimeout(g); T.forEach(t => t.removeEventListener('unmute', fin)); ok(); }, g = setTimeout(fin, ms); T.forEach(t => t.addEventListener('unmute', fin)); });
  let veut = false, ouv = null; const ouvre = () => { veut = true; return ouv = ouv || ouvreMicro().finally(() => { ouv = null; }); };
  async function ouvreMicro() {
    clearTimeout(libT); if (vif()) { son(true); if (ctx?.state === 'running' && noeud && !muette()) return; } else if (flux) defait();
    /* le contexte est créé dans le geste de la personne, avant toute attente : iOS l'exige */
    ctx = ctx && ctx.state !== 'closed' ? ctx : new (window.AudioContext || window.webkitAudioContext)(); const rp = ctx.resume?.();
    try { if (navigator.audioSession) navigator.audioSession.type = 'play-and-record'; } catch (e) {}
    if (vif() && muette()) { await rendue(700); if (flux && muette()) { flux.getTracks().forEach(t => t.stop()); flux = null; } if (!ctx || !veut) return pose(); }
    if (!vif()) try { sourd = false; flux = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: true, channelCount: 1 } }); }
    catch (e) { ferme(); throw e.name === 'NotAllowedError' || e.name === 'SecurityError' ? err('micro_refuse', 'L’accès au micro est refusé{M}. Il se rétablit dans les réglages du navigateur ; en attendant, écrivez-moi.') : e.name === 'NotFoundError' ? err('micro_absent', 'Je ne trouve pas de micro sur cet appareil{M}.') : err('micro', 'Le micro n’a pas pu démarrer{M}. Une autre app l’utilise peut-être.'); }
    /* micro débranché, ou repris par un appel : on ne reste pas à attendre un son qui ne viendra plus */
    for (const t of flux.getAudioTracks()) t.onended = () => { if (vad && !vad.garde) fini(null); };
    if (!veut || !ctx) return pose();
    /* hors d'un geste, iOS peut laisser le contexte en pause : on réessaie micro ouvert, et on le dit plutôt que d'attendre sans fin */
    ctx.resume?.().catch?.(() => {}); await Promise.race([rp, new Promise(r => setTimeout(r, 900))]); if (!veut || !ctx) return pose(); if (ctx.state !== 'running') { app.gardeMicro?.() ? (defait(), pose()) : ferme(); throw err('micro', 'Touchez le micro pour que je vous écoute{M}.'); }
    try { src?.disconnect(); noeud?.disconnect(); puits?.disconnect(); } catch (e) {} noeud = null; src = ctx.createMediaStreamSource(flux); puits = ctx.createGain(); puits.gain.value = 0; puits.connect(ctx.destination);
    if (ctx.audioWorklet) { if (!charge) { const u = URL.createObjectURL(new Blob([PORTE], { type: 'text/javascript' })); charge = ctx.audioWorklet.addModule(u).finally(() => URL.revokeObjectURL(u)); } try { await charge; noeud = new AudioWorkletNode(ctx, 'oryn-micro'); noeud.port.onmessage = e => trame(e.data); } catch (e) { noeud = null; } if (!veut || !ctx) return pose(); }
    if (!noeud) { noeud = ctx.createScriptProcessor(1024, 1, 1); noeud.onaudioprocess = e => trame(e.inputBuffer.getChannelData(0).slice()); }
    src.connect(noeud); noeud.connect(puits);
  }
  /* le micro est rendu à l'appareil : le voyant s'éteint */
  function defait() { try { src?.disconnect(); noeud?.disconnect(); puits?.disconnect(); } catch (e) {} if (noeud?.port) noeud.port.onmessage = null; src = noeud = puits = null; niv = 0; if (ctx) { ctx.close?.().catch?.(() => {}); ctx = null; charge = null; } }
  function ferme() { clearTimeout(libT); defait(); flux?.getTracks().forEach(t => t.stop()); flux = null; sourd = false; try { if (navigator.audioSession) navigator.audioSession.type = 'playback'; } catch (e) {} }
  const relache = () => { clearTimeout(libT); libT = setTimeout(() => { if (!vad) pose(); }, 400); };

  /* ---------- détection de la parole : seuil qui suit le bruit de la pièce ---------- */
  let fond = .006; const REL = .1;
  /* Être interrompu. Pendant qu'il parle, le micro l'entend aussi, lui. La force exacte de sa voix est connue (ref) : on apprend quelle part
     en revient dans le micro (l'écho), et seul ce qui la dépasse compte. Au premier doute il se tait ; si le son continue sans lui, c'est la
     personne et il écoute ; sinon c'était son écho, il reprend où il en était et s'en souvient. Réglé sur 330 essais simulés par réglage
     (écho 0,03 à 0,45) : une phrase sur dix manquait, un mot bref sur trois ; il se tait en 0,1 à 0,2 s. */
  let echo = .12, appris = 0;
  /* Quelqu'un parle par-dessus : est-ce la bonne personne ? On écoute une seconde (deux si le doute reste). Si c'est un autre, la lecture reprend.
     Après deux fausses alertes (télévision, conversation à côté), il vérifie AVANT de se taire. */
  const bout = (v, ms) => wav(v.B.slice(-Math.ceil(ms / 1000 * ctx.sampleRate / 1024)), ctx.sampleRate), morceau = (v, ms) => bout(v, ms).pcm, pris = v => { v.garde = v.qui = false; v.parle = true; v.t0 = v.doute || v.t; v.calme = 0; v.vu = true; v.debut(); }, autre = v => { v.autres = (v.autres || 0) + 1; v.plus = v.k = v.doute = v.qui = v.n = 0; v.reprend(); };
  function verifie(v, r, dt) {
    v.calme = r > Math.max(.011, fond * 3) ? 0 : v.calme + dt; const d = v.t - v.doute; if (v.sur || !(d > (v.pas ? 1900 : 1000) || v.calme > 420)) return; v.sur = 1; const fin = v.pas || v.calme > 420;
    Moi.juge(morceau(v, d + 120)).then(j => { if (vad !== v) return; v.sur = 0; j.ok ? pris(v) : fin ? (v.pas = 0, autre(v)) : (v.pas = 1); });
  }
  function garde(v, x, r, dt) {
    v.env = Math.max(v.ref(), v.env * Math.exp(-dt / (v.doute ? 90 : 170))); v.B.push(x); if (v.qui) return verifie(v, r, dt);
    if (!v.doute) {
      while (v.B.length * dt > (v.autres > 1 ? 1500 : 380)) v.B.shift(); const k = r / Math.max(.12, v.env), haut = r > Math.max(.014, fond * 3.5, echo * v.env * 1.7);
      if (appris < 260 && v.t < 1500) { if (v.env > .15) { appris += dt; echo += (k - echo) * (k > echo ? .5 : .05); } return; }
      if (haut) { v.plus += dt; v.k = Math.max(v.k, k); if (v.autres > 1 && qui()) { if (v.plus > 500 && !v.sur && v.t > (v.apres || 0)) { v.sur = 1; v.apres = v.t + 700; Moi.juge(morceau(v, 1400)).then(j => { v.sur = 0; if (vad === v && j.ok && !j.panne) { v.pause(); v.doute = v.t; pris(v); } }); } return; } if (v.plus > 55 && v.faux < 4) { v.doute = v.t; v.n = 0; v.pause(); } return; }
      v.plus = Math.max(0, v.plus - dt); if (!v.plus) v.k = 0; if (v.env > .15) echo += (k - echo) * (k > echo ? .1 : .012); else if (v.env < .02) fond += (r - fond) * (r < fond ? .2 : .02); return;
    }
    /* ce qui reste de l'écho s'éteint vite ; une personne, elle, continue */
    const d = v.t - v.doute; if (d > 120 && r > Math.max(.011, fond * 3, Math.min(Math.max(echo, v.k), echo * 3 + .1) * v.env * 1.5)) v.n++;
    if (v.n >= 3) { if (qui()) { v.qui = true; v.calme = v.pas = v.sur = 0; } else pris(v); }
    else if (d > 520) { echo = Math.max(echo, Math.min(3, v.k * 1.05)); v.faux++; v.plus = v.k = v.doute = 0; v.reprend(); }
  }
  function trame(x) {
    if (sourd) return;
    let s = 0; for (let i = 0; i < x.length; i++) s += x[i] * x[i]; const r = Math.sqrt(s / x.length); niv += (Math.min(1, r * 9) - niv) * .55; const v = vad; if (!v) return; /* le premier vrai son : c'est à partir de là qu'il entend, pas avant */ if (v.ouvert && (r > 0 || v.t > 400)) { v.ouvert(); v.ouvert = null; }
    const dt = x.length / ctx.sampleRate * 1000; v.t += dt; if (v.garde) return garde(v, x, r, dt); if (v.parle) v.pic = Math.max(r, (v.pic || 0) * Math.exp(-dt / 6000)); const seuil = Math.max(.011, fond * 3.2), parle = r > (v.parle ? Math.max(seuil * .62, v.pic * REL) : seuil); if (!parle) fond += (r - fond) * (r < fond ? .2 : .02);
    v.B.push(x); if (!v.parle) { v.plus = parle ? v.plus + dt : Math.max(0, v.plus - dt * .5); while (v.B.length * dt > 420) v.B.shift(); if (v.plus > 85) { v.parle = true; v.t0 = v.t; v.calme = 0; v.debut?.(); } else if (v.att && v.t > v.att) fini(null); return; }
    /* la transcription part dès la première respiration ; si elle revient à temps, elle dit si la phrase est finie ou restée en l'air (« demain à… ») */
    v.calme = parle ? 0 : v.calme + dt; const d = v.t - v.t0; if (parle) v.tot = v.su = null; else if (!v.brut && !v.tot && v.calme > 180 + 130 * (v.nt || 0) /* qui marque des pauses en marquera d'autres : inutile de tout transcrire à chacune */ && d > 600 && (v.nt = (v.nt || 0) + 1) < 4) { const p = v.tot = lit(wav(v.B, ctx.sampleRate)); p.then(t => { if (v.tot === p) v.su = t !== REFUS && ENLAIR.test(t) ? 'suite' : t !== REFUS && v.net?.(t) ? 'net' : 'fin'; }, () => {}); }
    suivi(v, d);
    if (v.calme > (v.brut ? 780 : v.su === 'suite' ? 1500 : v.su === 'fin' ? 600 : v.su === 'net' ? 450 /* une commande complète, qui ne fait que lire : inutile d'attendre davantage */ : d < 900 ? 850 : 680) || d > MAX) fini(v.B);
  }
  /* pendant une phrase longue : si la personne s'est tue et que quelqu'un d'autre continue, on s'arrête à elle ; si ce n'était jamais elle, on repart de zéro */
  function suivi(v, d) {
    if (v.brut || v.sur2 || !qui() || !Moi.vif || d < 2400 || v.t - (v.der || 0) < 1100) return; v.der = v.t; v.sur2 = 1;
    const m = bout(v, 1700); Moi.note(m.pcm, v.pic * m.g * .7).then(c => { v.sur2 = 0; if (vad !== v || c == null) return; if (c > .36) v.elle = 1; v.loin = c < .2 ? (v.loin || 0) + 1 : 0; if (v.loin < 2) return; if (v.elle || v.vu) { v.mele = 1; fini(v.B); } else if (v.loin > 2) { v.B = []; v.parle = false; v.plus = v.calme = v.loin = v.pic = v.nt = 0; v.tot = null; if (v.att) v.att = v.t + 5000; v.autre?.(); } });
  }
  function fini(B) { const v = vad; if (!v) return; vad = null; v.ok(B && B.length * 1024 / ctx.sampleRate > .3 ? { ...wav(B, ctx.sampleRate), tot: v.mele ? null : v.tot, tri: !!v.mele, vu: v.vu, sur: v.forcee } : null); }
  /* 16 kHz mono, moyenne sur chaque pas : largement suffisant pour la voix, et trois fois plus léger à envoyer */
  function wav(B, sr) {
    const n = B.reduce((a, b) => a + b.length, 0), T = new Float32Array(n); let o = 0; for (const b of B) { T.set(b, o); o += b.length; } const p = sr / SR, N = Math.floor(n / p), d = new DataView(new ArrayBuffer(44 + N * 2)), w = (q, t) => [...t].forEach((c, i) => d.setUint8(q + i, c.charCodeAt(0)));
    let pk = 0; const R = new Float32Array(N); for (let i = 0; i < N; i++) { const a = Math.floor(i * p), z = Math.max(a + 1, Math.floor((i + 1) * p)); let s = 0; for (let k = a; k < z && k < n; k++) s += T[k]; R[i] = s / (z - a); pk = Math.max(pk, Math.abs(R[i])); } const g = pk ? Math.min(8, .9 / pk) : 1;
    w(0, 'RIFF'); d.setUint32(4, 36 + N * 2, true); w(8, 'WAVEfmt '); d.setUint32(16, 16, true); d.setUint16(20, 1, true); d.setUint16(22, 1, true); d.setUint32(24, SR, true); d.setUint32(28, SR * 2, true); d.setUint16(32, 2, true); d.setUint16(34, 16, true); w(36, 'data'); d.setUint32(40, N * 2, true); for (let i = 0; i < N; i++) d.setInt16(44 + i * 2, Math.max(-1, Math.min(1, R[i] * g)) * 32767, true);
    for (let i = 0; i < N; i++) R[i] *= g; return { octets: new Uint8Array(d.buffer), s: N / SR, pcm: R, g };
  }
  /* l'attente se compte en son reçu ; si le micro n'en livre plus du tout, une minuterie y met fin */
  const attends = o => new Promise(ok => { fini(null); let s = 0; const v = vad = { B: [], t: 0, plus: 0, parle: false, calme: 0, ...o, ok: x => { clearInterval(s); ok(x); } }; if (o.att) { let av = -1; s = setInterval(() => { if (vad !== v) return clearInterval(s); if (v.t === av) fini(v.parle ? v.B : null); av = v.t; }, 3e3); } });
  const b64 = u => { let s = ''; for (let i = 0; i < u.length; i += 32768) s += String.fromCharCode(...u.subarray(i, i + 32768)); return btoa(s); };
  /* phrases que Whisper invente quand il n'entend que du bruit */
  const FANTOME = /sous-titr|amara\.org|merci d'avoir regard|abonnez-vous|^\W*(?:merci\W*|\.+|musique|\[.*\]|\(.*\))\W*$/i;
  /* reconnaître la personne, puis seulement transcrire. Rend le texte, ou REFUS (la voix d'un autre, ou un bruit) */
  const ENLAIR = /(?:,|…|\.\.\.|(?:^|[ '’])(?:de|du|des|d|le|la|les|l|un|une|à|au|aux|et|ou|où|pour|avec|dans|sur|chez|vers|par|que|qui|qu|mon|ma|mes|mais|puis|donc|euh|entre|parce que))\W*$/i;
  const REFUS = Symbol('refus'); let rejet = null, refus = 0;
  async function lit(a) {
    if (!a.sur && !a.vu && window.OrynMoi.utile(a.pcm).length < SR && voise(a.pcm) < .05) return REFUS; if (!qui() || a.sur) return envoie(a);
    const j = await Moi.juge(a.pcm, { tri: a.tri }); if (!j.ok && !a.vu) { rejet = { a, t: Date.now() }; return REFUS; } return envoie(j.pcm.length < a.pcm.length ? wav([j.pcm], SR) : a);
  }
  const transcrit = async a => { const t = await (a.sur ? envoie(a) : a.tot || lit(a)); return t === REFUS ? '' : t; };
  /* La transcription rapide (0,2 s au lieu de 1,3, aussi juste : mesuré sur 32 ordres dits par des inconnus, 25/12) compte dix fois plus dans la réserve gratuite du jour :
     un quart d'heure de parole par jour (UTC, comme la réserve), puis Whisper. Les phrases entendues en attendant son nom n'y ont droit que si l'on n'écoute qu'une voix. */
  const JOURV = 900, vite = a => { if (a.nom && !qui()) return 0; const j = new Date().toISOString().slice(0, 10), b = app.LS.get('omni.jv.vite', null), s = (b?.j === j ? b.s : 0) + a.s; if (s > JOURV) return 0; app.LS.set('omni.jv.vite', { j, s: Math.round(s * 10) / 10 }); return 1; };
  async function envoie(a) { const r = await app.api('/api/ia/ecoute', { method: 'POST', body: { audio: b64(a.octets), ...(vite(a) ? { vite: 1 } : {}) } }), t = String(r.texte || '').trim(); return FANTOME.test(t.replace(/[’]/g, '\'')) && !(/^merci\W*$/i.test(t) && a.s > .5) ? '' : t; }

  /* ---------- écouter une phrase ---------- */
  let my = 0, appel = 0, bat = -1e9;
  async function ecoute({ ouvert, debut, partiel, transcrit: tr, autre: au, net, attente = ATT } = {}) {
    const id = ++my, m = moteur(); refus = 0; if (!m) throw err('sans_ecoute', 'Ce navigateur ne sait pas m’écouter{M}. Écrivez-moi, je réponds tout autant.');
    if (m === 'navigateur') return navigateur({ ouvert, debut, partiel, attente });
    await ouvre(); if (id !== my || !flux) return null; if (qui()) Moi.charge().catch(() => {});
    /* tant que ce n'est pas la bonne personne, l'écoute continue, vingt secondes au plus */
    for (const fin = performance.now() + attente + 2e4; ;) {
      const a = await attends({ att: attente, ouvert: () => { ouvert?.(); ouvert = null; }, debut, net, autre: () => { refus++; au?.(); } }); if (id !== my) return null; if (!a) { relache(); return ''; }
      let su = 0; const p = a.sur ? envoie(a) : a.tot || lit(a), g = qui() && !a.sur ? setTimeout(() => { su = 1; tr?.(); }, 260) : (tr?.(), 0); let t; try { t = await p; } finally { clearTimeout(g); } if (id !== my) return null;
      if (t !== REFUS) { relache(); return t; } refus += rejet && Date.now() - rejet.t < 4e3 ? 1 : 0; if (rejet && Date.now() - rejet.t < 4e3) au?.(); else if (su || !qui()) au?.(1); if (performance.now() > fin) { relache(); return ''; }
    }
  }
  /* « C'était moi » : la phrase écartée est transcrite, et la voix apprise s'en souvient */
  async function cetaitmoi() { const r = rejet; rejet = null; if (!r || Date.now() - r.t > 6e4) return ''; coupe(); Moi.ajoute(r.a.pcm).catch(() => {}); return envoie(r.a); }
  /* une phrase telle quelle, pour apprendre la voix ou l'essayer : rien n'est envoyé */
  async function capture(attente = 9e3) { const id = ++my; if (moteur() !== 'serveur') throw err('sans_ecoute', 'Ce navigateur ne sait pas m’écouter{M}.'); await ouvre(); if (id !== my || !flux) return null; const a = await attends({ att: attente, brut: 1 }); relache(); return id === my ? a : null; }
  function navigateur({ ouvert, debut, partiel, attente }) {
    return new Promise((ok, ko) => { let t = '', fin = false; const r = rec = new RS(); r.lang = 'fr-FR'; r.interimResults = true; r.continuous = false; r.maxAlternatives = 1; const g = setTimeout(() => r.stop(), attente + 2000);
      r.onaudiostart = () => ouvert?.(); r.onspeechstart = () => debut?.(); r.onresult = e => { clearTimeout(g); t = [...e.results].map(x => x[0].transcript).join(' ').trim(); bat = performance.now(); partiel?.(t); };
      r.onerror = e => { if (e.error === 'no-speech' || e.error === 'aborted') return; fin = true; clearTimeout(g); ko(e.error === 'not-allowed' || e.error === 'service-not-allowed' ? err('micro_refuse', 'L’accès au micro est refusé{M}. Il se rétablit dans les réglages du navigateur ; en attendant, écrivez-moi.') : e.error === 'network' ? err('ecoute', 'La reconnaissance vocale du navigateur est injoignable{M}. Écrivez-moi, je réponds tout autant.') : err('ecoute', 'La reconnaissance vocale n’a pas abouti{M}.')); };
      r.onend = () => { clearTimeout(g); niv = 0; if (rec === r) rec = null; if (!fin) ok(r.jete ? null : t); }; try { r.start(); } catch (e) { ko(err('ecoute', 'La reconnaissance vocale n’a pas pu démarrer{M}.')); } });
  }
  /* « j'ai fini » : ce qui a été dit part tout de suite */
  function termine() { if (rec) return rec.stop(); if (vad) { vad.forcee = vad.parle; fini(vad.parle ? vad.B : null); } }
  function coupe() { my++; appel++; veut = false; if (rec) { rec.jete = 1; try { rec.abort(); } catch (e) {} rec = null; } if (vad) { const v = vad; vad = null; v.ok(null); } pose(); }

  /* ---------- être interrompu : voir garde(). o = { ref, pause, reprend, coupe(promesse du son) } ---------- */
  async function guette(o) { if (moteur() !== 'serveur') return () => {}; await ouvre(); if (!flux) return () => {}; let fait = 0; const p = attends({ garde: true, env: 0, k: 0, n: 0, doute: 0, faux: 0, ref: o.ref, pause: o.pause, reprend: o.reprend, debut: () => { fait = 1; o.coupe(p); } }), v = vad; if (qui()) Moi.charge().catch(() => {}); return () => { if (!fait && vad === v) { vad = null; relache(); } }; }
  /* ---------- appel par le nom : page ouverte seulement. Chaque phrase entendue est transcrite pour savoir si elle commence par le nom ---------- */
    async function surAppel(f) { const id = ++appel; if (moteur() !== 'serveur') return false; await ouvre(); if (!flux || id !== appel) return false; (async () => { while (id === appel) { const a = await attends({}); if (id !== appel) return; if (!a || a.s > 14) continue; a.nom = 1; let t = ''; try { t = await transcrit(a); } catch (e) { continue; } if (id === appel && t) f(t); } })(); return true; }
  const finAppel = () => { appel++; if (vad) { const v = vad; vad = null; v.ok(null); } };
  /* en arrière-plan, l'iPhone coupe lui-même le son : la piste est gardée, sinon il redemanderait l'accord au retour */
  document.addEventListener('visibilitychange', () => { if (document.hidden) { appel++; coupe(); clearTimeout(libT); } else if (flux && !vad) pose(); });
  return { moi: Moi, moteur, capture, cetaitmoi, get refus() { return refus; }, prepare: () => moteur() === 'serveur' ? ouvre() : null, ecoute, transcrit, termine, coupe, guette, surAppel, finAppel, /* le navigateur ne donne pas le volume : l'hologramme réagit alors à chaque mot reçu, rien d'autre */ niveau: () => rec ? .75 * Math.exp((bat - performance.now()) / 260) : niv, get ouvert() { return !!flux && !sourd || !!rec; }, /* accordé par l'iPhone, en écoute ou en sourdine */ get garde() { return !!app.gardeMicro?.() && vif(); }, acquis: () => acquis, relache, pose, ferme };
};
