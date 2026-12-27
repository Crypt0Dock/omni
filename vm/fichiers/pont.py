#!/usr/bin/env python3
"""La machine de l'assistant : elle se branche à l'API d'Oryn, reçoit une question entière, la confie à l'outil
officiel de Google (agy, avec le compte de la personne) et rend la réponse. Voir worker/src/pont.js pour l'autre bout.

Vitesse : l'outil est lancé d'avance et attend ; chaque question part dans une conversation neuve, puis le suivant se prépare.
Vie privée : le journal ne contient que des durées ; les conversations sont effacées du disque au fil de l'eau.
L'atelier : une demande de modification de l'app part à un second agent, qui n'a que les outils de mcp.py ; voir depot.py pour ce qu'il a le droit de faire.
"""
import asyncio, json, logging, os, pathlib, random, re, time
import websockets

MAISON = pathlib.Path.home()
AGY, VIDE = os.environ.get('PONT_AGY') or str(MAISON / '.local/bin/agy'), MAISON / 'vide'
URL, MODELE = os.environ['PONT_URL'], os.environ.get('PONT_MODELE', 'gemini-helium-low')
JETON = (MAISON / '.config/virgile/jeton').read_text().strip()
FORT = os.environ.get('PONT_FORT', 'gemini-helium-high')      # les questions qui demandent de réfléchir
# un objet à construire en 3D. Mesuré le 26/12 : « low », première pièce en 5 à 8 s et fini en 12 à 16 ; « medium », en 9 à 24 et 20 à 35, pour des proportions à peine plus justes et deux fois plus de quota
OBJET, OBJET_SOIGNE = os.environ.get('PONT_OBJET', 'gemini-helium-low'), os.environ.get('PONT_OBJET_SOIGNE', 'gemini-helium-medium')
CODEUR, PRISE = os.environ.get('PONT_CODEUR', 'gemini-helium-medium'), os.environ.get('DEPOT_PRISE', '/run/depot/prise')
SUIVI, PAS = MAISON / '.config/virgile/atelier.json', float(os.environ.get('PONT_PAS', 12))
DEPOT = os.environ.get('DEPOT', '')
MODELEUR = MAISON / 'pont/objet.md'      # sa présence dit au serveur que cette machine sait construire un objet
DELAI, AGE_MAX = 50, 20 * 60
VOIX, CHAUD = pathlib.Path(os.environ.get('VOIX_DOSSIER') or MAISON / 'voix'), 180      # la voix reste chargée : la relire sur le disque a pris plus de 20 s un matin (25/12)
# les agents du dépôt n'ont droit qu'aux outils de mcp.py, pour cette session seulement ; le reste des réglages interdit tout
REGLES = json.dumps({'toolPermission': 'request-review', 'useG1Credits': False, 'permissions': {'allow': ['mcp(oryn/*)'], 'ask': [], 'deny': ['command(*)', 'read_file(*)', 'write_file(*)', 'read_url(*)', 'execute_url(*)', 'download_url(*)']}})
assert URL.startswith('wss://') or re.match(r'ws://(localhost|127\.0\.0\.1)[:/]', URL), 'connexion chiffrée obligatoire'
logging.basicConfig(level=logging.INFO, format='%(message)s')
dit = logging.info


class Panne(Exception):
    """quota | connexion | delai | panne"""


def genre(t):
    t = str(t).lower()
    return 'quota' if re.search(r'quota|limit reached|rate.?limit|exhaust|429', t) else 'connexion' if re.search(r'not signed in|authenticat|unauthori[sz]ed|login', t) else 'panne'


class Refus(Exception):
    """Un non du gardien du dépôt, à dire tel quel."""


async def depot(quoi, **a):
    try:
        r, w = await asyncio.open_unix_connection(PRISE, limit=2 ** 22)
    except OSError:
        raise Refus('Le dépôt ne répond pas sur la machine.')
    try:
        w.write((json.dumps({'voie': 'ordre', 'quoi': quoi, 'a': a}, ensure_ascii=False) + '\n').encode())
        o = json.loads(await asyncio.wait_for(r.readline(), 280) or b'{"non":"panne"}')
    finally:
        w.close()
    if 'ok' not in o:
        raise Refus(o.get('non') or 'panne')
    return o['ok']


