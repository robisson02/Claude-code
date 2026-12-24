# Orvane

Un jeu de rôle tactique au tour par tour, jouable d'une main sur téléphone, dans l'univers de La Place des Artisans.
Huit métiers de bouche comme classes, 27 pays gourmands, et des boss qui se moquent de la grande distribution.
Projet personnel, sans but de distribution.

## Jouer

- **Android** : télécharger `Orvane.apk` dans la version « orvane » des Releases du dépôt, l'ouvrir, autoriser l'installation.
  Si Android refuse parce qu'une ancienne version est installée, désinstaller l'ancienne d'abord.
- Le jeu marche sans internet. La partie s'enregistre dans l'appareil ; Plus › Réglages › Ta partie permet de l'exporter vers un autre.

En deux phrases : on touche le sol pour marcher, un habitant pour lui parler, un groupe de monstres pour l'affronter.
En combat, on touche un sort puis une case bleue ; le gros bouton « Fin du tour » passe la main. La première quête apprend tout le reste.

## Travailler dessus

```
npm ci
npm run dev        # le jeu, avec rechargement
npm run types      # vérification des types
npm run valider    # vérification du contenu (0 faute attendue)
npm test           # tous les essais automatiques
npm run build      # la page finale, dans dist/
```

| Dossier | Contenu |
|---|---|
| `src/combat` | règles des combats, sorts, intelligence des monstres, boss |
| `src/monde` | cartes (dessinées par calcul, toujours identiques), chemins, groupes, récoltes |
| `src/systeme` | niveaux, équipement, métiers, quêtes, donjons, commerce, sauvegarde |
| `src/rendu` | sol, décors, personnages, effets, ciel (Phaser 4) |
| `src/ui` | écrans et panneaux |
| `src/audio` | musiques et bruitages |
| `donnees` | tout le contenu : `fiches/` s'écrit à la main, `zones/` en est tiré par `npm run monter -- <pays>` |
| `outils` | montage et vérification du contenu, simulations, découpe des images (`outils/art`) |
| `docs` | `BIBLE.md` (le jeu), `ARCHITECTURE.md` (le code), `CONTENU.md` (écrire un pays) |
| `android` | l'application Android |
| `ancien` | le premier prototype, gardé pour mémoire |

## Sortir une version

Changer le numéro dans `VERSION` et pousser : GitHub vérifie tout, construit l'APK et remplace celui des Releases.
