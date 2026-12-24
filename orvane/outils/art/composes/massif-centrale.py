"""Le Massif-Centrale : béton brut, bois de palette, jaune de chantier, et la neige des prospectus."""
from composer import *
from composer import _bruit, _grain, _lisse, _rampe, _relief, _source, _tsv

BETON, BITUME, NUIT, AMBRE, CREME, PAPIER, BOIS, KRAFT, GRUYERE, ACIER, FICELLE, RUBAN = "#B4B7B2", "#565F68", "#2B3138", "#F2A61B", "#FFE293", "#F7F6F0", "#C08C52", "#C99C62", "#F6CB52", "#A9B4BC", "#E2C48E", "#9A6B3C"


# ---- Volumes : des boîtes vues de trois quarts, habillées de matière peinte (x vient vers nous à droite, y vers nous à gauche, z monte) ----
LAMPE, VUE = np.array([-.106, .601, .80]), np.array([.6124, .6124, .5])
def ecran(p): return (p[0] - p[1]) * .7071, p[2] * .866 - (p[0] + p[1]) * .3536
def vec(*p): return np.array(p, float)
def unite(v): return v / (np.linalg.norm(v) or 1)
def socle(l, p, z=0): return vec(-(l + p) / 4 - l / 2, -(l + p) / 4 - p / 2, z)      # le coin du fond d'un pavé dont le coin de devant tombe en (0, 0)


def quad(s, pts, im, lum=None, bas=.18, arete=.30):
    """Plaque une image sur quatre points de l'espace (haut gauche, haut droite, bas droite, bas gauche). bas : l'ombre qui monte du pied."""
    P = [np.array(p, float) for p in pts]; n = unite(np.cross(P[1] - P[0], P[3] - P[0])); n = n if n @ VUE > 0 else -n; lum = .66 + .50 * max(0, n @ LAMPE) if lum is None else lum
    q = [(s.ox + x, s.oy - y) for x, y in map(ecran, P)]; x0, y0 = [math.floor(min(v)) - 2 for v in zip(*q)]; w, h = [math.ceil(max(v)) - m + 4 for v, m in zip(zip(*q), (x0, y0))]; q = [(x - x0, y - y0) for x, y in q]; A, b = [], []
    for (x, y), (u, v) in zip(q, ((0, 0), (1, 0), (1, 1), (0, 1))): u *= im.width - 1; v *= im.height - 1; A += [[x, y, 1, 0, 0, 0, -u * x, -u * y], [0, 0, 0, x, y, 1, -v * x, -v * y]]; b += [u, v]
    t = im.transform((w, h), Image.PERSPECTIVE, np.linalg.lstsq(np.array(A), np.array(b), rcond=None)[0], Image.BICUBIC); m = Image.new("L", (w * 3, h * 3)); D = ImageDraw.Draw(m); Q = [((x + .5) * 3, (y + .5) * 3) for x, y in q]; D.polygon(Q, fill=255); D.line(Q + Q[:1], fill=255, width=4); m = np.asarray(m.resize((w, h), Image.LANCZOS)) / 255
    a = np.asarray(t).astype(np.float32).copy(); Y = np.mgrid[0:h, 0:w][0] / h; l = lum * (1 - bas * Y ** 2) * (1 + arete * np.exp(-((ndi.distance_transform_edt(m > .5) - 2.2) / 1.3) ** 2)); a[..., :3] *= l[..., None]; a[..., 3] *= m
    s.im.alpha_composite(Image.fromarray(a.clip(0, 255).astype(np.uint8), "RGBA"), (x0, y0)); return s


