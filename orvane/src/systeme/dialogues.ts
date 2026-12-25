// Les dialogues : celui du PNJ ou de l'étape en cours, plus les quêtes à rendre et à prendre. Et ce que font les réponses.
import { contenuCourant } from '../donnees';
import { nombre } from '../noyau/textes';
import type { ActionDialogue, Condition, DialogueDef, NoeudDialogue, PnjDef, QueteDef } from '../types/contenu';
import type { Artisan, Compte, InstanceObjet } from '../types/etat';
import { caracteristiques } from './caracteristiques';
import { brigade } from './compte';
import { evaluer } from './conditions';
import { cleDuCadeau, pourLaQueteSeule, remetQuelqueChose, type Don } from './dons';
import { recevoir, signalerPour } from './evenements';
import { attendDeLAide, nouvellesDuNid } from './implantation';
import { bleRecu, gagnerXp, xpRecue } from './niveaux';
import { compter, consommer, creerObjets, objet } from './objets';
import { entier, enumerer, quantite } from './outils';
import {
  aRendre, accepterQuete, allerAEtape, bientotFinie, defQuete, empechementQuete, enCours, enfilerLesCadeaux, parImportance, pnjDeFin, quetesARendre, quetesProposees, remettre, repereEtape, terminerQuete,
  validerEtape, type Gains
} from './quetes';
import { changement, grouper } from './signaux';

type Reponse = NoeudDialogue['reponses'][number];
/** « terminer-quete » porte en plus la récompense choisie, quand il y a le choix, et l'équipier pour qui on la choisit. */
type Terminer = Extract<ActionDialogue, { type: 'terminer-quete' }> & { choix?: string; pour?: string };
const FIN: ActionDialogue = { type: 'fin' };
/**
 * Action que les systèmes ajoutent d'eux-mêmes aux réponses qui concluent la conversation d'une étape (ou qui donnent quelque chose) :
 * l'étape ne compte, et les objets ne changent de main, qu'à ce moment-là. Partir au milieu ne coûte rien.
 */
type Valider = { type: 'valider-etape'; quete: string; etape: string; pnj: string };
const estValider = (a: ActionDialogue | Valider): a is Valider => a.type === 'valider-etape';
/** Ce qui ne se reçoit qu'une fois : si la conversation y mène, seule cette réponse-là conclut l'étape. Dire au revoir avant, c'est revenir plus tard. */
const CADEAUX = new Set<ActionDialogue['type']>(['accepter-quete', 'terminer-quete', 'etape', 'donner', 'ble', 'xp']);
const offre = (r: Reponse): boolean => !!r.actions?.some(a => CADEAUX.has(a.type));

const equipiers = (compte: Compte, artisan: Artisan): Artisan[] => brigade(compte).filter(a => a !== artisan);
const lot = (l: { objet: string; n: number }): string => (l.n > 1 ? `${nombre(l.n)} × ` : '') + objet(l.objet).nom;

/** Ce qu'une quête rapporte, en une ligne : « 120 XP, 40 Blé et Toque de mitron ». */
export function texteRecompenses(compte: Compte, q: QueteDef): string {
  const r = q.recompenses, l = [
    ...(r.xp ? [`${nombre(xpRecue(compte, r.xp))} XP`] : []), ...(r.ble ? [`${nombre(bleRecu(compte, r.ble))} Blé`] : []), ...(r.objets ?? []).map(lot),
    ...(r.feve ? [objet(r.feve).nom] : []), ...(r.titre ? [`le titre « ${r.titre} »`] : []), ...((r.choix?.length ?? 0) > 1 ? ['un objet au choix'] : (r.choix ?? []).map(lot))
  ];
  return enumerer(l);
}

// ---------------------------------------------------------------------------------------------------------------------
// Composer
// ---------------------------------------------------------------------------------------------------------------------

