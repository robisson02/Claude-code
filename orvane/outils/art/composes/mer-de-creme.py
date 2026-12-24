"""La Mer de Crème anglaise : aucun de ses décors n'existait en peinture, tous sont sculptés (sculpter.py)."""
import math, os, sys

import numpy as np

sys.path.insert(0, os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
from sculpter import (DROITE, F, HAUT, VERS, arrondie, boite, boule, boyau, bruit, capsule, cylindre, ecume, ellipsoide, extrusion, fondre, grains, hexa, meler, nrm, nuages, oter, pas, pivoter, polygone, revolution, rugueux, sculpter, semer, tailler, tore, tourner, unir)

CASE = 64 * 3.2
CREME, CREME_CLAIRE = hexa("#F4DC96"), hexa("#FFF1C4")


# --- Matières ---------------------------------------------------------------------------------------------------------
def tachete(clair, sombre, f=9, seuil=(.45, .65), graine=1):
    a, b = hexa(clair), hexa(sombre); return lambda p, n: meler(a, b, pas(*seuil, nuages(p, f, 3, graine)))
def bois(clair="#A8703E", sombre="#704422", sens=(14, 3, 14)): return lambda p, n: meler(hexa(clair), hexa(sombre), nuages(p * np.array(sens, F), 1, 3))
def creme(p, n): return meler(CREME, CREME_CLAIRE, pas(.4, .7, nuages(p, 5, 2, 4)))
def biscuit(p, n):
    """Pâte dorée, plus cuite dessus et sur les bords, farinée par endroits."""
    c = meler(hexa("#E9BE74"), hexa("#C0813A"), pas(.35, .75, nuages(p, 7, 3, 2))); return meler(c, hexa("#FBF0D8"), pas(.55, .75, nuages(p, 11, 2, 9)) * pas(.3, .9, n[:, 2]) * .8)
def torchon(p, n):
    a = ((p[:, 0] + .24) / .48 * 5) % 1 < .32; b = ((p[:, 1] + .20) / .30 * 4) % 1 < .32; c = np.full(p.shape, 244, F); c[a | b] = (214, 96, 84); c[a & b] = (176, 52, 48); return c
def flamme(z0, h): return lambda p, n: meler(hexa("#FF9628"), hexa("#FFFAC8"), pas(h, h * .2, np.abs(p[:, 2] - z0)))
OR = {"teinte": "#F0C060", "genre": "metal", "grain": .12}; ARGENTE = {"teinte": "#DDE4EE", "genre": "metal", "grain": .1}; LAITEUX = {"teinte": creme, "genre": "creme", "grain": .12}


def _grain(x, y, cx, cy, a, l, h):
    """Un coup de pinceau ovale, penché de a degrés."""
    c, s = math.cos(math.radians(a)), math.sin(math.radians(a)); X, Y = x - cx, y - cy; return pas(1.2, .75, ((X * c - Y * s) / l) ** 2 + ((X * s + Y * c) / h) ** 2)
def epis(a, r, z, haut, n):
    """Une frise d'épis de blé, debout, de hauteur `haut`, n autour d'un objet de rayon r : 1 là où passe le pinceau."""
    x = ((a * n / (2 * math.pi)) % 1 - .5) * 2 * math.pi / n * r / haut; y = z / haut; g = pas(.040, .020, np.abs(x)) * (y > 0) * (y < .6); g = np.maximum(g, _grain(x, y, 0, .97, 0, .055, .11))
    for s in (-1, 1):
        for k in range(4): g = np.maximum(g, _grain(x, y, s * .105, .46 + k * .135, s * 24, .058, .105))
        g = np.maximum(g, _grain(x, y, s * .15, .22, s * 34, .045, .20))
    return g


# --- La barque-saucière ----------------------------------------------------------------------------------------------
def _bord(y): return .27 + .17 * np.clip(y / .86, -1, 1.4) ** 2 * np.where(y > 0, 1.25, .75)
def _dehors(p): return fondre(ellipsoide(p, (0, 0, .24), (.44, .86, .46)), ellipsoide(p, (0, .86, .33), (.17, .34, .17)), .16)
ANSE = arrondie([(0, -.74, .30), (0, -.98, .46), (0, -1.20, .42), (0, -1.17, .18), (0, -.86, .06)], 7)
def _rame(p, s): a, b = (s * .30, -.12, .38), (s * .86, .42, .0); c = np.array([s * .98, .54, -.05]); return unir(capsule(p, a, b, .026, .030), ellipsoide(tourner(p, -s * 42, c), c, (.10, .17, .045)))
def nef(p):
    x, y, z = p.T; b, d = _bord(y), _dehors(p); dedans = fondre(ellipsoide(p, (0, 0, .29), (.385, .80, .44)), ellipsoide(p, (0, .93, .40), (.115, .36, .14)), .14); L = (0, -1.12)
    return [(np.maximum(oter(np.maximum(d, (z - b) * .86), dedans, .02), -(z + .10)), "argent"), ((np.hypot(d + .02, z - b) - .030) * .8, "or"), (boyau(p, ANSE, .045), "argent"), (_rame(p, 1), "cuiller"), (_rame(p, -1), "cuiller"),
            (boite(p, (0, -.05, .20), (.37, .17, .035), .03), "bois"), (boite(p, (0, -.05, .262), (.24, .15, .035), .03), "torchon"), (np.maximum(ellipsoide(p, (0, .02, -.02), (.36, .72, .10)), z - .03), "creme"),
            (unir(capsule(p, (*L, .44), (*L, .53), .016), cylindre(p, (*L, .55), .085, .016, .01), cylindre(p, (*L, .775), .088, .02, .012), boule(p, (*L, .82), .032),
                  *[capsule(p, (.08 * math.cos(q), L[1] + .08 * math.sin(q), .55), (.08 * math.cos(q), L[1] + .08 * math.sin(q), .775), .011) for q in (.3, 1.87, 3.44, 5.01)]), "or"), (cylindre(p, (*L, .66), .072, .10, .03), "lueur")]
def _argent(p, n):
    a = np.arctan2(p[:, 0], p[:, 1]); m = np.abs((a * 14 / math.pi) % 1 - .5); c = np.broadcast_to(hexa("#C4CEDE"), p.shape); c = meler(c, hexa("#546084"), pas(.055, .02, np.abs(p[:, 2] - .17 - .10 * np.abs(p[:, 1]))) * pas(.36, .22, m) * .9)
    c = meler(c, hexa("#96A0B8"), pas(.5, .62, nuages(p * np.array([5, 5, 22], F), 1.4, 3, 6)) * .55); return meler(c, CREME, pas(.02, -.05, p[:, 2] - .02 - .07 * (nuages(p, 6, 3, 2) - .4)))
NEF = {"argent": {"teinte": _argent, "genre": "metal", "grain": .22}, "or": OR, "cuiller": ARGENTE, "bois": bois(), "torchon": {"teinte": torchon, "grain": .6}, "creme": LAITEUX, "lueur": {"teinte": flamme(.65, .10), "genre": "lueur"}}


# --- Les écueils -----------------------------------------------------------------------------------------------------
def pudding(p, g=1, feu=False):
    x, y, z = p.T; a = np.arctan2(y, x); corps = rugueux(p, ellipsoide(p, (0, 0, .50), (.66, .66, .60)), .035, 5, 2, g); corps = np.maximum(corps, -(z + .06))
    lim = .74 + .10 * np.sin(3 * a + g) + .09 * np.sin(5 * a + 2.1 * g) + .05 * np.sin(9 * a + g); nappe = corps - .055; e = lim - z; k = .09; h = np.clip(.5 - .5 * (nappe - e) / k, 0, 1); nappe = nappe + (e - nappe) * h + k * h * (1 - h)
    c = (.02, .02, 1.13); f = []
    for q, l in ((.5, .30), (2.3, .28), (4.3, .26)):
        d = np.array([math.cos(q), math.sin(q), .34]); d /= np.linalg.norm(d); w = np.array([-math.sin(q), math.cos(q), 0]); m = np.array(c) + d * l * .62
        pts = [(-l * .6, 0), (-l * .38, l * .20), (-l * .28, l * .12), (0, l * .27), (l * .06, l * .13), (l * .32, l * .19), (l * .60, 0), (l * .32, -l * .19), (l * .06, -l * .13), (0, -l * .27), (-l * .28, -l * .12), (-l * .38, -l * .20)]; f.append(extrusion(p, m, d, w, pts, .014, .008))
    return [(corps, "pate"), (semer(p, corps, 5.2, .075, .45, g, .55), "raisin"), (semer(p, corps, 4.4, .055, .5, g + 5, .28), "ecorce"), (nappe, "creme"), (unir(*f), "houx"), (unir(*[boule(p, (c[0] + .075 * math.cos(q), c[1] + .075 * math.sin(q), c[2] + .03), .058) for q in (.2, 2.4, 4.4)]), "baie")]
PUDDING = {"pate": {"teinte": tachete("#7A4424", "#4A2614", 8), "grain": .7}, "raisin": {"teinte": tachete("#3A2030", "#1C0F18", 14), "genre": "glace"}, "ecorce": {"teinte": tachete("#E88A2A", "#C8501E", 5), "genre": "glace"}, "creme": LAITEUX,
           "houx": {"teinte": tachete("#3E8A46", "#1E5C34", 7), "genre": "glace"}, "baie": {"teinte": "#D8302C", "genre": "glace"}}


def cake(p, g=1, mord=None):
    x, y, z = p.T; pts = [(-.56, -.08), (.56, -.08), (.62, .92), (.70, 1.02), (.66, 1.16), (.40, 1.30), (.12, 1.40), (-.14, 1.37), (-.42, 1.28), (-.66, 1.14), (-.69, 1.01), (-.61, .92)]
    d = rugueux(p, extrusion(p, (0, 0, 0), (1, 0, 0), (0, 0, 1), pts, .30, .04), .03, 6, 2, g)
    if mord: d = oter(d, np.minimum(boule(p, mord, .30), boule(p, (mord[0] - .3, mord[1], mord[2] + .16), .24)), .03)
    a = np.arctan2(y, x); pied = np.maximum(extrusion(p, (0, 0, 0), (1, 0, 0), (0, 0, 1), pts, .30, .04) - .06, z - .10 - .06 * np.sin(4 * a + g)); return [(d, "mie"), (semer(p, d, 4.6, .075, .25, g, .5), "raisin"), (semer(p, d, 3.7, .095, .25, g + 3, .30), "cerise"), (semer(p, d, 4.1, .060, .25, g + 8, .34), "ecorce"), (pied, "creme")]
def _mie(p, n):
    pts = [(-.56, -.4), (.56, -.4), (.62, .92), (.70, 1.02), (.66, 1.16), (.40, 1.30), (.12, 1.40), (-.14, 1.37), (-.42, 1.28), (-.66, 1.14), (-.69, 1.01), (-.61, .92)]; d = polygone(p[:, 0], p[:, 2], pts)
    c = meler(hexa("#F0C878"), hexa("#D09A48"), pas(.45, .7, nuages(p, 14, 2, 3))); c = meler(c, hexa("#A87030"), pas(.62, .75, bruit(p, 22, 5)) * .7); return meler(c, meler(hexa("#A85F26"), hexa("#6E3816"), nuages(p, 8, 2, 7)), pas(-.10, -.035, d + .02 * bruit(p, 12, 1)))
CAKE = {"mie": {"teinte": _mie, "grain": .8}, "raisin": PUDDING["raisin"], "cerise": {"teinte": "#C8202C", "genre": "glace"}, "ecorce": {"teinte": lambda p, n: meler(hexa("#F09A30"), hexa("#6FA83A"), pas(.45, .55, bruit(p, 2.2, 3))), "genre": "glace"}, "creme": LAITEUX}


def club(p, g=1):
    x, y, z = p.T; T = [(-.86, 0), (.86, 0), (0, .92)]; t = polygone(x, z, T); o = .02 * nuages(p, 7, 2, g); l = [(np.hypot(np.maximum(t + .05, 0), np.maximum(np.abs(y - c) - .075, 0)) - .045 + np.minimum(np.maximum(t + .05, np.abs(y - c) - .075), 0) - o, "pain") for c in (-.33, 0, .33)]
    v = .035 * np.sin(x * 17 + g) + .03 * np.sin(z * 19 + 2 * g); feuille = np.maximum(t - .055 - v, np.abs(y - .115 - .02 * np.sin((x - z) * 21)) - .022) * .7; feuille2 = np.maximum(t - .06 + v, np.abs(y + .215 - .02 * np.sin((x + z) * 19)) - .022) * .7
    tr = [cylindre(tourner(p, 90, (cx, .215, cz), 0), (cx, .215, cz), .17, .035, .012) for cx, cz in ((.52, .30), (.27, .56), (.74, .08), (.02, .82), (-.30, .54), (-.56, .28))]; garni = np.maximum(t - .015, np.abs(y + .115) - .05)
    pic = capsule(p, (0, 0, .55), (.0, .0, 1.42), .016, .012); olive = ellipsoide(p, (0, 0, 1.22), (.115, .115, .15)); trou = boule(p, (.055, .055, 1.33), .055); return l + [(np.minimum(feuille, feuille2), "salade"), (unir(*tr), "concombre"), (garni, "farce"), (pic, "bois"), (olive, "olive"), (trou, "piment")]
def _concombre(p, n):
    k = np.array([(.52, .30), (.27, .56), (.74, .08), (.02, .82), (-.30, .54), (-.56, .28)], F); r = np.min(np.hypot(p[:, 0:1] - k[None, :, 0], p[:, 2:3] - k[None, :, 1]), 1); return meler(hexa("#DDF0B0"), hexa("#3F8A3C"), pas(.135, .155, r))
def club_mat(farce="#F4A08C", concombre=_concombre): return {"pain": {"teinte": tachete("#FFF4D6", "#F3DDB0", 9, (.5, .85)), "genre": "creme", "grain": .4}, "salade": {"teinte": tachete("#8CCB4A", "#4F9A34", 9), "genre": "glace"}, "concombre": {"teinte": concombre, "genre": "glace"}, "farce": {"teinte": farce, "genre": "creme"}, "bois": "#D8A860", "olive": {"teinte": "#7E9A34", "genre": "glace"}, "piment": {"teinte": "#D83A28", "genre": "glace"}, "creme": LAITEUX}


# --- Ce qui flotte ---------------------------------------------------------------------------------------------------
def vanille(p0, g=1, angle=0):
    p = tourner(p0, angle); x, y, z = p.T; l = []
    for k, (a, h, d) in enumerate(((-.17, .05, .02), (-.06, .05, -.03), (.06, .05, .04), (.17, .05, -.02), (-.11, .13, .03), (.0, .14, -.02), (.11, .13, .02))):
        s = 1 if (k + g) % 2 else -1; q = [(-.92 - .05 * k % .13, a + s * .16, h + .07), (-.55, a + s * .05, h), (0, a * .7, h + d * .5), (.55, a - s * .03, h), (.86 + .04 * (k % 3), a - s * .15, h + .05)]; l.append(boyau(p, arrondie(q, 5), [.022] + [.05] * 18 + [.022, .02]))
    b = lambda c: np.abs(np.hypot(y * .82, (z - .09) * 1.35) - .215) - .02; lien = unir(*[np.maximum(b(c), np.abs(x - c) - .05) for c in (-.30, .34)]) * .7; fl = np.array([.02, .10, .33]); pet = []
    for k in range(5): q = k * 1.2566 + math.pi / 2; d = (DROITE * math.cos(q) + HAUT * math.sin(q)).astype(float); w = np.cross(d, VERS); w /= np.linalg.norm(w); pet.append(extrusion(p0, fl + d * .22, d, w, [(-.22, 0), (-.08, .10), (.11, .13), (.21, .05), (.24, 0), (.21, -.05), (.11, -.13), (-.08, -.10)], .020, .015))
    return [(unir(*l), "gousse"), (lien, "raphia"), (unir(*pet), "petale"), (boule(p0, fl - VERS * .05, .075), "coeur")]
VANILLE = {"gousse": {"teinte": lambda p, n: meler(hexa("#4A2A1A"), hexa("#22120C"), pas(.4, .6, np.abs(np.sin(p[:, 1] * 60 + 3 * bruit(p, 6, 2))))), "genre": "glace"}, "raphia": tachete("#E0B870", "#B0803C", 20), "petale": {"teinte": lambda p, n: meler(hexa("#FFFCF0"), hexa("#F4C8D0"), pas(.12, .02, nrm(p - np.array([.02, .10, .33], F)))), "genre": "givre"}, "coeur": {"teinte": "#F0B030", "genre": "creme"}}


def glacon(p, g=1):
    x, y, z = p.T; r = np.random.default_rng(g); d = np.maximum(ellipsoide(p, (0, 0, .30), (.62, .62, .78)), -(z + .05))
    for k in range(11): q = k * 2.399 + g; h = r.uniform(-.35, .9); n = np.array([math.cos(q), math.sin(q), h]); n /= np.linalg.norm(n); d = np.maximum(d, (p - [0, 0, .34]) @ n.astype(F) - r.uniform(.30, .44))
    d = d - .015; c = np.array([.14, .34, .50]); m = np.array([.30, .93, .22]); m /= np.linalg.norm(m); u = np.cross(m, [0, 0, 1]); u /= np.linalg.norm(u); v = np.cross(u, m); q = p - c.astype(F); a, b, e = q @ u.astype(F), q @ v.astype(F), q @ m.astype(F); rr = np.hypot(a, b)
    tr = np.maximum(rr - .31, np.abs(e) - .07) - .01; th = np.linspace(0, 9.5, 26); zeste = boyau(p, [(-.12 + .15 * math.cos(t) * (1 - t / 22), .02 + .15 * math.sin(t) * (1 - t / 22), .72 + t * .040) for t in th], .032); return [(d, "glace"), (tr, "tranche"), (zeste, "zeste"), (extrusion(p, (.40, .16, .62), (.5, .2, .84), (-.35, .93, 0), [(-.13, 0), (0, .055), (.14, 0), (0, -.055)], .012, .008), "feuille")]
def _tranche(p, n):
    c = np.array([.14, .34, .50]); m = np.array([.30, .93, .22]); m /= np.linalg.norm(m); u = np.cross(m, [0, 0, 1]); u /= np.linalg.norm(u); v = np.cross(u, m); q = p - c.astype(F); a, b = q @ u.astype(F), q @ v.astype(F); r = np.hypot(a, b); s = np.abs(((np.arctan2(b, a) / (2 * math.pi) * 9) % 1) - .5)
    o = meler(hexa("#F2EC9A"), hexa("#D8D24A"), pas(.3, .7, nuages(p, 18, 2, 2))); o = meler(o, hexa("#FBFAE0"), np.maximum(pas(.44, .48, s), np.maximum(pas(.235, .255, r), pas(.045, .025, r)))); return meler(o, hexa("#A8B828"), pas(.275, .29, r))
GLACON = {"glace": {"teinte": lambda p, n: meler(hexa("#A9DCF2"), hexa("#F6FCFF"), np.maximum(pas(.52, .72, nuages(p, 6, 3, 3)), pas(.5, .95, n[:, 2]) * .7)), "genre": "givre", "grain": .3}, "tranche": {"teinte": _tranche, "genre": "glace"}, "zeste": {"teinte": tachete("#C8CC38", "#8FA028", 14), "genre": "glace"}, "feuille": {"teinte": "#4A6A34", "genre": "glace"}, "creme": LAITEUX}


def tasse(p, g=1):
    x, y, z = p.T; mur = revolution(p, (0, 0, .10), [(0, .02), (.20, .02), (.22, .06), (.33, .17), (.42, .34), (.47, .56), (.43, .56), (.38, .35), (.29, .20), (.18, .11), (0, .10)]) - .012; sou = revolution(p, (0, 0, .02), [(0, .0), (.30, .0), (.46, .05), (.68, .11), (.67, .14), (.46, .085), (.30, .05), (0, .05)]) - .012
    q = np.array([.707, -.707]); H = arrondie([(q[0] * .44, q[1] * .44, .56), (q[0] * .66, q[1] * .66, .60), (q[0] * .74, q[1] * .74, .44), (q[0] * .56, q[1] * .56, .26), (q[0] * .36, q[1] * .36, .27)], 6); th = np.maximum(np.hypot(x, y) - .405, np.abs(z - .55) - .012)
    A, B = np.array([.10, .0, .46]), np.array([-.30, .30, 1.30]); m = capsule(p, A, B, .022, .030); bout = ellipsoide(p, B, (.05, .05, .07)); c = B + [.0, .0, -.20]; clo = revolution(p, c, [(0, .08), (.045, .07), (.06, .0), (.105, -.07), (.0, -.07)]) - .008
    return [(mur, "faience"), (sou, "faience"), (boyau(p, H, [.035] * len(H)), "faience"), (th, "the"), (unir(m, bout), "cuiller"), (unir(clo, capsule(p, B, c + [0, 0, .08], .012), boule(p, c + [0, 0, -.095], .026)), "or")]
def faience(bleu="#3C64B0", n=11, bas=.12, haut=.37):
    def f(p, nn):
        r = np.hypot(p[:, 0], p[:, 1]); a = np.arctan2(p[:, 1], p[:, 0]); c = meler(hexa("#FFFAEC"), hexa("#EFE2C4"), nuages(p, 5, 2, 3)); dehors = (nn[:, 0] * p[:, 0] + nn[:, 1] * p[:, 1]) > 0; t = epis(a, .40, (p[:, 2] - bas - .10) * 1.12, haut, n) * dehors * (r > .2) * (p[:, 2] > bas + .08)
        t = np.maximum(t, pas(.022, .010, np.abs(p[:, 2] - .625)) * dehors); t = np.maximum(t, pas(.022, .012, np.abs(r - .60)) * (p[:, 2] < .19)); return meler(c, hexa(bleu), t)
    return {"teinte": f, "genre": "glace", "grain": .15}
TASSE = {"faience": faience(), "the": {"teinte": tachete("#C87A34", "#A85C22", 6), "genre": "glace"}, "cuiller": ARGENTE, "or": OR, "creme": LAITEUX}


# --- L'Auberge du Thé-Hier -------------------------------------------------------------------------------------------
U, W = np.array([.7071, .7071, 0], F), np.array([.7071, -.7071, 0], F)
def _rond(p, angle, z0, r): q = tourner(p, angle); return np.where(q @ U > 0, np.hypot(q @ W, q[:, 2] - z0) - r, 9.), q
def theiere(p):
    x, y, z = p.T; r = np.hypot(x, y); corps = ellipsoide(p, (0, 0, .86), (1.02, 1.02, .80)); corps = np.maximum(fondre(corps, cylindre(p, (0, 0, .16), .70, .10, .05), .10), -(z - .06)); g = W
    bec = boyau(p, arrondie([-g * .80 + [0, 0, .62], -g * 1.20 + [0, 0, .76], -g * 1.42 + [0, 0, 1.12], -g * 1.60 + [0, 0, 1.52], -g * 1.80 + [0, 0, 1.70]], 6), [.27] * 5 + [.24, .22, .20, .18, .17, .16, .155, .15, .145, .14, .135, .13, .125, .12, .12, .115, .115, .12, .125, .13][:20]); bec = oter(bec, boule(p, -g * 1.87 + [0, 0, 1.76], .085), .02)
    anse = boyau(p, arrondie([g * .88 + [0, 0, 1.24], g * 1.30 + [0, 0, 1.42], g * 1.62 + [0, 0, 1.16], g * 1.52 + [0, 0, .74], g * .96 + [0, 0, .52]], 7), .095); pot = fondre(corps, bec, .12); pot = fondre(pot, anse, .06)
    couv = np.maximum(ellipsoide(p, (0, 0, 1.52), (.60, .60, .34)), -(z - 1.52)); couv = unir(couv, tore(p, (0, 0, 1.53), .58, .045), fondre(cylindre(p, (0, 0, 1.88), .06, .06, .02), boule(p, (0, 0, 2.02), .13), .05))
    porte, q0 = _rond(p, 0, .50, .27); por = np.maximum(corps - .025, porte); cadre = np.maximum(corps - .055, np.abs(porte - .025) - .035); poi = boule(p, U * 1.02 + W * .15 + [0, 0, .48], .030); fen, bar, vit, bac, fl = [], [], [], [], []
    for a, z0, rr in ((41, .86, .185), (-41, .86, .185)):
        f, q = _rond(p, a, z0, rr); vit.append(np.maximum(corps - .012, f)); fen.append(np.maximum(corps - .045, np.abs(f - .012) - .026)); bar.append(np.maximum(corps - .032, np.maximum(f, np.minimum(np.abs(q @ W), np.abs(q[:, 2] - z0)) - .013)))
        c = U * 1.05 + [0, 0, z0 - .25]; bac.append(np.maximum(np.maximum(np.abs(q @ W) - .19, np.abs(q[:, 2] - z0 + .25) - .05), np.abs(q @ U - 1.05) - .075)); fl.append(unir(*[boule(q, c + W * s + [0, 0, .085 + .02 * (k % 2)], .062) for k, s in enumerate((-.15, -.05, .05, .15))]))
    # L'auvent rayé, la terrasse de sablé, une table servie, et l'enseigne pendue au bec
    s, u = p @ W, p @ U; auv = np.maximum(np.maximum(np.abs(s) - .40, np.abs((u - 1.05) * .55 + (z - 1.07) * .83) - .020), np.abs(u - 1.05 - .022 * np.cos(s * 45)) - .15); ter = boite(p, (.22, .22, .02), (1.18, 1.18, .075), .05); ter = unir(ter, boite(p, (1.12, 1.12, -.02), (.42, .42, .06), .04)); ter = rugueux(p, ter, .012, 8, 2, 3)
    t = np.array([1.16, .16, 0], F); table = unir(cylindre(p, t + [0, 0, .40], .23, .02, .015), capsule(p, t + [0, 0, .08], t + [0, 0, .40], .03), cylindre(p, t + [0, 0, .11], .12, .015, .01)); tas = unir(revolution(p, t + [.05, .0, .42], [(0, .0), (.05, .0), (.085, .11), (.07, .11), (.0, .03)]), cylindre(p, t + [-.10, .08, .435], .07, .01, .005)) - .006
    sieges = unir(*[unir(cylindre(p, t + [dx, dy, .22], .115, .03, .025), capsule(p, t + [dx, dy, .08], t + [dx, dy, .20], .035)) for dx, dy in ((.30, .12), (-.02, .36))]); e = -g * 1.46 + U * .42 + [0, 0, .80]; ens = extrusion(p, e, W, (0, 0, 1), [(-.17, .11), (-.12, -.10), (.12, -.10), (.17, .11)], .03, .02); chaine = unir(capsule(p, e + W * .1 + [0, 0, .1], e + [0, 0, .34], .011), capsule(p, e - W * .1 + [0, 0, .1], e + [0, 0, .34], .011), capsule(p, e + [0, 0, .34], e - U * .46 + [0, 0, .40], .022), tore(tourner(p, 45), tourner(np.array([e + W * .215 + [0, 0, .01]], F), 45)[0], .06, .02, 1))
    return [(pot, "faience"), (couv, "faience"), (por, "porte"), (cadre, "or"), (poi, "or"), (unir(*fen), "cadre"), (unir(*bar), "cadre"), (unir(*vit), "vitre"), (unir(*bac), "bac"), (unir(*fl), "fleur"), (auv, "toile"), (ter, "sable"), (table, "bois"), (tas, "service"), (sieges, "bois"), (ens, "enseigne"), (chaine, "or")]
def _theiere(p, n):
    a = np.arctan2(p @ -W, p @ U); r = np.hypot(p[:, 0], p[:, 1]); c = meler(hexa("#FFF6E0"), hexa("#EBD9B2"), nuages(p, 3, 3, 3)); bleu = hexa("#3860AC"); z = p[:, 2]; dans = r < 1.10; t = epis(a + math.pi / 20, 1.0, (z - 1.12) * 1.22, .36, 20) * dans * (z > 1.08) * (z < 1.45)
    for z0, e in ((1.06, .018), (1.46, .018), (.28, .030)): t = np.maximum(t, pas(e, e * .5, np.abs(z - z0)) * dans)
    t = np.maximum(t, pas(.030, .016, np.abs(z - 1.60)) * (r < .62)); t = np.maximum(t, pas(.05, .03, np.abs(z - 2.02)) * (r < .2)); t = np.maximum(t, pas(.035, .02, np.abs(z - 1.56 - .3 * ((p @ -W) - 1.63))) * ((p @ -W) > 1.3)); c = meler(c, bleu, t); return meler(c, hexa("#C9B084"), pas(.5, .1, z) * .35)
def _porte(p, n): s = p @ W; c = meler(hexa("#7CC0E0"), hexa("#4C92BC"), nuages(p * np.array([9, 9, 2], F), 1, 2)); return meler(c, hexa("#2A5478"), pas(.42, .48, np.abs((s / .11) % 1 - .5)))
def _vitre(p, n): v = p[:, 2] - .86; c = meler(hexa("#FFC658"), hexa("#FFF0B0"), pas(-.1, .1, v)); return meler(c, hexa("#FFFFFF"), pas(.02, .06, v - .025 * np.abs(np.sin((p @ W + p @ U * .4) * 40))) * .85)
def _toile(p, n): return np.where((((p @ W) / .14) % 1 < .5)[:, None], hexa("#F6EBD2"), hexa("#4F7FC0")).astype(F)
def _sable(p, n):
    d = np.minimum(np.abs((p[:, 0] / .24) % 1 - .5), 9), np.abs((p[:, 1] / .24) % 1 - .5); trou = pas(.10, .05, np.hypot(*d) * .24 / .24 * 1.); return meler(biscuit(p, n), hexa("#8A5626"), trou * (n[:, 2] > .7) * .8)
THEIERE = {"faience": {"teinte": _theiere, "genre": "glace", "grain": .12}, "porte": {"teinte": _porte, "grain": .5}, "or": OR, "cadre": bois("#8A5630", "#5C3418", (9, 9, 9)), "vitre": {"teinte": _vitre, "genre": "lueur"}, "bac": bois(), "fleur": {"teinte": lambda p, n: meler(hexa("#E05A6A"), hexa("#F7C040"), pas(.45, .55, bruit(p, 9, 4)))}, "toile": {"teinte": _toile, "grain": .5}, "sable": {"teinte": _sable, "grain": .6}, "bois": bois(),
           "service": {"teinte": "#FFF6E0", "genre": "glace"}, "enseigne": {"teinte": "#3860AC", "genre": "glace"}}


# --- Scone-Henge -----------------------------------------------------------------------------------------------------
def _scone(p, c, r, h, g, etire=1.):
    """Un scone : un palet levé, fendu à mi-hauteur, au bord craquelé."""
    q = (p - np.asarray(c, F)) / np.array([etire, 1, 1], F); a = np.arctan2(q[:, 1], q[:, 0]); d = rugueux(q, cylindre(q, (0, 0, 0), r * .97, h, min(h, r) * .55), .024, 7, 2, g); taille = np.exp(-((q[:, 2] - .02 * np.sin(3 * a + g)) / (h * .16)) ** 2) * .028; return d + taille
def pilier(p, k):
    """Trois scones empilés, confiture et crème entre eux."""
    x, y, z = p.T; o = [np.minimum.reduce([_scone(p, (.018 * math.sin(j * 2 + 1), .018 * math.cos(j * 3), .17 + .335 * j), .27 - .012 * j, .155, j + 1) for j in range(3)])]; a = np.arctan2(y, x); onde = .022 * np.sin(5 * a + 1) + .016 * np.sin(8 * a)
    o.append(np.minimum(*[cylindre(p, (0, 0, .345 + .335 * j), .275, .028, .026) - onde for j in range(2)]) * .8); o.append(np.minimum(*[cylindre(p, (0, 0, .322 + .335 * j), .272, .018, .016) + onde for j in range(2)]) * .8); return o
def henge(p0, R=1.04, n=8, sans=(0, 3, 6)):
    """Huit piliers ; les linteaux se touchent au milieu des piliers, il en manque trois, dont un tombé devant."""
    p = tourner(p0, 22.5); x, y, z = p.T; a = np.arctan2(y, x); e = 2 * math.pi / n; k = np.round(a / e); c, s = np.cos(k * e), np.sin(k * e); q = np.stack([x * c + y * s - R, -x * s + y * c, z], -1); pi = [np.maximum(d, -(z + .04)) for d in pilier(q, k)]
    k = np.round(a / e - .5); th = (k + .5) * e; c, s = np.cos(th), np.sin(th); q = np.stack([-x * s + y * c, x * c + y * s - R * .955, z], -1); lin = np.where(np.isin(k.astype(int) % n, sans), np.maximum(.05, np.hypot(np.hypot(x, y) - R, z - 1.135) - .40), _scone(q, (0, 0, 1.135), .245, .11, 3, 1.62) * .8)
    p = p0; gros = _scone(p, (0, 0, .38), .36, .40, 7); cr = np.maximum(rugueux(p, ellipsoide(p, (0, 0, .82), (.33, .33, .17)), .03, 6, 2, 2), -(p[:, 2] - .72)); fr = ellipsoide(p, (0, 0, 1.06), (.125, .125, .16)); t = _scone(tourner(p, 24, (.50, 1.32, .10)), (.50, 1.32, .10), .245, .11, 4, 1.62) * .8
    herbe = unir(*[ellipsoide(p, (r * math.cos(w), r * math.sin(w), .0), (.13, .10, .06)) for w, r in ((.05, 1.36), (.5, 1.36), (1.2, 1.30), (2.3, 1.35), (3.0, 1.2), (5.6, 1.33))]); return [(np.minimum.reduce([pi[0], lin, gros, t]), "scone"), (np.minimum(pi[1], cr), "caillee"), (pi[2], "confiture"), (fr, "fraise"), (rugueux(p, herbe, .05, 16, 2, 2), "mousse")]
def _scone_teinte(p, n):
    c = meler(hexa("#F9DCA0"), hexa("#E3AE62"), pas(.35, .7, nuages(p, 6, 3, 2))); c = meler(c, hexa("#BC7832"), pas(.2, .9, n[:, 2]) * pas(.40, .65, nuages(p, 4, 2, 5)) * .75); c = meler(c, hexa("#FFF6E2"), pas(.55, .72, nuages(p, 9, 2, 9)) * pas(.4, .95, n[:, 2])); return meler(c, hexa("#7E8A3C"), pas(.16, -.02, p[:, 2] - .12 * bruit(p, 7, 3)) * .5)
HENGE = {"scone": {"teinte": _scone_teinte, "grain": .9}, "caillee": {"teinte": "#FFF8E8", "genre": "creme", "grain": .2}, "confiture": {"teinte": tachete("#C81E34", "#8E1026", 8), "genre": "glace"}, "fraise": {"teinte": lambda p, n: meler(hexa("#DC2A30"), hexa("#F8E08A"), pas(.028, .016, grains(p, 14, 2, .8)[0])), "genre": "glace"}, "mousse": {"teinte": tachete("#8FA84A", "#5C7A30", 12), "grain": 1.}}


# --- Les bancs de poissons -------------------------------------------------------------------------------------------
BANC = (((.12, .44, .12), -45, 1.), ((-.52, .02, .10), -12, .84), ((.44, -.40, .11), -78, .88))
def _dans(p, k): c, a, s = BANC[k]; return (tourner(p, a, c) - np.array(c, F)) / s
def thetards(p):
    """Des sachets de thé, des yeux ronds, et la ficelle en guise de queue."""
    l = {"sachet": [], "fil": [], "etiquette": [], "oeil": [], "pupille": []}
    for k in range(3):
        s = BANC[k][2]; q = _dans(p, k); x, y, z = q.T; bord = np.maximum(np.abs(x) - .30, np.abs(y) - .36); e = np.clip(-bord / .22, 0, 1); d = np.maximum(np.abs(z) - .018 - .17 * np.sqrt(e * (2 - e)), bord + .012 * np.cos(x * 52) * (np.abs(y) > .3) + .012 * np.cos(y * 52) * (np.abs(x) > .24)); l["sachet"].append((d - .012) * .55 * s)
        f = arrondie([(0, -.36, .02), (.06, -.60, .08), (-.08, -.82, .03), (.04, -1.00, .14)], 5); l["fil"].append(boyau(q, f, .018) * s); e = np.array(f[-1]); l["etiquette"].append(extrusion(q, e + [0, -.06, .07], (1, 0, 0), (0, -.55, .83), [(-.13, -.12), (.13, -.12), (.13, .10), (0, .17), (-.13, .10)], .012, .01) * s)
        for i in (-1, 1): o = np.array([i * .125, .25, .15]); l["oeil"].append(boule(q, o, .092) * s); l["pupille"].append(boule(q, o + [i * .010, .046, .032], .060) * s)
    return [(unir(*v), n) for n, v in l.items()]
def _sachet(p, n):
    q = [_dans(p, k) for k in range(3)]; m = np.argmin([np.maximum(np.abs(a[:, 0]) - .3, np.abs(a[:, 1]) - .36) + np.abs(a[:, 2]) for a in q], 0); a = np.take_along_axis(np.stack(q), m[None, :, None], 0)[0]; c = meler(hexa("#FBEBC4"), hexa("#EBCB90"), nuages(p, 6, 2, 2))
    the = pas(.0, .10, np.minimum(.26 - np.abs(a[:, 0]), .20 - a[:, 1] - .10 * bruit(p, 9, 4)) * (a[:, 1] > -.31)); c = meler(c, meler(hexa("#8A4E22"), hexa("#4A2610"), pas(.4, .6, nuages(p, 16, 2, 7))), the * .85); return meler(c, hexa("#C9995A"), pas(.03, .0, np.abs(np.minimum(.3 - np.abs(a[:, 0]), .36 - np.abs(a[:, 1])) - .055)) * .7)
THETARDS = {"sachet": {"teinte": _sachet, "genre": "creme", "grain": .3}, "fil": {"teinte": "#FFF8E8"}, "etiquette": {"teinte": "#D8483A"}, "oeil": {"teinte": "#FFFDF4", "genre": "glace"}, "pupille": {"teinte": "#1C120C", "genre": "glace"}}


def cremevettes(p):
    """Dodues, bouclées comme un accroche-cœur, la moustache en sucre filé."""
    l = {"chair": [], "moustache": [], "queue": [], "oeil": [], "patte": []}
    for c, a, s in (((.16, .46, .0), -40, 1.), ((-.54, .04, .0), -8, .82), ((.50, -.34, .0), -82, .84)):
        q = tourner(p, a, c); q = (q - np.array(c, F)) / s; th = np.radians(np.linspace(152, -118, 15)); pts = [(.0, -.25 * math.cos(w), .40 + .25 * math.sin(w)) for w in th]; r = list(np.interp(np.arange(15), [0, 2, 5, 10, 14], [.125, .165, .165, .115, .060])); l["chair"].append(boyau(q, pts, r) * s)
        t0 = np.array(pts[0]); e = np.array(pts[-1]); l["queue"].append(unir(*[ellipsoide(pivoter(q, w, e, (0, 0, 1)), e + [0, .12, -.02], (.045, .13, .030)) for w in (-34, 0, 34)]) * s); l["chair"][-1] = np.minimum(l["chair"][-1], capsule(q, t0, t0 + [0, .13, -.05], .085, .035) * s)
        for i in (-1, 1): l["moustache"].append(boyau(q, arrondie([t0 + [i * .04, .10, .02], t0 + [i * .16, .26, .20], t0 + [i * .34, .24, .38], t0 + [i * .52, .06, .40]], 4), .013) * s); l["oeil"].append(boule(q, t0 + [i * .095, .055, .060], .058) * s)
        for k in (2, 3, 4, 12, 13): m = np.array(pts[k]); v = np.array([0, 0, .40]) - m; v /= np.linalg.norm(v); l["patte"].append(unir(*[capsule(q, m + v * .10 + [i * .06, 0, 0], m + v * .20 + [i * .11, 0, -.02], .020, .010) for i in (-1, 1)]) * s)
    return [(unir(*v), n) for n, v in l.items()]
def _chair(p, n):
    b = -np.ones(len(p), F); proche = np.full(len(p), 9., F)
    for c, a, s in (((.16, .46, .0), -40, 1.), ((-.54, .04, .0), -8, .82), ((.50, -.34, .0), -82, .84)): q = (tourner(p, a, c) - np.array(c, F)) / s; d = np.abs(np.hypot(q[:, 1], q[:, 2] - .40) - .25) + np.abs(q[:, 0]) * .5; w = np.arctan2(q[:, 2] - .40, -q[:, 1]); b = np.where(d < proche, np.cos((w - math.radians(112)) * 9.5) * (w < math.radians(120)), b); proche = np.minimum(d, proche)
    return meler(meler(hexa("#FFF4D8"), hexa("#F6DCA8"), nuages(p, 6, 2, 1)), hexa("#D08A3C"), pas(.55, .9, b) * .85)
CREMEVETTES = {"chair": {"teinte": _chair, "genre": "creme", "grain": .15}, "moustache": {"teinte": "#E8A84C", "genre": "glace"}, "queue": tachete("#E2A85A", "#A86A2C", 14), "oeil": {"teinte": "#22140C", "genre": "glace"}, "patte": {"teinte": "#E6B56C"}}


def dandy(p):
    """Le Fish-and-chic : tête d'argent, manteau de panure bien coupé, foulard de soie et chapeau melon ; debout sur la queue, le nez en l'air."""
    q = tourner(p, -112); x, y, z = q.T; ax = arrondie([(0, -.12, .16), (0, .05, .42), (0, -.02, .74), (0, -.04, 1.02), (0, .10, 1.22)], 4); r = list(np.interp(np.arange(len(ax)), [0, 4, 9, 13, 16], [.075, .175, .255, .255, .185])); col = q * np.array([1.30, 1, 1], F)
    corps = boyau(col, ax, r) * .86; bec = fondre(corps, ellipsoide(q, (0, .27, 1.23), (.095, .17, .075)), .10); t = np.maximum(bec, .93 - z - .10 * y); manteau = rugueux(q, np.maximum(corps - .035, z + .10 * y - .95), .045, 9, 3, 4); que = rugueux(q, extrusion(q, (0, -.10, .14), (0, 1, 0), (0, 0, 1), [(-.07, .16), (-.46, -.08), (-.24, -.13), (0, -.03), (.24, -.13), (.46, -.08), (.07, .16)], .050, .035), .02, 12, 2, 3)
    dos = extrusion(q, (0, -.25, .72), (0, 1, 0), (0, 0, 1), [(.08, .32), (-.10, .34), (-.26, .16), (-.19, .04), (-.25, -.10), (-.14, -.18), (.10, -.34)], .030, .020); na = [extrusion(q, (s * .20, .06, .66), (s * .60, -.42, -.68), (.0, -.85, .52), [(-.06, -.08), (.22, -.17), (.33, -.02), (.22, .10), (-.06, .08)], .030, .022) for s in (-1, 1)]
    ec = unir((np.hypot(nrm(col[:, :2] - np.array([0, -.03], F)) - .262, (z - .93 + .16 * y) * 1.0) - .062) * .85, extrusion(q, (.10, .25, .72), (.95, .30, 0), (0, -.12, .99), [(-.06, .16), (.07, .16), (.11, -.18), (-.08, -.17)], .022, .016), extrusion(q, (-.02, .275, .76), (.94, 0, .34), (-.33, -.12, .93), [(-.05, .12), (.05, .12), (.07, -.13), (-.07, -.12)], .020, .015))
    ch = np.array([.0, .02, 1.395]); h = pivoter(q, 12, ch, (1, 0, 0)); cha = unir(np.maximum(ellipsoide(h, ch, (.165, .165, .17)), -(h[:, 2] - ch[2])), revolution(h, ch, [(0, -.02), (.22, .0), (.25, .04), (.225, .025), (0, .025)]) - .008); ru = np.maximum(ellipsoide(h, ch, (.176, .176, .182)), np.abs(h[:, 2] - ch[2] - .052) - .022); yeux, pup, pau = [], [], []
    for s in (-1, 1): o = np.array([s * .125, .155, 1.225]); yeux.append(boule(q, o, .085)); pup.append(boule(q, o + [s * .042, .024, -.010], .052)); pau.append(np.maximum(boule(q, o, .096), -(z - o[2] - .020 + .2 * (y - o[1]))))
    return [(manteau, "panure"), (unir(que, dos, *na), "panure"), (t, "tete"), (ec, "soie"), (cha, "feutre"), (ru, "ruban"), (unir(*yeux), "oeil"), (unir(*pup), "pupille"), (unir(*pau), "paupiere"), (boyau(q, arrondie([(-.090, .31, 1.195), (-.06, .40, 1.200), (0, .44, 1.215), (.06, .40, 1.200), (.090, .31, 1.195)], 4), .015), "bouche")]
DANDY = {"panure": {"teinte": lambda p, n: meler(meler(hexa("#FACB6C"), hexa("#E09C42"), pas(.35, .65, nuages(p, 10, 3, 3))), hexa("#FFEBB4"), pas(.62, .75, bruit(p, 24, 6)) * .8), "grain": 1.}, "tete": {"teinte": lambda p, n: meler(hexa("#7FB0CC"), hexa("#EAF4F4"), pas(.15, -.35, n[:, 2]) * .9), "genre": "glace"}, "soie": {"teinte": "#C8364A", "genre": "glace"}, "feutre": {"teinte": "#33303C", "grain": .5}, "ruban": {"teinte": "#D8B050"},
         "oeil": {"teinte": "#FFFDF4", "genre": "glace"}, "pupille": {"teinte": "#16222E", "genre": "glace"}, "paupiere": {"teinte": "#5E93B4"}, "bouche": {"teinte": "#3A5A72"}}


# --- Les secrets -----------------------------------------------------------------------------------------------------
def scone_creux(p):
    """Un scone parmi d'autres, mais son chapeau bâille, et il en sort de la vapeur : une théière tient au chaud dedans, sur de la crème."""
    bas = _scone(p, (0, 0, .21), .55, .22, 3); bas = oter(bas, cylindre(p, (0, 0, .44), .41, .26, .06), .03); g = np.array([-.36, -.36, .44]); q = pivoter(p, -44, g, W); haut = _scone(q, (0, 0, .58), .56, .15, 6); t = np.array([.06, .06, .44]); th = fondre(ellipsoide(p, t, (.215, .215, .18)), boyau(p, arrondie([t + [-.10, .14, 0], t + [-.18, .27, .06], t + [-.22, .33, .17]], 4), .044), .04)
    an = boyau(p, arrondie([t + [.14, -.10, .08], t + [.28, -.20, .10], t + [.24, -.18, -.06], t + [.13, -.10, -.06]], 4), .026); cou = unir(boule(p, t + [0, 0, .205], .042), tore(p, t + [0, 0, .145], .10, .018)); cr = rugueux(p, cylindre(p, (0, 0, .43), .50, .034, .03), .05, 5, 2, 2); cr = oter(cr, cylindre(p, (0, 0, .43), .37, .20, .02)); fond = cylindre(p, (0, 0, .27), .40, .03, .02)
    return [(np.minimum(bas, haut), "scone"), (unir(cr, fond), "caillee"), (unir(th, an, cou), "faience")]
SCONE_CREUX = {**HENGE, "faience": {"teinte": lambda p, n: meler(hexa("#FFF8E8"), hexa("#3C64B0"), np.maximum(pas(.030, .015, np.abs(p[:, 2] - .49)), pas(.05, .03, np.abs(p[:, 2] - .65)))), "genre": "glace"}}


def cuillere(p):
    """Un manche de cuillère d'argent, planté de travers dans une eau noire comme du café."""
    a, b = np.array([.03, .06, -.14]), np.array([-.34, -.34, 1.02]); m = capsule(p, a, b, .042, .055); m = np.maximum(m, -p[:, 2]); d = (b - a) / np.linalg.norm(b - a); pal = extrusion(p, b - d * .03, d, W, [(-.30, .04), (-.10, .105), (.10, .140), (.22, .095), (.265, 0), (.22, -.095), (.10, -.140), (-.10, -.105), (-.30, -.04)], .030, .022); return [(unir(m, pal), "cuiller"), (extrusion(p, b + d * .02 - VERS * .02, d, W, [(-.07, .035), (.08, .055), (.12, 0), (.08, -.055), (-.07, -.035)], .030, .01), "or")]
CUILLERE = {"cuiller": ARGENTE, "or": OR}


# --- Ce que la marée laisse sur la terre ferme --------------------------------------------------------------------------
def galets(p, g=1):
    """Des galets ronds et plats comme des galettes, quadrillés à la fourchette ; deux se chevauchent, un est croqué."""
    f = []
    for k, (x, y, z, r, a) in enumerate([(.02, .04, .07, .27, 0), (-.16, .32, .06, .19, 1), (.36, .06, .06, .18, 2), (.20, -.20, .19, .20, 3), (-.36, .04, .05, .14, 4)] if g == 1 else [(-.10, .0, .07, .26, 0), (.24, .20, .06, .21, 1), (.08, -.32, .06, .17, 2), (.02, .10, .20, .19, 3)]):
        q = pivoter(p, 16, (x, y, z), (1, .4, 0)) if k == 3 else p; d = rugueux(q, cylindre(q, (x, y, z), r, .06, .055), .016, 7, 2, g + a); t = np.maximum(nrm(q[:, :2] - np.array([x, y], F)) - r * .82, np.abs(q[:, 2] - z - .062) - .020)
        c = (q[:, :2] - np.array([x, y], F)) @ np.array([[.8, -.6], [.6, .8]], F).T; raies = np.minimum(np.abs((c[:, 0] / .085) % 1 - .5), np.abs((c[:, 1] / .085) % 1 - .5)) * .085; d = np.maximum(d, -np.maximum(t, raies - .012))
        if k == 1: d = oter(d, boule(q, (x - r * .75, y + r * .55, z + .04), r * .62), .015)
        f.append(d)
    return [(unir(*f), "pate")]
def _galet(p, n): return meler(meler(hexa("#EDC67E"), hexa("#C98C42"), pas(.35, .75, nuages(p, 8, 3, 5))), hexa("#A9682C"), pas(.45, .05, n[:, 2]) * .55)
def anis(p, g=1):
    """Un anis étoilé échoué comme une étoile de mer : huit gousses fendues, une graine vernie dans chacune."""
    gousses, fentes, graines_ = [], [], []
    for k in range(8):
        w = k * math.pi / 4 + g * .3; l = .30 + .04 * math.sin(k * 2.3 + g); c, s = math.cos(w), math.sin(w); m = (c * l * .62, s * l * .62, .085); q = tourner(p, math.degrees(w), m)
        gousses.append(np.maximum(ellipsoide(q, m, (l * .66, .092, .105)), -(p[:, 2]))); fentes.append(ellipsoide(q, (m[0], m[1], .175), (l * .50, .034, .085))); graines_.append(ellipsoide(q, (m[0], m[1], .125), (.070, .040, .042)))
    return [(oter(fondre(unir(*gousses), boule(p, (0, 0, .07), .085), .03), unir(*fentes), .012), "gousse"), (unir(*graines_), "graine")]
GALETS = {"pate": {"teinte": _galet, "grain": .55}}; ANIS = {"gousse": {"teinte": tachete("#A85E2E", "#6E3618", 9), "grain": .7}, "graine": {"teinte": "#D9A24A", "genre": "glace"}}


# --- Recettes --------------------------------------------------------------------------------------------------------
def _de(scene, mat, haut, eau=None, centre=(0., 0.), remous=None, **o):
    """La recette d'une sculpture, à la hauteur du casting ; `eau` : le rayon des rides autour de son pied."""
    def f(): im = tailler(scene, mat, haut * CASE * 1.2, **o); return ecume(im, eau, centre, remous=remous) if eau else im
    return f
ici = lambda scene, **o: lambda p: scene(p, **o)
def tourne(scene, angle): return lambda p: scene(tourner(p, angle))
M = "mer-de-creme-"
RECETTES = {
    M + "ecueil-a-dessert": _de(pudding, PUDDING, 1.4, .78), M + "ecueil-a-dessert~2": _de(ici(pudding, g=4), {**PUDDING, "pate": {"teinte": tachete("#8A5230", "#5A3018", 8), "grain": .7}}, 1.4, .78),
    M + "falaise-de-cake": _de(cake, CAKE, 1.8, .80), M + "falaise-de-cake~2": _de(ici(cake, g=6, mord=(.62, .2, 1.22)), CAKE, 1.8, .80),
    M + "recif-club": _de(club, club_mat(), 1.2, .92), M + "recif-club~2": _de(ici(club, g=3), club_mat("#F6D25A", lambda p, n: meler(hexa("#E8503A"), hexa("#B42A22"), pas(.55, .65, bruit(p, 14, 3)))), 1.2, .92),
    M + "ecueil-a-dessert--sec": _de(pudding, PUDDING, 1.4), M + "falaise-de-cake--sec": _de(cake, CAKE, 1.8), M + "falaise-de-cake--sec~2": _de(ici(cake, g=6, mord=(.62, .2, 1.22)), CAKE, 1.8), M + "recif-club--sec": _de(club, club_mat(), 1.2),
    "mer-de-creme--barque": _de(nef, NEF, 1.1, 1.02, (0, -.05)),
    M + "vanille-flottee": _de(vanille, VANILLE, .4, .84), M + "vanille-flottee~2": _de(ici(vanille, g=2, angle=78), VANILLE, .4, .84),
    M + "iceberg-amote": _de(glacon, GLACON, .6, .56), M + "iceberg-amote~2": _de(ici(glacon, g=5), GLACON, .6, .56),
    M + "bouee-tasse": _de(tasse, TASSE, .8, .80), M + "bouee-tasse~2": _de(tasse, {**TASSE, "faience": faience("#B8423A", 13)}, .8, .80),
    M + "galet-te": _de(galets, GALETS, .34), M + "galet-te~2": _de(ici(galets, g=2), GALETS, .34), M + "anis-de-mer": _de(anis, ANIS, .34), M + "anis-de-mer~2": _de(ici(anis, g=2), {**ANIS, "gousse": {"teinte": tachete("#8E4A2A", "#5A2A16", 9), "grain": .7}}, .34),
    M + "auberge-du-the-hier": _de(theiere, THEIERE, 2.6), M + "barque-sauciere": _de(nef, NEF, 1.2), M + "scone-henge": _de(henge, HENGE, 3),
    "thetards": _de(thetards, THETARDS, .86, .92, (-.02, .04)), "cremevettes": _de(cremevettes, CREMEVETTES, .86, .92, (.0, .06)), "fish-and-chic": _de(dandy, DANDY, .86, .50),
    "secret-mer-de-creme-scone-creux": _de(scone_creux, SCONE_CREUX, 1.27), "secret-mer-de-creme-petite-cuillere": _de(cuillere, CUILLERE, 1.1, .74, (.02, .02), ("#4A2A16", "#B98A50")),
}


def nefs(dossier):
    """La saucière que chacun prend en mer : de face et de dos, dans le même cadre (src/rendu/montures.ts, NEF)."""
    from PIL import Image
    from PIL.PngImagePlugin import PngInfo
    v = [tailler(tourne(nef, a), NEF, 60, trait=1.25, finesse=1) for a in (0, 180)]; pied = PngInfo(); pied.add_text("pied", "0.5 0.5"); c = [i.info["cadre"] for i in v]; x0, x1, y0, y1 = min(q[0] for q in c), max(q[1] for q in c), min(q[2] for q in c), max(q[3] for q in c)
    for a, n in ((0, "sauciere"), (180, "sauciere-dos")):
        im = sculpter(tourne(nef, a), NEF, (x1 - x0, y1 - y0), 330, centre=((x0 + x1) / 2, (y0 + y1) / 2), trait=1.25); k, (g, h) = im.info["k"], im.info["coin"]; o = Image.new("RGBA", (round((x1 - x0) * k), round((y1 - y0) * k))); o.paste(im, (round((g - x0) * k), round((y1 - h) * k))); o.save(os.path.join(dossier, n + ".png"), pnginfo=pied); print(n, o.size, "l'eau passe à", round(float(y1 / (y1 - y0)), 3), "du haut")


def tourbillon(dossier, cote=480):
    """Le grand remous du Pot-au-Noir, vu de dessus : du thé noir qui s'enroule dans la crème. Le jeu le couche sur l'eau et le fait tourner (src/rendu/fx/remous.ts)."""
    from PIL import Image, ImageFilter
    n = cote * 2; y, x = (np.mgrid[:n, :n].astype(F) + .5) / n * 2 - 1; r = np.hypot(x, y); a = np.arctan2(y, x); P = np.stack([x, y, np.zeros_like(x)], -1).reshape(-1, 3)
    f = nuages(P, 3.2, 3, 5).reshape(n, n) - .5; g = nuages(P, 9, 2, 8).reshape(n, n) - .5; e = a * 3 + 13 * np.maximum(r, 0) ** .62 + f * 1.5; s = .5 + .5 * np.sin(e); s2 = .5 + .5 * np.sin(e * 2 + 1.1 + g * 2)
    fonce = pas(1.02, .10, r + f * .22); c = meler(hexa("#8E5C30"), hexa("#22110A"), pas(.35, .95, fonce)); c = meler(c, hexa("#D9AE6C"), pas(.52, .92, s) * pas(.06, .5, r) * .9); c = meler(c, hexa("#FFF0C6"), pas(.86, .98, s) * pas(.16, .6, r) * .85)
    c = meler(c, hexa("#3A1E10"), pas(.80, .97, s2) * pas(.9, .3, r) * .45); al = np.maximum(pas(.98, .55, r + f * .12), pas(.70, .95, s) * pas(1.0, .80, r + f * .1)) * pas(1., .93, r)
    rng = np.random.default_rng(3)
    for _ in range(26):                                     # des feuilles de thé, prises dans le courant
        R0, w = rng.uniform(.22, .84), rng.uniform(0, 2 * math.pi); u, v = x - R0 * math.cos(w), y - R0 * math.sin(w); t = w + math.pi / 2 - .5; c0, s0 = math.cos(t), math.sin(t)
        m = pas(1.1, .8, ((u * c0 + v * s0) / .030) ** 2 + ((-u * s0 + v * c0) / .011) ** 2); c = meler(c, hexa("#1C1208"), m); al = np.maximum(al, m)
    im = Image.fromarray(np.dstack([np.clip(c, 0, 255), al * 255]).astype(np.uint8), "RGBA").convert("RGBa").resize((cote, cote), Image.LANCZOS).convert("RGBA"); im.save(os.path.join(dossier, "fx-mer-de-creme-tourbillon.png")); print("tourbillon", im.size)


if __name__ == "__main__":
    vers = os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", "..", "..", "art", "images", "composes")
    if "tourbillon" not in sys.argv: nefs(vers)
    tourbillon(vers)
