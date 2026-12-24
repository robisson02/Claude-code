"""La Côte de Bœuf : roche rouge bien persillée, os poli, ficelle de boucher, herbes vertes et gros sel."""
from composer import *
from composer import _bruit, _grain, _lisse, _rampe, _relief, _source, _tsv
from atlas import appui

CHAIR, GRAS, VERT, OS, SEL, FICELLE, RUBAN, BEURRE, MER = "#B03A33", "#F6E0C8", "#6FA04A", "#F4E6CA", "#FFFFFF", "#EFD9AE", "#C8342C", "#FADB6A", "#3F7DB6"


# ------------------------------------------------------------------------------------------------ Les outils du pays
def persiller(im, chair=CHAIR, gras=GRAS, echelle=.055, epais=.17, graine=1, pierre=False):
    """De la viande bien persillée : la roche garde ses bosses, des veines de gras courent dedans. pierre : ne touche ni la mousse ni l'herbe."""
    p = np.asarray(im).astype(np.float32).copy(); c = p[..., :3]; H, W = c.shape[:2]; L = c @ LUM; plein = p[..., 3] > 128; w = np.ones((H, W)) if not pierre else 1 - _lisse(.26, .42, _tsv(c)[1])
    li = np.clip(L / max(float(L[plein & (w > .5)].mean()), 25), 0, 2); g = np.random.default_rng(graine); v = np.zeros((H, W)); t = max(H, W) * echelle
    for k, f in ((1, 1), (.42, .6)):
        n = ndi.gaussian_filter(g.standard_normal((H, W)), (t * k * .8, t * k * 1.25)); e = ndi.gaussian_filter(g.standard_normal((H, W)), t * 1.6); v = np.maximum(v, f * np.exp(-(n / n.std() / (epais * np.clip(.55 + .45 * e / e.std(), .15, 1.5))) ** 2))
    v = np.clip(v * 1.15, 0, 1)[..., None]; o = _rampe(rvb(chair), li) * (1 - v) + _rampe(rvb(gras), np.clip(li * 1.03, 0, 2)) * v; p[..., :3] = c * (1 - w[..., None]) + o * w[..., None]
    return Image.fromarray(np.clip(p, 0, 255).astype(np.uint8), "RGBA")


def roche(points, trou=None, graine=1, rude=.10, **k):
    """Une roche persillée à la forme voulue : le contour (x, y), le pied à y = 0 ; trou : (x, y, rx, ry). À poser à x = 0."""
    X = max(abs(x) for x, _ in points) + 10; Y = max(y for _, y in points) + 10; W, H = int(2 * X), int(Y); g = Image.new("L", (W, H)); d = ImageDraw.Draw(g); d.polygon([(x + X, Y - y) for x, y in points], fill=255)
    if trou: x, y, a, b = trou; d.ellipse((x + X - a, Y - y - b, x + X + a, Y - y + b), fill=0)
    b = ndi.gaussian_filter(np.random.default_rng(graine).standard_normal((H, W)), 7); m = ndi.gaussian_filter(ndi.gaussian_filter(np.asarray(g) / 255., 6) + b / b.std() * rude > .5, .8, output=np.float32); t = np.asarray(tranche(prendre("filon-de-craie-dit"), .24, .12, .78, .70).convert("RGB").resize((W, H), Image.LANCZOS)).astype(np.float32) @ LUM
    li = _relief(np.pad(m > .5, 3), W * .10)[3:-3, 3:-3] * (t / t.mean()) ** 1.5 * _grain(H, W, graine, .10); im = Image.fromarray(np.dstack([np.repeat((li * 105)[..., None], 3, -1), m * 255]).clip(0, 255).astype(np.uint8), "RGBA"); return contourner(persiller(im, graine=graine, **k), 2)


def dalle(im, epais, ecrase=.52, tourne=0, cote="#9A5F2C", arete=False, sur=None):
    """Couche une forme à plat et lui donne de l'épaisseur. arete : deux faces, comme un cube ; sur : ce qu'on fait au flanc avant de poser le dessus."""
    t = im.rotate(tourne, Image.BICUBIC, expand=True); t = taille(t.crop(t.getbbox()), ecrase, 1); a = np.asarray(t)[..., 3] > 128; H, W = a.shape; bas = H - 1 - a[::-1].argmax(0)
    y, x = np.mgrid[0:H + epais, 0:W]; p = (y - bas) / epais; f = a.any(0) & (p > -.15) & (p <= 1); li = (np.where(x < W * .5, 1.05, .74) if arete else 1.14 - .52 * x / W) * (1.06 - .30 * np.clip(p, 0, 1)) * _grain(H + epais, W, 7, .16)
    o = Image.fromarray(np.dstack([_rampe(rvb(cote), np.clip(li, 0, 2)), f * 255.]).clip(0, 255).astype(np.uint8), "RGBA"); o = sur(o, p) if sur else o; o.alpha_composite(t); return contourner(o, 2)


