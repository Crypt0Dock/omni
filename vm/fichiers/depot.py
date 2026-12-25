#!/usr/bin/env python3
"""Le gardien du dépôt de l'app. Il tourne sous son propre compte (« depot ») : lui seul a la clé GitHub, l'IA ne la voit jamais.

    l'IA (compte virgile) ─ mcp.py ─► prise locale ─► ce programme ─► la copie de travail ─► branche virgile/<id> ─► main

L'IA n'a ni terminal, ni fichier de la machine : elle cherche, lit et remplace du texte, et seulement là où FERME ne dit pas non.
Rien de neuf n'arrive sur main sans que la recette de GitHub ait réussi sur ce commit précis. Seule exception, voulue : « revenir en arrière »
remet du code déjà testé et ne l'attend pas, pour réparer sans délai.
"""
import ast, json, os, pathlib, pwd, re, socket, socketserver, struct, subprocess, sys, tempfile, threading, time, urllib.request

MAISON = pathlib.Path(os.environ.get('DEPOT_DIR', '/srv/depot'))
APP, PRISE = MAISON / 'app', os.environ.get('DEPOT_PRISE', '/run/depot/prise')
DEPOT = os.environ['DEPOT']                       # propriétaire/nom
ORIGINE = os.environ.get('DEPOT_ORIGINE', f'git@github.com:{DEPOT}.git')
SITE = os.environ.get('DEPOT_SITE') or 'https://%s.github.io/%s/' % tuple(DEPOT.lower().split('/'))
VERROU = threading.RLock()

ECRIT = re.compile(r'web/(?:[\w.-]+/)*[\w.-]+\.(?:html|css|js|json|svg|webmanifest)|tests/recette\.py')
FERME = [(re.compile(a), b) for a, b in [
    (r'worker/', 'le serveur : une erreur y couperait l’app, et avec elle le bouton « revenir en arrière »'),
    (r'\.github/', 'les automatismes de mise en ligne'), (r'vm/', 'la machine qui fait tourner l’assistant'),
    (r'web/sw\.js', 'le service worker : son numéro est augmenté tout seul'), (r'web/(?:config\.js|profil-v1\.json)', 'un fichier de configuration'),
    (r'web/holo/(?:atelier|service)\.js', 'l’atelier lui-même : s’il cassait, plus rien ne permettrait de revenir en arrière'),
    (r'tests/(?!recette\.py$)', 'l’outillage des tests : il s’exécute sur l’ordinateur de la personne'),
    (r'web/(?:voix|fonts|icons)/', 'des fichiers produits par un outil'), (r'index\.html', 'la page de présentation, produite par un script')]]
# Dans web/index.html, la connexion et la clé ne se modifient pas d'ici
SENSIBLE = re.compile(r'/api/passkey|omni\.(?:sess|key|auth|pin)\b|Authorization|Content-Security-Policy|OMNI_API|navigator\.credentials')
SECRET = re.compile(r'github_pat_\w|gh[pousr]_\w{20}|sk-[\w-]{20}|AIza[\w-]{30}|xox[bp]-|-----BEGIN|\b[\w.+-]+@(?!(?:[\w-]+\.)*(?:exemple|example|invalid|test)\b)[\w-]+(?:\.[\w-]+)*\.[a-z]{2,}(?![\w-]|\.\w)')
# Un numéro de téléphone français, hors plages réservées aux exemples (ARCEP) ; une décimale ou un identifiant n'en est pas un
TEL = re.compile(r'(?<![\w.,/+-])(?:\+33[ .]?|0)(?!6[ .-]?39[ .-]?98|1[ .-]?99[ .-]?00|123456789)[1-9](?:[ .-]?\d{2}){4}(?![\w/-])')
PRIVE = set()       # suites de quatre mots tirées des goûts de la personne : jamais dans le dépôt, qui est public
# La recette s'exécute aussi sur l'ordinateur de la personne : un contrôle ajouté pilote la page, il n'ouvre ni fichier, ni réseau, ni programme
MACHINE = re.compile(r'\b(?:import|subprocess|exec|eval|compile|open|getattr|setattr|globals|locals|vars|breakpoint|input|urllib|socket|pathlib|shutil|ctypes|builtins|environ|system|popen|Popen|write_text|write_bytes|read_text|read_bytes|unlink|rmtree)\b|\b(?:os|sys)\.|__')
MAX_FICHIERS, MAX_LIGNES, MAX_CAR = 8, 500, 60000


