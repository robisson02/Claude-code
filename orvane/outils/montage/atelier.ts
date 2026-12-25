// L'établi du monteur : le casting, la fiche, les tables communes et tout ce qui se fabrique pour une zone, partagé par les étapes du montage.
import type { ButinDef, Condition, MonstreDef, ObjetDef, PanoplieDef, RecetteDef, RessourceRecolteDef, BoutiqueDef, PnjDef, DialogueDef, QueteDef, SortDef } from '../../src/types/contenu';
import type { ClasseId, Plage } from '../../src/types/commun';
import { METIERS } from '../lib/catalogue';
import { adversaires, bossDe, donjonsDe, tousLesBossDe, type BossCasting, type Casting, type DonjonCasting, type MonstreCasting } from '../lib/casting';
import { slug } from '../validation/forme';
import { parmi, type Carnet } from './carnet';
import type { Fiche, FicheClasse } from './fiche';

export interface ZoneOrdre { id: string; nom: string; niveaux: Plage | null; bloc: [number, number] | null; boss: string[] }
export interface Communs {
  objets: ObjetDef[]; recoltes: RessourceRecolteDef[]; sbires: MonstreDef[]; ordre: ZoneOrdre[]; mecaniques: readonly string[];
  /** Tous les castings : un PNJ peut être peint par la fiche d'une autre zone. */
  castings: Casting[];
  /** docs/boss/<id>.json, par identifiant de boss (une erreur si le fichier est illisible). */
  fichesBoss: Record<string, unknown>;
  /** docs/classes/<classe>.json, par classe (une erreur si le fichier est illisible) : un métier, son maître et ses quêtes, montés à Grand-Étal. */
  fichesClasses?: Record<string, unknown>;
  /** Le geste de chaque classe, et ses sorts de base dans l'ordre du grimoire. */
  classes?: { id: string; mecanique: { geste: string } }[]; grimoires?: Record<string, { base: SortDef }[]>;
  /** Ce que les fiches ajoutent au casting : les habitants (identifiant → nom) et les titres de quêtes. Une quête peut passer la frontière. */
  gens?: ReadonlyMap<string, string>; titres?: readonly string[];
}

export interface Atelier {
  zone: string; nom: string; k: Casting; f: Fiche; carnet: Carnet; communs: Communs;
  niveaux: Plage | null; bloc: [number, number] | null; chapitre: number;
  /** Premier et dernier niveau : ceux de la zone, ou ceux qu'on lui prête quand elle n'en a pas (un pays paisible : sept niveaux, dès sa première récolte). */
  n0: number; n1: number;
  adversaires: MonstreCasting[]; boss: BossCasting[]; donjons: DonjonCasting[];
  /** Objets communs et objets déjà montés de la zone. */
  objets: Map<string, ObjetDef>; propres: ObjetDef[];
  panoplies: PanoplieDef[]; recettes: RecetteDef[]; recoltes: RessourceRecolteDef[]; boutiques: BoutiqueDef[];
  pnj: PnjDef[]; dialogues: DialogueDef[]; quetes: QueteDef[];
  /** Quêtes de la fiche, avec leur identifiant : connues avant d'être montées, pour qu'un butin puisse les citer. */
  annonces: { id: string; titre: string; donneur: string; niveau: number; champ: string; faire: string[][]; /** Une quête de métier. */ classe?: ClasseId }[];
  /** Les métiers dont les maîtres vivent ici, dans l'ordre des classes (Grand-Étal seulement). */
  metiers: FicheClasse[];
  dessins: string[];
  /** Butins en plus de l'ordinaire : ce que la fiche fait tomber (« sur »), par monstre ou boss. */
  butins: Map<string, ButinDef[]>;
  /** Récompenses que le montage ajoute à une quête (compagnon, Fève), par identifiant de quête. */
  cadeaux: Map<string, { objets: string[]; feve?: string }>;
  /** Champs `objets` de la fiche déjà employés : le reste est une faute de frappe. */
  employes: Set<string>;
  /** Boutique tenue par chaque PNJ. */
  tient: Map<string, string>;
  /** Sbires choisis pour les salles du donjon : leur butin peut entrer dans les recettes du boss. */
  sbires: MonstreDef[];
}

