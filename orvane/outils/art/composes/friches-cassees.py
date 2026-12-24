"""Les Friches-Cassées : rouille, carton kraft, émail écaillé, et l'herbe qui gagne partout."""
from composer import *
from composer import _grain, _lisse, _rampe, _relief

ROUILLE, CREME, HERBE, BITUME, KRAFT, ZINC, RUBAN = "#A65A35", "#F1E7CF", "#8DB05A", "#6F6D66", "#C79C64", "#AEB6B6", "#8F6236"


# ---- Volumes : des pavés et des planches vus de trois quarts, habillés de matière peinte (x vient vers nous à droite, y vers nous à gauche, z monte) ----
LAMPE = np.array([-.106, .601, .80]); VUE = np.array([.6124, .6124, .5])
def ecran(p): return (p[0] - p[1]) * .7071, p[2] * .866 - (p[0] + p[1]) * .3536
def socle(l, p, z=0): return -(l + p) / 4 - l / 2, -(l + p) / 4 - p / 2, z      # le coin du fond d'un pavé dont le coin de devant tombe en (0, 0)


def matiere(couleur, w=220, h=220, graine=1, force=.10, raies=0, taches=None):
    """Un morceau de matière peinte : carton (raies), béton, émail. taches : (couleur, part) pour la rouille ou la mousse."""
    l = _grain(h, w, graine, force); l = l * (1 + .045 * np.sin(np.arange(w) / raies * 2 * math.pi)) if raies else l; c = _rampe(rvb(couleur), np.clip(l, 0, 2))
    if taches:
        n = ndi.gaussian_filter(np.random.default_rng(graine + 7).standard_normal((h, w)), 11); m = _lisse(0, .7, n / n.std() - (1.35 - 2.2 * taches[1]))[..., None]; c = c * (1 - m) + _rampe(rvb(taches[0]), np.clip(l * _grain(h, w, graine + 3, .16), 0, 2)) * m
    return Image.fromarray(np.dstack([c, np.full((h, w), 255)]).clip(0, 255).astype(np.uint8), "RGBA")


def quad(s, pts, im, de=((0, 0), (1, 0), (1, 1), (0, 1)), lum=None, bas=.18, arete=.30):
    """Plaque une image sur quatre points de l'espace (haut gauche, haut droite, bas droite, bas gauche). bas : l'ombre qui monte du pied."""
    P = [np.array(p, float) for p in pts]; n = np.cross(P[1] - P[0], P[3] - P[0]); n = n / (np.linalg.norm(n) or 1); n = n if n @ VUE > 0 else -n; lum = .66 + .50 * max(0, n @ LAMPE) if lum is None else lum
    q = [(s.ox + x, s.oy - y) for x, y in map(ecran, P)]; x0, y0 = [math.floor(min(v)) - 2 for v in zip(*q)]; w, h = [math.ceil(max(v)) - m + 4 for v, m in zip(zip(*q), (x0, y0))]; q = [(x - x0, y - y0) for x, y in q]; A, b = [], []
    for (x, y), (u, v) in zip(q, de): u *= im.width - 1; v *= im.height - 1; A += [[x, y, 1, 0, 0, 0, -u * x, -u * y], [0, 0, 0, x, y, 1, -v * x, -v * y]]; b += [u, v]
    t = im.transform((w, h), Image.PERSPECTIVE, np.linalg.lstsq(np.array(A), np.array(b), rcond=None)[0], Image.BICUBIC); m = Image.new("L", (w * 3, h * 3)); D = ImageDraw.Draw(m); Q = [((x + .5) * 3, (y + .5) * 3) for x, y in q]; D.polygon(Q, fill=255); D.line(Q + Q[:1], fill=255, width=4); m = np.asarray(m.resize((w, h), Image.LANCZOS)) / 255
    a = np.asarray(t).astype(np.float32).copy(); Y = np.mgrid[0:h, 0:w][0] / h; l = lum * (1 - bas * Y ** 2) * (1 + arete * np.exp(-((ndi.distance_transform_edt(m > .5) - 2.2) / 1.3) ** 2)); a[..., :3] *= l[..., None]; a[..., 3] *= m
    s.im.alpha_composite(Image.fromarray(a.clip(0, 255).astype(np.uint8), "RGBA"), (x0, y0)); return s


def a_part(s): t = Scene(s.im.width, s.im.height); t.ox, t.oy = s.ox, s.oy; return t
def coller(s, t, ombre=.35, trait=2):
    """Pose sur la scène ce qu'on a peint à part, avec son trait et son ombre."""
    b = t.im.getbbox(); return s.pose(contourner(t.im.crop(b), trait), (b[0] + b[2]) / 2 - t.ox, t.oy - (b[1] + b[3]) / 2, ombre, "centre")


def pave(s, o, l, p, h, gauche, droite=None, dessus=None, ombre=.35, trait=2, **k):
    """Un pavé droit : coin du fond o, l vers la droite, p vers la gauche, h de haut ; une matière par face."""
    x, y, z = o; X, Y, Z = x + l, y + p, z + h; t = a_part(s)
    quad(t, [(x, y, Z), (X, y, Z), (X, Y, Z), (x, Y, Z)], dessus or gauche, bas=0, **k); quad(t, [(x, Y, Z), (X, Y, Z), (X, Y, z), (x, Y, z)], gauche, **k); quad(t, [(X, Y, Z), (X, y, Z), (X, y, z), (X, Y, z)], droite or gauche, **k)
    return coller(s, t, ombre, trait)


def sur(s, o, l, p, h, face, im, a0, b0, a1, b1, **k):
    """Colle une image sur une face d'un pavé (g : gauche, d : droite, h : dessus), entre deux points donnés en parts de la face."""
    x, y, z = o; P, U, V = {"g": ((x, y + p, z + h), (l, 0, 0), (0, 0, -h)), "d": ((x + l, y + p, z + h), (0, -p, 0), (0, 0, -h)), "h": ((x, y, z + h), (l, 0, 0), (0, p, 0))}[face]; f = lambda a, b: tuple(np.array(P) + np.array(U) * a + np.array(V) * b)
    return quad(s, [f(a0, b0), f(a1, b0), f(a1, b1), f(a0, b1)], im, **{"bas": .1, "arete": 0, **k})


@functools.lru_cache(None)
def bois(k, couleur="#B98E5E", force=.45):
    """Une planche de la clôture, sans sa pointe ni son herbe."""
    a, b, c, d = ((.092, .232, .20, .68), (.297, .383, .25, .74), (.440, .530, .22, .70), (.583, .680, .20, .60), (.735, .868, .15, .54))[k % 5]; return teinter(tranche(prendre("cloture"), a, c, b, d), couleur, force)


# ---- Petites pièces du pays ----
def tourner(im, a): im = im.rotate(a, Image.BICUBIC, expand=True); return im.crop(im.getbbox())
def decoupe(im, pts):
    """Garde l'intérieur d'un polygone donné en pixels de l'image, sans la rogner."""
    m = Image.new("L", (im.width * 2, im.height * 2)); ImageDraw.Draw(m).polygon([(x * 2, y * 2) for x, y in pts], fill=255); a = np.asarray(im).copy(); a[..., 3] = (a[..., 3] * (np.asarray(m.resize(im.size, Image.LANCZOS)) / 255.)).astype(np.uint8); return Image.fromarray(a, "RGBA")


