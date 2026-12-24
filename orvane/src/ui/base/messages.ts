// Les petites bandes du haut de l'écran : elles se lisent, ne bloquent aucun geste et s'en vont seules.
import { son } from '../../audio';
import { h } from '../dom';
import { fr } from '../composants';
import { iconeUi } from '../../rendu/icones';
import { couche } from './couches';
import { Bandes, type Bande, type GenreMessage } from './files';
import { retenirAnnonces } from './annonces';

const ICONES: Record<GenreMessage, string> = { info: 'menu-aide', succes: 'menu-valider', refus: 'menu-fermer', butin: 'menu-sac', quete: 'menu-quetes' };
const bandes = new Bandes(), dessins = new Map<number, HTMLElement>();
/** Les grands rubans laissent lire les bandes, mais pas plus longtemps que cela. */
const PATIENCE = 2600;
let pile: HTMLElement | null = null, minuterie = 0, depuis = 0;

const dessiner = (b: Bande): HTMLElement => h(`div.bande.bande--${b.genre}`, null, iconeUi(ICONES[b.genre], 28), h('span.bande__texte', null, b.texte), h('span.bande__n', { hidden: true }));

function mettreAJour(): void {
  const t = performance.now();
  bandes.passer(t);
  pile ??= couche('annonces').appendChild(h('div.bandes', { role: 'status', 'aria-live': 'polite' }));
  for (const [id, e] of dessins) if (!bandes.visibles.some(b => b.id === id)) { dessins.delete(id); e.classList.add('bande--part'); setTimeout(() => e.remove(), 220); }
  for (const b of bandes.visibles) {
    let e = dessins.get(b.id);
    if (!e) { dessins.set(b.id, (e = dessiner(b))); pile.append(e); }
    const n = e.querySelector<HTMLElement>('.bande__n')!;
    if (b.n > 1 && n.textContent !== `× ${b.n}`) { n.hidden = false; n.textContent = `× ${b.n}`; n.animate?.([{ transform: 'scale(1.35)' }, { transform: 'none' }], 200); }
  }
  clearTimeout(minuterie);
  const d = bandes.prochaine(t);
  if (d === null) depuis = 0; else depuis ||= t;
  const reste = d === null ? 0 : PATIENCE - (t - depuis);
  retenirAnnonces('bandes', reste > 0);
  if (d !== null) minuterie = window.setTimeout(mettreAJour, reste > 0 ? Math.min(d, reste) : d);
}

export function message(texte: string, genre: GenreMessage = 'info'): void {
  if (!texte) return;
  if (genre === 'refus') son.jouer('refus'); else if (genre === 'butin') son.jouer(texte.includes('Blé') ? 'ble' : 'objet');
  bandes.ajouter(fr(texte), genre, performance.now());
  mettreAJour();
}
