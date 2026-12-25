"""Les recettes de famille : les huit images du carnet, et les deux Commis qu'il appelle.

    python3 outils/art/composes/_famille.py [id…] [--vue planche.png]     écrit art/images/sorts/famille-<id>.png et art/images/monstres/<commis>.png
    ensuite : plan_atlas.py, puis atlas.py sorts-famille commis portraits-1 portraits-2

Une idée par image, qui se lit à 50 pixels : la silhouette d'abord. Les noms suivent donnees/communs/famille.json.
"""
import importlib.util, math, os, random, sys

DOSSIER = os.path.dirname(os.path.abspath(__file__)); sys.path.insert(0, os.path.dirname(DOSSIER))
import composer
from composer import *


def _de(zone, *noms):
    """Emprunte les outils d'un pays."""
    s = importlib.util.spec_from_file_location("outils_" + zone.replace("-", "_"), os.path.join(DOSSIER, zone + ".py")); m = importlib.util.module_from_spec(s); s.loader.exec_module(m); return [getattr(m, n) for n in noms]


ramure, = _de("foret-noire", "ramure")
tiges, chou = _de("marais-chou", "tiges", "chou")
matiere, coussin = _de("iles-flottantes", "matiere", "coussin")
tournure, teintes, frise = _de("steppe-tartare", "tournure", "teintes", "frise")
yeux, sourire, eclat = _de("_recoltes", "yeux", "sourire", "eclat")
basket, tourne = _de("_curiosites", "basket", "tourne")
ENCRE, FER, BOIS = "#2B1D16", "#4A4248", "#8A5A34"


# ---------------------------------------------------------------------------------------------------------------------
# Morceaux
# ---------------------------------------------------------------------------------------------------------------------
def trainee(l, e, couleur="#FFC24A", graine=1, force=1.0):
    """La trace d'un objet lancé vers la droite : pleine contre lui, effilée derrière."""
    y, x = np.mgrid[0:e, 0:l]; u = 1 - x / l; v = np.abs(y - e / 2) / np.maximum(e / 2 * (1 - .72 * u), 1); r = ndi.gaussian_filter1d(np.random.default_rng(graine).standard_normal(e * 2), 3.2); r = r / r.std()
    a = np.clip(1 - v, 0, 1) ** .55 * (1 - u) ** 1.15 * np.clip(.74 + .30 * r[y + (u * 14).astype(int)], 0, 1) * force; k = np.clip(1.1 - v * 1.5 - u * .5, 0, 1)[..., None]
    return Image.fromarray(np.dstack([rvb(couleur) * (1 - k) + rvb("#FFF6D8") * k, a * 255]).clip(0, 255).astype(np.uint8), "RGBA")
def filer(s, x, y, l, e, angle, couleur="#FFC24A", graine=1, force=1.0):
    """Une traînée qui arrive en (x, y) ; angle : la direction du vol, en degrés."""
    t = trainee(l, e, couleur, graine, force); a = math.radians(angle); return s.pose(t.rotate(angle, Image.BICUBIC, expand=True), x - math.cos(a) * l / 2, y - math.sin(a) * l / 2, 0, "centre")
def ondes(s, x, y, rayons, ouvert=34, vers=0, e=17, couleur="#FFC636"):
    """Le son qui part : des arcs de plus en plus grands."""
    for r in rayons:
        p = [(x + r * math.cos(math.radians(vers + a)), y + r * math.sin(math.radians(vers + a))) for a in np.linspace(-ouvert, ouvert, 9)]; tiges(s, [p], e, e * .9, couleur, 0, "#9A5A0C")
    return s
def beignet(D, glace="#F28CB4", graine=2):
    """Un beignet vu de face : sa pâte dorée, son glaçage qui coule, ses vermicelles."""
    n = D + 24; y, x = np.mgrid[0:n, 0:n] - n / 2.0; r = np.hypot(x, y); t = np.arctan2(-y, x); R, w = D * .315, D * .185; m = np.abs(r - R) < w; o = .10 * np.sin(t * 7 + .6) + .06 * np.sin(t * 12 + 2)
    g = 1 - _lisse_(w * (.70 + o), w * (.76 + o), np.abs(r - R)); im = matiere(coussin(ndi.distance_transform_edt(m), w * .98) + g * 6, m, [("#D98F38", None), ("#FBDFA2", np.exp(-((np.abs(r - R) - w * .86) / (w * .12)) ** 2) * .7), (glace, g)], graine, .07, .34)
    d = ImageDraw.Draw(im); q = random.Random(graine); c = ("#FFFFFF", "#FFD24A", "#58B8E8", "#7CC65A", "#E2483C")
    for i in range(30):
        a = i / 30 * 2 * math.pi + q.uniform(-.08, .08); k = R + q.uniform(-.48, .48) * w; b = q.uniform(0, math.pi); X, Y, e = n / 2 + k * math.cos(a), n / 2 - k * math.sin(a), D * .026
        for ep, h in ((D * .030, "#5A2A3A"), (D * .020, c[i % 5])): d.line((X - e * math.cos(b), Y - e * math.sin(b), X + e * math.cos(b), Y + e * math.sin(b)), fill=h, width=max(2, round(ep)))
    return contourner(im, 3, "#4A230E")
