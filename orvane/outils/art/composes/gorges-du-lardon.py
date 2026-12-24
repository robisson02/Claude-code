"""Les Gorges du Lardon : lard fumé en veines, ardoise bleue, cornichons debout et ficelle de boucher."""
from composer import *
from composer import _grain, _rampe, _relief, _tsv

MAIGRE, GRAS, FUME, DORE, ARDOISE, VERT, POIVRE, FICELLE, PIERRE = "#A63E33", "#F6E3C8", "#7A2A25", "#EDC394", "#687E8E", "#6F8F3C", "#5C4C43", "#DEC99E", "#C9C4BA"


# ---- Les matières du pays -------------------------------------------------------------------------------------------
def lard(im, sens=0, pas=(.13, .05, .10, .035), graine=1, onde=.022):
    """Veine une image de maigre et de gras, dans le sens voulu (en degrés)."""
    b = strates(im.rotate(-sens, Image.BICUBIC, expand=True), [MAIGRE, GRAS, FUME, DORE], list(pas), onde, .06, .92, graine).rotate(sens, Image.BICUBIC, expand=True); return b.crop(b.getbbox())


def lame(large, haut, penche=0, ardoise=False, graine=1):
    """Une lame de roche dressée : de l'ardoise feuilletée, ou du lard."""
    b = prendre("i:craie", c1=PIERRE); b = tranche(taille(b, haut / b.height, large / b.width), y1=.93)
    b = strates(b.rotate(90, expand=True), [ARDOISE, "#93A7B4", "#54687A"], [.09, .03, .07], .02, .03, .9, graine).rotate(-90, expand=True) if ardoise else lard(b, 86, graine=graine)
    b = contourner(b.rotate(penche, Image.BICUBIC, expand=True), 2); return b.crop(b.getbbox())


def fume(icone="i:ticket", haut=None, large=None, angle=0, graine=1, miroir=False, sens=84, kx=1):
    """Une tranche de lard grillée qui frise."""
    t = lard(prendre(icone, haut, PIERRE, PIERRE, 0, miroir, large), sens, (.15, .06, .12, .045), graine); t = taille(t, 1, kx).rotate(angle, Image.BICUBIC, expand=True); return t.crop(t.getbbox())


def pave(large, cote, couches, dessus, graine=1):
    """Un pavé vu de trois quarts, taillé dans l'icône du gras ; ses couches [(couleur, part)…] tournent avec les faces, de haut en bas."""
    a = np.asarray(regler(prendre("i:gras", large=large), 1, 1.35, 0)).astype(np.float32); H, W = a.shape[:2]; al = a[..., 3] > 128; bas = np.where(al.any(0), H - 1 - al[::-1].argmax(0), 0); h = int(H * .5); bord = np.maximum(bas - h, np.where(al.any(0), al.argmax(0), 0))
    n = H - h + cote; y = np.arange(n)[:, None]; x = np.arange(W)[None, :]; src = np.where(y < bord, y, bord + (y - bord) * h / cote).clip(0, H - 1).astype(int); b = a[src, x]; L = b[..., :3] @ np.array([.3, .59, .11], np.float32); L = np.clip(L / L[b[..., 3] > 128].mean(), 0, 2)
    v = (y - bord) / cote + (np.interp(x, np.arange(0, W + 40, 40), np.random.default_rng(graine).uniform(-.06, .06, len(np.arange(0, W + 40, 40))))); o = _rampe(rvb(dessus), L); s = 0
    for c, p in couches: d = ((y > bord) & (v >= s))[..., None]; o = np.where(d, _rampe(rvb(c), L * np.clip(.72 + (v - s) * cote / 9, .72, 1)), o); s += p
    b[..., :3] = o; return contourner(Image.fromarray(b.clip(0, 255).astype(np.uint8), "RGBA"), 2)


