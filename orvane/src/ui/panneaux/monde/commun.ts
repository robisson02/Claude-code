// Pièces partagées des panneaux du monde : portraits, scènes peintes, noms et couleurs des lieux.
import '../../styles/monde.css';
import { D } from '../../../donnees';
import { bus, message } from '../../../noyau/bus';
import { jeu } from '../../../noyau/jeu';
import { feuille, portraitExiste, portraitMonstre } from '../../../rendu/icones';
import { image } from '../../../rendu/images';
import { matiere } from '../../../rendu/sol/matieres';
import { systeme } from '../../../systeme';
import { NOMS_CARAC } from '../../../systeme/constantes';
import type { Demande, Resultat } from '../../../types/api';
import type { Element } from '../../../types/commun';
import type { BiomeDef, BossDef, MonstreDef } from '../../../types/contenu';
import { caseObjet, fr as francais, jauge } from '../../composants';
import { h, type Enfant } from '../../dom';
import { ouvrirPanneau, panneauExiste } from '../../panneaux';

/** La typographie commune ; en plus, « Miette de nez × 3 » ne se coupe pas avant le nombre. */
export const fr = (t: string): string => francais(t).replace(/ × (?=\d)/g, '\u00A0×\u00A0');

export const ELEMENTS: readonly Element[] = ['F', 'E', 'T', 'S', 'C'];
export const nomElement = (e: string): string => (e === 'N' ? 'Neutre' : NOMS_CARAC[e as Element] ?? e);

/** Victoires avant de connaître les taux de butin d'un monstre ; une seule pour un boss ou un rare. */
export const VICTOIRES_TAUX = 5;
export const tauxConnus = (m: MonstreDef, vaincus: number): boolean => vaincus >= (m.rare || m.role === 'boss' ? 1 : VICTOIRES_TAUX);

// ---------------------------------------------------------------------------------------------------------------------
// Monstres
// ---------------------------------------------------------------------------------------------------------------------

/** Ceux de la brigade à qui il reste moins que cette part de leurs Victuailles : le dire avant d'y aller. */
export function fatigue(seuil: number): HTMLElement | null {
  const tous = systeme.brigade(jeu.compte), l = tous.map(a => ({ a, part: a.victuailles / Math.max(1, systeme.caracteristiques(a).victuaillesMax) })).filter(x => x.part < seuil);
  return l.length ? h('div.fatigue', null, h('div.fatigue__jauges', { class: l.length === 1 ? 'fatigue__jauges--une' : '' }, l.map(({ a, part }) => h('div', null, h('span', null, tous.length > 1 ? a.nom : 'Tes Victuailles'), jauge(part * 100, 100, { genre: 'vie', texte: `${Math.round(part * 100)} %` })))), h('p', null, 'Mange un morceau avant, ou repose-toi près d’un four.')) : null;
}

export const monstreDe = (id: string): MonstreDef | BossDef | null => (D.existe('boss', id) ? D.boss(id) : D.existe('monstre', id) ? D.monstre(id) : null);
export const estBoss = (m: MonstreDef | BossDef): m is BossDef => m.role === 'boss' && 'phases' in m;

