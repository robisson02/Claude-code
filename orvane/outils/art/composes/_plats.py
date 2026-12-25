#!/usr/bin/env python3
"""Les plats du jeu, un dessin par sorte : pains, soupes, plats chauds et doses d'épices (art/images/icones/ et icones-hd/), sans rien peindre de neuf.

    _plats.py [forme…] [--vue planche.png]      puis plan_atlas.py, et atlas.py icones-plats

Le rouge pur prend la première couleur de l'objet (la croûte, la soupe, la garniture), le bleu pur la seconde (la vaisselle, le ruban, un manche) ; tout le reste garde sa couleur.
"""
import functools, math, os, random, sys
import numpy as np
from PIL import Image, ImageDraw, ImageFilter
sys.path.insert(0, os.path.dirname(os.path.dirname(os.path.abspath(__file__)))); sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from composer import IMAGES, LUM, Scene, _grain, _rampe, _relief, _source, _tsv, boule, contourner, fil, flaque, napper, prendre, recolorier, rvb, sans, saupoudrer, strates, taille, tranche
import _sorts
_foret = __import__("importlib").import_module("foret-noire")

ROUGE, CLAIR, FONCE, BLEU = "#B3291B", "#C8402C", "#8E1F14", "#1450A0"
CROUTE, DORE, MIE, BRUN, FROMAGE, VERT = "#C1802F", "#DDA04A", "#F6E6C0", "#80531F", "#F2B93A", "#5E9A3A"


# ---------------------------------------------------------------------------------------------------------------------
# Matières et vaisselle
# ---------------------------------------------------------------------------------------------------------------------
def fige(im):
    """Garde sa couleur : ce qui tirait sur le rouge ou le bleu que le jeu recolore est poussé juste à côté."""
    a = np.asarray(im).astype(np.float32).copy(); c = a[..., :3]; h, s, M = _tsv(c); m = c.min(-1); d = M - m; q = np.where(h < 0, h + 360, h)
    brun = (h > -40) & (h < 28.5) & (s > .12); c[brun] = np.stack([M, m + d * 29.5 / 60, m], -1)[brun]
    froid = (q > 183) & (q < 225) & (s > .14); c[froid] = np.stack([m, m + d * .985, M], -1)[froid]; mauve = (q >= 225) & (q < 267) & (s > .14); c[mauve] = np.stack([m + d * .47, m, M], -1)[mauve]
    a[..., :3] = c; return Image.fromarray(a.clip(0, 255).astype(np.uint8), "RGBA")


def sombre(couleur, k=.30): return "#%02X%02X%02X" % tuple(int(v * k) for v in rvb(couleur))
def tourne(im, a): im = im.rotate(a, Image.BICUBIC, expand=True); return im.crop(im.getbbox())
def P(nom, large=None, c1=None, c2=None, **k): return fige(prendre(nom, large=large, c1=c1, c2=c2, **k))


def pate(l, h, formes, couleur, rayon=.30, graine=1, grain=.10, lum=1.0, trait=3):
    """Une matière molle et bombée. formes, en parts de l × h : ('e', x0, y0, x1, y1), ('r', x0, y0, x1, y1, arrondi) ou ('p', [(x, y)…]) ; '-e', '-r' et '-p' creusent."""
    l, h, K = round(l), round(h), 3; g = Image.new("L", (l * K, h * K)); d = ImageDraw.Draw(g)
    for f in formes:
        plein = 0 if f[0][0] == "-" else 255
        if f[0][-1] == "p": d.polygon([(x * l * K, y * h * K) for x, y in f[1]], fill=plein); continue
        b = [f[1] * l * K, f[2] * h * K, f[3] * l * K, f[4] * h * K]
        if f[0][-1] == "e": d.ellipse(b, fill=plein)
        else: d.rounded_rectangle(b, radius=f[5] * l * K, fill=plein)
    m = np.asarray(g.resize((l, h), Image.LANCZOS)); lu = _relief(np.pad(m > 128, 2), max(l, h) * rayon)[2:-2, 2:-2] * _grain(h, l, graine, grain) * lum
    im = Image.fromarray(np.dstack([_rampe(rvb(couleur), np.clip(lu, 0, 2)), m]).clip(0, 255).astype(np.uint8), "RGBA"); return contourner(im, trait, sombre(couleur)) if trait else im


