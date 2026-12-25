// Petites pièces communes aux panneaux de l'artisan.
import { son, type NomEffet } from '../../../audio';
import type { Resultat } from '../../../types/api';
import type { ObjetDef } from '../../../types/contenu';
import { monde } from '../../../monde';
import { message } from '../../../noyau/bus';
import { jeu } from '../../../noyau/jeu';
import { nombre } from '../../../noyau/textes';
import { iconeUi } from '../../../rendu/icones';
import { ajouter, h, remplacer, type Enfant } from '../../dom';
import { fr, prix, quantite } from '../../composants';
import type { Contexte } from '../../panneaux';

/** Y a-t-il un établi sur cette carte ? Ailleurs, le carnet se lit, mais on n'y fabrique rien. */
export const aLEtabli = (): boolean => !!monde.etabli(jeu.artisan.position.carte);

/** L'état du panneau, avec ses valeurs de départ : il se garde d'un rendu à l'autre. */
export function etatDe<T extends object>(c: { etat: Record<string, unknown> }, depart: T): T {
  for (const [k, v] of Object.entries(depart)) if (!(k in c.etat)) c.etat[k] = v;
  return c.etat as T;
}
/** Dit ce qu'une action a donné : la raison d'un refus, ou la réussite, avec le bruit qui lui va. */
export function dire(r: Resultat, reussite?: string, bruit: NomEffet | null = null): boolean {
  if (!r.ok) message(fr(r.raison ?? 'Ce n’est pas possible pour le moment.'), 'refus');
  else { son.jouer(bruit); if (reussite) message(fr(reussite), 'succes'); }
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

/** Le Blé qu'on a sur soi, ou ce qui sert de monnaie à ce marchand. */
export const bourse = (n: number, titre = 'Ton Blé', monnaie?: ObjetDef): HTMLElement => h('span.bourse', { title: titre }, h('span.lu', null, `${titre} : `), prix(n, { monnaie }));

// Un champ se valide quand on le quitte, souvent en touchant déjà un bouton : on laisse ce toucher aboutir avant de redessiner, sinon il se perd.
let appuye = false;
for (const [n, v] of [['pointerdown', true], ['pointerup', false], ['pointercancel', false]] as const) addEventListener(n, () => { appuye = v; }, true);
const apresToucher = (f: () => void): void => { if (appuye) addEventListener('pointerup', () => setTimeout(f), { once: true, capture: true }); else setTimeout(f); };

/** `poser` retient la valeur, `suivre` met à jour ce qui en dépend pendant la frappe, `redessiner` refait le tout une fois la valeur validée. */
interface Saisie { cle: string; poser: (n: number) => void; suivre?: () => void; redessiner: () => void }
/** Le compteur commun, qui suit la frappe. */
export function compter(valeur: number, max: number, o: Saisie): HTMLElement {
  const q = quantite(valeur, max, n => { o.poser(n); apresToucher(o.redessiner); }, { cle: o.cle });
  q.querySelector('input')!.addEventListener('input', e => { o.poser(Math.max(1, Math.min(max, Math.round(Number((e.target as HTMLInputElement).value)) || 1))); o.suivre?.(); });
  return q;
}
/** Une somme de Blé à taper, avec des raccourcis. */
export function saisieBle(etiquette: string, valeur: number, max: number, raccourcis: readonly (readonly [string, number])[], o: Saisie): HTMLElement {
  const borner = (n: number) => Math.max(1, Math.min(max, Math.round(n) || 1)), lire = (e: Event) => o.poser(borner(Number((e.target as HTMLInputElement).value.replace(/\D/g, ''))));
  return h('div.saisie-ble', { role: 'group', 'aria-label': etiquette },
    h('label.saisie-ble__champ', null, h('span.lu', null, etiquette), h('input', { type: 'text', inputmode: 'numeric', autocomplete: 'off', value: nombre(valeur), data: { cle: o.cle }, onfocus: (e: Event) => (e.target as HTMLInputElement).select(), oninput: (e: Event) => { lire(e); o.suivre?.(); }, onchange: (e: Event) => { lire(e); apresToucher(o.redessiner); } }), iconeUi('ui-ble', 22)),
    raccourcis.map(([texte, n]) => h('button.saisie-ble__court', { type: 'button', 'aria-pressed': String(borner(n) === valeur), data: { cle: `${o.cle}-${texte}` }, onclick: () => { o.poser(borner(n)); o.redessiner(); } }, texte)));
}
/** Change le texte d'un bouton sans le refaire. */
export const retexter = (b: HTMLElement, texte: Enfant): void => remplacer(b.querySelector('.bouton__texte')!, texte);

/** Le prix écrit sur un bouton. */
export const aPayer = (n: number, monnaie?: ObjetDef): HTMLElement => h('span.a-payer', null, h('span.lu', null, ' pour '), prix(n, { monnaie }));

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
/** Y a-t-il la place pour deux colonnes ? Le panneau se redessine quand la réponse change (téléphone qui tourne, fenêtre étirée).
 *  La colonne de gauche garde sa hauteur de défilement tant qu'elle parle du même sujet (`data-sujet`). */
export function deuxColonnes(c: Pick<Contexte<unknown>, 'corps' | 'etat' | 'quitter' | 'rafraichir'>, mini = 660): boolean {
  c.corps.classList.add('corps--deux');
  const large = c.corps.clientWidth >= mini, oeil = new ResizeObserver(() => { if (c.corps.clientWidth && c.corps.clientWidth >= mini !== large) c.rafraichir(); });
  oeil.observe(c.corps);
  c.quitter(() => oeil.disconnect());
  // Une fois le pied du panneau en place : avant, la hauteur n'est pas encore la bonne et la place serait rognée.
  queueMicrotask(() => {
    const g = c.corps.querySelector<HTMLElement>('.colonnes > :first-child');
    if (!g) return;
    const sujet = g.dataset.sujet ?? g.className;
    if (c.etat.sujetColonne !== sujet) Object.assign(c.etat, { sujetColonne: sujet, yColonne: 0 });
    garderDefilement(c, g, 'yColonne');
  });
  return large;
}
/** Téléphone couché ? Alors les onglets montent dans la barre du titre (même seuil que dans artisan.css). */
export function estCouche(c: Pick<Contexte<unknown>, 'quitter' | 'rafraichir'>): boolean {
  const q = matchMedia('(min-width: 760px) and (max-height: 519px)'), tourner = () => c.rafraichir();
  q.addEventListener('change', tourner);
  c.quitter(() => q.removeEventListener('change', tourner));
  return q.matches;
}
/** Refait un morceau d'écran ; la pièce qui avait le clavier le garde. */
export function refaire(hote: HTMLElement, enfants: Enfant): void {
  const actif = document.activeElement as HTMLElement | null, cle = actif && hote.contains(actif) ? actif.dataset.cle : undefined;
  remplacer(hote, enfants);
  if (cle) hote.querySelector<HTMLElement>(`[data-cle="${CSS.escape(cle)}"]`)?.focus({ preventScroll: true });
}
/** Refait le pied du panneau sans redessiner le reste (le noyau ne le montre ou ne le cache qu'au rendu complet). */
export function remplirPied(c: Pick<Contexte<unknown>, 'pied'>, enfants: Enfant): void {
  refaire(c.pied, enfants);
  c.pied.hidden = !c.pied.childNodes.length;
}
