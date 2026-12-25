// Le catalogue des décors d'une carte : ceux du biome, rangés par rôle, complétés par quelques décors communs.
import type { Alea, Plage } from '../../types/commun';
import type { BiomeDef } from '../../types/contenu';

export type Genre =
  | 'arbre' | 'roche' | 'mur' | 'haie' | 'cloture' | 'maison' | 'etal' | 'lampe' | 'puits' | 'caisse' | 'tonneau' | 'tombe' | 'colonne'
  | 'meule' | 'porte' | 'four' | 'bateau' | 'plante' | 'divers';
export type Usage = 'obstacle' | 'ambiance' | 'village' | 'donjon' | 'remarquable';
export type Pres = 'bord' | 'eau' | 'chemin' | 'mur' | 'coin';

export interface Modele {
  id: string;
  genre: Genre;
  usage: Usage;
  bloquant: boolean;
  /** En cases ; un artisan mesure environ 1,1. */
  hauteur: number;
  taille: Plage;
  densite: number;
  pres?: Pres;
}

/** Au-dessus de cette hauteur, un décor cache celui qui passe derrière : on n'en met pas devant une clairière. */
export const HAUT = 1.3;

// L'ordre compte : le premier genre reconnu dans l'identifiant gagne.
const MOTS: readonly [Genre, RegExp][] = [
  ['porte', /porte|portail|entree|gueule|guichet|sas/],
  ['four', /four(neau)?($|-)|cheminee|atre/],
  ['bateau', /bateau|barque|pirogue|radeau|epave|gondole/],
  ['maison', /maison|echoppe|chalet|cabane|hutte|refuge|bergerie|grange|moulin|ferme|boutique|hangar|entrepot|yourte|tente|paillote|abri|poulailler|buron|remise|cellier|baraque|roulotte|kiosque|auberge|cahute|bicoque|masure|logis|chapelle|halle|immeuble|chaumiere|mas($|-)/],
  ['etal', /etal|stand|comptoir|presentoir|gondole|rayon/],
  ['lampe', /lanterne|lampadaire|reverbere|lampe|fanal|torche|brasero|bougie|neon|enseigne|phare/],
  ['puits', /puits|fontaine|abreuvoir|pompe|lavoir|bassin/],
  ['tombe', /tombe|croix|stele|ossuaire|cercueil|crane|ossement|sepulture/],
  ['mur', /mur($|-|et|aille)|rempart|cloison|facade|parapet|rideau|vitrine/],
  ['haie', /haie|bocage|taillis|fourre/],
  ['cloture', /cloture|barriere|enclos|piquet|pilotis|pieu|palissade|bouchot|glissiere|grillage/],
  ['colonne', /colonne|pilier|obelisque|poteau|totem|statue|borne|voute|arche|arc($|-)/],
  ['tonneau', /tonneau|barrique|fut($|-)|baril|jarre|bidon|cuve|seau|marmite|chaudron|petrin|amphore|bocal|pot($|-)/],
  ['caisse', /caisse|palette|cageot|carton|coffre|conteneur|container|chariot|caddie|cagette|colis|casier|sac($|-|s)|panier|etagere|armoire/],
  ['meule', /meule|botte|tas($|-)|pile|motte|taupiniere|termitiere|butte|monticule|mulon|dune|congere|pyramide/],
  ['arbre', /arbre|chene|pin($|-)|sapin|cerisier|pommier|poirier|saule|baobab|baba|palmier|cypres|platane|peuplier|hetre|bouleau|olivier|figuier|buis|bambou|cannelle|corail|laminaire|champignon|tronc|souche|vigne|genevrier|meleze|arbuste|cactus|racine|paletuvier|fenouil|acacia|noyer|chataignier|vanille|houblon|kelp|algue|amandier|manguier|poireau|chou|ajonc|genet|roseliere|buisson|houx|caprier|cocot|platan|laitue|artichaut|asperge|brocoli/],
  ['roche', /roch|roc($|-)|pierre|bloc|menhir|caillou|stalagmite|stalactite|falaise|piton|eboulis|cristal|pilon|dalle|galet|aiguille|sucre|sel($|-)|craie|glace|lard|recif|debris|gravat|epave|beton/],
  ['plante', /touffe|herbe|fleur|ronce|roseau|oyat|epi($|-)|vanille|jonc|bruyere|mousse|fougere|trefle|salicorne|nenuphar|lichen|persil|ciboulette|chardon|miette|feuille/]
];
const HAUTEURS: Record<Genre, number> = {
  arbre: 2, roche: 1.1, mur: 0.8, haie: 0.9, cloture: 0.8, maison: 2.4, etal: 1.5, lampe: 1.7, puits: 1.2, caisse: 0.8, tonneau: 0.9,
  tombe: 0.9, colonne: 1.4, meule: 1.2, porte: 2.4, four: 1.9, bateau: 0.9, plante: 0.5, divers: 1
};