class Outil:
    """Un lancement de l'outil de Google, prêt à recevoir une seule question."""

    def __init__(self, *options):
        self.options, self.conv = options, None

    async def lance(self):
        try:
            return await self.demarre()
        except BaseException:                # annulé ou trop long : sans cela le programme restait en mémoire
            if hasattr(self, 'p'):
                await self.ferme()
            raise

    async def demarre(self):
        self.ne = time.monotonic()
        self.p = await asyncio.create_subprocess_exec(
            *DOUX, AGY, *self.options, '--input-format', 'stream-json', '--output-format', 'stream-json',
            cwd=VIDE, stdin=asyncio.subprocess.PIPE, stdout=asyncio.subprocess.PIPE, stderr=asyncio.subprocess.PIPE, limit=2 ** 21)
        async for o in self.lignes(30):
            if o.get('event') == 'init':
                self.conv = o.get('conversation_id')
                return self
        raise Panne(genre((await self.p.stderr.read(4000)).decode('utf8', 'ignore')))

    async def lignes(self, delai):
        fin = time.monotonic() + delai
        while True:
            try:
                l = await asyncio.wait_for(self.p.stdout.readline(), max(.1, fin - time.monotonic()))
            except asyncio.TimeoutError:
                raise Panne('delai')
            if not l:
                return
            try:
                yield json.loads(l)
            except ValueError:
                pass

    async def demande(self, texte, suite, delai=DELAI, geste=None):
        self.p.stdin.write((json.dumps({'event': 'user', 'message': {'content': texte}}, ensure_ascii=False) + '\n').encode())
        await self.p.stdin.drain()
        cherche = False
        async for o in self.lignes(delai):
            s = o.get('step_update') or {}
            if geste and s.get('tool_name') and s.get('state') == 'ACTIVE':
                await geste(((s.get('tool_info') or {}).get('parameters')) or {})
            if s.get('tool_name') == 'search_web' and not cherche:
                cherche = True
                await suite('', cherche=1)
            if s.get('step_type') == 'agent_response' and s.get('text_delta'):
                await suite(s['text_delta'])
            if o.get('event') == 'result':
                r = o['result']
                if r.get('status') != 'SUCCESS' or not (r.get('response') or '').strip():
                    raise Panne(genre(json.dumps(r)))
                return r['response'].strip(), cherche
        raise Panne(genre((await self.p.stderr.read(4000)).decode('utf8', 'ignore')))

    async def ferme(self):
        if self.p.returncode is None:
            self.p.kill()
        await self.p.wait()


DOUX = ('/usr/bin/nice', '-n', '10')         # l'outil attend surtout le réseau ; quand la voix calcule, c'est elle qui passe devant


