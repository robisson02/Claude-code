// Les listes fermées du contenu : icônes (docs/CASTING.md), formes des vêtements (docs/ARCHITECTURE.md §5), moyens de voyage…
import type { EmplacementObjet } from '../../src/types/contenu';

export const ICONES: readonly string[] = [
  // Fournil
  'pain-rond', 'baguette', 'croissant', 'brioche', 'biscuit', 'galette', 'pate-crue', 'farine-sac', 'farine-tas', 'levain-pot', 'miettes', 'gateau-part',
  'tarte', 'meringue', 'bonbon', 'chocolat', 'caramel', 'sucre-cube', 'miel-pot', 'confiture-pot',
  // Crèmerie
  'fromage-meule', 'fromage-part', 'beurre-motte', 'lait-bouteille', 'creme-bol', 'oeuf',
  // Boucherie
  'viande-tranche', 'jambon', 'saucisson', 'saucisse', 'os', 'gras', 'cuir', 'corne', 'sabot-corne', 'griffe', 'croc', 'queue',
  // Bêtes
  'plume', 'laine', 'fourrure', 'ecaille', 'coquillage', 'perle', 'arete', 'nageoire', 'tentacule', 'carapace', 'pince', 'aile', 'toile', 'venin', 'mue',
  // Potager
  'feuille', 'herbes', 'fleur', 'graines', 'gousse', 'baies', 'pomme', 'agrume', 'noix', 'champignon', 'racine', 'oignon', 'ail', 'piment',
  'pomme-de-terre', 'chou', 'carotte', 'epis', 'houblon', 'algue', 'epices',
  // Bois et pierre
  'buche', 'branche', 'ecorce', 'liege', 'resine', 'sel-cristal', 'sel-tas', 'craie', 'pierre', 'lingot', 'charbon', 'braise', 'gemme', 'glace', 'sable', 'argile',
  // Enseignes
  'etiquette', 'ticket', 'carton', 'ressort', 'boulon', 'neon', 'cable', 'tole', 'film', 'bouchon', 'capsule', 'jeton', 'roue', 'puce', 'ampoule',
  // À manger et à boire
  'fiole', 'soupe-bol', 'bouteille', 'tasse', 'gourde', 'pain-de-route', 'sandwich', 'conserve',
  // Divers
  'cle', 'cle-croute', 'lettre', 'parchemin', 'livre', 'plan', 'clochette', 'panier', 'coffret', 'ficelle', 'tissu', 'poudre-etoile', 'cendre', 'encre',
  // Composée (outils/art/composes/_chasse.py)
  'tresse',
  // À table (outils/art/composes/_plats.py) : pains, soupes, plats, doses d'épices
  'miche', 'couronne', 'quignon', 'tranche', 'tartine', 'mouillettes', 'triangles', 'pantoufle', 'pains-jumeaux', 'pain-au-lait', 'pain-chocolat',
  'pain-de-mie', 'pain-epice', 'pain-forteresse', 'pain-fourre', 'pain-geant', 'pain-graines', 'pain-ile', 'pain-noix', 'pain-planche', 'pain-roue',
  'pain-surprise',
  'soupe-veloute', 'soupe-gratinee', 'soupe-poisson', 'soupe-tasse', 'soupe-epicee', 'soupe-caillou', 'soupe-fruits', 'soupiere', 'marmite',
  'bol-breton', 'louche-pleine', 'goutte',
  'assiette', 'cocotte', 'coquillages-plat', 'coupe-crevettes', 'couscous', 'croque', 'fondue', 'gratin', 'legumes-farcis', 'omelette',
  'poisson-plat', 'quiche', 'riz', 'steak', 'tourte', 'volaille', 'epices-pincee', 'epices-cuillere', 'epices-louche',
  // Clés des donjons (outils/art/composes/_cles.py)
  'cle-antimite', 'cle-des-songes', 'passe-courant', 'cle-de-huit', 'cle-a-sardines', 'cle-de-cuisse', 'pied-de-biche', 'paille-partout',
  'cle-de-saint-frusquin', 'cle-de-sous-sol', 'cle-d-impulsion', 'cle-des-champs', 'cle-mentine', 'cle-a-mollets', 'cleramel', 'cle-de-douze',
  'cle-de-bras', 'mot-cle', 'cle-de-sole', 'cle-sous-la-porte', 'cle-psydre', 'cle-a-corned-beef', 'cle-en-kit', 'rat-cle', 'cle-a-remonter',
  'cle-de-contact', 'ebauche-de-cle'
];

