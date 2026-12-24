"""La Grande Savarine : savane blonde, génoise au sirop, caramel, crème, et le vert du thé à la menthe."""
from composer import *
from composer import _grain, _lisse, _rampe, _relief
_s = importlib.util.spec_from_file_location("composes_foret_noire", os.path.join(ICI, "composes", "foret-noire.py")); _m = importlib.util.module_from_spec(_s); _s.loader.exec_module(_m)
ramure, eclat, incruster, dans, cassure, repeindre = (getattr(_m, n) for n in ("ramure", "eclat", "incruster", "dans", "cassure", "repeindre"))

GENOISE, SIROP, CARAMEL, CREME, CERISE, MENTHE, BLOND, CROUTE, VANILLE, CUIVRE = "#E3AE55", "#C9741C", "#B9641A", "#FFF6E2", "#C3142E", "#1FA67A", "#DDBB66", "#D29645", "#2C1B14", "#D9A035"


# ---------------------------------------------------------------------------------------------------------------------
# Les pièces du pays
# ---------------------------------------------------------------------------------------------------------------------
def mie(force=.46, taille_=3.4, graine=1):
    """Une génoise percée de petites bulles (motif de ramure)."""
    g = ndi.gaussian_filter(np.random.default_rng(graine).standard_normal((420, 1500)), taille_, mode="wrap"); g /= g.std(); return lambda a, t, l: l * (1 - force * np.clip((g[(a + 210).astype(int) % 420, t.astype(int) % 1500] - 1.05) / .5, 0, 1)) + .10 * np.clip((g[(a + 207).astype(int) % 420, t.astype(int) % 1500] - 1.05) / .5, 0, 1)


def grains(p=15): return lambda a, t, l: l * (.80 + .42 * np.cos(2 * math.pi * a / p) * np.cos(2 * math.pi * t / p))


def houppe(large, c=CREME, cerise=True):
    """Une noix de crème et sa cerise."""
    s = Scene(500, 500); s.pose(prendre("i:meringue", large=large, c1=c), 0, 0)
    if cerise: ramure(s, [[(6, large * 1.06, 6), (large * .20, large * 1.36, 7)]], "#6E5A2A", 0, .2).pose(boule(large * .44, CERISE, .95, .95), 0, large * .80, .35)
    return s.rendu()


def goutte(s, x, y, l, h, c=SIROP): return ramure(s, [[(x, y, l * .7), (x + 2, y - h * .5, l * .6), (x, y - h, l * 1.15)]], c, 0, .55, bouts=.9, ombre=.25)


def nid(large, haut, couleur="#DE761A", n=130, graine=1, epais=5):
    """Un nuage de sucre filé : des fils de caramel emmêlés, clairs dessus, sombres dessous."""
    K, r = 2, random.Random(graine); W, H = int(large), int(haut); im = Image.new("RGBA", (W * K, H * K)); d = ImageDraw.Draw(im); d.ellipse((W * .10, H * .22, W * (K - .10), H * (K - .10)), fill=tuple(int(v * .42) for v in rvb(couleur)) + (255,))
    for i in range(n):
        q = r.uniform(.30, 1) ** .7; u, v = W * K * (.5 + r.uniform(-.5, .5) * (1 - q)), H * K * (.52 + r.uniform(-.5, .5) * (1 - q)); a = r.uniform(0, 360); b = a + r.uniform(50, 190); e = (u - q * W * K * .48, v - q * H * K * .45, u + q * W * K * .48, v + q * H * K * .45)
        l = r.uniform(.70, 1.15) + .45 * i / n - .35 * max(0, math.sin(math.radians((a + b) / 2))); w = epais * K * r.uniform(.6, 1.15); d.arc(e, a, b, fill=tuple(int(x) for x in _rampe(rvb(couleur), np.array(.36))) + (255,), width=int(w + 4)); d.arc(e, a, b, fill=tuple(int(x) for x in _rampe(rvb(couleur), np.array(min(1.9, l)))) + (255,), width=int(w))
    return contourner(im.resize((W, H), Image.LANCZOS), 2, "#4A2008", .8)


