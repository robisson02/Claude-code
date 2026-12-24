// Le « Retour » du navigateur vaut celui du téléphone : il ferme ce qui est ouvert, et ne quitte le jeu que si on le lui confirme.

/** L'application a son propre Retour (MainActivity) : là-bas, il n'y a rien à retenir. */
const DANS_L_APPLI = 'appassets.androidplatform.net';

/**
 * Pose une page de plus dans l'historique : c'est elle que « Retour » quitte. `retour` : vrai si le jeu en a fait quelque chose.
 * `quitter` : ce que répond le joueur quand il n'y avait rien à fermer.
 */
export function tenirRetour(retour: () => boolean, quitter: () => boolean | Promise<boolean>): void {
  if (location.hostname === DANS_L_APPLI) return;
  let posee = false;
  try { posee = !!(history.state as { orvane?: boolean } | null)?.orvane; } catch { /* page cloisonnée : pas d'historique à elle */ return; }
  const poser = (): void => { if (posee) return; try { history.pushState({ orvane: true }, ''); posee = true; } catch { /* tant pis : Retour quittera */ } };
  // Au premier toucher seulement : les navigateurs sautent une page ajoutée sans que le joueur ait rien fait.
  addEventListener('pointerdown', poser, true);
  addEventListener('keydown', poser, true);
  addEventListener('popstate', () => {
    if (!posee) return;
    posee = false;
    if (retour()) return poser();
    void Promise.resolve(quitter()).then(oui => { if (oui) history.back(); else poser(); });
  });
}
