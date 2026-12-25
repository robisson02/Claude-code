// Charger une sauvegarde, quelle qu'elle soit : saine (rien ne change), ancienne, incomplète, coupée en deux, ou celle du premier prototype.
import { MODIFICATEURS } from '../combat/modificateurs';
import { D } from '../donnees';
import { pieceDe } from '../donnees/chez-soi';
import { monde } from '../monde';
import { traces } from '../monde/chasse';
import { BORDS } from '../monde/graphe';
import { JOURNEE } from '../noyau/horloge';
import { stockage } from '../noyau/stockage';
import { espaces } from '../noyau/textes';
import type { Bord, Case } from '../types/commun';
import { VERSION_SAUVEGARDE, type Artisan, type Compte, type EtatMonde, type OptionsJeu } from '../types/etat';
import { nouveauCompte, optionsParDefaut } from './compte';
import { BLE_MAX, BRIGADE_MAX, CHASSE, COMPTOIR, NIVEAU_MAX, SERVICE_DU_SOIR } from './constantes';
import type { CompteEtendu } from './etendu';
import { recettesTrouvees } from './famille';
import { auGardeManger, rendreLesBetes, rendreLesDons, texteRendu } from './dons';
import { defObjet, objet, ranger } from './objets';
import { estObjet } from './outils';
import { importerPrototype } from './prototype';
import { defQuete, relancerQuetes } from './quetes';
import { Bilan, connu, exemplaireSur, lisible, nombreSur, objetsSurs, reparerArtisan, suite, table, type Atelier, type Brut } from './reparation';
import { rattraperSucces } from './succes';
import { carteDeDepart, caseDArrivee } from './voyage';

export function chargerCompte(json: unknown): { compte: Compte; reparations: string[] } {
  const reparations: string[] = [], note = (t: string) => { const s = espaces(t); if (!reparations.includes(s)) reparations.push(s); };
  let lu: unknown = null;
  try {
    // Une copie : la sauvegarde d'origine reste comme elle était.
    lu = typeof json === 'string' ? JSON.parse(json) : JSON.parse(JSON.stringify(json ?? null));
  } catch {
    if (typeof json === 'string' && json.trim()) {
      lu = lireAbime(json);
      if (estObjet(lu)) note('La sauvegarde était abîmée : tout ce qui restait lisible a été repris.');
    }
  }
  if (estObjet(lu) && estObjet(lu.profil) && !lu.artisans) return { compte: importerPrototype(lu, note), reparations };
  if (estObjet(lu) && Object.keys(lu).length) return { compte: reparerCompte(lu, note), reparations };
  if (json !== null && json !== undefined && json !== '') note('La sauvegarde était illisible : une nouvelle partie commence.');
  return { compte: nouveauCompte(), reparations };
}
/** L'artisan du premier prototype, s'il attend encore sur cet appareil. */
export function importerAncien(): { compte: Compte; reparations: string[] } | null {
  const ancien = stockage.ancien();
  return estObjet(ancien) && estObjet(ancien.profil) ? chargerCompte(ancien) : null;
}

/** Lit du JSON coupé ou abîmé : garde tout ce qui vient avant la cassure, objets et listes entamés compris. */
export function lireAbime(texte: string): unknown {
  let i = 0, casse = false;
  const prendre = (motif: RegExp): string | null => { motif.lastIndex = i; const t = motif.exec(texte)?.[0] ?? null; if (t !== null) i += t.length; return t; };
  const blancs = () => prendre(/\s*/y);
  const brut = (motif: RegExp): unknown => {
    const t = prendre(motif);
    // Un nombre qui touche la coupure a peut-être perdu des chiffres.
    if (t === null || (i >= texte.length && /\d$/.test(t))) { casse = true; return undefined; }
    try { return JSON.parse(t); } catch { casse = true; return undefined; }
  };
  const TEXTE = /"(?:[^"\\]|\\.)*"/y, MOT = /-?\d+(?:\.\d+)?(?:[eE][+-]?\d+)?|true|false|null/y;
  const valeur = (): unknown => {
    blancs();
    const ouvre = texte[i];
    if (ouvre === '"') return brut(TEXTE);
    if (ouvre !== '{' && ouvre !== '[') return brut(MOT);
    const o: Brut = {}, l: unknown[] = [], ferme = ouvre === '{' ? '}' : ']';
    i++;
    for (blancs(); !casse && texte[i] !== ferme; blancs()) {
      let cle: unknown = '';
      if (ouvre === '{') { cle = brut(TEXTE); blancs(); if (casse || texte[i] !== ':') { casse = true; break; } i++; }
      const v = valeur();
      if (v !== undefined) { if (ouvre === '[') l.push(v); else if (cle !== '__proto__') o[cle as string] = v; }
      blancs();
      if (texte[i] === ',') i++; else if (texte[i] !== ferme) casse = true;
    }
    if (!casse) i++;
    return ouvre === '{' ? o : l;
  };
  return valeur();
}