export function ouvrirAtelier(k: Casting, f: Fiche, carnet: Carnet, communs: Communs): Atelier {
  const rang = communs.ordre.findIndex(z => z.id === k.zone), o = communs.ordre[rang], niveaux = o ? o.niveaux : k.niveaux ?? null;
  const recoltes = (k.recoltes ?? []).map(r => r.niveau ?? 1), n0 = niveaux?.[0] ?? (k.zone === 'grand-etal' ? 12 : Math.min(...recoltes, 200)), n1 = niveaux?.[1] ?? (k.zone === 'grand-etal' ? 15 : k.paisible ? n0 + 6 : Math.max(...recoltes, n0));
  return {
    zone: k.zone, nom: o?.nom ?? k.nom ?? k.zone, k, f, carnet, communs, niveaux, bloc: o ? o.bloc : k.bloc ?? null, chapitre: rang + 1, n0, n1,
    adversaires: adversaires(k), boss: bossDe(k), donjons: donjonsDe(k), objets: new Map(communs.objets.map(q => [q.id, q])), propres: [], panoplies: [], recettes: [], recoltes: [], boutiques: [], pnj: [],
    dialogues: [], quetes: [], annonces: [], metiers: [], dessins: [...(k.monstres ?? []).map(m => m.id), ...tousLesBossDe(k).map(b => b.id), ...(k.invites ?? []).map(i => i.id), ...(k.compagnon ? [k.compagnon.id] : [])],
    butins: new Map(), cadeaux: new Map(), employes: new Set(), tient: new Map(), sbires: []
  };
}

export function ajouterObjet(a: Atelier, o: ObjetDef, champ: string): ObjetDef {
  if (a.objets.has(o.id)) a.carnet.faute(champ, `l'objet « ${o.id} » existe déjà${a.propres.some(p => p.id === o.id) ? ' dans cette zone' : ' parmi les objets communs'}`, 'Donne-lui un autre nom.');
  a.objets.set(o.id, o); a.propres.push(o);
  return o;
}

// ---------------------------------------------------------------------------------------------------------------------
// Retrouver ce que cite un auteur : identifiant exact, ou nom écrit en entier.
// ---------------------------------------------------------------------------------------------------------------------

/** Ce qu'une quête va chercher dans un autre pays, cité par son identifiant exact : → son nom. */
export const objetAilleurs = (a: Atelier, id: string): string | undefined =>
  a.communs.castings.flatMap(k => [...adversaires(k).map(m => m.ressource), ...tousLesBossDe(k).map(b => b.ressource), ...(k.recoltes ?? []).map(r => r.objet)]).find(o => o?.id === id)?.nom;
export const bossAilleurs = (a: Atelier, id: string): string | undefined => a.communs.castings.flatMap(tousLesBossDe).find(b => b.id === id)?.nom;
export const monstreAilleurs = (a: Atelier, id: string): string | undefined => a.communs.castings.flatMap(adversaires).find(m => m.id === id)?.nom;
export const donjonAilleurs = (a: Atelier, id: string): string | undefined => a.communs.castings.flatMap(donjonsDe).find(d => d.id === id)?.nom;
export const pointAilleurs = (a: Atelier, id: string): string | undefined => a.communs.castings.flatMap(k => k.recoltes ?? []).find(r => r.id === id)?.nom;

