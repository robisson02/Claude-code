"""Les curiosités : quarante expressions gourmandes prises au pied de la lettre, semées dans tout Orvane. Elles servent d'indices aux chasses aux Tresses d'or.

    python3 outils/art/composes/_curiosites.py [id…] [--vue planche.png]     écrit art/images/composes/curio-<id>.png ; ensuite : plan_atlas.py, puis atlas.py curiosites-1 (à 5)

Chacune tient sur une case et se reconnaît à 65 unités du monde : une silhouette, une idée. Leurs noms, leurs mots et leurs hauteurs sont dans donnees/communs/curiosites.json.
"""
import importlib.util, json, math, os, random, sys

DOSSIER = os.path.dirname(os.path.abspath(__file__)); sys.path.insert(0, os.path.dirname(DOSSIER))
import composer
from composer import *
from composer import _relief, _rampe, _grain, _source

BOIS, PIERRE, ENCRE, VERT, FER, EAU, CREME = "#9A6A3C", "#A7A69C", "#2B1D16", "#5E8F3A", "#AEB4BA", "#4FB0E0", "#FBF0DA"


def _de(zone, *noms):
    """Emprunte les outils d'un pays."""
    s = importlib.util.spec_from_file_location("outils_" + zone.replace("-", "_"), os.path.join(DOSSIER, zone + ".py")); m = importlib.util.module_from_spec(s); s.loader.exec_module(m); return [getattr(m, n) for n in noms]


ramure, truite = _de("foret-noire", "ramure", "truite")
(tiges,), (poireau, chou), (larme,), (planter,) = _de("bayou-baisse", "tiges"), _de("marais-chou", "poireau", "chou"), _de("caves-de-roquefort-knox", "larme"), _de("abyscuits", "planter")
yeux, sourire, eclat = _de("_recoltes", "yeux", "sourire", "eclat")


# ---------------------------------------------------------------------------------------------------------------------
# Morceaux
# ---------------------------------------------------------------------------------------------------------------------
def herbe(s, *_, **__): return s   # aucune touffe peinte : le jeu en plante à son pied, de celles du pays (src/monde/curiosites.ts)
def tourne(im, a): im = im.rotate(a, Image.BICUBIC, expand=True); return im.crop(im.getbbox())
def pot(s, profil, couleur, x=0, y=0, brillant=.35):
    """Un corps de révolution posé debout : [(hauteur, largeur)…], du pied vers le bord."""
    h, l = zip(*profil); H = np.linspace(h[0], h[-1], max(3, round((h[-1] - h[0]) / 14))); return ramure(s, [[(x, y + a, float(np.interp(a, h, l))) for a in H]], couleur, .04, brillant, bouts=.10)
def assiette(l, bord="#6E8FB8", fond="#FBF6E9"): return taille(prendre("i:jeton", large=l, c1=fond, c2=bord), .50, 1)
def piece(d, couleur="#F0C23C"): return taille(prendre("i:jeton", large=d, c1=couleur, c2="#C98F1E"), .46, 1)
def flamme(h, penche=0): return tourne(prendre("fx-flamme", haut=h), penche)
def buches(s, l=250, y=0): b = prendre("i:buche", large=l, c1="#8A5A34", c2="#8A5A34"); return s.pose(b, -l * .16, y, .3).pose(b.transpose(Image.FLIP_LEFT_RIGHT), l * .20, y - 10, .35)
def pomme(d, c="#D8322C"): return prendre("i:pomme", haut=d, c1=c, c2="#6FA03E")
def planche(s, x0, y0, x1, y1, e=34, couleur="#C08C52", ombre=.35): return tiges(s, [[(x0, y0), (x1, y1)]], e, e, couleur, ombre)
def basket(l, couleur="#D8352E"):
    """Une chaussure de course, vue de profil, la pointe à droite."""
    s = Scene(int(l * 2), int(l * 1.6)); u = l / 100; s.pose(taille(boule(l, "#FFFFFF", 0, .24), 1), 0, 0, 0); ramure(s, [[(-34 * u, 26 * u, 34 * u), (-8 * u, 24 * u, 36 * u), (34 * u, 18 * u, 22 * u)], [(-30 * u, 30 * u, 34 * u), (-32 * u, 58 * u, 34 * u)]], couleur, .04, .3)
    [fil(s, [((-6 + i * 11) * u, (44 - i * 4) * u), ((2 + i * 11) * u, (30 - i * 3) * u)], "#FFFFFF", 5 * u) for i in range(3)]; return s.im.crop(s.im.getbbox())


def goutte_d_eau(h, couleur=EAU):
    """Une belle goutte ronde, la pointe en l'air."""
    l = int(h * .72); K = 3; g = Image.new("L", (l * K, h * K)); d = ImageDraw.Draw(g); r = l * K / 2; cy = h * K - r
    d.ellipse((2, cy - r + 2, l * K - 2, h * K - 2), fill=255); d.polygon([(r, 0)] + [(r + r * .97 * math.cos(a), cy + r * .97 * math.sin(a)) for a in (-.42, math.pi + .42)], fill=255)
    m = np.asarray(g.resize((l, h), Image.LANCZOS)); v = _relief(m > 128, l * .5); y, x = np.mgrid[0:h, 0:l]; e = np.exp(-(((x / l - .34) / .10) ** 2 + ((y / h - .60) / .10) ** 2)) * .95
    c = _rampe(rvb(couleur), np.clip(v * 1.05, 0, 2)); c = c * (1 - e[..., None]) + 255 * e[..., None]; return contourner(Image.fromarray(np.dstack([c, m]).clip(0, 255).astype(np.uint8), "RGBA"), 2, "#1E4F74")


