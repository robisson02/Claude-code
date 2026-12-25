#!/usr/bin/env python3
"""Les clés des donjons, prises au pied de la lettre : une par jeu de mots (art/images/icones/ et icones-hd/), sans rien peindre de neuf.

    _cles.py [forme…] [--vue planche.png]      puis plan_atlas.py, et atlas.py icones-plats

Mêmes outils et mêmes règles que _plats.py : le rouge pur prend la première couleur de l'objet, le bleu pur la seconde.
Une clé se dessine debout, l'anneau en haut, puis penche vers la droite, comme celle des icônes peintes.
"""
import math, os, random, sys
sys.path.insert(0, os.path.dirname(os.path.dirname(os.path.abspath(__file__)))); sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from composer import Scene, boule, contourner, flaque, napper, prendre, taille, tranche
from _plats import BLEU, CLAIR, FONCE, MIE, ROUGE, VERT, P, _foret, eclat, fige, lancer, pate, pluie, rond, sombre, tourne, tourner, trait

ACIER, LAITON, OS = "#B6BABF", "#D9A83E", "#F4E6C6"
ELLIPSE = [("e", 0, 0, 1, 1)]


def cercle(x, y, rx, ry=None, n=26, a0=0, a1=360): return [(x + rx * math.cos(math.radians(a0 + (a1 - a0) * i / n)), y + (ry or rx) * math.sin(math.radians(a0 + (a1 - a0) * i / n))) for i in range(n + 1)]
def anneau(s, y, r=100, e=44, couleur=ROUGE, x=0): return trait(s, cercle(x, y, r), couleur, e)
def creux(l, h, bas=240): s = Scene(l, h); s.oy -= bas; return s   # de la place sous le pied, pour ce qui pend
def penche(s, a=-40): im = s.rendu(); o = Scene(1400, 1300); o.pose(tourne(im.crop(im.getbbox()), a), 0, 0); return o


def fut(s, haut=400, couleur=ROUGE, e=46, dents=((58, 40), (46, 34)), x=0, y=0, bagues=2):
    """Le fût et son panneton. dents : (longueur, épaisseur), de bas en haut."""
    v = y + 12
    for i, (l, h) in enumerate(dents): s.pose(pate(l + 22, h, [("r", 0, 0, 1, 1, .10)], couleur, .22, 3 + i, .08), x + e * .3 + l / 2, v, .3); v += h + 16
    s.pose(pate(e, haut, [("r", 0, 0, 1, 1, .42)], couleur, .52, 2, .08), x, y, .3)
    for i in range(bagues): s.pose(pate(e * (1.55 - .12 * i), 26, [("r", 0, 0, 1, 1, .16)], couleur, .22, 5 + i, .08), x, y + haut - 40 - i * 34, .35)
    return s


# ---------------------------------------------------------------------------------------------------------------------
def antimite():
    """Des ailes de mite, et une boule de naphtaline dans l'anneau."""
    s = Scene(1000, 1100); a = P("i:aile", 270, "#E2CFA4", "#A98C5A")
    for m, x in ((False, 1), (True, -1)):
        for g, dx, y in ((-6, 170, 470), (-46, 140, 390)): im = tourne(a, g); s.pose(im if not m else im.transpose(0), x * dx, y, .3, "centre")
    fut(s, 400); anneau(s, 470, 92); return penche(s.pose(contourner(boule(124, "#F7F6EE", .8), 3, "#8A867A"), 0, 470, .3, "centre"))
