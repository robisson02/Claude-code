"""Le Grand Fournil : brique rousse, pâte et farine, et la braise dans tous les coins. Les volumes viennent du pays d'à côté (massif-centrale.py)."""
from composer import *
from composer import _bruit, _grain, _lisse, _rampe, _relief, _source, _tsv
_s = importlib.util.spec_from_file_location("composes_volumes", os.path.join(os.path.dirname(os.path.abspath(__file__)), "massif-centrale.py")); _v = importlib.util.module_from_spec(_s); _s.loader.exec_module(_v)
globals().update({k: getattr(_v, k) for k in "ecran vec unite socle quad coller peindre boite pave sur peau matiere coussin arche masquer tailler ruban penche repere H D Z VUE".split()})

BRIQUE, PATE, BRAISE, SUIE, FARINE, CROUTE, CUIVRE, NOYER, JUTE, CORDE = "#A9502F", "#F0D9B0", "#FF9A2E", "#2B120C", "#FFF6E4", "#D98E45", "#D27A3E", "#7A4526", "#C2925A", "#F2B95C"


# ---- Au tour : tout ce qui est rond se tourne comme un pot, puis s'habille ----
def tourner(profil, matiere_, courbe=.42, graine=1, marge=6, doux=0.0, trait=2):
    """Un volume rond. profil : [(hauteur, rayon)…] du haut (0) vers le bas ; matiere_(s, v, a) rend une couleur et une lumière ; courbe : l'aplati des cercles vus d'en haut. On empile les disques, du bas vers le haut."""
    V, R_ = (np.array(q, np.float32) for q in zip(*profil)); h = float(V[-1]); L = float(R_.max()); haut = max(0, float((courbe * R_ - V).max())); W, T = round(2 * L) + 2 * marge, round(haut + h + courbe * L) + 2 * marge; X = np.arange(W, dtype=np.float32) - W / 2; Y = np.arange(T, dtype=np.float32) - marge - haut; o = np.full((T, W), -1, np.float32)
    n = np.arange(math.ceil(h), -1, -1, dtype=np.float32); Rn = np.interp(n, V, R_)
    for v, R in zip(n, Rn): i, j = np.searchsorted(Y, (v - courbe * R, v + courbe * R + 1)); k, l = np.searchsorted(X, (-R, R)); z = o[i:j, k:l]; z[((X[k:l] / max(R, .5)) ** 2)[None, :] + (((Y[i:j] - v) / max(courbe * R, .5)) ** 2)[:, None] <= 1] = v
    m = o >= 0; v = np.where(m, o, 0); R = np.maximum(np.interp(v, V, R_), 1); a = np.arctan2(X[None, :] / R, (Y[:, None] - v) / (courbe * R)); d = ndi.gaussian_filter1d(np.gradient(np.interp(np.arange(-20, h + 21), V, R_)), 3); p = np.interp(v, np.arange(-20, h + 21), d); q = 1 / np.sqrt(1 + p * p); dessus = (o >= 0) & (o < .5); a = np.where(dessus, 0, a); c, l = matiere_(np.where(dessus, X[None, :], a * R), np.where(dessus, Y[:, None] * 2, v + np.mod(Y[:, None] - v, 1)), a)
    li = .60 + q * (-.36 * np.sin(a) + .28 * np.cos(a)) + .30 * q * np.clip(p, -1.2, 2.6); li = np.where(o < .5, .98 - .10 * (Y[:, None] / T), li); li = ndi.gaussian_filter(li, 1.2); li = (doux + (1 - doux) * li) * l * _grain(T, W, graine, .07); im = Image.fromarray(np.dstack([_rampes(c, np.clip(li, 0, 2)), ndi.gaussian_filter(m.astype(np.float32), .7) * 255]).clip(0, 255).astype(np.uint8), "RGBA"); im = contourner(im, trait) if trait else im; return im.crop(im.getbbox())


def _rampes(c, l): k = np.clip(l, .02, 1)[..., None] ** np.array([.84, 1.0, 1.14], np.float32); e = np.clip(l - 1, 0, 1)[..., None] * .55; return (c * k) * (1 - e) + np.array([255, 247, 226], np.float32) * e


def briques(rang=26, long=58, couleurs=("#A9502F", "#96432A", "#BC6239", "#C9744A", "#8A3B26"), joint="#C9A47A", graine=1, suie=None):
    """Des rangs de briques. suie : (haut, bas), entre lesquels elles noircissent."""
    r = np.random.default_rng(graine); T = r.integers(0, len(couleurs), (400, 400)); J = r.uniform(.86, 1.10, (400, 400)); P = np.stack([rvb(c) for c in couleurs])
    def f(s, v, R):
        w = v / rang + .05 * np.sin(s / 31 + graine); i = np.floor(w).astype(int); u = s / long + (i % 2) * .5 + 100; j = np.floor(u).astype(int); a, b = (u - j) * long, (w - i) * rang; e = np.minimum(np.minimum(a, long - a), np.minimum(b, rang - b)); m = _lisse(1.0, 3.2, e)[..., None]
        c = P[T[i % 400, j % 400]] * m + rvb(joint) * (1 - m); l = J[i % 400, j % 400] * (.78 + .22 * m[..., 0]) * (1 + .16 * np.exp(-((b - 4) / 2.2) ** 2) * m[..., 0] - .20 * np.exp(-((rang - b - 4) / 2.6) ** 2) * m[..., 0])
        if suie: q = np.clip((v - suie[1]) / (suie[0] - suie[1]), 0, 1)[..., None]; c = c * (1 - .78 * q) + rvb("#2A1A16") * .78 * q
        return c, l
    return f


def enduit(couleur=PATE, bosses=.05, graine=1):
    """Un crépi gonflé comme une pâte."""
    def f(s, v, a): h, w = s.shape; b = ndi.gaussian_filter(np.random.default_rng(graine).standard_normal((h, w)), 9); return np.ones(s.shape + (3,), np.float32) * rvb(couleur), 1.04 + bosses * b / b.std()
    return f


def jute(couleur=JUTE, plis=9, long=46, graine=1):
    """La toile des sacs : une trame, et des plis qui partent du col."""
    def f(s, v, a): return np.ones(s.shape + (3,), np.float32) * rvb(couleur), (1.06 + .07 * np.sin(s / 1.35) * np.sin(v / 1.35)) * (1 - .42 * np.exp(-np.clip(v, 0, None) / long) * np.abs(np.sin(a * plis / 2 + graine)) ** .7) * (1 + .05 * np.sin(s / 23 + v / 31 + graine))
    return f


def plat(w, h, matiere_, graine=1):
    """La même matière, à plat, pour les faces des boîtes."""
    y, x = np.mgrid[0:h, 0:w].astype(np.float32); c, l = matiere_(x, y, None); return Image.fromarray(np.dstack([_rampes(c, np.clip(l * _grain(h, w, graine, .08) * .98, 0, 2)), np.full((h, w), 255.)]).clip(0, 255).astype(np.uint8), "RGBA")


def disque(l, couleur, plat_=.42, relief=8, graine=1, creux=False):
    """Le dessus d'un volume rond."""
    h = round(l * plat_); y, x = np.mgrid[0:h, 0:l]; r = np.hypot((x - l / 2) / (l / 2), (y - h / 2) / (h / 2)); a = np.clip((1 - r) * h / 2, 0, 1) * 255; q = (y / h - .5) * (-.5 if not creux else 1.0); return contourner(peau(np.clip((1.0 + q * .5) * _grain(h, l, graine, .07), 0, 2), couleur, a), 2)


def cordage(s, pts, e=26, couleur=CORDE, pas=1.25, ombre=.4, lisse=6):
    """Une vraie grosse corde, avec ses torons, qui passe par les points donnés."""
    from scipy.spatial import cKDTree
    q = np.array(pts, float); L = np.r_[0, np.cumsum(np.hypot(*np.diff(q, axis=0).T))]; u = np.arange(0, L[-1], 1.5); q = np.stack([ndi.gaussian_filter1d(np.interp(u, L, q[:, i]), lisse, mode="nearest") for i in (0, 1)], 1); t = np.gradient(q, axis=0); t /= np.linalg.norm(t, axis=1)[:, None] + 1e-6
    x0, y1 = math.floor(q[:, 0].min() - e), math.ceil(q[:, 1].max() + e); w, h = math.ceil(q[:, 0].max() + e) - x0, y1 - math.floor(q[:, 1].min() - e); Y, X = np.mgrid[0:h, 0:w]; d, i = cKDTree(q).query(np.dstack([X + x0, y1 - Y]).reshape(-1, 2)); d, i = d.reshape(h, w), i.reshape(h, w)
    dx, dy = X + x0 - q[i, 0], y1 - Y - q[i, 1]; v = np.clip((dx * -t[i, 1] + dy * t[i, 0]) / (e / 2), -1, 1); f = np.sqrt(1 - v * v); nx, ny = -t[i, 1] * v, t[i, 0] * v; k = np.abs(np.sin(math.pi * (u[i] / (e * pas) + v * .42))) ** .55; l = (.52 + .46 * (-.45 * nx + .62 * ny + .72 * f)) * (.52 + .56 * k) * _grain(h, w, 3, .07); a = np.clip(e / 2 - d, 0, 1) * 255
    return s.pose(contourner(peau(np.clip(l * 1.12, 0, 2), couleur, a), 2), x0 + w / 2, y1 - h / 2, ombre, "centre")


def farine(s, x, y, l, h=None, c=FARINE):
    """Un petit tas de farine au pied."""
    im = teinter(prendre("i:farine-tas", large=l, c1=c), c, .8, .15); im = taille(im, (h or im.height) / im.height, 1) if h else im; return s.pose(im, x, y, .25)


