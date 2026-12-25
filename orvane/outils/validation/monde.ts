// Zones, cartes, passages, donjons : la bonne forme des pays, et le fait qu'on puisse aller partout.
import type { Bord } from '../../src/types/commun';
import type { CarteDef, MonstreDef, ZoneDef } from '../../src/types/contenu';
import { champ, ref, verifierNiveau, zoneAVenir, type CarteSituee, type Contexte } from './contenu';
import { satisfaire } from './conditions';
import type { Lieu } from './rapport';

const BORDS: readonly Bord[] = ['N', 'E', 'S', 'O'];
const OPPOSE: Record<Bord, Bord> = { N: 'S', S: 'N', E: 'O', O: 'E' };
const PAS: Record<Bord, [number, number]> = { N: [0, -1], S: [0, 1], E: [1, 0], O: [-1, 0] };

/** Poids d'un groupe pour un artisan seul : chaque monstre frappe jusqu'à ce que lui et ceux d'avant soient tombés (un monstre normal seul : 1). */
export function poidsDuGroupe(monstres: Pick<MonstreDef, 'multiplicateurs'>[]): number {
  const l = monstres.map(m => m.multiplicateurs).sort((a, b) => b.degats / b.victuailles - a.degats / a.victuailles);
  let v = 0, s = 0;
  for (const m of l) { v += m.victuailles; s += v * m.degats; }
  return s;
}
/** Le poids sans le mordant des pays (`ZoneDef.mordant`), qui se règle à part, au simulateur. */
export const mordantDe = (x: Contexte, m: Pick<MonstreDef, 'zone'>): number => { const z = m.zone ? x.c.zones.get(m.zone) : undefined; return (z?.sain && z.def.mordant) || 1; };
const poidsNu = (x: Contexte, l: MonstreDef[]): number => poidsDuGroupe(l.map(m => ({ multiplicateurs: { ...m.multiplicateurs, degats: m.multiplicateurs.degats / mordantDe(x, m) } })));
/** Au-delà, un groupe est fait pour une brigade. Réglé avec outils/simuler.ts. */
export const POIDS_SEUL = 4.2;
/** Ce qu'un artisan seul supporte à ce niveau : avant le niveau 20, un même poids lui coûte moins de Victuailles. */
const poidsSeul = (niveau: number): number => POIDS_SEUL + Math.min(1, Math.max(0, (20 - niveau) / 15));
/** Somme des Victuailles (en monstres normaux) qu'un artisan seul abat en six manches environ. Au début, les monstres tombent plus vite. */
export const soliditeSeul = (niveau: number): number => 1.9 + 0.6 * Math.min(1, Math.max(0, (20 - niveau) / 15)) - 0.4 * Math.min(1, Math.max(0, (niveau - 19) / 10));

export function verifierMonde(x: Contexte): void {
  const { c, r } = x;
  for (const e of c.zones.values()) if (e.sain) zone(x, e.def, e.lieu);
  donjons(x);
  joindre(x);
  if (c.ordre.length) for (const o of c.ordre) if (!c.zones.has(o.id) && x.strict) {
    r.faute('zone-absente', { zone: o.id, fichier: `zones/${o.id}/zone.json`, ou: '' }, `la zone « ${o.nom} » n'est pas écrite`, `Écris donnees/fiches/${o.id}.json (docs/CONTENU.md ; modèle : sables-d-olonne.json), puis « npm run monter ${o.id} ».`);
  }
}

