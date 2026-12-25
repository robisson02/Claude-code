#!/usr/bin/env python3
"""Prépare les matières et ornements de l'interface pour les feuilles de style : public/ressources/ui/<nom>.webp.

Matières (art/images/sols/ui-*.png) : carreaux répétables de 384 px. Ornements (art/images/ui/ui-*.png) : tels quels, réduits.
"""
import glob, os, sys
import numpy as np
from PIL import Image
ICI = os.path.dirname(os.path.abspath(__file__)); RACINE = os.path.dirname(os.path.dirname(ICI)); sys.path.insert(0, ICI)
from sols import accorder, coudre, egaliser, repetable
def carreaux(a):
    """Un tissu à carreaux : la largeur et la hauteur tombent juste sur le motif."""
    a = coudre(*accorder(a)); b, r = accorder(a.transpose(1, 0, 2)); return coudre(b, r).transpose(1, 0, 2)
def planches(a):
    """Des planches : même lumière à gauche et à droite, puis une couture qui suit le fil du bois."""
    c = min(a.shape[:2]); a = coudre(egaliser(a[:c, :c]), 90); return egaliser(np.roll(a, a.shape[1] // 2, 1))
SUR_MESURE = {"vichy": carreaux, "bois": planches}
SORTIE = os.path.join(RACINE, "public", "ressources", "ui"); os.makedirs(SORTIE, exist_ok=True)
CADRES = {"ui-cadre-coin": 200, "ui-cadre-haut": 300, "ui-ruban": 420, "ui-ruban-or": 420, "ui-sceau": 150, "ui-medaillon": 220, "ui-bouton-pain": 330, "ui-bouton-cuivre": 330,
          "ui-bouton-ardoise": 330, "ui-assiette": 200, "ui-planche": 200, "ui-etiquette": 300, "ui-pince": 90, "ui-epis": 200, "ui-toque-or": 160, "ui-fleche": 130}
for f in sorted(glob.glob(os.path.join(RACINE, "art", "images", "sols", "ui-*.png"))):
    nom = os.path.basename(f)[3:-4]; im = Image.open(f).convert("RGB")
    if nom in SUR_MESURE: t = Image.fromarray((np.clip(SUR_MESURE[nom](np.asarray(im).astype(np.float32) / 255), 0, 1) * 255 + .5).astype(np.uint8))
    else: t = repetable(im, cote=384, droit=nom == "lin")
    t.resize((384, 384), Image.LANCZOS).save(os.path.join(SORTIE, nom + ".webp"), quality=78, method=6)
for nom, large in CADRES.items():
    im = Image.open(os.path.join(RACINE, "art", "images", "ui", nom + ".png")).convert("RGBA"); k = large / im.width
    p = np.asarray(im).astype(np.float32); p[..., :3] *= p[..., 3:] / 255; t = (large, max(1, round(im.height * k)))
    p = np.stack([np.asarray(Image.fromarray(p[..., i]).resize(t, Image.LANCZOS)) for i in range(4)], -1); al = np.clip(p[..., 3:], 0, 255)
    p[..., :3] = np.where(al > .5, p[..., :3] * 255 / np.maximum(al, .5), 0); p[..., 3:] = al
    Image.fromarray(np.clip(p + .5, 0, 255).astype(np.uint8), "RGBA").save(os.path.join(SORTIE, nom[3:] + ".webp"), quality=86, method=6, alpha_quality=90)
print(sum(os.path.getsize(os.path.join(SORTIE, f)) for f in os.listdir(SORTIE)) // 1024, "Ko")