def pave(n, ep, graine=1, barres=5):
    """Un pavé de bœuf en trois quarts : le dessus saisi au gril, les flancs rouges."""
    g = Image.new("L", (n, n)); ImageDraw.Draw(g).rounded_rectangle((1, 1, n - 2, n - 2), n * .15, fill=255); a = np.asarray(g); y, x = np.mgrid[0:n, 0:n]; li = _relief(np.pad(a > 128, 2), n * .09)[2:-2, 2:-2] * _grain(n, n, graine, .18)
    r = np.clip(1.25 - np.abs(np.mod(x / n * barres, 1) - .5) / .13, 0, 1)[..., None] * .82; c = _rampe(rvb("#9C5630"), np.clip(li, 0, 2)) * (1 - r) + _rampe(rvb("#33190F"), np.clip(li, 0, 2)) * r
    return dalle(Image.fromarray(np.dstack([c, a]).clip(0, 255).astype(np.uint8), "RGBA"), ep, .54, 45, "#A0A0A0", True, lambda o, p: persiller(o, graine=graine, echelle=.06))


def grain(d): return prendre("i:glace", large=round(d * 1.4), c1=SEL).crop((round(d * .20), 0, round(d * 1.20), round(d * 1.02)))


def saler(s, *l):
    """Du gros sel : (x, y, taille)…"""
    for i, (x, y, d) in enumerate(l): s.pose(grain(d).rotate((-14, 9, 22, -6)[i % 4], Image.BICUBIC, expand=True), x, y, .3)
    return s


def tas(s, x, y, l):
    """Un petit tas de gros sel."""
    return saler(s, *((x + a * l, y + b * l, k * l) for a, b, k in ((-.30, .12, .38), (.30, .14, .36), (0, .18, .40), (-.13, .40, .36), (.15, .42, .32), (-.36, -.06, .36), (.37, -.04, .34), (.02, -.09, .42))))


def forme(points, couleur, rayon=.10, graine=1, grain=.10):
    """Une matière lisse à la forme voulue : le contour (x, y), le pied à y = 0. À poser à x = 0. couleur : une, ou une image de couleurs (f, u) -> rvb."""
    X = max(abs(x) for x, _ in points) + 6; Y = max(y for _, y in points) + 6; W, H = int(2 * X), int(Y); g = Image.new("L", (2 * W, 2 * H)); ImageDraw.Draw(g).polygon([(2 * (x + X), 2 * (Y - y)) for x, y in points], fill=255); a = np.asarray(g.resize((W, H), Image.LANCZOS))
    li = np.clip(_relief(np.pad(a > 128, 3), W * rayon)[3:-3, 3:-3] * _grain(H, W, graine, grain), 0, 2); c = _rampe(rvb(couleur), li); return contourner(Image.fromarray(np.dstack([c, a]).clip(0, 255).astype(np.uint8), "RGBA"), 2)


def poireau(h, l, graine=1):
    """Un poireau debout : le fût blanc qui verdit, la barbe, et l'éventail des feuilles."""
    s = Scene(900, 900); r = random.Random(graine); W, H = int(l), int(h * .62); y, x = np.mgrid[0:H, 0:W]; u = x / (W / 2) - 1; f = y / H; q = np.abs(u) < .84 + .16 * _lisse(.72, .94, f)
    for a, k, c in ((-.62, .74, "#4C8038"), (.60, .78, "#4C8038"), (-.30, .92, "#5E9440"), (.34, .95, "#5E9440"), (.02, 1.0, "#7DB04A")):
        t = np.linspace(0, 1, 18); cx = a * h * .62 * t ** 1.7; cy = h * k * (t * 1.06 - .16 * t ** 4 * abs(a)); d = l * .36 * (1 - t ** 2.4) * r.uniform(.9, 1.1); s.pose(forme([(X - e, max(0, Y)) for X, Y, e in zip(cx, cy, d)] + [(X + e, max(0, Y)) for X, Y, e in list(zip(cx, cy, d))[::-1]], c, .12, graine), 0, h * .38, .35)
    li = (.58 + .56 * np.sqrt(np.clip(1 - u * u, 0, 1)) - .16 * u) * (1 + .07 * np.sin(u * 17 + 1.2 * _bruit(H, 40, graine)[:, None])) * _grain(H, W, graine, .06); b = _lisse(.10, .55, f)[..., None]; c = _rampe(rvb("#8DBB55"), np.clip(li, 0, 2)) * (1 - b) + _rampe(rvb("#FBF7E4"), np.clip(li, 0, 2)) * b
    m = q & (f < 1 - .07 * u * u) & (f > .03 * u * u); s.pose(contourner(Image.fromarray(np.dstack([c, ndi.gaussian_filter(m.astype(np.float32), .8) * 255]).clip(0, 255).astype(np.uint8), "RGBA"), 2), 0, 0, .35); return s.im.crop(s.im.getbbox())


