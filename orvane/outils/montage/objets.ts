// Objets de la zone : ressources, clés, panoplies, compagnon, trouvailles de l'auteur. Statistiques par le budget (outils/lib/budget.ts), prix par le niveau.
import type { ClasseId, Element, Plage } from '../../src/types/commun';
import type { ApparenceObjet, BonusSort, ButinDef, CaracBonus, CaracObjet, EffetConso, EmplacementObjet, ObjetDef, SortDef } from '../../src/types/contenu';
import {
  bonusVise, budgetPieces, budgetVise, composer, composerPanoplie, NIVEAU_RARES, PART_PANOPLIE, poidsDe, poidsDesSorts, POIDS, prix, PRIX, type Qualite
} from '../lib/budget';
import { FAMILLES_OUTILS, FORMES_EQUIPEMENT, ICONES, MOTIFS, ORNEMENTS } from '../lib/catalogue';
import { tousLesBossDe, type PanoplieCasting } from '../lib/casting';
import { insecables } from '../lib/textes';
import { victuaillesReference } from '../validation/contenu';
import { slug } from '../validation/forme';
import { ajouterObjet, idMonstre, idObjet, idQuete, lireQuantite, type Atelier } from './atelier';
import { parmi } from './carnet';
import { feveDe } from './feves';
import type { FicheNouveau, FicheObjet, FichePanoplie, FichePiece, Profil } from './fiche';
import { DESSINS_DES_PLATS } from './plats';

const ELEMENTS: readonly Element[] = ['F', 'E', 'T', 'S', 'C'];
export const RARES: readonly CaracObjet[] = ['cm', 'pas', 'rayon', 'commis'];
const borner = (x: number, bas: number, haut: number): number => Math.min(haut, Math.max(bas, x));

// ---------------------------------------------------------------------------------------------------------------------
// Lecture : icônes, allures, butins
// ---------------------------------------------------------------------------------------------------------------------

/** Couleurs qui donnent faim. Un plat prend les teintes de son pays, sauf si elles sont froides : personne ne mange un pain turquoise. */
const A_TABLE: Record<string, string> = { pain: '#D9984A', soupe: '#E08A3A', plat: '#C9713A' };
function aTable(couleurs: readonly string[], genre: string): string[] {
  const appetissante = (c: string): boolean => {
    const [r, v, b] = [1, 3, 5].map(k => parseInt(c.slice(k, k + 2), 16)) as [number, number, number];
    return r >= b && (r >= v || (genre === 'soupe' && v - b > 40));
  };
  const bonnes = couleurs.filter(appetissante);
  return [bonnes[0] ?? A_TABLE[genre] ?? A_TABLE.plat!, bonnes[1] ?? '#F3E0BE'];
}
const estCouleur = (t: string): boolean => /^#[0-9a-fA-F]{6}$/.test(t);

/** « sable #E3B565 #B5652B » : une forme du catalogue d'icônes, puis une à quatre couleurs. */
export function lireIcone(a: Atelier, brut: string, champ: string, couleurs: string[]): ObjetDef['icone'] {
  const mots = brut.trim().split(/\s+/), teintes = mots.filter(m => m.startsWith('#')), forme = mots.find(m => !m.startsWith('#')) ?? '';
  for (const t of teintes) if (!estCouleur(t)) a.carnet.faute(champ, `couleur illisible « ${t} »`, 'Six chiffres après le dièse : « #C5A572 ».');
  if (!ICONES.includes(forme)) a.carnet.faute(champ, `icône inconnue « ${forme} »`, parmi(forme, ICONES, 'Quelques icônes'));
  return { forme, couleurs: teintes.length ? teintes.slice(0, 4) : couleurs };
}

/** « foulard rayures ruban » : la forme (selon l'emplacement), un motif, un ornement, dans n'importe quel ordre ; des couleurs si besoin. */
export function lireAllure(a: Atelier, brut: string | undefined, emplacement: EmplacementObjet, couleurs: string[], champ: string): ApparenceObjet {
  const formes = FORMES_EQUIPEMENT[emplacement], r: ApparenceObjet = { forme: '', couleurs: [] };
  for (const m of (brut ?? '').trim().split(/\s+/).filter(Boolean)) {
    if (estCouleur(m)) r.couleurs.push(m);
    else if (formes.includes(m)) r.forme = m;
    else if (MOTIFS.includes(m)) r.motif = m;
    else if (ORNEMENTS.includes(m)) r.ornement = m;
    else a.carnet.faute(champ, `« ${m} » ne va pas dans l'allure d'une pièce « ${emplacement} »`, parmi(m, [...formes, ...MOTIFS, ...ORNEMENTS], `Formes : ${formes.join(', ')}. Motifs et ornements`));
  }
  if (!r.forme) r.forme = formes[0]!;
  if (!r.couleurs.length) r.couleurs = couleurs.slice(0, 4);
  return r;
}
const estAllure = (brut: string, emplacement: EmplacementObjet): boolean =>
  brut.trim().split(/\s+/).every(m => estCouleur(m) || FORMES_EQUIPEMENT[emplacement].includes(m) || MOTIFS.includes(m) || ORNEMENTS.includes(m));

/** « foulard rayures | Il a vu passer trois tempêtes. » : l'allure, puis le texte. */
export function lirePiece(brut: string | FichePiece, emplacement: EmplacementObjet): FichePiece {
  if (typeof brut !== 'string') return brut;
  const i = brut.indexOf('|');
  if (i < 0) return estAllure(brut, emplacement) ? { allure: brut } : { texte: brut };
  return { allure: brut.slice(0, i).trim() || undefined, texte: brut.slice(i + 1).trim() };
}

