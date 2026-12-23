// Les sorts des monstres : de la notation courte des fiches (docs/CONTENU.md, « Les sorts ») au SortDef complet du contrat.
import type { ElementSort } from '../../src/types/commun';
import type { Brique, CaracBonus, CibleSort, CommisDef, ComportementIA, EtatId, FormeLancer, FormeZone, SortDef, ZoneSort } from '../../src/types/contenu';
import { insecables } from '../lib/textes';
import { slug } from '../validation/forme';
import { ICONES_SORTS, parcourir, verifierSort } from '../validation/sorts';
import { parmi, type Carnet } from './carnet';

export interface CommisCourt {
  nom: string; victuailles?: number; cm?: number; pas?: number; comportement?: ComportementIA; dessin?: string; coup?: string; sorts?: (string | SortCourt)[]; rideau?: number; fauxFuyant?: number;
}
export interface SortCourt {
  /** Tout le sort sur une ligne ; les autres champs le complètent. */
  sort?: string;
  nom?: string; texte?: string; cm?: number; portee?: string | number; zone?: string; effets: string | string[]; relance?: number; attente?: number; parTour?: number; parCible?: number;
  cible?: CibleSort; touche?: 'ennemis' | 'allies'; element?: ElementSort; priorite?: number; maitre?: number; plafond?: number; icone?: string; commis?: CommisCourt;
}

export interface QuiLance {
  /** Identifiant du monstre : il commence celui de chaque sort. */
  id: string; nom: string; element: ElementSort;
  /** « Boule de pâte : pousse sa boule… » : l'idée du casting, qui donne nom et texte par défaut. */
  idee?: string;
  /** Dessins que ses Commis peuvent prendre. */
  dessins: readonly string[];
}

const FORMES: readonly FormeZone[] = ['case', 'croix', 'rond', 'anneau', 'ligne', 'travers', 'cone', 'demi-rond', 'carre', 'terrain'];
const LANCERS: readonly FormeLancer[] = ['ligne', 'diagonale', 'ligne+diagonale'];
/** États que pose un monstre, avec leur durée ordinaire. `valeur` et `puissance` : ce que veut dire leur nombre. */
const ETATS: Partial<Record<EtatId, { tours: number; nombre?: 'puissance' | 'valeur' | 'couches'; defaut?: number }>> = {
  brule: { tours: 2, nombre: 'puissance', defaut: 0.3 }, ramolli: { tours: 1, nombre: 'couches' }, enracine: { tours: 1 }, plante: { tours: 1 }, glissant: { tours: 1 }, derobe: { tours: 1 },
  attendri: { tours: 2, nombre: 'couches' }, etourdi: { tours: 1 }, invulnerable: { tours: 1 }, silence: { tours: 1 }, marque: { tours: 2, nombre: 'valeur', defaut: 20 }, pesant: { tours: 2 },
  aveugle: { tours: 1, nombre: 'valeur', defaut: 2 }
};
/** États qui aident celui qui les reçoit. */
const BONS_ETATS: readonly EtatId[] = ['glissant', 'derobe', 'plante', 'invulnerable'];
const CARACS: Record<string, CaracBonus> = {
  degats: 'degatsPct', pas: 'pas', cm: 'cm', rayon: 'rayon', conservation: 'conservation', maitre: 'coupDeMaitre', rideau: 'rideau', 'faux-fuyant': 'fauxFuyant', remontant: 'remontant',
  levure: 'levure'
};
const QUI = ['soi', 'allies', 'cible', 'ennemis'] as const;
const CONDITIONS: Record<string, string> = { dos: 'dansLeDos', contact: 'auContact', blessee: 'cibleBlessee', tombe: 'cibleTombe' };
const VERBES = ['degats', 'soin', 'bouclier', 'pousse', 'attire', 'ramene', 'bond', 'echange', 'dans-le-dos', 'retire', 'vole', 'gain-cm', 'entame', 'rebond', 'renforce', 'dissipe', 'si', 'pose', 'invoque'];
const EFFETS_CONNUS = [...VERBES, ...Object.keys(ETATS)];
/** Puissance à calculer quand tout le sort est connu. */
const AUTO = -1;

interface Mots { brut: string; nombres: number[]; pct: number[]; tours?: number; fois?: number; mots: string[] }
const lireNombre = (t: string): number => Number(t.replace(',', '.').replace('%', '').replace('+', ''));

