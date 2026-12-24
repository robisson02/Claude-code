"""Nationale Sept-Épices : la route des vacances, en cannelle, en panna cotta et en réglisse."""
from composer import *
from composer import _grain, _lisse, _rampe, _relief, _tsv
from atlas import appui

CANNELLE, BEIGE, PALE, ROUILLE, SAFRAN, PAPRIKA, LAURIER, CREME = "#B4622C", "#D9A565", "#F2DDB0", "#8A3F1E", "#F2B134", "#C8432A", "#4F8A3C", ["#FFF1D6", ("#D2A56E", None)]
IVOIRE, COULIS, BISCUIT, VITRE, CUIR, REGLISSE, BOIS = ["#FFEBC4", ("#DDA45E", None)], "#A5122E", "#D89A48", "#86BFCB", "#9C5A2C", "#33272C", "#B5854E"
PIERRE, EAU, LAITON, PAILLE, BITUME, CROUTE = ["#FBF1DC", ("#CFA57C", None)], "#4FB3C4", "#E0A63A", "#E2AC42", "#4C4851", "#EBA944"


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
        for q in C[1:]: w = (np.clip(q[1](P[m, 0], P[m, 1], P[m, 2]), 0, 1) if q[1] else np.clip((1.02 - li) * 1.9, 0, .9))[:, None]; o = o * (1 - w) + _rampe(rvb(q[0]), li) * w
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


# ------------------------------------------------------------------------------------------------ La cannelle, la badiane, le laurier
def rouleau(c, R, h, tours=2.6, sens=1, k=0):
    """Un bâton de cannelle : une écorce enroulée sur elle-même."""
    def f(x, y, z):
        u, v = x - c[0], (y - c[1]) * sens; r = np.hypot(u, v); a = (np.arctan2(v, u) / 6.2832 + .12) % 1; p = R / tours; e = r - R + p * .42 * a - 1.5 * bruit(x, y, z, (9, 9, 70), k); q = (r / p + a) % 1
        return np.maximum(np.maximum(e, np.abs(z - c[2]) - h), -np.maximum(np.maximum(p * (np.abs(q - .16) - .16), c[2] + h - 34 - z), e + 4)) * .8
    return loin(f, c, math.hypot(R, h) + 4) if h < 3 * R else f


def ecorce(k, haut, blanc=None):
    """L'écorce du platane, par plaques, sur un bâton de cannelle ; blanc : la bande peinte au bord des routes."""
    e = lambda x, y, z: bruit(x, y, z, (17, 17, 24), k + 2); d = lambda z: z < haut - 3
    l = [CANNELLE, (ROUILLE, lambda x, y, z: seuil(bruit(x, y, z, (10, 10, 90), k), .5, .5) * .6), ("#70300F", lambda x, y, z: seuil(e(x, y, z + 3), .28, .10) * d(z)), (BEIGE, lambda x, y, z: seuil(e(x, y, z), .34, .10) * d(z)), (PALE, lambda x, y, z: seuil(e(x, y, z), .98, .10) * d(z)), ("#E8A45C", lambda x, y, z: seuil(z, haut - 2, 2))]
    return l + [("#FFFBF0", lambda x, y, z: seuil(blanc[1] + 5 * bruit(x, y, z, (14, 14, 60), k) - z, 0, 3) * seuil(z - blanc[0] - 5 * bruit(x, y, z, (12, 12, 60), k + 4), 0, 3) * .96)] if blanc else l


@functools.lru_cache(None)
def anis(d, angle=0, c="#A3552A", graine="#FFB02C"):
    """Une étoile de badiane, ses huit cosses et ses graines d'ambre."""
    R = d / 2; s = Scene(int(d * 1.6), int(d * 1.6)); s.oy = int(d * .8)
    def pol(u, v): a = (np.arctan2(v, u) + math.radians(angle)) % (math.pi / 4) - math.pi / 8; r = np.hypot(u, v); return r * np.cos(a), r * np.sin(a)
    def cosse(u, v, w): r, q = pol(u, v); g = np.clip((r / R - .12) / .88, 0, 1); l = R * (.045 + .17 * np.sin(np.clip(g, 0, 1) ** .8 * math.pi)); e = np.maximum(np.hypot(q, w * .85) - l, np.maximum(r - R, -r)); f = np.maximum(np.abs(q) - l * .42, R * .02 - w); f = np.maximum(f, R * .22 - r); return np.maximum(e, -f) * .55
    def pepin(u, v, w): r, q = pol(u, v); return bille((R * .56, 0, R * .02), (R * .17, R * .068, R * .085))(r, q, w)
    return sculpter(s, [(face(cosse), [c, ("#5C2A14", lambda x, y, z: seuil(bruit(x, y, z, 7), .6, .6) * .5)], .35), (face(pepin), graine, 1.0), (face(bille((0, 0, 0), R * .13)), "#6A3218", .2)], (-R - 8, R + 8, -R - 8, R + 8), 0, 2, 3, .12, 200).rendu()


@functools.lru_cache(None)
def laurier(haut=120, c=LAURIER, n="#B9D680"):
    """Une feuille de laurier, la pointe en haut."""
    f = prendre("i:feuille", c1=c, c2=n, angle=42); f = f.crop(f.getbbox()); return f.resize((round(haut * .50), haut), Image.LANCZOS)


def feuilles(s, *l, c=LAURIER):
    """Quelques feuilles posées une à une : (x, y, longueur, angle)…, le pied de la feuille en (x, y)."""
    for x, y, h, a in l: f = laurier(int(h), c).rotate(a, Image.BICUBIC, expand=True); t = math.radians(a + 90); piquer(s, f, x + math.cos(t) * h / 2, y + math.sin(t) * h / 2, .3)
    return s


def houppier(s, boules, haut=104, graine=1, tons=(LAURIER, "#5E9A42", "#437A38"), n=(14, 9, 4)):
    """Un feuillage en boules serrées : (x, y, rayon)…, du fond vers nous. Les feuilles partent toutes du cœur de leur boule ; le jour vient d'en haut à gauche."""
    r = random.Random(graine); xs, ys = [b[0] for b in boules], [b[1] for b in boules]; xm, ym, W, H = (min(xs) + max(xs)) / 2, (min(ys) + max(ys)) / 2, max(xs) - min(xs) + 1, max(ys) - min(ys) + 1
    for x, y, R in boules:
        L = 1.10 - .20 * (x - xm) / W + .34 * (y - ym) / H
        for k, (m, q) in enumerate(zip(n, (.70, .40, .10))):
            for i in range(m):
                a = 2 * math.pi * (i + r.uniform(-.25, .25)) / m + k; u, v = math.cos(a), math.sin(a); f = taille(laurier(haut, r.choice(tons)), R / haut * r.uniform(.66, .82)); l = L * (1 + .20 * v - .12 * u) * r.uniform(.93, 1.07) * (.86 + .09 * k)
                piquer(s, regler(f.rotate(math.degrees(a) - 90 + r.uniform(-16, 16), Image.BICUBIC, expand=True), l), x + R * q * u, y + R * q * v * .88, .42)
    return s


def etoiler(s, *l):
    """Des étoiles de badiane dans le feuillage : (x, y, taille, angle)…"""
    for x, y, d, a in l: piquer(s, taille(anis(110, a), d / 110), x, y, .5, 6)
    return s


# ------------------------------------------------------------------------------------------------ Les obstacles
def platanelle():
    """Un platane de bord de route : trois bâtons de cannelle liés au raphia, la bande blanche des nationales, et des étoiles de badiane dans le laurier."""
    s = Scene(900, 1000); B = (40, 98)
    sculpter(s, [(rouleau((-24, -24, 175), 50, 175, 2.6, 1, 0), ecorce(0, 350, B), .2), (rouleau((-34, 44, 116), 39, 116, 2.3, -1, 5), ecorce(5, 232, B), .2), (rouleau((46, 2, 96), 37, 96, 2.3, 1, 9), ecorce(9, 192, B), .2)], (-170, 170, -70, 340), graine=2)
    for y in (0, 14): fil(s, [(-86, 116 + y), (-50, 104 + y), (0, 100 + y), (46, 98 + y), (78, 106 + y)], SAFRAN, 13)
    houppier(s, [(0, 580, 92), (-104, 540, 96), (104, 536, 96), (-164, 446, 92), (164, 442, 92), (0, 484, 116), (-104, 366, 92), (106, 362, 92), (0, 378, 104)], graine=3)
    return etoiler(s, (-30, 560, 104, 10), (104, 496, 98, 30), (-138, 452, 98, 0), (14, 418, 112, 20), (138, 372, 86, 8), (-88, 342, 88, 34))


