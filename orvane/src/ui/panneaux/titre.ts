// L'écran titre : un four allumé, le nom du jeu en croûte dorée, tes artisans sur le comptoir, et de quoi reprendre le service.
import '../styles/creation.css';
import { D } from '../../donnees';
import { bus, message } from '../../noyau/bus';
import { jeu } from '../../noyau/jeu';
import { iconeObjet, portraitArtisan } from '../../rendu/icones';
import { monde } from '../../monde';
import { systeme } from '../../systeme';
import type { Artisan } from '../../types/etat';
import { retenirAnnonces } from '../base/annonces';
import { bouton, fr } from '../composants';
import { h, type Enfant } from '../dom';
import { definirPanneau, fermerPanneau, ouvrirPanneau, panneauExiste, surPanneau } from '../panneaux';
import { allureDuMetier, ORDRE } from './creation/metiers';

const BRAISES = 14, NOM = 'Orvane', TAILLE = 270;
/** Sans artisan, quatre métiers posent pour la vitrine : chacun à sa place (en % de la largeur), selon sa carrure. */
const VITRINE = [['bouchevalier', 'h', 18], ['levainqueur', 'f', 43], ['patissorcier', 'h', 67], ['merlanceur', 'f', 88]] as const;

/** Ce qui garnit les deux étagères du mur : une forme peinte et ses couleurs. */
const ETAGERES: readonly (readonly [forme: string, ...couleurs: string[]])[][] = [
  [['bouteille', '#5C7F3A', '#E8D8B8'], ['fromage-meule', '#E9BC45', '#B5532F'], ['pain-rond', '#C98A45', '#F3DDB0'], ['confiture-pot', '#A8324A', '#E8D8B8'], ['saucisson', '#9C4A3C', '#E8D8B8']],
  [['lait-bouteille', '#F4EFE2', '#5C86A8'], ['jambon', '#D98B7E', '#F3E3D3'], ['brioche', '#D9973F', '#F3DDB0'], ['miel-pot', '#E2A02E', '#8A5A1E'], ['farine-sac', '#E8D8B8', '#8E2A2B']]
];

// Rien ne s'annonce tant qu'on n'est pas entré dans le jeu.
surPanneau(nom => { if (nom === 'titre' || nom === 'creation') retenirAnnonces('titre', true); else if (nom === null) retenirAnnonces('titre', false); });

/** Fait lever les lettres : une lumière rasante sur leurs bords arrondis, et le brillant de la croûte. */
const LEVEE = `<svg width="0" height="0" style="position:absolute"><filter id="levee" x="-5%" y="-5%" width="110%" height="115%" color-interpolation-filters="sRGB">
<feGaussianBlur in="SourceAlpha" stdDeviation="5.5" result="r"/>
<feDiffuseLighting in="r" surfaceScale="7" diffuseConstant="1.12" lighting-color="#fff" result="d"><feDistantLight azimuth="248" elevation="52"/></feDiffuseLighting>
<feComposite in="SourceGraphic" in2="d" operator="arithmetic" k1="1.16" k2="0.05" result="o"/>
<feSpecularLighting in="r" surfaceScale="6" specularConstant=".72" specularExponent="22" lighting-color="#FFE9B4" result="s"><feDistantLight azimuth="245" elevation="48"/></feSpecularLighting>
<feComposite in="o" in2="s" operator="arithmetic" k2="1" k3=".75" result="l"/>
<feComposite in="l" in2="SourceAlpha" operator="in"/></filter></svg>`;

/** L'affiche peinte, si elle existe, prend la place du four. */
let affiche: string | null | undefined;
function chercherAffiche(e: HTMLElement): void {
  const poser = (url: string) => { e.classList.add('titre--affiche'); e.style.setProperty('--affiche', `url('${url}')`); };
  if (affiche) return poser(affiche);
  if (affiche === null) return;
  const i = new Image();
  i.onload = () => { affiche = i.src; poser(i.src); };
  i.onerror = () => { affiche = null; };
  i.src = './ressources/affiches/titre.webp';
}

function lieu(a: Artisan): string { try { return D.existe('carte', a.position.carte) ? monde.zoneDe(a.position.carte).nom : ''; } catch { return ''; } }

