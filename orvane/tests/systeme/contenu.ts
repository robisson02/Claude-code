// Un petit monde d'essai complet, sans rien lire de donnees/ : deux zones, trois donjons, et au moins une chose de chaque sorte.
import { vi } from 'vitest';
import { systeme } from '../../src/systeme';
import { combat } from '../../src/combat';
import type { EtatCombat, MonstreCombat, OptionsCombat } from '../../src/combat/types';
import { D, installer } from '../../src/donnees';
import { construire, type Fichiers } from '../../src/donnees/charge';
import { monde } from '../../src/monde';
import { bus } from '../../src/noyau/bus';
import { jeu } from '../../src/noyau/jeu';
import type { CarteJouable, ContexteCombat, EvenementsBus } from '../../src/types/api';
import type { Case, ClasseId } from '../../src/types/commun';
import type {
  BossDef, BoutiqueDef, CarteDef, ClasseDef, DialogueDef, DonjonDef, JourCalendrier, MetierDef, MonstreDef, ObjectifDef, ObjetDef, PanoplieDef, PnjDef, QueteDef,
  RecetteDef, RessourceRecolteDef, SortDef, SuccesDef, ZoneDef
} from '../../src/types/contenu';
import type { Artisan, Compte } from '../../src/types/etat';

// ---------------------------------------------------------------------------------------------------------------------
// Sorts
// ---------------------------------------------------------------------------------------------------------------------

const sort = (id: string, o: Partial<SortDef> = {}): SortDef => ({
  id, nom: `Sort ${id}`, niveau: 1, element: 'T', cm: 3, rayon: { min: 1, max: 6, modifiable: false }, lancer: 'libre', vue: false, cible: 'ennemi', parTour: 0, parCible: 0, relance: 0,
  relanceInitiale: 0, maitre: 0, zone: { forme: 'case', taille: 0 }, touche: 'ennemis', effets: [{ type: 'degats', min: 8, max: 10 }], ...o
});
/** Seize emplacements, un tous les cinq niveaux ; la déclinaison de chacun vient dix niveaux plus tard, dans un autre élément. */
const grimoire = (classe: ClasseId): { base: SortDef; declinaison: SortDef }[] => Array.from({ length: 16 }, (_, i) => {
  const emplacement = i + 1, niveau = emplacement === 16 ? 200 : 1 + 5 * i;
  return {
    base: sort(`${classe}.sort-${emplacement}`, { classe, emplacement, niveau }),
    declinaison: sort(`${classe}.autre-${emplacement}`, { classe, emplacement, niveau: Math.min(200, niveau + 10), element: 'F', declinaisonDe: `${classe}.sort-${emplacement}` })
  };
});

// ---------------------------------------------------------------------------------------------------------------------
// Objets
// ---------------------------------------------------------------------------------------------------------------------

