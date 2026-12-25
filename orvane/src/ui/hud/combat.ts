// Le HUD de combat : la frise en haut, le pupitre en bas (ou sur les côtés en paysage), et le terrain qu'on laisse voir au milieu.
// La scène commande : elle rappelle majCombat à chaque changement, et ce fichier n'invente aucune règle.
import '../styles/combat.css';
import type { ActionsHudCombat, CaseBarre, InfosCombat } from '../../types/api';
import type { Combattant, EtatCombat } from '../../combat/types';
import { combat, combatPlus } from '../../combat';
import { jeu } from '../../noyau/jeu';
import { systeme } from '../../systeme';
import { nombre } from '../../noyau/textes';
import { iconeUi } from '../../rendu/icones';
import { h } from '../dom';
import { boutonRond, fr, jauge } from '../composants';
import { couche } from '../base/couches';
import { choisir, confirmer } from '../base/boites';
import { montrerBulle } from '../base/bulles';
import { retenirAnnonces } from '../base/annonces';
import { fermerPanneau, ouvrirPanneau, panneauExiste } from '../panneaux';
import { creerArdoise, type GesteDeBoss } from './ardoise';
import { creerBandeau } from './bandeau';
import { creerBarre } from './barre';
import { ranger, texteRayon } from './cases';
import { creerFiche, resumeEtats } from './fiche-combattant';
import { bouclierDe, creerFrise, maxUtile, portraitDe } from './frise';
import { nouveauJournal } from './journal';
import { creerMiseEnPlace } from './mise-en-place';
import { partie, poserAttribut, poserStyle, poserTexte } from './outils';

interface Hud { racine: HTMLElement; maj(etat: EtatCombat, infos: InfosCombat): void; renoncer(): boolean; fermer(): void }
let hud: Hud | null = null;

const VIDE: InfosCombat = { moi: null, choisi: null, apercu: null, message: '', occupe: false, temps: null, regarde: null, accelere: false };
/** Sous ce nombre de secondes, l'anneau du Minuteur rougit. */
const PRESSE = 10, REFUS_MS = 2600;

