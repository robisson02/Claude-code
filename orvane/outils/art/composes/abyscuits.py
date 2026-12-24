"""Les Abyscuits : biscuits dorés, chocolat noir et lueurs turquoise, tout au fond."""
from composer import *
from composer import _source, _tsv, _rampe, _lisse, _bruit, _grain

DORE, CUIT, CHOCO, FONDU, MOULE, NACRE, LUEUR = "#E8B05A", "#96531F", "#58301C", "#A9501C", "#38569A", "#E6F2EE", "#63E6D2"


# --- Matières du pays -------------------------------------------------------------------------------------------------
def masque(l, h, coin=None):
    """La découpe d'un biscuit : un ovale, ou un rectangle aux coins ronds."""
    g = Image.new("L", (int(l), int(h))); d = ImageDraw.Draw(g); b = (1, 1, int(l) - 2, int(h) - 2)
    d.ellipse(b, fill=255) if coin is None else d.rounded_rectangle(b, coin, fill=255); return np.asarray(g) > 128


def matiere(h, a, couches, graine=1, grain=.11, brille=0.0):
    """Peint le relief h découpé par a, sous la lumière du jeu. couches : [(couleur, masque ou None)…], la dernière dessus."""
    h = ndi.gaussian_filter(h.astype(np.float32), 1.1); gy, gx = np.gradient(h); n = (gx * .46 + gy * .62 + .64) / np.sqrt(gx * gx + gy * gy + 1); l = np.clip((.50 + .72 * n + brille * np.clip(n - .90, 0, 1) * 6) * _grain(*h.shape, graine, grain), 0, 2)
    c = _rampe(rvb(couches[0][0]), l)
    for t, m in couches[1:]: c = c * (1 - m[..., None]) + _rampe(rvb(t), l) * m[..., None]
    return contourner(Image.fromarray(np.dstack([c, ndi.gaussian_filter(a.astype(np.float32), .8) * 255]).clip(0, 255).astype(np.uint8), "RGBA"), 2)


def coussin(d, r): return np.sqrt(1 - (1 - np.clip(d / r, 0, 1)) ** 2) * r


def biscuit(a, couleur=DORE, rayon=26, cuit=.7, graine=1, brille=0.0):
    """Un biscuit de la forme du masque a : bombé, grenu, plus cuit au bord."""
    a = np.pad(a, 6); d = ndi.distance_transform_edt(a); return matiere(coussin(d, rayon), a, [(couleur, None), (CUIT, np.exp(-d / (rayon * .42)) * cuit)], graine, .14, brille)


def gaufre(a, pas=44, couleur=DORE, creux="#B8752C", graine=1):
    """Une gaufre vue de face, avec ses alvéoles."""
    a = np.pad(a, 6); d = ndi.distance_transform_edt(a); H, W = a.shape; y, x = np.mgrid[0:H, 0:W]; u, v = (np.abs((q / pas + .5) % 1 - .5) * 2 for q in (x - W / 2, y - H / 2)); f = (1 - _lisse(.52, .80, np.maximum(u, v))) * _lisse(6, 16, d)
    return matiere(coussin(d, 24) - f * pas * .24, a, [(couleur, None), (creux, f * .75), (CUIT, np.exp(-d / 9) * .8)], graine, .10, .25)


def eventail(R, ouvert=62, plis=9, trempe=.80, graine=1):
    """Une gaufrette éventail : ses plis, ses alvéoles, et le bord trempé dans le chocolat."""
    W, H = int(2 * R * math.sin(math.radians(min(90, ouvert)))) + 24, int(R * 1.02) + 14; y, x = np.mgrid[0:H, 0:W]; dx, dy = x - W / 2, H - 6. - y; r = np.hypot(dx, dy); t = np.degrees(np.arctan2(dx, dy)); p = (t / ouvert + 1) / 2 * plis
    bord = R * (1 - .055 * np.abs(np.cos(np.pi * p))); a = (np.abs(t) < ouvert) & (r < bord) & (r > R * .07); d = ndi.distance_transform_edt(a); v = np.abs((r / (R * .088)) % 1 - .5) * 2; u = np.abs(p % 1 - .5) * 2
    f = (1 - _lisse(.62, .86, np.maximum(u, v))) * _lisse(3, 9, d); n = _bruit(W, 26, graine)[x] * .05; choc = _lisse(0, .012, r / bord - trempe + n); h = coussin(d, 12) - f * R * .022 * (1 - choc * .8) + choc * 7 + (.5 - np.abs(p % 1 - .5)) * r * .07
    return matiere(h, a, [(DORE, None), ("#C07F36", f * .7 * (1 - choc)), (CUIT, np.exp(-d / 6) * .6), (CHOCO, choc)], graine, .10, .45)


