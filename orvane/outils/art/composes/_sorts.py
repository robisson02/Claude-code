"""Les icônes de sorts repeintes par composition, quand l'image d'origine se lisait mal.

    python3 outils/art/composes/_sorts.py [id…] [--vue planche.png]     écrit art/images/sorts/<id>.png
    ensuite : atlas.py sorts-<classe>
"""
import importlib.util, math, os, random, sys

DOSSIER = os.path.dirname(os.path.abspath(__file__)); sys.path.insert(0, os.path.dirname(DOSSIER))
import composer
from composer import *


def _de(zone, *noms):
    """Emprunte les outils d'une autre feuille."""
    s = importlib.util.spec_from_file_location("outils_" + zone.replace("-", "_"), os.path.join(DOSSIER, zone + ".py")); m = importlib.util.module_from_spec(s); s.loader.exec_module(m); return [getattr(m, n) for n in noms]


filer, = _de("_famille", "filer")


def mie(d, graine):
    """Un gros morceau de mie : anguleux, doré d'un côté, plein de trous."""
    r = random.Random(graine); n = 9; K = 4; o = Image.new("L", (d * K, d * K), 0); p = []
    for i in range(n): a = i / n * 2 * math.pi + r.uniform(-.2, .2); k = r.uniform(.34, .49) * d * K; p.append((d * K / 2 + k * math.cos(a), d * K / 2 + k * math.sin(a)))
    ImageDraw.Draw(o).polygon(p, fill=255); m = np.asarray(o.resize((d, d), Image.LANCZOS)) > 110; y, x = np.mgrid[0:d, 0:d]; g = ndi.gaussian_filter(np.random.default_rng(graine).standard_normal((d, d)), d * .05); g = g / g.std()
    e = ndi.distance_transform_edt(m); l = np.clip(.74 + .5 * (1 - (x + y * 1.3) / (d * 2.3)) + .10 * g, .4, 1.4); croute = np.clip(((x + y) / d - 1.12 + g * .10) * 5, 0, 1)[..., None]
    c = (rvb("#FBE3AE") * (1 - croute) + rvb("#B8682A") * croute) * l[..., None]; trous = (g > 1.35)[..., None]; c = np.where(trous, rvb("#C08A48") * l[..., None], c); c = np.where((e < 3)[..., None], c * .72, c)
    return contourner(Image.fromarray(np.dstack([c, m * 255.]).clip(0, 255).astype(np.uint8), "RGBA"), 3, "#4A260E")


def mie_raille():
    """De la mie brûlante, tirée à bout portant : tout part d'en bas à gauche et s'ouvre en éventail."""
    s = Scene(860, 860); s.pose(prendre("fx-impact", large=400, c1="#FFB52E"), -240, 30, 0)
    for a, l, d, g in ((68, 420, 150, 3), (8, 430, 146, 1), (38, 560, 196, 2), (22, 300, 108, 4), (56, 280, 100, 5)):
        t = math.radians(a); x, y = -240 + math.cos(t) * l, 210 + math.sin(t) * l * .94; filer(s, x, y, int(l * .74), int(d * 1.1), a, "#FF7A14", g, 1.5); s.pose(mie(d, g).rotate(a * 2, Image.BICUBIC, expand=True), x, y, .2, "centre")
    return s


def une_baguette(l, c1="#D08434", c2="#F6D49A"):
    """La baguette de devant, sur une image qui en croise deux."""
    im = prendre("i:baguette", large=l, c1=c1, c2=c2); a = np.asarray(im).copy(); h, w = a.shape[:2]; y, x = np.mgrid[0:h, 0:w]; r = w * .125; A, B = np.array([.115 * w, h - .115 * w]), np.array([.885 * w, .115 * w])
    v = B - A; t = np.clip(((x - A[0]) * v[0] + (y - A[1]) * v[1]) / (v @ v), 0, 1); d = np.hypot(x - A[0] - t * v[0], y - A[1] - t * v[1]); a[..., 3] = np.minimum(a[..., 3], np.clip((r - d) * 90, 0, 255)); im = Image.fromarray(a, "RGBA"); return contourner(im.crop(im.getbbox()), 4, "#4A230E")


def baguette_magique():
    """Une vraie baguette, de pain, qui fait des étincelles au bout."""
    s = Scene(860, 860); s.pose(lueur(460, "#FFD968", 1), 190, 560, 0, "centre").pose(prendre("fx-explosion", large=330, c1="#FFE27A"), 205, 575, 0, "centre").pose(une_baguette(610), -50, 330, .3, "centre")
    return s.pose(prendre("fx-etoiles", large=330), 200, 570, 0, "centre")


RECETTES = {"levainqueur-4": mie_raille, "levainqueur-6": baguette_magique}

if __name__ == "__main__":
    args = [a for a in sys.argv[1:] if not a.startswith("--")]; sortie = sys.argv[sys.argv.index("--vue") + 1] if "--vue" in sys.argv else None; ids = [a for a in args if a != sortie]; faits = []
    for nom, f in RECETTES.items():
        if ids and nom not in ids: continue
        im = f().rendu(); im = taille(im, 330 / max(im.size)); im.save(os.path.join(IMAGES, "sorts", nom + ".png")); faits.append(im); print(nom, im.size, flush=True)
    if sortie:
        o = Image.new("RGB", (400 * len(faits), 340), "#8A6A48")
        for k, im in enumerate(faits): o.paste(im, (k * 400, 5), im); p = taille(im, 50 / max(im.size)); o.paste(p, (k * 400 + 340, 280), p)
        o.save(sortie); print(sortie, o.size)
