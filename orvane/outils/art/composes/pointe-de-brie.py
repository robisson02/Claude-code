"""La Pointe de Brie : des falaises en croûte fleurie qui coulent au soleil, le bleu canard du port, l'orange des bouées."""
from composer import *
from composer import _rampe, _tsv


def _de(zone, *noms):
    """Emprunte les outils d'un autre pays."""
    s = importlib.util.spec_from_file_location("outils_" + zone.replace("-", "_"), os.path.join(ICI, "composes", zone + ".py")); m = importlib.util.module_from_spec(s); s.loader.exec_module(m); return [getattr(m, n) for n in noms]


OEIL, ecran, pt, alea, bruit, seuil, bloc, bille, rondin, boudin, anneau, fondre, unir, creuser, limiter, pivoter, bosseler, chaine, sculpter, socle, fini, filet, paille, veines, cadrer, eclat = _de("pres-sales", *"OEIL ecran pt alea bruit seuil bloc bille rondin boudin anneau fondre unir creuser limiter pivoter bosseler chaine sculpter socle fini filet paille veines cadrer eclat".split())
CROUTE, PATE, MIEL, CANARD, ORANGE, CREME, NUIT, LAITON, BOIS, CORDE, LUEUR = "#FFF7E4", "#F6CE6A", "#D99A34", "#2F7F86", "#F08A3C", "#FBF1DC", "#3B4A63", "#E3AC48", "#A98458", "#D6B47A", "#FFDD90"


# ---------------------------------------------------------------------------------------------------------------------
# Le brie
# ---------------------------------------------------------------------------------------------------------------------
def secteur(R, h, demi, coule=0, r=7, k=0):
    """Une part de meule posée à plat : la pointe à l'origine, ouverte vers +x, demi : la moitié de son angle. coule : de combien la pâte déborde de la coupe."""
    d = math.radians(demi); C, S = math.cos(d), math.sin(d)
    def f(x, y, z):
        g = coule * np.sin(np.clip((z - 7) / (h - 14), 0, 1) ** .62 * math.pi) * (.75 + .30 * bruit(x, np.sign(y) * 40, 0 * z, 24, k)) if coule else 0
        q = [np.abs(y) * C - x * S + r - g, np.hypot(x, y) - R + r, np.abs(z - h / 2) - h / 2 + r]; return (np.sqrt(sum(np.maximum(v, 0) ** 2 for v in q)) + np.minimum(np.maximum.reduce(q), 0) - r) * (.85 if coule else .95)
    return f
def brie(f, R, h, k=0):
    """Une pièce de brie : croûte fleurie dessus, dessous et autour, pâte dorée partout où l'on a coupé. f : sa forme, à plat, la meule centrée sur l'origine."""
    e = lambda x, y, z: np.minimum(np.minimum(z, h - z), R - np.hypot(x, y)) + 1.4 * bruit(x, y, z, 11, k); raies = lambda x, y, z: np.sin((x * .8 + y * .6) / 4.6)
    return bosseler(f, 1.5, 26, k), [PATE, ("#FFEBB4", lambda x, y, z: seuil(bruit(x, y, z, 30, k + 2), .3, 1.) * .8), (MIEL, lambda x, y, z: seuil(-np.abs(e(x, y, z) - 11), -3, 3) * .6), (CROUTE, lambda x, y, z: seuil(8 - e(x, y, z), 0, 1.5)), ("#EBD9AE", lambda x, y, z: seuil(8 - e(x, y, z), 0, 1.5) * seuil(bruit(x, y, z, 17, k + 5), 1., .9) * .7)], .30, (lambda x, y, z: np.where(e(x, y, z) < 8, .80 + .13 * raies(x, y, z) + .07 * bruit(x, y, z, 5, k), .85 + .10 * bruit(x, y, z, 16, k)), 4, .2)


def placer(piece, d=(0, 0, 0), *tours):
    """Tourne une pièce (angle, axe)… puis la porte en d, avec ses couleurs et sa matière."""
    def T(f):
        for a, axe in tours: f = pivoter(f, a, axe)
        return lambda x, y, z: f(x - d[0], y - d[1], z - d[2])
    f, C, *r = piece; C = C if isinstance(C, list) else [C]; return (T(f), [C[0]] + [(q, T(w)) for q, w in C[1:]], *r[:1], *[(T(m[0]), m[1], m[2]) for m in r[1:]])
def debout(piece, R, h):
    """La même part dressée sur son talon, la pointe en l'air, la croûte tournée vers y."""
    T = lambda f: lambda x, y, z: f(R - z, x, y + h / 2); f, C, *r = piece; return (T(f), [C[0]] + [(q, T(w)) for q, w in C[1:]], *r[:1], *[(T(m[0]), m[1], m[2]) for m in r[1:]])


def coulee(*l, k=9):
    """De la pâte qui coule : [(départ, longueur, grosseur)…], tout fondu ensemble."""
    b = []
    for (x, y, z), L, r in l: b += [boudin((x, y, z), (x, y, z - L), r * .8, r), bille((x, y, z - L), (r * 1.25, r * 1.25, r * 1.35))]
    return fondre(k, *b), [PATE, ("#FCE7AE", lambda x, y, z: seuil(bruit(x, y, z, 22), .5, .9) * .7)], .75
def fondu(R, h, *l):
    """Un dessus de meule qui fond : une nappe, et des coulures [(angle, longueur)…]."""
    b = [bille((0, 0, h - 1), (R * .98, R * .98, 7))]
    for a, L in l: a = math.radians(a); x, y = R * 1.01 * math.cos(a), R * 1.01 * math.sin(a); b += [boudin((x * .93, y * .93, h), (x, y, h - 7), 7, 7), boudin((x, y, h - 7), (x, y, h - L), 7, 8), bille((x, y, h - L), (9.5, 9.5, 11))]
    return fondre(9, *b), [PATE, ("#FCE7AE", lambda x, y, z: seuil(bruit(x, y, z, 22), .5, .9) * .7)], .75
def mare(x, y, a, b, h=9): return bosseler(bille((x, y, 0), (a, b, h)), 1.5, 24), [PATE, ("#FCE7AE", lambda X, Y, Z: seuil(bruit(X, Y, Z, 22), .5, .9) * .7)], .8


# ---------------------------------------------------------------------------------------------------------------------
# Le bric-à-brac
# ---------------------------------------------------------------------------------------------------------------------
def rame(a, b, l=46, w=19, c=BOIS, bout=ORANGE):
    """Un aviron : le manche de a à b, la pale au bout de b, à plat vers nous."""
    a, b = np.array(a, float), np.array(b, float); L = (b - a) / np.linalg.norm(b - a); n2 = OEIL - (OEIL @ L) * L; n2 = n2 / np.linalg.norm(n2); n1 = np.cross(L, n2); o = b + L * l * .8
    def pale(x, y, z): d = [x - o[0], y - o[1], z - o[2]]; q = [sum(v * k for v, k in zip(d, n)) / e for n, e in ((L, l), (n1, w), (n2, 6))]; r = np.sqrt(sum(v * v for v in q)); return r * (r - 1) / np.maximum(np.sqrt(sum((v / e) ** 2 for v, e in zip(q, (l, w, 6)))), 1e-4) * .8
    return [(boudin(a, b, 6.5, 6), c, .2, (veines("", 2, 3), 3, .35)), (pale, [c, (bout, lambda x, y, z: 1. * (((x - o[0]) * L[0] + (y - o[1]) * L[1] + (z - o[2]) * L[2]) > l * .1))], .3)]
