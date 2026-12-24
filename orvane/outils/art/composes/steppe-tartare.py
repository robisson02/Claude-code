"""La Steppe-Tartare : bœuf haché rubis, pain doré, herbe blonde, câpres vertes, et du jaune d'œuf qui coule partout."""
from composer import *
from composer import _bruit, _grain, _lisse, _rampe, _relief, _tsv
from atlas import appui

BOEUF, GRAS, MIE, CROUTE, JAUNE, BLOND, CAPRE, FEUILLE, LAINE, LILAS = "#B4302F", "#F0C9B4", "#F4CF84", "#9C5822", "#FFB612", "#B7A552", "#8FA03A", "#A8BA86", "#F3E6CC", "#9A5BC0"


# ------------------------------------------------------------------------------------------------ Les volumes : x vient vers nous à droite, y à gauche, z monte
LAMPE = np.array([-.106, .601, .80]); VUE = np.array([.6124, .6124, .5])
def ecran(p): return (p[0] - p[1]) * .7071, p[2] * .866 - (p[0] + p[1]) * .3536
def socle(l, p, z=0): return -(l + p) / 4 - l / 2, -(l + p) / 4 - p / 2, z      # le coin du fond d'un pavé dont le coin de devant tombe en (0, 0)
def rvba(c, a): return Image.fromarray(np.dstack([c, a]).clip(0, 255).astype(np.uint8), "RGBA")


def quad(s, pts, im, lum=None, bas=.18, arete=.30):
    """Plaque une image sur quatre points de l'espace (haut gauche, haut droite, bas droite, bas gauche). bas : l'ombre qui monte du pied."""
    P = [np.array(p, float) for p in pts]; n = np.cross(P[1] - P[0], P[3] - P[0]); n = n / (np.linalg.norm(n) or 1); n = n if n @ VUE > 0 else -n; lum = .66 + .50 * max(0, n @ LAMPE) if lum is None else lum
    q = [(s.ox + x, s.oy - y) for x, y in map(ecran, P)]; x0, y0 = [math.floor(min(v)) - 2 for v in zip(*q)]; w, h = [math.ceil(max(v)) - m + 4 for v, m in zip(zip(*q), (x0, y0))]; q = [(x - x0, y - y0) for x, y in q]; A, b = [], []
    for (x, y), (u, v) in zip(q, ((0, 0), (im.width - 1, 0), (im.width - 1, im.height - 1), (0, im.height - 1))): A += [[x, y, 1, 0, 0, 0, -u * x, -u * y], [0, 0, 0, x, y, 1, -v * x, -v * y]]; b += [u, v]
    t = im.transform((w, h), Image.PERSPECTIVE, np.linalg.lstsq(np.array(A), np.array(b), rcond=None)[0], Image.BICUBIC); m = Image.new("L", (w * 3, h * 3)); D = ImageDraw.Draw(m); Q = [((x + .5) * 3, (y + .5) * 3) for x, y in q]; D.polygon(Q, fill=255); D.line(Q + Q[:1], fill=255, width=4); m = np.asarray(m.resize((w, h), Image.LANCZOS)) / 255
    a = np.asarray(t).astype(np.float32).copy(); Y = np.mgrid[0:h, 0:w][0] / h; l = lum * (1 - bas * Y ** 2) * (1 + arete * np.exp(-((ndi.distance_transform_edt(m > .5) - 2.2) / 1.3) ** 2)); a[..., :3] *= l[..., None]; a[..., 3] *= m; s.im.alpha_composite(Image.fromarray(a.clip(0, 255).astype(np.uint8), "RGBA"), (x0, y0)); return s


def a_part(s): t = Scene(s.im.width, s.im.height); t.ox, t.oy = s.ox, s.oy; return t
def coller(s, t, ombre=.35, trait=2, fait=lambda i: i):
    """Pose sur la scène ce qu'on a peint à part, avec son trait et son ombre. fait : un dernier geste sur l'image (la napper, la tordre)."""
    b = t.im.getbbox(); im = fait(contourner(t.im.crop(b), trait)); return s.pose(im, (b[0] + b[2]) / 2 - t.ox, t.oy - b[3] - 2 * trait, ombre)


def pave(s, o, l, p, h, gauche, droite=None, dessus=None, ombre=.35, fait=lambda i: i, haut=1.0, **k):
    """Un pavé : coin du fond o, l vers la droite, p vers la gauche, h de haut ; une matière par face ; haut : le dessus plus étroit que le pied."""
    x, y, z = o; X, Y, Z = x + l, y + p, z + h; t = a_part(s); d, e = l * (1 - haut) / 2, p * (1 - haut) / 2; H = [(x + d, y + e, Z), (X - d, y + e, Z), (X - d, Y - e, Z), (x + d, Y - e, Z)]
    quad(t, H, dessus or gauche, bas=0, **k); quad(t, [H[3], H[2], (X, Y, z), (x, Y, z)], gauche, **k); quad(t, [H[2], H[1], (X, y, z), (X, Y, z)], droite or gauche, **k); return coller(s, t, ombre, 2, fait)


