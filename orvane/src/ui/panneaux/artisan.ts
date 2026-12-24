// L'artisan : ses points et ses valeurs, ses panoplies, son allure, son titre.
import { son } from '../../audio';
import '../styles/artisan.css';
import { systeme } from '../../systeme';
import { CONST } from '../../combat/constantes';
import { D } from '../../donnees';
import { jeu } from '../../noyau/jeu';
import { grouper } from '../../systeme/signaux';
import { message } from '../../noyau/bus';
import { nombre, pluriel } from '../../noyau/textes';
import { ELEMENTS, type Element } from '../../types/commun';
import type { CaracObjet } from '../../types/contenu';
import type { ApparenceArtisan, Artisan, CapitalArtisan } from '../../types/etat';
import { iconeUi, portraitArtisan } from '../../rendu/icones';
import { confirmer } from '../base/boites';
import { h } from '../dom';
import { bouton, fr, ligne, onglets, titreSection, vide } from '../composants';
import { definirPanneau, type Contexte } from '../panneaux';
import { effetSecondaire, iconeCarac, nomCarac, nomDeClasse, nomElement, sensCarac, texteStat, triees, unite, valeursDe, type Stats } from './artisan/mots';
import { NUANCIERS, REGLAGES, avecCouleur, choixCouleur, couleurDe } from './artisan/apparence';
import { blocPanoplie } from './artisan/panoplie';
import { deuxColonnes, dire, etatDe, repeter } from './artisan/pieces';

type Onglet = 'valeurs' | 'panoplies' | 'apparence' | 'titre';
type Lieu = Element | 'victuailles';
interface Etat { onglet: Onglet; artisan: string; brouillon: CapitalArtisan | null; ouverte: string; avant: ApparenceArtisan | null }
const LIEUX: readonly Lieu[] = [...ELEMENTS, 'victuailles'];

const lire = (c: CapitalArtisan, l: Lieu): number => (l === 'victuailles' ? c.victuailles : c.affinites[l]);
const avec = (c: CapitalArtisan, l: Lieu, v: number): CapitalArtisan => (l === 'victuailles' ? { ...c, victuailles: v } : { ...c, affinites: { ...c.affinites, [l]: v } });
const pareils = (a: CapitalArtisan, b: CapitalArtisan): boolean => LIEUX.every(l => lire(a, l) === lire(b, l));

definirPanneau<{ onglet?: Onglet }>({
  nom: 'artisan', titre: 'Mon artisan', icone: 'menu-artisan', forme: 'large',
  rendre(c) {
    const a = jeu.artisan, e = etatDe<Etat>(c, { onglet: c.props.onglet ?? 'valeurs', artisan: a.id, brouillon: null, ouverte: '', avant: null });
    if (e.artisan !== a.id) Object.assign(e, { artisan: a.id, brouillon: null, avant: null });
    c.titre(a.titre ? `${a.nom}, ${a.titre}` : a.nom);
    const reste = systeme.caracteristiques(a).capital.reste;
    c.bande.append(onglets<Onglet>([
      { id: 'valeurs', texte: 'Caractéristiques', badge: e.onglet === 'valeurs' ? null : reste || null }, { id: 'panoplies', texte: 'Panoplies' }, { id: 'apparence', texte: 'Apparence' }, { id: 'titre', texte: 'Titre' }
    ], e.onglet, o => { e.onglet = o; c.rafraichir(); c.corps.scrollTop = 0; }));
    deuxColonnes(c);
    ({ valeurs: ongletValeurs, panoplies: ongletPanoplies, apparence: ongletApparence, titre: ongletTitre })[e.onglet](c, e, a);
    // Fermer sans valider ne jette rien : on demande
    const voulu = e.brouillon;
    if (voulu) c.quitter(ferme => { if (ferme) void garderLesPoints(a, voulu); });
  }
});

// ---------------------------------------------------------------------------------------------------------------------
// Caractéristiques
// ---------------------------------------------------------------------------------------------------------------------

/** Ce que « Répartir pour moi » ferait, sans toucher à l'artisan : essayé sur un double sans équipement, qui n'a donc rien à remettre au sac. */
function proposition(a: Artisan): CapitalArtisan {
  const outil = a.equipement.outil, sansCondition = outil && !systeme.objet(outil.ref).equipement?.condition;
  const double: Artisan = { ...structuredClone(a), sac: [], equipement: sansCondition ? { outil } : {} };
  systeme.repartir(double);
  return double.capital;
}
/** Applique le brouillon d'un seul coup. On ne reprend les points que si l'un d'eux baisse : sinon l'équipement n'a pas à bouger. */
function appliquer(a: Artisan, voulu: CapitalArtisan): boolean {
  return grouper('points', () => {
    if (LIEUX.some(l => lire(voulu, l) < lire(a.capital, l))) systeme.reprendrePoints(a);
    for (const l of LIEUX) {
      const n = lire(voulu, l) - lire(a.capital, l);
      if (n > 0 && !dire(systeme.placerPoint(a, l, n))) return false;
    }
    return true;
  });
}