function comptoir(chef: Artisan | null): Enfant {
  const { compte } = jeu, poser = (dessin: HTMLElement, x?: number) => h('span.titre__pose', { style: x === undefined ? null : { left: `${x}%` } }, dessin);
  if (!chef) return h('div.titre__artisans.titre__artisans--vitrine', { 'aria-hidden': 'true' }, VITRINE.map(([c, s, x]) => poser(portraitArtisan({ classe: ORDRE.includes(c) ? c : ORDRE[0]!, apparence: allureDuMetier(c, s) }, TAILLE, { cadrage: 'entier' }), x)));
  return h('div.titre__artisans', { role: 'radiogroup', 'aria-label': 'Qui mène la brigade ?', data: { n: compte.artisans.length } }, compte.artisans.map(a => h('button.titre__artisan', {
    type: 'button', role: 'radio', 'aria-checked': String(a === chef), 'aria-label': `${a.nom}, ${D.classe(a.classe).nom}, niveau ${a.niveau}`, data: { cle: `mene-${a.id}` }, onclick: () => { if (a === chef) return; const r = systeme.mener(compte, a.id); if (r.ok) jeu.changement('brigade'); else message(r.raison ?? '', 'refus'); }
  }, poser(portraitArtisan(a, TAILLE, { cadrage: 'entier' })), h('span.titre__qui', null, h('strong', null, a.nom), h('small', null, fr(`niv. ${a.niveau}`))))));
}

definirPanneau({
  nom: 'titre', titre: NOM, forme: 'ecran', bloquant: true,
  rendre(c) {
    const { compte } = jeu, chef = compte.artisans.length ? jeu.artisan : null, peut = systeme.peutCreerArtisan(compte), ou = chef ? lieu(chef) : '';
    const page = h('div.titre', null,
      h('div.titre__scene', null,
        h('div.titre__decor', { 'aria-hidden': 'true' }, h('span.titre__lambrequin'), ETAGERES.map(l => h('span.etagere', null, l.map(([forme, ...couleurs]) => iconeObjet({ icone: { forme, couleurs } }, 64)))), h('span.four', null, h('span.four__feu')), h('span.titre__braises', null, Array.from({ length: BRAISES }, (_, i) => h('i', { style: { '--x': `${18 + ((i * 47) % 64)}%`, '--t': `${2.6 + ((i * 7) % 5) * .5}s`, '--d': `${-((i * 13) % 40) / 10}s`, '--g': `${3 + (i % 3)}px` } })))),
        h('div.titre__enseigne', { 'aria-hidden': 'true' }, h('span.titre__nom', { data: { nom: NOM } }, h('span', null, NOM))),
        h('p.titre__devise', null, 'Huit métiers, une brigade, et du pain sur la planche.'),
        comptoir(chef)),
      h('div.titre__menu', null,
        chef ? bouton([h('strong', null, 'Continuer'), h('small', null, fr([chef.nom, `niveau ${chef.niveau}`, ou].filter(Boolean).join(', ')))], { genre: 'principal', large: true, cle: 'continuer', clic: () => { fermerPanneau('titre'); bus.emettre('demande', { quoi: 'jouer' }); } }) : null,
        bouton(chef ? 'Nouvel artisan' : 'Enfiler le tablier', { genre: chef ? 'cuivre' : 'principal', large: true, cle: 'nouveau', clic: () => { if (peut.ok) void ouvrirPanneau('creation'); else message(peut.raison ?? '', 'refus'); } }),
        panneauExiste('reglages') ? bouton('Réglages', { genre: 'discret', large: true, icone: 'menu-reglages', cle: 'reglages', clic: () => { void ouvrirPanneau('reglages'); } }) : null));
    chercherAffiche(page);
    page.querySelector('.titre__enseigne')!.insertAdjacentHTML('beforeend', LEVEE);
    c.corps.append(page);
    // Au clavier, Entrée reprend la partie ; au doigt, pas de cerne inutile sur le bouton.
    if (matchMedia('(hover: hover)').matches) requestAnimationFrame(() => { if (document.activeElement === document.body || document.activeElement === c.corps) page.querySelector<HTMLElement>('.titre__menu .bouton')?.focus({ preventScroll: true }); });
  }
});