// ---------------------------------------------------------------------------------------------------------------------
// Le compte
// ---------------------------------------------------------------------------------------------------------------------

function reparerCompte(brut: Brut, note: (t: string) => void): Compte {
  const neuf = nouveauCompte(), compte = brut as unknown as CompteEtendu, at: Atelier = { compte, note }, ecrite = lisible(brut.version) ?? 0;
  if (ecrite > VERSION_SAUVEGARDE) note('Cette sauvegarde vient d\'une version plus récente du jeu : ce que cette version ne connaît pas est laissé de côté.');
  compte.version = VERSION_SAUVEGARDE;
  if (typeof brut.creeLe !== 'string') compte.creeLe = neuf.creeLe;
  nombres(table(brut, 'compteurs'));
  mondeSur(at, neuf.monde);
  optionsSures(table(brut, 'options'));

  const lus = suite(brut.artisans), artisans = lus.filter(estObjet), ids = new Set<string>();
  compte.artisans = artisans as unknown as Artisan[];
  if (!artisans.length && (lus.length || brut.artisans === undefined)) note('Aucun artisan n\'a pu être relu dans cette sauvegarde.');
  compte.artisans = artisans.map(a => reparerArtisan(at, a, ids));
  // Avant la version 3, le chef-d'œuvre venait avec le niveau 200 : qui l'avait le garde
  if (ecrite < 3) for (const a of compte.artisans) if (a.niveau >= NIVEAU_MAX) a.chefDoeuvre = true;
  brigadeSure(compte, brut);

  const reserve = table(brut, 'gardeManger');
  if (nombreSur(reserve, 'ble', 0, 0, BLE_MAX)) note('Garde-manger : son Blé était illisible, il a été corrigé.');
  compte.gardeManger.objets = objetsSurs(at, reserve.objets, 'Garde-manger');
  comptoirSur(at);
  donjonSur(at);
  collections(brut, compte.monde.temps);
  rendreMisDeCote(at);
  for (const a of compte.artisans) relancerQuetes(compte, a);
  // Avant la version 3, seul le meneur recevait ce qu'une conversation remettait : ses équipiers restaient en plan
  const reserveDeQuete = auGardeManger(compte);
  for (const a of compte.artisans) for (const r of rendreLesDons(compte, a, reserveDeQuete)) note(`${a.nom} : ${texteRendu(r)}. C'est rendu.`);
  if (ecrite < 3) for (const r of rendreLesBetes(compte)) note(`${r.artisan.nom} : « ${objet(r.objet).nom} » t'attend dans ton sac : le cadeau d'une quête, oublié en chemin.`);
  // Les recettes de famille datent de la version 3 : les donjons déjà finis livrent la leur
  const recettes = ecrite < 3 ? recettesTrouvees(compte) : [];
  if (recettes.length) note(`${recettes.length > 1 ? `${recettes.length} recettes de famille t'attendent` : 'Une recette de famille t\'attend'} dans « Mes sorts » : les donjons que tu as finis gardaient un secret.`);
  const merites = rattraperSucces(compte);
  if (merites) note(merites > 1 ? `${merites} succès déjà mérités t'attendent dans ton carnet.` : 'Un succès déjà mérité t\'attend dans ton carnet.');
  return compte;
}

