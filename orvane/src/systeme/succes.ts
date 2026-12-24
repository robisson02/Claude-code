// Les succès du compte : avancement chiffré de chaque condition, titres.
import { D } from '../donnees';
import type { SuccesDef } from '../types/contenu';
import type { Artisan, Compte } from '../types/etat';
import { panopliesPortees } from './caracteristiques';
import { niveauMetier } from './metiers';
import { entier } from './outils';
import { changement, emettre } from './signaux';
import { tenuesEntieres } from './tenues';

const combien = (l: readonly boolean[]): number => l.filter(Boolean).length;
/** [où on en est, ce qu'il faut]. */
function avancement(compte: Compte, def: SuccesDef, cartesVues: ReadonlySet<string>): [number, number] {
  const c = def.condition, plusHaut = (l: number[]) => Math.max(0, ...l);
  switch (c.type) {
    case 'compteur': return [entier(compte.compteurs[c.compteur], 0), c.n];
    case 'zone-liberee': return [Number(!!compte.monde.zonesLiberees[c.zone]), 1];
    case 'defi': return [Number(!!compte.monde.donjonsFinis[c.donjon]?.defis.includes(c.defi)), 1];
    case 'monstres': return [combien(c.monstres.map(m => (compte.bestiaire[m]?.vaincus ?? 0) > 0)), c.monstres.length];
    case 'quete': return [Number(compte.artisans.some(a => a.quetes[c.quete]?.etat === 'faite')), 1];
    case 'niveau': return [plusHaut(compte.artisans.filter(a => !c.classe || a.classe === c.classe).map(a => a.niveau)), c.niveau];
    case 'metier': return [plusHaut(compte.artisans.map(a => niveauMetier(a, c.metier))), c.niveau];
    case 'panoplie': {
      const total = D.existe('panoplie', c.panoplie) ? D.panoplie(c.panoplie).pieces.length : 1;
      return [plusHaut(compte.artisans.map(a => panopliesPortees(a.equipement).find(p => p.def.id === c.panoplie)?.portees ?? 0)), total];
    }
    case 'tenues': return [plusHaut(compte.artisans.map(tenuesEntieres)), c.n];
    case 'collection': return [combien(c.objets.map(o => !!compte.objetsVus[o])), c.objets.length];
    case 'cartes': return [combien(c.cartes.map(k => cartesVues.has(k))), c.cartes.length];
    default: return [0, 1];
  }
}

export function succes(compte: Compte): { def: SuccesDef; obtenu: boolean; progres: number; total: number }[] {
  const vues = new Set(compte.monde.cartesVues);
  return D.tout.succes.map(def => {
    const obtenu = !!compte.succes[def.id], [fait, total] = avancement(compte, def, vues);
    return { def, obtenu, progres: obtenu ? total : Math.min(fait, total), total };
  });
}
/** À la reprise d'une partie : ce qu'elle avait déjà mérité (une nouvelle version ajoute des succès) est rangé sans ruban. Renvoie combien. */
export function rattraperSucces(compte: Compte): number {
  const merites = succes(compte).filter(s => !s.obtenu && s.total > 0 && s.progres >= s.total);
  for (const s of merites) compte.succes[s.def.id] = { obtenu: compte.monde.temps };
  return merites.length;
}
/** Accorde ce qui vient d'être atteint. Un succès obtenu l'est pour toujours. */
export function verifierSucces(compte: Compte): SuccesDef[] {
  const vues = new Set(compte.monde.cartesVues), nouveaux: SuccesDef[] = [];
  for (const def of D.tout.succes) {
    if (compte.succes[def.id]) continue;
    const [fait, total] = avancement(compte, def, vues);
    if (total <= 0 || fait < total) continue;
    compte.succes[def.id] = { obtenu: compte.monde.temps };
    nouveaux.push(def);
    changement('succes');
    emettre('succes:obtenu', { succes: def });
  }
  return nouveaux;
}
export const pointsDeSucces = (compte: Compte): { points: number; total: number } =>
  D.tout.succes.reduce((s, d) => ({ points: s.points + (compte.succes[d.id] ? d.points : 0), total: s.total + d.points }), { points: 0, total: 0 });

/** Titres que l'artisan peut porter : ceux des succès et des donjons du compte, et ceux de ses propres quêtes. */
export function titres(compte: Compte, artisan: Artisan): string[] {
  return [...new Set([
    ...D.tout.succes.filter(s => compte.succes[s.id]).map(s => s.titre),
    ...D.tout.donjons.filter(d => (compte.monde.donjonsFinis[d.id]?.fois ?? 0) > 0).map(d => d.premierPassage.titre),
    ...D.tout.quetes.filter(q => artisan.quetes[q.id]?.etat === 'faite').map(q => q.recompenses.titre),
    ...D.tout.secrets.filter(s => compte.monde.coffresOuverts[s.id] !== undefined).map(s => s.recompenses.titre)
  ].filter((t): t is string => !!t))].sort((a, b) => a.localeCompare(b, 'fr'));
}
