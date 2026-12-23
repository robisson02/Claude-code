// Les pièces communes de l'interface. Toujours passer par elles : c'est ce qui donne au jeu un seul visage.
import { h, appuiLong, type Enfant } from './dom';
import { iconeObjet, iconeUi, iconeElement } from '../rendu/icones';
import { espaces, nombre, nombreCourt } from '../noyau/textes';
import type { InstanceObjet } from '../types/etat';
import type { ObjetDef } from '../types/contenu';

/** Un texte du contenu, prêt à lire : vraies apostrophes, espaces insécables, et un nombre jamais séparé de son mot (« 3 CM »). */
export const fr = (t: string): string => espaces(t).replace(/'/g, '’').replace(/(\d) (?=[\p{L}×])/gu, '$1\u00A0');

type Genre = 'principal' | 'cuivre' | 'ardoise' | 'discret' | 'danger';
export function bouton(texte: Enfant, o: { genre?: Genre; icone?: string; clic?: () => void; desactive?: boolean; raison?: string; petit?: boolean; large?: boolean; cle?: string; etiquette?: string; presse?: boolean } = {}): HTMLButtonElement {
  return h('button', {
    class: `bouton bouton--${o.genre ?? 'cuivre'}${o.petit ? ' bouton--petit' : ''}${o.large ? ' bouton--large' : ''}`, type: 'button', onclick: () => { if (!o.desactive) o.clic?.(); },
    'aria-disabled': o.desactive ? 'true' : null, title: o.desactive ? o.raison ?? null : null, 'aria-label': o.etiquette ?? null, 'aria-pressed': o.presse === undefined ? null : String(o.presse), data: { cle: o.cle ?? null }
  }, o.icone ? iconeUi(o.icone, o.petit ? 22 : 26) : null, texte === null || texte === undefined ? null : h('span.bouton__texte', null, texte));
}

/** Bouton rond à icône seule (menus). */
export function boutonRond(icone: string, etiquette: string, clic: () => void, o: { taille?: number; badge?: string | number | null; cle?: string; presse?: boolean } = {}): HTMLButtonElement {
  return h('button', { class: 'rond', type: 'button', 'aria-label': etiquette, title: etiquette, onclick: clic, 'aria-pressed': o.presse === undefined ? null : String(o.presse), data: { cle: o.cle ?? null } },
    iconeUi(icone, o.taille ?? 34), o.badge ? h('span.badge', null, o.badge) : null);
}

export function onglets<T extends string>(liste: { id: T; texte: string; icone?: string; badge?: string | number | null }[], actif: T, changer: (id: T) => void): HTMLElement {
  return h('div.onglets', { role: 'tablist' }, liste.map(o => h('button', {
    class: 'onglet', type: 'button', role: 'tab', 'aria-selected': String(o.id === actif), data: { cle: `onglet-${o.id}` }, onclick: () => { if (o.id !== actif) changer(o.id); }
  }, o.icone ? iconeUi(o.icone, 26) : null, h('span', null, o.texte), o.badge ? h('span.badge', null, o.badge) : null)));
}

/** Filtres en pastilles : une seule choisie. */
export function filtres<T extends string>(liste: { id: T; texte: string; icone?: HTMLElement | string }[], actif: T, changer: (id: T) => void): HTMLElement {
  return h('div.filtres', { role: 'group' }, liste.map(o => h('button', {
    class: 'filtre', type: 'button', 'aria-pressed': String(o.id === actif), data: { cle: `filtre-${o.id}` }, onclick: () => changer(o.id)
  }, typeof o.icone === 'string' ? iconeUi(o.icone, 20) : o.icone ?? null, h('span', null, o.texte))));
}

export function jauge(valeur: number, max: number, o: { genre?: 'vie' | 'xp' | 'metier' | 'quete' | 'poids'; texte?: string | null; bouclier?: number } = {}): HTMLElement {
  const p = max > 0 ? Math.min(100, Math.max(0, (100 * valeur) / max)) : 0;
  return h(`div.jauge.jauge--${o.genre ?? 'xp'}`, { role: 'meter', 'aria-valuemin': 0, 'aria-valuemax': Math.round(max), 'aria-valuenow': Math.round(valeur) },
    h('span.jauge__plein', { style: { width: `${p}%` } }), o.bouclier ? h('span.jauge__bouclier', { style: { width: `${Math.min(100, (100 * o.bouclier) / Math.max(1, max))}%` } }) : null,
    o.texte === null ? null : h('span.jauge__texte', null, o.texte ?? `${nombre(valeur)} / ${nombre(max)}`));
}

export const QUALITES: Record<string, string> = { commun: 'Commun', soigne: 'Soigné', artisan: 'D’artisan', boss: 'De boss', feve: 'Fève légendaire' };

/** Case d'objet (sac, équipement, étal). Clic : choisir ; appui long : fiche. */
export function caseObjet(def: ObjetDef | null, o: { inst?: InstanceObjet; n?: number; choisi?: boolean; grise?: boolean; clic?: () => void; long?: () => void; taille?: number; vide?: string; cle?: string; nouveau?: boolean; coin?: Enfant } = {}): HTMLButtonElement {
  const n = o.n ?? o.inst?.n ?? 1, b = h('button', {
    class: `case-objet case-objet--${def?.equipement?.qualite ?? (def ? def.type : 'vide')}${o.grise ? ' case-objet--grise' : ''}`, type: 'button', style: o.taille ? { '--case': `${o.taille}px` } : null,
    'aria-label': def ? `${def.nom}${n > 1 ? `, ${n}` : ''}` : o.vide ?? 'Vide', 'aria-pressed': o.choisi === undefined ? null : String(o.choisi), onclick: () => o.clic?.(), data: { cle: o.cle ?? null }
  }, def ? iconeObjet(def, Math.round((o.taille ?? 58) * .8)) : o.vide ? h('span.case-objet__vide', null, o.vide) : null,
  n > 1 ? h('span.case-objet__n', null, nombreCourt(n)) : null, o.nouveau ?? o.inst?.nouveau ? h('span.case-objet__neuf', { 'aria-label': 'nouveau' }) : null, o.coin ?? null);
  if (o.long) appuiLong(b, o.long);
  return b;
}

/** Ligne de liste : icône, titre, détail, et ce qu'on met à droite. */
export function ligne(o: { icone?: HTMLElement | null; titre: Enfant; detail?: Enfant; droite?: Enfant; clic?: () => void; choisi?: boolean; grise?: boolean; cle?: string }): HTMLElement {
  return h(o.clic ? 'button' : 'div', { class: `ligne${o.grise ? ' ligne--grise' : ''}`, type: o.clic ? 'button' : null, onclick: o.clic ?? null, 'aria-pressed': o.choisi === undefined || !o.clic ? null : String(o.choisi), data: { cle: o.cle ?? null } },
    o.icone ? h('span.ligne__icone', null, o.icone) : null,
    h('span.ligne__texte', null, h('strong', null, o.titre), o.detail ? h('small', null, o.detail) : null),
    o.droite ? h('span.ligne__droite', null, o.droite) : null);
}

export const carte = (...e: Enfant[]): HTMLElement => h('div.carte', null, ...e);
export const ardoise = (...e: Enfant[]): HTMLElement => h('div.ardoise', null, ...e);
export const titreSection = (texte: Enfant, droite?: Enfant): HTMLElement => h('h3.titre-section', null, h('span', null, texte), droite ? h('span.titre-section__droite', null, droite) : null);
export const vide = (texte: string, icone = 'menu-boutique'): HTMLElement => h('div.vide', null, iconeUi(icone, 56), h('p', null, texte));
export const prix = (n: number, o: { trop?: boolean } = {}): HTMLElement => h('span', { class: `prix${o.trop ? ' prix--trop' : ''}` }, nombre(n), iconeUi('ui-ble', 20), h('span.lu', null, ' Blé'));
export const pastille = (texte: Enfant, genre = ''): HTMLElement => h('span', { class: `pastille ${genre ? `pastille--${genre}` : ''}` }, texte);
export const element = (e: string, taille = 20): HTMLElement => h(`span.element.element--${e}`, null, iconeElement(e, taille));

/** Compteur de quantité : −, champ, +, tout. */
export function quantite(valeur: number, max: number, changer: (n: number) => void, o: { min?: number; cle?: string } = {}): HTMLElement {
  const min = o.min ?? 1, borner = (n: number) => Math.max(min, Math.min(max, Math.round(n) || min));
  return h('div.quantite', { role: 'group', 'aria-label': 'Quantité' },
    boutonRond('menu-moins', 'Moins', () => changer(borner(valeur - 1)), { taille: 26, cle: `${o.cle ?? 'q'}-moins` }),
    h('input', { type: 'text', inputmode: 'numeric', value: valeur, 'aria-label': 'Quantité', data: { cle: `${o.cle ?? 'q'}-champ` }, onchange: (e: Event) => changer(borner(Number((e.target as HTMLInputElement).value))) }),
    boutonRond('menu-plus', 'Plus', () => changer(borner(valeur + 1)), { taille: 26, cle: `${o.cle ?? 'q'}-plus` }),
    max > 1 ? h('button.quantite__tout', { type: 'button', data: { cle: `${o.cle ?? 'q'}-tout` }, onclick: () => changer(borner(max)) }, 'Tout') : null);
}

export function recherche(valeur: string, changer: (t: string) => void, indice = 'Chercher…'): HTMLElement {
  return h('label.recherche', null, h('span.lu', null, indice), h('input', { type: 'search', value: valeur, placeholder: indice, autocomplete: 'off', data: { cle: 'recherche' }, oninput: (e: Event) => changer((e.target as HTMLInputElement).value) }));
}

/** Interrupteur oui / non des réglages. */
export function interrupteur(texte: string, oui: boolean, changer: (v: boolean) => void, detail?: string): HTMLElement {
  return h('button.ligne.interrupteur', { type: 'button', role: 'switch', 'aria-checked': String(oui), onclick: () => changer(!oui), data: { cle: `int-${texte}` } },
    h('span.ligne__texte', null, h('strong', null, texte), detail ? h('small', null, detail) : null), h('span.interrupteur__levier', { 'aria-hidden': 'true' }));
}

/** « +12 », « −3 », avec la couleur du gain ou de la perte. */
export const ecart = (n: number, unite = ''): HTMLElement | null => n ? h('span', { class: n > 0 ? 'gain' : 'perte' }, `${n > 0 ? '+' : '−'}${nombre(Math.abs(n))}${unite}`) : null;
