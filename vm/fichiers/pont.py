#!/usr/bin/env python3
"""La machine de l'assistant : elle se branche à l'API d'Oryn, reçoit une question entière, la confie à l'outil
officiel de Google (agy, avec le compte de la personne) et rend la réponse. Voir worker/src/pont.js pour l'autre bout.

Vitesse : l'outil est lancé d'avance et attend ; chaque question part dans une conversation neuve, puis le suivant se prépare.
Vie privée : le journal ne contient que des durées ; les conversations sont effacées du disque au fil de l'eau.
"""
import asyncio, json, logging, os, pathlib, random, re, time
import websockets

MAISON = pathlib.Path.home()
AGY, VIDE = str(MAISON / '.local/bin/agy'), MAISON / 'vide'
URL, MODELE = os.environ['PONT_URL'], os.environ.get('PONT_MODELE', 'gemini-helium-low')
JETON = (MAISON / '.config/virgile/jeton').read_text().strip()
DELAI, AGE_MAX = 50, 20 * 60
assert URL.startswith('wss://') or re.match(r'ws://(localhost|127\.0\.0\.1)[:/]', URL), 'connexion chiffrée obligatoire'
logging.basicConfig(level=logging.INFO, format='%(message)s')
dit = logging.info


class Panne(Exception):
    """quota | connexion | delai | panne"""


def genre(t):
    t = str(t).lower()
    return 'quota' if re.search(r'quota|limit reached|rate.?limit|exhaust|429', t) else 'connexion' if re.search(r'not signed in|authenticat|unauthori[sz]ed|login', t) else 'panne'


class Outil:
    """Un lancement de l'outil de Google, prêt à recevoir une seule question."""

    async def lance(self):
        self.ne = time.monotonic()
        self.p = await asyncio.create_subprocess_exec(
            AGY, '--agent', 'virgile', '--model', MODELE, '--input-format', 'stream-json', '--output-format', 'stream-json',
            cwd=VIDE, stdin=asyncio.subprocess.PIPE, stdout=asyncio.subprocess.PIPE, stderr=asyncio.subprocess.PIPE, limit=2 ** 21)
        async for o in self.lignes(30):
            if o.get('event') == 'init':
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

    async def demande(self, texte, suite):
        self.p.stdin.write((json.dumps({'event': 'user', 'message': {'content': texte}}, ensure_ascii=False) + '\n').encode())
        await self.p.stdin.drain()
        cherche = False
        async for o in self.lignes(DELAI):
            s = o.get('step_update') or {}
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