function zone(x: Contexte, z: ZoneDef, l: Lieu): void {
  const { c, r } = x, o = c.ordre.find(k => k.id === z.id), k = c.casting.get(z.id);
  if (c.ordre.length && !o) r.faute('reference', champ(l, 'id'), `« ${z.id} » n'est pas dans l'ordre des zones`, 'Prends l\'identifiant de donnees/communs/zones-ordre.json.');
  if (o && JSON.stringify(o.niveaux) !== JSON.stringify(z.niveaux)) r.faute('niveau', champ(l, 'niveaux'), `niveaux ${JSON.stringify(z.niveaux)}, mais la BIBLE dit ${JSON.stringify(o.niveaux)}`, 'Recopie ceux de zones-ordre.json.');
  if (o && JSON.stringify(o.bloc) !== JSON.stringify(z.bloc)) r.faute('carte', champ(l, 'bloc'), `bloc ${JSON.stringify(z.bloc)}, mais la BIBLE dit ${JSON.stringify(o.bloc)}`, 'Recopie celui de zones-ordre.json.');

  // Cartes
  const places = new Map<string, string>(), roles = (role: CarteDef['role']) => z.cartes.filter(q => q.role === role);
  for (const q of z.cartes) {
    const ou = champ(l, `cartes › ${q.id}`);
    if (q.pos) {
      const cle = q.pos.join(',');
      if (places.has(cle)) r.faute('carte', ou, `à la même place que « ${places.get(cle)} » (${cle})`, 'Une seule carte par case du bloc 3 × 3.');
      places.set(cle, q.id);
      if (!z.bloc) r.avertir('carte', ou, 'une position dans une zone sans bloc', 'Mets pos null, et relie la carte par « sorties » ou un passage.');
    } else if (z.bloc && !['interieur', 'ile', 'salle', 'boss'].includes(q.role)) r.faute('carte', ou, 'cette carte n\'a pas de place dans le bloc 3 × 3', 'Donne-lui sa position [colonne, ligne].');
    if (q.role === 'village' && q.groupes && q.groupes.nombre[1] > 0) r.faute('carte', ou, 'des monstres dans le village', 'Le village est un lieu sûr : retire « groupes ».');
    const siens = q.groupes?.niveaux;
    if (siens && z.niveaux && (siens[0] < z.niveaux[0] || siens[1] > z.niveaux[1])) r.faute('niveau', champ(ou, 'groupes.niveaux'), `des groupes de niveau ${siens.join(' à ')} dans une zone ${z.niveaux.join(' à ')}`, 'Reste dans les niveaux de la zone.');
    if (q.role === 'salle' || q.role === 'boss') r.faute('carte', ou, 'une salle de donjon parmi les cartes de la zone', 'Décris-la dans donjons.json.');
    if (!q.texte) r.avertir('carte', ou, 'elle n\'a pas de phrase d\'arrivée', 'Ajoute « texte » (le casting en propose une).');
    q.recoltes?.forEach((p, i) => {
      ref(x, c.recoltes, p.ressource, champ(ou, `recoltes[${i}]`), 'la récolte');
    });
    for (const p of q.pnj ?? []) {
      const e = ref(x, c.pnj, p, champ(ou, 'pnj'), 'le PNJ');
      if (e?.sain && e.def.carte !== q.id) r.faute('carte', champ(ou, 'pnj'), `« ${p} » dit habiter « ${e.def.carte} »`, 'Mets la même carte des deux côtés.');
    }
    for (const p of q.passages ?? []) if (!z.passages.some(y => y.id === p) && ![...c.zones.values()].some(y => y.sain && y.def.passages.some(w => w.id === p))) r.faute('reference', champ(ou, 'passages'), `le passage « ${p} » n'existe pas`, 'Décris-le dans « passages » de la zone.');
    for (const b of BORDS) {
      const vers = q.sorties?.[b];
      if (typeof vers !== 'string') continue;
      const cible = ref(x, c.cartes, vers, champ(ou, `sorties.${b}`), 'la carte');
      const retour = cible?.def.sorties?.[OPPOSE[b]];
      if (cible && retour !== undefined && retour !== q.id) r.faute('carte', champ(ou, `sorties.${b}`), `on sort par ${b} vers « ${vers} », qui ne ramène pas ici`, `Mets "${OPPOSE[b]}": "${q.id}" dans ses sorties.`);
    }
    for (const [i, d] of (q.decorsFixes ?? []).entries()) decorConnu(x, z, d.id, champ(ou, `decorsFixes[${i}]`));
  }
  if (z.bloc) {
    for (let y = 0; y < 3; y++) for (let i = 0; i < 3; i++) if (!places.has(`${i},${y}`)) r.faute('carte', champ(l, 'cartes'), `rien en [${i}, ${y}]`, 'Une zone de surface remplit ses neuf places.');
  }
  if (z.niveaux) {
    for (const [role, n] of [['village', 1], ['entree-donjon', 1], ['remarquable', 1]] as const) if (roles(role).length < n) r.faute('carte', champ(l, 'cartes'), `aucune carte « ${role} »`, 'Une zone a un village, une entrée de donjon et une carte remarquable (BIBLE §4.4).');
    if (roles('village').length > 1) r.avertir('carte', champ(l, 'cartes'), `${roles('village').length} villages`, 'Un seul village par zone, avec son Four banal.');
  }

  // Biome
  const { biome } = z;
  for (const s of [biome.sols.base, ...biome.sols.secondaires, biome.sols.chemin, biome.sols.eau, biome.sols.pont]) if (s && k?.sols && !k.sols.some(d => d.id === s) && !x.dessinsCommuns.has(s) && !/^(sol|eau|chemin|commun)-/.test(s)) r.avertir('dessin', champ(l, 'biome.sols'), `aucune matière prévue pour le sol « ${s} »`, `Sols du casting : ${k.sols.map(d => d.id).join(', ')}.`);
  for (const [i, d] of biome.decors.entries()) decorConnu(x, z, d.id, champ(l, `biome.decors[${i}]`));
  if (k?.decors) for (const d of k.decors) if (!biome.decors.some(b => b.id === d.id) && !z.cartes.some(q => q.decorsFixes?.some(f => f.id === d.id))) r.avertir('dessin', champ(l, 'biome.decors'), `le décor « ${d.id} » ne sert nulle part`, 'Ajoute-le : il sera peint.');

  // Monstres et groupes
  const zoneMonstres = [...z.monstres, ...z.rares];
  zoneMonstres.forEach((id, i) => {
    const rare = i >= z.monstres.length, ou = champ(l, rare ? 'rares' : 'monstres'), m = ref(x, c.monstres, id, ou, 'le monstre');
    if (!m?.sain) return;
    if (m.def.zone !== z.id) r.faute('monstre', ou, `« ${id} » n'est pas de cette zone`, m.def.zone ? `Sa fiche est dans « ${m.def.zone} ».` : 'Les sbires ne se promènent pas dans la zone : garde-les pour le donjon et les cartes envahies.');
    if (rare !== !!m.def.rare) r.faute('monstre', ou, rare ? `« ${id} » n'est pas marqué rare` : `« ${id} » est rare`, rare ? 'Ajoute "rare": true dans sa fiche.' : 'Range-le dans « rares ».');
    if (rare && !m.def.recherche) r.faute('monstre', ou, `« ${id} » n'a pas d'affiche`, 'Ajoute « recherche » dans sa fiche : ce qu\'on lui reproche, pour les Mises à prix (« Pour larmes en bande organisée. »).');
    if (!rare && m.def.recherche) r.avertir('monstre', ou, `« ${id} » a une affiche et ne sera jamais mis à prix`, 'Seuls les monstres rares ont « recherche ».');
  });
  for (const e of c.monstres.values()) if (e.sain && e.def.zone === z.id && !zoneMonstres.includes(e.id) && !sertAilleurs(x, e.id)) r.avertir('monstre', e.lieu, 'on ne le rencontre nulle part', 'Ajoute-le à « monstres » (ou « rares ») de zone.json et à un groupe.');
  const leger = poidsSeul(z.niveaux ? (z.niveaux[0] + z.niveaux[1]) / 2 : 1);
  z.groupes.forEach((g, i) => {
    const ou = champ(l, `groupes[${i}]`);
    for (const id of g.composition) if (!z.monstres.includes(id)) r.faute('monstre', ou, `« ${id} » n'est pas un monstre ordinaire de la zone`, z.rares.includes(id) ? 'Le rare vient tout seul, à la place d\'un groupe.' : 'Prends les identifiants de « monstres ».');
    const fiches = g.composition.map(id => c.monstres.get(id)).filter(m => m?.sain).map(m => m!.def), poids = poidsNu(x, fiches);
    if (fiches.length === g.composition.length && !g.brigadeMin && poids > leger) r.avertir('monstre', ou, `trop fort pour un artisan seul (poids ${poids.toFixed(1)}, ${leger.toFixed(1)} au plus)`, 'Retire un monstre, ou ajoute "brigadeMin": 2.');
  });
  if (z.niveaux) for (const id of z.monstres) if (!z.groupes.some(g => g.composition.includes(id))) r.avertir('monstre', champ(l, 'groupes'), `« ${id} » n'est dans aucun groupe`, 'Ajoute-le à une composition.');
  if (z.niveaux && !z.groupes.some(g => !g.brigadeMin)) r.faute('monstre', champ(l, 'groupes'), 'aucun groupe pour un artisan seul', 'Écris au moins trois compositions sans « brigadeMin ».');
  z.recoltes.forEach((p, i) => { ref(x, c.recoltes, p.ressource, champ(l, `recoltes[${i}]`), 'la récolte'); });
  z.donjons.forEach((d, i) => { const e = ref(x, c.donjons, d, champ(l, `donjons[${i}]`), 'le donjon'); if (e?.sain && e.def.zone !== z.id) r.faute('reference', champ(l, `donjons[${i}]`), `« ${d} » est dans « ${e.def.zone} »`, 'Corrige la zone du donjon.'); });
  const ids = new Set<string>();
  z.passages.forEach((p, i) => {
    const ou = champ(l, `passages › ${p.id || i}`);
    if (ids.has(p.id)) r.faute('id-double', ou, `le passage « ${p.id} » est cité deux fois`, 'Un identifiant par passage.');
    ids.add(p.id);
    ref(x, c.cartes, p.carte, champ(ou, 'carte'), 'la carte'); ref(x, c.cartes, p.vers, champ(ou, 'vers'), 'la carte');
    if (p.condition) satisfaire(x, p.condition, champ(ou, 'condition'));
  });
}

