// États, bonus, retraits et gains de CM.
import type { Brique, CaracBonus, EtatId } from '../types/contenu';
import { calculerDegats, infliger } from './degats';
import { CONST, ETATS_GENANTS, ETATS_SOUTIEN } from './constantes';
import { compterCouches, estActif, etatDe, sortDe, trouver } from './combattants';
import type { Acteur, Etat, EtatPose, Reference } from './interne';
import type { Evenement } from './types';

type DefEtat = { etat: EtatId; tours?: number; couches?: number; valeur?: number };

export function poserEtat(etat: Etat, source: string, cible: Acteur, d: DefEtat, ev: Evenement[], sortId: string | null): void {
  const nom = d.etat, def = CONST.ETATS[nom];
  if (!def || !cible.vivant || cible.genre === 'ustensile') return;
  const tours = d.tours ?? def.tours, couches = d.couches ?? (nom === 'affine' ? 0 : 1);
  if (nom === 'maree-haute' || nom === 'maree-basse') cible.etats = cible.etats.filter(e => e.etat !== 'maree-haute' && e.etat !== 'maree-basse');
  let e = etatDe(cible, nom), ajout = 0;
  if (e) {
    e.tours = tours <= 0 || e.tours <= 0 ? 0 : Math.max(e.tours, tours);
    if (def.max > 1 && nom !== 'affine') {
      const voulu = def.cumul === false ? Math.max(e.couches, Math.min(def.max, couches)) : Math.min(def.max, e.couches + couches);
      ajout = voulu - e.couches;
      e.couches = voulu;
    }
    e.source = source;
    if (nom === 'brule') e.valeur = Math.max(e.valeur || 0, d.valeur || def.degats || 0);
    else if (d.valeur !== undefined) e.valeur = d.valeur;
  } else {
    e = { etat: nom, tours, couches: Math.min(def.max, couches), source, sortId };
    if (nom === 'brule') e.valeur = d.valeur || def.degats!;
    else if (d.valeur !== undefined) e.valeur = d.valeur;
    cible.etats.push(e);
    ajout = e.couches;
  }
  if (nom === 'nappe') {
    // La couche est le bouclier que ce sort vient de poser
    const b = cible.boucliers.findLast(x => x.sortId === sortId && x.source === source);
    if (b) b.glace = true;
    compterCouches(cible);
  }
  ev.push({ type: 'etat', action: 'pose', source, cible: cible.id, etat: nom, tours: e.tours, couches: e.couches });
  if (!estActif(etat, cible)) return;
  // Posé pendant le tour du porteur, il agit tout de suite (le Ramolli dans le plafond des retraits).
  if (nom === 'ramolli' && ajout > 0) {
    const n = Math.min(ajout, CONST.RETRAIT_MAX.pas - cible.interne.retraits.pas);
    if (n > 0) {
      cible.interne.retraits.pas += n;
      cible.pas = Math.max(0, cible.pas - n);
      ev.push({ type: 'retrait', cible: cible.id, quoi: 'pas', n, demande: ajout, etat: 'ramolli' });
    }
  }
  if (nom === 'etourdi') { cible.cm = 0; cible.pas = 0; }
}
const etatFini = (c: Acteur, e: EtatPose): Evenement =>
  ({ type: 'etat', action: 'fini', cible: c.id, etat: e.etat, tours: 0, couches: e.couches, source: e.source });
/** Enlève les états que `garder` refuse, avec leurs événements. */
export function filtrerEtats(c: Acteur, garder: (e: EtatPose) => boolean, ev: Evenement[]): void {
  if (!c.etats.length) return;
  c.etats = c.etats.filter(e => { if (garder(e)) return true; ev.push(etatFini(c, e)); return false; });
}

/** Retrait plafonné à 2 CM et 2 Pas entre deux tours de la cible ; renvoie ce qui a vraiment été retiré. */
export function appliquerRetrait(etat: Etat, cible: Acteur, quoi: 'cm' | 'pas', n: number, ev: Evenement[]): number {
  if (!cible.vivant || cible.genre === 'ustensile') return 0;
  const i = cible.interne, possible = Math.max(0, Math.min(n, CONST.RETRAIT_MAX[quoi] - i.retraits[quoi]));
  i.retraits[quoi] += possible;
  if (estActif(etat, cible)) cible[quoi] = Math.max(0, cible[quoi] - possible);
  else i.attente[quoi] += possible;
  ev.push({ type: 'retrait', cible: cible.id, quoi, n: possible, demande: n, ...(possible < n ? { plafond: true } : {}) });
  return possible;
}
export function donnerBonus(etat: Etat, source: string, cible: Acteur, carac: CaracBonus, valeur: number, tours: number, ev: Evenement[]): void {
  if (!cible.vivant || cible.genre === 'ustensile') return;
  cible.bonus.push({ carac, valeur, tours, source });
  if ((carac === 'pas' || carac === 'cm') && estActif(etat, cible)) cible[carac] = Math.max(0, cible[carac] + valeur);
  ev.push({ type: 'bonus', action: 'pose', cible: cible.id, carac, valeur, tours });
}
export function gainCM(etat: Etat, k: Acteur, n: number, ev: Evenement[], cause: string | null = null): void {
  if (!k.vivant || k.genre === 'ustensile') return;
  if (estActif(etat, k)) k.cm += n; else k.interne.cmEnPlus += n;
  ev.push({ type: 'gain-cm', cible: k.id, n, cause });
}

