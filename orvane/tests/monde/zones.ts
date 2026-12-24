// Zones d'essai : une par style de pays, à la place que leur donne la BIBLE (§4.3). Elles servent aux tests et à outils/apercu-carte.ts.
import { construire, type Contenu, type Fichiers } from '../../src/donnees/charge';
import type { CarteDef, DonjonDef, MonstreDef, PnjDef, RessourceRecolteDef, ZoneDef } from '../../src/types/contenu';

/** Décor : [identifiant, usage, hauteur en cases, 'traverse' s'il ne bloque pas]. */
type Decor = [string, 'obstacle' | 'ambiance' | 'village' | 'donjon' | 'remarquable', number];
interface Fiche {
  id: string; nom: string; bloc: [number, number] | null; parent?: string; style: string; niveaux: [number, number] | null;
  /** base, seconde, troisième, chemin, eau, flancs : [matière, couleur]. */
  sols: { base: [string, string]; second: [string, string]; tiers?: [string, string]; chemin: [string, string]; eau?: [string, string]; flancs: [string, string] };
  accent: string; feuille: string; ombre: string; ciel: [string, string]; meteo?: NonNullable<ZoneDef['biome']['meteo']>['type'];
  decors: Decor[];
  peche?: boolean;
  /** Neuf cartes, par position : « rôle trait trait… ». */
  cartes: string[];
}