def _lisse_(a, b, x): v = np.clip((x - a) / (b - a), 0, 1); return v * v * (3 - 2 * v)
def moustache(s, x, y, l, couleur="#F1E9DA"):
    """Deux belles bacchantes, relevées au bout."""
    for c in (-1, 1): ramure(s, [[(x + c * l * .02, y, l * .13), (x + c * l * .20, y - l * .05, l * .17), (x + c * l * .40, y - l * .01, l * .10), (x + c * l * .52, y + l * .11, l * .035)]], couleur, .30, .25, 3, None, .35, .8)
    return s


# ---------------------------------------------------------------------------------------------------------------------
# Les huit recettes
# ---------------------------------------------------------------------------------------------------------------------
def tarte():
    """Une tarte aux fruits lancée à toute vitesse."""
    s = Scene(760, 760); filer(s, 70, 408, 500, 330, 38, "#FFB02E", 4, 1.35)
    for x, y, d in ((-196, 330, 26), (-96, 150, 22), (-236, 214, 16), (-30, 96, 15)): s.pose(boule(d, "#E0A04A", .3), x, y, .2, "centre")
    return s.pose(prendre("i:tarte", large=360, c2="#F9D68A", angle=24), 84, 420, .35, "centre")


def beigne():
    """Un beignet, et le choc derrière."""
    s = Scene(760, 760); s.pose(prendre("fx-impact", large=640), 0, 350, 0, "centre"); return s.pose(beignet(350).rotate(-12, Image.BICUBIC, expand=True), 0, 350, .4, "centre")


def balai():
    """Un balai de paille en plein élan."""
    s = Scene(860, 860); s.pose(prendre("fx-taille", large=520, miroir=True), 30, 40, 0); r = random.Random(5); ramure(s, [[(-10, 300, 34), (120, 520, 30), (250, 742, 32)]], "#A56A34", .24, .3, 2, None, .3, .8)
    brins = []
    for i in range(46): a = math.radians(238 + (r.random() + r.random() - 1) * 34); l = r.uniform(205, 262); x, y = r.uniform(-26, 26), r.uniform(-12, 12); brins.append((l, [(-12 + x * .5, 300 + y), (-12 + x + math.cos(a) * l * .5, 300 + y + math.sin(a) * l * .5 - 6), (-12 + x * 1.4 + math.cos(a) * l, 300 + y + math.sin(a) * l)]))
    for k, (l, p) in enumerate(sorted(brins, key=lambda b: -b[0])): tiges(s, [p], 15, 8, ("#E9BC5C", "#D59B3A", "#F6D88A", "#C98A2E")[k % 4], .12, "#6E4312", k)
    for d in (0, 1, 2): tiges(s, [[(-66 - d * 13, 296 - d * 22), (-20 - d * 13, 272 - d * 22), (30 - d * 13, 258 - d * 22)]], 17, 17, "#D43A2E", .25)
    for x, y, h in ((-250, 40, 120), (-330, 96, 84)): s.pose(prendre("fx-poussiere", haut=h), x, y, 0)
    return s


def a_table():
    """La clochette du dîner, qui sonne des deux côtés."""
    s = Scene(860, 800); ondes(s, -10, 300, (230, 290), 30, 196); ondes(s, -10, 300, (236, 296), 26, -12); return s.pose(prendre("i:clochette", haut=470, c1="#F2B632", c2="#8A5230"), 0, 90, .3)


