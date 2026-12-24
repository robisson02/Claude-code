// L'Assaisonnement : un équipement, une épice, ses chances avant de se lancer, et ce que ça a donné.
import { son } from '../../../audio';
import { systeme } from '../../../systeme';
import { ASSAISONNEMENT, EMPLACEMENTS } from '../../../systeme/constantes';
import { jeu } from '../../../noyau/jeu';
import { nombre } from '../../../noyau/textes';
import type { CaracObjet } from '../../../types/contenu';
import type { Artisan, InstanceObjet } from '../../../types/etat';
import { iconeObjet, iconeUi } from '../../../rendu/icones';
import { ajouter, h } from '../../dom';
import { bouton, filtres, fr, recherche, titreSection, vide } from '../../composants';
import { ouvrirPanneau, type Contexte } from '../../panneaux';
import { iconeCarac, nomCarac, signe, texteStat, triees, unite } from './mots';
import { caseDuSac, cherche, rangees, trier, type Rangee } from './objets';
import { dire, parLots } from './pieces';

type Reussite = 'pleine' | 'neutre' | 'ratee';
export interface EtatEpices { objet: string; epice: string; cherche: 'objet' | 'epice'; lieu: 'porte' | 'sac'; motsObjet: string; essai: { reussite: Reussite; carac: CaracObjet; valeur: number; perdu?: CaracObjet; objet: string } | null }

const porte = (a: Artisan): InstanceObjet[] => EMPLACEMENTS.flatMap(p => a.equipement[p] ?? []);
/** L'équipement qui a des caractéristiques, hors Fèves : le reste ne s'assaisonne pas. */
const convient = (r: Rangee): boolean => !!r.def.equipement && r.def.equipement.emplacement !== 'feve' && Object.keys(r.def.equipement.stats).length > 0;

