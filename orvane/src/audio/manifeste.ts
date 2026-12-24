// Le catalogue du son : chaque bruitage avec la phrase qui dit ce qu'on entend, les musiques, les fonds naturels, et les
// tables qui relient un sol, un métier ou un style de carte au bon son. Les recettes sont dans recettes/, une par nom.
import type { MetierId } from '../types/contenu';

export type Famille = 'interface' | 'exploration' | 'combat' | 'jingle' | 'artisanat' | 'boss';

export interface FicheEffet {
  famille: Famille;
  texte: string;
  /** Force voulue à l'oreille (la finition y amène chaque son) ; 'normal' par défaut. */
  niveau?: 'discret' | 'normal' | 'fort';
  /** Versions différentes, tirées au hasard pour ne pas entendre deux fois le même pas ; 1 par défaut. */
  variantes?: number;
  /** Variation de hauteur au hasard, en demi-tons de part et d'autre ; 0,5 par défaut, 0 pour ce qui se chante. */
  flou?: number;
  /** Quand toutes les voix sont prises, les petites cèdent la place ; 1 par défaut, 0 pour les pas, 3 pour les jingles. */
  priorite?: number;
  /** La musique s'efface le temps de l'entendre. */
  efface?: true;
  /** Un enregistrement de public/ressources/sons/ qui remplace la recette, ou une liste (une version chacun) : 'porte.mp3'. Il est
   *  coupé, fondu et mis au même niveau que les autres. S'il manque ou ne se lit pas, la recette joue. */
  fichier?: string | readonly string[];
}