function decouper(brut: string): Mots {
  const m: Mots = { brut, nombres: [], pct: [], mots: [] };
  for (const t of brut.trim().split(/\s+/).filter(Boolean)) {
    if (/^\d+t$/.test(t)) m.tours = parseInt(t, 10);
    else if (/^[x×]\d+$/.test(t)) m.fois = Number(t.slice(1));
    else if (/^\d+[x×]$/.test(t)) m.fois = parseInt(t, 10);
    else if (/^[+-]?\d+([.,]\d+)?%$/.test(t)) m.pct.push(lireNombre(t));
    else if (/^[+-]?\d+([.,]\d+)?$/.test(t)) m.nombres.push(lireNombre(t));
    else m.mots.push(t.toLowerCase());
  }
  return m;
}
const arrondi = (x: number, pas = 0.05): number => Math.round(Math.round(x / pas) * pas * 1000) / 1000;

/** « 1-6 ligne sans-vue », « contact », « soi », « 5 ». */
export function lirePortee(brut: string | number, champ: string, k: Carnet): { min: number; max: number; lancer: FormeLancer; vue: boolean } {
  const [tete = '', ...reste] = String(brut).trim().split(/\s+/), r = { min: 1, max: 1, lancer: 'libre' as FormeLancer, vue: true };
  if (tete === 'soi') r.min = r.max = 0;
  else if (/^\d+$/.test(tete)) { r.max = Number(tete); r.min = Math.min(1, r.max); }
  else if (/^\d+[-à]\d+$/.test(tete)) { const [a, b] = tete.split(/[-à]/).map(Number) as [number, number]; r.min = Math.min(a, b); r.max = Math.max(a, b); if (a > b) k.faute(champ, `portée à l'envers : « ${tete} »`, `Écris « ${b}-${a} ».`); }
  else if (tete !== 'contact') k.faute(champ, `je ne comprends pas la portée « ${brut} »`, 'Écris « soi », « contact », « 5 » (de 1 à 5) ou « 2-6 », puis si besoin « ligne », « diagonale », « ligne+diagonale », « sans-vue ».');
  for (const m of reste) {
    if (m === 'sans-vue') r.vue = false;
    else if ((LANCERS as readonly string[]).includes(m)) r.lancer = m as FormeLancer;
    else k.faute(champ, `« ${m} » ne va pas dans une portée`, parmi(m, [...LANCERS, 'sans-vue']));
  }
  return r;
}
/** « croix 2 », « ligne 3 », « rond 1 sans-centre », « terrain ». */
export function lireZone(brut: string, champ: string, k: Carnet): ZoneSort {
  const m = decouper(brut), forme = m.mots.find(x => (FORMES as readonly string[]).includes(x)) as FormeZone | undefined;
  for (const x of m.mots) if (x !== forme && x !== 'sans-centre' && x !== 'plein') k.faute(champ, `« ${x} » ne va pas dans une zone`, parmi(x, [...FORMES, 'sans-centre', 'plein']));
  if (!forme) { if (!m.mots.length) k.faute(champ, `zone sans forme : « ${brut} »`, `Écris par exemple « croix 1 ». Formes : ${FORMES.join(', ')}.`); return { forme: 'case', taille: 0 }; }
  if (forme === 'case' || forme === 'terrain') return { forme, taille: 0 };
  const z: ZoneSort = { forme, taille: m.nombres[0] ?? 1 };
  if (m.mots.includes('sans-centre')) z.tailleMin = 1;
  if (m.mots.includes('plein')) z.baisse = false;
  return z;
}

/** Coupe « a + b + c » sans entrer dans ce qui suit « : » (tout ce qui suit appartient à la pose ou au « si »). */
function separer(brut: string): string[] {
  const i = brut.indexOf(':'), tete = i < 0 ? brut : brut.slice(0, i), morceaux = tete.split(/\s\+\s/);
  if (i >= 0) morceaux[morceaux.length - 1] += brut.slice(i);
  return morceaux.map(s => s.trim()).filter(Boolean);
}

class Lecteur {
  constructor(readonly k: Carnet, readonly q: QuiLance, readonly court: SortCourt, readonly champ: string) {}

  liste(brut: string | string[], champ: string): Brique[] {
    if (Array.isArray(brut)) return brut.flatMap((t, i) => (typeof t === 'string' ? separer(t).flatMap(m => this.effet(m, `${champ}[${i}]`)) : (this.k.faute(`${champ}[${i}]`, 'un effet s\'écrit en texte', 'Par exemple « degats 1 ».'), [])));
    return typeof brut === 'string' ? separer(brut).flatMap(m => this.effet(m, champ)) : (this.k.faute(champ, 'il manque les effets', 'Par exemple ["degats", "pousse 2"].'), []);
  }

