// Objets, panoplies, recettes et points de récolte : budgets (BIBLE §3.2), icônes, prix, cohérence.
import { TENUE } from '../../src/systeme/constantes';
import type { BonusSort, CaracObjet, EmplacementObjet, ObjetDef, SortDef } from '../../src/types/contenu';
import {
  bonusVise, budgetPieces, budgetVise, EMPLACEMENTS_RARES, JET, NIVEAU_RARES, poidsDe, poidsDesSorts, poidsNominal, prix, PRIX, PUISSANCE_PAR_CM, composer
} from '../lib/budget';
import { FABRIQUE, FAMILLES_OUTILS, FORMES_EQUIPEMENT, ICONES, METIERS_RECOLTE } from '../lib/catalogue';
import { champ, ref, verifierNiveau, victuaillesReference, type Contexte, type Entree } from './contenu';
import { suggestion, type Lieu } from './rapport';
import { parcourir, verifierSort } from './sorts';

const FIXES: readonly CaracObjet[] = ['cm', 'pas', 'rayon', 'commis'];
const VISIBLES: readonly EmplacementObjet[] = ['toque', 'tablier', 'ceinture', 'sabots', 'outil'];
const pct = (x: number): string => `${Math.round(Math.abs(x) * 100)} %`;

/** Un écart de budget : 15 % de trop ou de moins se signale, 40 % est une faute (à trois points près, pour les petits niveaux). */
export function ecartDeBudget(poids: number, vise: number): { ecart: number; gravite: 'ok' | 'avertissement' | 'faute' } {
  const ecart = vise > 0 ? poids / vise - 1 : 0, points = Math.abs(poids - vise);
  return { ecart, gravite: points <= 3 || Math.abs(ecart) <= 0.15 ? 'ok' : Math.abs(ecart) > 0.4 ? 'faute' : 'avertissement' };
}

export function verifierObjets(x: Contexte): void {
  const { c, r } = x;
  for (const e of c.objets.values()) if (e.sain) {
    const o = e.def, l = e.lieu;
    if (o.type !== 'quete' && e.zone !== 'communs') verifierNiveau(x, e.zone, o.niveau, champ(l, 'niveau'), 'objet');
    typeEtDetails(x, e);
    iconeEtAspect(x, e);
    if (o.equipement) equipement(x, e);
    prixDe(x, e);
    if (o.consommable) for (const [i, f] of o.consommable.effets.entries()) {
      const ou = champ(l, `consommable.effets[${i}]`), manque = (k: string) => r.faute('champ-manquant', ou, `effet « ${f.type} » sans « ${k} »`, `Ajoute « ${k} ».`);
      if ((f.type === 'soin' || f.type === 'bonus' || f.type === 'xpMetier' || f.type === 'degats') && f.valeur === undefined) manque('valeur');
      if (f.type === 'soinPct' && f.pct === undefined) manque('pct');
      if (f.type === 'bonus' && !f.carac) manque('carac');
      if (f.type === 'bonus' && !f.minutes && !f.tours) manque('minutes');
      if (f.type === 'etat' && !f.etat) manque('etat');
      if (f.type === 'xpMetier' && !f.metier) manque('metier');
      const combat = o.consommable.usage !== 'hors-combat', part = (f.valeur ?? 0) / victuaillesReference(o.niveau);
      if (f.type === 'soin' && combat && part > 0.2) r.avertir('budget', ou, `ce soin rend ${pct(part)} des Victuailles d'un artisan de niveau ${o.niveau}, en plein combat`, `Un pain en rend 11 %, trois par combat : mets environ ${Math.round(victuaillesReference(o.niveau) * 0.11)}.`);
      if (f.type === 'teleport' && combat) r.faute('format', ou, 'on ne quitte pas un combat par un objet', 'Mets usage « hors-combat ».');
    }
    if (o.niveau < 30 && o.type === 'epice') r.avertir('niveau', champ(l, 'niveau'), 'l\'Assaisonnement commence au niveau 30', 'Mets 30 ou plus.');
  }
  panoplies(x);
  recettes(x);
  for (const e of c.recoltes.values()) if (e.sain) {
    ref(x, c.objets, e.def.objet, champ(e.lieu, 'objet'), 'l\'objet récolté');
    if (e.zone !== 'communs') verifierNiveau(x, e.zone, e.def.niveau, champ(e.lieu, 'niveau'), 'récolte');
    if (!METIERS_RECOLTE.includes(e.def.metier)) r.faute('reference', champ(e.lieu, 'metier'), `« ${e.def.metier} » n'est pas un métier de récolte`, `Un de : ${METIERS_RECOLTE.join(', ')}.`);
  }
}

