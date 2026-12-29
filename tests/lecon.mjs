// Les leçons, sans navigateur : lire une page Notion, en faire des cartes et des questions, décider quand elles reviennent, contrôler ce qu'écrit Gemini.   node tests/lecon.mjs
import { readFileSync } from 'node:fs';
let bon = 0, faux = 0; const ok = (nom, c, d = '') => { if (c) bon++; else { faux++; console.log('  RATÉ  ' + nom, typeof d === 'string' ? d : JSON.stringify(d)); } };
globalThis.window = globalThis; new Function(readFileSync(new URL('../web/holo/lecon.js', import.meta.url), 'utf8'))(); const L = window.OrynLecon;

/* 1. le texte de Notion, sans ses balises */
for (const [a, b] of [
  ['Un <b>port</b> est un <code>numéro</code> de <i>16 bits</i>', 'Un port est un `numéro` de 16 bits'], ['**gras** et *penché* et `ls -l`', 'gras et penché et `ls -l`'], ['<code>while read l ; do … done < <(commande)</code> évite le sous-shell', '`while read l ; do … done < <(commande)` évite le sous-shell'],
  ['RES24\\_0120A \\* 3 \\| 4', 'RES24_0120A * 3 | 4'], ['[le site](https://exemple.fr) et <mention url="https://x">Phase 3</mention>', 'le site et Phase 3'], ['$g(x) = x \\times 10^9 / 2^{30}$', 'g(x) = x × 10⁹ / 2³⁰'], ['$g(1) = 10^9 / 1\\,073\\,741\\,824 \\approx 0{,}93$ Gio', 'g(1) = 10⁹ / 1\u202f073\u202f741\u202f824 ≈ 0,93 Gio'.replace(/\u202f/g, ' ')],
  ['$\\log_2(1024) = 10$', 'log₂(1024) = 10'], ['$t = \\frac{\\text{taille (bits)}}{\\text{débit}}$', 't = (taille (bits))/débit'], ['$\\sqrt{a+b} \\leq 3$', '√(a+b) ≤ 3'], ['<code>${10}</code> coûte 5 $ et 6 $', '`${10}` coûte 5 $ et 6 $'], ['<code>sort \\| uniq -c</code>', '`sort | uniq -c`'], ['a &lt; b &amp;&amp; c', 'a < b && c'], ['$n \\geq 16 \\Rightarrow$ ok', 'n ≥ 16 ⇒ ok'],
]) ok('texte : ' + a, L.net(a) === b, [L.net(a), b]);
ok('affiché sans danger', L.html('<img src=x onerror=1> `a<b` ?') === '&lt;img src=x onerror=1&gt; <code>a&lt;b</code>\u00a0?', L.html('<img src=x onerror=1> `a<b` ?')); ok('dit sans accents graves', L.oral('Tapez `ls`') === 'Tapez ls');