def songes():
    """La lune en bonnet de nuit."""
    s = Scene(1000, 1200); fut(s, 400, bagues=1); s.pose(pate(300, 300, [("e", 0, 0, 1, 1), ("-e", .34, -.10, 1.16, .74)], ROUGE, .26, 4, .06), -10, 372, .3); trait(s, [(-106, 520), (-84, 508), (-62, 518)], sombre(ROUGE, .5), 9); trait(s, [(-58, 452), (-36, 440), (-10, 448)], sombre(ROUGE, .5), 9)
    b = pate(230, 190, [("p", [(.0, .92), (.12, .30), (.42, .02), (.78, .10), (1, .52), (.86, .52), (.66, .36), (.62, .92)])], BLEU, .20, 5, .10); s.pose(tourne(b, 16), -78, 596, .4).pose(tourne(pate(176, 46, [("r", 0, 0, 1, 1, .12)], "#FBF4E4", .2, 3, .12), 24), -112, 590, .4).pose(contourner(boule(56, "#FBF4E4", .2), 2, "#8A7A5A"), 58, 652, .3, "centre")
    eclat(s, 110, 560, 74); eclat(s, 160, 440, 46); return penche(s, -30)
def courant():
    """Dis-lui bonjour : une bonne bouille, un éclair, et deux fiches au bout."""
    s = Scene(900, 1300); [s.pose(pate(28, 96, [("r", 0, 0, 1, 1, .3)], ACIER, .5, i), x, 0, .3) for i, x in enumerate((-30, 30))]; s.pose(pate(140, 84, [("r", 0, 0, 1, 1, .16)], BLEU, .22, 3), 0, 82, .3); e = tranche(fige(prendre("i:el-eclair", haut=440)), .14, 0, .84, 1); s.pose(tourne(e, 14), 0, 130, .3)
    s.pose(pate(250, 250, ELLIPSE, ROUGE, .34, 6, .06), 0, 520, .4); [s.pose(boule(30, "#1E1614", .8, 1.25), x, 668, 0, "centre") for x in (-46, 46)]; trait(s, cercle(0, 640, 70, 52, 12, 205, 335), "#1E1614", 13); return penche(s, -34)
def huit():
    s = Scene(900, 1200); fut(s, 380); anneau(s, 436, 84, 44); anneau(s, 592, 72, 42); return penche(s)
def _tire_bande(s, x, y, l=170, h=104):
    """La languette de fer-blanc, enroulée autour de sa petite clé."""
    r, (cx, cy, rx, ry) = tourner(l, h, (1, 1, 1), ACIER, .40, .6, .04, 4); s.pose(contourner(r, 3, "#33373B"), x, y, .4); v = y + r.height - cy; trait(s, [(x + rx * (.86 - t * .036) * math.cos(t * .62), v + ry * (.86 - t * .036) * math.sin(t * .62)) for t in range(23)], "#5E656B", 7); return v
def sardines():
    s = Scene(1100, 1200); t = fige(_foret.truite(330, "#6E9DB4", "#EEF3F2", "#3E6274", "#E8E0C8")); s.pose(tourne(t, -8), -170, 0, .3); trait(s, [(-180, 250), (-90, 262), (0, 236)], ROUGE, 74); v = _tire_bande(s, 0, 170, 190, 110); trait(s, [(0, v - 6), (0, 640)], ACIER, 30); trait(s, cercle(0, 700, 108, 66), ACIER, 32); return penche(s, -24)
def cuisse():
    """Un tour à gauche, un tour à droite, et un très bon bouillon."""
    s = Scene(900, 1200); [s.pose(boule(62, OS, .3), x, 26, .3, "centre") for x in (-24, 24)]; fut(s, 400, OS, 48, ((62, 38), (48, 34)), y=30, bagues=0); im = pate(290, 390, [("e", 0, 0, 1, .74), ("p", [(.03, .46), (.97, .46), (.62, .97), (.38, .97)]), ("e", .36, .80, .64, 1)], ROUGE, .30, 4, .12); s.pose(im, 0, 330, .5); s.im = s.im
    for x, y, l in ((-60, 640, 60), (-84, 590, 40)): s.pose(tourne(pate(l, 20, ELLIPSE, "#F4B08A", .4, 2, trait=0), 52), x, y, 0, "centre")
    return penche(s)
