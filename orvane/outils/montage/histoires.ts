// PNJ, dialogues et quêtes : l'auteur écrit des répliques, le monteur construit les nœuds, les réponses, les conditions et les actions.
import { creerAlea } from '../../src/noyau/alea';
import type { ClasseId } from '../../src/types/commun';
import type { ActionDialogue, ApparenceObjet, Condition, DialogueDef, NoeudDialogue, ObjectifDef, PnjDef, QueteDef } from '../../src/types/contenu';
import { BLE, COMBAT, XP } from '../courbes';
import { COMMANDES, FORMES_EQUIPEMENT, METIERS, MOTIFS, MOYENS, ORNEMENTS, PANNEAUX } from '../lib/catalogue';
import { tousLesBossDe } from '../lib/casting';
import { insecables } from '../lib/textes';
import { slug } from '../validation/forme';
import { partDeQuete, xpDeClasse, xpDeZone } from '../validation/quetes';
import {
  bossAilleurs, dansLaPhrase, donjonAilleurs, idBoss, idCarte, idDonjon, idMonstre, idPnj, idPoint, lireCondition, lireLot, lireQuantite, monstreAilleurs, objetAilleurs, pnjIci, pointAilleurs, versNom, type Atelier
} from './atelier';
import { parmi } from './carnet';
import { champDe, NIVEAUX_METIER } from './classes';
import type { FichePnj, FicheQuete, FicheQueteMetier, Replique } from './fiche';

type Reponse = NoeudDialogue['reponses'][number];

// ---------------------------------------------------------------------------------------------------------------------
// Répliques
// ---------------------------------------------------------------------------------------------------------------------

/** Ce que dit le joueur quand l'auteur ne l'écrit pas : jamais deux fois la même chose de suite. */
const TICS = {
  suite: ['Je t\'écoute.', 'Et ensuite ?', 'Raconte.', 'Continue.', 'Et alors ?', 'Ah bon ?'], aide: ['Besoin d\'un coup de main ?', 'Un souci ?', 'Je peux aider ?'], adieu: ['À bientôt !', 'Je file.', 'Bonne journée !'],
  oui: ['J\'accepte !'], non: ['Plus tard.'], compris: ['D\'accord !', 'J\'y vais !', 'Compris.'], merci: ['Avec plaisir !', 'Quand tu veux.', 'C\'était un plaisir.'], encore: ['Je réessaie.', 'Attends, je recommence.', 'Voyons…'],
  autre: ['Autre chose…', 'Et sinon…'], relance: ['Autre chose ?', 'Et avec ça ?', 'J\'écoute.'], attends: ['Je m\'en occupe.', 'J\'y retourne.', 'Encore un peu de patience.'],
  garde: ['En garde !'], souffler: ['Laisse-moi souffler.', 'Pas tout de suite.']
} as const;
class Souffleur {
  private readonly rangs = new Map<string, number>();
  private readonly alea: ReturnType<typeof creerAlea>;
  constructor(graine: string) { this.alea = creerAlea(graine); }
  dire(quoi: keyof typeof TICS): string {
    const l = TICS[quoi], n = this.rangs.get(quoi) ?? this.alea.entier(0, l.length - 1);
    this.rangs.set(quoi, n + 1);
    return insecables(l[n % l.length]!);
  }
}

const ACTIONS = 'soigner ; donner objet x1 ; prendre objet x3 ; ble -20 ; xp 100 ; voyager carte ; ouvrir panneau ; combat a, b ; chez-soi ; si condition';
/** « Tiens, prends-en deux. {donner datte-du-jour x2; soigner} » */
function lireReponse(a: Atelier, brut: string, champ: string): Reponse {
  const m = /^(.*?)\s*(?:\{([^}]*)\})?\s*$/s.exec(brut.trim())!, r: Reponse = { texte: insecables(m[1]!.trim()) }, actions: ActionDialogue[] = [], conditions: Condition[] = [];
  if (!r.texte) a.carnet.faute(champ, 'une réponse sans texte', 'Écris « > Ce que dit le joueur ».');
  for (const morceau of (m[2] ?? '').split(';').map(t => t.trim()).filter(Boolean)) {
    const [verbe = '', ...mots] = morceau.split(/\s+/), arg = mots.join(' ');
    if (verbe === 'soigner' || verbe === 'chez-soi' || verbe === 'fin') actions.push({ type: verbe });
    else if (verbe === 'donner' && arg) { const l = lireLot(a, arg, champ); actions.push({ type: 'donner', ...l }); }
    else if (verbe === 'prendre' && arg) { const l = lireLot(a, arg, champ); actions.push({ type: 'prendre', ...l }); conditions.push({ type: 'objet', objet: l.objet, ...(l.n > 1 ? { n: l.n } : {}) }); }
    else if ((verbe === 'ble' || verbe === 'xp') && Number.isFinite(Number(arg)) && arg) { const n = Number(arg); actions.push({ type: verbe, montant: n }); if (verbe === 'ble' && n < 0) conditions.push({ type: 'ble', min: -n }); }
    else if (verbe === 'voyager' && arg) actions.push({ type: 'voyager', carte: idCarte(a, arg, champ) });
    else if (verbe === 'ouvrir' && arg) { if (!PANNEAUX.includes(arg)) a.carnet.faute(champ, `aucun panneau « ${arg} »`, parmi(arg, PANNEAUX)); actions.push({ type: 'ouvrir', panneau: arg }); }
    else if (verbe === 'combat' && arg) actions.push({ type: 'combat', groupe: arg.split(',').flatMap(t => { const { reste, n } = lireQuantite(t); const boss = tousLesBossDe(a.k).find(b => b.id === reste)?.id; return Array.from({ length: n?.[0] ?? 1 }, () => boss ?? idMonstre(a, reste, champ, true)); }) });
    else if (verbe === 'si' && arg) conditions.push(lireCondition(a, arg, champ));
    else a.carnet.faute(champ, `action inconnue « ${morceau} »`, `Entre accolades, séparées par « ; » : ${ACTIONS}.`);
  }
  if (actions.length) r.actions = actions;
  if (conditions.length) r.condition = conditions.length > 1 ? { type: 'et', conditions } : conditions[0]!;
  return r;
}