export const EFFETS = {
  // Interface
  'toucher': { famille: 'interface', niveau: 'discret', texte: 'Un doigt tapote la planche à découper.' },
  'ouvrir': { famille: 'interface', niveau: 'discret', texte: 'Le tiroir du comptoir glisse et s’ouvre.' },
  'fermer': { famille: 'interface', niveau: 'discret', texte: 'Le tiroir se referme, sans claquer.' },
  'onglet': { famille: 'interface', niveau: 'discret', texte: 'Une fiche de recette en carton bascule.' },
  'refus': { famille: 'interface', texte: 'Deux coups sourds de louche sur le billot : non.', flou: 0 },
  'valider': { famille: 'interface', texte: 'Deux notes de bois qui montent : c’est noté.', flou: 0 },
  'ble': { famille: 'interface', texte: 'Deux pièces de Blé tintent, quelques grains roulent.', variantes: 2 },
  'objet': { famille: 'interface', texte: 'Un sachet de kraft s’ouvre : c’est pour vous.', flou: 0 },
  'equiper': { famille: 'interface', texte: 'On noue le tablier, la boucle se ferme.' },
  'page': { famille: 'interface', niveau: 'discret', texte: 'Une page du livre de recettes se tourne.', variantes: 2 },
  'craie': { famille: 'interface', niveau: 'discret', texte: 'La craie écrit sur l’ardoise, sans crisser.', variantes: 2 },
  'tampon': { famille: 'interface', texte: 'Un bon coup de tampon sur le papier.' },

  // Exploration
  'pas-herbe': { famille: 'exploration', niveau: 'discret', variantes: 4, priorite: 0, texte: 'L’herbe se froisse sous le sabot.' },
  'pas-pierre': { famille: 'exploration', niveau: 'discret', variantes: 4, priorite: 0, texte: 'Un sabot de bois sur le pavé.' },
  'pas-bois': { famille: 'exploration', niveau: 'discret', variantes: 4, priorite: 0, texte: 'Une planche creuse répond au talon.' },
  'pas-sable': { famille: 'exploration', niveau: 'discret', variantes: 4, priorite: 0, texte: 'Le sable s’écrase et file.' },
  'pas-neige': { famille: 'exploration', niveau: 'discret', variantes: 4, priorite: 0, texte: 'La neige se tasse en croustillant.' },
  'pas-eau': { famille: 'exploration', niveau: 'discret', variantes: 4, priorite: 0, texte: 'Un pied dans la flaque.' },
  'trot': { famille: 'exploration', niveau: 'discret', variantes: 4, priorite: 0, texte: 'Deux sabots de corne, tac-a-tac, comme deux noix de coco.' },
  'roues': { famille: 'exploration', niveau: 'discret', variantes: 4, priorite: 0, texte: 'Les roues tressautent sur un caillou, l’essieu couine.' },
  'calin': { famille: 'exploration', variantes: 3, texte: 'La mascotte pousse un petit cri de joie.' },
  'recolte-moissonneur': { famille: 'exploration', texte: 'La faucille passe, les épis se couchent.' },
  'recolte-cueilleur': { famille: 'exploration', texte: 'La tige casse net, le fruit tombe dans le panier.' },
  'recolte-pecheur': { famille: 'exploration', texte: 'Le moulinet cliquette, le bouchon plonge.' },
  'recolte-saunier': { famille: 'exploration', texte: 'Un coup de pic, et les cristaux dégringolent.' },
  'recolte-bucheron': { famille: 'exploration', texte: 'La hache mord la bûche, un éclat saute.' },
  'porte': { famille: 'exploration', texte: 'Le loquet, le gond qui grince un peu, le battant.' },
  'four': { famille: 'exploration', texte: 'La porte de fonte, puis la flamme qui prend.' },
  'coffre': { famille: 'exploration', texte: 'Le verrou saute, le couvercle s’ouvre sur ce qui brille.', flou: 0 },

  // Combat : la conduite du tour
  'engager': { famille: 'combat', texte: 'Deux coups de louche sur la marmite : au travail !', niveau: 'fort', priorite: 2, flou: 0 },
  'tour': { famille: 'combat', texte: 'La sonnette du comptoir : à vous !', priorite: 2, flou: 0 },
  'dix-secondes': { famille: 'combat', texte: 'La minuterie de cuisine s’impatiente.', priorite: 2, flou: 0 },
  'tic': { famille: 'combat', niveau: 'discret', texte: 'Un cran de la minuterie.', flou: 0.15 },
  // Combat : les éléments
  'lancer-flambee': { famille: 'combat', texte: 'La poêle flambe d’un coup.' },
  'impact-flambee': { famille: 'combat', texte: 'Une bouffée de flammes, puis le beurre qui grésille.' },
  'lancer-eaudace': { famille: 'combat', texte: 'Un seau d’eau prend son élan.' },
  'impact-eaudace': { famille: 'combat', texte: 'L’eau éclabousse et retombe en gouttes.' },
  'lancer-terroir': { famille: 'combat', texte: 'La terre gronde et remonte.' },
  'impact-terroir': { famille: 'combat', texte: 'Une grosse motte s’écrase, des miettes roulent.' },
  'lancer-souffle': { famille: 'combat', texte: 'Un courant d’air file à travers le fournil.' },
  'impact-souffle': { famille: 'combat', texte: 'Pouf : un nuage de farine.' },
  'lancer-eclair': { famille: 'combat', texte: 'Le glaçage se charge et grésille.' },
  'impact-eclair': { famille: 'combat', texte: 'Un éclair craque, le sucre tinte.' },
  'lancer-neutre': { famille: 'combat', texte: 'Un ustensile fend l’air.' },
  'impact-neutre': { famille: 'combat', texte: 'Un pâton claque sur le marbre.' },
  // Combat : les gestes
  'coup-de-maitre': { famille: 'combat', texte: 'La lame chante, trois notes d’or.', niveau: 'fort', priorite: 2, flou: 0 },
  'soin': { famille: 'combat', texte: 'Une soupe chaude : quatre notes douces qui montent.', flou: 0 },
  'bouclier': { famille: 'combat', texte: 'Un grand couvercle se pose et résonne.' },
  'parade': { famille: 'combat', texte: 'Le coup s’étouffe contre le couvercle.' },
  'bond': { famille: 'combat', texte: 'Le tablier claque, on saute, on retombe.' },
  'poussee': { famille: 'combat', texte: 'On pousse, les semelles glissent.' },
  'choc': { famille: 'combat', texte: 'On finit dans les caisses.' },
  'piege-pose': { famille: 'combat', texte: 'Le ressort se tend, le cran s’accroche.' },
  'piege-declenche': { famille: 'combat', texte: 'Clac : la tapette se referme.' },
  'fournee': { famille: 'combat', texte: 'La fournée éclate, la croûte vole en miettes.', niveau: 'fort' },
  'invocation': { famille: 'combat', texte: 'La pâte lève, fait des bulles et hop : quelqu’un en sort.', flou: 0 },
  'chute': { famille: 'combat', texte: 'Il rend son tablier : on s’affale, une cuillère roule.' },
  'bonus': { famille: 'combat', texte: 'Deux petites notes vives : ça va mieux.', flou: 0 },
  'malus': { famille: 'combat', texte: 'Un « ploc » mou qui descend : ça va moins bien.' },
  'croquer': { famille: 'combat', texte: 'Un bon coup de dents dans la croûte.', variantes: 2 },

  // Jingles
  'victoire': { famille: 'jingle', texte: 'Petit air de fête : accordéon, bois et clochettes.', niveau: 'fort', priorite: 3, flou: 0, efface: true },
  'defaite': { famille: 'jingle', texte: 'L’air retombe, et un couvercle tourne jusqu’à s’arrêter.', priorite: 3, flou: 0, efface: true },
  'niveau': { famille: 'jingle', texte: 'La pâte monte, les notes aussi, et tout scintille.', niveau: 'fort', priorite: 3, flou: 0, efface: true },
  'succes': { famille: 'jingle', texte: 'Ta-daa, et la sonnette du comptoir.', niveau: 'fort', priorite: 3, flou: 0, efface: true },
  'quete-acceptee': { famille: 'jingle', texte: 'Le bon de commande se déroule, deux notes promettent.', priorite: 3, flou: 0 },
  'quete-finie': { famille: 'jingle', texte: 'Coup de tampon, puis quatre notes satisfaites.', niveau: 'fort', priorite: 3, flou: 0, efface: true },
  'zone-liberee': { famille: 'jingle', texte: 'Les volets se lèvent et les cloches du village répondent.', niveau: 'fort', priorite: 3, flou: 0, efface: true },

  // Artisanat
  'petrir': { famille: 'artisanat', texte: 'La pâte se plie, colle un peu et claque.', variantes: 2 },
  'marteler': { famille: 'artisanat', texte: 'Trois coups de marteau sur le fer-blanc.' },
  'coudre': { famille: 'artisanat', texte: 'L’aiguille pique, le fil file, les ciseaux coupent.' },

  // Boss
  'boss-grondement': { famille: 'boss', texte: 'Une Grande Enseigne se réveille et gronde.', niveau: 'fort', priorite: 3, flou: 0.3 },
  'boss-rire': { famille: 'boss', texte: 'La caisse enregistreuse ricane, et le tiroir s’ouvre.', niveau: 'fort', priorite: 3, flou: 0 },
  'boss-annonce': { famille: 'boss', texte: 'Deux coups de grosse marmite : attention aux cases.', priorite: 2, flou: 0 }
} as const satisfies Record<string, FicheEffet>;

