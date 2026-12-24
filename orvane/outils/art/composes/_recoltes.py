"""Les trente récoltes communes, celles qu'on trouve dans plusieurs pays : six par métier, du niveau 1 au niveau 170. Chacune prend son nom au pied de la lettre.

    python3 outils/art/composes/_recoltes.py [id…] [--vue planche.png]     écrit art/images/composes/<id>.png ; ensuite : plan_atlas.py, puis atlas.py recoltes

La planche les réduit à 176 pixels (236 pour les arbres : plan_atlas.py, ARBRES). Elles doivent se reconnaître à 55 unités du monde : une silhouette, une idée, pas de détail fin.
"""
import importlib.util, math, os, random, sys

DOSSIER = os.path.dirname(os.path.abspath(__file__)); sys.path.insert(0, os.path.dirname(DOSSIER))
import composer
from composer import *
from composer import _relief, _rampe, _grain, _source

HAUT = 300
VERT, PAILLE, PIERRE, ENCRE = "#5E8F3A", "#D9B45A", "#8F9290", "#2B1D16"


def _de(zone, *noms):
    """Emprunte les outils d'un pays."""
    s = importlib.util.spec_from_file_location("outils_" + zone.replace("-", "_"), os.path.join(DOSSIER, zone + ".py")); m = importlib.util.module_from_spec(s); s.loader.exec_module(m); return [getattr(m, n) for n in noms]


epi_d_orge, planter = _de("abyscuits", "epi", "planter")
truite, ramure, incruster = _de("foret-noire", "truite", "ramure", "incruster")
tiges, crocus = _de("bayou-baisse", "tiges", "crocus")
(visage,), (grains,) = _de("caves-de-roquefort-knox", "visage"), _de("grande-savarine", "grains")


# ---------------------------------------------------------------------------------------------------------------------
# Morceaux
# ---------------------------------------------------------------------------------------------------------------------
def herbe(s, *l, c=VERT):
    for x, y, large in l: s.pose(teinter(prendre("touffe-herbe", large=large), c, .55), x, y - 16, .2)
    return s


def yeux(s, x, y, d, ecart=1.15, regard=(0, 0), k=(1, 1)):
    """Deux yeux ronds ; k : la taille de chacun, pour les airs ahuris."""
    for e, q in ((-1, k[0]), (1, k[1])): s.pose(boule(d * q, "#FFFDF4", .2), x + e * d * ecart / 2, y, .3, "centre").pose(boule(d * .48 * q, ENCRE, .9), x + e * d * ecart / 2 + regard[0] * d * .18, y + regard[1] * d * .18, 0, "centre")
    return s


def sourire(s, x, y, l, couleur=ENCRE, e=8, creux=.35): return fil(s, [(x + l * (t - .5), y - l * creux * (1 - (2 * t - 1) ** 2)) for t in (0, .2, .4, .6, .8, 1)], couleur, e)


def gerbe(s, couleur, brins, haut=330, x0=0, y0=0):
    """Des épis de blé en éventail. brins : (angle, écart au pied, taille)."""
    e = sans(_source("i:epis"))
    for a, x, k in brins:
        t = recolorier(e, couleur if isinstance(couleur, str) else couleur[len(brins) % len(couleur)]).rotate(40 + a, Image.BICUBIC, expand=True); t = t.crop(t.getbbox()); s.pose(taille(t, haut * k / t.height), x0 + x, y0, .3)
    return s


def croissant(d, couleur="#F7D86C", tourne=-24):
    im = boule(d, couleur, .3); a = np.asarray(im).copy(); y, x = np.mgrid[0:a.shape[0], 0:a.shape[1]] / d; a[..., 3] = np.where(np.hypot(x - .68, y - .42) < .42, 0, a[..., 3]); im = Image.fromarray(a, "RGBA").rotate(tourne, Image.BICUBIC, expand=True); return contourner(im.crop(im.getbbox()), 2)


def ronds(s, l=430, y=0):
    """Les ronds dans l'eau, qui vont avec n'importe quelle eau."""
    K = 2; h = int(l * .42); g = Image.new("L", (l * K, h * K)); d = ImageDraw.Draw(g)
    for k, f in ((.99, 150), (.78, 200)): m = (1 - k) / 2; d.ellipse((l * K * m, h * K * m, l * K * (1 - m), h * K * (1 - m)), outline=f, width=9)
    o = Image.new("RGBA", (l, h), (240, 252, 255, 0)); o.putalpha(g.resize((l, h), Image.LANCZOS)); return s.pose(o, 0, y - h * .5, 0)


def banc(l=430): return prendre("banc", large=l)


def assis(s, im, x, y, h, angle=-84, miroir=False):
    """Un poisson assis bien droit, la queue sur les lattes."""
    p = im.transpose(Image.FLIP_LEFT_RIGHT) if miroir else im; p = p.rotate(-angle if miroir else angle, Image.BICUBIC, expand=True); p = p.crop(p.getbbox()); return s.pose(taille(p, h / p.height), x, y, .35)


def note(s, x, y, couleur="#3A4150"):
    tiges(s, [[(x + 22, y), (x + 22, y + 84), (x + 58, y + 56)]], 11, 11, couleur, 0); return s.pose(boule(48, couleur, .6, .8), x + 2, y - 6, 0, "centre")


def roche(large, couleur=PIERRE, force=.55, clarte=0.0): return teinter(prendre("rochers", large=large), couleur, force, clarte)


def eclat(s, x, y, d, couleur="#FFFFFF"):
    """Un éclat à quatre pointes."""
    K = 4; g = Image.new("L", (d * K, d * K)); c = d * K / 2; ImageDraw.Draw(g).polygon([(c + r * math.cos(a), c + r * math.sin(a)) for i in range(8) for a, r in ((i * math.pi / 4, c * (.98 if i % 2 == 0 else .20)),)], fill=255)
    o = Image.new("RGBA", (d, d), tuple(int(v) for v in rvb(couleur)) + (0,)); o.putalpha(g.resize((d, d), Image.LANCZOS)); return s.pose(lueur(int(d * 1.5), couleur, .5), x, y, 0, "centre").pose(o, x, y, 0, "centre")