/** « chameau-mille 60% x1-2 » : le nom, le taux, la quantité. */
export function lireTaux(brut: string): { reste: string; taux: number | null; n: Plage | null } {
  const { reste, n } = lireQuantite(brut), m = /^(.*?)\s+(\d+(?:[.,]\d+)?)\s?%$/.exec(reste);
  return m ? { reste: m[1]!, taux: Number(m[2]!.replace(',', '.')), n } : { reste, taux: null, n };
}
const faireTomber = (a: Atelier, monstre: string, b: ButinDef): void => {
  const l = a.butins.get(monstre) ?? [];
  if (!l.some(x => x.objet === b.objet)) l.push(b);
  a.butins.set(monstre, l);
};
/** Le champ « sur » : qui laisse tomber cet objet. */
function semer(a: Atelier, sur: string | string[] | undefined, objet: string, champ: string, defaut: number, quete?: string): void {
  for (const [i, brut] of (Array.isArray(sur) ? sur : sur ? [sur] : []).entries()) {
    const ici = Array.isArray(sur) ? `${champ}[${i}]` : champ, { reste, taux, n } = lireTaux(brut), boss = tousLesBossDe(a.k).find(b => b.id === reste || b.id === slug(reste));
    const id = boss ? boss.id : idMonstre(a, reste, ici), rare = a.adversaires.find(m => m.id === id)?.rare;
    faireTomber(a, id, { objet, taux: taux ?? (rare || boss ? defaut * 4 : defaut), ...(n ? { n } : {}), ...(quete ? { quete } : {}) });
  }
}

/** Ce que la fiche dit d'un objet du casting. */
function ditDe(a: Atelier, id: string): FicheObjet {
  a.employes.add(id);
  const v = a.f.objets?.[id];
  return typeof v === 'string' ? { texte: v } : v ?? {};
}
function texteDe(a: Atelier, id: string, nom: string, f: FicheObjet): string {
  if (!f.texte) a.carnet.faute(`objets.${id}`, `« ${nom} » n'a pas de texte`, `Ajoute dans « objets » : "${id}": "Une phrase courte et drôle."`);
  return insecables(f.texte ?? '');
}

// ---------------------------------------------------------------------------------------------------------------------
// Statistiques d'une pièce
// ---------------------------------------------------------------------------------------------------------------------

export const elementPrincipal = (p: Profil): Element | null => ELEMENTS.filter(e => p[e]).sort((x, y) => p[y]! - p[x]!)[0] ?? null;

/** Ce que chaque emplacement ajoute au profil voulu par l'auteur : une toque gonfle la Levure, un tablier protège, des sabots filent. */
function accent(emplacement: EmplacementObjet, p: Profil, panoplie: boolean): Profil {
  const e = elementPrincipal(p), lourd = (p.rideau ?? 0) > 0;
  switch (emplacement) {
    case 'toque': return { levure: 1 };
    case 'tablier': return { victuailles: 1 };
    case 'medaille': return { coupDeMaitre: 1 };
    case 'bague': return e ? { [e]: 1 } : { toutes: 1 };
    case 'ceinture': return lourd || !e ? { rideau: 1 } : { [`conservation${e}`]: 1 };
    case 'sabots': return lourd ? { ouverture: 1 } : { fauxFuyant: 1 };
    case 'outil': return e ? { [e]: 1 } : { victuailles: 1 };
    case 'mascotte': return panoplie ? {} : { ristourne: 1 };
    default: return {};
  }
}
const PART_ACCENT = 0.15;
/** Toute pièce nourrit son artisan : au moins cette part du budget en Victuailles. Sans elle, un pays entier peut laisser un élément sans rien pour tenir debout. */
const PART_VICTUAILLES = 1 / 3;

/** Répartit le budget d'une pièce : le profil d'abord, l'accent de l'emplacement ensuite ; ce qui ne donnerait pas un point entier est rendu au reste. `autre` : ce que pèse déjà ce qu'elle change aux sorts. */
export function statistiques(niveau: number, qualite: Qualite, emplacement: EmplacementObjet, profil: Profil, plus: CaracObjet | null, avecAccent = true, autre = 0): NonNullable<ObjetDef['equipement']>['stats'] {
  const parts: Profil = {}, total = Object.values(profil).reduce((s, x) => s + x, 0) || 1, a = avecAccent ? accent(emplacement, profil, true) : {}, fixes = plus ? { [plus]: 1 } : {};
  const part = Object.keys(a).length ? PART_ACCENT : 0;
  for (const [k, v] of Object.entries(profil)) if (!RARES.includes(k as CaracObjet)) parts[k] = (parts[k] ?? 0) + (v / total) * (1 - part);
  for (const [k, v] of Object.entries(a)) parts[k] = (parts[k] ?? 0) + v * part;
  const nourrit = parts.victuailles ?? 0;
  if (avecAccent && nourrit < PART_VICTUAILLES) {
    for (const k of Object.keys(parts)) parts[k as CaracObjet]! *= (1 - PART_VICTUAILLES) / Math.max(0.01, 1 - nourrit);
    parts.victuailles = PART_VICTUAILLES;
  }
  const reste = budgetVise(niveau, qualite, emplacement) - poidsDe(fixes) - autre;
  for (;;) {
    const l = Object.entries(parts), somme = l.reduce((s, [, v]) => s + v, 0);
    if (l.length < 2) break;
    const petit = l.map(([k, v]) => ({ k, n: reste * v / somme / POIDS[k as CaracObjet] })).filter(x => x.n < 0.9).sort((x, y) => x.n - y.n)[0];
    if (!petit) break;
    delete parts[petit.k];
  }
  return composer(niveau, qualite, emplacement, parts, fixes, autre);
}