const FICHES: Fiche[] = [
  { id: 'pres', nom: 'Les Prés-Salés', bloc: [-1, 0], style: 'champs', niveaux: [13, 19],
    sols: { base: ['pres-herbe', '#a9b56b'], second: ['pres-vase', '#b9a27a'], chemin: ['pres-sentier', '#dcc79a'], eau: ['pres-eau', '#7fb0b2'], flancs: ['pres-terre', '#8c7350'] },
    accent: '#e8735a', feuille: '#7f9a4e', ombre: '#4a4a3a', ciel: ['#9cc4d8', '#f3e6c8'],
    decors: [['pres-pilotis', 'obstacle', 1.4], ['pres-buisson-sale', 'obstacle', 1], ['pres-tas-de-sel', 'obstacle', 1.2], ['pres-touffe', 'ambiance', 0.4], ['pres-salicorne', 'ambiance', 0.3], ['pres-bergerie', 'village', 2.3], ['pres-abreuvoir', 'village', 0.9], ['pres-porte', 'donjon', 2.6], ['pres-bouee-geante', 'remarquable', 3]],
    cartes: ['sauvage champs chemin-NS', 'sauvage riviere-NS pont', 'sauvage chemin-EO clairiere', 'sauvage champs mur', 'village place etals', 'sauvage champs croisement', 'entree-donjon rochers', 'remarquable lac', 'sauvage bosquet chemin-EO'] },
  { id: 'etal', nom: 'Grand-Étal', bloc: [0, 0], style: 'ville', niveaux: null,
    sols: { base: ['etal-pave', '#b9a68c'], second: ['etal-dalle', '#cdbfa6'], tiers: ['etal-herbe', '#a2a765'], chemin: ['etal-chaussee', '#dccdb0'], eau: ['etal-eau', '#6fa3ad'], flancs: ['etal-brique', '#9c6a4c'] },
    accent: '#c8493a', feuille: '#7d8f4e', ombre: '#4b3b33', ciel: ['#a8c6da', '#f6e2bd'],
    decors: [['etal-arbre-boule', 'obstacle', 1.8], ['etal-caisses', 'obstacle', 1], ['etal-muret', 'obstacle', 0.8], ['etal-pigeon', 'ambiance', 0.3], ['etal-fleurs', 'ambiance', 0.4], ['etal-maison', 'village', 2.6], ['etal-fontaine', 'village', 1.4], ['etal-porte', 'donjon', 2.4], ['etal-halle', 'remarquable', 3.2]],
    cartes: ['sauvage chemin-NS cour', 'sauvage jardin chemin-EO', 'sauvage quai riviere-EO', 'sauvage croisement', 'village place etals', 'sauvage etals chemin-NS', 'entree-donjon mur', 'remarquable place', 'sauvage cimetiere'] },
  { id: 'faubourg', nom: 'Les Faubourguignons', bloc: [0, 1], style: 'ville', niveaux: [20, 26],
    sols: { base: ['fau-pave', '#8f7f76'], second: ['fau-boue', '#7a6455'], chemin: ['fau-chaussee', '#ab9a8a'], eau: ['fau-canal', '#4f6f74'], flancs: ['fau-brique', '#7b4a3b'] },
    accent: '#d98a3d', feuille: '#6d7a48', ombre: '#33272a', ciel: ['#6f7b93', '#e9b98a'], meteo: 'pluie',
    decors: [['fau-tilleul', 'obstacle', 1.9], ['fau-tonneaux', 'obstacle', 1], ['fau-muret', 'obstacle', 0.8], ['fau-flaque', 'ambiance', 0.1], ['fau-herbe', 'ambiance', 0.3], ['fau-echoppe', 'village', 2.5], ['fau-reverbere', 'village', 1.9], ['fau-porte', 'donjon', 2.6], ['fau-marmite-geante', 'remarquable', 2.8]],
    cartes: ['sauvage chemin-NS', 'village place etals', 'sauvage cour', 'sauvage croisement', 'remarquable place', 'sauvage quai riviere-NS', 'sauvage jardin', 'entree-donjon', 'sauvage ruines'] },
  { id: 'brie', nom: 'La Pointe-de-Brie', bloc: [-1, -1], style: 'cote', niveaux: [27, 33],
    sols: { base: ['brie-pelouse', '#b7bf80'], second: ['brie-sable', '#ead9ab'], tiers: ['brie-galets', '#cdc4ad'], chemin: ['brie-sentier', '#e6d6b2'], eau: ['brie-mer', '#5fa3b5'], flancs: ['brie-craie', '#ece3cc'] },
    accent: '#d9604c', feuille: '#83985a', ombre: '#4c4f4a', ciel: ['#8fbfda', '#f1ead2'], meteo: 'embruns', peche: true,
    decors: [['brie-rocher-croute', 'obstacle', 1.4], ['brie-ajonc', 'obstacle', 1], ['brie-poche-huitres', 'obstacle', 0.8], ['brie-oyat', 'ambiance', 0.5], ['brie-coquillages', 'ambiance', 0.2], ['brie-cabane', 'village', 2.2], ['brie-filets', 'village', 1.3], ['brie-porte', 'donjon', 2.6], ['brie-phare', 'remarquable', 4]],
    cartes: ['remarquable falaise-N', 'sauvage plage', 'sauvage rochers falaise-N', 'sauvage plage quai', 'village quai etals', 'sauvage chemin-NS', 'sauvage plage grotte', 'entree-donjon plage', 'sauvage lac'] },
  { id: 'sables', nom: "Les Sablés-d'Olonne", bloc: [-1, 1], style: 'desert', niveaux: [34, 40],
    sols: { base: ['sab-sable', '#e6c07c'], second: ['sab-sable-roux', '#d59b56'], tiers: ['sab-croute', '#f0d9a4'], chemin: ['sab-piste', '#f2dcae'], eau: ['sab-caramel', '#b8722f'], flancs: ['sab-biscuit', '#b97f45'] },
    accent: '#4e9a8c', feuille: '#7ea05a', ombre: '#5a3f2b', ciel: ['#f0c27c', '#fbe6bb'], meteo: 'sable',
    decors: [['sab-roche-biscuit', 'obstacle', 1.5], ['sab-palmier', 'obstacle', 2.1], ['sab-jarre', 'obstacle', 0.8], ['sab-miettes', 'ambiance', 0.2], ['sab-chardon', 'ambiance', 0.4], ['sab-tente', 'village', 2], ['sab-puits', 'village', 1.2], ['sab-porte', 'donjon', 3], ['sab-pyramide', 'remarquable', 3.6]],
    cartes: ['sauvage chemin-EO', 'sauvage ruines', 'village place etals', 'sauvage lac bosquet', 'sauvage croisement', 'remarquable ruines', 'sauvage rochers', 'entree-donjon colline', 'sauvage colline'] },
  { id: 'causses', nom: 'Les Causses-Croûtes', bloc: [1, 1], style: 'plateau', niveaux: [41, 47],
    sols: { base: ['cau-herbe', '#c2b67e'], second: ['cau-calcaire', '#d8cbb0'], chemin: ['cau-sentier', '#e2d3b0'], eau: ['cau-lavogne', '#86a3a0'], flancs: ['cau-roche', '#b9a888'] },
    accent: '#b5563c', feuille: '#8f9a5b', ombre: '#4b453b', ciel: ['#a7c3d3', '#f2e4c2'],
    decors: [['cau-rocher', 'obstacle', 1.5], ['cau-muret', 'obstacle', 0.8], ['cau-genevrier', 'obstacle', 1.3], ['cau-chardon', 'ambiance', 0.4], ['cau-cailloux', 'ambiance', 0.2], ['cau-buron', 'village', 2.2], ['cau-abreuvoir', 'village', 0.8], ['cau-porte', 'donjon', 2.6], ['cau-arche', 'remarquable', 3.4]],
    cartes: ['sauvage mur chemin-EO', 'sauvage gouffre', 'sauvage rochers', 'village place', 'sauvage croisement mur', 'sauvage falaise-S', 'sauvage lac', 'remarquable sommet', 'entree-donjon grotte'] },
  { id: 'landes', nom: 'Les Hauts-de-Cuisse', bloc: [0, -1], style: 'landes', niveaux: [48, 54],
    sols: { base: ['lan-bruyere', '#9c8c5e'], second: ['lan-tourbe', '#6d5540'], tiers: ['lan-mousse', '#8a9a55'], chemin: ['lan-sentier', '#c2a878'], eau: ['lan-mare', '#4d6b66'], flancs: ['lan-roche', '#7d6f60'] },
    accent: '#a05a82', feuille: '#75854a', ombre: '#3b342c', ciel: ['#8d9fae', '#e2cfa9'], meteo: 'brume',
    decors: [['lan-rocher-pilon', 'obstacle', 1.9], ['lan-genet', 'obstacle', 1.1], ['lan-souche', 'obstacle', 0.8], ['lan-touffe', 'ambiance', 0.5], ['lan-jonc', 'ambiance', 0.6], ['lan-poulailler', 'village', 2], ['lan-mangeoire', 'village', 0.8], ['lan-porte', 'donjon', 2.5], ['lan-menhir', 'remarquable', 3.6]],
    cartes: ['sauvage lac', 'sauvage rochers', 'remarquable colline', 'sauvage chemin-NS', 'village place', 'sauvage riviere-NS pont', 'entree-donjon', 'sauvage ruines clairiere', 'sauvage colline'] },
  { id: 'foret', nom: 'La Forêt-Noire', bloc: [1, 0], style: 'foret', niveaux: [55, 61],
    sols: { base: ['for-humus', '#6b5a3f'], second: ['for-copeaux', '#4e3828'], tiers: ['for-mousse', '#6f7d44'], chemin: ['for-chantilly', '#d9c7ad'], eau: ['for-kirsch', '#5f8a94'], flancs: ['for-roche', '#5b4a42'] },
    accent: '#c63d4a', feuille: '#5b6d3c', ombre: '#241c1e', ciel: ['#4d5a6a', '#c9b08f'], meteo: 'petales',
    decors: [['for-cerisier', 'obstacle', 2.2], ['for-souche', 'obstacle', 0.9], ['for-rocher', 'obstacle', 1.2], ['for-fougere', 'ambiance', 0.5], ['for-champignons', 'ambiance', 0.3], ['for-chalet', 'village', 2.5], ['for-tas-de-bois', 'village', 1], ['for-porte', 'donjon', 2.8], ['for-gateau', 'remarquable', 3.4]],
    cartes: ['sauvage bosquet clairiere', 'sauvage riviere-EO pont', 'sauvage clairiere', 'sauvage chemin-EO', 'village place', 'remarquable colline', 'sauvage riviere-NS', 'sauvage croisement', 'entree-donjon cimetiere'] },
  { id: 'lac', nom: 'Le Lac-Tose', bloc: [1, -1], style: 'lac', niveaux: [62, 68],
    sols: { base: ['lac-herbe', '#a7b883'], second: ['lac-beurre', '#ecd58f'], chemin: ['lac-sentier', '#e9dcb6'], eau: ['lac-lait', '#e4ecea'], flancs: ['lac-fromage', '#e3c47c'] },
    accent: '#5b84b5', feuille: '#7ea06a', ombre: '#4f5a55', ciel: ['#b9d3e2', '#f8efd6'], meteo: 'brume', peche: true,
    decors: [['lac-saule', 'obstacle', 2], ['lac-motte-de-beurre', 'obstacle', 1], ['lac-roseliere', 'obstacle', 1.1], ['lac-nenuphar', 'ambiance', 0.2], ['lac-trefle', 'ambiance', 0.3], ['lac-laiterie', 'village', 2.3], ['lac-bidons', 'village', 1], ['lac-porte', 'donjon', 2.5], ['lac-pot-a-lait', 'remarquable', 3.4]],
    cartes: ['sauvage lac', 'sauvage plage', 'village quai place', 'sauvage lac pont', 'remarquable lac', 'sauvage chemin-NS', 'sauvage bosquet', 'sauvage lac clairiere', 'entree-donjon lac'] },
  { id: 'monts', nom: "Les Monts d'Or", bloc: [2, -1], style: 'montagne', niveaux: [69, 75],
    sols: { base: ['mon-alpage', '#b3b35c'], second: ['mon-croute', '#d8a951'], chemin: ['mon-sentier', '#ead39a'], eau: ['mon-creme', '#f0e6cd'], flancs: ['mon-fromage', '#d99c3f'] },
    accent: '#a5522e', feuille: '#7c9048', ombre: '#4e3a22', ciel: ['#8fb6d6', '#f7e3b0'],
    decors: [['mon-roche-croute', 'obstacle', 1.5], ['mon-meleze', 'obstacle', 2.1], ['mon-meule', 'obstacle', 1], ['mon-gentiane', 'ambiance', 0.3], ['mon-herbe', 'ambiance', 0.4], ['mon-chalet', 'village', 2.4], ['mon-fontaine', 'village', 1.1], ['mon-porte', 'donjon', 2.8], ['mon-visage', 'remarquable', 4]],
    cartes: ['sauvage falaise-N', 'sauvage riviere-NS', 'remarquable sommet', 'village place', 'sauvage rochers', 'sauvage falaise-S', 'sauvage chemin-EO', 'sauvage lac', 'entree-donjon falaise-N'] },
  { id: 'gorges', nom: 'Les Gorges du Lardon', bloc: [2, 0], style: 'canyon', niveaux: [76, 82],
    sols: { base: ['gor-lard', '#c98a72'], second: ['gor-gras', '#ecd2bd'], chemin: ['gor-piste', '#e6bf9c'], eau: ['gor-bouillon', '#b9803a'], flancs: ['gor-strates', '#a4523f'] },
    accent: '#f0c05a', feuille: '#8f8a4d', ombre: '#4a2a26', ciel: ['#e2a87c', '#f8dcb4'],
    decors: [['gor-roche-lardee', 'obstacle', 1.6], ['gor-aiguille', 'obstacle', 2], ['gor-sechoir', 'obstacle', 1.1], ['gor-couenne', 'ambiance', 0.2], ['gor-herbe-seche', 'ambiance', 0.4], ['gor-fumoir', 'village', 2.4], ['gor-crochets', 'village', 1.5], ['gor-porte', 'donjon', 2.8], ['gor-pont-saucisson', 'remarquable', 2.2]],
    cartes: ['sauvage gouffre pont', 'sauvage riviere-NS pont', 'sauvage grotte', 'village place', 'remarquable gouffre pont', 'sauvage chemin-NS', 'sauvage rochers', 'entree-donjon grotte', 'sauvage falaise-N'] },
  { id: 'savane', nom: 'La Grande Savarine', bloc: [-1, 2], style: 'savane', niveaux: [83, 89],
    sols: { base: ['sav-herbe', '#d9b45e'], second: ['sav-terre', '#c98847'], chemin: ['sav-piste', '#ecca8a'], eau: ['sav-sirop', '#d08a3a'], flancs: ['sav-terre-cuite', '#a4622f'] },
    accent: '#8a3d2c', feuille: '#94a04a', ombre: '#4a3320', ciel: ['#f3b86a', '#fde7b7'],
    decors: [['sav-baobab', 'obstacle', 2.2], ['sav-termitiere', 'obstacle', 1.3], ['sav-buisson', 'obstacle', 0.9], ['sav-vanille', 'ambiance', 0.7], ['sav-herbes', 'ambiance', 0.6], ['sav-case', 'village', 2], ['sav-jarres', 'village', 0.9], ['sav-porte', 'donjon', 2.6], ['sav-savarin', 'remarquable', 3]],
    cartes: ['sauvage chemin-EO', 'sauvage lac', 'sauvage bosquet', 'entree-donjon rochers', 'sauvage croisement', 'village place etals', 'remarquable lac', 'sauvage clairiere', 'sauvage riviere-EO'] },
  { id: 'marais', nom: 'Le Marais-Chou', bloc: [0, -2], style: 'marais', niveaux: [90, 96],
    sols: { base: ['mar-herbe', '#8a9a5c'], second: ['mar-terreau', '#6a5440'], chemin: ['mar-halage', '#c4ab7e'], eau: ['mar-canal', '#51716a'], flancs: ['mar-berge', '#6e5a43'] },
    accent: '#8fbf5a', feuille: '#6f8c4a', ombre: '#2f3a34', ciel: ['#9eb0a8', '#e3dcbd'], meteo: 'brume', peche: true,
    decors: [['mar-chou-geant', 'obstacle', 1.1], ['mar-saule-tetard', 'obstacle', 2], ['mar-cloture', 'obstacle', 0.8], ['mar-jonc', 'ambiance', 0.7], ['mar-feuille-de-chou', 'ambiance', 0.3], ['mar-cabane', 'village', 2.2], ['mar-barque-seche', 'village', 0.8], ['mar-porte', 'donjon', 2.5], ['mar-epouvantail', 'remarquable', 3]],
    cartes: ['sauvage champs', 'village quai place', 'sauvage pont', 'sauvage jardin champs', 'sauvage riviere-NS pont', 'remarquable champs', 'sauvage chemin-EO', 'sauvage lac', 'entree-donjon cimetiere'] },
  { id: 'purenees', nom: 'Les Purénées', bloc: [-2, 2], style: 'neige', niveaux: [97, 104],
    sols: { base: ['pur-neige', '#eef0ea'], second: ['pur-puree', '#ead9a6'], chemin: ['pur-trace', '#d3dbe0'], eau: ['pur-glace', '#a9cfe0'], flancs: ['pur-roche', '#8f8f98'] },
    accent: '#7a5aa0', feuille: '#5f7f6c', ombre: '#4a5868', ciel: ['#b4cfe4', '#f6f1e6'], meteo: 'neige',
    decors: [['pur-sapin', 'obstacle', 2.1], ['pur-rocher', 'obstacle', 1.4], ['pur-congere', 'obstacle', 0.9], ['pur-touffe-gelee', 'ambiance', 0.4], ['pur-cailloux', 'ambiance', 0.2], ['pur-refuge', 'village', 2.4], ['pur-brasero', 'village', 1.1], ['pur-porte', 'donjon', 2.8], ['pur-glace-geante', 'remarquable', 3.8]],
    cartes: ['sauvage falaise-N', 'sauvage lac', 'sauvage rochers', 'village place', 'sauvage chemin-EO', 'sauvage bosquet', 'entree-donjon grotte', 'remarquable sommet', 'sauvage riviere-NS'] },
  { id: 'nationale', nom: 'La Nationale Sept-Épices', bloc: [2, 1], style: 'route', niveaux: [105, 112],
    sols: { base: ['nat-herbe', '#b5ad62'], second: ['nat-epices', '#c9652f'], tiers: ['nat-curcuma', '#e2a62e'], chemin: ['nat-goudron', '#7d7772'], eau: ['nat-fosse', '#6b8b86'], flancs: ['nat-talus', '#8d6d48'] },
    accent: '#d8c13a', feuille: '#8a9950', ombre: '#3f3830', ciel: ['#90c0dd', '#fae3ae'],
    decors: [['nat-platane', 'obstacle', 2.2], ['nat-glissiere', 'obstacle', 0.7], ['nat-sac-epices', 'obstacle', 0.9], ['nat-coquelicot', 'ambiance', 0.4], ['nat-herbe-folle', 'ambiance', 0.4], ['nat-auberge', 'village', 2.4], ['nat-pompe', 'village', 1.4], ['nat-porte', 'donjon', 2.6], ['nat-moulin-a-poivre', 'remarquable', 3.8]],
    cartes: ['sauvage champs chemin-NS', 'sauvage chemin-EO', 'sauvage champs', 'sauvage croisement', 'village place etals', 'sauvage chemin-NS', 'remarquable champs', 'sauvage pont riviere-EO', 'entree-donjon'] },
  { id: 'iles', nom: 'Les Îles Flottantes', bloc: [-2, -2], style: 'archipel', niveaux: [113, 120],
    sols: { base: ['ile-meringue', '#f5ead4'], second: ['ile-doree', '#e8c68c'], chemin: ['ile-caramel', '#cf8f45'], eau: ['ile-creme', '#f3dd92'], flancs: ['ile-meringue-cuite', '#dba962'] },
    accent: '#e58a9a', feuille: '#b9c58a', ombre: '#8a6a48', ciel: ['#a9d3ea', '#fff3cf'], meteo: 'petales', peche: true,
    decors: [['ile-pic-meringue', 'obstacle', 1.6], ['ile-arbre-a-sucre', 'obstacle', 2], ['ile-amande', 'obstacle', 0.9], ['ile-eclats', 'ambiance', 0.2], ['ile-fleur-de-sucre', 'ambiance', 0.4], ['ile-maison-choux', 'village', 2.3], ['ile-cruche', 'village', 1.2], ['ile-porte', 'donjon', 2.6], ['ile-tour-meringue', 'remarquable', 4]],
    cartes: ['sauvage pont', 'sauvage plage', 'remarquable sommet', 'village place quai', 'sauvage croisement', 'sauvage rochers', 'sauvage chemin-EO', 'entree-donjon', 'sauvage clairiere'] },
  { id: 'abyscuits', nom: 'Les Abyscuits', bloc: [-2, 0], style: 'abysses', niveaux: [121, 128],
    sols: { base: ['aby-sable', '#6f8794'], second: ['aby-vase', '#4b6474'], tiers: ['aby-biscuit', '#a78d6c'], chemin: ['aby-courant', '#8fa6ac'], flancs: ['aby-roche', '#3b5062'] },
    accent: '#f08a5a', feuille: '#4f9a8a', ombre: '#16242e', ciel: ['#1d3a4c', '#4d7f8c'],
    decors: [['aby-corail-gaufrette', 'obstacle', 1.7], ['aby-roche-boudoir', 'obstacle', 1.3], ['aby-palette', 'obstacle', 0.7], ['aby-algue', 'ambiance', 0.7], ['aby-coquille', 'ambiance', 0.2], ['aby-cloche', 'village', 2.2], ['aby-coffre', 'village', 0.8], ['aby-porte', 'donjon', 2.6], ['aby-epave', 'remarquable', 3.2]],
    cartes: ['sauvage gouffre', 'sauvage rochers', 'sauvage ruines', 'village place', 'remarquable ruines', 'sauvage clairiere', 'sauvage chemin-NS', 'entree-donjon gouffre', 'sauvage bosquet'] },
  { id: 'pleine-mer', nom: 'La Mer de Crème anglaise', bloc: [-2, -1], style: 'mer', niveaux: null,
    sols: { base: ['pmr-ponton', '#e3b45c'], second: ['pmr-ponton', '#e3b45c'], chemin: ['pmr-ponton', '#e3b45c'], eau: ['pmr-creme', '#f2dda0'], flancs: ['pmr-biscuit', '#b98a4a'] },
    accent: '#7a4a2b', feuille: '#8f9a5b', ombre: '#8a6a3a', ciel: ['#bfd3da', '#fbe7c0'], meteo: 'brume', peche: true,
    decors: [['pmr-ecueil', 'obstacle', 1.4], ['pmr-falaise', 'obstacle', 1.8], ['pmr-recif', 'obstacle', 1.2], ['pmr-galet', 'ambiance', 0.3], ['pmr-vanille', 'ambiance', 0.4], ['pmr-auberge', 'village', 2.6], ['pmr-barque', 'village', 1.2], ['pmr-cercle', 'remarquable', 3]],
    cartes: ['sauvage large', 'sauvage large rochers', 'sauvage large detroit', 'sauvage large recifs', 'sauvage large tourbillon', 'village quai place etals', 'sauvage plage falaise-N', 'sauvage large calme', 'remarquable plage rochers place'] },
  { id: 'bayou', nom: 'Le Bayou-Baisse', bloc: [-2, 1], style: 'mangrove', niveaux: [129, 136],
    sols: { base: ['bay-tourbe', '#8a7a4a'], second: ['bay-vase', '#5f5636'], chemin: ['bay-terre-battue', '#b59a62'], eau: ['bay-soupe', '#d3722b'], flancs: ['bay-racines', '#5a4128'] },
    accent: '#f2b13c', feuille: '#7f9a45', ombre: '#2e2a1c', ciel: ['#d98a4a', '#f7d69a'], meteo: 'brume', peche: true,
    decors: [['bay-fenouil-racines', 'obstacle', 2.2], ['bay-crouton', 'obstacle', 0.9], ['bay-souche', 'obstacle', 1], ['bay-jonc', 'ambiance', 0.7], ['bay-fougere', 'ambiance', 0.5], ['bay-cabane-pilotis', 'village', 2.3], ['bay-marmite', 'village', 1], ['bay-porte', 'donjon', 2.6], ['bay-marmite-geante', 'remarquable', 3]],
    cartes: ['sauvage lac', 'sauvage pont', 'sauvage bosquet', 'sauvage riviere-NS', 'remarquable lac', 'village quai', 'sauvage croisement', 'sauvage chemin-NS', 'entree-donjon'] },
  { id: 'steppe', nom: 'La Steppe-Tartare', bloc: [2, -2], style: 'steppe', niveaux: [137, 144],
    sols: { base: ['ste-herbe', '#b9a65c'], second: ['ste-hache', '#a8543f'], tiers: ['ste-herbe-haute', '#94934a'], chemin: ['ste-piste', '#d9be86'], eau: ['ste-oeuf', '#e8ad38'], flancs: ['ste-viande', '#8e4334'] },
    accent: '#f1c232', feuille: '#8d9149', ombre: '#43331f', ciel: ['#e8b56a', '#fbe8bd'],
    decors: [['ste-roche-hachee', 'obstacle', 1.4], ['ste-caprier', 'obstacle', 0.9], ['ste-totem-os', 'obstacle', 2], ['ste-hautes-herbes', 'ambiance', 0.7], ['ste-capres', 'ambiance', 0.3], ['ste-yourte', 'village', 1.9], ['ste-tonneau-moutarde', 'village', 1], ['ste-porte', 'donjon', 2.7], ['ste-oeuf-geant', 'remarquable', 2.8]],
    cartes: ['sauvage colline', 'sauvage chemin-EO', 'sauvage rochers', 'sauvage clairiere', 'village place', 'sauvage colline chemin-NS', 'remarquable colline', 'sauvage lac', 'entree-donjon'] },
  { id: 'miche', nom: 'Le Mont-Saint-Miche', bloc: [-1, -2], style: 'baie', niveaux: [145, 152],
    sols: { base: ['mic-farine', '#e9dcc0'], second: ['mic-farine-humide', '#cbb48e'], tiers: ['mic-herbu', '#b3b27a'], chemin: ['mic-digue', '#b79f82'], eau: ['mic-levain', '#a9b7a6'], flancs: ['mic-croute', '#b87c42'] },
    accent: '#8a5a34', feuille: '#96a062', ombre: '#55483a', ciel: ['#b3c8d4', '#f7ead0'], meteo: 'brume', peche: true,
    decors: [['mic-rocher-croute', 'obstacle', 1.5], ['mic-pieu', 'obstacle', 1.1], ['mic-miche', 'obstacle', 0.9], ['mic-herbe', 'ambiance', 0.4], ['mic-epi', 'ambiance', 0.4], ['mic-maison', 'village', 2.5], ['mic-pressoir', 'village', 1.3], ['mic-porte', 'donjon', 3], ['mic-abbaye', 'remarquable', 4]],
    cartes: ['sauvage plage', 'sauvage riviere-EO', 'sauvage rochers', 'sauvage chemin-EO', 'remarquable plage', 'sauvage quai', 'village place mur', 'sauvage chemin-NS', 'entree-donjon'] },
  { id: 'caves', nom: 'Les Caves de Roquefort-Knox', bloc: [0, 2], style: 'caves', niveaux: [153, 160],
    sols: { base: ['cav-dalle', '#8a8f94'], second: ['cav-moisissure', '#6d8fa0'], chemin: ['cav-dalle-usee', '#a9aca8'], eau: ['cav-ruissellement', '#3f6a7a'], flancs: ['cav-paroi', '#6a6f78'] },
    accent: '#7fc0e0', feuille: '#7aa8b4', ombre: '#1c2430', ciel: ['#26323f', '#51657a'],
    decors: [['cav-pilier', 'obstacle', 2.2], ['cav-tonneau', 'obstacle', 1], ['cav-etagere-fromages', 'obstacle', 1.6], ['cav-champignon', 'ambiance', 0.3], ['cav-flaque', 'ambiance', 0.1], ['cav-loge-affineur', 'village', 2], ['cav-balance', 'village', 1.2], ['cav-porte-blindee', 'donjon', 2.6], ['cav-roquefort-geant', 'remarquable', 3]],
    cartes: ['sauvage chemin-NS', 'village place', 'sauvage grotte', 'sauvage croisement', 'sauvage riviere-EO pont', 'sauvage clairiere', 'remarquable grotte', 'sauvage mur', 'entree-donjon'] },
  { id: 'patacombes', nom: 'Les Patacombes', bloc: null, parent: 'etal', style: 'catacombes', niveaux: [161, 168],
    sols: { base: ['pat-terre', '#8c7458'], second: ['pat-fane', '#6f6a4a'], chemin: ['pat-dalle', '#ab967a'], eau: ['pat-eau-claire', '#6fb0b8'], flancs: ['pat-mur-patates', '#a07a4c'] },
    accent: '#d8b45a', feuille: '#8a8a58', ombre: '#231c18', ciel: ['#2c2420', '#5f4c3a'], peche: true,
    decors: [['pat-colonne-patates', 'obstacle', 1.9], ['pat-tombe-gratin', 'obstacle', 0.9], ['pat-sacs', 'obstacle', 0.9], ['pat-germe', 'ambiance', 0.3], ['pat-epluchure', 'ambiance', 0.2], ['pat-chapelle', 'village', 2.2], ['pat-bougeoir', 'village', 1.4], ['pat-porte', 'donjon', 2.6], ['pat-trone', 'remarquable', 3]],
    cartes: ['sauvage cimetiere', 'sauvage chemin-NS', 'sauvage croisement', 'sauvage lac', 'village place', 'sauvage cour', 'sauvage ruines', 'remarquable cimetiere', 'entree-donjon'] },
  { id: 'boeuf', nom: 'La Côte de Bœuf', bloc: [1, -2], style: 'falaises', niveaux: [169, 176],
    sols: { base: ['boe-herbe', '#9aa65e'], second: ['boe-roche', '#c06a55'], chemin: ['boe-sentier', '#dcb591'], eau: ['boe-mer', '#4d8496'], flancs: ['boe-viande', '#a8402f'] },
    accent: '#f3ead6', feuille: '#7f8f4c', ombre: '#42231f', ciel: ['#8db6cc', '#f5dcc0'], meteo: 'embruns',
    decors: [['boe-roche-persillee', 'obstacle', 1.5], ['boe-haie', 'obstacle', 1], ['boe-os-a-moelle', 'obstacle', 1.7], ['boe-herbe-rase', 'ambiance', 0.3], ['boe-fleur-de-sel', 'ambiance', 0.3], ['boe-etable', 'village', 2.4], ['boe-billot', 'village', 0.9], ['boe-porte', 'donjon', 2.8], ['boe-phare-os', 'remarquable', 4]],
    cartes: ['sauvage falaise-N', 'sauvage chemin-EO', 'remarquable sommet', 'sauvage falaise-S', 'village place mur', 'sauvage rochers', 'sauvage plage', 'sauvage lac', 'entree-donjon falaise-S'] },
  { id: 'friches', nom: 'Les Friches-Cassées', bloc: [2, 2], style: 'friches', niveaux: [177, 184],
    sols: { base: ['fri-bitume', '#8b8a86'], second: ['fri-herbe-folle', '#8d9554'], tiers: ['fri-fissure', '#737069'], chemin: ['fri-bitume-clair', '#a9a69e'], eau: ['fri-flaque', '#6a7f84'], flancs: ['fri-beton', '#9c968a'] },
    accent: '#d9543a', feuille: '#8a9a4a', ombre: '#33343a', ciel: ['#9ba8b0', '#e8dcc0'],
    decors: [['fri-chariot-rouille', 'obstacle', 0.9], ['fri-enseigne-morte', 'obstacle', 2], ['fri-gravats', 'obstacle', 1], ['fri-ronce', 'ambiance', 0.4], ['fri-ticket', 'ambiance', 0.1], ['fri-hangar', 'village', 2.3], ['fri-brasero', 'village', 1], ['fri-porte', 'donjon', 2.6], ['fri-caddie-geant', 'remarquable', 3.4]],
    cartes: ['sauvage croisement', 'sauvage chemin-EO', 'sauvage ruines', 'village place', 'remarquable place', 'sauvage mur', 'sauvage lac', 'sauvage chemin-NS', 'entree-donjon'] },
  { id: 'centrale', nom: 'Le Massif-Centrale', bloc: [1, 2], style: 'beton', niveaux: [185, 192],
    sols: { base: ['cen-beton', '#a19f9b'], second: ['cen-gravier', '#8a8580'], tiers: ['cen-marquage', '#c9b64c'], chemin: ['cen-asphalte', '#6f7076'], eau: ['cen-bassin', '#5f7a80'], flancs: ['cen-beton-brut', '#7f7d7a'] },
    accent: '#e0c23a', feuille: '#8a9060', ombre: '#2b2d33', ciel: ['#8f979e', '#d8d2c4'], meteo: 'prospectus',
    decors: [['cen-conteneur', 'obstacle', 1.6], ['cen-palettes', 'obstacle', 1], ['cen-plot', 'obstacle', 0.7], ['cen-prospectus', 'ambiance', 0.1], ['cen-cone', 'ambiance', 0.4], ['cen-entrepot', 'village', 2.6], ['cen-barriere-peage', 'village', 1], ['cen-porte', 'donjon', 3], ['cen-tour-de-colis', 'remarquable', 4]],
    cartes: ['sauvage croisement', 'sauvage chemin-EO', 'sauvage quai', 'village place', 'sauvage cour', 'remarquable place', 'sauvage mur', 'entree-donjon', 'sauvage chemin-NS'] },
  { id: 'fournil', nom: 'Le Grand Fournil', bloc: null, parent: 'centrale', style: 'fournil', niveaux: [193, 200],
    sols: { base: ['fou-brique', '#a5614a'], second: ['fou-farine', '#dcc7a8'], chemin: ['fou-dalle', '#c48f6c'], eau: ['fou-braise', '#ee7a26'], flancs: ['fou-brique-noire', '#6f3b30'] },
    accent: '#ffb347', feuille: '#b08050', ombre: '#2a1512', ciel: ['#3a1a14', '#b4552c'], meteo: 'cendres',
    decors: [['fou-pilier-brique', 'obstacle', 2.2], ['fou-petrin', 'obstacle', 1.2], ['fou-sacs-farine', 'obstacle', 0.9], ['fou-farine-tas', 'ambiance', 0.2], ['fou-cendre', 'ambiance', 0.1], ['fou-fournil', 'village', 2.4], ['fou-pelle', 'village', 1.5], ['fou-porte', 'donjon', 3], ['fou-four-originel', 'remarquable', 4]],
    cartes: ['sauvage chemin-NS', 'sauvage croisement', 'village place', 'sauvage riviere-EO pont', 'remarquable place', 'sauvage cour', 'sauvage gouffre', 'sauvage mur', 'entree-donjon'] },
  { id: 'astrelier', nom: "L'Astrelier", bloc: null, style: 'ile', niveaux: [1, 12],
    sols: { base: ['ast-parquet-mousse', '#a8b46c'], second: ['ast-farine', '#ecdcb8'], chemin: ['ast-dalle', '#d9c194'], eau: ['ast-lait', '#dfe8e6'], flancs: ['ast-pierre-cuivre', '#a4744a'] },
    accent: '#d08a3c', feuille: '#7f9a58', ombre: '#3a2f40', ciel: ['#2c2450', '#8a5a7a'], meteo: 'petales',
    decors: [['ast-arbre-a-pain', 'obstacle', 2], ['ast-petrin', 'obstacle', 1.1], ['ast-sac-de-farine', 'obstacle', 0.8], ['ast-ble', 'ambiance', 0.5], ['ast-fleur', 'ambiance', 0.3], ['ast-atelier', 'village', 2.4], ['ast-etabli-ancien', 'village', 1], ['ast-porte', 'donjon', 2.6], ['ast-four-pere', 'remarquable', 3.6]],
    cartes: ['ile place etals', 'ile bosquet', 'ile lac', 'ile colline', 'ile jardin', 'ile rochers', 'village place', 'remarquable sommet', 'entree-donjon ruines'] }
];

