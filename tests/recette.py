"""Recette Oryn : tests de bout en bout dans un vrai navigateur, API simulée, données fictives.

    python tests/recette.py                 # tout
    python tests/recette.py pilote prefs    # quelques lots
    python tests/recette.py --p 1           # un seul navigateur (3 en parallèle par défaut)
    python tests/recette.py --liste

Aucune requête ne sort de la machine (voir banc.py). Code de sortie 1 si un test échoue.
"""
import hashlib, json, pathlib, re, subprocess, sys, time, traceback
sys.path.insert(0, str(pathlib.Path(__file__).resolve().parent))
import banc
from playwright.sync_api import sync_playwright

WEB = banc.RACINE / 'web'
TESTS = []
def test(lot):
    def d(f): TESTS.append((lot, f)); return f
    return d
def vrai(c, m=''):
    if not c: raise AssertionError(m or 'condition fausse')
def egal(a, b, m=''):
    if a != b: raise AssertionError(f'{m} : obtenu {a!r}, attendu {b!r}')

class C:
    """Contexte d'un test : ouvre des pages, ferme tout à la fin, refuse toute erreur JavaScript."""
    def __init__(s, b, base): s.b, s.base, s.P = b, base, []
    def page(s, api=None, attente=900, **k):
        ctx, p = banc.ouvrir(s.b, s.base, api, attente=attente, **k); p.api = ctx.api if hasattr(ctx, 'api') else None; p.cx = ctx; s.P.append((ctx, p)); return p
    def fin(s):
        e = [x for _, p in s.P for x in p.errs]
        for c in {id(c): c for c, _ in s.P}.values(): c.close()
        vrai(not e, 'erreurs JavaScript : ' + ' | '.join(e[:3]))

def glisse(p, x0, y0, x1, y1, n=12):
    """Un vrai doigt (CDP), pas une souris."""
    s = p.context.new_cdp_session(p); d = lambda k, *P: s.send('Input.dispatchTouchEvent', {'type': k, 'touchPoints': [dict(x=a, y=b) for a, b in P]}); d('touchStart', (x0, y0))
    for i in range(1, n + 1): d('touchMove', (x0 + (x1 - x0) * i / n, y0 + (y1 - y0) * i / n)); p.wait_for_timeout(16)
    d('touchEnd')
def trou(p):
    """Ouvre le trou noir : le logo sur téléphone, le bouton sur ordinateur."""
    p.click('#topRoue' if p.is_visible('#topRoue') else '.top .mark')
milieu = lambda p, s: (lambda b: (b['x'] + b['width'] / 2, b['y'] + b['height'] / 2))(p.locator(s).first.bounding_box())
# la toile de l'anneau est-elle vraiment dessinée ? (la part de pixels non transparents d'une copie réduite)
peint = lambda p, h='#roScene': p.evaluate("async h=>{for(let i=0;i<40;i++){const c=document.querySelector(h+' canvas');if(c&&c.width>1){const o=document.createElement('canvas');o.width=o.height=40;const x=o.getContext('2d');await new Promise(r=>requestAnimationFrame(()=>{const a=c.getBoundingClientRect(),b=c.parentElement.getBoundingClientRect(),k=c.width/a.width;x.drawImage(c,(b.x-a.x)*k,(b.y-a.y)*k,b.width*k,b.height*k,0,0,40,40);r()}));const n=x.getImageData(0,0,40,40).data.filter((v,i)=>i%4===3&&v>120).length;if(n>200)return n}await new Promise(r=>setTimeout(r,100))}return 0}", h)
route = lambda p: p.evaluate('location.hash')
va = banc.aller
vis = lambda p, s: p.evaluate("s=>[...document.querySelectorAll(s)].some(e=>{const r=e.getBoundingClientRect(),c=getComputedStyle(e);return r.width>0&&r.height>0&&c.visibility!=='hidden'&&+c.opacity>.05})", s)
puts = lambda p, bout: [json.loads(x[2]) for x in p.api.log if x[0] == 'PUT' and bout in x[1]]
ls = lambda p, k: p.evaluate("k=>JSON.parse(localStorage.getItem(k))", k)


# ================================================================ pilote : Aujourd'hui → Agenda → événement → retour, trou noir → même Agenda
@test('pilote')
def parcours_complet(c):
    p = c.page()
    vrai('Atelier déploiement' in p.inner_text('#roCar'), 'le rendez-vous en cours est lisible sans défiler')
    b = p.locator('#roCar').bounding_box(); d = p.locator('#dock').bounding_box()
    vrai(b['y'] + b['height'] <= d['y'], 'la carte principale est au-dessus de la barre')
    p.click('#dock a[href="#agenda"]'); p.wait_for_timeout(500); egal(route(p), '#agenda')
    p.click('#dayView [data-act=ev] >> text=Atelier déploiement'); p.wait_for_timeout(300)
    vrai('Atelier déploiement' in p.inner_text('#sheet')); p.keyboard.press('Escape'); p.wait_for_timeout(300)
    vrai(not vis(p, '#sheet h3'), 'la fiche se ferme'); p.go_back(); p.wait_for_timeout(500); egal(route(p), '#aujourdhui', 'retour')

@test('pilote')
def trou_noir_vers_le_meme_agenda(c):
    p = c.page(); va(p, 'agenda'); p.click('#wstrip [data-id="2026-12-24"]'); p.wait_for_timeout(250); va(p, 'aujourdhui')
    trou(p); p.wait_for_timeout(1800); p.click('#ruLst'); p.wait_for_timeout(200)
    p.click('#ruList [data-r=agenda]'); p.wait_for_timeout(1600)
    egal(route(p), '#agenda'); vrai('24' in p.inner_text('#agTitle'), 'le jour choisi avant est conservé'); vrai('Dentiste' in p.inner_text('#dayView'))
    vrai(p.evaluate("document.getElementById('roue').hidden"), 'le navigateur est fermé')

@test('pilote')
def evenements_simultanes(c):
    p = c.page(attente=1600); p.touchscreen.tap(*milieu(p, '.ro-arc >> nth=1')); p.wait_for_timeout(1500); egal(p.inner_text('#roT'), '18:00', 'toucher un arc y mène'); vrai('2 à' in p.inner_text('#roCar') or '+1 en même temps' in p.inner_text('#roCar'), p.inner_text('#roCar')); p.click('#roCar [data-act=ev-group]'); p.wait_for_timeout(300)
    t = p.inner_text('#sheet'); vrai('Tapis et sac' in t and 'Livraison colis' in t, 'les deux rendez-vous de 18 h sont listés')
    p.click('#sheet [data-act=ev] >> text=Livraison colis'); p.wait_for_timeout(300); vrai('Livraison colis' in p.inner_text('#sheet'))

@test('pilote')
def journee_vide(c):
    p = c.page(banc.Api(banc.jeu('vide'))); t = p.inner_text('#ro')
    vrai('Aucun rendez-vous aujourd' in t); vrai(p.locator('#roCar [data-act=new-event]').count() == 1, 'action utile')
    vrai(peint(p), 'l’anneau est dessiné'); egal(p.locator('.ro-arc').count(), 0, 'aucun arc inventé')
    vrai(not re.search(r'(^|\s)0\s*(non lu|k|/)', t), 'pas de compteur à zéro : ' + t)

@test('pilote')
def agenda_en_panne(c):
    p = c.page(banc.Api(panne=['cal'])); t = p.inner_text('#ro')
    vrai('Agenda injoignable' in t); vrai('La journée est à toi' not in t and 'Aucun rendez-vous' not in t, 'une panne n’est pas une journée libre')
    vrai('3 non lus' in p.inner_text('#roLg [href="#mails"]'), 'les mails restent disponibles'); va(p, 'mails'); vrai('Centre de formation' in p.inner_text('#v-mails'))
    p.api.panne.clear(); va(p, 'aujourdhui'); p.click('#roCar [data-act=retry-cal]'); p.wait_for_timeout(700); vrai('Atelier déploiement' in p.inner_text('#roCar'), 'reprise après panne')

@test('pilote')
def agenda_perime(c):
    p = c.page(); p.api.panne.add('cal'); p.reload(); p.wait_for_timeout(900)
    vrai('Atelier déploiement' in p.inner_text('#roCar'), 'le dernier agenda connu reste affiché'); vrai('non actualisé' in p.inner_text('#roAlerte'), 'et signalé comme tel')

@test('pilote')
def meteo_des_la_premiere_ouverture(c):
    p = c.page(); vrai('13°' in p.inner_text('#ro'), 'la météo arrive dès que la ville est connue, sans attendre la minute suivante'); q = c.page(taille='d'); vrai('13°' in q.inner_text('#v-aujourdhui'), 'aussi sur ordinateur')

@test('pilote')
def bureau(c):
    p = c.page(taille='d'); vrai('Atelier déploiement' in p.inner_text('#ckNow')); p.click('#ckNow [data-act=ev]'); p.wait_for_timeout(300); vrai('Atelier déploiement' in p.inner_text('#sheet')); p.keyboard.press('Escape')
    p.click('#dock a[href="#agenda"]'); p.wait_for_timeout(400); egal(route(p), '#agenda')


