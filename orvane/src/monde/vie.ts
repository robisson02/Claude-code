// Ce qui vit sur les cartes : groupes de monstres (création, Arrivage, réapparition, cartes envahies), points de récolte, difficulté.
// Tout se garde dans compte.monde ; le hasard part de la carte, de la place et de l'instant, jamais de l'horloge réelle.
import type { CarteJouable, ModuleMonde } from '../types/api';
import type { Alea, Case, Plage } from '../types/commun';
import type { BossDef, CarteDef, Courbes, DonjonDef, MonstreDef, ZoneDef } from '../types/contenu';
import type { Compte, EtatGroupe } from '../types/etat';
import { coutAffinite, deriverArtisan } from '../combat/artisan';
import { CONST } from '../combat/constantes';
import { adaptationBoss, courbe } from '../combat/monstres';
import { creerAlea } from '../noyau/alea';
import { D, contenuCourant } from '../donnees';
import { systeme } from '../systeme';
import { CHASSE, PRIME } from '../systeme/constantes';
import { niveauDePrime } from '../systeme/primes';
import { type Noeud, noeud } from './graphe';

export const VIE = {
  /** Monstres par groupe, pour une brigade de 1 à 4 : de quoi lui coûter un quart à un tiers de ses Victuailles (mesuré). Seul, on suit la fiche. */
  tailles: [[1, 3], [3, 5], [4, 6], [5, 6]] as const,
  monstresMax: 6,
  /** Groupes par carte, quand le contenu ne le dit pas. */
  nombre: { village: [0, 0], sauvage: [2, 4], 'entree-donjon': [1, 2], remarquable: [1, 3], salle: [0, 0], boss: [0, 0], interieur: [0, 0], ile: [0, 0] } as Record<CarteDef['role'], Plage>,
  /** Chance qu'un monstre rare prenne la place d'un groupe. */
  rare: 0.045, rareRemarquable: 0.1,
  /** Secondes de jeu avant qu'un groupe vaincu revienne ; un rare laisse sa place à un groupe ordinaire. */
  retour: [180, 300] as Plage,
  /** L'Arrivage : +10 % par minute de jeu, +100 % au plus. */
  arrivageParMinute: 10,
  /** Les sbires qui restent sur une carte envahie, une fois la zone libérée. */
  sbiresApres: 1 / 3,
  /** Cases autour de l'artisan que montre l'écran d'un téléphone. */
  enVue: 10,
  /** Le poids d'un groupe qu'un artisan seul peut affronter (le même que dans le validateur du contenu). */
  poidsSeul: 4.2,
  /** Part des Victuailles qu'un combat devrait coûter, au-delà de laquelle il devient équilibré, rude, puis mortel. */
  notes: { equilibre: 0.18, rude: 0.5, mortel: 0.85 }
};

const borne = (x: number, a: number, b: number): number => Math.max(a, Math.min(b, x));

const tailleBrigade = (compte: Compte): number => borne(systeme.brigade(compte).length, 1, 4);

// ---------------------------------------------------------------------------------------------------------------------
// Composer un groupe
// ---------------------------------------------------------------------------------------------------------------------