def feuilles(couleur, nervure, haut=150): return [prendre("i:feuille", haut=haut, c1=couleur, c2=nervure, angle=a) for a in (-20, 40, 100)]


# ---------------------------------------------------------------------------------------------------------------------
# Moissonneur
# ---------------------------------------------------------------------------------------------------------------------
def avoine():
    """Folle : elle part dans tous les sens, louche et tire la langue."""
    s = Scene(1000, 760); r = random.Random(4); grain = contourner(boule(46, "#E6C765", .7, .56), 1)
    for x, h, p in ((-60, 250, -150), (56, 270, 158), (-30, 350, -76), (34, 330, 92), (0, 400, 6)):
        P = [(x * .3 + p * (i / 8) ** 1.7 + 10 * math.sin(i * 1.4 + x), h * i / 8) for i in range(9)]; tiges(s, [P], 13, 8, "#A98F3C", .25)
        for i in range(3, 9):
            for e in (-1, 1): a, b = P[i][0] + e * (58 - 5 * i) + r.uniform(-7, 7), P[i][1] - 16 + r.uniform(-9, 9); fil(s, [P[i], (a, b + 8)], "#B79C48", 5); s.pose(grain.rotate(90 - e * 28 + r.uniform(-14, 14), Image.BICUBIC, expand=True), a, b - 10, .3, "centre")
    herbe(s, (-70, 0, 250), (74, 0, 240), c="#A9A24A"); s.pose(teinter(prendre("touffe-herbe", large=300), PAILLE, .85, .12), 0, -6, .3)
    yeux(s, 0, 104, 74, 1.15, (0, 0), (1.18, .8)); return s.pose(boule(38, "#E8707A", .4, 1.4), 10, 46, .2, "centre")


def orge():
    """Perlée : elle a mis son collier."""
    s = Scene(900, 800); e = epi_d_orge()
    for x, a, k in ((-34, 32, .92), (36, -32, .92), (-14, 12, 1.04), (18, -12, 1.0)): P = (x * 1.6, 130); fil(s, [(x * .3, 0), P], "#B79A3C", 15); planter(s, taille(e, k), *P, a)
    herbe(s, (-58, 0, 220), (64, 0, 210), c="#8E9A48")
    for i in range(11): t = i / 10 * 2 - 1; s.pose(boule(38 + 14 * (1 - t * t), "#FBF3EA", 1), t * 116, 150 - 74 * (1 - t * t), .4, "centre")
    return s


def seigle():
    """Grincheux : il s'est levé du mauvais pied."""
    s = Scene(900, 800); gerbe(s, "#8C7040", ((34, -56, .92), (-34, 56, .92), (16, -26, 1.06), (-16, 26, 1.06), (0, 0, 1.12)), 350); s.pose(teinter(prendre("touffe-herbe", large=300), "#7E7A44", .7), 0, -12, .3)
    s.pose(boule(184, "#A88A54", .15, .86), 0, 22, .4); return visage(s, 0, 112, 168, 0, 1.0, ENCRE)


def epeautre():
    """Têtu comme une mule : les oreilles y sont, et il n'avancera pas."""
    s = Scene(900, 860); gerbe(s, "#CE9438", ((40, -64, .86), (-40, 64, .86), (18, -30, 1.0), (-18, 30, 1.0)), 330)
    for e in (-1, 1): o = oreille(78, 190); planter(s, o, e * 50, 214, -e * 24, .4)
    s.pose(boule(196, "#9A8D80", .12, 1.02), 0, 66, .4).pose(boule(138, "#DCD1C3", .2, .74), 0, 34, .3)
    for e in (-1, 1): s.pose(boule(17, ENCRE, .3, 1.3), e * 24, 94, 0, "centre")
    yeux(s, 0, 186, 50, 1.6, (1, 0)); [fil(s, [(e * 66, 212), (e * 20, 204)], ENCRE, 10) for e in (-1, 1)]; sourire(s, 0, 56, 60, ENCRE, 7, -.18); return herbe(s, (-112, 0, 180), (116, 0, 170), c="#8E9A48")


def oreille(l, h, dehors="#8C8076", dedans="#E0A898"):
    s = Scene(l * 2, h + 60); s.pose(contourner(boule(l, dehors, .15, h / l), 2), 0, 0, 0); return s.pose(boule(l * .56, dedans, 0, h * .74 / (l * .56)), 0, h * .10, 0).im.crop(s.im.getbbox())


def tresse(s, x, y, n, d, couleur, e=1):
    for i in range(n): s.pose(contourner(boule(d * (1 - .04 * i), couleur, .5, .62), 1).rotate((-1) ** i * 36, Image.BICUBIC, expand=True), x + (-1) ** i * d * .16 + e * i * 5, y - i * d * .42, .35, "centre")
    y -= n * d * .42; x += e * n * 5; [s.pose(boule(d * .5, "#D8353A", .6, .72).rotate(k * 24, Image.BICUBIC, expand=True), x + k * d * .30, y, .3, "centre") for k in (-1, 1)]; s.pose(boule(d * .26, "#A81F2A", .5), x, y, 0, "centre")
    return s.pose(teinter(prendre("touffe-herbe", large=d * .8), couleur, .95, .1).transpose(Image.FLIP_TOP_BOTTOM), x, y - d * .72, .2)