class Non(Exception):
    """Un refus à dire tel quel."""


def git(*a, ok=True, entree=None):
    env = {'HOME': str(MAISON), 'PATH': '/usr/bin:/bin', 'LANG': 'C.UTF-8', 'GIT_TERMINAL_PROMPT': '0', 'GIT_CONFIG_NOSYSTEM': '1', 'GIT_EDITOR': 'true',
           'GIT_SSH_COMMAND': f'ssh -i {MAISON}/.ssh/cle -o IdentitiesOnly=yes -o BatchMode=yes -o StrictHostKeyChecking=yes -o UserKnownHostsFile={MAISON}/.ssh/known_hosts'}
    r = subprocess.run(['git', '-c', 'core.hooksPath=/dev/null', *a], cwd=APP, env=env, input=entree, capture_output=True, text=True, encoding='utf8', errors='replace', timeout=240)
    if ok and r.returncode:
        raise Non('git ' + a[0] + ' : ' + (r.stderr.strip().splitlines() or ['échec'])[-1][:200])
    return r.stdout if ok else r


def ident(i):
    if not re.fullmatch(r'v-[a-z0-9]{4,20}', str(i or '')):
        raise Non('numéro inconnu')
    return i


def chemin(f, ecrire=False):
    # une seule écriture possible par fichier : sans cela « web/./sw.js » passait à côté de FERME
    f = os.path.normpath(str(f or '').replace('\\', '/').strip().lstrip('/') or '.')
    if f == '.' or '\0' in f or {'.git', '..'} & set(f.lower().split('/')):
        raise Non('chemin refusé')
    p = APP / f
    if p.is_symlink() or p.resolve() != APP.resolve() / f:
        raise Non('chemin refusé')
    if ecrire:
        for r, quoi in FERME:
            if r.match(f):
                raise Non(f'« {f} » ne se modifie pas d’ici : c’est {quoi}. Si la demande en a besoin, appelez trop_technique.')
        if not ECRIT.fullmatch(f):
            raise Non(f'« {f} » ne se modifie pas d’ici. Seuls les textes de web/ et les tests le peuvent.')
    return f, p


def texte(p):
    try:
        return p.read_text(encoding='utf8')
    except UnicodeDecodeError:
        raise Non('ce n’est pas un fichier texte')
    except OSError:
        raise Non('fichier introuvable')


# ---------- ce que l'IA peut faire ----------
def chercher(a):
    """Une expression peut boucler presque sans fin sur une ligne longue : elle est donc essayée dans un programme à part, arrêté au bout de 8 s."""
    if not a.get('regex'):
        return cherche(a)
    try:
        r = subprocess.run([sys.executable, '-I', os.path.abspath(__file__), 'cherche'], input=json.dumps(a), capture_output=True, text=True, encoding='utf8', timeout=8)
    except subprocess.TimeoutExpired:
        raise Non('recherche trop large : précisez le fichier ou le texte')
    try:
        o = json.loads(r.stdout)
    except ValueError:
        raise Non('expression refusée')
    if 'non' in o:
        raise Non(o['non'])
    return o['ok']


def cherche(a):
    q, f, L = str(a.get('texte') or ''), str(a.get('fichier') or ''), []
    if len(q) < 2:
        raise Non('donnez au moins deux caractères')
    try:
        r = re.compile(q if a.get('regex') else re.escape(q), re.I)
    except re.error as e:
        raise Non('expression invalide : %s' % e)
    noms = [x for x in git('ls-files', '-co', '--exclude-standard').splitlines() if re.search(r'\.(?:html|css|js|py|md|toml|yml|json|sh|webmanifest)$', x) and (x.startswith(f.lstrip('./')) if f else not re.match(r'index\.html$|web/decouvrir/|design/|widget/|web/profil', x))]
    fin, n = time.monotonic() + 8, 0
    for x in noms:
        try:
            t = (APP / x).read_text(encoding='utf8')
        except (OSError, UnicodeDecodeError):
            continue
        for i, l in enumerate(t.split('\n'), 1):
            for m in r.finditer(l):
                n += 1
                if len(L) < 40:
                    d, e = max(0, m.start() - 90), min(len(l), m.end() + 160)
                    L.append(f'{x}:{i}:{m.start()}  {"…" if d else ""}{l[d:e].strip()}{"…" if e < len(l) else ""}')
                if m.end() == m.start():
                    break
            if time.monotonic() > fin:
                raise Non('recherche trop large : précisez le fichier ou le texte')
    return '\n'.join(L) + (f'\n({n} résultats, les 40 premiers sont montrés : précisez)' if n > 40 else '') if L else 'Aucun résultat.'