  effet(brut: string, champ: string): Brique[] {
    const deux = brut.indexOf(':'), m = decouper(deux < 0 ? brut : brut.slice(0, deux)), suite = deux < 0 ? null : brut.slice(deux + 1).trim(), k = this.k;
    const faute = (message: string, correction: string) => { k.faute(champ, message, correction); return [] as Brique[]; };
    const signe = /^[+-]\s*\d/.test(brut.trim());
    if (signe) return this.bonus(m, champ);
    const verbe = m.mots.shift() ?? '';
    const n = (defaut?: number): number | undefined => m.nombres.shift() ?? defaut;
    const dire = (attendu: string) => faute(`« ${brut} » : je ne comprends pas`, `Écris par exemple « ${attendu} ».`);
    const fini = (l: Brique[]): Brique[] => {
      const reste = [...m.mots, ...m.nombres.map(String), ...m.pct.map(p => `${p}%`)];
      if (reste.length) k.faute(champ, `« ${reste.join(' ')} » est de trop dans « ${brut} »`, 'Retire-le, ou sépare les effets : un par texte.');
      if (suite !== null && verbe !== 'si' && verbe !== 'pose') k.faute(champ, `« ${verbe} » ne prend pas d'effets après « : »`, 'Seuls « si » et « pose » en prennent.');
      return l;
    };
    const entier = (x: number | undefined, defaut: number): number => { const v = x ?? defaut; if (!Number.isInteger(v) || v < 1) k.faute(champ, `« ${brut} » : un nombre entier est attendu`, 'Compte en cases, en tours ou en CM entiers.'); return Math.max(1, Math.round(v)); };
    switch (verbe) {
      case 'degats': {
        const el = m.mots.find(x => /^[festc]$/.test(x)); if (el) m.mots.splice(m.mots.indexOf(el), 1);
        const puissance = n(AUTO)!, b: Brique = { type: 'degats', puissance };
        if (el && el.toUpperCase() !== this.q.element) k.faute(champ, `« ${el.toUpperCase()} » : les dégâts ont l'élément du sort`, 'Mets « element » sur le sort entier.');
        return fini(Array.from({ length: Math.max(1, m.fois ?? 1) }, () => ({ ...b, ...(puissance === AUTO && (m.fois ?? 1) > 1 ? { puissance: AUTO / m.fois! } : {}) })));
      }
      case 'soin': return fini([{ type: 'soin', puissance: n(AUTO)! }]);
      case 'bouclier': return fini([{ type: 'bouclier', puissance: n(AUTO)!, tours: m.tours ?? 2 }]);
      case 'pousse': case 'attire': case 'ramene': return fini([{ type: verbe, cases: entier(n(), 1) }]);
      case 'bond': case 'echange': case 'dans-le-dos': return fini([{ type: verbe }]);
      case 'retire': case 'vole': {
        const quoi = m.mots.shift();
        if (verbe === 'vole' && quoi === 'victuailles') return fini([{ type: 'vole', quoi, part: m.pct.shift() ?? 50 }]);
        if (quoi !== 'pas' && quoi !== 'cm') return dire(verbe === 'vole' ? 'vole 1 cm » ou « vole 30% victuailles' : 'retire 2 pas');
        return fini([{ type: verbe, quoi, n: entier(n(), 1) }]);
      }
      case 'gain-cm': { const qui = m.mots.shift() ?? 'soi'; return qui === 'soi' || qui === 'allies' ? fini([{ type: 'gainCM', n: entier(n(), 1), qui }]) : dire('gain-cm 1 allies'); }
      case 'entame': return fini([{ type: 'entame', part: m.pct.shift() ?? 10, tours: m.tours ?? 2 }]);
      case 'rebond': return fini([{ type: 'rebond', fois: m.fois ?? entier(n(), 1), rayon: entier(n(), 2), part: m.pct.shift() ?? 50 }]);
      case 'renforce': {
        const quoi = m.mots.shift();
        if (!quoi) return dire('renforce coup-de-corne 50% 2t');
        return fini([{ type: 'renforce', quoi: quoi.includes(':') || quoi.includes('.') ? quoi : `${this.q.id}.${slug(quoi)}`, valeur: m.pct.shift() ?? 50, tours: m.tours ?? 2, fois: m.fois ?? 0 }]);
      }
      case 'dissipe': { const quoi = m.mots.shift() ?? 'bonus'; return ['bonus', 'boucliers', 'etats', 'tout'].includes(quoi) ? fini([{ type: 'dissipe', quoi }]) : dire('dissipe bonus'); }
      case 'si': {
        const quoi = m.mots.shift() ?? '', condition = CONDITIONS[quoi];
        if (!condition || !suite) return faute(`« ${brut} » : ${condition ? 'il manque ce qui arrive alors' : `condition inconnue « ${quoi} »`}`, `Écris « si dos : degats 0.5 ». ${parmi(quoi, Object.keys(CONDITIONS), 'Conditions')}`);
        return fini([{ type: 'si', condition, effets: this.liste(suite, champ) }]);
      }
      case 'pose': return this.pose(m, suite, brut, champ);
      case 'invoque': return fini([{ type: 'invoque', commis: this.commis(this.court.commis, `${this.champ}.commis`) }]);
      default: {
        const e = ETATS[verbe as EtatId];
        if (!e) return faute(`effet inconnu « ${verbe || brut} »`, parmi(verbe, EFFETS_CONNUS, 'Effets'));
        const b: Brique = { type: 'etat', etat: verbe as EtatId, tours: m.tours ?? e.tours };
        if (e.nombre) {
          const v = n() ?? m.pct.shift() ?? e.defaut;
          if (v !== undefined) b[e.nombre] = v;
        }
        return fini([b]);
      }
    }
  }