def rouiller(im, force=.85, graine=1, couleur="#C26C36"):
    """De la rouille par plaques, plus épaisse vers le bas."""
    n = ndi.gaussian_filter(np.random.default_rng(graine).standard_normal((im.height, im.width)), max(4, im.height * .045)); m = np.clip(.5 + n / n.std() * .6 + np.linspace(-.25, .35, im.height)[:, None], 0, 1) * force
    return Image.composite(teinter(im, couleur, .88, -.04), im, Image.fromarray((m * 255).astype(np.uint8)))


@functools.lru_cache(None)
def chariot(rouille=.8, graine=1, poignee=HERBE):
    """Un chariot de course entier : le panier de l'un, les roulettes de l'autre, et la rouille par-dessus."""
    o = Image.new("RGBA", (243, 204)); b = decoupe(prendre("m:chat-riot"), [(12, 246), (12, 212), (24, 201), (50, 204), (62, 207), (76, 204), (112, 201), (146, 194), (152, 182), (166, 180), (180, 200), (176, 240), (146, 240), (138, 218), (106, 228), (102, 258), (64, 258), (60, 240), (46, 246)])
    o.paste(changer(taille(b, .95), "rouge", "#5A5148"), (31, -46)); p = decoupe(prendre("chariot"), [(v * 243, w * 246) for v, w in ((.155, .28), (.61, .095), (.625, .04), (.66, 0), (.71, 0), (.975, .10), (.965, .17), (.89, .175), (.885, .22), (.812, .50), (.80, .525), (.42, .628), (.355, .614), (.20, .545), (.19, .49))])
    o.alpha_composite(changer(p, "rouge", poignee)); return rouiller(regler(o, 1.42, 1.08), rouille, graine)


def devant(c): k = c.width / 243; return decoupe(c, [(x * k, y * k) for x, y in ((0, 70), (41, 70), (93, 100), (209, 53), (243, 53), (243, 204), (0, 204))])   # le devant du panier : on y glisse des choses


def tige(s, pts, couleur="#A3A69A", epais=26, rouille=.55):
    """Un tuyau de fer rouillé, tordu par les points donnés."""
    t = a_part(s); fil(t, pts, couleur, epais); b = t.im.getbbox(); return s.pose(rouiller(t.im.crop(b), rouille, epais), (b[0] + b[2]) / 2 - t.ox, t.oy - (b[1] + b[3]) / 2, .3, "centre")


def liane(s, pts, n=9, graine=1, fleurs=3, haut=46, couleur="#77A047", fleur="#FDFAF2"):
    """Une tige qui grimpe par les points donnés, avec ses feuilles et ses fleurs de liseron."""
    fil(s, pts, "#5F7C38", max(5, haut * .15)); r = random.Random(graine); P = np.array(pts, float); lieu = lambda t: P[min(int(t), len(P) - 2)] + (P[min(int(t), len(P) - 2) + 1] - P[min(int(t), len(P) - 2)]) * (t - min(int(t), len(P) - 2))
    for i in range(n): x, y = lieu((i + r.uniform(.2, .8)) / n * (len(P) - 1)); s.pose(prendre("i:feuille", haut=haut * r.uniform(.8, 1.25), c1=couleur, c2="#B9D088", angle=r.uniform(-60, 80), miroir=r.random() < .5), x + r.uniform(-.3, .3) * haut, y + r.uniform(-.2, .3) * haut, .25, "centre")
    for i in range(fleurs): x, y = lieu((i + r.uniform(.3, .7)) / fleurs * (len(P) - 1)); s.pose(prendre("i:fleur", haut=haut * r.uniform(1.05, 1.35), c1=fleur, c2="#E9C341", angle=r.uniform(0, 70)), x + r.uniform(-.3, .3) * haut, y + r.uniform(0, .4) * haut, .3, "centre")
    return s


@functools.lru_cache(None)
def fraise(haut=70):
    """Un cœur bien rouge, des grains, une collerette : c'est une fraise."""
    c = taille(prendre("i:coeur", c1="#D8262B"), 1.05, .86); d = ImageDraw.Draw(c); w, h = c.size
    for j, n in enumerate((4, 5, 4, 3, 2)):
        for i in range(n): x, y = w * (.5 + (i - (n - 1) / 2) * .17), h * (.27 + j * .135); d.ellipse((x - 5, y - 8, x + 5, y + 8), fill="#F9DB7A")
    s = Scene(500, 500); s.pose(c, 0, 0)
    for a in (-78, 78, -38, 38, 0): s.pose(prendre("i:feuille", haut=118, c1="#6E9A3C", c2="#A9C56C", angle=a + 135), 60 * math.sin(math.radians(a)), h * .86 - 34 * abs(math.sin(math.radians(a))), .2, "centre")
    im = s.rendu(); return taille(im, haut / im.height)


@functools.lru_cache(None)
def fraisier(large=150, n=4, graine=1):
    """Une touffe de fraisier qui déborde : feuilles, fleurs blanches, fraises pendues."""
    s = Scene(500, 500); s.pose(bouquet(prendre("i:feuille", haut=large * .42, c1="#6C993B", c2="#B5CE80"), large, large * .62, 16, graine), 0, large * .22); r = random.Random(graine)
    for i in range(2): s.pose(prendre("i:fleur", haut=large * .24, c1="#FFFBF1", c2="#EBC441"), (i - .5) * large * .52 + r.uniform(-9, 9), large * r.uniform(.60, .78), .3, "centre")
    for i in range(n): s.pose(tourner(fraise(round(large * .46)), r.uniform(-16, 16)), (i - (n - 1) / 2) * large * .92 / n, large * r.uniform(.0, .18), .4)
    return s.rendu()


def coussin(l, h, rayon, couleur, relief=16, graine=1):
    """Une tôle emboutie aux coins ronds : coffre, panneau, capot."""
    m = Image.new("L", (l, h)); ImageDraw.Draw(m).rounded_rectangle((1, 1, l - 2, h - 2), rayon, fill=255); a = np.asarray(m); c = _rampe(rvb(couleur), np.clip(_relief(a > 128, relief) * _grain(h, l, graine), 0, 2)); return contourner(Image.fromarray(np.dstack([c, a]).clip(0, 255).astype(np.uint8), "RGBA"), 2)


def rondelle(d, couleur, bord=None):
    """Une tranche de légume : les cernes d'une bûche, teints ; bord : la couleur de la peau."""
    r = teinter(rogner(tranche(prendre("i:buche"), .02, .475, .365, .895), flou=1), couleur, .9, .1); r = r.resize((d, d), Image.LANCZOS); return r if not bord else Scene(300, 300).pose(boule(round(d * 1.2), bord, 0), 0, 100, 0, "centre").pose(r, 0, 100, .2, "centre").rendu()


@functools.lru_cache(None)
def marmite(large=230):
    """La marmite éternelle, débarrassée de son échelle."""
    m = prendre("faubourguignons-marmite-eternelle", large=large * 1.0); g = tranche(m, 0, 0, .485, 1); o = Image.new("RGBA", (g.width * 2 - 2, g.height)); o.paste(g, (0, 0)); o.paste(g.transpose(Image.FLIP_LEFT_RIGHT), (g.width - 2, 0)); a = np.asarray(o).astype(np.float32).copy(); a[..., :3] *= np.linspace(1.08, .66, o.width)[None, :, None]
    return Image.fromarray(a.clip(0, 255).astype(np.uint8), "RGBA")


