// La fiche d'un sort : ce qu'il fait, chiffré pour l'artisan, où il porte, et ce que change l'autre version.
import '../styles/artisan.css';
import { systeme } from '../../systeme';
import { CONST } from '../../combat';
import { rangSort, rayonMax } from '../../combat/sorts';
import type { Sort } from '../../combat/interne';
import { contenuCourant } from '../../donnees';
import { jeu } from '../../noyau/jeu';
import { deQui } from '../../noyau/textes';
import { iconeObjet, iconeSort } from '../../rendu/icones';
import type { SortDef } from '../../types/contenu';
import type { Artisan } from '../../types/etat';
import { ajouter, h } from '../dom';
import { bouton, fr, pastille, titreSection } from '../composants';
import { definirPanneau, ouvrirPanneau } from '../panneaux';
import { banc, type Banc } from './artisan/banc';
import { nomElement, texteAiguisage } from './artisan/mots';
import { dire } from './artisan/pieces';
import { deElement, effetsDe, faits, listeEffets, planRayon, planZone, preparer, regles, resume, texteRayon, texteZone, zoneMontree } from './artisan/sorts';

/** `artisan` : celui dont on veut les chiffres (par défaut, celui qu'on joue s'il connaît ce sort). `choisir` : la fiche permet de changer de version. */
interface Props { sort: SortDef | string; artisan?: string; choisir?: boolean }

/** L'artisan qui peut lancer ce sort : celui demandé, celui qu'on joue, sinon un autre de la brigade. */
function lanceur(s: SortDef, voulu: string | undefined): Artisan | null {
  if (!jeu.charge || !jeu.compte.artisans.length) return null;
  const demande = voulu ? jeu.compte.artisans.find(a => a.id === voulu) : undefined;
  if (demande) return demande;
  if (!s.classe || jeu.artisan.classe === s.classe) return jeu.artisan;
  return systeme.brigade(jeu.compte).find(a => a.classe === s.classe) ?? null;
}

definirPanneau<Props>({
  nom: 'fiche-sort', titre: 'Sort', forme: 'feuille',
  rendre(c) {
    const { sort } = c.props, def = typeof sort === 'string' ? contenuCourant().sorts.get(sort) : sort;
    if (!def) { requestAnimationFrame(c.fermer); return; }
    const a = lanceur(def, c.props.artisan), niveau = a?.niveau ?? def.niveau, b = banc(a, { classe: def.classe ?? 'levainqueur', niveau });
    const connu = a && (!def.classe || def.classe === a.classe) ? systeme.sortsConnus(a).find(x => x.base.id === def.id || x.declinaison?.id === def.id) ?? null : null;
    const version = connu ? (connu.declinaison?.id === def.id ? 'declinaison' : 'base') : null, s = preparer(version ? connu![version]! : def, niveau);
    const paire = connu?.declinaison ? preparer(version === 'base' ? connu.declinaison : connu.base, niveau) : null;
    const debloque = !connu || (version === 'base' ? connu.baseDebloquee : connu.declinaisonDebloquee), recette = version ? connu!.famille?.[version] : undefined, pris = !!connu && debloque && connu.choisi === version;

    const voir = (id: string) => { c.corps.scrollTop = 0; void ouvrirPanneau('fiche-sort', { ...c.props, sort: id }); };
    c.titre(fr(s.nom));
    const zone = zoneMontree(s), effets = effetsDe(b, s);
    ajouter(c.corps, [
      h('header.page-sort__tete', { style: { '--el': `var(--${s.element})`, '--elt': `var(--${s.element}t)` } },
        h('span.page-sort__image', null, iconeSort(s, 88)),
        h('div.page-sort__dit', null,
          h('div.page-sort__mentions', null, h(`span.pastille.pastille--el`, null, nomElement(s.element)), pastille(s.emplacement === 0 ? 'Coup d’outil' : recette ? 'Recette de famille' : s.declinaisonDe ? 'Déclinaison' : 'Sort de base'), pris ? pastille('Dans ta barre', 'or') : null, !debloque ? pastille(`Niveau ${s.niveau}`, 'non') : null),
          s.texte ? h('p.objet__texte', null, fr(s.texte)) : null)),
      h('ul.page-sort__faits', null, faits(b, s).map(f => h('li', null, f.icone, h('b', null, f.valeur), h('small', null, f.nom)))),
      titreSection('Ce qu’il fait'), listeEffets(effets), h('p.page-sort__note', null, fr(noteChiffres(b, a, s))),
      ...(connu?.aiguise ?? []).map(x => h('p.page-sort__note', { data: { aiguise: '' } }, iconeObjet(x.objet, 24), ' ', fr(`${x.objet.nom} : ${texteAiguisage(a ? systeme.aiguisagePour(a, x.bonus, version) : x.bonus)}.`))),
      titreSection('Où il porte'),
      s.cible === 'soi' && !zone ? null : h('div.page-sort__plans', null,
        s.cible === 'soi' ? null : h('figure', null, planRayon(b, s), h('figcaption', null, h('b', null, fr(texteRayon(s, rayonMax(b.moi, s)))), h('small', null, 'les cases que tu peux viser'))),
        zone ? h('figure', null, planZone(s, zone.zone), h('figcaption', null, h('b', null, fr(texteZone(zone.zone))), h('small', null, fr(zone.zone.baisse !== false && zone.zone.forme !== 'case' && aChiffres(s) ? `−${CONST.ZONE.baissePct} % par case loin du centre` : zone.pose ? 'autour de ce que tu poses' : s.touche === 'allies' ? 'tous les alliés dedans' : 'tous les ennemis dedans')))) : null),
      h('ul.page-sort__regles', null, regles(b, s).map(r => h('li', null, fr(r)))),
      ...(s.emplacement ? rangs(s, a) : []),
      ...(paire ? comparer(b, s, paire, connu![version === 'base' ? 'declinaison' : 'base']!, voir) : []),
      ...(recette && debloque ? [titreSection('Dans le carnet'), h('p.page-sort__change', null, fr(recette.trouve))] : [])
    ]);

    if (!connu) return;
    if (!debloque) ajouter(c.pied, h('p.pied__refus', null, fr(systeme.raisonVerrou(a!, connu, version!))));
    else if (c.props.choisir && !pris) ajouter(c.pied, bouton('Prendre ce sort', { genre: 'principal', icone: 'menu-valider', large: true, cle: 'prendre', clic: () => { dire(systeme.choisirSort(a!, connu.emplacement, version!), `« ${s.nom} » entre dans ta barre.`); } }));
    if (paire) ajouter(c.pied, bouton(fr(`Voir « ${paire.nom} »`), { genre: 'cuivre', large: true, cle: 'autre-version', clic: () => voir(paire.id) }));
  }
});