# ---- Le pilier ----
def voussoirs(s, p, larg=58, n=8, suie=.5, graine=1, ep=(13, 8)):
    """Un départ d'arc, brique par brique, le long d'un chemin ; il noircit en montant, et il s'arrête quand il en a assez."""
    r = random.Random(graine); q = np.array(p, float); L = np.r_[0, np.cumsum(np.hypot(*np.diff(q, axis=0).T))]; at = lambda f: np.array([np.interp(f * L[-1], L, q[:, i]) for i in (0, 1)])
    for i in range(n):
        A, B = at((i + .04) / n), at((i + .96) / n); t = unite(B - A); N = np.array([-t[1], t[0]]) * larg / 2; k = r.uniform(.94, 1.04) * (1 if i < n - 1 else .62); c = rvb(r.choice(("#A9502F", "#96432A", "#BC6239", "#C9744A"))); c = c + (rvb("#33201A") - c) * suie * (i + 1) / n; h = "#%02X%02X%02X" % tuple(int(v) for v in c); tailler(s, [[tuple(A - N), tuple(A + N * k), tuple(B + N * k), tuple(B - N * (1 if i < n - 1 else .3))]], h, "#6E3420", ep=ep, graine=graine + i, ombre=.2, rond=1.5)
    return s


def pendu(s, x, y, im, k=16): fil(s, [(x, y), (x, y - k)], "#4A3B33", 6); return s.pose(im, x, y - k - im.height + 6, .4)
def pelle(h, c="#C98B50"): return prendre("o:pelle", haut=h, c1=c, c2="#8A5A34")


def pilier(R=60, h=392, bras=(-1, 1), bouche=False, g=1):
    s = Scene(1000, 1000); f = tourner([(0, R), (h - 62, R * .97), (h - 58, R * 1.26), (h - 40, R * 1.30), (h - 36, R * 1.42), (h, R * 1.46)], briques(24, 46, graine=g, suie=(0, 190))); s.pose(f, 0, -R * .10); z = f.height - R * .55
    arcs = lambda: [voussoirs(s, [(k * R * .50, z + 22), (k * R * .70, z + 74), (k * R * 1.36, z + 132), (k * R * 2.5, z + 180)], R * .92, 7, .66, g + 3 + k) for k in bras]
    c = tourner([(0, R * 1.30), (15, R * 1.34), (40, R * 1.04), (48, R * 1.03)], enduit("#D8B98E", graine=g), .34); s.pose(c, 0, z - 34, .45); arcs(); return s, z


def pilier_de_fournil():
    """Le pilier de l'établissement : il tient les voûtes, les pelles, et les conversations."""
    s, z = pilier(62, 396); y = z - 116; fil(s, [(66 * math.sin(math.radians(a)), y - 24 * math.cos(math.radians(a))) for a in range(-92, 93, 12)], "#5B4A40", 13); farine(s, -8, -34, 268, 62)
    pendu(s, -44, y - 16, pelle(236), 6); pendu(s, 52, y - 18, changer(prendre("o:poele", haut=132, c1=NOYER, c2=NOYER), "gris", CUIVRE), 6); pendu(s, 4, y - 24, changer(prendre("o:louche", haut=150, c1=NOYER, c2=NOYER), "gris", CUIVRE), 10); return s.pose(prendre("i:farine-sac", haut=118, c1=JUTE, c2=FARINE), 84, -30, .4)


def pilier_qui_chauffe():
    """Un pilier plus large, avec un petit four dans le ventre. Tout le quartier s'y adosse."""
    s, z = pilier(82, 300, (1,), g=11); farine(s, 10, -34, 280, 56); s.pose(lueur(300, BRAISE, .7), 0, 60, 0, "centre").pose(arche(116, 128, "#D8B98E", 14), 0, 44, .4).pose(arche(88, 106, "#2A130E", 4), 0, 44, 0).pose(prendre("fx-flamme", haut=104), 0, 44, 0).pose(coussin(132, 22, 6, "#D8B98E", 9), 0, 30, .4)
    y = z - 58; fil(s, [(86 * math.sin(math.radians(a)), y - 32 * math.cos(math.radians(a))) for a in range(-92, 93, 12)], "#5B4A40", 13)
    for x, a in ((-58, 8), (-20, -4), (24, 5), (62, -7)): pendu(s, x, y - 26 + abs(x) * .16, epi(88, a), 4)
    for g, x, q, l in (("miche", -66, 22, 54), ("miche", -22, 28, 50), ("brioche", -46, -4, 66)): s.pose(pain(g, l, "#E8A24A"), x, z + q, .4)                       # elles refroidissent, là-haut, à l'abri des gourmands
    return s


@functools.lru_cache(None)
def epi(h, a=0, c=CROUTE):
    """Une baguette bien cuite, avec ses coups de lame."""
    im = tourner([(0, 2), (h * .05, h * .085), (h * .20, h * .125), (h * .80, h * .125), (h * .95, h * .085), (h, 3)], lambda s, v, q: (rvb("#F6D9A2") + (rvb(c) - rvb("#F6D9A2")) * _lisse(.10, .22, np.abs(np.mod(v / (h * .19) + s / (h * .24), 1) - .5))[..., None], np.ones(s.shape, np.float32) * 1.05), .3, doux=.25); return im.rotate(a, Image.BICUBIC, expand=True) if a else im


# ---- Le sac de nœuds ----
def sac(l, h, g=1, c=JUTE, incline=0):
    """Un sac dodu, serré au col."""
    k = l / 2; im = tourner([(0, k * .36), (h * .06, k * .30), (h * .11, k * .24), (h * .16, k * .30), (h * .30, k * .74), (h * .52, k * .98), (h * .76, k), (h * .93, k * .88), (h, k * .74)], jute(c, 13, h * .20, g), .34, g, doux=.12); im = saupoudrer(im, FARINE, .55, g); return im.rotate(incline, Image.BICUBIC, expand=True) if incline else im


def noeud(s, x, y, k=1.0, e=28, c=CORDE):
    """Le nœud. On ne sait plus qui l'a fait, ni surtout comment."""
    f = lambda p: [(x + a * k, y + b * k) for a, b in p]; w = lambda p, **q: cordage(s, f(p), e * k, c, lisse=13, **q); w([(-14, 6), (-70, 60), (-142, 66), (-150, 6), (-96, -26), (-20, 0)]); w([(14, 6), (62, 74), (134, 92), (152, 28), (100, -20), (20, 0)]); w([(-4, 4), (-44, 92), (-10, 148), (44, 128), (34, 60), (2, 4)]); w([(-62, 34), (-30, 10), (20, 34), (66, 22)]); return w([(-46, -10), (-20, 30), (26, 34), (48, 4), (22, -24), (-22, -26), (-46, -6), (-34, 20)])


def sac_de_noeuds():
    """Trois sacs de farine et un seul nœud : c'est lui le plus gros."""
    s = Scene(900, 800); s.pose(sac(168, 190, 5, "#B98A52", 14), -92, 6).pose(sac(166, 178, 8, "#D3A76E", -16), 100, 0, .45).pose(sac(206, 236, 2), 0, -30, .45); farine(s, -96, -32, 116, 40); cordage(s, [(-104, 70), (-58, 42), (0, 34), (58, 44), (108, 76)], 25, lisse=13); cordage(s, [(-36, 176), (-88, 120), (-120, 40), (-150, -14)], 24, lisse=13); noeud(s, 0, 186, .98); return cordage(s, [(36, 172), (84, 110), (106, 34), (150, -4), (182, -16)], 24, lisse=13)


def sac_qui_se_noue():
    """Il a voulu se croiser les bras. Il est resté comme ça."""
    s = Scene(900, 800); s.pose(sac(268, 292, 12, "#D0A267"), 0, -30); farine(s, 112, -32, 120, 42)
    cordage(s, [(-126, 136), (-96, 92), (-20, 74), (56, 104), (92, 92), (70, 60)], 27, lisse=13); cordage(s, [(126, 136), (96, 88), (24, 66), (-50, 98), (-92, 84), (-70, 52)], 27, lisse=13); cordage(s, [(-24, 62), (10, 96), (44, 78), (22, 44), (-14, 52), (-20, 88)], 27, lisse=11); noeud(s, 0, 238, .80, 32); return s


def pelote(s, x, y, R, e=24, graine=1):
    """Une boule de corde : des tours, encore des tours, et un dernier pour la route."""
    s.pose(boule(2 * R - 6, "#7A4E22", 0), x, y, .4, "centre")
    for j, (t, k0, k1, n) in enumerate(((24, -.93, .93, 9), (112, -.62, .50, 6), (66, -.12, .62, 4), (158, -.50, -.10, 3))):
        u, w = np.array([math.cos(math.radians(t)), math.sin(math.radians(t))]), np.array([-math.sin(math.radians(t)), math.cos(math.radians(t))])
        for i in range(n):
            k = k0 + (k1 - k0) * i / (n - 1); m = math.sqrt(1 - k * k * .86); cordage(s, [tuple(np.array([x, y]) + (R - e * .42) * (u * math.cos(v) * m + w * (k * .93 + .26 * math.sin(v) * (1 if j % 2 else -1) * m))) for v in np.linspace(.04, math.pi - .04, 14)], e, ("#F2B95C", "#E3A548", "#F7C878")[(i + j) % 3], ombre=.28, lisse=3)
    return s


