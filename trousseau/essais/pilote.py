#!/usr/bin/env python3
"""Essais de Trousseau sur un téléphone Android simulé : installe l'appli, pose un code et une empreinte, puis joue les
scénarios comme le ferait un doigt. Seulement Python (3.10 ou plus récent) et adb.

    pilote.py --appli Trousseau.apk --cible Cible.apk --sortie resultats [--ancienne publiee.apk] [--seulement a,b]

Code de sortie : 0 tout est bon ; 1 au moins un scénario raté ; 2 le téléphone simulé n'est pas prêt (l'appli n'est pas
en cause). Tout est dans le dossier de sortie : bilan.md, resultats.json, captures, fenêtres décrites, journaux.
"""
import argparse
import json
import os
import re
import shlex
import signal
import subprocess
import sys
import time
import traceback
import xml.etree.ElementTree as ET
from pathlib import Path

# ═══ 1. CE QUE LE PILOTE CONNAÎT DE L'APPLI : la seule partie à retoucher quand les écrans changent ═══════════════════
# Un repère = des essais séparés par « | » (avec des espaces), pris dans l'ordre. id= : identifiant de la vue ; dit= :
# texte, description ou indice. La suite est une expression régulière qui doit couvrir tout le texte, sans tenir compte
# des majuscules. --reperes fichier.json remplace des lignes sans toucher au programme.

PAQUET = "fr.trousseau.clavier"  # remplacé par le nom lu dans l'APK

REPERES = {
    # Appli : l'accueil, tant que le clavier n'est ni autorisé ni choisi
    "activer": "dit=ouvrir la liste des claviers",
    "choisir": "dit=choisir trousseau",
    "nom_du_clavier": "dit=trousseau",  # dans les listes d'Android
    # Appli : la liste. Coffre vide, trois lignes « Ajouter… » ; sinon des pastilles, et en bas un bouton qui les suit.
    "pastille_motdepasse": "id=pastille_MOT_DE_PASSE",
    "pastille_carte": "id=pastille_CARTE",
    "pastille_email": "id=pastille_EMAIL",
    "ajouter_motdepasse": "id=ajouter_mot_de_passe | dit=ajouter un mot de passe",
    "ajouter_carte": "id=ajouter_carte | dit=ajouter une carte",
    "ajouter_email": "id=ajouter_email | dit=ajouter un e-mail",
    "compris": "dit=compris",  # l'aide montrée une seule fois, après la première fiche
    "champ_rechercher": "id=rechercher",
    # Appli : une fiche ouverte, et les petites fenêtres
    "copier": "id=copier_MOT_DE_PASSE",
    "modifier": "id=modifier",
    "supprimer": "id=supprimer",
    "confirmer": "id=confirmer | dit=supprimer",
    "ok": "dit=ok",
    # Appli : les formulaires
    "champ_nom": "id=nom",
    "champ_identifiant": "id=identifiant",
    "champ_motdepasse": "id=motdepasse",
    "champ_numero": "id=numero",
    "champ_expiration": "id=expiration",
    "champ_cvc": "id=cvc",
    "champ_titulaire": "id=titulaire",
    "champ_adresse": "id=adresse",
    "enregistrer": "id=enregistrer",
    # Appli : les réglages et la sauvegarde
    "reglages": "id=reglages",
    "reglages_clavier": "id=reglages_clavier",
    "licences": "id=licences",
    "lire_licence": "dit=lire la licence",
    "sauvegarde": "id=sauvegarde",
    "activer_sauvegarde": "id=activer",
    "champ_question": "id=question",
    "champ_reponse": "id=reponse",
    "champ_mot_de_passe": "id=mot_de_passe",
    "continuer": "id=continuer",
    "endroit": "id=endroit",
    "restaurer": "id=restaurer | dit=restaurer une sauvegarde",
    "reprendre": "id=confirmer | dit=continuer",  # après une restauration : tenir à jour ce même fichier
    # Clavier : la touche du coffre, puis les pastilles qui remplacent les mots tant que le panneau est ouvert
    "coffre": "id=touche_coffre | dit=(ouvrir )?(le |mon )?(coffre|trousseau)",
    "panneau_motdepasse": "dit=mots de passe(, sélectionné)?",
    "panneau_carte": "dit=cartes(, sélectionnée?)?",
    "panneau_email": "dit=e-mails(, sélectionné)?",
    # Clavier : les boutons de la fiche ouverte. Celui de la date est le seul à montrer une valeur : « Expire 12/31 ».
    "piece_identifiant": "dit=(écrire : )?identifiant",
    "piece_motdepasse": "dit=(écrire : )?mot de passe",
    "piece_numero": "dit=(écrire : )?(num[ée]ro|n°).*",
    "piece_expiration": "dit=(écrire : )?(expiration|expire|date).*",
    "piece_cvc": "dit=(écrire : )?(cvc|cvv|cryptogramme|code de sécurité).*",
    "piece_titulaire": "dit=(écrire : )?(titulaire|nom sur la carte).*",
    "refermer_fiche": "dit=refermer la fiche.*",  # la croix, à leur droite
}

# Données inventées, reconnaissables dans un journal ou un fichier. Le numéro est celui, public, des cartes d'essai.
FICHES = {
    "motdepasse": {"nom": "Boutique Fictive", "identifiant": "jeanne.essai", "motdepasse": "Tulipe-42zkQ!"},
    "autre": {"nom": "Jardin Fictif", "identifiant": "paul.essai", "motdepasse": "Pivoine-77wxB?"},
    "carte": {"nom": "Carte Fictive", "numero": "4242424242424242", "expiration": "12/31", "cvc": "737",
              "titulaire": "JEANNE ESSAI"},
    "email": {"nom": "Courrier Fictif", "adresse": "jeanne.essai@example.org"},
}
QUATRE = tuple(FICHES)  # celles que la plupart des scénarios se partagent
CONTACTS = tuple(f"contact{i}" for i in range(1, 6))  # avec elles, assez de fiches pour que l'appli propose de chercher
FICHES["passagere"] = {"nom": "Atelier Fictif", "identifiant": "lea.essai", "motdepasse": "Muguet-18vbN;"}
FICHES["lointaine"] = {"nom": "Voyage Fictif", "adresse": "voyage@example.org"}
FICHES |= {c: {"nom": f"Contact {c[-1]}", "adresse": f"{c}@example.org"} for c in CONTACTS}
GENRE = {cle: "carte" if "numero" in f else "motdepasse" if "motdepasse" in f else "email" for cle, f in FICHES.items()}
FICHIER = "Sauvegarde Trousseau.html"
QUESTION = "Quel était le surnom de ma grand-mère ?"
# La réponse et le mot de passe comme un téléphone peut les écrire (« œ », apostrophe courbe, « é » en deux morceaux, « fi » d'un seul
# tenant, « n° », chiffre large, espace insécable), puis comme une personne les retape sur un ordinateur, d'après son papier. « € » :
# les deux doivent aussi en faire les mêmes octets.
REPONSE = ("Mamie C\u0153ur d\u2019E\u0301te\u0301 n\u00b0 \uff12", "mamie coeur d'ete no 2")
MOT_DE_PASSE = ("quatre\u00a0mots jamais re\u0301unis en\ufb01n 5\u202f\u20ac", "Quatre mots JAMAIS reunis en fin 5 \u20ac")
MODIFIE = "Jonquille-63rtK"  # le nouveau mot de passe de la fiche passagère
GROUPES = "4242 4242 4242 4242"  # le numéro de la carte, comme il se lit
SECRETS = [FICHES[c]["motdepasse"] for c in ("motdepasse", "autre", "passagere")] + [
    FICHES["carte"]["numero"], GROUPES, *REPONSE, *MOT_DE_PASSE, MODIFIE]
VISIBLES = ["Boutique Fictive", "jeanne.essai", "Jardin Fictif", "paul.essai", "Carte Fictive", "Courrier Fictif",
            "jeanne.essai@example.org"]
CORRECTEUR_PRET = "dictionnaire chargé en"  # ce que notre moteur écrit dans le journal une fois prêt
CODE = "2580"  # le code du téléphone simulé
MINUTE = int(os.environ.get("MINUTE", "60"))  # durée pendant laquelle les autres parties d'une fiche restent offertes
CALCUL = 75  # deux millions de tours pour chaque essai d'un mot de passe de sauvegarde : c'est fait exprès

# ═══ 2. CE QUE LE PILOTE CONNAÎT D'ANDROID (français et anglais) ═════════════════════════════════════════════════════

CIBLE = "fr.essai.cible"
YEUX = CIBLE + "/.Yeux"
SYSTEME = {
    # Demande d'empreinte (com.android.systemui)
    "invite": "id=(biometric_icon|biometric_icon_frame|biometric_scrollview|lockPassword|lockPattern|button_use_credential|"
              "cred_pin_pad|compose_credential_view)",
    "invite_code": "id=button_use_credential | dit=(utiliser|use) .*(code|pin|mot de passe|password|schéma|pattern).*",
    "invite_annuler": "id=button_negative | dit=(annuler|cancel)",
    "saisie_code": "id=(lockPassword|password_entry|pinEntry|cred_pin_pad)",
    "pave": "id=cred_pin_pad",  # Android 17 a son propre pavé de chiffres ; avant, c'est un champ de saisie
    "pave_valider": "id=key_enter",
    # Pose de l'empreinte (com.android.settings)
    "suite": "dit=(suivant|next|plus|more|j.accepte|i agree|agree|accepter|continuer|continue|démarrer|start|activer)",
    "fini": "dit=(ok|terminé|done|terminer|finish)",
    "accepter": "id=button1 | dit=ok",  # avertissements d'Android avant d'autoriser un clavier
    "patienter": "id=aerr_wait | dit=(attendre|wait)",  # « … ne répond pas »
    # Choix d'un fichier (com.android.documentsui)
    "enregistrer_ici": "id=button1",
    "tiroir": "dit=(afficher les répertoires racines|show roots)",
    "drive": "dit=drive",  # celui de rechange, cible/…/Drive.java
    "mon_drive": "dit=mon drive",
}
TOUCHES = {" ": r"(?s).*\b(espace|space)\b.*", "maj": r"maj|shift", "symboles": r"symboles|symbols",
           "lettres": r"lettres|letters", "retour": r"supprimer|delete",
           "\n": r"entrée|retour|accès|suiv\.|effectué|envoyer|rechercher|return|enter|go|next|done|send|search"}
OU = {
    "clavier": lambda f: f["type"] == 2,
    "systeme": lambda f: f["paquet"] == "com.android.systemui",
    "reglages": lambda f: f["paquet"].startswith("com.android.settings"),
    "appli": lambda f: f["paquet"] == PAQUET and f["type"] != 2,
    "cible": lambda f: f["paquet"] == CIBLE,
    # La liste « Choisir le mode de saisie » : une fenêtre d'Android, ou de son interface depuis Android 17.
    "choix": lambda f: f["paquet"] == "android" or (f["paquet"] == "com.android.systemui" and f["type"] == 1),
    "fichiers": lambda f: f["paquet"].endswith(".documentsui"),
}

# ═══ 3. OUTILS ════════════════════════════════════════════════════════════════════════════════════════════════════════

SERIE = "emulator-5554"
LENTEUR = float(os.environ.get("LENTEUR", "1"))  # multiplie tous les délais (téléphone simulé sans accélération)
SORTIE = Path("resultats")
RACINE = False  # adb a les droits root (images Android « default » et « google_apis »)


class Echec(Exception):
    """Ce qu'on voit n'est pas ce qu'on attend : l'appli est en cause."""


class Panne(Exception):
    """Le téléphone simulé ou l'outillage ne répond pas : l'appli n'est pas en cause."""


def dire(texte):
    print(f"{time.strftime('%H:%M:%S')} {texte}", flush=True)


def adb(*args, delai=60, brut=False):
    """Lance adb ; réessaie quand la liaison est tombée (l'émulateur passe parfois « offline » un instant)."""
    for _ in range(4):
        try:
            r = subprocess.run(["adb", "-s", SERIE, *args], capture_output=True, timeout=delai * LENTEUR)
        except subprocess.TimeoutExpired:
            raise Panne(f"adb {' '.join(args)[:80]} : pas de réponse en {delai * LENTEUR:.0f} s")
        erreurs = r.stderr.decode("utf-8", "replace")
        if r.returncode and re.search(r"device offline|device '.*' not found|no devices|closed|connection reset", erreurs):
            dire(f"  liaison adb perdue ({erreurs.strip()[:80]}), nouvel essai")
            time.sleep(3)
            subprocess.run(["adb", "-s", SERIE, "reconnect"], capture_output=True)
            time.sleep(3)
            continue
        return r.stdout if brut else r.stdout.decode("utf-8", "replace").replace("\r\n", "\n") + erreurs
    raise Panne(f"adb {' '.join(args)[:80]} : liaison perdue")


def shell(commande, delai=60):
    return adb("shell", commande, delai=delai)


def console(*args):
    """Commande à l'émulateur lui-même. « adb emu » rend 0 même quand la console répond KO."""
    r = adb("emu", *args)
    if "KO" in r:
        raise Panne(f"console de l'émulateur, {' '.join(args)} : {r.strip()}")
    return r


def attendre(condition, quoi, delai=15, pas=0.25, sinon=Echec):
    """Répète condition() jusqu'à une réponse vraie, qu'elle rend. sinon=None : rend None au lieu de se plaindre."""
    fin = time.monotonic() + delai * LENTEUR
    while True:
        reponse = condition()
        if reponse:
            return reponse
        if time.monotonic() > fin:
            if sinon is None:
                return None
            raise sinon(f"toujours pas après {delai * LENTEUR:.0f} s : {quoi}")
        time.sleep(pas)


