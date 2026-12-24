"""La Bayou-Baisse : bouillon safran, rouille, ail, cheveux d'ange et vert de marécage."""
import composer
from composer import *
from composer import _relief, _rampe, _grain, _source

SAFRAN, VERT, ROUILLE, SAUCE, AIL, BOUILLON, ECORCE = "#E89A24", "#4C6A36", "#C4441C", "#E4731C", "#F8F0DC", "#DE7418", "#9C5029"
PATES = ("#D8B05A", "#ECD08A", "#F9E7B4")


def trace(chemins, e0, e1):
    """Le masque de traits souples qui passent par les points de chaque chemin, de l'épaisseur e0 à e1 ; et son coin en bas à gauche, en haut à droite."""
    K = 2; L = []
    for p in chemins:
        P = np.array(p, float); n = len(P); t = np.linspace(0, n - 1, 30 * (n - 1) + 1); i = np.clip(t.astype(int), 0, n - 2); u = (t - i)[:, None]
        a, b, c, d = P[np.clip(i - 1, 0, n - 1)], P[i], P[i + 1], P[np.clip(i + 2, 0, n - 1)]; L.append(.5 * (2 * b + (c - a) * u + (2 * a - 5 * b + 4 * c - d) * u ** 2 + (3 * b - a - 3 * c + d) * u ** 3))
    T = np.concatenate(L); g = max(e0, e1) / 2 + 12; x0, y0 = T.min(0) - g; x1, y1 = T.max(0) + g; W, H = int(x1 - x0) + 1, int(y1 - y0) + 1; m = Image.new("L", (W * K, H * K)); D = ImageDraw.Draw(m)
    for Q in L:
        q = [((x - x0) * K, (y1 - y) * K) for x, y in Q]
        for k, (X, Y) in enumerate(q):
            r = (e0 + (e1 - e0) * k / (len(q) - 1)) * K / 2; D.ellipse((X - r, Y - r, X + r, Y + r), fill=255)
            if k: D.line([q[k - 1], (X, Y)], fill=255, width=max(1, round(2 * r)))
    return m.resize((W, H), Image.LANCZOS), (x0 + x1) / 2, (y0 + y1) / 2


def tiges(s, chemins, e0, e1=None, couleur="#93643A", ombre=.3, bord=None, graine=1):
    """Racines, nouilles, tiges : des traits souples et ronds."""
    e1 = e0 if e1 is None else e1; m, x, y = trace(chemins, e0, e1); a = np.asarray(m); l = _relief(a > 100, max(e0, e1) * .52) * _grain(*a.shape, graine, .12)
    im = Image.fromarray(np.dstack([_rampe(rvb(couleur), np.clip(l, 0, 2)), a]).clip(0, 255).astype(np.uint8), "RGBA"); return s.pose(contourner(im, 2, bord or teinte(couleur, .30)), x, y, ombre, "centre")


def teinte(h, k): return "#%02X%02X%02X" % tuple(int(min(255, v * k)) for v in rvb(h))


