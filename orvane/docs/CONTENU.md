# Écrire une zone

Une zone s'écrit dans **un seul fichier**, `donnees/fiches/<zone>.json` : la fiche. Le programme `npm run monter` lit cette fiche, le casting
(`docs/casting/<zone>.json`) et la fiche du boss (`docs/boss/<boss>.json`, écrite par une autre équipe), calcule tout ce qui est chiffré, et écrit
les treize fichiers de `donnees/zones/<zone>/`. On ne touche **jamais** à ces fichiers-là : ils sont réécrits à chaque montage.

**Modèle complet, à lire avant de commencer : `donnees/fiches/sables-d-olonne.json`.** Tout ce guide s'y retrouve.

```
npm run monter -- pres-sales                     # monte la zone ; sinon dit quoi corriger, avec le champ exact
npm run monter -- pres-sales --lire              # affiche la zone montée : sorts chiffrés, quêtes, dialogues (--lire=dialogues,quetes)
npm run valider -- --zone pres-sales             # contrôle : il faut « 0 faute »
npm run simuler -- --zone pres-sales             # joue de vrais combats dans ta zone : trop long, trop dur, trop facile ? (§ 9)
```

**À toi : `donnees/fiches/<zone>.json`, et rien d'autre.** D'autres auteurs écrivent les zones voisines en même temps : ne monte que la tienne, ne touche ni au
casting, ni aux tables communes, ni aux programmes. S'il manque quelque chose, dis-le dans ton compte rendu.

## 1. La marche à suivre

1. Lis le **casting de la zone en entier**. Ses noms, ses identifiants, ses jeux de mots, le titre des quêtes et leurs étapes sont définitifs.
   Lis aussi la fin de la zone d'avant et le début de celle d'après (ordre : `donnees/communs/zones-ordre.json`), et `docs/BIBLE.md` §8.
   Si `docs/boss/<boss>.json` existe, lis-le : tes habitants parlent de lui.
2. Écris la fiche, dans l'ordre du modèle. Vise **13 à 17 Ko** : plus court, il manque des blagues ; plus long, on ne lira pas tout sur un téléphone.
   **N'écris pas le boss ni ses invités** : ni `boss`, ni `invites` (§ 4). Si le modèle a encore une section `boss`, ne la copie pas.
3. Monte, corrige, monte encore. Puis valide : 0 faute. Un avertissement se corrige, ou s'explique dans ton compte rendu.
   Sont normaux pour l'instant : le boss provisoire (sa fiche « n'est pas encore là »), sa mécanique « pas encore écrite », et ce qui « viendra avec la zone… ».
4. **Relis avec `--lire`**, à voix haute. C'est là qu'on entend la blague qui tombe à plat, le sort qui ne fait pas ce qu'il dit, la réponse
   du joueur qui ne répond à rien.
5. **Fais jouer ta zone** avec `npm run simuler`. Si la ligne « en tout » dit autre chose que « bien », le § 9 explique quoi changer.

### Ce que le programme fait tout seul : ne l'écris pas

| Il calcule | À partir de |
|---|---|
| Victuailles, dégâts, CM, Pas, Rideau, Faux-fuyant, Ouverture, XP, Blé d'un monstre | son rôle, sa taille, sa rareté |
| Conservation : +20 dans son élément, −20 dans celui qu'il craint | F craint E, E craint C, C craint T, T craint S, S craint F |
| Le butin : sa ressource, une ressource commune, une pièce de panoplie | le casting |
| La puissance des sorts, leur icône, le nombre d'usages par tour | les CM, la portée, la zone, la relance |
| Les groupes de la zone, les salles du donjon pour 1, 2, 3 et 4 artisans | les monstres de la zone et trois sbires |
| Le boss, ses gardes, ses défis ; un boss provisoire en attendant | `docs/boss/<boss>.json` |
| Les statistiques des équipements, les bonus de panoplie, les prix | le niveau et ton « profil » |
| Les recettes, les points de récolte, l'étal du marchand, le guichet qui vend la clé | tes objets et les métiers |
| Le sol, les décors et leur densité, la lumière, la météo, les sorties | le casting |
| Les nœuds de dialogue, leurs conditions, les actions de quête, les réponses que tu n'as pas écrites | tes répliques |
| Les récompenses de quête, les huit succès, les Fèves légendaires | le niveau, le chapitre |

Toute valeur calculée peut être **forcée** (§ 9). N'en abuse pas : le calcul est équilibré, et il suivra les réglages à venir.

## 2. La fiche, champ par champ

```jsonc
{
  "zone": "sables-d-olonne",            // l'identifiant du casting
  "sousTitre": "…",                     // sous le nom de la zone, à l'arrivée
  "arrivee": "…",                       // lu la première fois qu'on entre : ce qu'on voit, ce qui cloche
  "style": "desert",                    // forme des cartes (liste au § 11)
  "monstres": { "<id>": { … } },        // § 3 : les six du casting
  "donjon": { … },                      // § 4 (le boss, lui, vient de docs/boss/)
  "panoplie": { … }, "panoplieBoss": { … }, "compagnon": { … },          // § 5
  "objets": { "<id>": "Une phrase." },  // § 5 : chaque ressource, chaque récolte et la clé du casting
  "nouveaux": [ "…" ],                  // § 5 : tes objets à toi
  "pnj": { "<id>": { … } },             // § 6 : tous ceux du casting, et ceux que tu ajoutes
  "chapitre": { … },                    // § 7 : l'histoire
  "secondaires": [ { … }, { … }, { … } ],                                // § 7 : les trois quêtes du casting, dans leur ordre
  "succes": { "liberee": "…", "bestiaire": "…", "cartes": "…", "panoplie": "…", "quetes": "…" },  // leurs noms ; sans toi, ils sont plats
  "secrets": [ { … }, { … } ]           // § 7 bis : deux par pays
}
```

