// Monstres, invités et boss : du rôle, de la taille et de l'élément (casting) à la fiche complète ; puis les groupes de la zone et les salles du donjon.
import type { Element, ElementSort, Plage } from '../../src/types/commun';
import type { BossDef, ComportementIA, DefiDonjon, GroupeDef, MonstreDef, RoleMonstre } from '../../src/types/contenu';
import { creerAlea } from '../../src/noyau/alea';
import { insecables } from '../lib/textes';
import { COMMANDES } from '../lib/catalogue';
import type { BossCasting, InviteCasting, MonstreCasting } from '../lib/casting';
import { slug } from '../validation/forme';
import { poidsDuGroupe, POIDS_SEUL, soliditeSeul } from '../validation/monde';
import { parmi, type Carnet } from './carnet';
import type { FicheBoss, FicheMonstre } from './fiche';
import { compilerSort, lireIdee, lireSort } from './sorts';

interface Reglage { v: number; d: number; cm: number; pas: number; ouverture: number; rideau: number; fauxFuyant: number; comportement: ComportementIA }
/**
 * Ce que chaque rôle change à un monstre normal (V = 1, D = 1). Les bêtes sortent à deux ou trois : chacune est moins solide qu'un monstre normal et
 * frappe plus fort, pour des combats courts où l'on fait attention (réglé avec `npm run simuler` : 4 à 6 manches, 25 à 40 % de Victuailles perdues).
 */
export const ROLES: Record<Exclude<RoleMonstre, 'sbire'>, Reglage> = {
  melee: { v: 0.7, d: 1.4, cm: 6, pas: 4, ouverture: 1, rideau: 1, fauxFuyant: 0.5, comportement: 'colle' },
  tank: { v: 0.9, d: 1.1, cm: 6, pas: 3, ouverture: 0.8, rideau: 1.8, fauxFuyant: 0, comportement: 'colle' },
  tireur: { v: 0.55, d: 1.2, cm: 6, pas: 3, ouverture: 1.2, rideau: 0, fauxFuyant: 1.5, comportement: 'tire' },
  embusque: { v: 0.5, d: 1.4, cm: 6, pas: 4, ouverture: 1.3, rideau: 0.5, fauxFuyant: 2, comportement: 'embusque' },
  controleur: { v: 0.65, d: 1.2, cm: 6, pas: 3, ouverture: 1, rideau: 0.5, fauxFuyant: 1, comportement: 'tire' },
  soutien: { v: 0.55, d: 1.1, cm: 6, pas: 4, ouverture: 1.3, rideau: 0, fauxFuyant: 2, comportement: 'soutien' },
  soigneur: { v: 0.5, d: 1.05, cm: 6, pas: 3, ouverture: 1.1, rideau: 0, fauxFuyant: 1.5, comportement: 'soigne' },
  invocateur: { v: 0.65, d: 1.15, cm: 6, pas: 3, ouverture: 1, rideau: 0.5, fauxFuyant: 1, comportement: 'invoque' },
  boss: { v: 6.5, d: 1.25, cm: 9, pas: 3, ouverture: 1.2, rideau: 1.5, fauxFuyant: 0, comportement: 'colle' }
};
/** Qui craint qui : la Flambée craint l'Eaudace, qui craint l'Éclair, qui craint le Terroir, qui craint le Soufflé, qui craint la Flambée. */
export const CRAINT: Record<Element, Element> = { F: 'E', E: 'C', C: 'T', T: 'S', S: 'F' };
const arrondi = (x: number, pas = 0.05): number => Math.round(Math.round(x / pas) * pas * 1000) / 1000;
const borner = (x: number, bas: number, haut: number): number => Math.min(haut, Math.max(bas, x));

export interface Creature { id: string; nom: string; rare?: boolean; role?: RoleMonstre; comportement?: ComportementIA; famille?: string; taille?: number; element?: ElementSort; sorts?: string[] }