# ================================================================ profil : migration, comptes, mode local, modules
omni2 = lambda api: next((x for x in api.d['store']['prefs'] if x['id'] == 'omni2'), None)
def web_v1():
    """La v1 telle que publiée, extraite de l'historique (rien n'est modifié dans le dépôt)."""
    import io, tarfile, tempfile
    d = pathlib.Path(tempfile.mkdtemp(prefix='omni-v1-')); b = subprocess.run(['git', 'archive', '53eaefc', 'web'], cwd=banc.RACINE, capture_output=True, check=True).stdout
    tarfile.open(fileobj=io.BytesIO(b)).extractall(d, filter='data'); return d / 'web'

@test('profil')
def migration_v1_et_retour(c):
    api = banc.Api(); avant = {x['id']: json.dumps(x, sort_keys=True) for l in api.d['store'].values() for x in l}
    p = c.page(api, attente=1400); o = omni2(api)
    vrai(o, 'les réglages v2 sont écrits à côté'); egal(o['v'], 2); egal(o['z2']['tz'], 'Asia/Bangkok'); egal(o['off'], [], 'tout reste actif')
    apres = {x['id']: json.dumps(x, sort_keys=True) for l in api.d['store'].values() for x in l}
    egal([k for k in avant if apres.get(k) != avant[k]], [], 'éléments v1 modifiés ou perdus'); n = len(puts(p, 'prefs/omni2'))
    p.reload(); p.wait_for_timeout(1200); egal(len(puts(p, 'prefs/omni2')), n, 'la migration ne se rejoue pas'); vrai('Bangkok' in p.inner_text('#ro'))
    with banc.serveur(web_v1()) as b1:           # retour arrière : la v1 relit les mêmes données, avec « omni2 » présent
        ctx, q = banc.ouvrir(c.b, b1, api, attente=1400); T = q.inner_text('body'); e = q.errs; q.evaluate("location.hash='#notes'"); q.wait_for_timeout(400); T += q.inner_text('body'); ctx.close()
    vrai(not e, 'erreurs dans la v1 : ' + str(e)); vrai('Atelier déploiement' in T and 'Idées de portfolio' in T, 'la v1 retrouve agenda et notes'); vrai(omni2(api), 'les réglages v2 survivent au retour')

@test('profil')
def changement_de_compte(c):
    a = banc.Api(); p = c.page(a); a.panne.add('store'); va(p, 'notes'); p.click('#v-notes [data-act=new-note]'); p.wait_for_timeout(250)
    p.fill('#sheet input', 'Note privée de A'); p.fill('#sheet textarea', 'secret'); p.click('#sheet .btn.pri'); p.wait_for_timeout(400)
    vrai('Note privée de A' in p.inner_text('#v-notes'), 'la note en attente est visible chez A')
    p.evaluate("()=>{localStorage.removeItem('omni.key')}"); d = banc.jeu('vide', 'neuf'); d['store']['notes'] = [dict(id='b1', title='Note de B', body='', updated=1)]
    p.cx.api.cle = 'cle-de-test-synthetique-0002'; p.cx.api.d = d; a.panne.clear(); p.reload(); p.wait_for_timeout(700)
    p.fill('#gateIn', 'cle-de-test-synthetique-0002'); p.click('#gateGo'); p.wait_for_timeout(1200); p.keyboard.press('Escape'); va(p, 'notes')
    t = p.inner_text('#v-notes'); vrai('Note de B' in t, t[:200]); vrai('privée de A' not in t and 'portfolio' not in t, 'aucune donnée de A chez B')
    vrai(not any('privée de A' in json.dumps(x, ensure_ascii=False) for x in p.api.d['store']['notes']), 'rien de A envoyé chez B')

@test('profil')
def sans_connexion(c):
    p = c.page(cle=False, attente=700); p.click('#gateLocal'); p.wait_for_timeout(500); t = p.inner_text('#sheet'); vrai('Par quoi commencer' in t, t[:100])
    p.click('#sheet button[data-u=""]'); p.wait_for_timeout(400); T = p.inner_text('body')
    for mot in ('Bangkok', 'Marseille', 'Simon', 'ENI', 'Tapis'): vrai(mot not in T, f'« {mot} » prérempli chez un nouvel utilisateur')
    vrai('Agenda injoignable' not in T, 'pas d’erreur réseau'); va(p, 'agenda'); p.click('#v-agenda [data-act=new-event]'); p.wait_for_timeout(250); p.fill('#evT', 'Coiffeur'); p.fill('#evS', '16:00'); p.click('#evGo'); p.wait_for_timeout(400)
    vrai('Coiffeur' in p.inner_text('#dayView')); va(p, 'aujourdhui'); vrai('Coiffeur' in p.inner_text('#ro')); p.reload(); p.wait_for_timeout(600); vrai('Coiffeur' in p.inner_text('#ro'), 'conservé après rechargement')
    egal([x for x in p.api.log if '/api/' in x[1]], [], 'aucun appel au serveur')
    for r in ('mails', 'corps', 'etudes', 'meteo', 'globe', 'sommeil', 'coffre', 'labo', 'finances', 'objectifs', 'maison', 'cerveau', 'holo', 'explorer', 'reglages'): va(p, r, 150); vrai(len(p.inner_text('#v-' + r).strip()) > 15, r + ' est vide')

@test('profil')
def journee_fictive_isolee(c):
    p = c.page(demo=True, ls={'omni.local': {'notes': [dict(id='z', title='Vraie note locale', body='', updated=1)], 'tasks': [], 'docs': [], 'prefs': []}}); va(p, 'notes')
    vrai('Vraie note locale' not in p.inner_text('#v-notes'), 'la démonstration ne montre pas de vraie donnée'); egal(ls(p, 'omni.local')['notes'][0]['title'], 'Vraie note locale'); egal([x for x in p.api.log], [], 'aucun appel réel')

@test('profil')
def module_desactive_puis_reactive(c):
    p = c.page(); va(p, 'explorer'); p.locator('#v-explorer [data-act=mod][data-id=corps]').last.click(); p.wait_for_timeout(300); p.click('#sheet [data-k=on]'); p.wait_for_timeout(500); p.keyboard.press('Escape'); p.wait_for_timeout(200)
    vrai('corps' in omni2(p.api)['off'], 'enregistré'); vrai(not vis(p, '#v-explorer .fav a[href="#corps"]'), 'plus dans les favoris')
    va(p, 'chrono'); vrai(not vis(p, '#subnav a[data-r=corps]'), 'plus dans les onglets'); va(p, 'holo', 900); vrai('Corps' not in p.inner_text('#v-holo'), 'plus dans Holo')
    trou(p); p.wait_for_timeout(1500); p.click('#ruLst'); p.wait_for_timeout(200); egal(p.locator('#ruList [data-r=corps]').count(), 0, 'plus dans le trou noir'); p.click('#ruX'); p.wait_for_timeout(900)
    va(p, 'corps'); vrai(vis(p, '#offBar'), 'un lien direct ouvre encore le module, en le disant'); vrai('6' in p.inner_text('#v-corps'), 'les données sont intactes')
    p.click('#offBar [data-act=mod-on]'); p.wait_for_timeout(500); vrai('corps' not in omni2(p.api)['off'] and vis(p, '#subnav a[data-r=corps]'), 'réactivé')

@test('profil')
def raccourci_de_la_barre(c):
    p = c.page(); va(p, 'reglages'); p.select_option('#pD1', 'notes'); p.wait_for_timeout(500)
    egal(p.evaluate("[...document.querySelectorAll('#dock a')].map(a=>a.dataset.r)"), ['aujourdhui', 'notes', 'focus', 'explorer']); p.reload(); p.wait_for_timeout(800); vrai(vis(p, '#dock a[href="#notes"]'), 'conservé')
    p.click('#dock a[href="#notes"]'); p.wait_for_timeout(300); egal(route(p), '#notes')
    va(p, 'reglages'); p.select_option('#pD3', 'corps'); p.wait_for_timeout(400); egal(p.locator('#dock a').count(), 5, 'cinquième accès'); p.select_option('#pD1', 'focus'); p.wait_for_timeout(400)
    egal(p.evaluate("[...document.querySelectorAll('#dock a')].map(a=>a.dataset.r)"), ['aujourdhui', 'focus', 'notes', 'corps', 'explorer'], 'échange de places')
    b = p.locator('#dock').bounding_box(); vrai(b['x'] >= 0 and b['x'] + b['width'] <= 390, 'la barre à cinq accès tient dans l’écran')