@functools.lru_cache(None)
def petit_chou(g): return napper(taille(prendre("i:argile", c1="#E6AC4E", miroir=g % 2 == 0), .40, .36), "#C96A1C", .32, .55, g, "#5A2A0C", 4)


def monticule(s, x0, R, rangs, d, g=1):
    """Un tas pointu de petits choux collés au caramel."""
    t = prendre("i:farine-tas", c1="#7A3A12"); s.pose(taille(t, (rangs + .2) * d * .55 / t.height, R * 2.05 / t.width), x0, 8)
    for j in range(rangs):
        r = R * (1 - j / (rangs + .35)); k = d * (1 - .42 * j / rangs); n = max(1, math.ceil(2 * r / (k * .74)) + (j < rangs - 2)); A = [0] if n == 1 else [math.radians((-78 + 156 * i / (n - 1)) * (1 if j % 2 else .90)) for i in range(n)]
        for i, a in sorted(enumerate(A), key=lambda p: -abs(p[1])): im = petit_chou(1 + (i + j + g) % 4); s.pose(taille(im, k / im.width), x0 + r * math.sin(a), j * d * .55 + r * .20 * (1 - math.cos(a)), .42)
    return s


def fils_de_sucre(s, x0, R, l):
    for y, k in l: fil(s, [(x0 + R * k * math.sin(math.radians(a)), y + a * .16 + R * k * .20 * (1 - math.cos(math.radians(a)))) for a in range(-84, 85, 14)], "#FFCB5C", 6)
    return s


@functools.lru_cache(None)
def boudoir(w, h):
    """Un biscuit à la cuillère debout, poudré de sucre."""
    s = Scene(300, 500); ramure(s, [[(0, w * .45, w), (0, h - w * .5, w)]], "#E9BC68", .14, .10, 5, mie(.25, 4), bouts=.95); return saupoudrer(s.rendu(), "#FFFFFF", .75, 3, 3)


def toit(large, haut, couleur=CROUTE, creux=46):
    """Un cône de croûte de tarte à croisillons."""
    W, H = int(large), int(haut + creux) + 2; y, x = np.mgrid[0:H, 0:W].astype(float); X = (x - W / 2) / (W / 2 - 2); a = haut ** 2 - creux ** 2; D = (y * haut) ** 2 - a * (y ** 2 + (creux * X) ** 2); v = (y * haut - np.sqrt(np.maximum(D, 0))) / a; ok = (D >= 0) & (v <= 1) & (np.abs(X) <= v); f = np.arcsin(np.clip(X / np.maximum(v, 1e-3), -1, 1))
    p, q = np.sin(f * 7 + v * 13), np.sin(f * 7 - v * 13); l = (1.02 - .34 * np.sin(f) - .12 * v) * (.50 + .50 * _lisse(.04, .40, np.minimum(np.abs(p), np.abs(q)))) + .10 * np.maximum(p, q); return contourner(Image.fromarray(np.dstack([_rampe(rvb(couleur), np.clip(l * _grain(H, W, 3, .08), 0, 2)), ndi.gaussian_filter(ok.astype(np.float32), .7) * 255]).clip(0, 255).astype(np.uint8), "RGBA"), 3)


def arche(w, h, couleur):
    """L'ombre d'une porte ronde."""
    m = Image.new("L", (w * 2, h * 2)); d = ImageDraw.Draw(m); d.ellipse((2, 2, w * 2 - 2, w * 2 - 2), fill=255); d.rectangle((2, w, w * 2 - 2, h * 2), fill=255); m = m.resize((w, h), Image.LANCZOS); l = np.clip(1.62 - _relief(np.asarray(m) > 110, w * .22), .3, 1.3)
    return contourner(Image.fromarray(np.dstack([_rampe(rvb(couleur), l), np.asarray(m)]).clip(0, 255).astype(np.uint8), "RGBA"), 3)


