"""Banc de test Oryn : navigateur réel, API simulée en mémoire, données 100 % fictives.

- Aucune requête ne sort de la machine : tout ce qui n'est pas 127.0.0.1 est simulé ou bloqué.
- L'heure est figée (captures comparables) sauf si `fixed=False`.
- Le même banc pilote la v1 et la v2 (variable OMNI_BASE, ou argument `base`).

Dépendances : Python 3 + playwright (navigateur Chromium déjà installé).
"""
import base64, contextlib, datetime as dt, functools, glob, http.server, json, math, os, pathlib, re, threading, time, urllib.parse
from playwright.sync_api import Page, TimeoutError as TropLong, sync_playwright


def _attend(p, x, *, arg=None, timeout=30000, polling=None):
    """wait_for_function de Playwright exécute du texte dans la page, ce que la politique de l'app interdit. Ici la question est posée de l'extérieur : la politique reste active pendant les tests."""
    fin = time.monotonic() + timeout / 1000
    while not (r := p.evaluate(x, arg)):
        if time.monotonic() > fin: raise TropLong(f'toujours pas vrai après {timeout} ms : {x[:160]}')
        p.wait_for_timeout(40)
    return r


Page.wait_for_function = _attend

RACINE = pathlib.Path(__file__).resolve().parent.parent
NOW = '2026-12-22T14:52:00+01:00'
SANS_GL = False      # posé par `recette.py --ci` : une machine sans carte graphique calcule la 3D trop lentement pour être un juge fiable
TAILLES = {'ip': (390, 844, 2, True), 's320': (320, 640, 2, True), 's430': (430, 932, 2, True), 'd': (1440, 960, 1, False), 'p': (900, 1100, 1, False)}


# ---------------------------------------------------------------- serveur statique
class _H(http.server.SimpleHTTPRequestHandler):
    def log_message(self, *a): pass
    def handle_one_request(self):
        try: super().handle_one_request()
        except (ConnectionError, OSError): self.close_connection = True

class _S(http.server.ThreadingHTTPServer): request_queue_size = 128      # 5 par défaut : des connexions refusées au hasard quand l'app charge plusieurs fichiers d'un coup

@contextlib.contextmanager
def serveur(dossier):
    s = _S(('127.0.0.1', 0), functools.partial(_H, directory=str(dossier)))
    s.daemon_threads = True
    threading.Thread(target=s.serve_forever, daemon=True).start()
    try: yield f'http://127.0.0.1:{s.server_port}/'
    finally: s.shutdown()


# ---------------------------------------------------------------- navigateur
def _exe():
    base = os.environ.get('PLAYWRIGHT_BROWSERS_PATH') or os.path.join(os.environ.get('LOCALAPPDATA', ''), 'ms-playwright')
    c = sorted(glob.glob(os.path.join(base, 'chromium-*', 'chrome-win64', 'chrome.exe')))
    return c[-1] if c else None

def navigateur(pw, **kw):
    """Chromium complet, sans fenêtre, avec la carte graphique (le rendu logiciel fausse les mesures)."""
    a = ['--ignore-gpu-blocklist', '--use-angle=d3d11'] if os.name == 'nt' else ['--ignore-gpu-blocklist', '--use-angle=swiftshader', '--enable-unsafe-swiftshader']
    exe = _exe()
    return pw.chromium.launch(args=a + kw.pop('args', []), **({'executable_path': exe} if exe else {}), **kw)


# ---------------------------------------------------------------- données fictives
def _iso(j, h, m=0):
    d = dt.datetime.fromisoformat(NOW).replace(hour=0, minute=0) + dt.timedelta(days=j, hours=h, minutes=m)
    return d.astimezone(dt.timezone.utc).strftime('%Y-%m-%dT%H:%M:%S.000Z')

def _jour(j):
    return (dt.datetime.fromisoformat(NOW) + dt.timedelta(days=j)).strftime('%Y-%m-%d')

def ev(t, j, h1, h2, cal='Perso', col='#7fe3ff', **k):
    return dict(title=t, start=_iso(j, *h1), end=_iso(j, *h2), allDay=False, calendar=cal, color=col, href=k.pop('href', 'ev-' + re.sub(r'\W+', '-', t.lower()) + f'-{j}'), uid='u' + t + str(j), alarms=[], location='', **k)

