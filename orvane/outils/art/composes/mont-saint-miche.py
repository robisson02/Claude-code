"""Le Mont-Saint-Miche : croûte dorée, mie pâle, farine partout, le vert-de-gris des cloches et le bleu des moules."""
from composer import *
from composer import _bruit, _grain, _lisse, _rampe, _relief, _tsv
from scipy.interpolate import CubicSpline
from scipy.spatial import cKDTree
from atlas import appui


def _de(zone, *noms):
    """Emprunte les outils d'un autre pays."""
    s = importlib.util.spec_from_file_location("outils_" + zone.replace("-", "_"), os.path.join(ICI, "composes", zone + ".py")); m = importlib.util.module_from_spec(s); s.loader.exec_module(m); return [getattr(m, n) for n in noms]


ramure, eclat = _de("foret-noire", "ramure", "eclat")
ecran, socle, matiere, quad, a_part, coller, pave, sur, rondelle, decoupe, tourner = _de("friches-cassees", "ecran", "socle", "matiere", "quad", "a_part", "coller", "pave", "sur", "rondelle", "decoupe", "tourner")
tartine, baguette, coulis, cadrer = _de("causses-croutes", "tartine", "baguette", "coulis", "cadrer")

CROUTE, CUITE, MIE, FARINE, LEVAIN, CORDE = "#C58A3F", "#7E4520", "#F2DFB6", "#FFF8E8", "#F4E8CC", "#D2B27E"
VERDET, MOULE, NACRE, JAUNE, CIRE, BOIS, BLE, CHAIR = "#5E9C94", "#2C3B62", "#C3D2E6", "#F7A41E", "#B8322B", "#9A7852", "#E2B04A", "#F0A05C"


# ------------------------------------------------------------------------------------------------ Les outils du pays
def lisser(P, n=14):
    """Une courbe fermée et souple par les points donnés."""
    P = np.array(P, float); a, b, c, d = np.roll(P, 1, 0), P, np.roll(P, -1, 0), np.roll(P, -2, 0); return [tuple(.5 * (2 * b[i] + (c[i] - a[i]) * t + (2 * a[i] - 5 * b[i] + 4 * c[i] - d[i]) * t * t + (3 * b[i] - a[i] - 3 * c[i] + d[i]) * t ** 3)) for i in range(len(P)) for t in np.arange(n) / n]


def piece(P, couleur, rayon=.30, graine=1, grain=.06, souple=True, brillant=0.0, trait=2, lum=1.0):
    """Une matière bombée à la forme voulue : le contour (x, y), le pied à y = 0. À poser à x = 0."""
    P = lisser(P) if souple else P; X = max(abs(x) for x, _ in P) + 4; Y = max(y for _, y in P) + 4; W, H = int(2 * X), int(Y); g = Image.new("L", (W * 2, H * 2)); ImageDraw.Draw(g).polygon([(2 * (x + X), 2 * (Y - y)) for x, y in P], fill=255); a = np.asarray(g.resize((W, H), Image.LANCZOS))
    l = _relief(np.pad(a > 128, 3), W * rayon)[3:-3, 3:-3] * lum; l = l + brillant * np.clip(l - 1.02, 0, .3) * 3; im = Image.fromarray(np.dstack([_rampe(rvb(couleur), np.clip(l * _grain(H, W, graine, grain), 0, 2)), a]).clip(0, 255).astype(np.uint8), "RGBA"); return contourner(im, trait) if trait else im


def tour(profil, couleur, k=.34, creux=None, brillant=.30, graine=1, grain=.08, cotes=0, rond=5):
    """Un objet tourné (coquetier, poteau, bol) : profil = [(rayon, hauteur)…] du bas vers le haut ; couleur : une, ou [(à partir de telle hauteur, couleur)…] ; creux : la couleur du dedans, ou « vide » pour n'avoir que le devant ; cotes : des cannelures."""
    P = np.array(profil, float); q = np.r_[0, np.cumsum(np.hypot(*np.diff(P, axis=0).T))]; t = np.linspace(0, q[-1], int(q[-1] * 1.4) + 2); R, Z = (ndi.gaussian_filter1d(np.interp(t, q, P[:, i]), rond, mode="nearest") for i in (0, 1)); dR, dZ = np.gradient(R), np.gradient(Z); e = np.maximum(np.hypot(dR, dZ), 1e-6); nr, nz = dZ / e, -dR / e
    b = k * R[0]; W, H = int(2 * R.max()) + 6, int((Z + k * R).max() + b) + 6; y, x = np.mgrid[0:H, 0:W]; u = x - W / 2; v = H - 3 - b - y; L = np.zeros((H, W)); A = np.zeros((H, W), bool); Q = np.zeros((H, W))
    for r, z, n, m in zip(R, Z, nr, nz):
        i0, i1 = max(0, int(H - 3 - b - z - k * r) - 1), min(H, int(H - 3 - b - z + k * r) + 2); c, f = u[i0:i1] / max(r, .5), -(v[i0:i1] - z) / max(k * r, .5); d = c * c + f * f <= 1
        l = .62 + (-.44 * c + .28 * f) * max(n, 0) + .50 * m + brillant * np.exp(-((c + .45) / .15) ** 2) * max(n, 0) * (f > 0) + (.10 * np.cos(np.arctan2(f, c) * cotes) * max(n, 0) if cotes else 0); L[i0:i1] = np.where(d, l, L[i0:i1]); A[i0:i1] |= d; Q[i0:i1] = np.where(d, z, Q[i0:i1])
    l = np.clip(L * _grain(H, W, graine, grain), .08, 2); C = [(-1, couleur)] if isinstance(couleur, str) else couleur; o = _rampe(rvb(C[0][1]), l); al = np.clip(ndi.gaussian_filter(A.astype(np.float32), .7), 0, 1)
    for z, c in C[1:]: o = np.where((Q >= z)[..., None], _rampe(rvb(c), l), o)
    if creux: r, z = R[-1] * .90, Z[-1]; c, f = u / r, -(v - z) / (k * r); w = np.clip((1 - np.hypot(c, f)) * k * r, 0, 1)
    if creux == "vide": al = al * (1 - w) * (v < z)
    elif creux: o = o * (1 - w[..., None]) + _rampe(rvb(creux), np.clip(.62 - .34 * f + .26 * c, .1, 1.3)) * w[..., None]
    return contourner(Image.fromarray(np.dstack([o, al * 255]).clip(0, 255).astype(np.uint8), "RGBA"), 2)


def crouter(im, c=None, cuit=.5, fentes=.5, farine=.6, graine=1, pas=.13):
    """La croûte du pays : elle garde les bosses de l'image (et ses couleurs, sans c), brunit par plaques, se craquelle par endroits, et la farine se pose dessus."""
    p = np.asarray(im).astype(np.float32).copy(); L = p[..., :3] @ LUM; H, W = L.shape; plein = p[..., 3] > 128; l = np.clip(L / max(float(L[plein].mean()), 25), 0, 2); g = np.random.default_rng(graine); n = lambda e: (lambda v: v / v.std())(ndi.gaussian_filter(g.standard_normal((H, W)), e)); d = max(W, H) * pas
    base = _rampe(rvb(c), l) if c else p[..., :3]; k = (_lisse(-.3, 1.6, n(d * .55)) * cuit)[..., None]; y, x = np.mgrid[0:H, 0:W]; e = cKDTree(g.uniform((-d, -d), (W + d, H + d), (int((W + 2 * d) * (H + 2 * d) / d ** 2 * 1.1), 2))).query(np.c_[(x + n(d * .2) * d * .16).ravel(), (y + n(d * .2) * d * .16).ravel()], k=2)[0]; f = ((e[:, 1] - e[:, 0]) / d).reshape(H, W); ici = _lisse(-.5, .5, n(d * .8))
    z = 1 - fentes * ici * (1 - _lisse(.02, .10, f)) + fentes * .30 * ici * np.exp(-((f - .17) / .06) ** 2); p[..., :3] = (base * (1 - k) + _rampe(rvb(CUITE), l) * k) * z[..., None]; return saupoudrer(Image.fromarray(np.clip(p, 0, 255).astype(np.uint8), "RGBA"), FARINE, farine, graine, 3)