function multiplicateurs(role: Exclude<RoleMonstre, 'sbire'>, comportement: ComportementIA, taille: number, rare: boolean, niveau: number): Omit<Reglage, 'comportement'> & { xp: number; ble: number } {
  const r = ROLES[role], gros = role === 'boss' ? 0 : taille - 1, m = { v: r.v * borner(1 + 0.3 * gros, 0.85, 1.3), d: r.d, cm: r.cm, pas: r.pas, ouverture: arrondi(r.ouverture * borner(1 - 0.4 * gros, 0.7, 1.3), 0.1), rideau: r.rideau, fauxFuyant: r.fauxFuyant };
  if (taille >= 1.6 && role !== 'boss') m.pas = Math.max(2, m.pas - 1);
  if (comportement === 'immobile') { m.pas = 0; m.v *= 1.15; m.fauxFuyant = 0; }
  if (comportement === 'fuit') { m.fauxFuyant += 1; m.v *= 0.9; m.pas += 1; }
  // Au début du jeu, un coup d'artisan pèse plus lourd : les bêtes sont un peu plus solides, sinon elles tombent avant d'avoir joué.
  if (role !== 'boss') m.v *= 1 + 0.3 * borner((20 - niveau) / 15, 0, 1);
  // Le rare sort seul : il vaut un groupe à lui tout seul.
  if (rare) { m.v = Math.min(1.9, m.v * 1.8); m.d *= 1.4; }
  // L'XP paie l'effort : un monstre deux fois plus solide et plus fort rapporte à peu près le double.
  const effort = 0.3 + 0.7 * m.v * m.d;
  // Passé le niveau 20, on porte rarement huit pièces faites pour soi : les bêtes en tiennent compte (`npm run simuler -- --equipement vrai`).
  if (role !== 'boss') { const doux = 1 - 0.1 * borner((niveau - 19) / 10, 0, 1); m.v *= doux; m.d *= doux; }
  m.v = arrondi(m.v); m.d = arrondi(m.d);
  return { ...m, xp: role === 'boss' ? 6 : arrondi(effort * (rare ? 1.8 : 1), 0.1), ble: role === 'boss' ? 8 : arrondi(effort * (rare ? 2.5 : 1), 0.1) };
}

export interface OptionsCreature { zone: string; niveaux: Plage; dessins: readonly string[]; butin: MonstreDef['butin'] }

/** Un monstre (ou un invité) complet ; `null` si sa fiche est trop abîmée pour continuer. */
export function monterMonstre(m: Creature, f: FicheMonstre, champ: string, o: OptionsCreature, k: Carnet, boss = false): MonstreDef | null {
  const role = (f.role ?? (boss ? 'boss' : m.role) ?? 'melee') as Exclude<RoleMonstre, 'sbire'>, element = (f.element ?? m.element) as Element | undefined;
  if (!ROLES[role]) { k.faute(`${champ}.role`, `rôle inconnu « ${role} »`, parmi(role, Object.keys(ROLES))); return null; }
  if (!element || !CRAINT[element]) { k.faute(`${champ}.element`, `« ${m.nom} » n'a pas d'élément`, boss ? 'Un boss choisit le sien : "element": "F", "E", "T", "S" ou "C".' : 'Le casting ne le dit pas pour un invité : ajoute "element", "role" et "famille".'); return null; }
  const comportement = f.comportement ?? m.comportement ?? ROLES[role].comportement, taille = f.taille ?? m.taille ?? 1, x = multiplicateurs(role, comportement, taille, !!m.rare, (o.niveaux[0] + o.niveaux[1]) / 2);
  const faible = (f.faible ?? CRAINT[element]) as Element;
  const sorts = (f.sorts ?? []).map((brut, i) => {
    // Le nom et le texte viennent du casting : au même rang, ou sous le même nom.
    const ici = `${champ}.sorts[${i}]`, s = lireSort(brut, ici, k);
    return s && compilerSort(s, { id: m.id, nom: m.nom, element, idee: s.nom ? m.sorts?.find(t => slug(lireIdee(t).nom) === slug(s.nom!)) : m.sorts?.[i], dessins: o.dessins }, ici, k);
  }).filter(s => !!s);
  const noms = new Set<string>();
  for (const s of sorts) { if (noms.has(s.id)) k.faute(`${champ}.sorts`, `deux sorts s'appellent « ${s.nom} »`, 'Donne-leur des noms différents.'); noms.add(s.id); }
  if (!sorts.length) return null;
  const invoque = sorts.flatMap(s => s.effets).some(b => b.type === 'invoque');
  const commis = f.commis ?? (invoque ? 2 : undefined);
  return {
    id: m.id, nom: insecables(m.nom), zone: o.zone, niveaux: o.niveaux, role, comportement, famille: f.famille ?? m.famille ?? 'animal',
    multiplicateurs: { victuailles: f.victuailles ?? x.v, degats: f.degats ?? x.d }, cm: f.cm ?? x.cm, pas: f.pas ?? x.pas, ...(f.rayon ? { rayon: f.rayon } : {}),
    ouverture: f.ouverture ?? x.ouverture, rideau: f.rideau ?? x.rideau, fauxFuyant: f.fauxFuyant ?? x.fauxFuyant,
    conservation: (f.conservation as MonstreDef['conservation']) ?? { [element]: boss ? 25 : 20, [faible]: boss ? -15 : -20 },
    ...(commis ? { commis } : {}), sorts, butin: o.butin, xp: f.xp ?? x.xp, ble: f.ble ?? x.ble, ...(m.rare ? { rare: true } : {}), dessin: m.id, taille,
    ...(f.repliques?.length ? { repliques: f.repliques.map(insecables) } : {}), ...(f.recherche ? { recherche: insecables(f.recherche) } : {}), texte: insecables(f.texte)
  };
}

