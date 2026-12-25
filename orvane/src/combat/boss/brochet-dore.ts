// Le Brochet-Doré (Patacombes, « Les Cryptes Noyées ») : il fait le même tour, dans le même sens, avec les mêmes coups. On le bat par cœur.
//
// Le circuit. Un anneau d'eau fait le tour d'un îlot. À chaque manche, il y nage 4 cases, toujours dans le même sens, et regarde toujours devant
// lui. Qui se trouve sur sa route est posé sur la berge, sans dégâts. Un artisan qui finit son tour dans l'eau est poussé d'une case par le courant.
// Les écailles d'or. De face, rien ne le blesse ; de dos, les coups comptent double ; de côté, ils comptent normalement.
// Partout pareil. Trois attaques, toujours dans le même ordre, annoncées une manche avant : la queue (derrière lui), la vague (toute la berge où
// les artisans sont les plus nombreux, l'îlot ou le bord ; l'eau, elle, est sûre), le reflet (devant lui ; il aveugle). À mi-vie, deux par manche.
// Le barrage. « Rouler un barrage » (2 CM, à côté de l'eau) ou un sort Terroir sur l'eau pose des pommes de terre sur le circuit : plus de courant,
// et le brochet s'y coince. Une manche entière, il ne joue pas, ne prépare rien, et tous les coups comptent double. Libéré, il faut encore attendre une manche.
// Le court-circuit. Un sort Éclair sur l'eau lui fait perdre son prochain tour, jamais deux de suite, et secoue les artisans restés dans l'eau.
//
// Fiche attendue : le boss « brochet-dore » (2 phases, 0 Pas : c'est ce module qui le fait nager).
// Défis (memoire.defis) : « sans-courant » (aucun artisan poussé par le courant), « trois-barrages ». « sans-element C » vient du moteur.
import type { Case } from '../../types/commun';
import type { SortDef } from '../../types/contenu';
import { copieCase, distance, meme } from '../base';
import type { Combattant, ContexteBoss, MecaniqueBoss } from '../types';
import { aEtat, annonceDue, artisans, attendu, autour, contient, cote, defi, degager, frapperCases, marche, memoireDe, milieu, part, regarder, terrainEn } from './outils';

/** Cases nagées par manche ; côtés possibles de l'anneau. */
const NAGE = 4, COTES = [7, 8, 6];
/** Multiplicateur des coups reçus de dos (ou coincé), puis les trois attaques : cases, et multiple du coup de référence. */
const DOS = 2;
const QUEUE = { portee: 3, puissance: 1.5 }, VAGUE = { portee: 3, puissance: 1.2 }, REFLET = { portee: 4, puissance: 1.2 };
/** Prix d'un barrage, et manches d'attente une fois le brochet libéré. */
const BARRAGE = { cm: 2, attente: 1, defi: 3 };
/** Ce que prend un artisan dans l'eau au court-circuit. */
const SECOUSSE = 0.5;
const OR = '#D9B23C', TERRE = '#8A6A42';
const POINTS = [['est', [1, 0]], ['sud', [0, 1]], ['ouest', [-1, 0]], ['nord', [0, -1]]] as const;

const PROGRAMME = [
  { id: 'queue', nom: 'la queue', annonce: 'Coup de queue : quitte ces cases, derrière lui.', consigne: 'Coup de queue : frappe-le de dos, puis écarte-toi sur le côté.' },
  { id: 'vague', nom: 'la vague', annonce: 'La vague balaie toute cette berge : change de rive, ou mets-toi dans l\'eau.', consigne: 'Vague : quitte la berge qui clignote. Dans l\'eau, elle ne te touche pas.' },
  { id: 'reflet', nom: 'le reflet', annonce: 'Reflet éblouissant : quitte ces cases, devant lui.', consigne: 'Reflet : ne reste pas devant lui. C\'est le moment de le frapper de dos.' }
] as const;

