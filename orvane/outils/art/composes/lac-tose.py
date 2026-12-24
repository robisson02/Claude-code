"""Le Lac-Tose : beurre jaune, crème, émail blanc et bleu du lac."""
from composer import *

BEURRE, CREME, BLEU, LAIT = "#F3D67C", "#FFF6E0", "#3F8DB8", "#F4F7F8"


def pin_beurre():
    """Un pin aux branches qui tombent, chargé de beurre comme de neige."""
    s = Scene(); s.pose(prendre("i:buche", haut=150, c1="#B9814A", angle=58), 0, -8)
    for i, (l, y) in enumerate(((430, 60), (360, 165), (285, 270), (205, 370), (120, 462))):
        b = prendre("touffe-herbe", large=l).transpose(Image.FLIP_TOP_BOTTOM); b = teinter(taille(b, .95, 1), "#3F7F78", .75, -.12)
        s.pose(napper(b, BEURRE, .34, .8, 3 + i), 0, y, .45)
    return s


def pins_jumeaux():
    """Deux jeunes pins serrés l'un contre l'autre."""
    s = Scene()
    for x, e, g in ((-84, .74, 20), (78, 1, 40)):
        s.pose(prendre("i:buche", haut=110 * e, c1="#B9814A", angle=62), x, 14 if e < 1 else -8)
        for i, (l, y) in enumerate(((300, 50), (240, 140), (170, 225), (100, 300))):
            b = teinter(taille(prendre("touffe-herbe", large=l * e).transpose(Image.FLIP_TOP_BOTTOM), 1.05, 1), "#4A8C80", .75, -.08); s.pose(napper(b, BEURRE, .40, .7, g + i), x, y * e + (14 if e < 1 else 0), .4)
    return s


def motte_de_passe():
    """Une grosse motte marquée à la palette, avec son trou de serrure."""
    s = empiler([prendre("i:pain-rond", large=420, c1=BEURRE), prendre("i:pain-rond", large=300, c1="#F6DF93"), prendre("i:meringue", large=150, c1="#FAE9AE")], pas=.50)
    s.pose(boule(58, "#5B3A17", 0), 0, 118, 0).pose(rogner(teinter(boule(80, "#5B3A17", 0), "#4A2E12", 1), "rectangle", .28, .3, .72, 1), 0, 62, 0)
    return s


def motte_entamee():
    """La même, qu'on a déjà ouverte : une part en moins, et la clé par terre."""
    s = empiler([prendre("i:fromage-meule", large=430, c1=BEURRE), prendre("i:pate-crue", large=290, c1="#F6DF93")], pas=.58)
    return s.pose(prendre("i:meringue", large=130, c1="#FAE9AE"), 0, 400).pose(prendre("i:cle", haut=150, c1="#E9B23A", c2=BLEU, angle=-28), 170, -10)


def pedalait():
    """Un cygne à pédales échoué, plein de nénuphars."""
    s = Scene(); s.pose(changer(changer(prendre("barque", large=520), "brun", LAIT), "jaune", LAIT), 0, 0)
    s.pose(recolorier(taille(sans(prendre("i:queue", haut=330, miroir=True)), 1), LAIT), -120, 150).pose(boule(104, LAIT, .5, .86), -196, 384)
    s.pose(prendre("i:piment", haut=80, c1="#EE9A2E", c2="#2C2C34", angle=70), -262, 370, .2).pose(boule(20, "#1E2430"), -212, 432, 0)
    s.pose(prendre("nenuphar", large=210), 40, 96).pose(prendre("roseaux", haut=150), 118, 104, .2)
    return s.pose(flaque(230, LAIT), 150, -28)


def creme_fleurette():
    f = prendre("fleurs-champs", haut=300); return changer(changer(f, "rouge", CREME), "gris", "#FFFFFF")


def lotus():
    """Un bouton de crème cousu de fil rouge, sur sa feuille."""
    s = Scene(); s.pose(prendre("nenuphar", large=430), 0, 0); s.pose(prendre("i:ail", haut=270, c1=CREME), -10, 60)
    for i in range(5): s.pose(prendre("i:cordon", large=34, c1="#C8372E", c2="#C8372E"), -84 + i * 34, 128 - abs(i - 2) * -9, .2, "centre")
    return s


