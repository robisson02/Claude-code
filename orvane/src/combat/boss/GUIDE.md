# Écrire une mécanique de boss

Un boss, c'est une **fiche** (`BossDef` : chiffres, sorts, gardes, phases, défis) et un **module** `src/combat/boss/<id>.ts` : ce que les
briques de sorts ne savent pas faire. L'IA générique joue déjà ses sorts ; le module ajoute la règle qui rend le combat différent.

Deux modèles à copier : `vivaloup.ts` (déguisement, figurants, action d'artisan, attaque annoncée, renforts) et `lezard-prix.ts` (cases
spéciales, murets, paliers et phases, leurres, face et dos, annonce « à l'abri »).

## 1. Marche à suivre

1. Lire la mécanique : `ancien/monde.json` (champ `mecanique` de l'Enseigne) et `docs/casting/<zone>.json` (`boss`, `invites` = les
   monstres que vous pouvez invoquer, `donjon.defis`). Garder **deux ou trois règles fortes**, pas huit.
2. Copier le squelette du §2 dans `<id>.ts`. L'`id` du module est `BossDef.mecanique` (en général l'id du boss).
3. L'inscrire dans `boss/index.ts` : un `import` et un nom dans `modules()`. Rien d'autre à brancher.
4. Écrire sa fiche, la vraie, dans `docs/boss/<id>.json` (modèle : `docs/boss/vivaloup.json`) : les essais et le montage de la zone la lisent. Puis
   `tests/combat/boss-<id>.test.ts`.
5. Mesurer (§8), régler, relire « Avant de rendre » (fin du §8).

`boss/index.ts` est partagé : n'y ajouter que vos lignes, sans jamais réécrire le fichier entier.

## 2. Squelette

```ts
// Le Truc-Muche (Zone, « Donjon ») : deux phrases. Puis chaque règle en une phrase, les fiches attendues, les clés de défis.
import type { ContexteBoss, MecaniqueBoss } from '../types';
import { annonceDue, artisans, defi, frapperCases, memoireDe, plusProche } from './outils';

const COUP = { chaque: 3, puissance: 1.2 };          // tous les réglages en tête, avec leur unité

interface Memoire { touches: number }                // du JSON, rien d'autre
const memoire = (ctx: ContexteBoss) => memoireDe<Memoire>(ctx, { touches: 0 });

export const trucMuche: MecaniqueBoss = {
  id: 'truc-muche',
  preparer(ctx) {
    memoire(ctx);
    defi(ctx, 'sans-bobo', true);                    // un défi « sans… » part réussi
    ctx.actions.consigne('Une phrase : ce que le joueur doit faire.');
  },
  debutManche(ctx) {
    const { actions, boss, etat } = ctx, due = annonceDue(ctx, 'coup');
    if (due) {                                       // annoncé la manche d'avant, exécuté maintenant
      actions.effet('coup', { de: boss.case!, vers: due.cases, texte: 'Boum !' });
      if (frapperCases(ctx, due.cases, COUP.puissance, 'T', { raison: 'Gros coup' }).length) defi(ctx, 'sans-bobo', false);
    }
    const cible = etat.manche % COUP.chaque === 0 ? plusProche(artisans(ctx), boss.case!) : null;
    if (cible) actions.annoncer({ id: 'coup', texte: 'Il lève la patte : quittez ces cases.', type: 'danger', dansTours: 1, cases: ctx.casesDe({ forme: 'rond', taille: 1 }, cible.case!) });
  }
};
```

## 3. Les crochets

Tous sont facultatifs. **Vivant** : `ctx.actions` agit. **Muet** : ses actions ne font rien, car le crochet sert aussi aux aperçus et aux
calculs de l'IA, des centaines de fois par tour : il lit et répond, il n'écrit **jamais** dans la mémoire.

