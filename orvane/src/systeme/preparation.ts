// De l'artisan hors combat à l'artisan prêt au combat (ArtisanCombat) : caractéristiques totalisées, sorts au bon rang, objets emportés.
import type { ArtisanCombat } from '../combat/types';
import type { Artisan } from '../types/etat';
import { bonusDuJour } from './calendrier';
import { caracteristiques } from './caracteristiques';
import { PAR_COMBAT } from './constantes';
import { defObjet } from './objets';
import { borner, compteDe } from './outils';
import { barre, coupDOutilDe, emporte, objetsDeCombat, sortsEquipes } from './sorts';

export function preparerCombat(artisan: Artisan, controle: 'joueur' | 'ia'): ArtisanCombat {
  const c = caracteristiques(artisan), ordre = barre(artisan), rang = (id: string) => ordre.indexOf(id), compte = compteDe(artisan);
  const jour = compte ? bonusDuJour(compte) : null;
  return {
    id: artisan.id, nom: artisan.nom, classe: artisan.classe, niveau: artisan.niveau, victuaillesMax: c.victuaillesMax,
    victuailles: borner(Math.round(artisan.victuailles) || 1, 1, c.victuaillesMax), cm: c.cm, pas: c.pas, affinites: { ...c.affinites },
    carac: { ...c.carac, ristourne: c.carac.ristourne + (jour?.type === 'butin' ? jour.pct : 0) }, conservation: { ...c.conservation },
    sorts: [coupDOutilDe(artisan), ...sortsEquipes(artisan).sort((a, b) => rang(a.id) - rang(b.id))], controle,
    objets: Object.fromEntries(objetsDeCombat(artisan).sort((a, b) => rang(a) - rang(b)).map(ref => [ref, emporte(artisan, ref, defObjet(ref)?.consommable?.parCombat ?? PAR_COMBAT)]))
  };
}
