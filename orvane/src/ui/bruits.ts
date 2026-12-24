// Chaque bouton touché fait un petit bruit, sauf si ce qu'il fait en a déjà fait un : un refus, une pièce qui tinte, un tiroir qui glisse.
import { son } from '../audio';

export function ecouterTouchers(racine: HTMLElement): void {
  let avant = 0;
  racine.addEventListener('click', () => { avant = son.demandes(); }, true);
  // En remontant : le bouton a déjà fait son travail, et le bruit qui va avec.
  racine.addEventListener('click', e => {
    const b = e.target instanceof Element ? e.target.closest('button, summary, [role="tab"], [role="radio"], [role="switch"]') : null;
    if (b && son.demandes() === avant) son.jouer(b.matches('[role="tab"], .filtres *, [role="radio"]') ? 'onglet' : 'toucher');
  });
}
