// La tenue d'un métier : ses quatre pièces, celles qu'on a déjà, et ce qu'elles apportent au métier.
import { systeme } from '../../../systeme';
import type { MetierId } from '../../../types/contenu';
import type { Artisan } from '../../../types/etat';
import { h } from '../../dom';
import { bouton, caseObjet, fr, titreSection } from '../../composants';
import { ouvrirPanneau } from '../../panneaux';

const doubler = (id: MetierId): string => (systeme.metier(id).genre === 'recolte' ? 'de doubler une récolte' : 'de réussir un tour de main');
const dit = (id: MetierId, n: { xp: number; double: number }): string => `+${n.xp} % d’XP de métier, et ${n.double} chances sur 100 de plus ${doubler(id)}`;
/** Où l'on en est, et ce que donnerait la pièce suivante. */
export function texteTenue(a: Artisan, id: MetierId): string {
  const t = systeme.tenue(a, id);
  if (!t) return '';
  const n = t.aSoi.length, N = t.def.pieces.length;
  return n >= N ? `Tu as tout : ${dit(id, t)}.` : n ? `Tu en as ${n} sur ${N} : ${dit(id, t)}. Au complet : +${systeme.paliersTenue(N).xp} % et ${systeme.paliersTenue(N).double} sur 100.` : `Au complet : ${dit(id, systeme.paliersTenue(N))}.`;
}
export const metierTenue = (id: MetierId): HTMLElement => bouton(`Voir le métier de ${systeme.metier(id).nom}`, { genre: 'cuivre', petit: true, icone: 'menu-metiers', cle: 'vers-metier', clic: () => { void ouvrirPanneau('metiers', { metier: id }); } });

/** Dans le panneau des métiers. */
export function blocTenue(a: Artisan, id: MetierId): HTMLElement[] {
  const t = systeme.tenue(a, id);
  if (!t) return [];
  return [
    titreSection(fr(t.def.nom), `${t.aSoi.length} / ${t.def.pieces.length}`),
    h('div.garde-robe', null, t.def.pieces.map(x => {
      const o = systeme.objet(x), la = t.aSoi.includes(x), b = caseObjet(o, { taille: 48, cle: `tenue-${x}`, clic: () => { void ouvrirPanneau('fiche-objet', { ref: x }); } });
      b.classList.add(la ? 'est-porte' : 'est-absent');
      b.title = `${fr(o.nom)}, ${la ? 'tu l’as' : 'à fabriquer'}`;
      b.setAttribute('aria-label', b.title);
      return b;
    })),
    h('p.tenue__dit', null, fr(texteTenue(a, id)))
  ];
}
