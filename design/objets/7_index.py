"""7. L'index étendu : les noms que le catalogue n'a pas (« Boeing 747-400 », « capybara », « Florizarre »), du nom français au modèle.
   python -I -X utf8 7_index.py <travail>          écrit web/objets/i/0.json … f.json à partir de index-vus.txt
   python -I -X utf8 7_index.py <travail> -voir    propose des noms de plus : <travail>/index.json { clé: { fr, t, d, o: [objets] } }, à regarder avant d'en ajouter à index-vus.txt
   Deux garde-fous : Wikipédia connaît ce nom, et c'est une chose (pas une personne, une ville, un film, une société) ; puis un œil a vu chaque objet gardé."""
import sys; sys.path[:0] = [__import__('os').path.dirname(__import__('os').path.abspath(__file__))]
from commun import *
from importlib import import_module
T = sys.argv[1]; VOIR = '-voir' in sys.argv; termes = import_module('5_termes').termes; WEBO = os.path.join(ICI, '..', '..', 'web', 'objets')
sansP = lambda t: re.sub(r' \(.*\)$', '', t)
# ce que n'est PAS un objet, d'après la courte description de Wikidata
QUI = r"actors?|actress|singers?|rappers?|musicians?|composers?|politicians?|president|minister|footballer|(?:basket|foot|base|volley|hand)ball player|players?|athlete|wrestler|boxer|racing driver|writers?|authors?|poets?|novelist|journalist|philosophers?|painters?|sculptors?|artists?|architects?|engineers?|scientists?|physicist|mathematician|inventor|explorer|astronomer|king|queen|emperor|empress|pharaoh|monarch|prince|princess|saint|bishop|pope|general|officer|soldier|leader|businessman|businesswoman|entrepreneur|model|comedian|director|producer|youtuber|streamer|human|person|people|ethnic group|family name|surname|given name|first name|name"
OU = r"city|cities|town|village|hamlet|commune|municipality|country|sovereign state|state (?:of|in)|province|region|county|district|prefecture|capital|island|islands|archipelago|continent|river|lake|sea|ocean|bay|mountain range|desert|park|neighbou?rhood|suburb|street|human settlement|administrative|territory|borough|parish|peninsula|municipal|historical region|empire|kingdom|oblast|department"
OEUVRE = r"film|films|movie|album|song|single|novel|novella|television|tv series|series|sitcom|episode|soundtrack|band|musical|opera|play|magazine|newspaper|book|poem|manga|anime|comic (?:book )?series|webcomic|podcast|video game|video games|game series|franchise|painting by|website|software|operating system|programming language|application|app|search engine|social network|typeface|font|record label"
ABSTRAIT = r"company|corporation|manufacturer|brand|organi[sz]ation|agency|university|school|museum|team|club|league|sport|sports|event|battle|war|holiday|festival|day|month|year|decade|century|period|era|concept|theory|branch|field|science|study|process|phenomenon|disease|disorder|syndrome|language|dialect|alphabet|letter|number|integer|unit|color|colour|style|movement|genre|technique|method|practice|profession|occupation|activity|act of|state of|quality|ability|emotion|feeling|religion|philosophy|belief|ideology|law|right|crime|political|economic|mathematical|chemical element|element with|element of|gas|liquid|acid|wikimedia|disambiguation|topics referred|constellation|zodiac|title|rank|position|class of ships|dance|party|currency|market|format|protocol|standard|algorithm|set of|group of|type of music|season|weather|time"
PAS = re.compile(r'\b(?:%s)\b|\(\s*(?:c\. ?)?\d{3,4}\s*[–-]|\bborn\b' % '|'.join((QUI, OU, OEUVRE, ABSTRAIT)), re.I)
# ce qui en est un, même si la phrase contient un mot ci-dessus (« fictional character in the video game series », « aircraft manufactured by… »)
OUI = re.compile(r"\b(?:" + '|'.join("""fictional character superhero supervillain creature monster robot droid cyborg deity goddess god demon mythical mythological legendary
weapon gun firearm handgun rifle carbine pistol revolver shotgun submachine cannon howitzer mortar missile torpedo grenade bomb sword dagger knife spear axe shield bow
aircraft airplane airliner helicopter fighter bomber jet glider drone aerodyne spacecraft space.?craft space.?ship spaceplane space.probe space.station space.telescope space.shuttle rocket launch.vehicle satellite rover lander starship tank
vehicle car automobile supercar truck motorcycle motorbike moped bicycle scooter van bus suv minivan sedan coupe hatchback roadster convertible locomotive train tram trailer ship boat watercraft yacht submarine aircraft.carrier battleship destroyer cruiser frigate liner canoe sailboat
species genus subspecies breed animal mammal bird fish shark reptile amphibian insect arachnid spider crustacean mollusc mollusk dinosaur rodent marsupial herbivore carnivore ungulate vertebrate arthropod primate whale snake lizard turtle frog beetle butterfly moth cattle horse dog cat pig sheep taxon hominid
plant flower tree shrub herb grass fruit vegetable mushroom fungus seed nut leaf succulent cactus fern
food dish cake bread pastry drink beverage cheese dessert candy confectionery sandwich sausage soup noodles pasta meat snack spice sauce cocktail wine beer
tool device instrument machine engine motor appliance equipment apparatus mechanism component fastener implement utensil kitchenware tableware furniture object accessory apparel lamp lens
garment clothing outerwear headwear footwear headgear shoe boot hat cap crown helmet mask glove coat jacket shirt sweater trousers pants skirt dress kimono armou?r jewel jewellery jewelry necklace brooch ring
container vessel bottle vase jar jug pot bowl cup box basket bag barrel amphora toy doll puppet console controller computer laptop tablet smartphone phone telephone camera monitor keyboard headphones earphones microphone loudspeaker radio
building tower skyscraper bridge castle fortress fort palace villa manor house mansion hut church chapel cathedral basilica abbey monastery temple shrine mosque synagogue pagoda stupa mausoleum tomb pyramid dolmen menhir monument memorial statue statuette sculpture bust relief carving figurine artifact artefact stele obelisk column aqueduct amphitheatre lighthouse stadium arena arch gate fountain well windmill watermill structure station telescope observatory cemetery
organ bone muscle gland tooth skull body.part part.of.the.body anatomical cell virus bacterium bacteriophage protein molecule mineral gemstone rock crystal alloy planet moon asteroid comet star galaxy nebula black.hole
puzzle playing.piece game.piece board.game ball polyhedron polytope solid surface curve shape knot fractal""".replace('.', '[ -]?').split()) + r")(?:e?s)?\b", re.I)
HUMAIN = re.compile(r"\b(?:%s)\b(?!.*\b(?:fictional|character|superhero|supervillain)\b)|\(\s*(?:c\. ?)?\d{3,4}\s*[–-]|\bborn\b" % QUI, re.I)
def chose(d):
    if not d: return False
    if re.search(r'\bfictional\b|\bcharacter\b|\bsuper(?:hero|villain)', d, re.I): return not re.search(r'\b(?:city|country|planet system|organi[sz]ation|species list|franchise|universe|town|kingdom|language)\b', d, re.I)
    if HUMAIN.search(d): return False
    a = OUI.search(d); b = PAS.search(d); return bool(a) and (not b or a.start() < b.start())