/** Ne garde que des nombres lisibles, jamais négatifs. */
function nombres(o: Brut, max = Number.MAX_SAFE_INTEGER): void {
  for (const k of Object.keys(o)) if (lisible(o[k]) === null) delete o[k]; else nombreSur(o, k, 0, 0, max, false);
}
/** Un ensemble de clés à vrai. */
function drapeaux(o: Brut, cle: string): void {
  const t = table(o, cle);
  for (const k of Object.keys(t)) if (!t[k]) delete t[k]; else if (t[k] !== true) t[k] = true;
}
/** Une liste de textes sans doublon. */
function textes(o: Brut, cle: string, garder: (t: string) => boolean = () => true): void {
  const lue = suite(o[cle]), bonne = [...new Set(lue)].filter((t): t is string => typeof t === 'string' && garder(t));
  if (!Array.isArray(o[cle]) || bonne.length !== lue.length) o[cle] = bonne;
}

const CHOIX: { [K in keyof OptionsJeu]: (v: unknown) => boolean } = (() => {
  const volume = (v: unknown) => typeof v === 'number' && v >= 0 && v <= 1, ouiNon = (v: unknown) => typeof v === 'boolean', parmi = (...l: unknown[]) => (v: unknown) => l.includes(v);
  return {
    volumeMusique: volume, volumeSons: volume, minuteur: ouiNon, accelerer: ouiNon, animationsReduites: parmi(true, false, 'systeme'), qualite: parmi('auto', 'haute', 'normale', 'basse'),
    rythmeXp: parmi(1, 3, 8), coupDePouce: ouiNon, coordonnees: ouiNon, boussole: ouiNon, bonusCommande: parmi('savoirFaire', 'ristourne'), vitesseMonstres: parmi(1, 2),
    tailleTexte: parmi('normale', 'grande'), economie: ouiNon
  };
})();
function optionsSures(o: Brut): void {
  for (const [k, v] of Object.entries(optionsParDefaut())) if (!CHOIX[k as keyof OptionsJeu](o[k])) o[k] = v;
}

function brigadeSure(compte: Compte, brut: Brut): void {
  const ids = compte.artisans.map(a => a.id), lue = suite(brut.brigade), brigade = [...new Set(lue)].filter((id): id is string => ids.includes(id as string));
  const lu = lisible(brut.actif), meneur = lu !== null && ids[lu] !== undefined ? lu : Math.max(0, ids.indexOf(brigade[0] ?? ''));
  compte.actif = meneur;
  if (ids.length && !brigade.includes(ids[meneur]!)) brigade.unshift(ids[meneur]!);
  if (!Array.isArray(brut.brigade) || brigade.length !== lue.length || brigade.length > BRIGADE_MAX) compte.brigade = brigade.slice(0, BRIGADE_MAX);
}

/** Bestiaire, succès, objets déjà vus. */
function collections(brut: Brut, temps: number): void {
  const succes = table(brut, 'succes'), bestiaire = table(brut, 'bestiaire');
  for (const id of Object.keys(succes)) {
    if (!succes[id]) { delete succes[id]; continue; }
    nombreSur(table(succes, id), 'obtenu', temps, 0, temps, false);
  }
  for (const id of Object.keys(bestiaire)) {
    const m = table(bestiaire, id);
    if (typeof m.vu !== 'boolean') m.vu = true;
    nombreSur(m, 'vaincus', 0);
  }
  drapeaux(brut, 'objetsVus');
}

