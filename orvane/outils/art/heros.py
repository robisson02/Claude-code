#!/usr/bin/env python3
"""Prépare les artisans peints pour que le jeu puisse les recolorer et les habiller.

    heros.py [classe…]        public/ressources/heros/<classe>.webp, <classe>-m.webp, et leur plan src/rendu/heros.json

Dans les peintures, la peau est verte, les cheveux bleus, le tablier rouge. Pour chaque vue on tire :
- une base A : les zones à recolorer y sont grises (127 = ton moyen, 255 = deux fois plus clair), le reste garde ses couleurs ;
- des masques M : rangée du haut R = peau, G = cheveux, B = tablier ; rangée du bas R = chemise, G = iris, B = cuir (ceinture, sabots).
Le jeu calcule : sortie = A × (1 − somme des parts) + rampe(couleur voulue, clarté de A) × part, zone par zone (src/rendu/artisan.ts).
"""
import json, os, sys, time
from concurrent.futures import ProcessPoolExecutor
import numpy as np
from PIL import Image
from scipy import ndimage as ndi

ICI = os.path.dirname(os.path.abspath(__file__)); RACINE = os.path.dirname(os.path.dirname(ICI))
IMAGES = os.path.join(RACINE, "art", "images", "heros"); SORTIE = os.path.join(RACINE, "public", "ressources", "heros"); PLAN = os.path.join(RACINE, "src", "rendu", "heros.json")
VUES = ("h-avant", "h-arriere", "f-avant", "f-arriere")
MARGE = 4

# Points d'attache, en % de la vue, dans l'ordre de VUES. tete : centre x, ligne y, largeur, inclinaison (degrés) ; main : x, y ;
# buste : centre x, haut y, côté du carré (en % de la hauteur), de face puis de dos.
CLASSES = {
    "levainqueur": dict(haut=250, buste=((52, -1, 45), (53, -1, 45)),
        tete=((54, 9, 38, 3), (53, 11, 38, 0), (54, 11, 43, 0), (54, 11, 41, 0)), main=((10, 61), (92, 65), (10, 61), (92, 63))),
    "patissorcier": dict(haut=205, buste=((54, -1, 60), (54, -1, 60)),
        tete=((57, 14, 47, 0), (57, 14, 46, 0), (59, 14, 50, 0), (55, 14, 48, 0)), main=((8, 62), (95, 60), (7, 64), (92, 62))),
    "bouchevalier": dict(haut=270, buste=((49, -1, 44), (51, -1, 44)),
        tete=((48, 7, 24, 0), (52, 8, 27, 0), (48, 8, 32, 0), (52, 8, 34, 0)), main=((8, 62), (93, 55), (8, 62), (91, 57))),
    "pateladin": dict(haut=240, buste=((47, -1, 36), (50, -1, 36)),
        tete=((47, 7, 29, 0), (51, 8, 28, 0), (45, 9, 32, 0), (48, 8, 29, 0)), main=((15, 58), (78, 55), (13, 58), (79, 55))),
    "fromagicien": dict(haut=235, buste=((50, -1, 58), (51, -1, 60)),
        tete=((50, 10, 53, 0), (52, 10, 56, 0), (50, 11, 54, 0), (51, 10, 56, 0)), main=((8, 68), (94, 67), (8, 68), (93, 67))),
    "merlanceur": dict(haut=285, buste=((48, -1, 32), (48, -1, 34)),
        tete=((47, 6, 46, 0), (47, 6.5, 44, 0), (42, 7.5, 48, 0), (42, 7, 42, 0)), main=((9, 59), (91, 62), (10, 59), (91, 63))),
    "traitreur": dict(haut=205, buste=((54, -1, 50), (50, -1, 50)),
        tete=((72, 15, 44, 12), (66, 14, 44, 10), (70, 15, 46, 12), (62, 14, 46, 10)), main=((10, 60), (92, 63), (8, 62), (91, 63))),
    "legumancien": dict(haut=285, buste=((50, -1, 48), (50, -1, 48)),
        tete=((49, 19, 48, 4), (55, 20, 50, -3), (46, 16.5, 46, 3), (55, 16, 50, -3)), main=((9, 58), (92, 60), (7, 57), (93, 55))),
}


def lisse(a, b, x):
    t = np.clip((x - a) / (b - a), 0, 1)
    return t * t * (3 - 2 * t)


def tsv(a):
    """Teinte (degrés), saturation, valeur."""
    M, m = a.max(-1), a.min(-1); d = M - m; r, g, b = a[..., 0], a[..., 1], a[..., 2]; dd = np.where(d < 1e-6, 1, d)
    h = np.where(M == r, ((g - b) / dd) % 6, np.where(M == g, (b - r) / dd + 2, (r - g) / dd + 4)) * 60
    return h, np.where(M < 1e-6, 0, d / np.maximum(M, 1e-6)), M


def clarte(a):
    return a @ np.array([.30, .59, .11], np.float32)


def flou(x, s):
    return ndi.gaussian_filter(x, s, mode="nearest")


def centile(x, w, p):
    """Centile p de x, pondéré par w."""
    x, w = x[w > .5], w[w > .5]
    if not len(x):
        return 1.0
    o = np.argsort(x); c = np.cumsum(w[o])
    return float(x[o][np.searchsorted(c, c[-1] * p)])