@functools.lru_cache(None)
def pompon(d, couleur, n=170, graine=1):
    """Une fleur de ciboulette, ronde comme un feu d'artifice."""
    K = 3; o = Image.new("RGBA", (d * K, d * K)); D = ImageDraw.Draw(o); r = random.Random(graine); R = d * K / 2
    for i in range(n):
        a = r.uniform(0, 2 * math.pi); L = R * (.98 - .62 * i / n) * r.uniform(.85, 1); l = .55 + .85 * i / n + .25 * (-.5 * math.cos(a) - .6 * math.sin(a)); D.line((R + math.cos(a) * L * .25, R + math.sin(a) * L * .25, R + math.cos(a) * L, R + math.sin(a) * L), fill=tuple(int(min(255, v)) for v in _rampe(rvb(couleur), np.array(min(l, 1.7)))), width=round(R * .11))
    return contourner(o.resize((d, d), Image.LANCZOS), 1, "#2C1A33", .7)


def eclats(im, angles, ecart=9, graine=1, coeur=(.5, .5)):
    """Casse une image en parts, comme une assiette : angles des fêlures, en degrés."""
    r = random.Random(graine); cx, cy = im.width * coeur[0], im.height * coeur[1]; R = im.width * 2; o = Image.new("RGBA", (im.width + 8 * ecart, im.height + 8 * ecart))
    for a, b in zip(angles, angles[1:] + [angles[0] + 360]):
        pts = [(cx, cy)] + [(cx + R * math.cos(math.radians(a + (b - a) * t / 6)), cy + R * math.sin(math.radians(a + (b - a) * t / 6))) for t in range(7)]; m = math.radians((a + b) / 2); p = contourner(decoupe(im, pts).rotate(r.uniform(-7, 7), Image.BICUBIC), 2, "#4A3A28")
        o.alpha_composite(p, (round(4 * ecart - 4 + math.cos(m) * ecart * r.uniform(.8, 2.2)), round(4 * ecart - 4 + math.sin(m) * ecart * r.uniform(.6, 1.4))))
    return o.crop(o.getbbox())


# ---- Les obstacles ----
def chari_vari():
    """Un charivari de chariots, avec sa poêle et sa louche pour le bruit ; le liseron s'en occupe."""
    s = Scene(); s.pose(regler(tourner(taille(chariot(.95, 1, "#8C3B2A"), 1.35), 64), .72), 112, -4); s.pose(regler(tourner(taille(chariot(.85, 2, "#C8412E"), 1.32), 192), .88), 30, 156); c = taille(chariot(.42, 3), 1.55)
    s.pose(c, -48, -12, .5).pose(prendre("o:poele", haut=262, c1="#B8452F", c2=ZINC, angle=27), -128, 148, .4).pose(prendre("o:louche", haut=250, c1="#6E9A3C", c2=ZINC, angle=-8), -22, 168, .4).pose(devant(c), -48, -12, .2)
    s.pied("herbe", 300, 1, "#7E9F4B"); liane(s, [(-196, -4), (-180, 70), (-116, 112), (-30, 150), (40, 210)], 8, 4, 2, 48); return liane(s, [(196, 0), (204, 120), (150, 200), (96, 330)], 8, 2, 3, 48)


def chari_vari_2():
    """Un train de chariots emboîtés qui se cabre."""
    s = Scene()
    for x, y, a, r, g, p in ((150, 142, -30, .95, 4, "#8C3B2A"), (72, 62, -15, .8, 5, "#C8412E"), (-46, -10, 0, .45, 6, HERBE)): s.pose(tourner(taille(chariot(r, g, p), 1.35), a), x, y, .5)
    s.pose(teinter(prendre("rochers", large=160), BITUME, .7, .1), 84, -14, .3).pied("herbe", 270, 2, "#7E9F4B"); return liane(s, [(-148, 0), (-150, 80), (-60, 118), (40, 190), (120, 236), (196, 330)], 11, 9, 4, 48)


def chari_vari_3():
    """Un chariot retourné, les roulettes en l'air, devenu une serre à coquelicots."""
    s = Scene(); s.pose(teinter(prendre("touffe-herbe", large=330), "#7E9F4B", .5), 0, 0); s.pose(tourner(taille(chariot(.6, 8, "#C8412E"), 1.72), 178), 6, 0, .4)
    s.pose(prendre("fleurs-champs", large=206), -94, -16, .4).pose(prendre("fleurs-champs", large=166, miroir=True), 100, -20, .4); return liane(s, [(30, 0), (40, 90), (96, 180), (60, 262), (-40, 300)], 8, 5, 3, 50)


def rayon_fraisier():
    """Un rayon frais débranché : l'émail s'écaille, les fraises ont pris les étagères."""
    W, P, H = 300, 128, 262; o = x, y, _ = socle(W, P); s = Scene(); em = matiere(CREME, 260, 260, 4, .05, taches=(ROUILLE, .20)); bleu = matiere("#C3D8D4", graine=5, force=.05); lieu = lambda a, b, z: ecran((x + W * a, y + P * b, z))
    pave(s, o, W, 10, H, bleu); sur(s, o, W, 10, H, "g", matiere("#FFF1B8", force=.03), .05, .03, .96, .09, lum=1.12); pave(s, o, 12, P, H, em, bleu); pave(s, (x + 12, y + 10, 0), W - 12, P - 10, 56, em, em, matiere("#77847C")); pave(s, (x + 12, y + 10, 152), W - 14, P * .56, 10, em)
    for i, a in enumerate((.16, .42, .68, .90)): u, v = lieu(a, .60, 156); s.pose(fraisier(100, 2, 3 + i % 2), u, v - 26, .4)
    for i, a in enumerate((.12, .38, .64, .88)): u, v = lieu(a, .95, 56); s.pose(fraisier(138, 2, 5 + i % 2), u, v - 40, .4)
    pave(s, (x + W - 12, y, 0), 12, P, H, em); t = Scene(); pave(t, (x - 5, y - 5, H), W + 10, P + 12, 40, strates(matiere(CREME, 120, 300, 6, .05), [CREME, HERBE], .125, 0, 0, .85).transpose(Image.ROTATE_90), em, em)
    b = t.im.getbbox(); return s.pose(napper(t.im.crop(b), "#7E9E4C", .09, .3, 3), (b[0] + b[2]) / 2 - t.ox, t.oy - b[3], .3)


def rayon_fraisier_2():
    """Un bahut à surgelés dont on ne fermera plus le couvercle."""
    W, P, H = 270, 170, 118; o = x, y, _ = socle(W, P); s = Scene(); em = matiere(CREME, 260, 200, 14, .05, taches=(ROUILLE, .24)); pave(s, o, W, P, H, em, em, matiere("#53625C")); sur(s, o, W, P, H, "g", matiere(HERBE, graine=3), 0, .10, 1, .24); sur(s, o, W, P, H, "d", matiere(HERBE, graine=3), 0, .10, 1, .24)
    t = a_part(s); quad(t, [(x, y - 26, H + 128), (x + W, y - 26, H + 128), (x + W, y, H), (x, y, H)], matiere("#CFDCD6", graine=8, taches=(ROUILLE, .14))); coller(s, t)
    for i, (a, b) in enumerate(((.24, .26), (.58, .24), (.90, .30), (.20, .66), (.52, .68), (.84, .70), (.12, .98), (.44, 1.0), (.76, 1.0), (.98, .94))): u, v = ecran((x + W * a, y + P * b, H)); s.pose(fraisier(132, 2, 5 + i % 3), u, v - 40, .35)
    return s


