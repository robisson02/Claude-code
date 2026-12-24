"""Les Purénées : purée rayée à la fourchette, neige de crème, glace bleue, et du rouge de laine pour se réchauffer."""
from composer import *
from composer import _bruit, _grain, _lisse, _rampe, _relief, _tsv
from scipy.interpolate import PchipInterpolator


def _de(zone, *noms):
    """Emprunte les outils d'un autre pays."""
    s = importlib.util.spec_from_file_location("outils_" + zone.replace("-", "_"), os.path.join(ICI, "composes", zone + ".py")); m = importlib.util.module_from_spec(s); s.loader.exec_module(m); return [getattr(m, n) for n in noms]


piece, tour, courber, croquer, ramure, eclat, rondelle, decoupe, tourner, cadrer, lucarne, matiere, coulis = _de("mont-saint-miche", "piece", "tour", "courber", "croquer", "ramure", "eclat", "rondelle", "decoupe", "tourner", "cadrer", "lucarne", "matiere", "coulis")
truite, rouleau = _de("foret-noire", "truite", "rouleau")
socle, pave = _de("friches-cassees", "socle", "pave")
persiller, = _de("cote-de-boeuf", "persiller")

NEIGE, OMBRE, PUREE, DOREE, GLACE, ROUGE, SAPIN, ECORCE = "#FFFAEC", "#A9C3DC", "#F5D888", "#B4661F", "#A8D4E8", "#B6322C", "#2F6350", "#7A5436"
SORBET, FEUILLE, GAUFRE, CANNELLE, BEURRE = "#EE5A2A", "#7FA36A", "#D8A052", "#A4602E", "#FFC93C"


# ------------------------------------------------------------------------------------------------ Les outils du pays
def amas(L, clair=NEIGE, ombre=OMBRE, bord=.12, brillant=.35, trait="#5A6F86", graine=1):
    """Des boules fondues ensemble, vues de face : L = [(x, y, rayon[, hauteur])…], y monte. La neige a des ombres bleues ; un sorbet, des ombres de sorbet."""
    L = [(q + (q[2],))[:4] for q in L]; X = max(abs(x) + r for x, _, r, _ in L) + 3; b, h = min(y - e for _, y, _, e in L) - 3, max(y + e for _, y, _, e in L) + 3; W, H = int(2 * X), int(h - b); y, x = np.mgrid[0:H, 0:W]; x = x - X; y = h - y; Z = np.full((H, W), -1e9); l = np.zeros((H, W))
    for cx, cy, r, e in L: u, v = (x - cx) / r, (y - cy) / e; d = 1 - u * u - v * v; w = np.sqrt(np.clip(d, 0, 1)); z = np.where(d > 0, r * w - cy * .9, -1e9); n = .62 + .46 * (-.45 * u + .62 * v + .60 * w) + brillant * np.exp(-(((u + .34) / .22) ** 2 + ((v - .44) / .16) ** 2)); l = np.where(z > Z, n, l); Z = np.maximum(Z, z)
    m = Z > -1e8; l = np.clip(ndi.gaussian_filter(l, 1.4) * _grain(H, W, graine, .04), 0, 1.35); t = np.clip((l - .42) / .62, 0, 1)[..., None]; c = rvb(ombre) * (1 - t) + rvb(clair) * t; c = c + 255 * np.clip(l - 1.06, 0, .3)[..., None] * 1.2; c = c * (1 - bord * (1 - np.clip(ndi.distance_transform_edt(m) / 5, 0, 1)))[..., None]
    o = Image.fromarray(np.dstack([c, ndi.gaussian_filter(m.astype(np.float32), .7) * 255]).clip(0, 255).astype(np.uint8), "RGBA"); return contourner(o, 2, trait, .75) if trait else o


@functools.lru_cache(None)
def congere(l, h, graine=1, n=6):
    """Une congère : un dos de neige qui finit en pointe des deux côtés."""
    r = random.Random(graine); P = [(l * (-.5 + i / n), h * (math.sin(math.pi * i / n) ** .85) * r.uniform(.72, 1.0)) for i in range(n + 1)]; P = P + [(l * .25, -h * .12), (-l * .22, -h * .10)]; b = min(y for _, y in P); X = l * .5 + 8; W, H = int(2 * X), int(h * 1.25) + 10; g = Image.new("L", (W * 2, H * 2)); q = np.array(P + P[:1]); u = np.arange(len(q)); f = PchipInterpolator(u, q); v = f(np.linspace(0, len(q) - 1, 200))
    ImageDraw.Draw(g).polygon([(2 * (x + X), 2 * (H - 5 - (y - b))) for x, y in v], fill=255); a = np.asarray(g.filter(ImageFilter.GaussianBlur(3)).resize((W, H), Image.LANCZOS)); k = np.clip((_relief(np.pad(a > 120, 4), h * .8)[4:-4, 4:-4] * _grain(H, W, graine, .05) - .50) / .52, 0, 1)[..., None]; return contourner(Image.fromarray(np.dstack([rvb(OMBRE) * (1 - k) + rvb(NEIGE) * k, a]).clip(0, 255).astype(np.uint8), "RGBA"), 1, "#6E8499", .7)


def enneiger(im, epais=.14, coulures=.35, graine=1):
    """La neige sur tout ce qui regarde le ciel, avec ses ombres bleues."""
    a = np.asarray(im).astype(np.float32); b = np.asarray(napper(im, "#FFFFFF", epais, coulures, graine, "#5A6F86")).astype(np.float32).copy(); s = b[..., :3].max(-1) - b[..., :3].min(-1); m = np.clip(ndi.gaussian_filter(((np.abs(a - b)[..., :3].sum(-1) > 20) & (s < 14)).astype(np.float32), .8) * 1.2, 0, 1)[..., None]
    t = np.clip((b[..., :3] @ LUM - 96) / 128, 0, 1)[..., None]; b[..., :3] = b[..., :3] * (1 - m) + (rvb(OMBRE) * (1 - t) + rvb(NEIGE) * t) * m; return Image.fromarray(b.clip(0, 255).astype(np.uint8), "RGBA")


@functools.lru_cache(None)
def boule_glace(d, c=NEIGE, ombre=None, graine=1):
    """Une boule servie à la cuillère, avec sa collerette."""
    r = random.Random(graine); o = ombre or "#%02X%02X%02X" % tuple(int(v * f) for v, f in zip(rvb(c), (.70, .52, .50))); return amas([(0, d * .52, d * .46)] + [(d * .46 * math.cos(a), d * (.24 - .10 * math.sin(a)) + r.uniform(-.02, .02) * d, d * r.uniform(.11, .16)) for a in np.linspace(-.25, 3.4, 9)], c, o, brillant=.55, trait="#3A2018", graine=graine)


@functools.lru_cache(None)
def glacon(h, l=None):
    """Une stalactite, la pointe en bas."""
    l = l or h * .24; return piece([(0, 0), (0, 0), (l * .28, h * .45), (l * .5, h * .92), (l * .3, h), (-l * .3, h), (-l * .5, h * .92), (-l * .30, h * .50)], "#BFE2F4", .5, int(h), .03, brillant=1.4, trait=1)


def pendre(s, *L, ombre=.2):
    """Des stalactites accrochées par le haut : (x, y, longueur)…"""
    for x, y, h in L: s.pose(glacon(h), x, y - h, ombre)
    return s


