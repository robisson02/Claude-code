"""Les Hauts-de-Cuisse : lande de bruyère, granit doré comme une peau rôtie, paille et plumes."""
from composer import *
from composer import _relief, _grain, _rampe

MOUSSE, BRUYERE, ROTI, PAILLE, GRANIT, PLUME, ACCENT, VIEUX = "#6B7F3C", "#8A5F9A", "#BE7A30", "#DDB052", "#D3CCBD", "#F6EEDF", "#E48A32", "#A79F8F"


# ---------------------------------------------------------------------------------------------------------------------
# Les pièces du pays
# ---------------------------------------------------------------------------------------------------------------------
def detourer(im, points, trait=2):
    """Ne garde que l'intérieur d'un polygone (en parts de l'image), avec un trait autour."""
    m = Image.new("L", (im.width * 2, im.height * 2)); ImageDraw.Draw(m).polygon([(x * im.width * 2, y * im.height * 2) for x, y in points], fill=255); a = np.asarray(im).copy()
    a[..., 3] = np.minimum(a[..., 3], np.asarray(m.resize(im.size, Image.LANCZOS))); o = Image.fromarray(a, "RGBA"); o = o.crop(o.getbbox()); return contourner(o, trait) if trait else o


def galber(im, large=None, decale=None):
    """Étire et pousse chaque ligne : [(part de la hauteur, valeur)…]. Un œuf devient une poire, un tronc se penche."""
    a = np.asarray(im).astype(np.float32); H, W = a.shape[:2]; y = np.arange(H) / max(1, H - 1); f = lambda p, d: ndi.gaussian_filter1d(np.interp(y, *zip(*p)), H * .06, mode="nearest") if p else np.full(H, float(d))
    k, d = f(large, 1), f(decale, 0); m = int(max(0, (k.max() - 1) * W / 2) + np.abs(d).max()) + 3; X = np.arange(W + 2 * m)[None] - m - W / 2; sx = (X - d[:, None]) / k[:, None] + W / 2; sy = np.repeat(np.arange(H)[:, None], W + 2 * m, 1)
    al = a[..., 3:] / 255; p = np.dstack([a[..., :3] * al, a[..., 3]]); o = np.dstack([ndi.map_coordinates(p[..., i], [sy, sx], order=1) for i in range(4)]); o[..., :3] /= np.maximum(o[..., 3:] / 255, 1e-3)
    o = Image.fromarray(o.clip(0, 255).astype(np.uint8), "RGBA"); return o.crop(o.getbbox())


def cisailler(im, pente):
    """Un mur vu de trois quarts : chaque colonne descend un peu plus que sa voisine."""
    d = math.ceil(abs(pente) * im.width); return im.transform((im.width, im.height + d), Image.AFFINE, (1, 0, 0, -pente, 1, 0 if pente > 0 else -d), Image.BICUBIC)


def grainer(im, force=.9):
    """Le grain et les creux d'un rocher peint, posés sur une autre forme."""
    t = np.asarray(tranche(prendre("rochers"), .36, .12, .76, .52).convert("L").resize(im.size, Image.LANCZOS)).astype(np.float32) + 12; t = t / ndi.gaussian_filter(t, im.width * .16)
    p = np.asarray(im).astype(np.float32).copy(); p[..., :3] *= np.clip(1 + (t[..., None] - 1) * force, .5, 1.5); return Image.fromarray(p.clip(0, 255).astype(np.uint8), "RGBA")


def planches(n, large, haut, couleur=VIEUX, graine=1):
    """Un pan de bois : n planches de la clôture, serrées l'une contre l'autre."""
    c = prendre("cloture"); l = [tranche(c, .575, .20, .688, .72), tranche(c, .432, .23, .538, .75)]; r = random.Random(graine); o = Image.new("RGBA", (int(large) + 4, int(haut) + 6))
    for i in range(n): p = r.choice(l).resize((round(large / n) + 3, round(haut)), Image.LANCZOS); o.alpha_composite(regler(p, r.uniform(.86, 1.14)), (round(i * large / n), r.randint(0, 5)))
    return contourner(teinter(o, couleur, .55), 2)


def pieu(large, haut, couleur=VIEUX, angle=0):
    p = teinter(tranche(prendre("cloture"), .118, .20, .24, .80).resize((round(large), round(haut)), Image.LANCZOS), couleur, .55); p = contourner(p, 2); return p.rotate(angle, Image.BICUBIC, expand=True) if angle else p


def touffe(large, couleur=MOUSSE, renverse=False):
    t = teinter(prendre("touffe-herbe", large=large), couleur, .8, .08); return t.transpose(Image.FLIP_TOP_BOTTOM) if renverse else t


