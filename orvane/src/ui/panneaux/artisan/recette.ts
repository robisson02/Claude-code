// Une recette ouverte : ce qu'elle donne, ce qu'elle demande et où le trouver, puis la fabrication et son résultat.
import { GESTES, son } from '../../../audio';
import { systeme } from '../../../systeme';
import { jeu } from '../../../noyau/jeu';
import { nombre, nombreCourt, pluriel } from '../../../noyau/textes';
import type { MetierId, ObjetDef, RecetteDef } from '../../../types/contenu';
import type { Artisan, InstanceObjet } from '../../../types/etat';
import { iconeObjet } from '../../../rendu/icones';
import { h, type Enfant } from '../../dom';
import { QUALITES, bouton, caseObjet, fr, jauge, pastille, titreSection } from '../../composants';
import { ouvrirPanneau, type Contexte } from '../../panneaux';
import { NOMS_GENRES, iconeCarac, nomCarac, signe, triees, unite, type Stats } from './mots';
import { effetConso, genreObjet, meilleures, ouTrouver } from './objets';
import { compter, dire, retexter } from './pieces';

export interface Sortie { recette: string; objets: InstanceObjet[]; n: number; xp: number; niveaux: number; tours: number; plus: number }
/** Ce qui se garde d'un rendu à l'autre : combien en faire, et la dernière fournée sortie. */
export interface Atelier { n: number; sortie: Sortie | null }

const icones = (id: MetierId, taille: number): HTMLElement => iconeObjet(systeme.metier(id), taille);

/** `lecture` : on feuillette le carnet, loin de tout établi. */
export function recetteOuverte(c: Contexte<unknown>, e: Atelier, r: RecetteDef, lecture: boolean): { corps: Enfant[]; pied: Enfant[] } {
  const a = jeu.artisan, def = systeme.objet(r.objet), etat = systeme.recettes(a, r.metier).find(x => x.recette.id === r.id)!, m = systeme.metier(r.metier), niveau = systeme.niveauMetier(a, r.metier);
  const max = Math.max(1, etat.possible), n = e.n = Math.min(Math.max(1, e.n), max), sortie = e.sortie?.recette === r.id ? e.sortie : null;
  const fabriquer = () => {
    const f = systeme.fabriquer(jeu.compte, a, r.id, e.n);
    if (!dire(f, undefined, systeme.estBete(def) ? 'calin' : GESTES[r.metier])) return;
    if (f.niveaux) son.jouer('niveau', { delai: 500 });
    const sorties = (f.objets ?? []).reduce((s, o) => s + o.n, 0);
    e.sortie = { recette: r.id, objets: f.objets ?? [], n: sorties, xp: f.xp ?? 0, niveaux: f.niveaux ?? 0, tours: f.tours ?? 0, plus: sorties - e.n * r.quantite };
    c.etat.yColonne = 0;
    c.rafraichir();
    c.corps.scrollTop = 0;
  };
  const xp = systeme.xpFabrication(jeu.compte, a, r), texte = () => [sortie ? 'Encore' : systeme.estBete(def) ? 'Apprivoiser' : 'Fabriquer', e.n * r.quantite > 1 ? ` ${nombre(e.n * r.quantite)}` : '', h('small.bouton__xp', null, ` +${nombre(xp * e.n)} XP`)];
  const faire = bouton(texte(), { genre: 'principal', cle: 'fabriquer', desactive: !etat.possible, raison: 'Il manque des ingrédients.', clic: fabriquer });
  return {
    corps: [
      sortie ? plateau(a, sortie, def, r.metier) : enteteObjet(def, r.quantite),
      sortie ? null : valeursPrevues(a, def),
      titreSection('Ingrédients', n > 1 ? `pour ${nombre(n)} fois` : null),
      h('ul.ingredients', null, r.ingredients.map(i => ingredient(a, i.objet, i.n * n)))
    ],
    pied: lecture ? [h('p.pied__note', null, 'On fabrique à l’établi d’un village.')] : [
      niveau < r.niveau ? h('p.pied__refus', null, fr(`Il faut être ${m.nom} de niveau ${r.niveau}. Tu es au niveau ${niveau}.`)) : null,
      etat.possible > 1 ? compter(n, etat.possible, { cle: 'combien', poser: v => { e.n = v; }, suivre: () => retexter(faire, texte()), redessiner: c.rafraichir }) : null, faire
    ]
  };
}

/** L'objet dans son assiette, avec ce qu'il est ; toucher l'assiette ouvre sa fiche. */
export const enteteObjet = (def: ObjetDef, n = 1, contexte?: unknown): HTMLElement => h('header.objet__tete', null,
  h(`button.objet__plat.objet__plat--${def.equipement?.qualite ?? 'commun'}`, { type: 'button', 'aria-label': fr(`Voir la fiche : ${def.nom}`), data: { cle: 'voir' }, onclick: () => { void ouvrirPanneau('fiche-objet', { ref: def.id, contexte }); } }, iconeObjet(def, 78), n > 1 ? h('span.case-objet__n', null, `× ${n}`) : null),
  h('div.objet__dit', null, def.equipement ? h(`span.pastille.pastille--q.q--${def.equipement.qualite}`, null, QUALITES[def.equipement.qualite]) : null, pastille(`Niveau ${def.niveau}`), pastille(def.equipement ? NOMS_GENRES[def.equipement.emplacement][0] : genreObjet(def)),
    def.texte ? h('p.objet__texte', null, fr(def.texte)) : null));

