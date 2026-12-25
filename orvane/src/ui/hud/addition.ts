// L'addition : le ticket de caisse d'un combat. Ce que chacun gagne, la Commande, les premières fois, les succès. « Continuer » le range.
import '../styles/addition.css';
import { son } from '../../audio';
import { COMMANDES } from '../../combat';
import type { EtatCombat } from '../../combat/types';
import { D } from '../../donnees';
import { jeu } from '../../noyau/jeu';
import { nombre, pluriel, somme as enBle } from '../../noyau/textes';
import { iconeElement, iconeSort, iconeUi, portraitArtisan, portraitMonstre } from '../../rendu/icones';
import { systeme } from '../../systeme';
import { CHASSE } from '../../systeme/constantes';
import type { ResultatFinDeCombat } from '../../types/api';
import type { Element } from '../../types/commun';
import type { Artisan, InstanceObjet } from '../../types/etat';
import { annoncesDites, retenirAnnonces } from '../base/annonces';
import { montrerBulle } from '../base/bulles';
import { couche, fenetre } from '../base/couches';
import { bouton, caseObjet, fr, jauge } from '../composants';
import { h, mouvementReduit, type Enfant } from '../dom';
import { ouvrirPanneau, panneauExiste } from '../panneaux';
import { portraitDe } from './frise';
import { journal } from './journal';
import { partAvant, pointFaible, resumeCombat } from './ticket';

type Part = ResultatFinDeCombat['parArtisan'][string];
const CRAINTES: Record<Element, string> = { F: 'la Flambée', E: 'l’Eaudace', T: 'le Terroir', S: 'le Soufflé', C: 'l’Éclair' };
/** L'encre du ticket s'imprime ligne après ligne ; le tampon tombe à la fin. */
const IMPRESSION = 520;

let ouverte: (() => void) | null = null;
export const additionOuverte = (): boolean => ouverte !== null;
/** Le retour du téléphone range le ticket. */
export const fermerAddition = (): boolean => { const f = ouverte; f?.(); return f !== null; };

const ligneTicket = (nom: Enfant, valeur: Enfant): HTMLElement => h('li.ticket__ligne', null, h('span', null, nom), h('i', { 'aria-hidden': 'true' }), h('b', null, valeur));
const rubrique = (titre: string, ...contenu: Enfant[]): HTMLElement => h('section.ticket__rubrique', null, h('h3', null, titre), ...contenu);

/** Un nombre qui monte jusqu'à sa valeur, une seule fois. */
function qui(monte: number, unite: Enfant): Enfant {
  const e = h('span.nombre', null, `+${nombre(monte)}`);
  if (monte > 1 && !mouvementReduit()) {
    const debut = performance.now() + IMPRESSION, duree = 750;
    const suite = (t: number) => { const k = Math.min(1, Math.max(0, (t - debut) / duree)); e.textContent = `+${nombre(Math.round(monte * (1 - (1 - k) ** 3)))}`; if (k < 1 && e.isConnected) requestAnimationFrame(suite); };
    requestAnimationFrame(suite);
  }
  return [e, unite];
}

function jaugeXp(a: Artisan, p: Part): HTMLElement {
  const apres = systeme.progresNiveau(a), avant = partAvant(a.xp, p.xp, a.niveau - p.niveaux, systeme.xpNiveau), pc = (x: number) => `${Math.round(1000 * x) / 10}%`;
  const e = jauge(apres.xp, apres.total, { genre: 'xp', texte: a.niveau >= 200 ? 'Niveau 200' : fr(`${nombre(apres.xp)} / ${nombre(apres.total)} XP`) }), plein = e.querySelector<HTMLElement>('.jauge__plein');
  if (plein && !mouvementReduit()) plein.animate(p.niveaux ? [{ width: pc(avant) }, { width: '100%', offset: .5 }, { width: '0%', offset: .5 }, { width: pc(apres.part) }] : [{ width: pc(avant) }, { width: pc(apres.part) }], { duration: p.niveaux ? 1200 : 800, delay: IMPRESSION, fill: 'backwards', easing: 'ease-out' });
  return e;
}