type Eq = NonNullable<ObjetDef['equipement']>;
const objet = (id: string, type: ObjetDef['type'], prix: number, o: Partial<ObjetDef> = {}): ObjetDef => ({ id, nom: id.replace(/-/g, ' '), type, niveau: 1, prix, texte: 'Essai.', icone: { forme: 'essai', couleurs: ['#888888'] }, ...o });
const piece = (id: string, emplacement: Eq['emplacement'], stats: Eq['stats'], o: Partial<Eq> & { niveau?: number; prix?: number } = {}): ObjetDef => {
  const { niveau = 1, prix = 200, ...eq } = o;
  return objet(id, 'equipement', prix, { niveau, equipement: { emplacement, stats, qualite: 'commun', ...eq } });
};
const OBJETS: ObjetDef[] = [
  objet('farine', 'ressource', 10, { sousType: 'recolte' }), objet('sel', 'ressource', 6, { sousType: 'recolte', niveau: 20 }), objet('poil', 'ressource', 8, { sousType: 'monstre' }),
  objet('pate', 'ressource', 30, { sousType: 'fabrication' }), objet('meule', 'ressource', 500, { sousType: 'boss' }),
  objet('pain-de-route', 'consommable', 4, { consommable: { usage: 'les-deux', effets: [{ type: 'soin', valeur: 12 }], parCombat: 3 } }),
  objet('soupe', 'consommable', 40, { consommable: { usage: 'hors-combat', effets: [{ type: 'bonus', carac: 'levure', valeur: 10, minutes: 10 }, { type: 'soinPct', pct: 50 }] } }),
  objet('sirop', 'consommable', 25, { consommable: { usage: 'combat', effets: [{ type: 'soin', valeur: 30 }], parCombat: 1 } }),
  objet('manuel', 'consommable', 90, { consommable: { usage: 'hors-combat', effets: [{ type: 'xpMetier', metier: 'cuisinier', valeur: 500 }] } }),
  objet('sonnette', 'consommable', 15, { consommable: { usage: 'hors-combat', effets: [{ type: 'teleport' }] } }),
  objet('cle-moulin', 'cle', 100), objet('cle-puits', 'cle', 200), objet('cle-fournaise', 'cle', 200),
  objet('poivre', 'epice', 60, { epice: { carac: 'T', valeur: 2, niveauEpice: 1 } }), objet('piment', 'epice', 60, { epice: { carac: 'levure', valeur: 5, niveauEpice: 2 } }),
  objet('lettre', 'quete', 0), objet('oreille', 'quete', 0), objet('ticket', 'divers', 0), objet('bibelot', 'divers', 50),
  piece('tablier-simple', 'tablier', { victuailles: [6, 10] }, { prix: 40 }),
  piece('pelle', 'outil', { T: [3, 6] }, { prix: 60, outil: { famille: 'pelle', attaque: sort('pelle.coup', { rayon: { min: 1, max: 1, modifiable: false }, effets: [{ type: 'degats', puissance: 1 }] }), classes: ['levainqueur'] } }),
  piece('rouleau', 'outil', { E: [3, 6] }, { prix: 60, outil: { famille: 'rouleau', attaque: sort('rouleau.coup', { rayon: { min: 1, max: 1, modifiable: false }, effets: [{ type: 'degats', puissance: 1 }] }), classes: ['patissorcier'] } }),
  piece('toque-paille', 'toque', { T: [15, 23], victuailles: [15, 23] }, { panoplie: 'paille' }), piece('sabots-paille', 'sabots', { T: [15, 23] }, { panoplie: 'paille' }),
  piece('bague-paille', 'bague', { T: [8, 12] }, { panoplie: 'paille' }), piece('anneau-sel', 'bague', { victuailles: [20, 30] }),
  piece('grande-toque', 'toque', { T: [30, 46], levure: [6, 9] }, { niveau: 20, prix: 900, qualite: 'soigne' }), piece('toque-dame', 'toque', { T: [1, 2] }, { condition: { sexe: 'f' } }),
  // Ne tient que si le reste de l'équipement apporte déjà du Terroir.
  piece('medaille-terroir', 'medaille', { cm: [1, 1], T: [10, 10] }, { prix: 800, condition: { affinite: { T: 20 } } }),
  piece('ceinture-exigeante', 'ceinture', { levure: [10, 10] }, { condition: { affinite: { T: 45 } } }),
  piece('mulotin', 'mascotte', { ristourne: [10, 10] }, { mascotte: { dessin: 'mulot' } }), piece('ane', 'monture', {}, { monture: { dessin: 'ane', vitesse: 1.5 } }),
  piece('toque-meunier', 'toque', { T: [20, 30], pas: [1, 1] }, { niveau: 5, qualite: 'boss', panoplie: 'meunier', prix: 1500 }),
  piece('tablier-meunier', 'tablier', { victuailles: [40, 60] }, { niveau: 5, qualite: 'boss', panoplie: 'meunier', prix: 1500 }),
  piece('feve-terroir', 'feve', { T: [40, 40] }, { niveau: 5, qualite: 'feve', prix: 0 }), piece('feve-flambee', 'feve', { F: [40, 40] }, { niveau: 5, qualite: 'feve', prix: 0 })
];
const PANOPLIES: PanoplieDef[] = [
  { id: 'paille', nom: 'Panoplie de paille', niveau: 1, pieces: ['toque-paille', 'sabots-paille', 'bague-paille'], bonus: { 2: { T: 10 }, 3: { T: 20, pas: 1 } } },
  { id: 'meunier', nom: 'Panoplie du meunier', niveau: 5, pieces: ['toque-meunier', 'tablier-meunier'], bonus: { 2: { cm: 1 } } }
];