def feu(plats, k=1.0, graine=1):
    """La tête du feu : un coffre gris qui s'écaille et trois lampes à manger."""
    t = Scene(500, 600); t.pose(rouiller(coussin(148, 326, 30, "#929C93", 18, graine), .35, graine + 3), 0, 0)
    for i, p in enumerate(plats):
        y = 317 - 103 * (i + .5); t.pose(boule(108, "#23261F", 0), 0, y, .3, "centre").pose(p, 0, y, 0, "centre"); a = [math.radians(v) for v in range(4, 180, 16)]; fil(t, [(57 * math.cos(v), y + 6 + 54 * math.sin(v)) for v in a], "#5F6A61", 15)
    return taille(t.rendu(), k)


def carotte(d):
    """Une rondelle de carotte, avec son cœur clair."""
    y, x = np.mgrid[0:d * 2, 0:d * 2] / d - 1; r = np.hypot(x, y); a = np.arctan2(y, x); m = _lisse(.56, .40, r + .05 * np.cos(9 * a))[..., None]; l = 1.04 - .10 * x - .14 * y + .09 * np.cos(17 * a) * (r > .4) - .5 * _lisse(.86, 1, r); c = _rampe(rvb("#F07F1C"), np.clip(l, 0, 2)) * (1 - m) + _rampe(rvb("#FBB954"), np.clip(l, 0, 2)) * m
    return Image.fromarray(np.dstack([c, np.clip((1 - r) * d, 0, 1) * 255]).clip(0, 255).astype(np.uint8), "RGBA").resize((d, d), Image.LANCZOS)


def _plats(): return prendre("i:viande-tranche", large=108, c1="#C8392B", angle=8), carotte(92), rondelle(80, "#DDEB9E", "#7DB13E")


def legumes(s, x, y, k=1.0):
    """Poireaux et carottes qui dépassent de la marmite."""
    for dx, h, a, n in ((-74, 150, 24, 0), (66, 140, -26, 0), (-40, 130, 10, 1), (40, 170, -10, 0)): s.pose(prendre("i:oignon" if n == 0 else "i:carotte", haut=h * k, c1="#F2F0DA" if n == 0 else "#EE8A2C", c2="#6FA23C", angle=a if n == 0 else a + 128), x + dx * k, y - (34 if n == 0 else 20) * k, .3)
    return s


def poteau_feu():
    """Un feu tricolore planté dans sa marmite : bœuf, carotte, poireau."""
    s = Scene(); m = marmite(226); s.pose(m, 0, 0); legumes(s, -2, 172, .92); tige(s, [(0, 172), (12, 250), (-16, 330), (14, 420)]); s.pose(tranche(m, 0, .245, 1, 1), 0, 0, 0); s.pose(tourner(feu(_plats(), .86), -8), 26, 356, .4)
    return liane(s, [(-46, 190), (-6, 262), (-24, 340), (-58, 430), (-40, 560), (-20, 640)], 11, 3, 3, 44)


def poteau_feu_2():
    """Le même en potence : le feu pend au-dessus de la marmite, comme à la crémaillère."""
    s = Scene(); m = marmite(216); tige(s, [(-126, -4), (-134, 200), (-126, 470), (-84, 574), (-10, 604), (70, 600)], epais=28); s.pose(m, 34, -6); legumes(s, 32, 156, .8); s.pose(tranche(m, 0, .245, 1, 1), 34, -6, 0)
    fil(s, [(52, 600), (52, 560)], "#6E6A60", 12); s.pose(tourner(feu(_plats(), .86, 5), 5), 50, 282, .4); return liane(s, [(-140, 0), (-116, 130), (-146, 260), (-116, 400), (-124, 500), (-60, 596)], 13, 6, 4, 46)


# ---- Les ambiances ----
def herbes_folles(tiges, graine=1, large=230, herbe="#7FA646"):
    """Une touffe qui part dans tous les sens, avec ses pompons, dans un éclat de bitume. tiges : (x, y, diamètre, couleur)."""
    s = Scene(); dalle = teinter(prendre("pave-a-battre", large=250), BITUME, .92, .06); s.pose(taille(dalle, .8, 1), -10, -26); s.pose(teinter(prendre("touffe-herbe", large=large), herbe, .55), 0, 22, .3); r = random.Random(graine)
    for x, y, d, c in tiges: fil(s, [(x * .12, 40), (x * .42, y * .62), (x, y)], "#5F8A35", 7)
    s.pose(prendre("i:herbes", haut=150, c1="#94BE4E", c2="#94BE4E", angle=44), -78, 18, .3).pose(prendre("i:herbes", haut=140, c1="#6E9E48", c2="#6E9E48", angle=-20), 80, 14, .3)
    for x, y, d, c in tiges: s.pose(pompon(d, c, 170, r.randrange(99)), x, y, .25, "centre")
    s.pose(taille(tranche(dalle, .1, .42, .85, 1), .62), 28, -30, .4); return s


VIOLET, LILAS, ANIS = "#8E4FC0", "#C08AE0", "#E8CF4A"
def fines_herbes(): return herbes_folles([(-152, 176, 84, VIOLET), (-84, 272, 78, LILAS), (14, 326, 100, VIOLET), (112, 262, 80, LILAS), (164, 168, 86, VIOLET)], 1)
def fines_herbes_2(): return herbes_folles([(-164, 140, 76, ANIS), (-104, 236, 90, ANIS), (-16, 290, 76, VIOLET), (82, 322, 98, ANIS), (150, 226, 74, VIOLET)], 2, 250, "#93B24A")
def fines_herbes_3():
    """Celles-là ont poussé dans une boîte, et elles en sortent."""
    s = Scene(); t = [(-122, 296, 84, VIOLET), (-34, 366, 94, LILAS), (62, 344, 80, VIOLET), (138, 262, 84, LILAS)]; s.pose(teinter(prendre("touffe-herbe", large=240), "#7FA646", .5), 0, 118)
    for x, y, d, c in t: fil(s, [(x * .1, 130), (x * .5, y * .72), (x, y)], "#5F8A35", 7)
    for i, (x, y, d, c) in enumerate(t): s.pose(pompon(d, c, 170, 20 + i), x, y, .25, "centre")
    s.pose(rouiller(taille(prendre("i:conserve", large=170, c1="#C9C2AC", c2="#9FA6A2"), 1), .75, 4), 0, -10, .4); return s.pose(teinter(prendre("touffe-herbe", large=130), "#7FA646", .5), -84, -20, .3).pose(teinter(prendre("touffe-herbe", large=110), "#7FA646", .5), 86, -22, .3)