interface Memoire {
  /** Les cases d'eau, dans l'ordre où il nage. */
  circuit: Case[];
  /** Prochaine attaque du programme. */
  etape: number;
  barrage: { case: Case; objet: string } | null;
  /** Manche à partir de laquelle on peut rouler un nouveau barrage. */
  patates: number;
  bloque: boolean;
  bloques: number;
  /** Dernière manche où il a joué, et dernière manche où il a perdu son tour. */
  joue: number;
  perdu: number;
}
const memoire = (ctx: ContexteBoss): Memoire => memoireDe<Memoire>(ctx, { circuit: [], etape: 0, barrage: null, patates: 1, bloque: false, bloques: 0, joue: 0, perdu: -9 });

// ---------------------------------------------------------------------------------------------------------------------
// Le circuit
// ---------------------------------------------------------------------------------------------------------------------

/** Le tour d'un rectangle, dans le sens des aiguilles d'une montre à l'écran. */
function anneau(x: number, y: number, l: number, h: number): Case[] {
  const out: Case[] = [];
  for (let i = 0; i < l - 1; i++) out.push([x + i, y]);
  for (let i = 0; i < h - 1; i++) out.push([x + l - 1, y + i]);
  for (let i = l - 1; i > 0; i--) out.push([x + i, y + h - 1]);
  for (let i = h - 1; i > 0; i--) out.push([x, y + i]);
  return out;
}
/** L'anneau le mieux placé entre lui et la brigade ; ce qui le coupe (mur, trou) est ouvert. */
function creuser(ctx: ContexteBoss): Case[] {
  const { carte, depart } = ctx.etat, centre = milieu(ctx), departs = carte.departs[depart]!.artisans, d = marche(ctx, departs[0] ?? ctx.boss.case!);
  let mieux: Case[] = [], note = -Infinity;
  for (const l of COTES) for (const h of COTES) for (let x = 0; x + l <= carte.largeur; x++) for (let y = 0; y + h <= carte.hauteur; y++) {
    const eau = anneau(x, y, l, h);
    let n = -Math.abs(x + (l - 1) / 2 - centre[0]) - Math.abs(y + (h - 1) / 2 - centre[1]) - 0.5 * (Math.abs(l - COTES[0]!) + Math.abs(h - COTES[0]!));
    for (const c of eau) if (d(c) === Infinity) n -= 8;
    for (let i = 1; i < l - 1; i++) for (let j = 1; j < h - 1; j++) if (d([x + i, y + j]) === Infinity) n -= 1.5;
    for (const c of departs) if (c[0] >= x && c[0] < x + l && c[1] >= y && c[1] < y + h) n -= 4;
    if (n > note) { note = n; mieux = eau; }
  }
  return mieux;
}
/** Sa place dans le circuit (la plus proche, si on l'en a sorti), et les cases qui viennent. */
function rang(ctx: ContexteBoss, ici = ctx.boss.case!): number {
  const { circuit } = memoire(ctx);
  return circuit.reduce((m, c, i) => (distance(c, ici) < distance(circuit[m]!, ici) ? i : m), 0);
}
const suivante = (circuit: readonly Case[], i: number): Case => circuit[(i + 1) % circuit.length]!;
const route = (ctx: ContexteBoss): Case[] => { const { circuit } = memoire(ctx), i = rang(ctx); return Array.from({ length: NAGE }, (_, k) => circuit[(i + 1 + k) % circuit.length]!); };
/** Là où il regarde : droit devant, le long de l'eau. */
function sens(ctx: ContexteBoss, ou?: Case): Case {
  const { circuit } = memoire(ctx), i = rang(ctx, ou), a = circuit[i]!, b = suivante(circuit, i);
  return [b[0] - a[0], b[1] - a[1]];
}
function redresser(ctx: ContexteBoss): void {
  const s = sens(ctx), ici = ctx.boss.case!;
  regarder(ctx, ctx.boss.id, [ici[0] + s[0], ici[1] + s[1]]);
}