const PLANTE = MOTS[MOTS.length - 1]![1];
export function genreDecor(id: string, bloquant = true): Genre {
  if (!bloquant && PLANTE.test(id)) return 'plante';
  for (const [g, r] of MOTS) if (r.test(id)) return g;
  return /ier($|-)/.test(id) ? 'arbre' : 'divers';
}
/** Un nom qui ne dit rien (« cage dorée ») : la taille décide de la place dans les masses. */
const parTaille = (hauteur: number): Genre => (hauteur >= 1.85 ? 'arbre' : hauteur >= 1.05 ? 'roche' : 'divers');

function modele(id: string, o: Partial<Modele> = {}): Modele {
  const bloquant = o.bloquant ?? true, genre = o.genre ?? genreDecor(id, bloquant);
  const usage = o.usage ?? (!bloquant ? 'ambiance' : genre === 'maison' || genre === 'puits' || genre === 'etal' ? 'village' : genre === 'porte' ? 'donjon' : 'obstacle');
  return {
    id, genre, bloquant, usage, hauteur: o.hauteur ?? (bloquant ? HAUTEURS[genre] : Math.min(0.5, HAUTEURS[genre])),
    taille: o.taille ?? [0.88, 1.14], densite: o.densite ?? 1, ...(o.pres ? { pres: o.pres } : {})
  };
}

/** Décors communs à toutes les zones : le rendu doit les connaître (src/rendu/decors). */
export const COMMUNS = {
  etal: modele('etal', { hauteur: 1.5, taille: [1.05, 1.15] }),
  lanterne: modele('lanterne', { hauteur: 1.7, taille: [1, 1] }),
  puits: modele('puits', { hauteur: 1.3, taille: [1, 1.1] }),
  pancarte: modele('pancarte', { hauteur: 1, taille: [1, 1], usage: 'village', genre: 'divers' }),
  etabli: modele('etabli', { hauteur: 0.9, taille: [1, 1], usage: 'village', genre: 'divers' }),
  banc: modele('banc', { hauteur: 0.6, taille: [1, 1], usage: 'village', genre: 'divers' }),
  caisse: modele('caisse', { hauteur: 0.8, taille: [0.85, 1.1] }),
  tonneau: modele('tonneau', { hauteur: 0.9, taille: [0.85, 1.1] }),
  sacs: modele('sacs', { hauteur: 0.7, taille: [0.9, 1.1] }),
  muret: modele('muret', { hauteur: 0.7, taille: [1, 1] }),
  barriere: modele('barriere', { hauteur: 0.7, taille: [1, 1] }),
  haie: modele('haie', { hauteur: 0.9, taille: [0.95, 1.05] }),
  tombe: modele('tombe', { hauteur: 0.9, taille: [0.9, 1.1] }),
  colonne: modele('colonne', { hauteur: 1.3, taille: [0.8, 1.1] }),
  pilier: modele('pilier', { hauteur: 2.2, taille: [1, 1] }),
  torche: modele('torche', { hauteur: 1.3, taille: [1, 1] }),
  coffre: modele('coffre', { hauteur: 0.7, taille: [1, 1] }),
  // Les meubles de l'Arrière-boutique (src/donnees/chez-soi.ts)
  lit: modele('lit-de-salade', { hauteur: 1.7, taille: [1, 1], usage: 'village', genre: 'divers' }),
  peinture: modele('pots-de-peinture', { hauteur: 1, taille: [1, 1], usage: 'village', genre: 'divers' }),
  porteSalle: modele('porte-salle', { hauteur: 2.2, taille: [1, 1] }),
  maison: modele('maison', { hauteur: 2.4, taille: [0.95, 1.05] }),
  // Petits décors qu'on traverse
  culture: modele('culture', { bloquant: false, hauteur: 0.4, taille: [0.85, 1.1], genre: 'plante' }),
  roseaux: modele('roseaux', { bloquant: false, hauteur: 0.8, taille: [0.8, 1.15], genre: 'plante', pres: 'eau' }),
  nenuphar: modele('nenuphar', { bloquant: false, hauteur: 0.2, taille: [0.8, 1.2], genre: 'plante', pres: 'eau' }),
  // Dans l'eau, sans la rendre franchissable : une barque amarrée, les pierres qui bordent un gué
  barque: modele('barque', { bloquant: false, hauteur: 0.7, taille: [0.95, 1.05], genre: 'bateau' }),
  pierresGue: modele('rochers', { bloquant: false, hauteur: 0.4, taille: [0.34, 0.46], genre: 'roche' })
} as const;

