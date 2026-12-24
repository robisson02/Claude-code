// Où finir son tour, et où commencer le combat.
import type { Case } from '../../types/commun';
import { copieCase, distance } from '../base';
import { modifierDegats } from '../boss/crochets';
import { mecanique } from '../boss/index';
import { bouclierTotal, etatDe, maxVictuailles, sommeBonus } from '../combattants';
import { planifier } from '../deplacement';
import { ligneDeVue, occupantReel, terrain } from '../grille';
import type { Acteur, Coup, Etat } from '../interne';
import { analyser, auContact, danger, degatsParTour, distancesMarche, ennemiProche, LOIN, porteeDegats, voit, type Savoir } from './savoir';

/** Distance que chacun aime garder : en deçà il est gêné, au-delà il est inutile. */
const ECART: Record<string, { min: number; max: number }> = {
  tire: { min: 3, max: 5 }, soutien: { min: 4, max: 7 }, soigne: { min: 4, max: 7 }, invoque: { min: 4, max: 8 }, embusque: { min: 4, max: 8 }, fuit: { min: 8, max: 99 }
};
let versCible = new Int16Array(0), versCotes = new Int16Array(0);
/**
 * Certains boss ne se blessent pas de partout (jamais de face, seulement de près…) : le chemin qui mène aux cases d'où ses coups portent,
 * ou null si toutes se valent.
 */
function versLesBonsCotes(v: Savoir): typeof versCotes | null {
  const { c, etat, largeur: L, hauteur: H } = v, b = c.camp === 'artisans' && etat.boss && mecanique(etat.boss.mecanique)?.modifierDegats ? v.ennemis.find(e => e.id === etat.boss!.boss) : undefined;
  const sort = b && c.sorts.filter(s => analyser(s).degats).sort((x, y) => y.cm - x.cm)[0];
  if (!b?.case || !sort) return null;
  const coup: Coup = { source: c.id, sortId: sort.id, element: sort.element ?? 'N', sort }, ici = c.case!, r = c.comportement === 'colle' ? 1 : porteeDegats(c);
  const cases: [Case, number][] = [];
  let bas = Infinity, haut = 0;
  for (let dx = -r; dx <= r; dx++) for (let dy = Math.abs(dx) - r; dy <= r - Math.abs(dx); dy++) {
    const x: number = b.case[0] + dx, y: number = b.case[1] + dy, i: number = y * L + x;
    if (x < 0 || y < 0 || x >= L || y >= H || v.murs[i] || (v.qui[i] && v.tous[v.qui[i]! - 1] !== c)) continue;
    c.case = [x, y];
    const porte = modifierDegats(etat, b, 100, coup)?.valeur ?? 100;
    bas = Math.min(bas, porte); haut = Math.max(haut, porte);
    cases.push([c.case, porte]);
  }
  c.case = ici;
  if (haut <= bas) return null;
  if (versCotes.length !== v.marche.length) versCotes = new Int16Array(v.marche.length);
  distancesMarche(v, versCotes, cases.filter(k => k[1] >= Math.min(100, haut)).map(k => k[0]));
  return versCotes;
}

/** La cible d'un combattant de contact : pas trop loin, déjà affaiblie ou marquée. */
function choisirCible(v: Savoir): Acteur | null {
  let best: Acteur | null = null, note = Infinity, moyenne = 1;
  for (const e of v.ennemis) moyenne = Math.max(moyenne, e.victuailles + bouclierTotal(e));
  distancesMarche(v, versCible, [v.c.case!]);
  for (const e of v.ennemis) {
    if (e.interne.interet <= 0) continue;
    const d = versCible[e.case![1] * v.largeur + e.case![0]]!, prix = v.interet[v.tous.indexOf(e)]!;
    const n = Math.min(d, 60) + 6 * (e.victuailles + bouclierTotal(e)) / moyenne - 8 * (prix - 1);
    if (n < note) { note = n; best = e; }
  }
  return best ?? v.ennemis[0] ?? null;
}