/** Portrait d'un monstre. Pas encore peint : une cloche de service, le plat reste une surprise. */
export function portrait(id: string, taille: number, o: { silhouette?: boolean; miroir?: boolean; classe?: string } = {}): HTMLCanvasElement {
  const nom = portraitExiste(id) ? id : monstreDe(id)?.dessin ?? id;
  return portraitExiste(nom) ? portraitMonstre(nom, taille, o) : cloche(taille, o.classe);
}
function cloche(taille: number, classe = ''): HTMLCanvasElement {
  const c = document.createElement('canvas'), d = Math.min(3, Math.max(1, devicePixelRatio || 1)), g = c.getContext('2d')!;
  c.width = c.height = Math.round(taille * d);
  c.style.width = c.style.height = `${taille}px`;
  c.className = `icone ${classe}`.trim();
  c.setAttribute('aria-hidden', 'true');
  g.scale(c.width / 100, c.width / 100);
  const metal = (x0: number, x1: number, clair: string, moyen: string, sombre: string) => {
    const m = g.createLinearGradient(x0, 0, x1, 0);
    m.addColorStop(0, sombre); m.addColorStop(.2, clair); m.addColorStop(.36, moyen); m.addColorStop(.72, sombre); m.addColorStop(.88, moyen); m.addColorStop(1, sombre);
    return m;
  };
  g.fillStyle = metal(6, 94, '#FFF9EC', '#C9BEA8', '#7D705C');
  g.beginPath(); g.ellipse(50, 80, 46, 8.5, 0, 0, 7); g.fill();
  g.fillStyle = 'rgb(60 44 24 / .5)'; g.beginPath(); g.ellipse(50, 78, 38, 5.5, 0, 0, 7); g.fill();
  g.fillStyle = metal(13, 87, '#FFFDF6', '#D6CCB9', '#8A7D68');
  g.beginPath(); g.moveTo(13, 76); g.bezierCurveTo(13, 16, 87, 16, 87, 76); g.bezierCurveTo(70, 82, 30, 82, 13, 76); g.fill();
  g.strokeStyle = 'rgb(70 54 34 / .55)'; g.lineWidth = 1.6; g.stroke();
  g.fillStyle = metal(43, 57, '#FFF6DF', '#E3B867', '#8A5A22'); g.beginPath(); g.arc(50, 25, 6.5, 0, 7); g.fill(); g.stroke();
  g.strokeStyle = 'rgb(255 255 255 / .85)'; g.lineWidth = 4; g.lineCap = 'round'; g.beginPath(); g.moveTo(25, 62); g.quadraticCurveTo(28, 43, 41, 37); g.stroke();
  return c;
}

/** « niveau 13 », « niveaux 13 à 19 ». */
export const niveauxDe = (n: readonly [number, number] | null | undefined): string => (!n ? 'tous niveaux' : n[0] === n[1] ? `niveau ${n[0]}` : `niveaux ${n[0]} à ${n[1]}`);

/** Ce qu'un monstre craint le plus et ce qui l'effleure à peine, du plus net au moins net. */
export function faiblesses(m: MonstreDef): { craint: [Element, number][]; resiste: [Element, number][] } {
  const l = ELEMENTS.map(e => [e, m.conservation[e] ?? 0] as [Element, number]);
  return { craint: l.filter(x => x[1] < 0).sort((a, b) => a[1] - b[1]), resiste: l.filter(x => x[1] > 0).sort((a, b) => b[1] - a[1]) };
}

// ---------------------------------------------------------------------------------------------------------------------
// Lieux
// ---------------------------------------------------------------------------------------------------------------------

const PALETTE: BiomeDef['palette'] = { dominante: '#B98B4E', appui: '#E9D3A4', accent: '#A3452C', ciel: ['#9CC3CF', '#F6E6C8'], ombre: '#4A3520' };
export const paletteDe = (zone: string | null | undefined): BiomeDef['palette'] => (zone && D.existe('zone', zone) ? D.zone(zone).biome.palette : PALETTE);
export const nomZone = (zone: string | null | undefined): string => (zone && D.existe('zone', zone) ? fr(D.zone(zone).nom) : 'Partout en Orvane');
export const nomCarte = (carte: string | null | undefined): string => (carte && D.existe('carte', carte) ? fr(D.carte(carte).carte.nom) : 'Un lieu inconnu');
export const zoneDeCarte = (carte: string): string | null => (D.existe('carte', carte) ? D.carte(carte).zone : null);
const signe = (n: number): string => (n < 0 ? `−${-n}` : String(n));
export const texteCoord = (c: readonly [number, number] | null | undefined): string => (c ? `(${signe(c[0])} ; ${signe(c[1])})` : '');

