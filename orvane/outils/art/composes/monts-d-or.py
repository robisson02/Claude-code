"""Les Monts d'Or : croûtes abricot, pâte qui coule, sangles d'épicéa et bleu des volets."""
from composer import *
from composer import _grain, _rampe, _relief, _tsv

ABRICOT, CREME, PATE, CROUTE, BLEU, ECORCE, LAITON, AMBRE = "#F2A54A", "#FFF1CF", "#FBD56E", "#FFF6E4", "#4468C0", "#7A4727", "#F0B437", "#D9862B"


# ---- Les matières du pays -------------------------------------------------------------------------------------------
def coulee(large, haut, couleur=CREME, n=3, graine=1, pleine=0):
    """Du fromage fondu : une lèvre en haut, n langues qui descendent ; pleine : la part du haut qui reste d'un seul tenant."""
    W, H = int(large + 16), int(haut + 16); y, x = np.mgrid[0:H, 0:W].astype(np.float32) - 8; r = np.random.default_rng(graine); e = max(12, haut * .16); m = ((x - large / 2) / (large / 2)) ** 2 + ((y - e) / e) ** 2 < 1; loin = int(r.integers(n))
    for i in range(n):
        cx, w = large * (i + .5 + r.uniform(-.14, .14) * (n > 1)) / n, min(large / n * r.uniform(.30, .42), large * .3); L = haut if i == loin else haut * r.uniform(.45, .92); w = min(w, L * .4)
        m |= ((np.abs(x - cx) < w * (.74 + .4 * np.exp(-np.clip(y, 0, None) / e))) & (y > e * .4) & (y < L - w)) | ((x - cx) ** 2 + (y - (L - w)) ** 2 < w * w)
    m |= (np.abs(x - large / 2 - large * .03 * np.sin(y / 41 + graine)) < large * (.42 + .05 * np.sin(y / 27 + graine) + .05 * y / haut)) & (y > e) & (y < haut * pleine)
    m = ndi.gaussian_filter(m.astype(np.float32), max(1.5, large * .015)) > .5; l = _relief(m, large / n * .24) * _grain(H, W, graine, .05) * (1 + (pleine > .5) * (.10 * np.sin(x / 7 + 1.4 * np.sin(y / 60)) + .06 * np.sin(x / 3.1 + 1.1 * np.sin(y / 37))))
    return contourner(Image.fromarray(np.dstack([_rampe(rvb(couleur), np.clip(l, 0, 2)), ndi.gaussian_filter(m.astype(np.float32), .7) * 255]).clip(0, 255).astype(np.uint8), "RGBA"), 2, "#6B4020", .75)


def trous(im, n=14, d=.12, graine=1, zone=(0, 1)):
    """Des trous de gruyère creusés dans la matière : l'ombre en haut à gauche, le bord du bas éclairé."""
    p = np.asarray(im).astype(np.float32).copy(); H, W = p.shape[:2]; y, x = np.mgrid[0:H, 0:W]; dist = ndi.distance_transform_edt(p[..., 3] > 200); r = np.random.default_rng(graine); faits = []
    for _ in range(n * 40):
        R, cx, cy = d * min(H, W) * r.uniform(.25, .5), r.uniform(0, W), H * r.uniform(*zone)
        if len(faits) >= n or dist[min(H - 1, int(cy)), min(W - 1, int(cx))] < R * 1.2 or any((cx - a) ** 2 + (cy - b) ** 2 < ((R + c) * 1.25) ** 2 for a, b, c in faits): continue
        faits.append((cx, cy, R)); u, v = (x - cx) / R, (y - cy) / (R * .84); q = np.sqrt(u * u + v * v); w = np.clip((1 - q) * R / 1.6, 0, 1)[..., None]; l = np.clip(.46 + .30 * (u * .5 + v * .8), .22, .8)[..., None]; b = (np.exp(-((q - 1.08) / .09) ** 2) * (u * .5 + v * .8 > 0) * .5)[..., None]
        p[..., :3] = p[..., :3] * (1 - w) + p[..., :3] * l * w; p[..., :3] += (255 - p[..., :3]) * b
    return Image.fromarray(p.clip(0, 255).astype(np.uint8), "RGBA")