@functools.lru_cache(None)
def tourner(l, h, profil, couleur, aplati=.34, brillant=.5, grain=.06, graine=1):
    """Un solide tourné, vu d'un peu haut. profil : les rayons du haut vers le bas, en parts de la demi-largeur. Rend l'image et l'ellipse du dessus (x, y, rx, ry)."""
    R = l / 2; n = int(h) + 1; t = np.linspace(0, 1, n); u = np.linspace(0, 1, len(profil)); r = np.interp(t, u, profil); k = max(1, n // (len(profil) * 3))
    r = np.convolve(np.pad(r, k, "edge"), np.ones(2 * k + 1) / (2 * k + 1), "valid") * R; y0 = r[0] * aplati + 4; W, H = int(l) + 8, int(max(y0 + t * h + r * aplati)) + 5
    y, x = np.mgrid[0:H, 0:W].astype(np.float32); x = x - W / 2; T = np.full((H, W), -1.0); U = np.zeros((H, W)); F = np.zeros((H, W))
    for i in range(n - 1, -1, -1):
        if r[i] < 1.5: continue
        e = (x / r[i]) ** 2 + ((y - y0 - t[i] * h) / (r[i] * aplati)) ** 2 <= 1; T[e] = t[i]; U[e] = x[e] / r[i]; F[e] = np.where(y[e] >= y0 + t[i] * h, 1, -1)
    pente = np.gradient(r) / max(h / (n - 1), 1e-3); p = np.interp(T, t, pente); c = 1 / np.sqrt(1 + p * p); z = np.sqrt(np.clip(1 - U * U, 0, 1)); lu = .42 + .95 * (-.45 * U * c + .60 * F * z * c + .62 * p * c)
    dessus = T == 0; lu = np.where(dessus, 1.05, lu) * _grain(H, W, graine, grain); e = np.exp(-((U + .52) / .10) ** 2 - ((T - .24) / .16) ** 2) * brillant * (F > 0) * ~dessus
    co = _rampe(rvb(couleur), np.clip(lu, .12, 2)); co = co * (1 - e[..., None]) + 255 * e[..., None]; a = np.asarray(Image.fromarray(((T >= 0) * 255).astype(np.uint8)).filter(ImageFilter.GaussianBlur(.8)))
    return Image.fromarray(np.dstack([co, a]).clip(0, 255).astype(np.uint8), "RGBA"), (W / 2, y0, r[0], r[0] * aplati)


class Recipient:
    """Un bol, une marmite, une assiette : `fond` d'abord, ce qu'il contient, puis `devant`, qui en cache le pied."""
    def __init__(self, l, h, profil, couleur=BLEU, contenu=None, aplati=.34, bord=.055, creux=.20, graine=1, brillant=.5):
        im, (cx, cy, rx, ry) = tourner(l, h, tuple(profil), couleur, aplati, brillant); a = np.asarray(im).astype(np.float32).copy(); H, W = a.shape[:2]; y, x = np.mgrid[0:H, 0:W]; u, v = (x - cx) / rx, (y - cy) / ry; q = np.hypot(u, v)
        b = bord; gros = np.clip((q - (1 - b)) * rx / 1.5, 0, 1) * (q <= 1.01); lu = 1.16 - .30 * u - .10 * v + .25 * np.exp(-((q - 1 + b / 2) / (b * .28)) ** 2); anneau = _rampe(rvb(couleur), np.clip(lu, 0, 2))
        dedans = _rampe(rvb(couleur), np.clip(.70 + .34 * u - .34 * v, .1, 2)); w = (q < 1)[..., None]; a[..., :3] = np.where(w, dedans * (1 - gros[..., None]) + anneau * gros[..., None], a[..., :3])
        self.rx, self.ry = rx * (1 - b) * (1 - creux * .28), ry * (1 - b) * (1 - creux * .28); by = cy + creux * ry
        if contenu:
            qq = np.hypot((x - cx) / self.rx, (y - by) / self.ry); m = np.clip((1 - qq) * self.ry / 1.4, 0, 1) * (q < 1 - b); lu = (.98 - .20 * (x - cx) / rx - .10 * (y - by) / ry + .30 * np.exp(-((qq - .93) / .035) ** 2) + .16 * np.exp(-(((x - cx) / rx + .34) / .26) ** 2 - (((y - by) / ry + .30) / .20) ** 2)) * _grain(H, W, graine + 3, .05)
            a[..., :3] = a[..., :3] * (1 - m[..., None]) + _rampe(rvb(contenu), np.clip(lu, 0, 2)) * m[..., None]
        plein = Image.fromarray(a.clip(0, 255).astype(np.uint8), "RGBA"); d = a.copy(); d[..., 3] *= np.where(q < 1, gros * np.clip((v + .12) * 6, 0, 1), 1); self.fond = contourner(plein, 3, sombre(couleur)); av = Image.new("RGBA", self.fond.size)
        av.paste(Image.fromarray(d.clip(0, 255).astype(np.uint8), "RGBA"), ((self.fond.width - W) // 2, (self.fond.height - H) // 2)); self.devant = av; self.y = self.fond.height - (self.fond.height - H) / 2 - by; self.bord = self.fond.height - (self.fond.height - H) / 2 - cy; self.l = l

    def poser(self, s, x=0, y=0): self.x0, self.y0 = x, y; s.pose(self.fond, x, y, .35); return self
    def ici(self, u, v): return self.x0 + u * self.rx, self.y0 + self.y + v * self.ry
    def dans(self, s, im, u, v, ombre=.35, ancre="bas"): s.pose(im, *self.ici(u, v), ombre, ancre); return self
    def fermer(self, s): s.pose(self.devant, self.x0, self.y0, 0); return self


BOL = (1, .985, .93, .82, .64, .46, .43)
def bol(l=540, h=240, contenu=ROUGE, **k): return Recipient(l, h, BOL, contenu=contenu, **k)
def assiette(l=600, couleur=BLEU, h=34, contenu="#F3EAD8", aplati=.42, bord=.15): return Recipient(l, h, (1, .93, .72, .60), couleur, contenu, aplati, bord, .06, brillant=0)
def anses(s, r, k=.15, couleur=BLEU, y=None, haut=1.0):
    """Deux oreilles, de part et d'autre du bord."""
    d = r.l * k; yy = r.y0 + (y if y is not None else r.bord - r.ry * .30)
    for e in (-1, 1): trait(s, [(r.x0 + e * r.l * .470, yy + d * .40 * haut), (r.x0 + e * (r.l * .485 + d * .44), yy + d * .44 * haut), (r.x0 + e * (r.l * .485 + d * .72), yy + d * .10 * haut), (r.x0 + e * (r.l * .485 + d * .46), yy - d * .30 * haut), (r.x0 + e * r.l * .455, yy - d * .44 * haut)], couleur, d * .27)


def couvercle(l, h, couleur=BLEU, bouton="#E2B44C"):
    """Un dôme et son bouton."""
    s = Scene(int(l * 1.5), int(l * 1.2)); im, _ = tourner(l, h, (.05, .30, .55, .76, .90, .97, 1), couleur, .34, .6); s.pose(contourner(im, 3, sombre(couleur)), 0, 0); s.pose(boule(l * .13, bouton, .8), 0, im.height * .93, .3, "centre"); return s.im.crop(s.im.getbbox())


def vapeur(s, x, y, h=170, n=3):
    """Quelques rubans de vapeur, à peine."""
    K = 2; g = Image.new("L", (s.im.width * K, s.im.height * K)); d = ImageDraw.Draw(g)
    for i in range(n):
        X = x + (i - (n - 1) / 2) * h * .36; q = [((s.ox + X + math.sin(t / 26 * 6.2 + i * 1.3) * h * .075) * K, (s.oy - y - h * t / 26 * (1 - .18 * (i % 2))) * K) for t in range(27)]
        for a, b in zip(q, q[1:]): k = q.index(a) / 26; d.line([a, b], fill=int(190 * math.sin(k * math.pi) ** .7), width=int(h * .085 * K * (1 - .4 * k)))
    g = g.resize(s.im.size, Image.LANCZOS).filter(ImageFilter.GaussianBlur(h * .022)); v = Image.new("RGBA", s.im.size, (255, 253, 246, 0)); v.putalpha(g); s.im.alpha_composite(v); return s


def trait(s, pts, couleur, epais, bouts=None, brillant=.5):
    """Un boudin lisse, à bouts ronds : anse, coulure, manche, ruban de crème. `bouts` : l'épaisseur au dernier point."""
    K = 2; m = epais * 1.2 + 6; X = [x for x, _ in pts]; Y = [y for _, y in pts]; x0, y1 = min(X) - m, max(Y) + m; W, H = int(max(X) + m - x0), int(y1 - min(Y) + m); g = Image.new("L", (W * K, H * K)); d = ImageDraw.Draw(g); q = []
    for a, b, c, e in zip([pts[0]] + pts[:-2], pts[:-1], pts[1:], pts[2:] + [pts[-1]]):
        for i in range(14): t = i / 14; q.append(tuple(.5 * (2 * b[k] + (c[k] - a[k]) * t + (2 * a[k] - 5 * b[k] + 4 * c[k] - e[k]) * t * t + (3 * b[k] - a[k] - 3 * c[k] + e[k]) * t ** 3) for k in (0, 1)))
    q.append(pts[-1]); n = len(q)
    for i, (x, y) in enumerate(q):
        r = (epais + ((bouts or epais) - epais) * i / n) / 2 * K; u, v = (x - x0) * K, (y1 - y) * K; d.ellipse([u - r, v - r, u + r, v + r], fill=255)
        if i: d.line([av, (u, v)], fill=255, width=int(2 * r))
        av = (u, v)
    a = np.asarray(g.resize((W, H), Image.LANCZOS)); lu = _relief(a > 128, epais * .5) * _grain(H, W, 3, .04); im = Image.fromarray(np.dstack([_rampe(rvb(couleur), np.clip(lu * (.9 + .2 * brillant), 0, 2)), a]).clip(0, 255).astype(np.uint8), "RGBA")
    o = contourner(im, 2, sombre(couleur)); return s.pose(o, x0 + W / 2, y1 - H / 2, .3, "centre")


def tranche_pain(l, h, garniture=None, croute=CROUTE, mie=MIE, carree=True, ep=26, graine=1, sens=1):
    """Une tranche debout, vue presque de face : la croûte autour, la mie dedans, son épaisseur sur le côté."""
    f = [("r", .03, .16, .97, 1, .10), ("e", -.0, .0, .56, .56), ("e", .44, .0, 1.0, .56), ("e", .2, .0, .8, .5)] if carree else [("e", 0, .05, 1, 1.12), ("r", .02, .5, .98, 1, .2)]
    c = pate(l, h, f, croute, .10, graine, .10); m = pate(l * .87, h * .86, f, mie, .05, graine + 1, .07, trait=0); s = Scene(int(l * 2), int(h * 1.8))
    for i in range(ep, 0, -4): s.pose(c, sens * i, i * .28, 0)
    s.pose(c, 0, 0, 0).pose(m, 0, h * .065, 0); r = random.Random(graine)
    for _ in range(26): s.pose(boule(r.uniform(5, 12), "#E2C78E", 0, .7), r.uniform(-.34, .34) * l, r.uniform(.16, .80) * h, 0, "centre")
    if garniture: s.pose(pate(l * .74, h * .68, [("e", .0, .06, .6, .7), ("e", .36, .0, 1, .72), ("e", .1, .36, .9, 1), ("e", .0, .4, .5, .95)], garniture, .10, graine, .05), 0, h * .13, .25)
    return s.im.crop(s.im.getbbox())


def petit_sandwich(g):
    """Un triangle de pain de mie sans croûte, garni."""
    q = Scene(400, 400); [q.pose(pate(150, 128, [("p", [(0, 1), (.5, .0), (1, 1)])], c, .06, g), dx, dx * .3, 0) for dx, c in ((28, MIE), (18, VERT), (11, ROUGE), (0, MIE))]; return q.im.crop(q.im.getbbox())


def baton(h, l=44, graine=1):
    """Une mouillette."""
    s = Scene(300, int(h * 1.5)); s.pose(pate(l, h, [("r", 0, 0, 1, 1, .16)], CROUTE, .18, graine), 0, 0, 0).pose(pate(l * .70, h * .94, [("r", 0, 0, 1, 1, .12)], MIE, .10, graine, trait=0), 0, h * .035, 0); return s.im.crop(s.im.getbbox())


def crevette(l, couleur="#F08C4A", ventre="#FBD9B0"):
    """Une crevette décortiquée : un croissant rayé, large à la nuque, et sa queue en éventail."""
    K = 3; n = 44; R = l * .36; A = [math.radians(-62 + 262 * i / (n - 1)) for i in range(n)]; e = [l * (.155 - .100 * (i / (n - 1)) ** 1.5) * min(1, .55 + i / 7) for i in range(n)]; c = l * .62; w = int(l * 1.24)
    g = Image.new("L", (w * K, w * K)); d = ImageDraw.Draw(g); P_ = [(c + R * math.cos(a), c - R * math.sin(a)) for a in A]
    for (x, y), r in zip(P_, e): d.ellipse([(x - r) * K, (y - r) * K, (x + r) * K, (y + r) * K], fill=255)
    m = np.asarray(g.resize((w, w), Image.LANCZOS)); lu = _relief(m > 128, l * .13) * _grain(w, w, 5, .05); y, x = np.mgrid[0:w, 0:w]; an = np.degrees(np.arctan2(c - y, x - c)); an = np.where(an < -80, an + 360, an); q = np.hypot(x - c, y - c) / R
    raie = np.exp(-(((an + 62) % 37 - 18 - (q - 1) * 16) / 5.5) ** 2) * (an > -50) * (an < 190); v = np.clip((.90 - q) * 5, 0, 1)[..., None]; co = _rampe(rvb(couleur), np.clip(lu * (1 - .30 * raie), 0, 2)) * (1 - v) + _rampe(rvb(ventre), np.clip(lu * (1 - .22 * raie), 0, 2)) * v
    corps = contourner(Image.fromarray(np.dstack([co, m]).clip(0, 255).astype(np.uint8), "RGBA"), 2, sombre(couleur)); s = Scene(int(l * 2), int(l * 2)); X, Y = P_[-1][0] - w / 2, w - P_[-1][1]
    for a, k in ((-34, .9), (34, .9), (0, 1)): f = pate(l * .13, l * .27 * k, [("e", 0, .1, 1, 1), ("p", [(.2, .5), (.5, 0), (.8, .5)])], "#D9582E", .35, 2, trait=2); s.pose(tourne(f, a + 200), X + l * .10 * math.sin(math.radians(a + 20)), Y - l * .13 * math.cos(math.radians(a)), .3, "centre")
    s.pose(corps, 0, 0, 0); return fige(s.im.crop(s.im.getbbox()))


def pluie(s, n, zone, faire, graine=1):
    """n petits bouts dans une ellipse (x, y, rx, ry), ceux du fond d'abord."""
    r = random.Random(graine); l = [(math.sqrt(r.random()), r.uniform(0, 6.283)) for _ in range(n)]
    for q, t in sorted(l, key=lambda p: -p[0] * math.sin(p[1])): s.pose(tourne(faire(r), r.uniform(0, 180)), zone[0] + q * math.cos(t) * zone[2], zone[1] + q * math.sin(t) * zone[3], .25, "centre")
    return s


def taches(im, n=14, couleur="#A8661C", graine=1, y0=.05, y1=.8):
    """Des bulles dorées au four."""
    r = random.Random(graine); w, h = im.size; o = im.copy()
    for _ in range(n):
        d = r.uniform(.05, .13) * w; b = boule(d, couleur, .15, .6); b.putalpha(b.getchannel("A").filter(ImageFilter.GaussianBlur(d * .06)).point(lambda v: int(v * .72))); c = Image.new("RGBA", o.size); c.paste(b, (int(r.uniform(.08, .84) * w), int(r.uniform(y0, y1) * h))); c.putalpha(Image.fromarray(np.minimum(np.asarray(c.getchannel("A")), np.asarray(im.getchannel("A"))))); o.alpha_composite(c)
    return o


def eclat(s, x, y, d):
    """Une étoile de propreté ou de fierté."""
    K = 3; g = Image.new("L", (int(d * K), int(d * K))); ImageDraw.Draw(g).polygon([(d * K * (.5 + (.5 if i % 2 == 0 else .10) * math.cos(i * math.pi / 4)), d * K * (.5 + (.5 if i % 2 == 0 else .10) * math.sin(i * math.pi / 4))) for i in range(8)], fill=255); g = g.resize((int(d), int(d)), Image.LANCZOS)
    im = Image.new("RGBA", g.size, (255, 251, 226, 0)); im.putalpha(g); return s.pose(contourner(im, 2, "#8A6A2A", .8), x, y, 0, "centre")


herbe = lambda h=90, a=0: P("i:herbes", c1=VERT, c2=VERT, haut=h, angle=a)
citron = lambda l=110, a=0: P("i:agrume", l, "#F4D03C", "#FBF3C0", angle=a)
rond = lambda c, r0=14, r1=20: (lambda r: contourner(boule(r.uniform(r0, r1), c, .5), 1, sombre(c)))
brin = lambda c=VERT, l=26, e=7: (lambda r: pate(l, e, [("r", 0, 0, 1, 1, .2)], c, .3, trait=1))
def crouton(d=44, graine=1): s = Scene(200, 200); s.pose(pate(d, d * .92, [("r", 0, 0, 1, 1, .16)], CROUTE, .2, graine), 5, 5, 0).pose(pate(d * .86, d * .80, [("r", 0, 0, 1, 1, .14)], "#F0D08A", .14, graine), 0, 0, 0); return s.im.crop(s.im.getbbox())


# ---------------------------------------------------------------------------------------------------------------------
# Les pains
# ---------------------------------------------------------------------------------------------------------------------
def miche():
    s = Scene(); s.pose(saupoudrer(prendre("i:pain-rond", large=500), "#FFF6E2", .9, 3, 3), -36, 34).pose(tourne(tranche_pain(250, 170, croute=ROUGE, carree=False, ep=22), -4), 150, -8, .45); return pluie(s, 8, (-120, 6, 90, 16), rond("#D9A552", 9, 16), 4)
def tartine():
    s = Scene(); a = lambda g: (lambda t: t)(tranche_pain(290, 300, ROUGE, "#A96A22", "#EFC878", ep=24, graine=g)); s.pose(tourne(a(2), 13), -92, 34); return s.pose(tourne(a(5), -8), 104, 0, .5)
def pain_de_mie():
    s = Scene(); t = pate(300, 300, [("r", .03, .16, .97, 1, .10), ("e", 0, 0, .56, .56), ("e", .44, 0, 1, .56), ("e", .2, 0, .8, .5)], ROUGE, .10, 2)
    for i in range(9, 0, -1): s.pose(regler_(t, 1 - .02 * i), 24 * i - 60, 13 * i + 14, .30)
    return s.pose(tranche_pain(300, 300, croute=ROUGE, ep=8, graine=3), -66, 14, .35).pose(taille(tranche_pain(300, 300, croute=ROUGE, ep=22, graine=6).rotate(66, Image.BICUBIC, expand=True), .62, .74), -196, -14, .5)
def pain_graines():
    s = Scene(); s.pose(prendre("i:pain-rond", large=520), 0, 0); r = random.Random(4)
    for _ in range(96):
        q, t = math.sqrt(r.random()) * .96, r.uniform(0, 6.283); x, y = q * math.cos(t) * 218, 226 + q * math.sin(t) * 128; c, l, e = r.choice([("#F6E3B0", 24, 13), ("#F6E3B0", 22, 12), ("#4A3A22", 17, 11), ("#93A044", 32, 16)])
        s.pose(tourne(pate(l, e, [("e", 0, 0, 1, 1)], c, .35, trait=1), r.uniform(0, 180)), x, y, .4, "centre")
    return s
def quignon():
    s = Scene(); b = tourne(_sorts.une_baguette(900, None, None), -45); b = tranche(b, .46, 0, 1, 1); b = taille(b, 230 / b.height); s.pose(b, 40, 40); x = 40 - b.width / 2; s.pose(pate(104, 214, [("e", 0, 0, 1, 1)], ROUGE, .12, 3), x + 12, 50, .2).pose(pate(80, 180, [("e", 0, 0, 1, 1)], MIE, .10, 5, .16, trait=0), x + 10, 67, 0); r = random.Random(3)
    for _ in range(13): s.pose(boule(r.uniform(8, 18), "#D9BC82", 0, .8), x + 10 + r.uniform(-24, 24), 157 + r.uniform(-62, 62), 0, "centre")
    return pluie(s, 9, (-190, 22, 86, 26), rond("#D9A552", 12, 24), 2)
def mouillettes():
    s = Scene(); r = Recipient(230, 180, (1, .96, .78, .42, .22, .20, .34, .62, .66), aplati=.30, contenu=MIE).poser(s); s.pose(tourne(fige(baton(330, 50, 3)), 17), -104, 210, .3); o = P("i:oeuf", 214, "#F5E4C6"); o = tranche(o, 0, .30, 1, 1)
    r.dans(s, tranche(o, 0, 0, 1, .80), 0, -.6, .3); x, y = r.ici(0, 0); h = y + o.height * .80 - 24; s.pose(contourner(boule(186, "#FBF6EA", .1, .34), 3, "#8A7650"), 0, h, .2, "centre").pose(boule(134, "#F7AE22", .7, .34), 0, h, .1, "centre"); r.fermer(s)
    s.pose(tourne(tranche(fige(baton(300, 50, 1)), 0, 0, 1, .86), -20), 62, h - 6, .3); s.pose(contourner(boule(54, "#F7B62A", .6, .42), 2, "#9A6A14"), 26, h - 4, .2, "centre"); trait(s, [(-58, h - 14), (-64, h - 56), (-62, h - 82)], "#F7B62A", 17)
    s.pose(tourne(fige(baton(250, 50, 5)), 82), 160, 0, .4); return s
def pain_planche():
    s = Scene(1000, 900); b = pate(640, 250, [("r", .0, .05, .80, 1, .05), ("r", .74, .36, 1, .68, .05)], "#B9853F", .05, 3, .20); b = strates(b, ["#B9853F", "#A9742F", "#C5924C"], .09, .02, .03, .55); s.pose(fige(b), 40, 0, .3); s.pose(boule(30, "#6A4518", 0, .8), 316, 122, 0, "centre")
    s.pose(prendre("i:pain-rond", large=330), -86, 86, .5).pose(tourne(_sorts.une_baguette(560, None, None), -52), 0, 58, .5); c = prendre("o:couteau", haut=420, c1=BLEU, c2="#E2C06A"); return s.pose(tourne(c, 78), 10, -6, .5)
def pain_chocolat():
    s = Scene(1000, 800); l, h = 500, 250; c = pate(l, h, [("r", 0, 0, 1, 1, .20)], CLAIR, .22, 2, .12); a = np.asarray(c).astype(np.float32).copy(); H, W = a.shape[:2]; y, x = np.mgrid[0:H, 0:W]
    pli = np.sin((x / W + .10 * np.sin(y / H * 3.1)) * 26) ** 8; a[..., :3] *= (1 - .42 * pli * (x < W * .80))[..., None]; e = np.exp(-((y / H - .26) / .09) ** 2) * (.5 + .5 * np.sin(x / W * 26 + .8)) * .5; a[..., :3] += (255 - a[..., :3]) * e[..., None]; s.pose(Image.fromarray(a.clip(0, 255).astype(np.uint8), "RGBA"), -10, 20)
    b = Scene(400, 500); [b.pose(pate(150 * k, 236 * k, [("e", 0, 0, 1, 1)], c, .10, i, .08), 0, 118 - 118 * k, 0) for i, (k, c) in enumerate(((1, ROUGE), (.86, "#F3D592"), (.72, ROUGE), (.60, "#F3D592"), (.46, CLAIR)))]
    for v in (150, 78): b.pose(contourner(boule(62, "#4E3212", .4, .92), 3, "#2A1A08"), 4, v, .3, "centre")
    s.pose(b.im.crop(b.im.getbbox()), 236, 24, .3); im = s.rendu(); s = Scene(1000, 800); s.pose(tourne(im, 9), 0, 0); return pluie(s, 9, (30, 14, 250, 18), rond("#D9A552", 9, 18), 6)
def pain_au_lait():
    s = Scene(); s.pose(prendre("i:lait-bouteille", haut=430, c1="#F8F3E4", c2=BLEU), 96, 60, .3)
    def petit(g):
        p = pate(330, 164, [("e", 0, 0, 1, 1)], "#DE9A3E", .34, g, .10); q = Scene(700, 400); q.pose(p, 0, 0)
        for i in range(6): q.pose(pate(40, 46, [("p", [(0, 1), (.5, 0), (1, 1)])], "#EBB45C", .3, i), -112 + i * 45, 96 - abs(i - 2.5) * 11, .4)
        r = random.Random(g); [q.pose(boule(r.uniform(9, 15), "#FFFDF4", .3), r.uniform(-112, 112), r.uniform(62, 140), .4, "centre") for _ in range(22)]; return fige(q.im.crop(q.im.getbbox()))
    return s.pose(tourne(petit(2), 8), -60, 76, .45).pose(tourne(petit(5), -5), -10, -4, .5)
def pains_jumeaux():
    s = Scene(); p = prendre("i:pain-rond", large=330); s.pose(p, -142, 24).pose(p.transpose(Image.FLIP_LEFT_RIGHT), 142, 24, .4); n = sans(_source("i:epis"), "rouge"); n = n.crop(n.getbbox()); trait(s, [(-300, 120), (-150, 78), (0, 118), (150, 78), (300, 120)], BLEU, 26); return s.pose(taille(n, 230 / n.width), 0, 40, .5)
def pain_noix():
    s = Scene(); s.pose(saupoudrer(prendre("i:pain-rond", large=470), "#FFF6E2", .4, 2, 3), 20, 44); n = P("i:noix", 172, "#A9783A"); r = random.Random(2)
    for x, y in ((-70, 262), (52, 300), (132, 226), (-10, 214), (-140, 200)): s.pose(tourne(taille(tranche(n, .2, .2, .8, .8), .42), r.uniform(0, 180)), x, y, .5, "centre")
    return s.pose(tourne(n, 12), -170, -6, .5).pose(tourne(n.transpose(Image.FLIP_LEFT_RIGHT), -18), -36, -16, .5)
def couronne():
    s = Scene(); p = prendre("i:pain-rond", large=196); n = 9
    for a in sorted((2 * math.pi * (i + .5) / n for i in range(n)), key=lambda a: -math.sin(a)): s.pose(saupoudrer(p if math.cos(a) > 0 else p.transpose(Image.FLIP_LEFT_RIGHT), "#FFF6E2", .8, int(a * 9) + 1, 3), 204 * math.cos(a), 118 + 104 * math.sin(a), .5)
    return s
def pain_surprise():
    s = Scene(900, 1100); p = P("i:pain-rond", 500, "#BE7A2C"); s.pose(tranche(p, 0, .42, 1, 1), 0, 0); y = p.height * .58; s.pose(contourner(boule(490, "#8A5A1E", 0, .36), 3, "#4A2E0C"), 0, y, 0, "centre").pose(boule(452, MIE, 0, .33), 0, y, 0, "centre")
    for i, (x, v, a) in enumerate(((-128, 34, 14), (0, 52, 0), (124, 34, -14), (-68, -10, 8), (70, -12, -8))): s.pose(tourne(petit_sandwich(i), a), x, y + v - 10, .4)
    d = Scene(900, 700); d.pose(tranche(p, 0, 0, 1, .52), 0, 0); f = tranche(p, 0, .52, 1, 1); s.pose(tranche(f, 0, .22, 1, 1), 0, 0, .25); s.pose(tourne(d.im.crop(d.im.getbbox()), 15), 64, y + 128, .3)
    n = sans(_source("i:epis"), "rouge"); n = n.crop(n.getbbox()); return s.pose(taille(n, 170 / n.width), 0, 26, .4)
def pain_epice():
    s = Scene(); f = [("r", 0, .14, 1, 1, .06), ("r", .04, 0, .96, .5, .16)]; t = pate(270, 250, f, ROUGE, .12, 2, .16)
    for i in range(11, 0, -1): s.pose(t, 23 * i - 108, 12 * i + 6, .25)
    s.pose(t, -108, 6, .3).pose(pate(232, 206, f, ROUGE, .05, 5, .22, 1.35, trait=0), -108, 22, 0)
    for i in range(5): x = -50 + i * 50; trait(s, [(x - 96, 238 + i * 26), (x - 20, 262 + i * 26), (x + 60, 236 + i * 26)], "#FFF8EA", 17)
    a = Scene(300, 300); [a.pose(tourne(pate(70, 26, [("e", 0, 0, 1, 1)], "#8A5C22", .4, trait=2), k * 45), 30 * math.cos(math.radians(k * 45)), 100 + 30 * math.sin(math.radians(k * 45)), .2, "centre") for k in range(8)]; a.pose(boule(22, "#C98F3A", .4), 0, 100, .3, "centre"); a = fige(a.im.crop(a.im.getbbox()))
    return s.pose(a, 40, 296, .5, "centre").pose(taille(tourne(a, 20), 1.1), 150, 30, .5, "centre").pose(taille(a, .9), 224, 74, .5, "centre")
def pain_fourre():
    s = Scene(900, 900); p = P("i:pain-rond", 520, "#C9862F"); s.pose(tranche(p, 0, .56, 1, 1), 0, 0); y = p.height * .36; f = P("i:chou", 250, "#7FB04A", "#CFE09A")
    for x, k in ((-160, 0), (0, -14), (160, 0)): s.pose(taille(f, .92, .96), x, y - 96 + k, .4)
    for x in (-172, -58, 58, 172): s.pose(contourner(boule(156, ROUGE, .3, .36), 3, sombre(ROUGE)), x, y + 40 - abs(x) * .05, .4, "centre")
    for x in (-116, 0, 116): s.pose(contourner(boule(138, "#FFFBEE", .1, .36), 3, "#7A6A44"), x, y + 74 - abs(x) * .05, .4, "centre").pose(boule(72, "#F6B32E", .4, .36), x, y + 76 - abs(x) * .05, 0, "centre")
    return s.pose(tranche(p, 0, 0, 1, .68), 0, y + 70, .55)
def pain_forteresse():
    s = Scene(900, 1000); mur = pate(330, 210, [("r", 0, .18, 1, 1, .02)] + [("r", i / 5 + .015, 0, i / 5 + .165, .4, .02) for i in range(5)], ROUGE, .05, 3, .18)
    def tour(h, c): q = Scene(400, 700); im, _ = tourner(170, h, (1, 1, 1, 1.0), c, .30, .1, .16, 4); q.pose(contourner(im, 3, sombre(c)), 0, 0); y = h + 24; [q.pose(pate(38, 54, [("r", 0, 0, 1, 1, .12)], c, .2, i + 2, .14), 70 * math.cos(a), y - 12 + 20 * math.sin(a), .35) for i, a in enumerate(sorted((k * math.pi / 3.5 for k in range(7)), key=lambda a: -math.sin(a)))]; return q.im.crop(q.im.getbbox())
    s.pose(tour(330, FONCE), 0, 96, .2); trait(s, [(0, 420), (0, 600)], "#7A5320", 12); s.pose(pate(130, 78, [("p", [(0, 0), (1, .5), (0, 1)])], BLEU, .14, 2), 66, 520, .1); s.pose(mur, 0, 26, .5); a = tour(280, CLAIR); s.pose(a, -190, 0, .5).pose(a.transpose(Image.FLIP_LEFT_RIGHT), 190, 0, .5)
    s.pose(pate(110, 140, [("e", 0, 0, 1, .8), ("r", 0, .4, 1, 1, .02)], "#4E3414", .06, 2, .2), 0, 24, .1); [s.pose(boule(20, "#3E2A10", 0, 1.5), x, y, 0, "centre") for x, y in ((-190, 170), (190, 170), (-108, 128), (108, 128))]; return pluie(s, 10, (0, 8, 280, 14), rond("#E0B060", 10, 20), 3)
def pain_geant():
    """Pour une personne. Enfin, pour six : les couverts disent la taille."""
    s = Scene(1000, 900); s.pose(saupoudrer(prendre("i:pain-rond", large=620, haut=430), "#FFF6E2", .8, 5, 3), 0, 0); f = prendre("o:fourchette", haut=190, c1=BLEU, c2="#E2B44C"); c = prendre("o:couteau", haut=190, c1=BLEU, c2="#E2B44C"); return s.pose(tourne(f, 14), -262, -24, .5).pose(tourne(c, -14), 262, -24, .5).pose(fige(tranche_pain(120, 82, carree=False, ep=12)), 40, -26, .4)
def pain_ile():
    """Un pain entouré de beurre de tous les côtés, avec son palmier de gressin."""
    s = Scene(1000, 1100); a = assiette(660, h=40, contenu="#F6CE4A", aplati=.44).poser(s); [trait(s, [(x - l, a.y + y), (x, a.y + y + 9), (x + l, a.y + y)], "#FFEFA8", 9) for x, y, l in ((-196, 34, 40), (190, 56, 46), (-150, -72, 44), (170, -66, 40), (0, -100, 50))]
    s.pose(prendre("i:pain-rond", large=350, haut=196), 0, a.y - 62, .5); trait(s, [(30, a.y + 100), (52, a.y + 190), (30, a.y + 300)], "#C98F42", 30, 20); f = P("i:feuille", 150, "#6FAE48", "#3F7A2E")
    for g, x, y in ((150, -36, 300), (-60, 100, 300), (95, -30, 336), (-5, 88, 340), (45, 30, 372)): s.pose(tourne(f, g), x, a.y + y, .35, "centre")
    [s.pose(contourner(boule(30, "#8A5A24", .5), 2, "#3E270C"), x, a.y + y, .3, "centre") for x, y in ((16, 296), (44, 288))]; a.fermer(s); return s
def pain_roue():
    """Rond, dur, toujours au fond du coffre : une roue de secours en pain d'épices."""
    s = Scene(900, 900); d = 470; g = [("e", 0, 0, 1, 1)]; p = pate(d, d, g, ROUGE, .05, 3, .18, 1.12)
    for i in range(17, 0, -1): s.pose(p, i * 6 - 40, i * 1.6 + 6, .1)
    for i in range(26): t = 2 * math.pi * i / 26; s.pose(tourne(pate(52, 17, [("r", 0, 0, 1, 1, .1)], "#6E1810", .3, 2, trait=0), math.degrees(t)), -40 + .965 * d / 2 * math.cos(t), 6 + d / 2 + .965 * d / 2 * math.sin(t), 0, "centre")
    y = 6 + d / 2; s.pose(pate(d * .84, d * .84, g, CLAIR, .10, 5, .16), -40, y, .3, "centre"); n = 60; trait(s, [(-40 + (.34 + .018 * math.cos(9 * a)) * d * math.cos(a), y + (.34 + .018 * math.cos(9 * a)) * d * math.sin(a)) for a in (2 * math.pi * i / n for i in range(n + 1))], "#FFF8EA", 15)
    s.pose(pate(d * .34, d * .34, g, ROUGE, .16, 7, .14), -40, y, .4, "centre").pose(pate(d * .13, d * .13, g, "#5A3412", .2, 2, trait=2), -40, y, .2, "centre"); [s.pose(contourner(boule(30, "#F4E2B8", .4), 2, "#7A5A24"), -40 + .125 * d * math.cos(a), y + .125 * d * math.sin(a), .3, "centre") for a in (math.pi / 2 + 2 * math.pi * i / 5 for i in range(5))]; return s
def pantoufle():
    """Un pain-toufle : une seule, on ne retrouve jamais l'autre."""
    im = _source("i:chaussons"); w, h = im.size; K = 3; g = Image.new("L", (w * K, h * K)); ImageDraw.Draw(g).polygon([(x * K, y * K) for x, y in ((126, 262), (134, 238), (150, 212), (170, 190), (173, 164), (182, 138), (204, 120), (236, 114), (262, 106), (288, 84), (306, 66), (332, 48), (362, 40), (394, 54), (414, 90), (419, 140), (412, 192), (388, 232), (364, 240), (340, 274), (300, 308), (240, 335), (196, 335), (154, 320), (134, 298))], fill=255)
    a = np.asarray(im).copy(); a[..., 3] = np.minimum(a[..., 3], np.asarray(g.resize((w, h), Image.LANCZOS))); im = Image.fromarray(a, "RGBA"); im = contourner(taille(im.crop(im.getbbox()), 1.7), 4, sombre(ROUGE)); s = Scene(900, 800); s.pose(saupoudrer(im, "#FFF6E2", .55, 4, 3), 0, 0)
    [s.pose(tourne(pate(l, 15, [("e", 0, 0, 1, 1)], "#F0D49A", .4, 2, trait=0), 28), x, y, .35, "centre") for x, y, l in ((-150, 104, 74), (-108, 82, 84), (-62, 62, 78))]; return pluie(s, 9, (-20, 2, 230, 14), rond("#E0B060", 9, 17), 5)
def triangles():
    """Un goûter anglais : pas de croûte, il y a des gens pour ça."""
    s = Scene(1000, 900); a = assiette(640).poser(s); [s.pose(tourne(taille(petit_sandwich(i), 1.35), g), x, a.y + y, .5) for i, (x, y, g) in enumerate(((-96, 6, 3), (112, 0, -4), (-190, -62, 8), (10, -76, 0), (196, -70, -8)))]; s.pose(herbe(90, 30), -20, a.y - 104, .4); a.fermer(s); return s
def tranche_nue():
    """Une tranche, et sa croûte coupée exprès, à côté."""
    s = Scene(900, 700); f = [("r", .03, .10, .97, 1, .06), ("e", 0, 0, .56, .5), ("e", .44, 0, 1, .5)]; o = pate(330, 330, f, "#E9D3A2", .04, 3, .08, trait=2)
    for i in range(24, 0, -4): s.pose(o, i, i * .28, 0)
    s.pose(pate(330, 330, f, "#FBF0D4", .05, 4, .07), 0, 0, 0); r = random.Random(5); [s.pose(boule(r.uniform(6, 14), "#E9D3A2", 0, .7), r.uniform(-130, 130), r.uniform(40, 270), 0, "centre") for _ in range(30)]
    [s.pose(tourne(pate(l, 34, [("r", 0, 0, 1, 1, .06)], ROUGE, .3, i), g), x, y, .5) for i, (l, x, y, g) in enumerate(((300, 210, -6, 8), (250, 196, 22, -14), (230, -170, -14, 6)))]; return s


# ---------------------------------------------------------------------------------------------------------------------
# Les soupes
# ---------------------------------------------------------------------------------------------------------------------
def soupe_veloute():
    s = Scene(); r = bol().poser(s); K = 2; x0, y0 = r.ici(0, 0); pts = [(x0 + (18 + t * 5.4) * math.cos(t * .42) * r.rx / 236, y0 + (18 + t * 5.4) * math.sin(t * .42) * r.ry / 236) for t in range(34)]; trait(s, pts, "#FFF9E8", 22)
    s.pose(P("i:feuille", 120, VERT, VERT, angle=-20), x0 + 26, y0 - 12, .4).pose(P("i:feuille", 96, "#6FAE48", VERT, angle=50), x0 - 34, y0 - 6, .4); [s.pose(fige(crouton(44, i)), x0 + x, y0 + y, .4, "centre") for i, (x, y) in enumerate(((132, 30), (166, 4), (-150, 26)))]
    return vapeur(s, 0, y0 + 96, 170)
def soupe_gratinee():
    s = Scene(); r = Recipient(480, 260, (1, 1, .97, .90, .78, .60, .56), contenu=ROUGE).poser(s); anses(s, r, .17); x0, y0 = r.ici(0, 0)
    c = pate(500, 250, [("e", .02, .04, .98, .70), ("e", .10, .38, .24, .92), ("e", .32, .40, .44, 1.0), ("e", .60, .40, .74, .88), ("e", .82, .34, .94, .74), ("e", .20, .0, .8, .5)], FROMAGE, .16, 3, .12); s.pose(fige(taches(c, 20, "#A9691C", 4, .04, .5)), 0, y0 - 128, .45)
    [s.pose(fige(crouton(64, i)), x, y0 + y, .4, "centre") for i, (x, y) in enumerate(((-96, 66), (20, 84), (112, 58)))]; pluie(s, 16, (0, y0 + 40, 170, 40), brin(VERT, 24, 8), 5); return vapeur(s, 0, y0 + 128, 150)
def soupe_poisson():
    s = Scene(); r = bol().poser(s); p = prendre("i:pince", haut=300); r.dans(s, tranche(tourne(p, 26), 0, 0, 1, .82), -.50, .14); r.dans(s, tranche(tourne(p.transpose(Image.FLIP_LEFT_RIGHT), -30), 0, 0, 1, .80), .56, .16); c = P("i:coquillage", 176, "#F0D9AE", "#A9793C")
    r.dans(s, tranche(tourne(c, 8), 0, 0, 1, .82), .02, .08); r.dans(s, tranche(tourne(taille(c, .74), -22), 0, 0, 1, .8), -.40, -.52); r.dans(s, fige(crouton(84, 3)), .36, -.60); r.dans(s, tourne(taille(crevette(150), .9), -8), .02, -.86); r.fermer(s); return s.pose(herbe(76, 14), *r.ici(-.06, .56), .3)
def soupe_tasse():
    s = Scene(); a = assiette(600, BLEU, 26, "#F3EAD8").poser(s); r = Recipient(370, 220, (1, .99, .95, .84, .64, .44, .42), contenu=ROUGE, aplati=.36); r.poser(s, 0, a.y - 26); anses(s, r, .30, y=r.bord - 58, haut=1.15); x0, y0 = r.ici(0, 0)
    for i, (u, v) in enumerate(((-.42, .1), (.30, .34), (.10, -.42))): s.pose(contourner(boule(62, "#F09E34", .3, .42), 2, "#7A4E12"), *r.ici(u, v), .3, "centre")
    pluie(s, 14, (x0, y0, 120, 40), brin(VERT, 22, 8), 3); r.fermer(s); return vapeur(s, 0, y0 + 62, 190)
def soupe_epicee():
    s = Scene(); r = bol().poser(s); g = P("i:graines", 150, "#E4B45A"); r.dans(s, tranche(g, 0, 0, 1, .8), -.30, -.10); r.dans(s, tranche(taille(g, .8), 0, 0, 1, .8), .30, -.56); r.dans(s, citron(136, -20), .46, .12); r.dans(s, tourne(prendre("i:piment", haut=270, c2=VERT), 34), -.18, .24); r.dans(s, herbe(120, 10), .06, -.34); r.fermer(s); return vapeur(s, 60, r.y + 150, 130, 2)
def soupe_caillou():
    s = Scene(); r = bol().poser(s); p = P("i:pierre", 300, "#8E9294", "#A9ACAC"); r.dans(s, tranche(p, 0, 0, 1, .82), .02, -.26); r.dans(s, tranche(P("i:carotte", c1="#F0A034", c2=VERT, haut=170, angle=-6), 0, 0, 1, .8), -.62, -.16); r.dans(s, herbe(120, -12), .60, -.24); r.dans(s, taille(p, .30), .30, -.80); r.fermer(s); return vapeur(s, 0, r.y + 186, 130)
def marmite():
    s = Scene(1000, 1100); r = Recipient(540, 330, (.88, .86, .93, .99, 1, .97, .88, .72), contenu=ROUGE, creux=.14).poser(s); anses(s, r, .17, y=r.bord - 78); r.dans(s, P("i:os", haut=250, c1="#F6E9CC", c2="#F6E9CC", angle=24), -.52, .10) if os.path.exists(os.path.join(IMAGES, "icones-hd", "os.png")) else None
    po = Scene(300, 600); [po.pose(tourne(pate(46, 250, [("e", 0, 0, 1, 1)], c, .3, i), a), dx, 120, .3) for i, (a, dx, c) in enumerate(((24, -40, "#3F7F3A"), (-22, 44, "#3F7F3A"), (4, 0, "#5C9A48")))]; po.pose(pate(74, 220, [("r", 0, 0, 1, 1, .3)], "#EFF0D2", .3, 4), 0, 0, .2); r.dans(s, tranche(tourne(fige(po.im.crop(po.im.getbbox())), -12), 0, 0, 1, .78), .34, .20)
    r.dans(s, P("i:carotte", c1="#F0A034", c2=VERT, haut=230, angle=-34), -.08, -.04); r.dans(s, tranche(P("i:pomme-de-terre", 130, "#E4C27A", "#D9B46A"), 0, 0, 1, .8), -.52, -.62); r.dans(s, tranche(P("i:oignon", 116, "#E0AE5C", "#B98434"), 0, 0, 1, .8), .52, -.52); r.fermer(s); l = prendre("o:louche", haut=420, c1=BLEU, c2="#E2B44C"); return vapeur(s, 0, r.bord + 250, 130, 2)
def soupiere():
    s = Scene(1000, 1100); r = Recipient(520, 230, (1, .99, .95, .84, .62, .40, .36, .50), contenu=ROUGE, creux=.10).poser(s); anses(s, r, .20, y=r.bord - 66); r.fermer(s)
    for e, y in ((.86, 108), (.98, 176)): trait(s, [(260 * e * math.cos(math.radians(a)), r.bord - 176 + y + 82 * e * math.sin(math.radians(a)) + 0) for a in range(200, 341, 10)], "#E9BE58", 11)
    l = prendre("o:louche", haut=430, c1="#E9BE58", c2="#E9BE58"); s.pose(tourne(fige(l), 180 - 42), 214, r.bord + 6, .2); s.pose(tourne(couvercle(486, 150), 4), -14, r.bord - 66, .4); return vapeur(s, -30, r.bord + 236, 120, 2)
def soupe_fruits():
    s = Scene(); r = bol(creux=.14).poser(s); r.dans(s, P("i:baies", 190, "#8A3F7E", VERT), -.44, .02); r.dans(s, P("i:agrume", 200, "#F2A633", "#FBE9B0", angle=10), .42, .06); r.dans(s, P("i:pomme", 150, "#9CBF3E", VERT), -.02, .10); f = lambda d: contourner(boule(d, ROUGE, .7), 2, sombre(ROUGE))
    for u, v, d in ((-.60, -.52, 74), (-.30, -.70, 82), (.04, -.62, 90), (.34, -.74, 76), (.62, -.50, 70)): r.dans(s, f(d), u, v)
    r.dans(s, P("i:feuille", 90, "#6FBE5A", VERT, angle=30), .16, -.30); r.fermer(s); return s
def bol_breton():
    """Deux oreilles, un liseré, et vingt ans de chocolat séché."""
    s = Scene(); r = Recipient(500, 230, BOL, "#F3EAD8", ROUGE, creux=.24).poser(s); anses(s, r, .15, y=r.bord - 52); r.fermer(s); [trait(s, [(k * 250 * math.cos(math.radians(a)), r.bord - d + k * 84 * math.sin(math.radians(a))) for a in range(198, 343, 12)], BLEU, e) for d, e, k in ((26, 11, 1.0), (92, 8, .915))]
    trait(s, [(-60, 104), (-40, 128), (-22, 100), (0, 126), (18, 98), (40, 122), (62, 100)], BLEU, 11); [s.pose(boule(d, FONCE, .2, .8), *r.ici(u, v), .1, "centre") for d, u, v in ((30, -.50, .20), (20, .35, -.30), (24, .56, .24))]; return s
def goutte():
    """La dernière : toute ronde, toute dorée, et très fière."""
    from _curiosites import goutte_d_eau
    s = Scene(700, 900); s.pose(flaque(330, ROUGE, 96, 4), 0, 0, .1).pose(goutte_d_eau(420, ROUGE), 0, 84, .3); eclat(s, 128, 398, 86); return eclat(s, -150, 220, 54)
def louche_pleine():
    s = Scene(1000, 1100); trait(s, [(150, 200), (196, 400), (204, 560), (176, 650), (112, 640)], "#B9B6AE", 34); trait(s, [(190, 420), (204, 560)], BLEU, 50); r = Recipient(480, 210, (1, .98, .90, .74, .48, .20), "#B9B6AE", ROUGE, .38, .05, .12).poser(s, -50, 0); k = P("i:carotte", c1="#F0A034", c2=VERT, haut=170, angle=-38); r.dans(s, tranche(k, 0, 0, 1, .84), -.24, -.02)
    r.dans(s, tranche(P("i:pomme-de-terre", 130, "#E4C27A", "#D9B46A"), 0, 0, 1, .8), .40, -.30); r.dans(s, herbe(100, 12), .12, -.62); r.fermer(s); trait(s, [(-206, 96), (-210, 60), (-206, 34)], ROUGE, 26, 34); return vapeur(s, -60, r.bord + 96, 150)


# ---------------------------------------------------------------------------------------------------------------------
# Les plats
# ---------------------------------------------------------------------------------------------------------------------
def assiette_vide():
    s = Scene(1000, 900); a = assiette(620, h=40).poser(s); a.fermer(s); s.pose(tourne(prendre("o:fourchette", haut=420, c1=BLEU, c2="#E2B44C"), 24), -250, 40, .4).pose(tourne(prendre("o:couteau", haut=430, c1=BLEU, c2="#E2B44C"), -24), 250, 36, .4); eclat(s, 90, a.y + 60, 120); eclat(s, -60, a.y - 26, 84); return eclat(s, 150, a.y - 40, 54)
def _moule(s, l=520, h=130, c="#DDA553"):
    """Une croûte cannelée, comme celle de la tarte."""
    im, (cx, cy, rx, ry) = tourner(l, h, (1, .97, .92, .86, .80), c, .40, .1, .12, 3); a = np.asarray(im).astype(np.float32).copy(); H, W = a.shape[:2]; y, x = np.mgrid[0:H, 0:W]; u = np.clip((x - cx) / rx, -1, 1); q = np.hypot(u, (y - cy) / ry); k = np.cos(np.arcsin(u) * 15); a[..., :3] *= np.where(q > 1, .86 + .18 * k, 1)[..., None]
    a[..., :3] = np.where((q < .92)[..., None], a[..., :3] * .72, a[..., :3]); im = contourner(Image.fromarray(a.clip(0, 255).astype(np.uint8), "RGBA"), 3, sombre(c)); s.pose(im if c == ROUGE else fige(im), 0, 0); return im.height - cy - 6, rx, ry
def tourte():
    s = Scene(900, 1000); y, rx, ry = _moule(s, c=ROUGE); im, _ = tourner(498, 120, (.10, .42, .68, .86, .96, 1), CLAIR, .40, .5, .12, 5); s.pose(contourner(im, 3, sombre(ROUGE)), 0, y - ry * .96, .2); n = 26
    for a in sorted((2 * math.pi * i / n for i in range(n)), key=lambda a: -math.sin(a)): s.pose(contourner(boule(58, CLAIR, .3, .8), 2, sombre(ROUGE)), rx * .95 * math.cos(a), y + ry * .95 * math.sin(a) + 4, .3, "centre") if math.sin(a) < .55 else None
    f = prendre("i:feuille", large=120, c1="#D14A34", c2=FONCE); h = y + 118
    for x, dy, a in ((-104, -22, 84), (104, -22, -6), (-50, -62, 130), (56, -62, -46)): s.pose(tourne(f, a), x, h + dy, .4, "centre")
    s.pose(contourner(boule(74, ROUGE, .2, .6), 3, sombre(ROUGE)), 0, h + 26, .3, "centre").pose(boule(46, "#3E270C", 0, .55), 0, h + 32, 0, "centre"); return vapeur(s, 0, h + 40, 170, 2)
def quiche():
    s = Scene(); y, rx, ry = _moule(s); d = flaque(rx * 1.88, "#F6CC4E", ry * 1.86, 3); s.pose(fige(taches(d, 18, "#B9741E", 5)), 0, y, .3, "centre"); q = (0, y, rx * .76, ry * .74)
    pluie(s, 26, q, lambda r: pate(r.uniform(38, 54), r.uniform(20, 26), [("r", 0, 0, 1, 1, .1)], ROUGE, .2, r.randrange(99)), 7); pluie(s, 20, q, brin(VERT, 30, 9), 9); return s
def gratin():
    s = Scene(1000, 800); r = Recipient(600, 130, (1, .98, .92, .84), contenu=FROMAGE, aplati=.40, creux=.10).poser(s); anses(s, r, .13, y=r.bord - 26, haut=.8); d = pate(r.rx * 2.02, r.ry * 2.25, [("e", 0, .10, 1, 1), ("e", .1, 0, .6, .7), ("e", .42, .03, .92, .72)], "#F0BC48", .14, 4, .14); s.pose(fige(taches(d, 34, "#A9661A", 8, .02, .84)), 0, r.y0 + r.y - r.ry * .98, .2)
    r.fermer(s); [trait(s, [(x, r.bord - r.ry * k + 22), (x, r.bord - r.ry * k - 6), (x + 2, r.bord - r.ry * k - 46)], "#F0BC48", 34, 20) for x, k in ((-120, .90), (40, .98), (168, .80))]; pluie(s, 16, (0, r.y + 14, 200, 60), brin(VERT, 26, 8), 3); return vapeur(s, 0, r.y + 90, 150)
def cocotte():
    s = Scene(1000, 1000); r = Recipient(520, 220, (1, 1, 1, .98, .94, .84), contenu=ROUGE, creux=.14).poser(s); anses(s, r, .17, y=r.bord - 50); c = P("i:carotte", c1="#F0A034", c2=VERT, haut=120, angle=30)
    for u, v, d in ((-.70, .1, 70), (-.42, -.42, 84), (-.10, -.66, 78), (-.52, .30, 60)): r.dans(s, contourner(boule(d, "#8E5E26", .3, .8), 2, "#3E2A10"), u, v, .3, "centre")
    [s.pose(contourner(boule(46, "#F09E34", .3, .6), 2, "#7A4E12"), *r.ici(u, v), .3, "centre") for u, v in ((-.60, -.16), (-.24, -.24), (-.34, .22))]; r.fermer(s); s.pose(tourne(couvercle(500, 120), -13), 74, r.bord - 30, .5); return vapeur(s, -150, r.bord + 70, 170, 2)
def poisson_plat():
    s = Scene(1100, 800); a = assiette(700, h=34, aplati=.38).poser(s); [s.pose(citron(150, x), x, a.y + 14, .3) for x in (-150, 40)]; t = _foret.truite(560, "#7F9A86", "#F4EFDC", "#4A5A44", "#E8E0C8"); s.pose(fige(t), 0, a.y - 74, .5); s.pose(herbe(130, 60), 214, a.y - 86, .4); [s.pose(contourner(boule(70, "#EBC76E", .4, .8), 2, "#6A4E14"), x, a.y + y, .4, "centre") for x, y in ((-240, -40), (-180, -72), (-262, 4))]
    a.fermer(s); return s
def coquillages_plat():
    s = Scene(1000, 800); a = assiette(640).poser(s); c = P("i:coquillage", 190, "#F2DDB2", "#A9793C"); s.pose(citron(150, 8), 150, a.y + 20, .3)
    for x, y, g, k in ((-150, 26, 14, 1), (0, 44, -6, 1), (-206, -52, 24, .94), (-66, -48, 6, 1.06), (86, -44, -14, 1.02), (206, -50, -30, .9)): s.pose(tourne(taille(c, k), g), x, a.y + y, .45)
    s.pose(herbe(110, -20), -10, a.y - 78, .4); return pluie(s, 26, (0, a.y + 40, 210, 90), brin(VERT, 18, 7), 3)
def couscous():
    s = Scene(1000, 900); a = assiette(640, contenu="#F3EAD8").poser(s); s.pose(P("i:farine-tas", 520, "#E8BE58"), 0, a.y - 74, .3); pluie(s, 60, (0, a.y + 50, 220, 90), rond("#F2D078", 9, 13), 5); k = P("i:carotte", c1="#F0A034", c2=VERT, haut=170)
    s.pose(tourne(taille(k, 1.0), 40), -150, a.y - 20, .4).pose(tourne(pate(170, 58, [("r", 0, 0, 1, 1, .3)], "#7FA83E", .3, 3), 24), 150, a.y - 4, .4); s.pose(prendre("i:saucisse", large=250, c2="#C98A3C"), 0, a.y + 66, .45); g = rond("#EBC76E", 30, 40); [s.pose(g(random.Random(i)), x, a.y + y, .4, "centre") for i, (x, y) in enumerate(((-60, -30), (-14, -52), (40, -34), (84, -58), (-104, -58), (8, -4)))]
    s.pose(herbe(90), 0, a.y + 200, .3); a.fermer(s); return s
def omelette():
    s = Scene(1200, 800); trait(s, [(230, 86), (520, 150)], "#4A4644", 48); trait(s, [(330, 108), (530, 152)], BLEU, 40); r = Recipient(560, 60, (1, .97, .92, .86), "#4C4A4A", "#3A3836", .46, .035, .22, brillant=.2).poser(s, -30, 0); o = pate(430, 220, [("e", 0, -.02, 1, 1.02)], "#F5C437", .22, 3, .08); o = tranche(o, 0, 0, 1, 1); h = tranche(pate(440, 330, [("e", 0, 0, 1, 1)], "#F7CC46", .20, 6, .08), 0, .36, 1, 1)
    r.dans(s, fige(taches(o, 10, "#C98A22", 3)), 0, 0, .4, "centre"); r.dans(s, fige(taches(contourner(h, 3, "#7A5510"), 12, "#C98A22", 9)), 0, -.80, .5); pluie(s, 24, (-30, r.y + 4, 160, 60), brin(VERT, 26, 8), 4); [s.pose(contourner(boule(44, ROUGE, .5, .7), 2, sombre(ROUGE)), -30 + x, r.y + y, .4, "centre") for x, y in ((-90, 20), (30, -20), (110, 26))]; r.fermer(s); return vapeur(s, -40, r.y + 110, 150)
def riz():
    s = Scene(); r = bol(520, 230, "#F4E9CC", creux=.10).poser(s); x0, y0 = r.ici(0, 0); im = contourner(pate(r.rx * 1.94, 230, [("e", 0, 0, 1, 1.5)], "#F6E9C6", .20, 3, .06, trait=0), 2, "#8A7448"); s.pose(im, x0, y0 - 26, .3); q = random.Random(5); g = [contourner(pate(32, 14, [("e", 0, 0, 1, 1)], c, .6, i, .03, 1.25, trait=0), 1, "#B08E54") for i, c in enumerate(("#FFFBEA", "#FFF4D2", "#F7E2A8"))]; l = []
    for _ in range(250):
        u, v = q.uniform(-1, 1), q.random()
        if v < math.sqrt(max(0, 1 - u * u)): l.append((u * r.rx * .92, y0 - 18 + v * 206))
    for x, y in sorted(l, key=lambda p: -p[1]): s.pose(tourne(q.choice(g), q.uniform(0, 180)), x, y, .25, "centre")
    for i in range(9): s.pose(contourner(boule(30, "#7FB04A", .5), 1, "#2E4A14"), q.uniform(-170, 170), y0 + q.uniform(0, 120), .4, "centre")
    for i in range(8): s.pose(tourne(pate(48, 22, [("r", 0, 0, 1, 1, .1)], ROUGE, .2, i), q.uniform(0, 180)), q.uniform(-170, 170), y0 + q.uniform(0, 120), .4, "centre")
    c = crevette(190); s.pose(tourne(c, -6), -70, y0 + 92, .45).pose(tourne(c.transpose(Image.FLIP_LEFT_RIGHT), 10), 84, y0 + 74, .45); r.fermer(s); return s
def coupe_crevettes():
    s = Scene(900, 1100); r = Recipient(400, 420, (1, .97, .88, .70, .44, .16, .07, .06, .07, .30, .52), contenu=ROUGE, aplati=.32, creux=.10).poser(s); f = P("i:chou", 230, "#8FC058", "#D9E8A6"); r.dans(s, tranche(f, 0, 0, 1, .7), -.40, .06); r.dans(s, tranche(f, 0, 0, 1, .66), .42, .10); r.dans(s, citron(140, -12), .50, .30); c = crevette(250); [r.dans(s, tranche(boule(120, ROUGE, .4, .6), 0, 0, 1, .8), u, -.5, .3) for u in (-.3, .3)]; r.fermer(s)
    for x, y, a, m in ((-170, 20, 6, False), (-58, -18, 0, False), (62, -16, 0, True), (176, 26, -8, True)): s.pose(tourne(c.transpose(Image.FLIP_LEFT_RIGHT) if m else c, a), x, r.bord - 118 + y, .45)
    return s.pose(herbe(90), 0, r.bord + 60, .3)
def pilon(h, couleur="#C67A28", graine=1):
    """Un pilon rôti, l'os en l'air."""
    s = Scene(int(h * 1.4), int(h * 1.5)); l = h * .56; [s.pose(boule(h * .115, "#F6E8C8", .2), x, h * .93, .2, "centre") for x in (-h * .042, h * .042)]; trait(s, [(0, h * .62), (0, h * .92)], "#F6E8C8", h * .085)
    s.pose(pate(l, h * .76, [("e", 0, .26, 1, 1), ("p", [(.03, .56), (.37, .03), (.63, .03), (.97, .56)]), ("e", .34, 0, .66, .22)], couleur, .30, graine, .12), 0, 0, .3); return fige(s.im.crop(s.im.getbbox()))
def volaille():
    s = Scene(1100, 900); a = assiette(720, aplati=.38).poser(s); f = P("i:feuille", 210, "#7FB04A", "#4E8A34"); [s.pose(tourne(f, g), x, a.y - 64 + dy, .3) for x, dy, g in ((-262, 14, 70), (262, 14, -30), (-196, -46, 100), (206, -46, -70))]
    c = pate(500, 290, [("e", .02, .20, .98, 1), ("e", .16, 0, .84, .86)], "#CB8430", .34, 5, .12); b = np.asarray(c).astype(np.float32).copy(); H, W = b.shape[:2]; y, x = np.mgrid[0:H, 0:W]; e = np.exp(-((x / W - .40) / .13) ** 2 - ((y / H - .20) / .10) ** 2) * .55; b[..., :3] += (255 - b[..., :3]) * e[..., None]; s.pose(fige(Image.fromarray(b.clip(0, 255).astype(np.uint8), "RGBA")), 0, a.y - 78, .5)
    [s.pose(tourne(fige(pate(170, 92, [("e", 0, 0, 1, 1), ("e", .5, .2, 1.0, .95)], "#B8722A", .4, 2)), g), x, a.y - 6, .45) for x, g in ((-206, 24), (206, -24))]; p = pilon(330, "#C2762A", 4); s.pose(tourne(p, 30), -96, a.y - 34, .5).pose(tourne(p.transpose(Image.FLIP_LEFT_RIGHT), -30), 96, a.y - 34, .5)
    [s.pose(contourner(boule(66, ROUGE, .7), 2, sombre(ROUGE)), x, a.y + y, .4, "centre") for x, y in ((-150, -74), (-78, -94), (0, -100), (78, -94), (150, -74))]; a.fermer(s); return vapeur(s, 0, a.y + 230, 120, 2)
def legumes_farcis():
    s = Scene(1000, 900); r = Recipient(620, 110, (1, .98, .93, .86), contenu="#C98A34", aplati=.40, creux=.16).poser(s); anses(s, r, .12, y=r.bord - 22, haut=.8); t = tranche(sans(_source("i:pomme")), 0, .16, 1, 1)
    def un(h, g): q = Scene(500, 600); b = taille(t, h / t.height * .80, h / t.height); q.pose(b, 0, 0); y = b.height * .93; q.pose(fige(pate(b.width * .78, b.width * .46, [("e", 0, 0, 1, 1)], "#A06A26", .30, g, .30)), 0, y - b.width * .24, .3); c = boule(b.width * .60, ROUGE, .6, .56); q.pose(tourne(contourner(c, 3, sombre(ROUGE)), 14), b.width * .10, y + b.width * .10, .4); trait(q, [(b.width * .06, y + b.width * .38), (b.width * .10, y + b.width * .54)], VERT, 15); return q.im.crop(q.im.getbbox())
    for u, v, h, g in ((-.50, .20, 220, 2), (.50, .20, 220, 4), (0, -.36, 246, 6)): r.dans(s, un(h, g), u, v, .45)
    r.dans(s, herbe(90, 30), -.62, -.56); r.dans(s, herbe(90, -30), .62, -.56); r.fermer(s); return s
def steak():
    s = Scene(1000, 900); a = assiette(660).poser(s); q = random.Random(3)
    for i in range(26): b = pate(28, q.uniform(150, 210), [("r", 0, 0, 1, 1, .16)], q.choice(["#F3C04A", "#EDB23C", "#F6CC62"]), .24, i); s.pose(tourne(fige(b), q.uniform(40, 140)), 120 + q.uniform(-92, 92), a.y + 30 + i * 3.0, .35, "centre")
    v = prendre("i:viande-tranche", large=430, c2="#E8C48C"); w = np.asarray(v).astype(np.float32).copy(); H, W = w.shape[:2]; y, x = np.mgrid[0:H, 0:W]; k = (np.sin((x * .8 + y) / 17.5) > .74) * (y < H * .66) * (x > W * .06) * (x < W * .94); w[..., :3] *= (1 - .62 * k)[..., None]; s.pose(Image.fromarray(w.clip(0, 255).astype(np.uint8), "RGBA"), -70, a.y - 88, .5)
    s.pose(pate(84, 46, [("r", 0, 0, 1, 1, .1)], "#F8E08A", .2, 2), -96, a.y + 96, .4); pluie(s, 14, (-70, a.y + 80, 130, 50), brin(VERT, 20, 8), 2); s.pose(herbe(100, 40), 200, a.y - 80, .4); a.fermer(s); return s
def croque():
    def plat(im): return taille(im.rotate(45, Image.BICUBIC, expand=True), .56, 1.0)
    f = [("r", 0, 0, 1, 1, .12)]; s = Scene(1000, 900); a = assiette(660).poser(s); y = a.y - 118; bas = plat(fige(pate(330, 330, f, CROUTE, .08, 2, .14))); mie = plat(fige(pate(330, 330, f, "#E9C27C", .06, 3, .14))); jam = plat(pate(350, 350, f, ROUGE, .06, 4, .10)); fro = plat(fige(pate(352, 352, f, FROMAGE, .08, 5, .08)))
    for i in range(7): s.pose(bas if i in (0, 6) else mie, 0, y + i * 6, 0)
    y += 46; [s.pose(jam, 0, y - 6 + i * 6, 0) for i in range(4)]; y += 20; [s.pose(fro, 0, y - 6 + i * 6, 0) for i in range(3)]; [trait(s, [(x, y + 26 + abs(x) * .50), (x, y + 2 + abs(x) * .50), (x, y - 22 + abs(x) * .50 - k)], FROMAGE, 30, 18) for x, k in ((-150, 6), (-84, 22), (24, 30), (110, 14))]; y += 14
    for i in range(7): s.pose(bas if i in (0, 6) else mie, 0, y + i * 6, 0)
    s.pose(fige(taches(plat(pate(316, 316, f, "#EFBB4A", .14, 7, .12)), 30, "#A9661A", 6, .1, .8)), 0, y + 46, 0); s.pose(herbe(110, 70), 230, a.y - 60, .4); a.fermer(s); return s
def fondue():
    s = Scene(1000, 1100); s.pose(fige(prendre("fx-flamme", haut=120)), 0, 24, 0); [trait(s, [(e * 150, 150), (e * 210, 0)], "#5A5048", 20) for e in (-1, 1)]; trait(s, [(-216, 6), (216, 6)], "#5A5048", 18); trait(s, [(250, 236), (400, 262)], BLEU, 44); r = Recipient(500, 170, (1, 1, .97, .88, .70), contenu="#F6CE50", creux=.14).poser(s, 0, 116); x0, y0 = r.ici(0, 0); [s.pose(boule(d, "#FBE08A", .5, .5), x0 + x, y0 + y, .1, "centre") for x, y, d in ((-120, 10, 40), (60, 24, 30), (-30, -34, 34), (140, -14, 26))]
    for x, a, c in ((-60, 26, ROUGE), (96, -24, VERT)): dx = -math.sin(math.radians(a)); trait(s, [(x, y0 + 40), (x + dx * 330, y0 + 40 + 330)], "#C9C6BE", 11); trait(s, [(x + dx * 250, y0 + 290), (x + dx * 372, y0 + 412)], c, 26); s.pose(tourne(fige(crouton(104, 3)), a), x, y0 + 14, .4, "centre"); trait(s, [(x - 26, y0 + 12), (x - 24, y0 - 24)], "#F6CE50", 15); trait(s, [(x + 14, y0 + 2), (x + 16, y0 - 30)], "#F6CE50", 12)
    r.fermer(s); return s


# ---------------------------------------------------------------------------------------------------------------------
# Les épices, de la pincée à la louchée
# ---------------------------------------------------------------------------------------------------------------------
def tas(l, h, graine=1): return pate(l, h, [("p", [(0, .86), (.10, .70), (.30, .30), (.42, .09), (.60, .09), (.72, .32), (.90, .70), (1, .86)]), ("e", .40, .0, .62, .30), ("e", .0, .62, 1, 1.0)], ROUGE, .16, graine, .30)
def epices_pincee():
    s = Scene(); r = Recipient(420, 70, (1, .94, .74, .56, .52), contenu="#F3EAD8", creux=.10, aplati=.40).poser(s); s.pose(tas(250, 150, 3), 0, r.y - 44, .4); pluie(s, 16, (0, r.y, 150, 44), rond(ROUGE, 7, 12), 3); r.fermer(s); return s
def epices_cuillere():
    s = Scene(1100, 800); trait(s, [(90, 96), (400, 250)], "#C08A45", 40); s.pose(boule(56, "#C08A45", .3), 404, 252, 0, "centre"); r = Recipient(400, 90, (1, .95, .80, .50), "#C08A45", "#8A5E28", .46, .07, .10, brillant=.2).poser(s, -90, 0); s.pose(tas(330, 200, 5), -90, r.y - 66, .4); r.fermer(s); return pluie(s, 12, (-90, 6, 210, 16), rond(ROUGE, 8, 14), 5)
def epices_louche():
    s = Scene(1000, 1100); trait(s, [(130, 210), (196, 520), (180, 640), (130, 660)], "#B9B6AE", 34); trait(s, [(176, 420), (198, 560)], BLEU, 50); r = Recipient(460, 210, (1, .98, .90, .74, .48, .20), "#B9B6AE", "#6A6660", .38, .05, .08).poser(s, -50, 0); s.pose(tas(400, 260, 7), -50, r.y - 60, .4); r.fermer(s); return pluie(s, 14, (-50, 4, 230, 14), rond(ROUGE, 9, 16), 8)


def regler_(im, k): a = np.asarray(im).astype(np.float32).copy(); a[..., :3] *= k; return Image.fromarray(a.clip(0, 255).astype(np.uint8), "RGBA")


RECETTES = {"miche": miche, "tartine": tartine, "pain-de-mie": pain_de_mie, "pain-graines": pain_graines, "quignon": quignon, "mouillettes": mouillettes, "pain-planche": pain_planche, "pain-chocolat": pain_chocolat, "pain-au-lait": pain_au_lait, "pains-jumeaux": pains_jumeaux,
            "pain-noix": pain_noix, "couronne": couronne, "pain-surprise": pain_surprise, "pain-epice": pain_epice, "pain-fourre": pain_fourre, "pain-forteresse": pain_forteresse, "pain-geant": pain_geant, "pain-ile": pain_ile, "pain-roue": pain_roue, "pantoufle": pantoufle, "triangles": triangles, "tranche": tranche_nue,
            "soupe-veloute": soupe_veloute, "soupe-gratinee": soupe_gratinee, "soupe-poisson": soupe_poisson, "soupe-tasse": soupe_tasse, "soupe-epicee": soupe_epicee, "soupe-caillou": soupe_caillou, "marmite": marmite, "soupiere": soupiere, "soupe-fruits": soupe_fruits, "bol-breton": bol_breton, "louche-pleine": louche_pleine, "goutte": goutte,
            "assiette": assiette_vide, "tourte": tourte, "quiche": quiche, "gratin": gratin, "cocotte": cocotte, "poisson-plat": poisson_plat, "coquillages-plat": coquillages_plat, "couscous": couscous, "omelette": omelette, "riz": riz, "coupe-crevettes": coupe_crevettes,
            "volaille": volaille, "legumes-farcis": legumes_farcis, "steak": steak, "croque": croque, "fondue": fondue, "epices-pincee": epices_pincee, "epices-cuillere": epices_cuillere, "epices-louche": epices_louche}

def ecrire(nom, recette):
    im = recette().rendu(); im = im.crop(im.getbbox()); hd = taille(im, min(368 / im.height, 392 / im.width)); hd.save(os.path.join(IMAGES, "icones-hd", nom + ".png")); taille(im, 160 / max(im.size)).save(os.path.join(IMAGES, "icones", nom + ".png")); return hd.size


def planche(ids, vue):
    C, c = 8, 190; o = Image.new("RGB", (C * c, ((len(ids) + C - 1) // C) * (c + 14)), "#EBDDC2"); d = ImageDraw.Draw(o); teintes = [("#D9742E", "#6C8FA8"), ("#C8452E", "#7A9A5A"), ("#B9863A", "#C98A5A"), ("#8FA84A", "#E6D3A8")]
    for i, n in enumerate(ids): im = recolorier(Image.open(os.path.join(IMAGES, "icones-hd", n + ".png")).convert("RGBA"), *teintes[i % 4]); im = taille(im, (c - 14) / max(im.size)); x, y = i % C * c, i // C * (c + 14); o.paste(im, (x + (c - im.width) // 2, y + c - 6 - im.height), im); d.text((x + 6, y + c - 2), n, fill="black")
    o.save(vue, quality=90); print(vue, o.size)


def lancer(recettes):
    """[forme…] [--vue planche.png] [--planche] : compose les formes demandées (toutes sinon) ; --planche montre sans recomposer."""
    args = [a for a in sys.argv[1:] if not a.startswith("--")]; vue = sys.argv[sys.argv.index("--vue") + 1] if "--vue" in sys.argv else None; ids = [a for a in args if a != vue] or list(recettes)
    if "--planche" not in sys.argv:
        for n in ids: print(n, *ecrire(n, recettes[n]), flush=True)
    if vue: planche(ids, vue)


if __name__ == "__main__": lancer(RECETTES)
