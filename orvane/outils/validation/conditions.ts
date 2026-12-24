// Les conditions : ce qu'elles citent existe, et elles peuvent devenir vraies.
import type { Condition } from '../../src/types/contenu';
import { champ, niveauDeZone, ref, zoneAVenir, type Contexte } from './contenu';
import { suggestion, type Lieu } from './rapport';

type Atome = { c: Condition; vrai: boolean };

/** Toutes les façons de rendre une condition vraie (forme normale disjonctive, bornée). */
function facons(c: Condition, vrai = true): Atome[][] {
  if (c.type === 'non') return facons(c.condition, !vrai);
  if (c.type === 'et' || c.type === 'ou') {
    const l = c.conditions.map(k => facons(k, vrai));
    if ((c.type === 'ou') === vrai) return l.flat().slice(0, 64);
    return l.reduce<Atome[][]>((s, k) => s.flatMap(a => k.map(b => [...a, ...b])).slice(0, 64), [[]]);
  }
  return [[{ c, vrai }]];
}

/** Pourquoi cette façon-là est impossible, ou null. */
function contradiction(l: Atome[]): string | null {
  let min = 1, max = 200;
  const classes = new Set<string>(), quetes = new Map<string, string>(), heures: [number, number][] = [];
  const refusees = new Set<string>(), dits = new Map<string, boolean>();
  for (const { c, vrai } of l) {
    const cle = JSON.stringify(c), deja = dits.get(cle);
    if (deja !== undefined && deja !== vrai) return 'la même chose devrait être vraie et fausse à la fois';
    dits.set(cle, vrai);
    if (c.type === 'niveau') {
      if (vrai) { min = Math.max(min, c.min ?? 1); max = Math.min(max, c.max ?? 200); }
      else if (c.min !== undefined && c.max === undefined) max = Math.min(max, c.min - 1);
      else if (c.max !== undefined && c.min === undefined) min = Math.max(min, c.max + 1);
    }
    if (c.type === 'classe') { if (vrai) classes.add(c.classe); else refusees.add(c.classe); }
    if (c.type === 'quete' && vrai) {
      const deja = quetes.get(c.quete);
      if (deja && deja !== c.etat) return `la quête « ${c.quete} » devrait être « ${deja} » et « ${c.etat} » à la fois`;
      quetes.set(c.quete, c.etat);
    }
    if (c.type === 'heure' && vrai) heures.push([c.de, c.a]);
  }
  if (min > max) return `il faudrait un niveau d'au moins ${min} et d'au plus ${max}`;
  if (classes.size > 1) return `il faudrait être ${[...classes].join(' et ')} à la fois`;
  if ([...classes].some(k => refusees.has(k))) return 'il faudrait être et ne pas être de la même classe';
  const dans = ([de, a]: [number, number], h: number) => (de <= a ? h >= de && h < a : h >= de || h < a);
  if (heures.length > 1 && !Array.from({ length: 96 }, (_, i) => i / 4).some(h => heures.every(p => dans(p, h)))) return 'ces heures ne se croisent jamais';
  if (heures.some(([de, a]) => de === a)) return 'une plage d\'heures vide';
  return null;
}

/** Ce qu'une quête faite ou en cours dit d'autre : ses préalables ont été remplis. */
function deduire(x: Contexte, f: Atome[], vues = new Set<string>()): Atome[] {
  return f.flatMap(a => {
    const q = a.vrai && a.c.type === 'quete' && a.c.etat !== 'jamais' && !vues.has(a.c.quete) ? x.c.quetes.get(a.c.quete) : undefined;
    if (!q?.sain) return [a];
    const vu = new Set(vues).add(q.id);
    return [a, ...deduire(x, q.def.prealables.filter(p => p.type === 'quete' || p.type === 'classe').map(c => ({ c, vrai: true })), vu)];
  });
}
/** Combien de ces réponses se montrent ensemble, au plus : « trop tôt » et « d'accord » s'excluent, les cinq quêtes d'un maître se suivent. */
export function ensemble(x: Contexte, l: readonly { texte: string; condition?: Condition }[]): number {
  const toujours = new Set(l.filter(r => !r.condition).map(r => r.texte)), autres = l.filter(r => r.condition && !toujours.has(r.texte)).map(r => ({ texte: r.texte, facons: facons(r.condition!).map(f => deduire(x, f)) }));
  let mieux = 0;
  const essayer = (i: number, dits: Atome[], textes: ReadonlySet<string>): void => {
    if (textes.size + autres.length - i <= mieux) return;
    if (i === autres.length) { mieux = textes.size; return; }
    for (const f of autres[i]!.facons) { const tout = [...dits, ...f]; if (!contradiction(tout)) essayer(i + 1, tout, new Set(textes).add(autres[i]!.texte)); }
    essayer(i + 1, dits, textes);
  };
  essayer(0, [], new Set());
  return toujours.size + mieux;
}