def sac_en_pelote():
    """La pelote a gagné : on ne voit plus que les cols."""
    s = Scene(900, 800); s.pose(sac(158, 176, 21, "#CFA069", 44), -104, 78).pose(sac(158, 176, 22, "#B07F48", -42), 106, 82).pose(sac(160, 186, 23, JUTE, 4), 4, 130); pelote(s, 0, 88, 116); return cordage(s, [(64, 4), (112, -14), (166, 0), (176, 36), (150, 52)], 24, lisse=13)


# ---- L'échelle, les poussins, les tas ----
def repere_(tourne, x=0, y=6): a = math.radians(tourne); u, v = H * math.cos(a) + D * math.sin(a), D * math.cos(a) - H * math.sin(a); C = H * x + D * y; return u, v, lambda i, j, z: C + u * i + v * j + Z * z


def pain(genre, h, c):
    """Du plus humble au plus fier."""
    if genre == "miche": return prendre("i:pain-rond", haut=h, c1=c, c2=c)
    if genre == "brioche": return prendre("i:brioche", haut=h, c1=c, c2="#FFF1D6")
    return epi(h, 78, c)


def couronne_de_pain(l, c="#F0A63C"):
    """Une couronne briochée, vernie, avec ses perles de sucre."""
    s = Scene(500, 400); n = 11
    for i in sorted(range(n), key=lambda i: -math.sin(2 * math.pi * i / n)): a = 2 * math.pi * i / n; s.pose(peluche(boule(l * .34, c, .7, .86), i), l * .34 * math.cos(a), l * .16 + l * .155 * math.sin(a), .35, "centre")
    r = random.Random(3); [s.pose(boule(l * .045, "#FFFDF4", .3), l * .34 * math.cos(q) + r.uniform(-8, 8), l * .24 + l * .155 * math.sin(q) + r.uniform(-4, 8), .2, "centre") for q in (r.uniform(0, 6.28) for _ in range(26))]; return s.rendu()


def peluche(im, graine=1, force=.12): a = np.asarray(im).astype(np.float32).copy(); a[..., :3] *= _grain(a.shape[0], a.shape[1], graine, force)[..., None]; return Image.fromarray(a.clip(0, 255).astype(np.uint8), "RGBA")


ACIER = "#C9BBAE"
def etagere(tourne=20, rangs=(), W=190, P=92, h=470, x=0):
    """Une échelle à pains sur roulettes. rangs : pour chaque étage, du bas vers le haut, ses pains."""
    s = Scene(900, 900); u, v, p = repere_(tourne, x); e = lambda *q: ecran(p(*q)); m = (matiere(ACIER, 60, 60, 1, .08), matiere(ACIER, 60, 60, 2, .08), matiere("#E3D8CB", 60, 60, 3, .06)); pas = (h - 40) / len(rangs)
    for i in (-1, 1): boite(s, p(i * W / 2 - 5, -P, 26), u * 10, v * 10, Z * (h - 26), m, .2)
    for k, r in enumerate(rangs):
        z = 34 + pas * k; boite(s, p(-W / 2, -P, z), u * W, v * P, Z * 8, m, .35)
        for i, (g, q, c) in enumerate(r): im = pain(g, q, c); X, Y = e((i + .5) / len(r) * (W - 14) - W / 2 + 7, -26, z + 8); s.pose(im, X, Y - 8, .4)
    for i in (-1, 1): boite(s, p(i * W / 2 - 5, -10, 26), u * 10, v * 10, Z * (h - 26), m, .3)
    boite(s, p(-W / 2 - 5, -P, h), u * (W + 10), v * P, Z * 9, m, .4)
    for i in (-1, 1): X, Y = e(i * W / 2, -5, 0); s.pose(prendre("i:roue", haut=44, c1="#4A3830", c2=ACIER), X, Y - 14, .35)
    return s, e, h + 9


NOIRS = ("#5E3826", "#6B4029", "#56321F"); DORES = ("#E09A44", "#EBA94E", "#D98E3C")
def echelle_sociale():
    """L'échelle sociale : en bas, on se serre ; en haut, il n'y a qu'une place, et elle a une couronne."""
    r = [[("miche", 40, NOIRS[i % 3]) for i in range(5)], [("miche", 44, ("#7A4A2C", "#6B4029")[i % 2]) for i in range(4)], [("miche", 50, ("#A8693A", "#96592F")[i % 2]) for i in range(3)], [("miche", 56, DORES[i]) for i in range(2)], [("brioche", 66, "#EFA944")]]; s, e, z = etagere(20, r)
    X, Y = e(0, -46, z); s.pose(coussin(150, 34, 16, "#B8322A", 14), X, Y - 12, .4).pose(couronne_de_pain(132), X, Y + 6, .4); return farine(s.pose(prendre("h:couronne-avant", haut=70, c1="#F7C04A", c2="#D8432F"), X, Y + 62, .4), -44, -34, 150, 34)


def echelle_a_gravir():
    """Un petit pain noir a sorti sa propre échelle. Là-haut, on le regarde monter."""
    r = [[("miche", 42, NOIRS[i % 3]) for i in range(4)], [("miche", 48, "#7A4A2C") for i in range(3)], [("miche", 54, "#B27440") for i in range(3)], [("brioche", 74, DORES[i]) for i in range(2)]]; s, e, z = etagere(-20, r, 200, 92, 400, -14); X, Y = e(-30, -46, z)
    s.pose(coussin(116, 30, 14, "#B8322A", 12), X, Y - 10, .4).pose(prendre("i:brioche", haut=104, c1="#F0A63C", c2="#FFF1D6"), X, Y + 8, .4); q = Scene(200, 620); [fil(q, [(k, 0), (k * .8, 520)], "#B9793F", 11) for k in (-24, 24)]; [fil(q, [(-23, 24 + 38 * i), (23, 24 + 38 * i)], "#D49A58", 8) for i in range(13)]; s.pose(q.rendu().rotate(-13, Image.BICUBIC, expand=True), 86, -26, .45)
    m = prendre("i:pain-rond", haut=66, c1="#5E3826", c2="#5E3826"); s.pose(m, 92, 214, .5); [s.pose(boule(17, "#FFFDF6", .2), x, 254, .2, "centre").pose(boule(9, "#241410", .8), x + 2, 257, 0, "centre") for x in (80, 104)]; return farine(s, -70, -34, 130, 32)


def braisillon(h, miroir=False, g=1):
    """Un poussin de braise, avec une flamme pour houppette."""
    p = prendre("m:poussin-d-etoile", haut=h, miroir=miroir); p = teinter(changer(p, "gris", "#FFD36A"), "#FF8420", .72); a = np.asarray(p).astype(np.float32).copy(); H_, W = a.shape[:2]; b = ndi.gaussian_filter(np.random.default_rng(g).standard_normal((H_, W)), h * .030); b /= b.std(); y = np.arange(H_)[:, None] / H_; q = (_lisse(.55, 1.0, b + (y - .5) * 1.7) * (y > .42))[..., None]; e = np.exp(-((b + (y - .5) * 1.7 - .55) / .22) ** 2)[..., None] * (y > .42)[..., None]
    a[..., :3] = a[..., :3] * (1 - q * .80) + rvb("#2E1C18") * q * .80; a[..., :3] += (rvb("#FFE27A") - a[..., :3]) * e * .55; s = Scene(600, 700); s.pose(lueur(round(h * 1.7), BRAISE, .55), 0, h * .5, 0, "centre").pose(Image.fromarray(a.clip(0, 255).astype(np.uint8), "RGBA"), 0, 0, .3); return s.pose(prendre("fx-flamme", haut=h * .46), h * (.06 if miroir else -.06), h * .80, 0)


def charbons(s, pts, g=1):
    """Des boulets noirs, encore chauds en dedans."""
    r = random.Random(g)
    for x, y, l in pts: im = prendre("i:charbon", large=l, c1="#40302B", c2="#40302B"); im = im.transpose(Image.FLIP_LEFT_RIGHT) if r.random() < .5 else im; s.pose(lueur(round(l * 1.1), "#FF6A1A", .55), x, y + l * .20, 0, "centre").pose(im.rotate(r.uniform(-14, 14), Image.BICUBIC, expand=True), x, y, .3)
    return s


def poser(s, q, x, y, ombre=.3): b = q.im.getbbox(); return s.pose(q.im.crop(b), x + (b[0] + b[2]) / 2 - q.ox, y + q.oy - b[3], ombre)


def braisillons():
    """Une nichée de braises. Ça piaille, et ça réchauffe."""
    s = Scene(); farine(s, 0, -14, 420, 74, "#CDBFB2"); charbons(s, ((-120, 44, 120), (0, 60, 130), (120, 44, 120)), 2); poser(s, braisillon(168, False, 1), -84, 34); poser(s, braisillon(168, True, 4), 88, 34); poser(s, braisillon(196, False, 7), 2, 6); return charbons(s, ((-134, -16, 112), (-48, -28, 96), (54, -28, 100), (136, -14, 108)), 5)


def braisillon_au_nid():
    """Celui-là vient d'éclore : son charbon est encore tiède."""
    s = Scene(); farine(s, 0, -16, 330, 70, "#CDBFB2"); poser(s, braisillon(236, True, 11), 0, 58); o = np.asarray(tourner([(0, 104), (60, 122), (120, 108), (170, 62), (184, 20)], lambda q, v, a: (np.ones(q.shape + (3,), np.float32) * rvb("#4A3833"), .95 + .25 * np.sin(q / 17 + v / 13) * np.sin(q / 11 - v / 23)), .34)).copy(); h, w = o.shape[:2]; x = np.arange(w); d = 26 + 22 * np.abs(((x / 34) % 1) * 2 - 1); o[..., 3] = np.where(np.arange(h)[:, None] < d + 24 * (1 - np.abs(x / w * 2 - 1) ** 2) ** .5, 0, o[..., 3]); o = Image.fromarray(o, "RGBA"); s.pose(lueur(330, "#FF6A1A", .6), 0, 60, 0, "centre").pose(contourner(o.crop(o.getbbox()), 3), 0, -22, .4); return charbons(s, ((-122, -20, 92), (124, -24, 88)), 3)


