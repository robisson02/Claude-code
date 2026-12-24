// Les couches de l'écran, du fond vers le dessus : HUD, conversation, panneaux, boîtes, annonces, chargement.
// Ce qui est sous une fenêtre ouverte ne reçoit plus ni le clavier ni les lecteurs d'écran.
import { h } from '../dom';
import { installerPanneaux, surPanneau } from '../panneaux';

type Nom = 'hud' | 'dialogue' | 'boites' | 'annonces' | 'attente';
const couches = {} as Record<Nom, HTMLElement>;
export const couche = (nom: Nom): HTMLElement => couches[nom];

const ouvertes = { dialogue: false, panneaux: false, boites: false };
export function fenetre(nom: keyof typeof ouvertes, ouverte: boolean): void {
  ouvertes[nom] = ouverte;
  const panneaux = document.getElementById('panneaux');
  couches.hud.inert = ouvertes.dialogue || ouvertes.panneaux || ouvertes.boites;
  couches.dialogue.inert = ouvertes.panneaux || ouvertes.boites;
  if (panneaux) panneaux.inert = ouvertes.boites;
  // Pour les feuilles de style : les bandes descendent sous le titre d'un panneau, le HUD s'efface pendant une conversation.
  document.documentElement.dataset.dessus = ouvertes.panneaux ? 'panneau' : ouvertes.dialogue ? 'dialogue' : '';
}

export function installerCouches(racine: HTMLElement): void {
  const poser = (nom: Nom) => { couches[nom] = h(`div.couche.couche--${nom}`); racine.append(couches[nom]); };
  poser('hud'); poser('dialogue');
  installerPanneaux(racine);
  poser('boites'); poser('annonces'); poser('attente');
  surPanneau(nom => fenetre('panneaux', nom !== null));
  racine.addEventListener('keydown', choisirAuxFleches);
}

const PAS: Record<string, number> = { ArrowRight: 1, ArrowDown: 1, ArrowLeft: -1, ArrowUp: -1 };
/** Dans tout groupe de choix (role="radiogroup"), les flèches passent d'un choix à l'autre. */
function choisirAuxFleches(e: KeyboardEvent): void {
  const pas = PAS[e.key], moi = pas ? (e.target as Element).closest<HTMLElement>('[role="radio"]') : null, groupe = moi?.closest('[role="radiogroup"]');
  if (!pas || !moi || !groupe) return;
  const tous = [...groupe.querySelectorAll<HTMLElement>('[role="radio"]')].filter(x => x === moi || x.getAttribute('aria-disabled') !== 'true');
  e.preventDefault(); e.stopPropagation();
  const suivant = tous[(tous.indexOf(moi) + pas + tous.length) % tous.length]!;
  suivant.focus(); suivant.click();
}

/** Bas du dernier cadre posé en haut de l'écran (frise, plaque du boss, Commande), en pixels : ce qui s'écrit sur le terrain reste dessous. */
export function entete(): number {
  const cadre = couches.hud.getBoundingClientRect(); let bas = 0;
  for (const e of couches.hud.querySelectorAll<HTMLElement>('[data-occupe], .bandeau > *')) {
    const b = e.getBoundingClientRect(); if (b.width > b.height && b.height && b.top - cadre.top < cadre.height / 2) bas = Math.max(bas, b.bottom - cadre.top);
  }
  return bas;
}

/** Ce que le HUD laisse au terrain, en pixels depuis chaque bord : la scène y centre sa caméra. Compte les pièces marquées `data-occupe`. */
export function zoneLibre(): { haut: number; bas: number; gauche: number; droite: number } {
  const z = { haut: 0, bas: 0, gauche: 0, droite: 0 }, cadre = couches.hud.getBoundingClientRect();
  for (const e of couches.hud.querySelectorAll<HTMLElement>('[data-occupe]')) {
    const b = e.getBoundingClientRect(), x = b.left - cadre.left, y = b.top - cadre.top;
    if (!b.width || !b.height) continue;
    if (b.height > b.width) { if (x < cadre.width / 2) z.gauche = Math.max(z.gauche, x + b.width); else z.droite = Math.max(z.droite, cadre.width - x); }
    else if (y < cadre.height / 2) z.haut = Math.max(z.haut, y + b.height); else z.bas = Math.max(z.bas, cadre.height - y);
  }
  return z;
}