  bonus(m: Mots, champ: string): Brique[] {
    const valeur = m.nombres.shift() ?? m.pct.shift() ?? 0, mot = m.mots.shift() ?? '', carac = CARACS[mot], qui = m.mots.shift();
    if (!carac) { this.k.faute(champ, `« ${m.brut} » : caractéristique inconnue « ${mot} »`, `${parmi(mot, Object.keys(CARACS), 'Permises')} Exemple : « +20% degats 2t allies ».`); return []; }
    if (qui && !(QUI as readonly string[]).includes(qui)) this.k.faute(champ, `« ${qui} » : pour qui ?`, parmi(qui, QUI));
    if (m.mots.length || m.nombres.length) this.k.faute(champ, `« ${[...m.mots, ...m.nombres].join(' ')} » est de trop dans « ${m.brut} »`, 'Un bonus s\'écrit « +2 pas 1t soi ».');
    // `qui` est décidé à la fin, quand on sait à qui s'adresse le sort.
    return [{ type: 'bonus', carac, valeur, tours: m.tours ?? 1, ...(qui ? { qui: qui as (typeof QUI)[number] } : {}) } as Brique];
  }

  pose(m: Mots, suite: string | null, brut: string, champ: string): Brique[] {
    const quoi = m.mots.shift() ?? '', k = this.k;
    if (!['nappe', 'piege', 'fournee'].includes(quoi)) { k.faute(champ, `on ne pose pas « ${quoi} »`, `${parmi(quoi, ['nappe', 'piege', 'fournee'])} Exemple : « pose nappe croix 1 2t entree : degats 0.4 ».`); return []; }
    if (!suite) { k.faute(champ, `« ${brut} » : il manque ce que fait la pose`, 'Écris-le après « : », par exemple « pose piege : degats 0.8 + enracine ».'); return []; }
    const declenche = m.mots.find(x => ['debut', 'entree', 'fin'].includes(x)); if (declenche) m.mots.splice(m.mots.indexOf(declenche), 1);
    const zone = m.mots.length ? lireZone([...m.mots, ...m.nombres].join(' '), champ, k) : { forme: 'case' as const, taille: 0 };
    const effets = this.liste(suite, champ), genre = genreDe(effets);
    return [{
      type: 'pose', quoi, tours: m.tours ?? (quoi === 'fournee' ? 1 : 2), ...(quoi === 'nappe' ? { declenche: (declenche ?? 'entree') as 'debut' | 'entree' | 'fin' } : {}),
      zone, touche: genre ?? 'ennemis', maitre: 0 as unknown as [number, number], effets
    }];
  }

