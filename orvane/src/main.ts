// Démarrage du jeu : la sauvegarde, l'interface, la toile, puis l'écran titre.
import { son } from './audio';
import { jeu } from './noyau/jeu';
import { bus } from './noyau/bus';
import { pluriel } from './noyau/textes';
import { Plateau } from './scenes/plateau';
import { Regie } from './scenes/regie';
import { ui } from './ui';

const plateau = new Plateau();

async function demarrer(): Promise<void> {
  const reparations = jeu.charger();
  ui.monter(document.getElementById('interface')!);
  // Les navigateurs n'autorisent le son qu'après un premier geste
  son.debloquer();
  await plateau.monter('terrain');
  const regie = new Regie(plateau);
  Object.assign(window, { __orvane: { jeu, ui, son, bus, plateau, regie } });
  // Touche « retour » du téléphone : vrai si le jeu en a fait quelque chose
  Object.assign(window, { __orvaneRetour: (): boolean => ui.retour() });
  document.addEventListener('visibilitychange', () => { if (document.hidden && jeu.charge) jeu.sauver(); });
  addEventListener('pagehide', () => { if (jeu.charge) jeu.sauver(); });
  await regie.titre();
  // Ce qui a changé dans la partie depuis la dernière fois, en toutes lettres
  const plus = reparations.length - 6;
  if (plus > -6) void ui.lire('Du nouveau dans ta partie', [...reparations.slice(0, 6), ...(plus > 0 ? [`… et ${pluriel(plus, 'autre petite chose', 'autres petites choses')}.`] : [])].join('\n'), 'Compris');
}
demarrer().catch(e => {
  console.error('[démarrage]', e);
  const p = document.createElement('p');
  p.className = 'panne'; p.textContent = 'Le four ne s’allume pas : ce téléphone ou ce navigateur ne sait pas afficher le jeu. Essaie avec une version récente de Chrome, Firefox ou Safari.';
  document.getElementById('interface')?.append(p);
});