| Crochet | Quand | |
|---|---|---|
| `preparer(ctx)` | Mise en place : monstres posés, artisans pas encore. Rien n'est montré, tout est déjà là quand l'écran s'ouvre. | vivant |
| `debutManche(ctx)` | Avant le premier tour de chaque manche, la 1re comprise. **La place des attaques annoncées.** | vivant |
| `debutTour(ctx, c)` / `finTour(ctx, c)` | Le tour de n'importe qui : tester `c.id === ctx.boss.id`. Au début, ses CM et Pas sont déjà comptés. | vivant |
| `jouer(ctx)` | Le tour du boss. `true` : il est joué en entier. `false` : l'IA générique continue avec ce qui lui reste. | vivant |
| `modifierDegats(ctx, infos)` | Avant chaque perte de Victuailles, pour toute cible. Rendre un nombre, ou `{ valeur, raison }` : la raison s'affiche, aperçu compris. | **muet** |
| `apresDegats(ctx, infos)` | Après, même à 0. En plus : `perdu`, `avant` (valeur avant le module), `ou` (sa case). `!infos.cible.vivant` : ce coup l'a fait tomber. | vivant |
| `avantChute(ctx, c)` | Il va tomber. Rendre `'annuler'` : il reste à 1 Victuaille, à vous de le soigner. | vivant |
| `apresChute(ctx, c, par, ou)` | Tombé (sa case est déjà `null`, d'où `ou`). Appelé **avant** `apresDegats`. Aussi pour le boss : dernier moment pour ranger et noter les défis. | vivant |
| `apresDeplacement(ctx, c, chemin)` | Marche, poussée, bond, téléportation : cases foulées, la dernière est la sienne. | vivant |
| `apresSort(ctx, { lanceur, sort, case, depuis, zone, maitre })` | Un sort est parti, de n'importe qui, même dans le vide. | vivant |
| `actionsJoueur(ctx, artisan)` | Les boutons propres au combat. Toujours les lister : `disponible: false` et une `raison` pour les griser. | **muet** |
| `agir(ctx, artisan, id)` | Bouton pressé, CM déjà payés. `{ ok: true, evenements: [] }`, ou `{ ok: false, raison }` (CM rendus) **avant** d'avoir rien changé. | vivant |
| `conseilIA(ctx, artisan)` | L'id de l'action qu'un artisan joué par l'ordinateur devrait prendre, ou `null`. | **muet** |
| `attraits(ctx, artisan, sort)` | Si un élément sert la mécanique : les cases où ce sort est utile à l'ordinateur, et combien (`valeur: 1` = un coup ordinaire ; `une: true` : plusieurs cases touchées ne comptent qu'une fois ; `case: null` : n'importe où ; `depuis: case => …` : seulement si le sort part d'une case qui convient, de côté par exemple). `estDe(sort, 'F')` et `blesseEn(sort, 'F')` disent si le sort est de cet élément, ou s'il blesse avec. | **muet** |
| `demain(ctx)` | Si le boss annonce son trajet : `attendu(case, sens?)`, la case où il sera quand l'artisan qui joue rejouera (et de quel côté il regardera, si cela change ce qu'il encaisse) ; `null` sinon. L'ordinateur y pose ses fournées et ses pièges, au lieu de viser une place vide. | **muet** |

Le contexte donne aussi `etat` (à lire), `boss`, `memoire`, `alea` (le seul hasard permis), `vivants(camp)`, `distance`, `libre(case)` et
`casesDe({ forme, taille }, centre, orientation?)` : `case croix rond anneau ligne travers cone demi-rond carre terrain`.

## 4. Agir

