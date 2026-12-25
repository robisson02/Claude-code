// Ce qu'un groupe peut rapporter à la brigade : les règles de l'Addition (src/combat/addition.ts), sans tirer au sort.
import { systeme } from '../../../systeme';
import { arrondi, bas } from '../../../combat/base';
import { CONST } from '../../../combat/constantes';
import { courbe } from '../../../combat/monstres';
import { monde } from '../../../monde';
import { CHASSE } from '../../../systeme/constantes';
import { bleRecu, xpRecue } from '../../../systeme/niveaux';
import type { Artisan, Compte, EtatGroupe } from '../../../types/etat';
import { monstreDe } from './commun';

export interface LigneButin {
  objet: string;
  /** Chance que la brigade en ait au moins un, en %. */
  chance: number;
  /** Monstres du groupe qui le laissent. */
  de: string[];
  quete?: string;
}
export interface Gains { xp: number; ble: number; arrivage: number; butin: LigneButin[]; /** Au bout d'une chasse ou d'une journée d'affiches : les Tresses d'or de chacun. */ tresses: number; /** Un monstre mis à prix : le Blé de la prime. */ prime: number }

export function gainsDuGroupe(compte: Compte, artisan: Artisan, groupe: EtatGroupe, carte: string): Gains {
  // La malle paie aussi la marche qui mène à elle
  const e = systeme.chasse(compte), long = e?.longue ? 1 : 0, malle = !!e?.malle && groupe.uid.split('.')[0] === CHASSE.place, fois = malle ? CHASSE.gains[long] : 1, avis = systeme.avisDuGroupe(compte, carte, groupe.uid);
  const tous = systeme.brigade(compte), arrivage = monde.arrivage(groupe, compte.monde.temps), k = 1 + arrivage / 100, E = CONST.ECART_NIVEAU;
  let xp = 0, ble = 0, plusFort = 0;
  const rates = new Map<string, LigneButin & { rate: number }>(), ristournes = tous.map(a => systeme.caracteristiques(a).carac.ristourne);
  for (const m of groupe.membres) {
    const def = monstreDe(m.monstre);
    if (!def) continue;
    plusFort = Math.max(plusFort, m.niveau);
    xp += arrondi(courbe('XP', m.niveau) * def.xp);
    ble += arrondi(courbe('BLE', m.niveau) * def.ble);
    for (const b of def.butin) {
      if (b.quete && !tous.some(a => a.quetes[b.quete!]?.etat === 'encours')) continue;
      let l = rates.get(b.objet);
      if (!l) rates.set(b.objet, (l = { objet: b.objet, chance: 0, de: [], rate: 1, ...(b.quete ? { quete: b.quete } : {}) }));
      if (!l.de.includes(def.id)) l.de.push(def.id);
      // Les objets de quête et les pièces uniques gardent leur taux ; les autres profitent de la Ristourne et de l'Arrivage.
      for (const r of ristournes) l.rate *= 1 - Math.min(1, b.quete || b.unique ? b.taux / 100 : (b.taux * (100 + r) / 10000) * k);
    }
  }
  const niveaux = tous.reduce((s, a) => s + a.niveau, 0) || 1, ecart = Math.max(E.minimumPct, 100 - E.pctParNiveau * Math.max(0, artisan.niveau - plusFort - E.seuil)) / 100;
  const coef = CONST.GROUPE_XP[Math.min(CONST.GROUPE_XP.length - 1, tous.length)]!;
  return {
    tresses: malle ? CHASSE.tresses[long] : avis ? systeme.tresseAuBout(compte, avis) : 0, prime: avis ? bleRecu(compte, systeme.primeDe(compte, avis)) : 0,
    xp: xpRecue(compte, bas(fois * xp * coef * (artisan.niveau / niveaux) * (1 + systeme.caracteristiques(artisan).carac.savoirFaire / 100) * ecart * k)),
    ble: bleRecu(compte, Math.floor(fois * ble / Math.max(1, tous.length))), arrivage,
    butin: [...rates.values()].map(({ rate, ...l }) => ({ ...l, chance: (1 - rate) * 100 })).sort((a, b) => Number(!!b.quete) - Number(!!a.quete) || b.chance - a.chance)
  };
}
/** « 60 % », « 1,6 % », « moins de 0,1 % ». */
export const texteTaux = (t: number): string => (t >= 99.5 ? 'sûr' : t < .1 ? '< 0,1 %' : `${(t >= 10 ? String(Math.round(t)) : t.toFixed(1).replace('.', ',').replace(',0', ''))} %`);
