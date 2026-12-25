// Remettre une sauvegarde en état : les nombres, les objets, les artisans. Tout se fait sur place et ne touche pas à ce qui est sain ;
// un artisan n'est jamais perdu, et ce que le contenu ne connaît plus est mis de côté au lieu d'être jeté.
import { contenuCourant } from '../donnees';
import { estChezSoi } from '../donnees/chez-soi';
import { horloge } from '../noyau/horloge';
import { deQui } from '../noyau/textes';
import { CLASSES, ELEMENTS, type ClasseId } from '../types/commun';
import type { CaracObjet } from '../types/contenu';
import type { Artisan, InstanceObjet } from '../types/etat';
import { caracteristiques, donneParUnPlat, pieces } from './caracteristiques';
import { apparenceSure, idNeuf, nomSur } from './compte';
import { BLE_MAX, ELEVAGE, EMPLACEMENTS, METIERS, NIVEAU_MAX, NOMS_CARAC, PILE_MAX, PLACES } from './constantes';
import { niveauPourXp, xpNiveau } from './courbes';
import { retirerInvalides } from './equipement';
import { portemanteauSur } from './portemanteau';
import type { CompteEtendu, MisDeCote } from './etendu';
import { niveauPourXpMetier, xpMetierNiveau } from './metiers';
import { defObjet, estBete, tirerObjet, type Stats } from './objets';
import { borner, entrees, estObjet } from './outils';
import { capitalTotal, capitalUtilise, capitalVide } from './points';
import { defQuete, quetesEnCours, totalObjectif } from './quetes';
import { carteDeDepart, caseDArrivee } from './voyage';

export type Brut = Record<string, unknown>;
/** Un chargement en cours : le compte qu'on remet en état, et ce qu'on en dira au joueur. */
export interface Atelier { compte: CompteEtendu; note(texte: string): void }

// ---------------------------------------------------------------------------------------------------------------------
// Valeurs simples
// ---------------------------------------------------------------------------------------------------------------------

export function lisible(v: unknown): number | null {
  const n = typeof v === 'string' && v.trim() !== '' ? Number(v) : v;
  return typeof n === 'number' && Number.isFinite(n) ? n : null;
}
/** Remet un nombre dans ses bornes. Vrai s'il était illisible ou hors bornes ; un champ absent se remplit sans bruit. */
export function nombreSur(o: Brut, cle: string, defaut: number, min = 0, max = Number.MAX_SAFE_INTEGER, rond = true): boolean {
  const v = o[cle], n = lisible(v), bon = n === null ? defaut : borner(rond ? Math.round(n) : n, min, max);
  if (bon !== v) o[cle] = bon;
  return v !== undefined && (n === null || n < min || n > max);
}
export const table = (o: Brut, cle: string): Brut => (estObjet(o[cle]) ? o[cle] : (o[cle] = {})) as Brut;
export const suite = (v: unknown): unknown[] => (Array.isArray(v) ? v : estObjet(v) ? Object.values(v) : []);

const TABLES = { objet: 'objets', quete: 'quetes', carte: 'cartes', donjon: 'donjons', monstre: 'monstres' } as const;
/** Le contenu connaît-il cet identifiant ? Une table vide n'a pas été chargée : on ne met alors rien de côté. */
export function connu(quoi: keyof typeof TABLES, id: unknown): id is string {
  const t = contenuCourant()[TABLES[quoi]] as Map<string, unknown>;
  return typeof id === 'string' && id !== '' && (!t.size || t.has(id));
}
export const deCote = (compte: CompteEtendu): MisDeCote => {
  const m = table(compte as unknown as Brut, 'misDeCote');
  if (!Array.isArray(m.objets)) m.objets = [];
  if (!Array.isArray(m.quetes)) m.quetes = [];
  return m as unknown as MisDeCote;
};

// ---------------------------------------------------------------------------------------------------------------------
// Objets
// ---------------------------------------------------------------------------------------------------------------------

