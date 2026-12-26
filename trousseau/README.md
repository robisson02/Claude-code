# Trousseau (Android)

Un clavier et un coffre dans la même application, pour un téléphone comme le Galaxy S24 (Android 11 au moins) :

- le clavier libre [HeliBoard](https://github.com/HeliBorg/HeliBoard), avec le correcteur français de [`correcteur/`](../correcteur/) ;
- un coffre chiffré qui garde mots de passe, cartes et adresses e-mail, et les écrit dans le champ ouvert après l'empreinte.

L'application n'a pas accès à Internet. Sa sauvegarde, chiffrée, est un fichier que l'appli Google Drive du téléphone envoie elle-même ; il
s'ouvre sur un ordinateur avec la réponse à une question et un mot de passe. Trousseau s'installe, puis se met à jour, toujours depuis la même adresse :
<https://github.com/robisson02/Claude-code/releases/download/trousseau/Trousseau.apk> (marche à suivre dans
[la page de la version](https://github.com/robisson02/Claude-code/releases/tag/trousseau)).

## Ce qu'il y a ici

Le code complet n'est pas dans ce dépôt : seulement ce qui change par rapport à une version figée de HeliBoard.

| Fichier | Rôle |
| --- | --- |
| `heliboard-version` | le commit de HeliBoard que Trousseau modifie |
| `heliboard.patch`, `ajouts/` | les fichiers de HeliBoard modifiés ; les fichiers nouveaux, aux mêmes chemins |
| `preparer.sh`, `regenerer.sh` | du dépôt vers un arbre de travail complet, et retour |
| `tester.sh`, `tests/` | les essais sur ordinateur |
| `essais/` | les essais sur téléphone simulé |
| `page/` | la page de la sauvegarde, celle qui s'ouvre sur un ordinateur, et ses essais dans de vrais navigateurs |
| `construire-apk.sh`, `publication/` | l'APK signé ; la clé, la comparaison avec la version publiée, la publication |
| `LICENSE`, `LICENCES.md` | GPL 3.0, et les licences de tout ce que l'application contient |

Dans l'arbre complet, sous `app/src/main/java/` :

| Paquet | Contenu |
| --- | --- |
| `fr.trousseau.coffre` | clés, chiffrement, fiches, empreinte, sauvegarde |
| `fr.trousseau.clavier` | les écrans de l'application |
| `helium314.keyboard.latin.coffre` | la touche Coffre, les propositions, l'écriture dans les champs |
| `fr.correcteurreel` | le correcteur français |

## Changer l'application

Il faut Linux (x86_64), un JDK 21 et le SDK Android (`ANDROID_HOME`), licences acceptées : Gradle télécharge le reste.

```sh
trousseau/preparer.sh      # le code complet dans trousseau/build/heliboard
# modifier, essayer
trousseau/regenerer.sh     # range les changements dans heliboard.patch et ajouts/
```

`preparer.sh` n'écrase jamais un changement qui n'est pas encore rangé ; `regenerer.sh` ne remplace rien avant d'avoir vérifié que
`preparer.sh` redonnera exactement le même code. `heliboard.patch` et `ajouts/` ne se modifient pas à la main.

Pour passer à une version plus récente de HeliBoard, à partir d'un arbre tout juste préparé :

```sh
cd trousseau/build/heliboard
git fetch --depth 1 https://github.com/HeliBorg/HeliBoard.git <commit>
git rebase --onto FETCH_HEAD HEAD~1      # en cas de conflit : le régler, puis « git rebase --continue »
git rev-parse FETCH_HEAD > ../../heliboard-version
../../regenerer.sh && ../../tester.sh
```

## Essayer

**Sur ordinateur** : `trousseau/tester.sh`, ou `trousseau/tester.sh --tests '*CoffreTest'`. Les essais du clavier passent par la
vraie bibliothèque native de HeliBoard, compilée pour l'ordinateur. `tests/exclus.init.gradle.kts` nomme les deux essais de HeliBoard
laissés de côté, et dit pourquoi.

**Sur téléphone simulé** : `essais/pilote.py` fait ce que ferait un doigt, empreinte comprise, et lit ce que l'écran affiche. Il demande une
machine Linux avec `/dev/kvm`.

```sh
trousseau/essais/telephone.sh 36                          # Android 16 ; 34 pour Android 14, 37.0 pour Android 17
trousseau/essais/construire.sh cible Cible.apk            # l'appli dont le pilote remplit les champs
python3 trousseau/essais/pilote.py --appli trousseau/build/Trousseau.apk --cible Cible.apk --sortie resultats
```

`--seulement a,b` ne joue que quelques scénarios ; la phrase sous le nom de chacun, dans `pilote.py`, dit ce qu'il vérifie. Quand un écran ou
un texte change, mettre à jour la table `REPERES`, en haut du même fichier. `outillage-essais.yml` surveille le pilote lui-même : il doit
réussir sur une fausse appli saine (`essais/faux/`) et voir les défauts qu'on y met exprès.

**La page de la sauvegarde** : `page/source.html`, dont `page/composer.py` fait `app/src/main/assets/sauvegarde.html`, polices comprises. Le
format du fichier est décrit en tête de `page/fabriquer.py`, qui en écrit un sans rien du code de l'application.

```sh
node trousseau/page/essayer.mjs exemple captures chrome firefox      # avec chromedriver et geckodriver dans PATH
```

Un changement de format rendrait illisibles les sauvegardes déjà faites : garder de quoi lire les anciennes, dans l'application **et** dans
la page. Celle-ci voyage avec les données, et une sauvegarde garde la page de la version qui l'a écrite.

## Construire l'APK chez soi

```sh
trousseau/publication/cle.sh creer ~/cle-essai            # une clé quelconque, une seule fois
SIGNATURE_DOSSIER=~/cle-essai trousseau/construire-apk.sh # trousseau/build/Trousseau.apk
```

Sans clé, le script s'arrête avant de compiler. Un APK signé ainsi ne s'installe pas par-dessus la version publiée, qui porte une autre clé.

## Publier

Envoyer un changement de `trousseau/` sur la branche principale suffit. `trousseau-apk.yml` lance les essais sur ordinateur et construit l'APK
signé, ouvre la page de la sauvegarde dans les navigateurs de Windows, de Linux et de macOS (si GitHub a un Mac libre), joue `pilote.py` avec
ce fichier sur Android 14, 16 et 17 (mise à jour depuis la version publiée comprise), puis publie **ce même fichier**, si tout a réussi. Une
autre branche fait la même chose sans publier. Captures d'écran, journaux et `mapping.txt` (pour lire un rapport de plantage) restent attachés
à l'exécution, 30 et 90 jours.

La version publiée n'est jamais sans fichier : le nouveau est envoyé et relu sous un autre nom, puis les deux noms sont échangés. Si la machine
de GitHub s'éteignait pendant cette seconde-là, l'adresse ne répondrait plus jusqu'à la publication suivante, qui commence par remettre
l'ancien. Ne pas activer les versions immuables (« immutable releases ») : le fichier ne pourrait plus être remplacé.

### Le numéro de version

`versionCode` est le numéro d'exécution de `trousseau-apk.yml` ; Android refuse une mise à jour dont le numéro recule. Relancer une vieille
exécution est donc refusé avant de publier. Le compteur repart de 1 si ce fichier est renommé ou si le dépôt est recréé : ajouter alors, au début
des travaux `apk` et `publier`, `echo "VERSION=$((GITHUB_RUN_NUMBER + 1000))" >> "$GITHUB_ENV"`, avec un nombre plus grand que le dernier publié.

## La clé de signature

Le téléphone n'accepte une mise à jour que signée par la même clé que la version installée. Cette clé est fabriquée par la première exécution de
`trousseau-apk.yml` et n'existe qu'à un endroit : le cache des Actions de ce dépôt (`cle-signature-trousseau-v1`). Personne n'a rien à faire, mais
**si elle disparaît, elle est perdue pour de bon**. Ce qui la ferait disparaître :

- sept jours sans lecture : `trousseau-cle-entretien.yml` la relit tous les trois jours, et échoue si elle manque (GitHub prévient par e-mail) ;
- soixante jours sans activité dans le dépôt, car GitHub arrête alors les travaux à heure fixe. L'entretien se réactive à chaque passage, mais
  GitHub ne dit nulle part que cela suffit : après deux mois de calme, vérifier dans l'onglet Actions qu'il tourne toujours ;
- plus de 10 Go de caches : GitHub efface d'abord les moins lus. `trousseau-apk.yml` n'en crée donc aucun autre ;
- une autre branche principale, ou la même renommée : une branche ne voit que ses propres caches et ceux de la branche principale.

Les accidents possibles, et ce qui arrive :

| Accident | Suite |
| --- | --- |
| exécution annulée entre la création de la clé et son rangement, ou pendant ; rangement raté, que GitHub signale à peine | on ne signe qu'avec une clé **relue** dans le cache : rien n'est signé, l'exécution échoue, la suivante crée une autre clé (attendre un peu si GitHub croit encore le premier rangement en cours) |
| deux premières exécutions en même temps | la seconde annule la première ; et GitHub ne garde que le premier rangement, donc les deux signeraient avec la même clé |
| première exécution sur une autre branche que la principale | refusée : la clé y resterait invisible des autres |
| clé disparue, rien de publié | une nouvelle clé, sans conséquence |
| clé disparue, une version publiée | arrêt avant de compiler, avec l'explication ; jamais de seconde clé |
| cache ou GitHub en panne | arrêt ; relancer plus tard |
| clé présente mais illisible | arrêt ; un cache ne se réécrit pas, il faut l'effacer (Actions › Caches) et suivre « Si la clé est perdue » |

**Le cache n'est pas un coffre.** Tout travail lancé dans ce dépôt peut le lire, y compris celui d'une pull request venue d'ailleurs, dès qu'on
l'autorise à tourner. Dans Settings › Actions › General, choisir « Require approval for all external contributors », et ne jamais approuver une
pull request sans avoir lu ce qu'elle change. La clé seule ne permet pas de publier ici, mais une fausse mise à jour signée avec elle
s'installerait sur le téléphone si la personne la téléchargeait.

### Si la clé est perdue

L'application installée continue de marcher, mais ne peut plus être mise à jour. Une fois sûr de la perte (l'entretien, relancé, échoue encore) :

1. Sur le téléphone, d'abord : Sauvegarde, l'activer si ce n'est pas fait, attendre « À jour », et l'ouvrir une fois sur un ordinateur.
   Le fichier survit à la désinstallation.
2. Sur GitHub, supprimer la version « Trousseau » et son étiquette `trousseau`. C'est ce qui autorise une nouvelle clé.
3. Actions › APK de Trousseau › Run workflow, sur la branche principale. L'adresse ne répond pas tant que ce n'est pas fini.
4. Sur le téléphone : désinstaller Trousseau, installer la nouvelle version, puis « Restaurer une sauvegarde ».

## Limites

- **Copie du dépôt (fork)** : elle a son propre cache, donc sa propre clé. Son APK ne remplace pas celui d'ici, ni l'inverse. Pour publier une
  version à part, changer aussi `applicationId`.
- **Vérification des développeurs par Google** : à partir de janvier 2027, progressivement, Android compliquera l'installation *et la mise à
  jour* des applications dont le développeur ne s'est pas déclaré. Un [compte gratuit à distribution limitée][limitee] suffit jusqu'à
  50 téléphones ; seule la personne peut l'ouvrir.
- **Téléphone simulé** : ni l'habillage de Samsung, ni ses champs, ni un vrai capteur d'empreinte ne s'y essaient.

[limitee]: https://developer.android.com/developer-verification/guides/limited-distribution