def platanelle_2():
    """Un vieux platane taillé en têtard : le tronc s'est arrêté net, chaque bras tient son bouquet."""
    s = Scene(1000, 1000); B = (40, 98); bras = ((-54, 168, 96), (50, 160, 92), (-14, 238, 104), (22, 128, 76)); P = [(rouleau((0, 0, 104), 60, 104, 3, 1, 3), ecorce(3, 208, B), .2)]
    for i, (t, L, R) in enumerate(bras): P += pencher([(rouleau((0, (-20, -10, -26, 26)[i], 200 + L / 2), 21, L / 2 + 20, 2, 1, 11 + i), ecorce(11 + i, 220 + L), .2)], t, 1, (0, 0, 196))
    sculpter(s, orienter(P, 45), (-240, 240, -70, 440), graine=5)
    for i, (t, L, R) in enumerate(bras): x, y = math.sin(math.radians(t)) * (L + 22), (196 + math.cos(math.radians(t)) * (L + 22)) * .866 + (0, 0, 20, -10)[i]; houppier(s, [(x, y + R * .34, R * .82), (x - R * .42, y - R * .16, R * .70), (x + R * .44, y - R * .18, R * .70)], 96, 7 + i, n=(12, 7, 3)); etoiler(s, (x + (6, -8, 10, 0)[i], y + 6, R * .92, 9 * i))
    return s


def pneu(c, R, r):
    """Une roue de réglisse, percée comme un pneu."""
    return (loin(lambda a, b, z: (np.hypot(np.hypot(a - c[0], z - c[2]) - R, (b - c[1]) * .8) - r - 1.6 * np.cos(np.arctan2(z - c[2], a - c[0]) * 26) * (np.hypot(a - c[0], z - c[2]) > R)) * .8, c, R + r + 5), REGLISSE, .95)


def platanelle_3():
    """Un platane penché avec une branche, et une balançoire : le pneu est en réglisse."""
    s = Scene(1100, 1000); B = (40, 98); P = [(rouleau((0, 0, 190), 52, 190, 2.7, 1, 6), ecorce(6, 380, B), .2)]; P = pencher(P, -7, 1) + [(rouleau((-50, 34, 62), 34, 62, 2.2, -1, 8), ecorce(8, 124, (40, 78)), .2)]
    P += pencher([(rouleau((-26, -6, 330), 20, 100, 2, 1, 15), ecorce(15, 450), .2)], 70, 1, (-26, -6, 262)); P += [pneu((146, 0, 146), 42, 19)] + [(tuyau([(146 + g * 30, 0, 176), (146 + g * 14, 0, 330)], 4.5), SAFRAN, .1) for g in (-1, 1)]
    sculpter(s, orienter(P, 45), (-260, 300, -70, 400), graine=7); houppier(s, [(-60, 566, 94), (-160, 510, 94), (50, 500, 92), (-206, 408, 84), (-60, 452, 112), (60, 400, 88), (-140, 344, 86), (-24, 352, 92)], graine=9)
    houppier(s, [(176, 376, 64), (118, 326, 62), (204, 306, 62), (160, 306, 58)], 84, 4, n=(12, 7, 3)); return etoiler(s, (-76, 540, 104, 12), (-168, 424, 96, 30), (18, 452, 100, 4), (-64, 366, 104, 22), (166, 340, 82, 0))


def coulures(f, z0, pics, e=6):
    """Une sauce posée sur la forme f : tout ce qui dépasse z0, et des coulures (angle, largeur, longueur)…"""
    def bas(x, y): t = np.degrees(np.arctan2(y, x)); return functools.reduce(np.maximum, (L * np.clip(1 - np.abs(((t - a + 180) % 360 - 180) / l) ** 2.4, 0, 1) ** .7 for a, l, L in pics))
    return lambda x, y, z: np.maximum(f(x, y, z) - e, (z0 - bas(x, y) - z) * .5)


def roue(c, R=37, mordue=False):
    """Une roue en biscuit, festonnée, avec ses trous."""
    a, b, h = c; d = rondin(c, R, 13, 5, 0, 20, 4); d = creuser(d, *[bille((a, b + u, h + v), (30, 13, 13)) for u, v in ((18, 34), (2, 30), (30, 22))]) if mordue else d; q = lambda x, y, z: np.hypot(y - b, z - h)
    return (loin(d, c, R + 14), [BISCUIT, ("#A9682A", lambda x, y, z: seuil(q(x, y, z), R - 7, 3)), ("#8A4E1E", lambda x, y, z: seuil(-np.hypot(q(x, y, z) - R * .58, R * .58 * ((np.arctan2(z - h, y - b) * 8 / 6.2832 + .5) % 1 - .5) * .78), -3.6, 2)), ("#8A4E1E", lambda x, y, z: seuil(-q(x, y, z), -7, 2)), ("#F6D79A", lambda x, y, z: seuil(-q(x, y, z), -4, 2))], .12)


def pare(u, z, u0, u1, z0, z1, r=11): return np.hypot(np.maximum(np.abs(u - (u0 + u1) / 2) - (u1 - u0) / 2 + r, 0), np.maximum(np.abs(z - (z0 + z1) / 2) - (z1 - z0) / 2 + r, 0)) - r


def auto(roues=((1, 1), (1, -1), (-1, 1), (-1, -1)), regard=(0, 0), paupiere=30, haute=13, cuillere=False):
    """Une petite auto démoulée en panna cotta (a : son côté, b : son avant) : la gelée, les vitres en sucre, le coulis sur le toit, les yeux tristes, la bouche en pare-chocs."""
    cabine = bloc((0, -34, 138), (59, 66, 56), 40); tout = fondre(26, fondre(34, bloc((0, 0, 74), (68, 130, 40), 36), *[bille((g * 48, 88 * v, 66), (32, 48, 48)) for g in (1, -1) for v in (1, -1)]), cabine)
    tout = creuser(limiter(tout, lambda a, b, z: 24 - z), *[rondin((g * 72, v * 86, 37), 44, 24, 6, 0) for g in (1, -1) for v in (1, -1)]); trou = unir(bille((-30, -84, 196), 46), bille((-52, -52, 200), 34)) if cuillere else None; coupe = lambda f: creuser(f, trou) if trou else f
    l = [(coupe(bosseler(tout, 1.0, 40)), IVOIRE + [("#FFFBEF", lambda a, b, z: seuil(z, 104, 60) * .5)], .8), (limiter(bloc((0, 0, 50), (56, 118, 26), 6), lambda a, b, z: -9 - tout(a, b, z)), "#3B2018", .05)]
    verre = [VITRE, ("#E9F8F5", lambda a, b, z: seuil(-np.abs(z - 150 + .8 * (b + np.abs(a) - 30)), -9, 4) * .75), ("#5C8C9C", lambda a, b, z: seuil(-z, -128, 20) * .6)]; vitre = coupe(grossir(tout, 1.6))
    l += [(limiter(vitre, lambda a, b, z: np.maximum(pare(a, z, -46, 46, 120, 172), 10 - b)), verre, .9)] + [(limiter(vitre, lambda a, b, z, u0=u0, u1=u1: np.maximum(pare(b, z, u0, u1, 120, 170), 40 - np.abs(a))), verre, .9) for u0, u1 in ((-32, 18), (-84, -40))]
    for g in (1, -1):
        c = (g * 45, 124, 92); r = np.array((g * .08 + regard[0], .84, .34 + regard[1])); r = r / np.linalg.norm(r); p = tuple(np.array(c) + r * 15); t = math.radians(paupiere)
        l += [(bille(c, 25), "#FFFEF8", .95), (bille(p, 13), ["#2A1620", ("#FFFFFF", lambda a, b, z, p=p: seuil(-np.hypot(a - p[0] + 4, z - p[2] - 6), -4, 1.5))], .9)]
        l += [(limiter(bille(c, 28.5), lambda a, b, z, g=g, c=c, t=t: (c[2] + haute - z) * math.cos(t) - (a * g - c[0] * g) * math.sin(t)), IVOIRE, .6)]
    l += [(tuyau([(-54, 124, 42), (-30, 137, 50), (0, 141, 54), (30, 137, 50), (54, 124, 42)], 8.5), ["#C7873C", ("#F3D08C", lambda a, b, z: seuil(z, 55, 5) * .6)], .3)] + [roue((g * 70, v * 86, 37)) for g, v in roues]
    return l + [(coupe(coulures(cabine, 178, ((62, 11, 30), (22, 10, 22), (-10, 11, 62), (-52, 12, 26), (-84, 12, 56), (-128, 12, 34), (170, 12, 50), (128, 12, 26), (92, 10, 18), (200, 9, 24)))), COULIS, 1.)]


def nuage(s, x, y, l, graine=1, c="#FFFDF4"):
    """Un petit nuage de vapeur, joufflu comme de la chantilly."""
    R = l / 2; B = [bille((x + R * u, y + R * v, 0), R * k) for u, v, k in ((0, 0, .50), (-.52, -.12, .38), (.54, -.08, .42), (.12, .44, .40), (-.32, .30, .36), (.46, .32, .30))]
    return sculpter(s, [(face(fondre(R * .16, *B)), [c, ("#E3C6A0", None)], .2)], (x - l * .6, x + l * .6, y - l * .4, y + l * .55), .2, 2, graine, .03)


