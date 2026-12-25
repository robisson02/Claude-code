// L'Arrière-boutique à l'écran : ses murs et leurs portraits, ses meubles que l'on touche, et ceux qui y vivent pendant que l'on court le monde.
import type { CarteJouable } from '../types/api';
import type { Case } from '../types/commun';
import type { Artisan } from '../types/etat';
import { son } from '../audio';
import { D } from '../donnees';
import { paysDeLaPiece, PIECE } from '../donnees/chez-soi';
import { monde } from '../monde';
import { jeu } from '../noyau/jeu';
import { deQui } from '../noyau/textes';
import { apparenceArtisan } from '../rendu/artisan';
import type { Objet, VueCarte } from '../rendu/carte';
import { atlasDe, chargerAtlas } from '../rendu/images';
import { apparenceMascotte, apparenceMonture, chargerCompagnons } from '../rendu/monstres';
import { PLAN } from '../rendu/constantes';
import { type Cadre, CADRE, type Cote, MUR, peindreMur, peindreTapis, PLACES, surLeMur } from '../rendu/mur';
import type { Pion } from '../rendu/pion';
import { imageDecor } from '../rendu/pose';
import { systeme } from '../systeme';
import { ui } from '../ui';
import { ouFlaner } from './passants';
import type { Plateau } from './plateau';

/** Combien de bêtes se promènent, dont au plus deux montures : la pièce est petite. */
const BETES = { basse: 2, normale: 4, haute: 6 } as const, MONTURES = 2;
/** Millisecondes par case, et netteté des murs en pixels par unité. */
const PAS = 460, FINESSE = { basse: 1.5, normale: 2, haute: 2.6 } as const;
const memes = (a: Case, b: Case): boolean => a[0] === b[0] && a[1] === b[1];

const MEUBLES = { 'coffre': 'Garde-manger', 'pots-de-peinture': 'Au rouleau', 'lit-de-salade': 'Lit de salade' } as const;
type Usage = keyof typeof MEUBLES | 'vitrine';
export interface Meuble { usage: Usage; case: Case; emprise: [number, number]; image: Phaser.GameObjects.Image }
/** Ce que le doigt a trouvé. */
export type Chose = { meuble: Meuble } | { cadre: Cadre & { fois: number } } | { ami: { pion: Pion; artisan: Artisan } };

export class ChezSoi {
  private vue: VueCarte | null = null;
  private carte: CarteJouable | null = null;
  /** Les deux murs et le tapis. */
  private murs: Phaser.GameObjects.Image[] = [];
  private cadres: (Cadre & { cote: Cote; fois: number })[] = [];
  private coin = { x: 0, y: 0 };
  private fond: Case = [0, 0];
  private meubles: Meuble[] = [];
  private poses: Objet[] = [];
  private amis: { pion: Pion; artisan: Artisan }[] = [];
  private betes: { pion: Pion; prochain: number }[] = [];
  /** Qui vivait là quand on est entré. */
  private maisonnee = '';

  constructor(private readonly p: Plateau, /** Une case prise par quelqu'un ou quelque chose. */ private readonly prise: (c: Case) => boolean) {}