class Voix:
    """La voix calculée ici (voix.py) : un programme à part, chargé dès le départ et gardé prêt. Une phrase à la fois, dans l'ordre."""

    def __init__(self, machine):
        self.m, self.p, self.serie, self.file, self.repos = machine, None, None, asyncio.Queue(40), 1
        self.der, self.calc = 0.0, False     # la dernière fois qu'elle a eu quelque chose à dire ; en train de calculer

    @staticmethod
    def la():
        return (VOIX / 'pret').exists()

    async def libre(self, calme=1):
        """Attend qu'elle n'ait plus rien à calculer depuis `calme` secondes (vingt-cinq au plus en tout)."""
        t = self.der = time.monotonic()
        while time.monotonic() - t < 25 and (self.calc or not self.file.empty() or time.monotonic() - self.der < calme):
            await asyncio.sleep(.25)

    def recoit(self, d):
        self.der = time.monotonic()
        if d.get('t') and not d.get('f'):    # « f » : une phrase préparée d'avance, qui n'interrompt rien
            self.serie = d.get('s')          # une nouvelle réponse : ce qui restait à dire de l'ancienne n'a plus d'intérêt
        try:
            self.file.put_nowait(d)
        except asyncio.QueueFull:
            pass

    async def trame(self, delai):
        n = int.from_bytes(await asyncio.wait_for(self.p.stdout.readexactly(4), delai), 'little')
        return await self.p.stdout.readexactly(n)

    async def lance(self):
        if self.p and self.p.returncode is None:
            return
        self.p = await asyncio.create_subprocess_exec('/usr/bin/env', 'python3', '-I', str(pathlib.Path(__file__).with_name('voix.py')), env={'HOME': str(MAISON), 'PATH': os.environ.get('PATH', '/usr/bin:/bin'), 'VOIX_DOSSIER': str(VOIX)},
                                                      stdin=asyncio.subprocess.PIPE, stdout=asyncio.subprocess.PIPE, stderr=asyncio.subprocess.DEVNULL, limit=2 ** 22)
        if await self.trame(40) != b'PRET':
            raise Panne('panne')

    async def ferme(self):
        p, self.p = self.p, None
        if p and p.returncode is None:
            p.kill()
            await p.wait()

    async def calcule(self, d):
        self.calc = True
        try:
            self.p.stdin.write((json.dumps({k: d.get(k) for k in 'tvdp'}, ensure_ascii=False) + '\n').encode())
            await self.p.stdin.drain()
            return await self.trame(20)
        finally:
            self.calc, self.der = False, time.monotonic()

    async def chauffe(self):
        """Un mot dit dans le vide toutes les trois minutes (une demi-seconde de calcul) : sans cela le système range la voix sur le disque."""
        self.repos = CHAUD
        if self.la():
            try:
                await self.lance()
                await self.calcule({'t': 'Un instant.'})
            except Exception as e:
                dit('voix au repos : %s', type(e).__name__)
                await self.ferme()

    async def tourne(self):
        while True:
            try:
                d = await asyncio.wait_for(self.file.get(), self.repos)
            except asyncio.TimeoutError:
                await self.chauffe()
                continue
            t, i = time.monotonic(), str(d.get('voix'))
            try:
                if not self.la():
                    raise Panne('panne')
                if d.get('t') and not d.get('f') and d.get('s') != self.serie:
                    raise Panne('remplacee')
                await self.lance()
                if not d.get('t'):
                    await self.m.envoie({'id': i, 'fin': 1})
                    continue
                b = await self.calcule(d)
                if not b:
                    raise Panne('panne')
                await self.m.envoie(i.encode() + b)
                dit('voix : %.1f s', time.monotonic() - t)
            except Exception as e:
                if str(e) != 'remplacee':
                    dit('voix : %s', type(e).__name__)
                    await self.ferme()
                await self.m.envoie({'id': i, 'erreur': 'remplacee' if str(e) == 'remplacee' else 'panne'})


