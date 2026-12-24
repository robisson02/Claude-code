// Avant le combat : choisir sa case, une Commande (le défi du jour) et son bonus, puis « Envoyez ! ».
import type { ActionsHudCombat, InfosCombat } from '../../types/api';
import type { EtatCombat } from '../../combat/types';
import { COMMANDES } from '../../combat';
import { h } from '../dom';
import { bouton, fr } from '../composants';
import { aide } from '../base/bulles';
import { commandePrise } from './commande';
import { partie } from './outils';

const BONUS = [['savoirFaire', 'Savoir-faire', 'plus d’XP'], ['ristourne', 'Ristourne', 'plus d’objets']] as const;

export function creerMiseEnPlace(a: ActionsHudCombat): { racine: HTMLElement; maj(etat: EtatCombat, infos: InfosCombat): void } {
  const racine = h('section.mise', { 'aria-label': 'Mise en place', data: { occupe: 'oui' } }), redessiner = partie(racine);

  const dessiner = (etat: EtatCombat, infos: InfosCombat) => {
    const k = etat.commande, prise = commandePrise(k), miens = etat.combattants.filter(c => c.genre === 'artisan' && c.vivant), choix = k?.choix[infos.moi ?? miens[0]?.id ?? ''] ?? 'savoirFaire';
    const carte = (id: string | null, nom: string, regle: string, bonus: number | null) => h('button.defi', {
      type: 'button', role: 'radio', 'aria-checked': String(prise === id), data: { cle: `defi-${id ?? 'aucune'}` }, onclick: () => a.choisirCommande(id)
    }, h('span.defi__tete', null, h('strong', null, nom), bonus === null ? null : h('span.defi__bonus', null, fr(`+${bonus} %`))), h('span.defi__regle', null, fr(regle)));
    return [
      h('header.mise__tete', null, h('h2', null, 'Mise en place'), k?.proposees.length ? aide([h('strong', null, 'La Commande'), h('p', null, 'Un défi à tenir jusqu’au bout du combat, pour un bonus. Ratée, tu ne perds rien.')], 'À quoi sert une Commande ?') : null),
      h('p.mise__aide', null, fr(infos.message || `Touche une case bleue pour changer de place${k?.proposees.length ? ', et choisis ta Commande' : ''}.`)),
      k?.proposees.length ? h('div.defis', { role: 'radiogroup', 'aria-label': 'Commande du combat' }, k.proposees.map(id => { const d = COMMANDES[id]!; return carte(id, d.nom, d.regle, k.bonus[id] ?? d.difficulte); }), carte(null, 'Aucune', 'Pas de défi, pas de bonus.', null)) : null,
      h('div.mise__pied', null,
        prise ? h('div.bascule', { role: 'radiogroup', 'aria-label': 'Bonus de la Commande' }, BONUS.map(([id, nom, quoi]) => h('button.bascule__choix', {
          type: 'button', role: 'radio', 'aria-checked': String(choix === id), data: { cle: `bonus-${id}` }, onclick: () => { for (const c of miens) a.bonusCommande(c.id, id); }
        }, h('strong', null, nom), h('small', null, quoi)))) : null,
        bouton(fr('Envoyez !'), { genre: 'principal', icone: 'ui-epee', cle: 'envoyer', desactive: infos.occupe, clic: () => a.envoyer() }))
    ];
  };
  return {
    racine,
    maj(etat, infos) {
      const defis = racine.querySelector('.defis'), x = defis?.scrollLeft ?? 0, cle = (document.activeElement as HTMLElement | null)?.closest<HTMLElement>('.mise [data-cle]')?.dataset.cle;
      if (!redessiner(JSON.stringify([etat.commande?.proposees, etat.commande?.bonus, commandePrise(etat.commande), etat.commande?.choix, infos.moi, infos.message, infos.occupe]), () => dessiner(etat, infos))) return;
      // On garde le défilement et le clavier là où ils étaient.
      const neufs = racine.querySelector('.defis');
      if (neufs) { neufs.scrollLeft = x; if (!defis) neufs.querySelector('[aria-checked="true"]')?.scrollIntoView({ inline: 'nearest', block: 'nearest' }); }
      if (cle) racine.querySelector<HTMLElement>(`[data-cle="${CSS.escape(cle)}"]`)?.focus({ preventScroll: true });
    }
  };
}
