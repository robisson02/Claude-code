#!/usr/bin/env python3
"""Les meubles de l'Arrière-boutique, sans rien peindre de neuf : le lit de salade, et de quoi repeindre au rouleau (à pâtisserie).

    python3 outils/art/composes/_chez-soi.py [id…] [--vue planche.png]     écrit art/images/composes/chez-soi-<id>.png ; ensuite : plan_atlas.py, puis atlas.py communs
"""
import importlib.util, os, sys

DOSSIER = os.path.dirname(os.path.abspath(__file__)); sys.path.insert(0, os.path.dirname(DOSSIER))
import composer
from composer import *


def _de(zone, *noms):
    s = importlib.util.spec_from_file_location("outils_" + zone.replace("-", "_"), os.path.join(DOSSIER, zone + ".py")); m = importlib.util.module_from_spec(s); s.loader.exec_module(m); return [getattr(m, n) for n in noms]


pot, tourne, torchon = _de("_curiosites", "pot", "tourne", "torchon")
LAITUE = ("#A9CF5A", "#8CBF4A", "#C3DE78", "#74A93E")


def lit_de_salade():
    """Un grand saladier plein de feuilles, un oreiller de guimauve, une couverture à carreaux ; les couverts à salade font la tête de lit."""
    s = Scene(1100, 1000); feuille = lambda h, c, a: tourne(prendre("i:feuille", haut=h, c1=c, c2="#5E8F3A"), a); tete = lambda l, c: taille(prendre("i:chou", large=l, c1=c), 1, 1)
    # La tête de lit : une louche et une fourchette de bois
    for x, a, o in ((-96, 14, "o:louche"), (96, -14, "o:fourchette")): s.pose(tourne(prendre(o, haut=370, c1="#B07A3C", c2="#8A5A2C"), a), x, 160, 0)
    # Les feuilles du fond dépassent, puis le saladier, puis celles qui débordent devant
    for i, (x, y, a) in enumerate(((-236, 196, 52), (-168, 236, 30), (-84, 262, 12), (0, 270, 0), (84, 262, -12), (168, 236, -30), (236, 196, -52))): s.pose(feuille(168, LAITUE[i % 4], a), x, y - 40, .25)
    pot(s, ((0, 236), (26, 300), (96, 452), (150, 520), (170, 528)), "#4F7FA8", 0, 0, .5); pot(s, ((170, 538), (190, 538)), "#F4EAD2", 0, 0, .3)
    s.pose(taille(boule(500, "#7FB043", 0, .42), 1), 0, 82, 0)
    for i, (x, y, l) in enumerate(((-150, 214, 176), (150, 214, 176), (-60, 238, 180), (62, 240, 180), (-196, 160, 150), (196, 160, 150))): s.pose(taille(tete(l, LAITUE[(i + 1) % 4]), 1, 1), x, y - 60, .3)
    # L'oreiller, puis la couverture, et le bord replié
    o = taille(boule(250, "#FBE3E6", .5, .46), 1); s.pose(o, 0, 214, .45); s.pose(taille(boule(200, "#FFF4F2", .3, .36), 1), 0, 232, 0)
    d = rogner(taille(torchon(560, 300, "#D8453C"), .84), "ellipse", 0, 0, 1, 1); s.pose(d, 0, 26, .4)
    s.pose(rogner(taille(torchon(500, 130, "#FBF4E6"), .84), "ellipse", 0, 0, 1, 1), 0, 166, .3)
    for x, y, a, i in ((-226, 96, 118, 0), (-128, 62, 150, 1), (128, 62, 210, 2), (226, 96, 242, 3)): s.pose(feuille(124, LAITUE[i], a), x, y, .35)
    return s


def pots_de_peinture():
    """On repeint au rouleau : deux boîtes de couleur, et un rouleau à pâtisserie qui a déjà servi."""
    s = Scene(760, 640)
    def boite(x, y, l, h, c):
        pot(s, ((0, l), (h, l)), "#B9C0C6", x, y, .7); pot(s, ((h * .26, l + 3), (h * .72, l + 3)), "#F6EBD2", x, y, .2); pot(s, ((h - 4, l + 12), (h + 10, l + 12)), "#D5DADF", x, y, .8)
        s.pose(taille(boule(l * 1.0, c, .5, .36), 1), x, y + h - l * .14, 0)
        for dx, long in ((-.30, .55), (-.08, .30), (.22, .74)): fil(s, [(x + dx * l, y + h + 4), (x + dx * l + 2, y + h - h * long)], c, 17)
    boite(-104, 40, 176, 150, "#D8453C"); boite(86, 0, 192, 160, "#4F9FC4")
    r = tourne(prendre("o:rouleau", haut=430, c1="#C98F4E", c2="#8A5A2C"), -62); s.pose(r, 18, 146, .45)
    return s


RECETTES = {"lit-de-salade": (lit_de_salade, 430), "pots-de-peinture": (pots_de_peinture, 230)}


if __name__ == "__main__":
    args = [a for a in sys.argv[1:] if not a.startswith("--")]; sortie = sys.argv[sys.argv.index("--vue") + 1] if "--vue" in sys.argv else None; ids = [a for a in args if a != sortie]; faits = []
    for nom, (f, large) in RECETTES.items():
        if ids and nom not in ids: continue
        im = f().rendu(); im = im.crop(im.getbbox()); im = taille(im, large / im.width); im.save(os.path.join(IMAGES, "composes", "chez-soi-" + nom + ".png")); faits.append(im); print(nom, im.size, flush=True)
    if sortie:
        v = Image.new("RGB", (sum(i.width + 40 for i in faits) + 40, max(i.height for i in faits) + 80), "#7A5A3A"); x = 40
        for i in faits: v.paste(i, (x, v.height - 40 - i.height), i); x += i.width + 40
        v.save(sortie)