/** La case où finir son tour, ou null s'il vaut mieux rester. `sansCoup` : il n'a rien pu lancer de tout le tour. */
export function finDeTour(v: Savoir, sansCoup = false): Case | null {
  const { c, etat, largeur: L, k } = v;
  if (c.pas <= 0 || c.comportement === 'immobile' || etatDe(c, 'enracine')) return null;
  // Plus un ennemi en vue (un boss sous terre) : il quitte au moins les cases dangereuses.
  if (!v.ennemis.length) return caseSure(v);
  if (versCible.length !== v.marche.length) versCible = new Int16Array(v.marche.length);
  const colle = c.comportement === 'colle', regle = v.regle, deja = c.interne.tour.pasMarches;
  // Au contact, il y reste, sauf si la case est dangereuse ou si la Commande l'interdit.
  const ici = c.case![1] * L + c.case![0], gene = v.sol[ici]! > 0 || regle === 'sans-contact' || regle === 'service-en-salle';
  const cotes = versLesBonsCotes(v);
  let vers = versCible;
  if (colle) {
    if (!gene && !cotes?.[ici] && auContact(v, c.case![0], c.case![1]) && v.ennemis.some(e => e.interne.interet > 0 && distance(e.case!, c.case!) === 1)) return null;
    const cible = choisirCible(v);
    if (!cible) return null;
    if (cotes && cible.id === etat.boss!.boss) vers = cotes; else distancesMarche(v, versCible, [cible.case!]);
  }
  const T = ECART[c.comportement] ?? ECART.tire!, portee = Math.max(T.max, Math.min(7, porteeDegats(c) - 1)), max = c.comportement === 'tire' ? portee : T.max;
  // Tout près, et pourtant aucun coup n'est parti : quelque chose les sépare. Il s'approche au lieu d'attendre.
  const separe = !colle && sansCoup && c.comportement !== 'fuit' && ennemiProche(v, c.case![0], c.case![1]) <= max && v.marche[ici]! > 2;
  let tireur: { x: number; y: number } | null = null, plusLoin = -1;
  for (const m of v.menaces) if (m.rayon > plusLoin) { plusLoin = m.rayon; tireur = m; }
  const blesse = c.comportement === 'soigne' || c.comportement === 'soutien' ? allieAuPlusMal(v) : null;

  const noter = (x: number, y: number, cout: number): number => {
    const i = y * L + x, risque = v.prudence * danger(v, x, y) / k, contact = auContact(v, x, y);
    let s = -v.sol[i]! / k * 2 - cout * 0.15;
    if (regle === 'sans-contact' && contact) s -= 300;
    if (regle === 'service-en-salle' && c.interne.tour.caseDebut && x === c.interne.tour.caseDebut[0] && y === c.interne.tour.caseDebut[1]) s -= 200;
    if (colle) {
      const d = vers[i]!;
      return s - (d === LOIN ? 50 + ennemiProche(v, x, y) : d) * 10 - risque * 0.02;
    }
    if (separe) return s - Math.min(v.marche[i]!, 60) * 10 - risque * 0.02;
    // À vol d'oiseau on se croirait assez près ; derrière un mur, sans personne en vue, c'est le chemin à pied qui compte.
    const d = ennemiProche(v, x, y), aPied = Math.min(v.marche[i]!, d + 25);
    if (contact) s -= 100;
    else if (d > max || (aPied > max + 2 && !v.vises.some(e => voit(v, x, y, e.case![0], e.case![1])))) s -= (aPied - max) * 8;
    else if (d < T.min) s -= (T.min - d) * 15 * v.prudence;
    else s += 20;
    if (tireur && !voit(v, x, y, tireur.x, tireur.y)) s += 12 * v.prudence;
    if (cotes) s -= Math.min(cotes[i]!, 20) * 8;
    if (c.comportement === 'embusque' || c.comportement === 'fuit') for (const m of v.menaces) if (!voit(v, x, y, m.x, m.y)) s += 5;
    if (blesse) s -= Math.max(0, distance([x, y], blesse.case!) - 4) * 6;
    return s - risque * 0.4;
  };
  let best = noter(c.case![0], c.case![1], 0), choix: Case | null = null;
  for (const p of planifier(etat, c).values()) {
    if (regle === 'plan-de-travail' && deja + p.cout > 1) continue;
    const s = noter(p.x, p.y, p.cout);
    if (s > best) { best = s; choix = [p.x, p.y]; }
  }
  return choix;
}
/** Sans ennemi en vue, la case atteignable la moins dangereuse ; null si la sienne l'est déjà. */
function caseSure(v: Savoir): Case | null {
  const { c, largeur: L } = v, prix = (x: number, y: number) => v.sol[y * L + x]!;
  let best = prix(c.case![0], c.case![1]), choix: Case | null = null, pas = 0;
  for (const p of planifier(v.etat, c).values()) {
    const s = prix(p.x, p.y);
    if (s < best || (s === best && choix && p.cout < pas)) { best = s; choix = [p.x, p.y]; pas = p.cout; }
  }
  return choix;
}
function allieAuPlusMal(v: Savoir): Acteur | null {
  let best: Acteur | null = null, part = 2;
  for (const a of v.allies) { const r = a.victuailles / Math.max(1, maxVictuailles(a)); if (a !== v.c && a.genre !== 'commis' && r < part) { part = r; best = a; } }
  return best;
}

/**
 * La case dorée la moins exposée : dégâts des monstres qui la verraient dès le départ ou qui l'atteindraient vite. Un combattant de
 * contact accepte plus de danger et préfère partir près d'eux.
 */
export function meilleurDepart(etat: Etat, c: Acteur, pire = false): Case | null {
  const monstres = etat.combattants.filter(m => m.camp !== c.camp && m.vivant && m.case && m.genre !== 'ustensile').map(m => ({
    m, rayon: porteeDegats(m), pas: m.pasBase + sommeBonus(m, 'pas'), degats: degatsParTour(m) * (m.comportement === 'tire' ? 1.5 : 1)
  }));
  const groupe = etat.combattants.some(a => a !== c && a.genre === 'artisan'), avance = groupe && c.comportement === 'colle';
  let best: Case | null = null, note = 0;
  for (const cs of etat.carte.departs[etat.depart]!.artisans) {
    const o = occupantReel(etat, cs);
    if (terrain(etat, cs) !== 'sol' || (o && o !== c)) continue;
    let s = 0, proche = Infinity;
    for (const { m, rayon, pas, degats } of monstres) {
      const d = distance(m.case!, cs);
      proche = Math.min(proche, d);
      // Être vu dès le départ coûte cher ; un décor entre les deux protège.
      s -= degats * (d <= rayon + pas ? 1 : d <= rayon + 2 * pas ? 0.6 : 0.3) * (ligneDeVue(etat, m.case!, cs, c.id) ? 1 : 0.35);
    }
    if (avance) s = s * 0.3 - proche * 2;
    if (!best || (pire ? s < note : s > note)) { note = s; best = copieCase(cs); }
  }
  return best;
}
