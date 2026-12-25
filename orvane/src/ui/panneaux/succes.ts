// Les succès du compte, rangés sur l'étagère à trophées, et les titres qu'ils donnent.
import { systeme } from '../../systeme';
import { D } from '../../donnees';
import { jeu } from '../../noyau/jeu';
import { nombre } from '../../noyau/textes';
import { iconeDecor, iconeUi } from '../../rendu/icones';
import type { SuccesDef } from '../../types/contenu';
import { filtres, jauge, onglets, vide } from '../composants';
import { montrerCuriosite } from '../base/boites';
import { h } from '../dom';
import { definirPanneau, type Contexte } from '../panneaux';
import { etatDe, parLots } from './artisan/pieces';
import { fr, reussi } from './monde/commun';

type Categorie = SuccesDef['categorie'];
type Vue = ReturnType<typeof systeme.succes>[number];
interface Etat { onglet: 'succes' | 'secrets' | 'curiosites' | 'titres'; categorie: Categorie | ''; voir: 'afaire' | 'obtenus' | 'tous' }

const CATEGORIES: Record<Categorie, [nom: string, icone: string]> = {
  monde: ['Voyages', 'menu-monde'], combat: ['Combats', 'ui-epee'], donjon: ['Donjons', 'menu-verrou'], quete: ['Quêtes', 'menu-quetes'],
  metier: ['Métiers', 'menu-metiers'], collection: ['Trouvailles', 'menu-coffre'], artisan: ['Artisans', 'menu-artisan'], insolite: ['Drôleries', 'menu-lumiere']
};
const part = (v: Vue): number => (v.total > 0 ? v.progres / v.total : 0);

/** Un trophée de l'étagère : une catégorie, son anneau se remplit d'or. */
function trophee(id: Categorie, tous: readonly Vue[], e: Etat, c: Contexte<unknown>): HTMLElement {
  const l = tous.filter(v => v.def.categorie === id), faits = l.filter(v => v.obtenu).length, [nom, icone] = CATEGORIES[id];
  return h('button.trophee', { type: 'button', 'aria-pressed': String(e.categorie === id), 'aria-label': `${nom} : ${faits} sur ${l.length}`, class: l.length && faits === l.length ? 'trophee--plein' : '', data: { cle: `cat-${id}` }, onclick: () => { e.categorie = e.categorie === id ? '' : id; delete c.etat.montres; c.rafraichir(); } },
    h('span.trophee__anneau', { style: { '--part': `${l.length ? (100 * faits) / l.length : 0}%` } }, iconeUi(icone, 38)), h('strong', null, nom), h('small', null, `${faits}/${l.length}`));
}
function unSucces({ def, obtenu, progres, total }: Vue): HTMLElement {
  const secret = !!def.cache && !obtenu;
  return h('li.succes', { class: obtenu ? 'succes--obtenu' : '' }, h('span.succes__medaille', null, iconeUi(secret ? 'menu-aide' : CATEGORIES[def.categorie]?.[1] ?? 'menu-succes', 30)),
    h('div', null, h('strong', null, secret ? 'Succès secret' : fr(def.nom), obtenu ? h('span.lu', null, ', obtenu') : null), h('p', null, secret ? 'Personne ne te dira comment. Cherche !' : fr(def.texte)),
      !obtenu && !secret && total > 1 ? jauge(progres, total, { genre: 'quete' }) : null, def.titre && !secret ? h('p.succes__titre', null, iconeUi('menu-valider', 18), fr(`Titre : ${def.titre}`)) : null),
    h('span.succes__points', null, h('b', null, def.points), h('small', null, def.points > 1 ? 'points' : 'point')));
}