def pied_de_biche():
    """En nougatine : le fer est en caramel, et piqué d'amandes."""
    s = Scene(1000, 1200); trait(s, [(-26, 0), (-14, 70), (0, 130)], ROUGE, 34); trait(s, [(30, 0), (16, 70), (0, 130)], ROUGE, 34); c = [(0, 110), (0, 300), (0, 500), (22, 600), (96, 656), (176, 632), (206, 570)]; trait(s, c, ROUGE, 66, 40); r = random.Random(4)
    for i in range(24): y = 130 + i * 21; x = 0 if y < 520 else (y - 520) * .22; s.pose(tourne(pate(r.uniform(26, 38), r.uniform(15, 20), ELLIPSE, r.choice([OS, "#EBD2A0", "#E2C48C"]), .4, i, trait=1), r.uniform(0, 180)), x + r.uniform(-18, 18), y, .4, "centre")
    [s.pose(tourne(pate(30, 17, ELLIPSE, OS, .4, i, trait=1), g), x, y, .4, "centre") for i, (x, y, g) in enumerate(((92, 650, 20), (136, 648, -20), (176, 622, -50)))]; eclat(s, -10, 470, 54); return penche(s, -36)
def paille():
    """Une paille qui fait l'anneau, le fût, et le panneton."""
    s = creux(1000, 1300); pts = [(0, 0), (0, 120), (0, 240), (0, 360), (0, 440)] + cercle(0, 548, 108, None, 16, 270, -90) + [(-26, 470), (-70, 560), (-130, 690), (-150, 740)]; q = []
    for a, b in zip(pts, pts[1:]): n = max(1, round(math.hypot(b[0] - a[0], b[1] - a[1]) / 13)); q += [(a[0] + (b[0] - a[0]) * i / n, a[1] + (b[1] - a[1]) * i / n) for i in range(n)]
    for y in (24, 84): [trait(s, [(8 + i * 18, y), (8 + (i + 1) * 18, y)], c, 36) for i, c in enumerate((ROUGE, "#FFFBF0", ROUGE, "#FFFBF0"))]
    trait(s, q[::6] + [q[-1]], "#FFFBF0", 42); [trait(s, q[i:i + 3], ROUGE, 41) for i in range(0, len(q) - 3, 6)]; s.pose(contourner(boule(44, "#FFFDF6", .8, 1.2), 2, "#8A98A6"), 0, -36, .2, "centre"); return penche(s, -34)
def frusquin():
    """Une clé d'église, son auréole, et quatre pierres dont on ignore l'usage."""
    s = Scene(900, 1300); trait(s, cercle(0, 712, 116, 34), "#FFE28A", 17); fut(s, 400, dents=((66, 30), (46, 24), (66, 30))); anneau(s, 508, 112, 40); trait(s, [(0, 410), (0, 606)], ROUGE, 32); trait(s, [(-98, 508), (98, 508)], ROUGE, 32)
    [s.pose(contourner(boule(44, BLEU, 1), 2, sombre(BLEU)), 112 * math.cos(math.radians(a)), 508 + 112 * math.sin(math.radians(a)), .3, "centre") for a in (45, 135, 225, 315)]; return penche(s.pose(contourner(boule(58, BLEU, 1), 3, sombre(BLEU)), 0, 508, .3, "centre"))
def sous_sol():
    """La clé de sol, avec un panneton."""
    s = creux(1000, 1300); K = 620; q = [(.00, .28), (-.07, .34), (-.02, .43), (.10, .41), (.16, .30), (.09, .18), (-.06, .16), (-.20, .26), (-.20, .42), (-.07, .58), (.08, .71), (.14, .86), (.07, 1.0), (-.02, .93), (-.04, .78), (.00, .50), (.04, .16), (.05, -.10), (.05, -.30)]
    for i, (l, h) in enumerate(((64, 38), (50, 34))): s.pose(pate(l + 24, h, [("r", 0, 0, 1, 1, .1)], ROUGE, .22, i), .05 * K + 12 + l / 2, -.30 * K - 4 + i * 54, .3)
    trait(s, [(x * K, y * K) for x, y in q], ROUGE, 42); return penche(s, -26)