/** Matières communes, quand le biome n'a pas la sienne. */
export const MATIERE_EAU = 'eau';
export const MATIERE_PLANCHES = 'planches';
export const MATIERE_TAPIS = 'tapis-roulant';
/** Un pays qui n'a pas ses propres ponts (BiomeDef.sols.pont) : au fournil, on passe la rivière sur un tapis roulant ; partout ailleurs, sur des planches. */
export const matiereDuPont = (style: string): string => (style === 'fournil' ? MATIERE_TAPIS : MATIERE_PLANCHES);

export interface Catalogue {
  /** Tout ce qui cache et bloque dans le pays, du plus haut au plus bas. */
  obstacles: Modele[];
  /** Remplit les grandes masses (bosquets, éboulis…). */
  masse: Modele;
  /** Accompagne la masse sur sa lisière et dans les espaces ouverts. */
  menus: Modele[];
  arbre: Modele;
  roche: Modele;
  /** Morceaux de clôture : murets, haies, barrières. */
  mur: Modele;
  haie: Modele;
  cloture: Modele;
  ambiance: Modele[];
  /** Dans un pays où l'on navigue : ce qui dérive sur l'eau (ses décors d'ambiance « pres: eau »), et ne se sème pas à terre. */
  flottants: Modele[];
  maison: Modele;
  objetPlace: Modele;
  porte: Modele;
  remarquable: Modele;
  etal: Modele;
  lampe: Modele;
  tombe: Modele;
  colonne: Modele;
  caisses: Modele[];
  /** Ce qui se range en files : caisses, chariots, tonneaux du pays. */
  empilables: Modele[];
  /** Ce qui pousse en rangs dans les champs et les jardins : jamais bloquant. */
  pousses: Modele[];
}

/** Le genre de chaque décor d'un pays. Quand tous les décors portent l'identifiant de leur zone en tête, il ne dit rien de leur forme : on l'ôte. */
export function lireGenres(biome: BiomeDef, zone: string): (id: string, bloquant: boolean) => Genre {
  const tete = `${zone}-`, commun = zone !== '' && biome.decors.length > 0 && biome.decors.every(d => d.id.startsWith(tete));
  const court = (id: string): string => (commun && id.startsWith(tete) ? id.slice(tete.length) : id);
  return (id, bloquant) => {
    const g = genreDecor(court(id), bloquant), d = g === 'divers' ? biome.decors.find(k => k.id === id) : undefined;
    return d?.bloquant && d.hauteur && (d.usage ?? 'obstacle') === 'obstacle' ? parTaille(d.hauteur) : g;
  };
}

