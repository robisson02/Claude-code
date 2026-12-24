#!/usr/bin/env python3
"""Sculpte un objet que la composition ne sait pas faire (une saucière, une théière, un cercle de scones) : des formes pleines décrites par
leur distance, éclairées comme le reste du jeu, puis repeintes au pinceau. Aucun service, aucun crédit.

    im = sculpter(scene, matieres, cadre=(l, h), finesse=…)      rend une image RVBA détourée

`scene(p)` reçoit des points (N, 3) et rend la liste [(distance, nom de matière), …]. Repère : x vers le bas-droite de l'écran, y vers le
bas-gauche, z vers le haut ; l'unité est la case. `matieres[nom](p, n)` rend la couleur de base (N, 3), de 0 à 255 ; ou un dictionnaire :
{ "teinte": fonction ou "#hex", "genre": "mat" | "glace" | "metal" | "creme" | "givre" (la glace, que la lumière traverse) | "lueur" (elle éclaire, rien ne l'ombre), "grain": 0 à 1 }.
"""
import math, os, sys
from multiprocessing import get_context
import numpy as np
from PIL import Image, ImageFilter
from scipy import ndimage as ndi

F = np.float32
S, C = .5, math.cos(math.pi / 6)
DROITE = np.array([1, -1, 0], F) / math.sqrt(2); HAUT = np.array([-S / math.sqrt(2), -S / math.sqrt(2), C], F); VERS = np.array([-C / math.sqrt(2), -C / math.sqrt(2), -S], F)
#: La lumière du jeu vient d'en haut à gauche, un peu devant nous (les ombres partent vers le bas à droite).
SOLEIL = -.62 * DROITE + .62 * HAUT - .52 * VERS; SOLEIL = (SOLEIL / np.linalg.norm(SOLEIL)).astype(F)
CIEL = -.05 * DROITE + .95 * HAUT - .3 * VERS; CIEL = (CIEL / np.linalg.norm(CIEL)).astype(F)
#: Une case mesure 45,25 unités du monde sur le côté ; un objet « d'une case de haut » en fait 64.
UNITE = 32 * math.sqrt(2)

# ---------------------------------------------------------------------------------------------------------------------
# Formes
# ---------------------------------------------------------------------------------------------------------------------
def nrm(v): return np.sqrt(np.einsum("...i,...i->...", v, v))
def boule(p, c, r): return nrm(p - np.asarray(c, F)) - r
def ellipsoide(p, c, r):
    r = np.asarray(r, F); q = p - np.asarray(c, F); k0 = nrm(q / r); k1 = nrm(q / (r * r)); return k0 * (k0 - 1) / np.maximum(k1, 1e-5)
def boite(p, c, b, rond=0.):
    q = np.abs(p - np.asarray(c, F)) - (np.asarray(b, F) - rond); return nrm(np.maximum(q, 0)) + np.minimum(q.max(-1), 0) - rond
def cylindre(p, c, r, h, rond=0.):
    """Debout, de demi-hauteur h."""
    q = p - np.asarray(c, F); a = np.hypot(q[:, 0], q[:, 1]) - r + rond; b = np.abs(q[:, 2]) - h + rond
    return np.minimum(np.maximum(a, b), 0) + np.hypot(np.maximum(a, 0), np.maximum(b, 0)) - rond
def capsule(p, a, b, r, r2=None):
    a, b = np.asarray(a, F), np.asarray(b, F); ab = b - a; t = np.clip((p - a) @ ab / float(ab @ ab), 0, 1); return nrm(p - a - t[:, None] * ab) - (r if r2 is None else r + (r2 - r) * t)
def boyau(p, pts, r):
    """Une chaîne de capsules : anse, bec, ficelle. r : un nombre, ou un par point."""
    rs = r if isinstance(r, (list, tuple)) else [r] * len(pts); d = None
    for k in range(len(pts) - 1): e = capsule(p, pts[k], pts[k + 1], rs[k], rs[k + 1]); d = e if d is None else np.minimum(d, e)
    return d
def arrondie(pts, n=6):
    """Points d'une courbe souple qui passe par pts."""
    P = np.asarray(pts, float); o = []
    for k in range(len(P) - 1):
        a, b, c, d = P[max(0, k - 1)], P[k], P[k + 1], P[min(len(P) - 1, k + 2)]
        for j in range(n): t = j / n; o.append(.5 * (2 * b + (c - a) * t + (2 * a - 5 * b + 4 * c - d) * t * t + (3 * b - a - 3 * c + d) * t ** 3))
    return [list(q) for q in o] + [list(P[-1])]