/** Ce qui avait été mis de côté revient dès que le jeu le connaît de nouveau : les objets au garde-manger, les quêtes chez leur artisan. */
function rendreMisDeCote({ compte, note }: Atelier): void {
  if (compte.misDeCote === undefined) return;
  const m = table(compte as unknown as Brut, 'misDeCote'), attendent: unknown[] = [], quetes: unknown[] = [];
  for (const x of suite(m.objets)) {
    if (!estObjet(x) || typeof x.ref !== 'string') continue;
    const o = defObjet(x.ref) ? exemplaireSur({ compte, note }, x, new Bilan()) : null;
    if (!o) { attendent.push(x); continue; }
    ranger(compte.gardeManger.objets, o);
    note(`« ${objet(o.ref).nom} » existe de nouveau : retrouve-le au garde-manger.`);
  }
  for (const x of suite(m.quetes)) {
    if (!estObjet(x) || typeof x.id !== 'string' || !estObjet(x.etat)) continue;
    const a = compte.artisans.find(k => k.id === x.artisan), def = defQuete(x.id);
    if (!a || !def || a.quetes[x.id]) { if (a && !def) quetes.push(x); continue; }
    a.quetes[x.id] = { etat: 'encours', etape: def.etapes[0]?.id ?? '', compteurs: (def.etapes[0]?.objectifs ?? []).map(() => 0) };
    note(`${a.nom} : la quête « ${def.nom} » existe de nouveau, elle reprend au début.`);
  }
  if (attendent.length || quetes.length) Object.assign(m, { objets: attendent, quetes }); else delete compte.misDeCote;
}

// ---------------------------------------------------------------------------------------------------------------------
// Le monde
// ---------------------------------------------------------------------------------------------------------------------

