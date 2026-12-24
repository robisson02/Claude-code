"""Grand-Étal : vert bouteille, croûte dorée et rouge de marché. Arbres à pain, échoppes, variantes des décors peints, et le signe de son secret."""
from composer import *
import composer as C

VERT, CREME, ROUGE, OMBRE = "#2F6B57", "#F6E7C6", "#D9483B", "#3B3350"
CROUTE, MIEL, FARINE, FEUILLE, SAUGE, VIOLET = "#D9963F", "#D39B4C", "#FFF4DE", "#48863F", "#9DBB8F", "#8B6CC8"
TEINTES["toile"] = (-25, 24, .55)                      # le rouge d'un store, sans toucher à ses bandes crème


# --- Outils du pays ---------------------------------------------------------------------------------------------------
def masque(im, pts): m = Image.new("L", im.size); ImageDraw.Draw(m).polygon([(x * im.width, y * im.height) for x, y in pts], fill=255); return m.filter(ImageFilter.GaussianBlur(1))


def tailler(im, pts):
    """Découpe un morceau au polygone (points en parts de l'image)."""
    a = np.asarray(im).copy(); a[..., 3] = (a[..., 3] * (np.asarray(masque(im, pts)) / 255)).astype(np.uint8); o = Image.fromarray(a, "RGBA"); return o.crop(o.getbbox())


def dedans(im, neuf, pts): return Image.composite(neuf, im, masque(im, pts))


def pencher(im, k):
    """La façade penche : le haut glisse de k fois la hauteur."""
    H = im.height; return im.transform((round(im.width + abs(k) * H), H), Image.AFFINE, (1, k, -k * H if k > 0 else 0, 0, 1, 0), Image.BICUBIC)


def feuillage(large, haut, vert=FEUILLE):
    """Une couronne de feuilles : celle du pommier, sans ses pommes."""
    p = prendre("pommier")
    for t in ("rouge", "brun", "vert"): p = changer(p, t, vert)
    p = tailler(regler(p, .97, 1.12, 1.15), [(0, 0), (1, 0), (1, .66), (.80, .73), (.69, .70), (.62, .58), (.50, .53), (.40, .58), (.30, .71), (.20, .75), (0, .66)]); return taille(p, haut / p.height, large / p.width)


def ecorce(haut, large): return saupoudrer(tronc(haut, large, "#C98B48"), FARINE, .75)
def collier(s, x=-13, y=98): return fil(s, [(x - 60, y + 15), (x - 34, y + 3), (x, y), (x + 34, y + 3), (x + 60, y + 15)], "#35443F", 18)


def miches(s, l, c=CROUTE):
    for x, y, d in l: s.pose(prendre("i:pain-rond", large=d, c1=c), x, y, .5)
    return s


def baguette(long, angle, c=CROUTE):
    """Une seule des deux baguettes de l'icône, tournée comme on veut."""
    b = tailler(prendre("i:baguette", c1=c), [(.04, .88), (.09, .99), (.20, .99), (.56, .73), (.99, .25), (1, .08), (.93, 0), (.83, 0), (.62, .15), (.36, .39), (.16, .63), (.05, .82)])
    b = b.rotate(angle - 41, Image.BICUBIC, expand=True); return taille(b.crop(b.getbbox()), long / 480)


# --- Les arbres à pain ------------------------------------------------------------------------------------------------
def arbre_a_pain():
    """Un arbre de ville bien en chair : l'écorce est une croûte, les miches mûrissent entre les feuilles."""
    s = Scene(); collier(s.pose(ecorce(260, 260), 0, 0)).pose(feuillage(460, 300), 10, 300).pose(feuillage(600, 370), 0, 165)
    return miches(s, ((-212, 250, 116), (-112, 358, 122), (14, 456, 114), (144, 376, 124), (218, 252, 112), (-64, 230, 112), (72, 268, 128)))


def arbre_piece_montee():
    """Le même, taillé en pièce montée : trois étages dans un bac vert, une brioche au sommet."""
    s = Scene(); s.pose(teinter(taille(prendre("tonneau"), .36, .66), VERT, .8, .05), 0, 0).pose(boule(165, "#4A3020", 0, .3), 0, 118, 0).pose(ecorce(190, 124), 0, 122)
    for l, h, y, n, d in ((450, 230, 215, 4, 122), (330, 200, 368, 3, 112), (205, 165, 505, 2, 94)):
        s.pose(feuillage(l, h), 0, y); miches(s, [((k - (n - 1) / 2) * l * .84 / n, y + 24 + abs(k - (n - 1) / 2) * 15, d) for k in range(n)])
    return s.pose(taille(recolorier(sans(prendre("i:brioche")), "#E8AE58"), .50), 0, 628)


