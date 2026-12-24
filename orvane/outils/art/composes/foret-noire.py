"""La Forêt-Noire : chocolat noir, crème fouettée et cerises, comme le gâteau."""
from composer import *
from composer import _grain, _rampe, _relief
from scipy.interpolate import CubicSpline, PchipInterpolator
from scipy.spatial import cKDTree

NOIR, CHOCO, LAIT, CREME, CERISE, VIN, OR, VERT = "#38201A", "#5B3120", "#8C5430", "#FBF1E2", "#C3142E", "#64172A", "#E2A63A", "#5E7E34"


# ---------------------------------------------------------------------------------------------------------------------
# Ce qui manque à la boîte à outils (les mêmes fonctions servent dans grande-savarine.py et purenees.py)
# ---------------------------------------------------------------------------------------------------------------------
def ramure(s, membres, couleur, rides=.20, brillant=.22, graine=1, motif=None, ombre=.34, bouts=.30):
    """Un tronc et ses branches d'un seul tenant. membres : [[(x, y, épaisseur)…]…], du pied vers le bout ; motif(a, t, l) : gaufre, mie, grains."""
    M = []
    for m in membres:
        q = np.array(m, float); u = np.arange(len(q)); v = np.linspace(0, len(q) - 1, (len(q) - 1) * 45 + 1); f = CubicSpline(u, q[:, :2], bc_type="natural") if len(q) > 2 else PchipInterpolator(u, q[:, :2])
        p = f(v); X, Y = s.ox + p[:, 0], s.oy - p[:, 1]; R = PchipInterpolator(u, q[:, 2])(v) / 2; tx, ty = np.gradient(X), np.gradient(Y); n = np.maximum(np.hypot(tx, ty), 1e-6); M.append((X, Y, R, np.cumsum(n), tx / n, ty / n))
    r = max(m[2].max() for m in M); x0, x1 = (int(f(f(m[0]) for m in M)) + d for f, d in ((min, -int(r) - 6), (max, int(r) + 6))); y0, y1 = (int(f(f(m[1]) for m in M)) + d for f, d in ((min, -int(r) - 6), (max, int(r) + 6)))
    x0, y0, x1, y1 = max(0, x0), max(0, y0), min(s.im.width, x1), min(s.im.height, y1); y, x = np.mgrid[y0:y1, x0:x1]; P = np.c_[x.ravel(), y.ravel()].astype(float); N = len(P); e, a, t, c = np.full(N, 1e9), np.zeros(N), np.zeros(N), np.zeros(N)
    for k, (X, Y, R, T, tx, ty) in enumerate(M):
        d, i = cKDTree(np.c_[X, Y]).query(P, distance_upper_bound=R.max() + 8); ok = i < len(X); i = np.where(ok, i, 0); ax, ay = P[:, 0] - X[i], P[:, 1] - Y[i]; o = -ax * ty[i] + ay * tx[i]; w = ax * tx[i] + ay * ty[i]
        d = np.where((i == 0) | (i == len(X) - 1), np.hypot(o, w / bouts), np.hypot(o, w)) - R[i]; d = np.where(ok, d, 1e9); ici = d < e; e = np.where(ici, d, e); a = np.where(ici, np.clip(o / np.maximum(R[i], 1), -1, 1), a); t = np.where(ici, T[i] + k * 137, t); c = np.where(ici, R[i], c)
        lit = (ty[i] * .6 - tx[i] * .8); t2 = np.where(ici, lit, 0) if k == 0 else np.where(ici, lit, t2)
    F = y.shape; e, a, t, c, t2 = (v.reshape(F) for v in (e, a, t, c, t2)); m = e < 0; g = np.random.default_rng(graine).standard_normal((420, 1500)); g = ndi.gaussian_filter(g, (1.5, 15), mode="wrap"); g /= g.std(); arc = np.arcsin(a) * c
    l = _relief(m, max(4, r * .92)) * (1 + rides * g[(arc * 1.2 + 200).astype(int) % 420, t.astype(int) % 1500]) + brillant * np.exp(-((a - .42 * t2) / .16) ** 2) * (.75 + .25 * g[(t * .3).astype(int) % 420, (arc + 700).astype(int) % 1500])
    if motif: l = motif(arc, t, l)
    im = Image.fromarray(np.dstack([_rampe(rvb(couleur), np.clip(l, 0, 2)), np.clip(.5 - e, 0, 1) * 255]).clip(0, 255).astype(np.uint8), "RGBA"); return s.pose(contourner(im, 2), (x0 + x1) / 2 - s.ox, s.oy - (y0 + y1) / 2, ombre, "centre")


