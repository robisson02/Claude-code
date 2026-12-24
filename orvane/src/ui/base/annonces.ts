// Les grands moments : le ruban au centre (niveau, zone libérée, boss, succès, quête) et le nom du lieu où l'on arrive.
import { son, type NomEffet } from '../../audio';
import { h } from '../dom';
import { fr } from '../composants';
import { iconeUi } from '../../rendu/icones';
import { couche } from './couches';
import { FileDAttente } from './files';

export type GenreAnnonce = 'niveau' | 'succes' | 'zone' | 'boss' | 'quete';
interface Annonce { titre: string; sous: string; genre: GenreAnnonce; bruit: NomEffet | null }

const DUREE = 2000, DUREE_PRESSEE = 1500, SORTIE = 260;
/** Ce qui coiffe le ruban : un ornement peint de public/ressources/ui, ou une icône. */
const ORNEMENTS: Record<GenreAnnonce, string> = { niveau: 'toque-or', succes: 'menu-succes', zone: 'epis', boss: 'sceau', quete: 'menu-quetes' };
const MIETTES = 14;

let affiche: HTMLElement | null = null;
const partir = (e: HTMLElement | null): void => { if (e) { e.classList.add('part'); setTimeout(() => e.remove(), SORTIE); } };

function dessiner(a: Annonce, duree: number): HTMLElement {
  const o = ORNEMENTS[a.genre], long = a.titre.length > 24 ? ' annonce__titre--long' : a.titre.length > 15 ? ' annonce__titre--moyen' : '';
  return h(`div.annonce.annonce--${a.genre}`, { role: 'status', style: { '--duree': `${duree}ms` } },
    h('span.annonce__eclat'),
    h('span.annonce__miettes', null, Array.from({ length: MIETTES }, (_, i) => h('i', { style: { '--a': `${(360 / MIETTES) * i + (i % 3) * 7}deg`, '--d': `${120 + ((i * 53) % 90)}px`, '--r': `${(i * 97) % 360}deg` } }))),
    h('span.annonce__ornement', null, o.startsWith('menu-') ? iconeUi(o, 84) : h('img', { src: `./ressources/ui/${o}.webp`, alt: '' })),
    h('strong', { class: `annonce__titre${long}` }, h('span', null, a.titre)),
    a.sous ? h('span.annonce__sous', null, a.sous) : null);
}

const file = new FileDAttente<Annonce>({
  montrer(a, duree) { partir(affiche); couche('annonces').append((affiche = dessiner(a, duree))); son.jouer(a.bruit); },
  cacher() { partir(affiche); affiche = null; },
  duree: (_, attente) => (attente > 1 ? DUREE_PRESSEE : DUREE),
  pareil: (a, b) => a.titre === b.titre && a.genre === b.genre,
  urgente: a => a.genre === 'boss',
  plusTard: (f, ms) => { setTimeout(f, ms); }
});

/** `bruit` s'entend quand le ruban se déroule, pas quand on le demande : il attend parfois la fin d'un combat. */
export const annonce = (titre: string, sousTitre = '', genre: GenreAnnonce = 'succes', bruit: NomEffet | null = null): void => { file.ajouter({ titre: fr(titre), sous: fr(sousTitre), genre, bruit }); };
const retenues = new Set<string>();
/**
 * Pendant un combat, l'addition, le titre… les annonces attendent, sauf l'entrée d'un boss. `qui` : l'écran qui les retient, puis les relâche.
 * `reprendre` : celle qui est à l'écran s'efface aussi, et repassera après (une boîte à lire vient de s'ouvrir dessous).
 */
export function retenirAnnonces(qui: string, oui: boolean, reprendre = false): void {
  if (oui) retenues.add(qui); else retenues.delete(qui);
  file.retenir(retenues.size > 0, oui && reprendre);
}
/** Un autre écran vient de dire ces choses : elles ne s'annoncent plus. */
export const annoncesDites = (genres: GenreAnnonce[]): void => file.oublier(a => genres.includes(a.genre));

let ecriteau: HTMLElement | null = null, minuterie = 0;
/** L'écriteau descend derrière le HUD (ses cordes ne barrent rien), donne le nom du lieu, et remonte. Une nouvelle arrivée remplace l'ancienne. */
export function arrivee(titre: string, sousTitre = ''): void {
  clearTimeout(minuterie);
  partir(ecriteau);
  ecriteau = h('div.arrivee', { role: 'status' }, h('strong.arrivee__titre', null, fr(titre)), sousTitre ? h('span.arrivee__sous', null, fr(sousTitre)) : null);
  couche('hud').prepend(ecriteau);
  minuterie = window.setTimeout(() => { partir(ecriteau); ecriteau = null; }, 1600);
}