/** Ce qu'il nagera à la prochaine manche : sa route, jusqu'au barrage s'il y en a un. */
function aNager(ctx: ContexteBoss): Case[] {
  const toutes = route(ctx), { barrage } = memoire(ctx), arret = barrage ? toutes.findIndex(c => meme(c, barrage.case)) : -1;
  return arret < 0 ? toutes : toutes.slice(0, arret);
}
/** Il avance le long du circuit ; vrai s'il s'est coincé dans un barrage. */
function nager(ctx: ContexteBoss): boolean {
  const m = memoire(ctx), { actions, boss } = ctx;
  if (!contient(m.circuit, boss.case)) actions.teleporter(boss.id, m.circuit[rang(ctx)]!);
  const chemin = aNager(ctx);
  degager(ctx, chemin, m.circuit);
  actions.deplacer(boss.id, chemin);
  redresser(ctx);
  return chemin.length < NAGE && meme(suivante(m.circuit, rang(ctx)), m.barrage!.case);
}

// ---------------------------------------------------------------------------------------------------------------------
// Les trois attaques
// ---------------------------------------------------------------------------------------------------------------------

/** Les cases devant (`avant` = 1) ou derrière lui (−1), en éventail : exactement celles d'où l'on frappe sa face, ou son dos. */
function eventail(ctx: ContexteBoss, avant: 1 | -1, portee: number): Case[] {
  const [sx, sy] = sens(ctx), [x, y] = ctx.boss.case!, out: Case[] = [];
  for (let p = 1; p <= portee; p++) for (let t = -p; t <= p; t++) {
    const c: Case = [x + sx * avant * p - sy * t, y + sy * avant * p + sx * t];
    if (terrainEn(ctx, c) === 'sol') out.push(c);
  }
  return out;
}
function ilot(ctx: ContexteBoss): Case[] {
  const { circuit } = memoire(ctx), xs = circuit.map(c => c[0]), ys = circuit.map(c => c[1]), out: Case[] = [];
  for (let y = Math.min(...ys) + 1; y < Math.max(...ys); y++) for (let x = Math.min(...xs) + 1; x < Math.max(...xs); x++) if (terrainEn(ctx, [x, y]) === 'sol') out.push([x, y]);
  return out;
}
/** La berge du dehors, tout le long du côté où il nage. */
function bord(ctx: ContexteBoss): Case[] {
  const { circuit } = memoire(ctx), [sx, sy] = sens(ctx), [x, y] = ctx.boss.case!, out: Case[] = [];
  for (const c of circuit) {
    if (sx ? c[1] !== y : c[0] !== x) continue;
    for (let k = 1; k <= VAGUE.portee; k++) { const b: Case = [c[0] + sy * k, c[1] - sx * k]; if (terrainEn(ctx, b) === 'sol') out.push(b); }
  }
  return out;
}
function casesDe(ctx: ContexteBoss, id: string): Case[] {
  if (id === 'queue') return eventail(ctx, -1, QUEUE.portee);
  if (id === 'reflet') return eventail(ctx, 1, REFLET.portee);
  const dedans = ilot(ctx), dehors = bord(ctx), n = (cases: Case[]) => artisans(ctx).filter(a => contient(cases, a.case)).length;
  return n(dehors) > n(dedans) || !dedans.length ? dehors : dedans;
}
function preparerAttaques(ctx: ContexteBoss): void {
  const m = memoire(ctx);
  for (let i = 0; i < ctx.etat.boss!.phase; i++) {
    const a = PROGRAMME[m.etape]!;
    ctx.actions.annoncer({ id: a.id, texte: a.annonce, cases: casesDe(ctx, a.id), type: 'danger', dansTours: 1 });
    m.etape = (m.etape + 1) % PROGRAMME.length;
  }
}
function attaquer(ctx: ContexteBoss): void {
  const { actions, boss } = ctx, de = boss.case!, queue = annonceDue(ctx, 'queue'), vague = annonceDue(ctx, 'vague'), reflet = annonceDue(ctx, 'reflet');
  if (queue) {
    actions.effet('choc-queue', { de, vers: queue.cases, texte: 'Un, la queue !' });
    frapperCases(ctx, queue.cases, QUEUE.puissance, 'T', { raison: 'Coup de queue' });
  }
  if (vague) {
    actions.effet('vague-berge', { de, vers: vague.cases, texte: 'Deux, la vague !' });
    frapperCases(ctx, vague.cases, VAGUE.puissance, 'E', { raison: 'Vague' });
  }
  if (reflet) {
    actions.effet('lumiere-reflet', { de, vers: reflet.cases, texte: 'Trois, le reflet !' });
    for (const c of frapperCases(ctx, reflet.cases, REFLET.puissance, 'F', { raison: 'Ébloui' })) actions.etat(c.id, 'aveugle', 1);
  }
}

