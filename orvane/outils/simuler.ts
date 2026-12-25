// npm run simuler : des combats automatiques en série, pour juger l'équilibre. Vrais groupes, vraies cartes, vrais sorts : ce que rencontre un joueur.
//
//   npm run simuler                                   chaque zone écrite, un artisan seul de son niveau
//   npm run simuler -- --zone pres-sales              une zone : par classe, par groupe, puis son donjon
//   npm run simuler -- --zone pres-sales --brigade 2  à deux (de 1 à 4 ; « --brigade 1-4 » : toutes les tailles)
//   npm run simuler -- --zone pres-sales --carte dunes          une seule carte
//   npm run simuler -- --zone pres-sales --donjon     le donjon et son boss seulement ; --boss : le boss seulement
//   npm run simuler -- --groupe "scarabeignet x2 + sucricate" --niveau 36        un groupe précis
//   npm run simuler -- --duel --equipement vrai       chaque métier contre son maître, aux niveaux 100 et 200 (src/systeme/constantes.ts, DUEL)
//
//   --classe merlanceur    une seule classe (sinon les huit, à tour de rôle)
//   --niveau 36            le niveau des artisans (sinon celui du groupe)
//   --equipement reference | vrai | courant | histoire | achats | aucun     huit pièces faites pour lui (la courbe EQUIPEMENT), le meilleur des objets écrits, les
//                          pièces ordinaires d'environ un pays plus tôt, ce que l'histoire a offert et rien d'autre, la même chose avec ce qui se vend, ou la tenue de départ
//   --force 0.8 | 0.7/0.9  le boss avec ses Victuailles et ses coups multipliés, pour chercher le bon réglage avant de l'écrire dans sa fiche
//   --combats 48           par mesure ; --graine essai : une autre série ; --json
//
// Ce qu'on vise, seul et à niveau égal (BIBLE §5) : 4 à 7 manches, 5 % de défaites au plus, et 20 à 40 % de Victuailles perdues avec l'équipement « courant »,
// 15 à 35 % avec les autres ; un peu moins jusqu'au niveau 20. Pour un boss : src/combat/boss/GUIDE.md. Trop doux ou trop dur ? Règle d'abord le « mordant » du
// pays dans sa fiche. « d'une traite » : le donjon entier sans se reposer, en mangeant comme le ferait un joueur.
// C'est l'ordinateur qui joue l'artisan : un joueur attentif fait mieux, un débutant moins bien. Un combat « bloqué » (deux tireurs qui ne se voient pas et
// n'avancent plus) ne compte pas : cela n'arrive qu'entre ordinateurs.
import { parseArgs } from 'node:util';
import { systeme } from '../src/systeme';
import { combat } from '../src/combat';
import type { MonstreCombat } from '../src/combat/types';
import { D } from '../src/donnees';
import { monde } from '../src/monde';
import { creerAlea } from '../src/noyau/alea';
import { DUEL } from '../src/systeme/constantes';
import { classeDeQuete } from '../src/systeme/sorts';
import type { ClasseId } from '../src/types/commun';
import type { DonjonDef, MonstreDef, ZoneDef } from '../src/types/contenu';
import { chargerDisque } from './charge-disque';
import { lanceDirectement } from './lib/json';
import { brigadeDEssai, CLASSES, EQUIPEMENTS, type Equipement } from './simulation/artisans';
import { bilan, CIBLE_BOSS, cibleDe, jouer, juger, moyenne, type Bilan, type Cible, type Issue } from './simulation/combats';
import { poidsDuGroupe } from './validation/monde';
import { suggestion } from './validation/rapport';

export interface Reglages { combats: number; brigade: number; classe?: ClasseId; niveau?: number; equipement: Equipement; graine: string; /** Une seule carte de la zone. */ carte?: string; /** Victuailles et coups du boss, multipliés. */ force?: [number, number] }
interface Mesure extends Issue { classe: string; groupe: string; niveau: number }

