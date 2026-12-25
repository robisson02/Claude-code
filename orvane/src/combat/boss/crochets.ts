// Le moteur appelle ici la mécanique du boss, aux moments prévus par MecaniqueBoss (types.ts). Règles communes à tous les crochets :
// le boss est debout, on n'est pas dans un aperçu, et une erreur du module devient un avertissement (le combat continue).
import type { Case, ElementSort } from '../../types/commun';
import { bas, borne, copieCase, refus, reussite, typo } from '../base';
import { trouver, verifActif } from '../combattants';
import { casesZone } from '../grille';
import type { Acteur, Coup, Etat, Sort } from '../interne';
import { apresAction } from '../tour';
import type { Attendu, Attrait, Combattant, ContexteBoss, Evenement, InfosDegats, MecaniqueBoss, ResultatAction } from '../types';
import { lier } from './contexte';
import { mecanique } from './index';

/** Une mécanique qui se déclenche elle-même en boucle s'arrête là. */
const PROFONDEUR_MAX = 12;
let profondeur = 0;

export function avertir(etat: Etat, texte: string): void {
  if (!etat.avertissements.includes(texte)) etat.avertissements.push(texte);
}
const enPublic = (c: Acteur): Combattant => c as unknown as Combattant;

function moduleDe(etat: Etat, tombe?: Acteur): MecaniqueBoss | null {
  if (!etat.boss) return null;
  const m = mecanique(etat.boss.mecanique), b = m ? trouver(etat, etat.boss.boss) : null;
  return m && b && (b.vivant || b === tombe) ? m : null;
}
function appeler<T>(etat: Etat, ev: Evenement[], f: (m: MecaniqueBoss, ctx: ContexteBoss) => T, o: { muet?: boolean; tombe?: Acteur } = {}): T | undefined {
  const m = moduleDe(etat, o.tombe);
  if (!m || profondeur >= PROFONDEUR_MAX || (etat.interne.apercu && !o.muet)) return undefined;
  const l = lier(etat), avant = l.ev;
  l.ev = ev;
  profondeur++;
  try { return f(m, o.muet ? l.muet : l.ctx); } catch (e) {
    avertir(etat, 'Mécanique « ' + m.id + ' » : ' + (e instanceof Error ? e.message : String(e)));
    return undefined;
  } finally { l.ev = avant; profondeur--; }
}

export const bossPreparer = (etat: Etat): void => { appeler(etat, [], (m, ctx) => m.preparer?.(ctx)); };
export function bossDebutManche(etat: Etat, ev: Evenement[]): void {
  if (etat.boss) etat.boss.annonces = etat.boss.annonces.filter(a => a.tour >= etat.manche);
  appeler(etat, ev, (m, ctx) => m.debutManche?.(ctx));
}
export const bossDebutTour = (etat: Etat, c: Acteur, ev: Evenement[]): void => { appeler(etat, ev, (m, ctx) => m.debutTour?.(ctx, enPublic(c))); };
export const bossFinTour = (etat: Etat, c: Acteur, ev: Evenement[]): void => { appeler(etat, ev, (m, ctx) => m.finTour?.(ctx, enPublic(c))); };
export const apresDeplacement = (etat: Etat, c: Acteur, ev: Evenement[], chemin?: Case[]): void => {
  if (etat.boss && c.vivant && c.case) appeler(etat, ev, (m, ctx) => m.apresDeplacement?.(ctx, enPublic(c), chemin ?? [copieCase(c.case!)]));
};
export const apresSort = (etat: Etat, c: Acteur, sort: Sort, cs: Case, depuis: Case, maitre: boolean, ev: Evenement[]): void => {
  if (etat.boss) appeler(etat, ev, (m, ctx) => m.apresSort?.(ctx, { lanceur: enPublic(c), sort, case: cs, depuis, zone: casesZone(etat, sort.zone, depuis, cs, c.orientation).map(z => z.case), maitre }));
};
/** Le tour du boss joué par son module. Faux : l'IA générique continue. */
export const bossJoue = (etat: Etat, ev: Evenement[]): boolean => appeler(etat, ev, (m, ctx) => m.jouer?.(ctx)) === true;

const infos = (etat: Etat, cible: Acteur, valeur: number, coup: Coup): InfosDegats => ({
  source: trouver(etat, coup.source) as unknown as Combattant | null, cible: enPublic(cible), valeur, element: coup.ecrasement ? 'N' : coup.element,
  sort: coup.sort ?? null, zone: !!coup.zone, maitre: !!coup.maitre, ecrasement: !!coup.ecrasement, rebond: !!coup.rebond
});
/** Appelé aussi pendant les aperçus et par l'IA : le module y est sans pouvoir (ses actions ne font rien). */
export function modifierDegats(etat: Etat, cible: Acteur, valeur: number, coup: Coup): { valeur: number; raison?: string } | null {
  if (!etat.boss || !moduleDe(etat)?.modifierDegats) return null;
  const r = appeler(etat, [], (m, ctx) => m.modifierDegats!(ctx, infos(etat, cible, valeur, coup)), { muet: true });
  if (r === undefined || r === null) return null;
  const v = typeof r === 'number' ? r : r.valeur;
  return { valeur: Number.isFinite(v) ? Math.max(0, bas(v)) : valeur, ...(typeof r === 'number' ? {} : { raison: typo(r.raison) }) };
}
export function apresDegats(etat: Etat, cible: Acteur, valeur: number, perdu: number, avant: number, ou: Case | null, coup: Coup, ev: Evenement[]): void {
  if (etat.boss) appeler(etat, ev, (m, ctx) => m.apresDegats?.(ctx, { ...infos(etat, cible, valeur, coup), perdu, avant, ou }), { tombe: cible });
}

