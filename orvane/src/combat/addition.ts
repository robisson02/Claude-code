// L'Addition : XP partagée, Blé, butin. Le jet des objets et les lignes de quête ou uniques sont faits par src/systeme.
import { bas, entier, hasard, typo } from './base';
import { CONST } from './constantes';
import type { Acteur, Etat } from './interne';
import type { Addition, Camp } from './types';

export function calculerAddition(etat: Etat, vainqueur: Camp, abandon: boolean): Addition {
  const artisans = etat.combattants.filter(c => c.genre === 'artisan');
  const monstres = etat.combattants.filter(c => c.genre === 'monstre' && !c.interne.renfortBoss);
  const victoire = vainqueur === 'artisans', k = etat.commande, choisie = k?.choisie ?? null;
  const appliquee = !!(k && choisie && k.respectee && victoire), bonus = k && choisie ? k.bonus[choisie] ?? 0 : 0;
  // Sur une défaite, une Commande tenue jusque-là est « sans objet » ; ratée, elle reste ratée.
  const juge = victoire || !k?.respectee;
  const add: Addition = {
    victoire, xp: {}, ble: {}, objets: {},
    commande: k && choisie ? {
      id: choisie, respectee: juge ? k.respectee : null, appliquee, raison: juge ? k.raison : typo('Sans objet : pas de bonus sur une défaite'), bonus
    } : null
  };
  const arrivage = 1 + (etat.options.arrivage || 0) / 100;
  let niveaux = 0, plusFort = 0, xp = 0, ble = 0;
  for (const a of artisans) niveaux += a.niveau;
  for (const m of monstres) {
    plusFort = Math.max(plusFort, m.niveau);
    if (victoire) { xp += m.interne.xp; ble += m.interne.ble; } else if (!m.vivant) xp += m.interne.xp * CONST.DEFAITE_PART_XP;
  }
  if (abandon) xp = 0;

  const coef = CONST.GROUPE_XP[Math.min(CONST.GROUPE_XP.length - 1, artisans.length)]!, E = CONST.ECART_NIVEAU;
  const ristourne = (a: Acteur) => a.carac.ristourne + (appliquee && k!.choix[a.id] === 'ristourne' ? bonus : 0);
  for (const a of artisans) {
    const ecart = Math.max(E.minimumPct, 100 - E.pctParNiveau * Math.max(0, a.niveau - plusFort - E.seuil)) / 100;
    const b = appliquee && k!.choix[a.id] !== 'ristourne' ? bonus / 100 : 0;
    add.xp[a.id] = a.interne.abandon ? 0 : bas(xp * coef * (a.niveau / niveaux) * (1 + a.carac.savoirFaire / 100) * ecart * (1 + b) * arrivage);
    add.ble[a.id] = 0;
    add.objets[a.id] = [];
  }
  const servis = artisans.filter(a => !a.interne.abandon).sort((x, y) => ristourne(y) - ristourne(x));
  if (!victoire || !servis.length) return add;

  const part = Math.floor(ble / servis.length), reste = ble - part * servis.length;
  // Ce qu'un boss a volé et gardé (etat.boss.memoire.bleVole, par artisan) manque à l'Addition.
  const vole = (etat.boss?.memoire.bleVole ?? {}) as Record<string, number>;
  servis.forEach((a, i) => { add.ble[a.id] = Math.max(0, part + (i < reste ? 1 : 0) - Math.max(0, Math.round(vole[a.id] ?? 0))); });
  // Un tirage par ligne et par monstre : les artisans essaient dans l'ordre de leur Ristourne.
  for (const m of monstres) for (const b of m.interne.butin) {
    if (b.quete || b.unique) continue;
    for (const a of servis) {
      const taux = b.taux * (100 + ristourne(a)) / 100 * arrivage;
      if (hasard(etat) * 100 >= taux) continue;
      add.objets[a.id]!.push({ objet: b.objet, n: b.n ? entier(etat, b.n[0], b.n[1]) : 1, de: m.monstre ?? m.id });
      break;
    }
  }
  return add;
}
