"""Faubourguignons : brique, bordeaux et cuivre à cinq heures du soir. Des maisons en faitout, des arbres à casseroles, des tonneaux bouche bée."""
from composer import *
import composer as C
sys.path.insert(0, os.path.join(ICI, "composes"))
from astrelier import masque, tailler, dedans, pencher, peindre, planches, boite, tube, filet

VIN, BRIQUE, CUIVRE, LAITON, FER, CREME, DOUX, THYM, CHENE = "#7A2E2E", "#A14B36", "#CF7A41", "#E0A54A", "#3B2B36", "#F0DFB8", "#FFCB62", "#6F8C4C", "#B27440"


# --- Outils du pays ---------------------------------------------------------------------------------------------------
def effacer(im, pts): a = np.asarray(im).copy(); a[..., 3] = (a[..., 3] * (1 - np.asarray(masque(im, pts)) / 255)).astype(np.uint8); return Image.fromarray(a, "RGBA")


def feuillage(large, haut, vert=THYM):
    """Un coussin de petites feuilles : la couronne du pommier, sans ses pommes."""
    p = prendre("pommier")
    for t in ("rouge", "brun", "vert"): p = changer(p, t, vert)
    p = tailler(p, [(0, 0), (1, 0), (1, .66), (.80, .73), (.69, .70), (.62, .58), (.50, .53), (.40, .58), (.30, .71), (.20, .75), (0, .66)]); return taille(p, haut / p.height, large / p.width)


def fut(d, long=150, bois=CHENE, fer=FER):
    """Un tonneau couché : la tête ronde devant, les douves cerclées qui filent derrière."""
    W, H = round(d * 1.14 + long * .82), round(d * 1.14 + long * .44); y, x = np.mgrid[0:H, 0:W]; a, b = d * .57, H - d * .57; l, g = np.zeros((H, W)), np.zeros((H, W), int)
    for i in range(90, -1, -1):
        z = i / 90; u, v = x - a - z * long * .82, y - b + z * long * .44; m = u * u + v * v < (d / 2 * (.92 + .20 * math.sin(math.pi * z))) ** 2; t = np.arctan2(v, u); f = any(p < z < q for p, q in ((.04, .14), (.28, .36), (.64, .72), (.87, .97)))
        l = np.where(m, .82 - .30 * np.cos(t) - .52 * np.sin(t) - (0 if f else .34 * np.exp(-(((t * 11 / math.pi) % 1 - .5) / .10) ** 2)), l); g = np.where(m, 2 if f else 1, g)
    r = np.sqrt((x - a) ** 2 + (y - b) ** 2) / (d * .46); m = r < 1; j = (x - a) / d * 6.5 + .5; fond = 1.04 - .10 * (y - b) / d - .42 * np.exp(-(((j % 1) - .5) / .06) ** 2) + .05 * np.sin(np.floor(j) * 2.4)
    l = np.where(m, np.where(r > .86, 1.30 - .25 * (y - b) / d, fond * (1 - .5 * np.exp(-((.86 - r) / .07)) * ((x - a) + (y - b) * 1.2 < d * .1))), l); g = np.where(m, 1, g); l = l * C._grain(H, W, 3, .07)
    im = np.where((g == 2)[..., None], np.asarray(peindre(l * .95, fer)), np.asarray(peindre(l, bois))); im[..., 3] = (g > 0) * 255; return contourner(Image.fromarray(im.astype(np.uint8), "RGBA"), 2)


def oh(s, x, y, d, regard=0, bouche=1.0):
    """Deux yeux ronds, deux sourcils au plafond, et la bonde qui fait « oh »."""
    for e in (-1, 1): s.pose(boule(d * .23, "#FFF6E2", .25), x + e * d * .15, y + d * .13, .25, "centre").pose(boule(d * .10, "#1E1216", .9), x + e * d * .15 + regard * d * .045, y + d * .125, 0, "centre"); filet(s, [(x + e * d * .24, y + d * .27), (x + e * d * .15, y + d * .315), (x + e * d * .06, y + d * .285)], "#4A2A1E", d * .035)
    return s.pose(boule(d * .29 * bouche, "#6A4126", .2), x, y - d * .15, .2, "centre").pose(boule(d * .21 * bouche, "#1E1014", 0), x, y - d * .15, 0, "centre")


