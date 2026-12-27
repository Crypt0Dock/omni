/* L'idée du soir : une seule notification par jour, à l'heure réglée, et seulement s'il y a vraiment quelque chose à dire.
   Mêmes règles que web/holo/idees.js, réduites à l'agenda. Elle ouvre la page de l'assistant, qui refait son propre calcul et propose l'action : ici, rien n'est modifié. */
const nz = s => String(s || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[’‘]/g, "'");
const EXAMEN = /\b(?:examens?|exam|partiels?|oral|soutenance|concours|certifications?|certif|evaluation|epreuves?|jury|entretien|qcm|ecf|titre professionnel|bac|permis)\b/, REVISE = /\b(?:revis\w*|prepar\w*|entrainement)\b/;
const F = o => new Intl.DateTimeFormat('fr-FR', { timeZone: 'Europe/Paris', ...o }), hm = d => F({ hour: '2-digit', minute: '2-digit' }).format(d), jour = d => new Intl.DateTimeFormat('en-CA', { timeZone: 'Europe/Paris', year: 'numeric', month: '2-digit', day: '2-digit' }).format(d);
const court = (s, n = 60) => { s = String(s || '').replace(/\s+/g, ' ').trim(); return s.length > n ? s.slice(0, n - 1) + '…' : s; };

export function ideeDuSoir(evs, t = new Date(), off = {}) {
  const auj = jour(t), ecart = d => Math.round((Date.parse(jour(d) + 'T12:00:00Z') - Date.parse(auj + 'T12:00:00Z')) / 864e5), quand = d => { const n = ecart(d); return n === 0 ? 'aujourd’hui' : n === 1 ? 'demain' : F({ weekday: 'long' }).format(d); };
  const L = evs.filter(e => !e.allDay && new Date(e.start) > t).map(e => ({ ...e, s: new Date(e.start), f: new Date(e.end) })).sort((a, b) => a.s - b.s);
  if (!off.conflit) for (let i = 0; i < L.length; i++) { const a = L[i], b = L.slice(i + 1).find(x => x.s < a.f && nz(x.title) !== nz(a.title)); if (b && ecart(b.s) < 3) return { g: 'conflit', cle: [nz(a.title), nz(b.title), jour(b.s)].join('|'), body: `${court(a.title)} et ${court(b.title)} se chevauchent ${quand(b.s)} à ${hm(b.s)}. Je vous propose un autre horaire ?` }; }
  if (!off.examen) { const x = evs.map(e => ({ ...e, s: e.allDay ? new Date(String(e.start).slice(0, 10) + 'T08:00:00Z') : new Date(e.start) })).filter(e => e.s > t && EXAMEN.test(nz(e.title)) && !REVISE.test(nz(e.title))).sort((a, b) => a.s - b.s)[0];
    if (x && ecart(x.s) >= 2 && !L.some(e => e.s < x.s && REVISE.test(nz(e.title)))) return { g: 'examen', cle: [nz(x.title), jour(x.s)].join('|'), body: `${court(x.title)}, c’est dans ${ecart(x.s)} jours, et rien n’est prévu pour vous y préparer. Je vous réserve du temps ?` }; }
  if (!off.tot) { const p = L.find(e => ecart(e.s) === 1), h = p && +F({ hour: '2-digit', hour12: false }).format(p.s).slice(0, 2); if (p && h >= 5 && h < 9 && !(p.alarms || []).length) return { g: 'tot', cle: 'tot|' + jour(p.s), body: `Demain commence tôt : ${court(p.title)} à ${hm(p.s)}, sans alarme. Je vous en mets une ?` }; }
  return null;
}