/** « rayon », « +1 pas » : la caractéristique rare d'une pièce, si son niveau et sa place le permettent ; « aucun » pour y renoncer. */
export function lirePlus(a: Atelier, brut: string | undefined, champ: string, niveau: number): CaracObjet | null {
  if (!brut || brut === 'aucun') return null;
  const k = brut.replace(/^\+?1?\s*/, '').trim() as CaracObjet;
  if (!RARES.includes(k)) { a.carnet.faute(champ, `« ${brut} » ne se donne pas en plus`, parmi(k, [...RARES, 'aucun'])); return null; }
  if (niveau < NIVEAU_RARES) { a.carnet.faute(champ, `+1 ${k} avant le niveau ${NIVEAU_RARES}`, 'Retire « plus », ou mets une autre caractéristique dans le profil.'); return null; }
  return k;
}

// ---------------------------------------------------------------------------------------------------------------------
// Ce qu'une pièce de métier change aux sorts de sa classe
// ---------------------------------------------------------------------------------------------------------------------

const CHANGEMENTS = 'cm-1 ; rayon+1 ; relance-1 ; tour+1 ; force+15 ; sans-vue';
/** Au-delà de cette part de son budget, il ne reste plus rien d'une pièce que son petit tour de main. */
export const PART_SORTS = 0.75;
/** « fournee rayon+1 force+10 » : un sort de base de la classe, et ce que la pièce y change. */
function lireChangement(a: Atelier, brut: string, classe: ClasseId, champ: string): BonusSort | null {
  const [quel = '', ...mots] = brut.trim().split(/\s+/), bases = (a.communs.grimoires?.[classe] ?? []).map(p => p.base.id), court = (id: string) => id.slice(classe.length + 1), sort = bases.find(id => id === quel || court(id) === quel);
  if (!sort) { a.carnet.faute(champ, `« ${quel} » n'est pas un sort de base de cette classe`, parmi(quel, bases.map(court), 'Ses sorts')); return null; }
  const b: BonusSort = { sort };
  if (!mots.length) a.carnet.faute(champ, `que change-t-on à « ${quel} » ?`, `Écris après le sort : ${CHANGEMENTS}.`);
  for (const m of mots) {
    const x = /^(cm|rayon|relance|tour|force)([+-]\d+)$/.exec(m);
    if (m === 'sans-vue') b.sansVue = true;
    else if (x) b[x[1] === 'tour' ? 'parTour' : x[1] as 'cm' | 'rayon' | 'relance' | 'force'] = Number(x[2]);
    else a.carnet.faute(champ, `changement illisible « ${m} »`, `Possibles : ${CHANGEMENTS}.`);
  }
  return b;
}

// ---------------------------------------------------------------------------------------------------------------------
// Coups d'outil
// ---------------------------------------------------------------------------------------------------------------------

interface Coup { cm: number; rayon: [number, number]; puissance: number; maitre: number; zone?: [SortDef['zone']['forme'], number]; lancer?: SortDef['lancer']; plus?: SortDef['effets'][number]; texte: string }
/** Un gabarit par famille d'outil : 0,6 coup de référence par CM, moins ce que coûtent la distance, la zone ou l'effet. */
const COUPS: Record<string, Coup> = {
  'rouleau': { cm: 4, rayon: [1, 1], puissance: 2, maitre: 10, zone: ['travers', 1], texte: 'Un aller-retour bien à plat.' },
  'couteau': { cm: 3, rayon: [1, 1], puissance: 1.85, maitre: 15, texte: 'Un petit geste, là où il faut.' },
  'hachoir': { cm: 5, rayon: [1, 1], puissance: 3.1, maitre: 10, texte: 'Un grand coup, et le billot s\'en souvient.' },
  'louche': { cm: 4, rayon: [1, 2], puissance: 2.25, maitre: 10, texte: 'Une bonne portion, et du rab.' },
  'fouet': { cm: 4, rayon: [1, 2], puissance: 1.8, maitre: 10, zone: ['croix', 1], texte: 'Un tour de poignet, et ça mousse partout.' },
  'spatule': { cm: 4, rayon: [1, 3], puissance: 1.95, maitre: 10, plus: { type: 'pousse', cases: 1 }, texte: 'On glisse dessous, et on retourne.' },
  'harpon': { cm: 4, rayon: [2, 5], puissance: 2.05, maitre: 10, texte: 'Il part, il pique, il revient.' },
  'canne-a-peche': { cm: 4, rayon: [2, 5], puissance: 1.85, maitre: 10, plus: { type: 'attire', cases: 1 }, texte: 'Ça mord ! On ramène doucement.' },
  'feuille-de-boucher': { cm: 4, rayon: [1, 1], puissance: 2.3, maitre: 25, texte: 'Tchac. Une fois suffit.' },
  'rape': { cm: 3, rayon: [1, 1], puissance: 1.8, maitre: 15, texte: 'Un petit coup sec, et il en reste moins.' },
  'poele': { cm: 4, rayon: [1, 1], puissance: 2.4, maitre: 10, texte: 'Un « dong » bien rond.' },
  'pelle-a-enfourner': { cm: 4, rayon: [1, 2], puissance: 2.05, maitre: 10, plus: { type: 'pousse', cases: 1 }, texte: 'On glisse, on soulève, et au four.' },
  'serpette': { cm: 4, rayon: [1, 1], puissance: 2.05, maitre: 10, zone: ['ligne', 1], texte: 'Une taille franche, juste au-dessus du bourgeon.' },
  'pilon': { cm: 4, rayon: [1, 1], puissance: 2.05, maitre: 10, zone: ['ligne', 1], lancer: 'ligne', texte: 'On écrase bien, jusqu\'au fond.' },
  'ciseau': { cm: 3, rayon: [1, 2], puissance: 1.7, maitre: 15, texte: 'Clic. C\'était déjà fini.' }
};
const NOMS_COUPS: Record<string, string> = { 'canne-a-peche': 'Coup de canne', 'feuille-de-boucher': 'Coup de feuille', 'pelle-a-enfourner': 'Coup de pelle', 'ciseau': 'Coup de ciseaux', 'poele': 'Coup de poêle', 'rape': 'Coup de râpe' };
export const familleOutil = (brut: string | undefined): string => ({ pelle: 'pelle-a-enfourner', canne: 'canne-a-peche', feuille: 'feuille-de-boucher', ciseaux: 'ciseau' } as Record<string, string>)[brut ?? ''] ?? brut ?? 'couteau';