/** Ce qu'il a fallu faire dans une liste d'objets, dit en une phrase par sorte de réparation. */
export class Bilan {
  oublies = 0; illisibles = 0; jets = 0; quantites = 0; doubles = 0;
  dire(at: Atelier, ou: string): void {
    const n = (v: number, un: string, plusieurs: string) => { if (v) at.note(`${ou} : ${v > 1 ? `${v} ${plusieurs}` : un}.`); };
    n(this.oublies, 'un objet n\'existe plus, il est mis de côté', 'objets n\'existent plus, ils sont mis de côté');
    n(this.illisibles, 'un objet illisible a été retiré', 'objets illisibles ont été retirés');
    n(this.jets, 'les valeurs d\'un équipement ont été mises à jour', 'équipements ont vu leurs valeurs mises à jour');
    n(this.quantites, 'une quantité impossible a été corrigée', 'quantités impossibles ont été corrigées');
    n(this.doubles, 'un objet en double a été démêlé', 'objets en double ont été démêlés');
  }
}
const pareils = (a: Brut, b: Brut): boolean => Object.keys(a).length === Object.keys(b).length && Object.keys(a).every(k => a[k] === b[k]);

/** Un exemplaire remis en état, ou null s'il n'y a rien à garder ici (illisible, ou mis de côté). */
export function exemplaireSur(at: Atelier, x: unknown, b: Bilan): InstanceObjet | null {
  const ref = !estObjet(x) ? '' : typeof x.ref === 'string' ? x.ref : typeof x.uid === 'string' ? x.uid.split('#')[0]! : '';
  if (!estObjet(x) || !ref) { b.illisibles++; return null; }
  const o = x as unknown as InstanceObjet, n = lisible(x.n);
  o.ref = ref;
  if (n !== null && Math.round(n) <= 0) { b.quantites++; return null; }
  if (nombreSur(x, 'n', 1, 1, PILE_MAX) || x.n !== n) b.quantites++;
  if (x.nouveau !== undefined && x.nouveau !== true) delete x.nouveau;
  if (!connu('objet', ref)) { deCote(at.compte).objets.push(o); b.oublies++; return null; }
  const def = defObjet(ref);
  if (!def) return o;
  if (!def.equipement) {
    o.uid = ref;
    delete o.stats; delete o.epices; delete o.repas;
    return o;
  }
  if (o.n !== 1) { o.n = 1; b.quantites++; }
  if (typeof x.uid !== 'string' || !x.uid) o.uid = `${ref}#retrouve`;
  // Le jet : ce qui se lit est gardé dans la fourchette de la fiche, le reste est retiré au hasard, toujours de la même façon.
  const lu = estObjet(x.stats) ? x.stats : {}, plages = entrees(def.equipement.stats), juste: Stats = {};
  const neuf = plages.some(([c]) => lisible(lu[c]) === null) ? tirerObjet(ref, o.uid).stats ?? {} : {};
  for (const [c, [p, q]] of plages) juste[c] = borner(Math.round(lisible(lu[c]) ?? neuf[c] ?? p), Math.min(p, q), Math.max(p, q));
  if (!pareils(juste as Brut, lu)) { o.stats = juste; b.jets++; }
  if (x.epices !== undefined) {
    const lues = suite(x.epices), bonnes = lues.filter(e => estObjet(e) && String(e.carac) in NOMS_CARAC && Number.isInteger(e.valeur) && e.valeur !== 0) as { carac: CaracObjet; valeur: number }[];
    if (bonnes.length !== lues.length || !Array.isArray(x.epices)) b.jets++;
    if (!bonnes.length) delete o.epices; else if (bonnes.length !== lues.length || !Array.isArray(x.epices)) o.epices = bonnes;
  }
  if (x.repas !== undefined) {
    const lus = estBete(def) ? lisible(x.repas) : null;
    if (lus === null || lus <= 0) delete o.repas; else o.repas = borner(Math.round(lus), 1, ELEVAGE.repas.at(-1)!);
  }
  return o;
}
const seRange = (o: InstanceObjet): boolean => { const def = defObjet(o.ref); return def ? !def.equipement : !o.stats; };
function uidUnique(o: InstanceObjet, pris: Set<string>): boolean {
  const base = o.uid;
  for (let i = 2; pris.has(o.uid); i++) o.uid = `${base}-${i}`;
  pris.add(o.uid);
  return o.uid === base;
}
/** Une liste d'objets (sac, garde-manger) : piles réunies, numéros uniques. */
export function objetsSurs(at: Atelier, v: unknown, ou: string, pris = new Set<string>()): InstanceObjet[] {
  const b = new Bilan(), liste: InstanceObjet[] = [];
  for (const x of suite(v)) {
    const o = exemplaireSur(at, x, b), pile = o && seRange(o) ? liste.find(p => p.ref === o.ref) : undefined;
    if (!o) continue;
    if (pile) { pile.n = Math.min(PILE_MAX, pile.n + o.n); b.doubles++; continue; }
    if (!seRange(o) && !uidUnique(o, pris)) b.doubles++;
    liste.push(o);
  }
  b.dire(at, ou);
  return liste;
}