# ---------------------------------------------------------------------------------------------------------------------
# Les obstacles
# ---------------------------------------------------------------------------------------------------------------------
def baobaba():
    """Un baobab en baba : tronc de génoise gorgé de sirop, et une noix de crème au bout de chaque branche."""
    tronc_ = [[(0, 38, 292), (0, 90, 258), (4, 210, 274), (0, 330, 232), (0, 400, 150)], [(-104, 56, 90), (-158, 20, 52), (-188, 2, 22)], [(104, 56, 90), (158, 18, 52), (188, 0, 22)]]
    bras = [[(-60, 330, 110), (-134, 420, 72), (-226, 446, 42)], [(-30, 360, 100), (-78, 480, 60), (-126, 556, 36)], [(10, 370, 100), (16, 500, 56), (-2, 606, 34)], [(40, 360, 100), (98, 474, 60), (140, 560, 36)], [(66, 330, 110), (146, 408, 72), (238, 426, 42)]]
    s = Scene(1000, 1100); ramure(s, tronc_ + bras, GENOISE, .10, .34, 2, mie()); p = Scene(1000, 1100); ramure(p, tronc_ + [[a, tuple(u + (v - u) * k for u, v, k in zip(a, b, (.62, .62, .42)))] for a, b, _ in bras], GENOISE, 0, 0, ombre=0, bouts=.8)
    n = np.asarray(napper(p.im, SIROP, .072, 1.45, 7, "#5A2A0C", 13)).copy(); d = np.abs(n[..., :3].astype(int) - np.asarray(p.im)[..., :3]).sum(2) > 6; n[..., 3] = np.minimum(n[..., 3], ndi.gaussian_filter(ndi.binary_opening(d, iterations=2).astype(np.float32), .8) * 255); s.im.alpha_composite(Image.fromarray(n, "RGBA"))
    for x, y, l in ((-6, 590, 128), (-234, 434, 120), (246, 414, 120), (-136, 544, 124), (148, 548, 124)): s.pose(houppe(l), x, y, .35)
    return s.pied("herbe", 330, 1, BLOND)


def baobaba_ventru():
    """Le baba tout rond, coiffé d'une seule énorme rosace, avec un creux où dormir."""
    s = Scene(1000, 1100); ramure(s, [[(0, 34, 262), (0, 110, 240), (0, 240, 296), (0, 350, 330), (0, 420, 250)], [(-120, 300, 90), (-206, 366, 60), (-258, 446, 36)], [(120, 310, 90), (206, 352, 60), (270, 414, 36)], [(-96, 50, 84), (-150, 18, 48), (-182, 0, 20)], [(96, 50, 84), (150, 14, 48), (180, -2, 20)]], "#DA9F48", .10, .34, 5, mie(.5, 3.8, 4))
    s.im = napper(s.im, SIROP, .040, 1.2, 4, "#5A2A0C", 13)
    for x, y, l, h in ((-104, 300, 30, 120), (116, 296, 28, 160)): goutte(s, x, y, l, h)
    s.pose(cassure(136, 168, "#6E3A16", 4), 6, 92, 0).pose(houppe(116), -264, 432, .35).pose(houppe(110), 278, 400, .35).pose(prendre("i:meringue", large=330, c1=CREME), 0, 404, .4); ramure(s, [[(6, 800, 10), (30, 850, 9), (58, 880, 12)]], "#6E5A2A", 0, .2)
    return s.pose(boule(134, CERISE, .95, .95), 2, 684, .35).pied("herbe", 320, 2, BLOND)


def acacia_ramel():
    """Un acacia parasol au feuillage de caramel filé."""
    s = Scene(1000, 1000); ramure(s, [[(0, 8, 76), (18, 90, 46), (-16, 210, 38), (14, 320, 32), (0, 430, 26)], [(-8, 236, 30), (-92, 330, 22), (-206, 410, 14)], [(8, 296, 28), (100, 360, 20), (220, 424, 13)], [(-16, 24, 40), (-74, -4, 14)], [(16, 22, 40), (76, -6, 14)]], "#8A4A24", .30, .2)
    s.pose(nid(620, 176, graine=2), 0, 384, .4).pose(nid(400, 132, n=90, graine=5), 34, 492, .4)
    for x, y, h in ((-196, 420, 66), (-78, 404, 90), (92, 402, 72), (214, 424, 92)): goutte(s, x, y, 12, h, "#E09A30")
    return s.pied("herbe", 230, 1, BLOND)