interface Fil { debut: string; fin: NoeudDialogue; noeuds: NoeudDialogue[]; /** Réponses écrites après la dernière réplique : elles ferment l'échange. */ restes: Reponse[]; /** Réponse écrite avant la première : ce que dit le joueur pour lancer l'échange. */ appel?: Reponse }

/** Une suite de répliques devient une suite de nœuds. « > » : ce que répond le joueur ; « >! réponse | retour | reprise » : une mauvaise réponse, qui ramène à la question (la reprise, facultative, est ce que dit alors le joueur). */
function filer(a: Atelier, brut: Replique, prefixe: string, champ: string, tic: Souffleur): Fil {
  const lignes = (Array.isArray(brut) ? brut : [brut]).map(t => String(t).trim()), noeuds: NoeudDialogue[] = [], annexes: NoeudDialogue[] = [];
  let courant: NoeudDialogue | null = null, attente: Reponse[] = [], appel: Reponse | undefined, rates = 0;
  lignes.forEach((t, i) => {
    const ici = Array.isArray(brut) ? `${champ}[${i}]` : champ;
    if (t.startsWith('>!')) {
      const [dit = '', retour = '', reprise = ''] = t.slice(2).split('|').map(x => x.trim());
      if (!courant) { a.carnet.faute(ici, 'une mauvaise réponse avant la question', 'Écris d\'abord la question du PNJ.'); return; }
      if (!retour) a.carnet.faute(ici, 'une mauvaise réponse sans retour', 'Écris « >! Mauvaise réponse | Ce que dit alors le PNJ ».');
      const id = `${courant.id}-non-${++rates}`, r = lireReponse(a, dit, ici);
      annexes.push({ id, texte: insecables(retour), reponses: [{ ...(reprise ? lireReponse(a, reprise, ici) : { texte: tic.dire('encore') }), vers: courant.id }] });
      courant.reponses.push({ ...r, vers: id });
    } else if (t.startsWith('>')) {
      const r = lireReponse(a, t.slice(1), ici);
      if (!courant) appel = r; else { attente.push(r); courant.reponses.push(r); }
    } else {
      const id = noeuds.length ? `${prefixe}-${noeuds.length + 1}` : prefixe, n: NoeudDialogue = { id, texte: insecables(t), reponses: [] };
      if (courant) { if (!attente.length) { const r = { texte: tic.dire('suite') }; attente.push(r); courant.reponses.push(r); } for (const r of attente) r.vers = id; }
      attente = []; courant = n; noeuds.push(n);
    }
  });
  if (!courant) { a.carnet.faute(champ, 'personne ne parle', 'Écris au moins une réplique du PNJ.'); courant = { id: prefixe, texte: '…', reponses: [] }; noeuds.push(courant); }
  const fin = courant as NoeudDialogue, restes = attente;
  return { debut: noeuds[0]!.id, fin, noeuds: [...noeuds, ...annexes], restes, ...(appel ? { appel } : {}) };
}
const agir = (r: Reponse, ...actions: ActionDialogue[]): void => { r.actions = [...actions, ...(r.actions ?? [])]; };

// ---------------------------------------------------------------------------------------------------------------------
// Objectifs
// ---------------------------------------------------------------------------------------------------------------------

const OBJECTIFS = 'duel ; geste x4 (quêtes de métier) ; chasse ; parler pnj ; rapporter objet x3 a pnj ; tuer monstre x4 ; famille insecte x5 ; groupes x3 ; boss ; donjon ; visiter carte ; recolter point x3 ; fabriquer objet ; equiper objet ; voyager moyen ; niveau 36 ; commande id ; vendre x2 ; acheter x2 ; livrer ; concours ; prime';
interface Objectif { def: ObjectifDef; pnj?: string; phrase: string }