def rouleau(s, x, y, a, b, dx, dy, ecorce, pate, creme, tours=2.7, graine=1, ombre=.34):
    """Un gâteau roulé vu de trois quarts : la tranche en spirale (ellipse a × b, centrée en x, y) et le rondin qui part en (dx, dy)."""
    X0, X1 = sorted((x - a, x + a, x + dx - a, x + dx + a))[::3]; Y0, Y1 = sorted((y - b, y + b, y + dy - b, y + dy + b))[::3]; W, H = int(X1 - X0) + 8, int(Y1 - Y0) + 8; v, u = np.mgrid[0:H, 0:W]; u = u - 4 + X0 - x; v = Y1 + 4 - v - y
    A, B, C = (dx / a) ** 2 + (dy / b) ** 2, -2 * (u * dx / a ** 2 + v * dy / b ** 2), (u / a) ** 2 + (v / b) ** 2 - 1; D = B * B - 4 * A * C; t = (-B - np.sqrt(np.maximum(D, 0))) / (2 * A); corps = (D >= 0) & (t >= 0) & (t <= 1) & (C > 0); face = C <= 0
    n = np.arctan2((v - t * dy) / b, (u - t * dx) / a); L = math.hypot(dx, dy); g = np.random.default_rng(graine).standard_normal((420, 1500)); g = ndi.gaussian_filter(g, (2.0, 20), mode="wrap"); g /= g.std(); R = (a + b) / 2
    l = (.80 + .46 * np.sin(n) - .16 * np.cos(n)) * (1 + .24 * g[(n * R * .9).astype(int) % 420, (t * L).astype(int) % 1500]) + .30 * np.exp(-((n - 1.95) / .16) ** 2) - .25 * np.exp(-(t * L / 5) ** 2)
    r, q = np.sqrt((u / a) ** 2 + (v / b) ** 2), np.arctan2(v / b, u / a); f = np.mod(r * tours - q / (2 * math.pi), 1); k = np.clip(np.minimum(np.abs(f), np.abs(f - .34)) * R / tours / 3.5, 0, 1); grain = _grain(H, W, graine + 5, .10)
    cf = np.where((f < .34)[..., None], _rampe(rvb(creme), (1.02 + .05 * v / b) * grain), _rampe(rvb(pate), (.98 + .10 * v / b) * grain)) * (.62 + .38 * k)[..., None]; cf = np.where((r > .91)[..., None], _rampe(rvb(ecorce), (.95 + .5 * v / b) * grain), cf) * np.clip(np.abs(r - .91) * R / 3, .45, 1)[..., None]
    c = np.where(face[..., None], cf, _rampe(rvb(ecorce), np.clip(l * grain, 0, 2))); al = ndi.gaussian_filter((face | corps).astype(np.float32), .7) * 255
    return s.pose(contourner(Image.fromarray(np.dstack([c, al]).clip(0, 255).astype(np.uint8), "RGBA"), 3), (X0 + X1) / 2, (Y0 + Y1) / 2, ombre, "centre")


def eclat(d, couleur, graine=1):
    """Un petit morceau cassé : noisette concassée, pépite, sucre."""
    r = random.Random(graine); n = r.randint(5, 7); m = Image.new("L", (d * 2, d * 2)); ImageDraw.Draw(m).polygon([(d + d * r.uniform(.66, .98) * math.cos(i / n * 6.283), d + d * r.uniform(.50, .92) * math.sin(i / n * 6.283)) for i in range(n)], fill=255)
    m = m.resize((d, d), Image.LANCZOS); return contourner(Image.fromarray(np.dstack([_rampe(rvb(couleur), np.clip(_relief(np.asarray(m) > 110, d * .36) * 1.08, 0, 2)), np.asarray(m)]).clip(0, 255).astype(np.uint8), "RGBA"), 1)


def incruster(im, pieces, n, graine=1, k=(.7, 1.15), zone=(.03, .03, .97, .97), tourne=180, ombre=.35, ecart=.9):
    """Des morceaux piqués dans la masse, à la lumière de l'endroit, sans dépasser de la silhouette. zone : (x0, y0, x1, y1), en parts de l'image."""
    r = random.Random(graine); pieces = pieces if isinstance(pieces, (list, tuple)) else [pieces]; a = np.asarray(im).astype(np.float32); al = a[..., 3]; L = ndi.gaussian_filter(a[..., :3] @ LUM, 9); L = L / max(1, L[al > 200].mean()); s = Scene(im.width, im.height); s.im, s.ox, s.oy = im.copy(), 0, im.height; pris = []
    for _ in range(n * 40):
        x, y = r.uniform(zone[0], zone[2]) * im.width, r.uniform(zone[1], zone[3]) * im.height; p = taille(r.choice(pieces), r.uniform(*k)); d = max(p.size) * ecart; j, i = min(im.height - 1, int(y)), min(im.width - 1, int(x))
        if len(pris) >= n or al[j, i] < 200 or any((x - u) ** 2 + (y - v) ** 2 < ((d + w) / 2) ** 2 for u, v, w in pris): continue
        pris.append((x, y, d)); p = regler(p, .52 + .5 * min(1.2, float(L[j, i]))); s.pose(p.rotate(r.uniform(-tourne, tourne), Image.BICUBIC, expand=True) if tourne else p, x, im.height - y, ombre, "centre")
    o = np.asarray(s.im).copy(); o[..., 3] = np.minimum(o[..., 3], al.astype(np.uint8)); return Image.fromarray(o, "RGBA")


