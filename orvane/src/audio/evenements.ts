// Le bruit de chaque événement de combat. La scène de combat demande effetPour(e) au moment où elle le montre et joue le nom
// rendu ; null : rien à entendre, ou déjà entendu avec l'événement d'avant.
import type { Evenement } from '../combat/types';
import type { ElementSort } from '../types/commun';
import type { EtatId } from '../types/contenu';
import { pasPour, type NomEffet } from './manifeste';

const GOUT = { F: 'flambee', E: 'eaudace', T: 'terroir', S: 'souffle', C: 'eclair', N: 'neutre' } as const satisfies Record<ElementSort, string>;
/** Les états qui font plaisir à celui qui les porte. */
const HEUREUX: ReadonlySet<EtatId> = new Set<EtatId>(['derobe', 'plante', 'glissant', 'nappe', 'feve', 'maree-haute', 'maree-basse', 'invulnerable']);

/** Les effets de boss dont le nom ne dit pas le bruit, ou le dit de travers (« barrage » n'est pas la rage, « moineau » n'est pas de l'eau). */
const A_PART: Readonly<Record<string, NomEffet>> = {
  lucidite: 'page', 'voeux-offerts': 'bonus', courant: 'impact-eaudace', 'terre-barrage': 'impact-terroir', 'boum-barrage': 'choc', 'choc-barrage': 'choc', 'ole-torchon': 'lancer-souffle', 'ding-tirage': 'tour',
  'boutique-ouvre': 'tour', 'champi-gnon': 'choc', garde: 'parade', compte: 'bonus', 'fil-coupe': 'piege-declenche', 'pousse-boutique': 'impact-terroir', 'ficelle-casse': 'piege-declenche',
  'dechire-carton': 'page', 'dechire-film': 'page', 'dechire-blister': 'impact-eclair', 'dechire-polystyrene': 'impact-souffle', 'dechire-bulle': 'toucher', 'dechire-sachet': 'objet', 'blister-fendu': 'impact-eclair',
  'biscuit-sort': 'bond', 'boite-pliee': 'page', 'renvoi-film': 'poussee', 'sachet-vole': 'lancer-souffle', 'bulle-pop': 'toucher', 'colis-tombe': 'choc', 'carton-livre': 'choc', 'chute-arrivage': 'choc',
  grille: 'impact-flambee', miettes: 'croquer', 'eau-armure': 'impact-eaudace', 'brume-tombe': 'impact-souffle', 'brume-dissipee': 'lancer-souffle', oreilles: 'bonus', 'rire-apaise': 'soin', 'hurle-larsen': 'impact-eclair',
  'poudre-miettes': 'croquer', 'chute-brindille': 'piege-pose', 'envol-moineau': 'bond', 'recharge-ventre': 'soin', 'tic-du-pied': 'tic', 'garde-balancier': 'choc',
  'sac-vole': 'ble', 'sac-en-joue': 'croquer', 'rat-fle': 'ble', recrache: 'ble', 'rat-fle-ratee': 'malus', 'trone-casse': 'choc', 'sac-rendu': 'ble'
};
/** Les mots des effets de boss, du plus précis au plus vague. Un effet inconnu fait un souffle neutre. */
const BOSS: readonly [RegExp, NomEffet | null][] = [
  [/^(soin|depart)$/, null], // le moteur les double d'un événement ordinaire
  [/^terrain:plein/, 'choc'], [/^terrain:vide/, 'impact-terroir'], [/^terrain:/, 'lancer-terroir'],
  [/solde|prix|caisse|promo|rire|rica|ticket|monnaie|remise|facture/, 'boss-rire'],
  [/^rate|gache|engourdi|epuis|panne|vide|fond$/, 'malus'],
  [/hurl|rugi|cri\b|grogn|gronde|colere|rage|reveil|demasque|mue|enrage/, 'boss-grondement'],
  [/mange|avale|croque|devore|morsure|mord|gobe|grignot|rong/, 'croquer'],
  [/etiquette|carte|affiche|contrat|liste|page|papier/, 'page'],
  [/cloche|sonn|ding|alarme|horloge/, 'tour'], [/porte|volet|rideau|grille|trappe/, 'porte'],
  [/eblou|lumi|neon|flash|phare|projecteur/, 'lancer-eclair'],
  [/carapace|bouclier|armure|coque|blind/, 'bouclier'], [/piege|filet|toile|colle|hamecon/, 'piege-pose'],
  [/feu|flam|brais|brul|four|lave|vapeur/, 'impact-flambee'], [/eau|vague|maree|pluie|lait|creme|sauce|beurre|jus|encre/, 'impact-eaudace'],
  [/eclair|foudre|orage|sucre|glace|cristal|verre/, 'impact-eclair'], [/vent|souffl|farine|fumee|nuage|neige|poudre/, 'impact-souffle'],
  [/terre|sable|roche|eboul|racine|boue|motte/, 'impact-terroir'],
  [/ruee|charge|coup|ecras|choc|boum|chute|effondr|tombe/, 'choc'], [/pouss|recul|roul|chariot|caddie|gliss/, 'poussee'], [/saut|bond|envol|plonge/, 'bond'],
  [/appel|renfort|invoqu|ponte|eclos|naiss/, 'invocation'], [/recharge|regener|repas|festin/, 'soin']
];
const effetBoss = (nom: string): NomEffet | null => { if (Object.hasOwn(A_PART, nom)) return A_PART[nom]!; const r = BOSS.find(([m]) => m.test(nom)); return r ? r[1] : 'lancer-neutre'; };