def sangler(im, haut=.46, bas=.72, courbe=.10, couleur=ECORCE):
    """Une sangle d'écorce autour d'un fromage ou d'un tronc : elle suit son ventre."""
    p = np.asarray(im).astype(np.float32).copy(); H, W = p.shape[:2]; y, x = np.mgrid[0:H, 0:W]; v = y / H - courbe * (1 - (2 * x / W - 1) ** 2); L = p[..., :3] @ LUM; L = L / L[p[..., 3] > 128].mean(); e = np.minimum(v - haut, bas - v) * H
    l = L * (.94 + .13 * np.sin(x / 5.5 + 2 * np.sin(y / 11)) + .06 * np.sin(x / 2.3)) * np.clip(.5 + e / 9, .5, 1); p[..., :3] *= (1 - .45 * np.exp(-np.clip((v - bas) * H, 0, None) / 9) * (v > bas))[..., None]
    p[..., :3] = np.where((e > 0)[..., None], _rampe(rvb(couleur), np.clip(l, 0, 2)), p[..., :3]); return Image.fromarray(p.clip(0, 255).astype(np.uint8), "RGBA")


def rond(l, entame=False, croute=CROUTE, k=.62):
    """Un fromage rond posé à plat ; entamé, il montre sa pâte."""
    b = recolorier(changer(prendre("i:fromage-meule"), "brun", PATE), croute) if entame else prendre("i:galette", c1=croute); return taille(b, k * l / b.height, l / b.width)


def pile(s, x, y, ronds, graine=1, k=.62):
    """Des ronds l'un sur l'autre, un peu de pâte qui déborde entre deux : (largeur, décalage, entamé, croûte)."""
    for i, (l, dx, entame, croute) in enumerate(ronds):
        s.pose(rond(l, entame, croute, k), x + dx, y, .45); h = k * l
        if i + 1 < len(ronds): m, h2 = ronds[i + 1][0], k * ronds[i + 1][0]; y += .66 * h - .36 * h2; s.pose(coulee(m * .84, h * .40, PATE, 5, graine + i), x + ronds[i + 1][1], y + h2 * .16 - h * .40, .25)
    return s


def fleur_bouton(d, couleur="#FFD84A"):
    """Un bouton d'or, avec un vrai bouton de veste au milieu."""
    s = Scene(600, 700); s.pose(prendre("i:fleur", large=d, c1=couleur, c2=LAITON), 0, 0, 0); c = s.im.getbbox(); cy = s.oy - (c[1] + c[3]) / 2; b = d * .56; s.pose(prendre("i:jeton", large=b, c1="#F5B83A", c2="#C97F1E"), 0, cy, .4, "centre")
    for i, j in ((-1, -1), (1, -1), (-1, 1), (1, 1)): s.pose(boule(b * .17, "#5B3420", 0), i * b * .14, cy + j * b * .13, 0, "centre")
    return s.rendu()


def gentiane(d): return prendre("i:fleur", large=d, c1=BLEU, c2="#FFE9A0")
def part(h, c=PATE, **k): return prendre("i:fromage-part", haut=h, c1=c, **k)


# ---- Obstacles ------------------------------------------------------------------------------------------------------
def rocher_coulant():
    """Un rocher à croûte abricot, bien sanglé ; son cœur fond."""
    b = prendre("i:argile", c1=ABRICOT); b = sangler(saupoudrer(taille(b, 1.06, 1.16), "#FFF6E2", .95, 3, 3)); s = Scene(); s.pose(b, 0, 0).pose(coulee(150, 236, CREME, 3, 4), 42, -10, .3).pose(prendre("i:coeur", large=196, c1="#FFF0C6"), 42, 146, .3)
    return s.pose(flaque(196, CREME, 70, 2), 66, -28, .25)


def rocher_entame():
    """Le même, entamé : tout le cœur sort par la porte."""
    b = recolorier(changer(prendre("i:fromage-meule"), "brun", CREME), ABRICOT); b = sangler(saupoudrer(taille(b, 1.08, 1.12), "#FFF6E2", .95, 5, 3), .50, .76, .08); s = Scene(); s.pose(napper(b, CREME, .12, 1.0, 9), 0, 0)
    return s.pose(flaque(270, CREME, 100, 4), 88, -30, .2).pose(gentiane(64), -176, -10)


