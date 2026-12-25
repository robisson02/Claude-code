// La zone elle-même : biome, cartes, liaisons, donjons, succès.
import { creerAlea } from '../../src/noyau/alea';
import type { Bord, Plage } from '../../src/types/commun';
import type { BiomeDef, CarteDef, DonjonDef, MonstreDef, PassageDef, SuccesDef, TypeMeteo, ZoneDef } from '../../src/types/contenu';
import { BLE } from '../courbes';
import { MOYENS } from '../lib/catalogue';
import { insecables } from '../lib/textes';
import { poidsDuGroupe, POIDS_SEUL } from '../validation/monde';
import { dansLaPhrase, idCarte, idMonstre, lireCondition, type Atelier } from './atelier';
import { parmi } from './carnet';
import { composerGroupes, composerSalles } from './creatures';
import { feveDe } from './feves';
import type { FicheDonjon } from './fiche';

/** Matière des bords et des falaises, selon le style des cartes. */
const FLANCS: Record<string, string> = {
  champs: 'terre', landes: 'terre', foret: 'terre', lac: 'terre', savane: 'terre', steppe: 'terre', montagne: 'ardoise', abysses: 'ardoise', caves: 'ardoise', neige: 'glace', marais: 'boue', mangrove: 'boue',
  ville: 'briques', fournil: 'briques', route: 'beton', friches: 'beton', beton: 'beton'
};
const MATIERES = ['herbe', 'paille', 'terre', 'boue', 'sable', 'mousse', 'feuilles', 'neige', 'glace', 'craquele', 'paves', 'dalles', 'planches', 'plancher', 'tomettes', 'damier', 'briques', 'ardoise', 'beton', 'acier', 'foin', 'creme'];
/** Densités par usage, dans l'ordre du casting : le premier décor d'un usage est le plus fréquent. */
const DENSITES: Record<string, number[]> = { obstacle: [1, 0.7, 0.5], ambiance: [0.8, 0.5], village: [1, 0.6], donjon: [1], remarquable: [1] };
/** Zones sans place sur la grande carte : ce qu'il y a au-dessus d'elles. */
const PARENTS: Record<string, string> = { patacombes: 'grand-etal', 'grand-fournil': 'massif-centrale' };
const SONS = ['astrelier', 'grand-etal', 'pays-paisible', 'pays-sauvage', 'pays-sombre'];

function biome(a: Atelier): BiomeDef {
  const { k, f } = a, sol = (u: string) => (k.sols ?? []).filter(s => s.usage === u).map(s => s.id), rangs = new Map<string, number>(), flancs = f.flancs ?? FLANCS[f.style] ?? 'craquele';
  if (f.flancs && !MATIERES.includes(f.flancs) && !(k.sols ?? []).some(s => s.id === f.flancs)) a.carnet.faute('flancs', `matière inconnue « ${f.flancs} »`, parmi(f.flancs, [...MATIERES, ...(k.sols ?? []).map(s => s.id)]));
  for (const id of Object.keys(f.decors ?? {})) if (!(k.decors ?? []).some(d => d.id === id || d.id === `${a.zone}-${id}`)) a.carnet.faute(`decors.${id}`, `aucun décor « ${id} » dans le casting`, parmi(id, (k.decors ?? []).map(d => d.id)));
  return {
    palette: k.palette ?? { dominante: '#D9C27A', appui: '#8A6A40', accent: '#C9A66B', ciel: ['#BFE3F2', '#F4EAD2'], ombre: '#4A3A2A' },
    sols: { base: sol('base')[0] ?? 'herbe', secondaires: sol('secondaire'), ...(sol('chemin')[0] ? { chemin: sol('chemin')[0]! } : {}), ...(sol('eau')[0] ? { eau: sol('eau')[0]! } : {}), ...(sol('pont')[0] ? { pont: sol('pont')[0]! } : {}) },
    flancs,
    decors: (k.decors ?? []).map(d => {
      const usage = d.usage ?? 'ambiance', rang = rangs.get(usage) ?? 0, force = f.decors?.[d.id] ?? f.decors?.[d.id.replace(`${a.zone}-`, '')], l = DENSITES[usage] ?? [0.5];
      rangs.set(usage, rang + 1);
      return {
        id: d.id, ...(d.nom ? { nom: insecables(d.nom) } : {}), densite: force?.densite ?? l[Math.min(rang, l.length - 1)]!, bloquant: d.bloquant ?? usage !== 'ambiance', ...(force?.taille ? { taille: force.taille } : {}), ...(force?.pres ? { pres: force.pres as 'bord' } : {}),
        usage: usage as 'obstacle', ...(d.hauteur ? { hauteur: d.hauteur } : {})
      };
    }),
    lumiere: k.lumiere ?? { jour: '#FFF6E4', soir: '#FFC68C', nuit: '#8F9BE0' }, style: f.style,
    ...(k.meteo ? { meteo: { type: k.meteo as TypeMeteo, frequence: f.meteo ?? 0.25 } } : {})
  };
}