def torchon(l, h, couleur="#D23B36", fond="#FBF4E6", graine=2):
    """Un linge à carreaux qui pend, avec ses plis."""
    y, x = np.mgrid[0:h, 0:l]; pli = .5 + .5 * np.sin(x / l * 14 + .8 * np.sin(y / h * 2.4)); ond = 9 * np.sin(x / l * 14 + 1.2); m = (y > 3) & (y < h - 16 + ond) & (x > 3) & (x < l - 4)
    lum = np.clip((.70 + .42 * pli) * _grain(h, l, graine, .06), 0, 2); c = _rampe(rvb(fond), lum); p = l / 7; a, b = (np.mod(x, p) < p * .42), (np.mod(y, p) < p * .42); k = (a * .55 + b * .55)[..., None].clip(0, 1); c = c * (1 - k) + _rampe(rvb(couleur), lum) * k
    return contourner(Image.fromarray(np.dstack([c, m * 255]).clip(0, 255).astype(np.uint8), "RGBA"), 2)


# ---------------------------------------------------------------------------------------------------------------------
# Les quarante
# ---------------------------------------------------------------------------------------------------------------------
def pot_aux_roses():
    s = Scene(900, 900); rose = lambda d, c: taille(prendre("i:chou", c1=c), d / 369); f = [prendre("i:feuille", haut=120, c1="#4F8A3C", c2="#2F5E2A", angle=a) for a in (10, 70, 140)]
    pot(s, ((0, 150), (30, 176), (110, 236), (150, 246)), "#5E86B8"); pot(s, ((150, 262), (178, 262)), "#7CA2D0")
    for x, y, i in ((-120, 170, 0), (120, 176, 2), (-60, 280, 1), (76, 284, 0), (0, 200, 2)): s.pose(f[i], x, y, .3)
    for x, y, d, c in ((-72, 250, 118, "#F07F9E"), (70, 256, 122, "#E9577F"), (0, 326, 124, "#F48FAE"), (-112, 176, 104, "#E9577F"), (112, 178, 104, "#F48FAE"), (0, 186, 138, "#E64570")): s.pose(rose(d, c), x, y, .4)
    return herbe(s, (-86, -4, 150), (90, -4, 150))


def anguille_sous_roche():
    s = Scene(980, 800); a = tranche(prendre("anguille-sous-brioche", large=520), 0, .54, 1, 1); a = changer(changer(changer(a, "brun", "#3A3548"), "rouge", "#3A3548"), "jaune", "#4A4460", .8); s.pose(a, 0, -4, .3); yeux(s, -190, 108, 40, 0, (-.6, 0))
    r = prendre("rochers", large=360); return herbe(s.pose(r, 26, 74, .5), (150, 66, 150), (-140, 80, 120))


def aiguille_dans_le_foin():
    s = Scene(980, 900); s.pose(prendre("meule-paille", large=350), 0, 0, 0); p = [(-150, 96), (170, 330)]; tiges(s, [[p[0], p[1]]], 5, 27, "#C9D0D8", .45)
    x, y = 146, 312; s.pose(tourne(boule(40, "#5C646E", 0, .36), 36), x, y, 0, "centre"); fil(s, [(x, y), (x + 40, y - 30), (x + 58, y - 96), (x + 20, y - 150), (x + 46, y - 214)], "#D6322E", 9)
    return herbe(s.pose(prendre("i:sable", large=150, c1="#D9B45A"), -128, -20, .2), (130, -8, 140), c="#B9A24A")


def cheveu_sur_la_soupe():
    s = Scene(900, 700); s.pose(prendre("i:soupe-bol", large=380, c1="#E08A3A", c2="#6C9A5A"), 0, 0, 0)
    return fil(s, [(-196, 60), (-204, 150), (-150, 214), (-90, 178), (-40, 200), (6, 170), (60, 206), (112, 176), (150, 214)], "#3A2417", 9)


def goutte_d_eau_du_vase():
    s = Scene(900, 960); pot(s, ((0, 132), (26, 150), (120, 236), (196, 210), (246, 138), (270, 140)), "#C56B3C"); pot(s, ((268, 176), (292, 180)), "#D98A55")
    o = napper(s.im.crop(s.im.getbbox()), EAU, .13, 2.0, 4, "#1E4F74", 5); b = s.im.getbbox(); s = Scene(900, 960); s.pose(flaque(330, EAU, 110, 5), 0, -44, 0).pose(o, (b[0] + b[2]) / 2 - s.ox, s.oy - b[3], .3)
    return s.pose(taille(boule(176, "#7FD0F2", .5, .30), 1), 0, 280, .1).pose(goutte_d_eau(118), 0, 356, .2)


def pomme_de_discorde():
    s = Scene(900, 960); s.pose(prendre("colonne", haut=430), 0, 0, 0); b = s.im.getbbox(); s.im.paste((0, 0, 0, 0), (0, 0, 900, s.oy - 176)); pot(s, ((172, 178), (196, 184)), "#D9D3C2")
    s.pose(lueur(400, "#FFD84A", .7), 0, 300, 0, "centre").pose(prendre("i:pomme", haut=196, c1="#F0B51E", c2="#8DBB45"), 0, 190, .45)
    for x, y, d in ((-104, 340, 54), (112, 300, 44), (76, 402, 38)): eclat(s, x, y, d, "#FFF6C8")
    return s


def carotte_et_baton():
    s = Scene(980, 960); tiges(s, [[(-84, 0), (-92, 130), (-78, 270), (-20, 352), (84, 372), (120, 360)]], 34, 20, "#8A5E38", 0)
    fil(s, [(112, 362), (112, 268)], "#E9DFC2", 8); s.pose(prendre("i:carotte", haut=250, c1="#F08224", c2="#5FA03A", angle=44), 110, 40, .3); s.pose(boule(30, "#E9DFC2", .3), 112, 280, .3, "centre")
    return herbe(s.pose(prendre("i:farine-tas", large=190, c1="#7A5534"), -84, -26, .3), (-140, -22, 130), (-30, -26, 120))