/** « Coup de grâce | Une phrase. » ; sans rien, le nom et la phrase de la famille. */
function coupDOutil(objet: string, niveau: number, famille: string, element: Element, brut: string | undefined): SortDef {
  const c = COUPS[famille] ?? COUPS.couteau!, [nom = '', texte = ''] = (brut ?? '').split('|').map(t => t.trim()), dit = insecables(nom || NOMS_COUPS[famille] || `Coup de ${famille}`);
  return {
    id: `${objet}.${slug(dit)}`, nom: dit, emplacement: 0, niveau, element, cm: c.cm, rayon: { min: c.rayon[0], max: c.rayon[1], modifiable: false }, lancer: c.lancer ?? 'libre', vue: true,
    cible: 'combattant', parTour: 1, parCible: 0, relance: 0, relanceInitiale: 0, maitre: c.maitre, zone: c.zone ? { forme: c.zone[0], taille: c.zone[1] } : { forme: 'case', taille: 0 }, touche: 'ennemis',
    effets: [{ type: 'degats', element, puissance: c.puissance }, ...(c.plus ? [{ ...c.plus }] : [])], texte: insecables(texte || c.texte)
  };
}

// ---------------------------------------------------------------------------------------------------------------------
// Équipements
// ---------------------------------------------------------------------------------------------------------------------

const VISIBLES: readonly EmplacementObjet[] = ['toque', 'tablier', 'ceinture', 'sabots', 'outil'];
interface Piece {
  id: string; nom: string; emplacement: EmplacementObjet; niveau: number; qualite: Qualite; couleurs: string[]; profil: Profil; plus?: CaracObjet | null; piece: FichePiece; panoplie?: string; famille?: string; coup?: string;
  dessin?: string; champ: string; /** Une pièce de métier : pour cette classe seulement, sans prix ni recette. */ classe?: ClasseId;
}

export function monterPiece(a: Atelier, p: Piece): ObjetDef {
  const f = p.piece, niveau = f.niveau ?? p.niveau, forme = p.famille ? FAMILLES_OUTILS[p.famille] : undefined, plus = f.plus !== undefined ? lirePlus(a, f.plus, `${p.champ}.plus`, niveau) : p.plus ?? null;
  if (p.famille && !forme) a.carnet.faute(p.champ, `famille d'outil inconnue « ${p.famille} »`, parmi(p.famille, Object.keys(FAMILLES_OUTILS)));
  const profil = f.profil ?? p.profil, element = elementPrincipal(profil) ?? elementPrincipal(p.profil) ?? 'T', allure = lireAllure(a, f.allure, p.emplacement, f.couleurs ?? p.couleurs, `${p.champ}.allure`);
  if (forme) allure.forme = forme;
  if (!f.texte) a.carnet.faute(p.champ, `« ${p.nom} » n'a pas de texte`, 'Écris « allure | Une phrase courte et drôle. »');
  const monstre = p.emplacement === 'mascotte' || p.emplacement === 'monture', change = [f.change ?? []].flat();
  if (change.length && !p.classe) a.carnet.faute(`${p.champ}.change`, `« ${p.nom} » change un sort, mais tout le monde peut la porter`, 'Réservé aux fiches de métier (docs/classes/).');
  const sorts = p.classe ? change.map((t, i) => lireChangement(a, t, p.classe!, `${p.champ}.change${change.length > 1 ? `[${i}]` : ''}`)).filter(b => !!b) : [], pese = poidsDesSorts(sorts, niveau, s => a.communs.grimoires?.[p.classe ?? '']?.find(x => x.base.id === s)?.base), budget = budgetVise(niveau, p.qualite, p.emplacement);
  if (pese > budget * PART_SORTS) a.carnet.faute(`${p.champ}.change`, `ce changement pèse ${Math.round(pese)} sur les ${Math.round(budget)} de la pièce : il ne lui reste rien`, 'Allège-le, ou donne-le à une pièce de plus haut niveau.');
  return ajouterObjet(a, {
    id: p.id, nom: insecables(p.nom), type: 'equipement', niveau, prix: f.prix ?? prix(niveau, PRIX.equipement[p.qualite]), texte: insecables(f.texte ?? ''), icone: allure,
    equipement: {
      emplacement: p.emplacement, stats: (f.stats as NonNullable<ObjetDef['equipement']>['stats']) ?? statistiques(niveau, p.qualite, p.emplacement, profil, plus, !monstre, Math.min(pese, budget * PART_SORTS)), qualite: p.qualite,
      ...(p.panoplie ? { panoplie: p.panoplie } : {}), ...(p.classe && !p.famille ? { condition: { classe: [p.classe] } } : {}), ...(sorts.length ? { sorts } : {}), ...(VISIBLES.includes(p.emplacement) ? { apparence: { ...allure } } : {}),
      ...(p.famille ? { outil: { famille: p.famille, attaque: coupDOutil(p.id, niveau, p.famille, element, p.coup), ...(p.classe ? { classes: [p.classe], ...(elementPrincipal(profil) ? {} : { suitLaMain: true }) } : {}) } } : {}),
      ...(p.emplacement === 'mascotte' ? { mascotte: { dessin: p.dessin ?? p.id } } : {}), ...(p.emplacement === 'monture' ? { monture: { dessin: p.dessin ?? p.id, vitesse: 1.6 } } : {})
    }
  }, p.champ);
}