const GROUPES: Record<string, [number, number]> = { sauvage: [2, 4], 'entree-donjon': [1, 2], remarquable: [1, 3] };
const OPPOSE: Record<Bord, Bord> = { N: 'S', S: 'N', E: 'O', O: 'E' };

/** « 1-3 » : les niveaux des groupes d'une carte, dans ceux de la zone. */
function lireNiveaux(a: Atelier, brut: string, champ: string): Plage {
  const m = /^(\d+)\s*-\s*(\d+)$/.exec(brut.trim()), n: Plage = m ? [Number(m[1]), Number(m[2])] : [a.n0, a.n1];
  if (!m || n[0] > n[1]) a.carnet.faute(champ, `niveaux illisibles : « ${brut} »`, 'Écris « 1-3 » : du plus bas au plus haut.');
  else if (n[0] < a.n0 || n[1] > a.n1) a.carnet.faute(champ, `« ${brut} » sort des niveaux de la zone`, `Reste entre ${a.n0} et ${a.n1}.`);
  return n;
}

function cartes(a: Atelier): CarteDef[] {
  const combat = a.adversaires.length > 0, sauvages = (a.k.cartes ?? []).filter(c => c.role === 'sauvage'), porte = (a.k.cartes ?? []).find(c => c.id === a.donjons[0]?.carte), loin = (c: { pos?: [number, number] | null }) => (c.pos && porte?.pos ? Math.abs(c.pos[0] - porte.pos[0]) + Math.abs(c.pos[1] - porte.pos[1]) : 9);
  // Les Enseignes campent sur une carte, à côté de leur donjon.
  const envahies = new Set((a.f.envahies ?? []).map((c, i) => idCarte(a, c, `envahies[${i}]`)));
  if (!a.f.envahies && combat && a.donjons.length && a.chapitre > 2) { const c = [...sauvages].sort((x, y) => loin(x) - loin(y))[0]; if (c) envahies.add(c.id); }
  const niveaux = new Map(Object.entries(a.f.niveauxCartes ?? {}).map(([c, brut]): [string, Plage] => [idCarte(a, c, 'niveauxCartes'), lireNiveaux(a, brut, `niveauxCartes.${c}`)]));
  const l = (a.k.cartes ?? []).map((c): CarteDef => {
    const n = combat ? GROUPES[c.role ?? ''] : undefined, siens = niveaux.get(c.id);
    if (siens && !n) a.carnet.faute(`niveauxCartes.${c.id.split('.').at(-1)}`, `« ${c.nom} » n'a pas de groupes de monstres`, 'Retire cette ligne.');
    return {
      id: c.id, nom: insecables(c.nom), pos: a.bloc ? c.pos ?? null : null, role: (c.role ?? 'sauvage') as CarteDef['role'], traits: c.traits ?? [],
      ...(n ? { groupes: { nombre: n, ...(envahies.has(c.id) ? { envahie: true } : {}), ...(siens ? { niveaux: siens } : {}) } } : {}), ...(c.texte ? { texte: insecables(c.texte) } : {})
    };
  });
  // « carte E carte » : deux cartes qui se touchent, quand la zone n'est pas sur la grande carte.
  (a.f.liens ?? []).forEach((brut, i) => {
    const m = /^(\S+)\s+([NESO])\s+(\S+)$/.exec(brut.trim()), ici = `liens[${i}]`;
    if (!m) { a.carnet.faute(ici, `liaison illisible : « ${brut} »`, 'Écris « carte E autre-carte » : on sort de la première par l\'est (N, E, S ou O) pour arriver dans la seconde.'); return; }
    const de = l.find(c => c.id === idCarte(a, m[1]!, ici)), vers = l.find(c => c.id === idCarte(a, m[3]!, ici)), bord = m[2] as Bord;
    if (!de || !vers) { if (de) (de.sorties ??= {})[bord] = idCarte(a, m[3]!, ici); return; }
    for (const [x, b, y] of [[de, bord, vers], [vers, OPPOSE[bord], de]] as const) {
      const s = (x.sorties ??= {});
      if (s[b] && s[b] !== y.id) a.carnet.faute(ici, `« ${x.nom} » mène déjà ailleurs par ${b}`, 'Une seule sortie par bord.');
      s[b] = y.id;
    }
  });
  if (!a.bloc && !a.f.liens?.length && !a.f.passages?.length) a.carnet.faute('liens', 'cette zone n\'a pas de place sur la grande carte : on ne peut pas aller d\'une carte à l\'autre', 'Relie ses cartes : "liens": ["carte-a E carte-b", …], ou des « passages ».');
  return l;
}