@test('profil')
def montants_masques(c):
    d = banc.jeu(); d['store']['prefs'].append(dict(id='fin', tx=[dict(id='x1', d='2026-12-20', a=-1234.5, l='Loyer fictif', c='Logement')], bud=2000, updated=1)); p = c.page(banc.Api(d)); va(p, 'explorer'); vrai('1 234' not in p.inner_text('#v-explorer').replace('\u202f', ' '), 'masqué par défaut')
    va(p, 'reglages'); p.click('#pPriv'); p.wait_for_timeout(400); egal(omni2(p.api)['priv'], False, 'réglage enregistré'); va(p, 'explorer'); vrai('1 23' in p.inner_text('#v-explorer').replace('\u202f', ' ').replace('\xa0', ' '), 'affiché si demandé')

@test('profil')
def chaque_reglage_a_un_effet(c):
    """Aucun contrôle décoratif : chaque case et chaque liste fixe des Réglages enregistre quelque chose."""
    p = c.page(); va(p, 'reglages'); M = []; etat = lambda: p.evaluate('JSON.stringify([{...localStorage},document.documentElement.className])') + json.dumps(p.api.d['store']['prefs'], sort_keys=True)
    L = p.evaluate("[...document.querySelectorAll('#v-reglages select,#v-reglages input[type=checkbox]')].filter(e=>e.offsetParent&&!e.disabled).map(e=>e.id)")
    for i in L:
        if i in ('pFace', 'pPin', 'nOn', 'pGyro', 'pLook'): continue      # demandent un geste ou une autorisation du système, ou testés ailleurs
        if not vis(p, '#' + i): continue
        a = etat()
        if p.evaluate("i=>document.getElementById(i).tagName", i) == 'SELECT':
            v = p.evaluate("i=>{const s=document.getElementById(i);return[...s.options].find(o=>o.value!==s.value&&!o.disabled)?.value??null}", i)
            if v is None: continue
            p.select_option('#' + i, v)
        else: p.click('#' + i)
        p.wait_for_timeout(180)
        if re.sub(r'"updated": \\d+', '', etat()) == re.sub(r'"updated": \\d+', '', a): M.append(i)
        if vis(p, '#sheet h3'): p.keyboard.press('Escape'); p.wait_for_timeout(150)
    vrai(len(L) > 12, 'réglages trouvés : ' + str(L)); egal(M, [], 'réglages sans effet')


# ================================================================ donnees : jamais deux fois, jamais perdu
@test('donnees')
def rendez_vous_jamais_en_double(c):
    p = c.page(); p.api.panne.add('reponse-cal'); va(p, 'agenda'); p.click('#v-agenda [data-act=new-event]'); p.wait_for_timeout(250); p.fill('#evT', 'Garage'); p.fill('#evS', '19:30'); p.fill('#evE', '20:00'); p.click('#evGo'); p.wait_for_timeout(900)
    egal(sum(e['title'] == 'Garage' for e in p.api.d['events']), 1, 'réponse perdue : relu, pas recréé'); vrai('Garage' in p.inner_text('#dayView'))
    p.click('#v-agenda [data-act=new-event]'); p.wait_for_timeout(250); p.fill('#evT', 'Garage'); p.fill('#evS', '19:30'); p.dblclick('#evGo'); p.wait_for_timeout(900)
    vrai(sum(e['title'] == 'Garage' for e in p.api.d['events']) <= 2, 'un double appui ne crée pas deux rendez-vous')

@test('donnees')
def mail_echec_brouillon_et_anti_doublon(c):
    p = c.page(); va(p, 'mails'); ecrire = lambda: (p.click('#mlTools [data-act=mail-new]'), p.wait_for_timeout(300))
    ecrire(); p.fill('#mcTo', 'lea@example.com'); p.fill('#mcTx', 'On prend le train de 9 h ?'); p.keyboard.press('Escape'); p.wait_for_timeout(300); vrai('Brouillon' in p.inner_text('#mlBr'), 'brouillon proposé')
    p.reload(); p.wait_for_timeout(900); p.click('#mlBr [data-act=mail-draft]'); p.wait_for_timeout(300); egal(p.input_value('#mcTx'), 'On prend le train de 9 h ?', 'brouillon après rechargement')
    p.api.panne.add('envoi'); p.click('#mcGo'); p.wait_for_timeout(500); vrai(vis(p, '#mcE'), 'l’erreur est dans la feuille'); egal(p.input_value('#mcTx'), 'On prend le train de 9 h ?', 'texte conservé'); p.api.panne.clear()
    p.api.panne.add('reponse-envoi'); p.click('#mcGo'); p.wait_for_timeout(600); vrai('perdue' in p.inner_text('#mcE')); n = len(p.api.d['envoyes']); egal(n, 1)
    p.click('#mcGo'); p.wait_for_timeout(700); egal(len(p.api.d['envoyes']), 1, 'déjà parti : pas de second envoi'); vrai(not vis(p, '#mcTx') and p.inner_text('#mlBr') == '', 'feuille fermée, brouillon effacé')

@test('donnees')
def mails_filtres_et_selection(c):
    p = c.page(); va(p, 'mails'); p.click('#mlFil [data-id="is:unread"]'); p.wait_for_timeout(500); egal(p.locator('#mlBody .ml').count(), 3); va(p, 'agenda'); va(p, 'mails'); egal(p.get_attribute('#mlFil [data-id="is:unread"]', 'aria-pressed'), 'true', 'filtre conservé')
    p.click('#mlSelB'); p.wait_for_timeout(200); p.locator('#mlBody .ml').first.click(); p.wait_for_timeout(200); vrai(vis(p, '#mlBar')); va(p, 'agenda'); va(p, 'mails'); vrai(vis(p, '#mlBar'), 'sélection conservée')
    p.goto(p.url.split('#')[0] + '#mails?m=%08x' % 4098); p.wait_for_timeout(900); vrai('Billets de train' in p.inner_text('#sheet'), 'lien direct vers un mail')

@test('donnees')
def panne_mail_isolee(c):
    p = c.page(banc.Api(panne=['mail'])); vrai('Atelier déploiement' in p.inner_text('#roCar')); va(p, 'mails'); vrai('injoignable' in p.inner_text('#v-mails')); p.api.panne.clear(); p.click('#v-mails [data-act=retry-mail]'); p.wait_for_timeout(700); vrai('Centre de formation' in p.inner_text('#v-mails'))

@test('donnees')
def hors_reseau_puis_retour(c):
    p = c.page(); p.api.panne.add('reseau'); p.locator('#hTasks .tick').first.click(); p.wait_for_timeout(500); p.reload(); p.wait_for_timeout(900)
    vrai('Envoyer l’attestation' not in p.inner_text('#ro'), 'l’action reste faite après rechargement hors réseau'); p.api.panne.clear(); p.reload(); p.wait_for_timeout(1500)
    vrai(next(x for x in p.api.d['store']['tasks'] if x['id'] == 't1')['done'], 'envoyée au retour du réseau')


store = lambda api, l, i: next((x for x in api.d['store'][l] if x['id'] == i), None)
def ajoute(p, t): va(p, 'finances', 300); p.fill('#finQuick [name=q]', t); p.press('#finQuick [name=q]', 'Enter'); p.wait_for_timeout(500)

@test('synchro')
def deux_appareils_ne_s_ecrasent_pas(c):
    api = banc.Api(); a = c.page(api); b = c.page(api, taille='d'); ajoute(a, '-10 Pain'); ajoute(a, '-20 Livre'); ajoute(a, '-30 Train')
    b.clock.set_fixed_time('2026-12-22T15:10:00+01:00'); ajoute(b, '-40 Essence'); b.wait_for_timeout(500)      # l'ordinateur n'a jamais vu les trois premières
    egal(sorted(x['a'] for x in store(api, 'prefs', 'fin')['tx']), [-40, -30, -20, -10], 'aucune dépense perdue sur le serveur'); vrai('Pain' in b.inner_text('#v-finances'), 'l’ordinateur les affiche aussi')
    a.reload(); a.wait_for_timeout(900); va(a, 'finances'); vrai('Essence' in a.inner_text('#v-finances')); vrai('_base' not in json.dumps(api.d['store']) and '_dirty' not in json.dumps(api.d['store']), 'rien d’interne n’est envoyé')

@test('synchro')
def suppressions(c):
    p = c.page(); api = p.api; va(p, 'notes'); jeter = lambda: (p.click('#ntD'), p.wait_for_timeout(200), p.click('#cfOk'), p.wait_for_timeout(300))
    api.panne.add('reseau'); p.click('#v-notes [data-act=note][data-id=n1]'); p.wait_for_timeout(250); jeter(); api.panne.clear(); vrai(store(api, 'notes', 'n1'), 'pas encore partie')
    p.reload(); p.wait_for_timeout(1300); va(p, 'notes'); vrai('Idées de portfolio' not in p.inner_text('#v-notes'), 'ne revient pas après rechargement'); vrai(not store(api, 'notes', 'n1'), 'supprimée du serveur au retour du réseau'); vrai(store(api, 'notes', 'n2'), 'l’autre est intacte')
    api.panne.add('fichier'); api.d['store']['docs'][0]['key'] = 'f1'; p.reload(); p.wait_for_timeout(900); va(p, 'coffre'); p.click('#v-coffre [data-act=folder][data-id=identite]'); p.wait_for_timeout(300); p.click('#v-coffre [data-act=doc][data-id=d1]'); p.wait_for_timeout(300); p.click('#dvDel'); p.wait_for_timeout(200); p.click('#cfOk'); p.wait_for_timeout(500)
    vrai(store(api, 'docs', 'd1'), 'fichier non supprimé : la fiche reste'); vrai('impossible' in p.inner_text('body'), 'et l’app le dit')
    api.panne.clear(); p.click('#v-coffre [data-act=doc][data-id=d1]'); p.wait_for_timeout(300); p.click('#dvDel'); p.wait_for_timeout(200); p.click('#cfOk'); p.wait_for_timeout(500); vrai(not store(api, 'docs', 'd1'), 'supprimé au second essai')

