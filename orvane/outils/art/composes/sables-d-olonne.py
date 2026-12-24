"""Les Sablés-d'Olonne : un désert sorti du four, doré au beurre, collé au caramel, avec une pointe de turquoise."""
from composer import *
from composer import _grain, _lisse, _rampe, _relief, _tsv
from atlas import appui

SABLE, DORE, CARAMEL, TOAST, TURQUOISE, CREME, DATTE, CANNELLE, LAITON = ["#F6CF82", ("#C07A38", None)], "#EDB860", "#B4551A", "#A9622A", "#35C2B8", "#FFF3DA", "#6E2A18", "#A65A2A", "#E0A63A"


# ---------------------------------------------------------------------------------------------------------------------
# Le sculpteur : ce qui n'existe dans aucune image peinte, modelé en volume puis peint à la lumière du jeu.
# x vient vers nous à droite, y vers nous à gauche, z monte ; tout est en pixels de la scène, le pied en (0, 0, 0).
# Une pièce : (distance(x, y, z), couleur ou [couleur, (couleur, part(x, y, z) ; None : dans l'ombre)…], brillant de 0 à 1 ; −1 : ça s'éclaire tout seul)
# ---------------------------------------------------------------------------------------------------------------------
DROITE, HAUT, OEIL, LAMPE = (np.array(v, np.float32) for v in ((.7071, -.7071, 0), (-.3536, -.3536, .8660), (.6124, .6124, .5), (-.20, .60, .775)))
REFLET = (LAMPE + OEIL) / np.linalg.norm(LAMPE + OEIL); _TERRE = ndi.gaussian_filter(np.random.default_rng(7).standard_normal((40, 40, 40)), 1, mode="wrap"); _TERRE = (_TERRE / _TERRE.std()).astype(np.float32)


def ici(x, y, z=0): return (x - y) * .7071, z * .866 - (x + y) * .3536
def bruit(x, y, z, p=20, k=0): p = p if isinstance(p, tuple) else (p,) * 3; return ndi.map_coordinates(_TERRE, [x / p[0] + 7.3 * k, y / p[1] + k, z / p[2] + 3.1 * k], order=1, mode="grid-wrap")
def seuil(v, a=0, d=.25): return np.clip((v - a) / d + .5, 0, 1)
def bloc(c, d, r=6):
    def f(x, y, z): q = [np.abs(v - o) - e + r for v, o, e in zip((x, y, z), c, d)]; return np.sqrt(sum(np.maximum(v, 0) ** 2 for v in q)) + np.minimum(np.maximum(np.maximum(q[0], q[1]), q[2]), 0) - r
    return f
def bille(c, d): d = d if isinstance(d, tuple) else (d,) * 3; return lambda x, y, z: (lambda a, b: a * (a - 1) / np.maximum(b, 1e-4))(np.sqrt(sum(((v - o) / e) ** 2 for v, o, e in zip((x, y, z), c, d))), np.sqrt(sum(((v - o) / e ** 2) ** 2 for v, o, e in zip((x, y, z), c, d))))
def rondin(c, R, h, r=4, axe=2, dents=0, creux=0, haut=None):
    """Un disque ou un cylindre ; dents, creux : combien de festons au bord, et leur profondeur ; haut : le rayon du dessus, si ce n'est pas le même."""
    def f(*p):
        u, v = [p[i] - c[i] for i in range(3) if i != axe]; w = p[axe] - c[axe]; R_ = R if haut is None else R + (haut - R) * np.clip(w / h * .5 + .5, 0, 1); R_ = R_ - creux * (.5 - .5 * np.cos(dents * np.arctan2(v, u))) if dents else R_
        a, b = np.hypot(u, v) - R_ + r, np.abs(w) - h + r; return (np.hypot(np.maximum(a, 0), np.maximum(b, 0)) + np.minimum(np.maximum(a, b), 0) - r) * (.8 if dents or haut is not None else 1)
    return f
def boudin(a, b, r, r2=None):
    a, b = np.array(a, float), np.array(b, float); L = b - a; n = max(1e-6, float(L @ L)); r2 = r if r2 is None else r2
    def f(x, y, z): t = np.clip(((x - a[0]) * L[0] + (y - a[1]) * L[1] + (z - a[2]) * L[2]) / n, 0, 1); return np.sqrt((x - a[0] - t * L[0]) ** 2 + (y - a[1] - t * L[1]) ** 2 + (z - a[2] - t * L[2]) ** 2) - r - (r2 - r) * t
    return f
def tuyau(pts, r):
    """Un boudin qui passe par tous les points : tuyau, corde, anse."""
    l = [boudin(a, b, r) for a, b in zip(pts, pts[1:])]; return lambda x, y, z: functools.reduce(np.minimum, (g(x, y, z) for g in l))
def anneau(c, R, r, axe=2): return lambda *p: np.hypot(np.hypot(*[p[i] - c[i] for i in range(3) if i != axe]) - R, p[axe] - c[axe]) - r
def fondre(k, *F):
    def f(x, y, z):
        d = F[0](x, y, z)
        for g in F[1:]: e = g(x, y, z); h = np.maximum(k - np.abs(d - e), 0) / k; d = np.minimum(d, e) - h * h * k * .25
        return d
    return f
def unir(*F): return lambda x, y, z: functools.reduce(np.minimum, (g(x, y, z) for g in F))
def creuser(f, *G): return lambda x, y, z: functools.reduce(np.maximum, (-g(x, y, z) for g in G), f(x, y, z))
def limiter(f, *G): return lambda x, y, z: functools.reduce(np.maximum, (g(x, y, z) for g in G), f(x, y, z))
def grossir(f, e): return lambda x, y, z: f(x, y, z) - e
def placer(f, dx, dy=0, dz=0): return lambda x, y, z: f(x - dx, y - dy, z - dz)
def tourne(f, angle, axe=2, c=(0, 0, 0)):
    a, i, j = math.radians(angle), (axe + 1) % 3, (axe + 2) % 3; C, S = math.cos(a), math.sin(a)
    def g(*p): p = list(p); u, v = p[i] - c[i], p[j] - c[j]; p[i], p[j] = c[i] + C * u + S * v, c[j] - S * u + C * v; return f(*p)
    return g
def bosseler(f, force, p=20, k=0): return lambda x, y, z: (f(x, y, z) - force * bruit(x, y, z, p, k)) * .8
def face(f, c=(0, 0, 0), k=1.0): return lambda x, y, z: (lambda q: f(q @ DROITE, (q @ HAUT) / k, q @ OEIL) * min(1, k))(np.stack([x - c[0], y - c[1], z - c[2]], -1))
def loin(f, c, R):
    """La même chose, mais calculée seulement près d'elle (c, R : une boule qui la contient) : bien plus rapide."""
    def g(x, y, z):
        d = np.sqrt((x - c[0]) ** 2 + (y - c[1]) ** 2 + (z - c[2]) ** 2) - R; m = d < 16; d = d.astype(np.float32)
        if m.any(): d[m] = f(x[m], y[m], z[m])
        return d
    return g


def refaire(pieces, g):
    """Applique g aux distances et aux taches de couleur de toutes les pièces."""
    return [(g(p[0]), [p[1][0]] + [(q[0], g(q[1]) if q[1] else None) for q in p[1][1:]] if isinstance(p[1], list) else p[1]) + tuple(p[2:]) for p in pieces]
def orienter(pieces, cap=45, c=(0, 0, 0)):
    """Des pièces écrites de face (a : le côté, b : vers l'avant, z), tournées puis posées en c. cap : 0, l'avant regarde en bas à gauche ; 45, il nous regarde ; 90, en bas à droite."""
    C, S = math.cos(math.radians(cap)), math.sin(math.radians(cap)); return refaire(pieces, lambda f: lambda x, y, z: f((x - c[0]) * C - (y - c[1]) * S, (x - c[0]) * S + (y - c[1]) * C, z - c[2]))
def pencher(pieces, angle, axe, c=(0, 0, 0)): return refaire(pieces, lambda f: tourne(f, angle, axe, c))