def impulsion():
    """Un ressort, et une étiquette : on l'a prise sans savoir pourquoi."""
    s = Scene(1000, 1200); fut(s, 130, bagues=0); r = tourne(prendre("i:ressort", haut=360), 27); s.pose(r, 0, 96, .3); anneau(s, 548, 96); e = P("i:etiquette", 250, "#F8EBC8", "#C23A2A"); return penche(s.pose(tourne(e, 40), 190, 400, .4), -30)
def champs():
    """Une couronne de fleurs sur une tige : elle a poussé là."""
    s = Scene(1000, 1200); trait(s, [(4, 0), (-10, 130), (8, 280), (0, 420)], "#5F8F3C", 34); f = P("i:feuille", 170, "#6FA648", "#4A7A30"); [s.pose(tourne(f, g), x, y, .35, "centre") for x, y, g in ((78, 40, -20), (74, 120, -30), (-78, 250, 110))]; trait(s, cercle(0, 530, 112), "#5F8F3C", 24)
    a = prendre("i:fleur", large=122, c2="#F2C230"); b = P("i:fleur", 104, "#FFFDF4", "#F2C230")
    for i in range(8): t = math.radians(i * 45 + 22); s.pose(tourne(a if i % 2 else b, i * 31), 112 * math.cos(t), 530 + 112 * math.sin(t), .4, "centre")
    return penche(s, -32)
def mentine():
    """Givrée : elle s'épluche, puis elle ouvre."""
    s = Scene(900, 1200); g = "#C4E6F2"; fut(s, 400, g, 46, bagues=1); s.pose(napper(prendre("i:agrume", large=300), "#F6FBFF", .16, .9, 5, "#7FA6BA"), 0, 356, .4); s.pose(P("i:feuille", 130, "#6FA648", "#4A7A30", angle=-10), 96, 604, .4); [s.pose(boule(d, "#FFFFFF", .5), x, y, .2, "centre") for x, y, d in ((-10, 240, 26), (14, 150, 20), (62, 60, 22), (-6, 70, 18))]; eclat(s, -120, 640, 60); return penche(s, -36)
def mollets():
    """Une clé à molette, et un œuf mollet entre ses mâchoires."""
    s = Scene(900, 1200); s.pose(pate(84, 430, [("r", 0, 0, 1, 1, .42)], ROUGE, .5, 3), 0, 0, .3).pose(pate(34, 60, [("e", 0, 0, 1, 1)], sombre(ROUGE, .5), .4, 2, trait=0), 0, 26, 0); t = pate(330, 320, [("p", [(.02, .52), (.0, .20), (.08, .0), (.27, .0), (.27, .46), (.71, .46), (.71, .07), (.90, .05), (1, .24), (.96, .60), (.70, .92), (.62, 1), (.38, 1), (.22, .86)])], BLEU, .14, 5, .06); s.pose(t, 0, 372, .4)
    v, _ = tourner(80, 54, (1, .9, 1, .9, 1), LAITON, .3, .6); s.pose(contourner(v, 3, "#4A3410"), 0, 412, .4); o = P("i:oeuf", 138, "#F7E8CE"); s.pose(o, -4, 548, .3); h = 548 + o.height * .70; s.pose(contourner(boule(96, "#F9B52A", .7, .5), 2, "#9A6A14"), 0, h, .2, "centre"); trait(s, [(24, h), (32, h - 50), (28, h - 96)], "#F9B52A", 24, 32); return penche(s, -34)
def cleramel():
    s = Scene(900, 1200); fut(s, 400, FONCE); anneau(s, 480, 104, 52, FONCE); im = s.rendu(); im = tourne(im.crop(im.getbbox()), -40); s = Scene(1200, 1000); s.pose(flaque(420, ROUGE, 90, 5), -40, -26, .1).pose(napper(im, CLAIR, .15, 1.25, 7, sombre(ROUGE), 9), 0, 0, 0); eclat(s, 108, 500, 66); return s