def acacia_jumeau():
    """Le même, à deux parasols."""
    s = Scene(1000, 1000); ramure(s, [[(0, 8, 80), (-6, 90, 52), (30, 210, 36), (96, 330, 30), (110, 470, 22)], [(-8, 100, 44), (-70, 190, 30), (-150, 260, 24), (-160, 360, 18)], [(-16, 24, 40), (-74, -4, 14)], [(16, 22, 40), (76, -6, 14)]], "#8A4A24", .30, .2)
    s.pose(nid(400, 140, n=95, graine=8), -164, 316, .4).pose(nid(500, 158, n=115, graine=11), 118, 452, .45)
    for x, y, h in ((-262, 340, 60), (-120, 334, 84), (24, 474, 70), (216, 476, 92)): goutte(s, x, y, 12, h, "#E09A30")
    return s.pied("herbe", 230, 2, BLOND)


def croquembrousse():
    """Une termitière en petits choux, percée de trous et ficelée de sucre."""
    s = Scene(900, 900); monticule(s, 0, 146, 8, 124); fils_de_sucre(s, 0, 176, ((70, 1), (196, .82), (312, .60), (410, .38)))
    for x, y, l, h in ((-52, 74, 78, 66), (66, 206, 66, 56), (-22, 330, 54, 46)): s.pose(cassure(l, h, "#5A2A10", l), x, y, .2)
    for i, (x, y, k) in enumerate(((-168, -16, .94), (152, -20, .80), (74, -26, .62))): s.pose(taille(petit_chou(1 + i), k), x, y, .35)
    return s


def croquembrousse_double():
    """Deux pointes, dont une qui penche."""
    s = Scene(900, 900); monticule(s, 78, 84, 5, 104, 2); fils_de_sucre(s, 78, 108, ((60, 1), (152, .74))); monticule(s, -52, 104, 8, 108, 3); fils_de_sucre(s, -52, 132, ((90, 1), (208, .76), (310, .5)))
    for x, y, l, h in ((-70, 96, 70, 60), (-38, 262, 56, 46), (102, 66, 58, 48)): s.pose(cassure(l, h, "#5A2A10", l), x, y, .2)
    return s.pose(taille(petit_chou(2), .72), 14, -26, .35)


# ---------------------------------------------------------------------------------------------------------------------
# Les ambiances
# ---------------------------------------------------------------------------------------------------------------------
def herbe(large, haut): h = changer(prendre("touffe-herbe"), "vert", BLOND); return taille(h, haut / h.height, large / h.width)
def orchidee(d): return prendre("i:fleur", haut=d, c1="#FFF6E0", c2="#E89A24")
def feuillage(s, *l):
    for x, y, a, h in l: s.pose(prendre("i:feuille", haut=h, c1="#2FB583", c2="#14684A", angle=a), x, y, .3)
    return s
def gousses(s, l): return ramure(s, l, VANILLE, .12, .75, 3, ombre=.3)


def folle_vanille():
    """Une touffe d'herbe blonde, de longues gousses noires qui retombent, deux orchidées."""
    s = Scene(900, 800); s.pose(herbe(420, 330), 0, 0); gousses(s, [[(-20, 30, 12), (-86, 230, 24), (-186, 268, 25), (-226, 150, 13)], [(0, 30, 12), (-24, 280, 24), (-90, 372, 25), (-128, 270, 13)], [(14, 30, 12), (52, 290, 24), (122, 356, 25), (158, 236, 13)], [(26, 30, 12), (120, 210, 24), (204, 214, 25), (230, 110, 13)]])
    return feuillage(s, (-150, -4, 66, 130), (150, -6, -66, 130), (-8, 14, 4, 116)).pose(orchidee(124), -72, -6, .4).pose(orchidee(106), 64, -14, .4)


def folle_vanille_droite():
    """Des gousses dressées au milieu des tiges."""
    s = Scene(900, 800); s.pose(herbe(330, 250), 0, 0); gousses(s, [[(x * .3, 24, 12), (x * .8, 190, 25), (x, 330 - abs(x) * .4, 26), (x + d, 392 - abs(x) * .5, 10)] for x, d in ((-150, -34), (-78, 22), (-4, -20), (70, 26), (146, 34))]); s.pose(taille(herbe(300, 150), 1), 0, -12, .3)
    return feuillage(s, (-112, -4, 60, 124), (124, -10, -56, 124)).pose(orchidee(130), 8, 2, .4)