def rocher_en_boite():
    """Un rocher creusé comme une boîte, plein à ras bord, avec la louche plantée dedans."""
    b = changer(recolorier(prendre("i:conserve"), ABRICOT, CREME), "gris", CREME); b = napper(sangler(saupoudrer(taille(b, .78, 1.28), "#FFF6E2", .9, 7, 3), .48, .78, .13), CREME, .20, 1.0, 5); s = Scene()
    s.pose(prendre("o:louche", haut=290, c1="#B4713C", c2=BLEU, angle=158), -56, 150).pose(b, 0, 0).pose(coulee(290, 110, CREME, 5, 8), -4, 128, 0); return s.pose(flaque(170, CREME, 60, 5), 128, -26)


def houppier(s, x, y, e=1.0, penche=14, graine=1, tons=("#F79A1F", "#FFBC38")):
    """Un mélèze qui se laisse aller : des étages d'aiguilles râpées comme du fromage. Rend la place de sa cime."""
    t = math.tan(math.radians(penche)); s.pose(tronc(270 * e, 140 * e, "#A85F36", -penche), x + 60 * e * t, y)
    for i, (l, h) in enumerate(((350, 126), (300, 222), (244, 314), (184, 398), (122, 474))):
        b = taille(prendre("touffe-herbe", large=l * e).transpose(Image.FLIP_TOP_BOTTOM), .92, 1); b = saupoudrer(teinter(b, tons[i % 2], .94), "#FFE08A", .45, graine + i); s.pose(b.rotate(-penche * .8, Image.BICUBIC, expand=True), x + (h + 60) * e * t, y + h * e, .42)
    return x + 610 * e * t, y + 560 * e


def meleze():
    """Un mélèze affalé, les racines croisées dans ses pantoufles, le chapeau sur les yeux."""
    s = Scene(); X, Y = houppier(s, 34, 0); fil(s, [(20, 44), (-30, 40), (-84, 24)], "#A85F36", 34); fil(s, [(40, 30), (-20, 14), (-60, 6)], "#965330", 34)
    s.pose(prendre("i:chaussons", large=164, c1=BLEU, c2="#FFF3D6"), -100, -22); return s.pose(prendre("h:chapeau-avant", large=196, c1="#F6DC9C", c2=BLEU, angle=-16), X - 10, Y - 74, .4)


def deux_melezes():
    """Deux mélèzes et un hamac : la sieste au complet."""
    s = Scene(); houppier(s, -98, 6, .84, -5, 20, ("#EE8A1C", "#FBB032")); houppier(s, 100, 0, .94, 5, 40)
    h = strates(tranche(boule(270, "#C9C4BA", .1, .74), y0=.5), [BLEU, "#FFF3D6"], [.17, .17], .01, 0, .95); s.pose(contourner(h, 2), 0, 60, .4); fil(s, [(-134, 158), (-168, 196)], "#C9A06A", 10); fil(s, [(134, 158), (170, 196)], "#C9A06A", 10)
    return s.pose(prendre("h:chapeau-avant", large=110, c1="#F6DC9C", c2=BLEU, angle=6), 34, 140)


def cairnembert():
    """Un cairn de camemberts, un peu tassé, avec sa brindille."""
    s = Scene(); pile(s, 0, 0, [(388, 0, 0, CROUTE), (330, 12, 0, "#F7C98C"), (272, -10, 1, CROUTE), (200, 8, 0, "#FCE9C4"), (130, -4, 0, CROUTE)], 2, .68); return s.pose(prendre("i:branche", haut=150, c1="#93603A", c2="#86A23E", angle=14), 14, 384)


def cairn_du_coeur():
    """Des ronds de travers, et un cœur de fromage tout en haut."""
    s = Scene(); pile(s, 0, 0, [(370, 0, 1, CROUTE), (330, -22, 0, "#FCE9C4"), (286, 26, 0, CROUTE), (236, -14, 0, "#F7C98C"), (180, 14, 0, CROUTE)], 7, .60); return s.pose(prendre("i:coeur", haut=148, c1="#FFF3DC", angle=-7), 4, 344)


def deux_cairns():
    """Le grand et le petit, avec le drapeau du plateau."""
    s = Scene(); pile(s, -60, 6, [(300, 0, 0, CROUTE), (250, 10, 0, "#F7C98C"), (206, -8, 0, CROUTE), (150, 6, 0, "#FCE9C4")], 3, .66); fil(s, [(-56, 300), (-52, 446)], "#D3A262", 10); s.pose(prendre("i:tole", large=120, c1=BLEU, c2=BLEU, angle=-14), 2, 366, .2)
    pile(s, 112, -16, [(212, 0, 1, CROUTE), (164, -6, 0, "#FCE9C4")], 5, .66); return s.pose(part(100, PATE), 112, 122)