/** « penderie passe-plat moule : Je me glisse dans le passe-plat. {prix 20; sens-unique; si niveau 5} » */
function passages(a: Atelier): PassageDef[] {
  const vus = new Set<string>();
  return (a.f.passages ?? []).map((brut, i): PassageDef | null => {
    const ici = `passages[${i}]`, m = /^(\S+)\s+(\S+)\s+(\S+)\s*:\s*([^{]*)(?:\{([^}]*)\})?\s*$/.exec(brut.trim());
    if (!m) { a.carnet.faute(ici, `passage illisible : « ${brut} »`, 'Écris « carte moyen autre-carte : Ce qu\'on lit avant de passer. ». Le retour se fait tout seul.'); return null; }
    const [, de, moyen, vers, texte, options] = m as unknown as [string, string, string, string, string, string | undefined];
    if (!MOYENS.includes(moyen)) a.carnet.faute(ici, `moyen de voyage inconnu « ${moyen} »`, parmi(moyen, MOYENS));
    const carte = idCarte(a, de, ici), la = idCarte(a, vers, ici), court = (c: string) => c.split('.').at(-1)!, p: PassageDef = { id: `${a.zone}.${court(carte)}-${moyen}-${court(la)}`, moyen: moyen as PassageDef['moyen'], carte, vers: la, texte: insecables(texte.trim()) };
    for (const o of (options ?? '').split(';').map(t => t.trim()).filter(Boolean)) {
      if (o === 'sens-unique') p.sensUnique = true;
      else if (/^prix \d+$/.test(o)) p.prix = Number(o.slice(5));
      else if (o.startsWith('si ')) p.condition = lireCondition(a, o.slice(3), ici);
      else a.carnet.faute(ici, `option inconnue « ${o} »`, 'Entre accolades : « prix 20 », « sens-unique », « si niveau 30 ».');
    }
    if (vus.has(p.id)) a.carnet.faute(ici, 'ce passage est déjà écrit', 'Retire la ligne en double.');
    vus.add(p.id);
    return p;
  }).filter(p => !!p);
}

export function monterZone(a: Atelier, monstres: MonstreDef[], recoltes: ZoneDef['recoltes']): ZoneDef {
  const ordinaires = monstres.filter(m => !m.rare && a.adversaires.some(x => x.id === m.id)), parent = a.f.parent ?? PARENTS[a.zone], musique = a.f.musique ?? (a.zone === 'astrelier' || a.zone === 'grand-etal' ? a.zone : a.n0 < 60 ? 'pays-paisible' : a.n0 < 145 ? 'pays-sauvage' : 'pays-sombre');
  if (!SONS.includes(musique)) a.carnet.conseil('musique', `aucune musique « ${musique} » pour l'instant`, parmi(musique, SONS));
  const liberee = a.f.liberee ?? a.k.liberee;
  if (!liberee && a.boss.length) a.carnet.faute('liberee', 'que se passe-t-il quand la zone est libérée ?', 'Ajoute « liberee » : le casting n\'en dit rien.');
  return {
    id: a.zone, nom: insecables(a.nom), sousTitre: insecables(a.f.sousTitre), niveaux: a.niveaux, bloc: a.bloc, ...(parent ? { parent } : {}), biome: biome(a), cartes: cartes(a), passages: passages(a),
    ...(a.f.mordant && a.f.mordant !== 1 ? { mordant: a.f.mordant } : {}), monstres: ordinaires.map(m => m.id), rares: monstres.filter(m => m.rare).map(m => m.id), groupes: composerGroupes(ordinaires, a.zone, Math.round((a.n0 + a.n1) / 2), a.f.groupes, a.carnet), recoltes, donjons: a.donjons.map(d => d.id), musique,
    texteArrivee: insecables(a.f.arrivee), ...(liberee ? { texteLiberee: insecables(liberee) } : {})
  };
}

