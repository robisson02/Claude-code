// Une brigade de référence, au niveau voulu : l'équipement ordinaire de la courbe EQUIPEMENT et les vrais sorts de donnees/.
// De quoi essayer et mesurer un boss (voir src/combat/boss/GUIDE.md).
import { readFileSync } from 'node:fs';
import { combat, coutAffinite, mainsNues } from '../../src/combat';
import { CONST } from '../../src/combat/constantes';
import { E, type Etat } from '../../src/combat/interne';
import type { CarteCombat, OptionsCombat } from '../../src/combat/types';
import type { ClasseId, Element } from '../../src/types/commun';
import type { BossDef, Brique, Courbes, SortDef } from '../../src/types/contenu';
import { chargerDisque } from '../../outils/charge-disque';
import type { Contenu } from '../../src/donnees/charge';
import { artisan, chemin, grille, jouer, type ArtisanBrut } from './fiches';
import { mecaniquesConnues } from '../../src/combat/boss';
import { tousLesBossSeuls } from '../../outils/montage/boss-seul';
import * as essai from './fiches-boss';

const lire = <T>(relatif: string): T => JSON.parse(readFileSync(chemin(relatif), 'utf8')) as T;
const courbes = lire<Courbes>('donnees/communs/courbes.json');
type Paire = { base: SortDef; declinaison: SortDef };
const grimoires: Partial<Record<ClasseId, Paire[]>> = {};
const grimoire = (c: ClasseId): Paire[] => (grimoires[c] ??= lire<Paire[]>('donnees/sorts/' + c + '.json'));

/** Tout donnees/, avec les boss de docs/boss/, puis les fiches d'essai de fiches-boss.ts. */
export function toutInstaller(): Contenu {
  const c = chargerDisque();
  for (const [id, s] of tousLesBossSeuls([...c.monstres.values()].filter(m => m.role === 'sbire'), mecaniquesConnues())) {
    if (s.carnet.fautes.length || !s.boss) { console.warn(s.carnet.fautes.map(r => 'docs/boss/' + id + '.json › ' + r.champ + ' : ' + r.message + '. ' + r.correction).join('\n')); continue; }
    // docs/boss/ est la source : la zone montée dans donnees/ peut dater, ou n'avoir encore qu'un boss provisoire. Les doublures, elles, s'effacent.
    c.boss.set(id, s.boss);
    for (const m of s.monstres) if (m.texte !== 'Doublure.' || !c.monstres.has(m.id)) c.monstres.set(m.id, m);
  }
  for (const f of Object.values(essai)) {
    if (f.role === 'boss') { if (!c.boss.has(f.id)) c.boss.set(f.id, f as BossDef); } else if (!c.monstres.has(f.id)) c.monstres.set(f.id, f);
  }
  return c;
}

const ELEMENT: Record<ClasseId, Element> = {
  bouchevalier: 'F', fromagicien: 'T', merlanceur: 'S', patissorcier: 'E', levainqueur: 'T', traitreur: 'C', legumancien: 'E', pateladin: 'E'
};
const frappeEn = (effets: Brique[], defaut: string, el: Element): boolean => effets.some(b => (b.type === 'degats' && (b.element ?? defaut) === el) || (!!b.effets && frappeEn(b.effets, defaut, el)));