def trouer(im, n=26, graine=1, k=.035):
    """Les alvéoles de la mie : des trous ovales, sombres en haut, clairs en bas."""
    a = np.asarray(im).astype(np.float32).copy(); H, W = a.shape[:2]; y, x = np.mgrid[0:H, 0:W]; r = np.random.default_rng(graine); l = np.ones((H, W))
    for _ in range(n): q = max(H, W) * k * r.uniform(.5, 1.7); u, v = (x - W * r.uniform(.04, .96)) / q, (y - H * r.uniform(.04, .96)) / (q * .72); d = np.hypot(u, v); l *= 1 - np.clip(1.25 - d, 0, 1) * (.34 - .20 * np.clip(v, -1, 1)); l *= 1 + .08 * np.exp(-((d - 1.3) / .2) ** 2) * (v > 0)
    a[..., :3] *= np.stack([l ** .7, l, l ** 1.5], -1); return Image.fromarray(a.clip(0, 255).astype(np.uint8), "RGBA")


def courber(s, im, pts, large, ombre=.36, lames=0, pale="#F4D79C"):
    """Couche une image debout le long d'une courbe (de son pied vers son bout) et lui refait la lumière du haut à gauche : baguettes en arc, en poutre, épis penchés. lames : les entailles pâles du boulanger."""
    q = np.array(pts, float); u = np.arange(len(q)); v = np.linspace(0, len(q) - 1, (len(q) - 1) * 70 + 1); p = CubicSpline(u, q, bc_type="natural")(v) if len(q) > 2 else q[0] + (q[1] - q[0]) * v[:, None]; X, Y = s.ox + p[:, 0], s.oy - p[:, 1]; tx, ty = np.gradient(X), np.gradient(Y); n = np.maximum(np.hypot(tx, ty), 1e-6); tx, ty = tx / n, ty / n; T = np.r_[0, np.cumsum(np.hypot(np.diff(X), np.diff(Y)))]; R = large / 2
    x0, y0, x1, y1 = max(0, int(X.min() - R) - 3), max(0, int(Y.min() - R) - 3), min(s.im.width, int(X.max() + R) + 4), min(s.im.height, int(Y.max() + R) + 4); y, x = np.mgrid[y0:y1, x0:x1]; i = cKDTree(np.c_[X, Y]).query(np.c_[x.ravel(), y.ravel()])[1]; dx, dy = x.ravel() - X[i], y.ravel() - Y[i]; a = (dy * tx[i] - dx * ty[i]) / R; t = (T[i] + dx * tx[i] + dy * ty[i]) / T[-1]
    w = np.asarray(im).astype(np.float32); H, W = w.shape[:2]; c = np.array([(a * .5 + .5) * (W - 1), (1 - t) * (H - 1)])[::-1]; o = np.stack([ndi.map_coordinates(w[..., j], c, order=1, cval=0) for j in range(4)], -1); m = w[..., 3] > 128; L = w[..., :3] @ LUM; f = ndi.gaussian_filter1d((L * m).sum(0) / np.maximum(m.sum(0), 1), W * .22, mode="nearest"); f = np.clip(f / f.mean(), .7, 1.3) ** .7
    neuf = .80 + .40 * a * (.6 * ty[i] - .8 * tx[i]) + .28 * np.sqrt(np.clip(1 - a * a, 0, 1)); o[:, :3] *= (neuf / f[np.clip(c[1].astype(int), 0, W - 1)]).clip(.4, 1.7)[:, None]
    for j in range(lames): e = T[-1] / (lames + .7); U = t * T[-1] - e * (j + .85); p, q = U * .906 + a * R * .423, a * R * .906 - U * .423; k = np.hypot(p / (e * .56), q / (R * .34)); o[:, :3] *= np.where((k >= 1) & (k < 1.30), .70, 1)[:, None]; d = k < 1; o[d, :3] = _rampe(rvb(pale), (neuf * (.95 + .07 * np.sin(p * .55)) - .20 * k * (q > 0))[d])
    im = Image.fromarray(o.reshape(y.shape + (4,)).clip(0, 255).astype(np.uint8), "RGBA"); return s.pose(contourner(im, 2), (x0 + x1) / 2 - s.ox, s.oy - (y0 + y1) / 2, ombre, "centre")


def croquer(s, x, y, r, vers=45, n=3, fond=20, graine=1, mie=MIE):
    """Un coup de dents dans ce qui est déjà sur la scène, autour de (x, y) : n bosses en moins, et la mie qu'on voit dedans. vers : d'où venait la bouche, en degrés."""
    a = np.asarray(s.im).astype(np.float32).copy(); H, W = a.shape[:2]; X0, X1, Y0, Y1 = (int(v) for v in (max(0, s.ox + x - 3 * r), min(W, s.ox + x + 3 * r), max(0, s.oy - y - 3 * r), min(H, s.oy - y + 3 * r))); b = a[Y0:Y1, X0:X1]; Y, X = np.mgrid[Y0:Y1, X0:X1]; u, v = X - s.ox - x, s.oy - y - Y; c, d = math.cos(math.radians(vers)), math.sin(math.radians(vers)); p, q = u * c + v * d, v * c - u * d; h = r / n
    def trou(e, k=1.0): return ((p > e) & (np.abs(q) < r * k)) | np.any([np.hypot(p - e, q - (i - (n - 1) / 2) * 2 * h) < h * 1.16 * k for i in range(n)], 0)
    G, R = trou(0), trou(fond, .93); al = b[..., 3] > 100; m = G & ~R & al; j = ndi.distance_transform_edt(G); t = ndi.gaussian_filter(np.random.default_rng(graine).standard_normal(G.shape), 2.6); t = _lisse(.9, 1.6, t / t.std()); l = (.74 + .40 * np.clip(j / fond, 0, 1) - .40 * t) * _grain(*G.shape, graine, .08)
    w = (m & (j > 4))[..., None]; o = np.where(m[..., None], _rampe(rvb(CUITE), np.full(G.shape, .75)), b[..., :3]); o = np.where(w, _rampe(rvb(mie), np.clip(l, 0, 2)), o); bord = np.clip(2.6 - ndi.distance_transform_edt(~R), 0, 1) * al; b[..., :3] = o * (1 - .72 * bord[..., None]); b[..., 3] *= 1 - ndi.gaussian_filter(R.astype(np.float32), .7); a[Y0:Y1, X0:X1] = b; s.im = Image.fromarray(a.clip(0, 255).astype(np.uint8), "RGBA"); return s