function mondeSur({ compte, note }: Atelier, neuf: EtatMonde): void {
  const m = table(compte as unknown as Brut, 'monde');
  for (const [k, v] of Object.entries(neuf)) if (m[k] === undefined) m[k] = v;
  const passage = lisible(table(m, 'comptoir').dernierPassage);
  if (nombreSur(m, 'temps', passage !== null && passage > 0 ? passage : neuf.temps, 0, 1e10, false)) note('L\'heure du jeu était illisible, elle a été remise au mieux.');
  const temps = m.temps as number;
  drapeaux(m, 'zonesLiberees');
  textes(m, 'fours', t => connu('carte', t));
  textes(m, 'cartesVues');
  // Un instant trop loin dans l'avenir viderait un point de récolte pour toujours.
  const recoltes = table(m, 'recoltes');
  for (const carte of Object.keys(recoltes)) {
    const points = table(recoltes, carte);
    for (const k of Object.keys(points)) { const t = lisible(points[k]); if (t === null || t > temps + 60 * JOURNEE) delete points[k]; }
  }
  const groupes = table(m, 'groupes');
  for (const carte of Object.keys(groupes)) {
    const lus = suite(groupes[carte]), bons = lus.filter(g => groupeSur(g, temps));
    if (!Array.isArray(groupes[carte]) || bons.length !== lus.length) groupes[carte] = bons;
  }
  const finis = table(m, 'donjonsFinis');
  for (const id of Object.keys(finis)) {
    const f = table(finis, id);
    nombreSur(f, 'fois', 1);
    nombreSur(f, 'meilleurDifficulte', 0, 0, SERVICE_DU_SOIR.max);
    textes(f, 'defis');
  }
  nombres(table(m, 'coffresOuverts'));
  if (m.repere !== undefined && (typeof m.repere !== 'string' || !connu('carte', m.repere))) delete m.repere;
  if (m.chasse !== undefined && !chasseSur(m.chasse, temps)) { delete m.chasse; note('La piste de ta chasse aux Tresses d\'or s\'est effacée. Il en reste d\'autres à suivre.'); }
  if (m.primes !== undefined && !primesSur(m.primes)) delete m.primes;
  if (m.chezSoi !== undefined && (typeof m.chezSoi !== 'string' || !connu('carte', pieceDe(m.chezSoi)))) delete m.chezSoi;
  serviceSur(table(m, 'serviceSansFin'), temps);
  const concours = table(m, 'concours');
  nombreSur(concours, 'cote', neuf.concours.cote, 0, 10_000);
  nombreSur(concours, 'victoires', 0);
  nombreSur(concours, 'defaites', 0);
  nombreSur(concours, 'serie', 0, -1e6, 1e6);
  const jour = table(m, 'commandeDuJour');
  nombreSur(jour, 'jour', 0, 0, 366);
  if (typeof jour.faite !== 'boolean') jour.faite = false;
  if (m.moineau !== undefined && (!estObjet(m.moineau) || lisible(m.moineau.progression) === null || lisible(m.moineau.semaine) === null)) delete m.moineau;
}
/** Une piste n'est bonne que si son décor est toujours là où elle mène. */
function chasseSur(c: unknown, temps: number): boolean {
  if (!estObjet(c) || lisible(c.niveau) === null) return false;
  nombreSur(c, 'niveau', 1, 1, NIVEAU_MAX);
  for (const cle of ['longue', 'suivie'] as const) if (typeof c[cle] !== 'boolean') c[cle] = cle === 'suivie';
  nombreSur(c, 'trouves', 0, 0, CHASSE.indices[1]);
  textes(c, 'faits');
  const { indice: i, malle: m } = c;
  if (estObjet(m) && connu('carte', m.carte) && Array.isArray(m.case)) {
    const k = monde.carte(m.carte as string), [x, y] = m.case.map(v => lisible(v) ?? 0) as Case;
    delete c.indice;
    m.case = monde.caseLibre(k, [x, y]) ?? k.depart;
    nombreSur(m, 'depuis', temps, 0, temps, false);
    return true;
  }
  delete c.malle;
  return estObjet(i) && connu('carte', i.depuis) && connu('carte', i.carte) && BORDS.includes(i.bord as Bord) && typeof i.decor === 'string' && traces(monde.carte(i.carte as string), Infinity).has(i.decor);
}
/** Une affiche vaut tant que son monstre et sa carte existent ; il se cache toujours sur une case où l'on peut aller. */
function primesSur(p: unknown): boolean {
  if (!estObjet(p) || lisible(p.jour) === null) return false;
  p.avis = suite(p.avis).filter(a => {
    if (!estObjet(a) || !connu('monstre', a.monstre) || !connu('carte', a.carte) || !Array.isArray(a.case)) return false;
    const k = monde.carte(a.carte as string), [x, y] = a.case.map(v => lisible(v) ?? 0) as Case;
    a.case = monde.caseLibre(k, [x, y]) ?? k.depart;
    if (a.fait !== true) delete a.fait;
    return true;
  });
  if (p.suivi !== undefined && typeof p.suivi !== 'string') delete p.suivi;
  return true;
}
const estEquipe = (l: unknown): boolean => Array.isArray(l) && l.every(a => estObjet(a) && typeof a.nom === 'string' && typeof a.classe === 'string' && lisible(a.niveau) !== null);
/** Le Service sans fin : les mêmes règles peuvent revenir, une de chaque sorte par étage déjà fait. */
function serviceSur(service: Brut, temps: number): void {
  const en = service.enCours;
  nombreSur(service, 'meilleurEtage', 0);
  if (en !== undefined) {
    if (!estObjet(en) || lisible(en.etage) === null) delete service.enCours;
    else {
      nombreSur(en, 'etage', 1, 1);
      if (en.equipe !== undefined && (!estEquipe(en.equipe) || !(en.equipe as unknown[]).length)) delete en.equipe;
      const de = (cle: 'recettes' | 'contraintes', genre: string) => suite(en[cle]).filter(id => typeof id === 'string' && Object.hasOwn(MODIFICATEURS, id) && MODIFICATEURS[id]!.genre === genre);
      const recettes = de('recettes', 'recette'), contraintes = de('contraintes', 'contrainte'), n = Math.min(recettes.length, contraintes.length, (en.etage as number) - 1);
      for (const [cle, l] of [['recettes', recettes], ['contraintes', contraintes]] as const) if (!Array.isArray(en[cle]) || en[cle].length !== n) en[cle] = l.slice(0, n);
    }
  }
  if (service.palmares === undefined) return;
  const lus = suite(service.palmares), bons = lus.filter(p => {
    if (!estObjet(p) || !lisible(p.etage)) return false;
    nombreSur(p, 'etage', 1, 1);
    nombreSur(p, 'temps', temps, 0, temps, false);
    return estEquipe(p.artisans);
  });
  if (!Array.isArray(service.palmares) || bons.length !== lus.length) service.palmares = bons;
}
function groupeSur(g: unknown, temps: number): boolean {
  if (!estObjet(g) || typeof g.uid !== 'string' || !Array.isArray(g.case) || g.case.length !== 2 || !g.case.every(v => lisible(v) !== null)) return false;
  const membres = suite(g.membres);
  if (!membres.length || !membres.every(x => estObjet(x) && connu('monstre', x.monstre) && lisible(x.niveau) !== null)) return false;
  nombreSur(g, 'depuis', temps, 0, temps, false);
  if (g.revient !== undefined) nombreSur(g, 'revient', temps, 0, temps + 60 * JOURNEE, false);
  return true;
}

