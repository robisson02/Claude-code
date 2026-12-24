"""Les Patacombes : un ossuaire de pommes de terre dorées, du calcaire clair, des germes pâles à bouts violets et un filet d'eau turquoise."""
from composer import *
from composer import _grain, _lisse, _rampe, _relief, _tsv
_s = importlib.util.spec_from_file_location("composes_caves", os.path.join(ICI, "composes", "caves-de-roquefort-knox.py")); _m = importlib.util.module_from_spec(_s); _s.loader.exec_module(_m)
image, tourner, tour, ecran, socle, matiere, chene, quad, a_part, coller, pave, ramure, forme, facette, larme, degrade, cadrer, noeud, nuage = (getattr(_m, n) for n in ("image", "tourner", "tour", "ecran", "socle", "matiere", "chene", "quad", "a_part", "coller", "pave", "ramure", "forme", "facette", "larme", "degrade", "cadrer", "noeud", "nuage"))

PATATE, PEAU, CHAIR, CALCAIRE, TURQUOISE, GERME, VIOLET, TERRE, FRITE, BRONZE, JUTE, BOIS = "#EAB960", "#A56C3A", "#FFF1C2", "#EADFC6", "#57B7B5", "#F0EBC8", "#9A6FC0", "#553820", "#F9CB4C", "#5FA091", "#DDBB74", "#A06B3E"


# ---------------------------------------------------------------------------------------------------------------------
# Les pièces du pays
# ---------------------------------------------------------------------------------------------------------------------
@functools.lru_cache(None)
def patate(l, h=None, graine=1, couleur=PATATE, taches=7):
    """Une pomme de terre : ses bosses, ses fossettes, son brillant."""
    h = h or l * .78; r = np.random.default_rng(graine); W, H = int(l) + 12, int(h) + 12; y, x = np.mgrid[0:H, 0:W]; u, v = (x - W / 2) / (l / 2), (y - H / 2) / (h / 2); t = np.arctan2(v, u); m = np.hypot(u, v) < .95 + .045 * np.sin(2 * t + r.uniform(0, 6)) + .030 * np.sin(3 * t + r.uniform(0, 6)); b = ndi.gaussian_filter(r.standard_normal((H, W)), l * .09)
    q = _relief(m, min(l, h) * .48) * _grain(H, W, graine, .06) * (1 + .05 * b / b.std()) + .20 * np.exp(-((u + .30) ** 2 + (v + .44) ** 2) / .07)
    for _ in range(taches): a, d, k = r.uniform(0, 6.28), r.uniform(.2, .78), r.uniform(.6, 1.1); p, o = u - d * math.cos(a), v - d * math.sin(a); q = q * (1 - .34 * np.exp(-(p / .10 / k) ** 2 - (o / .045 / k) ** 2)) + .10 * np.exp(-(p / .11 / k) ** 2 - ((o - .07) / .035 / k) ** 2)
    q = np.clip(q, 0, 2); w = (.45 * _lisse(.1, 1.1, v * .9 + u * .35))[..., None]; bas = rvb(couleur) * np.array([.74, .60, .50]); return contourner(image(_rampe(rvb(couleur), q) * (1 - w) + _rampe(bas, q) * w, ndi.gaussian_filter(m.astype(np.float32), .7) * 255), 2, "#3A2412", .9)


@functools.lru_cache(None)
def frite(L, e=30, graine=1, couleur=FRITE):
    """Une frite : deux faces, les bouts plus dorés."""
    r = random.Random(graine); j = lambda: r.uniform(-.05, .05) * e; p = [(-e / 2 + j(), 0), (e / 2 + j(), e * .10)] + [(e / 2 + j(), L * t) for t in (.35, .7)] + [(e / 2 + j(), L - e * .10), (-e / 2 + j(), L)] + [(-e / 2 + j(), L * t) for t in (.7, .35)]; im = degrade(degrade(forme(p, couleur, .16, graine, .05), "#D98C2B", .10, 0, .75), "#D98C2B", .90, 1, .75)
    a = np.asarray(im).astype(np.float32).copy(); x = np.arange(im.width) / im.width; a[..., :3] *= (1 - .22 * _lisse(.60, .66, x))[None, :, None]; return Image.fromarray(a.clip(0, 255).astype(np.uint8), "RGBA")


def piece(s, points, couleur, rayon=.12, graine=1, grain=.08, ombre=.38, rond=False):
    """Un morceau de matière à la forme voulue, posé où sont ses points ; rond : le contour passe en courbe par tous les points."""
    if rond: p = np.array(points + points[:1], float); f = _m.CubicSpline(np.arange(len(p)), p, bc_type="periodic"); points = [tuple(q) for q in f(np.linspace(0, len(p) - 1, 16 * len(p)))]
    c, b = (min(p[0] for p in points) + max(p[0] for p in points)) / 2, min(p[1] for p in points); return s.pose(forme([(x - c, y - b) for x, y in points], couleur, rayon, graine, grain), c, b, ombre)


def germe(s, points, e=13, couleur=GERME, bout=VIOLET, ombre=.3):
    """Un germe : pâle, tordu, violet au bout."""
    n = len(points); ramure(s, [[(x, y, e * (1.15 - .45 * i / (n - 1))) for i, (x, y) in enumerate(points)]], couleur, .06, .30, bouts=.9, ombre=ombre); return s.pose(boule(e * 1.15, bout, .5), *points[-1], .2, "centre")


def feuille(s, x, y, l, a, c="#7FC04E"): return s.pose(prendre("i:feuille", large=l, c1=c, c2="#4F8A3A", angle=a), x, y, .3, "centre")


def oeil(s, x, y, d, regard=(0, 0), cils=5, iris=TURQUOISE):
    """Un gros œil rond, l'iris couleur d'eau, et des germes en guise de cils."""
    for i in range(cils): a = math.radians(152 - 124 * i / max(1, cils - 1)); germe(s, [(x + math.cos(a) * d * k, y + math.sin(a) * d * k + (k - .4) * d * .10) for k in (.42, .60, .76)], d * .085, ombre=0)
    s.pose(boule(d, "#FFFDF2", .2), x, y, .4, "centre"); u, v = x + regard[0] * d * .20, y + regard[1] * d * .20; return s.pose(boule(d * .60, iris, .3), u, v, 0, "centre").pose(boule(d * .34, "#22150C", 0), u, v, 0, "centre").pose(boule(d * .15, "#FFFFFF", 0), u - d * .10, v + d * .12, 0, "centre")


def dort(s, x, y, d, encre="#3A2212"): return fil(s, [(x - d / 2, y + d * .16), (x - d * .2, y - d * .10), (x + d * .2, y - d * .10), (x + d / 2, y + d * .16)], encre, d * .17)      # un œil fermé