function typeEtDetails(x: Contexte, e: Entree<ObjetDef>): void {
  const o = e.def;
  for (const k of ['equipement', 'consommable', 'epice'] as const) {
    if (o.type === k && !o[k]) x.r.faute('champ-manquant', champ(e.lieu, k), `un objet de type « ${k} » décrit son champ « ${k} »`, `Ajoute « ${k} », ou change le type.`);
    if (o.type !== k && o[k]) x.r.faute('format', champ(e.lieu, k), `le champ « ${k} » ne va pas avec le type « ${o.type} »`, `Mets type « ${k} », ou retire le champ.`);
  }
  if (o.sousType && o.type !== 'ressource') x.r.avertir('format', champ(e.lieu, 'sousType'), 'le sous-type ne sert qu\'aux ressources', 'Retire-le.');
}

function iconeEtAspect(x: Contexte, e: Entree<ObjetDef>): void {
  const o = e.def, eq = o.equipement, formes = eq ? FORMES_EQUIPEMENT[eq.emplacement] : ICONES;
  const forme = (f: string, chemin: 'icone' | 'equipement.apparence') => {
    if (formes.includes(f)) return;
    const ailleurs = !eq && Object.values(FORMES_EQUIPEMENT).some(l => l.includes(f));
    x.r.faute(chemin === 'icone' ? 'icone' : 'apparence', champ(e.lieu, `${chemin}.forme`), ailleurs ? `« ${f} » est une forme d'équipement` : `forme inconnue « ${f} »`,
      (eq ? `Pour « ${eq.emplacement} » : ${formes.join(', ')}.` : 'Prends une forme du catalogue de docs/CASTING.md.') + suggestion(f, formes));
  };
  forme(o.icone.forme, 'icone');
  if (!eq) { if (o.icone.motif || o.icone.ornement) x.r.avertir('icone', champ(e.lieu, 'icone'), 'motif et ornement ne servent qu\'aux vêtements', 'Retire-les.'); return; }
  if (eq.apparence) forme(eq.apparence.forme, 'equipement.apparence');
  else if (VISIBLES.includes(eq.emplacement)) x.r.avertir('apparence', champ(e.lieu, 'equipement'), 'cette pièce ne se verra pas sur l\'artisan', 'Ajoute « apparence » : la même forme et les mêmes couleurs que l\'icône.');
}