/** Les classes à tour de rôle ; une brigade en prend qui se suivent. */
const classesDe = (r: Reglages, k: number): ClasseId[] => Array.from({ length: r.brigade }, (_, i) => (i === 0 && r.classe ? r.classe : CLASSES[(k * r.brigade + i) % CLASSES.length]!));
const lireGroupe = (ids: readonly string[]): string => [...new Set(ids)].sort().map(id => { const n = ids.filter(x => x === id).length; return n > 1 ? `${id} x${n}` : id; }).join(' + ');
const instancier = (l: readonly { monstre: string; niveau: number }[]): MonstreCombat[] => l.map((m, i) => combat.instancierMonstre(D.monstre(m.monstre), m.niveau, `${m.monstre}-${i + 1}`));

/** Les cartes où l'on se bat ; « dunes » ou « pres-sales.dunes » n'en garde qu'une. */
const cartesDe = (z: ZoneDef, une?: string) => z.cartes.filter(c => (c.groupes?.nombre[1] ?? 0) > 0 && c.role !== 'salle' && c.role !== 'boss' && (!une || c.id === une || c.id === `${z.id}.${une}`));

/** Des groupes comme on en croise : les cartes de la zone à tour de rôle, et le hasard du jeu. */
export function mesurerZone(z: ZoneDef, r: Reglages): Mesure[] {
  const cartes = cartesDe(z, r.carte), l: Mesure[] = [];
  if (!cartes.length || !z.niveaux) return l;
  const alea = creerAlea(`simuler/${r.graine}/${z.id}`);
  for (let k = 0; l.length < r.combats && k < r.combats * 4; k++) {
    const carte = monde.carte(cartes[k % cartes.length]!.id), classes = classesDe(r, k), temps = 1000 + 977 * alea.entier(1, 100000);
    // On regarde d'abord qui est là, puis on envoie quelqu'un de son niveau.
    const groupe = alea.choix(monde.groupes(brigadeDEssai(classes, r.niveau ?? Math.round((z.niveaux[0] + z.niveaux[1]) / 2), 'aucun', temps).compte, carte.id));
    if (!groupe) continue;
    const niveau = r.niveau ?? Math.max(1, Math.round(groupe.membres.reduce((s, m) => s + m.niveau, 0) / groupe.membres.length));
    const issue = jouer({ carte: combat.carteDeCombat(carte, groupe.case), artisans: brigadeDEssai(classes, niveau, r.equipement).prets, monstres: instancier(groupe.membres), graine: `${r.graine}/${z.id}/${k}`, options: {} });
    l.push({ ...issue, classe: classes.join('+'), groupe: lireGroupe(groupe.membres.map(m => m.monstre)), niveau });
  }
  return l;
}

/** Un groupe précis, sur les cartes de sa zone. */
export function mesurerGroupe(ids: readonly string[], r: Reglages): Mesure[] {
  const membres = ids.map(id => D.monstre(id)), zone = membres.map(m => m.zone).find(z => z && D.existe('zone', z)), cartes = zone ? D.zone(zone).cartes.filter(c => (c.groupes?.nombre[1] ?? 0) > 0) : [];
  const niveau = r.niveau ?? Math.round((membres[0]!.niveaux[0] + membres[0]!.niveaux[1]) / 2), ou = cartes.length ? cartes : D.tout.zones.flatMap(z => z.cartes).filter(c => (c.groupes?.nombre[1] ?? 0) > 0).slice(0, 4);
  return Array.from({ length: r.combats }, (_, k) => {
    const carte = monde.carte(ou[k % ou.length]!.id), classes = classesDe(r, k);
    const issue = jouer({
      carte: combat.carteDeCombat(carte, carte.groupes[k % Math.max(1, carte.groupes.length)]?.maison ?? carte.depart), artisans: brigadeDEssai(classes, niveau, r.equipement).prets, graine: `${r.graine}/groupe/${k}`, options: {},
      monstres: instancier(membres.map(m => ({ monstre: m.id, niveau: Math.max(m.niveaux[0], Math.min(m.niveaux[1], niveau)) })))
    });
    return { ...issue, classe: classes.join('+'), groupe: lireGroupe(ids), niveau };
  });
}

