"""Les Causses-Croûtes : calcaire crème, croûte dorée, thym gris-vert et vichy rouge."""
from composer import *
from composer import _grain, _rampe, _relief, _source, _tsv
from atlas import appui

CALCAIRE, CROUTE, MIE, FARINE, THYM, ROUGE, FROMAGE, VIOLET, BRAISE = "#DFD0AC", "#BC7F3E", "#F2D9A4", "#FFF8E8", "#8F9C5C", "#C4472F", "#F6C04A", "#A98BD6", "#EE4E18"


# ------------------------------------------------------------------------------------------------ Les outils du pays
def tartine(l, h, croute=CROUTE, mie=MIE, graine=1):
    """Une tranche de pain de campagne vue de face : sa croûte, sa mie, ses trous."""
    W, H = round(l), round(h); g = Image.new("L", (W * 2, H * 2)); d = ImageDraw.Draw(g); d.ellipse((0, 0, W * 1.2, H * 1.1), fill=255); d.ellipse((W * .8, 0, W * 2 - 1, H * 1.1), fill=255); d.rounded_rectangle((W * .14, H * .5, W * 1.86, H * 2 - 1), W * .2, fill=255)
    a = np.asarray(g.resize((W, H), Image.LANCZOS)); m = np.pad(a > 128, 1)[1:-1, 1:-1]; e = max(3, W * .075); y, x = np.mgrid[0:H, 0:W]; r = np.random.default_rng(graine); t = np.zeros((H, W))
    for _ in range(24): q = W * r.uniform(.014, .045); t = np.maximum(t, np.clip(1.35 - np.hypot((x - W * r.uniform(.16, .84)) / q, (y - H * r.uniform(.16, .86)) / (q * .75)), 0, 1))
    li = _relief(np.pad(m, 2), e * 1.5)[2:-2, 2:-2] * _grain(H, W, graine, .09); k = np.clip((ndi.distance_transform_edt(np.pad(m, 1))[1:-1, 1:-1] - e) / (e * .45), 0, 1)[..., None]
    c = _rampe(rvb(croute), np.clip(li, 0, 2)) * (1 - k) + _rampe(rvb(mie), np.clip(li * (1.02 - .42 * t), 0, 2)) * k
    return contourner(Image.fromarray(np.dstack([c, a]).clip(0, 255).astype(np.uint8), "RGBA"), 2)


def dalle(im, epais, ecrase=.42, tourne=0, cote=CROUTE):
    """Couche une tranche à plat et lui donne de l'épaisseur."""
    t = im.rotate(tourne, Image.BICUBIC, expand=True); t = taille(t.crop(t.getbbox()), ecrase, 1); a = np.asarray(t)[..., 3] > 128; H, W = a.shape; bas = H - 1 - a[::-1].argmax(0)
    y, x = np.mgrid[0:H + epais, 0:W]; p = (y - bas) / epais; f = a.any(0) & (p > -.15) & (p <= 1); li = (1.14 - .52 * x / W) * (1.06 - .34 * np.clip(p, 0, 1)) * _grain(H + epais, W, 7, .22)
    o = Image.fromarray(np.dstack([_rampe(rvb(cote), np.clip(li, 0, 2)), f * 255.]).clip(0, 255).astype(np.uint8), "RGBA"); o.alpha_composite(t); return contourner(o, 2)


def coulis(l, h, couleur, pend=.6, n=5, graine=1):
    """Une nappe fondue vue de trois quarts : une flaque épaisse, et des coulures qui pendent devant."""
    r = random.Random(graine); W, H = int(l), int(h * (1 + pend)); g = Image.new("L", (W * 2, H * 2)); d = ImageDraw.Draw(g); t = np.linspace(0, 2 * math.pi, 90, endpoint=False); q = [.90 + .05 * math.sin(3 * v + graine) + .04 * math.sin(5 * v + 2 * graine) for v in t]
    d.polygon([(W * (1 + q[i] * math.cos(v)), h * (1 + q[i] * math.sin(v))) for i, v in enumerate(t)], fill=255)
    for i in range(n): x = .14 + .72 * (i + r.uniform(.25, .75)) / n; e = W * r.uniform(.03, .05); y = h * (.5 + .42 * math.sqrt(max(0, 1 - (2 * x - 1) ** 2))); d.rounded_rectangle((2 * (x * W - e), h, 2 * (x * W + e), 2 * min(H - 3, y + h * pend * r.uniform(.35, 1))), 2 * e, fill=255)
    a = np.asarray(g.filter(ImageFilter.GaussianBlur(W * .022)).point(lambda v: 255 if v > 128 else 0).filter(ImageFilter.GaussianBlur(1.6)).resize((W, H), Image.LANCZOS)); y, x = np.mgrid[0:H, 0:W]; m = np.pad(a > 128, 3)
    li = (_relief(m, W * .045)[3:-3, 3:-3] * 1.06) * _grain(H, W, graine, .05); e = np.exp(-(((x / W - .30) / .13) ** 2 + ((y / h - .30) / .07) ** 2)) * .6; c = _rampe(rvb(couleur), np.clip(li, 0, 2)); c = c * (1 - e[..., None]) + 255 * e[..., None]
    return contourner(Image.fromarray(np.dstack([c, a]).clip(0, 255).astype(np.uint8), "RGBA"), 2, "#%02X%02X%02X" % tuple(int(v * .36) for v in rvb(couleur)))