def dans(im, f, x0, y0, x1, y1, forme="ellipse", angle=0, flou=3):
    """Applique f à un seul endroit de l'image, en parts de sa taille."""
    m = Image.new("L", im.size); d = ImageDraw.Draw(m); (d.ellipse if forme == "ellipse" else d.rectangle)((im.width * x0, im.height * y0, im.width * x1, im.height * y1), fill=255)
    if angle: m = m.rotate(angle, center=(im.width * (x0 + x1) / 2, im.height * (y0 + y1) / 2))
    return Image.composite(f(im), im, m.filter(ImageFilter.GaussianBlur(flou)))


def cassure(large, haut, couleur, graine=1):
    """Le creux qu'on voit là où c'est croqué : bords cassés, ombre en haut, lumière en bas."""
    r = random.Random(graine); m = Image.new("L", (large * 2, haut * 2)); ImageDraw.Draw(m).polygon([(large * (1 + r.uniform(.80, .98) * math.cos(i / 17 * 6.283)), haut * (1 + r.uniform(.80, .98) * math.sin(i / 17 * 6.283))) for i in range(17)], fill=255); m = m.resize((large, haut), Image.LANCZOS)
    l = np.clip(1.66 - _relief(np.asarray(m) > 110, large * .16), .3, 1.4) * _grain(haut, large, graine); return contourner(Image.fromarray(np.dstack([_rampe(rvb(couleur), l), np.asarray(m)]).clip(0, 255).astype(np.uint8), "RGBA"), 2)


def repeindre(im, **c):
    """Plusieurs familles de couleurs d'un coup, chacune d'après l'image de départ : repeindre(maison, gris="#…", chaume="#…")."""
    TEINTES.update(chaume=(31, 62, .30), bois=(6, 29, .20)); a = np.asarray(im).astype(np.int16); o = a.copy()
    for t, v in c.items(): o = o + np.asarray(changer(im, t, v)).astype(np.int16) - a
    return Image.fromarray(o.clip(0, 255).astype(np.uint8), "RGBA")


# ---------------------------------------------------------------------------------------------------------------------
# Les pièces du pays
# ---------------------------------------------------------------------------------------------------------------------
@functools.lru_cache(None)
def cerises(h=150, c=CERISE, feuille=VERT):
    """Deux cerises en paire, leurs queues et une feuille."""
    s = Scene(520, 520); s.pose(boule(150, c, .95, .96), -72, 0).pose(boule(150, c, .95, .96), 74, 12); ramure(s, [[(-66, 122, 9), (-46, 210, 9), (14, 300, 13)], [(78, 134, 9), (62, 220, 9), (14, 300, 13)]], "#7C7A34", .1, .3)
    s.pose(prendre("i:feuille", haut=130, c1=feuille, c2="#3C5A20", angle=-64), 86, 232); im = s.rendu(); return taille(im, h / im.height)


@functools.lru_cache(None)
def cerise(d=150, c=CERISE):
    """Une seule, avec sa queue."""
    s = Scene(500, 600); s.pose(boule(d, c, .95, .95), 0, 0); return ramure(s, [[(4, d * .80, d * .07), (d * .08, d * 1.15, d * .06), (d * .34, d * 1.45, d * .09)]], "#7C7A34", .1, .3).rendu()


def dome(large, haut, n, graine, c=VIN, creme=.14, coulures=.55):
    """Une boule de feuillage noir cerise, coiffée de crème."""
    return napper(bouquet(prendre("i:feuille", haut=112, c1=c, c2="#2E0A14"), large, haut, n, graine), CREME, creme, coulures, graine)