def sculpter(s, pieces, zone, ombre=.35, trait=2, graine=1, grain=.10, fond=460, ligne=.55):
    """Modèle et peint des pièces, puis les pose sur la scène. zone : (x0, x1, y0, y1) sur la scène."""
    x0, x1, y0, y1 = map(int, zone); W, H = x1 - x0, y1 - y0; X, Y = np.meshgrid(np.arange(W, dtype=np.float32) + x0 + .5, y1 - .5 - np.arange(H, dtype=np.float32)); O = X.reshape(-1, 1) * DROITE + Y.reshape(-1, 1) * HAUT; F = [p[0] for p in pieces]
    f = lambda P: functools.reduce(np.minimum, (g(P[:, 0], P[:, 1], P[:, 2]) for g in F)); t = np.full(len(O), float(fond), np.float32); a = np.arange(len(O)); touche = np.zeros(len(O), bool)
    for k in range(90):
        d = f(O[a] + t[a, None] * OEIL); t[a] -= d * .92; b = d < .4; touche[a[b]] = True; a = a[~b & (t[a] > -fond)]
        if not len(a): break
    else: touche[a[f(O[a] + t[a, None] * OEIL) < 1.6]] = True
    v = np.flatnonzero(touche); P = O[v] + t[v, None] * OEIL; D = np.stack([g(P[:, 0], P[:, 1], P[:, 2]) for g in F]); qui = D.argmin(0); e = np.eye(3, dtype=np.float32) * .9; N = np.stack([f(P + e[i]) - f(P - e[i]) for i in range(3)], -1); N /= np.maximum(np.linalg.norm(N, axis=1, keepdims=True), 1e-5)
    creux = sum(w * np.clip(1 - f(P + N * h) / h, 0, 1.4) for h, w in ((5, .20), (14, .26), (32, .24))); L = np.full(len(P), 1., np.float32); u = np.full(len(P), 5., np.float32)
    for k in range(14): d = f(P + N * 2.5 + LAMPE * u[:, None]); L = np.minimum(L, np.clip(.5 + 5 * d / u, 0, 1)); u += np.clip(d, 5, 40)
    n = N @ LAMPE; l = (.50 + .64 * np.clip(n, 0, 1) * (.30 + .70 * L) + .09 * np.clip(N[:, 0], 0, 1) + .05 * np.clip(-n, 0, 1)) * (1 - .62 * np.clip(creux, 0, 1)) + .10; g = _grain(H, W, graine, grain).ravel()[v]; r = np.clip((N @ REFLET - .90) / .10, 0, 1) ** 2.2 * (.25 + .75 * L); c = np.zeros((len(P), 3), np.float32)
    for i, p in enumerate(pieces):
        m = qui == i
        if not m.any(): continue
        C = p[1] if isinstance(p[1], list) else [p[1]]; b = p[2] if len(p) > 2 else .12; li = np.clip(l[m] * (1 + (g[m] - 1) * (1 - .6 * min(1, b))) + b * r[m] * .9, 0, 2) if b >= 0 else np.clip(1.16 + .22 * (l[m] - .9), 0, 2); o = _rampe(rvb(C[0]), li)
        for q in C[1:]: w = (np.clip(q[1](P[m, 0], P[m, 1], P[m, 2]), 0, 1) if q[1] else np.clip((1.0 - l[m]) * 1.7, 0, .85))[:, None]; o = o * (1 - w) + _rampe(rvb(q[0]), li) * w
        c[m] = o
    im = np.zeros((H * W, 3), np.float32); im[v] = c; im = im.reshape(H, W, 3); M = touche.reshape(H, W); Q = np.full(H * W, -1); Q[v] = qui; Q = Q.reshape(H, W); T = t.reshape(H, W); mx, mn = ndi.maximum_filter, ndi.minimum_filter; dedans = ndi.binary_erosion(M, iterations=2)
    bord = ((mx(Q, 3) != mn(Q, 3)) | (mx(T, 3) - mn(T, 3) > 11)) & dedans; im *= 1 - ligne * np.clip(ndi.gaussian_filter(bord.astype(np.float32), .8) * 1.5, 0, 1)[..., None]
    A = np.clip(ndi.gaussian_filter(M.astype(np.float32), .7) * 1.15, 0, 1); vide = ~M; j = ndi.distance_transform_edt(vide, return_distances=False, return_indices=True); im = im[j[0], j[1]]
    return s.pose(contourner(Image.fromarray(np.dstack([im, A * 255]).clip(0, 255).astype(np.uint8), "RGBA"), trait), (x0 + x1) / 2, (y0 + y1) / 2, ombre, "centre")


def grandir(pieces, k): return [(lambda x, y, z, f=p[0]: f(x / k, y / k, z / k) * k, [p[1][0]] + [(q[0], q[1] and (lambda x, y, z, g=q[1]: g(x / k, y / k, z / k))) for q in p[1][1:]] if isinstance(p[1], list) else p[1]) + tuple(p[2:]) for p in pieces]


