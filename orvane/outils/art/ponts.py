#!/usr/bin/env python3
"""Les ponts de chaque pays : une matière répétable, faite de choses à manger posées côte à côte.

    ponts.py [nom…] [--vue planche.png]      → public/ressources/sols/<nom>.webp (512 × 512, 3 cases de côté)

Aucune image peinte ici : des volumes calculés (rondins, planches, carreaux), éclairés d'en haut à gauche comme le reste du jeu,
et la matière d'un sol déjà peint quand il y en a un. Les réglages de rendu sont dans src/rendu/sol/matieres.json.
"""
import sys
from pathlib import Path
import numpy as np
from PIL import Image
from scipy import ndimage as ndi

RACINE = Path(__file__).resolve().parents[2]
SOLS = RACINE / "public" / "ressources" / "sols"
N = 1024                                                                  # taille de travail ; on réduit de moitié à la fin
LUMIERE = np.array([-.52, -.42, .74]); LUMIERE /= np.linalg.norm(LUMIERE)
Y, X = np.mgrid[0:N, 0:N].astype(np.float32) / N


def rvb(h):
    return np.array([int(h[i:i + 2], 16) for i in (1, 3, 5)], np.float32) / 255


def grain(graine, *tailles):
    """Bruit qui se répète d'un bord à l'autre ; tailles en points, (hauteur, largeur). Centré sur 0, d'écart 1."""
    a = np.random.default_rng(graine).standard_normal((N, N)).astype(np.float32); o = np.zeros((N, N), np.float32)
    for t in tailles:
        b = ndi.gaussian_filter(a, t, mode="wrap"); o += b / b.std()
    return o / o.std()


def meler(a, b, t):
    t = np.clip(t, 0, 1)[..., None] if np.ndim(t) == 2 else t
    return a * (1 - t) + b * t