interface Etape { nom: string; boss: boolean; carte: string; salle: number }
const etapesDe = (d: DonjonDef): Etape[] => [...d.salles.map((s, i) => ({ nom: `salle ${i + 1}`, boss: false, carte: s.carte.id, salle: i })), { nom: D.boss(d.boss).nom, boss: true, carte: d.sallesBoss.id, salle: d.salles.length }];

/** Une salle telle que src/systeme la prépare. `parts` : ce qu'il reste de Victuailles à chacun en y entrant. */
function jouerEtape(d: DonjonDef, e: Etape, r: Reglages, k: number, parts?: number[]): Issue {
  const { compte, prets } = brigadeDEssai(classesDe(r, k), r.niveau ?? d.niveau, r.equipement), carte = monde.carte(e.carte), mecanique = e.boss ? D.boss(d.boss).mecanique : '';
  if (parts) prets.forEach((p, i) => { p.victuailles = Math.max(1, Math.round(p.victuaillesMax * parts[i]!)); });
  compte.monde.donjonEnCours = { donjon: d.id, salle: e.salle, difficulte: 0, artisans: compte.artisans.map(a => a.id) };
  const c = systeme.combatDonjon(compte)!, [fv, fd] = r.force ?? [1, 1], monstres = c.monstres.map((m, i) => (e.boss && i === 0 ? { ...m, victuaillesMax: Math.round(m.victuaillesMax * fv), multDegats: m.multDegats * fd } : m));
  return jouer({ carte: combat.carteDeCombat(carte, carte.groupes[0]?.maison ?? carte.depart), artisans: prets, monstres, graine: `${r.graine}/${d.id}/${e.salle}/${k}`, options: c.options, ...(mecanique ? { boss: mecanique } : {}) });
}
/** Chaque salle à part, Victuailles pleines : laquelle est trop dure ? */
export const mesurerDonjon = (d: DonjonDef, r: Reglages, bossSeul = false): { nom: string; boss: boolean; issues: (Issue & { classe: string })[] }[] =>
  etapesDe(d).filter(e => !bossSeul || e.boss).map(e => ({ nom: e.nom, boss: e.boss, issues: Array.from({ length: r.combats }, (_, k) => ({ ...jouerEtape(d, e, r, k), classe: classesDe(r, k).join(' + ') })) }));

/** Le donjon d'une traite, comme un joueur : on mange sous les deux tiers, et toujours avant le boss. `mange` : en nombre de fois ses Victuailles. */
export function traverserDonjon(d: DonjonDef, r: Reglages): { reussite: number; mange: number; echecs: Record<string, number> } {
  const echecs: Record<string, number> = {}, repas: number[] = [];
  for (let k = 0; k < r.combats; k++) {
    let parts = Array.from({ length: r.brigade }, () => 1), mange = 0;
    const rate = etapesDe(d).find(e => {
      parts = parts.map(p => { if (p >= (e.boss ? 0.95 : 0.66)) return p; mange += (1 - p) / r.brigade; return 1; });
      const x = jouerEtape(d, e, r, k, parts);
      parts = x.restes;
      return !x.gagne;
    });
    if (rate) echecs[rate.nom] = (echecs[rate.nom] ?? 0) + 1; else repas.push(mange);
  }
  return { reussite: repas.length / r.combats, mange: moyenne(repas), echecs };
}