function comptoirSur(at: Atelier): void {
  const m = at.compte.monde, c = table(m as unknown as Brut, 'comptoir'), b = new Bilan(), vus = new Set<string>();
  nombreSur(c, 'dernierPassage', m.temps, 0, m.temps, false);
  const cours = table(c, 'cours');
  for (const ref of Object.keys(cours)) if (lisible(cours[ref]) === null) delete cours[ref]; else nombreSur(cours, ref, 1, COMPTOIR.pression.min, COMPTOIR.pression.max, false);
  const lues = suite(c.annonces), bonnes = lues.filter(a => {
    if (!estObjet(a)) return false;
    // Déjà vendu : l'objet est parti, seule la trace compte.
    const o = exemplaireSur(at, a.objet, b);
    if (!o) return false;
    a.objet = o;
    for (let i = 1; typeof a.uid !== 'string' || !a.uid || vus.has(a.uid); i++) a.uid = `annonce-retrouvee-${i}`;
    vus.add(a.uid);
    nombreSur(a, 'prix', 1, 1, BLE_MAX);
    nombreSur(a, 'misEnVente', m.temps, 0, m.temps, false);
    if (a.vendu !== undefined) nombreSur(a, 'vendu', m.temps, 0, m.temps, false);
    if (a.interet !== undefined) nombreSur(a, 'interet', 0, 0, 1000, false);
    return true;
  });
  if (!Array.isArray(c.annonces) || bonnes.length !== lues.length) c.annonces = bonnes;
  b.dire(at, 'Comptoir');
}

/** La visite de donjon en cours, et personne enfermé dans une salle sans visite. */
function donjonSur({ compte, note }: Atelier): void {
  const m = compte.monde, en = m.donjonEnCours as unknown, ids = compte.artisans.map(a => a.id);
  if (en !== undefined) {
    if (estObjet(en) && connu('donjon', en.donjon) && ids.length) {
      nombreSur(en, 'salle', 0, 0, D.existe('donjon', en.donjon) ? D.donjon(en.donjon).salles.length + 1 : 99);
      nombreSur(en, 'difficulte', 0, 0, SERVICE_DU_SOIR.max);
      textes(en, 'artisans', id => ids.includes(id));
      if (!(en.artisans as string[]).length) en.artisans = [...compte.brigade];
      // Le jeu s'est fermé sur l'addition du boss : la visite est finie, la brigade ressort (plus bas)
      if (D.existe('donjon', en.donjon) && (en.salle as number) > D.donjon(en.donjon).salles.length) delete m.donjonEnCours;
    } else { delete m.donjonEnCours; note('La visite de donjon en cours n\'a pas pu être reprise.'); }
  }
  for (const a of compte.artisans) {
    const d = D.tout.donjons.find(x => x.sallesBoss.id === a.position.carte || x.salles.some(s => s.carte.id === a.position.carte));
    if (!d || d.id === m.donjonEnCours?.donjon) continue;
    const carte = connu('carte', d.porte.carte) ? d.porte.carte : carteDeDepart();
    a.position = { carte, case: d.porte.case && carte === d.porte.carte ? [...d.porte.case] : caseDArrivee(carte), regard: 'SO' };
  }
}
