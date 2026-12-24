"""Les Prés-Salés : tout ce qui tient debout est en sel, tout le reste est tricoté ; blanc cassé, sauge, rouge brique."""
from composer import *
from composer import _grain, _rampe, _relief, _tsv
from scipy.spatial import cKDTree
from atlas import appui

SEL, LAINE, BRIQUE, SAUGE, NUIT, CHAUX, LAITON, BOIS, NOIR, MER = "#F3F6F5", "#F4EFE2", "#B5523B", "#8FAE8B", "#3E5560", "#E9EAE4", "#E0A94A", "#B3A48E", "#37302F", "#6C9BB0"


# ---------------------------------------------------------------------------------------------------------------------
# Le sculpteur : des volumes décrits par leur distance (x va vers la droite et l'avant, y vers la gauche et l'avant, z monte)
# ---------------------------------------------------------------------------------------------------------------------
DROITE, HAUT, OEIL, LAMPE = (np.array(v, np.float32) for v in ((.7071, -.7071, 0), (-.3536, -.3536, .8660), (.6124, .6124, .5), (-.20, .60, .775)))
REFLET = (LAMPE + OEIL) / np.linalg.norm(LAMPE + OEIL); _BRUIT = ndi.gaussian_filter(np.random.default_rng(7).standard_normal((40, 40, 40)), 1, mode="wrap"); _BRUIT = (_BRUIT / _BRUIT.std()).astype(np.float32); _ALEA = np.random.default_rng(3).uniform(-1, 1, 4999).astype(np.float32)
def ecran(x, y, z): return (x - y) * .7071, z * .866 - (x + y) * .3536
def pt(u, v, s=0): return (u / .7071 + s) / 2, (s - u / .7071) / 2, (v + s * .3536) / .866   # le point qu'on voit en (u, v) sur l'image ; s : plus il est grand, plus il est devant
def alea(*i): return _ALEA[sum(np.floor(k).astype(int) * p for k, p in zip(i, (1, 57, 1531))) % 4999]
def bruit(x, y, z, p=20, k=0): p = p if isinstance(p, tuple) else (p,) * 3; return ndi.map_coordinates(_BRUIT, [x / p[0] + 7.3 * k, y / p[1] + k, z / p[2] + 3.1 * k], order=1, mode="grid-wrap")
def seuil(v, a=0, d=.25): return np.clip((v - a) / d + .5, 0, 1)
def bloc(c, d, r=6):
    def f(x, y, z): q = [np.abs(v - o) - e + r for v, o, e in zip((x, y, z), c, d)]; return np.sqrt(sum(np.maximum(v, 0) ** 2 for v in q)) + np.minimum(np.maximum(np.maximum(q[0], q[1]), q[2]), 0) - r
    return f
def bille(c, d):
    d = d if isinstance(d, tuple) else (d,) * 3
    def f(x, y, z): q = [(v - o) / e for v, o, e in zip((x, y, z), c, d)]; a = np.sqrt(sum(v * v for v in q)); b = np.sqrt(sum((v / e) ** 2 for v, e in zip(q, d))); return a * (a - 1) / np.maximum(b, 1e-4)
    return f
def rondin(c, R, h, r=4, axe=2):
    def f(*p): u, v = [p[i] - c[i] for i in range(3) if i != axe]; a, b = np.hypot(u, v) - R + r, np.abs(p[axe] - c[axe]) - h + r; return np.hypot(np.maximum(a, 0), np.maximum(b, 0)) + np.minimum(np.maximum(a, b), 0) - r
    return f
def boudin(a, b, r, r2=None):
    a, b = np.array(a, float), np.array(b, float); L = b - a; n = max(1e-6, float(L @ L)); r2 = r if r2 is None else r2
    def f(x, y, z): t = np.clip(((x - a[0]) * L[0] + (y - a[1]) * L[1] + (z - a[2]) * L[2]) / n, 0, 1); return np.sqrt((x - a[0] - t * L[0]) ** 2 + (y - a[1] - t * L[1]) ** 2 + (z - a[2] - t * L[2]) ** 2) - r - (r2 - r) * t
    return f
def anneau(c, R, r, axe=2): return lambda *p: np.hypot(np.hypot(*[p[i] - c[i] for i in range(3) if i != axe]) - R, p[axe] - c[axe]) - r
def fondre(k, *F):
    def f(x, y, z):
        d = F[0](x, y, z)
        for g in F[1:]: e = g(x, y, z); h = np.maximum(k - np.abs(d - e), 0) / k; d = np.minimum(d, e) - h * h * k * .25
        return d
    return f
def unir(*F):
    def f(x, y, z): return np.minimum.reduce([g(x, y, z) for g in F])
    f.membres = [m for g in F for m in getattr(g, "membres", [g])]; return f
def creuser(f, *G): return lambda x, y, z: np.maximum.reduce([f(x, y, z)] + [-g(x, y, z) for g in G])
def limiter(f, *G): return lambda x, y, z: np.maximum.reduce([f(x, y, z)] + [g(x, y, z) for g in G])
def pivoter(f, angle, axe=2, c=(0, 0, 0)):
    a, i, j = math.radians(angle), (axe + 1) % 3, (axe + 2) % 3; C, S = math.cos(a), math.sin(a)
    def g(*p): p = list(p); u, v = p[i] - c[i], p[j] - c[j]; p[i], p[j] = c[i] + C * u + S * v, c[j] - S * u + C * v; return f(*p)
    return g
def bosseler(f, force, p=20, k=0): return lambda x, y, z: (f(x, y, z) - force * bruit(x, y, z, p, k)) * .8
def chaine(points, rayons, k=14): return fondre(k, *[boudin(a, b, r, q) for a, b, r, q in zip(points, points[1:], rayons, rayons[1:])])


def _viser(g, C, B, t, fond):
    """Pour des rayons larges de B pixels, l'endroit où chacun arrive tout près de g ; -inf s'il passe à côté."""
    r = B * .7072; o = np.full(len(C), -np.inf, np.float32); t = t.copy(); a = np.flatnonzero(t > -fond)
    for k in range(70):
        if not len(a): return o
        d = g(*(C[a] + t[a, None] * OEIL).T); m = d < r + 6; o[a[m]] = t[a[m]] + 14; t[a] -= np.sqrt(np.maximum(d * d - r * r, 16)) * .8; a = a[~m & (t[a] > -fond)]
    o[a] = t[a] + 14; return o
def _mini(F, ou, Q, actif=None):
    """La plus petite distance aux points Q ; ou[i] : les points que la pièce i concerne."""
    o = np.full(len(Q), 999., np.float32)
    for g, m in zip(F, ou):
        if actif is not None: m = m[actif[m]]
        if len(m): o[m] = np.minimum(o[m], g(*Q[m].T))
    return o