def cratere(l, h, z, couleur, creux=.52, graine=1, grain=.10, clair=.80):
    """Un tas creusé au milieu, vu de trois quarts. Rend le tas, puis sa lèvre de devant, à reposer sur ce qu'on met dedans."""
    W, H = int(l), int(h + z); y, x = np.mgrid[0:H, 0:W]; L = np.zeros((H, W)); A = np.zeros((H, W), bool); r = np.random.default_rng(graine).uniform(0, 6.28, 3); th = np.arctan2((y - H + h / 2) * l / h, x - W / 2); bosse = 1 + .022 * np.sin(3 * th + r[0]) + .018 * np.sin(7 * th + r[1]) + .012 * np.sin(13 * th + r[2])
    def rond(k, e): u, v = (x - W / 2) / ((W / 2 - 3) * k * bosse), (y - (H - h / 2 - e)) / ((h / 2 - 3) * k * bosse); return u, v, u * u + v * v <= 1
    for s in np.linspace(0, 1, 70): u, v, d = rond(1 - (1 - creux) * s, z * math.sin(s * math.pi / 2) ** 1.15); L = np.where(d, clair + .22 * s - .24 * u - .28 * v, L); A |= d
    bouche = d
    for s in np.linspace(0, 1, 40): u, v, d = rond(creux * (1 - .5 * s), z * (1 - .8 * s)); L = np.where(d & bouche, .92 - .42 * s ** .6 + .20 * u + .26 * v, L)
    c = _rampe(rvb(couleur), np.clip(ndi.gaussian_filter(L, 1.6) * _grain(H, W, graine, grain), 0, 2)); a = ndi.gaussian_filter(A.astype(np.float32), .7) * 255; tas = Image.fromarray(np.dstack([c, a]).clip(0, 255).astype(np.uint8), "RGBA")
    dev = np.asarray(tas).copy(); dev[..., 3] = np.where(bouche | (y < H - h / 2 - z), 0, dev[..., 3]); return contourner(tas, 2), contourner(Image.fromarray(dev, "RGBA"), 0)


def nappe_table(l, h, tombe=.9, n=9, rouge=ROUGE):
    """Une nappe à carreaux posée sur une table, en losange, avec ses pans qui tombent devant."""
    W, H = int(l), int(h * (1 + tombe)); y, x = np.mgrid[0:H, 0:W]; u = x / W - .5; v = y / h - .5; bord = .5 - np.abs(u); haut = (np.abs(v) <= bord); t = np.clip(v - bord, 0, None); pli = np.sin(np.abs(u) * 34) * .5
    pan = (v > bord) & (t < tombe * (1 - 1.35 * np.abs(u)) + .03 * pli) & (np.abs(u) < .497); vv = np.where(haut, v, bord); a, b = (u + vv) * n, (u - vv) * n; b = np.where(pan & (u < 0), b - t * n * .8, b); a = np.where(pan & (u >= 0), a + t * n * .8, a)
    f = ((np.floor(a) % 2 + np.floor(b) % 2) / 2)[..., None]; li = np.where(haut, 1.06, np.where(u < 0, .94, .74) + .10 * pli * np.clip(t * 4, 0, 1)) * _grain(H, W, 3, .05); c = _rampe(rvb("#FBF0DC"), li) * (1 - f) + _rampe(rvb(rouge), li) * f
    g = Image.fromarray(((haut | pan) * 255).astype(np.uint8)).filter(ImageFilter.GaussianBlur(.8)); return contourner(Image.fromarray(np.dstack([c, np.asarray(g)]).clip(0, 255).astype(np.uint8), "RGBA"), 2)


def touffes(s, *l, c="#A2A566"):
    """Quelques touffes sèches au pied, jamais les mêmes : (x, largeur)…"""
    for x, g in l: s.pose(teinter(prendre("touffe-herbe", large=g), c, .75), x, -g * .09, .2)
    return s


