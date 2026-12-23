#!/usr/bin/env python3
"""Découpe une planche peinte en images détourées.

La planche a soit un fond uni (magenta ou n'importe quelle couleur vive), soit un fond déjà transparent.
Chaque objet est retrouvé par sa case dans la grille (colonnes x lignes), puis recadré au plus juste et
réduit à la hauteur demandée.

    decouper.py planche.png --grille 3x2 --noms a,b,c,d,e,f --haut 260 --vers dossier

Un nom « - » saute la case. Un nom suivi de « * » est une créature lumineuse ou vaporeuse ; suivi de « + »,
une créature qui a de vrais violets, à ne pas confondre avec le fond. `--egal` donne à chaque objet la même hauteur au lieu de garder les proportions.
"""
import argparse, json, os
import numpy as np
from PIL import Image
from scipy import ndimage as ndi


def etaler(rgb, sources):
    """Couleur du pixel source le plus proche, pour tous les pixels."""
    idx = ndi.distance_transform_edt(~sources, return_distances=False, return_indices=True)
    return rgb[tuple(idx)]


def detourer(im, lueurs=None, violets=None):
    """Rend un tableau RGBA flottant (0..1), couleurs débarrassées du fond.

    lueurs : masque des endroits où l'objet est lumineux ou vaporeux (halo, fumée) : transparence plus large.
    violets : masque des endroits où l'objet a de vraies teintes proches du fond : on n'y corrige que les bords."""
    a = np.asarray(im).astype(np.float32) / 255
    if im.mode == "RGBA" and (a[..., 3] < .02).mean() > .1:
        return a
    rgb = a[..., :3]
    rien = np.zeros(rgb.shape[:2], bool)
    lueurs = rien if lueurs is None else lueurs
    violets = rien if violets is None else violets
    bord = np.concatenate([rgb[:6].reshape(-1, 3), rgb[-6:].reshape(-1, 3), rgb[:, :6].reshape(-1, 3), rgb[:, -6:].reshape(-1, 3)])
    cle = np.median(bord, axis=0)
    vif = float(cle.max() - cle.min())                    # un fond vif permet des tolérances plus larges
    # le fond n'est pas parfaitement uni : on suit sa dérive lente
    sur = np.linalg.norm(rgb - cle, axis=-1) < .09
    poids = ndi.uniform_filter(sur.astype(np.float32), 161)
    fondloc = np.stack([ndi.uniform_filter(np.where(sur, rgb[..., i], 0), 161) for i in range(3)], -1)
    fondloc = np.where(poids[..., None] > .05, fondloc / np.maximum(poids, .05)[..., None], cle)
    d = np.linalg.norm(rgb - fondloc, axis=-1)

    fond = d < .062
    lab, n = ndi.label(fond)
    if n:
        tailles = ndi.sum_labels(np.ones_like(lab), lab, np.arange(1, n + 1))
        garde = np.zeros(n + 1, bool); garde[1:] = tailles > 14
        fond = garde[lab]
    # zone incertaine : le tour du fond, les voiles et les lueurs
    seuil = np.where(lueurs, max(.40, .10 + .16 * vif), .10 + .16 * vif)
    voile = (d < seuil) & ~fond
    lab, n = ndi.label(voile | fond)
    voile &= np.isin(lab, np.unique(lab[fond]))
    doute = (ndi.binary_dilation(fond, iterations=3) | ndi.binary_dilation(voile, iterations=1)) & ~fond
    net = ~fond & ~doute
    # couleur propre estimée : celle du pixel net le plus proche
    F = etaler(rgb, net)
    v = F - fondloc
    al = np.clip(((rgb - fondloc) * v).sum(-1) / np.maximum((v * v).sum(-1), 1e-4), 0, 1)
    alpha = np.where(fond, 0, np.where(doute, al, 1)).astype(np.float32)

    # part du fond vue à travers l'objet (voiles, trous, ombres, reflets) : chroma qui pointe vers celle du fond.
    # Une teinte à plus de 37 degrés de celle du fond n'est jamais touchée.
    k = cle - cle.mean(); force = float(np.linalg.norm(k)); k = k / force
    c = rgb - rgb.mean(-1, keepdims=True)
    vers = (c * k).sum(-1); cote = np.linalg.norm(c - vers[..., None] * k, axis=-1)
    part = np.clip((vers - cote * .75) / force, 0, 1)
    distance = ndi.distance_transform_edt(~fond)
    part = np.where(violets, part * np.clip(1 - (distance - 3) / 9, 0, 1), part)
    if vif < .6:                                          # fond peu vif : trop proche de roses légitimes
        pres = np.clip(1 - (distance - 3) / 14, 0, 1)
        part = part * pres * np.where(lueurs, 1, .5)
    alpha = np.minimum(alpha, np.where(fond, 0, 1 - np.clip((part - .10) / .90, 0, 1)))
    alpha[alpha < .03] = 0

    av = np.maximum(alpha, .08)[..., None]
    propre = np.clip((rgb - (1 - av) * fondloc) / av, 0, 1)
    # plus un pixel est transparent, plus on se fie à la couleur voisine
    conf = np.clip((alpha - .25) / .6, 0, 1)
    conf = np.where(lueurs & voile, conf * .25, conf)[..., None]
    out_rgb = np.where(doute[..., None], propre * conf + F * (1 - conf), propre)
    # ce qui reste de reflet
    c = out_rgb - out_rgb.mean(-1, keepdims=True)
    vers = (c * k).sum(-1); cote = np.linalg.norm(c - vers[..., None] * k, axis=-1)
    trop = np.clip(vers - cote * .75, 0, None)
    portee = np.clip(1 - (distance - 3) / 9, 0, 1) if vif < .6 else np.where(violets, np.clip(1 - (distance - 3) / 9, 0, 1), 1)
    out_rgb = np.clip(out_rgb - (trop * portee * np.clip((vif - .4) / .3, 0, 1))[..., None] * k, 0, 1)

    out = np.dstack([out_rgb, alpha])
    vide = alpha < .02
    if vide.any() and not vide.all():
        out[..., :3] = np.where(vide[..., None], etaler(out[..., :3], ~vide), out[..., :3])
    return out


