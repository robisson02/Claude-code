# Les images du jeu : d'où elles viennent, comment les refaire

Rien n'est chargé d'ailleurs : tout tient dans `public/ressources/`, et le jeu tourne hors ligne. Les originaux peints sont dans
`art/planches/` (dans le dépôt) ; `art/images/` contient leurs découpes (hors du dépôt : elles se refont).

## 1. Le trajet d'une image

```
art/listes/*.json        ce qu'il y a sur chaque planche (noms, visuels, demandes au peintre)
art/planches/*.webp      les planches peintes
   │ planches.py couper · heros.py · sols.py zones · interface.py
art/images/<genre>/      une image détourée par chose : monstres boss decors icones sorts ui effets habits heros sols betes composes cousins
   │ composer.py · cousins.py · betes.py        (images nouvelles, faites de celles qu'on a déjà : aucun service, aucun crédit)
   │ plan_atlas.py  →  art/atlas.json            (quelle image va dans quel atlas, à quelle hauteur)
   │ atlas.py [nom…]
public/ressources/atlas/<nom>.webp + src/rendu/atlas.json      ce que le jeu charge
```

Tous les outils sont dans `outils/art/` ; chacun dit son mode d'emploi en tête de fichier. Python 3 avec Pillow et numpy.

- Tout refaire après une planche nouvelle : `planches.py couper`, `plan_atlas.py`, puis `atlas.py` avec le nom des atlas touchés. Jamais deux
  `atlas.py` à la fois : ils écrivent le même plan. Un atlas plein à plus de 87 % risque de ne plus tenir ; `plan_atlas.py` règle les hauteurs.
- Le rouge pur et le bleu pur d'une icône d'équipement sont ses deux couleurs : le jeu les remplace (`src/rendu/recolore.ts`).
- Les artisans sont peints en couleurs codées (peau verte, cheveux bleus, tablier rouge) : `heros.py` en tire une base grise et des masques,
  `src/rendu/artisan.ts` les recolore, puis pose la toque et l'outil portés.

## 2. Composer un décor

`python3 outils/art/composer.py <zone> [id…] [--vue planche.png]` exécute `outils/art/composes/<zone>.py`. Une recette est une fonction qui rend une
`Scene` : on y pose des images déjà peintes, agrandies, reteintes, empilées. Le nom de la recette dit à quoi elle sert :

| Nom | Sens |
|---|---|
| `<id>`, `<id>~2`, `<id>~3` | un décor du casting et ses variantes, tirées au sort sur les cartes |
| `<id>--sec` | la version posée à terre d'un décor peint les pieds dans l'eau |
| `<zone>--<commun>` | la version du pays d'un décor commun (muret, haie, torche, étal, établi…) |
| `secret-<zone>-<nom>` | le signe d'un secret |
| `fx-<zone>-<nom>` | un effet propre à un boss ou à un lieu |

Une image vraiment peinte l'emporte sur un composé, un composé l'emporte sur un cousin (`cousins.py` : un décor commun, teinté).
Dans tous les pays, `_partout.py` monte d'office l'étal à la couleur du pays et `_village.py` les étals fermés et les panneaux du boss.
Les fichiers de recettes se prêtent des fonctions : n'en renomme pas un sans chercher qui l'importe.

**Les récoltes.** Celles d'un pays sont dans ses recettes. Les trente communes (`donnees/communs/recoltes.json`) et les cinq `reste-<métier>` (ce qui
demeure une fois qu'on a cueilli, pour toutes les récoltes : chaume, tiges, ronds dans l'eau, creux, souche) sont dans `_recoltes.py`, qui se lance tout
seul : `python3 outils/art/composes/_recoltes.py [id…] [--vue planche.png]`. Elles vont dans la planche `recoltes`, chargée avec toute carte où quelque
chose pousse. 176 pixels de haut, 236 pour les arbres (`ARBRES` dans `plan_atlas.py`). Une récolte sans image ne se verrait pas et ne se cueillerait
pas : `tests/monde/contenu-reel.test.ts` vérifie que tout ce que le monde montre a son dessin.

**Les curiosités.** Les quarante expressions prises au pied de la lettre (`donnees/communs/curiosites.json`) sont dans `_curiosites.py`, qui se lance
aussi tout seul. Une curiosité porte le même identifiant partout : l'entrée des données, l'image, le décor sur la carte (`curio-poireau`). Sa hauteur, en
cases, est dans les données ; elle ne dépasse jamais une case et quart de large. Les planches `curiosites-1` à `curiosites-5` en portent huit chacune :
une carte ne charge que celles des siennes. Pour en ajouter une : la recette, l'entrée, puis `plan_atlas.py` et `atlas.py` pour la planche touchée.

