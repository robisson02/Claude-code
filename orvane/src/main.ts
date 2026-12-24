// Démarrage du jeu : la sauvegarde, l'interface, la toile, puis l'écran titre.
import { son } from './audio';
import { jeu } from './noyau/jeu';
import { bus } from './noyau/bus';
import { pluriel } from './noyau/textes';
import { Plateau } from './scenes/plateau';
import { Regie } from './scenes/regie';
import { ui } from './ui';
import { tenirRetour } from './ui/base/navigateur';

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
  tenirRetour(() => ui.retour(), () => {
    if (ui.ouvert() === 'titre') return true;
    const enCombat = document.documentElement.classList.contains('en-combat');
    const texte = !jeu.enregistre ? 'Cet appareil refuse d’enregistrer ta partie : si tu quittes, elle sera perdue. Exporte-la d’abord dans les Réglages.'
      : enCombat ? 'Ce combat ne sera pas gardé : tu te retrouveras juste avant.' : 'Ta partie est enregistrée : tu la reprendras où tu la laisses.';
    return ui.confirmer(texte, { titre: 'Quitter le jeu ?', oui: 'Quitter', non: 'Rester', danger: enCombat || !jeu.enregistre });
  });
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
