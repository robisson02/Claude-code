// Lit donnees/ et docs/casting/ sur le disque pour les outils. Un JSON cassé devient une Error : à chaque outil de le dire.
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { join, relative } from 'node:path';
import { accueillir, bossSecretsDuFichier, fichesDuFichier, type BossSecretCasting, type Casting } from './casting';
import { DONNEES, RACINE } from './json';

const CASTING = join(RACINE, 'docs', 'casting');

/** JSON.parse avec un message français et la ligne en cause. */
export function analyserJson(brut: string): unknown {
  try { return JSON.parse(brut); }
  catch (e) {
    const m = (e as Error).message, position = Number(/position (\d+)/.exec(m)?.[1] ?? NaN);
    const avant = Number.isFinite(position) ? brut.slice(0, position) : null, ligne = avant === null ? null : avant.split('\n').length;
    const autour = avant === null ? '' : ` : « …${brut.slice(Math.max(0, position - 30), position + 20).replace(/\s+/g, ' ')}… »`;
    return new Error(ligne ? `erreur à la ligne ${ligne}${autour}` : m);
  }
}
const lire = (chemin: string): unknown => analyserJson(readFileSync(chemin, 'utf8'));

/** Tous les JSON sous un dossier, rangés par chemin relatif à `base`. */
export function lireDossier(dossier: string, base = dossier): Record<string, unknown> {
  const l: Record<string, unknown> = {};
  if (!existsSync(dossier)) return l;
  for (const e of readdirSync(dossier, { withFileTypes: true }).sort((a, b) => a.name.localeCompare(b.name))) {
    const p = join(dossier, e.name);
    if (e.isDirectory()) Object.assign(l, lireDossier(p, base));
    else if (e.name.endsWith('.json')) l[relative(base, p).replace(/\\/g, '/')] = lire(p);
  }
  return l;
}
/** Le contenu du jeu : communs/, sorts/, zones/ (chemins relatifs à donnees/). */
export const lireDonnees = (): Record<string, unknown> => Object.fromEntries(Object.entries(lireDossier(DONNEES)).filter(([k]) => !k.startsWith('fiches/')));
export const lireFiches = (): Record<string, unknown> => lireDossier(join(DONNEES, 'fiches'), DONNEES);

/** Fiches de docs/casting/ lisibles, et celles qui ne le sont pas (une autre équipe les écrit peut-être en ce moment). */
export function lireCastings(): { fiches: Casting[]; illisibles: { fichier: string; erreur: string }[] } {
  const fiches: Casting[] = [], secrets: BossSecretCasting[] = [], illisibles: { fichier: string; erreur: string }[] = [];
  for (const [nom, v] of Object.entries(lireDossier(CASTING))) {
    const l = v instanceof Error ? [] : fichesDuFichier(nom, v), s = v instanceof Error ? [] : bossSecretsDuFichier(nom, v);
    secrets.push(...s);
    if (l.length || s.length) fiches.push(...l); else illisibles.push({ fichier: `docs/casting/${nom}`, erreur: v instanceof Error ? v.message : 'il manque le champ « zone »' });
  }
  return { fiches: fiches.map(k => accueillir(k, secrets.find(b => b.pays === k.zone))), illisibles };
}

/** Toutes les images peintes, avec leur atlas. */
export function imagesPeintes(): [string, string][] {
  const p = join(RACINE, 'src', 'rendu', 'atlas.json');
  return existsSync(p) ? Object.entries(lire(p) as Record<string, { i: Record<string, unknown> }>).flatMap(([atlas, a]) => Object.keys(a.i).map((i): [string, string] => [i, atlas])) : [];
}

/** Décors et sols communs déjà dessinés : art/listes et public/ressources. */
export function dessinsCommuns(): string[] {
  const l: string[] = [], liste = join(RACINE, 'art', 'listes', 'decors-communs.json');
  if (existsSync(liste)) { const v = lire(liste); if (Array.isArray(v)) for (const p of v as { cases?: { nom?: string }[] }[]) for (const c of p.cases ?? []) if (c.nom) l.push(c.nom); }
  for (const d of ['sols', 'textures']) {
    const p = join(RACINE, 'public', 'ressources', d);
    if (existsSync(p)) l.push(...readdirSync(p).map(f => f.replace(/\.\w+$/, '')));
  }
  return l;
}
