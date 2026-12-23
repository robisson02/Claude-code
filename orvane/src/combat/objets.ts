// Les objets du sac utilisés en combat : pains, soupes, tartes… Même coût pour tous (CONST.OBJETS), un par tour.
// Tout ce qui rend des Victuailles est un repas : les repas partagent leur limite (trois pains différents font trois repas).
import { D } from '../donnees';
import type { Case } from '../types/commun';
import type { CaseBarre } from '../types/api';
import type { EffetConso } from '../types/contenu';
import { noterObjet } from './boss/crochets';
import { arrondi, bas, copieCase, distance, estCase, meme, refus, reussite, typo } from './base';
import { maxVictuailles, orienter, trouver, verifActif } from './combattants';
import { CONST, ETATS_GENANTS } from './constantes';
import { calculerDegats, infliger, soigner } from './degats';
import { donnerBonus, poserEtat } from './etats';
import { ligneDeVue, occupantVu } from './grille';
import type { Acteur, Etat } from './interne';
import { apresAction } from './tour';
import type { Evenement, ResultatAction } from './types';

export const PAIN = 'pain-de-route';
/** Un objet qu'on lance (dégâts, état gênant) porte de 1 à 5 cases. */
const PORTEE = { min: 1, max: 5 };

export interface ObjetDeCombat { ref: string; nom: string; effets: EffetConso[]; parCombat: number; lance: boolean; repas: boolean }

/** Ce que cet objet fait en combat, ou null s'il n'y sert pas. */
export function objetDeCombat(ref: string): ObjetDeCombat | null {
  const def = D.existe('objet', ref) ? D.objet(ref) : null, pain = ref === PAIN;
  if (!pain && (!def?.consommable || def.consommable.usage === 'hors-combat')) return null;
  const effets: EffetConso[] = pain ? [{ type: 'soin' }] : def!.consommable!.effets.filter(e => ['soin', 'soinPct', 'bonus', 'degats', 'etat'].includes(e.type));
  if (!effets.length) return null;
  return {
    ref, nom: def?.nom ?? 'Pain de route', effets, parCombat: def?.consommable?.parCombat ?? CONST.PAIN_DE_ROUTE.parCombat, repas: effets.some(estSoin),
    lance: effets.some(e => e.type === 'degats' || (e.type === 'etat' && ETATS_GENANTS.includes(e.etat!)))
  };
}
export const valeurPain = (niveau: number): number => {
  const P = CONST.PAIN_DE_ROUTE;
  return P.base + Math.floor(P.facteurNiveau * niveau / P.diviseurNiveau);
};
function valeurSoin(c: Acteur, e: EffetConso): number {
  if (e.type === 'soinPct') return bas(c.victuaillesMax * (e.pct ?? e.valeur ?? 0) / 100);
  return e.valeur === undefined ? valeurPain(c.niveau) : arrondi(e.valeur);
}
const estSoin = (e: EffetConso): boolean => e.type === 'soin' || e.type === 'soinPct';
/** Combien cet objet a déjà servi dans ce combat ; pour un repas, tous les repas comptent. */
function servis(c: Acteur, o: ObjetDeCombat): number {
  const u = c.interne.objetsUtilises;
  if (!o.repas) return u[o.ref] || 0;
  let n = 0;
  for (const ref of Object.keys(u)) if (ref === o.ref || objetDeCombat(ref)?.repas) n += u[ref]!;
  return n;
}

function raisonObjet(c: Acteur, ref: string, o: ObjetDeCombat | null): string | null {
  if (c.genre !== 'artisan') return 'Seuls les artisans ont un Sac';
  if (!o) return 'Cet objet ne sert pas en combat';
  if (!(c.objets[ref]! > 0)) return 'Plus de ' + o.nom;
  if (servis(c, o) >= o.parCombat) return 'Pas plus de ' + o.parCombat + (o.repas ? ' repas' : '') + ' par combat';
  if (c.interne.tour.objets >= CONST.OBJETS.parTour) return 'Déjà mangé ce tour';
  if (c.cm < CONST.OBJETS.cm) return 'Pas assez de coups de main (' + CONST.OBJETS.cm + ' CM)';
  if (o.effets.every(estSoin) && c.victuailles >= maxVictuailles(c)) return 'Victuailles déjà pleines';
  return null;
}
function raisonCible(etat: Etat, c: Acteur, o: ObjetDeCombat, cs: Case | undefined): string | null {
  if (!o.lance) return cs && !meme(cs, c.case) ? 'Cet objet est pour soi' : null;
  if (!estCase(cs)) return 'Il faut viser un ennemi';
  const d = distance(c.case!, cs), k = occupantVu(etat, c.camp, cs[0], cs[1]);
  if (d < PORTEE.min || d > PORTEE.max) return 'Hors du Rayon';
  if (!k || k.camp === c.camp) return 'Il faut viser un ennemi';
  return ligneDeVue(etat, c.case!, cs, c.id) ? null : 'Pas de vue';
}