const chercher = (brut: string, ids: readonly string[]): string | undefined => { const t = brut.trim(); return ids.find(i => i === t) ?? ids.find(i => i === slug(t, true)) ?? ids.find(i => i.endsWith(`.${slug(t)}`)); };
function trouver(a: Atelier, brut: string, ids: readonly string[], champ: string, quoi: string): string {
  const id = chercher(brut, ids);
  if (!id) a.carnet.faute(champ, `${quoi} « ${brut} » n'existe pas`, parmi(brut, ids.map(i => (i.startsWith(`${a.zone}.`) ? i.slice(a.zone.length + 1) : i)), 'Connus'));
  return id ?? brut;
}
export const idObjet = (a: Atelier, brut: string, champ: string): string => {
  // On cherche d'abord dans la zone : c'est là que se trouvent les bonnes suggestions.
  const id = chercher(brut, [...a.objets.keys()]) ?? (objetAilleurs(a, brut.trim()) ? brut.trim() : undefined);
  return id ?? trouver(a, brut, a.propres.map(o => o.id), champ, 'l\'objet');
};
/** `partout` : une quête peut envoyer chasser dans un autre pays ; un groupe, un butin, non. */
export const idMonstre = (a: Atelier, brut: string, champ: string, partout = false): string => {
  const siens = [...a.adversaires.map(m => m.id), ...(a.k.invites ?? []).map(i => i.id)], id = chercher(brut, [...siens, ...a.communs.sbires.map(s => s.id)]) ?? (partout && monstreAilleurs(a, brut.trim()) ? brut.trim() : undefined);
  return id ?? trouver(a, brut, siens, champ, 'le monstre');
};
export const idBoss = (a: Atelier, brut: string, champ: string): string => bossAilleurs(a, brut.trim()) ? brut.trim() : trouver(a, brut, tousLesBossDe(a.k).map(b => b.id), champ, 'le boss');
export const idDonjon = (a: Atelier, brut: string, champ: string): string => donjonAilleurs(a, brut.trim()) ? brut.trim() : trouver(a, brut, a.donjons.map(d => d.id), champ, 'le donjon');
export const idCarte = (a: Atelier, brut: string, champ: string): string => {
  const t = brut.trim(), ailleurs = a.communs.castings.flatMap(k => (k.cartes ?? []).map(c => c.id));
  return ailleurs.includes(t) ? t : trouver(a, brut, (a.k.cartes ?? []).map(c => c.id), champ, 'la carte');
};
/** Le Compagnon du Tour a un double par zone : son nom court mène à celui d'ici. */
export const idPnj = (a: Atelier, brut: string, champ: string): string => {
  const ici = [...new Set([...(a.k.pnj ?? []).map(p => p.id), ...Object.keys(a.f.pnj ?? {})])], id = chercher(brut, ici);
  if (id) return pnjIci(a, id);
  const ailleurs = a.communs.castings.flatMap(k => (k.pnj ?? []).map(p => p.id)).find(p => p === brut.trim());
  return ailleurs ?? (a.communs.gens?.has(brut.trim()) ? brut.trim() : trouver(a, brut, ici, champ, 'le PNJ'));
};
/** Un personnage du casting d'une autre zone, de passage ici, porte le nom de la zone. */
export const pnjIci = (a: Atelier, id: string): string => ((a.k.pnj ?? []).some(p => p.id === id) || !a.communs.castings.some(k => k.zone !== a.zone && k.pnj?.some(p => p.id === id)) ? id : `${id}-${a.zone}`);
export const idQuete = (a: Atelier, brut: string, champ: string): string => {
  const ailleurs = a.communs.castings.flatMap(k => [k.quetes?.chapitre, ...(k.quetes?.secondaires ?? [])].filter(q => !!q).map(q => slug(q.titre)));
  return chercher(brut, [...a.annonces.map(q => q.id), ...ailleurs, ...(a.communs.titres ?? []).map(t => slug(t))]) ?? (brut === 'chapitre' && a.annonces[0] ? a.annonces[0].id : trouver(a, brut, a.annonces.map(q => q.id), champ, 'la quête'));
};
export const idPoint = (a: Atelier, brut: string, champ: string, partout = false): string => {
  const siens = (a.k.recoltes ?? []).map(r => r.id), tous = [...siens, ...a.communs.recoltes.map(r => r.id)], parObjet = [...(a.k.recoltes ?? []).map(r => ({ id: r.id, objet: r.objet?.id })), ...a.communs.recoltes];
  return chercher(brut, tous) ?? parObjet.find(r => r.objet === slug(brut))?.id ?? (partout && pointAilleurs(a, brut.trim()) ? brut.trim() : trouver(a, brut, siens, champ, 'le point de récolte'));
};