def chanterelle(h, k=1.0, penche=0):
    """Une girolle en trompette, évasée, avec une noix de crème au creux et sa pépite."""
    s = Scene(460, 560); ramure(s, [[(-penche, 0, 46 * k), (-penche * .4, h * .30, 34 * k), (0, h * .62, 58 * k), (0, h * .86, 138 * k), (0, h, 214 * k)]], "#E9A92E", .42, .16, 3); s.pose(boule(214 * k, "#B9701A", 0, .40), 0, h - 44 * k, 0)
    return s.pose(prendre("i:meringue", large=128 * k, c1=CREME), 2, h - 22 * k, .4).pose(eclat(int(34 * k), NOIR, 3), 18 * k, h + 60 * k, .3).rendu()


def bretzel(large):
    """Un bretzel verni, avec son gros sel."""
    k = large / 420; s = Scene(560, 560); p = lambda l: [(x * 190 * k, 210 * k + y * 190 * k, w * k) for x, y, w in l]; c = "#A8541C"
    ramure(s, [p([(-.34, .44, 46), (-.62, .62, 50), (-.94, .36, 54), (-1.0, -.10, 60), (-.74, -.56, 68), (-.34, -.80, 78), (0, -.86, 82), (.34, -.80, 78), (.74, -.56, 68), (1.0, -.10, 60), (.94, .36, 54), (.62, .62, 50), (.34, .44, 46)])], c, .10, .55)
    ramure(s, [p([(.62, .62, 50), (.34, .44, 46), (.06, .02, 42), (-.20, -.40, 40), (-.46, -.72, 36)])], c, .10, .55, 2); ramure(s, [p([(-.62, .62, 50), (-.34, .44, 46), (-.06, .02, 42), (.20, -.40, 40), (.46, -.72, 36)])], c, .10, .55, 3)
    im = s.rendu(); return incruster(im, [eclat(int(24 * k), "#FFFDF6", g) for g in (1, 2, 3)], 40, 4, (.7, 1.1), ecart=1.3)


def noisette(d):
    s = Scene(300, 300); s.pose(boule(d, "#B5682C", .7), 0, 0); return s.pose(rogner(boule(d, "#E6C38C", 0), "ellipse", .16, -.42, .84, .34, 2), 0, 0, 0).rendu()


# ---------------------------------------------------------------------------------------------------------------------
# Les obstacles
# ---------------------------------------------------------------------------------------------------------------------
def cerisier_noir():
    """Un vieux cerisier en chocolat : trois boules de feuillage noir, la crème dessus comme de la neige."""
    s = Scene(1000, 1100); ramure(s, [[(0, 0, 150), (-8, 110, 104), (4, 230, 88), (0, 380, 60)], [(-6, 190, 66), (-90, 300, 46), (-170, 380, 30)], [(8, 180, 66), (100, 290, 48), (180, 390, 30)], [(-34, 52, 60), (-100, 14, 34), (-150, -8, 12)], [(38, 48, 58), (104, 10, 32), (148, -12, 12)]], CHOCO, .24, .34)
    s.pose(dome(350, 270, 24, 3), -165, 262).pose(dome(350, 270, 24, 8), 175, 280, .45).pose(dome(400, 300, 28, 5), 0, 410, .45); c = cerises(140)
    for x, y in ((-240, 300), (-110, 262), (70, 268), (200, 330), (-60, 440), (90, 505), (270, 420)): s.pose(c, x, y, .4)
    return s


def cerisier_etage():
    """Le même, monté comme le gâteau : trois étages de feuilles et de crème, une cerise au sommet."""
    s = Scene(1000, 1100); ramure(s, [[(0, 0, 130), (-18, 120, 78), (20, 260, 60), (-8, 400, 46), (4, 560, 30)], [(-30, 44, 54), (-92, 10, 30), (-136, -10, 12)], [(32, 40, 54), (92, 6, 30), (134, -14, 12)]], CHOCO, .24, .34); c = cerises(120)
    for l, h, n, y, g in ((560, 200, 32, 150, 4), (430, 180, 26, 318, 6), (290, 160, 18, 480, 9)):
        s.pose(dome(l, h, n, g, creme=.24, coulures=.5), 0, y, .5)
        for i in (-1, 0, 1): s.pose(c, i * l * .34 + 12, y - 36 + abs(i) * 14, .4)
    return s.pose(prendre("i:meringue", large=170, c1=CREME), 2, 600, .35).pose(cerise(128), 0, 686, .35)