def tete(l, graine=1, cote=0, bouche="o", couleur=PATATE, h=None):
    """Une tête de patate : deux orbites creuses, une lueur au fond, et une bouche qui a quelque chose à dire."""
    s = Scene(int(l * 1.6), int(l * 1.5)); s.oy = s.im.height // 2; n = "#2A180C"; c = cote * l * .13; s.pose(patate(l, h or l * .86, graine, couleur, 3), 0, 0, 0, "centre")
    for e in (-1, 1): s.pose(taille(boule(l * .23, n, 0), 1.14, 1), c + e * l * .155, l * .07, 0, "centre").pose(boule(l * .065, "#FFF4D0", 0), c + e * l * .155 + cote * l * .045, l * .08, 0, "centre")
    if bouche == "o": s.pose(boule(l * .19, "#C27A34", .4), c * 2.0, -l * .175, .2, "centre").pose(boule(l * .085, n, 0), c * 2.1, -l * .175, 0, "centre")
    if bouche == "dents": [s.pose(taille(boule(l * .085, "#FFF4D0", 0), 1.2, 1), c + i * l * .085, -l * .19, .3, "centre") for i in (-1.5, -.5, .5, 1.5)]
    if bouche == "oh": s.pose(taille(boule(l * .14, n, 0), 1.3, 1), c, -l * .19, 0, "centre")
    return s.im.crop(s.im.getbbox())


def terreau(s, *l, graine=1):
    """Des mottes de terre noire : (x, y, largeur)…"""
    for i, (x, y, d) in enumerate(l): s.pose(patate(d, d * .66, 50 + graine + i, "#7A5232", 9), x, y, .35)
    return s


def calcaire(w=220, h=160, graine=1, couleur=CALCAIRE): return image(_rampe(rvb(couleur), np.clip(_grain(h, w, graine, .10) * (1 - .30 * _lisse(1.3, 2.0, (lambda b: b / b.std())(ndi.gaussian_filter(np.random.default_rng(graine).standard_normal((h, w)), 3)))), 0, 2)), np.full((h, w), 255))
def pierre(profil, graine=1, **k): return tour(profil, CALCAIRE, .42, graine, .12, **k)


def plaque(s, o, l, p, h, face, im, a0, b0, a1, b1, **k):
    """Une image à plat sur une face d'un pavé : 'g' (la grande, à gauche) ou 'd' ; a et b en parts de la largeur et de la hauteur."""
    x, y, z = o; f = (lambda a, b: (x + l * a, y + p, z + h * b)) if face == "g" else (lambda a, b: (x + l, y + p * (1 - a), z + h * b)); return quad(s, [f(a0, b1), f(a1, b1), f(a1, b0), f(a0, b0)], im, bas=0, arete=0, **k)


def ossuaire(s, colonnes, P=104, pas=78, haut=58, graine=1, tetes={}):
    """Un mur de patates bien rangées. colonnes : le nombre de rangs de chacune ; tetes[(colonne, rang)] : ce qui remplace une patate de devant (image, décalage x, y), ou None pour laisser la place."""
    W = len(colonnes) * pas; x, y, _ = socle(W, P); noir = matiere("#3A2616", graine=3); r = random.Random(graine); m = lambda p: s.pose(patate(round(pas * r.uniform(.95, 1.06)), round(haut * r.uniform(.98, 1.12)), r.randrange(60), (PATATE, "#D9A24E", "#F2CB7C")[r.randrange(3)], 6), *ecran(p), .5, "centre")
    for c, n in enumerate(colonnes):
        suivant = (*colonnes, 0)[c + 1]; pave(s, (x + c * pas + 12, y + 14, 0), pas - 18, P - 22, n * haut - 14, noir, trait=0, ombre=0)
        for j in (.26, .74): m((x + (c + .5) * pas, y + P * j, n * haut - 4))
        for k in range(suivant, n): [m((x + (c + 1) * pas - 6, y + P * j, (k + .5) * haut)) for j in (.24, .72)]
        for k in range(n): (c, k) in tetes or m((x + (c + .5 + .5 * (k % 2) * (suivant > k)) * pas, y + P, (k + .5) * haut))
    for (c, k), q in tetes.items(): u, v = ecran((x + (c + .5 + .5 * (k % 2)) * pas, y + P + 6, (k + .5) * haut)); q and s.pose(q[0], u + q[1], v + q[2], .6, "centre")
    return s


# ---------------------------------------------------------------------------------------------------------------------
# Les obstacles
# ---------------------------------------------------------------------------------------------------------------------
def mur_mur():
    """Le mur-mur : deux patates s'y racontent quelque chose, et tout le rang tend l'oreille."""
    s = Scene(); ossuaire(s, (4, 4, 4, 4), graine=3, tetes={(1, 2): (tete(122, 4, 1, "o", "#F6D084"), -34, 10), (2, 2): (tete(118, 9, -1, "oh", "#F6D084"), 30, -8)}); ramure(s, [[(-128, 168, 15), (-104, 152, 14), (-80, 162, 12)]], GERME, .05, .3, bouts=.9); feuille(s, -62, 178, 54, 28, "#8ED152"); germe(s, [(-96, 296), (-104, 326), (-84, 350)]); germe(s, [(-80, 292), (-66, 314), (-72, 334)], 10); germe(s, [(70, 236), (84, 262), (74, 286)], 11); return terreau(s, (-120, 34, 46), (-30, -20, 60), (60, 0, 44))


def oreille(h, sens=1, couleur="#F2C470"):
    """Une oreille en tranche de patate."""
    s = Scene(int(h * 1.6), int(h * 1.5)); s.oy = s.im.height - 8; piece(s, [(-sens * h * .10, h * .04), (sens * h * .16, h * .10), (sens * h * .40, h * .48), (sens * h * .34, h * .88), (sens * h * .02, h * .98), (-sens * h * .20, h * .60)], couleur, .22, 3, .05, 0, True)
    fil(s, [(sens * h * .20, h * .66), (sens * h * .10, h * .80), (-sens * h * .04, h * .66), (sens * h * .10, h * .48), (sens * h * .02, h * .30)], "#A8662C", h * .07); return s.im.crop(s.im.getbbox())


def mur_a_oreilles():
    """Les murs ont des oreilles : celui-ci en a deux, et il n'en perd pas une miette."""
    s = Scene(); ossuaire(s, (4, 4, 4, 4), graine=11, tetes={(1, 1): None}); x, y = -8, 146
    for e in (-1, 1): s.pose(oreille(128, e), x + e * 96, y - 34, .5)
    s.pose(tete(178, 22, 1, "", h=146), x, y, .55, "centre"); fil(s, [(x + 6, y - 40), (x + 26, y - 46), (x + 50, y - 38)], "#2A180C", 8)
    for e, k in ((-1, 0), (1, 8)): fil(s, [(x + 22 + e * 28 - 20, y + 46 + k), (x + 22 + e * 28 + 18, y + 52 + k)], "#7A4A20", 9)
    germe(s, [(64, 246), (82, 274), (70, 300)], 12); return terreau(s, (-124, 36, 50), (4, -26, 56))