def baguettier():
    """Le baguettier : les pains poussent en éventail, les croissants pendent."""
    s = Scene(); collier(s.pose(ecorce(280, 240), 0, 0))
    for t in (14, 52, 90, 128, 166): s.pose(baguette(300, t), 205 * math.cos(math.radians(t)), 345 + 178 * math.sin(math.radians(t)), .4, "centre")
    s.pose(feuillage(460, 335), 0, 185)
    for x, y, a in ((-150, 250, 14), (150, 246, -14), (0, 388, 0)): s.pose(prendre("i:croissant", large=128, c1="#D58D36", angle=a), x, y, .5)
    return miches(s, ((-78, 330, 104), (84, 330, 104), (4, 240, 116)))


# --- Les échoppes et l'étal -------------------------------------------------------------------------------------------
TOIT = [(0, .56), (0, .50), (.20, .18), (.22, .13), (.26, .06), (.30, .06), (.50, .14), (.625, .10), (.635, .17), (.70, .24), (.765, .25), (.77, .09), (.81, .17), (1, .52), (1, .60), (.92, .59), (.78, .35), (.74, .35),
        (.69, .47), (.625, .60), (.58, .70), (.52, .715), (.46, .70), (.425, .62), (.32, .35), (.275, .315), (.235, .40), (.14, .54), (.10, .59), (.02, .58)]
AUVENT = [(.155, .175), (.77, -.01), (1, .17), (1, .30), (.95, .30), (.90, .325), (.83, .355), (.73, .385), (.60, .415), (.52, .445), (.42, .475), (.36, .46), (.35, .39), (.19, .22)]
NAPPE = [(.585, .60), (.70, .615), (.795, .64), (.80, .785), (.645, .835)]


def maison(tuile, joint):
    """La chaumière commune, coiffée de tuiles."""
    m = prendre("maison-normande"); return dedans(m, regler(strates(teinter(m, tuile, .92, -.06), [tuile, joint], [.030, .012], .010, force=.6), .96, 1.08, 1.3), TOIT)


def store(toile): e = prendre("etal"); return dedans(e, changer(e, "toile", toile), AUVENT)


def enseigne(s, x, y, im, sens=1):
    """Une potence de fer, et ce que vend la maison pendu au bout : pas besoin de savoir lire."""
    fil(s, [(x, y), (x + 92 * sens, y + 8)], "#35443F", 11); fil(s, [(x, y - 46), (x + 60 * sens, y + 2)], "#35443F", 7); return s.pose(im, x + 74 * sens, y - im.height + 2, .3)


def echoppe():
    """Une maison étroite qui penche pour écouter la rue, son étal sous le bras."""
    s = Scene(1000, 1000); m = pencher(taille(maison("#AF4A2E", "#7C2F20"), 1.2, 1.02), .05); s.pose(m, .025 * m.height, 0)
    enseigne(s, -196, 262, prendre("i:croissant", large=104, c1="#E9B044"), -1)
    return s.pose(taille(store(VERT), .60), 168, -28, .5)


def echoppe_haute():
    """Une tour de brique, un balcon de fer vert et une maison posée dessus de travers."""
    b = prendre("grand-etal-beffroi"); s = Scene(1000, 1100)
    s.pose(tailler(b, [(.23, .64), (.80, .64), (.80, .91), (.585, 1), (.23, .935)]), 0, 0)
    m = tailler(maison("#3E7F69", "#285646"), [(0, .60), (0, .45), (.2, .05), (.5, .1), (.62, 0), (.78, 0), (1, .5), (1, .60), (.905, .60), (.905, .875), (.70, .93), (.53, .985), (.36, .95), (.11, .875), (.11, .60)])
    m = pencher(taille(m, .86, .80), -.05); s.pose(m, -.025 * m.height + 2, 190, .5)
    s.pose(tailler(b, [(.13, .655), (.23, .665), (.58, .75), (.80, .665), (.89, .625), (.89, .72), (.60, .84), (.56, .84), (.13, .76)]), 2, 138, .4)
    enseigne(s, 118, 196, prendre("i:fromage-part", large=84, c1="#F0C04E"))
    return s.pose(taille(store(ROUGE).transpose(Image.FLIP_LEFT_RIGHT), .52), -92, -28, .5)