def mur_rond(R, h, c=BRIQUE, rang=24, brique=52):
    """La panse de brique d'une maison ronde : les rangs suivent l'arrondi."""
    a = .20; W, H = 2 * R, round(h + a * R); y, x = np.mgrid[0:H, 0:W]; n = (x - R + .5) / (R * (.93 + .07 * np.sin(np.pi * np.clip(y / H, 0, 1)))); ok = np.abs(n) < 1; k = np.sqrt(np.clip(1 - n * n, 0, 1)); v = y - a * R * k; u = R * np.arcsin(np.clip(n, -1, 1)) + 4000
    r = np.floor(v / rang).astype(int); q = u + (r % 2) * brique / 2; i = np.floor(q / brique).astype(int); t = np.random.default_rng(5).uniform(-.16, .16, 997)[(r * 131 + i * 17) % 997]; dv, du = np.minimum(v % rang, rang - v % rang), np.minimum(q % brique, brique - q % brique); joint = np.exp(-(np.minimum(dv, du) / 1.9) ** 2)
    l = (1.16 - .62 * (n + .38) ** 2 + t + .10 * (v % rang < rang * .3)) * (1 - .52 * joint) * C._grain(H, W, 2, .10); return peindre(l, c, 255. * (ok & (v >= 0) & (v <= h)))


def briques(l, h, c=BRIQUE, rang=24, brique=50, graine=1):
    """Un pan de brique à plat, pour `boite`."""
    y, x = np.mgrid[0:h, 0:l]; r = y // rang; q = x + (r % 2) * brique // 2; t = np.random.default_rng(graine).uniform(-.18, .18, 997)[(r * 131 + q // brique * 17) % 997]; dv, du = np.minimum(y % rang, rang - 1 - y % rang), np.minimum(q % brique, brique - 1 - q % brique)
    return peindre((1.0 + t + .12 * (y % rang < rang * .3)) * (1 - .55 * np.exp(-(np.minimum(dv, du) / 1.7) ** 2)) * C._grain(h, l, graine, .12), c)


def ferraille(genre, h):
    """Ce qui pend aux branches : cuivre partout, manche en haut."""
    if genre == "poele": return changer(prendre("o:poele", haut=h, c1="#5E3624", c2=LAITON), "gris", CUIVRE).rotate(180)
    if genre == "louche": return changer(prendre("o:louche", haut=h, c1="#8E3A34", c2=LAITON), "gris", CUIVRE).rotate(180)
    if genre == "couvercle": return prendre("h:cloche-arriere", haut=h, c1=CUIVRE, c2=LAITON, angle=-14)
    return changer(prendre("h:casque-avant", haut=h, c1=CUIVRE, c2="#9A5228"), "gris", LAITON)


def pendre(s, genre, x, y, h, bout=40): filet(s, [(x, y + bout), (x, y - 6)], "#4A2F2A", 6); im = ferraille(genre, h); return s.pose(im, x, y - im.height, .4)


# --- Les fûts ---------------------------------------------------------------------------------------------------------
def futs_alors():
    """Trois tonneaux en pyramide, et trois fois la même stupeur : « Fûts alors ! »"""
    s = Scene(1000, 900); d = 208
    for x, y, g, b in ((-128, 12, 1, .9), (92, -20, -1, 1.1), (-20, 176, 0, 1.35)): f = fut(d, 150); s.pose(f, x + (f.width - d * 1.14) / 2, y, .45); oh(s, x, y + d * .57, d, g, b)
    filet(s, [(92, 60), (94, 30), (90, -6)], VIN, 9, 13, 13); return s.pose(flaque(120, VIN, 40, 2), 84, -30, 0)


def fut_en_perce():
    """Le gros sur son chantier, le petit sur son dos : le robinet n'en revient pas non plus."""
    s = Scene(1000, 900); d = 270
    for x, y in ((150, 30), (-60, -28)): s.pose(boite(planches(150, 46, "#6B4028", 2), planches(40, 46, "#6B4028", 1), planches(150, 40, "#8A5A38", 2)), x, y, .3)
    f = fut(d, 170, "#A5623A"); s.pose(f, -30 + (f.width - d * 1.14) / 2, 34, .45); oh(s, -30, 34 + d * .57, d, 1, 1.0); g = fut(140, 96); s.pose(g, 40 + (g.width - 160) / 2, 318, .5); oh(s, 40, 318 + 80, 140, -1, 1.2)
    s.pose(tube(64, 26, LAITON).rotate(90, expand=True), -30, 44, .4).pose(boule(34, LAITON), -30, 104, .3, "centre"); filet(s, [(-30, 44), (-29, 12), (-31, -8)], VIN, 9, 12, 12); return s.pose(flaque(130, VIN, 42, 2), -34, -34, 0)


