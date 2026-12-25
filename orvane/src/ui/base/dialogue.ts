// La conversation avec un habitant : son portrait, son texte qui s'écrit, les réponses. Ce que font les réponses passe par systeme.executer.
import { son } from '../../audio';
import type { ActionDialogue, DialogueDef, NoeudDialogue, PnjDef } from '../../types/contenu';
import type { Demande } from '../../types/api';
import { h, mouvementReduit, remplacer, vider } from '../dom';
import { fr } from '../composants';
import { iconeObjet, iconeUi, portraitArtisan } from '../../rendu/icones';
import { bus } from '../../noyau/bus';
import { jeu } from '../../noyau/jeu';
import { systeme } from '../../systeme';
import { ouvrirPanneau } from '../panneaux';
import { enBref } from '../panneaux/artisan/objets';
import { couche, fenetre } from './couches';
import { message } from './messages';
import { portraitPnj } from './portraits';
import { iconeReponse, reponsesMontrees, type ReponseMontree } from './reponses';

const PAS_MS = 24, LETTRES = 2, SOUFFLE_MS = 160;

/** Écrit le texte lettre après lettre. Le reste est déjà posé, invisible : la fenêtre ne bouge pas. */
function ecrire(e: HTMLElement, texte: string, fini: () => void): () => void {
  if (mouvementReduit()) { e.textContent = texte; fini(); return () => {}; }
  const dit = h('span'), reste = h('span.dialogue__reste', null, texte);
  let i = 0, t = 0;
  const finir = () => { clearTimeout(t); e.textContent = texte; fini(); };
  const suite = () => {
    // Une fin de phrase se respire.
    const phrase = /[.!?…]\s/.exec(texte.slice(i, i + LETTRES + 1));
    i += phrase ? phrase.index + 1 : LETTRES;
    dit.textContent = texte.slice(0, i); reste.textContent = texte.slice(i);
    if (i >= texte.length) return finir();
    t = window.setTimeout(suite, phrase ? SOUFFLE_MS : PAS_MS);
  };
  remplacer(e, dit, reste);
  t = window.setTimeout(suite, 120);
  return finir;
}

interface Fenetre {
  /** Montre une réplique ; se tient à la réponse choisie, ou à null si l'on s'en va. */
  dire(n: NoeudDialogue, reponses: ReponseMontree[]): Promise<ReponseMontree | null>;
  partir(): void;
  fermer(): void;
}
let ouverte: Fenetre | null = null;
export const dialogueOuvert = (): boolean => ouverte !== null;
/** S'en aller au milieu d'une conversation (retour du téléphone, Échap). */
export function quitterDialogue(): boolean { ouverte?.partir(); return ouverte !== null; }

function ouvrir(pnj: PnjDef): Fenetre {
  let finir: (() => void) | null = null, repondre: ((r: ReponseMontree | null) => void) | null = null;
  const cadre = h('div.dialogue__portrait'), nom = h('div.dialogue__nom'), texte = h('p.dialogue__texte', { 'aria-hidden': 'true' }), lu = h('p.lu', { 'aria-live': 'polite' }), choix = h('div.dialogue__reponses', { role: 'group', 'aria-label': 'Réponses' });
  const racine = h('section.dialogue', { role: 'dialog', 'aria-label': `Conversation avec ${pnj.nom}`, tabindex: '-1', onclick: () => finir?.() },
    cadre, h('div.dialogue__page', null, nom, lu, texte, choix), h('button.dialogue__partir', { type: 'button', 'aria-label': 'Partir', onclick: (e: Event) => { e.stopPropagation(); repondre?.(null); } }, iconeUi('menu-fermer', 28)));
  const touches = (e: KeyboardEvent) => {
    if (couche('dialogue').inert) return;
    if (e.key === 'Escape') { e.preventDefault(); e.stopImmediatePropagation(); repondre?.(null); }
    else if (finir && (e.key === 'Enter' || e.key === ' ')) { e.preventDefault(); e.stopImmediatePropagation(); finir(); }
    else if (/^[1-9]$/.test(e.key)) choix.querySelectorAll<HTMLElement>('.reponse')[Number(e.key) - 1]?.click();
  };
  addEventListener('keydown', touches, true);
  couche('dialogue').append(racine);
  fenetre('dialogue', true);
  racine.focus({ preventScroll: true });

  return {
    dire(n, reponses) {
      const moi = n.qui === 'moi', a = jeu.artisan, t = fr(n.texte);
      racine.classList.toggle('dialogue--moi', moi);
      remplacer(cadre, moi ? portraitArtisan(a, 92) : portraitPnj(pnj, 92));
      remplacer(nom, h('strong', null, moi ? a.nom : pnj.nom), !moi && pnj.titre ? h('small', null, pnj.titre) : null);
      lu.textContent = t;
      vider(choix);
      return new Promise(tenir => {
        repondre = r => { repondre = null; tenir(r); };
        choix.classList.add('dialogue__reponses--attente');
        // Une récompense à choisir se montre : son dessin, son genre et ce qu'elle apporte
        const recompense = (r: ReponseMontree) => { const ref = r.actions.map(a => (a.type === 'terminer-quete' ? (a as { choix?: string }).choix : undefined)).find(Boolean); return ref ? systeme.objet(ref) : null; };
        choix.append(...reponses.map(r => ({ r, prix: recompense(r) })).map(({ r, prix }) => h('button', {
          class: 'reponse', type: 'button', 'aria-disabled': r.raison ? 'true' : null,
          onclick: (e: Event) => { if (finir) return; e.stopPropagation(); if (r.raison) message(r.raison, 'refus'); else repondre?.(r); }
        }, prix && !r.raison ? iconeObjet(prix, 46) : iconeUi(r.raison ? 'menu-verrou' : iconeReponse(r), 30), h('span.reponse__texte', null, h('span', null, fr(r.texte)), r.raison || prix ? h('small', null, fr(r.raison ?? enBref(prix!))) : null))));
        finir = ecrire(texte, t, () => {
          finir = null;
          choix.classList.remove('dialogue__reponses--attente');
          if (racine.matches(':focus-visible')) choix.querySelector<HTMLElement>('.reponse:not([aria-disabled])')?.focus({ preventScroll: true });
        });
        if (!choix.classList.contains('dialogue__reponses--attente')) finir = null;
      });
    },
    partir() { repondre?.(null); },
    fermer() {
      removeEventListener('keydown', touches, true);
      racine.classList.add('part');
      racine.inert = true;
      setTimeout(() => racine.remove(), 220);
      ouverte = null;
      fenetre('dialogue', false);
    }
  };
}