def piquer(s, im, x, y, ombre=.36, flou=4):
    """Comme pose, centré en (x, y), mais l'ombre n'est calculée qu'autour de la pièce : on peut en piquer des centaines."""
    m = 3 * flou; X, Y = round(s.ox + x - im.width / 2) - m, round(s.oy - y - im.height / 2) - m; f = s.im.crop((X, Y, X + im.width + 2 * m, Y + im.height + 2 * m)); a = Image.new("L", f.size); a.paste(im.getchannel("A"), (m + flou // 2, m + flou)); a = np.asarray(a.filter(ImageFilter.GaussianBlur(flou)))
    p = np.asarray(f).astype(np.float32).copy(); p[..., :3] *= 1 - a[..., None] / 255 * ombre; f = Image.fromarray(p.astype(np.uint8), "RGBA"); t = Image.new("RGBA", f.size); t.paste(im, (m, m)); f.alpha_composite(t); s.im.paste(f, (X, Y)); return s


def cadrer(s, modele):
    """Ce qui se suit en file garde le pied de son modèle."""
    o = s.im.crop(s.im.getbbox()) if isinstance(s, Scene) else s; p, b = appui(modele); o.info["pied"] = f"{p / modele.width:.4f} {b / modele.width:.4f}"; return o


def ecran(X, Y, p=0): return X * DROITE + Y * HAUT + p * OEIL
def sucre(k=0, a=1.45): return ("#FFFBEF", lambda x, y, z: seuil(bruit(x, y, z, 2.7, k), a, .3))
def tache(c, p=14, k=0, a=.7, d=.6): return (c, lambda x, y, z: seuil(bruit(x, y, z, p, k), a, d) * .7)


# ------------------------------------------------------------------------------------------------ Les palmiers
def feuille(X, Y, L, angle, p=0, k=0, bombe=.30, plie=0, croc=()):
    """Une palme : un palmier feuilleté en cœur, sa pointe en (X, Y) sur la scène, tourné de angle ; plie : de combien elle retombe ; p : plus près de nous."""
    c = ecran(X, Y, p); pas = L * .082; ax, ay, bx, by, ra, rb = .035 * L, .05 * L, .232 * L, .70 * L, .035 * L, .232 * L; l2 = (bx - ax) ** 2 + (by - ay) ** 2
    def ici_(u, v): a = np.radians(angle + plie * np.hypot(u, v) / L); C, D = np.cos(a), np.sin(a); return u * C + v * D, v * C - u * D
    def demi(u, v): t = np.clip(((u - ax) * (bx - ax) + (v - ay) * (by - ay)) / l2, 0, 1); return np.hypot(u - ax - t * (bx - ax), v - ay - t * (by - ay)) - ra - (rb - ra) * t
    def d2(u, v): a, b = demi(u, v), demi(-u, v); m = np.minimum(a, b); h = np.maximum(L * .10 - np.abs(a - b), 0) / (L * .10); return m, m - h * h * L * .025
    def f(u, v, w):
        r2 = u * u + v * v; u, v = ici_(u, v); m, d = d2(u, v); w = w + bombe * r2 / L; e = L * (.052 + .014 * np.cos(2 * math.pi * m / pas)) * np.sqrt(np.clip(-d / (L * .05), 0, 1) * .75 + .25); d = np.maximum(d, np.abs(w) - e)
        for cu, cv, cr in croc: d = np.maximum(d, cr * L - np.hypot(u - cu * L, v - cv * L))
        return d * (.62 if not plie else .52)
    g = lambda q: face(lambda u, v, w: q(*d2(*ici_(u, v))), c); coul = ["#FBD27C", ("#D08C3A", g(lambda m, d: seuil(-np.cos(2 * math.pi * m / pas), .25, 1.1))), ("#FFF0BE", g(lambda m, d: seuil(np.cos(2 * math.pi * m / pas), .8, .5) * .7)), ("#94481A", g(lambda m, d: seuil(d, -L * .030, L * .035))), sucre(k, 1.5), ("#C07C36", None)]
    a = math.radians(angle + plie * .5); return (loin(face(f, c), tuple(c + ecran(-math.sin(a) * L * .5, math.cos(a) * L * .5)), L * .68), coul, .55)


def etage(c, R, h, k=0):
    """Un étage de tronc : un cornet gaufré, évasé vers le haut."""
    def gaufre(x, y, z): t = np.arctan2(y - c[1], x - c[0]) * 7; q = (z - c[2]) * .20; return np.maximum(np.abs(np.cos((t + q) * .5)), np.abs(np.cos((t - q) * .5)))
    g = rondin(c, R, h, 5, haut=R * 1.34); return (loin(lambda x, y, z: g(x, y, z) - 1.6 * seuil(gaufre(x, y, z), .965, .05), c, math.hypot(R * 1.34, h) + 4), ["#D08A3E", ("#F3C274", lambda x, y, z: seuil(gaufre(x, y, z), .965, .05)), ("#8A4A1E", None), tache("#A9622A", 18, k)], .25)


def tronc_gaufre(pts, R0, R1, k=0):
    """Un tronc de cornets empilés qui passe par les points (a, z)."""
    P = []; n = len(pts)
    for i, (a, z) in enumerate(pts):
        a0, z0 = pts[max(0, i - 1)]; a1, z1 = pts[min(n - 1, i + 1)]; t = math.degrees(math.atan2(a1 - a0, z1 - z0)); R = R0 + (R1 - R0) * i / (n - 1); P += pencher([etage((a, 0, z), R, 30, k + i)], t, 1, (a, 0, z))
    return P


def dattes(X, Y, n, k, p=0, r=9, large=26, haut=70):
    """Un régime de dattes bien luisantes, pendu en (X, Y)."""
    g = random.Random(k); B = []
    for i in range(n): t = (i + .5) / n; l = large * math.sin(min(1, t * 1.25 + .12) * math.pi) ** .7; B.append(bille(tuple(ecran(X + g.uniform(-1, 1) * l, Y - haut * t, p + g.uniform(-4, 14))), (r * .82, r * .82, r * 1.3)))
    c = tuple(ecran(X, Y - haut / 2, p)); return [(loin(unir(*B), c, max(large, haut / 2) + 3 * r), ["#7E2F17", ("#C2661E", lambda x, y, z: seuil(bruit(x, y, z, 13, k), .5, .4)), ("#3E1510", None)], 1.)]


def couronne(X, Y, L, p, palmes, k=0):
    """Les palmes d'un palmier : (angle, taille, avance, retombée)…"""
    return [feuille(X - 5 * math.sin(math.radians(a)), Y + 5 * math.cos(math.radians(a)), L * t, a, p + q, k + i, .34, e) for i, (a, t, q, e) in enumerate(palmes)]


def noeud(a, b, z, R, c=TURQUOISE):
    """Un ruban de pâtissier noué autour de la forme : (a, b, z) son centre, R le rayon de ce qu'il serre."""
    d = [c, ("#1B7F80", None)]; return [(lambda x, y, w: (np.hypot(np.abs(np.hypot(x - a, y - b) - R) - 1.5, np.maximum(np.abs(w - z) - 6, 0)) - 1.5) * .9, d, .5)] + [(tourne(creuser(bille((a + g * 15, b + R + 5, z + 5), (15, 7, 10)), bille((a + g * 16, b + R + 8, z + 5), (8, 9, 4.5))), g * 14, 1, (a, b, z)), d, .5) for g in (1, -1)] + [(boudin((a, b + R + 5, z), (a + g * 15, b + R + 8, z - 30), 4, 6), d, .5) for g in (1, -1)] + [(bille((a, b + R + 8, z + 3), (6, 5, 6)), d, .6)]


def palmier():
    """Un palmier au beurre : des palmiers feuilletés pour palmes, un tronc de cornets gaufrés, ses dattes, et le ruban de la pâtisserie."""
    s = Scene(1000, 1100); T = [(0, 28), (3, 78), (8, 128), (15, 178), (23, 228), (32, 278), (40, 326)]; P = orienter(tronc_gaufre(T, 36, 24) + noeud(6, 0, 118, 41), 45); X, Y, p = 42, 300, 175
    P += couronne(X, Y, 190, p, ((6, 1, 0, 0), (66, .98, 14, 16), (-56, .98, 12, -16), (122, .86, 30, 18), (-116, .86, 28, -18)))
    return sculpter(s, P + dattes(X - 16, Y - 4, 16, 1, p + 62) + dattes(X + 22, Y - 2, 14, 2, p + 60), (-220, 290, -40, 520), graine=2, fond=560)


def palmier_2():
    """Deux palmiers nés du même cornet, qui n'arrivent pas à se mettre d'accord sur le soleil."""
    s = Scene(1100, 1100); P = orienter(tronc_gaufre([(0, 28), (-12, 78), (-30, 126), (-54, 172), (-82, 214), (-112, 252)], 36, 22) + tronc_gaufre([(22, 26), (38, 74), (56, 122), (74, 170), (90, 220), (102, 270), (110, 320), (114, 366)], 32, 21, 9), 45)
    P += couronne(-122, 238, 150, 150, ((8, 1, 0, 0), (70, .98, 14, 18), (-54, .96, 12, -16), (128, .84, 30, 16), (-118, .84, 28, -16)), 11) + couronne(116, 344, 160, 190, ((-8, 1, 0, 0), (54, .98, 14, 16), (-68, .98, 12, -18), (118, .86, 30, 18), (-126, .86, 28, -16)), 21)
    return sculpter(s, P + dattes(-120, 236, 13, 3, 206, 8) + dattes(114, 342, 14, 4, 250, 8), (-300, 300, -40, 540), graine=4, fond=560)


def palmier_3():
    """Un palmier au beurre, au sens propre : planté dans la motte, et le couteau est resté dedans."""
    s = Scene(1000, 1100); s.oy -= 60; motte = bloc((0, 0, 40), (70, 84, 40), 12); P = [(bosseler(motte, 2.2, 26), ["#FFE27A", ("#D9A233", None), ("#FFF3B4", lambda x, y, z: seuil(z, 74, 8) * .7)], .75), (bosseler(lambda x, y, z: (np.sqrt(x ** 2 + (y * .9) ** 2 + (z * 5) ** 2) - 104) * .3, 2, 30, 3), ["#FFDB66", ("#D9A233", None)], .95)]
    P += orienter(tronc_gaufre([(0, 92), (-4, 142), (-6, 192), (-6, 242), (-4, 292), (0, 338)], 33, 24, 3), 45); X, Y, p = 0, 312, 180
    P += couronne(X, Y, 184, p, ((-4, 1, 0, 0), (58, .98, 14, 16), (-64, .98, 12, -16), (118, .84, 30, 18), (-122, .84, 28, -18)), 31) + dattes(X - 20, Y - 4, 15, 5, p + 60) + dattes(X + 18, Y - 2, 15, 6, p + 62)
    P += [(tourne(bloc((66, 40, 104), (3, 19, 56), 3), -30, 0, (66, 40, 60)), ["#EEF5F8", ("#9FB4BE", lambda x, y, z: seuil(y + (z - 60) * .577, 48, 3) * .8)], 1.), (tourne(bloc((66, 40, 192), (9, 15, 36), 8), -30, 0, (66, 40, 60)), [TURQUOISE, ("#1B7F80", None)], .8)]
    s = sculpter(s, P, (-250, 250, -110, 520), graine=6, fond=560); s.oy += 40; return s


# ------------------------------------------------------------------------------------------------ Les pyramides
def degres(n, c, h):
    """Une pyramide à degrés : n étages de morceaux de sucre de côté c et de hauteur h ; rend sa forme et le numéro (au hasard) de chaque morceau."""
    rang = lambda z: np.clip(np.floor(z / h), 0, n - 1)
    def f(x, y, z):
        d = functools.reduce(np.minimum, (bloc((0, 0, (i + .5) * h), ((n - i) * c / 2, (n - i) * c / 2, h / 2), 5)(x, y, z) for i in range(n))); o = ((n - rang(z)) % 2) * .5
        j = [np.abs(q - np.round(q)) * p for q, p in ((x / c + o, c), (y / c + o, c), (z / h, h))]; return (d + 3.2 * np.maximum(np.maximum(np.exp(-(j[0] / 2.8) ** 2), np.exp(-(j[1] / 2.8) ** 2)), np.exp(-(j[2] / 2.8) ** 2)) - .3 * bruit(x, y, z, 3.4)) * .8
    def tirage(x, y, z): o = ((n - rang(z - 2)) % 2) * .5; return (np.sin(np.floor((x - 5 * np.sign(x)) / c + o) * 12.99 + np.floor((y - 5 * np.sign(y)) / c + o) * 78.23 + rang(z - 2) * 37.7) * 43758.5) % 1
    return f, tirage


BLANC, ROUX = ["#FFFBF0", ("#DDBE98", None)], "#DB9C52"
def cube(x, y, z, c, a=0, t=0, roux=False): return (loin(tourne(tourne(bosseler(bloc((x, y, z), (c / 2, c / 2, c / 2), 5), .7, 3.4), a, 2, (x, y, z)), t, 0, (x, y, z)), (x, y, z), c), [ROUX if roux else BLANC[0], ("#A8662E" if roux else BLANC[1][0], None), sucre(3, 1.7)], .15)


def nappe(n, c, h, bas=2):
    """Du caramel sur les étages du haut (à partir de bas), qui goutte au bord de chaque marche."""
    def calotte(i): d = (n - i) * c / 2; b = bloc((0, 0, (i + .5) * h), (d + 4, d + 4, h / 2 + 4), 7); return lambda x, y, z: np.maximum(b(x, y, z), ((i + 1) * h - 8 - 13 * np.clip(np.sin((x - y + 40 * i) / 7.5) + .6 * np.sin((x - y) / 17 + i), 0, 1.4) - z) * .55) * .8
    return unir(*[calotte(i) for i in range(bas, n)])


def pyramide():
    """Une pyramide en morceaux de sucre, collée au caramel ; un coin s'est effondré dans le café de quelqu'un."""
    s = Scene(1000, 1000); s.oy -= 90; n, c, h = 5, 38, 46; f, t = degres(n, c, h); trous = (bloc((76, -57, 200), (40, 40, 108), 2), bloc((95, -76, 69), (20, 20, 70), 2)); f = creuser(f, *trous)
    P = [(f, [BLANC[0], (ROUX, lambda x, y, z: (t(x, y, z) > .60) * 1.), ("#CFA474", None), sucre(2, 1.7)], .15), (creuser(nappe(n, c, h, 2), *trous), ["#D06C1C", ("#7E3410", None), ("#FFC066", lambda x, y, z: seuil(bruit(x, y, z, 12, 5), 1., .4) * .6)], 1.)]
    P += [(tourne(bille((0, 0, 252), (13, 13, 22)), 14, 1, (0, 0, 234)), ["#7E2F17", ("#D2762A", lambda x, y, z: seuil(-x - y + z - 248, 2, 16) * .7)], 1.), cube(92, -34, 19, 36, 28), cube(118, 12, 18, 35, 52, 0, True), cube(58, -72, 116, 35, 18, 14)]; s = sculpter(s, grandir(P, 1.15), (-190, 190, -120, 330), graine=3, grain=.04); return s


def pyramide_2():
    """La vraie pyramide alimentaire : le pain en bas, les légumes ensuite, le fromage au-dessus, et tout en haut, ce qu'on préfère."""
    s = Scene(1000, 1000); s.oy -= 90; K = 1.15; H = (0, 50, 98, 142); D = (98, 71, 44, 21); P = []
    for i, (z, d, h) in enumerate(zip(H, D, (50, 48, 44, 32))): P += [(bosseler(bloc((0, 0, z + h / 2 - 2), (d, d, h / 2), 5), 1.2, 16, i), [("#F9CB74", "#EDB45A", "#F9CB74", "#FFD98C")[i], ("#BE7A36", None), ("#A8602A", lambda x, y, z, q=z + h: seuil(z, q - 12, 3) * .4), sucre(i, 1.8)], .2), (bloc((0, 0, z + h - 3), (d + 1, d + 1, 3.6), 3), TURQUOISE if i % 2 else CREME, .5)]
    z = H[3] + 30; P += [(rondin((0, 0, z + 11), 11, 12, 3, haut=17), ["#E0A050", ("#8A4A1E", None), ("#B87430", lambda x, y, c: seuil(np.abs(np.cos((np.arctan2(y, x) * 8 + c * .4) / 2)), .93, .1))], .3), (bille((0, 0, z + 36), 21), ["#F7A3B8", ("#C85A7E", None)], .8), (bille((0, 0, z + 60), 16), ["#FFF6E0", ("#D9B78C", None)], .8), (bille((0, 0, z + 78), 7), "#D8242A", 1.), (tuyau([(0, 0, z + 84), (3, -3, z + 96)], 1.6), "#5E7A34", .3)]
    sculpter(s, grandir(P, K), (-190, 190, -120, 330), graine=5); I = lambda nom, h, c1, c2, a=0: prendre("i:" + nom, haut=h * K, c1=c1, c2=c2, angle=a)
    rangs = [[I("pain-rond", 40, "#D8893A", "#FFE3AE"), I("croissant", 38, "#E8A13C", "#B5651F"), I("brioche", 46, "#E09A3A", "#F6D08A"), I("epis", 56, "#F2C14E", "#A8762A"), I("pain-rond", 40, "#C9762E", "#FFE3AE"), I("croissant", 38, "#E8A13C", "#B5651F"), I("brioche", 46, "#E09A3A", "#F6D08A")],
             [I("carotte", 46, "#F0782A", "#6FA23C"), I("pomme", 38, "#D8322A", "#6FA23C"), I("chou", 40, "#7DB548", "#CDE59A"), I("agrume", 38, "#F7A12C", "#6FA23C"), I("oignon", 40, "#A8407A", "#E8C8A0")], [I("fromage-part", 38, "#F7C93A", "#E8A52A"), I("oeuf", 38, "#FFF3DC", "#F2B134"), I("lait-bouteille", 54, "#FFFDF4", TURQUOISE)]]
    for i in (2, 1, 0):
        z, d, r = H[i + 1], D[i] - 12, rangs[i]; m = len(r); pts = [(d, -d + 4 * (d - 2) * j / (m - 1)) if 2 * j <= m - 1 else (d - 4 * (d - 2) * (j / (m - 1) - .5), d) for j in range(m)]
        for (x, y), im in sorted(zip(pts, r), key=lambda p: sum(p[0])): X, Y = ici(x, y, z); s.pose(im, X * K, Y * K - 6, .4)
    return s


def pyramide_3():
    """Une pyramide de choux au caramel sur son plat à gâteau, coiffée d'une ombrelle : la pièce montée du pharaon."""
    s = Scene(1000, 1000); s.oy -= 90; c, h, R = 62, 46, 34.5; T = [TURQUOISE, ("#1B7F80", None)]; P = [(fondre(18, rondin((0, 0, 6), 62, 6, 4), rondin((0, 0, 30), 20, 26, 4), rondin((0, 0, 54), 60, 5, 4)), T, .8), (rondin((0, 0, 60), 104, 6, 5, 2, 24, 5), T + [("#DFF6F0", lambda x, y, z: seuil(np.hypot(x, y), 92, 3) * seuil(z, 63, 2))], .8)]
    for i, n in enumerate((3, 2, 1)):
        z = 98 + i * h; m = (n - 1) / 2 * c; o = (n % 2 == 0) * c / 2; q = lambda v, o=o, m=m: v - np.clip(np.round((v - o) / c) * c + o, -m, m); b = lambda x, y, z_, q=q, z=z: (np.sqrt(q(x) ** 2 + q(y) ** 2 + ((z_ - z) * 1.06) ** 2) - R - 2.4 * bruit(x, y, z_, 12, 2)) * .8
        P += [(b, ["#F7C069", ("#B56E2C", None), tache("#D98E3A", 12, 3, .5)], .2), (lambda x, y, z_, b=b, q=q, z=z: np.maximum(b(x, y, z_) - 3.4, z + 15 - z_ + 5 * np.sin(np.arctan2(q(y), q(x)) * 5)) * .8, ["#C8661E", ("#7E3410", None)], 1.)]
        g = random.Random(i); P += [(bille((x, y, z + 36), 4.8), g.choice((CREME, TURQUOISE, CREME)), .9) for j in range(n) for k in range(n) for x, y in [(j * c - m, k * c - m)] if max(j, k) == n - 1 and n > 1]
    z = 98 + 2 * h + 34; toit = lambda x, y, w: np.hypot(x, y); P += pencher([(boudin((0, 0, z - 6), (0, 0, z + 56), 2.6), "#E6C283", .2), (lambda x, y, w: np.maximum(np.maximum(toit(x, y, w) * .55 + (w - z - 58) * .83, -(toit(x, y, w) * .55 + (w - z - 58) * .83) - 4), z + 26 + 5 * np.abs(np.sin(np.arctan2(y, x) * 4)) - w) * .8, ["#F26A4A", (CREME, lambda x, y, w: seuil(np.cos(np.arctan2(y, x) * 4), 0, .3)), ("#A8341E", None)], .4), (bille((0, 0, z + 60), 4), CREME, .6)], 12, 1, (0, 0, z))
    s = sculpter(s, grandir(P, 1.15), (-200, 200, -110, 360), graine=6); return s


# ------------------------------------------------------------------------------------------------ Les colonnes
def tambour(x, y, z, k, R=54, h=17):
    """Un sablé rond et cannelé, un peu toasté sur le bord."""
    return (loin(bosseler(rondin((x, y, z), R, h, 6, 2, 20, 4.5), .8, 12, k), (x, y, z), R + h), [("#F9CE7C", "#F2BE66", "#FFD98E")[k % 3], ("#BE7A36", None), ("#B8702E", lambda a, b, c: seuil(np.abs(c - z), h - 4, 4) * .8), tache("#C9843C", 13, k, .8), sucre(k, 1.9)], .15)


def socle(): return [(bosseler(bloc((0, 0, 11), (70, 70, 11), 5), .9, 12), ["#EDB45A", ("#A8662E", None), tache("#C07E38", 14, 2)], .15), (bosseler(bloc((0, 0, 29), (61, 61, 8), 5), .8, 12), ["#F9CE7C", ("#BE7A36", None)], .15)]


def glacage(x, y, z, R=51, k=0): return (lambda a, b, c: (np.hypot(np.maximum(np.hypot(a - x, b - y) - R - 2.4 * np.sin(np.arctan2(b - y, a - x) * 7 + k), 0), np.maximum(np.abs(c - z + 3) - 2 - 3.5 * np.clip(np.sin(np.arctan2(b - y, a - x) * 5 + k * 2), 0, 1), 0)) - 3.4) * .8, [TURQUOISE, ("#1B7F80", None), ("#A8EFE2", lambda a, b, c: seuil(bruit(a, b, c, 16, k), 1., .4) * .7)], .8)


def bouche(z):
    """La prise des pompiers : c'est une colonne sèche, il faut bien que ça serve."""
    return orienter([(rondin((0, 54, z), 29, 8, 5, 1), LAITON, .9), (rondin((0, 68, z), 18, 14, 4, 1), LAITON, .9), (rondin((0, 86, z), 25, 8, 5, 1, 8, 4), ["#E23A2C", ("#7E1A14", None)], .8), (bille((0, 95, z), 7), LAITON, .9)], 24)


def colonne():
    """Une colonne de sablés secs, cassée net : il reste la prise des pompiers, pour le principe."""
    s = Scene(700, 900); s.oy -= 40; P = socle(); z = 54
    for i in range(6): dx, dy = ((0, 0), (3, -2), (-2, 3), (4, 1), (-3, -2), (2, 4))[i]; P += [tambour(dx, dy, z, i)] + ([glacage(dx, dy, z + 18, 50, i)] if i % 2 == 0 else []); z += 35 + 5 * (i % 2 == 0)
    haut = [tambour(0, 0, z + 10, 7), glacage(0, 0, z + 28, 50, 3), (loin(creuser(tambour(0, 0, z + 48, 8)[0], bille((38, 22, z + 66), 34), bille((10, 46, z + 72), 26), bille((56, -10, z + 62), 24)), (0, 0, z + 48), 74), tambour(0, 0, z + 48, 8)[1], .15)]
    P += pencher(pencher(haut, -13, 1, (-40, 0, z - 8)), 7, 0, (0, -40, z - 8)) + bouche(136) + [(bosseler(bille(c, r), 2, 7, i), "#F2C06A", .1) for i, (c, r) in enumerate((((84, 30, 8), 10), ((74, 58, 6), 8), ((40, 84, 6), 9), ((96, 6, 5), 6)))]
    s = sculpter(s, P, (-130, 130, -80, 440), graine=4, fond=560, grain=.06); s.im = regler(s.im, 1.10, 1.02, 1.12); s.oy += 32; return s


def colonne_2():
    """Une colonne encore debout, coiffée d'une brioche en guise de chapiteau ; elle penche vers la sortie."""
    s = Scene(700, 900); s.oy -= 40; P = socle(); z = 54
    for i in range(7): a = i * .9; dx, dy = 5 * math.cos(a), 5 * math.sin(a); P += [tambour(dx, dy, z, i + 3, 50 - i, 17)] + ([glacage(dx, dy, z + 18, 46 - i, i + 1)] if i % 3 == 1 else []); z += 35 + 5 * (i % 3 == 1)
    P += [(rondin((0, 0, z + 6), 44, 22, 5, 2, 22, 4, haut=66), ["#D08A3E", ("#7A3E18", None), ("#F3C274", lambda x, y, z: seuil(np.cos(np.arctan2(y, x) * 22), .3, .8) * .6)], .3), (bosseler(fondre(16, *[bille((34 * math.cos(t), 34 * math.sin(t), z + 44), (37, 37, 27)) for t in (.5, 1.76, 3.02, 4.27, 5.53)], bille((0, 0, z + 64), (31, 31, 28))), 1.2, 16), ["#E8A048", ("#8A4A1A", None), ("#B5642A", lambda x, y, c: seuil(c, z + 62, 26) * .7)], .9)]
    P += [(bille((0, 0, z + 97), 9), "#7E2F17", 1.)] + bouche(150); s = sculpter(s, P, (-130, 130, -80, 480), graine=7, fond=560, grain=.06); s.im = regler(s.im, 1.10, 1.02, 1.12); s.oy += 32; return s


# ------------------------------------------------------------------------------------------------ L'ambiance
def figuier_2():
    """Un figuier de barbe à papa encore dans son cornet, en trois parfums, piqué de cure-dents ; les figues sont mûres."""
    s = Scene(500, 560); L, C, J, R = ("#D9BCF0", "#A07ACC"), ("#FFF6E2", "#E2BE94"), ("#FFEBA4", "#E0AE58"), ("#FFC4D2", "#DC7E9E"); P = []; r = random.Random(4); pads = [((0, 0, 92), (42, 30, 40), J, 0), ((-46, -8, 128), (31, 22, 33), L, -30), ((44, -6, 134), (33, 22, 35), R, 28), ((2, -4, 168), (34, 22, 37), C, 4), ((-42, -4, 192), (21, 16, 24), R, -26), ((46, 0, 200), (22, 16, 25), L, 24)]
    for i, (c, d, (k, o), t) in enumerate(pads):
        tour = lambda a, b, z, c=c, i=i: np.cos((z - c[2]) * .52 + (a - c[0]) * .20 + 1.5 * bruit(a, b, z, 22, i)); P += pencher([(loin(lambda a, b, z, c=c, d=d, i=i, tour=tour: (bille(c, d)(a, b, z) - 1.5 * tour(a, b, z) - 1.6 * bruit(a, b, z, 13, i)) * .7, c, max(d) + 8), [k, (o, None), ("#FFFFFF", lambda a, b, z, tour=tour: seuil(tour(a, b, z), .55, .9) * .55)], .05)], t, 1, c)
    for a, b, z, t in ((-64, 0, 164, -28), (66, 0, 172, 30), (-52, 0, 220, -22), (56, 0, 229, 24), (6, 0, 210, 6), (-24, 0, 200, -30)): P += pencher([(unir(bille((a, b, z), (12, 12, 12)), rondin((a, b, z + 12), 6, 3, 1.5, 2, 7, 2)), ["#DB3F63", ("#8A1E48", None), ("#FFE3B0", lambda x, y, w: seuil(bruit(x, y, w, 3.6, 2), 1.5, .3)), ("#6FA83A", lambda x, y, w, z=z: seuil(w, z + 11, 2))], .8)], t, 1, (a, b, z))
    P += [(rondin((0, 0, 33), 7, 34, 3, haut=27), [CREME, (TURQUOISE, lambda a, b, z: seuil(np.sin(np.arctan2(b, a) * 3 + z * .16), .1, .3)), ("#A88A6A", None)], .2)]
    for c, d, k, t in pads:
        for _ in range(3): u, v = r.uniform(-.55, .55), r.uniform(-.55, .55); q = (c[0] + u * d[0], c[1] + d[1] * math.sqrt(max(0, 1 - u * u - v * v)), c[2] + v * d[2]); P += [(boudin(q, (q[0] + u * 16 + r.uniform(-4, 4), q[1] + 12, q[2] + v * 16 + 5), 1.5, .8), "#C98440", .1)]
    return sculpter(s, orienter(P, 38), (-110, 110, -30, 250), graine=3, grain=.03, ligne=.35)


def boite_de_nuit_2():
    """La même boîte, debout, un samedi soir : son couvercle levé, son néon, et la boule à facettes."""
    s = Scene(500, 560); M = ["#C9B79E", ("#6E5A4E", None), ("#A8602A", lambda x, y, z: seuil(bruit(x, y, z, 12, 3), .9, .5) * .75)]; N = "#5BF2E4"; corps = creuser(rondin((0, 0, 52), 54, 52, 5), rondin((0, 0, 100), 47, 60, 3)); P = [(lambda x, y, z: (corps(x, y, z) - 1.8 * np.cos(z * .52) * seuil(-np.abs(z - 52), -40, 6)) * .85, M, .7), (anneau((0, 0, 105), 51, 5), N, -1), (rondin((0, 0, 60), 47, 4, 2), ["#F6C45E", ("#8A5520", None)], .1)]
    P += [(bosseler(bille((x, y, z), r), 1.5, 6, i), "#F2BE66", .1) for i, (x, y, z, r) in enumerate(((-24, 14, 84, 15), (22, 20, 82, 14), (8, -26, 86, 15), (-22, -18, 80, 13)))]
    P += [(boudin((0, 0, 70), (0, 0, 120), 2.4), LAITON, .8), (bille((0, 0, 142), 30), ["#D9EEF2", ("#5A8C9C", None), ("#3E6A7A", lambda x, y, z: np.maximum(seuil(np.abs((np.arctan2(y, x) * 9 / 3.1416) % 1 - .5), .42, .06), seuil(np.abs(((z - 142) / 9) % 1 - .5), .42, .06)) * .7), ("#FFFFFF", lambda x, y, z: (np.sin(np.floor(np.arctan2(y, x) * 9 / 3.1416) * 12.9 + np.floor((z - 142) / 9) * 78.2) * 43758.5 % 1 > .72) * .9), (N, lambda x, y, z: (np.sin(np.floor(np.arctan2(y, x) * 9 / 3.1416) * 45.1 + np.floor((z - 142) / 9) * 18.7) * 43758.5 % 1 > .80) * .8)], 1.)]
    P += [(tourne(tourne(lambda x, y, z: rondin((0, 54, 106), 53, 3, 2)(x, y, z) - .9 * np.cos(np.hypot(x, y - 54) * .5), 74, 0, (0, 0, 106)), 135, 2, (0, 0, 106)), M, .9)]
    r = random.Random(2); P += [(bille((x, y, 4), r.uniform(4, 8)), "#F6C45E", .1) for x, y in ((60, 34), (44, 58), (66, 12), (24, 66), (74, 40))]; return sculpter(s, P, (-110, 110, -60, 260), graine=2)


# ------------------------------------------------------------------------------------------------ Les récoltes
def rosier():
    """Une rose des sables qui a pris racine : ses pétales sont des petits sablés, saupoudrés de sucre."""
    s = Scene(640, 700); s.oy -= 30; V = ["#4FA98C", ("#1F5E58", None)]; P = []
    def rose(X, Y, R, p, k):
        c = ecran(X, Y, p); l = []
        for rang, (n, d, h, t, r) in enumerate(((6, .60, .04, 24, .52), (5, .36, .26, 44, .44), (4, .17, .44, 64, .34))):
            for i in range(n):
                a = 360 * (i + .5 * (rang % 2)) / n + 13 * k; A = math.radians(a); C, D = math.cos(A), math.sin(A); T = math.radians(t); CT, ST = math.cos(T), math.sin(T)
                def f(u, v, w, C=C, D=D, CT=CT, ST=ST, d=d, h=h, r=r): x, y = (u * C + v * D) / R - d, (v * C - u * D) / R; z = w / R - h - .22 * x * x + .10 * y * y; x, z = x * CT + z * ST, z * CT - x * ST; q = np.hypot(x, y); return np.maximum(q - r - .022 * np.cos(np.arctan2(y, x) * 16), np.abs(z) - .040) * R * .7
                def bord(u, v, w, C=C, D=D, CT=CT, ST=ST, d=d, h=h, r=r): x, y = (u * C + v * D) / R - d, (v * C - u * D) / R; z = w / R - h - .22 * x * x + .10 * y * y; x = x * CT + z * ST; return seuil(np.hypot(x, y), r - .045, .09)
                l.append((loin(face(f, c), tuple(c + ecran(C * d * R, D * d * R, h * R)), R * (r + .1)), [("#FFF6DC", "#FFEEC2", "#FFE2A0")[rang], ("#D9872E", face(bord, c)), ("#F0BE72", None), sucre(k + i, 1.5)], .3))
        return l + [(bille(tuple(c + ecran(0, 0, R * .5)), R * .17), [TURQUOISE, ("#1B7F80", None)], 1.)]
    for X, Y, x0 in ((-62, 104, -18), (66, 84, 16), (4, 178, 0)): P += [(tuyau([tuple(ecran(x0 * .5, -6, 0)), tuple(ecran(x0 + (X - x0) * .3, Y * .45, 0)), tuple(ecran(X, Y, 0))], 6), V, .3)]
    for X, Y, L, a in ((-8, 14, 78, 74), (10, 12, 78, -72), (-8, 40, 60, 40), (12, 46, 56, -34)):
        c = ecran(X, Y, 12); A = math.radians(a); C, D = math.cos(A), math.sin(A); P += [(face(lambda u, v, w, C=C, D=D, L=L: bille((0, L / 2, 0), (L * .27, L / 2, 5))(u * C + v * D, v * C - u * D, w + .006 * (v * C - u * D) ** 2 * 0 + 3 * np.cos((v * C - u * D) * .5) * 0), c), V + [("#BFE8C4", face(lambda u, v, w, C=C, D=D: seuil(-np.abs(u * C + v * D), -1.2, 1), c))], .4)]
    P += rose(-62, 104, 58, 26, 1) + rose(66, 84, 52, 34, 3) + rose(4, 178, 70, 16, 2); s = sculpter(s, P, (-150, 150, -40, 270), graine=4, grain=.04); s.im = regler(s.im, 1.16, 1.05, 1.25); return s


def bois_sans_soif():
    """Une vieille souche d'acacia qui n'a jamais soif : elle finit quand même son verre, à la paille."""
    s = Scene(640, 700); s.oy -= 30; E = ["#DDB57C", ("#80552F", None), ("#8E6238", lambda a, b, z: seuil(-np.abs(np.sin(np.arctan2(b, a) * 7 + 1.6 * bruit(a, b, z, (30, 30, 34), 2))), -.20, .2) * .9), ("#FBE3B0", lambda a, b, z: seuil(bruit(a, b, z, (8, 8, 22), 5), .9, .5) * .6)]
    tr = fondre(26, rondin((0, 0, 62), 52, 62, 14, haut=40), boudin((-34, 0, 14), (-74, 26, 2), 18, 9), boudin((34, 4, 14), (72, 30, 2), 18, 9), boudin((0, 30, 12), (6, 66, 0), 17, 9), boudin((-18, -4, 110), (-52, -8, 176), 17, 8), boudin((-46, -8, 160), (-88, -6, 188), 9, 5), boudin((20, -4, 110), (46, -10, 168), 15, 7), boudin((42, -10, 158), (40, -8, 204), 8, 4.5))
    tr = lambda a, b, z, f=tr: (f(a, b, z) + 2.4 * np.exp(-(np.sin(np.arctan2(b, a) * 7 + 1.6 * bruit(a, b, z, (30, 30, 34), 2)) / .22) ** 2)) * .75; bouche_ = bille((10, 50, 56), (15, 22, 12)); P = [(creuser(tr, bouche_), E, .1), (bille((10, 40, 54), (17, 10, 14)), "#5A1E1A", .2), (bille((11, 46, 48), (11, 8, 6)), "#E8606A", .6)]
    for g in (1, -1): c = (g * 19, 42, 92); P += [(bille(c, (12.5, 9, 12)), "#FFFDF4", .9), (bille((c[0] + 5, 50, 88), (5.5, 4, 6)), "#2A1620", .9), (limiter(bille(c, (14.5, 11.5, 14)), lambda a, b, z, g=g: 92 + 2.2 * g - z), E[:2], .1), (bille((g * 34, 38, 68), (9, 6, 6)), "#E8806A", .1)]
    v = (62, 66); P += [(rondin((*v, 34), 17, 32, 4, haut=24), ["#CFF4EC", (TURQUOISE, lambda a, b, z: seuil(-z, -54, 1.5)), ("#1B8F88", lambda a, b, z: seuil(-z, -20, 20) * .6), ("#FFFFFF", lambda a, b, z: seuil(-np.abs((a - 62) - (b - 66) * .5 + 12), -2.5, 2) * .6)], 1.), (tuyau([(62, 64, 30), (54, 62, 84), (44, 62, 92), (16, 58, 58)], 4), ["#F2604A", (CREME, lambda a, b, z: seuil(np.sin((z + a * .8) * .55), 0, .3))], .5), (tourne(rondin((78, 60, 66), 15, 3.5, 2, 1), 24, 2, (78, 60, 66)), ["#F7B73A", ("#FFE9A0", lambda a, b, z: seuil(-np.hypot(a - 78, z - 66), -11, 1.5))], .5)]
    c = (40, -8, 206); P += [(face(lambda u, v_, w: bille((13, 9, 0), (17, 8.5, 4))(u * .82 + v_ * .57, v_ * .82 - u * .57, w), c), ["#7DB93C", ("#3E6E2A", None), ("#D6F09A", face(lambda u, v_, w: seuil(-np.abs(v_ * .82 - u * .57 - 9), -1, 1), c))], .5)]
    s = sculpter(s, orienter(P, 38), (-150, 160, -60, 250), graine=5, grain=.05); s.im = regler(s.im, 1.10, 1.03, 1.15); s.oy += 12; return s


# ------------------------------------------------------------------------------------------------ Le village
def bulle(d):
    """Une bulle de sommeil, transparente."""
    y, x = np.mgrid[-1:1:d * 1j, -1:1:d * 1j]; r = np.hypot(x, y); a = np.clip((1 - r) * d / 3, 0, 1) * (.26 + .62 * _lisse(.70, 1, r)); h = np.clip(1.2 - np.hypot(x + .38, y + .42) / .20, 0, 1); c = rvb("#BDF4EC") * (1 - h[..., None]) + 255 * h[..., None]
    return contourner(Image.fromarray(np.dstack([c, np.maximum(a, h * .95) * 255]).clip(0, 255).astype(np.uint8), "RGBA"), 1)


def auberge():
    """L'auberge est un dromadaire qui dort : la bosse pour toit, une couverture rayée en guise d'auvent, un croissant de lune pour enseigne ; et surtout, pas un bruit."""
    s = Scene(1300, 1300); s.oy -= 160; K = 1.7; PEAU = ["#F7C878", ("#B8702E", None), tache("#E0A04C", 26, 2, .7)]; brique = lambda a, b, z: np.maximum(seuil(np.abs((z / 23) % 1 - .5), .455, .035), seuil(np.abs(((a - b * .9) / 42 + .5 * (np.floor(z / 23) % 2)) % 1 - .5), .47, .025))
    corps = bloc((4, 0, 60), (118, 86, 62), 26); bosse = fondre(40, bille((8, -4, 118), (112, 86, 150)), bille((2, -6, 226), (62, 56, 86))); P = [(lambda a, b, z: corps(a, b, z) + 2.4 * brique(a, b, z), ["#FBD48C", ("#BE7A36", None), ("#A8642C", brique), tache("#E9AE58", 24, 3, .6)], .12)]
    P += [(limiter(lambda a, b, z: bosse(a, b, z) - 1.2 * bruit(a, b, z, 30, 1), lambda a, b, z: 112 + 8 * np.sin(np.arctan2(b, a) * 9) - z), ["#F6B658", ("#B4662A", None), ("#D88A38", lambda a, b, z: seuil(z, 262, 90) * .7), ("#FFE2A0", lambda a, b, z: seuil(bruit(a, b, z, (34, 34, 20), 6), .7, .5) * .5)], 1.)]
    bord = lambda a: 152 + 9 * np.abs(np.cos((a - 8) / 19 * math.pi / 2)); P += [(lambda a, b, z: np.maximum(np.maximum(bosse(a, b, z) - 6, np.maximum(np.abs(a - 8) - 57, -b - 24)), bord(a) - z) * .85, [TURQUOISE, ("#1B7F80", None), (CREME, lambda a, b, z: (((a - 8 + 171 + 9.5) / 19) % 2 < 1) * 1.), (LAITON, lambda a, b, z: seuil(-z, -bord(a) - 7, 1.5))], .15)]
    arche = lambda a, b, z, r=32, h=62: np.hypot(a - 4, np.maximum(z - h, 0)) - r; matelas = lambda a, z: np.minimum(np.abs(np.sin(a * .16 + z * .16)), np.abs(np.sin(a * .16 - z * .16)))
    P += [(lambda a, b, z: np.maximum(np.maximum(np.abs(arche(a, b, z, 36)) - 5, np.abs(b - 86) - 10), -z), ["#A8642C", ("#5E2E14", None)], .3), (lambda a, b, z: np.maximum(np.maximum(arche(a, b, z, 33), np.abs(b - 86) - 5 - 2.4 * matelas(a, z)), -z) * .8, [TURQUOISE, ("#17686A", None), ("#FFE3A0", lambda a, b, z: seuil(-matelas(a, z), -.14, .1) * .8)], .3)]
    for a0, z0, R in ((-68, 62, 20), (76, 62, 20)):
        P += [(anneau((a0, 88, z0), R + 2, 5, 1), ["#A8642C", ("#5E2E14", None)], .3), (rondin((a0, 86, z0), R, 4, 2, 1), ["#FFDC7A", ("#FFF6CC", lambda a, b, z, a0=a0, z0=z0: seuil(-np.hypot(a - a0, z - z0), -8, 14)), ("#9C541E", lambda a, b, z, a0=a0, z0=z0: seuil(-np.minimum(np.abs(((a - a0 + z - z0) / 11) % 1 - .5), np.abs(((a - a0 - z + z0) / 11) % 1 - .5)), -.09, .06))], -1)]
    T = [(fondre(18, boudin((-86, 40, 60), (-128, 62, 62), 38, 29), boudin((-128, 62, 62), (-150, 74, 128), 29, 23), boudin((-150, 74, 128), (-136, 76, 190), 23, 21), bille((-142, 80, 218), (33, 27, 26)), bille((-178, 92, 206), (27, 21, 19)), bille((-196, 98, 199), (15, 15, 14))), PEAU, .35)]
    T += [(tuyau([(-161, 106, 222), (-153, 108, 216), (-143, 107, 215), (-133, 105, 219)], 2.8), "#5E2E14", .2)] + [(boudin((x, 107, 216), (x - 3 + i, 112, 207), 2, 1.2), "#5E2E14", .2) for i, x in enumerate((-156, -149, -141))] + [(tuyau([(-202, 109, 193), (-190, 113, 188), (-175, 112, 192)], 2.4), "#7A3E1E", .1), (bille((-202, 108, 206), (3.6, 3, 2.8)), "#5E2E14", .1), (bille((-115, 92, 232), (8, 5, 13)), PEAU, .2)]
    T += [(fondre(8, boudin((-136, 78, 240), (-124, 76, 270), 27, 19), boudin((-124, 76, 270), (-100, 78, 284), 19, 11), boudin((-100, 78, 284), (-82, 86, 264), 11, 6)), [TURQUOISE, ("#1B7F80", None), (CREME, lambda a, b, z: seuil(np.sin((z + .5 * (a + 124)) * .34), 0, .25))], .15), (tourne(rondin((-136, 78, 240), 30, 7, 6), 10, 1, (-136, 78, 240)), [CREME, ("#CFA878", None)], .1), (bosseler(bille((-80, 88, 254), 11), 1.4, 5), [CREME, ("#CFA878", None)], .1)]
    P += T + [(fondre(10, boudin((-88, 88, 16), (-46, 106, 14), 19, 15), bille((-37, 109, 13), (17, 15, 13))), PEAU, .2), (fondre(10, boudin((112, 80, 18), (68, 106, 14), 21, 15), bille((58, 109, 13), (17, 15, 13))), PEAU, .2), (tuyau([(118, 20, 78), (136, 36, 62), (140, 46, 38)], 5), PEAU, .2), (bille((140, 47, 27), (9, 9, 14)), "#A8642C", .1)]
    P += [(tuyau([(100, 80, 128), (112, 104, 132), (116, 118, 128)], 3.2), "#8A4A22", .3)]; sculpter(s, grandir(orienter(P, 36), K), (-480, 380, -170, 560), graine=4, fond=760)
    C, N = math.cos(math.radians(36)), math.sin(math.radians(36)); vers = lambda a, b, z: ici((a * C + b * N) * K, (-a * N + b * C) * K, z * K); X, Y = vers(116, 118, 104); s.pose(prendre("i:croissant", haut=74, c1="#FFC64A", c2="#B5651F", angle=-70), X, Y, .5, "centre"); X, Y = vers(-222, 110, 208); s.pose(bulle(64), X, Y, 0, "centre"); return s


def puits():
    """Un puits de pierres sablées, plein de caramel à ras bord, sous un toit en mille-feuille : le reste, puits c'est tout."""
    s = Scene(900, 1000); s.oy -= 110; K = 1.38; R = 82; pierre = lambda x, y, z: np.maximum(seuil(np.abs((z / 20) % 1 - .5), .45, .04), seuil(np.abs((np.arctan2(y, x) * 14 / 6.2832 + .5 * (np.floor(z / 20) % 2)) % 1 - .5), .465, .03)); T = lambda x, y, z: (np.sin(np.floor(np.arctan2(y, x) * 14 / 6.2832 + .5 * (np.floor(z / 20) % 2) + .5) * 12.9 + np.floor(z / 20) * 78.2) * 43758.5) % 1
    mur_ = creuser(rondin((0, 0, 40), R, 40, 8), rondin((0, 0, 60), R - 22, 40, 4)); bras = lambda x, y: 15 + 17 * np.clip(np.sin(np.arctan2(y, x) * 7) + .6 * np.sin(np.arctan2(y, x) * 11 + 1), 0, 1.5)
    P = [(lambda x, y, z: mur_(x, y, z) + 2.6 * pierre(x, y, z), ["#F9CE7C", ("#B8702E", None), ("#E0A04C", lambda x, y, z: (T(x, y, z) > .66) * 1.), ("#FFE3AE", lambda x, y, z: (T(x, y, z) < .22) * 1.), ("#8E4A1C", pierre)], .12), (lambda x, y, z: np.maximum(mur_(x, y, z) - 5, 82 - bras(x, y) - z) * .75, ["#D06C1C", ("#7E3410", None), ("#FFC066", lambda x, y, z: seuil(bruit(x, y, z, 14, 5), .9, .4) * .6)], 1.), (rondin((0, 0, 58), R - 18, 6, 2), ["#F0962A", ("#FFD27A", lambda x, y, z: seuil(np.cos(np.hypot(x + 10, y + 10) * .30), .7, .3) * .7), ("#B4551A", lambda x, y, z: seuil(np.hypot(x, y), R - 32, 14) * .7)], 1.)]
    A = []; bois = lambda k: [CANNELLE, ("#6E3416", lambda x, y, z: seuil(bruit(x, y, z, (6, 6, 70), k), .4, .5) * .7), ("#D9A565", lambda x, y, z: seuil(bruit(x, y, z, (10, 10, 24), k + 3), .8, .2))]
    for g in (1, -1): A += [(bosseler(rondin((g * 70, 0, 122), 9.5, 112, 3), 1.5, (7, 7, 60), 3 + g), bois(3 + g), .2)]
    A += [(tourne(bosseler(rondin((0, 0, 0), 7, 78, 3), 1.2, (7, 7, 60), 7), 90, 1), bois(6), .2)][:0] + [(boudin((-76, 0, 196), (76, 0, 196), 7), bois(6), .2)]
    couche = [("#E9A44C"), ("#A8602A", None), ("#FFF1C4", lambda a, b, z: seuil(np.abs(np.sin((z - 236) * .42)), .80, .2)), ("#FFFDF6", lambda a, b, z: seuil(z, 243, 1.5)), ("#7A3A1C", lambda a, b, z: seuil(np.sin((b + 10 * np.abs(((a / 26) % 2) - 1)) * .42), .72, .2) * seuil(z, 243, 1.5))]
    for g in (1, -1): A += pencher([(bosseler(bloc((0, g * 47, 236), (98, 52, 10), 3), .8, (12, 12, 4), 2 + g), couche, .3)], -g * 36, 0, (0, 0, 246))
    A += [(boudin((-98, 0, 250), (98, 0, 250), 7), [TURQUOISE, ("#17686A", None)], .7)]
    A += [(tuyau([(22, 0, 196), (24, 6, 150), (24, 10, 138)], 1.8), CREME, .1), (tuyau([(24, 10, 140), (24, 12, 84)], 3), "#D07A3E", .9), (creuser(bille((24, 22, 78), (18, 18, 15)), bille((24, 22, 88), (15, 15, 15))), ["#D07A3E", ("#7A3A1C", None)], .9)]
    sculpter(s, grandir(P + orienter(A, 30), K), (-240, 240, -140, 400), graine=5); return s


# ------------------------------------------------------------------------------------------------ Les communs, à ses couleurs
def _mur(pierre, joint, dessus, graine):
    m = prendre("mur-pierres"); p = np.asarray(m).astype(np.float32); h, s, M = _tsv(p[..., :3]); H, W = M.shape; L = p[..., :3] @ LUM; y, x = np.mgrid[0:H, 0:W]; v = ndi.gaussian_filter((((h > 40) & (h < 170) & (s > .34))).astype(np.float32), 1.5).clip(0, 1)[..., None]
    a, b = (np.asarray(teinter(regler(m, 1, 1.05), c, .94)).astype(np.float32)[..., :3] for c in (pierre, "#E3B565")); o = a * (1 - v) + b * v; d = ndi.distance_transform_edt(p[..., 3] > 200); bas = (y > H * (.94 - .47 * (x / W))) | (v[..., 0] > .4)
    j = ndi.binary_dilation(ndi.binary_opening((L < 62) & (d > 9) & ~bas, iterations=1), iterations=1); w = ndi.gaussian_filter(j.astype(np.float32), 1.0).clip(0, 1)[..., None]; r = _relief(j, 4); o = o * (1 - w) + _rampe(rvb(joint), np.clip(r, 0, 2)) * w
    im = saupoudrer(Image.fromarray(np.dstack([o, p[..., 3]]).clip(0, 255).astype(np.uint8), "RGBA"), "#FFF6E0", .35, graine); n = np.asarray(napper(im, dessus, .085, .3, graine, "#6E3416", 16)).astype(np.float32); k = (_lisse(.055, .07, x / W) * (1 - _lisse(.905, .914, x / W)))[..., None]
    return cadrer(Image.fromarray((np.asarray(im) * (1 - k) + n * k).clip(0, 255).astype(np.uint8), "RGBA"), m)
def mur():
    """Le muret commun en pavés de sablé, monté au caramel."""
    return _mur("#EDB860", "#B4551A", "#C8661E", 6)
def mur_2():
    """Le même, en pain brûlé, glacé de turquoise."""
    return _mur("#D08E48", "#FFF1DA", TURQUOISE, 9)


def torche():
    """Une torche en cornet : une seule boule, parfum braise."""
    s = Scene(500, 700); f = tranche(prendre("torche"), y1=.285); f = taille(f, 1.25); gaufre = lambda x, y, z: (lambda t, q: np.maximum(np.abs(np.cos((t + q) * .5)), np.abs(np.cos((t - q) * .5))))(np.arctan2(y, x) * 9, z * .13); g = creuser(rondin((0, 0, 222), 17, 62, 5, haut=58), rondin((0, 0, 270), 20, 40, 4, haut=54))
    C = [(lambda x, y, z: g(x, y, z) - 1.8 * seuil(gaufre(x, y, z), .965, .05), ["#E0A050", ("#FBD08A", lambda x, y, z: seuil(gaufre(x, y, z), .965, .05)), ("#8A4A1E", None)], .3), (anneau((0, 0, 283), 58, 6), ["#F2BE66", ("#A8602A", None)], .3)]; P = []
    for i in range(3): t = 2.094 * i + .26; u, v = math.cos(t), math.sin(t); P += [(bosseler(boudin((50 * u, 50 * v, 6), (-15 * u, -15 * v, 196), 9.5), 1.4, (7, 7, 50), i), [CANNELLE, ("#6E3416", lambda x, y, z: seuil(bruit(x, y, z, (6, 6, 60), 4), .4, .5) * .7), ("#D9A565", lambda x, y, z: seuil(bruit(x, y, z, (10, 10, 20), 6), .7, .2))], .2)]
    P += [(anneau((0, 0, 142), 13, 8), [TURQUOISE, ("#17686A", None)], .5), (bille((0, 0, 172), 17), "#E0A050", .3)]
    sculpter(s, P + C, (-90, 90, -40, 290), graine=2); s.pose(f, 0, 226, 0); return sculpter(s, [(limiter(C[0][0], lambda x, y, z: 4 - x - y), C[0][1], .3), (limiter(C[1][0], lambda x, y, z: 4 - x - y), C[1][1], .3)], (-90, 90, 60, 290), 0, 2, 2)


# ------------------------------------------------------------------------------------------------ Les signes des secrets
def parasol(P0, R, haut, tours=4):
    """Un parasol rayé, planté en P0."""
    x0, y0, z0 = P0; z = z0 + haut; e = lambda x, y: np.hypot(x - x0, y - y0); q = lambda x, y, w: e(x, y) * .50 + (w - z) * .87
    return [(boudin((x0, y0, z0 - 6), (x0, y0, z - 2), 4), "#F0CD8E", .3), (lambda x, y, w: np.maximum(np.maximum(q(x, y, w), -q(x, y, w) - 5), z - R * .55 + 6 * np.abs(np.sin(np.arctan2(y - y0, x - x0) * tours)) - w) * .8, [TURQUOISE, ("#1B7F80", None), (CREME, lambda x, y, w: seuil(np.cos(np.arctan2(y - y0, x - x0) * tours), 0, .3))], .3), (bille((x0, y0, z + 4), 6), CREME, .6)]


def entonnoir(R, fond, graine=1):
    """Un creux de sable qui tourne : une image plate, vue de trois quarts, sans bord dur pour se fondre dans le sol."""
    W, H = int(R * 2.3), int(R * 1.2); y, x = np.mgrid[0:H, 0:W].astype(np.float32); X, Y = x - W / 2, y - H / 2; h = lambda X, V: (lambda r, t: np.where(r < 1, -fond * (1 - r ** 1.6), 0) + 7 * np.exp(-((r - 1.02) / .07) ** 2) + 3.4 * np.clip(r * 3, 0, 1) * np.clip((1.08 - r) * 6, 0, 1) * np.cos(3 * t + 11 * np.log(r + .12)))(np.hypot(X, V) / R, np.arctan2(V, X)); V = 2 * Y
    for _ in range(14): V = V * .4 + .6 * 2 * (Y + .866 * h(X, V))
    dx, dv = (h(X + 1, V) - h(X - 1, V)) / 2, (h(X, V + 1) - h(X, V - 1)) / 2; n = np.stack([-(dx + dv) * .7071, (dx - dv) * .7071, np.ones_like(dx)], -1); n /= np.linalg.norm(n, axis=-1, keepdims=True); r = np.hypot(X, V) / R; t = np.arctan2(V, X)
    l = (.46 + .74 * np.clip(n @ LAMPE, 0, 1)) * (1 - .42 * np.clip(1 - r, 0, 1) ** 1.3) * _grain(H, W, graine, .05); o = _rampe(rvb("#F9CE80"), np.clip(l, 0, 2)); k = (seuil(-np.cos(3 * t + 11 * np.log(r + .12)), .35, .7) * np.clip((1.1 - r) * 5, 0, 1) * .55)[..., None]; o = o * (1 - k) + _rampe(rvb("#B8702E"), np.clip(l, 0, 2)) * k
    a = 1 - _lisse(1.0, 1.10, r + .025 * ndi.gaussian_filter(np.random.default_rng(graine).standard_normal((H, W)), 5) * 12); return Image.fromarray(np.dstack([o, a * 255]).clip(0, 255).astype(np.uint8), "RGBA")


def tourbillon():
    """Des sablés mouvants : un tourbillon bien rond, un parasol qui s'enfonce, et un chapeau qui a l'air très à l'aise."""
    s = Scene(900, 900); s.pose(entonnoir(190, 58), 0, 94, 0, "centre"); sculpter(s, pencher(parasol((-118, -108, -8), 104, 186), -14, 1, (-118, -108, -8)), (-260, 260, -20, 330), graine=3)
    s.pose(prendre("h:chapeau-avant", large=150, c1="#FFF0CE", c2="#E2574A", angle=-7), 18, 28, .55); M = [(bosseler(bille((*[(q * 200 * d / 1.4142) for q in (math.cos(t) - math.sin(t), -math.cos(t) - math.sin(t))], k * .5), (k, k, k * .8)), 2.2, 7, i), ["#F6C872", ("#B8702E", None)], .1) for i, (t, d, k) in enumerate(((.3, 1.0, 11), (.42, 1.1, 6), (.95, 1.06, 9), (2.5, 1.0, 12), (2.7, 1.08, 7), (3.8, 1.02, 9), (5.4, 1.0, 15), (5.6, 1.08, 8), (4.6, 1.04, 7)))]
    s.oy -= 94; sculpter(s, M, (-250, 250, -130, 130), graine=2); s.oy += 94; return s


def dalle():
    """Une dalle de biscuit devant sa grotte : des guimauves dans les oreilles, et elle n'écoute personne."""
    s = Scene(900, 900); s.oy -= 70; W, H = 80, 72; Z = 90
    def pb(a, z): u, v = np.abs(a), np.abs(z - Z); d = np.where((u > W) & (v > H), np.hypot(u - W, v - H), np.maximum(u - W, v - H)); return np.minimum(d - 1.8 * np.cos(np.where(u - W > v - H, z, a) * .42), np.hypot(u - W + 1, v - H + 1) - 15)
    P = [(bosseler(creuser(fondre(34, bille((-108, -34, 54), (54, 58, 84)), bille((108, -34, 54), (54, 58, 84)), bille((-60, -40, 172), (62, 54, 46)), bille((60, -40, 178), (64, 54, 46)), bille((0, -44, 194), (60, 54, 42))), bloc((0, 34, 86), (93, 60, 86), 20)), 7, 26, 4), ["#CF8A42", ("#7A3E1A", None), ("#F2C478", lambda a, b, z: seuil(np.sin(z * .20 + 1.8 * bruit(a, b, z, 44, 3)), .55, .4) * .75), sucre(3, 1.9)], .1), (bloc((0, -30, 84), (94, 6, 88), 10), "#3E1D0E", 0)]
    trous = lambda a, b, z: seuil(-np.hypot(((a + 13) % 26) - 13, ((z - Z + 13) % 26) - 13), -2.8, 1.4) * (np.abs(a) < 68) * (np.abs(z - Z) < 60) * ((np.abs(z - Z - 4) > 40) | (np.abs(a) > 58))
    P += [(lambda a, b, z: np.maximum(pb(a, z), np.abs(b - 8) - 11 + 1.8 * trous(a, b, z)) * .8, ["#FFE4A6", ("#D9984A", None), ("#D08A3A", lambda a, b, z: seuil(pb(a, z), -8, 9) * .85), ("#A8602A", trous), tache("#F9CC7C", 24, 7, .6)], .3)]
    b0 = 21; P += [(tuyau([(g * 42, b0, 104), (g * 33, b0 + 1, 96), (g * 22, b0 + 1, 95), (g * 12, b0, 101)], 3.8), "#7A3A18", .2) for g in (1, -1)] + [(tuyau([(g * 48, b0, 130), (g * 28, b0 + 1, 124), (g * 9, b0 + 1, 113)], 5), "#7A3A18", .2) for g in (1, -1)] + [(tuyau([(-19, b0, 57), (-10, b0 + 1, 64), (0, b0 + 1, 66), (10, b0 + 1, 64), (19, b0, 57)], 4.2), "#7A3A18", .2), (bille((0, b0 + 2, 82), (9, 8, 10)), "#F2B45A", .4), (bille((-50, b0 - 2, 76), (11, 5, 8)), "#F2906A", .1), (bille((50, b0 - 2, 76), (11, 5, 8)), "#F2906A", .1)]
    P += [(bosseler(rondin((g * (W + 13), 26, 104), 16, 14, 6, 0), .8, 9, 3 + g), ["#FFF6EE", ("#F7B2C2", lambda a, b, z: seuil(np.sin(np.arctan2(z - 104, b - 26) * 2 + np.abs(a) * .24), 0, .3)), ("#D89AA0", None)], .3) for g in (1, -1)]
    P += [(creuser(bosseler(rondin((0, 74, 14), 34, 14, 6), 1, 9), bille((0, 74, 34), (28, 28, 20))), [TURQUOISE, ("#1B7F80", None)], .8)] + [(tourne(bille((x, y, 20), (8, 5.5, 4)), t, 2, (x, y, 20)), "#FFF6DC", .8) for x, y, t in ((-9, 70, 20), (7, 78, -40), (6, 62, 80))]
    sculpter(s, grandir(orienter(P, 34), 1.2), (-260, 260, -110, 330), graine=5, grain=.06); s.oy += 60; return s


Z = "sables-d-olonne"
RECETTES = {
    f"{Z}-palmier-au-beurre": palmier, f"{Z}-palmier-au-beurre~2": palmier_2, f"{Z}-palmier-au-beurre~3": palmier_3,
    f"{Z}-pyramide-alimentaire": pyramide, f"{Z}-pyramide-alimentaire~2": pyramide_2, f"{Z}-pyramide-alimentaire~3": pyramide_3,
    f"{Z}-colonne-seche": colonne, f"{Z}-colonne-seche~2": colonne_2,
    f"{Z}-figuier-de-barbe-a-papa~2": figuier_2, f"{Z}-boite-de-nuit~2": boite_de_nuit_2,
    f"{Z}-auberge-du-dromadort": auberge, f"{Z}-puits-c-est-tout": puits,
    "rosier-des-sables": rosier, "bois-sans-soif": bois_sans_soif,
    f"{Z}--mur-pierres": mur, f"{Z}--mur-pierres~2": mur_2, f"{Z}--torche": torche,
    f"secret-{Z}-sables": tourbillon, f"secret-{Z}-dalle": dalle,
}