def sommieres(s, x, y, k=1.0, couleur=BRUYERE, graine=1):
    """Trois touffes de lande au pied : mousse et bruyère."""
    for i, (dx, l, c) in enumerate(((-.40, 118, MOUSSE), (.42, 126, couleur), (.02, 104, couleur if graine % 2 else MOUSSE))): s.pose(touffe(l * k, c), x + dx * 250 * k, y - 10 - 4 * i, .25)
    return s


def bardeaux(large, couleur="#6E6A66", mousse=.20, graine=2):
    """Le toit du puits, moussu."""
    t = detourer(prendre("puits"), [(.13, 0), (.22, 0), (.86, .09), (1, .27), (.97, .31), (.69, .39), (0, .30), (0, .24)]); return taille(napper(teinter(t, couleur, .5), MOUSSE, mousse, .35, graine), large / t.width)


def poule(large, plumage="#EFE3CF", miroir=False):
    """Une poule dodue, endormie : la Poule de Troie, sans ses roues."""
    p = prendre("hauts-de-cuisse-poule-de-troie").copy(); d = ImageDraw.Draw(p); x, y = p.width * .212, p.height * .183; d.ellipse((x - 24, y - 22, x + 24, y + 22), fill=(178, 78, 52, 255)); d.arc((x - 24, y - 26, x + 24, y + 14), 10, 170, fill=(50, 22, 14, 255), width=9)
    bec = detourer(p, [(0, .15), (.13, .15), (.16, .21), (.13, .27), (0, .28)], 0); q = changer(p, "brun", plumage); q.alpha_composite(bec, (0, round(p.height * .165)))
    q = detourer(q, [(.08, .04), (.2, 0), (.33, .02), (.47, .25), (.66, .26), (.9, .02), (1, .1), (.98, .42), (.9, .58), (.76, .66), (.57, .70), (.42, .735), (.25, .71), (.1, .64), (.04, .5), (.06, .4), (.05, .33), (0, .28), (0, .2), (.07, .14)], 4)
    return prendre_taille(q, large, miroir)


def prendre_taille(im, large, miroir=False): im = im.transpose(Image.FLIP_LEFT_RIGHT) if miroir else im; return taille(im, large / im.width)


def plume(haut, angle=0, c1=PLUME, c2=PLUME): return prendre("i:plume", haut=haut, c1=c1, c2=c2, angle=angle)


# ---------------------------------------------------------------------------------------------------------------------
# Obstacles
# ---------------------------------------------------------------------------------------------------------------------
def pilon(large=300, haut=330, os=200, graine=1, peau=ROTI):
    """La chair en bas, l'os de granit qui dépasse : un pilon de poulet, en rocher."""
    s = Scene(); o = grainer(tranche(prendre("i:os", c1=GRANIT, angle=61), y1=.58), .6); s.pose(taille(o, os / o.height), 0, haut * .80)
    c = prendre("i:oeuf", c1=peau, c2="#8F5522"); c = galber(taille(c, haut / c.height, large / c.width), [(0, .50), (.16, .66), (.40, .98), (.75, 1.06), (1, 1.02)]); return s.pose(napper(grainer(c), MOUSSE, .10, 1.2, graine, gouttes=5), 0, -4)


def rocher_pilon(): return sommieres(pilon(), 0, 0)


def rocher_pilon_2():
    """Le même, penché, dressé pour le dimanche : une manchette de papier sur l'os."""
    s = pilon(290, 300, 220, 4, "#C98A3C"); m = tranche(prendre("i:brioche", c1=PLUME, c2=PLUME), 0, .55, 1, 1); s.pose(taille(m, .42), 0, 268, .35); p = Scene(1000, 1100); p.pose(s.rendu().rotate(-13, Image.BICUBIC, expand=True), 34, -26); return sommieres(p, 0, 0, 1.05, graine=2)


def rocher_pilon_3():
    """Deux pilons, un grand et un petit, qui se tiennent chaud."""
    s = Scene(1000, 1100); s.pose(pilon(230, 300, 190, 6, "#A96A2A").rendu().rotate(9, Image.BICUBIC, expand=True), -62, 14); s.pose(pilon(190, 206, 130, 8, "#CF9042").rendu().rotate(-12, Image.BICUBIC, expand=True), 86, -14); return sommieres(s, 6, -2, .95)


