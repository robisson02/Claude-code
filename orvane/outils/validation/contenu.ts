// Le contenu à vérifier, rangé par tables : chaque entrée garde son fichier, et on sait si sa forme est bonne avant d'aller plus loin.
import type {
  BossDef, BoutiqueDef, CarteDef, ClasseDef, Courbes, CuriositeDef, DialogueDef, DonjonDef, JourCalendrier, MetierDef, MonstreDef, ObjetDef, PanoplieDef, PnjDef, QueteDef,
  RecetteDef, RecetteDeFamilleDef, RessourceRecolteDef, SecretDef, SortDef, SuccesDef, ZoneDef
} from '../../src/types/contenu';
import { D as COUP, EQUIPEMENT_REFERENCE } from '../courbes';
import type { Casting } from '../lib/casting';
import { slug, type Forme } from './forme';
import * as F from './formes-contenu';
import { suggestion, type Code, type Lieu, type Rapport } from './rapport';

export interface Entree<T> { id: string; def: T; lieu: Lieu; zone: string; /** Forme correcte : on peut lire ses champs sans crainte. */ sain: boolean }
export type Table<T> = Map<string, Entree<T>>;
export interface CarteSituee extends Entree<CarteDef> { zoneId: string; donjon?: string }
export interface ZoneOrdre { id: string; nom: string; niveaux: [number, number] | null; bloc: [number, number] | null; boss: string[] }

export interface Contenu {
  zones: Table<ZoneDef>; monstres: Table<MonstreDef>; boss: Table<BossDef>; objets: Table<ObjetDef>; panoplies: Table<PanoplieDef>; recettes: Table<RecetteDef>;
  recoltes: Table<RessourceRecolteDef>; metiers: Table<MetierDef>; pnj: Table<PnjDef>; dialogues: Table<DialogueDef>; quetes: Table<QueteDef>; boutiques: Table<BoutiqueDef>;
  donjons: Table<DonjonDef>; succes: Table<SuccesDef>; secrets: Table<SecretDef>; curiosites: Table<CuriositeDef>; classes: Table<ClasseDef>; famille: Table<RecetteDeFamilleDef>;
  cartes: Map<string, CarteSituee>;
  calendrier: { jours: JourCalendrier[]; lieu: Lieu } | null;
  grimoire: Map<string, { paires: { base: SortDef; declinaison: SortDef }[]; lieu: Lieu }>;
  courbes: { def: Courbes; lieu: Lieu } | null;
  /** Le lexique : seuls ses textes nous regardent, son format est celui de son panneau. */
  lexique: { mots: { id: string; mot: string; def: string }[]; lieu: Lieu } | null;
  ordre: ZoneOrdre[];
  casting: Map<string, Casting>;
  /** Combien d'entrées par fichier, pour le résumé. */
  fichiers: number;
}

type NomTable = 'monstres' | 'boss' | 'objets' | 'panoplies' | 'recettes' | 'recoltes' | 'metiers' | 'pnj' | 'dialogues' | 'quetes' | 'boutiques' | 'donjons' | 'succes' | 'secrets' | 'curiosites' | 'classes' | 'famille';
/** Fichiers en liste : leur table, leur forme, et le dossier où on les trouve. */
const LISTES: Record<string, { table: NomTable; forme: Forme; ou: 'communs' | 'zones' | 'partout' }> = {
  monstres: { table: 'monstres', forme: F.MONSTRE, ou: 'zones' }, sbires: { table: 'monstres', forme: F.MONSTRE, ou: 'communs' }, boss: { table: 'boss', forme: F.BOSS, ou: 'zones' },
  objets: { table: 'objets', forme: F.OBJET, ou: 'partout' }, panoplies: { table: 'panoplies', forme: F.PANOPLIE, ou: 'partout' },
  recettes: { table: 'recettes', forme: F.RECETTE, ou: 'partout' }, recoltes: { table: 'recoltes', forme: F.RECOLTE, ou: 'partout' },
  metiers: { table: 'metiers', forme: F.METIER, ou: 'communs' }, classes: { table: 'classes', forme: F.CLASSE, ou: 'communs' }, pnj: { table: 'pnj', forme: F.PNJ, ou: 'partout' },
  dialogues: { table: 'dialogues', forme: F.DIALOGUE, ou: 'partout' }, quetes: { table: 'quetes', forme: F.QUETE, ou: 'partout' },
  boutiques: { table: 'boutiques', forme: F.BOUTIQUE, ou: 'partout' }, donjons: { table: 'donjons', forme: F.DONJON, ou: 'zones' }, donjon: { table: 'donjons', forme: F.DONJON, ou: 'zones' },
  succes: { table: 'succes', forme: F.SUCCES, ou: 'partout' }, secrets: { table: 'secrets', forme: F.SECRET, ou: 'zones' },
  curiosites: { table: 'curiosites', forme: F.CURIOSITE, ou: 'communs' }, famille: { table: 'famille', forme: F.FAMILLE, ou: 'communs' }
};
const SEULS = ['zone', 'calendrier', 'courbes', 'zones-ordre', 'lexique'];