function lesSucces(c: Contexte<unknown>, e: Etat): void {
  const tous = systeme.succes(jeu.compte), { points, total } = systeme.pointsDeSucces(jeu.compte), faits = tous.filter(v => v.obtenu).length;
  const quand = (v: Vue) => jeu.compte.succes[v.def.id]?.obtenu ?? 0;
  const liste = tous.filter(v => (!e.categorie || v.def.categorie === e.categorie) && (e.voir === 'tous' || v.obtenu === (e.voir === 'obtenus')))
    .sort((a, b) => Number(b.obtenu) - Number(a.obtenu) || (a.obtenu ? quand(b) - quand(a) : Number(!!a.def.cache) - Number(!!b.def.cache) || part(b) - part(a) || a.def.points - b.def.points));
  const hote = h('ul.succes-liste');
  c.corps.append(
    h('div.vitrine', null, h('div.vitrine__tete', null, iconeUi('menu-succes', 62), h('div', null, h('p', null, h('b', null, nombre(points)), ` sur ${nombre(total)} points`), jauge(points, total, { texte: null }), h('small', null, `${faits} succès sur ${tous.length}`))),
      h('div.vitrine__rangs', null, (Object.keys(CATEGORIES) as Categorie[]).map(id => trophee(id, tous, e, c)))),
    filtres<Etat['voir']>([{ id: 'afaire', texte: 'À faire' }, { id: 'obtenus', texte: 'Obtenus' }, { id: 'tous', texte: 'Tous' }], e.voir, v => { e.voir = v; delete c.etat.montres; c.rafraichir(); }),
    liste.length ? hote : vide(e.voir === 'obtenus' ? 'Rien ici pour l’instant. Le premier fait toujours un drôle d’effet.' : 'Tout est décroché. L’étagère plie, mais elle tient.', 'menu-succes'));
  parLots(c, hote, liste, unSucces, 40);
}

/** Le carnet des secrets, pays par pays : le nom de ce qu'on a trouvé, l'indice de ce qu'on a approché, et rien de plus. */
function lesSecrets(c: Contexte<unknown>): void {
  const pays = systeme.secrets(jeu.compte), tous = pays.flatMap(p => p.liste), faits = tous.filter(s => s.trouve).length, hote = h('div.secrets');
  // Un pays où l'on n'a rien approché ne montre rien
  const connus = pays.filter(p => p.liste.some(s => s.indice));
  const unSecret = ({ def, trouve, indice }: (typeof tous)[number]) => h('li.secret', { class: trouve ? 'secret--trouve' : '' },
    iconeUi(trouve ? 'menu-coffre' : indice ? 'menu-oeil' : 'menu-verrou', 30),
    h('div', null, h('strong', null, trouve ? fr(def.nom) : '???'), h('small', null, indice ? D.carte(def.carte).carte.nom : 'Sur une carte où tu n’es pas encore allé'),
      indice ? h('p', null, fr(trouve ? def.trouve : def.indice)) : null));
  c.corps.append(
    h('div.vitrine', null, h('div.vitrine__tete', null, iconeUi('menu-coffre', 62), h('div', null,
      h('p', null, h('b', null, nombre(faits)), ` secret${faits > 1 ? 's' : ''} sur ${nombre(tous.length)}`), jauge(faits, tous.length, { texte: null }),
      h('small', null, fr('Une lueur trahit un signe quand on passe tout près. Touche-le, lis bien, et trouve le geste.'))))),
    connus.length ? hote : vide('Aucun secret approché pour l’instant. Ouvre l’œil en te promenant !', 'menu-oeil'));
  parLots(c, hote, connus, ({ zone, liste }) => h('section.secrets__pays', null,
    h('h3', null, fr(D.zone(zone).nom), h('small', null, `${liste.filter(s => s.trouve).length}/${liste.length}`)), h('ul', null, liste.map(unSecret))), 12);
}

/** La collection des curiosités : celles qu'on a vues se relisent, les autres ne montrent que leur ombre. */
function lesCuriosites(c: Contexte<unknown>): void {
  const toutes = systeme.curiosites(jeu.compte), vues = toutes.filter(k => k.vue).length, hote = h('ul.curios');
  c.corps.append(
    h('div.vitrine', null, h('div.vitrine__tete', null, iconeUi('menu-oeil', 62), h('div', null,
      h('p', null, h('b', null, nombre(vues)), ` curiosité${vues > 1 ? 's' : ''} sur ${nombre(toutes.length)}`), jauge(vues, toutes.length, { texte: null }),
      h('small', null, fr('Des expressions prises au pied de la lettre. Il s’en cache dans tous les pays : touche-les.'))))), hote);
  parLots(c, hote, toutes, ({ def, vue }) => h('li', null, h('button.curio', { type: 'button', disabled: !vue, 'aria-label': vue ? def.nom : 'Curiosité pas encore trouvée', data: { cle: def.id }, onclick: () => { void montrerCuriosite(def); } },
    iconeDecor(def.id, 84, { silhouette: !vue }), h('span', null, vue ? fr(def.nom) : '???'))), 40);
}