const aChiffres = (s: Sort): boolean => s.effets.some(b => b.type === 'degats' || b.type === 'soin' || (b.type === 'pose' && b.effets?.some(x => x.type === 'degats' || x.type === 'soin')));

/** Pour qui sont les chiffres, et ce qui les fait monter. */
function noteChiffres(b: Banc, a: Artisan | null, s: Sort): string {
  const el = s.element, bonus = (el === 'N' ? 0 : b.moi.affinites[el]) + b.moi.carac.levure;
  if (!a) return `Pour un débutant de niveau ${b.niveau}, sans équipement ni points placés.`;
  return aChiffres(s) && el !== 'N' ? `Chiffres ${deQui(a.nom)} : +${bonus} % avec son affinité ${deElement(el)} et sa Levure, face à un ennemi sans Conservation.` : `Chiffres ${deQui(a.nom)} hors combat.`;
}

/** Un sort s'améliore deux fois quand l'artisan le dépasse. */
function rangs(s: Sort, a: Artisan | null): HTMLElement[] {
  const rang = s.rang ?? 1, R = CONST.RANGS;
  const depuis = (r: number): number => { for (let n = s.niveau; n <= R.niveauMax; n++) if (rangSort(s.niveau, n) >= r) return n; return R.niveauMax; };
  return [titreSection('Son rang', a ? `rang ${rang} sur 3` : null), h('ol.page-sort__rangs', null, [1, 2, 3].map(r => h(`li${r === rang ? '.est-la' : r < rang ? '.est-fait' : ''}`, { 'aria-current': r === rang ? 'true' : null },
    h('b', null, `Niveau ${r === 1 ? s.niveau : depuis(r)}`), h('small', null, fr(r === 1 ? 'appris' : `effets + ${Math.round((R.multiplicateur[r]! - 1) * 100)} %${r === 3 && (contenuCourant().sorts.get(s.id)?.relance ?? 0) > 0 ? `, relance − ${R.baisseRelanceRang3}` : ''}`)))))];
}

/** L'autre version du même emplacement, ligne à ligne. */
function comparer(b: Banc, s: Sort, autre: Sort, brut: SortDef, voir: (id: string) => void): HTMLElement[] {
  const mots = (x: Sort): [string, string][] => {
    const r = resume(effetsDe(b, x)), f = faits(b, x), z = zoneMontree(x);
    return [['CM', String(x.cm)], ['Rayon', texteRayon(x, rayonMax(b.moi, x)).replace(/^Rayon /, '')], ['Zone', z ? texteZone(z.zone) : 'une case'], ['Élément', nomElement(x.element)], [r?.el || r?.maitre ? 'Chiffre' : 'Effet', r ? `${r.fort}${r.el ? '' : r.texte && r.fort.length < 12 ? ` ${r.texte}` : ''}` : '–'], ['Coup de maître', f[2]!.valeur], [f[3]!.nom === 'tour' ? 'Rythme' : 'Par tour', f[3]!.nom === 'tour' ? `un tour sur ${x.relance}` : f[3]!.valeur]];
  };
  const m = mots(s), n = mots(autre), dit = s.declinaisonDe ? s.change : brut.change;
  return [titreSection(!s.classe ? 'L’autre recette de la page' : s.declinaisonDe ? 'Le sort de base' : 'Sa déclinaison', `niveau ${autre.niveau}`),
    ...(dit ? [h('p.page-sort__change', null, fr(dit))] : []),
    h('table.page-sort__duel', null,
      h('thead', null, h('tr', null, h('td', null), [s, autre].map((x, i) => h('th', { scope: 'col' }, h(i ? 'button.page-sort__autre' : 'span', i ? { type: 'button', data: { cle: 'autre' }, onclick: () => voir(brut.id) } : null, iconeSort(x, 44), h('span', null, fr(x.nom))))))),
      h('tbody', null, m.map(([nom, v], i) => h(`tr${v === n[i]![1] ? '' : '.est-change'}`, null, h('th', { scope: 'row' }, nom), h('td', null, fr(v)), h('td', null, fr(n[i]![1]))))))];
}