**`ctx.actions`** (chacune émet ses événements ; impossible = sans effet, jamais d'erreur) :

- `degats(id, valeur, element, { puissance: true, raison })` : avec `puissance`, `valeur` est un multiple du coup de référence (1 = un coup
  normal, 1,5 = gros, 2 = évitable et annoncé). **Toujours en `puissance`** : cela suit niveau, brigade et Service du soir.
- `soin(id, valeur, raison?)` : en Victuailles ; `pourcent(c, 5)` fait 5 % de son maximum.
- `etat(id, etat, tours, couches?)`, `retirerEtat`, `retrait(id, 'cm' | 'pas', n)` (hors de son tour, le retrait attend le suivant).
- `invoquer(monstre, case, { nom?, victuailles?, niveau? })` rend l'id, ou `null` (14 monstres debout au plus). Sans XP ni butin.
- `retirer(id, texte)` : il s'en va, sans tomber. `deplacer(id, chemin)` · `teleporter(id, case)` · `pousser(id, direction, cases)`.
- `poserCase(case, { aspect, texte, tours, cases?, effets?, declenche?, touche?, bloque? })` rend un id pour `retirerCase`. `tours: 0` =
  permanente. Plusieurs cases = un seul objet avec `cases`. `effets` : des briques de sorts, en `puissance`. Un `aspect` qui commence par
  `danger` (« danger:parking ») est évité par les alliés de l'ordinateur même sans `effets`.
- `terrain(case, 'sol' | 'plein' | 'vide')` : une case occupée ne se transforme pas. Pour l'eau qui monte : `noyer` / `assecher`.
- `annoncer({ id, texte, cases, type, dansTours })`, `type` : `danger` (à quitter), `sur` (seules sûres), `cible`, `info`. **L'IA des
  artisans obéit** à `danger` et `sur` : une attaque non annoncée ainsi touchera toujours les alliés de l'ordinateur.
- `jauge({ id, nom, valeur, max, couleur, texte })` (même id = remplacée, `max: 0` = enlevée), `consigne(texte)`, `phase(n)` (bannière de
  la fiche), `effet(nom, { de?, vers?, texte? })` : l'animation et le mot affiché. Un nom nouveau reçoit sa scène dans
  `src/rendu/fx/boss-gestes.ts` et son bruit dans `src/audio/evenements.ts` (`A_PART`), sauf si un de ses mots les donne déjà : deux tests le vérifient.

**`outils.ts`** (chaque fonction y est décrite) : `memoireDe defi` · `debout aEtat artisans parBrigade plusProche part pourcent` ·
`voisines terrainEn contient cote dirVers ligne autour espacer marche` · `meilleurChemin approcher fuir` · `noyer assecher` · `annonceDue
retirerAnnonce paliersPasses` · `donnerSort retirerSort lancerSort volerObjet donnerObjet nettoyer changerDeCamp` · `deguiser demasquer
interet horsJeu enJeu` · `bonus bouclier regarder frapperCases degager`.
Un boss qui parcourt un chemin écrit d'avance appelle `degager(ctx, chemin)` juste avant `deplacer` : les combattants sont posés à côté, les Ustensiles
sont écrasés. Sans cela, le premier Ustensile posé sur sa route l'arrête pour de bon.

États utiles : `etourdi` (tour sauté), `invulnerable`, `silence` (plus que le Coup d'outil), `aveugle` (Rayon 2), `enracine`, `plante` (ne se
pousse pas), `pesant` (ni bond ni échange), `derobe` (invisible), `marque` (+10 % reçus, visé d'abord), `brule` (¼ de coup par tour et couche).

## 5. Un bon combat

- **Tout ce qui fait mal se voit un tour avant** : annonce, consigne, jauge. Le joueur doit pouvoir dire pourquoi il a perdu.
- **Une réponse pour toutes les classes.** Un élément peut aider (« la Flambée décolle »), jamais être obligatoire : prévoir une action
  d'artisan, un déplacement ou l'attente. Les défis de casting « sans Flambée » doivent rester faisables.
- **Jouable seul** : rien qui exige deux personnes. `parBrigade(ctx, [1, 2, 2, 3])` règle un nombre selon la brigade.
- **Pas de tour perdu deux fois de suite** pour un même artisan (étourdi, avalé, gelé), et jamais de mort sans tour pour réagir.
- Un compte à rebours pour chaque règle périodique : 3 ou 4 manches entre deux gros coups. Un combat dure 8 à 15 manches.
- Textes : phrases courtes, drôles, au présent ; vocabulaire du jeu (Victuailles, CM, Pas, artisan) ; jamais de vraie marque.

## 6. Pièges

1. **Aucune variable de module** : deux combats peuvent tourner, et la partie se reprend depuis du JSON. Tout dans `memoire(ctx)` : nombres,
   textes, listes, objets simples ; ni `Map`, ni `Set`, ni `undefined`, ni combattant (gardez son **id**, puis `debout(ctx, id)`).
2. Ni `Math.random`, ni `Date`. `ctx.alea.entier/choix/chance/melange`, et **jamais** dans un crochet muet.
3. `case` est `null` dès qu'il tombe : relire `debout(ctx, id)` après chaque dégât. Copier une liste avant de la parcourir si on en retire.
4. `degats` appelé depuis `apresDegats` rappelle `apresDegats` : tester la cible (et la source) d'abord. Le moteur coupe à 12 niveaux.
5. Le boss tombe : après son `apresChute` (et l'`apresDegats` du même coup), plus aucun crochet n'est appelé. Y retirer les renforts qui
   dépendent de lui, sinon le combat continue jusqu'au dernier monstre.
6. Un figurant (mouton, cocon, tas) : `horsJeu(ctx, id)` pour qu'il ne prenne pas de tour et `interet(ctx, id, n)` pour l'IA alliée : 1
   normal, 0 sans intérêt, négatif à éviter, 2 à viser d'abord.
7. Une salle peut être petite, trouée ou pleine de murs : `autour`, `espacer`, `invoquer` peuvent rendre moins que demandé, ou rien.
8. Une fiche de monstre absente donne un renfort de secours et un avertissement : `e.avertissements` doit être vide dans les essais.
9. Défis : `defi(ctx, cle, booléen)` et, dans la fiche, `condition: { type: 'mecanique', cle }`. Déjà tenus par le moteur : `sans-pain`,
   `sans-element`, `manches`, `sans-tomber`, `brigade`, `niveau`, `commande`.
10. L'écran affiche `combat.vuePour`, qui cache `memoire` et les masques : ce que le joueur doit savoir passe par jauge, consigne ou annonce.

## 7. Recettes

| Besoin | Comment |
|---|---|
| Œuf, cocon, spore à écraser à temps | `invoquer` + `horsJeu` + `interet 2` ; mémoire `{ id, reste }` décomptée en `debutManche` ; à 0 : `retirer`, puis `invoquer` l'adulte sur sa case. |
| Coup spécial en ligne, charge jusqu'au mur | Annoncer `ligne(ctx, boss.case, dir, 20)` ; à l'échéance `frapperCases`, puis `deplacer` ; si le mur est au bout et personne touché : `etat(boss, 'etourdi', 1)`. Casser un obstacle : `terrain(c, 'sol')`. |
| Bouclier total, faiblesse, « zones seulement », face et dos | `modifierDegats` : tester `infos.zone`, `infos.element`, `cote(source.case, cible)` ; rendre `{ valeur: 0, raison }`. |
| Renvoyer les sorts | `apresDegats` : `sort` non nul, `valeur === 0`, `avant > 0` → `degats(source.id, Math.round(avant / 2), …)`. |
| Partager ses dégâts avec sa meute | `modifierDegats` divise par `n + 1` ; `apresDegats` (cible = boss) inflige la part aux `n` autres. |
| Jauge de colère, couches, bouchons | Compter en `apresDegats`, `jauge`, puis à plein `phase(n)` ou une annonce. Couches : une seule fonction `modifierDegats` qui lit la couche courante. |
| Repousse, têtes qui doublent « sauf Flambée » | `avantChute` → soin + `'annuler'` ; ou `apresDegats` avec `!cible.vivant` et `element !== 'F'` → deux `invoquer` en `ou`. |
| Monstre vaincu qui revient, greffe d'un sort | `apresChute(c, par, ou)` : `invoquer(c.monstre, ou, { victuailles: 0.5, nom })` ; `donnerSort(ctx, boss.id, c.sorts[0])` puis `retirerSort`. Ne pas ranimer un ranimé : garder les ids. |
| Marée, îles qui coulent, pont fragile | Choisir les cases basses en `preparer`, les annoncer, puis `noyer(ctx, cases, { puissance })`, qui ne coupe jamais la salle ; `assecher` ce qu'il a rendu. |
| Cases mortes « parking », boutique, soldes | `poserCase` avec `cases` ; en `debutTour` et `apresDeplacement`, `etat(c.id, 'silence', 1)` ou `retirerEtat`. |
| Brume, tempête | `etat(id, 'aveugle', 1)` à tous en `debutManche`, annoncée une manche avant ; `apresSort` avec `sort.element === 'F'` la dissipe. |
| S'enterrer, plonger | `etat(boss, 'derobe', 2)` + `'invulnerable'` ; annoncer les cases de sortie ; `teleporter` sur la première libre, `retirerEtat`. |
| Aspirer, forcer 2 pas, crier | `approcher(ctx, id, boss.case, 3)` ou `fuir(ctx, id, [boss.case], 2)` : sans dégâts. `pousser` fait des dégâts contre un mur. |
| Bandes, tampon, points, dettes | Mémoire `{ [idArtisan]: n }` ; à 3 : `etat`, ou ramener dans `apresDeplacement`. Une action d'artisan au contact pour les enlever. |
| Répéter un sort est puni | `apresSort` : comparer `sort.id` au dernier de ce lanceur en mémoire. |
| Objet à ramasser, carte à se passer, tas à fouiller | `poserCase` ; `apresDeplacement` : `contient(chemin, case)` → `retirerCase` et l'effet. « Passer », « Fouiller » : une action d'artisan. Les monstres courent dessus par `approcher` dans leur `debutTour`. |
| Vol dans le sac ou de Blé | `volerObjet` / `donnerObjet` (le vrai sac n'est pas touché) ; Blé : `memoire.bleVole = { [idArtisan]: n }`, retiré de l'Addition tant qu'il n'est pas rendu. |
| Levier, volets, « se boucher les oreilles » | `actionsJoueur` + `agir` + `conseilIA`, au contact d'une case notée en mémoire. |
| Vœu, contrat, bonus puis malus | Action à la manche 1 ; `bonus(ctx, id, 'degatsPct', 40, 4)` ; mémoire de la fin, puis `bonus(…, -40, 2)` en `debutManche`. |
| Tout nettoyer | `for (const c of [...ctx.vivants('artisans'), ...ctx.vivants('monstres')]) nettoyer(ctx, c.id)`. |
| Changer de camp | `changerDeCamp(ctx, id, 'artisans')` : l'ordinateur le joue, la victoire ne l'attend pas. |
| Gel qui se propage | `etat(id, 'etourdi', 1)` + mémoire ; `apresDegats` d'élément `F` → `retirerEtat`. |
| Avaler un artisan | Creuser à l'écart une poche fermée (`terrain(c, 'sol')` sur 9 cases pleines) dès `preparer` ; `teleporter` dedans avec 2 ou 3 cibles faciles ; le ressortir dès qu'elles tombent, ou après 2 tours. |
| Attaque choisie d'avance, cycle fixe | Tirer ou avancer l'index **au moment de l'annonce**, le garder en mémoire, l'exécuter à l'échéance. |
| Le tour dure moins longtemps | `ctx.etat.minuteur.duree = Math.max(20, …)` (secondes). |
| Fuite du boss | `jouer` : `fuir(…)` puis `return true`. |

## 8. Essayer, mesurer

```ts
const e = combatDeBoss(FICHE, 3, { graine: 7 });       // brigade.ts : 1 à 4 artisans de son niveau, joués par l'ordinateur
jouer(e, { surveiller: x => verifierEtat(x) });        // fiches.ts : jusqu'à la fin, état contrôlé à chaque tour
```

Essais attendus (voir `boss-lezard-prix.test.ts`) : chaque règle, une fois avec et une fois sans la parade ; annonce puis échéance ; aperçu
égal au coup pour `modifierDegats` ; défis réussis et ratés ; 1 à 4 artisans × 6 graines sans avertissement ; reprise depuis le JSON identique.

`npx tsx tests/combat/mesure-boss.ts <id> combats=30 v=6 d=1.6` donne victoires, manches et Victuailles restantes ; `v` et `d` remplacent les
multiplicateurs de la fiche. Ce premier essai dit si la mécanique tourne. Le vrai réglage se fait dans le jeu, avec un artisan habillé comme
celui que l'histoire amène : `npm run simuler -- --zone <pays> --boss --equipement courant --niveau <entrée du pays + 2> --combats 32`, et
`--force 0.8/0.9` pour essayer d'autres Victuailles et d'autres dégâts sans toucher à la fiche. À viser, seul, toutes classes confondues : **au
plus 10 % de défaites**, 40 à 70 % de Victuailles perdues, 8 à 15 manches (20 pour les deux derniers boss), et aucune classe qui perd trois
fois sur quatre. Un boss qui se soigne ou se protège demande un `v` plus bas. Dès la manche 20, l'heure de pointe (`CONST.HEURE_DE_POINTE`)
renforce tous les coups : un combat qui la voit souvent est trop long. Régler d'abord `v` (durée), puis `d` (danger), enfin les `gardes` pour
les brigades de 3 et 4. Le moteur adapte déjà le boss au nombre d'artisans (Victuailles × 0,45 / 0,7 / 0,85 / 1 ;
dégâts × 0,45 / 0,75 / 1 / 1,25) : règle-le seul, puis vérifie à quatre. `soir=1` à `soir=3` :
le Service du soir, fait pour une brigade plus forte que le boss ; perdre à niveau égal y est normal.

Deux essais prennent chaque boss tout seuls dès que sa fiche existe : `contenu-reel` (1 à 4 artisans jusqu'au bout, sans avertissement, reprise
depuis le JSON) et `textes` (typographie, accents, mots d'un autre jeu, vraies marques).

**Avant de rendre** : `npx tsc --noEmit` · `npx vitest run tests/combat/boss-<id>.test.ts tests/combat/contenu-reel.test.ts
tests/combat/textes.test.ts` · aucune variable de module · tout est annoncé ·
seul et à quatre · une consigne qui dit quoi faire · les fiches attendues et les clés de défis sont écrites en tête du module.