# --- Le thym-tamarre --------------------------------------------------------------------------------------------------
def tronc_tors(brins, c="#9A7F6C"):
    """Un tronc de thym : des brins tordus ensemble, l'écorce en long."""
    s = Scene(900, 900); s.pose(tronc(120, 230, c), 0, 0)
    for p, a, b in brins: filet(s, p, c, a, b, 0, .45)
    im = s.rendu(); p = np.asarray(im).astype(np.float32).copy(); g = ndi.gaussian_filter(np.random.default_rng(4).standard_normal(p.shape[:2]), (13, 1.5)); p[..., :3] *= (1 + .22 * g / g.std())[..., None].clip(.5, 1.5); return Image.fromarray(p.clip(0, 255).astype(np.uint8), "RGBA")


def fleurs(s, l, graine=3):
    """Les petites fleurs du thym."""
    r = random.Random(graine)
    for x, y, a, b in l:
        for _ in range(9): s.pose(boule(r.choice((12, 14, 16)), r.choice(("#E3A5B8", "#F3CFD3", "#D98BA6")), .5), x + r.uniform(-a, a), y + r.uniform(-b, b), .25)
    return s


def thym_parasol():
    """Un thym grand comme un arbre, et toute la batterie de cuisine qui pend dessous."""
    s = Scene(); s.pose(tronc_tors((([(-34, 0), (-8, 80), (30, 160), (-14, 250), (-80, 330)], 46, 30), ([(40, 0), (8, 80), (-26, 160), (20, 250), (90, 330)], 46, 30))), 0, 0)
    for g, x, y, h in (("louche", -196, 270, 150), ("couvercle", 128, 262, 92), ("poele", -132, 262, 196)): pendre(s, g, x, y, h)
    s.pose(feuillage(300, 200), -122, 236).pose(feuillage(300, 200, "#789552"), 128, 246).pose(feuillage(430, 260, "#7F9C58"), 0, 316)
    for g, x, y, h in (("poele", 206, 270, 190), ("casserole", -46, 268, 100), ("louche", 60, 262, 150)): pendre(s, g, x, y, h, 30)
    return fleurs(s, ((-130, 330, 100, 40), (130, 340, 100, 40), (0, 460, 150, 50)))


def thym_en_etages():
    """Le même, taillé en étages par un voisin pointilleux : une étagère à casseroles."""
    s = Scene(); s.pose(tronc_tors((([(-40, 0), (30, 90), (60, 190), (-10, 300), (-50, 400), (10, 470)], 50, 26), ([(30, 0), (70, 100), (10, 210), (-50, 300), (10, 410)], 40, 24), ([(50, 180), (120, 230), (160, 260)], 30, 18), ([(-30, 120), (-110, 150), (-150, 170)], 30, 18))), 0, 0)
    for g, x, y, h in (("poele", 216, 232, 180), ("couvercle", -92, 136, 84)): pendre(s, g, x, y, h)
    s.pose(feuillage(270, 160), 162, 224).pose(feuillage(280, 160, "#789552"), -148, 134).pose(feuillage(330, 220, "#7F9C58"), -6, 390)
    for g, x, y, h in (("louche", -214, 156, 140), ("casserole", 122, 240, 92), ("couvercle", -96, 406, 88), ("poele", 78, 416, 168)): pendre(s, g, x, y, h, 30)
    return fleurs(s, ((-150, 200, 90, 30), (160, 290, 90, 30), (0, 500, 110, 40)))