  commis(c: CommisCourt | undefined, champ: string): CommisDef {
    const k = this.k, nom = c?.nom ?? 'Commis', dessin = c?.dessin ?? (this.q.dessins.includes(slug(nom)) ? slug(nom) : this.q.id);
    if (!c) k.faute(champ, '« invoque » sans Commis', 'Ajoute au sort "commis": { "nom": "…", "victuailles": 0.3, "coup": "nom de son coup" }.');
    else if (c.dessin && !this.q.dessins.includes(c.dessin)) k.faute(`${champ}.dessin`, `aucun dessin « ${c.dessin} »`, parmi(c.dessin, this.q.dessins, 'Dessins'));
    const id = slug(nom), courts: (string | SortCourt)[] = c?.sorts ?? [{ nom: c?.coup ?? 'Petit coup', effets: 'degats 0.5', texte: '' }];
    const sorts = courts.map((s, i) => compilerSort(s, { ...this.q, id, nom, idee: undefined }, `${champ}.sorts[${i}]`, k)).filter(s => !!s);
    return {
      nom: insecables(nom), dessin, victuailles: 1, victuaillesPuissance: c?.victuailles ?? 0.3, cm: c?.cm ?? 3, pas: c?.pas ?? 3, ouverture: 0, rideau: c?.rideau ?? 0, fauxFuyant: c?.fauxFuyant ?? 0,
      comportement: c?.comportement ?? 'colle', sorts
    };
  }
}

/** Le sort aide-t-il ou attaque-t-il ? null : ni l'un ni l'autre (un bond, une invocation). */
function genreDe(effets: readonly Brique[]): 'ennemis' | 'allies' | null {
  let bon = false;
  for (const b of effets) {
    if (['degats', 'pousse', 'attire', 'retire', 'vole', 'entame', 'rebond'].includes(b.type)) return 'ennemis';
    if (b.type === 'etat') { if (!BONS_ETATS.includes(b.etat!)) return 'ennemis'; bon = true; }
    if (b.type === 'bonus') { if (b.valeur! < 0 && b.qui !== 'soi' && b.qui !== 'allies') return 'ennemis'; if (b.qui !== 'soi') bon = true; }
    if (b.type === 'si' && genreDe(b.effets ?? []) === 'ennemis') return 'ennemis';
    if (['soin', 'bouclier', 'ramene'].includes(b.type)) bon = true;
  }
  return bon ? 'allies' : null;
}
const contient = (effets: readonly Brique[], ...types: Brique['type'][]): boolean => { let oui = false; parcourir(effets as Brique[], b => { if (types.includes(b.type)) oui = true; }); return oui; };
const direct = (effets: readonly Brique[], type: Brique['type']): boolean => effets.some(b => b.type === type || (b.type === 'si' && direct(b.effets ?? [], type)));

/** Ce que vaut « degats » sans nombre : 0,9 coup de référence pour 3 CM au contact ; moins de loin, en zone ou avec un effet gênant ; plus avec une relance. */
function puissanceAuto(type: Brique['type'], cm: number, max: number, zone: ZoneSort, relance: number, genant: number, pose: boolean): number {
  const loin = max >= 5 ? 0.85 : max >= 2 ? 0.92 : 1, large = zone.forme === 'case' ? 1 : zone.taille >= 2 || zone.forme === 'terrain' ? 0.75 : 0.85;
  const repos = 1 + 0.12 * Math.min(3, relance), base = cm / 3;
  if (type === 'soin') return arrondi(base * 1.1 * large * repos);
  if (type === 'bouclier') return arrondi(base * 1.1 * large * repos);
  return Math.max(0.1, arrondi(base * 0.9 * loin * large * repos * 0.85 ** Math.min(2, genant) * (pose ? 0.7 : 1)));
}