def cornichon(long, gros, courbe=0, graine=1, couleur=VERT, verrues=1.0, piquants=False):
    """Un cornichon debout : peau rayée, verrues, reflet de vinaigre. Sans verrues, c'est un saucisson."""
    r = np.random.default_rng(graine); W, H = int(gros * 1.1 + abs(courbe) + 24), int(long + 24); y, x = np.mgrid[0:H, 0:W].astype(np.float32); s = 2 * np.clip((y - 12) / long, 0, 1) - 1; ax = W / 2 + courbe * (.5 - s * s)
    ray = np.maximum(gros / 2 * np.sqrt(np.clip(1 - np.abs(s) ** (2 * long / gros), 0, 1)) * (.95 + .05 * np.cos(s * 5 + graine)), .01); u = (x - ax) / ray; m = np.abs(u) < 1
    l = _relief(m, gros * .42) * _grain(H, W, graine, .07) + (.08 * np.cos(u * 10) + .34 * np.exp(-((u + .40) / .12) ** 2) * np.clip(1.1 - np.abs(s) * 1.25, 0, 1)) * m; pics = []
    for _ in range(int(long / gros * 11 * verrues)):
        t, v = r.uniform(-.9, .9), r.uniform(-.8, .8); cx, cy, b = W / 2 + courbe * (.5 - t * t) + v * gros * .46, 12 + (t + 1) / 2 * long, gros * r.uniform(.045, .08); dx, dy = (x - cx) / b, (y - cy) / b; q = dx * dx + dy * dy
        l = l + np.where(q < 1, .16 - .30 * dx - .44 * dy, -.26 * np.exp(-((dx - .45) ** 2 + (dy - .8) ** 2) * 1.5)) * m; pics.append((cx, cy, b))
    im = contourner(Image.fromarray(np.dstack([_rampe(rvb(couleur), np.clip(l, 0, 2)), np.clip((1 - np.abs(u)) * ray + .5, 0, 1) * 255]).clip(0, 255).astype(np.uint8), "RGBA"), 2)
    if piquants:
        p = Image.new("RGBA", (im.width * 3, im.height * 3)); d = ImageDraw.Draw(p)
        for cx, cy, b in pics[::2]: [d.line([(cx * 3 + 12, cy * 3 + 12), (cx * 3 + 12 + math.cos(t) * gros * .33, cy * 3 + 12 - math.sin(t) * gros * .33)], fill=(255, 246, 218, 255), width=7) for t in (.5, 1.6, 2.7)]
        im.alpha_composite(p.resize(im.size, Image.LANCZOS))
    return im.crop(im.getbbox())


def garder_vert(neuf, vieux):
    """Remet l'herbe, la mousse ou le lierre de l'ancienne image sur la nouvelle."""
    p, q = (np.asarray(i).astype(np.float32).copy() for i in (neuf, vieux)); h, s, M = _tsv(q[..., :3]); w = ndi.gaussian_filter(((h > 54) & (h < 170) & (s > .30) & (M > 20)).astype(np.float32), .8)[..., None]; p[..., :3] = p[..., :3] * (1 - w) + q[..., :3] * w; return Image.fromarray(p.clip(0, 255).astype(np.uint8), "RGBA")


def grain(d, couleur=POIVRE): return prendre("i:chou", large=d, c1=couleur)
def baies(h): return prendre("i:baies", haut=h, c1="#34467C", c2=VERT)
def laurier(h, angle=0): return prendre("i:feuille", haut=h, c1="#8FA04E", c2="#5C6E2E", angle=angle)
def caillou(l, ardoise=True, graine=1): b = prendre("i:craie", large=l, c1=ARDOISE); return b if ardoise else lard(prendre("i:craie", large=l, c1=PIERRE), 20, graine=graine)


# ---- Obstacles ------------------------------------------------------------------------------------------------------
def lard_doise():
    """Des lames d'ardoise et de lard serrées comme les pages d'un livre ; la plus haute frise."""
    s = Scene(); s.pose(lame(175, 400, -7, True, 1), -84, 6).pose(fume(haut=190, angle=-14, graine=4), 104, 404, .2).pose(lame(235, 500, -9, False, 2), 26, 0).pose(lame(150, 310, -13, True, 3), 132, -4)
    s.pose(lame(150, 215, -3, False, 5), -96, -12).pose(lame(120, 120, -12, True, 6), 26, -20)
    for x, y, d in ((-20, -26, 44), (92, -28, 50), (-168, -20, 40)): s.pose(grain(d), x, y)
    return s