def tore(p, c, R, r, axe=2):
    q = p - np.asarray(c, F); i, j = [k for k in range(3) if k != axe]; return np.hypot(np.hypot(q[:, i], q[:, j]) - R, q[:, axe]) - r
def polygone(x, y, pts):
    """Distance signée à un polygone du plan."""
    n = len(pts); d = (x - pts[0][0]) ** 2 + (y - pts[0][1]) ** 2; s = np.ones_like(x)
    for i in range(n):
        (ax, ay), (bx, by) = pts[i], pts[i - 1]; ex, ey = bx - ax, by - ay; wx, wy = x - ax, y - ay; t = np.clip((wx * ex + wy * ey) / (ex * ex + ey * ey), 0, 1)
        d = np.minimum(d, (wx - ex * t) ** 2 + (wy - ey * t) ** 2); c1 = y >= ay; c2 = y < by; c3 = ex * wy > ey * wx
        s = np.where((c1 & c2 & c3) | (~c1 & ~c2 & ~c3), -s, s)
    return s * np.sqrt(d)
def revolution(p, c, profil):
    """Un profil [(rayon, hauteur), …] tourné autour de la verticale."""
    q = p - np.asarray(c, F); return polygone(np.hypot(q[:, 0], q[:, 1]), q[:, 2], profil)
def extrusion(p, c, a, b, pts, demi, rond=0.):
    """Un polygone du plan (a, b), épaissi de part et d'autre."""
    a, b = np.asarray(a, F), np.asarray(b, F); n = np.cross(a, b); q = p - np.asarray(c, F); d = polygone(q @ a, q @ b, pts) + rond; w = np.abs(q @ n) - demi + rond
    return np.minimum(np.maximum(d, w), 0) + np.hypot(np.maximum(d, 0), np.maximum(w, 0)) - rond
def unir(*d): return np.minimum.reduce(d)
def fondre(a, b, k): h = np.clip(.5 + .5 * (b - a) / k, 0, 1); return b + (a - b) * h - k * h * (1 - h)
def oter(a, b, k=0.):
    if not k: return np.maximum(a, -b)
    h = np.clip(.5 - .5 * (a + b) / k, 0, 1); return a + (-b - a) * h + k * h * (1 - h)
def tourner(p, angle, c=(0, 0, 0), axe=2):
    """Le point vu par un objet tourné de `angle` degrés autour d'un axe qui passe par c."""
    a = math.radians(-angle); c = np.asarray(c, F); q = p - c; i, j = [(1, 2), (2, 0), (0, 1)][axe]; o = q.copy(); o[:, i] = q[:, i] * math.cos(a) - q[:, j] * math.sin(a); o[:, j] = q[:, i] * math.sin(a) + q[:, j] * math.cos(a); return o + c

def pivoter(p, angle, c, axe):
    """Comme `tourner`, autour d'un axe quelconque."""
    k = np.asarray(axe, F); k = k / np.linalg.norm(k); a = math.radians(-angle); c = np.asarray(c, F); q = p - c; return q * math.cos(a) + np.cross(k, q).astype(F) * math.sin(a) + (q @ k)[:, None] * k * (1 - math.cos(a)) + c

# ---------------------------------------------------------------------------------------------------------------------
# Bruits et teintes
# ---------------------------------------------------------------------------------------------------------------------
_G = np.random.default_rng(7).random((64, 64, 64), F)
def bruit(p, f=1., graine=0):
    """Bruit doux, de 0 à 1."""
    q = p * f + graine * 7.31; i = np.floor(q).astype(np.int32); t = (q - i).astype(F); t = t * t * (3 - 2 * t); o = 0
    for a in (0, 1):
        for b in (0, 1):
            for c in (0, 1): o = o + _G[(i[:, 0] + a) & 63, (i[:, 1] + b) & 63, (i[:, 2] + c) & 63] * ((t[:, 0] if a else 1 - t[:, 0]) * (t[:, 1] if b else 1 - t[:, 1]) * (t[:, 2] if c else 1 - t[:, 2]))
    return o
