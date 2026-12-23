#!/usr/bin/env python3
"""Les planches peintes : leur liste, leurs demandes au peintre (prompts), leur découpage.

    planches.py liste                      toutes les planches, et celles qui manquent encore
    planches.py prompt <id> [--fond magenta|transparent]
    planches.py ranger <id> image.png      convertit l'image reçue et la range dans art/planches/
    planches.py couper [id…]               découpe les planches rangées dans art/images/<genre>/
    planches.py vue <id> sortie.png        contrôle visuel sur fond sombre et clair

Une planche est décrite dans art/listes/*.json (un champ « prompt » remplace la demande automatique : habits, sorts, effets, interface) :
    { "id", "genre", "grille": "4x4", "haut": 260, "cases": [ { "nom", "visuel", "signe"? } … ] }
`signe` : « * » objet lumineux ou vaporeux, « + » vraies teintes violettes, « - » case à ignorer.
"""
import argparse, glob, json, os, sys
from concurrent.futures import ProcessPoolExecutor

ICI = os.path.dirname(os.path.abspath(__file__))
RACINE = os.path.dirname(os.path.dirname(ICI))
ART = os.path.join(RACINE, "art")
sys.path.insert(0, ICI)

LUMIERE = "warm light from the upper left, soft golden rim light, thin dark brown ink outline of varying width, crisp clean edges"
COULEURS = "warm appetising saturated colours"
LISSE = " Clean smooth digital painting with sharp detail: no canvas grain, no woven, knitted or mesh pattern laid over the picture."
SAGE = "Family-friendly: every body is a cartoon animal, food or object body, never a realistic or undressed human body."
MOTS = {1: "one", 2: "two", 3: "three", 4: "four", 6: "six", 8: "eight"}

GENRES = {
    "monstres": dict(
        titre="Sprite sheet for an isometric fantasy game: {n} separate food-pun creatures.",
        place="one creature per cell, fully visible and centred in its own cell with wide empty margins; no creature touches another creature or the edges of the image. All creatures have a similar size and visual weight.",
        vue="three-quarter view from slightly above, as in an isometric tactical game; every creature faces toward the LOWER LEFT of the image, full body.",
        style="hand-painted game art with rich tactile materials, " + LUMIERE + ", chunky readable silhouettes with slightly large heads, " + COULEURS + ", expressive faces. " + SAGE + LISSE),
    "boss": dict(
        titre="Sprite sheet for an isometric fantasy game: {n} separate, imposing, funny boss creatures.",
        place="one creature per cell, fully visible and centred in its own cell, filling most of it but with clear empty margins; no creature touches another creature or the edges of the image.",
        vue="three-quarter view from slightly above, as in an isometric tactical game; every creature faces toward the LOWER LEFT of the image, full body.",
        style="hand-painted game art with rich tactile materials and lots of detail, " + LUMIERE + ", powerful readable silhouettes, warm saturated colours, strong expressive faces. " + SAGE + LISSE),
    "decors": dict(
        titre="Decor sheet for an isometric fantasy game: {n} separate scenery objects.",
        place="one object per cell, fully visible and centred in its own cell with clear empty margins; no object touches another or the edges of the image.",
        vue="every object is seen in the same isometric three-quarter view from above (like a tactical isometric game board, about 30 degrees), standing upright, no ground under it, no cast shadow.",
        style="hand-painted game art with rich tactile materials, " + LUMIERE + ", chunky readable silhouettes, " + COULEURS + "." + LISSE),
    "sols": dict(
        titre="Ultra-sharp texture atlas for a video game: {n} square ground material swatches.",
        place="all swatches exactly the same size, touching edge to edge, no gaps, no borders, no labels.",
        vue="every swatch is a ground surface seen from DIRECTLY ABOVE (flat top-down orthographic view, no perspective, no horizon). Scale: each swatch covers about four metres of ground, so its elements are SMALL and numerous: ten to fourteen tiles, stones, planks, leaves or ripples across the width, evenly spread and regular, like a seamless tileable texture. No single big object, no large swirl, no vignette, no cast shadow, uniform brightness from edge to edge.",
        style="premium fantasy game environment textures, needle-sharp micro detail everywhere (grains, fibres, pores, chips, tiny highlights and tiny shadows between elements), strong local contrast, clear colour variation from one element to the next, warm saturated appetising colours. No blur, no soft focus, no canvas grain, no woven or mesh pattern laid over the picture.", fond=False),
    "icones": dict(
        titre="Icon sheet for the inventory of a cosy fantasy food game: {n} separate item icons.",
        place="one icon per cell, fully visible and centred in its own cell with clear empty margins, all icons the same size; no icon touches another or the edges of the image.",
        vue="each item is a single chunky object seen in a friendly three-quarter view, readable at very small size.",
        style="hand-painted game icons with rich tactile materials, " + LUMIERE + ", simple bold shapes, strong contrast, " + COULEURS + "."),
    "panoramas": dict(
        titre="{n} separate wide landscape paintings for a cosy fantasy food game.",
        place="each painting fills its own cell completely, all cells exactly the same size, touching edge to edge, no frames, no gaps, no captions.",
        vue="each painting is a wide establishing shot with a clear foreground, middle ground and far distance, and one focal point; no characters in close-up.",
        style="lush hand-painted game concept art, rich tactile materials, atmospheric depth, warm cinematic light, appetising saturated colours.", fond=False),
}


def listes():
    out = {}
    for f in sorted(glob.glob(os.path.join(ART, "listes", "*.json"))):
        for p in json.load(open(f, encoding="utf-8")):
            if p["id"] in out:
                sys.exit(f"planche en double : {p['id']} ({f})")
            out[p["id"]] = p
    return out


