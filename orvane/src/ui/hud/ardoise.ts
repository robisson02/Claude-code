// L'ardoise du combat, au-dessus de la barre : une phrase d'aide, le sort choisi, ou ce que va faire le geste préparé.
import type { InfosCombat } from '../../types/api';
import type { Combattant, EtatCombat } from '../../combat/types';
import type { SortDef } from '../../types/contenu';
import { D } from '../../donnees';
import { iconeObjet, iconeSort, iconeUi } from '../../rendu/icones';
import { h, type Enfant } from '../dom';
import { fr } from '../composants';
import { texteRayon } from './cases';
import { portraitDe } from './frise';
import { partie, poserAttribut } from './outils';
import { texteApercu, type Ligne } from './texte-apercu';

const LIGNES_MAX = 4;
const LANCERS: Record<SortDef['lancer'], string> = { libre: '', ligne: 'en ligne', diagonale: 'en diagonale', 'ligne+diagonale': 'en ligne ou en diagonale' };
export const faitsSort = (s: SortDef, rayonMax = s.rayon.max): string =>
  [`${s.cm} CM`, texteRayon({ ...s.rayon, max: rayonMax }), LANCERS[s.lancer], s.vue || rayonMax < 2 ? '' : 'par-dessus les obstacles'].filter(Boolean).join(', ');

const ligne = (l: Ligne, etat: EtatCombat): HTMLElement => {
  const c = l.id ? etat.combattants.find(x => x.id === l.id) : null;
  return h('li', { class: `cible${l.id ? (l.allie ? ' cible--ami' : ' cible--ennemi') : ' cible--note'}` }, c ? portraitDe(c, 30) : null,
    h('span.cible__texte', null, h('span.cible__nom', null, fr(l.nom)), l.mots.map(m => h(`span.mot.mot--${m.ton}`, m.ton === 'maitre' ? { 'aria-label': `coup de maître ${m.texte}` } : null, m.ton === 'maitre' ? iconeUi('menu-succes', 16) : null, fr(m.texte)))));
};

export interface GesteDeBoss { id: string; nom: string; texte: string; cm: number }
interface Vue { etat: EtatCombat; infos: InfosCombat; moi: Combattant | null; phrase: string; refus: boolean; action: GesteDeBoss | null }

export function creerArdoise(annuler: () => void): { racine: HTMLElement; maj(v: Vue): void } {
  const racine = h('div.dit', { role: 'status' }), redessiner = partie(racine);
  const tete = (icone: HTMLElement | null, titre: string, note: string): Enfant => h('div.dit__tete', null, icone, h('span.dit__titres', null, h('strong', null, fr(titre)), note ? h('small', null, fr(note)) : null),
    h('button.dit__annuler', { type: 'button', onclick: annuler, data: { cle: 'annuler' } }, 'Annuler'));
  return {
    racine,
    maj({ etat, infos, moi, phrase, refus, action }) {
      if (action) {
        poserAttribut(racine, 'data-genre', 'sort');
        racine.hidden = false;
        redessiner(`${action.id}/${phrase}`, () => [tete(iconeUi('menu-comptoir', 36), action.nom, action.cm ? `${action.cm} CM` : 'gratuit'), h('p.dit__effet', null, fr(action.texte)), refus ? h('p.dit__phrase', null, fr(phrase)) : null]);
        return;
      }
      const a = infos.apercu, sort = infos.choisi ? moi?.sorts.find(s => s.id === infos.choisi) : undefined, objet = infos.choisi && !sort && D.existe('objet', infos.choisi) ? D.objet(infos.choisi) : null;
      const icone = () => (sort ? iconeSort(sort, 38) : objet ? iconeObjet(objet, 38) : iconeUi('ui-pas', 34)), nom = sort?.nom ?? objet?.nom ?? 'Ce geste';
      poserAttribut(racine, 'data-genre', refus ? 'refus' : a ? 'apercu' : sort || objet ? 'sort' : 'aide');
      racine.hidden = !a && !sort && !objet && !phrase;
      if (a) {
        const t = texteApercu(a, nom), cle = JSON.stringify([infos.choisi, t, refus ? phrase : '']);
        redessiner(cle, () => {
          const reste = t.lignes.length - LIGNES_MAX, vues = reste > 0 ? t.lignes.slice(0, LIGNES_MAX - 1) : t.lignes;
          return [tete(icone(), t.titre, t.note), h('ul.dit__cibles', null, vues.map(l => ligne(l, etat)), reste > 0 ? h('li.cible.cible--note', null, `… et ${reste + 1} autres`) : null), refus ? h('p.dit__phrase', null, fr(phrase)) : null];
        });
      } else if (sort || objet) {
        const portee = moi && infos.moi && sort ? sort.rayon.max + (sort.rayon.modifiable ? Math.max(0, moi.carac.rayon) : 0) : sort?.rayon.max;
        redessiner(JSON.stringify([infos.choisi, phrase, portee]), () => [
          tete(icone(), nom, sort ? faitsSort(sort, portee) : ''), sort?.texte ? h('p.dit__effet', null, fr(sort.texte)) : objet?.texte ? h('p.dit__effet', null, fr(objet.texte)) : null,
          h('p.dit__phrase', null, fr(phrase || 'Touche une case dorée.'))]);
      } else redessiner(phrase, () => h('p.dit__phrase', null, fr(phrase)));
    }
  };
}