def eponge():
    """Une éponge pleine de mousse : tout s'efface."""
    s = Scene(820, 760); b = prendre("i:gras", large=430, c1="#F2C230"); b = teinter(b, "#F6CB38", .72); s.pose(b, 0, 60, .3); r = random.Random(3)
    for x, y, d in ((-150, 236, 40), (-96, 180, 26), (-160, 158, 24), (-60, 246, 22), (-118, 116, 34), (-40, 150, 30), (40, 200, 36), (96, 250, 28), (150, 214, 38), (120, 150, 26), (60, 118, 28), (166, 150, 20), (-60, 330, 30), (26, 352, 24), (96, 326, 34), (-6, 300, 20)):
        s.pose(boule(d, "#A87410", 0, .74), x, y, 0, "centre").pose(boule(d * .72, "#7E540A", 0, .7), x + 2, y + 3, 0, "centre")
    m = contourner(regler(prendre("fx-farine", haut=170), 1.12, 1.05), 2, "#9FB4C0", .7)
    for x, y, k in ((-150, 14, .92), (152, 10, .88), (-54, -10, .80), (58, -14, .84), (4, 6, .62)): s.pose(taille(m, k, k * 1.25), x, y, .16)
    for x, y, d in ((-196, 96, 34), (-112, 34, 26), (30, 44, 30), (196, 92, 28), (110, 22, 36)): s.pose(boule(d, "#CFE9F6", 1), x, y, .1, "centre")
    return s.pose(prendre("fx-bulles", large=250), 168, 330, 0).pose(taille(prendre("fx-bulles", large=170, miroir=True), 1), -196, 330, 0)


def poudre():
    """Le sac qui prend ses jambes à son cou."""
    s = Scene(860, 860); s.pose(prendre("fx-poussiere", haut=190), -240, 10, 0).pose(prendre("fx-poussiere", haut=120), -320, 150, 0)
    for y, l in ((470, 230), (380, 300), (290, 240)): filer(s, -110, y, l, 40, 0, "#FFFFFF", y, 1.6)
    tiges(s, [[(-46, 250), (-116, 190), (-150, 130)]], 34, 28, "#8E6AB4", .2); s.pose(tourne(basket(150), 34), -166, 62, .3); tiges(s, [[(70, 250), (128, 200), (120, 118)]], 34, 28, "#8E6AB4", .2); s.pose(tourne(basket(150), -12), 150, 26, .3)
    return s.pose(prendre("i:poudre-etoile", haut=500, c1="#A9E2F6", c2="#7E57A8", angle=-9), 20, 190, .35)


def tete_de_chou(s, y=0, k=1.0):
    """Le Petit Cousin : un bébé chou bien réveillé, sourcils froncés, la tétine au bec."""
    chou(s, 0, y, k); u = lambda v: v * k; h = y + u(214)
    for c in (-1, 1): s.pose(lueur(int(u(104)), "#F07A6A", .8), c * u(92), h - u(50), 0, "centre")
    yeux(s, 0, h, u(74), 1.32, (0, -.3))
    for c in (-1, 1): tiges(s, [[(c * u(22), h + u(34)), (c * u(56), h + u(56)), (c * u(92), h + u(58))]], u(17), u(13), "#2E5A40", .15)
    s.pose(boule(u(104), "#F7EFD8", .5, .70), 0, h - u(70), .35, "centre").pose(boule(u(50), "#E2506A", .7, .9), 0, h - u(68), .3, "centre")
    return tiges(s, [[(-u(24), h - u(84)), (-u(30), h - u(126)), (0, h - u(146)), (u(30), h - u(126)), (u(24), h - u(84))]], u(11), u(11), "#E8B33A", .3)
def cousin(): return tete_de_chou(Scene(), 0)


def petit_cousin():
    """Le Commis : les bras en croix, les pieds plantés, personne ne passe."""
    s = Scene(1000, 900)
    for c in (-1, 1): tiges(s, [[(c * 62, 150), (c * 74, 96), (c * 78, 44)]], 44, 36, "#A9CC82", .2); s.pose(basket(150) if c > 0 else basket(150).transpose(Image.FLIP_LEFT_RIGHT), c * 96, -6, .3)
    for c in (-1, 1): tiges(s, [[(c * 150, 236), (c * 232, 250), (c * 272, 322)]], 38, 30, "#A9CC82", .3); s.pose(boule(74, "#B9DA92", .5), c * 280, 344, .3, "centre")
    return tete_de_chou(s, 108, .92)