def argent_du_beurre():
    s = Scene(980, 800); s.pose(prendre("i:beurre-motte", large=360, c1="#F6D65A", c2="#F6D65A"), -34, 30, 0)
    for x, n in ((128, 7), (62, 4), (176, 3)):
        for i in range(n): s.pose(piece(92), x + (i % 2) * 5, -26 + i * 21 + (14 if x == 128 else 0), .35)
    for x, y in ((-54, 214), (0, 222)): s.pose(tourne(piece(82), 12), x, y, .35)
    return s


def casseroles():
    s = Scene(1000, 960); tiges(s, [[(-150, 0), (-146, 330)], [(-146, 318), (150, 336)]], 30, 26, BOIS, 0)
    for x, y, h, c in ((-66, 30, 236, "#D8452E"), (40, 84, 210, "#E9B23A"), (136, 16, 250, "#4F8FBF")): fil(s, [(x, 326), (x, y + h - 8)], "#D8C49A", 8); s.pose(tourne(prendre("o:poele", haut=h, c1=c, c2=c), 180), x, y, .4)
    return herbe(s, (-150, -10, 170), (-40, -16, 120))


def huile_sur_le_feu():
    s = Scene(980, 960); buches(s, 230, 0); s.pose(lueur(420, "#FF9A2E", .6), 0, 130, 0, "centre").pose(flamme(250), 0, 40, 0).pose(flamme(150, 14), -76, 30, 0).pose(flamme(150, -14), 78, 24, 0)
    tiges(s, [[(150, 0), (156, 210), (120, 400)]], 26, 20, BOIS, .2); s.pose(tourne(prendre("i:bouteille", haut=230, c1="#E8C23A", c2="#6C8F3A"), 118), 70, 372, .4, "centre")
    tiges(s, [[(-2, 330), (-26, 312), (-36, 262), (-38, 196)]], 24, 14, "#F4D752", .1); return s


def tomber_sur_un_os():
    s = Scene(900, 960); s.pose(tourne(prendre("i:os", large=440, c1="#F6EBD2", c2="#F6EBD2"), 52), 6, 0, 0); b = tourne(prendre("o:pelle", haut=250, c1="#9A5A34", c2="#5E7E9A"), -24); s.pose(b, 128, 6, .4)
    return herbe(s.pose(prendre("i:farine-tas", large=300, c1="#7A5534"), -20, -44, .4), (-130, -36, 140), (120, -44, 130))


def pave_dans_la_mare():
    s = Scene(980, 800); e = prendre("fx-eclabousse", large=390); p = tranche(prendre("pave-a-battre"), .47, 0, 1, .56)
    s.im = Scene(980, 800).im; s.pose(flaque(410, "#4AA6D6", 190, 3), 0, -40, 0).pose(tourne(taille(p, 240 / p.width), 14), 0, 84, .3).pose(e, 0, 4, 0)
    for x, y, d in ((-150, 190, 34), (166, 214, 40), (-96, 262, 26), (108, 290, 24)): s.pose(goutte_d_eau(d), x, y, 0)
    return s


def chou_blanc():
    s = Scene(980, 860); chou(s, 0, 0, 1.0, "#FFFEF4", "#D9DEC4"); b = s.im.getbbox(); k = 340 / (b[2] - b[0]); im = taille(s.im.crop(b), k); s = Scene(900, 800); s.pose(im, 0, 0, 0); H = im.height
    yeux(s, 0, H * .56, 58, 1.5, (0, -.6)); [fil(s, [(e * 84, H * .56 + 52), (e * 32, H * .56 + 66)], ENCRE, 11) for e in (-1, 1)]; sourire(s, 0, H * .30, 76, ENCRE, 11, -.34); s.pose(larme(54), 92, H * .26, .1); return herbe(s, (-120, -8, 150), (122, -8, 150))


def fin_des_haricots():
    s = Scene(900, 800); s.pose(taille(prendre("tonneau", large=300), .62, 1), 0, 0, 0); s.pose(assiette(330), 0, 128, .4); h = prendre("i:gousse", large=150, c1="#6FAE3C", c2="#B9DC72"); s.pose(h, 0, 186, .4)
    s.pose(tourne(prendre("o:fourchette", haut=250, c1="#C9A24A", c2="#C9A24A"), -18), 156, 118, .35); return herbe(s, (-110, -10, 140), (114, -10, 130))


def creme_de_la_creme():
    s = Scene(900, 1000); y = 0
    for l, c in ((300, "#D8604A"), (236, "#4F8FB0"), (180, "#E0A93A")): b = prendre("i:creme-bol", large=l, c1="#FFF4DC", c2=c); s.pose(b, 0, y, .4); y += b.height * .60
    return s.pose(prendre("h:couronne-avant", large=128, c1="#C22C3A", c2="#4FB0E0"), 0, y + 30, .4)


def poireau_qui_attend():
    s = Scene(980, 960); s.pose(poireau(410, 5, 0), -54, 0, 0); yeux(s, -54, 190, 46, 1.2, (1.2, 0), (1, 1)); [fil(s, [(-54 + e * 48, 226), (-54 + e * 10, 220)], ENCRE, 9) for e in (-1, 1)]; sourire(s, -54, 134, 44, ENCRE, 8, -.2)
    tiges(s, [[(124, 0), (124, 250)]], 24, 20, "#59636E", .2); s.pose(boule(150, "#59636E", .3), 124, 300, .4, "centre").pose(boule(120, "#FBF6E9", 0), 124, 300, 0, "centre")
    fil(s, [(124, 300), (124, 344)], ENCRE, 9); fil(s, [(124, 300), (156, 286)], ENCRE, 9); return herbe(s, (-120, -10, 150), (20, -14, 150), (130, -8, 130))