def debout(nom, angle, haut, c1=None, c2=None, brut=False):
    """Une icône peinte en biais, redressée ; brut : sans son lien bleu."""
    b = _source(nom); b = recolorier(sans(b), c1) if brut else recolorier(b, c1, c2); b = b.rotate(angle, Image.BICUBIC, expand=True); b = b.crop(b.getbbox()); return taille(b, haut / b.height)


def os_debout(h, l=None): o = debout("i:os", 49, h, OS); return taille(o, 1, l / o.width) if l else o


def noeud(l): return taille(tranche(prendre("h:serre-tete-avant", c1=RUBAN, c2=RUBAN), 0, 0, .74, .545), l / 186)


def touffes(s, *l, c=VERT):
    for x, g in l: s.pose(teinter(prendre("touffe-herbe", large=g), c, .6), x, -g * .09, .2)
    return s


def coulis(l, h, couleur, pend=.6, n=5, graine=1):
    """Une nappe fondue vue de trois quarts : une flaque épaisse, et des coulures qui pendent devant."""
    r = random.Random(graine); W, H = int(l), int(h * (1 + pend)); g = Image.new("L", (W * 2, H * 2)); d = ImageDraw.Draw(g); t = np.linspace(0, 2 * math.pi, 90, endpoint=False); q = [.90 + .05 * math.sin(3 * v + graine) + .04 * math.sin(5 * v + 2 * graine) for v in t]
    d.polygon([(W * (1 + q[i] * math.cos(v)), h * (1 + q[i] * math.sin(v))) for i, v in enumerate(t)], fill=255)
    for i in range(n): x = .14 + .72 * (i + r.uniform(.25, .75)) / n; e = W * r.uniform(.03, .05); y = h * (.5 + .42 * math.sqrt(max(0, 1 - (2 * x - 1) ** 2))); d.rounded_rectangle((2 * (x * W - e), h, 2 * (x * W + e), 2 * min(H - 3, y + h * pend * r.uniform(.35, 1))), 2 * e, fill=255)
    a = np.asarray(g.filter(ImageFilter.GaussianBlur(W * .022)).point(lambda v: 255 if v > 128 else 0).filter(ImageFilter.GaussianBlur(1.6)).resize((W, H), Image.LANCZOS)); y, x = np.mgrid[0:H, 0:W]
    li = _relief(np.pad(a > 128, 3), W * .045)[3:-3, 3:-3] * 1.06 * _grain(H, W, graine, .05); e = np.exp(-(((x / W - .30) / .13) ** 2 + ((y / h - .30) / .07) ** 2)) * .6; c = _rampe(rvb(couleur), np.clip(li, 0, 2)); c = c * (1 - e[..., None]) + 255 * e[..., None]
    return contourner(Image.fromarray(np.dstack([c, a]).clip(0, 255).astype(np.uint8), "RGBA"), 2, "#%02X%02X%02X" % tuple(int(v * .36) for v in rvb(couleur)))


def cadrer(s, modele):
    """Ce qui se suit en file garde le pied de son modèle."""
    o = s.im.crop(s.im.getbbox()) if isinstance(s, Scene) else s; p, b = appui(modele); o.info["pied"] = f"{p / modele.width:.4f} {b / modele.width:.4f}"; return o


# ------------------------------------------------------------------------------------------------ Les obstacles
def _aiguille(h, l=1.0, penche=.06):
    """Le contour d'une aiguille à coudre taillée dans la falaise, et son chas."""
    P = [(-80, 0), (-62, .10), (-42, .24), (-44, .42), (-54, .62), (-46, .82), (-20, .95), (8, 1), (36, .95), (54, .82), (58, .62), (44, .42), (40, .24), (60, .10), (82, 0)]
    return [(x * l + y * h * penche, y * h) for x, y in P], (4 * l + .80 * h * penche, .80 * h, 15 * l, .075 * h)


