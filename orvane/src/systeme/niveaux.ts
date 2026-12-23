// L'expérience et les niveaux de l'artisan.
import { CONST } from '../combat/constantes';
import type { SortDef } from '../types/contenu';
import type { Artisan, Compte } from '../types/etat';
import { bonusDuJour } from './calendrier';
import { caracteristiques } from './caracteristiques';
import { NIVEAU_MAX } from './constantes';
import { niveauPourXp, xpNiveau } from './courbes';
import { signalerPour } from './evenements';
import { entier } from './outils';
import { changement, emettre, grouper } from './signaux';
import { sortsAppris } from './sorts';

const bonus = (compte: Compte, type: 'xp' | 'ble'): number => { const b = bonusDuJour(compte); return b?.type === type ? 1 + b.pct / 100 : 1; };
/** XP vraiment reçue pour une valeur brute (combat, quête) : rythme choisi et bonus du jour compris. */
export const xpRecue = (compte: Compte, brute: number): number => Math.round(entier(brute, 0) * compte.options.rythmeXp * bonus(compte, 'xp'));
export const bleRecu = (compte: Compte, brut: number): number => Math.round(entier(brut, 0) * bonus(compte, 'ble'));

/** Avancée dans le niveau, pour la barre d'XP. Au niveau 200, elle est pleine. */
export function progresNiveau(artisan: Artisan): { xp: number; total: number; part: number } {
  const debut = xpNiveau(artisan.niveau), total = xpNiveau(artisan.niveau + 1) - debut;
  if (artisan.niveau >= NIVEAU_MAX) return { xp: total, total, part: 1 };
  const xp = Math.max(0, Math.min(total, artisan.xp - debut));
  return { xp, total, part: total ? xp / total : 0 };
}

/** Ajoute de l'XP telle quelle (rythme déjà compté : xpRecue). Monter de niveau, même de plusieurs d'un coup, rend toutes les Victuailles. */
export function gagnerXp(compte: Compte, artisan: Artisan, xp: number): { niveaux: number; sorts: SortDef[]; points: number } {
  const gain = entier(xp, 0), avant = artisan.niveau, r = { niveaux: 0, sorts: [] as SortDef[], points: 0 };
  if (!gain || avant >= NIVEAU_MAX) return r;
  grouper('xp', () => {
    artisan.xp = Math.min(xpNiveau(NIVEAU_MAX), Math.max(artisan.xp, xpNiveau(avant)) + gain);
    artisan.niveau = Math.max(avant, niveauPourXp(artisan.xp));
    changement('xp', artisan);
    if (artisan.niveau === avant) return;
    r.niveaux = artisan.niveau - avant;
    r.points = CONST.CAPITAL_PAR_NIVEAU * r.niveaux;
    r.sorts = sortsAppris(artisan, avant);
    artisan.victuailles = caracteristiques(artisan).victuaillesMax;
    emettre('niveau:gagne', { id: artisan.id, niveau: artisan.niveau, sorts: r.sorts, points: r.points });
    signalerPour(compte, [artisan], { type: 'niveau', niveau: artisan.niveau, classe: artisan.classe });
  });
  return r;
}
