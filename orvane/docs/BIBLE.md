# La bible d'Orvane — le jeu complet

Ce document décrit le jeu entier. Il fait foi pour le contenu et les systèmes. Pour les règles de combat déjà décidées,
`moteur/CONTRAT.md` (dans `ancien/moteur/` puis `src/combat/CONTRAT.md`) fait foi. Pour les formats de données et l'organisation
du code, voir `ARCHITECTURE.md`.

## 0. Principes

1. **Un Dofus-like complet, jouable seul, hors ligne** : créer son artisan, explorer un grand monde découpé en cartes,
   engager des groupes de monstres visibles, combattre au tour par tour sur la carte, gagner XP, Blé et butin, s'équiper de
   panoplies, récolter et fabriquer, faire des quêtes, vider les donjons, vaincre un boss par zone, voyager par des points
   de voyage, monter jusqu'au niveau 200, puis l'aventure de fin de jeu. On reprend la façon de jouer du genre, jamais le
   contenu d'un jeu existant : aucun nom, personnage, monstre, carte, dessin, texte ni musique de Dofus. Mots interdits :
   voir `docs/recherche-dofus.md`, annexe « Les mots de Dofus à ne pas utiliser », et la section « interdit » de l'ancien plan.
2. **L'univers de La Place des Artisans** : huit métiers de bouche, l'amour du travail bien fait, le marché, les étals, l'ardoise,
   la craie, le papier kraft, la ficelle, la toque et le tablier. Le jeu raconte la défense des artisans face aux
   **Grandes Enseignes**, des monstres nés le jour où quelqu'un a cassé les prix.
3. **Les boss sont des jeux de mots sur la grande distribution.** Jamais le vrai nom écrit, jamais de logo, de lettre ni de
   couleur de l'enseigne. Le jeu de mots suffit.
4. **Tout est jeu de mots** : lieux, monstres, sorts, objets, panoplies, quêtes, succès. Drôle, jamais méchant, jamais une
   personne réelle.
5. **Français simple, phrases courtes.** Typographie française (espaces insécables avant : ; ! ? et dans « »).
6. **Riche à l'œil.** Le reproche fait au prototype : « un sacré manque de texture, il donne une impression d'être fade ».
   Chaque surface a une matière, chaque scène une lumière, chaque créature une animation (partie 13).
7. **Pensé pour le téléphone** (portrait d'abord, paysage aussi), jouable à la souris et au clavier.

## 1. Le joueur, ses artisans, la brigade

- **Le compte** (local) possède jusqu'à **5 artisans**, un **garde-manger** (la banque) partagé, les succès, le bestiaire, les cartes
  découvertes, les fours allumés et les zones libérées.
- **Un artisan** a : classe, homme ou femme, peau, cheveux, yeux, couleurs de tenue, nom, niveau 1 à 200, XP, points de
  caractéristique, sorts équipés (sort ou déclinaison par emplacement) et ordre de la barre, équipement, sac, Blé, métiers,
  quêtes, position, Victuailles actuelles, titre.
- **La brigade** : jusqu'à **4 artisans du compte** combattent ensemble. On déplace le meneur ; les autres suivent sur la carte.
  En combat, chaque membre joue à son tour, dirigé par le joueur, ou par l'ordinateur si on le confie à l'**aide automatique**
  (réglage par artisan). Les groupes de monstres s'adaptent à la taille de la brigade (partie 9).
- **Rythme d'expérience**, choisi à la création du compte et modifiable : Classique (×1), Rapide (×3), Découverte (×8).

## 2. Progression

- **Niveaux 1 à 200.** Objectif de durée au rythme classique : environ 2 400 combats ordinaires pour le niveau 200 (un artisan seul
  contre deux monstres de son niveau). Les quêtes en remplacent les deux tiers : un peu moins du tiers de l'XP vient des principales, un gros
  tiers des secondaires, 3 % de celles de la classe. Leur part grandit avec les niveaux, qui s'allongent : la moitié de l'XP d'un pays jusqu'au
  niveau 90, les trois quarts au Grand Fournil (`partDeQuete`, `outils/validation/quetes.ts`). Un artisan seul qui fait toutes les quêtes n'a
  aucun combat libre à chercher avant le niveau 90, puis de 12 à 41 par pays (`npx tsx outils/parcours.ts`). Combats-équivalents pour passer du niveau n au suivant : T(n) = 1 + 0,006 × n^1,6.
  XP à gagner au niveau n = T(n) × XP d'un combat de référence de ce niveau (partie 9). La table est générée par
  `outils/courbes.ts` et figée dans `donnees/communs/courbes.json`.
- **5 points de caractéristique par niveau**, placés librement (affinités F, E, T, S, C, Victuailles) ; paliers de coût et effets
  secondaires du contrat ; « Répartir pour moi » (un ou deux éléments, ceux qui donnent le tour le plus fort avec les sorts et l'équipement du
  moment, et de quoi tenir debout en Victuailles) ; on peut tout reprendre gratuitement, hors combat, dans le panneau Artisan.
- **Sorts** : 16 emplacements par classe, un sort de base et sa déclinaison, niveaux du contrat §9. Le chef-d'œuvre au niveau 200.
- **Recettes de famille** : huit sorts communs à tous les métiers, sur quatre pages de deux (emplacements 17 à 20). Chacun est gardé par le boss d'un donjon : à la première
  victoire, tout le compte le connaît, artisans à venir compris, et chacun le lit à partir du premier niveau du pays. Les deux recettes d'une page sont indépendantes ; une seule des
  deux sert à la fois. Elles rendent service sans remplacer un métier : un coup dans l'élément le plus fort du moment, une poussée, un appel, un nettoyage, une course, deux Commis.
  Aucune ne soigne. Les « pour moi » n'en tiennent pas compte. Un adversaire simulé (concours, duel) n'en a pas.
- **+1 CM au niveau 100** ; les autres CM, Pas et Rayon viennent de l'équipement (plafonds du moteur : 12 CM, 6 Pas, +6 Rayon,
  6 Commis…). Les bonus passagers d'un combat peuvent les dépasser.