// ---------------------------------------------------------------------------------------------------------------------
// Métiers
// ---------------------------------------------------------------------------------------------------------------------

const METIERS: MetierDef[] = (['moissonneur', 'saunier', 'cuisinier'] as const).map(id => ({ id, nom: id[0]!.toUpperCase() + id.slice(1), genre: id === 'cuisinier' ? 'artisanat' : 'recolte', texte: '', icone: { forme: id, couleurs: [] } }));
const RECOLTES: RessourceRecolteDef[] = [
  { id: 'ble-mur', nom: 'Blé mûr', metier: 'moissonneur', niveau: 1, objet: 'farine', dessin: 'ble', repousse: 300, quantite: [1, 3] },
  { id: 'sel-gris', nom: 'Sel gris', metier: 'saunier', niveau: 20, objet: 'sel', dessin: 'sel', repousse: 600, quantite: [1, 2] }
];
const RECETTES: RecetteDef[] = [
  { id: 'fournee', metier: 'cuisinier', niveau: 1, objet: 'pain-de-route', quantite: 2, ingredients: [{ objet: 'farine', n: 2 }], xp: 12 },
  { id: 'belle-pate', metier: 'cuisinier', niveau: 1, objet: 'pate', quantite: 1, ingredients: [{ objet: 'farine', n: 3 }, { objet: 'poil', n: 1 }], xp: 0 },
  { id: 'soupe-maison', metier: 'cuisinier', niveau: 10, objet: 'soupe', quantite: 1, ingredients: [{ objet: 'pate', n: 1 }, { objet: 'sel', n: 2 }], xp: 40 },
  { id: 'toque-cousue', metier: 'cuisinier', niveau: 1, objet: 'toque-paille', quantite: 1, ingredients: [{ objet: 'poil', n: 2 }], xp: 20 }
];

// ---------------------------------------------------------------------------------------------------------------------
// Monstres
// ---------------------------------------------------------------------------------------------------------------------