/** Rang d'une pièce de la panoplie de zone : les sabots d'abord, le tablier à la fin du pays. */
const ORDRE: EmplacementObjet[] = ['sabots', 'ceinture', 'bague', 'medaille', 'toque', 'tablier'];
const idPiece = (a: Atelier, nom: string, emplacement: string): string => { const id = slug(nom); return a.objets.has(id) ? `${id}-${emplacement}` : id; };

/** Comment sont faites les pièces d'une panoplie : celles d'un pays s'étalent sur ses niveaux ; celles d'un boss ou d'un maître sont toutes au même. */
interface Regle { qualite: Qualite; niveau?: number; classe?: ClasseId }
/** Rend les pièces montées. */
export function monterPanoplie(a: Atelier, k: PanoplieCasting, f: FichePanoplie | undefined, champ: string, regle: Regle): string[] {
  const fixe = regle.niveau !== undefined;
  if (!f) { a.carnet.faute(champ, `« ${k.nom} » n'est pas décrite`, `Ajoute "${champ}": { "profil": { "T": 2, "victuailles": 1 }, "pieces": { … } }.`); return []; }
  const noms = Object.entries(k.pieces ?? {}) as [EmplacementObjet, string][], pieces: ObjetDef[] = [];
  for (const e of Object.keys(f.pieces ?? {})) if (!noms.some(([n]) => n === e)) a.carnet.faute(`${champ}.pieces.${e}`, `le casting n'a pas de « ${e} » dans « ${k.nom} »`, `Ses pièces : ${noms.map(([n]) => n).join(', ')}.`);
  if (Object.values(f.profil).every(v => !v)) a.carnet.faute(`${champ}.profil`, 'le profil est vide', 'Par exemple { "T": 2, "victuailles": 1 }.');
  for (const [emplacement, nom] of noms) {
    const brut = f.pieces?.[emplacement], ici = `${champ}.pieces.${emplacement}`;
    if (brut === undefined) { a.carnet.faute(ici, `« ${nom} » manque`, `Ajoute "${emplacement}": "${FORMES_EQUIPEMENT[emplacement][0]} | Une phrase courte et drôle."`); continue; }
    const rang = Math.max(0, ORDRE.indexOf(emplacement)), niveau = fixe ? f.niveau ?? regle.niveau! : a.n0 + Math.min(a.n1 - a.n0, 1 + Math.round(rang / 5 * Math.max(0, a.n1 - a.n0 - 1)));
    // Passé le niveau 100, le budget d'une pièce suffit pour un Pas ou un CM.
    const plus: CaracObjet | null = !fixe && emplacement === 'sabots' && niveau >= 100 ? 'pas' : fixe && emplacement === 'medaille' && niveau >= 110 ? 'cm' : null;
    pieces.push(monterPiece(a, {
      id: idPiece(a, nom, emplacement), nom, emplacement, niveau, qualite: regle.qualite, couleurs: k.couleurs ?? ['#C9A66B'], profil: f.profil, plus, piece: lirePiece(brut, emplacement), panoplie: k.id, champ: ici, ...(regle.classe ? { classe: regle.classe } : {}),
      ...(emplacement === 'outil' ? { famille: familleOutil(k.outilFamille), coup: f.coup } : {})
    }));
  }
  if (pieces.length < 2) return pieces.map(o => o.id);
  // Le bonus complet vaut le quart des pièces. Une panoplie de zone donne un Pas dès qu'elle peut le payer ; celle d'un boss donne
  // un CM dès le niveau 40, quitte à dépasser : c'est sa vraie récompense, et les monstres de ces niveaux comptent dessus. Celle d'un maître aussi.
  const niveau = Math.max(...pieces.map(o => o.niveau)), vise = budgetPieces(pieces) * PART_PANOPLIE, prefere: CaracObjet = fixe ? 'cm' : 'pas';
  const plus = f.plus !== undefined ? lirePlus(a, f.plus, `${champ}.plus`, niveau) : niveau >= NIVEAU_RARES && (fixe || POIDS[prefere] <= vise * 1.05) ? prefere : null;
  const parts: Profil = {};
  for (const [c, v] of Object.entries(f.profil)) if (!RARES.includes(c as CaracObjet)) parts[c] = v;
  let bonus = composerPanoplie(pieces, parts);
  if (plus) {
    // Le +1 arrive avec la dernière pièce ; les autres lignes montent doucement avant lui.
    const douce = (bonusVise(pieces, plus) - POIDS[plus]) / vise;
    bonus = Object.fromEntries(Object.entries(bonus).map(([n, l]) => [n, Object.fromEntries(Object.entries(l).map(([c, v]) => [c, Math.max(1, Math.round(v * douce * 1.0))]))])) as typeof bonus;
    bonus[pieces.length] = { ...bonus[pieces.length], [plus]: 1 };
  }
  // Aux petits niveaux, deux lignes peuvent s'arrondir au même total : on ajoute des Victuailles pour que chaque pièce compte.
  for (let n = 3; n <= pieces.length; n++) while (poidsDe(bonus[n]!) <= poidsDe(bonus[n - 1]!)) bonus[n] = { ...bonus[n]!, victuailles: (bonus[n]!.victuailles ?? 0) + 5 };
  a.panoplies.push({
    id: k.id, nom: insecables(k.nom), niveau, pieces: pieces.map(o => o.id), bonus: (f.bonus as unknown as typeof bonus) ?? bonus, ...(regle.classe ? { classe: regle.classe } : {}), ...(f.texte ? { texte: insecables(f.texte) } : {})
  });
  return pieces.map(o => o.id);
}