def aiguillette():
    """Une aiguille de roche persillée, enfilée de ficelle à rôti."""
    P, (x, y, a, b) = _aiguille(530); s = Scene(900, 1000); fil(s, [(-150, 0), (-134, 80), (-92, 250), (x - 30, y + 6), (x, y)], FICELLE, 13); s.pose(roche(P, (x, y, a, b), 4), 0, 0); s.pose(teinter(prendre("touffe-herbe", large=104), VERT, .5), 34, 512, .2)
    fil(s, [(x + 2, y - 18), (x + 34, y - 70), (78, 250), (30, 150), (-46, 118)], FICELLE, 13); fil(s, [(-46, 128), (20, 104), (74, 118), (104, 60), (128, 6), (152, -10)], FICELLE, 13)
    tas(s, -80, -4, 128); return saler(touffes(s, (72, 100)), (20, -22, 32))


def aiguillettes():
    """Deux aiguilles qui partagent le même fil."""
    P, t = _aiguille(500, .92, -.05); Q, u = _aiguille(318, .82, .08); s = Scene(900, 1000); s.pose(roche(P, t, 7), -58, 0); s.pose(teinter(prendre("touffe-herbe", large=96), VERT, .5), -84, 484, .2)
    fil(s, [(t[0] - 58, t[1] - 10), (30, 330), (74 + u[0], u[1])], FICELLE, 12, 34); s.pose(roche(Q, u, 9), 74, -8); fil(s, [(74 + u[0], u[1] - 10), (120, 170), (124, 60), (146, -6)], FICELLE, 12); fil(s, [(-104, 250), (-60, 232), (-14, 246)], FICELLE, 12); fil(s, [(-106, 222), (-60, 204), (-12, 220)], FICELLE, 12)
    return touffes(tas(s, 8, -10, 112), (-116, 96))


def brochette():
    """Un piton en brochette : trois pavés, un oignon, un poivron, et la pique qui dépasse."""
    s = Scene(900, 1100); fil(s, [(0, 0), (0, 590)], "#C9CDD4", 15); fil(s, [(math.cos(t) * 30, 616 + math.sin(t) * 30) for t in np.linspace(-1.57, 4.71, 14)], "#C9CDD4", 13); y = 0
    for i, (n, e, g) in enumerate(((150, 74, 3), (0, 0, 0), (140, 70, 5), (0, 0, 1), (128, 66, 8))):
        if n: p = pave(n, e, g, 4); s.pose(p, (-6, 0, 8, 0, -4)[i], y, .5); y += e + n * .30
        else: s.pose(taille(prendre("i:galette", large=170, c1=("#D9A6C4", "#7DB04A")[g]), .60, 1), (4, -6)[g], y, .5); y += 38
    return saler(touffes(s, (-92, 104)), (84, -10, 40), (52, -22, 28))


def bosquet():
    """Un bouquet garni grand comme un bois : laurier, thym, persil, trois poireaux et la ficelle."""
    s = Scene(1000, 1000); s.pose(debout("i:herbes", 66, 370, "#7C9A58", brut=True), -92, 34).pose(debout("i:herbes", 6, 370, "#8DB84A", brut=True), 92, 30).pose(debout("i:herbes", 36, 440, "#4C8038", brut=True), 0, 50, .45)
    for x, h, y, a in ((-62, 330, 6, 5), (62, 320, 8, -5), (0, 370, -8, 0)): s.pose(poireau(h, 74, x + 99).rotate(a, Image.BICUBIC, expand=True), x, y, .45)
    s.pose(prendre("i:cordon", large=250, c1=FICELLE, c2=RUBAN), 0, 6, .45); return touffes(s, (-116, 110), (118, 96))


def bosquet_persil():
    """Un persil en boule sur son fût de poireau, bien ficelé."""
    p = tranche(prendre("persil-tant"), .18, 0, .80, .46); s = Scene(1000, 1000); s.pose(poireau(330, 104, 4), 0, 0); s.pose(bouquet(regler(p, 1.15, 1, 1.05), 420, 290, 34, 6, 60), 0, 176)
    s.pose(debout("i:herbes", 60, 170, "#7C9A58", brut=True), -92, -6).pose(debout("i:herbes", 12, 160, "#4C8038", brut=True), 96, -8); s.pose(prendre("i:cordon", large=180, c1=FICELLE, c2=RUBAN), 0, 10, .45); return s