function creer(etat0: EtatCombat, a: ActionsHudCombat): Hud {
  let etat = etat0, infos = VIDE, pupitreDe = '', refus = '', minuterie = 0, action: GesteDeBoss | null = null;
  const refuser = (raison: string) => { refus = raison; clearTimeout(minuterie); minuterie = window.setTimeout(() => { refus = ''; maj(etat, infos); }, REFUS_MS); maj(etat, infos); };
  const moi = (): Combattant | null => etat.combattants.find(c => c.id === pupitreDe) ?? null, jeJoue = () => infos.moi !== null && !infos.occupe;

  // --- Les pièces ---
  const frise = creerFrise(id => a.regarder(infos.regarde === id ? null : id), () => void ouvrirPanneau('journal')), bandeau = creerBandeau(), fiche = creerFiche(() => a.regarder(null)), mise = creerMiseEnPlace(a), ardoise = creerArdoise(() => { renoncer(); });
  const barre = creerBarre({
    choisir(c) {
      if (infos.moi === null) return refuser('Ce n’est pas ton tour');
      if (infos.occupe) return;
      if (!c.disponible) return refuser(c.raison ?? 'Pas maintenant');
      refus = ''; action = null;
      if (c.objet) a.objet(c.objet.ref); else a.choisirSort(c.id);
    },
    fiche(c) { ficheDe(c); }
  });
  function ficheDe(c: CaseBarre): void {
    const sort = moi()?.sorts.find(s => s.id === c.id);
    if (sort && panneauExiste('fiche-sort')) void ouvrirPanneau('fiche-sort', { sort, artisan: pupitreDe });
    else if (c.objet && panneauExiste('fiche-objet')) void ouvrirPanneau('fiche-objet', { ref: c.objet.ref, contexte: 'combat' });
    else montrerBulle(barre.racine, [h('strong', null, c.nom), h('p', null, fr(`${c.cm} CM, ${texteRayon(c.rayon)}`)), sort?.texte ? h('p', null, fr(sort.texte)) : null]);
  }

  const portrait = h('span.moi__portrait'), nom = h('strong.moi__nom'), vie = h('span.moi__vie'), etats = h('span.moi__etats');
  const cadreMoi = h('button.moi', { type: 'button', onclick: () => a.regarder(infos.regarde === pupitreDe ? null : pupitreDe) }, portrait, h('span.moi__texte', null, nom, vie, etats));
  const dessinPortrait = partie(portrait), dessinVie = partie(vie), dessinEtats = partie(etats);
  const jeton = (genre: string, icone: string) => h(`div.jeton.jeton--${genre}`, null, iconeUi(icone, 26), h('b', null, '0'), h('span.jeton__cout', { hidden: true }));
  const cm = jeton('cm', 'ui-cm'), pas = jeton('pas', 'ui-pas');
  const grandTexte = h('span.grand__texte'), grandTemps = h('span.grand__temps', { 'aria-hidden': 'true' }), grand = h('button.grand', { type: 'button', data: { cle: 'grand' }, onclick: () => agir() }, h('span.grand__anneau'), h('span.grand__pain', null, grandTexte, grandTemps));
  const actionsBoss = h('div.actions-boss'), dessinActions = partie(actionsBoss);
  const pupitre = h('section.pupitre', { 'aria-label': 'Tes actions', data: { occupe: 'oui' } }, h('div.pupitre__tete', null, cadreMoi, cm, pas, grand), barre.racine);
  const bas = h('div.hc__bas', null, actionsBoss, ardoise.racine, pupitre, mise.racine);
  const racine = h('div.hc', null, h('div.hc__haut', null, frise.racine, boutonRond('menu-pause', 'Menu du combat', () => { void menu(); }, { taille: 30, cle: 'menu' })), h('div.hc__sous', null, bandeau.racine, fiche.racine), bas);

  // --- Les gestes ---
  /** Le grand bouton : valider l'aperçu, finir le tour, ou presser le tour des autres. */
  function agir(): void {
    if (infos.moi === null) a.accelerer(!infos.accelere);
    else if (infos.occupe) return;
    else if (action) { const { id } = action; action = null; a.actionBoss(id); }
    else if (infos.apercu) a.valider();
    else a.finDuTour();
  }
  /** Renonce à l'aperçu, au sort choisi ou à l'action de boss. Faux s'il n'y avait rien à annuler. */
  function renoncer(): boolean { if (!infos.apercu && !infos.choisi && !action) return false; action = null; a.annuler(); return true; }
  /** Une action de boss se choisit, se lit, puis se valide avec le grand bouton. */
  function choisirAction(x: GesteDeBoss & { disponible: boolean; raison?: string }): void {
    if (!jeJoue()) return;
    if (!x.disponible) return refuser(x.raison ?? 'Pas maintenant');
    const encore = action?.id !== x.id;
    if (infos.choisi || infos.apercu) a.annuler();
    action = encore ? { id: x.id, nom: x.nom, texte: x.texte, cm: x.cm } : null;
    maj(etat, infos);
  }
  async function menu(): Promise<void> {
    const miens = etat.combattants.filter(c => c.genre === 'artisan' && c.vivant), plusieurs = miens.length > 1;
    const v = await choisir('Pause', [
      ...miens.map(c => (c.controle === 'ia'
        ? { id: `main:${c.id}`, texte: plusieurs ? `Reprendre ${c.nom} en main` : 'Reprendre la main', detail: 'C’est toi qui joueras ses tours.', icone: 'menu-artisan' }
        : { id: `aide:${c.id}`, texte: plusieurs ? `Confier ${c.nom} à l’aide` : 'Confier mes tours à l’aide', detail: 'L’aide joue à ta place, honnêtement.', icone: 'menu-brigade' })),
      { id: 'journal', texte: 'Journal du combat', detail: 'Qui a fait quoi, manche après manche.', icone: 'menu-messages' },
      ...(panneauExiste('lexique') ? [{ id: 'lexique', texte: 'Lexique', detail: 'CM, Rideau, Entamé… tous les mots du combat.', icone: 'menu-aide' }] : []),
      ...(panneauExiste('reglages') ? [{ id: 'reglages', texte: 'Réglages', icone: 'menu-reglages' }] : []),
      { id: 'abandonner', texte: 'Abandonner', detail: 'La brigade rentre au dernier four, sans rien gagner.', icone: 'menu-retour' }
    ], { annuler: 'Reprendre' });
    if (!v || !hud) return;
    const [quoi, id] = v.split(':');
    if (quoi === 'aide' || quoi === 'main') a.confierAIA(id!, quoi === 'aide');
    else if (quoi === 'abandonner') { if (await confirmer('La brigade rentre au dernier four, et le butin reste ici.', { titre: 'Rendre son tablier ?', oui: 'Abandonner', non: 'Continuer', danger: true })) a.abandonner(); }
    else void ouvrirPanneau(quoi!);
  }
  const touches = (e: KeyboardEvent) => {
    if (e.defaultPrevented || e.ctrlKey || e.metaKey || e.altKey || couche('hud').inert || (e.target as Element | null)?.matches?.('input, textarea, select')) return;
    const surBouton = (e.target as Element | null)?.matches?.('button');
    if (etat.phase === 'miseEnPlace') { if (e.key === 'Enter' && !surBouton) { e.preventDefault(); a.envoyer(); } return; }
    if (/^\d$/.test(e.key)) { e.preventDefault(); barre.toucher(e.key === '0' ? 9 : Number(e.key) - 1); }
    else if (e.key === 'Enter' && !surBouton && (infos.apercu || action) && jeJoue()) { e.preventDefault(); agir(); }
    else if (e.key === 'Escape') { if (renoncer()) e.preventDefault(); }
    else if (e.key.toLowerCase() === 'f' && jeJoue()) { e.preventDefault(); a.finDuTour(); }
  };

  // --- Ce qui s'affiche ---
  function phrase(actif: Combattant | null, cases: CaseBarre[]): string {
    if (refus) return refus;
    if (infos.message) return infos.message;
    if (infos.moi === null) return actif ? `${actif.nom} joue…` : '';
    if (infos.choisi) return 'Touche une case bleue.';
    const marche = (moi()?.pas ?? 0) > 0, sort = cases.some(c => c.disponible);
    return marche && sort ? 'À toi : marche, ou choisis un sort.' : sort ? 'À toi : plus de Pas, choisis un sort.' : marche ? 'À toi : il te reste des Pas.' : 'Plus rien à faire : finis ton tour.';
  }
  function majMoi(c: Combattant): void {
    const garde = bouclierDe(c), max = maxUtile(c), v = Math.max(0, c.victuailles), r = resumeEtats(c), ap = infos.moi === c.id ? infos.apercu : null;
    dessinPortrait(c.id, () => portraitDe(c, 44));
    poserTexte(nom, c.nom);
    dessinVie(`${v}/${max}/${garde}`, () => jauge(v, max, { genre: 'vie', bouclier: garde, texte: max >= 1000 && innerWidth < 420 ? nombre(v) : `${nombre(v)} / ${nombre(max)}` }));
    dessinEtats(JSON.stringify([garde, r]), () => [garde ? h('span.moi__garde', { 'aria-label': `${garde} de bouclier` }, iconeUi('ui-bouclier', 16), nombre(garde)) : null, r.map(e => h('span', { class: `moi__etat moi__etat--${e.bon ? 'bon' : 'mauvais'}` }, e.court))]);
    poserAttribut(cadreMoi, 'aria-label', `${c.nom}, ${v} Victuailles sur ${max}${garde ? `, bouclier ${garde}` : ''}${r.length ? `. ${r.map(e => e.texte).join(', ')}` : ''}`);
    poserAttribut(cadreMoi, 'aria-pressed', String(infos.regarde === c.id));
    // Pendant un aperçu, les jetons montrent ce que le geste coûte.
    const coutCm = action?.cm ?? (!ap ? 0 : 'sortId' in ap ? ap.cm : ap.perte.cm), coutPas = !ap || 'sortId' in ap ? 0 : ap.cout + ap.perte.pas;
    for (const [e, valeur, cout, mot] of [[cm, c.cm, coutCm, 'CM'], [pas, c.pas, coutPas, 'Pas']] as const) {
      const k = e.lastElementChild as HTMLElement;
      poserTexte(e.querySelector('b')!, String(valeur));
      k.hidden = !cout;
      if (cout) poserTexte(k, `−${cout}`);
      poserAttribut(e, 'aria-label', `${valeur} ${mot}`);
      poserAttribut(e, 'data-vide', valeur <= 0 ? 'oui' : null);
    }
  }
  function majGrand(): void {
    const t = infos.temps, mien = infos.moi !== null, ap = mien ? infos.apercu : null, quoi = !mien ? 'autre' : ap || action ? 'valider' : 'fin';
    poserAttribut(grand, 'data-quoi', quoi);
    poserAttribut(grand, 'aria-disabled', mien && infos.occupe ? 'true' : null);
    poserAttribut(grand, 'aria-pressed', mien ? null : String(infos.accelere));
    poserTexte(grandTexte, quoi === 'autre' ? (infos.accelere ? 'Moins vite' : 'Plus vite') : action ? 'Faire' : !ap ? 'Fin du tour' : 'sortId' in ap ? 'Lancer' : 'Marcher');
    const compte = mien && t && t.total > 0;
    poserStyle(grand, '--temps', compte ? (Math.max(0, t.reste) / t.total).toFixed(3) : quoi === 'autre' ? '0' : '1');
    poserAttribut(grand, 'data-presse', compte && t.reste <= PRESSE ? 'oui' : null);
    grandTemps.hidden = !compte;
    if (compte) poserTexte(grandTemps, `${Math.ceil(Math.max(0, t.reste))} s`);
  }

  function maj(e: EtatCombat, i: InfosCombat): void {
    etat = e; infos = i;
    if (i.moi === null || i.choisi || i.apercu) action = null;
    const placement = e.phase === 'miseEnPlace', actif = placement ? null : e.combattants.find(c => c.id === combat.actif(e)) ?? null;
    if (i.moi) pupitreDe = i.moi;
    if (!e.combattants.some(c => c.id === pupitreDe && c.vivant)) pupitreDe = (e.combattants.find(c => c.genre === 'artisan' && c.vivant && c.controle === 'joueur') ?? e.combattants.find(c => c.genre === 'artisan'))?.id ?? '';
    poserAttribut(racine, 'data-phase', e.phase);
    poserAttribut(racine, 'data-tour', i.moi ? 'moi' : 'autre');
    frise.maj(e, actif?.id ?? null, i.regarde);
    bandeau.maj(e);
    fiche.maj(e, i.regarde);
    mise.racine.hidden = !placement; pupitre.hidden = placement; actionsBoss.hidden = placement;
    if (placement) { ardoise.racine.hidden = true; mise.maj(e, i); return; }
    const c = moi();
    if (!c) return;
    const artisan = jeu.charge ? jeu.compte.artisans.find(x => x.id === c.id) : undefined, cases = ranger(combat.barre(e, c.id), artisan ? systeme.barre(artisan) : []);
    majMoi(c);
    majGrand();
    barre.maj(c, cases, i.choisi);
    ardoise.maj({ etat: e, infos: i, moi: c, phrase: phrase(actif, cases), refus: !!refus, action });
    const l = i.moi && e.boss ? combatPlus.actionsDuBoss(e, i.moi) : [];
    actionsBoss.hidden = !l.length;
    dessinActions(JSON.stringify([l, action?.id]), () => l.map(x => h('button.action-boss', { type: 'button', 'aria-pressed': String(action?.id === x.id), 'aria-disabled': x.disponible ? null : 'true', data: { cle: `boss-${x.id}` }, onclick: () => choisirAction(x) },
      h('strong', null, x.nom), x.cm ? h('b', null, `${x.cm} CM`) : null)));
  }

  addEventListener('keydown', touches);
  return { racine, maj, renoncer, fermer() { removeEventListener('keydown', touches); clearTimeout(minuterie); racine.classList.add('part'); racine.inert = true; setTimeout(() => racine.remove(), 240); } };
}

export function hudCombat(etat: EtatCombat | null, actions?: ActionsHudCombat): void {
  hud?.fermer();
  hud = null;
  document.documentElement.classList.toggle('en-combat', !!etat);
  // L'addition suit de près : on laisse passer le temps qu'elle s'ouvre.
  if (!etat || !actions) { setTimeout(() => { if (!hud) retenirAnnonces('combat', false); }, 900); return; }
  retenirAnnonces('combat', true);
  // Un sac ou une carte restés ouverts cacheraient le combat, minuteur en marche.
  while (fermerPanneau(undefined, true));
  nouveauJournal();
  hud = creer(etat, actions);
  couche('hud').append(hud.racine);
  hud.maj(etat, VIDE);
}
export function majCombat(etat: EtatCombat, infos: InfosCombat): void { hud?.maj(etat, infos); }
/** Le retour du téléphone, en combat : on change d'avis sur le geste en cours. */
export const annulerGeste = (): boolean => hud?.renoncer() ?? false;