const ordinaire = (pnj: PnjDef): DialogueDef => ({
  id: `ordinaire.${pnj.id}`, entrees: [{ noeud: 'accueil' }],
  noeuds: [{ id: 'accueil', texte: 'Belle journée pour un marché, non ?', reponses: [{ texte: 'Bonne journée !', actions: [FIN] }] }]
});
const entreeDe = (d: DialogueDef, compte: Compte, artisan: Artisan): string =>
  (d.entrees.find(e => evaluer(e.condition, compte, artisan)) ?? d.entrees[0])?.noeud ?? d.noeuds[0]?.id ?? '';

/** Dialogue écrit pour l'étape en cours, si elle passe par ce PNJ. */
function dialogueDEtape(artisan: Artisan, id: string, pnj: string): DialogueDef | null {
  const x = enCours(artisan, id);
  if (!x?.etape.dialogue || !x.etape.objectifs.some(o => ((o.type === 'parler' || o.type === 'duel') && o.pnj === pnj) || (o.type === 'rapporter' && (o.a ?? x.q.donneur) === pnj))) return null;
  return contenuCourant().dialogues.get(x.etape.dialogue) ?? null;
}
/** Depuis ces nœuds, avec ce que l'artisan a en ce moment, peut-on arriver à une réponse comme celle-là ? */
function mene(noeuds: readonly NoeudDialogue[], depuis: readonly string[], vrai: (c: Condition | undefined) => boolean, bonne: (r: Reponse) => boolean): boolean {
  const vus = new Set(depuis);
  for (const id of vus) for (const r of noeuds.find(n => n.id === id)?.reponses ?? []) {
    if (!vrai(r.condition)) continue;
    if (bonne(r)) return true;
    if (r.vers) vus.add(r.vers);
  }
  return false;
}
/** Copie d'un dialogue dont les nœuds portent un préfixe, pour vivre à côté d'un autre. */
const prefixer = (d: DialogueDef, p: string, valider?: Valider, cadeau = false): NoeudDialogue[] =>
  d.noeuds.map(n => ({
    ...n, id: p + n.id, reponses: (n.reponses.length || !valider ? n.reponses : [{ texte: 'À bientôt !', actions: [FIN] }]).map((r): Reponse => ({
      ...r, ...(r.vers ? { vers: p + r.vers } : {}),
      ...(valider && (offre(r) || (!cadeau && !r.vers)) ? { actions: [valider as unknown as ActionDialogue, ...(r.actions ?? [])] } : {})
    }))
  }));
const contient = (noeuds: readonly NoeudDialogue[], type: 'accepter-quete' | 'terminer-quete', quete: string): boolean =>
  noeuds.some(n => n.reponses.some(r => r.actions?.some(a => a.type === type && a.quete === quete)));
const auChoix = (id: string) => { const l = defQuete(id)?.recompenses.choix ?? []; return l.length > 1 ? l : null; };

/** Une réponse qui rend une quête à récompense au choix passe d'abord par la question ; puis elle se repose pour chaque équipier qui rend la même quête. */
function demanderLeChoix(noeuds: NoeudDialogue[], avec: (quete: string) => readonly Artisan[]): NoeudDialogue[] {
  const questions: NoeudDialogue[] = [];
  const revus = noeuds.map(n => ({
    ...n, reponses: n.reponses.map((r): Reponse => {
      const rend = r.actions?.find((a): a is Terminer => a.type === 'terminer-quete'), options = rend ? auChoix(rend.quete) : null;
      if (!rend || !options) return r;
      const id = `choix:${questions.length}`, autres = r.actions!.filter(a => a !== rend), mates = avec(rend.quete), fins = autres.filter(a => a.type === 'fin'), reste = autres.filter(a => a.type !== 'fin');
      // Ce qui ferme la conversation attend la dernière question
      [null, ...mates].forEach((x, i) => {
        const suite = mates[i], vers = suite ? `${id}:${suite.id}` : r.vers;
        questions.push({
          id: x ? `${id}:${x.id}` : id, texte: x ? `Et pour ${x.nom} ?` : 'Que choisis-tu ?',
          reponses: options.map(o => ({ texte: lot(o), ...(vers ? { vers } : {}), actions: [{ ...rend, choix: o.objet, ...(x ? { pour: x.id } : {}) } as Terminer, ...(x ? [] : reste), ...(suite ? [] : fins)] }))
        });
      });
      return { texte: r.texte, ...(r.condition ? { condition: r.condition } : {}), vers: id };
    })
  }));
  return [...revus, ...questions];
}