def pave_sel():
    """Un pavé saisi au gril, une noix de beurre qui fond, du gros sel."""
    s = Scene(); s.pose(pave(226, 112, 2), 0, 0); s.pose(coulis(130, 58, BEURRE, 1.1, 3, 5), -34, 130, .3).pose(prendre("i:caramel", large=104, c1=BEURRE), -22, 188, .35); return saler(s, (72, 206, 40), (104, 178, 30), (40, 236, 32), (50, 152, 34), (-96, 178, 30), (132, -4, 38))


def pave_double():
    """Deux pavés l'un sur l'autre, et un brin de thym."""
    s = Scene(); s.pose(pave(216, 70, 6), 6, 0).pose(pave(170, 62, 9, 4), -14, 104, .5); s.pose(debout("i:herbes", 80, 110, VERT, FICELLE), -10, 226, .35); return saler(s, (56, 232, 34), (34, 196, 30), (112, 122, 34), (-116, 96, 32), (-128, -6, 36))


def pave_fourchette():
    """Quelqu'un a voulu goûter : la fourchette y est restée."""
    s = Scene(); s.pose(pave(218, 104, 11), 0, 0); f = prendre("o:fourchette", haut=330, c1=RUBAN, c2="#E9B23A", angle=170); s.pose(tranche(f, y1=.80), 26, 176, .4); s.pose(coulis(104, 40, "#8E2A22", .3, 2, 8), 22, 150, 0); return saler(touffes(s, (-104, 90)), (-72, 192, 38), (-36, 224, 30), (100, 168, 32), (-46, 150, 30))


# ------------------------------------------------------------------------------------------------ Ce qui pousse
def bouton(d):
    """Un bouton d'os à quatre trous, cousu de fil d'or."""
    n = int(d * 1.6); s = Scene(n, n); s.pose(prendre("i:jeton", large=d, c1="#FBF1DC", c2="#E8CD98"), 0, 0, 0); c = d * .485; e = d * .13
    for i in (-1, 1): fil(s, [(-e, c + e * i), (e, c - e * i)], "#F5B722", d * .075)
    for i in (-1, 1):
        for j in (-1, 1): s.pose(boule(d * .13, "#5A3422", 0), i * e, c + j * e, 0, "centre")
    return s.rendu()


def boutons():
    """Des boutons d'or, mais en os."""
    s = Scene(); touffes(s, (0, 250))
    for x, y, d, r in ((-86, 118, 118, 12), (92, 150, 112, -14), (4, 214, 132, 4), (22, 60, 92, -6)): fil(s, [(x * .15, 0), (x * .5, y * .55), (x, y + 20)], "#5E9440", 13); s.pose(bouton(d).rotate(r, Image.BICUBIC, expand=True), x, y, .35)
    return s.pose(prendre("i:feuille", haut=110, c1="#7DB04A", c2="#4C8038", angle=40), -96, 0, .3).pose(prendre("i:feuille", haut=100, c1="#7DB04A", c2="#4C8038", angle=-60), 92, -4, .3)


def boutons_ras():
    """Les mêmes, à ras d'herbe, cinq d'un coup."""
    s = Scene(); touffes(s, (-90, 220), (90, 220), (0, 240))
    for x, y, d in ((-130, 66, 92), (128, 74, 88), (-58, 112, 100), (62, 120, 104), (0, 34, 112)): s.pose(taille(bouton(d), .8, 1), x, y, .4)
    return s


def galet(l, g): return persiller(boule(l, "#A09A94", .5, .66), graine=g, echelle=.10)


def gras_vier():
    """Des galets persillés comme de petits steaks, tout mouillés."""
    v = lambda l, a, c=CHAIR: prendre("i:viande-tranche", large=l, c1=c, angle=a); s = Scene(); s.pose(galet(170, 3), -110, 60).pose(v(190, 8), 70, 74).pose(v(210, -6), -30, 118, .4).pose(galet(150, 5), 150, 20).pose(v(200, -10, "#C2473C"), -120, -6, .4).pose(v(190, 14), 40, -10, .4)
    return saler(s, (-10, 96, 34), (120, 90, 30), (-40, 10, 32), (150, -16, 34))


def gras_vier_tas():
    """Les mêmes, en petit cairn."""
    v = lambda l, a, c=CHAIR: prendre("i:viande-tranche", large=l, c1=c, angle=a); s = Scene(); s.pose(v(250, 0), 0, 0).pose(galet(150, 8), 128, -14).pose(v(200, 6, "#C2473C"), -14, 76, .5).pose(v(140, -8), 2, 146, .5).pose(galet(110, 6), -132, -10); return saler(s, (60, 118, 30), (-90, 70, 32), (60, -20, 32))