def chalaitier():
    """Un chalet au toit de beurre, ses meules et son bidon devant la porte."""
    m = prendre("maison-normande", haut=560); m = changer(m, "jaune", "#5FA3C6"); m = changer(m, "gris", "#F4F1E6"); s = Scene(); s.pose(napper(m, BEURRE, .20, .7, 5), 0, 0)
    s.pose(prendre("i:fromage-meule", large=120, c1="#EFC25B"), 172, 18).pose(prendre("i:fromage-meule", large=104, c1="#F2D27E"), 176, 82).pose(teinter(prendre("tonneau", haut=130), "#C97B45", .8), -186, 6)
    return s.pose(prendre("i:lait-bouteille", haut=86, c1=LAIT, c2=BLEU), -118, -14)


def reverbeurre():
    """Un réverbère d'émail bleu où fond une motte."""
    l = changer(changer(prendre("lanterne", haut=640), "brun", BLEU), "gris", BLEU); s = Scene(); s.pose(l, 0, 0); b = s.im.getbbox()
    s.pose(lueur(330, "#FFD766", .5), 92, 440, 0, "centre").pose(prendre("i:beurre-motte", large=120, c1="#F8D867"), 92, 380, .3)
    return s.pose(prendre("i:creme-bol", large=120, c1=BEURRE, c2=BLEU), 84, -8)


def bremes(): return changer(changer(prendre("lieu-de-rendez-vous", haut=420), "bleu", "#DCE9EE"), "vert", LAIT)


def riziere():
    s = Scene(); s.pose(flaque(430, LAIT, 190), 0, 0)
    for x, y, h in ((-110, 92, 200), (10, 104, 220), (120, 90, 190), (-50, 50, 180), (70, 46, 186)): s.pose(changer(prendre("roseaux", haut=h), "brun", "#F6EDD4"), x, y, .2)
    return s.pose(prendre("i:ecorce", haut=120, c1="#A8602E"), -190, 26)


def craie(): return empiler([teinter(prendre("filon-de-craie-dit", large=430), "#F3F4F2", .5, .1), saupoudrer(prendre("i:fromage-meule", large=210, c1="#F4F4EE"), BEURRE, .8, 2)], pas=.66)


def bois_du_lait():
    """Une souche qui pleure du lait par un petit robinet."""
    s = Scene(); s.pose(teinter(tranche(prendre("cuillere-a-souche", haut=620), y0=.49), "#E6D3B4", .65, .1), 0, 0); s.pose(prendre("i:galette", large=222, c1="#F6EBD3"), 6, 196, .3).pose(prendre("i:galette", large=120, c1="#E9D3AC"), 6, 226, .15)
    s.pose(prendre("i:bouchon", haut=62, c1="#8A5A30", c2="#8A5A30", angle=80), 84, 104).pose(flaque(170, LAIT), 128, -22)
    return s.pose(prendre("i:creme-bol", large=124, c1=LAIT, c2="#9BB3C2"), 128, -4)


# Les communs du pays gardent leur forme (ils se suivent en file) : on ne change que la matière
def haie(): return napper(changer(prendre("haie"), "vert", "#6FA79C"), CREME, .26, .5, 3)
def muret(): return napper(teinter(prendre("mur-pierres"), "#E4DCC6", .55, .1), BEURRE, .24, .7, 4)
def barriere(): return napper(teinter(prendre("cloture"), "#D9C7A2", .55, .1), CREME, .16, .5, 6)
def torche(): return changer(prendre("torche"), "gris", BLEU)


RECETTES = {
    "lac-tose-pin-beurre": pin_beurre, "lac-tose-motte-de-passe": motte_de_passe, "lac-tose-pedalait": pedalait, "lac-tose-creme-fleurette": creme_fleurette, "lac-tose-lotus-et-bouche-cousue": lotus,
    "lac-tose-chalaitier": chalaitier, "lac-tose-reverbeurre": reverbeurre, "banc-de-bremes-fraiches": bremes, "riziere-au-lait": riziere, "craie-miere": craie, "bois-du-lait": bois_du_lait,
    "lac-tose-pin-beurre~2": pins_jumeaux, "lac-tose-motte-de-passe~2": motte_entamee,
    "lac-tose--haie": haie, "lac-tose--mur-pierres": muret, "lac-tose--cloture": barriere, "lac-tose--torche": torche
}