const valider = (a: Artisan, voulu: CapitalArtisan): void => { if (appliquer(a, voulu)) son.jouer('valider'), message(fr('C’est noté : tes points sont placés.'), 'succes'); };
async function garderLesPoints(a: Artisan, voulu: CapitalArtisan): Promise<void> {
  if (await confirmer('Tu as déplacé des points sans les valider. On les garde comme ça ?', { titre: 'Tes points', oui: 'Je garde', non: 'Je laisse tomber' })) valider(a, voulu);
}

function ongletValeurs(c: Contexte<unknown>, e: Etat, a: Artisan): void {
  if (e.brouillon && pareils(e.brouillon, a.capital)) e.brouillon = null;
  const capital = e.brouillon ?? a.capital, essai = { ...a, capital }, k = systeme.caracteristiques(a), k2 = e.brouillon ? systeme.caracteristiquesAvec(a, { capital }) : k;
  const poser = (n: CapitalArtisan) => { e.brouillon = n; c.rafraichir(); };
  const bouger = (l: Lieu, sens: 1 | -1) => (pas: number): boolean => {
    const actuel = e.brouillon ?? a.capital, v = lire(actuel, l), n = sens > 0 ? Math.min(pas, systeme.pointsPossibles({ ...a, capital: actuel }, l)) : Math.min(pas, v);
    if (n <= 0) return false;
    poser(avec(actuel, l, v + sens * n));
    return true;
  };

  const reste = k2.capital.reste, utilise = LIEUX.some(l => lire(capital, l));
  const tete = h(`div.points__tete${reste ? '' : '.points__tete--vide'}`, null,
    h('strong.points__reste', null, nombre(reste)),
    h('span.points__mots', null, h('b', null, reste === 1 ? 'point à placer' : 'points à placer'), h('small', null, fr('Dans un élément, chaque point vaut +1 % de dégâts et de soins.'))));
  const placer = h('section.points', { 'aria-label': 'Mes points' }, tete,
    h('div.points__liste', null, LIEUX.map(l => lignePoints(l, essai, a.capital, k2, k, bouger))),
    h('div.points__aides', null,
      bouton('Répartir pour moi', { genre: 'ardoise', petit: true, cle: 'repartir', clic: () => { const p = proposition(a); if (pareils(p, capital)) message('C’est déjà réparti comme je te le conseille.'); else poser(p); } }),
      bouton('Tout reprendre', { genre: 'ardoise', petit: true, cle: 'reprendre', desactive: !utilise, raison: 'Aucun point n’est encore placé.', clic: () => poser({ affinites: { F: 0, E: 0, T: 0, S: 0, C: 0 }, victuailles: 0 }) })),
    h('p.points__conseil', null, fr(`Chaque niveau donne ${CONST.CAPITAL_PAR_NIVEAU} points. Un ou deux éléments, ceux de tes sorts préférés, frappent plus fort que cinq à moitié. Mais c’est ta cuisine : place-les où tu veux, et reprends tout quand tu veux.`)));
  c.corps.append(h('div.colonnes', null, placer, toutesLesValeurs(c, e, k, k2)));

  if (e.brouillon) {
    const avant = valeursDe(k), apres = valeursDe(k2), d = Object.fromEntries(Object.keys(apres).map(x => [x, (apres[x as CaracObjet] ?? 0) - (avant[x as CaracObjet] ?? 0)])) as Stats;
    const l = triees(d);
    c.pied.append(
      h('div.pied__bilan', { 'aria-live': 'polite', tabindex: l.length > 3 ? '0' : null }, l.length ? l.map(([x, v]) => h(`span.total__un${v < 0 ? '.total__un--perte' : ''}`, null, iconeCarac(x, 20), texteStat(x, v))) : h('span.pied__note', null, 'Rien de changé au total')),
      bouton('Annuler', { genre: 'discret', cle: 'annuler', clic: () => { e.brouillon = null; c.rafraichir(); } }),
      bouton('Valider', { genre: 'principal', icone: 'menu-valider', cle: 'valider', clic: () => { const v = e.brouillon!; e.brouillon = null; valider(a, v); c.rafraichir(); } }));
  }
}

