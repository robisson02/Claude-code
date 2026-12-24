#!/usr/bin/env python3
"""Assemble les images découpées (art/images/) en atlas pour le jeu : public/ressources/atlas/<nom>.webp, et leur plan src/rendu/atlas.json.

    atlas.py [nom…] [--liste art/atlas.json]

La liste donne, pour chaque atlas : { "cote": 2048, "images": [ { "nom", "source": "monstres/vivaloup", "haut": 270 } … ] }.
Plan : { atlas: { "l": largeur, "h": hauteur, "i": { nom: [x, y, l, h, pied_x, base] } } } ; pied_x : milieu de l'appui, base : largeur de l'appui (une image composée porte les siens, composer.py).
"""
import argparse, json, os, sys
from concurrent.futures import ProcessPoolExecutor
import numpy as np
from PIL import Image

ICI = os.path.dirname(os.path.abspath(__file__)); RACINE = os.path.dirname(os.path.dirname(ICI))
IMAGES = os.path.join(RACINE, "art", "images"); SORTIE = os.path.join(RACINE, "public", "ressources", "atlas"); PLAN = os.path.join(RACINE, "src", "rendu", "atlas.json")
MARGE = 3


def defranger(im, bande=3.2):
    """Efface le liseré rose laissé par un fond magenta : au bord, le rose ne dépasse pas celui de l'intérieur tout proche."""
    from scipy import ndimage as nd
    p = np.asarray(im).astype(np.float32); a = p[..., 3]; plein = a > 200
    if plein.sum() < 100: return im
    d = nd.distance_transform_edt(plein); sur = d > bande
    if not sur.any(): return im
    ij = nd.distance_transform_edt(~sur, return_distances=False, return_indices=True)
    ref = p[ij[0], ij[1], :3]; rose = np.minimum(p[..., 0], p[..., 2]) - p[..., 1]; rref = np.minimum(ref[..., 0], ref[..., 2]) - ref[..., 1]
    exces = np.where(~sur & (a > 0), np.clip(rose - np.maximum(rref, 0) - 3, 0, None), 0)
    p[..., 0] -= exces * .92; p[..., 2] -= exces * .92; p[..., 1] += exces * .10
    # le tout premier pixel, souvent trop clair, prend un peu de la couleur intérieure
    k = np.clip((1.6 - d) / 1.6, 0, 1)[..., None] * (a[..., None] > 0) * .45; p[..., :3] = p[..., :3] * (1 - k) + ref * k
    return Image.fromarray(np.clip(p, 0, 255).astype(np.uint8), "RGBA")


def rogner(im):
    a = np.asarray(im)[..., 3]; ys, xs = np.where(a > 10)
    return im.crop((xs.min(), ys.min(), xs.max() + 1, ys.max() + 1)) if len(xs) else im


def appui(im):
    """Milieu et largeur de ce qui touche le sol : les 9 % du bas de la silhouette."""
    a = np.asarray(im)[..., 3] > 110; h = a.shape[0]; bas = a[int(h * .91):]
    xs = np.where(bas.any(0))[0]
    if not len(xs):
        return im.width // 2, im.width // 2
    return int((xs.min() + xs.max()) / 2), int(xs.max() - xs.min() + 1)


def charger(e):
    im = Image.open(os.path.join(IMAGES, e["source"] + ".png")); pied = im.info.get("pied"); im = im.convert("RGBA") if e.get("entier") else rogner(im.convert("RGBA")); h = e.get("haut")
    if e["source"].split("/")[0] in ("monstres", "boss"): im = defranger(im)
    if e.get("cote"):                                      # icône : tient dans un carré
        k = min(e["cote"] / im.width, e["cote"] / im.height); taille = (max(1, round(im.width * k)), max(1, round(im.height * k)))
    else:
        k = min(1.0, h / im.height) if h else 1.0; taille = (max(1, round(im.width * k)), max(1, round(im.height * k)))
    if taille != im.size:
        p = np.asarray(im).astype(np.float32); p[..., :3] *= p[..., 3:] / 255            # réduction sur couleurs prémultipliées
        c = [Image.fromarray(p[..., i]).resize(taille, Image.LANCZOS) for i in range(4)]; p = np.stack([np.asarray(x) for x in c], -1)
        al = np.clip(p[..., 3:], 0, 255); p[..., :3] = np.where(al > .5, p[..., :3] * 255 / np.maximum(al, .5), 0); p[..., 3:] = al
        im = Image.fromarray(np.clip(p + .5, 0, 255).astype(np.uint8), "RGBA")
    return e["nom"], im, [float(v) for v in pied.split()] if pied else None


