"""Le Marais-Chou : choux bleu-vert, persil, brume et un peu de violet ; citron, tomate et carotte pour réveiller tout ça."""
import composer
from composer import *
from composer import _relief, _rampe, _grain

VERT, CHOU, COEUR, NERVURE, VIOLET, TERRE, BEURRE, CITRON = "#5F8F5A", "#4C8C7A", "#9CC47C", "#D3E8C4", "#7F5396", "#5B4531", "#F4C544", "#F6CB32"


def teinte(h, k): return "#%02X%02X%02X" % tuple(int(min(255, v * k)) for v in rvb(h))


def tiges(s, chemins, e0, e1=None, couleur="#93643A", ombre=.3, bord=None, graine=1):
    """Racines, tiges, brins : des traits souples et ronds qui passent par les points de chaque chemin, de l'épaisseur e0 à e1."""
    e1 = e0 if e1 is None else e1; K = 2; L = []
    for p in chemins:
        P = np.array(p, float); n = len(P); t = np.linspace(0, n - 1, 30 * (n - 1) + 1); i = np.clip(t.astype(int), 0, n - 2); u = (t - i)[:, None]
        a, b, c, d = P[np.clip(i - 1, 0, n - 1)], P[i], P[i + 1], P[np.clip(i + 2, 0, n - 1)]; L.append(.5 * (2 * b + (c - a) * u + (2 * a - 5 * b + 4 * c - d) * u ** 2 + (3 * b - a - 3 * c + d) * u ** 3))
    T = np.concatenate(L); g = max(e0, e1) / 2 + 3; x0, y0 = T.min(0) - g; x1, y1 = T.max(0) + g; W, H = int(x1 - x0) + 1, int(y1 - y0) + 1; m = Image.new("L", (W * K, H * K)); D = ImageDraw.Draw(m)
    for Q in L:
        q = [((x - x0) * K, (y1 - y) * K) for x, y in Q]
        for k, (X, Y) in enumerate(q):
            r = (e0 + (e1 - e0) * k / (len(q) - 1)) * K / 2; D.ellipse((X - r, Y - r, X + r, Y + r), fill=255)
            if k: D.line([q[k - 1], (X, Y)], fill=255, width=max(1, round(2 * r)))
    a = np.asarray(m.resize((W, H), Image.LANCZOS)); l = _relief(a > 100, max(e0, e1) * .52) * _grain(H, W, graine, .12); im = Image.fromarray(np.dstack([_rampe(rvb(couleur), np.clip(l, 0, 2)), a]).clip(0, 255).astype(np.uint8), "RGBA")
    return s.pose(contourner(im, 2, bord or teinte(couleur, .30)), (x0 + x1) / 2, (y0 + y1) / 2, ombre, "centre")


def rondelle(d, plat=1.0, chair=CITRON):
    """Une tranche de citron : ronde pour pendre, aplatie pour flotter."""
    f = rogner(prendre("i:agrume", c1=chair, angle=-44), "ellipse", .004, .002, .996, .735); f = contourner(f.crop(f.getbbox()), 2); return taille(f, d * plat / f.height, d / f.width)


def planter(s, f, x, y, phi, long, large, ombre):
    k = long / f.height; a = math.radians(phi); return s.pose(taille(f, k, k * large).rotate(-phi, Image.BICUBIC, expand=True), x + math.sin(a) * long / 2, y + math.cos(a) * long / 2, ombre, "centre")


def feuille(s, x, y, phi, long, c1=CHOU, c2=NERVURE, ombre=.35, large=1.0):
    """Une feuille dont la queue est en (x, y) et dont la pointe part à phi degrés de la verticale, vers la droite."""
    return planter(s, prendre("i:feuille", c1=c1, c2=c2, angle=45), x, y, phi, long, large, ombre)


def ourlet(s, x, y, phi, long, c1=CHOU, ombre=.35, large=1.0):
    """Une feuille de chou, ronde et gaufrée comme une coquille."""
    return planter(s, tranche(prendre("i:coquillage", c1=c1, c2=teinte(c1, 1.32)), 0, 0, 1, .87), x, y, phi, long, large, ombre)


def persil(l): return regler(tranche(prendre("pointe-de-brie-phare-ci", haut=785), .745, 0, 1, .162), 1.24, 1.02, 1.1).resize((round(l), round(l * .9)), Image.LANCZOS)


