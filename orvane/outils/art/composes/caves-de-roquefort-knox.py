"""Les Caves de Roquefort-Knox : pâte ivoire persillée de bleu, laiton de coffre-fort, chêne d'affinage et bleu de travail."""
from composer import *
from composer import _bruit, _grain, _lisse, _rampe, _relief, _tsv
from atlas import appui
from scipy.interpolate import CubicSpline, PchipInterpolator
from scipy.spatial import cKDTree

IVOIRE, PERSIL, VERDET, LAITON, OR, CHENE, FER, TOILE, BEURRE, LUEUR, MOUSSE, PIERRE = "#F6EBCF", "#3E7F98", "#6FB3A4", "#D9A441", "#F3C548", "#A8754A", "#55626E", "#4A7DBE", "#FBD96A", "#7FE8DC", "#8FB3A9", "#D9D3BF"


# ---------------------------------------------------------------------------------------------------------------------
# Les outils du pays
# ---------------------------------------------------------------------------------------------------------------------
def image(c, a): return Image.fromarray(np.dstack([c, a]).clip(0, 255).astype(np.uint8), "RGBA")
def tourner(im, a): im = im.rotate(a, Image.BICUBIC, expand=True); return im.crop(im.getbbox())


def marbrure(H, W, t, graine=1, part=.5):
    """Où passe le bleu : des poches irrégulières, et de fines veines qui les relient. Rend sa force (0 à 1) et sa nuance."""
    r = np.random.default_rng(graine); b = lambda s: (lambda n: n / (n.std() + 1e-6))(ndi.gaussian_filter(r.standard_normal((H, W)), s)); a, f, v, e = b(t), b(t * .38), b(t * 1.7), b(t * 2.2); q = 1.5 - 1.15 * part
    return np.clip(np.maximum(_lisse(q, q + .42, a * .80 + f * .55), .85 * np.exp(-(v / .085) ** 2) * _lisse(-.5, .7, e + f * .5)), 0, 1), _lisse(-.6, .9, b(t * .7))


def persil(l, m, n, pate=IVOIRE, bleu=PERSIL):
    """La couleur d'une pâte persillée sous la lumière l : un halo gris-bleu autour des poches, un cœur plus sombre."""
    h = np.clip(ndi.gaussian_filter(m, max(1.2, min(m.shape) * .014)) * 1.3, 0, 1)[..., None]; m, n = m[..., None], n[..., None]; q = _rampe(rvb(pate), l) * (1 - h * np.array([.30, .16, .10])); f = _rampe(rvb(bleu), np.clip(l * (1.02 - .22 * h[..., 0]), 0, 2)) * (1 - n * .5) + _rampe(rvb(VERDET), np.clip(l * .95, 0, 2)) * n * .5; return q * (1 - m) + f * m


def bleuir(im, pate=IVOIRE, bleu=PERSIL, t=.035, part=.5, graine=1, garder=False, force=1.0):
    """De la pâte persillée : la matière garde ses bosses, le bleu court dedans. garder : ne touche ni à la mousse ni au feuillage."""
    p = np.asarray(im).astype(np.float32).copy(); c = p[..., :3]; H, W = c.shape[:2]; L = c @ LUM; plein = p[..., 3] > 128; w = force * (np.ones((H, W)) if not garder else 1 - _lisse(.28, .44, _tsv(c)[1])); li = np.clip(L / max(float(L[plein & (w > .4)].mean()), 25), 0, 2)
    p[..., :3] = c * (1 - w[..., None]) + persil(li, *marbrure(H, W, max(H, W) * t, graine, part), pate, bleu) * w[..., None]; return Image.fromarray(p.clip(0, 255).astype(np.uint8), "RGBA")


