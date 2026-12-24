// Les onze métiers : le niveau de chacun, ce qu'on récolte et fabrique, et ce qui vient ensuite.
import '../styles/artisan.css';
import { systeme } from '../../systeme';
import { METIERS } from '../../systeme/constantes';
import { D } from '../../donnees';
import { jeu } from '../../noyau/jeu';
import { nombre, pluriel } from '../../noyau/textes';
import type { MetierId } from '../../types/contenu';
import type { Artisan } from '../../types/etat';
import { iconeObjet, iconeUi } from '../../rendu/icones';
import { h, type Enfant } from '../dom';
import { bouton, caseObjet, fr, jauge, ligne, titreSection, vide } from '../composants';
import { definirPanneau, ouvrirPanneau, type Contexte } from '../panneaux';
import { aLEtabli, deuxColonnes, etatDe, parLots } from './artisan/pieces';
import { blocTenue } from './artisan/tenue';

interface Etat { metier: MetierId; montres: number }
const TOUS = Object.keys(METIERS) as MetierId[], GENRES = [['recolte', 'Récolte'], ['artisanat', 'Artisanat']] as const;

definirPanneau<{ metier?: MetierId }>({
  nom: 'metiers', titre: 'Métiers', icone: 'menu-metiers', forme: 'large',
  rendre(c) {
    const a = jeu.artisan, e = etatDe<Etat>(c, { metier: c.props.metier && METIERS[c.props.metier] ? c.props.metier : TOUS.reduce((x, y) => (systeme.niveauMetier(a, y) > systeme.niveauMetier(a, x) ? y : x)), montres: 0 });
    deuxColonnes(c);
    const rang = (genre: 'recolte' | 'artisanat', titre: string) => h('div.rayon-metiers', null, h('h3', null, titre), h(`div.rang-metiers.rang-metiers--${genre}`, { role: 'group', 'aria-label': titre }, TOUS.filter(id => METIERS[id].genre === genre).map(id => {
      const m = systeme.metier(id), p = systeme.progresMetier(a, id);
      return h('button.rang-metiers__un', { type: 'button', 'aria-pressed': String(id === e.metier), 'aria-label': `${m.nom}, niveau ${p.niveau}`, title: m.nom, style: { '--part': `${Math.round(p.part * 100)}%` }, data: { cle: `metier-${id}` }, onclick: () => { Object.assign(e, { metier: id, montres: 0 }); c.rafraichir(); } }, iconeObjet(m, 40), h('span', { 'aria-hidden': 'true' }, p.niveau));
    })));
    const m = systeme.metier(e.metier), p = systeme.progresMetier(a, e.metier), detail = m.genre === 'recolte' ? recoltes(a, e.metier) : fabrications(c, e, a);
    c.corps.append(h('div.colonnes', null,
      h('section', { 'aria-label': 'Tes métiers' }, GENRES.map(([id, titre]) => rang(id, titre)),
        h('article.fiche-metier', null, h('span.fiche-metier__image', null, iconeObjet(m, 58)), h('div', null, h('h3', null, m.nom), h('p', null, fr(m.texte))),
          h('div.fiche-metier__xp', null, h('b', null, `Niveau ${p.niveau}`), jauge(p.xp, p.total, { genre: 'metier', texte: `${nombre(p.xp)} / ${nombre(p.total)} XP` })), detail.palier), blocTenue(a, e.metier)),
      h('section', { 'aria-label': m.genre === 'recolte' ? 'À récolter' : 'À fabriquer' }, detail.liste)));
  }
});

interface Detail { palier: Enfant; liste: Enfant }
const palier = (niveau: number, noms: string[], icone: HTMLElement): HTMLElement => h('p.fiche-metier__palier', null, icone, h('span', null, h('small', null, `Au niveau ${niveau}`), h('strong', null, fr(noms.length > 2 ? `${noms.slice(0, 2).join(', ')} et ${pluriel(noms.length - 2, 'autre')}` : noms.join(' et ')))));