function monterCompagnon(a: Atelier): void {
  const c = a.k.compagnon, f = a.f.compagnon;
  if (!c) return;
  if (!f) { a.carnet.faute('compagnon', `« ${c.nom} » n'est pas décrit`, `Ajoute "compagnon": { "texte": "…", "profil": { "victuailles": 1 } } (${c.genre} : ${c.obtention ?? 'à gagner dans une quête'}).`); return; }
  const monture = c.genre === 'monture', niveau = f.niveau ?? (monture ? Math.max(60, Math.min(a.n1, a.n0 + 3)) : Math.min(a.n1, a.n0 + 3)), palette = a.k.palette;
  monterPiece(a, {
    id: c.id, nom: c.nom, emplacement: monture ? 'monture' : 'mascotte', niveau, qualite: 'soigne', couleurs: [palette?.accent ?? '#C9A66B', palette?.dominante ?? '#8A6A40'], profil: f.profil ?? { victuailles: 1 },
    piece: { texte: f.texte, allure: f.allure, plus: f.plus, prix: f.prix }, dessin: c.id, champ: 'compagnon'
  });
  semer(a, f.sur, c.id, 'compagnon.sur', 1);
}

// ---------------------------------------------------------------------------------------------------------------------
// Trouvailles de l'auteur (« nouveaux »)
// ---------------------------------------------------------------------------------------------------------------------

const GENRES = ['quete', 'ressource', 'divers', 'pain', 'soupe', 'plat', 'toque', 'tablier', 'medaille', 'bague', 'ceinture', 'sabots', 'outil', 'mascotte'];
/** Ce que donne un plat pendant douze minutes, selon son niveau. */
const PLATS: Record<string, { carac: CaracBonus; valeur: (L: number) => number }> = {
  levure: { carac: 'levure', valeur: L => 2.5 + 0.09 * L }, maitre: { carac: 'coupDeMaitre', valeur: L => 2.7 + 0.025 * L }, 'faux-fuyant': { carac: 'fauxFuyant', valeur: L => 2.5 + 0.055 * L },
  rideau: { carac: 'rideau', valeur: L => 3 + 0.06 * L }, ouverture: { carac: 'ouverture', valeur: L => 16 + 0.4 * L }, conservation: { carac: 'conservation', valeur: L => 1.5 + 0.018 * L },
  degats: { carac: 'degatsPct', valeur: L => 2.5 + 0.02 * L }
};