function lireObjectif(a: Atelier, brut: string, donneur: string, champ: string, classe?: ClasseId): Objectif | null {
  const [verbe = '', ...mots] = brut.trim().split(/\s+/), suite = mots.join(' '), { reste, n: q } = lireQuantite(suite), n = q?.[0] ?? 1, k = a.k;
  const nomPnj = (id: string): string => a.f.pnj?.[id.replace(`-${a.zone}`, '')]?.nom ?? a.communs.castings.flatMap(c => c.pnj ?? []).find(p => p.id === id || pnjIci(a, p.id) === id)?.nom ?? a.communs.gens?.get(id) ?? id;
  const nomMonstre = (id: string): string => [...a.adversaires, ...(k.invites ?? []), ...a.communs.sbires].find(m => m.id === id)?.nom ?? monstreAilleurs(a, id) ?? id, nomObjet = (id: string): string => a.objets.get(id)?.nom ?? objetAilleurs(a, id) ?? id;
  const fois = (x: string): string => (n > 1 ? `${x} (${n} fois)` : x);
  if (q && ['parler', 'duel', 'boss', 'donjon', 'visiter', 'equiper', 'niveau'].includes(verbe)) a.carnet.faute(champ, `« ${verbe} » ne se compte pas : « ${brut} »`, 'Retire la quantité.');
  if (verbe === 'parler' && reste) { const id = idPnj(a, suite, champ); return { def: { type: 'parler', pnj: id }, pnj: id, phrase: `Parle ${versNom(nomPnj(id))}.` }; }
  if (verbe === 'duel') { const id = reste ? idPnj(a, suite, champ) : donneur; return { def: { type: 'duel', pnj: id }, pnj: id, phrase: `Gagne le duel contre ${dansLaPhrase(nomPnj(id))}.` }; }
  if (verbe === 'chasse' && !reste) return { def: { type: 'chasse', n }, phrase: `Va au bout ${n > 1 ? `de ${n} chasses` : 'd\'une chasse'} aux Tresses d'or.` };
  if (verbe === 'geste' && !reste) {
    if (!classe) a.carnet.faute(champ, 'le geste d\'un métier, dans une quête ouverte à tout le monde', 'Réservé aux fiches de métier (docs/classes/).');
    const g = a.communs.classes?.find(c => c.id === classe)?.mecanique.geste ?? 'Faire le geste de ton métier en combat';
    return { def: { type: 'geste', n }, phrase: `Entraîne-toi : ${fois(g[0]!.toLowerCase() + g.slice(1))}.` };
  }
  if (verbe === 'rapporter' && reste) {
    const m = /^(.*?)\s+[aà]\s+(.*)$/.exec(suite), l = lireLot(a, m ? m[1]! : suite, champ), pnj = m ? idPnj(a, m[2]!, champ) : donneur;
    // Où le trouver ? Sur les bêtes qui le portent.
    const porteurs = [...a.butins].filter(([, b]) => b.some(x => x.objet === l.objet)).map(([id]) => nomMonstre(id));
    return { def: { type: 'rapporter', objet: l.objet, n: l.n, a: pnj }, pnj, phrase: `Rapporte ${versNom(nomPnj(pnj))} : ${nomObjet(l.objet)}${l.n > 1 ? ` × ${l.n}` : ''}.${porteurs.length ? ` On en trouve sur : ${porteurs.join(', ')}.` : ''}` };
  }
  if (verbe === 'tuer' && reste) { const id = idMonstre(a, reste, champ, true); return { def: { type: 'tuer', monstre: id, n }, phrase: `Gagne contre ${fois(nomMonstre(id))}.` }; }
  if (verbe === 'famille' && reste) {
    const familles = [...new Set([...a.adversaires.map(m => m.famille ?? ''), ...a.communs.sbires.map(s => s.famille)])];
    if (!familles.includes(reste)) a.carnet.faute(champ, `aucune famille « ${reste} » ici`, parmi(reste, familles, 'Familles'));
    return { def: { type: 'tuer', famille: reste, n }, phrase: `Gagne contre ${n} bêtes de la famille « ${reste} ».` };
  }
  if (verbe === 'groupes' && (!reste || reste === 'vaincus')) return { def: { type: 'vaincre-groupe', n }, phrase: `Gagne ${n} combat${n > 1 ? 's' : ''} dans la zone.` };
  if (verbe === 'boss') { const id = reste ? idBoss(a, reste, champ) : a.boss[0]?.id ?? ''; return { def: { type: 'vaincre-boss', boss: id }, phrase: `Affronte ${dansLaPhrase(bossAilleurs(a, id) ?? id)}.` }; }
  if (verbe === 'donjon') { const id = reste ? idDonjon(a, reste, champ) : a.donjons[0]?.id ?? ''; return { def: { type: 'donjon', donjon: id }, phrase: `Va au bout du donjon : ${a.donjons.find(d => d.id === id)?.nom ?? donjonAilleurs(a, id) ?? id}.` }; }
  if (verbe === 'visiter' && reste) { const id = idCarte(a, suite, champ); return { def: { type: 'visiter', carte: id }, phrase: `Va voir ${dansLaPhrase(a.communs.castings.flatMap(c => c.cartes ?? []).find(c => c.id === id)?.nom ?? id)}.` }; }
  if (verbe === 'recolter' && reste) {
    if (METIERS.includes(reste)) return { def: { type: 'recolter', metier: reste as never, n }, phrase: `Récolte ${n} fois comme ${reste}.` };
    const id = idPoint(a, reste, champ, true); return { def: { type: 'recolter', ressource: id, n }, phrase: `Récolte : ${[...(k.recoltes ?? []), ...a.communs.recoltes].find(r => r.id === id)?.nom ?? pointAilleurs(a, id) ?? id} × ${n}.` };
  }
  if (verbe === 'fabriquer' && reste) {
    if (METIERS.includes(reste)) return { def: { type: 'fabriquer', metier: reste as never, n }, phrase: `Fabrique ${n} objet${n > 1 ? 's' : ''} comme ${reste}.` };
    const l = lireLot(a, suite, champ); return { def: { type: 'fabriquer', objet: l.objet, n: l.n }, phrase: `Fabrique : ${nomObjet(l.objet)}${l.n > 1 ? ` × ${l.n}` : ''}.` };
  }
  if (verbe === 'equiper' && reste) {
    const p = a.panoplies.find(x => x.id === reste || x.id === slug(reste));
    if (p) return { def: { type: 'equiper', panoplie: p.id }, phrase: `Porte toute la ${p.nom}.` };
    const l = lireLot(a, reste, champ); return { def: { type: 'equiper', objet: l.objet }, phrase: `Porte : ${nomObjet(l.objet)}.` };
  }
  if (verbe === 'voyager' && reste) { if (!MOYENS.includes(reste)) a.carnet.faute(champ, `moyen de voyage inconnu « ${reste} »`, parmi(reste, MOYENS)); return { def: { type: 'voyager', moyen: reste as never, n }, phrase: `Voyage : ${reste}${n > 1 ? ` × ${n}` : ''}.` }; }
  if (verbe === 'niveau' && Number(reste)) return { def: { type: 'niveau', niveau: Number(reste) }, phrase: `Atteins le niveau ${reste}.` };
  if (verbe === 'commande') { if (reste && !COMMANDES.includes(reste)) a.carnet.faute(champ, `commande inconnue « ${reste} »`, parmi(reste, COMMANDES)); return { def: { type: 'commande', n, ...(reste ? { commande: reste } : {}) }, phrase: `Réussis ${n} commande${n > 1 ? 's' : ''}.` }; }
  const geste = ({
    vendre: `Vends quelque chose à un marchand${n > 1 ? ` (${n} fois)` : ''}.`, acheter: `Achète quelque chose à un marchand ou au Comptoir${n > 1 ? ` (${n} fois)` : ''}.`,
    livrer: `Livre la Commande du jour${n > 1 ? ` (${n} fois)` : ''}.`, concours: `Joue ${n > 1 ? `${n} matchs` : 'un match'} du Concours des Halles, gagné ou perdu.`,
    prime: `Règle ${n > 1 ? `${n} Mises` : 'une Mise'} à prix.`
  } as Record<string, string>)[verbe];
  if (geste && !reste) return { def: { type: 'ville', geste: verbe as never, n }, phrase: geste };
  a.carnet.faute(champ, `objectif illisible : « ${brut} »`, `Écris : ${OBJECTIFS}.`);
  return null;
}

// ---------------------------------------------------------------------------------------------------------------------
// Quêtes
// ---------------------------------------------------------------------------------------------------------------------

