// L'élevage à l'écran : les repas d'une mascotte ou d'une monture, sur sa fiche, et ce qu'on fait d'une friandise.
import { systeme } from '../../../systeme';
import { D } from '../../../donnees';
import { jeu } from '../../../noyau/jeu';
import { message } from '../../../noyau/bus';
import { nombre, pluriel } from '../../../noyau/textes';
import type { ObjetDef } from '../../../types/contenu';
import type { Artisan, InstanceObjet } from '../../../types/etat';
import { son } from '../../../audio';
import { iconeObjet } from '../../../rendu/icones';
import { h } from '../../dom';
import { bouton, fr, jauge, ligne, titreSection } from '../../composants';
import { choisir } from '../../base/boites';
import { ouvrirPanneau, type Contexte } from '../../panneaux';
import { iconeCarac, texteStat, triees, type Stats } from './mots';
import { dire } from './pieces';

const note = (texte: string): HTMLElement => h('p.page-sort__note', null, fr(texte));
const gains = (s: Stats): HTMLElement => h('div.total', null, triees(s).map(([x, v]) => h('span.total__un', null, iconeCarac(x, 20), texteStat(x, v))));

/** Donne, et le dit : ce qui manque encore, ou la bonne nouvelle. */
function servir(a: Artisan, bete: InstanceObjet, friandise: string, n: number): void {
  const r = systeme.nourrir(jeu.compte, a, bete.uid, friandise, n);
  if (!dire(r)) return;
  son.jouer('calin');
  const { reste } = systeme.croissance(bete);
  if (!r.grandi) message(fr(`${systeme.objet(bete.ref).nom} se régale. Encore ${pluriel(reste, 'friandise')} avant de grandir.`), 'succes');
}

/** « Ses repas » : où elle en est, ce que cela lui donne, et de quoi la nourrir. */
export function blocRepas(c: Contexte<unknown>, a: Artisan, def: ObjetDef, inst: InstanceObjet | undefined): HTMLElement[] {
  const plats = D.tout.objets.filter(o => o.repas && o.repas.jusqua >= def.niveau).sort((x, y) => x.repas!.jusqua - y.repas!.jusqua || x.prix - y.prix), simple = plats[0];
  const piste = simple ? [ligne({ icone: iconeObjet(simple, 40), titre: fr(simple.nom), detail: fr(`Friandise d’Éleveur, niveau ${simple.niveau}`), cle: 'friandise', clic: () => { void ouvrirPanneau('fiche-objet', { ref: simple.id }); } })] : [];
  if (!inst) return [titreSection('Ses repas'), note('Nourrie de friandises, cette bête grandit cinq fois. Chaque fois, elle donne un peu plus, jusqu’à 30 %.'), ...piste];
  const k = systeme.croissance(inst), aDonner = systeme.friandisesPour(a, inst);
  const tete = titreSection('Ses repas', `${k.mange} / ${k.total}`);
  if (!k.reste) return [tete, note('Cette bête a fini de grandir. Grâce à ses repas, elle donne en plus :'), gains(k.gain)];
  return [
    tete,
    h('div.repas', null, jauge(k.mange, k.total, { genre: 'quete', texte: null }), k.paliers.slice(0, -1).map(n => h('i', { class: n <= k.mange ? 'est-passe' : null, style: { left: `${(100 * n) / k.total}%` } }))),
    note(`Encore ${pluriel(k.reste, 'friandise')} avant de grandir. Ses repas lui donneront alors :`),
    gains(k.bientot),
    ...(aDonner.length ? aDonner.slice(0, 4).map(f => {
      const plat = systeme.objet(f.ref), n = Math.min(f.n, k.reste);
      return ligne({
        icone: iconeObjet(plat, 40), titre: fr(plat.nom), detail: `${nombre(f.n)} dans le sac`, cle: `plat-${f.ref}`,
        droite: h('span.repas__donner', null, bouton('Donner', { genre: 'principal', petit: true, cle: `donner-${f.ref}`, clic: () => { servir(a, inst, f.uid, 1); c.rafraichir(); } }), n > 1 ? bouton(`× ${n}`, { genre: 'cuivre', petit: true, cle: `donner-n-${f.ref}`, etiquette: `En donner ${n}`, clic: () => { servir(a, inst, f.uid, n); c.rafraichir(); } }) : null)
      });
    }) : [note('Tu n’as pas de friandise à son goût. La plus simple :'), ...piste])
  ];
}

/** Sur la fiche d'une friandise : qui en mange. */
export const blocFriandise = (def: ObjetDef): HTMLElement => h('ul.effets-objet', null, h('li', null, fr(`Fait grandir les mascottes et les montures, jusqu’au niveau ${def.repas!.jusqua}`)));

/** Du sac à la gamelle : on choisit qui mange, s'il y a le choix. */
export async function donnerABete(a: Artisan, friandise: InstanceObjet): Promise<void> {
  const betes = systeme.betesPour(a, friandise.ref), plat = systeme.objet(friandise.ref);
  if (!betes.length) { son.jouer('refus'); message(fr(`Aucune bête à toi n’en veut : il en faut une de niveau ${plat.repas!.jusqua} ou moins, qui grandit encore.`), 'info'); return; }
  const choix = betes.length === 1 ? betes[0]!.uid : await choisir('Qui la mange ?', betes.slice(0, 12).map(b => {
    const k = systeme.croissance(b);
    return { id: b.uid, texte: systeme.objet(b.ref).nom, detail: `Repas ${k.mange} sur ${k.total} : encore ${k.reste} avant de grandir` };
  }), { annuler: 'Personne' });
  const bete = betes.find(b => b.uid === choix);
  if (bete) servir(a, bete, friandise.uid, 1);
}