def mur_pirate():
    """Le coin des ancêtres : le crâne, et deux frites croisées dessous."""
    s = Scene(); ossuaire(s, (5, 4, 3, 2), graine=7, tetes={(1, 1): None, (1, 0): None, (2, 1): None}); x, y = -30, 128
    for a in (-52, 52): s.pose(tourner(frite(236, 40, 60 + a), a), x, y - 46, .55, "centre")
    s.pose(tete(150, 31, 0, "dents", "#F7D68A"), x, y + 22, .55, "centre"); u = tour([(19, 0), (20, 46), (17, 52)], "#FFF6DE", .4); s.pose(lueur(210, "#FFB84A", .55), 106, 176, 0, "centre"); s.pose(u, 106, 108, .4).pose(prendre("fx-flamme", haut=56), 106, 158, 0); return terreau(s, (-140, 40, 48), (-52, -8, 54), (30, -24, 46))


def disque(r, graine=1): return tour([(r * .96, 0), (r, 5), (r * .96, 11)], "#FFE9AE", .42, graine, .08)
def vertebre(r, h, graine=1, couleur=PATATE):
    """Une vertèbre : une patate aplatie, une bosse de chaque côté, une devant."""
    s = Scene(int(r * 4), int(h + r * 2)); s.oy = s.im.height - int(r * .8)
    for e in (-1, 1): s.pose(patate(r * .78, h * .92, graine + 20 + e, couleur, 3), e * r * 1.05, h * .06 + r * .30, .3)
    s.pose(tour([(r * .78, 0), (r * .98, h * .22), (r * 1.02, h * .55), (r * .84, h)], couleur, .42, graine, .14, brillant=.24), 0, 0, .4).pose(patate(r * .52, h * .78, graine + 7, couleur, 2), 0, h * .02, .4); return s.im.crop(s.im.getbbox())


def guirlande(s, *arcs):
    """Des germes qui s'enroulent, avec leurs feuilles : chaque arc va de gauche à droite."""
    for i, (y, l, m) in enumerate(arcs):
        p = [(-l, y), (-l * .5, y + m * .10 - 12), (0, y + m * .34 - 16), (l * .5, y + m * .66 - 12), (l, y + m)]; ramure(s, [[(a, b, 13) for a, b in p]], "#C9D48A", .08, .3, bouts=.9)
        for k, (a, b) in enumerate(p[1:]): feuille(s, a, b + (16 if k % 2 else -16), 50, (20, 200, -30, 60)[(i + k) % 4])
    return s


def colonne_vertebrale():
    """La colonne vertébrale du pays : sept vertèbres de patate, et elle se tient droite, elle."""
    s = Scene(); s.pose(pierre([(112, 0), (116, 10), (114, 26), (94, 36), (98, 50), (86, 60)], 2), 0, 0); y = 62
    for i in range(7): x = 13 * math.sin(i * .95); s.pose(vertebre(74 - 1.4 * i, 44, 3 + 5 * i, (PATATE, "#E5AE50")[i % 2]), x, y, .5); y += 46; i < 6 and s.pose(disque(56 - i, i), x * .9, y + 1, .3); y += 6
    guirlande(s, (112, 92, 78), (262, 84, 74)); s.pose(pierre([(62, 0), (84, 16), (100, 30), (104, 40), (104, 62)], 4), 0, y - 6, .5); s.pose(tour([(105, 0), (105, 12)], TURQUOISE, .42, 3, brillant=.3), 0, y + 16, .2).pose(pierre([(104, 0), (104, 20)], 5), 0, y + 30, 0); return terreau(s, (-96, -8, 52), (84, -18, 60))


def sans_dessus(im, r, k=.42):
    """Un objet tourné dont on enlève le plat du haut : une bande, un bord de cornet."""
    a = np.asarray(im).copy(); y, x = np.mgrid[0:im.height, 0:im.width]; a[(y < 3 + k * r) | (((x - im.width / 2) / r) ** 2 + ((y - 3 - k * r) / (k * r)) ** 2 < 1), 3] = 0; return contourner(Image.fromarray(a, "RGBA"), 2)


def colonne_deplacee():
    """Un disque a glissé. Le médecin a dit : une bande, une béquille, et surtout, ne plus rien porter."""
    s = Scene(); s.pose(pierre([(112, 0), (116, 10), (114, 26), (94, 36), (98, 50), (86, 60)], 7), 0, 0); y = 62; X = (0, 4, -2, 50, -16, -24, -28)
    for i in range(7):
        s.pose(vertebre(74 - 1.4 * i, 44, 40 + 5 * i, (PATATE, "#E5AE50")[i % 2]), X[i], y, .5); y += 46
        if i == 5: s.pose(sans_dessus(tour([(84, 0), (88, 10), (87, 68), (83, 80)], "#FBF6EA", .42, 4, .10, lambda a, z, r, l, c: c * (1 - .22 * (np.abs((z + 10 * np.sin(a * 2 + 1)) % 20 - 10) < 1.5))[..., None], trait=0), 84), -22, y - 118, .5); s.pose(taille(boule(24, TURQUOISE), .7, 1.2), 14, y - 74, .3, "centre")
        i < 6 and s.pose(disque(56 - i, i + 9), X[i] * .9, y + 1, .3); y += 6
    s.pose(tourner(pierre([(62, 0), (84, 16), (100, 30), (104, 40), (104, 62)], 9), 9), -34, y - 12, .5); ramure(s, [[(118, 206, 15), (132, 120, 15), (144, 50, 17), (148, 2, 17)], [(188, 210, 15), (168, 120, 15), (146, 50, 15)]], BOIS, bouts=.9); fil(s, [(131, 134), (171, 134)], BOIS, 13); fil(s, [(106, 212), (152, 206), (198, 216)], "#F4EAD2", 25); return terreau(s, (-96, -8, 52), (70, -20, 58))


def gratin(s, points, graine=1, pend=46, n=6, ep=34, ombre=.5):
    """Une croûte de gratin posée sur ces quatre points (fond, droite, devant, gauche) : elle bombe, elle dore, elle déborde devant."""
    X, Y = zip(*points); x0, y1 = min(X) - 30, max(Y) + 34; W, H = int(max(X) - x0 + 30), int(y1 - min(Y) + pend + 34); g = Image.new("L", (W, H)); D = ImageDraw.Draw(g); q = [(x - x0, y1 - y) for x, y in points]; D.polygon(q, fill=255); D.line(q + q[:2], fill=255, width=ep, joint="curve"); r = random.Random(graine)
    for a, b in ((q[3], q[2]), (q[2], q[1])):
        for i in range(n): t = (i + r.uniform(.25, .75)) / n; x, y, L, e = a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, r.uniform(.15, 1) * pend, r.uniform(12, 19); D.line((x, y, x, y + L), fill=255, width=int(2 * e)); D.ellipse((x - e, y + L - e, x + e, y + L + e), fill=255)
    m = ndi.gaussian_filter(np.asarray(g).astype(np.float32) / 255, 4) > .5; R = np.random.default_rng(graine); b = lambda k: (lambda v: v / v.std())(ndi.gaussian_filter(R.standard_normal((H, W)), k)); c1, c2, c3 = b(19), b(8), b(3.2); gy, gx = np.gradient(c2 * 8 + c3 * 2.4); l = np.clip(_relief(m, 24) * _grain(H, W, graine, .07) + .22 * np.clip(gx * .6 + gy * .8, -1.6, 1.6), .1, 2)
    d, k = _lisse(-.9, .5, c1 + .35 * c2)[..., None], _lisse(.9, 1.9, c1 + .55 * c2)[..., None]; c = _rampe(rvb("#FCE49C"), l) * (1 - d) + _rampe(rvb("#F0A936"), l) * d; c = c * (1 - k) + _rampe(rvb("#A8571E"), l) * k; return s.pose(contourner(image(c, ndi.gaussian_filter(m.astype(np.float32), .7) * 255), 2, "#3F2410"), x0 + W / 2, y1 - H, ombre)