/* 2. une fiche, dans la forme que Notion rend vraiment */
const FICHE = `## 🎯 En bref

Un <b>réseau</b> relie des machines.<br />Chaque machine a une adresse.

## 🔑 Points clés à retenir

- Une adresse IPv4 tient sur <b>32 bits</b>.
- Le masque <code>/24</code> laisse 254 adresses.

## 📚 Notions par chapitre

### 1. Les ports

- Le port 22 sert à SSH, le port 443 à HTTPS.

\`\`\`bash
# ceci n'est pas un titre
ss -tlnp
\`\`\`

## ⌨️ Commandes essentielles

| Commande | Rôle | Exemple |
| --- | --- | --- |
| <code>ip a</code> | Voir ses adresses | <code>ip a show eth0</code> |
| <code>ping</code> | Tester une liaison | <code>ping -c 3 192.0.2.1</code> |
| <code>ss</code> | Voir les ports ouverts | <code>ss -tlnp \\| grep 22</code> |
| <code>dig</code> | Interroger un serveur DNS | <code>dig exemple.fr</code> |

## 📖 Glossaire

<table header-row="true">
<tr>
<td>Terme</td>
<td>Définition</td>
</tr>
<tr>
<td>Passerelle</td>
<td>Machine par où sort le trafic</td>
</tr>
<tr>
<td>Masque</td>
<td>Partie de l'adresse commune au réseau</td>
</tr>
<tr>
<td>DNS</td>
<td>Annuaire qui traduit un nom en adresse</td>
</tr>
<tr>
<td>DHCP</td>
<td>Service qui distribue les adresses</td>
</tr>
</table>

## ❓ Flashcards de révision

<toggle>
Combien d'adresses utilisables dans un <code>/26</code> ?

62 : $2^6 = 64$, moins l'adresse du réseau et celle de diffusion.
</toggle>

<toggle>
Que fait <code>ping</code> ?

- Il envoie un paquet ICMP.
- Il mesure le temps de retour.
</toggle>
`;
const D = L.lis(FICHE), C = L.cartes({ t: 'Réseaux', base: '📚 Cours & fiches de révision', md: FICHE }), g = k => C.filter(c => c.g === k);
ok('les titres, sans prendre un commentaire pour un titre', D.sections.map(s => s.t).join('|') === '🎯 En bref|🔑 Points clés à retenir|📚 Notions par chapitre|1. Les ports|⌨️ Commandes essentielles|📖 Glossaire|❓ Flashcards de révision', D.sections.map(s => s.t)); ok('deux volets, deux tableaux', D.volets.length === 2 && D.tables.length === 2, [D.volets.length, D.tables.length]);
ok('dix cartes de trois sortes', C.length === 10 && g('q').length === 2 && g('def').length === 4 && g('cmd').length === 4, C.map(c => c.g)); ok('la question et sa réponse', g('q')[0].q === 'Combien d\'adresses utilisables dans un `/26` ?' && g('q')[0].r.startsWith('62 : 2⁶ = 64'), g('q')[0]); ok('une réponse en liste', g('q')[1].r === '• Il envoie un paquet ICMP.\n• Il mesure le temps de retour.', g('q')[1].r);
ok('un exemple avec un tube', g('cmd')[2].x === '`ss -tlnp | grep 22`', g('cmd')[2]); ok('chaque carte a son nom', new Set(C.map(c => c.k)).size === C.length); ok('le même contenu garde les mêmes noms', L.cartes({ t: 'x', base: 'Cours', md: FICHE }).map(c => c.k).join() === C.map(c => c.k).join());
const T = L.texte(FICHE); ok('en texte simple : tout y est, sans balise', /32 bits/.test(T) && /Passerelle \| Machine/.test(T) && /`ss -tlnp`/.test(T) && !/<\w/.test(T), T.slice(0, 300));
/* un exercice : l'énoncé est la question, le corrigé la réponse ; les liens du haut n'en font pas partie */
const EXO = '📖 <b>Cours :</b> <mention url="https://x">Phase 1</mention> → § 2\n\n🎥 <b>Vidéo :</b> [Une vidéo](https://exemple.fr)\n\n---\n\nUn disque de 500 Go se remplit de $7{,}5$ Go par jour. Dans combien de jours sera-t-il plein ?\n\n<toggle>\nCorrigé E1\n\n$500 / 7{,}5 \\approx 67$ jours.\n</toggle>'; const E = L.cartes({ t: 'P1 · E01', base: '✏️ Exercices', md: EXO });
ok('un exercice donne une carte', E.length === 1 && E[0].g === 'exo' && E[0].q === 'Un disque de 500 Go se remplit de 7,5 Go par jour. Dans combien de jours sera-t-il plein ?' && E[0].r === '500 / 7,5 ≈ 67 jours.', E);
const K = L.cartes({ t: 'systemctl status', base: '⌨️ Commandes (cheatsheet)', c: { 'Rôle': 'Voir l\'état d\'un service', Exemple: 'systemctl status ssh' } }); ok('une commande rangée dans les colonnes d’une base', K.length === 1 && K[0].g === 'cmd' && K[0].x === 'systemctl status ssh', K); ok('une page vide ne casse rien', L.cartes({ t: 'x', md: '' }).length === 0 && L.cartes({ t: 'x', md: '<toggle>\n</toggle>\n| a |\n<toggle>\nsans fin' }).length === 0);
ok('volets dans un volet', L.lis('<toggle>\nDehors ?\n\tTexte\n\t<toggle>\n\tDedans ?\n\n\tCaché\n\t</toggle>\n</toggle>').volets.length === 1); ok('l’ancienne écriture des volets', L.cartes({ t: 'x', md: '<details>\n<summary>Un volet ?</summary>\nOui.\n</details>' })[0]?.r === 'Oui.');

