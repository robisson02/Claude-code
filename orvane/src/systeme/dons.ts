// Ce que les conversations remettent pour une quête. Un équipier peut avoir manqué un objet (anciennes parties : seul le meneur le recevait) : ici, on le lui rend.
import { D, contenuCourant } from '../donnees';
import type { ActionDialogue, DialogueDef, NoeudDialogue, QueteDef } from '../types/contenu';
import type { Artisan, Compte } from '../types/etat';
import { compter, creerObjets, defObjet, mettreAuSac, objet } from './objets';
import { defQuete, enCours, repereEtape } from './quetes';

type Reponse = NoeudDialogue['reponses'][number];
export type Don = Extract<ActionDialogue, { type: 'donner' }>;
const estDon = (a: ActionDialogue): a is Don => a.type === 'donner';
/** On peut y recevoir un objet. */
export const remetQuelqueChose = (d: DialogueDef): boolean => d.noeuds.some(n => n.reponses.some(r => r.actions?.some(estDon)));
/** Un objet qui ne sert qu'à la quête : on peut le redonner sans que personne ne s'enrichisse. */
export const pourLaQueteSeule = (ref: string): boolean => { const t = defObjet(ref)?.type; return t === 'quete' || t === 'cle'; };

/** Combien le garde-manger a de chaque chose. */
export function auGardeManger(compte: Compte): Map<string, number> { const l = new Map<string, number>(); for (const o of compte.gardeManger.objets) l.set(o.ref, (l.get(o.ref) ?? 0) + (o.n ?? 1)); return l; }

/** Les objets remis par ces réponses : deux branches qui donnent la même chose n'en donnent qu'une. */
function remis(d: DialogueDef | undefined, garder: (r: Reponse) => boolean = () => true): Map<string, number> {
  const l = new Map<string, number>();
  for (const n of d?.noeuds ?? []) for (const r of n.reponses) if (garder(r)) for (const a of (r.actions ?? []).filter(estDon)) l.set(a.objet, Math.max(l.get(a.objet) ?? 0, a.n));
  return l;
}
/** Ce qu'on a reçu en conversation depuis l'accord jusqu'à cette étape (non comprise), moins ce qu'on a déjà rapporté. */
function recusAvant(q: QueteDef, etape: number): Map<string, number> {
  const { dialogues } = contenuCourant(), total = new Map<string, number>(), plus = (o: string, n: number) => total.set(o, (total.get(o) ?? 0) + n);
  const accord = D.existe('pnj', q.donneur) ? dialogues.get(D.pnj(q.donneur).dialogue) : undefined;
  for (const [o, n] of remis(accord, r => !!r.actions?.some(a => a.type === 'accepter-quete' && a.quete === q.id))) plus(o, n);
  for (const e of q.etapes.slice(0, etape)) {
    for (const o of e.objectifs) if (o.type === 'rapporter') plus(o.objet, -o.n);
    if (e.dialogue) for (const [o, n] of remis(dialogues.get(e.dialogue))) plus(o, n);
  }
  return total;
}

/**
 * Rend à l'artisan les objets de quête qu'on aurait dû lui remettre et que la suite demande encore. Renvoie [objet, quête] pour chacun.
 * `reserve` : ce qui en attend au garde-manger ; un exemplaire compté pour l'un ne l'est plus pour l'autre.
 */
export function rendreLesDons(compte: Compte, artisan: Artisan, reserve: Map<string, number> = auGardeManger(compte)): { objet: string; quete: string }[] {
  const rendus: { objet: string; quete: string }[] = [];
  for (const id of Object.keys(artisan.quetes)) {
    const x = enCours(artisan, id);
    if (!x) continue;
    const ici = x.q.etapes.indexOf(x.etape);
    for (const [ref, recu] of recusAvant(x.q, ici)) {
      if (!pourLaQueteSeule(ref)) continue;
      const besoin = x.q.etapes.slice(ici).reduce((s, e, k) => s + e.objectifs.reduce((t, o, i) => t + (o.type === 'rapporter' && o.objet === ref && (k > 0 || (x.e.compteurs[i] ?? 0) < o.n) ? o.n : 0), 0), 0);
      const manque = Math.max(0, Math.min(besoin, recu) - compter(artisan, ref)), range = Math.min(manque, reserve.get(ref) ?? 0), n = manque - range;
      if (range) reserve.set(ref, reserve.get(ref)! - range);
      if (n <= 0) continue;
      for (const o of creerObjets(ref, n)) mettreAuSac(compte, artisan, o);
      rendus.push({ objet: ref, quete: id });
    }
  }
  return rendus;
}

/** Les bêtes remises par une quête : une par artisan qui a passé l'étape où on la reçoit. Un équipier d'une ancienne partie reçoit la sienne, et personne n'en recevra deux. */
export function rendreLesBetes(compte: Compte): { artisan: Artisan; objet: string }[] {
  const rendues: { artisan: Artisan; objet: string }[] = [], { dialogues } = contenuCourant();
  for (const q of D.tout.quetes) for (const [rang, e] of q.etapes.entries()) for (const ref of remis(e.dialogue ? dialogues.get(e.dialogue) : undefined).keys()) {
    const piece = defObjet(ref)?.equipement;
    if (!piece?.monture && !piece?.mascotte) continue;
    const passee = (a: Artisan): boolean => { const x = enCours(a, q.id); return x ? q.etapes.indexOf(x.etape) > rang : a.quetes[q.id]?.etat === 'faite'; };
    const ont = compte.artisans.filter(passee), n = (l: readonly ({ ref: string; n?: number } | undefined)[]) => l.reduce((s, o) => s + (o?.ref === ref ? o.n ?? 1 : 0), 0);
    const chez = (a: Artisan) => n(a.sac) + n(Object.values(a.equipement));
    let la = n(compte.gardeManger.objets) + compte.artisans.reduce((s, a) => s + chez(a), 0);
    for (const a of ont) if (la < ont.length && !chez(a)) for (const o of creerObjets(ref, 1)) { mettreAuSac(compte, a, o); la++; rendues.push({ artisan: a, objet: ref }); }
    for (const a of ont) compte.compteurs[cleDuCadeau(repereEtape(q.id, e.id), ref, a)] = 1;
  }
  return rendues;
}
/** Un vrai cadeau se note, pour ne pas revenir quand on abandonne la quête et qu'on la reprend. */
export const cleDuCadeau = (repere: string, ref: string, artisan: Artisan): string => `cadeau:${repere}:${ref}:${artisan.id}`;
/** « Lettre à la Corporation » manquait pour « … ». */
export const texteRendu = (r: { objet: string; quete: string }): string => `« ${objet(r.objet).nom} » manquait pour la quête « ${defQuete(r.quete)?.nom ?? '…'} »`;