const monstre = (id: string, zone: string | null, famille: string, niveaux: [number, number], o: Partial<MonstreDef> = {}): MonstreDef => ({
  id, nom: id.replace(/-/g, ' '), zone, niveaux, role: 'melee', comportement: 'colle', famille, multiplicateurs: { victuailles: 1, degats: 1 }, cm: 6, pas: 3, ouverture: 0, rideau: 1, fauxFuyant: 1,
  conservation: {}, sorts: [sort(`${id}.coup`, { rayon: { min: 1, max: 2, modifiable: false }, effets: [{ type: 'degats', puissance: 1 }] })], butin: [], xp: 1, ble: 1, dessin: id, texte: '', ...o
});
const MULOT = monstre('mulot', 'prairie', 'rongeur', [1, 10], { butin: [{ objet: 'poil', taux: 100, n: [1, 3] }, { objet: 'oreille', taux: 100, quete: 'q-rapporter' }, { objet: 'mulotin', taux: 100, unique: true }] });
const PRAIRIE: MonstreDef[] = [MULOT, monstre('epi', 'prairie', 'cereale', [1, 10], { butin: [{ objet: 'farine', taux: 50 }] }), monstre('mulot-dore', 'prairie', 'rongeur', [5, 10], { rare: true })];
const CAVERNE: MonstreDef[] = [monstre('taupe', 'caverne', 'rongeur', [10, 30]), monstre('carton', null, 'sbire', [1, 200], { role: 'sbire' })];
const boss = (id: string, zone: string, niveau: number, o: Partial<BossDef> = {}): BossDef => ({
  ...monstre(id, zone, 'boss', [niveau, niveau], { xp: 6, ble: 6, multiplicateurs: { victuailles: 2, degats: 1 } }), role: 'boss', mecanique: `essai-${id}`, titre: 'Boss d\'essai', affiche: id, gardes: [], phases: [], conseils: [], defis: [], ...o
});
const MEUNIER = boss('meunier', 'prairie', 8, {
  gardes: [{ monstre: 'epi', n: [0, 1, 1, 2] }],
  butin: [{ objet: 'meule', taux: 100 }, { objet: 'toque-meunier', taux: 0.0001, unique: true }, { objet: 'tablier-meunier', taux: 0.0001, unique: true }],
  defis: [
    { id: 'rapide', nom: 'Vite fait', texte: '', condition: { type: 'manches', max: 30 } }, { id: 'debout', nom: 'Tous debout', texte: '', condition: { type: 'sans-tomber' } },
    { id: 'solo', nom: 'En solitaire', texte: '', condition: { type: 'brigade', max: 1 } }, { id: 'petit', nom: 'Petit niveau', texte: '', condition: { type: 'niveau', max: 10 } },
    { id: 'sans-flambee', nom: 'Sans flamme', texte: '', condition: { type: 'sans-element', element: 'F' } }, { id: 'sans-terroir', nom: 'Hors sol', texte: '', condition: { type: 'sans-element', element: 'T' } },
    { id: 'commande', nom: 'Bien servi', texte: '', condition: { type: 'commande', commande: 'fait-minute' } }, { id: 'secret', nom: 'Le secret', texte: '', condition: { type: 'mecanique', cle: 'meule-intacte' } }
  ]
});

// ---------------------------------------------------------------------------------------------------------------------
// Zones et donjons
// ---------------------------------------------------------------------------------------------------------------------

const carte = (id: string, role: CarteDef['role'], pos: CarteDef['pos'] = null, o: Partial<CarteDef> = {}): CarteDef => ({ id, nom: `Carte ${id}`, pos, role, traits: [], ...o });
const zone = (id: string, nom: string, niveaux: [number, number], cartes: CarteDef[], o: Partial<ZoneDef>): ZoneDef => ({
  id, nom, sousTitre: '', niveaux, bloc: null, biome: {
    palette: { dominante: '#88aa55', appui: '#ccbb77', accent: '#ffcc44', ciel: ['#99ccee', '#eeeedd'], ombre: '#334422' }, sols: { base: 'herbe', secondaires: [] }, flancs: 'terre', decors: [],
    lumiere: { jour: '#ffffff', soir: '#ffcc99', nuit: '#334466' }, style: 'champs'
  }, cartes, passages: [], monstres: [], rares: [], groupes: [], recoltes: [], donjons: [], musique: 'paisible', texteArrivee: '', texteLiberee: '', ...o
});
const donjon = (id: string, dans: string, niveau: number, chef: string, premierPassage: DonjonDef['premierPassage'] = {}): DonjonDef => ({
  id, zone: dans, nom: `Donjon ${id}`, niveau, cle: `cle-${id}`, porte: { carte: `${dans}.porte`, case: [5, 5] }, boss: chef, texte: '', premierPassage,
  salles: [1, 2, 3].map(n => ({ carte: carte(`${dans}.${id}-${n}`, 'salle'), groupes: [1, 2, 3, 4].map(k => Array<string>(k).fill(dans === 'prairie' ? 'mulot' : 'taupe')) })), sallesBoss: carte(`${dans}.${id}-boss`, 'boss')
});

// ---------------------------------------------------------------------------------------------------------------------
// Personnages et quêtes
// ---------------------------------------------------------------------------------------------------------------------