def folle_vanille_bouclee():
    """La plus folle : ses gousses font des boucles."""
    s = Scene(900, 800); s.pose(herbe(380, 230), 0, 0); b = lambda x, h, k: [(x * .3, 20, 13), (x * .7, h * .5, 24), (x, h, 25), (x + 46 * k, h + 56, 24), (x + 98 * k, h + 10, 21), (x + 66 * k, h - 34, 17), (x + 40 * k, h - 6, 11)]
    gousses(s, [b(-150, 170, -1), b(-52, 286, -1), b(56, 250, 1), b(158, 150, 1)]); return feuillage(s, (-128, -6, 70, 120), (156, -4, -72, 120)).pose(orchidee(114), -26, -12, .4).pose(orchidee(92), 82, -6, .4)


def baton(l, c): s = Scene(500, 300); ramure(s, [[(-l / 2, 40, 50), (l / 2, 66, 50)]], c, .10, .5, bouts=.7); return incruster(s.rendu(), eclat(11, "#FFFFFF"), 26, 3, ecart=1.5)
def sucree(im, g=1): return incruster(im, eclat(12, "#FFFFFF", 2), 22, g, (.7, 1.2), ecart=1.7)


def tas(*l):
    s = Scene(800, 600)
    for im, x, y in l: s.pose(im, x, y, .42)
    return s
def fruits_qu_on_fuit(): return tas((prendre("i:agrume", haut=150, c1="#F28A1C"), -96, 34), (prendre("i:caramel", haut=134, c1="#F6B63A"), 104, 30), (baton(230, "#3DB45C"), -30, -6), (boule(124, "#D4142E", 1, .94), 28, 6), (prendre("i:ecorce", haut=92, c1="#EE7A1E"), 158, -20), (boule(76, "#F6D04A", .9, .94), -166, -14))
def fruits_2(): return tas((prendre("i:pomme", haut=176, c1="#A6CF3A", c2="#3E8A3A"), -60, 14), (baton(200, "#F28A1C").rotate(18, Image.BICUBIC, expand=True), 96, 26), (boule(110, "#D4142E", 1, .94), 48, -10), (boule(92, "#D4142E", 1, .94), 150, -18), (prendre("i:caramel", haut=96, c1="#3DB45C"), -168, -12))
def fruits_3(): return tas((prendre("i:agrume", haut=132, c1="#F6D04A", angle=20), 84, 34), (boule(142, "#F28A1C", .9, .94), -54, 14), (prendre("i:feuille", haut=70, c1="#3DB45C", c2="#1E6E3A", angle=40), -22, 128), (prendre("i:baies", haut=128, c1="#D4142E", c2="#3E8A3A"), 158, -14), (baton(180, "#3DB45C"), 30, -20), (boule(84, "#D4142E", 1, .94), -166, -10))


# ---------------------------------------------------------------------------------------------------------------------
# Le village
# ---------------------------------------------------------------------------------------------------------------------
def case_croute():
    """Une case en biscuits à la cuillère, nouée d'un ruban de menthe, sous un toit de croûte de tarte."""
    s = Scene(1000, 900); R = 214; tour = lambda a, y: (R * math.sin(math.radians(a)), y + 50 * (1 - math.cos(math.radians(a))))
    for a in sorted(range(-84, 85, 14), key=lambda a: -abs(a)): b = boudoir(64, 236); x, y = tour(a, 0); s.pose(taille(b, 1, max(.40, math.cos(math.radians(a)))), x, y, .3)
    fil(s, [tour(a, 128) for a in range(-86, 87, 8)], MENTHE, 44); s.pose(arche(168, 196, "#B9743A"), 0, -6, .2).pose(arche(130, 172, "#3A1C10"), 0, -6, 0)
    for i in range(7):
        x = -51 + 17 * i; n = (9, 8, 6, 5, 6, 8, 9)[i]
        for j in range(n): s.pose(boule(17, (MENTHE, "#F6B63A", CERISE, CREME)[(i + j) % 4], .8), x + (i - 3) * .9 * j / 2, 158 - abs(i - 3) ** 2 * 3.2 - j * 15, 0, "centre")
    n = recolorier(sans(prendre("h:serre-tete-avant"), "rouge"), None, MENTHE); s.pose(taille(n, 150 / n.width), 142, 76, .4); s.pose(toit(640, 310), 0, 188, .5)
    for a in sorted(range(-88, 89, 8), key=lambda a: -abs(a)): x, y = 318 * math.sin(math.radians(a)), 234 - 46 * math.cos(math.radians(a)); s.pose(boule(48, "#DDA24C", .25, .9), x, y - 6, .3, "centre")
    s.pose(prendre("i:meringue", large=86, c1="#DDA24C"), 0, 520, .3); return s.pose(prendre("i:miel-pot", haut=150, c1="#F0A62E", c2="#B4602F"), -262, -10, .4)