Tu tapes des espaces ordinaires et l'apostrophe droite `'` : le programme met les espaces insécables avant `: ; ! ? %` et dans « ».
Les points de suspension s'écrivent `…`. Pas d'emoji.

## 3. Les monstres et leurs sorts

```json
"scarabeignet": {
  "texte": "Il pousse la même boule depuis toujours. Fourrée à quoi ? Il ne sait plus, et il refuse surtout qu'on goûte.",
  "repliques": ["C'est MA boule."],
  "sorts": [
    "Une bonne beigne | 3 cm : degats | Faite maison, servie chaude, sans serviette.",
    "Boule de pâte | 3 cm, 1-5 ligne, relance 2 : degats + pousse 2",
    "Voile de sucre glace | 2 cm, soi, relance 3 : bouclier 1.2 2t"
  ]
}
```

- `texte` : sa fiche du bestiaire. Deux phrases, une seule idée drôle. `repliques` : une ou deux, dites au début du combat.
- `recherche`, pour le monstre rare du pays seulement (obligatoire) : ce qu'on lui reproche sur l'affiche des Mises à prix, en 90 signes. « Pour larmes en bande organisée. »
- `sorts` : trois (deux à quatre). **Le premier est son coup ordinaire** : des dégâts, sans relance, utilisable chaque tour. Réduit au silence, il n'a plus que lui.
- Un monstre joue avec 6 CM par tour : deux coups à 3 CM, ou un sort à relance et un coup.

### Un sort = une ligne : `Nom | réglages : effets | Texte.`

Le **nom** et le **texte** sont facultatifs quand le casting les donne : sans nom, on prend le sort du casting **au même rang** ; avec le nom d'un
sort du casting, on prend son texte, où qu'il soit. Écris les deux pour un sort nouveau.

> **Le texte dit ce que le sort fait vraiment.** Les idées du casting ont été écrites avant les règles. Si l'idée dit « aveugle celui qui le
> touche » et que ton sort aveugle ses voisins, récris le texte. Le joueur prépare son tour en le lisant.

**Réglages**, séparés par des virgules, en commençant par les CM :

| Réglage | Exemples | Sans lui |
|---|---|---|
| coût | `3 cm` | obligatoire |
| portée | `contact`, `soi`, `4` (de 1 à 4), `2-6`, puis `ligne`, `diagonale`, `ligne+diagonale`, `sans-vue` | un coup : contact ; un soutien : `0-4` (soi ou un ami) ; un bond, une invocation : `1-3` ; une pose : `1-4` |
| zone | `croix 1`, `rond 2`, `anneau 2`, `ligne 3`, `travers 1`, `cone 2`, `demi-rond 2`, `carre 1`, `terrain`, puis `sans-centre`, `plein` (pas de baisse vers le bord) | une case |
| relance | `relance 2` : une fois tous les 2 tours ; `relance 20` : une fois par combat | chaque tour |
| attente | `attente 2` : pas avant le 3ᵉ tour | dès le début |
| usages | `2 par tour`, `1 par cible` | 2 par tour jusqu'à 3 CM, sinon 1 |
| pour qui | `allies` ou `ennemis` (qui est touché dans la zone) ; `cible allie`, `cible ennemi`, `cible caseLibre` | deviné d'après les effets |
| le reste | `element F` (F E T S C N), `maitre 10` (Coup de maître, en %), `icone cri`, `plafond 2` (poses en même temps), `priorite 2` | l'élément du casting, 5 %, devinés |

**Effets**, séparés par ` + ` (avec les espaces). Un nombre d'effet est un **multiple du coup de référence** du niveau : `degats 1` = un bon coup.

| Effet | Ce qu'il fait |
|---|---|
| `degats`, `degats 0.8`, `degats x2` | dégâts ; **sans nombre, la puissance est calculée** (conseillé) ; `x2` : en deux fois |
| `soin`, `soin 0.8` ; `bouclier 2t`, `bouclier 1.2 2t` | soigne ; bouclier pendant 2 tours |
| `pousse 2`, `attire 2`, `ramene 2` | déplace la cible ; `ramene` : rapproche un ami |
| `bond`, `dans-le-dos`, `echange` | va sur la case visée ; derrière la cible ; change de place avec elle |
| `retire 1 pas`, `retire 2 cm`, `vole 1 cm`, `vole 30% victuailles` | le joueur perd des Pas ou des CM (jamais plus de 2 entre deux de ses tours) ; `vole` les garde pour lui, ou se soigne de 30 % des dégâts faits |
| `brule`, `brule 0.3 2t` | dégâts à chaque début de tour |
| `ramolli 1t`, `enracine 1t`, `pesant 2t` | perd 1 Pas (`ramolli 2` : 2 Pas) ; ne marche plus ; ne bondit plus et ne change plus de place |
| `etourdi 1t`, `silence 1t`, `aveugle 2 1t` | passe son tour ; n'a plus que son Coup d'outil ; ne vise plus **à plus de 2 cases** |
| `attendri 2t`, `marque 20 2t` | sa Conservation baisse de 10 % ; il reçoit 20 % de dégâts en plus, et tous les monstres le visent |
| `plante 2t`, `glissant 1t`, `derobe 2t`, `invulnerable 2t` | aides : ni poussé ni attiré ; quitte le contact sans rien perdre ; invisible ; rien ne le blesse |
| `+20% degats 2t allies`, `+15 levure 2t`, `-1 pas 1t` | bonus ou malus : `degats pas cm rayon conservation maitre rideau faux-fuyant remontant levure` ; pour `soi`, `allies`, `cible`, `ennemis` |
| `gain-cm 1 allies`, `entame 25% 2t`, `dissipe bonus` | donne des CM ; une part des dégâts reçus ne se soignera plus (25 % au lieu de 10) ; retire `bonus`, `boucliers`, `etats` ou `tout` |
| `rebond x2 2 50%` | saute sur 2 autres cibles à 2 cases, à la moitié des dégâts |
| `renforce boule-de-pate 50% 2t` | ce sort-là fera 50 % de plus |
| `si dos : degats 0.5` | seulement si… `dos`, `contact`, `blessee` (moins de la moitié), `tombe` (la cible vient de tomber) |
| `pose nappe croix 1 2t entree : degats 0.3 + retire 1 pas` | au sol pour 2 tours : `nappe` (déclenche au `debut`, à l'`entree` ou à la `fin`), `piege` (caché), `fournee` (éclate au tour suivant). **Tout ce qui suit les deux-points est dans la pose** |
| `invoque` | fait venir un Commis, décrit à part : voir ci-dessous |

**Les durées** se comptent à la fin du tour de celui qui porte l'effet. Sur un joueur, `1t` couvre donc son prochain tour. Ce qu'un monstre se donne à
lui-même pendant son tour demande `2t` pour servir encore quand les joueurs répondent.

Un sort qui invoque s'écrit en deux champs :

```json
{ "sort": "Occupe-toi de tes oignons ! | 4 cm, 1-2, relance 2 : invoque | Un garde-oignon sort du sable. Deux au plus.",
  "commis": { "nom": "Garde-oignon", "victuailles": 0.25, "coup": "Coup d'échalote" } }