/** L'équipement d'abord, puis ce qui est rare. */
const rang = (o: InstanceObjet): number => { const d = D.existe('objet', o.ref) ? D.objet(o.ref) : null; return d?.equipement ? 2 : d?.type === 'ressource' ? 0 : 1; };
function objets(l: InstanceObjet[]): Enfant {
  if (!l.length) return h('p.ticket__rien', null, 'Aucun objet cette fois.');
  return h('div.ticket__objets', null, [...l].sort((x, y) => rang(y) - rang(x)).filter(o => D.existe('objet', o.ref)).map(o => {
    const def = D.objet(o.ref), b: HTMLElement = caseObjet(def, { inst: o, nouveau: false, taille: 52, clic: () => { if (panneauExiste('fiche-objet')) void ouvrirPanneau('fiche-objet', { uid: o.uid, ref: o.ref }); else montrerBulle(b, h('strong', null, fr(def.nom))); } });
    return b;
  }));
}

function part(a: Artisan, p: Part, etat: EtatCombat, seul: boolean): HTMLElement {
  const parti = !p.xp && !p.ble && !p.objets.length && etat.resultat?.addition.xp[a.id] === undefined;
  return h('section.ticket__part', null,
    h('header.ticket__qui', null, h('span.ticket__portrait', null, portraitArtisan(a, 44)), h('span', null, h('strong', null, a.nom), h('small', null, fr(`Niveau ${a.niveau}`)))),
    parti && !seul ? h('p.ticket__rien', null, 'A quitté le service avant la fin.') : [
      h('ul', null, ligneTicket('Expérience', qui(p.xp, ' XP')), ligneTicket('Blé', qui(p.ble, iconeUi('ui-ble', 20)))),
      jaugeXp(a, p),
      p.niveaux ? h('div.ticket__niveau', null, h('img', { src: './ressources/ui/toque-or.webp', alt: '' }), h('span', null, h('strong', null, fr(`Niveau ${a.niveau} !`)), h('small', null, fr(`${pluriel(p.pointsGagnes, 'point')} à placer`)))) : null,
      p.sortsGagnes.length ? h('ul.ticket__sorts', null, p.sortsGagnes.map(s => h('li', null, iconeSort(s, 40), h('span', null, h('small', null, s.classe ? 'Nouveau sort' : 'Recette de famille'), h('strong', null, fr(s.nom)))))) : null,
      objets(p.objets)
    ]);
}

function ligneCommande(etat: EtatCombat): Enfant {
  const k = etat.resultat?.addition.commande, d = k ? COMMANDES[k.id] : undefined;
  if (!k || !d || k.respectee === null) return null;
  const choix = new Set(Object.values(etat.commande?.choix ?? {})), quoi = choix.size > 1 ? 'de bonus' : choix.has('ristourne') ? 'de Ristourne' : 'de Savoir-faire';
  return h('div.ticket__commande', { data: { tenue: k.respectee ? 'oui' : 'non' } }, iconeUi(k.respectee ? 'menu-valider' : 'menu-fermer', 30),
    h('span', null, h('strong', null, fr(`Commande ${k.respectee ? 'tenue' : 'ratée'} : ${d.nom}`)), h('small', null, fr(k.respectee ? `+${k.bonus} % ${quoi}` : k.raison ? `${k.raison[0]!.toUpperCase()}${k.raison.slice(1)}` : d.regle))));
}

