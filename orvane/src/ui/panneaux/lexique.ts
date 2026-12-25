// Le Lexique : comment on joue, en huit étapes, et tous les mots du jeu. Les chiffres viennent des règles, jamais du texte.
import '../../systeme';
import LEXIQUE from '../../../donnees/communs/lexique.json';
import { CONST } from '../../combat/constantes';
import { VIE } from '../../monde/vie';
import { sansAccents } from '../../noyau/textes';
import { iconeElement, iconeUi } from '../../rendu/icones';
import { ASSAISONNEMENT, COMPTOIR, COUP_DE_POUCE } from '../../systeme/constantes';
import { onglets, recherche, vide } from '../composants';
import { h } from '../dom';
import { definirPanneau } from '../panneaux';
import { etatDe } from './artisan/pieces';
import { ELEMENTS, fr, VICTOIRES_TAUX } from './monde/commun';

interface Mot { id: string; mot: string; groupe: string; def: string; aussi?: string[]; icone?: string }
interface Etat { onglet: 'jouer' | 'mots'; cherche: string; vise?: string }

const { groupes: GROUPES, jouer: ETAPES, mots: MOTS } = LEXIQUE as { groupes: { id: string; nom: string; icone: string }[]; jouer: { titre: string; icone: string; texte: string }[]; mots: Mot[] };
const plus = (k: number): number => Math.round((k - 1) * 100), [, attendri1, attendri2] = CONST.ETATS.attendri.conservation!, G = CONST.GROUPE_XP;
/** Les chiffres qu'il faut calculer un peu avant de les dire ; les autres se lisent tels quels dans les règles : {ENTAME.pct}. */
const CALCULS: Record<string, number> = {
  painTous: CONST.PAIN_DE_ROUTE.diviseurNiveau / CONST.PAIN_DE_ROUTE.facteurNiveau, palier1: CONST.PALIERS_AFFINITE[0]!.jusqua, palier2: CONST.PALIERS_AFFINITE[1]!.jusqua, maitre: plus(CONST.MAITRE_FOURCHETTE),
  rang2: plus(CONST.RANGS.multiplicateur[2]!), rang3: plus(CONST.RANGS.multiplicateur[3]!), fume: -CONST.ETATS.fume.degatsPct!, attendri1: attendri1!, attendri2: attendri2!, groupe2: plus(G[2]!), groupe3: plus(G[3]!), groupe4: plus(G[4]!),
  arrivage: VIE.arrivageParMinute, assaisonnement: ASSAISONNEMENT.niveau, taxe: COMPTOIR.taxe * 100, victoires: VICTOIRES_TAUX,
  pouce: COUP_DE_POUCE.pct
};
function chiffre(chemin: string): string {
  const v = chemin in CALCULS ? CALCULS[chemin] : chemin.split('.').reduce<unknown>((o, k) => (o as Record<string, unknown> | undefined)?.[k], CONST);
  return typeof v === 'number' ? String(v).replace('.', ',') : '…';
}
const dire = (t: string): string => fr(t.replace(/\{([^}]+)\}/g, (_, c: string) => chiffre(c)));

/** Les mots qui parlent de ce qu'on cherche ; ceux dont c'est le nom d'abord. */
function chercher(texte: string): Mot[] {
  const q = sansAccents(texte.trim());
  if (!q) return MOTS;
  // Dans le texte, seulement un début de mot : « vie » n'est pas dans « revient ».
  const debut = (t: string): boolean => ` ${sansAccents(t).replace(/[^a-z0-9]+/g, ' ')}`.includes(` ${q}`);
  const note = (m: Mot): number => { const nom = sansAccents(m.mot); return nom.startsWith(q) ? 5 : m.aussi?.some(x => sansAccents(x) === q) ? 4 : debut(nom) ? 3 : m.aussi?.some(debut) ? 2 : debut(m.def) ? 1 : 0; };
  return MOTS.map(m => ({ m, n: note(m) })).filter(x => x.n).sort((a, b) => b.n - a.n).map(x => x.m);
}
const unMot = (m: Mot, vise: boolean): HTMLElement => h('div.definition', { class: vise ? 'definition--vise' : '', data: { mot: m.id } }, h('dt', null, m.icone ? iconeUi(m.icone, 26) : null, fr(m.mot)),
  h('dd', null, dire(m.def), m.id === 'elements' ? h('span.definition__elements', null, ELEMENTS.map(e => iconeElement(e, 34))) : null));

definirPanneau<{ mot?: string } | undefined>({
  nom: 'lexique', titre: 'Le Lexique', icone: 'menu-aide', fige: true,
  rendre(c) {
    const vise = c.props?.mot, e = etatDe<Etat>(c, { onglet: vise ? 'mots' : 'jouer', cherche: '' });
    if (vise && e.vise !== vise) { e.onglet = 'mots'; e.cherche = ''; }
    c.bande.append(onglets<Etat['onglet']>([{ id: 'jouer', texte: 'Comment on joue', icone: 'menu-lumiere' }, { id: 'mots', texte: 'Les mots', icone: 'menu-aide' }], e.onglet, o => { e.onglet = o; c.corps.scrollTop = 0; c.rafraichir(); }));
    if (e.onglet === 'jouer') {
      c.corps.append(h('ol.etapes', null, ETAPES.map(x => h('li', null, h('span.etapes__icone', null, iconeUi(x.icone, 50)), h('div', null, h('strong', null, fr(x.titre)), h('p', null, dire(x.texte)))))),
        h('p.etapes__fin', null, 'Le reste s’apprend en jouant. Bon appétit, et bon service.'));
      return;
    }
    const liste = h('div.mots'), remplir = () => {
      const l = chercher(e.cherche), dl = (ms: Mot[]) => h('dl', null, ms.map(m => unMot(m, m.id === vise)));
      liste.replaceChildren(...(!l.length ? [vide('Ce mot n’est pas encore au menu.', 'menu-aide')] : e.cherche.trim() ? [dl(l)] : GROUPES.map(g => h('section', { data: { groupe: g.id } }, h('h3.mots__groupe', null, iconeUi(g.icone, 34), fr(g.nom)), dl(l.filter(m => m.groupe === g.id))))));
      sommaire.hidden = !!e.cherche.trim();
    };
    const sommaire = h('nav.sommaire', { 'aria-label': 'Parties du Lexique' }, GROUPES.map(g => h('button', { type: 'button', onclick: () => liste.querySelector(`[data-groupe="${g.id}"]`)?.scrollIntoView({ block: 'start' }) }, iconeUi(g.icone, 24), fr(g.nom))));
    c.bande.append(recherche(e.cherche, v => { e.cherche = v; remplir(); c.corps.scrollTop = 0; }, 'Chercher un mot'));
    remplir();
    c.corps.append(sommaire, liste);
    if (vise && e.vise !== vise) { e.vise = vise; requestAnimationFrame(() => liste.querySelector(`[data-mot="${CSS.escape(vise)}"]`)?.scrollIntoView({ block: 'center' })); }
  }
});