/** Brique `dissipe` : enlève à un ennemi ce qui l'aide, à un allié ce qui le gêne. */
export function dissiper(source: Acteur, cible: Acteur, quoi: string | undefined, sortie: Evenement[]): void {
  if (!cible.vivant || cible.genre === 'ustensile') return;
  const ev: Evenement[] = [];
  const ennemi = cible.camp !== source.camp, tout = !quoi || quoi === 'tout';
  if (tout || quoi === 'etats') {
    const vises = ennemi ? ETATS_SOUTIEN : ETATS_GENANTS;
    // La Marée d'un Merlanceur fait partie de lui : elle ne se dissipe pas.
    filtrerEtats(cible, e => e.etat === 'maree-haute' || e.etat === 'maree-basse' || !vises.includes(e.etat), ev);
  }
  if (tout || quoi === 'bonus') {
    cible.bonus = cible.bonus.filter(b => {
      if (ennemi ? b.valeur <= 0 : b.valeur >= 0) return true;
      ev.push({ type: 'bonus', action: 'fini', cible: cible.id, carac: b.carac, valeur: b.valeur, tours: 0 });
      return false;
    });
  }
  if ((tout || quoi === 'boucliers') && ennemi && cible.boucliers.length) {
    cible.boucliers = [];
    ev.push({ type: 'bouclier', source: source.id, cible: cible.id, valeur: 0, total: 0, tours: 0 });
    filtrerEtats(cible, e => e.etat !== 'nappe', ev);
  }
  // Ce qu'un sort efface se dit ; ce qui finit tout seul reste discret
  for (const e of ev) sortie.push(e.type === 'etat' || e.type === 'bonus' ? { ...e, efface: true } : e);
}

// ---------------------------------------------------------------------------------------------------------------------
// Au fil des tours
// ---------------------------------------------------------------------------------------------------------------------

export function basculerMaree(c: Acteur, ev: Evenement[]): void {
  const e = etatDe(c, 'maree-haute') ?? etatDe(c, 'maree-basse');
  if (!e) return;
  e.etat = e.etat === 'maree-haute' ? 'maree-basse' : 'maree-haute';
  ev.push({ type: 'maree', id: c.id, etat: e.etat });
}
export function brulure(etat: Etat, c: Acteur, ev: Evenement[]): void {
  const e = etatDe(c, 'brule');
  if (!e) return;
  const src = trouver(etat, e.source) ?? c, sortId = e.sortId ?? null;
  const ref: Reference = sortDe(src, sortId) ?? { id: sortId ?? 'brule', element: 'F', effets: [] as Brique[] };
  const v = calculerDegats(src, c, (e.valeur || CONST.ETATS.brule.degats!) * e.couches, { element: 'F', sort: ref, dist: 0, baisse: false });
  infliger(etat, c, v, { source: src.id, sortId, element: 'F', etat: 'brule' }, ev);
}
/** Fin du tour du porteur : une durée de moins partout. `tours: 0` = tout le combat. */
export function decompter(c: Acteur, ev: Evenement[]): void {
  const i = c.interne;
  c.etats = c.etats.filter(e => {
    if (e.tours > 0 && --e.tours === 0) { ev.push(etatFini(c, e)); return false; }
    return true;
  });
  c.bonus = c.bonus.filter(b => {
    if (b.tours > 0 && --b.tours === 0) { ev.push({ type: 'bonus', action: 'fini', cible: c.id, carac: b.carac, valeur: b.valeur, tours: 0 }); return false; }
    return true;
  });
  c.boucliers = c.boucliers.filter(b => !(b.tours > 0 && --b.tours === 0));
  compterCouches(c);
  i.renforts = i.renforts.filter(r => !(r.tours > 0 && --r.tours === 0) && !(r.fois > 0 && r.restant <= 0));
  if (i.entameSpeciale && i.entameSpeciale.tours > 0 && --i.entameSpeciale.tours === 0) i.entameSpeciale = null;
  for (const k in c.relances) if (c.relances[k]! > 0) c.relances[k]!--;
}