def devant(im, plat_, bord=3):
    """Ce qui reste d'un pot quand on a posé quelque chose dedans : la lèvre et le ventre, devant."""
    a = np.asarray(im).copy(); h, w = a.shape[:2]; X = (np.arange(w) - w / 2) / (w / 2 - bord); y = plat_ * (w / 2 - bord) * (1 + np.sqrt(np.clip(1 - X * X, 0, 1))) + bord; a[..., 3] = np.where(np.arange(h)[:, None] < y - 7, 0, a[..., 3]); return Image.fromarray(a, "RGBA")


def cuivre(c=CUIVRE, martele=.08): return lambda q, v, a: (np.ones(q.shape + (3,), np.float32) * rvb(c), 1.02 + martele * np.sin(q / 8) * np.sin(v / 8) + .22 * np.exp(-((a + .75) / .16) ** 2))


def braisillons_au_brasero():
    """Le brasero était gratuit. Ils sont restés."""
    s = Scene(); [fil(s, [(x, 150), (x * 1.55, -14)], "#7A4A2C", 17) for x in (-64, 64)]; fil(s, [(0, 120), (0, -30)], "#7A4A2C", 17); b = tourner([(0, 148), (12, 152), (20, 140), (58, 112), (92, 50)], cuivre(), .24, doux=.1); s.pose(b, 0, 76, .4); s.pose(taille(boule(270, "#3A2620", 0), .22, 1), 0, 150, 0); charbons(s, ((-70, 176, 92), (4, 184, 96), (74, 176, 92)), 9)
    poser(s, braisillon(158, False, 21), -56, 150); poser(s, braisillon(158, True, 24), 58, 146); return s.pose(devant(b, .24), 0, 76, .45)


def tamis(l, c="#C98B50"):
    """Un tamis, vu d'en haut."""
    r = l / 2; s = Scene(700, 500); im = tourner([(0, r), (l * .22, r * .98)], lambda q, v, a: (np.ones(q.shape + (3,), np.float32) * rvb(c), 1.04 + .08 * np.sin(v / 2.1) - .30 * (np.abs(v - l * .11) < 2.2)), .40); s.pose(im); h = round(l * .37); w = round(l * .92); y, x = np.mgrid[0:h, 0:w]; g = (np.minimum(np.abs((x + y * 2.2) % 13 - 6.5), np.abs((x - y * 2.2) % 13 - 6.5)) < 1.5); m = ((x / w * 2 - 1) ** 2 + (y / h * 2 - 1) ** 2) < 1
    t = np.dstack([np.where(g[..., None], rvb("#F6E8CC"), rvb("#8C6B4C")) * (.86 + .13 * y / h)[..., None], m * 255]).clip(0, 255).astype(np.uint8); return s.pose(contourner(Image.fromarray(t, "RGBA"), 2, "#5A3820"), 0, im.height - l * .40 - 4, 0).rendu()


def cone_de_farine(l, h, g=1):
    """Un petit sommet, tout frais."""
    im = tourner([(0, 4), (h * .10, l * .05), (h * .5, l * .24), (h * .85, l * .42), (h, l * .5)], enduit(FARINE, .035, g), .30, g, doux=.52); return saupoudrer(im, "#FFFFFF", .4, g)


def tas_mise():
    """Un tas de farine tamisée, au grain près. L'avalanche était prévue."""
    s = Scene(); s.pose(tamis(230).rotate(-62, Image.BICUBIC, expand=True), 128, -10, .3); s.pose(cone_de_farine(330, 210, 3), -34, -28, .4); return farine(farine(s, -132, -34, 130, 34), 82, -34, 150, 38)


def tas_mise_en_cours():
    """Le tamis travaille. Il neige sur la petite montagne."""
    s = Scene(); s.pose(cone_de_farine(290, 130, 6), 0, -28, .4)
    for x in (-132, 132): s.pose(tourner([(0, 17), (20, 13), (34, 20), (150, 20), (166, 13), (190, 17)], lambda q, v, a: (np.ones(q.shape + (3,), np.float32) * rvb("#C98B50"), 1 + .06 * np.sin(v / 1.7)), .4), x, -16, .4)
    r = random.Random(4); k = Image.new("RGBA", (220, 130)); d = ImageDraw.Draw(k); [d.line([(x, y), (x, y + r.uniform(8, 26))], fill=(255, 250, 238, r.randrange(120, 230)), width=3) for x, y in ((r.uniform(4, 216), r.uniform(0, 104)) for _ in range(95))]; s.pose(k, 0, 74, 0); s.pose(tamis(320, "#B9773F"), 0, 142, .4); return s.pose(taille(cone_de_farine(150, 70, 9), 1), 0, 206, .3)


# ---- Le village ----
def tuiles(couleur="#B5532E", rang=24, large=34, graine=1):
    """Des écailles de terre cuite, en rangs."""
    r = np.random.default_rng(graine).uniform(.82, 1.12, (300, 300))
    def f(s, v, a):
        w = v / rang; o = np.ones(s.shape, np.float32) * .6; best = np.zeros(s.shape, bool)
        for k in (0, 1): i = np.floor(w).astype(int) - k; u = s / large + (i % 2) * .5 + 100; j = np.floor(u).astype(int); x, y = (u - j) * 2 - 1, (w - i) / 1.5; m = (y < 1 - .42 * np.abs(x) ** 2.6) & ~best; o = np.where(m, r[i % 300, j % 300] * (.80 + .34 * np.clip(y, 0, 1) - .40 * _lisse(.84, 1.0, np.abs(x)) - .34 * _lisse(.10, 0, y / np.maximum(1 - .42 * np.abs(x) ** 2.6, .1) - .90 + 0 * y)), o); best |= m
        return np.ones(s.shape + (3,), np.float32) * rvb(couleur), o
    return f


def fenetre(d, clos=False, bois="#7A4526"):
    """Une fenêtre ronde, éclairée. Fermée : deux paupières."""
    s = Scene(300, 300)
    if clos: fil(s, [(d * .46 * math.cos(math.radians(a)), d * .30 * math.sin(math.radians(a))) for a in range(200, 341, 14)], "#5A3018", d * .15); return s.rendu()
    s.pose(boule(d, bois, .2), 0, 0, 0, "centre").pose(boule(d * .80, "#FFD27A", .5), 0, 0, 0, "centre"); y, x = np.mgrid[0:200, 0:200]; k = round(d * .74); s.pose(contourner(coussin(max(4, round(d * .09)), k, 2, bois, 3, trait=0), 1), 0, -k / 2, 0).pose(contourner(coussin(k, max(4, round(d * .09)), 2, bois, 3, trait=0), 1), 0, -d * .05, 0); return s.rendu()


def gueule(l, h, feu=True, c="#C9744A", n=11, noir="#2A130E"):
    """La bouche d'un four, et sa couronne de briques."""
    s = Scene(800, 800); r = l / 2; y = h - r; s.pose(arche(l, h, noir, 4), 0, 0, 0)
    if feu: s.pose(lueur(round(l * 1.5), "#FF9A2E", .85), 0, h * .32, 0, "centre").pose(prendre("fx-flamme", haut=h * .80), -l * .14, 4, 0).pose(prendre("fx-flamme", haut=h * .62, miroir=True), l * .20, 4, 0)
    e = r * .36; ra = random.Random(int(l))
    for k in (-1, 1): [tailler(s, [[(k * r, y * i / 3 + 2), (k * (r + e), y * i / 3 + 2), (k * (r + e), y * (i + 1) / 3 - 1), (k * r, y * (i + 1) / 3 - 1)][::k]], ra.choice((c, "#B75E38", "#D88A5C")), "#6E3420", ep=(2, 2), ombre=.15, rond=1) for i in range(3)]
    for i in range(n): a, b = math.pi * (i + .06) / n, math.pi * (i + .94) / n; tailler(s, [[(q * math.cos(z), y + q * math.sin(z)) for q, z in ((r, a), (r + e, a), (r + e, b), (r, b))]], ra.choice((c, "#B75E38", "#D88A5C")), "#6E3420", ep=(2, 2), ombre=.15, rond=1)
    return s.rendu()


def maison(k=1.0, toit="#B5532E", crepi=PATE, dort=False, dentelle="#FFF3DC", porte=True, g=1):
    """Une maison ronde comme une mère : la bouche au chaud, un bonnet de tuiles, et deux fenêtres pour surveiller."""
    s = Scene(1000, 1000); P = lambda p: [(a * k, b * k) for a, b in p]; s.pose(tourner(P([(0, 164), (30, 170)]), briques(max(9, 20 * k), max(18, 44 * k), graine=g), .36), 0, -24 * k); f = tourner(P([(0, 120), (18, 144), (70, 172), (140, 178), (200, 164), (232, 150)]), enduit(crepi, .045, g), .36, g, doux=.42); s.pose(f, 0, 0, .3); y = 222 * k
    c = tourner(P([(0, 26), (12, 30), (16, 23), (84, 25)]), briques(max(7, 15 * k), max(12, 26 * k), graine=g + 2), .34); t = tourner(P([(0, 10), (16, 44), (52, 104), (96, 158), (130, 192), (152, 206)]), tuiles(toit, max(9, 23 * k), max(12, 34 * k), g), .34, g, doux=.24); s.pose(c, 62 * k, y + 104 * k, .3); s.pose(t, 0, y - 50 * k, .5); n = 15
    for i in range(n): a = math.radians(-90 + 180 * (i + .5) / n); X, Y = 203 * k * math.sin(a), y + 16 * k - 70 * k * math.cos(a) * .98; s.pose(boule(48 * k, dentelle, .15, .92), X, Y + 10 * k, .28, "centre")
    for i in (-1, 1): s.pose(lueur(round(80 * k), "#FF8A6A", .45), i * 116 * k, 84 * k, 0, "centre"); q = fenetre(round(64 * k), dort); s.pose(lueur(round(130 * k), "#FFC45A", 0 if dort else .5), i * 84 * k, 134 * k, 0, "centre").pose(q, i * 84 * k, 134 * k, .3, "centre")
    if porte: s.pose(gueule(round(92 * k), round(104 * k), n=9 if k > .5 else 7), 0, -14 * k, .4)
    return s