/** Combien de cartes on traverse depuis le village, par les bords d'abord, puis par les passages pour celles qu'aucun bord ne relie. */
function marche(z: ZoneDef): Map<string, number> {
  const village = z.cartes.find(c => c.role === 'village'), pas = new Map<string, number>(village ? [[village.id, 0]] : []);
  for (const passages of [false, true]) for (let k = 0; k < z.cartes.length; k++) for (const [id, d] of [...pas]) {
    if (d !== k) continue;
    const { voisines, passages: l } = noeud(id);
    for (const v of [...Object.values(voisines), ...(passages ? l.map(p => p.vers) : [])]) if (!pas.has(v) && z.cartes.some(c => c.id === v)) pas.set(v, k + 1);
  }
  return pas;
}
/** Où en est une carte dans sa zone, de 0 (au pied du village) à 1 (au pied du donjon). */
function avancee(n: Noeud): number {
  const { cartes } = n.zone, village = cartes.find(c => c.role === 'village'), donjon = cartes.find(c => c.role === 'entree-donjon');
  const loin = (a: CarteDef | undefined): number | null => (a?.pos && n.def.pos ? Math.abs(a.pos[0] - n.def.pos[0]) + Math.abs(a.pos[1] - n.def.pos[1]) : null);
  const v = loin(village), d = loin(donjon);
  if (v !== null) return d !== null ? (v + 0.5) / (v + d + 1) : Math.min(1, v / 4);
  // Sans place sur la grande carte : on compte les cartes à traverser
  const pas = marche(n.zone), ici = pas.get(n.def.id);
  return n.def === donjon ? 1 : ici === undefined ? 0.5 : Math.max(0, ici - 1) / Math.max(1, ...pas.values());
}
/** Le niveau visé par un groupe : n'importe où dans la plage de la carte si la fiche en donne une, sinon bas près du village et haut près du donjon. */
function niveauVise(n: Noeud, [min, max]: Plage, alea: Alea): number {
  if (n.def.groupes?.niveaux) return alea.entier(min, max);
  const milieu = min + (max - min) * borne(0.1 + 0.85 * avancee(n), 0, 1);
  return borne(Math.round(milieu + (alea.suivant() * 2 - 1) * Math.max(1, (max - min) * 0.18)), min, max);
}
const peutEtre = (m: MonstreDef, niveau: number, marge = 3): boolean => m.niveaux[0] - marge <= niveau && m.niveaux[1] + marge >= niveau;
const monstresConnus = (ids: readonly string[]): MonstreDef[] => ids.filter(id => D.existe('monstre', id)).map(id => D.monstre(id));

/** Les sbires d'enseigne : communs à toutes les zones, aucun lieu à eux. */
const sbires = (): MonstreDef[] => D.tout.monstres.filter(m => m.zone === null && !m.rare);

/** Qui frappe de loin blesse dès le premier tour : il pèse plus que ses dégâts. */
const portee = (m: MonstreDef): number => (m.comportement === 'tire' ? 1.4 : 1);
/** Ce que pèse un groupe : on abat les monstres un par un, ceux qui restent debout frappent. Deux monstres ordinaires pèsent 3. */
function poids(l: readonly { v: number; d: number }[]): number {
  let debout = 0, total = 0;
  for (const m of [...l].sort((a, b) => b.d / b.v - a.d / a.v)) { debout += m.v; total += debout * m.d; }
  return total;
}
const pese = (l: readonly MonstreDef[]): number => poids(l.map(m => ({ v: m.multiplicateurs.victuailles, d: m.multiplicateurs.degats * portee(m) })));

/** `attendue` : la bête qui doit en être. */
function composer(alea: Alea, z: ZoneDef, niveau: number, brigade: number, envahi: boolean, attendue?: MonstreDef): MonstreDef[] {
  const [petit, grand] = VIE.tailles[brigade - 1]!, communs = (attendue ? !attendue.zone : envahi) ? sbires().filter(m => peutEtre(m, niveau)) : [];
  // Une escouade d'enseigne : deux sortes de sbires, menées par une qui avance
  const devant = (attendue && !attendue.zone ? attendue : null) ?? alea.choix(communs.filter(m => m.comportement === 'colle' || m.comportement === 'tire' || m.comportement === 'embusque'));
  if (devant) {
    const derriere = alea.choix(communs) ?? devant, l = Array.from({ length: alea.entier(petit, grand) }, (_, k) => (k % 2 ? derriere : devant));
    while (brigade === 1 && l.length > 1 && pese(l) > VIE.poidsSeul) l.pop();
    return l;
  }
  const choix = z.groupes.filter(g => (g.brigadeMin ?? 1) <= brigade && (!attendue || g.composition.includes(attendue.id))).map(g => ({ membres: monstresConnus(g.composition), g })).filter(x => x.membres.length === x.g.composition.length && x.membres.length > 0);
  // Les compositions hors de niveau restent possibles, mais rares ; celles faites pour une brigade passent devant quand elle est là
  const tire = alea.pondere(choix.map(x => ({ valeur: x.membres, poids: x.g.poids * (x.membres.every(m => peutEtre(m, niveau)) ? 1 : 0.1) * ((x.g.brigadeMin ?? 1) > 1 ? 1.5 : 1) })));
  const base = (tire ?? (attendue ? [attendue] : monstresConnus(z.monstres).slice(0, 1))).slice(0, VIE.monstresMax);
  if (brigade === 1 || !base.length) return base;
  // La brigade est plus nombreuse que la composition : des renforts du même pays, sans soigneur de plus
  const renforts = [...base, ...monstresConnus(z.monstres).filter(m => peutEtre(m, niveau))].filter(m => m.role !== 'soigneur'), voulu = alea.entier(petit, grand);
  while (base.length < voulu && renforts.length) base.push(alea.choix(renforts)!);
  return base;
}