const CONDITIONS_DEFI = ['manches 10', 'sans-element F', 'sans-tomber', 'commande fait-main', 'mecanique cle', 'brigade 1', 'niveau 40'];
function condition(brut: string, champ: string, k: Carnet): DefiDonjon['condition'] | null {
  const [type = '', arg = ''] = brut.trim().split(/\s+/), n = Number(arg);
  if (type === 'sans-tomber') return { type };
  if ((type === 'manches' || type === 'brigade' || type === 'niveau') && Number.isInteger(n) && n > 0) return { type, max: n };
  if (type === 'sans-element' && 'FETSC'.includes(arg) && arg) return { type, element: arg as Element };
  if (type === 'commande' && COMMANDES.includes(arg)) return { type, commande: arg };
  if (type === 'mecanique' && arg) return { type, cle: arg };
  k.faute(champ, `condition de défi inconnue « ${brut} »`, type === 'commande' ? parmi(arg, COMMANDES, 'Commandes') : `Écris par exemple : ${CONDITIONS_DEFI.join(' ; ')}.`);
  return null;
}

/** Un défi du casting : « Nom » : phrase, Nom : phrase, ou la phrase toute seule. Un nom sans guillemets se reconnaît au verbe qui le suit (« Vite tondu : vaincre… »). */
export function lireDefi(brut: string | undefined): { nom: string; texte: string } {
  const t = (brut ?? '').trim(), m = /^«\s*([^»]*?)\s*»\s*:\s*(.*)$/s.exec(t) ?? /^([^:]{3,40}?)\s*:\s*(\S+(?:er|ir|re)\s.*)$/s.exec(t), texte = m ? m[2]! : t;
  return { nom: m ? m[1]! : '', texte: texte.charAt(0).toUpperCase() + texte.slice(1) };
}

export interface OptionsBoss extends OptionsCreature { secret?: boolean; defis: readonly string[]; gardesPossibles: ReadonlyMap<string, MonstreDef>; gardesParDefaut: readonly string[]; mecaniques: readonly string[] }

export function monterBoss(b: BossCasting, f: FicheBoss, champ: string, o: OptionsBoss, k: Carnet): BossDef | null {
  const m = monterMonstre({ id: b.id, nom: b.nom, taille: b.taille }, f, champ, o, k, true);
  const phases = (f.phases ?? []).map((p, i) => {
    const [nom, annonce, texte] = Array.isArray(p) ? p : [p?.nom, p?.annonce, p?.texte];
    if (!nom || !annonce || !texte) k.faute(`${champ}.phases[${i}]`, 'une phase a un nom, une annonce et une règle', 'Écris ["Nom", "Ce qui s\'affiche en grand", "La règle, expliquée au joueur."].');
    return { nom: insecables(String(nom ?? '')), annonce: insecables(String(annonce ?? '')), texte: insecables(String(texte ?? '')) };
  });
  const defis = (f.defis ?? []).map((d, i): DefiDonjon | null => {
    // « Nom | texte | condition » : ce qui manque vient du casting, au même rang.
    const ici = `${champ}.defis[${i}]`, morceaux = typeof d === 'string' ? d.split('|').map(t => t.trim()) : [d.nom, ...(d.texte ? [d.texte] : []), d.condition];
    const prevu = lireDefi(o.defis[i]), nom = morceaux.length > 1 ? morceaux[0]! : prevu.nom, texte = morceaux.length > 2 ? morceaux[1]! : prevu.texte;
    if (!nom || morceaux.length > 3 || morceaux.some(t => !t)) { k.faute(ici, 'un défi s\'écrit « Nom | condition » ou « Nom | texte | condition »', `${prevu.texte && !prevu.nom ? 'Le casting donne la phrase, mais pas de nom. ' : ''}Conditions : ${CONDITIONS_DEFI.join(' ; ')}.`); return null; }
    const c = condition(morceaux.at(-1)!, ici, k);
    if (!texte) k.faute(ici, `le défi « ${nom} » n'a pas de texte`, 'Le casting n\'en propose pas à ce rang : écris « Nom | texte | condition ».');
    return c && { id: slug(nom), nom: insecables(nom), texte: insecables(texte), condition: c };
  }).filter(d => !!d);
  if (defis.length !== 3) k.conseil(`${champ}.defis`, `${defis.length} défi(s)`, 'Il en faut trois par donjon.');
  const gardes = (f.gardes ?? o.gardesParDefaut.map((id, i): [string, number[]] => [id, i ? [0, 0, 1, 1] : [0, 1, 1, 2]])).map(([id, n], i) => {
    const ici = `${champ}.gardes[${i}]`;
    if (!o.gardesPossibles.has(id)) k.faute(ici, `garde inconnu « ${id} »`, parmi(id, o.gardesPossibles.keys(), 'Monstres'));
    if (!Array.isArray(n) || n.length !== 4) k.faute(ici, 'il faut quatre nombres : pour 1, 2, 3 et 4 artisans', 'Écris ["sucricate", [0, 1, 1, 2]].');
    return { monstre: id, n: (Array.isArray(n) && n.length === 4 ? n : [0, 1, 1, 2]) as [number, number, number, number] };
  });
  const mecanique = f.mecanique ?? b.id;
  if (o.mecaniques.length && !o.mecaniques.includes(mecanique)) k.conseil(`${champ}.mecanique`, `la mécanique « ${mecanique} » n'est pas encore écrite dans src/combat/boss/`, 'Rien à changer : le boss se bat comme un monstre ordinaire en attendant. Décris bien ses règles dans « phases ».');
  return m && {
    ...m, role: 'boss', mecanique, titre: insecables(f.titre ?? b.titre ?? ''), affiche: b.id, gardes, phases, conseils: (f.conseils ?? []).map(insecables), defis, ...(o.secret ? { secret: true } : {})
  };
}