function decorConnu(x: Contexte, z: ZoneDef, id: string, l: Lieu): void {
  const k = x.c.casting.get(z.id);
  if (!k?.decors || k.decors.some(d => d.id === id) || x.dessinsCommuns.has(id)) return;
  x.r.avertir('dessin', l, `aucun dessin prévu pour le décor « ${id} »`, `Décors du casting : ${k.decors.map(d => d.id).join(', ')}.`);
}
/** Dans le donjon, en garde, dans un dialogue ; ou invité du casting, que son boss appelle. */
const sertAilleurs = (x: Contexte, id: string): boolean =>
  [...x.c.casting.values()].some(k => k.invites?.some(i => i.id === id)) || [...x.c.donjons.values()].some(d => d.sain && d.def.salles.some(s => s.groupes.some(g => g.includes(id)))) || [...x.c.boss.values()].some(b => b.sain && (b.def.gardes.some(g => g.monstre === id) || b.id === id))
  || [...x.c.dialogues.values()].some(d => d.sain && d.def.noeuds.some(n => n.reponses.some(q => q.actions?.some(a => a.type === 'combat' && a.groupe.includes(id)))));

function donjons(x: Contexte): void {
  const { c, r } = x;
  for (const e of c.donjons.values()) if (e.sain) {
    const d = e.def, l = e.lieu;
    if (d.zone !== e.zone) r.faute('reference', champ(l, 'zone'), `zone « ${d.zone} », mais le fichier est dans « ${e.zone} »`, `Écris « ${e.zone} ».`);
    verifierNiveau(x, e.zone, d.niveau, champ(l, 'niveau'), 'donjon', 2);
    const z = c.zones.get(d.zone);
    if (z?.sain && !z.def.donjons.includes(d.id)) r.faute('reference', l, 'la zone ne cite pas ce donjon', `Ajoute « ${d.id} » à « donjons » de zone.json.`);
    const cle = ref(x, c.objets, d.cle, champ(l, 'cle'), 'la clé');
    if (cle?.sain && cle.def.type !== 'cle') r.faute('reference', champ(l, 'cle'), `« ${d.cle} » est de type « ${cle.def.type} »`, 'La clé d\'un donjon a le type « cle ».');
    const porte = ref(x, c.cartes, d.porte.carte, champ(l, 'porte.carte'), 'la carte de la porte');
    if (porte && !['entree-donjon', 'village', 'remarquable'].includes(porte.def.role)) r.avertir('carte', champ(l, 'porte.carte'), `la porte est sur une carte « ${porte.def.role} »`, 'Mets-la sur la carte « entree-donjon ».');
    if (porte && ![...c.pnj.values()].some(p => p.sain && p.def.role === 'donjon' && p.def.carte === d.porte.carte)) r.avertir('carte', champ(l, 'porte.carte'), 'pas de gardien devant la porte', 'Un PNJ de rôle « donjon » vend la clé et explique la règle.');
    if (d.salles.length !== 3) r.avertir('carte', champ(l, 'salles'), `${d.salles.length} salle(s)`, 'Trois salles, puis celle du boss (BIBLE §9).');
    let sbires = 0;
    d.salles.forEach((s, i) => {
      const ou = champ(l, `salles[${i}]`);
      if (s.carte.role !== 'salle') r.faute('carte', ou, `rôle « ${s.carte.role} »`, 'Écris "role": "salle".');
      s.groupes.forEach((g, n) => {
        for (const id of g) { const m = ref(x, c.monstres, id, champ(ou, `groupes[${n}]`), 'le monstre'); if (m?.sain && m.def.zone === null) sbires++; }
        if (n && g.length < s.groupes[n - 1]!.length) r.avertir('monstre', champ(ou, `groupes[${n}]`), `moins de monstres pour ${n + 1} artisans que pour ${n}`, 'Les quatre listes vont d\'un artisan à quatre, de plus en plus fortes.');
      });
      const seul = s.groupes[0]!.map(id => c.monstres.get(id)).filter(m => m?.sain).map(m => m!.def), poids = poidsNu(x, seul), limite = poidsSeul(d.niveau) * 1.15;
      if (poids > limite) r.avertir('monstre', champ(ou, 'groupes[0]'), `trop fort pour un artisan seul (poids ${poids.toFixed(1)}, ${limite.toFixed(1)} au plus)`, 'La première liste est pour un artisan seul, qui ne se repose pas entre les salles.');
    });
    if (d.salles.length && !sbires) r.avertir('monstre', champ(l, 'salles'), 'aucun sbire d\'enseigne', 'Le donjon est chez l\'ennemi : mêle des sbires (donnees/communs/sbires.json) aux bêtes du pays.');
    if (d.sallesBoss.role !== 'boss') r.faute('carte', champ(l, 'sallesBoss'), `rôle « ${d.sallesBoss.role} »`, 'Écris "role": "boss".');
    const b = ref(x, c.boss, d.boss, champ(l, 'boss'), 'le boss');
    if (b?.sain && Math.abs(b.def.niveaux[1] - d.niveau) > 2) r.avertir('niveau', champ(l, 'niveau'), `donjon de niveau ${d.niveau}, boss de niveau ${b.def.niveaux[1]}`, 'Donne-leur le même niveau.');
    d.premierPassage.objets?.forEach((q, i) => { ref(x, c.objets, q.objet, champ(l, `premierPassage.objets[${i}]`), 'la récompense'); });
    if (d.premierPassage.feve) ref(x, c.objets, d.premierPassage.feve, champ(l, 'premierPassage.feve'), 'la Fève');
  }
}

