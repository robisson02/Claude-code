#!/usr/bin/env python3
"""Découpe une planche peinte en images détourées.

La planche a soit un fond magenta uni, soit un fond déjà transparent.
Chaque objet est retrouvé par sa case dans la grille (colonnes x lignes), puis
recadré au plus juste et réduit à la hauteur demandée.

    decouper.py planche.png --grille 3x2 --noms a,b,c,d,e,f --haut 260 --vers dossier
"""
import argparse, json, os
import numpy as np
from PIL import Image
from scipy import ndimage as ndi


def detourer(im):
    """Rend un tableau RGBA flottant (0..1), couleurs débarrassées du magenta."""
    a = np.asarray(im).astype(np.float32) / 255
    if im.mode == "RGBA" and (a[..., 3] < .02).mean() > .1:
        return a
    rgb = a[..., :3]
    # couleur du fond : médiane des bords
    bord = np.concatenate([rgb[:6].reshape(-1, 3), rgb[-6:].reshape(-1, 3), rgb[:, :6].reshape(-1, 3), rgb[:, -6:].reshape(-1, 3)])
    cle = np.median(bord, axis=0)
    mag = np.minimum(rgb[..., 0], rgb[..., 2]) - rgb[..., 1]
    mcle = max(.2, min(cle[0], cle[2]) - cle[1])
    part = np.clip(mag / mcle, 0, 1)                      # 1 = fond pur
    ecart = np.linalg.norm(rgb - cle, axis=-1)
    fond = (part > .86) & (ecart < .30)
    # le fond : tout ce qui est relié au bord, plus les trous francs de plus de 25 px
    lab, n = ndi.label(fond)
    if n:
        tailles = ndi.sum_labels(np.ones_like(lab), lab, np.arange(1, n + 1))
        garde = np.zeros(n + 1, bool); garde[1:] = tailles > 25
        fond = garde[lab]
    # bande de transition : on n'ôte du magenta que près du fond
    pres = ndi.binary_dilation(fond, iterations=4)
    alpha = np.where(fond, 0, np.where(pres, 1 - np.clip((part - .06) / .80, 0, 1), 1)).astype(np.float32)
    # démélange : C = a F + (1 - a) K
    av = np.maximum(alpha, .05)[..., None]
    net = np.clip((rgb - (1 - av) * cle) / av, 0, 1)
    # reste de magenta dans la bande : on ramène R et B vers G
    exces = np.clip(np.minimum(net[..., 0], net[..., 2]) - net[..., 1] - .04, 0, 1) * pres
    net[..., 0] -= exces * .9; net[..., 2] -= exces * .9
    out = np.dstack([net, alpha])
    # sous les pixels transparents, on étale la couleur voisine (pas de liseré au filtrage)
    vide = alpha < .02
    if vide.any():
        idx = ndi.distance_transform_edt(vide, return_distances=False, return_indices=True)
        out[..., :3] = out[..., :3][tuple(idx)]
    return out


def reduire(rgba, w, h):
    """Réduction en alpha prémultiplié, sans liseré."""
    a = rgba[..., 3:4]
    pre = np.dstack([rgba[..., :3] * a, a])
    canaux = [np.asarray(Image.fromarray(pre[..., i], "F").resize((w, h), Image.LANCZOS)) for i in range(4)]
    al = np.clip(canaux[3], 0, 1)
    rgb = np.stack([np.clip(c / np.maximum(al, .004), 0, 1) for c in canaux[:3]], -1)
    out = np.dstack([rgb, al])
    vide = al < .004
    if vide.any() and not vide.all():
        idx = ndi.distance_transform_edt(vide, return_distances=False, return_indices=True)
        out[..., :3] = out[..., :3][tuple(idx)]
    return Image.fromarray((out * 255 + .5).astype(np.uint8), "RGBA")


def cases(alpha, cols, ligs):
    """Attribue chaque tache à la case de la grille qui contient son centre de gravité."""
    H, W = alpha.shape
    masque = alpha > .12
    lab, n = ndi.label(ndi.binary_dilation(masque, iterations=2))
    if not n:
        return {}
    boites = ndi.find_objects(lab)
    poids = ndi.sum_labels(masque, lab, np.arange(1, n + 1))
    centres = ndi.center_of_mass(masque, lab, np.arange(1, n + 1))
    par = {}
    for i in range(n):
        if poids[i] < 40:
            continue
        cy, cx = centres[i]
        c, l = min(cols - 1, int(cx / W * cols)), min(ligs - 1, int(cy / H * ligs))
        par.setdefault(l * cols + c, []).append((poids[i], boites[i], i + 1))
    return par, lab


def principale():
    p = argparse.ArgumentParser()
    p.add_argument("planche"); p.add_argument("--grille", required=True); p.add_argument("--noms", required=True)
    p.add_argument("--haut", type=float, default=260, help="hauteur du plus grand objet de la planche, en pixels")
    p.add_argument("--egal", action="store_true", help="chaque objet prend la hauteur demandée")
    p.add_argument("--vers", required=True)
    o = p.parse_args()
    cols, ligs = map(int, o.grille.split("x")); noms = o.noms.split(",")
    rgba = detourer(Image.open(o.planche)); par, lab = cases(rgba[..., 3], cols, ligs)
    os.makedirs(o.vers, exist_ok=True)
    pieces = []
    for i, nom in enumerate(noms):
        if nom in ("", "-"):
            continue
        if i not in par:
            print("VIDE", nom); continue
        gros = max(p for p, _, _ in par[i]); ids = [k for p, _, k in par[i] if p > gros * .004]
        y0 = min(b[0].start for p, b, k in par[i] if k in ids); y1 = max(b[0].stop for p, b, k in par[i] if k in ids)
        x0 = min(b[1].start for p, b, k in par[i] if k in ids); x1 = max(b[1].stop for p, b, k in par[i] if k in ids)
        bout = rgba[y0:y1, x0:x1].copy(); bout[..., 3] *= np.isin(lab[y0:y1, x0:x1], ids)
        pieces.append((nom, bout, x0 == 0 or y0 == 0 or x1 == rgba.shape[1] or y1 == rgba.shape[0]))
    ref = max(b.shape[0] for _, b, _ in pieces)
    for nom, bout, coupe in pieces:
        k = o.haut / (bout.shape[0] if o.egal else ref)
        w, h = max(1, round(bout.shape[1] * k)), max(1, round(bout.shape[0] * k))
        im = reduire(bout, w, h); im.save(os.path.join(o.vers, nom + ".png"))
        print(f"{nom:28s} {w}x{h}" + ("  TOUCHE LE BORD" if coupe else ""))


if __name__ == "__main__":
    principale()