function equipement(x: Contexte, e: Entree<ObjetDef>): void {
  const { r } = x, o = e.def, eq = o.equipement!, l = champ(e.lieu, 'equipement'), stats = eq.stats;
  if (eq.qualite !== 'feve') {
    const base = (id: string): SortDef | undefined => x.c.grimoire.get(id.split('.')[0]!)?.paires.find(y => y.base?.id === id)?.base, autre = poidsDesSorts(eq.sorts, o.niveau, base), vise = budgetVise(o.niveau, eq.qualite, eq.emplacement), poids = poidsNominal(stats) + autre, { ecart, gravite } = ecartDeBudget(poids, vise);
    if (gravite !== 'ok') {
      const parts = Object.fromEntries(Object.entries(stats).filter(([k]) => !FIXES.includes(k as CaracObjet)).map(([k, p]) => [k, Math.max(0, poidsDe({ [k]: (p[0] + p[1]) / 2 }))]));
      const fixes = Object.fromEntries(Object.entries(stats).filter(([k]) => FIXES.includes(k as CaracObjet)).map(([k, p]) => [k, p[0]]));
      const mieux = Object.keys(parts).length ? composer(o.niveau, eq.qualite, eq.emplacement, parts, fixes, autre) : null;
      r[gravite === 'faute' ? 'faute' : 'avertir']('budget', champ(l, 'stats'), `pèse ${Math.round(poids)} pour un budget de ${Math.round(vise)} (${ecart > 0 ? 'trop fort' : 'trop faible'} de ${pct(ecart)})`,
        mieux ? `Avec la même répartition, ce serait : ${JSON.stringify(mieux)}.` : 'Revois ses caractéristiques.');
    }
  }
  if (!Object.keys(stats).length && !eq.outil) r.faute('budget', champ(l, 'stats'), 'un équipement sans aucune caractéristique', 'Donne-lui au moins une caractéristique.');
  for (const [k, p] of Object.entries(stats) as [CaracObjet, [number, number]][]) {
    const ou = champ(l, `stats.${k}`);
    if (FIXES.includes(k)) {
      if (p[0] !== p[1] || p[0] !== 1) { if (eq.qualite !== 'feve') r.faute('budget', ou, `+${p[1]} ${k} sur un objet`, 'Au plus [1, 1] par objet.'); }
      if (o.niveau < NIVEAU_RARES) r.faute('budget', ou, `« ${k} » avant le niveau ${NIVEAU_RARES}`, 'Remplace-le par des Victuailles ou une affinité.');
      if (!EMPLACEMENTS_RARES[k]?.includes(eq.emplacement)) r.avertir('budget', ou, `« ${k} » n'est pas à sa place sur « ${eq.emplacement} »`, `Plutôt sur : ${EMPLACEMENTS_RARES[k]?.join(', ')}.`);
    } else if (p[1] > 5 && p[0] > 0) {
      const large = p[1] / p[0], normal = JET.max / JET.min;
      if (large > normal * 1.2 || large < 1.15) r.avertir('budget', ou, `fourchette ${large < 1.15 ? 'trop étroite' : 'trop large'} : [${p[0]}, ${p[1]}]`, `Va de ${JET.min * 100} % à ${JET.max * 100} % de la valeur nominale : par exemple [${Math.round((p[0] + p[1]) / 1.9 * JET.min)}, ${Math.round((p[0] + p[1]) / 1.9 * JET.max)}].`);
    }
  }
  for (const k of ['outil', 'mascotte', 'monture'] as const) if ((eq.emplacement === k) !== !!eq[k]) {
    r.faute('format', champ(l, k), eq[k] ? `« ${k} » sur un objet qui se porte ailleurs` : `il manque la description « ${k} »`, eq[k] ? `Retire-la, ou mets emplacement « ${k} ».` : `Ajoute le champ « ${k} ».`);
  }
  if (eq.sorts || eq.qualite === 'metier') piecesDeMetier(x, e, champ(l, eq.sorts ? 'sorts' : 'qualite'));
  if (eq.emplacement === 'monture' && o.niveau < 60 && (eq.monture?.vitesse ?? 9) > 1.5) r.avertir('niveau', champ(e.lieu, 'niveau'), 'une monture avant le niveau 60', 'Les montures commencent au niveau 60 : ralentis-la (1,5 au plus), ou fais-en une mascotte.');
  if (eq.outil) {
    const f = FAMILLES_OUTILS[eq.outil.famille];
    if (!f) r.faute('reference', champ(l, 'outil.famille'), `famille d'outil inconnue « ${eq.outil.famille} »`, `Une de : ${Object.keys(FAMILLES_OUTILS).join(', ')}.${suggestion(eq.outil.famille, Object.keys(FAMILLES_OUTILS))}`);
    else if (o.icone.forme !== f && FORMES_EQUIPEMENT.outil.includes(o.icone.forme)) r.avertir('icone', champ(e.lieu, 'icone.forme'), `l'icône montre « ${o.icone.forme} » pour un outil « ${eq.outil.famille} »`, `Mets « ${f} ».`);
    coupDOutil(x, e, champ(l, 'outil.attaque'));
  }
  if (eq.panoplie) {
    const p = ref(x, x.c.panoplies, eq.panoplie, champ(l, 'panoplie'), 'la panoplie');
    if (p?.sain && !p.def.pieces.includes(o.id)) r.faute('panoplie', champ(l, 'panoplie'), `la panoplie « ${p.id} » ne compte pas cette pièce`, `Ajoute « ${o.id} » à ses pièces, ou retire le champ.`);
  }
}