```

`commis` accepte aussi `cm`, `pas`, `comportement`, `dessin` (un invité ou un monstre de la zone ; sinon celui de l'invocateur, en petit) et `sorts`
(les mêmes lignes) à la place de `coup`. Un sort fait venir **un** Commis à la fois, deux au plus sur le terrain.

**Des sorts qui se jouent.** Chaque monstre pose *une* question au joueur : « je m'approche ou pas ? », « je casse son bouclier ou je l'ignore ? »,
« qui je protège ? ». Trois sorts qui font trois fois mal ne posent aucune question. Et six monstres d'une même zone posent six questions différentes.

## 4. Le donjon et le boss

```json
"donjon": {
  "texte": "Des boîtes de conserve empilées jusqu'au ciel, sans porte ni fenêtre. À consommer avant : dans très, très longtemps.",
  "titre": "Ouvre-boîte",
  "salles": ["Il fait froid, il fait noir, et quelqu'un a déjà pris ta place dans la boîte.", "…", "Avance de profil. Non, de l'autre profil."]
}
```

`texte` : lu devant la porte. `titre` : celui que gagne le joueur au premier passage. `salles` : une phrase par salle, dans l'ordre du casting (trois).

**Le boss n'est pas à toi.** Sa fiche, ses invités, ses défis et ses règles sont dans `docs/boss/<boss>.json`, écrits et mesurés par l'équipe des boss.
Tant que ce fichier n'existe pas, le montage met un boss provisoire et le dit : ta zone est jouable, continue. Tout le reste est pour toi : ce que les
habitants racontent de lui, sa ressource, la panoplie qu'il laisse, la clé, la salle d'avant. Ses indices sont précieux : un habitant peut souffler,
dans un bavardage, comment le battre (relis alors `conseils` dans sa fiche, pour ne pas mentir).

Pour changer une chose, et une seule, écris-la dans ta fiche : `"boss": { "titre": "…" }` remplace ce champ-là. C'est rare ; dis-le dans ton compte rendu.

<details><summary>La forme de docs/boss/&lt;boss&gt;.json (pour l'équipe des boss)</summary>

```jsonc
{ "boss": {
    "element": "T", "faible": "F", "famille": "momie",        // element obligatoire ; faible : ce qu'il craint, si ce n'est pas la règle du § 1
    "texte": "…", "repliques": ["…", "…"],
    "sorts": ["Bande à la main | 3 cm, 1-2 : degats | Un coup de bande, collé bien à plat."],   // comme au § 3, 9 CM par tour
    "phases": [["Bien emballé", "Il s'attache à toi !", "La règle, expliquée au joueur, avec les nombres."]],
    "conseils": ["…", "…", "…"],
    "defis": ["mecanique aucun-adherent", "sans-element F", "manches 10"],   // nom et phrase viennent du casting, au même rang ; sinon « Nom | La phrase. | condition »
    "gardes": [["sucricate", [0, 1, 1, 2]]]                    // combien pour 1, 2, 3 et 4 artisans
  },
  "invites": { "mouton-sale": { "role": "melee", "element": "T", "famille": "mouton", "texte": "…", "sorts": ["…"] } } }
```

Conditions de défi : `manches 10`, `sans-element F`, `sans-tomber`, `brigade 1`, `niveau 40`, `commande fait-main`, `mecanique <mot-cle>` (suivi par le module du boss).
Un invité qui ne sert que d'image à un Commis n'a pas besoin de fiche : cite-le dans `"dessin"`.
</details>

## 5. Les objets

**Panoplies.** Un `profil` et une ligne par pièce : `"allure | Texte."`.

```json
"panoplie": { "profil": "E2 victuailles1", "pieces": {
  "toque": "foulard rayures | Noué à midi pile. À treize heures, il faut tout recommencer." } }
```

- `profil` : chaque caractéristique suivie de sa part. `E2 victuailles1` : deux tiers d'Eaudace, un tiers de Victuailles. Caractéristiques : `F E T S C`,
  `toutes`, `victuailles`, `levure` (dégâts en plus), `coupDeMaitre`, `ouverture` (jouer tôt), `rideau` (retenir), `fauxFuyant` (s'échapper), `remontant` (soins),
  `savoirFaire`, `ristourne`, `conservationF`… Deux ou trois suffisent. **Deux panoplies d'une zone servent deux façons de jouer** : regarde aussi celle
  de la zone d'avant, pour changer d'élément.
- L'allure : une forme de l'emplacement, un motif, un ornement, dans l'ordre que tu veux (§ 11). Les couleurs viennent du casting.
- `panoplieBoss` a souvent un `outil` : sa famille est dans le casting. `"coup": "Nom | Texte"` donne le nom de son attaque.
- Dès le niveau 40, la panoplie du boss complète donne **+1 CM** ; celle de la zone donne +1 Pas quand elle peut le payer (vers le niveau 50). `"plus": "pas"`
  (ou `cm`, `rayon`, `commis`, `aucun`) force ou retire ce +1.

**Compagnon.** `{ "profil": "ouverture2 victuailles1", "texte": "…" }`. Il est donné par une réponse (`{donner fennectar}`), par une quête (`gagne`), ou
tombe d'un monstre (`"sur": "monstre 1%"`). Lis `obtention` dans le casting. Si tu n'en dis rien, une quête secondaire le donne.

**`objets`** : une phrase pour chaque ressource de monstre, de boss, de récolte, et pour la clé. Le nom fait déjà la blague : la phrase la prolonge, elle ne
l'explique pas. « Dure dehors, moelleuse dedans. Son propriétaire s'est carapaté. »

**`nouveaux`** : tes objets, une ligne chacun. `genre | Nom | réglages | Texte.` (sans réglage : `genre | Nom | Texte.`)

```json
"quete | Miette de nez | miettes, scorpi-oignon 60% | Du sablé vieux de mille ans. Encore croustillant.",
"pain | Sand-wich | Du sable entre deux tranches. C'est du sablé, détends-toi.",
"plat | Couscous toujours | donne ouverture | Cause toujours : j'ai la bouche pleine.",
"outil canne-a-peche | Canne à sucre | E2 victuailles1 | On lance, ça mord, et la moitié de la dune vient avec.",
"toque | Chapeau d'eau | F2 victuailles1, allure chapeau | Trois litres de réserve, portés sur la tête. Évite de saluer."
```

| Genre | C'est | Réglages |
|---|---|---|
| `quete` | un objet demandé par une quête (il ne tombe que pendant elle) | une icône (obligatoire), `monstre 60%` |
| `pain` | se mange aussi en combat ; soigne peu | |
| `soupe` | soigne beaucoup, hors combat | |
| `plat` | un bonus de 12 minutes | `donne levure`, `maitre`, `faux-fuyant`, `rideau`, `ouverture`, `conservation` ou `degats` |
| `toque`, `tablier`, `medaille`, `bague`, `ceinture`, `sabots`, `outil <famille>` | une pièce seule | un profil (obligatoire), `allure …` |
| `ressource`, `divers` | autre chose | une icône (obligatoire), `monstre 25%` |

**Franchir une frontière** : partout où l'on nomme quelqu'un, un objet, une carte, un boss ou une quête, le nom exact d'un autre pays marche aussi
(`parler colissos-de-passage`, `boss colissos`, `visiter massif-centrale.dernier-kilometre`).

Compte : **un pain, une soupe, un plat, deux équipements seuls**, et les objets de tes quêtes. Autres réglages : `niveau 36`, `prix 40`, `feuille #7FB04A #4E7A2C`
(icône et couleurs), deux couleurs seules (`#C79A5B #A8332A`) pour garder l'icône du genre, `sans-recette`, `pas-vendu`, `qualite soigne`, `qualite artisan` ou
`qualite boss` (plus de caractéristiques à niveau égal : à garder pour une fin de quête), `recette datte-du-jour x3 + bosse-a-infuser x2` (deux ingrédients au moins). Le catalogue des icônes est dans `docs/CASTING.md`
(pour un poisson : `nageoire`).

## 6. Les habitants