def mais():
    """À tresses, avec un ruban à chaque bout."""
    s = Scene(900, 900); f = prendre("i:feuille", c1="#6FA83C", c2="#4C7E2C", angle=45)
    for a in (-40, 40): planter(s, taille(f, .92, .46), a * .5, -6, -a * .86, .3)
    ramure(s, [[(0, 30, 130), (0, 120, 190), (0, 270, 186), (0, 380, 122), (0, 430, 46)]], "#F2BC38", .05, .15, 2, grains(29), .4, .8)
    s.pose(teinter(prendre("touffe-herbe", large=190), "#C97F2E", .95, .1), 0, 398, .3)
    for e in (-1, 1): tresse(s, e * 108, 368, 7, 72, "#D58A34", e)
    for a in (-24, 24): planter(s, taille(f, .52, .42), a * 1.6, -14, -a * 1.7, .35)
    yeux(s, 0, 286, 62, 1.42); sourire(s, 0, 236, 84, "#7A3E14", 10); [s.pose(boule(32, "#F2885A", 0, .7), e * 72, 242, 0, "centre") for e in (-1, 1)]; return herbe(s, (-96, -4, 150), (98, -4, 150))


def millet():
    """Des mille nuits : un croissant de lune, des étoiles, et un tapis qui attend au pied."""
    s = Scene(960, 860); s.pose(lueur(420, "#8B7BE0", .75), 0, 250, 0, "centre").pose(croissant(210), 96, 330, 0, "centre").pose(prendre("fx-etoiles", large=360), -10, 250, 0)
    t = prendre("i:tissu", large=430, c1="#5A3E8E", c2="#E2B044"); s.pose(taille(t, .50, 1), 0, -34, .4)
    for x, h, p in ((-84, 230, -56), (78, 240, 50), (0, 300, -6)): tiges(s, [[(x * .4, 0), (x * .8, h * .5), (x + p * .4, h)]], 15, 12, "#7F8C46", .3); ramure(s, [[(x + p * .4, h - 16, 40), (x + p * .62, h + 50, 74), (x + p * .9, h + 122, 62), (x + p, h + 160, 24)]], "#CDA855", .05, .15, 3, grains(17), .4, .8)
    return herbe(s, (-30, 6, 190), (52, 0, 170), c="#7F8C46")


# ---------------------------------------------------------------------------------------------------------------------
# Cueilleur
# ---------------------------------------------------------------------------------------------------------------------
def persil():
    """Frisé : il garde ses bigoudis."""
    s = Scene(900, 820); p = tranche(prendre("persil-tant", large=520), .02, 0, .98, .50); p = p.crop(p.getbbox()); t = taille(tranche(p, .22, 0, .78, .86), 1); t = t.crop(t.getbbox())
    for x, y, a, k in ((-104, 26, 24, .84), (104, 26, -24, .84), (0, 116, 0, .96), (0, 0, 0, 1.0)): s.pose(taille(t.rotate(a, Image.BICUBIC, expand=True), k), x, y, .3)
    c = prendre("i:bouchon", haut=104, c1="#F07FA8")
    for x, y, a in ((-150, 172, 34), (-78, 286, 66), (54, 304, 108), (148, 190, 146), (-6, 176, 88)): s.pose(c.rotate(a, Image.BICUBIC, expand=True), x, y, .4, "centre")
    return herbe(s, (-86, 0, 210), (86, 0, 200))


def thym():
    """Du talus : planté dans la pente, cramponné."""
    s = Scene(980, 760); t = Image.new("L", (520, 300)); ImageDraw.Draw(t).polygon([(6, 268), (30, 222), (130, 138), (260, 66), (356, 30), (430, 44), (478, 120), (510, 226), (504, 276), (300, 292), (90, 288)], fill=255)
    m = np.asarray(t.filter(ImageFilter.GaussianBlur(7))) > 128; l = _relief(m, 70) * _grain(*m.shape, 5, .16); im = Image.fromarray(np.dstack([_rampe(rvb("#93683C"), np.clip(l, 0, 2)), m * 255]).clip(0, 255).astype(np.uint8), "RGBA"); s.pose(contourner(im, 2), 0, -24, 0)
    for x, y, h, a in ((-160, 54, 160, 26), (-66, 104, 190, 20), (38, 150, 214, 10), (138, 148, 184, -12)):
        b = prendre("i:herbes", haut=h, c1="#86A266", c2="#7A5A38", angle=42 + a); s.pose(b, x, y - 34, .4); r = random.Random(int(x)); [s.pose(boule(r.uniform(20, 30), "#B78BE0", .7), x + r.uniform(-h * .34, h * .34), y + h * r.uniform(.42, .84), .2, "centre") for _ in range(6)]
    for x, y, d in ((-190, 2, 44), (-120, -12, 56), (120, -14, 46)): s.pose(boule(d, PIERRE, .2, .78), x, y, .3)
    return herbe(s, (204, -8, 150), c="#7F9A52")


def laurier():
    """Sauce : il en a jusqu'aux chevilles, et sur la tête."""
    s = Scene(900, 860); s.pose(flaque(430, "#8E4A20", 180, 3), 0, -52).pose(tronc(180, 120, "#7A5A3A"), 0, 16, .3); b = bouquet(feuilles("#3F7A3C", "#8DB45A", 128), 380, 300, 26, 3); s.pose(napper(b, "#9A4F1E", .13, 1.0, 5, gouttes=6), 0, 108, .35)
    for x, y, d in ((-128, 8, 54), (110, -6, 66), (20, -30, 48)): s.pose(boule(d, "#B9682E", .8, .5), x, y, .1, "centre")
    return s


def cepes():
    """En rond, et l'aîné ne sort jamais sans son chapeau."""
    s = Scene(960, 780); c = lambda h: prendre("i:champignon", haut=h, c1="#A8703A", c2="#7E4E28"); herbe(s, (-150, 64, 200), (150, 64, 200))
    for x, y, h in ((-120, 86, 150), (118, 90, 146)): s.pose(c(h), x, y, .3)
    s.pose(c(270), 0, 24, .4).pose(prendre("h:chapeau-avant", large=210, c1="#3E4658", c2="#C9383A", angle=-7), 4, 218, .45)
    for x, y, h in ((-172, 0, 158), (170, 4, 150), (-78, -44, 128), (84, -46, 134)): s.pose(c(h), x, y, .4)
    return herbe(s, (4, -56, 170))


