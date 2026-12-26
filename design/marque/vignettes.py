"""Vignettes des modules dans Explorer (web/vignettes/<ambiance>/<module>.webp), photographiées dans l'app avec la journée fictive.
Deux tailles : <module>.webp (400 × 250, téléphone et page de présentation) et <module>-g.webp (960 × 600, ordinateur : agrandie, la petite est floue).
À relancer quand une scène change :  python design/marque/vignettes.py [ambiance] [module …] [petites|grandes]"""
import base64, sys
from pathlib import Path
sys.path.insert(0, str(Path(__file__).resolve().parents[2] / 'tests'))
from banc import *
# suite du nom, largeur, hauteur, appareil : la grande se photographie sur un écran à souris, où l'app calcule plus finement, avec la mise en page du téléphone
TAILLES_V = {'petites': ('', 400, 250, 'ip'), 'grandes': ('-g', 960, 600, (390, 844, 3, False))}
MODS = 'agenda focus holo meteo globe cerveau corps chrono sommeil etudes notes coffre labo finances objectifs maison mails'.split()
# élément photographié, centre vertical (part de sa hauteur), largeur prise (part de sa largeur)
VUE = {'agenda': ('#s3Agenda canvas', .50, .96), 'mails': ('#vMail canvas', .56, .86), 'focus': ('#fcAn', .47, 1), 'holo': ('.jv-sc canvas', .362, .99), 'meteo': ('#mtCv', .58, .86), 'chrono': ('#s3Chrono canvas', .5, 1), 'globe': ('.view.on .s3 canvas', .56, .98),
       'etudes': ('.view.on .s3 canvas', .57, .92), 'notes': ('.view.on .s3 canvas', .54, .96), 'cerveau': ('.view.on .s3 canvas', .56, .98), 'objectifs': ('.view.on .s3 canvas', .60, .98)}
PRET = {'focus': '#fcScene.pret', 'holo': '.jv-sc.pret'}
SANS_TEXTE = "(()=>{const C=CanvasRenderingContext2D.prototype;C.fillText=()=>{};C.strokeText=()=>{};C.roundRect=()=>{}})()"
CACHE = ".s3-v,.s3-k,.s3-c,.s3-h,.s3-tip,.jv-r,.jv-b,.ho-hud,.ho-labels,.ho-core,.ho-hint,.ho-scan,.mt-now,.an-ctr,#chClock,.dock,.top,.demo,.gyro,#toast,#subnav,.head{opacity:0!important}.tile{background:none!important}"
# les mails n'ont pas de scène dans l'app : cinq enveloppes de verre, pour la vignette seulement
MAILS = """()=>{const st=OrynTest.S3,n=document.getElementById('s3Notes'),v=document.createElement('div');v.id='vMail';n.after(v);n.hidden=true;st.add('vmails',{host:'vMail',title:'',route:'notes',yaw:-.38,pitch:.30,scale:.9,sm:1.05,cym:.56,cle:()=>null,auto:false,data:()=>1,draw(s){const p=s.pal;s.floor(-.52,6,.4,.05);
 for(let i=4;i>=0;i--){const z=i*.34-.42,x=i*.20-.34,y=-.14+i*.055,w=.50,h=.32,c=[p.h1,p.h2,p.h3,p.h2,p.ink][i];s.slab(x,y,z,0,w,h,.02,c,i?.8:1.1,{e:i?.08:.4,r:.02});const P=(a,b)=>s.P(x+a*w*.93,y+b*h*.9,z-.024);s.line(P(-1,1),P(0,-.05),s.col(p.ink,i?.35:.9),i?1.2:2.4);s.line(P(1,1),P(0,-.05),s.col(p.ink,i?.35:.9),i?1.2:2.4)}
 s.orb(.16,.22,-.46,.085,p.h3,1.1,{e:1.2})}});st.sync('notes')}"""
looks = [a for a in sys.argv[1:] if a in ('chrome', 'nuit', 'rouge')] or ['chrome', 'nuit', 'rouge']; seuls = [a for a in sys.argv[1:] if a in MODS] or MODS; tailles = [a for a in sys.argv[1:] if a in TAILLES_V] or list(TAILLES_V)
with serveur(RACINE / 'web') as base, sync_playwright() as pw:
    b = navigateur(pw)
    for look, (suf, L, H, app) in [(l, TAILLES_V[t]) for l in looks for t in tailles]:
        d = RACINE / 'web' / 'vignettes' / look; d.mkdir(parents=True, exist_ok=True); total = 0
        ctx, p = ouvrir(b, base, None, app, look, '#corps', attente=900, fixed=True, demo=True, init=SANS_TEXTE); p.add_style_tag(content=CACHE)
        p.wait_for_function('window.OrynScene?.pret', timeout=40000)
        for m in seuls:
            aller(p, 'notes' if m == 'mails' else m, 500)
            if m == 'agenda': p.click('#agView [data-v=relief]'); p.wait_for_timeout(300)
            if m == 'mails': p.evaluate(MAILS)
            if m == 'etudes': p.evaluate("document.querySelector('#s3Etudes').dispatchEvent(new WheelEvent('wheel',{deltaY:230,ctrlKey:true,cancelable:true}))")
            if m == 'chrono':   # l'orbite, vue de plus bas
                r = p.locator('#s3Chrono').bounding_box(); p.mouse.move(r['x'] + 20, r['y'] + 250); p.mouse.down(); p.mouse.move(r['x'] + 20, r['y'] + 90, steps=4); p.mouse.up(); p.mouse.move(5, 5)
            if m in PRET: p.wait_for_function('s=>document.querySelector(s)', arg=PRET[m], timeout=40000)   # ces deux moteurs se préparent à la première visite
            p.wait_for_timeout(2300)
            sel, cy, lg = VUE.get(m, ('.view.on .s3 canvas', .57, .98)); r = p.locator(sel).first.bounding_box()
            if r['y'] + r['height'] > 844: p.locator(sel).first.evaluate("e=>e.scrollIntoView({block:'center',behavior:'instant'})"); p.wait_for_timeout(1500); r = p.locator(sel).first.bounding_box()   # scène plus bas dans la page (Maison)
            w = r['width'] * lg; h = w * H / L
            im = p.screenshot(type='png', clip={'x': max(0, r['x'] + (r['width'] - w) / 2), 'y': max(0, r['y'] + r['height'] * cy - h / 2), 'width': w, 'height': h})
            u = p.evaluate("""async([s,L,H])=>{const i=new Image();i.src='data:image/png;base64,'+s;await i.decode();const c=document.createElement('canvas');c.width=L;c.height=H;const x=c.getContext('2d');x.imageSmoothingQuality='high';x.drawImage(i,0,0,L,H);return c.toDataURL('image/webp',.80).split(',')[1]}""", [base64.b64encode(im).decode(), L, H])
            o = base64.b64decode(u); (d / f'{m}{suf}.webp').write_bytes(o); total += len(o)
        print(look, len(seuls), 'vignettes', f'{L} x {H},', total // 1024, 'Ko', p.errs[:3]); ctx.close()
    b.close()