# ─── Voir ─────────────────────────────────────────────────────────────────────────────────────────────────────────────

def regarder():
    """Ce que rend le service d'accessibilité de la cible (voir cible/…/Yeux.java), ou None s'il n'est pas branché."""
    regarder.numero += 1
    for _ in range(20):  # la même lecture, redemandée tant qu'elle n'est pas finie
        s = shell(f"dumpsys activity service {YEUX} {regarder.debut}-{regarder.numero}")
        m = re.search(r"^\s*YEUX (\{.*\})\s*$", s, re.M)
        if m:
            return json.loads(m[1])["fenetres"]
        if not re.search("YEUX_EN_COURS|Timeout", s):
            return None


regarder.numero, regarder.debut = 0, int(time.time())


def fenetres():
    """Toutes les fenêtres à l'écran, celle du dessus d'abord, chacune avec ses nœuds à plat."""
    fs = regarder() or (brancher_les_yeux() and regarder()) or fenetres_uiautomator()
    for f in fs:
        f.setdefault("paquet", "")
        for n in f["noeuds"]:  # « Supprimer « X » ? » s'écrit avec des espaces insécables
            for quoi in ("texte", "desc", "indice"):
                n[quoi] = re.sub("[\u00a0\u202f]", " ", n[quoi] or "")
        replacer_touches(f)
    return fs


def fenetres_uiautomator():
    """Secours si le service d'accessibilité de la cible n'est pas branché. Lent, et souvent sans les touches."""
    for _ in range(3):
        s = shell("uiautomator dump --windows /data/local/tmp/f.xml >/dev/null; cat /data/local/tmp/f.xml; "
                  "rm -f /data/local/tmp/f.xml", delai=40)
        if "<displays" in s:
            break
        time.sleep(1)
    else:
        raise Panne(f"aucune description de l'écran : {s[:200]}")
    noms = {"TYPE_APPLICATION": 1, "TYPE_INPUT_METHOD": 2, "TYPE_SYSTEM": 3}
    fs = []
    for w in ET.fromstring(s[s.index("<"):s.rindex(">") + 1]).iter("window"):
        nds = []

        def decrire(x, parent):
            moi = len(nds)
            oui = lambda k: x.get(k) == "true"
            nds.append({"parent": parent, "id": x.get("resource-id", "").split("/")[-1], "classe": x.get("class"),
                        "texte": x.get("text"), "indice": x.get("hint") or "", "desc": x.get("content-desc"),
                        "cadre": [int(v) for v in re.findall(r"-?\d+", x.get("bounds"))], "visible": True,
                        "cliquable": oui("clickable"), "secret": oui("password"), "saisie": "EditText" in x.get("class", ""),
                        "vise": oui("focused"), "actif": oui("enabled"), "defile": oui("scrollable")})
            for e in x.findall("node"):
                decrire(e, moi)

        racine = w.find("hierarchy/node")
        if racine is not None:
            decrire(racine, -1)
        fs.append({"titre": w.get("title"), "type": noms.get(w.get("type"), 0), "active": w.get("active") == "true",
                   "couche": int(w.get("layer", 0)), "cadre": [int(v) for v in re.findall(r"-?\d+", w.get("bounds"))],
                   "paquet": racine.get("package", "") if racine is not None else "", "noeuds": nds})
    return sorted(fs, key=lambda f: -f["couche"])


def replacer_touches(f):
    """HeliBoard donne la place de ses touches par rapport à la vue du clavier et non à l'écran (son fournisseur de
    nœuds, recréé à chaque appel, ne connaît pas la place de la vue). On corrige, sauf si c'est un jour réparé."""
    for rang, vue in enumerate(f["noeuds"]):
        touches = [n for n in f["noeuds"] if n["parent"] == rang and n["classe"].endswith("Key")]
        if touches and min(t["cadre"][1] for t in touches) < vue["cadre"][1] - 4:
            dx, dy = vue["cadre"][:2]
            for t in touches:
                g, h, d, b = t["cadre"]
                t["cadre"] = [g + dx, h + dy, d + dx, b + dy]


def centre(n):
    if "cadre" in n:
        g, h, d, b = n["cadre"]
        return (g + d) // 2, (h + b) // 2
    return n["x"] + n["l"] // 2, n["y"] + n["h"] // 2  # champ rendu par cible()


def noeuds(ou=None, fs=None):
    for f in fs if fs is not None else fenetres():
        if ou is None or OU[ou](f):
            for n in f["noeuds"]:
                g, h, d, b = n["cadre"]
                if n["visible"] and d > g and b > h:
                    yield n


def mots(n):
    return [t for t in (n["texte"], n["desc"], n["indice"]) if t]


def chercher(repere, ou=None, fs=None):
    """Tous les nœuds qui répondent au premier essai fructueux du repère."""
    tous = list(noeuds(ou, fs))
    for essai in repere.split(" | "):
        genre, motif = essai.strip().split("=", 1)
        r = re.compile(motif, re.I | re.S)
        bons = [n for n in tous if (r.fullmatch(n["id"]) if genre == "id" else any(r.fullmatch(m.strip()) for m in mots(n)))]
        if bons:
            return bons
    return []


def trouver(repere, ou=None, fs=None):
    return next(iter(chercher(repere, ou, fs)), None)


def lisible(ou=None, fs=None):
    """Tout ce qui est écrit à l'écran (ou dans une sorte de fenêtre), en une chaîne."""
    return "\n".join(m for n in noeuds(ou, fs) for m in mots(n))


def cible(ecran=None):
    """L'état de l'appli cible : valeur, place et composition de chaque champ (voir cible/…/Base.java)."""
    etats = [json.loads(x) for x in re.findall(r"^\s*CIBLE (\{.*\})\s*$", shell(f"dumpsys activity {CIBLE}"), re.M)]
    if ecran:
        etats = [e for e in etats if e["ecran"] == ecran]
    return next((e for e in etats if e["premier_plan"]), etats[0] if etats else None)


def valeur(champ, ecran=None):
    e = cible(ecran)
    return e["champs"][champ]["valeur"] if e else None


# ─── Agir ─────────────────────────────────────────────────────────────────────────────────────────────────────────────

def taper_ici(x, y):
    shell(f"input tap {x} {y}")


def accueil():
    """La touche Accueil. Android la traite un peu après : sans attendre, elle recouvrirait l'écran ouvert juste ensuite."""
    shell("input keyevent 3")
    attendre(lambda: any(f["type"] == 1 and f["focus"] and "launcher" in f["paquet"] for f in fenetres()), "", 5, sinon=None)


def toucher(repere, ou=None, delai=10, quoi=None, sinon=Echec):
    """Un bouton éteint compte pour absent : on attend qu'il s'allume."""
    n = attendre(lambda: (n := trouver(repere, ou)) and n["actif"] and n, f"voir « {quoi or repere} »", delai, sinon=sinon)
    taper_ici(*centre(n))
    return n


def interrupteur(repere, ou):
    """Le bouton à glissière d'une ligne de réglages : il porte le nom cherché, ou se trouve sur la même ligne."""
    fs = fenetres()
    boutons = [n for n in noeuds(ou, fs) if re.search("Switch|CheckBox", n["classe"])]
    for n in chercher(repere, ou, fs):
        g, h, d, b = n["cadre"]
        for bouton in boutons:
            if n is bouton or bouton["cadre"][1] <= (h + b) // 2 <= bouton["cadre"][3]:
                return bouton
    return None


def glisser_vers_le_haut(ou, part=0.5):
    """part : de quelle fraction de la hauteur visible."""
    # Entre deux écrans, la fenêtre disparaît un instant.
    g, h, d, b = attendre(lambda: next((f["cadre"] for f in fenetres() if OU[ou](f)), None), f"une fenêtre ({ou})", 10)
    if ou == "clavier":  # la fenêtre du clavier couvre parfois tout l'écran : on se règle sur ce qu'on y voit
        g, h, d, b = union_visible("clavier")
    elif trouver("id=.+ | dit=.+", "clavier"):
        b = min(b, union_visible("clavier")[1])
    x = (g + d) // 2
    depart = h + (b - h) * 3 // 4
    shell(f"input swipe {x} {depart} {x} {depart - int((b - h) * part)} 400")
    time.sleep(0.5 * LENTEUR)


def union_visible(ou):
    """Le rectangle de ce qui se lit ou se touche. Les conteneurs n'y comptent pas : ceux de HeliBoard, vides, couvrent
    tout l'écran au-dessus du clavier."""
    cadres = [n["cadre"] for n in noeuds(ou) if mots(n) or n["cliquable"]]
    if not cadres:
        raise Echec(f"rien de visible ({ou})")
    return min(c[0] for c in cadres), min(c[1] for c in cadres), max(c[2] for c in cadres), max(c[3] for c in cadres)


def en_defilant(repere, ou):
    """L'élément cherché, en faisant défiler jusqu'au bout s'il le faut ; None s'il n'y est pas."""
    avant = None
    while not (n := trouver(repere, ou)):
        vu = lisible(ou)
        if vu == avant:
            return None
        avant = vu
        glisser_vers_le_haut(ou)
    return n


def toucher_en_cherchant(repere, ou, quoi):
    """Comme toucher(), en faisant défiler si besoin."""
    n = attendre(lambda: trouver(repere, ou), quoi, delai=6, sinon=None) or en_defilant(repere, ou)
    if not n:
        raise Echec(f"introuvable, même en faisant défiler : {quoi}")
    taper_ici(*centre(n))
    return n


def toucher_dans_la_bande(repere, quoi):
    """Un bouton de la bande au-dessus des touches ; ceux qui dépassent à droite viennent en la faisant défiler."""
    for _ in range(4):
        n = attendre(lambda: trouver(repere, "clavier"), quoi, 4, sinon=None)
        if n:
            taper_ici(*centre(n))
            return
        y, large = centre(attendre(lambda: trouver(REPERES["coffre"], "clavier"), "touche Coffre"))[1], union_visible("clavier")[2]
        shell(f"input swipe {large * 7 // 10} {y} {large // 10} {y} 300")
        time.sleep(0.5 * LENTEUR)
    raise Echec(f"absent de la bande du clavier : {quoi} ; on y lit : {lisible('clavier')[:200]}")


def touches(fs=None):
    """{description: centre} des touches du clavier affiché : celles que HeliBoard décrit, sinon les vues qu'on peut toucher."""
    fs = fs if fs is not None else fenetres()
    ns = [n for f in fs if OU["clavier"](f) for n in f["noeuds"] if mots(n)]
    t = {}
    for n in [n for n in ns if n["classe"].endswith("Key")] or [n for n in ns if n["cliquable"] and n["visible"]]:
        nom = n["desc"] or n["texte"]
        m = re.fullmatch(r"(.) majuscule|Capital (.)", nom)  # « I majuscule », pour ne pas le confondre avec un l
        t.setdefault(m[1] or m[2] if m else nom, centre(n))
    return t or grille(fs)


def grille(fs):
    """Dernier secours, sans description des touches : la place des lettres d'un AZERTY avec rangée de chiffres."""
    vue = trouver("id=keyboard_view", "clavier", fs)
    if not vue:
        return {}
    g, h, d, b = vue["cadre"]
    t = {}
    for r, rang in enumerate(["1234567890", "azertyuiop", "qsdfghjklm", "⇧wxcvbn'⌫"]):
        larg = (d - g) / 10
        for c, car in enumerate(rang):
            debut = 0 if len(rang) == 10 or car == "⇧" else 0.5
            t[{"⇧": "Maj", "⌫": "Supprimer"}.get(car, car)] = (int(g + (c + debut + 0.5) * larg), int(h + (r + 0.5) * (b - h) / 5))
    return t | {" ": (int(g + (d - g) * 0.5), int(h + 4.5 * (b - h) / 5)), ".": (int(g + (d - g) * 0.8), int(h + 4.5 * (b - h) / 5))}


def touche(nom, t):
    if nom in t:
        return t[nom]
    motif = TOUCHES.get(nom)
    return next((xy for d, xy in t.items() if re.fullmatch(motif, d.strip(), re.I)), None) if motif else None


def ecrire(texte):
    """Écrit au clavier, touche par touche, au rythme d'une frappe rapide. Relit les touches dès qu'elles ont pu changer."""
    t = {}
    for car in texte:
        for _ in range(6):
            t = t or attendre(touches, "les touches du clavier", sinon=Panne)
            place = touche(car, t)
            if place:
                break
            if car.isalpha() and touche(car.swapcase(), t):
                autre = touche("maj", t)
            elif car.isalpha():
                autre = touche("lettres", t)
            else:
                autre = touche("symboles", t)
            if not autre:
                raise Panne(f"aucune touche pour « {car} » ; touches vues : {' '.join(t)}")
            taper_ici(*autre)
            time.sleep(0.25 * LENTEUR)
            t = {}
        else:
            raise Panne(f"impossible d'atteindre « {car} »")
        taper_ici(*place)
        if not car.islower():
            time.sleep(0.15 * LENTEUR)
        if not (car.islower() and touche("a", t)):
            t = {}