def thym_en_boule():
    """Tout rond, tout fier : il porte ses cuivres comme un sapin ses boules."""
    s = Scene(); s.pose(tronc_tors((([(-30, 0), (12, 70), (-16, 150), (14, 230)], 50, 40), ([(34, 0), (-10, 70), (22, 150), (-12, 230)], 46, 36))), 0, 0)
    s.pose(feuillage(400, 250), 0, 138).pose(feuillage(460, 270, "#789552"), 0, 250).pose(feuillage(330, 210, "#7F9C58"), 0, 410)
    for g, x, y, h, a in (("couvercle", -128, 250, 100, 0), ("poele", 118, 214, 210, 24), ("casserole", 24, 400, 112, 0), ("louche", -60, 356, 170, -30), ("couvercle", 34, 178, 84, 0), ("poele", -150, 398, 150, -38)): s.pose(ferraille(g, h).rotate(a, Image.BICUBIC, expand=True), x, y, .5)
    return fleurs(s, ((-140, 330, 60, 40), (160, 400, 40, 30), (0, 560, 80, 20), (0, 300, 60, 20)))


# --- Les maisons ------------------------------------------------------------------------------------------------------
def fenetre(s, x, y, d):
    s.pose(lueur(round(d * 1.8), DOUX, .55), x, y, 0, "centre").pose(prendre("i:jeton", haut=d, c1=DOUX, c2=CUIVRE), x, y, .4, "centre")
    filet(s, [(x, y - d * .36), (x, y + d * .36)], "#7A3E22", 6); return filet(s, [(x - d * .36, y), (x + d * .36, y)], "#7A3E22", 6)


def cerceau(s, R, y, c, e, k=.20): return filet(s, [(R * math.sin(t), y - k * R * math.cos(t)) for t in np.linspace(-1.5, 1.5, 9)], c, e)


def marmite_maison(s, R, h, y, c=BRIQUE):
    """Un étage : la panse de brique, ses deux cercles de cuivre, ses deux anses."""
    for e in (-1, 1): filet(s, [(e * R * .92, y + h * .92), (e * (R + 44), y + h * .98), (e * (R + 66), y + h * .80), (e * (R + 44), y + h * .62), (e * R * .92, y + h * .66)], LAITON, 25)
    s.pose(mur_rond(R, h, c), 0, y - .20 * R, .3); cerceau(s, R * .97, y + 6, "#8A4A2C", 20); return cerceau(s, R * .97, y + h, CUIVRE, 28)


def couvercle(s, R, y, c, bouton, angle=0):
    """Le couvercle d'émail qui se soulève, la lumière et la vapeur qui en sortent."""
    s.pose(boule(R * 1.96, "#3A1A18", 0, .30), 0, y - R * .32, 0).pose(lueur(round(R * 2.3), DOUX, .8), R * .35, y + 6, 0, "centre")
    for x, z, h in ((R * .92, 40, 150), (R * 1.12, 130, 120), (R * .98, 214, 86)): s.pose(teinter(prendre("fx-farine", haut=h), "#FBEFDC", .8), x, y + z, 0)
    return s.pose(prendre("h:cloche-arriere", large=R * 2.16, c1=c, c2=bouton, angle=angle), 0, y - R * .20, .45)


def porte(s, x, y, h):
    """Une porte cintrée sous un petit auvent."""
    p = tailler(prendre("porte-salle", haut=h), [(0, .42), (.04, .25), (.2, .08), (.45, 0), (.7, .04), (.9, .2), (1, .42), (1, 1), (0, 1)]); return s.pose(teinter(p, "#C98A56", .30), x, y, .4)


def faitout_maison():
    """Une maison en faitout : la panse en brique, deux anses, et le toit qui se soulève quand ça bout."""
    s = Scene(1000, 1100); marmite_maison(s, 200, 300, 34); couvercle(s, 200, 334, "#F2E1BC", "#8E2F35")
    porte(s, -66, -8, 184); fenetre(s, 88, 110, 96); fenetre(s, -92, 240, 80); fenetre(s, 34, 238, 80); return fenetre(s, 146, 236, 66)


def couscoussier_maison():
    """La voisine du dessus : deux marmites l'une sur l'autre, un étage pour la vapeur, un pour les gens."""
    s = Scene(1000, 1200); marmite_maison(s, 176, 230, 32, "#8E3F34"); marmite_maison(s, 150, 190, 282, "#B9603F"); couvercle(s, 150, 472, "#8E2F35", LAITON)
    porte(s, 52, -8, 168); fenetre(s, -84, 128, 90); fenetre(s, -66, 372, 76); return fenetre(s, 56, 372, 76)