/* 3. les questions : un seul bon choix, toujours là, quatre choix différents */
let graine = 7; const h = () => (graine = (graine * 16807) % 2147483647) / 2147483647; const rangs = new Set(), sens = new Set();
for (let i = 0; i < 400; i++) { const c = C[i % C.length], q = L.question(c, C, { h }); if (c.g === 'q') { ok('un volet reste ouvert', !q.c && q.r === c.r); continue; } rangs.add(q.b); sens.add(/^Quel/.test(q.q)); const juste = q.c[q.b].replace(/`/g, ''), v = [c.q, c.r].map(x => x.replace(/`/g, '')); if (q.c.length !== 4 || new Set(q.c).size !== 4 || !v.includes(juste) || q.k !== c.k) { ok('question à choix', false, q); break; } }
ok('le bon choix change de place', rangs.size === 4, [...rangs]); ok('dans les deux sens', sens.size === 2); ok('trop peu de voisines : question ouverte', !L.question(g('def')[0], g('def').slice(0, 3), { h }).c); ok('à la demande, jamais de choix', !L.question(g('def')[0], C, { h, ouverte: true }).c);

/* 4. la répétition espacée */
const J = L.jour('2026-12-30'); let s = null, j = J; const ecarts = []; for (let i = 0; i < 6; i++) { s = L.note(s, 2, j); const e = L.etat(s); ecarts.push(e.d - j); j = e.d; } ok('ce qui est su revient de plus en plus tard', ecarts.join() === '1,3,7,16,35,90', ecarts); ok('trois fois juste : su', !L.sue(L.note(L.note(null, 2, J), 2, J + 1)) && L.sue(s));
s = L.note(null, 2, J); ok('deux fois le même jour ne compte qu’une fois', L.etat(L.note(s, 2, J)).b === 1 && L.etat(L.note(s, 2, J)).j === 2); s = L.note('5.' + J + '.9.0', 0, J); ok('raté : on repart de zéro, dès demain', L.etat(s).b === 0 && L.etat(s).d === J + 1 && L.etat(s).f === 1); ok('presque : demain aussi', L.etat(L.note('4.' + J + '.4.0', 1, J)).d === J + 1);
ok('un état abîmé est ignoré', L.etat('a.b') === null && L.etat('') === null && L.etat(L.note('n’importe quoi', 2, J)).b === 1); const X = [{ c: 1, e: '2.' + (J - 5) + '.2.0' }, { c: 2, e: null }, { c: 3, e: '4.' + (J + 9) + '.4.0' }, { c: 4, e: '1.' + (J - 1) + '.1.0' }, { c: 5, e: null }];
ok('d’abord ce qui est à revoir', L.tirage(X, 2, J, h).map(x => x.c).sort().join() === '1,4'); ok('puis du neuf, puis le reste', L.tirage(X, 4, J, h).map(x => x.c).sort().join() === '1,2,4,5' && L.tirage(X, 9, J, h).length === 5); ok('la série de jours', L.serie([{ d: '2026-12-28' }, { d: '2026-12-29' }, { d: '2026-12-29' }], J) === 2 && L.serie([{ d: '2026-12-27' }], J) === 0 && L.serie([], J) === 0);