def mille_lard():
    """Une tour de pavés : ardoise, lard, ardoise, lard… le mille-feuille du canyon."""
    s = Scene(); y = 0; gras = [(GRAS, .16), (MAIGRE, .30), (GRAS, .14), (FUME, .26), (DORE, .2)]
    for i, (l, h, x) in enumerate(((330, 34, 0), (308, 92, -6), (322, 30, 12), (286, 84, 18), (300, 26, 2), (256, 78, 14), (270, 24, 24))):
        s.pose(pave(l, h, [(ARDOISE, .4), ("#8398A6", .2), ("#54687A", .5)], "#7E94A4", i) if i % 2 == 0 else pave(l, h, gras, DORE, i), x, y, .45); y += h
    return s.pose(fume(haut=130, angle=20, graine=6), 14, y + 22).pose(grain(52), 92, y + 44).pose(caillou(100), -150, -14).pose(grain(46), 128, -10)


def lard_mis_a_secher():
    """Un menhir d'ardoise, une grande tranche de lard jetée dessus."""
    s = Scene(); s.pose(lame(170, 330, 9, True, 7), -96, 6).pose(lame(290, 500, -4, True, 8), 28, 0).pose(fume(haut=420, graine=9, kx=.80), 10, 62, .5)
    return s.pose(caillou(130, False, 3), 136, -14).pose(caillou(96), -126, -16).pose(grain(48), 40, -24)


def frisette(h): return regler(strates(prendre("i:ecorce", haut=h, c1="#BC4B3D"), ["#B5463A", "#FFEACB"], [.20, .115], .03, .25, .88), 1.10, 1.05, 1.12)


def lard_buste():
    """Un buisson de tranches qui frisent, avec ses baies de genièvre."""
    s = Scene(); s.pose(tronc(190, 240, "#5E3528"), 0, 0).pose(bouquet(frisette(200), 430, 300, 17, 5, 50, (.85, 1.1), .30), 0, 96)
    for x, y in ((-150, 196), (30, 296), (142, 170), (-24, 118)): s.pose(baies(106), x, y)
    return s


def plante_grasse():
    """La plante grasse, au sens propre : des tranches dressées en éventail."""
    s = Scene()
    for i, (a, h) in enumerate(((-64, 270), (62, 270), (-36, 360), (34, 360), (-2, 410), (-54, 210), (50, 215), (-20, 290), (20, 280), (2, 200))):
        t = math.radians(a); s.pose(fume(haut=h, angle=-a, graine=i + 1, kx=.62, miroir=a < 0), math.sin(t) * h * .55, 26 + math.cos(t) * h * .46, .42, "centre")
    for x, y, h in ((-84, -14, 92), (76, -18, 98), (-4, -26, 84)): s.pose(baies(h), x, y)
    return s


def lard_en_boules():
    """Deux boules de lard taillées, la grande et la petite."""
    s = Scene(); s.pose(tronc(250, 170, "#5E3528"), 50, 4).pose(bouquet(frisette(160), 310, 280, 14, 8, 50, (.85, 1.1), .30), 56, 176)
    s.pose(tronc(120, 120, "#6B3E2E"), -118, -8).pose(bouquet(frisette(124), 190, 170, 9, 3, 50, (.85, 1.1), .30), -118, 60)
    for x, y in ((6, 316), (124, 236), (-140, 108)): s.pose(baies(92), x, y)
    return s


def cornichactus():
    """Un cornichon debout, deux bras en l'air, une fleur d'aneth sur la tête."""
    s = Scene(); s.pose(cornichon(150, 70, 0, 3).rotate(80, Image.BICUBIC, expand=True), -98, 150).pose(cornichon(176, 78, 10, 4, piquants=True), -152, 172).pose(cornichon(140, 64, 0, 5).rotate(-80, Image.BICUBIC, expand=True), 96, 96).pose(cornichon(150, 70, -10, 6, piquants=True), 144, 116)
    s.pose(prendre("i:fleur", large=128, c1="#F4C93A", c2="#B5651D"), -8, 408, .2).pose(cornichon(450, 156, 12, 1, piquants=True), 0, 0).pose(prendre("i:fleur", large=70, c1="#F4C93A", c2="#B5651D"), -156, 326)
    return s.pose(caillou(110, False, 2), -84, -14).pose(caillou(84), 74, -18)


