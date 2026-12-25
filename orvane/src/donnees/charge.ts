// Construit le contenu du jeu à partir des fichiers JSON de donnees/ (chemins relatifs à donnees/).
import type { ClasseId } from '../types/commun';
import type {
  BossDef, BoutiqueDef, CarteDef, ClasseDef, Courbes, CuriositeDef, DialogueDef, DonjonDef, JourCalendrier, MetierDef, MonstreDef, ObjetDef,
  PanoplieDef, PnjDef, QueteDef, RecetteDef, RecetteDeFamilleDef, RessourceRecolteDef, SecretDef, SortDef, SuccesDef, ZoneDef
} from '../types/contenu';
import { chezSoiDe, pieceDe } from './chez-soi';

export type Fichiers = Record<string, unknown>;

export interface Contenu {
  zones: Map<string, ZoneDef>;
  /** Cartes de toutes les zones, salles de donjon comprises. */
  cartes: Map<string, { carte: CarteDef; zone: string }>;
  monstres: Map<string, MonstreDef>;
  boss: Map<string, BossDef>;
  objets: Map<string, ObjetDef>;
  panoplies: Map<string, PanoplieDef>;
  recettes: Map<string, RecetteDef>;
  recoltes: Map<string, RessourceRecolteDef>;
  metiers: Map<string, MetierDef>;
  pnj: Map<string, PnjDef>;
  dialogues: Map<string, DialogueDef>;
  quetes: Map<string, QueteDef>;
  donjons: Map<string, DonjonDef>;
  boutiques: Map<string, BoutiqueDef>;
  succes: Map<string, SuccesDef>;
  secrets: Map<string, SecretDef>;
  curiosites: Map<string, CuriositeDef>;
  /** Les recettes de famille, dans l'ordre des emplacements. */
  famille: Map<string, RecetteDeFamilleDef>;
  calendrier: JourCalendrier[];
  classes: Map<ClasseId, ClasseDef>;
  /** Tous les sorts de classe et de famille par id. */
  sorts: Map<string, SortDef>;
  grimoire: Record<ClasseId, { base: SortDef; declinaison: SortDef }[]>;
  courbes: Courbes;
  /** Problèmes trouvés en chargeant (ids en double…). */
  problemes: string[];
}

const COURBES_VIDES: Courbes = { H: [], D: [], R: [], O: [], XP: [], BLE: [], NIVEAU: [], BUDGET: [], EQUIPEMENT: [] };