def lire(a):
    f, p = chemin(a.get('fichier'))
    if p.is_dir():
        return '\n'.join(sorted(x.name + ('/' if x.is_dir() else f'  {x.stat().st_size} o') for x in p.iterdir() if x.name != '.git'))
    L, d, n, c = texte(p).split('\n'), max(1, int(a.get('ligne') or 1)), min(400, max(1, int(a.get('lignes') or 60))), max(0, int(a.get('colonne') or 0))
    out, reste = [f'{f} : {len(L)} lignes'], 12000
    for i in range(d, min(len(L), d + n - 1) + 1):
        l = L[i - 1][c:]; g = min(len(l), 6000 if n < 4 else 1800, reste)
        out.append(f'{i}| {l[:g]}' + (f' …[+{len(l) - g} caractères, suite à la colonne {c + g}]' if g < len(l) else ''))
        reste -= g + 8
        if reste < 200:
            out.append(f'(coupé ici : continuez à la ligne {i + 1})')
            break
    return '\n'.join(out)


def remplacer(a):
    f, p = chemin(a.get('fichier'), True)
    v, n, t = str(a.get('ancien') or ''), str(a.get('nouveau') or ''), texte(p)
    if not v or v == n:
        raise Non('donnez l’ancien texte, et un nouveau différent')
    k = t.count(v)
    if k != 1:
        raise Non('texte introuvable : recopiez-le exactement depuis « lire » (sans le numéro de ligne)' if not k else f'ce texte apparaît {k} fois : prenez-en un morceau plus long, unique')
    p.write_text(t.replace(v, n), encoding='utf8', newline='\n')
    return f'Remplacé dans {f}, ligne {t[:t.index(v)].count(chr(10)) + 1}.'


def creer(a):
    f, p = chemin(a.get('fichier'), True)
    if p.exists():
        raise Non('ce fichier existe déjà : utilisez remplacer')
    p.parent.mkdir(parents=True, exist_ok=True)
    p.write_text(str(a.get('contenu') or '')[:MAX_CAR], encoding='utf8', newline='\n')
    return f'{f} créé.'


def annuler(a):
    f, p = chemin(a.get('fichier'), True)
    if git('cat-file', '-e', 'HEAD:' + f, ok=False).returncode:      # un fichier neuf : il disparaît
        git('reset', '-q', '--', f, ok=False)
        p.unlink(missing_ok=True)
    else:
        git('checkout', '-q', 'HEAD', '--', f)
    return f'{f} est revenu à la version d’avant.'


def suites(t):
    M = re.findall(r'\w+', t.lower())
    return {' '.join(M[i:i + 4]) for i in range(len(M) - 3)}


def personnel(t):
    """Ce qui n'a rien à faire dans un dépôt public, dit sans le répéter."""
    return 'un secret ou une adresse e-mail' if SECRET.search(t) else 'un numéro de téléphone' if TEL.search(t) else 'une préférence de la personne, recopiée mot pour mot,' if PRIVE & suites(t) else None


def hotes(t):
    return set(re.findall(r'''(?:(?:https?|wss?):|["'`(=]\s*)[/\\]{2,}([a-z0-9.-]+\.[a-z]{2,})''', t.lower()))


def node(code, nom):
    with tempfile.TemporaryDirectory() as d:
        x = pathlib.Path(d) / 'a.js'
        x.write_text(code, encoding='utf8')
        r = subprocess.run(['node', '--check', str(x)], capture_output=True, text=True, timeout=60)
    if r.returncode:
        e = r.stderr.splitlines()
        l = re.search(r':(\d+)$', e[0] if e else '')
        return f'{nom}, ligne {l[1] if l else "?"} : {next((x for x in e if "Error" in x), "erreur de syntaxe")[:200]} près de « {" ".join(e[1:2])[:160]} »'


def service_intact(avant, apres):
    """Du service worker, seul le numéro a le droit de changer."""
    ote = lambda t: re.sub(r'omni-v\d+', '', t)
    if ote(avant) != ote(apres):
        raise Non('le service worker a été modifié : ce n’est pas permis d’ici')


