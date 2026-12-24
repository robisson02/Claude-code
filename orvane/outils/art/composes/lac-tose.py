"""Le Lac-Tose : beurre jaune, crème, émail blanc et bleu du lac."""
from composer import *

BEURRE, CREME, BLEU, LAIT = "#F3D67C", "#FFF6E0", "#3F8DB8", "#F4F7F8"


def pin_beurre():
    """Un pin aux branches qui tombent, chargé de beurre comme de neige."""
    s = Scene(); s.pose(prendre("i:buche", haut=150, c1="#B9814A", angle=58), 0, -8)
    for i, (l, y) in enumerate(((430, 60), (360, 165), (285, 270), (205, 370), (120, 462))):
        b = prendre("touffe-herbe", large=l).transpose(Image.FLIP_TOP_BOTTOM); b = teinter(taille(b, .95, 1), "#3F7F78", .75, -.12)
        s.pose(napper(b, BEURRE, .34, .8, 3 + i), 0, y, .45)
    return s


def pins_jumeaux():
    """Deux jeunes pins serrés l'un contre l'autre."""
    s = Scene()
    for x, e, g in ((-84, .74, 20), (78, 1, 40)):
        s.pose(prendre("i:buche", haut=110 * e, c1="#B9814A", angle=62), x, 14 if e < 1 else -8)
        for i, (l, y) in enumerate(((300, 50), (240, 140), (170, 225), (100, 300))):
            b = teinter(taille(prendre("touffe-herbe", large=l * e).transpose(Image.FLIP_TOP_BOTTOM), 1.05, 1), "#4A8C80", .75, -.08); s.pose(napper(b, BEURRE, .40, .7, g + i), x, y * e + (14 if e < 1 else 0), .4)
    return s


def motte_de_passe():
    """Une grosse motte marquée à la palette, avec son trou de serrure."""
    s = empiler([prendre("i:pain-rond", large=420, c1=BEURRE), prendre("i:pain-rond", large=300, c1="#F6DF93"), prendre("i:meringue", large=150, c1="#FAE9AE")], pas=.50)
    s.pose(boule(58, "#5B3A17", 0), 0, 118, 0).pose(rogner(teinter(boule(80, "#5B3A17", 0), "#4A2E12", 1), "rectangle", .28, .3, .72, 1), 0, 62, 0)
    return s


def motte_entamee():
    """La même, qu'on a déjà ouverte : une part en moins, et la clé par terre."""
    s = empiler([prendre("i:fromage-meule", large=430, c1=BEURRE), prendre("i:pate-crue", large=290, c1="#F6DF93")], pas=.58)
    return s.pose(prendre("i:meringue", large=130, c1="#FAE9AE"), 0, 400).pose(prendre("i:cle", haut=150, c1="#E9B23A", c2=BLEU, angle=-28), 170, -10)


def pedalait():
    """Un cygne à pédales échoué, plein de nénuphars."""
    s = Scene(); s.pose(changer(changer(prendre("barque", large=520), "brun", LAIT), "jaune", LAIT), 0, 0)
    s.pose(recolorier(taille(sans(prendre("i:queue", haut=330, miroir=True)), 1), LAIT), -120, 150).pose(boule(104, LAIT, .5, .86), -196, 384)
    s.pose(prendre("i:piment", haut=80, c1="#EE9A2E", c2="#2C2C34", angle=70), -262, 370, .2).pose(boule(20, "#1E2430"), -212, 432, 0)
    s.pose(prendre("nenuphar", large=210), 40, 96).pose(prendre("roseaux", haut=150), 118, 104, .2)
    return s.pose(flaque(230, LAIT), 150, -28)


def creme_fleurette():
    f = prendre("fleurs-champs", haut=300); return changer(changer(f, "rouge", CREME), "gris", "#FFFFFF")