export function creerCatalogue(biome: BiomeDef, preference: readonly Genre[], zone = '', navigable = false): Catalogue {
  const genreDe = lireGenres(biome, zone);
  const tous = biome.decors.map(d => modele(d.id, {
    genre: genreDe(d.id, d.bloquant),
    bloquant: d.bloquant, densite: d.densite > 0 ? d.densite : 0.01,
    ...(d.taille ? { taille: d.taille } : {}), ...(d.pres ? { pres: d.pres } : {}), ...(d.usage ? { usage: d.usage } : {}), ...(d.hauteur ? { hauteur: d.hauteur } : {})
  }));
  const du = (u: Usage) => tous.filter(m => m.usage === u);
  const obstacles = du('obstacle').filter(m => m.bloquant).sort((a, b) => b.hauteur - a.hauteur);
  const villages = du('village');
  const genre = (g: Genre, liste = tous) => liste.find(m => m.genre === g && m.bloquant);
  // Un mur, une haie, un étal, un lampadaire ne se sèment pas dans un bosquet.
  const A_PART: readonly Genre[] = ['mur', 'cloture', 'haie', 'lampe', 'colonne', 'etal', 'maison', 'puits', 'porte', 'four', 'bateau', 'tombe'], semables = obstacles.filter(m => !A_PART.includes(m.genre));
  const prefere = preference.map(g => genre(g, semables)).find(Boolean);
  const masse = prefere ?? semables[0] ?? COMMUNS.caisse;
  const arbre = genre('arbre', obstacles) ?? (masse.genre === 'roche' ? obstacles.find(m => m.genre !== 'roche') : undefined) ?? masse;
  const roche = genre('roche', obstacles) ?? genre('meule', obstacles) ?? obstacles.find(m => m !== arbre) ?? masse;
  const menus = semables.filter(m => m !== masse);
  const RANGES: readonly Genre[] = ['caisse', 'tonneau', 'meule', 'divers'], empilables = obstacles.filter(m => RANGES.includes(m.genre));
  // Une « maison » peut porter n'importe quel nom : c'est le plus haut des deux décors de village.
  const maison = genre('maison', villages) ?? villages.filter(m => m.bloquant).sort((a, b) => b.hauteur - a.hauteur)[0] ?? COMMUNS.maison;
  const objetPlace = villages.find(m => m !== maison) ?? COMMUNS.puits;
  const mur = genre('mur', obstacles) ?? genre('mur', villages) ?? COMMUNS.muret;
  const haie = genre('haie', obstacles) ?? (genre('mur', obstacles) ? mur : COMMUNS.haie);
  const cloture = genre('cloture', obstacles) ?? COMMUNS.barriere;
  return {
    obstacles: obstacles.length ? obstacles : [COMMUNS.haie, COMMUNS.caisse], masse, menus: menus.length ? menus : [masse], arbre, roche, mur, haie, cloture,
    ambiance: tous.filter(m => m.usage === 'ambiance' && !m.bloquant && !(navigable && m.pres === 'eau')),
    flottants: navigable ? tous.filter(m => m.usage === 'ambiance' && !m.bloquant && m.pres === 'eau') : [],
    maison, objetPlace,
    porte: du('donjon')[0] ?? COMMUNS.porteSalle,
    remarquable: du('remarquable')[0] ?? { ...masse, taille: [1.9, 2.1] },
    etal: genre('etal', villages) ?? COMMUNS.etal,
    lampe: genre('lampe', villages) ?? COMMUNS.lanterne,
    tombe: genre('tombe') ?? COMMUNS.tombe,
    colonne: genre('colonne', obstacles) ?? COMMUNS.colonne,
    pousses: ((l: Modele[]) => (l.length ? l : [COMMUNS.culture]))(tous.filter(m => m.usage === 'ambiance' && !m.bloquant && m.genre === 'plante' && m.pres !== 'eau')),
    empilables: empilables.length ? empilables : [COMMUNS.caisse, COMMUNS.tonneau],
    caisses: [COMMUNS.caisse, COMMUNS.tonneau, COMMUNS.sacs, ...obstacles.filter(m => m.genre === 'caisse' || m.genre === 'tonneau')]
  };
}

/** Tire un décor selon les densités ; `pres` favorise ceux qui aiment cet endroit, et écarte ceux qui en demandent un autre. */
export function tirer(alea: Alea, liste: readonly Modele[], pres?: Pres): Modele | undefined {
  return alea.pondere(liste.map(m => ({ valeur: m, poids: m.densite * (!m.pres ? 1 : m.pres === pres ? 3 : 0.12) })));
}