function lignePoints(l: Lieu, a: Artisan, pris: CapitalArtisan, k: ReturnType<typeof systeme.caracteristiques>, k0: typeof k, bouger: (l: Lieu, sens: 1 | -1) => (pas: number) => boolean): HTMLElement {
  const v = lire(a.capital, l), avant = lire(pris, l), vie = l === 'victuailles', nom = vie ? 'Victuailles' : nomElement(l);
  const total = vie ? k.victuaillesMax : k.affinites[l], total0 = vie ? k0.victuaillesMax : k0.affinites[l], cout = systeme.coutPoints(a, l, 1), possible = systeme.pointsPossibles(a, l) > 0;
  const rond = (sens: 1 | -1, ok: boolean) => {
    const b = h('button.rond.rond--pas', { type: 'button', 'aria-label': `${sens > 0 ? 'Ajouter un point' : 'Retirer un point'} : ${nom}`, 'aria-disabled': ok ? null : 'true', data: { cle: `${l}${sens > 0 ? '+' : '-'}` } }, iconeUi(sens > 0 ? 'menu-plus' : 'menu-moins', 30));
    if (ok) repeter(b, bouger(l, sens));
    return b;
  };
  const paliers = CONST.PALIERS_AFFINITE;
  return h(`div.points__ligne.points__ligne--${l}`, null,
    iconeCarac(l, 34),
    h('span.points__nom', null, h('strong', null, nom), h('small', null, total !== total0 ? [`${nombre(total0)} `, h('b', { class: total > total0 ? 'gain' : 'perte' }, `→ ${nombre(total)}`)] : `${nombre(total)} en tout`)),
    h('div.points__pas', { role: 'group', 'aria-label': nom }, rond(-1, v > 0),
      h('span.points__centre', null, h(`output.points__valeur${v !== avant ? '.points__valeur--change' : ''}`, null, nombre(v)), h('small', null, `coûte ${cout}`)), rond(1, possible)),
    h('span.points__effet', null, fr(vie ? `+${CONST.VICTUAILLES.parPoint} Victuailles par point` : effetSecondaire(l))),
    // Trois paliers de prix : 1 point, puis 2, puis 3
    vie ? null : h('span.points__paliers', { 'aria-hidden': 'true' }, paliers.map((p, i) => { const debut = i ? paliers[i - 1]!.jusqua : 0, taille = Number.isFinite(p.jusqua) ? p.jusqua - debut : 160; return h('i', { style: { '--p': `${Math.max(0, Math.min(100, 100 * (v - debut) / taille))}%` } }); })));
}

const FAMILLES: [string, readonly CaracObjet[]][] = [
  ['À chaque tour', ['victuailles', 'cm', 'pas', 'rayon', 'commis']], ['Pour frapper et soigner', ['F', 'E', 'T', 'S', 'C', 'levure', 'coupDeMaitre', 'remontant']],
  ['Au contact', ['ouverture', 'rideau', 'fauxFuyant']], ['Pour encaisser', ELEMENTS.map(x => `conservation${x}` as const)], ['Après le combat', ['savoirFaire', 'ristourne']]
];
const SOURCES = [['base', 'base'], ['points', 'points'], ['equipement', 'équipement'], ['panoplies', 'panoplies'], ['repas', 'plat']] as const;

function toutesLesValeurs(c: Contexte<unknown>, e: Etat, k: ReturnType<typeof systeme.caracteristiques>, k2: typeof k): HTMLElement {
  const avant = valeursDe(k), apres = valeursDe(k2);
  return h('section', { 'aria-label': 'Toutes mes valeurs' }, FAMILLES.map(([nom, l]) => [
    titreSection(nom),
    h('div.stats.stats--mes', null, l.map(x => {
      const v = apres[x] ?? 0, v0 = avant[x] ?? 0, d = k2.detail[x] as (Record<string, number> | undefined), parts = SOURCES.filter(([s]) => d?.[s]), somme = parts.reduce((s, [p]) => s + d![p]!, 0), ouverte = e.ouverte === x;
      return h('button.stat', { type: 'button', 'aria-expanded': String(ouverte), data: { cle: `v-${x}` }, onclick: () => { e.ouverte = ouverte ? '' : x; c.rafraichir(); } }, iconeCarac(x, 26),
        h('span.stat__nom', null, nomCarac(x), h('span.stat__source', null, parts.length ? parts.map(([s, mot], i) => [i ? h('i', null, d![s]! < 0 ? '−' : '+') : d![s]! < 0 ? '−' : null, h(`span.source--${s}`, null, `${mot} ${nombre(Math.abs(d![s]!))}`)]) : 'rien pour le moment', parts.length && somme !== v ? ` (plafond : ${nombre(v)}${unite(x)})` : null)),
        h('span.stat__valeur', null, v !== v0 ? [h('small.stat__avant', null, `${nombre(v0)} → `), h('span', { class: v > v0 ? 'gain' : 'perte' }, `${nombre(v)}${unite(x)}`)] : `${v < 0 ? '−' : ''}${nombre(Math.abs(v))}${unite(x)}`),
        ouverte ? h('span.stat__sens', null, fr(sensCarac(x))) : null);
    }))
  ]));
}