def deformer(im, ou, marge=0):
    """Tord une image : ou(x, y, L, H) dit où aller chercher chaque pixel."""
    p = np.pad(np.asarray(im).astype(np.float32), ((0, 0), (marge, marge), (0, 0))); H, W = p.shape[:2]; y, x = np.mgrid[0:H, 0:W].astype(np.float32); X, Y = ou(x, y, W, H); q = p.copy(); q[..., :3] *= p[..., 3:] / 255
    o = np.stack([ndi.map_coordinates(q[..., k], [Y, X], order=1) for k in range(4)], -1); o[..., :3] /= np.maximum(o[..., 3:] / 255, 1e-3); o = Image.fromarray(o.clip(0, 255).astype(np.uint8), "RGBA"); return o.crop(o.getbbox())


def evaser(im, haut, bas=1.0): return deformer(im, lambda x, y, W, H: ((x - W / 2) / (haut + (bas - haut) * y / H) + W / 2, y))
def onduler(im, force, onde=300, depart=0.0): return deformer(im, lambda x, y, W, H: (x - force * np.sin((H - y) / onde * 6.28 + depart) * np.clip((H - y) / H * 1.6, 0, 1), y), int(force) + 2)


def planter(s, im, x, y, angle=0, ombre=.35):
    """Pose une image penchée, son pied restant en (x, y)."""
    a = math.radians(angle); return s.pose(im.rotate(angle, Image.BICUBIC, expand=True), x - im.height / 2 * math.sin(a), y + im.height / 2 * math.cos(a), ombre, "centre")


def nuancer(im, *paliers):
    """Assombrit ou éclaire de haut en bas : nuancer(im, (0, .6), (.5, 1.1), (1, .8))."""
    p = np.asarray(im).astype(np.float32).copy(); p[..., :3] *= np.interp(np.linspace(0, 1, p.shape[0]), *zip(*paliers))[:, None, None]; return Image.fromarray(p.clip(0, 255).astype(np.uint8), "RGBA")


def voile(im, k): im = im.copy(); im.putalpha(im.getchannel("A").point(lambda v: int(v * k))); return im


def perler(im, piece, n, graine=1, marge=12, k=(.7, 1.2)):
    """Sème du sucre ou des miettes sur l'image, sans jamais déborder."""
    r = random.Random(graine); ys, xs = np.where(ndi.distance_transform_edt(np.asarray(im)[..., 3] > 200) > marge); o = im.copy()
    for i in r.sample(range(len(xs)), n): q = taille(piece, r.uniform(*k)); o.alpha_composite(q, (max(0, int(xs[i] - q.width / 2)), max(0, int(ys[i] - q.height / 2))))
    return o


def luire(s, force=.42, rayon=10):
    """Un halo turquoise qui suit la silhouette, au-dessus du sol : ici, les biscuits luisent tout seuls."""
    a = np.asarray(s.im.getchannel("A").filter(ImageFilter.MaxFilter(9)).filter(ImageFilter.GaussianBlur(rayon))).astype(np.float32) * force; a[s.oy - 12:] = 0; a[a < 7] = 0
    h = Image.fromarray(np.dstack([np.ones(a.shape + (3,)) * rvb(LUEUR), a]).clip(0, 255).astype(np.uint8), "RGBA"); h.alpha_composite(s.im); s.im = h; return s


def bulles(h): return prendre("fx-bulles", haut=h)
def fumee(h): return voile(teinter(prendre("fx-fumee", haut=h), "#A5836C", 1, .12), .72)
SUCRE = boule(13, "#FFFCF0", .9)


# --- Obstacles --------------------------------------------------------------------------------------------------------
def moule_a_gaufres():
    """Une moule béante : au plafond, le fer à gaufres ; en bas, la gaufre qui tire la langue."""
    s = Scene(); s.pose(prendre("i:perle", haut=460, c1=MOULE, c2=MOULE), 0, 0)
    s.pose(gaufre(masque(290, 142), 38, "#93A9C4", "#4A6187").rotate(27, Image.BICUBIC, expand=True), 4, 322, .3, "centre")
    s.pose(nuancer(evaser(gaufre(masque(256, 300, 112), 50), .60), (0, .55), (.45, 1.05), (.7, 1.08), (1, .82)), 12, -16, .5)
    return s.pose(bulles(120), -168, 336, 0)