def compare():
    """Ce qui a changé depuis main : (fichiers, point de départ, différence). Une ligne ajoutée commence par \\x01, une ligne retirée par \\x02 :
    un « + », un saut de page ou un fichier que git croirait binaire ne peuvent plus cacher une ligne."""
    git('add', '-A', '-N')
    b = git('merge-base', 'HEAD', 'origin/main').strip()
    F = git('diff', '--name-only', '--no-renames', b).splitlines()
    service_intact(git('show', b + ':web/sw.js'), texte(APP / 'web/sw.js'))
    return [f for f in F if f != 'web/sw.js'], b, differe(b, '.', ':!web/sw.js')


def differe(b, *ou):
    return git('diff', '--text', '--no-renames', '--unified=0', '--output-indicator-new=\x01', '--output-indicator-old=\x02', b, '--', *ou)


def lignes(d, signe):
    return [l[1:] for l in d.split('\n') if l[:1] == signe]


def verifier(a=None):
    F, b, d = compare()
    if not F:
        return 'Aucune modification pour le moment.'
    P, A = [], []
    plus, moins = lignes(d, '\x01'), lignes(d, '\x02')
    for f in F:
        try:
            _, p = chemin(f, True)
        except Non as e:
            P.append(str(e))
            continue
        if not p.exists():
            P.append(f'{f} serait supprimé : ce n’est pas permis d’ici')
            continue
        t = texte(p)
        if re.search(r'[\0-\x08\x0b\x0c\x0e-\x1f\x7f\u202a-\u202e\u2066-\u2069]', t):
            P.append(f'{f} contient des caractères invisibles')
        if f.endswith('.js'):
            P.append(node(t, f))
        elif f.endswith('.html'):
            for m in re.finditer(r'<script(?![^>]*\bsrc=)[^>]*>(.*?)</script>', t, re.S):
                P.append(node('\n' * t[:m.start(1)].count('\n') + m[1], f))
        elif f.endswith('.py'):
            try:
                ast.parse(t)
            except SyntaxError as e:
                P.append(f'{f}, ligne {e.lineno} : {e.msg}')
        elif f.endswith(('.json', '.webmanifest')):
            try:
                json.loads(t)
            except ValueError as e:
                P.append(f'{f} : {e}')
    if len(F) > MAX_FICHIERS or len(plus) + len(moins) > MAX_LIGNES or sum(map(len, plus)) > MAX_CAR * 2:
        P.append(f'changement trop grand pour être relu sur un téléphone ({len(F)} fichiers, {len(plus) + len(moins)} lignes) : appelez trop_technique')
    # la connexion : une ligne longue peut en parler sans être touchée ici, on compare donc le nombre de mentions
    if sorted(SENSIBLE.findall('\n'.join(plus))) != sorted(SENSIBLE.findall('\n'.join(moins))):
        P.append('la modification touche à la connexion ou à la clé : appelez trop_technique')
    x = personnel('\n'.join(plus))
    if x and x != personnel('\n'.join(moins)):
        P.append(x + ' apparaît dans le code, qui est public')
    neufs = hotes('\n'.join(plus)) - hotes('\n'.join(git('show', f'{b}:{f}', ok=False).stdout for f in F))
    if neufs:
        P.append('nouveau service extérieur (%s) : appelez trop_technique' % ', '.join(sorted(neufs)))
    if any('—' in x for x in plus) and '\n'.join(plus).count('—') > '\n'.join(moins).count('—'):
        A.append('un tiret long a été ajouté : à remplacer dans les textes affichés')
    t = differe(b, 'tests')
    if any(MACHINE.search(l) for l in lignes(t, '\x01')):
        P.append('un test ne peut qu’utiliser la page : ni fichier, ni réseau, ni programme, ni import. Appelez trop_technique si c’est nécessaire')
    controles = lambda s: set(x.strip(') ') for x in re.findall(r"(?:egal|vrai|wait_for_function|demande)\([^;]{6,}", '\n'.join(lignes(t, s))))
    # une proposition qui touche à son propre juge n'est jamais mise en ligne sans l'accord de la personne
    if controles('\x02') - controles('\x01'):
        A.append('un contrôle existant a été modifié ou retiré')
    elif 'tests/recette.py' in F:
        A.append('les tests ont été modifiés')
    P = [x for x in P if x]
    return {'ok': not P, 'problemes': P, 'attention': A, 'fichiers': F, 'plus': len(plus), 'moins': len(moins)}