if __name__ == '__main__':
    B = base(T)
    CAT = json.load(open(os.path.join(WEBO, 'cat.json'), encoding='utf8')); DEJA = {cle(sansP(m)) for c in CAT['c'] for m in c[0].split(';')}; ENCAT = {cleEn(m) for c in CAT['c'] for m in c[1].split(';')}
    if VOIR:
        R = json.load(open(os.path.join(T, 'termes.json'), encoding='utf8')); D = json.load(open(os.path.join(T, 'quoi.json'), encoding='utf8')); C = termes(B); E = {}
        for t, L in R.items():
            if t not in C: continue
            X = [x for x in L if chose(D.get(x[2], ''))]
            if not X: continue
            x = X[0]; k = cle(sansP(x[1]))
            if not k or k in DEJA or cleEn(t) in ENCAT or CRU.search(nz(x[1])) or CRU.search(t) or x[1].startswith(('Liste ', 'Histoire ')): continue
            O, A = [], set()
            for q, u, s in sorted(((q + 2 * (s == 2), u, s) for q, u, s in C[t]), reverse=True):
                o = B[u]
                if s == 0 or o['aut'] in A or LOT.search(nz(o['nom'])): continue
                A.add(o['aut']); O.append(u)
                if len(O) == 2: break
            if not O or k in E and E[k]['l'] >= x[3]: continue
            E[k] = dict(t=t, fr=sansP(x[1]), d=D.get(x[2], ''), l=x[3], r=[r for r in x[4] if ':' not in r and 2 < len(r) < 48], o=O)
        print(len(R), 'termes connus de Wikipédia,', len(E), 'choses hors du catalogue,', sum(len(e['o']) for e in E.values()), 'objets à regarder')
        json.dump(E, open(os.path.join(T, 'index.json'), 'w', encoding='utf8'), ensure_ascii=False)
        sys.exit()
    I, ORI = {}, {}
    L = [l.rstrip('\n') for l in open(os.path.join(ICI, 'index-vus.txt'), encoding='utf8') if l.strip() and l[0] != '#']; F = []
    for l in L:
        q, _, U = l.rpartition(' : '); fr, en, al = [x.strip() for x in (q + ' ').split(' | ')][:3]; m = re.match(r'^(.*?) \((.*)\)$', fr); k = cle(fr)
        U = [u for u in U.split() if u in B]
        if k in DEJA or not U: continue # le catalogue a déjà ce nom
        if k in I: print('en double :', fr); continue
        I[k] = [fr, 90, [[court(u), int(B[u]['dos'][4:]), LICS.index(B[u]['lic']), B[u]['ko'], B[u]['tri'], auteur(B[u]['aut'])] for u in U]]; F.append((k, en, al))
    for k, en, al in F: # les autres noms : un renvoi, s'il ne prend la place de personne
        for a in [x.strip() for x in al.split(';') if x.strip()]:
            c = cle(a)
            if c and c not in DEJA and c not in I: I[c] = k
        c = cleEn(en)
        if c not in ENCAT and c not in I: I[c] = k
    S = {'%x' % i: {} for i in range(16)}
    for k in sorted(I): S[seau(k)][k] = I[k]
    os.makedirs(os.path.join(WEBO, 'i'), exist_ok=True); t = [open(os.path.join(WEBO, 'i', n + '.json'), 'w', encoding='utf8', newline='\n').write(json.dumps(d, ensure_ascii=False, separators=(',', ':'))) for n, d in S.items()]
    print(sum(isinstance(v, list) for v in I.values()), 'noms de plus,', sum(isinstance(v, str) for v in I.values()), 'renvois,', sum(len(v[2]) for v in I.values() if isinstance(v, list)), 'objets,', sum(t) // 1024, 'Ko, le plus gros', max(t) // 1024, 'Ko')