/** L'identifiant d'un groupe : sa place, l'instant de sa venue, la brigade pour laquelle il est composé, la bête qu'une quête y a fait venir. */
const cle = (uid: string): { place: string; instant: number; brigade: number; attendue: MonstreDef | undefined } => {
  const [place, t, b, v] = uid.split('.');
  return { place: place ?? '', instant: Number(t) || 0, brigade: Number(b) || 1, attendue: v ? monstresConnus([v])[0] : undefined };
};

/** Le hasard part de la place et de l'instant seulement : quand la brigade change de taille, le même groupe grandit ou rétrécit. */
function creerGroupe(n: Noeud, carte: CarteJouable, place: CarteJouable['groupes'][number], instant: number, brigade: number, o: { envahi: boolean; rare: boolean; depuis: number; attendue?: MonstreDef | undefined }): EtatGroupe | null {
  const t = Math.floor(instant), alea = creerAlea(`groupe/${carte.id}/${place.uid}.${t}`), z = n.zone, bornes = n.def.groupes?.niveaux ?? z.niveaux;
  if (!bornes) return null;
  const vise = niveauVise(n, bornes, alea);
  const tombe = alea.chance(n.def.role === 'remarquable' ? VIE.rareRemarquable : VIE.rare), tire = alea.choix(monstresConnus(z.rares)), lequel = o.attendue?.rare ? o.attendue : tire, rare = !!lequel && (o.attendue ? lequel === o.attendue : o.rare && tombe && !o.envahi);
  let fiches = composer(alea, z, vise, brigade, o.envahi, o.attendue?.rare ? undefined : o.attendue);
  // Le rare prend la place d'un monstre du groupe ; devant un artisan seul, il vient seul
  if (rare) fiches = [lequel, ...(brigade === 1 ? [] : fiches.slice(1))];
  if (!fiches.length) return null;
  const membres = fiches.map((m, k) => ({ monstre: m.id, niveau: borne(borne(borne(vise + (rare && k === 0 ? 1 : alea.entier(-1, 1)), bornes[0], bornes[1]), m.niveaux[0], m.niveaux[1]), 1, 200) }));
  // Le chef d'abord : le rare, sinon le plus haut niveau
  if (!rare) membres.sort((a, b) => b.niveau - a.niveau);
  return { uid: [place.uid, t, brigade, ...(o.attendue ? [o.attendue.id] : [])].join('.'), membres, case: [place.maison[0], place.maison[1]], depuis: Math.max(0, o.depuis), ...(rare ? { rare: true } : {}) };
}

// ---------------------------------------------------------------------------------------------------------------------
// Les groupes d'une carte
// ---------------------------------------------------------------------------------------------------------------------

/** Un rare par zone à la fois. */
function rareDansLaZone(compte: Compte, z: ZoneDef): boolean {
  return z.cartes.some(c => compte.monde.groupes[c.id]?.some(g => g.rare && g.revient === undefined));
}