def version():
    n = re.search(r"omni-v(\d+)", git('show', 'origin/main:web/sw.js'))
    return int(n[1]) if n else None


def numero(n):
    """Une coquille nouvelle a toujours un numéro nouveau, sinon l'app installée garde l'ancienne."""
    p = APP / 'web/sw.js'
    p.write_text(re.sub(r'omni-v\d+', 'omni-v%d' % n, texte(p)), encoding='utf8', newline='\n')


ISSUE = {}


def proposer(a):
    v = verifier()
    if isinstance(v, str):
        raise Non('rien n’a été modifié')
    if not v['ok']:
        raise Non('à corriger d’abord : ' + ' ; '.join(v['problemes']))
    t, d, pages = ' '.join(str(a.get('titre') or '').split())[:90], str(a.get('description') or '').strip()[:1500], re.findall(r'[a-z0-9]+', str(a.get('pages') or '').lower())[:3]
    if len(t) < 4 or len(d) < 10:
        raise Non('il faut un titre et une description')
    x = personnel(t + '\n' + d)
    if x:
        raise Non(x + ' apparaît dans la description, elle est publique')
    if any(f.startswith('web/') for f in v['fichiers']):
        numero(version() + 1)
    git('add', '-A')
    m = f'Virgile : {t}\n\n{d}\n' + (f'\nPages : {", ".join(pages)}\n' if pages else '')
    neuf = git('rev-parse', 'HEAD').strip() == git('merge-base', 'HEAD', 'origin/main').strip()
    git('commit', '-q', *([] if neuf else ['--amend']), '-F', '-', entree=m)
    ISSUE.clear()
    ISSUE.update(etat='propose', titre=t, texte=d, pages=pages, fichiers=v['fichiers'], plus=v['plus'], moins=v['moins'], alertes=v['attention'], sha=git('rev-parse', 'HEAD').strip())
    return 'Proposition enregistrée. Arrêtez-vous ici : les tests vont être lancés.'


def trop_technique(a):
    ISSUE.clear()
    ISSUE.update(etat='technique', message=str(a.get('raison') or '')[:700], guide=str(a.get('consigne') or '')[:6000])
    return 'C’est noté. Arrêtez-vous ici.'


def demander(a):
    ISSUE.clear()
    ISSUE.update(etat='question', message=str(a.get('question') or '')[:700])
    return 'La question est transmise. Arrêtez-vous ici.'


# ---------- ce que le pont peut ordonner ----------
def rafraichit():
    git('fetch', '-q', '--prune', 'origin', '+refs/heads/main:refs/remotes/origin/main', '+refs/heads/virgile/*:refs/remotes/origin/virgile/*')


def commence(a):
    """Une copie propre, à partir de ce qui est en ligne, ou de la proposition à corriger."""
    i = ident(a.get('id'))
    ISSUE.clear()
    PRIVE.clear()
    PRIVE.update(set().union(*(suites(str(x)) for x in (a.get('gouts') or [])[:40])) - suites(str(a.get('demande') or '')))      # ce qu'elle vient de demander d'écrire reste permis
    rafraichit()
    git('rebase', '--abort', ok=False)
    git('reset', '-q', '--hard')
    git('clean', '-fdq')
    b = f'origin/virgile/{i}' if a.get('suite') and git('rev-parse', '-q', '--verify', f'origin/virgile/{i}', ok=False).returncode == 0 else 'origin/main'
    git('checkout', '-q', '-f', '-B', 'travail', b)
    return {'base': b}


def condense(t):
    """CLAUDE.md, sans rien perdre : le bloc « 3 bis » et les règles en entier ; des paragraphes plus anciens, le début et la ligne où lire la suite."""
    out, court = [], False
    for i, l in enumerate(t.split('\n'), 1):
        if re.match(r'#{2,3} ', l):
            court = bool(re.match(r'### (?:API|Accès)|## [2467]\.', l))
        out.append(l if not court or len(l) < 260 else l[:190] + f'… (suite : lire CLAUDE.md, ligne {i}, 1 ligne)')
    return '\n'.join(out)