# ---- Au sol ---------------------------------------------------------------------------------------------------------
def boutons_d_or():
    """Des boutons d'or qui sont de vrais boutons, et deux gentianes."""
    s = Scene(); s.pose(teinter(prendre("touffe-herbe", large=370), "#87A63E", .5, .05), 0, 0)
    for x, y, d in ((-104, 140, 128), (96, 150, 124)): s.pose(fleur_bouton(d), x, y)
    return s.pose(gentiane(92), -30, 112).pose(fleur_bouton(150, "#FFDF5E"), 6, 196).pose(gentiane(84), 142, 66).pose(gentiane(72), -140, 58).pose(fleur_bouton(112), 40, 40)


def boutons_en_bouquet():
    """Une grande touffe basse, un seul bouton très fier."""
    s = Scene(); s.pose(teinter(prendre("pissen-littoral", haut=330), "#87A63E", .35), 0, 0).pose(fleur_bouton(170, "#FFDF5E"), -44, 178).pose(gentiane(104), 66, 236).pose(gentiane(78), 96, 92).pose(fleur_bouton(110), -112, 40); return s


def cloche_a_fromage():
    """Une cloche de vache couchée ; à la place du battant, un morceau de fromage."""
    c = teinter(prendre("mont-saint-miche-gros-bourdon", haut=330), "#E8A738", .80, .04); s = Scene(); fil(s, [(-120, 296), (-196, 250), (-212, 140), (-160, 50), (-90, 14)], BLEU, 34); fil(s, [(-120, 296), (-196, 250), (-212, 140), (-160, 50), (-90, 14)], "#FFF3D6", 7)
    return s.pose(c, 0, 0).pose(part(172, "#FFDF6B"), 78, 36, .4)


def cloche_debout():
    """Une petite cloche à manche bleu, tombée dans l'herbe avec son fromage."""
    s = Scene(); s.pose(teinter(prendre("touffe-herbe", large=300), "#87A63E", .5), 60, 0).pose(prendre("i:clochette", haut=340, c1=LAITON, c2=BLEU, angle=-30), -20, 0); return s.pose(part(140, "#FFDF6B"), 128, -14)


# ---- Village --------------------------------------------------------------------------------------------------------
def chalet_reux():
    """Un chalet au toit de gruyère fondu, un cœur sur le pignon, les meules devant la porte."""
    m = prendre("maison-normande", haut=620, miroir=True); m = changer(changer(m, "rouge", "#7FA2F2"), "jaune", "#F0AC40"); m = teinter(m, "#C98038", .22); m = trous(m, 15, .13, 4, (.10, .40)); s = Scene(1000, 1000); s.pose(napper(m, "#FFE9A8", .12, 1.0, 5), 0, 0)
    s.pose(prendre("i:coeur", large=74, c1=BLEU), -118, 286, .4); pile(s, -204, -8, [(176, 0, 1, "#E9963A"), (146, 6, 0, CROUTE)], 3, .66); s.pose(prendre("i:buche", large=150, c1="#9A5A32"), 214, -8)
    return s.pose(prendre("i:clochette", haut=96, c1=LAITON, c2=BLEU), 96, -10)


def fondaine():
    """Une fontaine à fondue : le fromage jaillit au milieu, deux fourchettes trempent leur pain."""
    f = prendre("patacombes-nappe-phreatique", haut=430); f = changer(changer(f, "brun", "#E8702F"), "gris", "#E8702F"); f = changer(changer(f, "bleu", "#FFC83E"), "vert", "#FFC83E"); s = Scene(1000, 1000); s.pose(f, 0, 0, 0)
    for x, l, h in ((-196, 78, 104), (-104, 100, 140), (8, 110, 112), (116, 96, 146), (202, 74, 100)): s.pose(coulee(l, h, "#FFD04A", 2, l), x, 300 - h - (0 if abs(x) > 150 else 34), 0)
    s.pose(flaque(486, "#FFD04A", 142, 2), 0, 260, 0).pose(changer(prendre("fx-eclabousse", large=190), "bleu", "#FFC83E"), 0, 306, .2)
    for x, a in ((-128, 24), (134, -22)): s.pose(prendre("o:fourchette", haut=290, c1="#8A5230", c2=BLEU, angle=180 + a), x - a * 2.2, 306, .2).pose(tranche(prendre("i:liege", large=124, c1="#F0B66A"), x1=.66), x, 288, .3)
    return s