const NOMS = ['du Nord-Ouest', 'du Nord', 'du Nord-Est', "de l'Ouest", 'du Milieu', "de l'Est", 'du Sud-Ouest', 'du Sud', 'du Sud-Est'];
/** Bords fermés par la nature : la mer, la montagne. */
const FERMES: Record<string, Partial<Record<number, CarteDef['sorties']>>> = {
  brie: { 0: { N: null, O: null }, 3: { O: null }, 6: { O: null }, 1: { N: null }, 2: { N: null } },
  pres: { 0: { O: null }, 3: { O: null }, 6: { O: null } },
  boeuf: { 0: { N: null }, 1: { N: null }, 2: { N: null, E: null }, 5: { E: null } },
  gorges: { 2: { E: null, N: null }, 5: { E: null }, 8: { E: null } },
  monts: { 2: { E: null }, 5: { E: null } },
  miche: { 0: { O: null }, 3: { O: null } },
  lac: { 0: { N: null }, 7: { S: null } },
  etal: { 0: { N: null }, 8: { S: null } },
  steppe: { 2: { E: null }, 5: { E: null } },
  friches: { 2: { E: null }, 5: { E: null }, 8: { E: null } }
};
const slug = (z: string, k: number) => `${z}.carte-${k + 1}`;

function zoneEssai(f: Fiche): { zone: ZoneDef; donjon: DonjonDef | null; monstres: MonstreDef[]; pnj: PnjDef[]; recoltes: RessourceRecolteDef[] } {
  const [a, b] = f.niveaux ?? [1, 10], n = (t: number) => Math.round(a + (b - a) * t);
  const monstre = (nom: string, role: MonstreDef['role'], niveaux: [number, number], o: Partial<MonstreDef> = {}): MonstreDef => ({
    id: `${f.id}-${nom}`, nom: `${nom} (${f.nom})`, zone: f.id, niveaux, role, comportement: 'colle', famille: nom, multiplicateurs: { victuailles: 1, degats: 1 }, cm: 6, pas: 3,
    ouverture: 1, rideau: 1, fauxFuyant: 1, conservation: {}, sorts: [], butin: [], xp: 1, ble: 1, dessin: nom, ...o
  } as MonstreDef);
  const monstres = [
    monstre('brute', 'tank', [a, n(0.6)]), monstre('piqueur', 'melee', [n(0.2), n(0.8)]), monstre('cracheur', 'tireur', [n(0.3), b]),
    monstre('soigneur', 'soigneur', [n(0.4), b]), monstre('rare', 'tank', [n(0.7), b], { rare: true, multiplicateurs: { victuailles: 2, degats: 1.4 } })
  ];
  const metiers = ['moissonneur', 'cueilleur', f.peche ? 'pecheur' : 'saunier', 'bucheron'] as const;
  const recoltes = metiers.map((m, k): RessourceRecolteDef => ({ id: `${f.id}-${m}`, nom: `${m} ${f.nom}`, metier: m, niveau: a + k, objet: `objet-${m}`, dessin: `${f.id}-${m}`, repousse: 240 + 60 * k, quantite: [1, 3], xp: 10 } as RessourceRecolteDef));
  const village = f.cartes.findIndex(c => c.startsWith('village')), porte = f.cartes.findIndex(c => c.startsWith('entree-donjon'));
  const roles: PnjDef['role'][] = ['marchand', 'etabli', 'quete', 'ambiance'];
  const pnj = roles.map((role): PnjDef => ({ id: `${f.id}-pnj-${role}`, nom: `${role} de ${f.nom}`, carte: slug(f.id, village), dessin: { genre: 'artisan' } as unknown as PnjDef['dessin'], role, dialogue: 'essai' }));
  pnj.push({ id: `${f.id}-pnj-artisan`, nom: `Artisan de ${f.nom}`, carte: `${f.id}.interieur`, dessin: { genre: 'artisan' } as unknown as PnjDef['dessin'], role: 'atelier', dialogue: 'essai' });
  if (porte >= 0) pnj.push({ id: `${f.id}-pnj-gardien`, nom: `Gardien de ${f.nom}`, carte: slug(f.id, porte), dessin: { genre: 'artisan' } as unknown as PnjDef['dessin'], role: 'donjon', dialogue: 'essai' });
  const { sols } = f;
  const zone: ZoneDef = {
    id: f.id, nom: f.nom, sousTitre: 'zone d’essai', niveaux: f.niveaux, bloc: f.bloc, ...(f.parent ? { parent: f.parent } : {}),
    biome: {
      palette: { dominante: sols.base[1], appui: sols.second[1], accent: f.accent, ciel: f.ciel, ombre: f.ombre },
      sols: { base: sols.base[0], secondaires: [sols.second[0], ...(sols.tiers ? [sols.tiers[0]] : [])], chemin: sols.chemin[0], ...(sols.eau ? { eau: sols.eau[0] } : {}) },
      flancs: sols.flancs[0],
      decors: f.decors.map(([nom, usage, hauteur]) => ({ id: nom, usage, hauteur, densite: 1, bloquant: usage !== 'ambiance' })),
      lumiere: { jour: '#fff6e6', soir: '#f2b48a', nuit: '#5a6aa8' }, ...(f.meteo ? { meteo: { type: f.meteo, frequence: 0.3 } } : {}), style: f.style
    },
    cartes: [...f.cartes.map((c, k): CarteDef => {
      const [role, ...traits] = c.split(' ') as [CarteDef['role'], ...string[]], x = k % 3, y = (k / 3) | 0;
      const voisin = (dx: number, dy: number) => (x + dx < 0 || x + dx > 2 || y + dy < 0 || y + dy > 2 ? undefined : slug(f.id, k + dx + 3 * dy));
      const liens = f.bloc || role === 'ile' || f.style === 'ile' ? undefined : { N: voisin(0, -1) ?? null, E: voisin(1, 0) ?? null, S: voisin(0, 1) ?? null, O: voisin(-1, 0) ?? null };
      const sorties = liens ?? FERMES[f.id]?.[k];
      return { id: slug(f.id, k), nom: `La carte ${NOMS[k]}`, pos: f.bloc ? [x, y] : null, role, traits, ...(sorties ? { sorties } : {}) };
    }), { id: `${f.id}.interieur`, nom: 'L’atelier', pos: null, role: 'interieur', traits: [] }],
    passages: [
      ...(f.parent ? [{ id: `${f.id}-escalier`, moyen: 'escalier' as const, carte: slug(f.parent, 4), vers: slug(f.id, village), texte: 'Descendre' }] : []),
      { id: `${f.id}-atelier`, moyen: 'porte', carte: slug(f.id, village), vers: `${f.id}.interieur`, texte: 'Entrer dans l’atelier' }
    ],
    monstres: monstres.filter(m => !m.rare).map(m => m.id), rares: [`${f.id}-rare`],
    groupes: f.niveaux ? [
      { composition: [`${f.id}-brute`], poids: 3 }, { composition: [`${f.id}-brute`, `${f.id}-piqueur`], poids: 3 }, { composition: [`${f.id}-piqueur`, `${f.id}-cracheur`], poids: 2 },
      { composition: [`${f.id}-brute`, `${f.id}-cracheur`, `${f.id}-soigneur`], poids: 2 }, { composition: [`${f.id}-brute`, `${f.id}-brute`, `${f.id}-piqueur`, `${f.id}-cracheur`], poids: 1, brigadeMin: 2 }
    ] : [],
    recoltes: recoltes.map((r, k) => ({ ressource: r.id, densite: [3, 2, 1, 2][k]! })), donjons: porte < 0 ? [] : [`donjon-${f.id}`], musique: 'essai', texteArrivee: '', texteLiberee: ''
  };
  const salle = (k: number, traits: string[]): CarteDef => ({ id: `${f.id}.salle-${k}`, nom: `Salle ${k}`, pos: null, role: 'salle', traits });
  const donjon: DonjonDef = {
    id: `donjon-${f.id}`, zone: f.id, nom: `Donjon de ${f.nom}`, niveau: b, cle: 'cle', porte: { carte: slug(f.id, porte) },
    salles: [{ carte: salle(1, []), groupes: [[`${f.id}-brute`]] }, { carte: salle(2, ['ruines']), groupes: [[`${f.id}-brute`]] }, { carte: salle(3, f.bloc ? ['gouffre'] : ['mur']), groupes: [[`${f.id}-brute`]] }],
    boss: `${f.id}-boss`, sallesBoss: { id: `${f.id}.boss`, nom: 'La salle du boss', pos: null, role: 'boss', traits: [] }, premierPassage: {}, texte: ''
  };
  return { zone, donjon: porte < 0 ? null : donjon, monstres, pnj, recoltes };
}