def brin(h, graine):
    """Un long brin de persil frisé qui pend."""
    r = random.Random(graine); s = Scene(190, h + 160); a = r.uniform(-14, 14); n = max(4, h // 38); f = regler(persil(66), .92 + .06 * (graine % 3), 1.05); tiges(s, [[(0, h), (a, h * .66), (-a, h * .33), (a * .6, 6)]], 9, 4, "#4A7A34", 0)
    for i in range(n): c = 1 if i % 2 else -1; s.pose(taille(f, r.uniform(.72, 1.05)).rotate(-c * 118 + r.uniform(-16, 16), Image.BICUBIC, expand=True), c * 19 + a * .4, h - (i + .4) * h / n, .3, "centre")
    return s.pose(f.rotate(-170, Image.BICUBIC, expand=True), a * .6, 8, .3, "centre").im.crop(s.im.getbbox())


def dome(l, h, n, graine): return napper(bouquet(persil(104), l, h, n, graine, sombre=.40), BEURRE, .13, 1.1, graine)


def pleurs(s, meches, sommet, x0=0, large=250, tombe=130, graine=0, clair=1.0):
    """Des mèches (x, longueur) accrochées sous une voûte dont le haut est à la hauteur sommet ; aucune ne touche terre."""
    for i, (x, h) in enumerate(meches): y = sommet - tombe * ((x - x0) / large) ** 2; h = min(h, y - 66); s.pose(regler(brin(round(h), graine + i), clair), x, y - h, .35 if clair > .9 else 0)
    return s


def citrons(s, places, d=92):
    """Des rondelles de citron pendues à leur fil."""
    for x, y in places: tiges(s, [[(x, y + 90), (x, y + d * .4)]], 4, 4, "#7A5A2A", 0); s.pose(rondelle(d), x, y, .4, "centre")
    return s


def tronc_farine(h, l, penche=0): return saupoudrer(saupoudrer(tronc(h, l, "#D2BFA2", penche), "#FFFFFF", 1, 3), "#FFFFFF", .9, 5)


def saule():
    """Un saule pleureur pané comme une sole : tronc fariné, persil qui pleure, citron, beurre fondu sur la tête."""
    s = pleurs(Scene(), ((-206, 230), (208, 240), (-150, 240), (152, 230), (-96, 200), (98, 190), (-50, 160), (52, 150)), 480, graine=30, clair=.72); s.pose(tronc_farine(450, 300), 0, 0)
    pleurs(s, ((-252, 270), (250, 290), (-212, 330), (210, 310), (-164, 320), (168, 340), (-118, 250), (122, 260), (-80, 170), (84, 160)), 505); citrons(s, ((-186, 236), (140, 268), (226, 180))); s.pose(dome(440, 130, 42, 5), 0, 420, .45); return citrons(s, ((-78, 372), (52, 392)), 84)


def saule_penche():
    """Celui qui a trop de chagrin : tout penché, une arête pendue à la plus longue mèche."""
    s = pleurs(Scene(), ((0, 170), (60, 230), (120, 250), (180, 240), (236, 220)), 470, 74, 240, 110, 40, .72); s.pose(tronc_farine(440, 270, -13), -28, 0)
    pleurs(s, ((-150, 170), (-108, 150), (300, 330), (258, 360), (212, 340), (166, 310), (120, 240), (76, 180)), 490, 74, 240, 110, 10); s.pose(dome(400, 120, 38, 8), 74, 408, .45); citrons(s, ((222, 236), (112, 300), (-150, 376)), 90)
    tiges(s, [[(-96, 370), (-96, 300)]], 4, 4, "#7A5A2A", 0); return s.pose(prendre("i:arete", large=122, c1="#F7F1DF", c2=VIOLET, angle=84), -98, 216, .35, "centre")


def saule_cloche():
    """Un grand saule en cloche, à deux étages, les mèches presque jusque par terre."""
    s = Scene(); s.pose(tronc_farine(420, 280), 0, 0); pleurs(s, ((-206, 300), (208, 300), (-158, 330), (160, 330), (-110, 290), (112, 290), (-62, 160), (64, 150)), 420, 0, 220, 60, 20); citrons(s, ((-140, 200), (166, 250)), 90); s.pose(dome(380, 90, 34, 11), 0, 340, .45)
    pleurs(s, ((-122, 160), (126, 170), (-76, 150), (80, 150)), 520, 0, 140, 50, 50); s.pose(dome(240, 110, 24, 13), 0, 470, .45); return citrons(s, ((-20, 396), (112, 372)), 80)


def pomme(l, clair=COEUR, bord=CHOU):
    """La pomme serrée d'un chou : claire au milieu, bleu-vert au bord."""
    p = prendre("i:chou", large=l, c1=bord); p = p.copy(); p.alpha_composite(rogner(prendre("i:chou", large=l, c1=clair), "ellipse", .13, .10, .87, .89, 6)); return p


def jupe(l, h, couleur): return taille(prendre("i:chou", c1=couleur), h / 369, l / 401)


def chou(s, x, y, k=1.0, clair=COEUR, bord=CHOU):
    """Un gros chou assis : les feuilles gaufrées en couronne, la jupe étalée par terre, la pomme serrée."""
    c = y + 156 * k
    for phi in (-104, 104, -70, 70, -36, 36, 0): ourlet(s, x, c, phi, 194 * k, teinte(bord, 1.10 - abs(phi) / 330), .3, 1.12)
    s.pose(jupe(356 * k, 214 * k, teinte(bord, .98)), x, y - 6 * k, .4).pose(jupe(330 * k, 176 * k, teinte(bord, 1.22)), x, y + 22 * k, .45); return s.pose(pomme(292 * k, clair, bord), x, y + 50 * k, .5)


def rosee(s, places):
    for x, y, d in places: s.pose(boule(d, "#D9F1EE", 1), x, y, .3, "centre")
    return s


def p_tit_chou():
    """Un chou de Milan gros comme une charrette, la rosée au front, un escargot sur l'épaule."""
    s = chou(Scene(), 0, 0); rosee(s, ((-84, 258, 26), (-44, 296, 18), (92, 214, 22), (-150, 92, 20), (60, 316, 16))); return s.pose(prendre("m:escarmagot", haut=104), 104, 262, .4)


def deux_choux():
    """Un chou rouge et son p'tit chou, joue contre joue."""
    s = chou(Scene(), -50, 12, .84, "#A878BC", "#6A5596"); chou(s, 112, -14, .50); rosee(s, ((-104, 226, 22), (-72, 258, 16))); return s.pose(prendre("i:coeur", haut=92, c1="#E2506A", angle=-10), 96, 300, .3)


def bebe_chou():
    """C'est bien là qu'on trouve les bébés : il dort, la tétine au bec."""
    s = Scene(); chou(s, 0, 0)
    for c in (-1, 1): s.pose(lueur(110, "#F07A6A", .8), c * 84, 170, 0, "centre"); tiges(s, [[(c * 28, 226), (c * 54, 210), (c * 82, 228)]], 9, 9, "#2E4A34", 0); s.pose(boule(12, "#2E4A34", 0), c * 88, 220, 0, "centre")
    s.pose(boule(100, "#F7EFD8", .5, .72), 0, 152, .35, "centre").pose(boule(48, VIOLET, .7, .9), 0, 154, .3, "centre"); return tiges(s, [[(-24, 138), (-30, 96), (0, 76), (30, 96), (24, 138)]], 10, 10, "#E8B33A", .3)


def poireau(h, graine, courbe=0):
    """Un poireau debout : la barbe, le fût blanc, le col tendre, l'éventail de feuilles."""
    s = Scene(int(h * 1.5), int(h * 1.45)); r = random.Random(graine); b = .47 * h; w = .135 * h; X = lambda y: courbe * (y / h) ** 2
    s.pose(teinter(taille(prendre("touffe-herbe").transpose(Image.FLIP_TOP_BOTTOM), h / 3600, h / 2300), "#EFE6CC", 1, .1), 0, -.045 * h, 0)
    for i, phi in enumerate((-66, 62, -44, 40, -22, 20, 0)):
        a = math.radians(phi + r.uniform(-6, 6)); l = h * r.uniform(.46, .56); m = (X(b), b); q = (m[0] + math.sin(a) * l * .55, m[1] + math.cos(a) * l * .62); z = (m[0] + math.sin(a) * l * 1.02, m[1] + math.cos(a) * l - abs(math.sin(a)) * l * .22); c = ("#3F7F5E", "#4F9366", "#64A56C")[i % 3]
        tiges(s, [[m, q, z]], w * .82, w * .16, c, .35, graine=i); tiges(s, [[(m[0] * .3 + q[0] * .7, m[1] * .3 + q[1] * .7), ((q[0] + z[0]) / 2, (q[1] + z[1]) / 2)]], w * .10, w * .06, "#B9DDA6", 0, "#4F9366")
    tiges(s, [[(X(.32 * h), .32 * h), (X(.46 * h), .46 * h), (X(.62 * h), .60 * h)]], w * 1.02, w * .86, "#BFD98C", .3); return tiges(s, [[(0, .035 * h), (X(.2 * h), .2 * h), (X(.42 * h), .42 * h)]], w * 1.12, w * .98, "#FBF7E6", .2, "#8A8258").im.crop(s.im.getbbox())


def motte(s, l, x=0, y=-24, h=None): return s.pose(taille(prendre("i:farine-tas", c1=TERRE), (h or l * .29) / 273, l / 389), x, y, .3)


def poiroseaux():
    """Des poireaux serrés comme des roseaux, qui font le poireau."""
    s = Scene(); s.pose(prendre("roseaux", haut=570), 24, 10)
    for i, (x, y, h, a, c) in enumerate(((-104, 34, 440, 5, -30), (112, 30, 420, -6, 36), (8, 20, 500, 0, 0), (-60, 4, 400, 3, -16), (64, 0, 370, -3, 18))): s.pose(poireau(h, 3 + i, c).rotate(a, Image.BICUBIC, expand=True), x, y, .4)
    return motte(s, 330)


def poireaux_qui_dansent():
    """Trois poireaux et deux massettes : au moindre courant d'air, ça danse."""
    s = Scene(); s.pose(tranche(prendre("roseaux", haut=600), 0, 0, .56, 1), -96, 10)
    for i, (x, y, h, a, c) in enumerate(((104, 26, 520, -9, 90), (-70, 20, 470, 8, -80), (22, 0, 430, -2, 50))): s.pose(poireau(h, 13 + i, c).rotate(a, Image.BICUBIC, expand=True), x, y, .4)
    return motte(s, 300)


def feuille_d_eau(l):
    """Une feuille de nénuphar, ses nervures, son encoche."""
    f = taille(prendre("i:jeton", c1="#6BA548", c2="#3E7A3C", angle=20), l * .42 / 340, l / 350); W, H = f.size; s = Scene(l + 60, l); s.pose(f, 0, 0, 0); g = Image.new("L", f.size, 255); ImageDraw.Draw(g).polygon([(W * .54, H * .44), (W * .84, H * 1.1), (W * .68, H * 1.1)], fill=0)
    tiges(s, [[(0, H * .54), (math.cos(a) * W * .40, H * .54 + math.sin(a) * H * .37)] for a in np.arange(8) * math.pi / 4 + .2], 6, 2, "#A9D27C", 0, "#558E42"); f = s.im.crop((s.ox - W // 2, s.oy - H, s.ox - W // 2 + W, s.oy)); f.putalpha(Image.fromarray(np.minimum(np.asarray(f.getchannel("A")), np.asarray(g)))); return contourner(f, 2)


def farci(s, x, y, k, peau="#D8402A", chapeau=True):
    """Une petite tomate farcie, le couvercle sur l'oreille."""
    s.pose(boule(230 * k, peau, .7, .86), x, y, .4).pose(taille(prendre("i:farine-tas", c1="#E2A53C"), .42 * k, .52 * k), x, y + 146 * k, .3); s.pose(teinter(tranche(prendre("fx-miettes", large=230 * k), 0, .1, 1, .5), "#E9B04A", .6), x, y + 150 * k, 0)
    c = tranche(prendre("pointe-de-brie-phare-ci", haut=785), .215, .035, .69, .222); return s.pose(taille(c if chapeau else changer(c, "rouge", peau), .78 * k).rotate(12, Image.BICUBIC, expand=True), x - 14 * k, y + 196 * k, .4)


def nenufarci():
    """Une feuille de nénuphar qui sert une tomate farcie."""
    s = Scene(); s.pose(feuille_d_eau(480), 0, 0, 0); farci(s, 4, 74, 1); return rosee(s, ((-168, 120, 30), (150, 66, 26)))


def nenufarci_violet():
    """La même table, pour deux : un oignon violet, une petite tomate."""
    s = Scene(); s.pose(feuille_d_eau(300), 150, 70, 0).pose(feuille_d_eau(400), -60, 0, .3); farci(s, 150, 120, .62); farci(s, -60, 64, .92, "#8A559F", False); return rosee(s, ((-190, 96, 26),))


def carotte(h, sourire=True, graine=1):
    """Une carotte à moitié sortie de terre, les fanes en l'air, qui acclame."""
    c = prendre("i:carotte", haut=560, c1="#F28C22", c2="#5FA23C", angle=45); c = taille(tranche(c, 0, 0, 1, .74), h / (c.height * .74)); s = Scene(int(c.width * 1.4), int(h * 1.3)); s.pose(c, 0, 0, 0); k = h / 330; y = h * .33
    for d in (-1, 1): s.pose(boule(34 * k, "#FFFBEF", .3), d * 22 * k, y, .2, "centre").pose(boule(17 * k, "#2B1A10", .9), d * 22 * k + 1, y + 3 * k, 0, "centre")
    if sourire: s.pose(rogner(boule(58 * k, "#7A2210", 0, .95), "rectangle", 0, .44, 1, 1), 0, y - 52 * k, .1).pose(rogner(boule(34 * k, "#F07A5A", .2, .8), "rectangle", 0, .5, 1, 1), 0, y - 52 * k, 0)
    return s.im.crop(s.im.getbbox())


def fans():
    """Trois fans au premier rang."""
    s = Scene(); s.pose(carotte(330).rotate(12, Image.BICUBIC, expand=True), -120, 30).pose(carotte(330, graine=2).rotate(-13, Image.BICUBIC, expand=True), 122, 26).pose(carotte(400), 0, 6, .4)
    for x, l in ((-126, 230), (128, 230), (0, 280)): motte(s, l, x, -30, 72)
    return s


def fans_en_delire():
    """Les mêmes au rappel : l'une a sauté si haut qu'elle est sortie de terre."""
    s = Scene(); s.pose(carotte(300).rotate(16, Image.BICUBIC, expand=True), -128, 24).pose(prendre("i:coeur", haut=78, c1="#E2506A", angle=14), -30, 300, 0); c = prendre("i:carotte", haut=330, c1="#F28C22", c2="#5FA23C", angle=22); s.pose(c, 116, 96, .3)
    for d in (-1, 1): s.pose(boule(34, "#FFFBEF", .3), 100 + d * 24, 252 + d * 8, .2, "centre").pose(boule(17, "#2B1A10", .9), 102 + d * 24, 256 + d * 8, 0, "centre")
    s.pose(rogner(boule(58, "#7A2210", 0, .95), "rectangle", 0, .44, 1, 1).rotate(16, Image.BICUBIC, expand=True), 108, 188, .1)
    for x, l in ((-126, 250), (110, 220)): motte(s, l, x, -30, 74)
    return s


def chou_miere():
    """Une chaumière qui a un chou renversé sur la tête ; le trognon fume."""
    m = changer(changer(prendre("maison-normande", large=560), "gris", "#F6F2E4"), "bleu", "#FFD36A"); s = Scene(1000, 1200); s.pose(tranche(m, 0, .43, 1, 1), 0, 0); s.pose(prendre("fx-farine", haut=170), 56, 650, 0)
    for phi in (-70, 70, -36, 36, -4): ourlet(s, 0, 350, phi, 290, teinte(CHOU, .92), .3, 1.05)
    tiges(s, [[(30, 560), (46, 660)]], 96, 84, "#DCE2B0", .4); s.pose(boule(84, "#F4F1D4", 0, .42), 47, 700, 0, "centre").pose(boule(52, "#3A3020", 0, .40), 47, 700, 0, "centre"); s.pose(jupe(700, 350, teinte(CHOU, .96)), 0, 148, .55).pose(jupe(620, 300, teinte(CHOU, 1.2)), 0, 206, .45).pose(taille(pomme(500, "#7DB47C"), .74, 1), 0, 262, .5)
    return s.pose(prendre("i:bottes", haut=76, c1="#5E7A34", c2=BEURRE), 44, -4, .35)


def barquette():
    """Une barque de maraîcher, son auvent, ses poireaux et ses radis en rang."""
    s = Scene(1000, 1100); tiges(s, [[(272, -6), (268, 150)]], 40, 36, "#6E5238", 0); s.pose(boule(44, "#7FA04A", .2, .5), 268, 160, 0, "centre"); s.pose(changer(prendre("barque", large=640), "brun", "#A87440"), 0, 0)
    a = prendre("etal", large=430); a.paste(recolorier(tranche(a, 0, 0, 1, .455), "#4F9A56"), (0, 0)); s.pose(tranche(a, 0, 0, 1, .60), -20, 230, .4)
    s.pose(prendre("culture", haut=230), -46, 130, .45).pose(prendre("carre-de-radis-cal", haut=170), 96, 124, .45); s.pose(pomme(120, "#A878BC", "#6A5596"), -150, 116, .4).pose(pomme(112), -58, 88, .4); return tiges(s, [[(206, 250), (244, 170), (268, 96)]], 9, 9, "#D8C39A", .3)


def cressondo():
    """Du cresson qui monte en gamme, de tout petit à très grand."""
    s = Scene(); s.pose(flaque(480, "#7DB6A8", 130), 0, -30, 0)
    for i, h in enumerate((70, 130, 205, 295, 400)):
        x = -176 + 88 * i; k = .34 + .10 * i; f = taille(prendre("i:feuille", c1=("#2F7A46", "#38884A", "#459A50", "#55AC56", "#69BE5E")[i], c2="#CBEBB0", angle=45), .5, .74); tiges(s, [[(x, 0), (x + 5, h * .5), (x, h)]], 11 + 2 * i, 8 + i, "#8FBF6A", .3); n = 1 + i
        for j in range(n):
            y = h * (j + .7) / (n + .3)
            for d in (-1, 1): s.pose(taille(f, k).rotate(-d * 74, Image.BICUBIC, expand=True), x + d * 62 * k, y, .3, "centre")
        s.pose(taille(regler(f, 1.12), k * 1.25), x, h - 30 * k, .35)
    return rosee(s, ((176, 262, 24), (90, 176, 18), (-88, 84, 16)))


def lentilles():
    """Une épuisette pleine de lentilles d'eau, et une libellule qui surveille."""
    s = Scene(); l = [boule(d, c, .9, .62) for d, c in ((50, "#8CC83F"), (44, "#A6D94E"), (40, "#6FB23A"))]; s.pose(flaque(480, "#5E9A6A", 190), 0, -30, 0); s.semer(l, 46, -200, 200, -8, 130, 4); tiges(s, [[(150, 170), (330, 330)]], 26, 20, "#A8703C", .4)
    R = [(170 * math.cos(t) - 30, 74 * math.sin(t) + 160) for t in np.linspace(0, 2 * math.pi, 13)]; s.pose(boule(330, "#5C8A34", 0, .45), -30, 160, .4, "centre")
    r = random.Random(3)
    for y in range(9): s.semer(l, 7, -30 - 140 * math.sin((y + 1) / 10 * math.pi), -30 + 140 * math.sin((y + 1) / 10 * math.pi), 200 - y * 12 + r.uniform(-2, 2), 201 - y * 12, 10 + y)
    tiges(s, [R], 24, 24, "#B87E44", .4)
    for d, a in ((-1, 62), (1, -62), (-1, 100), (1, -100)): s.pose(taille(prendre("i:aile", c1="#BFE6F4", c2="#5AA6D8", angle=45), .16, .30).rotate(a + 90, Image.BICUBIC, expand=True), -120 + d * 54, 262 + (16 if abs(a) < 80 else -14), .2, "centre")
    return tiges(s, [[(-120, 296), (-118, 250), (-112, 176)]], 24, 9, "#2F6FC4", .3).pose(boule(38, "#3F8BE0", .9), -121, 306, .2, "centre")


def bac(h):
    """Le bac de culture, et son devant seul (pour planter dedans)."""
    b = taille(changer(prendre("culture"), "brun", "#8A6A46"), h / 184); g = Image.new("L", b.size); ImageDraw.Draw(g).polygon([(b.width * x, b.height * y) for x, y in ((0, .47), (.09, .49), (.10, .60), (.39, .79), (.40, .70), (.48, .70), (.49, .78), (.90, .53), (.90, .37), (1, .36), (1, .72), (.44, 1), (0, .82))], fill=255)
    d = b.copy(); d.putalpha(Image.fromarray(np.minimum(np.asarray(b.getchannel("A")), np.asarray(g)))); return b, d


def rigole():
    """Une rigole de bois où le riz se tord de rire."""
    s = Scene(); b, d = bac(400); s.pose(flaque(400, "#8CC6BC", 120), 10, -30, 0).pose(b, 0, 0); e = tranche(prendre("meteo-riz", haut=640), .06, 0, 1, .54); a = np.asarray(e).copy(); h, sat, M = composer._tsv(a[..., :3].astype(np.float32)); a[..., 3] = np.where((sat < .40) & (np.arange(e.width)[None] < e.width * .36), 0, a[..., 3]); lab, n = composer.ndi.label(composer.ndi.binary_opening(a[..., 3] > 70, iterations=2)); k = composer.ndi.sum(lab > 0, lab, range(1, n + 1))
    a[..., 3] = np.where(composer.ndi.binary_dilation(lab == 1 + int(np.argmax(k)), iterations=3), a[..., 3], 0); e = teinter(Image.fromarray(a, "RGBA"), "#EDC05A", .6, .15); s.pose(teinter(prendre("touffe-herbe", large=380), "#6BA548", .4), -6, 170, 0).pose(e, -70, 200, .3).pose(taille(e, .9), 92, 210, .3).pose(teinter(prendre("touffe-herbe", large=330), "#6BA548", .4, .05), -10, 130, .3)
    s.pose(d, 0, 0, .35); return s.pose(prendre("i:graines", large=150, c1="#F6EDC8"), -110, -26, .35)


def saule_dat():
    """Un petit saule têtard au garde-à-vous, l'osier en bonnet à poil."""
    s = Scene(); s.pose(taille(teinter(prendre("touffe-herbe"), "#B4472C", .92, .02), 1.02, .62), 0, 300, 0); tiges(s, [[(-74, 236), (-104, 180), (-100, 96)], [(74, 236), (104, 180), (100, 96)]], 34, 24, "#A9A08C", .3); s.pose(taille(tronc(300, 210, "#BDB5A2"), 1), 0, 0, .3)
    s.pose(taille(prendre("i:argile", c1="#C6BDA8"), .56, .62), 0, 220, .4); s.pose(taille(teinter(prendre("touffe-herbe"), "#C4532F", .92, .08), .50, .46), 0, 358, .35)
    for d in (-1, 1): s.pose(boule(40, "#FFFBEF", .3), d * 32, 318, .2, "centre").pose(boule(19, "#2B1A10", .9), d * 32, 318, 0, "centre").pose(rogner(boule(46, "#8E8672", 0), "rectangle", 0, 0, 1, .5), d * 32, 320, .2, "centre")
    s.pose(taille(prendre("i:croissant", c1="#7A4A2C"), .17, .30), 0, 252, .3); tiges(s, [[(-62, 206), (0, 150), (58, 82)]], 30, 30, VIOLET, .35)
    for y in (186, 140, 94): s.pose(boule(20, "#F0C040", .9), -26, y, .3, "centre")
    return s


# Les communs du pays : la forme ne bouge pas, la matière change
def culture(retourne=False):
    """Un bac de poireaux, avec des choux rouges et des choux verts."""
    b = taille(changer(prendre("culture"), "brun", "#86694A"), 2); b = b.transpose(Image.FLIP_LEFT_RIGHT) if retourne else b
    for i, (x, y) in enumerate(((.695, .46), (.455, .62))): p = taille(pomme(132, *(("#A878BC", "#6A5596") if (i == 0) != retourne else (COEUR, CHOU))), .84, 1); b.alpha_composite(p, (round(b.width * ((1 - x) if retourne else x) - p.width / 2), round(b.height * y - p.height / 2)))
    return b


def nenuphar(violet=False):
    """Les mêmes feuilles, et pour fleur, un chou-fleur."""
    b = taille(changer(prendre("nenuphar"), "vert", "#6BA548", .5), 4); x, y = b.width * .71, b.height * .36; f = taille(prendre("i:fleur", c1="#A472C0", c2=BEURRE), .30, .46) if violet else Scene(300, 300)
    if not violet:
        for phi in (-78, 78, -40, 40): feuille(f, 0, 20, phi, 88, "#4F9A48", NERVURE, .3, 1.3)
        f = f.pose(bouquet([boule(36, "#FFFAEA", .4), boule(30, "#F5ECCF", .4)], 110, 74, 26, 3, 0), 0, 8, .35).im; f = f.crop(f.getbbox())
    b.alpha_composite(f, (round(x - f.width / 2), round(y - f.height / 2))); return b


def haie(g=5):
    """Une haie de choux de Bruxelles (enfin, de Brumexelles)."""
    h = taille(changer(prendre("haie"), "vert", "#5C9674"), 1.25); r = random.Random(g); c = [pomme(38, COEUR, "#6FA268"), pomme(32, "#B2D68A", "#6FA268")]; P = [(.265 + .735 * u, .53 - .385 * u + v * .46) for u, v in ((r.uniform(.05, .95), r.uniform(.12, .86)) for _ in range(15))] + [(.02 + .23 * u, .40 + .14 * u + v * .42) for u, v in ((r.uniform(.15, .85), r.uniform(.2, .8)) for _ in range(4))]
    for x, y in sorted(P, key=lambda p: p[1]): i = r.choice(c); h.alpha_composite(i, (max(0, round(h.width * x - i.width / 2)), max(0, min(h.height - i.height, round(h.height * y - i.height / 2)))))
    return h


def cloture(): return napper(teinter(prendre("cloture"), "#93876A", .5, .05), "#7FA84A", .14, .7, 6)
def muret(g=4): return napper(teinter(prendre("mur-pierres"), "#94A69A", .55, .05), "#6FA04C", .20, .7, g)


def torche():
    """Une tige de choux de Bruxelles, et le feu au bout."""
    t = taille(prendre("torche"), 1.25); f = teinter(t, "#6F8F52", .8, .05); c = round(t.height * .42); o = t.copy(); o.paste(f.crop((0, c, t.width, t.height)), (0, c)); r = random.Random(2)
    for i in range(22): p = pomme(r.choice((30, 34, 38)), COEUR, "#6FA268"); o.alpha_composite(p, (round(o.width * (.5 + (-.10, .10, 0)[i % 3]) - p.width / 2), round(o.height * (.45 + .017 * i) - p.height / 2)))
    return o


def chou_rave(h, violet=False, bras=True):
    """Un chou-rave tout rond, ses feuilles en toupet, qui sourit."""
    s = Scene(int(h * 1.7), int(h * 1.5)); b = h * .56; c = "#A070B4" if violet else "#A9CC82"
    for phi in (-40, 38, -14, 14): feuille(s, 0, b * .82, phi, h * .54, "#5C9A5A", NERVURE, .3, .9)
    if bras: tiges(s, [[(-b * .40, b * .5), (-b * .74, b * .74), (-b * .78, b * 1.10)], [(b * .40, b * .5), (b * .74, b * .74), (b * .78, b * 1.10)]], b * .12, b * .08, teinte(c, .85), .3)
    s.pose(boule(b, c, .5, .94), 0, 0, .3)
    for d in (-1, 1): s.pose(boule(b * .20, "#FFFBEF", .3), d * b * .16, b * .56, .2, "centre").pose(boule(b * .10, "#2B1A10", .9), d * b * .16, b * .57, 0, "centre")
    return s.pose(rogner(boule(b * .30, "#6A2A4A", 0, .9), "rectangle", 0, .44, 1, 1), 0, b * .20, 0).im.crop(s.im.getbbox())


def ronde():
    """La nuit, les choux-raves dansent ; celui du milieu est assis sur un coffre."""
    s = Scene(); s.pose(chou_rave(230, True), -170, 90, 0).pose(chou_rave(230), 172, 84, 0); s.pose(prendre("coffre", large=300), 0, 40, .4).pose(chou_rave(300, True), 4, 250, .45); return s.pose(chou_rave(210), -122, -10, .45).pose(chou_rave(214, True), 128, -18, .45)


def feuille_qui_bouge():
    """Une grande feuille se soulève toute seule ; dessous, l'escalier de céleri, un peu de lumière."""
    s = Scene()
    for phi, l in ((-78, 220), (84, 210), (-40, 240), (50, 230)): feuille(s, 20, 90, phi, l, teinte(CHOU, .82), NERVURE, .3, 1.35)
    s.pose(boule(290, "#141E18", 0, .74), 34, -10, .4); s.pose(lueur(300, "#FFD36A", .95), 66, 110, 0, "centre")
    c = rogner(tranche(prendre("marais-chou-chou-lossal"), .545, .50, .82, 1), "ellipse", .02, -.18, .98, 1.02, 14); s.pose(taille(c, 238 / c.height, 1.02), 66, -14, 0)
    feuille(s, -96, 26, 4, 430, "#5FA58C", NERVURE, .6, 1.12); feuille(s, 96, 16, 118, 130, teinte(CHOU, 1.1), NERVURE, .4, 1.4); feuille(s, -84, 40, 196, 90, teinte(CHOU, 1.1), NERVURE, .4, 1.5)
    return rosee(s, ((-60, 350, 26), (-20, 290, 18), (-130, 280, 20)))


RECETTES = {
    "marais-chou-saule-meuniere": saule, "marais-chou-saule-meuniere~2": saule_penche, "marais-chou-saule-meuniere~3": saule_cloche,
    "marais-chou-mon-p-tit-chou": p_tit_chou, "marais-chou-mon-p-tit-chou~2": deux_choux, "marais-chou-mon-p-tit-chou~3": bebe_chou,
    "marais-chou-poiroseaux": poiroseaux, "marais-chou-poiroseaux~2": poireaux_qui_dansent,
    "marais-chou-nenufarci": nenufarci, "marais-chou-nenufarci~2": nenufarci_violet, "marais-chou-fans-de-carottes": fans, "marais-chou-fans-de-carottes~2": fans_en_delire,
    "marais-chou-chou-miere": chou_miere, "marais-chou-barquette": barquette,
    "touffe-de-cressondo": cressondo, "nappe-de-lentilles": lentilles, "rigole-a-riz": rigole, "saule-dat": saule_dat,
    "marais-chou--culture": culture, "marais-chou--culture~2": lambda: culture(True), "marais-chou--nenuphar": nenuphar, "marais-chou--nenuphar~2": lambda: nenuphar(True),
    "marais-chou--haie": haie, "marais-chou--haie~2": lambda: haie(12), "marais-chou--cloture": cloture, "marais-chou--mur-pierres": muret, "marais-chou--mur-pierres~2": lambda: muret(9), "marais-chou--torche": torche,
    "secret-marais-chou-ronde": ronde, "secret-marais-chou-feuille": feuille_qui_bouge
}
