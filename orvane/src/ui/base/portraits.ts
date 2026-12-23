// Les habitants vus de près : leur corps de classe, avec leurs couleurs.
import { CLASSES } from '../../types/commun';
import type { PnjDef } from '../../types/contenu';
import { portraitArtisan } from '../../rendu/icones';

export const portraitPnj = ({ dessin: d }: Pick<PnjDef, 'dessin'>, taille: number): HTMLCanvasElement => portraitArtisan({
  classe: d.classe ?? CLASSES[0]!,
  apparence: { sexe: d.sexe ?? 'h', peau: d.peau ?? '#E3BC94', cheveux: d.cheveux ?? '#6B4A2E', yeux: '#4A3222', tenue: ['#F4EBDD', '#FFFDF8', '#FFFFFF'] }
}, taille);