/** Le maître que défie une quête de classe. */
export const maitreDe = (classe: ClasseId): string | undefined => D.tout.quetes.filter(q => classeDeQuete(q) === classe).flatMap(q => q.etapes.flatMap(e => e.objectifs.flatMap(o => (o.type === 'duel' ? [o.pnj] : []))))[0];
/** Le duel d'un métier contre son maître, tel que src/systeme le prépare, là où le maître se tient. */
export function mesurerDuel(classe: ClasseId, niveau: number, r: Reglages): Issue[] {
  const pnj = maitreDe(classe);
  if (!pnj) return [];
  const carte = monde.carte(D.pnj(pnj).carte), ici = carte.pnj.find(p => p.id === pnj)?.case ?? carte.depart;
  return Array.from({ length: r.combats }, (_, k) => {
    const { compte, prets } = brigadeDEssai([classe], niveau, r.equipement), c = systeme.combatDuel(compte, pnj)!;
    return jouer({ carte: combat.carteDeCombat(carte, ici), artisans: prets, monstres: c.monstres, graine: `${r.graine}/duel/${k}`, options: c.options });
  });
}
/** On perd sans rien y laisser : un duel peut être serré, pas injouable. */
const CIBLE_DUEL: Cible = { manches: [4, 18], perdu: [0.3, 0.9], defaites: 0.25 };

// ---------------------------------------------------------------------------------------------------------------------
// L'affichage
// ---------------------------------------------------------------------------------------------------------------------

const nombre = (x: number): string => x.toFixed(1).replace('.', ',').padStart(4), pct = (x: number): string => `${Math.round(x * 100)} %`.padStart(5);
const ligne = (nom: string, b: Bilan, c?: Cible, large = 30): string => `  ${nom.padEnd(large)} ${nombre(b.manches)} manches  ${pct(b.perdu)} perdues  ${pct(b.defaites)} de défaites${b.bloques ? `   (${b.bloques} bloqué${b.bloques > 1 ? 's' : ''})` : ''}${c ? `   ${juger(b, c).join(', ') || 'bien'}` : ''}`;
/** Rien à comparer pour une brigade, un artisan d'un autre niveau ou sans équipement. */
const cible = (r: Reglages, niveau: number): Cible | undefined => (r.brigade > 1 || r.niveau !== undefined || r.equipement === 'aucun' ? undefined : cibleDe(niveau, r.equipement !== 'courant'));
const parCle = <C extends 'classe' | 'groupe'>(l: readonly (Issue & Record<C, string>)[], cle: C): [string, Bilan][] => [...new Set(l.map(m => m[cle]))].map((x): [string, Bilan] => [x, bilan(l.filter(m => m[cle] === x))]);
/** Une ligne par classe, celle qui souffre le plus en premier. */
const direClasses = (l: readonly (Issue & { classe: string })[], marge: string): void => { for (const [nom, x] of parCle(l, 'classe').sort(([, p], [, q]) => q.perdu - p.perdu)) console.log(ligne(`${marge}${nom}`, x)); };

function direZone(z: ZoneDef, l: Mesure[], r: Reglages, detail: boolean): void {
  const b = bilan(l), c = cible(r, z.niveaux![1]);
  if (!detail) { console.log(ligne(`${z.nom} (${z.niveaux!.join(' à ')})`, b, c, 38)); return; }
  console.log(`\n== ${z.nom}, niveaux ${z.niveaux!.join(' à ')} : ${r.brigade > 1 ? `${r.brigade} artisans` : 'un artisan seul'}${r.niveau ? ` de niveau ${r.niveau}` : ', à niveau égal'}, ${b.n} combats ==`);
  console.log(ligne('en tout', b, c));
  if (r.brigade === 1 && !r.classe) { console.log('  Par classe'); direClasses(l, '  '); }
  const poids = (g: string) => poidsDuGroupe(g.split(' + ').flatMap(t => { const [id = '', n] = t.split(' x'); return Array.from({ length: Number(n ?? 1) }, () => D.monstre(id)); }));
  console.log('  Par groupe, du plus dur au plus facile (entre parenthèses, son poids pour le validateur)');
  for (const [nom, x] of parCle(l, 'groupe').sort(([, p], [, q]) => q.perdu - p.perdu)) console.log(ligne(`  ${nom} (${poids(nom).toFixed(1)})  ${x.n} fois`, x, undefined, 78));
}

