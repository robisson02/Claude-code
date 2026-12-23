#!/usr/bin/env python3
"""Rend une texture de sol répétable sans couture, et la réduit.

    sols.py entrée.png sortie.webp [--cote 512] [--droit] [--sans-couture] [--platir 0.7]

La couture suit le chemin où les deux bords se ressemblent le plus (découpe d'erreur minimale), puis elle est
adoucie : on ne voit ni ligne droite ni flou. `--droit` : motif régulier déjà juste (carreaux), on ne coud pas.
"""
import argparse, sys
import numpy as np
from PIL import Image
from scipy import ndimage as ndi


def aplatir(a, force):
    """Retire les grandes taches claires ou sombres, qui se verraient à la répétition."""
    if not force:
        return a
    g = np.stack([ndi.gaussian_filter(a[..., i], a.shape[0] / 7, mode="reflect") for i in range(3)], -1)
    return np.clip(a - (g - g.mean((0, 1))) * force, 0, 1)


def chemin_min(cout):
    """Colonne de coupe pour chaque ligne, continue, de coût total minimal."""
    H, W = cout.shape; D = cout.copy(); P = np.zeros((H, W), int)
    for y in range(1, H):
        prec = np.pad(D[y - 1], 1, constant_values=np.inf)
        trois = np.stack([prec[:-2], prec[1:-1], prec[2:]])
        k = trois.argmin(0); P[y] = k - 1; D[y] += trois[k, np.arange(W)]
    x = np.zeros(H, int); x[-1] = D[-1].argmin()
    for y in range(H - 2, -1, -1):
        x[y] = np.clip(x[y + 1] + P[y + 1][x[y + 1]], 0, W - 1)
    return x


def petit(a, cote=240):
    im = Image.fromarray((np.clip(a, 0, 1) * 255).astype(np.uint8)); k = cote / im.height
    b = np.asarray(im.resize((max(8, round(im.width * k)), cote), Image.BOX)).astype(np.float32) / 255
    return b - ndi.uniform_filter(b, (cote // 6, cote // 6, 0), mode="nearest") * .6, k


def accorder(a, part=.17):
    """Choisit la largeur qui tombe juste sur le motif (carreaux, briques, vagues), et redresse la pente si besoin."""
    H, W, _ = a.shape; b, k = petit(a); h, w, _ = b.shape; r = round(w * part); m = round(h * .035)
    ref = b[m:h - m, :r]; mieux = (1e9, w - r, 0)
    for n in range(round(w * .58), w - r + 1):
        for d in range(-m, m + 1):
            e = float(((b[m + d:h - m + d, n:n + r] - ref) ** 2).mean()) * (1 + .12 * (w - r - n) / w + .1 * abs(d) / m)
            if e < mieux[0]:
                mieux = (e, n, d)
    _, n, d = mieux
    # affinage à la taille réelle, puis cisaillement : la colonne x monte de d·x/n
    r2 = round(W * part); m2 = round(H * .05); g = a.mean(-1); ref = g[m2:H - m2:2, :r2:2]; fin = (1e9, 0, 0)
    for nn in range(max(8, round(n / k) - 4), min(W - r2, round(n / k) + 4) + 1):
        for dd in range(round(d / k) - 4, round(d / k) + 5):
            if abs(dd) >= m2: continue
            e = float(((g[m2 + dd:H - m2 + dd:2, nn:nn + r2:2] - ref) ** 2).mean())
            if e < fin[0]: fin = (e, nn, dd)
    _, n, d = fin; large = n + r2; out = a[:, :large]
    if d:
        ys, xs = np.mgrid[0:H, 0:large].astype(np.float32); ys += d * xs / n
        out = np.stack([ndi.map_coordinates(a[:, :large, i], [ys, xs], order=1, mode="nearest") for i in range(3)], -1)
        out = out[max(0, -d):H - max(0, d)] if abs(d) < H * .1 else out
    return out, r2


def coudre(a, r):
    """Rend la largeur répétable : les r dernières colonnes sont fondues dans les r premières."""
    H, W, _ = a.shape; n = W - r
    g, d = a[:, :r], a[:, n:]                    # début de l'image, et ce qui la suit après répétition
    cout = ((g - d) ** 2).sum(-1); cout = ndi.gaussian_filter(cout, 1.5) + 1e-4
    cout += (np.abs(np.arange(r) - r / 2) / (r / 2)) ** 8 * .2
    x = chemin_min(cout)
    m = (np.arange(r)[None] >= x[:, None]).astype(np.float32)          # 1 : on garde le début
    m = ndi.gaussian_filter1d(m, max(1.2, r / 28), axis=1)
    out = a[:, :n].copy(); out[:, :r] = g * m[..., None] + d * (1 - m[..., None])
    return out


def repetable(im, cote=512, droit=False, couture=True, plat=.7):
    a = np.asarray(im.convert("RGB")).astype(np.float32) / 255
    c = min(a.shape[:2]); a = a[:c, :c]
    a = aplatir(a, 0 if droit else plat)
    if couture and not droit:
        a = coudre(*accorder(a)); b, r = accorder(a.transpose(1, 0, 2)); a = coudre(b, r).transpose(1, 0, 2)
    im = Image.fromarray((np.clip(a, 0, 1) * 255 + .5).astype(np.uint8))
    im = im.resize((max(im.size),) * 2, Image.LANCZOS) if im.width != im.height else im
    # réduction en boucle : on entoure d'une bande répétée pour que le filtre ne casse pas la couture
    m = im.width // 8; t = np.asarray(im); t = np.pad(t, ((m, m), (m, m), (0, 0)), mode="wrap")
    k = cote / im.width; g = Image.fromarray(t).resize((round(t.shape[1] * k), round(t.shape[0] * k)), Image.LANCZOS)
    d = round(m * k); return g.crop((d, d, d + cote, d + cote))


if __name__ == "__main__":
    p = argparse.ArgumentParser(); p.add_argument("entree"); p.add_argument("sortie"); p.add_argument("--cote", type=int, default=512)
    p.add_argument("--droit", action="store_true"); p.add_argument("--sans-couture", action="store_true"); p.add_argument("--platir", type=float, default=.7)
    o = p.parse_args()
    repetable(Image.open(o.entree), o.cote, o.droit, not o.sans_couture, o.platir).save(o.sortie, quality=88, method=5)