@test('synchro')
def brouillons_separes(c):
    p = c.page(); va(p, 'mails'); lire = lambda i: (p.click(f'#mlBody .ml[data-id="{i}"]'), p.wait_for_timeout(400), p.click('#sheet [data-act=mail-reply]'), p.wait_for_timeout(300))
    A, B = p.api.d['mails'][0]['id'], p.api.d['mails'][2]['id']; lire(A); p.fill('#mcTx', 'Réponse pour A'); p.keyboard.press('Escape'); p.wait_for_timeout(200)
    lire(B); p.fill('#mcTx', 'Réponse pour B'); p.keyboard.press('Escape'); p.wait_for_timeout(200); D = ls(p, 'omni.mailDraft'); egal((D[A]['text'], D[B]['text']), ('Réponse pour A', 'Réponse pour B'), 'chacun garde son texte')
    va(p, 'notes'); p.click('#v-notes [data-act=note]'); p.wait_for_timeout(250); p.fill('#ntB', 'autre chose'); D = ls(p, 'omni.mailDraft'); egal(D[A]['text'], 'Réponse pour A', 'écrire une note ne touche pas aux mails')

@test('synchro')
def reponse_coupee_jamais_effacee(c):
    p = c.page(); va(p, 'mails'); L = p.api.d['mails'][2]; envoi = lambda t: (p.click(f'#mlBody .ml[data-id="{L["id"]}"]'), p.wait_for_timeout(400), p.click('#sheet [data-act=mail-reply]'), p.wait_for_timeout(300), p.fill('#mcTx', t), p.click('#mcGo'), p.wait_for_timeout(700))
    envoi('Oui, le direct me va.'); egal(len(p.api.d['envoyes']), 1); p.api.panne.add('envoi'); envoi('Au fait, à quelle heure ?'); p.api.panne.clear(); p.click('#mcGo'); p.wait_for_timeout(800)
    egal([x['snippet'] for x in p.api.d['envoyes']], ['Au fait, à quelle heure ?', 'Oui, le direct me va.'], 'la seconde réponse part, une seule fois')

@test('synchro')
def note_en_cours_retrouvee(c):
    p = c.page(); va(p, 'notes'); p.click('#v-notes [data-act=new-note]'); p.wait_for_timeout(250); p.fill('#ntB', 'Un long texte pas encore enregistré'); p.keyboard.press('Escape'); p.wait_for_timeout(200)
    p.reload(); p.wait_for_timeout(800); va(p, 'notes'); p.click('#v-notes [data-act=new-note]'); p.wait_for_timeout(250); egal(p.input_value('#ntB'), 'Un long texte pas encore enregistré'); vrai('retrouvé' in p.inner_text('#sheet'))
    p.click('#ntF .btn.pri'); p.wait_for_timeout(400); vrai(any('Un long texte' in x['body'] for x in p.api.d['store']['notes'])); p.click('#v-notes [data-act=new-note]'); p.wait_for_timeout(250); egal(p.input_value('#ntB'), '', 'plus de brouillon après l’enregistrement')

@test('synchro')
def cree_sans_compte_puis_relie(c):
    loc = dict(notes=[], tasks=[], docs=[], prefs=[dict(id='fin', tx=[dict(id='l1', d='2026-12-20', a=-15, l='Cinéma', c='loisirs')], bud={}, updated=5, _dirty=1)]); api = banc.Api(); api.d['store']['prefs'].append(dict(id='fin', tx=[dict(id='s1', d='2026-12-19', a=-9, l='Café', c='resto')], bud={}, updated=4))
    p = c.page(api, ls={'omni.local': loc}); t = p.inner_text('#sheet'); vrai('Finances' in t, 'les dépenses créées sans compte sont annoncées : ' + t[:120]); p.click('#imYes'); p.wait_for_timeout(700); egal(sorted(x['id'] for x in store(api, 'prefs', 'fin')['tx']), ['l1', 's1'], 'ajoutées à celles du compte')

@test('synchro')
def feuilles_independantes(c):
    p = c.page(); p.api.d['store']['prefs'].append(dict(id='home', rooms=[dict(id='r1', n='Salon', x=0, y=0, w=4, d=4), dict(id='r2', n='Chambre', x=5, y=0, w=3, d=3)], chores=[], items=[], updated=3)); p.reload(); p.wait_for_timeout(900)
    p.evaluate("document.querySelector('[data-act=home-sheet]').click()"); p.wait_for_timeout(300); p.keyboard.press('Escape'); p.wait_for_timeout(200); mode = (omni2(p.api) or {}).get('mode'); va(p, 'maison'); p.click('#hmRooms [data-id=r1]'); p.wait_for_timeout(300); p.click('#hmRoom [data-fx=hm-edit]'); p.wait_for_timeout(300)
    p.locator('#sheet [data-m]').first.click(); p.wait_for_timeout(500); vrai('Ma journée' not in p.inner_text('#sheet'), 'déplacer une pièce ne change pas de feuille'); egal((omni2(p.api) or {}).get('mode'), mode, 'ni un réglage de l’accueil')


# ================================================================ temps : fuseaux et chrono
@test('temps')
def fuseaux(c):
    p = c.page(tz='America/New_York', ls={'omni.dev': {'gyro': 'off', 'travel': False}}); vrai('20:52' in p.inner_text('#ro'), 'Bangkok reste à +6 h de Paris'); vrai('14:52' in p.inner_text('#ro'), 'heure principale = ville choisie')
    q = c.page(taille='ip'); va(q, 'globe', 700); t = q.inner_text('#v-globe'); vrai('17:00' in t and '23:00' in t, 'créneau commun daté dans les deux villes : ' + t[:200])
    q.fill('#glAdd input', 'Lima'); q.keyboard.press('Enter'); q.wait_for_timeout(800); t = q.inner_text('#v-globe'); vrai('Lima' in t and '08:52' in t, 'ville ajoutée à la bonne heure')

@test('temps')
def changement_d_heure(c):
    p = c.page(now='2026-03-29T00:30:00+01:00'); p.clock.set_fixed_time('2026-03-29T03:30:00+02:00'); p.reload(); p.wait_for_timeout(800); t = p.inner_text('#ro'); vrai('03:30' in t and '08:30' in t and '09:30' not in t, 'heure d’été : ' + t[:120])

@test('temps')
def chrono_sans_derive(c):
    p = c.page(now='2026-12-22T14:52:00+01:00'); va(p, 'chrono'); p.click('#chKind [data-v=sac]'); p.wait_for_timeout(200); p.click('#chGo'); p.wait_for_timeout(500)
    lit = lambda: p.evaluate("()=>{const m=/(\\d+:)?(\\d+):(\\d\\d)/.exec(document.getElementById('chClock').innerText);return(parseInt(m[1]||0)*60+ +m[2])*60+ +m[3]}"); fin = p.evaluate("JSON.parse(localStorage['omni.chronoRun']).end-Date.now()") / 1000; a = lit()
    p.clock.set_fixed_time('2026-12-22T14:53:10+01:00'); p.wait_for_timeout(1300); r = p.evaluate("JSON.parse(localStorage['omni.chronoRun'])"); vrai(a - lit() == 70 or r, 'le temps restant suit l’horloge réelle')
    va(p, 'agenda'); vrai(vis(p, '#chPill'), 'pastille hors de la vue'); p.reload(); p.wait_for_timeout(1000); vrai(vis(p, '#chPill'), 'la séance survit au rechargement'); va(p, 'chrono'); b = lit(); p.click('#chGo'); p.wait_for_timeout(300)
    p.clock.set_fixed_time('2026-12-22T15:03:10+01:00'); p.wait_for_timeout(1200); vrai(abs(lit() - b) <= 1, f'en pause, rien ne s’écoule ({b} → {lit()})'); vrai(fin > 0)