/** Une pièce de métier : réservée à une classe, elle change un sort que l'artisan connaît déjà quand il peut la porter. */
function piecesDeMetier(x: Contexte, e: Entree<ObjetDef>, l: Lieu): void {
  const { r, c } = x, o = e.def, eq = o.equipement!, classes = eq.condition?.classe ?? eq.outil?.classes ?? [], g = classes.length === 1 ? c.grimoire.get(classes[0]!) : undefined;
  if (classes.length !== 1) { r.faute('budget', l, `« ${o.nom} » ${eq.sorts ? 'change un sort' : 'est une pièce de métier'} sans être réservé à une classe`, 'Ajoute "condition": { "classe": ["…"] } : une seule classe.'); return; }
  for (const [i, b] of (eq.sorts ?? []).entries()) {
    const ou = champ(l, `[${i}].sort`), p = g?.paires.find(y => y.base?.id === b.sort);
    if (!p?.base) { const bases = (g?.paires ?? []).flatMap(y => y.base?.id ?? []); r.faute('reference', ou, `« ${b.sort} » n'est pas un sort de base de cette classe`, `Un de : ${bases.join(', ')}.${suggestion(b.sort, bases)}`); continue; }
    if (p.base.niveau > o.niveau) r.faute('niveau', ou, `« ${p.base.nom} » s'apprend au niveau ${p.base.niveau}, après cette pièce (niveau ${o.niveau})`, 'Prends un sort que l\'artisan connaît déjà.');
    // Au moins une des deux versions du sort doit y gagner, et chaque changement doit servir à l'une ou à l'autre
    const versions = [p.base, ...(p.declinaison ? [p.declinaison] : [])], vain = (Object.keys(b) as (keyof typeof b)[]).filter(k => k !== 'sort' && !versions.some(s => sertA(k, s)));
    if (vain.length) r.faute('budget', champ(l, `[${i}].${vain[0]!}`), `« ${vain[0]!} » ne change rien à « ${p.base.nom} », ni à sa déclinaison`, 'Change ce qui est donné : le Rayon ne sert pas à un sort lancé sur soi, la relance à un sort qui n\'en a pas.');
    else if (versions.some(s => !(Object.keys(b) as (keyof typeof b)[]).some(k => k !== 'sort' && sertA(k, s)))) r.avertir('budget', champ(l, `[${i}]`), `cette pièce ne change rien à une des deux versions de « ${p.base.nom} »`, 'Donne plutôt quelque chose qui sert aux deux.');
  }
}
/** Ce changement a-t-il un effet sur ce sort ? */
export function sertA(k: keyof BonusSort, s: SortDef): boolean {
  if (k === 'cm') return s.cm > 1;
  if (k === 'rayon') return s.cible !== 'soi' && s.rayon.max > 0;
  if (k === 'relance') return s.relance > 1;
  if (k === 'parTour') return s.parTour > 0;
  if (k === 'sansVue') return s.vue && s.rayon.max > 0;
  let chiffre = false;
  parcourir(s.effets, b => { if (b.type === 'degats' || b.type === 'soin' || b.type === 'bouclier') chiffre = true; });
  return chiffre;
}

function coupDOutil(x: Contexte, e: Entree<ObjetDef>, l: Lieu): void {
  const s = e.def.equipement!.outil!.attaque, pb = verifierSort(s, 'outil');
  for (const p of pb) x.r.signaler(p.gravite, 'sort', champ(l, p.ou), p.message, p.correction);
  if (pb.some(p => p.gravite === 'faute')) return;
  if (s.id.split('.')[0] !== e.def.id) x.r.faute('sort', champ(l, 'id'), `« ${s.id} » ne porte pas le nom de son outil`, `Écris « ${e.def.id}.${s.id.split('.').slice(1).join('.')} ».`);
  let puissance = 0;
  parcourir(s.effets, b => { if (b.type === 'degats') puissance += b.puissance ?? 0; });
  if (!puissance) { x.r.avertir('sort', l, 'ce Coup d\'outil ne fait aucun dégât', `Donne-lui une puissance : 0,6 par CM, soit ${(PUISSANCE_PAR_CM * s.cm).toFixed(1)}.`); return; }
  // Les outils de départ (niveaux 1 à 5) gardent les dégâts du prototype, plus généreux.
  const parCM = puissance / s.cm / PUISSANCE_PAR_CM, haut = e.def.niveau <= 5 ? 1.5 : 1.3;
  if (parCM > haut || parCM < 0.55) x.r[parCM > 1.7 || parCM < 0.35 ? 'faute' : 'avertir']('budget', l, `puissance ${puissance} pour ${s.cm} CM (${parCM > 1 ? 'trop fort' : 'trop faible'})`, `Vise 0,6 par CM, soit ${(PUISSANCE_PAR_CM * s.cm).toFixed(1)} ; un peu moins s'il frappe de loin, en zone, ou s'il repousse.`);
}

