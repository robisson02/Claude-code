# Orvane : l'architecture du jeu complet

La `BIBLE.md` dit **quoi** faire, ce document dit **où** et **comment**. Les types de `src/types/` et de `src/combat/types.ts` font foi pour
les formats : si un texte d'ici contredit un type, le type gagne.

## 1. Organisation

```
orvane/
  index.html, vite.config.ts, tsconfig.json, package.json, VERSION
  src/
    main.ts                 démarrage : charge le compte, crée le jeu Phaser, monte l'interface
    types/                  formats (commun, contenu, etat, api) — modifiés seulement par le chef de projet
    noyau/                  alea, bus, stockage, textes, jeu (état courant), horloge
    donnees/                chargement et accès typé au contenu (JSON de donnees/)
    combat/                 moteur (index.ts, types.ts, boss/, ia…), CONTRAT.md, API.md
    monde/                  génération des cartes, graphe du monde, groupes, récoltes, voyages
    systeme/                comptes, artisans, objets, butin, métiers, commerce, quêtes, donjons, succès
    rendu/                  tout ce qui se dessine : pinceau, créatures, décors, sols, cartes, pions, effets, lumière
    scenes/                 scènes Phaser (Titre, Exploration, Combat) : elles relient tout
    ui/                     interface HTML : HUD, panneaux, dialogues, styles.css
    audio/                  musiques et bruitages
  donnees/                  le contenu (JSON) : communs/, sorts/, zones/<zone>/
  public/ressources/        textures, affiches, musiques, sons, icônes
  outils/                   valider-contenu, simuler, courbes, captures…
  tests/                    vitest (*.test.ts) et playwright (tests/navigateur/*.mjs)
  android/                  l'APK (WebView qui sert dist/)
  ancien/                   le prototype d'avant : référence de dessins, de règles et de textes ; ne pas modifier
```

**Forme des modules** : chaque module exporte un objet unique du type de son contrat (`src/types/api.ts`) : `combat`, `monde`, `systeme`, `son`,
`ui` ; le rendu exporte ses classes. `src/types/verif-api.ts` vérifie les contrats à la compilation.

**Règle d'or des équipes** : chaque équipe n'écrit que dans ses dossiers (indiqués dans sa mission). Pour toute demande à un autre
module, suivre `src/types/api.ts`. Un besoin nouveau dans un contrat : l'ajouter de façon compatible (champ facultatif) et le signaler
dans le rapport. Personne ne fait de commit git ; le chef de projet s'en charge.

## 2. Conventions

- TypeScript strict. `npm run types` doit passer sur tout le projet. Noms en français (sans accents dans le code), textes en
  français avec accents et typographie française. Commentaires courts en français, seulement quand ils apprennent quelque chose.
- Pas de dépendance nouvelle sans l'accord du chef de projet. Pas de ressource externe : tout est local (jouable hors ligne).
- Le hasard passe par `src/noyau/alea.ts` (graines). `Math.random()` interdit dans combat/, monde/, systeme/.
- Le temps de jeu passe par `src/noyau/horloge.ts`. Dates réelles seulement pour les sauvegardes et la Commande du jour.
- Ne jamais coder une règle de combat hors de `src/combat`. L'interface demande au moteur (aperçus, raisons, cases).
- Toute modification du compte passe par `src/systeme` puis `jeu.changement(raison)` (sauvegarde différée + événement du bus).
- La sauvegarde (`src/noyau/stockage.ts`) tient en trois clés : `orvane.compte`, `.secours` (une copie de plus de cinq minutes, et toujours lisible) et `.avant`
  (la partie mise de côté par un import). Un appareil qui refuse d'écrire émet `sauvegarde:refusee` : une boîte la première fois, un rappel ensuite.
- Le bouton Retour de l'app et celui du navigateur (`src/ui/base/navigateur.ts`) appellent tous deux `ui.retour()`, qui dit s'il a fermé quelque chose.
- Tests vitest pour tout module de logique ; un test navigateur (Playwright, déjà installé : `import { chromium } from 'playwright'`,
  chemin global) pour ce qui se voit. Captures d'essai dans le dossier de travail indiqué par la mission, jamais dans le dépôt.

## 3. Projection et cartes

- **Case** `[x, y]` ; à l'écran (unités monde, avant zoom) : `X = (x − y) × 32`, `Y = (x + y) × 16` (case de 64 × 32).
- **Une carte est un rectangle d'écran** : les cases vérifiant `|x − y| ≤ 14` et `0 ≤ x + y ≤ 54` environ (28 rangées en
  quinconce), soit une bande de ~900 × 900 unités. Le terrain hors de cette bande vaut 'vide'. Certaines cartes (îles,
  salles) ont une forme libre. La grille du tableau `terrain` commence à (0, 0) ; les cases négatives n'existent pas : on décale.