/** `lecture` : on choisit et l'on regarde ses chances, loin de tout établi. */
export function assaisonnement(c: Contexte<unknown>, e: EtatEpices, large: boolean, lecture = false): void {
  const a = jeu.artisan;
  if (a.niveau < ASSAISONNEMENT.niveau) { c.corps.append(vide(`L’Assaisonnement s’apprend au niveau ${ASSAISONNEMENT.niveau}. Patience : ça mijote.`, 'menu-verrou')); return; }
  const portes = rangees(porte(a)).filter(convient), sac = trier(rangees(a.sac).filter(convient), 'niveau'), epices = rangees(a.sac).filter(r => r.def.epice).sort((x, y) => nomCarac(x.def.epice!.carac).localeCompare(nomCarac(y.def.epice!.carac), 'fr') || x.def.niveau - y.def.niveau);
  const objet = [...portes, ...sac].find(r => r.inst.uid === e.objet), epice = epices.find(r => r.inst.uid === e.epice);
  if (!objet) e.objet = '';
  if (!epice) e.epice = '';
  if (!portes.length) e.lieu = 'sac';
  const vu = objet && epice ? systeme.apercuAssaisonnement(a, e.objet, e.epice) : null;
  const prendre = (quoi: 'objet' | 'epice', uid: string) => {
    e[quoi] = e[quoi] === uid ? '' : uid;
    if (e.essai && quoi === 'objet') e.essai = null;
    if (e[quoi]) e.cherche = quoi === 'objet' && !e.epice ? 'epice' : quoi === 'epice' && !e.objet ? 'objet' : e.cherche;
    c.rafraichir();
  };
  const essayer = () => {
    const x = epice!.def.epice!, r = systeme.assaisonner(a, e.objet, e.epice);
    if (!dire(r, undefined, 'petrir')) return;
    son.jouer(r.reussite === 'pleine' ? 'bonus' : r.reussite === 'ratee' ? 'malus' : 'fermer', { delai: 320 });
    e.essai = { reussite: r.reussite, carac: x.carac, valeur: x.valeur, objet: e.objet, ...(r.perdu ? { perdu: r.perdu } : {}) };
    c.rafraichir();
    if (!large) c.corps.scrollTop = 0;
  };

  // --- Le plan de travail ---
  const creux = (quoi: 'objet' | 'epice', r: Rangee | undefined, nom: string, dit: string): HTMLElement => h(`button.creux${e.cherche === quoi ? '.creux--ici' : ''}${r ? '' : '.creux--vide'}`, {
    type: 'button', data: { cle: `creux-${quoi}` }, 'aria-label': r ? fr(`${r.def.nom}. ${dit} Changer.`) : nom, onclick: () => { e.cherche = quoi; c.rafraichir(); }
  }, h('span.creux__image', null, r ? iconeObjet(r.def, quoi === 'objet' ? 72 : 56) : h('span', { 'aria-hidden': 'true' }, '?')), h('strong', null, r ? fr(r.def.nom) : nom), h('small', null, dit));
  const stats = objet ? systeme.statsObjet(objet.inst) : {}, x = epice?.def.epice, avant = x ? stats[x.carac] ?? 0 : 0;
  const gauche = h('section.assaison', { 'aria-label': 'Plan de travail' },
    h('div.assaison__planche', null,
      h('div.assaison__pose', null, creux('objet', objet, 'Un équipement', objet ? (portes.includes(objet) ? 'Tu le portes.' : 'Dans ton sac.') : 'Touche pour choisir'), h('span.assaison__plus', { 'aria-hidden': 'true' }, '+'),
        creux('epice', epice, 'Une épice', epice ? `Il t’en reste ${nombre(epice.inst.n)}.` : 'Touche pour choisir')),
      e.essai && e.essai.objet === e.objet ? verdict(e.essai) : null),
    vu?.ok && x ? [
      h('p.assaison__but', null, iconeCarac(x.carac, 26), h('b', null, nomCarac(x.carac)), h('span', null, h('i', null, signe(avant, unite(x.carac))), h('span', { 'aria-label': ' devient ' }, ' → '), h('b.gain', null, signe(avant + x.valeur, unite(x.carac))))),
      chances(vu.chance!, vu.ratee!), saveur(vu.poids!, vu.budget!, vu.max!)]
      : vu ? h('p.assaison__non', null, vu.raison) : h('p.ma-barre__aide', null, 'Une épice ajoute un peu de caractère à un équipement. Elle est utilisée à chaque essai, réussi ou non.'),
    objet ? [titreSection('Aujourd’hui, il donne'), h('div.total', null, triees(stats).map(([k, v]) => h(`span.total__un${v < 0 ? '.total__un--perte' : ''}`, null, iconeCarac(k, 20), texteStat(k, v))))] : null);

  // --- Le choix ---
  const objets = () => {
    const liste = e.lieu === 'porte' ? portes : sac, vus = liste.filter(r => !e.motsObjet || cherche(r.def.nom, e.motsObjet)), grille = h('div.grille-objets');
    const bloc = h('div', null,
      filtres([...(portes.length ? [{ id: 'porte' as const, texte: `Porté (${nombre(portes.length)})` }] : []), { id: 'sac' as const, texte: `Dans le sac (${nombre(sac.length)})` }], e.lieu, lieu => { e.lieu = lieu; e.motsObjet = ''; c.rafraichir(); }),
      liste.length > 12 ? h('div.outils-liste', null, recherche(e.motsObjet, t => { e.motsObjet = t; c.rafraichir(); }, 'Chercher un équipement')) : null,
      vus.length ? grille : vide(liste.length ? 'Rien ne correspond.' : 'Aucun équipement à assaisonner ici.', 'menu-sac'));
    parLots(c, grille, vus, r => caseDuSac(r, { cle: `objet-${r.inst.uid}`, choisi: r.inst.uid === e.objet, clic: () => prendre('objet', r.inst.uid) }));
    return bloc;
  };
  const sachets = () => (epices.length ? h('ul.sachets', null, epices.map(r => {
    const s = r.def.epice!;
    return h('li', null, h('button.sachet', { type: 'button', 'aria-pressed': String(r.inst.uid === e.epice), data: { cle: `epice-${r.inst.uid}` }, onclick: () => prendre('epice', r.inst.uid) },
      iconeObjet(r.def, 40), h('span', null, h('strong', null, `${signe(s.valeur, unite(s.carac))} ${nomCarac(s.carac)}`), h('small', null, fr(r.def.nom))), h('b', null, `× ${nombre(r.inst.n)}`)));
  })) : h('div.vide', null, iconeUi('menu-boutique', 56), h('p', null, 'Pas la moindre épice dans ton sac. Les marchands d’épices en vendent, le Comptoir aussi.')));
  const droite = h('section.assaison-choix', { 'aria-label': 'Choisir' }, e.cherche === 'objet' ? [titreSection('Choisis un équipement'), objets()] : [titreSection('Choisis une épice'), sachets()]);
  const pied = [lecture ? h('p.pied__note', null, 'On assaisonne à l’établi d’un village.') : bouton(['Assaisonner', vu?.ok ? h('small.bouton__xp', null, `${Math.round(vu.chance! * 100)} % de chances`) : null], { genre: 'principal', cle: 'assaisonner', desactive: !vu?.ok, raison: vu?.raison ?? 'Choisis un équipement et une épice.', clic: essayer }),
    objet ? bouton('Sa fiche', { genre: 'ardoise', cle: 'fiche', clic: () => { void ouvrirPanneau('fiche-objet', { uid: e.objet }); } }) : null];
  if (large) gauche.append(h('div.recette-ouverte__pied', null, pied)); else ajouter(c.pied, pied);
  c.corps.append(h('div.colonnes', null, gauche, droite));
}