def cabane(toit=True):
    """La maison des poules, vide : planches, trou rond, nid de paille, porte qui bâille."""
    s = Scene(760, 760); s.pose(regler(cisailler(planches(2, 92, 190, graine=5), -.42), .70), 104, 0, 0); s.pose(cisailler(planches(5, 236, 172, graine=2), .22), -58, -2, .2)
    s.pose(boule(112, "#2B1D17", 0, 1.10), -74, 38, 0).pose(touffe(104, PAILLE), -74, 44, 0).pose(touffe(112, PAILLE, True), -72, 0, .3)
    s.pose(cisailler(planches(2, 66, 122, "#B98A5A", 7), -.30), -168, 34, .4)
    return s.pose(bardeaux(400), 6, 150, .45) if toit else s


def poule_ailleurs():
    """Un poulailler de guingois sur ses échasses : la poule est ailleurs."""
    s = Scene(); s.pose(pieu(30, 210, "#8E8578", 5), 128, 34).pose(pieu(30, 190, "#8E8578", -7), -150, 40).pose(pieu(34, 200, VIEUX, 8), 34, -6).pose(pieu(34, 190, VIEUX, -4), -92, 14)
    s.pose(cabane().rendu().rotate(5, Image.BICUBIC, expand=True), 0, 148)
    for a, b in (((-150, 196), (-186, -14)), ((-104, 186), (-130, -22))): fil(s, [a, b], "#9A7B55", 11)
    for t in (.14, .32, .74, .92): fil(s, [(-150 - 36 * t, 196 - 210 * t), (-104 - 26 * t, 186 - 208 * t)], "#C0A070", 9)
    s.pose(touffe(110, BRUYERE), 138, -6, .2).pose(touffe(130), 54, -14, .2); return s.pose(plume(66, -60), 14, -20, .2).pose(plume(70, 20), -214, 250, .2)


def poule_ailleurs_2():
    """Un tonneau perché, son trou, sa paille, son chapeau pointu : pigeonnier sans pigeon, poulailler sans poule."""
    s = Scene(); s.pose(pieu(30, 190, "#8E8578", 12), 78, 6).pose(pieu(30, 190, "#8E8578", -12), -78, 6).pose(pieu(46, 200, VIEUX, 3), 0, -8)
    t = teinter(prendre("tonneau", haut=300), VIEUX, .55, .05); s.pose(t, 0, 140); s.pose(boule(118, "#2B1D17", 0, 1.05), -8, 236, 0).pose(touffe(112, PAILLE), -8, 238, 0).pose(touffe(132, PAILLE, True), -4, 196, .35)
    c = detourer(prendre("four-banal"), [(.40, 0), (.64, 0), (.64, .19), (.83, .29), (.83, .33), (.62, .39), (.35, .38), (.2, .33), (.2, .29), (.40, .17)]); s.pose(taille(napper(teinter(c, "#6E6A66", .5), MOUSSE, .16, .5, 3), 1.22), 0, 392, .45)
    s.pose(plume(84, 40), 92, 300, .3).pose(plume(96, -70), -112, -14); return s.pose(touffe(130), 92, -14, .2).pose(touffe(96, BRUYERE), 18, -22, .2)


def mannequin(hans=True, chapeau=True):
    """Un renard de paille en vieux manteau, sur sa croix de bois."""
    s = Scene(); s.pose(pieu(36, 330, "#8A6A48"), 0, -10); s.pose(pieu(28, 450, "#9A7A54", 88), 0, 318, .3, "centre")
    for x, a in ((-122, -22), (122, 22)): s.pose(touffe(96, PAILLE, True).rotate(a, Image.BICUBIC, expand=True), x, 92, .2)
    s.pose(touffe(150, PAILLE, True), 0, 66, .2); s.pose(prendre("i:veste", large=292, c1="#94714A", c2=BRUYERE), 0, 92)
    piece = tranche(prendre("i:tissu", large=74, c1=ACCENT, c2="#FFE2A8"), y1=.74); s.pose(piece, -62, 168, .15).pose(taille(tranche(prendre("i:tissu", large=74, c1=BRUYERE, c2=PLUME), y1=.74), .8), 72, 134, .15); s.pose(touffe(150, PAILLE), 0, 306, .2)
    t = detourer(prendre("m:fennectar"), [(.10, 0), (.17, .03), (.30, .25), (.33, .385), (.43, .35), (.60, .19), (.79, .06), (.77, .32), (.60, .55), (.47, .64), (.40, .69), (.27, .71), (.13, .66), (.06, .57), (.07, .5), (0, .28), (.03, .1)])
    s.pose(taille(teinter(t, "#D97C2C", .45), 1.08), 4, 316)
    return s.pose(prendre("h:chapeau-avant", large=150, c1="#5B4636", c2=ACCENT), 2, 416) if chapeau else s