export function utiliserObjet(etat: Etat, id: string, ref: string, cs?: Case): ResultatAction {
  const r = verifActif(etat, id);
  if (r) return refus(r);
  const c = trouver(etat, id)!, o = objetDeCombat(ref), r2 = raisonObjet(c, ref, o) ?? raisonCible(etat, c, o!, cs);
  if (r2) return refus(r2);
  const ev: Evenement[] = [], cible = o!.lance ? occupantVu(etat, c.camp, cs![0], cs![1])! : c;
  c.interne.absences = 0;
  c.interne.tour.objets++;
  c.interne.objetsUtilises[ref] = (c.interne.objetsUtilises[ref] || 0) + 1;
  c.cm -= CONST.OBJETS.cm;
  c.objets[ref]!--;
  if (cible !== c) orienter(c, copieCase(cible.case!));
  ev.push({ type: 'objet', id: c.id, ref, reste: c.objets[ref]!, cm: CONST.OBJETS.cm });
  noterObjet(etat, ref, o!.repas);
  for (const e of o!.effets) {
    if (estSoin(e)) {
      soigner(etat, c, c, valeurSoin(c, e), { pain: true, sortId: 'sac.' + ref, fait: c.nom + ' a mangé ' + (ref === PAIN ? 'un Pain de route' : '« ' + o!.nom + ' »') }, ev);
    } else if (e.type === 'bonus' && e.carac) donnerBonus(etat, c.id, c, e.carac, e.valeur ?? e.pct ?? 0, e.tours ?? 1, ev);
    else if (e.type === 'degats') {
      const v = calculerDegats(c, cible, e.valeur ?? 0, { element: 'N', sort: null, dist: 0, baisse: false });
      infliger(etat, cible, v, { source: c.id, sortId: 'sac.' + ref, element: 'N' }, ev);
    } else if (e.type === 'etat' && e.etat) {
      poserEtat(etat, c.id, ETATS_GENANTS.includes(e.etat) ? cible : c, { etat: e.etat, ...(e.tours === undefined ? {} : { tours: e.tours }), ...(e.valeur === undefined ? {} : { valeur: e.valeur }) }, ev, 'sac.' + ref);
    }
  }
  apresAction(etat, ev);
  return reussite(ev);
}

/** Combien il en reste pour ce combat : ce que contient le sac, dans la limite de la fiche. */
const resteDe = (c: Acteur, o: ObjetDeCombat): number => Math.max(0, Math.min(c.objets[o.ref] || 0, o.parCombat - servis(c, o)));

/** `valeur` : les Victuailles vraiment rendues, ou la valeur de son premier effet. */
export function apercuObjet(etat: Etat, id: string, ref: string): { ok: boolean; raison: string | null; valeur: number; cm: number; reste: number } {
  const c = trouver(etat, id), o = objetDeCombat(ref), cm = CONST.OBJETS.cm;
  if (!c || !c.vivant) return { ok: false, raison: 'Combattant absent', valeur: 0, cm, reste: 0 };
  const raison = verifActif(etat, id) ?? raisonObjet(c, ref, o), e = o?.effets[0];
  const valeur = !e ? 0 : estSoin(e) ? Math.max(0, Math.min(valeurSoin(c, e), maxVictuailles(c) - c.victuailles)) : e.valeur ?? 0;
  return { ok: !raison, raison: raison && typo(raison), valeur, cm, reste: o ? resteDe(c, o) : 0 };
}
export function objetsDeLaBarre(etat: Etat, c: Acteur, r0: string | null): CaseBarre[] {
  const out: CaseBarre[] = [];
  if (c.genre !== 'artisan') return out;
  for (const ref of Object.keys(c.objets)) {
    const o = objetDeCombat(ref);
    if (!o || !(c.objets[ref]! > 0 || c.interne.objetsUtilises[ref])) continue;
    const raison = r0 ?? raisonObjet(c, ref, o);
    out.push({
      id: ref, nom: o.nom, element: 'N', cm: CONST.OBJETS.cm, emplacement: -1, rang: 1,
      rayon: { min: o.lance ? PORTEE.min : 0, max: o.lance ? PORTEE.max : 0, modifiable: false }, disponible: !raison, raison: raison && typo(raison), relance: 0,
      lancesCeTour: c.interne.tour.objets, parTour: CONST.OBJETS.parTour, chanceMaitre: 0, objet: { ref, reste: resteDe(c, o) }
    });
  }
  return out;
}