/** `classe` : la trouvaille d'une fiche de métier, réservée à cette classe quand elle se porte. */
export function monterNouveau(a: Atelier, f: FicheNouveau, champ: string, rangs: { plats: number; pieces: number }, classe?: ClasseId): void {
  const [genre = '', famille] = f.genre.trim().split(/\s+/), id = f.id ?? slug(f.nom), palette = a.k.palette, teintes = [palette?.accent ?? '#C9A66B', palette?.appui ?? '#8A6A40'];
  if (!GENRES.includes(genre)) { a.carnet.faute(`${champ}.genre`, `genre inconnu « ${f.genre} »`, parmi(genre, GENRES)); return; }
  const base = { id, nom: insecables(f.nom), texte: insecables(f.texte ?? '') }, icone = (forme: string) => (f.icone ? lireIcone(a, f.icone, `${champ}.icone`, f.couleurs ?? teintes) : { forme, couleurs: f.couleurs ?? teintes });
  if (genre === 'quete' || genre === 'ressource' || genre === 'divers') {
    if (!f.icone) a.carnet.faute(`${champ}.icone`, `« ${f.nom} » n'a pas d'icône`, 'Par exemple « lettre #F0E6D0 ». Le catalogue est dans docs/CASTING.md.');
    const niveau = f.niveau ?? a.n0;
    // La quête d'un objet : celle qui le demande.
    const demande = genre === 'quete' ? a.annonces.find(q => q.faire.flat().some(o => { const m = /^rapporter\s+(.*?)(?:\s+x\d+)?(?:\s+a\s+.*)?$/.exec(o.trim()); return !!m && (m[1] === id || slug(m[1]!) === id); })) : undefined;
    const quete = genre === 'quete' ? (f.quete ? idQuete(a, f.quete, `${champ}.quete`) : demande?.id) : undefined;
    if (genre === 'quete' && f.sur && !quete) a.carnet.faute(champ, `aucune quête ne demande « ${f.nom} »`, `Écris « rapporter ${id} x3 a … » dans une étape, ou cite la quête dans « quete ».`);
    ajouterObjet(a, genre === 'quete' ? { ...base, type: 'quete', niveau: demande?.niveau ?? niveau, prix: 0, icone: icone('coffret') }
      : { ...base, type: genre, ...(genre === 'ressource' ? { sousType: 'monstre' } : {}), niveau, prix: f.prix ?? prix(niveau, genre === 'ressource' ? PRIX.ressource['peu-commune'] : PRIX.divers), icone: icone('coffret') }, champ);
    semer(a, f.sur, id, `${champ}.sur`, genre === 'quete' ? 60 : 25, quete);
    return;
  }
  if (genre === 'pain' || genre === 'soupe' || genre === 'plat') {
    const niveau = f.niveau ?? Math.min(a.n1, a.n0 + 1 + 2 * rangs.plats++), vie = victuaillesReference(niveau);
    let effet: EffetConso = { type: 'soin', valeur: f.valeur ?? Math.round(vie * (genre === 'pain' ? 0.11 : 0.45)) };
    if (genre === 'plat') {
      const p = PLATS[f.donne ?? ''];
      if (!p) a.carnet.faute(`${champ}.donne`, `ce plat donne ${f.donne ? `« ${f.donne} » : inconnu` : 'quoi '}`, parmi(f.donne ?? '', Object.keys(PLATS), 'Un plat donne'));
      else effet = { type: 'bonus', carac: p.carac, valeur: f.valeur ?? Math.max(1, Math.round(p.valeur(niveau))), minutes: 12 };
    }
    ajouterObjet(a, {
      ...base, type: 'consommable', niveau, prix: f.prix ?? prix(niveau, genre === 'pain' ? 0.6 : genre === 'soupe' ? 1 : 2), icone: f.icone || !DESSINS_DES_PLATS[id] ? (i => (f.icone ? i : { ...i, couleurs: aTable(i.couleurs, genre) }))(icone(genre === 'pain' ? 'pain-de-route' : genre === 'soupe' ? 'soupe-bol' : 'tarte')) : lireIcone(a, DESSINS_DES_PLATS[id], champ, []),
      consommable: genre === 'pain' ? { usage: 'les-deux', effets: [effet], parCombat: 3 } : { usage: 'hors-combat', effets: [effet] }
    }, champ);
    semer(a, f.sur, id, `${champ}.sur`, 8);
    return;
  }
  const emplacement = genre as EmplacementObjet, niveau = f.niveau ?? (classe ? a.n0 : Math.min(a.n1, a.n0 + 2 + 2 * rangs.pieces++));
  if (!f.profil) { a.carnet.faute(`${champ}.profil`, `« ${f.nom} » n'a pas de profil`, 'Par exemple { "T": 2, "victuailles": 1 }.'); return; }
  if (genre === 'mascotte') { a.carnet.faute(`${champ}.genre`, 'une mascotte vient du casting', 'Décris le compagnon de la zone dans « compagnon ».'); return; }
  monterPiece(a, {
    id, nom: f.nom, emplacement, niveau, qualite: classe ? 'metier' : (f.qualite as Qualite | undefined) ?? 'soigne', couleurs: f.couleurs ?? teintes, profil: f.profil, piece: { texte: f.texte, allure: f.allure ?? f.icone, plus: f.plus, prix: f.prix, change: f.change }, champ,
    ...(genre === 'outil' ? { famille: familleOutil(famille), coup: f.coup } : {}), ...(classe ? { classe } : {})
  });
  semer(a, f.sur, id, `${champ}.sur`, 2);
}

// ---------------------------------------------------------------------------------------------------------------------
// Tout ce qui précède, dans l'ordre
// ---------------------------------------------------------------------------------------------------------------------