  /** Habille la pièce ; on ne la découvre qu'une fois ses murs peints. */
  async venir(vue: VueCarte, carte: CarteJouable): Promise<void> {
    this.partir(); this.vue = vue; this.carte = carte; this.maisonnee = this.recenser();
    const pays = paysDeLaPiece(carte.id), { compte } = jeu, porte = carte.passages.find(q => q.passage.moyen === 'porte')!, [dx, dy] = [porte.case[0] - PIECE.porte[0], porte.case[1] - PIECE.porte[1]], ici = ([x, y]: Case): Case => [x + dx, y + dy];
    const { x, y } = vue.point(ici([1, 1])); this.coin = { x, y: y - 16 }; this.fond = ici([PIECE.four[0] + 1, PIECE.four[1]]);
    this.cadres = systeme.portraitsDeChezSoi(compte).slice(0, PLACES.length).map(({ boss, fois }, i) => ({ ...PLACES[i]!, boss: fois ? boss : null, fois }));
    const brigade = systeme.brigade(compte), amis = compte.artisans.filter(a => !brigade.includes(a)).slice(0, PIECE.amis.length), betes = this.choisir(), vu = this.curiosite();
    const [, , , vus] = await Promise.all([
      this.peindre(vue, pays), chargerCompagnons(vue.scene, betes.map(b => b.dessin)), vu ? chargerAtlas(vue.scene, [atlasDe(vu) ?? []].flat()) : null, Promise.all(amis.map(a => apparenceArtisan(vue.scene, a)))
    ]);
    if (this.vue !== vue || vue.detruite) return;
    for (const d of vue.decors) if (d.pose.id in MEUBLES) {
      const usage = d.pose.id as keyof typeof MEUBLES;
      vue.nommer(MEUBLES[usage], d.image); this.meubles.push({ usage, case: d.pose.case, emprise: d.pose.emprise, image: d.image });
    }
    const im = vu && imageDecor(vu, carte.zone);
    if (im) { const o = vue.poser(im, ici(PIECE.vitrine), { hauteur: Math.min(im.h / 3.2, 62), k: 0.5 }); this.poses.push(o); this.meubles.push({ usage: 'vitrine', case: o.case, emprise: [1, 1], image: o.image }); }
    amis.forEach((artisan, i) => {
      const v = vus[i]; if (!v) return;
      const c = ici(PIECE.amis[i]!), pion = vue.ajouter(`ami:${artisan.id}`, v, { case: c, camp: 'neutre', regard: i % 2 ? 'SO' : 'SE' });
      pion.etiquette(artisan.nom, 0xffe9bd, 12.5); this.amis.push({ pion, artisan });
    });
    for (const [i, b] of betes.entries()) {
      const a = b.monture ? apparenceMonture(b.dessin, 0.86) : apparenceMascotte(b.dessin), c = a && ouFlaner(vue, carte, carte.depart, 1, 8, q => this.gene(q)); if (!a || !c) continue;
      this.betes.push({ pion: vue.ajouter(`bete:${i}`, a, { case: c, camp: 'neutre', regard: i % 2 ? 'SE' : 'SO' }), prochain: vue.scene.time.now + 800 + i * 900 });
    }
  }
  /** Les pions s'en vont avec la carte ; les murs, le tapis et ce qu'on a posé, non : la même carte peut resservir sans eux. */
  partir(): void {
    for (const m of this.murs) { const cle = m.texture.key, { textures } = m.scene; m.destroy(); textures.remove(cle); }
    for (const o of this.poses) if (o.image.scene) o.detruire();
    this.murs = []; this.poses = []; this.cadres = []; this.meubles = []; this.amis = []; this.betes = []; this.vue = this.carte = null;
  }

  private async peindre(vue: VueCarte, pays: string): Promise<void> {
    const palette = D.zone(pays).biome.palette, finesse = FINESSE[this.p.qualite];
    const poser = (nom: string, m: { toile: HTMLCanvasElement; l: number; h: number }, x: number, y: number, plan: number): void => {
      if (this.vue !== vue || vue.detruite) return;
      const cle = `chez-soi:${nom}`; if (vue.scene.textures.exists(cle)) vue.scene.textures.remove(cle);
      vue.scene.textures.addCanvas(cle, m.toile);
      this.murs.push(vue.scene.add.image(x, y, cle).setOrigin(0, 0).setDisplaySize(m.l, m.h).setDepth(plan));
    };
    const { tapis } = PIECE, { x, y } = this.coin;
    await Promise.all([
      ...(['gauche', 'droite'] as const).map(async cote => {
        const m = await peindreMur({ pays, palette, cote, cases: cote === 'droite' ? PIECE.large : PIECE.long, cadres: this.cadres.filter(k => k.cote === cote), finesse });
        poser(cote, m, x - (cote === 'gauche' ? m.l : 0), y - MUR.haut, -100);
      }),
      peindreTapis({ pays, palette, long: tapis.long, large: tapis.large, finesse }).then(m => {
        const [u, v] = [tapis.case[0] - 1, tapis.case[1] - 1];
        poser('tapis', m, x + (u - v - tapis.large) * 32, y + (u + v) * 16, PLAN.calques - 20);
      })
    ]);
  }
  /** Les bêtes de sortie : pas toujours les mêmes. */
  private choisir(): { dessin: string; monture: boolean }[] {
    let montures = 0;
    return systeme.betesDeChezSoi(jeu.compte).map(b => ({ b, n: Math.random() })).sort((x, y) => x.n - y.n)
      .flatMap(({ b }) => { const e = D.objet(b.ref).equipement!, dessin = (e.mascotte ?? e.monture)!.dessin, monture = b.genre === 'monture'; return monture && ++montures > MONTURES ? [] : [{ dessin, monture }]; }).slice(0, BETES[this.p.qualite]);
  }
  /** La dernière curiosité que l'on a vue. */
  private curiosite(): string | null { const l = Object.keys(jeu.compte.compteurs).filter(k => k.startsWith('curiosite:')).map(k => k.slice(10)).filter(id => D.existe('curiosite', id)); return l[l.length - 1] ?? null; }

