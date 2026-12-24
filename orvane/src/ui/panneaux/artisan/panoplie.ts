// Une panoplie : ses pièces (portées, au sac, à trouver) et ce que vaut chaque nombre de pièces.
import { systeme } from '../../../systeme';
import { EMPLACEMENTS } from '../../../systeme/constantes';
import { D } from '../../../donnees';
import type { Artisan, InstanceObjet } from '../../../types/etat';
import { iconeUi } from '../../../rendu/icones';
import { h } from '../../dom';
import { caseObjet, fr, titreSection } from '../../composants';
import { ouvrirPanneau } from '../../panneaux';
import { texteStat, triees } from './mots';
import { metierTenue, texteTenue } from './tenue';
import { lignesPanoplie } from './objets';

/** Mon exemplaire d'un objet : porté d'abord, sinon au sac. */
export const mien = (a: Artisan, ref: string): InstanceObjet | undefined => EMPLACEMENTS.map(p => a.equipement[p]).find(o => o?.ref === ref) ?? a.sac.find(o => o.ref === ref);

export function blocPanoplie(a: Artisan, id: string): HTMLElement[] {
  if (!D.existe('panoplie', id)) return [];
  const p = D.panoplie(id), portes = new Set(EMPLACEMENTS.flatMap(x => a.equipement[x]?.ref ?? [])), n = p.pieces.filter(x => portes.has(x)).length;
  const lignes = lignesPanoplie(id), atteint = Math.max(0, ...lignes.filter(x => x.n <= n).map(x => x.n));
  return [
    titreSection(fr(p.nom), `${n} / ${p.pieces.length}`),
    h('div.garde-robe', null, p.pieces.map(x => {
      const o = systeme.objet(x), moi = mien(a, x), au = !portes.has(x) && !!moi;
      const b = caseObjet(o, { taille: 48, cle: `piece-${x}`, clic: () => { void ouvrirPanneau('fiche-objet', moi ? { uid: moi.uid } : { ref: x }); }, coin: au ? h('span.garde-robe__sac', { 'aria-hidden': 'true' }, iconeUi('menu-sac', 20)) : null });
      b.classList.add(portes.has(x) ? 'est-porte' : au ? 'est-au-sac' : 'est-absent');
      b.title = `${o.nom}, ${portes.has(x) ? 'porté' : au ? 'dans ton sac' : 'à trouver'}`;
      b.setAttribute('aria-label', b.title);
      return b;
    })),
    h('div.paliers', null, lignes.map(x => h(`div.palier${x.n === atteint ? '.palier--atteint' : x.n < atteint ? '.palier--passe' : ''}`, null,
      h('b', { 'aria-label': `${x.n} pièces :` }, x.n), h('span', null, triees(x.bonus).map(([s, v]) => texteStat(s, v)).join(', '))))),
    ...(p.metier ? [h('p.tenue__dit', null, fr(`Tenue de ${systeme.metier(p.metier).nom} : ses pièces aident aussi ton métier, portées ou dans le sac. ${texteTenue(a, p.metier)}`)), metierTenue(p.metier)] : [])
  ];
}