# ------------------------------------------------------------------------------------------------ Le village
def gite():
    """Une demi-noix posée debout sur un muret de bœuf : porte ovale, hublots, cheminée en os, rambarde de corde."""
    s = Scene(1000, 1100); s.pose(prendre("fx-farine", haut=100), 142, 560, 0).pose(os_debout(230), 138, 380, .3); s.pose(debout("i:noix", 48, 590, "#B98650"), 0, 34)
    s.pose(persiller(tranche(prendre("puits", large=560), y0=.70), graine=4, pierre=True), 14, 0, .5); m = prendre("caves-de-roquefort-knox-pied-de-porte"); porte = rogner(tranche(m, .325, .505, .605, .935), "ellipse", 0, 0, 1, 1); s.pose(contourner(taille(porte, 250 / porte.height), 5, "#5A241F"), -18, 26, .4)
    h = changer(prendre("nationale-sept-epices-grand-bouchon"), "rouge", MER); h = rogner(tranche(h, .265, .305, .44, .525), "ellipse", 0, 0, 1, 1)
    for x, y, t in ((-34, 300, 140), (30, 430, 104)): s.pose(contourner(taille(h, t / h.height), 4, "#5A241F"), x, y, .3)
    for k in (-1, 1):
        for x in (150, 262): fil(s, [(k * x, -10), (k * x, 92)], "#8A5A34", 20); s.pose(boule(28, "#A8703F", .4), k * x, 98, .2, "centre")
        fil(s, [(k * 150, 80), (k * 262, 80)], FICELLE, 12, 24)
    return s


def billot():
    """La boîte aux lettres : un billot enrubanné, et un billet doux cloué au hachoir."""
    n = 330; y, x = np.mgrid[0:n, 0:n] / (n / 2) - 1; r = np.hypot(x, y); q = ndi.gaussian_filter(np.random.default_rng(4).standard_normal((n, n)), 16); li = (1 + .10 * np.sin(r * 40 + q / q.std() * 1.1)) * _grain(n, n, 3, .10) * np.where(r > .90, .82, 1.02)
    d = Image.fromarray(np.dstack([_rampe(rvb("#DDAE70"), np.clip(li, 0, 2)), np.clip((1 - r) * n / 2, 0, 1) * 255]).clip(0, 255).astype(np.uint8), "RGBA")
    def cote(o, p):
        a = np.asarray(o).astype(np.float32).copy(); H, W = p.shape; a[..., :3] *= (.80 + .36 * _bruit(W, 9, 5))[None, :, None]; b = ((p > .30) & (p < .66))[..., None]; L = (a[..., :3] @ LUM); a[..., :3] = np.where(b, _rampe(rvb(RUBAN), np.clip(L / 112, 0, 2)), a[..., :3]); return Image.fromarray(a.clip(0, 255).astype(np.uint8), "RGBA")
    s = Scene()
    for a, b in ((-112, 26), (112, 26), (0, -4)): fil(s, [(a, b + 70), (a * 1.08, b)], "#8A5A34", 46)
    s.pose(dalle(d, 108, .42, 0, "#B07A45", sur=cote), 0, 52); s.pose(taille(prendre("i:lettre", large=200, c1="#FFF6E2", c2=RUBAN, angle=-12), .62, 1), -40, 168, .35).pose(taille(prendre("i:coeur", large=66, c1=RUBAN), .8, 1), -42, 206, .3)
    s.pose(prendre("o:hachoir", haut=270, c1="#8E3A2C", c2="#E9B23A", angle=158), 76, 196, .4); return s.pose(noeud(150), -58, 54, .4)


# ------------------------------------------------------------------------------------------------ Les récoltes
def merlan():
    """Un merlan dont le milieu est un rôti ficelé, en plein saut."""
    n = Scene(700, 500); a = prendre("i:arete", large=460, c1="#C3D2DB"); n.pose(a, 0, 100, 0); n.pose(contourner(persiller(boule(250, "#A8A29C", .35, .74), graine=5, echelle=.075), 2), 22, 226, .3, "centre")
    for x in (-52, 8, 68, 118): fil(n, [(x - 6, 136 + abs(x - 22) * .16), (x + 12, 226), (x - 6, 316 - abs(x - 22) * .16)], FICELLE, 10)
    fil(n, [(-96, 232), (30, 244), (142, 230)], FICELLE, 9); p = n.rendu().rotate(-32, Image.BICUBIC, expand=True); s = Scene(); s.pose(prendre("fx-eclabousse", large=380), 20, -10, 0).pose(p, -6, 60, .2)
    e = tranche(prendre("fx-eclabousse", large=380), y0=.60); return s.pose(e, 20, -10, 0)


