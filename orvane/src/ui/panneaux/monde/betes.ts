// Les bêtes du bestiaire : où elles vivent, leurs vrais chiffres (demandés au combat) et leurs sorts en quelques mots.
import { nomEtat } from '../../../combat';
import type { Sort } from '../../../combat/interne';
import { acteurDeMonstre, groupeBoss, instancierMonstre } from '../../../combat/monstres';
import { D } from '../../../donnees';
import { jeu } from '../../../noyau/jeu';
import { nombre, pluriel } from '../../../noyau/textes';
import { systeme } from '../../../systeme';
import type { BossDef, Brique, MonstreDef } from '../../../types/contenu';
import { texteBonus } from '../../hud/mots';
import { estBoss, fr, nomElement } from './commun';
import { pays } from './geographie';

export type Bete = MonstreDef | BossDef;
export interface PageBetes { id: string; nom: string; niveaux: [number, number] | null; betes: MonstreDef[]; boss: BossDef[] }
export const SBIRES = 'sbires';

/** Les pages du bestiaire, dans l'ordre du voyage ; à la fin, les sbires que les Enseignes envoient partout. */
export function pagesDuBestiaire(): PageBetes[] {
  const boss = D.tout.boss, ids = new Set(boss.map(b => b.id)), monstres = D.tout.monstres.filter(m => !ids.has(m.id) && m.role !== 'boss'), page = (id: string, nom: string, niveaux: [number, number] | null, zone: string | null): PageBetes => {
    const z = zone && D.existe('zone', zone) ? D.zone(zone) : null, rang = (m: MonstreDef) => { const i = [...(z?.monstres ?? []), ...(z?.rares ?? [])].indexOf(m.id); return i < 0 ? 99 : i; };
    return { id, nom, niveaux, betes: monstres.filter(m => m.zone === zone).sort((a, b) => rang(a) - rang(b) || a.niveaux[0] - b.niveaux[0]), boss: boss.filter(b => b.zone === zone) };
  };
  return [...pays().map(p => page(p.id, fr(p.nom), p.niveaux, p.id)), page(SBIRES, 'Les sbires des Enseignes', null, null)].filter(p => p.betes.length + p.boss.length > 0);
}

export const connue = (id: string): boolean => jeu.charge && !!jeu.compte.bestiaire[id]?.vu;
export const vaincus = (id: string): number => (jeu.charge ? jeu.compte.bestiaire[id]?.vaincus ?? 0 : 0);

/** Les chiffres de combat d'un monstre à ce niveau ; ceux d'un boss, pour la brigade du moment. */
export function chiffres(m: Bete, niveau: number): { victuailles: number; cm: number; pas: number; rayon: number; sorts: Sort[] } | null {
  try {
    const nb = jeu.charge ? Math.max(1, systeme.brigade(jeu.compte).length) : 1, a = acteurDeMonstre(estBoss(m) ? groupeBoss(m, nb)[0]! : instancierMonstre(m, niveau, m.id), m.id, {});
    return { victuailles: a.victuaillesMax, cm: a.cmBase, pas: a.pasBase, rayon: a.carac.rayon, sorts: a.sorts };
  } catch { return null; }
}
/** Les gardes d'un boss pour la brigade du moment. */
export function gardes(b: BossDef): { id: string; n: number }[] {
  const nb = jeu.charge ? Math.max(1, systeme.brigade(jeu.compte).length) : 1;
  return b.gardes.map(g => ({ id: g.monstre, n: g.n[Math.min(4, nb) - 1] ?? 0 })).filter(g => g.n > 0 && D.existe('monstre', g.id));
}

// --- Les sorts, en peu de mots -----------------------------------------------------------------------------------------------

