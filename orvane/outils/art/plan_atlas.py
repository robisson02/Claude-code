#!/usr/bin/env python3
"""Écrit art/atlas.json : quelles images vont dans quel atlas, à quelle taille.

    plan_atlas.py        puis   atlas.py [nom…]

Atlas fixes : icônes d'objets (i:…), sorts par classe (s:…), icônes d'interface (u:…), effets (fx-…), chapeaux (h:…) et ustensiles (o:…).
Les atlas de zones (créatures, décors) et les portraits s'ajoutent à partir de donnees/ et docs/casting/ (voir zones()).
"""
import glob, json, os
ICI = os.path.dirname(os.path.abspath(__file__)); RACINE = os.path.dirname(os.path.dirname(ICI)); IMAGES = os.path.join(RACINE, "art", "images")
CLASSES = ["levainqueur", "patissorcier", "bouchevalier", "pateladin", "fromagicien", "merlanceur", "traitreur", "legumancien"]
MONSTRE = ["griffes", "morsure", "charge", "jet", "crachat", "cri", "venin", "racines", "carapace", "soin", "renfort", "regard", "queue", "etincelle", "bond", "gel"]


def fichiers(genre):
    return sorted(os.path.splitext(os.path.basename(f))[0] for f in glob.glob(os.path.join(IMAGES, genre, "*.png")))


def existe(source):
    return os.path.exists(os.path.join(IMAGES, source + ".png"))


def fixes():
    plan = {}
    ico = [n for n in fichiers("icones")]
    ui = [n for n in ico if n.startswith(("ui-", "el-", "menu-")) or n == "coeur"]
    plan["icones-objets"] = {"max": 2048, "qualite": 84, "images": [{"nom": f"i:{n}", "source": f"icones/{n}", "cote": 146} for n in ico if n not in ui]}
    plan["icones-ui"] = {"max": 2048, "qualite": 86, "images": [{"nom": f"u:{n}", "source": f"icones/{n}", "cote": 128} for n in ui]}
    for c in CLASSES:
        plan[f"sorts-{c}"] = {"max": 1024, "qualite": 84, "images": [{"nom": f"s:{c}-{i}", "source": f"sorts/{c}-{i}", "cote": 146} for i in range(1, 17)]}
    plan["sorts-monstres"] = {"max": 1024, "qualite": 84, "images": [{"nom": f"s:{n}", "source": f"sorts/{n}", "cote": 146} for n in MONSTRE]}
    plan["effets"] = {"max": 2048, "qualite": 84, "images": [{"nom": n, "source": f"effets/{n}", "cote": 300} for n in fichiers("effets")]}
    h = fichiers("habits")
    plan["habits"] = {"max": 2048, "qualite": 88, "images": [{"nom": ("h:" if n.endswith(("-avant", "-arriere")) else "o:") + n, "source": f"habits/{n}", "haut": 215 if n.endswith(("-avant", "-arriere")) else 330} for n in h]}
    m, b = fichiers("monstres"), fichiers("boss")
    lot = [{"nom": f"p:{n}", "source": f"monstres/{n}", "cote": 112} for n in m] + [{"nom": f"p:{n}", "source": f"boss/{n}", "cote": 160} for n in b if n not in m]
    for i in range(0, len(lot), 210):
        plan[f"portraits-{i // 210 + 1}"] = {"max": 2048, "qualite": 84, "images": lot[i:i + 210]}
    return plan


if __name__ == "__main__":
    chemin = os.path.join(RACINE, "art", "atlas.json"); ancien = json.load(open(chemin, encoding="utf-8")) if os.path.exists(chemin) else {}
    plan = {**ancien, **fixes()}
    for nom, a in plan.items():
        manque = [e["source"] for e in a["images"] if not existe(e["source"])]
        if manque: print(nom, "images absentes :", *manque)
        a["images"] = [e for e in a["images"] if existe(e["source"])]
    json.dump(plan, open(chemin, "w", encoding="utf-8"), ensure_ascii=False, indent=1)
    print(len(plan), "atlas,", sum(len(a["images"]) for a in plan.values()), "images")