# ---- Récoltes -------------------------------------------------------------------------------------------------------
def vieux_thym():
    """Le bon vieux thym : une vieille pierre barbue, une tignasse de thym en fleur."""
    m = changer(prendre("pres-sales-menhirsute", haut=360), "brun", "#F4ECD2"); s = Scene(); t = teinter(prendre("touffe-herbe", large=290), "#86A85C", .75); s.pose(t, 0, 292).pose(m, 0, 0).pose(taille(t, .55), -62, 300).pose(taille(t, .55), 66, 296)
    for x, y, d in ((-104, 352, 78), (-40, 416, 84), (46, 408, 80), (112, 344, 76), (4, 344, 84)): s.pose(prendre("i:fleur", large=d, c1="#C79AF0", c2="#FFF0A8"), x, y, .3)
    return s.pose(taille(t, .42), -104, -12).pose(taille(t, .42), 108, -12)


def epicea_a_sangles():
    """Un tronc d'épicéa qui tient son pantalon : deux ceintures, et l'écorce qui se déroule."""
    s = Scene(); s.pose(teinter(prendre("touffe-herbe", large=280).transpose(Image.FLIP_TOP_BOTTOM), "#4C8060", .8), -96, 176).pose(tronc(330, 300, "#B0643C"), 0, 0).pose(taille(prendre("i:galette", large=186, c1="#F1C88C"), .72, 1), 0, 268)
    for y, l, c in ((196, 186, "#E8893C"), (92, 206, "#D9702E")): b = prendre("i:ceinture", large=l, c1=c, c2="#F2C24A"); s.pose(tranche(b, y0=.40), 0, y, .4)
    return s.pose(prendre("i:ecorce", haut=150, c1="#D9793C"), 128, -14).pose(boule(34, "#FFB52E"), -52, 170).pose(boule(26, "#FFB52E"), 62, 74)


def regain():
    """Un petit dôme de foin tout frais, la fourchette plantée dedans, des trèfles au pied."""
    s = Scene(); s.pose(prendre("o:fourchette", haut=330, c1="#A9682F", c2=BLEU, angle=-24), 118, 150)
    for i, (l, y) in enumerate(((410, 0), (340, 86), (240, 172))): s.pose(teinter(prendre("touffe-herbe", large=l).transpose(Image.FLIP_TOP_BOTTOM), ("#C9BE3E", "#DACB4C", "#E9DB62")[i], .82, .06), 0, y, .4)
    s.pose(teinter(prendre("touffe-herbe", large=190), "#E9DB62", .82, .08), 0, 262)
    for x, y, d in ((-130, 10, 78), (-44, -14, 88), (62, -6, 82), (142, 16, 70)): s.pose(prendre("i:chou", large=d, c1="#EE8FBC"), x, y)
    return s


def filon_de_meule():
    """Une très vieille meule qui sort de terre, des cristaux plein les fentes, le couteau planté."""
    s = Scene(); s.pose(prendre("i:sel-cristal", large=170, c1="#FFFDF4"), -120, 150).pose(prendre("o:couteau", haut=300, c1=BLEU, c2="#F0B437", angle=196), 56, 236)
    m = recolorier(changer(prendre("i:fromage-meule"), "brun", "#FFC24A"), "#C7732A"); s.pose(taille(m, 1.04, 1.12), 0, 0)
    for x, y, l in ((94, 80, 112), (30, 20, 92), (156, 30, 84)): s.pose(prendre("i:sel-cristal", large=l, c1="#FFFDF4"), x, y, .3)
    return s.pose(prendre("i:craie", large=130, c1="#F5B443"), -166, -12).pose(prendre("i:miettes", large=210, c1="#FFC95A"), 60, -28)


# ---- Les communs du pays gardent leur forme : on ne change que la matière -------------------------------------------
def garder_vert(neuf, vieux, de=62):
    """Remet l'herbe ou le lierre de l'ancienne image sur la nouvelle."""
    p, q = (np.asarray(i).astype(np.float32).copy() for i in (neuf, vieux)); h, s, M = _tsv(q[..., :3]); w = ndi.gaussian_filter(((h > de) & (h < 170) & (s > .30) & (M > 20)).astype(np.float32), .8)[..., None]; p[..., :3] = p[..., :3] * (1 - w) + q[..., :3] * w; return Image.fromarray(p.clip(0, 255).astype(np.uint8), "RGBA")