def fumer(s, x, y, miroir=False, h=92): im = regler(teinter(prendre("fx-fumee", haut=h, miroir=miroir), "#F2DFC6", .9), 1.5); return s.pose(im, x + 6, y, 0)


def maison_mere():
    """La maison mère : elle a toujours un four d'avance, et des petits dans les jupes."""
    s = Scene(1200, 1100); m = maison(1.0, "#C8623A", g=1); fumer(s, 70, 470); poser(s, m, 0, 34, 0); poser(s, maison(.36, "#D98E45", "#F7E6C4", g=5), -158, -10, .45); poser(s, maison(.30, "#8A3B26", "#F2D3A2", g=7), 150, -22, .45); return poser(s, maison(.23, "#C9642F", "#FBEBCD", g=9), 92, -30, .4)


def maison_mere_qui_chante():
    """Le soir, elle ferme les volets et elle fredonne. Le petit dernier dort déjà."""
    s = Scene(1200, 1100); fumer(s, 70, 466, True); poser(s, maison(1.0, "#9C4A34", "#F6D9AE", True, "#FFE3B0", g=21), 0, 30, 0); return poser(s, maison(.40, "#D27A3E", "#FBEBCD", True, g=25), 150, -20, .45)


def carreaux(c="#C8402E", pas=17): return lambda s, v, a: (np.where((((np.floor(s / pas) + np.floor(v / pas)) % 2) > 0)[..., None], rvb(c), rvb("#FFF6E4")), 1.02 + .14 * np.sin(a * 13))


def levain_quatre_heures():
    """Le levain du village. À quatre heures, il a faim. À cinq heures, il a mangé le couvercle."""
    s = Scene(900, 1000); s.pose(pelle(330).rotate(11, Image.BICUBIC, expand=True), -158, -6, .3); gres = lambda q, v, a: (rvb("#B5713C") + (rvb("#E9C795") - rvb("#B5713C")) * _lisse(120, 84, v + 7 * np.sin(q / 15))[..., None], 1.03 + .10 * np.sin(v / 5.2) + .25 * np.exp(-((a + .8) / .15) ** 2)); j = tourner([(0, 116), (12, 126), (24, 120), (44, 112), (62, 122), (110, 158), (180, 166), (244, 146), (268, 132)], gres, .36, doux=.12); s.pose(j, 0, -26); z = j.height - 26
    b = tourner([(0, 124), (36, 130)], carreaux(), .36, doux=.2); s.pose(devant(b, .36), 0, z - 172, .4); [s.pose(coussin(36, 64, 8, "#C8402E", 12).rotate(q, Image.BICUBIC, expand=True), 60 + q * .5, z - 222, .35) for q in (-16, 18)]; pate = lambda g: (lambda q, v, a: (np.ones(q.shape + (3,), np.float32) * rvb("#F7E3BC"), np.ones(q.shape, np.float32) * 1.03))
    for x, l in ((-98, 104), (-58, 66), (-14, 128), (30, 74), (104, 84)): s.pose(coussin(36, l + 30, 18, "#F5DFB6", 15, trait=2), x, z - 76 - l - 6 * math.cos(x / 60), .35)
    d = tourner([(0, 10), (10, 62), (34, 100), (64, 122), (84, 132), (98, 128)], enduit("#F6E0B6", .045, 4), .36, 4, doux=.5); s.pose(d, 0, z - 130, .3)
    for x, y, l in ((-66, z - 34, 40), (-20, z - 58, 30), (58, z - 44, 46), (20, z - 8, 26)): s.pose(boule(l, "#EBCF9E", .5, .84), x, y, .2, "centre")
    c = tourner([(0, 104), (18, 106)], lambda q, v, a: (np.ones(q.shape + (3,), np.float32) * rvb("#B9773F"), 1 + .10 * np.sin((q * .2 + v) / 3.1)), .34); s.pose(c.rotate(-13, Image.BICUBIC, expand=True), 6, z - 24, .45).pose(boule(38, "#8A4F2A", .4), 14, z + 72, .4); q = Scene(200, 620); [fil(q, [(k, 0), (k * .86, 330)], "#B9793F", 11) for k in (-25, 25)]; [fil(q, [(-24, 22 + 38 * i), (24, 22 + 38 * i)], "#D49A58", 8) for i in range(8)]; return s.pose(q.rendu().rotate(9, Image.BICUBIC, expand=True), 124, -30, .4)


# ---- Le donjon, et le tout premier four ----
def veine(w, h, c=NOYER, planches=5, g=1):
    """Du bois verni, le fil debout."""
    r = np.random.default_rng(g); n = ndi.gaussian_filter(r.standard_normal((h, w)), (26, 1.3)); n = n / n.std(); m = ndi.gaussian_filter(r.standard_normal((h, w)), (60, 7)); m = m / m.std(); x = np.arange(w)[None, :] * planches / w; k = x - np.floor(x); t = r.uniform(.88, 1.10, planches + 1)[np.floor(x).astype(int)]; l = (1 + .07 * n + .08 * m) * t * (1 - .40 * np.exp(-(np.minimum(k, 1 - k) * w / planches / 1.8) ** 2)); return peau(np.clip(l, 0, 2), c)


def rouage(d, dents=12, c="#E2A63A", g=1):
    """Une roue dentée en laiton."""
    s = Scene(500, 500); r = d / 2; p = []
    for i in range(dents): a = 2 * math.pi * i / dents; q = math.pi / dents; p += [(k * math.cos(a + b * q), k * math.sin(a + b * q)) for k, b in ((r * .82, -.95), (r, -.55), (r, .55), (r * .82, .95))]
    tr = [(r * .50 * math.cos(math.radians(a)), r * .50 * math.sin(math.radians(a)), r * .17) for a in range(0, 360, 72)]; tailler(s, [p], c, "#8E5E1C", tr, ep=(6, 4), graine=g, rond=1.5); return s.pose(boule(r * .34, "#8E5E1C", .7), 0, 0, .3, "centre").rendu()


def porte_battant_la_mesure():
    """Un métronome grand comme une église. Il bat, on entre ; il ne bat plus, on est en retard."""
    s = Scene(1100, 1200); h = 590; u, v, p = repere_(17, -20, -60); w = lambda z: 206 - 118 * z / h; r = lambda z: 46 * z / h; q = lambda i, z, d=0: p(i, -r(z) + d, z); f = lambda z: -210 + r(z) * .6
    boite(s, p(-226, -236, -8), u * 452, v * 262, Z * 34, (matiere("#5B3420", graine=2), matiere("#6B3E26", graine=3), matiere("#8A5533", graine=4)), .35); peindre(s, [([p(w(0), -r(0), 26), p(w(0), -210, 26), p(w(h), f(h), h), p(w(h), -r(h), h)][3:] + [p(w(h), f(h), h), p(w(0), -210, 26), p(w(0), 0, 26)], veine(200, 420, "#6B3A22", 4, 5))], .4)
    face = veine(460, 620, "#9A5A32", 7, 8).copy(); d = ImageDraw.Draw(face); [d.rectangle((k, k, 459 - k, 619 - k), outline=c, width=e) for k, c, e in ((0, "#C98B4F", 16), (17, "#4A2816", 4), (30, "#B9773F", 5))]; peindre(s, [([q(-w(h), h), q(w(h), h), q(w(26), 26), q(-w(26), 26)], face)], .4)
    boite(s, p(-w(h) - 10, f(h) - 6, h), u * (2 * w(h) + 20), v * (r(h) * -1 - f(h) + 20), Z * 20, (matiere("#8E5E1C"), matiere("#E2A63A"), matiere("#F2C25A")), .4); X, Y = ecran(p(0, -80, h + 20)); s.pose(boule(56, "#E2A63A", .8), X, Y - 6, .4)
    n = Image.new("RGBA", (90, 420), tuple(int(k) for k in rvb("#F6E6C4")) + (255,)); d = ImageDraw.Draw(n); [d.line([(10 if i % 4 else 2, 14 + i * 23), (80 if i % 4 else 88, 14 + i * 23)], fill="#5A3018", width=5 if i % 4 else 9) for i in range(18)]; peindre(s, [([q(-30, 560, 3), q(30, 560, 3), q(44, 292, 3), q(-44, 292, 3)], n)], .3)
    for i, j, z, l, k, g in ((-150, 4, 62, 118, 13, 1), (156, 4, 60, 104, 11, 2), (-112, 4, 138, 72, 9, 3), (118, 4, 136, 66, 9, 4)): X, Y = ecran(q(i, z, j)); s.pose(rouage(l, k, g=g), X, Y, .4, "centre")
    X, Y = ecran(q(0, 26, 2)); s.pose(arche(208, 232, "#E2A63A", 12), X, Y - 6, .4).pose(arche(176, 214, "#1E0F0B", 4), X, Y - 6, 0).pose(lueur(230, "#FF7A1E", .75), X, Y - 40, 0)
    for k in (-1, 1): o = math.radians(58); a = p(k * 86, 4, 26); b = a + u * (-k * 86 * math.cos(o)) + v * 86 * math.sin(o); m = veine(120, 260, "#B9703C", 3, 12 + k).copy(); d = ImageDraw.Draw(m); [d.rectangle((0, y, 120, y + 16), fill="#4A3B33") for y in (56, 176)]; m = masquer(m, [(0, .30), (.35, .10), (1, 0), (1, 1), (0, 1)] if k > 0 else [(1, .30), (.65, .10), (0, 0), (0, 1), (1, 1)]); g, e = (a, b) if ecran(a)[0] < ecran(b)[0] else (b, a); peindre(s, [([g + Z * 226, e + Z * 226, e, g], m)], .4)
    c = matiere("#3A2C28", 220, 220, 5, .10).copy(); d = ImageDraw.Draw(c); [d.line([(0, y), (110, y + 40), (220, y)], fill="#6B544A", width=13) for y in range(-40, 240, 46)]; boite(s, p(-78, 0, -8), u * 156, v * 118, Z * 32, (rayures_("#E2A63A"), matiere("#4A3B33"), c), .4)
    A, B = ecran(q(0, 262, 16)), ecran(q(-150, 770, 16)); L = math.hypot(B[0] - A[0], B[1] - A[1]); t = math.degrees(math.atan2(A[0] - B[0], B[1] - A[1])); fil(s, [A, B], "#D8D2CB", 15); X, Y = [A[i] + (B[i] - A[i]) * .60 for i in (0, 1)]; o = Scene(300, 300); tailler(o, [[(-44, 46), (44, 46), (30, -46), (-30, -46)]], "#E2A63A", "#8E5E1C", ep=(12, 7), rond=3); s.pose(o.rendu().rotate(t, Image.BICUBIC, expand=True), X, Y, .45, "centre"); return s.pose(boule(44, "#E2A63A", .8), *A, .4, "centre")