def vichy(im, pas=22, ou=None, rouge=ROUGE):
    """Des carreaux rouges et blancs sur une étoffe, avec ses plis ; ou : l'icône brute dont la partie bleue devient la toile."""
    p = np.asarray(im).astype(np.float32).copy(); c = p[..., :3]; H, W = c.shape[:2]; y, x = np.mgrid[0:H, 0:W]; w = np.ones((H, W))
    if ou is not None: h, s, M = _tsv(np.asarray(ou)[..., :3].astype(np.float32)); q = np.where(h < 0, h + 360, h); w = ndi.gaussian_filter(((q > 190) & (q < 262) & (s > .2) & (M > 12)).astype(np.float32), .9)
    L = c @ LUM; ici = (w > .5) & (p[..., 3] > 128); li = np.clip(L / max(float(np.percentile(L[ici], 60)), 25), 0, 1.7); f = ((((x + y * .15) // pas) % 2 + ((y - x * .15) // pas) % 2) / 2)[..., None]
    p[..., :3] = c * (1 - w[..., None]) + (_rampe(rvb("#FBF0DC"), li) * (1 - f) + _rampe(rvb(rouge), li) * f) * w[..., None]; return Image.fromarray(np.clip(p, 0, 255).astype(np.uint8), "RGBA")


def nappee(nom, haut, c1, pas=26):
    """Une icône dont le bleu devient du vichy : nappee('i:panier', 250, '#B98046')."""
    b = _source(nom); return taille(vichy(recolorier(b, c1, "#F6EAD4"), pas, b), haut / b.height)


def baguette(h, couleur=CROUTE, large=None):
    """Une seule des deux baguettes de l'icône, debout."""
    t = tranche(prendre("i:baguette", angle=49.3, c1=couleur), 181 / 451, 0, 311 / 451, 1); a = np.asarray(t).copy(); H, W = a.shape[:2]; y, x = np.mgrid[0:H, 0:W]
    a[..., 3] = np.where(np.abs(x / W * 2 - 1) ** 2 + np.abs(y / H * 2 - 1) ** 3 <= .93, a[..., 3], 0); t = contourner(Image.fromarray(a, "RGBA"), 2); return taille(t, h / t.height, (large or h * t.width / t.height) / t.width)


def bloc(nom, l, h, c=CALCAIRE):
    """Un bloc de calcaire dressé, en couches comme une croûte."""
    p = prendre(nom, c1=c, c2=c); return strates(taille(p, h / p.height, l / p.width), [c, "#EFE4C8", "#C9A672"], [.17, .10, .04], .014, .06, .6)


def etoile(d, pointes=18, creux=.55, couleur="#CFC8AE", graine=1):
    """Une collerette de feuilles piquantes, vue de face."""
    n = int(d); r = random.Random(graine); g = Image.new("L", (n * 2, n * 2)); P = []
    for i in range(pointes * 2): q = n * (creux if i % 2 else r.uniform(.84, .99)); t = math.pi * i / pointes; P.append((n + q * math.cos(t), n + q * math.sin(t)))
    ImageDraw.Draw(g).polygon(P, fill=255); a = np.asarray(g.resize((n, n), Image.LANCZOS)); y, x = np.mgrid[0:n, 0:n] - n / 2; li = _relief(a > 128, n * .06) * (.92 + .20 * np.cos(pointes * np.arctan2(y, x))) * (1.05 - .25 * (x + y) / n)
    return contourner(Image.fromarray(np.dstack([_rampe(rvb(couleur), np.clip(li, 0, 2)), a]).clip(0, 255).astype(np.uint8), "RGBA"), 2)


def enceinte(d, bois="#A8743C"):
    """Un haut-parleur : un cercle de bois, une membrane creuse, une pastille."""
    n = int(d * 1.7); s = Scene(n, n); s.pose(prendre("i:jeton", large=d, c1="#3B3338", c2=bois), 0, 0, 0)
    return s.pose(boule(d * .64, "#6A5E63", 0).transpose(Image.FLIP_TOP_BOTTOM), 0, d * .485, 0, "centre").pose(boule(d * .28, "#E3CFA2", .9), 0, d * .485, .4, "centre").rendu()


def gland(h):
    n = int(h * 2); s = Scene(n, n); s.pose(prendre("i:oeuf", haut=h * .78, c1="#D39A45", angle=180), 0, 0, 0); c = prendre("i:galette", large=h * .70, c1="#7B5836"); return s.pose(taille(c, .78, 1), 0, h * .52, .3).rendu()


def gros_tronc(h, l, couleur):
    """Le tronc du pommier, ventru : son milieu s'élargit, ses racines restent."""
    a = np.asarray(tronc(h, l, couleur)).astype(np.float32); W = a.shape[1]; X = np.linspace(-1, 1, W); f = (np.sign(X) * np.abs(X) ** 1.55 + 1) / 2 * (W - 1); i = np.clip(np.floor(f).astype(int), 0, W - 2); w = (f - i)[None, :, None]
    return Image.fromarray((a[:, i] * (1 - w) + a[:, i + 1] * w).astype(np.uint8), "RGBA")


def brin(h, fleur=VIOLET, l=None):
    """Un pied de thym en fleur."""
    b = tranche(prendre("perce-pierre-feuille-ciseaux"), y1=.6); b = changer(changer(b, "vert", THYM), "rouge", fleur); return taille(b, h / b.height, (l or h * b.width / b.height) / b.width)


def cadrer(s, modele):
    """Ce qui se suit en file garde le pied de son modèle."""
    o = s.im.crop(s.im.getbbox()) if isinstance(s, Scene) else s; p, b = appui(modele); o.info["pied"] = f"{p / modele.width:.4f} {b / modele.width:.4f}"; return o


# ------------------------------------------------------------------------------------------------ Les obstacles
def _muret(graine, tranches=.3):
    """Des miches rassises montées comme des pierres sèches, sur la forme du muret commun."""
    r = random.Random(graine); s = Scene(1100, 900); bruns = ("#B98548", "#CB9C5C", "#A9743C", "#D3A667", "#C08F52")
    s.pose(teinter(prendre("touffe-herbe", large=250), THYM, .7), 300, 150, 0).pose(teinter(prendre("touffe-herbe", large=190), THYM, .7), 0, -14, 0)
    for k in range(5, -1, -1):
        for g in range(3):
            x, y = 74 * k + 34 * (g % 2) - 6 * g, 34 * k + 16 * (g % 2) + 62 * g; c = r.choice(bruns); e = r.uniform(.94, 1.05)
            if g < 2 and r.random() < tranches: s.pose(tartine(112 * e, 104 * e, c, "#EBD09A", r.randrange(99)), x, y, .42)
            else: s.pose(saupoudrer(prendre(r.choice(("i:pain-rond", "i:pain-rond", "i:galette")), large=148 * e, c1=c), FARINE, .55, k * 3 + g), x, y, .42)
    return s


def muret():
    s = _muret(2); s.pose(brin(74), 168, 62, .2); return cadrer(touffes(s, (-30, 150)), prendre("mur-pierres"))


def muret_nappe():
    """Le même, où sèche une nappe à carreaux."""
    s = _muret(5); t = vichy(prendre("i:tole", large=230, c1="#F6EAD4", angle=12), 19); s.pose(t, 214, 116, .5); return cadrer(touffes(s, (-30, 150)), prendre("mur-pierres"))


def muret_lezarde():
    """Un trou de lézard entre les miches, et du thym qui en sort."""
    s = _muret(9, .12); s.pose(boule(92, "#C9A05E", .1, .9), 170, 112, 0, "centre").pose(boule(72, "#2A1B16", 0, .9), 170, 110, 0, "centre").pose(taille(prendre("i:queue", haut=70, c1="#7F8F3C", c2="#7F8F3C"), 1), 184, 62, .3).pose(brin(92), 20, 212, .3); return cadrer(touffes(s, (-30, 150)), prendre("mur-pierres"))


def dolmen():
    """Deux pierres levées portent une tartine géante, fromage fondu."""
    s = Scene(); s.pose(bloc("i:craie", 132, 226), -96, 0).pose(bloc("i:argile", 124, 216), 96, 2); t = dalle(tartine(350, 410, "#A8662C", graine=3), 56, .50, 96)
    s.pose(t, 0, 160).pose(coulis(330, 128, FROMAGE, .85, 6, 4), 0, 162, .3); return touffes(s, (-112, 112), (74, 92))


def dolmen_sandwich():
    """La table est un sandwich, tenu par son pique à olive."""
    s = Scene(); s.pose(bloc("i:argile", 138, 214), -100, 0).pose(bloc("i:craie", 124, 226), 98, 0); fil(s, [(24, 250), (34, 470)], "#E3C083", 11); s.pose(boule(62, "#8C9A3C", .8), 35, 452, .3, "centre").pose(boule(20, ROUGE, .4), 26, 462, 0, "centre")
    s.pose(saupoudrer(prendre("i:sandwich", large=470, c1="#C98C46", c2="#86A244", angle=-28), FARINE, .5, 2), 0, 164); return touffes(s, (-60, 96), (132, 128))


def dolmen_nappe():
    """Le dolmen du pique-nique : la nappe est mise, il manque les invités."""
    s = Scene(); s.pose(bloc("i:argile", 140, 210), -94, 0).pose(bloc("i:craie", 128, 218), 98, 2); s.pose(dalle(tartine(340, 400, "#A8662C", graine=8), 54, .50, 84), 0, 154)
    s.pose(nappe_table(330, 150, .85), 0, 128, .3).pose(prendre("i:bouteille", haut=150, c1="#7C2B2E", c2=ROUGE), 62, 276, .4).pose(prendre("i:fromage-part", large=104, c1=FROMAGE), -58, 250, .4); return touffes(s, (-124, 100), (112, 116))


def chene():
    """Un chêne ventru : deux haut-parleurs dans le tronc, des glands en clochettes, des antennes de grillon."""
    s = Scene(1000, 1100); s.pose(gros_tronc(300, 340, "#96846F"), 0, 0); f = prendre("i:feuille", haut=108, c1="#64823A", c2="#42592A")
    for k in (-1, 1): fil(s, [(k * 16, 470), (k * 60, 590), (k * 150, 650)], "#5B4632", 9); s.pose(boule(26, ROUGE), k * 152, 650, 0, "centre")
    s.pose(bouquet(f, 560, 330, 54, 5), 0, 206)
    for x, y in ((-190, 300), (-96, 392), (10, 452), (120, 386), (200, 296), (-10, 318)): s.pose(gland(70), x, y, .4)
    s.pose(enceinte(88), 0, 178, .5).pose(enceinte(146), 0, 26, .5); return touffes(s, (-140, 120), (118, 96))


def chene_casque():
    """Le même arbre, un casque sur les oreilles."""
    s = Scene(1000, 1100); s.pose(tronc(290, 300, "#96846F", 4), 0, 0); s.pose(bouquet(prendre("i:feuille", haut=108, c1="#6F8C3E", c2="#4A6230"), 430, 390, 50, 11), 0, 190)
    fil(s, [(-226, 380), (-216, 500), (-150, 596), (0, 640), (150, 596), (216, 500), (226, 380)], ROUGE, 30)
    for k in (-1, 1): s.pose(taille(boule(170, "#3B3338", .2), 1, .5), k * 196, 372, .4, "centre").pose(taille(boule(158, ROUGE, .8), 1, .46), k * 226, 372, .3, "centre")
    for x, y in ((-90, 330), (76, 300), (0, 440)): s.pose(gland(70), x, y, .4)
    return touffes(s, (110, 120))


# ------------------------------------------------------------------------------------------------ Ce qui pousse
def fleurir(s, n, r0, r1, graine=1, d=22, c=VIOLET, y0=0):
    """De petites fleurs au bout des brins, en éventail."""
    r = random.Random(graine)
    for i in range(n): a = math.radians(14 + 152 * (i + r.uniform(.2, .8)) / n); q = r.uniform(r0, r1); s.pose(boule(d * r.uniform(.8, 1.2), c, .5), q * math.cos(a), y0 + q * math.sin(a), .25, "centre")
    return s


def thym_bre():
    """Un thym pas coiffé, avec un épi tout droit."""
    s = Scene(); s.pose(brin(190).rotate(48, Image.BICUBIC, expand=True), -92, 0).pose(brin(190).rotate(-48, Image.BICUBIC, expand=True), 92, 0).pose(brin(320, l=120), 6, 20, .2).pose(brin(210).rotate(22, Image.BICUBIC, expand=True), -44, 0).pose(brin(210).rotate(-22, Image.BICUBIC, expand=True), 48, 0)
    return touffes(fleurir(s.pose(brin(180), 0, 0), 22, 110, 215, 3, 24), (-60, 130), (74, 110))


def thym_caillou():
    """Le même, entre deux cailloux de calcaire."""
    b = changer(changer(changer(prendre("perce-pierre-feuille-ciseaux", haut=290), "gris", CALCAIRE), "vert", THYM), "rouge", VIOLET); s = Scene(); s.pose(brin(170).rotate(38, Image.BICUBIC, expand=True), -70, 60).pose(brin(170).rotate(-38, Image.BICUBIC, expand=True), 70, 60).pose(b, 0, 0); return fleurir(s, 15, 90, 180, 5, 20, y0=90)


def tete(d, e=1): n = int(d * 2.4); s = Scene(n, n); s.pose(lueur(int(d * 1.7), "#FF7A24", .6), 0, d * .5, 0, "centre").pose(etoile(d, 17, .58, "#D6CEB4"), 0, 0, 0); return s.pose(prendre("i:braise", haut=d * .68, c1=BRAISE), 0, d * .18, .5)


def feuilles(s, x, l, *angles):
    """Des feuilles d'argent, longues et dentées, au pied d'un chardon."""
    for a in angles: s.pose(prendre("i:aile", large=l, c1="#B4B892", c2="#E2DCC4", angle=a), x + math.cos(math.radians(a + 41)) * l * .46, 0, .3)
    return s


def chardons():
    """Trois chardons dont les têtes rougeoient comme des braises."""
    s = Scene(); T = "#8E9268"; fil(s, [(0, 0), (-10, 130), (-8, 270)], T, 17); fil(s, [(4, 30), (70, 100), (108, 170)], T, 13); fil(s, [(-4, 20), (-80, 60), (-122, 96)], T, 13); feuilles(s, 0, 170, 112, -10, 78, 26)
    for x, y, d in ((-8, 232, 178), (118, 128, 160), (-128, 44, 150)): s.pose(tete(d).rendu(), x, y, .3)
    return s


def cardabelle():
    """La cardabelle des causses : un soleil d'argent à ras de terre, un cœur de braise."""
    s = Scene(); s.pose(taille(etoile(400, 21, .60, "#A9AE86", 3), .56, 1), 0, 0).pose(taille(etoile(300, 17, .60, "#E6DDC2", 4), .60, 1), 0, 34, .4)
    s.pose(lueur(260, "#FF7A24", .7), 0, 126, 0, "centre").pose(prendre("i:braise", large=150, c1=BRAISE), 0, 72, .4); return s.pose(tete(104).rendu(), 172, 4, .3)


def chardon_flambe():
    """Un grand chardon qui a pris feu, et son petit."""
    s = Scene(); fil(s, [(0, 0), (-12, 90), (4, 190)], "#8E8F6C", 15); fil(s, [(4, 40), (80, 110), (104, 150)], "#8E8F6C", 11)
    feuilles(s, 0, 180, 104, 0); return s.pose(prendre("fx-flamme", haut=150), 2, 280, 0).pose(tete(178).rendu(), 2, 150, .3).pose(tete(104).rendu(), 112, 120, .3)


# ------------------------------------------------------------------------------------------------ Le village
def porte_bleue(h):
    """La porte commune, ses battants peints en bleu, sa pierre en calcaire."""
    p = prendre("porte-salle"); g = Image.new("L", p.size); ImageDraw.Draw(g).polygon([(x * p.width, y * p.height) for x, y in ((.235, .97), (.235, .46), (.27, .37), (.34, .285), (.44, .22), (.54, .185), (.65, .19), (.75, .235), (.82, .31), (.86, .42), (.865, .87), (.70, .91), (.54, .95))], fill=255)
    o = teinter(p, CALCAIRE, .55, .05); o.paste(changer(p, "brun", "#3F7DB6"), (0, 0), Image.composite(g, Image.new("L", p.size), p.getchannel("A"))); return taille(o, h / p.height)


def hutte():
    """Une bergerie ronde qui est une miche : porte bleue, rideau à carreaux, tresse d'ail."""
    s = Scene(1000, 1100); s.pose(teinter(tranche(prendre("puits", large=640), y0=.66), CALCAIRE, .6, .05), 14, 0); s.pose(teinter(tranche(prendre("four-banal", large=560), .40, 0, .64, .22), "#A98258", .5), -150, 452)
    s.pose(saupoudrer(saupoudrer(prendre("i:pain-rond", large=640, c1="#C78B45"), FARINE, .8, 6, 9), FARINE, .55, 2, 3), 0, 78); s.pose(porte_bleue(276), -16, -6)
    s.pose(prendre("i:jeton", large=124, c1="#FFD777", c2="#8A5A30"), 196, 170).pose(tranche(rogner(vichy(prendre("i:jeton", large=124, c1="#F6EAD4", c2="#F6EAD4"), 13), "ellipse", .13, .13, .87, .87), y1=.56), 196, 170 + 124 * .43, .3)
    for i in range(4): s.pose(prendre("i:ail", haut=74, c1="#F7EEDC"), -196 + (i % 2) * 12, 122 + i * 40, .35)
    return s.pose(brin(110), -250, -4, .2).pose(brin(96), 262, -4, .2)


def fontaine():
    """Une fontaine où coule la farine : elle se creuse en puits, avec son jaune d'œuf au milieu."""
    s = Scene(); s.pose(teinter(tranche(prendre("tombe", haut=430), .16, 0, .84, .80), CALCAIRE, .75, .08), 0, 82); s.pose(prendre("i:pain-rond", large=112, c1=CROUTE), 0, 404)
    s.pose(boule(100, "#D6C39C", .2), 0, 336, .4, "centre").pose(boule(62, "#4A3B2C", 0), 0, 332, 0, "centre"); s.pose(teinter(tranche(prendre("cloche-voyage", large=400), y0=.5, y1=.945), CALCAIRE, .55, .05), 0, 0)
    tas, dev = cratere(330, 132, 84, "#FFF8E9", .56, 3, .06, 1.02); s.pose(tas, 0, 44, .3); fil(s, [(0, 330), (0, 190)], "#FFFDF6", 48); s.pose(prendre("fx-farine", haut=120), 0, 176, 0, "centre")
    s.pose(boule(104, "#FFA414", .9, .74), 0, 168, .3, "centre"); return s.pose(dev, 0, 46, 0).pose(prendre("i:farine-tas", large=104, c1=FARINE), -138, -14, .2)


# ------------------------------------------------------------------------------------------------ Les récoltes
def epeautre():
    """Une gerbe d'un autre temps, nouée d'un fil rouge."""
    e = sans(_source("i:epis")); s = Scene()
    for a, x, c in ((74, -92, "#B9802E"), (4, 92, "#B9802E"), (56, -40, "#CE9738"), (22, 44, "#CE9738")): t = recolorier(e, c); t = t.rotate(a, Image.BICUBIC, expand=True); s.pose(taille(t.crop(t.getbbox()), .86), x, 8, .3)
    s.pose(prendre("i:epis", haut=370, c1="#E2AC46", c2=ROUGE, angle=39), 0, 0, .4); return touffes(s, (-70, 110), (76, 90))


def prunellier():
    """Un buisson plein de prunelles qui te regardent."""
    s = Scene(); s.pose(tronc(120, 170, "#4E3B34"), 0, 0).pose(bouquet(prendre("i:feuille", haut=100, c1="#6E8A46", c2="#48602E"), 380, 270, 36, 4), 0, 50)
    for x, y, d in ((-100, 224, 74), (92, 250, 80), (-8, 116, 92)):
        for k in (-1, 1):
            X = x + k * d * .52; s.pose(boule(d, "#FBF4E4", .1), X, y, .4, "centre").pose(boule(d * .66, "#4650A0", 1), X + d * .06, y - d * .05, .2, "centre").pose(boule(d * .26, "#1C1A34", .3), X + d * .07, y - d * .06, 0, "centre")
            for j in (-1, 0, 1): fil(s, [(X + j * d * .26, y + d * .46), (X + j * d * .44, y + d * .72)], "#3A2A2E", 6)
    return s


def coeur_de_sel(h, c):
    """Un cristal taillé en cœur."""
    k = prendre("i:coeur", haut=h, c1=c); g = tranche(recolorier(_source("i:gemme"), c), .10, .06, .90, .94).resize(k.size, Image.LANCZOS); a = np.asarray(g).astype(np.float32).copy(); b = np.asarray(k).astype(np.float32); a[..., :3] = a[..., :3] * .62 + b[..., :3] * .38 + 14; a[..., 3] = b[..., 3]
    return contourner(Image.fromarray(a.clip(0, 255).astype(np.uint8), "RGBA"), 3, "#7A3B34", .8)


def sel_j_aime():
    """Un filon où le sel pousse en cœurs."""
    s = Scene(); s.pose(teinter(prendre("filon-de-craie-dit", large=330), CALCAIRE, .6), 0, 0); s.pose(lueur(360, "#FFC48A", .55), 0, 250, 0, "centre").pose(prendre("i:sel-cristal", large=250, c1="#FBF3EA"), 0, 150)
    s.pose(coeur_de_sel(130, "#F7E3D2").rotate(20, Image.BICUBIC, expand=True), -104, 170).pose(coeur_de_sel(116, "#F6C25E").rotate(-22, Image.BICUBIC, expand=True), 112, 160).pose(coeur_de_sel(214, "#EE6A68"), 4, 190)
    return s.pose(prendre("i:sel-cristal", large=140, c1="#FFFFFF"), 70, -8)


def buis_cotte():
    """Une boule de buis dont les feuilles sont grillées des deux côtés."""
    f = prendre("i:feuille", haut=92, c1="#7C9444", c2="#566B30"); s = Scene(); s.pose(tronc(120, 170, "#8A6B45"), 0, 0); s.pose(bouquet([f, tartine(84, 96, "#B26A2A", "#F1CB82", 2), f, tartine(78, 90, "#C27C36", "#F6D898", 5)], 380, 310, 46, 8, 34), 0, 46)
    return s.pose(prendre("i:miettes", large=150, c1="#D79B4C"), 60, -14, .2)


# ------------------------------------------------------------------------------------------------ Les communs, à ses couleurs
def cloture():
    """La barrière commune, en baguettes."""
    m = prendre("cloture"); s = Scene(m.width + 40, m.height + 80); s.pose(teinter(m, "#A57C4C", .45), 0, 0, 0); W, H = m.size
    for x, y0, y1, l in ((.815, 0, .71, 84), (.635, .09, .79, 60), (.485, .125, .83, 60), (.333, .16, .855, 60), (.152, .085, .895, 84)): s.pose(baguette((y1 - y0) * H, "#C98F48", l), (x - .5) * W, (1 - y1) * H, .4)
    return cadrer(s, m)


def colonne():
    """Une colonne en ruine dont le fût est une pile de miches."""
    m = teinter(prendre("colonne"), CALCAIRE, .35, .05); s = Scene(500, 700); s.pose(tranche(m, y0=.60), 0, 0, 0)
    for i, (x, l) in enumerate(((2, 150), (-6, 144), (7, 140), (-3, 134), (4, 124))): s.pose(saupoudrer(prendre("i:pain-rond", large=l, c1=("#BC7F3E", "#CB9550", "#AE7236")[i % 3]), FARINE, .55, i), x, 104 + i * 45, .45)
    return s.pose(tranche(m, .60, .60, .82, .84), 60, 58, 0)


def torche():
    """Une torche de paille et de fer blond, un bouquet d'épis noué au manche."""
    t = prendre("torche"); y = round(t.height * .355); o = t.copy(); o.paste(teinter(t.crop((0, y, t.width, t.height)), "#C79A5C", .75), (0, y)); s = Scene(300, 500); s.pose(o, 0, 0, 0)
    return s.pose(prendre("i:epis", haut=104, c1="#E2AC46", c2=ROUGE, angle=39), 0, 96, .4)


# ------------------------------------------------------------------------------------------------ Les signes des secrets
def pique_nique():
    """Le panier oublié : nappe à carreaux, saucisson et pain bien dur."""
    s = Scene(); s.pose(baguette(300, "#B8793A").rotate(-34, Image.BICUBIC, expand=True), 96, 70); s.pose(nappee("i:panier", 300, "#B07A44", 24), 0, 0)
    return s.pose(prendre("i:saucisson", haut=120, c1="#A9483C", c2="#E9DFD0"), -112, -26).pose(prendre("i:fromage-part", large=92, c1=FROMAGE), 104, -18)


def gaufre():
    """Un carré de gaufre plein de trous noirs ; au fond d'un seul, une lueur, et une corde qui y descend."""
    n, k = 236, 3; y, x = np.mgrid[0:n, 0:n]; q = n / k; e = q * .17; u, v = np.mod(x, q), np.mod(y, q); trou = (u > e) & (u < q - e) & (v > e) & (v < q - e); g = Image.new("L", (n, n)); ImageDraw.Draw(g).rounded_rectangle((1, 1, n - 2, n - 2), 26, fill=255); a = np.asarray(g)
    li = np.where(trou, .08 + .30 * ((u + v) / q - .35).clip(0, 1), _relief(np.pad(~trou & (a > 128), 2), e * .8)[2:-2, 2:-2] * 1.05) * _grain(n, n, 4, .10); bon = trou & (x // q == 0) & (y // q == 2); c = _rampe(rvb("#DE9A3A"), np.clip(li, 0, 2)); c = np.where(bon[..., None], _rampe(rvb("#FFE068"), np.clip(1.95 - np.hypot(u - q * .5, v - q * .5) / q * 1.5, 0, 2)), c)
    s = Scene(); s.pose(dalle(Image.fromarray(np.dstack([c, a]).clip(0, 255).astype(np.uint8), "RGBA"), 40, .52, 45, "#C07A2C"), 0, 0); s.pose(taille(lueur(150, "#FFE27A", 1), 1.3, .74), 0, 104, 0, "centre").pose(baguette(120, "#C98F48"), -92, 124, .4); fil(s, [(-92, 196), (-50, 176), (-10, 128), (0, 74)], "#F3E3C0", 9)
    return s.pose(prendre("i:meringue", large=84, c1="#FFF6E4"), 104, 108, .3)


RECETTES = {
    "causses-croutes-muret-de-pain-sec": muret, "causses-croutes-dolmen": dolmen, "causses-croutes-chene-hi-fi": chene, "causses-croutes-thym-bre": thym_bre, "causses-croutes-chardons-ardents": chardons,
    "causses-croutes-hutte-a-pain": hutte, "causses-croutes-fontaine-de-farine": fontaine,
    "epeautre-fois": epeautre, "prunellier-de-mes-yeux": prunellier, "filon-de-sel-j-aime": sel_j_aime, "buis-cotte": buis_cotte,
    "causses-croutes-muret-de-pain-sec~2": muret_nappe, "causses-croutes-muret-de-pain-sec~3": muret_lezarde, "causses-croutes-dolmen~2": dolmen_sandwich, "causses-croutes-dolmen~3": dolmen_nappe, "causses-croutes-chene-hi-fi~2": chene_casque,
    "causses-croutes-thym-bre~2": thym_caillou, "causses-croutes-chardons-ardents~2": cardabelle, "causses-croutes-chardons-ardents~3": chardon_flambe,
    "causses-croutes--cloture": cloture, "causses-croutes--colonne": colonne, "causses-croutes--torche": torche,
    "secret-causses-croutes-pique-nique": pique_nique, "secret-causses-croutes-gaufre": gaufre
}