const genreDe = (t: string): 'quete' | 'butin' | 'info' => (/quête/i.test(t) ? 'quete' : /^Tu (reçois|gagnes)/.test(t) ? 'butin' : 'info');

/** Fait ce que dit la réponse. Rend le nœud suivant, null pour finir, undefined pour rester (refus). `apres` : ce qui attend la fin. */
async function agir(r: ReponseMontree, apres: Demande[]): Promise<string | null | undefined> {
  const x = systeme.executer(jeu.compte, jeu.artisan, r.actions);
  if (x.refuse) { x.textes.forEach(t => message(t, 'refus')); return undefined; }
  x.textes.forEach(t => message(t, genreDe(t)));
  if (r.actions.some(a => a.type === 'soigner')) son.jouer('soin');
  let fin = r.vers === null;
  for (const a of x.effets as ActionDialogue[]) {
    switch (a.type) {
      case 'boutique': await ouvrirPanneau('boutique', { boutique: a.boutique }); break;
      case 'ouvrir': await ouvrirPanneau(a.panneau); break;
      case 'voyager': apres.push({ quoi: 'voyager', carte: a.carte, moyen: 'pnj' }); fin = true; break;
      case 'combat': apres.push({ quoi: 'combat', groupe: a.groupe }); fin = true; break;
      case 'duel': apres.push({ quoi: 'duel', pnj: a.pnj }); fin = true; break;
      case 'chez-soi': apres.push({ quoi: 'chez-soi' }); fin = true; break;
      // La récompense reste à choisir : le journal des quêtes s'en charge.
      case 'terminer-quete': await ouvrirPanneau('quetes', { quete: a.quete }); break;
      case 'fin': fin = true; break;
    }
  }
  return fin ? null : r.vers;
}

export async function dialogue(pnj: PnjDef, d: DialogueDef): Promise<void> {
  ouverte?.partir();
  const f = (ouverte = ouvrir(pnj)), apres: Demande[] = [];
  let id: string | undefined;
  try {
    for (;;) {
      const { compte, artisan } = jeu, n = systeme.noeudDialogue(compte, artisan, d, id);
      if (!n) break;
      const brut = d.noeuds.find(x => x.id === n.id) ?? n;
      const l = reponsesMontrees(brut, n, c => systeme.evaluer(c, compte, artisan), c => systeme.expliquer(c, compte, artisan)), r = await f.dire(n, l);
      if (!r) {
        // Partir quand il ne restait qu'à dire au revoir, c'est dire au revoir : l'étape racontée compte
        const adieu = l.every(x => x.vers === null) ? l.find(x => !x.raison && x.actions.every(a => a.type === 'fin' || (a.type as string) === 'valider-etape')) : undefined;
        if (adieu) await agir(adieu, apres);
        break;
      }
      const suite = await agir(r, apres);
      if (suite === null) break;
      id = suite ?? n.id;
    }
  } finally { f.fermer(); }
  for (const x of apres) bus.emettre('demande', x);
}