def poivre():
    """Rose jusqu'au bout des grappes ; un nuage part tout seul : atchoum."""
    s = Scene(900, 860); s.pose(tronc(150, 110, "#8A6242"), 0, 0, 0).pose(bouquet(feuilles("#6FA04A", "#4C7434", 112), 400, 310, 28, 6), 0, 84, .35)
    for x, y, h, a in ((-130, 150, 132, 10), (-44, 236, 126, -14), (64, 252, 130, 8), (140, 160, 136, -8), (6, 128, 142, 4), (-104, 300, 108, 12), (118, 324, 104, -10)): s.pose(prendre("i:baies", haut=h, c1="#EE8794", c2="#6FA04A", angle=a), x, y - h * .3, .4)
    return herbe(s, (-60, 0, 180), (64, 0, 170))


def safran():
    """Des crêtes : il fleurit tout en haut, là où il faut aller le chercher."""
    s = Scene(960, 900); s.pose(roche(520, "#8C8498", .5), 0, -20, 0)
    for x, y, h, c in ((-128, 128, 216, "#A46AD8"), (134, 96, 206, "#9A5ED0"), (22, 214, 276, "#7F45C4")): s.pose(crocus(h, c).rendu(), x, y, .4)
    return herbe(s, (-150, 104, 120), (150, 78, 116), (24, 196, 130))


# ---------------------------------------------------------------------------------------------------------------------
# Pêcheur : un banc de poissons est un banc
# ---------------------------------------------------------------------------------------------------------------------
def gardons():
    """Un banc de gardons, frais tous les trois."""
    s = Scene(940, 780); ronds(s, 520, 26); s.pose(banc(470), 0, 0); g = truite(330, "#8FA9B4", "#F2F6F4", "#6C8792", "#FF8E6A")
    for x, y, h, m in ((-128, 70, 236, False), (4, 88, 262, True), (132, 72, 230, False)): assis(s, g, x, y, h, -80 + x * .05, m)
    return s


def ecrevisses():
    """Le trou est bien gardé."""
    s = Scene(940, 760); ronds(s, 540, 20); p = [roche(190, PIERRE, .25), teinter(prendre("cailloux-fougere", large=200), PIERRE, .2)]
    for x, y in ((-168, 60), (166, 62), (-84, 104), (88, 106)): s.pose(tranche(p[0], .30 if x < 0 else 0, 0, 1 if x < 0 else .72, 1), x, y, .3)
    s.pose(boule(300, "#1B2530", 0, .46), 0, 30, 0).pose(boule(190, "#A64A34", .5, .8), 0, 66, .4)
    for e in (-1, 1): fil(s, [(e * 34, 190), (e * 44, 236)], "#7E3426", 14); s.pose(boule(48, "#FFFDF4", .2), e * 46, 250, .2, "centre").pose(boule(24, ENCRE, .9), e * 46 + 4, 250, 0, "centre"); q = prendre("i:pince", haut=196, c1="#C25A3E", angle=6); planter(s, q if e < 0 else q.transpose(Image.FLIP_LEFT_RIGHT), e * 96, 60, e * -24, .4)
    for e in (-1, 1): fil(s, [(e * 20, 206), (e * 60, 330), (e * 130, 372)], "#8E3E2C", 7)
    sourire(s, 0, 132, 60, "#5A1E14", 8)
    for x, y, k in ((-176, -30, .9), (178, -28, .9), (-62, -58, .8), (66, -60, .78)): s.pose(taille(tranche(p[0], 0, .42, .5, 1), k), x, y, .35)
    return s


def truites():
    """Lustrées : elles brillent, et l'une repasse encore un coup de chiffon."""
    s = Scene(940, 800); ronds(s, 520, 26); s.pose(banc(470), 0, 0); assis(s, truite(360, "#7F9A6C", "#F7E9D8", "#C4283E", "#FF6A6A"), -92, 76, 290, -80); assis(s, truite(360, "#93A67A", "#F7E9D8", "#C4283E", "#FF6A6A"), 92, 78, 280, -82, True)
    s.pose(prendre("i:tissu", large=130, c1="#F4C64A", c2="#D8353A", angle=16), 10, 126, .35)
    for x, y, d in ((-150, 330, 84), (150, 300, 70), (-30, 356, 58), (46, 230, 50)): eclat(s, x, y, d, "#FFF8D8")
    return s


def carpes():
    """Bavardes : celles-là, on ne les tient plus."""
    s = Scene(980, 860); ronds(s, 540, 26); s.pose(banc(480), 0, 0); c = truite(390, "#C08A2E", "#F6E3B4", "#8A5A1C", "#F0884A"); assis(s, c, -104, 70, 268, -74, True); assis(s, c, 104, 70, 276, -74)
    for x, y, l, e in ((-96, 404, 176, 1), (120, 442, 200, -1)): b = contourner(boule(l, "#FFFDF6", 0, .56), 3, "#5A4A3A"); fil(s, [(x + e * 6, y - l * .2), (x + e * 26, y - l * .42)], "#FFFDF6", 22); s.pose(b, x, y, .15, "centre"); [s.pose(boule(l * .13, "#6A5442", .3), x + k * l * .22, y + 2, 0, "centre") for k in (-1, 0, 1)]
    return s


