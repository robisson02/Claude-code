#!/usr/bin/env python3
"""Prépare les artisans peints pour que le jeu puisse les recolorer et les habiller.

    heros.py [classe…]     lit art/planches/heros-N.webp, écrit public/ressources/heros/<classe>-<h|f>.webp (face et dos),
                           leurs masques <classe>-<h|f>-m.webp et le plan src/rendu/heros.json

Dans les peintures, la peau est verte, les cheveux bleus, le tablier rouge. Chaque pixel reçoit une étiquette, puis on tire :
- une base A : les zones toujours recolorées y sont grises (127 = ton moyen, 255 = deux fois plus clair), le reste garde ses couleurs ;
- des masques M sur trois rangées : (peau, cheveux, tablier), (chemise, iris, galon), (ceinture, sabots, -).
Le jeu calcule : sortie = A × (1 − somme des parts) + rampe(couleur voulue, clarté de A) × part, zone par zone (src/rendu/artisan.ts).
"""
import json, os, sys, time
from concurrent.futures import ProcessPoolExecutor
import numpy as np
from PIL import Image, ImageDraw
from scipy import ndimage as ndi
from decouper import decouper, reduire

ICI = os.path.dirname(os.path.abspath(__file__)); RACINE = os.path.dirname(os.path.dirname(ICI)); ART = os.path.join(RACINE, "art")
SORTIE = os.path.join(RACINE, "public", "ressources", "heros"); PLAN = os.path.join(RACINE, "src", "rendu", "heros.json")
VUES = ("h-avant", "h-arriere", "f-avant", "f-arriere")
MARGE, FIN = 4, 3                                          # FIN : pixels par unité de hauteur de la table
PEAU, CHEVEUX, TABLIER, CHEMISE, IRIS, GALON, CEINTURE, SABOTS = range(8)