def aligner(s, im, x0, y0, x1, y1, epais, ombre=.3):
    """Tend une image debout entre deux points : de son pied vers son bout."""
    L = math.hypot(x1 - x0, y1 - y0); return s.pose(tourner(taille(im, L / im.height, epais / im.width), math.degrees(math.atan2(x0 - x1, y1 - y0))), (x0 + x1) / 2, (y0 + y1) / 2, ombre, "centre")


@functools.lru_cache(None)
def rameau(c=SAPIN):
    """Une branche de sapin : une plume bien verte, le bout givré."""
    a = np.asarray(tranche(changer(prendre("i:plume", haut=400, c1=c, c2="#3E7D63", angle=41), "violet", c), 0, 0, 1, .86)).astype(np.float32).copy(); H, W = a.shape[:2]; L = a[..., :3] @ LUM; y = np.arange(H)[:, None] / H
    k = np.clip(1 - _lisse(.03, .24, y + .05 * (_bruit(W, 9, 3)[None, :] - .5)) + .5 * _lisse(105, 190, L) * (y < .5), 0, 1)[..., None]; q = np.clip(L / 120, 0, 1)[..., None]; a[..., :3] = a[..., :3] * (1 - k) + (rvb(OMBRE) * .8 * (1 - q) + rvb(NEIGE) * q) * k
    return Image.fromarray(a.clip(0, 255).astype(np.uint8), "RGBA")


def etage(s, y, l, h, n=9, penche=0, x=0):
    """Une jupe de sapin : les branches des côtés d'abord, celles du milieu par-dessus."""
    for u in sorted((-1 + 2 * i / (n - 1) for i in range(n)), key=lambda u: -abs(u)): c = math.cos(u * 1.35); aligner(s, regler(rameau(), 1.16 - .26 * (u > 0) * abs(u) - .10 * c), x + u * l * .12, y, x + u * l + penche * c, y - h * (.42 + .58 * c), l * .46 + 16, .42)
    return s


@functools.lru_cache(None)
def badiane(d):
    """L'étoile de Noël du pays : une anis étoilé, une graine dans chaque branche."""
    s = Scene(int(d * 2), int(d * 2) + 120); p = lambda k: [(0, 0), (d * .10 * k, d * .16), (d * .115 * k, d * .30), (0, d * .52), (0, d * .52), (-d * .115 * k, d * .30), (-d * .10 * k, d * .16)]; b = Scene(200, 300); b.pose(piece(p(1.0), "#9A5426", .30, 3, .10, brillant=.7), 0, 0, 0).pose(piece([(x * .46, y * .80 + d * .06) for x, y in p(1)], "#4A2410", .2, 4, trait=0), 0, 0, 0).pose(boule(d * .10, "#E09A3E", 1, 1.4), 0, d * .22, 0); im = b.rendu(); r = im.height * .47
    for i in (0, 4, 1, 5, 2, 6, 3, 7): a = i * math.pi / 4 + .2; s.pose(tourner(im, math.degrees(a) - 90), r * math.cos(a), d * .5 + r * math.sin(a), .35, "centre")
    return s.pose(boule(d * .16, "#7A3E1A", .5), 0, d * .5, .3, "centre").rendu()


@functools.lru_cache(None)
def cannelle(h):
    """Trois bâtons de cannelle dans un ruban rouge."""
    s = Scene(int(h * 2), int(h * 2) + 80); l = h * .20
    for x, g in ((-l * .9, 3), (l * .9, 5), (0, 7)): ramure(s, [[(x * 1.1, 0, l), (x, h * .5, l), (x * 1.05, h, l)]], CANNELLE, .22, .30, g, bouts=.35); s.pose(taille(boule(l * .62, "#4A2410", 0), .5, 1), x * 1.05, h, 0, "centre")
    s.pose(piece([(-l * 1.75, 0), (l * 1.75, 0), (l * 1.75, l * .8), (-l * 1.75, l * .8)], ROUGE, .2, 3, souple=False, brillant=.6), 0, h * .38, .3)
    for k in (-1, 1): s.pose(tourner(piece([(0, 0), (0, 0), (l * .62, l * .7), (0, l * 1.4), (-l * .62, l * .7)], ROUGE, .3, 4, brillant=.6), -k * 62), k * l * .8, h * .46, .3, "centre")
    return s.rendu()


@functools.lru_cache(None)
def colis(d, papier="#F1E3C4", ruban=ROUGE, graine=1):
    """Un plat surgelé dans son papier, bien ficelé, un peu givré."""
    r = d / 2; s = Scene(int(d * 2), int(d * 2) + 80); s.pose(piece([(-r, 3), (r, 0), (r * .96, d * .90), (-r * .96, d * .92)], papier, .16, graine, .08, False), 0, 0, 0)
    s.pose(piece([(-r * .14, 0), (r * .14, 0), (r * .13, d * .91), (-r * .13, d * .91)], ruban, .3, 2, .04, False, trait=1), 0, 0, 0).pose(piece([(-r, 3), (r, 0), (r, d * .15), (-r, d * .15 + 3)], ruban, .3, 2, .04, False, trait=1), 0, d * .37, 0)
    for k in (-1, 1): s.pose(tourner(piece([(0, 0), (0, 0), (d * .13, d * .16), (0, d * .30), (-d * .13, d * .16)], ruban, .3, 4, brillant=.6), -k * 58), k * d * .14, d * .56, .3, "centre")
    return enneiger(regler(s.rendu(), 1.12), .13, .6, graine)


def trou(s, x, y, d, contenu=None, graine=1):
    """Un trou rond percé dans un tronc, son bourrelet d'écorce, et le plat qu'on y a mis au frais."""
    n = int(d); s.pose(boule(d * 1.22, "#8E6442", .1), x, y, .2, "centre").pose(boule(d, "#1E1210", 0), x, y, 0, "centre"); t = Scene(300, 300); t.pose(boule(d * .94, "#2A1A16", 0), 0, 100, 0, "centre"); A = t.im.getchannel("A"); t.pose(contenu or colis(d * .74, graine=graine), 0, 100 - d * .44, .3); t.im.putalpha(Image.fromarray(np.minimum(np.asarray(t.im.getchannel("A")), np.asarray(A)))); s.pose(t.im.crop(t.im.getbbox()), x, y, 0, "centre")
    return s.pose(congere(int(d * 1.1), int(d * .30), graine, 5), x, y - d * .66, .3)


# ------------------------------------------------------------------------------------------------ Les obstacles
def fut(s, P, c=ECORCE, graine=1):
    """Un tronc de sapin, de bas en haut."""
    return ramure(s, [P, [(P[0][0] - 22, 26, 34), (P[0][0] - 62, 2, 14)], [(P[0][0] + 22, 24, 34), (P[0][0] + 62, 0, 14)]], c, .30, .16, graine)


def epice_a_zero():
    """Un épicéa très épicé : une badiane en guise d'étoile, de la neige servie à la cuillère, un plat surgelé dans le tronc."""
    s = Scene(); fut(s, [(0, 0, 104), (0, 60, 88), (0, 150, 74), (0, 230, 50)], graine=4); trou(s, 0, 62, 66, graine=2)
    for j, (y, l, h, n) in enumerate(((222, 146, 112, 9), (300, 118, 104, 9), (366, 88, 90, 7), (424, 56, 78, 7))):
        etage(s, y, l, h, n); k = 1 if j % 2 else -1; pendre(s, *((u * l * .93, y - h * (.46 + .5 * math.cos(u * 1.35)), 30 + 10 * (i % 3)) for i, u in enumerate((-.98, -.62, .2, .66, .98)) if (i + j) % 4))
        for x, d in ((-k * .60 * l, 56 - 5 * j), (k * .50 * l, 48 - 4 * j)): s.pose(boule_glace(d, NEIGE, "#B4C9DC", j + 2), x, y - h * .46, .35)
        if j < 3: s.pose(tourner(prendre("i:agrume", haut=52 - 6 * j, c1="#F0802A", c2="#F0802A"), 20) if j % 2 == 0 else cannelle(56), -k * l * .06 + k * 12, y - h * .92, .4)
    return s.pose(badiane(96), 0, 414, .4)