def homards():
    """Bleu de se retrouver là : le casier est complet."""
    s = Scene(960, 800); ronds(s, 540, 22); pince = prendre("i:pince", haut=170, c1="#3F67B4", angle=6)
    planter(s, pince, -186, 78, 46, .3); planter(s, pince.transpose(Image.FLIP_LEFT_RIGHT), 186, 78, -46, .3)
    m = Image.new("L", (430, 270)); d = ImageDraw.Draw(m); d.pieslice((4, 4, 426, 500), 180, 360, fill=255); d.rectangle((4, 250, 426, 266), fill=255); dedans = Image.new("RGBA", m.size, (30, 34, 48, 255)); dedans.putalpha(m); s.pose(contourner(dedans, 3), 0, 14, 0)
    yeux(s, 0, 150, 62, 1.5); s.pose(boule(150, "#3F67B4", .4, .5), 0, 40, .3); s.pose(boule(46, "#1E2F5A", 0, .6), 0, 92, 0, "centre")
    for k in (-3, -2, -1, 0, 1, 2, 3): x = k * 62; h = 250 * math.sqrt(max(0, 1 - (k / 3.45) ** 2)); fil(s, [(x, 14), (x, 14 + h)], "#A87842", 13)
    for y in (78, 146, 210): l = 212 * math.sqrt(max(0, 1 - (y / 262) ** 2)); fil(s, [(-l, y + 8), (l, y + 8)], "#C9A06A", 9)
    fil(s, [(212 * math.cos(a), 14 + 252 * math.sin(a)) for a in np.linspace(0, math.pi, 22)], "#8A5E30", 26); s.pose(contourner(taille(teinter(prendre("i:buche", large=470, c1="#8A5E30"), "#8A5E30", .3), .12, 1), 1), 0, -14, .3)
    fil(s, [(0, 262), (60, 330), (150, 336)], "#E9DCC0", 8); return s.pose(boule(96, "#E8602C", .8), 180, 336, .3, "centre").pose(boule(40, "#FFF3DC", .4), 180, 344, 0, "centre")


def esturgeons():
    """De minuit : l'heure du bonnet."""
    s = Scene(980, 900); s.pose(croissant(150), 176, 430, 0, "centre"); ronds(s, 520, 26); s.pose(banc(470), 0, 0); g = truite(420, "#3F4A6E", "#C9D0E4", "#2A3252", "#8C7BD8")
    assis(s, g, -96, 70, 330, -82); assis(s, g, 88, 72, 300, -82, True)
    s.pose(prendre("h:bonnet-avant", haut=128, c1="#C8424A", c2="#F6ECD6", angle=8), -104, 352, .4).pose(prendre("h:bonnet-avant", haut=118, c1="#4C78B8", c2="#F6ECD6", angle=-10), 96, 326, .4)
    for x, y, d in ((-190, 330, 44), (10, 470, 50), (210, 250, 40)): eclat(s, x, y, d, "#FFE9A0")
    return s


# ---------------------------------------------------------------------------------------------------------------------
# Saunier
# ---------------------------------------------------------------------------------------------------------------------
def sel():
    """Gris, avec son petit râteau : le premier tas d'une longue carrière."""
    s = Scene(900, 700); s.pose(prendre("i:sel-cristal", large=250, c1="#AEB6BA"), -120, 34, 0).pose(prendre("i:sel-tas", large=480, c1="#C6CCCD"), 16, -26, .4).pose(prendre("i:sel-cristal", large=150, c1="#D6DADA"), 176, -36, .35)
    for x, y, d in ((-70, 158, 70), (120, 60, 54), (-168, 120, 46)): eclat(s, x, y, d)
    return s


def fer_blanc():
    """Le fer-blanc pousse déjà en boîtes."""
    s = Scene(920, 800); s.pose(roche(520, "#7E8890", .7), 0, -20, 0); b = lambda h, a: prendre("i:conserve", haut=h, c1="#C8CFD4", c2="#8E9AA4", angle=a)
    for x, y, h, a in ((-10, 226, 190, -10), (-172, 92, 150, 18), (166, 58, 156, -20)): s.pose(b(h, a), x, y, .45)
    s.pose(tranche(roche(250, "#6E7880", .7), 0, .30, 1, 1), -40, -48, .4); [eclat(s, x, y, d) for x, y, d in ((44, 384, 70), (-198, 236, 50), (204, 198, 54))]; return herbe(s, (190, -30, 130), (-214, -26, 120))


def baton(h, d, couleur):
    """Un bâton de craie : tout droit, le bout plat, un peu usé."""
    y, x = np.mgrid[0:h, 0:d].astype(np.float32); u = (x - (d - 1) / 2) / (d / 2); bord = d * .16 * np.sqrt(np.clip(1 - u * u, 0, 1)); m = (np.abs(u) < .98) & (y > d * .16 - bord) & (y < h - 1 - d * .16 + bord); dessus = (y < d * .16 + bord) & m
    l = np.where(dessus, 1.12, .62 + .62 * np.exp(-((u + .30) / .52) ** 2)) * _grain(h, d, h, .10); return contourner(Image.fromarray(np.dstack([_rampe(rvb(couleur), np.clip(l, 0, 2)), m * 255]).clip(0, 255).astype(np.uint8), "RGBA"), 2, "#5A5E66", .8)


def craie():
    """Une veine de craie dans l'ardoise : quelqu'un s'en est déjà servi."""
    s = Scene(920, 800); s.pose(regler(roche(540, "#4C5866", .85), .92, 1.05), 0, -20, 0); c = baton
    for x, y, a, h, q in ((-160, 108, 22, 120, "#F7F6F0"), (-44, 270, 20, 120, "#F2A9B8"), (28, 288, -6, 150, "#F7F6F0"), (98, 254, -30, 120, "#9CC4EA"), (196, 60, -34, 122, "#F7F6F0"), (-206, 78, 44, 92, "#F5DC7C")): planter(s, c(h, 40, q), x, y, a, .4)
    W = "#F2F1EA"; fil(s, [(4 + 62 * math.cos(a), 128 + 62 * math.sin(a)) for a in np.linspace(0, 2 * math.pi, 22)], W, 9); [s.pose(boule(15, W, 0), 4 + e * 22, 146, 0, "centre") for e in (-1, 1)]; sourire(s, 4, 114, 62, W, 8)
    return s.pose(c(104, 38, W).rotate(76, Image.BICUBIC, expand=True), -92, -44, .35)