def bas_relief(n=3, w=360, h=110):
    """Le flanc du sarcophage : des niches, et dans chacune une patate qui repose en paix."""
    s = Scene(w, h); s.oy = h; s.im.paste(calcaire(w, h, 5), (0, 0)); s.pose(taille(calcaire(w, 60, 6, TURQUOISE), .20, 1), 0, h * .84, 0)
    for i in range(n): x = (i + .5) * w / n - w / 2; piece(s, [(x - 38, 8), (x + 38, 8), (x + 38, 50)] + [(x + 38 * math.cos(t), 48 + 34 * math.sin(t)) for t in np.linspace(0, math.pi, 14)], "#8E7D60", .04, 2, .05, 0); s.pose(patate(54, 44, 4 + i, "#F5ECD4", 0), x, 16, .4); [dort(s, x + e * 11, 40, 12, "#8E7D60") for e in (-1, 1)]
    return s.im


def cuve(s, l, p, h):
    """La cuve de calcaire, sur son socle."""
    o = x, y, _ = socle(l, p); pave(s, (x - 9, y - 9, 0), l + 18, p + 18, 16, calcaire(300, 30, 2), calcaire(150, 30, 3), calcaire(300, 150, 4)); pave(s, (x, y, 16), l, p, h, bas_relief(3), bas_relief(1, 130, 110), calcaire(300, 150, 6)); return x, y


def gratincophage():
    """Un sarcophage scellé au gratin : personne n'a jamais retrouvé le couvercle, mais tout le monde a sa cuillère."""
    s = Scene(); l, p, h = 300, 136, 104; x, y = cuve(s, l, p, h); z = h + 22; gratin(s, [ecran(v) for v in ((x, y, z), (x + l, y, z), (x + l, y + p, z), (x, y + p, z))], 5, 58)
    u, v = ecran((x + l * .50, y + p * .46, z)); ramure(s, [[(u + 2, v - 6, 62), (u + 10, v + 34, 66), (u + 20, v + 66, 30), (u + 34, v + 112, 19), (u + 58, v + 196, 25)]], "#C08650", .14, .3, bouts=.9, ombre=.5); piece(s, [(u - 14, v + 6), (u + 4, v + 2), (u + 24, v + 12), (u + 30, v + 40), (u + 14, v + 58), (u - 6, v + 38)], "#8A5A34", .5, 2, .05, 0, True)
    gratin(s, [(u + 8, v + 14), (u + 48, v - 2), (u + 2, v - 22), (u - 44, v - 2)], 8, 12, 3, 24, .4); return terreau(s, (-128, 34, 44), (96, 4, 48))


def gratin_dort():
    """Celui-ci sert encore : la couverture est tiède, et les chaussons attendent."""
    s = Scene(); l, p, h = 300, 136, 90; x, y = cuve(s, l, p, h); z = h + 16; t = a_part(s); quad(t, [(x + 14, y + 14, z), (x + l - 14, y + 14, z), (x + l - 14, y + p - 14, z), (x + 14, y + p - 14, z)], matiere("#4A3624"), lum=.6); coller(s, t, 0, 0); u, v = ecran((x + 54, y + p * .5, z)); s.pose(taille(prendre("i:tissu", large=132, c1="#FBF6EA", c2=TURQUOISE), 1), u - 4, v - 30, .4)
    q = Scene(500, 500); q.pose(patate(150, 122, 12, PATATE, 4), 0, 0, 0); [dort(q, e * 27 + 6, 62, 30) for e in (-1, 1)]; fil(q, [(-6, 36), (6, 32), (18, 37)], "#3A2212", 6); q.pose(tourner(prendre("h:bonnet-avant", large=122, c1=TURQUOISE, c2="#FBF6EA"), 16), -26, 60, .35); s.pose(q.im.crop(q.im.getbbox()), u + 22, v - 6, .5)
    gratin(s, [ecran(v) for v in ((x + l * .42, y - 2, z + 16), (x + l + 2, y - 2, z + 8), (x + l + 2, y + p + 2, z + 8), (x + l * .42, y + p + 2, z + 16))], 9, 46, 4); return s.pose(prendre("i:chaussons", haut=70, c1=TURQUOISE, c2="#FBF6EA"), -78, -4, .4)


# ---------------------------------------------------------------------------------------------------------------------
# Les ambiances
# ---------------------------------------------------------------------------------------------------------------------
def patates_a_l_oeil():
    """Trois patates, trois yeux, et pas une ne regarde au même endroit."""
    s = Scene(); terreau(s, (-120, 20, 60), (122, 10, 66)); s.pose(patate(176, 156, 3), 0, 70, .4); oeil(s, 0, 158, 96, (0, .6)); s.pose(patate(168, 138, 8), -88, 0, .5); oeil(s, -92, 78, 92, (-.8, .1)); s.pose(patate(160, 134, 14), 86, -6, .5); oeil(s, 90, 70, 88, (.8, -.1)); return terreau(s, (-8, -24, 56), (42, -28, 38))


def patate_a_cinq_yeux():
    """Une patate pleine d'yeux. On ne la double pas dans la file."""
    s = Scene(); terreau(s, (-130, 14, 66), (136, 8, 60)); s.pose(patate(300, 220, 6), 0, 0, .4)
    for x, y, d, r in ((-72, 142, 66, (-.6, .5)), (18, 164, 58, (.1, .8)), (86, 122, 72, (.8, .2)), (-20, 88, 96, (0, 0)), (-104, 72, 46, (-.9, -.2))): oeil(s, x, y, d, r, 4)
    return terreau(s, (-44, -24, 60), (30, -26, 44))


