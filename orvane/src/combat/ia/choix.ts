// Le meilleur coup : pour chaque case atteignable, le meilleur usage des CM qui restent ; puis la case qui vaut le plus, danger déduit.
import type { Case } from '../../types/commun';
import { etatDe } from '../combattants';
import { apresRideau, partGardee, planifier } from '../deplacement';
import type { Sort } from '../interne';
import { raisonCible, raisonForme, raisonSort } from '../lancer';
import { rayonMax } from '../sorts';
import { analyser, approche, auContact, danger, peurDe, voit, type Analyse, type Savoir } from './savoir';
import { attenduDemain, attraitsDuSort, choisirSort, chuteSure, dependDuBoss, evaluer, IA, partirAvec, preparerValeurs, RIEN } from './valeur';

export interface Coup { valeur: number; depuis: Case; sortId: string; cible: Case }

const PLACES = 128, SORTS = 32, CM = 32;
/** Positions atteignables : la case du moment d'abord. */
const px = new Int16Array(PLACES), py = new Int16Array(PLACES), pcm = new Int16Array(PLACES), ppas = new Int16Array(PLACES), prix = new Float64Array(PLACES);
const ordrePrix: number[] = [];
let np = 0;
/** Pour chaque position et chaque sort : sa meilleure cible, ce qu'elle vaut, et si elle fait tomber quelqu'un à coup sûr. */
const mieux = new Float64Array(PLACES * SORTS), ou = new Int32Array(PLACES * SORTS), sur = new Uint8Array(PLACES * SORTS);
/** Cases à viser d'un sort, et leur valeur. */
let cibles = new Int32Array(2048), valeurs = new Float64Array(2048), surs = new Uint8Array(2048), marques = new Uint8Array(0), nc = 0;
const sac = new Float64Array(CM), masque = new Int32Array(CM);

function noterPositions(v: Savoir): void {
  const { c, k } = v, peur = v.prudence * peurDe(c);
  np = 0;
  const ajouter = (x: number, y: number, cm: number, pas: number, cout: number) => {
    if (np >= PLACES) return;
    const reste = pas > 0 ? 0.5 : 1, i = y * v.largeur + x, annonce = v.annonce[i]!, part = pas > 0 && cout ? 0.8 : reste;
    // Il frappe depuis une case annoncée s'il garde, Rideau compris, de quoi en sortir.
    const sort = annonce > 0 && apresRideau(pas, cm, partGardee(v.etat, c, x, y)).pas >= v.sortie[i]!;
    let p = danger(v, x, y) * peur * reste + (v.sol[i]! - annonce) * part + annonce * (sort ? 0.03 : part) + cout * 0.3 * k + (c.cm - cm) * 2 * k;
    if (v.regle === 'sans-contact' && auContact(v, x, y)) p += (pas > 0 ? 15 : 60) * k;
    px[np] = x; py[np] = y; pcm[np] = cm; ppas[np] = pas; prix[np++] = p;
  };
  ajouter(c.case![0], c.case![1], c.cm, c.pas, 0);
  if (c.pas > 0 && c.comportement !== 'immobile' && !etatDe(c, 'enracine')) {
    const deja = c.interne.tour.pasMarches;
    for (const L of planifier(v.etat, c).values()) if (v.regle !== 'plan-de-travail' || deja + L.cout <= 1) ajouter(L.x, L.y, L.cm, L.pas, L.cout);
  }
  ordrePrix.length = 0;
  for (let p = 0; p < np; p++) ordrePrix.push(p);
  ordrePrix.sort((a, b) => prix[a]! - prix[b]!);
}