function lignePrime({ prime }: ResultatFinDeCombat, seul: boolean): Enfant {
  if (!prime || !D.existe('monstre', prime.monstre)) return null;
  const tresse = prime.tresses ? D.objet(CHASSE.monnaie).nom : '';
  return h('div.ticket__commande', { data: { tenue: 'oui' } }, h('span.ticket__monstre', null, portraitMonstre(D.monstre(prime.monstre).dessin ?? prime.monstre, 46)),
    h('span', null, h('strong', null, 'Mise à prix : affaire réglée !'), h('small', null, fr(`${enBle(prime.ble)}${tresse ? ` et une ${tresse}` : ''} de prime${seul ? '' : ' chacun'}`))));
}

function premieresFois(ids: string[], etat: EtatCombat): Enfant {
  const l = ids.filter(id => D.existe('monstre', id));
  return l.length ? rubrique('Nouveau au bestiaire', h('div.ticket__monstres', null, l.map(id => {
    const c = etat.combattants.find(x => x.monstre === id);
    return h('button', { type: 'button', onclick: () => { if (panneauExiste('fiche-monstre')) void ouvrirPanneau('fiche-monstre', { monstre: id }); } }, h('span.ticket__monstre', null, c ? portraitDe(c, 46) : null), fr(D.monstre(id).nom));
  }))) : null;
}

function quetes(ids: string[], artisans: Artisan[]): Enfant {
  const l = ids.flatMap(id => {
    if (!D.existe('quete', id)) return [];
    const a = artisans.find(x => x.quetes[id]?.etat === 'encours'), p = a && systeme.progression(a, id), o = p?.objectifs.find(x => x.fait < x.total);
    return [h('li', null, iconeUi('menu-quetes', 28), h('span', null, h('strong', null, fr(D.quete(id).nom)), h('small', null, o ? fr(o.texte) : 'C’est fait : va le dire !')), o && o.total > 1 ? h('b', null, `${nombre(o.fait)}/${nombre(o.total)}`) : null)];
  });
  return l.length ? rubrique('Tes quêtes avancent', h('ul.ticket__liste', null, l)) : null;
}