def patate_d_un_oeil():
    """Elle ne dort que d'un œil."""
    s = Scene(); terreau(s, (-122, 16, 62), (128, 6, 70)); s.pose(patate(250, 206, 17), 0, 0, .4); dort(s, -50, 92, 66); oeil(s, 48, 98, 84, (.7, .3), 5); fil(s, [(-16, 44), (2, 38), (20, 46)], "#3A2212", 9); return s.pose(tourner(prendre("h:bonnet-avant", large=150, c1=TURQUOISE, c2="#FBF6EA"), 14), -48, 124, .4)


def anglaise(L, r=20, w=26, tours=3, penche=0, graine=1):
    """Une épluchure en tire-bouchon : la peau dehors, la chair dedans."""
    K = 3; H, W = int(L + 2 * r + w + 12), int(2 * r + abs(penche) + 24); im = Image.new("RGBA", (W * K, H * K)); D = ImageDraw.Draw(im); n = int(tours * 44); P = []
    for i in range(n + 1): t = i / n; a = t * tours * 6.2832 + graine; k = (.75 + .5 * t) * (1 - .55 * _lisse(.9, 1, t)); P.append((W / 2 - penche / 2 + penche * t + r * k * math.cos(a), r * .5 + 4 + t * L + r * .42 * math.sin(a), math.sin(a), math.cos(a), w * k))
    for devant in (False, True):
        for i in range(n):
            (x, y, si, co, e), (X, Y, _, _, E) = P[i], P[i + 1]
            if (si >= 0) != devant: continue
            c = rvb("#C98F48" if devant else "#FFEDB8") * (.86 - .26 * co if devant else .82 + .10 * co); D.polygon([(x * K, y * K), (X * K, Y * K), (X * K, (Y + E) * K), (x * K, (y + e) * K)], fill=tuple(int(min(255, v)) for v in c) + (255,))
            if devant: D.line((x * K, y * K, X * K, Y * K), fill=(255, 236, 180, 255), width=K * 3)
    return contourner((lambda o: o.crop(o.getbbox()))(im.resize((W, H), Image.LANCZOS)), 2, "#4A2A12", .9)


def urne(graine=1):
    """L'urne vernissée, sa vague turquoise autour du ventre."""
    def email(a, z, r, l, c): v = (z - 96) / 17 + .55 * np.sin(a * 9); b = (np.abs(z - 96) < 30)[..., None]; c = np.where(b, _rampe(rvb("#F2E4C0"), l), c); c = np.where((b[..., 0] & (v < .1))[..., None], _rampe(rvb(TURQUOISE), l), c); return c * (1 - .5 * np.exp(-((np.abs(z - 96) - 30) / 2.2) ** 2))[..., None]
    return tour([(48, 0), (52, 8), (36, 22), (70, 58), (88, 96), (78, 134), (54, 160), (52, 170), (64, 182), (64, 190)], "#A95B30", .40, graine, .06, email, "#3A2212", .5)


def epluchurne():
    """L'épluchurne : tout ce qui reste d'une purée, coiffé avec soin."""
    s = Scene(); s.pose(urne(2), 0, 0, .3)
    for x, y, L, r, w, p, g in ((-20, 176, 44, 20, 22, -14, 2), (24, 178, 40, 22, 22, 16, 4), (0, 184, 50, 20, 22, 4, 1)): s.pose(anglaise(L, r, w, 2, p, g), x, y, .4)
    for x, y, L, p, g in ((-64, 84, 98, -34, 1), (66, 62, 116, 38, 3), (-24, 112, 76, -8, 5), (30, 106, 82, 10, 2)): s.pose(anglaise(L, 17, 24, 3, p, g), x, y, .5)
    return s


def epluchurne_renversee():
    """Celle-ci penche : trop de frisettes d'un seul côté."""
    s = Scene()
    for x, y, L, p, a, g in ((104, 8, 96, 8, 80, 1), (60, -8, 90, -8, 96, 4)): s.pose(tourner(anglaise(L, 18, 25, 3, p, g), a), x, y, .4)
    s.pose(tourner(urne(5), -38), -36, -8, .4)
    for x, y, L, p, a, g in ((52, 96, 92, 8, 18, 2), (88, 70, 104, 14, 30, 3), (104, 128, 64, 0, 62, 5), (24, 112, 70, -6, 4, 6)): s.pose(tourner(anglaise(L, 18, 25, 3, p, g), a), x, y, .45)
    return s.pose(tourner(anglaise(80, 18, 25, 3, 4, 7), 84), 34, -30, .4)


# ---------------------------------------------------------------------------------------------------------------------
# Le village
# ---------------------------------------------------------------------------------------------------------------------
def hublot(s, x, y, d):
    """Une fenêtre ronde, son feu derrière, ses deux rideaux de jute."""
    s.pose(lueur(round(d * 2.2), "#FFC95A", .45), x, y, 0, "centre").pose(boule(d, "#8A5A34", .3), x, y, .4, "centre").pose(boule(d * .80, "#FFDC7A", .2), x, y, 0, "centre")
    for e in (-1, 1): piece(s, [(x + e * d * .38, y - d * .16), (x + e * d * .22, y - d * .24), (x + e * d * .08, y + d * .34), (x + e * d * .30, y + d * .26)], JUTE, .3, 2, .1, .2)
    return s


def maison_en_robe_des_champs():
    """La maison en robe des champs : une énorme patate au four, la peau ouverte sur la purée, et une cordelette pour ne pas prendre froid."""
    s = Scene(1000, 900); s.pose(patate(590, 440, 6, PEAU, 34), 0, 0, .3); s.pose(lueur(420, "#FFD070", .5), 0, 170, 0, "centre")
    piece(s, [(-122, 10), (-70, 112), (-24, 206), (-56, 292), (-98, 356), (98, 356), (56, 292), (24, 206), (70, 112), (122, 10)], CHAIR, .10, 5, .12, .2)
    for e in (-1, 1):
        piece(s, [(e * 24, 206), (e * 60, 284), (e * 100, 356), (e * 160, 330), (e * 118, 268), (e * 70, 228)], "#E7B873", .14, 3, .12, .5); piece(s, [(e * 24, 206), (e * 70, 112), (e * 122, 10), (e * 176, 26), (e * 140, 120), (e * 76, 196)], "#E7B873", .14, 4, .12, .5); hublot(s, e * 204, 236, 80)
    piece(s, [(-54, 6), (54, 6), (54, 92)] + [(54 * math.cos(t), 90 + 52 * math.sin(t)) for t in np.linspace(0, math.pi, 20)] + [(-54, 92)], "#8A5A34", .06, 2, .05, .4); piece(s, [(-43, 8), (43, 8), (43, 92)] + [(43 * math.cos(t), 88 + 42 * math.sin(t)) for t in np.linspace(0, math.pi, 20)] + [(-43, 92)], TURQUOISE, .05, 3, .10, .1)
    for x in (-14, 14): fil(s, [(x, 12), (x, 124)], "#2F7F80", 4)
    s.pose(boule(15, "#F3C548"), 28, 66, .4, "centre"); s.pose(boule(60, "#FFDC7A", .2), 0, 292, .4, "centre"); fil(s, [(-28, 292), (28, 292)], "#8A5A34", 7); fil(s, [(0, 264), (0, 320)], "#8A5A34", 7)
    fil(s, [(-272, 224), (-150, 190), (0, 200), (150, 190), (272, 224)], JUTE, 24); noeud(s, 0, 200, 92, JUTE)
    s.pose(nuage(104, "#F6ECD8"), 124, 566, 0); s.pose(nuage(58, "#F6ECD8"), 100, 532, 0); s.pose(tour([(170, 0), (176, 8), (168, 20), (112, 76), (54, 112), (12, 122)], "#B4CBCD", .40, 5, .08, lambda a, z, r, l, c: c * (1 + .13 * np.sin(a * 19 + np.sin(z / 9)))[..., None], brillant=.5), 0, 344, .5); s.pose(tour([(27, 0), (27, 78), (35, 84), (35, 100)], "#8FA9AC", .42, 3, .10), 74, 420, .4)
    germe(s, [(-190, 362), (-214, 404), (-196, 440)], 15); germe(s, [(-176, 366), (-160, 398), (-170, 420)], 12); feuille(s, -232, 404, 60, 100); return s.pose(prendre("i:chaussons", haut=70, c1="#C8574A", c2="#FBF6EA"), 104, -18, .4)