def plan(a=None):
    """La carte du projet : ce qu'il faut pour savoir où regarder."""
    if a and a.get('frais') and not a.get('occupe'):
        rafraichit()
        git('checkout', '-q', '-f', '-B', 'travail', 'origin/main')
    S = []
    for i, l in enumerate(texte(APP / 'web/index.html').split('\n'), 1):
        m = re.match(r'\s*(?:/\*|<!--|//) ?[=-]{2,} ?(.{4,}?)(?: ?[=-]{2,}.*)?$', l) or re.match(r'\s*<section[^>]*id="(v-[a-z]+)"', l) or re.match(r'const ([A-Z][A-Z0-9]{1,5}) ?= ?\(\(\) ?=>', l)
        if m:
            S.append(f'{i}: {m[1][:100]}')
    tete = lambda x: next((l.strip(' /*#"') for l in (APP / x).read_text(encoding='utf8', errors='replace').split('\n')[:4] if len(l) > 25 and re.match(r'\s*(?:/\*|#|//|""")', l)), '')[:140]
    F = [f'{x}  {(APP / x).stat().st_size // 1024 + 1} Ko  {tete(x)}'.rstrip() for x in git('ls-files').splitlines() if re.match(r'(?:web|worker|tests|vm|\.github)/', x) and not re.search(r'\.(?:webp|bin|woff2|png|jpg|ico)$|package-lock|decouvrir/', x) and (APP / x).exists()]
    return {'memoire': condense(texte(APP / 'CLAUDE.md')), 'fichiers': F, 'sections': S[:260], 'derniers': git('log', '-12', '--format=%as %s', 'origin/main').splitlines(), 'version': version()}


def issue(a=None):
    return dict(ISSUE)


def pousse(a):
    i = ident(a.get('id'))
    if git('rev-parse', 'HEAD').strip() != ISSUE.get('sha'):
        raise Non('la copie de travail a changé')
    git('push', '-q', '--force', 'origin', f'HEAD:refs/heads/virgile/{i}')
    return {'sha': ISSUE['sha'], 'depot': DEPOT}


def verif(a):
    """Le résultat de la recette, rangé par GitHub lui-même (jarvis-verifie.yml) sur la branche des aperçus."""
    i = ident(a.get('id'))
    r = git('fetch', '-q', '--depth', '1', 'origin', 'jarvis-apercus', ok=False)
    r = r if r.returncode else git('show', f'FETCH_HEAD:virgile-{i}.json', ok=False)
    try:
        o = json.loads(r.stdout) if not r.returncode else {}
    except ValueError:
        o = {}
    if o.get('sha') != a.get('sha'):
        return {'fini': False}
    return {'fini': True, 'ok': o.get('tests') == 'success', 'echecs': [str(x)[:500] for x in o.get('echecs', [])[:8]], 'run': str(o.get('run', ''))[:20]}


def repose(de, vers):
    """Applique la différence entre deux versions sur ce qui est en ligne (le numéro du service worker à part : il ne fait qu'avancer)."""
    d = git('diff', '--binary', de, vers, '--', '.', ':!web/sw.js')
    git('reset', '-q', '--hard')
    git('clean', '-fdq')
    git('checkout', '-q', '-f', '-B', 'travail', 'origin/main')
    if d.strip() and git('apply', '--3way', '--index', '-', ok=False, entree=d).returncode:
        git('reset', '-q', '--hard')
        raise Non('conflit')


def publie(a):
    i, sha = ident(a.get('id')), str(a.get('sha'))
    v = verif(a)
    if not (v['fini'] and v['ok']):
        raise Non('les tests ne sont pas réussis sur ce commit')
    rafraichit()
    if git('rev-parse', f'origin/virgile/{i}').strip() != sha:
        raise Non('la proposition a changé depuis')
    for f in git('diff', '--name-only', '--no-renames', 'origin/main...' + sha).splitlines():
        if f != 'web/sw.js':
            chemin(f, True)
    service_intact(git('show', git('merge-base', 'origin/main', sha).strip() + ':web/sw.js'), git('show', sha + ':web/sw.js'))
    if git('merge-base', '--is-ancestor', 'origin/main', sha, ok=False).returncode:   # la version en ligne a avancé : on rejoue par-dessus, puis les tests
        repose(git('merge-base', sha, 'origin/main').strip(), sha)
        numero(version() + 1)
        git('commit', '-q', '-a', '-F', '-', entree=git('log', '-1', '--format=%B', sha))
        v = verifier()
        if isinstance(v, str) or not v['ok']:
            raise Non('conflit')
        neuf = git('rev-parse', 'HEAD').strip()
        git('push', '-q', '--force', 'origin', f'HEAD:refs/heads/virgile/{i}')
        return {'rejoue': neuf}
    n = re.search(r'omni-v(\d+)', git('show', sha + ':web/sw.js'))
    git('push', '-q', 'origin', f'{sha}:refs/heads/main')
    git('push', '-q', 'origin', '--delete', f'virgile/{i}', ok=False)
    return {'version': int(n[1])}


