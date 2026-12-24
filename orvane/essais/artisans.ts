// Page d'essai des artisans peints : npx vite --port 5199, puis /essais/artisans.html?vue=teints (ou chapeaux, outils, habits, portraits, habitants, scene).
import * as Phaser from 'phaser';
import { CLASSES, type ClasseId, type Direction, type Sexe } from '../src/types/commun';
import type { ApparenceObjet, DessinPnj } from '../src/types/contenu';
import { apparenceArtisan, chargerArtisans, dessinerArtisan, type ArtisanVu } from '../src/rendu/artisan';
import { Corps, type Anim } from '../src/rendu/creature';
import { portraitArtisan, portraitPnj } from '../src/rendu/icones';

const q = new URLSearchParams(location.search), t = document.getElementById('t')!, vue = q.get('vue') ?? 'teints', taille = Number(q.get('taille') ?? 0), choix = q.get('classes')?.split(',') as ClasseId[] | undefined, formes = q.get('formes')?.split(',');
const LISTE = CLASSES.filter(c => !choix || choix.includes(c)), SEXES = (q.get('sexes')?.split(',') ?? ['h', 'f']) as Sexe[];
const PEAUX = ['#F6D7BE', '#F2C9A5', '#D9A071', '#C98F5E', '#B57A4B', '#8A5532', '#6E4429', '#5C3822'], CHEVEUX = ['#5A3A22', '#2B211D', '#C98A3A', '#9A3B22', '#D9C7A3', '#7A4A2A', '#1F2A38', '#B8562C'];
const TABLIERS = ['#1F5C4D', '#C5A572', '#7A2E2E', '#2F4B7C', '#E8E0CF', '#3C3C44', '#8C5A9E', '#C4622D'], CHEMISES = ['#FFFDF8', '#E8D8B8', '#BFD3E3', '#E3BFC4', '#CBD8B2', '#FFFDF8', '#4A4440', '#FFFDF8'], YEUX = ['#4A3222', '#8A5A1E', '#3B5E3A', '#3F6FA0', '#7A7F86', '#4A3222', '#3B5E3A', '#8A5A1E'], GALONS = ['#E9C46A', '#FFFDF8', '#D98E1F', '#C9BDA6', '#B4623A', '#D98C9C', '#E9C46A', '#26364F'];
const TOQUES = ['toque', 'calot', 'beret', 'casquette', 'bonnet', 'chapeau', 'couronne', 'foulard', 'casque', 'serre-tete', 'capuche', 'cloche'], OUTILS = ['rouleau', 'couteau', 'hachoir', 'louche', 'fouet', 'spatule', 'harpon', 'canne', 'rape', 'poele', 'pelle', 'serpette', 'pilon', 'ciseau', 'fourchette', 'plateau'];
const MOTIFS = ['rayures', 'carreaux', 'vichy', 'pois', 'losanges', 'etoiles', 'epis', 'ecailles', 'broderie'];
const VIVES = [['#FFFDF8', '#C73B3B'], ['#1F5C4D', '#E9C46A'], ['#7A2E2E', '#E8D8B8'], ['#2F4B7C', '#D9A441'], ['#C73B3B', '#FFFDF8'], ['#4A3A2C', '#B4623A'], ['#5E2B6B', '#E9C46A'], ['#C4622D', '#FFFDF8']];
const artisan = (classe: ClasseId, sexe: Sexe, i: number, tenue?: ApparenceObjet[]): ArtisanVu => { const n = (x: number) => (i + x) % 8; return { classe, tenue, apparence: { sexe, peau: PEAUX[n(0)]!, cheveux: CHEVEUX[n(sexe === 'f' ? 2 : 0)]!, yeux: YEUX[n(1)]!, tenue: [TABLIERS[n(0)]!, CHEMISES[n(3)]!, GALONS[n(0)]!] } }; };
function montrer(c: HTMLElement, nom = ''): void { const f = document.createElement('figure'); f.append(c); if (nom) { const l = document.createElement('figcaption'); l.textContent = nom; f.append(l); } t.append(f); }
const mesures: Record<string, number> = {};
let n = 0, somme = 0;
async function poser(a: ArtisanVu, dos: boolean, nom = '', echelle = 1): Promise<void> {
  const t0 = performance.now(), d = await dessinerArtisan(a, { dos, echelle });
  somme += performance.now() - t0; n++;
  if (d) { d.toile.style.height = `${(taille || 250) * d.toile.height / 500 / echelle}px`; montrer(d.toile, nom); }
}