/** L'image commune qui ressemble le plus au sort : d'abord ce que dit son nom, puis ce qu'il fait (mêmes mots que src/rendu/icones.ts). */
function iconeDuSort(nom: string, effets: readonly Brique[], cible: CibleSort, max: number, zone: ZoneSort, element: ElementSort): string {
  const t = slug(nom), a = (...types: Brique['type'][]) => contient(effets, ...types), etat = (...l: EtatId[]) => effets.some(b => b.type === 'etat' && l.includes(b.etat!));
  const mots: [RegExp, string][] = [
    [/(^|-)(griffe|griffes|pince|pinces)/, 'griffes'], [/morsure|croc|(^|-)mord|(^|-)dent|croque/, 'morsure'], [/charge|corne|ruee|belier|galop/, 'charge'], [/crach|bave|eclabou|glu(-|$)/, 'crachat'],
    [/(^|-)cri(-|$)|hurl|chant|meugl|klaxon|sirene|(^|-)bele/, 'cri'], [/venin|poison|moisi|rance|dard/, 'venin'], [/racine|liane|filet|toile(-|$)/, 'racines'], [/carapace|coquille|armure|croute|voile/, 'carapace'],
    [/regard|oeil|yeux|hypno/, 'regard'], [/queue|fouet|balai/, 'queue'], [/bond|saut|plong/, 'bond'], [/(^|-)gel|glace|givre|neige|froid/, 'gel'], [/eclair|etincel|foudre|neon|decharge/, 'etincelle']
  ];
  for (const [r, i] of mots) if (r.test(t)) return i;
  if (a('soin')) return 'soin';
  if (a('bouclier') || etat('invulnerable', 'plante')) return 'carapace';
  if (a('invoque') || (genreDe(effets) === 'allies' && a('bonus', 'gainCM'))) return 'renfort';
  if (a('bond', 'dans-le-dos', 'echange') || etat('derobe', 'glissant')) return 'bond';
  if (etat('enracine') || a('attire')) return 'racines';
  if (etat('silence', 'etourdi')) return 'cri';
  if (etat('aveugle', 'marque')) return 'regard';
  if (etat('ramolli') || (a('pose') && element === 'E')) return element === 'E' ? 'gel' : 'crachat';
  if (max <= 1 && a('pousse')) return 'charge';
  if (zone.forme === 'travers' || (cible === 'soi' && a('degats'))) return 'queue';
  if (max > 1) return ({ F: 'jet', E: 'crachat', T: 'jet', S: 'cri', C: 'etincelle', N: 'jet' } as const)[element];
  return 'griffes';
}

/** Coupe « Nom : phrase. » ; les guillemets autour du nom s'en vont, la phrase prend une majuscule. */
export function lireIdee(idee: string | undefined): { nom: string; texte: string } {
  if (!idee) return { nom: '', texte: '' };
  const m = /^\s*(«[^»]*»|[^:]*?)\s*:\s*(.*)$/s.exec(idee);
  if (!m) return { nom: idee.trim(), texte: '' };
  const nom = m[1]!.replace(/^«\s*|\s*»$/g, '').trim(), texte = m[2]!.trim();
  return { nom, texte: texte.charAt(0).toUpperCase() + texte.slice(1) };
}

const EXEMPLE = '« Boule de pâte | 3 cm, 1-5 ligne, relance 2 : degats + pousse 2 | Le premier touché recule de deux cases. »';
const REGLAGES = '« 1-5 ligne » (portée), « croix 1 » (zone), « relance 2 », « attente 1 », « 2 par tour », « 1 par cible », « allies » ou « ennemis », « cible allie », « element F », « maitre 10 », « priorite 2 », « plafond 2 », « icone cri »';
/** « Nom | 3 cm, 1-5 ligne, relance 2 : degats + pousse 2 | Texte. » : le nom et le texte manquent s'ils viennent du casting. */
export function lireSort(brut: unknown, champ: string, k: Carnet): SortCourt | null {
  if (brut && typeof brut === 'object' && !Array.isArray(brut)) {
    const { sort, ...reste } = brut as SortCourt;
    if (sort === undefined) return reste as SortCourt;
    const l = lireSort(sort, `${champ}.sort`, k);
    return l && { ...l, ...reste };
  }
  if (typeof brut !== 'string') { k.faute(champ, 'un sort est une ligne de texte', `Par exemple ${EXEMPLE}.`); return null; }
  const morceaux = brut.split('|').map(t => t.trim()), i = morceaux.findIndex(t => /^\d+\s*cm\b/i.test(t)), m = i < 0 ? null : /^(.*?)\s:\s(.*)$/s.exec(morceaux[i]!);
  if (!m || i > 1 || morceaux.length > i + 2) { k.faute(champ, i < 0 ? 'ce sort ne dit pas ce qu\'il coûte' : 'sort illisible', `Écris « Nom | réglages : effets | texte », en commençant les réglages par les CM : ${EXEMPLE}.`); return null; }
  const r: SortCourt = { effets: m[2]!.trim(), ...(i ? { nom: morceaux[0]! } : {}), ...(morceaux[i + 1] ? { texte: morceaux[i + 1]! } : {}) };
  for (const t of m[1]!.split(',').map(x => x.trim()).filter(Boolean)) {
    const [mot = '', ...suite] = t.split(/\s+/), arg = suite.join(' '), n = Number(suite[0]?.replace(',', '.')), nombre = Number.isFinite(n) && suite.length === 1;
    if (/^\d+\s*cm$/i.test(t)) r.cm = parseInt(t, 10);
    else if (/^\d+ par tour$/.test(t)) r.parTour = parseInt(t, 10);
    else if (/^\d+ par cible$/.test(t)) r.parCible = parseInt(t, 10);
    else if (mot === 'soi' || mot === 'contact' || /^\d+([-à]\d+)?$/.test(mot)) r.portee = t;
    else if ((FORMES as readonly string[]).includes(mot)) r.zone = t;
    else if (mot === 'relance' && nombre) r.relance = n;
    else if (mot === 'attente' && nombre) r.attente = n;
    else if (mot === 'maitre' && nombre) r.maitre = n;
    else if (mot === 'priorite' && nombre) r.priorite = n;
    else if (mot === 'plafond' && nombre) r.plafond = n;
    else if ((mot === 'allies' || mot === 'ennemis') && !arg) r.touche = mot;
    else if (mot === 'cible' && arg) r.cible = arg as CibleSort;
    else if (mot === 'element' && arg) r.element = arg as ElementSort;
    else if (mot === 'icone' && arg) r.icone = arg;
    else k.faute(champ, `réglage de sort inconnu « ${t} »`, `Séparés par des virgules : ${REGLAGES}.`);
  }
  return r;
}