// ---------------------------------------------------------------------------------------------------------------------
// Le barrage et le court-circuit
// ---------------------------------------------------------------------------------------------------------------------

const enEau = (sort: SortDef, element: string): boolean => sort.element === element || sort.effets.some(b => b.element === element);
/** Parmi ces cases, celle du circuit qu'il atteindra la première (jamais la sienne). */
function devantLui(ctx: ContexteBoss, cases: readonly Case[]): Case | null {
  const { circuit } = memoire(ctx), i = rang(ctx);
  for (let k = 1; k < circuit.length; k++) { const c = circuit[(i + k) % circuit.length]!; if (contient(cases, c)) return c; }
  return null;
}
/** Pourquoi on ne peut pas rouler de barrage maintenant, ou null. */
function empeche(ctx: ContexteBoss): string | null {
  const m = memoire(ctx), n = m.patates - ctx.etat.manche;
  if (m.bloque) return 'Il est déjà coincé : frappe !';
  if (n > 0) return 'Plus de pommes de terre : encore ' + n + (n > 1 ? ' manches' : ' manche');
  return m.barrage && contient(route(ctx), m.barrage.case) ? 'Un barrage l\'attend déjà' : null;
}
function rouler(ctx: ContexteBoss, c: Case): void {
  const m = memoire(ctx), { actions } = ctx;
  if (m.barrage) actions.retirerCase(m.barrage.objet);
  m.barrage = { case: copieCase(c), objet: actions.poserCase(c, { aspect: 'tas-de-pommes-de-terre', texte: 'Un barrage de pommes de terre. Il coupe le courant, et le brochet s\'y coincera s\'il passe par là.', tours: 0 }) };
  actions.effet('terre-barrage', { vers: [c], texte: 'Et roulent les patates !' });
}
function coincer(ctx: ContexteBoss): void {
  const m = memoire(ctx), { actions, boss, etat } = ctx;
  m.bloque = true;
  if (++m.bloques >= BARRAGE.defi) defi(ctx, 'trois-barrages', true);
  actions.effet('boum-barrage', { de: boss.case!, vers: [m.barrage!.case], texte: 'Coincé dans les patates !' });
  // Déjà sonné à la manche d'avant : il reste coincé, mais il joue.
  if (m.perdu < etat.manche - 1) { actions.etat(boss.id, 'etourdi', 1); m.perdu = etat.manche; }
}
function decoincer(ctx: ContexteBoss): void {
  const m = memoire(ctx);
  ctx.actions.retirerCase(m.barrage!.objet);
  Object.assign(m, { bloque: false, barrage: null, patates: ctx.etat.manche + BARRAGE.attente });
  ctx.actions.effet('terre-degage', { vers: [ctx.boss.case!], texte: 'Il recrache une patate et repart.' });
}
function courtCircuit(ctx: ContexteBoss): void {
  const m = memoire(ctx), { actions, boss, etat } = ctx, manche = m.joue === etat.manche ? etat.manche + 1 : etat.manche;
  if (manche < m.perdu + 2 || aEtat(boss, 'etourdi')) return;
  m.perdu = manche;
  actions.effet('foudre-circuit', { vers: m.circuit, texte: 'Court-circuit !' });
  actions.etat(boss.id, 'etourdi', 1);
  for (const a of artisans(ctx)) if (contient(m.circuit, a.case)) actions.degats(a.id, SECOUSSE, 'C', { puissance: true, raison: 'Les pieds dans l\'eau' });
}

