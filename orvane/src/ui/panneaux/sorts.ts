// Les sorts : le grimoire (16 emplacements, le sort de base ou sa déclinaison), les recettes de famille, et la barre de combat, dans l'ordre voulu.
import '../styles/artisan.css';
import { systeme } from '../../systeme';
import { CONST } from '../../combat';
import { objetDeCombat } from '../../combat/objets';
import type { Sort } from '../../combat/interne';
import { rayonMax } from '../../combat/sorts';
import { D } from '../../donnees';
import { message } from '../../noyau/bus';
import { jeu } from '../../noyau/jeu';
import { deQui, nombreCourt, pluriel } from '../../noyau/textes';
import { iconeObjet, iconeSort, iconeUi } from '../../rendu/icones';
import type { SortDef } from '../../types/contenu';
import type { Artisan } from '../../types/etat';
import { h, mouvementReduit } from '../dom';
import { bouton, fr, ligne, onglets, titreSection, vide } from '../composants';
import { definirPanneau, ouvrirPanneau, type Contexte } from '../panneaux';
import { banc, type Banc } from './artisan/banc';
import { nomDeClasse, nomElement } from './artisan/mots';
import { effetConso, limiteEnCombat } from './artisan/objets';
import { deuxColonnes, dire, etatDe } from './artisan/pieces';
import { effetsDe, preparer, resume, texteRayon, type Effet } from './artisan/sorts';

type Onglet = 'grimoire' | 'barre';
/** `choisi` : un sort ou un objet déjà pris en main, à poser dans la barre. */
interface Props { onglet?: Onglet; choisi?: string }
interface Etat { onglet: Onglet; choisi: string }
type Connu = ReturnType<typeof systeme.sortsConnus>[number];

/** La barre a 24 cases, celle du Coup d'outil comprise. */
const CASES = 24, COLONNES = 6;

definirPanneau<Props>({
  nom: 'sorts', titre: 'Mes sorts', icone: 'menu-sorts', forme: 'large',
  rendre(c) {
    const a = jeu.artisan, e = etatDe<Etat>(c, { onglet: c.props.onglet ?? 'grimoire', choisi: c.props.choisi ?? '' }), connus = systeme.sortsConnus(a);
    if (!connus.length) { c.corps.append(vide('Le grimoire de ce métier est encore à écrire.', 'menu-sorts')); return; }
    const large = deuxColonnes(c), b = banc(a);
    if (!large) c.bande.append(onglets<Onglet>([{ id: 'grimoire', texte: 'Grimoire' }, { id: 'barre', texte: 'Ma barre' }], e.onglet, o => { e.onglet = o; c.rafraichir(); c.corps.scrollTop = 0; }));
    c.corps.append(large ? h('div.colonnes', null, maBarre(c, e, a, b, c.corps.clientHeight > 520), grimoire(c, a, b, connus)) : e.onglet === 'barre' ? maBarre(c, e, a, b, true) : grimoire(c, a, b, connus));
  }
});

// ---------------------------------------------------------------------------------------------------------------------
// Le grimoire
// ---------------------------------------------------------------------------------------------------------------------

