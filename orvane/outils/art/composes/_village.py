"""Le village tant que l'Enseigne le tient : l'étal du pays derrière ses planches, et le panneau qui vante le boss.

Montés d'office pour chaque pays qui a un boss (_partout.py) ; src/monde/village.ts les pose, et les retire quand le pays est libéré.
"""
import math, random

import numpy as np
from PIL import Image, ImageChops, ImageDraw, ImageFilter, ImageFont

from composer import RACINE, _source, contourner, prendre, regler, taille, teinter, Scene

UI = RACINE + "/public/ressources/ui/"
GRAS = "/usr/share/fonts/truetype/crosextra/Carlito-Bold.ttf"
ROUGE, JAUNE = "#C8321F", "#F3C53A"


def plaquer(toile, im, quad):
    """Pose l'image à plat sur un panneau vu de biais : quad = coins (haut-gauche, haut-droit, bas-droit, bas-gauche)."""
    (L, H), A, B = im.size, [], []
    for (x, y), (u, v) in zip(quad, ((0, 0), (L, 0), (L, H), (0, H))): A += [[x, y, 1, 0, 0, 0, -u * x, -u * y], [0, 0, 0, x, y, 1, -v * x, -v * y]]; B += [u, v]
    c = np.linalg.solve(np.array(A, float), np.array(B, float)); K = 2; g = Image.new("RGBA", (toile.width * K, toile.height * K))
    # Deux fois plus fin, puis réduit : des bords nets
    c2 = [c[0] / K, c[1] / K, c[2], c[3] / K, c[4] / K, c[5], c[6] / K, c[7] / K]
    g = im.transform(g.size, Image.PERSPECTIVE, c2, Image.BICUBIC).resize(toile.size, Image.LANCZOS); toile.alpha_composite(g); return toile


def _matiere(nom, L, H, x=0, y=0):
    t = Image.open(UI + nom + ".webp").convert("RGBA"); o = Image.new("RGBA", (L, H))
    for j in range(-(y % t.height), H, t.height):
        for i in range(-(x % t.width), L, t.width): o.paste(t, (i, j))
    return o


def _peindre(im, couleur, force=1.0):
    """La matière (grise) prend une couleur."""
    a = np.asarray(im).astype(np.float32); g = a[..., :3].mean(-1, keepdims=True); g = g / max(1, g.mean()); c = np.array([int(couleur[i:i + 2], 16) for i in (1, 3, 5)], np.float32); a[..., :3] = a[..., :3] * (1 - force) + (c * (.35 + .65 * g)) * force; return Image.fromarray(a.clip(0, 255).astype(np.uint8), "RGBA")


def _eclat(d, couleur, texte):
    """L'étoile des promotions."""
    K = 4; o = Image.new("RGBA", (d * K, d * K)); r = d * K / 2; p = [(r + r * (.98 if i % 2 else .80) * math.cos(i * math.pi / 14), r + r * (.98 if i % 2 else .80) * math.sin(i * math.pi / 14)) for i in range(28)]
    dd = ImageDraw.Draw(o); dd.polygon(p, fill=couleur, outline="#5A160C", width=K * 2); f = ImageFont.truetype(GRAS, round(d * K * .40)); dd.text((r, r), texte, font=f, fill="#FFF7E4", anchor="mm"); return o.resize((d, d), Image.LANCZOS).rotate(12, Image.BICUBIC)


