// L'établi : les recettes des six métiers d'artisanat, et l'Assaisonnement.
import '../styles/artisan.css';
import { systeme } from '../../systeme';
import { METIERS } from '../../systeme/constantes';
import { D } from '../../donnees';
import { jeu } from '../../noyau/jeu';
import { nombre } from '../../noyau/textes';
import type { MetierId } from '../../types/contenu';
import type { Artisan } from '../../types/etat';
import { iconeObjet, iconeUi } from '../../rendu/icones';
import { ajouter, h, remplacer } from '../dom';
import { filtres, fr, jauge, onglets, recherche, vide } from '../composants';
import { definirPanneau, ouvrirPanneau, type Contexte } from '../panneaux';
import { assaisonnement, type EtatEpices } from './artisan/assaisonnement';
import { cherche } from './artisan/objets';
import { choix, deuxColonnes, etatDe, parLots } from './artisan/pieces';
import { recetteOuverte, type Atelier } from './artisan/recette';

type Onglet = 'recettes' | 'assaisonnement';
/** `metier`, `recette` : ce qu'on ouvre d'abord ; `lecture` : le carnet, loin de tout établi ; `objet`, `epice` : déjà posés pour l'Assaisonnement. */
interface Props { metier?: MetierId; recette?: string; lecture?: boolean; onglet?: Onglet; objet?: string; epice?: string }
interface Etat extends Atelier, EtatEpices { onglet: Onglet; metier: MetierId; recette: string; montre: 'toutes' | 'possibles' | 'niveau'; tranche: string; mots: string; montres: number; pret: string }
type Connue = ReturnType<typeof systeme.recettes>[number];

const ARTISANATS = (Object.keys(METIERS) as MetierId[]).filter(id => METIERS[id].genre === 'artisanat');
const TRANCHE = 20;

definirPanneau<Props>({
  nom: 'etabli', titre: 'Établi', icone: 'menu-metiers', forme: 'large',
  rendre(c) {
    const a = jeu.artisan, p = c.props, demandee = p.recette && D.existe('recette', p.recette) ? D.recette(p.recette) : null;
    const e = etatDe<Etat>(c, {
      onglet: p.onglet ?? 'recettes', metier: demandee?.metier ?? (p.metier && METIERS[p.metier]?.genre === 'artisanat' ? p.metier : 'cuisinier'), recette: demandee?.id ?? '', montre: 'toutes', tranche: '', mots: '', montres: 0, n: 1, sortie: null, pret: '',
      objet: p.objet ?? '', epice: p.epice ?? '', cherche: p.objet ? 'epice' : 'objet', lieu: p.objet && a.sac.some(o => o.uid === p.objet) ? 'sac' : 'porte', motsObjet: '', essai: null
    });
    const large = deuxColonnes(c), lecture = !!p.lecture;
    c.titre(lecture ? 'Carnet de recettes' : 'Établi');
    c.bande.append(onglets<Onglet>([{ id: 'recettes', texte: 'Recettes' }, { id: 'assaisonnement', texte: 'Assaisonnement' }], e.onglet, o => { e.onglet = o; e.essai = null; c.rafraichir(); c.corps.scrollTop = 0; }));
    if (e.onglet === 'assaisonnement') { assaisonnement(c, e, large, lecture); return; }
    const liste = systeme.recettes(a, e.metier), ouvrir = (id: string) => {
      if (large) { e.recette = id; e.n = 1; e.sortie = null; c.rafraichir(); } else void ouvrirPanneau('fiche-recette', { recette: id, lecture });
    };
    // Une recette demandée à l'ouverture s'ouvre d'elle-même, une seule fois.
    if (demandee && e.pret !== demandee.id) { e.pret = demandee.id; if (!large) queueMicrotask(() => ouvrir(demandee.id)); }
    const choisie = large ? liste.find(x => x.recette.id === e.recette) ?? rangees(liste)[0] : undefined;
    if (choisie) e.recette = choisie.recette.id;
    const cote = carnet(c, e, a, liste, ouvrir, large);
    if (!choisie) { c.corps.append(cote); return; }
    const x = recetteOuverte(c, e, choisie.recette, lecture);
    c.corps.append(h('div.colonnes', null, h('section.recette-ouverte', { 'aria-label': 'La recette', data: { sujet: e.recette } }, h('h3.recette-ouverte__nom', null, fr(systeme.objet(choisie.recette.objet).nom)), x.corps, h('div.recette-ouverte__pied', null, x.pied)), cote));
  }
});

/** Sur un petit écran, la recette s'ouvre dans sa propre feuille. */
definirPanneau<{ recette: string; lecture?: boolean }>({
  nom: 'fiche-recette', titre: 'Recette', forme: 'feuille',
  rendre(c) {
    const r = D.existe('recette', c.props.recette) ? D.recette(c.props.recette) : null;
    if (!r) { c.corps.append(vide('Cette page du carnet a brûlé.', 'menu-metiers')); return; }
    c.titre(fr(systeme.objet(r.objet).nom));
    const x = recetteOuverte(c, etatDe<Atelier>(c, { n: 1, sortie: null }), r, !!c.props.lecture);
    ajouter(c.corps, x.corps);
    ajouter(c.pied, x.pied);
  }
});