def epice_penche():
    """Le même, qui plie sous une boule de trop."""
    s = Scene(); fut(s, [(0, 0, 100), (0, 70, 84), (6, 170, 66), (24, 270, 44), (62, 350, 26)], graine=6); trou(s, -4, 54, 60, graine=5); trou(s, 4, 132, 48, cannelle(42), graine=7)
    for j, (x, y, l, h, n) in enumerate(((10, 250, 136, 104, 9), (28, 326, 104, 96, 9), (60, 386, 72, 82, 7))):
        etage(s, y, l, h, n, 10 * j, x=x); pendre(s, *((x + u * l * .93, y - h * (.46 + .5 * math.cos(u * 1.35)), 28 + 10 * (i % 3)) for i, u in enumerate((-.98, -.6, .3, .7, .98)) if (i + j) % 3)); s.pose(boule_glace(54 - 5 * j, NEIGE, "#B4C9DC", j + 5), x - .62 * l, y - h * .46, .35)
        if j < 2: s.pose(tourner(prendre("i:agrume", haut=50, c1="#F0802A", c2="#F0802A"), -10), x + l * .34, y - h * .80, .4)
    s.pose(boule_glace(104, NEIGE, "#B4C9DC", 9), 74, 366, .4); fil(s, [(112, 384), (140, 372), (146, 346)], SAPIN, 9); return s.pose(tourner(badiane(76), 14), 146, 286, .4)


def epice_garde_manger():
    """Un vieux tronc qui a mal tourné : trois étagères percées à la gouge, trois plats au frais."""
    s = Scene(); fut(s, [(0, 0, 122), (0, 90, 104), (0, 220, 96), (2, 330, 88)], graine=8)
    for x, y, d, g in ((-2, 74, 66, 3), (4, 168, 60, 4), (-2, 258, 54, 6)): trou(s, x, y, d, colis(d * .74, ("#F1E3C4", "#C9DDE6", "#F3C9A0")[g % 3], ("#B6322C", "#B6322C", "#3F7F9E")[g % 3], g), g)
    for x0, y0, x1, y1 in ((-38, 214, -138, 172), (40, 208, 134, 158), (-34, 120, -112, 92), (40, 128, 118, 100)): aligner(s, regler(rameau(), 1.05), x0, y0, x1, y1, 66); aligner(s, rameau(), x0, y0 - 6, x1 * .82, y1 - 26, 52); s.pose(congere(76, 26, abs(int(x1)), 5), (x0 + x1) / 2, (y0 + y1) / 2 + 4, .3); pendre(s, (x1 * .92, y1 + 2, 34), (x1 * .74, y1 + 4, 24))
    etage(s, 392, 104, 96, 9); etage(s, 440, 66, 78, 7); s.pose(boule_glace(54, NEIGE, "#B4C9DC", 3), -56, 344, .35).pose(boule_glace(46, NEIGE, "#B4C9DC", 6), 54, 340, .35); return s.pose(badiane(84), 0, 424, .4)


def gaufre(pas=26, trait=.16):
    """Le quadrillage d'un cornet (motif de ramure)."""
    return lambda a, t, l: l * np.where((np.abs(np.mod((a + t) / pas, 1) - .5) < trait) | (np.abs(np.mod((a - t) / pas, 1) - .5) < trait), 1.22, .74 + .10 * np.sin(a))


def sorbets(s, x, y, d, graine=1, n=6, c=SORBET):
    """Une grappe de sorbier : de petites boules de sorbet orange, serrées."""
    r = random.Random(graine); P = [(0, 0)] + [(math.cos(i / (n - 1) * 6.283 + graine) * d * .78, math.sin(i / (n - 1) * 6.283 + graine) * d * .56) for i in range(n - 1)]
    for u, v in sorted(P, key=lambda p: -p[1]): s.pose(boule_glace(round(d * r.uniform(.92, 1.08)), r.choice((c, "#F26E30", "#DE4524")), graine=r.randrange(4)), x + u, y + v, .35, "centre")
    return s


def sorbetier():
    """Le sorbier des oiseleurs, en sorbet : l'écorce est une gaufrette, les baies se servent à la cuillère."""
    s = Scene(); f = [prendre("i:feuille", haut=86, c1=c, c2="#E9F3E4") for c in (FEUILLE, "#6C9360", "#92B47C")]
    ramure(s, [[(0, 0, 84), (-4, 70, 56), (4, 150, 46), (0, 230, 40), (-10, 300, 22)], [(0, 130, 40), (-46, 196, 30), (-92, 246, 18)], [(4, 150, 38), (54, 210, 28), (96, 262, 18)], [(-16, 24, 30), (-56, 0, 12)], [(18, 22, 30), (58, -2, 12)]], GAUFRE, .06, .24, 3, gaufre()); s.pose(enneiger(bouquet(f, 330, 250, 30, 3, 40), .11, .3, 4), 0, 178, .4)
    for i, (x, y, d) in enumerate(((-98, 262, 40), (88, 284, 40), (-6, 232, 44), (-34, 338, 38), (118, 214, 34), (-120, 200, 32), (46, 356, 32))): sorbets(s, x, y, d, i + 2)
    for x, y, l, g in ((-34, 362, 54, 2), (92, 306, 58, 4), (-98, 284, 56, 6), (48, 374, 46, 3)): s.pose(congere(l, 24, g), x, y, .25)
    return s.pose(congere(120, 26, 5), -8, -12, .3)


def sorbetier_cornet():
    """Le même, qui a poussé tout seul dans un cornet planté dans la neige."""
    s = Scene(); f = [prendre("i:feuille", haut=84, c1=c, c2="#E9F3E4") for c in (FEUILLE, "#92B47C")]; ramure(s, [[(0, -4, 34), (0, 70, 82), (0, 150, 128), (0, 204, 156)]], GAUFRE, .05, .22, 5, gaufre(30), bouts=.20)
    for x, y, a in ((-104, 232, 70), (-128, 284, 48), (-110, 330, 20), (112, 238, -78), (132, 292, -50), (104, 344, -24), (-40, 392, 16), (44, 396, -20)): s.pose(tourner(f[abs(a) % 2], a), x, y, .3, "centre")
    for x, y, d, c, g in ((-54, 192, 142, "#F2803A", 1), (56, 190, 140, "#E2472A", 2), (2, 262, 146, "#F59A52", 3)): s.pose(boule_glace(d, c, graine=g), x, y, .4)
    sorbets(s, 78, 326, 28, 4); sorbets(s, -80, 312, 26, 6); s.pose(congere(124, 46, 3), 2, 370, .35).pose(congere(150, 40, 8), -44, -4, .3).pose(congere(170, 46, 5), 30, -16, .3); return s