export type NomEffet = keyof typeof EFFETS;
export const NOMS_EFFETS = Object.keys(EFFETS) as NomEffet[];
export const ficheEffet = (nom: string): FicheEffet | undefined => (EFFETS as Record<string, FicheEffet>)[nom];
/** Combien de versions un bruitage possède. */
export const versionsDe = (f: FicheEffet | undefined): number => (typeof f?.fichier === 'string' ? 1 : f?.fichier?.length || (f?.variantes ?? 1));

// ---------------------------------------------------------------------------------------------------------------------
// Musiques et fonds naturels
// ---------------------------------------------------------------------------------------------------------------------

export type NomAmbiance = 'foret' | 'mer' | 'marche' | 'grotte' | 'neige' | 'nuit' | 'usine' | 'four';

export interface FicheAmbiance {
  texte: string;
  /** Un enregistrement de public/ressources/sons/ qui remplace le fond fabriqué, le jour ou la nuit ; il tourne en boucle. */
  fichier?: string;
  fichierNuit?: string;
}
/** Fonds naturels : ce qu'on entend, et ce qu'ils disent la nuit. */
export const AMBIANCES: Readonly<Record<NomAmbiance, FicheAmbiance>> = {
  foret: { texte: 'Le vent dans les feuilles, des oiseaux ; la nuit, des grillons et une chouette.' },
  mer: { texte: 'Des vagues qui vont et viennent, une mouette au loin.' },
  marche: { texte: 'La rumeur des étals, une caisse posée, une pièce qui tinte.' },
  grotte: { texte: 'Un souffle grave et des gouttes qui résonnent.' },
  neige: { texte: 'Un vent haut et feutré, un paquet de neige qui tombe.' },
  nuit: { texte: 'Des grillons, une brise, une chouette.' },
  usine: { texte: 'Un tapis roulant qui ronronne et cliquette en mesure.' },
  four: { texte: 'Un feu de bois : le ronron, les craquements, une bûche qui glisse.' }
};