/**
 * On parle à un PNJ : on reçoit le dialogue à afficher. Une étape qui a sa propre conversation n'avance qu'au bout de celle-ci (« valider-etape ») ;
 * une étape sans conversation écrite avance tout de suite, et le PNJ prend ce qu'on lui rapporte, si tout y est.
 * L'entrée est déjà choisie, telle qu'elle était avant la rencontre ; les conditions des réponses se jugent au moment de les montrer
 * (noeudDialogue le fait).
 */
export function dialogue(compte: Compte, artisan: Artisan, pnj: PnjDef): DialogueDef {
  return grouper('dialogue', () => {
    const etapes = Object.keys(artisan.quetes).flatMap(id => { const d = dialogueDEtape(artisan, id, pnj.id); return d ? [{ q: defQuete(id)!, d }] : []; })
      .sort((a, b) => parImportance(a.q, b.q));
    const base = etapes[0]?.d ?? contenuCourant().dialogues.get(pnj.dialogue) ?? ordinaire(pnj), entree = entreeDe(base, compte, artisan);
    const autres = etapes.slice(1).map(x => ({ q: x.q, prefixe: `etape:${x.q.id}:`, d: x.d, entree: entreeDe(x.d, compte, artisan) }));

    const tous = [artisan, ...equipiers(compte, artisan)];
    const bouts = new Map(etapes.map((x): [string, Valider] => [x.q.id, { type: 'valider-etape', quete: x.q.id, etape: artisan.quetes[x.q.id]!.etape, pnj: pnj.id }]));
    const differees = [...bouts.values()].map(v => repereEtape(v.quete, v.etape));
    // Un équipier à une autre étape, là où l'on remet un objet ou qui finit la quête : elle l'attend, il la vivra en menant. Sinon on lui prendrait ses affaires sans rien lui rendre.
    for (const x of equipiers(compte, artisan)) for (const [id, e] of Object.entries(x.quetes)) {
      const d = dialogueDEtape(x, id, pnj.id), r = repereEtape(id, e.etape);
      if (d && (remetQuelqueChose(d) || contient(d.noeuds, 'terminer-quete', id)) && !differees.includes(r)) differees.push(r);
    }
    signalerPour(compte, tous, { type: 'pnj-parle', pnj: pnj.id, ...(differees.length ? { differees } : {}) });
    for (const a of tous) remettre(compte, a, pnj.id, differees);

    const vrai = (c: Condition | undefined) => !c || evaluer(c, compte, artisan);
    const noeuds = [
      ...prefixer(base, '', etapes[0] && bouts.get(etapes[0].q.id), !!etapes[0] && mene(base.noeuds, [entree], vrai, offre)),
      ...autres.flatMap(x => prefixer(x.d, x.prefixe, bouts.get(x.q.id), mene(x.d.noeuds, [x.entree], vrai, offre)))
    ];
    // Une étape racontée ailleurs dans la conversation se cache une fois qu'elle a compté
    const ajouts: Reponse[] = autres.map(x => ({ texte: x.q.nom, vers: x.prefixe + x.entree, condition: { type: 'quete', quete: x.q.id, etat: 'encours', etape: bouts.get(x.q.id)!.etape } }));
    const pretes = quetesARendre(artisan, pnj.id), departs = [entree, ...autres.map(x => x.prefixe + x.entree)];
    const aFinir = [...pretes, ...etapes.map(x => x.q).filter(q => bientotFinie(artisan, q.id, pnj.id) && pnjDeFin(q).includes(pnj.id))];
    for (const q of new Set(aFinir)) {
      // Tout est fait, mais la conversation ne le voit plus (ses objets sont déjà partis) : on peut toujours conclure
      if (pretes.includes(q) ? mene(noeuds, departs, vrai, r => !!r.actions?.some(a => a.type === 'terminer-quete' && a.quete === q.id)) : contient(noeuds, 'terminer-quete', q.id)) continue;
      const gains = texteRecompenses(compte, q);
      noeuds.push({
        id: `rendre:${q.id}`, texte: gains ? `C'est fait ? Bravo, et merci ! Voilà pour toi : ${gains}.` : 'C\'est fait ? Bravo, et merci !',
        reponses: [{ texte: 'Avec plaisir !', actions: [...(bouts.has(q.id) ? [bouts.get(q.id) as unknown as ActionDialogue] : []), { type: 'terminer-quete', quete: q.id }, FIN] }, { texte: 'Je reviens tout de suite.', actions: [FIN] }]
      });
      ajouts.push({ texte: `C'est fait : ${q.nom}`, vers: `rendre:${q.id}` });
    }
    for (const q of quetesProposees(compte, artisan, pnj.id)) {
      if (contient(noeuds, 'accepter-quete', q.id)) continue;
      // Une étape attend encore son mot de la fin : prendre une autre quête ne coupe pas la conversation
      const suite = bouts.size ? { vers: entree } : {}, fin = bouts.size ? [] : [FIN];
      noeuds.push({
        id: `proposer:${q.id}`, texte: q.resume,
        reponses: [{ texte: 'J\'accepte !', ...suite, actions: [{ type: 'accepter-quete', quete: q.id }, ...fin] }, { texte: 'Plus tard.', ...suite, actions: fin }]
      });
      ajouts.push({ texte: q.nom, vers: `proposer:${q.id}`, condition: { type: 'non', condition: { type: 'quete', quete: q.id, etat: 'encours' } } });
    }
    const depart = noeuds.find(n => n.id === entree), nid = nouvellesDuNid(compte, pnj.id, entree);
    if (depart && (ajouts.length || nid)) {
      const siennes = depart.reponses.length ? depart.reponses : [{ texte: 'À bientôt !', actions: [FIN] }], nouvelles: Reponse[] = nid ? [{ texte: 'Des nouvelles du Moineau-Prix ?', vers: nid.id }] : [];
      // Le marchand qui attend de l'aide en parle d'abord ; les autres, juste avant l'au revoir.
      depart.reponses = attendDeLAide(compte, pnj.id) ? [...ajouts, ...nouvelles, ...siennes] : [...ajouts, ...siennes.slice(0, -1), ...nouvelles, ...siennes.slice(-1)];
    }
    if (nid) noeuds.push(nid);
    return { id: base.id, entrees: [{ noeud: entree }], noeuds: demanderLeChoix(noeuds, q => equipiers(compte, artisan).filter(x => aRendre(x, q) || bientotFinie(x, q, pnj.id))) };
  });
}
/** Un nœud prêt à montrer : l'entrée par défaut, avec les seules réponses possibles en ce moment. */
export function noeudDialogue(compte: Compte, artisan: Artisan, d: DialogueDef, id: string = entreeDe(d, compte, artisan)): NoeudDialogue | null {
  const n = d.noeuds.find(x => x.id === id);
  if (!n) return null;
  const reponses = n.reponses.filter(r => evaluer(r.condition, compte, artisan));
  return { ...n, reponses: reponses.length ? reponses : [{ texte: 'À bientôt !', actions: [FIN] }] };
}

