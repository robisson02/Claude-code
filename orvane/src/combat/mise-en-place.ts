// Création du combat et Mise en place, jusqu'au premier tour.
import type { Case } from '../types/commun';
import { acteurDArtisan } from './artisan';
import { copie, copieCase, distance, entier, estCase, graine32, hasard, meme, melanger, refus, reussite } from './base';
import { bossDebutManche, bossPreparer, NOTES_DE_DEPART } from './boss/crochets';
import { mecanique } from './boss/index';
import { caracEff, orienter, trouver } from './combattants';
import { regler } from './commandes';
import { COMMANDES, CONST } from './constantes';
import { casesSol, occupantReel, plusProche, preparerCarte, terrain } from './grille';
import { meilleurDepart } from './ia/index';
import type { Acteur, Etat } from './interne';
import { E } from './interne';
import { MODIFICATEURS, modifierActeur } from './modificateurs';
import { acteurDeMonstre } from './monstres';
import { demarrerTourSuivant } from './tour';
import type { ArtisanCombat, EtatCombat, Evenement, OptionsCombat, ResultatAction } from './types';

export const VERSION = 2;

function idLibre(etat: Etat, base: string): string {
  let id = base;
  for (let k = 2; trouver(etat, id); k++) id = base + '-' + k;
  return id;
}
const caseImposee = (etat: Etat, cs: unknown): Case | null => (estCase(cs) && terrain(etat, cs) === 'sol' && !occupantReel(etat, cs) ? copieCase(cs) : null);

/** Cases de départ d'un camp encore libres ; s'il en manque, les cases de sol les plus proches. */
function casesDeDepart(etat: Etat, depart: Case[], n: number): Case[] {
  const libre = (c: Case) => terrain(etat, c) === 'sol' && !occupantReel(etat, c), out = depart.filter(libre).map(copieCase);
  if (out.length >= n) return out;
  const autres = casesSol(etat).filter(c => libre(c) && !out.some(k => meme(k, c)) && !etat.carte.departs[etat.depart]!.artisans.some(k => meme(k, c)));
  const loin = (c: Case) => depart.reduce((m, k) => Math.min(m, distance(c, k)), depart.length ? Infinity : 0);
  return out.concat(autres.map(c => ({ c, d: loin(c) })).sort((a, b) => a.d - b.d).map(x => x.c));
}

export function creerCombat(def: OptionsCombat): EtatCombat {
  const options = copie({ minuteur: true, commande: 'auto', donjon: false, arrivage: 0, ...(def.options ?? {}) }) as OptionsCombat['options'];
  const etat: Etat = {
    version: VERSION, phase: 'miseEnPlace', manche: 0, tourNumero: 0, frise: [], indexActif: -1, carte: preparerCarte(def.carte), depart: 0,
    minuteur: { actif: true, duree: CONST.MINUTEUR_S }, options, combattants: [], sol: [], commande: null, boss: null, resultat: null, chutes: [],
    avertissements: [], alea: graine32(def.graine), interne: { compteur: 0, apercu: null }
  };
  const nbJeux = etat.carte.departs.length;
  etat.depart = typeof options.depart === 'number' && Number.isFinite(options.depart) ? ((Math.round(options.depart) % nbJeux) + nbJeux) % nbJeux
    : options.donjon ? 0 : entier(etat, 0, nbJeux - 1);
  for (const id of options.modificateurs ?? []) if (!MODIFICATEURS[id]) etat.avertissements.push('Règle spéciale inconnue : « ' + id + ' »');

  const trop = (liste: unknown[], max: number, quoi: string) => { if (liste.length > max) etat.avertissements.push('Au plus ' + max + ' ' + quoi + ' : les autres restent dehors'); };
  trop(def.artisans, CONST.ARTISANS_MAX, 'artisans');
  trop(def.monstres, CONST.MONSTRES_MAX, 'monstres');
  for (const a of def.artisans.slice(0, CONST.ARTISANS_MAX)) ajouterArtisan(etat, a);
  for (const m of def.monstres.slice(0, CONST.MONSTRES_MAX)) {
    const c = acteurDeMonstre(m, idLibre(etat, m.uid || m.def.id), options);
    modifierActeur(options.modificateurs, c);
    c.case = caseImposee(etat, m.case);
    etat.combattants.push(c);
  }

  // Le jeu place les monstres, le boss d'abord.
  const monstres = etat.combattants.filter(c => c.genre === 'monstre'), aPlacer = monstres.filter(c => !c.case).sort((a, b) => (b.boss ? 1 : 0) - (a.boss ? 1 : 0));
  const cases = melanger(etat, etat.carte.departs[etat.depart]!.monstres.filter(c => terrain(etat, c) === 'sol')), libres = casesDeDepart(etat, cases, aPlacer.length);
  if (libres.length < aPlacer.length) throw new Error('Carte trop petite pour ' + monstres.length + ' monstres');
  aPlacer.forEach((m, i) => { m.case = libres[i]!; });

  // La Commande : deux tirées au hasard (quatre dans un donjon), ou imposée.
  if (options.commande && options.commande !== 'aucune') {
    const imposee = COMMANDES[options.commande] ? options.commande : null;
    const ids = Object.keys(COMMANDES).filter(k => monstres.length >= (COMMANDES[k]!.minMonstres ?? 0));
    etat.commande = {
      proposees: imposee ? [imposee] : melanger(etat, ids).slice(0, options.donjon ? 4 : 2), choisie: imposee, respectee: true, raison: null, bonus: {}, choix: {},
      ordre: [], prochain: 0, refusee: false
    };
  }
  regler(etat);
  installerBoss(etat, def.boss);
  return etat as unknown as EtatCombat;
}

