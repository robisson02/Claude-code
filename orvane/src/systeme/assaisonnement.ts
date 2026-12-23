// L'Assaisonnement (BIBLE §3.4) : ajouter une épice à un équipement, avec une chance qui baisse quand l'objet dépasse son budget.
import type { CaracObjet, ObjetDef } from '../types/contenu';
import type { Artisan, InstanceObjet } from '../types/etat';
import { garderVictuailles, pieces } from './caracteristiques';
import { ASSAISONNEMENT, CARACS_FIXES, NOMS_CARAC, POIDS } from './constantes';
import { retirerInvalides } from './equipement';
import { compterFois } from './evenements';
import { budgetObjet, defObjet, poids, sortir, statsObjet } from './objets';
import { aleaNeuf, borner, compteDe, refus } from './outils';
import { changement, grouper } from './signaux';

export interface Essai { chance: number; ratee: number; poids: number; budget: number; max: number }

const trouver = (artisan: Artisan, uid: string): InstanceObjet | undefined => artisan.sac.find(o => o.uid === uid) ?? pieces(artisan.equipement).find(([, o]) => o.uid === uid)?.[1];

/**
 * Chances d'un essai. Dans le budget de l'objet : 80, 65 ou 50 % selon le niveau de l'épice. Au-delà, elles baissent jusqu'à 0 à + 15 %,
 * et un échec abîme de plus en plus souvent l'objet (un échec sur quatre au début, un sur deux à la limite).
 */
function chances(inst: InstanceObjet, def: ObjetDef, epice: NonNullable<ObjetDef['epice']>): Essai {
  const budget = budgetObjet(def), max = budget * (1 + ASSAISONNEMENT.depassement), apres = poids(statsObjet(inst)) + POIDS[epice.carac] * epice.valeur;
  const depasse = borner((apres - budget) / (max - budget || 1), 0, 1), [min, haut] = ASSAISONNEMENT.ratee;
  return { chance: ASSAISONNEMENT.chances[epice.niveauEpice - 1]! * (1 - depasse), ratee: min + (haut - min) * depasse, poids: apres, budget, max };
}
function preparer(artisan: Artisan, uid: string, epiceUid: string): { inst: InstanceObjet; epice: NonNullable<ObjetDef['epice']>; essai: Essai } | string {
  const inst = trouver(artisan, uid), def = inst ? defObjet(inst.ref) : null, sachet = artisan.sac.find(o => o.uid === epiceUid), epice = sachet ? defObjet(sachet.ref)?.epice : undefined;
  if (!inst || !def) return 'Cet objet n\'est pas dans tes affaires.';
  if (!sachet || !epice) return 'Choisis une épice de ton sac.';
  if (artisan.niveau < ASSAISONNEMENT.niveau) return `L'Assaisonnement s'apprend au niveau ${ASSAISONNEMENT.niveau}.`;
  if (!def.equipement || !Object.keys(def.equipement.stats).length) return 'Seul un équipement qui a des caractéristiques s\'assaisonne.';
  if (def.equipement.emplacement === 'feve') return 'Une Fève légendaire ne s\'assaisonne pas : elle est déjà parfaite.';
  if (CARACS_FIXES.includes(epice.carac) || !(epice.valeur > 0)) return 'Cette épice ne convient à aucun équipement.';
  const essai = chances(inst, def, epice);
  return essai.poids > essai.max || essai.chance <= 0 ? 'Cet objet est déjà bien assez relevé : une épice de plus le gâcherait.' : { inst, epice, essai };
}
/** Ce que donnerait un essai, pour l'afficher avant de se lancer. */
export function apercuAssaisonnement(artisan: Artisan, uid: string, epiceUid: string): { ok: boolean; raison?: string } & Partial<Essai> {
  const p = preparer(artisan, uid, epiceUid);
  return typeof p === 'string' ? refus(p) : { ok: true, ...p.essai };
}

function ajouter(inst: InstanceObjet, carac: CaracObjet, valeur: number): void {
  const l = (inst.epices ??= []), deja = l.find(e => e.carac === carac);
  if (deja) deja.valeur += valeur; else l.push({ carac, valeur });
  inst.epices = l.filter(e => e.valeur !== 0);
  if (!inst.epices.length) delete inst.epices;
}

/**
 * Un essai : « pleine » (l'épice prend), « neutre » (elle est perdue, l'objet ne change pas), « ratee » (l'objet perd un point). L'épice
 * est consommée dans tous les cas ; un refus (ok : false), lui, ne consomme rien.
 */
export function assaisonner(artisan: Artisan, uid: string, epiceUid: string): { ok: boolean; reussite: 'pleine' | 'neutre' | 'ratee'; raison?: string; perdu?: CaracObjet } {
  const p = preparer(artisan, uid, epiceUid);
  if (typeof p === 'string') return { ...refus(p), reussite: 'neutre' };
  const { inst, epice, essai } = p, compte = compteDe(artisan), alea = aleaNeuf(compte, `assaisonner/${uid}`);
  return grouper('assaisonnement', () => {
    const victuailles = garderVictuailles(artisan);
    sortir(artisan.sac, epiceUid, 1);
    let reussite: 'pleine' | 'neutre' | 'ratee' = 'neutre', perdu: CaracObjet | undefined;
    if (alea.chance(essai.chance)) { ajouter(inst, epice.carac, epice.valeur); reussite = 'pleine'; }
    else if (alea.chance(essai.ratee)) {
      // Un point de moins sur ce que l'objet a de plus fragile : les épices d'abord, sinon son jet.
      const epicees = (inst.epices ?? []).filter(e => e.valeur > 0).map(e => e.carac), stats = statsObjet(inst);
      const jets = (Object.keys(stats) as CaracObjet[]).filter(c => !CARACS_FIXES.includes(c) && stats[c]! > 1);
      perdu = alea.choix(epicees) ?? alea.choix(jets);
      if (perdu) { ajouter(inst, perdu, -1); reussite = 'ratee'; }
    }
    if (compte) { compterFois(compte, 'assaisonnements'); if (reussite === 'pleine') compterFois(compte, 'assaisonnements-reussis'); }
    retirerInvalides(artisan);
    victuailles();
    changement('assaisonnement', artisan);
    return { ok: true, reussite, ...(perdu ? { perdu } : {}) };
  });
}
/** « Rideau + 3 », pour les textes de résultat. */
export const texteEpice = (carac: CaracObjet, valeur: number): string => `${NOMS_CARAC[carac]} ${valeur < 0 ? '−' : '+'} ${Math.abs(valeur)}`;