const plage = (a = 0, b = a): string => (a === b ? nombre(a) : `${nombre(a)} à ${nombre(b)}`);
const cases = (n = 1): string => pluriel(n, 'case');
const POSES: Record<string, string> = { nappe: 'pose une nappe', piege: 'cache un piège', fournee: 'pose une fournée qui éclate', graine: 'plante une graine', ustensile: 'pose un objet' };
const SI: Record<string, string> = {
  cibleBlessee: 'si tes Victuailles sont déjà bien entamées', dansLeDos: 'dans le dos', auContact: 'au contact', cibleAffinee: 'si tu portes l’état Affiné', mareeHaute: 'à marée haute', mareeBasse: 'à marée basse', cibleTombe: 'si sa cible tombe'
};
function dire(b: Brique, s: Sort): string[] {
  const duree = b.tours && b.tours > 0 ? ` (${pluriel(b.tours, 'tour')})` : '', dedans = () => (b.effets ?? []).flatMap(x => dire(x, s));
  switch (b.type) {
    case 'degats': { const e = b.element ?? s.element; return [b.min === undefined ? `frappe en ${nomElement(e)}` : `${plage(b.min, b.max)} dégâts${e === 'N' ? '' : ` ${/^[AEIOUÉ]/.test(nomElement(e)) ? 'd’' : 'de '}${nomElement(e)}`}`]; }
    case 'soin': return [b.min === undefined ? 'rend des Victuailles' : `rend ${plage(b.min, b.max)} Victuailles`];
    case 'bouclier': return [`bouclier${b.valeur ? ` de ${nombre(b.valeur)}` : ''}${duree}`];
    case 'pousse': return [`repousse de ${cases(b.cases)}`];
    case 'attire': case 'ramene': return [`attire de ${cases(b.cases)}`];
    case 'bond': return ['bondit'];
    case 'echange': return ['échange sa place avec toi'];
    case 'dans-le-dos': return ['passe dans ton dos'];
    case 'etat': return [`${nomEtat[b.etat!]}${(b.couches ?? 1) > 1 ? ` × ${b.couches}` : ''}${duree}`];
    case 'retire': return [`retire ${b.n ?? 1} ${b.quoi === 'cm' ? 'CM' : 'Pas'}`];
    case 'bonus': return [`${texteBonus(b.carac!, b.valeur ?? 0)}${b.qui === 'allies' ? ' à ses amis' : ''}${duree}`];
    case 'gainCM': return [`gagne ${b.n ?? 1} CM`];
    case 'entame': return ['entame tes Victuailles'];
    case 'rebond': return [`rebondit ${b.fois ?? 1} fois`];
    case 'renforce': return ['se renforce'];
    case 'si': { const d = dedans(); return d.length ? [`${d.join(', ')} ${SI[b.condition ?? ''] ?? 'parfois'}`] : []; }
    case 'pose': { const d = dedans(); return [`${POSES[b.quoi ?? ''] ?? 'pose un objet'}${d.length ? ` : ${d.join(', ')}` : ''}`]; }
    case 'invoque': return [`appelle ${b.commis?.nom ?? 'du renfort'}`];
    case 'vole': return [b.quoi === 'victuailles' ? 'se nourrit des dégâts' : `vole ${b.n ?? 1} ${b.quoi === 'cm' ? 'CM' : 'Pas'}`];
    case 'dissipe': return ['efface les bonus'];
  }
}
/** « 36 à 44 dégâts de Terroir, repousse de 2 cases ». */
export const effetsDuSort = (s: Sort): string => { const t = [...new Set(s.effets.flatMap(b => dire(b, s)))].join(', '); return fr(t.charAt(0).toUpperCase() + t.slice(1)); };
/** Où et quand : « au contact », « Rayon 2 à 5 », « en zone », « un tour sur 3 ». */
export function regleDuSort(s: Sort): string {
  const { min, max } = s.rayon, l = [s.cible === 'soi' || max === 0 ? 'sur lui' : max === 1 ? 'au contact' : `Rayon ${min === max ? max : `${min} à ${max}`}`];
  if (s.zone.forme === 'terrain') l.push('tout le terrain'); else if (s.zone.forme !== 'case') l.push('en zone');
  if (s.relance > 1) l.push(`un tour sur ${s.relance}`);
  if (s.relanceInitiale) l.push(`pas avant son tour ${s.relanceInitiale + 1}`);
  return fr(l.join(', '));
}