export type NomMusique = 'titre' | 'astrelier' | 'grand-etal' | 'paisible' | 'sauvage' | 'sombre' | 'donjon' | 'combat' | 'boss' | 'final';

export interface FicheMusique {
  texte: string;
  /** Silence entre deux passages, en secondes [min, max] ; [0, 0] : la boucle s'enchaîne. */
  silence: readonly [number, number];
  /** Durée du fondu d'entrée, en secondes. */
  entree: number;
  /** Volume propre du fichier (1 par défaut), pour en corriger un trop fort ou trop doux. */
  volume?: number;
  /** Fond naturel joué avec la nappe de secours quand personne n'en a demandé. */
  fond: NomAmbiance | null;
}

/** Fichiers attendus : public/ressources/musiques/<id>.mp3. Un fichier absent est remplacé par la nappe du même nom. */
export const MUSIQUES: Readonly<Record<NomMusique, FicheMusique>> = {
  'titre': { texte: 'Le fournil s’éveille avant l’aube.', silence: [4, 8], entree: 1.5, fond: 'four' },
  'astrelier': { texte: 'L’atelier céleste, les étoiles en sucre.', silence: [8, 18], entree: 2, fond: 'four' },
  'grand-etal': { texte: 'La ville au marché : une valse de comptoir.', silence: [10, 22], entree: 1.6, fond: 'marche' },
  'paisible': { texte: 'Les pays doux, au pas de promenade.', silence: [12, 28], entree: 2, fond: 'foret' },
  'sauvage': { texte: 'Les grands espaces, le vent, le tambour au loin.', silence: [12, 28], entree: 2, fond: 'foret' },
  'sombre': { texte: 'Les pays que l’Enseigne a éteints.', silence: [12, 26], entree: 2.4, fond: 'neige' },
  'donjon': { texte: 'Les couloirs, le pas feutré, les gouttes.', silence: [6, 14], entree: 2, fond: 'grotte' },
  'combat': { texte: 'Les ustensiles s’entrechoquent en mesure.', silence: [0, 0], entree: 0.5, fond: null },
  'boss': { texte: 'La grande marmite bat, l’Enseigne approche.', silence: [0, 0], entree: 0.5, fond: null },
  'final': { texte: 'L’Élé-Clair au Nid d’Orage.', silence: [0, 0], entree: 0.6, fond: null }
};
export const ficheMusique = (id: string): FicheMusique | undefined => (MUSIQUES as Record<string, FicheMusique>)[id];
/** Les zones écrivent « pays-paisible » pour « paisible » : c'est le même morceau. */
export const nomMusique = (id: string): string => id.replace(/^pays-/, '');