def sculpter(s, pieces, zone, ombre=.35, trait=2, graine=1, grain=.10, fond=520, ligne=.5, clair=.10, chaud=0):
    """Modèle et peint des pièces, puis les pose. pieces : (distance, couleur, brillant, maille) ; couleur : "#…" ou ["#…", ("#…", part(x, y, z))…] ; maille : (hauteur(x, y, z), relief, creux). zone : (x0, x1, y0, y1).
    On ne demande sa distance à une pièce que là où elle peut compter : d'abord par carrés de 32 puis de 8 pixels, ensuite par petits paquets de points."""
    x0, x1, y0, y1 = map(int, zone); W, H = x1 - x0, y1 - y0; F, de = zip(*[(g, i) for i, p in enumerate(pieces) for g in getattr(p[0], "membres", [p[0]])]); de = np.array(de)
    def grille(B): w, h = -(-W // B), -(-H // B); X, Y = np.meshgrid(x0 + B * (np.arange(w, dtype=np.float32) + .5), y1 - B * (np.arange(h, dtype=np.float32) + .5)); return X.reshape(-1, 1) * DROITE + Y.reshape(-1, 1) * HAUT, h, w
    G32, h, w = grille(32); G8, h8, w8 = grille(8); O, _, _ = grille(1); J, I = np.mgrid[:h8, :w8]; pere = (J // 4 * w + I // 4).ravel(); J, I = np.mgrid[:H, :W]; bloc8 = (J // 8 * w8 + I // 8).ravel()
    vise = [_viser(g, G8, 8, np.minimum(_viser(g, G32, 32, np.full(len(G32), fond, np.float32), fond)[pere] + 0, fond), fond) for g in F]; t = np.maximum(np.max(vise, 0), -fond)[bloc8]; actif = t > -fond; ou = [np.flatnonzero(np.isfinite(k)[bloc8]) for k in vise]; touche = np.zeros(len(O), bool)
    for k in range(100):
        if not actif.any(): break
        d = _mini(F, ou, O + t[:, None] * OEIL, actif); t[actif] -= d[actif] * .92; touche |= actif & (d < .4); actif &= (d >= .4) & (t > -fond)
    else: touche |= actif & (_mini(F, ou, O + t[:, None] * OEIL, actif) < 1.6)
    v = np.flatnonzero(touche); P = O[v] + t[v, None] * OEIL; rang_ = np.full(len(O), -1); rang_[v] = np.arange(len(v)); d = np.full(len(v), 999., np.float32); qui = np.zeros(len(v), int)
    for i, (g, m) in enumerate(zip(F, ou)):
        m = rang_[m[touche[m]]]
        if len(m): q = g(*P[m].T); k = q < d[m]; d[m[k]] = q[k]; qui[m[k]] = de[i]
    _, c, n = np.unique((v // W // 6) * 4096 * 256 + (v % W // 6) * 256 + qui % 256, return_inverse=True, return_counts=True); K = np.stack([np.bincount(c, P[:, i]) / n for i in range(3)], -1).astype(np.float32); ray = np.zeros(len(n), np.float32); np.maximum.at(ray, c, np.linalg.norm(P - K[c], axis=1)); loin = [g(*K.T) for g in F]
    pres = lambda x, y: [np.flatnonzero((k < 1.3 * (ray + x) + y)[c]) for k in loin]; ou = pres(.9, 2.5); e = np.eye(3, dtype=np.float32) * .9; N = np.stack([_mini(F, ou, P + e[i]) - _mini(F, ou, P - e[i]) for i in range(3)], -1); N /= np.maximum(np.linalg.norm(N, axis=1, keepdims=True), 1e-5)
    creux = sum(w * np.clip(1 - _mini(F, pres(h, h), P + N * h) / h, 0, 1.4) for h, w in ((5, .20), (14, .26), (32, .24))); L = np.full(len(P), 1., np.float32); u = np.full(len(P), 5., np.float32); plein = np.ones(len(P), np.float32)
    def gene(g):   # les paquets de points à qui la pièce peut faire de l'ombre
        o = np.zeros(len(K), bool); u = np.full(len(K), 5., np.float32); a = np.arange(len(K))
        for k in range(40):
            if not len(a): break
            j = g(*(K[a] + LAMPE * u[a, None]).T) - 1.3 * (ray[a] + 2.5) - u[a] * .11; m = j < 0; o[a[m]] = True; u[a] += np.maximum(j * .8, 5); a = a[~m & (u[a] < 560)]
        return np.flatnonzero(o[c])
    ou = [gene(g) for g in F]; actif = N @ LAMPE > -.5; haut = P.max(0) + 30; bas = P.min(0) - 30
    for k in range(14):
        Q = P + N * 2.5 + LAMPE * u[:, None]; actif &= (Q[:, 0] > bas[0]) & (Q[:, 1] < haut[1]) & (Q[:, 2] < haut[2]) & (L > 0)
        if not actif.any(): break
        d = _mini(F, ou, Q, actif); L = np.minimum(L, np.clip(.5 + 5 * d / u, 0, 1)); u += np.clip(d, 5, 40)
    for i, p in enumerate(pieces):
        m = qui == i
        if len(p) < 4 or not m.any(): continue
        h, force, noir = p[3]; Q = P[m]; g = np.stack([h(*(Q + e[j]).T) - h(*(Q - e[j]).T) for j in range(3)], -1) / 1.8 * force; n = N[m]; g -= (g * n).sum(1, keepdims=True) * n; n = n - g; N[m] = n / np.linalg.norm(n, axis=1, keepdims=True); plein[m] = 1 - noir * (1 - np.clip(h(*Q.T), 0, 1))
    n = N @ LAMPE; l = ((.50 + .64 * np.clip(n, 0, 1) * (.30 + .70 * L) + .09 * np.clip(N[:, 0], 0, 1) + .05 * np.clip(-n, 0, 1)) * (1 - .62 * np.clip(creux, 0, 1)) + clair) * plein; G = _grain(H, W, graine, grain).ravel()[v]; r = np.clip((N @ REFLET - .90) / .10, 0, 1) ** 2.2 * (.25 + .75 * L); c = np.zeros((len(P), 3), np.float32)
    for i, p in enumerate(pieces):
        m = qui == i
        if not m.any(): continue
        C = p[1] if isinstance(p[1], list) else [p[1]]; b = p[2] if len(p) > 2 else .12; li = np.clip(l[m] * (1 + (G[m] - 1) * (1 - .6 * min(1, b))) + b * r[m] * .9, 0, 2); o = _rampe(rvb(C[0]), li)
        for q in C[1:]: w = np.clip(q[1](P[m, 0], P[m, 1], P[m, 2]), 0, 1)[:, None]; o = o * (1 - w) + _rampe(rvb(q[0]), li) * w
        c[m] = o * (1 - chaud * np.clip(1 - li, 0, 1)[:, None] * np.float32((0, .10, .34)))   # chaud : l'ombre prend la couleur du miel
    im = np.zeros((H * W, 3), np.float32); im[v] = c; im = im.reshape(H, W, 3); M = touche.reshape(H, W); Q = np.full(H * W, -1); Q[v] = qui; Q = Q.reshape(H, W); T = t.reshape(H, W); mx, mn = ndi.maximum_filter, ndi.minimum_filter; dedans = ndi.binary_erosion(M, iterations=2)
    bord = ((mx(Q, 3) != mn(Q, 3)) | (mx(T, 3) - mn(T, 3) > 11)) & dedans; im *= 1 - ligne * np.clip(ndi.gaussian_filter(bord.astype(np.float32), .8) * 1.5, 0, 1)[..., None]
    A = np.clip(ndi.gaussian_filter(M.astype(np.float32), .7) * 1.15, 0, 1); j = ndi.distance_transform_edt(~M, return_distances=False, return_indices=True); im = im[j[0], j[1]]
    return s.pose(contourner(Image.fromarray(np.dstack([im, A * 255]).clip(0, 255).astype(np.uint8), "RGBA"), trait), (x0 + x1) / 2, (y0 + y1) / 2, ombre, "centre")


def socle(d=30, large=1000, haut=1100): s = Scene(large, haut); s.oy -= d; s.d = d; return s   # (0, 0) devient le milieu de la base, d pixels plus haut que le pied
def fini(s): s.oy += s.d; return s


# ---------------------------------------------------------------------------------------------------------------------
# La maille
# ---------------------------------------------------------------------------------------------------------------------
def jersey(u, v):
    """La hauteur du point jersey, de 0 à 1 : des V empilés. u et v comptent les mailles et les rangs."""
    a = np.abs(u % 1 - .5); w = (v + a * 1.1) % 1; return np.sqrt(np.clip(1 - (2 * w - 1) ** 2, 0, 1)) * (1 - .55 * np.exp(-(a / .09) ** 2)) * (1 - .8 * np.exp(-((.5 - a) / .07) ** 2))
def rang(u, v): return np.floor(v + np.abs(u % 1 - .5) * 1.1)
def cotes(u): return .2 + .8 * np.abs(np.sin(u * np.pi)) ** .7


def torsade(u, v, rg=1.0):
    """Une torsade de pull irlandais : deux brins qui se croisent dans une bande u de -1 à 1 ; v compte les croisements, rg les rangs par croisement."""
    h = np.full(np.broadcast(u, v).shape, -9.)
    for k in (0, .5): t = 2 * np.pi * (v / 2 + k); d = np.abs(u - .46 * np.sin(t)) / .52; m = (v * rg + .7 * d) % 1; h = np.where(d < 1, np.maximum(h, .62 * np.cos(t) + np.sqrt(np.clip(1 - d * d, 0, 1)) * (.72 + .28 * np.sqrt(np.clip(1 - (2 * m - 1) ** 2, 0, 1)))), h)
    return np.clip((h + .60) / 2.2, 0, 1)


BREBIS = ("...LLLLL", "NNLLLLLL", "NNLLLLLL", "..LLLLLL", "...N..N.")
def motif(m, u, r, pas, haut, lettre):
    """Un dessin jacquard, une maille par lettre : la part de cette lettre. pas : combien de mailles d'un dessin au suivant ; haut : le rang où il commence."""
    g = np.array([[c == lettre for c in l.ljust(pas, ".")] for l in m]); r = (r - haut).astype(int); return g[np.clip(r, 0, len(m) - 1), np.floor(-u).astype(int) % pas] * ((r >= 0) & (r < len(m))) * 1.


def pompon(d, couleur, graine=1, n=1500, creux=.25):
    """Une boule de laine coupée ras, toute en brins."""
    K = 3; o = Image.new("RGBA", (d * K, d * K)); D = ImageDraw.Draw(o); r = random.Random(graine); R = d * K / 2; base = [_rampe(rvb(couleur), np.array(l)) for l in np.linspace(creux, 1.75, 40)]
    for i in range(n):
        a = r.uniform(0, 2 * math.pi); q = math.sqrt(1 - i / n) * .86 * R; x, y = R + math.cos(a) * q, R + math.sin(a) * q; b = a + r.uniform(-.7, .7); L = R * r.uniform(.10, .20); l = .42 + .72 * math.sqrt(max(0, 1 - (q / R) ** 2)) - .34 * (x - R) / R - .50 * (y - R) / R + r.uniform(-.22, .22)
        D.line((x, y, x + math.cos(b) * L, y + math.sin(b) * L), fill=tuple(int(min(255, v)) for v in base[int(np.clip((l - creux) / (1.75 - creux) * 39, 0, 39))]), width=round(R * .035) + 1)
    return contourner(o.resize((d, d), Image.LANCZOS), 2, "#2A1A10", .8)


def filet(s, pts, c, e0=8, e1=None, ombre=.3, corde=0):
    """Un fil lisse qui passe par les points, épais de e0 à e1 ; corde : le pas de sa torsion (laine, ficelle)."""
    p = np.array([pts[0], *pts, pts[-1]], float); q = np.array([.5 * (2 * b + (c_ - a) * u + (2 * a - 5 * b + 4 * c_ - d) * u * u + (3 * b - a - 3 * c_ + d) * u ** 3) for a, b, c_, d in zip(p, p[1:], p[2:], p[3:]) for u in np.linspace(0, 1, 60, endpoint=False)] + [p[-1]])
    e = np.linspace(e0, e1 or e0, len(q)); m = 8 + e.max(); (x0, y0), (x1, y1) = q.min(0) - m, q.max(0) + m; W, H = int(x1 - x0), int(y1 - y0); X, Y = np.meshgrid(np.arange(W) + x0 + .5, y1 - .5 - np.arange(H)); d, i = cKDTree(q).query(np.stack([X.ravel(), Y.ravel()], 1)); d, i = d.reshape(H, W), i.reshape(H, W); r = e[i] / 2
    l = _relief(np.pad(d < r, 3), max(e.max() * .55, 2))[3:-3, 3:-3]; k = np.r_[0, np.cumsum(np.hypot(*np.diff(q, axis=0).T))]
    if corde: t = np.gradient(q, axis=0); t /= np.maximum(np.linalg.norm(t, axis=1, keepdims=True), 1e-6); cote = (X - q[i, 0]) * -t[i, 1] + (Y - q[i, 1]) * t[i, 0]; l = l * (.72 + .36 * np.abs(np.sin((k[i] + cote * 1.1) / corde * np.pi)))
    return s.pose(contourner(Image.fromarray(np.dstack([_rampe(rvb(c), np.clip(l, 0, 2)), np.clip(r - d + .5, 0, 1) * 255]).clip(0, 255).astype(np.uint8), "RGBA"), 2), x0 + W / 2, y1 - H / 2, ombre, "centre")


def courbe(pts, n=60):
    p = np.array([pts[0], *pts, pts[-1]], float); return np.array([.5 * (2 * b + (c - a) * u + (2 * a - 5 * b + 4 * c - d) * u * u + (3 * b - a - 3 * c + d) * u ** 3) for a, b, c, d in zip(p, p[1:], p[2:], p[3:]) for u in np.linspace(0, 1, n, endpoint=False)] + [p[-1]])


def ruban(s, pts, w, dessin, maille=9, ombre=.3, franges=0):
    """Une bande tricotée large de w qui suit la courbe. dessin(rang, maille) : la couleur de fond (0) ou de rayure (1), brique et crème."""
    q = courbe(pts); (x0, y0), (x1, y1) = q.min(0) - w, q.max(0) + w; W, H = int(x1 - x0), int(y1 - y0); X, Y = np.meshgrid(np.arange(W) + x0 + .5, y1 - .5 - np.arange(H)); i = cKDTree(q).query(np.stack([X.ravel(), Y.ravel()], 1))[1].reshape(H, W); t = np.gradient(q, axis=0); t /= np.maximum(np.linalg.norm(t, axis=1, keepdims=True), 1e-6)
    k = np.r_[0, np.cumsum(np.hypot(*np.diff(q, axis=0).T))]; dx, dy = X - q[i, 0], Y - q[i, 1]; c = dx * -t[i, 1] + dy * t[i, 0]; l = k[i] + dx * t[i, 0] + dy * t[i, 1]; u, v = c / maille + 100, l / maille + 50; m = (np.abs(c) < w / 2) & (l > -2) & (l < k[-1] + 2); pli = 1 + .20 * t[i, 1] * np.sign(-t[i, 0] + 1e-6) + .16 * np.sin(l / 26); o = _rampe(rvb(BRIQUE), (.36 + .74 * jersey(u, v)) * pli); r = np.floor(rang(u, v) - 50); z = dessin(r, u - 100)[..., None]; o = o * (1 - z) + _rampe(rvb(LAINE), (.36 + .74 * jersey(u, v)) * pli) * z
    for j in range(franges): e = q[-1] + np.array((-t[-1][1], t[-1][0])) * w * (j / (franges - 1) - .5) * .86; filet(s, [tuple(e - t[-1] * 4), tuple(e + t[-1] * 9 + (0, -1)), tuple(e + t[-1] * 17 + (1, -5))], LAINE, 6, 4, .15)
    return s.pose(contourner(Image.fromarray(np.dstack([o, ndi.gaussian_filter(m.astype(np.float32), .7) * 255]).clip(0, 255).astype(np.uint8), "RGBA"), 2), x0 + W / 2, y1 - H / 2, ombre, "centre")


# ---------------------------------------------------------------------------------------------------------------------
# Bêle-Île-en-Prés : des maisons qui ont froid
# ---------------------------------------------------------------------------------------------------------------------
def pierres(R, rg=36, lg=54):
    """La hauteur d'un mur rond de grosses pierres."""
    def h(x, y, z): a = np.arctan2(y, x); zz = (z + 9 * np.sin(a * 5)) / rg; r = np.floor(zz); zz = zz - r; q = a * R / lg + r * .5 + .5 * alea(r); i = np.floor(q); q = q - i; return np.clip(np.minimum(np.minimum(q, 1 - q) * lg, np.minimum(zz, 1 - zz) * rg) / 9, 0, 1) ** .6 * (.86 + .14 * alea(r, i))
    return h
def sur_mur(R, deg, sail, forme): return lambda x, y, z: np.maximum(np.hypot(x, y) - R - sail, forme((np.arctan2(y, x) - math.radians(deg)) * R, z))   # une forme (t, z) plaquée sur un mur rond, à l'angle deg
def arche(l, h, bas=-16): return lambda t, z: np.maximum(np.maximum(np.abs(t) - l, bas - z), np.hypot(t, np.maximum(z - h + l, 0)) - l)
def rond(zc, r): return lambda t, z: np.hypot(t, z - zc) - r


def murs(R, h, porte=72, bouton=18, z=112, r=40, c=BRIQUE, hp=138):
    """Un mur rond chaulé, sa porte et sa fenêtre en bouton."""
    b = math.radians(bouton)
    def trous(x, y, zz): t = (np.arctan2(y, x) - b) * R; return np.hypot(np.abs(t) - 9, np.abs(zz - z) - 9) - 5.5
    return [(rondin((0, 0, h / 2 - 10), R, h / 2 + 10, 8), [CHAUX, ("#C4CCCA", lambda x, y, z: seuil(bruit(x, y, z, 40), .9, .8) * .7)], .05, (pierres(R), 7, .40)),
            (sur_mur(R, porte, 8, arche(43, hp)), NUIT, .25, (lambda x, y, z: np.clip(4 - 8 * np.abs(((np.arctan2(y, x) - math.radians(porte)) * R / 17) % 1 - .5), 0, 1), 3, .5)), (creuser(sur_mur(R, porte, 12, arche(52, hp + 10)), sur_mur(R, porte, 60, arche(43, hp, -99))), "#CFC9BB", .05), (bille(((R + 12) * math.cos(math.radians(porte - 9)), (R + 12) * math.sin(math.radians(porte - 9)), hp * .44), 8), LAITON, 1.),
            (creuser(sur_mur(R, bouton, 13, rond(z, r)), sur_mur(R, bouton, 60, rond(z, r - 12))), c, .5), (sur_mur(R, bouton, 4, rond(z, r - 9)), ["#FFDD90", (c, lambda x, y, zz: 1. * (np.abs(np.abs((np.arctan2(y, x) - b) * R) - np.abs(zz - z)) < 5))], .6)]


def cheminee(x, y, z0, z1, l=30): return [(bloc((x, y, (z0 + z1) / 2), (l, l, (z1 - z0) / 2), 5), "#C3C7C2", .05, (lambda X, Y, Z: np.clip(5 * np.minimum(.5 - np.abs((Z / 24) % 1 - .5), .5 - np.abs(((X + Y) / 34 + .5 * np.floor(Z / 24)) % 1 - .5)), 0, 1), 4, .4)), (bloc((x, y, z1 + 8), (l + 7, l + 7, 9), 5), "#A7AFAC", .05), (bloc((x, y, z1 + 15), (l - 9, l - 9, 4), 2), "#2A2625", 0)]
def fumee(s, x, y, k=1.):
    for h, u, v in ((96, 0, 0), (78, 26, 66), (56, 40, 122)): s.pose(teinter(prendre("fx-farine", haut=round(h * k)), "#F6F3EA", .7), x + u * k, y + v * k, 0)
def herbes(s, *l):
    for x, y, L in l: s.pose(teinter(prendre("touffe-herbe", large=L), "#7F9C78", .7), x, y, .2)


def bonnet(c, a, b, N, pr, dessins, revers=BRIQUE, h=30):
    """Un bonnet tricoté : une demi-boule de N mailles de tour, rangs de pr pixels, et son revers en côtes. dessins : [(couleur, part(maille, rang))]."""
    U = lambda x, y, z: np.arctan2(y, x) * N / 6.2832 + 100; V = lambda x, y, z: np.arctan2(np.hypot(x, y) / a, (z - c) / b) * (a + b) / 2 / pr
    def maille(x, y, z): u, v = U(x, y, z), V(x, y, z); return np.where(rang(u, v) < 7, np.where(np.abs(u % 10 - 5) < 2.5, torsade((u % 10 - 5) / 2.5, v / 2.6, 2.6), jersey(u, v) * .7), jersey(u, v))
    def part(g): return lambda x, y, z: (lambda u, v: g(u, rang(u, v)) * 1.)(U(x, y, z), V(x, y, z))
    return [(limiter(bille((0, 0, c), (a, a, b)), lambda x, y, z: c - z), [LAINE] + [(k, part(g)) for k, g in dessins], .02, (maille, 10, .50)), (rondin((0, 0, c), a + 16, h, 24), revers, .02, (lambda x, y, z: cotes(np.arctan2(y, x) * N / 6.2832), 9, .55))]


def aiguille(a, b, c="#C99A62", tete=BRIQUE): return [(boudin(a, b, 8, 6), c, .35), (bille(a, 22), tete, .9)]


def tricottage():
    """Une chaumière ronde sous son bonnet à pompon : les moutons du jacquard broutent la bande rouge."""
    s = socle(74); dos = socle(74); z = (-250, 260, -118, 470); sculpter(dos, cheminee(20, -140, 300, 452), z, graine=5); fumee(s, 120, 442); s.im.alpha_composite(dos.im)
    sculpter(s, murs(168, 262) + bonnet(232, 188, 206, 72, 16.5, [(BRIQUE, lambda u, r: (r > 7) & (r < 17)), (LAINE, lambda u, r: motif(BREBIS, u, r, 12, 10, "L")), (NOIR, lambda u, r: motif(BREBIS, u, r, 12, 10, "N"))]) + aiguille(pt(-196, 430, 40), pt(176, 246, 40)) + aiguille(pt(214, 424, 0), pt(-160, 262, 0)), z, graine=2)
    s.pose(pompon(108, BRIQUE), 0, 366, .4); filet(s, [(64, 178), (128, 84), (92, 0), (140, -50)], BRIQUE, 7, corde=6); herbes(s, (-158, -84, 120), (186, -52, 90)); s.pose(prendre("i:laine", large=100, c1=BRIQUE), 126, -96, .4)
    return fini(s)


def tricottage_pull():
    """La même dans un pull à col roulé : la cheminée passe la tête, les manches pendent."""
    s = socle(74); z = (-300, 300, -118, 480); R, N = 176, 66; c, a, b = 150, 178, 196
    V = lambda x, y, zz: np.where(zz > c, np.arctan2(np.hypot(x, y) / a, (zz - c) / b) * (a + b) / 2, 294 + c - zz) / 16; U = lambda x, y, zz: np.arctan2(y, x) * N / 6.2832 + 100
    corps = limiter(unir(bille((0, 0, c), (a, a, b)), rondin((0, 0, c - 20), a, 40, 4)), lambda x, y, zz: 116 - zz, lambda x, y, zz: zz - 318)
    def dents(u, r): k = np.abs(np.floor(-u) % 6 - 3); return ((r > 4) & (r < 7)) | ((r == 7) & (k > 0)) | ((r == 8) & (k > 1)) | ((r == 12) & (k < 2)) | ((r == 13) & (k < 3)) | ((r > 13) & (r < 16))
    def part(g): return lambda x, y, zz: (lambda u, v: g(u, rang(u, v)) * 1.)(U(x, y, zz), V(x, y, zz))
    pull = [LAINE, (MER, part(lambda u, r: r > 9)), (BRIQUE, part(lambda u, r: (r > 4) & (r < 10))), (LAINE, part(lambda u, r: dents(u, r) * (r < 9)))]; m = lambda x, y, zz: jersey(U(x, y, zz), V(x, y, zz))
    fumee(s, 8, 440); p = murs(R - 6, 150, c="#D9A441", z=58, r=32, hp=96) + cheminee(0, 0, 330, 446, 26)
    def manche(k):
        A, B, C = pt(k * 118, 236, 60), pt(k * 214, 176, 60), pt(k * 262, 66, 60); w = lambda x, y, zz: ecran(x, y, zz); L = lambda x, y, zz: (lambda u, v: (-k * u * .42 + v * .9) / 15)(*w(x, y, zz)); W = lambda x, y, zz: (lambda u, v: (u * .9 + k * v * .42) / 15)(*w(x, y, zz))
        return [(chaine((A, B, C), (62, 48, 42), 30), [MER, (BRIQUE, lambda x, y, zz: 1. * ((rang(W(x, y, zz), -L(x, y, zz)) % 7) < 1))], .02, (lambda x, y, zz: jersey(W(x, y, zz), -L(x, y, zz)), 9, .5)), (boudin(C, pt(k * 270, 28, 60), 50, 47), BRIQUE, .02, (lambda x, y, zz: cotes(w(x, y, zz)[0] / 15), 8, .5)), (bille(pt(k * 271, 8, 74), (30, 30, 14)), "#4A2A22", 0)]
    sculpter(s, manche(-1) + manche(1) + p + [(corps, pull, .02, (m, 10, .5)), (rondin((0, 0, 112), a + 9, 24, 18), BRIQUE, .02, (lambda x, y, zz: cotes(U(x, y, zz)), 9, .55)), (creuser(rondin((0, 0, 344), 66, 42, 20), rondin((0, 0, 392), 50, 30, 4)), MER, .02, (lambda x, y, zz: cotes(np.arctan2(y, x) * 26 / 6.2832), 9, .5))], z, graine=2)
    herbes(s, (-128, -88, 110), (150, -80, 100)); return fini(s)


def pelote(c, R, r=.075):
    """Une pelote : des écheveaux enroulés dans tous les sens, les derniers par-dessus."""
    D = np.random.default_rng(4).standard_normal((9, 3)); D /= np.linalg.norm(D, axis=1, keepdims=True); D[-1] = (.30, -.35, .89); D[-2] = (.75, -.55, .35); D[-3] = (-.2, .85, .5)
    def h(x, y, z):
        p = np.stack([(x - c[0]) / R, (y - c[1]) / R, (z - c[2]) / R], -1); o = np.zeros(len(p), np.float32)
        for i, d in enumerate(D): q = p @ d - (.25, -.2, .1)[i % 3] * (i > 5); w = .30 if i > 5 else 2; m = np.abs(q) < w; o = np.where(m, (.35 + .65 * np.abs(np.sin(q / r * np.pi)) ** .8) * np.clip((w - np.abs(q)) / .05 + .3, 0, 1), o)
        return o
    return h


def tricottage_pelote():
    """La maison pas encore tricotée : une grosse pelote, une porte, deux aiguilles et la fumée."""
    s = socle(60); z = (-270, 270, -110, 460); C = (0, 0, 164); R = 178; dos = socle(60); sculpter(dos, cheminee(30, -90, 280, 384, 26), z, graine=5); fumee(s, 86, 372, .9); s.im.alpha_composite(dos.im)
    porche = lambda l, h, f, bas=-16: pivoter(lambda x, y, zz: np.maximum(arche(l, h, bas)(x, zz), np.maximum(y - f, -y)), -24)
    b = np.array((.90, -.06, .34)); b = b / np.linalg.norm(b)
    q = lambda x, y, zz: (x * b[0] + y * b[1] + (zz - C[2]) * b[2]); rr = lambda x, y, zz: np.sqrt(np.maximum(x * x + y * y + (zz - C[2]) ** 2 - q(x, y, zz) ** 2, 0)); bouton = lambda r, e: lambda x, y, zz: np.maximum(rr(x, y, zz) - r, np.abs(q(x, y, zz) - R) - e)
    croix = lambda x, y, zz: 1. * (np.abs(np.abs(x * -b[1] / .95 + y * b[0] / .95) - np.abs(zz - C[2] - R * b[2])) < 5)
    sculpter(s, [(limiter(bille(C, R), lambda x, y, zz: -8 - zz), LAINE, .03, (pelote(C, R), 12, .55)), (porche(46, 138, 172), NUIT, .25, (lambda x, y, zz: np.clip(4 - 8 * np.abs((x * .914 - y * .407) / 17 % 1 - .5), 0, 1), 3, .5)), (creuser(porche(57, 150, 178), porche(46, 138, 260, -99)), "#CFC9BB", .05), (bille((103, 152, 62), 8), LAITON, 1.), (creuser(bouton(44, 14), bouton(31, 40)), BRIQUE, .5), (bouton(34, 5), ["#FFDD90", (BRIQUE, croix)], .6)] + aiguille(pt(-206, 400, -20), pt(150, 214, -20)) + aiguille(pt(196, 420, -60), pt(-150, 224, -60)), z, graine=2)
    filet(s, [(116, 52), (176, 8), (150, -46), (214, -58), (236, -30)], LAINE, 11, corde=9); herbes(s, (-150, -62, 120)); return fini(s)


def plan(u, z, s=0, k=.8): return (u / .7071 + k * u + s) / 2, (k * u + s - u / .7071) / 2, z   # un panneau debout qu'on voit de trois quarts : u le long, z la hauteur
def boucles(p=8, k=0): return lambda x, y, z: np.clip(.62 + .34 * bruit(x, y, z, p, k), 0, 1)
def veines(c, axe=2, k=0): p = [5, 5, 5]; p[axe] = 60; return lambda x, y, z: np.clip(.6 + .4 * bruit(x, y, z, tuple(p), k), 0, 1)
def mouton(x, y, z, r, laine=LAINE, tete=NOIR, k=0):
    """Un mouton rond comme une perle, la tête vers la gauche."""
    T = lambda u, v, s: tuple(a + b for a, b in zip((x, y, z), pt(u * r, v * r, s * r))); return [(bosseler(bille((x, y, z), (r, r, r * .92)), r * .07, r * .3, k), laine, .03, (boucles(r * .22, k), r * .16, .35)), (fondre(5, boudin(T(-.86, .10, .5), T(-1.22, -.20, .5), r * .30, r * .22), bille(T(-.70, .34, .7), r * .20)), tete, .3), (unir(*[boudin(T(u, -.7, w), T(u, -1.22, w), r * .11) for u, w in ((-.42, .5), (.42, .5), (-.12, -.3), (.62, -.3))]), tete, .2)]


def compte_moutons():
    """Un boulier de bois flotté : à force de compter les moutons, c'est lui qui a mis le bonnet de nuit."""
    s = socle(20); m = lambda l: boudin(plan(l[0], l[1]), plan(l[2], l[3]), l[4], l[5]); bois = [(bosseler(m(l), 1.6, 24, i), [BOIS, ("#8E8172", lambda x, y, z: seuil(bruit(x, y, z, (9, 9, 60)), .7, .5))], .05, (veines(BOIS, 2 if i < 2 else 0, i), 4, .4)) for i, l in enumerate(((-168, -14, -158, 372, 19, 14), (164, -14, 158, 366, 18, 15), (-186, 344, 188, 340, 15, 17), (-184, 26, 186, 28, 16, 18)))]
    p = bois + [(boudin(plan(-160, h), plan(160, h), 4), LAITON, .9) for h in (88, 158, 228, 298)]
    for h, l in ((298, (-118, -52, 106)), (228, (-112, 40, 106)), (158, (-116, -50, 16, 110)), (88, (-104, 42, 108))):
        for i, u in enumerate(l): n = h == 158 and i == 2; p += mouton(*plan(u, h), 31, NOIR if n else LAINE, "#1F1A1A" if n else NOIR, i + h)
    b = [plan(156, 362), plan(170, 420), plan(214, 424), plan(250, 372), plan(256, 330)]; D = lambda x, y, z: np.where(ecran(x, y, z)[0] < 172, z - 360, 50 + (ecran(x, y, z)[0] - 168) * 1.15 + np.maximum(0, 420 - z) * .45)
    p += [(chaine(b, (34, 31, 22, 13, 8), 16), [LAINE, (BRIQUE, lambda x, y, z: seuil(np.sin(D(x, y, z) / 11), 0, .3))], .02, (veines(LAINE, 0), 3, .3)), (anneau(plan(156, 364), 30, 11), BRIQUE, .02, (lambda x, y, z: cotes(np.arctan2(y - plan(156, 0)[1], x - plan(156, 0)[0]) * 4), 6, .5))]
    sculpter(s, p, (-250, 310, -80, 470), graine=3); u, v = ecran(*plan(262, 318)); s.pose(flocon(46), u, v, .3, "centre"); u, v = ecran(*plan(0, 352)); s.pose(prendre("i:clochette", haut=86, c1=LAITON, c2=NOIR), u, v - 6, .3)
    u, v = ecran(*plan(-168, 0)); herbes(s, (u, v - 34, 96)); u, v = ecran(*plan(166, 0)); herbes(s, (u, v - 34, 88)); return fini(s)


# ---------------------------------------------------------------------------------------------------------------------
# Le sel
# ---------------------------------------------------------------------------------------------------------------------
def terrasses(p=26, k=0): return lambda x, y, z: np.clip(.62 + .30 * alea(x / p + k, y / p + .5, z / p) + .08 * alea(x / p * 2.6, y / p * 2.6 + k, z / p * 2.6), 0, 1)
def lait(c, d, k=0):
    """Les couleurs d'un cristal : de l'eau figée, l'arête et le dessus blancs, le cœur laiteux."""
    def b(x, y, z): return np.sort(np.stack([np.abs(v - o) / e for v, o, e in zip((x, y, z), c, d)]), 0)[1]
    return ["#CFE4EC", ("#FFF3D9", lambda x, y, z: (1 - seuil(b(x, y, z) + .14 * bruit(x, y, z, 30, k + 1), .50, .7)) * .8), ("#FFFFFF", lambda x, y, z: np.maximum(seuil(b(x, y, z) + .02 * bruit(x, y, z, 9, k), .95 - 1.2 / min(d), .05), .72 * seuil(z, c[2] + d[2] - 3, 3))), ("#FFFFFF", lambda x, y, z: .5 * seuil(np.sin((x - y + 1.6 * z) / max(d) * 2.4 + k), .86, .12))]
def cube(c, d, angle=0, k=0, r=4, axe=2):
    """Un cristal de sel posé en c ; d : son demi-côté."""
    D = d if isinstance(d, tuple) else (d,) * 3; f = bosseler(bloc(c, D, r), .9, 30, k); t = terrasses(max(9, D[0] * .55), k); L = lait(c, D, k)
    if not angle: return f, L, .7, (t, 3, .10)
    return pivoter(f, angle, axe, c), [L[0]] + [(q, pivoter(g, angle, axe, c)) for q, g in L[1:]], .7, (pivoter(t, angle, axe, c), 3, .10)
def eclat(d, c="#FFFFFF"):
    """Une étoile de lumière sur une arête."""
    Y, X = np.mgrid[:d, :d] / (d - 1) * 2 - 1; a = np.clip(np.exp(-(np.abs(X * Y) * 60 + np.hypot(X, Y) * 3.2)) * 1.5 - .06, 0, 1); return Image.fromarray(np.dstack([np.broadcast_to(np.array(rvb(c), np.uint8), (d, d, 3)), (a * 255).astype(np.uint8)]), "RGBA")
def etoiles(s, *l):
    for x, y, d in l: s.pose(eclat(d), x, y, 0, "centre")


def tremie(c, l, n=3, pas=8): return [bloc((c[0], c[1], c[2] - i * pas + 20), (l * (1 - i / n), l * (1 - i / n), 20), 2) for i in range(n)]   # les gradins creusés sur le dessus


def tres_gros_sel():
    """Un grain de sel si gros qu'il a dû se faire mettre une ceinture."""
    s = socle(46); W, H, zb = 104, 138, 116
    def taille_(f): return lambda x, y, z: (lambda k: f(x / k, y / k, z) * .8)(1 + .05 * np.sin(np.clip(z / 90, 0, 3) * 2.2) - .13 * np.exp(-((z - zb) / 21) ** 2))
    c, d = (0, 0, H), (W, W, H); corps = taille_(creuser(bosseler(bloc(c, d, 9), 1.4, 34), *tremie((0, 0, 2 * H), 74), pivoter(bloc((W + 30, W + 30, 2 * H - 10), (40, 70, 40), 4), 40, 2, (W, W, 0)), pivoter(bloc((W + 8, -W - 8, 60), (26, 40, 34), 4), 38, 2, (W, -W, 0)), pivoter(bloc((-W - 14, W + 14, 2 * H - 30), (30, 60, 40), 4), 45, 2, (-W, W, 0))))
    cuir = "#8E3B28"; p = [(corps, lait(c, d), .7, (terrasses(52), 4, .10)), (bloc((0, 0, zb), (W - 2, W - 2, 19), 10), [cuir, ("#E8C9A0", lambda x, y, z: 1. * (np.abs(np.abs(z - zb) - 13) < 1.6) * (np.sin((x - y) / 2.6) > -.2))], .5)]
    y = W + 1; p += [(creuser(bloc((8, y, zb), (31, 7, 31), 7), bloc((8, y, zb), (19, 30, 19), 4)), LAITON, 1.), (boudin((-20, y + 8, zb), (28, y + 8, zb), 4.5), LAITON, 1.), (bloc((66, y - 1, zb - 2), (34, 5, 15), 5), cuir, .5), (bloc((52, y + 1, zb), (7, 8, 22), 4), cuir, .5)]
    p += [cube((120, 30, 22), 26, 24, 1), cube((86, 118, 30), 32, 50, 2), cube((20, 142, 15), 17, 15, 3), cube((-70, 126, 24), 26, 33, 4), cube((132, -44, 14), 16, 60, 5), cube((126, 92, 10), 12, 20, 6), cube((-14, -22, 2 * H - 2), 20, 30, 7)]
    sculpter(s, p, (-220, 220, -120, 320), graine=1, grain=.05, clair=.16); etoiles(s, (-128, 176, 84), (6, 236, 60), (118, 150, 46)); return fini(s)


def tres_gros_sel_balance():
    """Le même sur le pèse-personne, qui a rendu ses ressorts."""
    s = socle(50); L = 104; o = (-20, -20, 0); d = (76, 76, 112); H = 46; c = (-20, -20, H + d[2]); a = 24; T = H + 2 * d[2]; C = lait(c, d, 3); q = (66, 66); e = lambda r, w, z: (q[0] + r * math.cos(w), q[1] + r * math.sin(w), z)
    corps = pivoter(pivoter(creuser(bosseler(bloc(c, d, 7), 1.4, 34, 3), *tremie((-20, -20, T), 54), bloc((56, 56, T), (26, 26, 40), 3), bloc((-96, 56, 60), (22, 20, 30), 3)), 5, 0, (0, -20, H)), a, 2, o); p = [(corps, [C[0]] + [(k, pivoter(g, a, 2, o)) for k, g in C[1:]], .7, (pivoter(terrasses(48, 3), a, 2, o), 4, .10))]
    p += [(pivoter(bloc((0, 0, 20), (L, L, 18), 14), -4, 0), "#F1DDB4", .8), (bloc((-12, -12, 41), (L - 26, L - 26, 5), 4), [BRIQUE, ("#8E3B28", lambda x, y, z: 1. * (np.sin(x / 4.5) > .3))], .1), (rondin((*q, 42), 52, 16, 6), LAITON, .9), (rondin((*q, 56), 43, 5, 2), "#FFFBEF", .4), (boudin(e(0, 0, 62), e(36, 2.9, 62), 4.4, 1.6), "#B5301E", .6), (bille(e(0, 0, 62), 7.5), LAITON, 1.), (unir(*[boudin(e(29, w, 61), e(37, w, 61), 2.) for w in np.linspace(-2.2, 2.6, 11)]), NOIR, .1)]
    def ressort(o, dx, dy, n=5): return chaine([(o[0] + dx * i / (4 * n) + 13 * math.cos(i * math.pi / 2), o[1] + dy * i / (4 * n) + 13 * math.sin(i * math.pi / 2), o[2] + 4.2 * i - .05 * i * i) for i in range(4 * n + 1)], [3.2] * (4 * n + 1), 3)
    p += [(ressort((L + 4, -34, 12), 26, 4), "#A9B4BA", 1.), (ressort((-50, L + 6, 12), -10, 24, 4), "#A9B4BA", 1.), cube((30, 128, 12), 13, 20, 5), cube((126, 34, 10), 11, 48, 6), cube((-18, -24, T + 6), 20, 40, 8)]
    sculpter(s, p, (-210, 220, -130, 340), graine=2, grain=.05, clair=.16); etoiles(s, (-92, 190, 76), (18, 246, 56)); return fini(s)


# ---------------------------------------------------------------------------------------------------------------------
# Les pins et le foin
# ---------------------------------------------------------------------------------------------------------------------
def ecorce(k=0): return ["#8D8478", ("#5E564F", lambda x, y, z: seuil(bruit(x, y, z, (13, 13, 40), k), .55, .35)), ("#F3EFE6", lambda x, y, z: seuil(np.abs(bruit(x, y, z, (17, 17, 60), k + 4)), .05, .05) * .9)]
def tronc_pin(points, rayons, k=0, d=22): return (bosseler(chaine([pt(*p) for p in points], rayons, d), 3.2, (15, 15, 34), k), ecorce(k), .10, (lambda x, y, z: np.clip(.6 + .4 * bruit(x, y, z, (7, 7, 30), k), 0, 1), 4, .4))


def plateau(u, v, s, r, h=.30, k=0, cubes=3):
    """Un étage du pin : des aiguilles sauge dessous, une galette de sel dessus, avec ses gros cristaux."""
    x, y, z = pt(u, v, s); al = random.Random(k); e = r * h
    aig = limiter(bosseler(bille((x, y, z - e * .30), (r * .98, r * .98, e * 1.05)), r * .07, (8, 8, 22), k), lambda X, Y, Z: Z - z - e * .02); sel = bosseler(limiter(bille((x, y, z), (r, r, e)), lambda X, Y, Z: z - e * .10 - Z - 7 * bruit(X, Y, Z, 15, k)), 3.4, 20, k)
    p = [(aig, ["#9DBB8E", ("#CBDDA6", lambda X, Y, Z: seuil(bruit(X, Y, Z, (4, 4, 26), k), .5, .6)), ("#5F8272", lambda X, Y, Z: seuil(bruit(X, Y, Z, (4, 4, 26), k + 2), .8, .5))], .05, (lambda X, Y, Z: np.clip(.6 + .4 * bruit(X, Y, Z, (4, 4, 40), k), 0, 1), 6, .5)), (sel, [SEL, ("#C3DAE3", lambda X, Y, Z: seuil(bruit(X, Y, Z, 22, k + 1) - (Z - z) / e, .55, .7) * .8)], .35, (terrasses(13, k), 3.4, .10))]
    for i in range(cubes): a = al.uniform(0, 6.28); q = al.uniform(.2, .62) * r; c = r * al.uniform(.13, .20); p.append(cube((x + q * math.cos(a), y + q * math.sin(a), z + e * math.sqrt(1 - (q / r) ** 2) + c * .45), c, al.uniform(0, 90), k + i))
    return p
def pigne(u, v, s, h, k=0): x, y, z = pt(u, v, s); return [cube((x, y, z - h * i), h * (.62 - .11 * i), 45 * (i % 2) + 10, k + i, 2) for i in range(3)]   # une pomme de pin en cristaux, qui pend
def flocon(d, c=LAINE, g=1): return pompon(d, c, g, 700, .66)


def pin_de_sel():
    """Un pin parasol peigné par le vent, où le sel a remplacé les aiguilles."""
    s = socle(20); p = [tronc_pin([(0, -6, 0), (-22, 92, 10), (-2, 190, 0), (40, 268, -10), (96, 330, -10)], (31, 24, 20, 16, 11)), tronc_pin([(-14, 150, 10), (-62, 206, 20), (-104, 226, 26)], (14, 10, 7), 2), tronc_pin([(22, 240, 0), (28, 320, -30), (-6, 372, -40)], (15, 11, 8), 3), tronc_pin([(-4, 10, 10), (-54, -12, 20)], (18, 7), 4), tronc_pin([(6, 10, 0), (58, -8, 0)], (18, 7), 5)]
    p += plateau(-104, 246, 30, 74, .34, 1, 2) + plateau(142, 330, -20, 112, .30, 2, 4) + plateau(4, 398, -60, 128, .32, 3, 4) + plateau(86, 262, 60, 62, .34, 4, 1) + pigne(-122, 206, 60, 15, 1) + pigne(182, 288, 50, 17, 2) + pigne(46, 352, 70, 15, 3)
    sculpter(s, p, (-230, 290, -40, 490), graine=1, grain=.07, clair=.13); s.pose(flocon(44), -40, 196, .3); filet(s, [(-40, 206), (-26, 170), (-44, 146), (-34, 118)], BRIQUE, 6, 5, corde=5); etoiles(s, (-52, 440, 66), (178, 368, 56), (-136, 268, 44)); herbes(s, (-50, -36, 88), (42, -38, 74))
    return fini(s)


def pain_de_sel():
    """Le même droit comme un pain de sel : quatre cornets de cristaux posés l'un sur l'autre."""
    s = socle(24); p = [tronc_pin([(0, -6, 0), (4, 60, 0), (0, 130, 0)], (30, 25, 22), 6), tronc_pin([(0, 8, 10), (-52, -10, 20)], (17, 7), 7), tronc_pin([(6, 8, 0), (54, -10, 10)], (17, 7), 8)]
    for i, (z, r, h) in enumerate(((112, 118, 128), (196, 96, 118), (276, 72, 108), (346, 48, 104))):
        cone = lambda x, y, zz, z=z, r=r, h=h: np.maximum((np.hypot(x, y) - r * np.clip((z + h - zz) / h, 0, 1) ** .72) * .62, np.maximum(zz - z - h, z + 9 * np.sin(np.arctan2(y, x) * 7 + i) - zz)) - 2
        p += [(bosseler(cone, 5, 24, i), [SEL, ("#B9D3DE", lambda x, y, zz, z=z, h=h: seuil(bruit(x, y, zz, 24, 9) - (zz - z) / h * 2, .10, .8) * .8)], .35, (terrasses(15, i), 3.4, .10)), (limiter(bosseler(bille((0, 0, z + 6), (r * .97, r * .97, 26)), 6, (6, 6, 16), i), lambda x, y, zz, z=z: zz - z - 10), ["#9DBB8E", ("#CBDDA6", lambda x, y, zz: seuil(bruit(x, y, zz, (4, 4, 26)), .5, .6))], .05, (veines("", 2, i), 6, .5))]
        for k, a in enumerate((20 + 37 * i, 78 - 21 * i, 125 + 8 * i)): q = math.radians(a - 18); p.append(cube((r * .80 * math.cos(q), r * .80 * math.sin(q), z + h * .20), 17 - 2.6 * i, 31 * k + 9 * i, i + k))
    p.append(cube((0, 0, 456), 19, 28, 5)); sculpter(s, p, (-200, 200, -40, 480), graine=2, grain=.07, clair=.13); s.pose(flocon(46), 78, 176, .3); filet(s, [(78, 186), (92, 154), (74, 132), (86, 104)], BRIQUE, 6, 5, corde=5); etoiles(s, (-10, 408, 62), (-74, 176, 60), (60, 268, 46))
    herbes(s, (-48, -38, 82), (44, -36, 90)); return fini(s)


def pin_echarpe():
    """Un jeune pin tout penché, emmitouflé dans une écharpe qui claque au vent."""
    s = socle(20); p = [tronc_pin([(0, -6, 0), (10, 80, 0), (-14, 170, 10), (10, 262, 0), (70, 318, -10)], (27, 21, 18, 15, 10), 9), tronc_pin([(0, 8, 10), (-46, -10, 20)], (15, 6), 7), tronc_pin([(6, 8, 0), (50, -8, 0)], (15, 6), 8)] + plateau(54, 372, -30, 134, .36, 6, 5) + plateau(-52, 290, 50, 62, .36, 7, 2) + pigne(100, 322, 60, 17, 4)
    ax = lambda x, y, z: ecran(x, y, z)
    p += [(anneau(pt(-10, 186, 20), 26, 15), [BRIQUE, (LAINE, lambda x, y, z: 1. * (np.sin(np.arctan2(y - pt(-10, 186, 20)[1], x - pt(-10, 186, 20)[0]) * 5) > .55))], .02, (lambda x, y, z: jersey((ax(x, y, z)[0] + 200) / 9, z / 9), 7, .5))]
    sculpter(s, p, (-200, 240, -40, 480), graine=3, grain=.07, clair=.13); raies = lambda r, u: ((r % 9) < 3) * 1.
    ruban(s, [(2, 172), (52, 176), (96, 142), (150, 150), (196, 122)], 38, raies, franges=5); ruban(s, [(-4, 180), (36, 206), (84, 192), (128, 216), (178, 204)], 38, raies, franges=5)
    s.pose(flocon(40), -76, 262, .3); etoiles(s, (4, 426, 62), (128, 396, 50)); herbes(s, (-42, -36, 84), (44, -38, 72)); return fini(s)


def paille(u, v, e=4.2, l=46, k=0):
    """Des brins couchés côte à côte : leur hauteur, et un tirage par brin. u : le long ; v : en travers."""
    r = np.floor(v / e); q = u / l + 3 * alea(r, r * 0 + k); c = np.floor(q); f = v / e - r; q = q - c; return np.sqrt(np.clip(1 - (2 * f - 1) ** 2, 0, 1)) * np.clip(np.minimum(q, 1 - q) * l / 4, 0, 1) * (.72 + .28 * alea(r, c + k)), alea(r, c + 7 + k)
def foin(U, V, k=0, **q):
    """La matière du foin salé, selon deux coordonnées U et V : ses couleurs et sa maille."""
    g = lambda j, x, y, z: paille(U(x, y, z), V(x, y, z), k=k, **q)[j]; return ["#BFA44E", ("#EFDD92", lambda x, y, z: seuil(g(1, x, y, z), .45, .1)), ("#8C8238", lambda x, y, z: seuil(-g(1, x, y, z), .45, .1)), ("#8FAE72", lambda x, y, z: .8 * (np.abs(g(1, x, y, z)) < .09))], .05, (lambda x, y, z: g(0, x, y, z), 9, .62)
def ficelle(c, R, axe=2, r=7): o = [i for i in range(3) if i != axe]; return anneau(c, R, r, axe), MER, .15, (lambda *p: np.abs(np.sin(np.arctan2(p[o[1]] - c[o[1]], p[o[0]] - c[o[0]]) * R / 7 + (p[axe] - c[axe]) * .3)), 5, .5)
def tiges(s, l, c="#E2D07E"):
    for i, (x, y, dx, dy) in enumerate(l): filet(s, [(x, y), (x + dx * .5, y + dy * .55 + 3), (x + dx, y + dy)], c if i % 3 else "#A9B878", 4.5, 2, .15)


def foin_bras_croises():
    """La même meule, bras croisés : c'est non, et les moufles sont tricotées main."""
    s = socle(58); R, H = 118, 208; A = lambda x, y, z: np.arctan2(y, x); L = ecran
    corps = lambda x, y, z: (np.hypot(x, y) - R * (1 + .07 * np.sin(np.clip(z / H, 0, 1) * math.pi) - .09 * sum(np.exp(-((z - q) / 11) ** 2) for q in (58, 158)))) * .85
    m = foin(lambda x, y, z: np.where(z > H - 4, x + .3 * y, A(x, y, z) * R), lambda x, y, z: np.where(z > H - 4, y - .3 * x, z) + 5 * bruit(x, y, z, 40)); p = [(bosseler(limiter(corps, lambda x, y, z: z - H - 8 * np.cos(np.hypot(x, y) / R * 1.5), lambda x, y, z: -z), 2.4, (26, 26, 12)), m[0] + [("#FBFAF4", lambda x, y, z: seuil(z - H + 6 * bruit(x, y, z, 17, 3), 4, 3))], .05, m[2]), ficelle((0, 0, 58), R * .985), ficelle((0, 0, 158), R * .985)]
    def bras(k, m, g):
        a, b, c = pt(-k * 112, 152, 60), pt(-k * 116, 74, 168), pt(-k * 4, m, 236 + g); n = lambda x, y, z: (L(x, y, z)[0] / 9 + 60, L(x, y, z)[1] / 9 + 60); D = lambda x, y, z: np.where(L(x, y, z)[0] * -k > 92, L(x, y, z)[1], L(x, y, z)[0] * -k - 30) / 30
        return [(fondre(16, boudin(a, b, 23, 25), boudin(b, c, 25, 21)), [LAINE, (MER, lambda x, y, z: 1. * ((D(x, y, z) % 1) < .36))], .02, (lambda x, y, z: jersey(*np.where(L(x, y, z)[0] * -k > 92, n(x, y, z), n(x, y, z)[::-1])), 8, .5)), (boudin(c, pt(k * 10, m + 2, 240 + g), 27), MER, .02, (lambda x, y, z: cotes(n(x, y, z)[1]), 6, .5)), (fondre(12, boudin(pt(k * 24, m + 4, 240 + g), pt(k * 66, m + 10, 228 + g), 27, 23), boudin(pt(k * 34, m + 14, 246 + g), pt(k * 40, m + 46, 234 + g), 11, 10)), BRIQUE, .02, (lambda x, y, z: jersey(n(x, y, z)[1], -k * n(x, y, z)[0]), 7, .5))]
    p += bras(1, 58, 0) + bras(-1, 94, 34) + [(boudin(pt(-58, 170, 166), pt(-15, 150, 176), 8, 12), "#3B3519", .05), (boudin(pt(15, 150, 176), pt(58, 170, 166), 12, 8), "#3B3519", .05)]
    sculpter(s, p, (-190, 190, -90, 290), graine=4); tiges(s, [(-66, 188, -20, 44), (-34, 204, -8, 40), (30, 206, 14, 42), (74, 184, 30, 34), (-116, 44, -34, 8), (116, 30, 36, 6)]); return fini(s)


def foin_sens_interdit():
    """Une balle ronde qui a le panneau tricoté sur le nez : on ne passe pas."""
    s = socle(40); R, L = 122, 96; r = lambda x, y, z: np.hypot(x, z - R); A = lambda x, y, z: np.arctan2(z - R, x); face = lambda y: y > L - 5
    m = foin(lambda x, y, z: A(x, y, z) * np.where(face(y), r(x, y, z), R), lambda x, y, z: np.where(face(y), r(x, y, z) + A(x, y, z) * 12.6 / 6.2832, y + 4 * bruit(x, y, z, 40)), 2)
    p = [(bosseler(rondin((0, 0, R), R, L, 16, 1), 2, 16), m[0] + [("#6E662C", lambda x, y, z: face(y) * .7 * (1 - seuil(np.abs(np.sin((r(x, y, z) + A(x, y, z) * 12.6 / 3.1416) / 25.2 * 3.1416)), .22, .2))), ("#FBFAF4", lambda x, y, z: seuil(z - 2 * R + 9 * bruit(x, y, z, 17, 3), -9, 4))], .05, m[2])] + [ficelle((0, v, R), R * .99, 1) for v in (-46, 34)]
    p += [(rondin((0, L + 2, R), 78, 7, 5, 1), [BRIQUE, (LAINE, lambda x, y, z: 1. * ((np.abs(z - R) < 17) & (np.abs(x) < 51)))], .02, (lambda x, y, z: jersey(x / 10 + 50, (z - R) / -10 + 50.5), 9, .5)), (anneau((0, L + 6, R), 79, 5.5, 1), LAINE, .05, (lambda x, y, z: np.abs(np.sin(A(x, y, z) * 26)), 5, .5))]
    sculpter(s, p, (-190, 190, -70, 290), graine=5); tiges(s, [(-96, 176, -34, 26), (-66, 212, -16, 36), (70, 232, 12, 34), (112, 190, 36, 18), (-112, 34, -40, 4)]); herbes(s, (-104, -52, 84), (96, 4, 72)); return fini(s)


def mouton_poussiere(d, g, dort=True):
    """Un mouton de poussière : du duvet, deux paupières lourdes, quatre brindilles."""
    s = Scene(d * 2, d * 2); [filet(s, [(x, d * .16), (x + dx, -d * .06)], "#6B5A48", d * .055, ombre=.1) for x, dx in ((-d * .24, -d * .03), (d * .24, d * .03), (-d * .07, 0), (d * .09, 0))]; s.pose(teinter(pompon(d, "#A9A6A2", g, 1700, .45), "#B8ADA0", .3), 0, d * .06, .2)
    for x in (-.17, .17): filet(s, [(x * d - d * .085, d * .56), (x * d, d * .515), (x * d + d * .085, d * .56)], NOIR, d * .045, ombre=0)
    filet(s, [(-d * .06, d * .40), (0, d * .375), (d * .06, d * .40)], NOIR, d * .03, ombre=0); return s.rendu()


def moutons_a_la_file():
    """À force de sauter la barrière, c'est le mouton de poussière qui s'endort."""
    s = Scene(500, 400); a, b = mouton_poussiere(104, 1), mouton_poussiere(98, 2); s.pose(a.rotate(-10, Image.BICUBIC, expand=True), 46, 34, .3); [filet(s, [(x, -4), (x + 1, 58)], "#C79A62", 12, 10) for x in (8, 84)]; [filet(s, [(-10, y), (104, y - 3)], "#DDB278", 9, 8) for y in (20, 44)]
    s.pose(b, -70, -8, .3); filet(s, [(64, 124), (84, 136), (80, 150)], BRIQUE, 6, 4, corde=5); s.pose(boule(12, "#F3E9CE", .4), -4, -14, .2); return s


def cagette(l, p, h, c="#C9A876", z=0):
    """Une caisse de planchettes ouverte, l selon x, p selon y."""
    fente = lambda x, y, zz: np.clip(np.minimum(((zz - z) / (h / 2)) % 1, 1 - ((zz - z) / (h / 2)) % 1) * h / 2 / 4, 0, 1) * (.8 + .2 * bruit(x, y, zz, (34, 34, 4))); return [(creuser(bloc((0, 0, z + h / 2), (l, p, h / 2), 4), bloc((0, 0, z + h), (l - 9, p - 9, h - 10), 2)), [c, ("#8B6B45", lambda x, y, zz: seuil(bruit(x, y, zz, (40, 40, 5), 2), .9, .6) * .6)], .08, (fente, 5, .55))] + [(bloc((i * l, j * p, z + h / 2 + 4), (9, 9, h / 2 + 6), 4), "#B08C5C", .08, (lambda x, y, zz: np.clip(.65 + .3 * bruit(x, y, zz, (5, 5, 40)), 0, 1), 4, .4)) for i in (-1, 1) for j in (-1, 1)]


def coques_en_casier():
    """Le stock, bien rangé dans sa cagette : la plus fraîche est sur le dessus."""
    s = socle(36, 500, 400); g = lambda L, a, c="#F3E6CB", d="#B99A6E": prendre("i:coquillage", large=L, c1=c, c2=d, angle=a); m = cagette(54, 66, 46); sculpter(s, m, (-160, 160, -80, 130), graine=2)
    for x, y, L, a, c in ((-46, 40, 60, 34, "#E7CFA8"), (52, 50, 60, -30, "#F3E6CB"), (4, 66, 66, 4, "#EAD6B4"), (-58, 20, 58, 20, "#F3E6CB"), (60, 26, 58, -18, "#E7CFA8"), (-28, 22, 66, 14, "#F6EBD4"), (30, 24, 66, -12, "#EBD8B6"), (0, 84, 62, -10, "#F8F0DE"), (2, 6, 60, 2, "#F8F0DE")): s.pose(g(L, a, c), x, y, .4)
    devant = socle(36, 500, 400); sculpter(devant, [(limiter(f[0], lambda x, y, z: 30 - np.maximum(x + 14, y)), *f[1:]) for f in m], (-160, 160, -80, 130), graine=2); s.im.alpha_composite(devant.im); return fini(s)


# ---------------------------------------------------------------------------------------------------------------------
# Les communs, à ses couleurs
# ---------------------------------------------------------------------------------------------------------------------
def cadrer(s, modele):
    """Ce qui se suit en file garde le pied de son modèle."""
    o = s.im.crop(s.im.getbbox()) if isinstance(s, Scene) else s; p, b = appui(modele); o.info["pied"] = f"{p / modele.width:.4f} {b / modele.width:.4f}"; return o


def carre(fond, dessus=(), eau=False):
    """Un carré de culture en bois flotté : son fond, puis ce qui y pousse."""
    s = Scene(500, 560); s.oy = 400; h = 62; X, Y = 86, 114; plein = bloc((0, 0, 24), (X - 13, Y - 13, 22), 2); sol = plein if eau else bosseler(plein, 4, 13)
    return sculpter(s, cagette(X, Y, h, "#B9A27E") + [(sol, *fond), *dessus], (-190, 190, -110, 260), graine=3, clair=.12)


def culture_oeillet():
    """Un œillet de marais salant : l'eau, le sel en tas, et le râteau du paludier."""
    eau = [["#79B4C2", ("#D8EEF0", lambda x, y, z: seuil(np.sin(x / 9 + 1.4 * bruit(x, y, z, 30)) + bruit(x, y, z, 24, 2), 1.35, .5) * .7), ("#F7FBFA", lambda x, y, z: seuil(np.maximum(np.abs(x) / 78, np.abs(y) / 106) + .05 * bruit(x, y, z, 12), .93, .05))], .9]
    tas = lambda x, y, r, h, k: (bosseler(limiter(lambda a, b, c: (np.hypot(a - x, b - y) - r * np.clip(1 - (c - 40) / h, 0, 1) ** .85) * .6, lambda a, b, c: 38 - c, lambda a, b, c: c - 38 - h), 2.6, 12, k), [SEL, ("#B9D3DE", lambda a, b, c: seuil(bruit(a, b, c, 14, k) - (c - 40) / h, .3, .7) * .7)], .4, (terrasses(10, k), 3, .10))
    a, b = (30, 40, 58), (-70, -96, 158); s = carre(eau, [tas(-26, 30, 46, 78, 1), tas(30, -34, 52, 92, 2), tas(36, 74, 34, 52, 3), (boudin(a, b, 5, 4.4), "#C79A62", .2), (pivoter(bloc((30, 40, 52), (30, 5, 10), 3), 40, 2, (30, 40, 0)), "#A97C48", .1)], True)
    etoiles(s, (46, 150, 50), (-40, 112, 40)); return cadrer(s, prendre("culture"))


def culture_pompons():
    """Un carré de pompons, bientôt mûrs."""
    s = carre([["#6E5442", ("#8C6E55", lambda x, y, z: seuil(bruit(x, y, z, 9), .6, .6))], .02]); r = random.Random(4)
    for i, (x, y, h, d, c) in enumerate(((-52, -76, 80, 66, BRIQUE), (-56, -4, 60, 62, LAINE), (-52, 66, 66, 64, "#DDA63A"), (36, -72, 56, 62, MER), (40, 0, 62, 66, BRIQUE), (36, 70, 50, 60, LAINE))):
        u, v = ecran(x, y, 46); filet(s, [(u, v), (u + 5, v + h * .5), (u + 1, v + h)], "#6E9A5C", 8, 6)
        for k in (-1, 1): filet(s, [(u + 2, v + h * .16), (u + k * 16, v + h * .34), (u + k * 25, v + h * .28)], "#83B06C", 12, 4, .2)
        s.pose(pompon(d, c, i + 1, 1000, .62 if c == LAINE else .4), u + 1, v + h, .4, "centre")
    return cadrer(s, prendre("culture"))


def culture_salee():
    """Poireaux et salades de pré salé, givrés de sel."""
    m = taille(prendre("culture"), 1.25); return cadrer(saupoudrer(changer(changer(m, "vert", "#7FA98A"), "brun", "#B9A27E", .8), "#FFFFFF", .85, 2, 3), m)


def bout_de_laine(s, x, y, d, k=1, fil=False):
    """Une touffe de laine restée accrochée, avec parfois un fil rouge."""
    for u, v, q in ((-.26, -.10, .72), (.28, -.16, .66), (.02, .14, .84)): s.pose(flocon(round(d * q), LAINE, k), x + u * d, y + v * d, .28, "centre")
    if fil: filet(s, [(x + d * .1, y - d * .1), (x + d * .3, y - d * .5), (x + d * .12, y - d * .8), (x + d * .26, y - d * 1.15)], BRIQUE, d * .10, d * .07, corde=5)


def cloture_laine():
    """La barrière en bois flotté, où chaque mouton a laissé un peu de son pull."""
    m = prendre("cloture"); s = Scene(m.width + 40, m.height + 80); s.pose(saupoudrer(changer(m, "brun", "#B3A48E"), "#FFFFFF", .7, 3, 4), 0, 0, 0); W, H = m.size
    for i, (x, y, d) in enumerate(((.33, .43, 88), (.70, .31, 80), (.945, .55, 66), (.07, .74, 66))): bout_de_laine(s, (x - .5) * W, (1 - y) * H, d, i + 1, i == 0)
    return cadrer(s, m)


def cloture_bonnets():
    """La même en hiver : un bonnet par piquet."""
    m = prendre("cloture"); W, H = m.size; s = Scene(W + 40, H + 80); l = ((.80, .29, 118, BRIQUE, LAINE), (.63, .325, 86, MER, "#DDA63A"), (.478, .355, 82, LAINE, BRIQUE), (.337, .395, 84, "#7FA98A", LAINE), (.163, .375, 116, BRIQUE, LAINE)); p = np.asarray(changer(m, "brun", "#B3A48E")).copy()
    for x, y, L, *_ in l: p[:int((y - .13) * H), int(x * W - L * .56):int(x * W + L * .56), 3] = 0
    s.pose(Image.fromarray(p, "RGBA"), 0, 0, 0)
    for x, y, L, c, d in l: s.pose(prendre("h:bonnet-avant", large=L, c1=c, c2=d, angle=8), (x - .5) * W + 4, (1 - y) * H, .4)
    return cadrer(s, m)


def haie_laineuse():
    """La haie où l'on se gratte en passant : du sel dessus, de la laine partout."""
    m = taille(prendre("haie"), 1.25); s = Scene(m.width + 40, m.height + 80); s.pose(saupoudrer(changer(m, "vert", "#83A880"), "#FFFFFF", 1., 2, 3), 0, 0, 0); W, H = m.size
    for i, (x, y, d) in enumerate(((.14, .50, 44), (.47, .47, 54), (.82, .30, 44), (.62, .70, 34), (.36, .82, 36))): bout_de_laine(s, (x - .5) * W, (1 - y) * H, d, i + 1, i == 1)
    return cadrer(s, m)


def tete_de_mouton(s, x, y, r, k=0):
    """Une tête de mouton qui regarde vers nous."""
    c = pt(x, y, 0); T = lambda u, v, w: tuple(a + b for a, b in zip(c, pt(u * r, v * r, w * r))); sculpter(s, [(bosseler(bille(T(0, .30, -.25), (r * .92, r * .92, r * .80)), r * .07, r * .3, k), LAINE, .03, (boucles(r * .15, k), r * .20, .5)), (fondre(r * .3, bille(T(0, -.12, .75), r * .56), bille(T(0, -.52, 1.0), r * .40)), NOIR, .3), (bosseler(bille(T(0, .62, .75), (r * .46, r * .46, r * .34)), r * .06, r * .25, k + 1), LAINE, .03, (boucles(r * .14, k), r * .18, .5)), (unir(*[boudin(T(q * .56, .10, .6), T(q * 1.16, -.10, .5), r * .17, r * .12) for q in (-1, 1)]), NOIR, .3)], (x - r * 1.6, x + r * 1.6, y - r * 1.5, y + r * 1.5), graine=k)
    for q in (-1, 1): s.pose(boule(round(r * .30), "#FFFDF4", .6), x + q * r * .25, y - r * .02, .2, "centre"); s.pose(boule(round(r * .15), "#241C1A", .9), x + q * r * .22 - r * .03, y - r * .05, 0, "centre")
    filet(s, [(x - r * .16, y - r * .62), (x, y - r * .70), (x + r * .16, y - r * .62)], "#8E7C76", r * .06, ombre=0)


def haie_curieuse():
    """La même, avec quelqu'un qui surveille le chemin."""
    m = taille(prendre("haie"), 1.25); s = Scene(m.width + 40, m.height + 120); W, H = m.size; tete_de_mouton(s, -.24 * W, .80 * H, 42, 2); s.pose(saupoudrer(changer(m, "vert", "#83A880"), "#FFFFFF", 1., 5, 3), 0, 0, .3); bout_de_laine(s, .30 * W, .60 * H, 44, 3); return cadrer(s, m)


def mur_sale():
    """Le muret passé à la chaux, sous sa croûte de sel."""
    m = prendre("mur-pierres"); W, H = m.size; s = Scene(W + 60, H + 120); p = np.asarray(m).astype(np.float32); h, q, _ = _tsv(p[..., :3]); herbe = ndi.gaussian_filter(((h > 40) & (h < 170) & (q > .30) & (np.mgrid[:H, :W][0] / H > .80 - .42 * np.mgrid[:H, :W][1] / W)).astype(np.float32), 1.2)
    pierre = np.asarray(regler(teinter(m, "#E4E9E6", .72), 1.12)).copy(); pierre[..., 3] = pierre[..., 3] * (1 - np.clip(herbe * 1.6, 0, 1)); s.pose(changer(m, "vert", "#7FA07C"), 0, 0, 0).pose(napper(Image.fromarray(pierre, "RGBA"), SEL, .07, .10, 4), 0, 0, 0); X = lambda x, y: ((x - .5) * W, (1 - y) * H)
    p = [cube(pt(*X(x, y), 0), r, a, i) for i, (x, y, r, a) in enumerate(((.17, .455, 19, 20), (.255, .40, 13, 55), (.44, .275, 21, 35), (.52, .235, 12, 10), (.70, .125, 17, 62), (.215, .90, 14, 30), (.44, .80, 11, 70)))]; sculpter(s, p, (-W / 2, W / 2, 0, H), graine=6, grain=.05, clair=.14); return cadrer(s, m)


def torche_tricotee():
    """Une torche qui a mis ses jambières."""
    t = taille(teinter(prendre("torche"), "#5F7480", .35), 1.25); s = Scene(300, 560); s.pose(t, 0, 0, 0); u = lambda x, y, z: np.arctan2(y, x) * 14 / 6.2832 + 50; sculpter(s, [(rondin((0, 0, 166), 17, 76, 9), [BRIQUE, (LAINE, lambda x, y, z: 1. * ((rang(u(x, y, z), z / 9) % 6) < 3))], .02, (lambda x, y, z: jersey(u(x, y, z), z / 9), 7, .5))] + [(anneau((0, 0, h), 15, 8), LAINE, .02, (lambda x, y, z: cotes(np.arctan2(y, x) * 2.4), 5, .5)) for h in (92, 238)], (-40, 40, 40, 240)); return cadrer(s, t)


def guichet():
    """Un guichet fermé dans une montagne de sel : le distributeur de tickets, et une chaise pour attendre."""
    s = socle(76, 900, 700); tas = lambda r, h, cx, cy, k: bosseler(limiter(lambda x, y, z: (np.hypot(x - cx, y - cy) - r * np.clip(1 - z / h, 0, 1) ** .80) * .62, lambda x, y, z: -z, lambda x, y, z: z - h), 6, 30, k); a = -42; T = lambda f: pivoter(f, a)
    porte = lambda l, h, f, bas=-6: T(lambda x, y, z: np.maximum(arche(l, h, bas)(x, z), np.maximum(y - f, -y))); mont = fondre(40, tas(176, 292, -30, -30, 1), tas(110, 150, 70, -96, 2), tas(104, 128, -110, 60, 3))
    p = [(creuser(mont, porte(66, 176, 200, 0)), [SEL, ("#B9D3DE", lambda x, y, z: seuil(bruit(x, y, z, 34, 9) - z / 150 + .4, .3, .9) * .75)], .35, (terrasses(24, 1), 4, .10)), (creuser(porte(70, 180, 104), porte(52, 162, 300, 58)), "#A9794A", .1, (veines("", 2, 1), 4, .4)), (porte(54, 164, 92, 50), [BRIQUE, (LAINE, lambda x, y, z: 1. * ((z / 19) % 1 < .5))], .15, (lambda x, y, z: np.abs(np.sin(z / 19 * np.pi * 2)) ** .5, 4, .4)), (T(bloc((0, 116, 56), (78, 24, 6), 4)), "#C79A62", .15), (T(bille((36, 122, 70), (14, 14, 12))), LAITON, 1.), (T(bille((36, 122, 83), 4)), LAITON, 1.)]
    x, y = -16, 178; D = lambda f: pivoter(f, a, 2, (x, y, 0)); p += [(unir(boudin((x, y, 0), (x, y, 90), 7), rondin((x, y, 3), 25, 5, 3)), NUIT, .3), (D(bloc((x, y, 116), (27, 18, 33), 9)), BRIQUE, .8), (D(bloc((x, y + 18, 104), (17, 3, 4), 1)), NOIR, .1), (D(lambda X, Y, Z: np.maximum(np.maximum(np.abs(X - x) - 13, np.abs(np.hypot(Y - y - 18, Z - 82) - 22) - 1.8), y + 18 - Y)), "#FFFDF4", .3)]
    x_, y_ = 176, 2; C = lambda x, y, z: (x_ + x, y_ + y, z); w = "#C08A52"; R = lambda f: pivoter(f, -150, 2, (x_, y_, 0)); p += [(R(unir(*[boudin(C(i * 27, j * 27, 0), C(i * 23, j * 23, 58), 5.5) for i in (-1, 1) for j in (-1, 1)])), w, .2), (R(bloc(C(0, 0, 63), (32, 32, 6), 5)), BRIQUE, .05, (lambda x, y, z: jersey(x / 9 + 60, y / 9 + 60), 5, .4)), (R(unir(*[boudin(C(i * 26, 28, 62), C(i * 28, 38, 142), 5.5) for i in (-1, 1)], *[boudin(C(-27, 32 + k * 4, 98 + 28 * k), C(27, 32 + k * 4, 98 + 28 * k), 7) for k in (0, 1)])), w, .2)]
    sculpter(s, p, (-280, 280, -140, 300), graine=7, grain=.06, clair=.13); etoiles(s, (-34, 232, 70), (84, 128, 54), (-126, 70, 50)); return fini(s)


RECETTES = {"pres-sales-tricottage": tricottage, "pres-sales-tricottage~2": tricottage_pull, "pres-sales-tricottage~3": tricottage_pelote, "pres-sales-compte-moutons": compte_moutons, "pres-sales-tres-gros-sel": tres_gros_sel, "pres-sales-tres-gros-sel~2": tres_gros_sel_balance,
            "pres-sales-pin-de-sel": pin_de_sel, "pres-sales-pin-de-sel~2": pain_de_sel, "pres-sales-pin-de-sel~3": pin_echarpe, "pres-sales-foin-de-non-recevoir~2": foin_bras_croises, "pres-sales-foin-de-non-recevoir~3": foin_sens_interdit, "pres-sales-moutons-de-poussiere~2": moutons_a_la_file, "pres-sales-coques-en-stock~2": coques_en_casier,
            "pres-sales--culture": culture_oeillet, "pres-sales--culture~2": culture_pompons, "pres-sales--culture~3": culture_salee, "pres-sales--cloture": cloture_laine, "pres-sales--cloture~2": cloture_bonnets, "pres-sales--haie": haie_laineuse, "pres-sales--haie~2": haie_curieuse, "pres-sales--mur-pierres": mur_sale, "pres-sales--torche": torche_tricotee,
            "secret-pres-sales-guichet": guichet}