// ---------------------------------------------------------------------------------------------------------------------
// Agir
// ---------------------------------------------------------------------------------------------------------------------

/** Pourquoi ces actions ne peuvent pas se faire (toutes ou aucune), ou null : une réponse validée deux fois ne donne rien deux fois. */
function empechement(compte: Compte, artisan: Artisan, actions: readonly ActionDialogue[]): string | null {
  const objets = new Map<string, number>();
  let ble = 0, rend = false;
  for (const a of actions) {
    if (a.type === 'prendre') objets.set(a.objet, (objets.get(a.objet) ?? 0) + a.n);
    if (a.type === 'ble' && a.montant < 0) ble -= a.montant;
    if (a.type === 'terminer-quete') {
      const pour = (a as Terminer).pour, x = pour ? compte.artisans.find(k => k.id === pour) : null;
      if (pour) { if (!x || !aRendre(x, a.quete)) return 'Cette récompense est déjà donnée.'; continue; }
      rend = true;
      const bout = (actions as readonly (ActionDialogue | Valider)[]).find((x): x is Valider => estValider(x) && x.quete === a.quete);
      if (!aRendre(artisan, a.quete) && !(bout && bientotFinie(artisan, a.quete, bout.pnj))) return terminerQuete(compte, artisan, a.quete).raison!;
    }
    // Une quête qui suit celle qu'on rend dans la même réponse n'est pas encore ouverte : on verra au moment venu.
    if (a.type === 'accepter-quete' && !rend) {
      const q = defQuete(a.quete), non = q ? empechementQuete(compte, artisan, q) : 'Cette quête n\'existe plus.';
      if (non) return non;
    }
  }
  const l = [...objets].filter(([o, n]) => compter(artisan, o) < n).map(([o, n]) => lot({ objet: o, n: n - compter(artisan, o) }));
  if (artisan.ble < ble) l.push(`${nombre(ble - artisan.ble)} Blé`);
  return l.length ? `Il te manque : ${enumerer(l)}.` : null;
}
/**
 * Remet un objet. Un vrai cadeau (monture, épices…) ne vient qu'une fois par artisan et par étape : abandonner la quête et la reprendre n'en donne pas un deuxième
 * (null). Un objet qui ne sert qu'à la quête se redonne toujours.
 */
