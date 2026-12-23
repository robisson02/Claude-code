// Petite langue pour décrire la forme d'un JSON : champs obligatoires, facultatifs, types, listes fermées.
import { suggestion, type Code } from './rapport';

export type Signaler = (code: Code, chemin: string, message: string, correction: string) => void;
export type Forme = (v: unknown, chemin: string, pb: Signaler) => void;

const dire = (v: unknown): string => {
  const t = JSON.stringify(v);
  return t === undefined ? 'rien' : t.length > 60 ? t.slice(0, 57) + '…' : t;
};

export const texte = (o: { vide?: boolean } = {}): Forme => (v, c, pb) => {
  if (typeof v !== 'string') pb('format', c, `un texte est attendu, pas ${dire(v)}`, 'Mets la valeur entre guillemets.');
  else if (!o.vide && !v.trim()) pb('format', c, 'le texte est vide', 'Écris-le, ou retire le champ s\'il est facultatif.');
};

export const nombre = (o: { min?: number; max?: number; entier?: boolean } = {}): Forme => (v, c, pb) => {
  if (typeof v !== 'number' || !Number.isFinite(v)) { pb('format', c, `un nombre est attendu, pas ${dire(v)}`, 'Écris un nombre sans guillemets.'); return; }
  if (o.entier && !Number.isInteger(v)) pb('format', c, `${v} n'est pas un nombre entier`, 'Arrondis-le.');
  if (o.min !== undefined && v < o.min) pb('format', c, `${v} est trop petit (${o.min} au moins)`, `Mets ${o.min} ou plus.`);
  if (o.max !== undefined && v > o.max) pb('format', c, `${v} est trop grand (${o.max} au plus)`, `Mets ${o.max} ou moins.`);
};
export const entier = (min?: number, max?: number): Forme => nombre({ min, max, entier: true });

export const booleen: Forme = (v, c, pb) => {
  if (typeof v !== 'boolean') pb('format', c, `true ou false est attendu, pas ${dire(v)}`, 'Écris true ou false, sans guillemets.');
};

export const parmi = (liste: readonly string[], quoi = 'valeur', code: Code = 'format'): Forme => (v, c, pb) => {
  if (typeof v === 'string' && liste.includes(v)) return;
  pb(code, c, `${quoi} inconnue : ${dire(v)}`,
    (typeof v === 'string' ? suggestion(v, liste).trim() + ' ' : '') + `Valeurs permises : ${liste.length > 24 ? liste.slice(0, 24).join(', ') + '…' : liste.join(', ')}.`);
};
export const exactement = (valeur: string): Forme => parmi([valeur]);

const ID = /^[a-z0-9]+(-[a-z0-9]+)*$/;
/** Minuscules sans accents, tirets ; `points` : un ou plusieurs points permis (« zone.carte », « recette.objet »). */
export const identifiant = (o: { points?: boolean } = {}): Forme => (v, c, pb) => {
  if (typeof v !== 'string' || !v) { pb('id', c, `un identifiant est attendu, pas ${dire(v)}`, 'Écris un identifiant en minuscules, avec des tirets.'); return; }
  const morceaux = o.points ? v.split('.') : [v];
  if (morceaux.every(m => ID.test(m))) return;
  pb('id', c, `« ${v} » n'est pas un identifiant correct`, `Minuscules sans accents ni apostrophes, tirets entre les mots${o.points ? ', un point entre les parties' : ''} : « ${slug(v, o.points)} ».`);
};