const PNJ_PRAIRIE: PnjDef[] = [
  { id: 'boulanger', nom: 'Le boulanger', carte: 'prairie.village', dessin: {}, role: 'quete', dialogue: 'dlg-boulanger' },
  { id: 'marchande', nom: 'La marchande', carte: 'prairie.village', dessin: {}, role: 'marchand', boutique: 'epicerie', dialogue: 'absent' }
];
const PNJ_CAVERNE: PnjDef[] = [{ id: 'mineur', nom: 'Le mineur', carte: 'caverne.camp', dessin: {}, role: 'ambiance', dialogue: 'absent' }];
const DIALOGUES: DialogueDef[] = [{
  id: 'dlg-boulanger', entrees: [{ noeud: 'liberee', condition: { type: 'zone-liberee', zone: 'prairie' } }, { noeud: 'bonjour' }],
  noeuds: [
    {
      id: 'bonjour', texte: 'Bonjour !', reponses: [
        { texte: 'Je suis levainqueur.', condition: { type: 'classe', classe: 'levainqueur' }, vers: 'collegue' },
        { texte: 'Une fournée ?', actions: [{ type: 'prendre', objet: 'farine', n: 2 }, { type: 'donner', objet: 'pain-de-route', n: 3 }, { type: 'ble', montant: -5 }] },
        { texte: 'Au revoir.', actions: [{ type: 'fin' }] }
      ]
    },
    { id: 'collegue', texte: 'Un collègue !', reponses: [{ texte: 'Montre-moi ton étal.', actions: [{ type: 'boutique', boutique: 'epicerie' }] }] },
    { id: 'liberee', texte: 'Le village revit !', reponses: [] }
  ]
}];

