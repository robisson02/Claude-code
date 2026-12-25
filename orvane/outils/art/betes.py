#!/usr/bin/env python3
"""Les bêtes de l'Éleveur (docs/elevage.json) et d'Ella Trouvé (docs/chasse.json) : chacune naît d'une bête déjà peinte, reprise à ses couleurs à elle.

    betes.py [bête…]      écrit art/images/betes/<id>.png ; puis plan_atlas.py et atlas.py mascottes montures
"""
import os, sys
import numpy as np
from PIL import Image

ICI = os.path.dirname(os.path.abspath(__file__)); RACINE = os.path.dirname(os.path.dirname(ICI)); IMAGES = os.path.join(RACINE, "art", "images")
POIDS = np.array([.30, .59, .11], np.float32)


def rvb(h): return np.array([int(h[i:i + 2], 16) for i in (1, 3, 5)], np.float32)
def pas(x, a, b): t = np.clip((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t)


def teinte(c):
    M, m = c.max(-1), c.min(-1); d = np.maximum(M - m, 1e-6); r, g, b = c[..., 0], c[..., 1], c[..., 2]
    h = np.where(M == r, (g - b) / d % 6, np.where(M == g, (b - r) / d + 2, (r - g) / d + 4)) * 60
    return h, (M - m) / np.maximum(M, 1), M / 255


def rampe(L, couleurs):
    """Du plus sombre au plus clair : la lumière du dessin choisit la couleur, son grain reste."""
    t = np.clip(L, 0, 1) * (len(couleurs) - 1); i = np.clip(t.astype(int), 0, len(couleurs) - 2); f = (t - i)[..., None]; k = np.stack([rvb(x) for x in couleurs])
    return k[i] * (1 - f) + k[i + 1] * f


def repeindre(im, regles, garder=()):
    """Chaque règle : { h: (de, à) en degrés, s: (de, à), v: (de, à), zone: (x0, y0, x1, y1), rond: (cx, cy, rx, ry), vers: rampe, force, lum: (bas, haut) de la lumière d'origine, sauf: les mêmes clés }.
    « garder » : des ronds qu'on ne touche pas (les yeux)."""
    p = np.asarray(im.convert("RGBA")).astype(np.float32); c = p[..., :3].copy(); H, W = c.shape[:2]; h, s, v = teinte(c); L = (c @ POIDS) / 255
    y, x = np.mgrid[0:H, 0:W]; x = x / W; y = y / H; abri = np.zeros((H, W), np.float32)
    for cx, cy, rx, ry in garder: abri = np.maximum(abri, 1 - pas(np.hypot((x - cx) / rx, (y - cy) / ry), .85, 1.1))
    sortie = c.copy()

    def masque(r):
        m = np.ones((H, W), np.float32)
        if "h" in r: a, b = r["h"]; ec = np.abs((h - (a + b) / 2 + 180) % 360 - 180); m *= 1 - pas(ec, (b - a) / 2, (b - a) / 2 + 9)
        if "s" in r: m *= pas(s, r["s"][0] - .05, r["s"][0] + .05) * (1 - pas(s, r["s"][1] - .05, r["s"][1] + .05))
        if "v" in r: m *= pas(v, r["v"][0] - .05, r["v"][0] + .05) * (1 - pas(v, r["v"][1] - .05, r["v"][1] + .05))
        if "zone" in r: x0, y0, x1, y1 = r["zone"]; m *= pas(x, x0 - .02, x0 + .02) * (1 - pas(x, x1 - .02, x1 + .02)) * pas(y, y0 - .02, y0 + .02) * (1 - pas(y, y1 - .02, y1 + .02))
        if "rond" in r: cx, cy, rx, ry = r["rond"]; m *= 1 - pas(np.hypot((x - cx) / rx, (y - cy) / ry), .96, 1.03)
        return m

    for r in regles:
        m = masque(r) * (1 - masque(r["sauf"])) if "sauf" in r else masque(r)
        bas, haut = r.get("lum", (.08, .9)); k = m * r.get("force", 1) * (1 - abri)
        sortie = sortie * (1 - k[..., None]) + rampe((L - bas) / (haut - bas), r["vers"]) * k[..., None]
    q = np.concatenate([np.clip(sortie, 0, 255), p[..., 3:]], -1).astype(np.uint8)
    return Image.fromarray(q, "RGBA")


CHOCOLAT = ["#1E0E08", "#472414", "#6E3B22", "#96593A", "#C08A66"]
BLANC = ["#6A5A50", "#B4A496", "#E2D8CA", "#FAF5EC", "#FFFFFF"]
OR = ["#5A3408", "#A86A14", "#E2A62E", "#F8D676"]
BETES = {
    "poussin-sable": ("poussin-d-etoile", [{"h": (12, 58), "s": (.25, 1.1), "vers": ["#3A1E10", "#7A4A28", "#B47C48", "#D9AC78", "#F2DAB6"], "lum": (.1, 1)}]),
    "chat-colat": ("chaton-gateau", [{"h": (12, 52), "s": (.2, 1.1), "vers": CHOCOLAT}, {"h": (12, 60), "s": (-.1, .3), "v": (.72, 1.1), "vers": ["#6E4A36", "#A67C5E", "#D9B894", "#F6E6CE", "#FFF6E6"]}]),
    "souricotta": ("penny-cilline", [{"s": (-.1, 1.1), "sauf": {"h": (5, 62), "s": (.22, 1.1)}, "vers": BLANC, "lum": (.1, .72)}], [(.225, .36, .115, .115), (.535, .37, .12, .12), (.375, .43, .07, .05)]),
    "lapain-d-epices": ("lapain-nain", [{"h": (10, 50), "s": (.35, 1.1), "vers": ["#2A1208", "#5E2E14", "#8E4C22", "#B97440", "#E2AE7C"]}]),
    "chou-ette": ("kirschouette", [{"h": (335, 372), "s": (.4, 1.1), "vers": ["#122808", "#2F5A1A", "#5E9434", "#9CC85C", "#E2F2B4"], "lum": (.02, .42)}, {"h": (10, 40), "s": (.3, 1.1), "v": (0, .66), "vers": ["#1E3A10", "#4A7A2A", "#86B04A", "#CBDD8C"], "lum": (.03, .5)}]),
    "geai-nievre": ("chou-cas", [{"h": (255, 330), "s": (.15, 1.1), "vers": ["#0E1430", "#22397A", "#3F66B4", "#7FA6E0", "#D8E8FA"], "lum": (.04, .6)}]),
    "labradore": ("patou-petit", [{"h": (20, 60), "s": (-.1, .42), "vers": ["#3A1C08", "#7A4416", "#B87A2C", "#DDA24E", "#F6D28C"], "lum": (.15, 1)}, {"h": (20, 60), "s": (.42, 1.1), "zone": (-.1, .08, .4, .42), "vers": ["#3A1C08", "#7A4416", "#A8681E", "#C88A34"], "lum": (.15, 1)}, {"h": (20, 60), "s": (.42, 1.1), "zone": (.62, .1, 1.1, .42), "vers": ["#3A1C08", "#7A4416", "#A8681E", "#C88A34"], "lum": (.15, 1)}]),
    "porc-epice": ("herisson-saucisson", [{"h": (335, 385), "s": (.15, 1.1), "vers": ["#2E1206", "#7A3310", "#C4641E", "#EC9A44", "#FCD690"]}]),
    "salamenthe": ("salamande", [{"h": (10, 55), "s": (.2, 1.1), "vers": ["#0C3A2A", "#257A5A", "#58B48A", "#A2DEC0", "#EAFAEE"], "lum": (.08, .85)}]),
    "merle-ingue": ("rouge-gorge-des-gorges", [{"s": (-.1, 1.1), "vers": BLANC, "lum": (.06, .5)}, {"zone": (.04, .12, .24, .26), "v": (-.1, .4), "vers": OR, "lum": (.03, .3)}, {"zone": (-.1, .86, 1.1, 1.1), "vers": OR, "lum": (.02, .5)}], [(.36, .16, .05, .05), (.1, .15, .045, .05)]),
    "fennec-plus-ultra": ("fennectar", [{"h": (8, 55), "s": (.25, 1.1), "vers": ["#2A2440", "#6E6890", "#B4B0CC", "#E8E6F2", "#FFFFFF"], "lum": (.08, .82)}]),
    "ane-anis": ("tubermule", [{"h": (14, 45), "s": (.25, 1.1), "sauf": {"zone": (.5, .3, .8, .66), "v": (-.1, .62)}, "vers": ["#24222C", "#55525F", "#8D8996", "#BFBBC4", "#ECE8EC"]}, {"h": (60, 150), "s": (.2, 1.1), "vers": ["#3E4A10", "#8A9A2C", "#C6D45A", "#EAF2A4"], "lum": (.08, .7)}]),
    "cheval-de-trevise": ("cheval-de-frisee", [{"h": (55, 130), "s": (.18, 1.1), "vers": ["#2E0818", "#64142E", "#96284A", "#C86A82", "#F9E9E4"], "lum": (.12, 1)}]),
    "chamoka": ("chameau-mille", [{"h": (25, 50), "s": (.3, 1.1), "vers": CHOCOLAT}]),
    "escargot-de-bourgogne": ("escarmagot", [{"rond": (.655, .4, .355, .415), "s": (-.1, 1.1), "sauf": {"h": (28, 45), "s": (.66, 1.1)}, "vers": ["#26060E", "#5E1424", "#96324A", "#C87A7E", "#F0CCC0"], "lum": (.05, .8)}]),
    "elephant-de-porcelaine": ("elephondant", [{"h": (330, 400), "s": (.1, 1.1), "vers": ["#1F3F86", "#7E9ED4", "#D3E0F2", "#F6F9FD", "#FFFFFF"], "lum": (.04, .5)}]),
    "cygnature": ("cygne-exterieur-de-richesse", [{"h": (35, 62), "s": (.15, 1.1), "sauf": {"zone": (-.1, -.1, .4, .115)}, "vers": ["#08080E", "#1E1C28", "#36324A", "#5E5876", "#A49CBC"], "lum": (.1, 1.05)}]),
    # Les deux bêtes d'Ella Trouvé (docs/chasse.json)
    "fin-limonier": ("chien-de-garde-manger", [
        {"h": (10, 38), "s": (.5, 1.1), "sauf": {"zone": (.435, .05, .83, .43)}, "vers": ["#4E3A04", "#A8800C", "#E6C01C", "#FBE652", "#FFF8B4"], "lum": (.05, .56)},
        {"zone": (.46, .14, .64, .4), "s": (.45, 1.1), "sauf": {"h": (26, 45), "v": (-.1, .55)}, "vers": ["#4A4204", "#B8A80E", "#F0E02E", "#FFF68A"], "lum": (.04, .5)},
        {"zone": (.64, .14, .8, .4), "s": (.3, 1.1), "sauf": {"h": (26, 45), "v": (-.1, .5)}, "vers": ["#1E3A06", "#4E8212", "#9AC82E", "#E0F28A"], "lum": (.02, .4)},
    ], [(.115, .125, .035, .04), (.245, .125, .04, .045), (.135, .19, .055, .045), (.155, .33, .06, .1), (.21, .28, .07, .06)]),
    "groin-de-folie": ("sanglier-chantilly", [
        {"s": (-.1, .42), "v": (.28, 1.1), "sauf": {"zone": (.02, .82, .2, .9)}, "vers": ["#0B0504", "#1D110D", "#33211A", "#4C3429", "#8A6A54"], "lum": (.25, 1.04)},
        {"zone": (.16, -.05, 1.05, .56), "v": (-.1, .45), "s": (.35, 1.1), "sauf": {"zone": (.1, .44, .42, .6)}, "vers": ["#6E4408", "#B87C18", "#E8B33A", "#FCE08A"], "lum": (.02, .34)},
    ], [(.335, .553, .05, .032), (.152, .553, .03, .03)]),
}


def fabriquer(id):
    source, regles, *garder = BETES[id]
    im = repeindre(Image.open(os.path.join(IMAGES, "monstres", source + ".png")), regles, *garder)
    im.save(os.path.join(IMAGES, "betes", id + ".png")); return id


if __name__ == "__main__":
    os.makedirs(os.path.join(IMAGES, "betes"), exist_ok=True)
    for id in sys.argv[1:] or BETES: print(fabriquer(id))