# Tout est en % de la vue (largeur, hauteur), dans l'ordre de VUES. Zones : boîtes (x0, y0, x1, y1) ou polygones [(x, y)…].
# haut : taille relative ; buste : centre x, haut y, côté du carré (en % de la hauteur), de face puis de dos ;
# tete : centre x, ligne y, largeur, inclinaison (degrés) ; main : x, y ; cou : bas de la tête ; yeux : cx, cy, rx, ry (rayons en % de la hauteur) ;
# galon : x0, x1, y du haut de la recherche de l'ourlet ; ruban : zones rouges qui prennent la couleur du galon ;
# plus / moins : zones forcées en tablier, ou jamais ; ceinture, sabots : où prendre le cuir.
CLASSES = {
    "levainqueur": dict(haut=250, buste=((52, -1, 45), (53, -1, 45)), cou=(33, 29, 32, 29),
        tete=((54, 9, 38, 3), (53, 11, 38, 0), (54, 11, 43, 0), (54, 11, 41, 0)), main=((10, 61), (92, 65), (10, 61), (92, 63)),
        yeux=(((39.6, 17.7, 1.8, 2.1), (52.1, 19.7, 2.7, 2.4)), ((37.6, 17.7, 2.0, 2.4), (51.0, 19.5, 2.8, 2.6))),
        galon=((22, 61, 62), None, (22, 61, 62), None), ombre=.60,
        ruban=((), ([(48, 62.5), (50.5, 60.2), (54, 58), (57.6, 57.3), (58.6, 56.1), (60.5, 55.8), (63, 56.3), (66.5, 56.4), (69.8, 58), (72, 60), (72, 76), (50, 77)],),
               (), ([(48, 60.8), (50.5, 58), (53.5, 56.2), (57, 55.4), (58.3, 54), (60, 53.8), (62, 54.6), (65.5, 54.5), (69, 55.8), (71, 57.5), (72, 60), (71, 74), (50, 75)],)),
        ceinture=(((21, 24, 82, 52),), ((28, 25, 78, 53),), ((21, 24, 82, 50),), ((28, 24, 78, 52),)),
        sabots=(((8, 78, 84, 101),),) * 4,
        pain=(([(0, 53), (8, 51), (20, 52), (26, 55), (26, 72), (0, 72)], [(67, 69), (71, 66), (84, 64.5), (101, 64), (101, 86), (80, 86), (69.5, 80.5), (65.8, 75)]),
              ([(0, 61), (8, 62.5), (20, 68), (31, 69.5), (30, 73.5), (26, 78), (18, 82), (0, 83)], [(75.6, 54), (80, 58), (86, 60), (92, 59.5), (96, 57.5), (101, 55), (101, 71), (81.5, 69.7), (78.6, 65), (76.6, 60)]),
              ([(0, 51), (10, 50.5), (22, 51), (28, 54), (28, 72), (0, 72)], [(67, 67), (71, 64), (86, 61.5), (101, 61.5), (101, 83), (80, 83), (69.5, 78.5), (65.8, 73)]),
              ([(0, 59.5), (8, 60), (20, 65.5), (31, 67.5), (30, 71), (26, 75), (18, 79), (0, 80)], [(74.5, 53.5), (80, 58.5), (86, 59.5), (92, 58.5), (96, 56.5), (101, 54), (101, 71), (83, 68.4), (80, 65), (77.3, 60.4), (75.5, 57)])),
        toile=([(21, 57), (72, 57), (72, 88), (52, 88), (52, 82), (21, 82)], [(22, 57), (84, 57), (84, 83), (55, 83), (55, 90), (22, 90)]) * 2),
    "patissorcier": dict(haut=205, buste=((54, -1, 60), (54, -1, 60)), cou=(52, 49, 52, 49),
        tete=((57, 14, 47, 0), (57, 14, 46, 0), (59, 14, 50, 0), (55, 14, 48, 0)), main=((8, 62), (95, 60), (7, 64), (92, 62)),
        yeux=(((30.8, 35.0, 2.9, 3.7), (51.3, 38.4, 4.1, 4.1)), ((30.7, 35.2, 2.7, 3.5), (51.2, 37.9, 3.8, 4.0))),
        ombre=.56, dore=True, galon=(None,) * 4,
        effacer=(([(17, 37), (23.5, 37), (25.5, 39.5), (24.8, 42), (25.5, 44.5), (24.5, 47), (17, 47)], [(50.3, 47.5), (51.3, 45.2), (50.9, 43.9), (56, 43.5), (62, 44), (62, 51.5), (48, 51.5), (48.3, 49.2)]), (), (), ()),
        plus=(([(26, 74), (52, 74), (51.5, 84), (36, 88.5), (26, 83)],), ([(54, 74), (77, 74), (79, 83), (70, 88), (56, 83)],), ([(24, 74), (50, 74), (49, 84), (34, 88.5), (23, 83)],), ([(51, 74), (74, 74), (76, 83), (66, 88), (53, 83)],)),
        acier=(([(58, 67.5), (60, 66.3), (62.5, 69), (63, 66.5), (65, 64.8), (67.5, 67.5), (71, 70), (72, 76.5), (66, 78), (64.5, 79.3), (58.5, 80.3), (55, 78.5), (54.2, 71.5)],),
               ([(35.5, 67), (38.5, 64.8), (40, 67), (42, 68.5), (44.5, 66.2), (46.5, 69.5), (49, 72.5), (48.5, 78.5), (43.5, 80.3), (39.5, 79), (38.5, 77.3), (32, 78), (29.5, 75.5), (31.5, 70)],),
               ([(57.5, 69), (59.5, 66.3), (62, 68.5), (64, 66.5), (66, 64.3), (68.5, 67), (72, 69), (73, 75), (67, 77.3), (65, 78.7), (59.5, 79.8), (56, 78), (55, 71)],),
               ([(32.5, 67), (36, 64.8), (38, 67), (40, 68), (42, 65.8), (44, 69), (47, 72), (47, 78), (41.5, 79.8), (37.5, 78.7), (36.5, 76.8), (30, 77.3), (27.5, 75), (29, 70)],)),
        ceinture=(((30, 61, 66, 71),), ((38, 61, 73, 70),), ((28, 61, 62, 71),), ((38, 61, 70, 70),)), sabots=(((36, 87, 70, 101),),) * 4),
    "bouchevalier": dict(haut=270, buste=((49, -1, 44), (51, -1, 44)), cou=(30, 21, 28, 22),
        tete=((48, 5.2, 23, 0), (52, 7, 27, 0), (48, 7.4, 32, 0), (52, 8, 34, 0)), main=((8, 62), (93, 55), (8, 62), (91, 57)),
        yeux=(((38.3, 11.0, 1.6, 1.5), (47.0, 11.7, 2.1, 1.6)), ((38.1, 14.0, 1.7, 1.6), (47.2, 14.5, 2.2, 1.9))),
        galon=((17, 65, 66), None, (15, 65, 66), None), taches=True, gris=.10, bande=(.3, 2.0),
        acier=(([(7.8, 32.6), (12.3, 18.9), (22.5, 12), (32.8, 10.3), (33.8, 12.9), (30.7, 18.9), (25.6, 32.6), (21.5, 36), (20.5, 46.3), (3, 43), (0, 34)], [(62.5, 30), (64.5, 24), (69.5, 16.5), (75.5, 12.5), (85, 12), (101, 15), (101, 49), (80, 50.5), (78.9, 41.2), (67.6, 36.9)]),
               ([(0, 33), (12.8, 20.6), (22.5, 15.1), (30, 14), (38.5, 17.2), (42.8, 25.7), (42.8, 32.6), (40.7, 38.6), (37.5, 42), (35.3, 51.5), (32, 53), (9, 53), (0, 48)], [(69.6, 7.7), (77, 7.2), (101, 12.9), (101, 40.3), (82.4, 42.9), (81.4, 30.9), (73.9, 18.9), (70.7, 12)]),
               ([(0, 33), (12.6, 18.9), (20.9, 14.6), (29.3, 13.4), (30.3, 17.2), (27.2, 25.7), (23, 30.9), (23, 36), (20.9, 46.3), (3.1, 42.9), (0, 38)], [(62.8, 31), (65, 24.5), (70, 18), (77, 13.5), (86, 13.5), (101, 18), (101, 49), (79.5, 50.5), (78.5, 41.2), (66.9, 36.9)]),
               ([(0, 34), (13.3, 22.3), (22.1, 16.3), (31, 15.4), (39.8, 18.9), (43.8, 27.4), (43.1, 36), (39.8, 41.2), (36.5, 52.3), (8, 53), (0, 48)], [(69.7, 12), (77.4, 11.7), (101, 15.4), (101, 41.2), (81.9, 43.7), (80.8, 32.6), (73, 20.6)])),
        moins=(((25, 13, 34.5, 35.2), (54, 14, 66, 37.5)), ((58, 77, 95, 101),), ((24, 13, 33.5, 35.2), (52, 16, 65, 37.5)), ((58, 77, 95, 101),)),
        plus=((), ([(41, 20), (47, 18.5), (67, 39), (62, 44), (56, 39)], [(71, 14), (78, 18), (72, 31), (66, 41), (62, 37), (68, 27)]), (), ([(40, 21), (46, 20), (65, 41), (60, 45), (54, 39)], [(68, 17), (76, 18), (70, 32), (64, 43), (60, 38), (66, 28)])),
        ruban=((), ([(58, 54), (62, 52.3), (70, 52.3), (73.5, 56), (73.5, 71), (56, 71), (56, 58)],), (), ([(57, 55), (60, 54), (63, 53.3), (69, 53.3), (73, 57), (73, 71), (55, 71), (55, 58)],)),
        ceinture=(([(20, 47), (30, 50.8), (45, 53.3), (58, 53), (68, 51), (76, 47.7), (76, 53.8), (67, 57.5), (55, 59), (42, 59), (30, 57), (20, 53.5)],), ([(30, 51), (45, 53), (57, 52.5), (68, 50.5), (79.5, 46.3), (80, 51.5), (70, 55.5), (56, 57.8), (42, 58), (30, 57.5)],)) * 2,
        sabots=(((8, 80, 42, 95), (60, 83, 90, 101)), ((12, 85, 46, 101), (58, 82, 88, 94)), ((8, 80, 42, 95), (60, 83, 90, 101)), ((12, 85, 46, 101), (58, 82, 88, 94)))),
    "pateladin": dict(haut=240, buste=((47, -1, 36), (50, -1, 36)), cou=(26, 23, 26, 25),
        tete=((47, 7, 29, 0), (51, 8, 28, 0), (45, 9, 32, 0), (48, 8, 29, 0)), main=((15, 58), (78, 55), (13, 58), (79, 55)),
        yeux=(((38.7, 13.2, 1.1, 1.1), (47.3, 13.4, 1.6, 1.3)), ((36.9, 15.0, 1.4, 1.4), (46.5, 15.5, 1.7, 1.4))),
        pointe=True, galon=((28, 54, 66), (44, 71, 66), (25, 51, 66), (44, 73, 66)),
        acier=(([(30.5, 22), (36.5, 23.4), (36.5, 27), (34, 32), (25.7, 33.2), (20.5, 31), (24, 26)], [(62.7, 22.3), (72.5, 23), (79.3, 32), (72.5, 34.2), (65.9, 33.6), (57.6, 30), (57.6, 25)]),
               ([(35, 25.4), (41.7, 26.7), (44.5, 32), (40, 36.7), (31.9, 36.7), (23, 34.6), (27, 29)], [(67.8, 22.4), (73.5, 22.4), (79.8, 29), (77, 32.3), (71.9, 32.8), (67.8, 27)]),
               ([(31.8, 22.3), (36.8, 23.8), (36.5, 28), (33.5, 32.7), (28.4, 33.6), (21.5, 31.5), (26, 26)], [(58.6, 27), (63.5, 24), (68.6, 24.6), (77.2, 32.5), (70.2, 35.5), (63.5, 34.8), (58.6, 32)]),
               ([(37, 26), (44, 27.6), (45.5, 32), (42.3, 36.7), (33.7, 36.7), (25.3, 34.2), (29.5, 29)],)),
        plus=((), ([(44.5, 24.5), (51, 24.5), (59, 36), (56, 40), (45, 33)], [(62, 27), (66.5, 24), (70, 27), (66, 38), (60, 38)]), (), ([(40, 24.5), (47, 24.5), (54, 36), (51, 40), (44, 34)],)),
        ceinture=(((26, 43, 68, 56),), ((29, 43, 69, 53),), ((24, 43, 66, 56),), ((29, 43, 69, 53),)), sabots=(((10, 71.4, 80, 101),), ((10, 74, 82, 101),)) * 2),
    "fromagicien": dict(haut=235, buste=((50, -1, 58), (51, -1, 60)), cou=(46, 36, 46, 43),
        tete=((50, 10, 53, 0), (52, 10, 56, 0), (50, 11, 54, 0), (51, 10, 56, 0)), main=((8, 68), (94, 67), (8, 68), (93, 67)),
        yeux=(((27.9, 23.0, 3.4, 3.4), (48.1, 25.6, 4.4, 3.6)), ((28.5, 25.3, 3.4, 3.9), (47.4, 28.3, 4.3, 3.9))),
        galon=((14, 57, 76), None, (13, 57, 76), None), 
        ruban=((), ([(49.3, 69), (51, 67.5), (56, 67), (60, 68), (64, 67), (67, 66.5), (70, 64.7), (73.5, 65), (75.2, 66.2), (76, 69), (75.5, 74), (77, 91), (50, 91), (49.2, 73)],),
               (), ([(48.9, 69), (50.5, 67.3), (55, 66.8), (59, 67.5), (64, 66.7), (66.5, 66), (70, 64.5), (73, 65), (75, 66), (75.6, 69), (75.4, 72), (76, 91), (50, 91), (48.8, 72.5)],)),
        ceinture=(([(26.5, 44), (31, 43.5), (37, 47), (43, 45), (48.8, 47), (47.5, 54), (42, 54.5), (37.5, 52), (33, 53), (27.5, 51)], [(24, 47.5), (27.5, 49), (25, 57), (24, 60), (19.5, 59), (20, 53)],
                   [(59.8, 43.8), (64.6, 44.2), (53.8, 56.2), (49.9, 63.5), (43.3, 62.7), (44.1, 57.6), (51.2, 51.7)]), ()) * 2,
        sabots=(((10, 84.5, 45, 97), (54, 88, 78, 101)), ((12, 87, 46, 101), (62, 85, 86, 96)), ((10, 84.5, 45, 97), (54, 88, 78, 101)), ((12, 87, 46, 101), (62, 85, 86, 96)))),
    "merlanceur": dict(haut=285, buste=((48, -1, 32), (48, -1, 34)), cou=(21.5, 22, 24, 24),
        tete=((47, 6, 46, 0), (47, 6.5, 44, 0), (42, 7.5, 48, 0), (42, 7, 42, 0)), main=((9, 59), (91, 62), (10, 59), (91, 63)),
        yeux=(((29.7, 11.1, 1.1, 1.2), (44.5, 11.6, 1.5, 1.3)), ((28.7, 13.9, 1.1, 1.4), (46.8, 14.3, 1.7, 1.6))),
        galon=(None,) * 4, cuissardes=((20, 42, 90, 80), (18, 43.5, 90, 81), (18, 42, 90, 80), (18, 44, 90, 82)), chemise=((22, 21, 73, 45), (21, 24, 68, 46), (22, 22, 73, 46.5), (23, 26, 67, 47)),
        ruban=(([(26, 41), (30, 42.2), (38, 43.2), (46, 42.8), (50, 42.2), (56, 42.7), (62, 42.8), (69, 41.2), (67, 44), (56, 45.3), (45, 45.8), (33, 45), (27, 43.7)], [(27.5, 27.5), (31, 27.5), (32.5, 29), (30, 32), (28.2, 35), (29.5, 38), (30.5, 42.5), (26, 41), (24.5, 36), (24, 33.5), (25.5, 30)],
                [(60.5, 30.3), (66, 28.2), (72, 27.8), (77, 28.8), (80, 31), (80.5, 33), (76, 30.5), (72, 29.5), (66, 30.5), (62, 33), (60, 36), (57.5, 39), (56.5, 43), (49, 43), (49, 39), (51.5, 35), (54.5, 32.5)]),
               ([(29, 43.7), (34, 45), (45, 45.6), (56, 45), (66, 43.8), (66, 46), (58, 47.6), (46, 48), (35, 47.6), (28.5, 46.3)], [(21.5, 32.5), (24, 30.5), (28, 30), (33, 30.6), (38, 32.2), (42, 35), (43, 38), (41, 41), (36, 42.2), (32, 42), (32, 40.7), (37, 40.5), (38.5, 38), (37.5, 34.8), (33, 32.5), (28, 31.5), (24, 32.5), (22, 33.5)]),
               ([(25.5, 42), (29, 43.8), (38, 44.8), (46, 44.5), (50, 43.5), (56, 44.2), (62, 44), (66.5, 42.5), (65, 45.3), (55, 46.6), (45, 47), (33, 46.5), (26.5, 45)], [(28, 30), (31, 29), (34, 30), (34.5, 32), (30, 34.5), (27, 37), (27, 39.5), (29.5, 41), (29, 44), (25.5, 42), (24, 39.5), (22.5, 38), (23, 35), (27, 32.5)],
                [(58, 33), (63, 32), (66, 30.5), (72, 30), (76, 31.5), (79, 34), (76, 33), (71, 31.6), (66, 32.6), (62, 35), (60, 38), (56.5, 41), (55.5, 45), (49, 45), (48.5, 42), (51, 37.5), (54.5, 35)]),
               ([(31, 44.6), (38, 45.8), (48, 46.2), (57, 45.7), (64.5, 44.7), (64, 46.6), (57, 47.4), (48, 47.8), (37, 47.5), (30, 46)], [(24.5, 33.3), (27, 31.6), (31, 31.3), (36, 32.5), (40, 34.7), (42, 37.5), (41.5, 39.7), (38, 41.5), (33.5, 41.7), (33.5, 40.7), (37, 39.8), (38, 37.5), (36.5, 35), (33, 33.2), (29, 32.3), (26, 33.6)])),
        ceinture=(([(26.5, 43.7), (33, 45), (45, 45.8), (56, 45.3), (66.5, 44), (67, 46.3), (66, 48), (70, 52), (68, 55), (62, 56.5), (57.5, 53), (52, 48.2), (40, 47.8), (30, 47), (26.5, 45.8)],),
                  ([(28, 46.3), (35, 47.6), (46, 48), (58, 47.6), (66, 46), (66, 48.7), (58, 49.8), (46, 50.4), (35, 50), (28, 48.3)],),
                  ([(26.5, 45), (33, 46.5), (45, 47), (55, 46.6), (65, 45.3), (65, 47.5), (66, 50), (68, 54), (64, 57), (58, 55), (53, 49.5), (40, 49), (30, 48.4), (26.5, 47)],),
                  ([(30, 46), (37, 47.5), (48, 47.8), (57, 47.4), (64, 46.6), (64, 48.4), (56, 49.5), (48, 50.1), (38, 49.6), (30, 48)],)),
        sabots=(((0, 73.6, 53, 94), (55, 76.6, 96, 101)), ((4, 79.2, 54, 101), (56, 76, 94, 96)), ((0, 74.2, 53, 94), (55, 77.2, 96, 101)), ((4, 80.4, 54, 101), (56, 76.4, 94, 96)))),
    "traitreur": dict(haut=205, buste=((54, -1, 50), (50, -1, 50)), cou=(43, 43, 43, 43), col=38, ombre=.55, gris=.12,
        tete=((72, 15, 44, 12), (66, 14, 44, 10), (70, 15, 46, 12), (62, 14, 46, 10)), main=((10, 60), (92, 63), (8, 62), (91, 63)),
        yeux=(((42.4, 27.8, 1.5, 1.5), (60.6, 28.4, 2.9, 1.8)), ((40.0, 29.7, 1.8, 1.9), (60.3, 29.7, 3.2, 2.2))),
        galon=((20, 54, 64), (55, 82, 64), (20, 56, 64), (53, 81, 64)),
        moins=(([(38, 54), (41, 55), (46, 55.5), (52, 57), (56, 58), (58, 57.2), (62, 57.3), (66.5, 56.5), (66.5, 59.5), (60, 60.3), (55, 60), (48, 59), (42, 57), (37, 56)],), ((43, 55, 74, 60),),
               ([(38, 54.3), (41, 55.3), (46, 55.8), (52, 57.3), (56, 58.3), (58, 57.5), (62, 57.6), (66.5, 56.8), (66.5, 59.8), (60, 60.6), (55, 60.3), (48, 59.3), (42, 57.3), (37, 56.3)],), ((41, 55, 72, 60),)),
        meche=((), ([(56, 8), (60, 7.5), (67, 7.8), (69.5, 9.5), (68, 11), (62, 12.4), (58, 12.6), (57, 11.3), (57.7, 10)],), (), ([(50.7, 11.8), (49.5, 9.5), (51, 7.8), (58, 6.8), (62.5, 8), (62.5, 10), (58, 11.2), (53, 11.8)],)),
        ceinture=(([(38, 54), (41, 55), (46, 55.5), (52, 57), (56, 58), (58, 57.2), (62, 57.3), (66.5, 56.5), (66.5, 59.5), (60, 60.3), (55, 60), (48, 59), (42, 57), (37, 56)],),
                  ([(44, 55.5), (50, 57), (58, 57), (64, 56), (70, 55.3), (74, 55), (74, 57.5), (70, 58.7), (62, 59.3), (54, 59.6), (47, 58.8), (43.5, 57.5)],),
                  ([(38, 54.3), (41, 55.3), (46, 55.8), (52, 57.3), (56, 58.3), (58, 57.5), (62, 57.6), (66.5, 56.8), (66.5, 59.8), (60, 60.6), (55, 60.3), (48, 59.3), (42, 57.3), (37, 56.3)],),
                  ([(42, 55.5), (48, 57), (56, 57), (62, 56), (68, 55.3), (72, 55), (72, 57.5), (68, 58.7), (60, 59.3), (52, 59.6), (45, 58.8), (41.5, 57.5)],)), sabots=(((32, 84, 84, 101),),) * 4),
    "legumancien": dict(haut=285, buste=((50, -1, 48), (50, -1, 48)), cou=(36, 36, 36, 35),
        tete=((49, 19, 48, 4), (55, 20, 50, -3), (46, 16.5, 46, 3), (55, 16, 50, -3)), main=((9, 58), (92, 60), (7, 57), (93, 55)),
        yeux=(((29.6, 25.0, 1.4, 1.2), (47.8, 25.8, 2.5, 1.7)), ((25.8, 27.0, 2.0, 2.1), (44.8, 27.6, 2.8, 2.5))),
        galon=((20, 53, 58), (54, 78, 58), (18, 43, 57), (56, 80, 57)),
        ceinture=(((28, 45.5, 66, 51.5),), ((40, 47.5, 71, 53),), ((25, 45, 53, 51),), ((44, 45.5, 70, 51),)),
        sabots=(((12, 81.5, 48, 95), (58, 84.5, 82, 101)), ((18, 88, 54, 101), (58, 84, 86, 96)), ((10, 82.5, 42, 96), (50, 84.5, 72, 101)), ((22, 87.5, 56, 101), (62, 83, 88, 96)))),
}