def nuages(p, f=1., n=3, graine=0): return sum(bruit(p, f * 2 ** k, graine + k) * .55 ** k for k in range(n)) / sum(.55 ** k for k in range(n))
def grains(p, f, graine=0, part=1.):
    """Des grains semés dans la masse : (distance au plus proche, son numéro au hasard de 0 à 1)."""
    q = p * f + graine * 3.7; i = np.floor(q).astype(np.int32); d = np.full(len(p), 9, F); num = np.zeros(len(p), F)
    for a in (-1, 0, 1):
        for b in (-1, 0, 1):
            for c in (-1, 0, 1):
                j = i + (a, b, c); x, y, z = j[:, 0] & 63, j[:, 1] & 63, j[:, 2] & 63; r = _G[x, y, z]; o = np.stack([_G[y, z, x], _G[z, x, y], _G[x, z, y]], -1); e = nrm(j + o - q); ok = (r < part) & (e < d); d = np.where(ok, e, d); num = np.where(ok, _G[z, y, x], num)
    return d / f, num
def semer(p, corps, f, r, sort=.4, graine=0, part=1.):
    """Des raisins dans la pâte : des grains de rayon r qui dépassent de la surface d'une part `sort` de leur rayon."""
    pres = np.abs(corps) < r * 3; d = np.abs(corps) + r
    if pres.any(): g, _ = grains(p[pres], f, graine, part); d[pres] = np.maximum(g - r, corps[pres] - r * sort)
    return d
def rugueux(p, d, creux, f, n=2, graine=0):
    """La forme d, bosselée d'un bruit de hauteur `creux` (calculé seulement tout près d'elle)."""
    o = d - creux * .5; m = np.abs(o) < creux * 1.5
    if m.any(): o[m] = d[m] - creux * nuages(p[m], f, n, graine)
    return o