/** Vérifie une condition ; renvoie le niveau à partir duquel elle peut être vraie (Infinity : jamais). */
export function satisfaire(x: Contexte, cond: Condition, l: Lieu): number {
  citer(x, cond, l);
  const essais = facons(cond).map(f => [contradiction(f), f] as const), bons = essais.filter(([pb]) => !pb);
  if (!bons.length) { x.r.faute('condition', l, `cette condition n'est jamais vraie : ${essais[0]?.[0] ?? 'elle est vide'}`, 'Corrige-la, ou retire-la.'); return Infinity; }
  return Math.min(...bons.map(([, f]) => Math.max(1, ...f.map(a => (a.vrai ? niveauAtome(x, a.c) : 1)))));
}
/** Le même niveau, sans rien signaler. */
export function niveauDeCondition(x: Contexte, cond: Condition | undefined): number {
  if (!cond) return 1;
  const bons = facons(cond).filter(f => !contradiction(f));
  return bons.length ? Math.min(...bons.map(f => Math.max(1, ...f.map(a => (a.vrai ? niveauAtome(x, a.c) : 1))))) : Infinity;
}
function niveauAtome(x: Contexte, c: Condition): number {
  if (c.type === 'niveau') return c.min ?? 1;
  if (c.type === 'metier') return c.niveau;
  if (c.type === 'quete' && c.etat !== 'jamais') return x.c.quetes.get(c.quete)?.def.niveau ?? 1;
  if (c.type === 'zone-liberee') { const d = [...x.c.donjons.values()].find(k => k.sain && k.def.zone === c.zone); return d?.def.niveau ?? niveauDeZone(x.c, c.zone); }
  if (c.type === 'four-allume') return niveauDeZone(x.c, c.zone);
  if (c.type === 'donjon') return x.c.donjons.get(c.donjon)?.def.niveau ?? 1;
  return 1;
}

function citer(x: Contexte, cond: Condition, l: Lieu): void {
  const { c, r } = x;
  if (cond.type === 'et' || cond.type === 'ou') cond.conditions.forEach((k, i) => citer(x, k, champ(l, `conditions[${i}]`)));
  else if (cond.type === 'non') citer(x, cond.condition, champ(l, 'condition'));
  else if (cond.type === 'niveau' && cond.min === undefined && cond.max === undefined) r.faute('condition', l, 'une condition de niveau sans min ni max', 'Écris "min" ou "max".');
  else if (cond.type === 'quete') {
    const q = ref(x, c.quetes, cond.quete, l, 'la quête');
    if (q?.sain && cond.etape !== undefined) {
      if (!q.def.etapes.some(e => e.id === cond.etape)) r.faute('condition', l, `la quête « ${q.id} » n'a pas d'étape « ${cond.etape} »`, `Étapes : ${q.def.etapes.map(e => e.id).join(', ')}.${suggestion(cond.etape, q.def.etapes.map(e => e.id))}`);
      if (cond.etat !== 'encours') r.faute('condition', l, `une étape ne se demande que si la quête est en cours (ici « ${cond.etat} »)`, 'Mets "etat": "encours".');
    }
  } else if (cond.type === 'objet') ref(x, c.objets, cond.objet, l, 'l\'objet');
  else if (cond.type === 'succes') ref(x, c.succes, cond.succes, l, 'le succès');
  else if (cond.type === 'donjon') ref(x, c.donjons, cond.donjon, l, 'le donjon');
  else if (cond.type === 'zone-liberee' || cond.type === 'four-allume') {
    if (c.zones.has(cond.zone) || (c.ordre.some(o => o.id === cond.zone) && !x.strict)) {
      const z = c.zones.get(cond.zone);
      if (z?.sain && cond.type === 'zone-liberee' && !z.def.donjons.length && z.id !== 'grand-etal') r.faute('condition', l, `« ${cond.zone} » n'a pas de donjon : elle ne sera jamais libérée`, 'Choisis une autre condition.');
    } else if (!zoneAVenir(c, cond.zone)) ref(x, c.zones, cond.zone, l, 'la zone');
  }
}