def echoppe_bleue():
    """La voisine du quai : toit d'ardoise, store bleu à gauche, un poisson pour enseigne."""
    s = Scene(1000, 1000); m = pencher(taille(maison("#5C7389", "#3E5064"), 1.2, .94), -.045); s.pose(m, -.0225 * m.height, 0)
    s.pose(taille(store("#3E7FA3").transpose(Image.FLIP_LEFT_RIGHT), .56), -146, -28, .5)
    return enseigne(s, 186, 262, poisson(118))


def etal_cremier(): return store(VERT)


def etal_primeur():
    """L'étal des primeurs : choux, tomates et carottes, sous la toile rouge."""
    s = Scene(); s.pose(prendre("etal"), 0, 0)
    for x, y, d in ((-10, 188, 122), (-72, 128, 134), (28, 134, 118)): s.pose(prendre("i:chou", large=d, c1="#7DB356"), x, y, .45)
    for x, y in ((66, 226), (124, 240), (180, 222), (92, 190), (152, 184), (122, 206)): s.pose(prendre("i:pomme", large=78, c1="#D8402F", c2="#4F8F3F"), x, y, .4)
    return s.pose(prendre("i:carotte", large=128, c1="#EC8230", c2="#4F9A48", angle=-12), 66, 96, .4)


def poisson(long, dos="#4F86A6", ventre="#E3ECEC"):
    """Un poisson d'étal : un fuseau à deux tons, une queue en coquille, un œil étonné."""
    s = Scene(700, 500); q = prendre("i:coquillage", haut=long * .34, c1=dos, c2="#3A6B88", angle=90); s.pose(q, long * .40, 100, 0, "centre")
    s.pose(strates(boule(long * .84, ventre, .35, .40), [dos, ventre], [.46, .60], .03, .02, .8), -long * .06, 100, .3, "centre").pose(prendre("i:coquillage", haut=long * .15, c1="#3A6B88", c2="#3A6B88", angle=60), -long * .04, 92, .3, "centre")
    return s.pose(boule(long * .11, "#FFFFFF", .2), -long * .31, 108, .2, "centre").pose(boule(long * .06, "#18202A", .6), -long * .315, 107, 0, "centre").rendu()


def etal_poissonnier():
    """L'étal de la marée : un lit de glace, une pince, un citron, et trois poissons bien rangés."""
    s = Scene(); s.pose(store("#3E7FA3"), 0, 0); glace = prendre("i:sel-cristal", c1="#DDEBF2"); s.pose(taille(glace, .40, .62), -34, 126).pose(taille(glace, .42, .52), 122, 180)
    for x, y, d in ((116, 262, "#4F86A6"), (128, 230, "#6D8F7E"), (118, 196, "#4F86A6")): s.pose(poisson(178, d).rotate(14, Image.BICUBIC, expand=True), x, y, .45, "centre")
    s.pose(prendre("i:pince", large=130, c1="#E2492F"), -70, 180, .45).pose(prendre("i:coquillage", large=84, c1="#F2C9A8", c2="#D98E6A"), 10, 156, .4).pose(prendre("i:coquillage", large=76, c1="#F6E2CC", c2="#C9A58A"), -112, 132, .4)
    return s.pose(prendre("i:agrume", large=74, c1="#F2CB3E"), -40, 130, .4)


# --- Le manège --------------------------------------------------------------------------------------------------------
def sucre_d_orge(haut, gros=24, raie=ROUGE):
    x = np.linspace(-1, 1, gros); l = np.tile(1.12 - .62 * (x + .3) ** 2, (haut, 1)); b = Image.fromarray(np.dstack([C._rampe(rvb(FARINE), l), np.full((haut, gros), 255.)]).clip(0, 255).astype(np.uint8), "RGBA")
    return contourner(strates(b, [FARINE, raie], [22 / haut, 16 / haut], 0, 20 / haut), 1)


