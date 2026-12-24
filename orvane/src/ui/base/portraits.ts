// Les habitants vus de près : leur peinture, ou leur corps de classe avec leurs couleurs et leur tenue.
import type { PnjDef } from '../../types/contenu';
import { type OptionsPortrait, portraitPnj as peindre } from '../../rendu/icones';

export const portraitPnj = ({ dessin }: Pick<PnjDef, 'dessin'>, taille: number, o?: OptionsPortrait): HTMLCanvasElement => peindre(dessin, taille, o);