def cornichons_en_orgue():
    """Trois cornichons serrés comme des tuyaux d'orgue, petits oignons au pied."""
    s = Scene(); s.pose(cornichon(330, 118, 0, 7, piquants=True).rotate(8, Image.BICUBIC, expand=True), -88, 8).pose(cornichon(430, 132, 0, 8, "#7C9A44", piquants=True).rotate(-5, Image.BICUBIC, expand=True), 58, 0).pose(cornichon(210, 100, 0, 9, "#63833A", piquants=True), -14, -14)
    for x, y, l in ((-116, 306, 104), (78, 402, 124), (-14, 172, 78)): s.pose(prendre("i:fleur", large=l, c1="#F4C93A", c2="#B5651D"), x, y)
    for x, y, d in ((104, -14, 74), (156, -2, 56), (-124, -16, 62)): s.pose(prendre("i:oignon", large=d, c1="#F3EDDC", c2="#B9C48A"), x, y)
    return s


# ---- Au sol ---------------------------------------------------------------------------------------------------------
def poivre_a_terre():
    """Du poivre en grains gros comme des galets, une feuille de laurier coincée dedans."""
    s = Scene(); s.pose(laurier(210, -58), 66, 34)
    for x, y, d in ((-66, 70, 124), (-150, 8, 118), (120, 6, 112), (-22, -8, 142)): s.pose(grain(d), x, y)
    return s.pose(recolorier(changer(prendre("i:noix", large=120), "brun", "#F8E8C8"), POIVRE), 210, -12)


def poivre_renverse():
    """Un sac couché d'où le poivre roule."""
    s = Scene(); s.pose(prendre("i:epices", haut=230, c1=POIVRE, c2="#C6A06A", angle=-72), -90, 0)
    for x, y, d in ((84, 66, 104), (150, 10, 122), (52, -18, 110), (252, -14, 112)): s.pose(grain(d), x, y)
    return s


def virevolte(graine, couleurs, n=17):
    """Une pelote de brins en l'air, qui roule toute seule."""
    s = Scene(); r = random.Random(graine); s.pose(regler(prendre("i:ficelle", haut=200, c1="#A07A4C"), .8), 0, 50, 0)
    for i in range(n):
        a, b, t, cx, cy = r.uniform(104, 150), r.uniform(56, 132), r.uniform(0, 3.14), r.uniform(-16, 16), 148 + r.uniform(-10, 10); q = [2 * math.pi * k / 14 for k in range(15)]
        fil(s, [(cx + a * math.cos(v) * math.cos(t) - b * math.sin(v) * math.sin(t), cy + (a * math.cos(v) * math.sin(t) + b * math.sin(v) * math.cos(t)) * .92) for v in q], couleurs[i % len(couleurs)], r.uniform(6, 9))
    return s


def ficelle_du_vent(): return virevolte(3, [FICELLE, "#C23B33", FICELLE, "#FBF1DD", FICELLE]).pose(laurier(120, 30), 60, 60)
def ficelle_garnie(): return virevolte(11, [FICELLE, "#FBF1DD", "#C23B33"], 13).pose(prendre("i:saucisse", haut=130, c1="#B4483A", angle=8), -20, 84).pose(laurier(96, -40), 96, 170)