def moule(h):
    """Une moule debout, bien ouverte, le cœur en gaufre."""
    s = Scene(700, 760); s.pose(prendre("i:noix", haut=h, c1=MOULE, angle=45), 0, 0); s.pose(nuancer(gaufre(masque(h * .41, h * .72), h * .098), (0, .8), (.4, 1.06), (1, .86)), -.104 * h, .537 * h, .45, "centre"); return s.rendu()


def moules_en_bande():
    """Une grande moule debout et sa petite sœur penchée, plantées dans les miettes."""
    s = Scene(); s.pose(moule(330).rotate(24, Image.BICUBIC, expand=True), -108, 6); s.pose(moule(470).rotate(-9, Image.BICUBIC, expand=True), 62, -10)
    return s.pose(taille(prendre("i:farine-tas", c1="#C98F52"), .34, .92), -16, -26, .3).pose(bulles(110), -120, 372, 0)


def moule_pincee():
    """Une moule qui a mordu dans une gaufre ronde et ne veut plus la rendre."""
    s = Scene(); s.pose(prendre("i:coquillage", haut=390, c1=MOULE, c2=NACRE, angle=-20), 66, 44); s.pose(gaufre(masque(350, 350), 52).rotate(11, Image.BICUBIC, expand=True), 6, 92, .4)
    return s.pose(prendre("i:coquillage", haut=316, c1=MOULE, c2=NACRE, angle=9), -26, -8, .55).pose(bulles(100), 214, 350, 0)


def cheminee(h, l):
    """Le puy de purée du jeu passé au chocolat : la purée devient gâteau noir, le jus devient cœur coulant."""
    im = _source("purenees-puy-de-jus"); p = np.asarray(im).astype(np.float32).copy(); H, W = p.shape[:2]; y = np.arange(H)[:, None]; t, st, M = _tsv(p[..., :3]); L = p[..., :3] @ np.array([.3, .59, .11]); p[..., 3][ndi.binary_dilation((t > 58) & (t < 172) & (st > .2), iterations=5) & (y < 175)] = 0
    jus = _lisse(.50, .62, st) * (1 - _lisse(42, 47, t)) * (1 - _lisse(178, 205, M)) * (1 - _lisse(560, 610, y)) * (np.arange(W) < 560 + (y - 230) * .48) * (np.arange(W) > np.where(y < 200, 200, 340)); jus = ndi.gaussian_filter(ndi.median_filter(jus, 5), 1.2)[..., None]; p[..., :3] = _rampe(rvb(CHOCO), np.clip(L / 150, 0, 2)) * (1 - jus) + _rampe(rvb(FONDU), np.clip(L / 74, 0, 2)) * jus
    s = Scene(1000, 900); s.pose(Image.fromarray(p.clip(0, 255).astype(np.uint8), "RGBA"), 0, 0); s.pose(flaque(330, "#C8622A", 128, 3, CHOCO), 24, 548, 0); im = s.rendu(); return taille(im, h / im.height, l / im.width)


def coulant_au_chocolat():
    """Un volcan de gâteau noir : le cœur déborde, le cacao fume."""
    s = Scene(); s.pose(lueur(300, "#FF9A3C", .55), 6, 440, 0, "centre").pose(fumee(210), 24, 418, 0).pose(cheminee(470, 366), 0, -6, 0).pose(lueur(170, "#FFB04A", .55), 8, 424, 0, "centre"); return s


def coulants_empiles():
    """Trois fondants démoulés l'un sur l'autre, sucre glace aux joues, et le chocolat qui cascade."""
    s = Scene(); c = regler(tranche(prendre("i:brioche", c1="#7A4428", c2="#7A4428"), y0=.56).transpose(Image.FLIP_TOP_BOTTOM), 1.45, .9); y = -6
    for i, (l, h, d) in enumerate(((356, 176, 0), (262, 156, 8), (180, 140, -5))):
        s.pose(napper(saupoudrer(taille(c, h / c.height, l / c.width), "#FFF1DC", .9, i, 5), "#8A4320", .24, 1.0, 4 + i), d, y, .5); y += h - 14; s.pose(flaque(l * .80, "#8A4320" if i < 2 else "#D06A2A", l * .22, 2 + i, "#3A1C0E"), d, y - l * .10, 0)
    return s.pose(lueur(170, "#FFB04A", .6), 0, y + 4, 0, "centre").pose(fumee(130), 14, y - 2, 0)