def panne_cotta():
    """Une petite auto de vacances démoulée au bord de la route : elle fume, elle fuit, elle boude."""
    s = Scene(900, 840); s.oy -= 40; P = auto(regard=(.26, 0)); s.pose(flaque(150, COULIS, 58), -66, -30, 0)
    P += [(tourne(limiter(bloc((0, 86, 116), (48, 42, 5), 5), lambda a, b, z: np.hypot(np.maximum(np.abs(a) - 26, 0), np.maximum(b - 104, 0)) - 24), 62, 0, (0, 46, 116)), IVOIRE, .5), (bloc((0, 88, 106), (43, 32, 10), 9), "#42121C", .2)] + [(bille(c, r), COULIS, 1.) for c, r in (((-16, 96, 112), 17), ((14, 90, 114), 19), ((0, 108, 108), 15), ((28, 104, 108), 11), ((-32, 84, 110), 12))]
    P += [(bloc((4, -36, 218), (42, 32, 19), 7), [CUIR, ("#F0D9A8", lambda a, b, z: seuil(-np.abs(np.abs(a - 4) - 22), -5, 2)), ("#6E3A18", lambda a, b, z: seuil(-np.abs(z - 222), -1.6, 1.5))], .35), (tuyau([(-10, -2, 226), (-8, 6, 234), (16, 6, 234), (18, -2, 226)], 3.5), "#5C2E14", .3)]
    sculpter(s, orienter(P, 14), (-220, 220, -130, 330), graine=4); return nuage(nuage(nuage(s, -96, 160, 44, 2), -122, 192, 64, 3), -104, 240, 92, 4)


def panne_cotta_2():
    """Une roue à terre, et quelqu'un a déjà croqué dedans : cric, crac, croc."""
    s = Scene(900, 840); s.oy -= 40; P = pencher(auto(((1, 1), (1, -1), (-1, -1)), (-.26, .04)), 5, 1, (70, 0, 0))
    P += [(rondin((-60, 90, 9 + 18 * i), 26 - i * 2, 9, 4, 2, 14, 3), "#C98A3C" if i % 2 else "#E6B566", .15) for i in range(3)] + [(bille((0, -34, 214), 23), "#C4122C", 1.), (tuyau([(0, -34, 234), (4, -36, 252), (14, -40, 266)], 3), "#5E7A34", .3)]
    P += pencher([roue((-104, 8, 40), 42, True)], -16, 1, (-104, 8, 0)); return sculpter(s, orienter(P, 76), (-240, 240, -130, 330), graine=5)


def panne_cotta_3():
    """On l'a commencée : une cuillère plantée dans le toit, et l'auto qui louche dessus."""
    s = Scene(900, 840); s.oy -= 40; P = refaire(auto(regard=(.02, .34), paupiere=-16, haute=20, cuillere=True), lambda f: lambda a, b, z: f(a + .10 * (z - 40) * (z > 40), b, z))
    P += [(tourne(bille((-36, -70, 186), (27, 36, 9)), -34, 0, (-36, -70, 186)), "#DDE3EA", 1.), (boudin((-40, -92, 202), (-54, -128, 258), 6, 10), ["#DDE3EA", (COULIS, lambda a, b, z: seuil(-z, -214, 12) * .8)], 1.)]
    return sculpter(s, orienter(P, 14), (-240, 240, -130, 340), graine=6)


def lacet(a0, a1, z0, creux=None, h=14, b0=18):
    """Une lanière de réglisse striée, tendue de a0 à a1 ; creux : (où, combien) elle est enfoncée."""
    def f(a, b, z): g = np.exp(-((a - creux[0]) / 34) ** 2) if creux else 0; e = creux[1] if creux else 0; return bloc(((a0 + a1) / 2, b0, z0), ((a1 - a0) / 2, 7, h), 5)(a, b + e * g, z + e * .45 * g) * .85 - 1.2 * np.cos((z - z0 + e * .45 * g) * .9)
    return f


def rond_de_reglisse(c, R, h, tours=4.2):
    """Un rouleau de réglisse vu de face."""
    def f(a, b, z): u, v = a - c[0], z - c[2]; r = np.hypot(u, v); t = (np.arctan2(v, -u) / 6.2832 + .75) % 1; p = R / tours; return (np.hypot(np.maximum(r - R + p * .5 * t + 4, 0), np.maximum(np.abs(b - c[1]) - h + 4, 0)) - 4) * .85 - 1.3 * np.cos(2 * math.pi * (r / p + t))
    return loin(f, c, math.hypot(R, h) + 4)


def bonbon(c, d, couleurs, r=4):
    """Un bonbon anglais : une tranche noire entre deux couleurs."""
    return (bloc(c, (d, d, d * .95), r), [couleurs[0], (couleurs[1], lambda a, b, z: seuil(z, c[2] + d * .34, 1.5)), ("#2B2024", lambda a, b, z: seuil(-np.abs(z - c[2]), -d * .34, 1.5))], .25)


def poteau(a, k, couleur, t=0): return pencher([(bosseler(rondin((a, 0, 52), 13, 54, 4), 1.6, (7, 7, 60), k), [BOIS, ("#7A5028", lambda x, y, z: seuil(bruit(x, y, z, (5, 5, 60), 3), .7, .5) * .7), ("#EBC95C", lambda x, y, z: seuil(z, 104, 2))], .1), bonbon((a, 0, 118), 14, (couleur, "#FFF3DC"))], t, 1, (a, 0, 0))


def reglissiere():
    """Une glissière en lanières de réglisse, cabossée au milieu, vissée sur des bâtons de réglisse ; au bout, elle s'enroule."""
    s = Scene(900, 700); P = poteau(-96, 0, "#F28AA8") + poteau(12, 1, "#F6C233") + poteau(118, 2, "#F07F3A")
    P += [(lacet(-150, 150, 84, (52, 24)), REGLISSE, .95), (lacet(-128, 150, 46, (52, 18)), REGLISSE, .95), (rond_de_reglisse((-150, 18, 50), 48, 13), REGLISSE, .9), (bille((-150, 30, 50), (13, 9, 13)), "#F2A62B", 1.)] + [(bille((a, 27, z), 4.5), "#F6D48A", 1.) for a in (-96, 118) for z in (84, 46)]
    return sculpter(s, orienter(P, 10), (-240, 240, -140, 220), graine=3)


def reglissiere_2():
    """Le rouleau n'est pas fini : un poteau a lâché, la lanière traîne."""
    s = Scene(900, 700); P = poteau(-104, 2, "#8CC3D8") + poteau(-10, 0, "#F28AA8", -20)
    def bande(a, b, z): h = 78 - 62 * seuil(a, 20, 130) - 30 * seuil(-a, 118, 60); return (np.hypot(np.maximum(np.abs(z - h) - 10, 0), np.maximum(np.abs(b - 18) - 4, 0)) - 4) * .7
    P += [(limiter(bande, lambda a, b, z: np.abs(a + 24) - 136), REGLISSE, .95), (rond_de_reglisse((106, 18, 72), 70, 17, 5.2), REGLISSE, .9), (bille((106, 34, 72), (16, 10, 16)), "#E8455E", 1.), (bille((-104, 27, 78), 4.5), "#F6D48A", 1.)]
    return sculpter(s, orienter(P, 10), (-240, 240, -140, 220), graine=5)


# ------------------------------------------------------------------------------------------------ L'ambiance
def oeuf(c, R, k=0): return (loin(fondre(R * .7, bille(c, R), bille((c[0], c[1], c[2] + R * .62), R * .66)), c, R * 1.5), ["#FFF3DC", ("#D9A873", None), ("#A8683A", lambda x, y, z: seuil(bruit(x, y, z, 4.2, k), 1.35, .2) * .8)], .5)


def nid(contenu, graine=4):
    """Un trou dans la route, capitonné de paille : des plaques de bitume au sésame soulevées tout autour."""
    s = Scene(560, 460); s.oy -= 40; r = random.Random(graine); P = []
    for i in range(10):
        t = 36 * i + r.uniform(-7, 7); R = 126 * r.uniform(.95, 1.05); c = (R * math.cos(math.radians(t)), R * math.sin(math.radians(t)), 12)
        P.append((loin(tourne(tourne(bosseler(bloc(c, (30, 38 * r.uniform(.85, 1.1), 15), 5), 2.2, 16, i), r.uniform(8, 24), 1, c), -t, 2, c), c, 66), [BITUME, ("#D9CBAE", lambda x, y, z, i=i: seuil(bruit(x, y, z, 3.4, i), 1.45, .25)), ("#2E2A30", lambda x, y, z, i=i: seuil(bruit(x, y, z, 5, i + 3), 1.2, .5) * .6)], .15))
    brins = lambda x, y, z: bruit(np.arctan2(y, x) * 80, np.hypot(x, y), z, (34, 3.4, 3.4), 2); P += [(lambda x, y, z: (np.hypot(np.hypot(x, y) - 78, (z - 14) * 1.15) - 25 - 2.4 * brins(x, y, z)) * .7, [PAILLE, ("#8E5A1E", lambda x, y, z: seuil(-brins(x, y, z), .35, .7) * .75), ("#FFE08A", lambda x, y, z: seuil(brins(x, y, z), .8, .6) * .6)], .1), (bloc((0, 0, 4), (70, 70, 10), 8), ["#B57C2A", ("#5E3A14", lambda x, y, z: seuil(bruit(x, y, z, (30, 4, 4)), .2, .6))], .1)]
    sculpter(s, P + contenu, (-190, 190, -110, 150), graine=graine)
    for i in range(20):
        t = r.uniform(0, 6.28); R = r.uniform(66, 104); x, y = R * math.cos(t), R * math.sin(t); d = r.uniform(18, 34); g = t + 1.57 + r.uniform(-.5, .5); u, v = d * math.cos(g), d * math.sin(g); h = 30 + r.uniform(-4, 10); c = r.choice(("#F2C75C", "#C98F2E", "#FFDD86"))
        if math.sin(t) + math.cos(t) > -1: fil(s, [ici(x - u, y - v, h - 4), ici(x, y, h + 4), ici(x + u, y + v, h - 6)], c, 5)
    return s