/** Un champ d'une entrée : « bouc-emissaire › sorts[1].cm ». */
export const champ = (lieu: Lieu, chemin: string): Lieu => (chemin ? { ...lieu, ou: lieu.ou ? `${lieu.ou} › ${chemin}` : chemin } : lieu);
export const normaliser = (chemin: string): string => chemin.replace(/\\/g, '/').replace(/^.*donnees\//, '');

export function lireContenu(fichiers: Record<string, unknown>, casting: Casting[], r: Rapport): Contenu {
  const c: Contenu = {
    zones: new Map(), monstres: new Map(), boss: new Map(), objets: new Map(), panoplies: new Map(), recettes: new Map(), recoltes: new Map(), metiers: new Map(), pnj: new Map(),
    dialogues: new Map(), quetes: new Map(), boutiques: new Map(), donjons: new Map(), succes: new Map(), secrets: new Map(), curiosites: new Map(), classes: new Map(), famille: new Map(), cartes: new Map(), calendrier: null, grimoire: new Map(),
    courbes: null, lexique: null, ordre: [], casting: new Map(casting.map(k => [k.zone, k])), fichiers: 0
  };
  const partout = new Map<string, { table: string; lieu: Lieu }>();

  /** Vérifie la forme ; vrai si tout peut être lu (un champ en trop n'empêche pas la lecture). */
  const formeBonne = (forme: Forme, v: unknown, lieu: Lieu): boolean => {
    let bon = true;
    forme(v, '', (code: Code, chemin, message, correction) => {
      if (code !== 'champ-inconnu' && code !== 'id' && code !== 'apparence' && code !== 'icone') bon = false;
      r.faute(code, champ(lieu, chemin), message, correction);
    });
    return bon;
  };
  const ranger = <T>(table: Table<T>, nomTable: string, v: unknown, forme: Forme, lieuFichier: Lieu, rang: number): void => {
    const id = (v as { id?: unknown } | null)?.id, lieu = { ...lieuFichier, ou: typeof id === 'string' && id ? id : `entrée ${rang + 1}` };
    const sain = formeBonne(forme, v, lieu);
    if (typeof id !== 'string' || !id) return;
    const deja = table.get(id);
    if (deja) { r.faute('id-double', lieu, `« ${id} » existe déjà dans ${deja.lieu.fichier}`, 'Chaque identifiant ne sert qu\'une fois dans tout le jeu : renomme l\'un des deux.'); return; }
    const autre = partout.get(id);
    if (autre && !(nomTable === 'boss' && autre.table === 'monstres')) {
      r.avertir('id-double', lieu, `« ${id} » nomme déjà autre chose (${autre.table}, ${autre.lieu.fichier})`, 'Choisis un autre identifiant : les dessins et les quêtes s\'y perdraient.');
    }
    partout.set(id, { table: nomTable, lieu });
    table.set(id, { id, def: v as T, lieu, zone: lieu.zone, sain });
  };

  for (const [brut, json] of Object.entries(fichiers).sort(([a], [b]) => a.localeCompare(b))) {
    const chemin = normaliser(brut), morceaux = chemin.split('/'), nom = morceaux.at(-1)!.replace(/\.json$/, '');
    const dossier = morceaux[0]!, zone = dossier === 'zones' ? morceaux[1] ?? '?' : dossier;
    const lieu: Lieu = { zone, fichier: chemin, ou: '' };
    // Les fiches d'auteurs ont leur propre lecteur (outils/monter-zones.ts).
    if (dossier === 'fiches') continue;
    c.fichiers++;
    if (json instanceof Error) { r.faute('chargement', lieu, `le fichier ne se lit pas : ${json.message}`, 'Vérifie les virgules, les guillemets et les crochets autour de l\'endroit indiqué.'); continue; }
    if (dossier === 'sorts') {
      if (!Array.isArray(json)) { r.faute('format', lieu, 'une liste de 16 paires { base, declinaison } est attendue', 'Relance « npx tsx outils/convertir-grimoire.ts ».'); continue; }
      c.grimoire.set(nom, { paires: json as { base: SortDef; declinaison: SortDef }[], lieu });
      continue;
    }
    if (dossier !== 'communs' && (dossier !== 'zones' || morceaux.length !== 3)) {
      r.faute('chargement', lieu, 'ce fichier n\'est pas à sa place', 'Range-le dans donnees/communs/ ou dans donnees/zones/<zone>/.');
      continue;
    }
    if (nom === 'courbes') { c.courbes = { def: json as Courbes, lieu }; continue; }
    // Le lexique n'est lu que par son panneau (src/ui/panneaux/lexique.ts), qui a son propre format.
    if (nom === 'lexique' && dossier === 'communs') { c.lexique = { mots: (json as { mots?: { id: string; mot: string; def: string }[] } | null)?.mots ?? [], lieu }; continue; }
    if (nom === 'zones-ordre') { c.ordre = Array.isArray(json) ? json as ZoneOrdre[] : []; continue; }
    if (nom === 'calendrier') {
      if (!Array.isArray(json)) { r.faute('format', lieu, 'une liste de 366 jours est attendue', 'Écris [ { "jour": 1, … }, … ].'); continue; }
      const jours = (json as JourCalendrier[]).filter((j, i) => formeBonne(F.JOUR, j, { ...lieu, ou: `jour ${(j as { jour?: number } | null)?.jour ?? i + 1}` }));
      c.calendrier = { jours, lieu };
      continue;
    }
    if (nom === 'zone' && dossier === 'zones') {
      const l = { ...lieu, ou: (json as { id?: string } | null)?.id ?? '' };
      ranger(c.zones, 'zones', json, F.ZONE, lieu, 0);
      const z = c.zones.get(l.ou);
      if (z && z.id !== zone) r.faute('id', l, `la zone s'appelle « ${z.id} » mais son dossier « ${zone} »`, `Donne le même nom aux deux : « ${zone} ».`);
      if (z?.sain) for (const k of z.def.cartes) ajouterCarte(k, z.id, champ(l, k.id));
      continue;
    }
    const f = LISTES[nom];
    if (!f || (f.ou !== 'partout' && f.ou !== dossier)) {
      const bons = [...Object.keys(LISTES), ...SEULS];
      r.faute('chargement', lieu, f ? `« ${nom}.json » n'a rien à faire dans donnees/${dossier}/` : `fichier inconnu : le jeu ne lira pas « ${nom}.json »`,
        f ? `Range-le dans donnees/${f.ou}/.` : `Renomme-le ou retire-le.${suggestion(nom, bons)}`);
      continue;
    }
    const l = nom === 'donjon' && !Array.isArray(json) ? [json] : json;
    if (!Array.isArray(l)) { r.faute('format', lieu, 'une liste est attendue', 'Entoure le contenu du fichier de crochets.'); continue; }
    l.forEach((v, i) => ranger(c[f.table] as Table<unknown>, f.table, v, f.forme, lieu, i));
  }
  for (const d of c.donjons.values()) if (d.sain) {
    for (const s of d.def.salles) ajouterCarte(s.carte, d.def.zone, champ(d.lieu, s.carte.id), d.id);
    ajouterCarte(d.def.sallesBoss, d.def.zone, champ(d.lieu, d.def.sallesBoss.id), d.id);
  }
  return c;

  function ajouterCarte(k: CarteDef, zoneId: string, lieu: Lieu, donjon?: string): void {
    const deja = c.cartes.get(k.id);
    if (deja) { r.faute('id-double', lieu, `la carte « ${k.id} » existe déjà dans ${deja.lieu.fichier}`, 'Donne un identifiant différent à chaque carte.'); return; }
    if (!k.id.startsWith(`${zoneId}.`)) r.faute('carte', lieu, `l'identifiant d'une carte commence par sa zone`, `Écris « ${zoneId}.${k.id.split('.').at(-1)} ».`);
    c.cartes.set(k.id, { id: k.id, def: k, lieu, zone: lieu.zone, sain: true, zoneId, ...(donjon ? { donjon } : {}) });
  }
}

// ---------------------------------------------------------------------------------------------------------------------
// Ce que toutes les vérifications partagent
// ---------------------------------------------------------------------------------------------------------------------

export interface Contexte {
  c: Contenu; r: Rapport; strict: boolean;
  /** Mécaniques de boss écrites dans src/combat/boss (vide : on ne vérifie pas). */
  mecaniques: readonly string[];
  /** Décors et sols communs déjà dessinés. */
  dessinsCommuns: ReadonlySet<string>;
  /** Toutes les images peintes et l'atlas de chacune (vide : on ne vérifie pas). */
  dessins: ReadonlyMap<string, string>;
  /** Des fiches de casting ont été données : on peut dire laquelle manque. */
  casting: boolean;
}

/** Zone encore à écrire dont le casting (ou l'identifiant) annonce ce nom, ou null. */
export function zoneAVenir(c: Contenu, id: string): string | null {
  const tete = id.split('.')[0]!;
  if ((c.ordre.some(z => z.id === id || z.id === tete) || c.casting.has(tete)) && !c.zones.has(tete)) return tete;
  for (const [zone, k] of c.casting) if (!c.zones.has(zone) && idsDuCasting(k).has(id)) return zone;
  const o = c.ordre.find(z => z.boss.includes(id));
  return o && !c.zones.has(o.id) ? o.id : null;
}
const memoIds = new WeakMap<Casting, Set<string>>();
export function idsDuCasting(k: Casting): Set<string> {
  let s = memoIds.get(k);
  if (!s) {
    memoIds.set(k, (s = new Set()));
    const voir = (v: unknown): void => {
      if (Array.isArray(v)) v.forEach(voir);
      else if (v && typeof v === 'object') { const id = (v as { id?: unknown }).id; if (typeof id === 'string') s!.add(id); Object.values(v).forEach(voir); }
    };
    voir(k);
    // Une quête prend pour identifiant son titre (outils/montage/histoires.ts).
    for (const q of [k.quetes?.chapitre, ...(k.quetes?.secondaires ?? [])]) if (q?.titre) s.add(slug(q.titre));
  }
  return s;
}

const annonces = new WeakMap<Rapport, Set<string>>();
/** Cherche une référence et dit clairement ce qui manque. */
export function ref<E extends Entree<unknown>>(x: Contexte, table: ReadonlyMap<string, E>, id: string, lieu: Lieu, quoi: string): E | undefined {
  const e = table.get(id);
  if (e) return e;
  const zone = zoneAVenir(x.c, id);
  if (zone && !x.strict) {
    // Une fois par zone et par nom suffit.
    const cle = `${lieu.zone}|${id}`, vus = annonces.get(x.r) ?? new Set<string>();
    annonces.set(x.r, vus);
    if (vus.has(cle)) return undefined;
    vus.add(cle);
    x.r.avertir('zone-absente', lieu, `${quoi} « ${id} » viendra avec la zone « ${zone} », pas encore écrite`, 'Rien à faire ici : ce sera vérifié quand la zone sera là.');
    return undefined;
  }
  x.r.faute('reference', lieu, `${quoi} « ${id} » n'existe pas`, `Vérifie l'identifiant, ou crée l'entrée.${suggestion(id, table.keys())}`);
  return undefined;
}

/** Le premier niveau d'une zone (Grand-Étal, sans niveau, s'atteint en sortant de l'Astrelier). */
export function niveauDeZone(c: Contenu, zone: string): number {
  const z = c.zones.get(zone), o = c.ordre.find(k => k.id === zone);
  return (z?.sain ? z.def.niveaux : o?.niveaux)?.[0] ?? (z || o ? 12 : 1);
}
export const fourchetteDeZone = (c: Contenu, zone: string): [number, number] | null => {
  const z = c.zones.get(zone);
  return (z?.sain ? z.def.niveaux : c.ordre.find(k => k.id === zone)?.niveaux) ?? null;
};

/** Niveau hors de la fourchette de la zone : un avertissement à 3 niveaux près, une faute au-delà. Le boss secret, ses invités et ce qu'il laisse ont le niveau de ce boss. */
export function verifierNiveau(x: Contexte, zone: string, niveau: number, lieu: Lieu, quoi: string, marge = 0): void {
  const f = fourchetteDeZone(x.c, zone);
  if (!f) return;
  const ecart = niveau < f[0] ? f[0] - niveau : niveau > f[1] + marge ? niveau - f[1] - marge : 0;
  if (!ecart || [...x.c.boss.values()].some(b => b.sain && b.zone === zone && b.def.secret && b.def.niveaux[1] === niveau)) return;
  const dit = [`${quoi} de niveau ${niveau} dans une zone de niveaux ${f[0]} à ${f[1]}`, `Choisis un niveau entre ${f[0]} et ${f[1] + marge}.`] as const;
  if (ecart > 3) x.r.faute('niveau', lieu, ...dit); else x.r.avertir('niveau', lieu, ...dit);
}

/** Victuailles d'un artisan de référence : 90 + 5 par niveau, plus son équipement ; et son coup à 3 CM. */
export const victuaillesReference = (niveau: number): number => 90 + 5 * niveau + EQUIPEMENT_REFERENCE[Math.max(1, Math.min(200, niveau))]!.victuailles;
export const coupReference = COUP;
