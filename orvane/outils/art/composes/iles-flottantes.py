"""Les Îles Flottantes : meringue ivoire, crème anglaise et caramel ambré, avec des ombres lavande."""
from composer import *
from composer import _source, _rampe, _lisse, _grain

IVOIRE, CREME, CARAMEL, AMBRE, PISTACHE, LAVANDE, DORE, CUIT = "#FFF6E4", "#F5D67E", "#B85C16", "#EDA032", "#86B04C", "#B3A3CC", "#E3A650", "#9A5320"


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


def biscuit(a, couleur=DORE, rayon=26, cuit=.7, graine=1, brille=0.0, bord=CUIT):
    """Un biscuit de la forme du masque a : bombé, grenu, plus cuit au bord."""
    a = np.pad(a, 6); d = ndi.distance_transform_edt(a); return matiere(coussin(d, rayon), a, [(couleur, None), (bord, np.exp(-d / (rayon * .42)) * cuit)], graine, .12, brille)


def gaufrette(a, pas=26, couleur=DORE):
    """Une gaufrette fine, quadrillée."""
    a = np.pad(a, 6); d = ndi.distance_transform_edt(a); H, W = a.shape; y, x = np.mgrid[0:H, 0:W]; u, v = (np.abs((q / pas + .5) % 1 - .5) * 2 for q in (x - W / 2, y - H / 2)); f = (1 - _lisse(.55, .82, np.maximum(u, v))) * _lisse(4, 10, d)
    return matiere(coussin(d, 12) - f * pas * .2, a, [(couleur, None), ("#B8752C", f * .7), (CUIT, np.exp(-d / 6) * .7)], 1, .09, .2)


def deformer(im, ou, rogne=True):
    """Tord une image : ou(x, y, L, H) dit où aller chercher chaque pixel."""
    q = np.asarray(im).astype(np.float32).copy(); H, W = q.shape[:2]; y, x = np.mgrid[0:H, 0:W].astype(np.float32); X, Y = ou(x, y, W, H); q[..., :3] *= q[..., 3:] / 255
    o = np.stack([ndi.map_coordinates(q[..., k], [Y, X], order=1) for k in range(4)], -1); o[..., :3] /= np.maximum(o[..., 3:] / 255, 1e-3); o = Image.fromarray(o.clip(0, 255).astype(np.uint8), "RGBA"); return o.crop(o.getbbox()) if rogne else o


def nuancer(im, *paliers):
    """Assombrit ou éclaire de haut en bas : nuancer(im, (0, .6), (.5, 1.1), (1, .8))."""
    p = np.asarray(im).astype(np.float32).copy(); p[..., :3] *= np.interp(np.linspace(0, 1, p.shape[0]), *zip(*paliers))[:, None, None]; return Image.fromarray(p.clip(0, 255).astype(np.uint8), "RGBA")


def voile(im, k): im = im.copy(); im.putalpha(im.getchannel("A").point(lambda v: int(v * k))); return im
def aplatir(im, l, h): return taille(im, h / im.height, l / im.width)
def baiser(h, c=IVOIRE, angle=0): return prendre("i:meringue", haut=h, c1=c, angle=angle)
def vapeur(h): return voile(teinter(prendre("fx-fumee", haut=h), "#FFFFFF", 1, .5), .8)
def plume(c1, c2, **k): return changer(prendre("i:plume", c1=c1, c2=c2, **k), "violet", c2)
SUCRE = boule(12, "#FFFFFF", .9)


def planter(s, im, x, y, angle=0, ombre=.35):
    """Pose une image penchée, son pied restant en (x, y)."""
    a = math.radians(angle); return s.pose(im.rotate(angle, Image.BICUBIC, expand=True), x - im.height / 2 * math.sin(a), y + im.height / 2 * math.cos(a), ombre, "centre")


def perler(im, piece, n, graine=1, marge=12, k=(.7, 1.2)):
    """Sème du sucre sur l'image, sans jamais déborder."""
    r = random.Random(graine); ys, xs = np.where(ndi.distance_transform_edt(np.asarray(im)[..., 3] > 200) > marge); o = im.copy()
    for i in r.sample(range(len(xs)), n): q = taille(piece, r.uniform(*k)); o.alpha_composite(q, (max(0, int(xs[i] - q.width / 2)), max(0, int(ys[i] - q.height / 2))))
    return o


