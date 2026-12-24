// Page d'essai des montures et des mascottes.
//   /essais/montures.html                      : les montures, montées par les huit classes
//   /essais/montures.html?regard=SE&marche=1   : de l'autre côté, au trot
//   /essais/montures.html?classe=merlanceur    : une seule classe sur toutes ; sexe=f
//   /essais/montures.html?mascottes=1          : les mascottes au pied d'un artisan
//   Autres réglages : quoi=ane-anis,chamoka (celles-là seulement), zoom=1.2, t=1500 (instant de la photo, en ms)
import type * as Phaser from 'phaser';
import type { Case, ClasseId, Direction } from '../src/types/commun';
import { D } from '../src/donnees';
import { monde } from '../src/monde';
import { type ArtisanVu, apparenceArtisan } from '../src/rendu/artisan';
import { VueCarte } from '../src/rendu/carte';
import { Compagnon } from '../src/rendu/compagnon';
import { creerEcran } from '../src/rendu/ecran';
import { apparenceMascotte, apparenceMonture, chargerCompagnons } from '../src/rendu/monstres';
import { MASCOTTES, MONTURES } from '../src/rendu/montures';

const q = new URLSearchParams(location.search), CLASSES: ClasseId[] = ['levainqueur', 'patissorcier', 'bouchevalier', 'pateladin', 'fromagicien', 'merlanceur', 'traitreur', 'legumancien'];
const betes = Object.keys(q.has('mascottes') ? MASCOTTES : MONTURES).filter(b => !q.has('quoi') || q.get('quoi')!.split(',').includes(b)), colonnes = Number(q.get('colonnes') ?? 5), regard = (q.get('regard') ?? 'SO') as Direction;
const ecran = creerEcran('t', {
  async create(this: Phaser.Scene) {
    const carte = monde.carte('sables-d-olonne.dune-part'), biome = D.zone('sables-d-olonne').biome;
    carte.decors = []; carte.relief = carte.relief.map(l => l.map(() => 0)); carte.terrain = carte.terrain.map(l => l.map(() => 'sol' as const));
    await chargerCompagnons(this, betes);
    const v = await VueCarte.ouvrir(this, carte, biome, { qualite: 'haute', densite: ecran.densite }), C: Case = [Math.round(carte.largeur / 2), Math.round(carte.hauteur / 2)];
    for (const [i, b] of betes.entries()) {
      const classe = (q.get('classe') ?? CLASSES[i % 8]!) as ClasseId, sexe = (q.get('sexe') ?? (i & 1 ? 'f' : 'h')) as 'f' | 'h';
      const a: ArtisanVu = { classe, tenue: [], apparence: { sexe, peau: '#E3BC94', cheveux: '#6B4A2E', yeux: '#4A3222', tenue: ['#F4EBDD', '#FFFDF8', '#C9A24A'] } }, vu = await apparenceArtisan(this, a);
      if (!vu) continue;
      // En lignes droites à l'écran : une colonne = 4 demi-cases vers la droite, une ligne = 4 cases vers le bas
      const col = i % colonnes - (colonnes - 1) / 2, lig = Math.floor(i / colonnes) - (Math.ceil(betes.length / colonnes) - 1) / 2, c: Case = [Math.round(C[0] + col * 2 + lig * 4), Math.round(C[1] - col * 2 + lig * 4)];
      const p = v.ajouter(b, vu, { case: c, camp: 'ami', regard, monture: q.has('mascottes') ? null : apparenceMonture(b) });
      p.anneau(true); p.etiquette(b, 0xfff2d6, 11);
      if (q.has('mascottes')) p.compagnon = new Compagnon(v, p, apparenceMascotte(b)!, () => true);
      if (q.has('marche')) { void (p.monture ?? p.corps).jouer('marche'); if (p.compagnon) void p.compagnon.corps.jouer('marche'); }
    }
    v.camera.debord = 2000; const m = v.point(C); v.camera.poser(m.x, m.y - 40, Number(q.get('zoom') ?? 1.2));
    this.events.on('update', (t: number, dt: number) => v.maj(t, dt));
    setTimeout(() => { (window as unknown as { pret: boolean }).pret = true; (window as unknown as { mesures: object }).mesures = { betes: betes.length }; }, Number(q.get('t') ?? 900));
  }
});