def cocotte_maison():
    """La grande cocotte du coin : large, basse, et du monde à tous les ronds."""
    s = Scene(1100, 1000); marmite_maison(s, 250, 210, 44, "#93452F"); couvercle(s, 250, 254, CUIVRE, "#F2E1BC"); porte(s, -4, -14, 180); fenetre(s, -146, 140, 88); return fenetre(s, 142, 138, 88)


def lampa_daube():
    """Un réverbère bordeaux, une daubière en guise de lampe : elle éclaire et elle mijote."""
    s = Scene(); l = prendre("lanterne", haut=720); l = effacer(l, [(.44, .17), (1, .155), (1, .56), (.44, .56)]); l = changer(changer(l, "brun", "#9A3A3C"), "gris", "#9A3A3C"); w = l.width; s.pose(l, w * .24, 0); x, y = w * .49, 470
    s.pose(lueur(420, DOUX, .75), x, y, 0, "centre"); filet(s, [(x - 82, y + 34), (x - 70, y + 110), (x, y + 156), (x + 70, y + 110), (x + 82, y + 34)], LAITON, 11); s.pose(boule(200, "#C06A3E", .8, .84), x, y - 84, .4)
    for a, b, d in ((-52, -6, 30), (0, -24, 40), (52, -6, 30), (-26, 28, 20), (28, 28, 20)): s.pose(boule(d, "#FFE08A", .3), x + a, y + b, 0, "centre").pose(lueur(d * 3, DOUX, .5), x + a, y + b, 0, "centre")
    s.pose(boule(178, "#5A2A1A", 0, .24), x, y + 40, 0); s.pose(teinter(prendre("fx-farine", haut=120), "#FBEFDC", .8), x + 66, y + 84, 0); s.pose(prendre("h:cloche-arriere", large=176, c1="#C06A3E", c2=LAITON), x - 4, y + 44, .4)
    return pendre(s, "louche", -w * .02 - 52, 330, 190, 0)


# --- Le mur, les pots, la bouche --------------------------------------------------------------------------------------
BROCS = {"bleu": [(.155, .58), (.19, .50), (.205, .45), (.235, .43), (.37, .43), (.40, .47), (.405, .52), (.44, .57), (.44, .66), (.40, .715), (.31, .735), (.21, .70), (.165, .65)],
         "azur": [(.53, .30), (.55, .24), (.575, .21), (.56, .16), (.60, .135), (.67, .14), (.70, .17), (.69, .21), (.74, .25), (.77, .33), (.76, .40), (.70, .45), (.60, .45), (.54, .39)],
         "brun": [(.50, .70), (.545, .655), (.575, .61), (.565, .56), (.60, .545), (.66, .56), (.68, .60), (.70, .66), (.75, .70), (.75, .80), (.70, .86), (.62, .885), (.54, .84), (.505, .78)]}


def broc(n, h, angle=0): b = tailler(prendre("faubourguignons-mur-de-briques-et-de-brocs", haut=700), BROCS[n]); b = b.rotate(angle, Image.BICUBIC, expand=True) if angle else b; return taille(b.crop(b.getbbox()), h / b.crop(b.getbbox()).height)
def bloc(l, p, h, g=1): return saupoudrer(boite(briques(l, h, BRIQUE, graine=g), briques(p, h, BRIQUE, graine=g + 1), briques(l, p, "#B4614A", 30, 50, g + 2)), "#8A9A52", .30, g)


def mur_qui_verse():
    """Un mur en escalier : le broc du haut s'est penché pour écouter, et il a tout renversé."""
    s = Scene(); s.pose(bloc(150, 100, 264, 1), 74, 62, .3).pose(bloc(150, 100, 168, 4), -14, 18, .4).pose(bloc(100, 100, 96, 7), -96, 0, .4)
    s.pose(broc("azur", 130), 92, 366, .4).pose(broc("bleu", 118), -8, 226, .4); filet(s, [(-150, 142), (-168, 120), (-170, 60), (-168, 16)], VIN, 12, 16, 15); s.pose(broc("brun", 138, 72), -102, 128, .45)
    return s.pose(flaque(120, VIN, 40, 3), -150, -26, 0)