def laisses(im, *niveaux, force=.85, courbe=.07, graine=1):
    """Les traits de farine que la marée a laissés : (à quelle part de la hauteur, épaisseur)…"""
    a = np.asarray(im).astype(np.float32).copy(); H, W = a.shape[:2]; y, x = np.mgrid[0:H, 0:W]; u = x / W * 2 - 1; g = ndi.gaussian_filter(np.random.default_rng(graine).standard_normal((H, W)), (2, 5)); g = np.clip(.75 + .45 * g / g.std(), 0, 1)
    for j, (f, e) in enumerate(niveaux): d = y - H * (f - courbe * u ** 2 + .02 * (_bruit(W, max(9, W // 9), graine + j)[x] - .5)); a[..., :3] *= (1 - .16 * ((d > 0) & (d < e * 5)) * np.exp(-np.clip(d, 0, None) / (e * 2)))[..., None]; w = (np.exp(-np.clip(np.abs(d) - e * .3, 0, None) ** 2 / (e * .55) ** 2) * g * force)[..., None]; a[..., :3] = a[..., :3] * (1 - w) + rvb(FARINE) * w
    return Image.fromarray(a.clip(0, 255).astype(np.uint8), "RGBA")


def grignes(pas=96, long=40, large=15, pente=.55):
    """Les coups de lame du boulanger (motif de ramure) : pâles dedans, un bord relevé."""
    c, s = math.cos(pente), math.sin(pente)
    def f(a, t, l): u = np.mod(t, pas) - pas / 2; p, q = u * c + a * s, a * c - u * s; e = np.hypot(p / long, q / large); return np.where(e < 1, 1.58 + .10 * np.sin(p * .6) - .22 * q / large, np.where(e < 1.32, l * .66, l))
    return f


def sol(nom, x0=0, y0=0, x1=1, y1=1, l=300):
    """Un morceau d'un sol peint du pays, à plaquer sur un mur."""
    im = tranche(Image.open(os.path.join(IMAGES, "sols", f"mont-saint-miche-{nom}.png")).convert("RGBA"), x0, y0, x1, y1); return im.resize((l, round(l * im.height / im.width)), Image.LANCZOS)


@functools.lru_cache(None)
def mousse(l, h, n=24, graine=1, c=LEVAIN):
    """Un bourrelet de levain qui mousse : des bulles fondues ensemble."""
    W, H = int(l), int(h); y, x = np.mgrid[0:H, 0:W]; r = random.Random(graine); Z = np.full((H, W), -1e9); L = np.zeros((H, W))
    for i in range(n):
        q = H * r.uniform(.17, .34); a = math.pi * ((i + r.random()) / n * 1.3 - .15); cx, cy = W / 2 + (W / 2 - q - 1) * math.cos(a), max(q + 1, H - q - 1 - (H * .34) * (1 - max(0, math.sin(a))) - H * .30 * r.random() ** 2); u, v = (x - cx) / q, (y - cy) / q; d = 1 - u * u - v * v; w = np.sqrt(np.clip(d, 0, 1)); z = np.where(d > 0, q * w + cy * 1.2, -1e9)
        L = np.where(z > Z, .66 + .44 * (-.45 * u - .62 * v + .60 * w) + .5 * np.exp(-(((u + .34) / .20) ** 2 + ((v + .42) / .15) ** 2)), L); Z = np.maximum(Z, z)
    return contourner(Image.fromarray(np.dstack([_rampe(rvb(c), np.clip(L, 0, 2)), (Z > -1e8) * 255.]).clip(0, 255).astype(np.uint8), "RGBA"), 2)


@functools.lru_cache(None)
def balane(d): return tour([(d * .50, 0), (d * .42, d * .16), (d * .24, d * .46)], "#EDE3CE", .42, "#4A3526", .1, 3, .10, 9, rond=2)


def rider(im, force=1.0, k=1.0):
    """Les petites vagues que la marée laisse dans la farine."""
    a = np.asarray(im).astype(np.float32).copy(); H, W = a.shape[:2]; r = np.asarray(sol("farine", l=round(420 * k)).convert("L")).astype(np.float32); r = np.tile(r, (H // r.shape[0] + 1, W // r.shape[1] + 1))[:H, :W]; a[..., :3] *= (1 + force * (r / r.mean() - 1))[..., None]; return Image.fromarray(a.clip(0, 255).astype(np.uint8), "RGBA")


@functools.lru_cache(None)
def butte(l, h, c="#F8EACB", graine=1):
    """Un tas de farine, avec ses petites vagues."""
    return rider(tour([(l * .5, 0), (l * .46, h * .10), (l * .34, h * .40), (l * .20, h * .78), (l * .08, h * .97), (1, h)], c, .34, None, .04, graine, .05, 7, rond=6), 1.5, .8)


@functools.lru_cache(None)
def coquille(h, c=MOULE):
    """Une moule fermée, pointue du pied, et son liseré clair."""
    P = [(0, 0), (0, 0), (.17, .10), (.31, .40), (.28, .74), (.07, 1), (-.15, .94), (-.27, .66), (-.20, .24)]; s = Scene(int(h * 2), int(h * 2) + 60); s.pose(piece([(x * h, y * h) for x, y in P], c, .26, 3, .14, brillant=1.0), 0, 0, 0)
    for k in (.42, .66): fil(s, [(-.24 * h * k - .02 * h, h * k * .95), (.02 * h, h * (k + .14)), (.27 * h * k + .02 * h, h * k * .98)], "#4E6194", max(2, h * .025))
    return s.rendu()


@functools.lru_cache(None)
def fleche(h=200, y1=.425):
    """Une flèche de l'abbaye, prise à la grande porte."""
    p = prendre("mont-saint-miche-porte-voix"); m = Image.new("L", p.size); ImageDraw.Draw(m).polygon([(x * p.width, y * p.height) for x, y in ((.80, .10), (.85, .10), (.875, .24), (.92, .24), (.92, .32), (.905, .335), (.903, y1), (.752, y1), (.752, .335), (.735, .32), (.735, .24), (.785, .235))], fill=255)
    a = np.asarray(p).copy(); a[..., 3] = np.minimum(a[..., 3], np.asarray(m)); o = Image.fromarray(a, "RGBA"); o = o.crop(o.getbbox()); return taille(o, h / o.height)


@functools.lru_cache(None)
def miche(large, haut=None, c="#B8742C", graine=1, cuit=.5, fentes=.5, farine=.5, nom="i:pain-rond"):
    """Une miche de l'icône, plus cuite, craquelée, farinée."""
    im = prendre(nom, large=large, c1=c); return teinter(crouter(taille(im, (haut or im.height) / im.height, 1), None, cuit, fentes, farine, graine), CROUTE, .30)


@functools.lru_cache(None)
def coupe(l, h, angle=0, graine=1, n=16):
    """Une tranche ronde ou ovale : la croûte autour, la mie et ses trous dedans."""
    O = lambda k: [(l / 2 * k * math.cos(t), h / 2 + h / 2 * k * math.sin(t)) for t in np.linspace(0, 2 * math.pi, 48, endpoint=False)]; s = Scene(int(l * 2) + 60, int(h * 2) + 80); s.pose(piece(O(1), CUITE, .12, 3, souple=False), 0, 0, 0)
    e = min(l, h) * .07; m = piece([(x * (1 - 2 * e / l), h / 2 + (y - h / 2) * (1 - 2 * e / h)) for x, y in O(1)], MIE, .09, graine, .04, False, trait=0); im = s.pose(trouer(m, n, graine, .055), 0, h / 2, 0, "centre").rendu(); return tourner(im, angle) if angle else im


def la(l, p, dx=0, dy=0, z=0):
    """Le coin du fond d'un pavé dont le coin de devant tombe en (dx, dy) à l'écran, puis monte de z."""
    x, y, z = socle(l, p, z); return x + dx * .7071 - dy * 1.4142, y - dx * .7071 - dy * 1.4142, z


def miettes(s, *l):
    """Ce qui est tombé en mangeant : (x, y, taille)…"""
    for i, (x, y, d) in enumerate(l): s.pose(eclat(d, MIE if i % 3 else CROUTE, i + d), x, y, .3)
    return s


# ------------------------------------------------------------------------------------------------ Les obstacles
def arc_goutant():
    """Un pilier de pain, sa flèche d'abbaye, et une baguette géante en guise d'arc-boutant : quelqu'un l'a goûtée."""
    s = Scene(); X, f = -54, sol("farine", l=200); pave(s, la(108, 108, X), 108, 108, 30, sol("croute", 0, 0, .6, .2), None, f); pave(s, la(88, 88, X, 7, 30), 88, 88, 214, sol("croute", .05, 0, .5, 1), sol("croute", .5, 0, .95, 1), f)
    t = a_part(s); courber(t, baguette(360, CROUTE, 66), [(-34, 214), (30, 232), (90, 194), (110, 104), (104, 2)], 66, lames=4); croquer(t, 126, 184, 38, 36, 3, 17, 3); coller(s, t, .45)
    pave(s, la(108, 108, X, 0, 238), 108, 108, 18, sol("croute", 0, .5, .6, .62), None, f); s.pose(fleche(176), X, 236, .4); return miettes(s, (62, 6, 22), (42, -8, 15), (74, -14, 17), (28, 2, 12))


def ogive():
    """Deux baguettes qui se tombent dans les bras : une ogive, avec sa cloche vert-de-gris."""
    s = Scene(); f = sol("farine", l=120)
    for k in (-1, 1): pave(s, la(62, 62, k * 82), 62, 62, 36, sol("croute", .1, .1, .5, .35), None, f)
    fil(s, [(0, 356), (0, 262)], CORDE, 8); s.pose(prendre("i:clochette", haut=150, c1=VERDET, c2="#C98A3A", angle=33), 0, 128, .4)
    for k in (1, -1):
        t = a_part(s); courber(t, baguette(420, CROUTE, 72), [(k * 86, 30), (k * 94, 140), (k * 66, 262), (-k * 14, 384)], 72, lames=5); croquer(t, 124, 206, 40, 8, 3, 17, 5) if k > 0 else None; coller(s, t, .42)
    for y in (330, 341): fil(s, [(-34, y + 8), (-2, y - 6), (34, y + 9)], CORDE, 9)
    return miettes(s, (104, -6, 16), (66, -14, 12), (122, -16, 11))


@functools.lru_cache(None)
def machoire(l, h):
    """Des dents de mie rassise, bien serrées dans une fente de la croûte."""
    s = Scene(l + 80, h + 120); s.pose(piece([(-l * .5, h * .66), (-l * .26, h * .92), (0, h), (l * .27, h * .92), (l * .5, h * .70), (l * .30, h * .14), (0, 0), (-l * .30, h * .10)], "#3B2013", .1, trait=3), 0, 0, 0); A = s.im.getchannel("A")
    for y0, n, d in ((h * .47, 6, 0), (h * .02, 5, 1)):
        for i in range(n): x = (i - (n - 1) / 2) * l * .84 / n; e = l * .40 / n; s.pose(piece([(-e, 0), (e, 0), (e * .98, h * .42), (-e * .98, h * .42)], (MIE, "#E8CD98")[(i + d) % 2], .30, i + 1, brillant=.3), x, y0 + h * .10 * (abs(x) / l * 2) ** 2, .5)
    m = Image.new("L", A.size); m.paste(A.filter(ImageFilter.MinFilter(3))); s.im.putalpha(m); return s.im.crop(s.im.getbbox())


def brise_croute():
    """Une miche énorme et butée : elle serre les dents, et chaque marée lui laisse un trait de farine."""
    s = Scene(); s.pose(laisses(miche(296, 268, graine=4, cuit=.75, fentes=.55), (.60, 7), (.71, 5)), 0, -8).pose(machoire(176, 62), 10, 58, 0, "centre").pose(prendre("i:algue", haut=92, c1=VERDET, c2="#8CC0A8"), -92, -14, .4)
    for x, y, d in ((92, 0, 34), (112, 18, 24), (70, -10, 26)): s.pose(balane(d), x, y, .4)
    return s


def brise_quignon():
    """Le quignon qui a eu le dernier mot : le couteau à pain s'est cassé dessus."""
    s = Scene(); c = prendre("o:couteau", haut=350, c1=CIRE, c2="#F0C878"); L, H = c.size; dent = [(0, .34 * H), (.25 * L, .30 * H), (.45 * L, .36 * H), (.70 * L, .29 * H), (L, .35 * H)]; pointe = decoupe(c, [(0, 0), (L, 0)] + dent[::-1]); s.pose(tourner(contourner(pointe.crop(pointe.getbbox())), 158), -88, 196, 0)
    t = a_part(s); t.pose(miche(300, 254, "#AE6A2A", 7, .7, .6), -26, -6, 0); a = np.asarray(t.im).copy(); y, x = np.mgrid[0:a.shape[0], 0:a.shape[1]]; a[..., 3] = np.where(x - t.ox > 58, 0, a[..., 3]); t.im = Image.fromarray(a, "RGBA"); coller(s, t, .4); s.pose(coupe(132, 232, 4, 5, 26), 62, 0, .3)
    m = decoupe(c, dent + [(L, H), (0, H)]); return miettes(s.pose(tourner(contourner(m.crop(m.getbbox())), 76), -70, -24, .45), (104, -14, 18), (126, -2, 12), (72, -20, 14))


def brise_lames():
    """Un vrai brise-lames, en pain : quatre moignons de baguette qui ne lâchent rien."""
    s = Scene(); t = a_part(s); ramure(t, [[(4, 116, 104), (0, 178, 98), (-6, 232, 94)], [(-4, 122, 104), (-60, 82, 100), (-100, 52, 98)], [(8, 122, 104), (62, 84, 100), (100, 54, 98)]], "#CD9042", .03, .20, 3, grignes(86, 34, 15, .5), bouts=.2); z = t.im.getbbox(); t.im.paste(laisses(crouter(t.im.crop(z), None, .45, .4, .6, 5), (.62, 7), courbe=-.05), z[:2]); coller(s, t, 0)
    s.pose(coupe(88, 36, 3, 2, 12), -7, 216, 0).pose(coupe(54, 92, -28, 3, 14), -108, 4, 0).pose(coupe(54, 92, 28, 4, 14), 110, 6, 0); ramure(s, [[(4, 108, 96), (4, 74, 104), (4, 56, 106)]], "#CD9042", .03, .2, 6, bouts=.3); s.pose(coupe(106, 100, 0, 9, 24), 4, -4, .3)
    for x, y, d in ((-66, -6, 32), (-48, -16, 22), (66, -8, 26)): s.pose(balane(d), x, y, .4)
    return s.pose(prendre("i:algue", haut=70, c1=VERDET, c2="#8CC0A8"), 92, -14, .4)


@functools.lru_cache(None)
def moule_(h=100, chair="oreille"):
    """Une moule grande ouverte ; dedans, une oreille bien ourlée, ou une bouche qui raconte."""
    P = [(0, 0), (.19, .10), (.33, .40), (.29, .74), (.07, 1), (-.17, .95), (-.32, .66), (-.25, .24)]; f = lambda k, y=0: [(p * h * k, q * h * k + y) for p, q in P]; s = Scene(int(h * 3), int(h * 2) + 80); s.pose(tourner(piece(f(1), MOULE, .30, 2, .12, brillant=1.0), 40), -h * .34, 0, 0).pose(piece(f(1), MOULE, .16, 3, brillant=.6), 0, 0, .5).pose(piece(f(.84, h * .07), NACRE, .5, 4, .03, brillant=.4), 0, 0, 0)
    if chair == "bouche": s.pose(piece([(-.22 * h, .52 * h), (-.10 * h, .68 * h), (0, .63 * h), (.10 * h, .68 * h), (.23 * h, .52 * h), (.10 * h, .34 * h), (-.10 * h, .34 * h)], "#E0703C", .12, 5, .04, brillant=1), 0, 0, .4).pose(piece([(-.13 * h, .06 * h), (0, .12 * h), (.13 * h, .06 * h), (0, 0)], "#5A2418", .1, trait=0), 0, h * .48, 0); return s.rendu()
    s.pose(piece([(-.02 * h, .13 * h), (.10 * h, .26 * h), (.20 * h, .50 * h), (.17 * h, .76 * h), (.02 * h, .87 * h), (-.14 * h, .78 * h), (-.18 * h, .56 * h), (-.09 * h, .30 * h)], CHAIR, .10, 5, .04, brillant=.8), 0, 0, .4); fil(s, [(.06 * h, .30 * h), (.12 * h, .54 * h), (.06 * h, .74 * h), (-.07 * h, .70 * h), (-.08 * h, .54 * h), (.01 * h, .50 * h)], "#C8622C", max(3, h * .055)); return s.rendu()


def pieu(s, x, h, l, penche=0, graine=1):
    """Un pieu de la baie, en bois flotté, le sommet scié et fariné."""
    ramure(s, [[(x, 0, l * 1.12), (x + penche * .4, h * .5, l), (x + penche, h, l * .94)]], BOIS, .32, .18, graine, bouts=.34); return s.pose(teinter(taille(rondelle(round(l * .86), CORDE), .40, 1), FARINE, .45), x + penche, h, 0, "centre")


def corde(s, x, y, r, n=3, e=11):
    """Quelques tours de corde bien serrés autour d'un pieu."""
    for i in range(n): fil(s, [(x - r, y + i * e * .92 + 4), (x - r * .5, y + i * e * .92 - r * .20), (x + r * .5, y + i * e * .92 - r * .20), (x + r, y + i * e * .92 + 5)], CORDE, e)
    return s


def bouchot():
    """Le pieu qui écoute aux portes : deux grandes moules ouvertes comme des oreilles, une collerette de levain."""
    s = Scene(); pieu(s, 0, 258, 78, 6, 3); corde(s, 1, 62, 44, 4); corde(s, 5, 222, 41, 2); s.pose(moule_(128), -78, 128, .4).pose(moule_(128).transpose(Image.FLIP_LEFT_RIGHT), 84, 134, .4).pose(tourner(moule_(84), 8), -8, 92, .45); return s.pose(mousse(236, 84, 26, 4), 0, -8, .4)


def bouchots_telephone():
    """De bouche à oreille : deux pieux, une ficelle, deux boîtes de conserve."""
    s = Scene(); fil(s, [(-58, 226), (76, 160)], CORDE, 5, 16); pieu(s, -76, 250, 62, -4, 5); pieu(s, 78, 176, 60, 4, 8); corde(s, -78, 66, 34, 3); corde(s, 79, 54, 33, 3)
    s.pose(moule_(118), -96, 178, .45).pose(tourner(prendre("i:conserve", haut=66, c1=VERDET, c2="#E9C46A"), -112), -40, 222, .45, "centre"); s.pose(moule_(106, "bouche").transpose(Image.FLIP_LEFT_RIGHT), 96, 112, .45).pose(tourner(prendre("i:conserve", haut=62, c1=VERDET, c2="#E9C46A"), 64), 52, 156, .45, "centre")
    return s.pose(mousse(112, 62, 14, 2), -76, -8, .4).pose(mousse(108, 58, 13, 6), 76, -8, .4)


# ------------------------------------------------------------------------------------------------ L'ambiance
@functools.lru_cache(None)
def coque(h=220, pied=VERDET, trempe=None, cote="#F8E4C4", graine=2):
    """Un coquetier, une coque décalottée, le jaune qui déborde ; trempe : l'inclinaison de la mouillette."""
    s = Scene(600, 700); k = h / 220; p = [(v * k, w * k) for v, w in ((46, 0), (52, 5), (30, 14), (15, 26), (16, 36), (40, 48), (58, 66), (64, 90))]; s.pose(tour(p, pied, .34, "#2C4744"), 0, 0); c = prendre("i:coquillage", large=156 * k, c1=cote, c2="#D98B55"); L, H = c.size
    c = decoupe(c, [(0, H), (0, .42 * H), (.10 * L, .30 * H), (.22 * L, .40 * H), (.36 * L, .27 * H), (.50 * L, .39 * H), (.64 * L, .26 * H), (.78 * L, .40 * H), (.90 * L, .30 * H), (L, .42 * H), (L, H)]); c = contourner(c.crop(c.getbbox()), 2); y = 70 * k
    s.pose(regler(taille(c, .9, .92), .72), 0, y + 24 * k, .3).pose(c, 0, y, .3).pose(coulis(118 * k, 42 * k, JAUNE, .95, 3, graine), 0, y + c.height - 80 * k, .3)
    if trempe is not None: x = -trempe * .4 * k; s.pose(tourner(piece([(-14 * k, 0), (14 * k, 0), (14 * k, 104 * k), (-14 * k, 104 * k)], "#E0A450", .16, 2, .10, False), trempe), x, y + c.height - 22 * k, .3).pose(boule(46 * k, JAUNE, 0, .34), x + trempe * .9 * k, y + c.height - 28 * k, 0)
    return s.pose(tour(p, pied, .34, "vide"), 0, 0, 0).rendu()


def calotte(l): c = prendre("i:coquillage", large=l, c1="#F8E4C4", c2="#E3A76B"); L, H = c.size; c = decoupe(c, [(0, 0), (L, 0), (L, .40 * H), (.88 * L, .34 * H), (.76 * L, .43 * H), (.63 * L, .31 * H), (.51 * L, .42 * H), (.38 * L, .31 * H), (.25 * L, .44 * H), (.13 * L, .34 * H), (0, .42 * H)]); return contourner(c.crop(c.getbbox()), 2)


def coques():
    """Le petit déjeuner de la plage : trois coques à la coque, et une mouillette."""
    return Scene().pose(coque(190, "#C98A3A", graine=3), -106, 26).pose(coque(182, "#C98A3A", graine=5), 108, 18).pose(coque(232, VERDET, 16), 0, -8, .45).pose(tourner(calotte(110), 158), 92, -22, .4)


def coques_deux():
    """Deux coques : l'une trempe sa mouillette, l'autre a perdu son chapeau."""
    return Scene().pose(coque(232, "#C98A3A", -18), 56, 6).pose(coque(196, VERDET), -72, 0, .45).pose(tourner(calotte(122), 24), 8, -20, .45)


def coques_file():
    """Une grande coque et sa petite, encore fermée."""
    return Scene().pose(tourner(piece([(-13, 0), (13, 0), (13, 124), (-13, 124)], "#DDA04E", .16, 2, .12, False), 80), 70, -8, .3).pose(coque(238, VERDET), -36, 4).pose(prendre("i:coquillage", large=96, c1="#F8E4C4", c2="#E3A76B"), 74, 22, .4)


@functools.lru_cache(None)
def bulle(d, graine=1):
    """Une bulle de levain, ronde comme un dôme, sur son bourrelet de pâte."""
    r = d / 2; s = Scene(int(d * 2), int(d * 2) + 60); s.pose(flaque(d * 1.26, LEVAIN, d * .52, graine), 0, -d * .11, 0); s.pose(tour([(r * .97, 0), (r, r * .20), (r * .93, r * .56), (r * .74, r * .92), (r * .44, r * 1.14), (1, r * 1.22)], "#F6E5BE", .36, None, .20, graine, .03, rond=3), 0, 0, .3)
    return s.pose(boule(d * .13, "#FFFFFF", 0), -d * .20, d * .56, 0, "centre").pose(boule(d * .06, "#FFFFFF", 0), -d * .30, d * .43, 0, "centre").rendu()


@functools.lru_cache(None)
def sceau(d=80):
    """Le cachet de cire rouge du pape, sans rien écrit dessus, et ses deux rubans."""
    s = Scene(300, 300); r = random.Random(4); O = [(d * .5 * r.uniform(.90, 1.10) * math.cos(i / 14 * 6.283), d * .5 + d * .5 * r.uniform(.90, 1.10) * math.sin(i / 14 * 6.283)) for i in range(14)]
    for k in (-1, 1): s.pose(tourner(piece([(-.13 * d, 0), (0, .10 * d), (.13 * d, 0), (.13 * d, .74 * d), (-.13 * d, .74 * d)], "#D9A441", .3, 2, souple=False), k * 20), k * d * .22, -d * .42, .3)
    s.pose(piece(O, CIRE, .16, 5, .04, brillant=.8), 0, 0, .4).pose(boule(d * .60, "#A32A25", .2, 1), 0, d * .5, 0, "centre"); return s.pose(boule(d * .48, "#C83B33", .5, 1), 0, d * .5, 0, "centre").rendu()


@functools.lru_cache(None)
def mitre(h=110):
    """Une petite mitre de pain blanc, galonnée d'or."""
    f = lambda *P: [(x * h, y * h) for x, y in P]; s = Scene(300, 400); s.pose(piece(f((-.32, .10), (0, .02), (.32, .10), (.40, .50), (.02, .98), (-.36, .50)), "#D9C39A", .2, 2), -h * .05, h * .06, 0).pose(piece(f((-.34, .04), (0, -.0), (.34, .04), (.42, .46), (0, 1), (-.42, .46)), "#FBF0DA", .22, 3, .04), 0, 0, .3)
    s.pose(piece(f((-.355, .05), (0, 0), (.355, .05), (.37, .20), (0, .15), (-.37, .20)), "#E0A83E", .1, 4, brillant=.6), 0, 0, 0).pose(piece(f((-.055, .0), (.055, .0), (.05, .72), (0, .80), (-.05, .72)), "#E0A83E", .3, 5, brillant=.6), 0, h * .14, 0); return s.pose(boule(h * .15, CIRE), 0, h * .10, .2, "centre").rendu()


def bulles():
    """Des bulles de levain rondes comme des dômes : la plus grosse porte la mitre."""
    return Scene().pose(bulle(120, 3), -92, 26).pose(bulle(96, 5), 96, 24).pose(bulle(174, 1), 6, 0, .4).pose(tourner(mitre(104), 7), -4, 136, .4).pose(sceau(58), 46, 40, .45, "centre").pose(bulle(62, 7), -70, -18, .4)


def bulles_crevees():
    """Une bulle qui a crevé, et sa voisine scellée pour qu'elle tienne."""
    s = Scene(); c = "#F6E5BE"; s.pose(bulle(150, 6), 70, 28).pose(sceau(78), 92, 70, .45, "centre").pose(flaque(214, LEVAIN, 88, 3), -50, -18, .3); lambeau = lambda l, h, g: piece([(-l, 0), (l, 0), (l * .5, h * .6), (l * .1, h), (-l * .55, h * .5)], c, .2, g, .03)
    for x, y, a, h in ((-104, 62, 32, 34), (-66, 80, 8, 44), (-22, 74, -20, 38), (6, 56, -44, 30)): s.pose(tourner(lambeau(20, h, h), a), x, y, .2)
    s.pose(tour([(80, 0), (83, 16), (78, 44), (70, 62)], c, .36, "#A98A58", .2, 3, .03, rond=3), -50, 0, .3).pose(boule(40, "#FBEFCF", .9, .8), -64, 44, .3)
    for x, y, a, h in ((-106, 40, 158, 34), (-66, 26, 176, 40), (-16, 32, 204, 36)): s.pose(tourner(lambeau(21, h, h + 1), a), x, y, .35)
    for x, y, d in ((-120, 118, 18), (-82, 142, 27), (-30, 130, 16)): s.pose(boule(d, "#FBEFCF", .9), x, y, 0)
    return s.pose(bulle(60, 8), 40, -16, .4)


# ------------------------------------------------------------------------------------------------ La Grande Rue
def etage(s, o, l, p, h, gl, dr, dx=0, dy=0):
    """Un étage qui penche : ses deux murs, et de quoi viser un point du mur « g » ou « d » : f(mur, u, v)."""
    x, y, z = o; f = lambda c, u, v: (x + (u * l if c == "g" else l) + dx * v, y + (p if c == "g" else p - u * p) + dy * v, z + h * v); t = a_part(s)
    for c, im in (("g", gl), ("d", dr)): quad(t, [f(c, 0, 1), f(c, 1, 1), f(c, 1, 0), f(c, 0, 0)], im)
    coller(s, t, .4); return f


def poutres(s, f, *traits, large=24):
    """Des baguettes en colombage : (mur, u0, v0, u1, v1)…"""
    for i, (c, u0, v0, u1, v1) in enumerate(traits): p, q = ecran(f(c, u0, v0)), ecran(f(c, u1, v1)); n = math.hypot(q[0] - p[0], q[1] - p[1]); courber(s, baguette(max(60, round(n)), ("#B9722C", "#AC6826", "#C07A32")[i % 3]), [p, q], large, .4, max(2, round(n / 44)), "#E3B267")


@functools.lru_cache(None)
def lucarne(d=130):
    """Une petite fenêtre ronde, allumée, cerclée de croûte."""
    R = lambda k: [(d / 2 * k * math.cos(t), d / 2 + d / 2 * k * math.sin(t)) for t in np.linspace(0, 2 * math.pi, 60, endpoint=False)]; s = Scene(d * 2, d * 2 + 80); s.pose(piece(R(1), "#A8662E", .12, 3, souple=False), 0, 0, 0).pose(piece(R(.74), "#FFC95E", .9, 3, .02, False), 0, 0, 0).pose(lueur(int(d * .7), "#FFF6CF", .9), 0, d * .5, 0, "centre")
    for a, b in (((0, .14), (0, .86)), ((-.36, .5), (.36, .5))): fil(s, [(a[0] * d, a[1] * d), (b[0] * d, b[1] * d)], "#8A5528", d * .06)
    return s.rendu()


@functools.lru_cache(None)
def tuiles(n, graine=1):
    """Un rang de croûtons arrondis, sortis du même four mais pas à la même heure."""
    r = random.Random(graine); s = Scene(n * 80 + 200, 300)
    for i in range(n): s.pose(crouter(piece([(-42, 128), (-43, 40), (-30, 8), (0, 0), (30, 8), (43, 40), (42, 128)], r.choice(("#C98A3C", "#B97830", "#D59A4C", "#A96A2C")), .20, i + graine, .10, trait=3), None, .35, 0, .8, i + graine), (i - (n - 1) / 2) * 80, r.uniform(0, 8), .4)
    return s.im.crop((s.ox - n * 40, s.oy - 122, s.ox + n * 40, s.oy + 2))


def maison():
    """Deux étages qui penchent : murs de tranches rassises et de mie, colombages de baguettes, tuiles de croûton, farine sur la cheminée."""
    s = Scene(); mie = lambda g: trouer(matiere("#F3E2BC", 300, 240, g, .05), 30, g, .03); l, p = 164, 142; o = la(l, p); f = etage(s, o, l, p, 146, sol("digue", 0, 0, 1, .86), sol("digue", .2, .1, 1, .9), 8, 4); porte = prendre("mont-saint-miche-porte-voix")
    t = a_part(s); quad(t, [f("g", .28, .86), f("g", .80, .86), f("g", .80, 0), f("g", .28, 0)], decoupe(porte, [(x * porte.width, y * porte.height) for x, y in ((.330, .856), (.332, .63), (.345, .575), (.37, .53), (.41, .49), (.455, .467), (.49, .459), (.52, .475), (.56, .51), (.60, .565), (.625, .63), (.635, .70), (.637, .917))]), ((.33, .445), (.637, .475), (.637, .917), (.33, .856)), 1.15, 0, 0); s.im.alpha_composite(t.im)
    courber(s, baguette(300, CROUTE), [ecran(f("g", u, v)) for u, v in ((.24, .0), (.25, .50), (.38, .80), (.54, .90), (.70, .80), (.83, .50), (.84, 0))], 20, .3, 8); quad(s, [f("d", .30, .76), f("d", .74, .76), f("d", .74, .30), f("d", .30, .30)], lucarne(), bas=0, arete=0, lum=.95)
    x, y, z = o; L, P = l + 22, p + 22; F = etage(s, (x, y, 146), L, P, 132, mie(3), mie(5), -12, 0); poutres(s, F, ("g", .03, .5, .97, .5), ("g", .20, .02, .06, .48), ("g", .80, .02, .94, .48), ("d", .03, .5, .97, .5), ("d", .06, .02, .30, .48), ("g", .02, .02, .02, 1), ("d", .98, .02, .98, 1), ("g", 0, .04, 1, .04), ("d", 0, .04, 1, .04), ("g", 1, 0, 1, 1))
    for c, u in (("g", .29), ("g", .71), ("d", .52)): quad(s, [F(c, u - .15, .96), F(c, u + .15, .96), F(c, u + .15, .55), F(c, u - .15, .55)], lucarne(), bas=0, arete=0, lum=1 if c == "g" else .95)
    X0, X1, Y0, Y1, Z, R = x - 12, x + L - 12, y, y + P, 278, 158; m, e = (X0 + X1) / 2 + 6, 18; g = mie(8); pignon = decoupe(g, [(0, g.height), (g.width, g.height), (g.width * .53, 0)]); t = a_part(s); quad(t, [(X0, Y1, Z + R), (X1, Y1, Z + R), (X1, Y1, Z), (X0, Y1, Z)], pignon); coller(s, t, .3); quad(s, [(m - 26, Y1, Z + 84), (m + 26, Y1, Z + 84), (m + 26, Y1, Z + 30), (m - 26, Y1, Z + 30)], lucarne(), bas=0, arete=0, lum=1)
    t = a_part(s); toit = lambda u, v: (X1 + e + (m - X1 - e) * v, Y1 + 16 - (P + 30) * u, Z - 16 + (R + 20) * v)
    for i in range(6): quad(t, [toit(0, (i + 1.3) / 6.3), toit(1, (i + 1.3) / 6.3), toit(1, i / 6.3), toit(0, i / 6.3)], tuiles(6 if i % 2 else 5, i + 2), lum=1.02 - .02 * i, bas=.12, arete=0)
    coller(s, t, .4); a, b, c, d = ecran((X0 - e, Y1 + 14, Z - 14)), ecran((m, Y1 + 14, Z + R + 6)), ecran((X1 + e, Y1 + 14, Z - 14)), ecran((m, Y0 - 14, Z + R + 6))
    q = la(40, 40); k = (m + 34, Y0 + 34, Z + 78); pave(s, k, 36, 36, 96, sol("croute", 0, 0, .3, .6), sol("croute", .4, .2, .7, .8), sol("farine", l=90)); pave(s, (k[0] - 5, k[1] - 5, k[2] + 92), 46, 46, 12, matiere(LEVAIN, 80, 30, 3), None, matiere(FARINE, 80, 80, 4, .04))
    for p0, p1 in ((b, d), (a, b), (c, b)): courber(s, baguette(260, "#BE7A32"), [p0, p1], 30, .4, 5, "#ECC27C")
    return miettes(s, (-86, 14, 18), (-104, 24, 13), (84, 12, 15))


def lutrin():
    """Un gros livre ouvert dont les pages se tartinent : beurre à gauche, confiture à droite, le couteau en marque-page."""
    s = Scene(); B, C = "#8A5A32", "#A06C3E"; b = lambda g: matiere(C, 200, 60, g, .20); pave(s, la(158, 158), 158, 158, 20, b(1), b(2), matiere(C, 200, 200, 3, .16)); pave(s, la(118, 118, 0, 14, 20), 118, 118, 18, b(4), b(5), matiere(C, 200, 200, 6, .16))
    s.pose(tour([(40, 0), (44, 7), (26, 20), (17, 40), (26, 62), (28, 72), (17, 86), (34, 108), (36, 114)], B, .36, None, .4, 4, .16), 0, 58, .4); s.pose(piece([(-150, 16), (0, 0), (150, 16), (142, 122), (0, 104), (-142, 122)], B, .10, 7, .18, False), 0, 150, .4)
    for k, g, c, h in ((-1, 3, "#F9DC83", .05), (1, 8, "#D9701C", 1)):
        t = Scene(400, 400); t.pose(tartine(138, 150, CROUTE, MIE, g), 0, 0, 0).pose(piece([(-48, 22), (-10, 12), (40, 20), (52, 60), (46, 104), (14, 112), (-22, 106), (-50, 112), (-54, 64)], c, .12, g, .06, brillant=h + .3), 0, 6, .3); im = t.rendu(); s.pose(tourner(taille(im, 1, .97), -k * 7), k * 70, 158, .4)
    c = prendre("o:couteau", haut=206, c1=VERDET, c2="#E9C46A"); return s.pose(tourner(c, 176), 6, 124, .45)


# ------------------------------------------------------------------------------------------------ Les récoltes
@functools.lru_cache(None)
def epi(h=150, c=BLE):
    """Un épi bien rempli, debout sur sa paille."""
    s = Scene(h * 2, h * 3); g = boule(h * .17, c, .5, 1.75); fil(s, [(0, 0), (0, h * .4)], "#C99A45", h * .05)
    for k in (-1, 0, 1): fil(s, [(k * h * .06, h * .95), (k * h * .15, h * 1.22)], "#E9C878", 2)
    for i in range(7): [s.pose(tourner(g, -k * 24), k * h * (.095 - .006 * i), h * (.16 + .115 * i), .3) for k in (-1, 1)]
    return s.pose(g, 0, h * .92, .3).rendu()


def ble():
    """Une gerbe en prière : le capuchon de bure, la corde à la taille, une barbe d'épis."""
    s = Scene()
    for x, y, d, k in ((-104, 246, 60, 1), (104, 238, 62, -1), (-66, 292, 40, 1), (70, 288, 44, -1)): courber(s, epi(230), [(x * .10, 60), (x * .55, y - 40), (x, y), (x + (-d if x < 0 else d) * .9, y - 58)], 54, .3)
    t = a_part(s); ramure(t, [[(0, 0, 150), (0, 40, 128), (0, 100, 74), (0, 150, 88), (0, 190, 80)]], "#D8AC55", .55, .12, 5, bouts=.25); coller(s, t, .35); s.pose(taille(prendre("i:cordon", large=118, c1="#EBD9B0", c2="#C9A870"), .92, 1), 0, 28, .4)
    s.pose(prendre("h:capuche-avant", haut=206, c1="#8A5E38", c2="#B58550"), 6, 134, .45)
    for x0, y0, x1, y1 in ((-34, 246, -62, 128), (2, 236, 6, 116), (-16, 240, -28, 104)): courber(s, epi(130), [(x0, y0), ((x0 + x1) / 2 - 10, (y0 + y1) / 2 + 16), (x1, y1)], 44, .4)
    return s


@functools.lru_cache(None)
def couteau_(h=230, c="#B9833C"):
    """Un couteau de mer qui se prend pour un couteau à pain : les dents, le manche, les rivets."""
    L = h * .21; d = [q for i in range(8) for q in ((L * .36, h * (.10 + .062 * i)), (L * .66, h * (.135 + .062 * i)))]; s = Scene(300, 500); s.pose(piece([(-L * .5, 0), (L * .36, 0)] + d + [(L * .36, h * .62), (-L * .5, h * .62)], "#F0C566", .10, 3, .06, False), 0, 0, 0)
    s.pose(piece([(-L * .5, 0), (L * .30, 0), (L * .36, h * .3), (L * .30, h * .62), (-L * .5, h * .62), (-L * .56, h * .3)], c, .30, 6, .16, False, brillant=1.2, trait=0), 0, 0, 0).pose(piece([(-L * .60, 0), (L * .54, 0), (L * .54, h * .05), (-L * .60, h * .05)], "#F3E2B8", .3, 4, .04, False), 0, h * .60, .3)
    s.pose(piece([(-L * .42, 0), (L * .38, 0), (L * .42, h * .16), (L * .56, h * .29), (L * .30, h * .36), (-L * .36, h * .36), (-L * .48, h * .20)], "#7A4422", .30, 5, .10, brillant=.8), 0, h * .64, .3)
    for i in (.72, .82, .92): s.pose(boule(L * .24, "#F0D48A", .6), 0, h * i, 0, "centre")
    return s.rendu()


def couteaux():
    """Des couteaux de mer plantés dans la farine, comme dans leur bloc."""
    s = Scene()
    for x, y, h, a, c in ((-82, 30, 196, 26, "#C48F45"), (84, 28, 190, -27, "#B47C36"), (-46, 34, 236, 13, "#B9833C"), (48, 32, 228, -14, "#C48F45"), (2, 24, 270, -2, "#CB954A")): s.pose(tourner(couteau_(h, c), a), x - a * .8, y, .4)
    s.pose(butte(262, 72, graine=4), 0, -6, .35)
    for x, y in ((-52, 26), (4, 16), (60, 28)): s.pose(boule(30, "#FFE9C0", .9, .7), x, y, .3)
    return s


def cellules():
    """De petites cellules de moine taillées dans le sel : une porte en ogive, une lumière dedans."""
    s = Scene(); D = Scene(200, 300); arc = [(-34, 0), (34, 0), (34, 58), (24, 84), (0, 104), (-24, 84), (-34, 58)]; D.pose(piece(arc, "#A8763E", .12, 3, .06, False), 0, 0, 0).pose(piece([(x * .74, y * .84) for x, y in arc], "#FFC44E", .9, 4, .02, False, trait=0), 0, 0, 0).pose(lueur(54, "#FFF4C4", .8), 0, 40, 0, "centre"); porte = D.rendu(); r = 0
    for x, y, z, c in ((-66, 40, 0, 84), (70, 42, 0, 78), (0, 78, 0, 90), (2, 0, 0, 92), (0, 44, 88, 82), (2, 62, 168, 58)):
        r += 1; o = la(c, c, x, y, z); f = lambda g, k=1.0: matiere(("#FFF1D8", "#FAE6C4")[g % 2], 160, 160, g, .07); pave(s, o, c, c, c, f(r), f(r + 1), f(r + 2), .45); sur(s, o, c, c, c, "g", porte, .22, .22, .78, 1, lum=1.05, bas=0); sur(s, o, c, c, c, "d", porte, .30, .34, .70, .80, lum=.92, bas=0)
    s.pose(prendre("i:sel-cristal", haut=74, c1="#FFF6E6", c2="#EAD9B4"), -92, -10, .4)
    for x, y, d in ((88, -8, 26), (112, 6, 18), (-48, -16, 16)): s.pose(eclat(d, "#FFF7E8", d), x, y, .3)
    return s


def bonjour():
    """Une touffe de sauge bien coiffée, et une fleur qui te dit bonjour de la main."""
    s = Scene(); f = prendre("i:feuille", haut=96, c1="#93B184", c2="#E3EDCB"); s.pose(bouquet(f, 268, 190, 34, 4, 34), 0, 6, 0); corde(s, 0, 24, 62, 2, 10)
    for x, y, h, c, k in ((-92, 146, 68, "#6E8FC9", "#F4D35E"), (98, 116, 64, "#6E8FC9", "#F4D35E"), (-60, 70, 56, "#F2C84B", "#B9762B"), (66, 58, 58, "#F2C84B", "#B9762B")): s.pose(prendre("i:fleur", haut=h, c1=c, c2=k), x, y, .35, "centre")
    fil(s, [(4, 110), (-2, 170), (6, 236)], "#A9C182", 15)
    for x, y, a, h in ((66, 214, 4, 108), (-46, 158, 122, 84)): s.pose(tourner(prendre("i:feuille", haut=h, c1="#B5CD8E", c2="#F1F6D6"), a), x, y, .35, "centre")
    s.pose(prendre("i:fleur", haut=160, c1="#F9CE45", c2="#FBE7A6"), 4, 262, .4, "centre").pose(boule(66, "#F0A63C", .3), 4, 264, .3, "centre")
    for x in (-9, 17): s.pose(boule(12, "#2E1B10", .9, 1.3), x, 271, 0, "centre")
    fil(s, [(-13, 256), (-4, 247), (12, 247), (21, 256)], "#7A2E16", 5); return s


# ------------------------------------------------------------------------------------------------ Les décors communs, à la mode d'ici
def crouteux(nom, c=CROUTE, graine=1, cuit=.45):
    """Un décor commun en croûte : la pierre dore, la mousse devient de la farine, l'herbe du pied de la paille."""
    im = prendre(nom); p = np.asarray(im).astype(np.float32); H, W = p.shape[:2]; h, s, _ = _tsv(p[..., :3]); L = p[..., :3] @ LUM; l = np.clip(L / max(25, float(L[p[..., 3] > 128].mean())), 0, 2); v = np.clip(ndi.gaussian_filter(((h > 52) & (h < 170) & (s > .40)).astype(np.float32), 1.4) * 1.3, 0, 1)[..., None]; sol_ = H - 1 - (p[::-1, :, 3] > 90).argmax(0); bas = (1 - _lisse(.20, .34, (sol_[None, :] - np.arange(H)[:, None]) / H))[..., None]
    pierre = np.asarray(crouter(Image.fromarray(np.dstack([_rampe(rvb(c), l * 1.06), p[..., 3]]).clip(0, 255).astype(np.uint8), "RGBA"), None, cuit, .3, .5, graine)).astype(np.float32)[..., :3]; o = pierre * (1 - v) + (_rampe(rvb("#DDBB6C"), l * 1.12) * bas + _rampe(rvb("#FBE9C2"), np.clip(l * .85 + .30, 0, 1.3)) * (1 - bas)) * v; return Image.fromarray(np.dstack([o, p[..., 3]]).clip(0, 255).astype(np.uint8), "RGBA")


def mur():
    """Le rempart, en pains de croûte, fariné."""
    return cadrer(crouteux("mur-pierres", graine=3), prendre("mur-pierres"))


def mur_grignote():
    """Le même, après une ronde de nuit : les gardes ont eu faim."""
    s = Scene(); s.pose(crouteux("mur-pierres", graine=6), 0, 0, 0); croquer(s, 62, 318, 70, 112, 4, 24, 4); croquer(s, -112, 232, 46, 108, 3, 18, 8); miettes(s, (-30, 52, 26), (14, 74, 17), (-66, 36, 16)); return cadrer(s, prendre("mur-pierres"))


def rochers():
    """Des rochers de pain rassis, avec leurs traits de marée."""
    return cadrer(laisses(crouteux("rochers", graine=5), (.60, 7), (.76, 6)), prendre("rochers"))


def rochers_moules():
    """Les mêmes, où les moules se sont accrochées."""
    s = Scene(); s.pose(crouteux("rochers", graine=9), 0, 0, 0)
    for x, y, h, a in ((-16, 214, 74, 34), (56, 218, 70, -30), (20, 236, 78, 4), (-4, 164, 66, 62), (42, 166, 70, -58), (18, 180, 72, 8), (-176, 92, 62, 24), (-142, 96, 58, -22), (182, 60, 56, 14)): s.pose(tourner(coquille(h), a), x, y, .4)
    for x, y, d in ((92, 130, 40), (-46, 130, 30), (-104, 58, 34)): s.pose(balane(d), x, y, .4)
    return cadrer(s, prendre("rochers"))


def torche():
    """La torche commune : son pied est une baguette, sa vasque du bronze des cloches."""
    s = Scene(); t = changer(teinter(prendre("torche", haut=420), VERDET, .0), "gris", VERDET, .85); s.pose(t, 0, 0, 0); courber(s, baguette(250, CROUTE), [(0, 30), (0, 262)], 40, .4, 5); corde(s, 0, 250, 21, 2, 9); return s


# ------------------------------------------------------------------------------------------------ Les signes des secrets
def clocheton():
    """La pointe d'un clocheton dépasse de la grève, à côté d'une pelle à pain : la farine a fait des ronds autour."""
    s = Scene()
    for l, h, y, c in ((336, 132, -30, "#DCC493"), (296, 112, -21, "#F3E3BE"), (252, 96, -14, "#DCC493"), (214, 80, -8, "#F8EACB")): s.pose(rider(flaque(l, c, h, 3, "#B99C68"), 1.4, .8), 0, y, 0)
    s.pose(tourner(prendre("o:pelle", haut=250, c1="#B9834A", c2=VERDET), -20), 106, 0, .4); s.pose(tourner(fleche(262, .36), 8), -14, 14, .45); s.pose(butte(120, 34, graine=5), 66, -4, .3).pose(butte(130, 38, graine=6), -78, -2, .3).pose(butte(196, 50, graine=2), -10, -18, .35); return miettes(s, (-112, -4, 22), (78, -20, 16))


@functools.lru_cache(None)
def pain_cloche(h, graine=1):
    """Un petit pain qui a pris la forme d'une cloche, et son battant."""
    s = Scene(int(h * 2) + 40, int(h * 2) + 80); s.pose(boule(h * .22, VERDET, .8), 0, -h * .02, 0); return s.pose(crouter(tour([(h * .46, 0), (h * .45, h * .07), (h * .34, h * .26), (h * .29, h * .55), (h * .22, h * .78), (h * .07, h * .90), (h * .06, h)], "#D9983F", .30, None, .6, graine, .06, rond=3), None, .30, .22, .9, graine), 0, h * .08, .3).rendu()


def carillon():
    """Un portique où pendent cinq petits pains, du plus grave au plus aigu, et le maillet pour les saluer."""
    s = Scene(); X = 112
    for k in (-1, 1): pieu(s, k * X, 226, 34, -k * 6, 3 + k)
    courber(s, baguette(320, CROUTE), [(-142, 226), (0, 236), (142, 226)], 40, .4, 7)
    for i, (x, h) in enumerate(((-73, 108), (-26, 92), (13, 78), (47, 66), (76, 56))): y = 196 - h - 6 * (i % 2); fil(s, [(x, 220), (x, y + h)], CORDE, 6); s.pose(pain_cloche(h, i + 2), x, y, .4)
    fil(s, [(-34, 0), (56, 32)], BOIS, 11); s.pose(tourner(boule(58, "#A8662E", .5, .72), 20), 66, 36, .4, "centre"); return s


RECETTES = {
    "mont-saint-miche-arc-goutant": arc_goutant, "mont-saint-miche-brise-croute": brise_croute, "mont-saint-miche-bouchot-a-oreille": bouchot, "mont-saint-miche-coques-a-la-coque": coques, "mont-saint-miche-bulles-papales": bulles,
    "mont-saint-miche-maison-a-pains-de-bois": maison, "mont-saint-miche-lutrin-a-tartines": lutrin,
    "ble-nedictin": ble, "couteaux-a-pain": couteaux, "sel-lule": cellules, "simple-comme-bonjour": bonjour,
    "mont-saint-miche-arc-goutant~2": ogive, "mont-saint-miche-brise-croute~2": brise_quignon, "mont-saint-miche-brise-croute~3": brise_lames, "mont-saint-miche-bouchot-a-oreille~2": bouchots_telephone,
    "mont-saint-miche-coques-a-la-coque~2": coques_deux, "mont-saint-miche-coques-a-la-coque~3": coques_file, "mont-saint-miche-bulles-papales~2": bulles_crevees,
    "mont-saint-miche--mur-pierres": mur, "mont-saint-miche--mur-pierres~2": mur_grignote, "mont-saint-miche--rochers": rochers, "mont-saint-miche--rochers~2": rochers_moules, "mont-saint-miche--torche": torche,
    "secret-mont-saint-miche-clocheton": clocheton, "secret-mont-saint-miche-carillon": carillon
}
