"""Astrelier : bleu de nuit, crème et laiton, sur un plan de travail enfariné. Un fouet qui pleure, un sac qui ment, un moulin qui parle."""
from composer import *
import composer as C

NUIT, CREME, OR, LAITON, BOIS, NOYER, ACIER, PATE, TOILE = "#2B3A67", "#FFF1D2", "#F5C453", "#D9A03C", "#A8713C", "#7B4A28", "#C4CFDC", "#F1DDB2", "#C59F68"


# --- Outils du pays ---------------------------------------------------------------------------------------------------
def masque(im, pts): m = Image.new("L", im.size); ImageDraw.Draw(m).polygon([(x * im.width, y * im.height) for x, y in pts], fill=255); return m.filter(ImageFilter.GaussianBlur(1))


def tailler(im, pts):
    """Découpe un morceau au polygone (points en parts de l'image)."""
    a = np.asarray(im).copy(); a[..., 3] = (a[..., 3] * (np.asarray(masque(im, pts)) / 255)).astype(np.uint8); o = Image.fromarray(a, "RGBA"); return o.crop(o.getbbox())


def dedans(im, neuf, pts): return Image.composite(neuf, im, masque(im, pts))


def pencher(im, k):
    """Le haut glisse de k fois la hauteur : le sac s'affale, la maison écoute."""
    H = im.height; return im.transform((round(im.width + abs(k) * H), H), Image.AFFINE, (1, k, -k * H if k > 0 else 0, 0, 1, 0), Image.BICUBIC)


def peindre(l, c, a=None): return Image.fromarray(np.dstack([C._rampe(rvb(c), np.clip(l, 0, 2)), np.full(l.shape, 255.) if a is None else a]).clip(0, 255).astype(np.uint8), "RGBA")