def epouvan_ail():
    s = Scene(980, 980); tiges(s, [[(0, 0), (0, 300)], [(-170, 236), (170, 252)]], 26, 22, BOIS, 0); a = prendre("i:ail", haut=300, c1="#F7EFE2"); m = Image.new("L", a.size); ImageDraw.Draw(m).polygon([(x * a.width, y * a.height) for x, y in ((0, 0), (.64, 0), (.74, .34), (.72, .56), (.56, .70), (.56, 1), (0, 1))], fill=255)
    a.putalpha(Image.fromarray(np.minimum(np.asarray(a.getchannel("A")), np.asarray(m)))); a = a.crop(a.getbbox()); a = taille(a, 230 / a.width); s.pose(a, 0, 206, .3)
    s.pose(prendre("i:veste", large=300, c1="#7E6B4A", c2="#A8502E"), 0, 4, .3)
    for e in (-1, 1): s.pose(tourne(prendre("i:epis", haut=100, c1="#D9B45A", c2="#A8502E"), 60 * -e), e * 168, 176, .3)
    yeux(s, 0, 372, 48, 1.25); sourire(s, 0, 322, 78, ENCRE, 9, .3); return herbe(s.pose(prendre("h:chapeau-avant", large=250, c1="#D8A94A", c2="#7A3E2A", angle=6), 0, 398, .45), (-40, -10, 170), (50, -14, 150))


def fourchette_de_prix():
    s = Scene(900, 1000); s.pose(tourne(prendre("o:fourchette", haut=480, c1="#A8642E", c2="#D9A93A"), -7), 0, -6, 0)
    for x, y, h, c, a in ((-104, 286, 150, "#F2C93A", 30), (92, 224, 140, "#F2F0E2", -30), (-86, 150, 124, "#E9705A", 24)): fil(s, [(0, y + 120), (x * .5, y + 96)], "#C9A06A", 6); s.pose(prendre("i:etiquette", haut=h, c1=c, c2="#8A5A34", angle=a), x, y, .4)
    return herbe(s.pose(prendre("i:farine-tas", large=200, c1="#7A5534"), 0, -36, .3), (-76, -30, 140), (80, -34, 130))


def boite_aux_l_huitres():
    s = Scene(980, 960); tiges(s, [[(0, 0), (0, 210)]], 40, 36, BOIS, 0); s.pose(prendre("i:perle", large=330, c1="#FFF7F0", c2="#7C8FA6"), 0, 176, .45).pose(tourne(prendre("i:lettre", large=170, c1="#FFF9EA", c2="#D6322E"), 24), -96, 196, .45); tiges(s, [[(156, 214), (156, 330)]], 12, 12, "#C9CED4", .3)
    s.pose(contourner(Image.new("RGBA", (74, 46), "#D6322E"), 2), 194, 288, .3); return herbe(s, (-60, -10, 150), (64, -14, 140))


def cadran_sole_aire():
    s = Scene(960, 900); s.pose(prendre("colonne", haut=430), 0, 0, 0); s.im.paste((0, 0, 0, 0), (0, 0, 960, s.oy - 176)); s.pose(taille(prendre("i:jeton", large=370, c1="#E9E2CF", c2="#9C9A8C"), .50, 1), 0, 118, .35)
    for i in range(12): a = i * math.pi / 6; s.pose(boule(17, "#7A5A3A", .2, .6), math.cos(a) * 138, 210 + math.sin(a) * 62, 0, "centre")
    s.pose(taille(boule(190, "#5E5648", 0, .22), 1), 70, 196, 0, "centre"); f = Scene(500, 560); ramure(f, [[(0, 30, 40), (0, 90, 122), (0, 170, 162), (0, 250, 120), (4, 290, 56)], [(0, 44, 30), (0, -4, 88)]], "#B08A5A", .16, .25, 3)
    for x, y, d in ((-34, 150, 15), (28, 110, 17), (-8, 90, 13), (44, 172, 12), (-44, 196, 12), (6, 136, 14)): f.pose(boule(d, "#7C5B34", .1), x, y, 0, "centre")
    yeux(f, 0, 240, 38, 1.1, (.4, .2)); sourire(f, 2, 196, 44, ENCRE, 7, .25); return s.pose(tourne(f.im.crop(f.im.getbbox()), -10), -4, 196, .4)


def statue_de_la_liber_the():
    v = "#7FB59E"; s = Scene(960, 1120); s.pose(taille(prendre("pilier", haut=430), .5, .8), 0, 0, 0); s.im.paste((0, 0, 0, 0), (0, 0, 960, s.oy - 150)); 
    h = teinter(_source("m:mere-fournil"), v, .92, .06); h = taille(h, 330 / h.height); pot(s, ((140, 190), (166, 196)), "#CFCABA", brillant=.1); s.pose(h, 0, 158, .4); tiges(s, [[(64, 330), (116, 400), (120, 470)]], 40, 30, v, .3)
    s.pose(prendre("i:tasse", large=170, c1=v, c2=v), 126, 462, .35); return herbe(s, (-90, -8, 150), (92, -10, 140))


