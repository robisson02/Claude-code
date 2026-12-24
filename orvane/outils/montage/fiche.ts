// La fiche d'auteur (donnees/fiches/<zone>.json) : sa forme, et ce que chaque champ veut dire. Le guide complet est docs/CONTENU.md.
// Tout ce qui est déjà dans le casting ne s'y répète pas ; tout ce que le monteur calcule peut y être forcé.
import type { ComportementIA, MonstreDef, RoleMonstre } from '../../src/types/contenu';
import { ICONES, METEOS, STYLES_CARTE } from '../lib/catalogue';
import { CARACS } from '../lib/budget';
import { booleen, couleur, entier, liste, nombre, objet, parmi, plage, table, texte, type Forme } from '../validation/forme';
import { parmi as suggerer, type Carnet } from './carnet';
import type { SortCourt } from './sorts';

export type Profil = Record<string, number>;

export interface FicheMonstre {
  texte: string; repliques?: string[]; sorts: (string | SortCourt)[];
  /** Lignes de butin en plus : « sable-fin 60% x1-2 ». */
  butin?: string[];
  /** L'élément qui lui fait mal, si ce n'est pas celui de la règle. */
  faible?: string;
  victuailles?: number; degats?: number; cm?: number; pas?: number; ouverture?: number; rideau?: number; fauxFuyant?: number; rayon?: number; commis?: number;
  conservation?: Record<string, number>; xp?: number; ble?: number; role?: RoleMonstre; comportement?: ComportementIA; element?: string; famille?: string; taille?: number;
}
export interface FicheBoss extends FicheMonstre {
  mecanique?: string; titre?: string;
  phases: [string, string, string][] | { nom: string; annonce: string; texte: string }[];
  conseils: string[]; defis: (string | { nom: string; texte?: string; condition: string })[]; gardes?: [string, number[]][];
}
export interface FichePiece { nom?: string; allure?: string; texte?: string; profil?: Profil; plus?: string; niveau?: number; couleurs?: string[]; prix?: number; stats?: Record<string, [number, number]> }
export interface FichePanoplie { profil: Profil; texte?: string; plus?: string; pieces: Record<string, string | FichePiece>; coup?: string; bonus?: Record<string, Record<string, number>>; niveau?: number }
export interface FicheObjet { texte?: string; icone?: string; niveau?: number; prix?: number; profil?: Profil; plus?: string; sur?: string | string[]; allure?: string }
export interface FicheNouveau extends FicheObjet {
  id?: string; nom: string; genre: string; couleurs?: string[]; donne?: string; coup?: string; quete?: string; recette?: string[] | false; vendu?: boolean; valeur?: number; /** « boss » : une pièce forgée avec ce que laisse un boss ; sinon, soignée. */ qualite?: string;
}
export type Replique = string | string[];
export interface FichePnj {
  accueil: Replique; libere?: Replique; bavardages?: [string, Replique][];
  nom?: string; titre?: string; carte?: string; role?: string; dessin?: string; quand?: string | string[]; regard?: string; case?: [number, number]; tenue?: string[];
  voyages?: string[]; vend?: string[]; adieu?: string;
}
export interface FicheEtape { /** Le texte du carnet ; un nombre reprend celui de cette étape du casting. */ texte?: string | number; faire: string | string[]; dit?: Replique; attend?: Replique }
export interface FicheQuete {
  titre?: string; donneur?: string; niveau?: number; resume?: string; offre: Replique; encours?: Replique; etapes: FicheEtape[]; rendue?: Replique; apres?: string | string[];
  /** Ce que dit le donneur, dans sa voix, tant qu'il est trop tôt ; ce qui manque s'ajoute entre parenthèses. */ tot?: string;
  /** La quête qui apprend à jouer : rangée dans « Premiers pas », elle ne s'abandonne pas. */ premiersPas?: boolean;
  gagne?: { xp?: number; ble?: number; objets?: string[]; choix?: string[]; titre?: string };
}
export interface FicheSecret {
  /** Par défaut, tiré du nom. */ id?: string; nom: string; carte: string; /** Un décor du pays ou commun, ou une créature. */ signe: string; /** Le décor près duquel le poser. */ pres?: string;
  /** Le geste ne marche qu'alors. */ quand?: string | string[]; /** Le signe ne se montre qu'alors. */ visible?: string | string[];
  indice: string; geste: string; encore?: string; trouve: string; /** [question, bonne réponse, mauvaises…] */ questions?: string[][];
  gagne?: { xp?: number; ble?: number; objets?: string[]; titre?: string };
}
export interface Fiche {
  zone: string; sousTitre: string; arrivee: string; liberee?: string; style: string; musique?: string; flancs?: string; meteo?: number; parent?: string;
  monstres: Record<string, FicheMonstre>; /** Boss et invités viennent de docs/boss/ ; ce qui est écrit ici s'y ajoute ou le remplace, champ par champ. */ invites?: Record<string, Partial<FicheMonstre>>; boss?: Record<string, unknown>;
  donjon?: Record<string, unknown>; panoplie?: FichePanoplie; panoplieBoss?: FichePanoplie; panoplieBossFinal?: FichePanoplie;
  compagnon?: FicheObjet; objets: Record<string, string | FicheObjet>; nouveaux?: FicheNouveau[];
  pnj: Record<string, FichePnj>; chapitre?: FicheQuete; secondaires?: FicheQuete[]; secrets?: FicheSecret[];
  sbires?: string[]; groupes?: string[]; decors?: Record<string, { densite?: number; pres?: string; taille?: [number, number] }>;
  liens?: string[]; passages?: string[]; recoltes?: string[]; envahies?: string[]; /** « 1-3 » par nom court de carte : le niveau des groupes, quand la distance au village ne suffit pas. */ niveauxCartes?: Record<string, string>; succes?: Record<string, string>;
}
export interface FicheDonjon { texte?: string; titre?: string; salles?: string[]; groupes?: string[][][]; }