- **Bords** : N = haut de l'écran (petits x + y), S = bas, E = droite (grands x − y), O = gauche. Une sortie = 2 à 6 cases du bord, marquées
  d'une flèche ; on arrive sur la case correspondante du bord opposé de la carte voisine.
- **Plans faits main** (`CarteDef.plan`) : lignes de caractères ; '.' sol, '~' vide, '=' eau, '#' plein ; toute autre lettre se définit
  dans `legende` : un décor (« T: 'arbre-cerisier' »), un sol particulier (« :pave »), un départ de combat ('a' artisan, 'm' monstre),
  une sortie ('<', '>', '^', 'v' selon le bord), une case de PNJ ('1' à '9' dans l'ordre de `pnj`), un passage ('P').
  Même orientation que le tableau `terrain` : une ligne = un y, une colonne = un x.
- **Génération** (`src/monde/generateur.ts`) : à partir de `CarteDef` (rôle, traits, graine), du biome et de la zone ; déterministe ; elle
  garantit que toute case de sol utile est accessible, que chaque sortie mène à chaque autre, qu'il y a 3 à 7 obstacles qui
  cachent, 2 à 4 jeux de départs de combat valables, et de la place pour les PNJ, passages et récoltes.

## 4. Contenu (donnees/)

- `communs/` : courbes.json (généré), classes.json, metiers.json, sbires.json, objets.json (objets communs), panoplies.json,
  recettes.json, recoltes.json (points de récolte communs), pnj.json, dialogues.json, quetes.json (didacticiel, classes, jour),
  boutiques.json, succes.json, calendrier.json, zones-ordre.json.
- `sorts/<classe>.json` : liste de 16 paires `{ base, declinaison }` (reprises du grimoire équilibré : `ancien/grimoire.js`).
- `zones/<zone>/` : zone.json (ZoneDef), monstres.json (MonstreDef[]), boss.json (BossDef[]), objets.json, panoplies.json, recettes.json,
  recoltes.json, pnj.json, dialogues.json, quetes.json, donjons.json (DonjonDef[]), boutiques.json. Un fichier absent = vide.
- Identifiants uniques dans tout le jeu, en minuscules sans accents, tirets. `npm run valider` vérifie formats, références, budgets,
  niveaux, accessibilité (chaque objet demandé par une recette ou une quête peut s'obtenir avant le niveau où on le demande), connexité.
- Accès : `src/donnees/index.ts` (`D.monstre(id)`, `D.objet(id)`, `D.zone(id)`, `D.toutes.monstres`…), qui lève une erreur claire si l'id manque.

## 5. Rendu (src/rendu)

- **Pinceau** (`rendu/pinceau`) : dessine des formes avec une **matière** (« Pierre », « Pate », « Croute », « Bois », « Tissu », « Metal »,
  « Fourrure », « Plume », « Ecaille », « Verre », « Creme », « Farine », « Neon »…) : fond, grain (motif mis en cache), dégradé
  selon la lumière (haut-gauche), ombre propre, liseré de lumière, contour d'encre d'épaisseur variable. Tout le jeu dessine avec
  lui : créatures, décors, icônes, objets, sols. Coût payé une seule fois, au moment de créer la texture.
- **Créatures** (`rendu/creatures`) : chaque dessin est un **squelette** (pièces attachées à des os) avec des poses par
  animation : `repos` (respiration), `marche`, `attaque`, `incantation`, `coup`, `chute`, `victoire` (et `saut`, `invoque` si utile).
  Vues de face (vers SE et SO, l'une en miroir) et de dos (vers NE et NO, l'une en miroir). Les images des poses sont rendues à la
  demande dans des feuilles de sprites et mises en cache (LRU, budget mémoire) ; l'animation ne coûte rien à chaque image. API :
  `creature(id: string, opts?: { couleurs?; tenue?: ApparenceObjet[]; taille?: number }): DessinCreature` et
  `dessinArtisan(artisan: { classe, apparence, equipement? }): DessinCreature`. Un identifiant de monstre inconnu donne un dessin de
  remplacement visible (« ? ») et un avertissement, jamais une erreur.
- **Apparence des vêtements et outils** : `ApparenceObjet { forme, couleurs, motif, ornement }`. Formes de toque : 'toque', 'calot', 'beret',
  'casquette', 'bonnet', 'chapeau', 'couronne', 'foulard', 'casque', 'serre-tete', 'capuche'. Tabliers : 'tablier', 'blouse', 'tunique',
  'gilet', 'veste', 'cape', 'salopette', 'plastron'. Ceintures : 'cordon', 'ceinture', 'sacoche', 'chaine'. Sabots : 'sabots', 'bottes',
  'chaussons', 'souliers', 'espadrilles'. Outils : 'rouleau', 'couteau', 'hachoir', 'louche', 'fouet', 'spatule', 'harpon', 'canne',
  'rape', 'poele', 'pelle', 'serpette', 'pilon', 'ciseau'. Motifs : 'uni', 'rayures', 'carreaux', 'pois', 'losanges', 'vichy', 'etoiles',
  'epis', 'ecailles', 'broderie'. Ornements : 'plume', 'epingle', 'ruban', 'bouton', 'epi', 'fleur', 'medaillon', 'grelot'.
  Les mêmes formes servent aux icônes d'inventaire (`rendu/icones.ts` : `icone(def, taille)` → dataURL en cache).
- **Décors** (`rendu/decors`) : `decor(id, variante)` → texture et ancrage (pied au centre bas de la case), avec éventuelles animations
  légères (fumée, eau, feuillage). Familles par biome, plus des communs.
- **Vue de carte** (`rendu/carte.ts`) : classe `VueCarte(scene, carte, { combat, moment, qualite })` : sol (matières fondues entre
  elles, une texture par carte peinte une fois), décors triés en profondeur, pions, calques de cases (`calque(nom)` : marche, rayon,
  zone, chemin, depart, annonces, curseur), étiquettes et chiffres flottants, lumière du moment et des lampes, météo, caméra (suivre,
  cadrer, pincer, glisser, zoom borné), décors qui cachent un pion devenus transparents. `casePoint(c)`, `pointCase(x, y)`.
- **Pion** : `placer(case)`, `marcher(chemin): Promise`, `animer(nom): Promise`, `orienter(direction)`, `barreDeVie(v, max, entame)`,
  `anneau(couleur | null)`, `marqueurs(etats)`, `transparence(x)`, `detruire()`.
- **Effets** (`rendu/effets.ts`) : un effet par élément et par type d'action (projectile, impact, zone, soin, bouclier, bond, pose,
  éclatement, invocation, chute…), courts (≤ 0,8 s), coupés si animations réduites.
- **Performance** : 30 images par seconde visées sur un téléphone moyen ; la boucle ne redessine pas quand rien ne bouge ; budget de
  textures 160 Mo ; génération d'une carte ≤ 250 ms sur un téléphone lent (le reste étalé dans le temps mort) ; aucune allocation par
  image dans les boucles. La qualité 'auto' baisse d'elle-même si les images traînent.

## 6. Interface (src/ui)

- HTML et CSS par-dessus le terrain (lisible, accessible au clavier et aux lecteurs d'écran), couleurs et style de la DA, matières
  discrètes (toile, papier, bois) générées par le code. Téléphone en portrait d'abord ; paysage et ordinateur : panneaux à droite.
- `ui.monter(racine)`, `ui.ouvrir(panneau, props)`, `ui.fermer(panneau?)`, `ui.ouvert()`, `ui.hudExploration(visible)`, `ui.majHud()`,
  `ui.hudCombat(...)`, `ui.message(texte, genre)`, `ui.confirmer(texte, opts)`, `ui.choisir(titre, options)`, `ui.dialogue(pnj, …)`,
  `ui.arrivee(titre, sousTitre)`, `ui.addition(resultat)`. Panneaux : 'sac', 'artisan', 'sorts', 'metiers', 'etabli', 'quetes', 'carte',
  'bestiaire', 'succes', 'comptoir', 'garde-manger', 'boutique', 'brigade', 'concours', 'service', 'lexique', 'reglages', 'fiche-objet',
  'fiche-monstre', 'fiche-groupe', 'creation', 'titre'.
- Cibles tactiles ≥ 44 px, textes ≥ 14 px, focus visible, pas de `alert/confirm/prompt`, `localStorage` toujours dans un try/catch
  (via `src/noyau/stockage.ts`).

## 7. Audio (src/audio)

`son.musique(id | null)` (fondu entre pistes), `son.jouer(effet, opts)`, `son.volumes(musique, sons)`, déblocage au premier geste. Manifeste :
`src/audio/manifeste.ts` ; un fichier absent est ignoré sans erreur. Fichiers MP3 dans `public/ressources/musiques|sons/`.

## 8. Construire, tester, publier

- `npm run dev` (développement), `npm run build` → `dist/` : un seul script `assets/orvane.js` et les ressources, chemins relatifs.
- `npm test` (vitest), `npm run valider` (contenu), `npm run simuler -- …` (combats), tests navigateur : `node tests/navigateur/<nom>.mjs`
  sur `dist/` servi en local (exemple dans `tests/navigateur/outils.mjs`).
- La page publiée et l'APK servent `dist/`. L'APK se construit sur GitHub quand `orvane/VERSION` change
  (`.github/workflows/orvane-apk.yml`), donc seulement quand le chef de projet publie une version.
