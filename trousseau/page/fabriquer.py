#!/usr/bin/env python3
# Une sauvegarde d'essai, écrite sans rien du code de l'application : le format doit se comprendre d'après sa seule description.
# Toutes les valeurs sont inventées.
#   pip install cryptography
#   python3 fabriquer.py > <arbre>/app/src/test/resources/sauvegarde-python.json        les données seules
#   python3 fabriquer.py <arbre>/app/src/main/assets/sauvegarde.html > essai.html        la page entière
#
# Le format. b64 : base 64 ; boîte : 12 octets au hasard, puis AES-256-GCM (qui vérifie aussi son lien).
#   {"format": "trousseau-page", "v": 1, "question": …, "kdf": "PBKDF2-SHA256", "iter": 2000000, "salt": b64(16 octets),
#    "cles": b64(boîte), "contenu": b64(boîte)}
#   clé 1    PBKDF2-HMAC-SHA256(réponse nette + "\n" + mot de passe net, salt, iter), 32 octets. « Net » : voir plus bas, et
#            app/src/test/resources/normalisation.json pour des exemples
#   cles     fermée par la clé 1 : la clé du coffre, puis celle du fichier. Lien : trousseau-page|1|cles|PBKDF2-SHA256|iter|salt|question
#   contenu  fermé par la clé du fichier : {"quand": ms, "fiches": [{id, categorie, nom, visible, modifiee, scelle}]}.
#            Lien : trousseau-page|1|contenu|cles
#   scelle   comme dans le coffre : l'octet 1, puis une boîte fermée par la clé du coffre. Lien : trousseau|1|id
import base64
import hashlib
import json
import os
import sys
import unicodedata
from cryptography.hazmat.primitives.ciphers.aead import AESGCM

b64 = lambda octets: base64.b64encode(octets).decode()
en_json = lambda quoi: json.dumps(quoi, ensure_ascii=False)


SIGNES = {"œ": "oe", "æ": "ae", "ø": "o", "ł": "l", "đ": "d", "ı": "i", "ß": "ss", "°": "o"}


def simple(t):
    """Sans accents, ni majuscules, ni caractères invisibles."""
    t = "".join(c.lower() for c in unicodedata.normalize("NFKD", t))
    return "".join(SIGNES.get(c, c) for c in t if unicodedata.category(c) not in ("Mn", "Mc", "Me", "Cf"))


def reponse_nette(t):
    """Seulement ses lettres et ses chiffres."""
    return "".join(c for c in simple(t) if unicodedata.category(c)[0] in "LN")


def mot_de_passe_net(t):
    """Ses signes aussi, mais pas ses espaces."""
    return "".join(c for c in simple(t) if c not in "\t\n\v\f\r" and unicodedata.category(c)[0] != "Z").replace("’", "'")


def fermer(cle, clair, lien):
    iv = os.urandom(12)
    return iv + AESGCM(cle).encrypt(iv, clair, lien.encode())


def fabriquer(question, reponse, mot_de_passe, fiches, tours, quand):
    sel, du_coffre, du_fichier = os.urandom(16), os.urandom(32), os.urandom(32)
    phrase = reponse_nette(reponse) + "\n" + mot_de_passe_net(mot_de_passe)
    cle = hashlib.pbkdf2_hmac("sha256", phrase.encode(), sel, tours, 32)
    lien = "|".join(["trousseau-page", "1", "cles", "PBKDF2-SHA256", str(tours), b64(sel), question])
    cles = b64(fermer(cle, du_coffre + du_fichier, lien))
    rangees = []
    for i, (categorie, nom, visible, parties) in enumerate(fiches):
        f = dict(id=f"fiche-{i}", categorie=categorie, nom=nom, visible=visible, modifiee=1)
        if parties:
            f["scelle"] = b64(b"\x01" + fermer(du_coffre, en_json(parties).encode(), "trousseau|1|" + f["id"]))
        rangees.append(f)
    contenu = b64(fermer(du_fichier, en_json(dict(quand=quand, fiches=rangees)).encode(), "trousseau-page|1|contenu|" + cles))
    return dict(format="trousseau-page", v=1, question=question, kdf="PBKDF2-SHA256", iter=tours, salt=b64(sel), cles=cles, contenu=contenu)


FICHES = [
    ("MOT_DE_PASSE", "Banque des Exemples", "marie.exemple", {"MOT_DE_PASSE": "Tulipe-42 zkQ!é<b>"}),
    ("MOT_DE_PASSE", "Boutique Fictive", "marie@exemple.fr", {"MOT_DE_PASSE": "Mimosa_2027"}),
    ("MOT_DE_PASSE", "École de musique", "famille.exemple", {"MOT_DE_PASSE": "  deux espaces  "}),
    ("MOT_DE_PASSE", "<img src=x onerror=alert(1)>", "", {"MOT_DE_PASSE": "</script><script>alert(1)</script>"}),
    ("MOT_DE_PASSE", "Perdue avant", "ancien", None),
    ("CARTE", "Carte bleue", "4242", {"NUMERO": "4242424242424242", "EXPIRATION": "05/2031", "CVC": "737", "TITULAIRE": "MARIE EXEMPLE"}),
    ("CARTE", "American", "0005", {"NUMERO": "378282246310005", "EXPIRATION": "11/2029", "CVC": "1234"}),
    ("EMAIL", "Perso", "marie@exemple.fr", None),
    ("EMAIL", "Travail", "marie.exemple@societe-des-exemples.example", None),
]

if __name__ == "__main__":
    donnees = en_json(fabriquer("Quel était le surnom de ma grand-mère ?", "Mamie Cœur-d'Été", "quatre mots jamais réunis", FICHES, 2_000_000, 1_798_300_800_000))
    if len(sys.argv) > 1:
        donnees = open(sys.argv[1], encoding="utf-8").read().replace("@DONNEES@", donnees.replace("<", "\\u003c"))
    sys.stdout.buffer.write(donnees.encode())
