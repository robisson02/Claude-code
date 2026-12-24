// Mettre un lot en vente au Comptoir : le cours de la semaine, la quantité, le prix, et ce qu'on en tirera.
import { systeme } from '../../../systeme';
import { COMPTOIR } from '../../../systeme/constantes';
import { jeu } from '../../../noyau/jeu';
import { JOURNEE } from '../../../noyau/horloge';
import { duree, nombre, pluriel } from '../../../noyau/textes';
import type { Annonce, Compte, InstanceObjet } from '../../../types/etat';
import { iconeUi } from '../../../rendu/icones';
import { h, remplacer, type Enfant } from '../../dom';
import { ardoise, bouton, caseObjet, fr, pastille, prix, titreSection } from '../../composants';
import { ouvrirPanneau } from '../../panneaux';
import { genreObjet } from './objets';
import { surPatere } from './patere';
import { compter, dire, retexter, saisieBle } from './pieces';
import { svg } from './sorts';

// ---------------------------------------------------------------------------------------------------------------------
// Les cours
// ---------------------------------------------------------------------------------------------------------------------

/** Le marché d'il y a quelques jours, sans ce qu'on y a acheté ou vendu depuis. */
const coursPasses = (compte: Compte, jours: number): (ref: string) => number =>
  systeme.comptoir({ ...compte, monde: { ...compte.monde, temps: compte.monde.temps - jours * JOURNEE, comptoir: { ...compte.monde.comptoir, annonces: [], cours: {} } } }).cours;
/** Écart avec la veille : 0,04 pour + 4 %. */
export function tendances(compte: Compte): (ref: string) => number {
  const { cours } = systeme.comptoir(compte), hier = coursPasses(compte, 1);
  return ref => cours(ref) / Math.max(1, hier(ref)) - 1;
}

const LARGE = 300, HAUT = 74, BORD = 11;
/** Le cours des sept derniers jours, à la craie : on touche un jour pour le lire. */
function semaine(compte: Compte, ref: string): HTMLElement {
  const l = [7, 6, 5, 4, 3, 2, 1].map(j => coursPasses(compte, j)(ref));
  l.push(systeme.comptoir(compte).cours(ref));
  // Au moins 30 % d'écart entre le haut et le bas du dessin : une petite hausse doit rester petite.
  const bas = Math.min(...l), haut = Math.max(...l), milieu = (bas + haut) / 2, ecart = Math.max(haut - bas, milieu * .3, 1), n = l.length - 1;
  const x = (i: number) => BORD + i * (LARGE - 2 * BORD) / n, y = (v: number) => HAUT / 2 - (v - milieu) / ecart * (HAUT - 2 * BORD), jour = (i: number) => (i === n ? 'Aujourd’hui' : i === n - 1 ? 'Hier' : `Il y a ${n - i} jours`);
  const lu = h('p.cours__lu'), points = l.map((v, i) => svg('circle', { cx: x(i), cy: y(v), r: 4.5 }));
  const lire = (i: number) => { points.forEach((p, k) => p.classList.toggle('cours__point', k === i)); remplacer(lu, h('span', null, `${jour(i)} :`), ' ', prix(l[i]!), i === n && l[n - 1]! !== l[n]! ? h('small', null, ` (${l[n]! > l[n - 1]! ? 'en hausse' : 'en baisse'})`) : null); };
  const viser = (e: PointerEvent) => { const r = (e.currentTarget as Element).getBoundingClientRect(); lire(Math.max(0, Math.min(n, Math.round(((e.clientX - r.left) / r.width * LARGE - BORD) / (LARGE - 2 * BORD) * n)))); };
  lire(n);
  return h('figure.cours', null, h('figcaption', null, h('span', null, 'Le cours de la semaine'), lu),
    h('div.cours__trace', { onpointermove: viser, onpointerdown: viser, onpointerleave: () => lire(n) },
      svg('svg', { viewBox: `0 0 ${LARGE} ${HAUT}`, role: 'img', 'aria-label': `Cours des sept derniers jours, du plus ancien à aujourd’hui : ${l.join(', ')} Blé` },
        svg('path', { class: 'cours__repere', d: `M${BORD} ${HAUT / 2}H${LARGE - BORD}` }), svg('path', { class: 'cours__ligne', d: `M${l.map((v, i) => `${x(i).toFixed(1)} ${y(v).toFixed(1)}`).join('L')}` }), ...points)),
    h('div.cours__jours', { 'aria-hidden': 'true' }, h('span', null, 'il y a 7 jours'), h('span', null, 'aujourd’hui')));
}

// ---------------------------------------------------------------------------------------------------------------------
// Le lot
// ---------------------------------------------------------------------------------------------------------------------