def revient(a):
    sha = str(a.get('sha'))
    rafraichit()
    if not re.fullmatch('[0-9a-f]{40}', sha) or git('merge-base', '--is-ancestor', sha, 'origin/main', ok=False).returncode or not git('log', '-1', '--format=%s', sha).startswith('Virgile : '):
        raise Non('cette modification n’est pas en ligne')
    n = version() + 1
    try:
        repose(sha, sha + '~1')
    except Non:
        raise Non('retour impossible sans conflit : la suite de l’app s’appuie dessus. À faire avec Claude Code.')
    v = verifier()
    if not isinstance(v, str) and any('ligne' in x for x in v['problemes']):
        raise Non('le retour en arrière casserait l’app. À faire avec Claude Code.')
    numero(n)
    git('commit', '-q', '-a', '-F', '-', entree='Virgile : retour en arrière\n\nDéfait « ' + git('log', '-1', '--format=%s', sha).strip()[10:] + ' » (' + sha[:7] + ').\n')
    git('push', '-q', 'origin', 'HEAD:refs/heads/main')
    return {'version': n}


def retire(a):
    git('push', '-q', 'origin', '--delete', f'virgile/{ident(a.get("id"))}', ok=False)
    return {}


def enligne(a):
    """La preuve : le site public sert ce numéro."""
    with urllib.request.urlopen(urllib.request.Request(f'{SITE}sw.js?{time.time():.0f}', headers={'User-Agent': 'oryn', 'Cache-Control': 'no-cache'}), timeout=15) as r:
        n = re.search(r'omni-v(\d+)', r.read(200000).decode('utf8', 'ignore'))
    return {'ok': bool(n) and int(n[1]) >= int(a['version'])}


LIT, ECR = {f.__name__: f for f in (chercher, lire)}, {f.__name__: f for f in (remplacer, creer, annuler, verifier, proposer, trop_technique, demander)}
ORDRES = {f.__name__: f for f in (commence, plan, issue, pousse, verif, publie, revient, retire, enligne)}


class Prise(socketserver.StreamRequestHandler):
    def handle(self):
        uid = struct.unpack('3i', self.request.getsockopt(socket.SOL_SOCKET, socket.SO_PEERCRED, 12))[1]
        if uid not in (pwd.getpwnam(os.environ.get('DEPOT_CLIENT', 'virgile')).pw_uid, os.getuid()):
            return
        try:
            d = json.loads(self.rfile.readline(2 ** 20))
            f = {'lit': LIT, 'ecrit': {**LIT, **ECR}, 'ordre': ORDRES}[d['voie']][d['quoi']]
            with VERROU:
                r = {'ok': f(d.get('a') or {})}
        except Non as e:
            r = {'non': str(e)}
        except KeyError:
            r = {'non': 'outil inconnu'}
        except Exception as e:
            r = {'non': 'panne : ' + type(e).__name__}
            print('panne', type(e).__name__, str(e)[:200], flush=True)
        self.wfile.write((json.dumps(r, ensure_ascii=False) + '\n').encode())


if __name__ == '__main__':
    if sys.argv[1:] == ['cherche']:
        try:
            print(json.dumps({'ok': cherche(json.load(sys.stdin))}))
        except Non as e:
            print(json.dumps({'non': str(e)}))
        sys.exit()
    if not APP.exists():
        APP.mkdir(parents=True)
        git('clone', '-q', '--filter=blob:none', '--single-branch', '--branch', 'main', ORIGINE, '.')
        git('config', 'user.name', 'Virgile')
        git('config', 'user.email', 'virgile@oryn.invalid')
    pathlib.Path(PRISE).unlink(missing_ok=True)
    S = type('S', (socketserver.ThreadingMixIn, socketserver.UnixStreamServer), {'daemon_threads': True})(PRISE, Prise)
    os.chmod(PRISE, 0o666)          # la prise vérifie elle-même qui appelle
    print('prêt', flush=True)
    S.serve_forever()