const enListe = (v: string | string[] | undefined): string[] => (Array.isArray(v) ? v : v ? [v] : []);
/** Le titre d'un chapitre ne se change pas : le suivant le cite. */
const chapitreDe = (a: Atelier, zone: string) => a.communs.castings.find(k => k.zone === zone)?.quetes?.chapitre;
interface Ecrite { q: FicheQuete; champ: string; rang: number; /** Une quête de métier : sa classe et son maître. */ classe?: ClasseId; maitre?: string }
const toutes = (a: Atelier): Ecrite[] => [
  ...(a.f.chapitre ? [{ q: a.f.chapitre, champ: 'chapitre', rang: -1 }] : []), ...(a.f.secondaires ?? []).map((q, i) => ({ q, champ: `secondaires[${i}]`, rang: i })),
  ...a.metiers.flatMap(m => m.quetes.map((q, i): Ecrite => ({ q, champ: champDe(m.classe, `quetes[${i}]`), rang: i, classe: m.classe, maitre: m.maitre })))
];

/** Avant tout le reste : les quêtes ont un nom, un donneur et un niveau, pour que les butins et les conditions puissent les citer. */
export function annoncerQuetes(a: Atelier): void {
  const secondaires = a.k.quetes?.secondaires ?? [], combien = Math.max(1, a.f.secondaires?.length ?? 0);
  if (!a.f.chapitre && !a.k.paisible) a.carnet.faute('chapitre', 'pas de chapitre de l\'histoire', 'Ajoute "chapitre": { "resume": …, "offre": […], "etapes": […] } : le casting donne son titre et ses étapes.');
  for (const { q, champ, rang, classe, maitre } of toutes(a)) {
    if (classe) {
      const id = slug(q.titre!), deja = a.annonces.find(x => x.id === id);
      if (deja) a.carnet.faute(`${champ}.titre`, `une quête s'appelle déjà « ${q.titre} »`, 'Donne-lui un autre titre : c\'est lui qui la distingue.');
      a.annonces.push({ id, titre: q.titre!, donneur: maitre!, niveau: q.niveau ?? NIVEAUX_METIER[rang]!, champ, faire: q.etapes.map(e => enListe(e.faire)), classe });
      continue;
    }
    const k = rang < 0 ? a.k.quetes?.chapitre : secondaires[rang], titre = (rang < 0 ? k?.titre : q.titre ?? k?.titre) ?? '', donneur = q.donneur ?? k?.donneur ?? '';
    if (rang < 0 && q.titre && k && q.titre !== k.titre) a.carnet.faute(`${champ}.titre`, 'le titre d\'un chapitre vient du casting', `Retire « titre » : ce sera « ${k.titre} ».`);
    if (!titre) { a.carnet.faute(`${champ}.titre`, 'cette quête n\'a pas de titre', 'Le casting n\'en propose pas à ce rang : écris « titre » et « donneur ».'); continue; }
    if (!donneur) { a.carnet.faute(`${champ}.donneur`, `« ${titre} » n'a pas de donneur`, 'Écris l\'identifiant du PNJ qui la propose.'); continue; }
    const niveau = q.niveau ?? (rang < 0 ? a.n0 : Math.min(a.n1, a.n0 + Math.round((a.n1 - a.n0) * (rang + 0.5) / combien)));
    a.annonces.push({ id: slug(titre), titre, donneur, niveau, champ, faire: (q.etapes ?? []).map(e => enListe(e.faire)) });
  }
}