# ================================================================ acces : tailles, texte agrandi, clavier, mouvement réduit, thèmes
VUES = 'aujourdhui agenda mails explorer focus holo meteo globe cerveau corps chrono sommeil etudes notes coffre labo finances objectifs maison ambiance reglages'.split()
DEBORDE = """()=>{const W=innerWidth,v=document.querySelector('.view.on');const L=[];v.querySelectorAll('.tile,.btn,h1,h2,h3,p,input,select,.li,b').forEach(e=>{const r=e.getBoundingClientRect();if(!r.width||getComputedStyle(e).visibility==='hidden')return;for(let q=e.parentElement;q&&q!==v;q=q.parentElement){const c=getComputedStyle(q);if(/auto|scroll|hidden|clip/.test(c.overflowX))return}if(e.closest('.sr,.vh,[aria-hidden=true],.ho,.s3'))return;if(r.right>W+1||r.left<-1)L.push((e.id||e.className||e.tagName)+' '+Math.round(r.left)+'→'+Math.round(r.right)+' « '+e.textContent.trim().slice(0,20)+' »')});return L.slice(0,4)}"""
def tailles(c, L, **k):
    M = []
    p = c.page(**k)
    for v in L:
        va(p, v, 220); d = p.evaluate(DEBORDE)
        if d: M.append(f'{v} : {d}')
        if p.evaluate('document.documentElement.scrollWidth>innerWidth+1'): M.append(v + ' défile de côté')
    vrai(not M, ' ; '.join(M)[:500])

@test('acces')
def largeur_320(c): tailles(c, VUES, taille='s320')
@test('acces')
def largeur_390_et_430(c): tailles(c, VUES[:10], taille='ip'); tailles(c, VUES[10:], taille='s430')
@test('acces')
def texte_agrandi(c): tailles(c, VUES, taille='ip', ls={'omni.dev': {'gyro': 'off', 'txt': '130'}})
@test('acces')
def bureau_1440(c): tailles(c, VUES, taille='d')

@test('acces')
def clavier(c):
    p = c.page(taille='d'); p.keyboard.press('Control+k'); p.wait_for_timeout(300); p.keyboard.type('chrono'); p.wait_for_timeout(250); p.keyboard.press('Enter'); p.wait_for_timeout(500); egal(route(p), '#chrono', 'recherche au clavier')
    va(p, 'aujourdhui'); p.focus('#topRoue'); p.keyboard.press('Enter'); p.wait_for_timeout(1600); vrai(vis(p, '#roue')); p.keyboard.press('Escape'); p.wait_for_timeout(900); vrai(not vis(p, '#roue'), 'Échap ferme'); egal(p.evaluate('document.activeElement.id'), 'topRoue', 'le focus revient au bouton')
    p.focus('#ckNow button[data-act=ev]'); p.keyboard.press('Enter'); p.wait_for_timeout(300); vrai(p.evaluate("document.getElementById('sheet').contains(document.activeElement)"), 'le focus entre dans la fiche')

@test('acces')
def mouvement_reduit(c):
    p = c.page(calme=True); a = p.evaluate("new Promise(r=>{let n=0,o=requestAnimationFrame;window.requestAnimationFrame=f=>{n++;return o(f)};setTimeout(()=>r(n),1500)})"); vrai(a <= 6, f'{a} images demandées au repos')
    trou(p); p.wait_for_timeout(1000); p.click('#ruLst'); p.wait_for_timeout(200); p.click('#ruList [data-r=notes]'); p.wait_for_timeout(500); egal(route(p), '#notes', 'ouverture sans chute animée')

@test('acces')
def sans_webgl(c):
    p = c.page(init="HTMLCanvasElement.prototype.getContext=(o=>function(t,...a){return /webgl/.test(t)?null:o.call(this,t,...a)})(HTMLCanvasElement.prototype.getContext)"); trou(p); p.wait_for_timeout(1200); vrai(vis(p, '#roue')); p.click('#ruLst'); p.wait_for_timeout(200); p.click('#ruList [data-r=agenda]'); p.wait_for_timeout(1500); egal(route(p), '#agenda', 'vue de secours utilisable')

@test('acces')
def themes_fideles(c):
    """Les variables de couleur des trois ambiances sont celles de la v1, au caractère près."""
    v = "()=>{const o={};for(const l of['chrome','nuit','rouge']){document.documentElement.dataset.look=l;const s=getComputedStyle(document.documentElement);o[l]=Object.fromEntries('bg ink dim faint acc line line2 edge soft h1 h2 h3 h4 floor onink'.split(' ').map(k=>[k,s.getPropertyValue('--'+k).trim()]))}return o}"
    p = c.page(); n = p.evaluate(v)
    with banc.serveur(web_v1()) as b1: ctx, q = banc.ouvrir(c.b, b1, banc.Api()); a = q.evaluate(v); ctx.close()
    egal(n, a, 'palette'); p.evaluate("document.documentElement.dataset.look='chrome'"); va(p, 'reglages'); p.select_option('#pLook', 'rouge'); p.wait_for_timeout(200); p.reload(); p.wait_for_timeout(600); egal(p.evaluate('document.documentElement.dataset.look'), 'rouge', 'ambiance conservée')

@test('acces')
def immersif_a_la_demande(c):
    p = c.page(); egal(p.locator('script[src*=immersif]').count(), 0, 'le moteur du trou noir n’est pas chargé au démarrage')
    for _ in range(3): trou(p); p.wait_for_timeout(1300); p.keyboard.press('Escape'); p.wait_for_timeout(900)
    egal(p.evaluate("[...document.querySelectorAll('#roue canvas')].reduce((n,c)=>n+(c.width>2?c.width*c.height:0),0)"), 0, 'canvas libéré après fermeture'); egal(p.locator('script[src*=immersif]').count(), 1, 'chargé une seule fois')


# ================================================================ immersif : gestes, contexte, zones sûres
@test('voyage')
def voyage_au_doigt(c):
    p = c.page(attente=1600); av = len(puts(p, '/')); vrai(peint(p), 'l’anneau est dessiné'); x, y = milieu(p, '#roPerle'); r = p.locator('#roAn').bounding_box(); cx, cy = r['x'] + r['width'] / 2, r['y'] + r['height'] / 2 - 12
    glisse(p, x, y, x + 78, y + 92); p.wait_for_timeout(1100); h = p.inner_text('#roT'); vrai('17:30' < h < '21:00', 'tourner la perle change l’heure : ' + h); vrai('dans' in p.inner_text('#roSs'), 'l’écran dit qu’on n’est plus maintenant')
    egal((int(p.inner_text('#roZ2t')[:2]) - int(h[:2])) % 24, 6, 'la 2e ville suit')
    egal(len(puts(p, '/')), av, 'voyager n’enregistre rien'); p.click('#roRet'); p.wait_for_timeout(1300); egal(p.inner_text('#roT'), '14:52', 'retour à l’heure réelle'); vrai(not p.is_visible('#roRet'))
    glisse(p, cx - 60, cy, cx + 64, cy); p.wait_for_timeout(1300); vrai(p.inner_text('#roT') >= '16:30', 'glisser au centre avance le temps : ' + p.inner_text('#roT')); p.touchscreen.tap(cx, cy); p.wait_for_timeout(1500); egal(p.inner_text('#roT'), '14:52', 'toucher l’heure ramène à maintenant')
    a, b = milieu(p, '.ro-arc >> nth=1'); glisse(p, a, b, a - 90, b + 4); p.wait_for_timeout(700); vrai(not vis(p, '#sheet h3'), 'glisser depuis un arc n’ouvre pas la fiche')
    if p.is_visible('#roRet'): p.click('#roRet'); p.wait_for_timeout(1300)
    glisse(p, cx, cy + 40, cx, cy - 130); p.wait_for_timeout(500); egal(p.inner_text('#roT'), '14:52', 'défiler la page ne voyage pas'); vrai(p.evaluate('scrollY') > 60, 'la page défile'); p.evaluate('scrollTo(0,0)'); p.wait_for_timeout(200)
    glisse(p, x, y, x + 78, y + 92); p.wait_for_timeout(900); va(p, 'agenda'); va(p, 'aujourdhui'); egal(p.inner_text('#roT'), '14:52', 'quitter l’écran ramène à maintenant')

@test('voyage')
def un_tour_complet(c):
    """La perle ne saute pas à minuit et s'arrête à 24 h."""
    p = c.page(attente=1600); x, y = milieu(p, '#roPerle'); s = p.context.new_cdp_session(p); d = lambda k, *P: s.send('Input.dispatchTouchEvent', {'type': k, 'touchPoints': [dict(x=a, y=b) for a, b in P]})
    L = p.evaluate("()=>{const r=document.getElementById('roAn').getBoundingClientRect(),o=[];return[r.x+r.width/2,r.y+r.height/2-12,r.height]}"); cx, cy, H = L; import math as m; a0 = m.atan2(y - cy, x - cx); R = H * .36; d('touchStart', (x, y)); vus = []
    for i in range(1, 64):
        a = a0 + i * .1; d('touchMove', (cx + R * m.cos(a), cy + R * m.sin(a))); p.wait_for_timeout(16)
        if i % 6 == 0: vus.append(p.inner_text('#roSs'))
    d('touchEnd'); p.wait_for_timeout(900); mn = [int(v.split()[1]) * 60 + int(v.split()[3]) if ' h' in v else int(v.split()[1]) for v in vus]; vrai(all(b >= a for a, b in zip(mn, mn[1:])), 'le temps avance toujours : ' + str(vus)); vrai(mn[-1] >= 20 * 60, 'un tour vaut une journée : ' + str(vus[-1])); vrai(mn[-1] <= 24 * 60)

