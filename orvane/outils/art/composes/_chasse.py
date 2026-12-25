#!/usr/bin/env python3
"""La chasse aux Tresses d'or : la Malle-Honnête (art/images/monstres/) et l'icône « tresse » (art/images/icones/, icones-hd/), sans rien peindre de neuf.

    _chasse.py [malle-honnete] [tresse] [--vue planche.png]      puis plan_atlas.py, et atlas.py commis icones-objets portraits-…
"""
import math, os, sys
import numpy as np
from PIL import Image, ImageDraw, ImageFilter
sys.path.insert(0, os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
import composer
from composer import IMAGES, _rampe, _source, boule, contourner, recolorier, rvb, sans, taille

SUR = 3


def coller(o, im, x, y, angle=0, ombre=.4):
    """im centrée en (x, y), tournée ; ombre : un peu de noir dessous."""
    if angle: im = im.rotate(angle, Image.BICUBIC, expand=True)
    x, y = round(x - im.width / 2), round(y - im.height / 2)
    if ombre:
        n = Image.new("RGBA", o.size); a = im.getchannel("A").filter(ImageFilter.GaussianBlur(4)).point(lambda v: int(v * ombre)); m = Image.new("RGBA", im.size, (30, 8, 4, 0)); m.putalpha(a); n.paste(m, (x + 2, y + 6), m); o.alpha_composite(n)
    c = Image.new("RGBA", o.size); c.paste(im, (x, y), im); o.alpha_composite(c)


def langue(points, larges, couleur="#E0636E"):
    """Un ruban de chair qui suit les points, plus ou moins large, creusé au milieu."""
    n = 60; P = np.array(points, float); t = np.linspace(0, len(P) - 1, n); xs, ys = np.interp(t, range(len(P)), P[:, 0]), np.interp(t, range(len(P)), P[:, 1])
    for _ in range(9): xs[1:-1], ys[1:-1] = (xs[:-2] + 2 * xs[1:-1] + xs[2:]) / 4, (ys[:-2] + 2 * ys[1:-1] + ys[2:]) / 4
    l = np.interp(np.linspace(0, len(larges) - 1, n), range(len(larges)), larges); dx, dy = np.gradient(xs), np.gradient(ys); q = np.hypot(dx, dy); nx, ny = -dy / q, dx / q
    W, H = 389 * SUR, 460 * SUR; g = Image.new("L", (W, H)); d = ImageDraw.Draw(g); bord = [(x * SUR, y * SUR) for x, y in list(zip(xs + nx * l, ys + ny * l)) + list(zip(xs - nx * l, ys - ny * l))[::-1]]; d.polygon(bord, fill=255)
    bout = (xs[-1], ys[-1], l[-1]); d.ellipse([(bout[0] - bout[2]) * SUR, (bout[1] - bout[2]) * SUR, (bout[0] + bout[2]) * SUR, (bout[1] + bout[2]) * SUR], fill=255)
    a = np.asarray(g.resize((389, 460), Image.LANCZOS), np.float32) / 255; y, x = np.mgrid[0:460, 0:389]; loin = np.full(a.shape, 9e9); cote = np.zeros(a.shape); long = np.zeros(a.shape)
    for i in range(n):
        e = (x - xs[i]) * nx[i] + (y - ys[i]) * ny[i]; r = np.hypot(x - xs[i], y - ys[i]); m = r < loin; loin = np.where(m, r, loin); cote = np.where(m, e / l[i], cote); long = np.where(m, i / n, long)
    lum = .92 + .30 * (1 - np.abs(cote) ** 2) - .34 * np.exp(-(cote / .13) ** 2) - .22 * cote - .25 * (1 - long) ** 2
    return contourner(Image.fromarray(np.dstack([_rampe(rvb(couleur), np.clip(lum, 0, 2)), a * 255]).clip(0, 255).astype(np.uint8), "RGBA"), 1, "#4A1218", .9)


def oeil(d, regard, paupiere, colere):
    """Un œil jaune de roublard, la paupière à mi-course."""
    o = Image.new("RGBA", (d * 2, d * 2)); b = boule(d, "#F6D548", .1); o.alpha_composite(b, (d - b.width // 2, d - b.height // 2)); p = boule(d * .46, "#1E1210", .9); o.alpha_composite(p, (int(d + regard[0] * d * .2 - p.width / 2), int(d + regard[1] * d * .2 - p.height / 2)))
    c = boule(d * 1.06, "#7A4320", .15); k = np.asarray(c).copy(); h, l = k.shape[:2]; y, x = np.mgrid[0:h, 0:l]; k[..., 3] = np.where((y / h) < paupiere + colere * (x / l - .5), k[..., 3], 0); c = Image.fromarray(k, "RGBA")
    o.alpha_composite(c, (d - c.width // 2, d - c.height // 2)); return contourner(o.crop(o.getbbox()), 1, "#2A1208", .95)


def malle_honnete():
    """Le coffre du menu, ouvert sur ce qu'il a pris : des crocs, un air de ne pas y toucher, et une langue qui compte les sous."""
    s = _source("i:menu-coffre"); o = Image.new("RGBA", (389, 460)); o.alpha_composite(s, (0, 40)); croc = recolorier(sans(_source("i:croc")), "#F3E8CC"); croc = croc.crop(croc.getbbox())
    # Le fond de la gueule : l'or s'éteint vers le haut
    p = np.asarray(o).astype(np.float32).copy(); y, x = np.mgrid[0:460, 0:389]; g = Image.new("L", o.size); ImageDraw.Draw(g).polygon([(104, 126), (322, 92), (276, 150), (344, 184), (170, 240), (64, 212)], fill=255); m = np.asarray(g.filter(ImageFilter.GaussianBlur(5)), np.float32) / 255
    f = m * (.30 + .5 * np.clip((205 - y) / 80, 0, 1)); p[..., :3] = p[..., :3] * (1 - f[..., None]) + np.array([58, 12, 16]) * f[..., None]; o = Image.fromarray(p.clip(0, 255).astype(np.uint8), "RGBA")
    # Les dents du haut pendent du couvercle, celles du bas dépassent du bord
    for i in range(7):
        t = i / 6; h = 50 - 12 * abs(t - .35) * 2 + (6 if i % 2 else 0); coller(o, taille(croc, h / croc.height, h / croc.height * 1.05), 122 + t * 176, 126 - t * 28 + h * .42, 4 - i * 2.2, .5)
    for i, (x, y) in enumerate(((84, 222), (112, 230), (140, 238), (196, 238), (228, 230), (314, 208), (338, 200))):
        h = 34 + (6 if i % 2 else 0); coller(o, taille(croc, h / croc.height, h / croc.height * 1.1).transpose(Image.FLIP_TOP_BOTTOM), x, y - h * .34, (3 - i) * 2, .35)
    coller(o, langue([(214, 176), (246, 190), (270, 214), (262, 262), (236, 318), (246, 356)], [20, 30, 34, 31, 27, 17]), 389 / 2, 230, 0, .55)
    # Les yeux, posés sur le couvercle
    coller(o, oeil(62, (.5, .55), .40, -.34), 172, 64, 0, .5); coller(o, oeil(56, (.35, .6), .40, .30), 246, 50, 0, .5)
    return o.crop(o.getbbox())


def tresse():
    """Une brioche tressée, nouée d'un ruban. Rouge : la mie dorée ; bleu : le ruban."""
    o = Image.new("RGBA", (460, 640)); ovale = recolorier(_source("i:oeuf"), "#D8362E", "#A81E1A"); brin = contourner(taille(ovale, .50, .40), 2, "#5A0E0A", .9); n = 6
    for i in range(n):
        k = 1 - .30 * abs(i - 2.3) / 3.2
        for e in (-1, 1): coller(o, taille(brin, k), 230 + e * 48 * k, 96 + i * 76 + (38 if e > 0 else 0), e * 46, .45)
    bout = contourner(taille(ovale, .30, .26), 2, "#5A0E0A", .9); coller(o, bout, 228, 62, 0, 0)
    noeud = sans(_source("i:epis"), "rouge"); noeud = noeud.crop(noeud.getbbox()); coller(o, taille(noeud, 210 / noeud.width), 234, 560, 16, .5)
    o = o.crop(o.getbbox()).rotate(-32, Image.BICUBIC, expand=True); return o.crop(o.getbbox())


if __name__ == "__main__":
    args = [a for a in sys.argv[1:] if not a.startswith("--")]; vue = sys.argv[sys.argv.index("--vue") + 1] if "--vue" in sys.argv else None; ids = [a for a in args if a != vue]; faits = []
    if not ids or "malle-honnete" in ids:
        im = malle_honnete(); im = taille(im, 262 / im.height); im.save(os.path.join(IMAGES, "monstres", "malle-honnete.png")); faits.append(im); print("malle-honnete", im.size)
    if not ids or "tresse" in ids:
        im = tresse(); hd = taille(im, min(368 / im.height, 392 / im.width)); hd.save(os.path.join(IMAGES, "icones-hd", "tresse.png")); taille(im, 146 / max(im.size)).save(os.path.join(IMAGES, "icones", "tresse.png")); faits += [hd, recolorier(hd, "#E8B23A", "#B23A2E")]; print("tresse", hd.size)
    if vue:
        o = Image.new("RGB", (sum(i.width + 24 for i in faits) + 260, 420), "#6E8562"); x = 12
        for im in faits: o.paste(im, (x, 410 - im.height), im); x += im.width + 24
        for im in faits: p = taille(im, 74 / im.height); o.paste(p, (x, 200 + 80 * (faits.index(im) - 1)), p)
        o.save(vue); print(vue, o.size)