export function monterQuetes(a: Atelier): void {
  const parDefaut = ['toque', 'medaille', 'sabots'].map(e => a.propres.find(o => o.equipement?.panoplie === a.k.panoplie?.id && o.equipement?.emplacement === e)?.id).filter(id => !!id) as string[];
  // Une quête secondaire offre de quoi manger : chacune un plat différent de la zone, sinon un pain commun.
  const plats = a.propres.filter(o => o.consommable), communs = a.communs.objets.filter(o => o.consommable?.usage === 'les-deux' && o.niveau <= a.n1).sort((x, y) => y.niveau - x.niveau);
  const vivres = (rang: number): { objet: string; n: number }[] => { const o = (plats.length ? plats : communs.slice(0, 1))[rang % Math.max(1, plats.length)]; return o ? [{ objet: o.id, n: o.consommable!.usage === 'les-deux' ? 3 : 2 }] : []; };
  for (const { q, champ, rang, classe } of toutes(a)) {
    const n = a.annonces.find(x => x.champ === champ);
    if (!n) continue;
    const donneur = idPnj(a, n.donneur, `${champ}.donneur`), k = classe ? undefined : rang < 0 ? a.k.quetes?.chapitre : a.k.quetes?.secondaires?.[rang], prevues = rang < 0 && k && 'etapes' in k ? (k.etapes as string[] | undefined) ?? [] : [];
    // La première étape du casting (« aller voir le donneur ») se joue souvent dans l'offre : la fiche en a alors une de moins.
    const phrases = prevues.length === q.etapes.length + 1 ? prevues.slice(1) : prevues.length === q.etapes.length ? prevues : [];
    if (rang < 0 && prevues.length && !phrases.length && q.etapes.some(e => e.texte === undefined)) a.carnet.conseil(`${champ}.etapes`, `le casting raconte ${prevues.length} étapes, la fiche en a ${q.etapes.length}`, 'Le carnet du joueur dira « Rapporte… », « Parle à… ». Pour reprendre une phrase du casting, écris "texte": 2 (son rang) dans l\'étape.');
    const etapes: QueteDef['etapes'] = [], tic = new Souffleur(`quete/${n.id}`), derniere = q.etapes.length - 1, resume = q.resume ?? (k && 'resume' in k ? (k.resume as string | undefined) : undefined) ?? (prevues.length === q.etapes.length + 1 ? prevues[0] : undefined);
    if (!resume) a.carnet.faute(`${champ}.resume`, `« ${n.titre} » n'a pas de résumé`, 'Deux phrases : de quoi s\'agit-il, et pourquoi ça vaut le coup.');
    const rendue = (fil: Fil): void => { const l = fil.restes.length ? fil.restes : [{ texte: tic.dire('merci') }]; if (!fil.restes.length) fil.fin.reponses.push(l[0]!); for (const r of l) agir(r, { type: 'terminer-quete', quete: n.id }); };
    q.etapes.forEach((e, i) => {
      const ici = `${champ}.etapes[${i}]`, id = `e${i + 1}`, faire = enListe(e.faire), lus = faire.map((t, j) => lireObjectif(a, t, donneur, Array.isArray(e.faire) ? `${ici}.faire[${j}]` : `${ici}.faire`, classe)).filter(o => !!o);
      const pnj = [...new Set(lus.map(o => o.pnj).filter(p => !!p))], duel = lus.find(o => o.def.type === 'duel'), fin = i === derniere && !duel;
      if (duel && lus.length > 1) a.carnet.faute(`${ici}.faire`, 'un duel se fait seul', 'Mets le reste dans une autre étape.');
      if (pnj.length > 1) a.carnet.faute(`${ici}.faire`, 'deux personnes à voir dans la même étape', 'Fais-en deux étapes : on ne sait pas à qui va le dialogue.');
      const etape: QueteDef['etapes'][number] = { id, texte: insecables((typeof e.texte === 'number' ? prevues[e.texte - 1] : e.texte) ?? phrases[i] ?? lus.map(o => o.phrase).join(' ')), objectifs: lus.map(o => o.def) };
      etapes.push(etape);
      if (!pnj.length) {
        if (e.dit || e.attend) a.carnet.faute(`${ici}.${e.dit ? 'dit' : 'attend'}`, 'cette étape n\'envoie parler à personne', 'Un dialogue d\'étape va avec « parler … » ou « rapporter … a … ». Pour la fin de la quête, écris « rendue ».');
        return;
      }
      if (!e.dit && !(fin && q.rendue)) { a.carnet.faute(`${ici}.dit`, 'on parle à quelqu\'un, mais il ne dit rien', 'Ajoute « dit » : une réplique, ou une liste de répliques.'); return; }
      etape.dialogue = `${n.id}.${id}`;
      // La dernière étape rend la quête : la fin se dit dans la foulée.
      const lignes = [...enListe(e.dit as string | string[] | undefined), ...(fin && q.rendue ? enListe(q.rendue) : [])], dit = filer(a, lignes, 'dit', `${ici}.dit`, tic), rapport = lus.filter(o => o.def.type === 'rapporter').map(o => o.def as Extract<ObjectifDef, { type: 'rapporter' }>);
      if (duel) {
        // La première réponse lance le duel, la deuxième le remet à plus tard. Gagné, on revient le dire à l'étape d'après.
        const oui = dit.restes[0] ?? { texte: tic.dire('garde') };
        if (!dit.restes.length) dit.fin.reponses.push(oui);
        agir(oui, { type: 'duel', pnj: duel.pnj! });
        if (dit.restes.length < 2) dit.fin.reponses.push({ texte: tic.dire('souffler') });
      } else if (fin) rendue(dit); else if (!dit.restes.length) dit.fin.reponses.push({ texte: tic.dire('compris') });
      const d: DialogueDef = { id: etape.dialogue, entrees: [{ noeud: 'dit' }], noeuds: dit.noeuds };
      if (rapport.length) {
        const c: Condition[] = rapport.map(o => ({ type: 'objet', objet: o.objet, ...(o.n > 1 ? { n: o.n } : {}) })), attend = filer(a, e.attend ?? (pnj[0] === donneur ? q.encours : undefined) ?? `Tu as tout ? Il me faut : ${rapport.map(o => `${a.objets.get(o.objet)?.nom ?? o.objet}${o.n > 1 ? ` × ${o.n}` : ''}`).join(', ')}.`, 'attend', `${ici}.attend`, tic), etal = boutiqueDe(a, pnj[0]!);
        if (etal) attend.fin.reponses.push({ ...etal });
        if (!attend.restes.length) attend.fin.reponses.push({ texte: tic.dire('attends') });
        d.entrees = [{ noeud: 'dit', condition: c.length > 1 ? { type: 'et', conditions: c } : c[0]! }, { noeud: 'attend' }];
        d.noeuds = [...dit.noeuds, ...attend.noeuds];
      }
      a.dialogues.push(d);
    });
    // Pas de rendez-vous à la dernière étape, ou un duel : on retourne voir celui qui a demandé.
    if (!etapes.at(-1)?.dialogue || etapes.at(-1)!.objectifs.some(o => o.type === 'duel')) {
      const id = `e${etapes.length + 1}`, fil = filer(a, q.rendue ?? 'Tu as réussi ! Je n\'en doutais pas. Enfin, presque pas.', 'dit', `${champ}.rendue`, tic), nom = a.f.pnj?.[n.donneur]?.nom ?? a.communs.castings.flatMap(c => c.pnj ?? []).find(p => p.id === n.donneur)?.nom ?? n.donneur;
      rendue(fil);
      etapes.push({ id, texte: insecables(`Retourne voir ${dansLaPhrase(nom)}.`), objectifs: [{ type: 'parler', pnj: donneur }], dialogue: `${n.id}.${id}` });
      a.dialogues.push({ id: `${n.id}.${id}`, entrees: [{ noeud: 'dit' }], noeuds: fil.noeuds });
    }
    const g = q.gagne ?? {}, cadeau = a.cadeaux.get(n.id), monstres = classe ? xpDeClasse(n.niveau) : a.niveaux ? xpDeZone(a.niveaux) * partDeQuete(rang < 0, a.niveaux) / XP(n.niveau) : rang < 0 ? 8 : 4;
    const lots = (l: string[] | undefined, c: string) => (l ?? []).map((t, i) => lireLot(a, t, `${champ}.gagne.${c}[${i}]`)), rond = (x: number) => (x < 100 ? Math.round(x) : x < 1000 ? Math.round(x / 5) * 5 : Math.round(x / 50) * 50);
    const choix = g.choix ? lots(g.choix, 'choix') : rang < 0 && !g.objets && parDefaut.length > 1 ? parDefaut.map(objet => ({ objet, n: 1 })) : [];
    const objets = [...(g.objets ? lots(g.objets, 'objets') : rang >= 0 && !classe ? vivres(rang) : []), ...(cadeau?.objets ?? []).map(objet => ({ objet, n: 1 }))];
    if (g.choix && choix.length < 2) a.carnet.faute(`${champ}.gagne.choix`, 'un choix entre une seule chose', 'Mets-en au moins deux, ou passe-la dans « objets ».');
    const avant = rang < 0 ? chapitreDe(a, a.communs.ordre[a.chapitre - 2]?.id ?? '') : undefined, precedente = classe && rang > 0 ? a.annonces.find(x => x.champ === champDe(classe, `quetes[${rang - 1}]`)) : undefined;
    if (classe && !objets.length && rang < 4) a.carnet.conseil(`${champ}.gagne`, `« ${n.titre} » ne donne aucun objet`, 'Un maître offre toujours quelque chose : décris-le dans « nouveaux », cite-le dans « gagne.objets ».');
    a.quetes.push({
      id: n.id, nom: insecables(n.titre), type: classe ? 'classe' : rang < 0 ? 'principale' : q.premiersPas ? 'didacticiel' : 'secondaire', zone: a.zone, niveau: n.niveau, donneur,
      prealables: [...(classe ? [{ type: 'classe', classe } as Condition] : []), ...(precedente ? [{ type: 'quete', quete: precedente.id, etat: 'faite' } as Condition] : []), ...(avant ? [{ type: 'quete', quete: slug(avant.titre), etat: 'faite' } as Condition] : []), ...enListe(q.apres).map((t, i) => lireCondition(a, t, `${champ}.apres[${i}]`))],
      resume: insecables(resume ?? ''), etapes,
      recompenses: { xp: rond((g.xp ?? monstres) * XP(n.niveau)), ble: rond((g.ble ?? monstres / COMBAT) * BLE(n.niveau)), ...(objets.length ? { objets } : {}), ...(choix.length ? { choix } : {}), ...(g.titre ? { titre: insecables(g.titre) } : {}), ...(cadeau?.feve ? { feve: cadeau.feve } : {}) },
      ...(rang < 0 ? { chapitre: a.chapitre } : {})
    });
  }
}