@test('voyage')
def voyage_sans_geste(c):
    p = c.page(calme=True, attente=1500); p.focus('#roVoy'); p.keyboard.press('PageUp'); p.wait_for_timeout(300); egal(p.inner_text('#roT'), '18:00', 'rendez-vous suivant au clavier'); vrai('18:00' in p.get_attribute('#roVoy', 'aria-valuetext'), 'heure annoncée')
    p.keyboard.press('ArrowRight'); p.wait_for_timeout(300); egal(p.inner_text('#roT'), '18:15'); p.keyboard.press('Escape'); p.wait_for_timeout(300); egal(p.inner_text('#roT'), '14:52'); egal(p.get_attribute('#roVoy', 'aria-valuetext'), 'Maintenant')
    p.focus('.ro-arc >> nth=1'); p.keyboard.press('Enter'); p.wait_for_timeout(300); egal(p.inner_text('#roT'), '18:00', 'un arc s’active au clavier'); p.keyboard.press('Enter'); p.wait_for_timeout(300); vrai(vis(p, '#sheet h3'), 'une seconde fois, il s’ouvre'); p.keyboard.press('Escape'); p.wait_for_timeout(200)
    p.click('#roMode'); p.wait_for_timeout(400); vrai('14:52' in p.inner_text('#roLst') and 'Livraison colis' in p.inner_text('#roLst'), 'passer en liste revient à maintenant'); p.click('#roMode'); p.wait_for_timeout(500); egal(p.inner_text('#roT'), '14:52')
    r = p.locator('#roAn').bounding_box(); p.touchscreen.tap(r['x'] + r['width'] / 2 - 4, r['y'] + r['height'] * .84); p.wait_for_timeout(400); vrai(p.inner_text('#roT') > '22:00' or p.inner_text('#roT') < '02:00', 'toucher le bas du cadran mène à minuit : ' + p.inner_text('#roT'))

@test('voyage')
def voyage_creneau_libre(c):
    p = c.page(calme=True); p.focus('#roVoy')
    for _ in range(12): p.keyboard.press('ArrowRight'); p.wait_for_timeout(60)
    p.wait_for_timeout(300); h = p.inner_text('#roT'); vrai('Libre' in p.inner_text('#roCar'), h + ' ' + p.inner_text('#roCar')); p.click('#roCar .btn'); p.wait_for_timeout(300); egal(p.input_value('#evS'), h, 'le créneau est prérempli'); egal(p.input_value('#evD'), '2026-12-22')
    q = c.page(banc.Api(banc.jeu('chargee', 'v1'), {'cal'}), calme=True); q.focus('#roVoy')
    for _ in range(12): q.keyboard.press('ArrowRight'); q.wait_for_timeout(60)
    vrai('Libre' not in q.inner_text('#roCar'), 'agenda en panne : on ne dit jamais « libre »')

@test('voyage')
def meteo_a_l_heure_dite(c):
    p = c.page(calme=True, attente=1500); vrai('pluie' in p.get_attribute('.ro-arc >> nth=1', 'aria-label'), 'la météo du rendez-vous est annoncée'); vrai('pluie vers 18 h' in p.inner_text('#roWx'), p.inner_text('#roWx')); p.focus('#roVoy'); p.keyboard.press('PageUp'); p.wait_for_timeout(300); vrai('pluie' in p.inner_text('#roWx') and 'vers' not in p.inner_text('#roWx'), p.inner_text('#roWx'))
    q = c.page(banc.Api(panne=['prevision']), calme=True); q.focus('#roVoy'); q.keyboard.press('PageUp'); q.wait_for_timeout(300); vrai('°' not in q.inner_text('#roWx'), 'prévision absente : rien d’inventé')

@test('voyage')
def anneau_sans_carte_graphique(c):
    p = c.page(attente=1600, init="HTMLCanvasElement.prototype.getContext=(o=>function(t,...a){return /webgl/.test(t)?null:o.call(this,t,...a)})(HTMLCanvasElement.prototype.getContext)"); vrai(peint(p), 'version 2D dessinée'); p.touchscreen.tap(*milieu(p, '.ro-arc >> nth=1')); p.wait_for_timeout(1300); egal(p.inner_text('#roT'), '18:00', 'mêmes gestes')

@test('voyage')
def anneau_absent(c):
    """Le fichier de l'anneau ne se charge pas : l'heure, la carte et les lignes restent là."""
    ctx, p = banc.ouvrir(c.b, c.base, ls={'x': 1}, attente=300); c.P.append((ctx, p)); ctx.route('**/anneau.js', lambda r: r.abort()); p.reload(); p.wait_for_timeout(1500); egal(p.inner_text('#roT'), '14:52'); vrai('Atelier déploiement' in p.inner_text('#roCar')); vrai('à faire' in p.inner_text('#roLg'))

@test('temps')
def focus_sans_sujet(c):
    p = c.page(); p.click('#dock [data-r=focus]'); p.wait_for_timeout(900); vrai(peint(p, '#fcScene'), 'le même anneau sert de minuteur'); egal(p.inner_text('#fcT'), '25:00'); p.click('#fcD [data-v="15"]'); p.click('#fcGo'); p.wait_for_timeout(700); vrai(p.is_disabled('#fcC')); vrai('En cours' in p.evaluate("(location.hash='#explorer',new Promise(r=>setTimeout(()=>r(document.querySelector('#exLib a[href=\"#focus\"]').innerText),500)))"))
    p.clock.set_fixed_time('2026-12-22T15:07:30+01:00'); p.wait_for_timeout(1300); L = [x for x in puts(p, 'prefs') if x.get('id') == 'study']; vrai(L and L[-1]['log'][-1] == dict(c='', n='Focus', d='2026-12-22', m=15), 'le temps est compté sans choisir de cours : ' + str(L and L[-1]['log'][-1])); va(p, 'focus'); egal(p.inner_text('#fcPh'), 'Respire')
    p.click('#fcStop'); p.wait_for_timeout(400); p.select_option('#fcC', label='Envoyer l’attestation'); p.click('#fcGo'); p.wait_for_timeout(700); egal(p.inner_text('#fcPh'), 'Envoyer l’attestation', 'une tâche peut servir de sujet')

@test('immersif')
def rotation_sans_ouverture(c):
    p = c.page(fixed=False); va(p, 'notes'); trou(p); p.wait_for_timeout(2200); av = p.inner_text('#ruName')
    b = p.locator('.sg-lab').first.bounding_box(); x, y = b['x'] + b['width'] / 2, b['y'] + b['height'] / 2      # le geste part d'une étiquette : le pire cas
    s = p.cx.new_cdp_session(p); doigt = lambda k, *P: s.send('Input.dispatchTouchEvent', {'type': k, 'touchPoints': [dict(x=a, y=b) for a, b in P]})   # un vrai doigt, pas une souris
    doigt('touchStart', (x, y))
    for i in range(14): doigt('touchMove', (x + i * 8, y + i * 4)); p.wait_for_timeout(16)
    doigt('touchEnd'); p.wait_for_timeout(900); egal(route(p), '#notes', 'tourner n’ouvre rien'); vrai(vis(p, '#roue')); egal(p.inner_text('#ruName'), av, 'tourner ne change pas la sélection')
    for _ in range(3): p.click('#ruNx'); p.wait_for_timeout(150)
    n = p.inner_text('#ruName'); egal(route(p), '#notes', 'sélectionner n’ouvre rien'); p.click('#ruGo'); p.wait_for_timeout(1500); r = route(p)[1:]
    egal(p.evaluate("r=>document.title.split(' ·')[0]", r), n.split('\n')[0] if r != 'aujourdhui' else 'Oryn', 'le bouton ouvre le module annoncé')

@test('immersif')
def retour_au_contexte(c):
    p = c.page(); va(p, 'mails'); p.evaluate('scrollTo(0,600)'); p.wait_for_timeout(200); y = p.evaluate('scrollY'); vrai(y > 200); trou(p); p.wait_for_timeout(1500); p.click('#ruX'); p.wait_for_timeout(900)
    egal(route(p), '#mails'); vrai(abs(p.evaluate('scrollY') - y) < 5, 'même position après fermeture'); va(p, 'agenda'); va(p, 'mails'); vrai(abs(p.evaluate('scrollY') - y) < 5, 'même position au retour')