function recoltes(a: Artisan, id: MetierId): Detail {
  const l = D.tout.recoltes.filter(r => r.metier === id).sort((x, y) => x.niveau - y.niveau), suivante = l.find(r => !systeme.peutRecolter(a, r).ok);
  return {
    palier: suivante ? palier(suivante.niveau, [suivante.nom], iconeObjet(systeme.objet(suivante.objet), 40)) : null,
    liste: l.length ? [titreSection('À récolter', `${l.filter(r => systeme.peutRecolter(a, r).ok).length} sur ${l.length}`), h('div.a-recolter', null, l.map(r => {
      const def = systeme.objet(r.objet), ok = systeme.peutRecolter(a, r).ok, [min, max] = r.quantite, double = Math.round(systeme.coupDoeil(a, r) * 100);
      return ligne({
        icone: iconeObjet(def, 44), titre: fr(r.nom), grise: !ok, cle: `recolte-${r.id}`, clic: () => { void ouvrirPanneau('fiche-objet', { ref: r.objet }); },
        detail: ok ? fr(`${min === max ? min : `${min} à ${max}`} par récolte, et le double ${double} fois sur 100.`) : `Demande le niveau ${r.niveau}.`,
        droite: ok ? h('span.niveau-metier', null, `niv. ${r.niveau}`) : [iconeUi('menu-verrou', 22), h('span.niveau-metier', null, `niv. ${r.niveau}`)]
      });
    })), h('p.pied__note', null, 'Plus ton métier monte, plus le panier se remplit.')] : vide('Rien ne pousse encore pour ce métier.', 'menu-metiers')
  };
}

function fabrications(c: Contexte<unknown>, e: Etat, a: Artisan): Detail {
  const l = systeme.recettes(a, e.metier), sues = l.filter(x => x.niveauOk).reverse(), apres = l.filter(x => !x.niveauOk), n = apres[0]?.recette.niveau, prochaines = apres.filter(x => x.recette.niveau === n), nom = (x: typeof l[number]) => systeme.objet(x.recette.objet).nom;
  if (!l.length) return { palier: null, liste: vide('Ce carnet est encore vide.', 'menu-metiers') };
  const casier = (x: typeof l[number]): HTMLElement => {
    const def = systeme.objet(x.recette.objet), b = caseObjet(def, { grise: !x.niveauOk, cle: `recette-${x.recette.id}`, coin: h('span.case-objet__niv', { 'aria-hidden': 'true' }, x.recette.niveau), clic: () => { void ouvrirPanneau('fiche-recette', { recette: x.recette.id, lecture: !aLEtabli() }); } });
    b.title = fr(def.nom);
    b.setAttribute('aria-label', fr(`${def.nom}, niveau ${x.recette.niveau}${x.niveauOk ? '' : ', pas encore appris'}`));
    return b;
  };
  const grille = h('div.grille-objets.grille-recettes');
  parLots(c, grille, sues, casier);
  return {
    palier: n === undefined ? null : palier(n, prochaines.map(nom), iconeObjet(systeme.objet(prochaines[0]!.recette.objet), 40)),
    liste: [h('div.offres__tete', null, titreSection('Recettes', `${sues.length} sur ${l.length}`), bouton('Le carnet', { genre: 'cuivre', petit: true, icone: 'menu-metiers', cle: 'carnet', etiquette: 'Feuilleter le carnet de recettes', clic: () => { void ouvrirPanneau('etabli', { metier: e.metier, lecture: !aLEtabli() }); } })),
      apres.length ? [h('p.sous-titre', null, 'Bientôt'), h('div.grille-objets.grille-recettes', null, apres.slice(0, 12).map(casier))] : null, sues.length ? [apres.length ? h('p.sous-titre', null, 'Déjà appris') : null, grille] : null]
  };
}
