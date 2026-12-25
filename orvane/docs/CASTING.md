# Le casting des zones

Avant d'écrire le contenu détaillé d'une zone, on fixe sa **distribution** : créatures, décors, sols, récoltes, habitants, cartes, donjon,
objets, quêtes. Une fiche par zone, `docs/casting/<zone>.json`. Elle sert deux fois : aux auteurs du contenu (les noms et les identifiants
sont définitifs) et à la fabrication des images (les champs `visuel` sont envoyés tels quels au peintre).

## Règles de fond

- `BIBLE.md` et `ancien/monde.json` font foi. Les trois monstres, le boss, sa mécanique et le paysage de `monde.json` sont **repris, jamais
  contredits**. On ajoute 2 monstres et 1 monstre rare.
- **Tout est jeu de mots**, sur la nourriture, les métiers de bouche, le marché ou la grande distribution, et lié au pays. Un bon jeu de mots
  se comprend à l'oreille, tout de suite. S'il faut l'expliquer deux fois, on en cherche un autre. Jamais méchant, jamais une personne réelle,
  jamais une vraie marque écrite, jamais un nom venu d'un jeu existant (voir `docs/recherche-dofus.md`, « mots à ne pas utiliser »).
- Aucun nom déjà pris : ni dans `monde.json`, ni dans les autres fiches de `docs/casting/`.
- Français simple et chaleureux. Typographie française : espace insécable (U+00A0) avant : ; ! ? et dans « ».
- Identifiants : minuscules, sans accents ni apostrophes, tirets. Uniques dans tout le jeu.

## Règles des `visuel` (en anglais, envoyés au peintre)

- 20 à 40 mots. On décrit **ce qu'on voit** : silhouette, matières, couleurs, expression, un ou deux détails drôles. Pas d'histoire, pas de
  nom, pas de jeu de mots français.