function prixDe(x: Contexte, e: Entree<ObjetDef>): void {
  const o = e.def, l = champ(e.lieu, 'prix');
  // Une pièce de métier se gagne auprès de son maître : elle n'a pas de prix, elle ne se vend pas.
  if (!o.prix && (o.equipement?.condition?.classe?.length || o.equipement?.outil?.classes?.length)) return;
  if (o.type === 'quete') { if (o.prix) x.r.avertir('prix', l, 'un objet de quête a un prix', 'Mets 0 : il ne se vend pas.'); return; }
  // Ce qui sert de monnaie à un marchand ne s'échange pas contre du Blé.
  if (!o.prix && [...x.c.boutiques.values()].some(b => b.sain && b.def.monnaie === o.id)) return;
  const eq = o.equipement, facteur = eq ? PRIX.equipement[eq.qualite] : o.type === 'cle' ? PRIX.cle : o.type === 'epice' ? PRIX.epice : 1;
  if (!facteur) return;
  const juste = prix(o.niveau, facteur), [bas, haut] = o.type === 'ressource' ? [0.25, 8] : eq ? [0.5, 2] : [0.3, 4], rapport = o.prix / juste;
  // Aux tout premiers niveaux, un Blé d'écart change tout : on laisse faire.
  if (Math.abs(o.prix - juste) <= 6 || (rapport >= bas && rapport <= haut)) return;
  const conseil = `Environ ${juste} (docs/CONTENU.md, « Les prix »).`;
  if (rapport < bas / 2.5 || rapport > haut * 2.5) x.r.faute('prix', l, `${o.prix} Blé : ${rapport > 1 ? 'bien trop cher' : 'presque donné'} au niveau ${o.niveau}`, conseil);
  else x.r.avertir('prix', l, `${o.prix} Blé : ${rapport > 1 ? 'cher' : 'peu cher'} au niveau ${o.niveau}`, conseil);
}

function panoplies(x: Contexte): void {
  const { c, r } = x;
  for (const e of c.panoplies.values()) if (e.sain) {
    const p = e.def, l = e.lieu, pieces: ObjetDef[] = [], places = new Map<string, string>();
    p.pieces.forEach((id, i) => {
      const o = ref(x, c.objets, id, champ(l, `pieces[${i}]`), 'la pièce');
      if (!o?.sain) return;
      const eq = o.def.equipement;
      if (!eq) { r.faute('panoplie', champ(l, `pieces[${i}]`), `« ${id} » ne se porte pas`, 'Une panoplie ne compte que des équipements.'); return; }
      if (eq.panoplie !== p.id) r.faute('panoplie', champ(l, `pieces[${i}]`), `« ${id} » ne dit pas qu'il est de cette panoplie`, `Ajoute "panoplie": "${p.id}" dans son équipement.`);
      const deja = places.get(eq.emplacement);
      if (deja && eq.emplacement !== 'feve') r.faute('panoplie', champ(l, `pieces[${i}]`), `« ${id} » et « ${deja} » se portent au même endroit (${eq.emplacement})`, 'Une seule pièce par emplacement.');
      places.set(eq.emplacement, id);
      pieces.push(o.def);
    });
    if (pieces.length !== p.pieces.length) continue;
    const N = pieces.length, niveauMax = Math.max(...pieces.map(o => o.niveau));
    if (p.niveau !== niveauMax) r.avertir('panoplie', champ(l, 'niveau'), `niveau ${p.niveau}, mais sa pièce la plus haute est de niveau ${niveauMax}`, `Mets ${niveauMax}.`);
    const lignes = Object.keys(p.bonus).map(Number).sort((a, b) => a - b);
    for (const n of lignes) if (n < 2 || n > N) r.faute('panoplie', champ(l, `bonus.${n}`), `bonus à ${n} pièces pour une panoplie de ${N}`, `Les bonus vont de 2 à ${N}.`);
    for (let n = 2; n <= N; n++) if (!p.bonus[n]) r.avertir('panoplie', champ(l, 'bonus'), `rien à ${n} pièces`, 'Écris une ligne par pièce, à partir de deux : ce sont des bonus cumulés.');
    for (let i = 1; i < lignes.length; i++) if (poidsDe(p.bonus[lignes[i]!]!) <= poidsDe(p.bonus[lignes[i - 1]!]!)) {
      r.faute('panoplie', champ(l, `bonus.${lignes[i]}`), `${lignes[i]} pièces donnent moins que ${lignes[i - 1]}`, 'Chaque ligne donne le total : elle reprend la précédente et l\'augmente.');
    }
    if (p.metier && (N !== TENUE.xp.length - 1 || [...c.panoplies.values()].some(q => q !== e && q.sain && q.def.metier === p.metier))) r.faute('panoplie', champ(l, 'metier'), `une tenue de ${p.metier} compte ${TENUE.xp.length - 1} pièces, et il n'y en a qu'une par métier`, 'Voir TENUE dans src/systeme/constantes.ts.');
    const complet = p.bonus[N];
    if (!complet) continue;
    for (const k of FIXES) if (complet[k] && (complet[k]! > 1 || niveauMax < NIVEAU_RARES)) r.faute('panoplie', champ(l, `bonus.${N}.${k}`), `+${complet[k]} ${k} en bonus de panoplie`, `Au plus 1, et pas avant le niveau ${NIVEAU_RARES}.`);
    const rare = FIXES.find(k => complet[k]), poids = poidsDe(complet), vise = bonusVise(pieces, rare), part = poids / vise;
    if (Math.abs(poids - vise) > 3 && (part < 0.7 || part > 1.3)) {
      r[part < 0.4 || part > 1.8 ? 'faute' : 'avertir']('panoplie', champ(l, `bonus.${N}`), `le bonus complet vaut ${pct(poids / budgetPieces(pieces))} du budget des pièces`,
        `Vise un poids de ${Math.round(vise)} (il est de ${Math.round(poids)})${rare ? '' : ', soit 25 % du budget'}.`);
    }
  }
}