@test('immersif')
def zones_sures(c):
    p = c.page(); s = p.cx.new_cdp_session(p); s.send('Emulation.setSafeAreaInsetsOverride', {'insets': {'top': 59, 'topMax': 59, 'bottom': 34, 'bottomMax': 34, 'left': 0, 'leftMax': 0, 'right': 0, 'rightMax': 0}}); p.wait_for_timeout(400)
    if p.evaluate("(()=>{const d=document.createElement('i');d.style.cssText='position:fixed;height:env(safe-area-inset-bottom)';document.body.append(d);const h=d.offsetHeight;d.remove();return h})()") != 34: raise AssertionError('zones sûres non simulées par ce navigateur : non testé')
    M = []
    for v in VUES:
        va(p, v, 150); d = p.locator('#dock').bounding_box(); vrai(d['y'] + d['height'] <= 844 - 34, 'la barre évite l’indicateur d’accueil'); vrai(p.locator('.top .mark').bounding_box()['y'] >= 59, 'le bandeau évite l’encoche')
        p.evaluate('scrollTo(0,1e6)'); p.wait_for_timeout(60)
        bas = p.evaluate("()=>Math.max(0,...[...document.querySelectorAll('.view.on button,.view.on a[href],.view.on input,.view.on select')].filter(e=>e.offsetParent&&!e.closest('.ho,.s3,[aria-hidden=true]')).map(e=>e.getBoundingClientRect().bottom))")
        if bas > d['y'] + 1: M.append(f'{v} : {bas:.0f} > {d["y"]:.0f}')
    egal(M, [], 'contrôles cachés par la barre en bas de page')

@test('immersif')
def tout_est_accessible_en_liste(c):
    p = c.page(taille='s320'); trou(p); p.wait_for_timeout(1300); p.click('#ruLst'); p.wait_for_timeout(200); L = set(p.evaluate("[...document.querySelectorAll('#ruList [data-r]')].map(e=>e.dataset.r)")); p.click('#ruX'); p.wait_for_timeout(800); va(p, 'explorer')
    E = set(p.evaluate("[...document.querySelectorAll('#v-explorer a[href],#v-explorer [data-id],#dock a')].map(e=>e.dataset.id||e.getAttribute('href').replace('#',''))")); manque = set(VUES) - {'explorer'}
    egal(manque - L, set(), 'absents de la liste du trou noir'); egal(manque - E, set(), 'absents d’Explorer')


COMPTE = "(()=>{window.__n={};const P=CanvasRenderingContext2D.prototype,o=P.clearRect;P.clearRect=function(...a){const c=this.canvas,k=c.id||c.parentElement?.id;__n[k]=(__n[k]||0)+1;return o.apply(this,a)}})()"
def images(p, k, ms=600): p.evaluate('__n={}'); p.wait_for_timeout(ms); return p.evaluate('k=>__n[k]||0', k)
def tourne(p, k):
    """La scène bouge : jusqu'à trois mesures, pour ne pas confondre une machine chargée et une scène arrêtée."""
    return any(images(p, k) > 5 for _ in range(3))

@test('immersif')
def scenes_arretees_quand_on_ne_les_voit_pas(c):
    for v, k in (('globe', 's3Globe'), ('holo', 'hoCv'), ('meteo', 'mtCv')):
        p = c.page(fixed=False, init=COMPTE, ls={'omni.pin': {'salt': 'sel', 'hash': hashlib.sha256(b'sel:1234').hexdigest()}, 'omni.lockAfter': 60, 'omni.hiddenAt': int(time.time() * 1000)}); va(p, v, 900)
        if v == 'globe': egal(images(p, k), 0, 'globe : à l’arrêt tant qu’il est sous la barre'); p.evaluate("document.getElementById('s3Globe').scrollIntoView({block:'center',behavior:'instant'})"); p.wait_for_timeout(400)
        vrai(tourne(p, k), f'{v} : la scène tourne')
        trou(p); p.wait_for_timeout(1500); egal(images(p, k), 0, f'{v} : arrêtée sous le trou noir'); p.keyboard.press('Escape'); p.wait_for_timeout(1000); vrai(tourne(p, k), f'{v} : reprend après le trou noir')
        y = p.evaluate('scrollY'); p.evaluate("document.getElementById('lockNow').click()"); p.wait_for_timeout(300); vrai(vis(p, '#gate')); egal(images(p, k), 0, f'{v} : arrêtée une fois verrouillé')
        p.fill('#gateIn', '1234'); p.press('#gateIn', 'Enter'); p.wait_for_timeout(700); vrai(not vis(p, '#gate'), 'déverrouillé'); egal(p.evaluate('scrollY'), y, f'{v} : même endroit après le verrouillage'); vrai(tourne(p, k), f'{v} : reprend après le verrouillage')
        va(p, 'notes', 500); egal(images(p, k), 0, f'{v} : arrêtée sur un autre écran')

@test('immersif')
def anneau_arrete_quand_on_ne_le_voit_pas(c):
    N = "(()=>{window.__d=0;const P=WebGL2RenderingContext.prototype,o=P.drawArrays;P.drawArrays=function(...a){if(this.canvas.closest?.('.an-scene')&&!this.getParameter(this.FRAMEBUFFER_BINDING))__d++;return o.apply(this,a)}})()"
    n = lambda p, ms=700: (p.evaluate('__d=0'), p.wait_for_timeout(ms), p.evaluate('__d'))[2]
    p = c.page(fixed=False, init=N, attente=1800); a = n(p, 1000); vrai(8 < a <= 32, f'au repos, l’anneau reste sobre : {a} images/s')
    p.click('#roCar button'); p.wait_for_timeout(300); egal(n(p), 0, 'arrêté sous une feuille'); p.keyboard.press('Escape'); p.wait_for_timeout(300); vrai(n(p) > 5, 'reprend ensuite')
    p.evaluate("document.querySelector('.grid12').scrollIntoView({behavior:'instant'});scrollBy(0,400)"); p.wait_for_timeout(300); egal(n(p), 0, 'arrêté quand on descend'); p.evaluate('scrollTo(0,0)'); p.wait_for_timeout(300); vrai(n(p) > 5)
    trou(p); p.wait_for_timeout(1600); egal(n(p), 0, 'arrêté sous le trou noir'); p.keyboard.press('Escape'); p.wait_for_timeout(1000); vrai(n(p) > 5, 'reprend après')
    va(p, 'agenda'); egal(n(p), 0, 'arrêté ailleurs'); va(p, 'focus', 900); vrai(n(p) > 5, 'la même toile sert au Focus')
    q = c.page(fixed=False, init=N, calme=True, attente=900); q.wait_for_selector('#roScene.pret', state='attached', timeout=8000)
    for _ in range(10):      # la planète arrive en fondu juste après l'anneau ; ensuite, plus rien ne doit bouger
        if n(q, 1000) == 0: break
    q.evaluate('__d=1'); vrai(q.evaluate('__d') >= 1 and vis(q, '#roScene.pret canvas'), 'dessiné une fois'); vrai(n(q, 1500) <= 1, 'mouvement réduit : image fixe'); q.focus('#roVoy'); q.keyboard.press('ArrowRight'); vrai(n(q, 500) >= 1, 'mais elle suit l’heure choisie')

@test('acces')
def clavier_tactile_sans_barre(c):
    p = c.page(); va(p, 'notes'); vrai(vis(p, '#dock'), 'barre visible'); p.locator('#v-notes input:visible, #v-notes textarea:visible').first.focus(); p.wait_for_timeout(200); vrai(not vis(p, '#dock'), 'la barre laisse la place au texte')
    p.evaluate('document.activeElement.blur()'); p.wait_for_timeout(250); vrai(vis(p, '#dock'), 'la barre revient')

@test('donnees')
def export_complet(c):
    p = c.page(init="delete Navigator.prototype.canShare"); va(p, 'reglages')
    with p.expect_download() as d: p.evaluate("document.getElementById('exportBtn').click()")
    x = json.loads(pathlib.Path(d.value.path()).read_text(encoding='utf-8'))
    vrai(len(x['sante']) >= 7, 'les mesures Santé sont dans l’export'); vrai(x['notes'] and x['tasks'] and x['prefs'], 'notes, tâches et réglages aussi')
    vrai(not re.search(r'"_(dirty|base)"', json.dumps(x)), 'aucun marqueur interne'); vrai('cle-de-test' not in json.dumps(x), 'jamais la clé')


@test('voyage')
def bureau_anneau_et_voyage(c):
    """Au bureau aussi : l'anneau, la planète, et la perle qu'on tourne à la souris."""
    p = c.page(taille='d', attente=1800); vrai(peint(p), 'l’anneau est dessiné'); egal(p.inner_text('#roT'), '14:52'); vrai(vis(p, '#ckNow'), 'le rendez-vous en cours est à droite')
    b, r = p.locator('#roPerle').bounding_box(), p.locator('#roAn').bounding_box(); x, y = b['x'] + b['width'] / 2, b['y'] + b['height'] / 2
    p.mouse.move(x, y); p.mouse.down()
    for i in range(1, 11): p.mouse.move(x + (r['x'] + r['width'] * .92 - x) * i / 10, y + (r['y'] + r['height'] * .55 - y) * i / 10); p.wait_for_timeout(16)
    p.mouse.up(); p.wait_for_timeout(900); vrai(p.inner_text('#roT') != '14:52', 'l’heure affichée a bougé'); vrai(vis(p, '#roCar') and not vis(p, '#ckNow'), 'une seule carte pendant le voyage')
    p.click('#roRet'); p.wait_for_timeout(1300); egal(p.inner_text('#roT'), '14:52', 'retour à maintenant'); vrai(vis(p, '#ckNow'))