/** Les groupes d'une carte, la malle si une chasse y finit, et les monstres mis à prix qui s'y cachent. */
export const groupesDe = (compte: Compte, carte: CarteJouable): EtatGroupe[] => [...duPays(compte, carte), ...malleDe(compte, carte), ...misAPrix(compte, carte)];

/** Au bout d'une chasse aux Tresses d'or : la malle, seule devant un artisan seul, sinon bien entourée. Recomposée à chaque appel, jamais gardée avec les autres. */
function malleDe(compte: Compte, carte: CarteJouable): EtatGroupe[] {
  const c = compte.monde.chasse, m = c?.malle;
  if (!c || m?.carte !== carte.id || !D.existe('monstre', CHASSE.malle)) return [];
  const brigade = tailleBrigade(compte), alea = creerAlea(`malle/${carte.id}/${Math.floor(m.depuis)}`), amis = brigade > 1 ? composer(alea, noeud(carte.id).zone, c.niveau, brigade, true).slice(1) : [];
  const membres = [D.monstre(CHASSE.malle), ...amis].map((x, k) => ({ monstre: x.id, niveau: borne(c.niveau + (k ? alea.entier(-1, 1) : 1), ...x.niveaux) }));
  return [{ uid: `${CHASSE.place}.${Math.floor(m.depuis)}.${brigade}`, membres, case: [m.case[0], m.case[1]], depuis: compte.monde.temps, rare: true }];
}

/** Les monstres rares des affiches du jour : seuls devant un artisan seul, sinon avec des gens de leur pays. Au niveau de ceux qui les cherchent, recomposés à chaque appel, jamais gardés. */
function misAPrix(compte: Compte, carte: CarteJouable): EtatGroupe[] {
  const l = compte.monde.primes?.avis.filter(a => a.carte === carte.id && !a.fait && D.existe('monstre', a.monstre)) ?? [];
  if (!l.length) return [];
  const { zone } = noeud(carte.id), brigade = tailleBrigade(compte), [bas, haut] = zone.niveaux ?? [1, 200];
  return l.map(a => {
    const alea = creerAlea(`prime/${a.carte}/${a.monstre}`), amis = brigade > 1 ? composer(alea, zone, Math.round((bas + haut) / 2), brigade, false).slice(1) : [], niveau = niveauDePrime(compte, a);
    const membres = [D.monstre(a.monstre), ...amis].map((m, k) => ({ monstre: m.id, niveau: borne(niveau + (k ? alea.entier(-1, 1) : 0), 1, 200) }));
    return { uid: `${PRIME.place}.${a.monstre}.${brigade}`, membres, case: [a.case[0], a.case[1]], depuis: compte.monde.temps, rare: true };
  });
}