// Ce que le moteur note lui-même pour les défis de donjon, dans etat.boss.memoire : `elements` (éléments des sorts et des dégâts des
// artisans), `objets` (sortis du sac) et `defis['sans-pain']`. Les autres défis viennent des modules (outils.ts, `defi`).
type Notes = { elements?: Record<string, boolean>; objets?: Record<string, number>; defis?: Record<string, boolean> };
export const NOTES_DE_DEPART = (): Notes => ({ defis: { 'sans-pain': true } });
export function noterElement(etat: Etat, source: string | null, element: ElementSort): void {
  if (!etat.boss || element === 'N' || trouver(etat, source)?.camp !== 'artisans') return;
  ((etat.boss.memoire as Notes).elements ??= {})[element] = true;
}
export function noterObjet(etat: Etat, ref: string, repas: boolean): void {
  if (!etat.boss) return;
  const m = etat.boss.memoire as Notes, o = (m.objets ??= {});
  o[ref] = (o[ref] ?? 0) + 1;
  if (repas) (m.defis ??= {})['sans-pain'] = false;
}
/** Vrai si le module garde ce combattant debout (il lui reste alors au moins 1 Victuaille). */
export function avantChute(etat: Etat, c: Acteur, ev: Evenement[]): boolean {
  if (!etat.boss || appeler(etat, ev, (m, ctx) => m.avantChute?.(ctx, enPublic(c))) !== 'annuler') return false;
  if (c.victuailles <= 0) {
    c.victuailles = 1;
    c.entame = Math.min(c.entame, c.victuaillesMax - 1);
  }
  return true;
}
export function apresChute(etat: Etat, c: Acteur, par: string | null, ou: Case | null, ev: Evenement[]): void {
  if (etat.boss) appeler(etat, ev, (m, ctx) => m.apresChute?.(ctx, enPublic(c), par, ou), { tombe: c });
}

// ---------------------------------------------------------------------------------------------------------------------
// Actions offertes aux artisans
// ---------------------------------------------------------------------------------------------------------------------

export interface ActionDeBoss { id: string; nom: string; cm: number; disponible: boolean; raison?: string; texte: string }

/** Les boutons propres à ce boss pour cet artisan (« Se boucher les oreilles »), avec la raison quand ils sont gris. */
export function actionsDuBoss(etat: Etat, id: string): ActionDeBoss[] {
  const c = trouver(etat, id);
  if (!c || !c.vivant || c.genre !== 'artisan' || etat.phase !== 'combat') return [];
  const liste = appeler(etat, [], (m, ctx) => m.actionsJoueur?.(ctx, enPublic(c)), { muet: true }) ?? [], r = verifActif(etat, id);
  return liste.map(a => {
    const raison = r ?? (a.disponible ? (c.cm < a.cm ? 'Pas assez de coups de main (' + a.cm + ' CM)' : null) : a.raison ?? 'Pas maintenant');
    return { id: a.id, nom: typo(a.nom), cm: a.cm, disponible: !raison, texte: typo(a.texte), ...(raison ? { raison: typo(raison) } : {}) };
  });
}
/** L'action que le module conseille à un artisan joué par l'ordinateur, ou null. */
export const conseilDuBoss = (etat: Etat, c: Acteur): string | null => appeler(etat, [], (m, ctx) => m.conseilIA?.(ctx, enPublic(c)), { muet: true }) ?? null;
/** Ce que ce sort peut faire pour l'artisan face à cette mécanique, là où il touche. */
export const attraitsDuBoss = (etat: Etat, c: Acteur, sort: Sort): readonly Attrait[] => (moduleDe(etat)?.attraits ? appeler(etat, [], (m, ctx) => m.attraits!(ctx, enPublic(c), sort), { muet: true }) : null) ?? [];
/** Où sera le boss quand l'artisan qui joue rejouera, si une annonce le montre ; null sinon. */
export const bossDemain = (etat: Etat): Attendu | null => (moduleDe(etat)?.demain ? appeler(etat, [], (m, ctx) => m.demain!(ctx), { muet: true }) : null) ?? null;
export function actionBoss(etat: Etat, id: string, action: string): ResultatAction {
  const r = verifActif(etat, id);
  if (r) return refus(r);
  const c = trouver(etat, id)!, a = actionsDuBoss(etat, id).find(x => x.id === action), ev: Evenement[] = [];
  if (!a) return refus('Action inconnue');
  if (!a.disponible) return refus(a.raison ?? 'Pas maintenant');
  const cm = borne(Math.round(a.cm) || 0, 0, c.cm);
  c.cm -= cm;
  const rep = appeler(etat, ev, (m, ctx) => m.agir?.(ctx, enPublic(c), action));
  if (!rep || !rep.ok) { c.cm += cm; return refus(rep && !rep.ok ? rep.raison : 'Pas maintenant'); }
  c.interne.absences = 0;
  for (const e of rep.evenements) if (!ev.includes(e)) ev.push(e);
  apresAction(etat, ev);
  return reussite(ev);
}