def onduler(im, a=5, graine=1, pas=60):
    """Rien n'est droit dans la steppe : la silhouette ondule de a pixels."""
    p = np.asarray(im).astype(np.float32); m = math.ceil(a); p = np.pad(p, ((m, m), (m, m), (0, 0))); H, W = p.shape[:2]; p[..., :3] *= p[..., 3:] / 255; dx = (_bruit(H, pas, graine) - .5) * 2 * a; dy = (_bruit(W, max(8, pas // 2), graine + 5) - .5) * 2 * a * .6; y, x = np.mgrid[0:H, 0:W].astype(np.float32)
    o = np.stack([ndi.map_coordinates(p[..., i], [y + dy[None], x + dx[:, None]], order=1) for i in range(4)], -1); o[..., :3] = np.where(o[..., 3:] > 1, o[..., :3] * 255 / np.maximum(o[..., 3:], 1), 0); return Image.fromarray(o.clip(0, 255).astype(np.uint8), "RGBA")


# ------------------------------------------------------------------------------------------------ Les matières
def mie(w, h, graine=1, couleur=MIE, bord=.15, trous=1.0, chaud=.42):
    """De la mie grillée : claire et trouée au milieu, dorée par coups de chaud, et la croûte brune sur les deux côtés."""
    r = np.random.default_rng(graine); z = np.zeros((h, w), np.float32)
    for _ in range(round(w * h / 230 * trous)):
        d = 1.6 + 11 * r.random() ** 3.4; e = d * r.uniform(.8, 1.7); x, y = r.uniform(0, w), r.uniform(0, h); x0, x1, y0, y1 = max(0, int(x - d)), min(w, int(x + d) + 2), max(0, int(y - e)), min(h, int(y + e) + 2); Y, X = np.mgrid[y0:y1, x0:x1]
        z[y0:y1, x0:x1] = np.minimum(z[y0:y1, x0:x1], -d * .9 * np.sqrt(np.clip(1 - ((X - x) / d) ** 2 - ((Y - y) / e) ** 2, 0, 1)))
    gy, gx = np.gradient(ndi.gaussian_filter(z, .8)); n = ndi.gaussian_filter(r.standard_normal((h, w)), (26, 15)); u = np.abs(np.linspace(-1, 1, w))[None] + .10 * (_bruit(h, 22, graine)[:, None] - .5); l = np.clip((1.0 + .40 * (gx * .46 + gy * .62) + .036 * z) * _grain(h, w, graine, .08), 0, 2)
    b = np.clip(chaud * (.55 + .8 * n / n.std()) + (_lisse(1 - 2.6 * bord, 1, u) if bord else 0), 0, 1)[..., None]; c = _rampe(rvb(couleur), l) * (1 - b) + _rampe(rvb("#CF8433"), l) * b
    if bord: k = _lisse(1 - 1.15 * bord, 1 - .75 * bord, u)[..., None]; c = c * (1 - k) + _rampe(rvb(CROUTE), l * (1.12 - .35 * _lisse(1 - bord, 1, u))) * k
    return rvba(c, np.full((h, w), 255.))


def croute(w, h, graine=1, couleur=CROUTE):
    """La croûte d'un pain bien cuit : brune, craquelée, plus claire par plaques."""
    r = np.random.default_rng(graine); n = ndi.gaussian_filter(r.standard_normal((h, w)), (7, 20)); n = n / n.std(); g = np.abs(ndi.gaussian_filter(r.standard_normal((h, w)), (5, 13))); g = g / g.std(); l = np.clip((1 + .05 * n - .22 * np.exp(-(g / .07) ** 2)) * _grain(h, w, graine, .10), 0, 2)
    b = np.clip(.38 + .24 * n, 0, 1)[..., None]; return rvba(_rampe(rvb(couleur), l) * (1 - b) + _rampe(rvb("#C98540"), l) * b, np.full((h, w), 255.))


def mou(m, couleur, rayon=16, brillant=.8, grain=.04, graine=1, fonce=None):
    """Une matière molle et lisse dont m est la découpe : jaune d'œuf, yaourt, feuille, câpre. fonce : la couleur du bord."""
    d = ndi.distance_transform_edt(np.pad(m, 2))[2:-2, 2:-2]; t = np.clip(d / max(rayon, 1), 0, 1); h = ndi.gaussian_filter(np.sqrt(1 - (1 - t) ** 2) * rayon, max(.8, rayon * .12)); gy, gx = np.gradient(h); l = (gx * .46 + gy * .62 + .64) / np.sqrt(gx * gx + gy * gy + 1)
    c = _rampe(rvb(couleur), np.clip((.50 + .74 * l) * _grain(*m.shape, graine, grain), 0, 2))
    if fonce: k = (.62 * np.exp(-d / (rayon * .45)))[..., None]; c = c * (1 - k) + _rampe(rvb(fonce), np.clip(.55 + .74 * l, 0, 2)) * k
    k = (_lisse(.70, .98, l) * .45 * brillant)[..., None]; c = c * (1 - k) + (rvb(couleur) * .5 + np.array([255, 246, 214]) * .5) * k; e = (_lisse(.95, .992, l) * brillant)[..., None]; return c * (1 - e) + 255 * e


def couler(im, epais=.16, coulures=1.0, graine=1, couleur=JAUNE, gros=5, n=None, fonce="#E07A06", brillant=.85, entre=(0, 1)):
    """Du jaune d'œuf (ou du yaourt) versé dessus : une couche lisse, brillante, qui déborde un peu et pend en gouttes rondes."""
    q = gros + 3; a = np.pad(np.asarray(im).astype(np.float32), ((q, q), (q, q), (0, 0))); al = a[..., 3] > 110; H, W = al.shape; r = random.Random(graine); xs = np.where(al.any(0))[0]; x0, x1 = xs.min(), xs.max(); L = x1 - x0; h = H * epais
    xx = np.arange(W) / W; al &= ((xx >= entre[0]) & (xx <= entre[1]))[None]; xs = np.where(al.any(0))[0]; x0, x1 = xs.min(), xs.max(); L = x1 - x0; haut = np.where(al.any(0), al.argmax(0), H).astype(np.float32); haut = np.convolve(np.pad(haut, 4, "edge"), np.ones(9) / 9, "valid"); y = np.arange(H)[:, None]; g = Image.fromarray(((y >= haut - gros) & (y <= haut + h * (.55 + .7 * _bruit(W, max(8, W // 5), graine)))).astype(np.uint8) * 255); D = ImageDraw.Draw(g); n = n or max(3, round(L / 34))
    for i in range(n):
        x = x0 + L * (i + r.uniform(.22, .78)) / n; e = r.uniform(.20, .34) * min(L / n, 46); f = haut[int(x)] + h * r.uniform(.8, 2.6) * coulures; D.rounded_rectangle((x - e, haut[int(x)], x + e, f), e, fill=255); D.ellipse((x - e * 1.25, f - e * 2.2, x + e * 1.25, f + e * .5), fill=255)
    large = ndi.binary_dilation(al, iterations=gros); m = ndi.gaussian_filter(np.asarray(g) / 255., 4.5) > .5; m = ndi.gaussian_filter((m & large).astype(np.float32), 1.6) > .5
    if not m.any(): return im
    o = np.roll(ndi.gaussian_filter(m.astype(np.float32), 5), (7, 3), (0, 1)) * ~m * al; a[..., :3] *= (1 - .50 * o)[..., None]; c = mou(m, couleur, min(15, max(6, L * .11)), brillant, .035, graine, fonce); v = np.clip((y - haut) / max(1, h * 2.2), 0, 1)[..., None]; c = c * (1 - .30 * (1 - v)) + np.array([255, 224, 92]) * (couleur == JAUNE) * .30 * (1 - v) * (c.mean(-1, keepdims=True) / 165).clip(0, 1.2) + c * .30 * (1 - v) * (couleur != JAUNE); w = ndi.gaussian_filter(m.astype(np.float32), .7); t = ndi.gaussian_filter((ndi.binary_dilation(m, iterations=2) & ~m).astype(np.float32), .6)[..., None] * .85
    a[..., :3] = a[..., :3] * (1 - t) + rvb(couleur) * .30 * t; a[..., :3] = a[..., :3] * (1 - w[..., None]) + c * w[..., None]; a[..., 3] = np.maximum(a[..., 3], np.maximum(w, t[..., 0]) * 255); o = Image.fromarray(a.clip(0, 255).astype(np.uint8), "RGBA"); return o.crop(o.getbbox())


def traits(W, H, plumes, encre="#2B3312", K=2, trait=3.4):
    """Des plumes de traits ronds : chaque plume est une liste de (points, largeur, couleur, lumière), cernée d'un seul coup. Du fond vers nous."""
    o = Image.new("RGBA", (W * K, H * K)); D = ImageDraw.Draw(o); e_ = tuple(int(v) for v in rvb(encre)) + (255,)
    def tirer(p, ep, f, dx=0, dy=0):
        Q = [((x + dx) * K, (y + dy) * K) for x, y in p]; D.line(Q, fill=f, width=max(1, round(ep * K)), joint="curve"); b = ep * K / 2
        for X, Y in (Q[0], Q[-1]): D.ellipse((X - b, Y - b, X + b, Y + b), fill=f)
    ton = lambda c, l: tuple(int(np.clip(v, 0, 255)) for v in _rampe(rvb(c) if isinstance(c, str) else c, np.array(float(np.clip(l, 0, 2)))))
    for P in plumes:
        for p, ep, c, l in P: tirer(p, ep + trait, e_)
        for p, ep, c, l in P: tirer(p, ep, ton(c, l * .82))
        for p, ep, c, l in P: tirer(p, ep * .52, ton(c, l * 1.16), -ep * .10, -ep * .16)
    return o.resize((W, H), Image.LANCZOS)


def touffes(s, *l, c="#6E9440"):
    """De la ciboulette au pied : (x, largeur)…"""
    for x, g in l: s.pose(teinter(prendre("touffe-herbe", large=g), c, .55), x, -g * .09, .25)
    return s


@functools.lru_cache(None)
def pompon(d, couleur=LILAS, n=170, graine=1):
    """Une fleur de ciboulette, ronde comme un feu d'artifice."""
    K = 3; o = Image.new("RGBA", (d * K, d * K)); D = ImageDraw.Draw(o); r = random.Random(graine); R = d * K / 2
    for i in range(n):
        a = r.uniform(0, 2 * math.pi); L = R * (.98 - .62 * i / n) * r.uniform(.85, 1); l = .55 + .85 * i / n + .25 * (-.5 * math.cos(a) - .6 * math.sin(a)); D.line((R + math.cos(a) * L * .25, R + math.sin(a) * L * .25, R + math.cos(a) * L, R + math.sin(a) * L), fill=tuple(int(min(255, v)) for v in _rampe(rvb(couleur), np.array(min(l, 1.7)))), width=round(R * .11))
    return contourner(o.resize((d, d), Image.LANCZOS), 1, "#2C1A33", .7)


def ciboulette(s, *l):
    """Des brins qui montent, et leur pompon : (pied, x, y, taille)…"""
    for p, x, y, d in l: fil(s, [(p, 0), (p + (x - p) * .3, y * .6), (x, y)], "#6E9440", 7); s.pose(pompon(d, graine=round(abs(x)) + 1), x, y, .25, "centre")
    return s


def tournure(profil, peindre, e=.42, mini=.60, K=2):
    """Un volume tourné, vu de trois quarts. profil : (rayon, hauteur)… du pied au sommet ; peindre(s, v, z, u) : la couleur, s la longueur en tournant (0 devant), v en montant le long du profil, z la hauteur, u l'angle. Rend l'image et les cartes s, v, z, u, l (la lumière)."""
    P = np.array(profil, float) * K; d = np.concatenate([[0], np.cumsum(np.hypot(*np.diff(P, axis=0).T))]); n = int(d[-1] * 1.5) + 2; t = np.linspace(0, d[-1], n); r, z = np.interp(t, d, P[:, 0]), np.interp(t, d, P[:, 1]); dr, dz = np.gradient(r), np.gradient(z); k = np.hypot(dr, dz) + 1e-6; nr, nz = ndi.gaussian_filter1d(dz / k, 2.5 * K, mode="nearest"), ndi.gaussian_filter1d(-dr / k, 2.5 * K, mode="nearest")
    R = r.max(); W = int(2 * R) + 6; H = int(z.max() + 2 * R * e) + 6; cx, cy = W / 2, H - R * e - 3; I = np.full((H, W), -1.); G = np.ones((H, W))
    for X in range(W):
        x = X + .5 - cx; q = r * r - x * x; o = np.where(q > 0)[0]
        if len(o) < 2: continue
        s = np.sqrt(q[o]); a = cy - z[o] + e * s; b = cy - z[o] - e * s; m = np.maximum.accumulate(a[::-1])[::-1]; v = a >= m; Y = np.arange(math.ceil(a[v].min()), min(H, math.floor(a[v].max()) + 1)); I[Y, X] = np.interp(Y, a[v][::-1], o[v][::-1].astype(float))
        h = min(a.min(), H); m = np.minimum.accumulate(np.minimum(b[::-1], h)); w = np.where((b[::-1] <= m) & (b[::-1] < h))[0]
        if len(w) > 1: Y = np.arange(max(0, math.ceil(b[::-1][w[-1]])), min(H, math.floor(h) + 1)); I[Y, X] = np.interp(Y, b[::-1][w][::-1], o[::-1][w][::-1].astype(float)); G[Y, X] = -1
    m = I >= 0; j = np.clip(I, 0, n - 1); L = lambda a: np.interp(j, np.arange(n), a); rr, zz, vv, nR, nZ = L(r), L(z), L(t), L(nr), L(nz); x = np.arange(W)[None] + .5 - cx; f = np.sqrt(np.clip(rr * rr - x * x, 0, None)) * G; u = np.arctan2(x, f); l = mini + .52 * np.clip((-.62 * x + .30 * f) / np.maximum(rr, 1) * nR + .72 * nZ, 0, 1)
    M = dict(s=u * rr / K, v=vv / K, z=zz / K, u=u, l=l); c = np.asarray(peindre(M["s"], M["v"], M["z"], u), np.float32) * l[..., None]; im = rvba(c * _grain(H, W, 5, .05)[..., None], m * 255.); T = (W // K, H // K); C = {q: np.asarray(Image.fromarray(a.astype(np.float32)).resize(T, Image.NEAREST)) for q, a in M.items()}; C["m"] = np.asarray(Image.fromarray(m.astype(np.uint8) * 255).resize(T, Image.LANCZOS)) / 255.
    return im.resize(T, Image.LANCZOS), C


def teintes(c, l): return rvb(c) * np.asarray(l)[..., None]
def melange(a, b, m): m = np.clip(np.asarray(m, np.float32), 0, 1)[..., None]; return a * (1 - m) + (rvb(b) if isinstance(b, str) else b) * m
def torsade(s, z, h, c1, c2, pas=16):
    """Une corde tressée qui fait le tour : sa couleur, et où elle est (z : la hauteur depuis son milieu, h : sa grosseur)."""
    q = ((s + z * 1.5) / pas) % 1; w = np.sqrt(np.clip(1 - (z / (h / 2)) ** 2, 0, 1)); return teintes(c1, .55 + .55 * w * np.sin(q * math.pi) ** .6 + .12 * z / h) * (q < .5)[..., None] + teintes(c2, .55 + .55 * w * np.abs(np.sin(q * math.pi)) ** .6 + .12 * z / h) * (q >= .5)[..., None], np.abs(z) < h / 2


# ------------------------------------------------------------------------------------------------ Les mouillettes
def mouillette(s, x, y, h, l=80, p=80, graine=1, jaune=.15, penche=0, coulures=1.0, haut=.92, croque=()):
    """Une mouillette debout : la mie dorée d'un côté, la croûte de l'autre, et le bout trempé dans l'œuf. croque : des coups de dents (x, y, rayon), en pixels depuis le haut."""
    t = Scene(500, 1000); g = mie(150, round(150 * h / l), graine); d = croute(150, round(150 * h / p), graine + 1); pave(t, socle(l, p), l, p, h, g, d, mie(120, 120, graine + 2, bord=0), 0, haut=haut); im = onduler(t.im.crop(t.im.getbbox()), 6, graine)
    if croque: m = Image.new("L", im.size, 255); D = ImageDraw.Draw(m); [D.ellipse((im.width / 2 + u - r, v - r, im.width / 2 + u + r, v + r), fill=0) for u, v, r in croque]; a = np.asarray(im).copy(); a[..., 3] = np.minimum(a[..., 3], np.asarray(m.filter(ImageFilter.GaussianBlur(1)))); lab, n = ndi.label(a[..., 3] > 60); a[..., 3] *= ndi.binary_dilation(lab == 1 + int(np.argmax(ndi.sum(lab > 0, lab, range(1, n + 1)))), iterations=2); im = contourner(Image.fromarray(a, "RGBA"), 2, "#7A4518"); im = im.crop(im.getbbox())
    if jaune: im = couler(im, jaune, coulures, graine + 3)
    if penche: im = im.rotate(penche, Image.BICUBIC, expand=True); im = im.crop(im.getbbox())
    return s.pose(im, x, y, .4)


def mouillette_levee():
    """Une mouillette dressée comme un menhir, le bout encore plein de jaune."""
    s = Scene(); touffes(s, (-62, 130)); mouillette(s, 0, 0, 500, 92, 78, 3, .13, -2); ciboulette(s, (66, 84, 120, 44), (74, 112, 80, 36)); return touffes(s, (74, 150), (-70, 110))


def mouillettes_dolmen():
    """Deux mouillettes, une troisième posée dessus : le jaune a coulé des deux côtés."""
    s = Scene(); touffes(s, (-78, 120)); mouillette(s, -62, 32, 300, 62, 62, 11, 0, 1); mouillette(s, 62, -24, 300, 62, 62, 14, 0, -1); l, p, h = 250, 86, 74; x, y, _ = socle(l, p); t = a_part(s)
    pave(t, (x, y, 300), l, p, h, mie(560, 160, 21, bord=0).transpose(Image.ROTATE_180), mie(150, 130, 22), mie(560, 180, 23, bord=0), 0); b = t.im.getbbox(); im = couler(onduler(t.im.crop(b), 5, 7), .22, .85, 5, n=6); s.pose(im, (b[0] + b[2]) / 2 - t.ox, t.oy - b[3] - 6, .5)
    ciboulette(s, (-104, -122, 100, 38)); return touffes(s, (88, 116), (-94, 96), (8, 86))


def oeuf_ouvert(s, x, y, h, graine=1):
    """Un œuf à la coque géant, décapité proprement, le jaune à ras bord ; rend le devant, à poser après la mouillette."""
    e = prendre("i:oeuf", haut=h, c1="#F3DDBE"); W, H = e.size; r = random.Random(graine); c = H * .36; n = 9; bord = [(W * i / (n * 2), c + (1 - (2 * i / (n * 2) - 1) ** 2) * H * .085 + (H * (r.uniform(.022, .045) if i % 2 else -r.uniform(.008, .03)))) for i in range(2 * n + 1)]; a = np.asarray(e).copy()
    m = Image.new("L", e.size); ImageDraw.Draw(m).polygon(bord + [(W, H), (0, H)], fill=255); dv = a.copy(); dv[..., 3] = np.minimum(dv[..., 3], np.asarray(m.filter(ImageFilter.GaussianBlur(.8)))); devant = contourner(Image.fromarray(dv, "RGBA"), 2, "#5A3A1E")
    dedans = [(W * i / (n * 2), c - (1 - (2 * i / (n * 2) - 1) ** 2) * H * .075 + (H * (r.uniform(.018, .040) if i % 2 else -r.uniform(.008, .03)))) for i in range(2 * n + 1)]; m = Image.new("L", e.size); ImageDraw.Draw(m).polygon(dedans + bord[::-1], fill=255); f = np.asarray(regler(e, .80)).copy(); f[..., 3] = np.minimum(f[..., 3], np.asarray(m.filter(ImageFilter.GaussianBlur(.8)))); f = contourner(Image.fromarray(f, "RGBA"), 2, "#5A3A1E")
    b = f.getbbox(); s.pose(f.crop(b), x, y + H - b[3] + 2, .3); s.pose(boule(round(W * .84), JAUNE, .5, .26), x, y + H - c - H * .062, .3); return devant


def mouillette_coque():
    """La mouillette et son œuf : un géant est parti au milieu du petit déjeuner."""
    s = Scene(); touffes(s, (-92, 140), (96, 130)); d = oeuf_ouvert(s, 0, 0, 330, 4); mouillette(s, 20, 176, 330, 66, 60, 31, 0, -9, haut=.95, croque=((44, 8, 26), (30, 44, 22), (52, 78, 20))); s.pose(couler(d, .055, 1.6, 12, n=5), 0, 0, .3); ciboulette(s, (-96, -120, 116, 40)); return touffes(s, (-92, 120), (92, 110))


# ------------------------------------------------------------------------------------------------ Les buttes
def hache(l, h, graine=1, couleur=BOEUF, gros=14.5, creux=.34, raide=1.25, fond=.30, n=None):
    """Du bœuf haché en butte : des centaines de petits boudins, du fond vers nous, clairs en haut à gauche. creux : la largeur du cratère, fond : sa profondeur, raide : de la tente (1) au rond de serviette (6)."""
    K = 2; r = random.Random(graine); R, e = l / 2, .40; W, H = int(l * 1.06 + 5 * gros), int(h * 1.12 + R * e + gros); cx, cy = W / 2, H - R * e - gros * 1.6; o = Image.new("RGBA", (W * K, H * K)); D = ImageDraw.Draw(o); Z = h - R * e * .55; B = []
    def lieu(a, t):      # a : l'angle autour de la butte ; t : du pied (0) au bord du cratère (1), puis vers son milieu (2)
        q = 1 - (1 - creux) * t ** raide if t <= 1 else creux * (2 - t); return cx + R * q * math.cos(a), cy - Z * math.sin(min(t, 1) * math.pi / 2) ** .92 + max(0, t - 1) * R * fond + R * q * e * math.sin(a), q
    for i in range(n or int(l * h / 54)):
        t = r.random() ** .92 if r.random() > .16 + .3 * creux else 1 + r.random() ** 1.6; a = r.uniform(-math.pi, math.pi)
        if t <= 1 and math.sin(a) < -.25 and t < .84: continue
        B.append((a, t))
    B.sort(key=lambda q: (q[1] <= 1, lieu(*q)[1])); P = [lieu(math.pi * k / 40, 0)[:2] for k in range(41)] + [lieu(math.pi, k / 8)[:2] for k in range(1, 9)] + [lieu(math.pi + math.pi * k / 20, 1)[:2] for k in range(21)] + [lieu(0, 1 - k / 8)[:2] for k in range(9)]; D.polygon([(x * K, y * K) for x, y in P], fill=tuple(int(v) for v in rvb(couleur) * .28) + (255,))
    for a, t in B:
        d = r.uniform(-1.5, 1.5); L = r.uniform(1.8, 4.6) * gros; pts = []; f, f2 = r.uniform(-1.5, 1.5), r.uniform(-1.3, 1.3); x, y, q = lieu(a, t); u = v = 0
        for k in range(9): w = d + f * (k / 8 - .5) + f2 * math.sin(k * .9); u += math.sin(w) * L / 8 * (.55 + .45 * abs(math.sin(a))); v += math.cos(w) * L / 8 * (.80 if t <= 1 else .5); pts.append((x + u, y + v))
        u, v = np.mean(pts, 0); pts = [(X - u + x, min(Y - v + y, cy + R * e + gros * .6)) for X, Y in pts]
        pente = .22 + .78 * min(t, 1) ** (1.3 * raide); s = 1 if t <= 1 else -1.1; nx, ny, nz = s * math.cos(a) * (1 - pente * .55), s * math.sin(a) * (1 - pente * .55), pente * (1 if t <= 1 else .55 + .4 * (fond < .1)); lum = (.52 + .66 * max(0, -.50 * nx + .34 * ny + .76 * nz)) * r.uniform(.86, 1.14)
        c = rvb(couleur if r.random() > .16 else GRAS if r.random() < .42 else "#CF4A48"); g = gros * r.uniform(.80, 1.10)
        for dx, dy, ep, v in ((0, 0, g + 3.4, .28), (0, 0, g, .78), (-.6, -1.2, g * .70, 1.0), (-1.4, -2.4, g * .28, 1.40)):
            f_ = tuple(int(np.clip(z, 0, 255)) for z in _rampe(c, np.array(min(2.0, lum * v)))); Q = [((X + dx) * K, (Y + dy) * K) for X, Y in pts]; D.line(Q, fill=f_, width=max(1, round(ep * K)), joint="curve"); b = ep * K / 2
            for X, Y in (Q[0], Q[-1]): D.ellipse((X - b, Y - b, X + b, Y + b), fill=f_)
    o = o.resize((W, H), Image.LANCZOS); a = np.asarray(o).astype(np.float32).copy(); a[..., :3] *= _grain(H, W, graine, .06)[..., None]; o = Image.fromarray(a.clip(0, 255).astype(np.uint8), "RGBA"); o = contourner(o, 2, "#3A0E12"); b = o.getbbox(); return o.crop((0, b[1], o.width, b[3]))


@functools.lru_cache(None)
def jaune(l):
    """Le jaune d'œuf peint du Coquetier du Couchant."""
    im = tranche(prendre("steppe-tartare-coquetier-du-couchant"), .16, 0, .86, .24); a = np.asarray(im).copy(); h, s, M = _tsv(a[..., :3].astype(np.float32)); m = (h > 22) & (h < 52) & (s > .72) & (M > 170); m = ndi.binary_opening(m, iterations=3); lab, n = ndi.label(m); t = ndi.sum(m, lab, range(1, n + 1)); m = ndi.binary_fill_holes(ndi.binary_closing(lab == 1 + int(np.argmax(t)), iterations=6))
    m = ndi.gaussian_filter(m.astype(np.float32), 9) > .52; a[..., 3] = (ndi.gaussian_filter(m.astype(np.float32), 1.0) * 255).astype(np.uint8); im = Image.fromarray(a, "RGBA"); im = im.crop(im.getbbox()); return contourner(taille(im, l / im.width), 2, "#8A4300")


@functools.lru_cache(None)
def capre(d, couleur=CAPRE):
    """Un bouton de câpre : une bille d'olive un peu pointue, dans ses deux feuilles serrées."""
    n = d * 4; y, x = np.mgrid[0:n, 0:n] / (n / 2) - 1; m = (np.abs(x) < .84 * np.sqrt(np.clip(1 - y * y, 0, 1)) * (1 - .16 * np.clip(-y, 0, 1))) & (y > -.97); c = mou(m, couleur, n * .42, .7, .05, d, "#4E5A1C"); im = rvba(c, m * 255.); D = ImageDraw.Draw(im); f = tuple(int(v) for v in rvb(couleur) * .52) + (255,); g = tuple(int(v) for v in np.minimum(255, rvb(couleur) * 1.16)) + (255,)
    for e, t in ((0, f), (n * .028, g)): D.line([(n * .5 + e + (n * .30 * math.sin(k / 12 * math.pi * .86)), n * (.05 + .88 * k / 12)) for k in range(13)], fill=t, width=max(1, round(n * .034))); D.line([(n * .5 - e - (n * .22 * math.sin(k / 9 * math.pi * .7)), n * (.05 + .58 * k / 9)) for k in range(10)], fill=t, width=max(1, round(n * .030)))
    a = np.asarray(im).copy(); a[..., 3] = np.where(m, a[..., 3], 0); im = Image.fromarray(a, "RGBA").resize((d, d), Image.LANCZOS); return contourner(im.crop(im.getbbox()), 1, "#2A3010")


def uni(c): return rvba(np.ones((9, 9, 3)) * rvb(c), np.full((9, 9), 255.))
def de(d):
    """Un petit dé d'échalote, violet sur la tranche."""
    s = Scene(200, 200); pave(s, socle(d, d), d, d, d, uni("#F3D3E4"), uni("#BE86B8"), uni("#FBEFF4"), ombre=0); return s.im.crop(s.im.getbbox())


def garnir(s, *l):
    """Câpres, dés d'échalote et persil jetés sur la viande : (quoi, x, y, taille, angle)…"""
    for q, x, y, d, a in l: im = capre(d) if q == "c" else de(d) if q == "e" else prendre("i:herbes", haut=d, c1="#6FA13A", c2="#6FA13A"); s.pose(im.rotate(a, Image.BICUBIC, expand=True), x, y, .45, "centre")
    return s


def butte_teck():
    """Une butte de tartare, son jaune au sommet, et une touffe qui penche."""
    s = Scene(); touffes(s, (-96, 120), (104, 110), c="#93994A"); s.pose(hache(264, 236, 3), 0, -22, .3); ciboulette(s); s.pose(teinter(prendre("touffe-herbe", large=92), "#6E9440", .55).rotate(-24, Image.BICUBIC, expand=True), 66, 202, .3)
    s.pose(jaune(116), -4, 214, .5); garnir(s, ("c", -62, 214, 34, 20), ("e", -36, 196, 17, 0), ("c", 36, 200, 30, -30), ("e", 66, 190, 16, 12), ("c", -84, 140, 32, -40), ("e", -20, 150, 18, 8), ("c", 88, 120, 34, 30), ("e", 48, 142, 15, 0), ("e", -98, 78, 17, 5), ("c", 14, 84, 30, 60), ("e", 66, 66, 16, 10)); return touffes(s, (-112, 96), (116, 88), c="#93994A")


def buttes_couchant():
    """Deux buttes, et le jaune qui se couche derrière : il met deux heures, mais il est très beau."""
    s = Scene(); s.pose(jaune(196), 26, 126, 0); s.pose(hache(188, 210, 8, creux=.10, raide=1.1), -50, -2, .5); s.pose(hache(150, 122, 9, creux=.10, raide=1.1), 62, -20, .5); s.pose(teinter(prendre("touffe-herbe", large=70), "#6E9440", .55).rotate(16, Image.BICUBIC, expand=True), -52, 216, .3)
    garnir(s, ("c", -98, 92, 32, 30), ("c", -38, 132, 30, -30), ("e", -72, 62, 17, 0), ("e", -18, 88, 16, 8), ("c", 86, 66, 30, 20), ("e", 50, 46, 16, 0)); return touffes(s, (-104, 96), (104, 88), c="#93994A")


def demi_coque(l):
    """Une moitié de coquille et son jaune dedans."""
    e = prendre("i:oeuf", large=l, c1="#F6E6CE"); s = Scene(400, 400); d = oeuf_ouvert(s, 0, 0, e.height, 2); s.pose(d, 0, 0, .2); return s.im.crop(s.im.getbbox())


def cornichon(h, l=.34, graine=1, couleur="#7E9E33"):
    """Un cornichon debout : des bosses, des raies plus claires, et son petit bout de queue."""
    H, W = int(h), int(h * l) + 8; r = np.random.default_rng(graine); y, x = np.mgrid[0:H, 0:W]; v = y / H * 2 - 1; u = (x - W / 2) / (W / 2 - 3); m = np.abs(u) < (1 - np.abs(v) ** 5) ** .42 * (.90 + .10 * np.cos(v * 3)); z = np.zeros((H, W))
    for _ in range(round(H * W / 150)): a, b, d = r.uniform(0, W), r.uniform(0, H), r.uniform(2.5, 5); z = np.maximum(z, np.exp(-((x - a) ** 2 + (y - b) ** 2) / d ** 2) * d * .8)
    gy, gx = np.gradient(z); c = mou(m, couleur, W * .46, .55, .06, graine, "#3E5614"); c *= np.clip(1 + .55 * (gx * .46 + gy * .62) + .10 * np.sin(u * 9 + np.sin(v * 5)), .5, 1.5)[..., None]; s = Scene(W + 80, H + 120); fil(s, [(0, H - 6), (4, H + 14)], "#6E8430", 9); s.pose(contourner(rvba(c, ndi.gaussian_filter(m.astype(np.float32), .8) * 255), 2, "#232E0C"), 0, 0, 0); return s.im.crop(s.im.getbbox())


def butte_dressee():
    """Un tartare dressé au cercle, comme au bistrot : la demi-coquille dessus, les cornichons en éventail."""
    s = Scene(); touffes(s, (-86, 100), c="#93994A"); s.pose(hache(216, 128, 5, creux=.90, raide=5, fond=0), 0, -16, .3); s.pose(demi_coque(112), -14, 142, .5); garnir(s, ("c", -72, 162, 32, 20), ("c", -58, 146, 28, -40), ("c", 54, 176, 30, 10), ("e", 68, 152, 17, 0), ("e", 40, 140, 16, 0), ("e", -34, 130, 16, 0), ("p", 76, 190, 70, -30))
    for x, a, h in ((30, 32, 118), (50, 8, 126), (72, -16, 118), (88, -40, 102)): s.pose(cornichon(h, .30, h + a).rotate(a, Image.BICUBIC, expand=True), x, -14, .4)
    return touffes(s, (-92, 88), (0, 76), c="#93994A")


# ------------------------------------------------------------------------------------------------ Les arbres à câprices
def courbe(pts, n=20):
    """La courbe souple qui passe par les points."""
    P = [np.array(p, float) for p in pts]; P = [2 * P[0] - P[1]] + P + [2 * P[-1] - P[-2]]; o = []
    for a, b, c, d in zip(P, P[1:], P[2:], P[3:]):
        for k in range(n): t = k / n; o.append(.5 * (2 * b + (c - a) * t + (2 * a - 5 * b + 4 * c - d) * t * t + (3 * b - a - 3 * c + d) * t ** 3))
    return np.array(o + [P[-2]])


def branche(s, pts, l0, l1=None, couleur="#A79F90", graine=1, ombre=.35, grain=1.0, trait="#2E2621"):
    """Une branche qui passe par les points et s'affine de l0 à l1 : l'écorce file dans le sens du bois. Une liste de (points, l0, l1) à la place de pts : plusieurs bois fondus en un seul (le tronc et ses racines)."""
    tubes = pts if l1 is None else [(pts, l0, l1)]; tubes = [(courbe(p), a, b) for p, a, b in tubes]; G = max(max(a, b) for _, a, b in tubes); T_ = np.concatenate([c for c, _, _ in tubes]); X0, Y0 = (T_.min(0) - G).astype(int); W, H = (T_.max(0) + G).astype(int) - (X0, Y0); D = np.full((H, W), 9.); U, S, TX, TY = np.zeros((4, H, W))
    for C, a, b in tubes:
        N = len(C); T = np.gradient(C, axis=0); T /= np.linalg.norm(T, axis=1)[:, None] + 1e-6; L = np.concatenate([[0], np.cumsum(np.linalg.norm(np.diff(C, axis=0), axis=1))])
        for k in range(N):
            r = (a + (b - a) * k / (N - 1)) / 2; cx, cy = C[k, 0] - X0, H - (C[k, 1] - Y0); x0, x1, y0, y1 = max(0, int(cx - r - 1)), min(W, int(cx + r + 2)), max(0, int(cy - r - 1)), min(H, int(cy + r + 2)); y, x = np.mgrid[y0:y1, x0:x1]; dx, dy = (x - cx) / r, (y - cy) / r; q = np.hypot(dx, dy); w = (slice(y0, y1), slice(x0, x1)); m = q < D[w]
            D[w][m] = q[m]; U[w][m] = (dx * T[k, 1] + dy * T[k, 0])[m]; S[w][m] = L[k]; TX[w][m] = T[k, 0]; TY[w][m] = T[k, 1]
    m = D < 1; u = np.clip(U, -1, 1); l = -.46 * u * TY - .62 * u * TX + .72 * np.sqrt(np.clip(1 - u * u, 0, 1)); g = np.random.default_rng(graine); n = ndi.gaussian_filter(g.standard_normal((240, 64)), (9, 1.3)); n = n / n.std(); e = ndi.map_coordinates(n, [np.mod(S * .55, 239), 32 + u * 27], order=1)
    c = _rampe(rvb(couleur), np.clip((.46 + .74 * l) * (1 + .13 * grain * e - .30 * grain * np.exp(-((e + .9) / .28) ** 2)) * _grain(H, W, graine, .06), 0, 2)); im = contourner(rvba(c, ndi.gaussian_filter(m.astype(np.float32), .8) * 255), 2, trait); b = im.getbbox(); return s.pose(im.crop(b), X0 - 4 + (b[0] + b[2]) / 2, Y0 + H + 4 - (b[1] + b[3]) / 2, ombre, "centre")


@functools.lru_cache(None)
def feuille_ronde(h, couleur=FEUILLE):
    """Une feuille de câprier : ronde, un peu argentée, une seule nervure."""
    n = h * 3; y, x = np.mgrid[0:n, 0:n] / (n / 2) - 1; m = (x / (.86 - .10 * y)) ** 2 + (y / .96) ** 2 < 1; c = mou(m, couleur, n * .40, .35, .06, h, "#738A58"); im = rvba(c, m * 255.); D = ImageDraw.Draw(im); f, g = [tuple(int(min(255, v)) for v in rvb(couleur) * k) + (255,) for k in (.62, 1.34)]
    D.line([(n * .5, n * .03), (n * .5, n * .97)], fill=f, width=round(n * .050)); D.line([(n * .485, n * .03), (n * .485, n * .97)], fill=g, width=round(n * .022))
    for k in (.30, .50, .70):
        for e in (-1, 1): D.line([(n * .5, n * k), (n * (.5 + e * .28), n * (k - .13))], fill=f, width=round(n * .022))
    im = im.resize((h, h), Image.LANCZOS); return contourner(im.crop(im.getbbox()), 2, "#26301E")


@functools.lru_cache(None)
def fleur_capre(d, graine=1):
    """La fleur du câprier : quatre pétales blancs, et une gerbe de longues étamines violettes."""
    s = Scene(d * 3, d * 3); r = random.Random(graine); n = round(d * 1.2); y, x = np.mgrid[0:n, 0:n] / (n / 2) - 1; m = (x / (.84 - .16 * y)) ** 2 + (y / .94) ** 2 < 1 + .05 * np.sin(np.arctan2(y, x) * 9); p = rvba(mou(m, "#FFF7F0", n * .40, .3, .05, 3, "#D9B9CF"), ndi.gaussian_filter(m.astype(np.float32), .8) * 255); p = contourner(taille(p, .5, .52), 2, "#5B4552")
    for a in (180, 90, -90, 0): s.pose(p.rotate(a + 45, Image.BICUBIC, expand=True), d * .235 * math.sin(math.radians(-a - 45)), d * 1.5 + d * .235 * math.cos(math.radians(a + 45)), .25, "centre")
    P, B = [], []
    for k in range(15): a = math.radians(-78 + 156 * (k + r.uniform(-.25, .25)) / 14); L = d * r.uniform(.46, .62); x, y = L * math.sin(a), L * math.cos(a); P.append(([(d, d), (d + x * .45, d - y * .62), (d + x, d - y)], max(3.2, d * .034), "#CF9BF2" if k % 2 else "#A968DA", 1.0)); B.append((x, y))
    im = traits(d * 2, d * 2, [P], "#4A2468", trait=max(2.2, d * .022)); s.pose(im, 0, d * 1.5 - 2, 0, "centre")
    for x, y in B: s.pose(boule(max(6, d * .085), "#7A3FB4", .5), x, d * 1.5 - 2 + y, 0, "centre")
    return s.im.crop(s.im.getbbox())


def visage(k=1.0, humeur="boude", angle=0, encre="#33291F"):
    """Deux yeux, une bouche. boude : les yeux fermés, les sourcils froncés, la lippe. rit, cause, tire : les fleurs qui se moquent."""
    s = Scene(400, 400); q = 2.0; L = lambda p, e=6: fil(s, [(a * q, 150 + b * q) for a, b in p], encre, e * q * .8)
    if humeur == "boude":
        for e in (-1, 1): s.pose(taille(lueur(120, "#DE6E5E", .75), 1), e * 33 * q, 150 - 24 * q, 0, "centre"); L([(e * 34, 6), (e * 24, -5), (e * 12, 1)], 7); L([(e * 40, 32), (e * 24, 25), (e * 8, 15)], 9)
        L([(-18, -48), (-10, -37), (2, -33), (13, -38), (20, -48)], 8); L([(-7, -58), (2, -62), (10, -58)], 6)
    im = s.im.crop(s.im.getbbox()); im = taille(im, k / q); return im.rotate(angle, Image.BICUBIC, expand=True) if angle else im


GRIS = "#C2B9A6"
def fruits(s, *l):
    """Ce qui pousse sur l'arbre : c, deux câpres sur leur queue ; f, une fleur."""
    for q, x, y, d in l:
        if q == "f": s.pose(fleur_capre(d, round(x) % 7), x, y, .45, "centre")
        else:
            for e, a in ((-1, 24), (1, -20)): fil(s, [(x, y + d * .9), (x + e * d * .30, y + d * .55), (x + e * d * .46, y + d * .2)], "#7C8A3E", max(4, d * .11)); s.pose(capre(round(d * (1 if e < 0 else .88))).rotate(a, Image.BICUBIC, expand=True), x + e * d * .46, y - d * .1 - (4 if e > 0 else 0), .45, "centre")
    return s


def arbre_a_caprices():
    """Un arbre qui fait son caprice : penché en arrière, les yeux fermés, les bras croisés."""
    s = Scene(1000, 1000); fe = [feuille_ronde(h) for h in (54, 64)]
    branche(s, [(150, 330), (250, 372), (330, 356)], 40, 14, GRIS, 2)
    branche(s, [([(-2, 44), (-14, 110), (0, 200), (56, 300), (140, 390)], 116, 58)] + [([(x * .22, 66), (x * .55, 34), (x, y)], 62, 13) for x, y in ((-122, 2), (122, 6), (-66, -24), (72, -22), (4, -30))], None, None, GRIS, 1, .3)
    s.pose(bouquet(fe, 320, 230, 38, 4, 40, sombre=.30), 96, 318, .5); s.pose(bouquet(fe, 220, 150, 22, 7, 40, sombre=.30), 262, 296, .4); s.pose(bouquet(fe, 150, 100, 11, 9, 40, sombre=.30), 0, 300, .4)
    fruits(s, ("c", -16, 372, 46), ("f", 62, 470, 92), ("c", 128, 378, 50), ("c", 186, 474, 44), ("f", 238, 372, 96), ("c", 320, 380, 46), ("c", 70, 350, 44))
    s.pose(visage(1.22, angle=-12), 20, 214, 0, "centre"); branche(s, [(-52, 172), (-92, 118), (-40, 92), (40, 122)], 36, 22, GRIS, 5, .5); s.pose(feuille_ronde(42).rotate(-58, Image.BICUBIC, expand=True), 56, 134, .4, "centre")
    branche(s, [(70, 186), (112, 124), (58, 88), (-30, 116)], 36, 22, GRIS, 6, .55); s.pose(feuille_ronde(44).rotate(66, Image.BICUBIC, expand=True), -48, 126, .4, "centre"); return touffes(s, (-104, 84), (108, 78), c="#93994A")


def arbre_au_vent():
    """Le même, un jour où tout va bien : il se laisse coiffer par le vent."""
    s = Scene(1000, 1000); fe = [feuille_ronde(h) for h in (52, 62)]
    branche(s, [([(-2, 44), (-20, 120), (-6, 210), (60, 290), (150, 336)], 104, 46), ([(-8, 190), (-34, 260), (-12, 330), (40, 384)], 44, 24)] + [([(x * .22, 62), (x * .55, 32), (x, y)], 56, 12) for x, y in ((-112, 4), (112, 2), (-58, -22), (62, -24), (0, -28))], None, None, GRIS, 12, .3)
    for x, y, l, h, n, g in ((56, 372, 250, 150, 26, 3), (182, 300, 270, 150, 28, 5), (308, 262, 150, 92, 11, 8)): s.pose(bouquet(fe, l, h, n, g, 40, sombre=.30), x, y, .45)
    fruits(s, ("c", -28, 420, 44), ("f", 92, 474, 88), ("c", 124, 376, 48), ("c", 196, 408, 44), ("f", 258, 356, 92), ("c", 338, 308, 42), ("c", 170, 318, 44), ("c", 30, 392, 40)); return touffes(s, (-96, 96), (104, 86), (30, 70), c="#93994A")


def arbres_faches():
    """Deux jeunes arbres fâchés, qui se tournent le dos."""
    s = Scene(1000, 1000); fe = [feuille_ronde(h) for h in (50, 58)]
    for e, g in ((1, 4), (-1, 8)):
        y = 8 if e > 0 else -14; X = lambda *p: [(e * a, b + y) for a, b in p]
        branche(s, [(X((34, 34), (30, 90), (56, 190), (120, 290), (170, 350)), 80, 40)] + [(X((34 + u * .2, 50), (34 + u * .55, 24), (34 + u, v)), 44, 10) for u, v in ((86, -2), (44, -20), (-10, -22))], None, None, GRIS, g, .4); s.pose(bouquet(fe, 250, 190, 28, g, 40, sombre=.30), e * 152, 268 + y, .5); fruits(s, ("f", e * 128, 420 + y, 84), ("c", e * 214, 356 + y, 44), ("c", e * 110, 318 + y, 42), ("c", e * 200, 446 + y, 40)); s.pose(visage(.80, angle=-e * 20), e * 58, 176 + y, 0, "centre")
        branche(s, X((78, 150), (108, 104), (60, 84), (14, 104)), 26, 16, GRIS, g + 1, .5); s.pose(feuille_ronde(34).rotate(e * 60, Image.BICUBIC, expand=True), e * 6, 112 + y, .4, "centre")
    return touffes(s, (0, 90), (-104, 80), (108, 80), c="#93994A")




# ------------------------------------------------------------------------------------------------ Ce qui frise
@functools.lru_cache(None)
def persil(l, h, graine=1, couleur="#79B53C", boucle=26, n=None):
    """Une boule de persil frisé : rien que des boucles, claires en haut à gauche."""
    r = random.Random(graine); P = []; W, H = int(l + 2 * boucle), int(h + 2 * boucle)
    for _ in range(n or int(l * h / 150)): a, q = r.uniform(0, 6.283), math.sqrt(r.random()); P.append((q * math.cos(a), q * math.sin(a)))
    B = []
    for u, v in sorted(P, key=lambda p: p[1] + r.uniform(-.25, .25)):
        x, y = W / 2 + u * l * .42, H / 2 + v * h * .42; a, d, s_ = r.uniform(0, 6.283), boucle * r.uniform(.36, .60), r.choice((-1, 1)); pts = [(x + d * math.cos(a + s_ * k * .6) * (1 - .06 * k), y + d * .86 * math.sin(a + s_ * k * .6) * (1 - .06 * k)) for k in range(8)]; B.append([(pts, boucle * .34, couleur, (1.12 - .34 * v - .26 * u) * r.uniform(.84, 1.18))])
    o = Image.new("RGBA", (W, H)); ImageDraw.Draw(o).ellipse((W / 2 - l * .42, H / 2 - h * .42, W / 2 + l * .42, H / 2 + h * .42), fill=(34, 58, 16, 255)); o.alpha_composite(traits(W, H, B, "#22400F", trait=4.6)); return o.crop(o.getbbox())


def pied_de_persil(s, *l):
    """Une touffe de persil : (x, y, largeur)… chaque boule sur sa tige."""
    for x, y, d in l: fil(s, [(x * .22, 0), (x * .6, y * .55), (x, y)], "#7DAA45", 9)
    for i, (x, y, d) in enumerate(l): s.pose(persil(d, round(d * .80), i + d % 5), x, y, .45, "centre")
    return s


@functools.lru_cache(None)
def tete(d, humeur, graine=1, petales="#FFFDF6", coeur="#FFE49A"):
    """Une petite fleur blanche, et la tête qu'elle fait."""
    s = Scene(500, 500); s.pose(prendre("i:fleur", large=200, angle=graine * 23, c1=petales, c2=coeur), 0, 0, 0); s.pose(boule(96, coeur, .25), 0, 100, .35, "centre"); N = "#4A3216"; L = lambda p, e=6: fil(s, [(a, 100 + b) for a, b in p], N, e)
    if humeur == "rit":
        for e in (-1, 1): L([(e * 31, 8), (e * 21, 19), (e * 10, 8)], 6.5)
        s.pose(contourner(rogner(boule(46, "#8E2A2E", 0), "rectangle", 0, .42, 1, 1), 2), 0, 72, 0)
    elif humeur == "cause":
        for e, x in ((-1, 6), (1, 6)): s.pose(boule(21, "#FFFFFF", 0), e * 18, 110, 0, "centre").pose(boule(11, "#2A1C10", .6), e * 18 + x, 110, 0, "centre")
        L([(-30, 30), (-18, 34), (-8, 29)], 5); L([(8, 31), (20, 37), (31, 34)], 5); s.pose(contourner(boule(19, "#8E2A2E", 0), 2), 12, 80, 0, "centre")
    else:
        for e in (-1, 1): L([(e * 30, 8), (e * 20, 18), (e * 10, 8)], 6.5)
        L([(-24, -8), (0, -15), (24, -8)], 6); s.pose(contourner(taille(rogner(boule(40, "#E8707E", .2), "rectangle", 0, .30, 1, 1), 1.25, .8), 2, "#6B2230"), 6, 100 - 48, 0)
    return taille(s.rendu(), d / 200)


def persil_fleur():
    """Deux fleurs qui se penchent l'une vers l'autre, et devine de qui elles parlent."""
    s = Scene(700, 700); pied_de_persil(s, (-104, 92, 104), (108, 88, 100), (0, 96, 120))
    for x, y in ((-54, 214), (56, 206)): fil(s, [(x * .5, 60), (x * 1.3, 140), (x, y)], "#7DAA45", 9)
    s.pose(tete(132, "rit", 2).rotate(16, Image.BICUBIC, expand=True), 58, 214, .3, "centre"); s.pose(tete(138, "cause", 1).rotate(-14, Image.BICUBIC, expand=True), -54, 222, .45, "centre"); return pied_de_persil(s, (-58, 44, 112), (62, 40, 108), (4, 26, 96))


def persil_fleur_2():
    """Celle-là te tire la langue, dès que tu as le dos tourné."""
    s = Scene(700, 700); pied_de_persil(s, (-86, 96, 100), (92, 112, 104)); fil(s, [(4, 60), (-14, 130), (6, 214)], "#7DAA45", 11); s.pose(tete(158, "tire", 3).rotate(10, Image.BICUBIC, expand=True), 8, 222, .4, "centre"); return pied_de_persil(s, (-50, 46, 118), (56, 44, 112), (2, 28, 92))


def persil_fleur_3():
    """Du persil qui se tait, avec trois boutons fermés."""
    s = Scene(700, 700); pied_de_persil(s, (-96, 118, 116), (98, 104, 112), (0, 168, 128))
    for x, y, d in ((-66, 206, 58), (50, 228, 66), (104, 172, 52)): fil(s, [(x * .5, 90), (x * .8, y * .75), (x, y)], "#7DAA45", 7); s.pose(prendre("i:fleur", large=d, angle=x, c1="#FFFDF6", c2="#F3C23E"), x, y, .4, "centre")
    return pied_de_persil(s, (-52, 54, 118), (56, 50, 118), (4, 28, 96))


def persil_plat():
    """Du persil frisé, tout simplement. Celui-là ne dit rien, mais il n'en pense pas moins."""
    s = Scene(700, 700); pied_de_persil(s, (-92, 126, 122), (88, 118, 118), (-6, 182, 136), (40, 218, 90), (0, 112, 140)); return pied_de_persil(s, (-54, 58, 124), (58, 54, 122), (2, 30, 100))


@functools.lru_cache(None)
def frisee(d, graine=1, seche=.12, n=30, vrille=.55, coeur=(0, 0)):
    """Une boule de frisée : le cœur jaune pâle, les feuilles qui s'enroulent, les bouts verts et roussis."""
    r = random.Random(graine); R = d / 2; W = int(d * 1.36); c = W / 2; B = []; g = d / 300; C = [rvb(v) for v in ("#FFF8D2", "#F6E98C", "#B9CE4E", "#6F9A34")]; sec = rvb("#B9822F")
    def teinte(t, f): k = min(2.999, t * 3); i = int(k); v = C[i] + (C[min(3, i + 1)] - C[i]) * (k - i); return v * (1 - f) + sec * f
    for i in range(n):
        a = i * 2.39996 + r.uniform(-.2, .2); q = (1 - i / n) ** .62; L = R * (.26 + .76 * q) * r.uniform(.90, 1.10); f0 = seche * 3 * r.random() if r.random() < .6 else 0; P = []; m = 8; ox, oy = coeur[0] * R * (1 - q), coeur[1] * R * (1 - q); w = vrille * r.uniform(.6, 1.5)
        pts = [(c + ox + L * (k / m) * math.cos(a + w * (k / m) ** 2 * 1.6), c + oy + L * (k / m) * math.sin(a + w * (k / m) ** 2 * 1.6)) for k in range(m + 1)]; lum = 1.02 - .30 * (pts[-1][1] - c) / R - .20 * (pts[-1][0] - c) / R + .14 * (1 - q)
        for k in range(2, m + 1):
            t = (k / m) * (.30 + .70 * q); x, y = pts[k]; b = math.atan2(pts[k][1] - pts[k - 1][1], pts[k][0] - pts[k - 1][0]); l = g * (14 + 30 * math.sin(math.pi * min(1, k / m * .92)) ** .8) * r.uniform(.8, 1.2) * (.55 + .45 * q)
            for e in (-1, 1):
                h = b + e * r.uniform(.70, 1.10); c_ = e * r.uniform(.30, .62) * r.choice((1, 1, -.7)); X, Y, q_ = x, y, [(x, y)]
                for j in range(6): X += l * .19 * math.cos(h); Y += l * .19 * math.sin(h); h += c_; q_.append((X, Y))
                P.append((q_, g * r.uniform(8.5, 12), teinte(min(1, t * 1.12), f0 * k / m), lum * r.uniform(.9, 1.12)))
        for k in range(m): P.append(([pts[k], pts[k + 1]], g * (13 - 6 * k / m), teinte(max(0, (k / m) * (.30 + .70 * q) - .28), f0 * .5), lum * 1.08))
        B.append(P)
    return traits(W, W, B, "#2F3A14", trait=max(3.4, 5.2 * g))


def roule_ma_frisee():
    """Une frisée qui a pris le vent, et qui roule."""
    s = Scene(800, 700); s.pose(taille(frisee(290, 3, coeur=(-.10, -.12)), .94, 1), 0, -18, 0); return s


def roule_ma_frisee_2():
    """La même, lancée : elle laisse des feuilles derrière elle, et un peu de poussière."""
    s = Scene(900, 700); s.pose(taille(teinter(prendre("fx-poussiere", large=190), "#E9D9A0", .8, .2), .62, 1), -112, -10, 0); s.pose(frisee(250, 7, .2, 54, 1.0, (.12, -.14)), 42, -2, .2)
    for x, y, a, l in ((-126, 146, 24, 62), (-178, 84, -20, 52), (-100, 226, 50, 46)): s.pose(frisee(l, a, .5, 7, 1.0).rotate(a, Image.BICUBIC, expand=True), x, y, .2, "centre")
    return s


def roule_ma_frisee_3():
    """À force de rouler, elle a ramassé des lardons, des croûtons et un œuf : c'est une salade."""
    s = Scene(800, 700); s.pose(taille(frisee(290, 11, .06, coeur=(0, -.1)), .90, 1), 0, -18, 0); s.pose(taille(jaune(104), .9, 1), 4, 128, .45)
    for x, y, a in ((-74, 172, 20), (86, 150, -24), (-88, 92, -10), (60, 76, 30), (-16, 60, 8)): s.pose(prendre("i:gras", large=52, c1="#C2453C").rotate(a, Image.BICUBIC, expand=True), x, y, .45, "centre")
    for x, y, g in ((-34, 214, 1), (66, 214, 2), (118, 92, 3), (-128, 136, 4)): t = Scene(200, 200); pave(t, socle(34, 34), 34, 34, 30, mie(40, 40, g, bord=0), mie(40, 40, g + 9, "#D99A4A", 0), mie(40, 40, g + 5, bord=0), 0); s.pose(t.im.crop(t.im.getbbox()).rotate(g * 9 - 20, Image.BICUBIC, expand=True), x, y, .45, "centre")
    return s


# ------------------------------------------------------------------------------------------------ Le village
def frise(s, z, h, fond=BOEUF, or_="#F2B632", clair="#FFF3D6", pas=46):
    """Une bande brodée : des losanges d'or sur fond rouge, entre deux galons."""
    c = teintes(fond, np.full(np.shape(s), 1.0)); u = np.abs(((s / pas) % 1) - .5) * 2; w = np.abs(z) / (h / 2); d = u * 1.0 + w * 1.25; c = melange(c, clair, _lisse(1.02, .96, d)); c = melange(c, fond, _lisse(.84, .78, d)); c = melange(c, or_, _lisse(.60, .54, d)); c = melange(c, "#2F6E73", _lisse(.26, .20, d)); c = melange(c, or_, _lisse(.80, .84, w)); return melange(c, "#7A1D22", _lisse(.93, .97, w))


def opercule(d):
    """Le couvercle d'alu, décollé et retroussé d'un côté."""
    n = 360; y, x = np.mgrid[0:n, 0:n] / (n / 2) - 1; r = np.hypot(x, y); a = np.arctan2(y, x); th = math.radians(-24); t = x * math.cos(th) + y * math.sin(th); C = .30; plis = lambda a, r: 1 + .16 * np.sin(a * 44) * _lisse(.80, .96, r)
    l = (.82 + .22 * np.cos(2 * (a + 1.0)) - .18 * (.5 * x + .6 * y)) * plis(a, r) * (1 - .22 * np.exp(-((r - .80) / .018) ** 2)) * _grain(n, n, 3, .05); c = melange(teintes("#D9DEE4", np.clip(l, 0, 1.18)), "#C8433A", np.exp(-((r - .60) / .07) ** 4) * .85); o = (r < .985) & (t < C)
    q = 2 * C - t; X, Y = x + (q - t) * math.cos(th), y + (q - t) * math.sin(th); R = np.hypot(X, Y); f = (R < .985) & (t < C); k = np.clip((C - t) / (.985 - C), 0, 1); lf = (1.10 - .50 * np.exp(-(k / .16) ** 2) - .16 * k) * plis(np.arctan2(Y, X), R) * _grain(n, n, 4, .04)      # le rabat : ce qui dépassait, plié par-dessus
    e = rvba(c, o * 255.); e.alpha_composite(rvba(np.zeros((n, n, 3)), ndi.gaussian_filter(np.roll(f, (10, -6), (0, 1)).astype(np.float32), 9) * o * 130)); e.alpha_composite(contourner(rvba(teintes("#F3F1EA", np.clip(lf, 0, 1.05)), f * 255.), 3, "#5A5C62").resize((n, n))); return contourner(e.resize((round(d), round(d * .52)), Image.LANCZOS), 2, "#3F434B")


def vapeur(s, *l):
    """Des volutes blanches : (x, y, largeur, force)…"""
    for x, y, d, k in l: v = teinter(prendre("fx-fumee", large=d), "#FFFFFF", .95, .9); a = np.asarray(v).astype(np.float32).copy(); a[..., :3] = 255 - (255 - a[..., :3]) * .30; a[..., 3] *= k; s.pose(Image.fromarray(a.clip(0, 255).astype(np.uint8), "RGBA"), x, y, 0, "centre")
    return s


def cuillere(h, couleur="#CFD6DE"):
    """Une cuillère d'argent plantée debout : on ne voit que le manche."""
    s = Scene(300, h + 160); branche(s, [(0, 0), (0, h * .5), (0, h)], h * .075, h * .10, couleur, 3, 0, .0, "#3F434B"); s.pose(contourner(boule(h * .24, couleur, .9, 1.35), 2, "#3F434B"), 0, h * 1.02, 0, "centre"); return s.im.crop(s.im.getbbox())


def porte(l, h, couleur="#B5532E", cadre="#2F6E73"):
    """Une porte ronde en bois, dans son cadre peint."""
    m = prendre("caves-de-roquefort-knox-pied-de-porte"); p = tranche(m, .325, .505, .605, .935); p = teinter(rogner(p, "ellipse", .085, .045, .925, 1.13, 1), couleur, .72); p = p.crop(p.getbbox()).resize((l, h), Image.LANCZOS); W, H = l + 26, h + 15; y, x = np.mgrid[0:H, 0:W]; g = np.zeros((H, W), bool); q = np.asarray(p)[..., 3] > 120; g[H - h:, 13:13 + l] = q; g[-24:] |= g[-26][None]; e = ndi.distance_transform_edt(~g); k = (e < 13) & (y < H); c = teintes(cadre, np.clip(1.12 - .5 * (np.abs(e - 6) / 7) ** 2 - .25 * (x / W - .5), 0, 1.2)); c = melange(c, "#F2B632", np.exp(-((e - 6.5) / 1.8) ** 2)); o = rvba(c, k * 255.); o.paste((40, 24, 18, 255), (0, 0), Image.fromarray((g * 255).astype(np.uint8))); o = contourner(o, 2, "#2A1712"); o.alpha_composite(p, (13 + (o.width - W) // 2, H - h + (o.height - H) // 2)); return o


def yaourte(parfum="#E4627F", graine=5):
    """Une yourte en pot de yaourt retourné : le yaourt coule du toit, l'opercule sert de chapeau de cheminée."""
    s = Scene(900, 900); N = ndi.gaussian_filter(np.random.default_rng(4).standard_normal((400, 700)), 5) * 9; r = random.Random(graine)
    def mur(s_, v, z, u):
        p = np.abs(((u + .22) / (math.pi / 6.5)) % 1 - .5) * 2; c = teintes(LAINE, (1.0 + .05 * ndi.map_coordinates(N, [np.mod(v * .8, 399), np.mod(s_ * .5 + 350, 699)], order=1)) * (1 - .20 * np.exp(-((1 - p) / .05) ** 2) + .05 * p)); c = melange(c, "#C9B48E", _lisse(24, 20, z) * .9); c = np.where((np.abs(z - 178) < 27)[..., None], frise(s_, z - 178, 54), c); c = np.where((np.abs(z - 50) < 15)[..., None], frise(s_, z - 50, 30, "#2F6E73", pas=30), c)
        for h in (92, 138): q, w = torsade(s_, z - h, 13, "#E8CF9C", "#C9A06A"); c = np.where(w[..., None], q, c) * (1 - .30 * np.exp(-((z - h + 9) / 4) ** 2) * ~w)[..., None]
        return c * (1 - .34 * np.exp(-((z - 206) / 13) ** 2))[..., None]
    im, C = tournure([(236, 0), (240, 8), (236, 20), (222, 24), (212, 206), (236, 206), (244, 214), (238, 226), (180, 268), (104, 306), (46, 322), (0, 326)], mur, .40); g = 7 * np.sin(C["u"] * 9)
    for i in range(12): u0 = -1.60 + 3.20 * (i + r.uniform(.25, .75)) / 12; w = r.uniform(.062, .105); q = np.clip(1 - ((C["u"] - u0) / w) ** 2, 0, 1); g = np.maximum(g, (r.uniform(22, 74) * (.25 if abs(u0) < .34 else 1) + w * 240 * np.sqrt(q)) * (q > 0))
    m = ndi.gaussian_filter(((C["m"] > .5) & (C["z"] > 208 - g)).astype(np.float32), 4) > .5; m &= C["m"] > .5; a = np.asarray(im).astype(np.float32).copy(); o = np.roll(ndi.gaussian_filter(m.astype(np.float32), 5), (8, 3), (0, 1)) * ~m; a[..., :3] *= (1 - .50 * o)[..., None]; y = mou(m, "#FFFAF0", 17, .9, .02, 7, "#D9B7A6") * np.clip(.66 + .36 * C["l"], 0, 1.02)[..., None]; y = melange(y, parfum, _lisse(.55, .80, np.sin(C["v"] * .085 + C["u"] * 2.4)) * .80 * (C["z"] > 212)); w = ndi.gaussian_filter(m.astype(np.float32), .8)[..., None]
    a[..., :3] = a[..., :3] * (1 - w) + y * w; im = contourner(Image.fromarray(a.clip(0, 255).astype(np.uint8), "RGBA"), 2, "#4A3324"); vapeur(s, (44, 474, 92, .85), (70, 512, 74, .55)); s.pose(im, 0, 0, 0); s.pose(contourner(boule(124, "#2B1D1A", 0, .42), 2), 0, 394, 0); s.pose(cuillere(118).rotate(-26, Image.BICUBIC, expand=True), 146, 356, .3); s.pose(porte(120, 190), -2, 2, .5); return s.pose(opercule(206), -4, 402, .45)


# ------------------------------------------------------------------------------------------------ Le feu et la broche
def fer(s, pts, l0, l1=None, c="#5A5058", graine=2, ombre=.35): return branche(s, pts, l0, l1 or l0, c, graine, ombre, .12, "#1C171B")


def roti(l, h, graine=3, n=6):
    """Un rôti ficelé, doré, qui brille."""
    W, H = l + 8, h + 12; y, x = np.mgrid[0:H, 0:W]; u = (x - W / 2) / (l / 2); w = np.clip(1 - np.abs(u) ** 3.2, 0, 1) ** .5; k = (u + 1) / 2 * n; b = .88 + .12 * np.abs(np.sin(k * math.pi)) ** .6; v = (y - H / 2) / (h / 2 * np.maximum(w * b, 1e-3)); m = (np.abs(v) < 1) & (np.abs(u) < .99); g = np.random.default_rng(graine); t = ndi.gaussian_filter(g.standard_normal((H, W)), (4, 7)); t = t / t.std(); c = mou(m, "#C26A2A", h * .46, .9, .05, graine, "#5A240E"); c = melange(c, "#6E2C10", np.clip(t * .30 - .10, 0, .5)); c = melange(c, "#F2AE4C", np.clip(-t * .26 - .14, 0, .5) * (v < .2)); p = np.abs(((k + .10 * np.sqrt(np.clip(1 - v * v, 0, 1))) + .5) % 1 - .5) * l / n
    c *= (1 - .45 * np.exp(-((p - 3) / 4) ** 2))[..., None]; c = np.where((p < 3)[..., None], teintes("#F5E2B4", 1.02 - .30 * np.clip(v, -.3, 1) - .16 * p / 3), c); q = np.abs(y - H * .40 - 3 * np.sin(k * math.pi)); c = np.where((q < 2.4)[..., None], teintes("#F5E2B4", .98 - .2 * q / 2.4), c); return contourner(rvba(c, ndi.gaussian_filter(m.astype(np.float32), .8) * 255), 2, "#3A1608")


def braseroti():
    """Un brasero et son rôti à la broche : on se chauffe les mains, on se graisse le menton."""
    s = Scene(800, 700); B = [(10, 74), (44, 78), (86, 96), (118, 126), (130, 156), (140, 156), (140, 168), (128, 168), (0, 168)]; g = np.random.default_rng(8); N = ndi.gaussian_filter(g.standard_normal((300, 600)), 6); N = N / N.std()
    def vasque(s_, v, z, u): c = teintes("#6B5F66", 1 + .06 * np.sin(z * .9)); c = np.where((np.abs(z - 122) < 9)[..., None], frise(s_, z - 122, 18, "#4A4248", "#D98A3D", "#D98A3D", 30), c); return np.where(((v > 200) & (z > 167))[..., None], teintes("#3A1A12", 1.5), c)
    im, C = tournure(B, vasque, .42)
    fer(s, [(10, 96), (22, 62), (10, 26)], 18, 14); fer(s, [(-168, 14), (-170, 130), (-166, 246)], 15); fer(s, [(-166, 240), (-186, 258), (-188, 280)], 12, 9); fer(s, [(-166, 240), (-148, 258), (-146, 280)], 12, 9)
    b = im.getbbox(); s.pose(contourner(im.crop(b), 2, "#1C171B"), 0, 74 - 10 * .42 - 4, .3)
    for i, (x, y, q) in enumerate(((-82, 0, "c"), (-40, 16, "b"), (8, 22, "c"), (56, 14, "b"), (88, 0, "c"), (-58, -16, "b"), (-10, -8, "b"), (38, -14, "c"), (70, -20, "b"), (-26, -24, "c"), (14, -26, "b"))): s.pose(prendre("i:charbon" if q == "c" else "i:braise", large=54, c1="#4A3A3A" if q == "c" else "#FF7A1E", c2="#FFC23A", angle=i * 40), x, 168 + 2 + y, .3, "centre")
    s.pose(prendre("fx-brasier", large=268), 0, 118, 0); s.pose(lueur(330, "#FF9A2E", .55), 0, 210, 0, "centre"); fer(s, [(-214, 270), (0, 262), (206, 254)], 11); s.pose(roti(214, 104), -2, 212, .5); s.pose(prendre("i:herbes", haut=66, c1="#6FA13A", c2="#F5E2B4").rotate(70, Image.BICUBIC, expand=True), 6, 306, .4, "centre")
    fer(s, [(166, -4), (168, 120), (164, 232)], 15); fer(s, [(164, 226), (184, 242), (186, 266)], 12, 9); fer(s, [(164, 226), (146, 242), (144, 264)], 12, 9); fer(s, [(204, 256), (222, 236), (220, 206)], 10); s.pose(contourner(boule(26, "#B5532E", .6), 2), 220, 196, .3, "centre")
    f = prendre("fx-flamme", haut=92); s.pose(f, -74, 146, 0).pose(taille(f, .8), 82, 140, 0).pose(taille(f, .62), 8, 128, 0); fer(s, [(-52, 90), (-84, 48), (-108, -10)], 20, 13); fer(s, [(52, 90), (84, 48), (108, -10)], 20, 13)
    for x, y, a in ((-166, 176, 6), (-150, 168, -10)): s.pose(prendre("o:louche", haut=132, c1="#C8743A", c2="#C8743A").rotate(180 + a, Image.BICUBIC, expand=True), x, y, .4, "centre")
    return s


# ------------------------------------------------------------------------------------------------ Les récoltes
def capre_diem():
    """Un câprier au ras du sol : une seule fleur, grande ouverte, et elle en profite."""
    s = Scene(800, 700); fe = [feuille_ronde(h) for h in (50, 60)]; s.pose(lueur(300, "#FFD35A", .85), 6, 176, 0, "centre"); s.pose(bouquet(fe, 270, 150, 34, 12, 44, sombre=.30), 0, -4, .3)
    fruits(s, ("c", -98, 96, 44), ("c", 100, 100, 46), ("c", -46, 44, 44), ("c", 56, 40, 42)); s.pose(fleur_capre(196, 2), 4, 168, .5, "centre"); s.pose(boule(30, "#FFC23A", .7), 4, 160, 0, "centre"); return s


@functools.lru_cache(None)
def epi_orge(h, graine=1, couleur="#E3B63C", vent=.16):
    """Un épi d'orge : des grains serrés sur deux rangs, et des barbes que le vent couche."""
    W, H = int(h * 1.5), int(h * 1.5); r = random.Random(graine); cx, B = W * .42, H - 6; n = 6; ba, gr = [], []
    for k in range(n):
        y = B - h * .10 - k * h * .138; w = h * .20 * (1 - .40 * k / n); X = cx + vent * h * (k / n) ** 2
        for e in (-1, 1): ba.append([([(X + e * w * .5, y), (X + e * w * 1.25 + vent * h * .3, y - h * .22), (X + e * w * 1.3 + vent * h * r.uniform(1.0, 1.7), y - h * .44)], h * .034, "#F6DC8C", 1.05)]); gr.append([([(X + e * w * .20, y + h * .04), (X + e * w * .92, y - h * .07), (X + e * w * .74, y - h * .15)], h * .165, couleur, 1.12 - .18 * e)])
    X = cx + vent * h; gr.append([([(X, B - h * .90), (X + h * .03, B - h * 1.0)], h * .13, couleur, 1.1)]); im = traits(W, H, ba + gr, "#6B4310", trait=max(2.6, h * .036)); return im.crop(im.getbbox())


def orge_de_barbarie():
    """Un orgue de barbarie dont les tuyaux sont des tiges d'orge : on tourne la manivelle, et ça pousse."""
    s = Scene(800, 800); l, p, h = 200, 108, 108; f = Image.new("RGB", (l * 2, h * 2), "#A5262B"); D = ImageDraw.Draw(f); O, N = "#F2B632", "#3A1210"; D.rectangle((8, 8, l * 2 - 9, h * 2 - 9), outline=O, width=9)
    for i in range(3): x = 36 + i * 116; D.rounded_rectangle((x, 38, x + 94, 178), 46, fill=N, outline=O, width=9); [D.line((x + 25 + 22 * k, 60, x + 25 + 22 * k, 168), fill="#C98A2A", width=7) for k in range(3)]
    d = Image.new("RGB", (p * 2, h * 2), "#A5262B"); D = ImageDraw.Draw(d); D.rectangle((8, 8, p * 2 - 9, h * 2 - 9), outline=O, width=9); D.ellipse((p - 56, h - 56, p + 56, h + 56), outline=O, width=9); D.ellipse((p - 22, h - 22, p + 22, h + 22), fill=O); q = lambda im: Image.fromarray(np.dstack([np.asarray(im) * _grain(im.height, im.width, 4, .07)[..., None], np.full((im.height, im.width), 255.)]).clip(0, 255).astype(np.uint8), "RGBA")
    X, Y, _ = socle(l, p); roue = Image.new("RGBA", (200, 200)); D = ImageDraw.Draw(roue); D.ellipse((4, 4, 195, 195), fill="#5E3416"); D.ellipse((28, 28, 171, 171), fill=(0, 0, 0, 0)); [D.line((100, 100, 100 + 82 * math.cos(k * math.pi / 3), 100 + 82 * math.sin(k * math.pi / 3)), fill="#9A5E2C", width=20) for k in range(6)]; D.ellipse((70, 70, 130, 130), fill="#F2B632", outline="#5E3416", width=8)
    def roue_en(x, y, r): u = a_part(s); quad(u, [(x - r, y, 2 * r), (x + r, y, 2 * r), (x + r, y, 0), (x - r, y, 0)], roue, 1.08, 0, 0); return coller(s, u, .35, 2)
    z = 36; pave(s, (X, Y, z), l, p, h, q(f), q(d), uni("#6E1A1E")); pave(s, (X - 9, Y - 9, z + h), l + 18, p + 18, 15, uni("#F2B632"), uni("#D99A2A"), uni("#8E2A2E"), .3); roue_en(X + 42, Y + p + 5, 46); roue_en(X + l - 42, Y + p + 5, 46); T = z + h + 15
    for i in range(6): b = ecran((X + 16 + i * (l - 32) / 5, Y + p * .42, T)); k = 104 - i * 15; fil(s, [(b[0], b[1]), (b[0], b[1] + k)], "#F0CB62", 23); s.pose(contourner(boule(12, "#3A1A08", 0, 1.7), 1), b[0] - 1, b[1] + 16, 0); e = epi_orge(88, i + 1); s.pose(e, b[0] + e.width * .10, b[1] + k - 8, .35)
    m = ecran((X + l + 4, Y + p * .5, z + h * .5)); fer(s, [(m[0], m[1]), (m[0] + 30, m[1] - 15), (m[0] + 34, m[1] + 36)], 13); s.pose(contourner(boule(32, "#F2B632", .7, 1.2), 2), m[0] + 36, m[1] + 50, .3, "centre"); return s


def salin(m, rayon=18, graine=1, couleur="#F6EFEC", taille_=9, fonce="#B79AA6"):
    """Du sel en bloc : une matière lisse, taillée en petites facettes qui brillent."""
    H, W = m.shape; r = np.random.default_rng(graine); from scipy.spatial import cKDTree; n = max(8, int(H * W / taille_ ** 2)); P = r.uniform(0, 1, (n, 2)) * (H, W); y, x = np.mgrid[0:H, 0:W]; d, i = cKDTree(P).query(np.dstack([y, x]).reshape(-1, 2), k=2); f = r.uniform(-.11, .11, n)[i[:, 0]].reshape(H, W); e = (d[:, 1] - d[:, 0]).reshape(H, W); c = mou(m, couleur, rayon, .25, .03, graine, fonce) * (1 + f + .07 * (e < 1.1))[..., None]; k = r.uniform(0, 1, n)[i[:, 0]].reshape(H, W) > .965; return rvba(melange(c, "#FFFFFF", k * .8), ndi.gaussian_filter(m.astype(np.float32), .7) * 255)


def decoupe(pts, W, H, K=3):
    """Le masque d'une forme souple qui passe par les points (y vers le bas)."""
    c = courbe(list(pts) + [pts[0]], 12); im = Image.new("L", (W * K, H * K)); ImageDraw.Draw(im).polygon([(x * K, y * K) for x, y in c], fill=255); return np.asarray(im.resize((W, H), Image.LANCZOS)) > 127


def selle_de_sel():
    """Un bloc de sel léché, léché, léché, jusqu'à faire une selle. Il ne manque que le cheval."""
    s = Scene(800, 700); bloc = salin(np.ones((200, 300), bool), 4, 3, "#DDCDCF", 16); l, p, h = 200, 104, 66; pave(s, socle(l, p), l, p, h, bloc, regler(bloc, .84), bloc, .3, lambda i: onduler(i, 4, 3)); C, R, y0 = "#6E5560", "#B5302F", 96
    def piece(pts, L, H, x, y, rayon, g, c="#F6EFEC", couture=0): m = decoupe(pts, L, H); im = salin(m, rayon, g, c); d = ndi.distance_transform_edt(m); q = np.asarray(im).astype(np.float32).copy(); k = (np.exp(-((d - couture) / 1.7) ** 2) * ((np.mgrid[0:H, 0:L].sum(0) // 9) % 3 > 0) if couture else 0 * d); q[..., :3] = melange(q[..., :3], R, k); s.pose(contourner(Image.fromarray(q.clip(0, 255).astype(np.uint8), "RGBA"), 2, C), x, y, .45)
    piece([(96, 14), (120, 0), (152, 14), (160, 60), (100, 70)], 300, 90, 132, y0 + 116, 14, 4, "#DCCBD0")
    piece([(30, 60), (70, 34), (230, 34), (288, 50), (298, 92), (270, 138), (196, 150), (100, 148), (36, 128), (16, 94)], 312, 160, 0, y0 - 30, 16, 6, "#EDE2E2", 11)
    piece([(50, 42), (40, 24), (46, 6), (66, 0), (86, 8), (88, 26), (80, 42), (92, 72), (132, 96), (182, 92), (222, 58), (244, 22), (270, 18), (288, 38), (286, 86), (262, 124), (170, 138), (84, 132), (40, 112), (34, 74)], 312, 146, 0, y0 + 40, 22, 7, "#FBF6F4")
    piece([(8, 4), (62, 4), (68, 60), (58, 96), (14, 96), (2, 60)], 72, 100, 6, y0 - 54, 12, 9, "#F6EFEC", 9); fer(s, [(6, y0 - 50), (-20, y0 - 66), (-24, y0 - 94), (36, y0 - 94), (32, y0 - 66), (6, y0 - 50)], 11, None, "#C9CED6"); s.pose(contourner(boule(24, "#F2B632", .8, .9), 2), 6, y0 - 44, .3, "centre")
    for x, y, d, a in ((-132, 8, 62, 10), (134, 2, 56, -14), (-110, -16, 42, 30)): s.pose(prendre("i:sel-cristal", haut=d, c1="#EFE7EA", angle=a), x, y, .35)
    return s


def frite(s, x, y, h, a, l=22, feu=True, graine=1):
    """Une frite plantée, un bout rouge d'allumette dessus."""
    H, W = h, l + 14; r = np.random.default_rng(graine); yy, xx = np.mgrid[0:H, 0:W]; n = ndi.gaussian_filter(r.standard_normal((H, W)), (7, 2.4)); n = n / n.std(); f = xx < l; c = teintes("#F6C84E", np.clip((1.02 + .07 * n + .16 * np.exp(-((xx - 2.5) / 1.8) ** 2) + .16 * np.exp(-((xx - l) / 1.8) ** 2)) * np.where(f, 1, .74), 0, 1.25)); c = melange(c, "#C9802A", np.clip(.55 * _lisse(H * .72, H, yy) + .30 * np.clip(n - .8, 0, 1) + .5 * np.exp(-yy / 5), 0, .8)); im = contourner(rvba(c, np.full((H, W), 255.)), 2, "#7A4310"); u = Scene(200, 500); u.pose(im, 0, 0, 0)
    if feu: d = l + 15; k = boule(d, "#C22A2A", .45, 1.42); u.pose(contourner(k, 2, "#4E0E12"), 0, H - d * .62, .35)
    q = u.im.crop(u.im.getbbox()); q = q.rotate(a, Image.BICUBIC, expand=True); q = q.crop(q.getbbox()); return s.pose(q, x, y, .4)


def buisson_a_allumettes():
    """Un buisson de frites, la tête rouge et soufrée. Une seule est allumée, et elle fait la fière."""
    s = Scene(800, 700); r = random.Random(4)
    for x, y, h, a in ((-66, 24, 150, 38), (66, 24, 150, -38), (-40, 22, 190, 22), (42, 22, 186, -23), (-12, 22, 214, 7), (18, 22, 206, -9)): frite(s, x, y, h, a, 21, True, h + a)
    s.pose(lueur(150, "#FF9A2E", .8), 78, 214, 0, "centre")
    for x, y, h, a in ((-60, 6, 112, 48), (62, 6, 116, -46), (-36, 0, 146, 27), (40, 0, 150, -26), (4, -6, 168, 2)): frite(s, x, y, h, a, 22, True, h + a + 40)
    s.pose(prendre("fx-flamme", haut=84), 78, 196, 0); touffes(s, (-52, 96), (50, 92), (0, 84), c="#93994A")
    for _ in range(26): x, y = r.uniform(-130, 130), r.uniform(-26, 16); s.pose(boule(r.choice((7, 8, 10)), "#FFFFFF", .3), x, y, .3, "centre")
    return s


# ------------------------------------------------------------------------------------------------ Les décors communs, à l'heure du tartare
def cadrer(s, modele):
    """Ce qui se suit en file garde le pied de son modèle."""
    o = s.im.crop(s.im.getbbox()) if isinstance(s, Scene) else s.crop(s.getbbox()); p, b = appui(modele); o.info["pied"] = f"{p / modele.width:.4f} {b / modele.width:.4f}"; return o


def muret(graine=3):
    """Le muret commun, monté en croûtons, le jaune pour mortier."""
    m = prendre("mur-pierres"); a = np.asarray(m).astype(np.float32).copy(); h, s_, M = _tsv(a[..., :3]); H, W = h.shape; L = ndi.gaussian_filter(a[..., :3] @ LUM / 255, .6); y, x = np.mgrid[0:H, 0:W]; sol = (h > 45) & (h < 150) & (s_ > .30) & (y > np.interp(x, [0, W * .24, W], [H * .78, H * .93, H * .46])); sol = ndi.gaussian_filter(sol.astype(np.float32), 1.5)[..., None]
    c = np.asarray(mie(W, H, graine, bord=0, trous=1.1, chaud=.55))[..., :3] * np.clip(L / np.percentile(L[a[..., 3] > 200], 72), 0, 1.22)[..., None] ** 1.05; a[..., :3] = c * (1 - sol) + a[..., :3] * sol; return cadrer(couler(Image.fromarray(a.clip(0, 255).astype(np.uint8), "RGBA"), .085, 1.15, graine, n=9, entre=(.075, .925)), m)


def cloture():
    """La barrière commune, en cornichons."""
    m = prendre("cloture"); s = Scene(m.width + 60, m.height + 120); s.pose(teinter(m, "#B98A4E", .35), 0, 0, 0); W, H = m.size
    for i, (x, y0, y1, l) in enumerate(((.815, 0, .71, 88), (.635, .09, .79, 66), (.485, .125, .83, 66), (.333, .16, .855, 66), (.152, .085, .895, 88))): h = (y1 - y0) * H * .91; s.pose(cornichon(h, l / h, 11 + i), (x - .5) * W, (1.01 - y1) * H, .4)
    return cadrer(s, m)


def torche():
    """Une brochette géante, qu'on a oublié d'éteindre."""
    t = prendre("torche"); s = Scene(300, 600); s.pose(t, 0, 0, 0); z = 74; g = np.random.default_rng(5); n = ndi.gaussian_filter(g.standard_normal((90, 120)), 2.2); n = n / n.std(); y, x = np.mgrid[0:90, 0:120]; v = rvba(melange(teintes("#B4553A", 1 + .13 * n), "#4A1A10", np.exp(-(((x + y * .35) % 34 - 17) / 4.5) ** 2) * .85), np.full((90, 120), 255.))
    for q, l, h in (("v", 46, 33), ("#B77BC4", 52, 8), ("v", 46, 33), ("#86A83A", 50, 9), ("v", 44, 28)): o = socle(l, l); m = v if q == "v" else uni(q); pave(s, (o[0], o[1], z), l, l, h, m, regler(m, .84), regler(m, 1.12), .4, lambda i: onduler(i, 2.5, 4)); z += h + 1
    return s.pose(tranche(t, y1=.44), 2, t.height * .56, .4)


def colonne():
    """Une colonne de Samarviande : le fût tourne encore, et on en coupe toujours."""
    m = prendre("colonne"); s = Scene(m.width + 80, m.height + 160); s.pose(regler(m, 1.04, 1, .8), 0, 0, 0); W, H = m.size; r = np.random.default_rng(6); P = [(58, 0)]; z = 0
    while z < 218: k = z / 218; e = r.uniform(9, 17); R = 58 + 26 * k; P += [(R + r.uniform(1, 7), z + 3), (R + r.uniform(1, 7), z + e - 3), (R - 5, z + e)]; z += e
    P += [(74, z + 6), (0, z + 8)]; N = ndi.gaussian_filter(r.standard_normal((300, 500)), (3, 14)); N = N / N.std()
    def viande(s_, v, z_, u): n = ndi.map_coordinates(N, [np.mod(z_ * 1.0, 299), np.mod(s_ + 250, 499)], order=1); c = teintes("#B9592C", 1.05 + .14 * n); c = melange(c, "#5E1F10", np.clip(n * .62 - .20, 0, .8)); c = melange(c, "#F6C878", np.clip(-n * .75 - .55, 0, .85)); return melange(c, "#8E3420", (z_ > z + 1) * .5)
    im, C = tournure(P, viande, .36, .62); b = im.getbbox(); fer(s, [(4, 300), (4, 408)], 11); s.pose(contourner(im.crop(b), 2, "#3A1608"), 4, 92, .45); s.pose(prendre("i:oignon", haut=64, c1="#B46FB4", c2="#8FA03A"), 4, 352, .4); return s


def lecture():
    """Un carré tondu au cordeau dans les hautes herbes, une chaise, un livre, une assiette vide."""
    s = Scene(1000, 1000); r = random.Random(3); A = 236; X, Y, _ = socle(A, A); g = np.random.default_rng(2); n = ndi.gaussian_filter(g.standard_normal((240, 240)), 1.1); n = n / n.std(); y, x = np.mgrid[0:240, 0:240]; ras = rvba(teintes("#9CC24E", np.clip(1 + .11 * n + .08 * np.sign(np.sin(x / 240 * math.pi * 6)), 0, 1.3)), np.full((240, 240), 255.)); H = lambda l: teinter(prendre("touffe-herbe", large=l), "#B7A048", .85, .06)
    c = [ecran((X + u * A, Y + v * A, 0)) for u, v in ((0, 0), (1, 0), (1, 1), (0, 1))]; B = lambda p, q, n: [(p[0] + (q[0] - p[0]) * (k + .5) / n, p[1] + (q[1] - p[1]) * (k + .5) / n) for k in range(n)]
    for x_, y_ in sorted(B(c[0], c[1], 5) + B(c[0], c[3], 5), key=lambda p: -p[1]): s.pose(taille(H(122), 1.35, 1).rotate(r.uniform(-7, 7), Image.BICUBIC, expand=True), x_, y_ - 14, .3)
    u = a_part(s); quad(u, [(X, Y, 0), (X + A, Y, 0), (X + A, Y + A, 0), (X, Y + A, 0)], ras, 1.0, 0, 0); coller(s, u, 0, 0); a, h, e = 78, 74, 12; x0, y0 = X + 34, Y + 40; P = lambda o, l, p, k: pave(s, o, l, p, k, uni("#A9502B"), uni("#8A3D20"), uni("#C46A3A"), .25)
    for i, j in ((0, 0), (0, 1), (1, 0), (1, 1)): P((x0 + i * (a - e), y0 + j * (a - e), 0), e, e, h)
    P((x0 - 3, y0 - 3, h), a + 6, a + 6, 10)
    for k in (34, 62, 90): P((x0 + e - 2, y0 + 1, h + k), a - 2 * e + 4, 6, 16)
    for i in (0, 1): P((x0 + i * (a - e), y0, h + 10), e, e, 102)
    q = ecran((x0 + a * .52, y0 + a * .60, h + 10)); s.pose(prendre("i:livre", large=96, c1="#4F7A3E", c2="#FFB400"), q[0], q[1] - 34, .5); q = ecran((X + A * .86, Y + A * .56, 0)); s.pose(contourner(boule(80, "#F4EFE6", .3, .48), 2), q[0], q[1] - 18, .4); s.pose(prendre("i:miettes", large=50, c1="#E0A850"), q[0], q[1] - 6, .2)
    for x_, y_ in sorted(B(c[3], c[2], 5) + B(c[1], c[2], 5), key=lambda p: -p[1]): s.pose(H(62).rotate(r.uniform(-8, 8), Image.BICUBIC, expand=True), x_, y_ - 20, .3)
    return s


RECETTES = {
    "steppe-tartare-mouillette-levee": mouillette_levee, "steppe-tartare-mouillette-levee~2": mouillettes_dolmen, "steppe-tartare-mouillette-levee~3": mouillette_coque,
    "steppe-tartare-butte-teck": butte_teck, "steppe-tartare-butte-teck~2": buttes_couchant, "steppe-tartare-butte-teck~3": butte_dressee,
    "steppe-tartare-arbre-a-caprices": arbre_a_caprices, "steppe-tartare-arbre-a-caprices~2": arbres_faches, "steppe-tartare-arbre-a-caprices~3": arbre_au_vent,
    "steppe-tartare-persil-fleur": persil_fleur, "steppe-tartare-persil-fleur~2": persil_fleur_2, "steppe-tartare-persil-fleur~3": persil_fleur_3, "steppe-tartare-persil-fleur~4": persil_plat,
    "steppe-tartare-roule-ma-frisee": roule_ma_frisee, "steppe-tartare-roule-ma-frisee~2": roule_ma_frisee_2, "steppe-tartare-roule-ma-frisee~3": roule_ma_frisee_3,
    "steppe-tartare-yaourte": yaourte, "steppe-tartare-yaourte~2": lambda: yaourte("#8A6BC4", 9), "steppe-tartare-braseroti": braseroti,
    "steppe-tartare--mur-pierres": muret, "steppe-tartare--mur-pierres~2": lambda: muret(8), "steppe-tartare--cloture": cloture, "steppe-tartare--torche": torche, "steppe-tartare--colonne": colonne, "secret-steppe-tartare-lecture": lecture,
    "capre-diem": capre_diem, "orge-de-barbarie": orge_de_barbarie, "selle-de-sel": selle_de_sel, "buisson-a-allumettes": buisson_a_allumettes,
}
