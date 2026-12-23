// Petites pièces communes aux panneaux de l'artisan.
import type { Resultat } from '../../../types/api';
import { message } from '../../../noyau/bus';
import { ajouter, h, type Enfant } from '../../dom';
import { fr, prix } from '../../composants';
import type { Contexte } from '../../panneaux';

/** L'état du panneau, avec ses valeurs de départ : il se garde d'un rendu à l'autre. */
export function etatDe<T extends object>(c: { etat: Record<string, unknown> }, depart: T): T {
  for (const [k, v] of Object.entries(depart)) if (!(k in c.etat)) c.etat[k] = v;
  return c.etat as T;
}
/** Dit ce qu'une action a donné : la raison d'un refus, ou la réussite. */
export function dire(r: Resultat, reussite?: string): boolean {
  if (!r.ok) message(r.raison ?? 'Ce n’est pas possible pour le moment.', 'refus');
  else if (reussite) message(fr(reussite), 'succes');
  return r.ok;
}

/** Une longue liste, dessinée par lots à mesure qu'on descend. Le nombre de lots montrés se garde entre deux rendus (`etat.montres`). */
export function parLots<T>(c: Pick<Contexte<unknown>, 'corps' | 'etat' | 'quitter'>, hote: HTMLElement, liste: readonly T[], dessiner: (x: T) => Enfant, lot = 72): void {
  let n = Math.max(lot, Number(c.etat.montres) || 0);
  ajouter(hote, liste.slice(0, n).map(dessiner));
  if (liste.length <= n) return;
  const fin = h('div.fin-de-lot', { 'aria-hidden': 'true' });
  hote.append(fin);
  const oeil = new IntersectionObserver(vus => {
    if (!vus.some(v => v.isIntersecting)) return;
    ajouter(hote, liste.slice(n, n + lot).map(dessiner));
    c.etat.montres = n += lot;
    oeil.disconnect();
    if (n < liste.length) { hote.append(fin); oeil.observe(fin); } else fin.remove();
  }, { root: c.corps, rootMargin: '500px' });
  oeil.observe(fin);
  c.quitter(() => oeil.disconnect());
}

/** Liste déroulante du téléphone (tri, niveau…). */
export const choix = <T extends string>(etiquette: string, liste: readonly (readonly [T, string])[], actif: T, changer: (v: T) => void, cle = 'choix'): HTMLElement =>
  h('label.choix', null, h('span.lu', null, etiquette), h('select', { data: { cle }, onchange: (e: Event) => changer((e.target as HTMLSelectElement).value as T) },
    liste.map(([v, t]) => h('option', { value: v, selected: v === actif }, t))));

/** Le Blé qu'on a sur soi. */
export const bourse = (n: number, titre = 'Ton Blé'): HTMLElement => h('span.bourse', { title: titre }, h('span.lu', null, `${titre} : `), prix(n));

/** Appui simple, ou répété tant qu'on garde le doigt dessus, de plus en plus vite : `agir` reçoit le pas et dit s'il reste à faire. */
export function repeter(b: HTMLElement, agir: (pas: number) => boolean): void {
  let attente = 0, suite = 0, repete = false;
  const stop = () => { clearTimeout(attente); clearInterval(suite); removeEventListener('pointerup', stop); removeEventListener('pointercancel', stop); };
  b.addEventListener('pointerdown', e => {
    if (e.button > 0) return;
    stop();
    repete = false;
    // Sur la fenêtre : le bouton peut être redessiné pendant qu'on le tient.
    addEventListener('pointerup', stop); addEventListener('pointercancel', stop);
    attente = window.setTimeout(() => {
      let n = 0;
      repete = true;
      suite = window.setInterval(() => { n++; if (!agir(n > 26 ? 10 : n > 12 ? 5 : 1)) stop(); }, 90);
    }, 420);
  });
  b.addEventListener('contextmenu', e => e.preventDefault());
  // Le clic qui suit un appui gardé a déjà agi ; celui du clavier (detail 0) agit toujours.
  b.addEventListener('click', e => { if (!repete || e.detail === 0) agir(1); repete = false; });
}
/** Garde la hauteur de défilement d'une colonne d'un rendu à l'autre. */
export function garderDefilement(c: { etat: Record<string, unknown> }, e: HTMLElement, cle: string): void {
  e.addEventListener('scroll', () => { c.etat[cle] = e.scrollTop; }, { passive: true });
  e.scrollTop = Number(c.etat[cle]) || 0;
}
/** Y a-t-il la place pour deux colonnes ? Le panneau se redessine quand la réponse change (téléphone qui tourne, fenêtre étirée). */
export function deuxColonnes(c: Pick<Contexte<unknown>, 'corps' | 'quitter' | 'rafraichir'>, mini = 660): boolean {
  c.corps.classList.add('corps--deux');
  const large = c.corps.clientWidth >= mini, oeil = new ResizeObserver(() => { if (c.corps.clientWidth && c.corps.clientWidth >= mini !== large) c.rafraichir(); });
  oeil.observe(c.corps);
  c.quitter(() => oeil.disconnect());
  return large;
}
