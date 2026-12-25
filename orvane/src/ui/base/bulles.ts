// Les bulles d'aide : une petite ardoise près de ce qu'elle explique. Un toucher, un défilement ou Échap la referme.
import { h, type Enfant } from '../dom';
import { couche } from './couches';

let bulle: HTMLElement | null = null;
/** L'élément survolé qui a ouvert la bulle, et de quoi la réécrire. */
let source: { e: HTMLElement; contenu: () => Enfant } | null = null;
const MARGE = 8;

export function fermerBulle(): boolean {
  if (!bulle) return false;
  bulle.remove();
  bulle = source = null;
  for (const n of ['pointerdown', 'wheel', 'resize'] as const) removeEventListener(n, fermerBulle, true);
  removeEventListener('keydown', echap, true);
  return true;
}
function echap(e: KeyboardEvent): void { if (e.key === 'Escape') { e.stopImmediatePropagation(); fermerBulle(); } }

/** Montre une bulle contre `ancre` : au-dessus si la place le permet, sinon dessous. */
export function montrerBulle(ancre: Element, contenu: Enfant): void {
  fermerBulle();
  const b = (bulle = h('div.bulle', { role: 'tooltip' }, contenu)), hote = couche('annonces');
  hote.append(b);
  const cadre = hote.parentElement!.getBoundingClientRect(), a = ancre.getBoundingClientRect(), l = b.offsetWidth, t = b.offsetHeight;
  const milieu = a.left + a.width / 2 - cadre.left, x = Math.max(MARGE, Math.min(cadre.width - l - MARGE, milieu - l / 2)), dessus = a.top - cadre.top - t - 10;
  b.classList.toggle('bulle--dessous', dessus < MARGE);
  b.style.left = `${x}px`;
  b.style.top = `${dessus < MARGE ? Math.min(cadre.height - t - MARGE, a.bottom - cadre.top + 10) : dessus}px`;
  b.style.setProperty('--pointe', `${Math.max(14, Math.min(l - 14, milieu - x))}px`);
  // Pas tout de suite : le toucher qui l'ouvre ne doit pas la refermer.
  setTimeout(() => {
    if (bulle !== b) return;
    for (const n of ['pointerdown', 'wheel', 'resize'] as const) addEventListener(n, fermerBulle, true);
    addEventListener('keydown', echap, true);
  });
}

/** Ce que la bulle ouverte explique vient de changer (un tour commence, la barre est redessinée) : elle se réécrit, ou se ferme. */
export function rafraichirBulle(): void {
  if (!bulle || !source) return;
  const s = source, avant = bulle.textContent;
  if (!s.e.isConnected) { fermerBulle(); return; }
  if (h('div', null, s.contenu()).textContent === avant) return;
  montrerBulle(s.e, s.contenu());
  source = s;
}

/** Explique `e` au survol de la souris et quand le clavier s'y pose. Au doigt, on garde l'appui long pour les fiches. */
export function infobulle(e: HTMLElement, contenu: () => Enfant): void {
  let t = 0;
  const montrer = () => { if (e.isConnected) { montrerBulle(e, contenu()); source = { e, contenu }; } }, cacher = () => { clearTimeout(t); fermerBulle(); };
  e.addEventListener('pointerenter', ev => { if (ev.pointerType === 'mouse') t = window.setTimeout(montrer, 380); });
  e.addEventListener('pointerleave', ev => { if (ev.pointerType === 'mouse') cacher(); });
  e.addEventListener('pointerdown', () => clearTimeout(t));
  e.addEventListener('focus', () => { if (e.matches(':focus-visible')) montrer(); });
  e.addEventListener('blur', cacher);
}

/** Le petit « ? » à côté d'un titre : on le touche, il explique. */
export function aide(contenu: Enfant, etiquette = 'Explication'): HTMLElement {
  const b = h('button.aide', { type: 'button', 'aria-label': etiquette, onclick: () => montrerBulle(b, contenu) }, '?');
  return b;
}