// ---------------------------------------------------------------------------------------------------------------------
// Du monde vers le son
// ---------------------------------------------------------------------------------------------------------------------

/** Les sols qui ne font pas un bruit d'herbe, du plus précis au plus vague. On cherche des mots entiers : les « copeaux » ne sont pas de
 *  l'eau. Aucun de ces mots ne doit figurer dans un nom de zone (« lac », « marais ») : il précède celui du sol. Une seule exception, ENTETE. */
const SOLS = ([
  ['pas-eau', 'sables-d-olonne-caramel'], ['pas-neige', 'croute-de-sel'],
  ['pas-bois', 'planche planches plancher bois ponton parquet plan-de-travail caille-botis carton tapis-roulant rouleaux saucissons baguettes plaques tablettes cageots batonnets'],
  ['pas-pierre', 'pave paves dalle dalles carrelage carreaux tomettes damier brique briques ardoise ardoises beton bitume asphalte goudron parking acier metal tole mailles roche pierre marbre calcaire croute digue passage rondelles grenailles lard caramel glace'],
  ['pas-eau', 'eau mer flaque lait creme bouillon vase boue canal maree jus kirsch menthe levain cafe sauce oeillets pate'],
  ['pas-neige', 'neige farine givre chantilly meringue blancs puree beurre fromage duvet genoise savarin'],
  ['pas-sable', 'sable sucre dune plage sel cassonade poivre speculoos boudoirs biscuit biscuits galette craquele croutons miettes draille coquilles sciure gravier']
] as const).map(([pas, mots]) => [new RegExp(`(^|-)(${mots.replaceAll(' ', '|')})(-|$)`), pas] as const);
/** Le nom de la Mer de Crème anglaise dirait « eau » jusque sur ses quais. */
const ENTETE = /^mer-de-creme(-|$)/;
/** Le pas qui va avec une matière de sol (BiomeDef.sols, matières du générateur) ; herbe, terre, mousse, paille et inconnus : l'herbe. */
export const pasPour = (matiere: string): NomEffet => {
  const mot = matiere.replace(ENTETE, '');
  return SOLS.find(([r]) => r.test(mot))?.[1] ?? 'pas-herbe';
};

/** Le geste de chaque métier : récolte sur la carte, fabrication à l'établi. */
export const GESTES: Readonly<Record<MetierId, NomEffet>> = {
  moissonneur: 'recolte-moissonneur', cueilleur: 'recolte-cueilleur', pecheur: 'recolte-pecheur', saunier: 'recolte-saunier', bucheron: 'recolte-bucheron',
  cuisinier: 'petrir', outilleur: 'marteler', couturier: 'coudre', sabotier: 'recolte-bucheron', orfevre: 'marteler', eleveur: 'petrir'
};

const STYLES: Readonly<Record<string, NomAmbiance>> = {
  champs: 'foret', ville: 'marche', cote: 'mer', desert: 'neige', plateau: 'foret', landes: 'neige', foret: 'foret', lac: 'mer', montagne: 'neige', canyon: 'grotte',
  savane: 'foret', marais: 'foret', neige: 'neige', route: 'usine', archipel: 'mer', abysses: 'grotte', mangrove: 'foret', steppe: 'neige', baie: 'mer', caves: 'grotte',
  catacombes: 'grotte', falaises: 'mer', friches: 'neige', beton: 'usine', fournil: 'four', ile: 'four', mer: 'mer'
};
/** Fond naturel d'un style de carte (BiomeDef.style), quand la zone n'en donne pas. */
export const ambiancePour = (style: string): NomAmbiance | null => STYLES[style] ?? null;