def lotus():
    """Un gros bouton de crème posé sur sa feuille : il sait tout, et sa bouche est cousue."""
    s = Scene(); R = "#C8322B"; feuille(s, 0, 64, 228, 78); Y = lambda x: 140 + 56 * (x / 104) ** 2
    for e in (-1, 1): petale(s, [(e * x, y) for x, y in ((20, 66), (118, 78), (184, 150), (222, 268), (150, 246), (60, 190))], "#F6E3B4")
    for e in (-1, 1): petale(s, [(e * x, y) for x, y in ((0, 120), (96, 130), (150, 230), (134, 384), (70, 330), (0, 260))], "#FAEBC4")
    petale(s, [(-86, 220), (-64, 350), (0, 456), (64, 350), (86, 220), (0, 180)], "#FBEECB"); petale(s, [(0, 58), (-86, 74), (-142, 150), (-134, 256), (-70, 348), (0, 414), (70, 348), (134, 256), (142, 150), (86, 74)], CREME, 74)
    for e in (-1, 1): s.pose(boule(38, "#2B2430", .9, 1.3), e * 47, 266, 0, "centre")
    fil(s, [(x, Y(x)) for x in range(-104, 105, 13)], "#7A3B2A", 11)
    for x in (-90, -56, -19, 19, 56, 90): p = 112 * x / 104 ** 2; q = 31 / math.hypot(p, 1); fil(s, [(x - p * q, Y(x) + q), (x + p * q, Y(x) - q)], R, 16)
    for e in (-1, 1): petale(s, [(e * x, y) for x, y in ((8, 48), (72, 46), (134, 78), (168, 150), (104, 118), (44, 92))], "#F8E7BE", 30)
    fil(s, [(104, 196), (150, 210), (182, 168), (164, 120), (190, 84), (214, 96)], R, 13); return s.pose(boule(32, R, .5), 106, 196, .3, "centre")


def chalaitier():
    """Un chalet au toit de beurre, ses meules et son bidon devant la porte."""
    m = prendre("maison-normande", haut=560); m = changer(m, "jaune", "#5FA3C6"); m = changer(m, "gris", "#F4F1E6"); s = Scene(); s.pose(napper(m, BEURRE, .20, .7, 5), 0, 0)
    s.pose(prendre("i:fromage-meule", large=120, c1="#EFC25B"), 172, 18).pose(prendre("i:fromage-meule", large=104, c1="#F2D27E"), 176, 82).pose(teinter(prendre("tonneau", haut=130), "#C97B45", .8), -186, 6)
    return s.pose(prendre("i:lait-bouteille", haut=86, c1=LAIT, c2=BLEU), -118, -14)


def reverbeurre():
    """Un réverbère d'émail bleu où fond une motte."""
    l = changer(changer(prendre("lanterne", haut=640), "brun", BLEU), "gris", BLEU); s = Scene(); s.pose(l, 0, 0); b = s.im.getbbox()
    s.pose(lueur(330, "#FFD766", .5), 92, 440, 0, "centre").pose(prendre("i:beurre-motte", large=120, c1="#F8D867"), 92, 380, .3)
    return s.pose(prendre("i:creme-bol", large=120, c1=BEURRE, c2=BLEU), 84, -8)


def bremes(): return changer(changer(prendre("lieu-de-rendez-vous", haut=420), "bleu", "#DCE9EE"), "vert", LAIT)


def riziere():
    s = Scene(); s.pose(flaque(430, LAIT, 190), 0, 0)
    for x, y, h in ((-110, 92, 200), (10, 104, 220), (120, 90, 190), (-50, 50, 180), (70, 46, 186)): s.pose(changer(prendre("roseaux", haut=h), "brun", "#F6EDD4"), x, y, .2)
    return s.pose(prendre("i:ecorce", haut=120, c1="#A8602E"), -190, 26)


def craie(): return empiler([teinter(prendre("filon-de-craie-dit", large=430), "#F3F4F2", .5, .1), saupoudrer(prendre("i:fromage-meule", large=210, c1="#F4F4EE"), BEURRE, .8, 2)], pas=.66)


