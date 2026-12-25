// L'Arrière-boutique : une porte que l'on pose où l'on veut. On entre de partout, et l'on ressort exactement où l'on était (voir poser, dans voyage.ts).
// Dedans : un four, un établi, le garde-manger, de quoi se reposer, et les portraits de ceux que l'on a battus.
import { D } from '../donnees';
import { estChezSoi, pieceDe } from '../donnees/chez-soi';
import { monde } from '../monde';
import type { Resultat } from '../types/api';
import type { Compte } from '../types/etat';
import { caracteristiques } from './caracteristiques';
import { artisanActif, brigade } from './compte';
import { CHEZ_SOI } from './constantes';
import { compterFois, signaler } from './evenements';
import { defObjet } from './objets';
import { refus } from './outils';
import { changement, grouper } from './signaux';
import { dansUnDonjon, lieuDeRepos, poser } from './voyage';

/** Le pays dont la pièce a les couleurs. */
const pays = (compte: Compte): string => { const p = compte.monde.chezSoi; return p && D.existe('carte', pieceDe(p)) ? p : CHEZ_SOI.pays; };
/** On y est, la brigade entière. */
export const estDedans = (compte: Compte): boolean => compte.artisans.length > 0 && estChezSoi(artisanActif(compte).position.carte);

/** Quelqu'un du compte a gagné la clef, même s'il a quitté la maison depuis. */
const aLaClef = (compte: Compte): boolean => !!compte.compteurs[CHEZ_SOI.clef] || !!compte.compteurs['chez-soi'] || compte.artisans.some(a => a.quetes[CHEZ_SOI.quete]?.etat === 'faite');
/** Ce qu'il y a à savoir de l'Arrière-boutique : null tant que personne du compte n'en a eu la clef. */
export function chezSoi(compte: Compte): { pays: string; dedans: boolean } | null {
  return aLaClef(compte) || estDedans(compte) ? { pays: pays(compte), dedans: estDedans(compte) } : null;
}

/** La brigade pousse la porte. */
export function entrerChezSoi(compte: Compte): Resultat {
  if (!chezSoi(compte)) return refus('Il te manque la clef de l\'Arrière-boutique.');
  if (estDedans(compte)) return refus('Tu y es déjà.');
  if (dansUnDonjon(compte)) return refus('Au fond d\'un donjon, la porte ne tient pas droit. Ressors d\'abord.');
  const piece = pieceDe(pays(compte)), porte = monde.carte(piece).passages.find(p => p.passage.moyen === 'porte');
  grouper('chez-soi', () => { poser(compte, brigade(compte), piece, porte?.acces); signaler(compte, { type: 'compteur', compteur: 'chez-soi', n: 1 }); });
  return { ok: true };
}
/** Et la repousse : elle se retrouve là où elle était, tournée du même côté. */
export function sortirDeChezSoi(compte: Compte): Resultat {
  if (!estDedans(compte)) return refus('Tu n\'es pas chez toi.');
  const chef = artisanActif(compte), d = chef.dehors;
  if (d && D.existe('carte', d.carte)) poser(compte, brigade(compte), d.carte, d.case, d.regard); else poser(compte, brigade(compte), lieuDeRepos(compte, chef));
  return { ok: true };
}

/** Les pays dont on peut prendre les couleurs : Grand-Étal, et ceux que l'on a libérés. */
export function decorsDeChezSoi(compte: Compte): { zone: string; ouvert: boolean; choisi: boolean }[] {
  const la = pays(compte);
  return D.tout.zones.filter(z => D.existe('carte', pieceDe(z.id))).map(z => ({ zone: z.id, ouvert: z.id === CHEZ_SOI.pays || !!compte.monde.zonesLiberees[z.id], choisi: z.id === la }));
}
/** On repeint : la pièce est la même, aux couleurs d'un autre pays. */
export function repeindreChezSoi(compte: Compte, zone: string): Resultat {
  const d = decorsDeChezSoi(compte).find(x => x.zone === zone);
  if (!d) return refus('Personne ne vend ce papier peint.');
  if (!d.ouvert) return refus('Libère d\'abord ce pays : on t\'y offrira le papier peint.');
  if (d.choisi) return refus('C\'est déjà à ces couleurs-là.');
  grouper('chez-soi', () => {
    compte.monde.chezSoi = zone;
    // Ceux qui sont dedans, brigade ou non, y sont toujours
    for (const a of compte.artisans) if (estChezSoi(a.position.carte)) { a.position.carte = pieceDe(zone); changement('position', a); }
    // Chaque pays ne compte qu'une fois
    const cle = `papier:${zone}`; if (!compte.compteurs[cle]) { compterFois(compte, cle, 1); signaler(compte, { type: 'compteur', compteur: 'papiers-peints', n: 1 }); }
    changement('chez-soi');
  });
  return { ok: true };
}
/** Les portraits du mur, dans l'ordre de l'histoire : tous les boss, et combien de fois on les a battus. */
export const portraits = (compte: Compte): { boss: string; fois: number }[] =>
  [...D.tout.boss].sort((a, b) => Number(!!a.secret) - Number(!!b.secret) || a.niveaux[0] - b.niveaux[0] || a.id.localeCompare(b.id)).map(b => ({ boss: b.id, fois: compte.compteurs[`boss:${b.id}`] ?? 0 }));
/** Les bêtes de la maison : celles que personne n'emmène en ce moment, de toute la maisonnée. Une seule de chaque sorte. */
export function betesDeChezSoi(compte: Compte): { ref: string; genre: 'mascotte' | 'monture' }[] {
  const dehors = new Set(brigade(compte).flatMap(a => [a.equipement.mascotte?.ref, a.equipement.monture?.ref])), l = new Map<string, 'mascotte' | 'monture'>();
  for (const o of [...compte.artisans.flatMap(a => [...a.sac, ...Object.values(a.equipement)]), ...compte.gardeManger.objets]) {
    const e = o && defObjet(o.ref)?.equipement, genre = e?.mascotte ? 'mascotte' : e?.monture ? 'monture' : null;
    if (o && genre && !dehors.has(o.ref)) l.set(o.ref, genre);
  }
  return [...l].map(([ref, genre]) => ({ ref, genre }));
}
/** Une sieste sur le lit de salade : toute la brigade se relève en pleine forme. */
export function dormirChezSoi(compte: Compte): Resultat {
  if (!estDedans(compte)) return refus('Il n\'y a pas de lit ici.');
  const las = brigade(compte).filter(a => a.victuailles < caracteristiques(a).victuaillesMax);
  if (!las.length) return refus('Personne n\'a sommeil.');
  grouper('sieste', () => { for (const a of las) { a.victuailles = caracteristiques(a).victuaillesMax; changement('repos', a); } });
  return { ok: true };
}