function remettreDon(compte: Compte, artisan: Artisan, a: Don, repere: string): InstanceObjet[] | null {
  const cle = repere && !pourLaQueteSeule(a.objet) ? cleDuCadeau(repere, a.objet, artisan) : '';
  if (cle && compte.compteurs[cle]) return null;
  if (cle) compte.compteurs[cle] = 1;
  return recevoir(compte, artisan, creerObjets(a.objet, a.n));
}
/** La suite de « Tu reçois… », pour ce qui trouve sa place vide. Si une autre pièce reste au sac, on nomme celles qui sont portées. */
function aussitot(recus: readonly InstanceObjet[], portes: readonly InstanceObjet[] = []): string {
  if (!portes.length) return '';
  return recus.filter(o => objet(o.ref).equipement).length === portes.length ? ' Aussitôt dit, aussitôt porté !' : ` Déjà en place : ${enumerer(portes.map(o => objet(o.ref).nom))}.`;
}
const texteGains = (g: Gains): string => enumerer([...(g.xp ? [`${nombre(g.xp)} XP`] : []), ...(g.ble ? [`${nombre(g.ble)} Blé`] : []), ...g.objets.map(o => lot({ objet: o.ref, n: o.n })), ...(g.titre ? [`le titre « ${g.titre} »`] : [])]);

/**
 * Fait ce que dit une réponse. `effets` : ce qui reste à l'écran (boutique, panneau, voyage, combat, fin ; une quête à rendre dont la
 * récompense n'est pas choisie). `refuse` : ce n'est pas possible, rien n'a été fait, la conversation reste où elle est.
 */