def etain():
    """Chantant : l'étain crie quand on le plie ; celui-là chante."""
    s = Scene(960, 860); s.pose(roche(500, "#8A92A0", .7), 0, -20, 0); s.pose(prendre("i:lingot", large=250, c1="#D2D8DE", angle=6), -20, 226, .45).pose(prendre("i:lingot", large=170, c1="#C2C9D0", angle=-8), 176, 66, .4)
    yeux(s, 0, 176, 56, 1.5, (0, .6)); s.pose(boule(96, "#33222A", 0, 1.1), 0, 92, .2, "centre").pose(boule(56, "#E0707A", .3, .7), 0, 66, 0, "centre")
    note(s, -196, 330, "#54607A"); note(s, 150, 400, "#54607A"); return eclat(s, 74, 330, 64)


def sucre():
    """Un rocher de sucre : les morceaux sont déjà coupés."""
    s = Scene(920, 820); s.pose(prendre("i:craie", large=390, c1="#F1DEC8"), -70, -20, 0).pose(prendre("i:gemme", large=230, c1="#F7C9D2"), 150, -10, .35).pose(prendre("i:sucre-cube", large=290, c1="#FBF4E8"), -30, 190, .45).pose(prendre("i:sucre-cube", large=150, c1="#FFFDF6"), 90, -40, .4).pose(prendre("i:sucre-cube", large=120, c1="#FBF4E8"), -196, -34, .4)
    for x, y, d in ((-40, 470, 74), (196, 190, 60), (-210, 210, 50)): eclat(s, x, y, d, "#FFF4F0")
    return s


def cuivre():
    """À casserole : le manche dépasse déjà."""
    s = Scene(940, 880); s.pose(roche(520, "#7C6A60", .6), 0, -20, 0); p = regler(teinter(prendre("o:poele", haut=320, c1="#D07A42", c2="#8A4A28"), "#D27F48", .82, .16), 1.12, 1.1); s.pose(p.rotate(26, Image.BICUBIC, expand=True), -60, 176, .4)
    s.pose(prendre("i:lingot", large=200, c1="#D8834A", angle=-6), 150, 120, .45).pose(prendre("i:lingot", large=170, c1="#C0703E", angle=10), -160, -30, .4)
    for a in ([(-20, 60), (20, 110), (4, 160), (50, 206)], [(110, 20), (142, 60), (130, 100)]): tiges(s, [a], 20, 8, "#DE8A4E", .3)
    return eclat(eclat(s, 40, 380, 70, "#FFE3C4"), 214, 232, 54, "#FFE3C4")


# ---------------------------------------------------------------------------------------------------------------------
# Bûcheron
# ---------------------------------------------------------------------------------------------------------------------
def fagot(l, graine=1, couleurs=("#A9793F", "#8A5C2E", "#C2935A")):
    """Une brassée de bois mort, serrée par une ficelle."""
    s = Scene(int(l * 1.7), int(l * 1.1)); r = random.Random(graine); s.oy = s.im.height // 2
    for i in range(17): y = (i / 16 - .5) * l * .40 + r.uniform(-4, 4); e = l * r.uniform(.44, .54); k = r.uniform(-.10, .10); fil(s, [(-e, y * 1.25 - k * l), (0, y * .74), (e * r.uniform(.94, 1.06), y * 1.3 + k * l)], r.choice(couleurs), l * r.uniform(.045, .07))
    for x in (-l * .02, l * .035): fil(s, [(x, -l * .215), (x + l * .02, 0), (x, l * .215)], "#E8CF9A", l * .034)
    return s.im.crop(s.im.getbbox())


def fagots():
    """Un arbre qui livre ses fagots déjà ficelés."""
    s = Scene(980, 900); s.pose(tronc(300, 220, "#86603A"), 0, 0, 0); [s.pose(b, x, y, .35, "centre") for b, x, y in ((bouquet(feuilles("#7E9A44", "#5C7430", 92), 250, 170, 14, 2), -120, 340), (bouquet(feuilles("#7E9A44", "#5C7430", 92), 260, 180, 14, 5), 130, 350), (bouquet(feuilles("#8CA84E", "#5C7430", 92), 250, 170, 14, 7), 0, 430))]
    for l, x, y, a, g in ((250, -138, 262, 16, 1), (250, 142, 262, -16, 2), (270, 0, 356, 4, 3)): s.pose(fagot(l, g).rotate(a, Image.BICUBIC, expand=True), x, y, .45, "centre")
    return herbe(s.pose(fagot(230, 5).rotate(-6, Image.BICUBIC, expand=True), 128, 34, .4, "centre"), (-90, 0, 180))


def chene():
    """À rouleaux : bien mûrs, ils tombent tout seuls dans la pâte."""
    s = Scene(980, 940); s.pose(tronc(290, 240, "#8A6440"), 0, 0, 0).pose(bouquet(feuilles("#6E9440", "#4E6E2C", 116), 470, 330, 34, 4), 0, 176, .35)
    r = lambda h, a: prendre("o:rouleau", haut=h, c1="#D9A766", c2="#A8703A").rotate(a, Image.BICUBIC, expand=True)
    for x, y, h, a in ((-150, 232, 210, 20), (-30, 208, 220, -8), (108, 214, 210, 14), (-84, 356, 190, 62), (70, 366, 190, -58)): s.pose(r(h, a), x, y, .5, "centre")
    return herbe(s.pose(r(200, 78), 124, 28, .4, "centre"), (-96, 0, 180))


def liege():
    """Rieur : il fait sauter les bouchons."""
    s = Scene(980, 940); t = tronc(330, 250, "#B07A48"); s.pose(t, 0, 0, 0).pose(bouquet(feuilles("#7F9C6A", "#5C7650", 108), 450, 280, 32, 8), 0, 230, .35); b = prendre("i:bouchon", haut=104, c1="#DDB07A")
    for x, y, a in ((-160, 262, 24), (-72, 236, -12), (152, 266, -22), (74, 234, 14), (-20, 392, 40), (108, 380, -36), (-128, 380, -8)): s.pose(b.rotate(a, Image.BICUBIC, expand=True), x, y, .45, "centre")
    s.pose(boule(170, "#C98F58", .1, .86), 0, 62, .35)
    for e in (-1, 1): sourire(s, e * 40, 142, 46, ENCRE, 9, -.42)
    s.pose(rogner(boule(100, "#6A1E22", 0, .9), "rectangle", 0, .46, 1, 1), 0, 66, 0).pose(boule(46, "#F0808A", .3, .5), 0, 78, 0, "centre")
    for x, y, a in ((-196, 60, 60), (206, 100, -50)): s.pose(b.rotate(a, Image.BICUBIC, expand=True), x, y, .3, "centre")
    return herbe(s, (-110, 0, 170), (112, 0, 160))


