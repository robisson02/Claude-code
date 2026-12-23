// Le réglage « Animations » : le choix du joueur l'emporte, et « Auto » suit l'appareil, même s'il change en cours de partie.
import { bus } from '../../noyau/bus';
import { jeu } from '../../noyau/jeu';
import { surPanneau } from '../panneaux';

/** Tient à jour la classe « calme » de la page : c'est elle que lisent les styles et mouvementReduit(). */
export function suivreMouvement(): void {
  const appareil = matchMedia('(prefers-reduced-motion: reduce)');
  const poser = () => { const o = jeu.charge ? jeu.compte.options.animationsReduites : 'systeme'; document.documentElement.classList.toggle('calme', o === 'systeme' ? appareil.matches : o); };
  appareil.addEventListener('change', poser);
  bus.sur('compte:change', poser);
  // Le compte peut n'être chargé qu'après le montage, sans signal : le titre, premier panneau ouvert, fait relire le réglage.
  surPanneau(poser);
  poser();
}
