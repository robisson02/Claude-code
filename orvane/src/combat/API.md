# Orvane : l'API du moteur de combat

Pour qui écrit l'écran de combat ou lance un combat : ce que le moteur attend, ce qu'il renvoie, comment enchaîner.
`CONTRAT.md` fait foi pour les règles et le format des sorts, `types.ts` et `src/types/api.ts` pour la forme exacte des données. Pour écrire une mécanique de boss : `boss/GUIDE.md`. L'ancien moteur (`ancien/moteur/`) reste la référence des règles : un essai compare les deux, coup par coup.

## 1. Les fichiers

On n'importe que `src/combat/index.ts` : `combat` (le contrat `ModuleCombat`), `combatPlus` (ce que l'écran a en plus) et quelques outils pour le système.

| Fichier | Rôle |
|---|---|
| `types.ts`, `interne.ts` | l'état et les événements ; les mêmes objets vus du moteur, avec leurs champs réservés |
| `constantes.ts` | tous les réglages, les listes fermées, les Commandes |
| `mise-en-place.ts`, `tour.ts`, `chute.ts` | créer, placer, commencer ; début et fin de tour ; tomber, gagner, abandonner |
| `artisan.ts`, `monstres.ts`, `combattants.ts` | des fiches aux combattants, l'adaptation des boss, les caractéristiques du moment |
| `sorts.ts`, `verifier.ts` | normalisation, rangs, familles ; le vérificateur du contenu |
| `lancer.ts`, `effets.ts`, `degats.ts`, `etats.ts` | lancer un sort, ses briques, la formule des dégâts, les états et bonus |
| `poses.ts`, `commis.ts`, `objets.ts` | ce qui se pose au sol, les Commis, le sac |
| `grille.ts`, `deplacement.ts`, `cartes.ts` | terrain, vue, zones ; marche et Rideau ; de la carte du monde à la carte de combat |
| `commandes.ts`, `addition.ts`, `modificateurs.ts` | les huit Commandes, l'Addition, les règles du Service sans fin |
| `apercus.ts`, `vues.ts` | les aperçus sans hasard ; ce que voit un camp |
| `ia/` | l'ordinateur : `savoir` (ce qu'il voit), `valeur` (ce que vaut un coup), `choix`, `placement`, `index` (son tour) |
| `boss/` | un module par boss, `index` (registre), `contexte` et `outils` (ce qu'un module peut faire), `crochets` (quand il est appelé) |

## 2. Principes

- **Tout l'état d'un combat est un objet JSON simple.** `JSON.stringify` pour sauver, `JSON.parse` pour reprendre, à n'importe quel moment, Mise en place comprise : la suite est identique (testé, boss compris).
- **Les actions modifient `etat` en place** et renvoient `{ ok: true, evenements }`.
- **Une action refusée** renvoie `{ ok: false, raison }`, une phrase en français prête à afficher, et **ne touche pas à l'état** (testé octet par octet). Aucune action ne lève d'exception. Seul `creerCombat` en lève une, sur une carte vide ou trop petite pour ses combattants.
- **Le hasard est dans l'état** (`etat.alea`) : même graine et mêmes actions, même combat. Aucune horloge. Les aperçus ne tirent rien et ne changent rien.
- **Pour dessiner, toujours `combat.vuePour(etat, 'artisans')`**, jamais `etat` : la vue enlève la graine, les pièges adverses, la case d'un ennemi Dérobé, la mémoire du module de boss, et rend son déguisement au Vivaloup. De même, animer `combat.evenementsPour(etat, evenements, 'artisans')`. Les actions, elles, se jouent sur `etat`.
- **Les événements sont ordonnés** : l'écran les anime dans l'ordre. Une action qui finit un tour renvoie aussi le début du tour suivant.
- **Le Minuteur** (45 s, `combat.tempsDuTour(etat)`, 0 s'il est coupé) est compté par l'écran : à zéro, `finDuTour(etat, id, { absent: true })` si l'artisan n'a rien fait, `finDuTour(etat, id)` sinon. `options.minuteur: false` le coupe, seul ou en brigade (décision 4). Une même personne joue toute la brigade : l'écran ne passe `absent` que si les artisans d'un groupe appartiennent à des personnes différentes.
- **Cases** : `[x, y]`, deux entiers. L'écran en losanges n'en est qu'une rotation : `ecranX = (x − y) × L/2`, `ecranY = (x + y) × H/2`. Distance = |ΔX| + |ΔY|.
- **Textes** : raisons, consignes, annonces et noms de boss arrivent avec leurs espaces insécables. Ne pas les comparer à une phrase tapée au clavier.

## 3. Un combat, de bout en bout

```ts
import { combat, combatPlus } from '../combat';

const etat = combat.creerCombat({
  carte: combat.carteDeCombat(carteJouable, caseDuGroupe),   // toute la carte, départs autour du groupe engagé
  artisans: brigade.map(a => preparerCombat(a, a.aide ? 'ia' : 'joueur')),   // src/systeme/preparation.ts
  monstres: groupe.map((g, i) => combat.instancierMonstre(D.monstre(g.id), g.niveau, g.id + '-' + i)),
  graine, options: { minuteur: true, arrivage: 20 }
});
// Un boss : monstres: combat.groupeBoss(fiche, brigade.length, { difficulte }),
//           options: { donjon: true, ...serviceDuSoir(difficulte) }. Son module vient de la fiche (`mecanique`).

// Mise en place : les monstres sont placés, chaque artisan touche une case dorée (etat.carte.departs[etat.depart].artisans).
combat.placer(etat, 'moi', [9, 10]);
combat.choisirCommande(etat, etat.commande!.proposees[0]!);    // sinon la première est prise au début ; null = aucune
combat.choisirBonusCommande(etat, 'moi', 'ristourne');         // ou 'savoirFaire' (par défaut)
let r = combat.pret(etat, 'moi');                              // « Envoyez ! » : commence quand tous ceux du joueur sont prêts

function boucle() {
  const id = combat.actif(etat);                               // null : fini
  if (id === null) return montrerAddition(etat.resultat!.addition);
  const c = combat.trouver(etat, id)!;
  if (c.controle === 'ia') { animer(combat.iaJoue(etat, id)).then(boucle); return; }   // monstres, Commis, aide automatique
  attendreLeJoueur();                                          // il agit, puis appelle boucle()
}
```

**Agir en deux touchers** : le premier montre un aperçu, le second sur la même case agit.

```ts
const portee = combat.deplacementsPossibles(etat, 'moi');                        // cases vertes, avec coût et perte au Rideau
const sansRideau = combat.deplacementsPossibles(etat, 'moi', { sansRideau: true });   // pour griser les cases perdues
combat.apercuRideau(etat, 'moi');                                                // au contact ? ce que coûterait de partir
combat.apercuDeplacement(etat, 'moi', [8, 8]);                                   // chemin et pertes, ou un refus
combat.deplacer(etat, 'moi', [8, 8]);

const barre = combat.barre(etat, 'moi');                        // sorts, Coup d'outil (emplacement 0), puis objets du sac (`objet`)
combat.casesVisables(etat, 'moi', sortId);                      // chaque case du Rayon : visable, sans vue, et pourquoi
combat.apercuSort(etat, 'moi', sortId, [5, 5]);                 // zone, dégâts prévus, chutes, poses
combat.lancer(etat, 'moi', sortId, [5, 5]);
combat.apercuObjet(etat, 'moi', 'pain-de-route');
combat.utiliserObjet(etat, 'moi', 'pain-de-route');             // une case en plus pour un objet qui se lance (rayon.max > 0)
combatPlus.actionsDuBoss(etat, 'moi');                          // boutons du boss, comme « Chercher l'étiquette »
combat.actionBoss(etat, 'moi', idDuBouton);
combat.finDuTour(etat, 'moi');
```

## 4. Les entrées

- **La carte** (`CarteCombat`) : `lignes`, une chaîne par rangée : `.` sol, `~` vide ou eau (on voit à travers), autre caractère : décor plein. `legende` nomme les décors ; `departs` donne 1 à 4 jeux de cases (6 au moins par camp). Les lettres `a` et `m` dans `lignes` font un jeu de départ. Dans l'état, `lignes` ne garde que `.`, `#` et `~`, et `etat.carte.decors['x,y']` donne le nom du décor.
- **Un artisan** (`ArtisanCombat`) : tout est déjà totalisé par le système (`deriverArtisan` donne la règle, `coupDOutil(objet)` l'attaque de l'outil, `mainsNues(niveau)` sans outil). Les sorts arrivent **déjà au rang de l'artisan** (`sortAuRang`) : le moteur ne les monte pas une seconde fois. Un sort pas encore débloqué ou un second sort au même emplacement est écarté, avec un mot dans `etat.avertissements`.
- **Un monstre** (`MonstreCombat`) : toujours par `instancierMonstre` (courbes) ou `groupeBoss` (adaptation et gardes).
- **`options`** : `minuteur`, `depart` (numéro du jeu de départ ; sinon tiré au hasard, le premier en donjon), `donjon` (quatre Commandes proposées), `commande` (`'auto'`, `'aucune'` ou un id), `arrivage` (%), `modificateurs`, `echelleVictuailles` et `echelleDegats` (Service du soir : `serviceDuSoir(difficulte)`).
- **`etat.avertissements`** : tout ce que le moteur a dû ignorer ou deviner. Vide si le contenu est juste ; à surveiller dans les essais.

## 5. Les fonctions

| Fonction | Renvoie | Notes |
|---|---|---|
| `creerCombat(options)` | `etat` | |
| `instancierMonstre(def, niveau, uid, { victuailles, degats })`, `groupeBoss(boss, brigade, { difficulte, niveau })` (`niveau` : pour un boss sans niveau fixe) | monstre(s) | |
| `carteDeCombat(carte, autour)` | carte | toute la carte ; les cases inaccessibles ne servent jamais de départ |
| `placer`, `choisirCommande`, `choisirBonusCommande`, `pret`, `commencer` | action | Mise en place. `placer` sur la case d'un allié : ils échangent |
| `actif(etat)` | id ou `null` | |
| `deplacementsPossibles(etat, id, { sansRideau })` | cases, coûts, chemins, pertes | pour un combattant qui n'est pas actif : sa portée à son prochain tour |
| `apercuDeplacement`, `apercuRideau` | voir `api.ts` | `pris` : 0 Pas après la perte, on ne peut pas sortir |
| `deplacer(etat, id, case)` | action | le chemin qui perd le moins de CM, puis garde le plus de Pas |
| `barre(etat, id)` | cases de la barre | `disponible`, sinon `raison` ; `rayon.max` bonus compris |
| `casesVisables(etat, id, sortId)` | `{ disponible, raison, cases }` | `vue: false` = or pâle hachuré |
| `apercuSort(etat, id, sortId, case)` | aperçu ou refus | sans hasard : jets au plus bas et au plus haut, coup de maître à part. `degats: null` avec une `raison` : une mécanique de boss annule le coup, à écrire sur la cible |
| `lancer(etat, id, sortId, case)` | action | |
| `apercuObjet`, `utiliserObjet(etat, id, ref, case?)` | aperçu, action | `reste` : ce qu'on peut encore en manger dans ce combat |
| `actionBoss(etat, id, action)` | action | un bouton de `combatPlus.actionsDuBoss` |
| `finDuTour(etat, id, { absent })` | action | au 3e tour `absent` d'affilée, l'artisan quitte le service (à deux ou plus) |
| `iaJoue(etat, id)`, `iaPlace(etat, id)` | action | tout le tour de l'ordinateur ; sa case de départ |
| `abandonner(etat, id)` | action | défaite sans butin ; à plusieurs, les autres continuent |
| `resultat(etat)` | `{ fini, vainqueur, manche }` | l'Addition : `etat.resultat.addition` |
| `vuePour`, `evenementsPour` | copies | ce que voit un camp (§2) |
| `trouver`, `distance`, `tempsDuTour`, `cloner`, `verifierSort` | | |
| `combatPlus` : `rejoindre`, `actionsDuBoss`, `ligneDeVue`, `terrain`, `casesZone` | | hors contrat, pour l'écran |
| `deriverArtisan`, `coutAffinite`, `coupDOutil`, `mainsNues`, `rangSort`, `sortAuRang`, `valeurPain`, `courbe`, `serviceDuSoir`, `verifierClasse`, `CONST`, `COMMANDES`, `MODIFICATEURS`, `nomEtat` | | pour le système, les fiches et le validateur |

## 6. L'état

Sa forme est dans `types.ts` (`EtatCombat`, `Combattant`, `ObjetAuSol`, `EtatBoss`). À savoir :

- `frise` et `indexActif` : l'ordre de jeu ; ceux qui sont tombés y restent et sont sautés.
- Maximum affiché = `victuaillesMax − entame` (la part entamée en gris hachuré).
- `interne` (état et combattants) est réservé au moteur. Le système y lit `objetsUtilises` (ce qui est sorti du sac), `abandon`, `butin` et `renfortBoss` ; l'écran n'y lit rien.
- `boss` : `phase`, `jauges`, `annonces` (cases qui clignotent, `type` : danger, sur, cible, info ; `tour` : la manche où cela arrive), `consigne` (sous le nom du boss). `memoire` appartient au module ; à la fin du combat, dans l'état lui-même, `memoire.defis[cle]`, `memoire.elements` et `memoire.objets` disent quels défis sont tenus.
- `sol` : `quoi: 'case-speciale'` est posé par un boss, avec `aspect` et `texte` de bulle.
- Les Ustensiles, et les fournées qui occupent leur case, sont aussi des combattants (`genre: 'ustensile'`) : ils ont des Victuailles, bloquent marche et vue, ne sont pas dans la frise.

## 7. Les événements

Champs communs : `type`, puis selon le type. `source` / `id` / `cible` sont des ids de combattants, `objet` un id d'objet au sol.

| type | champs | à l'écran |
|---|---|---|
| `placement` | id, case | pion posé pendant la Mise en place |
| `rejoint`, `pret` | id | allié arrivé, « Envoyez ! » |
| `debut` | frise, depart, commande, minuteur | frise de portraits, Commande du combat |
| `manche` | n | numéro de manche |
| `heure-de-pointe` | pct, debut | dès la manche 20 : ce que tous les coups ont gagné, en % ; `debut` : la première fois, une annonce |
| `tour` | id, manche, cm, pas, retraits {cm, pas}, minuteur | portrait agrandi, barre du Minuteur |
| `fin-tour` | id | |
| `deplacement` | id, chemin [[x,y]…] (case de départ comprise) | marche case par case |
| `rideau` | id, case, cmPerdus, pasPerdus | « −1 Pas, −2 CM » au-dessus de la case quittée |
| `bute` | id, case, contre (rideau, poussee) | arrêt net (un Dérobé, une case prise, `rideau: true` si l'on s'est retrouvé pris en chemin, `poussee: true` pour un allié poussé contre un obstacle, sans Écrasement) |
| `revele` | id, case | le Dérobé apparaît un instant |
| `lancer` | id, sortId, nom, element, case, maitre, cm | animation du sort ; toque dorée si `maitre` |
| `degats` | source, cible, valeur, absorbe, perdu, entame, victuailles, max, element, maitre, sortId, ecrasement, rebond, etat ('brule'), objet | chiffre qui monte ; `absorbe` = part prise par les boucliers |
| `soin` | source, cible, valeur, brut, maitre, victuailles, max, sortId, pain | `pain` : un repas du sac |
| `bouclier` | source, cible, valeur, total, tours | |
| `pousse`, `attire`, `ramene` | source, cible, chemin | glissade forcée |
| `ecrasement` | source, cible, cases, valeur, heurte | choc contre l'obstacle ; les `degats` suivent |
| `resiste` | cible, etat ('plante') | |
| `bond` | id, de, vers · `echange` : id, avec, de, vers · `dans-le-dos` : id, cible, de, vers | |
| `etat` | action ('pose' \| 'fini'), cible, etat, tours, couches, source, efface (un sort l'a enlevé avant l'heure) | icône d'état |
| `retrait` | cible, quoi ('cm' \| 'pas'), n, demande, plafond, etat | |
| `bonus` | action ('pose' \| 'fini'), cible, carac, valeur, tours, efface | |
| `gain-cm` | cible, n, cause ('feve') | |
| `entame` | cible, part, tours | |
| `rebond` | de, vers, case, n | arc électrique |
| `renforce` | id, quoi, valeur, tours, fois | |
| `maree` | id, etat | la Voile monte ou se couche |
| `pose` | objet, quoi, case, cases, poseur, camp, tours, cache, entite, sortId | **un piège a `cache: true` : ne pas le montrer à l'autre camp** |
| `cuisson` | objet, reste | compte à rebours de la fournée |
| `declenchement` | objet, quoi, cible, case | explosion, piège qui claque, nappe qui agit |
| `disparait` | objet, quoi, entite, raison ('declenche', 'eclate', 'fini', 'casse', 'germe', 'poseur'), poseur, camp | |
| `invoque` | id, maitre, nom, case, victuailles, dessin | Commis (ou graine qui sort de terre) |
| `tombe` | id, genre, case, par | « rend son tablier » |
| `objet` | id, ref, reste, cm | un objet du sac : le nom et l'image viennent de sa fiche |
| `absent`, `quitte` | id (n, max ; abandon) | tour manqué (`max` : 3 en groupe, `null` en solo) ; départ après 3 en groupe, ou abandon en groupe |
| `commande` | commande, respectee: false, par, raison, regle (ou choisie: true) | Commande rayée ; `raison` dit ce qui s'est passé (« Merlanceur a fini son tour au contact d'un ennemi »), `regle` rappelle la règle |
| `boss-phase` | phase, nom, annonce | bannière au milieu de l'écran |
| `boss-annonce` | annonce (id, texte, cases, type, tour) | cases qui clignotent jusqu'à la manche `tour` |
| `boss-jauges` | jauges, consigne | jauges sous le nom du boss, consigne du moment |
| `boss-effet` | effet, de, vers, texte | animation propre au boss, et `texte` au-dessus de `vers` ; un nom inconnu s'affiche comme un simple texte. `terrain:sol`, `terrain:plein`, `terrain:vide` : la case `vers` change |
| `apparition` | id, case | il se montre ou change d'aspect : redessiner ce combattant depuis la vue |
| `fin` | vainqueur, manche, addition | l'Addition |

L'Addition : `{ victoire, xp: { id: n }, ble: { id: n }, objets: { id: [{ objet, n, de }] }, commande: { id, respectee, appliquee, raison, bonus } }`. Sur une défaite, une Commande tenue jusque-là vaut `respectee: null` (sans objet) et `appliquee: false` ; `appliquee` n'est vrai que si le bonus a servi.

Effets des deux boss modèles : `etiquette`, `demasque`, `hurlement`, `ruee`, `rate` (Vivaloup) ; `prix-casse`, `engourdi`, `bronzage-gache`, `coup-de-soldes` (Lézard-Prix) ; `soin` et `depart` viennent du moteur.

## 8. Raisons de refus (prêtes à afficher)

« Le combat n'a pas commencé », « Le combat est terminé », « Ce n'est pas le tour de X », « X a rendu son tablier », « Combattant inconnu »,
« Pas assez de coups de main (3 CM) », « Revient dans 2 tours », « Plus de service pour ce tour », « Déjà servi à cette cible »,
« Hors du Rayon », « Pas de vue », « Il faut lancer en ligne », « Il faut lancer en diagonale », « Il faut lancer en ligne ou en diagonale »,
« Il faut viser un ennemi / un allié / un combattant / une case libre », « Ce sort se lance sur soi », « Case hors du terrain »,
« Déjà 3 posés : plafond atteint », « Déjà 3 pièges posés », « Il y a déjà un piège ici », « Il y a déjà une fournée ici », « Plus de place pour un Commis »,
« Ce sort n'est pas dans le grimoire de X », « Enraciné : impossible de marcher ce tour », « Plus de Pas », « Déjà sur cette case »,
« On ne marche pas là », « Pris dans le Rideau », « Case hors d'atteinte (Rideau) », « Case hors d'atteinte », « Plus de Pain de route », « Déjà mangé ce tour », « Pas plus de 3 repas par combat », « Cet objet ne sert pas en combat », « Silence : seulement le Coup d'outil », « Lesté : impossible de bondir ou de changer de place », « Victuailles déjà pleines »,
« Seuls les artisans ont un Sac », « Il faut choisir une case de départ dorée », « Le service est complet (4 artisans au plus) », « Case invalide », « Aucun monstre »…
Un sort qui pose un piège, une graine, un Ustensile, une fournée qui occupe sa case, ou qui appelle un Commis, est refusé sur une case occupée (« Il faut viser une case libre »), avant de payer, même s'il vise « case » ; seul un ennemi Dérobé ne se découvre qu'en s'y cognant (`bute`).

## 9. Règles telles que codées (précisions et choix)

Reprises de l'ancien moteur, à l'identique. Les règles du jeu complet sont au §6 du contrat.

- **Ordre** : Ouverture moyenne de chaque camp (artisans et monstres, pas les Commis), égalité tirée au sort ; puis alternance ; un Commis s'insère juste après son artisan (et ses Commis déjà là) et joue dès la manche où il arrive.
- **Début de tour**, dans l'ordre : CM et Pas rendus (moins les retraits en attente et le Ramolli), Marée qui bascule, objets du combattant (fournées qui cuisent ou éclatent, graines qui germent, nappes et Ustensiles qui s'usent), nappes « debut », Brûlé. **Fin de tour** : nappes « fin », contrôle « Sans contact », Affiné +1, puis décompte des états, bonus, boucliers, renforts, Entame spéciale et relances. Une durée de 1 posée sur soi pendant son tour couvre donc ce tour seulement ; posée sur un autre, elle couvre son prochain tour. `tours: 0` = tout le combat.
- **Relance** : `relance: 2` lancée au tour t → « Revient dans 2 tours », de nouveau possible au tour t + 2.
- **Rideau** (décision 1 mise à jour) : part gardée en fraction exacte, Pas et CM restants arrondis au plus proche, **aucun minimum** : à 0 Pas on ne sort pas (« Pris dans le Rideau », rien n'est perdu) ; Faux-fuyant ≥ 2 × Rideau ou Glissant : aucune perte ; plusieurs sorties de contact sur un même chemin se cumulent ; le chemin choisi perd le moins de CM, puis garde le plus de Pas. `CONST.RIDEAU.pasGardes` (0) permet de rétablir un minimum.
- **Vue** : supercover entre centres de cases ; au coin, coupée seulement si les deux cases bloquent ; symétrique.
- **Zones orientées** (ligne, travers, cône, demi-rond) : axe lanceur → case visée (axe dominant, diagonale à égalité) ; sur soi, l'orientation du lanceur. Elles sont construites dans le repère (axe, perpendiculaire) : le demi-rond est fait de rangées de 2n + 1, 2n − 1… cases qui se resserrent derrière la case visée, ce qui donne 4 / 9 / 16 cases (tableau 3.12) en ligne comme en diagonale ; en diagonale, comme le cône et le travers, ses cases sont espacées sur la grille (elles se touchent par un coin à l'écran).
- **Dégâts** : un seul jet par brique et par lancer, partagé par toutes les cibles et les rebonds (l'aperçu et le coup reçu restent cohérents) ; étapes 2 (arrondi bas) puis 3 à 5 sans arrondi, arrondi bas à la fin.
- **Boucliers** : la couche la plus ancienne absorbe d'abord ; `couchesMax` couches du même sort par cible ; l'état Nappé compte les couches de Glaçage encore entières (`glace` sur le bouclier) et tombe avec le dernier bouclier.
- **Poussée** : depuis le lanceur pour un sort sans zone, depuis la case visée pour une zone (la plus éloignée d'abord) ; Écrasement : 12 + niveau / 4 par case manquée, moitié pour le heurté, **rien pour un allié du lanceur heurté, et rien du tout quand on pousse un allié** (décision 2 : jamais de dégâts sur son camp ; l'allié s'arrête, événement `bute` avec `poussee: true`) ; piège sur le chemin : arrêt sans Écrasement. Attirance : s'arrête au contact, sans Écrasement. Un combattant qui tombe en chemin (piège, nappe « entree ») s'arrête là, et si c'était son tour, le tour passe au suivant.
- **Dans le dos** : chaque combattant a une `orientation` (dernier pas ou dernier sort ; au départ, vers l'ennemi le plus proche). « dansLeDos » = le lanceur est dans le quart arrière ; la brique `dans-le-dos` le pose sur la case juste derrière.
- **Retraits** : fenêtre qui se referme à la fin du tour de la cible : 2 CM et 2 Pas au plus, Ramolli compris ; appliqués tout de suite si c'est son tour.
- **Rebond** : sur l'ennemi visible le plus proche de la cible précédente, jamais deux fois le même, à `part` % de la valeur du sort (même jet).
- **Renforce** : sur le lanceur ; `quoi` = id de sort, `element:X` ou `famille:X` (X = un type de brique ou un `quoi` de pose : fournee, piege, soin, commis…) ; `fois` décompte les lancers. Un objet posé (fournée, piège, nappe, Ustensile) garde les renforts qui valaient **au moment du lancer** (`renfort` sur l'objet) : une fournée qui cuit un tour profite d'un renfort « fois : 1 » ou d'un tour, même s'il est fini quand elle éclate. Avec `poses`, le renfort gagne aussi ce que le lanceur a déjà posé.
- **Pièges** : cachés à l'autre camp (l'IA ne les voit pas, `vuePour` et `evenementsPour` les enlèvent), 3 au plus par poseur ; ils se déclenchent sur toute arrivée (marche, poussée, bond, échange). **Nappes** : une fois par tour et par combattant ; leur durée décompte au début du tour du poseur.
- **Brûlé** : `couches` × 5 Victuailles (ou `valeur`) au début du tour du porteur ; reposer le Brûlé remet sa durée **sans ajouter de couche** (partie 3.16, « sans cumul, sauf mention » : c'est la brique qui dit combien de couches, 3 au plus). Ramolli (2), Nappé (3) et Attendri (2) se cumulent, comme le dit leur ligne du tableau 3.16.
- **Graine** : germe au début du prochain tour du poseur si la case est libre et qu'il reste une place de Commis ; sinon elle attend.
- **Commis** : Victuailles et dégâts × (1 + niveau / 120) ; joués par l'IA ; tombent avec leur artisan.
- **Mort** : tout ce que le combattant a posé disparaît, ses Commis tombent, ses états, bonus et boucliers sur les autres s'arrêtent (sauf la Fève).
- **Rangs** (règle générique, décision 9) : rang 2 au niveau du sort + 50, rang 3 au niveau du sort + 100, chacun plafonné à 200 (lecture littérale : tout sort est au rang 3 au niveau 200, le chef-d'œuvre dès son arrivée ; à faire valider) ; × 1,15 / × 1,30 sur dégâts, soins, boucliers, dans les poses, les `si` et les sorts du Commis qu'appelle le sort (avant le × (1 + niveau / 120) du Commis) ; rang 3 : relance − 1 du sort lancé. Le Coup d'outil monte de rang comme les autres (niveau 1 : rang 2 au niveau 51, rang 3 au niveau 101).
- **Addition** : écart de niveau mesuré sur le plus fort monstre ; Blé partagé (le reste va aux premiers servis) ; un tirage par objet et par monstre, les artisans essayant dans l'ordre de Ristourne décroissante (bonus de Commande compris) ; défaite : moitié de l'XP des monstres tombés, ni Blé ni objet ; abandon : rien (en groupe, rien pour celui qui a abandonné, les autres sont servis normalement).
- **Commande** : deux proposées (quatre en donjon : « deux Commandes en donjon » est à préciser par l'utilisateur) ; bonus de 25 à 100 % selon la difficulté et √(monstres / artisans), recalculé quand un allié rejoint ; sans choix de l'initiateur, la première proposée est prise au début ; contrôlée en direct ; « Sans sel » compte tout soin du camp (Pain de route compris) ; « Fait main » exige que le coup qui fait tomber vienne d'un sort d'emplacement 0 lancé par un artisan ; « Sur le plan de travail » ne compte que la marche.
- **Minuteur** : 45 s par tour, sans report ; `options.minuteur: false` le coupe, seul ou en brigade. Pas d'option « Minuteur strict » (rapport 3.5) : la décision 4 la rend sans objet.
- **Ouverture** : l'ordre est fixé au début du combat (3.4, inchangé par le contrat) ; un bonus d'Ouverture en combat ne change donc rien (le vérificateur le signale). L'Ouverture compte par l'équipement et l'Éclair (décision 5).
- **Camp vide** : un combat sans monstre ne commence pas (« Aucun monstre »).
- **Coups d'outil** (anciens outils de classe ; aujourd'hui, chaque outil du jeu a le sien) : tous s'appelaient « Coup d'outil », comme le nomme le contrat (§2) ; l'unicité des noms (§4) vaut pour les 16 emplacements de chaque classe. Le Couperet a le taux de coup de maître le plus haut (25 %) avec la fourchette maître habituelle (+ 25 %, partie 3.11). Le Sécateur (« 2 cases côte à côte ») a la même forme que le Saucisson (« ligne de 2 ») : la liste fermée des formes n'a pas de paire perpendiculaire à l'axe (à faire valider).

## 10. Constantes

`CONST` (`constantes.ts`) regroupe tout ce qui se règle : plafonds, Victuailles, Rideau, zones, Entame, Écrasement, retraits, états, rangs, Commandes, XP de groupe, adaptation des boss, Service du soir, sac. Les poids de l'IA sont dans `ia/valeur.ts` et `ia/placement.ts`.

## 11. L'IA

Une seule IA pour les monstres, les Commis et les artisans confiés à l'aide automatique ; elle ne voit que ce que voit son camp et passe par les mêmes actions que le joueur. Pour chaque couple (case atteignable, sort, case visée) elle estime une valeur en Victuailles : dégâts attendus (Conservation, coup de maître, mécanique du boss), chute certaine ou possible, états, soins, bonus, poussées, poses ; moins le danger de la case et la perte au Rideau. Elle joue le meilleur coup et recommence, puis se place.

- `comportement` règle la distance et la part de danger acceptée : `colle` (au contact), `tire` (à distance), `soutien` et `soigne` (près des siens), `embusque` (frappe et s'écarte), `invoque` (à l'abri), `fuit`, `immobile`. `priorite: 2` sur un sort : dès que possible.
- Les tours de passe-passe : `colle` et `embusque` bondissent, changent de place ou passent dans le dos pour rejoindre un ennemi, avant de frapper ; les autres s'en servent après, pour se mettre à l'abri (ou pour arriver à portée). On ramène un ami en danger, jamais celui qui tient son ennemi. Un tireur n'attire personne contre lui, sauf dans un piège ou sur une nappe de son camp.
- Les cases annoncées `danger` et les cases spéciales « danger… » sont évitées ; les cases `sur` sont recherchées.
- Un artisan de l'ordinateur mange sous 50 % de Victuailles, suit le conseil du boss (`conseilIA`) et respecte la Commande jusqu'à la manche 10 ; ensuite, gagner passe avant. Il connaît les éléments utiles à la mécanique (`attraits`), et il contourne un boss qu'on ne blesse pas de partout (`versLesBonsCotes`, d'après `modifierDegats`).
- Durée : médiane sous 15 ms, 95 % des tours sous 40 ms, à 4 contre 8, au niveau 200, sur 30 × 30 cases (testé).

## 12. Essayer

`npx vitest run tests/combat` : règles reprises de l'ancien moteur et ses essais adverses, comparaison des deux moteurs, combats au hasard entièrement joués par l'IA, boss, cartes du monde, et tout le contenu de `donnees/` (chaque monstre écrit joue trois combats entiers).
`npx tsx tests/combat/mesure-boss.ts <id> combats=30 v=… d=… soir=0` : victoires, durée et Victuailles restantes d'un boss, de 1 à 4 artisans.