def mur_a_niche():
    """Un mur bas, une niche au milieu : les brocs y prennent le frais, serrés comme au comptoir."""
    s = Scene(); s.pose(bloc(230, 90, 190, 3), 6, 0); s.pose(bloc(56, 90, 60, 5), -102, 238, .3)
    niche = Image.new("RGBA", (150, 150)); d = ImageDraw.Draw(niche); d.rounded_rectangle((8, 8, 142, 220), 66, fill=(42, 22, 24, 255)); niche = niche.transform((130, 215), Image.AFFINE, (150 / 130, 0, 0, -.5, 1, 0), Image.BICUBIC); s.pose(niche, -26, 44, 0)
    s.pose(broc("bleu", 104), -58, 62, .4).pose(broc("brun", 100), 0, 38, .4); return s.pose(broc("brun", 122), -4, 214, .4).pose(broc("azur", 116), 84, 206, .4)


def tesson(d, c, dent=1):
    """Un fond de pot aux bords cassés."""
    h = [(0, .46), (.10, .34), (.22, .46), (.36, .26), (.50, .44), (.64, .24), (.78, .42), (.90, .30), (1, .46)]; s = Scene(600, 600); s.pose(boule(d * .94, "#3A201A", 0, .40), 0, d * .40, 0)
    return s.pose(contourner(tailler(boule(d, c, .8, .92), [(x if dent > 0 else 1 - x, y) for x, y in h] + ([(1, 1), (0, 1)] if dent > 0 else [(0, 1), (1, 1)])), 2), 0, 0, .2).rendu()


def pots_recolles():
    """Celui qui a cassé a essayé de réparer : un pansement, un brin de laurier, et on n'en parle plus."""
    s = Scene(); p = prendre("faubourguignons-pots-casses", haut=460); s.pose(tailler(p, [(.33, 0), (.73, 0), (.73, .24), (.60, .36), (.57, .41), (.50, .41), (.36, .28)]), 6, 176, 0); s.pose(tesson(250, "#A4623C"), 0, 0, .3)
    for a in (28, -28): s.pose(taille(boule(130, "#F0D6A8", .2), .30, 1).rotate(a, Image.BICUBIC, expand=True), 4, 88, .3, "centre")
    return s.pose(tesson(112, "#8A4B30", -1).rotate(24, expand=True), -132, -24, .4).pose(tesson(92, "#C98A56").rotate(-34, expand=True), 128, -28, .4)


def bouche_bee():
    """La plaque s'est levée toute seule : une bouche d'égout qui a senti la soupe."""
    s = Scene(); g = teinter(strates(strates(prendre("i:jeton", haut=250, c1="#8A6A50", c2="#5C4338"), ["#A07C5C", "#6E5140"], .06, 0), ["#A07C5C", "#6E5140"], .06, 0, 1.0, .5), "#8A6A50", .5)
    s.pose(taille(g, .74, 1.10).rotate(8, expand=True), 0, 74, .3); s.pose(boule(316, "#6E5140", .4, .50), 0, 0, .4).pose(boule(252, "#2A1210", 0, .44), 0, 32, 0).pose(lueur(300, "#FFB347", .95), 0, 78, 0, "centre")
    for k in range(-2, 3): s.pose(boule(44, "#FFF3D6", .4, 1.1), k * 42, 116 - abs(k) * 9, .3)
    s.pose(prendre("fx-farine", haut=140), 96, 128, 0); return s.pose(prendre("o:spatule", haut=250, c1="#8E3A34", c2=LAITON, angle=-38), 116, 40, .3)


# --- Les décors communs -----------------------------------------------------------------------------------------------
def reverbere():
    """Fer bordeaux, et une tresse d'ail au mât : dans le quartier, on se méfie."""
    l = prendre("lanterne"); l = dedans(changer(changer(l, "brun", "#97393B"), "gris", "#97393B"), l, [(.50, .28), (.73, .30), (.97, .28), (.90, .455), (.73, .475), (.55, .455)]); s = Scene(); s.pose(l, 0, 0); x = -57
    filet(s, [(x, 330), (x - 4, 170)], "#CDB27E", 9)
    for k in range(4): s.pose(tailler(prendre("i:ail", haut=74, c1="#F5E8CF"), [(0, 0), (.78, 0), (.78, .55), (.55, .78), (.55, 1), (0, 1)]), x + (-14 if k % 2 else 12), 262 - k * 40, .4)
    return s