def douze():
    """Une clé plate de douze, avec sa douzaine de perles."""
    s = Scene(900, 1200); s.pose(pate(70, 420, [("r", 0, 0, 1, 1, .2)], ROUGE, .40, 3), 0, 120, .3); s.pose(pate(190, 180, [("e", 0, 0, 1, 1), ("-p", [(.30, .48), (.70, .48), (.76, 1.05), (.24, 1.05)])], ROUGE, .20, 4), 0, 0, .3); hexa = [(.5 + .24 * math.cos(math.radians(60 * i + 30)), .5 + .24 * math.sin(math.radians(60 * i + 30))) for i in range(6)]
    s.pose(pate(250, 250, [("e", 0, 0, 1, 1), ("-p", hexa)], ROUGE, .16, 5), 0, 470, .35); [s.pose(contourner(boule(36, "#FBF8EE", .9), 2, "#7F8A92"), 96 * math.cos(math.radians(30 * i)), 595 + 96 * math.sin(math.radians(30 * i)), .4, "centre") for i in range(12)]
    trait(s, [(-20, 372), (-4, 392), (-4, 296)], BLEU, 12); trait(s, [(8, 372), (22, 390), (34, 368), (10, 298), (36, 298)], BLEU, 12); return penche(s, -38)
def bras():
    """Un biceps au bout d'une clé."""
    s = Scene(1000, 1300); fut(s, 340, BLEU); s.pose(pate(150, 130, [("r", 0, 0, 1, 1, .2)], "#FBF6EA", .2, 3), -14, 306, .4); [trait(s, [(-86, 330 + k * 34), (58, 344 + k * 34)], "#D9CDB2", 7) for k in range(3)]
    s.pose(tourne(pate(290, 190, ELLIPSE, ROUGE, .40, 5), 12), 26, 392, .4).pose(tourne(pate(134, 300, [("e", 0, 0, 1, 1), ("e", .10, .30, .96, 1)], ROUGE, .40, 6), -10), 120, 470, .4); s.pose(pate(176, 156, [("r", .04, .10, 1, 1, .26)], CLAIR, .34, 7), 146, 700, .45); [s.pose(pate(52, 74, [("r", 0, 0, 1, 1, .4)], CLAIR, .45, i), 88 + i * 38, 772 - abs(i - 1.4) * 5, .35) for i in range(4)]; s.pose(tourne(pate(112, 50, [("r", 0, 0, 1, 1, .24)], CLAIR, .4, 3), -12), 142, 724, .45)
    return penche(s, -22)
def mot():
    """Une bulle : il suffit de le dire en premier."""
    s = Scene(1000, 1200); fut(s, 420, bagues=1); s.pose(pate(390, 270, [("r", 0, 0, 1, .82, .20), ("p", [(.38, .70), (.62, .70), (.50, 1)])], "#FFF8E4", .10, 4, .05), 0, 400, .4)
    for i, x in enumerate((-92, 0, 92)): s.pose(contourner(boule(58, ROUGE, .8), 3, sombre(ROUGE)), x, 560 + (14 if i == 1 else 0), .3, "centre")
    return penche(s, -30)