// ---------------------------------------------------------------------------------------------------------------------
// Artisans
// ---------------------------------------------------------------------------------------------------------------------

/** Sa classe, ou celle que trahissent les sorts de sa barre. */
function classeDe(a: Brut): ClasseId {
  if (CLASSES.includes(a.classe as ClasseId)) return a.classe as ClasseId;
  const { sorts, objets } = contenuCourant();
  for (const id of suite(a.barre)) { const k = sorts.get(String(id))?.classe; if (k) return k; }
  for (const o of suite(a.equipement)) { const k = estObjet(o) ? objets.get(String(o.ref))?.equipement?.outil?.classes?.[0] : undefined; if (k) return k; }
  return CLASSES[0]!;
}
/** Niveau et expérience totale remis d'accord : le niveau l'emporte s'il se lit. Vrai s'il a fallu corriger. */
function accorder(o: Brut, pourXp: (xp: number) => number, total: (n: number) => number, auMoins = 1): boolean {
  const n = lisible(o.niveau), xp = lisible(o.xp), lu = n !== null && n >= 1 && n <= NIVEAU_MAX;
  const niveau = lu ? Math.round(n) : Math.max(auMoins, xp !== null && xp > 0 ? pourXp(xp) : 1);
  const juste = borner(Math.round(xp ?? 0), total(niveau), niveau >= NIVEAU_MAX ? total(NIVEAU_MAX) : total(niveau + 1) - 1);
  const change = niveau !== o.niveau || juste !== o.xp;
  o.niveau = niveau; o.xp = juste;
  return change;
}