def bois_du_lait():
    """Une souche qui pleure du lait par un petit robinet."""
    s = Scene(); s.pose(teinter(tranche(prendre("cuillere-a-souche", haut=620), y0=.49), "#E6D3B4", .65, .1), 0, 0); s.pose(prendre("i:galette", large=222, c1="#F6EBD3"), 6, 196, .3).pose(prendre("i:galette", large=120, c1="#E9D3AC"), 6, 226, .15)
    s.pose(prendre("i:bouchon", haut=62, c1="#8A5A30", c2="#8A5A30", angle=80), 84, 104).pose(flaque(170, LAIT), 128, -22)
    return s.pose(prendre("i:creme-bol", large=124, c1=LAIT, c2="#9BB3C2"), 128, -4)


# Les communs du pays gardent leur forme (ils se suivent en file) : on ne change que la matière
def haie(): return napper(changer(prendre("haie"), "vert", "#6FA79C"), CREME, .26, .5, 3)
def muret(): return napper(teinter(prendre("mur-pierres"), "#E4DCC6", .55, .1), BEURRE, .24, .7, 4)
def barriere(): return napper(teinter(prendre("cloture"), "#D9C7A2", .55, .1), CREME, .16, .5, 6)
def torche(): return changer(prendre("torche"), "gris", BLEU)


RECETTES = {
    "lac-tose-pin-beurre": pin_beurre, "lac-tose-motte-de-passe": motte_de_passe, "lac-tose-pedalait": pedalait, "lac-tose-creme-fleurette": creme_fleurette, "lac-tose-lotus-et-bouche-cousue": lotus,
    "lac-tose-chalaitier": chalaitier, "lac-tose-reverbeurre": reverbeurre, "banc-de-bremes-fraiches": bremes, "riziere-au-lait": riziere, "craie-miere": craie, "bois-du-lait": bois_du_lait,
    "lac-tose-pin-beurre~2": pins_jumeaux, "lac-tose-motte-de-passe~2": motte_entamee,
    "lac-tose--haie": haie, "lac-tose--mur-pierres": muret, "lac-tose--cloture": barriere, "lac-tose--torche": torche
}


# ------------------------------------------------------------------------------------------------ Le lotus refait, et les signes des deux secrets
from composer import _grain, _lisse, _rampe


def souple(pts, n=14, ferme=True):
    """La courbe qui passe par les points (fermée : le contour d'une forme molle)."""
    P = [np.array(p, float) for p in pts]; P = [P[-1]] + P + P[:2] if ferme else [2 * P[0] - P[1]] + P + [2 * P[-1] - P[-2]]
    return [tuple(.5 * (2 * b + (c - a) * t + (2 * a - 5 * b + 4 * c - d) * t * t + (3 * b - a - 3 * c + d) * t ** 3)) for a, b, c, d in zip(P, P[1:], P[2:], P[3:]) for t in np.arange(n) / n]


def masque(pts):
    """La découpe d'un contour (y vers le haut) : le masque, et où il commence."""
    x, y = np.array(pts).T; x0, y1 = math.floor(x.min()) - 4, math.ceil(y.max()) + 4; W, H = math.ceil(x.max()) + 4 - x0, y1 - math.floor(y.min()) + 4; m = Image.new("L", (W * 3, H * 3)); ImageDraw.Draw(m).polygon([((a - x0) * 3, (y1 - b) * 3) for a, b in zip(x, y)], fill=255); return np.asarray(m.resize((W, H), Image.LANCZOS)) / 255, x0, y1


def bombe(m, couleur, rayon, fonce, brillant=.5, grain=.04):
    """Une matière lisse et bombée : plus claire en haut à gauche, fonce sur le bord."""
    d = ndi.distance_transform_edt(np.pad(m > .5, 2))[2:-2, 2:-2]; t = np.clip(d / rayon, 0, 1); h = ndi.gaussian_filter(np.sqrt(1 - (1 - t) ** 2) * rayon, max(1, rayon * .10)); gy, gx = np.gradient(h); l = (gx * .46 + gy * .62 + .64) / np.sqrt(gx * gx + gy * gy + 1); c = _rampe(rvb(couleur), np.clip((.50 + .74 * l) * _grain(*m.shape, 3, grain), 0, 2)); k = (.60 * np.exp(-d / (rayon * .28)))[..., None]; c = c * (1 - k) + _rampe(rvb(fonce), np.clip(.55 + .74 * l, 0, 2)) * k; e = (_lisse(.955, .995, l) * brillant)[..., None]; return c * (1 - e) + 255 * e