/** « sable-fin x3 », « sable-fin x2-4 », « x3 » tout seul : ce qui reste devant, et la quantité. */
export function lireQuantite(brut: string): { reste: string; n: Plage | null } {
  const m = /^(?:(.*?)\s+)?[x×](\d+)(?:-(\d+))?$/.exec(brut.trim());
  return m ? { reste: m[1] ?? '', n: [Number(m[2]), Number(m[3] ?? m[2])] } : { reste: brut.trim(), n: null };
}
export function lireLot(a: Atelier, brut: string, champ: string): { objet: string; n: number } {
  const { reste, n } = lireQuantite(brut);
  return { objet: idObjet(a, reste, champ), n: n?.[0] ?? 1 };
}

const CONDITIONS = 'niveau 36 ; quete chapitre encours|faite|jamais ; liberee ; donjon salle-des-cadences ; objet sable-fin x3 ; classe levainqueur ; metier cueilleur 30 ; ble 50 ; heure 20-6 ; succes id. « non » devant pour dire le contraire, « ou » entre deux pour l\'une ou l\'autre';
/** « niveau 36 », « quete chapitre encours », « non liberee »… ; une liste se lit « et ». */
export function lireCondition(a: Atelier, brut: string | string[], champ: string): Condition {
  if (Array.isArray(brut)) { const l = brut.map((t, i) => lireCondition(a, t, `${champ}[${i}]`)); return l.length === 1 ? l[0]! : { type: 'et', conditions: l }; }
  const choix = brut.split(/\s+ou\s+/);
  if (choix.length > 1) return { type: 'ou', conditions: choix.map(t => lireCondition(a, t, champ)) };
  const mots = brut.trim().split(/\s+/), [type = '', arg = '', plus = ''] = mots;
  if (type === 'non') return { type: 'non', condition: lireCondition(a, mots.slice(1).join(' '), champ) };
  switch (type) {
    case 'niveau': if (Number(arg)) return { type, min: Number(arg) }; break;
    case 'quete': if (['encours', 'faite', 'jamais'].includes(plus || 'faite')) return { type, quete: idQuete(a, arg, champ), etat: (plus || 'faite') as 'faite', ...(mots[3] ? { etape: mots[3] } : {}) }; break;
    case 'liberee': return { type: 'zone-liberee', zone: arg || a.zone };
    case 'donjon': if (arg) return { type, donjon: arg }; break;
    case 'objet': if (arg) { const l = lireLot(a, mots.slice(1).join(' '), champ); return { type, objet: l.objet, ...(l.n > 1 ? { n: l.n } : {}) }; } break;
    case 'classe': return { type, classe: arg as never };
    case 'metier': if (METIERS.includes(arg) && Number(plus)) return { type, metier: arg as never, niveau: Number(plus) }; break;
    case 'ble': if (Number(arg)) return { type, min: Number(arg) }; break;
    case 'heure': { const m = /^(\d+)-(\d+)$/.exec(arg); if (m) return { type, de: Number(m[1]), a: Number(m[2]) }; break; }
    case 'succes': if (arg) return { type, succes: arg }; break;
    default:
  }
  a.carnet.faute(champ, `condition illisible : « ${brut} »`, `Écris : ${CONDITIONS}.`);
  return { type: 'niveau', min: 1 };
}

// « Le Marchand » dans une phrase : « le Marchand », « au Marchand », « du Marchand »
export { aQui as versNom, dansLaPhrase, deQui as de } from '../../src/noyau/textes';