/** Adresse d'une texture de sol, pour un fond posé en ligne. */
export const imageSol = (id: string): string => `url("./ressources/sols/${matiere(id).texture}.webp")`;

/** Un petit décor peint : le ciel de la zone, son sol en perspective, et ce qu'on y pose. */
export function scene(zone: string | null | undefined, ...enfants: Enfant[]): HTMLElement {
  const b = zone && D.existe('zone', zone) ? D.zone(zone).biome : null, p = b?.palette ?? PALETTE, m = matiere(b?.sols.base ?? 'plancher'), t = m.teinte.map(v => Math.round(v * 255)).join(' ');
  return h('div.scene', { style: { '--ciel-haut': p.ciel[0], '--ciel-bas': p.ciel[1], '--ombre-zone': p.ombre, '--dominante': p.dominante } },
    h('span.scene__sol', { 'aria-hidden': 'true', style: { 'background-image': imageSol(b?.sols.base ?? 'plancher'), 'background-color': `rgb(${t})` } }), ...enfants);
}

/** Un décor du terrain (four, lanterne, étal…), à poser dans une scène. */
export function decor(nom: string, largeur: number, classe = ''): HTMLCanvasElement {
  const c = document.createElement('canvas'), i = image(nom), d = Math.min(3, Math.max(1, devicePixelRatio || 1)), k = i ? largeur / i.w : 1;
  c.width = Math.round(largeur * d); c.height = i ? Math.round(i.h * k * d) : 1;
  c.style.width = `${largeur}px`; c.className = `decor ${classe}`.trim(); c.setAttribute('aria-hidden', 'true');
  if (i) void feuille(i.cle.slice(6)).then(img => { const g = c.getContext('2d')!; g.imageSmoothingQuality = 'high'; if (img) g.drawImage(img, i.x, i.y, i.w, i.h, 0, 0, c.width, c.height); });
  return c;
}

/** Un ruban peint qui porte quelques mots. */
export const ruban = (texte: Enfant, or = false): HTMLElement => h(`span.ruban${or ? '.ruban--or' : ''}`, null, h('span', null, texte));

// ---------------------------------------------------------------------------------------------------------------------
// Objets et actions
// ---------------------------------------------------------------------------------------------------------------------

export function voirObjet(ref: string): void { if (panneauExiste('fiche-objet')) void ouvrirPanneau('fiche-objet', { ref }); }
/** Ouvre la fiche d'un monstre ; `devant` : on l'a sous les yeux, à ce niveau. */
export function voirMonstre(id: string, o: { niveau?: number; devant?: boolean } = {}): void { void ouvrirPanneau('fiche-monstre', { monstre: id, ...o }); }
/** Des objets en cases, chacun ouvre sa fiche ; `sous` ajoute un mot dessous. */
export function casesObjets(liste: readonly { objet: string; n?: number; sous?: Enfant; coin?: Enfant; grise?: boolean }[], taille = 54): HTMLElement {
  return h('div.cases', null, liste.map(o => {
    const def = D.existe('objet', o.objet) ? D.objet(o.objet) : null;
    return h('div.cases__une', null, caseObjet(def, { n: o.n ?? 1, taille, coin: o.coin ?? null, ...(o.grise ? { grise: true } : {}), ...(def ? { clic: () => voirObjet(def.id) } : { vide: '?' }) }), o.sous ? h('small', null, o.sous) : null);
  }));
}

export const demander = (d: Demande): void => bus.emettre('demande', d);
/** Montre la raison d'un refus ; vrai si l'action a réussi. */
export function reussi(r: Resultat): boolean {
  if (!r.ok) message(fr(r.raison ?? 'Ce n’est pas possible pour le moment.'), 'refus');
  return r.ok;
}
/** L'artisan qui mène, ou null sans compte (écran titre, réglages). */
export const meneur = () => (jeu.charge && jeu.compte.artisans.length ? jeu.artisan : null);