function lesTitres(c: Contexte<unknown>, gagnes: string[]): void {
  const a = jeu.artisan, d_ailleurs = [...D.tout.succes.filter(s => !s.cache).map(s => ({ titre: s.titre, comment: s.texte })), ...D.tout.donjons.map(d => ({ titre: d.premierPassage.titre, comment: `Finir le donjon : ${d.nom}.` })), ...systeme.quetesPour(a).map(q => ({ titre: q.recompenses.titre, comment: `Finir la quête : ${q.nom}.` })), ...D.tout.secrets.map(s => ({ titre: s.recompenses.titre, comment: `Percer un secret : ${D.zone(s.zone).nom}.` }))];
  const comment = new Map(d_ailleurs.filter((x): x is { titre: string; comment: string } => !!x.titre).map(x => [x.titre, x.comment])), aVenir = [...comment.keys()].filter(t => !gagnes.includes(t)), hote = h('ul.titres', { role: 'radiogroup', 'aria-label': 'Ton titre' });
  const rang = (titre: string | null) => {
    const choisi = (a.titre ?? null) === titre, ferme = titre !== null && !gagnes.includes(titre);
    return h('li', null, h('button.titre-porte', { type: 'button', role: 'radio', 'aria-checked': String(choisi), 'aria-disabled': ferme ? 'true' : null, data: { cle: `titre-${titre ?? ''}` }, onclick: () => { if (!ferme) reussi(systeme.choisirTitre(jeu.compte, a, titre)); } },
      h('span.titre-porte__rond', null, choisi ? iconeUi('menu-valider', 24) : ferme ? iconeUi('menu-verrou', 22) : null), h('span', null, h('strong', null, titre === null ? 'Aucun titre' : fr(titre)), titre === null ? null : h('small', null, fr(comment.get(titre) ?? 'Gagné, et bien gagné.')))));
  };
  c.corps.append(h('div.plaque', null, h('strong', null, a.nom), h('span', null, a.titre ? fr(a.titre) : 'sans titre pour l’instant')),
    h('p.note', null, gagnes.length ? 'Touche un titre : il s’affiche sous ton nom.' : 'Les titres se gagnent avec les succès, les donjons et les grandes quêtes.'), hote);
  parLots(c, hote, [null, ...gagnes, ...aVenir], rang, 40);
}

definirPanneau({
  nom: 'succes', titre: 'Les succès', icone: 'menu-succes',
  rendre(c) {
    if (!jeu.charge || !jeu.compte.artisans.length) { c.corps.append(vide('L’étagère est vide, et déjà cirée. À toi de jouer.', 'menu-succes')); return; }
    const e = etatDe<Etat>(c, { onglet: 'succes', categorie: '', voir: 'afaire' }), gagnes = systeme.titres(jeu.compte, jeu.artisan);
    c.bande.append(onglets<Etat['onglet']>([{ id: 'succes', texte: 'Succès', icone: 'menu-succes' }, { id: 'secrets', texte: 'Secrets', icone: 'menu-coffre' }, { id: 'curiosites', texte: 'Curiosités', icone: 'menu-oeil' }, { id: 'titres', texte: 'Titres', icone: 'menu-artisan', badge: gagnes.length || null }], e.onglet, o => { e.onglet = o; delete c.etat.montres; c.corps.scrollTop = 0; c.rafraichir(); }));
    if (e.onglet === 'succes') lesSucces(c, e); else if (e.onglet === 'secrets') lesSecrets(c); else if (e.onglet === 'curiosites') lesCuriosites(c); else lesTitres(c, gagnes);
  }
});
