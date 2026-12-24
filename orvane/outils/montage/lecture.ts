// Relire une zone montée comme on lit une histoire : « npm run monter -- <zone> --lire ». Rien n'est écrit : c'est pour l'auteur.
import type { BossDef, Brique, Condition, DialogueDef, DonjonDef, MonstreDef, ObjetDef, PanoplieDef, PnjDef, QueteDef, RecetteDef, SortDef, SuccesDef, ZoneDef } from '../../src/types/contenu';
import { D, H } from '../courbes';

export const RUBRIQUES = ['zone', 'monstres', 'boss', 'objets', 'recettes', 'quetes', 'dialogues', 'succes'] as const;
export type Rubrique = (typeof RUBRIQUES)[number];

const mots = (o: object): string => Object.entries(o).filter(([k]) => k !== 'type').map(([, v]) => (typeof v === 'object' ? JSON.stringify(v) : String(v))).join(' ');
const condition = (c: Condition | undefined): string => {
  if (!c) return '';
  if (c.type === 'et' || c.type === 'ou') return `(${c.conditions.map(condition).join(c.type === 'et' ? ' et ' : ' ou ')})`;
  return c.type === 'non' ? `pas ${condition(c.condition)}` : `${c.type} ${mots(c)}`;
};
const zone = (z: SortDef['zone']): string => (z.forme === 'case' ? '' : ` en ${z.forme}${z.taille ? ` ${z.taille}` : ''}${z.tailleMin ? ' (sauf au centre)' : ''}`);

/** Ce qu'une brique fait, en mots et en chiffres au niveau donné (`coup` : un coup de référence de ce monstre). */
function effet(b: Brique, coup: number): string {
  const v = b.puissance === undefined ? '' : ` ${Math.max(1, Math.round(b.puissance * coup))}`, dans = (l: Brique[] | undefined) => (l ?? []).map(x => effet(x, coup)).join(' + ');
  switch (b.type) {
    case 'degats': return `dégâts${v}`;
    case 'soin': return `soigne${v}`;
    case 'bouclier': return `bouclier${v} (${b.tours} t.)`;
    case 'etat': return `${b.etat}${v}${b.valeur ? ` ${b.valeur}` : ''} (${b.tours} t.)`;
    case 'bonus': return `${b.valeur! > 0 ? '+' : ''}${b.valeur} ${b.carac} ${b.qui ?? ''} (${b.tours} t.)`;
    case 'pose': return `pose ${b.quoi}${b.zone ? zone(b.zone) : ''} ${b.declenche ?? ''} (${b.tours} t.) : ${dans(b.effets)}`;
    case 'si': return `si ${b.condition} : ${dans(b.effets)}`;
    case 'invoque': return `invoque « ${b.commis?.nom} » (${b.commis?.sorts.map(s => `${s.nom} : ${s.effets.map(x => effet(x, coup)).join(' + ')}`).join(' ; ')})`;
    default: return `${b.type} ${mots(b)}`.trim();
  }
}
function sort(s: SortDef, coup: number): string {
  const portee = s.rayon.max ? `${s.rayon.min === s.rayon.max ? s.rayon.max : `${s.rayon.min}-${s.rayon.max}`}${s.lancer === 'libre' ? '' : ` ${s.lancer}`}${s.vue ? '' : ' sans vue'}` : 'sur soi';
  return `  - ${s.nom} [${s.cm} CM, ${portee}${zone(s.zone)}${s.relance ? `, tous les ${s.relance} tours` : `, ${s.parTour} par tour`}] ${s.effets.map(b => effet(b, coup)).join(' + ')}\n      ${s.texte ?? ''}`;
}
function creature(m: MonstreDef | BossDef): string[] {
  const L = m.niveaux[0], coup = D(L) * m.multiplicateurs.degats;
  return [
    `\n${m.nom} (${m.id}) : ${m.role}, ${m.comportement}${'rare' in m && m.rare ? ', rare' : ''}. Au niveau ${L} : ${Math.round(H(L) * m.multiplicateurs.victuailles)} Victuailles (victuailles ${m.multiplicateurs.victuailles}, degats ${m.multiplicateurs.degats}), ${m.cm} CM, ${m.pas} Pas. Conservation ${Object.entries(m.conservation).map(([e, v]) => `${e} ${v}`).join(', ')}.`,
    `  ${m.texte}`, ...(m.repliques ?? []).map(t => `  — ${t}`), ...m.sorts.map(s => sort(s, coup)), `  Butin : ${m.butin.map(b => `${b.objet} ${b.taux} %${b.quete ? ` (quête ${b.quete})` : ''}`).join(', ')}.`
  ];
}