def coller(s, im, x, y, ombre=.35, trait=2):
    """Pose une image dont le coin haut gauche est au pixel (x, y) de la toile, avec son trait, et une ombre qui ne coûte rien."""
    if trait: im = contourner(im, trait); x -= 2 * trait; y -= 2 * trait
    if ombre:
        d = max(4, round(min(im.size) * .10)); R = (max(0, x - d), max(0, y - d), min(s.im.width, x + im.width + 3 * d), min(s.im.height, y + im.height + 3 * d)); g = Image.new("L", (R[2] - R[0], R[3] - R[1])); g.paste(im.getchannel("A"), (x - R[0] + d // 2, y - R[1] + d // 2)); f = np.asarray(s.im.crop(R)).astype(np.float32).copy()
        f[..., :3] *= 1 - np.asarray(g.filter(ImageFilter.GaussianBlur(d * .5)))[..., None] / 255. * ombre; s.im.paste(Image.fromarray(f.clip(0, 255).astype(np.uint8), "RGBA"), R[:2])
    s.im.alpha_composite(im, (x, y)); return s


def peindre(s, faces, ombre=.35, trait=2, **k):
    """Des faces [(quatre points, image)…] peintes à part, cernées, puis posées d'un coup."""
    q = [ecran(p) for pts, _ in faces for p in pts]; m = 5; x0, y0 = math.floor(s.ox + min(x for x, _ in q)) - m, math.floor(s.oy - max(y for _, y in q)) - m
    t = Scene(math.ceil(s.ox + max(x for x, _ in q)) - x0 + m, math.ceil(s.oy - min(y for _, y in q)) - y0 + m); t.ox, t.oy = s.ox - x0, s.oy - y0
    for pts, im in faces: quad(t, pts, im, **k)
    return coller(s, t.im, x0, y0, ombre, trait)


def droit(A, b, c):
    """Les quatre coins d'une face, dans l'ordre où l'image se lit à l'écran."""
    A = A + b if ecran(b)[0] < 0 else A; b = -b if ecran(b)[0] < 0 else b; A = A + c if ecran(c)[1] < 0 else A; c = -c if ecran(c)[1] < 0 else c; return [A + c, A + b + c, A + b, A]


def boite(s, o, u, v, w, mats, ombre=.3, trait=2, **k):
    """Une boîte, même penchée : un coin, trois arêtes, et la matière des faces au bout de u, au bout de v, au bout de w."""
    o, u, v, w = (np.array(q, float) for q in (o, u, v, w)); f = []
    for a, b, c, m in ((u, v, w, mats[0]), (v, u, w, mats[1]), (w, u, v, mats[2])): n = np.cross(b, c); n = n if n @ a > 0 else -n; f.append((droit(o + a if n @ VUE > 0 else o, b, c), m))
    return peindre(s, f, ombre, trait, **k)


def pave(s, o, l, p, h, gauche, droite=None, dessus=None, ombre=.35, trait=2, **k): return boite(s, o, (l, 0, 0), (0, p, 0), (0, 0, h), (droite or gauche, gauche, dessus or gauche), ombre, trait, **k)


def sur(s, o, l, p, h, face, im, a0, b0, a1, b1, **k):
    """Colle une image sur une face d'un pavé (g : gauche, d : droite, h : dessus), entre deux points donnés en parts de la face."""
    x, y, z = o; P, U, V = {"g": ((x, y + p, z + h), (l, 0, 0), (0, 0, -h)), "d": ((x + l, y + p, z + h), (0, -p, 0), (0, 0, -h)), "h": ((x, y, z + h), (l, 0, 0), (0, p, 0))}[face]; f = lambda a, b: np.array(P) + np.array(U) * a + np.array(V) * b
    return quad(s, [f(a0, b0), f(a1, b0), f(a1, b1), f(a0, b1)], im, **{"bas": .1, "arete": 0, **k})


# ---- Matières ----
def peau(l, couleur, a=None): return Image.fromarray(np.dstack([_rampe(rvb(couleur), np.clip(l, 0, 2)), np.full(l.shape, 255.) if a is None else a]).clip(0, 255).astype(np.uint8), "RGBA")


@functools.lru_cache(None)
def matiere(couleur, w=220, h=220, graine=1, force=.10, raies=0):
    """Un morceau de matière peinte ; raies : du carton."""
    l = _grain(h, w, graine, force); return peau(l * (1 + .045 * np.sin(np.arange(w) / raies * 2 * math.pi)) if raies else l, couleur)


@functools.lru_cache(None)
def beton(couleur=BETON, w=220, h=220, graine=1, trous=True):
    """Du béton brut : ses bulles, ses coulures, et les quatre trous de la banche."""
    r = random.Random(graine); l = _grain(h, w, graine, .07) * (1 + .07 * (_bruit(w, 9, graine) - .5)[None, :]); im = peau(l, couleur); d = ImageDraw.Draw(im)
    for _ in range(26): x, y, e = r.uniform(0, w), r.uniform(0, h), r.uniform(.8, 2.2); d.ellipse((x - e, y - e, x + e, y + e), fill="#8B8E8A")
    if trous:
        for x in (.14, .86):
            for y in (.16, .84): e = min(w, h) * .030; d.ellipse((x * w - e, y * h - e, x * w + e, y * h + e), fill="#6E726F"); d.arc((x * w - e, y * h - e, x * w + e, y * h + e), 20, 160, fill="#DADCD6", width=2)
    return im


@functools.lru_cache(None)
def rayures(w=220, h=40, pas=44, a=AMBRE, b=NUIT, penche=1.0, graine=1):
    """Le ruban jaune et noir des chantiers."""
    y, x = np.mgrid[0:h, 0:w]; v = np.mod(x + y * penche, pas) / pas; m = _lisse(0, .05, v) * (1 - _lisse(.5, .55, v)); l = np.clip(_grain(h, w, graine, .09), 0, 2)
    return Image.fromarray(np.dstack([_rampe(rvb(a), l) * m[..., None] + _rampe(rvb(b), l) * (1 - m[..., None]), np.full((h, w), 255.)]).clip(0, 255).astype(np.uint8), "RGBA")


@functools.lru_cache(None)
def planche(k, couleur=BOIS, couche=True, force=.5):
    """Une planche de la clôture, sans sa pointe ni son herbe ; couche : la fibre à l'horizontale."""
    a, b, c, d = ((.092, .232, .20, .68), (.297, .383, .25, .74), (.440, .530, .22, .70), (.583, .680, .20, .60), (.735, .868, .15, .54))[k % 5]; p = tranche(prendre("cloture"), a, c, b, d); p = teinter(p, couleur, force); p.putalpha(255); return p.transpose(Image.ROTATE_90) if couche else p


def bois(k, couleur=BOIS): return matiere(couleur, 60, 60, k + 30, .16), planche(k, couleur), planche(k + 2, couleur)


TONS = ("#CE9C5F", "#BD864B", "#DDB67C", "#AD773F", "#C9935A")
def palette(s, C, U, V, L=170, P=126, e=9, d=19, graine=1, couleur=BOIS, ombre=.28, manque=()):
    """Une palette : C le milieu du dessous, U le sens des planches, V la largeur. manque : les planches du dessus qu'elle a perdues."""
    C, U, V = np.array(C, float), unite(np.array(U, float)), unite(np.array(V, float)); N = np.cross(U, V); N = N if N[2] > 0 else -N; r = random.Random(graine); l = P * .19; b = []; ton = lambda: r.choice(TONS) if couleur == BOIS else couleur
    for j in (-1, 0, 1):
        g = V * (j * (P - l) / 2 - l / 2); b.append((C + g - U * L / 2, U * L, V * l, N * e, ton()))
        for i in (-1, 0, 1): b.append((C + g + U * (i * (L - l * 1.3) / 2 - l * .65) + N * e, U * l * 1.3, V * l, N * d, ton()))
    for j in range(5):
        if j not in manque: x = r.uniform(-.02, .03) * L; b.append((C + V * (j * P / 5 - P / 2 + P * .02) - U * (L / 2 - x) + N * (e + d), U * L, V * P * .165, N * e, ton()))
    for i, (o, u, v, w, c) in enumerate(sorted(b, key=lambda q: float((q[0] + (q[1] + q[2] + q[3]) / 2) @ VUE))): boite(s, o, u, v, w, bois(graine + i, c), ombre, 1)
    return s


H, D, Z = unite(vec(1, -1, 0)), unite(vec(1, 1, 0)), vec(0, 0, 1)      # à l'écran : vers la droite, vers nous, vers le haut
def penche(a): a = math.radians(a); return H * math.cos(a) + Z * math.sin(a)


def pli(s, x, y, a, n=2, L=200, P=110, graine=1, ep=34, glisse=.6, base=0, fond=0, **k):
    """n palettes serrées, couchées sur une pente de a degrés (négatif : elle monte vers la gauche). x, y : le pied à l'écran ; chaque couche glisse un peu plus haut que celle d'en dessous."""
    U = penche(a) if a > 0 else -penche(a); N = np.cross(U, D); N = N if N[2] > 0 else -N; O = H * x - D * (y * 2 + fond) + Z * base
    for i in range(n): palette(s, O + U * (L / 2 + ep * glisse * i) + N * i * ep, U, D, L, P, 9, ep - 18, graine + 7 * i, **k)
    return s


def dalle(s, x, y, l, a=8, g=1, bande=False, p=.62):
    """Un éclat de la dalle, soulevé, avec un bout de ligne jaune."""
    U = penche(a); N = np.cross(U, D); N = N if N[2] > 0 else -N; m = beton("#AEB1AD", 120, 90, g, False).copy(); d = ImageDraw.Draw(m)
    if bande: d.polygon([(38, 0), (62, 0), (76, 90), (52, 90)], fill=AMBRE)
    d.line([(90, 0), (84, 30), (98, 56), (88, 90)], fill="#5E6464", width=3); c = matiere("#8D9290", 60, 60, g); return boite(s, H * x - D * (y * 2 + l * p) - U * l / 2, U * l, D * l * p, N * l * .15, (c, c, m), .35, 2)


def gravats(s, x, y, l, g=0): im = teinter(prendre("pave-a-battre", large=l), "#A9ADAA", .95, .08); return s.pose(im.transpose(Image.FLIP_LEFT_RIGHT) if g % 2 else im, x, y, .3)


def blanc(im, epais, coulures, graine, couleur="#FBFCFB", clair=.42):
    """Une nappe blanche (neige, glaçage) dont les ombres restent claires."""
    o = np.asarray(napper(im, couleur, epais, coulures, graine)).astype(np.float32).copy(); a = np.asarray(im).astype(np.float32); c = o[..., :3]; m = (np.abs(c - a[..., :3]).sum(-1) > 24) & (c.min(-1) > 96) & (c.max(-1) - c.min(-1) < 40); w = ndi.gaussian_filter(ndi.binary_opening(m, iterations=1).astype(np.float32), .7)[..., None] * clair
    o[..., :3] = c + (rvb(couleur) - c) * w; return Image.fromarray(o.clip(0, 255).astype(np.uint8), "RGBA")


def neiger(s, epais=.07, coulures=.35, graine=2):
    """Il neige des prospectus : une couche blanche sur tout ce qui regarde le ciel."""
    b = s.im.getbbox(); o = Image.new("RGBA", s.im.size); o.paste(blanc(s.im.crop(b), epais, coulures, graine), b[:2]); s.im = o; return s


def clou(s, x, y, h, a, b):
    """Un clou tordu : il monte à a degrés, puis il part à b degrés."""
    p, q = math.radians(a), math.radians(b); X, Y = x + h * .5 * math.sin(p), y + h * .5 * math.cos(p); U, V = X + h * .5 * math.sin(q), Y + h * .5 * math.cos(q); fil(s, [(x, y), (X, Y)], ACIER, 10); fil(s, [(X, Y), (U, V)], ACIER, 10); return s.pose(taille(boule(34, "#C4CED4", .5), .42, 1).rotate(-b, Image.BICUBIC, expand=True), U, V, .2, "centre")


def chevron(s, x, y, b, a=60, n=4, P=92, graine=1, ep=32, dessus=26):
    """Des couches de palettes pliées en pointe, comme dans les livres de montagne : b, la demi-largeur du pied."""
    e = ep / math.sin(math.radians(a)); c = math.cos(math.radians(a))
    for i in range(n):
        p = b - (n - 1 - i) * e; L = p / c
        if L < 46: continue
        for k, plus in ((1, 0), (-1, dessus)):
            U = penche(a) if k > 0 else -penche(-a); N = np.cross(U, D); N = N if N[2] > 0 else -N; q = L + plus * (.5 + .5 * i / n); palette(s, H * (x - k * p) - D * y * 2 + U * q / 2, U, D, q, P, 8, ep - 16, graine + 11 * i + (5 if k > 0 else 0))
    return s


def palette_tectonique():
    """Deux plaques de palettes se rentrent dedans : ça plisse, et il neige sur les sommets."""
    s = Scene(900, 900); chevron(s, 34, 44, 138, 61, 4, 96, 3); chevron(s, -96, 14, 74, 57, 2, 84, 61); s = neiger(s, .075, .45, 4)
    dalle(s, -112, -22, 108, -8, 1, True); dalle(s, 116, -14, 120, 10, 2); gravats(s, 26, -22, 74); return clou(s, 62, 20, 66, 8, 62)


def pile(s, x, y, n, L=150, P=118, graine=1, ep=32, tourne=()):
    """Une pile de palettes à plat, vue de trois quarts ; tourne : de combien de degrés chaque étage a glissé."""
    for i in range(n): a = math.radians(tourne[i % len(tourne)] if tourne else 0); palette(s, H * x - D * y * 2 + Z * ep * i, (math.cos(a), math.sin(a), 0), (-math.sin(a), math.cos(a), 0), L, P, 8, ep - 16, graine + 9 * i)
    return s


def fanion(s, x, y, h, couleur=AMBRE):
    """Le sommet est pris : un petit drapeau sans rien d'écrit dessus."""
    fil(s, [(x, y), (x + 3, y + h)], "#8A5F38", 9); m = Image.new("L", (180, 120)); ImageDraw.Draw(m).polygon([(0, 4), (60, 14), (120, 6), (176, 44), (118, 72), (60, 84), (0, 88)], fill=255); m = m.filter(ImageFilter.GaussianBlur(1)); w = np.asarray(m); X = np.mgrid[0:120, 0:180][1]
    f = contourner(peau(np.clip(_relief(np.pad(w > 128, 3), 26)[3:-3, 3:-3] * (1 + .20 * np.sin(X / 17 + .6)), 0, 2), couleur, w), 3); f = taille(f, h * .52 / f.height); return s.pose(f, x + 3 + f.width / 2, y + h * .46, .3)


def palette_faille():
    """La faille : la moitié du plateau est montée d'un cran. Quelqu'un y a planté un fanion."""
    s = Scene(900, 900); pile(s, 62, 66, 7, 158, 128, 3, 32, (0, 3, -2)); pile(s, -72, 34, 4, 150, 122, 90, 32, (-2, 2, 0, 4)); s = neiger(s, .06, .55, 9); fanion(s, 72, 256, 92)
    dalle(s, 90, -14, 132, 12, 5, True); dalle(s, -108, -24, 96, -9, 6); return gravats(s, 0, -24, 78, 1)


def palette_eventail():
    """Une vague de palettes qui s'ouvre comme un éventail, juste avant de retomber."""
    s = Scene(900, 900)
    for i, a in enumerate((9, 28, 47, 66, 85)): U = penche(a); palette(s, H * -92 - D * 60 + U * (46 + 116), U, D, 232 - 4 * i, 96, 8, 18, 5 + 9 * i)
    s = neiger(s, .075, .45, 6); gravats(s, -104, -10, 116); dalle(s, 6, -22, 120, -6, 7, True); return clou(s, 104, 0, 70, -6, 52)


def palette_viaduc():
    """La faille s'est ouverte en dessous. On a garé dessus quand même."""
    s = Scene(900, 900); pile(s, -84, 44, 4, 88, 118, 41, 32, (0, 4, -3)); pile(s, 84, 44, 4, 88, 118, 77, 32, (3, -2, 0)); palette(s, H * 2 - D * 88 + Z * 128, H + Z * .03, D, 272, 126, 9, 18, 13, manque=(3,)); s = neiger(s, .06, .6, 12)
    s.pose(auto(ROUGE, 116).rotate(5, Image.BICUBIC, expand=True), 22, 158, .4); s.pose(cone(70), 2, 2, .35); dalle(s, -112, -22, 104, -8, 8, True); dalle(s, 116, -20, 108, 9, 9); return gravats(s, 40, -26, 62)


def palette_dos_rond():
    """Le tas a fait le dos rond : il plie, mais il ne rompt pas."""
    s = Scene(900, 900); f = lambda x, z, u, l, g: palette(s, H * x - D * 60 + Z * z, u, D, l, 92, 8, 18, g)
    for k, (r, n) in enumerate(((62, 3), (95, 4), (128, 5))):
        for c in (-1, 1): f(c * r, 46, Z - H * c * .001, 92, 81 + 4 * k + c)
        for i in sorted(range(n), key=lambda i: math.sin(math.pi * (i + .5) / n)): t = math.pi * (i + .5) / n; f(r * math.cos(t), 94 + r * math.sin(t), H * -math.sin(t) + Z * math.cos(t), 2 * r * math.tan(math.pi / 2 / n) + 14, 51 + 10 * k + i)
    s = neiger(s, .05, .5, 15); s.pose(cone(78), -4, 0, .35); dalle(s, -112, -22, 92, -8, 8); dalle(s, 110, -18, 104, 10, 9, True); return gravats(s, 44, -26, 62)


def coussin(l, h, rayon, couleur, relief=16, graine=1, trait=2):
    """Une tôle emboutie aux coins ronds : carrosserie, panneau, coussin."""
    m = Image.new("L", (l * 2, h * 2)); ImageDraw.Draw(m).rounded_rectangle((2, 2, 2 * l - 4, 2 * h - 4), rayon * 2, fill=255); a = np.asarray(m.resize((l, h), Image.LANCZOS)); im = peau(np.clip(_relief(np.pad(a > 128, 3), relief)[3:-3, 3:-3] * _grain(h, l, graine, .05), 0, 2), couleur, a); return contourner(im, trait) if trait else im


@functools.lru_cache(None)
def auto(couleur, l=120):
    """Une petite voiture toute ronde, vue de face : deux phares, un pare-brise, l'air un peu surpris."""
    s = Scene(l * 2, l * 2); k = l / 120; p = lambda im, x, y, o=.3: s.pose(im, x * k, y * k, o)
    for x in (-42, 42): p(coussin(round(26 * k), round(36 * k), round(9 * k), "#2C2F33", 6), x, 0)
    p(coussin(round(88 * k), round(62 * k), round(26 * k), couleur, 20), 0, 42); p(coussin(round(70 * k), round(36 * k), round(13 * k), "#BFE3EC", 12), 0, 58, 0); p(coussin(round(118 * k), round(52 * k), round(22 * k), couleur, 22), 0, 12, .25)
    for x in (-39, 39): p(boule(27 * k, "#FFF1B8", .9), x, 29, .3)
    p(coussin(round(40 * k), round(12 * k), round(5 * k), "#3A3F45", 4), 0, 24, 0); return p(coussin(round(104 * k), round(12 * k), round(6 * k), "#DDE3E4", 5), 0, 9).rendu()


@functools.lru_cache(None)
def feuillete(w=240, h=40, graine=1):
    """La tranche d'une dalle de béton qui aurait appris le métier de pâte feuilletée."""
    return strates(matiere("#C9BFA6", w, h, graine, .12), ["#E6C48A", "#A87437", "#F6E2B0", "#B9B4A6", "#DDB26B", "#8C6233", "#F0D498"], [.13, .05, .11, .06, .12, .04, .08], .06, 0, .95, graine)


@functools.lru_cache(None)
def glacage(n=300, a="#FFFDF7", b="#5A3F33"):
    """Le glaçage blanc, et ses chevrons au chocolat : ou bien des flèches de parking, on ne sait pas."""
    K = 3; N = n * K; im = Image.new("RGB", (N, N), a); d = ImageDraw.Draw(im)
    for j in range(-3, 12): d.line([(i * N / 60, j * N / 7.2 + abs((i / 60 * 3) % 1 - .5) * N / 4.4) for i in range(61)], fill=b, width=round(N * .026), joint="curve")
    c = np.asarray(im.filter(ImageFilter.GaussianBlur(K * .8)).resize((n, n), Image.LANCZOS)).astype(np.float32) * np.clip(_grain(n, n, 4, .03), 0, 1.2)[..., None]; return Image.fromarray(np.dstack([c, np.full((n, n), 255.)]).clip(0, 255).astype(np.uint8), "RGBA")


@functools.lru_cache(None)
def noix_de_creme(l, h, couleur=CREME):
    """Une noix de crème pochée : ronde, molle, claire même dans l'ombre."""
    n = 2 * l; y, x = np.mgrid[0:n, 0:n] / (n / 2) - 1; r = np.hypot(x, y); z = np.sqrt(np.clip(1 - r * r, 0, 1)); li = .96 + .30 * (-.40 * x - .62 * y + .42 * z) - .16 * _lisse(.80, 1, r); e = np.exp(-(((x + .34) / .22) ** 2 + ((y + .44) / .15) ** 2)) * .45
    c = _rampe(rvb(couleur), np.clip(li, 0, 2)); c = c * (1 - e[..., None]) + 255 * e[..., None]; return contourner(Image.fromarray(np.dstack([c, np.clip((1 - r) * n / 2, 0, 1) * 255]).clip(0, 255).astype(np.uint8), "RGBA").resize((l, h), Image.LANCZOS), 1, "#6B5326", .8)


def repere(a): a = math.radians(a); return vec(math.cos(a), math.sin(a), 0), vec(-math.sin(a), math.cos(a), 0)


def plateau(s, c, a, l, p, e=24, graine=1):
    """Une dalle : c, le milieu du dessous ; a, de combien elle a tourné."""
    u, v = repere(a); return boite(s, c - u * l / 2 - v * p / 2, u * l, v * p, Z * e, (feuillete(240, 40, graine + 5), feuillete(240, 40, graine), beton("#BDBFB8", graine=graine)), .4)


def garer(s, c, w, dir_, couleur, lum=1.0):
    """Une voiture debout sur ses roues en c, qui regarde vers dir_."""
    im = auto(couleur); q = w * im.height / im.width; U = np.cross(dir_, Z) * -1; U = U if ecran(U)[0] > 0 else -U; return quad(s, [c - U * w / 2 + Z * q, c + U * w / 2 + Z * q, c + U * w / 2, c - U * w / 2], im, lum, 0, 0)


def etage(s, c, a, l, p, h, voitures={}, graine=1, w=74):
    """Un étage de crème pochée ; dans certains trous, une voiture attend. voitures : {(face, rang): couleur}."""
    u, v = repere(a); r = random.Random(graine); boite(s, c - u * (l / 2 - 20) - v * (p / 2 - 20), u * (l - 40), v * (p - 40), Z * h, (matiere("#D8B567"), matiere("#EBCB7C"), matiere(CREME)), 0, 0); pose = []
    for f, m, A, B, d in (("g", l, u, v, p), ("d", p, v, u, l)):
        n = round(m / 53)
        for i in range(n): pose.append((f, i, c + A * (m * (i + .5) / n - m / 2) + B * (d / 2 - 17), B))
    for f, i, q, B in sorted(pose, key=lambda e: e[2][0] + e[2][1] + (30 if (e[0], e[1]) in voitures else 0)):
        k = voitures.get((f, i)); x, y = ecran(q)
        if k: garer(s, q + B * 34, w, B, k, 1.02 if f == "g" else .90)
        else: s.pose(noix_de_creme(round(50 * r.uniform(.98, 1.06)), round(h * .866 * 1.12)), x, y - 4, .22)
    return s


def coulure(s, pts, long=30, large=20, graine=1, couleur="#FFFDF7", mou=13):
    """Le glaçage qui déborde le long d'un bord, donné par ses points à l'écran."""
    r = random.Random(graine); K = 2; m = Image.new("L", (s.im.width * K, s.im.height * K)); d = ImageDraw.Draw(m); X = lambda x, y: ((s.ox + x) * K, (s.oy - y) * K); d.line([X(x, y - mou * .3) for x, y in pts], fill=255, width=mou * K, joint="curve")
    for (x0, y0), (x1, y1) in zip(pts, pts[1:]):
        n = max(1, round(math.hypot(x1 - x0, y1 - y0) / (large * 1.75)))
        for i in range(n): t = (i + r.uniform(.25, .75)) / n; x, y = x0 + (x1 - x0) * t, y0 + (y1 - y0) * t; e = large * r.uniform(.34, .52); a, b = X(x - e, y + 2), X(x + e, y - long * r.uniform(.35, 1.1)); d.rounded_rectangle((*a, *b), e * K, fill=255)
    m = m.resize(s.im.size, Image.LANCZOS).filter(ImageFilter.GaussianBlur(3)).point(lambda v: 255 if v > 118 else 0).filter(ImageFilter.GaussianBlur(.8)); b = m.getbbox(); a = np.asarray(m.crop(b)); return coller(s, peau(.80 + .26 * np.pad(_relief(np.pad(a > 128, 3), large * .42), 0)[3:-3, 3:-3], couleur, a), b[0], b[1], .4, 2)


def toit(s, c, a, l, p, e=24, graine=1, **k):
    """La dernière dalle, glacée à blanc."""
    u, v = repere(a); plateau(s, c, a, l, p, e, graine); q = c + Z * e; U, V = u * (l / 2 + 4), v * (p / 2 + 4); w = matiere("#FFFDF7", force=.03); boite(s, q - U - V, U * 2, V * 2, Z * 9, (w, w, glacage()), .3); q = q + Z * 7; return coulure(s, [ecran(q - U + V), ecran(q + U + V), ecran(q + U - V)], graine=graine, **k)


def barriere(s, x, y, a, l=120):
    """Une barrière de parking, levée."""
    s.pose(coussin(20, 46, 6, AMBRE, 8), x, y); b = rayures(l, 13, 34, "#F4F4EE", "#D8432F"); return s.pose(contourner(b, 2).rotate(a, Image.BICUBIC, expand=True), x + l * .42 * math.cos(math.radians(a)), y + 38 + l * .42 * math.sin(math.radians(a)), .3, "centre")


ROUGE, MENTHE, BLEU, CITRON = "#D8432F", "#7CC2A5", "#4F8FC0", "#F5B52B"
def tour(s, etages, l=208, p=192, h=60, e=25, vrille=0, x=0, y=0):
    """Dalle, crème, dalle, crème… et le glaçage. etages : pour chacun, ses voitures."""
    c = vec(-(l + p) / 4, -(l + p) / 4, 0) + H * x - D * y * 2; plateau(s, c, 0, l, p, e, 1); z = e
    for i, v in enumerate(etages): etage(s, c + Z * z, vrille * (i + .5), l, p, h, v, i); z += h; (toit if i == len(etages) - 1 else plateau)(s, c + Z * z, vrille * (i + 1), l, p, e, i + 2); z += e
    return c + Z * (z + 9)


def mille_parkings():
    """Un mille-feuille : béton, crème, béton, crème… et des voitures qui cherchent la sortie."""
    s = Scene(900, 1000); c = tour(s, ({("g", 1): ROUGE, ("d", 2): CITRON}, {("g", 3): MENTHE, ("d", 0): ROUGE}, {("g", 0): CITRON, ("d", 2): BLEU}, {("g", 2): BLEU, ("d", 1): MENTHE})); garer(s, c + vec(6, 30, 0), 70, vec(0, 1, 0), CITRON); x, y = ecran(c + vec(-20, -56, 0)); return barriere(s, x, y, 34, 104)


def mille_parkings_vrille():
    """Le même, vrillé : à force de tourner pour trouver une place."""
    s = Scene(900, 1000); c = tour(s, ({("g", 2): CITRON}, {("g", 0): ROUGE, ("d", 2): MENTHE}, {("g", 3): BLEU, ("d", 1): CITRON}, {("g", 1): MENTHE, ("d", 3): ROUGE}), 186, 178, vrille=-9); garer(s, c + vec(-4, 10, 0), 70, vec(1, 0, 0), ROUGE, .95); return s


def fourchette(s, x, y, h, a):
    """Une fourchette de géant, plantée là."""
    f = prendre("o:fourchette", haut=h, c1="#4B545D", c2=AMBRE, angle=180 + a); f = tranche(f, y1=.84); return s.pose(f, x, y, .45)


def miettes(s, x, y, l, c="#E6C48A"): return s.pose(prendre("i:miettes", large=l, c1=c), x, y, .3)


def mille_parkings_entame():
    """Quelqu'un a commencé par le haut. Il a laissé la fourchette, et une voiture au bord du vide."""
    s = Scene(900, 1000); l, p, h, e = 208, 192, 60, 25; c = vec(-(l + p) / 4, -(l + p) / 4, 0); z = 0
    for i, v in enumerate(({("g", 0): BLEU, ("d", 1): ROUGE}, {("g", 2): CITRON, ("d", 3): MENTHE})): plateau(s, c + Z * z, 0, l, p, e, i + 1); z += e; etage(s, c + Z * z, 0, l, p, h, v, i); z += h
    plateau(s, c + Z * z, 0, l, p, e, 3); z += e; q = c - vec(0, p * .27, 0)
    for i, v in enumerate(({("g", 3): ROUGE}, {("g", 0): MENTHE, ("d", 0): CITRON})): etage(s, q + Z * z, 0, l, p * .46, h, v, i + 5); z += h; (toit if i else plateau)(s, q + Z * z, 0, l, p * .46, e, i + 4); z += e
    z = 2 * (e + h) + e; x, y = ecran(c + vec(-38, 52, z)); miettes(s, x, y, 74); x, y = ecran(c + vec(62, 34, z)); fourchette(s, x, y, 330, -12); miettes(s, x + 6, y - 20, 104); garer(s, c + vec(14, 80, z), 70, vec(0, 1, 0), CITRON); return s


def tailler(s, polys, couleur, cote, trous=(), x=0, y=0, ep=(20, 12), graine=1, ombre=.35, sur_face=None, rond=0):
    """Une forme découpée dans une matière épaisse, percée de part en part. polys : des contours (x, y) ; trous : (x, y, rayon). On voit la tranche à droite et en haut."""
    P = [p for q in polys for p in q]; X0, Y1 = min(p[0] for p in P) - 6, max(p[1] for p in P) + 6; W, h = int(max(p[0] for p in P) - X0 + 6), int(Y1 - min(p[1] for p in P) + 6); K = 3; m = Image.new("L", (W * K, h * K)); d = ImageDraw.Draw(m)
    for q in polys: d.polygon([((a - X0) * K, (Y1 - b) * K) for a, b in q], fill=255)
    if rond: m = m.filter(ImageFilter.GaussianBlur(rond * K)).point(lambda v: 255 if v > 127 else 0)
    for a, b, r in trous: d = ImageDraw.Draw(m); d.ellipse(((a - r - X0) * K, (Y1 - b - r) * K, (a + r - X0) * K, (Y1 - b + r) * K), fill=0)
    m = np.asarray(m.resize((W, h), Image.LANCZOS)).astype(np.float32) / 255; dx, dy = ep; T = np.zeros((h + dy, W + dx, 4), np.float32); g = ndi.gaussian_filter(m, 2.5); gy, gx = np.gradient(g); q = np.sqrt(gx * gx + gy * gy) + 1e-4; li = np.clip(.72 + .34 * gy / q * (q > .004) + .20 * gx / q * (q > .004), .30, 1.1) * _grain(h, W, graine + 5, .10); C = np.dstack([_rampe(rvb(cote), np.clip(li, 0, 2)), np.full((h, W), 255.)])
    n = max(dx, dy)
    for i in range(n, 0, -1): u, v = round(dx * i / n), dy - round(dy * i / n); z = T[v:v + h, u:u + W]; w = m[..., None]; z[:] = z * (1 - w) + C * w
    F = peau(np.clip(_relief(np.pad(m > .5, 3), 9)[3:-3, 3:-3] * _grain(h, W, graine, .09), 0, 2), couleur); F = sur_face(F) if sur_face else F; F = np.asarray(F).astype(np.float32)[..., :3]; z = T[dy:dy + h, 0:W]; bord = ndi.gaussian_filter((ndi.distance_transform_edt(m < .5) < 2.2).astype(np.float32) * (m < .5), .6)[..., None] * (z[..., 3:] / 255); z[..., :3] *= 1 - bord * .5
    w = m[..., None]; z[..., :3] = z[..., :3] * (1 - w) + F * w; z[..., 3:] = np.maximum(z[..., 3:], w * 255); return coller(s, Image.fromarray(T.clip(0, 255).astype(np.uint8), "RGBA"), round(s.ox + x + X0), round(s.oy - y - Y1 - dy), ombre, 2)


def crochet(s, x, y, long, k=1.0):
    """La ficelle, et un crochet d'acier au bout."""
    fil(s, [(x, y), (x, y - long)], FICELLE, 8 * k); s.pose(boule(26 * k, "#8E979D", .6), x, y - long, .3, "centre"); t = [math.radians(v) for v in range(80, -200, -20)]; fil(s, [(x, y - long)] + [(x + 21 * k * math.cos(v), y - long - 34 * k + 21 * k * math.sin(v)) for v in t], ACIER, 9 * k); return s


CROUTE = "#D59A3A"
def troue(n, graine):
    """Les petits yeux du gruyère, ceux qui ne traversent pas."""
    def f(im):
        r = random.Random(graine); a = np.asarray(im).astype(np.float32).copy(); h, w = a.shape[:2]; y, x = np.mgrid[0:h, 0:w]
        for _ in range(n): u, v, q = r.uniform(0, w), r.uniform(0, h), r.uniform(3.5, 8); d = np.hypot((x - u) / 1.15, y - v) / q; m = (1 - _lisse(.8, 1.05, d))[..., None]; a[..., :3] *= 1 - m * (.30 + .20 * ((y - v) < 0))[..., None]; a[..., :3] *= 1 + .18 * (np.exp(-((d - 1.15) / .16) ** 2) * ((y - v) > 0))[..., None]
        return Image.fromarray(a.clip(0, 255).astype(np.uint8), "RGBA")
    return f


def socle_de_chantier(s, l, p, h, g=4, x=0, y=0):
    """Un bloc de béton et son ruban jaune et noir."""
    a = socle(l, p) + H * x - D * y * 2; pave(s, a, l, p, h, beton(graine=g), beton(graine=g + 1), beton(graine=g + 2)); sur(s, a, l, p, h, "g", rayures(180, 34), 0, .56, 1, 1); return sur(s, a, l, p, h, "d", rayures(180, 34, penche=-1.0), 0, .56, 1, 1)


def bloc(l, p, h, g=7): t = Scene(500, 500); return pave(t, socle(l, p), l, p, h, beton(graine=g), beton(graine=g + 1), beton(graine=g + 2)).rendu()


def grue_yere():
    """Une grue taillée dans une meule : les trous sont d'origine, la râpe est une erreur de casting."""
    s = socle_de_chantier(Scene(1000, 1000), 150, 132, 46); fil(s, [(4, 548), (-236, 452)], FICELLE, 7); fil(s, [(4, 548), (116, 474)], FICELLE, 7)
    tailler(s, [[(-42, 78), (42, 78), (34, 420), (-34, 420)], [(-48, 412), (48, 412), (48, 470), (-48, 470)], [(-34, 462), (34, 462), (9, 556), (-9, 556)], [(-40, 398), (-292, 436), (-300, 452), (-292, 464), (-40, 472)], [(40, 404), (138, 414), (138, 466), (40, 472)]], GRUYERE, CROUTE,
            [(-4, 116, 24), (12, 172, 15), (-10, 214, 21), (12, 262, 17), (-8, 310, 22), (12, 360, 14), (0, 508, 13), (-84, 436, 22), (-134, 440, 15), (-176, 444, 18), (-216, 447, 11), (-250, 450, 12), (76, 440, 18)], graine=3, rond=4, sur_face=troue(34, 2))
    s.pose(coussin(58, 60, 10, AMBRE, 14), -4, 402, .4).pose(coussin(40, 28, 7, "#BFE3EC", 8), -6, 424, 0); s.pose(bloc(76, 60, 66), 124, 356, .4); crochet(s, -232, 446, 62)
    s.pose(prendre("o:rape", haut=196, c1="#8E3A2C", c2=AMBRE, angle=180), -232, 172, .35); return gravats(s, 74, -10, 74)


def colis(l, p, h, g=1, c=KRAFT):
    """Un carton bien fermé, et son ruban."""
    s = Scene(600, 600); o = socle(l, p); k = matiere(RUBAN, graine=4, force=.05); pave(s, o, l, p, h, matiere(c, 240, 240, g, .09, 10), matiere(c, 240, 240, g + 1, .09, 10), matiere("#D8B27C", 240, 240, g + 2, .09, 10)); sur(s, o, l, p, h, "h", k, .41, 0, .59, 1); sur(s, o, l, p, h, "g", k, .41, 0, .59, .34); return s.rendu()


def grue_yere_relevee():
    """La même, flèche en l'air, avec un carton au bout du fil."""
    s = socle_de_chantier(Scene(1000, 1000), 150, 132, 46, 14); fil(s, [(76, 404), (-206, 548)], FICELLE, 7); fil(s, [(76, 404), (112, 300)], FICELLE, 7)
    tailler(s, [[(-42, 78), (42, 78), (36, 262), (-36, 262)], [(-60, 250), (128, 250), (128, 308), (-60, 308)], [(30, 300), (62, 300), (84, 408), (66, 412)]], GRUYERE, CROUTE, [(-6, 124, 23), (12, 178, 16), (-8, 222, 18), (88, 280, 16)], graine=8, rond=4, sur_face=troue(20, 5))
    tailler(s, [[(-48, 262), (18, 312), (-196, 564), (-220, 566), (-226, 546)]], GRUYERE, CROUTE, [(-26, 306, 20), (-62, 354, 22), (-98, 402, 17), (-130, 446, 18), (-160, 488, 12), (-186, 524, 11)], graine=9, rond=4, sur_face=troue(18, 6))
    s.pose(coussin(66, 56, 10, AMBRE, 14), -14, 256, .4).pose(coussin(46, 26, 7, "#BFE3EC", 8), -18, 276, 0).pose(bloc(70, 56, 58, 17), 112, 212, .4); crochet(s, -212, 556, 132); c = colis(108, 96, 74, 5); fil(s, [(-212, 376), (-272, 312)], FICELLE, 6); fil(s, [(-212, 376), (-152, 312)], FICELLE, 6)
    return gravats(s.pose(c, -212, 208, .3), -78, -14, 74, 1)


# ---- Les ambiances ----
@functools.lru_cache(None)
def prospectus(k):
    """Un prospectus sans un mot : une pastille, une bande, et c'est déjà trop."""
    im = Image.new("RGB", (240, 170), ("#FDFDFA", "#FFCF4A", "#FDFDFA", "#EAF3F9", "#FFF3D0")[k % 5]); d = ImageDraw.Draw(im)
    if k > 9: d.rectangle((0, 0, 240, 170), fill=("#FFCF4A", "#FFDD7A", "#F7B733")[k % 3])
    elif k % 5 == 0: d.ellipse((22, 34, 124, 136), fill=AMBRE); d.rectangle((146, 48, 216, 64), fill="#B9C3CB"); d.rectangle((146, 80, 204, 94), fill="#B9C3CB")
    elif k % 5 == 1: d.ellipse((66, 30, 176, 140), fill="#FFFDF4")
    elif k % 5 == 2: d.rectangle((0, 0, 240, 52), fill="#D8432F"); d.rectangle((26, 78, 106, 142), fill="#8FC0DD")
    elif k % 5 == 3: d.rectangle((0, 118, 240, 170), fill="#8FC0DD"); d.ellipse((90, 24, 160, 94), fill="#FFCF4A")
    elif k % 5 == 4: d.polygon([(0, 170), (240, 60), (240, 170)], fill="#7CC2A5")
    a = np.asarray(im).astype(np.float32) * np.clip(_grain(170, 240, k, .03), 0, 1.1)[..., None]; return Image.fromarray(np.dstack([a, np.full((170, 240), 255.)]).clip(0, 255).astype(np.uint8), "RGBA")


def tract(s, x, y, z, l, a, k, monte=(0, 0), ombre=.28):
    """Un prospectus posé en (x, y) à l'écran, à la hauteur z, tourné de a degrés ; monte : ce que gagnent ses deux bords."""
    u, v = repere(a); u = u + Z * monte[0]; v = v + Z * monte[1]; o = H * x - D * y * 2 + Z * z; return peindre(s, [([o - u * l / 2 - v * l * .35, o + u * l / 2 - v * l * .35, o + u * l / 2 + v * l * .35, o - u * l / 2 + v * l * .35], prospectus(k))], ombre, 1, lum=1.06 - .10 * monte[0], bas=0, arete=.05)


def congere(s, large, graine=1, n=16, haut=92):
    """Une congère de prospectus : un tas de neige, sauf que ça se lit."""
    b = teinter(prendre("i:farine-tas", large=large, c1="#EEF5FA"), "#EAF2F8", .75, .25); b = taille(b, haut / b.height, 1); s.pose(b, 0, -16, 0); r = random.Random(graine); p = []
    for i in range(n): t = r.uniform(-1, 1); y = r.uniform(0, 1); p.append((t * large * .43 * (1 - .75 * y), y * haut * .80))
    for i, (x, y) in enumerate(sorted(p, key=lambda q: -q[1])): tract(s, x, y - 8, 0, large * r.uniform(.19, .26), r.uniform(-70, 70), r.randrange(5) if i % 3 else 0, (r.uniform(-.35, .35), r.uniform(-.2, .3)))
    return s


def bateau(l):
    """Un petit bateau plié dans un prospectus."""
    s = Scene(500, 500); f = lambda pts, c, g, x=0: tailler(s, [[(a * l, b * l) for a, b in pts]], c, "#B7C6D1", ep=(4, 3), graine=g, ombre=.2)
    f([(-.24, .26), (0, .26), (0, .74)], "#FFD257", 2); f([(0, .26), (.25, .26), (0, .74)], "#F2A61B", 3); f([(-.52, .40), (0, .30), (0, 0), (-.30, 0)], "#FFFFFC", 4); f([(.52, .40), (0, .30), (0, 0), (.30, 0)], "#DDE8EF", 5); return s.rendu()


def prospec_tas():
    """Une congère de prospectus, et un bateau qui y a cru."""
    s = Scene(); congere(s, 380, 3, 19, 116); return s.pose(bateau(170).rotate(9, Image.BICUBIC, expand=True), 14, 84, .4)


@functools.lru_cache(None)
def boulette(d, couleur="#FBFCFA", graine=1, plis=34):
    """Un prospectus roulé en boule : des facettes, des plis clairs."""
    from scipy.spatial import cKDTree
    n = d * 2; r = np.random.default_rng(graine); q = r.random((plis, 2)) * n; y, x = np.mgrid[0:n, 0:n]; e, i = cKDTree(q).query(np.dstack([x, y]).reshape(-1, 2), 2); e = e.reshape(n, n, 2); i = i.reshape(n, n, 2)[..., 0]; u, v = x / d - 1, y / d - 1; t = np.arctan2(v, u)
    R = np.hypot(u, v) * (1.06 + .028 * np.sin(t * 6 + graine) + .022 * np.sin(t * 11 + 2)); z = np.sqrt(np.clip(1 - R * R, 0, 1)); p = r.standard_normal((plis, 2)); f = (p[i, 0] * (x - q[i, 0]) + p[i, 1] * (y - q[i, 1])) / n; li = .96 + .26 * (-.42 * u - .60 * v + .36 * z) + .42 * f + .10 * np.exp(-((e[..., 1] - e[..., 0]) / 5) ** 2) - .12 * _lisse(.86, 1, R)
    return contourner(Image.fromarray(np.dstack([_rampe(rvb(couleur), np.clip(li, 0, 2)), np.clip((1 - R) * d, 0, 1) * 255]).clip(0, 255).astype(np.uint8), "RGBA").resize((d, d), Image.LANCZOS), 2, "#46535E", .85)


def prospec_bonhomme():
    """Un bonhomme de neige en prospectus roulés en boule, avec son écharpe de chantier."""
    s = Scene(); congere(s, 330, 8, 12, 74); s.pose(boulette(184, graine=2, plis=26), 0, 16).pose(boulette(134, graine=5, plis=18), 2, 146, .4); s.pose(contourner(rayures(146, 32, 34), 2), 0, 148, .35); s.pose(contourner(rayures(32, 72, 34), 2).rotate(-10, Image.BICUBIC, expand=True), 44, 90, .35)
    for x in (-24, 26): s.pose(boule(19, "#2B3138", .8), x, 222, .2, "centre")
    s.pose(taille(recolorier(sans(prendre("i:carotte")), "#F0862B", "#F0862B").rotate(-58, Image.BICUBIC, expand=True), .30), -26, 172, .3); return s.pose(taille(tranche(bateau(200), .20, 0, .81, .62), 1), 4, 252, .4)


def avion(l):
    """Un avion en papier, qui a piqué du nez."""
    s = Scene(500, 500); f = lambda pts, c, g: tailler(s, [[(a * l, b * l) for a, b in pts]], c, "#B7C6D1", ep=(3, 2), graine=g, ombre=.25); f([(-.30, .92), (.10, .98), (0, 0)], "#FFFFFC", 1); f([(.10, .98), (.20, .70), (0, 0)], "#C3D2DC", 2); f([(.20, .84), (.52, .74), (0, 0)], "#FFD257", 3); return s.rendu()


def prospec_avion(): s = Scene(); congere(s, 370, 13, 18, 104); t = avion(250).rotate(-16, Image.BICUBIC, expand=True); s.pose(t, -6, 42, .4); return tract(tract(s, -40, 30, 0, 96, 20, 0, (.2, .1)), 52, 18, 0, 92, -34, 2, (-.2, .2))


def coeur(n=60):
    """Le contour d'une feuille de trèfle : la pointe en (0, 0), le creux en (0, 1)."""
    p = []
    for i in range(n): a = 2 * math.pi * i / n; x, y = 16 * math.sin(a) ** 3, 13 * math.cos(a) - 5 * math.cos(2 * a) - 2 * math.cos(3 * a) - math.cos(4 * a); p.append((x / 27, (y + 17) / 29))
    return p


@functools.lru_cache(None)
def trefle(d, voies=4, tourne=45, vert="#4FA13C", graine=1, ecrase=.80):
    """Un trèfle dont chaque feuille porte sa bretelle d'autoroute : on n'en sort jamais du premier coup."""
    K = 2; n = d * K; m = Image.new("L", (n, n)); r = Image.new("RGBA", (n, n)); D1, D2 = ImageDraw.Draw(m), ImageDraw.Draw(r); L = n * .47; C = coeur(90); ch = []
    for k in range(voies):
        a = math.radians(tourne + 360 / voies * k); f = lambda x, y, q=1.0: (n / 2 + L * q * (x * math.cos(a) + y * math.sin(a)), n / 2 - L * q * (y * math.cos(a) - x * math.sin(a))); D1.polygon([f(x * .98, y) for x, y in C], fill=255); ch.append([f(x * .66, .10 + y * .70) for x, y in C[45:] + C[:46]])
    for w, c in ((.135, "#F3EFE2"), (.112, "#46505A")):
        for q in ch: D2.line([(n / 2, n / 2)] + q + [(n / 2, n / 2)], fill=c, width=round(n * w * .72), joint="curve")
    for q in ch:
        for i in range(8, len(q) - 8, 6): D2.line(q[i:i + 3], fill="#FFC14A", width=round(n * .016))
    D2.ellipse((n * .445, n * .445, n * .555, n * .555), fill="#46505A"); w = np.asarray(m); l = _relief(w > 128, n * .075) * _grain(n, n, graine, .08); o = np.asarray(peau(np.clip(l, 0, 2), vert, w)).astype(np.float32).copy(); R = np.asarray(r).astype(np.float32); k = R[..., 3:] / 255 * (w[..., None] > 128); o[..., :3] = o[..., :3] * (1 - k) + R[..., :3] * np.clip(.55 + .45 * l[..., None], .5, 1.15) * k
    return contourner(Image.fromarray(o.clip(0, 255).astype(np.uint8), "RGBA").resize((d, round(d * ecrase)), Image.LANCZOS), 3, "#1C3416", .95)


def trefle_a_quatre_voies():
    """Il a percé la dalle, il a quatre voies, et quelqu'un y tourne depuis lundi."""
    s = Scene(); dalle(s, -58, 14, 110, -16, 3); dalle(s, 66, 10, 104, 18, 5, True); fil(s, [(0, 6), (-16, 70), (6, 190)], "#5DAE45", 20); gravats(s, 6, -26, 96)
    s.pose(trefle(330), 4, 210, .4, "centre"); return s.pose(auto(ROUGE, 74), 86, 232, .4)


def trefle_en_bande():
    """Un grand, un petit : l'échangeur, et sa sortie."""
    s = Scene(); dalle(s, 40, 14, 140, 9, 6, True); fil(s, [(-10, 4), (-40, 90), (-62, 190)], "#5DAE45", 18); fil(s, [(24, 4), (60, 60), (96, 96)], "#5DAE45", 14); s.pose(trefle(250, 4, 20, "#57AB40", 4, .74).rotate(9, Image.BICUBIC, expand=True), -64, 206, .4, "centre"); s.pose(trefle(176, 3, 0, "#79BF4A", 7, .80).rotate(-12, Image.BICUBIC, expand=True), 104, 104, .4, "centre"); return gravats(s, -2, -24, 104, 1)


# ---- Le village des chats ----
def masquer(im, pts):
    """Ne garde d'une matière que l'intérieur d'un contour, donné en parts de l'image."""
    im = im.copy(); m = Image.new("L", (im.width * 2, im.height * 2)); ImageDraw.Draw(m).polygon([(a * im.width * 2, b * im.height * 2) for a, b in pts], fill=255); im.putalpha(m.resize(im.size, Image.LANCZOS)); return im


def carton(c=KRAFT, g=1, ruban=0): im = matiere(c, 240, 240, g, .08, 9).copy(); (ImageDraw.Draw(im).rectangle((0, 120 - ruban, 240, 120 + ruban), fill=RUBAN) if ruban else None); return im


def queue(pts, epais, a="#DDB070", b="#8A5630", pas=.12):
    """Une queue de chat, rayée."""
    s = Scene(700, 900); fil(s, pts, a, epais); return strates(s.rendu(), [a, b], [pas, pas * .62], 0, .10, .92)


def oeil(l, h, ferme=False, couleur="#FFC94A"):
    """Une fenêtre en amande, éclairée, avec sa fente ; ou bien fermée : le chat-let dort."""
    s = Scene(300, 300); n = 40; f = lambda k, q=1: [(l / 2 * q * math.cos(math.pi * i / n), k * h / 2 * q * math.sin(math.pi * i / n) ** .8) for i in range(n + 1)]
    if ferme: fil(s, [(x, -abs(y) * .9) for x, y in f(1)], "#5A371F", 9); return s.rendu()
    im = Image.new("RGBA", (l * 2, h * 2)); d = ImageDraw.Draw(im); d.ellipse((0, 0, 2 * l - 1, 2 * h - 1), fill=couleur); im = im.resize((l, h), Image.LANCZOS); a = np.asarray(im).astype(np.float32).copy(); y, x = np.mgrid[0:h, 0:l]; a[..., :3] = rvb("#FFF3C0") + (rvb(couleur) - rvb("#FFF3C0")) * np.clip(np.hypot((x / l - .5) * 2, (y / h - .42) * 2), 0, 1)[..., None] ** 1.2
    im = contourner(Image.fromarray(a.clip(0, 255).astype(np.uint8), "RGBA"), 3, "#4A2C18", 1); d = ImageDraw.Draw(im); X, Y = im.width / 2, im.height / 2; d.ellipse((X - l * .085, Y - h * .42, X + l * .085, Y + h * .42), fill="#2B2320"); return im


def arche(l, h, couleur, relief=12, bas=0):
    """Une ouverture arrondie du haut (et un peu du bas)."""
    m = Image.new("L", (l * 2, h * 2)); d = ImageDraw.Draw(m); d.ellipse((2, 2, 2 * l - 3, 2 * l - 3), fill=255); d.rounded_rectangle((2, l, 2 * l - 3, 2 * h - 3), bas * 2, fill=255); d.rectangle((2, l, 2 * l - 3, 2 * h - 3 - bas * 2), fill=255); a = np.asarray(m.resize((l, h), Image.LANCZOS)); return contourner(peau(np.clip(_relief(np.pad(a > 128, 3), relief)[3:-3, 3:-3] * _grain(h, l, 3, .06), 0, 2), couleur, a), 2)


def chat_let(tourne=24, dort=False, c=("#E2B679", "#EBC58B", "#CB9A5F"), W=250, P=160, x=0, neige=.045, g=1):
    """Un chalet en cartons : deux oreilles pour toit, une chatière pour porte, et il ronronne quand on chauffe."""
    s = Scene(1000, 1000); a = math.radians(tourne); u, v = H * math.cos(a) + D * math.sin(a), D * math.cos(a) - H * math.sin(a); C = H * x + D * 6; p = lambda i, j, z: C + u * i + v * j + Z * z; e = lambda i, j, z: ecran(p(i, j, z)); k = 1 if tourne > 0 else -1
    if not dort: s.pose(queue([(0, 0), (36, 70), (74, 150), (56, 236), (92, 300), (128, 296)], 34), k * 158, 60, .3) if k > 0 else s.pose(queue([(0, 0), (36, 70), (74, 150), (56, 236), (92, 300), (128, 296)], 34).transpose(Image.FLIP_LEFT_RIGHT), k * 158, 60, .3)
    for i in ((-1, 1) if k > 0 else (1, -1)): boite(s, p(i * W / 4 - W / 4, -P, 0), u * W / 2, v * P, Z * 92, (carton(c[1], g + i, 13), carton(c[1], g + 2 + i, 13), carton(c[0], g)), .3)
    boite(s, p(-W / 2 - 6, -P - 4, 92), u * (W + 12), v * (P + 8), Z * 104, (carton(c[0], g + 5), carton(c[0], g + 6), carton(c[2], g + 7)), .35)
    haut = lambda q: (lambda n: (n if n[2] > 0 else -n) @ VUE > 0)(np.cross(q[1] - q[0], q[3] - q[0])); tri = [(.5, 0), (1, 1), (0, 1)]
    for i in ((-1, 1) if k > 0 else (1, -1)):                                      # deux pignons côte à côte : deux oreilles
        m, w, h, f, b, z = i * (W / 4 + 3), W / 4 + 12, 84 if dort else 116, 18, -P - 10, 194; r = matiere(c[2], 240, 240, g + 8 + i, .10, 9); pans = [q for q in ([p(m, f, z + h), p(m, b, z + h), p(m + w, b, z), p(m + w, f, z)], [p(m, b, z + h), p(m, f, z + h), p(m - w, f, z), p(m - w, b, z)]) if haut(q)]
        if pans: peindre(s, [(q, r) for q in pans], .35)
        for o, z0, z1, im in ((1, 0, 1, carton(c[0], g + 10 + i)), (.58, .10, .74, matiere("#F0A79A", graine=g + 3))): peindre(s, [([p(m - w * o, f, z + h * z1), p(m + w * o, f, z + h * z1), p(m + w * o, f, z + h * z0), p(m - w * o, f, z + h * z0)], masquer(im, tri))], .35 if o == 1 else 0, 2 if o == 1 else 1, arete=0)
    s = neiger(s, neige, .5, g + 2)
    for i in (-1, 1): X, Y = e(i * 62, 1, 154); s.pose(lueur(120, "#FFC94A", .5), X, Y, 0, "centre"); s.pose(oeil(62, 46, dort).rotate(-i * 7, Image.BICUBIC, expand=True), X, Y, .25, "centre")
    X, Y = e(0, 2, 128); s.pose(contourner(masquer(peau(np.clip(_grain(24, 34, 3, .05) * 1.05, 0, 2), "#E8837A"), [(0, .1), (.5, 0), (1, .1), (.5, 1)]), 2), X, Y, .2, "centre")
    for i in (-1, 1):
        for j, (y0, y1) in enumerate(((126, 142), (120, 118), (114, 96))): A, B = e(i * 30, 4, y0), e(i * 150, 34, y1); fil(s, [A, ((A[0] + B[0]) / 2, (A[1] + B[1]) / 2 + 5), B], FICELLE, 5)
    X, Y = e(0, 2, 0); s.pose(arche(82, 80, "#8A5630"), X, Y - 1, .3).pose(arche(64, 70, "#33241F", 6), X, Y - 1, 0).pose(arche(60, 58, "#F7BE55", 12), X, Y + 2, 0)
    boite(s, p(-W / 2 - 4, 2, 88), u * (W + 8), v * 28, Z * 9, bois(3, "#D9AE72"), .4)                       # le balcon de palette
    for i in range(7): boite(s, p(-W / 2 + i * (W - 22) / 6, 24, 94), u * 20, v * 5, Z * 26, (matiere(TONS[i % 5], graine=i), planche(i, TONS[i % 5], False), matiere(TONS[i % 5])), .2, 1)
    boite(s, p(-W / 2 - 4, 23, 112), u * (W + 8), v * 9, Z * 8, bois(6, "#D9AE72"), .3); s.im = regler(s.im, 1.13, 1.05, 1.15); return s


def chat_let_qui_dort():
    """Celui-ci dort en rond. Il neige dessus, il s'en moque."""
    s = chat_let(-24, True, ("#E6BE86", "#D9AC6E", "#C79358"), 256, 150, 0, .075, 21); q = Scene(700, 400); fil(q, [(-150, 30), (-90, 2), (0, -6), (84, 6), (128, 40), (112, 66)], "#DDB070", 32); im = strates(q.rendu().transpose(Image.ROTATE_90), ["#DDB070", "#8A5630"], [.09, .055], 0, 0, .92).transpose(Image.ROTATE_270); return s.pose(im, 26, -30, .35)


def corde(l, h, couleur=FICELLE, pas=17, graine=1):
    """Un tronc enroulé de corde, à faire ses griffes."""
    y, x = np.mgrid[0:h, 0:l]; u = x / l * 2 - 1; v = y + .16 * x; li = (.60 + .58 * np.clip(1 - .62 * (u + .34) ** 2, 0, 1)) * (.66 + .42 * np.sqrt(np.abs(np.sin(math.pi * v / pas)))) * (1 + .10 * np.sin((x * 1.5 + v * 2.2) / 3.1)) * _grain(h, l, graine, .06); return contourner(peau(np.clip(li, 0, 2), couleur), 2)


def rond_de_moquette(l, ep=24, dessus="#7DBF4E", cote="#4C8C38", graine=1, plat=.44):
    """Un plateau rond, en moquette bien verte."""
    h = round(l * plat); K = 2; W, T = l + 8, h + ep + 8; y, x = np.mgrid[0:T, 0:W]; f = lambda dy: np.hypot((x - W / 2) / (l / 2), (y - 4 - h / 2 - dy) / (h / 2)); r = random.Random(graine); poil = .012 * np.sin(np.arctan2(y - 4 - h / 2, x - W / 2) * 46 + graine); a = f(0) + poil < 1; b = (f(ep) + poil < 1) | ((np.abs(x - W / 2) < l / 2 - 1) & (y > 4 + h / 2) & (y < 4 + h / 2 + ep))
    c = _rampe(rvb(cote), np.clip((.92 - .30 * (x / W)) * _grain(T, W, graine, .16) * (1 + .10 * np.sin(x / 2.3)), 0, 2)); t = _rampe(rvb(dessus), np.clip((1.10 - .24 * (y / h)) * _grain(T, W, graine + 3, .14) * (1 - .20 * np.exp(-((f(0) - 1) / .05) ** 2)), 0, 2)); o = np.where(a[..., None], t, c); al = ndi.gaussian_filter((a | b).astype(np.float32), .7) * 255; return contourner(Image.fromarray(np.dstack([o, al]).clip(0, 255).astype(np.uint8), "RGBA"), 2)


def panneau(genre, d):
    """Un panneau de route sans rien dessus : même lui ne sait plus."""
    K = 4; n = d * K; im = Image.new("RGBA", (n, n)); D1 = ImageDraw.Draw(im); q = lambda k: [(n / 2 + n * k * x, n / 2 + n * k * y) for x, y in {"triangle": [(0, -.52), (.56, .42), (-.56, .42)], "losange": [(0, -.5), (.5, 0), (0, .5), (-.5, 0)], "fleche": [(-.5, -.26), (.22, -.26), (.5, 0), (.22, .26), (-.5, .26)]}[genre]]
    if genre == "rond":
        for k, c in ((.5, "#D8432F"), (.35, "#FBFAF3")): D1.ellipse((n / 2 - n * k, n / 2 - n * k, n / 2 + n * k, n / 2 + n * k), fill=c)
    else:
        for k, c in {"triangle": ((.96, "#D8432F"), (.62, "#FBFAF3")), "losange": ((1, "#FBFAF3"), (.74, "#F5B52B")), "fleche": ((1, "#FBFAF3"), (.80, "#3F86B8"))}[genre]: D1.polygon(q(k), fill=c)
    im = im.resize((d, d), Image.LANCZOS); a = np.asarray(im).astype(np.float32).copy(); a[..., :3] *= np.clip(_relief(np.pad(a[..., 3] > 128, 3), 5)[3:-3, 3:-3] * _grain(d, d, 4, .04), 0, 1.12)[..., None]; im = contourner(Image.fromarray(a.clip(0, 255).astype(np.uint8), "RGBA"), 2); return im.crop(im.getbbox())


def pendre(s, x, y, l, quoi, d, couleur):
    """Une clochette qui éclaire, ou une pelote, au bout d'une ficelle."""
    c = sans(_source("i:clochette")).rotate(24, Image.BICUBIC, expand=True) if quoi == "cloche" else _source("i:laine"); c = recolorier(c.crop(c.getbbox()), couleur, couleur); c = taille(c, d / c.height); fil(s, [(x, y), (x, y - l - 8)], FICELLE, 5)
    if quoi == "cloche": s.pose(lueur(round(d * 2.6), "#FFD36A", .6), x, y - l - d * .6, 0, "centre")
    return s.pose(c, x + (c.width * .10 if quoi != "cloche" else 0), y - l - d, .25)


def peluche(im, graine=1, force=.16): a = np.asarray(im).astype(np.float32).copy(); a[..., :3] *= _grain(a.shape[0], a.shape[1], graine, force)[..., None]; return Image.fromarray(a.clip(0, 255).astype(np.uint8), "RGBA")


def arbre_a_chats():
    """Le tilleul du village : un tronc à griffer, des feuilles en moquette, et du monde dans les branches."""
    s = Scene(1000, 1000); R = rond_de_moquette; s.pose(R(270, 30, "#8E9AA2", "#5F6B74", 2), 0, -34); s.pose(corde(64, 474, graine=2), 0, 24, .4); bras = lambda *p: fil(s, p, "#B98A55", 20)
    bras((0, 330), (70, 338), (136, 372)); s.pose(R(186, 24, "#86C853", graine=4), 146, 362); bras((0, 210), (-70, 216), (-136, 252)); s.pose(R(206, 26, "#74B848", graine=6), -146, 238); s.pose(prendre("m:chat-pelure", haut=150), -150, 288, .35); s.pose(tranche(prendre("m:chat-riot"), .05, 0, .615, .425), 146, 404, .35)
    s.pose(R(236, 30, "#93D35B", graine=8), 0, 470); s.pose(tranche(peluche(boule(196, "#86C853", .12)), y1=.62), 0, 524, .3); s.pose(boule(92, "#2D3A26", 0), 0, 542, 0)
    for x in (-20, 20): s.pose(oeil(28, 22), x, 582, 0, "centre")
    for i in (-1, 1): s.pose(contourner(masquer(matiere("#86C853", graine=3, force=.16), [(.5, 0), (1, 1), (0, 1)]), 2).resize((62, 68), Image.LANCZOS).rotate(-i * 20, Image.BICUBIC, expand=True), i * 66, 606, .3).pose(contourner(masquer(matiere("#F0A79A", graine=3), [(.5, 0), (1, 1), (0, 1)]), 2).resize((30, 36), Image.LANCZOS).rotate(-i * 20, Image.BICUBIC, expand=True), i * 65, 622, 0)
    for x, y, l, q, d, c in ((-88, 484, 26, "cloche", 54, AMBRE), (92, 482, 60, "laine", 50, "#D8432F"), (-222, 254, 34, "cloche", 50, AMBRE), (-92, 240, 48, "laine", 46, "#4F8FC0"), (214, 374, 34, "cloche", 54, AMBRE)): pendre(s, x, y, l, q, d, c)
    return s.pose(panneau("fleche", 104).rotate(-7, Image.BICUBIC, expand=True), 58, 176, .4).pose(panneau("rond", 62), -4, 246, .4).pose(panneau("losange", 66), 4, 92, .4)


# ---- Le donjon et le volcan ----
@functools.lru_cache(None)
def ferraille(w, h, graine=1, k=.78):
    """Des chariots passés à la presse : du grillage, des roues, des poignées rouges."""
    r = random.Random(graine); o = Image.new("RGBA", (w, h), (74, 84, 94, 255)); c, q = prendre("chariot"), prendre("m:chat-riot"); L = [tranche(c, .16, .06, .80, .56), tranche(q, .04, .44, .80, .74), tranche(c, .16, .06, .80, .56), tranche(c, .1, 0, 1, .74)]; p = [(x, y) for x in range(-40, w, 58) for y in range(-40, h, 58)] * 2; r.shuffle(p)
    for i, (x, y) in enumerate(p): im = taille(L[i % 4], k * r.uniform(.8, 1.2)); im = regler(im.rotate(r.uniform(0, 360), Image.BICUBIC, expand=True), r.uniform(1.05, 1.4), 1.05); t = Image.new("RGBA", o.size); t.paste(im, (x + r.randint(-20, 20), y + r.randint(-20, 20))); o.alpha_composite(t)
    return o


def presse(s, dessin, w, h, x, y, graine=1, relief=40, clair=1.0, teinte="#A9B4BC", ombre=.4):
    """Une forme pleine de chariots écrasés : dessin(d, K) trace la découpe (w × h) ; x, y : le milieu du pied."""
    K = 2; m = Image.new("L", (w * K, h * K)); dessin(ImageDraw.Draw(m), K); a = np.asarray(m.resize((w, h), Image.LANCZOS)); F = np.asarray(teinter(ferraille(w, h, graine), teinte, .28)).astype(np.float32).copy(); F[..., :3] *= (np.clip(_relief(np.pad(a > 128, 3), relief)[3:-3, 3:-3], 0, 1.5) * clair)[..., None]; F[..., 3] = a
    return s.pose(contourner(Image.fromarray(F.clip(0, 255).astype(np.uint8), "RGBA"), 4, "#1E2429", 1), x, y, ombre)


def rat_porte():
    """Un rat de chariots écrasés, la gueule en lanières : poussez, tirez, il n'a pas lu la pancarte."""
    s = Scene(1000, 1000); tube = lambda p, e=13, c="#C3CCD2": fil(s, p, c, e); rond = lambda x, y, r, n=30: [(x + r * math.cos(2 * math.pi * i / n), y + r * math.sin(2 * math.pi * i / n)) for i in range(n + 1)]
    for i in (-1, 1): presse(s, lambda d, K: d.ellipse((0, 0, 190 * K, 190 * K), fill=255), 190, 190, i * 182, 382, 3 + i, 60); tube(rond(i * 182, 477, 90)); s.pose(coussin(122, 122, 61, "#DB9185", 18), i * 182, 412, .3)
    tete = lambda d, K: d.polygon([(a * K, b * K) for a, b in ((26, 560), (0, 330), (44, 150), (130, 40), (260, 0), (390, 40), (476, 150), (520, 330), (494, 560))], fill=255); presse(s, tete, 520, 560, 0, 0, 5, 70)
    s.pose(arche(258, 300, "#15181C", 4), 0, -4, 0); s.pose(lueur(260, "#F2A61B", .55), 0, 10, 0)
    for i in range(7): x = -108 + i * 36; h = 262 - 12 * abs(i - 3) - (26 if i in (2, 5) else 0); s.pose(coussin(33, h, 5, "#3A424A", 9, i), x + (6 if i > 3 else -6 if i < 3 else 0), 286 - 10 * abs(i - 3) - h, .45)
    tube([(-136, 0), (-138, 170), (-112, 262), (-52, 304), (0, 312), (52, 304), (112, 262), (138, 170), (136, 0)], 20, "#D8432F")
    for x in (-25, 25): s.pose(coussin(46, 78, 6, "#FBFAF3", 10), x, 226, .4)
    presse(s, lambda d, K: d.ellipse((0, 0, 250 * K, 130 * K), fill=255), 250, 130, 0, 276, 8, 46, 1.08); s.pose(boule(82, "#D8736A", .8, .86), 0, 336, .45)
    for i in (-1, 1): s.pose(lueur(230, "#FFD257", .75), i * 112, 440, 0, "centre"); s.pose(boule(98, "#4B545D", .3), i * 112, 392, .4); s.pose(boule(76, "#FFD257", .9), i * 112, 403, 0); [fil(s, [(i * 84, 322 - 12 * j), (i * (190 + 10 * j), 330 - 34 * j), (i * (296 - 8 * j), 372 - 74 * j)], "#DDE4E8", 7) for j in range(3)]
    for j, (x, y, a, c) in enumerate(((-128, 540, 24, "#D8432F"), (128, 540, -24, "#4F8FC0"), (-68, 566, 11, AMBRE), (68, 566, -11, "#7CC2A5"), (0, 578, 0, "#D8432F"))): s.pose(prendre("i:capsule", haut=74, c1=c, c2="#F4EFE2").rotate(a, Image.BICUBIC, expand=True), x, y - 20, .45)
    for i in (-1, 1): s.pose(prendre("i:roue", haut=66, c1="#3A424A", c2="#C3CCD2"), i * 214, -22, .4)
    return s


@functools.lru_cache(None)
def palette_vue(a, L, n, g):
    """n palettes l'une sur l'autre, tournées de a degrés : l'image, et le coin où la coller."""
    s = Scene(420, 420); s.oy = 250; u, v = repere(a)
    for i in range(n): palette(s, Z * i * 24, u, v, L, L * .74, 7, 13, g + 5 * i)
    b = s.im.getbbox(); return s.im.crop(b), b[0] - s.ox, b[1] - s.oy


def puy_de_promo():
    """Un volcan de palettes, tout en haut des promotions. Il crache, il crache, et personne ne lit."""
    s = Scene(1300, 1240); r = random.Random(4); K, h = 9, 50; z = K * h; R = lambda q: 366 - 256 * (max(q, 0) / z) ** .86; ici = lambda a, q, y: D * -372 + H * q * math.cos(a) + D * q * math.sin(a) + Z * y
    for k in range(K):                                                            # les gradins, du bas vers le haut, de plus en plus grillés
        q = R(k * h) - 40; n = max(5, round(2 * math.pi * q / 104)); ImageDraw.Draw(s.im).polygon([(s.ox + x, s.oy - y) for x, y in (ecran(ici(2 * math.pi * i / 40, q + 8, k * h + h)) for i in range(40))], fill="#5B3B26")
        for i in sorted(range(n), key=lambda i: math.sin(2 * math.pi * (i + .5 * (k % 2)) / n)):
            a = 2 * math.pi * (i + .5 * (k % 2)) / n
            if math.sin(a) < -.35: continue
            im, x, y = palette_vue(round((math.degrees(a) - 45 + r.uniform(-6, 6)) / 15) * 15, 112, 2, 3 + (i * 7 + k) % 3); X, Y = ecran(ici(a, q, k * h)); coller(s, teinter(im, "#6A4436", .62 * (k / K) ** 1.3, -.34 * (k / K)), round(s.ox + X + x), round(s.oy - Y + y), .35, 0)
    X, Y = ecran(ici(0, 0, z)); s.pose(rond_de_moquette(238, 12, "#8A3B1C", "#5A2A18", 3), X, Y - 62, .3).pose(lueur(460, "#FFB02E", .95), X, Y + 30, 0, "centre").pose(contourner(taille(boule(192, "#FFC83C", .3), .40, 1)), X, Y - 36, 0)
    tapis = matiere("#3A424A", graine=5, force=.10).copy(); d = ImageDraw.Draw(tapis); [d.line([(0, y), (110, y + 46), (220, y)], fill="#5A656F", width=14) for y in range(-60, 260, 55)]       # le tapis roulant, en colimaçon
    P = [(math.radians(204 - 600 * i / 66), 12 + (z - 40) * i / 66) for i in range(67)]
    for (a0, z0), (a1, z1) in zip(P, P[1:]):
        if math.sin((a0 + a1) / 2) < -.10: continue
        A, B, C, E = ici(a0, R(z0) - 8, z0), ici(a1, R(z1) - 8, z1), ici(a1, R(z1) + 42, z1), ici(a0, R(z0) + 42, z0); q = [A, B, C, E] if ecran(B)[0] > ecran(A)[0] else [B, A, E, C]; peindre(s, [([q[3], q[2], q[2] - Z * 15, q[3] - Z * 15], rayures(60, 24, 30)), (q, tapis)], .4, 1, bas=0, arete=.1)
    for i in range(15): f = i / 15; a = math.radians(76 + 10 * math.sin(i * 1.3)); y = z * (1 - f * .80); x, y = ecran(ici(a, R(y) + 38 + 6 * f, y)); tract(s, x, y + 18, 0, 60 + 20 * f, r.uniform(-30, 30), 1 if i % 3 == 1 else 10 + i, (r.uniform(-.2, .2), -.35), .35)
    for i in range(92):                                                           # l'éruption : des prospectus jaunes, vierges
        a = math.radians(r.uniform(-58, 58)); q = 40 + 262 * math.sqrt((i + .5) / 92); x = X + q * math.sin(a) * 1.10; y = Y + 6 + q * math.cos(a) - (q * math.sin(a)) ** 2 / 520; tract(s, x, y, 0, r.uniform(42, 70), r.uniform(-90, 90), 1 if i % 4 == 0 else 10 + i, (r.uniform(-.8, .8), r.uniform(-.5, .9)), .2)
    for l, p, q, x, y, g in ((104, 80, 74, -316, 26, 2), (84, 92, 58, 312, 10, 5), (70, 60, 46, -226, -22, 8)): s.pose(bloc(l, p, q, g), x, y, .4)
    return gravats(gravats(s, 226, -20, 112), -128, -28, 92, 1).pose(prendre("chariot", haut=118), 84, -30, .4)


# ---- Les récoltes ----
def gousse(h, angle=0, regard=((0, 0), (0, 0), (0, 0)), vert="#6DB33C", miroir=False):
    """Une gousse ouverte : trois lentilles, trois regards."""
    im = prendre("i:gousse", c1=vert, c2="#F6F7EC"); s = Image.new("RGBA", im.size); d = ImageDraw.Draw(s)
    for (x, y, r), (a, b) in zip(((111, 258, 52), (188, 192, 55), (260, 137, 48)), regard):
        for q, c, k in ((.62, "#2F6B1E", 1), (.54, "#7FCB3E", 1), (.30, "#1C2418", 1.5)): d.ellipse((x + a * k - r * q, y + b * k - r * q, x + a * k + r * q, y + b * k + r * q), fill=c)
        d.ellipse((x + a - r * .34, y + b - r * .40, x + a - r * .06, y + b - r * .12), fill="#FFFFFF")
    im.alpha_composite(s.filter(ImageFilter.GaussianBlur(.7))); im = im.transpose(Image.FLIP_LEFT_RIGHT) if miroir else im; im = im.rotate(angle, Image.BICUBIC, expand=True); return taille(im.crop(im.getbbox()), h / im.crop(im.getbbox()).height)


def vrille(s, x, y, k=1, c="#8CCB52"): return fil(s, [(x, y)] + [(x + k * (34 + 20 * math.cos(math.radians(v)) * (1 - i * .045)), y + 46 + 20 * math.sin(math.radians(v)) * (1 - i * .045)) for i, v in enumerate(range(200, -260, -32))], c, 5)


def lentilles_de_contact():
    """Des lentilles qui te regardent. Elles cherchent le contact."""
    s = Scene(); f = lambda x, y, h, a: s.pose(recolorier(prendre("i:feuille", haut=h, angle=a), "#4E9A34", "#4E9A34"), x, y, .3)
    fil(s, [(0, 4), (-14, 90), (-70, 150)], "#5C9E3A", 11); fil(s, [(4, 4), (26, 100), (74, 170)], "#5C9E3A", 11)
    for q in ((-128, 40, 120, 40), (124, 34, 116, -40), (-20, 150, 130, 10), (-96, -14, 96, 62), (92, -16, 96, -62)): f(*q)
    vrille(s, -96, 190, -1); vrille(s, 118, 196, 1); s.pose(gousse(186, 8, ((-9, 6), (-12, 0), (-8, 6))), 74, 104, .4).pose(gousse(178, -6, ((8, 10), (10, 8), (6, 12)), "#7CC245", True), -76, 96, .4); s.pose(gousse(196, 38, ((0, 14), (0, 14), (0, 14)), "#8BD04F"), 2, -8, .45)
    for x, y, l, g in ((-66, -26, 84, 0), (62, -30, 74, 1)): p = teinter(prendre("pave-a-battre", large=l), "#59646F", .95); s.pose(p.transpose(Image.FLIP_LEFT_RIGHT) if g else p, x, y, .35)
    return s


def herbe_a_chats():
    """Une touffe d'herbe qui aurait pris l'habitude des chats : les oreilles, le grelot, et l'air de s'en moquer."""
    K = 2; W, h = 420, 400; im = Image.new("RGBA", (W * K, h * K)); d = ImageDraw.Draw(im); r = random.Random(5); X = lambda x, y: ((W / 2 + x) * K, (h - 20 - y) * K); T = []
    for i in range(330):
        a = r.uniform(0, 2 * math.pi); q = 118 * math.sqrt(r.random()); T.append((q * math.cos(a) * 1.10, 150 + q * math.sin(a) * .92))
    for k in (-1, 1):
        for i in range(74): u, v = sorted((r.random(), r.random())); p = [(k * 122, 178), (k * 104, 318), (k * 22, 244)]; w = (u, v - u, 1 - v) if i % 3 else (.06, .90, .04); T.append(tuple(sum(w[j] * p[j][c] for j in range(3)) for c in (0, 1)))
    for x, y in sorted(T, key=lambda q: -q[1] + 26 * r.random()):
        x0, y0 = x * .42 + r.uniform(-16, 16), r.uniform(-6, 12); l = r.uniform(6, 10); C = rvb("#2F7A26") + (rvb("#A6DE5C") - rvb("#2F7A26")) * min(1, max(0, .16 + .52 * r.random() + .20 * (y - 60) / 200 - x / 900)); cx, cy = x0 + (x - x0) * .22, y0 + (y - y0) * .62; g, e, m = [], [], []
        for i in range(13): f = i / 12; px, py = (1 - f) ** 2 * x0 + 2 * f * (1 - f) * cx + f * f * x, (1 - f) ** 2 * y0 + 2 * f * (1 - f) * cy + f * f * y; w = l * (1 - f) ** .7 * .5; g.append(X(px - w, py)); e.append(X(px + w, py)); m.append(X(px - w * .2, py))
        c = lambda k: tuple(int(min(255, v * k)) for v in C) + (255,); d.polygon(g + e[::-1], fill=c(.62)); d.polygon(g + m[::-1], fill=c(1.0)); d.line(m[9:], fill=(236, 246, 206, 255), width=2)
    im = contourner(im.resize((W, h), Image.LANCZOS), 3, "#17330F", .95); s = Scene(); s.pose(im, 0, -26, 0); f = recolorier(prendre("i:fleur", haut=66), "#B48CE0", "#FFE08A")
    for x in (-46, 46): s.pose(f, x, 152, .45, "centre")
    s.pose(contourner(masquer(matiere("#F08A9A", graine=2), [(0, .1), (.5, 0), (1, .1), (.5, 1)]), 6).resize((34, 26), Image.LANCZOS), 0, 112, .4, "centre")
    for i in (-1, 1): [fil(s, [(i * 34, 112 - 7 * j), (i * 92, 122 - 13 * j), (i * 156, 134 - 26 * j)], "#EEF6D8", 4) for j in range(3)]
    fil(s, [(-84, 52), (-44, 36), (0, 30), (44, 36), (84, 52)], "#D8432F", 13); c = sans(_source("i:clochette")).rotate(24, Image.BICUBIC, expand=True); c = recolorier(c.crop(c.getbbox()), "#F2B632", "#F2B632"); return s.pose(taille(c, 58 / c.height), 0, -26, .45)


def prisme(s, c, r, h, axe=(0, 0), n=6, tourne=0, cote="#5C6872", dessus="#97A5B0", g=1, bande=None):
    """Une colonne à six pans : c, le milieu du pied ; axe, de combien la tête penche (à droite, vers nous)."""
    W = Z * h + H * axe[0] + D * axe[1]; A = [math.radians(tourne + 360 * i / n) for i in range(n + 1)]; p = [c + (H * math.cos(a) + D * math.sin(a)) * r for a in A]; f = []
    for i in range(n):
        m = unite(p[i] + p[i + 1] - 2 * c)
        if m @ VUE <= 0.02: continue
        t = matiere(cote, 60, 160, g + i, .15).copy(); q = random.Random(g * 7 + i); D1 = ImageDraw.Draw(t); [D1.point((q.randrange(60), q.randrange(160)), fill="#F4F7FA") for _ in range(60)]; [D1.ellipse((x, y, x + 2, y + 2), fill="#FFFFFF") for x, y in ((q.randrange(58), q.randrange(158)) for _ in range(9))]
        if bande: t.alpha_composite(rayures(60, round(160 * (bande[1] - bande[0])), 30), (0, round(160 * (1 - bande[1]))))
        a, b = (p[i], p[i + 1]) if ecran(p[i])[0] < ecran(p[i + 1])[0] else (p[i + 1], p[i]); f.append((m @ VUE, ([a + W, b + W, b, a], t)))
    o = c + W; k = [(.5 + .5 * math.cos(a), .5 + .5 * math.sin(a)) for a in A]; peindre(s, [q for _, q in sorted(f, key=lambda e: e[0])], .4, 2, bas=.25); return peindre(s, [([o - H * r - D * r, o + H * r - D * r, o + H * r + D * r, o - H * r + D * r], masquer(matiere(dessus, graine=g, force=.12), k))], 0, 2, bas=0, arete=0)


def basalte_la():
    """Une main d'orgues de basalte : halte-là ! Le sucre qui brille, c'est du quartz. Goûte pas."""
    s = Scene(); r = 29; e = 50
    for i, h in enumerate((202, 254, 240, 184)): prisme(s, H * (i - 1.5) * e - D * 74, r, h, ((i - 1.5) * 11, 0), 6, 30, g=i * 9)
    prisme(s, H * 92 - D * 44, r, 142, (62, 0), 6, 30, g=50); [prisme(s, H * (i - 1.5) * e - D * 50, r, 122, (0, 0), 6, 30, g=70 + i * 9) for i in range(4)]; [prisme(s, H * (i - 1) * e - D * 14, r, 106, (0, 0), 6, 30, g=60 + i * 9, bande=(.20, .62)) for i in (0, 2, 1)]
    return gravats(s, -92, -28, 74, 1)


# ---- Les communs, à la mode du chantier ----
def rayer(im, y0, y1, pas=60, suit=True, x0=0, x1=1, penche=1.0):
    """Peint une bande jaune et noire à même la matière. suit : elle épouse le haut de l'image."""
    p = np.asarray(im).astype(np.float32).copy(); al = p[..., 3] > 110; h, w = al.shape; y, x = np.mgrid[0:h, 0:w]; t = np.where(al.any(0), al.argmax(0), 0).astype(np.float32) if suit else np.zeros(w, np.float32); t = ndi.gaussian_filter1d(ndi.maximum_filter1d(t, 41), 24) if suit else t; v = y - t[None, :]; m = _lisse(y0 - 1, y0 + 1, v) * (1 - _lisse(y1 - 1, y1 + 1, v)) * (x >= x0 * w) * (x <= x1 * w) * al * (np.abs(np.gradient(t)) < .95)[None, :]; L = p[..., :3] @ LUM; L = np.clip(L / max(1, L[m > .5].mean()), 0, 2); k = np.mod(x + v * penche, pas) / pas; k = (_lisse(0, .06, k) * (1 - _lisse(.5, .56, k)))[..., None]
    c = _rampe(rvb(AMBRE), L) * k + _rampe(rvb("#343C44"), L) * (1 - k); m = m[..., None] * .94; p[..., :3] = p[..., :3] * (1 - m) + c * m; return Image.fromarray(p.clip(0, 255).astype(np.uint8), "RGBA")


def en_beton(nom, couleur="#C3C6C0", force=.86, herbe="#8E9A5C"): return teinter(changer(prendre(nom), "vert", herbe), couleur, force)
def mur(): return rayer(en_beton("mur-pierres"), 34, 92)
def mur_affiche():
    """Le même mur, l'hiver : des prospectus collés, et la neige."""
    im = en_beton("mur-pierres", "#B4B9B8"); s = Scene(im.width, im.height + 60); s.oy = im.height; s.pose(im, 0, 0, 0)
    for x, y, k, a in ((-150, 176, 2, 24), (-20, 190, 0, 20), (96, 262, 4, 26), (184, 262, 1, 22)): p = taille(prospectus(k), .40); p = p.transform((p.width, p.height + 36), Image.AFFINE, (1, 0, 0, .38, 1, -36), Image.BICUBIC); s.pose(contourner(p, 1), x, y, .35, "centre")
    o = s.im.crop((0, 0, im.width, im.height)); o.putalpha(im.getchannel("A")); return blanc(o, .07, .55, 5)


def cloture():
    """Une clôture en planches de palette, et son ruban de chantier qui bâille."""
    im = teinter(changer(prendre("cloture"), "vert", "#8E9A5C"), "#CE9C5F", .55, .06); w, h = im.size; R = rayures(w, 26, 46); o = np.asarray(im).astype(np.float32).copy(); y, x = np.mgrid[0:h, 0:w]; c = 176 - 62 * x / w + 15 * np.abs(np.sin(x / w * math.pi * 4)); v = y - c; m = (_lisse(-13, -12, v) * (1 - _lisse(12, 13, v)) * (x > 14) * (x < w - 34))[..., None]
    q = np.asarray(R).astype(np.float32)[np.clip(v + 13, 0, 25).astype(int), x][..., :3] * (1.08 - .22 * np.cos(x / w * math.pi * 8) * .5 - .10 * (v / 13))[..., None]; b = ndi.gaussian_filter(m[..., 0], 4); b = np.roll(b, (7, 3), (0, 1))[..., None]; o[..., :3] = o[..., :3] * (1 - .45 * b); o[..., :3] = o[..., :3] * (1 - m) + q * m; o[..., 3] = np.maximum(o[..., 3], m[..., 0] * 255); return Image.fromarray(o.clip(0, 255).astype(np.uint8), "RGBA")


def torche(): return rayer(teinter(prendre("torche"), "#7B858D", .0), 150, 272, 44, False)
def colonne():
    """Un pilier de parking : il en a vu, des portières."""
    s = Scene(500, 700); a = socle(104, 104); [fil(s, [(x, 330), (x + k, 372), (x + 3 * k, 398)], "#A8623A", 7) for x, k in ((-34, -5), (2, 3), (36, 8), (4, -7))]; pave(s, a, 104, 104, 318, beton(graine=31), beton(graine=32), beton(graine=33, trous=False)); [sur(s, a, 104, 104, 318, q, rayures(150, 120, 60, penche=k), 0, .56, 1, .86) for q, k in (("g", 1.0), ("d", -1.0))]
    return gravats(gravats(s, -74, -8, 96), 72, -22, 78, 1)


def lanterne(): return rayer(prendre("lanterne"), 330, 420, 44, False, 0, .55)


# ---- Les signes des secrets ----
def cone(h, couleur="#F0672B"):
    """Un cône de chantier. Il était là avant toi."""
    s = Scene(400, 400); l = h * .30; boite(s, socle(h * .62, h * .62), vec(h * .62, 0, 0), vec(0, h * .62, 0), Z * h * .09, (matiere("#D9531E"),) * 3, .3, 2); y = h * .16; p = lambda a: l * (1 - a) + h * .045 * a
    tailler(s, [[(-p(0), y), (p(0), y), (p(1), h), (-p(1), h)]], couleur, couleur, ep=(1, 1), rond=2, ombre=.3); [tailler(s, [[(-p(a), y + (h - y) * a), (p(a), y + (h - y) * a), (p(b), y + (h - y) * b), (-p(b), y + (h - y) * b)]], "#FBFAF3", "#D8DADA", ep=(1, 1), ombre=0) for a, b in ((.24, .44), (.64, .80))]; return s.rendu()


def signe_boite():
    """La boîte aux lettres du bout du monde : grande comme une maison, avec une fente pour une seule lettre. Mince, la lettre."""
    s = Scene(1000, 1100); route = matiere("#4B545D", 220, 220, 3, .08).copy(); d = ImageDraw.Draw(route); [d.rectangle((102, y, 118, y + 34), fill="#FFC14A") for y in (18, 88, 158)]; [d.rectangle((x, 0, x + 8, 220), fill="#F3EFE2") for x in (12, 200)]
    boite(s, H * -150 - D * 150, H * 300, D * 210, Z * 16, (matiere("#6B7680"), matiere("#6B7680"), route), .3); arc = [(-150, 60)] + [(-150 + 150 * (1 - math.cos(math.radians(v))), 400 + 130 * math.sin(math.radians(v))) for v in range(0, 181, 9)] + [(150, 60)]
    tailler(s, [arc], "#FFC629", "#D98F12", ep=(96, 54), graine=2, ombre=.4, y=14); q = [(x * .86, 78 + (y - 60) * .95) for x, y in arc]; tailler(s, [q], "#FFD14A", "#E3A11C", ep=(4, 3), graine=5, ombre=.15, y=14)
    s.pose(coussin(150, 26, 10, "#E9A91E", 8), 0, 426, .4).pose(coussin(96, 24, 7, "#20262B", 4), 0, 398, 0).pose(coussin(80, 13, 6, "#FFF6D8", 5), 0, 402, 0, ).pose(boule(15, "#20262B", .9), 16, 401, 0)
    w = Scene(220, 220); X = lambda r, a: (r * math.cos(math.radians(-6 - 21 * a)), 100 + r * math.sin(math.radians(-6 - 21 * a))); [fil(w, [(0, 100), X(64, a)], "#FBFBF6", 2.6) for a in range(5)]; [fil(w, [X(r, a) for a in range(5)], "#FBFBF6", 2.6) for r in (26, 46)]; s.pose(w.im.crop(w.im.getbbox()), -88, 432, .2)
    s.pose(arche(52, 78, "#B06F0E", 8), 34, 82, .3).pose(boule(9, "#5B3A12", .6), 48, 114, 0); s.pose(contourner(coussin(16, 96, 5, "#D8432F", 6), 1), 192, 250, .4).pose(coussin(58, 34, 6, "#D8432F", 8), 212, 246, .4)
    e = Scene(140, 470); [fil(e, [(x, 0), (x, 366)], "#A8703C", 9) for x in (-17, 17)]; [fil(e, [(-17, 16 + 27 * i), (17, 16 + 27 * i)], "#D09A5E", 7) for i in range(13)]; s.pose(e.rendu().rotate(-9, Image.BICUBIC, expand=True), -92, 12, .4)
    s.pose(colis(110, 92, 70, 3), 148, -6, .4).pose(colis(76, 70, 50, 7, "#D9AE72"), 150, 88, .4).pose(cone(92), -196, -10, .4); return s


def ruban(p, w):
    """Le contour d'une route de largeur w, qui passe par p."""
    q = np.array(p, float); t = np.gradient(q, axis=0); t /= np.linalg.norm(t, axis=1)[:, None]; n = np.stack([-t[:, 1], t[:, 0]], 1) * w / 2; return [tuple(v) for v in q + n] + [tuple(v) for v in (q - n)[::-1]]


def signe_point():
    """Une question en bitume, plantée au milieu du rond-point. Il lui manque le point. Il manque toujours le point."""
    s = Scene(1000, 1100); s.pose(rond_de_moquette(400, 26, "#7DBF4E", "#7B8790", 5), 0, -30); s.pose(taille(boule(92, "#2F2A22", 0), .42, 1), 0, 66, 0).pose(prendre("i:miettes", large=120, c1="#8A5E37"), 62, 48, .2)
    p = [(108 * math.cos(math.radians(v)), 420 + 104 * math.sin(math.radians(v))) for v in range(196, -34, -6)]; x, y = p[-1]; p += [(x + (0 - x) * f - 26 * math.sin(math.pi * f), y + (262 - y) * f) for f in (.15, .3, .45, .6, .75, .9)] + [(-1, 246), (0, 226), (0, 200), (0, 176), (0, 150)]; q = np.array(p); L = np.r_[0, np.cumsum(np.hypot(*np.diff(q, axis=0).T))]; u = np.linspace(0, L[-1], 120); q = np.stack([ndi.gaussian_filter1d(np.interp(u, L, q[:, i]), 2.2, mode="nearest") for i in (0, 1)], 1)
    tailler(s, [ruban(q, 84)], "#4F5963", "#8D979E", ep=(30, 18), graine=4, ombre=.45); o = Image.new("RGBA", (s.im.width * 2, s.im.height * 2)); d = ImageDraw.Draw(o); X = lambda a: [((s.ox + x) * 2, (s.oy - y) * 2) for x, y in a]; b = ruban(q, 66); d.line(X(b[:120]), fill="#F3EFE2", width=10, joint="curve"); d.line(X(b[120:]), fill="#F3EFE2", width=10, joint="curve"); [d.line(X([tuple(v) for v in q[i:i + 6]]), fill="#FFC14A", width=15, joint="curve") for i in range(4, 114, 12)]
    s.im.alpha_composite(o.resize(s.im.size, Image.LANCZOS)); return s.pose(auto(ROUGE, 84), -122, 436, .4)


RECETTES = {"massif-centrale-palette-tectonique": palette_tectonique, "massif-centrale-palette-tectonique~2": palette_faille, "massif-centrale-palette-tectonique~3": palette_eventail, "massif-centrale-palette-tectonique~4": palette_viaduc, "massif-centrale-palette-tectonique~5": palette_dos_rond,
    "massif-centrale-mille-parkings": mille_parkings, "massif-centrale-mille-parkings~2": mille_parkings_vrille, "massif-centrale-mille-parkings~3": mille_parkings_entame,
    "massif-centrale-grue-yere": grue_yere, "massif-centrale-grue-yere~2": grue_yere_relevee,
    "massif-centrale-prospec-tas": prospec_tas, "massif-centrale-prospec-tas~2": prospec_bonhomme, "massif-centrale-prospec-tas~3": prospec_avion,
    "massif-centrale-trefle-a-quatre-voies": trefle_a_quatre_voies, "massif-centrale-trefle-a-quatre-voies~2": trefle_en_bande,
    "massif-centrale-chat-let": chat_let, "massif-centrale-chat-let~2": chat_let_qui_dort, "massif-centrale-arbre-a-chats": arbre_a_chats,
    "massif-centrale-rat-porte": rat_porte, "massif-centrale-puy-de-promo": puy_de_promo,
    "lentilles-de-contact": lentilles_de_contact, "herbe-a-chats": herbe_a_chats, "basalte-la": basalte_la,
    "massif-centrale--mur-pierres": mur, "massif-centrale--mur-pierres~2": mur_affiche, "massif-centrale--cloture": cloture, "massif-centrale--torche": torche, "massif-centrale--colonne": colonne, "massif-centrale--lanterne": lanterne,
    "secret-massif-centrale-boite": signe_boite, "secret-massif-centrale-point": signe_point}
