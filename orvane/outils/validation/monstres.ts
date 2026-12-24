// Monstres, sbires, boss, et le grimoire des huit classes.
import { CLASSES } from '../../src/types/commun';
import type { Brique, MonstreDef, SortDef } from '../../src/types/contenu';
import { D } from '../courbes';
import { tousLesBossDe } from '../lib/casting';
import { champ, ref, verifierNiveau, victuaillesReference, type Contexte, type Entree } from './contenu';
import { mordantDe } from './monde';
import { parcourir, verifierGrimoireDeClasse, verifierSort } from './sorts';

/** Puissance d'un lancer sur une cible, conditions « si » comptées pour moitié. */
function puissanceDe(effets: Brique[], part = 1): number {
  return effets.reduce((s, b) => s + (b.type === 'degats' ? (b.puissance ?? 0) * part : b.type === 'si' ? puissanceDe(b.effets ?? [], part * 0.5) : 0), 0);
}
/** Le meilleur tour possible en dégâts (multiple de D), avec ses CM et ses limites de lancer : un sac à dos sur 12 CM au plus. */
export function puissanceParTour(m: Pick<MonstreDef, 'cm' | 'sorts' | 'multiplicateurs'>): number {
  const mieux = new Array<number>(Math.max(0, m.cm) + 1).fill(0);
  for (const s of m.sorts) {
    const p = puissanceDe(s.effets), fois = Math.min(s.relance ? 1 : 9, s.parTour || 9, s.parCible || 9);
    // Une relance ne sert qu'un tour sur (relance + 1) : on compte sa moyenne.
    const utile = s.relance ? p / Math.min(4, s.relance + 1) + p * 0.25 : p;
    for (let k = 0; k < fois && p > 0 && s.cm > 0; k++) for (let cm = m.cm; cm >= s.cm; cm--) mieux[cm] = Math.max(mieux[cm]!, mieux[cm - s.cm]! + utile);
  }
  return Math.max(0, ...mieux) * m.multiplicateurs.degats;
}