/** Formes d'un équipement selon son emplacement : les mêmes pour l'icône et pour l'aspect sur l'artisan. */
export const FORMES_EQUIPEMENT: Record<EmplacementObjet, readonly string[]> = {
  toque: ['toque', 'calot', 'beret', 'casquette', 'bonnet', 'chapeau', 'couronne', 'foulard', 'casque', 'serre-tete', 'capuche'],
  tablier: ['tablier', 'blouse', 'tunique', 'gilet', 'veste', 'cape', 'salopette', 'plastron'],
  ceinture: ['cordon', 'ceinture', 'sacoche', 'chaine'],
  sabots: ['sabots', 'bottes', 'chaussons', 'souliers', 'espadrilles'],
  outil: ['rouleau', 'couteau', 'hachoir', 'louche', 'fouet', 'spatule', 'harpon', 'canne', 'rape', 'poele', 'pelle', 'serpette', 'pilon', 'ciseau'],
  // Ces emplacements ne se voient pas sur l'artisan : ces formes ne servent qu'à l'icône.
  medaille: ['medaille', 'collier', 'broche'],
  bague: ['bague', 'anneau'],
  mascotte: ['mascotte'],
  monture: ['monture'],
  feve: ['feve']
};
export const MOTIFS: readonly string[] = ['uni', 'rayures', 'carreaux', 'pois', 'losanges', 'vichy', 'etoiles', 'epis', 'ecailles', 'broderie'];
export const ORNEMENTS: readonly string[] = ['plume', 'epingle', 'ruban', 'bouton', 'epi', 'fleur', 'medaillon', 'grelot'];

/** Familles d'outils (BIBLE §3.3) et forme dessinée qui leur correspond. */
export const FAMILLES_OUTILS: Record<string, string> = {
  'rouleau': 'rouleau', 'couteau': 'couteau', 'hachoir': 'hachoir', 'louche': 'louche', 'fouet': 'fouet', 'spatule': 'spatule', 'harpon': 'harpon',
  'canne-a-peche': 'canne', 'feuille-de-boucher': 'hachoir', 'rape': 'rape', 'poele': 'poele', 'pelle-a-enfourner': 'pelle', 'serpette': 'serpette',
  'pilon': 'pilon', 'ciseau': 'ciseau'
};

export const ROLES_CARTE: readonly string[] = ['village', 'sauvage', 'entree-donjon', 'remarquable', 'salle', 'boss', 'interieur', 'ile'];
export const TRAITS_CARTE: readonly string[] = ['riviere-NS', 'riviere-EO', 'chemin-NS', 'chemin-EO', 'croisement', 'place', 'clairiere', 'bosquet', 'champs',
  'ruines', 'rochers', 'falaise-N', 'falaise-S', 'lac', 'pont', 'colline', 'gouffre', 'mur', 'etals', 'cour', 'grotte', 'sommet', 'plage', 'quai', 'jardin',
  'cimetiere', 'large', 'recifs', 'detroit', 'tourbillon', 'calme'];
export const STYLES_CARTE: readonly string[] = ['champs', 'ville', 'cote', 'desert', 'plateau', 'landes', 'foret', 'lac', 'montagne', 'canyon', 'savane', 'marais',
  'neige', 'route', 'archipel', 'abysses', 'mangrove', 'steppe', 'baie', 'caves', 'catacombes', 'falaises', 'friches', 'beton', 'fournil', 'ile', 'mer'];
export const METEOS: readonly string[] = ['pluie', 'neige', 'brume', 'sable', 'feuilles', 'prospectus', 'embruns', 'petales', 'cendres'];
export const MOYENS: readonly string[] = ['marche', 'pont', 'passe-plat', 'monte-plats', 'toboggan', 'four-banal', 'grande-pelle', 'sieste', 'barque', 'cloche',
  'escalier', 'tapis-roulant', 'chariot', 'retour-au-four', 'porte'];
export const PANNEAUX: readonly string[] = ['sac', 'artisan', 'sorts', 'metiers', 'etabli', 'quetes', 'carte', 'bestiaire', 'succes', 'comptoir', 'garde-manger',
  'boutique', 'brigade', 'concours', 'service', 'chasse', 'primes', 'lexique', 'reglages', 'fiche-objet', 'fiche-monstre', 'fiche-groupe', 'creation', 'titre'];
export const COMMANDES: readonly string[] = ['sans-contact', 'fait-minute', 'a-la-chaine', 'fait-main', 'sans-sel', 'plan-de-travail', 'une-seule-cuisson',
  'service-en-salle'];
export const METIERS: readonly string[] = ['moissonneur', 'cueilleur', 'pecheur', 'saunier', 'bucheron', 'cuisinier', 'outilleur', 'couturier', 'sabotier',
  'orfevre', 'eleveur'];
export const METIERS_RECOLTE: readonly string[] = METIERS.slice(0, 5);
/** Ce que fabrique chaque métier d'artisanat (BIBLE §6.2) : emplacements d'équipement et types d'objets. */
export const FABRIQUE: Record<string, readonly string[]> = {
  cuisinier: ['consommable', 'cle', 'epice', 'ressource'], outilleur: ['outil', 'cle', 'ressource'], couturier: ['toque', 'tablier', 'ressource'],
  sabotier: ['ceinture', 'sabots', 'ressource'], orfevre: ['medaille', 'bague', 'ressource'], eleveur: ['mascotte', 'monture', 'consommable', 'ressource']
};