export function lireZone(fichiers: ReadonlyMap<string, unknown>, voulues: readonly Rubrique[] = RUBRIQUES): string {
  const liste = <T>(n: string): T[] => (fichiers.get(`${n}.json`) as T[] | undefined) ?? [], z = fichiers.get('zone.json') as ZoneDef, l: string[] = [];
  const rubrique = (r: Rubrique, titre: string, lignes: () => string[]) => { if (voulues.includes(r)) l.push(`\n===== ${titre} =====`, ...lignes()); };
  rubrique('zone', z.nom.toUpperCase(), () => [
    z.sousTitre, `Arrivée : ${z.texteArrivee}`, ...(z.texteLiberee ? [`Libérée : ${z.texteLiberee}`] : []), ...z.cartes.map(c => `  ${c.id} ${c.pos ?? ''} ${c.role} : ${c.nom}. ${c.texte ?? ''}`), ...z.passages.map(p => `  Passage ${p.moyen} : ${p.carte} → ${p.vers} « ${p.texte} »`),
    ...z.groupes.map(g => `  Groupe (poids ${g.poids}${g.brigadeMin ? `, dès ${g.brigadeMin} artisans` : ''}) : ${g.composition.join(' + ')}`)
  ]);
  rubrique('monstres', 'MONSTRES', () => liste<MonstreDef>('monstres').flatMap(creature));
  rubrique('boss', 'BOSS ET DONJON', () => [
    ...liste<BossDef>('boss').flatMap(b => [...creature(b), `  Gardes : ${b.gardes.map(g => `${g.monstre} ${g.n.join('/')}`).join(', ')}.`, ...b.phases.map(p => `  Phase « ${p.nom} » — ${p.annonce} ${p.texte}`), ...b.conseils.map(t => `  Conseil : ${t}`), ...b.defis.map(d => `  Défi « ${d.nom} » : ${d.texte} (${mots(d.condition)})`)]),
    ...liste<DonjonDef>('donjons').flatMap(d => [`\n${d.nom}, niveau ${d.niveau}, clé ${d.cle}, porte ${d.porte.carte}. ${d.texte}`, ...d.salles.map(s => `  ${s.carte.nom} : ${s.carte.texte ?? ''}\n      ${s.groupes.map(g => g.join(' + ')).join('\n      ')}`)])
  ]);
  rubrique('objets', 'OBJETS', () => [
    ...liste<ObjetDef>('objets').map(o => {
      const e = o.equipement, quoi = e ? `${e.emplacement} ${[...Object.entries(e.stats).map(([c, v]) => `${c} ${v![0]}-${v![1]}`), ...(e.sorts ?? []).map(s => `change ${mots(s)}`), ...(e.outil?.suitLaMain ? ['suit la main'] : [])].join(', ')}` : o.consommable ? o.consommable.effets.map(mots).join(', ') : o.type;
      return `  ${o.nom} (niv. ${o.niveau}, ${o.prix} Blé ; ${quoi}) : ${o.texte}`;
    }),
    ...liste<PanoplieDef>('panoplies').map(p => `  ${p.nom} : ${Object.entries(p.bonus).map(([n, b]) => `${n} pièces ${Object.entries(b).map(([c, v]) => `${c} ${v}`).join(', ')}`).join(' ; ')}`)
  ]);
  rubrique('recettes', 'RECETTES', () => liste<RecetteDef>('recettes').map(r => `  ${r.objet}${(r.quantite ?? 1) > 1 ? ` × ${r.quantite}` : ''} (${r.metier} ${r.niveau}) : ${r.ingredients.map(i => `${i.n} ${i.objet}`).join(', ')}`));
  rubrique('quetes', 'QUÊTES', () => liste<QueteDef>('quetes').flatMap(q => [
    `\n« ${q.nom} » (${q.type}, niveau ${q.niveau}, donnée par ${q.donneur}). ${q.resume}`, ...q.etapes.map(e => `  ${e.id}. ${e.texte} [${e.objectifs.map(o => `${o.type} ${mots(o)}`).join(' ; ')}]`), `  Récompense : ${JSON.stringify(q.recompenses)}`
  ]));
  rubrique('dialogues', 'DIALOGUES', () => [
    ...liste<PnjDef>('pnj').map(p => `  ${p.nom}${p.titre ? `, ${p.titre}` : ''} : ${p.carte}${p.condition ? ` si ${condition(p.condition)}` : ''}`),
    ...liste<DialogueDef>('dialogues').flatMap(d => [
      `\n--- ${d.id} (commence par ${d.entrees.map(e => `${e.noeud}${e.condition ? ` si ${condition(e.condition)}` : ''}`).join(', sinon ')})`,
      ...d.noeuds.flatMap(n => [`[${n.id}] ${n.texte}`, ...n.reponses.map(r => `    > ${r.texte}${r.vers ? ` → ${r.vers}` : ''}${r.actions ? ` {${r.actions.map(x => `${x.type} ${mots(x)}`.trim()).join(' ; ')}}` : ''}${r.condition ? ` si ${condition(r.condition)}` : ''}`)])
    ])
  ]);
  rubrique('succes', 'SUCCÈS', () => liste<SuccesDef>('succes').map(s => `  ${s.nom} : ${s.texte} (${s.points} points)`));
  return l.join('\n');
}