  /** Les artisans restés à la maison : leur dessin sert encore. */
  get hotes(): Artisan[] { return this.amis.map(a => a.artisan); }
  /** Les amis au repos et les bêtes que personne n'emmène, en un mot. */
  private recenser(): string {
    const { compte } = jeu, l = systeme.brigade(compte);
    return JSON.stringify([compte.artisans.filter(a => !l.includes(a)).map(a => a.id), systeme.betesDeChezSoi(compte).map(b => b.ref).sort()]);
  }
  /** Quelqu'un est parti ou vient de rentrer depuis que l'on est là, ami ou bête : la pièce est à refaire. */
  get perime(): boolean { return !!this.vue && this.maisonnee !== this.recenser(); }
  /** Une case prise par ce que l'on a posé, ou par quelqu'un qui attend. */
  obstacle(c: Case): boolean { return this.poses.some(o => memes(o.case, c)) || this.amis.some(a => memes(a.pion.case, c)); }
  /** Les bêtes ne passent ni sur quelqu'un, ni devant la porte, ni dans le coin que le four cache. */
  private gene(c: Case): boolean { return this.prise(c) || (c[0] <= this.fond[0] && c[1] <= this.fond[1]) || this.betes.some(b => memes(b.pion.case, c)) || !!this.carte?.passages.some(q => memes(q.acces, c)); }

  /** Ce qu'il y a sous le doigt, en unités du monde. */
  viser(m: { x: number; y: number }, marge: number): Chose | null {
    const { vue } = this; if (!vue) return null;
    const pion = vue.pionEn(m.x, m.y, marge, q => q.id.startsWith('ami:')), ami = this.amis.find(a => a.pion === pion); if (ami) return { ami };
    const meuble = this.meubles.find(({ image }) => { const b = image.getBounds(); return m.x > b.x - marge && m.x < b.right + marge && m.y > b.y - marge && m.y < b.bottom + marge; }); if (meuble) return { meuble };
    const cadre = this.cadres.find(({ cote, a, h }) => { const c = surLeMur(cote, a, h); return Math.abs(m.x - this.coin.x - c.x) < CADRE.l / 2 + 1 && Math.abs(m.y - this.coin.y - c.y) < CADRE.h / 2 + 4; });
    return cadre ? { cadre } : null;
  }
  /** Un portrait dit qui c'est ; un clou, qu'il attend. */
  regarder({ boss, fois }: { boss: string | null; fois: number }): void {
    son.jouer('page');
    if (!boss) { ui.message('Un clou, tout seul. Quelqu’un manque encore au mur.', 'info'); return; }
    const b = D.boss(boss); ui.message(`${b.nom}, « ${b.titre} ». ${fois > 1 ? `Déjà ${fois} portraits ${deQui(b.nom)}, on n’a gardé que le meilleur.` : 'C’est ton meilleur souvenir : la pose est d’époque.'}`, 'info');
  }
  /** On est devant un meuble : on s'en sert. */
  async servir(m: Meuble, moi: Pion): Promise<void> {
    if (m.usage === 'coffre') { son.jouer('coffre'); await ui.ouvrir('garde-manger'); return; }
    if (m.usage === 'pots-de-peinture') { await ui.ouvrir('papier-peint'); return; }
    if (m.usage === 'vitrine') { await ui.ouvrir('succes', { onglet: 'curiosites' }); return; }
    const r = systeme.dormirChezSoi(jeu.compte);
    if (!r.ok) { ui.message(r.raison!, 'refus'); return; }
    son.jouer('soin');
    if (this.vue) for (let i = 0; i < 3; i++) this.vue.flotter('Zzz…', moi, { teinte: 0xcfe8a0, corps: 15 + i * 2, retard: i * 420 });
    ui.message('Une feuille sur les yeux, une feuille sur les pieds. La brigade est en pleine forme !', 'succes');
  }
  /** Va voir un ami : on se regarde, puis on compose la brigade. */
  async saluer({ pion, artisan }: { pion: Pion; artisan: Artisan }, moi: Pion): Promise<void> {
    moi.regarderVers(pion.case); pion.regarderVers(moi.case); son.jouer('ouvrir');
    await ui.ouvrir('brigade', { choisi: artisan.id });
  }

  maj(t: number): void {
    const { vue, carte } = this; if (!vue || !carte) return;
    for (const b of this.betes) {
      if (t < b.prochain || b.pion.enMarche) continue;
      b.prochain = t + 2600 + Math.random() * 6000;
      const but = ouFlaner(vue, carte, b.pion.case, 2, 6, c => this.gene(c)), k = but && monde.chemin(carte, b.pion.case, but, c => this.gene(c));
      if (k && k.length > 1 && k.length < 12) void b.pion.marcher(k, PAS);
    }
  }
}