- La matière d'abord : crust, crumb, glaze, wax rind, wool, slate, brushed copper, burlap, wet scales… On doit avoir envie de toucher.
- Une silhouette lisible en petit (la créature mesure 2 cm sur un téléphone) : une idée forte, pas dix.
- Jamais de texte, lettre, chiffre, logo ni marque. Une étiquette est toujours vierge (« blank tag »). Jamais d'humain réaliste ni de sang.
- **Pas de rose vif ni de magenta** (c'est la couleur du fond à détourer). Violet, prune, bordeaux et rose pâle sont permis.
- Une créature tient seule dans sa case : pas de décor autour, pas de sol, pas de flaque large.
- Un décor est vu de trois quarts et d'un peu haut (vue isométrique), posé, entier, sans sol autour (« no ground »). Il doit tenir sur une
  case (losange) ou deux.
- Un sol est une matière vue exactement du dessus, sans objet isolé, sans ombre portée, sans bord, régulière, qui peut se répéter.

## Format

```jsonc
{
  "zone": "pres-sales", "nom": "Les Prés-Salés", "niveaux": [13, 19],          // [min, max], ou null pour Grand-Étal
  "ambiance": "une phrase : la lumière, l'odeur, le bruit",
  "palette": { "dominante": "#hex", "appui": "#hex", "accent": "#hex", "ciel": ["#hex haut", "#hex bas"], "ombre": "#hex" },
  "lumiere": { "jour": "#hex", "soir": "#hex", "nuit": "#hex" },               // teinte multipliée sur la carte, claire (jour ≈ #fff6e6)
  "meteo": null,                                                               // pluie, neige, brume, sable, feuilles, prospectus, embruns, petales, cendres
  "panorama": "English, 40–70 words: a wide painted landscape of the zone, foreground, middle, far, light. No characters close-up, no text.",

  "sols": [                                                                    // exactement 3 (4 si la zone a une eau à elle)
    { "id": "pres-sales-herbe", "nom": "herbe salée", "usage": "base", "visuel": "…" },          // base | secondaire | chemin | eau | pont (outils/art/ponts.py)
  ],

  "monstres": [                                                                // 6 : les 3 de monde.json, 2 nouveaux, 1 rare
    { "id": "bouc-emissaire", "nom": "Bouc-émissaire", "jeu": "…", "nouveau": false, "rare": false,
      "role": "tank", "comportement": "colle", "famille": "chevre", "taille": 1.1,  // rôles et comportements : src/types/contenu.ts
      "element": "T",                                                          // élément principal de ses coups : F E T S C
      "visuel": "…", "sorts": ["une idée par sort, 2 ou 3 idées, en une phrase"],
      "ressource": { "id": "corne-de-bouc", "nom": "Corne de bouc", "icone": "corne", "couleurs": ["#hex"] } }
  ],
  "boss": { "id": "vivaloup", "nom": "Le Vivaloup", "titre": "surnom drôle", "taille": 1.8, "visuel": "…",
            "ressource": { "id": "…", "nom": "…", "icone": "…", "couleurs": ["#hex"] } },
  "invites": [ { "id": "mouton-sale", "nom": "Mouton salé", "visuel": "…", "taille": 1 } ],  // 0 à 2 créatures que la mécanique du boss exige ("auSol": true : une chose posée sur une case, sans fiche)
  "compagnon": { "genre": "mascotte", "id": "…", "nom": "…", "jeu": "…", "visuel": "…", "obtention": "une phrase" },  // ou "monture"

  "decors": [                                                                  // 9 : voir plus bas
    { "id": "pres-sales-pilotis", "nom": "…", "usage": "obstacle", "bloquant": true, "hauteur": 1.6, "visuel": "…" }
  ],
  "recoltes": [                                                                // 3 ou 4 points de récolte, de métiers différents
    { "id": "salicorne-sauvage", "nom": "Salicorne sauvage", "metier": "cueilleur", "niveau": 15, "visuel": "…",
      "objet": { "id": "salicorne", "nom": "Salicorne", "icone": "algue", "couleurs": ["#hex"] } }
  ],

  "cartes": [                                                                  // 9 cartes, une par position [colonne, ligne] de 0 à 2
    { "id": "pres-sales.le-bourg", "nom": "…", "pos": [1, 1], "role": "village", "traits": ["place", "etals"], "texte": "une phrase" }
  ],
  "pnj": [                                                                     // 4 ou 5, dont exactement un avec un "visuel" (le personnage du pays)
    { "id": "…", "nom": "…", "titre": "métier ou surnom", "carte": "pres-sales.le-bourg", "role": "quete", "visuel": "…", "caractere": "une phrase" },
    { "id": "…", "nom": "…", "titre": "…", "carte": "…", "role": "marchand", "classe": "fromagicien", "sexe": "f", "caractere": "…" }
  ],

  "donjon": { "id": "…", "nom": "…", "salles": ["nom", "nom", "nom"], "salleBoss": "nom", "cle": { "id": "…", "nom": "…" }, "carte": "id de la carte de la porte",
              "defis": ["trois conditions amusantes et vérifiables"] },
  "panoplie": { "id": "…", "nom": "…", "couleurs": ["#hex", "#hex"], "pieces": { "toque": "nom", "tablier": "nom", "medaille": "nom", "bague": "nom", "ceinture": "nom", "sabots": "nom" } },
  "panoplieBoss": { "id": "…", "nom": "…", "couleurs": ["#hex", "#hex"], "pieces": { "toque": "nom", "tablier": "nom", "medaille": "nom", "outil": "nom" }, "outilFamille": "hachoir" },
  "quetes": {
    "chapitre": { "titre": "…", "donneur": "id de pnj", "etapes": ["3 à 6 étapes, une phrase chacune, la dernière au donjon"] },
    "secondaires": [ { "titre": "…", "donneur": "id de pnj", "resume": "2 phrases" } ]    // 3
  },
  "liberee": "ce qui change dans le village quand le boss est vaincu (2 phrases)",
  "secrets": ["une ou deux trouvailles cachées sur les cartes"]
}
```

### Les 9 décors

| `usage` | Nombre | Quoi | `hauteur` (en cases) |
|---|---|---|---|
| `obstacle` | 3 | ce qui cache et bloque : arbre, rocher, muret, meule… | 0,8 à 2,2 |
| `ambiance` | 2 | petit et non bloquant : touffe, fleurs, cailloux, débris | 0,3 à 0,7 |
| `village` | 2 | une maison ou une échoppe du pays (bâtiment de 2 cases), un objet de place (puits, étal, lampadaire) | 1 à 3 |
| `donjon` | 1 | la porte du donjon, spectaculaire | 2 à 3 |
| `remarquable` | 1 | la grande chose unique du pays, posée sur sa carte remarquable | 2 à 4 |

### Les 9 cartes

Rôles : 1 `village`, 1 `entree-donjon`, 1 `remarquable`, 6 `sauvage`. Les traits viennent de la liste de `CarteDef.traits`
(`src/types/contenu.ts`). La carte du village n'est pas forcément au centre. Pour les zones sans bloc 3 × 3 (Astrelier, Patacombes, Grand
Fournil), garder 9 cartes et mettre `pos` à `null`, en disant dans `texte` à quoi chacune est reliée.