def cheminees_jumelles():
    """La grande fume, la petite goutte."""
    s = Scene(); s.pose(fumee(170), -58, 470, 0).pose(cheminee(520, 300), -62, 0, 0).pose(lueur(140, "#FFB04A", .55), -56, 470, 0, "centre"); return s.pose(cheminee(270, 250), 96, -14, .5).pose(lueur(110, "#FFB04A", .5), 102, 226, 0, "centre")


def eventail_de_mer():
    """Une gorgone en gaufrette, trempée dans le chocolat, qui luit au bord."""
    s = Scene(); s.pose(prendre("i:algue", haut=190, c1="#2C9A8E"), -78, -6).pose(prendre("i:algue", haut=150, c1="#2C9A8E", miroir=True), 88, -10)
    return luire(s.pose(eventail(450, 37, 7), 0, 30, .3).pied("cailloux", 240, couleur="#3F8E8C"))


def bouquet_de_gaufrettes():
    """Deux cigarettes russes et trois petits éventails, comme un corail."""
    s = Scene(); r = strates(biscuit(masque(70, 440, 22), DORE, 30, .5), ["#F3CB80", "#B97A38"], [.058, .018], .004, 1.0); r = napper(r, CHOCO, .10, .3, 2)
    planter(planter(s, r, -34, 50, 6), taille(r, .80), 52, 44, -13); planter(planter(s, eventail(244, 33, 5, .78, 4), -42, 24, 33), eventail(230, 34, 5, .77, 5), 50, 20, -36)
    return luire(s.pose(eventail(200, 42, 6, .76, 6), 2, 0, .5).pied("cailloux", 230, couleur="#3F8E8C"))


# --- Ambiances --------------------------------------------------------------------------------------------------------
def astre(R, tourne=0, salue=9):
    """La découpe d'une étoile de mer dodue ; salue : le bras qu'elle plie pour dire bonjour."""
    n = 2 * R + 16; g = Image.new("L", (n, n)); d = ImageDraw.Draw(g)
    for i in range(5):
        for t in np.linspace(0, 1, 50): b = math.radians(90 + tourne + i * 72) + (.75 * t * t if i == salue else 0); r = R * (.35 * (1 - t) + .17 * t); x, y = n / 2 + math.cos(b) * t * R * .86, n / 2 - math.sin(b) * t * R * .86; d.ellipse((x - r, y - r, x + r, y + r), fill=255)
    return np.asarray(g) > 128