def muret(): m = prendre("mur-pierres"); return trous(garder_vert(saupoudrer(teinter(m, "#F5AC48", .92, .05), "#FFF3CE", .5, 4), m, 74), 15, .17, 3, (.05, .85))
def rochers(): m = prendre("rochers"); return trous(garder_vert(saupoudrer(teinter(m, ABRICOT, .92, .05), "#FFF3CE", .6, 2), m, 74), 11, .24, 5, (.05, .85))
def haie(): return napper(changer(prendre("haie"), "vert", "#C99B34"), "#FFEBB4", .26, .6, 4)
def barriere(): return napper(changer(prendre("cloture"), "brun", "#C27A3E"), "#FFE39A", .15, .7, 6)


def carre_de_fromages():
    """Un carré de potager où poussent des fromages."""
    b = changer(prendre("culture", haut=368), "vert", "#B9C24A"); s = Scene(); s.pose(b, 0, 0, 0)
    for x, y, l, e, c in ((68, 176, 96, 0, CROUTE), (106, 128, 90, 1, "#F2A54A"), (6, 104, 98, 1, CROUTE)): s.pose(rond(l, e, c, .74), x, y, .4)
    o = s.rendu(); o.info.pop("pied", None); return o


def colonne():
    """Une colonne de meules empilées, coiffée de fromage fondu."""
    m = prendre("colonne"); return napper(garder_vert(strates(m, [ABRICOT, "#FFE2A0", AMBRE, "#FFE2A0"], [.085, .018, .085, .018], .004, 0, .85, 2), m), "#FFF0C4", .07, 1.0, 5)


def torche():
    t = prendre("torche"); m = np.clip((np.arange(t.height) / t.height - .30) / .06, 0, 1)[:, None, None]; return Image.fromarray((np.asarray(t) * (1 - m) + np.asarray(teinter(t, BLEU, .75, .06)) * m).astype(np.uint8), "RGBA")


# ---- Le signe d'un secret -------------------------------------------------------------------------------------------
def signe_wagon():
    """Une cascade de crème, et derrière, le nez d'un vieux wagon avec sa meule."""
    s = Scene(); s.pose(tranche(prendre("chariot", large=400), y0=.53), 60, 0).pose(contourner(tranche(prendre("monte-plats", haut=560), .215, .47, .79, .895), 2), 96, 88).pose(rond(216, True, "#F2A54A", .74), 100, 244)
    s.pose(coulee(300, 440, "#F2DDB0", 6, 4, .86), -70, 20, .5).pose(coulee(214, 488, CREME, 4, 9, .80), -110, 0, .35); return s.pose(flaque(380, CREME, 124, 6), -74, -30, .2)


RECETTES = {
    "monts-d-or-rocher-a-coeur-coulant": rocher_coulant, "monts-d-or-rocher-a-coeur-coulant~2": rocher_entame, "monts-d-or-rocher-a-coeur-coulant~3": rocher_en_boite,
    "monts-d-or-meleze-a-l-aise": meleze, "monts-d-or-meleze-a-l-aise~2": deux_melezes,
    "monts-d-or-cairnembert": cairnembert, "monts-d-or-cairnembert~2": cairn_du_coeur, "monts-d-or-cairnembert~3": deux_cairns,
    "monts-d-or-boutons-d-or": boutons_d_or, "monts-d-or-boutons-d-or~2": boutons_en_bouquet, "monts-d-or-cloche-a-fromage": cloche_a_fromage, "monts-d-or-cloche-a-fromage~2": cloche_debout,
    "monts-d-or-chalet-reux": chalet_reux, "monts-d-or-fondaine": fondaine,
    "touffe-de-bon-vieux-thym": vieux_thym, "epicea-a-sangles": epicea_a_sangles, "regain-d-alpage": regain, "filon-de-vieille-meule": filon_de_meule,
    "monts-d-or--mur-pierres": muret, "monts-d-or--culture": carre_de_fromages, "monts-d-or--colonne": colonne, "monts-d-or--torche": torche, "monts-d-or--haie": haie, "monts-d-or--rochers": rochers, "monts-d-or--cloture": barriere,
    "secret-monts-d-or-wagon": signe_wagon
}