def fil_a_couper_le_beurre():
    s = Scene(960, 860); b = prendre("i:beurre-motte", large=360, c1="#F6D65A", c2="#F6D65A"); s.pose(b, 0, 0, 0); P = [(-150, 330), (-96, 236), (-30, 140), (44, 120), (110, 206), (166, 316)]
    fil(s, P, "#E4E9EE", 8)
    for (x, y), a in ((P[0], 24), (P[-1], -24)): s.pose(tourne(taille(boule(110, "#A8502E", .5, .34), 1), a), x, y, .35, "centre")
    return herbe(s, (-150, -14, 130), (150, -4, 130))


def torchon_qui_brule():
    s = Scene(1000, 900); tiges(s, [[(-166, 0), (-162, 330)], [(166, 0), (162, 330)]], 26, 22, BOIS, 0); fil(s, [(-162, 318), (162, 318)], "#E9DFC2", 9, 18); t = torchon(230, 230); s.pose(t, 0, 74, .3)
    [s.pose(contourner(Image.new("RGBA", (15, 44), "#C79C64"), 1), x, 276, .3) for x in (-96, 96)]; s.pose(lueur(300, "#FF9A2E", .6), 80, 90, 0, "centre").pose(flamme(210, -8), 92, 36, 0).pose(flamme(140, 8), 28, 26, 0).pose(flamme(100, 0), 130, 20, 0)
    return herbe(s, (-166, -10, 130), (166, -10, 130))


def pieds_dans_le_plat():
    s = Scene(980, 800); s.pose(assiette(420, "#C9573A"), 0, -10, 0).pose(flaque(326, "#B9551F", 130, 4), 0, 30, 0); b = prendre("i:bottes", large=280, c1="#6E4A30", c2="#E9DFC2"); s.pose(b, 0, 62, .4)
    f = flaque(326, "#B9551F", 130, 4); s.pose(tranche(f, 0, .62, 1, 1), 0, 24, 0)
    for x, y, d in ((-150, 150, 26), (160, 170, 30), (-120, 210, 20), (128, 236, 18)): s.pose(boule(d, "#B9551F", .6), x, y, 0, "centre")
    return s


def coeur_d_artichaut():
    s = Scene(960, 960); tiges(s, [[(0, 0), (6, 90), (0, 170)]], 46, 40, "#6E8A44", 0); f = prendre("i:feuille", c1="#8CA85A", c2="#6A4E86", angle=45)
    for a, k in ((-62, .56), (62, .56), (-36, .66), (36, .66), (-12, .70), (14, .70)): planter(s, taille(f, k, k * .9), a * .9, 146, -a, .35)
    s.pose(lueur(300, "#FF7A6A", .6), 0, 300, 0, "centre").pose(prendre("i:coeur", large=176, c1="#E0323C"), 0, 214, .45)
    for a, k in ((-50, .46), (50, .46), (-22, .42), (24, .42), (0, .40)): planter(s, taille(f, k, k * .95), a * 1.1, 118, -a * .9, .4)
    for e in (-1, 1): planter(s, taille(prendre("i:feuille", c1="#6E9A48", c2="#4E7434", angle=45), .4), e * 14, 10, -e * 66, .3)
    return herbe(s, (-50, -10, 140), (56, -12, 140))


def pain_sur_la_planche():
    s = Scene(1000, 860)
    for x in (-128, 128): tiges(s, [[(x - 44, 0), (x + 6, 130)], [(x + 44, 0), (x - 6, 130)]], 24, 22, BOIS, .2)
    planche(s, -190, 140, 190, 140, 34); s.pose(prendre("i:pain-rond", large=170, c1="#C98A3C"), -100, 152, .35).pose(prendre("i:pain-de-route", large=170, c1="#C98A3C", c2="#D6483E"), 84, 150, .35)
    s.pose(prendre("i:baguette", large=240, c1="#DDA24A"), -10, 236, .4).pose(prendre("i:croissant", large=130, c1="#D8902E"), 18, 150, .35); return herbe(s, (-150, -10, 130), (150, -10, 130))


def addition_salee():
    s = Scene(940, 940); t = prendre("i:ticket", haut=380, c1="#FBF6E6"); s.pose(tourne(t, -4), 10, 90, 0)
    for i, l in enumerate((90, 66, 98, 54, 84)): fil(s, [(-36, 380 - i * 34), (-36 + l, 380 - i * 34 - 3)], "#7A6A5A", 8)
    s.pose(prendre("i:sel-tas", large=360, c1="#F4F6F8", c2="#F4F6F8"), 0, 0, .4); [s.pose(prendre("i:sel-cristal", large=l, c1="#F2F6FA"), x, y, .35) for x, y, l in ((-140, -16, 100), (136, -14, 84))]; return s


def vol_au_vent():
    s = Scene(1000, 980); o = boule(220, "#3A4A2A", 0, .26); o.putalpha(o.getchannel("A").point(lambda v: int(v * .4))); s.pose(o, 0, 0, 0); tiges(s, [[(-150, 0), (-150, 70)]], 24, 20, BOIS, 0); fil(s, [(-150, 60), (-96, 110), (-20, 176)], "#E9DFC2", 8)
    p = prendre("i:plume", c1="#FFFFFF", c2="#CFE4F2")
    for e in (-1, 1):
        for a, k in ((80, .50), (58, .60), (36, .62)): planter(s, taille(tourne(p, 45), k, k * .8), e * 104, 230, -e * a, .3)
    pot(s, ((164, 214), (184, 236), (262, 252), (282, 248)), "#E0A648")
    for y in (186, 208, 230, 252): fil(s, [(-116, y + 8), (-60, y - 6), (0, y - 11), (60, y - 6), (116, y + 8)], "#B87A2C", 6)
    s.pose(taille(boule(232, "#C98A34", .1, .36), 1), 0, 242, .1).pose(taille(boule(196, "#FFF3D2", .4, .40), 1), 0, 252, .1); [s.pose(boule(d, c, .5), x, y, .3, "centre") for x, y, d, c in ((-44, 306, 34, "#E98A5A"), (0, 318, 32, "#8DBB45"), (40, 300, 30, "#E98A5A"))]
    yeux(s, 0, 214, 40, 1.4); sourire(s, 0, 180, 50, ENCRE, 8, .3); s.pose(tourne(taille(boule(170, "#E6B25A", .6, .44), 1), -28), 70, 336, .4); return herbe(s, (-150, -14, 110))