def epoulevantail():
    """Censé faire fuir les poules : elles dorment dessus."""
    s = mannequin(); s.pose(poule(158), -172, 312).pose(poule(150, "#B4643A", True), 176, 318); return s.pose(touffe(120), -28, -14, .2).pose(touffe(96, BRUYERE), 44, -18, .2)


def epoulevantail_2():
    """Il a perdu la face : son chapeau sert de nid."""
    m = mannequin(chapeau=False); m.pose(poule(150, "#EFE3CF", True), 6, 446).pose(touffe(124, PAILLE), 4, 440, .1); m.pose(prendre("h:chapeau-avant", large=196, c1="#5B4636", c2=ACCENT).transpose(Image.FLIP_TOP_BOTTOM), 4, 392)
    s = Scene(1000, 1100); s.pose(m.rendu().rotate(8, Image.BICUBIC, expand=True), -20, -18); s.pose(poule(150, "#B4643A"), 128, -10); return s.pose(touffe(120), -44, -14, .2)


# ---------------------------------------------------------------------------------------------------------------------
# Ambiances
# ---------------------------------------------------------------------------------------------------------------------
def brins(couleur): b = tranche(prendre("i:epis", c1=couleur, c2=couleur), .27, 0, 1, .62); b = b.rotate(30, Image.BICUBIC, expand=True); return taille(b.crop(b.getbbox()), .62)


def copeau(large, angle=0): return prendre("i:ecorce", large=large, c1="#F7DE8C", angle=angle)


def bruyere(large=430, haut=230, n=15, graine=1, copeaux=((-130, 120, 10), (-30, 190, 80), (80, 150, -30), (150, 78, 40), (-70, 50, -60), (30, 66, 0))):
    """Une touffe de bruyère, et le fromage râpé pris dans ses brins."""
    s = Scene(760, 620); s.pose(touffe(large * .62, "#6A5636"), 0, -10); s.pose(bouquet([brins("#B47CC2"), brins("#9464A4")], large, haut, n, graine, 22, (.8, 1.1), .4), 0, 4)
    for x, y, a in copeaux: s.pose(copeau(96, a), x, y, .45)
    return s


def bruyere_2():
    """La râpe est restée plantée là."""
    s = Scene(760, 700); s.pose(touffe(280, "#6A5636"), 0, -8); s.pose(bouquet([brins("#B47CC2"), brins("#9464A4")], 430, 210, 13, 5, 22, (.8, 1.05), .42), 0, 4)
    s.pose(prendre("o:rape", haut=400, c1=ACCENT, c2=ACCENT, angle=166), 36, 6, .5); s.pose(bouquet([brins("#A56DB4"), brins("#C08FCC")], 330, 74, 7, 8, 24, (.55, .75), .3), -10, -14)
    for x, y, a in ((-120, 96, 20), (-60, 176, 70), (150, 92, -20), (-150, 24, 0), (120, 20, 60)): s.pose(copeau(92, a), x, y, .4)
    return s


def bruyere_3():
    """Une touffe basse, sous une pluie de râpé."""
    s = Scene(760, 520); s.pose(touffe(360, "#6A5636"), 0, -8).pose(bouquet([brins("#AC74BA"), brins("#8D5E9D")], 500, 170, 19, 11, 30, (.7, 1), .4), 0, 0); l = []
    for c, m in (("#FBE59A", 16), ("#F3D272", -14), ("#FFF0BE", 9)): q = Scene(160, 160); fil(q, [(-36, 60), (-8, 60 + m), (12, 60 + m), (38, 60)], c, 13); l.append(q.rendu())
    return s.semer(l, 34, -190, 190, 70, 190, 4, (.8, 1.15), .4, 80)


def houppe(d):
    """Une houppe de coton, ronde et floue."""
    s = Scene(int(d * 3), int(d * 3)); s.pose(boule(d * .86, "#EFE7D6", 0), 0, d, 0, "centre")
    for x, y, k in ((-.16, .14, 1.0), (.24, .02, .9), (.02, -.20, .8)): s.pose(prendre("fx-farine", haut=round(d * k)), d * x, d + d * y, .06, "centre")
    return s.rendu()