def ranger(boites, L, H):
    """MaxRects, au plus petit côté restant. Renvoie les places, ou None."""
    libres = [(0, 0, L, H)]; places = {}
    for nom, w, h in sorted(boites, key=lambda b: (-max(b[1], b[2]), -min(b[1], b[2]))):
        mieux = None
        for (x, y, l, t) in libres:
            if w <= l and h <= t:
                s = (min(l - w, t - h), max(l - w, t - h))
                if mieux is None or s < mieux[0]:
                    mieux = (s, x, y)
        if mieux is None:
            return None
        _, X, Y = mieux; places[nom] = (X, Y); neuf = []
        for (x, y, l, t) in libres:
            if X >= x + l or X + w <= x or Y >= y + t or Y + h <= y:
                neuf.append((x, y, l, t)); continue
            if X > x: neuf.append((x, y, X - x, t))
            if X + w < x + l: neuf.append((X + w, y, x + l - X - w, t))
            if Y > y: neuf.append((x, y, l, Y - y))
            if Y + h < y + t: neuf.append((x, Y + h, l, y + t - Y - h))
        libres = [a for i, a in enumerate(neuf) if not any(j != i and a[0] >= b[0] and a[1] >= b[1] and a[0] + a[2] <= b[0] + b[2] and a[1] + a[3] <= b[1] + b[3] and (a != b or j < i) for j, b in enumerate(neuf))]
    return places


def assembler(arg):
    nom, d = arg; lus = [charger(e) for e in d["images"]]; ims = {n: i for n, i, _ in lus}; pieds = {n: p for n, _, p in lus}; boites = [(n, i.width + MARGE * 2, i.height + MARGE * 2) for n, i in ims.items()]
    aire = sum(w * h for _, w, h in boites); tailles = sorted({(l, h) for l in (512, 1024, 2048, 4096) for h in (512, 1024, 2048, 4096) if l / h in (.5, 1, 2)}, key=lambda t: (t[0] * t[1], abs(t[0] - t[1])))
    for L, H in tailles:
        if L * H < aire or max(L, H) > d.get("max", 2048):
            continue
        p = ranger(boites, L, H)
        if p:
            break
    else:
        return nom, None, f"{nom} : trop d'images pour un atlas ({aire} px)"
    o = Image.new("RGBA", (L, H), (0, 0, 0, 0)); plan = {}
    for n, i in ims.items():
        x, y = p[n]; o.paste(i, (x + MARGE, y + MARGE)); px, base = (round(pieds[n][0] * i.width), max(4, round(pieds[n][1] * i.width))) if pieds[n] else appui(i); plan[n] = [x + MARGE, y + MARGE, i.width, i.height, px, base]
    f = os.path.join(SORTIE, nom + ".webp"); o.save(f, quality=d.get("qualite", 88), method=6, alpha_quality=92, exact=False)
    return nom, {"l": L, "h": H, "i": plan}, f"{nom} : {L} x {H}, {len(ims)} images, rempli à {100 * aire // (L * H)} %, {os.path.getsize(f) // 1024} Ko"


if __name__ == "__main__":
    a = argparse.ArgumentParser(); a.add_argument("noms", nargs="*"); a.add_argument("--liste", default=os.path.join(RACINE, "art", "atlas.json")); o = a.parse_args()
    L = json.load(open(o.liste, encoding="utf-8")); os.makedirs(SORTIE, exist_ok=True)
    plan = json.load(open(PLAN, encoding="utf-8")) if os.path.exists(PLAN) else {}
    faux = False
    with ProcessPoolExecutor(3) as ex:
        for nom, p, texte in ex.map(assembler, [(n, d) for n, d in L.items() if not o.noms or n in o.noms]):
            print(texte)
            if p: plan[nom] = p
            else: faux = True
    plan = {k: plan[k] for k in sorted(plan) if k in L}
    with open(PLAN, "w", encoding="utf-8") as f:
        f.write("{\n" + ",\n".join(f'  {json.dumps(k)}: ' + json.dumps(v, ensure_ascii=False, separators=(",", ":")) for k, v in plan.items()) + "\n}\n")
    sys.exit(1 if faux else 0)