// ---------------------------------------------------------------------------------------------------------------------
// PNJ
// ---------------------------------------------------------------------------------------------------------------------

const boutiqueDe = (a: Atelier, pnj: string): Reponse | null => {
  const id = [...a.tient].find(([p]) => pnjIci(a, p) === pnj)?.[1];
  if (!id) return null;
  return { texte: insecables(a.boutiques.find(b => b.id === id)?.id.endsWith('.guichet') ? 'Il me faut une clé.' : 'Montre-moi ton étal.'), actions: [{ type: 'boutique', boutique: id }] };
};
/** Ce que chaque rôle ouvre. */
const COMPTOIRS: Partial<Record<PnjDef['role'], [string, string]>> = {
  banque: ['garde-manger', 'Ouvre mon garde-manger.'], comptoir: ['comptoir', 'Voyons le Comptoir.'], etabli: ['etabli', 'Je peux utiliser l\'établi ?'], atelier: ['etabli', 'Je peux utiliser l\'atelier ?']
};
const PEAUX = ['#F3D3B3', '#E3BC94', '#C98F62', '#9A6840', '#6E4527'], CHEVEUX = ['#2B2019', '#6B4A2E', '#A8743F', '#D9B36A', '#B5452C', '#8C8780'];
/** Personnages dessinés une fois pour toutes, sous leur nom le plus court. */
const MEMES: Record<string, string> = { 'mere-fournil-du-fourneau': 'mere-fournil' };

export function monterPnj(a: Atelier): void {
  const ids = [...new Set([...(a.k.pnj ?? []).map(p => p.id), ...Object.keys(a.f.pnj ?? {})])], ailleurs = a.communs.castings.filter(k => k.zone !== a.zone).flatMap(k => k.pnj ?? []), chapitre = a.annonces.find(q => q.champ === 'chapitre');
  for (const court of ids) {
    const k = a.k.pnj?.find(p => p.id === court), f: FichePnj | undefined = a.f.pnj?.[court], voisin = k ? undefined : ailleurs.find(p => p.id === court), qui = k ?? voisin, champ = `pnj.${court}`;
    if (!f) { a.carnet.faute(champ, `« ${k!.nom} » ne dit rien`, `Ajoute "${court}": { "accueil": "…", "libere": "…", "bavardages": [["Question ?", "Réponse."]] }.`); continue; }
    const id = pnjIci(a, court), nom = f.nom ?? qui?.nom, carte = f.carte ?? k?.carte, role = (f.role ?? qui?.role ?? 'ambiance') as PnjDef['role'];
    if (!nom) { a.carnet.faute(`${champ}.nom`, 'ce personnage n\'est pas dans le casting', 'Donne-lui « nom », « titre », « carte » et « dessin ».'); continue; }
    if (!carte) { a.carnet.faute(`${champ}.carte`, `où se trouve « ${nom} » ?`, 'Ajoute « carte » : le nom court d\'une carte de la zone.'); continue; }
    a.pnj.push({
      id, nom: insecables(nom), ...(f.titre ?? qui?.titre ? { titre: insecables(f.titre ?? qui!.titre!) } : {}), carte: idCarte(a, carte, `${champ}.carte`), ...(f.case ? { case: f.case as unknown as PnjDef['case'] } : {}), ...(f.regard ? { regard: f.regard as PnjDef['regard'] } : {}),
      dessin: dessinDe(a, court, f, qui, champ), role, ...(a.tient.has(court) ? { boutique: a.tient.get(court)! } : {}), dialogue: `${id}.dialogue`,
      ...(f.quand ? { condition: lireCondition(a, f.quand, `${champ}.quand`) } : voisin && chapitre ? { condition: { type: 'quete', quete: chapitre.id, etat: 'encours' } } : {})
    });
    a.dialogues.push(dialogueDe(a, id, f, role, champ));
  }
}