def cerisier_decharne():
    """Un cerisier sans une feuille, tout en griffes : la crème s'est posée dans les fourches."""
    s = Scene(1000, 1100); ramure(s, [
        [(0, 0, 156), (-22, 120, 108), (8, 250, 92), (54, 380, 58), (26, 510, 36), (92, 640, 10)], [(0, 200, 80), (-94, 320, 54), (-200, 372, 34), (-260, 486, 10)], [(14, 210, 70), (120, 296, 50), (222, 330, 32), (280, 440, 9)],
        [(-118, 336, 34), (-134, 460, 22), (-88, 570, 7)], [(152, 312, 32), (152, 430, 20), (202, 530, 7)], [(-196, 372, 24), (-256, 350, 14), (-302, 372, 6)], [(218, 330, 22), (274, 306, 14), (316, 322, 6)],
        [(-36, 52, 60), (-108, 14, 34), (-160, -8, 12)], [(38, 48, 60), (112, 12, 34), (158, -10, 12)]], CHOCO, .26, .36); s.im = napper(s.im, CREME, .018, .5, 6, gouttes=18); m = prendre("i:meringue", c1=CREME)
    for x, y, l in ((0, 268, 150), (-118, 336, 104), (158, 312, 100)): s.pose(taille(m, l / m.width), x, y, .35)
    c = cerises(128)
    for x, y in ((-280, 236), (-176, 226), (-88, 432), (92, 196), (212, 190), (300, 180), (204, 392), (76, 470)): s.pose(c, x, y, .35)
    return s


def tre_buche():
    """Une bûche roulée couchée en travers : on ne la voit pas, on la mange des tibias."""
    s = Scene(900, 700); rouleau(s, -150, 114, 84, 114, 300, 96, CHOCO, "#A8673A", CREME); s.im = napper(s.im, CREME, .075, .55, 3, gouttes=9)
    s.pose(prendre("i:champignon", haut=112, c1="#F6E6D2", c2="#6B3A22"), 118, 282, .4).pose(prendre("i:champignon", haut=150, c1="#F6E6D2", c2="#6B3A22"), 16, 238, .4); return s.pose(cerises(120), -14, -22, .35)


def tre_buche_tranchee():
    """Déjà entamée : deux tranches par terre, la spirale au soleil."""
    s = Scene(900, 700); rouleau(s, 96, 118, 84, 112, -236, 84, CHOCO, "#A8673A", CREME, graine=4); s.im = napper(s.im, CREME, .075, .55, 5, gouttes=8)
    s.pose(prendre("i:champignon", haut=130, c1="#F6E6D2", c2="#6B3A22"), -52, 262, .4); rouleau(s, -176, 86, 96, 92, 34, 12, CHOCO, "#A8673A", CREME, graine=7); return s.pose(cerise(74), 196, -16, .35)


def tre_buche_debout():
    """La souche : un bout de bûche debout, une fourchette plantée dedans."""
    s = Scene(800, 800); rouleau(s, 0, 222, 188, 84, 0, -150, "#7A452B", "#A8673A", CREME, 3.1, 2); s.pose(tranche(prendre("o:fourchette", haut=262, c1=CERISE, c2=CREME, angle=166), y1=.80), 34, 208, .3)
    s.pose(prendre("i:champignon", haut=128, c1="#F6E6D2", c2="#6B3A22"), -158, -14, .4).pose(prendre("i:champignon", haut=88, c1="#F6E6D2", c2="#6B3A22"), -90, -26, .4); return s.pose(cerises(110), 150, -22, .35)


def rocher_praline():
    """Un gros rocher de chocolat au lait hérissé de noisettes, croqué d'un côté."""
    b = taille(prendre("i:argile", c1=LAIT), 1.24, 1.16); n = [eclat(d, c, g) for g, (d, c) in enumerate(((46, "#E8C28A"), (40, "#D49E5C"), (52, "#F0D3A4"), (38, "#B87A3E"), (44, "#E0B070")))]; s = Scene(800, 800); s.pose(incruster(b, n, 58, 4, (.65, 1.15), ecart=.95), 0, 0)
    s.pose(cassure(258, 230, "#A8703C", 5), 76, 30, .1).pose(cassure(212, 186, "#E3B473", 8), 80, 50, .2); return s.pose(noisette(132), 84, 74, .5).pose(eclat(60, LAIT, 9), -196, -14).pose(eclat(46, "#E8C28A", 3), 206, -18)


def rocher_en_caissette():
    """Le rocher de luxe, bien rond dans sa caissette dorée."""
    b = taille(prendre("i:argile", c1=LAIT), 1.12, 1.02); n = [eclat(d, c, g) for g, (d, c) in enumerate(((46, "#E8C28A"), (40, "#D49E5C"), (52, "#F0D3A4"), (38, "#B87A3E")))]; s = Scene(800, 800); p = recolorier(sans(prendre("i:brioche"), "rouge"), None, OR)
    s.pose(incruster(b, n, 46, 7, (.65, 1.15), ecart=.95), 0, 70).pose(taille(p, 196 / p.height, 404 / p.width), 0, 0, .45); return s.pose(noisette(112), 4, 372, .45)