def assiette(d=210): return taille(prendre("i:jeton", large=d, c1="#FBF3DF", c2="#7DAA48"), .52, 1)
def etiquette(d=200, a=0, c=(40, 205), jaune="#F4C23C"): return tourner(taille(eclats(prendre("i:etiquette", large=d, c1=jaune, c2="#C8412E"), list(c), 9, 3, (.40, .60)), .78, 1), a)
def prix_casses():
    """Une assiette en morceaux, et l'étiquette jaune qui n'a pas survécu non plus."""
    s = Scene(); s.pose(eclats(assiette(262), [12, 88, 160, 232, 305], 13, 2), -34, -16); return s.pose(etiquette(196, -6), 60, 6, .5)


def prix_casses_2():
    """Une pile qui a glissé : trois assiettes, un gros éclat, une étiquette."""
    s = Scene(); [s.pose(assiette(208), -56 + 5 * i, -14 + 17 * i, .45) for i in range(3)]; s.pose(eclats(assiette(208), [70, 170, 262], 9, 5), -40, 42, .45); return s.pose(eclats(assiette(150), [30, 200], 12, 4), 96, -26, .4).pose(etiquette(170, 24, (60, 230)), 82, 12, .45)


# ---- Le village, le donjon, l'enseigne ----
def carton_neuf(g, c=KRAFT): return matiere(c, 240, 240, g, .09, 10)
def noeud(large, couleur): im = recolorier(sans(prendre("h:serre-tete-avant"), "rouge", 2), None, couleur); return taille(im, large / im.width)


def maison_faite_maison():
    """Deux cartons, une tôle, de la ficelle, et des herbes en boîte sur le rebord."""
    W, P, H = 290, 240, 176; o = x, y, _ = socle(W, P); s = Scene(); pave(s, o, W, P, H, carton_neuf(1), carton_neuf(2), carton_neuf(3, "#D2AB74")); sc = matiere(RUBAN, graine=4, force=.05)
    sur(s, o, W, P, H, "g", sc, .0, .40, 1, .50); sur(s, o, W, P, H, "d", sc, 0, .40, 1, .50); sur(s, o, W, P, H, "g", matiere("#2A170C", graine=2), .30, .20, .62, 1); sur(s, o, W, P, H, "g", lueur(220, "#FFB650", 1), .27, .22, .65, 1.02, lum=1, bas=0)
    t = a_part(s); Y = y + P; xa = x + W * .30; quad(t, [(xa - 34, Y + 62, H * .80), (xa, Y, H * .80), (xa, Y, 0), (xa - 34, Y + 62, 0)], carton_neuf(5, "#B58A54")); coller(s, t, .3)
    f = Scene(300, 300); f.pose(prendre("i:jeton", large=200, c1="#FFDD86", c2="#7A4B28"), 0, 0); fil(f, [(0, 10), (0, 190)], "#7A4B28", 13); fil(f, [(-92, 96), (92, 96)], "#7A4B28", 13); sur(s, o, W, P, H, "d", f.rendu(), .30, .10, .74, .74, lum=1.02, bas=0)
    o2 = (x + 24, y + 6, H); W2, P2, H2 = W - 50, 150, 84; pave(s, o2, W2, P2, H2, carton_neuf(6, "#BD9159"), carton_neuf(7, "#BD9159")); zr, ym, ze = H + H2 + 104, y + 6 + P2 / 2, H + H2; X2 = x + 24 + W2
    t = a_part(s); quad(t, [(X2, ym + 1, zr), (X2, ym - 1, zr), (X2, y + 6, ze), (X2, y + 6 + P2, ze)], carton_neuf(8, "#BD9159")); coller(s, t, 0); tole = rouiller(prendre("i:tole", c1=ZINC, c2=ZINC), .7, 5); t = a_part(s)
    quad(t, [(X2 + 20, ym, zr + 8), (X2 + 20, y - 2, ze + 2), (X2 + 20, y - 2, ze - 10), (X2 + 20, ym, zr - 4)], matiere(ROUILLE)); quad(t, [(x + 4, ym, zr + 8), (X2 + 20, ym, zr + 8), (X2 + 20, y + P2 + 40, ze - 14), (x + 4, y + P2 + 40, ze - 14)], tole, ((.37, .03), (.98, .10), (.66, .93), (.03, .60)), arete=0); coller(s, t, .45)
    for z in (H - 26, H * .5, H * .22): u, v = ecran((x + W, y + P, z)); fil(s, [(u - 17, v + 21), (u + 17, v - 5)], CREME, 7); fil(s, [(u - 17, v - 5), (u + 17, v + 21)], CREME, 7)
    for i, a in enumerate((.12, .36, .60, .84)): u, v = ecran((x + W * a, y + P * .84, H)); s.pose(teinter(prendre("touffe-herbe", large=92), "#83AC49", .4), u, v + 26, .2); s.pose(prendre("i:conserve", large=56, c1=("#B5482F", "#6F9A4A", "#D9A640", "#5E8A94")[i], c2=ZINC), u, v - 8, .35)
    u, v = ecran((x + 90, ym, zr)); s.pose(teinter(prendre("fx-poussiere", large=128), "#F1EDE2", .9, .35), u - 4, v + 58, 0).pose(rouiller(taille(prendre("i:conserve", large=58, c1=ZINC, c2=ZINC), 1.5, 1), .6), u, v - 12, .3); u, v = ecran((x + 24 + W2 * .55, y + 6 + P2, H + H2 * .5)); return s.pose(noeud(92, "#C8412E"), u, v - 34, .4)


def roue_de_bois(d): im = rogner(tranche(prendre("grand-etal-charrette-a-bras-ouverts"), .625, .455, .965, .965), "ellipse", .02, 0, 1, 1, 1); return im.resize((round(d * .74), d), Image.LANCZOS)


def chariot_bien_ordonne():
    """Le chariot d'une maraîchère : grandes roues, parasol, et les légumes rangés par couleur."""
    s = Scene(); fil(s, [(96, 210), (104, 420), (100, 610)], "#8A5F38", 17); s.pose(roue_de_bois(190), 176, 30, .2); s.pose(taille(chariot(.7, 11, "#C8412E"), 1.9), 0, 34)
    rangs = [("i:pomme", "#7FB03E", "#5C8432", 78), ("i:chou", "#8FBF55", None, 84), ("i:pomme", "#F0B32E", "#6F9A3C", 78), ("i:oignon", "#E8762A", "#6F9A3C", 98), ("i:pomme", "#D3342B", "#6F9A3C", 78)]
    for i, (n, a, b, h) in enumerate(rangs):
        for j in range(3): s.pose(prendre(n, haut=h, c1=a, c2=b), -98 + i * 58 - j * 34 + 24, 262 + i * 25 + 26 - j * 15 - 30, .35)
    s.pose(tranche(taille(chariot(.7, 11, "#C8412E"), 1.9), 0, .40, 1, 1), 0, 34, .25); s.pose(roue_de_bois(210), -40, -14, .4); c = prendre("m:parasol-idaire"); w, h = c.size
    c = decoupe(c, [(u * w, v * h) for u, v in ((0, .40), (.03, .22), (.2, .07), (.42, .01), (.6, .01), (.85, .11), (.98, .28), (1, .41), (.96, .39), (.81, .34), (.67, .30), (.53, .277), (.37, .284), (.22, .292), (.14, .317), (.07, .347))]); c = changer(c.crop(c.getbbox()), "vert", "#C8412E")
    s.pose(regler(taille(c, 1.62, 1.72), .45), 100, 506, 0).pose(taille(c, 1.75, 1.8), 100, 520, .2)
    for x, y in ((-198, 232), (196, 350)): s.pose(prendre("i:herbes", haut=96, c1="#7FA646", c2="#C8412E", angle=170), x, y - 40, .3)
    return s