export const creatureDuCasting = (m: MonstreCasting): Creature => m;
export const creatureInvitee = (i: InviteCasting, element: ElementSort): Creature => ({ ...i, element });

// ---------------------------------------------------------------------------------------------------------------------
// Groupes de la zone
// ---------------------------------------------------------------------------------------------------------------------

/** « chameau-mille + scorpi-oignon 3 » ou « … 4 brigade 2 ». */
function lireGroupe(brut: string, i: number, ids: readonly string[], k: Carnet): GroupeDef | null {
  const m = /^(.*?)(?:\s+(\d+))?(?:\s+brigade\s+(\d))?$/.exec(brut.trim()), composition = (m?.[1] ?? '').split(/\s*\+\s*/).flatMap(t => { const x = /^(.*?)\s*x(\d)$/.exec(t); return x ? Array.from({ length: Number(x[2]) }, () => x[1]!) : [t]; });
  for (const id of composition) if (!ids.includes(id)) { k.faute(`groupes[${i}]`, `« ${id} » n'est pas un monstre ordinaire de la zone`, parmi(id, ids, 'Monstres')); return null; }
  return { composition, poids: Number(m?.[2] ?? 3), ...(m?.[3] ? { brigadeMin: Number(m[3]) } : {}) };
}

/**
 * Des groupes variés à partir des monstres ordinaires : au moins cinq pour un artisan seul (un à trois monstres, pas trop lourds), puis pour deux,
 * trois et quatre artisans. Chaque monstre y passe, et deux groupes ne se ressemblent pas trop.
 */
