// Les petits signes au-dessus des combattants : une image peinte et une teinte par altération.
import type { Combattant } from '../combat/types';
import type { EtatId } from '../types/contenu';
import type { Marqueur } from '../rendu/pion';

export const SIGNES: Record<EtatId, Marqueur> = {
  brule: { fx: 'fx-flamme' }, ramolli: { fx: 'fx-creme', teinte: 0xffd9b0 }, enracine: { fx: 'fx-pic', teinte: 0xc9f0a0 }, plante: { fx: 'fx-pic' }, glissant: { fx: 'fx-vague' }, derobe: { fx: 'fx-fumee', teinte: 0xb9c8ff },
  nappe: { fx: 'fx-caramel' }, fume: { fx: 'fx-fumee' }, attendri: { fx: 'fx-impact' }, affine: { fx: 'fx-creme' }, feve: { fx: 'fx-coeur' }, 'maree-haute': { fx: 'fx-vague' }, 'maree-basse': { fx: 'fx-bulles' },
  etourdi: { fx: 'fx-etoiles' }, invulnerable: { fx: 'fx-bouclier', teinte: 0xffe680 }, silence: { fx: 'fx-farine', teinte: 0xd8c8ff }, marque: { fx: 'fx-taille', teinte: 0xff9a8a }, pesant: { fx: 'fx-rocher' }, aveugle: { fx: 'fx-poussiere', teinte: 0x9aa0b0 }
};
export const signesDe = (c: Combattant): Marqueur[] => c.etats.map(e => SIGNES[e.etat]).filter(Boolean);
