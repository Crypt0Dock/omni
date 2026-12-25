// Oryn — widget iPhone pour l'app Scriptable (gratuite).
// Installation : dans Oryn, Réglages › Connexions › Widget de l'iPhone, crée le code.
// Colle ce script dans Scriptable, lance-le une fois (il demande l'adresse du serveur
// et ce code, rangés dans le trousseau iOS), puis ajoute
// un widget Scriptable sur l'écran d'accueil et choisis « omni-widget ».
// Tailles conseillées : moyenne ou grande. Un appui ouvre ton site Oryn.

const SITE = "https://crypt0dock.github.io/omni/"; // ← ton lien github.io
const ZONE2 = { tz: "Asia/Bangkok", name: "Bangkok" };

const K_API = "omni.api", K_KEY = "omni.key";
const ACC = new Color("#7fe3ff"), INK = new Color("#f1f5f9"), DIM = new Color("#f1f5f9", 0.55), FAINT = new Color("#f1f5f9", 0.32);

// Le code part à chaque lecture : jamais vers une adresse qui n'est pas chiffrée.
const valide = (key, v) => key !== K_API || /^https:\/\/[^\s/]+\/?$/.test(v);

async function ask(label, key, secure) {
  const a = new Alert();
  a.title = "Oryn"; a.message = label;
  secure ? a.addSecureTextField(label, "") : a.addTextField(label, Keychain.contains(key) ? Keychain.get(key) : "");
  a.addAction("Enregistrer"); a.addCancelAction("Annuler");
  if ((await a.presentAlert()) === -1) return;
  const v = a.textFieldValue(0).trim();
  if (v && valide(key, v)) Keychain.set(key, v);
}

// Un widget réglé avant ce code gardait la clé d'accès complète : on la remplace dès l'ouverture dans Scriptable.
if (config.runsInApp && (!Keychain.contains(K_API) || !Keychain.contains(K_KEY) || !Keychain.get(K_KEY).startsWith("w.") || args.queryParameters.setup)) {
  await ask("Adresse du serveur (https://…workers.dev)", K_API, false);
  await ask("Code du widget (Oryn › Réglages › Connexions › Widget)", K_KEY, true);
}

async function load() {
  if (!Keychain.contains(K_API) || !Keychain.contains(K_KEY) || !valide(K_API, Keychain.get(K_API))) return { error: "Ouvre Scriptable pour configurer Oryn" };
  try {
    const r = new Request(Keychain.get(K_API).replace(/\/+$/, "") + "/api/widget");
    r.headers = { Authorization: "Bearer " + Keychain.get(K_KEY) };
    r.timeoutInterval = 15;
    const txt = await r.loadString();
    if (r.response.statusCode !== 200) return { error: r.response.statusCode === 401 ? "Code refusé : ouvre Scriptable" : "Serveur indisponible" };
    try { return JSON.parse(txt); } catch (e) { return { error: "Serveur indisponible" }; }
  } catch (e) { return { error: "Hors ligne" }; }
}

function offsetMin(tz, d) {
  const s = d.toLocaleString("en-US", { timeZone: tz, timeZoneName: "shortOffset" });
  const m = /GMT([+-]\d+)(?::(\d+))?/.exec(s);
  return m ? (+m[1]) * 60 + (m[1][0] === "-" ? -1 : 1) * (+(m[2] || 0)) : 0;
}
const hhmm = d => { const f = new DateFormatter(); f.dateFormat = "HH:mm"; return f.string(d); };

function clock(stack, label, date, color) {
  const s = stack.addStack(); s.layoutVertically();
  const l = s.addText(label.toUpperCase()); l.font = Font.mediumSystemFont(10); l.textColor = FAINT;
  // Date « décalée » + style heure : l'horloge avance toute seule, même entre deux rafraîchissements.
  const t = s.addDate(date); t.applyTimeStyle(); t.font = Font.thinSystemFont(30); t.textColor = color;
}

const data = await load();
const w = new ListWidget();
const g = new LinearGradient();
g.colors = [new Color("#0b1a26"), new Color("#030507")]; g.locations = [0, 1];
w.backgroundGradient = g;
w.setPadding(14, 16, 14, 16);
w.url = SITE;
w.refreshAfterDate = new Date(Date.now() + 15 * 60 * 1000);

const now = new Date();
const DEV = Intl.DateTimeFormat().resolvedOptions().timeZone;
const shiftTo = tz => (offsetMin(tz, now) - offsetMin(DEV, now)) * 60000;
const shift = shiftTo(ZONE2.tz);
const top = w.addStack(); top.centerAlignContent();
clock(top, "Paris", new Date(now.getTime() + shiftTo("Europe/Paris")), INK);   // vraie heure de Paris, même en voyage
top.addSpacer();
clock(top, ZONE2.name, new Date(now.getTime() + shift), ACC);

const family = config.widgetFamily || "large";
if (family !== "small") {
  w.addSpacer(10);
  if (data.error) {
    const e = w.addText(data.error); e.font = Font.systemFont(12); e.textColor = DIM;
  } else {
    const ev = (data.events || []).slice(0, family === "large" ? 4 : 2);
    if (!ev.length) { const t = w.addText("Rien de prévu"); t.font = Font.systemFont(13); t.textColor = DIM; }
    for (const e of ev) {
      const row = w.addStack(); row.centerAlignContent(); row.spacing = 8;
      const bar = row.addStack(); bar.size = new Size(3, 16); bar.backgroundColor = ACC; bar.cornerRadius = 2;
      const d = new Date(e.start), tom = d > now && d.toDateString() !== now.toDateString();   // commencé hier et toujours en cours : ce n'est pas demain
      const h = row.addText((tom ? "Dem. " : "") + (e.allDay ? "Jour" : hhmm(d))); h.font = Font.lightMonospacedSystemFont(12); h.textColor = DIM;
      const t = row.addText(e.title); t.font = Font.systemFont(13); t.textColor = INK; t.lineLimit = 1;
      w.addSpacer(4);
    }
    if (family === "large") {
      w.addSpacer(8);
      if (data.sport) {
        const s = w.addText(`${data.sport.fait ? "✓" : "○"} ${data.sport.seance || "Sport"}${data.sport.pas ? " · " + data.sport.pas.toLocaleString("fr-FR") + " pas" : ""}`);
        s.font = Font.systemFont(12); s.textColor = data.sport.fait ? ACC : DIM;
      }
      for (const t of (data.tasks || []).slice(0, 3)) {
        const x = w.addText("· " + t); x.font = Font.systemFont(12); x.textColor = DIM; x.lineLimit = 1;
      }
    }
  }
}
w.addSpacer();

if (config.runsInWidget) Script.setWidget(w);
else await w[family === "small" ? "presentSmall" : family === "medium" ? "presentMedium" : "presentLarge"]();
Script.complete();