## 3. Équipement

### 3.1 Emplacements
| Emplacement | Ce qu'on porte | Se voit sur l'artisan |
|---|---|---|
| Toque | toques, coiffes, calots, chapeaux | oui, tête |
| Tablier | tabliers, blouses, capes de ficelle | oui, corps / dos |
| Médaille | médailles de concours, colliers de grains | cou |
| Bague (2) | alliances de fer-blanc, anneaux à gâteau | non |
| Ceinture | cordons, ceintures à couteaux | taille |
| Sabots | sabots, bottes de marché, chaussons de fournil | pieds |
| Outil | rouleaux, couteaux, hachoirs, louches, cannes à pêche, fouets, spatules… | oui, main |
| Mascotte | petits animaux du marché (chaton-gâteau, poussin-sablé…) | trotte aux pieds de l'artisan sur la carte, saute de joie quand on la touche, grandit quand on la nourrit (§6.4) ; n'entre pas en combat |
| Monture | dès le niveau 60 (cerf-ise, taco-tacot, escargot de Bourgogne…), et l'âne-anis de l'Éleveur dès le niveau 40, plus lent | chevauchée hors combat (selles et tailles : `src/rendu/montures.ts`) ; la brigade va à l'allure de qui mène, ×1,6 (âne-anis ×1,4) |
| Fève (6) | les fèves légendaires (partie 10) | éclat dans la médaille |

### 3.2 Poids des caractéristiques (le « budget » d'un objet)
| Caractéristique | Poids d'un point |
|---|---|
| 1 affinité (F, E, T, S, C) | 1 |
| 1 Victuaille | 0,2 |
| 1 % de Levure (tous les dégâts) | 2 |
| 1 % de coup de maître | 8 |
| 1 Ouverture | 0,2 |
| 1 Rideau ou Faux-fuyant | 3 |
| 1 % de Conservation dans un élément | 3 |
| 1 de Remontant (soins) | 2 |
| 1 % de Savoir-faire (XP) ou de Ristourne (butin) | 1,5 |
| +1 Rayon | 40 |
| +1 Pas | 80 |
| +1 CM | 90 |
| +1 Commis | 30 |

- **Budget moyen d'un objet de niveau L** : B(L) = 6 + 0,9 × L. Multiplicateur : commun ×0,9, soigné ×1, d'artisan ×1,1, de boss ×1,2,
  de métier ×1,2, fève ×2. Les médailles et bagues n'ont pas d'emplacement visible mais le même budget. Mascotte ×0,7, monture ×0,5 (plus la vitesse).
- **+1 CM, +1 Pas, +1 Rayon, +1 Commis** seulement dès le niveau 40 (CM : outils, tabliers, médailles ; Pas : sabots, ceintures ;
  Rayon : toques, outils). Au plus un de chaque par objet. Les Fèves légendaires en portent aussi.
- **Jets** : chaque objet a une fourchette par caractéristique ; le jet exact est tiré quand on l'obtient (min ≈ 75 % de la valeur
  nominale, max ≈ 115 %). L'interface montre la qualité du jet (en %).
- **Conditions** : le niveau de l'objet ; et la classe, pour les panoplies de classe et les outils de maître.
- **Toute pièce nourrit** : au moins un tiers de son budget va aux Victuailles (sauf mascottes et montures), l'accent de l'emplacement en prend 15 %, le
  reste suit le profil écrit par l'auteur. Sans cette part, un élément servi par peu de pays laisse un artisan très fragile.
- **Les trois « pour moi »** : points (« Répartir pour moi »), sorts (« Choisir pour moi ») et équipement (« Équiper le meilleur ») visent ensemble la
  même chose : ce qu'on frappe en un tour × ce qu'on peut encaisser. Aucun ne compte les sorts d'un élément, tous comptent leurs dégâts
  (`src/systeme/conseil.ts`, `points.ts`, `equipement.ts`). Mesuré boss par boss avec `outils/simuler.ts --boss --equipement vrai`.
- **Les cinq éléments se valent** : à équipement égal, un artisan seul perd à peu près autant de Victuailles contre un boss dans chacun des cinq
  éléments. Chaque élément a ses boss, ceux qui le craignent : Flambée 9, Éclair 8, Eaudace 5, Soufflé 4, Terroir 3. Dans la fiche d'un boss,
  `faible` est l'intention et `conservation` ce qui compte en combat : changer les deux ensemble.
- **Les pièces de métier** (panoplies de classe, outil, première médaille) se gagnent dans les quêtes de classe et ne se vendent pas. Elles changent un sort de la
  classe et sa déclinaison : un CM de moins, plus de Rayon, une relance plus courte, un lancer de plus par tour, plus de force, plus besoin de voir la cible. Ce
  changement se paie sur les autres valeurs de la pièce (`poidsDuChangement` dans `outils/lib/budget.ts`), aux trois quarts de son budget au plus. Deux pièces qui
  changent le même sort s'ajoutent.
- **Le portemanteau** : quatre patères par artisan, dans le Sac. Chacune garde une tenue entière (pièces, points et sorts) ; un toucher l'enfile. Une pièce gardée
  n'est jamais vendue sans qu'on le demande.
- **Panoplies** : 2 pièces donnent un premier bonus, puis chaque pièce un de plus ; la panoplie complète vaut environ 25 % du budget
  de ses pièces. Une panoplie par zone (6 pièces), une panoplie de boss par donjon (3 pièces et un outil), une panoplie par
  classe (niveaux 50 et 150), une tenue par métier de récolte ou d'artisanat (§6.3). Noms en jeux de mots (panoplie du Grumeau, du Pré-Salé, du Faubourguignon…).

