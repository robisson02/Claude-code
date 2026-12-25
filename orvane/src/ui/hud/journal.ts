// Le journal du combat : qui a fait quoi, tour par tour. La scène lui donne chaque événement au moment où elle le montre ;
// il n'en sait donc jamais plus que le joueur. Sans DOM : le panneau « journal » le met en page.
import type { Camp, Combattant, EtatCombat, Evenement, ObjetAuSol } from '../../combat/types';
import type { SortDef } from '../../types/contenu';
import { D } from '../../donnees';
import { nomEtat } from '../../combat/constantes';
import { nombre } from '../../noyau/textes';
import { ETATS_BONS, texteBonus, tours } from './mots';

/** Quelqu'un, tel qu'on le voyait à ce moment-là : un loup sous la laine garde ici son étiquette de mouton. */
export type Qui = string;
export type Ton = 'mal' | 'bien' | 'garde' | 'etat' | 'gris';
/** `cle` : un même effet posé deux fois de suite (deux couches de Brûlé) ne s'écrit qu'une fois, dans son dernier état. */
export interface EffetNote { cible: Qui; texte: string; ton: Ton; cle?: string }
export interface ActionNotee {
  genre: 'sort' | 'objet' | 'pas' | 'sol' | 'etat' | 'boss' | 'mot';
  texte: string;
  detail?: string;
  /** Celui qui agit, si ce n'est pas celui dont c'est le tour (un Ustensile, un Commis, le boss qui répond). */
  acteur?: Qui;
  sort?: SortDef;
  /** Un objet du sac. */
  ref?: string;
  maitre?: boolean;
  pas?: number;
  effets: EffetNote[];
}
/** `fini` : ce combattant a rendu la main. */
export interface TourNote { qui: Qui | null; actions: ActionNotee[]; fini?: true }
export interface MancheNotee { n: number; tours: TourNote[] }

/** Ce que fait un objet posé quand il se déclenche. */
const AU_SOL: Partial<Record<ObjetAuSol['quoi'], string>> = { fournee: 'éclate', piege: 'se déclenche', graine: 'pousse', nappe: 'agit', ustensile: 'agit' };

export class Journal {
  readonly manches: MancheNotee[] = [];
  /** Ceux qu'on a vus, même tombés depuis : pour leur nom et leur portrait. */
  readonly gens = new Map<Qui, Combattant>();
  private readonly derniers = new Map<string, Combattant>();
  private readonly sorts = new Map<string, SortDef>();
  /** Change à chaque ligne : le panneau ouvert sait qu'il doit se réécrire. */
  version = 0;
  /** Le tour est fini : ce qui s'éteint tout seul ne vient plus du dernier sort. */
  private clos = false;

  nom(q: Qui): string { return this.gens.get(q)?.nom ?? '…'; }
  camp(q: Qui): Camp | null { return this.gens.get(q)?.camp ?? null; }
  private qui(id: string): Qui { const c = this.derniers.get(id), q = `${id}|${c?.nom ?? ''}`; if (c && !this.gens.has(q)) this.gens.set(q, c); return q; }

  private get manche(): MancheNotee { return this.manches.at(-1) ?? this.nouvelle(1); }
  private nouvelle(n: number): MancheNotee { const m: MancheNotee = { n, tours: [] }; this.manches.push(m); return m; }
  private get tour(): TourNote { const m = this.manche; if (!m.tours.length) m.tours.push({ qui: null, actions: [] }); return m.tours.at(-1)!; }
  private agir(a: Omit<ActionNotee, 'effets'>, id?: string | null): ActionNotee {
    const t = this.tour, qui = id ? this.qui(id) : null, x: ActionNotee = { ...a, ...(qui && qui !== t.qui ? { acteur: qui } : {}), effets: [] };
    t.actions.push(x); this.clos = false; return x;
  }
  /** Un effet va à l'action en cours ; sans action, il a sa propre ligne. */
  private effet(id: string, texte: string, ton: Ton, o: { cause?: { genre: ActionNotee['genre']; texte: string }; cle?: string } = {}): void {
    const { cause, cle } = o, cible = this.qui(id); let a = this.tour.actions.at(-1);
    if (cause ? a?.texte !== cause.texte || a.genre !== cause.genre : !a || a.genre === 'pas' || this.clos) a = this.agir(cause ?? { genre: 'mot', texte: '' });
    const e: EffetNote = { cible, texte, ton, ...(cle ? { cle } : {}) }, k = cle ? a!.effets.findIndex(x => x.cible === cible && x.cle === cle) : -1;
    if (k >= 0) a!.effets[k] = e; else a!.effets.push(e);
  }

