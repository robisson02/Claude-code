# Carnet de bébé

Petite appli web pour noter les tétées (sein gauche ou droit), les couches (pipi, caca) et la température de bébé,
synchronisée entre les téléphones des deux parents. Elle s'ajoute à l'écran d'accueil sur iPhone et Android, et un
widget iPhone « dernier sein » est disponible via l'appli Scriptable.

## Comment ça marche

- `public/index.html` : toute l'appli (une seule page, sans dépendance).
- `netlify/functions/api.mts` : la fonction Netlify qui répond sur `/api/*`.
- `server/core.mts` : la logique du carnet, indépendante de Netlify (testée avec un magasin en mémoire).
- Les données sont dans Netlify Blobs (magasin `carnet-bebe`), un objet par événement : `e/<jour>/<id>`.
- Le fichier `netlify.toml` à la racine du dépôt indique à Netlify de construire ce dossier.

## Le lien secret

Le carnet appartient à la première personne qui touche « Créer le carnet » : l'appli fabrique une clé au hasard et le
serveur n'en garde que l'empreinte. La clé est dans le lien (`/?k=…`) : toute personne qui a ce lien peut lire et
modifier le carnet, et personne d'autre. Le lien se retrouve dans l'appli, bouton « Partager ».

Pour repartir de zéro (clé perdue), supprimer le magasin `carnet-bebe` dans Netlify (Data & Storage > Blobs).

## Essayer en local

```sh
npm install
npm test        # tests du serveur
npm run dev     # http://localhost:8788, données en mémoire
```

## Limites connues

- Il faut du réseau pour noter : pas de mode hors ligne.
- Les téléphones se mettent à jour toutes les 15 secondes quand l'appli est ouverte.
- Le widget Scriptable est rafraîchi par iOS, parfois avec quelques minutes de retard.
