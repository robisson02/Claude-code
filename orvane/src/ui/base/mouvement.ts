// Deux réglages qui changent toute la page : « Animations » et « Taille du texte ». Les styles n'en lisent que deux classes.
import { bus } from '../../noyau/bus';
import { jeu } from '../../noyau/jeu';
import { surPanneau } from '../panneaux';

/**
 * `calme` : moins de mouvement. Le choix du joueur l'emporte, et « Auto » suit l'appareil, même s'il change en cours de partie ;
 * c'est cette classe, et elle seule, que lisent les styles, les panneaux et les effets du terrain.
 * `textes-grands` : la taille de base de la page, dont dépendent toutes les autres.
 */
export function suivreReglages(): void {
  const appareil = matchMedia('(prefers-reduced-motion: reduce)'), page = document.documentElement.classList;
  const poser = () => {
    const o = jeu.charge ? jeu.compte.options : null, animations = o?.animationsReduites ?? 'systeme';
    page.toggle('calme', animations === 'systeme' ? appareil.matches : animations);
    page.toggle('textes-grands', o?.tailleTexte === 'grande');
  };
  appareil.addEventListener('change', poser);
  bus.sur('compte:change', poser);
  // Le compte peut n'être chargé qu'après le montage, sans signal : le titre, premier panneau ouvert, fait relire le réglage.
  surPanneau(poser);
  poser();
}