def lisse(a, b, x):
    t = np.clip((x - a) / (b - a), 0, 1)
    return t * t * (3 - 2 * t)


def tsv(a):
    """Teinte (degrés), saturation, valeur."""
    M, m = a.max(-1), a.min(-1); d = M - m; r, g, b = a[..., 0], a[..., 1], a[..., 2]; dd = np.where(d < 1e-6, 1, d)
    h = np.where(M == r, ((g - b) / dd) % 6, np.where(M == g, (b - r) / dd + 2, (r - g) / dd + 4)) * 60
    return h, np.where(M < 1e-6, 0, d / np.maximum(M, 1e-6)), M


def clarte(a):
    return a @ np.array([.30, .59, .11], np.float32)


def flou(x, s):
    return ndi.gaussian_filter(np.asarray(x, np.float32), s, mode="nearest")


def fermer(m, r):
    """Bouche les creux de m plus étroits que 2 r."""
    p = int(r) + 2; g = np.pad(m, p); return (ndi.distance_transform_edt(ndi.distance_transform_edt(~g) <= r) > r)[p:-p, p:-p] | m


def milieu(x, m, p=.56):
    """Centile p de x dans la zone m."""
    return float(np.quantile(x[m], p)) if m.any() else 1.0


def zone(formes, h, l):
    """Masque de boîtes et de polygones donnés en %."""
    im = Image.new("1", (l, h)); d = ImageDraw.Draw(im)
    for f in formes or ():
        pts = [(f[0], f[1]), (f[2], f[1]), (f[2], f[3]), (f[0], f[3])] if isinstance(f, tuple) else f
        d.polygon([(x * l / 100, y * h / 100) for x, y in pts], fill=1)
    return np.asarray(im)