/** `voulue` : le module demandé ; sinon celui de la fiche du boss présent. Un module inconnu laisse un boss ordinaire. */
function installerBoss(etat: Etat, voulue: string | undefined): void {
  const b = etat.combattants.find(c => c.boss);
  if (!b) { if (voulue) etat.avertissements.push('Pas de boss dans ce combat pour la mécanique « ' + voulue + ' »'); return; }
  const id = voulue ?? b.interne.mecanique;
  if (!id) return;
  etat.boss = { mecanique: id, boss: b.id, phase: 1, jauges: [], annonces: [], consigne: '', memoire: { ...NOTES_DE_DEPART() } };
  if (mecanique(id)) bossPreparer(etat);
  else etat.avertissements.push('Mécanique de boss inconnue : « ' + id + ' » (le boss se bat comme un monstre ordinaire)');
}

function ajouterArtisan(etat: Etat, a: ArtisanCombat): Acteur {
  const c = acteurDArtisan(etat, a, idLibre(etat, a.id || a.classe || 'artisan'));
  modifierActeur(etat.options.modificateurs, c);
  const cs = caseImposee(etat, a.case);
  c.case = cs;
  etat.combattants.push(c);
  return c;
}
const departsArtisans = (etat: Etat): Case[] => etat.carte.departs[etat.depart]!.artisans.filter(c => terrain(etat, c) === 'sol');

/** Un allié rejoint pendant la Mise en place. */
export function rejoindre(etat: Etat, a: ArtisanCombat): ResultatAction {
  if (etat.phase !== 'miseEnPlace') return refus('On ne rejoint que pendant la Mise en place');
  if (etat.combattants.filter(c => c.genre === 'artisan').length >= CONST.ARTISANS_MAX) return refus('Le service est complet (' + CONST.ARTISANS_MAX + ' artisans au plus)');
  const c = ajouterArtisan(etat, a);
  if (c.case && !departsArtisans(etat).some(x => meme(x, c.case))) c.case = null;
  if (etat.commande) etat.commande.choix[c.id] ??= 'savoirFaire';
  regler(etat);
  return reussite([{ type: 'rejoint', id: c.id }]);
}
export function placer(etat: Etat, id: string, cs: Case): ResultatAction {
  if (etat.phase !== 'miseEnPlace') return refus('La Mise en place est finie');
  const c = trouver(etat, id);
  if (!c) return refus('Combattant inconnu');
  if (c.genre !== 'artisan') return refus('Seuls les artisans choisissent leur case');
  if (!estCase(cs)) return refus('Case invalide');
  if (!departsArtisans(etat).some(k => meme(k, cs))) return refus('Il faut choisir une case de départ dorée');
  const o = occupantReel(etat, cs), ev: Evenement[] = [];
  if (o === c) return reussite([]);
  if (o && o.genre !== 'artisan') return refus('Case déjà prise');
  // La case d'un allié : on échange, ou il redevient à placer.
  if (o) { o.case = c.case ? copieCase(c.case) : null; ev.push({ type: 'placement', id: o.id, case: o.case ?? (null as unknown as Case) }); }
  c.case = copieCase(cs);
  ev.push({ type: 'placement', id: c.id, case: copieCase(cs) });
  return reussite(ev);
}
/** « Envoyez ! » : le combat commence quand tous les artisans joués à la main l'ont touché. */
export function pret(etat: Etat, id: string): ResultatAction {
  if (etat.phase !== 'miseEnPlace') return refus('La Mise en place est finie');
  const c = trouver(etat, id);
  if (!c || c.genre !== 'artisan') return refus('Seul un artisan envoie le service');
  const avant = c.interne.pret;
  c.interne.pret = true;
  const ev: Evenement[] = [{ type: 'pret', id }];
  if (etat.combattants.every(k => k.genre !== 'artisan' || k.controle === 'ia' || k.interne.pret)) {
    const r = commencer(etat);
    if (!r.ok) { c.interne.pret = avant; return r; }
    ev.push(...r.evenements);
  }
  return reussite(ev);
}