def cornet_de_lueurs():
    """Le cornet de lueurs : des frites si dorées qu'on lit le journal dessous."""
    s = Scene(700, 1000); fer = "#5C7476"; s.pose(tour([(66, 0), (68, 12), (46, 24), (26, 44), (18, 62)], fer, .40, 2, .06, brillant=.4), 0, 0); ramure(s, [[(0, 54, 26), (0, 200, 24), (0, 330, 24)]], fer, .1, .4, bouts=.9, motif=lambda a, t, l: l * (1 + .30 * np.sin(t / 9 + a / 5))); s.pose(tour([(30, 0), (34, 8), (28, 16)], "#D9A441", .40, brillant=.4), 0, 306, .3)
    s.pose(lueur(520, "#FFB43C", .85), 0, 560, 0, "centre"); s.pose(tour([(100, 0), (104, 6)], "#A86A28", .36), 0, 488, 0)
    for x, y, L, a, g in ((-66, 520, 196, 17, 1), (66, 520, 188, -18, 2), (-24, 530, 226, 6, 3), (30, 530, 214, -7, 4), (-84, 500, 146, 25, 5), (84, 500, 142, -26, 6), (-46, 500, 182, 11, 7), (46, 500, 172, -12, 8), (0, 494, 200, 1, 9)): s.pose(tourner(frite(L, 40, g, "#FFD958"), a), x, y - 16, .35)
    treillis = lambda a, z, r, l, c: np.where(((np.abs((a * 5 + z / 24) % 2 - 1) < .24) | (np.abs((a * 5 - z / 24) % 2 - 1) < .24))[..., None], _rampe(rvb(TURQUOISE), l), c); s.pose(sans_dessus(tour([(12, 0), (18, 8), (100, 196), (106, 206)], "#F8EBCB", .36, 3, .06, treillis, trait=0), 105, .36), 0, 318, .3); s.pose(lueur(300, "#FFCB55", .35), 0, 600, 0, "centre")
    for x, y, d in ((-70, 640, 15), (10, 706, 13), (72, 616, 16), (-6, 600, 14), (-34, 672, 12), (44, 664, 13)): s.pose(tourner(prendre("i:sucre-cube", haut=d * 1.5, c1="#FFFFFF", c2="#EAF6F6"), x), x, y, .2, "centre")
    s.pose(frite(66, 24, 11).rotate(74, Image.BICUBIC, expand=True), -62, -16, .4); return s


# ---------------------------------------------------------------------------------------------------------------------
# Les récoltes
# ---------------------------------------------------------------------------------------------------------------------
def germes_de_discorde():
    """Deux germes de la même patate, et ils ne se parlent plus : ils se tapent."""
    s = Scene(); terreau(s, (-104, 6, 72), (106, 0, 66)); s.pose(patate(224, 160, 9), 0, -6, .4); terreau(s, (-52, -26, 70), (30, -30, 62), graine=4)
    for e in (-1, 1): ramure(s, [[(e * 34, 118, 34), (e * 86, 190, 32), (e * 92, 268, 34), (e * 48, 330, 44)]], GERME, .05, .3, bouts=.9)
    for e in (-1, 1):
        x, y = e * 46, 334; s.pose(taille(boule(74, VIOLET, .4), 1.15, 1), x, y, .4, "centre"); fil(s, [(x - e * 26, y + 8), (x + e * 16, y + 24)], "#2C1838", 8)
        for k in (-22, 8): s.pose(taille(boule(19, "#FFFDF2", 0), 1.2, 1), x + e * k * .8 - e * 4, y + 2, 0, "centre").pose(boule(9, "#2C1838", .5), x + e * k * .8 - e * 8, y, 0, "centre")
        fil(s, [(x - e * 24, y - 24), (x - e * 8, y - 18), (x + e * 8, y - 25)], "#2C1838", 6); ramure(s, [[(e * 88, 236, 14), (e * 60, 236, 13), (e * 34, 262, 12)]], "#B9D27C", .05, .3, bouts=.9); feuille(s, e * 22, 268, 78, 40 + 100 * (e > 0), "#8ED152"); feuille(s, e * 128, 224, 96, (200, -20)[e > 0], "#7FC04E")
    z = Image.new("RGBA", (160, 160)); D = ImageDraw.Draw(z); D.polygon([(80 + (74 if i % 2 else 34) * math.cos(i * math.pi / 8), 80 + (74 if i % 2 else 34) * math.sin(i * math.pi / 8)) for i in range(16)], fill=(255, 214, 84, 255)); return s.pose(contourner(z.resize((84, 84), Image.LANCZOS), 2), 0, 392, .2, "centre")


def cristal(s, x, y, l, h, toit, g=1):
    """Une chapelle de sel : trois pans, un toit pointu, une niche couleur d'eau."""
    X, B = [x + l * k for k in (-.5, -.24, .28, .5)], [y + l * k for k in (.13, 0, 0, .13)]; som = (x + l * .02, y + h + toit); sel = lambda n: matiere("#F1F8F8", 120, 160, g + n, .09); bas = lambda im: degrade(im, "#7CC9C8", .35, 1.0, .55)
    for i, (m, r) in enumerate(((1.06, 1.14), (.97, 1.05), (.74, .84))): facette(s, [(X[i], B[i]), (X[i + 1], B[i + 1]), (X[i + 1], B[i + 1] + h), (X[i], B[i] + h)], bas(sel(i)), m, "#2E4A52"); facette(s, [(X[i], B[i] + h), (X[i + 1], B[i + 1] + h), som], sel(i + 3), r, "#2E4A52")
    c, w = x + l * .02, l * .15; piece(s, [(c - w, y + h * .10), (c + w, y + h * .10), (c + w, y + h * .42), (c, y + h * .66), (c - w, y + h * .42)], "#1F6A70", .1, 2, .03, 0); return s.pose(lueur(round(l * .7), "#9FF3EC", .75), c, y + h * .30, 0, "centre")