def viser(champ, ecran="Natif", vider=True):
    """Ouvre l'appli cible sur un champ, clavier affiché, et rend son état. Sans « clear-top », Android se contente de
    ramener la cible telle qu'elle était, par exemple avec sa page web encore posée sur l'écran demandé."""
    shell(f"am start --activity-clear-top -n {CIBLE}/.{ecran} --es champ {champ} --ez vider {str(vider).lower()}")
    attendre(lambda: (e := cible(ecran)) and e["premier_plan"] and e["champs"], f"écran {ecran} de la cible", 20, sinon=Panne)
    if ecran == "Web":  # une page web n'ouvre le clavier que sur un vrai toucher
        if vider:
            attendre(lambda: not any(c["valeur"] for c in cible(ecran)["champs"].values()), "page vide", sinon=Panne)
        time.sleep(0.5 * LENTEUR)
        taper_ici(*centre(cible(ecran)["champs"][champ]))
    pret = lambda: cible(ecran)["champs"][champ]["vise"] and trouver("id=.+ | dit=.+", "clavier")
    if ecran != "Web" and not attendre(pret, "", 15, sinon=None):  # vu une fois sur Android 14 : la cible perd le curseur
        noter(f"« {champ} » ({ecran}) a perdu le curseur pendant que le clavier s'ouvrait : champ retouché")
        taper_ici(*centre(cible(ecran)["champs"][champ]))
    attendre(pret, f"clavier ouvert sur le champ « {champ} » ({ecran})", 20)
    return cible(ecran)


def photo(nom):
    """Deux captures : celle du téléphone (noire là où l'appli l'interdit) et celle de l'émulateur (tout)."""
    fichier = SORTIE / f"{photo.rang:02d}-{nom}.png"
    photo.rang += 1
    fichier.write_bytes(adb("exec-out", "screencap", "-p", brut=True))
    try:
        dossier = SORTIE / "hote"
        dossier.mkdir(exist_ok=True)
        avant = set(dossier.iterdir())
        console("screenrecord", "screenshot", str(dossier.resolve()))
        attendre(lambda: set(dossier.iterdir()) - avant, "capture de l'émulateur", 5, sinon=Panne).pop().rename(
            dossier / fichier.name)
    except (Panne, OSError) as e:
        dire(f"  (pas de capture côté émulateur : {e})")
    return fichier


photo.rang = 1


def protege():
    """L'écran de l'appli est-il interdit de capture ?"""
    vues = re.split(r"\n\s*Window #", shell("dumpsys window windows"))
    return any(re.search(r"\bfl=[^\n]*\bSECURE\b", v) for v in vues if re.match(rf"[^\n]*{re.escape(PAQUET)}/", v))


# ─── Le Google Drive de rechange, dans l'appli cible (voir cible/…/Drive.java) ────────────────────────────────────────────

def drive(commande):
    return shell(f"run-as {CIBLE} sh -c {shlex.quote('cd files/drive && ' + commande)}").strip()


def versions():
    """« fichier/version » de tout ce que Drive garde, la plus ancienne d'abord. La version 0 est le fichier vide, tout juste créé."""
    return sorted(drive("ls -d [0-9]*/[0-9]* 2>/dev/null").split(), key=lambda v: [int(n) for n in v.split("/")])


def page_de_drive():
    """La dernière version de la sauvegarde. Elle ne dit rien à qui n'a pas la réponse et le mot de passe."""
    attendre(lambda: versions() and not versions()[-1].endswith("/0"), "", 5, 0.5, None)  # Drive finit d'écrire après avoir rendu la main
    octets = adb("exec-out", f"run-as {CIBLE} cat files/drive/{versions()[-1]}", brut=True)
    contenu = octets.decode("utf-8", "replace")
    verifier(re.search(r'"format"\s*:\s*"trousseau-page"', contenu), "Drive a reçu une sauvegarde de Trousseau", contenu[:200])
    en_clair = [v for v in VISIBLES + SECRETS if v in contenu]
    verifier(not en_clair, "ni nom, ni adresse, ni secret ne s'y lit", str(en_clair))
    return octets


def garder_pour_un_navigateur(octets, *cles):
    """La page, et ce qu'un vrai navigateur doit y lire sur un ordinateur (trousseau/page/essayer.mjs)."""
    noms = {"identifiant": "Identifiant", "motdepasse": "Mot de passe", "numero": "Numéro", "expiration": "Expiration", "cvc": "Code au dos",
            "titulaire": "Titulaire", "adresse": "Adresse e-mail"}
    fiches = {FICHES[c]["nom"]: {noms[p]: GROUPES if p == "numero" else v for p, v in FICHES[c].items() if p != "nom"} for c in cles}
    dossier = SORTIE / "drive"
    dossier.mkdir(exist_ok=True)
    page = dossier / f"sauvegarde-{len(list(dossier.glob('*.html'))) + 1}.html"
    page.write_bytes(octets)
    attendu = {"question": QUESTION, "reponse": REPONSE[1], "motDePasse": MOT_DE_PASSE[1], "fiches": fiches}
    Path(f"{page}.json").write_text(json.dumps(attendu, ensure_ascii=False, indent=1), "utf-8")


def entrer_dans_mon_drive():
    attendre(lambda: any(noeuds("fichiers")), "la fenêtre de fichiers d'Android", 20)
    deja = attendre(lambda: trouver(SYSTEME["mon_drive"], "fichiers"), "", 8, sinon=None)
    if not verifier(deja, "la fenêtre de fichiers s'ouvre dans Drive", lisible("fichiers")[:200]):
        toucher(SYSTEME["tiroir"], "fichiers", quoi="menu des emplacements", sinon=Panne)
        toucher(SYSTEME["drive"], "fichiers", quoi="Drive", sinon=Panne)
    toucher(SYSTEME["mon_drive"], "fichiers", quoi="Mon Drive", sinon=Panne)


# ─── Empreinte ────────────────────────────────────────────────────────────────────────────────────────────────────────


def attend_un_doigt():
    """Qui écoute le lecteur (state 2 = démarré) ? Un toucher envoyé trop tôt, pendant que la demande s'anime, est perdu."""
    m = re.search(r"Current operation: (.*Fingerprint(?:Authentication|Enroll)Client.*), State: 2\b", shell("dumpsys fingerprint"))
    return m and m[1]


def doigt(numero=1):
    """Doigt 1 : le bon ; un autre numéro : un inconnu."""
    console("finger", "touch", str(numero))
    time.sleep(0.5)
    console("finger", "remove", str(numero))


def invite(fs=None):
    return trouver(SYSTEME["invite"], "systeme", fs)


def donner_empreinte(quoi, delai=15):
    attendre(invite, f"demande d'empreinte ({quoi})", delai)
    for _ in range(4):
        attendre(attend_un_doigt, "lecteur prêt", 10, sinon=Panne)
        time.sleep(0.3)
        doigt()
        if attendre(lambda: not invite(), "", 4, sinon=None):
            refermer_le_coffre.ouvert = time.monotonic()
            return
        dire("  empreinte pas encore prise en compte, nouvel essai")
    raise Panne("l'empreinte simulée n'est pas acceptée par le système")


def donner_code(quoi, pendant=lambda: None):
    """pendant : ce qu'il faut regarder quand la page du code est ouverte, avant d'y taper."""
    attendre(invite, f"demande d'empreinte ({quoi})", 15)
    toucher(SYSTEME["invite_code"], "systeme", quoi="Utiliser le code")
    attendre(lambda: trouver(SYSTEME["saisie_code"], "systeme"), "saisie du code", 10)
    time.sleep(0.7 * LENTEUR)
    pendant()
    if trouver(SYSTEME["pave"], "systeme"):
        for chiffre in CODE:
            toucher(f"dit={chiffre}", "systeme")
        toucher(SYSTEME["pave_valider"], "systeme")
    else:
        shell(f"input text {CODE}")
        shell("input keyevent 66")
    attendre(lambda: not invite(), "code accepté", 10)
    refermer_le_coffre.ouvert = time.monotonic()


def fermer_invite():
    """Annuler, ou la touche Retour quand il n'y a pas de bouton. La première ne ferme parfois que le clavier."""
    b = trouver(SYSTEME["invite_annuler"], "systeme")
    if b:
        taper_ici(*centre(b))
    for _ in range(3):
        if attendre(lambda: not invite(), "", 3, sinon=None):
            return
        shell("input keyevent 4")
    raise Echec("la demande d'empreinte ne se ferme pas")


# ─── Verrouillage ─────────────────────────────────────────────────────────────────────────────────────────────────────

def verrouille():
    return bool(re.search(r"(isKeyguardShowing|mShowingLockscreen|KeyguardShowing|showing)=true", shell(
        "dumpsys window policy | grep -iE 'KeyguardShowing|mShowingLockscreen|showing='")))


def verrouiller():
    shell("input keyevent 223")
    attendre(verrouille, "téléphone verrouillé", 10, sinon=Panne)


def deverrouiller():
    for essai in range(3):
        if essai:  # la page du code est restée vide ou le code s'est perdu : on éteint, on rallume, on recommence
            dire("  téléphone encore verrouillé, nouvel essai")
            shell("input keyevent 223")
            time.sleep(1 * LENTEUR)
        shell("input keyevent 224; wm dismiss-keyguard")
        if not verrouille():
            return
        attendre(lambda: trouver("id=(pinEntry|passwordEntry|key_enter)", "systeme"), "saisie du code", 10, sinon=None)
        time.sleep(0.5 * LENTEUR)
        shell(f"input text {CODE}; input keyevent 66")
        if attendre(lambda: not verrouille(), "", 15, sinon=None):
            return
    raise Panne("le téléphone simulé reste verrouillé malgré le bon code")


def refermer_le_coffre():
    """Une fiche ouverte depuis moins d'une minute peut se réécrire sans empreinte. Éteindre l'écran fait tout oublier."""
    if time.monotonic() - refermer_le_coffre.ouvert < MINUTE + 15:
        verrouiller()
        deverrouiller()
        refermer_le_coffre.ouvert = -1e9


refermer_le_coffre.ouvert = -1e9


# ═══ 4. PRÉPARER LE TÉLÉPHONE ═════════════════════════════════════════════════════════════════════════════════════════

def attendre_demarrage(delai=240):
    attendre(lambda: shell("getprop sys.boot_completed").strip() == "1", "fin du démarrage", delai, 2, Panne)
    attendre(lambda: "package:" in shell("pm path android") and "mCurrentFocus" in shell("dumpsys window"),
             "services d'Android", 60, 1, Panne)


def journal_continu():
    """Recopie le journal du téléphone dans un fichier, en continu : la mémoire du téléphone n'en garde que la fin."""
    if journal_continu.processus:
        journal_continu.processus.terminate()
    f = open(SORTIE / "journal.txt", "ab")
    journal_continu.processus = subprocess.Popen(
        ["adb", "-s", SERIE, "logcat", "-b", "main,system,crash", "-v", "threadtime"], stdout=f, stderr=subprocess.DEVNULL)


journal_continu.processus = None


def droits_root():
    global RACINE
    r = adb("root")
    time.sleep(2)
    subprocess.run(["adb", "-s", SERIE, "wait-for-device"], timeout=60 * LENTEUR)
    RACINE = shell("id -u").strip() == "0"
    dire(f"  droits root : {'oui' if RACINE else 'non (' + r.strip()[:60] + ')'}")


def redemarrer():
    """Un vrai redémarrage, comme avec le bouton du téléphone."""
    adb("reboot")
    time.sleep(8 * LENTEUR)
    subprocess.run(["adb", "-s", SERIE, "wait-for-device"], timeout=240 * LENTEUR)
    attendre_demarrage()
    if RACINE:
        droits_root()
    journal_continu()


def en_francais():
    """La langue du téléphone de la personne. Elle n'est lue qu'au démarrage. Relancer seulement la partie Java d'Android
    (stop, start) va plus vite, mais fige l'interface d'Android 16 et 17 une demi-minute, avec un message par-dessus tout."""
    if re.search(r"^config: \S*\bfr-rFR\b", shell("am get-config"), re.M):
        return
    if not RACINE:
        dire("  image sans root : le système reste en anglais, seule l'appli passe en français")
        shell(f"cmd locale set-app-locales {PAQUET} --user 0 --locales fr-FR")
        return
    # hide_error_dialogs n'est lu, lui aussi, qu'au démarrage : une appli du système trop lente est relancée sans message.
    shell("settings put global hide_error_dialogs 1; setprop persist.sys.locale fr-FR; settings delete system system_locales; "
          "sleep 3; sync")  # Android enregistre ses réglages avec un peu de retard
    redemarrer()
    if not re.search(r"^config: \S*\bfr-rFR\b", shell("am get-config"), re.M):
        dire("  le téléphone est resté dans sa langue d'origine")


def regler():
    """Ce qui rend le téléphone prévisible : ni animations, ni mise en veille, ni remplissage automatique concurrent."""
    shell("; ".join([
        "settings put global window_animation_scale 0", "settings put global transition_animation_scale 0",
        "settings put global animator_duration_scale 0",
        "settings put secure show_ime_with_hard_keyboard 1", "settings put secure autofill_service null",
        "settings put secure speak_password 1",  # sinon HeliBoard nomme « Point » toutes ses touches sur un mot de passe
        "settings put secure immersive_mode_confirmations confirmed", "settings put system screen_off_timeout 1800000",
        "settings put secure lock_screen_lock_after_timeout 0", "settings put global package_verifier_user_consent -1",
        "svc power stayon true", "input keyevent 224", "wm dismiss-keyguard"]))