def plume(haut, angle):
    """Une petite plume blanche, bien frisée."""
    p = teinter(prendre("i:plume", c1="#FFF8EA", c2="#FFF8EA"), "#FFF6E4", .85); return prendre_tourne(taille(p, haut / p.height), angle)
def prendre_tourne(im, angle): im = im.rotate(angle, Image.BICUBIC, expand=True); return im.crop(im.getbbox())


def nid_de_poule():
    """Un nid-de-poule avec ses trois œufs."""
    return piquer(nid([oeuf((-22, -30, 44), 29, 1), oeuf((-16, 32, 42), 28, 2), oeuf((36, -6, 42), 30, 3)]), plume(74, -64), 96, 44, .4)


def nid_de_poule_2():
    """Celui-là était habité : le poussin met son casque, avec cette circulation."""
    J = ["#FFD84A", ("#E8962A", None)]; c = (4, 4, 58); f = np.array((.62, .62, .1)); g = np.array((.707, -.707, 0)); P = [(fondre(12, bille(c, 42), bille((c[0] - 8, c[1] - 8, 30), 44)), J, .3)]
    for k in (-1, 1): e = np.array(c) + f * 38 + g * 17 * k + (0, 0, 5); P += [(bille(tuple(e), 9), ["#24161A", ("#FFFFFF", lambda x, y, z, e=e: seuil(-np.sqrt((x - e[0] - 3) ** 2 + (y - e[1] - 6) ** 2 + (z - e[2] - 5) ** 2), -5, 1))], .8)]
    b = np.array(c) + f * 45 - (0, 0, 7); P += [(bille(tuple(b), (11, 11, 7)), "#F07F22", .5)]; coque = creuser(bille((c[0], c[1], c[2] + 5), 47), bille((c[0], c[1], c[2] + 5), 43)); P += [(limiter(coque, lambda x, y, z: (c[2] + 21 + 7 * np.abs((np.arctan2(y - c[1], x - c[0]) * 7 / 3.1416) % 2 - 1) - z) * .7), oeuf(c, 9, 5)[1], .5)]
    return nid(P + [oeuf((-54, 30, 40), 24, 2)], 9)


def triangle(R=9.5, mordu=None):
    """Le samoussa, de face (a, z) : une pâte gonflée, son pli, et un gros bord au paprika."""
    A = [(-96, 9), (96, 9), (0, 170)]; n = []; cotes = list(zip(A, A[1:] + A[:1]))
    for (x0, y0), (x1, y1) in cotes: L = math.hypot(x1 - x0, y1 - y0); n.append(((y1 - y0) / L, -(x1 - x0) / L, (x0 * (y1 - y0) - y0 * (x1 - x0)) / L))
    d2 = lambda a, z: functools.reduce(np.maximum, (a * u + z * v - w for u, v, w in n)); f = bosseler(lambda a, b, z: np.maximum(d2(a, z), np.abs(b) - 34 * np.sqrt(np.clip(-d2(a, z) / 50, 0, 1))) * .55, 1.8, 15, 3); k = lambda g: creuser(g, *mordu) if mordu else g
    c = [CROUTE, ("#C9762A", lambda a, b, z: seuil(bruit(a, b, z, 15, 2), .75, .5) * .7), ("#FFE3A0", lambda a, b, z: seuil(bruit(a, b, z, 19, 6), .6, .6) * .75), ("#B5662A", lambda a, b, z: seuil(d2(a, z), -13, 9) * .55)]
    return [(k(f), c, .45), (k(limiter(grossir(f, 3), lambda a, b, z: (z - 58 - .42 * a) * .92)), c, .45), (k(bosseler(unir(*[boudin((x0, 0, y0), (x1, 0, y1), R) for (x0, y0), (x1, y1) in cotes]), 1.4, 9, 4)), [PAPRIKA, ("#F07A44", lambda a, b, z: seuil(bruit(a, b, z, 9, 7), .6, .6) * .7), ("#9C2A18", None)], .5)], d2


def pique(g): return (boudin((g * 34, -14, 124), (g * 78, -78, 2), 5, 4), "#E6C283", .15)


def samoussa():
    """Un samoussa planté sur la route comme un triangle de détresse : un piment et un petit pois donnent l'alerte."""
    s = Scene(500, 420); P, _ = triangle(); P += [(tuyau([(2, 30, 130), (1, 36, 112), (0, 39, 92), (3, 38, 76)], 10.5), ["#D8261C", ("#FF8A5A", lambda a, b, z: seuil(-np.abs(a + 4), -2, 2) * .5)], 1.), (boudin((2, 28, 138), (7, 26, 151), 4.5, 3), "#5E8A34", .4), (bille((0, 35, 49), 12.5), "#8CC440", .9), pique(1), pique(-1)]
    return sculpter(s, orienter(pencher(P, 9, 0), 24), (-150, 170, -60, 190), graine=3)


def samoussa_2():
    """Quelqu'un avait vraiment très faim : il manque un coin, et les petits pois s'échappent."""
    s = Scene(520, 420); M = [bille((22, 0, 168), (34, 60, 30)), bille((-12, 0, 150), (26, 60, 22)), bille((40, 0, 138), (24, 60, 24))]; P, d2 = triangle(mordu=M)
    P += [(bosseler(limiter(lambda a, b, z: np.maximum(d2(a, z) + 13, np.abs(b) - 26 * np.sqrt(np.clip(-d2(a, z) / 52, 0, 1))) * .6, lambda a, b, z: (z - 128 - .1 * a) * .8), 3, 8, 2), ["#F6D06A", ("#D98A2E", lambda a, b, z: seuil(bruit(a, b, z, 7, 1), .4, .5) * .6)], .2)] + [(bille(c, 10), "#8CC440", .9) for c in ((-8, 8, 130), (14, 10, 124), (6, -4, 134), (28, 4, 118), (-22, 6, 120))] + [(bloc((2, 14, 118), (8, 8, 8), 2), "#EE7F2A", .4)]
    P = orienter(pencher(pencher(P, 9, 0), 6, 1), 24) + [(bille(c, 10), "#8CC440", .9) for c in ((86, 62, 10), (62, 88, 10), (104, 36, 10))] + [(bloc((88, 90, 8), (8, 8, 8), 2), "#EE7F2A", .4)]
    return sculpter(s, P + orienter([pique(1), pique(-1)], 24), (-150, 190, -80, 190), graine=4)


# ------------------------------------------------------------------------------------------------ Le village
def pompe(x, y, corps, jus, z=14):
    """Une vieille pompe : son cadran sans heure, son bocal d'extrait, son tuyau de cuivre."""
    t = [(x + 20 + 17 * math.sin(i / 9 * math.pi) + 3 * i / 9, y + 6 * i / 9, z + 62 - 44 * math.sin(i / 9 * math.pi) ** .8 - 8 * i / 9) for i in range(10)]
    return [(bloc((x, y, z + 34), (22, 17, 34), 9), [corps, ("#FFF6E0", lambda a, b, c: seuil(-np.hypot(a - x, c - z - 44), -12, 1.5) * (b > y + 10)), ("#3A2433", lambda a, b, c: seuil(-np.abs((a - x) * .8 - (c - z - 42) * .6), -1.4, 1) * (np.hypot(a - x - 3, c - z - 47) < 7) * (b > y + 10))], .85), (rondin((x, y, z + 72), 18, 4.5, 2), LAITON, .9),
            (rondin((x, y, z + 99), 15, 24, 5), [jus, ("#FFF3D6", lambda a, b, c: seuil(c, z + 113, 2) * .85), ("#FFFFFF", lambda a, b, c: seuil(-np.abs((a - b) - (x - y) + 9), -2.5, 2) * .55)], 1.), (rondin((x, y, z + 125), 18, 4.5, 2), LAITON, .9), (bille((x, y, z + 141), 13), "#FFF1CC", .9), (tuyau(t, 3.4), ["#D07A3E", ("#7A3A1C", None)], .9), (boudin(t[-1], (t[-1][0] - 4, y + 16, z + 60), 4.5), LAITON, .9)]


def pendre(s, x, y, n=11, d=30, graine=1):
    """Une grappe de piments secs, pendue par la queue en (x, y)."""
    r = random.Random(graine); fil(s, [(x, y + 6), (x, y - n * 5)], "#D9B06A", 4)
    for i in range(n): c = r.choice(("#D8261C", "#B51E1A", "#E24A22")); a = r.uniform(18, 52) * (1 if i % 2 else -1); piquer(s, prendre("i:piment", haut=d * r.uniform(.9, 1.1), c1=c, c2="#7A8F3A", angle=a), x + (7 if i % 2 else -7), y - 8 - i * 6.5, .35, 3)
    return s