def image(c, a): return Image.fromarray(np.dstack([c, a * 255]).clip(0, 255).astype(np.uint8), "RGBA")
def etaler(s, im, x0, y1, ombre=.4, trait="#6B4A2A"): im = contourner(im, 3, trait); b = im.getbbox(); return s.pose(im.crop(b), x0 - 3 + (b[0] + b[2]) / 2, y1 + 3 - (b[1] + b[3]) / 2, ombre, "centre")


def petale(s, pts, couleur, rayon=46):
    """Un pétale de crème, la pointe trempée dans le beurre."""
    m, x0, y1 = masque(souple(pts)); k = np.clip(1 - np.arange(m.shape[0]) / (m.shape[0] * .50), 0, 1)[:, None, None] ** 1.3 * .85; return etaler(s, image(bombe(m, couleur, rayon, "#D99A3E") * (1 - k + k * rvb("#F2C24E") / 255), m), x0, y1)


def feuille(s, x, y, a, b):
    """Une feuille de nénuphar à plat sur le lait : son entaille, ses nervures, ses gouttes."""
    n = 60; o = 1.2; pts = [(x, y + b * .10)] + [(x + a * math.cos(o + .16 + k * (2 * math.pi - .32) / n), y + b * math.sin(o + .16 + k * (2 * math.pi - .32) / n)) for k in range(n + 1)]; m, x0, y1 = masque(pts); H, W = m.shape; Y, X = np.mgrid[0:H, 0:W]; u, v = (X + x0 - x) / a, (y1 - Y - y) / b; r, t = np.hypot(u, v), np.arctan2(v, u); c = bombe(m, "#4FA08C", 26, "#1F5E58", .3); k = np.exp(-((np.abs(((t / (math.pi / 7)) % 1) - .5) * r) / .035) ** 2) * (r < .88) * .5; c = c * (1 - k[..., None]) + rvb("#A9D9C4") * k[..., None]; k = np.exp(-((r - .93) / .035) ** 2)[..., None] * .45; c = c * (1 - k) + rvb("#BFE6D2") * k; etaler(s, image(c, m), x0, y1, .3, "#12403C")
    for p, q, d in ((-.74, -.22, 30), (-.52, -.62, 22), (.80, .02, 24), (.62, -.55, 32), (-.86, .20, 18)): s.pose(boule(d, LAIT, .8, .8), x + p * a, y + q * b, .3, "centre")
    return s


