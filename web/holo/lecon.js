/* LES LEÇONS (30/12) : du calcul pur, aucun écran, aucun réseau. Essayé par tests/lecon.mjs.
     lis(md)            une page Notion (« Notion-flavored Markdown ») → { sections, volets, tables }
     cartes(page)       une page → ses cartes : volet dépliant (question, réponse), glossaire, commandes, exercice et son corrigé
     question(c, L)     une carte → la question posée : à choix quand ses voisines font de bons leurres, ouverte sinon
     note / tirage      la répétition espacée : ce que l'on sait revient de plus en plus tard, ce que l'on rate revient demain
     verifie, lignes    ce qu'écrit Gemini (une question JSON par ligne) : rien n'est cru, tout est contrôlé
     extraits, tranche  la partie d'un long texte qui répond à une question, ou qui n'a pas encore servi
   Un texte propre n'a qu'une marque : `code` entre accents graves. html() est la seule façon de l'afficher. */
window.OrynLecon = (() => {
  const nz = s => String(s ?? '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
  /* une petite empreinte stable : le nom d'une carte ou d'un paquet dans la progression */
  const cle = s => { let h = 0x811c9dc5, g = 0x1505; for (const c of String(s)) { const k = c.codePointAt(0); h = Math.imul(h ^ k, 0x01000193) >>> 0; g = (Math.imul(g, 33) ^ k) >>> 0; } return h.toString(36) + (g % 1296).toString(36).padStart(2, '0'); };

  /* ================= LE TEXTE ================= */
  const HAUT = { 0: '⁰', 1: '¹', 2: '²', 3: '³', 4: '⁴', 5: '⁵', 6: '⁶', 7: '⁷', 8: '⁸', 9: '⁹', '+': '⁺', '-': '⁻', '−': '⁻', n: 'ⁿ', i: 'ⁱ', x: 'ˣ', k: 'ᵏ', t: 'ᵗ' }, BAS = { 0: '₀', 1: '₁', 2: '₂', 3: '₃', 4: '₄', 5: '₅', 6: '₆', 7: '₇', 8: '₈', 9: '₉', n: 'ₙ', i: 'ᵢ', x: 'ₓ', k: 'ₖ' };
  const SIGNES = { times: '×', div: '÷', cdot: '·', approx: '≈', simeq: '≃', leq: '≤', le: '≤', leqslant: '≤', geq: '≥', ge: '≥', geqslant: '≥', neq: '≠', ne: '≠', pm: '±', infty: '∞', sum: 'Σ', prod: 'Π', to: '→', rightarrow: '→', mapsto: '↦', Rightarrow: '⇒', Leftrightarrow: '⇔', iff: '⇔', implies: '⇒', in: '∈', notin: '∉', cup: '∪', cap: '∩', subset: '⊂', emptyset: '∅', forall: '∀', exists: '∃', land: '∧', lor: '∨', neg: '¬', oplus: '⊕', alpha: 'α', beta: 'β', gamma: 'γ', delta: 'δ', Delta: 'Δ', lambda: 'λ', mu: 'µ', pi: 'π', rho: 'ρ', sigma: 'σ', theta: 'θ', omega: 'ω', Omega: 'Ω', epsilon: 'ε', partial: '∂', ldots: '…', dots: '…', cdots: '…', mid: '|', quad: '  ', qquad: '   ', lfloor: '⌊', rfloor: '⌋', lceil: '⌈', rceil: '⌉', bar: '', overline: '', vec: '', mathbb: '', mathrm: '', mathbf: '', text: '', textbf: '', operatorname: '', left: '', right: '', displaystyle: '', big: '', Big: '' };
  const groupe = (s, i) => { if (s[i] !== '{') return s[i] === '\\' ? [(/^\\[a-zA-Z]+/.exec(s.slice(i)) || [s.slice(i, i + 2)])[0], i + (/^\\[a-zA-Z]+/.exec(s.slice(i)) || ['..'])[0].length] : [s[i] ?? '', i + 1]; let d = 0; for (let k = i; k < s.length; k++) { if (s[k] === '{') d++; else if (s[k] === '}' && !--d) return [s.slice(i + 1, k), k + 1]; } return [s.slice(i + 1), s.length]; };
  /* une formule LaTeX simple, en caractères lisibles : assez pour des cours de lycée ou d'informatique */
  function maths(s, prof = 0) {
    if (prof > 8) return s; let o = ''; s = s.replace(/\{,\}/g, ',').replace(/\\[,;:!]/g, '\u202f').replace(/\\ /g, ' ').replace(/\\\\/g, ' ; ').replace(/&/g, ' ').replace(/\\(?:begin|end)\{[^}]*\}/g, ' ');
    for (let i = 0; i < s.length;) { const c = s[i];
      if (c === '\\') { const m = /^\\([a-zA-Z]+)/.exec(s.slice(i)); if (!m) { o += s[i + 1] ?? ''; i += 2; continue; } i += m[0].length;
        if (/^[dt]?frac$/.test(m[1])) { let a, b; [a, i] = groupe(s, i); [b, i] = groupe(s, i); a = maths(a, prof + 1).trim(); b = maths(b, prof + 1).trim(); const p = x => /^[\p{L}\p{N},.²³]+$/u.test(x) || /^\(.*\)$/.test(x) ? x : `(${x})`; o += p(a) + '/' + p(b); continue; }
        if (m[1] === 'sqrt') { while (s[i] === ' ') i++; if (s[i] === '[') i = s.indexOf(']', i) + 1 || s.length; let a; [a, i] = groupe(s, i); a = maths(a, prof + 1).trim(); o += '√' + (/^[\p{L}\p{N},.]+$/u.test(a) ? a : `(${a})`); continue; }
        o += m[1] in SIGNES ? SIGNES[m[1]] : m[1]; continue; }
      if (c === '^' || c === '_') { let a; [a, i] = groupe(s, i + 1); a = maths(a, prof + 1).trim(); const T = c === '^' ? HAUT : BAS; o += a && [...a].every(x => T[x]) ? [...a].map(x => T[x]).join('') : c === '_' && /^[\p{L} -]+$/u.test(a) ? ' ' + a + ' ' : `${c}(${a})`; continue; }
      if (c !== '{' && c !== '}') o += c; i++; }
    return o.replace(/[ \t]{2,}/g, ' ');
  }
  /* le texte d'une ligne Notion, sans balise : il ne garde que `code`. Ce qui est dans un code est rendu tel quel, « <(cmd) » compris */
  function net(s) {
    const C = [], mets = x => { C.push(String(x).replace(/`/g, 'ˋ')); return `\u0001${C.length - 1}\u0002`; };
    return String(s ?? '').replace(/<code>([\s\S]*?)<\/code>/gi, (m, x) => mets(x.replace(/\\([|\\])/g, '$1'))).replace(/(`+)([^`]|[^`][\s\S]*?[^`])\1(?!`)/g, (m, a, x) => mets(x.replace(/\\\|/g, '|')))
      .replace(/\$`([^`]*)`\$/g, (m, x) => maths(x)).replace(/(?<![\\\p{L}\p{N}])\$(?=\S)([^$\n]*?[^\s\\$])\$(?!\d)/gu, (m, x) => /\\|\^|_|=|[<>+*/]|^[\p{L}\d,.{}() ]{1,40}$/u.test(x) ? maths(x) : m)
      .replace(/<br\s*\/?>/gi, ' ').replace(/<\/?(?:b|i|u|s|em|strong|span|mention|page|database|callout|columns?|sub|sup|a|td|th|tr|table|colgroup|col|synced-block)(?:\s[^<>]*)?\/?>/gi, '').replace(/!\[([^\]]*)\]\([^)]*\)/g, '$1').replace(/\[([^\]]+)\]\([^)\s]*\)/g, '$1').replace(/\s*\{(?:color|toggle)="[^"]*"[^}]*\}/g, '')
      .replace(/(\*\*|__)(?=\S)([\s\S]*?\S)\1/g, '$2').replace(/(?<![\\\p{L}\p{N}*])\*(?=\S)([^*\n]*?\S)\*(?![\p{L}\p{N}*])/gu, '$1').replace(/~~(.+?)~~/g, '$1').replace(/&(amp|lt|gt|quot|nbsp|#39);/g, (m, k) => ({ amp: '&', lt: '<', gt: '>', quot: '"', nbsp: ' ', '#39': '\'' })[k]).replace(/\\([\\`*_{}[\]()#+\-.!|<>$~&"'])/g, '$1')
      .replace(/\s+/g, ' ').replace(/\u0001(\d+)\u0002/g, (m, i) => '`' + C[i] + '`').trim();
  }
  const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', '\'': '&#39;' })[c]);
  const html = s => esc(s).replace(/`([^`\n]+)`/g, '<code>$1</code>').replace(/ (?=[?!:;»])/g, '\u00a0').replace(/« /g, '«\u00a0').replace(/\n/g, '<br>');
  /* à voix haute : sans accents graves */
  const oral = s => String(s ?? '').replace(/`/g, '').replace(/\n+/g, '. ');

  /* ================= UNE PAGE NOTION ================= */
  const bloc = L => { const o = []; let code = false; for (const l of L) { if (typeof l !== 'string') continue; if (/^\s*```/.test(l)) { code = !code; continue; } if (code) { if (l.trim()) o.push('`' + l.trim().replace(/`/g, 'ˋ') + '`'); continue; } if (/^\s*(?:-{3,}|\$\$)\s*$/.test(l) || /^\s*\|?[\s:|-]+\|[\s:|-]*$/.test(l)) continue; const t = net(l.replace(/^\s*(?:[-*+]|\d+\.) (?:\[[ x]\] )?/, m => /\d/.test(m) ? m.trim() + ' ' : '• ').replace(/^\s*#{1,6} /, '').replace(/^\s*>\s?/, '').replace(/^\s*\|/, '').replace(/\|\s*$/, '')); if (t && t !== '•') o.push(t); } return o.join('\n'); };
  const cellules = l => l.trim().replace(/^\|/, '').replace(/\|$/, '').split(/(?<!\\)\|/).map(net);
  function lis(md) {
    const L = String(md || '').replace(/\r/g, '').split('\n'), S = [{ t: '', n: 0, l: [] }], V = [], T = []; let code = false, P = [], table = null;
    const ici = () => S.at(-1).t, finT = () => { if (table && table.l.length) T.push(table); table = null; };
    for (let i = 0; i < L.length; i++) { const l = L[i], u = l.trim();
      if (/^```/.test(u)) code = !code; else if (!code) {
        /* un volet : son titre à la ligne suivante, puis ce qu'il cache. L'ancienne écriture (<details>) est comprise aussi */
        if (/^<(?:toggle|details)(?:\s[^>]*)?>/.test(u)) { finT(); P.push({ de: S.at(-1).l.length, s: ici(), l: [], q: null, avant: S.at(-1).l.slice() }); const r = u.replace(/^<(?:toggle|details)(?:\s[^>]*)?>/, ''); if (r) P.at(-1).l.push(r); continue; }
        if (/^<\/(?:toggle|details)>/.test(u) && P.length) { const v = P.pop(), R = v.l.slice(); let q = ''; while (R.length && !(q = net(R.shift().replace(/<\/?summary>/g, ''))));
          const w = { q, r: bloc(R), s: v.s, avant: bloc(v.avant) }; if (P.length) P.at(-1).l.push(q, ...R); else { V.push(w); S.at(-1).l.push({ v: w }); } continue; }
        const h = !P.length && /^(#{1,6}) +(.+)$/.exec(u); if (h) { finT(); S.push({ t: net(h[2]), n: h[1].length, l: [] }); continue; }
        if (/^<table[\s>]/.test(u) && !P.length) { let b = l; while (i + 1 < L.length && !/<\/table>/.test(b)) b += '\n' + L[++i]; const R = [...b.matchAll(/<tr[^>]*>([\s\S]*?)<\/tr>/g)].map(m => [...m[1].matchAll(/<t[dh][^>]*>([\s\S]*?)<\/t[dh]>/g)].map(x => net(x[1]))).filter(r => r.length); if (R.length > 1) { const t = { s: ici(), tete: R[0], l: R.slice(1) }; T.push(t); S.at(-1).l.push({ t }); } continue; }
        if (/^\|.*\|$/.test(u) && !P.length) { const c = cellules(l); if (!table) { table = { s: ici(), tete: c, l: [] }; S.at(-1).l.push({ t: table }); } else if (!/^[\s:|-]+$/.test(u)) table.l.push(c); continue; } finT(); }
      if (P.length) P.at(-1).l.push(l); else S.at(-1).l.push(l); }
    finT(); return { sections: S.filter(s => s.t || s.l.some(x => typeof x !== 'string' || x.trim())), volets: V, tables: T };
  }
  /* le même contenu, en texte simple : ce qui part à l'IA si la personne l'accepte */
  const ligne = x => typeof x === 'string' ? null : x.v ? `${x.v.q}\n${x.v.r}` : [x.t.tete, ...x.t.l].map(r => r.join(' | ')).join('\n');
  const enTexte = s => { const o = [], B = []; const vide = () => { const t = bloc(B.splice(0)); if (t) o.push(t); }; for (const x of s.l) if (typeof x === 'string') B.push(x); else { vide(); o.push(ligne(x)); } vide(); return o.join('\n'); };
  const texte = md => lis(md).sections.map(s => (s.t ? '#'.repeat(Math.min(3, s.n)) + ' ' + s.t + '\n' : '') + enTexte(s)).join('\n\n').trim();

  /* ================= LES CARTES ================= */
  const col = (T, r) => T.findIndex(x => r.test(nz(x)));
  /* g : « q » volet, « def » terme et définition, « cmd » commande et rôle, « exo » énoncé et corrigé, « ia » écrite par Gemini. k : son nom dans la progression */
  function cartes(p) {
    const L = [], V = new Set(), a = (g, q, r, o) => { q = String(q || '').trim(); r = String(r || '').trim(); if (q.length < 2 || r.length < 1 || q.length > 1500) return; const k = cle(g + '|' + nz(q)); if (V.has(k)) return; V.add(k); L.push({ g, q, r: r.slice(0, 1800), k, ...o }); };
    const role = p.c && Object.entries(p.c).find(([k]) => /^(?:role|description|definition|a quoi ca sert)$/.test(nz(k)))?.[1], ex = p.c && Object.entries(p.c).find(([k]) => /^exemples?$/.test(nz(k)))?.[1];
    if (role && /commande|cheat/.test(nz(p.base))) a('cmd', p.t, net(role), ex ? { x: net(ex) } : {}); if (!p.md) return L; const D = lis(p.md);
    for (const v of D.volets) { if (/^(?:corriges?|solutions?|reponses?|correction)\b/.test(nz(v.q))) { const T = v.avant.split('\n').filter(l => !/^(?:📖|🎥|📺|🔗)/u.test(l)).join('\n').trim(); a('exo', T || p.t, v.r, { s: v.s }); } else a('q', v.q, v.r, { s: v.s }); }
    for (const t of D.tables) { const n = t.tete, d = col(n, /^(?:definitions?|signification|sens|ce que c'est|explication)/), m = col(n, /^(?:termes?|mots?|notions?|concepts?|sigles?|acronymes?|vocabulaire)/), c = col(n, /^(?:commandes?|raccourcis?|instructions?)/), r = col(n, /^(?:roles?|a retenir|effets?|descriptions?|usages?|ce que ca fait|fonction)/), e = col(n, /^exemples?/);
      for (const l of t.l) if (d >= 0 && m >= 0) a('def', l[m], l[d], { s: t.s }); else if (c >= 0 && r >= 0) a('cmd', l[c], l[r], { s: t.s, ...(e >= 0 && l[e] ? { x: l[e] } : {}) }); }
    return L;
  }
  const melange = (L, h = Math.random) => { L = L.slice(); for (let i = L.length - 1; i > 0; i--) { const j = Math.floor(h() * (i + 1)); [L[i], L[j]] = [L[j], L[i]]; } return L; };
  /* une carte devient une question. L : les cartes du même paquet, où se trouvent les leurres. « ouverte » : jamais de choix */
  function question(c, L = [], { h = Math.random, ouverte } = {}) {
    if (c.g === 'ia') { if (!c.c) return { q: c.q, r: c.r, e: c.e, n: c.n, k: c.k }; const vf = c.c.length < 3, O = vf ? c.c.map((x, i) => i) : melange(c.c.map((x, i) => i), h); return { q: c.q, c: O.map(i => c.c[i]), b: O.indexOf(c.b), e: c.e, n: c.n, k: c.k }; }
    const n = c.s ? c.s.replace(/^[^\p{L}\p{N}]+/u, '') : '', base = { k: c.k, n: /^(?:flashcards?|glossaire|commandes? essentielles?)/i.test(n) ? '' : n };
    if ((c.g === 'def' || c.g === 'cmd') && !ouverte) { const V = melange(L.filter(x => x.g === c.g && x.k !== c.k && nz(x.r) !== nz(c.r) && nz(x.q) !== nz(c.q)), h);
      /* un leurre de longueur voisine : sinon le bon choix se devine à sa taille */
      const pres = (f, t) => { const S = new Set([nz(t)]), R = []; for (const x of V.slice().sort((a, b) => Math.abs(f(a).length - t.length) - Math.abs(f(b).length - t.length)).slice(0, 6)) if (!S.has(nz(f(x)))) { S.add(nz(f(x))); R.push(x); } return melange(R, h).slice(0, 3); };
      const sens = h() < .5 && c.r.length < 190, D = pres(x => sens ? x.q : x.r, sens ? c.q : c.r); if (D.length === 3) { const O = melange([c, ...D], h), cd = c.g === 'cmd', t = cd && !c.q.includes('`') ? '`' + c.q + '`' : c.q, M = x => cd && !x.includes('`') ? '`' + x + '`' : x;
        return { ...base, q: sens ? (cd ? 'Quelle commande correspond à : ' + c.r.replace(/\.$/, '') + ' ?' : 'Quel terme correspond à : ' + c.r.replace(/\.$/, '') + ' ?') : cd ? `À quoi sert ${t} ?` : `Que désigne « ${c.q} » ?`, c: O.map(x => sens ? M(x.q) : x.r), b: O.indexOf(c), e: c.x ? 'Exemple : ' + (c.x.includes('`') ? c.x : '`' + c.x + '`') : '', /* se tromper apprend aussi ce qu'était l'autre */ w: O.map(x => x === c ? '' : sens ? `${M(x.q)} : ${x.r}` : `${cd ? 'Cela, c’est' : 'Cela, c’est la définition de'} ${cd ? M(x.q) : '« ' + x.q + ' »'}.`) }; } }
    return { ...base, q: c.g === 'def' ? `Que désigne « ${c.q} » ?` : c.g === 'cmd' ? `À quoi sert ${c.q.includes('`') ? c.q : '`' + c.q + '`'} ?` : c.q, r: c.r + (c.x ? '\nExemple : ' + (c.x.includes('`') ? c.x : '`' + c.x + '`') : ''), e: '' };
  }

  /* ================= LA MÉMOIRE : UNE CARTE REVIENT DE PLUS EN PLUS TARD ================= */
  /* l'état d'une carte tient en un mot : « palier.jour.justes.fausses ». Un texte, parce que la fusion entre appareils le remplace d'un bloc au lieu de mélanger les nombres */
  const PAS = [1, 1, 3, 7, 16, 35, 90], SUE = 3, etat = s => { const [b, d, j, f] = String(s || '').split('.').map(Number); return s && [b, d, j, f].every(Number.isFinite) ? { b: Math.min(6, Math.max(0, b)), d, j, f } : null; };
  const jour = ymd => Math.round(Date.parse(ymd + 'T00:00:00Z') / 864e5);
  /* v : 2 juste, 1 presque, 0 faux. Une carte revue deux fois le même jour ne monte qu'une fois */
  function note(s, v, J) { const e = etat(s) || { b: 0, d: 0, j: 0, f: 0 }, deja = e.d && e.b && e.d - PAS[e.b] === J; if (v === 2) { if (!deja) e.b = Math.min(6, e.b + 1); e.j++; } else if (v === 1) { e.b = Math.min(e.b, 1); e.j++; } else { e.b = 0; e.f++; } e.d = J + PAS[e.b]; return [e.b, e.d, e.j, e.f].join('.'); }
  const due = (s, J) => { const e = etat(s); return !!e && e.d <= J; }, sue = s => (etat(s)?.b || 0) >= SUE;
  /* n cartes à travailler : ce qui est à revoir d'abord (le plus en retard), puis du neuf, puis ce qui est le moins bien su. X : [{ c: carte, e: état }] */
  function tirage(X, n, J, h = Math.random) { const r = x => etat(x.e), A = X.filter(x => due(x.e, J)).sort((a, b) => r(a).d - r(b).d || r(a).b - r(b).b), N = melange(X.filter(x => !r(x)), h), R = X.filter(x => r(x) && !due(x.e, J)).sort((a, b) => r(a).b - r(b).b || r(a).d - r(b).d);
    const L = A.slice(0, n); L.push(...N.slice(0, n - L.length)); L.push(...R.slice(0, n - L.length)); return melange(L, h); }
  /* les jours de travail d'affilée, aujourd'hui ou hier compris */
  function serie(log, J) { const D = new Set((log || []).map(x => jour(x.d))); let i = D.has(J) ? J : J - 1, n = 0; while (D.has(i)) { n++; i--; } return n; }

  /* ================= CE QU'ÉCRIT GEMINI ================= */
  const tx = (s, n) => typeof s === 'string' || typeof s === 'number' ? String(s).replace(/\u0000/g, '').replace(/[ \t]+/g, ' ').trim().slice(0, n) : '';
  function verifie(o) {
    if (!o || typeof o !== 'object' || Array.isArray(o)) return null; const q = tx(o.q, 700), e = tx(o.e, 700), n = tx(o.n, 50); if (q.length < 6) return null; const k = cle('ia|' + nz(q));
    if (Array.isArray(o.c)) { const c = o.c.map(x => tx(x, 320)), b = +o.b; if (c.length < 2 || c.length > 6 || c.some(x => !x) || new Set(c.map(x => x.replace(/\s+/g, ' ').toLowerCase())).size !== c.length || !Number.isInteger(b) || b < 0 || b >= c.length) return null; return { g: 'ia', q, c, b, e, n, k }; }
    const r = tx(o.r, 1500); return r ? { g: 'ia', q, r, e, n, k } : null;
  }
  const json = l => { l = l.trim().replace(/^```\w*|```$/g, '').replace(/,$/, ''); if (l[0] !== '{') return null; for (const s of [l, l.replace(/\\(?!["\\/bfnrtu])/g, '\\\\')]) try { return JSON.parse(s); } catch { /* essai suivant */ } return null; };
  /* rend une fonction qui reçoit les morceaux et appelle f(objet) à chaque ligne complète ; sans argument : la fin */
  function lignes(f) { let b = ''; return m => { b += m ?? '\n'; for (let i; (i = b.indexOf('\n')) >= 0;) { const o = json(b.slice(0, i)); b = b.slice(i + 1); if (o) f(o); } }; }

  /* ================= UN LONG TEXTE ================= */
  const VIDES = /^(?:les?|la|des?|du|une?|que|qui|quoi|quel(?:le)?s?|dans|pour|avec|sur|est|sont|mon|mes|cours|moi|explique|resume|comment|pourquoi|fiche|lecon|chapitre|partie|aux?|et|ou|ce|cette|entre|difference)$/, mots = s => [...new Set(nz(s).split(/[^a-z0-9$#&|/.+-]+/).map(w => w.replace(/^[-.]+|[-.]+$/g, '')).filter(w => w.length > 1 && !VIDES.test(w)))], racine = w => w.length > 5 ? w.slice(0, Math.max(5, w.length - 2)) : w;
  function morceaux(t, max = 1800) { const R = []; for (const s of String(t).split(/\n(?=#{1,3} )/)) { if (s.length <= max) { if (s.trim()) R.push(s.trim()); continue; } const tete = /^#{1,3} .*/.exec(s)?.[0] || ''; let b = ''; for (const l of s.split('\n')) for (const x of l.length > max ? l.match(new RegExp(`.{1,${max - 100}}(?:\\s|$)|\\S{1,${max - 100}}`, 'gs')) || [l] : [l]) { if (b.length + x.length > max && b.trim()) { R.push(b.trim()); b = tete ? tete + ' (suite)\n' : ''; } b += x + '\n'; } if (b.trim()) R.push(b.trim()); } return R; }
  /* les passages qui parlent de la question, dans l'ordre du texte. Rien ne correspond : le début */
  function extraits(t, q, max = 12000) { if (t.length <= max) return t; const W = mots(q).map(racine), M = morceaux(t).map((s, i) => { const n = nz(s), h = nz(s.split('\n')[0]); return { s, i, p: W.reduce((a, w) => a + (n.includes(w) ? 1 + Math.min(2, (n.split(w).length - 2) * .3) : 0) + (h.includes(w) ? 2 : 0), 0) }; }); let r = 0; const G = []; for (const m of M.slice().sort((a, b) => b.p - a.p || a.i - b.i)) { if (r + m.s.length + 2 > max) continue; G.push(m); r += m.s.length + 2; } return G.sort((a, b) => a.i - b.i).map(m => m.s).join('\n\n'); }
  /* pour un quiz sur un long document : la partie numéro « tour », en boucle */
  function tranche(t, tour = 0, max = 30000) { if (t.length <= max) return t; const M = morceaux(t), P = [[]]; let r = 0; for (const m of M) { if (r + m.length > max) { P.push([]); r = 0; } P.at(-1).push(m); r += m.length + 2; } return P[tour % P.length].join('\n\n'); }
  /* les pages dont le titre répond le mieux à des mots ; « sûr » : une seule se détache */
  function trouve(P, q) { const W = mots(q).map(racine); if (!W.length) return []; const R = P.map(p => { const T = mots(p.t).map(nz), n = W.filter(w => T.some(t => t.startsWith(w) || w.length > 3 && t.includes(w))).length; return { p, s: n / W.length + (n ? .2 * n / Math.max(1, T.length) : 0), n }; }).filter(x => x.n && x.n >= W.length * .6).sort((a, b) => b.s - a.s); return R; }
  return { nz, cle, net, maths, html, oral, esc, lis, bloc, texte, cartes, question, melange, etat, note, due, sue, tirage, serie, jour, PAS, SUE, verifie, lignes, json, extraits, tranche, trouve, mots };
})();