def station_essences():
    """Une vieille station passée aux essences : un flacon géant en guise d'enseigne, de l'ambre et du rubis dans les pompes."""
    s = Scene(1200, 1200); s.oy -= 160; K = 1.25; mur = ["#FFF2D8", ("#D6A46A", None), (PAPRIKA, lambda x, y, z: seuil(-z, -56, 1.5)), (SAFRAN, lambda x, y, z: seuil(-np.abs(z - 60), -3, 1.5))]; raie = lambda u: ((u + 210) / 28) % 2 < 1; creme = "#FFF4DC"
    P = [(bosseler(bloc((-10, 14, 7), (148, 136, 7), 6), .6, 20), ["#EBD3B2", ("#8E6E62", None)], .1), (bosseler(bloc((-36, -38, 120), (104, 78, 108), 16), .7, 40), mur, .5)]
    P += [(bloc((-84, 40, 80), (28, 4, 66), 4), "#2F8F8A", .6), (bloc((-84, 43, 102), (18, 3, 32), 8), ["#FFE3A0", ("#FFF8DC", lambda x, y, z: seuil(-np.abs(z - 106 + .6 * (x + 84)), -6, 4))], -1), (bille((-63, 46, 72), 4), LAITON, .9)]
    fioles = [(-30, "#D8761F", 34), (-13, "#A5122E", 26), (4, "#7E9A34", 38), (21, "#F2B134", 28), (38, "#7A3B8F", 32)]; vitrine = ["#FFE9B4"] + [(c, lambda x, y, z, u=u, h=h: seuil(-np.maximum(np.abs(x - u) - 6.5 + 4 * (z > 80 + h * .66), np.maximum(78 - z, z - 80 - h)), 0, 1.5) * .9) for u, c, h in fioles] + [("#8A4E1E", lambda x, y, z: seuil(-np.abs(z - 77), -1.6, 1))]
    P += [(creuser(bloc((4, 40, 106), (53, 5, 42), 6), bloc((4, 46, 106), (45, 6, 34), 4)), PAPRIKA, .6), (bloc((4, 41, 106), (46, 3, 35), 3), vitrine, -1), (creuser(rondin((68, -44, 128), 33, 5, 3, 0), rondin((74, -44, 128), 25, 6, 2, 0)), PAPRIKA, .6), (rondin((68, -44, 128), 26, 3, 1, 0), ["#FFE9B4", (PAPRIKA, lambda x, y, z: seuil(-np.minimum(np.abs(y + 44), np.abs(z - 128)), -2, 1))], -1)]
    P += [(bosseler(rondin((x, y, 118), 11, 112, 3), 1.6, (7, 7, 60), i), [CANNELLE, (ROUILLE, lambda x, y, z: seuil(bruit(x, y, z, (6, 6, 70), 4), .5, .5) * .7), (BEIGE, lambda x, y, z: seuil(bruit(x, y, z, (12, 12, 18), 6), .7, .2))], .15) for i, (x, y) in enumerate(((-140, 122), (106, -96)))]
    P += [(lambda x, y, z: bloc((-16, 8, 246), (134, 126, 13), 11)(x, y, z - 9 * np.clip(1 - ((x + 16) / 134) ** 2, 0, 1) * np.clip(1 - ((y - 8) / 126) ** 2, 0, 1)) * .9, [SAFRAN, (creme, lambda x, y, z: raie(x) * 1.), ("#C9862A", None)], .12)]
    P += [(lambda x, y, z: np.maximum(np.maximum(np.abs(y - 131) - 3, np.abs(x + 16) - 129), np.maximum(z - 240, 212 + 13 * (1 - np.abs(np.sin((x + 210) / 28 * math.pi))) - z)) * .7, [SAFRAN, (creme, lambda x, y, z: raie(x) * 1.)], .1), (lambda x, y, z: np.maximum(np.maximum(np.abs(x - 115) - 3, np.abs(y - 8) - 121), np.maximum(z - 240, 212 + 13 * (1 - np.abs(np.sin((y + 210) / 28 * math.pi))) - z)) * .7, [SAFRAN, (creme, lambda x, y, z: raie(y) * 1.)], .1)]
    c = (-30, -8); P += [(fondre(20, bille((*c, 344), (72, 72, 66)), rondin((*c, 416), 22, 26, 4)), ["#D3EAE0", ("#E8801F", lambda x, y, z: seuil(-z, -366, 2)), ("#FFC765", lambda x, y, z: seuil(-np.abs(z - 366), -2.6, 1.5)), ("#B4501A", lambda x, y, z: seuil(-z, -310, 40) * .6)], 1.), (rondin((*c, 446), 28, 6, 4), "#DDEFE8", 1.), (rondin((*c, 466), 18, 19, 5, haut=24), ["#C99A62", ("#8A5E34", lambda x, y, z: seuil(bruit(x, y, z, 5), 1., .3) * .7)], .1), (anneau((*c, 283), 48, 7), LAITON, .9), (bloc((*c, 270), (52, 52, 8), 5), "#8A3F1E", .3)]
    P += pompe(-66, 112, PAPRIKA, "#E8801F") + pompe(48, 112, "#2F8F8A", "#B5122E"); sculpter(s, grandir(P, K), (-330, 330, -160, 620), graine=6)
    x, y = ici(c[0] + 51, c[1] + 51, 340); piquer(s, taille(anis(110, 12), .84), x * K, y * K, .4, 5)
    for (x, y, z), g in (((-146, 128, 216), 2), ((112, -110, 216), 5)): x, y = ici(x, y, z); pendre(s, x * K, y * K, 10, 32, g)
    return s


def borne_fontaine():
    """Une borne de nationale, bonnet rouge et bec de cuivre : la seule qui donne à boire sans regarder la plaque."""
    s = Scene(800, 740); s.oy -= 40; W = 66
    def pierre(a, b, z): d = np.hypot(a, np.maximum(z - 170, 0)) - W + 12; e = np.abs(b) - 38 + 12; return np.maximum(np.hypot(np.maximum(d, 0), np.maximum(e, 0)) + np.minimum(np.maximum(d, e), 0) - 12, -z)
    mousse = lambda k, h: ("#8FA94A", lambda a, b, z: seuil(bruit(a, b, z, 16, k) - z / h, .2, .5) * .8); P = [(bosseler(pierre, 1.4, 22), PIERRE + [mousse(3, 34)], .2), (limiter(grossir(pierre, 5), lambda a, b, z: (150 + .0016 * a * a - z) * .9), [PAPRIKA, ("#8E2415", None)], .7)]
    P += [(rondin((0, 40, 122), 19, 6, 3, 1), LAITON, .9), (tuyau([(0, 40, 122), (0, 66, 124), (0, 78, 116), (0, 80, 104)], 9), LAITON, .9), (boudin((0, 80, 100), (0, 84, 34), 5.5, 7), "#D8F4F7", 1.), (bille((0, 47, 122), 9), "#C9862A", .9)]
    P += [(bosseler(creuser(rondin((0, 88, 24), 78, 24, 9), rondin((0, 88, 46), 62, 24, 6)), 1.8, 18), ["#D8C3AC", ("#8C6E5E", None), ("#F4E9DA", lambda a, b, z: seuil(bruit(a, b, z, 4, 2), 1.1, .4) * .7), mousse(5, 30)], .2), (rondin((0, 88, 20), 66, 16, 2), [EAU, ("#CFF2F4", lambda a, b, z: seuil(np.cos(np.hypot(a, b - 84) * .42), .72, .3) * seuil(-np.hypot(a, b - 84), -44, 20)), ("#2C7E92", lambda a, b, z: seuil(np.hypot(a, b - 88), 58, 8) * .7)], 1.)]
    sculpter(s, orienter(P, 28, (-16, -30, 0)), (-220, 220, -110, 260), graine=2); C, D = math.cos(math.radians(28)), math.sin(math.radians(28))
    for u, v, d, t in ((-26, 122, 40, 0), (34, 96, 34, 20)): piquer(s, taille(anis(80, t), d / 80 * .62, d / 80), *ici(u * C + v * D - 16, v * C - u * D - 30, 38), .3, 3)
    return s