def manege():
    """Un gâteau qui tourne : canard de bois, escargot et veau-au-vent sous un toit de chantilly."""
    s = Scene(); s.pose(taille(prendre("i:conserve", c1="#BFE3D0", c2=CREME), .46, 1.62), 0, 0); s.pose(boule(420, "#F3D9A4", 0, .20), 0, 88, 0)
    s.pose(boule(480, "#6B4430", 0, .22), 0, 318, 0)
    for x, y in ((-150, 122), (-56, 140), (56, 140), (150, 122)): s.pose(sucre_d_orge(250, 20), x, y, .2)
    for m, x, y, h in (("m:escarmagot", 142, 104, 126), ("m:produit-d-appeau", -140, 102, 138), ("m:veau-l-au-vent", 4, 72, 160)): s.pose(sucre_d_orge(270, 25), x, y, .25); s.pose(prendre(m, haut=h), x, y + 8, .4)
    s.pose(taille(prendre("i:meringue", c1=FARINE), .84, 1.66), 0, 322, .45)
    for k in sorted(range(-5, 6), key=lambda k: -abs(k)):
        x = 252 * math.sin(k * .285); y = 338 - 46 * math.cos(k * .285); s.pose(prendre("i:coquillage", large=74, c1=ROUGE if k % 2 else FARINE, c2=ROUGE if k % 2 else FARINE).transpose(Image.FLIP_TOP_BOTTOM), x, y - 26, .35); s.pose(boule(20, "#FFD25E"), x, y + 26, .3)
    return s.pose(prendre("i:pomme", haut=96, c1="#D32F2F", c2="#4F8F3F"), 4, 580, .35)


# --- Les autres dessins des décors peints -----------------------------------------------------------------------------
def charrette_du_boulanger():
    """La même charrette, le jour du pain : bâche rayée, miches et baguettes."""
    c = prendre("grand-etal-charrette-a-bras-ouverts", haut=360); b = strates(teinter(c, CREME, .8, .1), [CREME, VERT], [.055, .055], .012, -.62)
    c = dedans(c, b, [(.335, .31), (.345, .19), (.40, .115), (.56, .02), (.68, -.01), (.78, .03), (.86, .11), (.86, .18), (.80, .23), (.755, .36), (.70, .48), (.665, .46), (.66, .36), (.61, .24), (.53, .155), (.46, .128), (.39, .15), (.355, .22)])
    s = Scene(); s.pose(c, 0, 0)
    for x, y, a in ((172, 246, 48), (146, 240, 62), (118, 232, 76)): s.pose(baguette(218, a), x, y, .4, "centre")
    return miches(s, ((26, 212, 96), (-46, 178, 112), (34, 158, 118)))


def panier_au_trou():
    """Debout, bien rempli, et percé quand même : les oranges connaissent la sortie."""
    s = Scene(); fruit = lambda x, y, d, c="#EE8A2A": s.pose(prendre("i:pomme", large=d, c1=c, c2="#5E9A46"), x, y, .4); s.pose(prendre("i:panier", large=420, c1="#C78F49", c2=ROUGE), 0, 0)
    for x, y in ((-92, 222), (92, 226), (-34, 236), (34, 238), (-64, 194), (66, 192), (0, 196)): fruit(x, y, 92)
    s.pose(boule(150, "#2E1A10", 0, .82), 22, 98, 0, "centre")
    for p in ([(-52, 140), (4, 96)], [(28, 160), (52, 110)], [(94, 126), (52, 82)]): fil(s, p, "#F2E3C2", 8)
    fruit(20, 40, 96); fruit(112, -18, 92); return fruit(-74, -24, 88)


def pave(large, angle=0, c="#C9AE80"):
    p = tailler(prendre("pave-a-battre"), [(.12, .66), (.20, .59), (.55, .43), (.70, .39), (.85, .47), (.84, .82), (.73, 1), (.60, 1), (.16, .90), (.12, .85)]); p = taille(teinter(p, c, .9, .08), large / p.width)
    return p.rotate(angle, Image.BICUBIC, expand=True)


def touffe(haut, angle): return prendre("i:herbes", haut=haut, c1=SAUGE, c2="#5F8A66", angle=35 + angle)
def epis_violets(haut, angle): return prendre("i:epis", haut=haut, c1=VIOLET, c2="#5F8A66", angle=30 + angle)