@functools.lru_cache(None)
def pousse(l, h, cotes=9, vrille=.50, P=((0, .84), (.10, 1), (.28, .95), (.48, .74), (.68, .45), (.84, .21), (1, .02)), c=PUREE, dore=DOREE, graine=1, cuit=1.0):
    """De la purée poussée à la poche cannelée : un tas en étoile qui tourne jusqu'à la pointe, les arêtes dorées au four."""
    k = .34; R0 = l / 2; W, H = int(l * 1.02) + 8, int(h + l * k) + 8; y, x = np.mgrid[0:H, 0:W]; u = x - W / 2; v = H - 4 - k * R0 - y; T = np.linspace(0, 1, int(h * 1.3)); E = PchipInterpolator(*zip(*P))(T); dE = np.gradient(E, T); L = np.zeros((H, W)); B = np.zeros((H, W)); A = np.zeros((H, W), bool)
    for t, e, d in zip(T, E, dE):
        r = max(R0 * e, .8); i0, i1 = max(0, int(H - 4 - k * R0 - h * t - k * r) - 1), min(H, int(H - 4 - k * R0 - h * t + k * r) + 2); a, f = u[i0:i1] / r, -(v[i0:i1] - h * t) / (k * r); q = np.arctan2(f, a); z = np.mod(q / 6.2832 * cotes - vrille * cotes * t, 1); w = 1 - 2 * np.abs(z - .5); m = np.hypot(a, f) <= .84 + .16 * w ** .8; o = q - np.where(z < .5, .85, -.85) * (1 - w * .35); g = -d * R0 / h; n = 1 / math.hypot(1, g)
        L[i0:i1] = np.where(m, .60 + (-.42 * np.cos(o) + .24 * np.sin(o)) * n + .42 * g * n - .16 * (1 - w) ** 2, L[i0:i1]); B[i0:i1] = np.where(m, _lisse(.34, .96, w) * (.55 + .45 * t), B[i0:i1]); A[i0:i1] |= m
    g = _grain(H, W, graine, .06); n = ndi.gaussian_filter(np.random.default_rng(graine).standard_normal((H, W)), 9); B = np.clip(B * (1 + .5 * n / n.std()) * cuit, 0, .92)[..., None]; l_ = np.clip(ndi.gaussian_filter(L, .8) * g, .1, 2); o = _rampe(rvb(c), l_) * (1 - B) + _rampe(rvb(dore), l_ * 1.12) * B
    return contourner(Image.fromarray(np.dstack([o, ndi.gaussian_filter(A.astype(np.float32), .7) * 255]).clip(0, 255).astype(np.uint8), "RGBA"), 2)


def rocher_duchesse():
    """Un rocher de pomme duchesse, croqué d'un côté, sa neige sur la pointe."""
    s = Scene(); t = Scene(); t.pose(enneiger(pousse(264, 214, graine=3), .15, .5, 4), 0, -10, 0); croquer(t, 98, 92, 56, 24, 4, 24, 5, "#FBEBB8"); s.im.alpha_composite(t.im)
    for x, y, d in ((98, -10, 28), (72, -20, 20), (118, 6, 16)): s.pose(eclat(d, "#F6E2A4", d), x, y, .3)
    return s


def rochers_duchesse():
    """Une duchesse et ses deux suivantes, avec la fourchette qui les a rayées."""
    s = Scene(); s.pose(tourner(prendre("o:fourchette", haut=250, c1=ROUGE, c2=BEURRE), -24), 78, 56, 0); s.pose(enneiger(pousse(186, 200, 8, .55, graine=5), .14, .5, 5), -34, 10, .4).pose(enneiger(pousse(130, 118, 7, .5, graine=7), .13, .4, 7), 64, -6, .45).pose(enneiger(pousse(100, 82, 7, .45, graine=9), .12, .3, 9), -72, -20, .45); return s


def rocher_couronne():
    """Madame la duchesse en personne : la couronne, le collier de perles, et rien à se reprocher."""
    s = Scene(); s.pose(pousse(258, 158, 10, .4, ((0, .84), (.12, 1), (.34, .96), (.60, .78), (.82, .52), (1, .34)), graine=11), 0, -10, 0)
    for i in range(11): u = -1 + 2 * i / 10; s.pose(boule(25, "#FDF6E8", .95), u * 90, 98 - 40 * math.cos(u * 1.4), .4, "centre")
    s.pose(boule(36, ROUGE, .9), 0, 34, .4, "centre"); return s.pose(tourner(changer(prendre("h:couronne-avant", haut=124, c1=ROUGE, c2="#7CC3E2"), "gris", "#E6B23E", .9), 6), 2, 150, .45)