/** Ce que vaudra l'objet : les fourchettes d'un équipement, les effets d'un plat. */
export function valeursPrevues(a: Artisan, def: ObjetDef): HTMLElement | null {
  const s = def.equipement?.stats;
  if (s && Object.keys(s).length) return h('div.total.total--plages', null, triees(Object.fromEntries(Object.keys(s).map(k => [k, 1])) as Stats).map(([k]) => {
    const [bas, haut] = s[k]!, u = unite(k);
    return h('span.total__un', null, iconeCarac(k, 20), bas === haut ? `${signe(bas, u)} ${nomCarac(k)}` : `${nombre(bas)} à ${nombre(haut)}${u} ${nomCarac(k)}`);
  }));
  const l = def.consommable?.effets.map(x => effetConso(x, a, def.id)) ?? [];
  if (def.epice) l.push(`Ajoute ${systeme.texteEpice(def.epice.carac, def.epice.valeur)} à un équipement`);
  return l.length ? h('ul.effets-objet', null, l.filter(Boolean).map(x => h('li', null, fr(x)))) : null;
}

function ingredient(a: Artisan, ref: string, faut: number): HTMLElement {
  const def = systeme.objet(ref), ai = systeme.compter(a, ref), ok = ai >= faut, reserve = jeu.compte.gardeManger.objets.reduce((s, o) => s + (o.ref === ref ? o.n : 0), 0);
  const pistes = ouTrouver(jeu.compte, a, ref), piste = pistes.find(p => p.panneau === 'fiche-monstre') ?? pistes[0];
  const dit = ok ? null : reserve ? `${nombre(reserve)} t’attendent au garde-manger` : piste ? `${piste.titre}. ${piste.detail}` : 'Personne ne sait encore où en trouver.';
  return h('li', null, h(`button.ingredient${ok ? '' : '.ingredient--manque'}`, { type: 'button', data: { cle: `ingredient-${ref}` }, onclick: () => { void ouvrirPanneau('fiche-objet', { ref }); } },
    h('span.ingredient__image', null, iconeObjet(def, 40)), h('span.ingredient__nom', null, h('strong', null, fr(def.nom)), dit ? h('small', null, fr(dit)) : null),
    h('span.ingredient__compte', null, h('b', null, nombreCourt(ai)), h('span', { 'aria-hidden': 'true' }, ' / '), h('span.lu', null, ' sur '), nombre(faut)), h('span.ingredient__coche', { 'aria-hidden': 'true' })));
}

/** Ce qui vient de sortir de l'établi, avec la qualité de chaque jet. */
function plateau(a: Artisan, s: Sortie, def: ObjetDef, id: MetierId): HTMLElement {
  const p = systeme.progresMetier(a, id), m = systeme.metier(id), mieux = meilleures(a), jets = def.equipement ? s.objets.map(o => ({ o, q: Math.round(systeme.qualiteJet(o) * 100) })).sort((x, y) => y.q - x.q) : [];
  const fixe = !def.equipement || Object.values(def.equipement.stats).every(v => v && v[0] === v[1]);
  return h('section.plateau', { role: 'status' },
    h('h3.plateau__titre', null, s.n > 1 ? 'La fournée est prête !' : 'C’est prêt !'),
    h('div.plateau__objets', null, jets.length
      ? jets.slice(0, 24).map(({ o, q }, i) => h('div.plateau__un', { style: { '--i': i } }, caseObjet(def, { inst: { ...o, nouveau: false }, taille: 64, cle: `sortie-${o.uid}`, coin: mieux.has(o.uid) ? h('span.case-objet__mieux', { 'aria-label': 'mieux que ce que tu portes' }) : null, clic: () => { void ouvrirPanneau('fiche-objet', { uid: o.uid }); } }), fixe ? null : h(`b.plateau__jet${q >= 80 ? '.plateau__jet--beau' : ''}`, null, `${q} %`)))
      : h('div.plateau__un', { style: { '--i': 0 } }, caseObjet(def, { n: s.n, taille: 78, cle: 'sortie', clic: () => { void ouvrirPanneau('fiche-objet', { ref: def.id }); } }))),
    h('p.plateau__nom', null, fr(`${s.n > 1 ? `${nombre(s.n)} × ` : ''}${def.nom}`), jets.length > 24 ? h('small', null, ` et ${pluriel(jets.length - 24, 'autre')} dans ton sac`) : !fixe ? h('small', null, jets.length > 1 ? 'La qualité du jet est sous chaque pièce.' : 'La qualité du jet est sous la pièce.') : null),
    s.tours ? h('p.plateau__tour', null, fr(`Tour de main ! ${s.plus > 0 ? `${nombre(s.plus)} de plus, offert${s.plus > 1 ? 's' : ''} par ta tenue.` : s.tours > 1 ? `${nombre(s.tours)} pièces ont gardé le meilleur de deux jets.` : 'La pièce a gardé le meilleur de deux jets.'}`)) : null,
    h('div.plateau__xp', null, icones(id, 34), h('div', null, h('span', null, h('strong', null, s.niveaux ? fr(`${m.nom} niveau ${p.niveau} !`) : fr(`${m.nom}, niveau ${p.niveau}`)), h('b', null, `+${nombre(s.xp)} XP`)), jauge(p.xp, p.total, { genre: 'metier', texte: `${nombre(p.xp)} / ${nombre(p.total)}` }))));
}