# ---- Village --------------------------------------------------------------------------------------------------------
def maison_a_porc_he():
    """Une maison creusée dans le lard, avec un groin pour porche et deux fenêtres pour les yeux."""
    s = Scene(1000, 1100); s.pose(tranche(prendre("pilier", large=112), y0=.24), -118, 440); s.pose(prendre("i:feuille", haut=200, c1="#DE957F", c2="#B5604E", angle=8, miroir=True), -226, 372).pose(prendre("i:feuille", haut=200, c1="#DE957F", c2="#B5604E", angle=-8), 226, 372)
    b = prendre("i:argile", c1=PIERRE); s.pose(contourner(strates(tranche(taille(b, 1.66, 1.72), y1=.94), [MAIGRE, GRAS, FUME, DORE], [.085, .035, .07, .025], .03, .10, .92, 4), 2), 0, 0)
    o = rogner(tranche(prendre("nationale-sept-epices-grand-bouchon"), .262, .292, .447, .497)); v = teinter(tranche(prendre("cloture"), .07, .08, .235, .62), VERT, .75, .1)
    for c in (-1, 1): s.pose(taille(v, 118 / v.height, 40 / v.width), c * 150 - 72, 300).pose(taille(v, 118 / v.height, 40 / v.width), c * 150 + 72, 300).pose(taille(o, 132 / o.height), c * 150, 294, .3)
    s.pose(prendre("porte-salle", haut=232), 0, -6); fil(s, [(-216, 214), (216, 214)], "#7A4B2A", 22)
    for c in (-1, 1): fil(s, [(c * 178, 214), (c * 178, 168)], FICELLE, 7); s.pose(prendre("i:jambon", haut=138, c1="#A9473A", c2=GRAS, angle=45), c * 178, 44)
    g = prendre("i:jeton", c1="#EDAE9B", c2="#CF7E69"); s.pose(taille(g, 168 / g.height, 260 / g.width), 0, 178, .55)
    for c in (-1, 1): s.pose(boule(66, "#5A2A22", 0, 1.1), c * 54, 262, 0, "centre").pose(boule(50, "#FFCB62", .35, 1.1), c * 54, 260, 0, "centre")
    return s.pose(prendre("touffe-herbe", large=170), -250, -10).pose(prendre("touffe-herbe", large=150), 254, -8)


def seche_saucisses():
    """Un séchoir à deux poteaux et petit toit, la lessive de saucissons, et le panier dessous."""
    s = Scene(); s.pose(prendre("monte-plats", haut=440), 0, 0)
    for i, (x, l, g) in enumerate(((-72, 170, 50), (-28, 206, 56), (20, 178, 50), (66, 214, 56))):
        y = 352 + x * .32; b = saupoudrer(cornichon(l, g, 0, i + 2, ("#93392F", "#A84A3A")[i % 2], 0), "#F6EADB", .75, i); fil(s, [(x, y + 8), (x, y - 26)], FICELLE, 6); s.pose(b, x, y - 20 - l, .4)
    t = tranche(prendre("puits", large=430), y1=.392); s.pose(changer(t, "gris", "#A9503C"), 6, 372, .5)
    return s.pose(prendre("i:panier", haut=130, c1="#B07A42", c2="#F1E4CC"), 118, -14).pose(prendre("i:saucisson", large=92, c1="#A84A3A", c2=GRAS), 120, 56, .2)


# ---- Récoltes -------------------------------------------------------------------------------------------------------
def maillon(l, h, ep, graine=1, couleur="#B2543F"):
    """Un maillon de chaîne, luisant comme un jambon cru."""
    y, x = np.mgrid[0:h + 8, 0:l + 8]; d = lambda e: (np.abs(x - l / 2 - 4) / (l / 2 - e)) ** 2.5 + (np.abs(y - h / 2 - 4) / (h / 2 - e)) ** 2.5; m = (d(0) < 1) & (d(ep) > 1)
    return contourner(Image.fromarray(np.dstack([_rampe(rvb(couleur), np.clip(_relief(m, ep * .5) * _grain(h + 8, l + 8, graine, .10) * 1.06, 0, 2)), m * 255.]).clip(0, 255).astype(np.uint8), "RGBA"), 3)