def peau():
    """La peau du lait : un rond plus sombre où elle est toute fine, une goutte sous cloche qui luit dessous, et des sabots bien rangés au bord."""
    W, H = 346, 284; y, x = np.mgrid[0:H, 0:W]; u, v = (x - W / 2) / (W / 2 - 12), (y - H / 2) / (H / 2 - 12); r, t = np.hypot(u, v), np.arctan2(v, u); g = np.random.default_rng(5); n = ndi.gaussian_filter(g.standard_normal((H, W)), 16); n = n / n.std(); m = r < .96 + .035 * np.sin(t * 5 + 1) + .025 * np.sin(t * 9); f = r + .026 * n; fin = _lisse(.70, .62, f)
    z = 4.6 * np.sin(f * 36 + .8 * np.sin(t * 3)) * _lisse(.56, .76, f) * (1 - .4 * _lisse(.8, 1, r)) + 1.5 * np.sin(f * 60 + 2 * np.sin(t * 4)) * fin * _lisse(.34, .56, f); gy, gx = np.gradient(ndi.gaussian_filter(z, 1.8)); l = np.clip(1.0 + .55 * (gx * .46 + gy * .62), .50, 1.25) * _grain(H, W, 4, .03); c = rvb("#FBF7EC") * (1 - fin[..., None]) + rvb("#7FB0CB") * (1 - .22 * np.clip(r / .6, 0, 1) ** 2)[..., None] * fin[..., None]
    X, Y = W / 2 - 12, H * .48; d = np.hypot((x - X) / 68, (y - Y - 44) / 106); sol = Y + 44; k = (np.exp(-((d - 1) / .045) ** 2) * (y < sol) + np.exp(-((y - sol) / 3.4) ** 2) * (np.abs(x - X) < 79) + np.exp(-(np.hypot(x - X, y - sol + 114) / 8) ** 4)) * .80 + (d < 1) * (y < sol) * .16; w = np.exp(-(np.hypot((x - X) / 58, (y - Y - 4) / 56)) ** 2) * .85; go = np.maximum(24 - np.hypot(x - X, y - Y - 14), 24 * (y - Y + 36) / 44 - np.abs(x - X) - 60 * (y > Y + 8)); go = _lisse(-1.5, 1.5, go) * (y < Y + 42)
    for q, e in ((k, "#FFFFFF"), (w * fin, "#FFF0B8"), (np.clip(ndi.gaussian_filter(go, 5) * 1.6, 0, .55), "#4E8DB0"), (go * .92, "#FFFFFF")): q = np.clip(q, 0, 1)[..., None]; c = c * (1 - q) + rvb(e) * q
    s = Scene(700, 600); s.pose(contourner(image(np.clip(l, 0, 1.12)[..., None] * c, ndi.gaussian_filter(m.astype(np.float32), 1.2)), 2, "#7F9CAD"), 0, 0, .3); return s.pose(prendre("i:sabots", large=152, c1="#C08A4E", c2=BLEU), 82, -4, .5)


@functools.lru_cache(None)
def bete(q, d, bleu="#2C6E9E", clair="#FFF9EA"):
    """Une tête peinte au bleu, comme sur la vaisselle : v, le veau ; m, la vache ; c, le cochon."""
    n = 400; im = Image.new("RGBA", (n, n)); D = ImageDraw.Draw(im); O = lambda x, y, a, b, c: D.ellipse((x - a, y - b, x + a, y + b), fill=c); O(200, 200, 198, 198, clair); D.ellipse((8, 8, 392, 392), outline=bleu, width=14)
    if q == "c": [D.polygon([(200 + e * 40, 116), (200 + e * 134, 66), (200 + e * 122, 176)], fill=bleu) for e in (-1, 1)]; O(200, 210, 122, 112, bleu); O(200, 246, 62, 46, clair); [O(200 + e * 24, 246, 11, 17, bleu) for e in (-1, 1)]; [O(200 + e * 56, 172, 17, 21, clair) for e in (-1, 1)]; [O(200 + e * 53, 175, 8, 11, bleu) for e in (-1, 1)]
    else:
        g = q == "m"; [O(200 + e * 118, 158, 46, 24, bleu) for e in (-1, 1)]
        if g: [D.line([(200 + e * 60, 124), (200 + e * 104, 96), (200 + e * 100, 44)], fill=bleu, width=30, joint="curve") for e in (-1, 1)]
        else: [O(200 + x, y, 17, 26, bleu) for x, y in ((-24, 88), (0, 76), (24, 88))]
        O(200, 176 if g else 184, 88 if g else 94, 92 if g else 88, bleu); O(200, 262, 72 if g else 60, 70 if g else 50, bleu); O(200, 280 if g else 268, 60 if g else 48, 40 if g else 32, clair); [O(200 + e * 26, 276 if g else 264, 10, 13, bleu) for e in (-1, 1)]; [O(200 + e * 40, 176, 15 if g else 23, 19 if g else 28, clair) for e in (-1, 1)]; [O(200 + e * 38, 180, 8 if g else 13, 11 if g else 17, bleu) for e in (-1, 1)]
    return im.resize((d, d), Image.LANCZOS)