def reduire(rgba, w, h):
    """Réduction en alpha prémultiplié, sans liseré."""
    a = rgba[..., 3:4]
    pre = np.dstack([rgba[..., :3] * a, a])
    canaux = [np.asarray(Image.fromarray(pre[..., i].astype(np.float32), "F").resize((w, h), Image.LANCZOS)) for i in range(4)]
    al = np.clip(canaux[3], 0, 1)
    rgb = np.stack([np.clip(c / np.maximum(al, .004), 0, 1) for c in canaux[:3]], -1)
    out = np.dstack([rgb, al])
    vide = al < .004
    if vide.any() and not vide.all():
        out[..., :3] = np.where(vide[..., None], etaler(out[..., :3], ~vide), out[..., :3])
    return Image.fromarray((out * 255 + .5).astype(np.uint8), "RGBA")


def cases(alpha, cols, ligs):
    """Attribue chaque tache à la case de la grille qui contient son centre de gravité."""
    H, W = alpha.shape
    masque = alpha > .12
    lab, n = ndi.label(ndi.binary_dilation(masque, iterations=2))
    if not n:
        return {}, lab
    ch, cw = H / ligs, W / cols
    # deux dessins qui se touchent par un bord flou se séparent en demandant plus d'opacité ; le flou suit le plus proche
    trop = [i for i, b in enumerate(ndi.find_objects(lab), 1) if b[0].stop - b[0].start > ch * 1.12 or b[1].stop - b[1].start > cw * 1.12]
    for i in trop:
        b = ndi.find_objects(lab)[i - 1]; ici = lab[b] == i
        for seuil in (.35, .6, .85, .97):
            dur, m = ndi.label(ici & (alpha[b] > seuil))
            p = ndi.sum_labels(np.ones(dur.shape), dur, np.arange(1, m + 1)) if m else np.zeros(0)
            gros = [k + 1 for k in range(m) if p[k] > ch * cw * .04]
            if len(gros) < 2:
                continue
            graines = np.where(np.isin(dur, gros), dur, 0)
            # les morceaux libérés (pattes, antennes) rejoignent la grosse tache dont ils sont le plus près
            ij = ndi.distance_transform_edt(graines == 0, return_distances=False, return_indices=True)
            zone = graines[ij[0], ij[1]]
            for r, k in enumerate(gros[1:], 1):
                lab[b][ici & (zone == k)] = n + r
            n += len(gros) - 1
            break
    # deux dessins soudés : on coupe au plus étroit, près de la limite des cases
    coupes = 0
    for i, b in enumerate(ndi.find_objects(lab), 1):
        for axe, pas, nb in ((0, ch, ligs), (1, cw, cols)):
            d, f = b[axe].start, b[axe].stop
            if f - d < pas * 1.45:
                continue
            for q in range(1, nb):
                y = q * pas
                if y - d < pas * .4 or f - y < pas * .4:
                    continue
                y0, y1 = max(d + 1, int(y - pas * .16)), min(f - 1, int(y + pas * .16))
                bande = (lab[y0:y1, b[1]] == i) if axe == 0 else (lab[b[0], y0:y1] == i)
                largeur = bande.sum(1 - axe)
                k = y0 + int(np.argmin(largeur + np.abs(np.arange(y0, y1) - y) * .05))
                if largeur.min() > pas * .34:
                    continue
                if axe == 0:
                    lab[k - 2:k + 3, b[1]] = np.where(lab[k - 2:k + 3, b[1]] == i, 0, lab[k - 2:k + 3, b[1]])
                else:
                    lab[b[0], k - 2:k + 3] = np.where(lab[b[0], k - 2:k + 3] == i, 0, lab[b[0], k - 2:k + 3])
                coupes += 1
    if coupes:
        ancien, m = lab, n; lab = np.zeros_like(ancien); n = 0
        for i in range(1, m + 1):
            t, k = ndi.label(ancien == i); lab[t > 0] = t[t > 0] + n; n += k
        masque &= lab > 0
    boites = ndi.find_objects(lab)
    poids = ndi.sum_labels(masque, lab, np.arange(1, n + 1))
    centres = ndi.center_of_mass(masque, lab, np.arange(1, n + 1))
    # les grosses taches prennent leur case ; les petites (étincelles, gouttes) suivent la grosse la plus proche
    gros = [i for i in range(n) if poids[i] > W * H / (cols * ligs) * .03]
    par = {}; tenue = {}
    for i in gros:
        cy, cx = centres[i]
        k = min(ligs - 1, int(cy / H * ligs)) * cols + min(cols - 1, int(cx / W * cols))
        par.setdefault(k, []).append((poids[i], boites[i], i + 1)); tenue[i] = k
    vides = set(range(cols * ligs)) - set(par)
    for i in range(n):
        if i in tenue or poids[i] < 30:
            continue
        cy, cx = centres[i]
        k = min(ligs - 1, int(cy / H * ligs)) * cols + min(cols - 1, int(cx / W * cols))
        if k in vides:                                    # une case faite seulement de petits morceaux (miettes, bulles)
            par.setdefault(k, []).append((poids[i], boites[i], i + 1)); continue
        mieux = None
        for j in gros:
            b = boites[j]
            dy = max(b[0].start - cy, 0, cy - b[0].stop); dx = max(b[1].start - cx, 0, cx - b[1].stop)
            e = dx * dx + dy * dy
            if mieux is None or e < mieux[0]:
                mieux = (e, tenue[j])
        if mieux and mieux[0] < (W / cols * .3) ** 2:
            par[mieux[1]].append((poids[i], boites[i], i + 1))
    return par, lab


