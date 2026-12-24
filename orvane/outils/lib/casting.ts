// Les fiches de distribution (docs/casting/, format : docs/CASTING.md), telles que les outils les lisent : validateur et monteur de zones.
import type { ClasseId, ElementSort, Plage, Sexe } from '../../src/types/commun';
import type { ComportementIA, RoleMonstre } from '../../src/types/contenu';

export interface NomCasting { id: string; nom: string }
export interface ObjetCasting extends NomCasting { icone?: string; couleurs?: string[] }
export interface MonstreCasting extends NomCasting {
  jeu?: string; nouveau?: boolean; rare?: boolean; role?: RoleMonstre; comportement?: ComportementIA; famille?: string; taille?: number; element?: ElementSort;
  visuel?: string; sorts?: string[]; ressource?: ObjetCasting;
  /** Un habitant du village, pas un adversaire : il ne se combat pas et ne compte pas parmi les monstres. */
  habitant?: boolean;
}
export interface BossCasting extends NomCasting { titre?: string; taille?: number; visuel?: string; ressource?: ObjetCasting }
/** Un boss qu'aucun donjon n'annonce : il ne compte pas pour libérer son pays (docs/casting/_hors-zone.json). */
export interface BossSecretCasting extends BossCasting { /** Le pays dont la fiche le met en scène. */ pays: string; niveau: number; invites?: InviteCasting[]; defis?: string[] }
export interface InviteCasting extends NomCasting {
  visuel?: string; taille?: number;
  /** Posé sur une case par la mécanique du boss (src/rendu/objets-sol.ts en montre l'image) : il ne se combat pas et n'a pas de fiche. */
  auSol?: boolean;
}
export interface DonjonCasting extends NomCasting { salles?: string[]; salleBoss?: string; cle?: NomCasting; carte?: string; defis?: string[] }
export interface PanoplieCasting extends NomCasting { couleurs?: string[]; pieces?: Record<string, string>; outilFamille?: string }
export interface CarteCasting extends NomCasting { pos?: [number, number] | null; role?: string; traits?: string[]; texte?: string }
export interface PnjCasting extends NomCasting { titre?: string; carte?: string; role?: string; visuel?: string; dessin?: string; classe?: ClasseId; sexe?: Sexe; caractere?: string }

export interface Casting {
  zone: string; nom?: string; niveaux?: Plage | null; bloc?: [number, number] | null; traversee?: string; ambiance?: string;
  /** Un pays où l'on ne se bat pas : ni bêtes, ni boss, ni donjon, ni chapitre de l'histoire (la Mer de Crème). */
  paisible?: boolean;
  palette?: { dominante: string; appui: string; accent: string; ciel: [string, string]; ombre: string };
  lumiere?: { jour: string; soir: string; nuit: string }; meteo?: string | null; panorama?: string;
  sols?: { id: string; nom?: string; usage?: string; visuel?: string }[];
  monstres?: MonstreCasting[];
  /** Un seul en général ; une liste quand la zone en a deux (Grand Fournil). */
  boss?: BossCasting | BossCasting[] | null;
  invites?: InviteCasting[];
  bossSecret?: BossSecretCasting;
  compagnon?: NomCasting & { genre?: 'mascotte' | 'monture'; jeu?: string; visuel?: string; obtention?: string };
  decors?: { id: string; nom?: string; usage?: string; bloquant?: boolean; hauteur?: number; visuel?: string }[];
  recoltes?: (NomCasting & { metier?: string; niveau?: number; visuel?: string; objet?: ObjetCasting })[];
  cartes?: CarteCasting[]; pnj?: PnjCasting[];
  donjon?: DonjonCasting | DonjonCasting[] | null;
  panoplie?: PanoplieCasting; panoplieBoss?: PanoplieCasting;
  /** Celle du second boss, quand il y en a deux. */
  panoplieBossFinal?: PanoplieCasting;
  quetes?: { chapitre?: { titre: string; donneur: string; etapes?: string[] }; secondaires?: { titre: string; donneur: string; resume?: string }[] };
  liberee?: string; secrets?: string[];
}

const enListe = <T>(v: T | T[] | null | undefined): T[] => (Array.isArray(v) ? v : v ? [v] : []);
export const bossDe = (k: Casting | undefined): BossCasting[] => enListe(k?.boss);
/** Avec le boss secret, en dernier. */
export const tousLesBossDe = (k: Casting | undefined): BossCasting[] => [...bossDe(k), ...(k?.bossSecret ? [k.bossSecret] : [])];
export const donjonsDe = (k: Casting | undefined): DonjonCasting[] => enListe(k?.donjon);
/** Panoplies des boss, dans l'ordre des boss. */
export const panopliesDeBoss = (k: Casting | undefined): PanoplieCasting[] => [k?.panoplieBoss, k?.panoplieBossFinal].filter(p => !!p);
export const adversaires = (k: Casting | undefined): MonstreCasting[] => (k?.monstres ?? []).filter(m => !m.habitant);
export const habitants = (k: Casting | undefined): MonstreCasting[] => (k?.monstres ?? []).filter(m => m.habitant);

/** Une fiche vaut pour une zone ; un fichier « _… » en range plusieurs, chacune sous sa clé. */
export const fichesDuFichier = (nom: string, v: unknown): Casting[] => {
  const zone = (x: unknown): x is Casting => !!x && typeof x === 'object' && typeof (x as Casting).zone === 'string' && Array.isArray((x as Casting).cartes);
  return nom.startsWith('_') ? Object.values((v ?? {}) as Record<string, unknown>).filter(zone) : v && typeof (v as Casting).zone === 'string' ? [v as Casting] : [];
};

/** Les boss secrets d'un fichier « _… » : ceux qui disent quel pays les met en scène. */
export const bossSecretsDuFichier = (nom: string, v: unknown): BossSecretCasting[] => (nom.startsWith('_') ? Object.values((v ?? {}) as Record<string, unknown>).filter((x): x is BossSecretCasting => !!x && typeof (x as BossSecretCasting).pays === 'string') : []);
/** Le pays qui met en scène un boss secret a son casting, et celui des invités de ce boss. */
export const accueillir = (k: Casting, b: BossSecretCasting | undefined): Casting => (b ? { ...k, bossSecret: b, invites: [...(k.invites ?? []), ...(b.invites ?? [])] } : k);

/** Tous les dessins qu'un PNJ peut prendre dans une fiche : personnages au visuel propre, monstres, boss, invités, compagnon, décors. */
export function dessinsDePersonnages(k: Casting): string[] {
  return [...(k.pnj ?? []).filter(p => p.visuel).map(p => p.id), ...(k.monstres ?? []).map(m => m.id), ...tousLesBossDe(k).map(b => b.id), ...(k.invites ?? []).map(i => i.id),
    ...(k.compagnon ? [k.compagnon.id] : []), ...(k.decors ?? []).map(d => d.id)];
}
