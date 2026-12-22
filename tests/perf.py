"""Mesures avant/après. Usage : python tests/perf.py <dossier web> <sortie.json> [n répétitions] [parties]
Simulation, pas un iPhone : Chromium + carte graphique du PC, écran 390 × 844 @2x, processeur ralenti ×4 (sauf trou noir, limité par la carte graphique)."""
import statistics as st, sys, time
from banc import *

# heure décalée sans toucher aux minuteries ni à requestAnimationFrame (l'horloge simulée de Playwright fausserait les temps d'image)
DECALE = "(()=>{const o=%d-Date.now(),D=Date;const F=class extends D{constructor(...a){a.length?super(...a):super(D.now()+o)}static now(){return D.now()+o}};window.Date=F})();" % int(dt.datetime.fromisoformat(NOW).timestamp() * 1000)
PRET = "window.__t={};new MutationObserver(()=>{if(!__t.pret){const c=document.getElementById('roCar');if(c&&/Atelier/.test(c.textContent)){__t.pret=performance.now();requestAnimationFrame(()=>requestAnimationFrame(()=>__t.vu=performance.now()))}}}).observe(document,{subtree:true,childList:true,characterData:true});"
IMAGES = "()=>{window.__f=[];let l=performance.now();const g=()=>{const n=performance.now();__f.push(n-l);l=n;if(window.__f)window.__fr=requestAnimationFrame(g)};window.__fr=requestAnimationFrame(g)}"
FIN = "()=>{cancelAnimationFrame(window.__fr);const f=window.__f.slice(2);window.__f=null;f.sort((a,b)=>a-b);const q=x=>f[Math.min(f.length-1,Math.floor(f.length*x))];return{n:f.length,med:q(.5),p95:q(.95),p99:q(.99),max:f[f.length-1],moy:f.reduce((a,b)=>a+b,0)/f.length,lent:f.filter(x=>x>25).length/f.length*100}}"
NAV = "async h=>{const t=performance.now();location.hash='#'+h;await new Promise(r=>addEventListener('hashchange',()=>r(),{once:true}));await new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r)));return performance.now()-t}"

def met(c): return {m['name']: m['value'] for m in c.send('Performance.getMetrics')['metrics']}

def demarrage(b, base, R):
    ctx, p = ouvrir(b, base, fixed=False, init=DECALE + PRET, hash_='#reglages', attente=300)   # le contexte existe ; on ouvre ensuite une vraie page neuve
    ctx.close()
    for k in ('froid', 'chaud'):
        if k == 'froid':
            ctx, p0 = ouvrir(b, base, fixed=False, init=DECALE + PRET, attente=0); p0.close()
            ctx.clear_cookies(); p = ctx.new_page(); c = ctx.new_cdp_session(p); c.send('Network.enable'); c.send('Network.clearBrowserCache'); p.evaluate("localStorage.length") if False else None
        c.send('Emulation.setCPUThrottlingRate', {'rate': 4}); c.send('Performance.enable')
        if k == 'froid':
            p.goto(base); p.evaluate("()=>{for(const k of Object.keys(localStorage))if(k.startsWith('omni.c.'))localStorage.removeItem(k)}"); c.send('Network.clearBrowserCache')
        p.reload(); p.wait_for_function('window.__t&&__t.vu', timeout=20000); p.wait_for_timeout(300)
        r = p.evaluate("()=>({fcp:performance.getEntriesByName('first-contentful-paint')[0]?.startTime,utile:__t.vu,octets:performance.getEntriesByType('resource').reduce((a,e)=>a+e.encodedBodySize,performance.getEntriesByType('navigation')[0].encodedBodySize)})")
        R.setdefault(k + '_fcp', []).append(r['fcp']); R.setdefault(k + '_utile', []).append(r['utile']); R['octets'] = r['octets']
    ctx.close()

def gestes(b, base, R):
    ctx, p = ouvrir(b, base, fixed=False, init=DECALE, attente=1500); c = ctx.new_cdp_session(p); c.send('Performance.enable')
    c.send('Emulation.setCPUThrottlingRate', {'rate': 4})
    for k, h in (('repos_accueil', 'aujourdhui'), ('repos_agenda', 'agenda'), ('repos_corps', 'corps'), ('repos_reglages', 'reglages')):
        aller(p, h, 1500); a = met(c); p.wait_for_timeout(3000); z = met(c)
        R.setdefault(k + '_cpu', []).append((z['TaskDuration'] - a['TaskDuration']) / 3 * 100)
    aller(p, 'mails', 900); p.evaluate(IMAGES)
    for s in (-1, 1): c.send('Input.synthesizeScrollGesture', {'x': 190, 'y': 450, 'yDistance': s * 1300, 'speed': 1600, 'gestureSourceType': 'touch'})
    f = p.evaluate(FIN); R.setdefault('mails_p95', []).append(f['p95']); R.setdefault('mails_lent%', []).append(f['lent'])
    aller(p, 'agenda', 900)
    for k, h in (('nav_agenda_holo', 'holo'), ('nav_holo_accueil', 'aujourdhui'), ('nav_accueil_agenda', 'agenda')):
        R.setdefault(k, []).append(p.evaluate(NAV, h)); p.wait_for_timeout(900)
    aller(p, 'reglages', 700)
    for l in ('nuit', 'rouge', 'chrome'):
        R.setdefault('theme', []).append(p.evaluate("async l=>{const s=document.getElementById('pLook');s.value=l;const t=performance.now();s.dispatchEvent(new Event('change',{bubbles:true}));await new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r)));return performance.now()-t}", l)); p.wait_for_timeout(400)
    R.setdefault('erreurs', []).extend(p.errs); ctx.close()