```json
"marchand-de-sables": {
  "accueil": "Bonjour… le sablé, c'est ici… enfin, c'était… (Il s'endort debout, très professionnellement.)",
  "libere": "Il fait nuit ! Une nuit toute noire, toute neuve ! Je n'ai jamais aussi bien dor…",
  "bavardages": [["C'est quoi, ton métier ?", ["Le soir, je lance du sablé dans les yeux, et les gens dorment.", "> Dans les yeux ?", "Dans la bouche, c'est un autre métier. Et un autre tarif."]]],
  "adieu": "Dors bien !"
}
```

- `accueil` (obligatoire) : ce qu'il dit quand on lui parle. `libere` : quand le boss est vaincu ; mets-en à trois habitants au moins, c'est la récompense
  du joueur. `bavardages` : jusqu'à trois questions du joueur, avec leur réponse. `adieu` : ce que répond le joueur pour partir.
- Un PNJ qui ne fait qu'accueillir s'écrit `"id": "Sa phrase."`.
- Chacun a **un** trait, celui du `caractere` du casting, et on l'entend dans chaque phrase.
- Le marchand a son étal, le gardien vend la clé, l'établi ouvre l'établi : c'est automatique. `"vend": ["harira prix 40", "chapeau-d-eau"]` ajoute des articles
  (`objet` ou `objet prix 40`) ; un deuxième marchand dit forcément ce qu'il vend.
- **Ajouter quelqu'un** : `nom`, `titre`, `carte` (nom court), `dessin` (un dessin du casting de n'importe quelle zone, ou `"fromagicien f"`), `role` (`ambiance`
  si tu ne dis rien). `quand` : la condition pour qu'il soit là. Une créature peut avoir sa taille : `"colissos 2.4"` (1,05 d'ordinaire, 3 au plus).
- **Un pays libéré se voit** : mets-y au moins un habitant de plus (`"quand": "liberee"`), au village, bien en vue. Le reste se fait tout seul (`src/scenes/village.ts`) :
  avant la victoire, étals fermés, panneaux de réclame du boss, lumière éteinte et musique sombre ; après, étals ouverts, guirlandes aux couleurs du pays, rumeur du
  marché et passants. L'étal d'un marchand reste toujours ouvert, et aucune case ne se ferme. Un pays sans `liberee` (la Mer de Crème) ne change pas.
- **Le Compagnon du Tour** passe dans chaque chapitre, un pas devant ou derrière toi : `"compagnon-du-tour": { "carte": "dune-autre-part", "quand": "quete chapitre encours e2",
  "accueil": "Mmmpf !" }`. On le trouve toujours dans une situation ridicule, il ne s'en vante pas, et il repart vers la zone suivante. Mère Fournil peut
  aussi passer (`mere-fournil`). Dans les étapes, écris leur nom court.
- `voyages` : `["carte : Ce que dit le joueur. {ble -20}"]`, pour un passeur.

### Les répliques

Une réplique est un texte, ou une **liste** : ce que dit le PNJ, et, après `>`, ce que répond le joueur.

| Écriture | Sens |
|---|---|
| `"Du sablé ? Où ça ?"` | le PNJ parle |
| `"> En forme de nez ?"` | le joueur répond, et le PNJ continue avec la ligne suivante |
| plusieurs `>` à la suite | le joueur choisit ; toutes mènent à la même suite |
| `">! Un escalier ? \| Un escalier qui retombe ? Change de maison."` | une mauvaise réponse : le PNJ répond, puis repose sa question |
| `">! C'est un toit. \| (Elle grelotte.) \| Non, non, garde-la."` | pareil, et le joueur reprend avec tes mots plutôt qu'avec « Je réessaie. » |
| `"> Merci ! {donner fennectar}"` | la réponse fait quelque chose |

Deux répliques à la suite sans `>` : le programme ajoute « Et ensuite ? », « Raconte. »… Écris toi-même la réponse dès qu'elle peut être drôle.
Ne mets pas toujours la mauvaise réponse en premier.