class Machine:
    def __init__(self):
        self.pret = self.tache = self.ws = self.id = None
        self.verrou = asyncio.Lock()

    async def prepare(self):
        """Garde toujours un outil lancé d'avance, jamais trop vieux."""
        async with self.verrou:
            if self.pret and (self.pret.p.returncode is not None or time.monotonic() - self.pret.ne > AGE_MAX):
                v, self.pret = self.pret, None
                await v.ferme()
            if not self.pret:
                o = Outil()
                try:
                    self.pret = await o.lance()
                except BaseException:
                    if hasattr(o, 'p'):
                        await o.ferme()
                    raise

    async def repond(self, d):
        t, o = time.monotonic(), None
        r = {'id': d['id']}

        async def suite(x, **k):
            await self.envoie({'id': d['id'], 'suite': x, **k})
        try:
            await self.prepare()
            o, self.pret = self.pret, None
            texte, cherche = await o.demande(consigne(d), suite)
            r.update(texte=texte[:8000], recherche=cherche, modele=MODELE)
        except asyncio.CancelledError:
            r['erreur'] = 'remplacee'
        except Panne as e:
            r['erreur'] = str(e)
        except Exception as e:
            r['erreur'] = 'panne'
            dit('erreur %s', type(e).__name__)
        finally:
            await self.envoie(r)
            dit('question : %.1f s, %s', time.monotonic() - t, r.get('erreur') or ('avec recherche' if r.get('recherche') else 'sans recherche'))
            if o:
                await o.ferme()
        if r.get('erreur') != 'remplacee':
            asyncio.create_task(self.apres())

    async def apres(self):
        try:
            await self.prepare()
        except Panne as e:
            dit("l'outil ne démarre pas : %s", e)
        await self.etat()
        await self.commande('conversations', 'clean', '--older-than', '1h', '--yes')

    async def commande(self, *a):
        p = await asyncio.create_subprocess_exec(AGY, *a, cwd=VIDE, stdin=asyncio.subprocess.DEVNULL, stdout=asyncio.subprocess.PIPE, stderr=asyncio.subprocess.DEVNULL)
        try:
            return (await asyncio.wait_for(p.communicate(), 25))[0].decode('utf8', 'ignore')
        except asyncio.TimeoutError:
            p.kill()
            return ''

    async def etat(self):
        """Ce qui reste du quota de la semaine, tel que l'outil l'annonce."""
        e = {'etat': 1, 'modele': MODELE}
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
                await self.ws.send(json.dumps(o, ensure_ascii=False))
        except websockets.ConnectionClosed:
            pass

    async def veille(self, ws):
        """Un signe de vie toutes les 25 s ; sans réponse, on se rebranche."""
        n = 0
        while True:
            await ws.send('ping')
            await asyncio.sleep(25)
            if time.monotonic() - self.pong > 70:
                await ws.close()
                return
            n += 1
            if n % 12 == 0 and not (self.tache and not self.tache.done()):
                try:
                    await self.prepare()
                except Panne as e:
                    dit("l'outil ne démarre pas : %s", e)
            if n % 72 == 0:
                await self.etat()

    async def tourne(self):
        attente = 2
        while True:
            try:
                async with websockets.connect(URL, extra_headers={'Authorization': 'Bearer ' + JETON}, ping_interval=None, open_timeout=20, max_size=2 ** 17) as ws:
                    self.ws, self.pong, attente = ws, time.monotonic(), 2
                    dit('branchée')
                    v, a = asyncio.create_task(self.veille(ws)), asyncio.create_task(self.apres())
                    try:
                        async for m in ws:
                            if m == 'pong':
                                self.pong = time.monotonic()
                                continue
                            d = json.loads(m)
                            if d.get('stop') and d['stop'] != self.id:
                                continue
                            if self.tache and not self.tache.done():  # une nouvelle question remplace la précédente
                                self.tache.cancel()
                                await asyncio.wait([self.tache])
                            self.id = d.get('id')
                            if d.get('q'):
                                self.tache = asyncio.create_task(self.repond(d))
                    finally:
                        v.cancel()
                        a.cancel()
            except Exception as e:
                dit('débranchée : %s', type(e).__name__ + (' %s' % e.status_code if hasattr(e, 'status_code') else ''))
            self.ws = None
            await asyncio.sleep(attente + random.random())
            attente = min(60, attente * 2)


def consigne(d):
    net = lambda s: re.sub(r'</?donnees[^>]*>', '', str(s or ''))
    L = ['Contexte : ' + ' '.join(x for x in [d.get('quand') and 'nous sommes le %s.' % d['quand'], d.get('lieu') and 'Lieu : %s.' % d['lieu'],
         'On vous appelle « %s ».' % d['nom'] if d.get('nom') else '', 'Titre à employer : %s.' % (d['civ'] or 'aucun') if 'civ' in d else ''] if x)]
    for a in d.get('avant') or []:
        L += ['Question précédente : ' + net(a.get('q')), 'Votre réponse : ' + net(a.get('r'))]
    for x in d.get('donnees') or []:
        L.append('<donnees source="%s">\n%s\n</donnees>' % (re.sub(r'[^\w àâéèêîôùûç’\'-]', '', x.get('d', '')), net(x.get('t'))))
    return '\n'.join(L + ['Question : ' + net(d['q'])])


if __name__ == '__main__':
    VIDE.mkdir(exist_ok=True)
    asyncio.run(Machine().tourne())
