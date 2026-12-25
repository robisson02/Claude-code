// Les panneaux de l'interface : une pile de fenêtres HTML au-dessus du terrain. Chaque panneau est un fichier de
// src/ui/panneaux/ qui appelle definirPanneau(…) ; src/ui/index.ts les importe tous.
import { son } from '../audio';
import { h, vider, ajouter, type Enfant } from './dom';
import { fr } from './base/francais';
import { iconeUi } from '../rendu/icones';
import { bus, message } from '../noyau/bus';

export interface Contexte<P> {
  /** Zone qui défile. Vidée avant chaque appel de rendre(). */
  corps: HTMLElement;
  /** Barre du bas, toujours visible (cachée tant qu'elle est vide). */
  pied: HTMLElement;
  /** Bande fixe entre le titre et le corps (onglets, filtres), cachée tant qu'elle est vide. */
  bande: HTMLElement;
  props: P;
  /** État propre au panneau, gardé entre deux rendus (onglet choisi, filtre, sélection). */
  etat: Record<string, unknown>;
  titre(texte: string): void;
  fermer(): void;
  rafraichir(): void;
  /** À faire à la fermeture (`ferme` est vrai) ou avant le prochain rendu : écouteurs, minuteries, dernière question. */
  quitter(f: (ferme: boolean) => void): void;
}

export interface Panneau<P = unknown> {
  nom: string;
  titre: string | ((props: P) => string);
  icone?: string;
  /** 'plein' : tout l'écran du téléphone, volet à droite sur grand écran. 'large' : tout l'écran, grande fenêtre centrée sur
   *  ordinateur. 'feuille' : feuille qui monte du bas, par-dessus le panneau ouvert. 'ecran' : couvre tout (titre, création). */
  forme?: 'plein' | 'large' | 'feuille' | 'ecran';
  /** Ne pas se redessiner tout seul quand le compte change. */
  fige?: boolean;
  /** Panneau que l'on ne ferme ni par la croix, ni par le retour (titre). */
  bloquant?: boolean;
  rendre(c: Contexte<P>): void;
}

const registre = new Map<string, Panneau<never>>();
export function definirPanneau<P>(p: Panneau<P>): void { registre.set(p.nom, p as unknown as Panneau<never>); }
export const panneauExiste = (nom: string): boolean => registre.has(nom);

interface Ouvert { nom: string; def: Panneau<unknown>; props: unknown; etat: Record<string, unknown>; racine: HTMLElement; quitter: ((ferme: boolean) => void)[]; retour: Element | null; fini: (() => void)[]; redessiner(): void }
const pile: Ouvert[] = [];
let hote: HTMLElement | null = null;
const temoins = new Set<(nom: string | null) => void>();
let garde: (nom: string) => string | null = () => null;
/** Ferme certains panneaux pour un temps : `f` rend la raison à montrer au joueur, ou null pour laisser ouvrir. */
export function garderPanneaux(f: typeof garde): void { garde = f; }
/** Seul le panneau du dessus reçoit le clavier. */
const seulLeDessus = (): void => pile.forEach((o, i) => { o.racine.inert = i < pile.length - 1; });

/** Les rangées d'onglets et de filtres, avec leur défilement et ce qui y est choisi. */
const rangees = (racine: Element) => [...racine.querySelectorAll<HTMLElement>('.onglets, .filtres')].map(r => ({ r, x: r.scrollLeft, choisi: r.querySelector<HTMLElement>('[aria-selected="true"], [aria-pressed="true"]') }));
/** Une rangée garde sa place d'un dessin à l'autre ; un nouveau choix y est amené en vue. */
function remettreRangees(racine: Element, avant: ReturnType<typeof rangees>): void {
  rangees(racine).forEach(({ r, choisi }, i) => {
    r.scrollLeft = avant[i]?.x ?? 0;
    if (!choisi || choisi.dataset.cle === avant[i]?.choisi?.dataset.cle) return;
    const z = r.getBoundingClientRect(), a = choisi.getBoundingClientRect();
    r.scrollLeft += Math.min(0, a.left - z.left - 14) + Math.max(0, a.right - z.right + 14);
  });
}

export function installerPanneaux(racine: HTMLElement): void {
  hote = h('div.panneaux', { id: 'panneaux' });
  racine.append(hote);
  let prevu = 0;
  const bientot = () => { if (!prevu) prevu = requestAnimationFrame(() => { prevu = 0; for (const o of pile) if (!o.def.fige) o.redessiner(); }); };
  bus.sur('compte:change', bientot);
  bus.sur('panneau', p => { void ouvrirPanneau(p.nom, p.props); });
  addEventListener('keydown', e => { if (e.key === 'Escape' && pile.length && !pile[pile.length - 1]!.def.bloquant) { e.preventDefault(); fermerPanneau(); } });
}