// ---------------------------------------------------------------------------------------------------------------------
// Ce que l'écran montre
// ---------------------------------------------------------------------------------------------------------------------

function montrer(ctx: ContexteBoss): void {
  const m = memoire(ctx), { actions, etat } = ctx, prevues = PROGRAMME.filter(a => etat.boss!.annonces.some(x => x.id === a.id)), manque = Math.max(0, m.patates - etat.manche);
  actions.jauge({
    id: 'programme', nom: 'Programme', valeur: m.etape + 1, max: PROGRAMME.length, couleur: OR,
    texte: 'La queue, la vague, le reflet, et on recommence. Ensuite viendra ' + PROGRAMME[m.etape]!.nom + '.'
  });
  actions.jauge({
    id: 'patates', nom: 'Pommes de terre', valeur: m.bloque ? 0 : BARRAGE.attente + 1 - manque, max: BARRAGE.attente + 1, couleur: TERRE,
    texte: m.bloque ? 'Il est coincé dedans.' : manque ? 'Elles remontent : patience.' : m.barrage ? 'Un barrage est posé : il coupe le courant.' : 'Au bord de l\'eau, devant lui, roule un barrage : il s\'y coincera.'
  });
  actions.consigne(m.bloque ? 'Coincé ! Il ne joue pas, et tous tes coups comptent double, même de face.'
    : prevues.length > 1 ? 'Deux coups à la fois : ' + prevues.map(a => a.nom).join(' et ') + '. Quitte tout ce qui clignote, et vise le dos.'
      : prevues[0]?.consigne ?? 'De face, rien ne le blesse. Passe derrière lui : de dos, tes coups comptent double.');
}

/** La case d'eau où cet artisan roulerait un barrage : la sienne ou une voisine, la première sur la route du brochet. */
const aBarrer = (ctx: ContexteBoss, a: Combattant): Case | null => (a.case ? devantLui(ctx, autour(ctx, a.case, 1, () => true)) : null);