def planches(l, h, c, n=4):
    """Un panneau de bois à plat : n planches, leurs veines et leurs joints."""
    y = np.arange(h)[:, None]; v = ndi.gaussian_filter(np.random.default_rng(n + h).standard_normal((h, l)), (1.1, 16)); j = np.abs((y * n / h + .5) % 1 - .5) * h / n; t = np.random.default_rng(n).uniform(-.07, .07, n + 1)[(y * n // h).clip(0, n)]
    return peindre((.96 + t + .11 * v / v.std() * .6) * (1 - .55 * np.exp(-(j / 1.6) ** 2)) + .16 * np.exp(-((j - 4) / 1.6) ** 2), c)


def boite(g, d, dessus, k=.87, p=.50):
    """Une boîte vue de trois quarts : ses deux façades dessinées à plat (g : à gauche, d : à droite) et son dessus."""
    h = g.height; a, b = round(g.width * k), round(d.width * k); L, H = a + b, h + round((a + b) * p); o = Image.new("RGBA", (L, H)); u = lambda im, l: regler(im, l)
    dx = dessus.resize((g.width, d.width)); q = 1 / (2 * k * p); r = 1 / (2 * k); Y = round((a + b) * p)
    o.alpha_composite(u(dx.transform((L, H), Image.AFFINE, (r, q, g.width - a * r - Y * q, r, -q, -a * r + Y * q), Image.BICUBIC), 1.14))
    o.alpha_composite(u(g.transform((a, h + round(a * p)), Image.AFFINE, (1 / k, 0, 0, -p, 1, 0), Image.BICUBIC), 1), (0, round(b * p))); o.alpha_composite(u(d.transform((b, h + round(b * p)), Image.AFFINE, (1 / k, 0, 0, p, 1, -round(b * p)), Image.BICUBIC), .66), (a, round(a * p)))
    return contourner(o, 2)


def tube(long, gros, c, brillant=.9):
    """Un tuyau de laiton couché, ses deux bouts arrondis."""
    v = np.linspace(-1, 1, gros)[:, None]; l = 1.2 - .95 * (v + .32) ** 2 + brillant * np.exp(-((v + .42) / .15) ** 2) + .25 * np.exp(-((v - .88) / .10) ** 2); x = np.arange(long)[None, :]; e = gros * .17 * np.sqrt(np.clip(1 - v * v, 0, 1)); a = 255 * np.clip(np.minimum(x - gros * .17 + e, long - gros * .17 + e - x), 0, 1)
    return contourner(peindre(np.broadcast_to(l, (gros, long)) * C._grain(gros, long, 3, .05), c, a), 2)


def filet(s, pts, c, e0=8, e1=None, larme=0, ombre=.3):
    """Un fil lisse (acier, crème, laiton) qui passe par les points : épais de e0 à e1, une larme au bout."""
    p = np.array([pts[0], *pts, pts[-1]], float); q = [.5 * (2 * b + (c_ - a) * u + (2 * a - 5 * b + 4 * c_ - d) * u * u + (3 * b - a - 3 * c_ + d) * u ** 3) for a, b, c_, d in zip(p, p[1:], p[2:], p[3:]) for u in np.linspace(0, 1, 60, endpoint=False)] + [p[-1]]
    q = np.array(q); e = np.linspace(e0, e1 or e0, len(q)); m = 8 + max(e.max(), larme * 1.4); (x0, y0), (x1, y1) = q.min(0) - m, q.max(0) + m; g = Image.new("L", (int(x1 - x0) * 2, int(y1 - y0) * 2)); d = ImageDraw.Draw(g)
    for (x, y), k in zip(q, e): X, Y = (x - x0) * 2, (y1 - y) * 2; d.ellipse((X - k, Y - k, X + k, Y + k), fill=255)
    if larme: d.ellipse((X - larme, Y - larme, X + larme, Y + larme * 1.7), fill=255)
    g = np.asarray(g.resize((g.width // 2, g.height // 2), Image.LANCZOS)); return s.pose(contourner(peindre(C._relief(g > 100, max(e.max(), larme) * .55), c, g.astype(np.float32)), 2), (x0 + x1) / 2, (y0 + y1) / 2, ombre, "centre")


# --- Le fouet pleureur ------------------------------------------------------------------------------------------------
def souche(s, haut=190):
    """Le manche : un tronc noueux, cerclé de laiton."""
    s.pose(tronc(haut, 176, BOIS), 0, 0); return s.pose(tube(92, 40, LAITON), 2, haut - 30, .35)


def branche(s, pts, k=3, acier=8, pate=16):
    """Un fil d'acier qui retombe, et la pâte qui en pleure à partir du k-ième point."""
    filet(s, pts, ACIER, acier); return filet(s, pts[k:], CREME, pate * .45, pate, pate * .92)


def fouet_pleureur():
    """Un fouet planté comme un saule : ses fils d'acier montent, retombent, et la pâte pleure au bout."""
    s = Scene(); f = prendre("o:fouet", haut=590, c1=BOIS, c2=LAITON)
    for k in (-3.6, 3.6, -2.2, 2.2, -1, 1): branche(s, [(k * 5, 176), (k * 22, 330), (k * 38, 430 - abs(k) * 12), (k * 52, 372 - abs(k) * 10), (k * 60, 260), (k * 62, 176 - 10 * abs(k))], 2, 8, 17)
    s.pose(napper(tranche(f, y1=.625), CREME, .10, .9, 6), 0, 168, .35); souche(s)
    for k in (-4.4, 4.4, -3, 3, -1.7, 1.7): branche(s, [(k * 6, 186), (k * 17, 282), (k * 32, 352 - abs(k) * 10), (k * 44, 292 - abs(k) * 8), (k * 49, 200 - abs(k) * 6), (k * 50, 100 + 9 * abs(k))], 2, 9, 19)
    return s


def fouet_au_vent():
    """Le même un jour de courant d'air : tout le feuillage part du même côté."""
    s = Scene(1000, 1000)
    for i, (l, h) in enumerate(((300, 480), (352, 432), (250, 440), (330, 366), (214, 380), (270, 300))): branche(s, [(4 + i * 3, 214), (-34 + i * 7, h * .74), (30 + i * 5, h), (l * .55, h - 6), (l * .84, h - 70), (l * .97, h - 176 - 10 * i)], 3, 9, 20)
    souche(s, 230); branche(s, [(-10, 214), (-78, 300), (-100, 390), (-62, 456), (20, 482), (110, 462), (176, 396)], 3, 9, 20); return branche(s, [(12, 214), (30, 268), (90, 280), (136, 226), (150, 140)], 2, 9, 18)


def fouet_a_boules():
    """Un fouet à boules : une fontaine de tiges, chacune sa bille d'acier et sa larme de crème."""
    s = Scene()
    for n, (a, d) in enumerate(((90, 345), (118, 335), (62, 335), (140, 292), (40, 292), (160, 240), (20, 240), (106, 246), (74, 246), (172, 158), (8, 158))):
        c, z = math.cos(math.radians(a)), math.sin(math.radians(a)); x, y = c * d, 184 + z * d * .84; filet(s, [(c * 12, 186), (c * d * .30, 196 + z * d * .56), (c * d * .74, 208 + z * d * .92), (x, y)], ACIER, 9)
        s.pose(napper(boule(66, ACIER, 1), CREME, .30, .8, n + 2), x, y, .3, "centre"); filet(s, [(x + 4, y - 20), (x + 5, y - 46), (x + 4, y - 72 - (n * 23) % 40)], CREME, 9, 15, 15)
    return souche(s, 200)


# --- Le rouleau compresseur -------------------------------------------------------------------------------------------
def rouleau(long, angle, pate=True):
    r = prendre("o:rouleau", haut=long, c1="#B07338", c2="#8A5526"); r = teinter(r, "#CDA062", .35)
    if pate: b = taille(prendre("i:pate-crue", c1=PATE), .9, .1); s = Scene(500, 700); s.pose(r, 0, 0); s.pose(taille(rogner(tube(110, round(r.width * 1.16), PATE, .3).rotate(90, expand=True), "rectangle"), 1), 0, long * .52, .3); r = s.rendu()
    r = r.rotate(angle, Image.BICUBIC, expand=True); return r.crop(r.getbbox())


def rouleaux_en_pile():
    """Trois rouleaux empilés comme des bûches : on a rangé le chantier."""
    s = Scene(); s.pose(rouleau(420, -56), -66, 40).pose(rouleau(420, -56, False), 62, 0).pose(rouleau(400, -56), 4, 104, .5); return s


def etoile(d, c, ombre=False):
    """Une étoile à cinq branches, en relief ou en creux."""
    g = Image.new("L", (d * 2, d * 2)); ImageDraw.Draw(g).polygon([(d + d * .96 * (1 if k % 2 == 0 else .46) * math.sin(k * math.pi / 5), d - d * .96 * (1 if k % 2 == 0 else .46) * math.cos(k * math.pi / 5)) for k in range(10)], fill=255)
    g = np.asarray(g.resize((d, d), Image.LANCZOS)); return peindre(C._relief(g > 100, d * .14) * (.5 if ombre else 1), c, g.astype(np.float32)) if ombre else contourner(peindre(C._relief(g > 100, d * .14), c, g.astype(np.float32)), 2)


def rouleau_debout():
    """Debout au milieu de sa pâte, où l'on a découpé des étoiles : le rouleau attend qu'on le rappelle."""
    s = Scene(); s.pose(flaque(390, PATE, 176, 4), 0, -28, 0).pose(taille(etoile(84, "#8A6A48", True), .56, 1), -118, 34, 0).pose(taille(etoile(70, "#8A6A48", True), .56, 1), 106, 74, 0)
    r = prendre("o:rouleau", haut=440, c1="#B07338", c2="#8A5526"); s.pose(taille(tranche(teinter(r, "#CDA062", .35), y1=.86), 1, 1.3), 0, 40, .4); s.pose(taille(prendre("i:pate-crue", c1=PATE), .30, .54), 0, 22, .3)
    return s.pose(etoile(92, "#D99B45"), 128, -26, .4).pose(etoile(72, "#E3B062"), -84, -30, .4)


# --- Le sac-ripant ----------------------------------------------------------------------------------------------------
def tete_de_ripant(s, x, y, k=1.0, regard=1):
    """Le loup, les deux yeux en coin, et le sourire recousu."""
    s.pose(taille(boule(200, "#20284A", .25, .40), k), x, y, .3, "centre")
    for e in (-1, 1): s.pose(taille(boule(54, "#FFF8E8", .2, .82), k), x + e * 46 * k, y, .1, "centre").pose(taille(boule(24, "#1A1730", .9), k), x + (e * 46 + 13 * regard) * k, y - 2 * k, 0, "centre"); fil(s, [(x + (e * 46 - 32) * k, y + (22 + 8 * e) * k), (x + (e * 46 + 32) * k, y + (22 - 8 * e) * k)], "#20284A", 13 * k)
    fil(s, [(x - 82 * k, y - 62 * k), (x - 44 * k, y - 92 * k), (x + 6 * k, y - 98 * k), (x + 58 * k, y - 80 * k), (x + 92 * k, y - 38 * k)], "#3B2413", 13 * k)
    for t, u in ((-52, -86), (-18, -97), (18, -96), (52, -83)): fil(s, [(x + t * k, y + (u + 15) * k), (x + (t + 3) * k, y + (u - 15) * k)], "#3B2413", 6 * k)
    return s


def sac_ripant():
    """Un gros sac de farine affalé, loup sur les yeux et casquette de travers : il n'a rien fait."""
    s = Scene(); sac = prendre("i:farine-sac", c1=TOILE, c2=NUIT); s.pose(pencher(taille(sac, 1.16, 1.18), .10), 20, 0); tete_de_ripant(s, -34, 172, 1.02)
    return s.pose(prendre("h:casquette-avant", large=250, c1=NUIT, c2="#1E294D", angle=10), 0, 330, .45)


def sac_ripant_bandana():
    """Son cousin : trapu, le sac ouvert, un foulard noué et la pelle encore chaude."""
    s = Scene(); s.pose(taille(prendre("i:epices", c1="#FFF6E2", c2=TOILE), 1.0, 1.14), 0, 0); tete_de_ripant(s, -6, 130, .94, -1); s.pose(prendre("i:farine-tas", large=130, c1="#FFF6E2"), 150, -22, .3)
    return s


# --- Les petites choses -----------------------------------------------------------------------------------------------
def gerbe_de_pinceaux():
    """Une gerbe de pinceaux nouée d'une ficelle bleue."""
    p = prendre("astrelier-pinceaux-en-herbe", haut=430); p = tailler(p, [(.385, -.01), (.73, -.01), (.73, .24), (.63, .31), (.61, .78), (.47, .78), (.45, .31), (.385, .22)]); s = Scene()
    for a, k in ((34, .86), (-36, .90), (17, 1.05), (-16, .98), (1, 1.18)): i = taille(p, k).rotate(a, Image.BICUBIC, expand=True); s.pose(i, -math.sin(math.radians(a)) * p.height * k * .48, 0, .35)
    return fil(s, [(-42, 96), (-10, 84), (22, 88), (44, 102)], NUIT, 20)


def etoile_a_traine():
    """L'étoile vient de tomber : sa traîne de sucre filé fume encore."""
    s = Scene(); e = prendre("astrelier-etoile-filee", haut=250)
    for a, b, c, d in ((30, 196, 210, 372), (62, 168, 262, 326), (88, 128, 286, 262), (4, 210, 150, 392)): fil(s, [(-40, 110), (a, b), ((a + c) / 2, (b + d) / 2 + 26), (c, d)], "#EDB24A", 8)
    s.pose(prendre("i:farine-tas", large=260, c1="#FFF6E2"), -50, -26, 0).pose(lueur(330, "#FFD978", .7), -52, 120, 0, "centre").pose(e.rotate(14, Image.BICUBIC, expand=True), -56, 0, .3)
    return s.pose(taille(e, .30), 172, 300, .2).pose(taille(e, .22), 268, 214, .2)


def torche_etoilee():
    """Une torchère de laiton : à la place du feu, une étoile."""
    t = prendre("torche", haut=560); pied = tailler(changer(changer(t, "brun", LAITON), "gris", LAITON), [(0, .19), (.12, .17), (.30, .30), (.70, .30), (.88, .17), (1, .19), (1, 1), (0, 1)]); s = Scene()
    s.pose(pied, 0, 0).pose(lueur(330, "#FFD978", .75), 0, 440, 0, "centre").pose(prendre("astrelier-etoile-filee", haut=176), 2, 372, .2); return s.pose(tranche(pied, y0=.10, y1=.30), 0, pied.height * .70, 0)


def mur_de_sucre():
    """Un muret de gros sucres, la mousse remplacée par du sucre glace."""
    m = prendre("mur-pierres"); return saupoudrer(changer(changer(changer(m, "brun", "#EFDDBB"), "jaune", "#8E9CC6", .9), "vert", "#8E9CC6", .9), "#FFFFFF", .7, 2)


# --- Les maisons ------------------------------------------------------------------------------------------------------
def lunette(k=1.0):
    """Trois tubes de laiton, une bague à chaque joint, et l'œil au bout."""
    s = Scene(900, 400); s.oy = 200; s.ox = 100
    for x, l, g in ((90, 180, 64), (250, 190, 86), (420, 190, 110)): s.pose(tube(l, g, LAITON), x, 0, .3, "centre"); s.pose(tube(26, g + 16, "#B87B2B"), x + l / 2 - 8, 0, .3, "centre")
    s.pose(taille(boule(118, "#9CCBEA", 1), 1, .34), 520, 0, .2, "centre"); return taille(s.rendu(), k)


def observatourte():
    """Une tourte ronde comme une coupole, une lucarne ouverte dans la croûte, et la lunette qui dépasse."""
    s = Scene(1000, 1000); f = prendre("four-banal", haut=440); d = teinter(f, "#DDA04A", .88, .06); d = dedans(d, teinter(f, NUIT, .8), [(.20, .30), (.33, .15), (.42, .13), (.63, .13), (.74, .17), (.84, .28), (.70, .36), (.50, .385), (.32, .35)])
    d = dedans(d, f, [(.30, .73), (.30, .60), (.36, .51), (.46, .485), (.57, .52), (.625, .60), (.63, .73)]); d = tailler(d, [(0, .13), (1, .13), (1, 1), (0, 1)]); s.pose(lunette(.86).rotate(38, Image.BICUBIC, expand=True), 128, 300).pose(taille(d, 1.04, 1.12), 0, 0, .4)
    fil(s, [(-196, 284), (-120, 252), (0, 238), (120, 252), (196, 284)], "#C9822F", 30); fil(s, [(-232, 128), (-150, 98), (0, 82), (150, 98), (232, 128)], "#C9822F", 26)
    for x, y, a in ((-150, 300, 60), (150, 296, -10), (-112, 318, 20)): s.pose(prendre("i:feuille", haut=74, c1="#B8702A", c2="#7A4318", angle=a), x, y - 40, .4)
    for x, y, d in ((-92, 348, 22), (-34, 322, 30), (36, 330, 20), (96, 344, 26), (4, 372, 16)): s.pose(etoile(d, OR), x, y, .3)
    for x, y in ((-158, 146), (158, 146)): s.pose(prendre("i:jeton", haut=84, c1="#FFD25E", c2=LAITON), x, y, .4); filet(s, [(x, y + 12), (x, y + 72)], "#8A5A1E", 6); filet(s, [(x - 30, y + 42), (x + 30, y + 42)], "#8A5A1E", 6)
    return s


CORNET = [(.01, .42), (.04, .30), (.12, .235), (.20, .235), (.30, .26), (.58, .25), (.66, .23), (.72, .30), (.74, .40), (.72, .48), (.66, .495), (.47, .76), (.41, .83), (.33, .855), (.24, .84), (.12, .74), (.04, .60)]


def moulin_a_paroles():
    """Un moulin à café qui a un cornet pour parler, un tiroir pour bouche, et des grains plein la conversation."""
    s = Scene(); socle = lambda n, h, c, y: s.pose(boite(planches(n, h, c, 1), planches(n, h, c, 1), planches(n, n, c, 5)), 0, y, .3); p = planches(170, 150, NOYER, 3)
    for x, y in ((-150, 78), (150, 78), (0, -8)): s.pose(boule(46, LAITON, .9), x, y, .2)
    socle(196, 24, "#5E361C", 10); s.pose(boite(p, p, planches(170, 170, NOYER, 5)), 0, 44, .3); socle(190, 18, "#8A5630", 190)
    s.pose(boule(84, "#8A5A1E", .4, .42), -62, 272, .3); filet(s, [(-62, 292), (-60, 336), (-48, 380), (-40, 408), (-62, 416)], LAITON, 38, 40, 0, .4)
    s.pose(prendre("h:cloche-avant", large=176, c1=LAITON, c2="#8A5A1E"), 52, 254, .4); filet(s, [(54, 376), (58, 410), (112, 418), (178, 390)], "#5A6280", 15); s.pose(boule(48, "#A83A30", .9), 182, 402, .3, "centre")
    s.pose(tailler(prendre("m:cornet-a-reclame", haut=440), CORNET).rotate(-26, Image.BICUBIC, expand=True), -150, 286, .45)
    for x, y in ((-112, 194), (-46, 158)): s.pose(boule(54, "#FFF6E2", .3), x, y, .4, "centre").pose(boule(25, "#1A1730", .9), x - 7, y - 5, 0, "centre")
    s.pose(boite(planches(116, 48, "#8A5630", 1), planches(84, 48, "#8A5630", 1), planches(116, 84, "#2A1710", 1)), -104, -8, .5).pose(boule(20, LAITON, .9), -134, 28, .3, "centre")
    for x, y, d in ((-108, 64, 130), (-164, -30, 74), (-30, -30, 62)): s.pose(prendre("i:graines", large=d, c1="#6B3D20"), x, y, .4)
    return s


# --- Les signes des secrets -------------------------------------------------------------------------------------------
def ripant_assis():
    """Le Sac-ripant assis sur un coffre, l'air de rien ; devant, une flèche tracée dans le sucre glace."""
    s = Scene(); s.pose(prendre("coffre", large=330), 0, 0); sac = prendre("i:farine-sac", c1=TOILE, c2=NUIT); s.pose(pencher(taille(tailler(sac, [(0, 0), (1, 0), (1, .62), (.79, .655), (.66, .75), (.50, .93), (.50, 1), (0, 1)]), .92, .98), -.07), 6, 176, .5); tete_de_ripant(s, 2, 306, .80, -1)
    s.pose(prendre("h:casquette-avant", large=200, c1=NUIT, c2="#1E294D", angle=8), 12, 436, .45); s.pose(flaque(270, "#FFF6E6", 92, 3), 10, -58, .2)
    filet(s, [(-70, -34), (10, -2)], "#8E7F9E", 11, None, 0, 0); return filet(filet(s, [(10, -2), (-28, 0)], "#8E7F9E", 11, None, 0, 0), [(10, -2), (4, -26)], "#8E7F9E", 11, None, 0, 0)


def banc_des_six():
    """Un banc, six étoiles bien alignées, et une place vide."""
    s = Scene(); b = prendre("banc", large=520); s.pose(b, 0, 0); e = prendre("astrelier-etoile-filee", haut=86)
    for k in range(7): x = -150 + k * 50; s.pose(lueur(120, "#FFD978", .5), x, 170 + k * 27, 0, "centre").pose(e.rotate((k * 37) % 30 - 15, Image.BICUBIC, expand=True), x, 128 + k * 27, .35) if k != 3 else None
    return s


RECETTES = {
    "astrelier-fouet-pleureur": fouet_pleureur, "astrelier-fouet-pleureur~2": fouet_au_vent, "astrelier-fouet-pleureur~3": fouet_a_boules,
    "astrelier-rouleau-compresseur~2": rouleaux_en_pile, "astrelier-rouleau-compresseur~3": rouleau_debout, "astrelier-sac-ripant": sac_ripant, "astrelier-sac-ripant~2": sac_ripant_bandana,
    "astrelier-pinceaux-en-herbe~2": gerbe_de_pinceaux, "astrelier-etoile-filee~2": etoile_a_traine, "astrelier-observatourte": observatourte, "astrelier-moulin-a-paroles": moulin_a_paroles,
    "astrelier--mur-pierres": mur_de_sucre, "astrelier--torche": torche_etoilee, "secret-astrelier-ripant-assis": ripant_assis, "secret-astrelier-banc-des-six": banc_des_six,
}