def cadre(couleur, w, h, bord, graine):
    """Le devant d'un carton, percé d'un grand trou déchiré."""
    im = matiere(couleur, w, h, graine, .09, 10); m = Image.new("L", (w, h), 255); r = random.Random(graine); g, d_, t, b = bord, w - bord, bord, h - bord * .3; pts = []
    for (x0, y0), (x1, y1) in (((g, t), (d_, t)), ((d_, t), (d_, b)), ((d_, b), (g, b)), ((g, b), (g, t))):
        n = 11; pts += [(x0 + (x1 - x0) * i / n + r.uniform(-7, 7), y0 + (y1 - y0) * i / n + r.uniform(-7, 7)) for i in range(n)]
    ImageDraw.Draw(im).line(pts + pts[:2], fill="#EBD5A9", width=13); ImageDraw.Draw(m).polygon(pts, fill=0); im.putalpha(m); return im


def emballage_perdu():
    """Des cartons géants emboîtés comme des poupées : chacun plus petit, plus noir, et deux yeux au fond."""
    W, P, H = 390, 210, 360; x, y, _ = socle(W, P); y -= 60; x -= 30; X, Y = x + W, y + P; s = Scene(); sc = matiere(RUBAN, graine=4, force=.05); o = (x, y, 0); pave(s, o, W, P, H, carton_neuf(1), carton_neuf(2), carton_neuf(3, "#D2AB74")); sur(s, o, W, P, H, "h", sc, 0, .42, 1, .58); sur(s, o, W, P, H, "d", sc, .42, 0, .58, .30)
    t = a_part(s); quad(t, [(x + 20, Y, H - 20), (X - 20, Y, H - 20), (X - 20, Y, 8), (x + 20, Y, 8)], matiere("#120A06")); u, v = ecran((x + W * .40, Y - 150, 100)); t.pose(lueur(150, "#FFB347", .35), u, v, 0, "centre").pose(boule(25, "#FFD24A", .9), u - 21, v, 0, "centre").pose(boule(25, "#FFD24A", .9), u + 21, v - 5, 0, "centre")
    for i in (4, 3, 2, 1, 0):
        d, e, yi = i * 36, 1 - i * .15, Y - i * 34; c = "#%02X%02X%02X" % tuple(int(v * e) for v in rvb(KRAFT)); a, b, h = x + d * .72, X - d * .72, H - d * .9; quad(t, [(a + 30, yi - 34, h), (a + 30, yi, h), (a + 30, yi, 8), (a + 30, yi - 34, 8)], matiere(c, graine=i), lum=.62 * e); quad(t, [(a, yi - 34, 10), (b, yi - 34, 10), (b, yi, 6), (a, yi, 6)], matiere(c, graine=i), lum=.8 * e)
        f = a_part(s); quad(f, [(a, yi, h), (b, yi, h), (b, yi, 0), (a, yi, 0)], cadre(c, 260, 250, 30, i + 3), lum=.96 * (.35 + .65 * e)); coller(t, f, .55, 1)
    m = Image.new("L", s.im.size); D = ImageDraw.Draw(m); D.polygon([(s.ox + u, s.oy - v) for u, v in map(ecran, ((x, Y, H), (X, Y, H), (X, Y, 0), (x, Y, 0)))], fill=255); s.im.paste(Image.alpha_composite(s.im, t.im), (0, 0), m)
    for g, pts in ((11, [(x, Y, H), (X, Y, H), (X + 14, Y + 96, H - 26), (x - 14, Y + 96, H - 26)]), (12, [(x - 74, Y + 66, H - 8), (x, Y, H), (x, Y, 0), (x - 74, Y + 66, 0)]), (13, [(X, Y, H - 30), (X + 84, Y + 30, H - 38), (X + 84, Y + 30, 0), (X, Y, 0)]), (14, [(x + 16, Y, 3), (X - 16, Y, 3), (X - 30, Y + 88, 3), (x + 30, Y + 88, 3)])): f = a_part(s); quad(f, pts, carton_neuf(g, "#CDA36A")); coller(s, f, .4)
    pave(s, (x + 40, y + 24, H), 150, 120, 92, carton_neuf(21, "#B98C55"), carton_neuf(22, "#B98C55")); sur(s, (x + 40, y + 24, H), 150, 120, 92, "g", sc, .42, 0, .58, 1); s.pose(prendre("i:carton", haut=150, c1="#D0A56B", c2=RUBAN, angle=-9), 172, 316, .4)
    flo = prendre("i:graines", large=74, c1="#FBF6E8"); s.semer(flo, 11, -150, 60, -26, 40, 3, (.7, 1.1), .25, 60); return liane(s, [(238, -10), (252, 130), (214, 260), (236, 360)], 8, 8, 3, 52)


def forme(w, h, ellipses=(), polys=()):
    """Une silhouette pleine, faite d'ellipses et de polygones donnés en parts (adoucie aux raccords)."""
    m = Image.new("L", (w * 2, h * 2)); d = ImageDraw.Draw(m); [d.ellipse([v * k * 2 for v, k in zip(e, (w, h, w, h))], fill=255) for e in ellipses]; [d.polygon([(u * w * 2, v * h * 2) for u, v in p], fill=255) for p in polys]
    m = np.asarray(m.filter(ImageFilter.GaussianBlur(w * .05)).resize((w, h), Image.LANCZOS)); a = np.clip((m.astype(np.float32) - 118) * 14, 0, 255); c = _rampe(rvb("#B0B0B0"), np.clip(_relief(a > 128, w * .3), 0, 2)); return Image.fromarray(np.dstack([c, a]).clip(0, 255).astype(np.uint8), "RGBA")


def enseigne(im, px=14, fond="#4D5A57", tube="#F3EFE2", graine=1):
    """Une pièce d'enseigne : une tôle sombre à la forme de l'image, et son tube de néon, éteint, tout autour."""
    p = px * 2; g = Image.new("RGBA", (im.width + 2 * p, im.height + 2 * p)); g.paste(rouiller(teinter(im, fond, .95, -.05), .26, graine), (p, p)); m = ndi.binary_fill_holes(ndi.binary_closing(np.asarray(g.getchannel("A")) > 128, iterations=5)); d = ndi.distance_transform_edt(~m); e = (d > 0) & (d <= px); w = ndi.gaussian_filter(e.astype(np.float32), .8)[..., None]
    a = np.asarray(g).astype(np.float32).copy(); a[..., :3] = a[..., :3] * (1 - w) + _rampe(rvb(tube), np.clip(_relief(e, px * .5), 0, 2)) * w; a[..., 3] = np.maximum(a[..., 3], w[..., 0] * 255); return contourner(Image.fromarray(a.clip(0, 255).astype(np.uint8), "RGBA"), 3)


def poire(h, couleur=None): im = forme(round(h * .72), h, ((.02, .36, .98, 1), (.22, .04, .72, .60)), (((.14, .56), (.24, .28), (.70, .28), (.90, .60)),)); return teinter(im, couleur, 1) if couleur else im