# ------------------------------------------------------------------------------------------------ Les récoltes
def sesame():
    """Une cosse de sésame à double battant : on a dit la formule, elle s'entrouvre sur son trésor."""
    s = Scene(620, 700); feuilles(s, (-20, 4, 140, 58), (22, 2, 136, -56), (-12, -2, 96, 84), (14, -4, 92, -82), c="#6FA23C"); V = ["#86BA42", ("#3E6E2A", None)]
    cosse = fondre(12, *[bille((i * 20, j * 15, 122), (39, 33, 84)) for i in (1, -1) for j in (1, -1)]); arche = lambda a, b, z, e=0: np.maximum(np.hypot(a, np.maximum(z - 122, 0)) - 34 + e, 66 + e - z)
    P = [(creuser(bosseler(cosse, .8, 14), lambda a, b, z: np.maximum(arche(a, b, z), 2 - b)), V + [("#B5D868", lambda a, b, z: seuil(-np.minimum(np.abs(a), np.abs(b)), -3, 3) * .5)], .5), (lambda a, b, z: np.maximum(arche(a, b, z, 1), np.abs(b - 4) - 3), ["#FFD257", ("#FFF6C8", lambda a, b, z: seuil(-np.hypot(a, z - 116), -16, 22))], -1), (tuyau([(0, 0, 0), (4, 0, 24), (0, 0, 60)], 10), V, .4)]
    P += [(limiter(lambda a, b, z: np.abs(np.maximum(np.hypot(a, np.maximum(z - 122, 0)) - 36, 64 - z)) - 4.5, lambda a, b, z: np.abs(b - 42) - 6), "#7A4522", .2)]
    for g in (1, -1): P += pencher([(lambda a, b, z, g=g: np.maximum(np.maximum(arche(a, b, z, 1), np.abs(b - 45) - 3.5), 1 - a * g), ["#D9954E", ("#7A4522", lambda a, b, z: seuil(np.abs((a / 11) % 1 - .5), .43, .05)), ("#4A3A34", lambda a, b, z: seuil(-np.minimum(np.abs(z - 84), np.abs(z - 130)), -3.4, 1.5))], .3), (bille((g * 7, 52, 106), 5.5), "#FFC93A", 1.)], -g * 118, 2, (g * 35, 45, 0))
    r = random.Random(3); P += [(bille((a, b, z), (8, 7, 6)), "#FFF1CC" if r.random() < .78 else "#4A3530", .8) for a, b, z in ((-20, 26, 74), (-2, 30, 76), (17, 27, 74), (-10, 36, 72), (9, 38, 72), (0, 22, 88), (-14, 18, 86), (14, 18, 87), (0, 24, 100), (2, 50, 62), (-9, 56, 38), (6, 62, 22), (-22, 66, 7), (-4, 72, 7), (14, 68, 7), (30, 62, 7), (4, 86, 6), (-38, 60, 6))]
    for x, y, h, t in ((-42, 6, 232, -1), (38, 0, 246, 1), (0, 10, 222, -1)): P += [(tuyau([(0, 0, 196), (x * .6, y, h - 6), (x, y, h), (x + t * 9, y + 3, h - 8)], 4), V, .3), (creuser(fondre(5, rondin((x + t * 11, y + 4, h - 26), 18, 15, 5, haut=8), rondin((x + t * 11, y + 4, h - 39), 23, 3, 2, 2, 5, 5)), rondin((x + t * 11, y + 4, h - 40), 13, 14, 2)), ["#FFFFFF", ("#EBC0C8", None)], .4)]
    return sculpter(s, orienter(P, 38), (-170, 170, -60, 290), graine=4)


def badianier():
    """Une canadienne plantée sous un badianier : ses étoiles servent de veilleuses."""
    s = Scene(640, 700); s.oy -= 60; T, E = "#2FA39B", 86; sculpter(s, [(bosseler(tuyau([(-22, -40, 0), (-16, -36, 50), (-14, -36, 110)], 13), 1.6, (8, 8, 40)), ["#8A4E2A", ("#4A2618", None)], .15)], (-60, 60, -30, 140), graine=2)
    houppier(s, [(4, 206, 58), (-62, 172, 58), (68, 168, 58), (0, 150, 68), (-90, 110, 52), (92, 106, 52), (-34, 96, 48), (40, 96, 48)], 76, 6, ("#2F7A4A", "#3F8F50", "#256640"), (13, 8, 3))
    for x, y, d, a, l in ((-62, 170, 96, 8, 1), (80, 140, 78, 30, 0), (18, 210, 88, 0, 1), (4, 128, 72, 20, 0), (-104, 98, 64, 14, 0)): s.pose(lueur(150, "#FFE9A0", .95), x, y, 0, "centre") if l else None; piquer(s, taille(anis(110, a, *(("#F7B24A", "#FFFBD8") if l else ("#A3552A", "#FFB02C"))), d / 110), x, y, .45, 5)
    prisme = lambda a, b, z, e=0: np.maximum(np.maximum(np.abs(a) * .84 + (z - E) * .54 + e, np.abs(b) - 56 + e), -z)
    P = [(creuser(prisme, lambda a, b, z: np.maximum(np.abs(a) * .84 + (z - E) * .54 + 6, 14 - b)), [T, ("#1B6A6E", None), ("#FFF1CC", lambda a, b, z: seuil(np.abs(b), 48, 2)), ("#8FE0D2", lambda a, b, z: seuil(z, E - 9, 3))], .25), (lambda a, b, z: np.maximum(np.maximum(np.abs(a) * .84 + (z - E) * .54 + 7, np.abs(b - 14) - 2), -z), ["#FFC94F", ("#FFF3B0", lambda a, b, z: seuil(-np.hypot(a, z - 20), -18, 20))], -1)]
    P += [(lambda a, b, z, g=g: np.maximum(np.maximum(np.maximum(np.abs(a) * .84 + (z - E) * .54 + 5, np.abs(b - 58) - 3), 13 + (E - z) * .30 - a * g), -z) * .8, ["#8FE0D2", ("#2A8580", None)], .2) for g in (1, -1)] + [(tuyau([(0, 60, E - 2), (0, 60, 0)], 3.4), "#D9A565", .2)] + [(tuyau([(g * 50, 54, 3), (g * 66, 66, 0)], 1.6), "#FFF1CC", .1) for g in (1, -1)]
    sculpter(s, orienter(P, 34, (10, 18, 0)), (-150, 170, -90, 130), graine=5); s.oy += 44; return s


def cannelier():
    """Un cannelier de grand chemin : le masque, le chapeau à plume, et trois bâtons déjà détroussés."""
    s = Scene(620, 700); N = "#2A1D28"; tour = lambda a, b: np.hypot(a, b)
    P = [(rouleau((0, 0, 66), 54, 66, 2.6, 1, 4), ecorce(4, 200), .2), (lambda a, b, z: np.maximum(np.abs(tour(a, b) - 50) - 6, np.abs(z - 86) - 17 + 6 * (np.abs(a) < 7) * (b > 0)) * .8, N, .35), (bille((-66, -4, 92), (17, 6, 8)), N, .3), (bille((-64, -2, 74), (14, 5, 8)), N, .3), (tuyau([(-10, 57, 52), (2, 59, 47), (14, 55, 52)], 2.8), "#5A2412", .1)]
    for g in (1, -1): P += [(bille((g * 19, 50, 87), (13, 9, 11)), "#FFFDF4", .9), (bille((g * 19 + 5, 58, 87), (6, 4, 7)), "#24161A", .9)]
    P += [(rouleau((a, b, h), R, h, 1.8, 1, 20 + i), ecorce(20 + i, 2 * h), .2) for i, (a, b, h, R) in enumerate(((74, -14, 44, 14), (90, 12, 34, 14), (64, 22, 26, 13)))]
    sculpter(s, orienter(P, 45), (-120, 150, -60, 190), graine=3); fil(s, [(50, 14), (66, 6), (92, 8), (108, 18)], SAFRAN, 8)
    f = laurier(120, "#7DB93C", "#E4F2A0"); f = f.rotate(-38, Image.BICUBIC, expand=True); piquer(s, f, 62, 206, .3); f = laurier(96, "#8FCB48", "#E4F2A0").rotate(-66, Image.BICUBIC, expand=True); piquer(s, f, 78, 170, .3)
    return s.pose(prendre("h:chapeau-avant", large=186, c1="#54304A", c2=SAFRAN, angle=5), -2, 98, .45)


@functools.lru_cache(None)
def enjoliveur(d, k=0):
    """Un enjoliveur de tôle, cannelé comme un moule à tarte, vu de face ; le cœur émaillé d'une marguerite."""
    R = d / 2; s = Scene(int(d * 1.7), int(d * 1.7)); s.oy = int(d * .85); r = lambda u, v: np.hypot(u, v); pl = lambda u, v: .5 - .5 * np.cos(18 * np.arctan2(v, u))
    def f(u, v, w): q = r(u, v); h = R * (.10 + .10 * np.exp(-((q / R - .74) / .10) ** 2) + .16 * np.exp(-(q / R / .30) ** 4) + .05 * pl(u, v) * seuil(q, R * .84, R * .1)); return np.maximum(np.maximum(w - h, -w - R * .06), q - R * (.93 + .07 * pl(u, v))) * .62
    c = ["#E3EAF1", ("#7E93AD", None), ("#C9622A", lambda x, y, z: seuil(bruit(x, y, z, 8, k), 1.05, .5) * .85), ("#F7B733", face(lambda u, v, w: seuil(-r(u, v), -R * .30, 1.5))), ("#5E708A", face(lambda u, v, w: seuil(-np.abs(r(u, v) - R * .34), -R * .03, 1.5) * .8)), ("#5E708A", face(lambda u, v, w: seuil(-np.hypot(r(u, v) - R * .52, R * .52 * ((np.arctan2(v, u) * 6 / 6.2832 + .25) % 1 - .5) * 1.05), -R * .055, 1.5) * .9))]
    return sculpter(s, [(face(f), c, 1.)], (-R - 8, R + 8, -R - 8, R + 8), 0, 2, 3 + k, .05, 200).rendu()