# ------------------------------------------------------------------------------------------------ L'ambiance
def strier(im, force=1.0, l=260):
    """Les coups de fourchette, comme sur la neige d'ici."""
    a = np.asarray(im).astype(np.float32).copy(); H, W = a.shape[:2]; q = Image.open(os.path.join(IMAGES, "sols", "purenees-neige.png")).convert("L").resize((l, l), Image.LANCZOS); r = np.tile(ndi.gaussian_filter(np.asarray(q).astype(np.float32), 1.5), (H // l + 1, W // l + 1))[:H, :W]; k = np.clip(1 + force * (r / r.mean() - 1), .5, 1.4)[..., None]; a[..., :3] *= np.concatenate([k ** .7, k, k ** 1.7], -1); return Image.fromarray(a.clip(0, 255).astype(np.uint8), "RGBA")


@functools.lru_cache(None)
def puree(l, h, graine=1):
    """Une cuillerée de purée, rayée à la fourchette."""
    return strier(tour([(l * .5, 0), (l * .47, h * .14), (l * .38, h * .46), (l * .24, h * .78), (l * .10, h * .96), (1, h)], "#F8E3A2", .36, None, .10, graine, .04, 15, rond=5))


@functools.lru_cache(None)
def perce_neige(h=170, penche=1, d=74):
    """Un perce-neige : une tige qui se courbe, trois gros pétales qui pendent."""
    s = Scene(300, 480); k = penche; x = k * (d * .62 + 6); fil(s, [(0, 0), (-k * 6, h * .5), (k * 2, h * .84), (x * .6, h * .97), (x, h * .84)], "#5E9A3E", d * .15); y = h * .84; s.pose(boule(d * .36, "#7DB352", .5, 1.1), x, y - d * .06, .2, "centre")
    for a, w in ((-34, .94), (34, .94), (0, 1)): p = piece([(0, 0), (0, 0), (d * .27, d * .36), (d * .20, d * .74), (0, d * .88), (-d * .20, d * .74), (-d * .27, d * .36)], "#FFFFFA", .5, 3, .03, brillant=.4); s.pose(tourner(taille(p, w), a), x + math.sin(math.radians(a)) * d * .34, y - d * .52 + (d * .05 if a else 0), .25, "centre")
    return s.rendu()


def ciboulette(s, *L):
    """Des brins de ciboulette bien verts : (x, y, hauteur, penché)…"""
    for x, y, h, d in L: ramure(s, [[(x, y, 10), (x + d * .3, y + h * .55, 9), (x + d, y + h, 4)]], "#5FA53C", .05, .5, abs(int(x)) + 2)
    return s


def beurre(s, x, y, d):
    """Une noix de beurre qui fond."""
    s.pose(flaque(d * 2.1, BEURRE, d * .92, 5, "#A9741A"), x, y - d * .30, .25); c = lambda k: matiere(k, 60, 60, 3, .03); o = socle(d * .84, d * .84); a, b, z = o; pave(s, (a + x * .7071 - y * 1.4142, b - x * .7071 - y * 1.4142, z), d * .84, d * .84, d * .56, c("#FFC22E"), c("#F0A81E"), c("#FFE07A"), .3); return s


def perce_puree():
    """Ils percent, mais dans la purée : deux perce-neige, de la ciboulette, et le beurre qui coule."""
    s = Scene(); ciboulette(s, (58, 46, 124, 24), (42, 52, 96, 6), (-20, 60, 150, -4)); s.pose(puree(262, 112, 3), 0, -8, 0); beurre(s, 44, 42, 50); ciboulette(s, (100, 14, 74, 16))
    return s.pose(perce_neige(206, 1, 88), -34, 64, .35).pose(perce_neige(150, -1, 76), -42, 26, .35).pose(congere(120, 28, 4), 66, -20, .3).pose(congere(96, 24, 6), -84, -14, .3)


def perce_puree_seul():
    """Un grand perce-neige tout seul, qui a soulevé son couvercle de purée."""
    s = Scene(); ciboulette(s, (-44, 36, 108, -22), (-26, 44, 130, -8), (-66, 22, 72, -20)); s.pose(puree(224, 88, 6), 0, -8, 0).pose(perce_neige(232, -1, 100), 34, 52, .4); beurre(s, -46, 26, 46); ciboulette(s, (74, 22, 84, 18)); return s.pose(congere(120, 28, 7), 40, -20, .3)


@functools.lru_cache(None)
def muscade(d, graine=1, angle=0):
    """Une noix de muscade, ridée comme un caillou."""
    b = boule(d, "#A8713C", .35, .80); a = np.asarray(b).astype(np.float32).copy(); H, W = a.shape[:2]; y, x = np.mgrid[0:H, 0:W]; n = ndi.gaussian_filter(np.random.default_rng(graine).standard_normal((H, W)), (d * .020, d * .10)); n = n / n.std(); c = np.sin((y / H - .5) * (1.5 - .8 * np.abs(x / W * 2 - 1)) * 30 + 1.4 * n); a[..., :3] *= (1 - .24 * np.clip(-c, 0, 1) + .12 * np.clip(c, 0, 1))[..., None]; return tourner(contourner(Image.fromarray(a.clip(0, 255).astype(np.uint8), "RGBA"), 2), angle)


@functools.lru_cache(None)
def demi_muscade(d, graine=1):
    """La même, coupée en deux : le marbre est dedans."""
    s = Scene(int(d * 2), int(d * 2) + 60); s.pose(muscade(d, graine), 0, 0, 0); f = boule(d * .92, "#F0D9AE", 0, .72); return s.pose(contourner(persiller(f, "#F2DCB2", "#7A3F1C", .16, .62, graine), 2), 0, d * .16, 0).rendu()


def copeaux(s, *L):
    """De la muscade râpée : (x, y, taille)…"""
    for i, (x, y, d) in enumerate(L): s.pose(tourner(piece([(-d * .5, 0), (0, d * .16), (d * .5, 0), (d * .42, d * .22), (0, d * .40), (-d * .42, d * .22)], ("#C98F52", "#E0B57C", "#A8713C")[i % 3], .3, i + 1, trait=1), i * 47), x, y, .25)
    return s


def muscailloux():
    """Trois cailloux qui sentent la béchamel : l'un s'est ouvert, il est en marbre."""
    s = Scene(); s.pose(muscade(150, 2, 14), -62, 24, .3).pose(muscade(118, 5, -20), 84, 26, .35).pose(demi_muscade(150, 4), 26, -8, .4); s.pose(congere(92, 30, 3), -78, 120, .3).pose(congere(64, 22, 5), 84, 100, .3); return copeaux(s, (-96, -8, 34), (-66, -20, 28), (-114, 8, 22), (112, -6, 30))


def muscailloux_rape():
    """Deux muscades au pied de la râpe : quelqu'un cuisinait et a eu froid aux doigts."""
    s = Scene(); s.pose(tourner(prendre("o:rape", haut=290, c1=ROUGE, c2=BEURRE), 62), 0, 30, 0); s.pose(demi_muscade(136, 7), -70, -10, .4).pose(muscade(116, 9, 12), 64, -14, .4).pose(congere(70, 24, 4), 62, 62, .3); return copeaux(s, (-6, -10, 32), (8, 6, 26), (-16, 14, 24), (124, -10, 24))


# ------------------------------------------------------------------------------------------------ Il-Était-Une-Foie
@functools.lru_cache(None)
def ardoises(l, h, rangs=6, graine=2):
    """Un toit pointu, évasé du bas, en ardoises arrondies."""
    k = .32; R0 = l / 2; W, H = int(l) + 10, int(h + l * k) + 10; y, x = np.mgrid[0:H, 0:W]; u = x - W / 2; v = H - 4 - k * R0 - y; T = np.linspace(0, 1, int(h * 1.4)); E = PchipInterpolator((0, .12, .4, .7, .9, 1), (1, .88, .60, .29, .09, .01))(T); L = np.zeros((H, W)); C = np.zeros((H, W)); A = np.zeros((H, W), bool); g = np.random.default_rng(graine).uniform(.80, 1.12, (rangs + 2, 60))
    for t, e in zip(T, E):
        r = max(R0 * e, .8); i0, i1 = max(0, int(H - 4 - k * R0 - h * t - k * r) - 1), min(H, int(H - 4 - k * R0 - h * t + k * r) + 2); a, f = u[i0:i1] / r, -(v[i0:i1] - h * t) / (k * r); m = np.hypot(a, f) <= 1; q = np.arctan2(f, a); n = 22; j0 = int(t * rangs); w = np.mod(q / 6.2832 * n + .5 * (j0 % 2), 1); z = t * rangs - .30 * (1 - (2 * w - 1) ** 2) ** .7; j = np.floor(z + .30).astype(int); w = np.mod(q / 6.2832 * n + .5 * (j % 2), 1); d = z + .30 - j
        l_ = (.66 - .36 * np.cos(q) + .20 * np.sin(q)) * g[np.clip(j, 0, rangs), np.clip((q / 6.2832 * n + 30).astype(int), 0, 59)] * np.where((w < .06) | (w > .94), .62, 1) * np.where(d < .10, 1.30, 1) * np.where(d > .90, .55, 1); L[i0:i1] = np.where(m, l_, L[i0:i1]); A[i0:i1] |= m
    return contourner(Image.fromarray(np.dstack([_rampe(rvb("#7388A0"), np.clip(L * _grain(H, W, graine, .10), .05, 2)), ndi.gaussian_filter(A.astype(np.float32), .7) * 255]).clip(0, 255).astype(np.uint8), "RGBA"), 2)


@functools.lru_cache(None)
def tete_d_ail(h): p = prendre("i:ail", haut=h, c1="#F8EEDC"); return contourner(decoupe(p, [(0, 0), (p.width * .62, 0), (p.width * .62, h * .48), (p.width * .52, h * .62), (p.width * .54, h * .90), (p.width * .60, h), (0, h)]).crop((0, 0, int(p.width * .62), h)), 2)


def home_de_terre():
    """Une patate en robe des champs, qu'on a creusée, chauffée, et coiffée d'ardoises."""
    s = Scene(); p = teinter(prendre("i:pomme-de-terre", haut=420, c1="#BE8C52", c2="#8A5F34", angle=38), "#BE8C52", .25); p = taille(p, 372 / p.height, 330 / p.width)
    for x, y in ((-168, 8), (-128, 2), (-148, 44)): s.pose(prendre("i:buche", haut=66, c1="#7A4E2C"), x, y, .35)
    s.pose(tour([(30, 0), (27, 70), (36, 76), (36, 96)], "#8E6A4A", .36, "#2A1A14", .2, 4, .12, rond=2), 84, 306, .3); s.pose(tranche(p, 0, .14, 1, .985), 0, -4, .3)
    porte = Scene(400, 400); porte.pose(piece([(-48, 0), (48, 0), (52, 62), (36, 106), (0, 124), (-36, 106), (-52, 62)], "#7A4E2C", .14, 3, .12), 0, 0, 0).pose(piece([(-37, 0), (37, 0), (40, 58), (27, 94), (0, 107), (-27, 94), (-40, 58)], ROUGE, .16, 5, .14), 0, 0, .3)
    for x in (-13, 13): fil(porte, [(x, 4), (x, 94)], "#7E1F1C", 3)
    porte.pose(boule(12, BEURRE, .9), 24, 46, .3); s.pose(porte.rendu(), 6, 0, .4)
    for x, y, d in ((-92, 158, 62), (90, 166, 58)):
        for k in (-1, 1): s.pose(tourner(piece([(-d * .23, 0), (d * .23, 0), (d * .23, d * 1.04), (-d * .23, d * 1.04)], ROUGE, .2, 4, .10, False), -k * 4), x + k * d * .74, y - d * .55, .35)
        s.pose(lucarne(d), x, y, .35, "centre")
    for x, y, d in ((-40, 196, 15), (40, 212, 12), (-122, 92, 14), (112, 92, 13), (-70, 60, 11), (76, 46, 12)): s.pose(boule(d, "#7A5230", 0, .7), x, y, 0, "centre")
    s.pose(enneiger(ardoises(352, 196), .17, .95, 4), 0, 208, .45); pendre(s, *((x, 266 - 54 * math.sqrt(max(0, 1 - (x / 178) ** 2)), 24 + (abs(x) * 7) % 20) for x in range(-160, 170, 29)))
    s.pose(congere(80, 26, 3), 84, 392, .3); fil(s, [(70, 126), (72, 40)], "#C9A06A", 6)
    for i, y in enumerate((92, 60, 28)): s.pose(tourner(tete_d_ail(58), 12 * (-1) ** i), 74 + 5 * (-1) ** i, y - 14, .35)
    return s.pose(congere(190, 34, 6), -122, -20, .3).pose(congere(170, 30, 8), 104, -18, .3)


def moulin_a_puree():
    """Le presse-purée de l'arrière-grand-mère, sur ses trois pattes : la manivelle tourne, la purée frise."""
    s = Scene(); E = "#C3CDD6"; patte = lambda *P: ramure(s, [list(P)], E, .03, .5, 3); patte((0, 200, 20), (4, 120, 17), (0, 40, 16)); s.pose(puree(190, 88, 4), 0, -10, .3); r = random.Random(5)
    for i, x in enumerate((-60, -36, -12, 12, 36, 60)): k = (-1) ** i; ramure(s, [[(x, 180, 15), (x + 5 * k, 140, 15), (x * 1.08 - 6 * k, 104, 15), (x * .95 + 9 * k, 74 - abs(x) * .5, 14), (x * .80 - 10 * k, 54 - abs(x) * .5, 12)]], "#F9E29A", .02, .30, i + 2)
    patte((-84, 232, 20), (-108, 120, 17), (-112, 4, 18)); patte((84, 232, 20), (108, 118, 17), (112, 0, 18))
    for x, y in ((-112, -4), (112, -8)): s.pose(boule(30, ROUGE, .7, .6), x, y, .3)
    q = [(74, 0), (80, 8), (112, 42), (130, 92), (136, 118), (142, 120), (142, 128)]; s.pose(tour(q, E, .34, "#75838F", .55, 5, .05, rond=3), 0, 168, .4); s.pose(taille(puree(212, 60, 7), .80, 1), 0, 270, .3)
    s.pose(boule(34, "#8E9AA6", .6, .8), 0, 306, .3); ramure(s, [[(0, 322, 16), (60, 350, 15), (118, 368, 15)], [(118, 368, 14), (120, 396, 14)]], "#A9B5BF", .04, .5, 6); s.pose(boule(48, ROUGE, .9, 1.15), 120, 388, .4); s.pose(enneiger(tour(q, E, .34, "vide", .55, 5, .05, rond=3), .09, .7, 3), 0, 168, 0)
    return s.pose(congere(130, 26, 4), -92, -20, .3).pose(congere(110, 24, 7), 96, -22, .3)


# ------------------------------------------------------------------------------------------------ Les récoltes
def aie_des_ours():
    """De l'aïe-des-ours : quelqu'un a mordu dans une feuille, on lui a mis un pansement."""
    s = Scene(); F = lambda h, l, c="#4F9A3E": piece([(0, 0), (0, 0), (l * .32, h * .18), (l * .5, h * .46), (l * .34, h * .78), (0, h), (0, h), (-l * .34, h * .78), (-l * .5, h * .46), (-l * .32, h * .18)], c, .32, 4, .10, brillant=1.0)
    def feuille(h, l, c="#4F9A3E", mordue=False):
        t = Scene(int(l * 2) + 40, int(h) + 120); t.pose(F(h, l, c), 0, 0, 0); fil(t, [(0, h * .04), (0, h * .92)], "#A9D27A", 4)
        for k in (.30, .50, .70): [fil(t, [(0, h * (k - .10)), (q * l * .30, h * k)], "#7DB85A", 2) for q in (-1, 1)]
        if mordue: croquer(t, l * .40, h * .66, h * .15, 10, 3, 0, 2)
        return t.rendu()
    for x, a, h, l, c in ((-58, 34, 232, 88, "#4A8F3C"), (62, -36, 226, 86, "#4A8F3C"), (-26, 14, 262, 92, "#57A544"), (92, -58, 180, 70, "#57A544"), (-90, 56, 176, 70, "#57A544")): s.pose(tourner(feuille(h, l, c), a), x * 1.15, 26, .35)
    m = feuille(268, 118, "#62B24A", True); s.pose(tourner(m, -12), 30, 22, .45)
    for a in (38, -46): s.pose(tourner(piece([(-34, 0), (34, 0), (38, 11), (34, 22), (-34, 22), (-38, 11)], "#F0C9A0", .16, 3, .04, brillant=.4), a), 34, 132, .3, "centre")
    s.pose(piece([(-9, 0), (9, 0), (9, 18), (-9, 18)], "#FBE9D2", .2, 3, 0, False, trait=1), 34, 123, 0)
    for x, y, h in ((-64, 206, 120), (-18, 262, 60)): fil(s, [(-14, 40), (x * .7, y - 40), (x, y)], "#8CC46A", 9)
    for x, y, d in ((-64, 214, 56), (-94, 194, 46), (-40, 190, 46), (-18, 272, 54), (10, 256, 44), (-46, 252, 42)):
        for i in range(6): a = i * 60 + 12; s.pose(tourner(piece([(0, 0), (0, 0), (d * .13, d * .24), (0, d * .52), (0, d * .52), (-d * .13, d * .24)], "#FFFFF6", .4, 3, .02, trait=1), a), x - math.sin(math.radians(a)) * d * .24, y + math.cos(math.radians(a)) * d * .24, .15, "centre")
        s.pose(boule(d * .20, "#F2C53A", .6), x, y, 0, "centre")
    for x, h in ((-44, 66), (0, 76), (44, 64)): s.pose(tete_d_ail(h), x, -4, .4)
    return s.pose(congere(210, 34, 3), 0, -22, .3)


def tricot(p=13):
    """Des mailles à l'endroit (motif de ramure)."""
    return lambda a, t, l: l * (.80 + .34 * np.abs(np.sin((t + np.abs(np.mod(a, p) - p / 2) * 1.1) / p * 3.1416))) * np.where(np.abs(np.mod(a, p) - p / 2) > p * .42, .74, 1)


def trou_a_truites():
    """Une truite au bleu : elle a pris froid, on lui a tricoté une écharpe et un bonnet."""
    s = Scene(); s.pose(tour([(142, 0), (150, 12), (148, 40), (140, 52)], "#A9D6EC", .40, None, .5, 4, .05), 0, -26, 0).pose(boule(204, "#E8F6FC", 0, .42), 0, 38, 0).pose(boule(176, "#1C527E", .3, .42), 0, 40, 0); eau = boule(176, "#2A6C9C", .2, .42)
    t = truite(450, "#4F93C6", "#EEF5EA", "#1E4A78", "#8CC8F0"); L, H = t.size; s.pose(tourner(decoupe(t, [(0, 0), (L * .60, 0), (L * .60, H), (0, H)]), -58), -26, 42, .3); s.pose(tranche(eau, 0, .55, 1, 1), 0, 40, 0)
    for a, b, l in ((-70, 46, 40), (62, 44, 46), (10, 34, 52)): s.pose(boule(l, "#CFEAF8", 0, .18), a * .8, b + 2, 0)
    ramure(s, [[(52, 150, 32), (76, 112, 33), (72, 70, 36)]], ROUGE, 0, .1, 3, tricot(), bouts=.1); ramure(s, [[(-62, 116, 32), (-34, 116, 40), (14, 138, 44), (58, 168, 34)]], ROUGE, 0, .14, 4, tricot(), ombre=.45)
    s.pose(tourner(prendre("h:bonnet-avant", haut=136, c1=ROUGE, c2="#F6ECD6"), -30), -8, 214, .4)
    for x, y, l, h, g in ((-112, 2, 96, 26, 3), (104, 8, 110, 28, 5), (-20, -26, 90, 18, 7)): s.pose(congere(l, h, g), x, y, .2)
    return s


def fleur_de_gel():
    """Un bloc de glace bleue où le gel a fleuri dans la nuit."""
    s = Scene(); s.pose(prendre("i:gemme", large=268, c1="#4C95CC"), 0, -10, 0); s.im = saupoudrer(s.im, "#FFFFFF", .7, 3, 3); lame = lambda h, l, c: piece([(0, 0), (0, 0), (l * .5, h * .42), (l * .30, h * .78), (0, h), (0, h), (-l * .30, h * .78), (-l * .5, h * .42)], c, .30, int(h), .04, brillant=1.2, trait=2)
    for x, y, k in ((-78, 128, .56), (86, 112, .50), (4, 150, 1)):
        for n, h, c, o in ((9, 150, "#8CC7E8", 84), (7, 118, "#BFE4F6", 62), (5, 82, "#EEF9FF", 36)):
            for i in sorted(range(n), key=lambda i: -abs(i - (n - 1) / 2)): a = -o + 2 * o * i / (n - 1); aligner(s, lame(h, h * .34, c), x, y, x + math.sin(math.radians(a)) * h * k, y + math.cos(math.radians(a)) * h * k * (.92 - .15 * abs(a) / 90) + 6 * k, h * .36 * k, .3)
        s.pose(boule(30 * k, "#FFE9A8", .9), x, y + 4 * k, .3)
    for x, y, d in ((-108, 0, 34), (112, -8, 28), (90, -18, 18)): s.pose(eclat(d, "#9AD0EC", d), x, y, .3)
    return s.pose(congere(120, 26, 4), -30, -22, .3)


def buche_glacee():
    """Un tronc de bûche glacée : écorce au chocolat, cœur vanille-caramel, et la scie qui n'a pas fini sa part."""
    s = Scene(); rouleau(s, -78, 82, 62, 76, 178, 60, "#6A3A1C", "#F8E9C0", "#C97B2C", 2.6, 4); im = s.im.crop(s.im.getbbox()); b = s.im.getbbox(); s.im.paste(enneiger(im, .12, .5, 5), b[:2]); pendre(s, (6, 46, 34), (40, 56, 26), (76, 68, 36), (112, 80, 24))
    sc = Scene(400, 500); sc.pose(piece([(-9, 0), (9, 0), (24, 196), (-24, 196)] + [q for i in range(12) for q in ((-24 + i * 1.2, 190 - i * 16), (-34 + i * 1.2, 180 - i * 16))], "#D3DEE6", .10, 3, .05, False, brillant=.7), 0, 0, 0)
    sc.pose(piece([(-34, 0), (34, 0), (44, 34), (36, 84), (4, 92), (-30, 80), (-44, 34)], ROUGE, .14, 5, .12, brillant=.7), 0, 178, .4).pose(piece([(-16, 0), (18, 0), (20, 30), (0, 40), (-18, 28)], "#3A1512", .1, 5, trait=1), 0, 202, 0); s.pose(tourner(taille(sc.rendu(), .74), -38), 88, 126, .4)
    s.pose(piece([(-34, 0), (0, 8), (34, 14), (30, 22), (-2, 16), (-36, 8)], "#2E170C", .1, 3, trait=0), 42, 142, 0); return s.pose(congere(130, 24, 3), 30, -18, .3)


# ------------------------------------------------------------------------------------------------ Les décors communs, à la mode d'ici
def hiverner(nom, pierre="#D09C54", herbe="#DCEAEA", graine=1):
    """Un décor commun d'ici : la pierre devient patate, la mousse devient neige, l'herbe blanchit."""
    im = prendre(nom); p = np.asarray(im).astype(np.float32); H, W = p.shape[:2]; h, s, _ = _tsv(p[..., :3]); L = p[..., :3] @ LUM; l = np.clip(L / max(25, float(L[p[..., 3] > 128].mean())), 0, 2); v = np.clip(ndi.gaussian_filter(((h > 52) & (h < 170) & (s > .40)).astype(np.float32), 1.4) * 1.3, 0, 1)[..., None]; bas = H - 1 - (p[::-1, :, 3] > 90).argmax(0); bas = (1 - _lisse(.20, .34, (bas[None, :] - np.arange(H)[:, None]) / H))[..., None]
    k = np.clip(l * .7 + .1, 0, 1)[..., None]; o = _rampe(rvb(pierre), l * 1.04) * (1 - v) + (_rampe(rvb(herbe), l * 1.15) * bas + (rvb(OMBRE) * (1 - k) + rvb(NEIGE) * k) * (1 - bas)) * v; return Image.fromarray(np.dstack([o, p[..., 3]]).clip(0, 255).astype(np.uint8), "RGBA")


def mur():
    """Un muret de pommes de terre, sous la neige."""
    return cadrer(enneiger(hiverner("mur-pierres"), .07, .7, 3), prendre("mur-pierres"))


def mur_bonnet():
    """Le même, où quelqu'un a oublié son bonnet."""
    m = prendre("mur-pierres"); s = Scene(); s.pose(enneiger(hiverner("mur-pierres", "#C98F4A"), .09, .9, 8), 0, 0, 0); s.pose(tourner(prendre("h:bonnet-avant", haut=128, c1=ROUGE, c2="#F6ECD6"), 14), -40, 262, .4); pendre(s, (-190, 236, 44), (-150, 248, 32), (60, 322, 40), (104, 340, 30)); o = s.im.crop((s.ox - m.width // 2, s.im.getbbox()[1], s.ox - m.width // 2 + m.width, s.im.getbbox()[3])); return cadrer(o, m)


def frites():
    """La barrière commune, en frites."""
    m = prendre("cloture"); s = Scene(m.width + 40, m.height + 80); s.pose(hiverner("cloture", "#D9A441"), 0, 0, 0); W, H = m.size
    for i, (x, y0, y1, l) in enumerate(((.815, 0, .71, 74), (.635, .09, .79, 54), (.485, .125, .83, 54), (.333, .16, .855, 54), (.152, .085, .895, 74))): h = (y1 - y0) * H; f = piece([(-l * .5, 0), (l * .5, 0), (l * .46, h * .98), (l * .1, h), (-l * .5, h * .96)], "#F3BE45", .22, i + 3, .10, False, brillant=.4); f = dorer(f, i + 1); s.pose(enneiger(f, .07, .5, i + 2), (x - .5) * W, (1 - y1) * H, .4)
    return cadrer(s, m)


def dorer(im, graine=1):
    """Les bouts et une arête bien grillés."""
    a = np.asarray(im).astype(np.float32).copy(); H, W = a.shape[:2]; y, x = np.mgrid[0:H, 0:W]; n = ndi.gaussian_filter(np.random.default_rng(graine).standard_normal((H, W)), 7); n = n / n.std() * .10; k = np.clip(_lisse(.80, 1.04, np.abs(y / H * 2 - 1) + n) + .8 * _lisse(.66, .98, x / W + n), 0, .85)[..., None]; L = (a[..., :3] @ LUM); a[..., :3] = a[..., :3] * (1 - k) + _rampe(rvb("#B5651D"), np.clip(L / 170, 0, 1.6)) * k; return Image.fromarray(a.clip(0, 255).astype(np.uint8), "RGBA")


def torche():
    """La torche commune, en laine rouge et blanche ; ses stalactites refusent de fondre."""
    s = Scene(); s.pose(prendre("torche", haut=420), 0, 0, 0)
    for i in range(7): c = (ROUGE, "#F6ECD6")[i % 2]; ramure(s, [[(-15, 92 + i * 24, 25), (0, 88 + i * 24, 27), (15, 92 + i * 24, 25)]], c, 0, .14, i + 1, tricot(9), ombre=.2, bouts=.4)
    pendre(s, (-54, 306, 46), (-30, 284, 38), (34, 284, 44), (56, 306, 34)); return s.pose(congere(150, 34, 5), 0, -14, .3)


# ------------------------------------------------------------------------------------------------ Le signe du secret
def tracer(im, *L, large=12, c="#A9C3DC", force=.85):
    """Des traces dans la neige : des courbes [(x, y)…] en parts de l'image, y descend."""
    g = Image.new("L", im.size); d = ImageDraw.Draw(g)
    for P in L: q = np.array(P); u = np.arange(len(q)); v = np.stack([PchipInterpolator(u, q[:, k])(np.linspace(0, len(q) - 1, 80)) for k in (0, 1)], 1) * im.size; [d.ellipse((x - large, y - large * .5, x + large, y + large * .5), fill=255) for x, y in v]
    m = np.asarray(g.filter(ImageFilter.GaussianBlur(2))).astype(np.float32)[..., None] / 255 * force; a = np.asarray(im).astype(np.float32).copy(); a[..., :3] = a[..., :3] * (1 - m) + rvb(c) * m; return Image.fromarray(a.clip(0, 255).astype(np.uint8), "RGBA")


@functools.lru_cache(None)
def coque(l, h, graine=1, c="#A8713C"):
    """Une demi-coque de muscade retournée, comme un gobelet de magicien."""
    a = np.asarray(tour([(l * .47, 0), (l * .50, h * .10), (l * .49, h * .30), (l * .42, h * .60), (l * .28, h * .84), (l * .10, h * .97), (1, h)], c, .26, None, .30, graine, .06)).astype(np.float32).copy(); H, W = a.shape[:2]; y, x = np.mgrid[0:H, 0:W]; n = ndi.gaussian_filter(np.random.default_rng(graine).standard_normal((H, W)), (l * .03, l * .07)); n = n / n.std(); u = np.clip(np.abs(x / W * 2 - 1), 0, 1); k = np.sin((x / W - .5) * (.9 + .9 * y / H) * 30 + 1.5 * n)
    a[..., :3] *= (1 - .30 * np.clip(-k, 0, 1) + .14 * np.clip(k, 0, 1))[..., None]; return contourner(Image.fromarray(a.clip(0, 255).astype(np.uint8), "RGBA"), 2)


def trois_noix():
    """Trois coques géantes posées dans la neige comme des gobelets de magicien : elles ont glissé partout, et l'une d'elles brille par-dessous."""
    s = Scene(); n = tracer(congere(310, 96, 4, 8), ((.20, .62), (.34, .88), (.52, .80), (.70, .90), (.84, .66)), ((.30, .52), (.46, .66), (.62, .56), (.78, .70)), ((.40, .90), (.50, .70), (.58, .92)), large=10); s.pose(n, 0, -30, 0)
    s.pose(coque(122, 118, 3), -88, 26, .45).pose(coque(122, 118, 8), 92, 22, .45); s.pose(lueur(220, "#FFD45A", 1), 4, 52, 0, "centre"); s.pose(prendre("i:coffret", large=94, c1="#A8642E", c2=BEURRE), 10, 6, .3); s.pose(tourner(coque(146, 136, 5), 17), -4, 58, .5)
    for x, y, l, h, g in ((-92, 124, 80, 30, 3), (96, 120, 80, 30, 6), (-24, 172, 90, 34, 7)): s.pose(congere(l, h, g), x, y, .3)
    return s


commun = lambda nom, e=.10, c=.6, g=1: lambda: cadrer(enneiger(prendre(nom), e, c, g), prendre(nom))
RECETTES = {
    "purenees-epice-a-zero": epice_a_zero, "purenees-sorbetier": sorbetier, "purenees-rocher-duchesse": rocher_duchesse, "purenees-perce-puree": perce_puree, "purenees-muscailloux": muscailloux,
    "purenees-home-de-terre": home_de_terre, "purenees-moulin-a-puree": moulin_a_puree,
    "touffe-d-aie-des-ours": aie_des_ours, "trou-a-truites-au-bleu": trou_a_truites, "rocher-a-fleur-de-gel": fleur_de_gel, "tronc-de-buche-glacee": buche_glacee,
    "purenees-epice-a-zero~2": epice_penche, "purenees-epice-a-zero~3": epice_garde_manger, "purenees-sorbetier~2": sorbetier_cornet, "purenees-rocher-duchesse~2": rochers_duchesse, "purenees-rocher-duchesse~3": rocher_couronne,
    "purenees-perce-puree~2": perce_puree_seul, "purenees-muscailloux~2": muscailloux_rape,
    "purenees--mur-pierres": mur, "purenees--mur-pierres~2": mur_bonnet, "purenees--torche": torche, "purenees--cloture": frites, "purenees--tonneau": commun("tonneau", .09, .8, 2), "purenees--caisses": commun("caisses", .09, .7, 3), "purenees--lanterne": commun("lanterne", .05, .6, 4),
    "secret-purenees-noix": trois_noix
}