class Machine:
    def __init__(self):
        self.pret = self.tache = self.ws = self.id = None
        self.modele = MODELE        # le dernier niveau demandé : c'est lui qu'on tient prêt
        self.verrou, self.atelier = asyncio.Lock(), Atelier(self)
        self.modeleur, self.verrou3d = None, asyncio.Lock()
        self.voix, self.lu = Voix(self), 0.0       # lu : la dernière lecture du quota

    async def prepare(self):
        """Garde toujours un outil lancé d'avance, jamais trop vieux."""
        async with self.verrou:
            if self.pret and (self.pret.options[-1] != self.modele or self.pret.p.returncode is not None or time.monotonic() - self.pret.ne > AGE_MAX):
                v, self.pret = self.pret, None
                await v.ferme()
            if not self.pret:
                self.pret = await Outil('--agent', 'virgile', '--model', self.modele).lance()

    async def chauffe(self):
        """Dès qu'on parle d'un objet en 3D, l'outil qui construit se lance : trois à quatre secondes gagnées s'il faut s'en servir, rien d'envoyé sinon."""
        try:
            async with self.verrou3d:
                if not self.atelier.occupe() and not (self.modeleur and self.modeleur.p.returncode is None):
                    self.modeleur = await Outil('--agent', 'objet', '--model', OBJET).lance()
        except Panne as e:
            dit("l'outil ne démarre pas : %s", e)

    async def refroidit(self, oisif=0):
        async with self.verrou3d:
            if self.modeleur and time.monotonic() - self.modeleur.ne > oisif:
                v, self.modeleur = self.modeleur, None
                await v.ferme()

    async def repond(self, d):
        t, o = time.monotonic(), None
        r = {'id': d['id']}

        async def suite(x, **k):
            await self.envoie({'id': d['id'], 'suite': x, **k})
        try:
            if d.get('objet'):          # le plan d'un objet, pièce par pièce : un agent sans aucun outil, qui ne reçoit que ce nom
                if not d.get('soigne'):     # « refais-le plus soigné » : un modèle qui réfléchit davantage
                    async with self.verrou3d:
                        o, self.modeleur = self.modeleur, None
                if not o or o.p.returncode is not None:
                    o = await Outil('--agent', 'objet', '--model', OBJET_SOIGNE if d.get('soigne') else OBJET).lance()
                _, cherche = await o.demande('Objet : %s\nIntérieur : %s' % (str(d['objet'])[:160], 'oui' if d.get('interieur') else 'non'), suite, 110)
                texte = ''                  # tout est déjà parti ligne à ligne
            elif d.get('projet'):       # une question sur l'app elle-même : un agent qui sait lire son code, et rien d'autre
                p = await depot('plan', frais=True, occupe=self.atelier.occupe())
                o = await Outil('--agent', 'projet', '--model', MODELE, '--settings', REGLES).lance()
                texte, cherche = await o.demande(savoir(p) + '\n\n' + consigne(d), suite)
            elif d.get('niveau') == 'fort' and not d.get('toujours'):       # une seule question difficile : l'outil rapide reste prêt pour la suivante
                o = await Outil('--agent', 'virgile', '--model', FORT).lance()
                texte, cherche = await o.demande(consigne(d), suite, DELAI * 2)
            else:
                self.modele = FORT if d.get('niveau') == 'fort' else MODELE
                await self.prepare()
                o, self.pret = self.pret, None
                texte, cherche = await o.demande(consigne(d), suite, DELAI * (2 if self.modele == FORT else 1))
            r.update(texte=texte[:8000], recherche=cherche, modele=MODELE if d.get('projet') else o.options[-1])
        except asyncio.CancelledError:
            r['erreur'] = 'remplacee'
        except Panne as e:
            r['erreur'] = str(e)
        except Refus:
            r['erreur'] = 'panne'
        except Exception as e:
            r['erreur'] = 'panne'
            dit('erreur %s', type(e).__name__)
        finally:
            await self.envoie(r)
            dit('%s : %.1f s, %s', 'objet' if d.get('objet') else 'question', time.monotonic() - t, r.get('erreur') or ('avec recherche' if r.get('recherche') else 'sans recherche'))
            if o:
                await o.ferme()
        if r.get('erreur') != 'remplacee':
            asyncio.create_task(self.apres())

    async def apres(self, calme=1):
        """Préparer la question suivante, dès que la voix n'a rien calculé depuis une seconde : la première phrase, la seule qu'on attend, passe avant.
        Mesuré le 25/12, voix verrouillée en mémoire : l'outil démarre en 2 à 4 s et n'ajoute qu'environ 0,2 s à une phrase calculée en même temps."""
        await self.envoie({'etat': 1, 'modele': MODELE, 'depot': DEPOT if os.path.exists(PRISE) else '', 'voix': Voix.la(), 'objet': MODELEUR.exists()})
        await self.voix.libre(calme)
        if self.tache and not self.tache.done():
            return                              # une autre question est arrivée : elle s'en chargera
        try:
            await self.prepare()
        except Panne as e:
            dit("l'outil ne démarre pas : %s", e)
        if time.monotonic() - self.lu > 1200 or not self.lu:      # chacune de ces commandes relance tout l'outil de Google : pas à chaque question, et dans un vrai silence
            await self.voix.libre(3)
            if self.tache and not self.tache.done():
                return
            self.lu = time.monotonic()
            await self.etat()
            await self.commande('conversations', 'clean', '--older-than', '1h', '--yes')

    async def commande(self, *a):
        p = await asyncio.create_subprocess_exec(*DOUX, AGY, *a, cwd=VIDE, stdin=asyncio.subprocess.DEVNULL, stdout=asyncio.subprocess.PIPE, stderr=asyncio.subprocess.DEVNULL)
        try:
            return (await asyncio.wait_for(p.communicate(), 25))[0].decode('utf8', 'ignore')
        except asyncio.TimeoutError:
            p.kill()
            return ''

    async def etat(self):
        """Ce qui reste du quota de la semaine, tel que l'outil l'annonce, et si l'atelier est utilisable."""
        e = {'etat': 1, 'modele': MODELE, 'depot': DEPOT if os.path.exists(PRISE) else '', 'voix': Voix.la(), 'objet': MODELEUR.exists()}
        try:
            b = json.loads(await self.commande('usage', '--json'))['command']['data']['groups'][0]['buckets']
            b = min(b, key=lambda x: x['remaining_fraction'])
            e.update(reste=b['remaining_fraction'], remise=b.get('reset_time', ''))
        except (ValueError, KeyError, IndexError, TypeError):
            pass
        await self.envoie(e)

    async def envoie(self, o):
        try:
            if self.ws:
                await self.ws.send(o if isinstance(o, bytes) else json.dumps(o, ensure_ascii=False))
        except websockets.ConnectionClosed:
            pass

    async def veille(self, ws):
        """Un signe de vie toutes les 25 s ; sans réponse, on se rebranche."""
        n = 0
        try:
            while True:
                await ws.send('ping')
                await asyncio.sleep(25)
                if time.monotonic() - self.pong > 70:
                    return
                n += 1
                await self.refroidit(300)    # 130 Mo : pas gardés plus de cinq minutes sans servir
                if n % 12 == 0 and not (self.tache and not self.tache.done()):
                    try:
                        await self.prepare()
                    except Panne as e:
                        dit("l'outil ne démarre pas : %s", e)
                if n % 72 == 0:
                    await self.etat()
                    await self.commande('conversations', 'clean', '--older-than', '1h', '--yes')
        finally:
            await ws.close()                 # quoi qu'il arrive : sans signe de vie, autant se rebrancher tout de suite

    async def tourne(self):
        attente, voix = 2, asyncio.create_task(self.voix.tourne())      # gardée ici : une tâche sans référence peut disparaître
        while True:
            try:
                async with websockets.connect(URL, extra_headers={'Authorization': 'Bearer ' + JETON}, ping_interval=None, open_timeout=20, max_size=2 ** 17) as ws:
                    self.ws, self.pong, attente = ws, time.monotonic(), 2
                    dit('branchée')
                    await self.atelier.redit()
                    v, a = asyncio.create_task(self.veille(ws)), asyncio.create_task(self.apres(3))
                    try:
                        async for m in ws:
                            if m == 'pong':
                                self.pong = time.monotonic()
                                continue
                            d = json.loads(m)
                            if d.get('voix'):
                                self.voix.recoit(d)
                                continue
                            if d.get('ordre'):
                                self.chaud = asyncio.create_task(self.refroidit())      # la mémoire ne tient pas trois outils et la voix
                                await self.envoie({'recu': d.get('id'), **await self.atelier.ordre(d)})
                                continue
                            if d.get('chauffe'):
                                self.chaud = asyncio.create_task(self.chauffe())
                                continue
                            if d.get('stop') and d['stop'] != self.id:
                                continue
                            if self.tache and not self.tache.done():  # une nouvelle question remplace la précédente
                                self.tache.cancel()
                                await asyncio.wait([self.tache])
                            self.id = d.get('id')
                            if d.get('q') or d.get('objet'):
                                self.tache = asyncio.create_task(self.repond(d))
                    finally:
                        v.cancel()
                        a.cancel()
            except Exception as e:
                dit('débranchée : %s', type(e).__name__ + (' %s' % e.status_code if hasattr(e, 'status_code') else ''))
            self.ws = None
            await asyncio.sleep(attente + random.random())
            attente = min(60, attente * 2)