def sel_pulcre():
    """Le sel-pulcre : trois cristaux qui se sont pris pour des chapelles."""
    s = Scene(); s.pose(lueur(420, "#8FE8E2", .35), 0, 150, 0, "centre"); s.pose(patate(370, 110, 5, "#6E6A64", 6), 0, -34, .4); cristal(s, -98, 34, 108, 96, 66, 2); cristal(s, 104, 28, 114, 112, 72, 5); cristal(s, 0, 10, 146, 176, 112, 9)
    for x, y, d, a in ((-150, 4, 44, 10), (-64, -10, 38, -20), (70, -14, 46, 14), (152, 6, 36, -8)): s.pose(tourner(prendre("i:sucre-cube", haut=d, c1="#FFFFFF", c2="#CFEDEC"), a), x, y, .35)
    return s


def vis(L, R, tours=8, couleur="#C3D3D8"):
    """Une vis sans fin, la pointe à droite."""
    W, H = int(L + 10), int(2.6 * R + 10); y, x = np.mgrid[0:H, 0:W].astype(np.float32); u, v = (x - 5) / L, (y - H / 2) / R; c = 1 - .88 * np.clip(u, 0, 1) ** 2.6; ph = 6.2832 * tours * u; m = (np.abs(v) < c * (1.0 + .13 * np.cos(ph + .9 * np.sign(v)))) & (u > 0) & (u < 1); w = np.clip(v / np.maximum(c, .05), -1, 1); f = np.cos(ph + .9 * w); f = np.sign(f) * np.abs(f) ** .6
    l = (.62 + .62 * np.sqrt(np.clip(1 - (w + .35) ** 2 / 1.9, 0, 1))) * (1 + .46 * f) + .35 * np.exp(-((w + .42) / .16) ** 2) * (f > .1) - .35 * _lisse(.4, 1, w); return contourner(image(_rampe(rvb(couleur), np.clip(l, .12, 2)), ndi.gaussian_filter(m.astype(np.float32), .7) * 255), 2)


def ecrevisse_sans_fin():
    """L'écrevisse-sans-fin : elle recule en tournant, et elle ne s'arrête jamais."""
    s = Scene(); bleu, clair = "#6E9CC4", "#8FD0D6"; s.pose(flaque(360, "#7CCFD0", 96, 4), 0, -40, 0); s.pose(patate(250, 96, 11, "#CDBF9F", 5), -14, -14, .4); s.pose(tourner(vis(262, 44, 8), 27), 122, 74, .4)
    for i, (x, y, d) in enumerate(((52, 88, 104), (24, 82, 112))): s.pose(taille(boule(d, bleu, .5), .94, .62), x, y - 26, .4)
    for x in (-54, -18, 18): ramure(s, [[(x, 84, 13), (x - 26, 62, 11), (x - 22, 26, 7)]], bleu, .05, .4, bouts=.9)
    s.pose(taille(boule(178, bleu, .5), .70, 1), -34, 50, .45); fil(s, [(6, 168), (18, 120), (4, 66)], "#3C6488", 6)
    for e, x, y, a, h in ((0, 66, 206, 44, 122), (1, -142, 190, 104, 140)): ramure(s, [[(-60 + 40 * (1 - e), 130, 26), ((x - 40 * e) * .8, 160, 24), (x, y, 26)]], bleu, .05, .4, bouts=.9); s.pose(prendre("i:pince", haut=h, c1=bleu, c2=clair, angle=a - 45), x + (8 if e else 26), y + 48, .4, "centre")
    for e in (0, 1): x = -84 + 42 * e; fil(s, [(x + 8, 146), (x, 186)], bleu, 10); s.pose(boule(38, "#FFFDF2", .2), x, 196, .3, "centre").pose(boule(19, "#1C2630", .9), x - 5, 196, 0, "centre")
    for p in ([(-108, 118), (-170, 150), (-214, 220)], [(-110, 108), (-180, 116), (-236, 150)], [(-104, 100), (-160, 84), (-200, 60)]): ramure(s, [[(x, y, 6.5 - 2 * i) for i, (x, y) in enumerate(p)]], "#3F709E", .05, .3, bouts=.9)
    return fil(s, [(-104, 92), (-88, 82), (-68, 86)], "#2F506C", 6)


# ---------------------------------------------------------------------------------------------------------------------
# Les communs aux couleurs du pays, et les deux signes
# ---------------------------------------------------------------------------------------------------------------------
def stele(s, x, y, l, h, g=1):
    """Une stèle de calcaire, une patate endormie gravée dessus."""
    arc = lambda dx, dy: [(x - l / 2 + dx, y + dy), (x + l / 2 + dx, y + dy), (x + l / 2 + dx, y + h - l / 2 + dy)] + [(x + dx + l / 2 * math.cos(t), y + dy + h - l / 2 + l / 2 * math.sin(t)) for t in np.linspace(0, math.pi, 24)] + [(x - l / 2 + dx, y + h - l / 2 + dy)]
    piece(s, arc(22, 12), "#B5A582", .06, g + 3, .12, .4); piece(s, arc(0, 0), CALCAIRE, .08, g, .14, .2); piece(s, [(x - l * .30, y + h * .50), (x, y + h * .34), (x + l * .30, y + h * .52), (x + l * .24, y + h * .78), (x - l * .20, y + h * .80)], "#BFAF8C", .14, 2, .06, 0, True); [dort(s, x + e * l * .12, y + h * .60, l * .13, "#6E5D3E") for e in (-1, 1)]; return fil(s, [(x - l * .34, y + h * .24), (x - l * .12, y + h * .28), (x + l * .10, y + h * .22), (x + l * .34, y + h * .26)], TURQUOISE, 7)


def pousse(s, x, y, h, k=1.0):
    """Une jeune pousse toute verte."""
    ramure(s, [[(x, y, 13 * k), (x + 4, y + h * .5, 11 * k), (x, y + h, 8 * k)]], "#A9CF6C", .05, .3, bouts=.9); feuille(s, x - 28 * k, y + h + 8 * k, 62 * k, 150, "#8ED152"); return feuille(s, x + 28 * k, y + h + 14 * k, 66 * k, -14, "#7FC04E")


def butte(l, couleur="#7A5232", graine=1):
    """Une petite butte de terre fraîchement retournée."""
    s = Scene(int(l * 1.4), int(l)); s.oy = s.im.height - 20; r = random.Random(graine); piece(s, [(-l * .5, 0), (-l * .36, l * .15), (-l * .12, l * .25), (l * .14, l * .24), (l * .38, l * .13), (l * .5, 0), (0, -l * .07)], couleur, .16, graine, .26, 0, True)
    for _ in range(9): x = r.uniform(-.36, .36) * l; s.pose(patate(l * r.uniform(.07, .13), None, r.randrange(9), couleur, 2), x, r.uniform(.0, .13) * l, .35)
    return s.im.crop(s.im.getbbox())