// ---------------------------------------------------------------------------------------------------------------------
// Forme
// ---------------------------------------------------------------------------------------------------------------------

const ELEMENTS = ['F', 'E', 'T', 'S', 'C'];
/** Une réplique : un texte, ou une liste de textes (« > » : ce que répond le joueur). */
const replique: Forme = (v, c, pb) => (Array.isArray(v) ? liste(texte(), { min: 1 })(v, c, pb) : texte()(v, c, pb));
const unOuListe = (f: Forme): Forme => (v, c, pb) => (Array.isArray(v) ? liste(f, { min: 1 })(v, c, pb) : f(v, c, pb));
const libre: Forme = () => {};
const ouTexte = (f: Forme): Forme => (v, c, pb) => (typeof v === 'string' ? texte()(v, c, pb) : f(v, c, pb));
const profil: Forme = (v, c, pb) => { if (typeof v !== 'string') table(CARACS, nombre({ min: 0 }), 'caractéristique')(v, c, pb); };
const sorts = liste(libre, { min: 1, max: 6 });

const FORCES: Record<string, Forme> = {
  victuailles: nombre({ min: 0.05, max: 40 }), degats: nombre({ min: 0, max: 5 }), cm: entier(0, 12), pas: entier(0, 8), ouverture: nombre({ min: 0, max: 4 }), rideau: nombre({ min: 0, max: 6 }),
  fauxFuyant: nombre({ min: 0, max: 6 }), rayon: entier(0, 6), commis: entier(0, 6), conservation: table(ELEMENTS, entier(-50, 60), 'élément'), xp: nombre({ min: 0 }), ble: nombre({ min: 0, max: 20 }),
  role: parmi(['melee', 'tireur', 'tank', 'soutien', 'soigneur', 'controleur', 'invocateur', 'embusque', 'boss'], 'rôle'), element: parmi(ELEMENTS, 'élément'), famille: texte(), taille: nombre({ min: 0.3, max: 4 }),
  comportement: parmi(['colle', 'tire', 'soutien', 'soigne', 'embusque', 'invoque', 'fuit', 'immobile'], 'comportement'), faible: parmi(ELEMENTS, 'élément')
};
export const MONSTRE = objet({ texte: texte(), sorts }, { repliques: liste(texte()), butin: liste(texte()), ...FORCES });
export const BOSS = objet({ texte: texte(), sorts, phases: liste(libre, { min: 1, max: 5 }), conseils: liste(texte(), { min: 1 }), defis: liste(libre, { min: 1, max: 5 }) },
  { repliques: liste(texte()), butin: liste(texte()), mecanique: texte(), titre: texte(), gardes: liste(libre), ...FORCES });
const PIECE = objet({}, { nom: texte(), allure: texte(), texte: texte(), profil, plus: texte(), niveau: entier(1, 200), couleurs: liste(couleur, { min: 1, max: 4 }), prix: entier(0), stats: table(CARACS, plage(undefined, undefined), 'caractéristique') });
const PANOPLIE = objet({ profil, pieces: table(['toque', 'tablier', 'medaille', 'bague', 'ceinture', 'sabots', 'outil'], ouTexte(PIECE), 'emplacement') },
  { texte: texte(), plus: texte(), coup: texte(), bonus: table(/^[2-9]$/, table(CARACS, nombre(), 'caractéristique'), 'nombre de pièces'), niveau: entier(1, 200) });