# ---------------------------------------------------------------------------------------------------------------------
# Les ambiances
# ---------------------------------------------------------------------------------------------------------------------
def groupe(l): s = Scene(800, 700); [s.pose(chanterelle(h, k, p), x, y, .35) for x, y, h, k, p in l]; return s
def chantillerelles(): return groupe(((-118, 30, 160, .82, -26), (116, 34, 132, .76, 28), (0, 12, 224, 1.05, 10), (-66, -14, 70, .50, -12), (74, -16, 84, .56, 14)))
def chantillerelles_2(): return groupe(((84, 26, 220, 1.05, 22), (-58, 18, 146, .90, -18), (-166, 0, 82, .60, -14), (10, -16, 64, .48, 4), (186, -8, 80, .56, 12)))


def copeaux(l, *c):
    s = Scene(700, 600)
    for x, y, h, a, k in l: s.pose(prendre("i:ecorce", haut=h, c1=(NOIR, "#9C6236", "#F6E7CE", CHOCO)[k], angle=a), x, y, .4)
    for im, x, y in c: s.pose(im, x, y, .4)
    return s
def copeaux_d_abord(): return copeaux(((-104, 46, 136, 24, 1), (96, 50, 140, -30, 0), (0, 70, 140, 80, 2), (-150, -6, 116, -14, 0), (134, -4, 120, 18, 2), (-42, -14, 130, 8, 3), (62, -18, 110, 64, 1)), (cerise(92), 4, 82))
def copeaux_2(): return copeaux(((-60, 44, 150, -40, 2), (70, 48, 130, 30, 3), (-146, -4, 124, 10, 1), (150, 0, 118, -16, 1), (6, -16, 136, -8, 0), (92, -20, 98, 84, 2)), (cerises(128), -26, 66))


# ---------------------------------------------------------------------------------------------------------------------
# Le village
# ---------------------------------------------------------------------------------------------------------------------
def sucette(h, c):
    s = Scene(400, 700); ramure(s, [[(0, 0, 16), (0, h * .7, 16)]], "#F6E7CE", .05, .2); return s.pose(prendre("i:carapace", haut=h * .46, c1=c, c2="#FFF7EA"), 0, h * .56, .3).rendu()