def chemin(ident):
    for ext in ("webp", "png"):
        f = os.path.join(ART, "planches", f"{ident}.{ext}")
        if os.path.exists(f):
            return f
    return None


def prompt(p, fond):
    if "prompt" in p:
        texte = p["prompt"]
    else:
        g = GENRES[p["genre"]]; cols, ligs = map(int, p["grille"].split("x")); cases = p["cases"]
        L = [g["titre"].format(n=len(cases)), "",
             f"Layout: a strict grid of {cols} columns by {ligs} rows, " + g["place"], "",
             "View: " + g["vue"], "", "Style: " + g["style"], ""]
        for l in range(ligs):
            L.append(f"Row {l + 1}:")
            for i in range(l * cols, min(len(cases), (l + 1) * cols)):
                L.append(f"{i + 1}. {cases[i]['visuel'].rstrip('.')}.")
        texte = "\n".join(L)
        if g.get("fond") is False:
            return texte + "\n\nNo text, no letters, no numbers, no logos."
    if fond == "transparent":
        return texte + "\n\nBackground: fully transparent. No ground, no cast shadow. No text, no letters, no numbers, no logos, no frame, no grid lines."
    return texte + ("\n\nBackground: one perfectly flat solid pure magenta colour (#FF00FF) everywhere, no gradient, no ground, no cast shadow. "
                    "No magenta or pink light on the objects. No text, no letters, no numbers, no logos, no frame, no grid lines.")


def couper(p):
    import numpy as np
    from PIL import Image
    from decouper import decouper, reduire
    src = chemin(p["id"]); cols, ligs = map(int, p["grille"].split("x"))
    vers = os.path.join(ART, "images", p["genre"]); os.makedirs(vers, exist_ok=True)
    if p["genre"] in ("sols", "panoramas"):
        im = Image.open(src).convert("RGB"); w, h = im.width / cols, im.height / ligs
        m = .035 if p["genre"] == "sols" else .012
        for i, c in enumerate(p["cases"]):
            l, k = divmod(i, cols)
            t = im.crop((round((k + m) * w), round((l + m) * h), round((k + 1 - m) * w), round((l + 1 - m) * h)))
            t.save(os.path.join(vers, c["nom"] + ".png"))
        return p["id"], ""
    noms = ["-" if c.get("signe") == "-" else c["nom"] + c.get("signe", "") for c in p["cases"]]
    pieces = decouper(src, cols, ligs, noms); note = []
    ref = max(b.shape[0] for _, b, _ in pieces)
    tailles = {c["nom"]: c.get("haut") for c in p["cases"]}
    for nom, bout, coupe in pieces:
        k = (tailles.get(nom) or 0) / bout.shape[0] or p.get("haut", 260) / (bout.shape[0] if p.get("egal") else ref)
        k = min(k, 1.0)
        reduire(bout, max(1, round(bout.shape[1] * k)), max(1, round(bout.shape[0] * k))).save(os.path.join(vers, nom + ".png"))
        if coupe:
            note.append(nom + " touche le bord")
    manque = {n.rstrip("*+") for n in noms if n != "-"} - {n for n, _, _ in pieces}
    if manque:
        note.append("cases vides : " + ", ".join(sorted(manque)))
    return p["id"], " ; ".join(note)


def vue(p, sortie):
    from PIL import Image
    cols, ligs = map(int, p["grille"].split("x")); cel = max(120, 1600 // cols)
    im = Image.new("RGB", (cols * cel, ligs * cel), (30, 26, 36)); fonds = ((44, 38, 52), (150, 170, 110))
    for i, c in enumerate(p["cases"]):
        f = os.path.join(ART, "images", p["genre"], c["nom"] + ".png"); x, y = (i % cols) * cel, (i // cols) * cel
        im.paste(fonds[(i + i // cols) % 2], (x, y, x + cel, y + cel))
        if os.path.exists(f) and c.get("signe") != "-":
            s = Image.open(f).convert("RGBA"); s.thumbnail((cel - 6, cel - 6)); im.paste(s, (x + (cel - s.width) // 2, y + (cel - s.height) // 2), s)
    im.save(sortie)


def principale():
    a = argparse.ArgumentParser(); a.add_argument("action"); a.add_argument("args", nargs="*"); a.add_argument("--fond", default="magenta")
    o = a.parse_args(); L = listes()
    if o.action == "liste":
        for i, p in L.items():
            print(("ok       " if chemin(i) else "MANQUE   ") + f"{i:16s} {p['genre']:10s} {p.get('grille', ''):4s} " + ",".join(c["nom"] for c in p.get("cases", []))[:110])
    elif o.action == "prompt":
        print(prompt(L[o.args[0]], o.fond))
    elif o.action == "ranger":
        from PIL import Image
        i, f = o.args; im = Image.open(f)
        if im.mode == "RGBA" and im.getextrema()[3][0] > 250:
            im = im.convert("RGB")
        vers = os.path.join(ART, "planches", i + ".webp")
        im.save(vers, quality=93, method=5, alpha_quality=95, exact=False); print(vers, im.size, im.mode, os.path.getsize(vers) // 1024, "Ko")
    elif o.action == "couper":
        ids = [i for i in (o.args or L) if chemin(i)]
        with ProcessPoolExecutor(3) as ex:
            for i, note in ex.map(couper, [L[i] for i in ids]):
                print(i, note or "ok")
    elif o.action == "vue":
        vue(L[o.args[0]], o.args[1])


if __name__ == "__main__":
    principale()