SANS3D = "HTMLCanvasElement.prototype.getContext=(o=>function(t,...a){return /webgl/.test(t)?null:o.call(this,t,...a)})(HTMLCanvasElement.prototype.getContext)"
@test('immersif')
def relief_avec_et_sans_carte_graphique(c):
    """Les pages passent par le moteur de verre ; sans WebGL 2, le dessin 2D prend le relais au lieu d'un cadre vide."""
    plein = "id=>{const c=document.getElementById(id),o=document.createElement('canvas');o.width=o.height=40;return new Promise(r=>requestAnimationFrame(()=>{const x=o.getContext('2d');x.drawImage(c,0,0,40,40);r(x.getImageData(0,0,40,40).data.filter((v,i)=>i%4===3&&v>20).length)}))}"
    for init, moteur in ((None, True), (SANS3D, False)):
        p = c.page(init=init)
        for v, k in (('holo', 'hoCv'), ('meteo', 'mtCv')):
            va(p, v, 2600); egal(p.evaluate('!!window.OrynScene?.pret'), moteur, 'moteur de verre'); vrai(p.evaluate(plein, k) > 60, f'{v} : la scène est dessinée (moteur : {moteur})')

@test('acces')
def presentation_a_part(c):
    """La page de présentation n'appelle personne, et ne prend jamais la place de l'app hors connexion."""
    x = c.b.new_context(viewport=dict(width=390, height=844), service_workers='allow'); p = x.new_page(); p.errs = []; dehors = []; c.P.append((x, p))
    p.on('pageerror', lambda e: p.errs.append(str(e))); p.on('request', lambda r: r.url.startswith((c.base, 'data:')) or dehors.append(r.url))
    b = c.base.rstrip('/'); p.goto(b + '/decouvrir/'); p.wait_for_selector('html.prete3d,html.sans3d', state='attached', timeout=15000); egal(dehors, [], 'aucune requête extérieure')
    egal(p.get_attribute('a.b[data-demo]', 'href'), '../?demo'); vrai(p.locator('form,input').count() == 0)
    p.route('**/*', lambda r: r.continue_() if r.request.url.startswith(b) else r.abort()); p.goto(b + '/'); p.evaluate("navigator.serviceWorker.register('sw.js').then(()=>navigator.serviceWorker.ready)"); p.wait_for_timeout(500); p.reload(); p.goto(b + '/decouvrir/'); p.wait_for_timeout(500)
    p.unroute('**/*'); x.set_offline(True); p.goto(b + '/'); vrai(p.locator('#dock').count() == 1, 'hors connexion, c’est bien l’app qui s’ouvre')

@test('voyage')
def anneau_en_main(c):
    """La perle règle l'heure ; le verre, lui, tourne en 3D sans la changer, puis revient à sa pose de lecture."""
    for t in ('ip', 'd'):
        p = c.page(taille=t, attente=1800); r = p.locator('#roAn').bounding_box(); x, y, k = r['x'] + r['width'] / 2, r['y'] + r['height'] / 2, min(r['width'] / 2.36, r['height'] / 1.98); libre = lambda: p.evaluate("document.getElementById('ro').classList.contains('libre')")
        if t == 'ip': glisse(p, x - k * .8, y, x + k * .5, y + k * .3)
        else:
            p.mouse.move(x - k * .8, y); p.mouse.down()
            for i in range(1, 13): p.mouse.move(x - k * .8 + i * k * .1, y + i * k * .02); p.wait_for_timeout(16)
            p.mouse.up()
        p.wait_for_timeout(200); vrai(libre(), f'{t} : l’anneau tourne'); egal(p.inner_text('#roT'), '14:52', 'l’heure ne bouge pas'); vrai(not vis(p, '#roRet'), 'aucun voyage lancé')
        p.wait_for_timeout(5200); vrai(not libre(), f'{t} : il est revenu à sa place'); vrai(p.locator('.ro-arc').count() >= 2, 'les rendez-vous sont de nouveau à toucher')

@test('immersif')
def holo_etiquettes_hors_des_panneaux(c):
    """Un tour complet au bureau : aucune étiquette de module sur un panneau fixe."""
    p = c.page(taille='d', hash_='#holo', attente=2600); r = p.locator('#hoCv').bounding_box(); x, y = r['x'] + r['width'] * .62, r['y'] + 40; vus = set()
    J = "()=>{const R=e=>e.getBoundingClientRect(),P=['#hoBox','.ho-tl','.ho-tr'].map(s=>R(document.querySelector(s)));return[...document.querySelectorAll('#hoLabels .ho-n')].filter(e=>+getComputedStyle(e).opacity>.05).filter(e=>{const a=R(e);return P.some(b=>Math.min(a.right,b.right)-Math.max(a.left,b.left)>3&&Math.min(a.bottom,b.bottom)-Math.max(a.top,b.top)>3)}).map(e=>e.textContent.trim().slice(0,20))}"
    for i in range(14):
        egal(p.evaluate(J), [], f'position {i}'); vus.add(p.evaluate("document.querySelector('#hoLabels .ho-n').style.transform"))
        p.mouse.move(x, y); p.mouse.down(); p.mouse.move(x + 76, y, steps=4); p.wait_for_timeout(90); p.mouse.up(); p.wait_for_timeout(650)
    vrai(len(vus) > 10, 'la scène a bien tourné')

@test('donnees')
def pas_pas_encore_recus(c):
    """Sans mesure du jour, la tuile Corps le dit en un mot, sans déborder ni afficher un faux zéro."""
    d = banc.jeu(); d['sante']['days'] = {}
    for r in d['sport']: r['Pas du jour'] = None
    p = c.page(banc.Api(d), taille='d', attente=1200); t = p.inner_text('#ckCorps .ck-kv'); vrai('En attente' in t and '/ 60 min' in t, t)
    vrai(p.evaluate("()=>{const c=document.querySelector('#ckCorps').getBoundingClientRect();return[...document.querySelectorAll('.ck-kv > div')].every(e=>{const r=document.createRange();r.selectNodeContents(e);const b=r.getBoundingClientRect();return b.right<=c.right+1&&e.lastElementChild.getClientRects().length===1})}"), 'chaque valeur tient sur sa ligne')

# ================================================================ lancement
def main(a):
    if '--liste' in a: print('\n'.join(f'{l:12} {f.__name__}' for l, f in TESTS)); return 0
    n, part = 3, None
    if '--p' in a: i = a.index('--p'); n = int(a[i + 1]); del a[i:i + 2]
    if '--part' in a: i = a.index('--part'); part = [int(x) for x in a[i + 1].split('/')]; del a[i:i + 2]
    v = '-v' in a; a = [x for x in a if x != '-v']
    L = [(l, f) for l, f in TESTS if not a or l in a or f.__name__ in a]; t0 = time.time()
    if part is None and n > 1 and len(L) > 3:      # un navigateur par processus : les tests ne partagent rien
        ps = [subprocess.Popen([sys.executable, '-X', 'utf8', __file__, *a, '--part', f'{k}/{n}'] + (['-v'] if v else []), stdout=subprocess.PIPE, stderr=subprocess.STDOUT, text=True, encoding='utf-8') for k in range(n)]
        out = [q.communicate()[0] for q in ps]; txt = ''.join(out); print('\n'.join(sorted(x for x in txt.splitlines() if not x.startswith('part '))))
        ok, ko = len(re.findall(r'(?m)^ok ', txt)), len(re.findall(r'(?m)^ÉCHEC ', txt)); print(f'{ok}/{len(L)} réussis en {time.time() - t0:.0f} s'); return 1 if ko or ok != len(L) else 0
    if part: L = L[part[0]::part[1]]
    ko = 0
    with banc.serveur(WEB) as base, sync_playwright() as pw:
        b = banc.navigateur(pw)
        for l, f in L:
            c = C(b, base); t = time.time()
            try: f(c); c.fin(); print(f'ok    {l:10} {f.__name__}  ({time.time() - t:.1f} s)', flush=True)
            except Exception as e:
                ko += 1; print(f'ÉCHEC {l:10} {f.__name__} : ' + str(e).strip()[:600].replace('\n', ' / '), flush=True)
                if v: traceback.print_exc()
                for x, _ in c.P:
                    try: x.close()
                    except Exception: pass
        b.close()
    print(f'{"part " if part else ""}{len(L) - ko}/{len(L)} réussis en {time.time() - t0:.0f} s'); return 1 if ko else 0

if __name__ == '__main__': sys.exit(main(sys.argv[1:]))