/** Cases où ce sort peut servir : autour des ennemis, sur les alliés, ou les cases libres voisines. */
function noterCibles(v: Savoir, s: Sort, a: Analyse): void {
  const { largeur: L, hauteur: H, c } = v;
  if (marques.length !== L * H) marques = new Uint8Array(L * H);
  marques.fill(0);
  nc = 0;
  const ajouter = (x: number, y: number) => {
    if (x < 0 || y < 0 || x >= L || y >= H) return;
    const i = y * L + x;
    if (marques[i] || v.etat.carte.lignes[y]!.charCodeAt(x) !== 46 || nc >= cibles.length) return;
    marques[i] = 1;
    cibles[nc++] = i;
  };
  const autour = (x: number, y: number, r: number) => { for (let dx = -r; dx <= r; dx++) for (let dy = Math.abs(dx) - r; dy <= r - Math.abs(dx); dy++) ajouter(x + dx, y + dy); };
  const surEnnemi = s.cible === 'ennemi', surAllie = s.cible === 'allie';
  if (a.offensif || a.pose || a.bond) for (const e of v.ennemis) autour(e.case![0], e.case![1], surEnnemi ? 0 : a.bond ? 1 : Math.max(a.etendue, a.pose?.quoi === 'piege' ? 2 : 0));
  const la = a.pose ? attenduDemain() : null;
  if (la) autour(la[0], la[1], a.etendue);
  if (a.offensif && !surAllie) for (const e of v.tous) if (e.genre === 'ustensile' && e.camp !== c.camp) ajouter(e.case![0], e.case![1]);
  for (const { case: k } of attraitsDuSort()) if (k) autour(k[0], k[1], surEnnemi ? 0 : a.etendue);
  if (a.place) for (const k of v.tous) if (k !== c && k.genre !== 'ustensile') ajouter(k.case![0], k.case![1]);
  if (a.soutien || surAllie || (a.pose && a.pose.touche === 'allies') || (!a.degats && !a.offensif)) {
    for (const k of v.allies) if (k !== c) autour(k.case![0], k.case![1], surAllie || (s.zone.forme === 'case' && s.cible !== 'caseLibre') ? 0 : a.etendue);
    if (s.zone.forme === 'terrain') ajouter(c.case![0], c.case![1]);
  }
}
/** Le meilleur sort de chaque position. Les sorts dont la valeur ne dépend pas de la case de départ ne sont évalués qu'une fois par cible. */
function noterSort(v: Savoir, s: Sort, a: Analyse, is: number, ns: number): void {
  const { largeur: L, c, etat } = v, seuil = RIEN * v.k, max = s.cible === 'soi' ? 0 : rayonMax(c, s), min = s.cible === 'soi' ? 0 : s.rayon.min, cs: Case = [0, 0];
  choisirSort(s);
  const noter = (p: number, val: number, i: number, tombe: number) => { const j = p * ns + is; if (val > mieux[j]!) { mieux[j] = val; ou[j] = i; sur[j] = tombe; } };
  // Sur soi, ou sous ses pieds.
  if (min === 0) {
    const fixe = !a.position && s.zone.forme === 'case' && !dependDuBoss();
    let val = NaN, tombe = 0;
    for (let p = 0; p < np; p++) {
      if (s.cm > pcm[p]!) continue;
      cs[0] = px[p]!; cs[1] = py[p]!;
      if (raisonCible(etat, c, s, cs, c)) continue;
      if (!fixe || val !== val) { val = evaluer(cs[0], cs[1], cs[0], cs[1]); tombe = chuteSure ? 1 : 0; }
      if (val > seuil) noter(p, val, cs[1] * L + cs[0], tombe);
    }
  }
  if (max === 0) return;
  // Se sauver d'un bond : toutes les cases libres à portée, depuis la sienne. Il marchera ensuite avec les Pas qui lui restent.
  if (a.bond && a.depart && !approche(c)) {
    if (s.cm > pcm[0]!) return;
    partirAvec(ppas[0]!);
    for (let dx = -max; dx <= max; dx++) for (let dy = Math.abs(dx) - max; dy <= max - Math.abs(dx); dy++) {
      const x = px[0]! + dx, y = py[0]! + dy, d = Math.abs(dx) + Math.abs(dy);
      cs[0] = x; cs[1] = y;
      if (d < min || !d || x < 0 || y < 0 || x >= L || y >= v.hauteur || v.murs[y * L + x] || v.qui[y * L + x] || raisonForme(s, Math.abs(dx), Math.abs(dy)) || raisonCible(etat, c, s, cs, null)) continue;
      if (s.vue && !voit(v, px[0]!, py[0]!, x, y)) continue;
      const val = evaluer(px[0]!, py[0]!, x, y);
      if (val > seuil) noter(0, val, y * L + x, 0);
    }
    return;
  }
  noterCibles(v, s, a);
  // Un Commis, une graine ou un Ustensile se pose à côté de soi : les cases voisines de chaque position.
  const ustensile = a.pose?.quoi === 'ustensile';
  if (a.invoque || ustensile || a.pose?.quoi === 'graine') {
    for (let p = 0; p < np; p++) {
      if (s.cm > pcm[p]!) continue;
      for (let r = Math.max(1, min); r <= Math.min(max, 2); r++) for (let dx = -r; dx <= r; dx++) for (let q = -1; q <= 1; q += 2) {
        const dy = (r - Math.abs(dx)) * q, x = px[p]! + dx, y = py[p]! + dy;
        cs[0] = x; cs[1] = y;
        if (x < 0 || y < 0 || x >= L || y >= v.hauteur || v.murs[y * L + x] || v.qui[y * L + x] || raisonForme(s, Math.abs(dx), Math.abs(dy)) || raisonCible(etat, c, s, cs, null)) continue;
        if (s.vue && !voit(v, px[p]!, py[p]!, x, y)) continue;
        const val = evaluer(px[p]!, py[p]!, x, y) - (ustensile ? 0 : Math.max(0, v.marche[y * L + x]! - 1) * 0.1 * v.k);
        if (val > seuil) noter(p, val, y * L + x, 0);
      }
    }
    if (!a.offensif && !ustensile) return;
  }
  const parPosition = a.position || dependDuBoss();
  let n = 0;
  for (let i = 0; i < nc; i++) {
    const t = cibles[i]!, x = t % L, y = (t - x) / L, q = v.qui[t]!;
    cs[0] = x; cs[1] = y;
    if (raisonCible(etat, c, s, cs, q ? v.tous[q - 1]! : null)) continue;
    if (!parPosition) {
      const val = evaluer(-9, -9, x, y);
      if (val <= seuil) continue;
      valeurs[n] = val; surs[n] = chuteSure ? 1 : 0;
    }
    cibles[n++] = t;
  }
  if (!n) return;
  if (!parPosition) trierCibles(n);
  for (let p = 0; p < np; p++) {
    if (s.cm > pcm[p]!) continue;
    const x0 = px[p]!, y0 = py[p]!;
    partirAvec(ppas[p]!);
    for (let i = 0; i < n; i++) {
      const t = cibles[i]!, x = t % L, y = (t - x) / L, dx = Math.abs(x - x0), dy = Math.abs(y - y0), d = dx + dy;
      if (d < min || d > max || d === 0 || raisonForme(s, dx, dy) || (s.vue && !voit(v, x0, y0, x, y))) continue;
      if (!parPosition) { noter(p, valeurs[i]!, t, surs[i]!); break; }
      const val = evaluer(x0, y0, x, y);
      if (val > seuil) noter(p, val, t, chuteSure ? 1 : 0);
    }
  }
}
/** Les meilleures cibles d'abord (tri par insertion : les listes sont courtes). */
function trierCibles(n: number): void {
  for (let i = 1; i < n; i++) {
    const c = cibles[i]!, w = valeurs[i]!, s = surs[i]!;
    let j = i - 1;
    while (j >= 0 && valeurs[j]! < w) { cibles[j + 1] = cibles[j]!; valeurs[j + 1] = valeurs[j]!; surs[j + 1] = surs[j]!; j--; }
    cibles[j + 1] = c; valeurs[j + 1] = w; surs[j + 1] = s;
  }
}