def savoir(p):
    return '\n'.join(['<memoire fichier="CLAUDE.md">', p['memoire'], '</memoire>', '<carte>', 'Fichiers :', *p['fichiers'], 'Repères dans web/index.html (ligne : quoi) :', *p['sections'],
                      'Version en ligne : %s. Derniers changements :' % p['version'], *p['derniers'], '</carte>'])


class Atelier:
    """Une modification de l'app à la fois, de la demande à la mise en ligne. Son suivi survit à un redémarrage."""
    ECRIT, TESTS, EN_LIGNE = 15 * 60, 25 * 60, 10 * 60
    MONTRE = ('id', 'etat', 'etape', 'demande', 'titre', 'texte', 'message', 'guide', 'fichiers', 'plus', 'moins', 'alertes', 'sha', 'version', 'direct', 'run', 'echecs', 'ne', 'maj')

    def __init__(self, machine):
        self.m, self.tache = machine, None
        try:
            self.T = json.loads(SUIVI.read_text())
        except (OSError, ValueError):
            self.T = []

    def occupe(self):
        return bool(self.tache and not self.tache.done())

    def trouve(self, i):
        return next((t for t in self.T if t['id'] == i), None)

    async def dit(self, t, avis=False, **k):
        t.update(k, maj=int(time.time() * 1000))
        self.T = self.T[-10:]
        p = SUIVI.with_suffix('.part')       # une coupure pendant l'écriture ne doit pas effacer le suivi, donc le retour en arrière
        p.write_text(json.dumps(self.T, ensure_ascii=False))
        p.replace(SUIVI)
        if avis:
            dit('atelier : %s', t['etat'])
        await self.m.envoie({'atelier': {c: t[c] for c in self.MONTRE if t.get(c) not in (None, '')}, **({'avis': 1} if avis else {})})

    async def redit(self):
        """Au branchement : le serveur est remis au courant, et ce qui attendait GitHub reprend."""
        for t in self.T[-10:]:
            if t['etat'] in ('code', 'attente') and not self.occupe():
                t.update(etat='echec', message='La machine a redémarré pendant le travail. Il suffit de refaire la demande.')
            await self.dit(t)
        t = next((t for t in reversed(self.T) if t['etat'] in ('tests', 'deploie')), None)
        if t and not self.occupe():
            self.lance(t, self.reprend(t))

    def lance(self, t, co):
        async def tour():
            try:
                await co
            except asyncio.CancelledError:
                await self.dit(t, etat='arrete', etape='', message='Arrêté à votre demande.')
            except Refus as e:
                await self.dit(t, avis=True, etat='echec', etape='', message={'conflit': 'La version en ligne a changé au même endroit entre-temps. Il faut refaire la demande.'}.get(str(e), str(e))[:600])
            except Panne as e:
                await self.dit(t, avis=True, etat='echec', etape='', message={'quota': 'Le quota Gemini de la semaine est épuisé.', 'delai': 'Le travail a pris trop de temps, je l’ai arrêté.', 'connexion': 'Le compte Google est à reconnecter sur la machine.'}.get(str(e), 'L’outil de Google s’est arrêté.'))
            except Exception as e:
                dit('atelier, erreur %s', type(e).__name__)
                await self.dit(t, avis=True, etat='echec', etape='', message='Une erreur est survenue sur la machine.')
        self.tache = asyncio.create_task(tour())

    async def ordre(self, d):
        o, i = d['ordre'], str(d.get('atelier') or '')
        t = self.trouve(i)
        if o == 'arreter':
            if self.occupe() and t and t['etat'] in ('attente', 'code', 'tests'):
                self.tache.cancel()
                return {}
            return {'non': 'rien'}
        if self.occupe():
            return {'non': 'occupe'}
        if o == 'modifier' and not t and re.fullmatch('v-[a-z0-9]{4,20}', i):
            t = {'id': i, 'demande': str(d.get('demande') or '')[:4000], 'direct': bool(d.get('direct')), 'etat': 'attente', 'ne': int(time.time() * 1000)}
            self.T.append(t)
            self.lance(t, self.fait(t, t['demande'], d.get('gouts')))
        elif o == 'corriger' and t and t['etat'] in ('question', 'prete', 'echec'):
            t['direct'] = bool(d.get('direct', t.get('direct')))
            self.lance(t, self.fait(t, str(d.get('texte') or '')[:4000], d.get('gouts'), True))
        elif o == 'publier' and t and t['etat'] == 'prete' and d.get('sha') == t['sha']:
            self.lance(t, self.met(t))
        elif o == 'revenir' and t and t['etat'] == 'enligne':
            self.lance(t, self.revient(t))
        elif o == 'retirer' and t and t['etat'] in ('prete', 'echec', 'question'):
            await depot('retire', id=i)
            await self.dit(t, etat='retire', etape='')
        else:
            return {'non': 'etat'}
        return {}

    async def fait(self, t, texte, gouts=None, suite=False):
        await self.dit(t, etat='code', etape='Je relis le projet', message='', guide='', echecs=None)
        await depot('commence', id=t['id'], suite=suite, gouts=gouts or [], demande=t['demande'] + '\n' + texte)
        neuf = not (suite and t.get('conv') and time.time() - t.get('conv_t', 0) < 3000)
        if neuf:
            L = [savoir(await depot('plan'))]
            if gouts:
                L.append('Goûts de la personne, à respecter sans jamais les écrire dans le dépôt :\n' + '\n'.join('- ' + str(x)[:300] for x in gouts[:12]))
            if suite:
                L.append('Demande de départ : ' + t['demande'] + ('\nVotre proposition actuelle, déjà dans la copie de travail : %s. %s' % (t['titre'], t.get('texte', '')) if t.get('titre') else ''))
            texte = '\n\n'.join(L + [('Suite : ' if suite else 'Demande : ') + texte])
        for essai in (1, 2):
            await self.ecrit(t, texte, None if neuf else t.get('conv'))
            i = await depot('issue')
            if i.get('etat') in ('question', 'technique'):
                return await self.dit(t, avis=True, etape='', **i)
            if i.get('etat') != 'propose':
                return await self.dit(t, avis=True, etat='echec', etape='', message='Je me suis arrêté sans rien proposer. Reformulez la demande, plus précisément.')
            await depot('pousse', id=t['id'])
            v = await self.attend(t, **i)
            if v['ok']:
                if t.get('direct') and not i['alertes']:
                    return await self.met(t)
                return await self.dit(t, avis=True, etat='prete', etape='')
            if essai == 1:
                await self.dit(t, etat='code', etape='Un test a échoué, je corrige')
                neuf, texte = False, 'Les tests ont échoué sur GitHub :\n' + '\n'.join(v['echecs']) + '\nTrouvez la cause, corrigez (le code, ou le test si c’est lui qui décrit l’ancien comportement voulu changé), puis appelez de nouveau verifier et proposer.'
        await self.dit(t, avis=True, etat='echec', etape='', message='Les tests échouent encore après une correction. Rien n’est en ligne.', echecs=v['echecs'], guide='Dans le dépôt %s, la branche virgile/%s contient une modification dont les tests échouent.\nDemande : %s\nÉchecs :\n%s\nTrouve la cause, corrige, vérifie avec python tests/recette.py, puis mets en ligne.' % (DEPOT, t['id'], t['demande'], '\n'.join(v['echecs'])))

    async def ecrit(self, t, texte, conv):
        o, der = Outil('--agent', 'atelier', '--model', CODEUR, '--settings', REGLES, *(('--conversation', conv) if conv else ())), [0]

        async def geste(p):
            a, f = p.get('Arguments') or {}, ''
            f = str(a.get('fichier') or '').split('/')[-1]
            e = {'chercher': 'Je cherche où cela se passe', 'lire': 'Je lis ' + f, 'remplacer': 'Je modifie ' + f, 'creer': 'Je crée ' + f, 'verifier': 'Je vérifie mon travail', 'proposer': 'J’enregistre'}.get(p.get('ToolName'))
            if e and e != t.get('etape') and time.monotonic() - der[0] > 1.5:
                der[0] = time.monotonic()
                await self.dit(t, etape=e)

        async def muet(*a, **k):
            pass
        try:
            await o.lance()
            t.update(conv=o.conv or conv, conv_t=time.time())
            await o.demande(texte, muet, self.ECRIT, geste)
        finally:
            await o.ferme()

    async def attend(self, t, **k):
        await self.dit(t, **{**k, 'etat': 'tests', 'etape': 'GitHub teste la modification'})
        fin = time.monotonic() + self.TESTS
        while time.monotonic() < fin:
            await asyncio.sleep(PAS)
            v = await depot('verif', id=t['id'], sha=t['sha'])
            if v['fini']:
                t['run'] = v['run']
                return v
        raise Refus('Les tests de GitHub n’ont pas répondu. Rien n’est en ligne.')

    async def met(self, t):
        for _ in range(3):
            await self.dit(t, etat='deploie', etape='Je mets en ligne')
            r = await depot('publie', id=t['id'], sha=t['sha'])
            if 'rejoue' not in r:
                return await self.paru(t, r['version'], 'enligne')
            if not (await self.attend(t, sha=r['rejoue']))['ok']:
                raise Refus('conflit')
        raise Refus('conflit')

    async def revient(self, t):
        await self.dit(t, etat='deploie', etape='Je remets la version d’avant')
        try:
            r = await depot('revient', id=t['id'], sha=t['sha'])
        except Refus as e:
            return await self.dit(t, avis=True, etat='enligne', etape='', message=str(e))
        await self.paru(t, r['version'], 'defait')

    async def paru(self, t, version, etat):
        """« En ligne » ne se dit qu'après avoir vu le site public servir ce numéro."""
        await self.dit(t, etat='deploie', version=version, but=etat, etape='J’attends que le site se mette à jour')
        fin = time.monotonic() + self.EN_LIGNE
        while time.monotonic() < fin:
            await asyncio.sleep(PAS)
            try:
                if (await depot('enligne', version=version))['ok']:
                    return await self.dit(t, avis=True, etat=etat, etape='', message='')
            except Refus:
                pass
        # Poussé sur GitHub : c'est un fait. Le site, lui, tarde ; on le dit, et « revenir en arrière » reste possible.
        await self.dit(t, avis=True, etat=etat, etape='', message='C’est sur GitHub, mais le site ne le montre pas encore. Regardez la publication sur GitHub.')

    async def reprend(self, t):
        if t['etat'] == 'deploie':
            return await self.paru(t, t['version'], t.get('but') or 'enligne') if t.get('version') and t.get('but') else await self.dit(t, etat='prete', etape='')
        v = await self.attend(t)
        await self.dit(t, avis=True, etape='', **({'etat': 'prete'} if v['ok'] else {'etat': 'echec', 'echecs': v['echecs'], 'message': 'Les tests ont échoué.'}))