def sauge_en_fleur():
    """La sauge a gagné : trois épis violets, et les pavés poussés sur le côté."""
    s = Scene(); s.pose(epis_violets(300, 0), 6, 96).pose(touffe(250, 34), -74, 10, .3).pose(touffe(250, -34), 78, 10, .3).pose(touffe(210, 0), 2, 0, .35)
    return s.pose(pave(176), -104, -14, .4).pose(pave(150, 0, "#B79C70"), 100, -20, .4).pose(pave(120, 0, "#D8C194"), 4, -28, .4)


def sauge_au_chapeau():
    """Elle pousse si fort qu'elle porte son pavé comme un chapeau."""
    s = Scene(); s.pose(epis_violets(250, -30), 112, 60).pose(touffe(260, 40), -70, 10, .3).pose(touffe(260, -30), 66, 6, .3).pose(touffe(250, 4), 0, 0, .35)
    return s.pose(pave(230, 9), -4, 196, .5).pose(pave(140, 0, "#B79C70"), -92, -20, .4).pose(pave(116, 0, "#D8C194"), 84, -26, .4)


def ardoise_ronde():
    """Une ardoise ronde sur trois pattes, un sourire à la craie à moitié effacé, et le café oublié."""
    s = Scene()
    for p in ([(6, 350), (0, 40)], [(-22, 340), (-112, 0)], [(24, 340), (112, -4)]): fil(s, p, "#93622F", 18)
    s.pose(prendre("i:jeton", haut=262, c1="#343A3E", c2="#A56E3A"), 0, 84).pose(taille(lueur(190, "#F4F1E6", .5), .42, 1).rotate(24, expand=True), 14, 226, 0, "centre")
    fil(s, [(-48, 186), (-22, 160), (8, 154), (38, 170), (54, 196)], "#F4F1E6", 9); s.pose(boule(20, "#F4F1E6", 0), -34, 232, 0).pose(boule(20, "#F4F1E6", 0), 36, 240, 0)
    return s.pose(prendre("i:tasse", haut=112, c1="#F6EFE0", c2=ROUGE), 96, -28, .4)


# --- Les décors communs, aux couleurs du marché -----------------------------------------------------------------------
def muret():
    """Des pavés de calcaire blond, ronds et farinés comme des petits pains."""
    m = prendre("mur-pierres"); return saupoudrer(changer(changer(m, "brun", MIEL), "jaune", "#5E8F55", .8), FARINE, .55, 3)


def muret_du_gouter():
    """Le même, avec une miche qui refroidit et un torchon qui sèche."""
    m = muret(); s = Scene(); s.pose(m, 0, 0); s.pose(taille(tailler(prendre("etal"), NAPPE), 1.15), -58, 118, .4)
    return s.pose(prendre("i:pain-rond", large=122, c1=CROUTE), -170, 232, .45)


def reverbere():
    """Un réverbère de fonte verte, un bouquet de blé noué au mât."""
    l = prendre("lanterne"); l = dedans(changer(changer(l, "brun", "#3C8069"), "gris", "#3C8069"), l, [(.50, .28), (.73, .30), (.97, .28), (.90, .455), (.73, .475), (.55, .455)])
    s = Scene(); s.pose(l, 0, 0); return s.pose(prendre("i:epis", haut=150, c1="#E6B655", c2=ROUGE, angle=8), -62, 190, .4)


def tonneau_de_pommes():
    s = Scene(); s.pose(prendre("tonneau"), 0, 0).pose(boule(222, "#2A1A10", 0, .27), 0, 372, 0)
    for x, y in ((-66, 400), (66, 402), (0, 412), (-36, 376), (40, 376)): s.pose(prendre("i:pomme", large=96, c1=ROUGE, c2="#5E9A46"), x, y, .45)
    return s


def sacs_a_pain():
    """Les sacs de farine, et le pain qui a déjà poussé dedans."""
    p = prendre("sacs", haut=330); s = Scene(); s.pose(p, 0, 0)
    for x, y, a in ((-24, 300, 104), (34, 306, 82), (74, 292, 66)): s.pose(baguette(210, a), x, y, .4, "centre")
    d = tailler(p, [(.30, .08), (.35, .17), (.50, .29), (.68, .28), (.80, .08), (.82, .30), (1, .6), (1, 1), (0, 1), (0, .3), (.30, .3)]); return s.pose(d, (p.width - d.width) / 2 * 0, 0, 0)


