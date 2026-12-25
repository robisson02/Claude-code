// Un match du Concours se joue là où l'on se trouve, sauf en mer et chez soi, où il se joue à l'arène.
import { beforeAll, expect, it } from 'vitest';
import { chargerDisque } from '../../outils/charge-disque';
import { carteDeCombat } from '../../src/combat/cartes';
import { D } from '../../src/donnees';
import { pieceDe } from '../../src/donnees/chez-soi';
import { monde } from '../../src/monde';
import { placeDuMatch } from '../../src/scenes/arene';

beforeAll(() => { chargerDisque(); });
const face = (carte: string): number[] => { const m = placeDuMatch({ carte, case: monde.carte(carte).depart }), d = carteDeCombat(m.carte, m.autour).departs[0]!; return [d.artisans.length, d.monstres.length]; };

it('laisse à deux brigades de quatre la place de se faire face, d\'où qu\'on parte', () => {
  const villages = D.tout.zones.map(z => z.cartes.find(c => c.role === 'village')!.id), etroits = [...villages, pieceDe('foret-noire')].filter(id => face(id).some(n => n < 4));
  expect(villages.length).toBe(28); expect(etroits).toEqual([]);
});
it('n\'envoie à l\'arène que depuis la mer et l\'Arrière-boutique, et le dit', () => {
  const ou = (carte: string) => { const m = placeDuMatch({ carte, case: [3, 3] }); return [m.carte.id, m.ailleurs?.split(' : ')[0]]; };
  expect(ou('pres-sales.bele-ile-en-pres')).toEqual(['pres-sales.bele-ile-en-pres', undefined]);
  expect(ou('mer-de-creme.pas-de-cakelais')).toEqual(['grand-etal.arene', 'Personne ne se bat en barque']);
  expect(ou(pieceDe('pres-sales'))).toEqual(['grand-etal.arene', 'On casserait la vaisselle']);
  expect(placeDuMatch({ carte: pieceDe('pres-sales'), case: [3, 3] }).autour).toEqual(monde.carte('grand-etal.arene').depart);
});
