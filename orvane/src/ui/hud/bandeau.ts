// Sous la frise : la Commande en cours, et pour un boss son nom, ses Victuailles, ses jauges et la consigne.
import type { EtatCombat } from '../../combat/types';
import { COMMANDES } from '../../combat';
import { iconeUi } from '../../rendu/icones';
import { nombre } from '../../noyau/textes';
import { h } from '../dom';
import { fr, jauge } from '../composants';
import { montrerBulle } from '../base/bulles';
import { bouclierDe, maxUtile } from './frise';
import { partie, poserAttribut } from './outils';

/** La consigne se lit, puis se replie pour rendre le terrain. Toucher la plaque la montre de nouveau, un danger la rouvre. */
const LECTURE_MS = 9000;

export function creerBandeau(): { racine: HTMLElement; maj(etat: EtatCombat): void } {
  const racine = h('div.bandeau'), commande = h('div.bandeau__commande'), boss = h('div.bandeau__boss', { data: { occupe: 'oui' } });
  const dessinerCommande = partie(commande), dessinerBoss = partie(boss);
  racine.append(boss, commande);
  let lue = '', montree = '', minuterie = 0;
  const replier = () => { lue = montree; const p = boss.querySelector<HTMLElement>('.boss'); if (p) p.dataset.replie = 'oui'; };

  function majCommande(etat: EtatCombat): void {
    const k = etat.commande, def = k?.choisie ? COMMANDES[k.choisie] : undefined;
    commande.hidden = etat.phase === 'miseEnPlace' || !def;
    if (!k || !def) return;
    const ratee = k.respectee === false, bonus = k.bonus[k.choisie!] ?? def.difficulte;
    poserAttribut(commande, 'data-etat', ratee ? 'ratee' : 'cours');
    dessinerCommande(`${k.choisie}/${ratee}`, () => {
      const b = h('button.puce', { type: 'button', 'aria-label': `Commande ${ratee ? 'ratée' : 'en cours'} : ${def.nom}. ${def.regle}`, onclick: () => montrerBulle(b, [
        h('strong', null, `Commande : ${def.nom}`), h('p', null, fr(def.regle)), h('p', null, fr(ratee ? `Ratée. ${k.raison ?? ''}` : `Bonus : + ${bonus} %`))
      ]) }, iconeUi(ratee ? 'menu-fermer' : 'menu-calendrier', 24), h('span', null, def.nom));
      return b;
    });
  }

  function majBoss(etat: EtatCombat): void {
    const b = etat.boss, c = b?.boss ? etat.combattants.find(x => x.id === b.boss) : undefined;
    boss.hidden = !b || etat.phase === 'miseEnPlace';
    if (!b || boss.hidden) return;
    // L'annonce d'un danger compte plus que la consigne de tous les jours. Un boss déguisé (`c` absent) garde sa consigne.
    const danger = b.annonces.filter(a => a.type !== 'info').map(a => a.texte), consigne = danger.length ? danger.join(' ') : b.consigne, nom = c?.nom ?? 'Un boss se cache ici';
    const vie = Math.max(0, c?.victuailles ?? 0), max = c ? maxUtile(c) : 0, garde = c ? bouclierDe(c) : 0;
    poserAttribut(boss, 'data-danger', danger.length ? 'oui' : null);
    dessinerBoss(JSON.stringify([nom, b.phase, vie, max, garde, b.jauges, consigne]), () => {
      // Toute la plaque se touche : elle explique la consigne et chaque jauge.
      const plaque = h('button.boss', { type: 'button', 'aria-label': `${nom}, phase ${b.phase}. ${consigne}`, onclick: () => montrerBulle(plaque, [
        consigne ? h('p', null, fr(consigne)) : null, b.jauges.map(j => h('p', null, h('strong', null, `${j.nom} ${nombre(j.valeur)}/${nombre(j.max)}`), j.texte ? fr(` : ${j.texte}`) : ''))
      ]) },
      h('span.boss__tete', null, h('strong', null, nom), h('small', null, `Phase ${b.phase}`)),
      c ? jauge(vie, max, { genre: 'vie', bouclier: garde, texte: `${nombre(vie)} / ${nombre(max)}${garde ? ` + ${nombre(garde)}` : ''}` }) : null,
      b.jauges.length ? h('span.boss__jauges', null, b.jauges.map(j => h('span.boss__jauge', { style: { '--teinte': j.couleur, '--part': Math.min(1, Math.max(0, j.valeur / Math.max(1, j.max))) } }, h('span', null, j.nom), h('b', null, `${nombre(j.valeur)}/${nombre(j.max)}`)))) : null,
      consigne ? h('span.boss__consigne', null, fr(consigne)) : null);
      if (consigne === lue && !danger.length) plaque.dataset.replie = 'oui';
      return plaque;
    });
    if (consigne === montree) return;
    montree = consigne;
    clearTimeout(minuterie);
    if (consigne && consigne !== lue && !danger.length) minuterie = window.setTimeout(replier, LECTURE_MS);
  }
  return { racine, maj(etat) { majCommande(etat); majBoss(etat); } };
}