/** `sol` : matière sous les pieds du marcheur. Un « deplacement » rend un seul pas, à rejouer à chaque case. */
export function effetPour(e: Evenement, sol = ''): NomEffet | null {
  switch (e.type) {
    // avant et autour du combat
    case 'placement': return 'toucher';
    case 'rejoint': case 'quitte': return 'porte';
    case 'pret': return 'valider';
    case 'debut': return 'engager';
    case 'absent': return 'refus';
    case 'fin': return e.vainqueur === 'artisans' ? 'victoire' : 'defaite';
    // la conduite du tour
    case 'manche': return 'craie';
    case 'heure-de-pointe': return e.debut ? 'dix-secondes' : null;
    case 'tour': return 'tour';
    case 'fin-tour': return null;
    case 'commande': return e.respectee === false ? 'refus' : 'craie';
    case 'cuisson': return 'tic';
    // bouger
    case 'deplacement': return pasPour(sol);
    case 'rideau': return 'parade';
    case 'bute': return e.poussee ? 'choc' : 'parade';
    case 'revele': return 'page';
    case 'bond': case 'echange': case 'dans-le-dos': return 'bond';
    case 'pousse': case 'attire': case 'ramene': return 'poussee';
    case 'ecrasement': return 'choc';
    case 'resiste': return 'parade';
    // les sorts et ce qu'ils font
    case 'lancer': return e.maitre ? 'coup-de-maitre' : `lancer-${GOUT[e.element]}`;
    case 'degats':
      if (e.ecrasement) return null; // le choc vient de s'entendre
      return e.perdu > 0 ? `impact-${GOUT[e.element]}` : 'parade';
    case 'rebond': return 'lancer-eclair';
    case 'maree': return 'lancer-eaudace';
    case 'soin': return 'soin';
    case 'bouclier': return e.total > 0 ? 'bouclier' : 'malus';
    case 'etat': return e.action === 'fini' && !e.efface ? null : HEUREUX.has(e.etat) === (e.action === 'pose') ? 'bonus' : 'malus';
    case 'retrait': return e.n > 0 ? 'malus' : 'parade';
    case 'bonus': return e.action === 'fini' && !e.efface ? null : (e.valeur >= 0) === (e.action === 'pose') ? 'bonus' : 'malus';
    case 'gain-cm': case 'renforce': return 'bonus';
    case 'entame': return 'malus';
    case 'objet': return 'croquer';
    // ce qu'on pose au sol
    case 'pose':
      if (e.cache && e.camp === 'monstres') return null; // un piège ennemi ne se trahit pas
      return ({ piege: 'piege-pose', fournee: 'petrir', nappe: 'page', graine: 'pas-sable', ustensile: 'equiper', 'case-speciale': 'tampon' } as const)[e.quoi];
    case 'declenchement':
      return ({ piege: 'piege-declenche', fournee: 'fournee', nappe: null, graine: 'lancer-terroir', ustensile: 'lancer-neutre', 'case-speciale': 'tampon' } as const)[e.quoi];
    case 'disparait': return e.raison === 'casse' ? 'choc' : null;
    // qui arrive, qui s'en va
    case 'invoque': case 'apparition': return 'invocation';
    case 'tombe': return 'chute';
    // les boss
    case 'boss-phase': return 'boss-grondement';
    case 'boss-annonce': return 'boss-annonce';
    case 'boss-jauges': return null;
    case 'boss-effet': return effetBoss(e.effet);
    default: e satisfies never; return null;
  }
}