export function reparerArtisan(at: Atelier, brut: Brut, ids: Set<string>): Artisan {
  const a = brut as unknown as Artisan, classe = classeDe(brut), nom = nomSur(brut.nom, classe), note = (t: string) => at.note(`${nom} : ${t}`);
  if (classe !== brut.classe) { a.classe = classe; note('sa classe était illisible, elle a été retrouvée au mieux.'); }
  if (typeof brut.nom !== 'string') note('son nom était illisible.');
  a.nom = nom;
  if (typeof brut.id !== 'string' || !brut.id || ids.has(brut.id)) a.id = idNeuf(at.compte);
  ids.add(a.id);
  const apparence = apparenceSure(brut.apparence);
  if (JSON.stringify(apparenceTriee(apparence)) !== JSON.stringify(apparenceTriee(brut.apparence))) { a.apparence = apparence; note('son apparence a été complétée.'); }

  // L'équipement d'abord : il aide à retrouver un niveau perdu.
  const pris = new Set<string>(), b = new Bilan(), porte = table(brut, 'equipement'), sac = suite(brut.sac);
  let deplaces = 0;
  for (const place of Object.keys(porte)) {
    const o = porte[place] ? exemplaireSur(at, porte[place], b) : null, def = o && defObjet(o.ref);
    const juste = !!o && (EMPLACEMENTS as readonly string[]).includes(place) && (!def || (!!def.equipement && (PLACES[def.equipement.emplacement] as readonly string[]).includes(place)));
    if (juste) { if (!uidUnique(o, pris)) b.doubles++; continue; }
    delete porte[place];
    if (o) { sac.push(o); deplaces++; }
  }
  b.dire(at, `Équipement de ${nom}`);
  if (deplaces) note('un équipement mal rangé est revenu au sac.');
  a.sac = objetsSurs(at, sac, `Sac ${deQui(nom)}`, pris);

  const capital = table(brut, 'capital'), affinites = table(capital, 'affinites');
  let abime = nombreSur(capital, 'victuailles', 0, 0, capitalTotal(NIVEAU_MAX));
  for (const e of ELEMENTS) abime = nombreSur(affinites, e, 0, 0, capitalTotal(NIVEAU_MAX)) || abime;
  const place = capitalUtilise(a.capital), parPoints = place <= capitalTotal(NIVEAU_MAX) ? 1 + Math.ceil(place / capitalTotal(2)) : 1;
  const niveau = lisible(brut.niveau);
  if (accorder(brut, niveauPourXp, xpNiveau, Math.max(1, parPoints, ...pieces(a.equipement).map(([, o]) => defObjet(o.ref)?.niveau ?? 1)))) {
    note(niveau === a.niveau ? 'son expérience a été remise d\'accord avec son niveau.' : `son niveau était illisible, il a été retrouvé : ${a.niveau}.`);
  }
  if (place > capitalTotal(a.niveau)) { a.capital = capitalVide(); note('trop de points de caractéristique pour son niveau : ils sont tous à replacer.'); }
  else if (abime) note('des points de caractéristique étaient illisibles : ils sont à replacer.');

  const sorts = table(brut, 'sorts');
  for (const e of Object.keys(sorts)) if (!/^\d+$/.test(e) || (sorts[e] !== 'base' && sorts[e] !== 'declinaison')) delete sorts[e];
  if (!Array.isArray(brut.barre)) a.barre = [];
  else if (a.barre.some(x => typeof x !== 'string')) a.barre = a.barre.map(x => (typeof x === 'string' ? x : ''));
  if (brut.portemanteau !== undefined) { const p = portemanteauSur(brut.portemanteau); if (p) a.portemanteau = p; else delete a.portemanteau; }
  if (nombreSur(brut, 'ble', 0, 0, BLE_MAX)) note('son Blé était illisible ou impossible, il a été corrigé.');
  const metiers = table(brut, 'metiers');
  for (const id of Object.keys(metiers)) {
    const m = metiers[id];
    if (!(id in METIERS) || !estObjet(m)) delete metiers[id];
    else if (accorder(m, niveauPourXpMetier, xpMetierNiveau)) note(`métier ${METIERS[id as keyof typeof METIERS].nom} remis d'accord avec son expérience.`);
  }
  quetesSures(at, a, note);
  positionSure(a, note);
  if (a.dernierFour !== undefined && !connu('carte', a.dernierFour)) delete a.dernierFour;
  if (typeof brut.aide !== 'boolean') a.aide = false;
  if (typeof brut.creeLe !== 'string') a.creeLe = at.compte.creeLe;
  if (a.titre !== undefined && typeof a.titre !== 'string') delete a.titre;
  if (brut.chefDoeuvre !== undefined && brut.chefDoeuvre !== true) delete a.chefDoeuvre;
  nombreSur(brut, 'tempsDeJeu', 0, 0, Number.MAX_SAFE_INTEGER, false);
  repasSurs(brut, at.compte.monde.temps);

  retirerInvalides(a, note);
  const max = caracteristiques(a).victuaillesMax, v = lisible(brut.victuailles);
  a.victuailles = v === null ? max : borner(Math.round(v), 1, max);
  return a;
}
/** Même ordre des champs, pour comparer. */
const apparenceTriee = (v: unknown): unknown => (estObjet(v) ? Object.entries(v).sort(([x], [y]) => (x < y ? -1 : 1)) : null);