def tour(profil, couleur, k=.42, graine=1, grain=.08, peau=None, dessus=None, brillant=.16, doux=2.0, trait=2, e=2):
    """Un objet tourné, vu de trois quarts. profil : (rayon, hauteur) du pied au sommet ; peau(a, z, r, l, c) habille le flanc (a : l'angle, 0 devant) ; dessus(x, y, l, c) le plat du haut."""
    P = np.array(profil, float) * e; d = np.r_[0, np.cumsum(np.maximum(np.hypot(*np.diff(P, axis=0).T), 1e-6))]; n = int(d[-1] * 1.3) + 2; t = np.linspace(0, d[-1], n); R, Z = (ndi.gaussian_filter1d(np.interp(t, d, P[:, i]), doux * e, mode="nearest") for i in (0, 1)); R = np.maximum(R, .6)
    bas = (k * R - Z).max(); W, H = (int(2 * R.max()) // e + 6) * e, (int(bas + (Z + k * R).max()) // e + 6) * e; cx, cy = W / 2, H - 2 * e - bas; I = np.full((H, W), -1); x = np.arange(W) + .5 - cx
    for i in range(n):
        y0, y1 = max(0, int(cy - Z[i] - k * R[i])), min(H, int(cy - Z[i] + k * R[i]) + 2); y = (np.arange(y0, y1) + .5 - cy + Z[i])[:, None] / (k * R[i]); I[y0:y1][(x / R[i]) ** 2 + y ** 2 <= 1] = i
    ok = I >= 0; j = np.where(ok, I, 0); X = np.broadcast_to(x, (H, W)); Y = (np.arange(H)[:, None] + .5 - cy + Z[j]) / k; a = np.arctan2(X, Y); ro = np.hypot(X, Y) / R[j]; dR, dZ = np.gradient(R), np.gradient(Z); q = np.maximum(np.hypot(dR, dZ), 1e-6); nr, nv = (dZ / q)[j], (-dR / q)[j]; plat = (j == n - 1) & (ro < 1 - 2.5 / R[-1])
    l = .50 + .74 * (-.55 * nr * np.sin(a) + .55 * nv + .63 * nr * np.cos(a)) + brillant * np.exp(-((a + .62) / .17) ** 2) * np.clip(nr, 0, 1); l = np.where(plat, 1.04 - .10 * X / R[-1] - .06 * Y / R[-1] + .22 * _lisse(.90, .98, ro), l) * (.80 + .20 * _lisse(0, .16 * Z.max() + 1, Z[j])) * taille_np(_grain(H // e, W // e, graine, grain), H, W); l = np.clip(l, .16, 1.9)
    c = _rampe(rvb(couleur), l)
    if peau: c = np.where(plat[..., None], c, peau(a, Z[j] / e, R[j] / e, l, c))
    if dessus: c = np.where(plat[..., None], _rampe(rvb(dessus), l) if isinstance(dessus, str) else dessus(X / e, Y / e, l, c), c)
    o = image(c, ok * 255.).resize((W // e, H // e), Image.LANCZOS); return contourner(o, trait) if trait else o


def taille_np(g, H, W): return np.asarray(Image.fromarray(g.astype(np.float32)).resize((W, H), Image.BILINEAR))


# ---- Volumes droits : des pavés et des planches (x vient vers nous à droite, y vers nous à gauche, z monte), comme dans friches-cassees.py ----
LAMPE = np.array([-.106, .601, .80]); VUE = np.array([.6124, .6124, .5])
def ecran(p): return (p[0] - p[1]) * .7071, p[2] * .866 - (p[0] + p[1]) * .3536
def socle(l, p, z=0): return -(l + p) / 4 - l / 2, -(l + p) / 4 - p / 2, z      # le coin du fond d'un pavé dont le milieu tombe en x = 0, le devant en y = 0


def matiere(couleur, w=220, h=220, graine=1, force=.10): return image(_rampe(rvb(couleur), np.clip(_grain(h, w, graine, force), 0, 2)), np.full((h, w), 255))
def chene(w=240, h=120, graine=1, couleur=CHENE, lames=1):
    """Du chêne dans le fil, en une ou plusieurs planches."""
    r = np.random.default_rng(graine); n = ndi.gaussian_filter(r.standard_normal((h, w)), (1.3, 30)); g = ndi.gaussian_filter(r.standard_normal((h, w)), (5, 60)); y = np.arange(h)[:, None] / h * lames; f = np.minimum(y % 1, 1 - y % 1) * h / lames; l = (1 + .13 * n / n.std() + .10 * np.sin(g / g.std() * 5 + y * 20)) * _grain(h, w, graine, .06) * (1 + .14 * (r.random(lames + 1)[np.floor(y).astype(int)] - .5))
    return image(_rampe(rvb(couleur), np.clip(l * (np.clip(f / 2.2, .45, 1) if lames > 1 else 1), 0, 2)), np.full((h, w), 255))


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


# ---- Les pièces du pays ----
def persille(l, graine=3, part=.62, pate=IVOIRE, t=.045): return persil(l, *marbrure(*l.shape, max(4, l.shape[1] * t), graine, part), pate)      # une tranche de bleu


def veste(H, toile=TOILE, poches=True):
    """Un bleu de travail sur un fromage : col ouvert, patte de boutonnage, deux poches, un ourlet."""
    def f(a, z, r, l, c):
        u, v = a * r, z / H; pli = 1 + .07 * np.sin(u / 6.5 + 2.2 * np.sin(z / 19)) * (1 - v * .6); o = _rampe(rvb(toile), np.clip(l * pli, .1, 1.9)); w = (v - .56) / .44 * r.max() * .60; col = (np.abs(u) < w) & (v > .56); rev = (np.abs(u) >= w) & (np.abs(u) < w + r.max() * .26) & (v > .60)
        o = np.where(rev[..., None], _rampe(rvb(toile), np.clip(l * 1.30, 0, 1.9)), o); bord = np.minimum(np.abs(np.abs(u) - w), np.abs(np.abs(u) - w - r.max() * .26)) * (v > .58) + 99 * (v <= .58); trait = np.minimum(bord, np.where(v <= .58, np.abs(u - 1), 99))
        if poches:
            p = np.maximum(np.abs(np.abs(u) - r.max() * .52) - r.max() * .25, np.abs(v - .27) * H - H * .13); trait = np.minimum(trait, np.abs(p)); trait = np.where(p < 0, np.minimum(trait, np.abs((v - .34) * H)), trait)
        trait = np.minimum(trait, np.abs(z - H * .055)); o *= (1 - .55 * np.exp(-(trait / 1.5) ** 2))[..., None]; return np.where(col[..., None], persille(l, 5, .45), o)
    return f


def bleu(r, h, poches=True, graine=3, boutons=3, toile=TOILE, k=.42):
    """Un bleu rond dans son bleu de travail, boutonné jusqu'au col."""
    im = tour([(r * .97, 0), (r, h * .08), (r * 1.01, h * .5), (r, h * .90), (r * .93, h)], toile, k, graine, .07, veste(h, toile, poches), lambda X, Y, l, c: persille(l, graine), .06); s = Scene(im.width + 20, im.height + 20); s.oy = s.im.height - 8; s.pose(im, 0, 0, 0)
    for i in range(boutons): s.pose(boule(r * .19, OR, .8), 2, 4 + h * (.13 + .40 * i / max(1, boutons - 1)), .35, "centre")
    return s.im.crop(s.im.getbbox())


def ramure(s, membres, couleur, rides=.20, brillant=.22, graine=1, motif=None, ombre=.34, bouts=.30):
    """Un tronc et ses branches d'un seul tenant (la même que dans foret-noire.py). membres : [[(x, y, épaisseur)…]…], du pied vers le bout."""
    M = []
    for m in membres:
        q = np.array(m, float); u = np.arange(len(q)); v = np.linspace(0, len(q) - 1, (len(q) - 1) * 45 + 1); f = CubicSpline(u, q[:, :2], bc_type="natural") if len(q) > 2 else PchipInterpolator(u, q[:, :2])
        p = f(v); X, Y = s.ox + p[:, 0], s.oy - p[:, 1]; R = PchipInterpolator(u, q[:, 2])(v) / 2; tx, ty = np.gradient(X), np.gradient(Y); n = np.maximum(np.hypot(tx, ty), 1e-6); M.append((X, Y, R, np.cumsum(n), tx / n, ty / n))
    r = max(m[2].max() for m in M); x0, x1 = (int(f(f(m[0]) for m in M)) + d for f, d in ((min, -int(r) - 6), (max, int(r) + 6))); y0, y1 = (int(f(f(m[1]) for m in M)) + d for f, d in ((min, -int(r) - 6), (max, int(r) + 6)))
    x0, y0, x1, y1 = max(0, x0), max(0, y0), min(s.im.width, x1), min(s.im.height, y1); y, x = np.mgrid[y0:y1, x0:x1]; P = np.c_[x.ravel(), y.ravel()].astype(float); N = len(P); e, a, t, c, t2 = np.full(N, 1e9), np.zeros(N), np.zeros(N), np.zeros(N), np.zeros(N)
    for k, (X, Y, R, T, tx, ty) in enumerate(M):
        d, i = cKDTree(np.c_[X, Y]).query(P, distance_upper_bound=R.max() + 8); ok = i < len(X); i = np.where(ok, i, 0); ax, ay = P[:, 0] - X[i], P[:, 1] - Y[i]; o = -ax * ty[i] + ay * tx[i]; w = ax * tx[i] + ay * ty[i]
        d = np.where((i == 0) | (i == len(X) - 1), np.hypot(o, w / bouts), np.hypot(o, w)) - R[i]; d = np.where(ok, d, 1e9); ici = d < e; e = np.where(ici, d, e); a = np.where(ici, np.clip(o / np.maximum(R[i], 1), -1, 1), a); t = np.where(ici, T[i] + k * 137, t); c = np.where(ici, R[i], c); t2 = np.where(ici, ty[i] * .6 - tx[i] * .8, t2)
    F = y.shape; e, a, t, c, t2 = (v.reshape(F) for v in (e, a, t, c, t2)); m = e < 0; g = np.random.default_rng(graine).standard_normal((420, 1500)); g = ndi.gaussian_filter(g, (1.5, 15), mode="wrap"); g /= g.std(); arc = np.arcsin(a) * c
    l = _relief(m, max(4, r * .92)) * (1 + rides * g[(arc * 1.2 + 200).astype(int) % 420, t.astype(int) % 1500]) + brillant * np.exp(-((a - .42 * t2) / .16) ** 2) * (.75 + .25 * g[(t * .3).astype(int) % 420, (arc + 700).astype(int) % 1500]); l = motif(arc, t, l) if motif else l
    return s.pose(contourner(image(_rampe(rvb(couleur), np.clip(l, 0, 2)), np.clip(.5 - e, 0, 1) * 255), 2), (x0 + x1) / 2 - s.ox, s.oy - (y0 + y1) / 2, ombre, "centre")


@functools.lru_cache(None)
def miette(d, graine=1):
    """Une miette de bleu : un éclat anguleux, de la pâte persillée, et parfois son bout de croûte dorée."""
    n = int(d * 1.2) + 10; r = np.random.default_rng(graine); y, x = np.mgrid[0:n, 0:n] - n / 2; q = int(r.integers(5, 7)); a = (np.arange(q) + r.uniform(-.40, .40, q)) / q * 6.2832 + r.uniform(0, 6); e = np.max([x * math.cos(v) + y * math.sin(v) * 1.1 - d * r.uniform(.30, .49) for v in a], 0); m = ndi.gaussian_filter((e < 0).astype(np.float32), d * .022 + .5) > .5
    f = np.argmax([x * math.cos(v) + y * math.sin(v) * 1.1 for v in a], 0); ton = np.array([1 + .24 * (-.55 * math.cos(v) - .83 * math.sin(v)) for v in a])[f]; b = ndi.gaussian_filter(r.standard_normal((n, n)), d * .03 + .5); b /= b.std(); l = _relief(m, d * .16) * _grain(n, n, graine, .08) * ndi.gaussian_filter(ton, d * .02) * (1 - .30 * _lisse(1.2, 1.8, b)); g = graine % 3 == 0
    c = _rampe(rvb("#E2A640"), np.clip(l, 0, 2)) if g else persil(np.clip(l, 0, 2), *marbrure(n, n, d * .085, graine, .46), "#FBF0CF"); return contourner(image(c, ndi.gaussian_filter(m.astype(np.float32), .7) * 255), 2, "#40301C", .85)


def miettes(s, *l, graine=0):
    """Des miettes : (x, y, largeur)…"""
    for i, (x, y, d) in enumerate(l): s.pose(miette(d, graine + i), x, y, .38)
    return s


def coulee(large, haut, couleur=IVOIRE, n=3, graine=1):
    """Une lèvre de pâte fondue, et n langues qui descendent."""
    W, H = int(large + 16), int(haut + 16); y, x = np.mgrid[0:H, 0:W].astype(np.float32) - 8; r = np.random.default_rng(graine); e = max(12, haut * .16); m = ((x - large / 2) / (large / 2)) ** 2 + ((y - e) / e) ** 2 < 1; loin = int(r.integers(n))
    for i in range(n):
        cx, w = large * (i + .5 + r.uniform(-.14, .14) * (n > 1)) / n, min(large / n * r.uniform(.30, .42), large * .3); L = haut if i == loin else haut * r.uniform(.45, .92); w = min(w, L * .4); m |= ((np.abs(x - cx) < w * (.74 + .4 * np.exp(-np.clip(y, 0, None) / e))) & (y > e * .4) & (y < L - w)) | ((x - cx) ** 2 + (y - (L - w)) ** 2 < w * w)
    m = ndi.gaussian_filter(m.astype(np.float32), max(1.5, large * .015)) > .5; l = _relief(m, large / n * .24) * _grain(H, W, graine, .05); return contourner(image(_rampe(rvb(couleur), np.clip(l, 0, 2)), ndi.gaussian_filter(m.astype(np.float32), .7) * 255), 2, "#5A4A34", .75)


def forme(points, couleur, rayon=.10, graine=1, grain=.08):
    """Une matière lisse à la forme voulue : le contour (x, y), le pied à y = 0. À poser à x = 0."""
    X = max(abs(x) for x, _ in points) + 6; Y = max(y for _, y in points) + 6; W, H = int(2 * X), int(Y); g = Image.new("L", (2 * W, 2 * H)); ImageDraw.Draw(g).polygon([(2 * (x + X), 2 * (Y - y)) for x, y in points], fill=255); a = np.asarray(g.resize((W, H), Image.LANCZOS))
    return contourner(image(_rampe(rvb(couleur), np.clip(_relief(np.pad(a > 128, 3), W * rayon)[3:-3, 3:-3] * _grain(H, W, graine, grain), 0, 2)), a), 2)


def larme(h, couleur="#7CCBF0"):
    """Une grosse goutte bien ronde."""
    n = 40; t = np.linspace(0, math.pi, n); p = [(math.sin(v) * h * .34 * math.sin(v / 2) ** 1.4, h * (.5 + .5 * math.cos(v))) for v in t]; p += [(-x, y) for x, y in p[::-1]]; im = forme([(x, max(0, y)) for x, y in p], couleur, .42, 1, .02); s = Scene(im.width + 8, im.height + 8); s.oy = s.im.height - 4; s.pose(im, 0, 0, 0); return s.pose(taille(boule(h * .16, "#FFFFFF", 0), 1.5, .8), -h * .10, h * .30, 0, "centre").im


def volant(d):
    """Le volant de laiton du Coffre-Fourme, sur sa croûte ambrée."""
    c = prendre("caves-de-roquefort-knox-coffre-fourme"); W, H = c.size; im = rogner(c.crop((round(W * .292), round(H * .418), round(W * .562), round(H * .720))), "ellipse", .02, .01, .98, .99); return contourner(im.resize((round(d), round(d)), Image.LANCZOS), 3)


def visage(s, x, y, d, regard=0, moue=1.0, encre="#23262E"):
    """Grise mine : deux yeux à demi clos, les sourcils froncés, la bouche à l'envers."""
    for e in (-1, 1): s.pose(taille(boule(d * .30, "#FFFDF2", 0), .8, 1), x + e * d * .24, y + d * .04, 0, "centre").pose(boule(d * .16, encre, .9), x + e * d * .24 + regard * d * .06, y - d * .01, 0, "centre"); fil(s, [(x + e * d * .44, y + d * .16), (x + e * d * .08, y + d * .13)], encre, d * .09)
    return fil(s, [(x - d * .20, y - d * .42), (x - d * .10, y - d * .30), (x, y - d * .27), (x + d * .10, y - d * .30), (x + d * .20, y - d * .42)], encre, d * .085)


# ---------------------------------------------------------------------------------------------------------------------
# Les obstacles
# ---------------------------------------------------------------------------------------------------------------------
def meuble(s, o, W, P, etages, haut, dedans=lambda i, s, z: None, ep=13):
    """Une étagère d'affinage en chêne ; dedans(i, s, z) pose ce qu'il y a sur la planche i."""
    x, y, _ = o; pave(s, o, W, 8, haut, chene(W, haut, 9, "#5E4330", 7).transpose(Image.ROTATE_90).resize((W, haut)), chene(20, haut, 2)); pave(s, (x, y + 8, 0), ep, P - 8, haut, chene(haut, 30, 4).transpose(Image.ROTATE_90), chene(haut, P, 5, "#8A5F3C").transpose(Image.ROTATE_90))
    for i, z in enumerate(etages): pave(s, (x + ep, y + 8, z), W - 2 * ep, P - 8, ep, chene(W, 26, 11 + i, "#B98554"), chene(P, 26, 3), chene(W, P, 21 + i, "#B98554")); dedans(i, s, z + ep)
    pave(s, (x + W - ep, y + 8, 0), ep, P - 8, haut, chene(haut, 30, 6, "#B98554").transpose(Image.ROTATE_90), chene(haut, P, 7).transpose(Image.ROTATE_90)); return pave(s, (x - 8, y - 6, haut), W + 16, P + 14, ep + 3, chene(W, 28, 31, "#C08C58"), chene(P, 28, 32), chene(W, P, 33, "#C08C58"))


def lampe(s, x, y, h=92):
    """Une petite lanterne de laiton, pendue."""
    fil(s, [(x, y + h * 1.18), (x, y + h * .95)], "#8A6428", h * .06); s.pose(lueur(round(h * 2.3), "#FFC95A", .55), x, y + h * .42, 0, "centre"); s.pose(tour([(h * .27, 0), (h * .27, h * .12), (h * .20, h * .16)], LAITON, .30), x, y, .3).pose(tour([(h * .19, 0), (h * .22, h * .22), (h * .19, h * .44)], "#FFD873", .30, brillant=.5), x, y + h * .14, 0)
    for e in (-.17, 0, .17): fil(s, [(x + e * h, y + h * .12), (x + e * h * 1.1, y + h * .62)], "#8A6428", h * .045)
    return s.pose(tour([(h * .25, 0), (h * .27, h * .07), (h * .13, h * .24), (h * .05, h * .32)], LAITON, .30), x, y + h * .56, .3)


def casquette(l, a=0): return prendre("h:casquette-avant", large=l, c1="#5B90D2", c2="#2F5C94", angle=a)


def bleus_de_travail():
    """Une étagère d'affinage : les bleus y attendent la relève, chacun dans son bleu de travail."""
    W, P, H = 290, 130, 322; o = x, y, _ = socle(W, P); s = Scene()
    def ranger(i, s, z):
        for j, a in enumerate((.25, .69)): u, v = ecran((x + W * a, y + P * .60, z)); b = bleu(56, 92, graine=3 + 5 * i + 2 * j); s.pose(b, u, v - 27, .5)
    meuble(s, o, W, P, (16, 170), H, ranger); u, v = ecran((x + W, y + P * .55, H * .62)); lampe(s, u + 34, v - 60, 84); u, v = ecran((x + W * .5, y + P * .5, H + 16)); s.pose(prendre("i:tissu", large=116, c1="#5B90D2", c2="#2F5C94"), u - 62, v - 8, .35); return s.pose(casquette(122, 6), u + 58, v - 74, .4)


def salopette(H, r0, toile=TOILE):
    """Une salopette sur une fourme : la bavette, sa poche, les bretelles qui passent par-dessus."""
    def f(a, z, r, l, c):
        u, v = a * r / r0, z / H; pli = 1 + .07 * np.sin(u * 15 + 2 * np.sin(z / 24)); base = persille(l, 7, .34, "#EFE3C4", .030); b = _rampe(rvb(toile), np.clip(l * pli, .1, 1.9)); bav = (np.abs(u) < .70) & (v > .40) & (v < .72); bret = (np.abs(np.abs(u) - .46) < .12) & (v >= .70); bas = v <= .43; clair = _rampe(rvb(toile), np.clip(l * 1.24, 0, 1.9))
        o = np.where((bas | bav)[..., None], b, base); o = np.where(bret[..., None] | ((np.abs(v - .42) < .018) & (np.abs(u) >= .70))[..., None], clair, o); t = np.full(l.shape, 9.); t = np.minimum(t, np.where(bas, np.abs(u), 9)); t = np.minimum(t, np.where(v < .74, np.abs(np.maximum(np.abs(u) - .70, np.abs(v - .56) / .16 * .70 - .70)), 9)); p = np.maximum(np.abs(u) - .34, np.abs(v - .57) / .085 * .34 - .34); t = np.minimum(t, np.abs(p))
        t = np.minimum(t, np.where(bret, .12 - np.abs(np.abs(u) - .46), 9)); t = np.minimum(t, np.where(np.abs(u) > .70, np.abs(v - .44) / .16 * .70, 9)); return o * (1 - .55 * np.exp(-(t * r0 / 1.7) ** 2))[..., None]
    return f


def fourme_en_salopette():
    """La grande fourme de l'équipe : salopette, casquette, et les bottes au pied."""
    s = Scene(); r, H = 100, 292
    def dessus(X, Y, l, c): d = np.minimum(np.abs(X - .46 * r * Y / r), np.abs(X + .46 * r * Y / r)); return np.where((d < .12 * r)[..., None], _rampe(rvb(TOILE), np.clip(l * 1.24 * (1 - .5 * np.exp(-((d - .12 * r) / 2) ** 2)), 0, 1.9)), persille(l, 4, .66))
    s.pose(tour([(r * .95, 0), (r, 14), (r * 1.02, H * .5), (r, H - 14), (r * .94, H)], TOILE, .42, 2, .07, salopette(H, r), dessus, .10), 0, 0)
    for e in (-1, 1): s.pose(boule(23, OR, .8), e * 44, 4 + H * .72 + 14, .35, "centre")
    s.pose(tranche(prendre("o:couteau", haut=170, c1="#8C5A34", c2=LAITON, angle=170), y1=.42), 16, 190, .35); s.pose(casquette(176, 8), 14, H + 26, .4); return s.pose(prendre("i:bottes", haut=128, c1="#7A4E30", c2="#F0D9A0"), 104, -16, .45)


def vestiaire():
    """La pause : les vestes au clou, et les bleus tout nus sur leur planche."""
    W, P = 290, 116; o = x, y, _ = socle(W, P); s = Scene(); bois = lambda g, l, h, c=CHENE: chene(l, h, g, c)
    for a in (0, W - 18): pave(s, (x + a, y, 0), 18, 18, 372, bois(3, 372, 18).transpose(Image.ROTATE_90), bois(4, 372, 18).transpose(Image.ROTATE_90))
    pave(s, (x, y - 2, 318), W, 24, 34, bois(5, W, 40, "#B98554"), bois(6, 40, 40)); pave(s, (x, y, 22), W, P, 15, bois(7, W, 30, "#B98554"), bois(8, P, 30), bois(9, W, P, "#B98554"))
    for i, a in enumerate((.26, .76)): u, v = ecran((x + W * a, y + 22, 330)); s.pose(boule(20, LAITON), u, v, .3, "centre"); s.pose(tourner(prendre("i:blouse", haut=158, c1="#5B90D2" if i else TOILE, c2="#2F5C94"), (-3, 3)[i]), u, v - 164, .45).pose(boule(15, OR), u, v + 2, 0, "centre")
    for a, r, h, g in ((.22, 58, 62, 3), (.72, 62, 70, 8)): u, v = ecran((x + W * a, y + P * .58, 37)); s.pose(tour([(r * .94, 0), (r, 8), (r, h - 8), (r * .94, h)], IVOIRE, .42, g, peau=lambda a, z, r, l, c, g=g: persille(l, g, .50), dessus=lambda X, Y, l, c, g=g: persille(l, g + 1, .66)), u, v - 26, .45)
    return s


def lingot(s, o, l, p, h=46, d=13, couleur=BEURRE, graine=1, ombre=.42):
    """Un lingot de beurre : les flancs penchés, le dessus creusé comme au moule."""
    x, y, z = o; X, Y, Z = x + l, y + p, z + h; t = a_part(s); m = matiere(couleur, 90, 90, graine, .035); D = d * .55; f = [(x + d, y + d, Z), (X - d, y + d, Z), (X - d, Y - d, Z), (x + d, Y - d, Z)]
    quad(t, f, m, lum=1.22, bas=0, arete=.30); quad(t, [f[3], f[2], (X, Y, z), (x, Y, z)], m, lum=1.03, arete=.40, bas=.10); quad(t, [f[2], f[1], (X, y, z), (X, Y, z)], m, lum=.80, arete=.40, bas=.10); quad(t, [(x + d + D, y + d + D, Z), (X - d - D, y + d + D, Z), (X - d - D, Y - d - D, Z), (x + d + D, Y - d - D, Z)], m, lum=1.08, bas=0, arete=-.30); return coller(s, t, ombre)


def feuille(s, o, l, p, h=26, graine=1):
    """Une feuille de papier sulfurisé glissée sous une couche : elle dépasse et retombe des deux côtés."""
    x, y, z = o; t = a_part(s); m = matiere("#FFFBEE", 90, 90, graine, .03); r = random.Random(graine); c = lambda: r.uniform(.55, 1.1) * h; n = 4
    for i in range(n): u, v = i / n, (i + 1) / n; quad(t, [(x + l * u, y + p, z), (x + l * v, y + p, z), (x + l * v, y + p + 5, z - c()), (x + l * u, y + p + 5, z - h * .8)], m, lum=(1.0, 1.10)[i % 2], bas=.06, arete=.1); quad(t, [(x + l, y + p * v, z), (x + l, y + p * u, z), (x + l + 5, y + p * u, z - h * .8), (x + l + 5, y + p * v, z - c())], m, lum=(.84, .92)[i % 2], bas=.06, arete=.1)
    return coller(s, t, .3, 1)


def copeau(l, a=0, c="#FFEFA6"): return prendre("i:ecorce", large=l, c1=c, angle=a)


def beurre_en_barre():
    """Un tas de lingots à faire rêver un coffre-fort. Sauf que c'est du beurre : on a goûté, il manque un copeau."""
    s = Scene(); l, p, h = 84, 206, 46; x0, y0, _ = socle(3 * l, p)
    for n in range(3):
        if n: feuille(s, (x0 + n * l / 2 - 4, y0 + 2, n * h), (3 - n) * l + 6, p - 2, 24, n)
        for i in range(3 - n): lingot(s, (x0 + n * l / 2 + i * l, y0, n * h), l - 3, p, h, graine=n * 3 + i)
    u, v = ecran((x0 + l * 1.5, y0 + p * .42, 3 * h)); return s.pose(copeau(124, 8), u, v - 24, .4)


def beurre_en_tour():
    """Les mêmes, en tour, à l'heure de l'inventaire : le couteau est resté dans le dernier."""
    s = Scene(); a, b, h = 80, 168, 46; x, y, _ = socle(b, b); s.pose(flaque(262, "#FFE58C", 96, 4), 10, -26, 0)
    for n in range(4):
        if n == 2: feuille(s, (x - 2, y - 2, n * h), b + 4, b + 4, 26, 5)
        for i in (0, 1): e = 2 + i * (b - 4 - a); lingot(s, (x + e, y + 2, n * h) if n % 2 else (x + 2, y + e, n * h), a if n % 2 else b - 4, b - 4 if n % 2 else a, h, graine=n * 2 + i)
    u, v = ecran((x + b * .5, y + b * .30, 4 * h)); k = prendre("o:couteau", haut=300, c1="#7A4E30", c2=LAITON, angle=168); s.pose(tranche(k, y1=.66), u + 6, v - 10, .4); return s.pose(copeau(112, -6), u - 54, v - 46, .4)


def pointe(s, membres, graine, trempe=.13):
    """Une pointe de pâte persillée qui a trop goutté."""
    t = a_part(s); ramure(t, membres, IVOIRE, .10, .34, graine, bouts=.85); b = t.im.getbbox(); im = napper(bleuir(t.im.crop(b), t=.040, part=.62, graine=graine), "#FFF9E6", trempe, 1.7, graine, "#6A5C44", 5); return s.pose(im, (b[0] + b[2]) / 2 - t.ox, t.oy - b[3], .4)


def stalagmiette():
    """Mille ans de miettes tombées au même endroit, et la goutte qui les colle."""
    s = Scene(); pointe(s, [[(-4, 60, 190), (0, 150, 146), (8, 280, 90), (0, 410, 46), (5, 520, 12)], [(-78, 60, 100), (-94, 150, 66), (-88, 246, 12)], [(80, 56, 96), (98, 120, 62), (92, 196, 12)]], 5)
    miettes(s, (-52, 262, 56), (40, 230, 62), (-6, 196, 70), (-22, 330, 42), (-100, 130, 56), (100, 100, 52), (44, 300, 36), graine=20); return miettes(s, (-96, 52, 96), (-22, 92, 108), (62, 62, 104), (122, 20, 76), (-136, -4, 78), (-56, -16, 116), (32, -22, 126), (106, -26, 84), (-104, -26, 62))


def stalagmiettes():
    """Deux sœurs : la petite rattrape la grande, à une goutte par siècle."""
    s = Scene(); pointe(s, [[(82, 60, 170), (76, 150, 128), (88, 290, 78), (80, 410, 38), (86, 500, 11)], [(140, 50, 78), (148, 120, 54), (146, 190, 11)]], 14); miettes(s, (40, 226, 64), (110, 250, 58), (72, 316, 44), (140, 100, 60), graine=31)
    pointe(s, [[(-88, 50, 150), (-92, 120, 104), (-104, 230, 56), (-96, 330, 11)]], 9, .17); miettes(s, (-118, 150, 54), (-70, 170, 46), graine=41); return miettes(s, (-138, 26, 72), (-86, 44, 98), (-14, 40, 112), (66, 58, 108), (130, 18, 84), (-108, -22, 100), (-26, -26, 124), (70, -24, 112), (138, -18, 64), graine=7)


# ---------------------------------------------------------------------------------------------------------------------
# Les ambiances
# ---------------------------------------------------------------------------------------------------------------------
@functools.lru_cache(None)
def petit_gris(h, chapeau="#93A0AC", regard=0, dos=False, graine=1):
    """Un petit gris qui fait la tête, sous son feutre."""
    s = Scene(int(h * 1.6), int(h * 1.5)); s.oy = s.im.height - 10; s.pose(tour([(h * .20, 0), (h * .23, h * .10), (h * .20, h * .34), (h * .15, h * .64)], "#EFE6D2", .20, graine), 0, 0, 0)
    if not dos: visage(s, regard * h * .03, h * .30, h * .30, regard)
    s.pose(tour([(h * .20, h * .02), (h * .42, -h * .05), (h * .47, 0), (h * .45, h * .12), (h * .36, h * .27), (h * .20, h * .37), (h * .04, h * .40)], chapeau, .24, graine + 3, .16, brillant=.10), 0, h * .50, .5); return s.im.crop(s.im.getbbox())


def nuage(l, couleur="#7F93AC"):
    """Un petit nuage bien dodu."""
    W, H = int(l + 12), int(l * .62 + 12); y, x = np.mgrid[0:H, 0:W]; m = np.zeros((H, W), bool)
    for u, v, r in ((.20, .62, .17), (.40, .38, .22), (.64, .34, .20), (.82, .58, .16), (.50, .64, .22)): m |= (x - 6 - u * l) ** 2 + (y - 6 - v * l * .62 / .8) ** 2 < (r * l) ** 2
    m &= y < H - 8 - l * .06; m = ndi.gaussian_filter(m.astype(np.float32), 2.5) > .5; return contourner(image(_rampe(rvb(couleur), np.clip(_relief(m, l * .15) * _grain(H, W, 3, .05), 0, 2)), ndi.gaussian_filter(m.astype(np.float32), .8) * 255), 2)


def mousse(s, *l, c="#6FA294"):
    for x, y, g in l: s.pose(teinter(prendre("touffe-herbe", large=g), c, .75), x, y - g * .08, .2)
    return s


def petits_gris():
    """Cinq petits gris, cinq grises mines."""
    s = Scene(); s.pose(mycelium(440, 190, 30, 2), 0, -40, 0)
    for x, y, h, c, r in ((-86, 52, 190, "#86A0BE", 1), (92, 48, 178, "#A9BDD0", -1), (0, 26, 236, "#97AEC9", 0), (-142, 0, 132, "#A9BDD0", 1), (138, -6, 128, "#86A0BE", -1)): s.pose(petit_gris(h, c, r, graine=h), x, y, .4)
    return s.pose(taille(mycelium(190, 84, 12, 6, 4), 1), -52, -30, 0)


def petits_gris_faches():
    """Deux qui se tournent le dos. On ne sait plus qui a commencé."""
    s = Scene(); s.pose(mycelium(420, 180, 28, 13), 0, -40, 0); s.pose(petit_gris(226, "#97AEC9", -1, graine=5).rotate(5, Image.BICUBIC, expand=True), -78, 0, .3).pose(petit_gris(206, "#A9BDD0", 1, graine=8).rotate(-5, Image.BICUBIC, expand=True), 86, -4, .4); return s.pose(miette(54, 4), 6, -20, .4).pose(miette(38, 5), 38, -28, .4)


def petit_gris_sous_la_pluie():
    """Celui-là a même son nuage à lui."""
    s = Scene(); s.pose(mycelium(360, 160, 26, 17), 0, -36, 0); s.pose(petit_gris(210, "#86A0BE", 0, graine=2), 0, 0, .3); s.pose(nuage(210), 8, 226, .2)
    for x, y, h in ((-66, 190, 30), (72, 176, 34), (-88, 120, 26), (94, 108, 28)): s.pose(larme(h), x, y, .2)
    return s.pose(petit_gris(112, "#A9BDD0", -1, graine=4), 112, -10, .4)


@functools.lru_cache(None)
def sou(d, a=0, couleur="#EDBB42"):
    """Un sou d'Orvane couché : un grain de blé frappé au milieu."""
    def face(X, Y, l, c):
        r = d / 2; t = math.radians(a); u, v = (X * math.cos(t) + Y * math.sin(t)) / r, (-X * math.sin(t) + Y * math.cos(t)) / r; ro = np.hypot(u, v); g = (u / .30) ** 2 + (v / .56) ** 2; l = l * (.90 + .20 * _lisse(.80, .74, ro)) - .30 * np.exp(-((ro - .78) / .035) ** 2) + np.where(g < 1, .22 - .30 * u, 0) - .42 * np.exp(-((g - 1) / .16) ** 2) - .5 * np.exp(-(u / .035) ** 2) * (np.abs(v) < .46); return _rampe(rvb(couleur), np.clip(l, .1, 2))
    return tour([(d * .49, 0), (d * .5, d * .03), (d * .5, d * .11), (d * .48, d * .14)], couleur, .46, int(d), .05, lambda a, z, r, l, c: c * (.86 + .14 * np.sign(np.sin(a * 34)))[..., None], face, .3)


@functools.lru_cache(None)
def sou_debout(d, kx=.80, couleur="#EDBB42"):
    """Un sou qui tient sur la tranche."""
    n = int(d); f = prendre("i:jeton", haut=n, c1=couleur, c2="#D79A2C"); s = Scene(n * 2, n * 2); s.oy = n * 2 - 8; g = forme([(math.sin(t) * d * .15 * abs(math.sin(t)) ** .3, d * .28 + math.cos(t) * d * .27) for t in np.linspace(0, 6.28, 40)], "#FFD566", .10); s.pose(f, 0, 0, 0).pose(g, 0, d * .22, .35); fil(s, [(0, d * .30), (0, d * .70)], "#A8721C", d * .05); o = taille(s.im.crop(s.im.getbbox()), 1, kx)
    e = Scene(n * 2, n * 2); e.oy = n * 2 - 8; [e.pose(teinter(o, "#A8721C", .9, -.1), d * .11 - i, 0, 0) for i in range(int(d * .11))]; return e.pose(o, 0, 0, .3).im.crop(e.im.getbbox())


def mycelium(l, h, n=26, graine=1, e=5):
    """Une dentelle de fils blancs, posée au sol."""
    K = 2; r = random.Random(graine); im = Image.new("L", (int(l * K), int(h * K))); D = ImageDraw.Draw(im)
    def brin(x, y, a, L, w, g):
        q = r.uniform(-.09, .09)
        for _ in range(int(L / 6)): q = q * .8 + r.uniform(-.09, .09); a += q; X, Y = x + 6 * math.cos(a), y + 6 * math.sin(a); D.line((l / 2 * K + x * K, h / 2 * K + y * h / l * K, l / 2 * K + X * K, h / 2 * K + Y * h / l * K), fill=255, width=max(1, round(w * K))); x, y = X, Y; g > 0 and r.random() < .13 and brin(x, y, a + r.choice((-.9, .9)), L * .42, w * .66, g - 1)
    for i in range(n): brin(r.uniform(-.06, .06) * l, r.uniform(-.06, .06) * l, i / n * 6.283 + r.uniform(-.1, .1), l * r.uniform(.30, .44), e * r.uniform(.7, 1.1), 2)
    a = np.asarray(im.resize((int(l), int(h)), Image.LANCZOS)).astype(np.float32); f = np.clip(ndi.gaussian_filter(a, 5) * 1.1, 0, 120); return contourner(image(np.repeat(rvb("#F3F7F6")[None, None], int(h), 0).repeat(int(l), 1) * (.86 + .14 * (a / 255))[..., None], np.maximum(a, f)), 1, "#3A4650", .45)


def sous_au_sol():
    """Des sous à ras du sol, pris dans leurs fils blancs."""
    s = Scene(); s.pose(mycelium(430, 210, 30, 3), 0, -34, 0)
    for x, y, d, a in ((-96, 74, 116, 20), (92, 82, 108, -40), (-6, 40, 122, 70), (-136, 6, 104, -20)): s.pose(sou(d, a), x, y, .4)
    s.pose(sou_debout(128), 92, 18, .45).pose(sou(100, 40), 26, -24, .4); return s.pose(taille(mycelium(200, 90, 12, 8, 4), 1), 104, -34, 0)


def sous_en_pile():
    """Quelqu'un avait commencé à compter."""
    s = Scene(); s.pose(mycelium(420, 200, 28, 11), 0, -34, 0)
    for i in range(5): s.pose(sou(128, i * 37), -46 + (3, -5, 4, -2, 5)[i], 6 + i * 20, .4)
    return s.pose(sou(112, 30), 92, 44, .4).pose(sou(108, -30), 72, -22, .4).pose(sou(96, 80), 156, 0, .4).pose(taille(mycelium(170, 80, 10, 5, 4), 1), -110, -30, 0)


def sous_bois():
    """Ils poussent. Sur un pied de champignon, comme le reste."""
    s = Scene(); s.pose(mycelium(380, 180, 26, 21), 0, -30, 0); pied = lambda h: tour([(h * .16, 0), (h * .12, h * .3), (h * .10, h)], "#F3EBDA", .3)
    for x, y, h, d, a in ((-66, 40, 92, 118, 20), (76, 34, 74, 104, -30), (0, 2, 122, 140, 60), (-122, -6, 52, 84, 0), (128, -10, 48, 80, 40)): s.pose(pied(h), x, y, .3).pose(sou(d, a), x, y + h - d * .26, .4)
    return s


# ---------------------------------------------------------------------------------------------------------------------
# Le village
# ---------------------------------------------------------------------------------------------------------------------
def moellons(h=44, l=86, graine=4, part=.42, pate=IVOIRE):
    """Une peau de tour : de grosses pierres taillées dans la pâte persillée."""
    def f(a, z, r, li, c):
        n = np.floor(z / h); u = a * r + (n % 2) * l / 2; d = np.minimum(np.minimum(z % h, h - z % h), np.minimum(u % l, l - u % l)); ton = 1 + .10 * np.sin(n * 7.3 + np.floor(u / l) * 4.1); return persil(np.clip(li * ton * (1 + .16 * np.exp(-((d - 4.5) / 2) ** 2)), 0, 2), *marbrure(*li.shape, 15, graine, part), pate) * (1 - .50 * np.exp(-(d / 2.0) ** 2))[..., None]
    return f


def croute(r, h, graine=3, couleur="#C8863A", creux=.5):
    """Un toit de croûte bien cuite, craquelée, avec son bord qui rebique."""
    def craque(a, z, r, l, c): n = l.shape; b = lambda s, g: (lambda v: v / v.std())(ndi.gaussian_filter(np.random.default_rng(g).standard_normal(n), s)); e = np.minimum(np.abs(b(11, graine)), np.abs(b(17, graine + 1))); return c * (1 - .42 * np.exp(-(e / .07) ** 2))[..., None] + 26 * _lisse(.9, 2.2, b(14, graine + 2))[..., None]
    return tour([(r * .90, 0), (r * 1.02, h * .02), (r * 1.03, h * .07), (r * .93, h * .13), (r * (creux + .12), h * .42), (r * .26, h * .74), (r * .06, h)], couleur, .42, graine, .10, craque)


def serrure(h, couleur=LAITON, rayon=.12, graine=2):
    """Un trou de serrure, debout."""
    r = h * .30; return forme([(.27 * h, 0)] + [(r * math.cos(t), h - r + r * math.sin(t)) for t in np.linspace(-.9, math.pi + .9, 44)] + [(-.27 * h, 0)], couleur, rayon, graine, .05)


def jour(s, x, y, h):
    """Une petite fenêtre en trou de serrure, allumée."""
    s.pose(serrure(h, LAITON, .14), x, y, .35); s.pose(serrure(h * .72, "#FFDC7A", .5), x, y + h * .12, 0); return s.pose(lueur(round(h * 2.2), "#FFC95A", .40), x, y + h * .5, 0, "centre")


def tresse(n, d, cordon=None):
    """Une tresse d'ail : les têtes de part et d'autre, du plus petit en haut au plus gros en bas."""
    s = Scene(int(d * 3), int(d * (n * .5 + 4))); H = d * (n * .46 + .6); s.oy = s.im.height - int(d * .9); paille = "#D9B66A"
    for e in (-1, 1): fil(s, [(e * d * .10 * math.cos(i * 1.6), i * H / 9) for i in range(10)], paille, d * .13)
    for i in range(n)[::-1]: s.pose(prendre("i:ail", haut=d * (1.02 - .055 * i), c1="#FBF3E0", c2="#C79AC4", angle=(-1) ** i * 24), (-1) ** i * d * .30, i * d * .46 - d * .10, .4)
    if cordon: fil(s, [(0, -d * .10), (0, -d * .42)], cordon, d * .12); s.pose(boule(d * .30, LAITON), 0, -d * .36, .3, "centre")
    else: [fil(s, [(0, d * .02), (x * d, -d * .34)], paille, d * .06) for x in (-.14, 0, .14)]
    return s.im.crop(s.im.getbbox())


def maison_a_double_tour():
    """La maison à double tour : deux tours rondes, une serrure en guise de porte, et la clef sur le toit, pour ne plus la chercher."""
    s = Scene(1000, 900); s.pose(tour([(166, 0), (170, 12), (164, 236)], IVOIRE, .42, 2, .07, moellons(graine=6)), 0, 46); k = croute(186, 128, 5, "#D79A48", .62); s.pose(k, 0, 262, .45); c = prendre("i:cle", haut=150, c1=OR, c2="#D79A2C"); s.pose(c, 0, 374, .4)
    for e in (-1, 1): s.pose(tour([(104, 0), (100, 14), (92, 60), (90, 236), (102, 256), (102, 276)], IVOIRE, .42, 5 + e, .07, moellons(graine=9 + e)), e * 184, 6, .5); s.pose(croute(124, 176, 7 + e), e * 184, 262, .5); s.pose(boule(26, OR), e * 184, 442, .3, "centre"); jour(s, e * 190, 150, 74)
    s.pose(tour([(104, 0), (106, 12), (104, 16)], PIERRE, .42, 3, dessus="#E9E2CC"), 0, -34, .4); s.pose(serrure(222, LAITON, .07), 0, 6, .5); s.pose(serrure(178, "#7A4E30", .10), 0, 12, .3)
    for y in (34, 74): fil(s, [(-38 + y * .10, y), (38 - y * .10, y)], LAITON, 10)
    s.pose(volant(106), 0, 134, .5, "centre"); u = tresse(4, 38); return s.pose(u, 98, 70, .45)


def facette(s, points, im, lum=1.0, bord="#2C3A40"):
    """Une face plate, découpée dans une matière : les points (x, y) dans la scène."""
    X, Y = [p[0] for p in points], [p[1] for p in points]; x0, y1 = min(X) - 3, max(Y) + 3; w, h = int(max(X) - x0 + 4), int(y1 - min(Y) + 4); g = Image.new("L", (3 * w, 3 * h)); ImageDraw.Draw(g).polygon([(3 * (x - x0), 3 * (y1 - y)) for x, y in points], fill=255); m = np.asarray(g.resize((w, h), Image.LANCZOS)).astype(np.float32)
    c = np.asarray(im.resize((w, h), Image.BICUBIC)).astype(np.float32)[..., :3] * lum * (1 + .22 * np.exp(-((ndi.distance_transform_edt(m > 128) - 2.5) / 1.6) ** 2))[..., None]; return s.pose(contourner(image(c, m), 2, bord), x0 + w / 2, y1 - h, 0)


def part_de_bleu(s, x, y, k=1.0, pate="#F7F8E2", bleu="#2C93A6"):
    """Une part de bleu, la pointe à gauche, la croûte à droite."""
    p = lambda *l: [(x + k * u, y + k * v) for u, v in l]; m = lambda w, h, g: bleuir(matiere(pate, w, h, g, .05), pate, bleu, .060, .60, g); facette(s, p((46, 126), (86, 74), (86, 2), (46, 54)), matiere("#D9A24A", 60, 130, 3), .92); facette(s, p((-92, 88), (46, 126), (86, 74)), m(180, 60, 5), 1.10); return facette(s, p((-92, 88), (86, 74), (86, 0), (-92, 14)), m(180, 90, 8), .96)


def reverbleu():
    """Le réverbleu : une part de bleu qui n'a jamais vu le soleil, et qui s'est décidée à le remplacer."""
    s = Scene(700, 900); fer = "#46627E"; s.pose(tour([(64, 0), (66, 12), (44, 26), (30, 46), (20, 70), (16, 96), (15, 300), (24, 314), (16, 326), (56, 354), (100, 368), (102, 382)], fer, .36, 2, .06, brillant=.4), 0, 0)
    for y in (92, 308): s.pose(tour([(22, 0), (25, 5), (22, 11)], LAITON, .40, brillant=.4), 0, y, .3)
    s.pose(lueur(460, LUEUR, .85), 0, 490, 0, "centre")
    for x in (-60, 60): fil(s, [(x, 400), (x * 1.12, 574)], "#2F4860", 9)
    s.pose(lueur(300, "#D9FFF4", .80), 0, 470, 0, "centre"); part_de_bleu(s, 2, 396, .98); s.pose(lueur(260, LUEUR, .22), 0, 470, 0, "centre")
    for x in (-94, 94): fil(s, [(x, 390), (x * 1.12, 574)], fer, 11)
    s.pose(tour([(116, 0), (124, 9), (118, 20), (64, 60), (24, 82), (12, 100)], fer, .34, 3, .06, brillant=.4), 0, 536, .3); s.pose(boule(30, OR), 0, 648, .3, "centre"); return miettes(s, (-74, -16, 54), (66, -20, 62), (104, 4, 36), graine=3)


# ---------------------------------------------------------------------------------------------------------------------
# Les récoltes
# ---------------------------------------------------------------------------------------------------------------------
def degrade(im, couleur, y0, y1, force=.8):
    """Une teinte qui s'installe peu à peu, de la ligne y0 à la ligne y1 (en parts de la hauteur)."""
    a, b = np.asarray(im).astype(np.float32).copy(), np.asarray(teinter(im, couleur, force)).astype(np.float32); w = _lisse(min(y0, y1), max(y0, y1), np.arange(im.height) / im.height); w = (w if y1 > y0 else 1 - w)[:, None, None]; a[..., :3] = a[..., :3] * (1 - w) + b[..., :3] * w; return Image.fromarray(a.clip(0, 255).astype(np.uint8), "RGBA")


def pleurote(h, couleur="#F8C64C", graine=1, hurle=False):
    """Un pleurote qui pleure : le chapeau en éventail, les lamelles dessous, les yeux fermés très fort, et tout ce qui coule."""
    W = h * 1.22; c = lambda n, a, b, y, k=1.0: [(math.cos(t) * .5 * k * (1 + a * math.sin(5 * t + graine)), y + math.sin(t) * b) for t in np.linspace(0, math.pi, n)]; s = Scene(int(h * 1.8), int(h * 1.7)); s.oy = s.im.height - int(h * .3); n = "#4A2A2C"
    s.pose(forme([(x * W, y * h) for x, y in [(.10, 0), (.12, .10), (.28, .26)] + c(30, .02, .24, .36, .86) + [(-.28, .26), (-.12, .10), (-.10, 0)]], "#FFF4DA", .16, graine, .04), 0, 0, 0)
    for x in np.linspace(-.40, .40, 9): fil(s, [(x * W * .24, h * .08), (x * W * .62, h * .22), (x * W * .98, h * .38)], "#CFAE7C", h * .012)
    p = c(44, .055, .60, .40) + [(x, .40 - .10 * (1 - (x / .5) ** 2) + .022 * math.sin(x * 26 + graine)) for x in np.linspace(-.5, .5, 26)[1:-1]]; k = forme([(x * W, (y - .26) * h) for x, y in p], couleur, .17, graine, .05); s.pose(degrade(k, "#E58A34", .62, 1.0, .75), 0, h * .26, .35)
    for e in (-1, 1): fil(s, [(e * W * .25, h * .70), (e * W * .15, h * .635), (e * W * .06, h * .70)], n, h * .036); fil(s, [(e * W * .25, h * .84), (e * W * .10, h * .885)], n, h * .028); fil(s, [(e * W * .17, h * .63), (e * W * .205, h * .46), (e * W * .195, h * .26)], "#8FDBFA", h * .064); s.pose(larme(h * .27, "#5CC0F2"), e * W * .195, h * .04, .2)
    if hurle: s.pose(taille(boule(h * .22, "#7A2630", .1), 1.10, 1), 0, h * .50, 0, "centre").pose(taille(boule(h * .14, "#F0808A", .3), .7, 1), 0, h * .445, 0, "centre")
    else: fil(s, [(-h * .09, h * .48), (-h * .04, h * .53), (h * .03, h * .49), (h * .09, h * .52)], n, h * .032)
    return s.im.crop(s.im.getbbox())


def pleurotes_a_chaudes_larmes():
    """Un bouquet de pleurotes en gros chagrin, sur sa bûche : la flaque est tiède."""
    s = Scene(); s.pose(flaque(440, "#6CC6F0", 136, 3), 0, -54, 0); s.pose(prendre("i:buche", large=280, c1="#8A5A38", c2="#6FA294"), 0, -22, .4)
    for x, y, h, a, g in ((-134, 96, 196, 19, 2), (136, 92, 186, -19, 5)): s.pose(pleurote(h, "#F2B53C", g).rotate(a, Image.BICUBIC, expand=True), x, y, .4)
    s.pose(pleurote(262, "#F8C64C", 3, True), 0, 76, .5); return s


def coup_de_veine():
    """Un caillou, sa veine bleue qui luit, et un trèfle à quatre feuilles : ça, c'est un coup de veine."""
    s = Scene(); s.pose(lueur(420, LUEUR, .45), 0, 120, 0, "centre"); s.pose(prendre("i:pierre", haut=250, c1="#6D86A6", c2="#3FE6DA"), 0, 0, .3); s.pose(lueur(230, LUEUR, .30), 10, 110, 0, "centre"); x, y, t = 24, 306, .22
    fil(s, [(6, 178), (0, 236), (x, y)], "#3F8F38", 13)
    for k in range(4): a = math.radians(45 + 90 * k) + t; s.pose(prendre("i:coeur", haut=100, c1=("#63C24B", "#4FB043")[k % 2], angle=math.degrees(a) - 90), x + 56 * math.cos(a), y + 56 * math.sin(a), .35, "centre")
    s.pose(boule(20, "#B7EE8E", .3), x, y, .2, "centre"); return miettes(s, (-126, -10, 58), (120, -16, 66), graine=4)


def poutre_monnaie():
    """Une poutre de chêne qui fait porte-monnaie : le fermoir claque, et il reste des sous."""
    s = Scene(); l, p, h = 320, 100, 88; o = x, y, _ = socle(l, p); r = rondelle(200); pave(s, o, l, p, h, chene(l, h, 3, "#B27A48"), r, chene(l, p, 5, "#C28B56")); t = a_part(s); quad(t, [(x + 26, y + 16, h), (x + l - 26, y + 16, h), (x + l - 26, y + p - 16, h), (x + 26, y + p - 16, h)], matiere("#8E2F3A"), lum=.62); coller(s, t, 0, 2)
    A, B = ecran((x + 20, y + p / 2, h)), ecran((x + l - 20, y + p / 2, h)); M = ((A[0] + B[0]) / 2, (A[1] + B[1]) / 2); fil(s, [A, (M[0] - 30, M[1] + 122), (M[0] + 56, M[1] + 96), B], LAITON, 19); s.pose(boule(40, OR), M[0] + 2, M[1] + 128, .4, "centre")
    for u, v, d, a in ((-62, 34, 84, 10), (50, -6, 84, -30), (-10, 26, 92, 60), (-34, 2, 88, 100), (22, -18, 90, 20)): s.pose(sou(d, a), M[0] + u, M[1] + v, .4)
    s.pose(sou_debout(96), M[0] + 6, M[1] + 26, .4); fil(s, [A, (M[0] - 74, M[1] - 38), (M[0] + 6, M[1] - 74), B], LAITON, 19); s.pose(boule(40, OR), M[0] - 30, M[1] - 58, .4, "centre"); return s.pose(sou(84, 40), -126, -14, .4).pose(sou(76, -20), -72, -30, .4)


@functools.lru_cache(None)
def rondelle(n, couleur="#D9AC74", graine=6):
    """Du bois debout : les cernes, une gerce."""
    y, x = np.mgrid[0:n, 0:n] / n - .5; r = np.hypot(x, y * 1.05) + _bruit(n, n // 3, graine)[None] * .03; return image(_rampe(rvb(couleur), np.clip(1 + .14 * np.sin(r * 78) - .35 * _lisse(.44, .70, r), 0, 2)), np.full((n, n), 255))


# ---------------------------------------------------------------------------------------------------------------------
# Les communs aux couleurs des caves, et le signe du premier secret
# ---------------------------------------------------------------------------------------------------------------------
def cadrer(s, modele):
    """Ce qui se suit en file garde le pied de son modèle."""
    o = s.im.crop(s.im.getbbox()) if isinstance(s, Scene) else s; p, b = appui(modele); o.info["pied"] = f"{p / modele.width:.4f} {b / modele.width:.4f}"; return o


def muret(graine, part):
    """Le muret d'avant, en moellons de bleu ; la mousse a viré au vert-de-gris."""
    m = prendre("mur-pierres"); return cadrer(bleuir(changer(changer(m, "vert", "#5BA79B"), "jaune", "#7DB8A4"), "#FBF0D2", t=.034, part=part, graine=graine, garder=True), m)


def torche():
    """La torche des caves, en laiton de coffre."""
    m = prendre("torche"); a, b = np.asarray(m).astype(np.float32).copy(), np.asarray(teinter(m, LAITON, .80, .06)).astype(np.float32); y = np.arange(m.height)[:, None] / m.height; w = np.maximum(_lisse(.33, .37, y), _lisse(.22, .26, y) * (1 - _lisse(70, 120, a[..., :3] @ LUM)))[..., None]; a[..., :3] = a[..., :3] * (1 - w) + b[..., :3] * w; return cadrer(Image.fromarray(a.clip(0, 255).astype(np.uint8), "RGBA"), m)


def colonne():
    """Une colonne taillée d'un bloc dans la fourme, chapiteau et bagues de laiton."""
    s = Scene(); fut = lambda a, z, r, l, c: persil(np.clip(l * (1 + .20 * np.cos(a * 20)), 0, 2), *marbrure(*l.shape, 20, 6, .60)); s.pose(tour([(112, 0), (116, 10), (114, 30), (96, 40), (100, 54), (84, 66)], PIERRE, .42, 3), 0, 0); s.pose(tour([(84, 0), (88, 8), (84, 18)], LAITON, .42, brillant=.4), 0, 72, .3); s.pose(tour([(74, 0), (70, 20), (66, 262), (68, 276)], IVOIRE, .42, 4, peau=fut), 0, 88, .4)
    s.pose(tour([(68, 0), (76, 10), (72, 20), (94, 40), (100, 48), (100, 70)], LAITON, .42, brillant=.4, dessus=lambda X, Y, l, c: persille(l, 8, .5)), 0, 348, .4); return miettes(s, (-98, -14, 74), (-40, -30, 58), (90, -20, 80), graine=5)


def colonne_de_fourmes():
    """La colonne d'à côté : cinq fourmes l'une sur l'autre, et quelqu'un a trouvé un appartement au deuxième."""
    s = Scene(); y = 0
    for i, (r, h, x, p) in enumerate(((106, 74, 0, 0), (98, 70, 6, 1), (102, 72, -6, 0), (92, 68, 4, 1), (96, 70, -2, 0))):
        s.pose(tour([(r * .95, 0), (r, 8), (r * 1.01, h / 2), (r, h - 8), (r * .95, h)], ("#D79A48", IVOIRE)[p], .42, 3 + i, .10, (lambda a, z, r, l, c, g=i: persille(l, 4 + g, .55, t=.035)) if p else None, lambda X, Y, l, c, g=i: persille(l, 9 + g, .62)), x, y, .5); y += h
        if i == 1: s.pose(forme([(-24, 0), (24, 0)] + [(24 * math.cos(t), 26 + 24 * math.sin(t)) for t in np.linspace(0, math.pi, 20)], "#1C2630", .1), 22, y - 52, 0); [s.pose(boule(13, "#FFF7DC", .2), 22 + e * 9, y - 22, 0, "centre").pose(boule(6, "#1C2630", .9), 23 + e * 9, y - 22, 0, "centre") for e in (-1, 1)]
    s.pose(tranche(prendre("o:couteau", haut=200, c1="#8C5A34", c2=LAITON, angle=172), y1=.62), 26, y + 40, .4); return miettes(s, (-104, -12, 70), (-54, -28, 52), (96, -18, 64), graine=11)


def noeud(s, x, y, l, couleur="#D2452F"):
    """Un nœud de ruban : deux boucles, deux pans."""
    for e in (-1, 1): s.pose(tourner(forme([(0, l * .10)] + [(math.cos(v) * l * .24, l * .34 + math.sin(v) * l * .26) for v in np.linspace(-1.0, math.pi + 1.0, 24)], couleur, .30, 2, .04), -e * 68), x + e * l * .27, y + l * .04, .3, "centre"); fil(s, [(x, y), (x + e * l * .16, y - l * .26), (x + e * l * .13, y - l * .52)], couleur, l * .13)
    return s.pose(boule(l * .24, couleur, .4), x, y, .3, "centre")


def tresse_de_trop():
    """Le signe : trois tresses à la même hauteur, et une quatrième, bien lustrée, qui pend comme un cordon de sonnette."""
    s = Scene(); s.oy = 1000; b = lambda g, h: tour([(17, 0), (15, 10), (15, h)], CHENE, .40, g, .10)
    for e in (-1, 1): s.pose(b(4 + e, 392), e * 196, 0)
    ramure(s, [[(-232, 372, 30), (0, 378, 32), (232, 372, 30)]], CHENE, bouts=.9)
    for x, n in ((-126, 5), (-52, 5), (126, 5)): fil(s, [(x, 372), (x, 330)], "#D9B66A", 8); u = tresse(n, 56); s.pose(u, x, 354 - u.height, .4)
    fil(s, [(42, 400), (42, 236)], "#E8B53C", 10); u = tresse(5, 66, "#D2452F"); s.pose(regler(u, 1.06, 1.06, 1.05), 42, 270 - u.height, .5); noeud(s, 42, 262, 76); fil(s, [(42, 398), (118, 404), (190, 346)], "#E8B53C", 10); s.pose(boule(46, LAITON), 42, 398, .4, "centre").pose(boule(16, "#7A5420"), 42, 398, 0, "centre"); return s.pose(serrure(56, LAITON), 196, 318, .4)


P = "caves-de-roquefort-knox-"
RECETTES = {
    P + "stalagmiette": stalagmiette, P + "stalagmiette~2": stalagmiettes,
    P + "bleus-de-travail": bleus_de_travail, P + "bleus-de-travail~2": vestiaire, P + "bleus-de-travail~3": fourme_en_salopette,
    P + "beurre-en-barre": beurre_en_barre, P + "beurre-en-barre~2": beurre_en_tour,
    P + "petits-gris-mine": petits_gris, P + "petits-gris-mine~2": petits_gris_faches, P + "petits-gris-mine~3": petit_gris_sous_la_pluie,
    P + "sous-au-sol": sous_au_sol, P + "sous-au-sol~2": sous_en_pile, P + "sous-au-sol~3": sous_bois,
    P + "maison-a-double-tour": maison_a_double_tour, P + "reverbleu": reverbleu,
    "pleurotes-a-chaudes-larmes": pleurotes_a_chaudes_larmes, "coup-de-veine": coup_de_veine, "poutre-monnaie": poutre_monnaie,
    P + "-mur-pierres": lambda: muret(3, .62), P + "-mur-pierres~2": lambda: muret(12, .80), P + "-colonne": colonne, P + "-colonne~2": colonne_de_fourmes, P + "-torche": torche,
    "secret-caves-de-roquefort-knox-tresse": tresse_de_trop,
}