def installer(apk, quoi):
    r = adb("install", "--no-incremental", "-r", "-t", str(apk), delai=180)
    if "Success" not in r:
        if re.search("UPDATE_INCOMPATIBLE|VERSION_DOWNGRADE", r):  # autre clé de signature, ou numéro de version plus petit
            raise Echec(f"le téléphone refuse {quoi} : {r.strip()[-300:]}")
        if "NO_MATCHING_ABIS" in r:
            raise Panne(f"{quoi} n'a pas de bibliothèque pour ce téléphone ({shell('getprop ro.product.cpu.abilist').strip()})"
                        " : l'émulateur demande x86_64")
        raise Panne(f"installation de {quoi} refusée : {r.strip()[-300:]}")


def brancher_les_yeux():
    """Rend vrai si les yeux voient. Un seul échec suffit : on n'insiste pas à chaque lecture suivante."""
    if brancher_les_yeux.renonce:
        return False
    shell(f"settings put secure enabled_accessibility_services {CIBLE}/{CIBLE}.Yeux; settings put secure accessibility_enabled 1")
    if not attendre(regarder, "", 20, 1, None):
        dire("  service d'accessibilité absent : on se rabat sur uiautomator (lent, touches parfois invisibles)")
        brancher_les_yeux.renonce = True
    return not brancher_les_yeux.renonce


brancher_les_yeux.renonce = False


def lancer(ecran):
    """Ouvre un écran à neuf. Jamais « am start -S » : il force l'arrêt du paquet, et Android choisit alors un autre
    clavier (pour notre appli) ou débranche le service d'accessibilité (pour la cible)."""
    shell(f"am start --activity-clear-task -n {ecran}")


def nombre_empreintes():
    return sum(int(n) for n in re.findall(r'"count":\s*(\d+)', shell("dumpsys fingerprint")))


def poser_code_et_empreinte():
    if "verified successfully" not in shell(f"locksettings verify --old {CODE}").lower():
        r = shell(f"locksettings set-pin {CODE}")
        if "set to" not in r:
            raise Panne(f"impossible de poser le code : {r.strip()[:200]}")
    deverrouiller()
    if nombre_empreintes():
        return
    assistant = "am start --activity-clear-task -a android.settings.FINGERPRINT_ENROLL"
    shell(assistant)
    fin = time.monotonic() + 150 * LENTEUR
    while not nombre_empreintes():
        if time.monotonic() > fin:
            raise Panne("la pose de l'empreinte n'aboutit pas (voir la capture)")
        if verrouille():  # Android, pas tout à fait fini de démarrer, s'est verrouillé après coup
            deverrouiller()
            shell(assistant)
        avancer_pose()
    b = attendre(lambda: trouver(SYSTEME["fini"], "reglages"), "", 10, sinon=None)
    if b:
        taper_ici(*centre(b))
    accueil()


def avancer_pose():
    """Un pas dans l'assistant des Réglages, quel que soit l'écran où il en est."""
    fs = fenetres()
    if b := trouver(SYSTEME["patienter"], "choix", fs):
        dire("  une appli du système ne répond pas, on patiente")
        taper_ici(*centre(b))
    elif trouver(SYSTEME["saisie_code"], "reglages", fs):
        shell(f"input text {CODE}; input keyevent 66")
        time.sleep(2 * LENTEUR)
    elif "Enroll" in (attend_un_doigt() or ""):
        doigt()
        time.sleep(0.4 * LENTEUR)
    elif b := trouver(SYSTEME["suite"], "reglages", fs):
        taper_ici(*centre(b))
        time.sleep(1 * LENTEUR)
    else:
        time.sleep(1 * LENTEUR)


def ime_de_l_appli():
    """Android met un instant à recenser le clavier d'une appli qui vient d'être installée."""
    return attendre(lambda: next((x.strip() for x in shell("ime list -a -s").splitlines() if x.startswith(PAQUET + "/")), None),
                    f"un clavier déclaré par {PAQUET}", 10)


def choisir_clavier():
    ime = ime_de_l_appli()
    shell(f"ime enable {ime}; ime set {ime}")
    return ime


def reinstaller(apk):
    """Comme sur un téléphone neuf : l'appli d'avant et son coffre disparaissent."""
    adb("uninstall", PAQUET)
    installer(apk, "l'appli")
    en_francais()
    choisir_clavier()
    PRESENTES.clear()
    sauvegarde_active.faite = False


def ouvrir_appli():
    ecran = shell(f"cmd package resolve-activity --brief -c android.intent.category.LAUNCHER {PAQUET}").strip().splitlines()[-1]
    if "/" not in ecran:
        raise Echec("l'appli n'a pas d'icône dans la liste des applications")
    for _ in range(3):
        lancer(ecran)
        attendre(lambda: any(noeuds("appli")), "écran de l'appli", 25)
        # Vu une fois sur Android 17 : l'image de lancement reste par-dessus l'appli, invisible, et avale tous les touchers.
        if attendre(lambda: f"Splash Screen {PAQUET}" not in shell("dumpsys window windows"), "", 6, 0.5, None):
            return
        noter("l'image de lancement d'Android restait par-dessus l'appli : appli rouverte")
        accueil()
    raise Panne("l'image de lancement d'Android reste par-dessus l'appli")


# ═══ 5. LES SCÉNARIOS ═════════════════════════════════════════════════════════════════════════════════════════════════

SCENARIOS = {}
CONSTATS = []  # ceux du scénario en cours : (vrai ou faux, phrase)
NOTE = "pour information : "


def scenario(f):
    SCENARIOS[f.__name__] = f
    return f


def verifier(vrai, quoi, detail=""):
    """Note un constat et continue : un essai coûte un quart d'heure, autant tout voir d'un coup."""
    CONSTATS.append((bool(vrai), quoi if vrai or not detail else f"{quoi} — {detail}"))
    dire(f"  {'✔' if vrai else '✘'} {quoi}{'' if vrai or not detail else ' — ' + detail}")
    return bool(vrai)


def noter(texte):
    """Sans incidence sur le résultat, mais à savoir : se lit dans le bilan."""
    CONSTATS.append((True, NOTE + texte))
    dire("  · " + texte)


def verifier_valeur(champ, attendue, quoi, ecran=None, delai=8):
    ok = attendre(lambda: valeur(champ, ecran) == attendue, "", delai, sinon=None)
    return verifier(ok, quoi, "" if ok else f"attendu « {attendue} », lu « {valeur(champ, ecran)} »")


def verifier_ecrit(champ, attendue, quoi, ecran):
    """La valeur arrive dans le champ, d'elle-même ou, dans une page web, après l'avoir retouché : sous notre fenêtre
    d'empreinte, un moteur Chromium ancien oublie son champ et ne le retrouve qu'au toucher (remplissage.md, 1.2)."""
    if ecran == "Web" and not attendre(lambda: valeur(champ, ecran), "", 8, sinon=None):
        noter("page web, la valeur n'arrive qu'après avoir retouché le champ")
        taper_ici(*centre(cible(ecran)["champs"][champ]))
    return verifier_valeur(champ, attendue, quoi, ecran)


def rien_du_coffre(quoi):
    """Aucun nom ni adresse dans le clavier, même en touchant Coffre si la touche est là."""
    vu = lisible("clavier")
    verifier(not [v for v in VISIBLES if v in vu], f"{quoi} : aucun nom, identifiant ni adresse dans le clavier", vu[:300])
    c = trouver(REPERES["coffre"], "clavier")
    if not c:
        return dire("  (la touche Coffre est absente)")
    taper_ici(*centre(c))
    time.sleep(2 * LENTEUR)
    photo("coffre-touche")
    vu = lisible("clavier") + "\n" + lisible("appli")  # sans la demande du système, qui peut nommer la fiche choisie
    verifier(not [v for v in VISIBLES if v in vu], f"{quoi} : toucher Coffre ne montre rien non plus", vu[:300])
    c = trouver(REPERES["coffre"], "clavier")
    if c:
        taper_ici(*centre(c))  # la même touche referme le panneau
        time.sleep(1 * LENTEUR)


def montrer(genre):
    """La liste d'une catégorie, dans l'appli. Coffre vide : pas de pastilles, rien à choisir."""
    pastille = trouver(REPERES["pastille_" + genre], "appli")
    if pastille:
        taper_ici(*centre(pastille))
        attendre(lambda: trouver(REPERES["ajouter_" + genre], "appli"), "le bouton du bas suit la pastille", 5)


def dans_la_liste(cle):
    montrer(GENRE[cle])
    return en_defilant(f"dit={re.escape(FICHES[cle]['nom'])}.*", "appli")


def toucher_en_bas(repere, quoi):
    """Le bouton principal d'un écran de saisie : toujours visible, même quand le clavier est ouvert."""
    b = attendre(lambda: (n := trouver(repere, "appli")) and n["actif"] and n, f"bouton « {quoi} »", 10)
    if trouver("id=.+ | dit=.+", "clavier") and centre(b)[1] > union_visible("clavier")[1]:
        raise Echec(f"le bouton « {quoi} » est caché par le clavier")
    taper_ici(*centre(b))


def ajouter_fiche(cle):
    """Depuis la liste. Un mot de passe ou une carte ne s'enregistrent qu'après l'empreinte, un e-mail sans."""
    fiche, genre = FICHES[cle], GENRE[cle]
    montrer(genre)
    toucher(REPERES["ajouter_" + genre], "appli", quoi=f"bouton pour ajouter ({genre})")
    attendre(lambda: trouver(REPERES["enregistrer"], "appli"), "le formulaire", 10)
    for champ, texte in fiche.items():
        remplir(REPERES["champ_" + champ], texte)
    photo(f"formulaire-{cle}")
    toucher_en_bas(REPERES["enregistrer"], "Enregistrer")
    if genre != "email":
        donner_empreinte("enregistrer")
    attendre_la_liste(cle)
    if b := trouver(REPERES["compris"], "appli"):
        photo("premiere-aide")
        taper_ici(*centre(b))
        attendre(lambda: not trouver(REPERES["compris"], "appli"), "l'aide disparaît", 5)


def fermer_le_clavier():
    if trouver("id=.+ | dit=.+", "clavier"):  # sinon « Retour » quitterait l'écran
        shell("input keyevent 4")
        attendre(lambda: not trouver("id=.+ | dit=.+", "clavier"), "le clavier se ferme", 5)


def attendre_la_liste(cle):
    """La liste, avec cette fiche sous les yeux : c'est là qu'on revient après avoir enregistré."""
    def vue():
        fs = fenetres()
        return trouver(REPERES["ajouter_" + GENRE[cle]], "appli", fs) and FICHES[cle]["nom"] in lisible("appli", fs)
    attendre(vue, f"« {FICHES[cle]['nom']} » dans la liste", 15)


def ouvrir_fiche(cle):
    """La page d'une fiche, dans l'appli : après l'empreinte, sauf pour un e-mail. Rend tout ce qui s'y lit ; un secret n'y
    est qu'annoncé (« Mot de passe affiché à l'écran »), pour que TalkBack ne le dise pas à voix haute."""
    n = dans_la_liste(cle)
    if not n:
        raise Echec(f"« {FICHES[cle]['nom']} » absent de la liste")
    taper_ici(*centre(n))
    if GENRE[cle] != "email":
        donner_empreinte("lire la fiche")
    attendre(lambda: not trouver(REPERES["ajouter_" + GENRE[cle]], "appli") and any(noeuds("appli")), "la page de la fiche", 10)
    vu = lisible("appli")
    en_defilant(REPERES["supprimer"], "appli")  # tout en bas
    return vu + "\n" + lisible("appli")


def partie_visible(n, fs):
    """Le champ, réduit à ce que la partie défilante de l'écran en montre : le reste passe sous le bouton du bas."""
    g, h, d, b = n["cadre"]
    liste = next((f["noeuds"] for f in fs if any(m is n for m in f["noeuds"])), [])
    rang = n["parent"]
    while liste and rang >= 0:
        if liste[rang]["defile"]:
            h, b = max(h, liste[rang]["cadre"][1]), min(b, liste[rang]["cadre"][3])
        rang = liste[rang]["parent"]
    return dict(n, cadre=[g, h, d, b])


def champ_de_saisie(repere):
    """Le champ visé par un repère, que le repère désigne le champ lui-même ou l'étiquette posée au-dessus."""
    fs = fenetres()
    saisies = [n for n in noeuds("appli", fs) if n["saisie"]]
    for n in chercher(repere, "appli", fs):
        if n["saisie"]:
            return partie_visible(n, fs)
        x, y = centre(n)
        proches = [s for s in saisies if s["cadre"][3] > n["cadre"][1]]
        if proches:
            return partie_visible(min(proches, key=lambda s: abs(centre(s)[1] - y) + abs(s["cadre"][0] - n["cadre"][0])), fs)
    return None