def nature_morte():
    """Une corbeille de fruits géante en néons éteints, sur ses jambes de fer ; le lierre et les vrais fruits ont repris la place."""
    s = Scene(1100, 1100)
    for pts, e in ((((-250, 0), (-170, 420)), 34), (((250, 0), (176, 420)), 34), (((-226, 110), (190, 330)), 18), (((226, 110), (-196, 330)), 18), (((-300, 262), (300, 262)), 26), (((-250, 520), (250, 520)), 18), (((-120, 300), (-110, 700)), 18), (((130, 300), (120, 700)), 18)): fil(s, pts, "#8E4B2C", e)
    s.pose(enseigne(prendre("i:feuille", haut=128, c1="#888888", c2="#777777", angle=-62), 11, "#4F6B45"), 112, 726, .3); s.pose(enseigne(poire(360), 15, "#6F7440", graine=2), 40, 410, .4); s.pose(enseigne(sans(prendre("i:pomme", haut=310)), 15, "#7A3E37", graine=3), -166, 400, .4)
    for i, (x, y) in enumerate(((150, 640), (236, 632), (110, 566), (196, 560), (280, 556), (152, 486), (238, 480), (196, 408))): s.pose(enseigne(boule(78, "#909090", .2), 11, "#574468" if i != 4 else "#D98AB0", "#F3EFE2" if i != 4 else "#FFD3E6", i), x + 10, y, .35, "centre")
    s.pose(lueur(230, "#FF9CC8", .5), 290, 556, 0, "centre"); s.pose(enseigne(forme(620, 210, (), (((0, .02), (1, .02), (.95, .34), (.82, .66), (.66, .84), (.64, .98), (.36, .98), (.34, .84), (.18, .66), (.05, .34)),)), 17, "#43606B", graine=5), 0, 226, .45)
    liane(s, [(-268, -8), (-226, 130), (-240, 260), (-150, 330), (-40, 300), (60, 350)], 17, 3, 3, 70); liane(s, [(262, -8), (244, 160), (300, 270), (260, 420), (330, 520)], 14, 4, 2, 70); liane(s, [(-300, 270), (-290, 430), (-210, 560), (-190, 700)], 11, 6, 2, 62)
    for n, x, y, h, a, b in (("i:pomme", -262, 306, 96, "#D3342B", "#7FA646"), ("i:baies", 214, 196, 120, "#6B3F8C", "#7FA646"), ("i:pomme", -86, 262, 84, "#E3B23A", "#7FA646"), ("i:baies", -208, 90, 100, "#B02A38", "#7FA646"), ("i:pomme", 306, 398, 84, "#D3342B", "#7FA646")): s.pose(prendre(n, haut=h, c1=a, c2=b), x, y, .4)
    for x in (-250, 250): s.pose(teinter(prendre("pave-a-battre", large=150), "#A7A398", .9), x, -26, .3)
    return s


# ---- Les récoltes ----
def prunier_verbal():
    """Un prunier qui met des prunes : un papillon blanc glissé à côté de chacune."""
    s = Scene(); s.pose(taille(teinter(prendre("pave-a-battre", large=230), BITUME, .92), .55, 1), 0, -24); s.pose(tronc(170, 170, "#A9A79C", -5), 0, 0); s.pose(bouquet(prendre("i:feuille", haut=92, c1="#7FA646", c2="#B9D088"), 330, 230, 24, 5), 0, 104)
    for x, y, a in ((-96, 262, 14), (70, 306, -12), (120, 176, 10)): s.pose(prendre("i:plan", large=104, c1="#FFFDF4", c2="#8DB05A", angle=a), x, y - 44, .4)
    p = Scene(200, 200); p.pose(prendre("i:oeuf", haut=100, c1="#74409E"), 0, 0); fil(p, [(4, 92), (10, 118)], "#5A4630", 7); p = p.rendu()
    for x, y, a in ((-124, 146, -8), (-40, 196, 6), (40, 128, 12), (6, 268, -6), (142, 262, 8), (-46, 96, 0)): s.pose(taille(tourner(p, a), .74), x, y - 20, .4)
    return s


def mine_de_rien():
    """Un trou de rien du tout entre deux planches, et le chariot qui en sort plein de zinc."""
    s = Scene(); s.pose(teinter(prendre("rochers", large=390), BITUME, .85, .05), -10, 0); s.pose(rogner(teinter(boule(168, "#1C1712", 0, 1.1), "#1A1510", 1), "ellipse"), -42, 14, 0)
    for x, a, k in ((-124, -9, 0), (38, 8, 2)): s.pose(tourner(contourner(taille(bois(k, "#C08A50"), 215 / bois(k).height, 40 / bois(k).width), 2), a), x, -8, .4)
    s.pose(tourner(contourner(taille(bois(4, "#C08A50"), 236 / bois(4).height, 44 / bois(4).width), 2), 86), -42, 186, .45); c = changer(rouiller(prendre("chariot", haut=218), .6, 3), "rouge", HERBE); s.pose(c, 74, -30, .5)
    for x, y, l in ((96, 124, 96), (54, 116, 92), (78, 146, 88)): s.pose(prendre("i:lingot", large=l, c1="#C9D3D6"), x, y - 22, .3)
    s.pose(tranche(c, .15, .30, .84, .62), 72.5, -30 + c.height * .38, 0); return s.pose(prendre("i:lingot", large=96, c1="#C9D3D6"), -126, -26, .4)


def palettuvier():
    """Un palétuvier de palettes : des planches pour racines, des planches pour tronc, et une bonne tignasse."""
    s = Scene(); p = lambda k, h, l: contourner(taille(bois(k, "#C4935A"), h / bois(k).height, l / bois(k).width), 2)
    for i, (x, a) in enumerate(((-118, -52), (120, 52), (-88, -34), (90, 33), (-44, -16), (46, 15))): s.pose(tourner(p(i, 208 - 6 * i, 34), a), x * .78, -6, .4)
    for i, (x, a) in enumerate(((-24, 3), (24, -4), (0, 0))): s.pose(tourner(p(i + 1, 220, 38), a), x, 112, .4)
    for y, a in ((150, 3), (226, -4)): s.pose(tourner(p(3, 128, 28), 90 + a), 0, y, .4)
    s.pose(bouquet(prendre("i:feuille", haut=96, c1="#83AF45", c2="#C3D893"), 340, 220, 26, 8), 0, 250); return s.pose(prendre("i:boulon", haut=62, c1=ZINC, c2=ROUILLE), 96, -24, .3)


# ---- Les communs aux couleurs du pays (murs, haies et clôtures gardent leur forme) ----
def parpaings(g): return napper(rouiller(teinter(prendre("mur-pierres"), "#A29D92", .7, .06), .28, g), "#7E9E4C", .10, .35, g)
def muret_2(): im = parpaings(6); s = Scene(); s.pose(im, 0, 0); return liane(s, [(-200, 60), (-120, 190), (10, 226), (120, 300), (220, 340)], 12, 3, 5, 56)
def haie(): s = Scene(); s.pose(changer(prendre("haie", large=480), "vert", "#7D9C48"), 0, 0); return liane(s, [(-200, 150), (-110, 210), (0, 230), (100, 300), (200, 330)], 5, 4, 6, 58, "#8DB05A")
def cloture(): s = Scene(); s.pose(rouiller(teinter(prendre("cloture"), "#C9C6B2", .55, .08), .4, 2), 0, 0); return s.pose(prendre("i:etiquette", large=120, c1=CREME, c2=HERBE, angle=96), 40, 96, .4)
def torche(): return rouiller(changer(prendre("torche", haut=656), "gris", "#8A6A52"), .35, 2)