def monte_au_nez():
    """Un pied de moutarde en fleur, ses gousses pleines de grains d'or."""
    s = Scene(); V = "#5E9440"; fl = prendre("i:fleur", large=66, c1="#FFD52E", c2="#E58E1A")
    for x, y in ((-120, 210), (-50, 290), (40, 320), (120, 240), (0, 200)): fil(s, [(0, 0), (x * .35, y * .5), (x, y)], V, 13)
    for x, a, l in ((-100, 66, 170), (100, -30, 170), (-46, 40, 150), (54, 0, 150)): s.pose(prendre("i:feuille", haut=l, c1="#7DB04A", c2="#4C8038", angle=a), x, 0, .35)
    for x, y, a in ((-150, 116, 96), (140, 128, -4)): s.pose(prendre("i:gousse", large=140, c1="#8DB84A", c2="#F5B722", angle=a), x, y, .35)
    r = random.Random(3)
    for x, y in ((-120, 210), (-50, 290), (40, 320), (120, 240), (0, 200)):
        for i in range(5): t = 1.26 * i + x; s.pose(taille(fl, r.uniform(.8, 1.05)).rotate(r.uniform(0, 70), Image.BICUBIC), x + 34 * math.cos(t), y + 26 * math.sin(t) + 12, .3, "centre")
    return s


def foin_gras():
    """Une botte bien grasse : elle est beurrée, ficelée, et elle brille."""
    m = regler(prendre("meule-paille", large=400), 1.05, 1, 1.1); s = Scene(); s.pose(teinter(m, "#C9B23F", .28), 0, 0); s.pose(coulis(330, 118, "#FFE98E", 1.0, 6, 3), 26, 206, .35).pose(prendre("i:caramel", large=130, c1="#FFE98E"), -50, 356, .35)
    fil(s, [(38, 6), (78, 120), (70, 250), (30, 372)], RUBAN, 12); fil(s, [(118, 24), (160, 140), (148, 270), (106, 380)], RUBAN, 12); s.pose(debout("i:herbes", 40, 130, VERT, FICELLE), 56, 318, .4); return touffes(s, (-116, 110), (110, 90))


def pierre_a_lecher():
    """Un pain de sel rose planté sur son bâton, comme une glace : quelqu'un en a déjà profité."""
    P = [(-112, 0), (-122, 40), (-124, 190), (-112, 262), (-70, 316), (-10, 330), (34, 318), (40, 288), (30, 262), (46, 232), (82, 222), (96, 204), (90, 180), (104, 156), (124, 146), (122, 40), (112, 0)]; s = Scene(); s.pose(forme([(-30, 0), (-32, 150), (32, 150), (30, 0)], "#DDAE70", .14), 6, -10)
    b = roche(P, None, 6, .03, chair="#EE8F7C", gras="#FFF1E6", epais=.26); a = np.asarray(b).astype(np.float32).copy(); H, W = a.shape[:2]; y, x = np.mgrid[0:H, 0:W]; u = x / W - .5; k = _lisse(.24, .34, y / H) * (1 - _lisse(.80, .90, y / H))
    for c in (-.20, .14): d = (u - c) / .07; a[..., :3] *= (1 - k * .34 * np.exp(-(d + .35) ** 2) + k * .26 * np.exp(-(d - .9) ** 2))[..., None]
    s.pose(Image.fromarray(a.clip(0, 255).astype(np.uint8), "RGBA"), 0, 74, .4); s.pose(taille(boule(40, "#FFFFFF", 0), 2.2, .5).rotate(-24, Image.BICUBIC, expand=True).filter(ImageFilter.GaussianBlur(4)), -84, 262, 0, "centre")
    return saler(touffes(s, (-76, 110), (84, 96)), (-34, -14, 40), (44, -20, 34), (74, 0, 26))


# ------------------------------------------------------------------------------------------------ Les communs, à ses couleurs
def haie():
    """Une haie de persil, ficelée comme un rôti."""
    m = regler(changer(prendre("haie"), "vert", "#5F9A34"), 1.02, 1.05, 1.25); s = Scene(m.width + 60, m.height + 100); s.pose(m, 0, 0, 0); W, H = m.size; X = lambda x, y: ((x - .5) * W, (1 - y) * H)
    for t in (.17, .465, .76): x, y = .27 + .72 * t, .54 - .38 * t; fil(s, [X(x, y + .44), X(x, y), X(x - .25, y - .135)], FICELLE, 5)
    fil(s, [X(.02, .66), X(.14, .47), X(.85, .095)], FICELLE, 5); return cadrer(s, m)