def enjoliveurs():
    """Au bord des nationales, les enjoliveurs perdus finissent par prendre racine : des marguerites en fer-blanc."""
    s = Scene(620, 700); V = ["#6FA23C", ("#35602A", None)]; F = ((-76, 142, 108, 8, 0), (74, 122, 92, -10, 2), (4, 206, 122, 0, 4)); feuilles(s, (-14, 0, 104, 62), (16, 0, 104, -58), (-8, 0, 84, 28), (10, 0, 84, -24), c="#6FA23C")
    sculpter(s, [(face(tuyau([(x * .12, 0, -i * 6), (x * .35, y * .35, -i * 6), (x * .8, y * .72, -i * 6), (x, y - 8, -i * 6)], 6)), V, .3) for i, (x, y, *_) in enumerate(F)], (-130, 130, -20, 230), graine=2)
    for x, y, d, a, k in F: piquer(s, taille(enjoliveur(120, k), d / 120 * .96, d / 120).rotate(a, Image.BICUBIC, expand=True), x, y, .45, 6)
    feuilles(s, (-10, -6, 78, 74), (12, -8, 76, -72), c="#86BA42"); return s.pose(taille(enjoliveur(120, 7), .42, .86).rotate(-6, Image.BICUBIC, expand=True), 64, -26, .4)


# ------------------------------------------------------------------------------------------------ Les communs, à ses couleurs
def jardiniere(rangs, graine=1, contenu=()):
    """Le carré de culture commun, remodelé : ses quatre planches, ses poteaux et sa terre ; rangs(s) : ce qui pousse, planté ensuite de l'arrière vers nous."""
    s = Scene(700, 760); s.oy -= 130; W, L = 82, 109; B = lambda k: ["#B8733A", ("#6E3A1C", None), ("#8A4E26", lambda x, y, z: seuil(bruit(x, y, z, (30, 30, 4), k), .5, .6) * .7), ("#5A2E18", lambda x, y, z: seuil(-np.abs(z - 22), -1.6, 1) * .8)]
    P = [(bosseler(bloc((g * W, 0, 21), (5, L, 21), 3), .8, (12, 12, 5), 3 + g), B(1), .12) for g in (1, -1)] + [(bosseler(bloc((0, g * L, 21), (W, 5, 21), 3), .8, (12, 12, 5), 6 + g), B(2), .12) for g in (1, -1)] + [(bosseler(bloc((g * W, h * L, 26), (11, 11, 26), 4), .8, 9, g + 2 * h), ["#CB8748", ("#7A4522", None), ("#E7B377", lambda x, y, z: seuil(z, 50, 2))], .15) for g in (1, -1) for h in (1, -1)]
    P += [(bosseler(bloc((0, 0, 14), (W, L, 18), 3), 4, 9, 4), ["#6B3B26", ("#3A1E18", None), ("#D8883A", lambda x, y, z: seuil(bruit(x, y, z, 5, 2), 1.3, .4) * .8)], .05)] + list(contenu)
    sculpter(s, P, (-150, 150, -120, 230), graine=graine); rangs(s) if rangs else None; s.oy += 98; return s


def cadre(s): m = prendre("culture"); return cadrer(s, m)


@functools.lru_cache(None)
def pied_de_piment(k):
    """Un petit pied de piment, bien rouge."""
    r = random.Random(k); s = Scene(260, 260); houppier(s, [(0, 62, 26), (-24, 44, 25), (25, 43, 25), (0, 34, 27)], 46, k, ("#4F9A3C", "#6BB04A", "#3E7F34"), (9, 6, 3))
    for x, y, a in ((-30, 34, 24), (28, 30, -20), (-6, 24, 6), (14, 60, -30), (-20, 66, 34)): piquer(s, prendre("i:piment", haut=r.uniform(38, 46), c1=r.choice(("#E0261C", "#E0261C", "#F0641E", "#F7B12C")), c2="#7DB03E", angle=a - 38), x, y, .4, 3)
    return s.rendu()


def culture():
    """Un carré de piments, plantés comme des feux rouges."""
    return cadre(jardiniere(lambda s: [s.pose(pied_de_piment(i), *(lambda p: (p[0], p[1] - 6))(ici(x, y, 32)), .3) for i, (x, y) in enumerate(((-40, -70), (40, -70), (-40, 2), (40, 2), (-40, 74), (40, 74)))]))


def culture_epices():
    """Les Champs-Épicés : curcuma, paprika, cumin, sumac, récoltés en cônes comme au marché."""
    C = lambda x, y, c, h, k: (loin(bosseler(rondin((x, y, 30 + h / 2), 37, h / 2, 5, haut=1), 1.4, 7, k), (x, y, 30 + h / 2), h * .75), [c, (("#%02X%02X%02X" % tuple(int(v * .66) for v in rvb(c))), None), ("#%02X%02X%02X" % tuple(int(v + (255 - v) * .45) for v in rvb(c)), lambda a, b, z: seuil(bruit(a, b, z, 3.2, k), 1.2, .4) * .7)], .04)
    return cadre(jardiniere(None, 2, [C(x, y, c, h, i) for i, (x, y, c, h) in enumerate(((-39, -70, "#F2B134", 104), (39, -70, "#C8382A", 100), (-39, 1, "#8E2F5A", 98), (39, 1, "#F2B134", 104), (-39, 72, "#D8662A", 100), (39, 72, "#7D9A3C", 96)))]))


@functools.lru_cache(None)
def crocus(k=0):
    """Un crocus à safran : sa coupe violette, ses trois brins d'or rouge."""
    s = Scene(260, 260); r = random.Random(k); V = ["#9A63D0", ("#5A2F8E", None), ("#D9B8F2", lambda x, y, z: seuil(z, 84, 40) * .5)]
    P = [(tuyau([(0, 0, 0), (0, 0, 40)], 4), ["#E9DDF0", ("#8FB06A", lambda x, y, z: seuil(-z, -20, 14))], .2)]
    for i in range(6): t = 60 * i + 12 * k; P += pencher(pencher([(bille((0, 0, 66), (6, 14, 30)), V, .35)], 24, 1, (0, 0, 38)), t, 2)
    P += [(tuyau([(0, 0, 60), (6 * math.cos(t), 6 * math.sin(t), 88), (15 * math.cos(t), 15 * math.sin(t), 104 - 4 * i)], 3), ["#E8401E", ("#FFB02C", lambda x, y, z: seuil(z, 100, 6))], .6) for i, t in enumerate((.4, 2.5, 4.6))]
    for a in (-46, -20, 18, 44): fil(s, [(a * .1, 0), (a * .5, 34), (a * 1.0, 52 - abs(a) * .2)], "#6FA23C", 4)
    return sculpter(s, P, (-60, 60, -20, 130), graine=k, ombre=.2).rendu()


def culture_safran():
    """Un carré de safran : le plus cher de la Nationale, au gramme comme au kilomètre."""
    return cadre(jardiniere(lambda s: [s.pose(crocus(i % 3), *(lambda p: (p[0], p[1] - 4))(ici(x, y, 32)), .3) for i, (y, x) in enumerate((y, x) for y in (-82, -28, 26, 80) for x in (-46, 0, 46))], 3))


def mur():
    """Le muret commun en pavés de pain d'épices, jointoyé au sucre et nappé de safran."""
    m = prendre("mur-pierres"); p = np.asarray(m).astype(np.float32); h, s, M = _tsv(p[..., :3]); H, W = M.shape; L = p[..., :3] @ LUM; y, x = np.mgrid[0:H, 0:W]; v = ndi.gaussian_filter((((h > 40) & (h < 170) & (s > .34))).astype(np.float32), 1.5).clip(0, 1)[..., None]
    a, b = (np.asarray(teinter(regler(m, 1, 1.15), c, .94)).astype(np.float32)[..., :3] for c in ("#C06A2E", "#D39440")); o = a * (1 - v) + b * v; d = ndi.distance_transform_edt(p[..., 3] > 200); bas = (y > H * (.94 - .47 * (x / W))) | (v[..., 0] > .4)
    j = ndi.binary_opening((L < 62) & (d > 9) & ~bas, iterations=1); j = ndi.binary_dilation(j, iterations=1); w = ndi.gaussian_filter(j.astype(np.float32), 1.0).clip(0, 1)[..., None]; r = _relief(j, 4)[..., None]; o = o * (1 - w) + _rampe(rvb("#FFF1DA"), np.clip(r[..., 0] * .98, 0, 2)) * w
    im = Image.fromarray(np.dstack([o, p[..., 3]]).clip(0, 255).astype(np.uint8), "RGBA"); n = np.asarray(napper(im, "#F7B62E", .085, .22, 6, "#7A3E1C", 18)).astype(np.float32); k = (_lisse(.055, .07, x / W) * (1 - _lisse(.905, .914, x / W)))[..., None]; o = np.asarray(im) * (1 - k) + n * k
    return cadrer(Image.fromarray(o.clip(0, 255).astype(np.uint8), "RGBA"), m)