def tombe():
    """Ci-gît une pomme de terre. En fait non : elle repousse."""
    s = Scene(); stele(s, -10, 6, 142, 232, 3); s.pose(butte(226), 8, -30, .45); pousse(s, 44, 16, 66, 1.05); return terreau(s, (-104, -8, 44), (118, -12, 38))


def tombe_penchee():
    """Une vieille tombe toute de travers : à force de pousser, la famille a poussé la pierre."""
    s = Scene(); q = Scene(); stele(q, 0, 0, 136, 214, 8); s.pose(tourner(q.im.crop(q.im.getbbox()), 10), 20, 0, .3); s.pose(butte(236, "#6E4A2C", 4), 0, -30, .45)
    for x, y, h, k in ((-74, 14, 56, .95), (76, 10, 44, .85), (8, 14, 22, .66)): pousse(s, x, y, h, k)
    return s.pose(patate(70, 56, 21), 122, -22, .4)


def torche():
    """La torche du pays : bronze vert-de-gris, et trois patates qui cuisent sous la flamme."""
    m = prendre("torche"); a, b = np.asarray(m).astype(np.float32).copy(), np.asarray(teinter(m, BRONZE, .80, .08)).astype(np.float32); y = np.arange(m.height)[:, None] / m.height; w = np.maximum(_lisse(.33, .37, y), _lisse(.22, .26, y) * (1 - _lisse(70, 120, a[..., :3] @ LUM)))[..., None]; a[..., :3] = a[..., :3] * (1 - w) + b[..., :3] * w; o = Image.fromarray(a.clip(0, 255).astype(np.uint8), "RGBA")
    W, H = m.size; s = Scene(W + 40, H + 40); s.oy = H + 20; s.pose(o, 0, 0, 0); [s.pose(patate(W * .34, W * .28, 30 + i, ("#E0A347", PATATE)[i % 2], 3), x * W, H * .655, .3) for i, x in enumerate((-.25, .25, 0))]; return cadrer(s, m)


def eclat(s, x, y, d, couleur="#F4FFFF"):
    """Un éclat à quatre branches."""
    n = int(d * 3); z = Image.new("RGBA", (n, n)); ImageDraw.Draw(z).polygon([(n / 2 + n * (.48 if i % 2 == 0 else .11) * math.cos(i * math.pi / 4 + .15), n / 2 + n * (.48 if i % 2 == 0 else .11) * math.sin(i * math.pi / 4 + .15)) for i in range(8)], fill=tuple(int(v) for v in rvb(couleur)) + (255,)); return s.pose(contourner(z.resize((int(d), int(d)), Image.LANCZOS), 2, "#2F6F7C", .7), x, y, 0, "centre")


def patate_froide():
    """Le signe : dans le mur, une patate bien lisse, bien ronde, et toute bleue de froid."""
    s = Scene(); ossuaire(s, (3, 4, 3), graine=23, tetes={(1, 1): None}); u, v = -12, 130; s.pose(taille(boule(122, "#2A1A10", 0), .80, 1), u, v, .3, "centre"); s.pose(lueur(300, "#A9F1F2", .55), u, v, 0, "centre"); s.pose(tourner(saupoudrer(patate(122, 92, 41, "#7CCBD6", 0), "#FFFFFF", .35, 4), 8), u, v + 2, .2, "centre")
    for x, y, d in ((-46, 36, 46), (58, 30, 36), (40, -38, 30)): eclat(s, u + x, v + y, d)
    return terreau(s, (-96, 22, 46), (20, -22, 50))


def ardoise():
    """Le signe : une chaise vide, une nappe pliée, et une ardoise où quelqu'un a déjà dessiné quatre petites patates."""
    s = Scene(); o = x, y, _ = socle(116, 112); b = lambda g, w=60, h=60: chene(w, h, g, "#C08A52"); X = lambda dx, dy, z, l, p, h, g: pave(s, (x + dx, y + dy, z), l, p, h, b(g, 120, 40), b(g + 1, 120, 40), b(g + 2, 120, 120))
    for dx, dy in ((0, 0), (102, 0), (0, 98), (102, 98)): X(dx, dy, 0, 14, 14, (196 if dy == 0 else 92), 3 + dx % 7)
    X(-2, -2, 92, 120, 116, 14, 11); X(0, 2, 150, 116, 9, 20, 15); X(0, 2, 184, 116, 9, 22, 18); u, v = ecran((x + 58, y + 60, 106)); s.pose(prendre("i:tissu", large=112, c1="#D2553F", c2="#FBF6EA"), u, v - 38, .4)
    q = Scene(400, 400); q.oy = 380; piece(q, [(-86, 0), (86, 0), (86, 124), (-86, 124)], "#C08A52", .05, 4, .12, 0); piece(q, [(-72, 13), (72, 13), (72, 111), (-72, 111)], "#34444A", .03, 5, .10, 0)
    for i in range(4): q.pose(tourner(patate(31, 23, 60 + i, "#F6F2E4", 2), (24, -18, 34, 8)[i]), -48 + 32 * i, 82 + (i % 2) * 5, 0, "centre")
    fil(q, [(-46, 40), (-10, 28), (44, 38)], "#8FDAD6", 4); fil(q, [(32, 48), (46, 38), (32, 28)], "#8FDAD6", 4); fil(q, [(-34, 50), (-48, 40), (-34, 30)], "#8FDAD6", 4); s.pose(tourner(q.im.crop(q.im.getbbox()), -5), 74, -28, .5); return s


P = "patacombes-"
RECETTES = {
    P + "mur-mur": mur_mur, P + "mur-mur~2": mur_a_oreilles, P + "mur-mur~3": mur_pirate,
    P + "colonne-vertebrale": colonne_vertebrale, P + "colonne-vertebrale~2": colonne_deplacee,
    P + "gratincophage": gratincophage, P + "gratincophage~2": gratin_dort,
    P + "patates-a-l-oeil": patates_a_l_oeil, P + "patates-a-l-oeil~2": patate_a_cinq_yeux, P + "patates-a-l-oeil~3": patate_d_un_oeil,
    P + "epluchurne": epluchurne, P + "epluchurne~2": epluchurne_renversee,
    P + "maison-en-robe-des-champs": maison_en_robe_des_champs, P + "cornet-de-lueurs": cornet_de_lueurs,
    "germes-de-discorde": germes_de_discorde, "sel-pulcre": sel_pulcre, "ecrevisses-sans-fin": ecrevisse_sans_fin,
    P + "-tombe": tombe, P + "-tombe~2": tombe_penchee, P + "-torche": torche,
    "secret-patacombes-patate-froide": patate_froide, "secret-patacombes-ardoise": ardoise,
}