function grimoire(c: Contexte<Props>, a: Artisan, b: Banc, connus: readonly Connu[]): HTMLElement {
  const metier = connus.filter(x => !x.famille), sus = metier.filter(x => x.debloque), autres = metier.filter(x => !x.debloque), prochains = metier.flatMap(x => [x.base, x.declinaison]).filter((s): s is SortDef => !!s && s.niveau > a.niveau).sort((x, y) => x.niveau - y.niveau);
  const doubles = sus.filter(x => x.declinaisonDebloquee).length, trouvees = systeme.recettesTrouvees(jeu.compte).length;
  const suite = autres.length ? [titreSection('Encore à apprendre', pluriel(autres.length, 'sort')), h('ul.paires', null, autres.map(x => paire(c, a, b, x)))] : null, famille = carnet(c, a, b, connus.filter(x => x.famille), trouvees);
  return h('section.grimoire', { 'aria-label': 'Grimoire' },
    h('div.grimoire__tete', null, iconeUi('menu-sorts', 46), h('div', null,
      h('strong', null, `Grimoire ${deQui(nomDeClasse(a))}`),
      h('small', null, fr(`${sus.length} sorts sur ${metier.length}, ${pluriel(doubles, 'déclinaison')}. ${prochains[0] ? `Le prochain : « ${prochains[0].nom} », niveau\u00a0${prochains[0].niveau}.` : 'Tu connais tout ton métier.'}`)))),
    h('p.grimoire__aide', null, 'Chaque emplacement a deux versions : tu en gardes une dans ta barre, et tu peux changer d’avis quand tu veux.'),
    doubles ? h('div.points__aides', null, bouton('Choisir pour moi', { genre: 'ardoise', petit: true, cle: 'choisir', clic: () => choisirPourMoi(c, a) })) : null,
    h('ul.paires', null, sus.map(x => paire(c, a, b, x))),
    trouvees ? [famille, suite] : [suite, famille]);
}
/** Les recettes de famille : les mêmes pour tous les métiers, chacune gagnée au bout d'un donjon. */
function carnet(c: Contexte<Props>, a: Artisan, b: Banc, pages: readonly Connu[], trouvees: number): HTMLElement | null {
  return pages.length ? h('section', { data: { famille: '' } }, titreSection('Recettes de famille', `${trouvees} sur ${pages.reduce((n, x) => n + (x.declinaison ? 2 : 1), 0)}`),
    h('p.grimoire__aide', null, 'Des sorts pour tous les métiers. Chacun se gagne une fois pour toutes, au bout d’un donjon, et toute la famille le connaît.'),
    h('ul.paires', null, pages.map(x => paire(c, a, b, x)))) : null;
}

function choisirPourMoi(c: Contexte<Props>, a: Artisan): void {
  const { element, changes } = systeme.choisirSorts(a), nom = element ? nomElement(element) : '';
  message(fr(changes ? `${pluriel(changes, 'sort changé', 'sorts changés')}, pour ton élément : ${nom}.` : nom ? `Tes sorts servent déjà au mieux ton élément : ${nom}.` : 'Tes sorts n’ont pas encore d’autre version.'), changes ? 'succes' : 'info');
  c.rafraichir();
}
function paire(c: Contexte<Props>, a: Artisan, b: Banc, x: Connu): HTMLElement {
  const autre = x.choisi === 'base' ? x.declinaison : x.base, actuel = x.choisi === 'base' ? x.base : x.declinaison!;
  const basculer = () => { dire(systeme.choisirSort(a, x.emplacement, x.choisi === 'base' ? 'declinaison' : 'base'), `« ${autre!.nom} » prend la place de « ${actuel.nom} ».`, 'page'); };
  return h('li.paire', null,
    version(c, a, b, x, 'base'),
    x.declinaison ? x.baseDebloquee && x.declinaisonDebloquee
      ? h('button.paire__bascule', { type: 'button', 'aria-label': fr(`Prendre « ${autre!.nom} » à la place de « ${actuel.nom} »`), title: 'Changer de version', data: { cle: `bascule-${x.emplacement}` }, onclick: basculer }, fleches())
      : h('span.paire__bascule.paire__bascule--fermee', { 'aria-hidden': 'true' }, iconeUi('menu-verrou', 24)) : null,
    x.declinaison ? version(c, a, b, x, 'declinaison') : null);
}
function version(c: Contexte<Props>, a: Artisan, b: Banc, x: Connu, v: Connu['choisi']): HTMLElement {
  const s = x[v]!, ouverte = v === 'base' ? x.baseDebloquee : x.declinaisonDebloquee, prise = ouverte && x.choisi === v, recette = x.famille?.[v];
  // Une recette encore chez son boss : le niveau et le pays de son donjon, sans dire qui l'attend au bout
  const donjon = recette && !systeme.recetteTrouvee(jeu.compte, recette) ? D.donjon(recette.donjon) : null;
  const lu = preparer(s, b.niveau), r = resume(effetsDe(b, lu)), rayon = texteRayon(lu, rayonMax(b.moi, lu));
  return h(`button.version${prise ? '.version--prise' : ''}${ouverte ? '' : '.version--fermee'}`, {
    type: 'button', style: { '--el': `var(--${s.element})`, '--elt': `var(--${s.element}t)` }, 'aria-current': prise ? 'true' : null, data: { cle: `sort-${s.id}` },
    'aria-label': fr(`${s.nom}${prise ? ', dans ta barre' : ''}. ${ouverte ? '' : `${systeme.raisonVerrou(a, x, v)} `}${s.cm} CM, ${rayon}, ${nomElement(s.element)}${r ? `. ${r.fort} ${r.texte ?? ''}` : ''}`), onclick: () => ouvrirSort(c, s)
  },
    h('strong.version__nom', null, fr(s.nom)),
    h('span.version__image', null, iconeSort(s, 46), h('span.sort__cm', null, s.cm)),
    h('span.version__dit', null, ouverte ? [h('b.version__effet', null, chiffre(r)), h('small', null, fr(rayon))] : [h('b.version__niveau', null, `Niveau ${donjon?.niveau ?? s.niveau}`), donjon ? h('small', null, fr(D.zone(donjon.zone).nom)) : null]));
}
/** Un nombre et son image ; des mots (« Repousse », « Attire de 4 cases ») prennent toute la place. */
const chiffre = (r: Effet | null): (HTMLElement | string | null)[] => (r ? [/^\p{L}/u.test(r.fort) ? null : r.icone(), h('span', null, fr(r.fort))] : ['–']);
const ouvrirSort = (_: Contexte<Props>, s: SortDef): void => { void ouvrirPanneau('fiche-sort', { sort: s.id, choisir: true }); };
function fleches(): SVGElement {
  const s = document.createElementNS('http://www.w3.org/2000/svg', 'svg'), p = document.createElementNS(s.namespaceURI, 'path');
  s.setAttribute('viewBox', '0 0 24 24'); s.setAttribute('aria-hidden', 'true');
  p.setAttribute('d', 'M4 8.5h13M13 4l4.5 4.5L13 13M20 15.5H7M11 11l-4.5 4.5L11 20');
  s.append(p);
  return s as SVGElement;
}

