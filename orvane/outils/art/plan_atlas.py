#!/usr/bin/env python3
"""Écrit art/atlas.json : quelles images vont dans quel atlas, à quelle taille.

    plan_atlas.py        puis   atlas.py [nom…]

Atlas fixes : icônes d'objets (i:…), sorts par classe (s:…), icônes d'interface (u:…), effets (fx-…), chapeaux (h:…) et ustensiles (o:…).
Atlas de zones, d'après docs/casting/ : c-<zone> (créatures, boss, habitants dessinés) et d-<zone> (décors, récoltes) ; « commis » : les sbires des Enseignes et les voyageurs.
« mascottes », « montures », « elevage » et « elevage-montures » (k:…) : les compagnons des artisans, à part, pour ne pas charger tout un pays avec un poussin.
Un décor pas encore peint est remplacé par un composé (composer.py, images déjà peintes assemblées), sinon par son cousin teinté (cousins.py).
"""
import glob, json, os, re, unicodedata
ICI = os.path.dirname(os.path.abspath(__file__)); RACINE = os.path.dirname(os.path.dirname(ICI)); IMAGES = os.path.join(RACINE, "art", "images")
CLASSES = ["levainqueur", "patissorcier", "bouchevalier", "pateladin", "fromagicien", "merlanceur", "traitreur", "legumancien"]
MONSTRE = ["griffes", "morsure", "charge", "jet", "crachat", "cri", "venin", "racines", "carapace", "soin", "renfort", "regard", "queue", "etincelle", "bond", "gel"]


def fichiers(genre):
    return sorted(os.path.splitext(os.path.basename(f))[0] for f in glob.glob(os.path.join(IMAGES, genre, "*.png")))


def decor(ident):
    """Où prendre un décor : peint, sinon composé, sinon cousin."""
    return next((f"{d}/{ident}" for d in ("decors", "composes") if existe(f"{d}/{ident}")), f"cousins/{ident}")


def slug(nom):
    """L'identifiant d'un nom, comme outils/validation/forme.ts."""
    sans = "".join(c for c in unicodedata.normalize("NFD", nom.lower().replace("œ", "oe").replace("æ", "ae")) if not unicodedata.combining(c))
    return re.sub(r"[^a-z0-9]+", "-", sans).strip("-")


def existe(source):
    return os.path.exists(os.path.join(IMAGES, source + ".png"))


def fixes():
    plan = {}
    ico = [n for n in fichiers("icones")]
    ui = [n for n in ico if n.startswith(("ui-", "el-", "menu-")) or n == "coeur"]
    plats = {n for f in ("_plats", "_cles") for n in re.findall(r'"([a-z-]+)": [a-z_]+', open(os.path.join(ICI, "composes", f + ".py"), encoding="utf-8").read().split("RECETTES = {")[1].split("}")[0])}   # les plats et les clés composés, dans leur atlas à eux
    plan["icones-objets"] = {"max": 2048, "qualite": 84, "images": [{"nom": f"i:{n}", "source": f"icones/{n}", "cote": 146} for n in ico if n not in ui and n not in plats]}
    plan["icones-plats"] = {"max": 2048, "qualite": 84, "images": [{"nom": f"i:{n}", "source": f"icones/{n}", "cote": 146} for n in ico if n in plats]}
    plan["icones-ui"] = {"max": 2048, "qualite": 86, "images": [{"nom": f"u:{n}", "source": f"icones/{n}", "cote": 128} for n in ui]}
    for c in CLASSES:
        plan[f"sorts-{c}"] = {"max": 1024, "qualite": 84, "images": [{"nom": f"s:{c}-{i}", "source": f"sorts/{c}-{i}", "cote": 146} for i in range(1, 17)]}
    # Les recettes de famille, communes à tous les métiers (composes/_famille.py) : « s:famille-du-balai »
    plan["sorts-famille"] = {"max": 1024, "qualite": 84, "images": [{"nom": f"s:{n}", "source": f"sorts/{n}", "cote": 146} for n in fichiers("sorts") if n.startswith("famille-")]}
    plan["sorts-monstres"] = {"max": 1024, "qualite": 84, "images": [{"nom": f"s:{n}", "source": f"sorts/{n}", "cote": 146} for n in MONSTRE]}
    plan["effets"] = {"max": 2048, "qualite": 84, "images": [{"nom": n, "source": f"effets/{n}", "cote": 300} for n in fichiers("effets")]}
    h = fichiers("habits")
    plan["habits"] = {"max": 2048, "qualite": 88, "images": [{"nom": ("h:" if n.endswith(("-avant", "-arriere")) else "o:") + n, "source": f"habits/{n}", "haut": 215 if n.endswith(("-avant", "-arriere")) else 330} for n in h]}
    m, b = fichiers("monstres"), fichiers("boss")
    lot = [{"nom": f"p:{n}", "source": f"monstres/{n}", "cote": 112} for n in m] + [{"nom": f"p:{n}", "source": f"boss/{n}", "cote": 160} for n in b if n not in m] + [{"nom": f"p:{n}", "source": f"betes/{n}", "cote": 112} for n in fichiers("betes")]
    for i in range(0, len(lot), 210):
        plan[f"portraits-{i // 210 + 1}"] = {"max": 2048, "qualite": 84, "images": lot[i:i + 210]}
    return plan