function verdict(v: NonNullable<EtatEpices['essai']>): HTMLElement {
  const [titre, dit] = v.reussite === 'pleine' ? ['L’épice a pris !', texteStat(v.carac, v.valeur)]
    : v.reussite === 'neutre' ? ['Rien n’a changé.', 'L’épice s’est envolée, l’équipement est intact.'] : ['Trop cuit…', `L’équipement perd 1 en ${nomCarac(v.perdu!)}.`];
  return h(`p.verdict.verdict--${v.reussite}`, { role: 'status' }, h('strong', null, titre), h('span', null, fr(dit)));
}

/** Les trois issues d'un essai : la bande montre leur part. */
function chances(chance: number, ratee: number): HTMLElement {
  const pour = (v: number) => Math.round(v * 100), prend = pour(chance), rate = pour((1 - chance) * ratee), rien = 100 - prend - rate;
  const part = (n: number, genre: string, nom: string) => h(`li.chances__${genre}`, null, h('b', null, `${n} %`), h('span', null, nom));
  return h('div.chances', { role: 'group', 'aria-label': 'Chances' },
    h('div.chances__bande', { 'aria-hidden': 'true' }, [[prend, 'prend'], [rien, 'rien'], [rate, 'rate']].map(([n, g]) => (n ? h(`i.chances__${g}`, { style: { width: `${n}%` } }) : null))),
    h('ul', null, part(prend, 'prend', 'l’épice prend'), part(rien, 'rien', 'rien ne change'), part(rate, 'rate', 'il perd 1 point')));
}
/** Combien l'équipement est déjà relevé : jusqu'au trait, les chances sont entières ; au-delà, elles fondent. */
function saveur(poids: number, budget: number, max: number): HTMLElement {
  const debut = Math.min(budget, poids) * .6, part = (v: number) => `${Math.max(0, Math.min(100, (100 * (v - debut)) / (max - debut || 1)))}%`, trop = poids > budget;
  return h('div.saveur', { role: 'group', 'aria-label': 'Goût de l’équipement après cet essai' },
    h('div.saveur__barre', null, h(`i${trop ? '.saveur__trop' : ''}`, { style: { width: part(poids) } }), h('span.saveur__trait', { style: { left: part(budget) } })),
    h('p', null, trop ? 'Déjà bien relevé : chaque épice de plus prend moins bien.' : 'Il a encore de la place : tes chances sont entières.'));
}