function dessinDe(a: Atelier, id: string, f: FichePnj, qui: { visuel?: string; dessin?: string; classe?: string; sexe?: string; id: string } | undefined, champ: string): PnjDef['dessin'] {
  if (f.dessin) {
    const m = /^(\S+)\s+([hf])$/.exec(f.dessin);
    if (m) return { classe: m[1] as never, sexe: m[2] as never, ...habiller(a, id, f, champ) };
    const t = /^(\S+)\s+(\d(?:\.\d+)?)$/.exec(f.dessin);   // « colissos 2.4 » : une créature et sa taille
    if (t) return { id: MEMES[t[1]!] ?? t[1]!, taille: Number(t[2]) };
    return { id: MEMES[f.dessin] ?? f.dessin };
  }
  if (qui?.dessin) return { id: MEMES[qui.dessin] ?? qui.dessin };
  if (qui?.visuel) return { id: MEMES[qui.id] ?? qui.id };
  if (qui?.classe) return { classe: qui.classe as never, sexe: (qui.sexe ?? 'f') as never, ...habiller(a, id, f, champ) };
  a.carnet.faute(`${champ}.dessin`, 'on ne sait pas comment le dessiner', 'Ajoute « dessin » : un dessin du casting, ou une classe et un sexe (« fromagicien f »).');
  return { classe: 'levainqueur' as never, sexe: 'f' as never };
}
/** Les gens du pays portent les vêtements du pays : les formes de sa panoplie, aux couleurs de la zone ; chacun a sa peau et ses cheveux. */
function habiller(a: Atelier, id: string, f: FichePnj, champ: string): Partial<PnjDef['dessin']> {
  const alea = creerAlea(`pnj/${a.zone}/${id}`), p = a.k.palette, teintes = alea.melange([p?.accent ?? '#C9A66B', p?.appui ?? '#8A6A40', p?.dominante ?? '#D9C27A', '#F4F1EA']);
  const pays = (e: string, i: number): ApparenceObjet | null => { const o = a.propres.find(x => x.equipement?.panoplie === a.k.panoplie?.id && x.equipement?.emplacement === e)?.equipement?.apparence; return o ? { forme: o.forme, couleurs: [teintes[i]!, teintes[(i + 1) % 4]!] } : null; };
  const tenue = f.tenue ? f.tenue.map((t, i) => vetement(a, t, `${champ}.tenue[${i}]`, teintes)) : [pays('toque', 0), pays('tablier', 1)].filter(x => !!x);
  return { peau: alea.choix(PEAUX)!, cheveux: alea.choix(CHEVEUX)!, ...(tenue.length ? { tenue } : {}) };
}
const FORMES: readonly string[] = (['toque', 'tablier', 'ceinture', 'sabots', 'outil'] as const).flatMap(e => FORMES_EQUIPEMENT[e]);
function vetement(a: Atelier, brut: string, champ: string, couleurs: string[]): ApparenceObjet {
  const mots = brut.trim().split(/\s+/), r: ApparenceObjet = { forme: '', couleurs: mots.filter(m => m.startsWith('#')) };
  for (const m of mots) if (!m.startsWith('#')) {
    if (FORMES.includes(m)) r.forme = m; else if (MOTIFS.includes(m)) r.motif = m; else if (ORNEMENTS.includes(m)) r.ornement = m;
    else a.carnet.faute(champ, `« ${m} » n'est pas un vêtement`, parmi(m, [...FORMES, ...MOTIFS, ...ORNEMENTS], 'Formes'));
  }
  if (!r.couleurs.length) r.couleurs = couleurs.slice(0, 2);
  return r;
}