/** Ce qu'on peut faire tout de suite, puis ce à quoi il manque quelque chose, puis ce qu'on ne sait pas encore faire. */
const rangees = (l: readonly Connue[]): Connue[] => {
  const rang = (x: Connue) => (x.possible ? 0 : x.niveauOk ? 1 : 2);
  return [...l].sort((x, y) => rang(x) - rang(y) || (x.niveauOk ? y.recette.niveau - x.recette.niveau : x.recette.niveau - y.recette.niveau));
};

function carnet(c: Contexte<Props>, e: Etat, a: Artisan, tout: readonly Connue[], ouvrir: (id: string) => void, large: boolean): HTMLElement {
  const m = systeme.metier(e.metier), p = systeme.progresMetier(a, e.metier), possibles = tout.filter(x => x.possible), niveau = tout.filter(x => x.niveauOk), hote = h('div.carnet__liste');
  const tranches = [...new Set(tout.map(x => Math.floor((x.recette.niveau - 1) / TRANCHE)))].sort((x, y) => x - y);
  const remplir = () => {
    const vues = rangees(e.montre === 'possibles' ? possibles : e.montre === 'niveau' ? niveau : tout).filter(x => (!e.tranche || Math.floor((x.recette.niveau - 1) / TRANCHE) === +e.tranche)
      && (!e.mots || cherche(`${systeme.objet(x.recette.objet).nom} ${x.recette.ingredients.map(i => systeme.objet(i.objet).nom).join(' ')}`, e.mots)));
    const ul = h('ul.recettes');
    remplacer(hote, vues.length ? ul : vide(!tout.length ? 'Ce carnet est encore vide.' : e.montre === 'possibles' && !possibles.length ? 'Il te manque toujours un ingrédient. Va récolter, ou va te battre !' : 'Aucune recette ne correspond.', 'menu-metiers'));
    parLots(c, ul, vues, x => h('li', null, carteRecette(a, x, ouvrir, large && x.recette.id === e.recette)), 24);
  };
  const montrer = (plus: Partial<Etat>) => { Object.assign(e, { montres: 0 }, plus); c.rafraichir(); };
  const bloc = h('section.carnet', { 'aria-label': 'Recettes' },
    h('div.rang-metiers', { role: 'group', 'aria-label': 'Métier' }, ARTISANATS.map(id => {
      const x = systeme.metier(id), n = systeme.niveauMetier(a, id);
      return h('button.rang-metiers__un', { type: 'button', 'aria-pressed': String(id === e.metier), 'aria-label': `${x.nom}, niveau ${n}`, title: x.nom, data: { cle: `metier-${id}` }, onclick: () => montrer({ metier: id, recette: '', tranche: '', mots: '', n: 1, sortie: null }) }, iconeObjet(x, 38), h('span', { 'aria-hidden': 'true' }, n));
    })),
    h('div.carnet__metier', null, h('span', null, h('strong', null, m.nom), h('small', null, `niveau ${p.niveau}`)), jauge(p.xp, p.total, { genre: 'metier', texte: `${nombre(p.xp)} / ${nombre(p.total)} XP` })),
    filtres([{ id: 'toutes' as const, texte: 'Toutes' }, { id: 'possibles' as const, texte: `Possibles (${possibles.length})` }, { id: 'niveau' as const, texte: 'À mon niveau' }], e.montre, montre => montrer({ montre })),
    tout.length > 5 ? h('div.outils-liste', null, recherche(e.mots, t => { e.mots = t; e.montres = 0; remplir(); }, 'Plat ou ingrédient'),
      choix('Niveau', [['', 'Tous niveaux'], ...tranches.map(t => [String(t), `${t * TRANCHE + 1} à ${(t + 1) * TRANCHE}`] as const)], e.tranche, tranche => montrer({ tranche }), 'tranche')) : null,
    hote);
  remplir();
  return bloc;
}

function carteRecette(a: Artisan, x: Connue, ouvrir: (id: string) => void, choisie: boolean): HTMLElement {
  const r = x.recette, def = systeme.objet(r.objet), manque = new Set(x.manque.map(m => m.objet));
  return h(`button.recette${x.possible ? '.recette--possible' : x.niveauOk ? '' : '.recette--haute'}`, { type: 'button', 'aria-pressed': choisie ? 'true' : null, data: { cle: `recette-${r.id}` }, onclick: () => ouvrir(r.id) },
    h(`span.recette__image.q--${def.equipement?.qualite ?? 'commun'}`, null, iconeObjet(def, 46), r.quantite > 1 ? h('span.case-objet__n', null, `× ${r.quantite}`) : null),
    h('span.recette__dit', null, h('strong', null, fr(def.nom)), h('span.recette__brins', null, r.ingredients.map(i => {
      const d = systeme.objet(i.objet), n = systeme.compter(a, i.objet);
      return h(`span.brin${manque.has(i.objet) ? '.brin--manque' : ''}`, { title: fr(d.nom) }, iconeObjet(d, 22), h('span.lu', null, `${fr(d.nom)} : `), `${n > 99 ? '99+' : n}/${i.n}`);
    }))),
    h('span.recette__etat', null, x.niveauOk ? null : iconeUi('menu-verrou', 20), h('small', null, `niv. ${r.niveau}`), x.possible ? h('b', { 'aria-label': `possible ${x.possible} fois` }, `× ${nombre(x.possible)}`) : null));
}