def ajuster(u, v, bon, degre, tolere):
    """Courbe douce qui suit les points sûrs de v, sourde aux accidents."""
    poids = bon.astype(np.float32)
    for _ in range(12):
        doux = np.polyval(np.polyfit(u, v, degre, w=poids + 1e-6), u); poids = bon / (1 + ((v - doux) / tolere) ** 2)
    return doux


def ourlet(t, g, H, L, bande=(.8, 3.0), pointe=False):
    """Bande qui suit le bas du tablier, rond ou en pointe : g = x de gauche, x de droite, hauteur où commencer à chercher."""
    r = np.zeros_like(t); x0, x1, y0 = int(g[0] * L / 100), min(L, int(g[1] * L / 100)), int(g[2] * H / 100); c = t[y0:, x0:x1]
    bon = c.any(0)
    if bon.sum() < 12:
        return r
    n = c.shape[0]; ix = np.arange(c.shape[1]); u = ix / len(ix) * 2 - 1; bas = np.where(bon, n - 1 - np.argmax(c[::-1], 0), 0).astype(np.float32)
    if pointe:
        s = int(np.argmax(ndi.median_filter(bas, 15))); doux = np.minimum(ajuster(u, bas, bon & (ix <= s), 1, H * .004), ajuster(u, bas, bon & (ix >= s), 1, H * .004))
    else:
        doux = ajuster(u, bas, bon, 3, H * .004)
    d = (doux[None] - np.arange(n)[:, None]) * np.cos(np.arctan(np.gradient(doux)))[None]; r[y0:, x0:x1] = c & (d > H * bande[0] / 100) & (d < H * bande[1] / 100)
    return r


