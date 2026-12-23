// Les HUD sont mis à jour souvent : on ne redessine que ce qui a changé.
import { remplacer, type Enfant } from '../dom';

/** Une partie d'écran qui se redessine seulement quand sa clé change. */
export function partie(e: HTMLElement): (cle: string, dessiner: () => Enfant) => boolean {
  let vue: string | null = null;
  return (cle, dessiner) => {
    if (cle === vue) return false;
    vue = cle;
    remplacer(e, dessiner());
    return true;
  };
}

/** Écrit un attribut, un texte ou une classe seulement s'il change : le navigateur ne recalcule rien pour rien. */
export const poserTexte = (e: Element, t: string): void => { if (e.textContent !== t) e.textContent = t; };
export const poserAttribut = (e: Element, nom: string, v: string | null): void => { if (e.getAttribute(nom) !== v) { if (v === null) e.removeAttribute(nom); else e.setAttribute(nom, v); } };
export const poserStyle = (e: HTMLElement, nom: string, v: string): void => { if (e.style.getPropertyValue(nom) !== v) e.style.setProperty(nom, v); };