export function executer(compte: Compte, artisan: Artisan, actions: readonly ActionDialogue[]): { effets: ActionDialogue[]; textes: string[]; refuse: boolean } {
  const non = empechement(compte, artisan, actions);
  if (non) return { effets: [], textes: [non], refuse: true };
  return grouper('dialogue', () => {
    const effets: ActionDialogue[] = [], textes: string[] = [];
    // Les équipiers pour qui cette même réponse a compté, et la quête dont elle parle : ce qu'elle remet, ils le reçoivent aussi
    const concernes = new Set<Artisan>();
    let repere = '';
    // D'abord ce que la conversation vient de conclure : les objets rapportés changent de main, l'étape avance
    for (const v of (actions as readonly (ActionDialogue | Valider)[]).filter(estValider)) {
      const donnes = validerEtape(compte, artisan, v.quete, v.etape, v.pnj);
      for (const o of donnes ?? []) textes.push(`Tu donnes ${lot(o)}.`);
      for (const x of equipiers(compte, artisan)) if (validerEtape(compte, x, v.quete, v.etape, v.pnj)) concernes.add(x);
      repere ||= repereEtape(v.quete, v.etape);
    }
    // Les objets en dernier : il faut savoir à qui la réponse a servi
    const autres = (actions as readonly (ActionDialogue | Valider)[]).filter((x): x is ActionDialogue => !estValider(x)), estDon = (a: ActionDialogue): a is Don => a.type === 'donner';
    for (const a of [...autres.filter(x => !estDon(x)), ...autres.filter(estDon)]) {
      switch (a.type) {
        case 'accepter-quete': {
          const r = accepterQuete(compte, artisan, a.quete);
          textes.push(r.ok ? `Nouvelle quête : « ${defQuete(a.quete)!.nom} »` : r.raison!);
          // La brigade avance ensemble : les équipiers qui le peuvent prennent la quête aussi.
          for (const x of equipiers(compte, artisan)) if (accepterQuete(compte, x, a.quete).ok) concernes.add(x);
          repere ||= repereEtape(a.quete, '');
          break;
        }
        case 'terminer-quete': {
          const pour = (a as Terminer).pour, lui = pour ? compte.artisans.find(x => x.id === pour) : undefined;
          if (lui) {
            const g = terminerQuete(compte, lui, a.quete, (a as Terminer).choix).gains;
            if (g) textes.push(`${lui.nom} reçoit ${texteGains(g)}.${aussitot(g.objets, g.portes)}`);
            break;
          }
          const r = terminerQuete(compte, artisan, a.quete, (a as Terminer).choix);
          if (!r.ok) { effets.push(a); break; }
          textes.push(`Quête terminée : « ${defQuete(a.quete)!.nom} »`);
          const g = texteGains(r.gains!);
          if (g) textes.push(`Tu reçois ${g}.${aussitot(r.gains!.objets, r.gains!.portes)}`);
          // S'il y a le choix, la conversation le demande ensuite pour chaque équipier (demanderLeChoix).
          if (!auChoix(a.quete)) for (const x of equipiers(compte, artisan)) if (terminerQuete(compte, x, a.quete).ok) concernes.add(x);
          repere ||= repereEtape(a.quete, '');
          break;
        }
        case 'etape': allerAEtape(compte, artisan, a.quete, a.etape); break;
        case 'donner': {
          const recus = remettreDon(compte, artisan, a, repere);
          if (recus?.length) textes.push(`Tu reçois ${lot(a)}.${aussitot(recus, enfilerLesCadeaux(artisan, recus))}`); else if (!recus) textes.push(`Tu as déjà reçu ${lot(a)}.`);
          for (const x of concernes) enfilerLesCadeaux(x, remettreDon(compte, x, a, repere) ?? []);
          break;
        }
        case 'prendre':
          if (quantite(a.n) && consommer(artisan, a.objet, a.n)) { textes.push(`Tu donnes ${lot(a)}.`); changement('dialogue', artisan); }
          if (pourLaQueteSeule(a.objet)) for (const x of concernes) if (consommer(x, a.objet, Math.min(a.n, compter(x, a.objet)))) changement('dialogue', x);
          break;
        case 'ble': {
          const n = a.montant < 0 ? -entier(-a.montant, 0) : entier(a.montant, 0);
          if (!n) break;
          artisan.ble += n;
          changement('ble', artisan);
          textes.push(n > 0 ? `Tu reçois ${nombre(n)} Blé.` : `Tu donnes ${nombre(-n)} Blé.`);
          break;
        }
        case 'xp': {
          const xp = xpRecue(compte, a.montant);
          if (xp) { for (const x of [artisan, ...concernes]) gagnerXp(compte, x, xp); textes.push(`Tu gagnes ${nombre(xp)} XP.`); }
          break;
        }
        case 'soigner':
          for (const x of [artisan, ...equipiers(compte, artisan)]) { x.victuailles = caracteristiques(x).victuaillesMax; changement('soin', x); }
          textes.push('Te voilà en pleine forme !');
          break;
        default: effets.push(a);
      }
    }
    return { effets, textes, refuse: false };
  });
}