const OBJET_LIBRE: Record<string, Forme> = {
  texte: texte(), icone: texte(), niveau: entier(1, 200), prix: entier(0), profil, plus: texte(), sur: unOuListe(texte()), allure: texte()
};
const NOUVEAU = objet({ nom: texte(), genre: texte(), texte: texte() }, {
  ...OBJET_LIBRE, texte: texte(), id: texte(), couleurs: liste(couleur, { min: 1, max: 4 }), donne: texte(), coup: texte(), quete: texte(), recette: (v, c, pb) => { if (v !== false) liste(texte(), { min: 2, max: 8 })(v, c, pb); }, vendu: booleen, valeur: nombre(), qualite: parmi(['soigne', 'artisan', 'boss'], 'qualité')
});
const PNJ: Forme = (v, c, pb) => (typeof v === 'string' ? texte()(v, c, pb) : FICHE_PNJ(v, c, pb));
const FICHE_PNJ = objet({ accueil: replique }, {
  libere: replique, bavardages: liste(libre, { max: 3 }), nom: texte(), titre: texte(), carte: texte(), role: texte(), dessin: texte(), quand: unOuListe(texte()), regard: texte(), case: libre, tenue: liste(texte()),
  voyages: liste(texte()), vend: liste(texte()), adieu: texte()
});
const ETAPE = objet({ faire: unOuListe(texte()) }, { texte: (v, c, pb) => (typeof v === 'number' ? entier(1, 8) : texte())(v, c, pb), dit: replique, attend: replique });
const GAINS = objet({}, { xp: nombre({ min: 0 }), ble: nombre({ min: 0 }), objets: liste(texte()), choix: liste(texte()), titre: texte() });
const QUETE = objet({ offre: replique, etapes: liste(ETAPE, { min: 1, max: 8 }) },
  { titre: texte(), donneur: texte(), niveau: entier(1, 200), resume: texte(), encours: replique, rendue: replique, apres: unOuListe(texte()), tot: texte(), gagne: GAINS, premiersPas: booleen });
const SECRET = objet({ nom: texte(), carte: texte(), signe: texte(), indice: texte(), geste: texte(), trouve: texte() }, {
  id: texte(), pres: texte(), quand: unOuListe(texte()), visible: unOuListe(texte()), encore: texte(), questions: liste(liste(texte(), { min: 1 }), { min: 1, max: 8 }),
  gagne: objet({}, { xp: nombre({ min: 0 }), ble: nombre({ min: 0 }), objets: liste(texte()), titre: texte() })
});
const DECOR = objet({}, { densite: nombre({ min: 0, max: 1 }), pres: parmi(['bord', 'eau', 'chemin', 'mur', 'coin']), taille: plage(0, 5, false) });

export const FICHE: Forme = objet(
  { zone: texte(), sousTitre: texte(), arrivee: texte(), style: parmi(STYLES_CARTE, 'style de carte'), objets: table(/^[a-z0-9-]+$/, ouTexte(objet({}, OBJET_LIBRE)), 'objet'), pnj: table(/^[a-z0-9-]+$/, PNJ, 'PNJ') },
  {
    monstres: table(/^[a-z0-9-]+$/, MONSTRE, 'monstre'), invites: table(/^[a-z0-9-]+$/, libre, 'invité'), boss: libre, donjon: libre, panoplie: PANOPLIE, panoplieBoss: PANOPLIE, panoplieBossFinal: PANOPLIE,
    compagnon: objet({ texte: texte() }, OBJET_LIBRE), nouveaux: liste(ouTexte(NOUVEAU)), chapitre: QUETE, secondaires: liste(QUETE, { max: 6 }), secrets: liste(SECRET, { max: 4 }),
    liberee: texte(), musique: texte(), flancs: texte(), meteo: nombre({ min: 0, max: 1 }), parent: texte(), sbires: liste(texte()), groupes: liste(texte()), decors: table(/^[a-z0-9-]+$/, DECOR, 'décor'),
    liens: liste(texte()), passages: liste(texte()), recoltes: liste(texte()), envahies: liste(texte()), niveauxCartes: table(/^[a-z0-9.-]+$/, texte(), 'carte'), succes: table(['liberee', 'bestiaire', 'cartes', 'panoplie', 'quetes'], texte(), 'succès')
  });
export const DONJON = objet({}, { texte: texte(), titre: texte(), salles: liste(texte(), { min: 3, max: 3 }), groupes: libre });

// ---------------------------------------------------------------------------------------------------------------------
// Écritures courtes
// ---------------------------------------------------------------------------------------------------------------------