// ---------------------------------------------------------------------------------------------------------------------
// La barre de combat
// ---------------------------------------------------------------------------------------------------------------------

interface Prise { id: string; nom: string; sort?: SortDef; objet?: ReturnType<typeof objetDeCombat> }

/** `liste` : les noms et les chiffres sous la barre, quand le grimoire n'est pas à côté. */
function maBarre(c: Contexte<Props>, e: Etat, a: Artisan, b: Banc, liste: boolean): HTMLElement {
  const outil = systeme.coupDOutilDe(a), sorts = new Map(systeme.sortsEquipes(a).map(s => [s.id, s])), ids = systeme.barre(a), total = Math.max(CASES, Math.ceil((ids.length + 1) / COLONNES) * COLONNES);
  const places = Array.from({ length: total - 1 }, (_, i) => ids[i] ?? '');
  const lire = (id: string): Prise | null => {
    if (!id) return null;
    const s = sorts.get(id), o = s ? null : objetDeCombat(id);
    return s ? { id, nom: s.nom, sort: s } : o ? { id, nom: o.nom, objet: o } : null;
  };
  if (e.choisi && !places.includes(e.choisi)) e.choisi = '';
  const echanger = (de: number, vers: number): void => {
    if (de === vers || de < 0) return;
    const l = [...places];
    [l[de], l[vers]] = [l[vers]!, l[de]!];
    e.choisi = '';
    dire(systeme.rangerBarre(a, l), undefined, 'page');
  };
  const toucher = (i: number): void => {
    const id = places[i]!;
    if (e.choisi && e.choisi !== id) { echanger(places.indexOf(e.choisi), i); return; }
    e.choisi = e.choisi === id ? '' : id;
    c.rafraichir();
  };

  const grille = h('div.casiers', { role: 'group', 'aria-label': 'Ma barre', data: { prise: e.choisi ? 'oui' : null } },
    h('button.sort.sort--sort.casier', { type: 'button', style: { '--el': `var(--${outil.element})` }, 'aria-label': fr(`Case 1, ${outil.nom} : ton Coup d’outil, toujours en premier`), data: { cle: 'case-outil' }, onclick: () => { void ouvrirPanneau('fiche-sort', { sort: outil }); } },
      h('span.sort__image', null, imageOutil(a, outil)), h('span.sort__cm', null, outil.cm), h('span.casier__fixe', null, iconeUi('menu-verrou', 18))),
    places.map((id, i) => {
      const p = lire(id), nom = p ? `Case ${i + 2}, ${p.nom}` : `Case ${i + 2}, vide`;
      return h(`button.casier${p ? `.sort.sort--${p.sort ? 'sort' : 'objet'}` : '.casier--vide'}`, {
        type: 'button', style: p?.sort ? { '--el': `var(--${p.sort.element})` } : null, 'aria-label': fr(nom), 'aria-pressed': p ? String(e.choisi === id) : null, data: { cle: `case-${i}`, place: i }, onclick: () => toucher(i)
      }, p ? [h('span.sort__image', null, p.sort ? iconeSort(p.sort, 46) : iconeObjet(systeme.objet(id), 44)), p.sort?.declinaisonDe ? h('span.sort__declinaison', { 'aria-hidden': 'true' }) : null, h('span.sort__cm', null, p.sort?.cm ?? CONST.OBJETS.cm),
        p.objet ? h('span.sort__marque', null, `× ${nombreCourt(Math.min(p.objet.parCombat, systeme.compter(a, id)))}`) : null] : h('span.casier__n', { 'aria-hidden': 'true' }, i + 2));
    }));
  glisser(grille, echanger);
  fleches4(grille);

  const main = lire(e.choisi), garde = new Set(ids);
  return h('section.ma-barre', { 'aria-label': 'Ma barre' },
    h('div.ma-barre__planche', null, grille),
    main ? enMain(c, e, a, b, main) : h('p.ma-barre__aide', null, 'Touche un sort, puis la case où tu le veux. Ou fais-le glisser. En combat, ta barre suit cet ordre.'),
    h('div.actions-fines.ma-barre__actions', null, bouton('Remettre dans l’ordre', { genre: 'discret', petit: true, cle: 'ordre', desactive: ids.every((id, i) => id === ordreDeBase(a)[i]) && garde.size === ids.length, clic: () => { e.choisi = ''; dire(systeme.rangerBarre(a, ordreDeBase(a)), 'Ta barre suit l’ordre du grimoire.'); } })),
    liste ? h('ol.ma-barre__liste', null, places.map((id, i) => {
      const p = lire(id);
      if (!p) return null;
      const r = p.sort ? resume(effetsDe(b, p.sort as Sort)) : null;
      return h('li', null, h('button', { type: 'button', 'aria-pressed': String(e.choisi === id), data: { cle: `nom-${i}` }, onclick: () => toucher(i) }, h('span.ma-barre__rang', null, i + 2), p.sort ? iconeSort(p.sort, 34) : iconeObjet(systeme.objet(id), 34),
        h('strong', null, fr(p.nom)), r ? h('span.version__effet', { style: { '--elt': `var(--${p.sort!.element}t)` } }, chiffre(r)) : h('small', null, fr(effetConso(p.objet!.effets[0]!, a, id)))));
    })) : null);
}
const ordreDeBase = (a: Artisan): string[] => [...systeme.sortsEquipes(a).map(s => s.id), ...systeme.objetsDeCombat(a)];
const imageOutil = (a: Artisan, s: SortDef): HTMLElement => (a.equipement.outil ? iconeObjet(systeme.objet(a.equipement.outil.ref), 44) : iconeSort(s, 46));