def culture():
    """Un carré de moutarde en fleur."""
    m = changer(changer(prendre("culture"), "vert", VERT), "brun", "#9A4A3A"); s = Scene(m.width + 60, m.height + 100); s.pose(m, 0, 0, 0); r = random.Random(5)
    for x, y in ((.165, .33), (.315, .24), (.45, .16), (.59, .09), (.46, .55), (.70, .43)):
        for _ in range(9): s.pose(boule(r.uniform(9, 14), r.choice(("#FFD52E", "#F5B722")), .5), (x - .5 + r.uniform(-.085, .085)) * m.width, (1 - y + r.uniform(-.075, .05)) * m.height, .2, "centre")
    return cadrer(s, m)


def culture_os():
    """Un carré d'os à moelle, repiqués en rang."""
    m = changer(changer(prendre("culture"), "vert", VERT), "brun", "#9A4A3A"); s = Scene(m.width + 60, m.height + 100); s.pose(m, 0, 0, 0); o = os_debout(74, 30)
    for x, y in ((.59, .36), (.45, .43), (.315, .50), (.165, .575)): s.pose(o, (x - .5) * m.width, (1 - y) * m.height, .4)
    return cadrer(s, m)


def cloture():
    """La barrière commune, en os et en bois rouge."""
    m = prendre("cloture"); s = Scene(m.width + 40, m.height + 80); s.pose(changer(m, "brun", "#8E3F34"), 0, 0, 0); W, H = m.size
    for x, y0, y1, l in ((.815, 0, .71, 86), (.635, .09, .79, 64), (.485, .125, .83, 64), (.333, .16, .855, 64), (.152, .085, .895, 86)): s.pose(os_debout((y1 - y0) * H, l), (x - .5) * W, (1 - y1) * H, .4)
    return cadrer(s, m)


def mur(): return persiller(prendre("mur-pierres"), "#A5423A", graine=3, echelle=.045, pierre=True)


def torche():
    """Une torche plantée sur un os à moelle."""
    t = prendre("torche"); s = Scene(300, 500); s.pose(os_debout(218, 66), 0, 0, 0); return s.pose(tranche(t, y1=.44), 2, t.height * .56, .4)


# ------------------------------------------------------------------------------------------------ Le signe du secret
def poele():
    """Une poêle enterrée : seul le manche dépasse d'un tas de galets, sous un rayon de phare."""
    s = Scene(); s.pose(taille(lueur(300, "#FFE9A0", .55), 1.25, 1), 0, 150, 0, "centre"); p = prendre("o:poele", haut=390, c1="#8E3A2C", c2="#E9B23A", angle=170); s.pose(tranche(p, y1=.86), 18, 20); s.pose(taille(prendre("i:sable", large=350, c1="#E2BB88"), .74, 1), 0, -20, .45)
    v = lambda l, a, c=CHAIR: prendre("i:viande-tranche", large=l, c1=c, angle=a); return saler(s.pose(galet(100, 3), -112, -22).pose(v(120, 10), 96, -26, .35).pose(v(104, -8, "#C2473C"), -40, -34, .35), (30, -30, 30), (-66, 40, 28))


RECETTES = {
    "cote-de-boeuf-aiguillette": aiguillette, "cote-de-boeuf-bosquet-garni": bosquet, "cote-de-boeuf-pave-au-gros-sel": pave_sel, "cote-de-boeuf-boutons-d-os": boutons, "cote-de-boeuf-gras-vier": gras_vier,
    "cote-de-boeuf-gite-a-la-noix": gite, "cote-de-boeuf-billot-doux": billot,
    "merlan-du-boucher": merlan, "monte-au-nez": monte_au_nez, "foin-gras": foin_gras, "pierre-a-lecher": pierre_a_lecher,
    "cote-de-boeuf-aiguillette~2": aiguillettes, "cote-de-boeuf-aiguillette~3": brochette, "cote-de-boeuf-bosquet-garni~2": bosquet_persil, "cote-de-boeuf-pave-au-gros-sel~2": pave_double, "cote-de-boeuf-pave-au-gros-sel~3": pave_fourchette,
    "cote-de-boeuf-boutons-d-os~2": boutons_ras, "cote-de-boeuf-gras-vier~2": gras_vier_tas,
    "cote-de-boeuf--haie": haie, "cote-de-boeuf--culture": culture, "cote-de-boeuf--culture~2": culture_os, "cote-de-boeuf--cloture": cloture, "cote-de-boeuf--mur-pierres": mur, "cote-de-boeuf--torche": torche,
    "secret-cote-de-boeuf-poele": poele
}