function direDonjon(d: DonjonDef, r: Reglages, bossSeul: boolean): { etapes: { etape: string; bilan: Bilan }[]; traversee?: ReturnType<typeof traverserDonjon> } {
  const l = mesurerDonjon(d, r, bossSeul), etapes = l.map(e => ({ etape: e.nom, bilan: bilan(e.issues) })), seul = r.brigade === 1;
  console.log(`\n  ${d.nom}, niveau ${r.niveau ?? d.niveau}, ${seul ? 'un artisan seul' : `${r.brigade} artisans`}, ${r.combats} combats par salle`);
  for (const [i, e] of l.entries()) {
    console.log(ligne(`  ${e.nom}`, etapes[i]!.bilan, e.boss && seul ? CIBLE_BOSS : undefined));
    if (bossSeul && seul && !r.classe) direClasses(e.issues, '    ');
    for (const a of new Set(e.issues.flatMap(x => x.avertissements))) console.log(`      ${a}`);
  }
  if (bossSeul) return { etapes };
  const t = traverserDonjon(d, r), n = Object.entries(t.echecs).map(([nom, x]) => `${nom} ${x}`).join(', ');
  console.log(`    d'une traite : ${pct(t.reussite).trim()} de réussite, en mangeant ${nombre(t.mange).trim()} fois ses Victuailles${n ? ` ; échecs : ${n}` : ''}`);
  return { etapes, traversee: t };
}

function sortir(message: string): never { console.error(message); process.exit(2); }

