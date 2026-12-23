// Page d'essai des artisans peints : npx vite --port 5199, puis /essais/artisans.html?vue=teints (chapeaux, outils, portraits, scene).
import { CLASSES, type ClasseId, type Sexe } from '../src/types/commun';
import { chargerArtisans, dessinerArtisan, type ArtisanVu } from '../src/rendu/artisan';
import { portraitArtisan } from '../src/rendu/icones';

const q = new URLSearchParams(location.search), t = document.getElementById('t')!, vue = q.get('vue') ?? 'teints', taille = Number(q.get('taille') ?? 0), choix = q.get('classes')?.split(',') as ClasseId[] | undefined;
const LISTE = CLASSES.filter(c => !choix || choix.includes(c)), SEXES: Sexe[] = ['h', 'f'];
const PEAUX = ['#F6D7BE', '#F2C9A5', '#D9A071', '#C98F5E', '#B57A4B', '#8A5532', '#6E4429', '#5C3822'], CHEVEUX = ['#5A3A22', '#2B211D', '#C98A3A', '#9A3B22', '#D9C7A3', '#7A4A2A', '#1F2A38', '#B8562C'];
const TABLIERS = ['#1F5C4D', '#C5A572', '#7A2E2E', '#2F4B7C', '#E8E0CF', '#3C3C44', '#8C5A9E', '#C4622D'], CHEMISES = ['#FFFDF8', '#E8D8B8', '#BFD3E3', '#E3BFC4', '#CBD8B2', '#FFFDF8', '#4A4440', '#FFFDF8'], YEUX = ['#4A3222', '#8A5A1E', '#3B5E3A', '#3F6FA0', '#7A7F86', '#4A3222', '#3B5E3A', '#8A5A1E'];
const artisan = (classe: ClasseId, sexe: Sexe, i: number): ArtisanVu => { const n = (x: number) => (i + x) % 8; return { classe, apparence: { sexe, peau: PEAUX[n(0)]!, cheveux: CHEVEUX[n(sexe === 'f' ? 2 : 0)]!, yeux: YEUX[n(1)]!, tenue: [TABLIERS[n(0)]!, CHEMISES[n(3)]!, '#FFFFFF'] } }; };
function montrer(c: HTMLElement, nom = ''): void { const f = document.createElement('figure'); f.append(c); if (nom) { const l = document.createElement('figcaption'); l.textContent = nom; f.append(l); } t.append(f); }

const mesures: Record<string, number> = {};
if (vue === 'teints') {
  await chargerArtisans(LISTE);
  let n = 0, somme = 0;
  for (const dos of [false, true]) for (const s of SEXES) for (const [i, c] of LISTE.entries()) {
    const t0 = performance.now(), d = await dessinerArtisan(artisan(c, s, i + Number(q.get('decale') ?? 0) + (s === 'f' ? 3 : 0)), { dos });
    somme += performance.now() - t0; n++;
    if (d) { d.toile.style.height = `${(taille || 250) * d.corps.h / 500}px`; montrer(d.toile); }
  }
  mesures.msParVue = Math.round(somme / n * 10) / 10;
} else if (vue === 'portraits') {
  await chargerArtisans(LISTE);
  for (const dos of [false, true]) for (const [i, c] of LISTE.entries()) for (const s of SEXES) montrer(portraitArtisan(artisan(c, s, i), taille || 110, { dos }));
  for (const [i, c] of LISTE.entries()) montrer(portraitArtisan(artisan(c, 'f', i), taille || 110, { cadrage: 'entier' }));
  for (const [i, c] of LISTE.entries()) montrer(portraitArtisan(artisan(c, 'h', i), 40));
}
Object.assign(window, { pret: true, mesures });
