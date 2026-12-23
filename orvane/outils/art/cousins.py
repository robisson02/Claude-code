#!/usr/bin/env python3
"""Décors de zone pas encore peints : on emprunte un décor commun de même famille, teinté aux couleurs de la zone.

    cousins.py [zone…]      écrit art/images/cousins/<id>.png ; un décor peint (art/images/decors/<id>.png) l'emporte toujours (plan_atlas.py)
"""
import glob, json, os, re, sys
from concurrent.futures import ProcessPoolExecutor
import numpy as np
from PIL import Image

ICI = os.path.dirname(os.path.abspath(__file__)); RACINE = os.path.dirname(os.path.dirname(ICI)); IMAGES = os.path.join(RACINE, "art", "images")
# (mots du descriptif, cousins possibles du plus petit au plus grand)
FAMILLES = [
    (r"\b(house|inn|cottage|hut|cabin|chalet|shop|stable|tavern|building|tent|yurt|shack|workshop|barn|kiosk)\b", ["etal", "maison-normande"]),
    (r"\b(well|fountain|basin)\b", ["puits"]),
    (r"\b(stall|counter|market|booth)\b", ["etal"]),
    (r"\b(cart|wagon|barrow|sled|trolley)\b", ["chariot"]),
    (r"\b(lamp|lantern|lamppost|candle|torch|light)\b", ["torche", "lanterne"]),
    (r"\b(sign|signpost|board|poster|panel|menu)\b", ["pancarte"]),
    (r"\b(oven|furnace|stove|chimney)\b", ["four-pain"]),
    (r"\b(fence|railing|gate)\b", ["cloture"]),
    (r"\b(wall|rampart|bricks?)\b", ["mur-pierres"]),
    (r"\b(hay|bale|straw|sheaf|haystack)\b", ["meule-paille"]),
    (r"\b(barrel|keg|jar|jug|amphora|pot|cauldron|vat|drum|can|tin|bottle)\b", ["tonneau"]),
    (r"\b(crate|crates|box|boxes|chest|sack|bag|pallet|suitcase)\b", ["sacs", "caisses"]),
    (r"\b(column|pillar|stalagmite|stalactite|obelisk|totem|tower|pole|post)\b", ["colonne", "pilier"]),
    (r"\b(grave|tomb|tombstone|coffin|skull)\b", ["tombe"]),
    (r"\b(reeds?|rushes|cattails?)\b", ["roseaux"]),
    (r"\b(tree|palm|oak|pine|fir|willow|trunk|mangrove|orchard|birch|beech)\b", ["haie", "pommier"]),
    (r"\b(hedge|bush|shrub|vine|vineyard|thicket|bramble)\b", ["haie"]),
    (r"\b(flowers?|blossoms?|daisies|petals|bloom)\b", ["fleurs-champs"]),
    (r"\b(grass|tuft|herbs?|moss|fern|clump|sprouts?|weeds?|leaves|leaf)\b", ["touffe-herbe"]),
    (r"\b(pebbles?|gravel|shells?|crumbs?)\b", ["cailloux-fougere"]),
    (r"\b(rock|rocks|boulder|stone|crystal|cliff|cheese|bread|ice|slab|block|mound|heap|pile|iceberg|coral)\b", ["cailloux-fougere", "rochers"]),
    (r"\b(bench|table|stool|chair)\b", ["banc"]),
]
DEFAUT = {"obstacle": ["rochers"], "ambiance": ["touffe-herbe"], "village": ["etal"], "donjon": ["porte-salle"], "remarquable": ["four-banal"]}


def rvb(h): return np.array([int(h[i:i + 2], 16) for i in (1, 3, 5)], np.float32)


def choisir(d):
    v = d.get("visuel", "").lower(); mieux = None
    for motif, cousins in FAMILLES:
        m = re.search(motif, v)
        if m and (mieux is None or m.start() < mieux[0]): mieux = (m.start(), cousins)
    c = mieux[1] if mieux else DEFAUT.get(d.get("usage"), ["rochers"])
    return c[-1] if d.get("hauteur", 1) >= 1.3 else c[0]


def fabriquer(a):
    ident, cousin, palette, graine = a
    im = Image.open(os.path.join(IMAGES, "decors", cousin + ".png")).convert("RGBA"); p = np.asarray(im).astype(np.float32); c = p[..., :3]
    L = (c @ np.array([.30, .59, .11], np.float32))[..., None] / 255
    ombre, dom, appui, accent = (rvb(palette[k]) for k in ("ombre", "dominante", "appui", "accent"))
    # rampe : ombre de la zone → couleur d'appui → dominante → lumière chaude
    clair = dom + (255 - dom) * .55; t = L ** .92 * 3; r = np.where(t < 1, ombre + (appui - ombre) * np.clip(t, 0, 1), np.where(t < 2, appui + (dom - appui) * np.clip(t - 1, 0, 1), dom + (clair - dom) * np.clip(t - 2, 0, 1)))
    # les couleurs vives de l'original tirent un peu vers l'accent
    sat = (c.max(-1) - c.min(-1))[..., None] / 255; k = .62
    o = c * (1 - k) + r * k; o = o + (accent - o) * np.clip(sat - .45, 0, .4) * .5
    if graine & 1: p = p[:, ::-1]; o = o[:, ::-1]
    p = np.concatenate([np.clip(o, 0, 255), p[..., 3:]], -1).astype(np.uint8)
    Image.fromarray(p, "RGBA").save(os.path.join(IMAGES, "cousins", ident + ".png")); return f"{ident} ← {cousin}"


if __name__ == "__main__":
    os.makedirs(os.path.join(IMAGES, "cousins"), exist_ok=True); travaux = []
    for f in sorted(glob.glob(os.path.join(RACINE, "docs", "casting", "*.json"))):
        z = json.load(open(f, encoding="utf-8")); nom = os.path.basename(f)[:-5]
        if nom[0] == "_" or (sys.argv[1:] and nom not in sys.argv[1:]): continue
        for i, d in enumerate(z.get("decors", [])):
            if not os.path.exists(os.path.join(IMAGES, "decors", d["id"] + ".png")): travaux.append((d["id"], choisir(d), z["palette"], i))
        for i, d in enumerate(z.get("recoltes", [])):
            if not os.path.exists(os.path.join(IMAGES, "decors", d["id"] + ".png")):
                c = choisir({**d, "hauteur": .7, "usage": "ambiance"}); travaux.append((d["id"], c, z["palette"], i))
    with ProcessPoolExecutor(3) as ex: lignes = list(ex.map(fabriquer, travaux))
    print("\n".join(lignes)); print(len(lignes), "cousins")