def grill(s, y=0, jambes=True, bras=True):
    """Tonton Barbecue : une cuve en fonte, des braises, trois merguez, des bacchantes et une toque."""
    P = [(24, 0), (92, 16), (142, 52), (168, 104), (178, 152), (190, 156), (190, 172), (176, 174), (0, 174)]
    def cuve(s_, v, z, u): c = teintes("#C8402E", 1 + .05 * np.sin(z * .7)); c = np.where((np.abs(z - 164) < 11)[..., None], teintes("#3A3238", 1.1), c); return np.where((z > 173)[..., None], teintes("#3A1A12", 1.6), c)
    im, _ = tournure(P, cuve, .30); im = contourner(im.crop(im.getbbox()), 3, "#2A1210")
    if jambes:
        for c in (-1, 1): ramure(s, [[(c * 78, y + 40, 24), (c * 112, y - 60, 20), (c * 128, y - 128, 18)]], FER, .12, .3, 2, None, .3, .8); s.pose(basket(118, "#3A6EA8") if c > 0 else basket(118, "#3A6EA8").transpose(Image.FLIP_LEFT_RIGHT), c * 146, y - 162, .3)
    if bras:
        tiges(s, [[(-160, y + 120), (-226, y + 96), (-250, y + 168)]], 26, 22, FER, .3); s.pose(tourne(prendre("o:fourchette", haut=300, c1="#C9CED4", c2=BOIS), 14), -262, y + 104, .3); s.pose(prendre("i:saucisse", large=120, c1="#A83A22", angle=30), -296, y + 352, .3, "centre"); s.pose(boule(52, "#F7EFE0", .4), -250, y + 178, .3, "centre")
        tiges(s, [[(160, y + 120), (226, y + 84), (196, y + 26)]], 26, 22, FER, .3); s.pose(boule(52, "#F7EFE0", .4), 190, y + 20, .3, "centre")
    s.pose(im, 0, y, .3)
    for i, (x, h, q) in enumerate(((-108, 0, 1), (-54, 12, 0), (0, 16, 1), (58, 12, 0), (112, 0, 1), (-80, -12, 0), (-24, -10, 1), (34, -14, 0), (86, -14, 1))): s.pose(prendre("i:charbon" if q else "i:braise", large=66, c1="#4A3A3A" if q else "#FF7A1E", c2="#FFC23A", angle=i * 40), x, y + 216 + h, .3, "centre")
    f = prendre("fx-flamme", haut=150); s.pose(lueur(380, "#FF9A2E", .5), 0, y + 260, 0, "centre").pose(f, -112, y + 204, 0).pose(taille(f, .9), 116, y + 204, 0).pose(taille(f, .8), 6, y + 214, 0)
    for x in range(-150, 151, 30): fil(s, [(x * .92, y + 250), (x * 1.06, y + 212)], "#C9CED4", 6)
    for h, l in ((250, 142), (212, 164)): tiges(s, [[(-l, y + h), (0, y + h), (l, y + h)]], 9, 9, "#D7DCE0", .2)
    for x, a in ((-78, 4), (0, -6), (80, 6)): s.pose(prendre("i:saucisse", large=104, c1="#A83A22", angle=a), x, y + 246, .4, "centre")
    yeux(s, 0, y + 112, 56, 1.36, (0, -.2)); [tiges(s, [[(c * 14, y + 142), (c * 42, y + 156), (c * 74, y + 146)]], 13, 10, "#F1E9DA", .2) for c in (-1, 1)]; s.pose(boule(38, "#F0785A", .6, .86), 0, y + 82, .3, "centre")
    return moustache(s, 0, y + 58, 190)


def tonton(): return grill(Scene(), 0, False, False)
def tonton_barbecue(): return grill(Scene(1000, 900), 164)


RECETTES = {
    "la-tarte-de-mere-grand": tarte, "la-beigne-de-pepe": beigne, "du-balai": balai, "a-table": a_table, "passer-l-eponge": eponge, "la-poudre-d-escampette": poudre, "le-petit-cousin": cousin, "tonton-barbecue": tonton,
}
COMMIS = {"petit-cousin": petit_cousin, "tonton-barbecue": tonton_barbecue}


if __name__ == "__main__":
    args = [a for a in sys.argv[1:] if not a.startswith("--")]; sortie = sys.argv[sys.argv.index("--vue") + 1] if "--vue" in sys.argv else None; ids = [a for a in args if a != sortie]; faits = []
    for dossier, table, cote in (("sorts", RECETTES, 330), ("monstres", COMMIS, 400)):
        for nom, f in table.items():
            if ids and nom not in ids: continue
            im = f().rendu(); im = taille(im, cote / max(im.size)); im.save(os.path.join(IMAGES, dossier, ("famille-" if dossier == "sorts" else "") + nom + ".png")); faits.append((dossier, nom, im)); print(dossier, nom, im.size, flush=True)
    if sortie:
        F = composer._police(13); col = 5; c, h = 380, 440; lig = -(-len(faits) // col); o = Image.new("RGB", (col * c, lig * h), "#DCC9A0"); d = ImageDraw.Draw(o)
        for k, (g, n, im) in enumerate(faits):
            x, y = k % col * c, k // col * h; b = taille(im, 300 / max(im.size)); o.paste(b, (x + 6, y + 316 - b.height), b); p = taille(im, (54 if g == "sorts" else 96) / max(im.size)); o.paste(p, (x + c - 8 - p.width, y + 420 - p.height), p); d.text((x + 6, y + 420), n, font=F, fill="black")
        o.save(sortie); print(sortie, o.size)