function dialogueDe(a: Atelier, id: string, f: FichePnj, role: PnjDef['role'], champ: string): DialogueDef {
  const tic = new Souffleur(`pnj/${id}`), noeuds: NoeudDialogue[] = [], entrees: DialogueDef['entrees'] = [], carrefour: Reponse[] = [], quetes = toutes(a).filter(({ champ: c }) => { const n = a.annonces.find(x => x.champ === c); return !!n && pnjIci(a, n.donneur) === id; });
  let demande = false;
  /** Réponses du carrefour propres à une quête : elles n'ont rien à faire dans l'échange « en cours » de la même quête. */
  const offres = new Map<Reponse, string>(), rangs = new Map<Reponse, number>(), duMetier = quetes.filter(x => x.classe).map(x => x.champ), marque = (c: string): string => (quetes.length > 1 ? `q${quetes.findIndex(x => x.champ === c) + 1}-` : '');
  // Les quêtes qu'il propose
  for (const { q, champ: c, classe } of quetes) {
    const n = a.annonces.find(x => x.champ === c)!, offre = filer(a, q.offre, `${marque(c)}offre`, `${c}.offre`, tic), def = a.quetes.find(x => x.id === n.id);
    const appel = offre.appel ?? { texte: insecables(quetes.length > 1 ? `« ${n.titre} » ? C'est quoi ?` : tic.dire('aide')) }, prealables = def?.prealables ?? [], niveau = classe ? n.niveau : Math.max(1, n.niveau - 3), assez: Condition = { type: 'niveau', min: niveau };
    if (offre.restes.length > 3) a.carnet.faute(`${c}.offre`, `${offre.restes.length} réponses à la fin`, 'La première accepte, la deuxième refuse : trois au plus.');
    const oui = offre.restes[0] ?? { texte: tic.dire('oui') };
    if (!offre.restes.length) offre.fin.reponses.push(oui);
    agir(oui, { type: 'accepter-quete', quete: n.id });
    if (offre.restes.length < 2) offre.fin.reponses.push({ texte: tic.dire('non') });
    noeuds.push(...offre.noeuds);
    const proposer = (r: Reponse): void => { offres.set(r, n.id); if (classe) rangs.set(r, duMetier.indexOf(c)); carrefour.push(r); };
    const siCa = (...l: Condition[]): Condition => ({ type: 'et', conditions: [{ type: 'quete', quete: n.id, etat: 'jamais' }, ...l, ...(appel.condition ? [appel.condition] : [])] });
    proposer({ ...appel, vers: offre.debut, condition: siCa(assez, ...prealables) });
    // Trop tôt : on dit ce qui manque, plutôt que de se taire. Une quête qui attend autre chose que des niveaux ou le chapitre d'avant ne s'annonce pas.
    const refuser = (court: string, texte: string, manque: string, ...l: Condition[]): void => {
      noeuds.push({ id: marque(c) + court, texte: insecables(q.tot ? `${q.tot} (${manque})` : texte), reponses: [{ texte: tic.dire('adieu') }] });
      proposer({ texte: appel.texte, vers: marque(c) + court, condition: siCa(...l) });
    };
    const avant = c === 'chapitre' ? chapitreDe(a, a.communs.ordre[a.chapitre - 2]?.id ?? '') : undefined, zoneAvant = a.communs.ordre[a.chapitre - 2]?.nom;
    if (avant) refuser('plus-tard', `Pas tout de suite. Finis d'abord ce que tu as commencé : « ${avant.titre} » (${zoneAvant}).`, `Après « ${avant.titre} », ${zoneAvant}.`, { type: 'non', condition: { type: 'quete', quete: slug(avant.titre), etat: 'faite' } });
    if (niveau > 1) refuser('trop-tot', `C'est encore un peu tôt pour toi. Reviens au niveau ${niveau}, on en reparlera.`, `Au niveau ${niveau}.`, ...prealables, { type: 'non', condition: assez });
  }
  const etal = boutiqueDe(a, id);
  if (etal) carrefour.push(etal);
  // Un duel gagné se rejoue quand on veut, pour l'honneur
  const metier = a.metiers.find(m => m.maitre === id), gagne = metier && quetes.find(({ q, classe }) => classe && q.etapes.some(e => enListe(e.faire).some(t => /^duel\b/.test(t.trim()))));
  const revanche: Reponse | undefined = gagne && { texte: insecables(metier.revanche ?? 'Une revanche ?'), actions: [{ type: 'duel', pnj: id }], condition: { type: 'quete', quete: a.annonces.find(x => x.champ === gagne.champ)!.id, etat: 'faite' } };
  if (revanche) carrefour.push(revanche);
  const comptoir = COMPTOIRS[role];
  if (comptoir) carrefour.push({ texte: insecables(comptoir[1]), actions: [{ type: 'ouvrir', panneau: comptoir[0] }] });
  // Les voyages
  const voyages = (f.voyages ?? []).map((t, i): Reponse => {
    const m = /^(\S+)\s*:\s*(.*)$/s.exec(t.trim()), ici = `${champ}.voyages[${i}]`;
    if (!m) { a.carnet.faute(ici, `voyage illisible : « ${t} »`, 'Écris « carte : Ce que dit le joueur. {ble -20} ».'); return { texte: t }; }
    const r = lireReponse(a, m[2]!, ici); r.actions = [...(r.actions ?? []), { type: 'voyager', carte: idCarte(a, m[1]!, ici) }];
    return r;
  });
  if (voyages.length === 1) carrefour.push(voyages[0]!);
  else if (voyages.length) { noeuds.push({ id: 'voyages', texte: insecables('Où va-t-on ?'), reponses: [...voyages, { texte: insecables('Finalement, je reste.') }] }); carrefour.push({ texte: insecables('On part en voyage ?'), vers: 'voyages' }); }
  // Les bavardages
  const adieu = (): Reponse => ({ texte: f.adieu ? insecables(f.adieu) : tic.dire('adieu') });
  (f.bavardages ?? []).forEach((b, i) => {
    const ici = `${champ}.bavardages[${i}]`;
    if (!Array.isArray(b) || b.length !== 2 || typeof b[0] !== 'string') { a.carnet.faute(ici, 'un bavardage est une question et sa réponse', 'Écris ["Question ?", "Réponse."].'); return; }
    const fil = filer(a, b[1], `bavardage-${i + 1}`, ici, tic);
    if (!fil.restes.length) fil.fin.reponses.push({ texte: tic.dire('autre'), vers: 'suite' }, adieu());
    demande ||= !fil.restes.length;
    noeuds.push(...fil.noeuds);
    carrefour.push({ ...lireReponse(a, b[0], ici), vers: fil.debut });
  });
  /** Les quêtes d'un métier se suivent : selon ce qu'on en a déjà fait en arrivant ici (de tant à tant), les autres ne peuvent pas se proposer. */
  interface Etat { faites?: readonly [number, number]; enCours?: string }
  const ouvrir = (n: NoeudDialogue, { faites: [de, jusqua] = [0, duMetier.length], enCours }: Etat = {}): void => {
    const possible = (r: Reponse): boolean => {
      if (r === revanche) return jusqua > duMetier.indexOf(gagne!.champ);
      const rang = rangs.get(r);
      return (!enCours || offres.get(r) !== enCours) && (rang === undefined || (rang >= de && rang <= jusqua));
    };
    n.reponses.push(...carrefour.filter(possible).map(r => structuredClone(r)), adieu());
  };
  if (demande) { const n: NoeudDialogue = { id: 'suite', texte: tic.dire('relance'), reponses: [] }; ouvrir(n); noeuds.push(n); }
  // Les entrées : une de ses quêtes est en cours, la zone est libérée, ou l'accueil ordinaire.
  const entrer = (brut: Replique, prefixe: string, c: string, condition?: Condition, etat?: Etat): void => { const fil = filer(a, brut, prefixe, c, tic); ouvrir(fil.fin, etat); noeuds.push(...fil.noeuds); entrees.push({ noeud: fil.debut, ...(condition ? { condition } : {}) }); };
  for (const { q, champ: c, classe } of quetes) {
    const n = a.annonces.find(x => x.champ === c)!, rang = duMetier.indexOf(c);
    if (q.encours) entrer(q.encours, `${marque(c)}encours`, `${c}.encours`, { type: 'quete', quete: n.id, etat: 'encours' }, { enCours: n.id, ...(classe ? { faites: [rang, rang] as const } : {}) });
  }
  // Le maître parle à ses artisans : de leur dernière quête, ou du métier s'ils n'en ont fait aucune
  let apres = duMetier.length;
  for (const { q, champ: c } of quetes.filter(x => x.classe).reverse()) if ((q as FicheQueteMetier).ensuite) {
    const rang = duMetier.indexOf(c);
    entrer((q as FicheQueteMetier).ensuite!, `${marque(c)}ensuite`, `${c}.ensuite`, { type: 'quete', quete: a.annonces.find(x => x.champ === c)!.id, etat: 'faite' }, { faites: [rang + 1, apres] });
    apres = rang;
  }
  if (metier) entrer(metier.accueil, 'metier', champDe(metier.classe, 'accueil'), { type: 'classe', classe: metier.classe }, { faites: [0, apres] });
  const autres: Etat = metier ? { faites: [-1, -1] } : {};
  if (f.libere) entrer(f.libere, 'libere', `${champ}.libere`, { type: 'zone-liberee', zone: a.zone }, autres);
  entrer(f.accueil, 'accueil', `${champ}.accueil`, undefined, autres);
  return { id: `${id}.dialogue`, entrees, noeuds };
}