const CHAMPS = ['nom', 'texte', 'cm', 'portee', 'zone', 'effets', 'relance', 'attente', 'parTour', 'parCible', 'cible', 'touche', 'element', 'priorite', 'maitre', 'plafond', 'icone', 'commis'];

export function compilerSort(brut: string | SortCourt, q: QuiLance, champ: string, k: Carnet): SortDef | null {
  const avant = k.fautes.length, court = lireSort(brut, champ, k);
  if (!court) return null;
  for (const c of Object.keys(court)) if (!CHAMPS.includes(c)) k.faute(`${champ}.${c}`, `le champ « ${c} » n'existe pas dans un sort`, parmi(c, CHAMPS, 'Champs'));
  const idee = lireIdee(q.idee), nom = insecables(court.nom ?? idee.nom), texte = insecables(court.texte ?? idee.texte);
  if (!nom) { k.faute(`${champ}.nom`, 'ce sort n\'a pas de nom', 'Le casting n\'en propose pas à ce rang : écris « nom » et « texte ».'); return null; }
  const element = court.element ?? q.element;
  if (!['F', 'E', 'T', 'S', 'C', 'N'].includes(element)) k.faute(`${champ}.element`, `élément inconnu « ${element} »`, 'F (Flambée), E (Eaudace), T (Terroir), S (Soufflé), C (Éclair), ou N sans dégâts.');
  const lecteur = new Lecteur(k, { ...q, element }, court, champ), effets = lecteur.liste(court.effets, `${champ}.effets`);
  const cm = court.cm ?? 3, zone = court.zone ? lireZone(court.zone, `${champ}.zone`, k) : { forme: 'case' as const, taille: 0 };
  const aDegats = direct(effets, 'degats'), aSoin = direct(effets, 'soin'), relance = court.relance ?? 0;
  let genre = genreDe(effets);
  const surPlace = contient(effets.filter(b => b.type !== 'si'), 'bond', 'invoque'), pose = effets.find(b => b.type === 'pose');
  // Portée par défaut : un coup se donne au contact ; un soutien porte à 4 cases, soi compris ; un bond ou une pose, à 4 cases.
  const p = lirePortee(court.portee ?? (surPlace ? '1-3' : pose ? '1-4' : genre === 'ennemis' ? 'contact' : genre === 'allies' && zone.forme === 'case' ? '0-4' : 'soi'), `${champ}.portee`, k);
  const cible: CibleSort = court.cible ?? (p.max === 0 ? 'soi' : surPlace || (pose && pose.quoi === 'piege') ? 'caseLibre' : pose ? 'case' : contient(effets, 'echange') && !aDegats ? 'combattant'
    : genre === 'allies' ? (zone.forme === 'case' ? 'allie' : 'case') : 'ennemi');
  // Un bonus sans destinataire va à celui que le sort aide, ou à celui qu'il gêne.
  const donner = (l: Brique[]): void => { for (const b of l) { if (b.type === 'bonus' && !b.qui) b.qui = b.valeur! < 0 ? 'cible' : cible === 'soi' && zone.forme === 'case' ? 'soi' : genre === 'ennemis' ? 'soi' : 'cible'; if (b.effets) donner(b.effets); } };
  donner(effets);
  genre = genreDe(effets);
  // Une durée se compte à la fin du tour de celui qui la porte : une protection d'un tour, prise pendant son tour, ne protégerait de rien.
  for (const b of effets) {
    const surSoi = b.type === 'bonus' ? b.qui === 'soi' : cible === 'soi' && zone.forme === 'case', protege = b.type === 'bouclier' || (b.type === 'etat' && ['derobe', 'plante', 'invulnerable'].includes(b.etat!)) || (b.type === 'bonus' && b.valeur! > 0 && ['conservation', 'rideau'].includes(b.carac!));
    if (surSoi && protege && b.tours === 1) {
      b.tours = 2;
      if (/\b1t\b/.test(String(court.effets))) k.conseil(champ, `« ${nom} » se protège pendant 1 tour : ce serait déjà fini quand l'adversaire joue`, 'Le montage a mis 2 tours. Écris « 2t ».');
    }
    if (b.type === 'retire' && b.n! > 2) k.conseil(champ, `« ${nom} » retire ${b.n} ${b.quoi === 'cm' ? 'CM' : 'Pas'}`, 'Un artisan n\'en perd jamais plus de 2 entre deux de ses tours : écris 2.');
  }
  // Lancé sur soi ou sur un ami sans rien d'hostile, il est des leurs, même s'il pose une nappe contre les autres : la nappe a son propre camp visé.
  const chezLesSiens = (cible === 'soi' || cible === 'allie') && zone.forme === 'case';
  const touche = court.touche ?? genre ?? (pose?.touche === 'ennemis' && !chezLesSiens ? 'ennemis' : 'allies');
  // Puissances laissées au calcul
  const genant = effets.filter(b => ['pousse', 'attire', 'retire', 'vole', 'rebond', 'entame', 'pose', 'bond', 'dans-le-dos'].includes(b.type) || (b.type === 'etat' && !BONS_ETATS.includes(b.etat!)) || (b.type === 'bonus' && b.valeur! < 0)).length;
  const calculer = (l: Brique[], z: ZoneSort, dansPose: boolean): void => {
    for (const b of l) {
      if (b.puissance !== undefined && b.puissance < 0) b.puissance = arrondi(puissanceAuto(b.type, cm, p.max, z, relance, genant, dansPose) * -b.puissance);
      if (b.effets) calculer(b.effets, b.type === 'pose' ? b.zone ?? z : z, dansPose || b.type === 'pose');
    }
  };
  calculer(effets, zone, false);
  const maitre = court.maitre ?? (aDegats || aSoin ? 5 : 0);
  for (const b of effets) if (b.type === 'pose') (b as { maitre: unknown }).maitre = direct(b.effets ?? [], 'degats') ? maitre || 5 : 0;
  const plafondPose = court.plafond ?? (pose ? 2 : undefined);
  const priorite = court.priorite ?? (!aDegats && !aSoin && relance > 0 && (genre || pose || contient(effets, 'invoque')) ? 2 : aDegats && relance > 1 ? 1.5 : undefined);
  const icone = court.icone ?? iconeDuSort(nom, effets, cible, p.max, zone, element);
  if (!ICONES_SORTS.includes(icone)) k.faute(`${champ}.icone`, `image de sort inconnue « ${icone} »`, parmi(icone, ICONES_SORTS, 'Images'));
  const s: SortDef = {
    id: `${q.id}.${slug(nom)}`, nom, niveau: 1, element: element === 'N' || aDegats || contient(effets, 'degats') ? element : court.element ?? q.element,
    cm, rayon: { min: cible === 'soi' ? 0 : p.min, max: p.max, modifiable: p.max > 1 }, lancer: p.lancer, vue: p.vue, cible,
    parTour: court.parTour ?? (aDegats && cm <= 3 && !relance ? 2 : 1), parCible: court.parCible ?? 0, relance, relanceInitiale: court.attente ?? 0, ...(plafondPose ? { plafondPose } : {}), maitre,
    zone, touche, effets, ...(texte ? { texte } : {}), ...(priorite ? { priorite } : {}), icone
  };
  // Ce que la notation laisse passer, le contrat des sorts le rattrape.
  if (k.fautes.length === avant) for (const pb of verifierSort(s, 'monstre')) if (pb.gravite === 'faute') k.faute(`${champ}${pb.ou ? ` (${pb.ou})` : ''}`, `« ${nom} » : ${pb.message}`, pb.correction);
  return s;
}