def serie(e, r, date):
    """Les dates d'une répétition sur trois mois, comme iCloud les rend : la même adresse, une entrée par date."""
    a = dt.date.fromisoformat(date); fin = dt.date.fromisoformat(r['fin']) if r.get('fin') else a + dt.timedelta(days=92); k = r.get('intervalle', 1); L = []; lundi = a - dt.timedelta(days=a.weekday())
    for n in range(min((fin - a).days, 92) + 1):
        d = a + dt.timedelta(days=n); mois = (d.year - a.year) * 12 + d.month - a.month
        if {'jour': n % k == 0, 'semaine': d.isoweekday() in r.get('jours', [a.isoweekday()]) and (d - lundi).days // 7 % k == 0, 'mois': d.day == a.day and mois % k == 0, 'an': d.day == a.day and mois % (12 * k) == 0}[r['tous']]:
            dec = lambda x: (dt.date.fromisoformat(x) + dt.timedelta(days=n)).isoformat() if len(x) == 10 else (dt.datetime.fromisoformat(x.replace('Z', '+00:00')) + dt.timedelta(days=n)).strftime('%Y-%m-%dT%H:%M:%S.000Z')
            L.append({**e, 'start': dec(e['start']), 'end': dec(e['end']), 'recurring': True})
    return L

def jeu(nom='chargee', profil='v1'):
    """Un compte fictif complet. nom : chargee | vide | soir ; profil : v1 (compte existant) | neuf."""
    cals = [dict(name='Perso', color='#7fe3ff', url='c1'), dict(name='Travail', color='#ffb088', url='c2'), dict(name='Famille', color='#c7a6ff', url='c3')]
    evs = [] if nom == 'vide' else [
        ev('Atelier réseau', 0, (9,), (12, 30), 'Travail', '#ffb088', location='Salle 3') if False else dict(ev('Atelier réseau', 0, (9,), (12, 30), 'Travail', '#ffb088'), location='Salle 3'),
        ev('Atelier déploiement', 0, (13, 30), (17,), 'Travail', '#ffb088'),
        ev('Tapis et sac', 0, (18,), (19, 20)),
        ev('Livraison colis', 0, (18,), (18, 30)),
        ev('Appel famille', 0, (20, 30), (21,), 'Famille', '#c7a6ff'),
        ev('Révision conteneurs', 1, (10,), (11, 30)),
        dict(ev('Dentiste', 2, (16,), (16, 45)), alarms=[dict(m=60, sound=True)]),
        dict(title='Anniversaire de Léa', start=_jour(0), end=_jour(1), allDay=True, calendar='Famille', color='#c7a6ff', href='ev-jour', uid='uj', alarms=[], location=''),
    ]
    J = ['1 · Lundi', '2 · Mardi', '3 · Mercredi', '4 · Jeudi', '5 · Vendredi', '6 · Samedi', '7 · Dimanche']
    seance = ['Tapis + sac', 'Tapis', 'Tapis + sac', 'Tapis', 'Tapis + sac', 'Repos / marche libre', 'Repos / marche libre']
    ed = _iso(0, 14)
    sport = [{'id': f's{i}', 'url': '', 'edited': ed, 'Jour': j, 'Séance': seance[i], 'Fait': i < 1, 'Pas du jour': [11200, 6420][i] if i < 2 else None, 'Tapis (min)': [70, 35][i] if i < 2 else None, 'Ressenti': 'Correct' if i < 1 else None} for i, j in enumerate(J)]
    cours = [dict(id=f'c{i}', url='https://www.notion.so/c%d' % i, edited=ed, Cours=c, Pages=p, **{'Révision': r, 'Module': m}) for i, (c, r, p, m) in enumerate([
        ('Bases du système', '✅ Maîtrisé', 120, 'Système'), ('Administration serveur', '🗂️ Fiche relue', 96, 'Système'), ('Scripts Bash', '📖 Lu', 84, 'Système'), ('Outils de livraison', '📖 Lu', 60, 'Livraison'),
        ('Théorie des réseaux', '📥 À lire', 140, 'Réseau'), ('Docker', '📥 À lire', 110, 'Livraison'), ('Éditeur et expressions', '✅ Maîtrisé', 20, 'Système'), ('Git avancé', '📥 À lire', 70, 'Livraison')])]
    mails = [dict(id='%08x' % (4096 + i), thread='t%d' % i, **{'from': dict(name=n, email=e)}, subject=s, snippet=x, date=int((dt.datetime.fromisoformat(NOW) - dt.timedelta(hours=h)).timestamp() * 1000), unread=u, important=im) for i, (n, e, s, x, h, u, im) in enumerate([
        ('Centre de formation', 'planning@formation.example', 'Planning du module déploiement', 'Bonjour, voici le planning des deux prochaines semaines', .6, True, True),
        ('Banque', 'info@banque.example', 'Votre relevé de décembre est disponible', 'Votre relevé mensuel est disponible', 3, True, False),
        ('Léa', 'lea@example.com', 'Billets de train', 'J’ai trouvé un direct le 20 février, tu en penses quoi ?', 5, True, True)] +
        [(f'Contact {k}', f'contact{k}@example.com', f'Message fictif numéro {k}', 'Texte d’exemple sans donnée réelle', 24 + 7 * k, False, False) for k in range(1, 28)])]
    prefs, notes, tasks, docs = [], [], [], []
    if profil == 'v1':
        prefs = [dict(id='main', name='Alex', city=dict(name='Marseille', lat=43.2965, lon=5.3698), seeded=1, updated=1), dict(id='sleep', d={_jour(0): dict(h=7.1, bed='23:40', wake='06:46', q=4), _jour(-1): dict(h=6.6, bed='00:10', wake='06:46', q=3)}, updated=1)]
        notes = [dict(id='n1', title='Idées de portfolio', body='Pipeline de livraison\nTableau de bord', tag='Projet', pinned=True, updated=1), dict(id='n2', title='Commandes Docker', body='docker compose up -d', tag='Études', updated=1)]
        docs = [dict(id='d1', name='Carte d’identité', folder='identite', pinned=True, type='image/jpeg', expires='', updated=1), dict(id='d3', name='Passeport', folder='identite', pinned=True, type='image/jpeg', expires=_jour(40), updated=1)]
        if nom != 'vide':
            tasks = [dict(id='t1', text='Envoyer l’attestation', done=False, updated=1), dict(id='t2', text='Racheter du café', done=False, updated=2), dict(id='t3', text='Réserver le train', done=True, updated=3)]
    sante = {} if nom == 'vide' or profil == 'neuf' else {_jour(-i): dict(steps=6420 if i == 0 else 9000 + 700 * (i % 4), sleep=round(6.6 + .2 * (i % 5), 2), hr=56 + i % 4, at=int(dt.datetime.fromisoformat(NOW).timestamp() * 1000) - i * 864 * 10 ** 5) for i in range(0, 14)}
    return dict(store=dict(notes=notes, tasks=tasks, docs=docs, prefs=prefs), events=evs, cals=cals, sport=sport, cours=cours, mails=[] if nom == 'vide' else mails, sante=dict(days=sante, hasToken=bool(sante)),
                health=dict(ok=True, notion=True, icloud=True, storage=True, gmail=True, voice=False))


def paris():
    """La date du jour à Paris, comme l'app. GitHub vit en UTC : après minuit chez nous, il y est encore la veille."""
    try:
        from zoneinfo import ZoneInfo; return dt.datetime.now(ZoneInfo('Europe/Paris')).strftime('%Y-%m-%d')
    except Exception: return dt.date.today().isoformat()   # Windows sans base de fuseaux : l'heure du PC


LOGO = 'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNkYPhfDwAChwGA60e6kgAAAABJRU5ErkJggg=='
def foyer():
    """Une maison fictive, telle que le PC de la maison la décrit."""
    ap = lambda i, g, n, s='connecte', d='', **e: dict(id=i, genre=g, nom=n, statut=s, detail=d, etat=e)
    return dict(maison=True, demo=False, en_cours=None, annulable=False, scenes=[dict(id=i, nom=n, picto=k) for i, n, k in (('film', 'Soirée film', 'film'), ('musique', 'Musique', 'note'), ('silence', 'Silence', 'muet'), ('nuit', 'Bonne nuit', 'lune'))],
        radios=[['fip', 'FIP'], ['inter', 'France Inter'], ['info', 'franceinfo'], ['mouv', 'Mouv’']], applis=[['netflix', 'Netflix']],
        plus=dict(version=2, tele=True, box=False, favorites=[], annonces=False, applis_player=[['com.netflix.ninja', 'Netflix']], minuteurs=[], usage=[[f'2026-12-{12 + i}', m] for i, m in enumerate((95, 140, 62, 0, 185, 210, 48))], programmes=[dict(id='_nuit', nom='Nuit douce', quand='De 22:30 à 08:00, la musique démarre à 25 au plus', actif=True), dict(id='a-reveil', nom='Réveil en semaine', quand='En semaine à 07:30', scene='Réveil doux', actif=False), dict(id='a-retour', nom='Quelqu’un rentre', quand='Quand quelqu’un rentre', scene='Musique', actif=False, manque=True)]),
        appareils=[ap('tv', 'tv', 'TV du salon', allumee=True, ecran=True, volume=14, muet=False, appli_nom='Netflix'), ap('google', 'google', 'Enceinte de la cuisine', volume=30, muet=False, lecture='lecture', titre='FIP', radio='fip'), ap('player', 'player', 'Player', 'a_associer', 'À associer avec le code affiché à l’écran'),
                   ap('freebox', 'freebox', 'Box', ligne=True, debit_down=42.5, debit_up=3.1), ap('pc', 'pc', 'PC de la maison', volume=34, muet=False, batterie=82, secteur=True), ap('fixe', 'ordi', 'PC fixe', 'veille', allumee=False)])

JEUX = [['steam:730', 'Contre-attaque', 'Steam'], ['steam:1245620', 'Anneau ancien', 'Steam'], ['epic:0a1b2c3d4e5f', 'Ligue des fusées', 'Epic']] + [[f'steam:{i}', f'Jeu numéro {i}', 'Steam'] for i in range(1, 9)] + [['app:0123456789ab', 'Discord', ''], ['app:0123456789cd', 'Éditeur de texte', '']]
def foyer3(portable=None, **ordi):
    """La même maison avec le moteur d'aujourd'hui : réveils, routines, jeux."""
    e = foyer(); p = e['plus']; p.update(version=3, annonces=True, reveils=dict(liste=[dict(id='w1', nom='Lever', actif=True, heure='07:30', jours=[0, 1, 2, 3, 4], date=None, son='radio:fip', volume=30, montee=60, dire=True, phrase='', routine=None, prochain=int(dt.datetime.fromisoformat(NOW).timestamp()) + 86400)], sonne=None, repete=None))
    p['programmes'][1]['scene_id'] = 'nuit'; p['programmes'][2]['scene_id'] = 'musique'; x = e['appareils'][-1]; x['etat'] = dict(allumee=True, compagnon=True, version=2, session=True, attend='', jeu='', cpu=14, ram=46, gpu=8, temp=47, volume=40, muet=False, **{}) | ordi; x['statut'] = 'connecte' if x['etat']['allumee'] else 'veille'
    if portable: next(a for a in e['appareils'] if a['id'] == 'pc')['etat'] = dict(allumee=True, version=3) | portable
    return e
def foyer5(**ordi):
    """La même maison, dont le PC fixe a le compagnon 4 : ses jeux sont sur la carte."""
    e = foyer4(); e['plus']['version'] = 5; x = next(a for a in e['appareils'] if a['genre'] == 'ordi'); x['etat'].update(dict(version=4) | ordi); x['jeux'] = [[*j, False] for j in JEUX if j[2]][:12]; x['nb'] = len(JEUX); return e
def foyer4(google=False):
    """La même maison, dont le moteur connaît tout ce qu'on demande à l'enceinte."""
    e = foyer3(); e['plus'].update(version=4, assistant=google); next(a for a in e['appareils'] if a['id'] == 'google')['etat']['quoi'] = 'radio:fip'; return e
RADIOS4 = [['fip', 'FIP', 'Musique'], ['inter', 'France Inter', 'Infos et débats'], ['info', 'franceinfo', 'Infos et débats'], ['mouv', 'Mouv’', 'Rap et électro'], ['nostalgie', 'Nostalgie', 'Hits'], ['tsf', 'TSF Jazz', 'Classique et jazz'], ['jazzradio', 'Jazz Radio', 'Classique et jazz'], ['fipjazz', 'FIP Jazz', 'Classique et jazz'], ['iciparis', 'ici Paris Île-de-France', 'Régions']] + [[f'r{i}', f'Radio essai {i}', 'Du monde'] for i in range(20)]
def enceinte(e):
    """Ce que le PC de la maison donne pour composer le catalogue de l'enceinte."""
    return dict(radios=RADIOS4, ambiances=[['pluie', 'Pluie', 'Pluie et orage'], ['pluietoit', 'Pluie sur le toit', 'Pluie et orage'], ['ocean', 'Océan', 'Eau'], ['blanc', 'Bruit blanc', 'Bruits pour dormir'], ['brun', 'Bruit brun', 'Bruits pour dormir'], ['foret', 'Forêt', 'Nature']], podcasts=[['journal', 'Le dernier journal', 'Journaux'], ['legend', 'LEGEND', 'Histoires et enquêtes'], ['grossestetes', 'Les Grosses Têtes', 'Sport et humour'], ['oli', 'Une histoire et… Oli', 'Pour les enfants']],
        bruitages=[['chien', 'Un chien'], ['chat', 'Un chat'], ['mouton', 'Des moutons']], notes=[['la', 'La (diapason, 440 Hz)']], ajouts=e.setdefault('_ajouts', []), google=dict(relie=e['plus']['assistant'], installe=True), parle=True)
def atelier(e):
    """Ce que le PC de la maison donne pour composer une routine."""
    a = lambda nom, genre='aucun', **k: dict(nom=nom, genre=genre, **k); v, m = a('Régler le volume', 'entier', maxi=100), a('Couper le son', 'booleen')
    return dict(personnes=False, parle=True, sons=[['son:aube', 'Aube'], ['son:oiseaux', 'Oiseaux'], ['radio:fip', 'FIP']], routines=[dict(s, etapes=s.get('etapes') or [dict(appareil='tv', action='volume', valeur=12), dict(appareil='google', action='radio', valeur='fip')], declencheurs=s.get('declencheurs') or [dict(id=p['id'], actif=p['actif'], quand=dict(type='heure', heure='07:30', jours=[0, 1, 2, 3, 4])) for p in e['plus']['programmes'] if p.get('scene_id') == s['id']]) for s in e['scenes']],
        appareils=[dict(id='tv', nom='TV du salon', actions=dict(allumer=a('Allumer'), eteindre=a('Éteindre'), volume=v, muet=m, appli=a('Ouvrir une appli', 'choix', choix=e['applis']))), dict(id='google', nom='Enceinte de la cuisine', actions=dict(radio=a('Écouter une radio', 'choix', choix=e['radios']), volume=v, annonce=a('Annoncer à voix haute', 'texte'), arret=a('Arrêter la musique'))),
                   dict(id='fixe', nom='PC fixe', actions=dict(allumer=a('Allumer'), eteindre=a('Éteindre'), lancer=a('Lancer un jeu ou une appli', 'choix', choix=[j[:2] for j in JEUX]))), dict(id='maison', nom='Attendre', actions=dict(attendre=a('Attendre (minutes)', 'entier', mini=1, maxi=180)))])

def cours_notion():
    """Trois bases Notion inventées, dans la forme que rend worker/src/cours.js : des fiches (volets, glossaire, commandes), des commandes en colonnes, des exercices avec leur corrigé."""
    T = lambda tete, L: '\n'.join(['| ' + ' | '.join(tete) + ' |', '|' + ' --- |' * len(tete)] + ['| ' + ' | '.join(l) + ' |' for l in L]); V = lambda L: '\n\n'.join(f'<toggle>\n{q}\n\n{r}\n</toggle>' for q, r in L)
    fiches = {'11111111-0000-4000-8000-000000000001': ('Réseaux : adressage et ports', '## 🎯 En bref\n\nUn <b>réseau</b> relie des machines. Chaque service écoute sur un <code>port</code>.\n\n## 📖 Glossaire\n\n' + T(['Terme', 'Définition'], [['Passerelle', 'Machine par laquelle sort le trafic du réseau'], ['Masque', 'Partie de l’adresse commune à tout le réseau'], ['DNS', 'Annuaire qui traduit un nom en adresse IP'], ['DHCP', 'Service qui distribue les adresses aux machines'], ['NAT', 'Traduction d’adresses privées en une adresse publique']]) + '\n\n## ❓ Flashcards de révision\n\n' + V([('Combien de machines dans un réseau en <code>/26</code> ?', '62 : $2^6 = 64$, moins deux adresses réservées.'), ('Quel port utilise SSH ?', 'Le port 22')])),
              '11111111-0000-4000-8000-000000000002': ('Scripting Bash : initiation', '## Commandes essentielles\n\n' + T(['Commande', 'Rôle', 'Exemple'], [['<code>chmod</code>', 'Changer les droits d’un fichier', '<code>chmod 640 notes.txt</code>'], ['<code>grep</code>', 'Chercher un texte dans des fichiers', '<code>grep -r erreur /var/log</code>'], ['<code>cut</code>', 'Garder certaines colonnes', '<code>cut -d: -f1 /etc/passwd</code>'], ['<code>sort</code>', 'Trier des lignes', '<code>sort -n tailles.txt</code>'], ['<code>tee</code>', 'Écrire à l’écran et dans un fichier', '<code>ls | tee liste.txt</code>'], ['<code>wc</code>', 'Compter les lignes et les mots', '<code>wc -l journal.txt</code>']])),
              '11111111-0000-4000-8000-000000000003': ('Docker : images et conteneurs', '## En bref\n\n' + 'Une image est un modèle figé ; un conteneur est cette image en train de tourner. ' * 8)}
    exos = {'33333333-0000-4000-8000-00000000000%d' % i: (f'P1 · E0{i}', '📖 <b>Cours :</b> Phase 1\n\n---\n\n' + q + f'\n\n<toggle>\nCorrigé E{i}\n\n{r}\n</toggle>') for i, (q, r) in enumerate([('Un disque de 500 Go se remplit de $7{,}5$ Go par jour. Dans combien de jours sera-t-il plein ?', '$500 / 7{,}5 \\approx 67$ jours.'), ('Écrire 1 Gio en octets.', '$2^{30}$ octets.'), ('Un lien de 100 Mbit/s : combien de secondes pour 1 Go ?', '80 secondes.')], 1)}
    B = lambda i, t, e: {'id': i, 't': t, 'e': e, 'maj': '2026-12-20T10:00:00.000Z', 'url': 'https://www.notion.so/' + i.replace('-', '')}; P = lambda i, t, b, c={}: {**B(i, t, ''), 'b': b, 'c': c}; bc, bm, be = 'aaaaaaaa-0000-4000-8000-000000000001', 'aaaaaaaa-0000-4000-8000-000000000002', 'aaaaaaaa-0000-4000-8000-000000000003'
    cmd = [('systemctl status', 'Voir l’état d’un service'), ('journalctl -u', 'Lire le journal d’un service'), ('ss -tlnp', 'Voir les ports ouverts'), ('df -h', 'Voir la place libre sur les disques'), ('docker ps', 'Lister les conteneurs en marche')]
    return {'bases': [B(bc, '📚 Cours & fiches de révision', '📚'), B(bm, '⌨️ Commandes (cheatsheet)', '⌨️'), B(be, '✏️ Exercices', '✏️')], 'md': {i: m for i, (t, m) in [*fiches.items(), *exos.items()]},
            'pages': [P(i, t, bc) for i, (t, _) in fiches.items()] + [P('22222222-0000-4000-8000-00000000000%d' % i, c, bm, {'Rôle': r, 'Exemple': c + ' ssh'}) for i, (c, r) in enumerate(cmd)] + [P(i, t, be, {'Thème': 'Unités et ordres de grandeur'}) for i, (t, _) in exos.items()] + [P('44444444-0000-4000-8000-000000000001', 'Projet de fin d’année', None)]}


class Api:
    """API Oryn en mémoire. `panne` : ensemble de sources qui répondent une erreur ('cal', 'mail', 'notion', 'store', 'sante', 'reseau', 'prevision')."""
    def __init__(self, donnees=None, panne=(), cle='cle-de-test-synthetique-0001', lenteur=0):
        self.d = donnees or jeu(); self.panne = set(panne); self.cle = cle; self.log = []; self.lenteur = lenteur; self.passkey = 0
        self.nes = 0   # rendez-vous créés pendant le test
        self.atelier = dict(liens={}, etat='code', pr=None, verif=None, gh='ouverte', fichiers=['web/index.html'], run=None)      # services reliés, simulés
        self.maison = dict(relie=False, branche=False, tv=False); self.refus = self.maisonDit = None   # maison connectée : le PC de la maison, simulé
        self.guide = True; self.films = [dict(nom='Stranger Things', annee=2016, genre='Série', style='Drame', affiche='data:image/webp;base64,AQID', offres=[dict(nom='Netflix', appli='netflix', titre='netflix:80057281'), dict(nom='Disney+', appli='com.disney.disneyplus-prod')]), dict(nom='Free Solo', annee=2018, genre='Film', style='Documentaire', affiche='', offres=[dict(nom='Disney+', appli='com.disney.disneyplus-prod')])]
        self.compteId = 'a1b2c3d4e5f60718293a4b5c'; self.widget = False   # le serveur nomme son compte ; None : un serveur d'avant
        self.poste = dict(sorties=[['casque000001', 'Casque sans fil', True], ['enceintes001', 'Haut-parleurs', False]], ouvertes=[['navigateur01', 'Navigateur'], ['discord00001', 'Discord']])
        self.google = dict(pret=False, relie=False, depuis=None, vu=None, fin=4e12)   # la liaison avec Google Home
        self.mentor = []; self.cours = cours_notion()   # les questions que Gemini écrirait, les cours que Notion rendrait
        self.entend = []; self.tours = []; self.audio = []; self.compte = None; self.gemini = []; self.voix = []; self.cartes = []; self.vite = []; self.pages = {}; self.sites = {}; self.vus = []   # mini-fenêtre web : ce que dit le serveur d'une adresse, ce que ces sites affichent, ceux qui ont été chargés   # assistant : phrases « transcrites », réponses de l'IA, sons reçus
    def tele(self, de, soir):
        """Cent chaînes fictives, quatre-vingt-dix par page."""
        t = int(dt.datetime.fromisoformat(NOW).timestamp()) + 6 * 3600 * soir; noms = {1: ('TF1', 'Le grand voyage', 'Film'), 2: ('France 2', 'Un soir à l’opéra', 'Spectacle'), 6: ('M6', 'Le meilleur atelier', 'Divertissement')}
        L = [[n, *(noms.get(n) or (f'Chaîne {n}', f'Émission {n}', 'Magazine')), t - 900, t + 1800, 'La suite', t + 1800, n < 20] for n in range(1, 101)]; return dict(chaines=L[de:de + 90], total=100, suite=90 if de < 10 else None, soir=soir)
    def classe(self, x, a):
        if a in ('read', 'unread'): x['unread'] = a == 'unread'
        elif a in ('archive', 'trash'): x['ou'] = a
        elif a == 'inbox' or a == 'untrash' and x.get('ou') == 'trash': x.pop('ou', None)
    def __call__(self, route):
        r = route.request; u = urllib.parse.urlparse(r.url); p = u.path; M = r.method; q = urllib.parse.parse_qs(u.query)
        self.log.append((M, p + ('?' + u.query if u.query else ''), r.post_data if M != 'GET' else None))
        ok = lambda b, s=200: route.fulfill(status=s, content_type='application/json', body=json.dumps(b))
        if 'reseau' in self.panne: return route.abort('internetdisconnected')
        if p == '/api/passkey/login/options': return ok({'challenge': 'AQID', 'rpId': 'localhost', 'allowCredentials': [{'type': 'public-key', 'id': 'AQID'}]}) if self.passkey else ok({'error': 'no_passkey'}, 404)
        if p == '/api/passkey/login' and self.passkey: return ok({'token': 's.essai', 'expires': 4102444800000, 'cred': 'AQID'})
        if r.headers.get('authorization', '') not in ('Bearer ' + self.cle, 'Bearer s.essai' if self.passkey else '-'): return ok({'error': 'unauthorized'}, 401)
        D = self.d
        if p == '/api/health': return ok({**D['health'], 'compte': self.compteId} if self.compteId else D['health'])
        if p == '/api/widget/token':
            if M == 'POST': self.widget = True; return ok({'token': 'w.' + 'c' * 32, 'api': 'https://api.test'})
            if M == 'DELETE': self.widget = False; return ok({'ok': True})
            return ok({'existe': self.widget})
        if p == '/api/acces' and M == 'DELETE': self.widget = False; return ok({'ok': True, 'sessions': 1})
        if p == '/api/store':
            return ok({'error': 'server_error'}, 500) if 'store' in self.panne else ok(D['store'])
        m = re.match(r'^/api/store/(\w+)/([\w-]{1,64})$', p)
        if m:
            if 'store' in self.panne: return ok({'error': 'server_error'}, 500)
            L = D['store'][m[1]]; L[:] = [x for x in L if x['id'] != m[2]] if M == 'DELETE' else L
            if M == 'PUT':
                self.top = max(getattr(self, 'top', 0) + 1, int(dt.datetime.fromisoformat(NOW).timestamp() * 1000)); it = {**json.loads(r.post_data), 'id': m[2], 'updated': self.top}   # comme le Worker : l'heure du serveur
                i = next((k for k, x in enumerate(L) if x['id'] == m[2]), None)
                if i is None: L.append(it)
                else: L[i] = it
                return ok(it)
            return ok({'ok': True})
        if p.startswith('/api/maison'):
            H = self.maison; b = json.loads(r.post_data) if r.post_data else {}
            if p == '/api/maison/acces': H.update(relie=M == 'PUT', branche=M == 'PUT', etat=foyer()) if M == 'PUT' else (H.clear(), H.update(relie=False, branche=False, tv=False)); return ok({'ok': True})
            if p == '/api/maison/google/code': return ok({'code': '48213907', 'fin': self.google['fin']}) if self.google['pret'] else ok({'error': 'google_pas_pret'}, 409)
            if p == '/api/maison/google':
                if M == 'PUT': self.google.update(pret=True, relie=False, recu=b)
                if M == 'DELETE': self.google.update(pret=False, relie=False)
                return ok({k: self.google[k] for k in ('pret', 'relie', 'depuis', 'vu')} if M == 'GET' else {'ok': True})
            if p == '/api/maison/tv': H['tv'] = b['oui']; return ok({'ok': True})
            if p == '/api/maison/tele': return ok({'tele': self.tele(int(q.get('de', ['0'])[0]), 'soir' in q)}) if self.guide else ok({'error': 'maison_refus', 'detail': 'La Freebox n’a pas répondu.'}, 409)
            if p == '/api/maison/logos': return ok({'logos': [[int(n), LOGO] for n in q['n'][0].split(',')]})
            if p == '/api/maison/atelier': return ok({'atelier': atelier(H['etat'])}) if not self.refus else ok({'error': 'maison_refus', 'detail': self.refus}, 409)
            if p in ('/api/maison/enceinte', '/api/maison/cherche') and (self.refus or H['etat']['plus']['version'] < 4): return ok({'error': 'maison_refus', 'detail': self.refus or 'Oryn Maison est à mettre à jour pour cela.'}, 409)
            if p == '/api/maison/enceinte': return ok({'enceinte': enceinte(H['etat'])})
            if p == '/api/maison/cherche': return ok({'cherche': [] if q['q'][0] == 'rien' else [dict(id=f'x{i}', genre=q['genre'][0], nom=f'{q["q"][0].title()} {i}', detail='France, 128 kb/s') for i in (1, 2)]})
            if p == '/api/maison/poste': return ok({'poste': self.poste}) if not self.refus else ok({'error': 'maison_refus', 'detail': self.refus}, 409)
            if p == '/api/maison/jeux': return ok({'jeux': JEUX}) if not self.refus else ok({'error': 'maison_refus', 'detail': self.refus}, 409)
            if p == '/api/maison/titres': return ok({'titres': self.films}) if self.films is not None else ok({'error': 'titres_absents'}, 502)
            if M == 'GET': return ok(H if H['branche'] else {k: H[k] for k in ('relie', 'branche', 'tv')})
            if not H['branche']: return ok({'error': 'maison_absente'}, 409)
            if self.refus: return ok({'error': 'maison_refus', 'detail': self.refus}, 409)
            L = H['etat'].get('plus', {}); m = b.get('minuteur')
            if b.get('rappel'): L['minuteurs'].append(dict(id=f'r{len(self.log)}', nom=b['rappel']['texte'], appareil=None, rappel=True, reste=round(b['rappel']['minutes'] * 60)))
            if b.get('pendant'): L['minuteurs'] = [x for x in L['minuteurs'] if x['appareil'] != b['appareil']] + [dict(id='m1', nom='', appareil=b['appareil'], reste=b['pendant'] * 60)]
            if 'ajout' in b: A = H['etat'].setdefault('_ajouts', []); A[:] = [x for x in A if x['id'] != b['ajout']] + [dict(id=b['ajout'], genre='radio', nom='Nova 1', detail='France, 128 kb/s')] * b['actif']; return ok({'ok': True})
            if m: L['minuteurs'] = [x for x in L['minuteurs'] if x['appareil'] != m['appareil']] + [dict(id='m1', nom='', appareil=m['appareil'], reste=m['minutes'] * 60 - 1)]
            if b.get('annuler_minuteur'): L['minuteurs'] = [x for x in L['minuteurs'] if x['id'] != b['annuler_minuteur']]
            for x in L.get('programmes', []): x['actif'] = b['actif'] if b.get('programme') in (x['id'], x.get('scene_id', '-')) else x['actif']
            W = L.get('reveils'); S = H['etat']['scenes']; R = b.get('routine')
            if b.get('reveil'): W['liste'] = [x for x in W['liste'] if x['id'] != b['reveil']['id']] + [dict(b['reveil'], prochain=0)]
            if b.get('supprimer_reveil'): W['liste'] = [x for x in W['liste'] if x['id'] != b['supprimer_reveil']]
            if b.get('reveil_geste'): W.update(sonne=None, repete=dict(id='w1', nom='Lever', a=int(dt.datetime.fromisoformat(NOW).timestamp()) + 540) if b['reveil_geste'] == 'repeter' else None)
            if R: S[:] = [x for x in S if x['id'] != R['id']] + [R]; L['programmes'] = [x for x in L['programmes'] if x.get('scene_id') != R['id']] + [dict(id=d['id'], nom=R['nom'], scene=R['nom'], scene_id=R['id'], actif=d['actif'], quand='À ' + d['quand'].get('heure', 'voir')) for d in R['declencheurs']]
            if b.get('supprimer_routine'): S[:] = [x for x in S if x['id'] != b['supprimer_routine']]; L['programmes'] = [x for x in L['programmes'] if x.get('scene_id') != b['supprimer_routine']]
            a = next((x for x in H['etat']['appareils'] if x['id'] == b.get('appareil')), None)
            if 'epingle' in b: j = next(j for j in JEUX if j[0] == b['epingle']); a['jeux'] = [[*j, True]] * b['actif'] + [x for x in a['jeux'] if x[0] != j[0] and (x[2] or x[3])]; return ok({'ok': True})
            if a and b.get('action') == 'quitter': self.poste['ouvertes'] = [x for x in self.poste['ouvertes'] if x[0] != b['valeur']]; return ok({'ok': True})
            if a and b.get('action') == 'sortie': self.poste['sorties'] = [[*x[:2], x[0] == b['valeur']] for x in self.poste['sorties']]; return ok({'ok': True})
            if a and b.get('action') == 'annuler': a['etat']['arret'] = None; return ok({'ok': True})
            if 'favori' in b: L['favorites'] = [n for n in L['favorites'] if n != b['favori']] + [b['favori']] * b['actif']; return ok({'ok': True})
            if a and b['action'] in ('chaine', 'titre'): a['etat'].update(allumee=True, chaine=b['valeur'] if b['action'] == 'chaine' else None, appli_nom='Box Free' if b['action'] == 'chaine' else 'Netflix'); a['statut'] = 'connecte'; L['box'] = b['action'] == 'chaine'
            elif a and b['action'] in ('allumer', 'eteindre'): a['etat']['allumee'] = b['action'] == 'allumer'
            elif a and b['action'] == 'lancer': a['etat'].update(allumee=True, jeu=next((j[1] for j in JEUX if j[0] == b['valeur'] and j[2]), ''))
            elif a and b['action'] == 'fermer': a['etat']['jeu'] = ''
            elif a and b['action'] in ('radio', 'ambiance', 'podcast', 'trouve', 'metronome') and a['etat'].get('quoi') is not None: a['etat'].update(lecture='lecture', quoi=f"{b['action']}:{b['valeur']}", radio=b['valeur'] if b['action'] == 'radio' else None, titre=next((x[1] for k in ('radios', 'ambiances', 'podcasts') for x in enceinte(H['etat'])[k] if x[0] == b['valeur']), 'Nova 1'))
            elif a and b['action'] in ('arret', 'pause') and a['etat'].get('quoi') is not None: a['etat'].update(lecture=b['action'], **({'quoi': '', 'titre': ''} if b['action'] == 'arret' else {}))
            elif a: a['etat'][b['action']] = b.get('valeur')
            else: H['etat']['annulable'] = 'scene' in b
            return ok({'ok': True, **({'dit': self.maisonDit} if self.maisonDit else {})})
        if p == '/api/cours' or p.startswith('/api/cours/page/'):      # ses cours, tels que worker/src/cours.js les rend
            if 'cours' in self.panne: return ok({'error': 'notion_error'}, 502)
            if p == '/api/cours': return ok({'l': self.cours['bases' if q['quoi'][0] == 'bases' else 'pages'], 'suite': None})
            i = p.split('/')[-1]; return ok({'id': i, 'md': self.cours['md'].get(i, ''), 'coupe': False})
        if p.startswith('/api/notion/'):
            if 'notion' in self.panne: return ok({'error': 'notion_bad_token'}, 502)
            if M == 'PATCH':
                for L in (D['sport'], D['cours']):
                    for x in L:
                        if x['id'] == p.split('/')[-1]: x.update(json.loads(r.post_data)['props'])
                return ok({'ok': True})
            return ok(D.get(p.split('/')[-1], []))
        if p.startswith('/api/calendar/'):
            if 'cal' in self.panne: return ok({'error': 'icloud_auth'}, 502)
            if p.endswith('/calendars'): return ok(D['cals'])
            if M == 'POST':
                b = json.loads(r.post_data); self.nes += 1; e = dict(title=b.get('title'), start=b.get('start'), end=b.get('end'), allDay=bool(b.get('allDay')), calendar=next((c['name'] for c in D['cals'] if c['url'] == b.get('calendar')), 'Perso'), color='#7fe3ff', href='neuf-%d' % self.nes, uid='n%d' % self.nes, alarms=b.get('alarms') or [], location=b.get('location') or '')
                if b.get('description'): e['description'] = b['description']
                vieux = 'vieux' in self.panne   # un serveur d'avant les périodes et les répétitions : il ignore ces champs
                if e['allDay']: e['start'] = b['date']; e['end'] = (dt.date.fromisoformat(b['date'] if vieux else b.get('dernier') or b['date']) + dt.timedelta(days=1)).isoformat()
                D['events'].extend([e] if vieux or not b.get('repete') else serie(e, b['repete'], b['date']))
                if 'reponse-cal' in self.panne: self.panne.discard('reponse-cal'); return route.abort('connectionreset')   # créé, mais la réponse se perd
                return ok({'ok': True, 'href': e['href'], 'uid': e['uid'], **({} if vieux else {**({'serie': True} if b.get('repete') else {}), **({'dernier': b['dernier']} if b.get('dernier') else {})})})
            if M == 'PUT':
                b = json.loads(r.post_data); e = next((e for e in D['events'] if e['href'] == b['href']), None)
                if not e: return ok({'error': 'event_gone'}, 404)
                if p.endswith('/alarms'):
                    for e in D['events']:
                        if e['href'] == b['href']: e['alarms'] = b['alarms']
                    return ok({'ok': True})
                e.update({k: b[k] for k in ('start', 'end', 'title', 'location') if k in b}); return ok({'ok': True})
            if M == 'DELETE': D['events'][:] = [e for e in D['events'] if e['href'] != q.get('href', [''])[0]]; return ok({'ok': True})
            return ok(D['events'])
        if p == '/api/connexions': return ok(dict(icloud=dict(ok=False, code='icloud_auth') if 'cal' in self.panne else dict(ok=True, calendriers=len(D['cals']), ecriture=len(D['cals'])), gmail=dict(ok=False, code='gmail_not_connected') if self.panne & {'mail', 'mail-off'} else dict(ok=True)))
        if p.startswith('/api/gmail'):
            if p == '/api/gmail/status': return ok({'error': 'gmail_error'}, 502) if 'mail' in self.panne else ok(dict(configured=True, connected='mail-off' not in self.panne, email='alex@example.com', projet='123456789012', **({'perdu': dict(le=1798066800000, depuis=1797462000000)} if 'mail-perdu' in self.panne else {})))
            if 'mail' in self.panne: return ok({'error': 'gmail_error'}, 502)
            if p == '/api/gmail/messages' and M == 'GET':
                Q = q.get('q', ['in:inbox'])[0]; L = D['mails']
                if '-in:inbox' in Q or 'in:inbox' in Q: L = [x for x in L if ('-in:inbox' in Q) == bool(x.get('ou'))]      # « ou » : archive ou corbeille, absent = réception
                if 'unread' in Q: L = [x for x in L if x['unread']]
                if 'is:read' in Q: L = [x for x in L if not x['unread']]
                if 'category:promotions' in Q: L = [x for x in L if x.get('promo')]
                if m := re.search(r'older_than:(\d+)d', Q): L = [x for x in L if x['date'] < dt.datetime.fromisoformat(NOW).timestamp() * 1000 - int(m[1]) * 864e5]
                if 'important' in Q: L = [x for x in L if x['important']]
                if 'sent' in Q: L = D.setdefault('envoyes', [])
                de = re.search(r'from:\(([^)]*)\)', Q); w = re.sub(r'from:\([^)]*\)|-?\b(?:in|is|category|newer_than|older_than|after|before):\S+', ' ', Q).split()
                if de: L = [x for x in L if de[1].lower() in (x['from']['name'] + ' ' + x['from']['email']).lower()]
                if w: L = [x for x in L if all(k.lower() in (x['from']['name'] + ' ' + x['subject'] + ' ' + x['snippet']).lower() for k in w)]
                n, i = int(q.get('n', ['20'])[0]), int(q.get('page', ['0'])[0]); nl = sum(x['unread'] for x in D['mails'] if not x.get('ou'))
                return ok(dict(messages=L[i:i + n], unread=min(nl, 50), unreadMore=nl > 50, unreadAll=nl, total=4312, estimate=len(L), next=str(i + n) if len(L) > i + n else None))    # « total » : toute la boîte, comme le vrai serveur
            if p == '/api/gmail/send' and 'envoi' not in self.panne:
                b = json.loads(r.post_data); D.setdefault('envoyes', []).insert(0, dict(id='env%d' % len(D['envoyes']), thread='e', **{'from': dict(name='Alex', email='alex@example.com')}, to=dict(name='', email=b['to']), subject=b['subject'], snippet=b['text'][:60], date=int(dt.datetime.fromisoformat(NOW).timestamp() * 1000), unread=False, important=False))
                if 'reponse-envoi' in self.panne: self.panne.discard('reponse-envoi'); return route.abort('connectionreset')
            if p == '/api/gmail/send': return ok({'error': 'gmail_error'}, 502) if 'envoi' in self.panne else ok({'ok': True})
            if re.match(r'^/api/gmail/messages/\w+$', p):
                x = next((x for x in D['mails'] if x['id'] == p.split('/')[-1]), None)
                return ok({**x, 'text': x.get('text') or 'Corps du message fictif.\n\nMerci.', 'to': 'alex@example.com'}) if x else ok({'error': 'bad_ids'}, 404)
            m = re.match(r'^/api/gmail/messages/(\w+)/(\w+)$', p)
            if m:
                for x in D['mails']:
                    if x['id'] == m[1]: self.classe(x, m[2])
                return ok({'ok': True, 'done': 1})
            if p == '/api/gmail/batch':
                b = json.loads(r.post_data)
                if len(b['ids']) > (40 if 'trash' in b['action'] else 500): return ok({'error': 'bad_ids'}, 400)      # les limites du vrai serveur
                if 'lot' in self.panne and sum(x[1].endswith('/api/gmail/batch') for x in self.log) > 1: return ok({'error': 'gmail_error'}, 502)      # s'arrête après le premier envoi
                for x in D['mails']:
                    if x['id'] in b['ids']: self.classe(x, b['action'])
                return ok({'ok': True, 'n': len(b['ids'])})
            if p == '/api/gmail/readall':
                L = [x for x in D['mails'] if x['unread'] and not x.get('ou')]
                for x in L: x['unread'] = False
                return ok({'ok': True, 'n': len(L), 'ids': [x['id'] for x in L], 'reste': False})
            return ok({'ok': True, 'done': 0})
        if p.startswith(('/api/liens', '/api/atelier', '/api/dev/')):      # services reliés : Gemini, Jules, GitHub
            b = json.loads(r.post_data) if r.post_data else {}; A = self.atelier
            m = re.match(r'^/api/liens/(\w+)$', p)
            if m:
                if M == 'PUT' and b['jeton'].startswith('mauvais'): return ok({'error': 'lien_refuse'}, 502)
                A['liens'].pop(m[1], None) if M == 'DELETE' else A['liens'].update({m[1]: dict(at=1)}); return ok(dict(ok=True, depots=1))
            if p == '/api/liens': return ok({**{n: A['liens'].get(n) for n in ('gemini', 'jules', 'github')}, **({'vm': A['vm']} if A.get('vm') else {})})
            if p == '/api/atelier/vm':      # la machine de la personne : un ordre, puis un suivi que le test fait avancer
                if M == 'GET': return ok(A.setdefault('travaux', []))
                if A.get('refuse'): return ok({'error': A['refuse']}, 409)
                if b['ordre'] == 'modifier': A.setdefault('travaux', []).insert(0, dict(id='v-essai1', etat='code', etape='Je lis index.html', demande=b['texte'], ne=int(dt.datetime.fromisoformat(NOW).timestamp() * 1000), maj=1))
                else: A['travaux'][0].update(dict(publier=dict(etat='deploie', etape='Je mets en ligne'), revenir=dict(etat='deploie', etape='Je remets la version d’avant'), corriger=dict(etat='code'), retirer=dict(etat='retire'), arreter=dict(etat='arrete'))[b['ordre']])
                return ok(dict(ok=True, id='v-essai1'))
            if p == '/api/atelier/depots': return ok(['exemple/oryn'])
            t = dict(id='trav1', titre='Ajouter un bouton', etat=A['etat'], url='https://jules.google.com/session/trav1', depot='exemple/oryn', at=None, maj=None, pr=A['pr'] and dict(n=A['pr'], depot='exemple/oryn', url='https://github.com/exemple/oryn/pull/%d' % A['pr'], titre='Un bouton dans Focus', texte=''))
            if p == '/api/atelier': return ok(t if M == 'POST' else [t])
            if p == '/api/atelier/pr': return ok(dict(n=A['pr'], titre='Un bouton dans Focus', etat=A['gh'], conflit=False, url=t['pr']['url'], sha='a' * 40, plus=12, moins=3, fichiers=A['fichiers'], verif=A['verif'] and dict(etat='completed', resultat=A['verif'], url='https://github.com/exemple/oryn/actions/runs/1')))
            if p == '/api/atelier/publier': A['run'] = 'success'; A['gh'] = {'publier': 'enligne', 'revenir': 'fermee', 'retirer': 'fermee'}[b['action']]; return ok(dict(ok=True, id=77, url='https://github.com/exemple/oryn/actions/runs/77'))
            if p == '/api/dev/execution': return ok(dict(etat='completed', resultat=A['run'], url='https://github.com/exemple/oryn/actions/runs/77', nom='x'))
            if p == '/api/dev/workflows': return ok([dict(id=5, nom='Déployer le site', fichier='pages.yml'), dict(id=6, nom='Tests du serveur', fichier='tests.yml'), dict(id=7, nom='Mettre en ligne une proposition', fichier='jarvis-publier.yml')])
            if p == '/api/dev/lancer': return ok(dict(ok=True, id=78, url='https://github.com/exemple/oryn/actions/runs/78', branche='main'))
            if p.startswith('/api/atelier/'): return ok({**t, 'plan': ['Lire le module Focus', 'Ajouter le bouton'], 'etape': 'Écriture du bouton', 'message': 'Faut-il aussi un raccourci ?', 'raison': ''} if M == 'GET' else {'ok': True})
        if p.startswith('/api/ia') and 'ia' not in self.panne:
            if p == '/api/ia': g = self.atelier['liens'].get('gemini'); return ok(dict(pret=True, fournisseur='gemini' if g else 'cloudflare', modele='gemini-3.8-flash' if g else 'essai', ecoute=True, compte=self.compte))
            if p == '/api/ia/cadre/image': return route.fulfill(status=200, content_type='image/webp', body=(RACINE / 'web/icons/icon-192.webp').read_bytes())
            if p == '/api/ia/cadre': x = self.pages.get(q['url'][0] + ('|lire' if 'lire' in q else ''), (502, 'page_injoignable')); return ok({'error': x[1]}, x[0]) if isinstance(x, tuple) else ok(x)
            b = json.loads(r.post_data or '{}')
            if p == '/api/ia/ecoute': self.audio.append(base64.b64decode(b['audio'])); self.vite.append(b.get('vite', 0)); return ok({'texte': self.entend.pop(0) if self.entend else ''})
            if p == '/api/ia/voix':
                self.voix.append(b)
                if 'voix' in self.panne: return ok({'error': 'voix_absente'}, 503)
                return route.fulfill(status=200, content_type='audio/mpeg', body=phrase_enregistree()) if b.get('t') else ok({'ok': True})
            if p == '/api/ia/mentor':
                x = self.mentor.pop(0) if self.mentor else (503, 'compte_absent')
                if isinstance(x, tuple): return ok({'error': x[1]}, x[0])
                t = '\n'.join(json.dumps(o, ensure_ascii=False) for o in x) + '\n'; L = [{'m': t[i:i + 40]} for i in range(0, len(t), 40)] + [dict(fin=1, modele='essai')]
                return route.fulfill(status=200, content_type='application/x-ndjson', body='\n'.join(json.dumps(o) for o in L) + '\n')
            if p == '/api/ia/compte':
                x = self.gemini.pop(0) if self.gemini else 'Réponse de Gemini, Monsieur.'
                if isinstance(x, tuple): return ok({'error': x[1]}, x[0])
                L = [{'m': x[i:i + 9]} for i in range(0, len(x), 9)] + [dict(fin=1, texte=x, recherche=True, modele='essai')]; return route.fulfill(status=200, content_type='application/x-ndjson', body='\n'.join(json.dumps(o) for o in L) + '\n')
            if p == '/api/ia/tour': return ok(self.tours.pop(0)(b) if self.tours else {'texte': 'Réponse d’essai, Monsieur.', 'appels': [], 'modele': 'essai', 'fournisseur': 'gemini' if self.atelier['liens'].get('gemini') else 'cloudflare'})
        if p == '/api/sante': return ok({'error': 'server_error'}, 500) if 'sante' in self.panne else ok(D['sante'])
        if p.startswith('/api/files/'): return ok({'error': 'server_error'}, 500) if 'fichier' in self.panne else ok({'ok': True})
        if p == '/api/passkey': return ok([])
        if p == '/api/push/key': return ok({'key': ''})
        return ok({'error': 'not_found'}, 404)


def phrase_enregistree(voix='lea', t="C'est fait, Meussieu."):
    b = (RACINE / f'web/voix/{voix}.bin').read_bytes(); n = int.from_bytes(b[:4], 'little'); o, l = json.loads(b[4:4 + n])['clips'][t]; return b[4 + n + o:4 + n + o + l]

def _meteo(url):
    b = 29 if 'latitude=13' in url else 11; J = [_jour(d) for d in range(7)]; t = [f'{j}T{h:02d}:00' for j in J for h in range(24)]
    tm = [round(b + 4 * math.sin((i % 24 - 9) / 24 * 2 * math.pi), 1) for i in range(len(t))]; n = len(t)
    return dict(utc_offset_seconds=25200 if 'latitude=13' in url else 3600, current=dict(time=_jour(0) + 'T14:45', temperature_2m=b + 2, apparent_temperature=b, weather_code=2, is_day=1, wind_speed_10m=18, wind_direction_10m=330, relative_humidity_2m=55, uv_index=2),
                hourly=dict(time=t, temperature_2m=tm, apparent_temperature=[x - 2 for x in tm], precipitation_probability=[70 if 18 <= i < 22 else 5 for i in range(n)], weather_code=[61 if 18 <= i < 22 else 2 for i in range(n)], wind_speed_10m=[18] * n, uv_index=[1] * n, is_day=[1 if 8 <= i % 24 < 17 else 0 for i in range(n)]),
                daily=dict(time=J, weather_code=[61, 3, 61, 1, 0, 2, 3], temperature_2m_max=[b + 4] * 7, temperature_2m_min=[b - 3] * 7, precipitation_probability_max=[70, 20, 60, 10, 0, 20, 30], sunrise=[d + 'T08:05' for d in J], sunset=[d + 'T17:08' for d in J], uv_index_max=[2] * 7, wind_speed_10m_max=[25] * 7))


def ouvrir(b, base, api=None, taille='ip', look='chrome', hash_='', ls=None, demo=False, now=NOW, calme=False, fixed=True, tz='Europe/Paris', cle=True, ctx=None, attente=500, init=None, video=None, **kw):
    """Ouvre Oryn et renvoie (contexte, page). page.errs = erreurs JavaScript non rattrapées."""
    w, h, dpr, mob = TAILLES[taille] if isinstance(taille, str) else taille
    neuf = ctx is None
    if neuf:
        ctx = b.new_context(viewport=dict(width=w, height=h), device_scale_factor=dpr, is_mobile=mob, has_touch=mob, locale='fr-FR', timezone_id=tz, reduced_motion='reduce' if calme else 'no-preference', **kw)
        ctx.api = api or Api()
        def sortie(r):
            u = r.request.url
            if u.startswith(base + 'api/'): return ctx.api(r)
            if u.startswith((base, 'data:', 'blob:')): return r.continue_()
            if '//api.open-meteo.com' in u: return r.fulfill(status=200, content_type='application/json', headers={'Access-Control-Allow-Origin': '*'}, body=json.dumps({k: v for k, v in _meteo(u).items() if not (k == 'hourly' and 'prevision' in getattr(ctx.api, 'panne', ()))}))
            if u.startswith('https://www.google.com/maps'): ctx.api.cartes.append(u); return r.fulfill(status=200, content_type='text/html; charset=utf-8', body='<body style="margin:0;height:100vh;display:grid;place-items:center;background:#cfe3d4;font:16px sans-serif">Carte Google Maps</body>')
            if u in getattr(ctx.api, 'sites', ()): ctx.api.vus.append(u); return r.fulfill(status=200, content_type='text/html; charset=utf-8', body=ctx.api.sites[u])
            if 'geocoding-api.open-meteo.com' in u:
                nm = urllib.parse.parse_qs(urllib.parse.urlparse(u).query).get('name', [''])[0]
                V = {'lyon': ('Lyon', 45.75, 4.85, 'Europe/Paris', 'France'), 'montréal': ('Montréal', 45.5, -73.57, 'America/Toronto', 'Canada'), 'lima': ('Lima', -12.05, -77.04, 'America/Lima', 'Pérou')}.get(nm.lower())
                return r.fulfill(status=200, content_type='application/json', headers={'Access-Control-Allow-Origin': '*'}, body=json.dumps({'results': [dict(name=V[0], latitude=V[1], longitude=V[2], timezone=V[3], country=V[4], country_code='FR' if V[4] == 'France' else 'XX')]} if V else {}))
            return r.abort()
        ctx.route('**/*', sortie)
        d = {'omni.look': look, 'omni.ruSeen': 1, 'omni.dev': {'gyro': 'off'}}
        if not demo and cle: d.update({'omni.api': base.rstrip('/'), 'omni.key': ctx.api.cle})
        d.update(ls or {})
        ctx.add_init_script('try{const d=%s;if(!localStorage.__banc){localStorage.__banc=1;for(const k in d)d[k]===null?0:localStorage.setItem(k,JSON.stringify(d[k]))}}catch(e){}' % json.dumps(d))
        if init: ctx.add_init_script(init)
        if SANS_GL: ctx.add_init_script("(()=>{const g=HTMLCanvasElement.prototype.getContext;HTMLCanvasElement.prototype.getContext=function(t,...a){return/webgl/.test(t)?null:g.call(this,t,...a)}})()")
    p = ctx.new_page(); p.errs = []
    p.on('console', lambda m: m.type == 'error' and 'Content Security Policy' in m.text and p.errs.append(m.text[:300]))      # la politique de la page refuse un appel : l'app ferait pareil en ligne
    p.on('pageerror', lambda e: p.errs.append((str(e) + ' @ ' + ' < '.join(x.strip() for x in (e.stack or '').split('\n')[1:3]))[:400]))
    if fixed: p.clock.set_fixed_time(now)
    p.goto(base + (f'?demo&look={look}' if demo is True else demo or '') + hash_)
    p.wait_for_timeout(attente)
    return ctx, p

def aller(p, route, ms=350):
    p.evaluate("r=>{location.hash='#'+r}", route); p.wait_for_timeout(ms)