/** `facteur` : le prix voulu, rapporté au prix conseillé ; il suit quand on change la quantité. */
export interface EtatVente { uid: string; n: number; prix: number; facteur: number }
export const venteVide = (): EtatVente => ({ uid: '', n: 1, prix: 1, facteur: 1 });
const LOT = 100, REGLAGES: readonly (readonly [string, number])[] = [['Petit prix', .85], ['Conseillé', 1], ['Prix fort', 1.25]];
export const enVente = (compte: Compte): Annonce[] => compte.monde.comptoir.annonces.filter(a => a.vendu === undefined);
export const attenteLisible = (secondes: number): string => `Un acheteur d’ici ${duree(secondes < 90 ? secondes : Math.round(secondes / 60) * 60)} de jeu, environ.`;

/** Dessine le lot par `poser` (le corps, puis les actions) et se redessine seul ; `fini` : le lot est en vente. */
export function lotAVendre(e: EtatVente, inst: InstanceObjet, poser: (corps: Enfant[], pied: Enfant[]) => void, fini: () => void): void {
  const { compte } = jeu, a = jeu.artisan, def = systeme.objet(inst.ref), conseille = (n: number) => systeme.prixConseille(compte, inst, n), plafond = (n: number) => Math.max(Math.floor(conseille(n) * COMPTOIR.tropCher), n);
  if (e.uid !== inst.uid) Object.assign(e, { uid: inst.uid, n: Math.min(inst.n, LOT), facteur: 1 });
  e.n = Math.min(e.n, inst.n);
  e.prix = Math.max(1, Math.min(plafond(e.n), Math.round(conseille(e.n) * e.facteur)));
  const refaire = () => lotAVendre(e, inst, poser, fini), jet = def.equipement ? Math.round(systeme.qualiteJet(inst) * 100) : null, pend = surPatere(a, inst.uid);
  const compte1 = h('div.recu.recu--lot', { 'aria-live': 'polite' }), attend = h('p.lot__attente'), calculer = () => {
    const x = systeme.comptoir({ ...compte, monde: { ...compte.monde, comptoir: { ...compte.monde.comptoir, annonces: [{ uid: 'apercu', objet: { ...inst, n: e.n }, prix: e.prix, misEnVente: compte.monde.temps }] } } }).annonces[0]!, ligne = (t: string, n: string) => h('li', null, h('span', null, t), h('i', { 'aria-hidden': 'true' }), h('b', null, n));
    remplacer(compte1, h('ul', null, ligne(e.n > 1 ? `Le lot de ${nombre(e.n)}` : 'Prix de vente', nombre(e.prix)), ligne(fr(`Taxe du Comptoir (${Math.round(COMPTOIR.taxe * 100)} %)`), `− ${nombre(e.prix - x.net)}`)), h('p', null, h('span', null, 'Tu recevras'), prix(x.net)));
    remplacer(attend, iconeUi('ui-sablier', 24), h('span', null, attenteLisible(x.attente)));
  };
  const plein = enVente(compte).length >= COMPTOIR.annoncesMax, texte = () => ['Mettre en vente', h('span.a-payer', null, prix(e.prix))];
  const vendre = bouton(texte(), { genre: 'principal', cle: 'mettre-en-vente', desactive: plein, clic: () => { if (dire(systeme.mettreEnVente(compte, a, inst.uid, e.n, e.prix), `${e.n > 1 ? `${nombre(e.n)} × ` : ''}${def.nom} : en vente pour ${nombre(e.prix)} Blé.`, 'craie')) fini(); } });
  const suivre = () => { calculer(); retexter(vendre, texte()); };
  calculer();
  poser([
    h('header.lot__tete', null, caseObjet(def, { inst: { ...inst, nouveau: false }, taille: 62, cle: 'voir', clic: () => { void ouvrirPanneau('fiche-objet', { uid: inst.uid }); } }),
      h('div', null, h('h3.recette-ouverte__nom', null, fr(def.nom)), h('div.objet__dit', null, pastille(`Niveau ${def.niveau}`), jet === null ? pastille(genreObjet(def)) : pastille(fr(`Jet de ${jet} %`), jet >= 80 ? 'or' : ''), inst.n > 1 ? pastille(`${nombre(inst.n)} dans ton sac`) : null, pend ? pastille(pend, 'or') : null))),
    ardoise(semaine(compte, inst.ref)),
    inst.n > 1 ? h('div.lot__combien', null, h('strong', null, 'Combien'), compter(e.n, inst.n, { cle: 'combien', poser: n => { e.n = n; e.prix = Math.max(1, Math.min(plafond(n), Math.round(conseille(n) * e.facteur))); }, suivre, redessiner: refaire })) : null,
    titreSection(e.n > 1 ? 'Le prix du lot' : 'Le prix', h('span', null, 'conseillé : ', prix(conseille(e.n)))),
    saisieBle('Prix du lot', e.prix, plafond(e.n), REGLAGES.map(([t, f]) => [t, conseille(e.n) * f] as const), { cle: 'prix', poser: n => { e.prix = n; e.facteur = n / conseille(e.n); }, suivre, redessiner: refaire }),
    compte1, attend
  ], [plein ? h('p.pied__refus', null, `Ton étal est plein : ${pluriel(COMPTOIR.annoncesMax, 'annonce')} au plus.`) : null, vendre]);
}