JOINTS = {0: (3, -4, 5), 60: (-9, 7, -8), 120: (8, -9, 7), 180: (-4, 5, -3)}      # la cassure est la même des deux côtés : ça s'emboîte
def eclat(q, a0, a1, penche, R=130, r=62):
    """Un morceau de l'anse, d'un angle à l'autre : terre émaillée, deux filets bleus, une bête au milieu."""
    C = lambda a, d: (d * math.cos(math.radians(a)), d * math.sin(math.radians(a))); bout = lambda a: [C(a + z, r + (R - r) * k / 4) for k, z in zip((1, 2, 3), JOINTS[a])]; N = 24; pts = [C(a0 + (a1 - a0) * k / N, R) for k in range(N + 1)] + bout(a1)[::-1] + [C(a1 + (a0 - a1) * k / N, r) for k in range(N + 1)] + bout(a0); m, x0, y1 = masque(pts); H, W = m.shape; Y, X = np.mgrid[0:H, 0:W]; d = np.hypot(X + x0, y1 - Y); c = bombe(m, "#F8EFD8", 30, "#A9713C", .7)
    for z in (r + 8, R - 8): k = np.exp(-((d - z) / 3.4) ** 4)[..., None] * .9; c = c * (1 - k) + rvb("#3F8DB8") * k
    s = Scene(600, 600); etaler(s, image(c, m), x0, y1, 0, "#5B3D22"); p = C((a0 + a1) / 2, (R + r) / 2); s.pose(bete(q, 64).rotate(-penche, Image.BICUBIC), p[0], p[1], .2, "centre"); return s.im.crop(s.im.getbbox()).rotate(penche, Image.BICUBIC, expand=True)


def eclats():
    """Trois éclats du grand pot, une bête sur chacun : ils feraient presque une anse, et derrière, un filet de lumière dessine une porte."""
    s = Scene(1000, 800); flanc = [(-154, 4), (-168, 92), (-156, 178), (-134, 208), (-122, 256), (-84, 268), (-62, 316), (-24, 304), (8, 340), (40, 308), (78, 304), (94, 256), (130, 236), (148, 170), (166, 98), (156, 6), (78, -10), (0, -4), (-78, -12)]
    m, x0, y1 = masque([(x + 9, y - 3) for x, y in flanc]); etaler(s, image(bombe(m, "#B9743F", 12, "#6B3A1C", 0), m), x0, y1, .4, "#4A2A14"); m, x0, y1 = masque(flanc); H, W = m.shape; Y, X = np.mgrid[0:H, 0:W]; X = X + x0; Y = y1 - Y; c = bombe(m, "#E6D6B2", 70, "#A98452", .5); h = Y + .0019 * X ** 2
    for z, e in ((36, 5), (52, 2.5), (276, 5), (260, 2.5)): k = np.exp(-((h - z) / e) ** 4)[..., None] * .8; c = c * (1 - k) + rvb("#3F8DB8") * k
    d = np.hypot(X, np.maximum(Y - 62, 0)); porte = np.where(Y > 62, d - 40, np.abs(X) - 40); w = np.clip(np.exp(-(porte / 2.6) ** 2) + .50 * np.exp(-(porte / 12) ** 2), 0, 1)[..., None] * (Y > 0)[..., None]; c = c * (1 - .14 * (porte < 0) * (Y > 0))[..., None]; c = c * (1 - w) + rvb("#FFD65A") * w; im = image(c, m); D = ImageDraw.Draw(im)
    for l in ([(-128, 238), (-106, 216), (-112, 194), (-84, 174), (-90, 152)], [(122, 234), (114, 206), (94, 198), (98, 168)], [(6, 336), (16, 308), (4, 292), (14, 270)]): P = [(x - x0, y1 - y) for x, y in l]; D.line(P, fill="#7A5A34", width=4, joint="curve"); D.line([(x + 2, y + 2) for x, y in P], fill="#F6EBCF", width=2)
    etaler(s, im, x0, y1, .2, "#5B3D22"); s.pose(eclat("c", 0, 60, -9), 114, -26, .55); s.pose(eclat("v", 120, 180, 8), -114, -20, .55); return s.pose(eclat("m", 60, 120, -7), 6, 124, .6)


RECETTES.update({"secret-lac-tose-peau": peau, "secret-lac-tose-eclats": eclats})