/** L'ordre de jeu : Ouverture moyenne de chaque camp, puis alternance ; les Commis suivent leur maître. */
function calculerFrise(etat: Etat): string[] {
  const camp = (nom: Acteur['camp']) => etat.combattants.filter(c => c.camp === nom && c.vivant && c.interne.joue && c.genre !== 'commis');
  const moyenne = (l: Acteur[]) => (l.length ? l.reduce((s, c) => s + caracEff(c, 'ouverture'), 0) / l.length : -Infinity);
  const trier = (l: Acteur[]) => l.map((c, i) => ({ c, i })).sort((a, b) => caracEff(b.c, 'ouverture') - caracEff(a.c, 'ouverture') || a.i - b.i).map(x => x.c.id);
  const A = camp('artisans'), M = camp('monstres'), mA = moyenne(A), mM = moyenne(M), artisansDabord = mA === mM ? hasard(etat) < 0.5 : mA > mM;
  const X = trier(artisansDabord ? A : M), Y = trier(artisansDabord ? M : A), out: string[] = [];
  for (let i = 0; i < Math.max(X.length, Y.length); i++) { if (i < X.length) out.push(X[i]!); if (i < Y.length) out.push(Y[i]!); }
  for (const c of etat.combattants) if (c.genre === 'commis' && c.vivant) { const j = out.indexOf(c.maitre!); out.splice(j < 0 ? out.length : j + 1, 0, c.id); }
  return out;
}

export function commencer(etat: Etat): ResultatAction {
  if (etat.phase !== 'miseEnPlace') return refus('Le combat a déjà commencé');
  const artisans = etat.combattants.filter(c => c.genre === 'artisan');
  if (!artisans.length) return refus('Aucun artisan');
  if (!etat.combattants.some(c => c.genre === 'monstre')) return refus('Aucun monstre');
  const aPlacer = artisans.filter(c => !c.case);
  if (aPlacer.length > departsArtisans(etat).filter(c => !occupantReel(etat, c)).length) return refus('Plus de case de départ libre');
  const ev: Evenement[] = [];
  // Ceux de l'ordinateur choisissent leur case ; les autres prennent la première libre.
  for (const c of aPlacer) {
    c.case = (c.controle === 'ia' ? meilleurDepart(etat, c) : null) ?? copieCase(departsArtisans(etat).find(k => !occupantReel(etat, k))!);
    ev.push({ type: 'placement', id: c.id, case: copieCase(c.case) });
  }
  for (const c of etat.combattants) { const e = c.vivant ? plusProche(etat, c.camp, c.case, Infinity) : null; if (e) orienter(c, e.case!); }
  regler(etat);
  etat.frise = calculerFrise(etat);
  etat.phase = 'combat';
  const k = etat.commande;
  if (k) {
    // Sans choix ni refus, la première Commande proposée est prise.
    if (!k.choisie && !k.refusee && k.proposees.length) k.choisie = k.proposees[0]!;
    if (k.choisie === 'a-la-chaine') k.ordre = melanger(etat, etat.combattants.filter(c => c.genre === 'monstre' && !c.interne.renfortBoss).map(c => c.id));
    for (const a of artisans) k.choix[a.id] ??= 'savoirFaire';
  }
  ev.push({ type: 'debut', frise: etat.frise.slice(), depart: etat.depart, commande: k?.choisie ?? null, minuteur: { ...etat.minuteur } });
  etat.manche = 1;
  ev.push({ type: 'manche', n: 1 });
  etat.indexActif = -1;
  bossDebutManche(etat, ev);
  demarrerTourSuivant(etat, ev);
  return reussite(ev);
}
/** Cases de départ dorées du combat, et celles des monstres. */
export const casesDepart = (etat: EtatCombat): { artisans: Case[]; monstres: Case[] } => {
  const d = E(etat).carte.departs[etat.depart]!;
  return { artisans: d.artisans.map(copieCase), monstres: d.monstres.map(copieCase) };
};