export function composerGroupes(monstres: MonstreDef[], zone: string, niveau: number, forces: string[] | undefined, k: Carnet): GroupeDef[] {
  const ids = monstres.map(m => m.id);
  if (forces) return forces.map((g, i) => lireGroupe(g, i, ids, k)).filter(g => !!g);
  if (!monstres.length) return [];
  const alea = creerAlea(`groupes/${zone}`), parId = new Map(monstres.map(m => [m.id, m])), poids = (c: string[]) => poidsDuGroupe(c.map(id => parId.get(id)!));
  const usage = new Map(ids.map(id => [id, 0])), pris: GroupeDef[] = [];
  const multi = (n: number, depuis = 0): string[][] => (n === 0 ? [[]] : ids.slice(depuis).flatMap((id, i) => multi(n - 1, depuis + i).map(r => [id, ...r])));
  const solide = (c: string[]) => c.reduce((s, id) => s + parId.get(id)!.multiplicateurs.victuailles, 0);
  const choisir = (tailles: number[], bas: number, haut: number, combien: number, brigadeMin?: number) => {
    const ecart = (c: string[]) => { const p = poids(c); return p < bas ? bas - p : Math.max(0, p - haut); };
    let l = tailles.flatMap(n => multi(n)).filter(c => new Set(c).size >= (brigadeMin || c.length > 2 ? 2 : 1) && (brigadeMin || (!ecart(c) && solide(c) <= soliditeSeul(niveau))));
    // Un pays de petites bêtes n'atteint pas toujours le poids voulu pour une brigade : on prend ce qui s'en approche le plus.
    if (brigadeMin) { l.sort((a, b) => ecart(a) - ecart(b)); l = l.slice(0, Math.max(combien * 3, l.filter(c => !ecart(c)).length)); }
    // Les bêtes d'un même pays sortent en familles différentes : on préfère mélanger, et on fait passer les moins vues.
    for (let n = 0; n < combien && l.length; n++) {
      const note = (c: string[]) => c.reduce((s, id) => s + usage.get(id)!, 0) / c.length + (c.length === 1 ? 0.6 : 0) - new Set(c).size * 0.25 + pris.filter(g => g.composition.every(id => c.includes(id)) && g.composition.length === c.length).length * 5 + alea.suivant() * 0.5;
      const mieux = l.map(c => ({ c, n: note(c) })).sort((a, b) => a.n - b.n)[0]!.c;
      l = l.filter(c => c !== mieux);
      for (const id of mieux) usage.set(id, usage.get(id)! + 1);
      pris.push({ composition: mieux, poids: brigadeMin ? 3 : mieux.length === 1 ? 1 : 3, ...(brigadeMin ? { brigadeMin } : {}) });
    }
  };
  choisir([1, 2, 3], POIDS_SEUL * 0.5, POIDS_SEUL * (niveau > 20 ? 0.88 : 0.98), 6);
  // Une bête trop lourde à deux sort seule.
  for (const id of ids) if (!usage.get(id)) { pris.push({ composition: [id], poids: 2 }); usage.set(id, 1); }
  choisir([4, 5], POIDS_SEUL * 1.7, POIDS_SEUL * 3, 3, 2);
  choisir([5, 6], POIDS_SEUL * 2.6, POIDS_SEUL * 4.5, 2, 3);
  choisir([6], POIDS_SEUL * 3.4, POIDS_SEUL * 8, 2, 4);
  return pris;
}

/** Les trois salles d'un donjon : pour 1, 2, 3 et 4 artisans, des bêtes du pays et des sbires d'enseigne, de plus en plus fortes. */
export function composerSalles(monstres: MonstreDef[], sbires: MonstreDef[], niveau: number, graine: string): string[][][] {
  const alea = creerAlea(`salles/${graine}`), parId = new Map([...monstres, ...sbires].map(m => [m.id, m]));
  const poids = (c: string[]) => poidsDuGroupe(c.map(id => parId.get(id)!));
  const solide = (c: string[]) => c.reduce((s, id) => s + parId.get(id)!.multiplicateurs.victuailles, 0), usage = new Map<string, number>();
  // Les Victuailles ne se rendent pas entre les salles : la première est légère, la dernière prépare au boss.
  return [0.52, 0.65, 0.8].map((part, salle) => {
    const vise = POIDS_SEUL * part, sbire = sbires[salle % Math.max(1, sbires.length)], essais: string[][] = [];
    for (let i = 0; i < 160; i++) {
      const n = alea.entier(2, 3), c = [...(sbire ? [sbire.id] : []), ...Array.from({ length: n - (sbire ? 1 : 0) }, () => alea.choix(monstres)!.id)];
      if (poids(c) <= POIDS_SEUL * 0.9 && solide(c) <= soliditeSeul(niveau)) essais.push(c);
    }
    const note = (c: string[]) => Math.abs(poids(c) - vise) + c.reduce((s, id) => s + (usage.get(id) ?? 0), 0) * 0.35 + (c.length - new Set(c).size) * 0.4;
    const seul = essais.sort((a, b) => note(a) - note(b))[0] ?? [(sbire ?? monstres[0]!).id];
    for (const id of seul) usage.set(id, (usage.get(id) ?? 0) + 1);
    const listes = [seul];
    // Deux artisans frappent deux fois plus et encaissent deux fois plus : le poids grandit plus vite que la brigade.
    for (const [n, taille] of [[2, 4], [3, 6], [4, 7]] as const) {
      const plus = [...listes[n - 2]!];
      while (plus.length < taille && poids(plus) < vise * n ** 1.7) {
        const dispo = [...monstres, ...sbires.slice(0, 2)].filter(m => plus.filter(id => id === m.id).length < 2);
        if (!dispo.length) break;
        plus.push(alea.choix(dispo)!.id);
      }
      listes.push(plus);
    }
    return listes;
  });
}
