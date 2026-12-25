// De quoi écrire l'interface sans bibliothèque : h('div.carte', { onclick }, 'texte', enfant, …). Tout texte y prend sa typographie : personne n'a à y penser.
import { fr } from './base/francais';

export type Enfant = Node | string | number | null | undefined | false | Enfant[];
type Valeur = string | number | boolean | null | undefined | ((e: never) => void) | Record<string, string | number | boolean | null | undefined>;
export type Attributs = Record<string, Valeur>;

/** Crée un élément. `tag` accepte des classes : 'button.bouton.bouton--principal'. Les clés « on… » posent des écouteurs. */
export function h<K extends keyof HTMLElementTagNameMap>(tag: K, attrs?: Attributs | null, ...enfants: Enfant[]): HTMLElementTagNameMap[K];
export function h(tag: string, attrs?: Attributs | null, ...enfants: Enfant[]): HTMLElement;
export function h(tag: string, attrs?: Attributs | null, ...enfants: Enfant[]): HTMLElement {
  const [nom, ...classes] = tag.split('.'), e = document.createElement(nom || 'div');
  if (classes.length) e.className = classes.join(' ');
  for (const [k, v] of Object.entries(attrs ?? {})) {
    if (v === null || v === undefined || v === false) continue;
    if (k === 'class') e.className = `${e.className} ${String(v)}`.trim();
    else if (k === 'data') for (const [d, x] of Object.entries(v as Record<string, unknown>)) { if (x !== null && x !== undefined && x !== false) e.dataset[d] = String(x); }
    else if (k === 'style' && typeof v === 'object') for (const [p, x] of Object.entries(v)) { if (x !== null && x !== undefined) e.style.setProperty(p, String(x)); }
    else if (k.startsWith('on') && typeof v === 'function') e.addEventListener(k.slice(2), v as unknown as EventListener);
    else if (v === true) e.setAttribute(k, '');
    else e.setAttribute(k, String(v));
  }
  ajouter(e, enfants);
  return e;
}

export function ajouter(e: Element, enfants: Enfant | Enfant[]): void {
  for (const c of Array.isArray(enfants) ? enfants : [enfants]) {
    if (c === null || c === undefined || c === false) continue;
    if (Array.isArray(c)) ajouter(e, c);
    else if (c instanceof Node) e.append(c);
    else { const t = String(c); e.append(/[ ']/.test(t) ? fr(t) : t); }
  }
}
export function vider(e: Element): void { e.replaceChildren(); }
export function remplacer(e: Element, ...enfants: Enfant[]): void { vider(e); ajouter(e, enfants); }

/** Appui long ou clic droit (fiches détaillées), sans gêner le clic simple. */
export function appuiLong(e: HTMLElement, f: () => void, delai = 420): void {
  let t = 0, fait = false;
  const stop = () => { clearTimeout(t); };
  e.addEventListener('pointerdown', () => { fait = false; stop(); t = window.setTimeout(() => { fait = true; f(); }, delai); });
  for (const n of ['pointerup', 'pointerleave', 'pointercancel'] as const) e.addEventListener(n, stop);
  e.addEventListener('contextmenu', ev => { ev.preventDefault(); stop(); if (!fait) { fait = true; f(); } });
  e.addEventListener('click', ev => { if (fait) { ev.stopImmediatePropagation(); ev.preventDefault(); fait = false; } }, true);
}

export const mouvementReduit = (): boolean => document.documentElement.classList.contains('calme');