def sole():
    """Elle ouvre en musique, et sent un peu la marée."""
    s = Scene(1000, 1300); fut(s, 340, BLEU, bagues=1); s.pose(pate(190, 120, [("p", [(.5, 0), (1, 1), (.72, .84), (.5, 1), (.28, .84), (0, 1)])], FONCE, .2, 3), 0, 290, .3); n = 34; b = [(.5 + (.5 if i % 2 else .455) * math.cos(2 * math.pi * i / n), .5 + (.5 if i % 2 else .455) * math.sin(2 * math.pi * i / n)) for i in range(n)]
    s.pose(pate(300, 410, [("p", b)], FONCE, .10, 4, .12), 0, 356, .4).pose(pate(222, 338, ELLIPSE, ROUGE, .34, 5, .16), 0, 392, .2); r = random.Random(3); [s.pose(boule(r.uniform(14, 28), FONCE, .1), r.uniform(-62, 62), r.uniform(440, 610), 0, "centre") for _ in range(9)]
    [s.pose(contourner(boule(46, "#FFFFFF", .3), 2, "#2A2622"), x, y, .3, "centre").pose(boule(20, "#1E1614", .6), x + 5, y - 2, 0, "centre") for x, y in ((-20, 668), (38, 690))]; trait(s, [(-58, 716), (-40, 730), (-20, 728)], sombre(ROUGE), 8); trait(s, [(196, 560), (196, 660), (236, 640)], "#33302C", 13); s.pose(tourne(boule(52, "#33302C", .5, .74), 14), 176, 556, .2, "centre"); return penche(s, -24)
def sous_porte():
    """Le bas d'une porte, un peu de lumière dessous, et une clé qui dépasse."""
    s = Scene(1200, 1000); s.pose(pate(620, 60, [("r", 0, 0, 1, 1, .02)], "#8E8272", .06, 3, .2), 0, 0, .3).pose(pate(560, 40, [("r", 0, 0, 1, 1, .02)], "#FFDF86", .3, 2, trait=0), 0, 46, 0); [s.pose(pate(182, 420, [("r", 0, 0, 1, 1, .02)], c, .05, i, .24), -186 + i * 186, 82, .3) for i, c in enumerate(("#8A5C2E", "#9A6834", "#845628"))]
    s.pose(pate(566, 92, [("r", 0, 0, 1, 1, .02)], BLEU, .06, 5, .10), 0, 92, .4); [s.pose(contourner(boule(24, LAITON, .7), 2, "#4A3410"), x, 138, .3, "centre") for x in (-250, -84, 84, 250)]; k = Scene(900, 1200); fut(k, 360); anneau(k, 440, 90, 42); im = k.rendu(); im = taille(tourne(im.crop(im.getbbox()), -78), .72, .56); s.pose(im, 40, -40, .5)
    l = P("i:lettre", 170, "#FBF3DE", "#C23A2A"); return s.pose(tourne(l, -6), -214, -34, .45)
def psydre():
    """L'heure du goûter, goutte à goutte."""
    s = creux(900, 1300); fut(s, 330, bagues=1); v = "#CFE9F0"; im, (cx, cy, rx, ry) = tourner(230, 330, (1, .98, .80, .42, .13, .12, .40, .80, .98, 1), v, .30, .9, .03); s.pose(contourner(im, 3, "#4F7480"), 0, 318, .4); w, _ = tourner(172, 78, (.96, .74, .34, .10), ROUGE, .26, .3); s.pose(w, 0, 512, .1); w, _ = tourner(196, 70, (.62, .92, 1, 1), ROUGE, .26, .4); s.pose(w, 0, 340, .1)
    trait(s, [(0, 505), (0, 420)], ROUGE, 9); [s.pose(contourner(tourner(262, 34, (1, 1), BLEU, .30, .3)[0], 3, sombre(BLEU)), 0, y, .4) for y in (306, 636)]; g = pate(48, 70, [("e", 0, .30, 1, 1), ("p", [(.5, 0), (.92, .5), (.08, .5)])], ROUGE, .4, 2); s.pose(g, -4, -84, .2); s.pose(taille(g, .7), 104, -30, .2); return penche(s, -30)
def corned_beef():
    """On accroche au bord, et on tourne."""
    s = Scene(1100, 1200); b = prendre("i:conserve", large=400); s.pose(b, 0, 0, .3); y = b.height * .60; s.pose(pate(392, 62, [("r", 0, 0, 1, 1, .06)], "#D98A6A", .12, 3, .34, trait=2), 0, y, .2); s.im = s.im; trait(s, [(-196, y + 30), (-80, y + 6), (70, y + 14), (190, y + 60)], ACIER, 50); v = _tire_bande(s, 214, y - 10, 150, 96); trait(s, [(214, v - 6), (236, v + 190)], ACIER, 26); trait(s, cercle(244, v + 244, 88, 54), ACIER, 28); return s