/** Ouvre un panneau ; la promesse se tient à sa fermeture. Rouvrir le panneau du dessus le met à jour. */
export function ouvrirPanneau(nom: string, props: unknown = {}, force = false): Promise<void> {
  const def = registre.get(nom) as unknown as Panneau<unknown> | undefined;
  if (!def || !hote) { console.warn(`Panneau inconnu : ${nom}`); return Promise.resolve(); }
  const non = force ? null : garde(nom);
  if (non) { message(non, 'refus'); return Promise.resolve(); }
  const haut = pile[pile.length - 1];
  if (haut?.nom === nom) { haut.props = props; haut.redessiner(); return new Promise(f => haut.fini.push(f)); }
  const forme = def.forme ?? 'plein';
  if (forme !== 'feuille') while (pile.length && !pile[pile.length - 1]!.def.bloquant) fermerPanneau(undefined, true);
  if (forme !== 'ecran') son.jouer(forme === 'feuille' ? 'page' : 'ouvrir');
  const titre = h('h2.panneau__titre', { id: `titre-${nom}` }), corps = h('div.panneau__corps', { tabindex: '-1' }), pied = h('footer.panneau__pied'), bande = h('div.panneau__bande');
  const racine = h(`div.voile.voile--${forme}`, { onpointerdown: (e: PointerEvent) => { if (e.target === racine && !def.bloquant && forme !== 'ecran') fermerPanneau(nom); } },
    h(`section.panneau.panneau--${forme}`, { role: 'dialog', 'aria-modal': 'true', 'aria-labelledby': `titre-${nom}`, data: { panneau: nom } },
      h('header.panneau__tete', null, def.icone ? iconeUi(def.icone, 34) : null, titre,
        def.bloquant ? null : h('button.panneau__fermer', { type: 'button', 'aria-label': 'Fermer', onclick: () => fermerPanneau(nom) }, iconeUi('menu-fermer', 30))),
      bande, corps, pied));
  const o: Ouvert = {
    nom, def, props, etat: {}, racine, quitter: [], retour: document.activeElement, fini: [],
    redessiner() {
      const y = corps.scrollTop, avant = rangees(racine), actif = document.activeElement as HTMLElement | null, cle = actif && racine.contains(actif) ? actif.dataset.cle ?? actif.id : '';
      const sel = actif instanceof HTMLInputElement && /text|search/.test(actif.type) ? [actif.selectionStart, actif.selectionEnd] as const : null;
      o.quitter.splice(0).forEach(f => f(false));
      vider(corps); vider(pied); vider(bande);
      titre.textContent = fr(typeof def.titre === 'function' ? (def.titre as (p: unknown) => string)(o.props) : def.titre);
      def.rendre({
        corps, pied, bande, props: o.props, etat: o.etat, titre: t => { titre.textContent = fr(t); }, fermer: () => fermerPanneau(nom),
        rafraichir: () => o.redessiner(), quitter: f => { o.quitter.push(f); }
      });
      bande.hidden = !bande.childNodes.length; pied.hidden = !pied.childNodes.length;
      corps.scrollTop = y;
      remettreRangees(racine, avant);
      if (cle) { const e = racine.querySelector<HTMLElement>(`[data-cle="${CSS.escape(cle)}"], #${CSS.escape(cle)}`); e?.focus({ preventScroll: true }); if (sel && e instanceof HTMLInputElement) e.setSelectionRange(sel[0], sel[1]); }
    }
  };
  pile.push(o);
  hote.append(racine);
  seulLeDessus();
  o.redessiner();
  corps.scrollTop = 0;
  requestAnimationFrame(() => { racine.classList.add('voile--ouvert'); if (!racine.contains(document.activeElement)) corps.focus({ preventScroll: true }); });
  for (const t of temoins) t(nom);
  return new Promise(f => o.fini.push(f));
}

/** Ferme le panneau nommé (et ceux posés dessus), ou celui du dessus. Vrai s'il y avait quelque chose à fermer. `muet` : sans bruit, quand c'est le jeu qui range. */
export function fermerPanneau(nom?: string, muet = false): boolean {
  const i = nom === undefined ? pile.length - 1 : pile.findIndex(o => o.nom === nom);
  if (i < 0) return false;
  const fermes = pile.splice(i).reverse(), dessous = fermes[fermes.length - 1]!.def.forme ?? 'plein';
  if (!muet && dessous !== 'ecran') son.jouer(dessous === 'feuille' ? 'page' : 'fermer');
  // Avant de rendre le clavier à ce qui est dessous : tant qu'un panneau est ouvert, il n'y a pas droit (base/couches.ts).
  for (const t of temoins) t(pile[pile.length - 1]?.nom ?? null);
  seulLeDessus();
  for (const o of fermes) {
    o.quitter.splice(0).forEach(f => f(true));
    o.racine.classList.remove('voile--ouvert');
    o.racine.classList.add('voile--ferme');
    o.racine.inert = true;
    setTimeout(() => o.racine.remove(), 200);
    if (o.retour instanceof HTMLElement && o.retour.isConnected) o.retour.focus({ preventScroll: true });
    o.fini.splice(0).forEach(f => f());
  }
  return true;
}
/** Le retour du téléphone : ferme le panneau du dessus s'il se ferme. */
export const retourPanneau = (): boolean => pile.length > 0 && !pile[pile.length - 1]!.def.bloquant && fermerPanneau();
export const panneauOuvert = (): string | null => pile[pile.length - 1]?.nom ?? null;
export const surPanneau = (f: (nom: string | null) => void): (() => void) => { temoins.add(f); return () => { temoins.delete(f); }; };
export { h, ajouter, type Enfant };