def sable_glace(R, tourne, salue=9, graine=1):
    """Un sablé en étoile, glacé de turquoise et semé de sucre."""
    im = biscuit(astre(R, tourne, salue), "#FBD98A", R * .30, .8, graine); a = np.pad(ndi.binary_erosion(astre(R, tourne, salue), iterations=round(R * .16)), 4); g = matiere(coussin(ndi.distance_transform_edt(a), R * .16), a, [("#6FE3D0", None)], graine, .03, .5)
    im.alpha_composite(perler(g, SUCRE, 16, graine, 9), ((im.width - g.width) // 2, (im.height - g.height) // 2)); return taille(im, .90, 1)


def etoile_de_beurre():
    """Un sablé en étoile de mer, glacé de turquoise, qui fait coucou."""
    return Scene().pose(sable_glace(130, 6, 4, 3), 0, 0)


def etoiles_de_beurre():
    """La même avec son petit."""
    return Scene().pose(sable_glace(122, -18, 9, 5), -36, 16).pose(sable_glace(78, 14, 1, 7), 100, -8, .45)


def madeleine(h, angle=0, c="#F6C970"): return prendre("i:coquillage", haut=h, c1=c, c2="#B0672A", angle=angle)


def coquilles_de_madeleine():
    """Trois madeleines serrées ; celle du milieu bâille sur une perle en sucre."""
    return Scene().pose(madeleine(236, 22), -122, 24).pose(madeleine(244, -20, "#EDB65A"), 122, 20).pose(prendre("i:perle", haut=262, c1="#FFFBF0", c2="#F0BC66"), 4, -10, .45)


def madeleines_renversees():
    """Une madeleine debout, deux couchées, des miettes et une perle qui a roulé."""
    s = Scene().pose(madeleine(280, 8), -66, 14).pose(taille(madeleine(230, 150, "#EDB65A"), .78, 1), 96, -4, .45); return s.pose(taille(madeleine(150, -64), .85, 1), -128, -14, .4).pose(boule(52, "#FFF7E6"), 12, -20, .35).pose(prendre("i:miettes", large=120, c1=DORE), 176, -24, .2)


# --- Village ----------------------------------------------------------------------------------------------------------
def petit_beurre(l, h):
    """Une porte en biscuit : festons au bord, petits trous au milieu."""
    g = Image.new("L", (l + 20, h + 20)); d = ImageDraw.Draw(g); d.rectangle((10, 10, l + 10, h + 10), fill=255)
    for i in range(7): [d.ellipse((x - l / 12 - 1, y - l / 12 - 1, x + l / 12 + 1, y + l / 12 + 1), fill=255) for x, y in ((10 + l * i / 6, 10), (10 + l * i / 6, h + 10))]
    for i in range(10): [d.ellipse((x - l / 12 - 1, y - l / 12 - 1, x + l / 12 + 1, y + l / 12 + 1), fill=255) for x, y in ((10, 10 + h * i / 9), (l + 10, 10 + h * i / 9))]
    im = biscuit(np.asarray(g) > 128, "#EDBB68", 14, .8); d = ImageDraw.Draw(im); [d.ellipse((x - 3, y - 3, x + 3, y + 3), fill=(120, 68, 28, 255)) for x in np.linspace(38, im.width - 38, 4) for y in np.linspace(44, im.height - 44, 6)]; return im


def abri_scuit():
    """Une grande boîte à biscuits échouée, couvercle de travers : on habite dedans."""
    o = _source("i:conserve"); H, W = o.height, o.width; y, x = np.mgrid[0:H, 0:W]; u = (x / W - .5) * 2; m = _lisse(.66, .74, ((y + 30 * u * u + 9 * np.sin(x / W * 19)) / 48) % 1)
    b = Image.composite(recolorier(o, "#55AFA6", "#C47C44"), recolorier(o, "#F4E5C6", "#C47C44"), Image.fromarray((m * 255).astype(np.uint8))); s = Scene(1000, 1100); s.pose(prendre("i:algue", haut=210, c1="#2C9A8E"), -238, 4); s.pose(taille(b, 1.04, 1.70), 0, 0)
    s.pose(teinter(boule(430, "#2A1810", 0, .20), "#2A1810", 1), 0, 246, 0); s.pose(gaufre(masque(170, 170), 34).rotate(9, expand=True), -10, 262).pose(prendre("i:biscuit", haut=150, c1=DORE, c2="#FFF1D2"), -128, 246).pose(biscuit(masque(62, 190, 31), "#F0C577", 28).rotate(-24, Image.BICUBIC, expand=True), 118, 236)
    c = prendre("i:jeton", c1="#F4E5C6", c2="#C47C44"); c = taille(c, 128 / c.height, 500 / c.width); s.pose(teinter(c, "#8E5229", 1).rotate(9, Image.BICUBIC, expand=True), 4, 330, .4).pose(c.rotate(9, Image.BICUBIC, expand=True), 0, 354, .2).pose(boule(52, "#C47C44", .8, .8), -4, 416, .4)
    for px, py, kx in ((126, 108, .92), (-172, 118, .72)): h = prendre("i:jeton", haut=92, c1="#FFB733", c2="#A9662F"); s.pose(lueur(180, "#FFC861", .5), px, py + 46, 0, "centre").pose(taille(h, 1, kx), px, py, .4); fil(fil(s, [(px, py + 14), (px, py + 78)], "#A9662F", 7), [(px - 32 * kx, py + 46), (px + 32 * kx, py + 46)], "#A9662F", 7)
    s.pose(petit_beurre(112, 158), -28, 14, .5).pose(boule(18, "#A9662F"), 14, 88, .4); return s.pose(prendre("i:algue", haut=150, c1="#2C9A8E", miroir=True), 226, -8).pose(madeleine(66, 12, "#E99A8A"), 168, -14).pose(madeleine(52, -20, "#F0C577"), 122, -20).pose(bulles(120), 212, 430, 0)


def verre(l, h, couleur="#9FE3E0", rond=.52):
    """Une cloche de verre : claire au bord, un long reflet à gauche."""
    y, x = np.mgrid[0:h, 0:l]; y0 = h * rond; demi = l / 2 * np.sqrt(np.clip(1 - np.clip((y0 - y) / y0, 0, 1) ** 2, 1e-4, 1)); u = (x - l / 2) / demi; a = (np.abs(u) < 1) & (y < h - l * .15 * (1 - np.sqrt(np.clip(1 - ((x - l / 2) / (l / 2)) ** 2, 0, 1))) - 1); v = y / h; d = ndi.distance_transform_edt(np.pad(a, 1))[1:-1, 1:-1]
    e = np.exp(-((u + .66) / .07) ** 2) * _lisse(.12, .3, v) * (1 - _lisse(.62, .86, v)) + .6 * np.exp(-((u - .74) / .05) ** 2) * _lisse(.3, .45, v) * (1 - _lisse(.7, .85, v)); k = np.clip(.22 + .60 * np.exp(-d / (l * .035)) + .75 * e, 0, 1) * a; c = rvb(couleur) * (1 - e[..., None]) + 255 * e[..., None]
    return contourner(Image.fromarray(np.dstack([c, k * 255]).clip(0, 255).astype(np.uint8), "RGBA"), 2, "#1F5560", .55)


def cloche_a_plongee():
    """Une cloche à gâteau devenue cloche à plongée : un banc dedans, une corde dessus."""
    s = Scene(); p = prendre("i:jeton", c1="#D9A54A", c2="#A56A2C"); p = taille(p, 130 / p.height, 400 / p.width); s.pose(teinter(p, "#7E4E22", 1), 0, -10).pose(p, 0, 14, .2).pose(prendre("banc", large=210), -4, 62).pose(prendre("i:gateau-part", haut=74, c1="#8A4A2A", c2="#FFF1D2"), 40, 128, .3)
    s.pose(verre(352, 390), 0, 20, 0); fil(s, [(0, 430), (4, 500), (60, 560), (150, 566)], "#CBA46A", 15); s.pose(biscuit(masque(96, 40, 18), "#D9A54A", 16, .3, 1, .5), 0, 396, .3).pose(boule(56, "#E0AE52"), 0, 418, .3); return s.pose(bulles(150), 142, 250, 0)


# --- Récoltes ---------------------------------------------------------------------------------------------------------
def poisson_chat(h=360):
    """Un poisson-chat taillé dans un biscuit langue de chat : oreilles, moustaches, et la langue."""
    s = Scene(620, 620); l = h * .44; o = Image.new("L", (84, 90)); ImageDraw.Draw(o).polygon([(42, 4), (80, 88), (4, 88)], fill=255); o = biscuit(np.asarray(o.filter(ImageFilter.GaussianBlur(4))) > 120, "#D8984A", 20)
    for k in (-1, 1): s.pose(o.rotate(-k * 16, Image.BICUBIC, expand=True), k * l * .30, h - 58); s.pose(prendre("i:nageoire", haut=120, c1="#E8B05A", c2=CUIT, miroir=k < 0), k * l * .62, h * .24)
    s.pose(biscuit(masque(l, h, l * .46), "#F8E0A6", l * .30, 1.0), 0, 0, .3); [fil(s, [(k * l * .16, h * .60 + j), (k * l * .80, h * .60 + j * 2.6)], "#6E421F", 5) for k in (-1, 1) for j in (-9, 9)]
    s.pose(matiere(coussin(ndi.distance_transform_edt(np.pad(masque(44, 74, 21), 5)), 18), np.pad(masque(44, 74, 21), 5), [("#EF7F88", None)], 1, .05, .4), 10, h * .56 - 72, .3); [s.pose(boule(48, "#FFFFFF", .3), k * l * .22, h * .69, .3).pose(boule(25, "#17303A"), k * l * .22 + 5, h * .69 + 8, 0) for k in (-1, 1)]
    return s.pose(boule(28, "#B5563F", .7, .8), 0, h * .57, .3).rendu()


def poisson_langue_de_chat():
    """Deux poissons-chats qui se trempent dans le café, comme de bons biscuits."""
    s = Scene(); s.pose(poisson_chat(300).rotate(15, Image.BICUBIC, expand=True), -98, 40); s.pose(poisson_chat(380).rotate(-7, Image.BICUBIC, expand=True), 52, 26); q = tranche(prendre("i:arete", haut=250, c1="#E2A24E", c2=CUIT), x0=.74); planter(s, q.rotate(90, expand=True), 168, 62, -28, .3); return s.pose(teinter(prendre("fx-eclabousse", large=400), "#7A4E33", 1, .05), 0, -12, .3).pose(bulles(110), 168, 300, 0)


def epi():
    """Un épi d'orge : des grains nacrés en chevrons, de longues barbes."""
    s = Scene(420, 560); g = boule(74, "#FFD978", .9, .58)
    for i in range(6): [fil(s, [(k * 26, 30 + i * 32), (k * (74 - i * 4), 150 + i * 34)], "#F6E2A2", 4) for k in (-1, 1)]
    for i in range(6): [s.pose(g.rotate(k * 54, Image.BICUBIC, expand=True), k * (22 - i), 28 + i * 32, .4, "centre") for k in (-1, 1)]
    return s.pose(g.rotate(90, expand=True), 0, 226, .4, "centre").rendu()


def malt_de_mer():
    """De l'orge qui a le mal de mer : tout penche, tout tangue."""
    s = Scene(); e = epi(); s.pose(prendre("i:algue", haut=120, c1="#2C9A8E"), -20, -12)
    for x, h, p, k, a in ((-70, 190, -44, .86, 14), (62, 170, 74, .84, -36), (-22, 262, 22, 1.0, -7), (30, 170, 40, .94, -22)):
        P = [(x + p * (i / 7) ** 2 + 17 * math.sin(i * 1.05), h * i / 7) for i in range(8)]; fil(s, P, "#8ED096", 18); planter(s, taille(e, k), P[-1][0], P[-1][1] - 14, a)
    return s.pose(bulles(130), -190, 250, 0).pose(prendre("cailloux-fougere", large=170), 4, -18, .3)


def cristal(l, h, couleur=LUEUR):
    """Un prisme de sucre : trois faces, une pointe, des arêtes qui brillent."""
    K = 2; g = Image.new("L", (l * K + 8, h * K + 8)); d = ImageDraw.Draw(g); q = lambda *P: [(4 + x * l * K, 4 + y * h * K) for x, y in P]; A, L, I, J, R = (.44, 0), (.02, .24), (.30, .31), (.76, .28), (.98, .19)
    for f, P in ((112, (A, L, I)), (158, (A, I, J)), (74, (A, J, R)), (92, (L, I, (.30, 1), (.04, .95))), (122, (I, J, (.76, 1), (.30, 1))), (56, (J, R, (.96, .95), (.76, 1)))): d.polygon(q(*P), fill=f)
    [d.line(q(*P), fill=196, width=5) for P in ((A, I, (.30, 1)), (A, J), (L, I, J))]; v = np.asarray(g.resize((g.width // K, g.height // K), Image.LANCZOS)).astype(np.float32); a = v > 24; y = np.linspace(0, 1, v.shape[0])[:, None]
    c = _rampe(rvb(couleur), np.clip(ndi.gaussian_filter(v, .7) / 100 * (.92 + .25 * y) * _grain(*v.shape, l, .09), 0, 2)); return contourner(Image.fromarray(np.dstack([c, ndi.gaussian_filter(a.astype(np.float32), .8) * 246]).clip(0, 255).astype(np.uint8), "RGBA"), 2, "#0F4254", .8)


def sucre_coule():
    """Du quartz de sucre turquoise, qui a coulé jusqu'ici."""
    s = Scene()
    for l, h, x, a, c in ((78, 300, -86, 24, "#4CC9BE"), (84, 320, 92, -22, "#46BFC2"), (112, 430, 2, 3, "#7CEFDC"), (70, 210, -128, 40, "#8FF3E2"), (72, 220, 134, -38, "#5AD6CC"), (76, 190, -44, 12, "#A5F7E8"), (80, 210, 56, -10, "#6BE3D4")): s.pose(cristal(l, h, c).rotate(a, Image.BICUBIC, expand=True), x, -4, .35)
    return luire(s.pose(prendre("i:sucre-cube", haut=86, c1="#DDFBF4"), -8, -22, .35).pose(bulles(120), -150, 268, 0), .6)


def groseillier_a_maquereau():
    """Un buisson de groseilles vertes ; un maquereau s'y cache très mal."""
    s = Scene(); a = strates(prendre("i:arete", haut=230, c1="#A9D6E8"), ["#A9D6E8", "#3E7FA6"], [.10, .045], .02, .5, .7); f = prendre("i:feuille", haut=128, c1="#2F9A7E", c2="#1D6459"); g = prendre("i:baies", haut=128, c1="#BFE06C", c2="#3FAE86")
    s.pose(tranche(a, x0=.70).rotate(38, Image.BICUBIC, expand=True), 172, 250).pose(bouquet(f, 400, 290, 34, 4), 0, -14, .3).pose(tranche(a, x1=.335).rotate(-8, Image.BICUBIC, expand=True), -186, 60, .4)
    for x, y in ((-56, 214), (92, 200), (22, 108), (150, 78), (-34, 0), (78, -6)): s.pose(g, x, y, .4)
    return s.pose(f.rotate(75, Image.BICUBIC, expand=True), -140, -14, .35).pose(bulles(100), -232, 250, 0)


# --- Communs, aux couleurs du fond --------------------------------------------------------------------------------------
def potager(): return changer(changer(prendre("culture"), "vert", "#3CCDB6"), "brun", "#C98D4C")
def muret(): return napper(changer(changer(changer(prendre("mur-pierres"), "gris", "#DDA65E"), "brun", "#DDA65E"), "vert", "#2FA596"), CHOCO, .17, .7, 4)
def haie(): return napper(changer(prendre("haie"), "vert", "#23766F"), "#7FE3D2", .13, .55, 3)


def torche():
    """Le feu ne prend pas sous l'eau : la torche brûle turquoise, sur un pied de laiton."""
    p = np.asarray(changer(prendre("torche"), "gris", "#A9743A")).astype(np.float32).copy(); t, st, M = _tsv(p[..., :3]); w = (_lisse(.45, .62, st) * _lisse(95, 150, M) * (np.arange(p.shape[0]) < p.shape[0] * .42)[:, None])[..., None]
    p[..., :3] = p[..., :3] * (1 - w) + _rampe(rvb(LUEUR), np.clip(p[..., :3] @ np.array([.3, .59, .11]) / 118, 0, 2)) * w; return Image.fromarray(p.clip(0, 255).astype(np.uint8), "RGBA")


def fosse():
    """Un trou sans fond bordé de madeleines ; des bulles remontent."""
    s = Scene(); n = 15; tour = [(math.cos(i * 6.283 / n) * 172, 78 + math.sin(i * 6.283 / n) * 72, i) for i in range(n)]; m = lambda x, i: taille(madeleine(92, -x * .30, (DORE, "#DE9F48", "#F0C06E")[i % 3]), .86, 1)
    [s.pose(m(x, i), x, y - 24, .3) for x, y, i in sorted(tour, key=lambda q: -q[1]) if y >= 78]; s.pose(strates(teinter(boule(318, "#7A4A2A", 0, .42), "#7A4A2A", 1), ["#8A5530", "#5C3524"], [.09, .05], .01), 0, 78, 0, "centre").pose(teinter(boule(290, "#04121C", 0, .34), "#04121C", 1), 0, 58, 0, "centre").pose(lueur(150, LUEUR, .30), 0, 52, 0, "centre")
    [s.pose(m(x, i), x, y - 40, .4) for x, y, i in sorted(tour, key=lambda q: -q[1]) if y < 78]; return s.pose(bulles(230), 10, 96, 0).pose(bulles(120), -40, 290, 0)


RECETTES = {
    "abyscuits-moule-a-gaufres": moule_a_gaufres, "abyscuits-coulant-au-chocolat": coulant_au_chocolat, "abyscuits-eventail-de-mer": eventail_de_mer, "abyscuits-etoile-de-beurre": etoile_de_beurre, "abyscuits-coquilles-de-madeleine": coquilles_de_madeleine,
    "abyscuits-abri-scuit": abri_scuit, "abyscuits-cloche-a-plongee": cloche_a_plongee, "poisson-langue-de-chat": poisson_langue_de_chat, "malt-de-mer": malt_de_mer, "sucre-coule": sucre_coule, "groseillier-a-maquereau": groseillier_a_maquereau,
    "abyscuits-moule-a-gaufres~2": moules_en_bande, "abyscuits-moule-a-gaufres~3": moule_pincee, "abyscuits-coulant-au-chocolat~2": coulants_empiles, "abyscuits-coulant-au-chocolat~3": cheminees_jumelles, "abyscuits-eventail-de-mer~2": bouquet_de_gaufrettes,
    "abyscuits-etoile-de-beurre~2": etoiles_de_beurre, "abyscuits-coquilles-de-madeleine~2": madeleines_renversees,
    "abyscuits--culture": potager, "abyscuits--mur-pierres": muret, "abyscuits--haie": haie, "abyscuits--torche": torche, "secret-abyscuits-fosse": fosse
}