def preparer(a, nom, i):
    """Rend (A en RGBA, masques (h, l, 8), clartés moyennes du cuir), en flottants de 0 à 1, pour une vue RGBA."""
    a, al = a[..., :3].copy(), a[..., 3]; K = CLASSES[nom]; H, L = al.shape; Z = lambda f: zone(f, H, L); de = lambda c, vide=(): (K.get(c) or (vide,) * 4)[i]
    y, x = np.mgrid[0:H, 0:L].astype(np.float32); py, px = y * 100 / H, x * 100 / L; tete = py < K["cou"][i]; r = H / 100

    pain = np.zeros((H, L), np.float32)
    if K.get("pain"):                                      # poings de pain : une croûte dorée, même là où la peinture verdit
        h, s, v = tsv(a); lu = clarte(a); p = Z(de("pain")) & ndi.binary_opening((s > .40) | (v < .35) | (h > 50), iterations=2); pain = flou(p, r * 1.1); vert = lisse(36, 46, h)[..., None] * pain[..., None]
        croute = lu[..., None] * np.array([1.0, .735, .42], np.float32) / .78
        a = a * (1 - vert) + np.clip(croute, 0, 1) * vert

    for cle, t0, t1, g in (("effacer", 60, 130, 1.2), ("meche", 196, 250, .8)):   # taches de la peinture : on y prolonge la peau, ou les cheveux
        z = Z(de(cle)); h, s, v = tsv(a); ok = (h > t0) & (h < t1) & (s > .3) & (al > .9)
        if z.any():
            z = z & (~ok | (cle == "effacer")); ok &= ~z; bord = .42 + .58 * lisse(0, r * .8, ndi.distance_transform_edt(al > .5))
            a[z] = (np.stack([flou(a[..., c] * ok, r * g) for c in range(3)], -1) / np.maximum(flou(ok, r * g), 1e-4)[..., None] * bord[..., None])[z]
    h, s, v = tsv(a); lum = clarte(a); hr = (h + 180) % 360 - 180; moins = Z(de("moins")) & (hr > -32) & (hr < 17) & (s > .45)
    if moins.any():                                        # du cuir rougi redevient du cuir
        a[moins] = np.clip(lum[..., None] * np.array([1.62, .82, .42], np.float32), 0, 1)[moins]; h, s, v = tsv(a); lum = clarte(a); hr = (h + 180) % 360 - 180
    yeux = np.zeros((H, L), bool); fond = np.zeros((H, L), bool)
    for cx, cy, rx, ry in (K["yeux"][i // 2] if i % 2 == 0 else ()):
        d = ((x - cx * L / 100) / (rx * r)) ** 2 + ((y - cy * H / 100) / (ry * r)) ** 2; yeux |= d < 1; fond |= d < .74

    # étiquettes sûres
    vert = (h > 56) & (h < 176) & (s > .20) & (v > .05)
    bleu = (h >= 186) & (h < 264) & (s > .20) & (v > .04)
    rouge = (hr > -32) & (hr < 13.5) & (s > .50) & (v > .07)
    creme = (h > 18) & (h < 54) & (s > K.get("gris", .06)) & (((s < .44) & (v > .42)) | ((s < K.get("ombre", .46)) & (v > .46))) & ~Z(de("sabots")) & (py > K.get("col", 0))
    or_ = (h > 26) & (h < 52) & (s > .36) & (v > .42)

    # la peau remplit le visage : joues dorées, lèvres, narines et traits compris
    peau = np.where(tete, fermer(vert & tete, r * 2.4), fermer(vert, r * .8)) & ~bleu & ~(yeux & ~vert)
    peau &= ~(tete & creme & (s < .34) & (py > K["cou"][i] - 9)) & ~(~tete & (creme | rouge | (~vert & (v > .30) & (h < 50))))
    peau |= vert
    # les cheveux gardent leurs reflets blancs et les traits entre les mèches
    chev = bleu | (fermer(bleu, r * (1.2 if nom == "patissorcier" else .7)) & ~vert & ((s < .16) | ((h > 150) & (h < 285)) | (v < .12)) & ~yeux)
    peau &= ~chev
    # le tablier, ses plis sombres ; les piqûres dorées restent dorées
    plus = Z(de("plus")); rouge = (rouge & ~peau) | (plus & ~peau & ~chev & (s > .42) & (hr < 30) & ~or_)
    tabl = (rouge | (fermer(rouge, r * (.45 if i % 2 == 0 or not K.get("taches") else 1.1)) & ~(or_ & (i % 2 == 0 or not K.get("taches"))) & ~moins)) & ~peau & ~chev
    toile = Z([K["toile"][i]]) & ~(pain > .5) & (s < .50) & (v > .17) & ~peau & ~chev & ~tabl if K.get("toile") else np.zeros_like(peau)
    if toile.any():
        toile = fermer(toile, r * .9) & Z([K["toile"][i]]) & ~peau & ~chev & ~tabl & ~(pain > .5) & (v > .13) & ((s < .62) | ((py < 77) & (hr > 14))); c, n = ndi.label(toile); t = np.bincount(c.ravel()); t[0] = 0; toile = t[c] > H * 1.2
    acier = Z(de("acier"))                                 # le métal garde sa couleur
    creme &= ~peau & ~chev & ~tabl & ~toile & ~yeux & ~acier & (pain < .2)
    chem = fermer(creme, r * .9) & ~peau & ~chev & ~tabl & ~toile & ~yeux & ~acier & (v > .24) & (s < .66) & (pain < .2)
    if K.get("cuissardes"):                                # Merlanceur : pas de tablier, ses cuissardes en prennent la couleur
        chem = Z([K["chemise"][i]]) & ~peau & ~chev & ~Z(de("ruban")) & (v > .16) & ~Z(de("ceinture"))
        brun = Z([K["cuissardes"][i]]) & ~peau & ~chev & ~chem & ~Z(de("ceinture")) & ~Z(de("sabots")) & (v > .10)
        bretelles = Z(de("ruban")) & ~peau & ~chev & ~chem & (v > .10) & (v < .62); tabl = brun | bretelles

    dore = (h > 22) & (h < 46) & (s > .46) & (v > .12) & ~peau & ~chev & ~chem & ~yeux & ~Z(de("ceinture")) & ~Z(de("sabots")) if K.get("dore") else np.zeros_like(peau)
    if dore.any():
        dore = fermer(dore, r * .5) & ~peau & ~chev & ~yeux & ~rouge & ~Z(de("ceinture")) & ~Z(de("sabots")) & ~acier; chem &= ~dore; tabl &= ~dore
    # un étiquetage lissé : ni poivre ni sel, une frontière nette
    lots = np.stack([flou(m, r * .10) for m in (peau, chev, tabl, chem, toile, dore)] + [np.zeros((H, L), np.float32)], 0); lots[6] = np.clip(1 - lots[:6].sum(0), 0, 1)
    e = np.where(al > .02, lots.argmax(0), 6); peau, chev, tabl, chem, toile, dore = (e == n for n in range(6)); nat = e == 6
    peau &= ~(yeux & ~vert); nat |= yeux & ~vert & ~chev

    # clartés ramenées à 1 pour le ton moyen de chaque zone
    G = np.zeros((H, L, 3), np.float32); moy = {}
    for m, p, exposant in ((peau, .56, 1.2), (chev, .60, .90), (tabl, .56, .95), (chem, .86, 1.25), (dore, .60, 1.0)):
        k = milieu(lum, m & (al > .5), p); G[m] = np.clip((lum[m] / k) ** exposant * .5, 0, 1)[:, None]
    # joues, nez et lèvres : d'autant plus roses que la peinture s'éloigne du vert
    rose = flou(np.where(peau, 1 - lisse(12, 64, np.where(h > 300, 0, h)), 0), r * .12) * peau * lisse(.10, .30, v)
    G *= 1 + rose[..., None] * np.array([.30, -.13, -.09], np.float32)
    # l'étoffe garde un peu de la chaleur de ses ombres
    if chem.any():
        c = a / np.maximum(lum, .05)[..., None]; c0 = np.median(c[chem], 0); G[chem] *= np.clip(1 + .55 * (c[chem] / c0 - 1), .8, 1.25)

    # ce qui reste naturel : ni vert, ni olive, ni bleu au bord des zones
    N = a.copy(); mv = lisse(42, 50, h) * (1 - lisse(178, 190, h)); ss = s * (1 - .75 * lisse(60, 95, h)); c = np.stack([np.ones_like(ss), 1 - ss * .37, 1 - ss], -1)
    c *= (lum / np.maximum(clarte(c), .05))[..., None]; N = N * (1 - mv[..., None]) + np.clip(c, 0, 1) * mv[..., None]
    pres = lisse(.02, .15, flou(chev, r * .5)) * lisse(182, 190, h) * (1 - lisse(262, 275, h)); N = N * (1 - pres[..., None]) + (lum[..., None] * np.array([1.04, .99, .93], np.float32)) * pres[..., None]
    voile = lisse(.06, .12, s) * (1 - lisse(.42, .55, s)) * lisse(-46, -38, hr) * (1 - lisse(12, 18, hr)) * lisse(.35, .5, v); N = N * (1 - voile[..., None]) + lum[..., None] * voile[..., None]
    if toile.any():                                        # pantalon de boulanger : ombres adoucies et petits carreaux fins
        w = flou(toile, r * 1.3); o = flou(lum * toile, r * 1.3) / np.maximum(w, 1e-3); o /= milieu(o, toile); t = np.deg2rad(-7); p = r * 1.9
        u, q = x * np.cos(t) + y * np.sin(t), -x * np.sin(t) + y * np.cos(t); f = (lisse(-.25, .25, np.sin(u * 2 * np.pi / p)) + lisse(-.25, .25, np.sin(q * 2 * np.pi / p))) / 2
        teinte = np.array([.83, .79, .72], np.float32) * (1 - f[..., None]) + np.array([.42, .42, .44], np.float32) * f[..., None]
        trait = np.clip(lum / np.maximum(flou(lum, r * .5), .05), 0, 1) ** .6
        N[toile] = np.clip(teinte * (o ** 1.15 * trait)[..., None], 0, 1)[toile]

    # zones habillées : galon, ceinture, sabots, iris
    galon = ourlet(tabl & ~Z(de("ruban")), K["galon"][i], H, L, K.get("bande", (.8, 3.0)), K.get("pointe", False)) if K["galon"][i] else np.zeros_like(tabl)
    galon |= (Z(de("ruban")) & tabl) | dore
    cuir = nat & ~yeux & (v > .10) & (h > 6) & (h < 50) & (s > .16) & (pain < .3) & ~acier
    ceint = Z(de("ceinture")) & cuir & ((s > .34) | (v < .5)) & ~((h > 31) & (s > .6) & (v > .5)); sab = Z(de("sabots")) & (cuir | (nat & (v > .08))) & (pain < .3) & ~ceint
    iris = fond & ~vert & nat & ~((v > .58) & (s < .40)); G[iris] = np.clip((lum[iris] / max(.06, milieu(lum, iris & (lum > .08), .6))) ** .8 * .5, .10, .85)[:, None]; iris_w = lisse(.05, .20, v)

    A = np.where((nat & ~iris)[..., None], N, G); A[toile] = N[toile]; A[iris] = G[iris] * iris_w[iris][:, None] + N[iris] * (1 - iris_w[iris][:, None])
    parts = [peau, chev, tabl & ~galon, chem, iris, galon, ceint, sab]; M = np.stack([flou(m, .6) if n != IRIS else m * iris_w for n, m in enumerate(parts)], -1)
    if pain.any():                                         # la peau se fond dans la croûte
        g = np.clip((lum / milieu(lum, peau & (al > .5), .56)) ** 1.2 * .5, 0, 1)[..., None]; pb = pain[..., None]; ici = (peau | (nat & (flou(peau, r * .8) > .02))) & (pain > .01)
        A[ici] = (N * pb + g * (1 - pb))[ici]; M[ici, PEAU] = (1 - pain)[ici]
    M /= np.maximum(1, M.sum(-1, keepdims=True))
    cuirs = [milieu(lum, z & (al > .5), .55) if z.sum() > 30 else 0 for z in (ceint, sab)]
    return np.dstack([np.clip(A, 0, 1), al]).astype(np.float32), M.astype(np.float32), cuirs


def appui(al):
    """Milieu et largeur de ce qui touche le sol : les 9 % du bas de la silhouette."""
    xs = np.where((al[int(al.shape[0] * .91):] > .43).any(0))[0]
    return int((xs.min() + xs.max()) / 2), int(xs.max() - xs.min() + 1)


def sources(n, noms):
    """Les vues des classes demandées, découpées dans la planche heros-n : {nom de la vue: RGBA flottant}."""
    P = next(p for p in json.load(open(os.path.join(ART, "listes", "heros.json"), encoding="utf-8")) if p["id"] == f"heros-{n}")
    c, l = map(int, P["grille"].split("x")); voulus = [x["nom"] if x["nom"].split("-")[0] in noms else "-" for x in P["cases"]]
    if set(voulus) == {"-"}:
        return {}
    r = {}
    for nom, b, _ in decouper(os.path.join(ART, "planches", f"heros-{n}.webp"), c, l, voulus):
        H = CLASSES[nom.split("-")[0]]["haut"] * FIN; r[nom] = np.asarray(reduire(b, round(b.shape[1] * H / b.shape[0]), H).convert("RGBA")).astype(np.float32) / 255
    return r


def visage(K, i, forme):
    """Le milieu des yeux (en %) et leur écart (en % de la hauteur) ; de dos, à la même hauteur, au milieu de la tête."""
    (ax, ay, *_), (bx, by, *_) = K["yeux"][i // 2]; h, l = forme
    return [round((ax + bx) / 2 if i % 2 == 0 else K["tete"][i][0], 1), round((ay + by) / 2, 1), round((bx - ax) * (l if i % 2 == 0 else l * .97) / h, 2)]


def planche(tache):
    n, noms = tache; t = time.time(); vues = sources(n, noms); plan, dit = {}, []
    for nom in dict.fromkeys(v.split("-")[0] for v in vues):
        K = CLASSES[nom]; plan[nom] = {"haut": K["haut"], "vues": {}}; poids = []
        for sexe in "hf":
            deux = [(i, *preparer(vues[f"{nom}-{VUES[i]}"], nom, i)) for i in range(4) if VUES[i][0] == sexe]
            H = max(A.shape[0] for _, A, _, _ in deux) + 2 * MARGE; L = sum(A.shape[1] + 2 * MARGE for _, A, _, _ in deux); x = 0
            base = np.zeros((H, L, 4), np.uint8); masques = np.zeros((3 * H, L, 3), np.uint8)
            for i, A, M, cuirs in deux:
                h, l = A.shape[:2]; X = x + MARGE; Y = MARGE; base[Y:Y + h, X:X + l] = np.round(A * 255)
                m = np.round(np.dstack([M, np.zeros((h, l, 1))]) * (A[..., 3:] > .02) * 15) * 17
                for k in range(3):
                    masques[k * H + Y:k * H + Y + h, X:X + l] = m[..., 3 * k:3 * k + 3]
                plan[nom]["vues"][VUES[i]] = {"r": [X, Y, l, h], "pied": appui(A[..., 3]), "tete": K["tete"][i], "main": K["main"][i], "buste": K["buste"][i % 2], "yeux": visage(K, i, A.shape[:2]), "cuir": [round(c, 3) for c in cuirs]}
                x += l + 2 * MARGE
            f = os.path.join(SORTIE, f"{nom}-{sexe}")
            Image.fromarray(base, "RGBA").save(f + ".webp", quality=86, method=5, alpha_quality=90)
            Image.fromarray(masques, "RGB").save(f + "-m.webp", lossless=True, quality=90, method=5)
            poids += [os.path.getsize(f + s) // 1024 for s in (".webp", "-m.webp")]
        dit.append(f"{nom} : {' + '.join(map(str, poids))} Ko")
    return plan, f"{', '.join(dit)}, {time.time() - t:.1f} s"


if __name__ == "__main__":
    noms = [n for n in CLASSES if not sys.argv[1:] or n in sys.argv[1:]]; os.makedirs(SORTIE, exist_ok=True)
    plan = json.load(open(PLAN, encoding="utf-8")) if os.path.exists(PLAN) else {}
    with ProcessPoolExecutor(3) as ex:
        for p, texte in ex.map(planche, [(n, noms) for n in range(1, 5)]):
            plan.update(p); print(texte) if p else None
    with open(PLAN, "w", encoding="utf-8") as f:
        f.write("{\n" + ",\n".join(f'  {json.dumps(k)}: ' + json.dumps(plan[k], separators=(",", ":")) for k in CLASSES if k in plan) + "\n}\n")
    print(sum(os.path.getsize(os.path.join(SORTIE, f)) for f in os.listdir(SORTIE)) // 1024, "Ko")