/* 5. ce qu'écrit Gemini */
const R = []; const f = L.lignes(o => R.push(o)); for (const m of '```json\n{"titre":"Les ports"}\n{"q":"Quel port pour SSH ?","c":["21","22","80","443"],"b":1,"e":"Le 21 est pour FTP.","n":"Ports"},\nVoici la suite :\n{"q":"Que fait `grep \\d` ?","r":"Il cherche un chiffre","e":"Attention à \\$"}\n{"q":"coupé'.match(/.{1,7}/gs)) f(m); f();
ok('trois lignes comprises, le bavardage ignoré', R.length === 3 && R[0].titre === 'Les ports', R); ok('une barre oblique mal écrite est réparée', R[2].q === 'Que fait `grep \\d` ?', R[2]); const V = R.slice(1).map(L.verifie); ok('deux questions valables', V[0].c.length === 4 && V[0].b === 1 && V[1].r && V.every(v => v.k), V);
for (const [n, o] of Object.entries({ 'sans bon choix': { q: 'Une question ?', c: ['a', 'b'], b: 2 }, 'rang inventé': { q: 'Une question ?', c: ['a', 'b'], b: 'x' }, 'deux choix pareils': { q: 'Une question ?', c: ['Oui', 'oui'], b: 0 }, 'choix vide': { q: 'Une question ?', c: ['a', ''], b: 0 }, 'ni choix ni réponse': { q: 'Une question ?' }, 'pas un objet': [1], vide: null })) ok('refusé : ' + n, L.verifie(o) === null);
{ const q = L.verifie({ q: 'La Terre est ronde.', c: ['Vrai', 'Faux'], b: 0 }), o = L.question(q, [], { h }); ok('vrai ou faux reste dans l’ordre', o.c.join() === 'Vrai,Faux' && o.b === 0); const q4 = V[0]; let juste = true; for (let i = 0; i < 30; i++) { const o = L.question(q4, [], { h }); juste &&= o.c[o.b] === '22'; } ok('mélangés, le bon choix reste le bon', juste); }

/* 6. un long texte */
const LONG = Array.from({ length: 60 }, (_, i) => `## Chapitre ${i}\n` + (i === 41 ? 'Le protocole BGP échange des routes entre opérateurs. ' : 'Du texte ordinaire sur autre chose. ').repeat(20)).join('\n'); const Z = L.extraits(LONG, 'comment marche BGP ?', 4000); ok('le bon passage est retrouvé', Z.length <= 4000 && /BGP/.test(Z), Z.length); ok('un texte court reste entier', L.extraits('abc', 'x', 100) === 'abc');
const P = [0, 1, 2].map(i => L.tranche(LONG, i, 15000)); ok('un quiz suivant prend la suite du document', new Set(P).size === 3 && P.every(p => p.length <= 15200), P.map(p => p.length)); ok('un texte sans titre ni retour se découpe aussi', L.tranche('mot '.repeat(30000), 1, 10000).length <= 10200);
const PG = [{ t: 'Scripting Bash (initiation + programmation shell)' }, { t: 'Réseaux : adressage IPv4' }, { t: 'Docker : images et conteneurs' }, { t: 'Docker Compose' }]; ok('un cours se trouve par ses mots', L.trouve(PG, 'mon cours de bash')[0].p === PG[0] && L.trouve(PG, 'les réseaux')[0].p === PG[1] && L.trouve(PG, 'docker').length === 2 && !L.trouve(PG, 'la révolution française').length, L.trouve(PG, 'docker'));

console.log(`${bon}/${bon + faux} vérifications réussies`); process.exit(faux ? 1 : 0);
