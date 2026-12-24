#!/usr/bin/env python3
"""Signes de secrets composés avec des images déjà peintes : art/images/decors/secret-<zone>-<nom>.png (plan_atlas.py les range dans d-<zone>).

    secrets.py [vue.png]
"""
import colorsys, os, sys
import numpy as np
from PIL import Image, ImageDraw, ImageFilter

ICI = os.path.dirname(os.path.abspath(__file__)); RACINE = os.path.dirname(os.path.dirname(ICI)); IMAGES = os.path.join(RACINE, "art", "images")


def image(source, k=1.0, angle=0):
    im = Image.open(os.path.join(IMAGES, source + ".png")).convert("RGBA")
    if k != 1: im = im.resize((round(im.width * k), round(im.height * k)), Image.LANCZOS)
    return im.rotate(angle, Image.BICUBIC, expand=True) if angle else im


def teindre(im, couleur, hue=(-32, 9), sat=.5):
    """Le rouge peint devient `couleur`, avec ses ombres et ses lumières."""
    p = np.asarray(im).astype(np.float32); c = p[..., :3]; M, m = c.max(-1), c.min(-1); d = np.maximum(M - m, 1e-3); r, v, b = c[..., 0], c[..., 1], c[..., 2]
    h = np.where(M == r, (v - b) / d, np.where(M == v, 2 + (b - r) / d, 4 + (r - v) / d)) * 60; h = np.where(h > 180, h - 360, h)
    w = ((h > hue[0]) & (h < hue[1]) & (d / np.maximum(M, 1) > sat)).astype(np.float32)
    w = np.asarray(Image.fromarray((w * 255).astype(np.uint8)).filter(ImageFilter.GaussianBlur(.8))).astype(np.float32)[..., None] / 255
    L = (c @ np.array([.3, .59, .11], np.float32))[..., None] / 255 / .30; t = np.array([int(couleur[i:i + 2], 16) for i in (1, 3, 5)], np.float32)
    peint = np.where(L < 1, t * L ** .8, t + (255 - t) * np.clip((L - 1) * .55, 0, .85))
    o = p.copy(); o[..., :3] = c * (1 - w) + peint * w
    return Image.fromarray(np.clip(o, 0, 255).astype(np.uint8), "RGBA")


def excali_beurre():
    """Une grosse motte de beurre sur sa planche, et un manche doré qui en dépasse."""
    motte = teindre(image("icones/beurre-motte", 1.7), "#F2CE63"); couteau = image("habits/couteau", .62)
    couteau = teindre(couteau, "#EDB52E")
    # On ne garde que le manche et un doigt de lame ; tête en bas, un peu de travers
    manche = couteau.crop((0, round(couteau.height * .50), couteau.width, couteau.height)).rotate(180 - 9, Image.BICUBIC, expand=True)
    haut = 118; toile = Image.new("RGBA", (motte.width, motte.height + haut)); x = round(motte.width * .53 - manche.width / 2); y = haut + round(motte.height * .27) - manche.height + 6
    toile.alpha_composite(motte, (0, haut)); toile.alpha_composite(manche, (x, y))
    # Le beurre remonte un peu autour de la lame
    bourrelet = Image.new("RGBA", toile.size); d = ImageDraw.Draw(bourrelet); cx, cy = x + manche.width * .46, y + manche.height - 5
    d.ellipse((cx - 27, cy - 5, cx + 27, cy + 12), fill=(196, 146, 44, 255)); d.ellipse((cx - 25, cy - 7, cx + 25, cy + 8), fill=(250, 222, 130, 255)); d.ellipse((cx - 17, cy - 7, cx + 15, cy + 1), fill=(214, 168, 66, 255))
    toile.alpha_composite(bourrelet.filter(ImageFilter.GaussianBlur(1.1)))
    dessus = manche.crop((0, 0, manche.width, manche.height - 9)); toile.alpha_composite(dessus, (x, y))
    return toile


SIGNES = {"secret-grand-etal-excali-beurre": excali_beurre}

if __name__ == "__main__":
    l = []
    for nom, f in SIGNES.items():
        im = f(); im = im.crop(im.getbbox()); im.save(os.path.join(IMAGES, "decors", nom + ".png")); l.append(im); print(nom, im.size)
    if len(sys.argv) > 1:
        o = Image.new("RGBA", (sum(i.width + 20 for i in l), max(i.height for i in l) + 20), (110, 130, 100, 255)); x = 10
        for i in l: o.alpha_composite(i, (x, o.height - 10 - i.height)); x += i.width + 20
        o.save(sys.argv[1])