def caisses_du_primeur():
    s = Scene(); s.pose(prendre("caisses"), 0, 0)
    for x, y, d in ((-14, 334, 124), (-132, 318, 136)): s.pose(prendre("i:chou", large=d, c1="#7DB356"), x, y, .45)
    for x, y in ((-84, 308), (-40, 296), (6, 306)): s.pose(prendre("i:pomme", large=70, c1=ROUGE, c2="#4F8F3F"), x, y, .4)
    return s


def carre_de_potager():
    """Le potager du square, en bac vert, avec des radis bien droits."""
    c = prendre("culture", haut=330); c = dedans(changer(c, "brun", VERT), c, [(.10, .58), (.17, .50), (.55, .20), (.62, .26), (.88, .44), (.90, .49), (.48, .755), (.38, .755)]); s = Scene(); s.pose(c, 0, 0)
    r = tailler(prendre("carre-de-radis-cal"), [(0, .30), (.12, .19), (.25, .16), (.36, .28), (.38, .45), (.30, .56), (.36, .66), (.35, .82), (.20, .88), (.08, .80), (.07, .66), (.16, .57), (.03, .47)]); r = taille(r, 118 / r.height)
    return s.pose(r, 76, 150, .4).pose(r, -10, 104, .4)


PLANCHE = [(0, .58), (.22, .44), (.22, .50), (.17, .52), (.135, .59), (.135, .68), (.22, .755), (.36, .765), (.405, .70), (.47, .69), (.60, .63), (.835, .50), (.835, .28), (1, .42), (1, .58), (.40, 1), (.30, 1), (0, .80)]


def excali_beurre():
    """Une motte de beurre sur sa planche, et un manche doré qui en dépasse."""
    s = Scene(); motte = dedans(prendre("i:beurre-motte", large=440, c1="#F2CE63"), taille(C._source("i:beurre-motte"), 440 / 425), PLANCHE); s.pose(motte, 0, 0)
    couteau = prendre("o:couteau", haut=300, c1="#EDB52E", c2="#3D5DA8").rotate(171, Image.BICUBIC, expand=True); couteau = couteau.crop(couteau.getbbox())
    # On ne voit que le manche et un doigt de lame ; le beurre remonte un peu autour
    s.pose(prendre("i:argile", large=92, c1="#F6DC86"), 26, 214, .3).pose(tranche(couteau, y1=.52), 26, 244, .2)
    return s.pose(tranche(prendre("i:argile", large=80, c1="#F6DC86"), y0=.45), 28, 214, .15)


def avis_de_passage():
    """La porte de la Cour, entrebâillée ; un avis jaune est resté coincé dessous."""
    s = Scene(); s.pose(prendre("porte-salle", haut=300), 0, 0)
    s.pose(prendre("i:lettre", large=132, c1="#F4D65C", c2=ROUGE, angle=-9), -14, -22, .45); return s


RECETTES = {
    "grand-etal-arbre-a-pain": arbre_a_pain, "grand-etal-arbre-a-pain~2": arbre_piece_montee, "grand-etal-arbre-a-pain~3": baguettier,
    "grand-etal-echoppe-la": echoppe, "grand-etal-echoppe-la~2": echoppe_haute, "grand-etal-echoppe-la~3": echoppe_bleue, "grand-etal-manege-en-chantilly": manege,
    "grand-etal-charrette-a-bras-ouverts~2": charrette_du_boulanger, "grand-etal-panier-perce~2": panier_au_trou,
    "grand-etal-sous-les-paves-la-sauge~2": sauge_en_fleur, "grand-etal-sous-les-paves-la-sauge~3": sauge_au_chapeau, "grand-etal-ardoise-laissee~2": ardoise_ronde,
    "grand-etal--mur-pierres": muret, "grand-etal--mur-pierres~2": muret_du_gouter, "grand-etal--lanterne": reverbere, "grand-etal--tonneau": tonneau_de_pommes, "grand-etal--sacs": sacs_a_pain,
    "grand-etal--etal": etal_cremier, "grand-etal--etal~2": etal_primeur, "grand-etal--etal~3": etal_poissonnier, "grand-etal--caisses": caisses_du_primeur, "grand-etal--culture": carre_de_potager,
    "secret-grand-etal-excali-beurre": excali_beurre, "secret-grand-etal-avis": avis_de_passage
}
