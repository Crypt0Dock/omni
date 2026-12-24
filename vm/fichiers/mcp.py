#!/usr/bin/env python3
"""Les outils donnés à l'IA pour l'app (protocole MCP, sur l'entrée et la sortie standard). Tout est fait et vérifié par depot.py.
    mcp.py lit     : chercher et lire          mcp.py ecrit : en plus, modifier, vérifier, proposer"""
import json, os, socket, sys

VOIE, PRISE = 'ecrit' if sys.argv[1:] == ['ecrit'] else 'lit', os.environ.get('DEPOT_PRISE', '/run/depot/prise')
T, N, B = (lambda d: {'type': 'string', 'description': d}), (lambda d: {'type': 'integer', 'description': d}), (lambda d: {'type': 'boolean', 'description': d})
F = T('chemin depuis la racine du dépôt, par exemple web/index.html')
OUTILS = [
    ('chercher', 'Cherche un texte dans le dépôt, sans tenir compte des majuscules. Rend fichier:ligne:colonne et un extrait.', {'texte': T('texte exact, ou expression régulière'), 'fichier': T('limiter à un fichier ou un dossier (facultatif)'), 'regex': B('le texte est une expression régulière')}, ['texte'], 0),
    ('lire', 'Lit un fichier du dépôt, ou liste un dossier. Les lignes sont numérotées ; les très longues lignes se lisent par morceaux avec « colonne ».', {'fichier': F, 'ligne': N('première ligne'), 'lignes': N('nombre de lignes, 60 par défaut'), 'colonne': N('commencer chaque ligne à cette colonne')}, ['fichier'], 0),
    ('remplacer', 'Remplace un texte par un autre dans un fichier. L’ancien texte doit être exact et n’apparaître qu’une fois.', {'fichier': F, 'ancien': T('texte exact à remplacer, sans numéro de ligne'), 'nouveau': T('le texte qui le remplace')}, ['fichier', 'ancien', 'nouveau'], 1),
    ('creer', 'Crée un nouveau fichier dans web/.', {'fichier': F, 'contenu': T('contenu complet')}, ['fichier', 'contenu'], 1),
    ('annuler', 'Remet un fichier dans sa version de départ.', {'fichier': F}, ['fichier'], 1),
    ('verifier', 'Vérifie la syntaxe et les règles du projet sur tout ce qui a été modifié.', {}, [], 1),
    ('proposer', 'Termine : enregistre la modification et lance les tests.', {'titre': T('ce qui change pour la personne, en français, 60 caractères au plus'), 'description': T('en deux à quatre phrases : ce qui a été fait et comment le vérifier sur un téléphone'), 'pages': T('les pages concernées, trois au plus, séparées par des virgules : aujourdhui, agenda, holo…')}, ['titre', 'description'], 1),
    ('trop_technique', 'Termine sans rien modifier : la demande dépasse ce qui peut se faire d’ici et doit passer par Claude Code.', {'raison': T('pourquoi, en une ou deux phrases simples'), 'consigne': T('la demande complète à coller dans Claude Code : but, fichiers et lignes concernés, pièges, façon de vérifier')}, ['raison', 'consigne'], 1),
    ('demander', 'Termine en posant une question à la personne, quand la demande a deux sens vraiment différents.', {'question': T('une seule question, simple')}, ['question'], 1),
]


def appelle(quoi, a):
    o = next((x for x in OUTILS if x[0] == quoi), None)
    if o and (set(a) - set(o[2]) or set(o[3]) - set(a)):          # l'IA ne voit pas toujours les noms des paramètres : on les lui redonne
        return 'Paramètres attendus : ' + ', '.join(k + ('' if k in o[3] else ' (facultatif)') for k in o[2]), True
    with socket.socket(socket.AF_UNIX) as s:
        s.settimeout(150)
        s.connect(PRISE)
        s.sendall((json.dumps({'voie': VOIE, 'quoi': quoi, 'a': a}, ensure_ascii=False) + '\n').encode())
        r = json.loads(s.makefile('rb').readline() or b'{"non":"panne"}')
    x = r['ok'] if 'ok' in r else r.get('non')
    return x if isinstance(x, str) else json.dumps(x, ensure_ascii=False), 'ok' not in r


for l in sys.stdin:
    try:
        d = json.loads(l)
    except ValueError:
        continue
    m, p, r = d.get('method'), d.get('params') or {}, {}
    if 'id' not in d:
        continue
    if m == 'initialize':
        r = {'protocolVersion': p.get('protocolVersion', '2025-06-18'), 'capabilities': {'tools': {}}, 'serverInfo': {'name': 'oryn', 'version': '1'}}
    elif m == 'tools/list':
        r = {'tools': [{'name': n, 'description': t, 'inputSchema': {'type': 'object', 'properties': q, 'required': o}} for n, t, q, o, e in OUTILS if VOIE == 'ecrit' or not e]}
    elif m == 'tools/call':
        try:
            t, ko = appelle(p.get('name'), p.get('arguments') or {})
        except (OSError, ValueError) as e:
            t, ko = 'Le dépôt ne répond pas : ' + type(e).__name__, True
        r = {'content': [{'type': 'text', 'text': t}], 'isError': ko}
    elif m != 'ping':
        print(json.dumps({'jsonrpc': '2.0', 'id': d['id'], 'error': {'code': -32601, 'message': 'inconnu'}}), flush=True)
        continue
    print(json.dumps({'jsonrpc': '2.0', 'id': d['id'], 'result': r}, ensure_ascii=False), flush=True)