export const brochetDore: MecaniqueBoss = {
  id: 'brochet-dore',
  preparer(ctx) {
    const m = memoire(ctx), { actions, boss } = ctx;
    m.circuit = creuser(ctx);
    for (const c of m.circuit) if (terrainEn(ctx, c) !== 'sol') actions.terrain(c, 'sol');
    actions.teleporter(boss.id, m.circuit[rang(ctx)]!);
    // Un objet par direction : l'écran peut y peindre les flèches du courant.
    for (const [nom, d] of POINTS) {
      const cases = m.circuit.filter((c, i) => { const s = suivante(m.circuit, i); return s[0] - c[0] === d[0] && s[1] - c[1] === d[1]; });
      if (cases.length) actions.poserCase(cases[0]!, { aspect: 'eau-du-circuit-' + nom, texte: 'Le circuit. Finis ton tour dans l\'eau, et le courant te pousse d\'une case. Un barrage le coupe ; un sort Éclair fait un court-circuit.', tours: 0, cases });
    }
    actions.etat(boss.id, 'plante', 0);
    redresser(ctx);
    defi(ctx, 'sans-courant', true);
    defi(ctx, 'trois-barrages', false);
    montrer(ctx);
  },
  debutManche(ctx) {
    const m = memoire(ctx);
    attaquer(ctx);
    if (!ctx.boss.vivant) return;
    if (m.bloque) decoincer(ctx);
    if (nager(ctx)) coincer(ctx); else preparerAttaques(ctx);
    montrer(ctx);
  },
  debutTour(ctx, c) { if (c.id === ctx.boss.id) memoire(ctx).joue = ctx.etat.manche; },
  finTour(ctx, c) {
    const m = memoire(ctx), i = m.circuit.findIndex(k => meme(k, c.case));
    // Il a tourné la tête pour frapper : il regarde de nouveau sa route.
    if (c.id === ctx.boss.id) redresser(ctx);
    if (c.genre !== 'artisan' || !c.vivant || i < 0 || m.barrage) return;
    const vers = suivante(m.circuit, i);
    if (!ctx.libre(vers)) return;
    ctx.actions.effet('courant', { de: c.case!, vers: [vers], texte: 'Le courant t\'emporte' });
    ctx.actions.deplacer(c.id, [vers]);
    defi(ctx, 'sans-courant', false);
  },
  modifierDegats(ctx, { cible, source, sort, valeur }) {
    if (cible.id !== ctx.boss.id || !sort || !source?.case) return valeur;
    if (memoire(ctx).bloque) return { valeur: valeur * DOS, raison: 'Coincé : coup double' };
    const c = cote(source.case, cible);
    return c === 'face' ? { valeur: 0, raison: 'Écailles d\'or : passe derrière' } : c === 'dos' ? { valeur: valeur * DOS, raison: 'De dos : coup double' } : valeur;
  },
  apresDegats(ctx, { cible }) {
    if (cible.id === ctx.boss.id && cible.vivant && part(cible) <= 0.5 && ctx.etat.boss!.phase < 2) ctx.actions.phase(2);
  },
  apresSort(ctx, { lanceur, sort, zone }) {
    const m = memoire(ctx);
    if (lanceur.camp !== 'artisans' || !ctx.boss.vivant) return;
    if (enEau(sort, 'C') && m.circuit.some(c => contient(zone, c))) courtCircuit(ctx);
    const ou = enEau(sort, 'T') && !empeche(ctx) ? devantLui(ctx, zone) : null;
    if (ou && (!m.barrage || contient(route(ctx), ou))) { rouler(ctx, ou); montrer(ctx); }
  },
  actionsJoueur(ctx, artisan) {
    const ou = aBarrer(ctx, artisan), raison = empeche(ctx) ?? (ou ? null : 'Approche-toi de l\'eau');
    return [{
      id: 'barrage', nom: 'Rouler un barrage', cm: BARRAGE.cm, disponible: !raison, ...(raison ? { raison } : {}),
      texte: ou && contient(route(ctx), ou) ? 'Il passera ici à la prochaine manche, et il s\'y coincera.' : 'Coupe le courant. Pour coincer le brochet, pose-le à quatre cases au plus devant lui.'
    }];
  },
  agir(ctx, artisan) {
    const ou = aBarrer(ctx, artisan), raison = empeche(ctx) ?? (ou ? null : 'Approche-toi de l\'eau');
    if (raison || !ou) return { ok: false, raison: raison ?? 'Approche-toi de l\'eau' };
    rouler(ctx, ou);
    montrer(ctx);
    return { ok: true, evenements: [] };
  },
  // Un sort Terroir sur sa route roule un barrage ; un sort Éclair n'importe où dans l'eau lui coûte son tour.
  attraits(ctx, _, sort) {
    const m = memoire(ctx), libre = !aEtat(ctx.boss, 'etourdi');
    return [
      ...(enEau(sort, 'T') && !empeche(ctx) ? route(ctx).map(c => ({ case: c, valeur: 3, une: true as const })) : []),
      ...(enEau(sort, 'C') && libre && (m.joue === ctx.etat.manche ? ctx.etat.manche + 1 : ctx.etat.manche) >= m.perdu + 2 ? m.circuit.map(c => ({ case: c, valeur: 3, une: true as const })) : [])
    ];
  },
  // Sur sa route, tout de suite ; ailleurs, avec les derniers CM : le courant est coupé, et le brochet finira bien par passer.
  conseilIA(ctx, artisan) {
    const ou = aBarrer(ctx, artisan);
    return ou && !empeche(ctx) && (contient(route(ctx), ou) || (!memoire(ctx).barrage && artisan.cm < 3)) ? 'barrage' : null;
  },
  demain(ctx) { const c = aNager(ctx).at(-1); return attendu(c, c && sens(ctx, c)); }
};