def kit():
    """Un anneau, un fût, un panneton, des vis, et une notice."""
    s = Scene(1200, 1000); s.pose(P("i:plan", 620, "#F1E6C8", "#7D9AB4"), 0, 0, .3); trait(s, cercle(-150, 330, 74), ROUGE, 36); s.pose(tourne(pate(44, 300, [("r", 0, 0, 1, 1, .42)], ROUGE, .5, 2), -58), 70, 246, .5, "centre"); s.pose(tourne(pate(110, 96, [("r", 0, 0, .40, 1, .08), ("r", .2, .04, 1, .40, .08), ("r", .2, .58, .84, .94, .08)], ROUGE, .16, 3), -14), 196, 60, .5)
    vis = Scene(300, 300); vis.pose(pate(16, 74, [("p", [(0, 0), (1, 0), (.8, .84), (.5, 1), (.2, .84)])], ACIER, .5, 2, trait=2), 0, 0, 0).pose(contourner(boule(42, ACIER, .8, .7), 2, "#33373B"), 0, 78, .3, "centre"); trait(vis, [(-10, 80), (10, 80)], "#4A5056", 6); vis = vis.rendu(); vis = vis.crop(vis.getbbox())
    [s.pose(tourne(vis, g), x, y, .5, "centre") for x, y, g in ((-216, 130, 40), (-130, 104, -28), (-60, 170, 70), (-20, 90, 10))]; return s
def rat():
    """Elle gratte un peu, et elle ouvre."""
    s = Scene(1000, 1300); trait(s, [(0, 360), (10, 260), (-6, 150), (0, 0)], "#E8A890", 34, 30); [s.pose(pate(l, h, [("r", 0, 0, 1, 1, .12)], "#E8A890", .24, i), 14 + l / 2, y, .3) for i, (l, h, y) in enumerate(((78, 34, 12), (62, 30, 64)))]
    s.pose(pate(270, 330, [("e", 0, .10, 1, 1), ("e", .16, 0, .84, .60)], ROUGE, .36, 4, .14), 0, 320, .4); [s.pose(contourner(boule(132, ROUGE, .1), 3, sombre(ROUGE)), x, 646, .4, "centre").pose(boule(84, "#F2BBA6", .1), x, 642, .1, "centre") for x in (-96, 96)]; s.pose(pate(210, 196, [("e", 0, 0, 1, .92), ("e", .22, .30, .78, 1)], ROUGE, .36, 6, .12), 0, 500, .45)
    [s.pose(contourner(boule(38, "#FFFFFF", .2), 2, "#2A2622"), x, 616, .2, "centre").pose(boule(20, "#1E1614", .7), x * .9, 614, 0, "centre") for x in (-42, 42)]; s.pose(boule(40, "#E88A7A", .8, .8), 0, 540, .3, "centre"); [trait(s, [(e * 24, 534 + k * 10), (e * 130, 546 + k * 26)], "#4A4038", 5) for e in (-1, 1) for k in (-1, 0, 1)]; [s.pose(pate(22, 34, [("r", 0, 0, 1, 1, .12)], "#FFFDF2", .3, 2, trait=2), x, 484, .3) for x in (-12, 12)]
    [s.pose(pate(58, 40, ELLIPSE, "#F2BBA6", .4, 2), x, 392, .4) for x in (-52, 52)]; return penche(s, -20)