def cannelle():
    """L'écorce s'enroule toute seule : il n'y a qu'à se baisser."""
    s = Scene(960, 920); s.pose(tronc(310, 210, "#A8663A"), 0, 0, 0).pose(bouquet(feuilles("#4F9A52", "#C9DC8A", 122), 420, 290, 28, 9), 0, 226, .35); e = lambda l, a, c="#B5683A": prendre("i:ecorce", large=l, c1=c).rotate(a, Image.BICUBIC, expand=True)
    for x, y, l, a in ((-70, 170, 170, 40), (84, 142, 180, -20)): s.pose(e(l, a, "#C2763F"), x, y, .45, "centre")
    for x, y, l, a in ((-146, -30, 200, 8), (142, -34, 210, -14), (2, -56, 190, 22)): s.pose(e(l, a), x, y, .4)
    return s


def spirale(d, couleur="#2A2024", coeur="#E8548A"):
    """Un rouleau de réglisse, avec un bonbon au milieu."""
    s = Scene(int(d * 1.5), int(d * 1.5)); s.oy = s.im.height // 2; s.pose(boule(d, "#150F12", .1), 0, 0, 0, "centre"); fil(s, [(d * .45 * (1 - i / 74) * math.cos(i * .42), d * .45 * (1 - i / 74) * math.sin(i * .42)) for i in range(60)], "#4A3A40", d * .085)
    return s.pose(boule(d * .28, coeur, .8), 0, 0, .3, "centre").im.crop(s.im.getbbox())


def reglisse():
    """Sauvage, mais déjà en rouleaux ; la racine se mâche."""
    s = Scene(940, 900); f = prendre("i:feuille", haut=104, c1="#5E9A48", c2="#3E6E30", angle=45)
    for x, h, p, d, c in ((-52, 250, -100, 170, "#F2B53A"), (52, 262, 104, 170, "#5AB6D8"), (0, 370, 0, 200, "#E8548A")):
        P = [(x * .4 + p * (i / 7) ** 1.5, h * i / 7) for i in range(8)]; tiges(s, [P], 18, 13, "#4E7A3A", .3); [planter(s, f, *P[i], (-1) ** i * 66, .3) for i in (2, 3, 4, 5)]; s.pose(spirale(d, coeur=c), P[-1][0], P[-1][1] + 20, .4, "centre")
    for x, l, a in ((-130, 190, 14), (128, 200, -20)): s.pose(prendre("i:racine", large=l, c1="#6E5238", angle=a), x, -40, .4)
    return herbe(s, (0, -10, 190), c="#4E7A3A")


def vanille():
    """Noire, longue, parfumée : une liane, ses fleurs, et les gousses qui pendent."""
    s = Scene(960, 900); ramure(s, [[(0, 0, 84), (-4, 180, 70), (0, 330, 62)], [(0, 250, 50), (-70, 330, 44), (-150, 372, 30)], [(0, 250, 50), (74, 336, 44), (156, 380, 30)]], "#9A7448", .2, .1, 3)
    tiges(s, [[(40 * math.sin(i * .9), 16 + i * 26) for i in range(12)]], 17, 14, "#4C8A40", .4); f = prendre("i:feuille", haut=150, c1="#4F9A52", c2="#8CC068", angle=45)
    for x, y, a in ((-150, 356, 66), (150, 366, -66), (-96, 372, 30), (98, 384, -30), (0, 356, 0), (-34, 120, 70), (34, 90, -70)): planter(s, f, x, y, a, .35)
    for x, y, h, b in ((-196, 350, 176, -16), (-146, 336, 214, -8), (-92, 318, 176, 8), (96, 326, 184, -8), (148, 344, 216, 8), (198, 356, 172, 18)): ramure(s, [[(x, y, 14), (x + b * .5, y - h * .4, 25), (x + b, y - h * .84, 23), (x + b * 1.7, y - h, 11)]], "#4A342A", .22, .55, int(h), ombre=.45)
    for x, y, h in ((-116, 380, 118), (122, 392, 112), (0, 414, 156)): s.pose(prendre("i:fleur", haut=h, c1="#FFF1C4", c2="#E2A23A", angle=10), x, y, .45, "centre")
    return herbe(s, (-70, 0, 190), (74, 0, 180))


# ---------------------------------------------------------------------------------------------------------------------
# Ce qui reste quand on est passé, pour toutes les récoltes d'un métier (celles des pays aussi)
# ---------------------------------------------------------------------------------------------------------------------
def reste_moissonneur():
    """Du chaume, coupé ras."""
    s = Scene(620, 360); r = random.Random(5); s.pose(flaque(330, "#8A6A3C", 130, 4), 0, -20)
    for k in range(30):
        a = r.uniform(0, 2 * math.pi); d = math.sqrt(r.random()); x, y = 140 * d * math.cos(a), 44 + 44 * d * math.sin(a); h = r.uniform(34, 58)
        s.pose(boule(12, "#6E5530", 0, .5), x, y - 3, 0); fil(s, [(x, y), (x + r.uniform(-9, 9), y + h)], r.choice(("#E3C36A", "#CFA94C", "#EFD58A")), 9)
    return s.pose(prendre("i:epis", large=110, c1="#D9B45A", c2="#8A6A3C", angle=-52), 118, -14, .3)


