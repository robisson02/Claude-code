// Le journal du combat : qui a fait quoi, manche après manche. Il s'écrit tout seul pendant que les autres jouent.
import '../styles/journal.css';
import { D } from '../../donnees';
import { iconeElement, iconeObjet, iconeSort, iconeUi } from '../../rendu/icones';
import { nomEtat } from '../../combat/constantes';
import { bouton, vide } from '../composants';
import { h, type Enfant } from '../dom';
import { portraitDe } from '../hud/frise';
import { journal, parCible, type ActionNotee, type Journal, type Qui, type TourNote } from '../hud/journal';
import { definirPanneau } from '../panneaux';

/** On ouvre sur les dernières manches ; les plus vieilles attendent derrière un bouton. */
const PAR_PAGE = 4, RYTHME = 600;
/** Ce qui n'a pas d'image à soi : un pas, un piège, une parole de boss… */
const SIGNES: Partial<Record<ActionNotee['genre'], string>> = { pas: 'ui-pas', sol: 'ui-sablier', etat: 'ui-sablier', boss: 'menu-messages' };

const portrait = (j: Journal, q: Qui, taille: number): Enfant => { const c = j.gens.get(q); return c ? portraitDe(c, taille) : null; };
function icone(a: ActionNotee): Enfant {
  if (a.sort) return iconeSort(a.sort, 28);
  if (a.ref && D.existe('objet', a.ref)) return iconeObjet(D.objet(a.ref), 28);
  if (a.genre === 'etat' && a.texte === nomEtat.brule) return iconeElement('F', 24);
  const signe = SIGNES[a.genre];
  return signe ? iconeUi(signe, 24) : null;
}
function ligne(j: Journal, t: TourNote, a: ActionNotee): HTMLElement {
  const lui = a.acteur ?? t.qui;
  return h('li.journal__action', { data: { genre: a.genre } }, h('span.journal__icone', { 'aria-hidden': 'true' }, icone(a)), h('div', null,
    a.texte ? h('p', null, a.acteur ? h('span.journal__acteur', null, `${j.nom(a.acteur)} : `) : null, h('strong', null, a.texte), a.maitre ? h('em.journal__maitre', null, 'Coup de maître') : null, a.detail ? h('span.journal__detail', null, ` ${a.detail}`) : null) : null,
    parCible(a.effets).map(({ cible, l }) => h('p.journal__cible', { data: { camp: j.camp(cible) } }, h('span.journal__tete', { 'aria-hidden': 'true' }, portrait(j, cible, 24)),
      h('span', { class: cible === lui ? 'lu' : 'journal__nom' }, `${j.nom(cible)} `), l.map(e => h('span.journal__effet', { data: { ton: e.ton } }, e.texte))))));
}
const tour = (j: Journal, t: TourNote): HTMLElement => h('section.journal__tour', { data: { camp: t.qui ? j.camp(t.qui) : null } },
  t.qui ? h('h4', null, h('span.journal__portrait', { 'aria-hidden': 'true' }, portrait(j, t.qui, 38)), h('span', null, j.nom(t.qui))) : null,
  t.actions.length ? h('ol', null, t.actions.map(a => ligne(j, t, a))) : h('p.journal__rien', null, t.fini ? 'Passe son tour.' : 'Réfléchit…'));

definirPanneau({
  nom: 'journal', titre: 'Journal du combat', icone: 'menu-messages', forme: 'feuille', fige: true,
  rendre(c) {
    const j = journal();
    if (!j.manches.some(m => m.tours.length)) { c.corps.append(vide('Rien à raconter pour l’instant : personne n’a encore joué.', 'menu-messages')); return; }
    let montrees = Number(c.etat.montrees) || PAR_PAGE, vue = -1, combien = j.manches.length;
    // Un tour déjà écrit ne se redessine que s'il s'y est passé quelque chose.
    const faits = new Map<TourNote, { n: number; e: HTMLElement }>(), hote = h('div.journal');
    const dessine = (t: TourNote): HTMLElement => {
      const n = t.actions.reduce((s, a) => s + 1 + a.effets.length * 100 + a.effets.reduce((x, e) => x + e.texte.length, 0) + (a.pas ?? 0) * 7, t.fini ? 1e6 : 0), deja = faits.get(t);
      if (deja?.n === n) return deja.e;
      const e = tour(j, t); faits.set(t, { n, e }); return e;
    };
    /** `suivre` : on lit la dernière ligne, elle reste en vue. `lire` : on lit plus haut, rien ne bouge sous les yeux. `remonter` : les manches d'avant arrivent au-dessus. */
    const ecrire = (comment: 'suivre' | 'lire' | 'remonter'): void => {
      vue = j.version;
      if (comment === 'lire') montrees += j.manches.length - combien;
      combien = j.manches.length;
      const reste = j.manches.length - montrees, { scrollTop: ici, scrollHeight: haut } = c.corps;
      hote.replaceChildren(...(reste > 0 ? [bouton(reste > 1 ? `Les ${reste} manches d’avant` : 'La manche d’avant', { petit: true, cle: 'avant', clic: () => { c.etat.montrees = montrees += PAR_PAGE * 2; ecrire('remonter'); } })] : []),
        ...j.manches.slice(-montrees).filter(m => m.tours.length).map(m => h('section.journal__manche', null, h('h3', null, h('span', null, `Manche ${m.n}`)), m.tours.filter(t => t.qui || t.actions.length).map(dessine))));
      c.corps.scrollTop = comment === 'suivre' ? c.corps.scrollHeight : comment === 'lire' ? ici : c.corps.scrollHeight - haut + ici;
    };
    c.corps.append(hote);
    ecrire('lire');
    if (!c.etat.ouvert) { c.etat.ouvert = true; requestAnimationFrame(() => { c.corps.scrollTop = c.corps.scrollHeight; }); }
    const minuterie = window.setInterval(() => { if (j.version !== vue) { const { scrollHeight: H, scrollTop: y, clientHeight: v } = c.corps; ecrire(H - y - v < 60 ? 'suivre' : 'lire'); } }, RYTHME);
    c.quitter(() => clearInterval(minuterie));
  }
});