def trounoir(b, base, R, duree=30):
    ctx, p = ouvrir(b, base, fixed=False, init=DECALE, attente=1200)
    p.evaluate("document.getElementById('topRoue').click()"); p.wait_for_timeout(3000)
    c = ctx.new_cdp_session(p); p.evaluate(IMAGES); t0 = time.time(); k = 0
    p.mouse.move(190, 560); p.mouse.down()
    while time.time() - t0 < duree:
        k += 1; x = 190 + 130 * math.sin(k / 28); y = 560 + 90 * math.sin(k / 41); p.mouse.move(x, y); time.sleep(.004)
        if k % 420 == 0:
            p.mouse.up(); p.evaluate("i=>document.getElementById(i).click()", 'sgZi' if (k // 420) % 2 else 'sgZo'); p.mouse.move(190, 560); p.mouse.down()
    p.mouse.up(); f = p.evaluate(FIN)
    for q in ('moy', 'p95', 'p99', 'max', 'lent'): R.setdefault('tn_' + q, []).append(f[q])
    R.setdefault('tn_resolution%', []).append(p.evaluate("()=>{const c=document.getElementById('sgC');return c.width/(innerWidth*Math.min(devicePixelRatio,2))*100}"))
    R.setdefault('erreurs', []).extend(p.errs); ctx.close()

def cycles(b, base, R):
    ctx, p = ouvrir(b, base, fixed=False, init=DECALE + "(()=>{const r=requestAnimationFrame;window.__n=0;window.requestAnimationFrame=f=>{window.__n++;return r(f)}})();", attente=1200)
    c = ctx.new_cdp_session(p); c.send('Performance.enable'); aller(p, 'reglages', 800)
    ouv = lambda: (p.evaluate("document.getElementById('topRoue').click()"), p.wait_for_timeout(550), p.evaluate("document.getElementById('ruX').click()"), p.wait_for_timeout(420))
    ouv(); c.send('HeapProfiler.collectGarbage'); a = met(c)
    for _ in range(10): ouv()
    p.wait_for_timeout(500); c.send('HeapProfiler.collectGarbage'); z = met(c)
    R.setdefault('10cycles_tas_Ko', []).append((z['JSHeapUsedSize'] - a['JSHeapUsedSize']) / 1024); R.setdefault('10cycles_noeuds', []).append(z['Nodes'] - a['Nodes']); R.setdefault('10cycles_ecouteurs', []).append(z['JSEventListeners'] - a['JSEventListeners'])
    n = p.evaluate('__n'); p.wait_for_timeout(1000); R.setdefault('boucles_apres_fermeture', []).append(p.evaluate('__n') - n)
    R.setdefault('canvas_ferme_px', []).append(p.evaluate("()=>{const c=document.getElementById('sgC');return c.width*c.height}")); ctx.close()

if __name__ == '__main__':
    web, sortie, n = sys.argv[1], sys.argv[2], int(sys.argv[3]) if len(sys.argv) > 3 else 3
    parts = (sys.argv[4] if len(sys.argv) > 4 else 'demarrage,gestes,trounoir,cycles').split(',')
    R = {}
    with sync_playwright() as pw, serveur(web) as base:
        b = navigateur(pw)
        for i in range(n):
            for k in parts: globals()[k](b, base, R)
        b.close()
    out = {k: (dict(mediane=round(st.median(v), 1), min=round(min(v), 1), max=round(max(v), 1), n=len(v)) if isinstance(v, list) and v and isinstance(v[0], (int, float)) else v) for k, v in R.items()}
    old = json.loads(pathlib.Path(sortie).read_text('utf-8')) if pathlib.Path(sortie).exists() else {}
    pathlib.Path(sortie).write_text(json.dumps({**old, **out}, ensure_ascii=False, indent=1), 'utf-8')
    for k, v in out.items(): print(f'{k:28}', v if not isinstance(v, dict) else f"{v['mediane']:>9} [{v['min']} – {v['max']}] n={v['n']}")