def chene_alimentaire():
    """Le chêne qui descend de la chaîne : un tronc de gros maillons, et des glands."""
    s = Scene(); s.pose(tranche(tronc(250, 300, "#7A4332"), y0=.56), 0, 0)
    for i in range(2): s.pose(maillon(172, 160, 42, i), 0, 40 + i * 116, .45).pose(cornichon(124, 48, 0, i + 1, "#A34A38", 0), 0, 132 + i * 116, .4)
    f = prendre("i:feuille", haut=150, c1="#DE7B30", c2="#99501F"); s.pose(bouquet(f, 470, 280, 26, 4, 28, (.85, 1.1), .28), 0, 236)
    for x, y, h in ((-150, 226, 122), (2, 318, 122), (154, 238, 122)):
        s.pose(prendre("i:oeuf", haut=h, c1="#F2BE55", c2="#F2BE55", angle=180), x, y).pose(taille(prendre("i:chou", large=h * .94, c1="#7A4B28"), .60, 1), x, y + h * .64)
    return s


def tranche_ronde(large, couleur="#B9483C", gras=GRAS):
    """La première tranche du saucisson, toute seule."""
    r = rogner(tranche(prendre("i:saucisson", c1=couleur, c2=gras), 0, .41, .50, 1)); r = r.crop(r.getbbox()); return taille(r, large / r.width)


def remous_de_carpe():
    """Une carpe déjà en carpaccio qui saute de sa mare de bouillon : la tête, les tranches, la queue."""
    c = Scene(); c.pose(prendre("i:arete", large=430, c1="#D8343C"), 0, 0)
    for x, d in ((116, 84), (74, 112), (26, 138), (-26, 150)): c.pose(tranche_ronde(d, "#DC3A41", "#FFE3D6"), x, 118, .4, "centre")
    c = c.rendu(); s = Scene(); s.pose(flaque(420, "#EE9E30", 190, 3), 0, -14).pose(changer(prendre("fx-eclabousse", large=330), "bleu", "#F2A93A"), 60, 26, .2).pose(c.rotate(-24, Image.BICUBIC, expand=True), -6, 96, .3)
    s.pose(prendre("i:agrume", haut=116, c1="#F8DA4A", angle=-34), -132, -8)
    for x, y in ((-28, 16), (24, 2), (70, 26), (118, 8)): s.pose(boule(26, POIVRE, .5), x, y)
    return s


def saloir():
    """Un demi-tonneau qui déborde des quatre sels de l'année."""
    s = Scene(); s.pose(prendre("i:sel-cristal", large=230, c1="#F7F3EA"), -70, 196).pose(prendre("i:sel-cristal", large=210, c1="#F2A093"), 84, 206)
    s.pose(tranche(prendre("tonneau", large=350), y0=.42), 0, 0).pose(prendre("i:sel-cristal", large=200, c1="#F0B03C"), -60, 170, .3).pose(prendre("i:sel-cristal", large=176, c1="#8FB4CC"), 88, 172, .3)
    s.pose(prendre("i:sel-cristal", large=120, c1="#F7F3EA"), 16, 156, .3).pose(prendre("i:sel-cristal", large=130, c1="#F0B03C"), 158, -14)
    return s.pose(laurier(130, 18), 10, 262).pose(grain(48), -148, -16).pose(grain(40), -108, -22)


def genevrier():
    """Un genévrier taillé en cheval, avec ses grappes bleues."""
    h = changer(changer(prendre("m:cheval-de-frisee", haut=400, angle=-9), "vert", "#4E9382"), "jaune", "#8CC4AC"); s = Scene(); t = teinter(prendre("touffe-herbe", large=150), "#3E7568", .8); s.pose(h, 0, 0)
    for x, y in ((-60, -14), (30, -18), (106, 14)): s.pose(t, x, y)
    for x, y, g in ((-62, 122, 112), (128, 150, 104), (34, 176, 84)): s.pose(prendre("i:baies", haut=g, c1="#4560B4", c2="#7FA04A"), x, y)
    return s


# ---- Les communs du pays gardent leur forme : on ne change que la matière -------------------------------------------
def muret(): m = prendre("mur-pierres"); return garder_vert(strates(m, [MAIGRE, GRAS, FUME, DORE, "#7F95A3"], [.050, .020, .038, .016, .03], .006, .53, .82, 3), m)
def colonne(): m = prendre("colonne"); return garder_vert(strates(m, [MAIGRE, GRAS, FUME, DORE], [.075, .035, .05, .02], .008, .40, .85, 2), m)