def hansel_et_bretzel():
    """La maison en pain d'épices : toit de chocolat glacé de sucre, et le bretzel de l'enseigne, grand comme la porte."""
    m = prendre("maison-normande", haut=640); m = repeindre(m, gris="#D9964E", chaume="#5A2E1E", bois="#8E4C26"); m = dans(m, lambda i: teinter(i, "#A65A2A", .85), .60, -.05, .79, .23, "rectangle"); s = Scene(1000, 900)
    m = napper(m, "#FFF9EE", .13, .62, 5, gouttes=13); s.pose(m, 0, 0); al = np.asarray(m)[..., 3] > 128
    for x, y in ((-172, 366), (-140, 176), (166, 314), (170, 176)): s.pose(lueur(110, "#FFC85A", .55), x, y, 0, "centre")
    for i, x in enumerate(range(-196, 80, 54)): s.pose(boule(48, ("#D7263D", "#6FA84A", "#F2B83C", "#E9578A")[i % 4], .8, .9), x, m.height - al[:, m.width // 2 + x].argmax() - 12, .35)
    return s.pose(bretzel(262), -24, 250, .5).pose(sucette(230, "#D7263D"), -300, 0).pose(sucette(180, "#6FA84A"), 306, 16).pose(prendre("i:bonbon", haut=84, c1="#D7263D", c2="#FFF7EA"), 88, -14)


def griotte_loupiote():
    """Le réverbère : deux cerises de verre rouge allumées au bout de leur queue de fer."""
    s = Scene(900, 1000); fer = "#7A5E62"; ramure(s, [[(0, 0, 96), (-6, 70, 52), (-14, 260, 36), (4, 460, 32), (84, 590, 28), (168, 580, 24), (190, 490, 16)], [(-10, 360, 32), (-58, 500, 26), (-128, 530, 22), (-150, 440, 14)]], fer, .10, .45)
    s.pose(prendre("i:feuille", haut=170, c1="#3F9A4E", c2="#246B36", angle=-52), 84, 548, .3)
    for x, y, d in ((190, 322, 176), (-150, 296, 150)): s.pose(lueur(int(d * 1.9), "#FF4A4A", .7), x, y + d * .48, 0, "centre").pose(boule(d, "#E0203C", .95, .97), x, y, .2).pose(lueur(int(d * .9), "#FFD08A", .6), x + d * .06, y + d * .42, 0, "centre")
    m = prendre("i:meringue", c1=CREME); return s.pose(taille(m, .34, .74), 0, -26, .3).pose(taille(m, .30, .30), -110, -28, .3).pose(cerises(88), 104, -24, .3)


# ---------------------------------------------------------------------------------------------------------------------
# Les récoltes
# ---------------------------------------------------------------------------------------------------------------------
def cerisier_porte_guigne():
    """Un cerisier tout tordu, ses cerises presque noires, et l'échelle sous laquelle il ne faut pas passer."""
    s = Scene(800, 800); b = "#8A5A3C"; ramure(s, [[(-10, 0, 96), (-56, 90, 62), (26, 180, 50), (-14, 270, 40), (70, 350, 26)], [(4, 200, 34), (110, 214, 24), (176, 168, 14)], [(-30, 40, 40), (-92, 0, 14)], [(14, 36, 40), (76, -6, 14)]], b, .26, .2)
    f = prendre("i:feuille", haut=100, c1="#86A84C", c2="#4A6E2E"); s.pose(bouquet(f, 350, 240, 24, 6), 56, 268, .4)
    for x in (-206, -126): ramure(s, [[(x - 6, -14, 17), (x + 74, 330, 15)]], "#D9A25C", .12, .25)
    for i, y in enumerate((36, 88, 250, 300)): ramure(s, [[(-204 + y * .235, y, 13), (-124 + y * .235, y - 4, 13)]], "#D9A25C", .12, .25)
    c = cerises(132, "#6A0F28")
    for x, y in ((-60, 270), (60, 236), (168, 300), (10, 372), (128, 398)): s.pose(c, x, y, .4)
    return s


def truite(large, dos="#7D8E6A", ventre="#F6EAD6", pois="#B5122C", joue="#FF3A5E"):
    """Une truite de profil, tachetée, les joues roses."""
    s = Scene(620, 420); ramure(s, [[(96, 120, 40), (150, 156, 40), (206, 204, 18)], [(96, 120, 40), (150, 86, 40), (206, 44, 18)], [(-40, 160, 60), (14, 206, 34), (52, 214, 10)], [(-50, 80, 46), (-14, 42, 26), (14, 32, 10)]], dos, .34, .1, 4)
    ramure(s, [[(-206, 116, 30), (-176, 118, 78), (-104, 120, 128), (0, 122, 124), (80, 120, 74), (126, 120, 44)]], dos, .10, .35, 2); im = s.rendu(); im = dans(im, lambda i: teinter(i, ventre, .85, .15), .06, .52, .74, 1.0, flou=9)
    im = incruster(im, [boule(17, pois, .2), boule(13, "#3A2E22", .1)], 17, 5, (.8, 1.2), (.24, .30, .72, .56), ecart=1.9); s = Scene(620, 420); s.pose(im, 0, 0).pose(lueur(74, joue, .9), -112, 92, 0, "centre").pose(boule(44, "#FFFFFF", .3), -150, 108, .3).pose(boule(20, "#1E1614", .6), -152, 128, 0)
    ramure(s, [[(-204, 92, 7), (-182, 82, 8), (-158, 86, 5)]], "#4A2A22", 0, 0, ombre=0); im = s.rendu(); return taille(im, large / im.width)


def truites_bien_cuites():
    """Une mare de sirop de cerise au kirsch ; deux truites pompettes y font la planche."""
    s = Scene(900, 800); s.pose(flaque(512, CREME, 258, 3, "#B9A184"), 0, -28).pose(flaque(426, "#C3142E", 196, 4), 0, 8, .15); t = truite(238); s.pose(t.transpose(Image.FLIP_TOP_BOTTOM).rotate(-8, Image.BICUBIC, expand=True), -84, 98, .5)
    s.pose(t.transpose(Image.FLIP_LEFT_RIGHT).rotate(10, Image.BICUBIC, expand=True), 82, 24, .5).pose(prendre("fx-bulles", haut=140), 150, 196, 0).pose(taille(prendre("fx-etoiles", large=180), .7, 1), -150, 198, 0)
    for x, y, l in ((-206, -10, 100), (206, -14, 90), (-142, -32, 70)): s.pose(prendre("i:meringue", large=l, c1=CREME), x, y, .3)
    return s


def peut_hetre():
    """Un jeune hêtre qui hésite : une moitié part en automne, l'autre reste au printemps."""
    s = Scene(900, 900); ramure(s, [[(0, 0, 92), (0, 80, 62), (-10, 140, 50), (-70, 240, 36), (-150, 330, 20)], [(4, 90, 56), (22, 150, 44), (84, 250, 34), (160, 330, 18)], [(-30, 40, 38), (-88, 0, 12)], [(30, 38, 38), (90, -4, 12)]], "#CFC6BE", .10, .22)
    s.pose(bouquet(prendre("i:feuille", haut=104, c1="#D26A24", c2="#8A3A12"), 330, 250, 22, 4), -152, 258, .4).pose(bouquet(prendre("i:feuille", haut=104, c1="#8DB548", c2="#4F7A2C"), 310, 240, 22, 7), 158, 268, .4)
    return s.pose(prendre("i:feuille", haut=64, c1="#D26A24", c2="#8A3A12", angle=70), -96, -6).pose(prendre("i:feuille", haut=56, c1="#8DB548", c2="#4F7A2C", angle=-30), 120, -14)


def filon_de_pepites():
    """Un bloc de pâte à biscuit plein de grosses pépites de chocolat."""
    g = prendre("i:meringue", haut=96, c1="#4A2416"); k = lambda h, n, z: incruster(prendre("i:craie", haut=h, c1="#E2B677"), g, n, z, (.55, .95), tourne=70, ecart=.8); s = Scene(800, 700); s.pose(k(250, 5, 3), 150, 10).pose(k(360, 11, 5), -56, 0, .4)
    for x, y, h in ((-90, 330, 88), (-6, 316, 66), (160, 236, 70), (52, -22, 78), (-214, -14, 58)): s.pose(taille(g, h / g.height), x, y, .35)
    for x, y, d in ((-150, 250, 84), (190, 190, 64), (20, 120, 56)): s.pose(prendre("fx-impact", large=d), x, y, 0, "centre")
    return s


# ---------------------------------------------------------------------------------------------------------------------
# Les communs du pays, et le signe d'un secret
# ---------------------------------------------------------------------------------------------------------------------
def muret(): return napper(teinter(prendre("mur-pierres"), "#7A4329", .82), CREME, .13, .7, 4)
def torche(): return dans(prendre("torche"), lambda i: teinter(i, "#7E9BFF", .92, .12), -.3, -.2, 1.3, .285, "rectangle", flou=5)


def lumiere():
    """Une niche de chocolat allumée : le loup et le Petit Chapon Rouge y jouent aux cartes."""
    s = Scene(900, 800); s.pose(lueur(600, "#FFB24A", .5), 0, 210, 0, "centre").pose(napper(taille(prendre("i:argile", c1="#5B3120"), 1.42, 1.62), CREME, .13, .6, 5), 0, 0).pose(flaque(420, "#2A130C", 330, 6, "#1A0A06"), 0, 26, 0).pose(flaque(384, "#F2A23A", 298, 6, "#7A3A12"), 0, 34, 0).pose(lueur(340, "#FFF0B0", .8), 0, 210, 0, "centre")
    s.pose(prendre("m:vivaloup", haut=236, miroir=True), -96, 50, .4).pose(prendre("m:petit-chapon-rouge", haut=210), 118, 46, .4).pose(prendre("tonneau", haut=100), 12, 22, .4)
    for x, y, a in ((-20, 112, 18), (13, 118, -6), (44, 110, -24)): c = Image.new("RGBA", (40, 54), (255, 251, 240, 255)); c.alpha_composite(prendre("i:coeur", large=22, c1=CERISE), (9, 17)); s.pose(contourner(c, 2).rotate(a, Image.BICUBIC, expand=True), x, y, .3)
    return s


RECETTES = {
    "foret-noire-cerisier-noir": cerisier_noir, "foret-noire-tre-buche": tre_buche, "foret-noire-rocher-praline": rocher_praline, "foret-noire-chantillerelles": chantillerelles, "foret-noire-copeaux-d-abord": copeaux_d_abord,
    "foret-noire-hansel-et-bretzel": hansel_et_bretzel, "foret-noire-griotte-loupiote": griotte_loupiote,
    "cerisier-porte-guigne": cerisier_porte_guigne, "truites-bien-cuites": truites_bien_cuites, "peut-hetre": peut_hetre, "filon-de-pepites": filon_de_pepites,
    "foret-noire-cerisier-noir~2": cerisier_etage, "foret-noire-cerisier-noir~3": cerisier_decharne, "foret-noire-tre-buche~2": tre_buche_tranchee, "foret-noire-tre-buche~3": tre_buche_debout, "foret-noire-rocher-praline~2": rocher_en_caissette,
    "foret-noire-chantillerelles~2": chantillerelles_2, "foret-noire-copeaux-d-abord~2": copeaux_2,
    "foret-noire--mur-pierres": muret, "foret-noire--torche": torche, "secret-foret-noire-lumiere": lumiere
}