def linaigrette():
    """Des houppes de duvet couchées par le vent, et de l'huile qui perle."""
    s = Scene(760, 640); s.pose(touffe(250, "#A0673A"), -10, -8)
    for x0, x1, y1, h in ((-60, -128, 196, 74), (-30, -46, 286, 86), (0, 44, 230, 78), (30, 128, 300, 84), (44, 176, 176, 70), (-10, 6, 150, 64)):
        fil(s, [(x0, 6), ((x0 * 2 + x1) / 3, y1 * .55), (x1, y1)], "#8C6A3C", 8); s.pose(houppe(h), x1 + h * .10, y1 + h * .2, .25, "centre")
    for x, y in ((-96, 150), (18, 200), (166, 236)): s.pose(boule(30, "#EBAA2C", .95, 1.2), x, y, .3)
    return s.pose(touffe(170, MOUSSE), 16, -16, .1)


def linaigrette_2():
    """Un huilier oublié dans la lande : le coton a pris racine dedans."""
    s = Scene(760, 700)
    for x1, y1, h in ((-110, 330, 80), (-30, 392, 88), (66, 350, 80), (120, 268, 70)): fil(s, [(0, 150), (x1 * .4, y1 * .72), (x1, y1)], "#8C6A3C", 8); s.pose(houppe(h), x1 + h * .10, y1 + h * .2, .25, "centre")
    f = tranche(prendre("i:fiole", c1="#E3A62C", c2=BRUYERE), y0=.13); s.pose(taille(f, .74), 0, -6); return s.pose(touffe(150, "#A0673A"), -110, -8, .2).pose(touffe(130, MOUSSE), 104, -14, .2)