def remplir(repere, texte, a_effacer=0):
    """Remplit un champ de NOTRE formulaire par des touches envoyées au système : ici on n'essaie pas le clavier.
    a_effacer : longueur de ce que le champ contient déjà."""
    for _ in range(8):
        n = attendre(lambda: champ_de_saisie(repere), "", 2, sinon=None)
        if n and n["cadre"][3] - n["cadre"][1] >= 60:  # moins : seul un bout du champ dépasse
            break
        glisser_vers_le_haut("appli", 0.25)
    else:
        raise Echec(f"champ introuvable : {repere}")
    for hauteur in (0.5, 0.85):  # le haut du champ peut être caché par une barre de titre
        g, h, d, b = (champ_de_saisie(repere) or n)["cadre"]
        taper_ici((g + d) // 2, int(h + (b - h) * hauteur))
        if attendre(lambda: (m := champ_de_saisie(repere)) and m["vise"], "", 4, sinon=None):
            break
    else:
        raise Echec(f"champ touché, mais pas choisi : {repere}")
    time.sleep(0.4 * LENTEUR)
    if a_effacer:  # des deux côtés du curseur : l'aller au bout peut se perdre juste après un toucher
        shell("input keyevent 123" + " 67" * a_effacer + " 112" * a_effacer)
    if texte.isascii():
        shell("input text " + shlex.quote(texte.replace(" ", "%s")))
    else:  # « input text » ne sait pas les accents : on colle
        shell(f"am broadcast -n {CIBLE}/.Copier --es texte {shlex.quote(texte)}; input keyevent 279")


PRESENTES = set()


def fiches_pretes(*cles):
    """Ajoute les fiches qui manquent, pour que chaque scénario puisse aussi être lancé seul."""
    if set(cles) <= PRESENTES:
        return
    ouvrir_appli()
    for cle in cles:
        if cle not in PRESENTES:
            if not dans_la_liste(cle):
                ajouter_fiche(cle)
            PRESENTES.add(cle)


def ouvrir_coffre():
    """Le panneau du coffre à la place des touches. Les trois pastilles remplacent alors les mots de la bande."""
    toucher(REPERES["coffre"], "clavier", quoi="touche Coffre dans la bande du clavier")
    attendre(lambda: trouver(REPERES["panneau_motdepasse"], "clavier"), "le panneau et ses pastilles", 8)


def choisir_fiche(cle):
    """Touche Coffre, puis la fiche. S'arrête quand le système demande l'empreinte."""
    ouvrir_coffre()
    fiche = f"dit={re.escape(FICHES[cle]['nom'])}.*"
    if not attendre(lambda: trouver(fiche, "clavier"), "", 3, sinon=None):
        verifier(False, "le panneau s'ouvre sur ce que le champ attend", lisible("clavier")[:200])
        toucher(REPERES["panneau_" + GENRE[cle]], "clavier")
    toucher_en_cherchant(fiche, "clavier", f"« {FICHES[cle]['nom']} » dans le panneau")
    attendre(invite, "demande d'empreinte après avoir touché la fiche", 15)


def passer_a(champ, ecran):
    """Touche un autre champ du même formulaire, comme un doigt, en faisant défiler s'il est caché par le clavier."""
    for _ in range(4):
        e = cible(ecran)
        c = e["champs"][champ]
        y = centre(c)[1]
        if e["haut"] < y < e["bas"] - 10:
            taper_ici(*centre(c))
            attendre(lambda: cible(ecran)["champs"][champ]["vise"] and trouver("id=.+ | dit=.+", "clavier"),
                     f"champ « {champ} » choisi, clavier ouvert", 10)
            time.sleep(0.7 * LENTEUR)  # le temps de chercher le bouton des yeux : plus vite, le clavier y voit un double appui
            return
        milieu, sens = (e["haut"] + e["bas"]) // 2, 1 if y > e["bas"] - 10 else -1
        shell(f"input swipe 40 {milieu + sens * 150} 40 {milieu - sens * 150} 400")
        time.sleep(0.6 * LENTEUR)
    raise Panne(f"champ « {champ} » inaccessible dans la cible")


def ajouter_partie(partie, champ, ecran, attendue):
    """Une autre partie de la fiche déjà ouverte, par son bouton dans la bande : aucune nouvelle empreinte."""
    passer_a(champ, ecran)
    toucher_dans_la_bande(REPERES["piece_" + partie], f"bouton « {partie} »")
    verifier_valeur(champ, attendue, f"{ecran} : {partie} écrit par son bouton, sans nouvelle empreinte", ecran)
    verifier(not invite(), f"{ecran} : aucune empreinte redemandée pour {partie}")


@scenario
def temoin():
    """L'empreinte et le code simulés marchent, sans notre appli (sinon, inutile d'accuser Trousseau)."""
    issue = lambda: (re.findall(r"TEMOIN (.*)", shell(f"dumpsys activity {CIBLE}")) or [""])[0].strip()
    try:
        lancer(f"{CIBLE}/.Temoin")
        donner_empreinte("témoin")
        verifier(attendre(lambda: issue() == "empreinte", "", 5, sinon=None), "le bon doigt est accepté", issue())
        lancer(f"{CIBLE}/.Temoin")
        donner_code("témoin")
        verifier(attendre(lambda: issue() == "code", "", 5, sinon=None), "le code du téléphone est accepté", issue())
    except Echec as e:
        raise Panne(f"empreinte témoin : {e}")


@scenario
def premiere_fois():
    """Autoriser puis choisir le clavier en suivant les écrans de l'appli, comme la personne le fera."""
    ime = ime_de_l_appli()
    shell(f"ime disable {ime}")
    ouvrir_appli()
    photo("accueil-neuf")
    toucher_en_cherchant(REPERES["activer"], "appli", "bouton pour autoriser le clavier")
    taper_ici(*centre(attendre(lambda: interrupteur(REPERES["nom_du_clavier"], "reglages"), "notre clavier dans la liste d'Android", 25)))
    for _ in range(3):  # Android met en garde une ou deux fois
        b = attendre(lambda: trouver(SYSTEME["accepter"], "reglages"), "", 3, sinon=None)
        if not b:
            break
        photo("mise-en-garde")
        taper_ici(*centre(b))
        time.sleep(1 * LENTEUR)
    verifier(attendre(lambda: ime in shell("ime list -s").split(), "", 8, sinon=None), "le clavier est autorisé depuis les Réglages")
    for _ in range(4):
        if any(noeuds("appli")):
            break
        shell("input keyevent 4")
        attendre(lambda: any(noeuds("appli")), "", 4, sinon=None)
    toucher_en_cherchant(REPERES["choisir"], "appli", "bouton pour choisir le clavier")
    attendre(lambda: trouver(REPERES["nom_du_clavier"], "choix"), "liste de choix d'Android", 15)
    photo("choix-du-clavier")
    # Depuis Android 16, le nom y est deux fois : en titre, puis sur la ligne à toucher.
    taper_ici(*centre(chercher(REPERES["nom_du_clavier"], "choix")[-1]))
    verifier(attendre(lambda: shell("settings get secure default_input_method").strip() == ime, "", 8, sinon=None), "le clavier est choisi")
    attendre(lambda: any(noeuds("appli")) and not trouver(REPERES["choisir"], "appli") and not trouver(REPERES["activer"], "appli"),
             "l'accueil constate que tout est prêt", 10)
    verifier(True, "l'accueil ne demande plus rien")
    photo("accueil-pret")


def correcteur_pret():
    """Le moteur se charge en arrière-plan, à la première apparition du clavier."""
    return attendre(lambda: CORRECTEUR_PRET in (SORTIE / "journal.txt").read_text("utf-8", "replace"), "", 60, 1, None)


@scenario
def clavier():
    """Le clavier s'active, se choisit et s'affiche avec ses touches."""
    ime = choisir_clavier()
    verifier(ime in shell("ime list -s").split(), "le clavier est activé")
    verifier(shell("settings get secure default_input_method").strip() == ime, "le clavier est choisi")
    viser("message")
    verifier(any(f["paquet"] == PAQUET for f in fenetres() if OU["clavier"](f)), "c'est bien lui qui s'affiche")
    t = touches()
    verifier({"a", "z", "e", "r", "t", "y"} <= {d.lower() for d in t}, "les touches AZERTY sont là", " ".join(t))
    verifier(correcteur_pret(), "le correcteur français est chargé", "absent du journal : " + CORRECTEUR_PRET)
    verifier(trouver(REPERES["coffre"], "clavier"), "la touche Coffre est dans la bande")
    photo("clavier")


@scenario
def site_intact():
    """laplacedesartisans.fr, tapé lettre à lettre, reste tel quel ; le correcteur, lui, travaille bien autour."""
    viser("message")
    correcteur_pret()
    for champ, tape, attendu in [
        ("message", "va sur laplacedesartisans.fr c'est tres reel ", "va sur laplacedesartisans.fr c'est très réel "),
        ("message", "laplacedesartisans.fr ", "laplacedesartisans.fr "),
        ("texte", "www.laplacedesartisans.fr ", "www.laplacedesartisans.fr "),
        ("message", "ecris a contact@laplacedesartisans.fr ", None),
        ("message", "laplacedesartisans.fr\n", "laplacedesartisans.fr\n"),  # la touche Entrée corrige aussi le dernier mot
        ("site", "laplacedesartisans.fr\n", "laplacedesartisans.fr"),  # et « Accès », comme dans la barre d'un navigateur
    ]:
        viser(champ)
        ecrire(tape)
        time.sleep(1 * LENTEUR)
        lu = valeur(champ)
        if attendu:  # la majuscule automatique de début de phrase est permise
            verifier(lu[:1].lower() + lu[1:] == attendu, f"« {tape.strip()} » dans « {champ} »", f"lu « {lu} »")
        else:
            verifier("contact@laplacedesartisans.fr" in lu, "une adresse e-mail tapée dans une phrase reste intacte", f"lu « {lu} »")
    photo("site-intact")


@scenario
def ajouter():
    """Coffre vide, puis quatre fiches : noms, identifiants, adresses et 4 derniers chiffres se lisent, les secrets jamais."""
    ouvrir_appli()
    if not trouver(REPERES["pastille_motdepasse"], "appli"):  # sinon, un essai précédent a déjà rempli le coffre
        photo("coffre-vide")
        for genre in ("motdepasse", "carte", "email"):
            verifier(trouver(REPERES["ajouter_" + genre], "appli"), f"coffre vide : une ligne pour ajouter ({genre})")
        verifier(trouver(REPERES["restaurer"], "appli"), "coffre vide : on peut aussi restaurer une sauvegarde")
    fiches_pretes(*QUATRE)
    ouvrir_appli()
    vu = ""
    for genre in ("motdepasse", "carte", "email"):
        montrer(genre)
        vu += "\n" + lisible("appli")
        photo(f"liste-{genre}")
    for v in VISIBLES:
        verifier(v in vu, f"« {v} » se lit sans empreinte")
    verifier("4242" in vu, "les 4 derniers chiffres de la carte se lisent sans empreinte")
    for s in SECRETS + [FICHES["carte"]["expiration"]]:
        verifier(s not in vu, f"« {s} » reste caché")


@scenario
def propositions():
    """Champ de mot de passe vide : les noms des fiches sont déjà dans la bande. Un appui, une empreinte, c'est écrit."""
    fiches_pretes("motdepasse", "autre", "carte")
    for cle, champ, attendue, ecran in (("motdepasse", "motdepasse", FICHES["motdepasse"]["motdepasse"], "Natif"),
                                        ("autre", "motdepasse", FICHES["autre"]["motdepasse"], "Web"),
                                        ("carte", "carte", GROUPES, "Natif")):
        refermer_le_coffre()
        viser(champ, ecran)
        nom = FICHES[cle]["nom"]
        toucher_dans_la_bande(f"dit={re.escape(nom)}", f"« {nom} », proposé avant toute frappe")
        attendre(invite, "demande d'empreinte après avoir touché le nom", 15)
        photo(f"proposition-{cle}")
        verifier(valeur(champ, ecran) == "", f"{ecran}, « {champ} » : rien n'est écrit avant l'empreinte")
        donner_empreinte("proposition")
        verifier_ecrit(champ, attendue, f"{ecran}, « {champ} » : le nom touché, puis l'empreinte, et c'est écrit", ecran)
    verifier(trouver(REPERES["piece_expiration"], "clavier"), "les autres parties de la carte sont offertes")
    toucher_dans_la_bande(REPERES["refermer_fiche"], "la croix à droite des boutons")
    verifier(attendre(lambda: not trouver(REPERES["piece_expiration"], "clavier"), "", 5, sinon=None), "la croix les fait disparaître")


@scenario
def panneau():
    """Le panneau s'ouvre sur ce que le champ attend ; ses pastilles montrent les autres fiches, jamais un secret."""
    fiches_pretes(*QUATRE)
    fiches = {g: {FICHES[c]["nom"] for c in QUATRE if GENRE[c] == g} for g in ("motdepasse", "carte", "email")}

    def montre(genre, quoi):
        vus = lambda: {FICHES[c]["nom"] for c in QUATRE if FICHES[c]["nom"] in lisible("clavier")}
        ok = attendre(lambda: vus() == fiches[genre], "", 4, sinon=None)
        verifier(ok, quoi, "" if ok else f"attendu {fiches[genre]}, vu {vus()}")

    for champ, genre in (("motdepasse", "motdepasse"), ("carte", "carte"), ("email", "email"), ("message", "motdepasse")):
        viser(champ)
        ouvrir_coffre()
        montre(genre, f"champ « {champ} » : le panneau s'ouvre sur les bonnes fiches")
    for genre in ("motdepasse", "carte", "email"):
        toucher(REPERES["panneau_" + genre], "clavier")
        montre(genre, f"pastille touchée ({genre}) : ses fiches, et elles seules")
        photo(f"panneau-{genre}")
        vu = lisible("clavier")
        verifier(not [s for s in SECRETS if s in vu], f"aucun secret dans le panneau ({genre})", vu[:200])
    toucher(f"dit={re.escape(FICHES['email']['nom'])}.*", "clavier")
    verifier_valeur("message", FICHES["email"]["adresse"], "l'adresse touchée dans le panneau s'écrit")
    verifier(not invite(), "sans empreinte")


@scenario
def mot_de_passe():
    """Panneau Coffre, fiche, empreinte : le mot de passe s'écrit, dans une appli et dans une page web."""
    fiches_pretes("motdepasse", "autre")
    f = FICHES["motdepasse"]
    for ecran, champ_identifiant in (("Natif", "identifiant"), ("Web", "texte")):
        refermer_le_coffre()
        viser("motdepasse", ecran)
        choisir_fiche("motdepasse")
        photo(f"empreinte-{ecran}")  # la demande nomme la fiche
        verifier(valeur("motdepasse", ecran) == "", f"{ecran} : rien n'est écrit avant l'empreinte")
        donner_empreinte("mot de passe")
        verifier_ecrit("motdepasse", f["motdepasse"], f"{ecran} : le mot de passe est écrit", ecran)
        e = cible(ecran)
        verifier(not e["champs"]["motdepasse"].get("composition"), f"{ecran} : le texte est posé, pas en cours de frappe")
        verifier(not [c for c, v in e["champs"].items() if v["valeur"] and c != "motdepasse"], f"{ecran} : aucun autre champ touché")
        verifier(not e.get("presse_papiers"), f"{ecran} : rien dans le presse-papiers", str(e.get("presse_papiers")))
        if ecran == "Web":
            verifier(e["champs"]["motdepasse"]["evenements"] > 0, "la page web a bien reçu les évènements de saisie")
        ajouter_partie("identifiant", champ_identifiant, ecran, f["identifiant"])
        photo(f"mot-de-passe-{ecran}")


@scenario
def carte():
    """Numéro après l'empreinte, puis expiration, CVC et titulaire par les boutons de la bande."""
    fiches_pretes("carte")
    f = FICHES["carte"]
    for ecran, naif in (("Natif", True), ("Web", False)):
        refermer_le_coffre()
        viser("carte", ecran)
        choisir_fiche("carte")
        donner_empreinte("carte")
        verifier_ecrit("carte", GROUPES, f"{ecran} : le numéro est écrit", ecran)
        verifier(attendre(lambda: f"Expire {f['expiration']}" in lisible("clavier"), "", 5, sinon=None),
                 f"{ecran} : le bouton de la date la montre, pour la comparer à ce que la page a pris")
        verifier(not [s for s in SECRETS if s in lisible("clavier")], f"{ecran} : aucun autre bouton ne montre de valeur")
        ajouter_partie("expiration", "expiration", ecran, f["expiration"])
        if naif:  # champ qui ajoute lui-même le « / » et coupe à 5 caractères
            ajouter_partie("expiration", "expiration_naif", ecran, f["expiration"])
        ajouter_partie("cvc", "cvc", ecran, f["cvc"])
        ajouter_partie("titulaire", "nom", ecran, f["titulaire"])
        verifier(valeur("carte", ecran) == GROUPES, f"{ecran} : le numéro n'a pas bougé")
        verifier(not cible(ecran).get("presse_papiers"), f"{ecran} : rien dans le presse-papiers")
        photo(f"carte-{ecran}")


@scenario
def email_sans_empreinte():
    """Dans un champ e-mail, l'adresse enregistrée est proposée dans la bande et s'écrit sans empreinte."""
    fiches_pretes("motdepasse", "email")
    adresse = FICHES["email"]["adresse"]
    puce = f"dit=.*{re.escape(adresse)}.*"
    refermer_le_coffre()
    for ecran in ("Natif", "Web"):
        viser("email", ecran)
        photo(f"email-{ecran}")
        toucher_dans_la_bande(puce, "l'adresse enregistrée")
        verifier_valeur("email", adresse, f"{ecran} : l'adresse est écrite", ecran)
        verifier(not invite(), f"{ecran} : aucune empreinte demandée")
    # Juste après un mot de passe, la bande garde les boutons de la fiche : l'adresse doit venir à leur suite.
    viser("motdepasse")
    choisir_fiche("motdepasse")
    donner_empreinte("mot de passe")
    verifier_valeur("motdepasse", FICHES["motdepasse"]["motdepasse"], "un mot de passe est écrit")
    passer_a("email", "Natif")
    verifier(attendre(lambda: trouver(REPERES["piece_identifiant"], "clavier"), "", 5, sinon=None), "fiche ouverte : ses boutons sont là")
    toucher_dans_la_bande(puce, "l'adresse enregistrée, après les boutons de la fiche ouverte")
    verifier_valeur("email", adresse, "fiche ouverte : l'adresse s'écrit aussi")


@scenario
def annulation():
    """Fermer la demande d'empreinte n'écrit rien, et le clavier reste utilisable."""
    fiches_pretes("motdepasse")
    refermer_le_coffre()
    viser("motdepasse")
    choisir_fiche("motdepasse")
    fermer_invite()
    time.sleep(2 * LENTEUR)
    ecrits = {c: v["valeur"] for c, v in cible("Natif")["champs"].items() if v["valeur"]}
    verifier(not ecrits, "rien n'est écrit, nulle part", str(ecrits))
    vu = lisible("clavier")
    verifier(not trouver(REPERES["piece_motdepasse"], "clavier"), "la bande ne propose pas le mot de passe", vu[:200])
    passer_a("texte", "Natif")
    ecrire("abc")
    verifier(attendre(lambda: (valeur("texte") or "").lower() == "abc", "", 5, sinon=None), "le clavier écrit toujours", str(valeur("texte")))
    # Un autre champ passe devant pendant la demande (notification touchée, appel…) : la valeur ne doit pas y tomber.
    viser("motdepasse")
    choisir_fiche("motdepasse")
    viser("texte")
    doigt()  # le doigt arrive trop tard
    time.sleep(3 * LENTEUR)
    ecrits = {c: v["valeur"] for c, v in cible("Natif")["champs"].items() if v["valeur"]}
    verifier(not ecrits, "autre champ ouvert pendant la demande : rien n'y est écrit", str(ecrits))


@scenario
def doigt_inconnu():
    """Un doigt inconnu n'écrit rien ; le bon doigt, juste après, écrit."""
    fiches_pretes("motdepasse")
    refermer_le_coffre()
    viser("motdepasse")
    choisir_fiche("motdepasse")
    attendre(attend_un_doigt, "lecteur prêt", 10, sinon=Panne)
    time.sleep(0.5 * LENTEUR)
    doigt(2)
    time.sleep(2 * LENTEUR)
    verifier(valeur("motdepasse") == "", "rien n'est écrit avec un doigt inconnu")
    verifier(invite(), "la demande reste ouverte")
    donner_empreinte("mot de passe")
    verifier_valeur("motdepasse", FICHES["motdepasse"]["motdepasse"], "le bon doigt écrit ensuite")


@scenario
def code_de_secours():
    """Le code du téléphone remplace l'empreinte."""
    fiches_pretes("motdepasse")
    refermer_le_coffre()
    viser("motdepasse")
    choisir_fiche("motdepasse")
    donner_code("mot de passe", coffre_ferme_au_systeme)
    verifier_valeur("motdepasse", FICHES["motdepasse"]["motdepasse"], "le mot de passe est écrit après le code")
    photo("code-de-secours")


def coffre_ferme_au_systeme():
    """Le code se tape avec NOTRE clavier, dans une fenêtre du système : le coffre ne doit pas s'y ouvrir."""
    photo("code-de-secours-saisie")
    if trouver("id=.+ | dit=.+", "clavier"):
        rien_du_coffre("pendant la saisie du code du téléphone")
    else:
        dire("  (le système montre son propre pavé, pas notre clavier)")


@scenario
def une_minute():
    """Les autres parties d'une fiche ouverte disparaissent au bout d'une minute ; jamais celles d'une autre fiche."""
    fiches_pretes("motdepasse", "carte")
    refermer_le_coffre()
    viser("motdepasse")
    choisir_fiche("motdepasse")
    donner_empreinte("mot de passe")
    debut = time.monotonic()
    verifier_valeur("motdepasse", FICHES["motdepasse"]["motdepasse"], "le mot de passe est écrit")
    verifier(attendre(lambda: trouver(REPERES["piece_identifiant"], "clavier"), "", 5, sinon=None), "ses autres parties sont offertes")
    verifier(not trouver(REPERES["piece_cvc"], "clavier"), "rien de la carte n'est offert")
    time.sleep(max(0.0, debut + MINUTE + 15 - time.monotonic()))
    verifier(not trouver(REPERES["piece_motdepasse"], "clavier"), f"plus rien d'offert après {MINUTE + 15} secondes")
    passer_a("identifiant", "Natif")
    verifier(not trouver(REPERES["piece_motdepasse"], "clavier"), "ni en changeant de champ")
    choisir_fiche("motdepasse")
    verifier(True, "l'empreinte est de nouveau demandée")
    fermer_invite()


@scenario
def verrouillage():
    """Par-dessus l'écran verrouillé (réponse rapide, appel), le clavier ne montre rien du coffre."""
    fiches_pretes(*QUATRE)
    adresse = FICHES["email"]["adresse"]
    verrouiller()
    try:
        for champ in ("email", "motdepasse"):
            shell(f"am start --activity-clear-top -n {CIBLE}/.SurVerrou --es champ {champ} --ez vider true")
            attendre(lambda: (e := cible("SurVerrou")) and e["premier_plan"] and e.get("clavier") and e["champs"][champ]["vise"],
                     f"clavier sur l'écran verrouillé, champ « {champ} »", 20)
            verifier(cible("SurVerrou")["verrouille"], "le téléphone est bien verrouillé")
            time.sleep(1.5 * LENTEUR)
            photo(f"verrouille-{champ}")
            rien_du_coffre(f"téléphone verrouillé, champ « {champ} »")
            if not cible("SurVerrou")["premier_plan"]:
                shell("input keyevent 4")
            verifier(not cible("SurVerrou")["champs"][champ]["valeur"], "rien n'est écrit")
    finally:
        deverrouiller()
    viser("email", "SurVerrou")
    verifier(attendre(lambda: adresse in lisible("clavier"), "", 8, sinon=None), "déverrouillé, le même écran repropose l'adresse")
    accueil()


@scenario
def modifier_supprimer():
    """Relire une fiche, la modifier sans deuxième empreinte, écrire la nouvelle valeur au clavier, puis la supprimer."""
    fiches_pretes("passagere")
    f, nom = FICHES["passagere"], f"« {FICHES['passagere']['nom']} »"
    ouvrir_appli()
    vu = ouvrir_fiche("passagere")
    verifier(f["identifiant"] in vu and re.search("(?i)mot de passe.*affiché", vu), "la fiche s'ouvre après l'empreinte", vu[:200])
    verifier(attendre(protege, "", 3, sinon=None), "écran interdit de capture tant qu'un secret s'y lit")
    toucher(REPERES["modifier"], "appli")
    remplir(REPERES["champ_motdepasse"], MODIFIE, len(f["motdepasse"]))
    toucher_en_bas(REPERES["enregistrer"], "Enregistrer")
    attendre_la_liste("passagere")
    verifier(True, "modifier ne redemande pas l'empreinte")
    verifier(attendre(lambda: not protege(), "", 3, sinon=None), "la liste, elle, peut être capturée")
    refermer_le_coffre()
    viser("motdepasse")
    choisir_fiche("passagere")
    donner_empreinte("fiche modifiée")
    verifier_valeur("motdepasse", MODIFIE, "le clavier écrit le nouveau mot de passe")

    ouvrir_appli()
    ouvrir_fiche("passagere")
    toucher(REPERES["supprimer"], "appli")
    attendre(lambda: f"Supprimer {nom} ?" in lisible("appli"), "la question avant d'effacer", 5)
    photo("supprimer")
    toucher(REPERES["confirmer"], "appli", quoi="Supprimer")
    PRESENTES.discard("passagere")
    attendre(lambda: trouver(REPERES["ajouter_motdepasse"], "appli"), "retour à la liste", 10)
    verifier(not dans_la_liste("passagere"), f"{nom} n'est plus dans la liste")
    viser("motdepasse")
    verifier(f["nom"] not in lisible("clavier"), "ni proposé par le clavier")
    ouvrir_coffre()
    time.sleep(1 * LENTEUR)
    verifier(f["nom"] not in lisible("clavier"), "ni dans son panneau")


@scenario
def recherche():
    """À partir de neuf fiches, un champ cherche dans les trois catégories à la fois, sans tenir compte des majuscules."""
    fiches_pretes(*QUATRE, *CONTACTS)
    ouvrir_appli()
    noms = {FICHES[c]["nom"] for c in QUATRE + CONTACTS}
    trouvees = lambda: {n for n in noms if n in lisible("appli")}
    remplir(REPERES["champ_rechercher"], "FICTI")
    fermer_le_clavier()  # il cache la fin de la liste
    ok = attendre(lambda: trouvees() == {FICHES[c]["nom"] for c in QUATRE}, "", 8, sinon=None)
    verifier(ok, "« FICTI » trouve les quatre fiches qui le contiennent, et elles seules", "" if ok else f"trouvé {trouvees()}")
    photo("recherche")
    remplir(REPERES["champ_rechercher"], "zzz", len("FICTI"))
    verifier(attendre(lambda: "Aucune fiche trouvée." in lisible("appli"), "", 8, sinon=None), "« zzz » : aucune fiche trouvée")
    remplir(REPERES["champ_rechercher"], "f", len("zzz"))
    ecrire("ictif")  # le reste sur notre clavier, touche par touche
    lu = lambda: (champ_de_saisie(REPERES["champ_rechercher"]) or {}).get("texte")
    verifier(attendre(lambda: lu() == "fictif", "", 8, sinon=None), "au clavier, aucune lettre ne se perd", f"lu « {lu()} »")


def revenir(vu, quoi):
    """« Retour ». Android 16 mange parfois le premier appui : il croit le clavier encore ouvert et le ferme."""
    for essai in (1, 2):
        shell("input keyevent 4")
        if attendre(vu, "", 5, sinon=None):
            if essai == 2:
                noter(f"« Retour » touché deux fois : {quoi}")
            return
    raise Echec(f"« Retour » deux fois, et toujours pas : {quoi}")


@scenario
def reglages():
    """Réglages du clavier, sauvegarde et licences : chaque écran s'ouvre, et « Retour » en revient."""
    ouvrir_appli()
    toucher(REPERES["reglages"], "appli")
    for ligne in ("reglages_clavier", "sauvegarde", "licences"):
        toucher(REPERES[ligne], "appli")
        attendre(lambda: any(noeuds("appli")) and not trouver(REPERES[ligne], "appli"), f"l'écran « {ligne} »", 15)
        time.sleep(1.5 * LENTEUR)  # un écran qui s'arrête en s'ouvrant ramène aux réglages
        verifier(any(noeuds("appli")) and not trouver(REPERES[ligne], "appli"), f"« {ligne} » s'ouvre et reste ouvert")
        photo(ligne)
        if ligne == "licences":
            toucher(REPERES["lire_licence"], "appli")
            verifier(attendre(lambda: "GNU GENERAL PUBLIC LICENSE" in lisible("appli"), "", 8, sinon=None), "le texte de la licence se lit")
            revenir(lambda: trouver(REPERES["lire_licence"], "appli"), "la liste des licences")
        revenir(lambda: trouver(REPERES[ligne], "appli"), f"les réglages, depuis « {ligne} »")


def fichiers_muets():
    """Cherche les secrets, tels quels, dans tout ce que l'appli a écrit pour elle-même."""
    if not RACINE:
        return dire("  (image sans root : fichiers de l'appli non inspectés)")
    motifs = " ".join("-e " + shlex.quote(s) for s in SECRETS)
    r = shell(f"grep -rlF {motifs} /data/user/0/{PAQUET} /data/user_de/0/{PAQUET} 2>/dev/null").strip()
    verifier(not r, "aucun secret dans les fichiers de l'appli", r[:300])


@scenario
def discretion():
    """Aucun secret dans les suggestions ni dans les fichiers de l'appli ; un mot de passe copié s'efface en une minute."""
    fiches_pretes("motdepasse", "autre")
    for cle in ("motdepasse", "autre"):
        s = FICHES[cle]["motdepasse"]
        viser("message")
        debut = re.match(r"\w+", s)[0]
        ecrire(debut.lower())
        time.sleep(1 * LENTEUR)
        suite, vu = s[len(debut):], lisible("clavier")
        verifier(suite not in vu, f"« {debut.lower()} » ne fait pas proposer la suite du mot de passe", vu[:200])

    presse = lambda: cible("Natif").get("presse_papiers") or ""
    secret = FICHES["motdepasse"]["motdepasse"]
    ouvrir_appli()
    ouvrir_fiche("motdepasse")
    toucher(REPERES["copier"], "appli")
    copie = time.monotonic()
    verifier(attendre(lambda: "Copié, effacé dans une minute" in lisible("appli"), "", 5, sinon=None), "« Copié, effacé dans une minute »")
    viser("message")
    vu = lisible()  # avec l'aperçu qu'Android affiche de lui-même
    verifier(secret not in vu, "ni Android ni la bande du clavier ne montrent ce qui vient d'être copié", vu[:300])
    verifier(attendre(lambda: presse() == secret, "", 5, sinon=None), "il peut être collé dans une autre appli")
    fichiers_muets()  # l'historique du presse-papiers de HeliBoard en est un
    time.sleep(max(0.0, copie + MINUTE + 5 - time.monotonic()))
    verifier(attendre(lambda: not presse(), "", 10, sinon=None), "une minute plus tard, le presse-papiers est vide")


def ecran_de_la_sauvegarde():
    ouvrir_appli()
    toucher(REPERES["reglages"], "appli")
    toucher(REPERES["sauvegarde"], "appli")
    attendre(lambda: trouver(REPERES["restaurer"], "appli"), "l'écran « Sauvegarde »", 10)


def dit_a_l_ecran(texte, delai=40):
    attendre(lambda: texte in lisible("appli"), f"« {texte} »", delai)


def sauvegarde_active():
    """Active la sauvegarde si elle ne l'est pas encore, pour que chaque scénario puisse aussi être lancé seul."""
    if sauvegarde_active.faite:
        return
    fiches_pretes(*QUATRE)
    ecran_de_la_sauvegarde()
    toucher(REPERES["activer_sauvegarde"], "appli")
    for champ, texte in (("question", QUESTION), ("reponse", REPONSE[0]), ("mot_de_passe", MOT_DE_PASSE[0])):
        remplir(REPERES["champ_" + champ], texte)
    verifier(attendre(protege, "", 3, sinon=None), "l'écran du mot de passe est interdit de capture")
    photo("sauvegarde-question")
    toucher_en_bas(REPERES["continuer"], "Continuer")
    donner_empreinte("préparer la sauvegarde")
    debut = time.monotonic()
    attendre(lambda: trouver(REPERES["endroit"], "appli"), "l'écran où choisir l'endroit", CALCUL)
    noter(f"le mot de passe de la sauvegarde se calcule en {time.monotonic() - debut:.0f} s environ")
    toucher(REPERES["endroit"], "appli")
    entrer_dans_mon_drive()
    photo("sauvegarde-endroit")
    toucher(SYSTEME["enregistrer_ici"], "fichiers", 20, "« Enregistrer » dans la fenêtre de fichiers", Panne)
    dit_a_l_ecran("Sauvegarde activée.")
    photo("sauvegarde-activee")
    toucher(REPERES["ok"], "appli")
    dit_a_l_ecran("À jour", 10)
    sauvegarde_active.faite = True


sauvegarde_active.faite = False


@scenario
def sauvegarde():
    """Une copie chiffrée dans Drive, que Trousseau refait tout seul quand le coffre change."""
    sauvegarde_active()
    page_de_drive()
    fichiers_muets()
    avant = versions()
    ouvrir_appli()
    ajouter_fiche("passagere")
    PRESENTES.add("passagere")
    accueil()
    debut = time.monotonic()
    ok = attendre(lambda: len(versions()) > len(avant), "", 90, 1, None)
    verifier(ok, "une fiche de plus : la sauvegarde suit, sans rien toucher")
    noter(f"… {time.monotonic() - debut:.0f} s plus tard")
    garder_pour_un_navigateur(page_de_drive(), *PRESENTES)
    ecran_de_la_sauvegarde()
    verifier(attendre(lambda: "À jour" in lisible("appli"), "", 10, sinon=None), "l'écran dit « À jour »", lisible("appli")[:300])
    photo("sauvegarde-a-jour")
    visite = re.search(r"Minimum latency: (\S+)", shell(f"dumpsys jobscheduler {PAQUET}"))
    noter(f"prochaine visite du fichier par Trousseau : {visite[1] if visite else 'aucune de prévue'}")


@scenario
def sans_reseau():
    """Drive ne répond plus : l'écran le dit, la dernière copie reste, et la suite arrive toute seule quand Drive revient."""
    sauvegarde_active()
    avant = versions()
    drive("touch panne")
    try:
        ouvrir_appli()
        ajouter_fiche("lointaine")
        PRESENTES.add("lointaine")
        ecran_de_la_sauvegarde()
        verifier(attendre(lambda: "Mise à jour en attente" in lisible("appli"), "", 10, sinon=None), "l'écran dit « Mise à jour en attente »")
        ok = attendre(lambda: "Le fichier ne répond pas" in lisible("appli"), "", 90, 1, None)
        verifier(ok, "puis que le fichier ne répond pas", lisible("appli")[:300])
        photo("sauvegarde-sans-reseau")
        verifier(versions() == avant, "la dernière copie est toujours là, entière")
    finally:
        drive("rm panne")
    accueil()
    debut = time.monotonic()
    ok = attendre(lambda: len(versions()) > len(avant), "", 180, 2, None)  # Android attend une minute avant de laisser réessayer
    verifier(ok, "Drive revient : la mise à jour arrive, sans rien toucher")
    noter(f"… {time.monotonic() - debut:.0f} s plus tard")


@scenario
def telephone_perdu():
    """Sur un téléphone neuf, la sauvegarde rend toutes les fiches avec la réponse et le mot de passe, jamais sans ; puis elle continue."""
    sauvegarde_active()
    revenues, avant = set(PRESENTES), versions()
    reinstaller(ARGS.appli)
    ouvrir_appli()
    toucher(REPERES["restaurer"], "appli", quoi="« Restaurer une sauvegarde », coffre vide")
    attendre(lambda: trouver("dit=sauvegarde", "appli"), "l'écran « Sauvegarde »", 10)
    toucher(REPERES["restaurer"], "appli")
    entrer_dans_mon_drive()
    photo("restaurer-choix-du-fichier")
    toucher(f"dit={re.escape(FICHIER)}", "fichiers", quoi=FICHIER, sinon=Panne)
    dit_a_l_ecran(QUESTION, 20)
    autre = "un autre mot de passe"
    remplir(REPERES["champ_reponse"], REPONSE[1])
    remplir(REPERES["champ_mot_de_passe"], autre)
    toucher_en_bas(REPERES["continuer"], "Continuer")
    refus = lambda: "La réponse ou le mot de passe n'est pas le bon." in lisible("appli")
    verifier(attendre(refus, "", CALCUL, sinon=None), "un autre mot de passe n'ouvre rien", lisible("appli")[:300])
    photo("restaurer-refus")
    remplir(REPERES["champ_mot_de_passe"], MOT_DE_PASSE[1], len(autre))
    toucher_en_bas(REPERES["continuer"], "Continuer")
    donner_empreinte("restaurer", CALCUL)
    dit_a_l_ecran("Sauvegarde restaurée.", CALCUL)
    photo("sauvegarde-restauree")
    m = re.search(r"(\d+) fiches ajoutées", lisible("appli"))
    verifier(m and int(m[1]) == len(revenues), f"les {len(revenues)} fiches sont annoncées", lisible("appli")[:200])
    toucher(REPERES["reprendre"], "appli", quoi="« Continuer » : tenir à jour ce même fichier")
    dit_a_l_ecran("Sauvegarde activée.")
    toucher(REPERES["ok"], "appli")
    attendre(lambda: len(versions()) > len(avant), "", 10, 1, None)  # Drive finit d'écrire après avoir rendu la main
    verifier({v.split("/")[0] for v in versions()} == {v.split("/")[0] for v in avant} and len(versions()) > len(avant),
             "elle continue dans le même fichier", f"{avant} puis {versions()}")
    PRESENTES.update(revenues)
    garder_pour_un_navigateur(page_de_drive(), *PRESENTES)
    ouvrir_appli()
    for cle in QUATRE:
        verifier(dans_la_liste(cle), f"« {FICHES[cle]['nom']} » est revenu")
    for cle, champ, attendue in (("motdepasse", "motdepasse", FICHES["motdepasse"]["motdepasse"]), ("carte", "carte", GROUPES)):
        viser(champ)
        choisir_fiche(cle)
        donner_empreinte("après la restauration")
        verifier_valeur(champ, attendue, f"« {FICHES[cle]['nom']} », revenu, s'écrit au clavier")
    for partie, champ in (("expiration", "expiration"), ("cvc", "cvc"), ("titulaire", "nom")):
        ajouter_partie(partie, champ, "Natif", FICHES["carte"][partie])


@scenario
def mise_a_jour():
    """La nouvelle version s'installe par-dessus la publiée : clavier toujours choisi, coffre intact, empreinte valable."""
    cles = ("motdepasse", "carte", "email")
    if ARGS.ancienne:
        try:
            reinstaller(ARGS.ancienne)
            fiches_pretes(*cles)
        except Echec as e:  # ses écrans ne sont plus ceux que le pilote connaît
            noter(f"la version publiée n'a pas pu être remplie ({e}) : mise à jour essayée d'une version à elle-même")
            reinstaller(ARGS.appli)
    fiches_pretes(*cles)
    jouer.octet = fin_du_journal()  # les faux pas de la version publiée ne comptent pas
    installer(ARGS.appli, "la mise à jour")
    time.sleep(3 * LENTEUR)
    ouvrir_appli()
    for cle in cles:
        verifier(dans_la_liste(cle), f"« {FICHES[cle]['nom']} » est toujours là")
    verifier(shell("settings get secure default_input_method").startswith(PAQUET), "le clavier est toujours choisi")
    viser("motdepasse")
    choisir_fiche("motdepasse")
    donner_empreinte("après la mise à jour")
    verifier_valeur("motdepasse", FICHES["motdepasse"]["motdepasse"], "le mot de passe se déchiffre encore")


@scenario
def redemarrage():
    """Avant le premier déverrouillage, le clavier marche sans rien montrer ; après, le coffre est là."""
    fiches_pretes("motdepasse", "email")
    redemarrer()
    shell("input keyevent 224")
    attendre(regarder, "", 40, 1, None)
    shell(f"am start --activity-clear-top -n {CIBLE}/.SurVerrou --es champ email --ez vider true")
    attendre(lambda: (e := cible("SurVerrou")) and e["premier_plan"] and e["champs"], "champs montrés avant le premier déverrouillage", 40)
    clavier_la = lambda: (e := cible("SurVerrou")) and e.get("clavier")  # absent tant que l'écran n'est pas dessiné
    for _ in range(6):  # les derniers réglages du démarrage recréent l'écran et peuvent emporter le clavier : on retouche le champ
        if attendre(clavier_la, "", 5, sinon=None):
            time.sleep(3 * LENTEUR)
            if clavier_la():
                break
        taper_ici(*centre(cible("SurVerrou")["champs"]["email"]))
    else:
        raise Echec("aucun clavier avant le premier déverrouillage, même en touchant le champ")
    photo("avant-premier-deverrouillage")
    vu = lisible("clavier")
    verifier(any(f["paquet"] == PAQUET for f in fenetres() if OU["clavier"](f)), "notre clavier s'affiche avant le premier déverrouillage")
    verifier(not [v for v in VISIBLES if v in vu], "il ne montre rien du coffre", vu[:300])
    ecrire("abc")  # un mot de passe d'écran, s'il y en a un, se tape à ce moment-là
    verifier_valeur("email", "abc", "il écrit déjà", "SurVerrou")
    deverrouiller()
    accueil()
    viser("motdepasse")
    choisir_fiche("motdepasse")
    donner_empreinte("après le redémarrage")
    verifier_valeur("motdepasse", FICHES["motdepasse"]["motdepasse"], "le mot de passe se déchiffre après le redémarrage")
    fichiers_muets()


# ═══ 6. JOUER ET RENDRE COMPTE ════════════════════════════════════════════════════════════════════════════════════════

def diagnostic(nom):
    """Tout ce qui permet de comprendre une panne sans avoir le téléphone sous la main."""
    d = SORTIE / "pannes" / nom
    d.mkdir(parents=True, exist_ok=True)
    for fichier, action in {
        "fenetres.json": lambda: json.dumps(fenetres(), ensure_ascii=False, indent=1),
        "cible.json": lambda: json.dumps(cible(), ensure_ascii=False, indent=1),
        "empreinte.txt": lambda: shell("dumpsys fingerprint; dumpsys biometric"),
        "clavier.txt": lambda: shell("dumpsys input_method"),
        "fenetres-systeme.txt": lambda: shell("dumpsys window; dumpsys activity activities"),
    }.items():
        try:
            (d / fichier).write_text(action(), "utf-8")
        except Exception as e:  # un diagnostic qui échoue ne doit pas cacher la vraie panne
            dire(f"  (diagnostic {fichier} : {e})")
    try:
        photo(f"panne-{nom}")
    except Exception as e:
        dire(f"  (capture : {e})")


def fin_du_journal():
    return (SORTIE / "journal.txt").stat().st_size


def journal_depuis(octet):
    with open(SORTIE / "journal.txt", "rb") as f:
        f.seek(octet)
        return f.read().decode("utf-8", "replace")


def systeme():
    """Numéro du processus central d'Android. S'il change, Android a redémarré tout seul, avec tout ce qui était ouvert."""
    try:
        return shell("pidof system_server").strip()
    except Panne:
        return ""


def cause_du_redemarrage(depuis):
    s = journal_depuis(depuis)
    for motif in (r">>> system_server <<<.{0,2500}?(Abort message: [^\n]*)", r"(WATCHDOG KILLING SYSTEM PROCESS: [^\n]*)",
                  r"(FATAL EXCEPTION IN SYSTEM PROCESS: [^\n]*)", r"(Fatal signal [^\n]*system_server[^\n]*)"):
        if m := re.search(motif, s, re.S):
            return m[1].strip()[:300]
    return "cause absente du journal"


def plantages(depuis):
    """Arrêts brutaux de notre appli dans le journal, à partir de l'octet donné."""
    s = journal_depuis(depuis)
    trouves = []
    for bloc in re.split(r"(?=FATAL EXCEPTION)", s)[1:]:
        if f"Process: {PAQUET}" in bloc:
            trouves.append("\n".join(x.split(": ", 1)[-1] for x in bloc.splitlines()[:8]))
    trouves += re.findall(rf"ANR in {re.escape(PAQUET)}.*", s)
    trouves += re.findall(rf"Fatal signal .*{re.escape(PAQUET[-15:])}.*", s)
    return list(dict.fromkeys(trouves))  # le journal est relu depuis le début quand la recopie est relancée


def fuites(depuis):
    """Lignes du journal où se lit un secret, sauf nos propres commandes, qu'Android 17 y note (adbd)."""
    return [x.strip()[:300] for x in journal_depuis(depuis).splitlines() if any(s in x for s in SECRETS) and " adbd " not in x][:3]


def remettre_en_place():
    """Repart d'un écran propre, quoi qu'il soit arrivé au scénario précédent."""
    if verrouille():
        deverrouiller()
    for _ in range(3):
        if not invite():
            break
        shell("input keyevent 4")
        time.sleep(0.5 * LENTEUR)
    accueil()


def trop_long(*_):
    raise Echec("scénario interrompu : trop long")


def jouer(nom):
    f = SCENARIOS[nom]
    dire(f"▶ {nom} — {f.__doc__}")
    CONSTATS.clear()
    debut, jouer.octet, etat, erreur = time.monotonic(), fin_du_journal(), "réussi", ""
    avant = systeme()
    signal.signal(signal.SIGALRM, trop_long)
    signal.alarm(int(300 * LENTEUR))
    try:
        f()
    except Echec as e:
        etat, erreur = "raté", str(e)
    except Panne as e:
        etat, erreur = "panne", str(e)
    except Exception as e:
        etat, erreur = "panne", f"{type(e).__name__} : {e}"
        traceback.print_exc()
    finally:
        signal.alarm(0)
    time.sleep(0.5)
    arrets = plantages(jouer.octet)
    for a in arrets:
        verifier(False, "l'appli s'est arrêtée brutalement", a)
    for ligne in fuites(jouer.octet):
        verifier(False, "un secret est écrit dans le journal du téléphone", ligne)
    if any(not ok for ok, _ in CONSTATS):  # même si une panne a suivi : un plantage de l'appli en provoque souvent une
        etat = "raté"
    if etat == "raté" and not arrets and nom != "redemarrage" and systeme() != avant:
        etat = "panne"
        erreur = f"Android a redémarré tout seul pendant ce scénario ({cause_du_redemarrage(jouer.octet)}). {erreur}".strip()
    if erreur:
        dire(f"  ✘ {erreur}")
    if etat != "réussi":
        diagnostic(nom)
    dire(f"  {etat} en {time.monotonic() - debut:.0f} s")
    try:
        remettre_en_place()
    except (Echec, Panne) as e:
        dire(f"  (remise en place : {e})")
    return {"nom": nom, "but": f.__doc__, "etat": etat, "erreur": erreur, "secondes": round(time.monotonic() - debut),
            "constats": [{"ok": ok, "quoi": q} for ok, q in CONSTATS]}


def bilan(resultats, appareil):
    signes = {"réussi": "✅", "raté": "❌", "panne": "⚠️", "non joué": "⏭️"}
    lignes = [f"## Essais sur téléphone simulé — {appareil}", "", "| | Scénario | Durée | Détail |", "|---|---|---|---|"]
    for r in resultats:
        rates = [c["quoi"] for c in r["constats"] if not c["ok"]] + ([r["erreur"]] if r["erreur"] else [])
        notes = [c["quoi"] for c in r["constats"] if c["quoi"].startswith(NOTE)]
        detail = "<br>".join((rates or [f"{len(r['constats']) - len(notes)} vérifications"]) + notes)
        detail = detail.replace("|", "\\|").replace("\n", " ")[:600]
        lignes.append(f"| {signes[r['etat']]} | **{r['nom']}** {r['but']} | {r['secondes']} s | {detail} |")
    if any(r["etat"] == "panne" for r in resultats):
        lignes += ["", "⚠️ = le téléphone simulé ou le pilote est en cause, pas forcément l'appli."]
    texte = "\n".join(lignes) + "\n"
    (SORTIE / "bilan.md").write_text(texte, "utf-8")
    (SORTIE / "resultats.json").write_text(json.dumps(resultats, ensure_ascii=False, indent=1), "utf-8")
    if os.environ.get("GITHUB_STEP_SUMMARY"):
        with open(os.environ["GITHUB_STEP_SUMMARY"], "a", encoding="utf-8") as f:
            f.write(texte + "\n")


def paquet_de(apk):
    outils = sorted(Path(os.environ.get("ANDROID_HOME", "/nulle-part"), "build-tools").glob("*/aapt2"))
    if not outils:
        return None
    r = subprocess.run([outils[-1], "dump", "packagename", apk], capture_output=True, text=True)
    return r.stdout.strip() or None


def main():
    global PAQUET, SERIE, SORTIE, ARGS
    p = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    p.add_argument("--appli", required=True, help="l'APK à essayer")
    p.add_argument("--cible", required=True, help="l'APK de l'appli cible (construire.sh)")
    p.add_argument("--ancienne", help="la version publiée : la mise à jour s'essaie à partir d'elle")
    p.add_argument("--paquet", help="nom du paquet (sinon lu dans l'APK par aapt2)")
    p.add_argument("--serie", default=SERIE)
    p.add_argument("--sortie", default=str(SORTIE))
    p.add_argument("--reperes", help="fichier json qui remplace des lignes de REPERES")
    p.add_argument("--seulement", help="scénarios à jouer, séparés par des virgules")
    p.add_argument("--sauf", default="", help="scénarios à ne pas jouer")
    p.add_argument("--deja-installees", action="store_true", help="mise au point : ne réinstalle pas les deux applis")
    ARGS = p.parse_args()
    SERIE, SORTIE = ARGS.serie, Path(ARGS.sortie)
    SORTIE.mkdir(parents=True, exist_ok=True)
    (SORTIE / "journal.txt").touch()
    if ARGS.deja_installees:  # un essai précédent a pu laisser une fiche ouverte
        refermer_le_coffre.ouvert = time.monotonic()
    PAQUET = ARGS.paquet or paquet_de(ARGS.appli) or p.error("aapt2 introuvable (ANDROID_HOME ?) : préciser --paquet")
    if ARGS.reperes:
        REPERES.update(json.loads(Path(ARGS.reperes).read_text("utf-8")))
    demandes = ARGS.seulement.split(",") if ARGS.seulement else list(SCENARIOS)
    demandes = [s for s in demandes if s not in ARGS.sauf.split(",")]
    inconnus = set(demandes) - set(SCENARIOS)
    if inconnus:
        p.error(f"scénarios inconnus : {', '.join(inconnus)} (connus : {', '.join(SCENARIOS)})")

    resultats, appareil, octet = [], "?", fin_du_journal()
    try:
        preparation = [
            ("démarrage", attendre_demarrage), ("droits root", droits_root), ("journal", journal_continu),
            ("cible", lambda: ARGS.deja_installees or installer(ARGS.cible, "la cible")),
            ("appli", lambda: ARGS.deja_installees or installer(ARGS.appli, "l'appli")),
            ("français", en_francais), ("réglages", regler), ("yeux", brancher_les_yeux),
            ("code et empreinte", poser_code_et_empreinte), ("clavier", choisir_clavier)]
        debut = time.monotonic()
        for nom, action in preparation:
            dire(f"● {nom}")
            action()
        appareil = (f"Android {shell('getprop ro.build.version.release').strip()} "
                    f"(API {shell('getprop ro.build.version.sdk').strip()}, {shell('getprop ro.build.flavor').strip()}), "
                    f"{PAQUET} {(re.findall(r'versionName=(.*)', shell(f'dumpsys package {PAQUET}')) or ['?'])[0].strip()}")
        secondes = time.monotonic() - debut
        dire(f"Prêt en {secondes:.0f} s : {appareil}")
        time.sleep(3 * LENTEUR)  # le clavier vient d'être choisi, sans aucun champ ouvert : c'est le moment d'un faux pas
        arrets = [] if ARGS.deja_installees else plantages(octet)
        if arrets:
            dire("  ✘ l'appli s'est arrêtée brutalement — " + arrets[0])
            resultats.append({"nom": "préparation", "but": "Installer l'appli, autoriser et choisir le clavier.", "etat": "raté",
                              "erreur": "", "secondes": round(secondes),
                              "constats": [{"ok": False, "quoi": "l'appli s'est arrêtée brutalement — " + a} for a in arrets]})
    except (Panne, Echec) as e:
        dire(f"✘ préparation : {e}")
        diagnostic("preparation")
        resultats.append({"nom": "préparation", "but": "", "etat": "panne", "erreur": str(e), "secondes": 0, "constats": []})
        bilan(resultats, appareil)
        return 2

    for i, nom in enumerate(demandes):
        resultats.append(jouer(nom))
        if nom == "temoin" and resultats[-1]["etat"] != "réussi":
            resultats += [{"nom": n, "but": SCENARIOS[n].__doc__, "etat": "non joué", "erreur": "", "secondes": 0, "constats": []}
                          for n in demandes[i + 1:]]
            break
        bilan(resultats, appareil)  # à chaque fois : si la machine s'arrête net, il reste un bilan
    bilan(resultats, appareil)
    if journal_continu.processus:
        journal_continu.processus.terminate()
    etats = [r["etat"] for r in resultats]
    dire(" · ".join(f"{etats.count(e)} {e}" for e in ("réussi", "raté", "panne", "non joué") if e in etats))
    return 1 if "raté" in etats else 2 if set(etats) != {"réussi"} else 0


if __name__ == "__main__":
    sys.exit(main())