/** Relie les cartes comme src/monde/graphe.ts : sorties forcées, bords voisins, passages. */
function joindre(x: Contexte): void {
  const { c, r } = x, place = new Map<string, string>(), coord = new Map<string, [number, number]>();
  const cartes = [...c.cartes.values()].filter(k => !k.donjon && c.zones.get(k.zoneId)?.sain);
  for (const k of cartes) {
    const bloc = c.zones.get(k.zoneId)!.def.bloc;
    if (!bloc || !k.def.pos) continue;
    const p: [number, number] = [3 * bloc[0] + k.def.pos[0] - 1, 3 * bloc[1] + k.def.pos[1] - 1];
    coord.set(k.id, p); if (!place.has(p.join(','))) place.set(p.join(','), k.id);
  }
  const mer = (k: CarteSituee) => { const z = c.zones.get(k.zoneId)!.def; return z.biome.style === 'abysses' || /(^|-)mer(-|$)/.test(z.id); };
  const liens = new Map<string, Set<string>>(cartes.map(k => [k.id, new Set<string>()]));
  const lier = (a: string, b: string, sensUnique = false) => { liens.get(a)?.add(b); if (!sensUnique) liens.get(b)?.add(a); };
  let dehors = new Map<string, boolean>();
  const dehorsDe = (zone: string) => { dehors.set(zone, true); };
  for (const k of cartes) for (const b of BORDS) {
    const force = k.def.sorties?.[b];
    if (force === null) continue;
    if (typeof force === 'string') { if (c.cartes.has(force)) { lier(k.id, force); if (c.cartes.get(force)!.zoneId !== k.zoneId) dehorsDe(k.zoneId); } else if (zoneAVenir(c, force)) dehorsDe(k.zoneId); continue; }
    const p = coord.get(k.id);
    if (!p) continue;
    const cle = [p[0] + PAS[b][0], p[1] + PAS[b][1]], v = place.get(cle.join(',')), m = v ? c.cartes.get(v) : undefined;
    if (!m) {
      // Le voisin est une zone prévue mais pas encore écrite : la sortie s'ouvrira avec elle.
      const bx = Math.round(cle[0]! / 3), by = Math.round(cle[1]! / 3);
      if (!mer(k) && c.ordre.some(o => o.bloc?.[0] === bx && o.bloc[1] === by && !c.zones.has(o.id))) dehorsDe(k.zoneId);
      continue;
    }
    const retour = m.def.sorties?.[OPPOSE[b]];
    if (retour === null || (typeof retour === 'string' && retour !== k.id)) continue;
    if (m.zoneId !== k.zoneId && (mer(m) || mer(k))) continue;
    lier(k.id, m.id);
    if (m.zoneId !== k.zoneId) { dehorsDe(k.zoneId); dehorsDe(m.zoneId); }
  }
  for (const z of c.zones.values()) if (z.sain) for (const p of z.def.passages) {
    const a = c.cartes.get(p.carte), b = c.cartes.get(p.vers);
    if (a && b) { lier(a.id, b.id, p.sensUnique); if (a.zoneId !== b.zoneId) { dehorsDe(a.zoneId); dehorsDe(b.zoneId); } }
    else if (zoneAVenir(c, a ? p.vers : p.carte)) dehorsDe(a?.zoneId ?? b?.zoneId ?? z.id);
  }
  for (const d of c.dialogues.values()) if (d.sain) for (const n of d.def.noeuds) for (const q of n.reponses) for (const a of q.actions ?? []) {
    if (a.type !== 'voyager') continue;
    for (const p of c.pnj.values()) if (p.sain && p.def.dialogue === d.id && c.cartes.has(p.def.carte)) {
      if (c.cartes.has(a.carte)) lier(p.def.carte, a.carte, true);
      const la = c.cartes.get(a.carte)?.zoneId ?? zoneAVenir(c, a.carte), ici = c.cartes.get(p.def.carte)!.zoneId;
      if (la && la !== ici) dehorsDe(ici);
    }
  }

  const atteindre = (depart: string, dans?: string): Set<string> => {
    const vus = new Set([depart]), file = [depart];
    while (file.length) for (const v of liens.get(file.pop()!) ?? []) if (!vus.has(v) && (!dans || c.cartes.get(v)!.zoneId === dans)) { vus.add(v); file.push(v); }
    return vus;
  };
  for (const z of c.zones.values()) if (z.sain) {
    const village = z.def.cartes.find(k => k.role === 'village') ?? z.def.cartes[0]!, vus = atteindre(village.id);
    for (const k of z.def.cartes) if (!vus.has(k.id)) r.faute('carte', champ(z.lieu, `cartes › ${k.id}`), 'on ne peut pas y aller depuis le village', 'Ouvre un bord (« sorties ») ou ajoute un passage.');
    if (!dehors.get(z.id) && c.ordre.length > 1) r.faute('zone-isolee', z.lieu, 'aucun chemin ne mène à cette zone', 'Ouvre un bord vers une zone voisine, ou ajoute un passage (barque, cloche, escalier…).');
  }
  const depart = c.zones.get('astrelier') ?? c.zones.get('grand-etal');
  if (!depart?.sain || c.ordre.some(o => !c.zones.has(o.id))) return;
  const vus = atteindre((depart.def.cartes.find(k => k.role === 'village') ?? depart.def.cartes[0]!).id);
  for (const z of c.zones.values()) if (z.sain && !z.def.cartes.some(k => vus.has(k.id))) r.faute('zone-isolee', z.lieu, 'on ne peut pas y arriver depuis l\'Astrelier', 'Relie-la à une zone déjà accessible.');
  dehors = new Map();
}