const quete = (id: string, objectifs: ObjectifDef[], o: Partial<QueteDef> = {}): QueteDef => ({
  id, nom: `Quête ${id}`, type: 'secondaire', zone: 'prairie', niveau: 1, donneur: 'boulanger', prealables: [], resume: `Résumé de ${id}.`, etapes: [{ id: 'seule', texte: '', objectifs }], recompenses: { ble: 10 }, ...o
});
/** Une quête par sorte d'objectif, puis les cas particuliers. */
const QUETES: QueteDef[] = [
  quete('q-tuer', [{ type: 'tuer', monstre: 'mulot', n: 3 }]), quete('q-famille', [{ type: 'tuer', famille: 'rongeur', n: 2 }]), quete('q-groupe', [{ type: 'vaincre-groupe', n: 2 }]),
  quete('q-boss', [{ type: 'vaincre-boss', boss: 'meunier' }]), quete('q-donjon', [{ type: 'donjon', donjon: 'moulin' }]), quete('q-rapporter', [{ type: 'rapporter', objet: 'oreille', n: 2 }]),
  quete('q-parler', [{ type: 'parler', pnj: 'marchande' }]), quete('q-visiter', [{ type: 'visiter', carte: 'prairie.champ' }]), quete('q-recolter', [{ type: 'recolter', metier: 'moissonneur', n: 2 }]),
  quete('q-fabriquer', [{ type: 'fabriquer', objet: 'pain-de-route', n: 4 }]), quete('q-voyager', [{ type: 'voyager', moyen: 'four-banal', n: 1 }]), quete('q-equiper', [{ type: 'equiper', panoplie: 'paille' }]),
  quete('q-niveau', [{ type: 'niveau', niveau: 6 }]), quete('q-commande', [{ type: 'commande', n: 1 }]),
  quete('q-vendre', [{ type: 'ville', geste: 'vendre', n: 2 }]), quete('q-acheter', [{ type: 'ville', geste: 'acheter', n: 1 }]), quete('q-livrer', [{ type: 'ville', geste: 'livrer', n: 1 }]),
  quete('q-concours', [{ type: 'ville', geste: 'concours', n: 1 }]),
  quete('q-principale', [], {
    type: 'principale', nom: 'La Reconquête', etapes: [
      { id: 'dire', texte: 'Va voir la marchande.', objectifs: [{ type: 'parler', pnj: 'marchande' }] }, { id: 'chasser', texte: '', objectifs: [{ type: 'tuer', monstre: 'mulot', n: 2 }, { type: 'vaincre-groupe', n: 1 }] },
      { id: 'finir', texte: '', objectifs: [{ type: 'parler', pnj: 'boulanger' }] }
    ], recompenses: { xp: 100, ble: 50, objets: [{ objet: 'farine', n: 5 }], choix: [{ objet: 'toque-paille', n: 1 }, { objet: 'sabots-paille', n: 1 }], titre: 'Ami du fournil' }
  }),
  quete('q-suite', [{ type: 'parler', pnj: 'mineur' }], { zone: 'caverne', prealables: [{ type: 'quete', quete: 'q-principale', etat: 'faite' }] }),
  quete('q-haute', [{ type: 'parler', pnj: 'mineur' }], { niveau: 50, donneur: 'marchande' }),
  quete('q-seule', [{ type: 'tuer', monstre: 'epi', n: 1 }], { type: 'didacticiel', donneur: 'personne', recompenses: { xp: 20 } }),
  quete('q-feve', [{ type: 'niveau', niveau: 1 }], { recompenses: { feve: 'feve-flambee' }, donneur: 'mineur', zone: 'caverne' }),
  quete('q-jour', [{ type: 'recolter', n: 1 }], { type: 'jour', donneur: 'marchande' }),
  quete('q-metier', [{ type: 'geste', n: 3 }], { type: 'classe', donneur: 'personne', prealables: [{ type: 'classe', classe: 'levainqueur' }] }),
  quete('q-chef', [{ type: 'niveau', niveau: 200 }], { type: 'classe', niveau: 200, donneur: 'mineur', prealables: [{ type: 'classe', classe: 'levainqueur' }] })
];
const BOUTIQUES: BoutiqueDef[] = [{
  id: 'epicerie', nom: 'L\'Épicerie', rachete: 'tout', articles: [
    { objet: 'pain-de-route' }, { objet: 'cle-moulin', stock: 2 }, { objet: 'farine', prix: 12 }, { objet: 'grande-toque', condition: { type: 'zone-liberee', zone: 'prairie' } }, { objet: 'disparu' }
  ]
}];
const succes = (id: string, condition: SuccesDef['condition'], o: Partial<SuccesDef> = {}): SuccesDef => ({ id, nom: `Succès ${id}`, categorie: 'insolite', texte: '', condition, points: 10, ...o });
const SUCCES: SuccesDef[] = [
  succes('s-compteur', { type: 'compteur', compteur: 'monstres-vaincus', n: 5 }), succes('s-zone', { type: 'zone-liberee', zone: 'prairie' }, { titre: 'Libérateur', points: 20 }), succes('s-defi', { type: 'defi', donjon: 'moulin', defi: 'debout' }),
  succes('s-monstres', { type: 'monstres', monstres: ['mulot', 'epi'] }), succes('s-quete', { type: 'quete', quete: 'q-tuer' }), succes('s-niveau', { type: 'niveau', niveau: 10, classe: 'levainqueur' }),
  succes('s-metier', { type: 'metier', metier: 'cuisinier', niveau: 5 }), succes('s-panoplie', { type: 'panoplie', panoplie: 'paille' }), succes('s-collection', { type: 'collection', objets: ['farine', 'sel', 'poil'] }),
  succes('s-cartes', { type: 'cartes', cartes: ['prairie.village', 'prairie.champ'] })
];
const CALENDRIER: JourCalendrier[] = [{ jour: 1, fete: 'Fête de la farine', texte: 'On en met partout.', objet: 'farine', n: 3, bonus: { type: 'xp', pct: 50 } }, { jour: 2, fete: 'Fête de l\'oubli', texte: '', objet: 'disparu', n: 3, bonus: { type: 'ble', pct: 20 } }];
const CLASSES = (['levainqueur', 'patissorcier'] as const).map(id => ({ id, nom: id === 'levainqueur' ? 'Levainqueur' : 'Pâtissorcier', feminin: '', metier: '', role: '', jeu: '', mecanique: { nom: '', texte: '' }, morphologie: '', couleur: '#ffffff' })) as ClasseDef[];