def haie():
    """La haie commune, plantée de petits piments."""
    m = regler(changer(prendre("haie"), "vert", "#4F8A34"), 1.02, 1.05, 1.15); s = Scene(m.width + 80, m.height + 100); s.pose(m, 0, 0, 0); W, H = m.size; r = random.Random(4); d = ndi.distance_transform_edt(np.asarray(m)[..., 3] > 200); faits = []
    while len(faits) < 21:
        x, y = r.uniform(0, W), r.uniform(0, H)
        if d[int(y), int(x)] > 13 and all(math.hypot(x - a, y - b) > 29 for a, b in faits): faits.append((x, y))
    for x, y in sorted(faits, key=lambda p: p[1]): piquer(s, prendre("i:piment", haut=r.uniform(19, 24), c1=r.choice(("#E0261C", "#E0261C", "#F7A12C")), c2="#A9DB5C", angle=r.uniform(-60, 20)), x - W / 2, H - y, .4, 2)
    return cadrer(s, m)


def torche():
    """Une torche montée sur un moulin à poivre."""
    t = prendre("torche"); s = Scene(400, 600); B = lambda k: ["#8E4A26", ("#4A2014", None), ("#C98048", lambda x, y, z: seuil(bruit(x, y, z, (9, 9, 60), k), .8, .5) * .6)]; I = "#F6E9CC"
    P = [(rondin((0, 0, 9), 42, 9, 6), B(1), .4), (rondin((0, 0, 42), 37, 28, 8, haut=26), B(2), .4), (anneau((0, 0, 72), 25, 7), I, .5), (rondin((0, 0, 100), 27, 28, 10, haut=22), B(3), .4), (anneau((0, 0, 130), 22, 7), LAITON, .9), (bille((0, 0, 154), (27, 27, 24)), B(4), .45), (rondin((0, 0, 182), 11, 10, 4), LAITON, .9)]
    sculpter(s, P, (-70, 70, -30, 190), graine=3); b = tranche(t, y1=.46); return s.pose(b, 0, 158, .4)


# ------------------------------------------------------------------------------------------------ Les signes des secrets
def place():
    """Une place de parking toujours vide : son parcmètre compte en grains de safran, et quelque chose pousse dans la fissure."""
    s = Scene(800, 800); s.oy -= 130; fente = lambda x, y: np.abs(x - 10 - 9 * np.sin(y / 17) - 5 * np.sin(y / 7)) - 3.2 * np.clip(1 - np.abs(y - 26) / 74, 0, 1)
    sol = [BITUME, ("#D9CBAE", lambda x, y, z: seuil(bruit(x, y, z, 3.4, 2), 1.5, .25)), ("#2E2A30", lambda x, y, z: seuil(bruit(x, y, z, 7, 3), 1.1, .6) * .5), ("#FFFBF0", lambda x, y, z: seuil(-np.minimum(np.abs(np.abs(x) - 82), np.abs(y + 118)), -6.5, 2) * seuil(bruit(x, y, z, 6, 5), -1.3, .5)), ("#1E1A20", lambda x, y, z: seuil(-fente(x, y), 0, 1.5) * (np.abs(y - 26) < 74))]
    P = [(bosseler(bloc((0, 0, 8), (104, 140, 9), 5), 1.2, 14), sol, .1)]; V = ["#7DB03E", ("#35602A", None)]; X, Y = -80, -118
    P += [(tuyau([(X, Y, 10), (X, Y, 130)], 6.5), LAITON, .9), (rondin((X, Y, 20), 17, 6, 3), "#8A3F1E", .3)] + orienter([(limiter(fondre(14, bille((0, 0, 196), (34, 20, 34)), bloc((0, 0, 166), (32, 19, 30), 12)), lambda a, b, z: 134 - z), [PAPRIKA, ("#7E1F14", None)], .8), (bloc((0, 17, 180), (21, 5, 31), 8), "#FFF1CC", .5)], 45, (X, Y, 0))
    P += orienter([(rondin((0, 24, 194), 14, 11, 2, haut=15), ["#E9F4EE"], 1.), (lambda a, b, z: np.maximum(np.hypot(a, b - 24) - 3 - np.abs(z - 180) * .62, np.abs(z - 180) - 21) * .8, ["#E3F2EC", (SAFRAN, lambda a, b, z: seuil(-z, -174, 1) + seuil(-np.abs(z - 190), -5, 1))], 1.), (bloc((0, 24, 203), (17, 7, 3), 2), LAITON, .9), (bloc((0, 24, 157), (17, 7, 3), 2), LAITON, .9)][1:], 45, (X, Y, 0))
    def feuille(c, L, l, a, tons): C, D = math.cos(math.radians(a)), math.sin(math.radians(a)); return (face(lambda u, v, w: bille((L * .92, 0, 0), (L, l, 6))(u * C + v * D, v * C - u * D, w), c), [tons[0], (tons[1], face(lambda u, v, w: seuil(np.sin((v * C - u * D) / l * 5.2), 0, .3), c)), (tons[2], None)], .35)
    T = (SAFRAN, "#FFF4DC", "#B9781E"); c = (12, 26, 74); P += [(tuyau([(11, 26, 12), (7, 23, 40), (12, 26, 76)], 5.5), V, .4), feuille(c, 27, 17, 28, T), feuille(c, 27, 17, 152, T), feuille((12, 28, 76), 24, 13, 90, T), feuille((8, 25, 38), 14, 7, 20, ("#7DB03E", "#8FC24A", "#35602A")), feuille((8, 25, 34), 13, 7, 165, ("#7DB03E", "#8FC24A", "#35602A"))]
    sculpter(s, P, (-200, 200, -110, 290), graine=3); return s


def glaciere():
    """Sous la dernière table de pique-nique, une glacière bleue qui attend toujours sa famille."""
    s = Scene(900, 900); s.oy -= 130; B = lambda k: ["#C98A4A", ("#7A4522", None), ("#9A5E2E", lambda x, y, z: seuil(bruit(x, y, z, (6, 60, 6), k), .5, .6) * .7)]; P = []
    P += [(bosseler(bloc((x, -10, 132), (15, 118, 6), 3), .8, (6, 40, 6), i), B(i), .15) for i, x in enumerate((-33, 0, 33))] + [(bosseler(bloc((-92, -10, 72), (19, 118, 6), 3), .8, (6, 40, 6), 4), B(4), .15)]
    P += [(bloc((-28, y, 62), (72, 6, 6), 3), B(5), .1) for y in (-92, 66)] + [(boudin((g * 14, y, 126), (g * 52, y, 4), 7), B(6), .1) for g in (1, -1) for y in (-92, 66)] + [(boudin((-92, y, 66), (-92, y, 4), 6), B(6), .1) for y in (-92, 66)]
    c = (30, 112); P += [(bloc((*c, 36), (40, 56, 36), 9), ["#3E9CCB", ("#1F5F8E", None), ("#FFF6E4", lambda x, y, z: seuil(-np.abs(z - 34), -7, 1.5))], .7), (bloc((*c, 80), (43, 59, 11), 8), ["#FFF9EC", ("#C9B79C", None)], .7), (tuyau([(30, 60, 76), (30, 58, 106), (30, 84, 114), (30, 140, 114), (30, 166, 106), (30, 164, 76)], 5.5), PAPRIKA, .8)]
    P += [(rondin((-6, -20, 154), 17, 17, 4), ["#E9B93A", ("#FFF1CC", lambda x, y, z: seuil(-np.abs(z - 152), -8, 1))], 1.), (rondin((-6, -20, 175), 18, 5, 2), PAPRIKA, .6), (tourne(rondin((14, 40, 140), 26, 2.5, 2), 4, 0, (14, 40, 140)), "#FFFDF4", .8)]
    sculpter(s, P, (-250, 250, -150, 260), graine=5); return s


RECETTES = {
    "nationale-sept-epices-platanelle": platanelle, "nationale-sept-epices-platanelle~2": platanelle_2, "nationale-sept-epices-platanelle~3": platanelle_3,
    "nationale-sept-epices-panne-cotta": panne_cotta, "nationale-sept-epices-panne-cotta~2": panne_cotta_2, "nationale-sept-epices-panne-cotta~3": panne_cotta_3,
    "nationale-sept-epices-reglissiere": reglissiere, "nationale-sept-epices-reglissiere~2": reglissiere_2,
    "nationale-sept-epices-nid-de-poule": nid_de_poule, "nationale-sept-epices-nid-de-poule~2": nid_de_poule_2, "nationale-sept-epices-samoussa-de-detresse": samoussa, "nationale-sept-epices-samoussa-de-detresse~2": samoussa_2,
    "nationale-sept-epices-station-essences": station_essences, "nationale-sept-epices-borne-fontaine": borne_fontaine,
    "sesame-ouvre-toi": sesame, "badianier-du-campeur": badianier, "cannelier-de-grand-chemin": cannelier, "enjoliveurs-perdus": enjoliveurs,
    "nationale-sept-epices--culture": culture, "nationale-sept-epices--culture~2": culture_epices, "nationale-sept-epices--culture~3": culture_safran,
    "nationale-sept-epices--mur-pierres": mur, "nationale-sept-epices--haie": haie, "nationale-sept-epices--torche": torche,
    "secret-nationale-sept-epices-place": place, "secret-nationale-sept-epices-glaciere": glaciere,
}