def oeufs_dans_le_meme_panier():
    s = Scene(960, 900); p = prendre("i:panier", large=380, c1="#B98A4E", c2="#C9483C"); s.pose(p, 0, 0, 0); o = lambda h, a=0, c="#FBEBD0": tourne(prendre("i:oeuf", haut=h, c1=c), a)
    for x, y, a, c in ((-96, 150, 20, "#FBEBD0"), (84, 156, -16, "#E9C39A"), (-20, 176, -8, "#FFF6E6"), (-60, 214, 14, "#E9C39A"), (44, 220, -20, "#FBEBD0"), (-8, 262, 4, "#F2D9B4")): s.pose(o(132, a, c), x, y, .4)
    b = tranche(p, 0, .52, 1, 1); s.pose(b, 0, 0, .35); return s.pose(taille(prendre("fx-creme", large=150), .5, 1), 158, -24, .1).pose(boule(48, "#F7B52A", .7, .6), 160, 6, 0)


def citron_presse():
    s = Scene(960, 960); c = "#F4D23A"
    for P in ([(-44, 160), (-112, 116), (-128, 44)], [(56, 160), (126, 120), (186, 112)]): tiges(s, [P], 24, 20, "#D9B22A", .2)
    s.pose(basket(140), -108, 0, .3).pose(tourne(basket(140), 34), 212, 60, .3)
    for x, y, a in ((-150, 262, 130), (150, 226, 40)): tiges(s, [[(x * .5, 240), (x, y), (x * 1.04, y + a * .4)]], 20, 16, "#D9B22A", .2)
    ramure(s, [[(-164, 236, 40), (-134, 240, 96), (-70, 246, 212), (10, 250, 236), (84, 252, 196), (138, 256, 92), (166, 258, 36)]], c, .10, .4, 5); yeux(s, 34, 284, 60, 1.2, (.8, .1)); sourire(s, 36, 222, 66, ENCRE, 10, .2)
    for x, y in ((-150, 372), (-96, 412), (-190, 320)): s.pose(goutte_d_eau(44), x, y, 0)
    [fil(s, [(-270, y), (-206, y)], "#FFFFFF", 8) for y in (110, 160, 210)]; return s


def lapin_pose():
    s = Scene(940, 940); s.pose(taille(prendre("tonneau", large=250), .50, 1), 0, 0, 0).pose(taille(prendre("i:tissu", large=280, c1="#C22C3A", c2="#C22C3A"), .62, 1), 0, 86, .3); l = teinter(prendre("lapain-nain", haut=320), "#6E4024", .88); s.pose(l, 0, 142, .45)
    s.pose(prendre("i:fleur", haut=60, c1="#E9577F", c2="#F2C93A"), 112, 160, .3); return herbe(s, (-96, -10, 140), (98, -12, 130))


def trois_pommes():
    s = Scene(900, 1040); y = 0
    for d, c in ((190, "#D8322C"), (174, "#8DBB3C"), (164, "#F0B51E")): s.pose(prendre("i:pomme", haut=d, c1=c, c2="#6FA03E"), -30, y, .4); y += d * .70
    pl = contourner(Image.new("RGBA", (50, 440), "#E3B870"), 2); g = _grain(pl.height, pl.width, 3, .12); a = np.asarray(pl).astype(np.float32).copy(); a[..., :3] *= g[..., None]; s.pose(Image.fromarray(a.clip(0, 255).astype(np.uint8), "RGBA"), 112, 0, .3)
    [fil(s, [(90, 24 + i * 40), (90 + (30 if i % 5 == 0 else 18), 24 + i * 40)], ENCRE, 6) for i in range(11)]; fil(s, [(-30, y + 62), (132, y + 62)], "#D8322C", 8); return herbe(s, (-90, -10, 140), (70, -14, 140))


def tomber_dans_les_pommes():
    s = Scene(980, 860); r = random.Random(3); c = ("#D8322C", "#C2261F", "#E9853A", "#8DBB3C", "#E2B02A")
    for x, y in ((-110, 84), (0, 96), (110, 84), (-56, 150), (56, 150), (0, 196)): s.pose(prendre("i:pomme", haut=r.uniform(112, 128), c1=r.choice(c), c2="#6FA03E", angle=r.uniform(-24, 24)), x, y, .35)
    for x, p, a in ((-36, -70, 24), (36, 74, -20)):
        tiges(s, [[(x, 150), (x + p * .4, 262), (x + p * .7, 340)]], 58, 50, "#4F6E9A", .35); b = basket(150, "#8A5A34"); b = b if p > 0 else b.transpose(Image.FLIP_LEFT_RIGHT); s.pose(tourne(b, 180 + (58 if p > 0 else -58)), x + p * .86, 316, .35)
    for x, y in ((-150, 0), (-52, -8), (52, -8), (150, 0), (-100, 44), (4, 46), (104, 44)): s.pose(prendre("i:pomme", haut=r.uniform(116, 132), c1=r.choice(c), c2="#6FA03E", angle=r.uniform(-24, 24)), x, y, .4)
    return s