def tonneau_de_bistro():
    """Un tonneau qui a trouvé un métier : table de bistro."""
    s = Scene(); s.pose(teinter(prendre("tonneau"), "#A85A3C", .35), 0, 0); s.pose(prendre("i:bouteille", haut=190, c1="#8E2036", c2=CREME), -44, 392, .45).pose(prendre("i:fromage-part", large=126, c1="#F0C257"), 48, 372, .45); return s.pose(prendre("i:pain-rond", large=96, c1=CUIVRE), -4, 358, .4)


def caisses_d_oignons():
    s = Scene(); s.pose(prendre("caisses"), 0, 0)
    for x, y, h, c in ((-150, 312, 120, "#C98A3E"), (-14, 312, 122, "#8E2F4A"), (-84, 296, 128, "#D9A04A")): s.pose(prendre("i:oignon", haut=h, c1=c, c2="#7A9A4A"), x, y, .45)
    return s


def sacs_de_patates():
    s = Scene(); s.pose(prendre("sacs", haut=330), 0, 0)
    for x, y, a in ((-14, 262, 0), (66, 268, 40), (28, 286, -30)): s.pose(prendre("i:pomme-de-terre", large=96, c1="#C99A5C", c2="#8A6238", angle=a), x, y, .4)
    return s.pose(prendre("i:oignon", haut=92, c1="#8E2F4A", c2="#7A9A4A"), -120, -26, .4)


def carre_du_pot_au_feu():
    """Le potager du pot-au-feu : choux rouges, poireaux, dans un bac bordeaux."""
    c = prendre("culture", haut=330); c = dedans(changer(c, "brun", "#97443A"), c, [(.10, .58), (.17, .50), (.55, .20), (.62, .26), (.88, .44), (.90, .49), (.48, .755), (.38, .755)]); s = Scene(); s.pose(c, 0, 0)
    for x, y, d in ((82, 158, 106), (6, 108, 112)): s.pose(prendre("i:chou", large=d, c1="#8A4A78"), x, y, .4)
    return s


def cloture_bordeaux(): return changer(changer(prendre("cloture"), "brun", "#8E433A"), "vert", "#77803E", .6)
def torche_de_cuivre(): t = prendre("torche"); return dedans(t, changer(changer(t, "brun", CUIVRE), "gris", CUIVRE), [(0, .19), (.12, .17), (.28, .30), (.72, .30), (.88, .17), (1, .19), (1, 1), (0, 1)])


# --- Le signe d'un secret ---------------------------------------------------------------------------------------------
def brique_polie():
    """Un mur, une brique usée par les doigts, et trois grains de sel au pied."""
    s = Scene(); s.pose(bloc(190, 90, 216, 9), 0, 0); s.pose(bloc(56, 40, 30, 2), -66, 118, .5).pose(broc("azur", 96), 60, 262, .4)
    for x, y, d in ((-84, -26, 86), (-26, -30, 58)): s.pose(prendre("i:sel-tas" if d < 0 else "i:farine-tas", large=d, c1="#FBF4E6"), x, y, .3)
    return s


RECETTES = {
    "faubourguignons-futs-alors": futs_alors, "faubourguignons-futs-alors~2": fut_en_perce,
    "faubourguignons-thym-tamarre": thym_parasol, "faubourguignons-thym-tamarre~2": thym_en_etages, "faubourguignons-thym-tamarre~3": thym_en_boule,
    "faubourguignons-faitout-maison": faitout_maison, "faubourguignons-faitout-maison~2": couscoussier_maison, "faubourguignons-faitout-maison~3": cocotte_maison, "faubourguignons-lampa-daube": lampa_daube,
    "faubourguignons-mur-de-briques-et-de-brocs~2": mur_qui_verse, "faubourguignons-mur-de-briques-et-de-brocs~3": mur_a_niche, "faubourguignons-pots-casses~2": pots_recolles, "faubourguignons-bouche-d-egout~2": bouche_bee,
    "faubourguignons--lanterne": reverbere, "faubourguignons--tonneau": tonneau_de_bistro, "faubourguignons--caisses": caisses_d_oignons, "faubourguignons--sacs": sacs_de_patates, "faubourguignons--culture": carre_du_pot_au_feu,
    "faubourguignons--cloture": cloture_bordeaux, "faubourguignons--torche": torche_de_cuivre, "secret-faubourguignons-brique": brique_polie,
}