def affiche(boss, graine=1, L=220, H=296):
    """La réclame : le boss en vedette, un bandeau, une étoile de promotion ; papier froissé et cloué."""
    r = random.Random(graine); o = _peindre(_matiere("kraft", L, H, r.randrange(300), r.randrange(300)), JAUNE, .86); d = ImageDraw.Draw(o)
    # Des rayons derrière la vedette
    ray = Image.new("RGBA", (L, H)); dr = ImageDraw.Draw(ray); cx, cy = L * .5, H * .56
    for i in range(0, 24, 2): a, b = i * math.pi / 12, (i + 1) * math.pi / 12; dr.polygon([(cx, cy), (cx + 400 * math.cos(a), cy + 400 * math.sin(a)), (cx + 400 * math.cos(b), cy + 400 * math.sin(b))], fill=(255, 244, 205, 150))
    o.alpha_composite(ray); d = ImageDraw.Draw(o)
    d.rectangle((0, 0, L, H * .19), fill=ROUGE); f = ImageFont.truetype(GRAS, round(H * .165)); d.text((L / 2, H * .10), "PROMO", font=f, fill="#FFF7E4", anchor="mm")
    b = _source("b:" + boss) if _existe(boss) else _source("m:" + boss); b = taille(b, min(L * .92 / b.width, H * .66 / b.height)); b = regler(b, 1.02, 1.06, 1.1); o.alpha_composite(b, (round(L / 2 - b.width / 2), round(H * .93 - b.height)))
    e = _eclat(round(L * .44), ROUGE, "-50%"); o.alpha_composite(e, (round(L * .53), round(H * .71)))
    # Le papier : plis, bords salis, un coin déchiré
    a = np.asarray(o).astype(np.float32).copy(); y, x = np.mgrid[0:H, 0:L]; bord = np.minimum.reduce([x, y, L - 1 - x, H - 1 - y]) / 26; ombre = np.clip(.80 + .20 * bord, 0, 1)
    for k in (.34, .67): t = np.exp(-((y - H * k - 4 * np.sin(x / 31)) / 3.2) ** 2); ombre *= 1 - .16 * t; ombre += .10 * np.exp(-((y - H * k - 5) / 4) ** 2)
    ombre *= 1 - .12 * np.exp(-((x - L * .5) / 2.6) ** 2); a[..., :3] *= ombre[..., None]; o = Image.fromarray(a.clip(0, 255).astype(np.uint8), "RGBA")
    m = Image.new("L", (L, H), 255); dm = ImageDraw.Draw(m); dm.polygon([(L, 0), (L - 30, 0), (L - 22, 12), (L - 26, 20), (L - 9, 25), (L, 40)], fill=0); dm.polygon([(0, H), (16, H), (9, H - 9), (0, H - 20)], fill=0); o.putalpha(m); o = contourner(o, 2, "#3A2413", .8); d = ImageDraw.Draw(o)
    for x, y in ((12, 12), (L - 34, 12), (12, H - 26), (L - 12, H - 12)): d.ellipse((x - 4, y - 4, x + 5, y + 5), fill="#4C4A4B", outline="#1E1512"); d.ellipse((x - 2, y - 3, x + 1, y), fill="#B9B7B2")
    return o


def _existe(boss):
    import os
    from composer import IMAGES
    return os.path.exists(os.path.join(IMAGES, "boss", boss + ".png"))


def _planche(L, H, graine, debout=True):
    """Une planche usée, son fil dans la longueur, cernée d'encre."""
    r = random.Random(graine); long, large = (H, L) if debout else (L, H); t = Image.open(UI + "bois.webp").convert("RGBA")
    k = max(1, large / t.height, long / t.width); t = taille(t, k); x, y = r.randrange(max(1, t.width - long + 1)), r.randrange(max(1, t.height - large + 1)); im = t.crop((x, y, x + long, y + large)); im = im.rotate(90, expand=True) if debout else im
    im = regler(teinter(im, "#8A6A48", .45), r.uniform(.80, 1.02), 1.12, .92); a = np.asarray(im).astype(np.float32).copy(); h, l = a.shape[:2]; yy, xx = np.mgrid[0:h, 0:l]; b = np.minimum.reduce([xx, yy, l - 1 - xx, h - 1 - yy]) / 5; a[..., :3] *= np.clip(.62 + .38 * b, 0, 1)[..., None]; im = Image.fromarray(a.clip(0, 255).astype(np.uint8), "RGBA")
    d = ImageDraw.Draw(im); d.rectangle((0, 0, l - 1, h - 1), outline="#24150B", width=2); return im