def rayures_(c): return _v.rayures(120, 40, 34, c, SUIE)


def fissure(s, p, e=10, noir="#1A100E", clair="#9A7C6C", feu=False, g=1):
    """Une vraie fente, qui s'amincit en chemin. feu : il y a encore de la braise dedans."""
    r = random.Random(g); K = 3; o = Image.new("RGBA", (s.im.width * K, s.im.height * K)); d = ImageDraw.Draw(o); q = []
    for (x0, y0), (x1, y1) in zip(p, p[1:]): q += [(x0 + (x1 - x0) * i / 4 + r.uniform(-4, 4), y0 + (y1 - y0) * i / 4 + r.uniform(-3, 3)) for i in range(4)]
    q.append(p[-1]); n = len(q); X = lambda x, y: ((s.ox + x) * K, (s.oy - y) * K)
    for dx, dy, k, c in ((2.4, -2.4, 1.0, clair), (0, 0, 1.0, noir)) + (((0, 0, .72, "#FF7A1E"), (0, 0, .34, "#FFE08A")) if feu else ()):
        for i in range(n - 1): w = e * k * (1 - .82 * abs(i / (n - 1) * 1.5 - .5) ** 1.3 if i / (n - 1) > .33 else .55 + 1.35 * i / (n - 1)); a, b = X(q[i][0] + dx, q[i][1] + dy), X(q[i + 1][0] + dx, q[i + 1][1] + dy); d.line([a, b], fill=c, width=max(2, round(w * K))); d.ellipse((b[0] - w * K / 2, b[1] - w * K / 2, b[0] + w * K / 2, b[1] + w * K / 2), fill=c)
    o = o.resize(s.im.size, Image.LANCZOS); a = np.asarray(o).copy(); a[..., 3] = np.minimum(a[..., 3], np.asarray(s.im)[..., 3]); s.im.alpha_composite(Image.fromarray(a, "RGBA")); return s


VIEUX = ("#5C443A", "#4A362F", "#6B4F42", "#3E2D28", "#755A4A")
def pierre(c="#A58C76", large=120, rang=44, g=1): return briques(rang, large, (c, "#97806B", "#B39A83", "#8C7560"), "#6B5648", g)