### 3.3 Les outils et le Coup d'outil
Un outil a une attaque (le « Coup d'outil », première case de la barre) : CM (3 à 5), Rayon, forme, lignes de dégâts par élément,
taux de coup de maître, 1 fois par tour (2 pour un seul couteau). Familles d'outils : rouleau, couteau, hachoir, louche, fouet, spatule, harpon, canne à pêche,
feuille de boucher, râpe, poêle, pelle à enfourner, serpette. Un outil peut être réservé à une classe : celui du maître (niveau 100) frappe dans l'élément le plus
fort de l'artisan, quel qu'il soit. Sans outil : « Mains nues »
(3 CM, contact, Terroir faible).

### 3.4 Fabriquer et améliorer
- Les **recettes** (partie 6) fabriquent presque tout l'équipement ; le butin donne surtout des ressources et les pièces de boss.
- **L'Assaisonnement** (dès le niveau 30, à l'atelier) : une épice ajoute quelques points d'une caractéristique à un objet, avec une
  chance de réussite qui baisse quand l'objet dépasse son budget ; un échec grave fait perdre un point. (Équivalent du genre,
  règles propres : 3 niveaux d'épice, budget maximal +15 %.)

## 4. Le monde

### 4.1 Deux mondes
- **L'Astrelier** (niveaux 1 à 12) : l'atelier céleste, neuf cartes et leurs moyens de voyage (d'après les îles de `ancien/proto/iles.js`).
  On y crée son artisan (l'Établi, la Pesée) ; on y suit « Premier service » ;
  on en sort par la Grande Pelle au niveau 12.
- **Orvane**, le grand monde : Grand-Étal au centre, les pays autour, une mer que l'on traverse, et les profondeurs (28 zones en tout, avec l'Astrelier).

### 4.2 Les coordonnées
Le monde est une grille de cartes, comme un plan de ville. Grand-Étal est au centre, en (0, 0). Chaque zone est un **bloc de 3 × 3
cartes** ; les coordonnées vont de -7 à 7 en x (est positif) et en y (sud positif). La carte (x, y) appartient au bloc
(arrondi(x / 3), arrondi(y / 3)). Les coordonnées s'affichent à l'écran : « Prés-Salés (−3, 0) ».

### 4.3 La carte des zones (blocs)
| Bloc (bx, by) | Zone | Niveaux | Boss |
|---|---|---|---|
| (0, 0) | Grand-Étal (ville neutre, le Moineau-Prix en événement) | — | Le Moineau-Prix |
| (−1, 0) | Les Prés-Salés | 13–19 | Le Vivaloup |
| (0, 1) | Les Faubourguignons | 20–26 | Le Frankenprix |
| (−1, −1) | La Pointe-de-Brie | 27–33 | Le Huit-à-Huître |
| (−1, 1) | Les Sablés-d'Olonne | 34–40 | Le Sparadrap |
| (1, 1) | Les Causses-Croûtes | 41–47 | Le Lézard-Prix |
| (0, −1) | Les Hauts-de-Cuisse | 48–54 | La Foire-Grenouille |
| (1, 0) | La Forêt-Noire | 55–61 | Le Nozfératu |
| (1, −1) | Le Lac-Tose | 62–68 | L'Al-Djinn |
| (2, −1) | Les Monts d'Or | 69–75 | L'Idole |
| (2, 0) | Les Gorges du Lardon | 76–82 | La Net-Taupe |
| (−1, 2) | La Grande Savarine | 83–89 | La Hyène-Bric-à-Brac |
| (0, −2) | Le Marais-Chou | 90–96 | La Grande Frayeur |
| (−2, 2) | Les Purénées | 97–104 | Le Pic-Arctique |
| (2, 1) | La Nationale Sept-Épices | 105–112 | La Halle-à-Pattes |
| (−2, −2) | Les Îles Flottantes | 113–120 | L'Hyper-Hulotte |
| (−2, 0) | Les Abyscuits (sous la mer) | 121–128 | Le Promo-Cachalot |
| (−2, 1) | Le Bayou-Baisse | 129–136 | Le Costaud-Croc |
| (2, −2) | La Steppe-Tartare | 137–144 | Le Géant Casse-Rhino |
| (−1, −2) | Le Mont-Saint-Miche | 145–152 | Le Haut-Chant |
| (0, 2) | Les Caves de Roquefort-Knox | 153–160 | Le Champ-Pignon |
| sous (0, 0) | Les Patacombes | 161–168 | Le Brochet-Doré |
| (1, −2) | La Côte de Bœuf | 169–176 | Le Mammoutarde |
| (2, 2) | Les Friches-Cassées | 177–184 | Le Contenant |
| (1, 2) | Le Massif-Centrale | 185–192 | Le Rat-Co |
| sous (1, 2) | Le Grand Fournil | 193–200 | Le Métrognome, puis L'Élé-Clair au Nid d'Orage |
| (−2, −1) | La Mer de Crème anglaise | — (en paix : on la traverse en saucière, on y pêche, §4.7) | — |

Le détail de chaque zone (paysage, jeux de mots, monstres, boss, donjon, mécanique) est dans `ancien/monde.json` : c'est la base,
à enrichir, jamais à contredire.

### 4.4 Les cartes d'une zone
Neuf cartes par zone, chacune avec un nom en jeu de mots et un rôle :
- **1 village** : le Four banal de la zone, 2 à 6 PNJ (et ceux qui passent selon l'heure ou l'histoire), un marchand, un établi (tous les artisanats), pas de monstres. C'est là
  que la zone change quand son boss est vaincu (partie 8) ;
- **1 entrée de donjon** : la porte, son gardien (qui vend ou échange la clé), un ou deux groupes de monstres ;
- **6 cartes sauvages** : 2 à 4 groupes de monstres, des ressources à récolter, parfois un PNJ, un secret (voir plus bas) ;
- **1 carte remarquable** : un paysage unique de la zone (la Pyramide de Conserves, le Visage de l'Idole, le Pont de saucisson…),
  souvent un défi, une quête ou un monstre rare.

**Deux secrets par zone** : un signe discret, posé sur une carte sans flèche ni nom, qu'une lueur trahit de tout près. On le touche, on lit un
indice, on devine le geste (toucher, attendre, tourner autour, apporter, revenir par le même côté, répondre). Trouvé une fois, trouvé pour tout
le compte ; le carnet (Succès › Secrets) garde les indices.

**Quarante curiosités** : des expressions gourmandes prises au pied de la lettre (le Pot aux Roses, l'Épouvan-ail, les Pieds dans le Plat…), une au
village et deux sur presque toutes les autres cartes. On les touche, elles disent leur mot ; la collection est dans Succès › Curiosités. Aucune ne se
répète sur quatre cartes en ligne droite : la chasse aux Tresses d'or (partie 10) s'en sert d'indices.

Les bords des cartes mènent aux cartes voisines (la marche, le premier moyen de voyage). Entre deux zones, un bord peut être fermé
par la nature (mer, falaise, montagne) : il faut alors un passage.

### 4.5 Les moyens de voyage
Toujours tirés du décor (déjà conçus pour l'Astrelier : marche, pont, passe-plat, monte-plats, toboggan, Four banal, Grande Pelle).
Dans le grand monde :
- **Marche** au bord des cartes ; **ponts** (pont de saucisson des Gorges, ponts de caramel des Îles Flottantes) ;
- **Fours banals** : un par pays et deux à Grand-Étal (le quai et la place), 29 en tout ; on allume celui qu'on touche, puis on voyage entre les fours allumés pour un peu
  de Blé (prix selon la distance) ;
- **Barque de crème** sur la Mer de Crème anglaise ; **cloche à plongée** vers les Abyscuits ; **escalier des Patacombes** à Grand-Étal ;
  **tapis roulants** du Massif-Centrale ; **monte-plats** des Purénées ; **toboggan** des Monts d'Or ; **passe-plats** jumeaux ;
  **chariot de la Nationale** ; **sac-à-dos volant** (la mouette) pour revenir au dernier Four depuis n'importe où (objet « Retour au four »).

**Le repère** : sur la carte du monde, « Y aller » plante un repère sur un lieu, et la brigade part aussitôt. La boussole y mène, passages et fours compris,
avant la quête suivie ; il s'enlève tout seul à l'arrivée.

**À pied**, on va dans huit directions, sans couper les coins ; au combat, on n'en a que quatre.

**La marche de carte en carte** : un toucher sur la boussole suffit pour toute la route. La brigade s'arrête en arrivant, dès qu'un objectif est rempli, qu'une
boîte s'ouvre ou qu'il faut choisir (un four, un prix), à l'entrée d'un pays jamais vu, et quand on touche le paysage. Un décor de chasse se cherche à l'œil :
là, une carte par toucher.

**L'Arrière-boutique** : une pièce à soi, dont la porte se pose n'importe où (menu « Plus »), sauf au fond d'un donjon. On en ressort à la case même qu'on avait
quittée. La clef vient de Justin Bail, au Square des Racines Carrées de Grand-Étal (quête « Ça fait un bail », niveau 16), et sert à tout le compte, même si celui qui l'a gagnée rend son tablier.
- **Dedans** : un four, qui prend tous ceux qu'on a allumés, au prix du dehors ; un établi ; le garde-manger ; un lit de salade où toute la brigade se repose.
- **Aux murs** : le portrait de chaque boss battu, dans l'ordre de l'histoire. Un clou attend ceux qu'on n'a pas encore vus, sans dire qui.
- **Par terre** : le tapis du pays choisi. Un pays libéré offre son **papier peint** : 27 en tout, à changer « Au rouleau ».
- **Autour** : les artisans restés à la maison, les bêtes que personne n'emmène, et la dernière curiosité trouvée, sous sa vitrine.
Les pièces sont une carte par pays (`chez-soi.<pays>`), bâties sur un seul plan (`src/donnees/chez-soi.ts`) ; les règles sont dans `src/systeme/chez-soi.ts`.

### 4.6 Le temps et le ciel
Une journée de jeu dure 24 minutes. L'heure change la lumière (aube, jour, soir, nuit) et l'ambiance sonore, jamais les règles de combat ;
quelques secrets et deux habitants attendent leur heure. Certaines zones ont une météo (embruns, neige de purée, brume ambrée du Bayou, feuilles,
cendres, tempête de sable, pluie de prospectus au Massif).

### 4.7 La Mer de Crème anglaise
Un pays sans Enseigne, sans monstres et sans donjon, entre la Pointe-de-Brie, les Îles Flottantes et les Abyscuits. Tout s'y passe sur l'eau :
- **la saucière** : dès qu'on quitte la terre, chaque artisan de la brigade saute dans la sienne, sa mascotte à la proue ; elle va une fois et demie
  plus vite qu'un marcheur, et l'on en descend en touchant un quai. Elle ne se possède pas : elle attend au bord. Monter ou descendre
  vaut quelques pas : on ne prend pas la mer pour couper un virage. Les montures restent à l'écurie le temps de la traversée ;
- **cinq cartes de pleine mer** (récifs-sandwichs, falaises de cake, un détroit, un grand tourbillon, une mer d'huile), un port, une plage, le cercle de scones ;
- **trois portes** : la barque du Cap de Bonne-Pitance, la cloche du Café-Allongé, et le bord sud de l'Île Luminée ;
- de la pêche pour tous les niveaux, cinq quêtes secondaires, deux secrets, le Capitaine Custard qui dépose où l'on veut pour 10 Blé.

### 4.8 Le récit d'un pays
La première fois qu'on entre dans un pays, un court texte le raconte (`texteArrivee`) ; quand on l'a libéré, un autre dit ce qui a changé
(`texteLiberee`). On les relit dans la fiche du pays, sur la carte du monde.

## 5. Monstres, groupes et combats
- Par zone : 3 monstres de `monde.json`, plus 1 à 3 autres pour varier (rôles différents), le boss, et des **sbires d'enseigne**
  (les 21 de `monde.json`, communs à toutes les zones : Tête-de-Gondole, Produit-d'Appeau, Marge-Arrière, Rupture-de-Stock,
  Datte-Limite, Lot-de-Trois, Code-Barreaux, Carte-à-Puces, Blistérique, Fil-d'Attente, Prospectoplasme, Tique-de-Caisse,
  Automate-de-Caisse, Chariot-d'Assaut, Coupon-Jarret, Premier-Prix, Sans-Contact, Promo-Flash, Prix-Barrage, Panier-Moyen-Âge,
  Bonsaï-de-Réduction). Les sbires n'apparaissent que dans les donjons et sur les cartes « envahies ».
- **Un monstre rare par zone** (nom et dessin propres, plus fort, meilleur butin, une étoile dorée au-dessus de la tête), qui
  apparaît parfois à la place d'un groupe ; et une **mascotte** ou une **monture** à obtenir quelque part.
- **Groupes** visibles sur les cartes, 1 à 6 monstres, niveau affiché ; ils se promènent, on les touche pour voir leur fiche
  (membres, niveaux, XP et butin possible, difficulté estimée), puis « Engager ». Le combat a lieu sur la carte même. L'**Arrivage**
  (bonus) grandit avec le temps, jusqu'à +100 %. Un groupe vaincu revient après quelques minutes. Une bête qu'une quête
  en cours demande est toujours là, sur les cartes où elle vit : au besoin, un groupe lui laisse sa place.
- **Difficulté visée** au niveau de la zone, seul contre un groupe normal : 4 à 7 manches et au plus 5 % de défaites. Avec des pièces
  ordinaires d'un pays plus tôt, on y laisse 20 à 40 % de ses Victuailles ; avec ce qui se fait de mieux, 15 à 35 %. Les vingt premiers
  niveaux sont plus courts et plus doux. Le « mordant » d'un pays (sa fiche) règle ce que frappent ses bêtes sans allonger les combats. Un
  groupe marqué « brigade » est fait pour 2 à 4 artisans.
- **Difficulté des boss** : on les règle sur l'artisan que l'histoire amène vraiment devant eux, seul, deux niveaux au-dessus de l'entrée du
  pays, avec les pièces ordinaires du pays d'avant. Toutes classes confondues : 8 à 15 manches (20 pour les deux derniers), la moitié de ses
  Victuailles perdues, au plus une défaite sur dix, et aucune classe devant un mur. Avec les plus belles pièces, un boss est plus facile, et
  c'est voulu : pour eux, il y a le Service du soir.
- **Le coup de pouce** : une salle de donjon, un boss qu'on défie ou un maître qui a battu la brigade revient avec 10 % de Victuailles et de
  force en moins par essai perdu, 50 % au plus ; une victoire remet le compteur à zéro. Jamais au Service du soir, au Concours ni au Service
  sans fin. Un réglage le coupe.
- **Le conseil** : après une défaite, l'addition dit quel élément craint l'ennemi le plus coriace, et ce qui manque à la tenue : des points oubliés, une place vide que le
  sac peut remplir (deuxième bague, Fève, mascotte, monture et outil compris), des places vides et rien à y mettre, ou, à partir du niveau 15, une tenue qui a pris de l'âge
  (en moyenne sous 55 % du niveau de l'artisan). Il ne nomme que des endroits qui ont vraiment mieux : l'Établi toujours, le Comptoir dès qu'on a vu Grand-Étal.
- **L'heure de pointe** : à partir de la manche 20, tous les coups des deux camps font 10 % de plus à chaque manche, et cela se multiplie (+10 %, +21 %, +33 %…). Aucun
  combat ne dure pour toujours.
- **Le journal du combat** : qui a fait quoi, manche après manche, avec les mêmes portraits et les mêmes icônes qu'à l'écran. On l'ouvre en touchant le numéro de la manche, dans le menu du combat, ou après coup depuis l'addition (« Relire le combat »). Il ne dit rien que le joueur n'ait pu voir : un piège adverse y reste « un geste discret », et le Vivaloup sous la laine y garde son nom de mouton.

## 6. Métiers

### 6.1 Récolte (niveaux 1 à 200, on récolte sur les cartes)
| Métier | Récolte |
|---|---|
| Moissonneur | céréales, farines sauvages, foin, houblon |
| Cueilleur | fruits, légumes, herbes, champignons, noix |
| Pêcheur | poissons, crustacés, algues (rives, mer, lacs de lait) |
| Saunier | sels, pierres, craies, cristaux de sucre, minerais de fer-blanc |
| Bûcheron | bois de four, cannelle, vanille en gousse, liège |

Un point de récolte se vide puis repousse. Une récolte prend 1 à 3 secondes ; on peut avoir le « coup d'œil » (double récolte).

### 6.2 Artisanat (aux établis des villages et aux ateliers de Grand-Étal)
| Métier | Fabrique |
|---|---|
| Cuisinier | pains de route, soupes, tartes (soins et bonus de combat), clés de donjon « à croûte » |
| Outilleur | outils, clés de donjon en fer-blanc |
| Couturier | toques et tabliers |
| Sabotier | sabots et ceintures |
| Orfèvre | médailles et bagues |
| Éleveur | friandises, mascottes et montures (§6.4) |

Recettes : 2 à 6 ingrédients selon le niveau (ressources de monstres, récoltes, fabrications). XP de métier à la récolte et à la
fabrication. Une fabrication prend un instant ; on peut fabriquer par lots.

### 6.3 Les tenues de métier
Onze tenues de quatre pièces (toque, tablier, ceinture, sabots), une par métier, à fabriquer entre les niveaux 20 et 56 avec ce que ce métier rapporte.
Elles se portent comme les autres, mais **aident leur métier dès qu'on les a sur soi, même dans le sac** : pas besoin de se changer pour aller pêcher.
Une à quatre pièces : +5, 10, 15 puis 30 % d'XP de métier, et 3, 6, 10 puis 20 chances sur 100 de plus de doubler une récolte ou de réussir un **tour de main** à
l'établi (une fabrication offerte ; pour une pièce d'équipement, le meilleur de deux jets). Noms et textes : `docs/tenues-de-metier.json`, montés par
`npx tsx outils/monter-tenues.ts` ; chiffres : `TENUE` dans `src/systeme/constantes.ts`.

### 6.4 L'élevage
L'Éleveur cuisine onze **friandises** (du croûton de récompense au gueuleton royal) et apprivoise dix-sept bêtes, onze mascottes et six montures, du niveau 10 au
niveau 192. Celles des pays (dix-sept mascottes, dix montures) se gagnent toujours chez elles ; celles de l'Éleveur donnent de l'affinité, ce qu'aucune autre ne fait.
**Toute bête mange** : une friandise convient jusqu'à un certain niveau de bête. Après 2, 5, 9, 14 puis 20 friandises, elle grandit, à l'écran aussi, et son jet gagne 6 %
(30 % en tout ; jamais de CM, de Pas, de Rayon ni de commis). Les épices n'en sont pas gênées. Noms, textes et ingrédients : `docs/elevage.json`, montés par
`npx tsx outils/monter-elevage.ts` ; dessins : `outils/art/betes.py` ; chiffres : `ELEVAGE` dans `src/systeme/constantes.ts`.

## 7. Économie
- Le **Blé** (monnaie) : butin, quêtes, ventes aux marchands, ventes au Comptoir.
- Les **marchands** vendent les objets de base (pains de route, clés simples, outils de débutant) et rachètent tout à bas prix. À Grand-Étal, Rémi Zaneuf,
  aux Halles, vend la Panoplie de Camelot (niveaux 13 à 15) : de quoi s'habiller pour les premiers pays sans rien fabriquer.
- **Le Comptoir** (Grand-Étal) : la place de marché. Hors ligne, d'autres artisans simulés achètent et vendent : prix de référence par
  objet, variation selon l'offre et la demande, taxe de 2 %. On y met en vente ses objets, ils partent en quelques minutes à quelques heures.
  Il se consulte de partout, par le menu « Plus ». Chaque jour, on y trouve à peu près deux pièces d'équipement ordinaires sur cinq (jamais celles des boss).
- **« Pour toi »** : sur l'étal d'un marchand et au Comptoir, un filtre et un repère vert montrent les pièces qu'on peut payer et porter tout de suite, et qui rendraient la
  tenue plus forte. Chaque pièce est jugée seule, à côté de tout ce qu'on a déjà : jamais de repère sur une pièce qui n'aiderait qu'avec une autre. Par place, on ne montre que
  la meilleure (deux pour les bagues).
- Le **garde-manger** (banque) : partagé entre les artisans du compte.
- Les **Tresses d'or** ne se vendent ni ne s'achètent : on les gagne au bout d'une chasse (§8), et on les échange à l'étal d'Ella Trouvé, à la Bonne Descente, à Grand-Étal,
  contre trois panoplies (niveaux 18, 74 et 156), une mascotte et une monture que l'on ne trouve pas ailleurs.

## 8. Quêtes et histoire
- **La Reconquête des étals**, l'histoire principale : un chapitre par zone (27), 5 à 8 étapes chacun. Le chapitre montre ce que l'Enseigne
  a fait au pays, ses habitants, puis conduit au donjon. **Boss vaincu = zone libérée** : le village change (volets levés, étals
  garnis, habitants dehors, musique plus gaie), pour toujours et pour tout le compte.
- **Fil rouge** : le jour où quelqu'un a cassé les prix d'Orvane, les morceaux sont devenus les Grandes Enseignes. L'artisan, sorti
  de l'Astrelier, est aidé par **la Corporation des Huit** (un maître par métier, à Grand-Étal), Mère Fournil, et un personnage qui
  revient partout : **le Compagnon du Tour**, un apprenti qui fait son tour d'Orvane un chapitre devant ou derrière toi. Les Fèves
  légendaires, cachées dans les chapitres clés, sont la clé du Grand Fournil. Fin : au Nid d'Orage, rendre l'Éclair, rallumer le
  premier four.
- **Ce qu'on nous tend s'enfile** : une pièce donnée par un habitant va droit à sa place, si elle est vide (sauf quand la quête apprend justement à la porter). Le premier
  chapitre habille ainsi l'artisan avant le premier donjon : des sabots, un cordon, une bague, puis une pièce au choix. L'étape ne compte qu'avec la réponse qui donne : partir
  au milieu d'une conversation ne fait rien perdre. À plusieurs, chacun reçoit la sienne, et l'expérience aussi.
- **Une quête se rend à qui l'attend** : à celui qui l'a donnée, sauf quand la dernière étape remet un objet à quelqu'un d'autre. La boussole, le suivi et le carnet mènent alors
  chez lui, et lui seul peut la finir.
- **Quêtes secondaires** : 3 à 5 par zone, 8 à Grand-Étal (habitants, métiers, secrets, défis).
- **Quêtes de classe** : 5 par classe (niveaux 12, 50, 100, 150, 200), données par son maître à Grand-Étal, réservées à elle. Chacune vaut un niveau entier. Une seule
  histoire par maître, en cinq fois. Récompenses : une première pièce, la panoplie de niveau 50, l'outil, la panoplie de niveau 150, le chef-d'œuvre. On y fait **le geste
  de la classe** en combat (compté en jouant, dans n'importe quel combat) et on y affronte le maître deux fois, au niveau 100 puis 200 : **le duel**, un contre un, contre un
  artisan de la même classe joué par l'ordinateur, sans rien perdre en cas de défaite, et qu'on peut rejouer pour l'honneur. Sa force est réglée classe par classe
  (`DUEL` dans `src/systeme/constantes.ts`) pour que l'ordinateur gagne neuf fois sur dix bien habillé, et au moins deux fois sur trois avec des pièces ordinaires. Qui était déjà au niveau 200 avant ces quêtes garde son chef-d'œuvre.
- **La Commande du jour** : une commande d'artisan différente chaque jour (calendrier de 366 fêtes gourmandes inventées), un objet à
  livrer, un bonus pour la journée (XP, Blé, récolte ou butin). Une date garde sa page : le 29 février a la sienne, qui ne sort qu'aux années bissextiles.
- **Succès** : au moins 200 (zones, boss sous condition, collections, métiers, exploration, panoplies, humour), avec des points et
  des titres. Ceux de chaque zone sont montés tout seuls ; ceux de tout le jeu sont écrits dans `donnees/communs/succes.json`. Une partie
  commencée avec une version plus ancienne reçoit sans bruit ceux qu'elle méritait déjà.
- **La chasse aux Tresses d'or**, dès le niveau 10, avec Ella Trouvé (quête « Qui cherche truffe »), puis d'où l'on veut par le menu « Plus ». Un **indice** donne une direction et un
  décor : « Vers l'est, jusqu'à voir : l'Épouvan-ail ». On marche tout droit, de carte en carte, jusqu'à le reconnaître ; on le touche, on **fouille**, et l'indice suivant en sort.
  Trois indices pour une petite chasse, six pour une grande, une seule à la fois pour tout le compte. Au bout, **la Malle-Honnête** sort de terre : un monstre rare, un niveau au-dessus
  de la brigade, qui rend à chacun une Tresse d'or (trois pour une grande chasse) et paie en XP et en Blé la marche qui a mené à elle, environ deux combats et demi, ou quatre et demi.
  Règles d'un bon indice (`src/monde/chasse.ts`) : quatre cartes plus loin au plus ; le décor ne se voit sur aucune des cartes traversées avant ; on peut aller le toucher ; jamais dans un pays
  dont le premier niveau dépasse de plus de deux celui de la chasse. La **boussole** montre la direction, pas l'endroit où s'arrêter ; si l'on passe devant sans le voir, le jeu le dit et y ramène.
  Le décor luit quand on est tout près. La toute première piste part de l'endroit où l'on est ; les suivantes, d'un village déjà visité, de préférence de son niveau et pas trop loin. Une défaite
  contre la malle n'efface rien : elle attend au même endroit. Suivre une quête met la piste en pause, sans la perdre.
- **Les Mises à prix**, dès le niveau 16, avec le Brigadier-Chef, au Comptoir des Bons Comptes (quête « Recherché, servi chaud »), puis d'où l'on veut par le menu « Plus ». Chaque jour, trois
  affiches : trois monstres rares, chacun d'un pays déjà vu et pas trop rude, et la carte où on l'a vu. Il y est vraiment, un niveau au-dessus de ceux qui le cherchent, seul devant un artisan seul,
  accompagné devant une brigade. Battu, il paie une **prime** à chacun (le Blé de huit monstres) en plus de son butin ; les trois affiches de la journée rapportent une Tresse d'or.
  La boussole suit l'affiche choisie. Une affiche ne s'efface pas à minuit : les nouvelles ne se collent que le lendemain, quand on revient voir le mur, et celle que l'on suit y reste.
  Ce qu'on reproche à chacun est écrit dans la fiche de son pays (`recherche`) ; les nombres sont dans `PRIME` (`src/systeme/constantes.ts`).
- **L'Implantation** : une fois le chapitre de Grand-Étal fini, le Moineau-Prix revient bâtir son nid. Le nid gagne des brindilles chaque
  jour ; fabriquer, vendre, acheter et livrer la Commande du jour en retirent (une fois par jour chacun). Nid fini : un étal ferme, et on peut
  défier l'oiseau au niveau de l'artisan ; vaincu, il laisse une brindille d'embrouille et tout recommence.

## 9. Donjons
- **27 donjons** (un par zone, sauf Grand-Étal, dont le Moineau-Prix est un événement, et la Mer de Crème, sans Enseigne ; le Grand Fournil en a deux : la Salle des Cadences,
  puis le Nid d'Orage). Chacun : une **clé** (fabriquée ou achetée au gardien), **3 salles** de groupes préparés (monstres de la zone et
  sbires), puis **la salle du boss** (le boss et ses gardes). Dans les salles, les Victuailles ne reviennent
  qu'en mangeant. Entre deux salles on peut souffler dehors : la visite reste ouverte, sans nouvelle clé, et l'on reprend au même endroit.
- **Adaptation à la brigade** : la taille des groupes suit le nombre d'artisans ; les Victuailles du boss sont multipliées
  par 0,45 / 0,7 / 0,85 / 1 pour 1 / 2 / 3 / 4 artisans, et ses dégâts par 0,45 / 0,75 / 1 / 1,25 : à plusieurs on se relaie et on se soigne,
  il faut des coups plus lourds plutôt qu'un combat plus long.
- **Le premier donjon** accueille un artisan seul de niveau 7 à 9, qui n'a suivi que l'histoire et ne porte que ce qu'elle lui a donné : deux monstres par salle, pas plus. À vérifier avec
  `npm run simuler -- --zone astrelier --donjon --niveau 8 --equipement histoire` : plus de huit essais sur dix réussis d'une traite.
- **Récompenses** : pièces de la panoplie de boss, ressource unique du boss, premier passage récompensé (titre, XP, parfois une Fève).
- **Défis** (les Commandes de donjon) : trois conditions par donjon pour les succès.
- **Le Service du soir** : une fois un donjon fini, on peut le refaire avec des règles plus dures (3 niveaux) pour un meilleur butin.

## 10. Fin de jeu
- **Les Fèves légendaires** : six fèves de porcelaine de galette des rois, chacune très puissante, gagnées dans de grandes quêtes :
  Fève de la Flambée, de l'Eaudace, du Terroir, du Soufflé, de l'Éclair, et la Fève de la Couronne (toutes les caractéristiques).
  Elles viennent des chapitres 7, 11, 15, 19, 23 et de la victoire sur l'Élé-Clair.
- **Le Service sans fin** : un donjon aux étages sans fin ; entre deux étages, on choisit une « recette » (bonus) et une « contrainte »
  (malus) ; classement local.
- **Le Concours des Halles** : affronter des brigades d'artisans dirigées par l'ordinateur, avec un classement.
- **Dans les deux**, le niveau de l'épreuve est à mi-chemin entre le plus haut niveau de la brigade et sa moyenne : emmener des débutants n'adoucit
  presque rien. Fermer le jeu en plein étage ou en plein match ne coûte rien (une batterie vide n'est pas une défaite) : on le rejoue. Abandonner compte comme perdu.
- **Le boss secret, le Colissos** (niveau 200) : après la fin, un colis géant livré par erreur à Grand-Étal, qu'on finit par trouver au Dernier
  Kilomètre, dans le Massif-Centrale. Il ne bouge pas : son tapis roulant pose des cartons annoncés une manche à l'avance. On garde un carton pour
  que sa ficelle tienne, sinon un boss « reconditionné » en sort ; un tampon « Retour gratuit » renvoie le coup suivant, et se signe pour 1 CM.
  Il ne compte pas pour libérer le pays, et ses succès restent cachés.

## 11. Ce que l'écran montre
- **Exploration** : la carte plein écran ; en haut, zone, coordonnées, heure, médaillon de l'artisan (niveau, Victuailles, XP) ;
  en bas, menus ronds (Sac, Artisan, Sorts, Quêtes, Carte, Plus ; la Brigade et le reste sont dans « Plus »). Suivi de quête discret. Le doigt marche, touche, glisse, pince.
- **La boussole de quête** : un médaillon de laiton au bord de l'écran, dont la pointe montre ce qu'attend la quête suivie (une personne, un
  monstre, une porte de donjon, une récolte), ou le bord de carte et le passage qui y mènent. Sans quête suivie, elle montre qui propose la suite de
  l'histoire. On la touche, la brigade y marche, de carte en carte (§4.5). Elle s'efface quand la personne cherchée se voit déjà (elle porte un « ! », un « ? » ou des points
  de suspension), et se tait dans les donjons. Un réglage l'éteint.
- **Combat** : l'écran déjà éprouvé (frise, barre de sorts, aperçu en deux touchers, repères des sorts grisés, Minuteur, Accélérer),
  étendu à la brigade.
- **Panneaux** : Sac (équipement, ressources, consommables, quêtes), Artisan (caractéristiques, points, panoplies, apparence), Sorts,
  Métiers et établi, Quêtes, Carte du monde (zones, niveaux, fours, position), Bestiaire, Succès, Comptoir, Garde-manger, Boutique,
  Dialogue, Brigade, Concours, Service sans fin, Lexique, Réglages.
- **Retour** (celui du téléphone ou du navigateur) ferme ce qui est ouvert, annule le sort choisi en combat, et sinon demande avant de quitter. Un choix
  qui engage (la suite d'un donjon) attend une réponse : ni Retour ni un toucher à côté ne répondent à la place du joueur.
- **La partie** s'enregistre toute seule sur l'appareil, avec une copie de secours. Si l'appareil refuse, le jeu le dit tout de suite et propose de l'exporter.
  Reprendre une partie exportée garde l'actuelle à part : on peut y revenir.
- **Confort** : texte normal ou grand, animations réduites, beauté de l'image, volumes séparés, minuteur que l'on peut couper, combats accélérés. Un réglage
  d'image change la carte sous les yeux, sans attendre la suivante.

## 12. Son
Musiques en boucle : l'Astrelier, Grand-Étal, pays paisible, pays sauvage, pays sombre, donjon, combat, boss, et l'Élé-Clair ; des
silences entre deux boucles. Bruitages pour chaque action. Volumes séparés, coupures possibles, tout fonctionne sans son.

## 13. Direction artistique : la matière
- **Palette générale** : crème, encre, vert nuit et or (La Place des Artisans), à laquelle chaque zone ajoute sa palette
  propre : un ton dominant, un ton d'appui, une lumière. Le Lac-Tose est blanc bleuté et beurre, la Forêt-Noire est cerise et
  chocolat, les Monts d'Or sont orange et miel, les Friches sont gris rouille et néon éteint…
- **La matière partout** : chaque surface dit de quoi elle est faite : croûte dorée, mie alvéolée, bois veiné, terre cuite,
  farine en voile, sucre qui scintille, pâte grasse, tissu tissé, fonte, étain, papier kraft, ardoise, craie, cuir. On doit
  avoir envie d'y passer le doigt.
- **La lumière** : une direction (en haut à gauche), une couleur selon l'heure et la zone, l'occlusion au pied des choses, le liseré
  de lumière sur les silhouettes, les reflets sur le lait et le métal, les halos des fours et des lanternes.
- **Le vivant** : chaque créature respire, marche, frappe, encaisse et tombe avec une vraie animation de squelette ; l'herbe
  ondule, la fumée monte, le lait frémit, avec retenue (30 images par seconde, repos au repos).
- **La lisibilité d'abord** : cases, Rayon, aperçus, chiffres et silhouettes de classe restent nets sur toute matière.
- **Chaque classe se reconnaît à son corps** (règle du plan) ; l'équipement s'ajoute par-dessus et se voit.
- Références : une place de marché au petit matin, un fournil, une vitrine de pâtissier, une ardoise de menu, un étal de
  primeur, les carreaux de ciment d'une boucherie, le marbre d'une fromagerie, les halles en fonte.