def compter_pour_des_prunes():
    s = Scene(960, 940); tiges(s, [[(-160, 0), (-160, 360)], [(160, 0), (160, 360)]], 36, 34, BOIS, 0); r = ((300, (-108, -56, -4, 112)), (206, (-104, 60, 112)), (112, (-110, -58, 10, 62, 114)))
    for y, xs in r:
        fil(s, [(-150, y), (150, y)], "#D9DDE2", 9)
        for x in xs: s.pose(boule(76, "#6E3A86", .8, 1.06), x, y, .35, "centre").pose(prendre("i:feuille", haut=30, c1="#7FAE4A", c2="#4E7434"), x + 12, y + 30, .2)
    planche(s, -184, 366, 184, 366, 36); planche(s, -184, 24, 184, 24, 36); return herbe(s, (-150, -10, 130), (140, -12, 130))


def conteur_de_salades():
    s = Scene(980, 900); v = lambda l, c="#8CBF4A": taille(prendre("i:chou", c1=c), l / 401); s.pose(prendre("i:livre", large=230, c1="#8A3A34", c2="#E2B044"), -10, 0, 0).pose(prendre("i:livre", large=200, c1="#3E6A8A", c2="#E2B044", miroir=True), -10, 92, .35)
    s.pose(v(230), -10, 170, .45); yeux(s, -10, 300, 48, 1.3, (.5, -.5)); K = Image.new("RGBA", (200, 90)); d = ImageDraw.Draw(K); [d.ellipse((x, 8, x + 74, 82), outline="#3A2A1A", width=8) for x in (12, 114)]; d.line((84, 42, 116, 42), fill="#3A2A1A", width=8)
    s.pose(K, -10, 300, 0, "centre"); s.pose(taille(boule(54, "#7A2A22", 0, .72), 1), -10, 226, 0, "centre").pose(taille(boule(34, "#E8707A", 0, .5), 1), -10, 218, 0, "centre")
    for x, y, l, c in ((-160, -14, 116, "#A9CF5A"), (150, -10, 126, "#74A93E"), (76, -44, 104, "#B9D86A")): s.pose(v(l, c), x, y, .4); yeux(s, x, y + l * .56, 24, 1.3, (-.5 if x > 0 else .5, .8))
    return s


def marrons_du_feu():
    s = Scene(980, 860); buches(s, 250, 0); s.pose(lueur(420, "#FF8A2E", .7), 0, 110, 0, "centre").pose(flamme(230), 0, 40, 0).pose(flamme(170, 16), -92, 28, 0).pose(flamme(170, -16), 92, 26, 0); p = taille(prendre("i:capsule", large=330, c1="#3E4148", c2="#23252A"), .56, 1); s.pose(p, 0, 120, .4)
    m = Scene(200, 200); m.pose(boule(96, "#6E3416", .8, .92), 0, 0, 0).pose(taille(boule(62, "#D9B07A", 0, .34), 1), 0, 4, 0); m = m.im.crop(m.im.getbbox())
    for x, y, a in ((-90, 178, 16), (88, 180, -20), (0, 196, 4), (-46, 150, -10), (48, 148, 24), (0, 262, -12), (-60, 286, 30)): s.pose(tourne(m, a), x, y, .35)
    return s


def lait_sur_le_feu():
    s = Scene(980, 900); buches(s, 230, 0); s.pose(lueur(420, "#FF8A2E", .7), 0, 90, 0, "centre").pose(flamme(170, 16), -92, 24, 0).pose(flamme(170, -16), 92, 22, 0).pose(flamme(150), 0, 20, 0)
    q = Scene(700, 700); pot(q, ((0, 220), (24, 262), (150, 270), (190, 276)), "#4F86B8"); q.pose(taille(boule(276, "#FFFDF4", .3, .34), 1), 0, 150, .1); o = napper(q.im.crop(q.im.getbbox()), "#FFFDF4", .24, 1.7, 6, "#8E8A80", 5); tiges(s, [[(110, 210), (260, 250)]], 30, 26, "#3E4148", .3)
    s.pose(o, 0, 96, .4)
    for x, y, d in ((-60, 300, 92), (44, 304, 104), (0, 330, 88)): s.pose(boule(d, "#FFFDF4", .5, .84), x, y, .2, "centre")
    return s


def cremaillere():
    s = Scene(980, 980); tiges(s, [[(-150, 0), (6, 420)], [(150, 0), (-6, 420)], [(0, 60), (0, 420)]], 26, 22, BOIS, 0); s.pose(boule(44, "#D8C49A", .2, .8), 0, 396, .3, "centre"); s.pose(lueur(300, "#FF8A2E", .7), 0, 60, 0, "centre").pose(flamme(120, 10), -44, 0, 0).pose(flamme(120, -10), 44, 0, 0)
    fil(s, [(0, 380), (0, 260)], "#5A5F66", 13); fil(s, [(-86, 196), (-60, 262), (0, 276), (60, 262), (86, 196)], "#5A5F66", 11); pot(s, ((76, 116), (100, 172), (160, 206), (204, 178)), "#3E4148"); pot(s, ((202, 200), (216, 200)), "#5A5F66"); s.pose(taille(boule(170, "#D9843A", .5, .26), 1), 0, 200, 0)
    for i, c in enumerate(("#D8402E", "#F2C93A", "#4F9ACB", "#7FB04A")):
        for e in (-1, 1): t = .18 + i * .20; s.pose(teinter(prendre("fanion", haut=52), c, .9), e * (1 - t) * 150, t * 420 - 62, .3)
    return herbe(s, (-150, -10, 120), (150, -10, 120))