/** « E2 victuailles1 » : chaque caractéristique et sa part. */
export function lireProfil(brut: string, champ: string, k: Carnet): Profil {
  const r: Profil = {};
  for (const m of brut.trim().split(/\s+/)) {
    const x = /^([A-Za-z]+?)(\d+(?:[.,]\d+)?)$/.exec(m);
    if (x && CARACS.includes(x[1] as never)) r[x[1]!] = Number(x[2]!.replace(',', '.'));
    else k.faute(champ, `profil illisible : « ${m} »`, `Écris chaque caractéristique suivie de sa part : « E2 victuailles1 ».${x ? suggerer(x[1]!, CARACS, ' Caractéristiques') : ''}`);
  }
  return r;
}
const estProfil = (t: string): boolean => t.split(/\s+/).every(m => CARACS.includes(/^([A-Za-z]+?)\d+(?:[.,]\d+)?$/.exec(m)?.[1] as never));

const REGLAGES = 'icône (« sable » ou « feuille #7FB04A »), couleurs d\'une pièce (« #C79A5B #A8332A »), « monstre 60% », « donne levure », « E2 victuailles1 », « allure chapeau rayures », « niveau 36 », « prix 40 », « valeur 12 », « plus pas », « qualite boss », « recette datte-du-jour x3 + bosse-a-infuser x2 », « sans-recette », « vendu », « pas-vendu »';
/** « quete | Miette de nez | miettes, scorpi-oignon 60% | Encore croustillant. » : le genre, le nom, les réglages, le texte. */
export function lireNouveau(brut: string, champ: string, k: Carnet): FicheNouveau | null {
  const l = brut.split('|').map(t => t.trim()), [genre = '', nom = ''] = l, texte = l.at(-1) ?? '', r: FicheNouveau = { genre, nom, texte };
  if (l.length < 3 || l.length > 4 || !genre || !nom || !texte) { k.faute(champ, `objet illisible : « ${brut} »`, 'Écris « genre | Nom | réglages | Texte. » ; sans réglage : « genre | Nom | Texte. ».'); return null; }
  for (const t of (l.length > 3 ? l[2]! : '').split(',').map(x => x.trim()).filter(Boolean)) {
    const [mot = '', ...mots] = t.split(/\s+/), arg = mots.join(' ');
    if (/\d\s?%/.test(t)) r.sur = [...(r.sur ?? []), t];
    else if (['donne', 'quete', 'plus', 'allure', 'icone', 'id', 'qualite'].includes(mot) && arg) (r as unknown as Record<string, string>)[mot] = arg;
    else if (['niveau', 'prix', 'valeur'].includes(mot) && Number(arg)) (r as unknown as Record<string, number>)[mot] = Number(arg);
    else if (mot === 'recette' && arg) r.recette = arg.split('+').map(x => x.trim());
    else if (t === 'sans-recette') r.recette = false;
    else if (t === 'vendu' || t === 'pas-vendu') r.vendu = t === 'vendu';
    else if (estProfil(t)) r.profil = lireProfil(t, champ, k);
    else if (ICONES.includes(mot)) r.icone = t;
    else if (/^#[0-9A-Fa-f]{6}(\s+#[0-9A-Fa-f]{6})*$/.test(t)) r.couleurs = t.split(/\s+/);
    else k.faute(champ, `réglage inconnu « ${t} »`, `${suggerer(mot, ICONES, 'Icônes proches')} Réglages possibles, séparés par des virgules : ${REGLAGES}.`);
  }
  return r;
}

/** Remplace les écritures courtes de la fiche par leur forme longue. */
export function deplier(brut: Fiche, k: Carnet): Fiche {
  const profils = (v: unknown, champ: string): unknown => {
    if (Array.isArray(v)) return v.map((x, i) => profils(x, `${champ}[${i}]`));
    if (!v || typeof v !== 'object') return v;
    return Object.fromEntries(Object.entries(v).map(([c, x]) => { const ou = champ ? `${champ}.${c}` : c; return [c, c === 'profil' && typeof x === 'string' ? lireProfil(x, ou, k) : profils(x, ou)]; }));
  };
  const f = profils(brut, '') as Fiche;
  if (f.nouveaux) f.nouveaux = f.nouveaux.map((n, i) => (typeof n === 'string' ? lireNouveau(n, `nouveaux[${i}]`, k) : n)).filter(n => !!n);
  for (const [id, p] of Object.entries(f.pnj ?? {})) if (typeof p === 'string') f.pnj[id] = { accueil: p };
  return f;
}
export { METEOS };
export type { MonstreDef };
