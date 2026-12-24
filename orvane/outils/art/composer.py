#!/usr/bin/env python3
"""Compose les décors des pays avec des images déjà peintes : icônes en grand, décors communs, monuments, créatures, ustensiles.

    composer.py <zone> [id…] [--vue planche.png]     exécute outils/art/composes/<zone>.py, écrit art/images/composes/<id>.png et une planche à juger
    composer.py --reserve dossier                    planches étiquetées de tout ce qu'on peut employer

Une recette est une fonction sans argument qui rend une Scene (ou une image) ; RECETTES = { nom: fonction }, où nom est :
  « <id du casting> »          un décor ou une récolte du pays ;  « <id>~2 », « <id>~3 »  d'autres dessins du même décor, tirés au sort sur les cartes ;
  « <id du casting>--sec »    dans un pays marin, la version posée à terre d'un décor peint les pieds dans l'eau (src/rendu/pose.ts) ;
  « <zone>--<commun> »         la version du pays d'un décor commun (mur-pierres, haie, cloture, culture, colonne, torche, rochers…), avec ses « ~2 » aussi ;
  « secret-<zone>-<nom> »      le signe d'un secret.
Un décor vraiment peint (art/images/decors/) l'emporte toujours ; un composé l'emporte sur le cousin teinté (plan_atlas.py).
Repère : 205 pixels = une case de haut ; un artisan mesure 1,3 case. On compose en grand (`Scene`), la taille finale vient du casting.
"""
import functools, glob, importlib.util, json, math, os, random, sys
import numpy as np
from PIL import Image, ImageDraw, ImageFilter, ImageFont
from PIL.PngImagePlugin import PngInfo
from scipy import ndimage as ndi

ICI = os.path.dirname(os.path.abspath(__file__)); RACINE = os.path.dirname(os.path.dirname(ICI)); ART = os.path.join(RACINE, "art"); IMAGES = os.path.join(ART, "images")
CASE = 64 * 3.2
sys.path.insert(0, ICI)