if (lanceDirectement(import.meta)) {
  // « … | head » referme le tuyau avant la fin : ce n'est pas une panne.
  process.stdout.on('error', (e: NodeJS.ErrnoException) => { if (e.code === 'EPIPE') process.exit(0); });
  let o;
  try {
    o = parseArgs({ options: { zone: { type: 'string' }, carte: { type: 'string' }, groupe: { type: 'string' }, classe: { type: 'string' }, niveau: { type: 'string' }, brigade: { type: 'string' }, equipement: { type: 'string' }, combats: { type: 'string' }, graine: { type: 'string' }, force: { type: 'string' }, donjon: { type: 'boolean' }, duel: { type: 'boolean' }, boss: { type: 'boolean' }, json: { type: 'boolean' } } }).values;
  } catch (e) {
    const m = (e as Error).message, nom = /'([^' ]*)/.exec(m)?.[1] ?? '';
    sortir(`${/unknown/i.test(m) ? `Option inconnue « ${nom} ».` : /missing/i.test(m) ? `Il manque une valeur après ${nom}.` : /unexpected/i.test(m) ? `« ${nom} » : un réglage s'écrit « --zone ${nom} », « --niveau 12 »…` : m}\nLe mode d'emploi est en tête de outils/simuler.ts.`);
  }
  chargerDisque();
  const entier = (nom: string, t: string | undefined, min: number, max: number): number | undefined => { if (t === undefined) return undefined; const n = Number(t); return Number.isInteger(n) && n >= min && n <= max ? n : sortir(`--${nom} : un nombre de ${min} à ${max} est attendu.`); };
  if (o.classe && !CLASSES.includes(o.classe as ClasseId)) sortir(`Aucune classe « ${o.classe} ». Il y a : ${CLASSES.join(', ')}.`);
  if (o.equipement && !EQUIPEMENTS.includes(o.equipement as Equipement)) sortir(`--equipement : ${EQUIPEMENTS.join(', ')}.`);
  if (o.zone && !D.existe('zone', o.zone)) sortir(`La zone « ${o.zone} » n'est pas montée.${suggestion(o.zone, D.tout.zones.map(z => z.id))}`);
  if (o.carte && !o.zone) sortir('--carte va avec --zone.');
  if (o.carte && !cartesDe(D.zone(o.zone!), o.carte).length) sortir(`Pas de combat sur une carte « ${o.carte} ». Il y en a sur : ${cartesDe(D.zone(o.zone!)).map(c => c.id.replace(`${o.zone}.`, '')).join(', ')}.`);
  const m = /^([1-4])(?:-([1-4]))?$/.exec(o.brigade ?? '1') ?? sortir('--brigade : de 1 à 4, ou « 1-4 ».'), tailles = Array.from({ length: Number(m[2] ?? m[1]) - Number(m[1]) + 1 }, (_, i) => Number(m[1]) + i);
  const niveau = entier('niveau', o.niveau, 1, 200), detail = !!o.zone, combats = entier('combats', o.combats, 1, 2000) ?? (o.boss || o.donjon ? 16 : detail || o.groupe ? 64 : 24), sortie: unknown[] = [], debut = performance.now();
  const f = o.force === undefined ? null : o.force.split('/').map(Number), force = f && f.length <= 2 && f.every(x => x > 0) ? [f[0]!, f[1] ?? f[0]!] as [number, number] : f ? sortir('--force : un nombre (0.8), ou deux (0.7/0.9) pour les Victuailles et pour les coups.') : null;
  const vrai = console.log;
  if (o.json) console.log = () => {};
  if (o.duel) for (const n of niveau ? [niveau] : DUEL.niveaux) {
    console.log(`\nLe duel, niveau ${n}`);
    for (const classe of o.classe ? [o.classe as ClasseId] : CLASSES) {
      const l = mesurerDuel(classe, n, { combats: entier('combats', o.combats, 1, 2000) ?? 24, brigade: 1, equipement: (o.equipement ?? 'reference') as Equipement, graine: o.graine ?? 'essai' });
      if (l.length) { console.log(ligne(classe, bilan(l), CIBLE_DUEL)); sortie.push({ duel: classe, niveau: n, ...bilan(l) }); } else console.log(`  ${classe} : aucune quête ne mène à un duel`);
    }
  } else for (const brigade of tailles) {
    const r: Reglages = { combats, brigade, equipement: (o.equipement ?? 'reference') as Equipement, graine: o.graine ?? 'essai', ...(niveau ? { niveau } : {}), ...(o.classe ? { classe: o.classe as ClasseId } : {}), ...(o.carte ? { carte: o.carte } : {}), ...(force ? { force } : {}) };
    if (o.groupe) {
      const ids = o.groupe.split('+').flatMap(t => { const x = /^\s*(\S+?)(?:\s*[x×]\s*(\d+))?\s*$/.exec(t), id = x?.[1] ?? t.trim(); if (!D.existe('monstre', id)) sortir(`Aucun monstre « ${id} ».${suggestion(id, D.tout.monstres.map((y: MonstreDef) => y.id))}`); return Array.from({ length: Number(x?.[2] ?? 1) }, () => id); });
      const l = mesurerGroupe(ids, r);
      console.log(ligne(`${lireGroupe(ids)}, ${brigade > 1 ? `${brigade} artisans` : 'seul'} de niveau ${l[0]!.niveau}`, bilan(l), brigade === 1 && r.equipement !== 'aucun' ? cibleDe(l[0]!.niveau, r.equipement !== 'courant') : undefined, 50));
      sortie.push({ groupe: lireGroupe(ids), brigade, ...bilan(l) });
      continue;
    }
    if (!detail && tailles.length > 1) console.log(`\n${brigade > 1 ? `${brigade} artisans` : 'Un artisan seul'}`);
    for (const z of o.zone ? [D.zone(o.zone)] : D.tout.zones) {
      const suite: Record<string, unknown> = { zone: z.id, brigade };
      if (!o.boss && !o.donjon && z.niveaux) { const l = mesurerZone(z, r); if (l.length) { direZone(z, l, r, detail); Object.assign(suite, { ...bilan(l), parClasse: Object.fromEntries(parCle(l, 'classe')), parGroupe: Object.fromEntries(parCle(l, 'groupe')) }); } }
      if (detail || o.boss || o.donjon) for (const d of z.donjons.map(id => D.donjon(id))) suite[d.id] = direDonjon(d, { ...r, combats: o.combats ? combats : 16 }, !!o.boss);
      sortie.push(suite);
    }
  }
  console.log = vrai;
  if (o.json) console.log(JSON.stringify(sortie, null, 2)); else console.log(`\n${((performance.now() - debut) / 1000).toFixed(1).replace('.', ',')} s.`);
}