CASE = 64 * 3.2                                            # pixels d'atlas par case de hauteur (FINESSE_DECOR, src/rendu/decors.ts)
HAUTS = {}
for f in glob.glob(os.path.join(RACINE, "art", "listes", "*.json")):
    L = json.load(open(f, encoding="utf-8"))
    for pl in (L if isinstance(L, list) else L.get("planches", [L])):
        for c in pl.get("cases", []):
            if c.get("haut"): HAUTS.setdefault(c["nom"], c["haut"])


def compagnons(castings):
    """Les 27 compagnons des pays, les 17 bêtes de l'Éleveur et les 2 d'Ella Trouvé (betes.py), à la taille où l'on les voit au pied (ou sous la selle) d'un artisan : src/rendu/montures.ts."""
    plan = {n: {"max": 2048, "qualite": 86, "images": []} for n in ("mascottes", "montures", "elevage", "elevage-montures")}
    for b in (x for f in ("elevage", "chasse") for x in json.load(open(os.path.join(RACINE, "docs", f + ".json"), encoding="utf-8"))["betes"]):
        n = slug(b["nom"]); plan["elevage-montures" if b["genre"] == "monture" else "elevage"]["images"].append({"nom": f"k:{n}", "source": f"betes/{n}", "haut": 330 if b["genre"] == "monture" else 150})
    for z, d in castings.items():
        k = d.get("compagnon") if z[0] != "_" else None
        if k: plan["montures" if k.get("genre") == "monture" else "mascottes"]["images"].append({"nom": f"k:{k['id']}", "source": f"monstres/{k['id']}", "haut": 330 if k.get("genre") == "monture" else 150})
    # Sur l'eau, chacun a sa saucière : de face et de dos dans le même cadre, qu'il ne faut pas rogner (composes/mer-de-creme.py)
    plan["montures"]["images"] += [{"nom": f"k:{n}", "source": f"composes/{n}", "haut": 330, "entier": True} for n in ("sauciere", "sauciere-dos")]
    return plan


def zones():
    plan, vus, dec_vus = {}, set(), set(); D = set(fichiers("decors")); M = set(fichiers("monstres")); B = set(fichiers("boss"))
    castings = {os.path.basename(f)[:-5]: json.load(open(f, encoding="utf-8")) for f in sorted(glob.glob(os.path.join(RACINE, "docs", "casting", "*.json")))}
    boss_de = {}
    for z, d in castings.items():
        if z[0] == "_": continue
        boss = d.get("boss"); boss = boss if isinstance(boss, list) else [boss] if boss else []
        # (id, taille) : hauteur en pixels proportionnelle à la taille à l'écran, bornée
        cr = [(m["id"], m.get("taille", 1)) for m in d.get("monstres", []) + d.get("invites", [])] + [(b["id"], b.get("taille", 2)) for b in boss]
        if d.get("compagnon"): cr.append((d["compagnon"]["id"], .7))
        cr += [(p["id"], p.get("taille", 1)) for p in d.get("pnj", []) if p["id"] in M]
        ims = []
        for i, t in cr:
            src = f"boss/{i}" if i in B else f"monstres/{i}" if i in M else None
            if src is None or i in vus: continue
            vus.add(i); ims.append({"nom": i, "source": src, "haut": round(min(440, max(190, 236 * t)))})
        plan[f"c-{z}"] = {"max": 2048, "qualite": 86, "images": ims}
        dd = []
        for x in d.get("decors", []):
            dd.append({"nom": x["id"], "source": decor(x["id"]), "haut": HAUTS.get(x["id"]) or round(x.get("hauteur", 1) * CASE)})
        for x in d.get("recoltes", []):
            if x["id"] in dec_vus: continue
            dd.append({"nom": x["id"], "source": decor(x["id"]), "haut": haut_recolte(x["id"], HAUTS.get(x["id"]) or 154)})
        # Les variantes d'un décor (« id~2 »), sa version sans rides d'eau quand on le pose à terre (« id--sec ») et les décors communs aux couleurs du pays (« <zone>--haie »), à la taille de leur modèle
        tailles = {x["nom"]: x["haut"] for x in dd}
        for n in fichiers("composes"):
            m = n.split("~")[0]; h = tailles.get(m.removesuffix("--sec")) if n not in tailles and m.removesuffix("--sec") in tailles else haut_commun(m.split("--")[1]) if m.startswith(z + "--") else None
            if h: dd.append({"nom": n, "source": f"composes/{n}", "haut": h})
        # Les signes de secrets composés pour cette zone
        dd += [{"nom": n, "source": f"composes/{n}", "haut": 260} for n in fichiers("composes") if n.startswith(f"secret-{z}-")]
        # Et ce que le jeu anime lui-même, dessiné à sa taille
        dd += [{"nom": n, "source": f"composes/{n}", "haut": 480, "entier": True} for n in fichiers("composes") if n.startswith(f"fx-{z}-")]
        dec_vus |= {x["nom"] for x in dd}; plan[f"d-{z}"] = {"max": 2048, "qualite": 84, "images": dd}
    # Ce qui reste : le chien boss final et ses deux aides, les sbires et les voyageurs
    for i in ("colissos", "metrognome-presse", "neon-relais"):
        if i in B and i not in vus: vus.add(i); plan["c-grand-fournil"]["images"].append({"nom": i, "source": f"boss/{i}", "haut": 440 if i == "colissos" else 300})
    plan["commis"] = {"max": 2048, "qualite": 86, "images": [{"nom": i, "source": f"monstres/{i}", "haut": 226} for i in sorted(M - vus)]}
    plan.update(compagnons(castings))
    # Les récoltes communes à plusieurs pays, et ce qui reste de toute récolte une fois cueillie (composes/_recoltes.py)
    plan["recoltes"] = {"max": 2048, "qualite": 86, "images": [{"nom": r["dessin"], "source": f"composes/{r['dessin']}", "haut": haut_recolte(r["dessin"], 176)} for r in json.load(open(os.path.join(RACINE, "donnees", "communs", "recoltes.json"), encoding="utf-8"))] + [{"nom": f"reste-{m}", "source": f"composes/reste-{m}", "haut": 100} for m in ("moissonneur", "cueilleur", "pecheur", "saunier", "bucheron")]}
    # Les curiosités semées dans tous les pays (composes/_curiosites.py), huit par planche : une carte n'en charge que deux
    curio = json.load(open(os.path.join(RACINE, "donnees", "communs", "curiosites.json"), encoding="utf-8"))
    for i in range(0, len(curio), 8):
        plan[f"curiosites-{i // 8 + 1}"] = {"max": 2048, "qualite": 85, "images": [{"nom": k["id"], "source": f"composes/{k['id']}", "haut": haut_curiosite(k)} for k in curio[i:i + 8]]}
    plan["communs"] = {"max": 2048, "images": [{"nom": i, "source": f"decors/{i}", "haut": HAUTS.get(i) or FIXES_COMMUNS[i]} for i in sorted(D - dec_vus) if i in FIXES_COMMUNS or HAUTS.get(i)]
                       + [{"nom": i, "source": f"composes/chez-soi-{i}", "haut": h} for i, h in MEUBLES.items() if existe(f"composes/chez-soi-{i}")]}
    return plan