def gateau_d_eau():
    s = Scene(960, 1040); tiges(s, [[(-112, 0), (-92, 220)], [(112, 0), (92, 220)], [(0, -14), (0, 220)]], 28, 26, "#8E9AA6", 0); [fil(s, [(-104 + y * .06, y), (104 - y * .06, y)], "#8E9AA6", 11) for y in (64, 150)]
    def etage(y, l, h, c): q = Scene(960, 700); pot(q, ((0, l * .97), (h, l)), c); q.pose(taille(boule(l, EAU, .4, .30), 1), 0, h - l * .15, 0); return s.pose(napper(q.im.crop(q.im.getbbox()), EAU, .34, 1.3, int(l), "#1E4F74", 5), 0, y, .3)
    etage(196, 300, 104, "#F3C2CE"); etage(286, 212, 92, "#FBF0DA"); s.pose(boule(70, "#D8322C", .8), 0, 372, .4); fil(s, [(0, 436), (18, 478)], "#5A8A3A", 8)
    return s.pose(goutte_d_eau(56), 0, 96, .1).pose(flaque(190, EAU, 66, 2), 0, -40, 0)


def serres_comme_des_sardines():
    s = Scene(960, 960); t = truite(420, "#5E86A8", "#EEF3F6", "#3A5E7E", "#FF8A8A"); t = tranche(t, 0, 0, .56, 1); c = prendre("i:conserve", large=330, c1="#E2B23A", c2="#C9D0D6"); L, H = c.size; s.pose(c, 0, 0, 0).pose(taille(boule(270, "#3A4148", 0, .34), 1), 0, H - 104, 0)
    for x, y, a in ((-66, 196, -86), (80, 196, -95), (-30, 176, -88), (34, 172, -92)): s.pose(tourne(t, a), x, y, .35)
    y, x = np.mgrid[0:H, 0:L]; a = np.asarray(c).copy(); a[..., 3] = np.where(y > H * .155 + H * .135 * np.sqrt(np.clip(1 - ((x - L / 2) / (L * .44)) ** 2, 0, 1)) - 4, a[..., 3], 0); s.pose(Image.fromarray(a, "RGBA"), 0, 0, .3)
    return s.pose(tourne(taille(prendre("i:jeton", large=230, c1="#DDE2E6", c2="#9AA4AC"), 1, .36), -28), 206, 190, .3)


RECETTES = {
    "pot-aux-roses": pot_aux_roses, "anguille-sous-roche": anguille_sous_roche, "aiguille-dans-le-foin": aiguille_dans_le_foin, "cheveu-sur-la-soupe": cheveu_sur_la_soupe, "goutte-d-eau": goutte_d_eau_du_vase,
    "pomme-de-discorde": pomme_de_discorde, "carotte-et-baton": carotte_et_baton, "argent-du-beurre": argent_du_beurre, "casseroles": casseroles, "huile-sur-le-feu": huile_sur_le_feu,
    "os": tomber_sur_un_os, "pave-dans-la-mare": pave_dans_la_mare, "chou-blanc": chou_blanc, "fin-des-haricots": fin_des_haricots, "creme-de-la-creme": creme_de_la_creme,
    "poireau": poireau_qui_attend, "epouvan-ail": epouvan_ail, "fourchette-de-prix": fourchette_de_prix, "boite-aux-l-huitres": boite_aux_l_huitres, "cadran-sole-aire": cadran_sole_aire,
    "statue-de-la-liber-the": statue_de_la_liber_the, "fil-a-couper-le-beurre": fil_a_couper_le_beurre, "torchon-qui-brule": torchon_qui_brule, "pieds-dans-le-plat": pieds_dans_le_plat, "coeur-d-artichaut": coeur_d_artichaut,
    "pain-sur-la-planche": pain_sur_la_planche, "addition-salee": addition_salee, "vol-au-vent": vol_au_vent, "oeufs-dans-le-meme-panier": oeufs_dans_le_meme_panier, "citron-presse": citron_presse,
    "lapin-pose": lapin_pose, "trois-pommes": trois_pommes, "tomber-dans-les-pommes": tomber_dans_les_pommes, "compter-pour-des-prunes": compter_pour_des_prunes, "conteur-de-salades": conteur_de_salades,
    "marrons-du-feu": marrons_du_feu, "lait-sur-le-feu": lait_sur_le_feu, "cremaillere": cremaillere, "gateau-d-eau": gateau_d_eau, "sardines": serres_comme_des_sardines,
}


if __name__ == "__main__":
    args = [a for a in sys.argv[1:] if not a.startswith("--")]; sortie = sys.argv[sys.argv.index("--vue") + 1] if "--vue" in sys.argv else None; ids = [a for a in args if a != sortie]; faits = []
    for nom, f in RECETTES.items():
        if ids and nom not in ids: continue
        im = f(); im = im.rendu() if isinstance(im, Scene) else im; pied = im.info.get("pied"); im = taille(im, min(1, 380 / im.height, 340 / im.width)); plus = PngInfo()
        if pied: plus.add_text("pied", pied)
        im.save(os.path.join(IMAGES, "composes", "curio-" + nom + ".png"), pnginfo=plus); faits.append((nom, im)); print(nom, im.size, flush=True)
    if sortie:
        # À l'échelle du jeu sur l'herbe, avec un artisan pour repère ; puis en grand
        F = composer._police(12); col = 7; c, h = 262, 262; lig = -(-len(faits) // col); o = Image.new("RGB", (col * c, lig * h), "#6E8A5A"); d = ImageDraw.Draw(o)
        for k, (n, im) in enumerate(faits):
            x, y = k % col * c, k // col * h; g = taille(im, min(1, 224 / im.height, 190 / im.width)); o.paste(g, (x + 4, y + 236 - g.height), g); p = taille(im, 66 / im.height); o.paste(p, (x + c - 6 - p.width, y + 236 - p.height), p); d.text((x + 4, y + 242), n, font=F, fill="white")
        o.save(sortie); print(sortie, o.size)