/** Ce qu'on tient en main : de quoi le reconnaître, et sa fiche. */
function enMain(c: Contexte<Props>, e: Etat, a: Artisan, b: Banc, p: Prise): HTMLElement {
  const r = p.sort ? resume(effetsDe(b, p.sort as Sort)) : null, max = p.sort ? rayonMax(b.moi, p.sort as Sort) : 0;
  const detail = p.sort ? `${p.sort.cm} CM, ${texteRayon(p.sort as Sort, max)}${r ? `. ${r.fort} ${r.texte ?? ''}` : ''}` : `${CONST.OBJETS.cm} CM. ${p.objet!.effets.map(x => effetConso(x, a, p.id)).join(', ')}. Pas plus de ${limiteEnCombat(p.objet!)}.`;
  return h('div.ma-barre__main', null,
    ligne({ icone: p.sort ? iconeSort(p.sort, 44) : iconeObjet(systeme.objet(p.id), 44), titre: fr(p.nom), detail: fr(detail.trim()) }),
    h('p.ma-barre__ou', { role: 'status' }, 'Touche la case où le ranger.'),
    h('div.ma-barre__choix', null,
      bouton('Voir la fiche', { genre: 'cuivre', petit: true, cle: 'fiche', clic: () => { if (p.sort) ouvrirSort(c, p.sort); else void ouvrirPanneau('fiche-objet', { ref: p.id }); } }),
      bouton('Le laisser là', { genre: 'discret', petit: true, cle: 'laisser', clic: () => { e.choisi = ''; c.rafraichir(); } })));
}