def doux(a, b, x):
    t = np.clip((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t)


def eclairer(couleur, h, relief=1., brillant=.25, dur=24, ambiance=.42):
    """Lumière d'en haut à gauche sur un volume : `h` est une hauteur en points de l'image de travail."""
    gy = (np.roll(h, -1, 0) - np.roll(h, 1, 0)) / 2 * relief; gx = (np.roll(h, -1, 1) - np.roll(h, 1, 1)) / 2 * relief
    n = np.stack([-gx, -gy, np.ones_like(h)], -1); n /= np.linalg.norm(n, axis=-1, keepdims=True)
    d = np.clip(n @ LUMIERE, 0, 1); mi = LUMIERE + np.array([0, 0, 1.]); mi /= np.linalg.norm(mi)
    return couleur * (ambiance + (1.28 - ambiance) * d)[..., None] + (np.clip(n @ mi, 0, 1) ** dur * brillant)[..., None]


def lire(nom):
    im = Image.open(SOLS / f"{nom}.webp").convert("RGB").resize((N, N), Image.LANCZOS); return np.asarray(im).astype(np.float32) / 255


def rondins(n, bouts, graine, rayon=.47, bout=.07, creux=.035):
    """`n` rondins debout, chacun coupé une fois (bout à bout, en quinconce). Rend, pour chaque point : son rondin, s (−1 à 1 en travers), t (0 à 1 en long),
    la hauteur (en points) et la part de fente (1 : on voit dessous). `bouts` : longueur de l'arrondi des bouts, en part du rondin."""
    r = np.random.default_rng(graine); k = np.floor(X * n).astype(int) % n; dep = (np.arange(n) * .37 + r.uniform(0, .1, n)) % 1
    t = (Y + dep[k]) % 1; s = (X * n - np.floor(X * n) - .5) * 2; d = np.minimum(t, 1 - t)
    l = rayon * 2 * (1 - (1 - np.sqrt(np.clip(1 - (1 - np.clip(d / bout, 0, 1)) ** 2, 0, 1))) * bouts)       # largeur, qui se resserre aux bouts
    q = s / np.maximum(l, 1e-3); h = np.sqrt(np.clip(1 - q * q, 0, 1)) * N / n / 2 * l
    return k, q, t, h, np.maximum(doux(.93, 1.02, np.abs(q)), 1 - doux(creux * .35, creux, d) if creux else 0)


def finir(a, fente, fond="#1d120c"):
    a = meler(a, np.broadcast_to(rvb(fond), a.shape), fente)
    return Image.fromarray((np.clip(a, 0, 1) * 255 + .5).astype(np.uint8))


# ---------------------------------------------------------------------------------------------------------------------
def rouleaux():
    """Astrelier : des rouleaux à pâtisserie, avec leurs poignées."""
    k, q, t, h, f = rondins(4, 0, 3, bout=.02, creux=0); d = np.minimum(t, 1 - t); poignee = d < .085
    veine = grain(5, (46, 1.6), (90, 4)); clair = np.array([.0, .09, -.07, .04])[k]
    bois = meler(rvb("#c98f52"), rvb("#e9bd80"), .5 + .28 * veine + clair[...])
    manche = meler(rvb("#7f3a22"), rvb("#a9552f"), .5 + .25 * veine)
    s = q * .94; w = .5 + .12 * np.sin(np.pi * np.clip((d - .012) / .073, 0, 1)); p = s / w
    hp = np.sqrt(np.clip(1 - p * p, 0, 1)) * N / 8 * w * doux(.004, .02, d); f = np.where(poignee, np.maximum(doux(.9, 1.02, np.abs(p)), 1 - doux(.004, .012, d)), f)
    farine = doux(.55, 1.5, grain(9, 26, 7) * .8 + grain(10, 2) * .35) * (~poignee)
    c = np.where(poignee[..., None], manche, meler(bois, rvb("#fff6e6"), farine * .5)); col = np.abs(d - .085) < .006
    c = meler(c, rvb("#5d2b19"), (col & ~poignee) * .7)
    return finir(eclairer(c, np.where(poignee, hp, h), .82, .22, 30), f, "#22150e")


def saucissons():
    """Gorges du Lardon : des saucissons secs, farinés et ficelés."""
    k, q, t, h, f = rondins(4, .72, 11, bout=.12, creux=.018)
    peau = grain(12, 5) * .5 + grain(13, 16) * .5; ton = np.array([0, .16, -.12, .07])[k]
    c = meler(rvb("#8a3a2e"), rvb("#bd5e49"), .5 + .3 * peau + ton)
    c = meler(c, rvb("#d99a86"), doux(1.0, 1.9, grain(14, 9)) * .55)                                       # le gras sous la peau
    c = meler(c, rvb("#f2e6d6"), doux(-.25, 1.15, grain(15, 20, 6) + .35 * grain(16, 2)) * .88)                # la fleur blanche
    # la ficelle : des tours, et un brin qui court de l'un à l'autre
    tour = (t * 7 + .05 * q * q) % 1; tours = np.exp(-((tour - .5) * N / 7 / 5.5) ** 2) * (np.minimum(t, 1 - t) > .05); brin = np.exp(-((q - .16 * np.sin(t * 2 * np.pi * 7)) * N / 8 / 5.) ** 2) * (np.minimum(t, 1 - t) > .05)
    corde = np.maximum(tours, brin); torsade = .5 + .5 * np.sin((X + Y) * N / 2.6)
    c = meler(c, meler(rvb("#c9ab7a"), rvb("#f1dfb8"), torsade), corde > .35)
    return finir(eclairer(c, h * .92 + corde * 7 - 4 * np.maximum(np.roll(corde, 7, 0), 0) + peau * 1.1, .85, .16, 18), f, "#241009")


def baguettes(mie="#f3dcae", croute=("#8f4f1f", "#d9963f"), graine=21):
    """Bayou-Baisse, Mont-Saint-Miche : des baguettes, grignées, un peu de farine."""
    k, q, t, h, f = rondins(3, .8, graine, bout=.14, creux=.016)
    c = meler(rvb(croute[0]), rvb(croute[1]), .52 + .2 * grain(graine + 1, 30, 9) + .1 * grain(graine + 2, 3) - .35 * np.abs(q) ** 3)
    # les coups de lame : des amandes en biais, claires, avec une oreille brune qui se relève
    n = 4; u = (t * n + .74 * q) % 1 - .5; am = 1 - (u / .19) ** 2 - (q / .74) ** 4 + .22 * grain(graine + 6, 9, 4); ouvre = doux(0, .5, am); oreille = np.exp(-(am / .22) ** 2) * (u > 0) * (np.abs(q) < .8)
    c = meler(c, meler(rvb(mie), rvb(croute[1]), .32 + .22 * grain(graine + 3, 4, 2)), ouvre * .92); c = meler(c, rvb("#6d3714"), oreille * .75)
    c = meler(c, rvb("#fff4de"), doux(.8, 1.8, grain(graine + 4, 14, 3)) * .5 * (1 - ouvre))
    return finir(eclairer(c, h * .8 - ouvre * 9 + oreille * 9 + grain(graine + 5, 3) * 1.2, .85, .10, 14), f, "#26150a")


def caramel():
    """Îles Flottantes : des plaques de caramel, épaisses et claires, tenues par des fils de sucre."""
    n = 3; k = np.floor(X * n).astype(int) % n; s = (X * n) % 1; dep = np.array([.0, .42, .71])[k]; t = (Y + dep) % 1
    bx = np.minimum(s, 1 - s) / n * N; by = np.minimum(t, 1 - t) * N; b = np.where((bx < 34) & (by < 34), 34 - np.hypot(34 - bx, 34 - by), np.minimum(bx, by)) + 2.2 * grain(31, 40)
    f = 1 - doux(9, 13, b); h = 15 * np.sqrt(np.clip(1 - (1 - np.clip((b - 9) / 26, 0, 1)) ** 2, 0, 1))
    pate = lire("iles-flottantes-caramel"); pate = np.stack([np.roll(pate, (d * 331, d * 197), (0, 1)) for d in range(n)])[k, (Y * N).astype(int), (X * N).astype(int)]
    c = meler(pate, rvb("#ffb63c"), .20 + .16 * grain(32, 70)); c = meler(c, rvb("#7c3408"), (1 - doux(9, 46, b)) * .62)                        # les bords, plus cuits
    r = np.random.default_rng(33); bulles = np.zeros((N, N), np.float32); eclat = bulles.copy()
    for _ in range(150):
        x, y, a = r.uniform(0, N), r.uniform(0, N), r.uniform(3, 10); dx = (X * N - x + N / 2) % N - N / 2; dy = (Y * N - y + N / 2) % N - N / 2; d = np.hypot(dx, dy)
        bulles = np.maximum(bulles, np.exp(-((d - a) / 1.7) ** 2)); eclat = np.maximum(eclat, np.exp(-(np.hypot(dx + a * .4, dy + a * .4) / (a * .38)) ** 2))
    dedans = doux(20, 40, b); c = meler(c, rvb("#ffdf8e"), bulles * .5 * dedans); c = meler(c, rvb("#fff6d8"), eclat * .75 * dedans)
    img = eclairer(c, h + grain(34, 26) * .8, .9, .38, 40)
    img = meler(img, np.broadcast_to(rvb("#331407"), img.shape), f)
    fil = np.zeros((N, N), np.float32)                                                            # les fils de sucre passent d'une plaque à l'autre
    for y0, a, m, p in ((.18, .011, 2, 0), (.205, .013, 3, 1.4), (.23, .010, 2, 2.6), (.68, .012, 2, .7), (.705, .011, 3, 3.1), (.73, .013, 2, 5)):
        fil = np.maximum(fil, np.exp(-((Y - y0 - a * np.sin(2 * np.pi * m * X + p)) * N / 4.2) ** 2))
    ombre = np.roll(fil, (7, 5), (0, 1)); img = img * (1 - .45 * ombre[..., None]); img = meler(img, meler(rvb("#e59a2a"), rvb("#fff0b8"), fil ** 3), fil > .3)
    return Image.fromarray((np.clip(img, 0, 1) * 255 + .5).astype(np.uint8))


def tablettes():
    """Forêt-Noire : des tablettes de chocolat au lait, carré contre carré."""
    n = 4; u, v = (X * n) % 1, (Y * n) % 1; b = np.minimum(np.minimum(u, 1 - u), np.minimum(v, 1 - v)) * N / n
    kx, ky = np.floor(X * n).astype(int) % n, np.floor(Y * n).astype(int) % n; r = np.random.default_rng(41).uniform(-1, 1, (n, n))[ky, kx]
    barre = (np.minimum(X % .5, .5 - X % .5) * N < 5) | (np.minimum((Y + .25 * (np.floor(X * 2) % 2)) % .5, .5 - (Y + .25 * (np.floor(X * 2) % 2)) % .5) * N < 5)   # deux tablettes sur la largeur, en quinconce
    h = np.clip((b - 5) / 30, 0, 1) * 22; creux = np.exp(-(np.maximum(0, np.hypot((u - .5), (v - .5)) - .20) / .02) ** 2)
    c = meler(rvb("#6a371b"), rvb("#9c5c32"), .5 + .16 * r + .10 * grain(42, 60) + .05 * grain(43, 2)); c = meler(c, rvb("#d9b08a"), doux(1.5, 2.4, grain(44, 10, 3)) * .35)
    # au milieu de chaque carré, une cerise en creux
    ce = np.hypot(u - .5, (v - .56)) < .15; tige = (np.abs(u - .5 - .16 * (.42 - v) * 2) < .018) & (v > .2) & (v < .43); motif = ndi.gaussian_filter((ce | tige).astype(np.float32), 3, mode="wrap")
    return finir(eclairer(c, h - motif * 7, .8, .30, 26), np.maximum(1 - doux(1.5, 5, b), barre * .9), "#1c0c06")


def cageots():
    """Marais-Chou : des lattes de cageot, agrafées."""
    n = 5; k = np.floor(X * n).astype(int) % n; s = (X * n) % 1; dep = np.array([.0, .53, .22, .81, .37])[k]; t = (Y + dep) % 1
    bx = np.minimum(s, 1 - s) / n * N + 1.6 * grain(51, (60, 8)); by = np.minimum(t, 1 - t) * N; b = np.minimum(bx, by + 3)
    ton = np.array([0, .16, -.14, .08, -.05])[k]; veine = grain(52, (70, 1.5), (150, 5))
    c = meler(rvb("#b98d56"), rvb("#ecd2a0"), .52 + .22 * veine + ton); c = meler(c, rvb("#8c5e34"), doux(1.6, 2.6, grain(53, (26, 5))) * .7)
    noeud = doux(2.35, 2.9, grain(54, (13, 9))); c = meler(c, rvb("#7a4a26"), noeud * .8)
    agrafe = np.zeros((N, N), np.float32)
    for y0 in (.045, .955):
        agrafe = np.maximum(agrafe, (np.abs(t - y0) * N < 3.2) & (np.abs(s - .5) < .17))
    c = meler(c, rvb("#d6d3cb"), agrafe); h = np.clip((b - 4) / 9, 0, 1) * 9 + veine * .8 + ndi.gaussian_filter(agrafe, 1.5, mode="wrap") * 5
    return finir(eclairer(c, h, .9, .10, 16), 1 - doux(3, 7, b), "#20160c")


def batonnets():
    """Lac-Tose : des bâtonnets d'esquimau, encore un peu tachés."""
    n = 4; k = np.floor(X * n).astype(int) % n; s = (X * n) % 1; dep = np.array([.08, .58, .31, .83])[k]; t = (Y + dep) % 1; m = N / n / 2
    dy = np.maximum(0, m - np.minimum(t, 1 - t) * N); b = m - np.hypot((s - .5) * 2 * m, dy) + 1.4 * grain(61, 30)                     # deux bouts ronds
    veine = grain(62, (80, 1.7), (160, 6)); c = meler(rvb("#c9a26c"), rvb("#f3dfb6"), .55 + .2 * veine + np.array([.05, -.08, .1, -.03])[k])
    parfum = np.stack([rvb(q) for q in ("#e58fa0", "#8fb56a", "#7a4527", "#f0c46a")])[k]; bave = doux(.36, .22, t + .05 * grain(63, (30, 14)) + .02 * np.sin(s * 9)) * (np.minimum(t, 1 - t) >= 0)
    c = meler(c, parfum, bave * .62); h = 13 * np.sqrt(np.clip(1 - (1 - np.clip((b - 7) / 24, 0, 1)) ** 2, 0, 1))
    return finir(eclairer(c, h + veine * .7, .9, .14, 18), 1 - doux(5, 10, b), "#2a2018")


def boudoirs():
    """Abyscuits : des boudoirs, sucrés dessus."""
    k, q, t, h, f = rondins(4, .9, 71, bout=.13, creux=.014)
    c = meler(rvb("#b8752f"), rvb("#f0cf93"), .82 - .62 * np.abs(q) ** 3 + .10 * grain(72, 26) + np.array([0, .06, -.05, .03])[k])
    pores = doux(1.5, 2.5, grain(73, 5)); c = meler(c, rvb("#a7692b"), pores * .4); sucre = doux(1.1, 1.9, grain(74, 2.2)) * doux(.85, .45, np.abs(q)); c = meler(c, rvb("#fffaf0"), sucre * .8)
    return finir(eclairer(c, h * .55 + sucre * 1.6 - pores * 1.6, .85, .03, 10), f, "#1a1009")


PONTS = {
    "astrelier-rouleaux": rouleaux, "gorges-du-lardon-saucissons": saucissons, "bayou-baisse-baguettes": baguettes, "iles-flottantes-plaques": caramel,
    "foret-noire-tablettes": tablettes, "marais-chou-cageots": cageots, "lac-tose-batonnets": batonnets, "abyscuits-boudoirs-ranges": boudoirs,
}

if __name__ == "__main__":
    args = sys.argv[1:]; vue = None
    if "--vue" in args:
        i = args.index("--vue"); vue = args[i + 1]; del args[i:i + 2]
    faits = []
    for nom in args or PONTS:
        im = PONTS[nom]().resize((512, 512), Image.BOX); im.save(SOLS / f"{nom}.webp", quality=88, method=6); faits.append((nom, im)); print(nom, round((SOLS / f"{nom}.webp").stat().st_size / 1024), "Ko")
    if vue:                                                                                 # deux fois deux : on voit si les bords se suivent
        pl = Image.new("RGB", (len(faits) * 520, 512))
        for i, (_, im) in enumerate(faits):
            p = im.resize((256, 256), Image.LANCZOS)
            for a in range(2):
                for b in range(2): pl.paste(p, (i * 520 + a * 256, b * 256))
        pl.save(vue)
