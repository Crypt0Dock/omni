"""De quoi écrire un plan d'objet à la main (web/holo/plans.json), sans recopier les symétries.

    python design/objets/plans/ecrire.py          # reconstruit les plans décrits dans ce dossier, sans toucher aux autres

Le langage est celui de web/holo/plan3d.js. « etage » dit l'ordre du démontage : 0 reste en place, 1, 2, 3… partent vers l'axe, -1, -2… de l'autre côté.
"""
import math

def n(v): return [n(x) for x in v] if isinstance(v, (list, tuple)) else (round(v, 2) if isinstance(v, float) and round(v, 2) != int(v) else int(round(v)) if isinstance(v, float) else v)
class Plan:
    """P = Plan('Manette', 'mm', [160, 110, 60], 'z', cles=[...]) puis P(forme, nom, matière, étage, …)"""
    def __init__(s, titre, unite, taille, axe, cles, **k): s.cles, s.ens, s.L = cles, None, [{'titre': titre, 'unite': unite, 'taille': taille, 'axe': axe, **k}]
    def ensemble(s, nom): s.ens = nom; return s
    def __call__(s, f, nom, mat, etage, couleur=None, role=None, dedans=None, **k):
        o = {'f': f}
        if nom: o['nom'] = nom
        o['mat'] = mat
        if couleur: o['couleur'] = couleur
        o.update({a: n(b) for a, b in k.items() if b is not None})
        if etage: o['etage'] = etage
        if s.ens: o['ens'] = s.ens
        if dedans: o['dedans'] = True
        if role: o['role'] = role
        s.L.append(o); return s
    def plan(s): return {'cles': s.cles, 'interieur': any(l.get('dedans') for l in s.L), 'lignes': s.L}

def sym(P):
    """Un demi-contour (x ≥ 0), du haut vers le bas : rendu entier, en miroir."""
    return P + [[-p[0], *p[1:]] for p in reversed(P) if p[0]]
def rentre(P, d):
    """Le même contour, plus petit de d (sommets poussés vers la matière)."""
    a = sum(P[i][0] * P[(i + 1) % len(P)][1] - P[(i + 1) % len(P)][0] * P[i][1] for i in range(len(P))); s = 1 if a > 0 else -1; R = []
    for i, p in enumerate(P):
        q, r = P[i - 1], P[(i + 1) % len(P)]; u = (r[0] - q[0], r[1] - q[1]); l = math.hypot(*u) or 1; R.append([p[0] - u[1] / l * d * s, p[1] + u[0] / l * d * s, *p[2:]])
    return R