export function construire(fichiers: Fichiers): Contenu {
  const c: Contenu = {
    zones: new Map(), cartes: new Map(), monstres: new Map(), boss: new Map(), objets: new Map(), panoplies: new Map(), recettes: new Map(),
    recoltes: new Map(), metiers: new Map(), pnj: new Map(), dialogues: new Map(), quetes: new Map(), donjons: new Map(), boutiques: new Map(),
    succes: new Map(), secrets: new Map(), curiosites: new Map(), famille: new Map(), calendrier: [], classes: new Map(), sorts: new Map(), grimoire: {} as Contenu['grimoire'], courbes: COURBES_VIDES, problemes: []
  };
  const ranger = <T extends { id: string }>(ou: Map<string, T>, liste: unknown, chemin: string) => {
    if (!Array.isArray(liste)) { c.problemes.push(`${chemin} : une liste est attendue`); return; }
    for (const e of liste as T[]) {
      if (!e || typeof e.id !== 'string') { c.problemes.push(`${chemin} : entrée sans id`); continue; }
      if (ou.has(e.id)) c.problemes.push(`${chemin} : « ${e.id} » existe déjà`);
      ou.set(e.id, e);
    }
  };
  const normaliser = (chemin: string) => chemin.replace(/^.*donnees\//, '').replace(/\\/g, '/');

  for (const [brut, json] of Object.entries(fichiers).sort(([a], [b]) => a.localeCompare(b))) {
    const chemin = normaliser(brut);
    const nom = chemin.split('/').pop()!.replace(/\.json$/, '');
    if (chemin.startsWith('sorts/')) {
      const liste = json as { base: SortDef; declinaison: SortDef }[];
      const classe = nom as ClasseId;
      c.grimoire[classe] = liste;
      for (const p of liste) for (const s of [p.base, p.declinaison]) if (s) { if (c.sorts.has(s.id)) c.problemes.push(`${chemin} : sort « ${s.id} » en double`); c.sorts.set(s.id, s); }
      continue;
    }
    if (nom === 'courbes') { c.courbes = json as Courbes; continue; }
    if (nom === 'zone') { const z = json as ZoneDef; if (c.zones.has(z.id)) c.problemes.push(`${chemin} : zone « ${z.id} » en double`); c.zones.set(z.id, z); continue; }
    if (nom === 'donjon' || nom === 'donjons') { ranger(c.donjons, Array.isArray(json) ? json : [json], chemin); continue; }
    if (nom === 'calendrier') { c.calendrier = json as JourCalendrier[]; continue; }
    if (nom === 'classes') { for (const k of json as ClasseDef[]) c.classes.set(k.id, k); continue; }
    const tables: Record<string, Map<string, { id: string }>> = {
      monstres: c.monstres as never, sbires: c.monstres as never, boss: c.boss as never, objets: c.objets as never, panoplies: c.panoplies as never,
      recettes: c.recettes as never, recoltes: c.recoltes as never, metiers: c.metiers as never, pnj: c.pnj as never, dialogues: c.dialogues as never,
      quetes: c.quetes as never, boutiques: c.boutiques as never, succes: c.succes as never, secrets: c.secrets as never, curiosites: c.curiosites as never, famille: c.famille as never
    };
    const table = tables[nom];
    if (!table) { if (nom !== 'zones-ordre' && nom !== 'lexique') c.problemes.push(`${chemin} : fichier inconnu, ignoré`); continue; }
    ranger(table as Map<string, { id: string }>, json, chemin);
  }

  for (const { sort } of c.famille.values()) { if (c.sorts.has(sort.id)) c.problemes.push(`communs/famille.json : sort « ${sort.id} » en double`); c.sorts.set(sort.id, sort); }
  // Les boss sont aussi des monstres (bestiaire, quêtes), les cartes de donjon rejoignent les autres.
  for (const b of c.boss.values()) c.monstres.set(b.id, b);
  for (const z of c.zones.values()) for (const k of z.cartes) {
    if (c.cartes.has(k.id)) c.problemes.push(`zones/${z.id} : carte « ${k.id} » en double`);
    c.cartes.set(k.id, { carte: k, zone: z.id });
  }
  for (const d of c.donjons.values()) {
    for (const s of d.salles) c.cartes.set(s.carte.id, { carte: s.carte, zone: d.zone });
    c.cartes.set(d.sallesBoss.id, { carte: d.sallesBoss, zone: d.zone });
  }
  // Chez soi : une pièce par pays, à ses couleurs. La mer n'en a pas.
  for (const z of c.zones.values()) if (z.biome.style !== 'mer') c.cartes.set(pieceDe(z.id), { carte: chezSoiDe(z), zone: z.id });
  enjamber(c);
  return c;
}

/**
 * Un pays pas encore écrit ne doit jamais arrêter l'aventure : le chemin qui y mène continue jusqu'au village du pays suivant (par niveau),
 * et une quête qui attendait une de ses quêtes n'attend plus. Dès que le pays existe, rien de tout cela ne s'applique.
 */
function enjamber(c: Contenu): void {
  const pays = [...c.zones.values()].filter(z => z.niveaux).sort((a, b) => a.niveaux![0] - b.niveaux![0]);
  for (const z of c.zones.values()) {
    if (!z.passages.some(p => !c.cartes.has(p.vers))) continue;
    const village = pays.find(x => z.niveaux && x.niveaux![0] > z.niveaux[0])?.cartes.find(k => k.role === 'village')?.id;
    if (village) c.zones.set(z.id, { ...z, passages: z.passages.map(p => (c.cartes.has(p.vers) ? p : { ...p, vers: village, texte: 'En route pour un nouveau pays ! Tiens bien ta toque.' })) });
  }
  for (const q of c.quetes.values()) {
    if (q.prealables.some(k => k.type === 'quete' && !c.quetes.has(k.quete))) c.quetes.set(q.id, { ...q, prealables: q.prealables.filter(k => k.type !== 'quete' || c.quetes.has(k.quete)) });
  }
}