def the_atre():
    """Une théière de cuivre haute comme une case, sur son feu ; elle verse le thé à la menthe à tout le village."""
    s = Scene(1000, 900); p = prendre("i:argile", c1="#A98A6A"); foyer = lambda A, h: [s.pose(taille(p, h / p.height), 206 * math.sin(math.radians(a)), 34 - 58 * math.cos(math.radians(a)), .35) for a in A]; foyer((-140, 180, 140, -106, 106), 80); s.pose(prendre("fx-brasier", large=340), 0, 6, 0)
    ramure(s, [[(-130, 316, 34), (-236, 318, 40), (-272, 214, 40), (-150, 146, 30)]], "#8A4A24", .2, .3); ramure(s, [[(120, 176, 110), (214, 214, 66), (250, 306, 44), (306, 364, 36)]], CUIVRE, .06, .5)
    b = np.asarray(boule(352, CUIVRE, .9, .84)).astype(np.float32).copy(); y, x = np.mgrid[0:b.shape[0], 0:b.shape[1]]; b[..., :3] *= (1 + .13 * np.sin(x / 5.2 + (y // 32 % 2) * 1.6) * np.sin(y / 5.1))[..., None]; s.pose(Image.fromarray(b.clip(0, 255).astype(np.uint8), "RGBA"), 0, 78, .4); fil(s, [(172 * math.sin(math.radians(a)), 236 - 44 * math.cos(math.radians(a))) for a in range(-84, 85, 14)], MENTHE, 18)
    for a, x in ((38, -70), (-8, -10), (-52, 62)): s.pose(prendre("i:feuille", haut=120, c1="#3DBB7E", c2="#1E7A4E", angle=a), x, 372, .3)
    s.pose(prendre("h:cloche-avant", large=230, c1=CUIVRE, c2=MENTHE, angle=8), 0, 338, .4); foyer((-74, 74, -40, 40, 0), 88); ramure(s, [[(312, 356, 14), (336, 240, 16), (340, 46, 22)]], "#4CCB96", .06, .5)
    for x, y in ((338, -18), (244, -34), (-288, -20), (-196, -36)): s.pose(prendre("i:tasse", haut=100, c1=MENTHE, c2=CUIVRE), x, y, .3)
    return s


# ---------------------------------------------------------------------------------------------------------------------
# Les récoltes
# ---------------------------------------------------------------------------------------------------------------------
def vanillier_nu_pieds():
    """Une liane de vanille sur un tronc pâle, avec cinq doigts de pied."""
    s = Scene(900, 900); ramure(s, [[(0, 70, 104), (-6, 170, 66), (8, 280, 54), (0, 380, 36)], [(6, 250, 40), (74, 330, 26), (140, 356, 16)], [(-4, 220, 36), (-80, 300, 24), (-146, 330, 14)]], "#DCC29C", .18, .1)
    ramure(s, [[(-16, 78, 50), (-104, 32, 44), (-140, 18, 54)], [(-8, 70, 50), (-58, 10, 44), (-72, -4, 58)], [(4, 68, 52), (2, 4, 46), (4, -10, 62)], [(14, 70, 50), (62, 10, 44), (80, -2, 58)], [(20, 78, 50), (106, 34, 42), (144, 24, 50)]], "#F2D8AA", .06, .2, 2, bouts=.95)
    for x, y in ((-146, 18), (-77, -6), (5, -14), (85, -4), (149, 24)): s.pose(boule(25, "#FFF8E8", .3, .7), x, y, 0, "centre")
    ramure(s, [[(-46, 84, 18), (42, 136, 18), (-42, 196, 17), (42, 258, 16), (-30, 322, 15), (26, 380, 14), (70, 452, 10)]], "#4E9E4C", .1, .3)
    for x, y in ((-134, 326), (132, 350)): gousses(s, [[(x, y, 12), (x + d, y - 90, 26), (x + d * 1.3, y - 196 + abs(d) * .8, 14)] for d in (-52, -18, 18, 52)])
    for x, y, a in ((-190, 296, 62), (-108, 318, -6), (106, 344, 20), (190, 312, -66), (-40, 372, 34), (54, 392, -32)): s.pose(prendre("i:feuille", haut=138, c1="#4DB36C", c2="#1E6A40", angle=a), x, y, .35)
    return s.pose(orchidee(112), 0, 178, .4)


def branche_a_pain_de_singe():
    """Une branche de baobab trapue ; ses fruits sont des miches, dont une ouverte sur sa mie blanche."""
    s = Scene(900, 800); ramure(s, [[(0, 14, 120), (4, 100, 82), (70, 190, 56), (186, 236, 30)], [(-6, 90, 72), (-84, 190, 52), (-196, 232, 28)], [(4, 120, 60), (10, 230, 40), (-20, 320, 20)], [(-30, 24, 50), (-96, -4, 18)], [(30, 24, 50), (96, -6, 18)]], "#A9794E", .20, .2)
    for x, y, a in ((196, 234, -60), (150, 250, -10), (-206, 230, 60), (-150, 246, 14), (-20, 312, 0), (-54, 296, 46), (24, 290, -44)): s.pose(prendre("i:feuille", haut=104, c1="#4CB07A", c2="#1E7A50", angle=a), x, y, .35)
    for x, y, h in ((-150, 60, 150), (128, 74, 142)): ramure(s, [[(x, y + h - 14, 9), (x + 6, y + h + 40, 9)]], "#7A5230", 0, .1).pose(prendre("i:pain-rond", haut=h * .86, c1="#B8662A"), x, y, .4)
    s.pose(taille(boule(170, "#B8662A", .4), .80, 1.08), 20, -16, .4).pose(cassure(148, 104, "#FFF8EA", 6), 22, 0, 0)
    for x, y in ((-10, 40), (22, 62), (52, 34), (22, 22)): s.pose(boule(24, "#7A4A22", .5, .8), x, y, .2, "centre")
    return s


def touffe_de_mil_excuses():
    """Des épis de mil bien mûrs, tous courbés du même côté : pardon, pardon, mille excuses."""
    s = Scene(1000, 800); b = "#5FA38C"; f = changer(prendre("touffe-herbe"), "vert", "#4FA08A"); s.pose(taille(f, .60, .70), -70, 0)
    for x, h in ((-214, 270), (-118, 344), (-14, 392), (92, 326)):
        ramure(s, [[(x * .45 - 62, 10, 17), (x * .8 - 44, h * .55, 16), (x - 14, h, 15), (x + 40, h + 26, 13)]], b, .1, .2); ramure(s, [[(x + 32, h + 28, 28), (x + 82, h + 6, 60), (x + 108, h - 70, 72), (x + 106, h - 164, 34)]], "#F0B638", .06, .15, 2, grains(19), .4, .8)
    return s.pose(taille(f, .30, .44), -56, -14, .3)


def rocher_de_sucre_candide():
    """Des cristaux de sucre roux sur un gros caillou naïf, qui croit tout ce qu'on lui raconte."""
    s = Scene(900, 800); g = "#EFA22E"; c = lambda h, a: prendre("i:gemme", c1=g, angle=90).resize((round(h * .50), round(h)), Image.LANCZOS).rotate(a, Image.BICUBIC, expand=True)
    for x, y, h, a in ((-104, 128, 210, 24), (112, 124, 220, -22), (-44, 150, 270, 9), (50, 150, 300, -7)): s.pose(c(h, a), x, y, .4)
    s.pose(prendre("i:sel-cristal", large=220, c1="#F6B840"), 4, 146, .35).pose(taille(prendre("i:craie", c1="#F8E6C2"), .74, 1.12), 0, -8, .4)
    for x in (-52, 46): s.pose(boule(60, "#FFFFFF", .2, 1.06), x, 82, .3).pose(boule(30, "#3A2114", .9), x + 5, 104, 0)
    ramure(s, [[(-22, 60, 6), (-2, 50, 8), (20, 60, 6)]], "#7A4A2A", 0, 0, ombre=0); [s.pose(lueur(76, "#FF7A6A", .75), x, 66, 0, "centre") for x in (-104, 98)]
    return s.pose(prendre("fx-impact", large=84), 66, 400, 0, "centre").pose(prendre("fx-impact", large=60), -120, 300, 0, "centre")


# ---------------------------------------------------------------------------------------------------------------------
# Les communs du pays, et le signe d'un secret
# ---------------------------------------------------------------------------------------------------------------------
def barriere(): return napper(teinter(prendre("cloture"), "#E0A74E", .80, .08), CREME, .12, .55, 6)
def barriere_2(): return napper(teinter(prendre("cloture"), "#B4642C", .75), "#EBA93C", .13, .9, 9, "#5A2A0C")
def torche(): return dans(prendre("torche"), lambda i: teinter(i, "#D9A035", .85, .10), -.3, .30, 1.3, 1.2, "rectangle", flou=4)
def haie(): return saupoudrer(changer(prendre("haie"), "vert", "#2DB083"), "#FFFFFF", .7, 2, 3)
def muret(): return napper(teinter(prendre("mur-pierres"), "#EFD6A6", .80, .10), "#C9741C", .11, .9, 4, "#5A2A0C")


def paille():
    """Une paille de géant plantée dans la menthe à l'eau, à côté d'un îlot de sucre."""
    s = Scene(900, 900); s.pose(flaque(470, "#35B98A", 212, 3), 0, -24); p = Scene(500, 800); ramure(p, [[(-16, 20, 66), (-6, 330, 66), (6, 420, 66), (110, 486, 66)]], CREME, .04, .5, bouts=.45); p = strates(p.rendu(), [CREME, CERISE], [.085, .065], 0, .32, .95)
    s.pose(prendre("i:sucre-cube", large=196, c1="#FFF8EC"), -118, 62, .35).pose(p, 78, 60, .4).pose(rogner(flaque(150, "#35B98A", 60, 5), "rectangle", 0, .45, 1, 1, 4), 34, 40, 0)
    return s.pose(prendre("fx-bulles", haut=190), 176, 60, 0).pose(taille(prendre("fx-bulles", haut=110), 1), -36, 40, 0).pose(prendre("i:feuille", haut=96, c1="#4CCB8E", c2="#1E7A4E", angle=-70), -190, 0, .3)


RECETTES = {
    "grande-savarine-baobaba": baobaba, "grande-savarine-acacia-ramel": acacia_ramel, "grande-savarine-croquembrousse": croquembrousse, "grande-savarine-folle-vanille": folle_vanille, "grande-savarine-fruits-qu-on-fuit": fruits_qu_on_fuit,
    "grande-savarine-case-croute": case_croute, "grande-savarine-the-atre": the_atre,
    "vanillier-nu-pieds": vanillier_nu_pieds, "branche-a-pain-de-singe": branche_a_pain_de_singe, "touffe-de-mil-excuses": touffe_de_mil_excuses, "rocher-de-sucre-candide": rocher_de_sucre_candide,
    "grande-savarine-baobaba~2": baobaba_ventru, "grande-savarine-acacia-ramel~2": acacia_jumeau, "grande-savarine-croquembrousse~2": croquembrousse_double, "grande-savarine-folle-vanille~2": folle_vanille_droite, "grande-savarine-folle-vanille~3": folle_vanille_bouclee,
    "grande-savarine-fruits-qu-on-fuit~2": fruits_2, "grande-savarine-fruits-qu-on-fuit~3": fruits_3,
    "grande-savarine--cloture": barriere, "grande-savarine--cloture~2": barriere_2, "grande-savarine--torche": torche, "grande-savarine--haie": haie, "grande-savarine--mur-pierres": muret, "secret-grande-savarine-paille": paille
}
