// Fiches d'essai des deux boss modèles et de leurs renforts, au niveau de leur zone. Les vraies fiches sont dans donnees/zones/.
import type { BossDef, Brique, MonstreDef, SortDef } from '../../src/types/contenu';

const sort = (o: Partial<SortDef> & { id: string; nom: string; effets: Brique[] }): SortDef => ({
  niveau: 1, element: 'T', cm: 3, rayon: { min: 1, max: 1, modifiable: false }, lancer: 'libre', vue: true, cible: 'ennemi', parTour: 2, parCible: 0, relance: 0,
  relanceInitiale: 0, maitre: 5, zone: { forme: 'case', taille: 0 }, touche: 'ennemis', ...o
});
const base = {
  zone: null, famille: 'essai', ouverture: 1, rideau: 1, fauxFuyant: 1, conservation: {}, butin: [], xp: 1, ble: 1, texte: 'Fiche d\'essai.'
} satisfies Partial<MonstreDef>;

export const MOUTON: MonstreDef = {
  ...base, id: 'mouton-sale', nom: 'Mouton salé', niveaux: [1, 200], role: 'sbire', comportement: 'fuit', multiplicateurs: { victuailles: 0.15, degats: 1 }, cm: 0, pas: 2,
  rideau: 0, sorts: [], dessin: 'mouton-sale'
};
export const SALI_CORNE: MonstreDef = {
  ...base, id: 'sali-corne', nom: 'Sali-corne', niveaux: [13, 19], role: 'melee', comportement: 'colle', multiplicateurs: { victuailles: 0.9, degats: 0.9 }, cm: 6, pas: 4,
  sorts: [sort({ id: 'sali-corne.coup-de-corne', nom: 'Coup de corne', effets: [{ type: 'degats', puissance: 1 }, { type: 'pousse', cases: 1 }] })], dessin: 'sali-corne'
};
export const BOUC: MonstreDef = {
  ...base, id: 'bouc-emissaire', nom: 'Bouc-émissaire', niveaux: [13, 19], role: 'tank', comportement: 'colle', multiplicateurs: { victuailles: 1.2, degats: 0.8 }, cm: 6, pas: 3,
  sorts: [sort({ id: 'bouc-emissaire.coup-de-tete', nom: 'Coup de tête', effets: [{ type: 'degats', puissance: 1 }] })], dessin: 'bouc-emissaire'
};
export const VIVALOUP: BossDef = {
  ...base, id: 'vivaloup', nom: 'Le Vivaloup', niveaux: [19, 19], role: 'boss', comportement: 'colle', multiplicateurs: { victuailles: 10, degats: 2.4 }, cm: 9, pas: 5,
  ouverture: 1.4, rideau: 1.5, fauxFuyant: 1.5, conservation: { T: 10, F: -10 }, dessin: 'vivaloup', taille: 1.8, xp: 8, ble: 8, mecanique: 'vivaloup', titre: 'Le loup de la caisse',
  affiche: 'vivaloup', gardes: [{ monstre: 'bouc-emissaire', n: [0, 1, 2, 3] }],
  sorts: [
    sort({ id: 'vivaloup.croc', nom: 'Coup de croc', effets: [{ type: 'degats', puissance: 1 }] }),
    sort({ id: 'vivaloup.tinter', nom: 'Tintement', element: 'S', rayon: { min: 2, max: 5, modifiable: false }, parTour: 1, effets: [{ type: 'degats', puissance: 0.8 }, { type: 'attire', cases: 2 }] })
  ],
  phases: [
    { nom: 'Sous la laine', annonce: 'Six moutons, dont un loup.', texte: 'Trouvez-le sans frapper les vrais moutons.' },
    { nom: 'Le loup est là', annonce: 'La peau de mouton tombe : c\'était lui !', texte: 'Quittez les cases que la clochette annonce.' }
  ],
  conseils: [], defis: []
};

export const QUEUE: MonstreDef = {
  ...base, id: 'queue-leurre-leurre', nom: 'Queue-leurre-leurre', niveaux: [1, 200], role: 'sbire', comportement: 'immobile', multiplicateurs: { victuailles: 1.2, degats: 1 }, cm: 0, pas: 0,
  sorts: [], dessin: 'queue-leurre-leurre', taille: 0.8
};
export const LEZARD: BossDef = {
  ...base, id: 'lezard-prix', nom: 'Le Lézard-Prix', niveaux: [47, 47], role: 'boss', comportement: 'colle', multiplicateurs: { victuailles: 9.5, degats: 1.4 }, cm: 9, pas: 4,
  ouverture: 1.2, rideau: 1.5, fauxFuyant: 1.5, conservation: { F: 20, E: -15 }, dessin: 'lezard-prix', taille: 2, xp: 8, ble: 8, mecanique: 'lezard-prix', titre: 'Le Bronzeur à prix cassé',
  affiche: 'lezard-prix', gardes: [{ monstre: 'brebis-cuit', n: [0, 1, 1, 2] }],
  sorts: [
    sort({ id: 'lezard-prix.morsure', nom: 'Morsure au rabais', effets: [{ type: 'degats', puissance: 1 }] }),
    sort({ id: 'lezard-prix.etiquettes', nom: 'Pluie d\'étiquettes', element: 'F', rayon: { min: 2, max: 6, modifiable: false }, parTour: 1, zone: { forme: 'croix', taille: 1 }, cible: 'case', effets: [{ type: 'degats', puissance: 0.8 }] })
  ],
  phases: [
    { nom: 'Prix fort', annonce: 'Il se dore au soleil.', texte: 'Visez la tête.' },
    { nom: 'Prix cassé : −25 %', annonce: 'Il casse ses prix et abandonne sa queue !', texte: 'Ne frappez pas la queue.' },
    { nom: 'Prix cassé : −50 %', annonce: 'Moitié prix !', texte: 'Deux queues.' },
    { nom: 'Prix cassé : −75 %', annonce: 'Tout doit disparaître !', texte: 'Trois queues.' }
  ],
  conseils: [], defis: []
};
export const BREBIS: MonstreDef = {
  ...base, id: 'brebis-cuit', nom: 'Brebis-cuit', niveaux: [41, 47], role: 'melee', comportement: 'colle', multiplicateurs: { victuailles: 1, degats: 0.9 }, cm: 6, pas: 4,
  sorts: [sort({ id: 'brebis-cuit.coup-de-croute', nom: 'Coup de croûte', effets: [{ type: 'degats', puissance: 1 }] })], dessin: 'brebis-cuit'
};
