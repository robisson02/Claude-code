// Le Concours des Halles : ta cote, trois brigades à l'affiche, et le classement.
import { systeme } from '../../systeme';
import { D } from '../../donnees';
import { jeu } from '../../noyau/jeu';
import { nombre, pluriel } from '../../noyau/textes';
import { iconeUi, portraitArtisan } from '../../rendu/icones';
import type { BrigadeAdverse } from '../../systeme/concours';
import { bouton, pastille, titreSection, vide } from '../composants';
import { h } from '../dom';
import { definirPanneau } from '../panneaux';
import { demander, fr } from './monde/commun';

/** Ce que valent des chances de gagner, en un mot. */
const avis = (p: number): [string, 'ok' | 'or' | 'non'] => (p >= .62 ? ['À ta portée', 'ok'] : p >= .4 ? ['Ça va être serré', 'or'] : ['Du gros calibre', 'non']);
const enieme = (n: number): string => (n === 1 ? '1er' : `${n}e`);

function affiche(b: BrigadeAdverse, engager: () => void): HTMLElement {
  const [mot, genre] = avis(b.chances);
  return h('article.affiche', null, h('header', null, h('h3', null, fr(b.nom)), h('span.affiche__cote', null, h('small', null, 'cote'), h('b', null, nombre(b.cote)))),
    h('ul.affiche__gens', { class: b.artisans.length > 3 ? 'affiche__gens--quatre' : '' }, b.artisans.map(a => h('li', null, h('span.affiche__rond', null, portraitArtisan(a, 54)), h('div', null, h('strong', null, a.nom), h('small', null, D.classe(a.classe).nom), h('small', null, `niv. ${a.niveau}`))))),
    h('footer', null, h('div', null, pastille(mot, genre), h('p', null, 'Ta cote : ', h('b.gain', null, `+${b.gain}`), ' ou ', h('b.perte', null, `−${Math.abs(b.perte)}`))), bouton('Affronter', { genre: 'principal', icone: 'ui-epee', cle: `contre-${b.id}`, etiquette: `Affronter ${b.nom}`, clic: engager })));
}

definirPanneau({
  nom: 'concours', titre: 'Le Concours des Halles', icone: 'ui-epee',
  rendre(c) {
    if (!jeu.charge || !jeu.compte.artisans.length) { c.corps.append(vide('Les Halles ouvrent dès qu’il y a un artisan pour s’y présenter.', 'ui-epee')); return; }
    const v = systeme.concours(jeu.compte), joues = v.victoires + v.defaites, moi = v.rang - 1, tout = !!c.etat.tout, serie = Math.abs(v.serie);
    const estrade = h('div.estrade', null, h('span.estrade__cote', null, h('small', null, 'ta cote'), h('b', null, nombre(v.cote))),
      h('div', null, h('strong', null, `${enieme(v.rang)} sur ${v.total}`), h('p', null, joues ? `${pluriel(v.victoires, 'victoire', 'victoires')}, ${pluriel(v.defaites, 'défaite', 'défaites')}` : 'Aucun match pour l’instant'),
        serie > 1 ? h('p.estrade__serie', { class: v.serie > 0 ? 'estrade__serie--feu' : '' }, iconeUi(v.serie > 0 ? 'el-feu' : 'el-eau', 24), v.serie > 0 ? `${serie} victoires d’affilée` : `${serie} défaites d’affilée`) : null));
    // Le podium et les voisins ; le reste sur demande.
    const visible = (i: number) => tout || i < 3 || Math.abs(i - moi) <= 2, rangs: (HTMLElement | null)[] = [];
    v.classement.forEach((l, i) => {
      if (!visible(i)) { if (visible(i - 1)) rangs.push(h('li.classement__trou', { 'aria-hidden': 'true' }, '…')); return; }
      rangs.push(h('li', { class: `${l.toi ? 'classement__toi ' : ''}${i < 3 ? `classement__podium classement__podium--${i + 1}` : ''}` }, h('span.classement__rang', null, l.rang), h('strong', null, l.toi ? 'Ta brigade' : fr(l.nom)), h('b', null, nombre(l.cote))));
    });
    c.corps.append(estrade,
      h('section', null, titreSection('À l’affiche'), h('div.affiches', null, v.adversaires.map(b => affiche(b, () => { c.fermer(); demander({ quoi: 'concours', adversaire: b.id }); }))),
        h('p.note', null, 'On s’y présente le ventre plein, et ça ne coûte rien. Mais quitter un match, c’est le perdre.')),
      h('section', null, titreSection('Le classement'), h('ol.classement', null, rangs), h('div.rangee', null, bouton(tout ? 'Ne garder que les voisins' : 'Voir tout le classement', { genre: 'ardoise', cle: 'tout', clic: () => { c.etat.tout = !tout; c.rafraichir(); } }))));
  }
});