/** Le ticket. La promesse se tient quand le joueur le range. */
export function addition(r: ResultatFinDeCombat, etat: EtatCombat): Promise<void> {
  ouverte?.();
  // Le ticket dit déjà les niveaux et les succès : leurs rubans ne les répètent pas. Les autres attendent qu'il soit rangé.
  retenirAnnonces('addition', true);
  annoncesDites(['niveau', 'succes']);
  const parts = jeu.compte.artisans.flatMap(a => (r.parArtisan[a.id] ? [[a, r.parArtisan[a.id]!] as const] : [])), somme = (k: 'xp' | 'ble') => parts.reduce((s, [, p]) => s + p[k], 0);
  const faible = r.victoire ? null : pointFaible(etat), abandon = !!etat.resultat?.abandon, tampon = r.victoire ? 'Victoire' : 'Service raté';
  // Les points oubliés, la tenue trop légère : on ne le dit qu'après une vraie défaite, et une chose à la fois
  const habits = r.victoire || abandon ? null : parts.flatMap(([a]) => { const t = systeme.conseilDeTenue(a); return t ? [fr(`Un conseil${parts.length > 1 ? ` pour ${a.nom}` : ''} : ${t}`)] : []; })[0];
  const suite = bouton('Continuer', { genre: 'principal', large: true, cle: 'continuer', clic: () => ouverte?.() });
  const relire = journal().manches.length ? h('p.ticket__journal', null, bouton('Relire le combat', { petit: true, icone: 'menu-messages', cle: 'journal', clic: () => void ouvrirPanneau('journal') })) : null;
  const papier = h('div.ticket__papier', { tabindex: '-1' },
    h('header.ticket__tete', null, h('img.ticket__epis', { src: './ressources/ui/epis.webp', alt: '' }), h('h2', { id: 'addition-titre' }, 'L’addition'), h('p', null, fr(resumeCombat(etat, r.victoire)))),
    h('strong.tampon', { data: { long: tampon.length > 9 ? 'oui' : null } }, h('span', null, tampon)),
    r.victoire ? null : h('p.ticket__consolation', null, abandon ? 'Tu as rendu ton tablier : pas d’addition cette fois.' : 'Rien n’est perdu : tu gardes tout ce que tu avais. Reprends des forces, et reviens.',
      faible ? h('span.ticket__conseil', null, iconeElement(faible.element, 26), h('span', null, fr('Un conseil : '), h('span', { style: 'white-space:nowrap' }, faible.nom), ' craint ', h('strong', null, CRAINTES[faible.element]), '.')) : null,
      habits ? h('span.ticket__conseil', null, iconeUi('menu-artisan', 26), h('span', null, habits)) : null),
    r.victoire ? null : relire,
    r.zoneLiberee && D.existe('zone', r.zoneLiberee) ? h('div.ticket__fete', null, h('img', { src: './ressources/ui/sceau.webp', alt: '' }), h('span', null, h('small', null, 'Zone libérée'), h('strong', null, fr(D.zone(r.zoneLiberee).nom)))) : null,
    ligneCommande(etat), lignePrime(r, parts.length === 1),
    r.victoire || parts.some(([, p]) => p.xp || p.objets.length) ? parts.map(([a, p]) => part(a, p, etat, parts.length === 1)) : null,
    parts.length > 1 && r.victoire ? h('ul.ticket__total', null, ligneTicket('Total de la brigade', [`+${nombre(somme('xp'))} XP`]), ligneTicket('', [`+${nombre(somme('ble'))}`, iconeUi('ui-ble', 20)])) : null,
    r.feve && D.existe('objet', r.feve) ? h('div.ticket__fete', null, caseObjet(D.objet(r.feve), { taille: 54 }), h('span', null, h('small', null, 'Tu as trouvé la fève'), h('strong', null, fr(D.objet(r.feve).nom)))) : null,
    premieresFois(r.bestiaire, etat), quetes(r.quetes, parts.map(([a]) => a)),
    r.succes.length ? rubrique(r.succes.length > 1 ? 'Succès obtenus' : 'Succès obtenu', h('ul.ticket__liste', null, r.succes.map(s => h('li', null, iconeUi('menu-succes', 30), h('span', null, h('strong', null, fr(s.nom)), h('small', null, fr(s.texte))), h('b', null, `+${s.points}`))))) : null,
    r.victoire ? relire : null,
    h('footer.ticket__fin', null, h('p', null, r.victoire ? 'Service compris. Merci, et à la prochaine fournée !' : 'La maison garde ta table.'), h('span.ticket__barres', { 'aria-hidden': 'true' })));
  const racine = h('div.addition', { role: 'dialog', 'aria-modal': 'true', 'aria-labelledby': 'addition-titre', data: { issue: r.victoire ? 'victoire' : 'ratee' } }, h('div.ticket', null, papier), h('div.addition__suite', null, suite));
  const touches = (e: KeyboardEvent) => { if (e.key === 'Escape' && !couche('dialogue').inert) { e.preventDefault(); e.stopImmediatePropagation(); ouverte?.(); } };
  addEventListener('keydown', touches, true);
  couche('dialogue').append(racine);
  fenetre('dialogue', true);
  suite.focus({ preventScroll: true });
  son.jouer('tampon', { delai: IMPRESSION + 160 });
  // Le niveau gagné se fête ici, puisque son ruban ne passera pas ; sinon, le succès.
  if (parts.some(([, p]) => p.niveaux)) son.jouer('niveau', { delai: IMPRESSION + 700 }); else if (r.succes.length) son.jouer('succes', { delai: IMPRESSION + 700 }); else if (somme('ble')) son.jouer('ble', { delai: IMPRESSION + 350 });
  return new Promise(fini => {
    ouverte = () => {
      ouverte = null;
      removeEventListener('keydown', touches, true);
      racine.classList.add('part'); racine.inert = true;
      setTimeout(() => racine.remove(), 220);
      fenetre('dialogue', false);
      retenirAnnonces('addition', false);
      fini();
    };
  });
}