def torche():
    """La torche du pays : le pied est un os à moelle ficelé."""
    t = prendre("torche"); b = lard(t, 0, (.05, .022, .04, .016)); m = np.clip((np.arange(t.height) / t.height - .40) / .04, 0, 1)[:, None, None]; return Image.fromarray((np.asarray(t) * (1 - m) + np.asarray(taille(b, 1).resize(t.size)) * m).astype(np.uint8), "RGBA")


# ---- Les signes des secrets -----------------------------------------------------------------------------------------
def signe_ficelle():
    """Trois tranches de saucisson en guise de planches : la troisième baille, une ficelle descend dessous."""
    p = tranche(prendre("monte-plats"), 0, .16, .205, 1); r = tranche_ronde(196); s = Scene(); s.pose(contourner(p, 2), -112, 24)
    s.pose(flaque(270, "#2A1410", 130), 44, 0).pose(taille(r, .50, .90), -130, -6).pose(taille(r, .50, .90), -40, -28)
    fil(s, [(-112, 330), (-40, 318), (26, 220), (44, 60)], FICELLE, 14); return s.pose(taille(r, .96, .82).rotate(-16, Image.BICUBIC, expand=True), 126, 26)


def signe_echo():
    """Un rocher de lard qui rit à gorge déployée : on lui voit la luette."""
    s = Scene(); b = prendre("i:argile", c1=PIERRE); s.pose(contourner(strates(tranche(taille(b, 1.22, 1.06), y1=.95), [MAIGRE, GRAS, FUME, DORE], [.10, .045, .085, .03], .03, .1, .92, 6), 2), 0, 0)
    g = Scene(); g.pose(boule(230, "#3A1614", 0, .86), 0, 0, 0).pose(boule(150, "#D2584E", .35, .62), 0, 6, 0); [g.pose(taille(boule(46, "#FFF6E2", .3), 1.1, 1), x, 150 - abs(x) * .16, 0) for x in (-72, -26, 22, 68)]; g.pose(cornichon(58, 26, 0, 2, "#D2584E", 0), 0, 92, 0)
    m = rogner(g.rendu(), "ellipse", 0, 0, 1, 1, 1); s.pose(contourner(m, 4), -4, 40, 0)
    for c in (-1, 1): fil(s, [(c * 84 - 40, 268), (c * 84, 300), (c * 84 + 40, 268)], "#3A1614", 13)
    return s.pose(caillou(96), -170, -12).pose(caillou(80, False, 2), 168, -10)


RECETTES = {
    "gorges-du-lardon-lard-doise": lard_doise, "gorges-du-lardon-lard-doise~2": mille_lard, "gorges-du-lardon-lard-doise~3": lard_mis_a_secher,
    "gorges-du-lardon-lard-buste": lard_buste, "gorges-du-lardon-lard-buste~2": plante_grasse, "gorges-du-lardon-lard-buste~3": lard_en_boules,
    "gorges-du-lardon-cornichactus": cornichactus, "gorges-du-lardon-cornichactus~2": cornichons_en_orgue,
    "gorges-du-lardon-poivre-a-terre": poivre_a_terre, "gorges-du-lardon-poivre-a-terre~2": poivre_renverse, "gorges-du-lardon-ficelle-du-vent": ficelle_du_vent, "gorges-du-lardon-ficelle-du-vent~2": ficelle_garnie,
    "gorges-du-lardon-maison-a-porc-he": maison_a_porc_he, "gorges-du-lardon-seche-saucisses": seche_saucisses,
    "chene-alimentaire": chene_alimentaire, "remous-de-carpe-accio": remous_de_carpe, "saloir-des-quatre-salaisons": saloir, "genevrier-de-cheval": genevrier,
    "gorges-du-lardon--mur-pierres": muret, "gorges-du-lardon--colonne": colonne, "gorges-du-lardon--torche": torche,
    "secret-gorges-du-lardon-ficelle": signe_ficelle, "secret-gorges-du-lardon-echo": signe_echo
}