  /** `etat` : ce que le joueur voit juste avant cet événement ; `apres` : ce qu'il verra à la fin (pour qui vient d'arriver). */
  noter(e: Evenement, etat: EtatCombat, apres: EtatCombat = etat): void {
    for (const c of etat.combattants) this.derniers.set(c.id, c);
    const nouveau = (id: string) => { const c = apres.combattants.find(x => x.id === id); if (c && !this.derniers.has(id)) this.derniers.set(id, c); };
    const sol = (id: string | undefined) => etat.sol.find(o => o.id === id), dernier = this.manches.at(-1)?.tours.at(-1)?.actions.at(-1);
    this.version++;
    switch (e.type) {
      case 'manche': if (this.manches.at(-1)?.n !== e.n) this.nouvelle(e.n); return;
      case 'tour': nouveau(e.id); if (this.manche.n !== e.manche) this.nouvelle(e.manche); this.manche.tours.push({ qui: this.qui(e.id), actions: [] }); this.clos = false; return;
      case 'fin-tour': { this.clos = true; const t = this.manche.tours.at(-1); if (t?.qui) t.fini = true; return; }
      case 'heure-de-pointe': this.agir({ genre: 'mot', texte: 'Heure de pointe', detail: `tous les coups font ${e.pct} % de plus` }); return;
      case 'deplacement': {
        const n = e.chemin.length - 1; if (n < 1) return;
        if (dernier?.genre === 'pas' && (dernier.acteur ?? this.tour.qui) === this.qui(e.id)) { dernier.pas! += n; dernier.texte = `${dernier.pas} Pas`; } else this.agir({ genre: 'pas', texte: `${n} Pas`, pas: n }, e.id);
        return;
      }
      case 'lancer': {
        const s = this.sorts.get(e.sortId) ?? etat.combattants.find(c => c.id === e.id)?.sorts.find(x => x.id === e.sortId);
        if (s) this.sorts.set(e.sortId, s);
        if (e.cache) this.agir({ genre: 'mot', texte: 'Un geste discret…', detail: 'que prépare-t-il là-dessous ?' }, e.id);
        else this.agir({ genre: 'sort', texte: e.nom, ...(s ? { sort: s } : {}), ...(e.maitre ? { maitre: true } : {}) }, e.id);
        return;
      }
      case 'objet': this.agir({ genre: 'objet', texte: D.existe('objet', e.ref) ? D.objet(e.ref).nom : e.ref, ref: e.ref }, e.id); return;
      case 'declenchement': {
        const o = sol(e.objet), s = o?.sortId ? this.sorts.get(o.sortId) : undefined;
        this.agir({ genre: 'sol', texte: o?.nom || (e.quoi === 'piege' ? 'Un piège' : 'Au sol'), ...(s ? { sort: s } : {}), ...(AU_SOL[e.quoi] ? { detail: AU_SOL[e.quoi]! } : {}) }); return;
      }
      case 'degats': {
        const cause = e.etat ? { genre: 'etat' as const, texte: nomEtat[e.etat] } : e.objet && dernier?.genre !== 'sol' && !(dernier?.genre === 'sort' && dernier.sort?.id === e.sortId) ? { genre: 'sol' as const, texte: sol(e.objet)?.nom || 'Au sol' } : undefined;
        const perdu = e.perdu > 0 ? `−${nombre(e.perdu)}${e.ecrasement ? ' au choc' : ''}${e.absorbe > 0 ? `, bouclier −${nombre(e.absorbe)}` : ''}${e.raison ? ` (${e.raison})` : ''}` : e.absorbe > 0 ? `bouclier −${nombre(e.absorbe)}` : e.raison ?? 'sans effet';
        this.effet(e.cible, perdu, e.perdu > 0 ? 'mal' : e.absorbe > 0 ? 'garde' : 'gris', cause ? { cause } : {}); return;
      }
      case 'soin': if (e.valeur > 0) this.effet(e.cible, `+${nombre(e.valeur)}`, 'bien'); return;
      case 'bouclier': this.effet(e.cible, e.total ? `bouclier +${nombre(e.valeur)}` : 'effacé : bouclier', e.total ? 'garde' : 'etat'); return;
      case 'pousse': if (e.chemin.length) this.effet(e.cible, `recule de ${e.chemin.length}`, 'etat'); return;
      case 'attire': case 'ramene': if (e.chemin.length) this.effet(e.cible, `approche de ${e.chemin.length}`, 'etat'); return;
      case 'echange': this.effet(e.avec, 'change de place', 'etat'); return;
      case 'dans-le-dos': this.effet(e.cible, 'pris à revers', 'etat'); return;
      case 'bond': if (dernier?.genre !== 'sort') this.agir({ genre: 'mot', texte: 'Un bond' }, e.id); return;
      case 'resiste': this.effet(e.cible, `résiste à « ${nomEtat[e.etat]} »`, 'gris'); return;
      case 'etat':
        if (e.action === 'pose') this.effet(e.cible, `${nomEtat[e.etat]}${e.couches > 1 ? ` × ${e.couches}` : ''}${e.tours > 0 ? ` (${tours(e.tours)})` : ''}`, ETATS_BONS.includes(e.etat) ? 'bien' : 'etat', { cle: e.etat });
        else if (e.efface) this.effet(e.cible, `effacé : ${nomEtat[e.etat]}`, ETATS_BONS.includes(e.etat) ? 'etat' : 'bien');
        else if (dernier?.genre === 'sort' && !this.clos) this.effet(e.cible, `fin de « ${nomEtat[e.etat]} »`, 'gris');
        return;
      case 'retrait': this.effet(e.cible, e.n > 0 ? `−${e.n} ${e.quoi === 'cm' ? 'CM' : 'Pas'}` : 'tient bon', e.n > 0 ? 'etat' : 'gris'); return;
      case 'bonus':
        if (e.action === 'pose') this.effet(e.cible, `${texteBonus(e.carac, e.valeur)}${e.tours > 0 ? ` (${tours(e.tours)})` : ''}`, e.valeur >= 0 ? 'bien' : 'etat', dernier?.genre === 'etat' ? { cause: { genre: 'mot', texte: '' } } : {});
        else if (e.efface) this.effet(e.cible, `effacé : ${texteBonus(e.carac, e.valeur)}`, e.valeur >= 0 ? 'etat' : 'bien');
        return;
      case 'gain-cm': this.effet(e.cible, `+${e.n} CM`, 'bien'); return;
      case 'renforce': this.effet(e.id, 'sort renforcé', 'bien'); return;
      case 'rideau': if (e.cmPerdus || e.pasPerdus) this.effet(e.id, `Rideau ${[e.cmPerdus && `−${e.cmPerdus} CM`, e.pasPerdus && `−${e.pasPerdus} Pas`].filter(Boolean).join(', ')}`, 'etat', { cause: { genre: 'mot', texte: 'Quitte le contact' } }); return;
      case 'bute': this.effet(e.id, 'ne passe pas', 'gris'); return;
      case 'invoque': nouveau(e.id); this.effet(e.id, 'arrive', 'bien'); return;
      case 'apparition': nouveau(e.id); this.effet(e.id, 'apparaît', 'gris'); return;
      case 'revele': this.effet(e.id, 'se montre', 'gris'); return;
      case 'tombe': this.effet(e.id, e.genre === 'ustensile' ? 'en miettes' : 'au tapis', 'mal'); return;
      case 'quitte': if (e.abandon) this.agir({ genre: 'mot', texte: 'Rend son tablier' }, e.id); else this.effet(e.id, 's’en va', 'gris'); return;
      case 'absent': this.agir({ genre: 'mot', texte: 'Pas de réponse' }, e.id); return;
      case 'commande': if (e.respectee === false) this.agir({ genre: 'mot', texte: 'Commande ratée', ...(e.raison ? { detail: e.raison } : {}) }, e.par ?? null); return;
      case 'boss-phase': this.agir({ genre: 'boss', texte: e.nom || `Phase ${e.phase}`, ...(e.annonce ? { detail: e.annonce } : {}) }, etat.boss?.boss ?? null); return;
      case 'boss-annonce': if (e.annonce.texte) this.agir({ genre: 'boss', texte: 'Attention', detail: e.annonce.texte }, etat.boss?.boss ?? null); this.clos = true; return;
      // La même parole plusieurs fois de suite (un mouton, puis l'autre) : une seule ligne, tous ses effets.
      case 'boss-effet': if (e.texte && !(dernier?.genre === 'boss' && dernier.texte === e.texte && !this.clos)) this.agir({ genre: 'boss', texte: e.texte }, etat.boss?.boss ?? null); return;
      default: this.version--; return;
    }
  }
}

/** Le journal du combat en cours, ou du dernier : l'addition le laisse encore ouvrir. */
let courant = new Journal();
export const journal = (): Journal => courant;
export const nouveauJournal = (): void => { courant = new Journal(); };

/** Les effets d'une action, rangés par personne, dans l'ordre où elles ont été touchées. */
export function parCible(effets: readonly EffetNote[]): { cible: Qui; l: EffetNote[] }[] {
  const m = new Map<Qui, EffetNote[]>();
  for (const e of effets) (m.get(e.cible) ?? m.set(e.cible, []).get(e.cible)!).push(e);
  return [...m].map(([cible, l]) => ({ cible, l }));
}