# ---------------------------------------------------------------------------------------------------------------------
# Le village
# ---------------------------------------------------------------------------------------------------------------------
def courtepointe(l, h):
    """Un édredon en carreaux qui prend l'air."""
    o = Image.new("RGBA", (l + 2, h)); C = [ACCENT, PLUME, BRUYERE, "#C9543A"]; blanc = Image.new("RGBA", (l // 4 + 2, h), (190, 180, 170, 255))
    for i in range(4): o.paste(strates(blanc, C[i:] + C[:i], .25, .004, 0, 1, i), (i * l // 4, 0))
    a = np.asarray(o).astype(np.float32).copy(); y, x = np.mgrid[0:h, 0:l + 2]; a[..., 3] = np.where(y < h - 10 - 7 * np.sin(x / l * 14), 255, 0); u, v = np.mod(x, l / 4) / (l / 4) - .5, np.mod(y, h / 4) / (h / 4) - .5
    a[..., :3] *= (1.12 - .9 * (u * u + v * v) + .10 * np.sin(x / l * 14))[..., None]; return contourner(Image.fromarray(a.clip(0, 255).astype(np.uint8), "RGBA"), 2)


def toit_de_plumes(s, x, y, demi=205, pente=150, creux=62, haut=118):
    """Un toit pointu de plumes en tuiles : elles partent toutes du faîte (x, y)."""
    for n, t in ((13, .80), (11, .58), (9, .36), (6, .17)):
        for a in sorted((math.radians((i / (n - 1) - .5) * 172) for i in range(n)), key=lambda a: -abs(a)):
            dx, dy = demi * math.sin(a), -(pente + creux * math.cos(a)); i = round(math.degrees(a) * 10); c = (("#D58F4C", PLUME), (PLUME, BRUYERE))[(i // 100 + n) % 2]
            s.pose(plume(haut * (1 if n > 6 else .8), math.degrees(math.atan2(dy, dx)) - 49, *c), x + dx * t, y + dy * t, .4, "centre")
    return s


def nid_douillet():
    """Un gros œuf dans un nid : on y habite. Toit de plumes, porte en coquille, édredon qui prend l'air."""
    s = Scene(1000, 1100); n = teinter(prendre("iles-flottantes-porte-perchoir-a-points"), "#94703F", .6, -.06); bord = [(.93, .27), (.78, .325), (.5, .345), (.28, .325), (.1, .26), (.02, .19)]
    nid = taille(detourer(n, [(.02, .1), (.1, .03), (.5, 0), (.9, .03), (1, .1), (.99, .2)] + bord), 1.28); levre = taille(detourer(n, [(.02, .115), (.25, .105), (.35, .135), (.5, .15), (.65, .135), (.77, .105), (1, .115), (.99, .2)] + bord, 0), 1.28)
    s.pose(nid, 0, 0); s.pose(taille(tranche(prendre("maison-normande"), .627, 0, .765, .205), 1.35).rotate(-8, Image.BICUBIC, expand=True), 118, 478)
    s.pose(prendre("i:oeuf", c1="#EADCC2", c2="#B98B5C", haut=430).resize((370, 430), Image.LANCZOS), 0, 108); x = -58
    s.pose(prendre("i:oeuf", c1="#5A3A22", c2="#5A3A22", haut=214), x, 140, 0).pose(prendre("i:oeuf", c1="#A8602F", c2="#7E4420", haut=194), x, 144, 0).pose(boule(20, "#F2C14A"), x + 44, 222, .3)
    for x, y, d in ((94, 296, 92),): s.pose(lueur(210, "#FFB347", .6), x, y, 0, "centre").pose(boule(d, "#5A3A22", 0), x, y, .2, "centre").pose(boule(d * .8, "#FFB03A", .5), x, y, 0, "centre"); fil(s, [(x - d * .38, y), (x + d * .38, y)], "#5A3A22", 8); fil(s, [(x, y - d * .38), (x, y + d * .38)], "#5A3A22", 8)
    toit_de_plumes(s, 0, 588); s.pose(boule(44, PAILLE, .2), 0, 572, .3); s.pose(levre, 0, 0, .35); r = random.Random(5)
    for i in range(22): x = r.uniform(-215, 215); y = 28 + 70 * (x / 215) ** 2 + r.uniform(0, 92); l = r.uniform(40, 74); p = r.uniform(-.55, .55); fil(s, [(x - l, y - l * p), (x, y + 6), (x + l, y + l * p)], r.choice(("#7A5530", "#A98148", "#5F4226", "#C39A5A")), 9)
    s.pose(cisailler(courtepointe(132, 128), -.16), 158, 66, .4)
    for x, l in ((-176, 110), (-104, 90), (204, 100)): s.pose(touffe(l, BRUYERE), x, 2, .2)
    return s


def coquetier(d, c="#D09A3C"): return detourer(prendre("i:creme-bol", large=d, c1=c, c2=c), [(0, .43), (.1, .53), (.25, .58), (.5, .605), (.75, .58), (.9, .53), (1, .43), (1, 1), (0, 1)])


def oeufs_de_signalisation():
    """Un feu tricolore à trois œufs : à la coque, mollet, dur."""
    s = Scene(); s.pose(pieu(58, 330, "#8A7458"), 0, -10)
    for i in range(6): fil(s, [(-32, 96 + i * 15), (0, 90 + i * 15), (32, 100 + i * 15)], PAILLE, 15)
    s.pose(napper(planches(3, 176, 372, "#8A6B4C", 3), MOUSSE, .05, 1.4, 2), 0, 214)
    for y, c, l in ((452, "#CF3F2A", .35), (336, "#F6A92E", .95), (220, "#97BF6C", .35)):
        s.pose(boule(118, "#3A2A20", 0), 0, y + 4, 0); s.pose(lueur(220, c, l), 0, y + 66, 0, "centre").pose(prendre("i:oeuf", haut=104, c1=c, c2=c), 0, y + 14, .3).pose(coquetier(96), 0, y - 14, .3)
    s.pose(bardeaux(250, "#8C9398", .16, 5), 6, 560, .45); s.pose(plume(80, -20), 112, 500, .3); return s.pose(touffe(140), -30, -16, .2).pose(touffe(110, BRUYERE), 44, -18, .2)


# ---------------------------------------------------------------------------------------------------------------------
# Récoltes
# ---------------------------------------------------------------------------------------------------------------------
def gardons():
    """Trois gardons au bain, dans l'eau brune de la tourbière : une serviette pliée sur la tête, et surtout, du calme."""
    s = Scene(760, 640); p = [detourer(prendre("rochers"), [(.03, .72), (.05, .56), (.12, .45), (.22, .41), (.33, .43), (.43, .52), (.49, .66), (.49, .80), (.43, .90), (.30, .95), (.14, .93), (.05, .86)]), detourer(prendre("cailloux-fougere"), [(.39, .80), (.42, .70), (.50, .63), (.58, .625), (.68, .67), (.75, .78), (.74, .90), (.66, .97), (.5, .97), (.41, .90)])]; c = [taille(p[0], .46), taille(p[1], .62)]
    rond = lambda a, k=1: (206 * math.cos(math.radians(a)), 112 + 92 * math.sin(math.radians(a)) - 34)
    for a in (90, 128, 52, 164, 16): s.pose(c[a % 3 % 2], *rond(a), .3)
    s.pose(flaque(420, "#A5661F", 200), 0, 12, .3); f = teinter(prendre("lieu-de-rendez-vous"), "#C9D0D2", .30); f = changer(f, "vert", ACCENT)
    for im, x, y, k in ((detourer(f, [(.36, .20), (.42, .06), (.52, 0), (.62, .07), (.66, .2), (.67, .58), (.36, .58)]), 0, 120, 1.12), (detourer(f, [(.06, .5), (.05, .36), (.12, .2), (.25, .08), (.33, .2), (.35, .38), (.33, .62), (.12, .62)]), -108, 86, 1.16), (detourer(f, [(.67, .3), (.70, .14), (.76, .07), (.88, .18), (.95, .36), (.95, .6), (.70, .62)]), 108, 84, 1.16)):
        s.pose(taille(im, k), x, y, .2).pose(flaque(96, "#C07E2E", 30), x, y - 10, 0)
    s.pose(prendre("i:tissu", large=70, c1=PLUME, c2=ACCENT), 0, 236, .3)
    for a in (196, 232, 270, 306, 342): s.pose(c[a % 3 % 2], *rond(a), .35)
    return s.pose(plume(70, -20), 60, 44, .2)


def garnir(forme, pieces, n, graine=1, k=(.8, 1.1), tourne=60):
    """Couvre une silhouette de petites pièces qui prennent sa lumière : un buisson taillé."""
    s = Scene(forme.width + 160, forme.height + 160); s.pose(forme, 0, 0, 0); r = random.Random(graine); a = np.asarray(forme).astype(np.float32); L = ndi.gaussian_filter(a[..., :3] @ LUM * a[..., 3] / 255, 9) / np.maximum(ndi.gaussian_filter(a[..., 3] / 255, 9), .05); m = ndi.binary_erosion(a[..., 3] > 128, iterations=6); ys, xs = np.nonzero(m); moyen = L[m].mean(); pts = []
    for _ in range(4000):
        j = r.randrange(len(xs)); q = (int(xs[j]), int(ys[j]))
        if len(pts) < n and all((q[0] - x) ** 2 + (q[1] - y) ** 2 > m.sum() / n * .55 for x, y in pts): pts.append(q)
    for x, y in sorted(pts, key=lambda q: q[1]): s.pose(regler(taille(r.choice(pieces), r.uniform(*k)).rotate(r.uniform(-tourne, tourne), Image.BICUBIC, expand=True), float(np.clip(.35 + .72 * L[y, x] / moyen, .6, 1.3))), x - forme.width / 2, forme.height - y, .35, "centre")
    return s.rendu()


def cane_berge():
    """Un buisson de canneberges qui se prend pour une cane."""
    p = prendre("m:produit-d-appeau"); corps = detourer(p, [(.2, .1), (.27, .02), (.45, 0), (.57, .07), (.6, .2), (.6, .33), (.8, .31), (.9, .17), (1, .32), (1, .6), (.93, .74), (.78, .85), (.5, .9), (.3, .85), (.2, .7), (.18, .5), (.24, .38), (.2, .3)]); corps = taille(teinter(corps, "#4C7436", .9, -.1), 1.75)
    f = prendre("i:feuille", haut=62, c1="#5C8A3A", c2="#35592A"); s = Scene(760, 700); b = garnir(corps, [f, prendre("i:feuille", haut=54, c1="#46742F", c2="#2C4C24")], 74, 3); s.pose(touffe(330, MOUSSE), 10, -10); s.pose(b, 0, 0)
    s.pose(taille(teinter(detourer(p, [(0, .27), (.2, .2), (.36, .30), (.36, .38), (.12, .42), (0, .40)]), "#E08A2A", .5), 1.75), -168, 246, .3).pose(boule(34, "#FFF6E4", .2), -88, 330, 0).pose(boule(22, "#1E1712"), -92, 332, 0)
    for x, y, h in ((-60, 60, 84), (40, 116, 96), (150, 150, 84), (110, 20, 88), (-24, 180, 66), (196, 236, 64)): s.pose(prendre("i:baies", haut=h, c1="#D3172F", c2="#4F7A34"), x, y, .4)
    return s


def houblon():
    """Une liane de houblon qui s'accroche, et de petites fleurs bleues pour qu'on ne l'oublie pas."""
    s = Scene(700, 760); s.pose(prendre("i:branche", haut=470, c1="#8A6238", c2="#6F8E3C", angle=36), 0, -8); fil(s, [(-20, 40), (40, 110), (-26, 190), (34, 270), (-20, 350), (30, 430)], "#6F8E3C", 11)
    for x, y, h, m in ((-88, 220, 158, 0), (92, 262, 150, 1), (74, 84, 168, 0), (-84, 60, 138, 1), (6, 356, 128, 0)): s.pose(prendre("i:houblon", haut=h, c1="#B7C86E", c2="#5E8238", miroir=bool(m)), x, y, .4)
    for x, y, d in ((-128, 372, 62), (110, 420, 54), (142, 214, 58), (-146, 196, 52), (4, 236, 58), (-20, 40, 60), (134, 62, 50)): s.pose(prendre("i:fleur", haut=d, c1="#6FB0E8", c2="#F5C63C"), x, y, .35)
    return s.pose(touffe(180), 0, -14, .2)


def petit_bouleau():
    """Un petit bouleau voûté, casquette et sacoche : il rentre du boulot."""
    s = Scene(760, 800); t = tronc(330, 190, "#EDE6D8"); t = galber(teinter(t, "#F4EFE3", .78, .3), [(0, .42), (.45, .56), (1, 1.05)], [(0, 84), (.35, 34), (.7, 0), (1, 0)]); s.pose(t, 30, -8)
    for i, (x, y) in enumerate(((-30, 76), (16, 108), (-14, 146), (20, 178), (-2, 214), (30, 246), (36, 50))): s.pose(boule(44 - i % 3 * 8, "#2E2830", 0, .34), x, y, 0)
    f = [prendre("i:feuille", haut=112, c1="#F4C445", c2="#C98A26"), prendre("i:feuille", haut=100, c1="#E5A133", c2="#A8691F")]; s.pose(bouquet(f, 420, 280, 30, 4, 50, (.85, 1.1), .3), 66, 212)
    s.pose(prendre("h:casquette-avant", large=250, c1="#94609F", c2="#54406A", angle=-14), 100, 430, .45); fil(s, [(-104, 214), (-70, 292), (-20, 330)], "#7A4A26", 11); s.pose(prendre("i:sacoche", haut=136, c1="#A5642F", c2="#EDBB40"), -112, 92, .4)
    return s.pose(touffe(150), 96, -14, .2).pose(touffe(120, BRUYERE), -40, -18, .2)


# ---------------------------------------------------------------------------------------------------------------------
# Les communs du pays : même forme, même cadrage, autre matière
# ---------------------------------------------------------------------------------------------------------------------
def muret(): return napper(saupoudrer(teinter(prendre("mur-pierres"), "#9C8C7E", .5), "#E0A050", .55, 3), MOUSSE, .16, .5, 4)
def barriere(): return napper(teinter(prendre("cloture"), VIEUX, .6, .05), PAILLE, .10, .7, 6)
def torche(): return changer(changer(prendre("torche"), "gris", "#8E6A44"), "brun", "#8E6A44", .35)


def cloche():
    """Une grosse cloche de basse-cour au bout de sa potence, les pieds dans la tourbière."""
    s = Scene(); s.pose(flaque(310, "#7E93A6", 108), 0, -26, 0); s.pose(pieu(46, 430, "#8A7458", 2), -104, 0).pose(pieu(24, 130, "#7A6448", -44), -50, 350, .2, "centre").pose(pieu(36, 280, "#8A7458", 86), 10, 410, .3, "centre")
    c = detourer(prendre("i:clochette", c1="#E6AC42", c2="#E6AC42"), [(0, .55), (.2, .5), (.36, .41), (.52, .385), (.70, .47), (.80, .6), (.76, 1), (.3, 1), (0, .8)], 0).rotate(29, Image.BICUBIC, expand=True); c = c.crop(c.getbbox())
    fil(s, [(70, 416), (70, 330)], PAILLE, 13); s.pose(taille(c, 214 / c.width), 66, 336 - c.height * 214 / c.width, .35)
    s.pose(prendre("roseaux", haut=200), -146, -6, .2).pose(touffe(130, BRUYERE), 118, -8, .2); return s.pose(plume(74, -50), 16, -22, .2)


Z = "hauts-de-cuisse-"
RECETTES = {
    Z + "rocher-pilon": rocher_pilon, Z + "poule-ailleurs": poule_ailleurs, Z + "epoulevantail": epoulevantail, Z + "bruyere-rapee": bruyere, Z + "linaigrette": linaigrette, Z + "nid-douillet": nid_douillet, Z + "oeufs-de-signalisation": oeufs_de_signalisation,
    "gardons-notre-calme": gardons, "cane-berge": cane_berge, "ne-m-houbliez-pas": houblon, "petit-bouleau": petit_bouleau,
    Z + "rocher-pilon~2": rocher_pilon_2, Z + "rocher-pilon~3": rocher_pilon_3, Z + "poule-ailleurs~2": poule_ailleurs_2, Z + "epoulevantail~2": epoulevantail_2, Z + "bruyere-rapee~2": bruyere_2, Z + "bruyere-rapee~3": bruyere_3, Z + "linaigrette~2": linaigrette_2,
    Z + "-mur-pierres": muret, Z + "-cloture": barriere, Z + "-torche": torche, "secret-hauts-de-cuisse-cloche": cloche
}