function duPays(compte: Compte, carte: CarteJouable): EtatGroupe[] {
  const n = noeud(carte.id), { def, zone } = n, { monde } = compte, temps = monde.temps;
  if (def.role === 'salle' || def.role === 'boss') return groupeDeSalle(compte, carte);
  const [min, max] = def.groupes?.nombre ?? VIE.nombre[def.role], places = carte.groupes;
  if (max <= 0 || !places.length || !zone.niveaux) return [];
  const brigade = tailleBrigade(compte), envahie = !!def.groupes?.envahie, liberee = !!monde.zonesLiberees[zone.id];
  const envahi = (instant: number): boolean => envahie && (!liberee || creerAlea(`envahie/${carte.id}/${Math.floor(instant)}`).chance(VIE.sbiresApres));
  let gardes = monde.groupes[carte.id];
  if (!gardes) {
    const alea = creerAlea(`nombre/${carte.id}`), nb = Math.min(places.length, alea.entier(min, max));
    gardes = [];
    for (const place of alea.melange(places).slice(0, nb)) {
      const g = creerGroupe(n, carte, place, temps, brigade, { envahi: envahi(temps), rare: !rareDansLaZone(compte, zone) && !gardes.some(x => x.rare), depuis: temps - alea.entier(0, 150) });
      if (g) gardes.push(g);
    }
    monde.groupes[carte.id] = gardes;
  }
  const [bas, haut] = def.groupes?.niveaux ?? zone.niveaux;
  const connu = (m: EtatGroupe['membres'][number]): boolean => D.existe('monstre', m.monstre) && m.niveau === borne(borne(m.niveau, bas, haut), ...D.monstre(m.monstre).niveaux);
  // Ceux qu'une quête avait fait venir en plus ne reviennent pas
  for (let k = gardes.length - 1; k >= 0 && gardes.length > Math.max(max, 1); k--) if ((gardes[k]!.revient ?? Infinity) <= temps) gardes.splice(k, 1);
  gardes.forEach((g, k) => {
    const c = cle(g.uid), revenu = g.revient !== undefined && g.revient <= temps;
    if (g.revient !== undefined && !revenu) return;
    // Un groupe fait pour une autre brigade, ou avant un changement du contenu (monstres, niveaux, carte), se recompose ; son Arrivage reste.
    const chez = places.find(p => p.uid === c.place), pres = !!chez && Math.abs(g.case[0] - chez.maison[0]) + Math.abs(g.case[1] - chez.maison[1]) <= 2 * chez.rayon + 2;
    const juste = pres && carte.terrain[g.case[1]]?.[g.case[0]] === 'sol' && g.membres.length > 0 && g.membres.every(connu);
    if (!revenu && juste && c.brigade === brigade) return;
    const prises = new Set(gardes!.filter(x => x !== g && x.revient === undefined).map(x => cle(x.uid).place)), instant = revenu ? g.revient! : c.instant;
    const libres = places.filter(p => !prises.has(p.uid));
    const ou = (revenu ? creerAlea(`place/${carte.id}/${g.uid}`).choix(libres) : libres.find(p => p.uid === c.place)) ?? libres[0];
    const neuf = ou && creerGroupe(n, carte, ou, instant, brigade, { envahi: envahi(instant), rare: revenu ? !g.rare && !rareDansLaZone(compte, zone) : !!g.rare, depuis: revenu ? instant : g.depuis, attendue: revenu ? undefined : c.attendue });
    if (neuf) gardes![k] = neuf;
  });
  convier(compte, n, carte, gardes, brigade);
  return gardes.filter(g => g.revient === undefined);
}

/**
 * Une quête attend une bête de cette carte et elle n'y est pas : un groupe ordinaire lui laisse sa place, le plus loin de l'artisan. S'il n'y en a
 * plus, le prochain à revenir l'amène tout de suite. Sans cela, une bête qui ne vit que sur une carte se ferait attendre de longues minutes.
 */
function convier(compte: Compte, n: Noeud, carte: CarteJouable, gardes: EtatGroupe[], brigade: number): void {
  const { temps } = compte.monde, ici = systeme.artisanActif(compte)?.position, moi = ici?.carte === carte.id ? ici.case : carte.depart, retenus = new Set<EtatGroupe>();
  const loin = (c: Case): number => Math.abs(c[0] - moi[0]) + Math.abs(c[1] - moi[1]);
  for (const voulus of systeme.proies(compte, carte.id)) {
    const present = gardes.find(g => g.revient === undefined && g.membres.some(m => voulus.includes(m.monstre)));
    if (present) { retenus.add(present); continue; }
    const la = gardes.filter(g => g.revient === undefined && !g.rare && !retenus.has(g)).sort((a, b) => loin(b.case) - loin(a.case))[0];
    // On ne change pas une bête sous les yeux du joueur s'il y a moyen de faire autrement
    const attente = gardes.filter(x => x.revient !== undefined).sort((a, b) => a.revient! - b.revient!)[0], g = la && (loin(la.case) > VIE.enVue || !attente) ? la : attente, fiches = monstresConnus(voulus), communs = fiches.filter(m => !m.rare);
    const prises = new Set(gardes.filter(x => x !== g && x.revient === undefined).map(x => cle(x.uid).place)), deLa = g === la && la ? cle(la.uid) : null;
    const place = deLa ? carte.groupes.find(p => p.uid === deLa.place) : carte.groupes.filter(p => !prises.has(p.uid)).sort((a, b) => loin(b.maison) - loin(a.maison))[0];
    const attendue = creerAlea(`convier/${carte.id}/${g?.uid ?? temps}`).choix(communs.length ? communs : fiches);
    const neuf = place && attendue && creerGroupe(n, carte, place, deLa?.instant ?? temps, brigade, { envahi: !attendue.zone, rare: false, depuis: deLa ? la!.depuis : temps, attendue });
    if (!neuf) continue;
    // Rien que des rares, ou des bêtes attendues elles aussi : un groupe de plus, le temps de la quête
    if (g) gardes[gardes.indexOf(g)] = neuf; else gardes.push(neuf);
    retenus.add(neuf);
  }
}