/** Couleur de chaque matière d'essai, pour l'aperçu. */
export const COULEURS: Record<string, string> = Object.fromEntries(FICHES.flatMap(f => Object.values(f.sols).map(([m, c]) => [m, c])));
/** Couleur des feuillages de chaque zone d'essai, pour l'aperçu. */
export const FEUILLAGES: Record<string, string> = Object.fromEntries(FICHES.map(f => [f.id, f.feuille]));

export const ZONES_ESSAI: readonly string[] = FICHES.map(f => f.id);

/** Le contenu d'essai ; `seulement` garde quelques zones, pour voir le monde incomplet. */
export function contenuEssai(seulement?: readonly string[]): Contenu {
  const fichiers: Fichiers = {}, sbires = ['tete-de-gondole', 'premier-prix', 'code-barreaux'];
  for (const f of FICHES) {
    if (seulement && !seulement.includes(f.id)) continue;
    const e = zoneEssai(seulement && f.parent && !seulement.includes(f.parent) ? { ...f, parent: undefined } as unknown as Fiche : f);
    const d = `donnees/zones/${f.id}/`;
    fichiers[`${d}zone.json`] = e.zone; if (e.donjon) fichiers[`${d}donjon.json`] = e.donjon; fichiers[`${d}monstres.json`] = e.monstres;
    fichiers[`${d}pnj.json`] = e.pnj; fichiers[`${d}recoltes.json`] = e.recoltes;
  }
  fichiers['donnees/communs/sbires.json'] = sbires.map(s => ({ id: s, nom: s, zone: null, niveaux: [1, 200], role: 'sbire', comportement: 'colle', famille: 'enseigne', multiplicateurs: { victuailles: 0.8, degats: 0.9 }, cm: 6, pas: 3, ouverture: 1, rideau: 1, fauxFuyant: 1, conservation: {}, sorts: [], butin: [], xp: 1, ble: 1, dessin: s }));
  return construire(fichiers);
}