def bouee(c, R, r, axe=1, *tours):
    """Une bouée de sauvetage orange et crème."""
    i, j = [k for k in range(3) if k != axe]; o = (0, 0, 0); return placer((anneau(o, R, r, axe), [ORANGE, (CREME, lambda *p: 1. * (np.abs(((np.arctan2(p[j], p[i]) / 6.2832 * 4 + .5) % 1) - .5) < .17))], .45), c, *tours)
def cordage(x, y, R=34, n=4, r=7): return (unir(*[anneau((x + 2 * (-1) ** i, y + (-1) ** (i // 2), r + i * r * 1.55), R - i * .8, r) for i in range(n)]), CORDE, .05, (lambda X, Y, Z: np.abs(np.sin(np.arctan2(Y - y, X - x) * R / 5.4 + Z * .45)), 5, .55))
def parasol(a, b, R=92, h=46, n=8):
    """Un parasol planté de a vers b (son sommet)."""
    a, b = np.array(a, float), np.array(b, float); L = (b - a) / np.linalg.norm(b - a); u = np.cross(L, (.3, -.8, .2)); u /= np.linalg.norm(u); v = np.cross(L, u)
    P = lambda f: lambda x, y, z: (lambda d: f(sum(i * k for i, k in zip(d, u)), sum(i * k for i, k in zip(d, v)), sum(i * k for i, k in zip(d, L))))((x - b[0], y - b[1], z - b[2])); A = lambda x, y: (np.arctan2(y, x) / 6.2832 * n) % 1
    toile = P(lambda x, y, z: np.abs(z + h * (np.hypot(x, y) / R) ** 1.8 + 5 * np.cos((A(x, y) - .5) * 6.2832) * (np.hypot(x, y) / R) ** 2 * -1) * .55 - 2.6); bord = P(lambda x, y, z: np.hypot(x, y) - R - 5 * np.sin(A(x, y) * 3.1416))
    return [(boudin(a, b + L * 12, 5), CREME, .4), (lambda x, y, z: np.maximum(toile(x, y, z), bord(x, y, z) * .7), [ORANGE, (CREME, P(lambda x, y, z: 1. * ((np.arctan2(y, x) / 6.2832 * n / 2) % 1 < .5)))], .18), (bille(b + L * 14, 8), CANARD, .9)]


def modeler(s, p, zone, graine=1): return sculpter(s, p, zone, graine=graine, grain=.045, clair=.24)


def brie_a_brac():
    """Un morceau de falaise tombé la pointe en l'air : une bouée s'y est enfilée, la rame est restée dedans."""
    s = socle(58); R, h = 326, 74; p = [placer(debout(brie(secteur(R, h, 23, 13), R, h, 1), R, h), (-30, -30, -14), (5, 1), (-74, 2))]
    p += [placer(brie(secteur(176, 78, 27, 15, k=2), 176, 78, 2), (112, 76, 0), (232, 2)), placer(brie(secteur(96, 50, 30, 9, k=4), 96, 50, 4), (-56, 176, 0), (-6, 0), (262, 2))]
    p += [mare(56, 108, 96, 60, 13)]
    p += rame((-30, 24, 150), (-150, 74, 300)) + [bouee((-32, -28, 262), 50, 16, 2, (10, 1), (8, 0)), cordage(34, 148, 34, 3)]
    modeler(s, p, (-240, 240, -140, 400)); return fini(s)


def ancre(c, h, *tours):
    """Une ancre de h pixels, debout dans le plan x-z."""
    r = h * .40; arc = [(r * math.sin(a), 0, r * (1 - math.cos(a)) + 6) for a in np.linspace(-1.25, 1.25, 9)]; d = unir(boudin((0, 0, 6), (0, 0, h * .86), 6.5, 5), chaine(arc, [4, 6, 7, 7.5, 8, 7.5, 7, 6, 4], 4), boudin((-h * .24, 0, h * .74), (h * .24, 0, h * .74), 5), anneau((0, 0, h * .95), h * .085, 4, 1), *[bille((q * r * .93, 0, r * .72), (13, 6, 15)) for q in (-1, 1)]); return placer((d, NUIT, .7), c, *tours)
def bottes(x, y, h=58, c=CANARD):
    """Une paire de bottes de pêcheur, oubliée là."""
    b = lambda u, v: [(creuser(fondre(12, boudin((u, v, 14), (u, v, h), 14, 15), boudin((u, v, 11), (u + 4, v + 26, 10), 13, 11)), rondin((u, v, h + 14), 11, 14, 2)), [c, (CREME, lambda X, Y, Z: 1. * (Z < 5))], .7), (anneau((u, v, h + 9), 14, 3), ORANGE, .5)]; return b(x, y) + b(x + 34, y - 10)
def tonnelet(c, R, h, *tours): return placer((lambda x, y, z: (np.hypot(x, y) - R * (1 - .22 * (z / h) ** 2)) * .8 if 0 else np.maximum((np.hypot(x, y) - R * (1.08 - .24 * (z / h) ** 2)) * .8, np.abs(z) - h), [BOIS, (CANARD, lambda x, y, z: 1. * (np.abs(np.abs(z) - h * .62) < h * .13)), ("#7C5A38", lambda x, y, z: (np.abs(z) >= h - 1.5) * .5)], .2, (lambda x, y, z: np.clip(.4 + 6 * np.abs((np.arctan2(y, x) / 6.2832 * 14) % 1 - .5) * .5 + .2 * bruit(x, y, z, (6, 6, 40)), 0, 1), 4, .4)), c, *tours)


def brie_a_brac_etal():
    """Deux meules entamées, empilées comme dans une cave, avec le parasol, l'ancre et les bottes de quelqu'un."""
    s = socle(62); p = [placer(brie(secteur(116, 80, 138, 13, k=6), 116, 80, 6), (0, 0, 0), (222, 2)), placer(brie(secteur(82, 58, 152, 9, k=7), 82, 58, 7), (-14, -12, 79), (3, 0), (196, 2)), mare(76, 86, 70, 58, 12)]
    p += parasol((-20, -24, 120), (8, -62, 292), 100, 44) + [ancre((-52, 138, 0), 158, (14, 1), (12, 0), (-52, 2))] + bottes(104, 52)
    modeler(s, p, (-240, 240, -140, 400), 2); return fini(s)


def brie_a_brac_arche():
    """L'arche de la falaise : une meule plantée debout, mangée au milieu, avec la lanterne du gardien et son carré d'herbe."""
    s = socle(44); R, h, cz = 150, 88, 100; plat = lambda f: lambda x, y, z: f(x, z - cz, h / 2 - y); trou = lambda x, y, z: np.minimum(np.hypot(x - 10, y + 22) - 60, np.maximum(np.abs(x - 10) - 60, y + 22)); forme = lambda x, y, z: np.maximum(np.maximum(rondin((0, 0, h / 2), R, h / 2, 9)(x, y, z), -y - cz), -(trou(x, y, z) + 10 * np.sin(np.clip(z / h, 0, 1) * math.pi) * (.8 + .4 * bruit(x, y, 0 * z, 26, 3))))
    f, C, *r = brie(forme, R, h, 8); p = [(plat(f), [C[0]] + [(q, plat(w)) for q, w in C[1:]], r[0], (plat(r[1][0]), 4, .2)), mare(10, 56, 80, 54, 10), coulee(((-34, 4, 122), 22, 9), ((52, 10, 118), 34, 9), ((66, 0, 98), 18, 8))]
    p += [(boudin((6, 34, 142), (6, 34, 112), 2.2), CORDE, .1), (unir(rondin((6, 34, 108), 17, 6, 3), rondin((6, 34, 60), 19, 6, 3), bille((6, 34, 116), 7), *[boudin((6 + 16 * math.cos(a), 34 + 16 * math.sin(a), 62), (6 + 16 * math.cos(a), 34 + 16 * math.sin(a), 106), 2.2) for a in np.linspace(.3, 6.6, 6)[:5]]), CANARD, .6), (bille((6, 34, 84), (13, 13, 18)), LUEUR, .5), tonnelet((-58, 112, 42), 34, 42), bouee((112, 74, 40), 41, 15, 0, (24, 1), (34, 2))]
    p += [(bosseler(limiter(bille((0, 0, cz + R - 26), (92, 44, 36)), lambda x, y, z: cz + np.sqrt(np.maximum(R * R - x * x, 0)) - z - 5 - 5 * np.sin(x / 7)), 5, (5, 5, 14)), ["#8FB05E", ("#C3D685", lambda x, y, z: seuil(bruit(x, y, z, (4, 4, 20)), .5, .6))], .05, (veines("", 2), 6, .5))]
    modeler(s, p, (-240, 240, -120, 330), 3); u, v = ecran(6, 34, 84); s.pose(lueur(130, LUEUR, .55), u, v, 0, "centre"); return fini(s)


def casier_cellule():
    """Un homard en cellule : pyjama rayé, pinces aux barreaux, boulet au pied."""
    s = socle(52); R, h = 80, 204; osier = "#6E4E33"; A = [math.radians(45 + k * d) for d in (23, 51, 79, 107, 135, 163) for k in (-1, 1)]; P = lambda a, r, z: (r * math.cos(a), r * math.sin(a), z); tresse = (lambda x, y, z: np.abs(np.sin(np.arctan2(y, x) * 26 + np.floor(z / 7) * 1.57)), 4, .5)
    p = [(rondin((0, 0, 9), R + 8, 10, 5), osier, .1, tresse), (unir(*[chaine([P(a, R, 12), P(a, R, h), P(a, R * .72, h + 42), P(a, 8, h + 62)], (5, 5, 4.6, 4.4), 6) for a in A]), osier, .15), (unir(anneau((0, 0, 74), R + 1, 6), anneau((0, 0, h), R + 2, 7), anneau((0, 0, h + 42), R * .72, 5)), CORDE, .05, (lambda x, y, z: np.abs(np.sin(np.arctan2(y, x) * 22 + z * .4)), 4, .5)), (unir(bille((0, 0, h + 64), 13), anneau((0, 0, h + 86), 13, 4, 1)), LAITON, .9)]
    H = "#E2602B"; f = lambda u, v, w: pt(u, v, w); corps = fondre(16, boudin((-4, -4, 34), (0, 0, 92), 31, 26), bille((6, 6, 116), (27, 27, 24))); p += [(corps, [H, (CREME, lambda x, y, z: seuil(94 - z, 0, 2)), (NUIT, lambda x, y, z: seuil(94 - z, 0, 2) * (np.sin((z + 4) / 4.6) > .1))], .5)]
    E = ecran(6, 6, 116)
    for k in (-1, 1):
        g = math.radians(45 - k * 48); m = P(g, R + 6, 104); q = ecran(*m); d = m[0] + m[1]; p += [(fondre(8, boudin(pt(k * 20, E[1] - 34, 34), m, 9, 10), bille(pt(q[0] + k * 2, q[1] + 20, d + 16), (19, 19, 25)), boudin(pt(q[0] - k * 20, q[1] + 8, d + 14), pt(q[0] - k * 25, q[1] + 38, d + 18), 9, 6)), [H, ("#F6A35C", lambda x, y, z: seuil(bruit(x, y, z, 16), .8, .6) * .6)], .8)]
        p += [(bille(pt(E[0] + k * 11, E[1] + 12, 62), 11), "#FFFDF4", .9), (bille(pt(E[0] + k * 9, E[1] + 13, 78), 5.4), "#231B1A", 1.)]
    v = P(math.radians(76), R + 11, 60); p += [placer((bloc((0, 0, 0), (19, 8, 17), 6), LAITON, .9), v, (-14, 2)), placer((limiter(anneau((0, 0, 14), 11, 4, 1), lambda x, y, z: 12 - z), "#C9CDD0", 1.), v, (-14, 2)), placer((unir(rondin((0, 8, 2), 4, 2, 1, 1), bloc((0, 8, -5), (1.8, 2, 6), 1)), NUIT, 0), v, (-14, 2))]
    b = (104, 74, 30); p += [(bille(b, 31), NUIT, 1.), (unir(*[anneau((78 - 9 * i + (i > 3) * 2, 104 - 1.5 * i, 7 + 3 * (i % 2)), 7, 2.6, 2 if i % 2 else 1) for i in range(7)]), "#8B95A0", .9)]
    modeler(s, p, (-190, 190, -130, 340), 4)
    for k in (-1, 1): filet(s, [(E[0] + k * 15, E[1] + 20), (E[0] + k * 34, E[1] + 84), (E[0] + k * 70, E[1] + 146), (E[0] + k * 116, E[1] + 142)], H, 5, 2, .15)
    filet(s, [(E[0] - 9, E[1] - 14), (E[0], E[1] - 9), (E[0] + 9, E[1] - 14)], "#5A2214", 3.4, ombre=0); return fini(s)


def casier_juge():
    """Le casier judiciaire et son juge : un crabe en perruque, le marteau levé. Silence dans la bourriche !"""
    s = socle(54); L, R, z0 = 96, 66, 14; osier = "#6E4E33"; H = "#E2602B"; A = lambda y, z: np.arctan2(z - z0, y); sol = lambda x, y, z: z0 - 2 - z
    filet_ = lambda x, y, z: np.maximum(seuil(np.abs(np.sin((x + A(y, z) * R) / 8.5)), .965, .05), seuil(np.abs(np.sin((x - A(y, z) * R) / 8.5)), .965, .05)); bout = lambda x, y, z: np.maximum(seuil(np.abs(np.sin((y + z) / 8.5)), .965, .05), seuil(np.abs(np.sin((y - z) / 8.5)), .965, .05))
    p = [(limiter(rondin((0, 0, z0), R - 7, L - 5, 3, 0), sol), ["#33241D", (ORANGE, lambda x, y, z: np.where(np.abs(x) > L - 7, bout(x, y, z), filet_(x, y, z)))], .1), (bloc((0, 0, 7), (L + 8, R + 8, 8), 4), BOIS, .1, (veines("", 0, 1), 4, .4))]
    p += [(limiter(unir(*[anneau((x, 0, z0), R, 7, 0) for x in (-L, 0, L)]), sol), osier, .15, (lambda x, y, z: np.abs(np.sin(A(y, z) * 13 + x * .4)), 4, .5)), (unir(*[boudin((-L, R * math.cos(q), z0 + R * math.sin(q)), (L, R * math.cos(q), z0 + R * math.sin(q)), 4.6) for q in np.linspace(.35, 2.79, 6)]), osier, .15)]
    zc = z0 + R + 26; tourne = lambda f: pivoter(f, 45); C = ecran(0, 0, zc); q = lambda u, v, w=0: pt(C[0] + u, C[1] + v, w); carapace = [H, ("#F7B27A", lambda x, y, z: seuil(zc - 10 - z, 0, 10) * .8), ("#B8401C", lambda x, y, z: seuil(bruit(x, y, z, 11), 1., .5) * .6)]
    p += [(fondre(10, tourne(bille((0, 0, zc), (44, 62, 29)))), carapace, .8), (unir(*[chaine([q(k * 44, -8, 30 + 10 * i), q(k * (72 + 5 * i), 6 - 12 * i, 44 + 16 * i), q(k * (80 + 6 * i), -26 - 12 * i, 52 + 18 * i)], (7, 6, 3), 5) for k in (-1, 1) for i in range(3)]), H, .8)]
    boucles = lambda x, y, z: np.abs(np.sin(np.hypot(y - x, 0) * .16)) * .5 + .5 * np.abs(np.sin(z * .34)); p += [(bosseler(tourne(bille((-4, 0, zc + 20), (38, 47, 24))), 2, 9), "#FFFBF0", .1, (boucles, 7, .4))] + [(unir(*[bille(q(k * (44 - 2 * i), 8 - 14 * i, 40 + 6 * i), (10, 10, 8.5)) for i in range(4)]), "#FFFBF0", .1, (lambda x, y, z: np.abs(np.sin((x - y) * .3)), 4, .3)) for k in (-1, 1)]
    for k in (-1, 1): p += [(boudin(q(k * 15, 4, 50), q(k * 17, 36, 62), 5), H, .6), (bille(q(k * 17, 40, 64), 12), "#FFFDF4", .9), (bille(q(k * 14, 39, 88), 5.6), "#231B1A", 1.), (boudin(q(k * 5, 46, 90), q(k * 27, 56, 86), 4.4), "#B8401C", .5)]
    p += [(fondre(9, chaine([q(50, 2, 40), q(80, 14, 50), q(92, 44, 50)], (10, 9, 10), 6), bille(q(97, 66, 54), (21, 21, 24)), boudin(q(78, 66, 56), q(80, 92, 58), 9, 6), boudin(q(104, 76, 56), q(100, 100, 58), 11, 6)), carapace[:1], .9), (boudin(q(76, 74, 74), q(128, 112, 74), 5.5), "#B07A43", .3), (boudin(q(112, 132, 74), q(142, 92, 74), 16), "#B07A43", .3), (unir(*[boudin(q(118 + i, 124 - i * 1.33, 74), q(121 + i, 120 - i * 1.33, 74), 17.4) for i in (0, 15)]), LAITON, .9)]
    p += [(fondre(9, chaine([q(-50, -2, 40), q(-84, 8, 56), q(-94, -14, 70)], (10, 9, 10), 6), bille(q(-98, -30, 78), (22, 22, 22)), boudin(q(-114, -34, 80), q(-122, -56, 90), 10, 6), boudin(q(-90, -44, 84), q(-98, -64, 94), 9, 5)), carapace[:1], .9)]
    v = (22, R + 8, 40); p += [placer((bloc((0, 0, 0), (17, 8, 15), 5), LAITON, .9), v), placer((limiter(anneau((0, 0, 12), 10, 4, 1), lambda x, y, z: 10 - z), "#C9CDD0", 1.), v), placer((unir(rondin((0, 8, 2), 4, 2, 1, 1), bloc((0, 8, -4), (1.8, 2, 5), 1)), NUIT, 0), v)]
    modeler(s, p, (-200, 200, -130, 280), 6); filet(s, [(C[0] - 12, C[1] - 13), (C[0], C[1] - 7), (C[0] + 12, C[1] - 13)], "#5A2214", 4, ombre=0); return fini(s)


def coq_en_pate():
    """Comme un coq en pâte : bien au chaud dans sa coque dorée, il fait la cheminée."""
    s = socle(44); a, b, c = 156, 84, 74; dome = bille((0, 0, 6), (a, b, c)); e = lambda x, y: (np.hypot(x / a, y / b) - 1) * b; crans = lambda x, y, z: .5 + .5 * np.sin(np.arctan2(y / b, x / a) * 34); cuit = [("#C27A2C", lambda x, y, z: seuil(bruit(x, y, z, 30) + (z - 40) / 40, 1.0, 1.2) * .8), ("#F8D694", lambda x, y, z: seuil(bruit(x, y, z, 12, 3), 1.0, .6) * .6)]
    p = [(limiter(bosseler(dome, 2.4, 20), lambda x, y, z: -z), ["#E9A94E"] + cuit, .55, (lambda x, y, z: np.clip(5 * np.minimum(np.abs(((x + y) / 34) % 1 - .5), np.abs(((x - y) / 34) % 1 - .5)), 0, 1), 5, .25)), (lambda x, y, z: (np.hypot(e(x, y) - 4, z - 9) - 11 - 3 * crans(x, y, z)) * .7, ["#F0B75E"] + cuit, .5), (lambda x, y, z: (np.hypot(y, dome(x, y, z)) - 7.5 - 3 * np.sin(np.arctan2((z - 6) / c, x / a) * 22)) * .7 + 900 * (z < 14), ["#F3BF69"] + cuit, .5)]
    q = (-6, 8); T = lambda u, v, w=0: (q[0] + pt(u, v, w)[0], q[1] + pt(u, v, w)[1], pt(u, v, w)[2]); blanc = "#FFFAEE"; p += [(anneau((q[0], q[1], 80), 32, 9), ["#F0B75E"] + cuit, .5)]
    p += [(fondre(18, boudin((q[0], q[1], 66), T(-4, 134), 31, 19), bille(T(-10, 158), 23)), [blanc, (CANARD, lambda x, y, z: 1. * (np.abs(z - 104 - 3 * np.sin(np.arctan2(y - q[1], x - q[0]) * 6)) < 5))], 1.), (fondre(6, *[bille(T(-14 + 13 * i, 184 + (0, 7, 1)[i]), (10, 10, 13)) for i in range(3)]), "#E24E2A", .9), (boudin(T(-28, 156, 14), T(-54, 152, 22), 9, 2), ORANGE, .9), (fondre(4, bille(T(-24, 136, 24), (7, 7, 12)), bille(T(-14, 134, 30), (6, 6, 11))), "#E24E2A", .9), (bille(T(-15, 162, 42), 4.6), "#231B1A", 1.)]
    p += [(chaine([T(22 + 4 * i, 92 + 4 * i, -10), T(48 + 7 * i, 132 + 10 * i, -10), T(74 + 5 * i, 128 + 22 * i, -10), T(84 + 2 * i, 104 + 26 * i, -10)], (11, 11, 9, 5), 8), (CANARD, ORANGE, "#4FA3A8")[i], .9) for i in (2, 1, 0)]
    modeler(s, p, (-220, 220, -120, 260), 5)
    for h, u, v in ((52, -70, 150), (42, -92, 184), (30, -106, 214)): s.pose(teinter(prendre("fx-farine", haut=h), "#FFFDF6", .8), u, v, 0)
    return fini(s)


def debrie_grignote():
    """Une part grignotée, ses miettes roulées par la mer et un coquillage."""
    s = socle(24, 500, 400); f = secteur(118, 46, 30, 8, k=9); croc = lambda x, y, z: np.minimum.reduce([np.hypot(x - 6 - 15 * i, y - 2 + 13 * ((i + 1) % 2)) - 15 for i in range(3)]); p = [placer(brie(creuser(f, croc), 118, 46, 9), (62, 26, 0), (212, 2))]
    p += [(bosseler(bille((x, y, r * .7), (r, r, r * .8)), 2, 14, i), [PATE if i % 2 else CROUTE, ("#EBD9AE", lambda X, Y, Z: seuil(bruit(X, Y, Z, 12, 3), .8, .8) * .7)], .2) for i, (x, y, r) in enumerate(((78, 62, 17), (104, 30, 13), (-62, 78, 19), (30, 96, 14), (-26, 104, 9)))]
    modeler(s, p, (-160, 160, -80, 130), 6); s.pose(prendre("i:coquillage", large=40, c1="#F6B58A", c2=CANARD, angle=-20), 74, -44, .3); return fini(s)


def algue_geometre():
    """L'algue-èbre a révisé : un escalier, un ressort, un éclair, et ses flotteurs enfilés comme sur un boulier."""
    s = Scene(560, 460); V, C = "#4E8A4A", "#7DB15A"; a = np.linspace(0, 9 * math.pi, 46); [filet(s, [(x, -14), (x * .6, 20), (x * .2, 46)], "#3F7446", 13, 10) for x in (-24, 26)]
    filet(s, [(x, y) for i in range(5) for x, y in ((-34 - 24 * i, -10 + 40 * i), (-34 - 24 * i, 12 + 40 * i), (-38 - 24 * i, 27 + 40 * i), (-54 - 24 * i, 29 + 40 * i))][:-1], C, 18, 9, .3); filet(s, [(40, -12), (92, 26), (62, 58), (118, 92), (88, 124), (146, 158), (128, 188)], C, 19, 8, .3)
    for i in range(9): filet(s, [((38 - 3.2 * (k / 5)) * math.cos(k), 34 + k * 6.0 + 9 * math.sin(k)) for k in np.linspace(i * math.pi, (i + 1) * math.pi, 7)], V if i % 2 else "#6BA456", 15 - i, 14 - i, .3)
    for x, y in ((-46, 28), (-70, 68), (-94, 108), (-118, 148), (88, 30), (66, 56), (112, 93), (92, 122)): s.pose(boule(17, "#E8B54A", .9), x, y, .3, "centre")
    for x, L in ((-40, 64), (6, 80), (52, 62)): s.pose(teinter(prendre("cailloux-fougere", large=L), "#D8C8A4", .5), x, -20, .2)
    return s


# ---------------------------------------------------------------------------------------------------------------------
# Port-Tion
# ---------------------------------------------------------------------------------------------------------------------
def fenetre(x, y, z, r, volets=True, c=ORANGE, cadre=CREME):
    """Une fenêtre ronde allumée dans un mur qui regarde vers y, et ses deux volets."""
    o = [(creuser(rondin((x, y, z), r + 9, 9, 4, 1), rondin((x, y, z), r - 1, 40, 1, 1)), cadre, .3), (rondin((x, y, z), r, 4, 1, 1), [LUEUR, (NUIT, lambda X, Y, Z: 1. * (np.minimum(np.abs(X - x), np.abs(Z - z)) < 2.6))], .6)]
    if volets: o += [(limiter(rondin((x + k * (r + 12), y - 1, z), r + 7, 7, 3, 1), lambda X, Y, Z, k=k: k * (x + k * (r + 14) - X)), c, .2, (lambda X, Y, Z: np.clip(np.abs((Z / 9) % 1 - .5) * 6, 0, 1), 4, .4)) for k in (-1, 1)]
    return o
def porte(x, y, l=38, h=118, c=CANARD): A = lambda l, h, b=-2: lambda X, Y, Z: np.maximum(np.maximum(np.abs(X - x) - l, b - Z), np.hypot(X - x, np.maximum(Z - h + l, 0)) - l); return [(lambda X, Y, Z: np.maximum(A(l, h)(X, Y, Z), np.abs(Y - y) - 6), c, .3, (lambda X, Y, Z: np.clip(np.abs(((X - x) / 16) % 1 - .5) * 8, 0, 1), 3, .5)), (lambda X, Y, Z: np.maximum(np.maximum(A(l + 11, h + 11)(X, Y, Z), np.abs(Y - y) - 11), -A(l, h, -99)(X, Y, Z)), CREME, .2), (bille((x + l * .6, y + 9, h * .42), 6), LAITON, 1.), (bloc((x, y + 22, 3), (l + 20, 20, 7), 4), "#D9CBAA", .1)]
def pot(x, y, r=24, c=ORANGE):
    """Un pot d'osier et ses pissenlits de mer."""
    return [(lambda X, Y, Z: np.maximum((np.hypot(X - x, Y - y) - r * (.78 + .22 * Z / 40)) * .9, np.maximum(Z - 42, -Z)), "#B98A52", .08, (lambda X, Y, Z: np.abs(np.sin(np.arctan2(Y - y, X - x) * 9 + np.floor(Z / 7) * 1.57)) * np.abs(np.sin(Z / 7 * math.pi)) ** .4, 5, .55)), (bosseler(bille((x, y, 54), (r * 1.15, r * 1.15, r * .95)), 4, 9), ["#6FA05A", ("#B7D07A", lambda X, Y, Z: seuil(bruit(X, Y, Z, 6), .6, .6))], .1)] + [(bille((x + r * .9 * math.cos(a), y + r * .9 * math.sin(a), 58 + 10 * math.sin(3 * a)), 7), c, .3) for a in (.2, 1., 1.8, 2.6, -.5)]
def paillon(l, p, z=0): return (bosseler(bloc((0, 0, z + 5), (l, p, 7), 5), 2, 20), ["#E2C071", ("#F6E3A4", lambda x, y, zz: seuil(paille(x, y, 5, 60)[1], .4, .1)), ("#B08E42", lambda x, y, zz: seuil(-paille(x, y, 5, 60)[1], .5, .1))], .05, (lambda x, y, zz: paille(x, y, 5, 60)[0], 6, .5))   # la paille de seigle où l'on pose les fromages
def cheminee(x, y, z0, z1, r=20): return [(rondin((x, y, (z0 + z1) / 2), r, (z1 - z0) / 2, 4), "#D2A56C", .08, (lambda X, Y, Z: np.clip(.8 - .8 * seuil(bruit(X, Y, Z, 7), 1., .4), 0, 1), 4, .4)), (rondin((x, y, z1 - 4), r + 4, 9, 4), CANARD, .5), (rondin((x, y, z1 + 5), r - 6, 3, 1), "#2A2220", 0)]
def fumee(s, x, y, k=1.):
    for h, u, v in ((92, 0, 0), (76, 24, 62), (54, 36, 116)): s.pose(teinter(prendre("fx-farine", haut=round(h * k)), "#FBF4E4", .7), x + u * k, y + v * k, 0)


def portion():
    """Une part de brie sur son talon : la croûte fait la façade, la pâte fait le toit, et au soleil le toit descend."""
    s = socle(104, 1100, 1100); R, h, d = 500, 200, 26; f = secteur(R, h, d, 12, 9); y = h / 2; Z = -58; q = math.radians(d); zone = (-300, 330, -170, 470); w = lambda z: (R + Z - z) * math.tan(q)
    c = placer(debout(brie(f, R, h, 10), R, h), (0, 0, Z)); corps = (limiter(c[0], lambda X, Y, z: -z), *c[1:]); bout = lambda k, z, g=0: (k * (w(z) - g), y + 1, z)
    bords = fondre(16, *[boudin(bout(k, 26, 4), (0, y + 1, R + Z - 16), 12, 10) for k in (-1, 1)], *[boudin(bout(k, z, 7), (bout(k, z, 7)[0], y + 5, z - L), 10, 9) for k, z, L in ((-1, 96, 34), (-1, 168, 66), (-1, 226, 36), (-1, 304, 52), (1, 74, 30), (1, 140, 58), (1, 214, 82), (1, 282, 34), (1, 344, 40))])
    flanc = fondre(26, *[bille((w(12) + 4, t, 10), (r, r * 1.3, r * .8)) for t, r in ((-86, 24), (-48, 33), (-4, 27), (40, 36), (80, 27))])
    p = [corps, (bords, [PATE, ("#FCE7AE", lambda X, Y, z: seuil(bruit(X, Y, z, 22), .5, .9) * .7)], .7), (flanc, [PATE, ("#FCE7AE", lambda X, Y, z: seuil(bruit(X, Y, z, 22), .5, .9) * .7)], .6), paillon(232, 142)] + porte(-4, y, 40, 124) + fenetre(-124, y, 74, 23, False) + fenetre(118, y, 74, 23, False) + fenetre(0, y, 226, 34) + cheminee(62, 6, 260, 420, 23) + pot(-76, y + 38, 22) + pot(74, y + 38, 20, CREME)
    modeler(s, p, zone, 7); x, y = ecran(62, 6, 428); fumee(s, x + 6, y, .9); return fini(s)


def portion_meule():
    """La maison du fromager : une meule où il manque une part. La part manquante, c'est l'entrée."""
    s = socle(112, 1100, 1100); R, h = 196, 128; zone = (-300, 330, -170, 460); a = placer(brie(secteur(R, h, 142, 14, k=11), R, h, 11), (0, 0, 10), (225, 2)); b = placer(brie(rondin((0, 0, 43), 118, 43, 10), 118, 86, 12), (-34, -34, 136)); r0 = lambda ang, R_, c=(0, 0): (c[0] + R_ * math.cos(math.radians(ang)), c[1] + R_ * math.sin(math.radians(ang)))
    def hublot(ang, R_, z, r, c=(0, 0)): return [placer(m, (*r0(ang, R_, c), 0), (ang - 90, 2)) for m in fenetre(0, 0, z, r, False, cadre=ORANGE)]
    g = 45 - 38; u = (math.cos(math.radians(g)), math.sin(math.radians(g))); n = (-u[1], u[0]); pose = lambda m, d, e=0: placer(m, (u[0] * d + n[0] * e, u[1] * d + n[1] * e, 0), (g, 2))
    p = [a, b, paillon(214, 214)] + [pose(m, 112, 16) for m in porte(0, 0, 32, 102)] + hublot(118, R + 1, 78, 25) + hublot(-20, R + 1, 78, 25) + hublot(82, 119, 184, 21, (-34, -34)) + hublot(8, 119, 184, 21, (-34, -34)) + cheminee(-60, -70, 215, 292, 22) + pot(146, 176, 24) + pot(66, 214, 20, CREME)
    p += [pose((lambda X, Y, Z: np.maximum(np.maximum(np.abs(Z - 128 + .62 * Y) * .8 - 3, np.abs(X) - 54), np.maximum(-Y, Y - 44 - 5 * np.abs(np.sin(X / 18 * math.pi)))) * .8, [ORANGE, (CREME, lambda X, Y, Z: 1. * ((X / 36 + .25) % 1 < .5))], .1), 112, 12)]
    modeler(s, p, zone, 8); x, y = ecran(-60, -70, 300); fumee(s, x + 6, y, .9); return fini(s)


def barque_etal():
    """Une barque sur tréteaux, une voile rayée pour auvent : la criée au fromage."""
    s = socle(70, 1000, 800); L = 176; T = lambda x: np.clip(x / L, -1, 1); haut = lambda x: 122 + 30 * T(x) ** 2; bas = lambda x: 50 + 34 * np.abs(T(x)) ** 3; larg = lambda x: 58 * np.sqrt(np.clip(1 - T(x) ** 4, .0025, 1)); zone = (-270, 270, -120, 350)
    coque = lambda x, y, z: np.maximum(np.maximum((np.sqrt((y / larg(x)) ** 2 + (np.minimum(z - haut(x), 0) / (haut(x) - bas(x))) ** 2) - 1) * np.minimum(larg(x), 46) * .72, (z - haut(x)) * .85), np.abs(x) - L)
    p = [(coque, [CANARD, (CREME, lambda x, y, z: 1. * (z > haut(x) - 19)), (BOIS, lambda x, y, z: 1. * ((np.abs(y) < larg(x) - 7) & (z > haut(x) - 4))), ("#24666D", lambda x, y, z: (z < haut(x) - 19) * seuil(bruit(x, y, z, (40, 40, 5)), .9, .5) * .7)], .35, (lambda x, y, z: np.clip(np.abs(((haut(x) - z) / 18) % 1 - .5) * -8 + 4.2, 0, 1), 4, .4))]
    p += [(unir(*[boudin((x, k * 52, 0), (x, -k * 44, 74), 6.5) for x in (-92, 92) for k in (-1, 1)]), BOIS, .1, (veines("", 2, 1), 3, .3))]
    for i, (x, y, r, h) in enumerate(((-112, 16, 33, 26), (-112, 16, 27, 22), (-48, 24, 33, 26), (12, 24, 31, 25))): p.append(placer(brie(rondin((0, 0, h / 2), r, h / 2, 6) if i != 2 else secteur(r, h, 146, 5, 5, i), r, h, 20 + i), (x, y, 120 + (26 if i == 1 else 3)), (225, 2)))
    x = 82; p += [(unir(rondin((x, 14, 126), 20, 5, 3), boudin((x, 14, 126), (x, 14, 196), 4), boudin((x - 38, 14, 186), (x + 38, 14, 200), 3.4), bille((x, 14, 200), 6)), LAITON, 1.)] + [(unir(rondin((x + k * 38, 14, z - 38), 21, 3.4, 2), *[boudin((x + k * 38, 14, z), (x + k * 38 + 18 * math.cos(q), 14 + 18 * math.sin(q), z - 36), 1.4) for q in (.5, 2.6, 4.7)]), LAITON, 1.) for k, z in ((-1, 187), (1, 199))] + [placer(brie(secteur(26, 17, 32, 3, 3, 24), 26, 17, 24), (x - 26, 22, 152), (180, 2))]
    toit = lambda x, y: 254 + (62 - y) * .44 - 7 * np.sin(np.clip(np.abs(x) / 152, 0, 1) * math.pi) ** 2 - 5 * np.sin(np.clip((y + 50) / 112, 0, 1) * math.pi); raies = [ORANGE, (CREME, lambda x, y, z: 1. * ((x / 50.6 + .25) % 1 < .5))]
    p += [(lambda x, y, z: np.maximum(np.maximum((np.abs(z - toit(x, y)) - 2.4) * .8, np.abs(x) - 152), np.abs(y - 6) - 57), raies, .1), (lambda x, y, z: np.maximum(np.maximum(np.abs(y - 63) - 2.2, np.abs(x) - 152), np.maximum(z - toit(x, 62) - 2, toit(x, 62) - 17 - 9 * np.abs(np.sin(x / 25.3 * math.pi)) - z)), raies, .1)]
    p += [(unir(*[boudin((x, y, 100), (x, y, z), 5) for x in (-140, 140) for y, z in ((-44, 298), (56, 256))]), BOIS, .15), (unir(*[rondin((x, 68, 226 - 14 * (1 - (x / 140) ** 2)), 6.5, 8, 2) for x in np.linspace(-126, 126, 10)]), "#D6A872", .1)]
    modeler(s, p, zone, 9); return fini(s)


# ---------------------------------------------------------------------------------------------------------------------
# Les communs, à ses couleurs
# ---------------------------------------------------------------------------------------------------------------------
def mur_brie():
    """Le muret : des pains de brie jointoyés à la pâte, qui débordent par-dessus."""
    m = prendre("mur-pierres"); W, H = m.size; p = np.asarray(m).astype(np.float32); h, q, _ = _tsv(p[..., :3]); Y, X = np.mgrid[:H, :W]; vert = (h > 40) & (h < 170) & (q > .30); herbe = ndi.gaussian_filter((vert & (Y / H > .80 - .42 * X / W)).astype(np.float32), 1.2); L = p[..., :3] @ LUM
    joint = np.clip((66 - ndi.gaussian_filter(L, 2.2)) / 22, 0, 1)[..., None]; doux = ndi.gaussian_filter(L, 1.6); o = _rampe(rvb(CROUTE), np.clip(.52 + doux / 190, 0, 1.12)) * (1 - joint) + _rampe(rvb(PATE), np.clip(.50 + doux / 95, 0, 1.1)) * joint; pierre = np.dstack([o, p[..., 3] * (1 - np.clip(herbe * 1.6, 0, 1))])
    s = Scene(W + 60, H + 100); s.pose(changer(m, "vert", "#A3A65E"), 0, 0, 0).pose(napper(Image.fromarray(pierre.clip(0, 255).astype(np.uint8), "RGBA"), PATE, .10, .55, 3), 0, 0, 0); return cadrer(s, m)


def torche_plage():
    """Une torche plantée dans un brie, sa bouée autour du cou."""
    t = prendre("torche"); p = np.asarray(t).astype(np.float32); h, q, v = _tsv(p[..., :3]); feu = ndi.gaussian_filter(((h > 8) & (h < 62) & (q > .45) & (v > 125)).astype(np.float32), 1.5)[..., None]; f_ = np.asarray(teinter(t, CANARD, .6)).astype(np.float32); f_[..., :3] = f_[..., :3] * (1 - feu) + p[..., :3] * feu; t = taille(tranche(Image.fromarray(f_.clip(0, 255).astype(np.uint8), "RGBA"), y1=.90), 1.25)
    s, dos, avant, b = (socle(26, 400, 620) for _ in range(4)); R, h = 60, 40; f = placer(brie(rondin((0, 0, h / 2), R, h / 2, 8), R, h, 14)); g = fondu(R, h, (20, 22), (42, 30), (66, 20), (98, 26), (-8, 24)); modeler(dos, [f, g], (-110, 110, -50, 90), 3); s.im.alpha_composite(dos.im); s.pose(t, 0, 30, .3)
    devant = lambda x, y, z: 30 - x - y; modeler(avant, [(limiter(m[0], devant), *m[1:]) for m in (f, g)], (-110, 110, -50, 90), 3); s.im.alpha_composite(avant.im)
    m = bouee((0, 0, 204), 30, 11, 2, (8, 0)); sculpter(b, [(limiter(m[0], lambda x, y, z: -8 - x - y), *m[1:])], (-60, 60, 130, 220), clair=.2); s.im.alpha_composite(b.im); return fini(s)


def colonne_brie():
    """Une colonne de meules affinées sur pied."""
    s = socle(36, 500, 700); r = random.Random(5); p = []; z = 0
    for i in range(7): R, h = (72, 60, 63, 59, 62, 58, 74)[i], (46, 56, 52, 58, 54, 52, 34)[i]; p.append(placer(brie(rondin((0, 0, h / 2), R, h / 2, 8) if i not in (2, 5) else secteur(R, h, 150, 8, 7, i), R, h, 30 + i), (r.uniform(-5, 5), r.uniform(-5, 5), z), (225 if i == 2 else 240, 2))); z += h - 1
    modeler(s, p + [placer(fondu(73, z + 1, (14, 40), (36, 22), (58, 52), (84, 26), (112, 44), (-14, 30)), (r.uniform(-3, 3), 0, 0))], (-120, 120, -60, 420), 4); return fini(s)


# ---------------------------------------------------------------------------------------------------------------------
# Les signes des secrets
# ---------------------------------------------------------------------------------------------------------------------
def marches():
    """Huit marches taillées dans la croûte, qui descendent dans l'eau ; et là-dessous, on dirait bien…"""
    s = socle(118, 900, 800); masse = bosseler(fondre(36, bloc((0, -66, 84), (106, 66, 92), 30), bloc((0, 6, 44), (98, 84, 52), 26), bloc((-74, 40, 70), (30, 50, 54), 24)), 5, 40, 3); vide = lambda x, y, z: np.minimum.reduce([np.maximum(np.maximum(np.abs(x) - 45, -96 + 23 * i - y), 154 - 19 * i - z) for i in range(8)]); prof = lambda x, y, z: -masse(x, y, z) + 1.4 * bruit(x, y, z, 11) + 30 * ((np.abs(x) < 44.5) & (y > -96.5) & (y < 80))
    roc = (creuser(masse, vide, lambda x, y, z: z), [PATE, ("#FFEBB4", lambda x, y, z: seuil(bruit(x, y, z, 30, 2), .3, 1.) * .8), (MIEL, lambda x, y, z: seuil(-np.abs(prof(x, y, z) - 12), -3, 3) * .6), (CROUTE, lambda x, y, z: seuil(9 - prof(x, y, z), 0, 1.5)), ("#EBD9AE", lambda x, y, z: seuil(9 - prof(x, y, z), 0, 1.5) * seuil(bruit(x, y, z, 17, 5), 1., .9) * .7)], .25, (lambda x, y, z: .85 + .1 * bruit(x, y, z, 6), 4, .2))
    eau = (bosseler(bille((8, 104, 0), (150, 104, 13)), 1.2, 26), ["#4FA6AE", ("#8FD6CF", lambda x, y, z: seuil(np.sin(np.hypot((x - 8) / 150, (y - 104) / 104) * 26 + bruit(x, y, z, 30)), .82, .2) * .5), ("#E9E7B4", lambda x, y, z: seuil(43 - np.abs(x), 0, 5) * seuil(11 - np.abs(y - 112), 0, 5) * .75), ("#F4FBF6", lambda x, y, z: seuil(np.hypot((x - 8) / 150, (y - 104) / 104) + .03 * bruit(x, y, z, 12), .95, .05) * .9)], .9)
    P = ((-104, 218), (-28, 208), (46, 142)); piquets = [(boudin((60, y, z - 70), (60, y, z), 6), BOIS, .15) for y, z in P]; modeler(s, [roc, eau] + piquets, (-250, 250, -150, 260), 4)
    q = [ecran(60, y, z - 10) for y, z in P]; filet(s, [q[0], ((q[0][0] + q[1][0]) / 2, (q[0][1] + q[1][1]) / 2 - 11), q[1], ((q[1][0] + q[2][0]) / 2, (q[1][1] + q[2][1]) / 2 - 11), q[2]], CORDE, 8, corde=7); return fini(s)


def sable_chaud():
    """La plage de cuisson : le sable rougit en spirale, trois boutons sur le devant, et l'air qui tremble."""
    s = socle(96, 900, 800); r = lambda x, y: np.hypot(x, y); sp = lambda x, y: np.abs((r(x, y) / 25 + np.arctan2(y, x) / 6.2832) % 1 - .5); chaud = lambda x, y, z: seuil(.27 - sp(x, y), 0, .10) * (r(x, y) < 108) * (z > 12)
    sable = (bosseler(bille((0, 0, 0), (172, 172, 40)), 3, 24), ["#EBCB8C", ("#F9E6B8", lambda x, y, z: seuil(bruit(x, y, z, 7), .7, .6) * .8), ("#C99C58", lambda x, y, z: seuil(sp(x, y), .40, .1) * (r(x, y) < 122) * .7), ("#FF6A1F", chaud), ("#FFD25E", lambda x, y, z: seuil(.13 - sp(x, y), 0, .08) * (r(x, y) < 104) * (z > 12))], .1, (lambda x, y, z: np.clip(1.2 - 2.2 * np.maximum(0, .33 - sp(x, y)) * (r(x, y) < 108) + .1 * bruit(x, y, z, 4), 0, 1), 7, .15))
    p = [sable]; F = lambda m: placer(m, (0, 0, 0), (-45, 2)); p += [F((bosseler(bloc((0, 172, 16), (118, 13, 25), 7), 1.4, 20), BOIS, .1, (veines("", 0, 2), 4, .4)))]
    for i, k in enumerate((-72, 0, 72)): p += [F((unir(rondin((k, 188, 18), 21, 6, 3, 1), rondin((k, 196, 18), 15, 8, 4, 1)), CREME, .6)), F((placer((bloc((0, 0, 8), (2.6, 3, 7), 1), ORANGE, .4), (k, 204, 18), ((-40, 0, 75)[i], 1))[0], ORANGE, .4))]
    modeler(s, p, (-270, 270, -160, 130), 6); s.pose(taille(lueur(300, "#FF8A2E", .55), 1, .55), 0, 34, 0, "centre")
    for x, y, h, a in ((-62, 74, 92, .55), (4, 86, 116, .7), (68, 72, 88, .55)):
        v = Scene(900, 800); v.oy = s.oy; filet(v, [(x + 13 * math.sin(k * 1.35), y + h * k / 7) for k in range(8)], "#FFF3D6", 11, 4, 0); m = v.im.getchannel("A").filter(ImageFilter.GaussianBlur(1.2)).point(lambda q, a=a: int(q * a)); c = Image.new("RGBA", v.im.size, (255, 243, 214, 0)); c.putalpha(m); s.im.alpha_composite(c)
    return fini(s)


RECETTES = {"pointe-de-brie-brie-a-brac": brie_a_brac, "pointe-de-brie-brie-a-brac~2": brie_a_brac_etal, "pointe-de-brie-brie-a-brac~3": brie_a_brac_arche, "pointe-de-brie-casiers-judiciaires~2": casier_cellule, "pointe-de-brie-casiers-judiciaires~3": casier_juge, "pointe-de-brie-coque-en-pate~2": coq_en_pate,
            "pointe-de-brie-debrie~2": debrie_grignote, "pointe-de-brie-algue-ebre~2": algue_geometre, "pointe-de-brie-portion-individuelle": portion, "pointe-de-brie-portion-individuelle~2": portion_meule, "pointe-de-brie-barque-a-fromages": barque_etal,
            "pointe-de-brie--mur-pierres": mur_brie, "pointe-de-brie--torche": torche_plage, "pointe-de-brie--colonne": colonne_brie, "secret-pointe-de-brie-marches": marches, "secret-pointe-de-brie-sable-chaud": sable_chaud}