def preparer(classe, i):
    """Rend (A en RGBA, masques (h, l, 6)), en flottants de 0 à 1."""
    im = np.asarray(Image.open(os.path.join(IMAGES, f"{classe}-{VUES[i]}.png")).convert("RGBA")).astype(np.float32) / 255
    a, al = im[..., :3], im[..., 3]; h, s, v = tsv(a); lum = clarte(a); H, L = al.shape
    y, x = np.mgrid[0:H, 0:L].astype(np.float32); y *= 100 / H; x *= 100 / L
    hr = (h + 180) % 360 - 180

    peau = lisse(54, 64, h) * (1 - lisse(158, 174, h)) * lisse(.10, .24, s) * lisse(.02, .07, v)
    cheveux = lisse(186, 200, h) * (1 - lisse(252, 268, h)) * lisse(.12, .26, s) * lisse(.02, .07, v)
    tablier = (1 - lisse(12, 20, hr)) * lisse(-36, -24, hr) * lisse(.45, .62, s) * lisse(.05, .13, v) * lisse(18, 24, y)
    # joues et reflets dorés : du jaune entouré de vert est de la peau rosie
    pres = flou(peau, H * .014)
    joue = lisse(26, 36, h) * (1 - lisse(58, 70, h)) * lisse(.28, .42, s) * lisse(.34, .5, v) * lisse(.42, .62, pres)
    rose = (1 - lisse(62, 84, h)) * lisse(.36, .6, v) * np.maximum(peau, joue)
    peau = np.maximum(peau, joue)
    chemise = np.zeros_like(peau); iris = np.zeros_like(peau); cuir = np.zeros_like(peau)

    # clartés ramenées à 1 pour le ton moyen de chaque zone
    kp, kc, kt = centile(lum, peau * al, .56), centile(lum, cheveux * al, .60), centile(lum, tablier * al, .56)
    zones = ((peau, (lum / kp) ** .95), (cheveux, (lum / kc) ** .90), (tablier, (lum / kt) ** .95))
    total = np.clip(peau + cheveux + tablier, 0, 1)

    # ce qui reste des couleurs clés au bord des zones devient neutre
    reste = a.copy()
    trop = np.clip(reste[..., 1] - np.maximum(reste[..., 0], reste[..., 2]), 0, None); reste[..., 1] -= trop
    bleute = np.clip(reste[..., 2] - np.maximum(reste[..., 0], reste[..., 1]), 0, None) * lisse(.02, .2, flou(cheveux, H * .006)); reste[..., 2] -= bleute
    A = reste * (1 - total)[..., None]
    for w, l in zones:
        A += (w * np.clip(l * .5, 0, 1))[..., None]
    A += (peau * rose * np.clip(lum / kp * .5, 0, 1))[..., None] * np.array([.05, -.11, -.13], np.float32)
    return np.dstack([np.clip(A, 0, 1), al]), np.dstack([peau, cheveux, tablier, chemise, iris, cuir])


def appui(al):
    """Milieu et largeur de ce qui touche le sol : les 9 % du bas de la silhouette."""
    xs = np.where((al[int(al.shape[0] * .91):] > .43).any(0))[0]
    return int((xs.min() + xs.max()) / 2), int(xs.max() - xs.min() + 1)


def classe(nom):
    t = time.time(); vues = [preparer(nom, i) for i in range(4)]
    H = max(A.shape[0] for A, _ in vues) + 2 * MARGE; L = sum((A.shape[1] + 2 * MARGE + 3) // 4 * 4 for A, _ in vues)
    base = np.zeros((H, L, 4), np.uint8); masques = np.zeros((2 * H, L, 3), np.uint8); plan = {}; x = 0
    for i, (A, M) in enumerate(vues):
        h, l = A.shape[:2]; X = x + MARGE; Y = MARGE; base[Y:Y + h, X:X + l] = np.round(A * 255)
        m = np.round(M * (A[..., 3:] > .02) * 15) * 17
        masques[Y:Y + h, X:X + l] = m[..., :3]; masques[H + Y:H + Y + h, X:X + l] = m[..., 3:]
        k = CLASSES[nom]; plan[VUES[i]] = {"r": [X, Y, l, h], "pied": appui(A[..., 3]), "tete": k["tete"][i], "main": k["main"][i], "buste": k["buste"][i % 2]}
        x += (l + 2 * MARGE + 3) // 4 * 4
    f, g = os.path.join(SORTIE, nom + ".webp"), os.path.join(SORTIE, nom + "-m.webp")
    Image.fromarray(base, "RGBA").save(f, quality=88, method=5, alpha_quality=92)
    Image.fromarray(masques, "RGB").save(g, lossless=True, quality=90, method=5)
    return nom, {"l": L, "h": H, "haut": CLASSES[nom]["haut"], "vues": plan}, f"{nom} : {L} x {H}, {os.path.getsize(f) // 1024} + {os.path.getsize(g) // 1024} Ko, {time.time() - t:.1f} s"


if __name__ == "__main__":
    noms = [n for n in CLASSES if not sys.argv[1:] or n in sys.argv[1:]]; os.makedirs(SORTIE, exist_ok=True)
    plan = json.load(open(PLAN, encoding="utf-8")) if os.path.exists(PLAN) else {}
    with ProcessPoolExecutor(3) as ex:
        for nom, p, texte in ex.map(classe, noms):
            plan[nom] = p; print(texte)
    with open(PLAN, "w", encoding="utf-8") as f:
        f.write("{\n" + ",\n".join(f'  {json.dumps(k)}: ' + json.dumps(plan[k], separators=(",", ":")) for k in CLASSES if k in plan) + "\n}\n")
    print(sum(os.path.getsize(os.path.join(SORTIE, f)) for f in os.listdir(SORTIE)) // 1024, "Ko")
