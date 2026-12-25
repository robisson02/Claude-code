// La frise des tours : qui joue, dans quel ordre, avec combien de Victuailles. Un portrait touché montre son propriétaire ;
// le numéro de la manche ouvre le journal du combat.
import { CLASSES } from '../../types/commun';
import type { ApparenceArtisan } from '../../types/etat';
import { heureDePointe } from '../../combat/constantes';
import type { Combattant, EtatCombat } from '../../combat/types';
import { h, mouvementReduit } from '../dom';
import { decorPeint, iconeDecor, portraitArtisan, portraitExiste, portraitMonstre } from '../../rendu/icones';
import { dessinRenfort } from '../../rendu/monstres';
import { jeu } from '../../noyau/jeu';
import { partie, poserAttribut, poserStyle, poserTexte } from './outils';

const ORDINAIRE: ApparenceArtisan = { sexe: 'h', peau: '#E3BC94', cheveux: '#6B4A2E', yeux: '#4A3222', tenue: ['#F4EBDD', '#FFFDF8', '#FFFFFF'] };
/** Le portrait d'un combattant ; un Ustensile montre l'objet qu'on voit au sol. Sans dessin du tout, sa première lettre. */
export function portraitDe(c: Combattant, taille: number): HTMLElement {
  const a = jeu.charge && c.genre === 'artisan' ? jeu.compte.artisans.find(x => x.id === c.id) : undefined;
  // Au Concours, les adversaires sont des artisans aussi : « artisan.<classe> ».
  const classe = a?.classe ?? c.classe ?? CLASSES.find(x => c.dessin === `artisan.${x}`);
  if (classe) return portraitArtisan(a ?? { classe, apparence: ORDINAIRE }, taille);
  const renfort = c.genre === 'commis' || c.genre === 'ustensile' ? dessinRenfort(c.nom, c.dessin) : null, id = [c.dessin, c.monstre, renfort].find(x => x && portraitExiste(x));
  if (!id && renfort && decorPeint(renfort)) return iconeDecor(renfort, taille);
  return id ? portraitMonstre(id, taille) : h('span.portrait-lettre', { 'aria-hidden': 'true', style: { width: `${taille}px`, height: `${taille}px`, 'font-size': `${taille * .5}px` } }, c.nom.charAt(0));
}
/** Le plus de Victuailles qu'il puisse encore avoir. */
export const maxUtile = (c: Combattant): number => Math.max(1, c.victuaillesMax - c.entame);
export const bouclierDe = (c: Combattant): number => c.boucliers.reduce((n, b) => n + b.restant, 0);

export function creerFrise(regarder: (id: string) => void, raconter: () => void): { racine: HTMLElement; maj(etat: EtatCombat, actif: string | null, regarde: string | null): void } {
  const liste = h('ol.frise', { 'aria-label': 'Ordre des tours' }), manche = h('button.frise-manche', { type: 'button', onclick: raconter, data: { cle: 'journal' } }, h('small', null, 'Manche'), h('strong', null, '1'), h('em', { hidden: true })), redessiner = partie(liste), pions = new Map<string, HTMLElement>();
  let dernierActif: string | null = null;
  const pion = (c: Combattant): HTMLElement => h('li', { class: `pion pion--${c.camp === 'artisans' ? 'ami' : 'ennemi'}${c.boss ? ' pion--boss' : ''}` },
    h('button.pion__bouton', { type: 'button', onclick: () => regarder(c.id), data: { cle: `pion-${c.id}` } }, h('span.pion__anneau'), h('span.pion__portrait', null, portraitDe(c, 38)), h('span.pion__ordre', { hidden: true })));

  return {
    racine: h('div.frise-rail', { data: { occupe: 'oui' } }, manche, liste),
    maj(etat, actif, regarde) {
      const placement = etat.phase === 'miseEnPlace', ordre = placement ? etat.combattants.map(c => c.id) : etat.frise;
      const l = ordre.flatMap(id => etat.combattants.find(c => c.id === id) ?? []).filter(c => c.vivant && c.genre !== 'ustensile'), k = etat.commande;
      const [, rang, pointe] = manche.children as unknown as [HTMLElement, HTMLElement, HTMLElement], pct = heureDePointe(etat.manche);
      poserTexte(rang, String(Math.max(1, etat.manche)));
      poserAttribut(manche, 'aria-label', `Manche ${Math.max(1, etat.manche)}${pct ? `, heure de pointe : tous les coups font ${pct} % de plus` : ''}. Ouvrir le journal du combat`);
      pointe.hidden = !pct;
      if (pct) poserTexte(pointe, `+${pct}\u00a0%`);
      manche.hidden = placement;
      redessiner(l.map(c => `${c.id}/${c.monstre ?? c.nom}`).join(), () => { pions.clear(); dernierActif = null; return l.map(c => { const e = pion(c); pions.set(c.id, e); return e; }); });
      for (const c of l) {
        const e = pions.get(c.id)!, b = e.firstElementChild as HTMLElement, max = maxUtile(c), vie = Math.max(0, c.victuailles), rang = k?.choisie === 'a-la-chaine' && k.respectee !== false ? (k.ordre ?? []).slice(k.prochain ?? 0).indexOf(c.id) : -1, o = b.querySelector<HTMLElement>('.pion__ordre')!;
        poserStyle(e, '--vie', String(Math.min(1, vie / max)));
        poserAttribut(e, 'data-actif', c.id === actif ? 'oui' : null);
        poserAttribut(e, 'data-bouclier', bouclierDe(c) > 0 ? 'oui' : null);
        poserAttribut(b, 'aria-pressed', String(c.id === regarde));
        poserAttribut(b, 'aria-label', `${c.nom}, ${vie} Victuailles sur ${max}${c.id === actif ? ', c’est son tour' : ''}`);
        o.hidden = rang < 0;
        if (rang >= 0) poserTexte(o, String(rang + 1));
      }
      if (actif !== dernierActif) {
        dernierActif = actif;
        const e = actif ? pions.get(actif) : null;
        if (e) liste.scrollTo({ left: e.offsetLeft - liste.clientWidth / 2 + e.offsetWidth / 2, top: e.offsetTop - liste.clientHeight / 2 + e.offsetHeight / 2, behavior: mouvementReduit() ? 'auto' : 'smooth' });
      }
    }
  };
}