# Les meubles de l'Arrière-boutique (composes/_chez-soi.py)
MEUBLES = {"lit-de-salade": 362, "pots-de-peinture": 217}
# Les seize premiers décors communs, à l'œil
FIXES_COMMUNS = {"pommier": 471, "rochers": 235, "mur-pierres": 194, "meule-paille": 256, "maison-normande": 594, "puits": 308, "etal": 348, "lanterne": 358, "four-pain": 348, "pancarte": 235, "caisses": 204, "tonneau": 174,
                 "touffe-herbe": 102, "fleurs-champs": 102, "cailloux-fougere": 86, "cloture": 154,
                 # Le village avant et après la victoire (composes/_village.py)
                 "etal-ferme": 348, "affiche": 330, "fanion": 72, "fanion~2": 72, "fanion~3": 72, "corde": 10}


def haut_commun(n): return HAUTS.get(n) or FIXES_COMMUNS[n]


# Un arbre où l'on récolte arrive au menton d'un artisan ; le reste, à la taille
ARBRES = {"arbre-a-fagots", "chene-a-rouleaux", "chene-liege", "cannelier", "vanillier", "chene-alimentaire", "palettuvier", "petit-bouleau", "peut-hetre", "vanillier-nu-pieds", "vanillier-sous-le-vent", "buis-cotte", "cep-pas-moi", "saule-dat",
          "mat-tiere-premiere", "cerisier-porte-guigne", "dattier-du-jour", "prunier-verbal", "carambolier-filant", "badianier-du-campeur", "ne-m-houbliez-pas"}


def haut_curiosite(k):
    """Une curiosité tient sur une case : jamais plus large qu'une case et quart."""
    from PIL import Image
    f = os.path.join(IMAGES, "composes", k["id"] + ".png"); l, h = Image.open(f).size if os.path.exists(f) else (1, 1); return round(min(k["hauteur"] * CASE, 1.28 * CASE * h / l))


def haut_recolte(n, haut): return 236 if n in ARBRES else min(haut, 176)


if __name__ == "__main__":
    chemin = os.path.join(RACINE, "art", "atlas.json"); ancien = json.load(open(chemin, encoding="utf-8")) if os.path.exists(chemin) else {}
    plan = {**ancien, **fixes(), **zones()}; plan.pop("proto-monstres", None)
    for nom, a in plan.items():
        manque = [e["source"] for e in a["images"] if not existe(e["source"])]
        if manque: print(nom, "images absentes :", *manque)
        a["images"] = [e for e in a["images"] if existe(e["source"])]
    json.dump(plan, open(chemin, "w", encoding="utf-8"), ensure_ascii=False, indent=1)
    print(len(plan), "atlas,", sum(len(a["images"]) for a in plan.values()), "images")