/** Combien de fois ce sort peut encore partir ce tour. */
function fois(v: Savoir, s: Sort): number {
  const deja = v.c.interne.tour.lances[s.id] || 0;
  if (s.relance > 0 || v.regle === 'une-seule-cuisson') return 1;
  return Math.min(3, s.parTour > 0 ? s.parTour - deja : 3, s.parCible > 0 ? s.parCible * Math.max(1, v.ennemis.length) : 3);
}

/** `exclus` : sorts refusés plus tôt dans ce tour. Une action est toujours préférée à rien, même en danger. */
export function meilleurCoup(v: Savoir, exclus: ReadonlySet<string>): Coup | null {
  const { c, etat, largeur: L } = v, sorts: Sort[] = [];
  for (const s of c.sorts) {
    if (sorts.length >= SORTS || exclus.has(s.id) || raisonSort(etat, c, s)) continue;
    if (v.regle === 'une-seule-cuisson' && c.interne.tour.lances[s.id]) continue;
    sorts.push(s);
  }
  if (!sorts.length) return null;
  preparerValeurs(v);
  noterPositions(v);
  const ns = sorts.length, fiches = sorts.map(analyser), nombres = sorts.map(s => fois(v, s)), ordres = fiches.map(a => (!a.depart ? a.ordre : approche(c) ? 0 : 3));
  mieux.fill(0, 0, np * ns);
  for (let i = 0; i < ns; i++) noterSort(v, sorts[i]!, fiches[i]!, i, ns);

  let best = -Infinity, bp = -1, bs = -1;
  for (const p of ordrePrix) {
    const cm = Math.min(CM - 1, pcm[p]!), base = p * ns;
    let chute = -1;
    sac.fill(0, 0, cm + 1);
    masque.fill(0, 0, cm + 1);
    for (let i = 0; i < ns; i++) {
      const val = mieux[base + i]!, s = sorts[i]!;
      if (val <= 0) continue;
      if (sur[base + i] && IA.bonusChuteSure > 0 && (chute < 0 || val > mieux[base + chute]!)) chute = i;
      // Le même sort plusieurs fois : chaque lancer compte un peu moins (la cible peut tomber avant).
      let part = 1;
      for (let n = 0; n < nombres[i]!; n++, part *= 0.8) for (let r = cm; r >= s.cm; r--) {
        const x = sac[r - s.cm]! + val * part;
        if (x > sac[r]!) { sac[r] = x; masque[r] = masque[r - s.cm]! | (1 << i); }
        if (s.cm === 0) break;
      }
    }
    if (!masque[cm]) continue;
    const total = sac[cm]! + (chute >= 0 ? IA.bonusChuteSure * v.k : 0) - prix[p]!;
    if (total <= best) continue;
    best = total; bp = p;
    if (chute >= 0) { bs = chute; continue; }
    // Se préparer ou s'approcher, puis affaiblir, puis frapper, puis se sauver ; à ordre égal, le plus fort d'abord.
    bs = -1;
    for (let i = 0; i < ns; i++) {
      if (!(masque[cm]! & (1 << i))) continue;
      if (bs < 0 || ordres[i]! < ordres[bs]! || (ordres[i] === ordres[bs] && mieux[base + i]! > mieux[base + bs]!)) bs = i;
    }
  }
  if (bp < 0) return null;
  const t = ou[bp * ns + bs]!, x = t % L;
  return { valeur: best, depuis: [px[bp]!, py[bp]!], sortId: sorts[bs]!.id, cible: [x, (t - x) / L] };
}