function quetesSures(at: Atelier, a: Artisan, note: (t: string) => void): void {
  const jour = horloge.jour(at.compte.monde.temps), quetes = table(a as unknown as Brut, 'quetes');
  for (const id of Object.keys(quetes)) {
    const e = quetes[id], def = defQuete(id);
    if (!estObjet(e)) { delete quetes[id]; note('une quête illisible est à reprendre.'); continue; }
    if (e.etat !== 'faite') e.etat = 'encours';
    if (typeof e.etape !== 'string') e.etape = '';
    if (!Array.isArray(e.compteurs)) e.compteurs = [];
    if (e.fin !== undefined) nombreSur(e, 'fin', jour, 0, jour);
    if (e.etat === 'faite') continue;
    if (!connu('quete', id)) {
      deCote(at.compte).quetes.push({ artisan: a.id, id, etat: a.quetes[id]! });
      delete quetes[id];
      note('une de ses quêtes n\'existe plus, elle est mise de côté.');
      continue;
    }
    if (!def) continue;
    let etape = def.etapes.find(s => s.id === e.etape);
    if (!etape) {
      etape = def.etapes[0];
      if (!etape) { delete quetes[id]; continue; }
      e.etape = etape.id; e.compteurs = [];
      note(`la quête « ${def.nom} » a changé, elle reprend à sa première étape.`);
    }
    const lus = e.compteurs as unknown[], justes = etape.objectifs.map((o, i) => borner(Math.round(lisible(lus[i]) ?? 0), 0, totalObjectif(o)));
    if (justes.length !== lus.length || justes.some((n, i) => n !== lus[i])) e.compteurs = justes;
  }
  if (a.queteSuivie === undefined || a.quetes[a.queteSuivie]?.etat === 'encours') return;
  const autre = quetesEnCours(a)[0];
  if (autre) a.queteSuivie = autre.id; else delete a.queteSuivie;
}
function positionSure(a: Artisan, note: (t: string) => void): void {
  const p = table(a as unknown as Brut, 'position'), c = p.case;
  if (!connu('carte', p.carte)) {
    if (p.carte !== undefined) note('le lieu de sa dernière étape n\'existe plus : retour au début du voyage.');
    p.carte = carteDeDepart();
    p.case = caseDArrivee(p.carte as string);
  } else if (!Array.isArray(c) || c.length !== 2 || !c.every(v => Number.isInteger(v) && v >= 0 && v < 1000)) p.case = caseDArrivee(p.carte);
  if (!['NE', 'SE', 'SO', 'NO'].includes(p.regard as string)) p.regard = 'SE';
  // Dehors ne compte que dedans ; et une porte qui ne donne plus nulle part ramène au four (carteDehors)
  if (a.dehors === undefined) return;
  const d = a.dehors as unknown, k = estObjet(d) ? d.case : null;
  if (!estChezSoi(p.carte as string) || !estObjet(d) || !connu('carte', d.carte) || estChezSoi(d.carte as string)) { delete a.dehors; return; }
  if (!Array.isArray(k) || k.length !== 2 || !k.every(v => Number.isInteger(v) && v >= 0 && v < 1000)) d.case = caseDArrivee(d.carte as string);
  if (!['NE', 'SE', 'SO', 'NO'].includes(d.regard as string)) d.regard = 'SE';
}
function repasSurs(a: Brut, temps: number): void {
  if (a.repas === undefined) return;
  const bons = suite(a.repas).filter(r => estObjet(r) && typeof r.ref === 'string' && donneParUnPlat(r.carac) && lisible(r.valeur) !== null && lisible(r.fin) !== null && (r.fin as number) > temps && (r.fin as number) < temps + 86_400);
  if (!bons.length) delete a.repas; else if (bons.length !== suite(a.repas).length) a.repas = bons;
}