def _ombrer(im, ombre, force):
    a = np.asarray(im).astype(np.float32).copy(); a[..., :3] *= 1 - force * (np.asarray(ombre).astype(np.float32) / 255)[..., None]; return Image.fromarray(a.clip(0, 255).astype(np.uint8), "RGBA")


def _cloison(L, H, n, graine, traverses=((.16, .11), (.74, .11))):
    """Des planches côte à côte, pas tout à fait alignées, et deux traverses clouées dessus."""
    r = random.Random(graine); o = Image.new("RGBA", (L, H)); w = L / n
    for i in range(n): h = H - r.randrange(0, 9); o.alpha_composite(_planche(round(w) + 2, h, graine * 31 + i), (min(L - round(w) - 2, round(i * w)), H - h))
    for k, (y, e) in enumerate(traverses):
        t = _planche(L, round(H * e), graine * 57 + k, False); s = Image.new("L", o.size); s.paste(t.getchannel("A"), (0, round(H * y) + 5)); o = _ombrer(o, s.filter(ImageFilter.GaussianBlur(3)), .45); o.alpha_composite(t, (0, round(H * y))); d = ImageDraw.Draw(o)
        for i in range(n): x, yy = round((i + .5) * w), round(H * (y + e / 2)); d.ellipse((x - 3, yy - 3, x + 3, yy + 3), fill="#3B3633", outline="#1A120E"); d.ellipse((x - 2, yy - 2, x, yy), fill="#A8A29A")
    return o


# Sur l'image de l'étal (469 x 520) : la façade et le petit côté, du toit au comptoir ; puis la toile, qui passe devant.
FACE, COTE = ((176, 196), (463, 112), (463, 322), (176, 434)), ((104, 176), (176, 196), (176, 434), (104, 392))
TOILE = [(76, 97), (92, 88), (365, 0), (469, 96), (469, 112), (172, 212), (150, 176), (104, 122)]
FESTONS = ((172, 216, 242), (216, 260, 228), (260, 303, 214), (303, 345, 199), (345, 388, 182), (388, 428, 167), (428, 468, 152))


def _toile(taille_):
    """Ce que la toile couvre : le toit, et ses sept festons arrondis."""
    K = 3; m = Image.new("L", (taille_[0] * K, taille_[1] * K)); d = ImageDraw.Draw(m); d.polygon([(x * K, y * K) for x, y in TOILE], fill=255)
    for x0, x1, bas in FESTONS: r = (x1 - x0) / 2; d.rectangle((x0 * K, (bas - r - 26) * K, x1 * K, (bas - r) * K), fill=255); d.ellipse((x0 * K, (bas - 2 * r) * K, x1 * K, bas * K), fill=255)
    return m.resize(taille_, Image.LANCZOS)


def etal_ferme(etal_nu, boss, graine=1):
    """L'étal, planches clouées du toit au comptoir, la réclame de l'Enseigne par-dessus. etal_nu : l'étal commun, sa toile déjà aux couleurs du pays."""
    im = etal_nu.resize((469, 520), Image.LANCZOS); o = im.copy(); plaquer(o, regler(_cloison(150, 420, 3, graine + 5), .70, 1.05), COTE); mur = _cloison(580, 420, 9, graine); a = taille(affiche(boss, graine), 1.12).rotate(-4 if graine % 2 else 3, Image.BICUBIC, expand=True)
    s = Image.new("L", mur.size); X, Y = round(290 - a.width / 2 + (24 if graine % 2 else -30)), 64; s.paste(a.getchannel("A"), (X + 7, Y + 9)); mur = _ombrer(mur, s.filter(ImageFilter.GaussianBlur(5)), .5); mur.alpha_composite(a, (X, Y)); plaquer(o, mur, FACE)
    # La toile passe devant, et fait de l'ombre sur les planches
    m = _toile(im.size); s = Image.new("L", im.size); s.paste(m, (4, 20)); o = _ombrer(o, s.filter(ImageFilter.GaussianBlur(9)), .55); t = im.copy(); t.putalpha(ImageChops.multiply(im.getchannel("A"), m)); o.alpha_composite(t); return regler(o, .95, 1, .86)