def caisses():
    """Des caisses ? Des cartons, bien sûr."""
    s = Scene(); o = (-235, -250, 0); sc = matiere(RUBAN, graine=4, force=.05); pave(s, o, 220, 200, 170, carton_neuf(1), carton_neuf(2), carton_neuf(3, "#D2AB74")); sur(s, o, 220, 200, 170, "h", sc, .42, 0, .58, 1); sur(s, o, 220, 200, 170, "g", sc, .42, 0, .58, .3)
    o = (-215, -245, 170); pave(s, o, 130, 120, 84, carton_neuf(5, "#B98C55"), carton_neuf(6, "#B98C55")); sur(s, o, 130, 120, 84, "h", sc, 0, .42, 1, .58); s.pose(prendre("i:carton", haut=196, c1="#D0A56B", c2=RUBAN), 128, -16, .45); return s.pose(prendre("i:graines", large=96, c1="#FBF6E8"), 126, 112, .2)


def caisses_2():
    s = Scene(); o = (-190, -230, 0); sc = matiere(RUBAN, graine=4, force=.05); pave(s, o, 170, 220, 120, carton_neuf(11), carton_neuf(12), carton_neuf(13, "#D2AB74")); sur(s, o, 170, 220, 120, "h", sc, 0, .42, 1, .58); s.pose(prendre("i:carton", haut=206, c1="#BC8F57", c2=RUBAN), -4, 140, .4)
    s.pose(teinter(prendre("touffe-herbe", large=150), "#83AC49", .4), -6, 252, .2); s.pose(tranche(prendre("i:carton", haut=206, c1="#BC8F57", c2=RUBAN), 0, .30, 1, 1), -4, 140, 0); return s.pose(noeud(120, "#C8412E"), -128, 30, .4)


def tonneau():
    """Une boîte de conserve géante, rouillée, où la ciboulette a pris."""
    s = Scene(); s.pose(teinter(prendre("touffe-herbe", large=250), "#83AC49", .4), 0, 300); s.pose(rouiller(taille(prendre("i:conserve", large=300, c1="#D8CFB6", c2=ZINC), 1.12, 1), .8, 6), 0, 0, .2); s.pose(teinter(prendre("touffe-herbe", large=200), "#83AC49", .4), 6, 278, .3); return s.pose(pompon(60, VIOLET, 170, 3), -34, 410, .2, "centre").pose(pompon(48, LILAS, 170, 4), 46, 386, .2, "centre")


# ---- Les signes des deux secrets ----
def roulette():
    """Un chariot qui tourne en rond depuis des années : il lui manque une roulette, et au milieu quelque chose brille."""
    s = Scene(); rond = lambda a, b, n=40: [(a * math.cos(i / n * 2 * math.pi), 92 + b * math.sin(i / n * 2 * math.pi)) for i in range(n + 1)]; fil(s, rond(138, 72), "#4A4740", 18); fil(s, rond(138, 72), "#8D897D", 6)
    s.pose(taille(teinter(prendre("pave-a-battre", large=120), BITUME, .9, .1), .6, 1), 58, 58, .2).pose(lueur(90, "#FFD766", .7), 64, 116, 0, "centre").pose(prendre("i:jeton", large=52, c1="#F2C23E", c2="#C98A1E", angle=20), 64, 92, .3)
    c = chariot(.55, 12).copy(); a = np.asarray(c).copy(); a[162:, 88:134, 3] = 0; s.pose(tourner(taille(Image.fromarray(a, "RGBA"), 1.24), 7), -46, 6, .5); return s.pose(teinter(prendre("touffe-herbe", large=90), "#7E9F4B", .5), 104, 14, .2)


def rideau_propre():
    """Le seul rideau de fer qui brille encore ; dessous, un fil de lumière."""
    W, P, H = 250, 70, 236; o = socle(W, P); s = Scene(); mur = matiere("#A29D92", 240, 220, 9, .12, taches=("#7E9E4C", .16)); pave(s, o, W, P, H, mur, mur, mur); n = 236; y = np.arange(n); l = .80 + .42 * ((y % 21) / 21) ** .7 - .55 * (y % 21 > 18); c = _rampe(rvb("#E9EFEC"), np.clip(l, 0, 2))
    fer = Image.fromarray(np.dstack([np.repeat(c[:, None, :], 220, 1), np.full((n, 220), 255)]).clip(0, 255).astype(np.uint8), "RGBA"); sur(s, o, W, P, H, "g", matiere("#2A1B10"), .11, .20, .89, 1); sur(s, o, W, P, H, "g", matiere("#FFC95E", force=.03), .13, .90, .87, 1, lum=1.12); sur(s, o, W, P, H, "g", fer, .13, .20, .87, .93, lum=1.04, bas=.05)
    t = a_part(s); x, y_, _ = o; pave(t, (x + 14, y_ + P - 6, H - 58), W - 28, 30, 36, matiere(ROUILLE, graine=4), matiere(ROUILLE, graine=5), matiere("#7E9E4C", graine=6)); coller(s, t, .4, 1); u, v = ecran((x + W * .5, y_ + P, 40)); s.pose(taille(boule(34, "#C8412E", .7), .7, 1), u, v, .3, "centre")
    return liane(s, [(150, 40), (166, 130), (120, 214), (60, 262), (-20, 316)], 8, 7, 3, 46)


RECETTES = {
    "friches-cassees-chari-vari": chari_vari, "friches-cassees-chari-vari~2": chari_vari_2, "friches-cassees-chari-vari~3": chari_vari_3, "friches-cassees-rayon-fraisier": rayon_fraisier, "friches-cassees-rayon-fraisier~2": rayon_fraisier_2, "friches-cassees-poteau-feu": poteau_feu, "friches-cassees-poteau-feu~2": poteau_feu_2,
    "friches-cassees-fines-herbes-folles": fines_herbes, "friches-cassees-fines-herbes-folles~2": fines_herbes_2, "friches-cassees-fines-herbes-folles~3": fines_herbes_3, "friches-cassees-prix-casses": prix_casses, "friches-cassees-prix-casses~2": prix_casses_2,
    "friches-cassees-maison-faite-maison": maison_faite_maison, "friches-cassees-chariot-bien-ordonne": chariot_bien_ordonne, "friches-cassees-emballage-perdu": emballage_perdu, "friches-cassees-nature-morte": nature_morte,
    "prunier-verbal": prunier_verbal, "mine-de-rien": mine_de_rien, "palettuvier": palettuvier,
    "friches-cassees--mur-pierres": lambda: parpaings(3), "friches-cassees--mur-pierres~2": muret_2, "friches-cassees--haie": haie, "friches-cassees--cloture": cloture, "friches-cassees--torche": torche,
    "friches-cassees--caisses": caisses, "friches-cassees--caisses~2": caisses_2, "friches-cassees--tonneau": tonneau,
    "secret-friches-cassees-roulette": roulette, "secret-friches-cassees-rideau": rideau_propre
}