# ---------------------------------------------------------------------------------------------------------------------
# Couleurs
# ---------------------------------------------------------------------------------------------------------------------
def rvb(h): return np.array([int(h.lstrip("#")[i:i + 2], 16) for i in (0, 2, 4)], np.float32)
def _lisse(a, b, x): t = np.clip((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t)
LUM = np.array([.3, .59, .11], np.float32)


def _rampe(c, l, puissance=.95, eclat=.62):
    """La couleur c sous une lumière l de 0 à 2 : même calcul que src/rendu/recolore.ts."""
    c = c / 255; e = eclat * (.5 + .5 * min(1, float(c @ LUM) * 1.7)); l = l[..., None]
    k = np.clip(l, 1e-4, 1) ** puissance; o = np.clip(1 - l, 0, 1) * 3; bas = np.concatenate([c[0] * k, c[1] * k * .965 ** o, c[2] * k * .95 ** o], -1)
    k = np.minimum(1.2, np.clip(l - 1, 0, None)) * e; haut = np.concatenate([c[0] + (1 - c[0]) * k, c[1] + (.97 - c[1]) * k, c[2] + (.9 - c[2]) * k], -1)
    return np.where(l < 1, bas, haut) * 255


def _tsv(c):
    M, m = c.max(-1), c.min(-1); d = np.maximum(M - m, 1e-3); r, v, b = c[..., 0], c[..., 1], c[..., 2]
    h = np.where(M == r, (v - b) / d, np.where(M == v, 2 + (b - r) / d, 4 + (r - v) / d)) * 60
    return np.where(h > 180, h - 360, h), np.where(M - m < 8, 0, (M - m) / np.maximum(M, 1)), M


def recolorier(im, c1=None, c2=None):
    """Icônes et ustensiles : le rouge peint devient c1, le bleu peint devient c2, avec leurs ombres."""
    p = np.asarray(im).astype(np.float32).copy(); c = p[..., :3]; h, s, M = _tsv(c); l = (c @ LUM) / 255 / .30; o = c.copy()
    if c1:
        w = _lisse(-38, -26, h) * (1 - _lisse(19, 27, h)) * _lisse(.14, .30, s) * _lisse(8, 26, M); o = o * (1 - w[..., None]) + _rampe(rvb(c1), np.clip(l, 0, 2)) * w[..., None]
    if c2:
        q = np.where(h < 0, h + 360, h); w = _lisse(186, 202, q) * (1 - _lisse(248, 264, q)) * _lisse(.16, .32, s) * _lisse(8, 26, M)
        o = o * (1 - w[..., None]) + _rampe(rvb(c2), np.clip(l, 0, 2)) * w[..., None]
    p[..., :3] = o; return Image.fromarray(np.clip(p, 0, 255).astype(np.uint8), "RGBA")


#: teintes nommées pour `changer` : (début, fin) en degrés, saturation minimale
TEINTES = {"rouge": (-25, 14, .35), "brun": (8, 46, .22), "jaune": (38, 66, .35), "vert": (56, 172, .16), "bleu": (172, 262, .16), "violet": (255, 335, .12)}


def changer(im, teinte, couleur, force=1.0):
    """Remplace une seule famille de couleurs : changer(pommier, 'vert', '#F3D67C') jaunit les feuilles et laisse le tronc. 'gris' : la pierre et le métal."""
    p = np.asarray(im).astype(np.float32).copy(); c = p[..., :3]; h, s, M = _tsv(c)
    if teinte == "gris": w = (1 - _lisse(.16, .30, s)) * _lisse(20, 50, M)
    else:
        a, b, smin = TEINTES[teinte]; q = np.where(h < a - 180, h + 360, np.where(h > a + 180, h - 360, h)); w = _lisse(a - 7, a + 5, q) * (1 - _lisse(b - 5, b + 7, q)) * _lisse(smin * .6, smin * 1.3, s) * _lisse(8, 26, M)
    ici = w > .5; moyen = float((c[ici] @ LUM).mean()) if ici.sum() > 50 else 90
    t = _rampe(rvb(couleur), np.clip((c @ LUM) / max(moyen, 25), 0, 2)); w = (w * force)[..., None]
    p[..., :3] = c * (1 - w) + t * w; return Image.fromarray(np.clip(p, 0, 255).astype(np.uint8), "RGBA")


def teinter(im, couleur, force=.6, clarte=0.0):
    """Toute l'image vers une couleur, en gardant sa lumière. force 1 : une seule teinte. clarte : -1 plus sombre, +1 plus clair."""
    p = np.asarray(im).astype(np.float32).copy(); c = p[..., :3]; plein = p[..., 3] > 128; L = c @ LUM; moyen = float(L[plein].mean()) if plein.any() else 90
    t = _rampe(rvb(couleur), np.clip(L / max(moyen, 25), 0, 2)); o = c * (1 - force) + t * force
    if clarte: o = o + (255 - o) * clarte * .5 if clarte > 0 else o * (1 + clarte * .6)
    p[..., :3] = o; return Image.fromarray(np.clip(p, 0, 255).astype(np.uint8), "RGBA")


def regler(im, clarte=1.0, contraste=1.0, saturation=1.0):
    p = np.asarray(im).astype(np.float32).copy(); c = p[..., :3] * clarte; c = 118 + (c - 118) * contraste; g = (c @ LUM)[..., None]; p[..., :3] = g + (c - g) * saturation
    return Image.fromarray(np.clip(p, 0, 255).astype(np.uint8), "RGBA")


# ---------------------------------------------------------------------------------------------------------------------
# Prendre une image
# ---------------------------------------------------------------------------------------------------------------------
def icones_hd():
    """Les icônes d'objets à la taille des planches (environ 350 pixels au lieu de 146)."""
    vers = os.path.join(IMAGES, "icones-hd")
    if len(glob.glob(os.path.join(vers, "*.png"))) > 150: return vers
    from decouper import decouper, reduire
    os.makedirs(vers, exist_ok=True)
    for f in glob.glob(os.path.join(ART, "listes", "*.json")):
        L = json.load(open(f, encoding="utf-8"))
        for p in (L if isinstance(L, list) else L.get("planches", [L])):
            if p.get("genre") != "icones": continue
            src = [q for q in glob.glob(os.path.join(ART, "planches", p["id"] + ".*"))]
            if not src: continue
            cols, ligs = map(int, p["grille"].split("x"))
            for nom, b, _ in decouper(src[0], cols, ligs, ["-" if c.get("signe") == "-" else c["nom"] + c.get("signe", "") for c in p["cases"]]):
                reduire(b, b.shape[1], b.shape[0]).save(os.path.join(vers, nom + ".png"))
    return vers


@functools.lru_cache(None)
def _source(nom):
    if ":" in nom:
        g, n = nom.split(":", 1); dossier = {"i": "icones-hd", "m": "monstres", "b": "boss", "o": "habits", "h": "habits", "d": "decors", "c": "composes", "s": "sorts"}[g]
        if g == "i": icones_hd()
        l = [os.path.join(IMAGES, dossier, n + ".png")] + ([os.path.join(IMAGES, "icones", n + ".png")] if g == "i" else [])
    else: l = [os.path.join(IMAGES, d, nom + ".png") for d in ("decors", "composes", "effets", "cousins", "monstres")]
    for f in l:
        if os.path.exists(f): im = Image.open(f).convert("RGBA"); return im.crop(im.getbbox())
    raise SystemExit(f"Image introuvable : « {nom} ». Préfixes : i: icône, m: créature, b: boss, o: ustensile, h: chapeau, d: décor peint, c: composé ; sans préfixe : décor ou effet.")


_PREVENUS = set()


def prendre(nom, haut=None, c1=None, c2=None, angle=0, miroir=False, large=None):
    """Une image, à la hauteur (ou largeur) voulue en pixels. c1, c2 : couleurs d'une icône ou d'un ustensile. angle : en degrés, sens inverse des aiguilles."""
    im = _source(nom)
    if nom[:2] in ("i:", "o:", "h:") and not (c1 or c2) and nom not in _PREVENUS: _PREVENUS.add(nom); print(f"attention : « {nom} » est peint en rouge et bleu purs : donne c1 (et c2), ou recolore ensuite (recolorier)")
    if c1 or c2: im = recolorier(im, c1, c2)
    if miroir: im = im.transpose(Image.FLIP_LEFT_RIGHT)
    if angle: im = im.rotate(angle, Image.BICUBIC, expand=True); im = im.crop(im.getbbox())
    k = haut / im.height if haut else large / im.width if large else 1
    return taille(im, k)


def taille(im, k, kx=None):
    """Agrandit ou réduit ; kx : étire la largeur à part (tasser un tronc, élargir une motte)."""
    if k == 1 and kx is None: return im
    return im.resize((max(1, round(im.width * (kx if kx is not None else k))), max(1, round(im.height * k))), Image.LANCZOS)


def tranche(im, x0=0, y0=0, x1=1, y1=1):
    """Un morceau, en parts de l'image : tranche(tonneau, y1=.5) garde la moitié du haut."""
    return im.crop((round(im.width * x0), round(im.height * y0), round(im.width * x1), round(im.height * y1)))


def rogner(im, forme="ellipse", x0=0, y0=0, x1=1, y1=1, flou=1.2):
    """Ne garde que l'intérieur d'une ellipse (ou d'un rectangle), en parts de l'image."""
    m = Image.new("L", im.size); d = ImageDraw.Draw(m); b = (im.width * x0, im.height * y0, im.width * x1, im.height * y1); (d.ellipse if forme == "ellipse" else d.rectangle)(b, fill=255)
    a = np.asarray(im).copy(); a[..., 3] = (a[..., 3].astype(np.float32) * np.asarray(m.filter(ImageFilter.GaussianBlur(flou))) / 255).astype(np.uint8); return Image.fromarray(a, "RGBA")


# ---------------------------------------------------------------------------------------------------------------------
# Matières qu'on ajoute
# ---------------------------------------------------------------------------------------------------------------------
def _bruit(n, pas, graine):
    r = np.random.default_rng(graine); v = r.random(max(4, n // pas + 3)); x = np.arange(n) / pas; i = x.astype(int); t = x - i; t = t * t * (3 - 2 * t); return v[i] * (1 - t) + v[i + 1] * t


def _relief(m, rayon):
    """Un coussin : la lumière d'une matière molle dont m est la découpe, éclairée d'en haut à gauche."""
    d = np.clip(ndi.distance_transform_edt(m) / max(rayon, 1), 0, 1); h = np.sqrt(1 - (1 - d) ** 2) * rayon; h = ndi.gaussian_filter(h, max(.8, rayon * .10)); gy, gx = np.gradient(h); n = 1 / np.sqrt(gx * gx + gy * gy + 1)
    l = (gx * .46 + gy * .62 + .64) * n; return .50 + .72 * l + .55 * np.clip(l - .93, 0, 1) / .07 * .35


def _grain(H, W, graine, force=.10):
    """Les petites touches du pinceau."""
    r = np.random.default_rng(graine).standard_normal((H, W)); r = ndi.gaussian_filter(r, (1.1, 2.6)); g = ndi.gaussian_filter(np.random.default_rng(graine + 1).standard_normal((H, W)), (6, 14)); return 1 + force * (r / r.std() * .55 + g / g.std() * .45)


def napper(im, couleur, epais=.16, coulures=.5, graine=1, bord=None, gouttes=None):
    """Une couche épaisse sur tout ce qui regarde le ciel : neige, crème, beurre, glaçage, sucre, mousse.
    epais : part de la hauteur ; coulures : longueur des gouttes (0 : un bord ondulé, 1 : elles pendent) ; gouttes : combien."""
    a = np.asarray(im).astype(np.float32).copy(); al = a[..., 3] > 110; H, W = al.shape; x = np.arange(W); y = np.arange(H)[:, None]; r = np.random.default_rng(graine)
    haut = np.where(al.any(0), al.argmax(0), H).astype(np.float32); haut = np.convolve(np.pad(haut, 3, "edge"), np.ones(7) / 7, "valid")
    ep = H * epais * (.55 + .75 * _bruit(W, max(8, W // 7), graine)); n = gouttes or max(3, round(W / max(24, min(W * .11, 46)))); plus = np.zeros(W)
    for i in range(n):
        u = (x - W * (i + r.uniform(.15, .85)) / n) / (W / n * r.uniform(.24, .42)); L = H * epais * r.uniform(.35, 2.5) * coulures; plus = np.maximum(plus, L * np.clip(1 - np.abs(u) ** 2.6, 0, 1) ** .8 + L * .22 * np.exp(-(u / 1.8) ** 2))
    ep = (ep + plus) / (1 + np.clip(np.abs(np.gradient(haut)) - .8, 0, 6) * .45); m = (y >= haut - 2) & (y <= haut + ep) & al; m = ndi.binary_opening(m, iterations=1)
    if not m.any(): return im
    R = max(4, min(H * epais * .55, 26)); l = _relief(m, R) * _grain(H, W, graine); w = ndi.gaussian_filter(m.astype(np.float32), .8) * (a[..., 3] / 255); c = _rampe(rvb(couleur), np.clip(l * 1.02, 0, 2))
    dehors = ndi.distance_transform_edt(~m); trait = np.clip(1 - np.abs(dehors - 1.6) / 2.0, 0, 1) * (dehors > 0) * al * (y > haut + 2); ombre = np.roll(ndi.gaussian_filter(m.astype(np.float32), max(2, R * .35)), round(R * .5), 0) * ~m * al
    a[..., :3] *= 1 - ombre[..., None] * .42; o = a[..., :3] * (1 - w[..., None]) + c * w[..., None]; b = rvb(bord) if bord else rvb(couleur) * .30; a[..., :3] = o * (1 - trait[..., None] * .7) + b * trait[..., None] * .7
    return Image.fromarray(np.clip(a, 0, 255).astype(np.uint8), "RGBA")


def sans(im, quoi="bleu", marge=4):
    """Efface la partie bleue (ou rouge) d'une icône AVANT de la recolorer : sans(prendre('i:queue')) n'a plus sa houppe, sans(prendre('i:pomme')) plus sa feuille."""
    p = np.asarray(im).copy(); h, s, M = _tsv(p[..., :3].astype(np.float32)); q = np.where(h < 0, h + 360, h); bleu = (q > 190) & (q < 262) & (s > .22) & (M > 14); rouge = (((q < 24) | (q > 330)) & (s > .25) & (M > 26))
    part, garde = (bleu, rouge) if quoi == "bleu" else (rouge, bleu); part = ndi.binary_opening(part, iterations=1); garde = ndi.binary_opening(garde, iterations=2); m = ndi.binary_dilation(part, iterations=marge) & ~ndi.binary_dilation(garde, iterations=1)
    reste = (p[..., 3] > 60) & ~m; lab, n = ndi.label(reste)
    if n > 1: t = ndi.sum(reste, lab, range(1, n + 1)); m |= np.isin(lab, [i + 1 for i in range(n) if t[i] < t.max() * .04])
    p[..., 3] = (p[..., 3] * (1 - ndi.gaussian_filter(m.astype(np.float32), .8).clip(0, 1))).astype(np.uint8); o = Image.fromarray(p, "RGBA"); return o.crop(o.getbbox())


def saupoudrer(im, couleur, force=.6, graine=1, grain=2):
    """Un voile de poudre sur les parties claires et hautes : sucre glace, farine, givre, mousse, rouille."""
    a = np.asarray(im).astype(np.float32).copy(); H, W = a.shape[:2]; L = (a[..., :3] @ LUM) / 255; r = np.random.default_rng(graine)
    n = Image.fromarray((r.random((H // grain + 1, W // grain + 1)) * 255).astype(np.uint8)).resize((W, H), Image.BILINEAR); n = np.asarray(n)[:H, :W] / 255
    w = np.clip((L - .28) * 1.7, 0, 1) * (1 - np.linspace(0, .75, H))[:, None] * np.clip(n * 1.7 - .25, 0, 1) * force; a[..., :3] = a[..., :3] * (1 - w[..., None]) + rvb(couleur) * (.72 + .28 * L[..., None] / .8).clip(0, 1) * w[..., None]
    return Image.fromarray(np.clip(a, 0, 255).astype(np.uint8), "RGBA")


def contourner(im, px=2, couleur="#2A1A10", force=.85):
    """Un trait sombre autour, comme sur les images peintes : à mettre quand on a coupé dans une image."""
    m = Image.new("L", (im.width + 4 * px, im.height + 4 * px)); m.paste(im.getchannel("A"), (2 * px, 2 * px)); gros = m.filter(ImageFilter.MaxFilter(2 * px + 1)).filter(ImageFilter.GaussianBlur(.7))
    o = Image.new("RGBA", m.size, tuple(int(v) for v in rvb(couleur)) + (0,)); o.putalpha(gros.point(lambda v: int(v * force))); o.alpha_composite(im, (2 * px, 2 * px)); return o


def boule(d, couleur, brillant=.8, aplati=1.0):
    """Une bille ombrée (baie, boule de glace, bouton, œil) de d pixels."""
    n = int(d * 2); y, x = np.mgrid[0:n, 0:n] / (n / 2) - 1; r = np.sqrt(x * x + y * y); z = np.sqrt(np.clip(1 - r * r, 0, 1)); l = np.clip(.42 + .95 * (-.45 * x - .62 * y + .64 * z), 0, 2)
    c = _rampe(rvb(couleur), l); e = np.exp(-(((x + .36) / .20) ** 2 + ((y + .42) / .14) ** 2)) * brillant; c = c * (1 - e[..., None]) + 255 * e[..., None]; c *= np.clip((1.0 - r) * 9, .35, 1)[..., None]
    a = np.dstack([c, np.clip((1 - r) * n / 2, 0, 1) * 255]).clip(0, 255).astype(np.uint8); im = Image.fromarray(a, "RGBA"); return im.resize((round(d), max(1, round(d * aplati))), Image.LANCZOS)


def flaque(large, couleur, haut=None, graine=1, bord=None):
    """Une mare posée au sol, vue de trois quarts : lait, sirop, chocolat, eau."""
    n, m = int(large), int(haut or large * .46); t = np.linspace(0, 2 * math.pi, 120, endpoint=False); r = random.Random(graine); on = [(r.uniform(.02, .06), k, r.uniform(0, 6.28)) for k in (2, 3, 5)]; k = [.92 + sum(f * math.sin(q * v + d) for f, q, d in on) for v in t]
    g = Image.new("L", (n * 2, m * 2)); ImageDraw.Draw(g).polygon([(n * (1 + .96 * k[i] * math.cos(v)), m * (1 + .96 * k[i] * math.sin(v))) for i, v in enumerate(t)], fill=255); g = g.resize((n, m), Image.LANCZOS); y, x = np.mgrid[0:m, 0:n]
    d = ndi.distance_transform_edt(np.asarray(g) > 128); l = .94 + .07 * np.sin(x / n * 7 + y / m * 4) * np.sin(y / m * 9 + 1) - .10 * (y / m); l = l - .34 * np.exp(-d / (m * .035)) + .30 * np.exp(-((d - m * .085) / (m * .028)) ** 2) * (y < m * .62); c = _rampe(rvb(couleur), np.clip(l, 0, 2))
    e = (np.exp(-(((x / n - .34) / .11) ** 2 + ((y / m - .33) / .05) ** 2)) + .6 * np.exp(-(((x / n - .60) / .06) ** 2 + ((y / m - .52) / .035) ** 2))) * .75; c = c * (1 - e[..., None]) + 255 * e[..., None]
    return contourner(Image.fromarray(np.dstack([c, np.asarray(g)]).clip(0, 255).astype(np.uint8), "RGBA"), 2, bord or "#%02X%02X%02X" % tuple(int(v * .32) for v in rvb(couleur)), .9)


def strates(im, couleurs, pas=.12, onde=.02, penche=0.0, force=.9, graine=1):
    """Des couches de couleur dans la masse, qui gardent la lumière et les bosses : roche de lard, mille-feuille, gâteau, tissu rayé.
    couleurs : ["#9A3F35", "#F3DFC6"…] ; pas : épaisseur d'une couche en part de la hauteur (ou une liste, une par couleur) ; penche : pente des couches."""
    p = np.asarray(im).astype(np.float32).copy(); c = p[..., :3]; H, W = c.shape[:2]; y, x = np.mgrid[0:H, 0:W]; L = c @ LUM; plein = p[..., 3] > 128; moyen = float(L[plein].mean()) if plein.any() else 90
    v = y / H + penche * x / W + onde * (_bruit(W, max(8, W // 6), graine)[x] - .5) * 2 + onde * .6 * (_bruit(W, max(4, W // 24), graine + 2)[x] - .5); pas = pas if isinstance(pas, (list, tuple)) else [pas] * len(couleurs)
    v = np.mod(v, sum(pas)); l = np.clip(L / max(moyen, 25), 0, 2); o = c.copy(); b = 0
    for t, e in zip(couleurs, pas): dans = ((v >= b) & (v < b + e))[..., None]; k = np.clip(np.minimum(v - b, b + e - v) * H / 3, 0, 1)[..., None]; o = np.where(dans, c * (1 - force) + _rampe(rvb(t), l) * force * (.72 + .28 * k), o); b += e
    p[..., :3] = o; return Image.fromarray(np.clip(p, 0, 255).astype(np.uint8), "RGBA")


def tronc(haut, large=None, couleur="#7A4B2A", penche=0):
    """Un tronc noueux et ses racines, sans son feuillage : à poser d'abord, puis un bouquet par-dessus."""
    t = tranche(prendre("pommier"), .27, .60, .73, 1); a = np.asarray(t).copy(); h, s, M = _tsv(a[..., :3].astype(np.float32)); vert = (h > 52) & (h < 175) & (s > .20); rouge = (h > -30) & (h < 13) & (s > .62) & (M > 90)
    H = a.shape[0]; m = ndi.binary_dilation(vert | rouge, iterations=3) & (np.arange(H)[:, None] < H * .72); a[..., 3] = np.where(m, 0, a[..., 3]); lab, n = ndi.label(a[..., 3] > 60)
    if n > 1: t_ = ndi.sum(a[..., 3] > 60, lab, range(1, n + 1)); a[..., 3] = np.where(lab == 1 + int(np.argmax(t_)), a[..., 3], 0)
    t = teinter(Image.fromarray(a, "RGBA"), couleur, .55); t = t.crop(t.getbbox()); t = taille(t, haut / t.height, (large or haut * t.width / t.height) / t.width); return t.rotate(penche, Image.BICUBIC, expand=True) if penche else t


def bouquet(ims, large, haut, n=26, graine=1, tourne=28, k=(.8, 1.15), sombre=.38, creux=0.0):
    """Une couronne d'arbre ou un buisson fait de n'importe quoi (feuilles, lard, bonbons, popcorn) : n pièces serrées dans un ovale, claires en haut à gauche, sombres en bas.
    creux : de 0 (plein) à .6 (en anneau)."""
    r = random.Random(graine); ims = ims if isinstance(ims, (list, tuple)) else [ims]; s = Scene(int(large * 1.9), int(haut * 1.9)); s.oy = int(haut * 1.45); pts = []; or_ = math.pi * (3 - math.sqrt(5))
    for i in range(n): q = math.sqrt(creux ** 2 + (1 - creux ** 2) * (i + .5) / n); t = i * or_ + r.uniform(-.25, .25); pts.append((q * math.cos(t), q * math.sin(t)))
    # Du fond (le bord du haut) vers nous (le centre, puis le bas)
    for u, v in sorted(pts, key=lambda p: (-(p[1] - (1 - p[0] ** 2 - p[1] ** 2) * .9))):
        im = taille(r.choice(ims), r.uniform(*k)); im = im.transpose(Image.FLIP_LEFT_RIGHT) if r.random() < .4 else im; im = im.rotate(r.uniform(-tourne, tourne) - u * tourne * .8, Image.BICUBIC, expand=True); l = 1.06 - sombre * (.5 - .42 * v + .16 * u)
        s.pose(regler(im, l), u * large * .42, haut * .5 + v * haut * .42, .34, "centre")
    return s.rendu()


def fil(s, points, couleur="#C9A06A", epais=9, mou=0.0):
    """Une corde, un câble ou un ruban posé sur la scene s, qui passe par les points [(x, y)…]. mou : combien il pend entre deux points (en pixels)."""
    P = []
    for (x0, y0), (x1, y1) in zip(points, points[1:]):
        for i in range(24): t = i / 24; P.append((x0 + (x1 - x0) * t, y0 + (y1 - y0) * t - mou * 4 * t * (1 - t)))
    P.append(points[-1])
    if not mou and len(points) > 2: Q = np.array(P); n = 9; Q = np.stack([np.convolve(np.pad(Q[:, i], n, "edge"), np.ones(2 * n + 1) / (2 * n + 1), "valid") for i in (0, 1)], 1); P = [tuple(q) for q in Q]
    K = 2; m = Image.new("L", (s.im.width * K, s.im.height * K)); ImageDraw.Draw(m).line([((s.ox + x) * K, (s.oy - y) * K) for x, y in P], fill=255, width=round(epais * K), joint="curve"); m = m.resize(s.im.size, Image.LANCZOS); a = np.asarray(m) > 100
    if not a.any(): return s
    y, x = np.mgrid[0:a.shape[0], 0:a.shape[1]]; l = _relief(a, epais * .55) * (.93 + .12 * np.sin((x + y * 1.7) / max(2.2, epais * .28))); im = Image.fromarray(np.dstack([_rampe(rvb(couleur), np.clip(l, 0, 2)), np.asarray(m)]).clip(0, 255).astype(np.uint8), "RGBA"); b = im.getbbox(); im = contourner(im.crop(b), 2)
    return s.pose(im, (b[0] + b[2]) / 2 - s.ox, s.oy - (b[1] + b[3]) / 2, .3, "centre")


def lueur(d, couleur, force=.8):
    """Un halo rond (lampe, braise). À poser avec ombre=0."""
    y, x = np.mgrid[0:d, 0:d] / (d / 2) - 1; r = np.sqrt(x * x + y * y); a = np.clip(1 - r, 0, 1) ** 2 * force * 255; return Image.fromarray(np.dstack([np.ones((d, d, 3)) * rvb(couleur), a]).clip(0, 255).astype(np.uint8), "RGBA")


# ---------------------------------------------------------------------------------------------------------------------
# Assembler
# ---------------------------------------------------------------------------------------------------------------------
class Scene:
    """Une toile dont le point (0, 0) est le milieu du pied. y monte. On pose de l'arrière vers l'avant."""
    def __init__(self, large=900, haut=1100): self.im = Image.new("RGBA", (large, haut)); self.ox, self.oy = large // 2, haut - 60

    def pose(self, im, x=0, y=0, ombre=.38, ancre="bas"):
        """Pose l'image, pied (ou centre) en (x, y). ombre : celle qu'elle fait sur ce qui est déjà posé."""
        X, Y = round(self.ox + x - im.width / 2), round(self.oy - y - (im.height if ancre == "bas" else im.height / 2))
        if ombre:
            s = Image.new("L", self.im.size); s.paste(im.getchannel("A"), (X + round(im.width * .03), Y + max(3, round(im.height * .035)))); s = s.filter(ImageFilter.GaussianBlur(max(3, im.height * .03)))
            a = np.asarray(self.im).astype(np.float32).copy(); w = (np.asarray(s).astype(np.float32) / 255 * ombre)[..., None]; a[..., :3] *= 1 - w; self.im = Image.fromarray(a.clip(0, 255).astype(np.uint8), "RGBA")
        t = Image.new("RGBA", self.im.size); t.paste(im, (X, Y)); self.im.alpha_composite(t); return self

    def semer(self, ims, n, x0, x1, y0, y1, graine=1, k=(.8, 1.15), ombre=.3, tourne=0):
        """n copies au hasard (toujours le même) dans un rectangle, les plus basses devant."""
        r = random.Random(graine); ims = ims if isinstance(ims, (list, tuple)) else [ims]
        for x, y in sorted(((r.uniform(x0, x1), r.uniform(y0, y1)) for _ in range(n)), key=lambda p: -p[1]):
            im = taille(r.choice(ims), r.uniform(*k)); im = im.transpose(Image.FLIP_LEFT_RIGHT) if r.random() < .5 else im
            self.pose(im.rotate(r.uniform(-tourne, tourne), Image.BICUBIC, expand=True) if tourne else im, x, y, ombre)
        return self

    def pied(self, genre="herbe", large=None, graine=1, couleur=None):
        """Cache le pied sous des touffes, des cailloux ou une butte : 'herbe', 'cailloux', 'terre', 'neige', 'sable'."""
        b = self.im.getbbox(); L = large or (b[2] - b[0]) * .8
        if genre in ("terre", "neige", "sable"):
            c = couleur or {"terre": "#7A5534", "neige": "#EEF4FA", "sable": "#D9B777"}[genre]; self.pose(prendre("i:farine-tas", large=L * 1.05, c1=c), 0, -L * .06, .25); return self
        im = teinter(prendre("touffe-herbe" if genre == "herbe" else "cailloux-fougere", large=L * .42), couleur, .7) if couleur else prendre("touffe-herbe" if genre == "herbe" else "cailloux-fougere", large=L * .42)
        for i, x in enumerate((-.36, .36, -.02)): self.pose(taille(im, (.8, .74, .62)[(i + graine) % 3]), x * L, -im.height * .12 - (4 if i == 2 else 0), .2)
        return self

    def rendu(self):
        """L'image rognée, qui sait où est son pied : le milieu et la largeur de ce qui touche le sol, à la ligne y = 0."""
        x0, y0, x1, y1 = self.im.getbbox(); o = self.im.crop((x0, y0, x1, y1)); L, h = x1 - x0, y1 - y0; bande = np.asarray(self.im)[max(0, round(self.oy - h * .09)):self.oy + 1, :, 3] > 110; xs = np.where(bande.any(0))[0]
        demi = max(self.ox - xs.min(), xs.max() - self.ox) if len(xs) else L * .3; o.info["pied"] = f"{(self.ox - x0) / L:.4f} {min(1, 2 * demi / L):.4f}"; return o


def empiler(ims, x=0, y=0, pas=.62, penche=0, scene=None):
    """Une pile, du bas vers le haut ; pas : la part de chaque étage qui reste visible sous le suivant."""
    s = scene or Scene()
    for i, im in enumerate(ims): s.pose(im, x + penche * i * (1 if i % 2 else -1), y); y += im.height * pas
    return s


# ---------------------------------------------------------------------------------------------------------------------
# Programme
# ---------------------------------------------------------------------------------------------------------------------
def hauteurs(zone):
    d = json.load(open(os.path.join(RACINE, "docs", "casting", zone + ".json"), encoding="utf-8")); hauts = {}
    for f in glob.glob(os.path.join(ART, "listes", "*.json")):
        L = json.load(open(f, encoding="utf-8"))
        for pl in (L if isinstance(L, list) else L.get("planches", [L])):
            for c in pl.get("cases", []):
                if c.get("haut"): hauts.setdefault(c["nom"], c["haut"])
    r = {x["id"]: hauts.get(x["id"]) or round(x.get("hauteur", 1) * CASE) for x in d.get("decors", [])}; r.update({x["id"]: min(hauts.get(x["id"]) or 154, 176) for x in d.get("recoltes", [])})
    import plan_atlas
    return d, r, lambda n: r.get(n.split("~")[0].removesuffix("--sec")) or (260 if n.startswith(f"secret-{zone}-") else plan_atlas.haut_commun(n.split("~")[0].split("--")[1]) if n.startswith(zone + "--") else None)


def _police(t): return ImageFont.truetype(glob.glob("/usr/share/fonts/**/DejaVuSans.ttf", recursive=True)[0], t)


def principale():
    if "--reserve" in sys.argv:
        vers = sys.argv[sys.argv.index("--reserve") + 1]; os.makedirs(vers, exist_ok=True); icones_hd(); F = _police(12)
        for dossier in ("decors", "icones-hd", "habits", "effets"):
            l = sorted(glob.glob(os.path.join(IMAGES, dossier, "*.png"))); l = [f for f in l if not os.path.basename(f).startswith(("ui-", "menu-", "el-"))]; col, cote = 12, 150; lig = -(-len(l) // col); o = Image.new("RGB", (col * cote, lig * (cote + 15)), (110, 130, 100)); d = ImageDraw.Draw(o)
            for k, f in enumerate(l):
                im = Image.open(f).convert("RGBA"); im.thumbnail((cote - 6, cote - 6)); x, y = k % col * cote, k // col * (cote + 15); o.paste(im, (x + (cote - im.width) // 2, y + cote - im.height - 2), im); d.text((x + 3, y + cote), os.path.basename(f)[:-4][:21], font=F, fill="white")
            o.save(os.path.join(vers, dossier + ".png"))
        return
    args = [a for a in sys.argv[1:] if not a.startswith("--")]; sortie = sys.argv[sys.argv.index("--vue") + 1] if "--vue" in sys.argv else None; args = [a for a in args if a != sortie]; zone, ids = args[0], args[1:]
    spec = importlib.util.spec_from_file_location("composes_" + zone.replace("-", "_"), os.path.join(ICI, "composes", zone + ".py")); m = importlib.util.module_from_spec(spec); sys.modules.setdefault("composer", sys.modules[__name__]); spec.loader.exec_module(m)
    d, H, haut = hauteurs(zone); os.makedirs(os.path.join(IMAGES, "composes"), exist_ok=True); faits = []
    sys.path.insert(0, os.path.join(ICI, "composes")); import _partout; office = _partout.recettes(zone, d, m.RECETTES)   # les étals aux couleurs du pays : d'office, et après ses récoltes
    recettes = {**m.RECETTES, **{n: f for n, f in office.items() if n not in m.RECETTES}}
    for nom, f in recettes.items():
        if ids and not any(nom in (i, f"{zone}-{i}", f"{zone}--{i}") or nom.split("~")[0] in (i, f"{zone}-{i}") for i in ids): continue
        try: h = haut(nom)
        except (KeyError, IndexError): h = None
        if not h: print("INCONNU (ni au casting, ni décor commun) :", nom); continue
        im = f(); im = im.rendu() if isinstance(im, Scene) else im.crop(im.getbbox()); pied = im.info.get("pied"); k = min(1, h * 1.25 / im.height)
        if im.height < h * .8: print(f"{nom} : composé en {im.height} px pour {h} : trop petit, agrandis les pièces")
        im = taille(im, k); plus = PngInfo()
        if pied: plus.add_text("pied", pied)
        im.save(os.path.join(IMAGES, "composes", nom + ".png"), pnginfo=plus)
        if nom not in office or nom in m.RECETTES: faits.append((nom, im, h))
    peints = {os.path.basename(f)[:-4] for f in glob.glob(os.path.join(IMAGES, "decors", "*.png"))}; manque = [n for n in H if n not in peints and n not in m.RECETTES]
    print(len(faits), "composés", "; il manque : " + ", ".join(manque) if manque else "; rien ne manque")
    if sortie and faits:
        # À l'échelle du jeu (0,55 pixel d'écran par pixel d'atlas), sur le sol du pays, avec un artisan pour repère
        F = _police(13); c = tuple(int(v) for v in rvb(d["palette"]["dominante"]) * .55 + rvb(d["palette"]["ombre"]) * .35); hero = Image.open(glob.glob(os.path.join(IMAGES, "heros", "*.png"))[0]).convert("RGBA"); K = .62; hero = taille(hero, 1.3 * CASE * K / hero.height)
        l = [(n.removeprefix(zone + "-"), taille(i, h * K / i.height)) for n, i, h in faits]; lignes, x, larg = [[]], 0, 1240
        for n, i in l:
            w = max(i.width, 120) + 22
            if x + w > larg - hero.width: lignes.append([]); x = 0
            lignes[-1].append((n, i, x)); x += w
        o = Image.new("RGB", (larg, sum(max(max(i.height for _, i, _ in q), hero.height) + 34 for q in lignes)), c); dd = ImageDraw.Draw(o); y = 0
        for q in lignes:
            b = max(max(i.height for _, i, _ in q), hero.height) + 12; o.paste(hero, (4, y + b - hero.height), hero)
            for n, i, x in q: X = x + hero.width + 14; o.paste(i, (X, y + b - i.height), i); dd.text((X, y + b + 3), n, font=F, fill="white")
            y += b + 22
        o.save(sortie); print(sortie, o.size)


if __name__ == "__main__": principale()