// ---------------------------------------------------------------------------------------------------------------------
// Panoplies, apparence, titre
// ---------------------------------------------------------------------------------------------------------------------

function ongletPanoplies(c: Contexte<unknown>, _e: Etat, a: Artisan): void {
  const portees = systeme.panoplies(a), refs = new Set(a.sac.map(o => o.ref)), dites = new Set(portees.map(p => p.id));
  const dormantes = D.tout.panoplies.filter(p => !dites.has(p.id) && p.pieces.some(x => refs.has(x))).sort((x, y) => y.niveau - x.niveau);
  if (!portees.length && !dormantes.length) { c.corps.append(vide('Aucune panoplie pour l’instant. Porte deux pièces de la même famille : elles se donnent un coup de main.', 'menu-artisan')); return; }
  const total: Stats = {};
  for (const p of portees) for (const [x, v] of triees(p.bonus)) total[x] = (total[x] ?? 0) + v;
  const somme = triees(total);
  if (somme.length) c.corps.append(titreSection('Ce qu’elles t’apportent'), h('div.total', null, somme.map(([x, v]) => h('span.total__un', null, iconeCarac(x, 20), texteStat(x, v)))));
  c.corps.append(h('div.panoplies', null, [...portees.sort((x, y) => y.portees - x.portees).map(p => p.id), ...dormantes.map(p => p.id)].map(id => h('section.carte.panoplie', null, blocPanoplie(a, id)))),
    h('p.points__conseil', null, h('span.garde-robe__legende', null, h('i.est-porte'), 'porté'), h('span.garde-robe__legende', null, iconeUi('menu-sac', 20), 'dans ton sac'), h('span.garde-robe__legende', null, h('i.est-absent'), 'à trouver')));
}

function ongletApparence(c: Contexte<unknown>, e: Etat, a: Artisan): void {
  e.avant ??= a.apparence;
  const mettre = (p: ApparenceArtisan) => { a.apparence = p; jeu.changement('apparence'); c.rafraichir(); };
  const change = JSON.stringify(e.avant) !== JSON.stringify(a.apparence);
  c.corps.append(h('div.colonnes', null,
    h('section.miroir', { 'aria-label': 'Aperçu' }, h('div.miroir__glace', null, h('span.vestiaire__socle', { 'aria-hidden': 'true' }), portraitArtisan(a, 250, { cadrage: 'entier', classe: 'vestiaire__portrait' })),
      h('p.miroir__nom', null, h('strong', null, a.nom), h('small', null, nomDeClasse(a))),
      bouton('Comme avant', { genre: 'ardoise', petit: true, cle: 'avant', desactive: !change, raison: 'Rien n’a changé.', clic: () => mettre(e.avant!) })),
    h('section', { 'aria-label': 'Couleurs' }, REGLAGES.map(r => choixCouleur(r.titre, NUANCIERS[r.nuancier], couleurDe(a.apparence, r.id), v => mettre(avecCouleur(a.apparence, r.id, v)), r.id)),
      h('p.points__conseil', null, fr('Une pièce d’équipement qui a sa propre allure passe par-dessus ta tenue.')))));
}

function ongletTitre(c: Contexte<unknown>, _e: Etat, a: Artisan): void {
  const l = systeme.titres(jeu.compte, a), choisir = (t: string | null) => { dire(systeme.choisirTitre(jeu.compte, a, t), t ? `On t’appellera « ${a.nom}, ${t} ».` : 'Plus de titre : ton prénom suffit.', 'craie'); };
  const enseigne = h('div.enseigne', null, h('strong', null, a.nom), h('span', null, a.titre ?? nomDeClasse(a)));
  if (!l.length) { c.corps.append(enseigne, vide('Pas encore de titre. Les succès, les quêtes et les donjons en donnent.', 'menu-succes')); return; }
  c.corps.append(h('div.colonnes', null, h('section', { 'aria-label': 'Ton enseigne' }, enseigne), h('section', { 'aria-label': 'Mes titres' }, titreSection('Mes titres', pluriel(l.length, 'gagné')), h('div.liste-titres', null,
    ligne({ titre: 'Sans titre', detail: 'Juste ton prénom', choisi: !a.titre, cle: 'titre-', clic: () => choisir(null) }),
    l.map(t => ligne({ icone: iconeUi('menu-succes', 34), titre: fr(t), choisi: a.titre === t, cle: `titre-${t}`, droite: a.titre === t ? iconeUi('menu-valider', 26) : null, clic: () => choisir(t) }))))));
}