def hexa(h): return np.array([int(h.lstrip("#")[i:i + 2], 16) for i in (0, 2, 4)], F)
def meler(a, b, t): t = np.clip(t, 0, 1)[..., None]; return a * (1 - t) + b * t
def pas(a, b, x): t = np.clip((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t)

# ---------------------------------------------------------------------------------------------------------------------
# Lumière
# ---------------------------------------------------------------------------------------------------------------------
LUM = np.array([.3, .59, .11], F)
def _peindre(c, l):
    """La couleur c sous une lumière l de 0 à 2 : l'ombre garde de la couleur et tire vers le brun, la lumière vers la crème."""
    c = c / 255; k = np.clip(l, 1e-3, 1)[..., None] ** .92; ombre = np.array([1, .93, .9], F) ** (np.clip(1 - l, 0, 1)[..., None] * 2.2); bas = c * k * ombre; q = np.clip(l - 1, 0, 1.2)[..., None] * .55
    return np.where(l[..., None] < 1, bas, c + (np.array([1, .97, .88], F) - c) * q) * 255
_METAL = [(-1, (150, 128, 96)), (-.62, (214, 196, 156)), (-.30, (250, 238, 206)), (-.12, (236, 226, 204)), (-.03, (84, 84, 104)), (.10, (74, 80, 104)), (.24, (142, 152, 178)), (.46, (196, 206, 224)), (.70, (236, 242, 250)), (1, (255, 255, 253))]
def _metal(r, teinte):
    h = r[:, 2]; x = [a for a, _ in _METAL]; o = np.stack([np.interp(h, x, [c[k] for _, c in _METAL]) for k in range(3)], -1).astype(F); return o * (.25 + .75 * teinte / 255 * 1.12)

def _rendre(args):
    scene, matieres, u, v, tmax = args
    n = len(u); O = (u[:, None] * DROITE + v[:, None] * HAUT - VERS * tmax / 2).astype(F); t = np.zeros(n, F); vif = np.arange(n); touche = np.zeros(n, bool)
    dist = lambda p: np.minimum.reduce([d for d, _ in scene(p)])
    for _ in range(110):
        if not len(vif): break
        d = dist(O[vif] + VERS * t[vif, None]); t[vif] += np.maximum(d, .0012) * .82; fini = d < .0016; touche[vif[fini]] = True; vif = vif[~fini & (t[vif] < tmax)]
    ici = np.flatnonzero(touche); o = np.zeros((n, 4), F); prof = np.full(n, 99, F); normale = np.zeros((n, 3), F); num = np.full(n, -1, np.int16)
    if not len(ici): return o, prof, normale, num
    P = O[ici] + VERS * t[ici, None]; e = .0022; K = np.array([[1, -1, -1], [-1, -1, 1], [-1, 1, -1], [1, 1, 1]], F)
    N = sum(k * dist(P + e * k)[:, None] for k in K); N /= np.maximum(nrm(N), 1e-6)[:, None]
    tous = scene(P); D = np.stack([d for d, _ in tous], -1); q = D.argmin(-1); noms = [m for _, m in tous]
    # Creux (occlusion) et ombre portée douce
    ao = np.zeros(len(P), F); s = 1.
    for k in range(1, 6): h = .025 * k * k * .55 + .01; ao += (h - dist(P + N * h)) * s; s *= .72
    ao = np.clip(1 - 3.1 * ao, .12, 1); om = np.ones(len(P), F); w = np.full(len(P), .03, F); va = np.arange(len(P))
    for _ in range(26):
        if not len(va): break
        d = dist(P[va] + N[va] * .012 + SOLEIL * w[va, None]); om[va] = np.minimum(om[va], np.clip(.5 + 9 * d / w[va], 0, 1)); w[va] += np.clip(d, .02, .14); va = va[(w[va] < 1.7) & (om[va] > .02)]
    coul = np.zeros((len(P), 3), F); idn = np.zeros(len(P), np.int16)
    for nom in dict.fromkeys(noms):
        m = np.isin(q, [k for k, x in enumerate(noms) if x == nom]); idn[m] = list(dict.fromkeys(noms)).index(nom)
        if not m.any(): continue
        f = matieres[nom]; f = f if isinstance(f, dict) else {"teinte": f}; g = f.get("genre", "mat"); p, nn = P[m], N[m].copy(); a = f["teinte"]; c = np.broadcast_to(hexa(a), p.shape).copy() if isinstance(a, str) else np.asarray(a(p, nn), F)
        gr = f.get("grain", .35)
        if gr: nn += gr * .5 * (np.stack([bruit(p, 26, 3), bruit(p, 26, 5), bruit(p, 26, 9)], -1) - .5); nn /= nrm(nn)[:, None]
        dif = nn @ SOLEIL; enroule = {"creme": .45, "mat": .22, "glace": .2, "metal": .3, "lueur": 1, "givre": .6}[g]; dif = np.clip((dif + enroule) / (1 + enroule), 0, 1); ci = .5 + .5 * nn @ CIEL
        l = ({'givre': .62}.get(g, .43) * ci + .98 * dif * (.32 + .68 * om[m])) * (.50 + .50 * ao[m]) * 1.10; r = VERS - 2 * (nn @ VERS)[:, None] * nn; sp = np.clip(r @ SOLEIL, 0, 1)
        if g == "lueur": x = c
        elif g == "metal":
            x = _metal(r + .1 * (np.stack([bruit(p, 5, 2)] * 3, -1) - .5), c) * np.clip(.30 + .78 * l, 0, 1.15)[:, None]; x += 255 * (.9 * sp ** 40 * om[m])[:, None]
        else:
            x = _peindre(c, l)
            if g in ("glace", "givre"): x += (255 - x) * np.clip(.85 * pas(.86, .97, sp) * om[m] + .20 * pas(.35, .9, sp), 0, 1)[:, None]
            if g == "creme": x += (np.array([255, 250, 232], F) - x) * np.clip(.5 * sp ** 14 * om[m], 0, 1)[:, None]
        bord = np.clip(1 + nn @ VERS, 0, 1); x *= (1 - .38 * bord ** 3)[:, None]; coul[m] = x
    o[ici, :3] = np.clip(coul, 0, 255); o[ici, 3] = 255; prof[ici] = t[ici]; normale[ici] = N; num[ici] = idn
    return o, prof, normale, num

# ---------------------------------------------------------------------------------------------------------------------
# Peinture
# ---------------------------------------------------------------------------------------------------------------------
def _kuwahara(a, r):
    """Des touches de pinceau : chaque point prend la moyenne du quartier le plus uni autour de lui."""
    al = a[..., 3:] / 255; c = a[..., :3] * al; k = r + 1; moy, var = [], []; g = np.concatenate([c, al], -1); l = (a[..., :3] @ LUM)[..., None] * al
    for dy, dx in ((-r, -r), (-r, 0), (0, -r), (0, 0)):
        f = lambda z: ndi.uniform_filter(z, (k, k, 1), origin=(-(dy + r // 2 + r % 2) if dy else -(r // 2), -(dx + r // 2 + r % 2) if dx else -(r // 2), 0), mode="nearest")
        m = f(g); w = np.maximum(m[..., 3:], 1e-3); lm = f(l) / w; moy.append(m[..., :3] / w); var.append(f(l * l / np.maximum(al, 1e-3)) / w - lm * lm)
    q = np.argmin(np.concatenate(var, -1), -1); o = np.take_along_axis(np.stack(moy, -2), q[..., None, None], -2)[..., 0, :]; return np.concatenate([o, a[..., 3:]], -1)

def sculpter(scene, matieres, cadre, haut_px, finesse=2., profondeur=8., centre=(0., 0.), trait=1.6, touche=3, coeurs=4):
    """`cadre` : (largeur, hauteur) vues, en cases ; `centre` : milieu du cadre sur l'écran ; `haut_px` : hauteur rendue du cadre, en pixels."""
    k = haut_px * finesse / cadre[1]; W, H = int(round(cadre[0] * k)), int(round(cadre[1] * k)); x = (np.arange(W) + .5) / k - cadre[0] / 2 + centre[0]; y = cadre[1] / 2 - (np.arange(H) + .5) / k + centre[1]; X, Y = np.meshgrid(x.astype(F), y.astype(F)); X, Y = X.ravel(), Y.ravel()
    lots = np.array_split(np.arange(len(X)), max(1, len(X) // 60000)); travaux = [(scene, matieres, X[i], Y[i], profondeur) for i in lots]
    if coeurs > 1 and len(lots) > 1:
        global _T; _T = travaux
        with get_context("fork").Pool(coeurs) as b: r = b.map(_lot, range(len(travaux)), chunksize=1)
    else: r = [_rendre(t) for t in travaux]
    a = np.concatenate([z[0] for z in r]).reshape(H, W, 4); prof = np.concatenate([z[1] for z in r]).reshape(H, W); nor = np.concatenate([z[2] for z in r]).reshape(H, W, 3); num = np.concatenate([z[3] for z in r]).reshape(H, W)
    f = max(1, int(round(touche * finesse / 2)))
    # Le pinceau tremble un peu, puis peint par touches
    g = np.random.default_rng(3); dx, dy = [ndi.gaussian_filter(g.standard_normal((H, W)), 5 * finesse) * 9 * finesse * finesse for _ in range(2)]; yy, xx = np.mgrid[0:H, 0:W]
    a = np.stack([ndi.map_coordinates(a[..., c], [yy + dy, xx + dx], order=1, mode="nearest") for c in range(4)], -1); b = _kuwahara(a, f + 1); a[..., :3] = .72 * b[..., :3] + .28 * a[..., :3]
    # Un trait sombre là où la forme se détache : bords, plis, changement de matière
    saut = np.zeros((H, W), F)
    for d in (1, max(1, int(round(finesse * trait * .6)))):
        for ax in (0, 1):
            for s in (d, -d): saut = np.maximum(saut, np.clip((np.roll(prof, s, ax) - prof) * 7 - .5, 0, 1) * (prof < 90)); saut = np.maximum(saut, .62 * (np.roll(num, s, ax) != num) * (num >= 0) * (np.roll(num, s, ax) >= 0))
            saut = np.maximum(saut, np.clip((1 - np.einsum("...i,...i->...", nor, np.roll(nor, d, ax))) * 1.5 - .55, 0, .7) * (num >= 0) * (np.roll(num, d, ax) >= 0))
    al = a[..., 3] / 255; dehors = ndi.gaussian_filter(al, finesse * trait * .75); lis = np.clip(ndi.gaussian_filter(saut, .55 * finesse) * 1.25, 0, 1)
    a[..., :3] = a[..., :3] * (1 - .80 * lis[..., None]) + np.array([34, 20, 14], F) * .80 * lis[..., None]
    cerne = np.clip(dehors * 2.6, 0, 1); A = np.maximum(al, cerne); a[..., :3] = a[..., :3] * al[..., None] + np.array([32, 19, 13], F) * (1 - al[..., None]); a[..., 3] = A * 255
    # Un grain de toile
    a[..., :3] = np.clip(a[..., :3] * (1 + .05 * ndi.gaussian_filter(g.standard_normal((H, W)), .7 * finesse / 2)[..., None]), 0, 255)
    im = Image.fromarray(a.astype(np.uint8), "RGBA"); p = im.convert("RGBa").resize((round(W / finesse), round(H / finesse)), Image.LANCZOS).convert("RGBA"); p = p.filter(ImageFilter.UnsharpMask(1.1, 55, 2)); z = p.getbbox() or (0, 0, *p.size); o = p.crop(z); o.info["k"] = k / finesse; o.info["coin"] = (centre[0] - cadre[0] / 2 + z[0] * finesse / k, centre[1] + cadre[1] / 2 - z[1] * finesse / k); return o
def _lot(i): return _rendre(_T[i])

def ecume(im, r, centre=(0., 0.), couleurs=("#FFF9E2", "#A87C34"), remous=None):
    """Au ras de l'eau : une ombre sous l'objet et deux rides claires, au rayon r (en cases), autour du point `centre` du sol.
    `remous` : (creux, crête), et c'est un tourbillon de ces deux couleurs."""
    x0, x1, y0, y1 = im.info["cadre"]; k = im.info["k"]; c = np.array([*centre, 0], F); cx, cy = float(c @ DROITE), float(c @ HAUT); g = r * 1.36; gauche, haut = im.info["coin"]; W0, H0 = im.size
    X0, X1 = min(gauche, cx - g), max(gauche + W0 / k, cx + g); Y0, Y1 = min(haut - H0 / k, cy - g * .5), haut; W, H = int((X1 - X0) * k) + 2, int((Y1 - Y0) * k) + 2; f = 2
    xx, yy = np.meshgrid(X0 + (np.arange(W * f) + .5) / (k * f), Y1 - (np.arange(H * f) + .5) / (k * f)); a = np.arctan2((yy - cy) * 2, xx - cx); d = np.hypot(xx - cx, (yy - cy) * 2) / r; d = d - .035 * np.sin(5 * a + 1) - .025 * np.sin(8 * a + 3)
    fin = lambda q, e: np.clip(1 - np.abs(d - q) / e, 0, 1) ** 1.5; clair = np.maximum(.85 * fin(1.02, .10) * (.75 + .25 * np.sin(3 * a)), .5 * fin(1.24, .07) * np.clip(np.sin(2 * a + 1.2) + .5, 0, 1)); sombre = .34 * np.clip(1.06 - d, 0, .5) / .5
    if remous:
        s = .5 + .5 * np.sin(2 * a + 9.5 * np.maximum(d, 0) ** .8); m = np.clip((1.12 - d) / .30, 0, 1); m = m * m * (3 - 2 * m); q = np.clip((s - .62) / .22, 0, 1) * np.clip(d * 3 - .3, 0, 1) * .75; clair, sombre = m * q, m * (1 - q)
        couleurs = (remous[1], remous[0])
    al = clair + sombre * (1 - clair) if not remous else np.clip(clair + sombre, 0, 1); col = (hexa(couleurs[0]) * clair[..., None] + hexa(couleurs[1]) * (sombre * (1 - clair) if not remous else sombre)[..., None]) / np.maximum(al, 1e-3)[..., None]
    o = Image.fromarray(np.dstack([np.clip(col, 0, 255), np.clip(al, 0, 1) * 255]).astype(np.uint8), "RGBA").convert("RGBa").resize((W, H), Image.LANCZOS).convert("RGBA"); o.alpha_composite(im, (round((gauche - X0) * k), round((Y1 - haut) * k))); return o

def tailler(scene, matieres, haut, large=6., centre=(0., 1.), **o):
    """Comme `sculpter`, mais cadre l'objet tout seul : `haut` est sa hauteur en pixels. Le cadre trouvé est rangé dans `image.info["cadre"]`."""
    n = 150; x = np.linspace(-large / 2, large / 2, n, dtype=F); X, Y = np.meshgrid(x + centre[0], x + centre[1]); a = _rendre((scene, matieres, X.ravel(), Y.ravel(), 10.))[0][:, 3].reshape(n, n) > 0
    j, i = np.where(a); e = large / n; x0, x1, y0, y1 = X[0, i.min()] - e, X[0, i.max()] + e, Y[j.min(), 0] - e, Y[j.max(), 0] + e
    im = sculpter(scene, matieres, (x1 - x0, y1 - y0), haut, centre=((x0 + x1) / 2, (y0 + y1) / 2), **o); im.info["cadre"] = (x0, x1, y0, y1); return im