/** Un artisan ordinaire de ce niveau : un élément joué, un tiers des points en Victuailles. */
export function artisanType(classe: ClasseId, niveau: number, o: Partial<ArtisanBrut> = {}): ArtisanBrut {
  const el = ELEMENT[classe], eq = courbes.EQUIPEMENT[niveau]!, points = CONST.CAPITAL_PAR_NIVEAU * (niveau - 1);
  let n = 0;
  while (coutAffinite(n + 1) <= points * 2 / 3) n++;
  const sorts = grimoire(classe).map(p => (!frappeEn(p.base.effets, p.base.element, el) && frappeEn(p.declinaison.effets, p.declinaison.element, el) ? p.declinaison : p.base)).filter(s => s.niveau <= niveau);
  return {
    id: classe, nom: classe, classe, niveau, controle: 'ia', affinites: { [el]: n }, capital: { victuailles: points - coutAffinite(n) }, sorts: [mainsNues(niveau), ...sorts],
    equipement: { affinites: { [el]: eq.affinite }, victuailles: eq.victuailles, levure: eq.levure, cm: eq.cm, pas: eq.pas, rideau: eq.rideau, fauxFuyant: eq.rideau }, ...o
  };
}
/** 1 à 4 artisans : un bouchevalier, puis un fromagicien, un merlanceur, un pâtissorcier. */
export const brigade = (n: number, niveau: number, o: Partial<ArtisanBrut> = {}): ArtisanBrut[] =>
  (['bouchevalier', 'fromagicien', 'merlanceur', 'patissorcier'] as const).slice(0, n).map(c => artisanType(c, niveau, o));

/** Une salle de boss simple : 18 × 18, six murets, la brigade au sud et le boss au nord. */
export const salle = (): CarteCombat => {
  const lignes = grille(18, 18).map((l, y) => [...l].map((ch, x) => ([[4, 5], [13, 5], [8, 8], [9, 11], [4, 12], [13, 12]].some(k => k[0] === x && k[1] === y) ? '#' : ch)).join(''));
  const rang = (y: number) => [5, 6, 7, 8, 9, 10, 11, 12].map(x => [x, y] as [number, number]);
  return { nom: 'Salle d\'essai', lignes, departs: [{ artisans: rang(15), monstres: [[8, 4], [10, 4], [6, 3], [11, 3], [7, 2], [9, 2], [5, 4], [12, 4]] }] };
};

export interface EssaiBoss { graine?: number | string; niveau?: number; controle?: 'joueur' | 'ia'; carte?: CarteCombat; difficulte?: number; options?: OptionsCombat['options']; commencer?: boolean; brigade?: ArtisanBrut[] }
/** Le combat du boss avec `n` artisans de son niveau, gardes et adaptation compris. */
export function combatDeBoss(boss: BossDef, n: number, o: EssaiBoss = {}): Etat {
  const e = E(combat.creerCombat({
    carte: o.carte ?? salle(), graine: o.graine ?? 1, boss: boss.mecanique, artisans: (o.brigade ?? brigade(n, o.niveau ?? boss.niveaux[1], { controle: o.controle ?? 'ia' })).map(artisan),
    monstres: combat.groupeBoss(boss, n, o.difficulte ? { difficulte: o.difficulte } : {}), options: { donjon: true, commande: 'aucune', ...o.options }
  }));
  if (o.commencer !== false) { const r = combat.commencer(e as never); if (!r.ok) throw new Error(r.raison); }
  return e;
}
export interface Mesure { victoires: number; manches: number; reste: number; avertissements: string[] }
/** Joue `combats` combats par l'IA : part de victoires, manches et Victuailles restantes en moyenne. À garder court (20 à 40 combats). */
export function mesurer(boss: BossDef, n: number, combats: number, o: EssaiBoss = {}): Mesure {
  let victoires = 0, manches = 0, reste = 0;
  const avertissements = new Set<string>();
  for (let g = 1; g <= combats; g++) {
    const e = combatDeBoss(boss, n, { ...o, graine: 'mesure-' + g });
    jouer(e, { tours: 4000 });
    e.avertissements.forEach(a => avertissements.add(a));
    manches += e.manche;
    if (e.resultat!.vainqueur !== 'artisans') continue;
    victoires++;
    const A = e.combattants.filter(c => c.genre === 'artisan');
    reste += A.reduce((s, c) => s + (c.vivant ? c.victuailles : 0) / c.victuaillesMax, 0) / A.length;
  }
  return { victoires: victoires / combats, manches: manches / combats, reste: victoires ? reste / victoires : 0, avertissements: [...avertissements] };
}