class Scene extends Phaser.Scene {
  corps: Corps[] = [];
  constructor() { super('essai'); }
  update(temps: number): void { for (const c of this.corps) c.maj(temps); }
}
async function scene(): Promise<void> {
  t.className = 'jeu';
  const s = new Scene(), jeu = new Phaser.Game({ type: Phaser.WEBGL, parent: t, width: innerWidth, height: innerHeight, backgroundColor: '#7E8E5C', scene: s, render: { mipmapFilter: 'LINEAR_MIPMAP_LINEAR' } });
  await new Promise(f => jeu.events.once('ready', f)); await new Promise(f => setTimeout(f, 100));
  const zoom = Number(q.get('zoom') ?? 2), DIRS: Direction[] = ['SO', 'SE', 'NO', 'NE'], ANIMS = (q.get('anims')?.split(',') ?? ['repos', 'marche', 'attaque', 'incantation']) as Anim[];
  s.cameras.main.setZoom(zoom).setScroll(-innerWidth / 2 + innerWidth / 2 / zoom, -innerHeight / 2 + innerHeight / 2 / zoom);
  const t0 = performance.now();
  for (const [i, c] of LISTE.entries()) for (const [j, d] of DIRS.entries()) {
    const a = await apparenceArtisan(s, artisan(c, SEXES[(i + 1) % SEXES.length]!, i, [{ forme: TOQUES[(i * 5) % 12]!, couleurs: VIVES[i]! }, { forme: OUTILS[(i * 3 + 1) % 16]!, couleurs: VIVES[(i + 3) % 8]! }, { forme: 'tablier', couleurs: VIVES[(i + 1) % 8]!, motif: MOTIFS[i] }]));
    if (!a) continue;
    const k = new Corps(s, a), an = ANIMS[j % ANIMS.length]!;
    k.x = 60 + i * 92 - (LISTE.length > 4 ? 0 : -20); k.y = 100 + j * 108; k.regarder(d); s.corps.push(k);
    const boucle = async (): Promise<void> => { if (an === 'repos') return; await k.jouer(an, an === 'marche' ? { duree: 4000 } : {}); await new Promise(f => setTimeout(f, 500)); void boucle(); };
    void boucle();
  }
  mesures.msScene = Math.round(performance.now() - t0);
}

if (vue !== 'scene') await chargerArtisans(LISTE);
if (vue === 'teints') {
  for (const dos of [false, true]) for (const s of SEXES) for (const [i, c] of LISTE.entries()) await poser(artisan(c, s, i + Number(q.get('decale') ?? 0) + (s === 'f' ? 3 : 0)), dos);
} else if (vue === 'chapeaux') {
  for (const [j, f] of (formes ?? TOQUES).entries()) for (const [i, c] of LISTE.entries()) for (const s of SEXES) for (const dos of [false, true]) await poser(artisan(c, s, i + (s === 'f' ? 3 : 0), [{ forme: f, couleurs: VIVES[j % 8]!, motif: q.get('motif') ?? undefined }]), dos, dos ? '' : f);
} else if (vue === 'outils') {
  for (const [j, f] of (formes ?? OUTILS).entries()) for (const [i, c] of LISTE.entries()) for (const s of SEXES) for (const dos of [false, true]) await poser(artisan(c, s, i + j, [{ forme: f, couleurs: VIVES[j % 8]! }]), dos, dos ? '' : f);
} else if (vue === 'habits') {
  for (const [j, m] of [...MOTIFS, undefined].entries()) for (const [i, c] of LISTE.entries()) for (const s of SEXES) for (const dos of [false, true]) await poser(artisan(c, s, i + j, [{ forme: j % 3 === 2 ? 'tunique' : 'tablier', couleurs: VIVES[(j + 1) % 8]!, motif: m }, { forme: 'cordon', couleurs: ['#7A2E2E'] }, { forme: 'sabots', couleurs: ['#3C3C44'] }]), dos, dos ? '' : `${m}`);
} else if (vue === 'portraits') {
  for (const dos of [false, true]) for (const [i, c] of LISTE.entries()) for (const s of SEXES) montrer(portraitArtisan(artisan(c, s, i), taille || 110, { dos }));
  for (const [i, c] of LISTE.entries()) montrer(portraitArtisan(artisan(c, 'f', i), taille || 110, { cadrage: 'entier' }));
  for (const [i, c] of LISTE.entries()) montrer(portraitArtisan(artisan(c, 'h', i), 40));
} else if (vue === 'habitants') {
  const fiches = import.meta.glob<{ nom: string; dessin: DessinPnj }[]>('../donnees/zones/*/pnj.json', { eager: true, import: 'default' });
  for (const o of [{}, { cadrage: 'entier' }] as const) for (const p of Object.values(fiches).flat()) { const c = portraitPnj(p.dessin, taille || 92, o); c.style.cssText += o.cadrage ? '' : ';border-radius:50%;background:#EADBBB'; montrer(c, p.nom); }
} else await scene();
if (n) mesures.msParVue = Math.round(somme / n * 10) / 10;
Object.assign(window, { pret: true, mesures });