function recettes(x: Contexte): void {
  const { c, r } = x, vues = new Map<string, string>();
  for (const e of c.recettes.values()) if (e.sain) {
    const q = e.def, l = e.lieu, o = ref(x, c.objets, q.objet, champ(l, 'objet'), 'l\'objet fabriqué');
    if (e.zone !== 'communs') verifierNiveau(x, e.zone, q.niveau, champ(l, 'niveau'), 'recette');
    if (o?.sain) {
      const genre = o.def.equipement?.emplacement ?? o.def.type, fait = FABRIQUE[q.metier] ?? [];
      if (!fait.includes(genre)) r.faute('recette', champ(l, 'metier'), `un ${q.metier} ne fabrique pas de « ${genre} »`, `Métier qui convient : ${Object.entries(FABRIQUE).filter(([, g]) => g.includes(genre)).map(([m]) => m).join(', ') || 'aucun'}.`);
      if (Math.abs(q.niveau - o.def.niveau) > 5) r.avertir('niveau', champ(l, 'niveau'), `recette de niveau ${q.niveau} pour un objet de niveau ${o.def.niveau}`, 'Rapproche les deux : on fabrique ce qu\'on porte.');
      const double = vues.get(q.objet);
      if (double) r.avertir('recette', champ(l, 'objet'), `« ${q.objet} » a déjà la recette « ${double} »`, 'Une recette par objet suffit.');
      vues.set(q.objet, q.id);
    }
    const noms = new Set<string>();
    let cout = 0, ressources = 0;
    q.ingredients.forEach((g, i) => {
      const ou = champ(l, `ingredients[${i}]`), k = ref(x, c.objets, g.objet, ou, 'l\'ingrédient');
      if (g.objet === q.objet) r.faute('recette', ou, 'l\'objet sert à se fabriquer lui-même', 'Change d\'ingrédient.');
      if (noms.has(g.objet)) r.faute('recette', ou, `« ${g.objet} » est cité deux fois`, 'Regroupe les quantités.');
      noms.add(g.objet);
      if (k?.sain) { cout += k.def.prix * g.n; ressources++; if (k.def.type === 'quete') r.faute('recette', ou, 'un objet de quête ne se cuisine pas', 'Prends une ressource.'); }
    });
    // Un équipement fabriqué doit coûter du travail, sans coûter plus cher que son prix de marchand.
    if (o?.sain && o.def.equipement && ressources === q.ingredients.length && o.def.prix && o.def.niveau > 5) {
      const rapport = cout / (o.def.prix * q.quantite);
      if (rapport > 1.3 || rapport < 0.15) r.avertir('recette', champ(l, 'ingredients'), `les ingrédients valent ${Math.round(cout)} Blé pour un objet à ${o.def.prix}`, rapport > 1 ? 'Allège les quantités : fabriquer doit valoir le coup.' : 'Ajoute un ingrédient, ou des quantités : c\'est presque donné.');
    }
    const attendu = (10 + q.niveau) * (0.6 + 0.2 * q.ingredients.length);
    if (q.xp > attendu * 3 || q.xp < attendu / 3) r.avertir('recette', champ(l, 'xp'), `${q.xp} XP de métier`, `Environ ${Math.round(attendu)} : (10 + niveau) × (0,6 + 0,2 par ingrédient).`);
  }
}
