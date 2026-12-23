// La fiche courte du combattant qu'on regarde : de quoi décider vite. La fiche complète est au bestiaire.
import type { Combattant, EtatCombat } from '../../combat/types';
import type { ElementSort } from '../../types/commun';
import { nomEtat } from '../../combat';
import { nombre, pluriel } from '../../noyau/textes';
import { iconeUi } from '../../rendu/icones';
import { h } from '../dom';
import { bouton, element, fr, jauge } from '../composants';
import { montrerBulle } from '../base/bulles';
import { panneauExiste, ouvrirPanneau } from '../panneaux';
import { bouclierDe, maxUtile, portraitDe } from './frise';
import { ETATS_BONS, SENS_ETATS, texteBonus } from './mots';
import { partie } from './outils';

const ELEMENTS: readonly ElementSort[] = ['F', 'E', 'T', 'S', 'C', 'N'];
const nature = (c: Combattant): string => (c.boss ? 'Boss' : c.genre === 'artisan' ? 'Artisan' : c.genre === 'commis' ? 'Commis' : c.genre === 'ustensile' ? 'Ustensile' : c.camp === 'artisans' ? 'Allié' : 'Monstre');

export function creerFiche(fermer: () => void): { racine: HTMLElement; maj(etat: EtatCombat, regarde: string | null): void } {
  const racine = h('section.fiche', { 'aria-label': 'Combattant regardé', hidden: true }), redessiner = partie(racine);

  const dessiner = (c: Combattant) => {
    const garde = bouclierDe(c), max = maxUtile(c), etats = c.etats.map(e => {
      const nom = `${nomEtat[e.etat]}${e.couches > 1 ? ` × ${e.couches}` : ''}`, b = h('button', { class: `etat etat--${ETATS_BONS.includes(e.etat) ? 'bon' : 'mauvais'}`, type: 'button', onclick: () => montrerBulle(b, [h('strong', null, nom), h('p', null, fr(`${SENS_ETATS[e.etat]}.`))]) },
        nom, e.tours > 0 ? h('small', null, `${e.tours} t.`) : null);
      return b;
    }), bonus = c.bonus.map(b => h('span', { class: `etat etat--${b.valeur > 0 ? 'bon' : 'mauvais'}` }, texteBonus(b.carac, b.valeur), b.tours > 0 ? h('small', null, `${b.tours} t.`) : null));
    const caracs: [string, number, string?][] = [['Ouverture', c.carac.ouverture], ['Rideau', c.carac.rideau], ['Faux-fuyant', c.carac.fauxFuyant], ['Coup de maître', c.carac.coupDeMaitre, ' %'], ['Rayon', c.carac.rayon]];
    const complete = c.monstre && panneauExiste('fiche-monstre') ? bouton('Fiche complète', { genre: 'ardoise', petit: true, clic: () => { void ouvrirPanneau('fiche-monstre', { monstre: c.monstre, niveau: c.niveau, devant: true }); } }) : null;
    return [
      h('div.fiche__tete', null, h('span.fiche__portrait', null, portraitDe(c, 50)),
        h('span.fiche__noms', null, h('strong', null, c.nom), h('small', null, `${nature(c)}, niveau ${c.niveau}`)),
        h('button.fiche__fermer', { type: 'button', 'aria-label': 'Fermer la fiche', onclick: fermer }, iconeUi('menu-fermer', 26))),
      h('div.fiche__vie', null, jauge(Math.max(0, c.victuailles), max, { genre: 'vie', bouclier: garde, texte: `${nombre(Math.max(0, c.victuailles))} / ${nombre(max)}${garde ? ` + ${nombre(garde)}` : ''}` }),
        h('span.fiche__tour', { 'aria-label': `${c.cmBase} CM et ${c.pasBase} Pas par tour` }, iconeUi('ui-cm', 20), c.cmBase, iconeUi('ui-pas', 20), c.pasBase)),
      etats.length || bonus.length ? h('div.fiche__etats', null, etats, bonus) : null,
      h('ul.fiche__conservation', { 'aria-label': 'Conservation' }, ELEMENTS.filter(e => e !== 'N' || c.conservation.N).map(e => {
        const v = Math.round(c.conservation[e] ?? 0);
        return h('li', { data: { signe: v > 0 ? 'plus' : v < 0 ? 'moins' : 'nul' } }, element(e, 20), h('span', null, fr(`${v > 0 ? '+' : v < 0 ? '−' : ''}${Math.abs(v)} %`)));
      })),
      h('p.fiche__caracs', null, caracs.filter(([, v]) => v).map(([n, v, u]) => h('span', null, fr(`${n} `), h('b', null, `${nombre(v)}${u ? fr(u) : ''}`)))),
      c.maitre || complete ? h('div.fiche__pied', null, complete) : null
    ];
  };

  return {
    racine,
    maj(etat, regarde) {
      const c = regarde ? etat.combattants.find(x => x.id === regarde && x.vivant) : undefined;
      racine.hidden = !c;
      if (c) redessiner(JSON.stringify([c.id, c.victuailles, c.entame, c.cmBase, c.pasBase, c.etats, c.bonus, c.boucliers, c.conservation, c.carac]), () => dessiner(c));
    }
  };
}
/** Résumé des états d'un combattant, pour son propre pupitre : « Brûlé 2 », et la même chose en toutes lettres. */
export const resumeEtats = (c: Combattant): { court: string; texte: string; bon: boolean }[] => c.etats.map(e => {
  const nom = `${nomEtat[e.etat]}${e.couches > 1 ? ` × ${e.couches}` : ''}`;
  return { court: `${nom}${e.tours > 0 ? ` ${e.tours}` : ''}`, texte: `${nom}${e.tours > 0 ? ` pour ${pluriel(e.tours, 'tour')}` : ''}`, bon: ETATS_BONS.includes(e.etat) };
});