Un pays en paix (`"paisible": true`, la Mer de Crème anglaise) n'a ni `monstres`, ni `donjon`, ni `panoplie`, ni `quetes.chapitre`, ni `liberee`, et ses comptes sont libres.

### Le catalogue des icônes

`icone` prend l'une de ces formes ; `couleurs[0]` la teinte. On ne crée une forme que si rien ne convient (la signaler dans le rapport).

- Fournil : pain-rond, baguette, croissant, brioche, biscuit, galette, pate-crue, farine-sac, farine-tas, levain-pot, miettes, gateau-part, tarte, meringue,
  bonbon, chocolat, caramel, sucre-cube, miel-pot, confiture-pot
- Crèmerie : fromage-meule, fromage-part, beurre-motte, lait-bouteille, creme-bol, oeuf
- Boucherie : viande-tranche, jambon, saucisson, saucisse, os, gras, cuir, corne, sabot-corne, griffe, croc, queue
- Bêtes : plume, laine, fourrure, ecaille, coquillage, perle, arete, nageoire, tentacule, carapace, pince, aile, toile, venin, mue
- Potager : feuille, herbes, fleur, graines, gousse, baies, pomme, agrume, noix, champignon, racine, oignon, ail, piment, pomme-de-terre, chou, carotte,
  epis, houblon, algue, epices
- Bois et pierre : buche, branche, ecorce, liege, resine, sel-cristal, sel-tas, craie, pierre, lingot, charbon, braise, gemme, glace, sable, argile
- Enseignes : etiquette, ticket, carton, ressort, boulon, neon, cable, tole, film, bouchon, capsule, jeton, roue, puce, ampoule
- À manger et à boire : fiole, soupe-bol, bouteille, tasse, gourde, pain-de-route, sandwich, conserve
- Pains : miche, couronne, quignon, tranche, tartine, mouillettes, triangles, pantoufle, pains-jumeaux, pain-au-lait, pain-chocolat, pain-de-mie,
  pain-epice, pain-forteresse, pain-fourre, pain-geant, pain-graines, pain-ile, pain-noix, pain-planche, pain-roue, pain-surprise
- Soupes : soupe-veloute, soupe-gratinee, soupe-poisson, soupe-tasse, soupe-epicee, soupe-caillou, soupe-fruits, soupiere, marmite, bol-breton,
  louche-pleine, goutte
- Plats : assiette, cocotte, coquillages-plat, coupe-crevettes, couscous, croque, fondue, gratin, legumes-farcis, omelette, poisson-plat, quiche,
  riz, steak, tourte, volaille
- Doses d'épices : epices-pincee, epices-cuillere, epices-louche
- Clés : cle-antimite, cle-des-songes, passe-courant, cle-de-huit, cle-a-sardines, cle-de-cuisse, pied-de-biche, paille-partout,
  cle-de-saint-frusquin, cle-de-sous-sol, cle-d-impulsion, cle-des-champs, cle-mentine, cle-a-mollets, cleramel, cle-de-douze, cle-de-bras, mot-cle,
  cle-de-sole, cle-sous-la-porte, cle-psydre, cle-a-corned-beef, cle-en-kit, rat-cle, cle-a-remonter, cle-de-contact, ebauche-de-cle
- Divers : cle, cle-croute, lettre, parchemin, livre, plan, clochette, panier, coffret, ficelle, tresse, tissu, poudre-etoile, cendre, encre