export function vaincre(compte: Compte, carteId: string, uid: string): void {
  const qui = cle(uid), g = compte.monde.groupes[carteId]?.find(x => { const c = cle(x.uid); return c.place === qui.place && c.instant === qui.instant; });
  if (!g || g.revient !== undefined) return;
  g.revient = compte.monde.temps + creerAlea(`retour/${carteId}/${g.uid}`).entier(...VIE.retour);
}

export const arrivageDe = (g: EtatGroupe, temps: number): number => borne(Math.floor((temps - g.depuis) / 60) * VIE.arrivageParMinute, 0, 100);

/** La salle d'un donjon : son rang (celui du boss vient après la dernière). */
function salleDe(carteId: string): { d: DonjonDef; rang: number } | null {
  for (const d of contenuCourant().donjons.values()) {
    if (d.sallesBoss.id === carteId) return { d, rang: d.salles.length };
    const rang = d.salles.findIndex(s => s.carte.id === carteId);
    if (rang >= 0) return { d, rang };
  }
  return null;
}
/** Les monstres qui attendent dans une salle, tant qu'on ne l'a pas passée. Recomposés à chaque appel, jamais gardés. */
function groupeDeSalle(compte: Compte, carte: CarteJouable): EtatGroupe[] {
  const s = salleDe(carte.id), en = compte.monde.donjonEnCours, place = carte.groupes[0];
  if (!s || !place || (en?.donjon === s.d.id && en.salle > s.rang)) return [];
  const taille = tailleBrigade(compte), membres: EtatGroupe['membres'] = [];
  const ajouter = (id: string, niveau: number, nb = 1): void => { if (!D.existe('monstre', id)) return; const m = D.monstre(id); for (let k = 0; k < nb; k++) membres.push({ monstre: id, niveau: borne(niveau, m.niveaux[0], m.niveaux[1]) }); };
  if (s.rang < s.d.salles.length) {
    const listes = s.d.salles[s.rang]!.groupes.map((l, k) => ({ l, ecart: Math.abs(k + 1 - taille) })).filter(x => x.l.some(id => D.existe('monstre', id))).sort((a, b) => a.ecart - b.ecart);
    for (const id of listes[0]?.l ?? []) ajouter(id, s.d.niveau);
  } else if (D.existe('boss', s.d.boss)) {
    const b = D.boss(s.d.boss);
    membres.push({ monstre: b.id, niveau: b.niveaux[1] });
    for (const g of b.gardes) ajouter(g.monstre, b.niveaux[1], g.n[taille - 1] ?? 0);
  }
  return membres.length ? [{ uid: `salle.${s.d.id}.${s.rang}`, membres, case: [place.maison[0], place.maison[1]], depuis: compte.monde.temps }] : [];
}

// ---------------------------------------------------------------------------------------------------------------------
// Difficulté estimée
// ---------------------------------------------------------------------------------------------------------------------

const fiche = (id: string): MonstreDef | BossDef | null => (D.existe('monstre', id) ? D.monstre(id) : D.existe('boss', id) ? D.boss(id) : null);