/** Glisser une case sur une autre, au doigt ou à la souris. Un petit geste reste un toucher. */
function glisser(grille: HTMLElement, poser: (de: number, vers: number) => void): void {
  const caseSous = (x: number, y: number): HTMLElement | null => document.elementFromPoint(x, y)?.closest<HTMLElement>('.casier[data-place]') ?? null;
  grille.addEventListener('pointerdown', d => {
    const b = (d.target as Element).closest<HTMLElement>('.casier[data-place]');
    if (!b || b.classList.contains('casier--vide') || d.button > 0) return;
    let fantome: HTMLElement | null = null, survol: HTMLElement | null = null;
    const r = b.getBoundingClientRect();
    const bouger = (m: PointerEvent) => {
      if (m.pointerId !== d.pointerId) return;
      if (!fantome) {
        if (Math.hypot(m.clientX - d.clientX, m.clientY - d.clientY) < 9) return;
        fantome = h('div.casier-fantome', { style: { width: `${r.width}px`, height: `${r.height}px` } }, copie(b));
        document.body.append(fantome);
        b.classList.add('casier--parti');
      }
      fantome.style.transform = `translate(${m.clientX - r.width / 2}px, ${m.clientY - r.height * .72}px)${mouvementReduit() ? '' : ' scale(1.12)'}`;
      const sous = caseSous(m.clientX, m.clientY);
      if (sous !== survol) { survol?.classList.remove('casier--vise'); survol = sous === b ? null : sous; survol?.classList.add('casier--vise'); }
    };
    const finir = (u: PointerEvent) => {
      if (u.pointerId !== d.pointerId) return;
      removeEventListener('pointermove', bouger); removeEventListener('pointerup', finir); removeEventListener('pointercancel', finir);
      if (!fantome) return;
      fantome.remove(); b.classList.remove('casier--parti'); survol?.classList.remove('casier--vise');
      // Le clic qui suit un glissé ne doit pas aussi choisir la case.
      const avaler = (k: Event) => { k.stopPropagation(); k.preventDefault(); };
      addEventListener('click', avaler, { capture: true, once: true });
      setTimeout(() => removeEventListener('click', avaler, true), 60);
      if (u.type === 'pointerup' && survol) poser(Number(b.dataset.place), Number(survol.dataset.place));
    };
    addEventListener('pointermove', bouger); addEventListener('pointerup', finir); addEventListener('pointercancel', finir);
  });
}
/** Un double de la case, dessins compris (un canvas ne se clone pas avec son image). */
function copie(b: HTMLElement): HTMLElement {
  const d = b.cloneNode(true) as HTMLElement, de = b.querySelectorAll('canvas'), vers = d.querySelectorAll('canvas');
  d.removeAttribute('data-cle');
  de.forEach((k, i) => { if (k.width) vers[i]!.getContext('2d')!.drawImage(k, 0, 0); });
  return d;
}
/** Au clavier, les flèches passent d'une case à l'autre. */
function fleches4(grille: HTMLElement): void {
  grille.addEventListener('keydown', k => {
    const pas = { ArrowLeft: -1, ArrowRight: 1, ArrowUp: -COLONNES, ArrowDown: COLONNES }[k.key];
    if (!pas) return;
    const l = [...grille.querySelectorAll<HTMLElement>('.casier')], i = l.indexOf(document.activeElement as HTMLElement);
    if (i < 0) return;
    k.preventDefault();
    l[i + pas]?.focus();
  });
}