def reste_cueilleur():
    """Des tiges coupées net, et deux feuilles pour repartir."""
    s = Scene(620, 360); s.pose(flaque(270, "#7A5638", 112, 6), 0, -16)
    for x, h, b in ((-54, 74, -20), (-18, 104, -6), (26, 92, 12), (62, 66, 24)): tiges(s, [[(x * .5, 30), (x * .8, 30 + h * .5), (x + b, 30 + h)]], 19, 15, "#5E8A3C", .3); s.pose(boule(19, "#D9E8A8", .1, .6), x + b, 30 + h, 0, "centre")
    for x, y, a in ((-26, 58, 62), (30, 54, -58)): planter(s, prendre("i:feuille", haut=92, c1="#7DB44C", c2="#4C7E2C", angle=45), x, y, a, .3)
    return s


def reste_pecheur():
    """Des ronds dans l'eau, et trois bulles."""
    s = Scene(620, 360); ronds(s, 330, 10)
    for x, y, d in ((-26, 74, 44), (22, 96, 32), (6, 58, 24)): s.pose(boule(d, "#CFEAF8", .7), x, y, 0, "centre")
    return s


def reste_saunier():
    """Un creux, des cailloux et un peu de poussière qui brille."""
    s = Scene(620, 360); s.pose(flaque(320, "#8E8578", 132, 8), 0, -20).pose(boule(190, "#4C463E", 0, .40), 0, 12, 0)
    for x, y, d, c in ((-120, 34, 66, "#A7A29A"), (118, 30, 74, "#98938A"), (-62, -6, 52, "#B8B3AA"), (44, -14, 60, "#A7A29A"), (-6, 74, 46, "#8C877E"), (96, 74, 40, "#B8B3AA"), (-92, 76, 38, "#98938A")): s.pose(prendre("i:craie", large=d, c1=c), x, y, .35)
    return eclat(s, 10, 52, 40, "#FFFDF0")


def reste_bucheron():
    """Une souche, ses ronds, et des copeaux."""
    s = Scene(620, 420); d = 116; s.pose(tranche(tronc(170, 210, "#8A6440"), 0, .34, 1, 1), 0, 0, .3); s.pose(contourner(boule(d, "#E2BE86", 0, .44), 2, "#6E4E2E"), 0, 84, 0)
    for k in (.74, .48, .22): e = 150 * k; g = Image.new("L", (300, 132)); ImageDraw.Draw(g).ellipse((150 - e, 66 - e * .44, 150 + e, 66 + e * .44), outline=170, width=6); o = Image.new("RGBA", g.size, (140, 96, 54, 0)); o.putalpha(g); s.pose(o.resize((d, 51), Image.LANCZOS), 0, 84, 0)
    for x, y, a in ((-124, -6, 20), (118, 2, -30), (84, -26, 60), (-78, -30, -14)): s.pose(prendre("i:ecorce", large=54, c1="#D9A766", angle=a), x, y, .3)
    return herbe(s, (-84, 0, 100), (92, 6, 90))


RECETTES = {
    "reste-moissonneur": reste_moissonneur, "reste-cueilleur": reste_cueilleur, "reste-pecheur": reste_pecheur, "reste-saunier": reste_saunier, "reste-bucheron": reste_bucheron,
    "champ-d-avoine": avoine, "champ-d-orge": orge, "champ-de-seigle": seigle, "champ-d-epeautre": epeautre, "champ-de-mais": mais, "champ-de-millet": millet,
    "touffe-de-persil": persil, "touffe-de-thym": thym, "pied-de-laurier": laurier, "rond-de-cepes": cepes, "buisson-de-poivre-rose": poivre, "crocus-des-cretes": safran,
    "banc-de-gardons": gardons, "trou-a-ecrevisses": ecrevisses, "banc-de-truites": truites, "banc-de-carpes": carpes, "casier-a-homards": homards, "banc-d-esturgeons": esturgeons,
    "tas-de-sel-gris": sel, "filon-de-fer-blanc": fer_blanc, "veine-de-craie": craie, "filon-d-etain": etain, "roche-de-sucre": sucre, "filon-de-cuivre": cuivre,
    "arbre-a-fagots": fagots, "chene-a-rouleaux": chene, "chene-liege": liege, "cannelier": cannelle, "reglisse-sauvage": reglisse, "vanillier": vanille
}


if __name__ == "__main__":
    args = [a for a in sys.argv[1:] if not a.startswith("--")]; sortie = sys.argv[sys.argv.index("--vue") + 1] if "--vue" in sys.argv else None; ids = [a for a in args if a != sortie]; faits = []
    for nom, f in RECETTES.items():
        if ids and nom not in ids: continue
        im = f(); im = im.rendu() if isinstance(im, Scene) else im; pied = im.info.get("pied"); im = taille(im, min(1, HAUT / im.height, HAUT * 1.36 / im.width)); plus = PngInfo()
        if pied: plus.add_text("pied", pied)
        im.save(os.path.join(IMAGES, "composes", nom + ".png"), pnginfo=plus); faits.append((nom, im)); print(nom, im.size)
    if sortie:
        # À l'échelle du jeu sur l'herbe, avec un artisan pour repère ; puis en grand
        F = composer._police(12); hero = Image.open(sorted(composer.glob.glob(os.path.join(IMAGES, "heros", "*.png")))[0]).convert("RGBA"); col = 6; c, h = 236, 262; lig = -(-len(faits) // col); o = Image.new("RGB", (col * c, lig * h), "#6E8A5A"); d = ImageDraw.Draw(o); hero = taille(hero, 100 / hero.height)
        for k, (n, im) in enumerate(faits):
            x, y = k % col * c, k // col * h; g = taille(im, min(1, 200 / im.height, 170 / im.width)); o.paste(g, (x + 4, y + 232 - g.height), g); p = taille(im, 62 / im.height); o.paste(p, (x + c - 6 - p.width, y + 232 - p.height), p); d.text((x + 4, y + 236), n, font=F, fill="white")
        o.save(sortie); print(sortie, o.size)