**Les recettes de famille.** Leurs huit icônes de sort et leurs deux Commis sont dans `_famille.py`, qui se lance tout seul et écrit dans `sorts/famille-<nom>.png` et
`monstres/<commis>.png`. Planches : `sorts-famille`, `commis`, `portraits-1` et `portraits-2`. Les icônes de sort des métiers qui se lisaient mal sont refaites dans
`_sorts.py` (planche `sorts-<classe>`).

**Les plats.** Les pains, les soupes, les plats et les trois doses d'épices sont dans `_plats.py`, qui se lance tout seul (`_plats.py [forme…] [--vue planche.png]`) et
écrit dans `icones/` et `icones-hd/` ; planche `icones-plats`. La vaisselle est tournée comme au tour de potier (`Recipient`), le reste vient des icônes déjà peintes.
Le rouge pur devient ce qui se mange (croûte, soupe, confiture), le bleu pur ce qui le porte (bol, assiette, ruban, manche) ; `fige()` protège les autres couleurs de la
teinture. Quel plat montre quoi : `outils/montage/dessins.ts` pour les pays, `donnees/communs/objets.json` pour les plats communs. Une forme nouvelle s'ajoute aussi à
`ICONES` (`outils/lib/catalogue.ts`) et à la liste de `docs/CASTING.md`.

**Les clés des donjons.** Une par jeu de mots (la clé de bras a un biceps, la clé de sole nage), dans `_cles.py` : mêmes outils, même planche `icones-plats`, même table
`outils/montage/dessins.ts`.

`sculpter.py` fait ce que la composition ne sait pas faire (une saucière, une théière) : des volumes décrits par leur distance, éclairés
comme le reste. `betes.py` tire les bêtes de l'Éleveur de bêtes déjà peintes, à d'autres couleurs.

**Pour que tout aille ensemble** : lumière d'en haut à gauche, trait d'encre brun, matière visible (croûte, bois, toile), pied de l'objet au
bas de l'image, pas de texte ni de logo, rien qui ressemble à une vraie mascotte.

## 3. Le sol

`src/rendu/sol/matieres.json` décrit chaque matière : `texture`, `periode` (côté en cases), `droite` (alignée sur les cases : pavés, planches),
`aligne` (un carreau par case), `teinte`, `bord` et `grain` (comment elle recouvre sa voisine), `liquide` (couleurs d'un liquide qui n'est pas de
l'eau). `joint` ne sert qu'à `sols.py`, qui rend la texture répétable ; la Mer de Crème anglaise a son propre outil, `creme.py` (la crème des Îles,
l'écume de la Côte de Bœuf, du caramel et de la vanille). Un sol est peint une seule fois, à l'ouverture de la carte, par un programme graphique (`nuanceur.ts`). À midi la lumière éclaircit d'environ 10 % : peins une nuance plus sombre que voulu.

Les ponts et les pontons sont en planches, sauf dans les pays qui ont les leurs : un sol d'usage `pont` dans `docs/casting/<zone>.json`, une ligne
`pilotis` dans `matieres.json`, et une texture calculée par `python3 outils/art/ponts.py [nom…]` (rouleaux à pâtisserie, saucissons, baguettes, plaques de
caramel, tablettes, cageots, bâtonnets, boudoirs). Aucune image peinte là-dedans : des volumes éclairés comme le reste.

Un motif régulier se coud sur son propre pas, sinon la couture se voit : `interface.py` découpe le bois sur ses planches et le vichy sur ses carreaux (table
`SUR_MESURE`), et `briques.webp` a été recousue à la main sur deux rangs de briques. Elle n'a pas d'image source : ne la refais pas avec `sols.py`.

## 4. Tailles et places

- Décors : 3,2 pixels d'atlas par unité monde (`FINESSE_DECOR`, `src/rendu/pose.ts`). Une case fait 64 × 32 unités.
- L'atlas garde pour chaque image le milieu et la largeur de son appui : c'est là qu'elle touche le sol, et ce qui règle son ombre.
- Montures et mascottes : `src/rendu/montures.ts` (hauteur, ligne de selle, allure). Les jambes du cavalier passent devant ou derrière selon la ligne.
- Une créature inconnue ou une image absente donne un « ? » et un avertissement, jamais une erreur.

## 5. Voir avant de garder

`composer.py --vue` écrit une planche à juger. Les pages de `essais/` montrent un atlas, un pion, un ciel ou un effet dans le vrai moteur
(`npm run dev`, puis `/essais/<page>.html`). Regarde toujours le résultat sur une carte : un beau dessin trop grand cache ce qu'il faut toucher.
