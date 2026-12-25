// Les gens d'un pays libéré : ils ressortent, flânent d'une maison à l'autre et disent un mot à qui les touche. Ils ne barrent la route à personne.
import type { CarteJouable } from '../types/api';
import type { Case } from '../types/commun';
import type { ApparenceArtisan } from '../types/etat';
import { D } from '../donnees';
import { monde } from '../monde';
import { creerAlea } from '../noyau/alea';
import { type ArtisanVu, apparenceArtisan } from '../rendu/artisan';
import type { VueCarte } from '../rendu/carte';
import type { Pion } from '../rendu/pion';
import type { Plateau } from './plateau';

const COMBIEN = { basse: 1, normale: 2, haute: 3 } as const;
/** Millisecondes par case : on se promène. */
const PAS = 520;
const PEAUX = ['#F3D3B4', '#E3BC94', '#C99368', '#9A6340', '#6E432B'], CHEVEUX = ['#2E211A', '#6B4A2E', '#B07A3C', '#D9A441', '#A8432B', '#CFCAC2'];
const memes = (a: Case, b: Case): boolean => a[0] === b[0] && a[1] === b[1];

export const PAROLES: readonly string[] = [
  'Les volets sont levés, et la pâte aussi !',
  'J’ai retrouvé ma place au marché. Et le marché a retrouvé la sienne.',
  'Avant, c’était −50 % sur tout. Surtout sur le goût.',
  'On a gardé les planches des étals : elles font d’excellentes planches à découper.',
  'Le panneau PROMO ? C’est devenu une porte de poulailler. Les poules adorent le jaune.',
  'Merci ! Je te dois un croûton. Et je tiens toujours mes croûtons.',
  'Je flâne. Ça faisait longtemps : flâner n’était jamais en promotion.',
  'Les guirlandes, c’est moi ! Enfin, j’ai tenu l’échelle. Enfin, je lui ai parlé.',
  'Ma grand-mère rechante au balcon. On ressort tous nos bouchons… de liège.',
  'Ici, on pèse à l’œil, on paie d’un sourire, et on arrondit au croissant supérieur.',
  'J’ai posé mon panier quelque part. En l’an 1200 et des poussières de farine.',
  'C’est la première fois qu’on fait la queue ici pour le plaisir.',
  'Il paraît que tu les as retournés comme des crêpes. Sans en faire tomber une !',
  'Regarde là-haut : même les nuages ont l’air frais du jour.'
];

/** Une case où flâner, à cette distance d'une autre, et d'où l'on sait revenir. */
export function ouFlaner(vue: VueCarte, carte: CarteJouable, de: Case, pres: number, loin: number, gene: (c: Case) => boolean): Case | null {
  for (let i = 0; i < 12; i++) {
    const a = Math.random() * Math.PI * 2, r = pres + Math.random() * (loin - pres), c: Case = [Math.round(de[0] + Math.cos(a) * r), Math.round(de[1] + Math.sin(a) * r)];
    if (vue.terrain(c) === 'sol' && !gene(c) && monde.chemin(carte, c, carte.depart, x => !memes(x, carte.depart) && gene(x))) return c;
  }
  return null;
}

export class Passants {
  private gens: { pion: Pion; prochain: number; mots: string[] }[] = [];
  private vue: VueCarte | null = null;
  private carte: CarteJouable | null = null;

  constructor(private readonly p: Plateau, /** Une case prise par quelqu'un ou quelque chose. */ private readonly prise: (c: Case) => boolean) {}

  /** Ils arrivent quand la carte est déjà là : personne ne les attend pour jouer. */
  async venir(vue: VueCarte, carte: CarteJouable): Promise<void> {
    this.partir(); this.vue = vue; this.carte = carte;
    const alea = creerAlea(`${carte.id}/passants`), p = D.zone(carte.zone).biome.palette, mots = alea.melange([...PAROLES]);
    const vus = Array.from({ length: COMBIEN[this.p.qualite] }, (): ArtisanVu => {
      const apparence = { sexe: alea.chance(0.5) ? 'f' : 'h', peau: alea.choix(PEAUX), cheveux: alea.choix(CHEVEUX), yeux: '#4A3222', tenue: [alea.choix([p.accent, p.dominante, p.appui]), '#FFFDF8', '#C9A24A'] } as ApparenceArtisan;
      return { classe: alea.choix(D.tout.classes)!.id, apparence, tenue: [] };
    });
    for (const [i, a] of (await Promise.all(vus.map(v => apparenceArtisan(this.p.scene, v)))).entries()) {
      if (this.vue !== vue || vue.detruite) return;
      const c = a && this.but(carte.depart, 4, 13); if (!a || !c) continue;
      const pion = vue.ajouter(`passant:${i}`, a, { case: c, camp: 'neutre', regard: 'SO', echelle: 0.96 });
      this.gens.push({ pion, prochain: vue.scene.time.now + 600 + i * 1700, mots: mots.filter((_, k) => k % vus.length === i) });
      if (!this.p.reduit) void pion.emporter(k => ({ alpha: k }), 420).then(() => { if (!pion.detruit) pion.atterrir(); });
    }
  }
  partir(): void { this.gens = []; this.vue = this.carte = null; }   // la carte emporte ses pions

  /** Une case où l'on peut flâner, à cette distance. */
  private but(de: Case, pres: number, loin: number): Case | null {
    return this.vue && this.carte && ouFlaner(this.vue, this.carte, de, pres, loin, c => this.gene(c));
  }
  private gene(c: Case): boolean {
    const { carte, vue } = this;
    return !carte || !vue || this.prise(c) || vue.flots(c) || this.gens.some(g => memes(g.pion.case, c)) || carte.sorties.some(s => s.cases.some(x => memes(x, c))) || carte.passages.some(q => memes(q.case, c) || memes(q.acces, c));
  }
  maj(t: number): void {
    const { carte } = this; if (!carte) return;
    for (const g of this.gens) {
      if (t < g.prochain || g.pion.enMarche) continue;
      g.prochain = t + 3500 + Math.random() * 7000;
      const but = this.but(g.pion.case, 3, 9), k = but && monde.chemin(carte, g.pion.case, but, x => this.gene(x));
      if (k && k.length > 1 && k.length < 16) void g.pion.marcher(k, PAS);
    }
  }
  /** On lui parle : il s'arrête, se tourne vers nous et répond. */
  saluer(pion: Pion, moi: Pion): string | null {
    const g = this.gens.find(q => q.pion === pion); if (!g) return null;
    pion.arreter(); pion.regarderVers(moi.case); g.prochain = pion.terrain.scene.time.now + 5000;
    const mot = g.mots.shift(); if (!mot) return null;
    g.mots.push(mot);
    return mot;
  }
}