interface Force { frappe: number; victuailles: number; cm: number }
const meilleure = (affinites: Record<string, number>): number => Math.max(0, ...Object.values(affinites));
const references = new Map<number, Force>();
let courbesDe: Courbes | null = null;

/** L'artisan ordinaire de ce niveau : deux tiers des points dans une affinité, le reste en Victuailles, l'équipement de la courbe. */
function reference(niveau: number): Force {
  if (courbesDe !== D.courbes) { references.clear(); courbesDe = D.courbes; }
  let r = references.get(niveau);
  if (r) return r;
  const eq = D.courbes.EQUIPEMENT?.[niveau], points = CONST.CAPITAL_PAR_NIVEAU * (niveau - 1);
  let n = 0;
  while (coutAffinite(n + 1) <= points * 2 / 3) n++;
  const s = deriverArtisan({ niveau, affinites: { T: n }, capital: { victuailles: points - coutAffinite(n) }, equipement: { affinites: { T: eq?.affinite ?? 0 }, victuailles: eq?.victuailles ?? 0, levure: eq?.levure ?? 0, cm: eq?.cm ?? 0 } });
  references.set(niveau, (r = { frappe: 100 + meilleure(s.affinites) + s.carac.levure, victuailles: s.victuailles, cm: s.cm }));
  return r;
}

/**
 * Le score est la part de ses Victuailles que la brigade devrait laisser dans le combat (0,3 = 30 % ; au-delà de 1, elle tombe).
 * Réglé sur des combats joués par l'ordinateur, de 1 à 4 artisans, du niveau 8 au niveau 150 : 0,12 fois le poids du groupe,
 * divisé par ce que la brigade frappe et par ce qu'elle encaisse.
 */
export function difficulteDe(compte: Compte, groupe: EtatGroupe): ReturnType<ModuleMonde['difficulte']> {
  const tous = systeme.brigade(compte);
  let frappe = 0, tient = 0;
  for (const a of tous) {
    const n = borne(Math.round(a.niveau) || 1, 1, CONST.RANGS.niveauMax), c = systeme.caracteristiques(a), r = reference(n);
    frappe += courbe('H', n) * (100 + meilleure(c.affinites) + c.carac.levure) / r.frappe * c.cm / r.cm;
    tient += courbe('D', n) * c.victuaillesMax / r.victuailles;
  }
  if (!frappe || !tient) return { note: 'mortel', score: 9.99 };
  const groupePese = poids(groupe.membres.map(m => {
    // Le mordant du pays ne fait que ramener ses bêtes à ce qu'elles pèsent d'ordinaire : il ne compte pas deux fois.
    const f = fiche(m.monstre), mordant = (f?.zone && contenuCourant().zones.get(f.zone)?.mordant) || 1, fort = f?.role === 'boss' ? adaptationBoss(tous.length) : { victuailles: 1, degats: 1 };
    return { v: fort.victuailles * (f?.multiplicateurs.victuailles ?? 1) * courbe('H', m.niveau), d: fort.degats * (f?.multiplicateurs.degats ?? 1) / mordant * courbe('D', m.niveau) * (f ? portee(f) : 1) };
  }));
  const score = Math.min(9.99, Math.round(12 * groupePese / (frappe * tient)) / 100), { equilibre, rude, mortel } = VIE.notes;
  return { note: score < equilibre ? 'facile' : score < rude ? 'equilibre' : score < mortel ? 'rude' : 'mortel', score };
}

// ---------------------------------------------------------------------------------------------------------------------
// Récoltes
// ---------------------------------------------------------------------------------------------------------------------

export function pointsDe(compte: Compte, carte: CarteJouable): ReturnType<ModuleMonde['pointsDeRecolte']> {
  const vides = compte.monde.recoltes[carte.id], connues = contenuCourant().recoltes;
  return carte.recoltes.filter(r => connues.has(r.ressource)).map(r => ({ uid: r.uid, ressource: D.recolte(r.ressource), case: r.case, pleine: !((vides?.[`${r.case[0]},${r.case[1]}`] ?? 0) > compte.monde.temps) }));
}