// ---------------------------------------------------------------------------------------------------------------------
// Donjons
// ---------------------------------------------------------------------------------------------------------------------

/** Trois sbires d'enseigne par donjon, à tour de rôle : au fil des chapitres, on les rencontre tous. */
export function choisirSbires(a: Atelier): MonstreDef[] {
  if (a.f.sbires) return a.f.sbires.map((id, i) => { const s = a.communs.sbires.find(x => x.id === id); if (!s) a.carnet.faute(`sbires[${i}]`, `aucun sbire « ${id} »`, parmi(id, a.communs.sbires.map(x => x.id))); return s; }).filter(s => !!s);
  if (!a.donjons.length || !a.communs.sbires.length) return [];
  const l = creerAlea('sbires').melange(a.communs.sbires);
  return [0, 1, 2].map(i => l[(Math.max(0, a.chapitre - 1) * 3 + i) % l.length]!);
}

const TRAITS_SALLES = [['mur', 'chemin-EO'], ['ruines', 'cour'], ['rochers', 'croisement'], ['grotte', 'gouffre'], ['mur', 'place']];

export function monterDonjons(a: Atelier, monstres: MonstreDef[], fiches: Map<string, FicheDonjon>, libres: MonstreDef[]): DonjonDef[] {
  return a.donjons.map((d, i): DonjonDef => {
    const f = fiches.get(d.id) ?? {}, champ = a.donjons.length > 1 ? `donjon.${d.id}` : 'donjon', boss = a.boss[Math.min(i, a.boss.length - 1)], niveau = niveauDeDonjon(a, i), alea = creerAlea(`donjon/${d.id}`), traits = alea.melange(TRAITS_SALLES);
    if (!f.texte) a.carnet.faute(`${champ}.texte`, `« ${d.nom} » n'a pas de texte`, 'Deux phrases, lues devant la porte.');
    if (!d.cle) a.carnet.faute(champ, 'ce donjon n\'a pas de clé dans le casting', 'Demande au casting d\'en ajouter une.');
    const ordinaires = monstres.filter(m => !m.rare && a.adversaires.some(x => x.id === m.id)), sbires = a.sbires, poids = (g: string[]) => poidsDuGroupe(g.map(id => [...monstres, ...a.communs.sbires].find(m => m.id === id)).filter(m => !!m));
    const inviter = (g: string[], id: string): string[] => g.map((_, j) => g.map((x, y) => (y === j ? id : x))).filter(c => poids(c) <= POIDS_SEUL * 0.9).sort((x, y) => poids(y) - poids(x))[0] ?? g;
    let salles = f.groupes ?? (ordinaires.length ? composerSalles(ordinaires, sbires, niveau, d.id) : [[[]], [[]], [[]]]);
    // Les invités sans autre rôle attendent dans une salle ; un artisan seul ne les y croise que si le groupe reste à sa mesure.
    if (!f.groupes) for (const [n, m] of libres.entries()) if (a.donjons.length === 1 || i === n % a.donjons.length) salles = salles.map((s, x) => (x === 2 - (n % 3) ? s.map((g, y) => (y ? [...g.slice(0, 7), m.id] : inviter(g, m.id))) : s));
    if (f.groupes) f.groupes.forEach((s, x) => s.forEach((g, y) => g.forEach(id => idMonstre(a, id, `${champ}.groupes[${x}][${y}]`))));
    const feve = feveDe(a.zone, a.n1);
    return {
      id: d.id, zone: a.zone, nom: insecables(d.nom), niveau, cle: d.cle?.id ?? '', porte: { carte: d.carte ?? '' },
      salles: [0, 1, 2].map(n => ({
        carte: { id: `${a.zone}.${d.id}-${n + 1}`, nom: insecables(d.salles?.[n] ?? `Salle ${n + 1}`), pos: null, role: 'salle' as const, traits: traits[n % traits.length]!, ...(f.salles?.[n] ? { texte: insecables(f.salles[n]!) } : {}) }, groupes: salles[n] ?? [[]]
      })),
      boss: boss?.id ?? '', sallesBoss: { id: `${a.zone}.${d.id}-boss`, nom: insecables(d.salleBoss ?? 'La dernière salle'), pos: null, role: 'boss', traits: ['cour', 'mur'] },
      premierPassage: { ble: Math.round(BLE(niveau) * 12), ...(boss?.ressource ? { objets: [{ objet: boss.ressource.id, n: 2 }] } : {}), ...(f.titre ? { titre: insecables(f.titre) } : {}), ...(feve?.boss && feve.boss === boss?.id ? { feve: feve.objet.id } : {}) },
      texte: insecables(f.texte ?? '')
    };
  });
}
/** Le dernier donjon est au dernier niveau de la zone ; s'il y en a deux, le premier est quatre niveaux plus tôt. */
export const niveauDeDonjon = (a: Atelier, i: number): number => (i < a.donjons.length - 1 ? Math.max(a.n0, a.n1 - 4) : a.n1);