def remonter():
    """Trois tours à gauche : le temps revient."""
    s = Scene(1000, 1200); s.pose(contourner(pate(330, 330, ELLIPSE, BLEU, .06, 3), 2), -30, 130, .3).pose(pate(276, 276, ELLIPSE, "#FFF8E6", .04, 4, .04, trait=2), -30, 157, .1); c = (-30, 295)
    for i in range(12): t = math.radians(i * 30); trait(s, [(c[0] + 104 * math.cos(t), c[1] + 104 * math.sin(t)), (c[0] + (120 if i % 3 else 126) * math.cos(t), c[1] + (120 if i % 3 else 126) * math.sin(t))], "#3A2A1A", 9 if i % 3 == 0 else 6)
    trait(s, [c, (c[0] - 62, c[1] + 40)], "#3A2A1A", 14); trait(s, [c, (c[0] + 20, c[1] - 92)], "#3A2A1A", 10); k = Scene(900, 1100); tube, _ = tourner(92, 300, (1, 1, 1), ROUGE, .34, .6); k.pose(contourner(tube, 3, sombre(ROUGE)), 0, 0, .3); k.pose(pate(120, 34, [("r", 0, 0, 1, 1, .1)], ROUGE, .2, 2), 0, 250, .3)
    k.pose(pate(400, 220, [("e", 0, 0, .54, 1), ("e", .46, 0, 1, 1), ("r", .40, .30, .60, .86, .06), ("-e", .13, .25, .40, .75), ("-e", .60, .25, .87, .75)], ROUGE, .10, 5), 0, 270, .4); im = k.rendu(); return s.pose(tourne(im.crop(im.getbbox()), -34), 96, 150, .5)
def contact():
    """Une clé de camion, son porte-clés, et deux doigts d'étincelle."""
    s = creux(1100, 1300); lame = [(.0, .0), (1, .0), (1, .30), (.80, .36), (1, .44), (1, .54), (.72, .60), (1, .68), (1, .80), (.50, 1), (.0, .86)]; s.pose(pate(76, 330, [("p", lame)], ACIER, .22, 3, .06), 0, 0, .3); trait(s, [(-12, 60), (-12, 310)], "#7E858B", 9); anneau(s, 640, 78, 18, ACIER, 40); s.pose(tourne(P("i:croissant", 170, "#D9943C"), 30), 176, 620, .4, "centre")
    s.pose(pate(220, 290, [("r", 0, 0, 1, 1, .30), ("-e", .36, .05, .64, .24)], "#45403C", .16, 4), 0, 300, .4); s.pose(contourner(boule(74, ROUGE, .8), 3, sombre(ROUGE)), 0, 446, .3, "centre").pose(contourner(boule(56, BLEU, .8), 3, sombre(BLEU)), 0, 366, .3, "centre"); e = fige(prendre("i:el-eclair", haut=130)); return penche(s.pose(e, -76, -56, .2), -34)
def ebauche():
    """Pas encore de dents : elle n'a pas choisi sa porte."""
    s = Scene(900, 1200); s.pose(pate(120, 112, [("r", 0, 0, 1, 1, .08)], ROUGE, .12, 4, .08), 58, 16, .3); fut(s, 400, dents=()); anneau(s, 480, 98, 46); s = penche(s); return pluie(s, 18, (-20, -4, 210, 18), rond(ROUGE, 7, 14), 6)


RECETTES = {"cle-antimite": antimite, "cle-des-songes": songes, "passe-courant": courant, "cle-de-huit": huit, "cle-a-sardines": sardines, "cle-de-cuisse": cuisse, "pied-de-biche": pied_de_biche, "paille-partout": paille, "cle-de-saint-frusquin": frusquin,
            "cle-de-sous-sol": sous_sol, "cle-d-impulsion": impulsion, "cle-des-champs": champs, "cle-mentine": mentine, "cle-a-mollets": mollets, "cleramel": cleramel, "cle-de-douze": douze, "cle-de-bras": bras, "mot-cle": mot, "cle-de-sole": sole,
            "cle-sous-la-porte": sous_porte, "cle-psydre": psydre, "cle-a-corned-beef": corned_beef, "cle-en-kit": kit, "rat-cle": rat, "cle-a-remonter": remonter, "cle-de-contact": contact, "ebauche-de-cle": ebauche}

if __name__ == "__main__": lancer(RECETTES)