def premier_four():
    """Le tout premier four. Il est froid. Au fond, une petite lueur blanche répète la même chose depuis le début."""
    s = Scene(1300, 1300); T = tourner; y = 0
    for R, h, g in ((420, 34, 1), (384, 34, 2), (350, 34, 3)): m = T([(0, R), (6, R + 3), (h, R + 3)], pierre(large=96, rang=40, g=g), .30, g); s.pose(m, 0, y - R * .30 + 100, .35); y += 31
    z = y + 4; dome = T([(0, 14), (18, 88), (58, 168), (122, 238), (206, 286), (292, 306), (330, 306)], briques(33, 74, VIEUX, "#8A705C", 5), .30, 5, doux=.06); s.pose(dome, 0, z - 8, .4); H_ = z - 8 + dome.height
    s.pose(T([(0, 330), (12, 334), (40, 318)], pierre("#8C7462", 90, 44, 7), .30, 7), 0, z - 14, .35)
    c = T([(0, 58), (10, 62), (30, 52), (92, 60)], briques(22, 40, VIEUX, "#8A705C", 9), .32, 9); a = np.asarray(c).copy(); x = np.arange(a.shape[1]); a[..., 3] = np.where(np.arange(a.shape[0])[:, None] < 10 + 34 * np.abs(((x / 41) % 1) * 2 - 1) * (x > 50), 0, a[..., 3]); s.pose(contourner(Image.fromarray(a, "RGBA"), 3), 6, H_ - 34, .4)
    fissure(s, [(-226, 420), (-180, 372), (-206, 326), (-158, 270), (-176, 214)], 15, g=1); fissure(s, [(-206, 326), (-246, 296), (-250, 240)], 9, g=2); fissure(s, [(250, 392), (212, 338), (238, 290), (206, 232)], 14, g=3); fissure(s, [(44, 566), (72, 520), (46, 482), (92, 438), (84, 404)], 12, g=4); fissure(s, [(-70, 508), (-96, 476), (-78, 446)], 8, g=5)     # il a craqué, mais pas cédé
    n = 13; r, e, w = 128, 50, 150; s.pose(arche(2 * r, r + w, "#120B0A", 4), 0, 92, .5)                                                 # la gueule, et l'escalier qui descend dedans
    for i in range(7): l, q = 236 - 25 * i, 96 + 17 * i; s.pose(coussin(l, 20, 3, "#%02X%02X%02X" % tuple(int(k * (1 - .125 * i)) for k in rvb("#A58C76")), 6, i), 0, q, .5)
    s.pose(lueur(210, "#EAF6FF", .75), 0, 250, 0, "centre").pose(regler(prendre("fx-flamme", haut=62), 1.6, .8, .06), 0, 214, 0)
    ra = random.Random(3); [tailler(s, [[(k * r, 92 + w * i / 3 + 2), (k * (r + e), 92 + w * i / 3 + 2), (k * (r + e), 92 + w * (i + 1) / 3 - 2), (k * r, 92 + w * (i + 1) / 3 - 2)][::k]], ra.choice(("#A58C76", "#97806B", "#B39A83")), "#5B483C", ep=(7, 5), ombre=.3, rond=2, graine=i) for i in range(3) for k in (-1, 1)]
    for i in range(n): a, b = math.pi * (i + .05) / n, math.pi * (i + .95) / n; k = e * (1.42 if i == n // 2 else 1); tailler(s, [[(q * math.cos(o), 92 + w + q * math.sin(o)) for q, o in ((r, a), (r + k, a), (r + k, b), (r, b))]], ra.choice(("#A58C76", "#97806B", "#B39A83")), "#5B483C", ep=(7, 5), ombre=.3, rond=2, graine=20 + i)
    for k in (-1, 1):                                                                                                                   # quatre colonnes, comme au temple
        for x, h in ((k * 262, 250), (k * 356, 214 if k < 0 else 118)): col = T([(0, 40), (12, 42), (22, 28), (h - 26, 32), (h - 16, 42), (h, 44)], lambda q, v, a: (np.ones(q.shape + (3,), np.float32) * rvb("#B39A83"), 1 + .20 * np.sin(a * 11) * (v > 22) * (v < h - 26)), .32, 11 + abs(x)); s.pose(col, x, 66 if abs(x) < 300 else 48, .45)
        tailler(s, [[(k * 214, 318), (k * 312, 318), (k * 312, 352), (k * 214, 352)][::k]], "#B39A83", "#6B5648", ep=(14, 10), ombre=.4, graine=30 + k, rond=2)
    s.pose(changer(teinter(prendre("i:epis", haut=104, c1="#E9C98F", c2="#C8A070"), "#D6BB95", .7), "vert", "#B39A83"), 2, 366, .45)
    for x, y, l, h in ((-300, 6, 260, 70), (318, 14, 250, 74), (-120, -20, 190, 44), (170, -26, 170, 40)): farine(s, x, y, l, h, "#C9BDB2")
    return s.pose(prendre("i:cendre", haut=70, c1="#8C7F76", c2="#8C7F76"), 396, -10, .3)


# ---- Les récoltes ----
def grain(d, g=1, humeur=0, c="#4A2F2B"):
    """Un grain de sarrasin : trois côtés, une petite tête, et pas beaucoup de place."""
    s = Scene(300, 300); r = random.Random(g); k = d / 100; tailler(s, [[(-46 * k, 6 * k), (0, -10 * k), (46 * k, 6 * k), (30 * k, 58 * k), (0, 100 * k), (-30 * k, 58 * k)]], c, "#2A1916", ep=(2, 2), graine=g, ombre=0, rond=6 * k); fil(s, [(3 * k, -4 * k), (2 * k, 40 * k), (0, 92 * k)], "#7A5148", 3.5 * k); u, v = r.choice(((-3, 0), (3, 0), (0, 3), (0, -3)))
    for x in (-15, 15): s.pose(boule(23 * k, "#FFFBF2", .1), x * k, 42 * k, .2, "centre").pose(boule(12 * k, "#1C1110", .9), (x + u) * k, (42 + v) * k, 0, "centre")
    if humeur == 0: fil(s, [(-9 * k, 18 * k), (0, 14 * k), (9 * k, 18 * k)], "#F2C9A8", 4 * k)
    elif humeur == 1: s.pose(boule(13 * k, "#F2A08A", .1), 0, 17 * k, 0, "centre")
    else: fil(s, [(-9 * k, 14 * k), (0, 19 * k), (9 * k, 14 * k)], "#F2C9A8", 4 * k)
    return s.rendu()


def ble_noir_de_monde():
    """Il y a foule sur la tige : « Pardon… pardon… vous descendez à la prochaine ? »"""
    s = Scene(); [fil(s, p, "#C4483A", 13) for p in ([(-8, 2), (-30, 60), (-74, 130)], [(8, 2), (34, 60), (80, 126)], [(0, 0), (4, 90), (0, 170)])]; f = lambda x, y, h, a: s.pose(prendre("i:feuille", haut=h, angle=a, c1="#7FA63E", c2="#7FA63E"), x, y, .3); f(-104, -16, 104, 58); f(106, -18, 104, -58); r = random.Random(6)
    fleur = lambda x, y, d: [s.pose(boule(d * .5, "#FFF9F0", .4), x + d * .34 * math.cos(a), y + d * .30 * math.sin(a), .22, "centre") for a in (0, 1.26, 2.51, 3.77, 5.03)] + [s.pose(boule(d * .30, "#F29A8A", .3), x, y, .2, "centre")]; [fleur(*q) for q in ((-128, 212, 56), (128, 204, 56), (-66, 292, 58), (70, 292, 56), (0, 322, 60))]
    P = [(x + r.uniform(-5, 5), y, r.uniform(-14, 14)) for y, l in ((218, (-62, 0, 62)), (160, (-104, -36, 34, 102)), (102, (-78, 0, 76)), (52, (-34, 36))) for x in l]
    for i, (x, y, a) in enumerate(P): s.pose(grain(92, i, i % 3, ("#5A3A34", "#4A2F2B", "#6B463D")[i % 3]).rotate(a - x * .12, Image.BICUBIC, expand=True), x, y - 22, .45)
    [fleur(*q) for q in ((-122, 118, 44), (120, 112, 44))]; return s


def baton(s, x0, y0, x1, y1, e, c, g=1):
    """Une branche bien droite, et sa coupe couleur de miel."""
    L = math.hypot(x1 - x0, y1 - y0); a = math.degrees(math.atan2(x1 - x0, y1 - y0)); im = peluche(coussin(round(e), round(L), 5, c, round(e * .5), g), g, .16); s.pose(im.rotate(-a, Image.BICUBIC, expand=True), (x0 + x1) / 2, (y0 + y1) / 2, .3, "centre"); return s.pose(contourner(taille(boule(e * 1.02, "#F2B95C", .25), .62, 1).rotate(-a, Image.BICUBIC, expand=True), 1), x1, y1, .15, "centre")


def derriere_les_fagots():
    """Devant, du bois tout bête. Derrière, le bon. Le bon a mis un ruban."""
    s = Scene(); r = random.Random(4)
    for i in sorted(range(15), key=lambda i: (i * 7) % 15): x = -1 + 2 * i / 14; baton(s, x * 34 - 26, 30, x * 128 - 34 + r.uniform(-8, 8), 262 - 60 * x * x + r.uniform(-26, 26), r.uniform(19, 25), r.choice(("#CDB69C", "#B9A084", "#DCC8AE", "#A98E72")), i)
    s.pose(prendre("i:bouteille", haut=214, c1="#6F8F3E", c2="#EFE0C2").rotate(-10, Image.BICUBIC, expand=True), 92, 44, .4); s.pose(coussin(136, 32, 12, "#D8432F", 12), -28, 112, .35); [s.pose(coussin(62, 44, 19, "#E2573F", 14).rotate(k * 22, Image.BICUBIC, expand=True), -28 + k * 36, 116, .35) for k in (-1, 1)]; s.pose(boule(32, "#B8322A", .4), -28, 124, .3)
    b = lambda l, a=0: prendre("i:buche", large=l, c1="#9C6236", c2="#F0C98A", angle=a); s.pose(b(160), -74, 4, .45).pose(b(154, 6), 80, -4, .45); return s.pose(b(166, -4), 4, -30, .5)


def brique_refractaire():
    """Une brique qui a dit non. Le reste du mur s'en remet mal."""
    s = Scene(); p = lambda x, y, a, g: s.pose(_v.contourner(_brique(104, 62, 46, g), 1).rotate(a, Image.BICUBIC, expand=True), x, y, .35); p(-116, 10, 0, 1); p(112, 14, 6, 2); p(-126, 56, -9, 3); p(120, 62, 14, 4); b = teinter(prendre("m:prix-barrage", haut=262), "#F6B874", .93, .06); a = np.asarray(b).astype(np.float32).copy(); h, w = a.shape[:2]; y = np.arange(h)[:, None] / h; x = np.arange(w)[None, :] / w; a[..., :3] *= (1 - .55 * _lisse(.13, .0, y) * (.6 + .4 * np.sin(x * 21)))[..., None]; b = Image.fromarray(a.clip(0, 255).astype(np.uint8), "RGBA"); s.pose(lueur(330, BRAISE, .45), 0, 130, 0, "centre").pose(b, 0, -26, .4)
    s.pose(lueur(110, "#FF8A24", .7), 70, 166, 0, "centre"); return fissure(s, [(84, 214), (64, 186), (82, 160), (62, 132), (74, 108)], 15, "#6B2410", "#FFD9A0", True, 3)


def _brique(l, p, h, g=1): t = Scene(400, 400); k = [matiere(c, 90, 60, g + i, .12) for i, c in enumerate((BRIQUE, "#BC6239", "#C9744A"))]; return pave(t, socle(l, p), l, p, h, k[1], k[0], k[2]).rendu()


# ---- Les communs, à la mode du four ----
def en_brique(nom="mur-pierres", c=BRIQUE, force=.80, herbe="#8A6A48"): return teinter(changer(prendre(nom), "vert", herbe), c, force)
def mur(): return saupoudrer(blanc_(en_brique(), .035, .25, 3, FARINE), FARINE, .35, 2)
def blanc_(im, *a): o = _v.blanc(im, *a[:3], a[3] if len(a) > 3 else FARINE); return o


def mur_qui_leve():
    """La pâte a levé derrière. Elle est passée par-dessus."""
    im = en_brique(c="#9C4A2E"); o = napper(im, "#F3DDB4", .11, 1.0, 8); m = np.zeros((im.height, im.width), np.uint8); m[:, round(im.width * .075):round(im.width * .905)] = 255; return Image.composite(o, im, Image.fromarray(m))


def mur_de_braise():
    """Un mur du fond : entre les briques, ça rougeoie encore."""
    im = en_brique(c="#6B3A2A", force=.86); a = np.asarray(im).astype(np.float32).copy(); L = a[..., :3] @ LUM; q = ndi.gaussian_filter(L, 9); m = np.clip((q - L - 13) / 26, 0, 1) * (a[..., 3] > 128); h, w = L.shape; m = m * _lisse(.35, .65, np.clip(ndi.gaussian_filter(np.random.default_rng(5).standard_normal((h, w)), 30) * 30 * .5 + .5, 0, 1)); g = ndi.gaussian_filter(m, 5)[..., None]; m = m[..., None]; k = a[..., 3:] / 255
    a[..., :3] = a[..., :3] * (1 - m) + rvb("#FFB03A") * m + rvb("#FF6A1A") * g * .55 * k; return Image.fromarray(a.clip(0, 255).astype(np.uint8), "RGBA")


def cloture():
    """Une clôture en rouleaux à pâtisserie : personne n'a jamais sauté par-dessus."""
    im = teinter(changer(prendre("cloture"), "vert", "#8A6A48"), "#8A5230", .7); w, h = im.size; o = im.copy()
    for x, y0, y1, l in ((.150, .115, .955, 66), (.340, .205, .900, 54), (.486, .160, .860, 54), (.634, .115, .815, 54), (.800, .020, .790, 66)):
        H_ = round((y1 - y0) * h); r = l / 2; p = tourner([(0, r * .34), (H_ * .035, r * .52), (H_ * .13, r * .50), (H_ * .15, r * .34), (H_ * .17, r), (H_ * .84, r), (H_ * .86, r * .34), (H_ * .88, r * .50), (H_ * .985, r * .50)], lambda q, v, a, H_=H_: (np.where(((v > H_ * .16) & (v < H_ * .85))[..., None], rvb("#E8AE6C"), rvb("#D0432F")), 1.04 + .07 * np.sin(q * .5 + v / 26)), .22, round(x * 100), doux=.12); X, Y = round(x * w - p.width / 2), round(y0 * h); g = Image.new("L", o.size); g.paste(p.getchannel("A"), (X + 6, Y + 5)); b = np.asarray(o).astype(np.float32).copy(); b[..., :3] *= 1 - np.asarray(g.filter(ImageFilter.GaussianBlur(4)))[..., None] / 255. * .4; o = Image.fromarray(b.astype(np.uint8), "RGBA"); o.alpha_composite(p, (max(0, X), Y))
    return saupoudrer(o, FARINE, .22, 3)


def torche(): im = prendre("torche"); m = np.zeros((im.height, im.width), np.uint8); m[round(im.height * .43):] = 255; return Image.composite(teinter(im, CUIVRE, .72, .10), im, Image.fromarray(m).filter(ImageFilter.GaussianBlur(5)))
def lanterne(): return changer(changer(prendre("lanterne"), "gris", CUIVRE, .8), "brun", "#A85F34", .5)


def rochers():
    """Le tas de charbon : il couve quelque chose."""
    s = Scene(); n = lambda *p: [s.pose(prendre("i:charbon", large=l, c1="#4A3833", c2="#4A3833", angle=a, miroir=l % 20 > 9), x, y, .35) for x, y, l, a in p]; n((-74, 116, 176, 6), (84, 112, 184, -8), (4, 176, 176, 3)); s.pose(lueur(430, "#FF7A1E", .95), 0, 104, 0, "centre")
    [s.pose(prendre("i:braise", large=l, c1="#FF8A24", c2="#FFD36A"), x, y, .2) for x, y, l in ((-64, 62, 130), (62, 58, 136), (2, 104, 116))]; n((-146, 6, 172, -6), (142, 2, 180, 8), (-46, -10, 168, 5), (62, -30, 196, -5)); return s


# ---- Les signes des secrets ----
def sabot_de_verre(l):
    """Un sabot, un seul, et en verre. Pointure : la tienne."""
    im = masquer(prendre("i:sabots", large=round(l / .74), c1="#DDF6FF", c2="#5FA9C6"), [(.258, .74), (.272, .65), (.30, .60), (.37, .53), (.42, .46), (.468, .365), (.51, .325), (.56, .318), (.60, .33), (.66, .272), (.74, .20), (.82, .15), (.89, .14), (.945, .168), (.982, .24), (1, .34), (.99, .50), (.955, .63), (.90, .70), (.84, .735), (.805, .72), (.77, .76), (.73, .82), (.67, .90), (.60, .95), (.50, .99), (.42, .99), (.34, .94), (.285, .87)]); im = im.crop(im.getbbox())
    a = np.asarray(im).astype(np.float32).copy(); h, w = a.shape[:2]; y, x = np.mgrid[0:h, 0:w]; x, y = x / w, y / h; L = (a[..., :3] @ LUM) / 255; c = rvb("#2E7C9E") + (rvb("#E4F8FF") - rvb("#2E7C9E")) * np.clip(L * 1.12, 0, 1)[..., None]; bord = a[..., 3] - ndi.gaussian_filter(a[..., 3], w * .035)
    c += (rvb("#9FE4F7") - c) * np.clip(bord / 110, 0, 1)[..., None] * .55 + np.array([70, 74, 70.]) * np.exp(-(((x - .30) / .13) ** 2 + ((y - .56) / .10) ** 2))[..., None] * 1.6 + np.array([40, 60, 66.]) * np.exp(-(((x - .50 + (y - .8) * .9) / .05) ** 2 + ((y - .78) / .16) ** 2))[..., None]; a[..., :3] = c; a[..., 3] *= .90 - .14 * (L > .45)
    return contourner(Image.fromarray(a.clip(0, 255).astype(np.uint8), "RGBA"), 2, "#1E5268")


def eclat(d, c="#FFFFFF"):
    """Un petit éclat à quatre branches."""
    y, x = np.mgrid[0:d, 0:d] / (d / 2) - 1; q = np.clip(1.15 - (np.abs(x) ** .5 + np.abs(y) ** .5), 0, 1) ** .7; o = np.empty((d, d, 4), np.float32); o[..., :3] = rvb(c); o[..., 3] = q * 255; return Image.fromarray(o.astype(np.uint8), "RGBA")


def en_arche(im, k=1.0): a = np.asarray(im).copy(); h, w = a.shape[:2]; r = w / 2; y, x = np.mgrid[0:h, 0:w]; a[..., 3] = np.clip(np.where(y > r * k, 1, r - np.hypot(x - r + .5, (y - r * k) / k) + .5), 0, 1) * 255; return Image.fromarray(a, "RGBA")


def signe_sabot():
    """Un four muré, de la cendre, et un sabot de verre qui attend quelqu'un."""
    s = Scene(700, 700); m = briques(26, 50, (BRIQUE, "#96432A", "#BC6239"), graine=4); s.pose(contourner(en_arche(plat(270, 262, m), 1.0), 3), 0, 2, .4); s.pose(gueule(150, 168, False), 0, 6, .4)
    q = plat(150, 168, briques(24, 40, ("#C9A47A", "#B98F66", "#D8B98E"), "#EFE0C6", 9)); s.pose(regler(en_arche(q, 1.0), .80), 0, 6, 0); farine(s, 0, -30, 330, 74, "#D6CBC0"); farine(s, 96, -34, 140, 40, "#C4B8AD")
    s.pose(lueur(250, "#BFF0FF", .55), 4, 66, 0, "centre").pose(sabot_de_verre(212), 6, -14, .45); farine(s, -86, -36, 120, 30, "#E2D9CF"); [s.pose(eclat(d), x, y, 0, "centre") for x, y, d in ((-52, 78, 60), (76, 118, 40), (106, 36, 26))]; return s


def pied(l, c="#C9A878"):
    """L'empreinte d'un pied nu, bien enfoncée."""
    im = Image.new("L", (l * 4, l * 8)); d = ImageDraw.Draw(im); k = l * 4; d.ellipse((k * .24, k * 1.28, k * .76, k * 1.96), fill=255); d.ellipse((k * .10, k * .44, k * .90, k * 1.24), fill=255); d.polygon([(k * .16, k * .95), (k * .84, k * .95), (k * .74, k * 1.66), (k * .27, k * 1.66)], fill=255)
    for x, y, r in ((.20, .30, .17), (.44, .18, .115), (.63, .20, .10), (.79, .28, .09), (.92, .40, .08)): d.ellipse((k * (x - r), k * (y - r), k * (x + r), k * (y + r)), fill=255)
    m = np.asarray(im.resize((l, l * 2), Image.LANCZOS)).astype(np.float32) / 255; g = np.gradient(ndi.gaussian_filter(m, 1.6)); q = np.clip(.88 + 1.5 * (-g[0] - g[1]), .45, 1.3); return peau(q, c, m * 255)


def signe_pate():
    """Tout en haut, un coffre. Tout en bas, un rond de pâte, et deux pieds qui ont patienté."""
    s = Scene(800, 900); m = briques(27, 52, graine=6); o = socle(150, 110) - D * 116 - H * 4; pave(s, o, 150, 110, 206, plat(180, 206, m), plat(130, 206, m), matiere("#D8B98E"), .4); o = o + vec(75 - 92, 55 - 72, 206); pave(s, o, 184, 144, 20, matiere("#D8B98E"), matiere("#C9A878", graine=2), matiere("#EBD3AC", graine=3), .45)
    X, Y = ecran(o + vec(92, 72, 20)); s.pose(lueur(230, "#FFD36A", .55), X, Y + 46, 0, "centre").pose(prendre("coffre", haut=118), X, Y - 34, .45)
    d = tourner([(0, 128), (7, 137), (20, 141), (32, 134)], enduit("#F6E0B6", .035, 8), .42, 8, doux=.45); s.pose(d, 0, -34, .4); z = d.height - 34; [s.pose(lisser_(pied(46), .56, k), k * 33, z - 92, 0) for k in (-1, 1)]; return farine(s, -132, -30, 90, 24)


def lisser_(im, k, cote): im = im if cote < 0 else im.transpose(Image.FLIP_LEFT_RIGHT); return taille(im.rotate(-cote * 7, Image.BICUBIC, expand=True), k, 1)


RECETTES = {"grand-fournil-sac-de-noeuds": sac_de_noeuds, "grand-fournil-sac-de-noeuds~2": sac_qui_se_noue, "grand-fournil-sac-de-noeuds~3": sac_en_pelote,
    "grand-fournil-pilier-de-fournil": pilier_de_fournil, "grand-fournil-pilier-de-fournil~2": pilier_qui_chauffe, "grand-fournil-echelle-sociale": echelle_sociale, "grand-fournil-echelle-sociale~2": echelle_a_gravir,
    "grand-fournil-braisillons": braisillons, "grand-fournil-braisillons~2": braisillon_au_nid, "grand-fournil-braisillons~3": braisillons_au_brasero, "grand-fournil-tas-mise": tas_mise, "grand-fournil-tas-mise~2": tas_mise_en_cours,
    "grand-fournil-maison-mere": maison_mere, "grand-fournil-maison-mere~2": maison_mere_qui_chante, "grand-fournil-levain-quatre-heures": levain_quatre_heures,
    "grand-fournil-porte-battant-la-mesure": porte_battant_la_mesure, "grand-fournil-premier-four": premier_four,
    "ble-noir-de-monde": ble_noir_de_monde, "derriere-les-fagots": derriere_les_fagots, "brique-refractaire": brique_refractaire,
    "grand-fournil--mur-pierres": mur, "grand-fournil--mur-pierres~2": mur_qui_leve, "grand-fournil--mur-pierres~3": mur_de_braise, "grand-fournil--cloture": cloture, "grand-fournil--torche": torche, "grand-fournil--lanterne": lanterne, "grand-fournil--rochers": rochers,
    "secret-grand-fournil-sabot": signe_sabot, "secret-grand-fournil-pate": signe_pate}