// ---------------------------------------------------------------------------------------------------------------------
// Succès
// ---------------------------------------------------------------------------------------------------------------------

interface BossAnnonce { id: string; nom: string; defis: { id: string; nom: string; texte: string }[] }
/** Les défis d'un boss de donjon se lisent dans le donjon ; ceux des autres, dans les compteurs du compte (« defi:<boss>:<défi> »). */
export function monterSucces(a: Atelier, zone: ZoneDef, boss: BossAnnonce[], secret?: BossAnnonce): SuccesDef[] {
  const l: SuccesDef[] = [], noms = a.f.succes ?? {}, dit = (cle: string, defaut: string) => insecables(noms[cle] ?? defaut);
  const monstres = [...zone.monstres, ...zone.rares, ...boss.map(b => b.id)], chapitre = a.quetes.find(q => q.type === 'principale');
  if (a.donjons.length) l.push({ id: `${a.zone}.liberee`, nom: dit('liberee', `Étal rouvert : ${a.nom}`), categorie: 'monde', texte: insecables(`Libère la zone « ${a.nom} ».`), points: 20, condition: { type: 'zone-liberee', zone: a.zone } });
  if (monstres.length > 1) l.push({ id: `${a.zone}.bestiaire`, nom: dit('bestiaire', `Présentations faites : ${a.nom}`), categorie: 'collection', texte: insecables(`Gagne au moins une fois contre chaque habitant de la zone « ${a.nom} », boss compris.`), points: 10, condition: { type: 'monstres', monstres } });
  for (const [i, b] of boss.entries()) b.defis.forEach((d, n) => {
    const porte = a.donjons[i], condition: SuccesDef['condition'] = porte ? { type: 'defi', donjon: porte.id, defi: d.id } : { type: 'compteur', compteur: `defi:${b.id}:${d.id}`, n: 1 };
    l.push({ id: `${a.zone}.defi-${i * 3 + n + 1}`, nom: d.nom, categorie: porte ? 'donjon' : 'combat', texte: d.texte, points: 15, condition });
  });
  // Le boss secret ne se dit pas : son succès et ses défis restent cachés jusqu'au jour où ils tombent.
  if (secret) {
    l.push({ id: `${a.zone}.secret`, nom: dit('secret', `Pas commandé, pas remboursé : ${secret.nom}`), categorie: 'insolite', texte: insecables(`Gagne contre ${dansLaPhrase(secret.nom)}.`), points: 30, cache: true, condition: { type: 'monstres', monstres: [secret.id] } });
    secret.defis.forEach((d, n) => l.push({ id: `${a.zone}.secret-${n + 1}`, nom: d.nom, categorie: 'combat', texte: d.texte, points: 20, cache: true, condition: { type: 'compteur', compteur: `defi:${secret.id}:${d.id}`, n: 1 } }));
  }
  l.push({ id: `${a.zone}.cartes`, nom: dit('cartes', `Le tour du propriétaire : ${a.nom}`), categorie: 'monde', texte: insecables(`Visite toutes les cartes de la zone « ${a.nom} ».`), points: 10, condition: { type: 'cartes', cartes: zone.cartes.map(c => c.id) } });
  if (a.panoplies[0]) l.push({ id: `${a.zone}.panoplie`, nom: dit('panoplie', `Habits du pays : ${a.nom}`), categorie: 'artisan', texte: insecables(`Porte toutes les pièces : ${a.panoplies[0].nom}.`), points: 15, condition: { type: 'panoplie', panoplie: a.panoplies[0].id } });
  if (chapitre) l.push({ id: `${a.zone}.chapitre`, nom: dit('quetes', `Chapitre ${a.chapitre} : ${chapitre.nom}`), categorie: 'quete', texte: insecables(`Termine « ${chapitre.nom} ».`), points: 15, condition: { type: 'quete', quete: chapitre.id } });
  return l;
}