export function monterObjets(a: Atelier): void {
  const milieu = Math.round((a.n0 + a.n1) / 2), ressource = (o: { id: string; nom: string; icone?: string; couleurs?: string[] } | undefined, sousType: string, niveau: number, facteur: number) => {
    if (!o) return;
    const f = ditDe(a, o.id), n = f.niveau ?? niveau;
    ajouterObjet(a, {
      id: o.id, nom: insecables(o.nom), type: 'ressource', sousType, niveau: n, prix: f.prix ?? prix(n, facteur), texte: texteDe(a, o.id, o.nom, f),
      icone: f.icone ? lireIcone(a, f.icone, `objets.${o.id}.icone`, o.couleurs ?? ['#C9A66B']) : { forme: o.icone ?? 'coffret', couleurs: o.couleurs ?? ['#C9A66B'] }
    }, `objets.${o.id}`);
    semer(a, f.sur, o.id, `objets.${o.id}.sur`, 20);
  };
  for (const m of a.adversaires) ressource(m.ressource, 'monstre', m.rare ? a.n1 : milieu, m.rare ? PRIX.ressource.rare : PRIX.ressource['peu-commune']);
  for (const b of a.boss) ressource(b.ressource, 'boss', a.n1, PRIX.ressource.boss);
  if (a.k.bossSecret) ressource(a.k.bossSecret.ressource, 'boss', a.k.bossSecret.niveau, PRIX.ressource.boss);
  for (const r of a.k.recoltes ?? []) ressource(r.objet, 'recolte', r.niveau ?? a.n0, PRIX.ressource.commune);
  for (const d of a.donjons) if (d.cle) {
    const f = ditDe(a, d.cle.id), n = f.niveau ?? Math.max(1, a.n1 - 1), teintes = [a.k.palette?.accent ?? '#C9A66B', a.k.palette?.ombre ?? '#5E4A33'];
    ajouterObjet(a, {
      id: d.cle.id, nom: insecables(d.cle.nom), type: 'cle', niveau: n, prix: f.prix ?? prix(n, PRIX.cle), texte: texteDe(a, d.cle.id, d.cle.nom, f),
      icone: f.icone ? lireIcone(a, f.icone, `objets.${d.cle.id}.icone`, teintes) : { forme: 'cle', couleurs: teintes }
    }, `objets.${d.cle.id}`);
    semer(a, f.sur, d.cle.id, `objets.${d.cle.id}.sur`, 3);
  }
  if (a.k.panoplie) monterPanoplie(a, a.k.panoplie, a.f.panoplie, 'panoplie', { qualite: 'artisan' });
  if (a.k.panoplieBoss) monterPanoplie(a, a.k.panoplieBoss, a.f.panoplieBoss, 'panoplieBoss', { qualite: 'boss', niveau: a.boss.length > 1 ? borner(a.n1 - 4, a.n0, a.n1) : a.n1 });
  if (a.k.panoplieBossFinal) monterPanoplie(a, a.k.panoplieBossFinal, a.f.panoplieBossFinal, 'panoplieBossFinal', { qualite: 'boss', niveau: a.n1 });
  monterCompagnon(a);
  const rangs = { plats: 0, pieces: 0 };
  (a.f.nouveaux ?? []).forEach((n, i) => monterNouveau(a, n, `nouveaux[${i}]`, rangs));
  // La Fève légendaire : au bout du chapitre, ou sur l'Élé-Clair. La fiche peut réécrire son texte dans « objets ».
  const feve = feveDe(a.zone, a.n1);
  if (feve) {
    const f = ditDe(a, feve.objet.id);
    ajouterObjet(a, { ...feve.objet, ...(f.texte ? { texte: insecables(f.texte) } : {}) }, 'feve');
    if (!feve.boss && a.annonces[0]) a.cadeaux.set(a.annonces[0].id, { objets: [], feve: feve.objet.id });
  }
  for (const id of Object.keys(a.f.objets ?? {})) if (!a.employes.has(id)) a.carnet.faute(`objets.${id}`, `« ${id} » n'est ni une ressource ni une clé de cette zone`, parmi(id, a.employes, 'Attendus'));
}

/** Le butin d'un monstre : sa ressource, une denrée du pays, une pièce de la panoplie, et ce que la fiche ajoute. */
export function butinDe(a: Atelier, id: string, rang: number, rare: boolean): ButinDef[] {
  const m = a.adversaires.find(x => x.id === id), l: ButinDef[] = [], ajouter = (b: ButinDef) => { if (a.objets.has(b.objet) && !l.some(x => x.objet === b.objet)) l.push(b); };
  if (m?.ressource) ajouter({ objet: m.ressource.id, taux: rare ? 100 : 55, n: [1, 2] });
  const denrees = a.communs.recoltes.filter(r => r.metier !== 'pecheur' && r.niveau <= a.n0).sort((x, y) => y.niveau - x.niveau).slice(0, 4), d = denrees[rang % Math.max(1, denrees.length)];
  if (d && m) ajouter({ objet: d.objet, taux: 18 });
  const pieces = a.panoplies.find(p => p.id === a.k.panoplie?.id)?.pieces ?? [];
  if (m && pieces.length) ajouter({ objet: pieces[rang % pieces.length]!, taux: rare ? 6 : 1.5 });
  for (const b of a.butins.get(id) ?? []) ajouter(b);
  return l;
}
/** `i` : son rang parmi les boss du pays ; −1 pour le boss secret, qui n'a pas de panoplie. */
export function butinBoss(a: Atelier, id: string, i: number): ButinDef[] {
  const b = i < 0 ? a.k.bossSecret! : a.boss[i]!, l: ButinDef[] = [], panoplie = [a.k.panoplieBoss, a.k.panoplieBossFinal][i]?.id;
  if (b.ressource) l.push({ objet: b.ressource.id, taux: 100, n: [2, 3] });
  for (const p of (panoplie && a.panoplies.find(x => x.id === panoplie)?.pieces) || []) l.push({ objet: p, taux: 12 });
  for (const x of a.butins.get(id) ?? []) if (!l.some(y => y.objet === x.objet)) l.push(x);
  return l;
}
/** Lignes « butin » d'un monstre dans sa fiche : « sable-fin 60% x1-2 », et « quete … » pour un objet de quête. */
export function butinEcrit(a: Atelier, lignes: string[] | undefined, champ: string): ButinDef[] {
  return (lignes ?? []).map((brut, i) => {
    const m = /^(.*?)\s+quete\s+(\S+)$/.exec(brut.trim()), { reste, taux, n } = lireTaux(m ? m[1]! : brut), ici = `${champ}[${i}]`;
    if (taux === null) a.carnet.faute(ici, `« ${brut} » : il manque le taux`, 'Écris « nom-de-l-objet 25% x1-2 ».');
    return { objet: idObjet(a, reste, ici), taux: taux ?? 10, ...(n ? { n } : {}), ...(m ? { quete: idQuete(a, m[2]!, ici) } : {}) };
  });
}