/** Tous les fichiers du monde d'essai, neufs à chaque appel : un essai peut les abîmer sans gêner les autres. */
export const fichiers = (): Fichiers => structuredClone({
  'communs/objets.json': OBJETS, 'communs/panoplies.json': PANOPLIES, 'communs/metiers.json': METIERS, 'communs/recettes.json': RECETTES, 'communs/recoltes.json': RECOLTES, 'communs/boutiques.json': BOUTIQUES,
  'communs/succes.json': SUCCES, 'communs/calendrier.json': CALENDRIER, 'communs/classes.json': CLASSES, 'sorts/levainqueur.json': grimoire('levainqueur'), 'sorts/patissorcier.json': grimoire('patissorcier'),
  'zones/prairie/zone.json': zone('prairie', 'La Prairie', [1, 10], [carte('prairie.village', 'village', [0, 0]), carte('prairie.champ', 'sauvage', [1, 0]), carte('prairie.porte', 'entree-donjon', [2, 0])], { donjons: ['moulin'], monstres: ['mulot', 'epi'], rares: ['mulot-dore'] }),
  'zones/prairie/monstres.json': PRAIRIE, 'zones/prairie/boss.json': [MEUNIER], 'zones/prairie/pnj.json': PNJ_PRAIRIE, 'zones/prairie/dialogues.json': DIALOGUES, 'zones/prairie/quetes.json': QUETES,
  'zones/prairie/donjons.json': [donjon('moulin', 'prairie', 6, 'meunier', { objets: [{ objet: 'soupe', n: 2 }], ble: 100, titre: 'Meunier d\'honneur', feve: 'feve-terroir' })],
  'zones/caverne/zone.json': zone('caverne', 'La Caverne', [10, 30], [carte('caverne.camp', 'village', [0, 0]), carte('caverne.porte', 'entree-donjon', [1, 0])], { donjons: ['puits', 'fournaise'] }),
  'zones/caverne/monstres.json': CAVERNE, 'zones/caverne/boss.json': [boss('foreur', 'caverne', 15), boss('fondeur', 'caverne', 20)], 'zones/caverne/pnj.json': PNJ_CAVERNE,
  'zones/caverne/donjons.json': [donjon('puits', 'caverne', 12, 'foreur'), donjon('fournaise', 'caverne', 18, 'fondeur')]
});

// ---------------------------------------------------------------------------------------------------------------------
// Mettre en place un essai
// ---------------------------------------------------------------------------------------------------------------------

/** Une carte vide de 16 × 16 : les essais des systèmes ne dépendent pas du dessin du monde. */
const carteVide = (id: string): CarteJouable => ({
  id, nom: id, zone: '', role: '', largeur: 16, hauteur: 16, terrain: [], matieres: [], relief: [], decors: [], sorties: [], departs: [], recoltes: [], pnj: [], passages: [], groupes: [], depart: [8, 8],
  boite: { x: 0, y: 0, w: 0, h: 0 }, sombre: false, ambiance: { meteo: null, lumiere: { jour: '', soir: '', nuit: '' } }
});
/** Ce qui est passé sur le bus depuis la mise en place. */
export const entendu: { [K in keyof EvenementsBus]?: EvenementsBus[K][] } = {};
let sourd: (() => void)[] = [];

