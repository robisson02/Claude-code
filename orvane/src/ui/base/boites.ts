// Les petites fenêtres qui attendent une réponse : confirmer, choisir. Elles passent au-dessus de tout.
import { son } from '../../audio';
import type { OptionChoix } from '../../types/api';
import type { CuriositeDef } from '../../types/contenu';
import { h, type Enfant } from '../dom';
import { bouton, fr, ligne } from '../composants';
import { iconeDecor, iconeUi } from '../../rendu/icones';
import { retenirAnnonces } from './annonces';
import { couche, fenetre } from './couches';

interface Boite {
  racine: HTMLElement; repondre(v: string | null): void;
  /** Il faut choisir une réponse : ni un toucher à côté, ni le retour du téléphone ne ferment la fenêtre. */
  exige: boolean;
}
/** Le temps de voir qu'une fenêtre vient de s'ouvrir : un doigt déjà en route vers le terrain ne la ferme pas. */
const REFLEXE = 500;
const pile: Boite[] = [];
export const boiteOuverte = (): boolean => pile.length > 0;
/** Répond « non » (ou rien) à la fenêtre du dessus. */
export function fermerBoite(): boolean {
  const b = pile[pile.length - 1];
  if (b && !b.exige) b.repondre(null);
  return !!b;
}

let clavier = false;
function ouvrir(titre: string | undefined, role: 'alertdialog' | 'dialog', monter: (repondre: (v: string | null) => void) => { corps: Enfant; pied: Enfant }, exige = false): Promise<string | null> {
  if (!clavier) {
    clavier = true;
    // Avant les panneaux : Échap ne ferme que la fenêtre du dessus.
    addEventListener('keydown', e => { if (e.key === 'Escape' && fermerBoite()) { e.preventDefault(); e.stopImmediatePropagation(); } }, true);
  }
  return new Promise(tenir => {
    const avant = document.activeElement, ouverte = performance.now();
    const b: Boite = {
      exige,
      racine: h('div.boite-voile', { onpointerdown: (e: PointerEvent) => { if (e.target === b.racine && !exige && performance.now() - ouverte > REFLEXE) b.repondre(null); } }),
      repondre(v) {
        const i = pile.indexOf(b);
        if (i < 0) return;
        pile.splice(i, 1);
        b.racine.classList.add('part');
        b.racine.inert = true;
        setTimeout(() => b.racine.remove(), 180);
        fenetre('boites', pile.length > 0);
        if (!pile.length) retenirAnnonces('boite', false);
        if (avant instanceof HTMLElement && avant.isConnected) avant.focus({ preventScroll: true });
        tenir(v);
      }
    };
    const { corps, pied } = monter(v => b.repondre(v));
    b.racine.append(h('section.boite', { role, 'aria-modal': 'true', 'aria-label': titre ?? 'Question', tabindex: '-1' },
      titre ? h('h2.boite__titre', null, fr(titre)) : null, h('div.boite__corps', null, corps), h('footer.boite__pied', null, pied)));
    pile.push(b);
    son.jouer('page');
    couche('boites').append(b.racine);
    fenetre('boites', true);
    retenirAnnonces('boite', true, true);
    (b.racine.querySelector<HTMLElement>('[data-cle="defaut"]') ?? b.racine.querySelector<HTMLElement>('.boite')!).focus({ preventScroll: true });
  });
}

export async function confirmer(texte: string, o: { titre?: string; oui?: string; non?: string; danger?: boolean } = {}): Promise<boolean> {
  const v = await ouvrir(o.titre, 'alertdialog', repondre => ({
    corps: h('p.boite__texte', null, fr(texte)),
    pied: [
      bouton(o.non ?? 'Non', { genre: 'discret', clic: () => repondre(null), cle: o.danger ? 'defaut' : '' }),
      bouton(o.oui ?? 'Oui', { genre: o.danger ? 'danger' : 'principal', clic: () => repondre('oui'), cle: o.danger ? '' : 'defaut' })
    ]
  }));
  return v === 'oui';
}

/** Une nouvelle à lire, avec un seul bouton pour la refermer. */
export async function annoncerBoite(titre: string, corps: Enfant, ok = 'D’accord'): Promise<void> {
  await ouvrir(titre, 'dialog', repondre => ({ corps, pied: bouton(ok, { genre: 'principal', clic: () => repondre('ok'), cle: 'defaut' }) }));
}

/** Une curiosité, de près. `n` : on vient de la trouver, voici où en est la collection. */
export const montrerCuriosite = (def: CuriositeDef, n?: { vues: number; total: number }): Promise<void> => annoncerBoite(def.nom, [
  h('div.boite__image', null, iconeDecor(def.id, 176)), h('p.boite__texte', null, fr(def.texte)),
  n ? h('p.boite__compte', null, fr(`Curiosité ${n.vues} sur ${n.total}${n.vues === n.total ? ' : tu les as toutes trouvées !' : ''}`)) : null
], n ? 'Bien vu !' : 'Fermer');

/** `annuler: null` : pas de porte de sortie, il faut prendre une des réponses. */
export function choisir(titre: string, options: OptionChoix[], o: { texte?: string; annuler?: string | null } = {}): Promise<string | null> {
  return ouvrir(titre, 'dialog', repondre => ({
    corps: [
      o.texte ? h('p.boite__texte', null, fr(o.texte)) : null,
      h('div.boite__options', null, options.map(x => ligne({
        icone: typeof x.icone === 'string' ? iconeUi(x.icone, 34) : x.icone ?? null, titre: fr(x.texte), detail: x.detail ? fr(x.detail) : undefined, grise: x.desactive, ...(x.desactive ? {} : { clic: () => repondre(x.id) })
      })))
    ],
    pied: o.annuler === null ? null : bouton(o.annuler ?? 'Annuler', { genre: 'discret', clic: () => repondre(null) })
  }), o.annuler === null);
}