def panneau(boss, graine=2):
    """Deux poteaux, des planches et la grande réclame : le panneau planté devant les maisons."""
    s = Scene(700, 760); L, H = 330, 372; pan = _cloison(L, H, 6, graine, ((.03, .09), (.88, .09))); a = affiche(boss, graine, 250, 336); pan.alpha_composite(a, (40, 18)); toile = Image.new("RGBA", (460, 640))
    p = _planche(34, 560, graine * 7), _planche(34, 560, graine * 7 + 1)
    toile.alpha_composite(p[0], (62, 74)); toile.alpha_composite(p[1], (350, 6)); pente = 68
    plaquer(toile, pan, ((40, 40 + pente), (420, 40), (420, 40 + H), (40, 40 + pente + H))); toile = contourner(toile, 2, "#24150B", .9); s.pose(toile, 0, 0, 0); return s.rendu()


def fanion(genre, graine=1):
    """Un fanion de toile, écru : le jeu lui donne les couleurs du pays. Uni, rayé ou à carreaux."""
    K = 3; L, H = 66, 84; o = _peindre(_matiere("lin", L * K, H * K, 40 * graine, 30 * graine), "#FFFDF6", .8); y, x = np.mgrid[0:H * K, 0:L * K] / K; a = np.asarray(o).astype(np.float32).copy()
    if genre == "raye": a[..., :3] *= np.where((x - 1) // 13 % 2 == 0, 1, .66)[..., None]
    if genre == "vichy": a[..., :3] *= (1 - .24 * ((x // 11) % 2) - .24 * ((y // 11) % 2))[..., None]
    # Le vent creuse la toile ; l'ourlet du haut tient la corde
    a[..., :3] *= (.90 + .13 * np.sin(x / 9 + y / 26))[..., None]; a[..., :3] *= np.where(y < 9, .86, 1)[..., None]; a[..., :3] *= (1.04 - .20 * (y / H))[..., None]
    m = Image.new("L", (L * K, H * K)); ImageDraw.Draw(m).polygon([(3 * K, 2 * K), ((L - 3) * K, 2 * K), ((L - 6) * K, 12 * K), (L / 2 * K + 6, (H - 3) * K), (L / 2 * K - 6, (H - 3) * K), (6 * K, 12 * K)], fill=255)
    o = Image.fromarray(a.clip(0, 255).astype(np.uint8), "RGBA"); o.putalpha(m); o = o.resize((L, H), Image.LANCZOS); return contourner(o, 2, "#3A2A1E", .85)


def corde(L=96, H=11):
    """Un bout de corde, qui se répète bout à bout."""
    y, x = np.mgrid[0:H, 0:L].astype(np.float32); k = np.abs(y - (H - 1) / 2) / (H / 2); l = (1 - k ** 2) * (.72 + .28 * np.sin((x + y * 1.5) * 2 * np.pi / 12)); c = np.array([0xCF, 0xAE, 0x7C], np.float32); a = np.dstack([c * (.35 + .75 * l[..., None]), np.where(k < .86, 255, 120 * (k < 1))]); return Image.fromarray(a.clip(0, 255).astype(np.uint8), "RGBA")


def recettes(zone, boss, nus):
    """Un étal fermé par couleur de toile du pays, et le panneau. nus : les étals communs, déjà teints."""
    r = {f"{zone}--etal-ferme" + (f"~{i + 1}" if i else ""): (lambda i=i, f=f: etal_ferme(f(), boss, i + 1)) for i, f in enumerate(nus)}; r[f"{zone}--affiche"] = lambda: panneau(boss); return r


if __name__ == "__main__":
    # Les pièces de la guirlande, communes à tous les pays
    import os
    from composer import IMAGES
    for n, im in (("fanion", fanion("uni")), ("fanion~2", fanion("raye", 2)), ("fanion~3", fanion("vichy", 3)), ("corde", corde())): im.save(os.path.join(IMAGES, "decors", n + ".png")); print(n, im.size)