def decouper(chemin, cols, ligs, noms):
    """Rend [(nom, tableau RGBA recadré, touche le bord)] en pleine résolution."""
    im = Image.open(chemin)
    masques = {"*": np.zeros((im.height, im.width), bool), "+": np.zeros((im.height, im.width), bool)}
    for i, nom in enumerate(noms):
        for signe, m in masques.items():
            if nom.endswith(signe):
                l, c = divmod(i, cols)
                m[l * im.height // ligs:(l + 1) * im.height // ligs, c * im.width // cols:(c + 1) * im.width // cols] = True
    lumineux = {i for i, n in enumerate(noms) if "*" in n}; noms = [n.rstrip("*+") for n in noms]
    rgba = detourer(im, masques["*"], masques["+"]); par, lab = cases(rgba[..., 3], cols, ligs)
    pieces = []
    for i, nom in enumerate(noms):
        if nom in ("", "-"):
            continue
        if i not in par:
            print("VIDE", nom); continue
        if i not in lumineux:                             # petites fumées détachées, presque transparentes : des salissures
            grand = max(par[i], key=lambda t: t[0])[2]
            opaque = {k: ndi.mean(rgba[b[0], b[1], 3], lab[b], k) for _, b, k in par[i]}
            par[i] = [t for t in par[i] if t[2] == grand or opaque[t[2]] > .3]
        ids = [k for _, _, k in par[i]]
        y0 = min(b[0].start for _, b, _ in par[i]); y1 = max(b[0].stop for _, b, _ in par[i])
        x0 = min(b[1].start for _, b, _ in par[i]); x1 = max(b[1].stop for _, b, _ in par[i])
        bout = rgba[y0:y1, x0:x1].copy(); bout[..., 3] *= np.isin(lab[y0:y1, x0:x1], ids)
        pieces.append((nom, bout, x0 == 0 or y0 == 0 or x1 == rgba.shape[1] or y1 == rgba.shape[0]))
    return pieces


def principale():
    p = argparse.ArgumentParser()
    p.add_argument("planche"); p.add_argument("--grille", required=True); p.add_argument("--noms", required=True)
    p.add_argument("--haut", type=float, default=260, help="hauteur du plus grand objet de la planche, en pixels")
    p.add_argument("--egal", action="store_true", help="chaque objet prend la hauteur demandée")
    p.add_argument("--vers", required=True)
    o = p.parse_args()
    cols, ligs = map(int, o.grille.split("x"))
    pieces = decouper(o.planche, cols, ligs, o.noms.split(","))
    os.makedirs(o.vers, exist_ok=True)
    ref = max(b.shape[0] for _, b, _ in pieces)
    for nom, bout, coupe in pieces:
        k = o.haut / (bout.shape[0] if o.egal else ref)
        w, h = max(1, round(bout.shape[1] * k)), max(1, round(bout.shape[0] * k))
        reduire(bout, w, h).save(os.path.join(o.vers, nom + ".png"))
        print(f"{nom:28s} {w}x{h}" + ("  TOUCHE LE BORD" if coupe else ""))


if __name__ == "__main__":
    principale()