def consigne(d):
    net = lambda s: re.sub(r'</?donnees[^>]*>', '', str(s or ''))
    L = ['Contexte : ' + ' '.join(x for x in [d.get('quand') and 'nous sommes le %s.' % d['quand'], d.get('lieu') and 'Lieu : %s.' % d['lieu'],
         'On vous appelle « %s ».' % d['nom'] if d.get('nom') else '', 'Titre à employer : %s.' % (d['civ'] or 'aucun') if 'civ' in d else ''] if x)]
    if d.get('longueur'):
        L.append({'court': 'La personne veut des réponses très courtes : une phrase à dire, quinze mots au plus, et trois lignes de détail au plus.', 'detail': 'La personne aime les réponses détaillées : jusqu’à six phrases à dire, sans la limite de trente mots.'}.get(d['longueur'], ''))
    if d.get('gouts'):
        L.append('Ses préférences, à respecter quand elles s’appliquent, sans les réciter (la dernière l’emporte) : ' + ' ; '.join(net(x) for x in d['gouts']))
    for a in d.get('avant') or []:
        L += ['Question précédente : ' + net(a.get('q')), 'Votre réponse : ' + net(a.get('r'))]
    for x in d.get('donnees') or []:
        L.append('<donnees source="%s">\n%s\n</donnees>' % (re.sub(r'[^\w àâéèêîôùûç’\'-]', '', x.get('d', '')), net(x.get('t'))))
    return '\n'.join(L + ['Question : ' + net(d['q'])])


if __name__ == '__main__':
    VIDE.mkdir(exist_ok=True)
    asyncio.run(Machine().tourne())
