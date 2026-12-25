// Le guide : ce que dit la boussole de quête, en mots et en image. La carte sait où c'est, et comment y aller.
import { D } from '../donnees';
import { decorNomme } from '../monde/decors';
import { dansLaPhrase, deQui } from '../noyau/textes';
import { iconeDecor, iconeObjet, iconeUi, portraitMonstre, portraitPnj } from '../rendu/icones';
import type { Cap } from '../types/api';

const ROND = 46;
/** La cible si elle est sur cette carte, sinon la prochaine carte sur le chemin. Sur une piste de Tresses d'or : le décor à reconnaître, même s'il est plus loin. */
export function motDuCap({ cible, route }: Cap): string {
  if (cible.decor) return decorNomme(cible.decor)?.nom ?? 'Un drôle de décor';
  if (route?.four) return 'Le Four banal';
  if (route) return `Vers ${dansLaPhrase(D.carte(route.vers).carte.nom)}`;
  if (cible.porter) return `${D.objet(cible.porter).nom}, à porter`;
  if (cible.pnj) { const { nom } = D.pnj(cible.pnj); return cible.achat ? `${D.objet(cible.achat).nom}, chez ${dansLaPhrase(nom)}` : cible.etal ? `L’étal ${deQui(nom)}` : nom; }
  if (cible.porte) return D.donjon(cible.porte).nom;
  if (cible.monstres) return cible.monstres[0] ? D.monstre(cible.monstres[0]).nom : 'Un groupe de monstres';
  if (cible.etabli) return 'L’établi';
  if (cible.ressource) return D.tout.recoltes.find(r => r.id === cible.ressource)?.nom ?? 'À cueillir';
  return 'Par ici';
}
/** Ce qu'on trouvera au bout : un visage, un monstre, une porte, une ressource. */
export function imageDuCap({ cible: c }: Cap): HTMLElement {
  if (c.decor) return iconeDecor(c.decor, ROND);
  if (c.pnj) return portraitPnj(D.pnj(c.pnj).dessin, ROND);
  if (c.monstres?.[0]) return portraitMonstre(c.monstres[0], ROND);
  const objet = c.porter ?? (c.ressource ? D.tout.recoltes.find(r => r.id === c.ressource)?.objet : null);
  if (objet && D.existe('objet', objet)) return iconeObjet(D.objet(objet), 38);
  return iconeUi(c.etabli ? 'menu-metiers' : c.porte ? 'menu-verrou' : c.monstres ? 'ui-epee' : 'menu-carte', 36);
}
