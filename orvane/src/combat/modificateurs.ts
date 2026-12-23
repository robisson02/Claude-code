// Règles spéciales d'un combat (options.modificateurs) : recettes et contraintes du Service sans fin.
import { arrondi, typo } from './base';
import { CONST } from './constantes';
import type { Acteur } from './interne';

export interface Modificateur {
  nom: string;
  texte: string;
  /** recette : aide la brigade ; contrainte : lui complique la vie. */
  genre: 'recette' | 'contrainte';
  /** Appliqué à chaque combattant à son arrivée, renforts d'un boss compris. */
  artisan?(c: Acteur): void;
  monstre?(c: Acteur): void;
}

function victuailles(c: Acteur, facteur: number): void {
  c.victuaillesMax = Math.max(1, arrondi(c.victuaillesMax * facteur));
  c.victuailles = Math.max(1, Math.min(c.victuaillesMax, arrondi(c.victuailles * facteur)));
}
const degats = (c: Acteur, facteur: number): void => { c.interne.multDegats *= facteur; };

export const MODIFICATEURS: Record<string, Modificateur> = {
  'pate-levee': { nom: 'Pâte levée', texte: '20 % de Victuailles en plus.', genre: 'recette', artisan: c => victuailles(c, 1.2) },
  'coup-de-feu': { nom: 'Coup de feu', texte: '15 % de dégâts en plus.', genre: 'recette', artisan: c => degats(c, 1.15) },
  'cafe-serre': { nom: 'Café serré', texte: '1 coup de main en plus par tour.', genre: 'recette', artisan: c => { c.cmBase = Math.min(CONST.PLAFONDS.cm, c.cmBase + 1); } },
  'bonnes-semelles': { nom: 'Bonnes semelles', texte: '1 Pas en plus par tour.', genre: 'recette', artisan: c => { c.pasBase = Math.min(CONST.PLAFONDS.pas, c.pasBase + 1); } },
  'longue-cuillere': { nom: 'Longue cuillère', texte: '1 case de Rayon en plus.', genre: 'recette', artisan: c => { c.carac.rayon = Math.min(CONST.PLAFONDS.rayon, c.carac.rayon + 1); } },
  'tour-de-main': { nom: 'Tour de main', texte: '10 % de coup de maître en plus.', genre: 'recette', artisan: c => { c.carac.coupDeMaitre += 10; } },
  'croute-doree': { nom: 'Croûte dorée', texte: '10 % de Conservation en plus contre tout.', genre: 'recette', artisan: c => { for (const e of ['F', 'E', 'T', 'S', 'C'] as const) c.conservation[e] += 10; } },
  'monstres-copieux': { nom: 'Portions doubles', texte: 'Les monstres ont 25 % de Victuailles en plus.', genre: 'contrainte', monstre: c => victuailles(c, 1.25) },
  'monstres-epices': { nom: 'Trop épicé', texte: 'Les monstres font 20 % de dégâts en plus.', genre: 'contrainte', monstre: c => degats(c, 1.2) },
  'service-rapide': { nom: 'Service rapide', texte: 'Les monstres ont 1 coup de main en plus.', genre: 'contrainte', monstre: c => { c.cmBase += 1; } },
  'cuisine-etroite': { nom: 'Cuisine étroite', texte: '1 Pas de moins par tour.', genre: 'contrainte', artisan: c => { c.pasBase = Math.max(1, c.pasBase - 1); } },
  'sans-pain': { nom: 'Sac vide', texte: 'Aucun objet du sac pendant les combats.', genre: 'contrainte', artisan: c => { c.objets = {}; } },
  'vaisselle-fragile': { nom: 'Vaisselle fragile', texte: '15 % de Victuailles en moins.', genre: 'contrainte', artisan: c => victuailles(c, 0.85) },
  'cuisson-lente': { nom: 'Cuisson lente', texte: 'Les sorts à relance reviennent un tour plus tard.', genre: 'contrainte', artisan: c => { for (const s of c.sorts) if (s.relance > 0) s.relance++; } }
};

for (const m of Object.values(MODIFICATEURS)) m.texte = typo(m.texte);

export function modifierActeur(modificateurs: string[] | undefined, c: Acteur): void {
  for (const id of modificateurs ?? []) {
    const m = MODIFICATEURS[id];
    if (c.genre === 'artisan') m?.artisan?.(c); else if (c.genre === 'monstre') m?.monstre?.(c);
  }
}