def cheveux(s, x, y, large, long, n=36, graine=1, e=7):
    """Un rideau de cheveux d'ange, accroché sous une branche centrée en (x, y) : des mèches, plus longues au milieu."""
    r = random.Random(graine)
    for c, couleur in enumerate(PATES):
        ch = []
        for i in range(n // 3):
            v = 2 * (i + c / 3 + r.uniform(0, .3)) / (n // 3) - 1; X = x + v * large / 2; h = long * (.60 + .45 * (1 - v * v)) * r.uniform(.74, 1.08); a = r.uniform(-9, 9); m = (round(X / 64) * 64 - X) * .55
            ch.append([(X, y - 26 * v * v), (X + a, y - h * .33), (X - a + m * .5, y - h * .68), (X + a * .5 + m, y - h)])
        tiges(s, ch, e, e * .8, couleur, .35, "#7A5420", graine + c)
    return s


def rondelle(d, plat=1.0, peau=None, chair="#F6CB32"):
    """Une tranche d'agrume : ronde pour pendre, aplatie (plat=.5) pour flotter ; peau : l'écorce qui dépasse dessous."""
    f = rogner(prendre("i:agrume", c1=chair, angle=-44), "ellipse", .004, .002, .996, .735); f = contourner(taille(f.crop(f.getbbox()), 1), 2); f = taille(f, d * plat / f.height, d / f.width)
    if not peau: return f
    s = Scene(int(d * 1.3), int(d * plat * 1.6)); s.pose(taille(teinter(f, peau, 1, -.05), 1.07, 1.05), 0, -d * .05, 0).pose(f, 0, d * .02, 0); return s.im.crop(s.im.getbbox())


def feuillage(l, h, n, graine, couleur=VERT): return bouquet(teinter(prendre("touffe-herbe", haut=118), couleur, .82, -.1), l, h, n, graine)


def genoux(s, *places):
    """Les genoux du cyprès, qui sortent de l'eau tout autour : à poser avant le tronc."""
    for x, h in places: s.pose(prendre("i:racine", haut=h, c1=teinte(ECORCE, .86), miroir=x > 0), x, -10, .3)
    return s


def houppe(s, x, y, l, h, long, n, graine, couleur=VERT):
    """Une branche : le rideau de pâtes, puis le feuillage qui le coiffe."""
    cheveux(s, x, y + 104, l * 1.32, long + 78, n, graine); return s.pose(feuillage(l, h, 12 + round(l / 30), graine + 40, couleur), x, y + 20, .45)


def cypres():
    """Un cyprès au pied ventru, barbu de cheveux d'ange."""
    s = genoux(Scene(), (-134, 96), (138, 108)); s.pose(tronc(480, 330, ECORCE), 0, 0); houppe(s, -150, 290, 170, 70, 190, 33, 3); houppe(s, 158, 335, 170, 70, 210, 33, 4); return houppe(s, -6, 450, 250, 110, 260, 48, 5)


def cypres_fourchette():
    """Deux troncs dans le même pied ; quelqu'un a commencé à manger."""
    s = genoux(Scene(), (142, 100)); s.pose(tronc(400, 220, "#8E4826", 9), -74, 10).pose(tronc(470, 250, ECORCE, -7), 54, 0); houppe(s, 190, 310, 130, 60, 180, 27, 11, "#56743A"); houppe(s, 70, 420, 220, 90, 250, 42, 12, "#56743A")
    s.pose(prendre("o:fourchette", haut=400, c1=ROUILLE, c2=SAFRAN, angle=202), -190, 520, .35, "centre"); cheveux(s, -116, 372, 120, 230, 18, 14); return s.pose(prendre("i:ficelle", large=170, c1="#F4DA98"), -116, 376, .4, "centre")


def cypres_ventru():
    """Le plus vieux : tout en ventre, la frange jusque par terre."""
    s = genoux(Scene(), (-106, 90), (106, 96)); s.pose(tronc(400, 330, "#A65A30"), 0, 0); houppe(s, -150, 275, 190, 70, 200, 36, 21, "#466238"); houppe(s, 160, 285, 190, 70, 210, 36, 22, "#466238"); return houppe(s, 0, 370, 260, 90, 250, 48, 23, "#56743A")


def vapeur(s, places, h=170):
    """Des volutes de vapeur, floues et légères."""
    m, x, y = trace([[(x, y), (x + 30, y + h * .28), (x - 24, y + h * .62), (x + 20, y + h)] for x, y in places], 16, 34); a = np.asarray(m.filter(ImageFilter.GaussianBlur(6))).astype(np.float32); a *= np.linspace(.35, .95, a.shape[0])[:, None]
    return s.pose(Image.fromarray(np.dstack([np.ones((*a.shape, 3)) * rvb("#FFF8E8"), a]).clip(0, 255).astype(np.uint8), "RGBA"), x, y, 0, "centre")


def bulbe(l, ouvert=1.0):
    """Un bulbe de fenouil et ses plumets, à poser sur ce qu'on veut."""
    s = Scene(); b = tranche(recolorier(sans(_source("i:oignon")), "#D9E6AE"), 0, 0, 1, .925); b = taille(b, l * .98 / b.width, l / b.width); H = b.height
    for x, a, c in ((-1, -.62, "#B7CF80"), (1, .62, "#B7CF80"), (0, 0, "#CBDD98")): tiges(s, [[(x * l * .12, H * .72), (x * l * .22 + a * 20, H * 1.05), (x * l * .42 * ouvert, H * 1.32)]], l * .20, l * .10, c); s.pose(teinter(prendre("touffe-herbe", large=l * .86), "#6F9A3C", .55, .05).rotate(-x * 34, Image.BICUBIC, expand=True), x * l * .46 * ouvert, H * (1.12 if x else 1.22), .3)
    return s.pose(b, 0, 0, .3)


def racines(s, h, l, devant=False, couleur="#94603A"):
    """Des échasses en arceaux : celles du fond, puis celles de devant."""
    A = ((-.92, -.96, -10), (.94, .98, -6), (-.18, -.10, 0), (.30, .40, 6)) if not devant else ((-.44, -.56, -22), (.60, .72, -20), (.06, .10, -28))
    for i, (g, p, y) in enumerate(A): tiges(s, [[(g * l * .10, h), (g * l * .72, h * (.98 if abs(g) > .4 else .80)), (g * l, h * .52), (p * l, y)]], 42, 17, couleur if devant else teinte(couleur, .76), .35, graine=i)
    return s


def paletuvier():
    """Un fenouil géant perché sur ses racines, qui fume entre les côtes."""
    s = racines(Scene(), 226, 200); s.pose(bulbe(330).rendu(), 0, 176, .4); racines(s, 214, 200, True); return vapeur(s, ((-206, 260), (206, 290), (-120, 520), (150, 540)))


def paletuvier_cocotte():
    """Le même, en cocotte sur ses échasses : il cuit tout seul."""
    s = racines(Scene(), 196, 190); p = prendre("h:casque-avant", c1="#C8752E", c2="#8A4A22").transpose(Image.FLIP_TOP_BOTTOM).rotate(-8, Image.BICUBIC, expand=True); p = taille(p.crop(p.getbbox()), 1.36); s.pose(p, 0, 140, .4)
    for x, l, y in ((-74, 170, 262), (80, 186, 256)): s.pose(bulbe(l, .8).rendu(), x, y, .35)
    s.pose(devant(p, .5, .15, .43, .13), 0, 140, 0); racines(s, 170, 190, True); return vapeur(s, ((-170, 400), (4, 330), (184, 410)), 200)


def devant(im, cx, cy, a, b):
    """Le devant d'un pot : tout ce qui est plus bas que le bord de son ouverture (une ellipse, en parts de l'image)."""
    p = np.asarray(im).copy(); y, x = np.mgrid[0:im.height, 0:im.width]; u, v = (x / im.width - cx) / a, (y / im.height - cy) / b; p[..., 3] = np.where((v > 0) & (u * u + v * v > 1), p[..., 3], 0); return Image.fromarray(p, "RGBA")


def trogne(s, x, y, k=1.0, croute="#B86E22", dort=False, bacchante="#F4DFB2"):
    """Une tête de vieux ronchon : sourcils en bataille, paupières lourdes, gros nez, moustache en croissant."""
    poil = teinter(prendre("touffe-herbe"), "#F4ECD8", 1, .35)
    for c in (-1, 1):
        X = x + c * 50 * k; s.pose(boule(56 * k, "#FFF4DC", .3), X, y, .25, "centre"); s.pose(boule(25 * k, "#2B1A10", .9), X + 3 * k, y - 6 * k, 0, "centre")
        l = rogner(boule(64 * k, croute, .15), "rectangle", 0, 0, 1, .97 if dort else .55); s.pose(l.rotate(0 if dort else c * 13, Image.BICUBIC, expand=True), X, y + 2 * k, .2, "centre")
        s.pose(taille(poil, .17 * k, .27 * k).rotate(c * (6 if dort else 17), Image.BICUBIC, expand=True), X + c * 5 * k, y + 14 * k, .3)
    s.pose(taille(prendre("i:croissant", c1=bacchante), .30 * k, .56 * k), x, y - 118 * k, .35); return s.pose(boule(56 * k, "#D98A3A", .5, .86), x, y - 34 * k, .3, "centre")


def miche(l=430): p = prendre("i:pain-rond", c1="#CB7F2C"); return taille(p, l / p.width * 1.02, l / p.width)


def vieux_crouton():
    """Un pain rassis, le béret sur l'œil, les pieds dans le bouillon."""
    s = Scene(); s.pose(flaque(470, BOUILLON, 150), 0, -30, 0).pose(miche(), 0, 0); s.pose(prendre("h:beret-avant", large=262, c1=ROUILLE, c2="#6A1F12", angle=6), -62, 262, .4); trogne(s, 4, 158)
    return s.pose(prendre("i:ail", haut=112, c1=AIL), 186, -22, .3)


def quignon():
    """Un bout de baguette en pantoufles, une tête d'ail pour chapeau."""
    q = tranche(prendre("i:baguette", c1="#D08C38"), .52, 0, 1, .5).rotate(47, Image.BICUBIC, expand=True); q = q.crop(q.getbbox()); s = Scene(); s.pose(flaque(360, BOUILLON, 120, 3), 0, -30, 0).pose(taille(q, 1.85, 2.35), 0, 0)
    trogne(s, 0, 268, .86); s.pose(prendre("i:ail", haut=120, c1=AIL), 12, 398, .3); return s.pose(prendre("i:chaussons", large=236, c1=ROUILLE, c2=AIL), 4, -30, .4)


def croutons_rouille():
    """Trois petits vieux en cubes, tartinés de rouille."""
    c = prendre("i:sucre-cube", large=430, c1="#D9983F"); s = Scene(); s.pose(flaque(480, BOUILLON, 150, 5), 0, -30, 0).pose(napper(c, SAUCE, .13, .9, 7), 0, 0)
    for x, y in ((-108, 88), (106, 88), (0, 268)):
        for d in (-1, 1): s.pose(boule(34, "#FFF4DC", .3), x + d * 24, y, .2, "centre").pose(boule(15, "#2B1A10", .9), x + d * 24 + 2, y - 5, 0, "centre").pose(rogner(boule(40, "#A8641F", .1), "rectangle", 0, 0, 1, .52).rotate(d * 14, Image.BICUBIC, expand=True), x + d * 24, y + 1, .2, "centre")
    return s.pose(prendre("i:ail", haut=104, c1=AIL), 214, -24, .3)


def nenu_phare():
    """Une rondelle de citron sur l'eau, et son petit phare allumé."""
    s = Scene(); s.pose(rondelle(560, .5, "#6E8F35"), 0, 0, 0); p = tranche(prendre("pointe-de-brie-phare-ci", haut=380), 0, 0, .735, 1); p = changer(p, "gris", "#E9DDB8"); s.pose(p, 0, 104, .4)
    return s.pose(lueur(340, "#FFD24A", .75), -6, 400, 0, "centre")


def nenu_bougie():
    """Une fleur-chandelle sur sa rondelle, et une petite rondelle à la traîne."""
    s = Scene(); s.pose(rondelle(230, .5, "#6E8F35", "#EF9A2A"), 176, 60, 0).pose(rondelle(400, .5, "#6E8F35"), -40, 0, .3); f = prendre("i:fleur", large=270, c1="#FFF1D6", c2="#F0A02A"); s.pose(taille(f, .58, 1), -40, 70, .35)
    tiges(s, [[(-40, 150), (-40, 270)]], 58, 54, "#FBE6B0"); return s.pose(lueur(360, "#FFC23A", .8), -40, 330, 0, "centre").pose(prendre("fx-flamme", haut=150), -40, 262, 0)


def nenu_ampoule():
    """Un demi-citron à la dérive, avec un phare de vélo pour fleur."""
    s = Scene(); s.pose(prendre("nenuphar", large=300), 90, -10, 0).pose(prendre("i:agrume", large=380, c1="#F4C62A", angle=-44), 0, 0, .3); s.pose(lueur(400, "#FFD24A", .8), 0, 330, 0, "centre")
    return s.pose(prendre("i:ampoule", haut=250, c1="#FFC93A", c2="#B9371B"), 0, 214, .35)


def moule(l, a=0, chair="#F08A28"): return prendre("i:perle", large=l, c1=chair, c2="#2E3A63", angle=a)


def moules():
    """Trois moules bleu nuit, la bouche grande ouverte."""
    s = Scene(); s.pose(prendre("i:algue", haut=300, c1="#6B8E34"), -30, 60, 0); s.pose(moule(230, 16), -128, 66, .4).pose(moule(220, -14).transpose(Image.FLIP_LEFT_RIGHT), 134, 56, .4); return s.pose(moule(290, 4), 0, -10, .45)


def moule_couchee():
    """Une grosse moule en bonnet de nuit, son petit qui bâille aussi."""
    s = Scene(); s.pose(prendre("i:algue", haut=250, c1="#6B8E34"), 150, 50, 0).pose(moule(370, 8), -50, 0); s.pose(prendre("h:bonnet-avant", haut=180, c1=ROUILLE, c2=AIL, angle=-14), 60, 300, .4); return s.pose(moule(190, -12).transpose(Image.FLIP_LEFT_RIGHT), 168, -24, .45)


def balcon(s, y, h=50):
    """Un balcon de fer forgé qui fait le coin de la maison, à la hauteur y."""
    fer = "#48705A"; G, C, D = (-270, y + 76), (14, y - 12), (268, y + 80); tiges(s, [[G, C], [C, D]], 18, 18, "#8A5A2E", .4); R = [[(D[0], D[1] + 8), (D[0], D[1] + 8 + h)]]
    for a, b in ((G, C), (C, D)):
        for i in range(7): p, q = ((a[0] + (b[0] - a[0]) * v, a[1] + (b[1] - a[1]) * v + 8) for v in (i / 7, (i + 1) / 7)); m = ((p[0] + q[0]) / 2, (p[1] + q[1]) / 2); R += [[p, (p[0], p[1] + h)], [(p[0], p[1] + 5), (m[0], m[1] + h * .80), (q[0], q[1] + 5)]]
    tiges(s, R, 4, 4, fer, .2); return tiges(s, [[(x, z + 8 + h) for x, z in (G, C)], [(x, z + 8 + h) for x, z in (C, D)]], 9, 9, fer, .3)


def toit_de_tole(l):
    """Le toit rouillé de l'entrepôt voisin, découpé."""
    e = prendre("bayou-baisse-porte-entrepot-marecage", large=880); W, H = e.size; g = Image.new("L", e.size); ImageDraw.Draw(g).polygon([(W * a / 580, H * b / 495) for a, b in ((82, 148), (100, 128), (275, 34), (435, -2), (582, 134), (582, 146), (394, 242), (236, 190))], fill=255)
    e.putalpha(Image.fromarray((np.asarray(e.getchannel("A")).astype(np.float32) * np.asarray(g.filter(ImageFilter.GaussianBlur(1))) / 255).astype(np.uint8))); e = e.crop(e.getbbox()); return contourner(taille(e, l * .42 / e.height, l / e.width), 2)


def maison():
    """Deux étages safran sur pilotis, volets verts, toit de tôle ; aux balcons sèchent les oranges confites et l'ail."""
    m = tranche(changer(prendre("maison-normande", large=540), "bleu", "#FFD36A"), .055, .52, .945, 1); m = teinter(m, "#F2A62A", .62, .10); s = Scene(1000, 1200)
    tiges(s, [[(x, y), (x, z - 4)] for x, y, z in ((-214, 150, 38), (-110, 130, 14), (10, 110, -16), (116, 130, 10), (214, 150, 40))], 30, 30, "#6B4526")
    for y in (74, 278):
        s.pose(m, 0, y, .45); tiges(s, [[(x + d * 36, y + z - 34), (x + d * 36, y + z + 34)] for x, z in ((-129, 144), (129, 149)) for d in (-1, 1)], 20, 20, "#5E8A48", .3); balcon(s, y)
        for i, x in enumerate((-226, -132, -40, 72, 164, 246)):
            Y = y - 24 + abs(x - 14) * .33
            if (i + (y > 100)) % 2: s.pose(rondelle(62, 1, None, "#F08A1E"), x, Y - 26, .35, "centre")
            else: s.pose(prendre("i:ail", haut=58, c1=AIL), x, Y - 26, .35, "centre")
    return s.pose(toit_de_tole(600), -26, 400, .5)


def bouton():
    """Un énorme bouton de gazinière sur son socle de briques, tourné à fond : le pays a de la température."""
    s = Scene(); s.pose(taille(prendre("fx-brasier"), 1.0, 1.25), 0, 24, 0).pose(taille(tranche(prendre("pilier"), 0, .36, 1, 1), .62, 1.40), 0, 0); s.pose(prendre("i:jeton", large=400, c1="#FBF1DA", c2="#D79A34"), 0, 118, .45); cx, cy = -4, 324
    for i in range(9): a = math.radians(222 - i * 33); k = i / 8; s.pose(boule(18 + 20 * k, "#%02X%02X%02X" % (240, int(196 - 146 * k), int(70 - 40 * k)), .7), cx + 146 * math.cos(a), cy + 138 * math.sin(a), .2, "centre")
    a = math.radians(-42); s.pose(lueur(250, "#FF4A1E", .85), cx + 146 * math.cos(a), cy + 138 * math.sin(a), 0, "centre"); s.pose(prendre("i:capsule", large=236, c1="#C98A2C", c2="#E9B94E"), cx, cy, .5, "centre")
    tiges(s, [[(cx - 78 * math.cos(a), cy - 78 * math.sin(a)), (cx + 92 * math.cos(a), cy + 92 * math.sin(a))]], 62, 50, "#EDBE55", .5); return s.pose(boule(28, "#F03A1A", .9), cx + 84 * math.cos(a), cy + 84 * math.sin(a), .2, "centre")


def vive_voix():
    """Une vive debout sur sa queue, en nœud papillon, qui pousse le contre-ut."""
    p = tranche(prendre("lieu-de-rendez-vous", haut=720), .345, 0, .672, .66); p = regler(changer(changer(p, "vert", "#D8391C"), "gris", "#F2BC55"), 1.06, 1.25, 1.15); s = Scene(); s.pose(taille(prendre("i:nageoire", c1="#6A3820", c2="#3A2016", angle=-20), .95, .75), 112, 190, 0).pose(p, 0, 60)
    for x in (-36, 52): s.pose(boule(62, "#FFF6E0", .4), x, 424, .3, "centre").pose(boule(30, "#2B1A10", .9), x + 2, 436, 0, "centre")
    s.pose(boule(84, "#5A1410", 0, 1.28), 10, 330, .3, "centre").pose(boule(46, "#E8705A", .4, .8), 10, 302, 0, "centre"); s.pose(teinter(prendre("fx-eclabousse", large=360), "#F08A1E", .92), 0, 0, .2)
    for x, y in ((-206, 400), (170, 500)): tiges(s, [[(x + 26, y), (x + 26, y + 96), (x + 62, y + 66)]], 12, 12, "#5A2E1C", 0); s.pose(boule(56, ROUILLE, .6, .8), x + 4, y - 8, 0, "centre")
    return s


def crocus(h, violet):
    """Un crocus et ses baguettes de safran, qui sortent toutes seules."""
    f = prendre("fleur-de-sel-en-bouton", haut=h); s = Scene(); t = teinter(f, "#5F8F3A", .92, .05); t.alpha_composite(rogner(teinter(f, violet, .9, .08), "ellipse", .07, -.05, .91, .655)); tiges(s, [[(0, h * .7), (x * h * .5, h * 1.02), (x * h, h * z)] for x, z in ((-.20, 1.16), (.02, 1.30), (.22, 1.18))], h * .035, h * .07, "#FF8A1A")
    return s.pose(t, 0, 0, 0)


def crocus_pocus():
    """Trois crocus violets ; leurs stigmates font des étincelles."""
    s = Scene(); s.pose(lueur(460, "#FFD66A", .8), 0, 400, 0, "centre").pose(prendre("fx-etoiles", large=440), 0, 300, 0).pose(crocus(270, "#8E52C8").rendu(), -140, 24, 0).pose(crocus(250, "#A463D6").rendu(), 146, 14, .2).pose(crocus(350, "#7B3FBE").rendu(), 0, 0, .35)
    return s.pose(teinter(prendre("touffe-herbe", large=360), "#5F8F3A", .5), 0, -30, .2)


def riz_jaune():
    """Une touffe de riz safran, les épis lourds ; en bas, un grain bien rond rit jaune."""
    e = tranche(prendre("meteo-riz", haut=760), .06, 0, 1, .56); a = np.asarray(e).copy(); h, sat, M = composer._tsv(a[..., :3].astype(np.float32)); a[..., 3] = np.where((sat < .40) & (np.arange(e.width)[None] < e.width * .36), 0, a[..., 3]); lab, n = composer.ndi.label(composer.ndi.binary_opening(a[..., 3] > 70, iterations=2)); k = composer.ndi.sum(lab > 0, lab, range(1, n + 1)); a[..., 3] = np.where(composer.ndi.binary_dilation(lab == 1 + int(np.argmax(k)), iterations=3), a[..., 3], 0); e = teinter(Image.fromarray(a, "RGBA"), "#FFBE1A", .8, .12)
    s = Scene(); s.pose(teinter(prendre("touffe-herbe", large=440), "#6F9A3C", .35), 0, 60, 0).pose(e, 0, 80, .35); s.pose(teinter(prendre("touffe-herbe", large=380), "#6F9A3C", .35, .05), 0, -14, .35); s.pose(prendre("i:graines", large=270, c1="#FFC52E"), 0, -28, .4)
    for x in (-24, 26): s.pose(boule(22, "#3A2010", .9), x, 104, 0, "centre")
    return s.pose(rogner(boule(64, "#7A2412", 0, .9), "rectangle", 0, .42, 1, 1), 1, 62, 0)


def rouille():
    """Un caillou nappé de rouille qui sèche, ses éclats d'ail, sa poudre au pied."""
    r = strates(prendre("rochers", haut=330), ["#B4451C", "#7E2D16", "#D9702A"], [.10, .04, .07], .03, .12, .88); s = Scene(); s.pose(napper(r, SAUCE, .24, .9, 5), 0, 0)
    for x, y, h in ((-104, 78, 96), (36, 176, 118)): s.pose(prendre("i:ail", haut=h, c1=AIL), x, y, .4)
    return s.pose(prendre("i:sable", large=230, c1="#F09A30"), 90, -24, .3)


def muret(g=4, ail=False):
    """Le muret du pays : des pierres couleur croûton, tartinées de rouille."""
    m = napper(teinter(prendre("mur-pierres"), "#E2A24A", .62, .06), SAUCE, .20, .8, g)
    if ail:
        for x, y in ((.30, .60), (.62, .40)): a = prendre("i:ail", haut=92, c1=AIL); m.alpha_composite(a, (round(m.width * x), round(m.height * y)))
    return m


def torche():
    """La torche du bayou : le fer a pris la couleur des algues, une tresse d'ail pend au bras."""
    t = prendre("torche"); f = teinter(t, "#5C7A3E", .72, .05); c = round(t.height * .40); o = t.copy(); o.paste(f.crop((0, c, t.width, t.height)), (0, c)); a = prendre("i:ail", haut=40, c1=AIL)
    for x, y in ((.30, .44), (.40, .52), (.33, .60)): o.alpha_composite(a, (round(o.width * x), round(o.height * y)))
    return o


def ronfleur():
    """Celui-là dort : bonnet, paupières closes, et la bulle au nez."""
    s = Scene(); s.pose(flaque(470, BOUILLON, 150), 0, -30, 0).pose(miche(), 0, 0); trogne(s, 4, 158, dort=True); s.pose(prendre("h:bonnet-avant", haut=230, c1="#4F7A8C", c2=AIL, angle=10), -70, 250, .4)
    return s.pose(taille(rogner(tranche(prendre("fx-bulles", large=440), .42, .34, .90, .77), "ellipse", .02, .02, .98, .98), .60), 116, 92, .15, "centre")


def roseau_gene():
    """Des roseaux où quelque chose vous regarde, très gêné."""
    r = prendre("roseaux", haut=560); s = Scene(); s.pose(r, 0, 0); s.pose(boule(280, "#2A2114", 0, .66).filter(ImageFilter.GaussianBlur(9)), 4, 190, 0, "centre")
    for x in (-46, 54): s.pose(boule(78, "#FFF6DC", .5), x, 200, .3, "centre").pose(boule(34, "#2B1A10", .9), x + 12, 186, 0, "centre")
    for x in (-92, 104): s.pose(lueur(96, "#FF6A4A", .95), x, 156, 0, "centre")
    h = regler(prendre("touffe-herbe", large=300), .82, 1.05)
    return s.pose(taille(h, 1.05, .74), -150, -12, .3).pose(taille(h, 1.0, .74), 156, -14, .3).pose(taille(h, .62, 1.1), 0, -26, .3)


RECETTES = {
    "bayou-baisse-cypres-de-chez-vous": cypres, "bayou-baisse-cypres-de-chez-vous~2": cypres_fourchette, "bayou-baisse-cypres-de-chez-vous~3": cypres_ventru,
    "bayou-baisse-paletuvier-a-l-etuvee": paletuvier, "bayou-baisse-paletuvier-a-l-etuvee~2": paletuvier_cocotte,
    "bayou-baisse-vieux-crouton": vieux_crouton, "bayou-baisse-vieux-crouton~2": quignon, "bayou-baisse-vieux-crouton~3": croutons_rouille,
    "bayou-baisse-nenu-phare": nenu_phare, "bayou-baisse-nenu-phare~2": nenu_bougie, "bayou-baisse-nenu-phare~3": nenu_ampoule,
    "bayou-baisse-moules-qui-baillent": moules, "bayou-baisse-moules-qui-baillent~2": moule_couchee,
    "bayou-baisse-maison-a-balconfits": maison, "bayou-baisse-bouton-de-fievre": bouton,
    "vive-voix": vive_voix, "crocus-pocus": crocus_pocus, "riz-jaune": riz_jaune, "rouille-sauvage": rouille,
    "bayou-baisse--mur-pierres": muret, "bayou-baisse--mur-pierres~2": lambda: muret(9, True), "bayou-baisse--torche": torche,
    "secret-bayou-baisse-ronfleur": ronfleur, "secret-bayou-baisse-roseau": roseau_gene
}