**Actions**, entre accolades, séparées par `;` : `donner objet x2`, `prendre objet x3`, `ble -20`, `xp 100`, `soigner`, `voyager carte`, `combat monstre x2, autre`, `ouvrir etabli`,
`chez-soi` (la brigade entre dans l'Arrière-boutique, une fois la conversation finie), `si niveau 40`. `prendre` et `ble -20` ne se proposent que si le joueur a de quoi. **Une réponse qui donne quelque chose doit être dans une étape de quête**, jamais dans
un bavardage : on pourrait la redemander. Une pièce d'équipement s'enfile aussitôt si sa place est vide : « (Enfiler les sabots.) » dit donc vrai.
**C'est la première réponse qui donne quelque chose (`donner`, `xp`, `ble`) qui valide l'étape** : mets tout dans la même, `{xp 70 ; donner sabots-collants}`, jamais l'XP d'abord et l'objet plus loin.
Qui partirait entre les deux perdrait l'objet, et les équipiers aussi (`tests/systeme/equipe.test.ts` le vérifie). L'objet et l'XP vont à chaque équipier qui en est à la même étape.

**Conditions** (`quand`, `apres`, `si …`) : `niveau 36`, `quete chapitre encours`, `quete chapitre encours e2` (à cette étape-là, et pas une autre), `quete <id> faite` (ou `jamais`),
`liberee`, `donjon salle-des-cadences` (terminé au moins une fois), `objet sable-fin x3`, `metier cueilleur 30`, `classe levainqueur`, `ble 50`, `heure 20-6`. `non` devant dit le contraire, `a ou b` l'une ou l'autre ; une liste veut dire « et ».
`liberee` vaut pour tout le compte, `quete …` pour l'artisan qui mène : quelqu'un que l'histoire demande de rencontrer ne s'en va pas quand le pays est libéré, sinon un deuxième artisan ne le trouverait plus (`non liberee ou quete chapitre encours e4`).

## 7. Les quêtes

```json
"chapitre": {
  "offre": ["Première réplique…", "> …", "Il me faut trois poignées de sablé.", "> J'y vais !", "> Plus tard, peut-être."],
  "encours": "Zzz… hm ? Je ne dormais pas. Je vérifiais mes paupières.",
  "etapes": [
    { "faire": "rapporter poignee-de-sable-fin x3 a marchand-de-sables", "dit": ["Du fin, du beau !", "Maintenant, il faut éteindre la Pyramide."] },
    { "faire": "parler sphinx", "dit": ["…"] },
    { "faire": "donjon" }
  ],
  "rendue": ["La nuit ! Tu entends ?", "> Non, rien.", "Voilà. C'est ça, le silence."]
}
```

- `offre` : la demande. Une première ligne en `>` est la question du joueur (« > Tu as perdu quelque chose ? ») ; sans elle, le programme en met une.
  **À la fin, la première réponse accepte, la deuxième refuse.**
- `encours` : ce que dit le donneur tant que ce n'est pas fini. Elle doit rester vraie à toutes les étapes.
- `etapes` : `faire`, et `dit` si on y rencontre quelqu'un (ce qu'il dit quand l'étape est réussie). `attend` : ce qu'il dit s'il manque des objets ; sinon, `encours`.
  **L'étape compte quand la conversation est finie** : si une réponse donne quelque chose (`{donner …}`), c'est elle qui valide l'étape ; sinon, n'importe quelle
  dernière réponse. Un joueur qui s'en va au milieu recommence la scène : ne mets jamais deux cadeaux sur deux chemins différents.
- `rendue` : la fin. Si la dernière étape n'est pas une rencontre, le programme ajoute « Retourne voir … » et c'est là que `rendue` se dit.
- **Le chapitre** : quatre à six étapes, la dernière est `donjon`. Le casting raconte les siennes. La première (« aller écouter Untel ») se joue
  dans l'`offre` : **ta fiche a donc une étape de moins**, et les autres prennent les phrases du casting, dans l'ordre. Si tu découpes autrement, écris
  `"texte": 3` dans une étape pour reprendre la 3ᵉ phrase du casting, ou ta propre phrase.
- **Les secondaires** : titre, donneur et résumé viennent du casting. Une à trois étapes. Varie : une enquête, un choix, un goût, une course ; pas trois
  fois « rapporte-moi des peaux ».
- **La quête qui apprend à jouer** : `"premiersPas": true`. Elle se range dans « Premiers pas », ne s'abandonne pas, et la boussole la montre dès le départ. Une
  seule dans tout le jeu, à l'Astrelier.
- `tot` : une phrase du donneur quand il est trop tôt, si « C'est encore un peu tôt pour toi… » ne va pas dans sa bouche. Ce qui manque (le niveau, ou le chapitre
  d'avant) s'ajoute tout seul entre parenthèses.
- Autres champs : `resume` (deux phrases ; sinon celui du casting), `niveau`, `apres` (condition pour qu'elle se propose ; avant, le donneur n'en parle pas), `titre` et `donneur` (quête de ton cru).
- `gagne` : facultatif. `{ "objets": ["sand-wich x3"], "choix": ["cheche-midi", "palmier-d-or"], "titre": "Nez creux" }` ; `xp` et `ble` se comptent en monstres
  vaincus. Sans rien : le chapitre donne une pièce de panoplie au choix, une secondaire de quoi manger.

| `faire` | |
|---|---|
| `parler pnj` | |
| `rapporter objet x3 a pnj` | l'objet vient d'un monstre (`nouveaux`, genre `quete`), d'une récolte, d'une fabrication, ou d'une réponse `{donner …}` |
| `tuer monstre x4`, `famille insecte x5`, `groupes x3` | une bête demandée est toujours au rendez-vous, sur les cartes où elle vit |
| `donjon`, `boss` | aller au bout du donjon ; battre le boss |
| `visiter carte`, `voyager barque` | nom court de la carte |
| `recolter dattier-du-jour x3`, `fabriquer sand-wich`, `equiper chapeau-d-eau` | |
| `niveau 36`, `commande fait-main` | |
| `vendre x2`, `acheter x2`, `livrer` | à un marchand ou au Comptoir ; `livrer` : la Commande du jour |
| `concours` | un match du Concours des Halles, gagné ou perdu |
| `prime` | une Mise à prix réglée ; il faut que quelqu'un ouvre le panneau (`{ouvrir primes}`) |
| `chasse` | une chasse aux Tresses d'or menée au bout ; il faut que quelqu'un ouvre le panneau (`{ouvrir chasse}`) |

Plusieurs objectifs dans une étape : `"faire": ["tuer sucricate x2", "visiter dune-part"]`. **Une seule rencontre par étape.** Ne commence pas une quête par
`parler` à celui qui vient de la donner : le joueur vient de lui parler.

Le joueur virtuel mène toute l'histoire du niveau 1 à la fin, avec les vraies règles, et dit ce qui coince : `npm run parcours` (dix secondes, `-- --detail` pour tout lire).

## 7 bis. Les secrets

Deux par pays (`secrets` du casting : l'idée est là). Un **signe** se voit sur une carte, sans flèche ni nom ; une lueur le trahit quand on passe tout près. On le touche, on lit
l'**indice**, on trouve le **geste**. Un secret trouvé l'est pour toujours ; le carnet (Succès › Secrets) garde les indices des cartes visitées.

```jsonc
{ "nom": "La treizième mouillette",      // montré une fois trouvé
  "carte": "mouillettes-levees",         // nom court ; jamais une salle de donjon
  "signe": "tombe",                      // un décor du pays (nom court) ou commun (§ 11), une créature du pays, ou « icone lettre #F4EAD2 #A8332A »
  "pres": "mouillette-levee",            // facultatif : posé près de ce décor
  "visible": "heure 18-21",              // facultatif : hors de là, le signe n'existe pas
  "quand": "heure 0-4",                  // facultatif : il se voit toujours, mais le geste ne marche que là
  "geste": "toucher x3",
  "indice": "…",                         // 230 signes : ce qu'on voit, et de quoi deviner le geste sans le dire
  "encore": "…",                         // 120 signes : dit quand on est sur la bonne voie (ou, pour « répondre », quand on se trompe)
  "trouve": "…",                         // 300 signes : le moment où ça cède
  "gagne": { "objets": ["jaune-au-galop x3"], "titre": "Règne sur la tartine" } }   // titre : rare, et bon pour tout le monde ; "ble" et "xp" sont calculés, sauf si tu les donnes
```

| Geste | Ce que fait le joueur |
|---|---|
| `toucher x3` | toucher le signe trois fois (creuser, tirer, frapper, descendre marche à marche) ; au plus 12 |
| `attendre 60` | rester à côté sans bouger, en secondes ; au plus 90 |
| `tourner x3` | marcher autour, trois tours dans le même sens ; au plus 7 |
| `apporter ressource`, `apporter sesame x2` | donner une ressource de son choix, ou celle-là |
| `revenir x4` | entrer sur la carte quatre fois de suite par le même côté |
| `repondre` | avec `"questions": [["Question ?", "la bonne", "une autre", "une autre"]]`, une à trois |

L'indice doit suffire à un joueur attentif. Le signe garde sa place : elle est choisie toute seule, bien en vue, loin des habitants et des sorties. Un secret doit pouvoir se
trouver encore une fois l'histoire finie. Une condition s'écrit comme partout ailleurs (§ 6).

**Les recettes de famille** (`donnees/communs/famille.json`) sont les sorts communs à tous les métiers : `{ id, donjon, trouve, sort }`. Un donjon n'en garde qu'une ; `trouve` raconte où
elle était cachée ; `sort` est un sort ordinaire sans `classe`, à l'emplacement 17 à 20, dont le niveau va du premier niveau du pays à celui du donjon. `"suitLaMain": true` le fait frapper
dans l'élément le plus fort de l'artisan. Une page a toujours sa base et sa déclinaison. Le validateur (`outils/validation/famille.ts`) vérifie tout cela.

**Les curiosités** (`donnees/communs/curiosites.json`) ne s'écrivent pas pays par pays : `src/monde/curiosites.ts` les sème partout, toujours au même endroit.
Les noms des décors du casting se lisent aussi dans le jeu (appui long) et servent d'indices aux chasses : un vrai nom, avec sa majuscule, pas une description.

## 7 ter. Les métiers

Chaque classe a son maître à Grand-Étal. Il donne cinq quêtes, deux panoplies et un outil, **réservés à sa classe**. Un métier s'écrit dans un seul fichier,
`docs/classes/<classe>.json`, et se monte avec Grand-Étal. **Modèle complet, à lire avant de commencer : `docs/classes/levainqueur.json`.**

```
npm run classe -- merlanceur --sorts     # les sorts de la classe, et ce que pèse chaque changement qu'une pièce peut leur apporter
npm run classe -- merlanceur             # monte ta fiche en mémoire, la contrôle, joue ses cinq quêtes. N'écrit rien : à lancer autant qu'on veut
npm run classe -- merlanceur --lire      # affiche en plus ses pièces, ses quêtes et ses dialogues, à relire à voix haute
npm run monter -- grand-etal             # écrit le résultat dans le jeu, quand tout est vert
```

| Quête | Niveau | Ce qui s'y passe | Ce qu'elle donne |
|---|---|---|---|
| 1 | 12 | la leçon : le geste de la classe, en trois phrases ; une petite course à Grand-Étal | une médaille ou une bague de niveau 12 (`nouveaux`) |
| 2 | 50 | un voyage dans deux ou trois pays déjà libérés | la panoplie de niveau 50 (toute seule) |
| 3 | 100 | un voyage, puis **le duel** contre le maître | l'outil (tout seul) |
| 4 | 150 | un voyage plus long, chez des gens qu'on a déjà croisés | la panoplie de niveau 150 (toute seule) |
| 5 | 200 | la recette du chef-d'œuvre, puis le grand duel : le maître le joue contre toi | **le chef-d'œuvre** (tout seul) et un titre |

**Une seule histoire en cinq fois.** Le maître a un petit secret, qu'on devine à la première quête, qu'on comprend à la quatrième, et qui se dénoue à la cinquième,
drôle et tendre. Entre deux quêtes, il se passe des mois : il a changé un peu, et `ensuite` le montre.

```json
{ "classe": "merlanceur", "maitre": "lou-demer",
  "accueil": "Ce qu'il dit à quelqu'un de sa classe qui n'a encore rien fait pour lui.",
  "revanche": "Ce que répond le joueur pour rejouer le duel, une fois gagné.",
  "quetes": [ { "titre": "…", "resume": "…", "offre": ["…"], "encours": "…", "etapes": […], "rendue": ["…"], "ensuite": "…", "gagne": { "objets": ["…"] } }, … ],
  "panoplies": {
    "50": { "nom": "Panoplie du Petit Matin", "couleurs": ["#33426B", "#F0A65A"], "profil": "levure3 victuailles2", "texte": "Une phrase.",
      "pieces": { "toque": "Bonnet de nuit blanche | bonnet etoiles grelot, change fournee force+10 | Il connaît toutes les heures.", "tablier": "…", "ceinture": "…", "sabots": "…" } },
    "150": { … } },
  "outil": { "nom": "La Pelle du Devoir", "famille": "pelle-a-enfourner", "allure": "pelle epis ruban", "profil": "levure3 victuailles1", "texte": "…", "coup": "Nom | Phrase", "change": "fournee tour+1" },
  "nouveaux": ["medaille | Réveille-mitron | levure2 victuailles1, allure medaille grelot, change fournee rayon+1 | Sonne à deux heures.", "quete | Oreiller tiède | plume | …"] }
```

- **Tout s'écrit comme dans une zone** (§ 6 et 7) : `offre`, `encours`, `tot`, `etapes`, `dit`, `attend`, `rendue`, les actions, les conditions. En plus : `ensuite`, ce que dit le
  maître quand cette quête-là est la dernière faite. Le niveau, les préalables, l'XP (un niveau entier), le Blé, les panoplies et l'outil sont calculés : ne les écris pas.
- **`"faire": "geste x4"`** : faire quatre fois le geste de la classe en combat (`mecanique.geste` dans `donnees/communs/classes.json`). Trois à cinq au niveau 12, huit au plus ensuite.
- **`"faire": "duel"`** : battre le maître, seul à seul. Toujours seul dans son étape. Dans `dit`, à la fin, **la première réponse engage le combat, la deuxième le remet à plus
  tard**. Si c'est la dernière étape, « Retourne voir … » s'ajoute, et `rendue` s'y dit. Perdre ne coûte rien. Le texte de l'étape donne un conseil contre ses sorts à lui.
- **Les étapes disent où l'on va** : le pays et le lieu, avec leur nom. On n'envoie que dans un pays déjà fini au niveau de la quête. Pour rapporter quelque chose, prends une
  ressource de monstre, jamais une récolte (il faudrait le métier) ni la ressource d'un boss.
- **Le maître parle à des gens de toutes les zones.** Va lire leur fiche avant de les faire parler : chacun garde son trait, et ce qu'on apprend de lui doit rester vrai partout.
- **Le joueur est de n'importe quel genre** : jamais « prêt », « apprenti », « le meilleur » pour lui parler. Le titre aussi : « Bonne pâte », pas « Grand Levainqueur ».
- **Les pièces.** Quatre par panoplie, une ligne chacune : `"Nom | allure | Une phrase."`. Le profil s'appuie sur `levure` (les dégâts des cinq éléments), jamais sur un seul élément :
  la classe les joue tous. La panoplie complète donne +1 CM ; `"plus"` et `"bonus"` le changent.
- **`change <sort> …`** après l'allure : la pièce améliore un sort de base de la classe, et sa déclinaison avec lui. `cm-1`, `rayon+1`, `relance-1`, `tour+1` (un lancer de plus par
  tour), `force+15` (15 % de dégâts, de soins ou de bouclier), `sans-vue`. Deux pièces sur quatre au niveau 50, deux à quatre au niveau 150, toujours sur l'outil et sur la
  première médaille. Sur un sort qui revient déjà à chaque tour, `relance-1` devient un lancer de plus par tour. Le changement est payé par les autres valeurs de la pièce : trop lourd, il est refusé. `--sorts` donne les poids. **Choisis des changements qui se sentent**
  (une Fournée qu'on pose plus loin, un bond qui revient plus vite) et qui servent le geste de la classe.
- Noms de quêtes, de pièces, de panoplies et titres : **jamais deux fois dans tout le jeu**. Cherche avant : `grep -ri "ton nom" donnees docs/classes`.

**Les tenues de métier** (moissonneur, cuisinier…, à ne pas confondre avec les panoplies de classe) s'écrivent dans `docs/tenues-de-metier.json` : quatre pièces, chacune
`{ nom, forme, motif?, ornement?, texte }`, un profil et des ingrédients. `npx tsx outils/monter-tenues.ts` écrit `donnees/communs/tenues/`.

**L'élevage** s'écrit dans `docs/elevage.json` : les friandises (`nom`, `niveau`, `jusqua` : le niveau de la plus grande bête qui en veut, `icone`, `ingredients`, `texte`)
et les bêtes (`nom`, `genre` mascotte ou monture, `niveau`, `profil` de caractéristiques, `ingredients`, `texte`). `npx tsx outils/monter-elevage.ts` calcule les prix, les
quantités, les valeurs et l'XP. Une bête nouvelle demande un dessin (`outils/art/betes.py` repeint une créature du jeu), une taille dans `src/rendu/montures.ts`, puis
`python3 outils/art/plan_atlas.py` et `python3 outils/art/atlas.py elevage elevage-montures portraits-2`.

**La chasse aux Tresses d'or** s'écrit dans `docs/chasse.json` : la monnaie, l'étal d'Ella Trouvé, ses trois panoplies (`niveau`, `profil`, et pour chaque pièce son nom, sa forme, ses
couleurs, son texte et son prix en Tresses), ses deux bêtes et la Malle-Honnête. `npx tsx outils/monter-chasse.ts` écrit `donnees/communs/chasse/`. Les règles sont dans la BIBLE (§8), les
nombres dans `CHASSE` (`src/systeme/constantes.ts`) et `PISTE` (`src/monde/chasse.ts`). Les indices ne s'écrivent pas : tout décor nommé d'un pays peut en être un, pourvu qu'il soit
assez grand (0,85 case), rare sur sa carte (quatre au plus) et qu'on puisse aller le toucher. Un beau décor unique par carte fait donc aussi une meilleure chasse.

Une boutique peut se faire payer autrement qu'en Blé : `"monnaie": "<objet>"` dans `donnees/communs/boutiques.json` ou dans un fichier `boutiques.json` d'un sous-dossier de `communs`. Ses prix
sont alors en nombre de cet objet, qui peut lui-même ne rien valoir en Blé. Un habitant ouvre une boutique partagée avec `"vend": ["boutique <id>"]`.

## 8. Les zones à part

- **Pas de place sur la grande carte** (`astrelier`, `patacombes`, `grand-fournil`) : relie les cartes. `"liens": ["penderie E moule"]` : on sort de `penderie` par l'est (N, E, S,
  O) et on arrive à `moule` ; le retour est compris. `"passages": ["penderie passe-plat moule : Je me glisse dans le passe-plat."]` pour un moyen de voyage (§ 11), avec, si besoin,
  `{prix 20; sens-unique; si niveau 5}`. Une carte d'une autre zone s'écrit en entier : `grand-etal.descente escalier sous-chef-lieu : On descend ?`. Chaque carte doit être atteinte.
  Les autres zones peuvent aussi avoir des `passages` (pont, toboggan, barque) : les bords des cartes, eux, sont automatiques.
- **`grand-etal`** : ni monstres (les six « habitants » du casting sont des figurants : prends-les comme `dessin` de PNJ), ni donjon. Le boss est là : une réponse le lance,
  `{combat moineau-prix}`, et le chapitre finit par `boss`. Deux marchands : le deuxième a son `vend` ; `["boutique le-panier-de-base"]` (ou `l-armoire-de-l-apprenti`, `a-la-bonne-epice`)
  lui donne une boutique commune.
- **`grand-fournil`** : deux boss et deux donjons. `donjon` devient `{ "salle-des-cadences": { … }, "nid-d-orage": { … } }` ; la panoplie du
  dernier boss est `panoplieBossFinal`. Le chapitre passe par `donjon <premier>` puis `donjon <second>`.
- **`mer-de-creme`**, un pays en paix : son casting porte `"paisible": true` ; il n'a ni `niveaux`, ni monstres, ni donjon, ni chapitre, ni panoplie, et sa fiche n'a pas de `liberee`. Son style
  `mer` rend toute l'eau navigable. Ce qui dérive se règle dans la fiche : `"decors": { "vanille-flottee": { "pres": "eau" } }` ; un rocher peint les pieds dans l'eau a son dessin pour
  la terre ferme, `<id>--sec`. Un pays voisin où l'on arrive par la mer déclare sa sortie forcée (`liens`), et ses eaux deviennent navigables sur cette carte-là.
- **Un boss secret** se décrit dans `docs/casting/_hors-zone.json` avec `"pays": "<zone>"` et son `niveau`, et sa fiche dans `docs/boss/<id>.json`. Le montage le range
  en dernier dans le `boss.json` du pays, avec ses invités, sans panoplie ni donjon ; ses succès sont cachés, et le pays se libère sans lui. On l'appelle depuis
  une réponse, `{combat <id>}`, et une quête l'attend avec `boss <id>`.
- **Chapitres à Fève** (`causses-croutes` Flambée, `monts-d-or` Eaudace, `purenees` Terroir, `bayou-baisse` Soufflé, `patacombes` Éclair, et la Couronne en battant l'Élé-Clair) : la Fève
  légendaire est créée et donnée toute seule. Fais-la annoncer dans `rendue` : c'est un grand moment.

## 9. Forcer une valeur

| Où | Champs |
|---|---|
| un monstre | `faible`, `victuailles`, `degats`, `cm`, `pas`, `ouverture`, `rideau`, `fauxFuyant`, `rayon`, `commis`, `conservation {"F": 20, "E": -20}`, `xp`, `ble`, `role`, `comportement`, `element`, `famille`, `taille`, `butin ["objet 20% x1-2"]` |
| une pièce, un objet | la forme longue `{ "allure": …, "texte": …, "profil": …, "niveau": …, "prix": …, "plus": …, "couleurs": […] }` à la place de la ligne |
| le donjon | `groupes` : trois salles, chacune quatre listes de monstres (pour 1, 2, 3 et 4 artisans) |
| la zone | `liberee`, `musique`, `flancs` (matière des bords), `meteo` (fréquence de 0 à 1), `mordant` (multiplie les dégâts des bêtes du pays, 1 par défaut : se règle avec `npm run simuler -- --zone <zone> --equipement courant`), `sbires` (trois), `envahies` (cartes tenues par les Enseignes), `groupes ["a + b x2 3 brigade 2"]` (poids 3, dès 2 artisans), `niveauxCartes {"voie-lactee": "1-3"}` (niveau des groupes d'une carte ; d'ordinaire, il monte du village au donjon), `recoltes ["champ-de-seigle 2"]` (densité), `decors {"id": {"densite": 0.4}}` |

`victuailles`, `degats`, `ouverture`, `rideau`, `fauxFuyant`, `xp` et `ble` sont des **multiples** d'un monstre normal du niveau : 1 = normal.

### Régler les combats

`npm run simuler -- --zone <zone>` joue 64 combats : un artisan seul, des huit classes à tour de rôle, contre tes groupes, sur tes cartes ; puis ton donjon, salle par
salle et d'une traite. On vise **4 à 6 manches**, un quart des Victuailles perdues, presque jamais de défaite. Avant le niveau 20, c'est un peu plus court et plus doux ;
en brigade, bien plus facile, et c'est voulu.

| Il dit | Regarde | Essaie |
|---|---|---|
| « trop long » | dans la liste par groupe, le monstre qui revient en haut : s'il soigne ou protège, c'est lui | une relance plus longue sur son soin ou son bouclier ; sinon `"victuailles"` un cran plus bas |
| « trop dur » | le même monstre : ses coups, ou un contrôle qui revient trop souvent (`etourdi`, `retire cm`) | une relance plus longue sur le contrôle ; sinon `"degats"` un cran plus bas |
| « trop facile », « trop court » | ceux qui passent leur tour à se préparer | un coup ordinaire à 3 CM au lieu de 4, un soutien qui frappe aussi ; sinon `"degats"` un cran plus haut |

`npm run monter -- <zone> --lire=monstres` montre les multiples calculés (`victuailles 0.65, degats 1.1`) : un cran, c'est 0,1. Ne change qu'un monstre à la fois, et rejoue.
Autres réglages : `--brigade 1-4`, `--classe merlanceur`, `--carte <carte>`, `--donjon`, `--boss`, `--groupe "scarabeignet x2 + sucricate"`, `--equipement vrai` (avec les objets
déjà écrits : plus dur tant qu'il manque des zones avant la tienne), `--combats 200` (plus sûr, plus lent). Une classe qui peine partout n'est pas ta faute ; un boss non plus :
il a son équipe.

## 10. Le ton, les longueurs, les pièges

- **Tout est jeu de mots sur la nourriture, le marché, les métiers de bouche**, et ça se comprend à l'oreille, du premier coup. Une blague qu'il faut expliquer
  saute. Une phrase sans blague doit au moins servir. Jamais méchant ; on tutoie ; les ennemis ne meurent pas, ils sont vaincus.
- Des phrases courtes, un français simple. Le joueur lit debout, dans le bus. Alterne : trois vannes à la suite s'annulent, une chute après deux phrases
  sérieuses fait rire.
- La didascalie, entre parenthèses, est une blague à part entière : « (Il s'endort debout, très professionnellement.) »
- Les étapes du chapitre **racontent** : ce que l'Enseigne a fait au pays, à qui ça manque, comment on y remédie. Le boss vaincu, le pays change (`libere`, `liberee`).
- **Interdit** : une vraie marque, une personne réelle, un nom venu d'un autre jeu. Le validateur connaît la liste (`docs/recherche-dofus.md`, annexe). Parmi les mots
  courants à éviter : *fuite, puissance, sagesse, initiative, prospection, grade, challenge, scotch, caddie*.

| Texte | Signes au plus | | Texte | Signes au plus |
|---|---|---|---|---|
| nom d'objet, de monstre | 36 | | réplique d'un PNJ | 280, vise 160 |
| nom de sort | 32 | | réponse du joueur | 60 |
| texte d'objet | 160, vise 80 | | texte d'étape | 210 |
| texte de monstre | 240, vise 130 | | résumé de quête | 280 |
| texte de sort | 150, vise 90 | | texte d'une salle de donjon | 200 |
| réplique de combat | 70 | | arrivée / libérée | 260 / 320 |

**Fautes fréquentes**

| Ça ne va pas | Pourquoi |
|---|---|
| `"degats+pousse 2"` | il faut des espaces autour du `+` |
| `"soi, 2 cm : …"` | les CM d'abord : `"2 cm, soi : …"` |
| `pose nappe : degats 0.3 + bond` | le `bond` est dans la nappe : mets-le avant la pose |
| `bouclier 2` pour deux tours | `2` est la puissance : écris `bouclier 2t` |
| un bouclier « pour lui-même » sans `soi` | il peut le donner à un ami : ajoute `soi` |
| `derobe 1t` sur soi | c'est fini avant que le joueur n'agisse : `2t` |
| « perd 2 de Rayon » pour `aveugle 2` | non : il ne vise plus à plus de 2 cases. Le texte dit ce qui se passe |
| un objet de quête que personne ne demande | écris `rapporter <id> …` dans une étape |
| `quete chapitre encours e1` pour « dès l'étape 1 » | c'est *pendant* l'étape 1 seulement |
| deux quêtes d'un même donneur qui s'ouvrent ensemble | permis, mais ajoute `apres` si l'une suit l'autre |

## 11. Les listes

- **Styles de carte** : champs, ville, cote, desert, plateau, landes, foret, lac, montagne, canyon, savane, marais, neige, route, archipel, abysses, mangrove, steppe, baie, caves,
  catacombes, falaises, friches, beton, fournil, ile, mer.
- **Traits de carte** (casting, `cartes[].traits`) : riviere-NS, riviere-EO, chemin-NS, chemin-EO, croisement, place, clairiere, bosquet, champs, ruines, rochers, falaise-N, falaise-S,
  lac, pont, colline, gouffre, mur, etals, cour, grotte, sommet, plage, quai, jardin, cimetiere ; et, en mer : large (tout est eau), recifs, detroit, tourbillon, calme.
- **Formes** — toque : toque, calot, beret, casquette, bonnet, chapeau, couronne, foulard, casque, serre-tete, capuche. Tablier : tablier, blouse, tunique, gilet, veste, cape,
  salopette, plastron. Ceinture : cordon, ceinture, sacoche, chaine. Sabots : sabots, bottes, chaussons, souliers, espadrilles. Médaille : medaille, collier, broche. Bague : bague, anneau.
- **Motifs** : uni, rayures, carreaux, pois, losanges, vichy, etoiles, epis, ecailles, broderie. **Ornements** : plume, epingle, ruban, bouton, epi, fleur, medaillon, grelot.
- **Familles d'outils** : rouleau, couteau, hachoir, louche, fouet, spatule, harpon, canne-a-peche, feuille-de-boucher, rape, poele, pelle-a-enfourner, serpette, pilon, ciseau.
- **Rôles** : melee, tireur, tank, soutien, soigneur, controleur, invocateur, embusque. **Comportements** : colle, tire, soutien, soigne, embusque, invoque, fuit, immobile.
- **Classes** (dessins de PNJ, `h` ou `f`) : voir `donnees/communs/classes.json`.
- **Moyens de voyage** : pont, passe-plat, monte-plats, toboggan, grande-pelle, barque, cloche, escalier, tapis-roulant, chariot, porte (le four-banal du village est automatique).
- **Panneaux** (`ouvrir`) : etabli, comptoir, garde-manger, metiers, bestiaire, carte, concours, service.
- **Commandes** (défis, objectifs) : sans-contact, fait-minute, a-la-chaine, fait-main, sans-sel, plan-de-travail, une-seule-cuisson, service-en-salle.
- **Métiers** : moissonneur, cueilleur, pecheur, saunier, bucheron, cuisinier, outilleur, couturier, sabotier, orfevre, eleveur.
- **Icônes de sorts** (`icone …`, d'ordinaire devinée) : griffes, morsure, charge, jet, crachat, cri, venin, racines, carapace, soin, renfort, regard, queue, etincelle, bond, gel.