export function slug(nom: string, points = false): string {
  return String(nom || '').toLowerCase().replace(/œ/g, 'oe').replace(/æ/g, 'ae').normalize('NFD').replace(/[\u0300-\u036f]/g, '')
    .replace(points ? /[^a-z0-9.]+/g : /[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '');
}

export const couleur: Forme = (v, c, pb) => {
  if (typeof v !== 'string' || !/^#[0-9a-fA-F]{6}$/.test(v)) pb('format', c, `couleur illisible : ${dire(v)}`, 'Écris-la sur six chiffres : « #C5A572 ».');
};

export const liste = (element: Forme, o: { min?: number; max?: number } = {}): Forme => (v, c, pb) => {
  if (!Array.isArray(v)) { pb('format', c, `une liste est attendue, pas ${dire(v)}`, 'Mets les valeurs entre crochets.'); return; }
  if (o.min !== undefined && v.length < o.min) pb('format', c, `${v.length} élément(s), il en faut au moins ${o.min}`, 'Complète la liste.');
  if (o.max !== undefined && v.length > o.max) pb('format', c, `${v.length} éléments, ${o.max} au plus`, 'Raccourcis la liste.');
  v.forEach((x, i) => element(x, `${c}[${i}]`, pb));
};

/** [min, max], min ≤ max. */
export const plage = (min?: number, max?: number, tousEntiers = true): Forme => (v, c, pb) => {
  if (!Array.isArray(v) || v.length !== 2 || v.some(x => typeof x !== 'number' || !Number.isFinite(x))) {
    pb('format', c, `une fourchette [min, max] est attendue, pas ${dire(v)}`, 'Écris deux nombres entre crochets.');
    return;
  }
  const [a, b] = v as [number, number];
  if (a > b) pb('format', c, `la fourchette est à l'envers : ${dire(v)}`, `Écris [${b}, ${a}].`);
  if (tousEntiers && (!Number.isInteger(a) || !Number.isInteger(b))) pb('format', c, `${dire(v)} : des nombres entiers sont attendus`, 'Arrondis.');
  if (min !== undefined && a < min) pb('format', c, `${a} est trop petit (${min} au moins)`, `Commence à ${min} ou plus.`);
  if (max !== undefined && b > max) pb('format', c, `${b} est trop grand (${max} au plus)`, `Finis à ${max} ou moins.`);
};
export const case_: Forme = (v, c, pb) => {
  if (!Array.isArray(v) || v.length !== 2 || v.some(x => !Number.isInteger(x) || (x as number) < 0)) pb('format', c, `une case [x, y] est attendue, pas ${dire(v)}`, 'Deux nombres entiers, à partir de 0.');
};

export const ouNul = (f: Forme): Forme => (v, c, pb) => { if (v !== null) f(v, c, pb); };

type Champs = Record<string, Forme>;
export function objet(obligatoires: Champs, facultatifs: Champs = {}): Forme {
  const noms = [...Object.keys(obligatoires), ...Object.keys(facultatifs)];
  return (v, c, pb) => {
    if (!v || typeof v !== 'object' || Array.isArray(v)) { pb('format', c, `un objet { … } est attendu, pas ${dire(v)}`, `Champs : ${noms.join(', ')}.`); return; }
    const o = v as Record<string, unknown>, sous = (k: string) => (c ? `${c}.${k}` : k);
    for (const k of Object.keys(obligatoires)) {
      if (o[k] === undefined) pb('champ-manquant', sous(k), `il manque le champ « ${k} »`, `Ajoute « ${k} » (voir src/types/contenu.ts).`);
      else obligatoires[k]!(o[k], sous(k), pb);
    }
    for (const k of Object.keys(o)) {
      if (k in obligatoires) continue;
      if (k in facultatifs) { if (o[k] !== undefined) facultatifs[k]!(o[k], sous(k), pb); continue; }
      const manquants = noms.filter(n => o[n] === undefined);
      pb('champ-inconnu', sous(k), `le champ « ${k} » n'existe pas`, (suggestion(k, manquants).trim() || 'Retire-le.') + ` Champs permis : ${noms.join(', ')}.`);
    }
  };
}

/** Table { clé: valeur } : `cles` est la liste fermée des clés, ou une expression. */
export const table = (cles: readonly string[] | RegExp, valeur: Forme, quoi = 'clé'): Forme => (v, c, pb) => {
  if (!v || typeof v !== 'object' || Array.isArray(v)) { pb('format', c, `un objet { … } est attendu, pas ${dire(v)}`, 'Écris { "clé": valeur }.'); return; }
  for (const [k, x] of Object.entries(v)) {
    if (x === undefined) continue;
    const ok = cles instanceof RegExp ? cles.test(k) : cles.includes(k);
    if (!ok) pb('champ-inconnu', c ? `${c}.${k}` : k, `${quoi} inconnue : « ${k} »`, cles instanceof RegExp ? 'Vérifie son orthographe.' : (suggestion(k, cles).trim() + ` Permises : ${cles.join(', ')}.`).trim());
    else valeur(x, c ? `${c}.${k}` : k, pb);
  }
};

/** Objets d'une même famille distingués par leur champ `type`. */
export function selonType(formes: Record<string, Forme>, champ = 'type'): Forme {
  const types = Object.keys(formes);
  return (v, c, pb) => {
    const t = (v as Record<string, unknown> | null)?.[champ];
    if (typeof t !== 'string' || !formes[t]) {
      pb('format', c ? `${c}.${champ}` : champ, `« ${champ} » inconnu : ${dire(t)}`, (typeof t === 'string' ? suggestion(t, types).trim() + ' ' : '') + `Permis : ${types.join(', ')}.`);
      return;
    }
    formes[t]!(v, c, pb);
  };
}