/** Le monde d'essai, un compte vide et chargé, sans sauvegarde ni hasard de date. */
export function preparer(changer: (f: Fichiers) => void = () => {}): Compte {
  const f = fichiers();
  changer(f);
  installer(construire(f));
  vi.restoreAllMocks();
  vi.spyOn(monde, 'carte').mockImplementation(carteVide);
  jeu.sansSauvegarde();
  const compte = systeme.nouveauCompte();
  compte.creeLe = '2026-01-01T00:00:00.000Z';
  jeu.installer(compte);
  for (const s of sourd) s();
  for (const k of Object.keys(entendu)) delete entendu[k as keyof EvenementsBus];
  sourd = (['compte:change', 'artisan:change', 'niveau:gagne', 'quete:change', 'quete:pas', 'succes:obtenu', 'zone:liberee', 'carte:entree', 'combat:fin', 'message'] as const)
    .map(nom => bus.sur(nom, (x: unknown) => { ((entendu as Record<string, unknown[]>)[nom] ??= []).push(x); }));
  return compte;
}
const APPARENCE = { sexe: 'h', peau: '#e3bc94', cheveux: '#6b4a2e', yeux: '#4a3222', tenue: ['#f4ebdd', '#fffdf8', '#ffffff'] } as Artisan['apparence'];
export function creer(compte: Compte, o: { nom?: string; classe?: ClasseId; niveau?: number; sexe?: 'h' | 'f' } = {}): Artisan {
  return systeme.creerArtisan(compte, { nom: o.nom ?? 'Mie', classe: o.classe ?? 'levainqueur', niveau: o.niveau ?? 1, apparence: { ...structuredClone(APPARENCE), sexe: o.sexe ?? 'h' } });
}
/** Donne des objets au jet connu : l'uid suit la graine. */
export function donner(a: Artisan, ref: string, n = 1, graine = 'essai'): string[] {
  return systeme.creerObjets(ref, n, graine).map(o => { systeme.ajouterObjet(a, o); return o.uid; });
}
export const aller = (a: Artisan, carteId: string, c: Case = [2, 2]): void => { a.position = { carte: carteId, case: [...c], regard: 'SE' }; };
export const clair = (t: string | undefined): string => (t ?? '').replace(/[\u00a0\u202f]/g, ' ');
/** Une action qui doit réussir. */
export function ok<T extends { ok: boolean; raison?: string }>(r: T): T { if (!r.ok) throw new Error(`Refusé : ${clair(r.raison)}`); return r; }
/** La raison d'un refus, qui doit en être un. */
export function refus(r: { ok: boolean; raison?: string }): string { if (r.ok || !r.raison) throw new Error('Devait être refusé, avec une raison'); return clair(r.raison); }
export const messages = (): string[] => (entendu.message ?? []).map(m => clair(m.texte));

// ---------------------------------------------------------------------------------------------------------------------
// Combats d'essai, joués pour de vrai par le moteur
// ---------------------------------------------------------------------------------------------------------------------

const rang = (y: number): Case[] => [2, 3, 4, 5, 6, 7, 8, 9].map(x => [x, y]);
export interface Essai { monstres?: string[]; niveau?: number; pret?: MonstreCombat[]; options?: OptionsCombat['options']; graine?: number; contexte?: Partial<ContexteCombat>; jouer?: boolean }
/** Un combat de toute la brigade, joué par l'ordinateur jusqu'au bout. */
export function combattre(compte: Compte, o: Essai = {}): { etat: EtatCombat; contexte: ContexteCombat } {
  const monstres = o.pret ?? (o.monstres ?? ['mulot']).map((id, i) => combat.instancierMonstre(D.monstre(id), o.niveau ?? 1, `${id}-${i}`));
  const etat = combat.creerCombat({
    carte: { nom: 'Pré', lignes: Array<string>(12).fill('.'.repeat(12)), departs: [{ artisans: rang(9), monstres: rang(3) }] }, artisans: systeme.brigade(compte).map(a => systeme.preparerCombat(a, 'ia')), monstres,
    graine: o.graine ?? 7, options: { commande: 'aucune', ...o.options }
  });
  if (o.jouer !== false) jouer(etat);
  return { etat, contexte: { carteId: 'prairie.champ', arrivage: o.options?.arrivage ?? 0, bonusCommande: {}, ...o.contexte } };
}
export function jouer(etat: EtatCombat): void {
  const debut = combat.commencer(etat);
  if (!debut.ok) throw new Error(debut.raison);
  for (let i = 0; i < 2000 && !etat.resultat; i++) combat.iaJoue(etat, combat.actif(etat)!);
  if (!etat.resultat) throw new Error('Combat sans fin');
}
/** Combat et fin de combat d'un seul coup. */
export function gagner(compte: Compte, o: Essai = {}) {
  const { etat, contexte } = combattre(compte, o);
  return { etat, contexte, r: systeme.finDeCombat(compte, etat, contexte) };
}