export function verifierMonstres(x: Contexte): void {
  const { c, r } = x, sorts = new Map<string, string>();
  const chercherSort = (s: SortDef, de: Entree<MonstreDef>, i: number) => {
    const deja = sorts.get(s.id);
    if (deja) r.faute('id-double', champ(de.lieu, `sorts[${i}].id`), `le sort « ${s.id} » existe déjà (${deja})`, 'Un identifiant par sort.');
    sorts.set(s.id, `${de.lieu.fichier}, ${de.id}`);
  };
  for (const e of [...c.monstres.values(), ...c.boss.values()]) if (e.sain) {
    const m = e.def as MonstreDef, l = e.lieu, boss = c.boss.has(e.id), sbire = m.zone === null;
    // Un invité appartient à la mécanique de son boss : un leurre sans CM ou un mouton qui ne vaut rien est voulu.
    const invite = !boss && !!m.zone && !!c.casting.get(m.zone)?.invites?.some(i => i.id === e.id);
    if (e.zone !== 'communs') {
      if (m.zone !== e.zone) r.faute('monstre', champ(l, 'zone'), `il dit vivre dans « ${m.zone} », mais sa fiche est dans « ${e.zone} »`, `Écris "zone": "${e.zone}".`);
      verifierNiveau(x, e.zone, m.niveaux[0], champ(l, 'niveaux'), boss ? 'boss' : 'monstre', boss ? 2 : 0);
      if (m.niveaux[1] !== m.niveaux[0]) verifierNiveau(x, e.zone, m.niveaux[1], champ(l, 'niveaux'), boss ? 'boss' : 'monstre', boss ? 2 : 0);
    } else if (!sbire) r.faute('monstre', champ(l, 'zone'), 'un sbire n\'a pas de zone', 'Écris "zone": null.');
    m.sorts.forEach((s, i) => {
      chercherSort(s, e as Entree<MonstreDef>, i);
      for (const p of verifierSort(s, 'monstre')) r.signaler(p.gravite, 'sort', champ(l, `sorts[${i}]${p.ou ? `.${p.ou}` : ''}`), p.message, p.correction);
      if (typeof s.id === 'string' && s.id.split('.')[0] !== m.id) r.faute('sort', champ(l, `sorts[${i}].id`), `« ${s.id} » n'est pas à son nom`, `Écris « ${m.id}.${s.id.split('.').slice(1).join('.')} ».`);
      if (s.cm > m.cm && !(invite && !m.cm)) r.faute('monstre', champ(l, `sorts[${i}].cm`), `« ${s.nom} » coûte ${s.cm} CM, il n'en a que ${m.cm}`, 'Baisse le coût, ou donne-lui plus de CM.');
      parcourir(s.effets, (b, ou) => { if (b?.type === 'invoque' && !(m.commis ?? 1)) r.faute('monstre', champ(l, `sorts[${i}].${ou}`), 'il invoque sans place de Commis', 'Mets "commis": 1 ou plus.'); });
    });
    if (e.def.sorts.some(s => !Array.isArray(s.effets))) continue;

    // Ce que valent ses multiplicateurs
    // Le mordant du pays se juge au simulateur : ici, on regarde la bête sans lui.
    const { victuailles: V, degats: G } = m.multiplicateurs, tour = puissanceParTour(m) / (boss || invite ? 1 : mordantDe(x, m)), attaque = m.sorts.some(s => puissanceDe(s.effets) > 0);
    const large = boss ? { v: [3, 14], t: [1.2, 12], xp: [4, 14] } : { v: [0.3, 2.5], t: [0.5, m.rare ? 4.2 : 3.4], xp: [0.4, m.rare ? 6 : 3.5] };
    const hors = (v: number, [bas, haut]: number[]): boolean => !invite && (v < bas! || v > haut!);
    if (hors(V, large.v)) r.avertir('monstre', champ(l, 'multiplicateurs.victuailles'), `${V} fois les Victuailles d'un monstre normal`, `D'ordinaire entre ${large.v[0]} et ${large.v[1]}${boss ? ' pour un boss (brigade de quatre)' : ''}.`);
    if (!attaque && !invite) r.avertir('monstre', champ(l, 'sorts'), 'il n\'a aucun coup', 'Même un soutien se défend : donne-lui une petite attaque.');
    else if (tour > large.t[1]! * 1.6) r.faute('monstre', champ(l, 'sorts'), `un tour peut enlever ${tour.toFixed(1)} coups de référence, soit ${part(tour, m)} des Victuailles`, 'Baisse les puissances ou le multiplicateur de dégâts : un monstre normal fait 2 coups par tour.');
    else if (hors(Math.max(tour, large.t[0]!), large.t)) r.avertir('monstre', champ(l, 'sorts'), `un tour peut enlever ${tour.toFixed(1)} coups de référence, soit ${part(tour, m)} des Victuailles`, 'Un monstre normal fait 2 coups par tour.');
    else if (hors(tour, large.t)) r.avertir('monstre', champ(l, 'sorts'), `il ne fait que ${tour.toFixed(1)} coup de référence par tour`, 'Vise au moins 0,5 pour un soutien, 2 pour un cogneur.');
    for (const k of ['xp', 'ble'] as const) if (hors(m[k], large.xp)) r.avertir('monstre', champ(l, k), `${m[k]} fois ${k === 'xp' ? 'l\'XP' : 'le Blé'} d'un monstre normal`, `D'ordinaire entre ${large.xp[0]} et ${large.xp[1]}.`);
    const faibles = Object.values(m.conservation).filter(v => (v ?? 0) < 0).length;
    if (!faibles && !boss && !invite) r.avertir('monstre', champ(l, 'conservation'), 'il ne craint aucun élément', 'Donne-lui un point faible (−15 à −30) : le joueur doit pouvoir choisir ses sorts.');
    if (m.comportement === 'immobile' && m.pas) r.avertir('monstre', champ(l, 'pas'), 'immobile, mais il a des Pas', 'Mets 0.');
    if (m.comportement !== 'immobile' && !m.pas) r.avertir('monstre', champ(l, 'pas'), 'sans aucun Pas, on peut le frapper de loin sans risque', 'Donne-lui 2 Pas, ou le comportement « immobile ».');
    if (m.comportement === 'invoque' && !m.sorts.some(s => s.effets.some(b => b.type === 'invoque'))) r.avertir('monstre', champ(l, 'comportement'), '« invoque » sans sort d\'invocation', 'Change de comportement, ou ajoute le sort.');

    // Butin
    if (!m.butin.length) r.avertir('monstre', champ(l, 'butin'), 'il ne laisse rien', 'Donne-lui au moins sa ressource (30 à 60 %).');
    const vus = new Set<string>();
    m.butin.forEach((b, i) => {
      const ou = champ(l, `butin[${i}]`), o = ref(x, c.objets, b.objet, champ(ou, 'objet'), 'l\'objet du butin');
      if (vus.has(b.objet)) r.faute('monstre', ou, `« ${b.objet} » est cité deux fois`, 'Une ligne par objet.');
      vus.add(b.objet);
      if (b.quete) ref(x, c.quetes, b.quete, champ(ou, 'quete'), 'la quête');
      if (o?.sain) {
        if (o.def.type === 'quete' && !b.quete) r.faute('monstre', ou, 'un objet de quête tombe tout le temps', `Ajoute "quete": l'identifiant de la quête.`);
        if (o.def.equipement && b.taux > 5 && !boss && !m.rare) r.avertir('monstre', ou, `un équipement à ${b.taux} %`, 'Entre 0,5 et 3 % sur un monstre ordinaire ; plus haut sur un rare ou un boss.');
      }
    });

    // Dessin : le casting fait foi
    const k = m.zone ? c.casting.get(m.zone) : undefined;
    const connus = k && [...(k.monstres ?? []), ...tousLesBossDe(k), ...(k.invites ?? []), ...(k.compagnon ? [k.compagnon] : [])].map(d => d.id);
    if (sbire ? m.dessin !== m.id : connus && !connus.includes(m.dessin) && !c.monstres.get(m.dessin)) {
      r.faute('dessin', champ(l, 'dessin'), `aucun dessin prévu pour « ${m.dessin} »`, sbire ? `Le dessin d'un sbire porte son nom : « ${m.id} ».` : `Dessins du casting : ${connus!.join(', ')}.`);
    }
  }
  for (const e of c.boss.values()) if (e.sain) {
    const b = e.def, l = e.lieu;
    if (b.role !== 'boss') r.faute('boss', champ(l, 'role'), `rôle « ${b.role} »`, 'Un boss a le rôle « boss ».');
    if (x.mecaniques.length && !x.mecaniques.includes(b.mecanique)) r.avertir('boss', champ(l, 'mecanique'), `la mécanique « ${b.mecanique} » n'est pas encore écrite`, 'En attendant src/combat/boss/, il se battra comme un monstre ordinaire.');
    if (b.defis.length !== 3) r.avertir('boss', champ(l, 'defis'), `${b.defis.length} défi(s)`, 'Trois défis par donjon (BIBLE §9).');
    const defis = new Set<string>();
    for (const d of b.defis) { if (defis.has(d.id)) r.faute('id-double', champ(l, 'defis'), `le défi « ${d.id} » est cité deux fois`, 'Un identifiant par défi.'); defis.add(d.id); }
    b.gardes.forEach((g, i) => {
      const ou = champ(l, `gardes[${i}]`), k = ref(x, c.monstres, g.monstre, ou, 'le garde');
      if (k?.sain && k.def.zone && k.def.zone !== b.zone) r.avertir('boss', ou, `« ${g.monstre} » vient d'une autre zone`, 'Prends un monstre de la zone, un invité ou un sbire.');
      if (g.n.some((n, j) => j && n < g.n[j - 1]!)) r.avertir('boss', champ(ou, 'n'), `gardes pour 1, 2, 3 et 4 artisans : ${g.n.join(', ')}`, 'Jamais moins de gardes quand la brigade grandit.');
    });
    for (let i = 0; i < 4; i++) { const n = b.gardes.reduce((s, g) => s + g.n[i]!, 1); if (n > 8) r.faute('boss', champ(l, 'gardes'), `${n} ennemis pour ${i + 1} artisan(s)`, 'Huit au plus, boss compris.'); }
    const affiches = tousLesBossDe(b.zone ? c.casting.get(b.zone) : undefined).map(k => k.id);
    if (affiches.length && !affiches.some(a => b.affiche === a || b.affiche === `${a}-affiche`)) r.faute('dessin', champ(l, 'affiche'), `affiche inconnue « ${b.affiche} »`, `Écris « ${affiches.includes(b.id) ? b.id : affiches[0]} ».`);
    if (![...c.donjons.values()].some(d => d.sain && d.def.boss === b.id) && b.zone !== 'grand-etal' && !b.secret) r.avertir('boss', l, 'aucun donjon ne mène à lui', 'Cite-le dans donjons.json.');
  }

  if (!c.grimoire.size) return;
  const ids = new Map<string, string>(), noms = new Map<string, string>();
  for (const k of CLASSES) {
    const g = c.grimoire.get(k);
    if (!g) { r.faute('grimoire', { zone: 'sorts', fichier: `sorts/${k}.json`, ou: '' }, 'le grimoire de cette classe manque', 'Relance « npx tsx outils/convertir-grimoire.ts ».'); continue; }
    if (g.paires.length !== 16) r.faute('grimoire', g.lieu, `${g.paires.length} emplacements`, 'Il en faut 16.');
    const tous: SortDef[] = [];
    g.paires.forEach((p, i) => {
      for (const [quoi, s] of [['base', p?.base], ['declinaison', p?.declinaison]] as const) {
        const l = champ(g.lieu, `[${i}].${quoi}`);
        for (const pb of verifierSort(s as SortDef, 'classe')) r.signaler(pb.gravite, 'grimoire', { ...l, ou: `${s?.id ?? l.ou}${pb.ou ? ` › ${pb.ou}` : ''}` }, pb.message, pb.correction);
        if (!s) continue;
        tous.push(s);
        if (ids.has(s.id)) r.faute('id-double', { ...l, ou: s.id }, `« ${s.id} » existe déjà dans ${ids.get(s.id)}`, 'Un identifiant par sort.');
        if (noms.has(s.nom)) r.avertir('grimoire', { ...l, ou: s.id }, `« ${s.nom} » est aussi le nom de ${noms.get(s.nom)}`, 'Un nom par sort.');
        ids.set(s.id, g.lieu.fichier); noms.set(s.nom, s.id);
      }
      if (p?.declinaison && p.base && p.declinaison.declinaisonDe !== p.base.id) r.faute('grimoire', { ...g.lieu, ou: p.declinaison.id }, 'sa déclinaison ne dit pas de quel sort elle vient', `Écris "declinaisonDe": "${p.base.id}".`);
    });
    if (tous.every(s => Array.isArray(s.effets))) for (const m of verifierGrimoireDeClasse(k, tous)) r.faute('grimoire', g.lieu, m, 'Voir le contrat des sorts, §4 (src/combat/CONTRAT.md).');
  }
}

/** Ce que pèse un tour de coups dans les Victuailles d'un artisan de référence. */
const part = (tour: number, m: MonstreDef): string => `${Math.round(100 * tour * D(m.niveaux[0]) / victuaillesReference(m.niveaux[0]))} %`;
