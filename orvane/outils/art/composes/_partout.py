"""Ce que chaque pays reçoit d'office, sans recette à écrire : ses étals, la toile à ses couleurs et ses propres récoltes dans la corbeille."""
import colorsys, os

from PIL import Image, ImageDraw, ImageFilter

import _village
from composer import IMAGES, _source, changer, prendre, rvb, taille, TEINTES, Scene

# Sur l'image de l'étal, telle qu'elle est rangée (part de la largeur et de la hauteur) : la toile, la corbeille du bas, la place des fromages.
TOILE = [(0, .20), (.18, .12), (.78, 0), (1.01, .20), (1.01, .32), (.80, .38), (.42, .50), (.33, .47), (.17, .22), (.05, .36), (0, .36)]
CORBEILLE, FROMAGES = (.215, .795, .485, 1.0), (.42, .765)
TEINTES["toile"] = (-48, 34, .42)


def vive(couleur):
    """La couleur du pays, assez franche pour une toile de marché."""
    r, v, b = (x / 255 for x in rvb(couleur)); h, s, l = colorsys.rgb_to_hsv(r, v, b); return "#%02X%02X%02X" % tuple(round(x * 255) for x in colorsys.hsv_to_rgb(h, max(s, .55), min(max(l, .55), .86)))


def nu(couleur):
    """L'étal commun, sa toile à la couleur du pays."""
    im = _source("d:etal").copy(); L, H = im.size; m = Image.new("L", im.size); ImageDraw.Draw(m).polygon([(x * L, y * H) for x, y in TOILE], fill=255); m = m.filter(ImageFilter.GaussianBlur(2))
    return Image.composite(changer(im, "toile", couleur), changer(im, "rouge", couleur, .85), m)


def etal(couleur, recolte):
    """L'étal du pays, ses fromages remplacés par une corbeille de sa récolte."""
    im = nu(couleur); L, H = im.size
    s = Scene(L + 200, H + 200); s.pose(im, 0, 0, 0)
    x0, y0, x1, y1 = CORBEILLE; b = im.crop((round(x0 * L), round(y0 * H), round(x1 * L), H)); b = b.crop(b.getbbox()); b = taille(b, 1.26, 1.36)
    x, y = (FROMAGES[0] - .5) * L, (1 - FROMAGES[1]) * H - 34
    r = prendre(recolte); r = taille(r, min(168 / r.width, 176 / r.height))
    s.pose(r, x - 2, y + b.height * .62, .3); s.pose(b, x, y, .3); s.pose(taille(r, .62), x - 26, y + b.height * .60, .25); s.pose(taille(r, .56), x + 30, y + b.height * .55, .25)
    o = s.im.crop((s.ox - L // 2, s.oy - H, s.ox - L // 2 + L, s.oy)); return o


def recettes(zone, casting, ecrites):
    """« <zone>--etal » et ses variantes, une par récolte du pays (trois au plus) ; et, dans un pays que tient un boss, ses étals fermés et son panneau (un étal de moins de chaque sorte à Grand-Étal, dont l'atlas est plein)."""
    p = casting["palette"]; r = [x["id"] for x in casting.get("recoltes", []) if x["id"] in ecrites or os.path.exists(os.path.join(IMAGES, "decors", x["id"] + ".png"))]
    c = [vive(p["accent"]), vive(p["dominante"]), vive(p["accent"])]; b = casting.get("boss") or {}; boss = (b[0] if isinstance(b, list) else b).get("id"); plein = zone == "grand-etal"
    o = {f"{zone}--etal" + (f"~{i + 1}" if i else ""): (lambda i=i, n=n: etal(c[i], n)) for i, n in enumerate(r[:3 - plein])}
    return {**o, **(_village.recettes(zone, boss, [lambda k=k: nu(k) for k in c[:2 - plein]]) if boss else {})}