# --- Le cocottier -----------------------------------------------------------------------------------------------------
@functools.lru_cache(None)
def palme(long, couleur=PISTACHE, bout="#CFE388", chute=.48):
    """Une palme qui retombe : une plume pistache, courbée. Son attache est au milieu d'un carré, pour la faire tourner."""
    f = taille(plume(couleur, bout, angle=-49, large=long), 1.25, 1); m = round(long * 1.4); o = Image.new("RGBA", (2 * m, 2 * m)); o.paste(f, (m, m - f.height // 2))
    return deformer(o, lambda x, y, W, H: (x, y - chute * long * np.clip((x - m) / long, 0, 1) ** 1.9), False)


def couronne(s, x, y, long, palmes, **c):
    """Des palmes autour de (x, y) : (côté, angle, longueur), du fond vers nous."""
    for cote, angle, k in palmes:
        p = palme(round(long * k), **c); r = (p if cote > 0 else p.transpose(Image.FLIP_LEFT_RIGHT)).rotate(angle * cote, Image.BICUBIC); b = r.getbbox(); s.pose(r.crop(b), x + (b[0] + b[2] - r.width) / 2, y - (b[1] + b[3] - r.height) / 2, .32, "centre")
    return s


def stipe(s, a, b, c, l0, l1, n):
    """Un tronc de galettes empilées le long d'une courbe a, b, c : deux de gaufrette, une de crème."""
    for i in range(n):
        t = i / (n - 1); x, y = ((1 - t) ** 2 * a[k] + 2 * t * (1 - t) * b[k] + t * t * c[k] for k in (0, 1)); l = l0 + (l1 - l0) * t ** .7; s.pose(aplatir(prendre("i:galette", c1="#FFEFC9" if i % 3 == 2 else "#D6924A"), l, l * .54), x, y, .3)
    return s


@functools.lru_cache(None)
def cocotte(l, couleur, bord="#4A3A3E", bouton="#F0C25A", leve=0, penche=0):
    """Une cocotte en fonte : un casque de chef à l'envers, une cloche aplatie pour couvercle."""
    p = prendre("o:casque-avant", c1=couleur, c2=bord).transpose(Image.FLIP_TOP_BOTTOM).rotate(-7, Image.BICUBIC, expand=True); p = p.crop(p.getbbox()); p = nuancer(taille(p, l / p.width), (0, 1.12), (.5, 1.05), (1, .72)); c = prendre("o:cloche-avant", c1=couleur, c2=bouton, angle=12)
    s = Scene(l * 3, l * 4); s.pose(p, 0, 0); return s.pose(aplatir(c, l * .82, l * .40).rotate(penche, Image.BICUBIC, expand=True), -l * .02 + penche * .5, p.height * .80 + leve, .4).rendu()


def pendre(s, x, y, pots):
    """Des cocottes au bout de leur ficelle : (écart, longueur, largeur, couleur)."""
    for dx, long, l, c in pots: p = cocotte(l, c); fil(s, [(x + dx * .35, y), (x + dx, y - long)], "#C99A5B", 7); s.pose(p, x + dx, y - long - p.height + 8, .4)
    return s


def cocottier():
    """Un cocotier penché en gaufrette, où pendent des cocottes en fonte."""
    s = Scene(1100, 1100); stipe(s, (-40, 0), (-80, 190), (56, 345), 112, 74, 15)
    couronne(s, 54, 366, 300, ((1, 74, .74), (-1, 70, .76), (1, 44, .92), (-1, 40, .94), (1, 14, 1), (-1, 12, 1))); pendre(s, 54, 366, ((-92, 66, 112, "#D9482B"), (84, 78, 106, "#EE9A2B"), (-4, 104, 122, "#C8372E"))); return couronne(s, 54, 372, 300, ((1, -18, .60), (-1, -20, .58))).pose(baiser(84), 40, -14, .3).pose(baiser(66, "#FBE3A6"), -112, -20, .3)


def cocottiers_jumeaux():
    """Deux cocottiers du même pied, qui se tournent le dos ; une cocotte est tombée et fume."""
    s = Scene(1200, 1100); stipe(s, (-22, 4), (-44, 120), (-112, 206), 92, 62, 10); couronne(s, -114, 222, 176, ((1, 72, .78), (-1, 66, .8), (1, 34, .94), (-1, 32, 1), (-1, 4, .96))); pendre(s, -114, 222, ((-50, 44, 84, "#EE9A2B"), (24, 54, 82, "#D9482B")))
    stipe(s, (24, -6), (22, 200), (88, 342), 104, 68, 15); couronne(s, 90, 362, 240, ((1, 76, .76), (-1, 74, .76), (1, 46, .94), (-1, 42, .92), (1, 14, 1), (-1, 10, .92))); pendre(s, 90, 362, ((-54, 72, 104, "#C8372E"), (70, 62, 98, "#D9482B"))); couronne(s, 90, 366, 240, ((1, -20, .56), (-1, -18, .54)))
    return s.pose(baiser(70, "#FBE3A6"), -90, -18, .3).pose(vapeur(84), 102, 64, 0).pose(cocotte(100, "#EE9A2B", leve=16, penche=-14), 98, -22, .4)


# --- Le rocher coco ---------------------------------------------------------------------------------------------------
def coco(l, h, n=1500, graine=1, arete=.28):
    """Un rocher en noix de coco râpée : deux faces, des centaines de copeaux, la pointe bien dorée."""
    K = 2; W, H = l + 60, h + 50; r = random.Random(graine); im = Image.new("RGBA", (W * K, H * K)); d = ImageDraw.Draw(im); demi = lambda v: l / 2 * (.05 + .95 * v ** .92) * (1 + .05 * math.sin(v * 13 + graine * 2)); q = lambda c: tuple(int(max(0, min(255, k))) for k in c) + (255,)
    d.polygon([((W / 2 + e * demi(v)) * K, (25 + v * h) * K) for e, vs in ((-1, np.linspace(0, 1, 30)), (1, np.linspace(1, 0, 30))) for v in vs], fill=(150, 106, 72, 255)); pts = [(r.uniform(-1, 1), r.random() ** .58) for _ in range(n)]
    for u, v in sorted(pts, key=lambda p: p[1] - .16 * (1 - p[0] ** 2)):
        x, y = W / 2 + u * demi(v), 25 + v * h; a = math.pi / 2 - u * .6 + r.uniform(-1, 1); L = r.uniform(10, 20); X, Y = math.cos(a) * L / 2, math.sin(a) * L / 2; g = min(1, max(0, 1.12 - v * 1.7 + r.uniform(-.22, .22)) + (r.random() < .14) * .7 + .4 * math.exp(-((u - arete) / .07) ** 2)); o = .42 * _lisse(arete - .04, arete + .10, u)
        c = (rvb(IVOIRE) * (1 - g) + rvb("#D27F2A") * g) * (1 - o) + rvb("#8E6F88") * o; c = c * r.uniform(.90, 1.06); t = lambda dx, dy: [((x - X + dx) * K, (y - Y + dy) * K), ((x + X + dx) * K, (y + Y + dy) * K)]
        d.line(t(1.3, 2.2), fill=q(c * .50), width=K * 7); d.line(t(0, 0), fill=q(c), width=K * 5 + 1); d.line(t(-1, -1.1), fill=q(c + (255 - c) * .55), width=K * 2 - 1)
    return contourner(im.resize((W, H), Image.LANCZOS), 2, "#4A3324", .85)


def rocher_coco():
    """Une pyramide de coco râpée, conquise par un petit drapeau en gaufrette."""
    s = Scene(); s.pose(coco(410, 310, 1700, 3), 0, -26); fil(s, [(0, 284), (6, 400)], "#A8682E", 9); g = Image.new("L", (112, 74)); ImageDraw.Draw(g).polygon([(2, 2), (108, 34), (2, 70)], fill=255); return s.pose(gaufrette(np.asarray(g) > 128, 22, "#F0B04C"), 64, 326, .3)


def rochers_coco():
    """Une famille de rochers coco : le grand, le moyen, et celui qu'on a déjà croqué."""
    s = Scene(); s.pose(coco(220, 230, 760, 5), -92, 12); s.pose(coco(286, 330, 1400, 8), 34, -14, .4); return s.pose(coco(170, 140, 520, 11), -66, -30, .45)


# --- La cage dorée ----------------------------------------------------------------------------------------------------
def fils(chemins, couleur, epais, brille=.9):
    """Des fils de caramel tirés d'un coup, dans le repère de la scène : à poser en (0, -34)."""
    K, L, H = 2, 560, 640; m = Image.new("L", (L * K, H * K)); d = ImageDraw.Draw(m)
    for c in chemins: d.line([((L / 2 + x) * K, (H - 30 - y) * K) for x, y in c], fill=255, width=round(epais * K), joint="curve")
    a = np.asarray(m.resize((L, H), Image.LANCZOS)) > 110; return matiere(coussin(ndi.distance_transform_edt(a), epais * .55), a, [(couleur, None)], 1, .04, brille)


def cage(X, z0, Z, n, vrille=0.0, bulbe=0.0, graine=1):
    """Une cage de fils de caramel : barreaux du fond, lumière prise dedans, cercles, barreaux de devant, fils fous."""
    ray = lambda z: X * (1 + bulbe * math.sin(min(1, z / z0) * math.pi)) * (1 if z < z0 else math.sqrt(max(0, 1 - ((z - z0) / (Z - z0)) ** 2))); P = lambda t, z: (ray(z) * math.sin(t), z + X * .27 * (1 - ray(z) / X * math.cos(t)) + 6)
    barre = lambda t: [P(t + vrille * z / Z, z) for z in np.linspace(0, Z, 40)]; rond = lambda z: [P(t, z) for t in np.linspace(0, 6.29, 60)]; T = [2 * math.pi * (i + .5) / n for i in range(n)]; r = random.Random(graine); s = Scene()
    s.pose(aplatir(prendre("i:jeton", c1="#F0A93C", c2=CARAMEL), X * 2.24, X * .72), 0, -14); s.pose(fils([barre(t) for t in T if math.cos(t + vrille / 2) < -.05], "#A85A18", 9), 0, -34, 0).pose(lueur(int(X * 2.1), "#FFD56A", .75), 0, z0 * .9, 0, "centre")
    fous = [[P(t0 + d * k / 24, z1 + (z2 - z1) * k / 24) for k in range(25)] for t0, d, z1, z2 in ((r.uniform(-1.5, 1.5), r.choice((-1, 1)) * r.uniform(1.2, 2.4), r.uniform(0, Z * .4), r.uniform(Z * .5, Z * .95)) for _ in range(9))]
    s.pose(fils(fous, "#F7BE55", 5), 0, -34, .2).pose(fils([rond(z0 * .52), rond(z0 * 1.12)], "#D9831F", 9), 0, -34, .25); s.pose(fils([barre(t) for t in T if math.cos(t + vrille / 2) >= -.05] + [rond(2)], AMBRE, 12), 0, -34, .3)
    for i, t in enumerate(np.linspace(-1.45, 1.45, 9)): x, y = P(t, 0); s.pose(aplatir(boule(40, "#D9831F"), 26 + i * 5 % 9, 26 + i * 13 % 22), x, y - 26, .2)
    y = Z + X * .27 + 4; return s.pose(boule(38, AMBRE), 0, y - 14, .2).pose(fils([[(math.cos(t) * 20, y + 40 + math.sin(t) * 22) for t in np.linspace(0, 6.4, 40)]], AMBRE, 9), 0, -34, .2)


def cage_doree():
    """Une cage à oiseau en fils de caramel, la porte ouverte, de la lumière plein dedans."""
    s = cage(158, 170, 330, 14, graine=4); porte = [(-46, 14), (-46, 92), (-40, 122), (-22, 142), (0, 148), (22, 142), (40, 122), (46, 92), (46, 14)]; s.pose(teinter(rogner(boule(120, "#6E3A10", 0, 1.35), "rectangle", 0, 0, 1, .86), "#5A2C0C", 1), 0, 8, 0)
    return s.pose(fils([porte], AMBRE, 13), 0, -34, .3).pose(fils([[(46, 14), (92, 2), (92, 86), (84, 118), (64, 138), (46, 142)], [(69, 8), (69, 134)], [(46, 76), (92, 70)]], AMBRE, 10), 0, -34, .3)


def cage_vrillee():
    """Une cage en bulbe dont les barreaux tournent : le confiseur s'est amusé."""
    s = cage(118, 190, 400, 12, 1.5, .34, 9); return s.pose(plume("#FFFFFF", "#F3B7A8", haut=120, angle=20), 98, -28, .3)


# --- Ambiances --------------------------------------------------------------------------------------------------------
def bouee(D, depart=18, mordu=((52, .21),), graine=1):
    """Un beignet gréé en bouée : croûte dorée, quatre bandes de glaçage, une corde, une bouchée en moins."""
    n = D + 24; y, x = np.mgrid[0:n, 0:n] - n / 2.0; r = np.hypot(x, y); R, w = D * .33, D * .165; a = np.abs(r - R) < w
    for t, k in mordu: [a := a & (np.hypot(x - math.cos(math.radians(t + e)) * D * .50, y + math.sin(math.radians(t + e)) * D * .50) > D * k * .5) for e in (-13, 0, 13)]
    d = ndi.distance_transform_edt(a); q = np.abs((np.degrees(np.arctan2(-y, x)) - depart) / 90 % 1 - .5) + .012 * np.sin(r * .3); g = 1 - _lisse(.17, .20, q)
    im = matiere(coussin(d, w * .98) + g * 5, a, [("#E09A3E", None), ("#FBDFA2", np.exp(-((r - R - w * .80) / (w * .13)) ** 2) * .85), ("#FFFDF6", g)], graine, .09, .25); im = perler(im, SUCRE, 34, graine, 6, (.4, .8)); s = Scene(n + 90, n + 130); s.pose(im, 0, 60, 0, "centre")
    s = Scene(n + 90, n + 90); s.oy = s.im.height // 2; s.pose(im, 0, 0, 0, "centre")
    for i in range(4): fil(s, [(math.cos(t) * k * D, math.sin(t) * k * D) for t, k in ((math.radians(depart + 45 + i * 90 + 90 * j / 10), .488 + .05 * math.sin(j / 10 * math.pi)) for j in range(11))], "#C8553A", 11)
    return s.im.crop(s.im.getbbox())


def beignet_de_sauvetage():
    """Une bouée en beignet, un peu croquée par celui qu'elle a sauvé."""
    return Scene().pose(taille(bouee(360), .74, 1).rotate(-9, Image.BICUBIC, expand=True), 0, -10)


def beignets_de_sauvetage():
    """Deux bouées empilées de travers : il y en aura pour tout le monde."""
    s = Scene(); s.pose(taille(bouee(330, 40, (), 2), .62, 1), -6, -10); return s.pose(taille(bouee(300, 10, ((140, .22),), 3), .66, 1).rotate(14, Image.BICUBIC, expand=True), 20, 62, .5)


def rescape():
    """Un baiser en meringue, sauvé des eaux, assis dans sa bouée."""
    s = Scene(); s.pose(flaque(470, CREME, 190), 0, -14); b = taille(bouee(340, 62, (), 4), .60, 1); s.pose(b, 0, 14, .4); s.pose(baiser(230, IVOIRE), 0, 96, .5); return s.pose(rogner(b, "rectangle", 0, .56, 1, 1), 0, 14, .25).pose(boule(20, "#3A2A20"), -28, 176, 0).pose(boule(20, "#3A2A20"), 30, 176, 0)


def aile(long, c1="#FFFFFF", c2="#DDE6F8"):
    """Une petite aile de trois plumes, ouverte vers la droite."""
    s = Scene(500, 500)
    for phi, k in ((68, .8), (40, 1), (10, .86)): f = plume(c1, c2, haut=long * k * .80, angle=phi - 49); a = math.radians(phi); s.pose(f, math.cos(a) * long * k * .5, 150 + math.sin(a) * long * k * .5, .25, "centre")
    return s.rendu()


def baisers_envoles():
    """Deux baisers joue contre joue, chacun son aile : prêts à partir."""
    s = Scene(); a = aile(196); s.pose(a, 180, 84).pose(a.transpose(Image.FLIP_LEFT_RIGHT), -180, 84); return s.pose(baiser(270, "#FBD98C", -9), -76, -6).pose(baiser(262, "#F9BDB0", 11), 78, -10, .4).pose(prendre("i:coeur", haut=74, c1="#E2503C"), 2, 262, .2)


def baisers_en_bande():
    """Quatre baisers serrés pour la photo, du plus grand au plus petit."""
    return Scene().pose(baiser(270, IVOIRE), -8, 26).pose(baiser(216, "#F9BDB0", 6), -128, 8, .4).pose(baiser(200, "#FBD98C", -7), 118, 4, .4).pose(baiser(142, "#D9CCF0"), 18, -22, .45)


def baiser_volant():
    """Un baiser qui décolle pour de bon ; deux autres, au sol, n'osent pas encore."""
    s = Scene(); s.pose(baiser(150, "#FBD98C", 5), -108, -4).pose(baiser(124, IVOIRE, -6), 112, -10); a = aile(150); return s.pose(a, 106, 210, 0).pose(a.transpose(Image.FLIP_LEFT_RIGHT), -106, 210, 0).pose(baiser(200, "#F9BDB0"), 0, 150, .35)


# --- Village ----------------------------------------------------------------------------------------------------------
def noisette(l, h):
    """Une coque de noisette vernie, rayée, posée sur sa base pâle."""
    y, x = np.mgrid[0:h, 0:l]; u = (x - l / 2) / (l / 2); v = y / h; t = np.clip((v - .30) / .70, -1, 1); demi = np.where(v < .30, np.clip(1 - ((.30 - v) / .30) ** 2, 0, 1) ** .5, np.clip(1 - np.abs(t) ** 2.5, 0, 1) ** .56); a = np.pad(np.abs(u) < demi, 6)
    k = np.clip(u / np.maximum(demi, .02), -1, 1); raie = np.pad(np.exp(-(np.sin(np.arcsin(k) * 8 + .5) / .30) ** 2) * (.45 + .4 * np.sin(v * 5)), 6); base = np.pad(_lisse(.80, .86, v + .02 * np.sin(x / l * 40)), 6); z = np.pad(np.sqrt(np.clip(1 - (u / 1.02) ** 2 - ((v - .55) / .62) ** 2, .02, 1)) * l * .42, 6)
    return matiere(z, a, [("#B4682C", None), ("#6E3412", raie * .95), ("#E7C592", base)], 3, .10, .5)


def chaume(l, h, c="#F3BE4C"): return aplatir(teinter(prendre("touffe-herbe").transpose(Image.FLIP_TOP_BOTTOM), c, .92, .08), l, h)


def case_noisette():
    """Une hutte ronde dans une noisette, coiffée de sucre filé ; la porte s'ouvre au casse-noisette."""
    s = Scene(1000, 1100); s.pose(noisette(470, 400), 0, -8)
    for l, h, y in ((500, 170, 286), (410, 164, 342), (300, 156, 398), (186, 150, 450)): s.pose(chaume(l, h), 0, y, .45)
    s.pose(boule(44, AMBRE), 0, 578, .3); s.pose(biscuit(masque(160, 184, 76), "#7A3F18", 30, .9, 2), -40, 14, .5).pose(gaufrette(masque(124, 150, 60), 24, "#F2C270"), -40, 26, .3); fil(fil(s, [(-46, 146), (-66, 66)], "#EDEBF2", 11), [(-36, 146), (-14, 66)], "#EDEBF2", 11); s.pose(boule(26, "#EDEBF2"), -41, 132, .3)
    s.pose(lueur(170, "#FFD25E", .6), 122, 152, 0, "centre").pose(prendre("i:jeton", haut=78, c1="#FFC23E", c2="#6E3412"), 122, 114, .3); [s.pose(gaufrette(masque(34, 82, 5), 17, "#F2C270"), 122 + k * 56, 110, .4) for k in (-1, 1)]
    return s.pose(baiser(86), 176, -20, .3).pose(baiser(62, "#F9BDB0"), -176, -18, .3)


def croquembouche_d_incendie():
    """Une borne d'incendie en petits choux collés au caramel, chapeau rouge et bouchons de laiton."""
    s = Scene(); r = "#D23A28"; s.pose(aplatir(prendre("i:jeton", c1="#E0503A", c2=r), 400, 120), 0, -16); b = recolorier(sans(_source("i:boulon"), "rouge"), None, "#E9B443"); p = Scene()
    for y, xs, d in ((0, (-116, -40, 40, 116), 132), (78, (-82, 0, 82), 128), (152, (-44, 44), 122), (218, (0,), 116)): [p.pose(prendre("i:chou", haut=d, c1=("#E8AC55", "#F0BD6C", "#DD9C44")[(i + y) % 3], angle=(i * 47 + y) % 60 - 30), x, y - (8 if abs(x) < 60 else 0), .4) for i, x in enumerate(xs)]
    s.pose(napper(p.rendu(), "#D9781E", .10, 1.0, 5, gouttes=9), 0, 24, .4); [s.pose(taille(b, 100 / b.height), k * 146, 120, .4).pose(boule(34, r), k * 146, 152, .3) for k in (-1, 1)]
    c = prendre("o:cloche-avant", c1=r, c2="#F0C25A", angle=12); s.pose(aplatir(c, 170, 124), 0, 318, .5); fil(s, [(146, 150), (176, 60), (120, 26), (60, 60)], "#E9B443", 9); return s


# --- Récoltes ---------------------------------------------------------------------------------------------------------
def poisson_lune_de_miel():
    """Un poisson-lune en miel, les yeux mi-clos : il est en voyage de noces."""
    s = Scene(); D = 300; n = prendre("i:nageoire", haut=170, c1="#E8921E", c2="#B3590F"); s.pose(n.rotate(38, Image.BICUBIC, expand=True), 34, 352).pose(n.transpose(Image.FLIP_LEFT_RIGHT).rotate(28, Image.BICUBIC, expand=True), 164, 150); y, x = np.mgrid[0:D, 0:D]; r = np.hypot(x - D / 2, y - D / 2) / (D / 2); a = np.pad(r < .99, 6)
    lig = y // 34; u = (x / 40 + .5 * (lig % 2)) % 1 - .5; v = (y % 34) / 34; e = np.pad(np.exp(-((np.hypot(u * 1.15, v) - .62) / .07) ** 2) * _lisse(.0, .2, x / D - .38) * (r < .94), 6); z = np.pad(np.sqrt(np.clip(1 - r * r, 0, 1)) * D * .36, 6)
    s.pose(napper(matiere(z, a, [("#F4A828", None), ("#B9610E", e * .7)], 2, .05, .7), "#FFC64A", .10, .9, 6, gouttes=7), 0, 90, .4); s.pose(boule(80, "#FFFFFF", .2), -66, 238, .3).pose(boule(40, "#3A2114"), -74, 244, 0).pose(rogner(boule(88, "#E8921E", .4), "rectangle", 0, 0, 1, .50), -66, 234, 0)
    fil(s, [(-128, 206), (-108, 188), (-78, 188)], "#8A3F0C", 8); s.pose(boule(46, "#F58E6A", .2, .7), -46, 196, 0); return s.pose(prendre("i:coeur", haut=88, c1="#E2503C", angle=-12), -160, 352, 0).pose(teinter(prendre("fx-eclabousse", large=400), "#F3D486", 1, .15), 0, -8, .3)


def pic_de_glycemie():
    """Un petit sommet de sucre, tout en arêtes, le caramel aux cimes et les cubes éboulés."""
    s = Scene(); p = prendre("fx-pic", haut=430); p = napper(regler(teinter(p, "#AFC4EE", 1, .26), 1.05, 1.25), "#EE9A2E", .11, .7, 4); s.pose(p, 0, -10); c = lambda h, a=0: prendre("i:sucre-cube", haut=h, c1="#F6F8FF", angle=a); s.pose(c(120), -118, -14, .3).pose(tranche(c(120), .22, 0, .78, .5), 122, -20, .3).pose(tranche(c(96), .22, 0, .78, .5), 56, -30, .3)
    return s.pose(voile(teinter(prendre("fx-impact", haut=110), "#FFF6D8", .6, .4), .95), 34, 372, 0, "centre").pose(voile(teinter(prendre("fx-impact", haut=64), "#FFF6D8", .6, .4), .95), -78, 214, 0, "centre")


def noix_de_cocotte():
    """Une pousse de palmier et trois noix de coco à couvercle : ça mijote."""
    s = Scene(); couronne(s, 0, 150, 210, ((1, 72, .9), (-1, 70, .9), (1, 36, 1), (-1, 34, 1), (1, 6, .96), (-1, 4, .96))); s.pose(vapeur(110), 6, 214, 0); n = lambda l, **k: cocotte(l, "#8C5A34", "#F2E2C2", "#F0C25A", **k)
    return s.pose(n(168), -98, -4, .45).pose(n(168), 104, -8, .45).pose(n(190, leve=26, penche=12), 0, 52 - 72, .5)


def vanillier_sous_le_vent():
    """Une liane de vanille sur son piquet : les gousses filent au vent, la fleur tient bon."""
    s = Scene(); f = lambda h, a: prendre("i:feuille", haut=h, c1="#8DBB4E", c2="#557F30", angle=a); planter(s, biscuit(masque(46, 420, 14), "#B87F48", 22, .6, 4), -84, -8, -4)
    for x, y, h, a in ((-20, 300, 130, -62), (-26, 120, 120, -66), (-128, 210, 110, 44)): s.pose(f(h, a), x, y, .35)
    for y, l, m in ((372, 236, 44), (300, 270, 58), (232, 250, 40), (164, 214, 50)): fil(s, [(-70, y), (-70 + l * .30, y + 20), (-70 + l * .62, y - m * .3), (-70 + l * .86, y - m), (-70 + l, y - m * .7)], "#6B351A", 25)
    fil(s, [(-84 + 34 * math.sin(i * 1.05) + i * 2.6, 4 + i * 39) for i in range(11)], "#7DA544", 17); s.pose(f(112, 30), -112, 338, .35).pose(f(96, -40), -34, 22, .35); return s.pose(prendre("i:fleur", haut=168, c1="#FFF0C4", c2="#F0A92E"), -96, 262, .45)


# --- Communs et signes de secret ----------------------------------------------------------------------------------------
def torche(): return teinter(changer(prendre("torche"), "gris", "#C9822F"), "#D9892B", .22)


def colimacon(R, couleur, gros=.30):
    """Une queue de caméléon enroulée sur elle-même, attachée en bas à gauche."""
    n = int(R * 2.8); g = Image.new("L", (n, n)); d = ImageDraw.Draw(g)
    for t in np.linspace(0, 1, 260): a = math.radians(-125 + 640 * t); q = R * (1 - .80 * t); e = R * gros * (1 - .62 * t); x, y = n / 2 + math.cos(a) * q, n / 2 - math.sin(a) * q; d.ellipse((x - e, y - e, x + e, y + e), fill=255)
    a = np.asarray(g) > 128; im = matiere(coussin(ndi.distance_transform_edt(a), R * gros * .9), a, [(couleur, None)], 3, .10, .5); return im.crop(im.getbbox())


def rocher_endormi():
    """Un rocher coco avec une queue en colimaçon, deux paupières et des griffes : le Caramel-éon fait la sieste."""
    s = Scene(); s.pose(colimacon(92, "#D07A24"), 164, 6); s.pose(coco(370, 370, 1800, 14), -34, -26, .4)
    for x in (-104, -16): s.pose(boule(70, "#E3A256", .35, .86), x, 104, .45); fil(s, [(x - 32, 136), (x - 18, 124), (x, 119), (x + 18, 124), (x + 32, 136)], "#5A2A0C", 8)
    [s.pose(prendre("i:griffe", haut=44, c1="#D9831F"), x, -30, .3) for x in (-130, 20)]; return s


def bouteille_a_la_creme():
    """Une bouteille de crème échouée dans sa flaque, un papier roulé dedans."""
    s = Scene(); b = prendre("i:lait-bouteille", haut=330, c1="#FFF3D6", c2="#B85C16"); p = prendre("i:parchemin", haut=120, c1="#F7E6BC", c2="#D23A28", angle=42)
    t = Scene(500, 600); t.pose(b, 0, 0).pose(p, 0, 58, .3); return s.pose(t.rendu().rotate(34, Image.BICUBIC, expand=True), -14, 4, .4).pose(flaque(400, CREME, 104, 5), 0, -34, .35).pose(baiser(80), 150, 20, .3).pose(baiser(56, "#FBE3A6"), -168, 0, .3)


RECETTES = {
    "iles-flottantes-cocottier": cocottier, "iles-flottantes-rocher-coco": rocher_coco, "iles-flottantes-cage-doree": cage_doree, "iles-flottantes-beignet-de-sauvetage": beignet_de_sauvetage, "iles-flottantes-baisers-envoles": baisers_envoles,
    "iles-flottantes-case-noisette": case_noisette, "iles-flottantes-croquembouche-d-incendie": croquembouche_d_incendie, "poisson-lune-de-miel": poisson_lune_de_miel, "pic-de-glycemie": pic_de_glycemie, "noix-de-cocotte": noix_de_cocotte, "vanillier-sous-le-vent": vanillier_sous_le_vent,
    "iles-flottantes-cocottier~2": cocottiers_jumeaux, "iles-flottantes-rocher-coco~2": rochers_coco, "iles-flottantes-cage-doree~2": cage_vrillee, "iles-flottantes-beignet-de-sauvetage~2": beignets_de_sauvetage, "iles-flottantes-beignet-de-sauvetage~3": rescape,
    "iles-flottantes-baisers-envoles~2": baisers_en_bande, "iles-flottantes-baisers-envoles~3": baiser_volant, "iles-flottantes--torche": torche, "secret-iles-flottantes-rocher-endormi": rocher_endormi, "secret-iles-flottantes-bouteille": bouteille_a_la_creme
}
