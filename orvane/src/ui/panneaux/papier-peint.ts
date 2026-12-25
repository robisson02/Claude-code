// Repeindre l'Arrière-boutique : un échantillon par pays, papier peint et lambris. Un pays donne le sien quand on l'a libéré.
import '../styles/papier-peint.css';
import { D } from '../../donnees';
import { jeu } from '../../noyau/jeu';
import { echantillon } from '../../rendu/mur';
import { systeme } from '../../systeme';
import { message } from '../../noyau/bus';
import { fr, vide } from '../composants';
import { h } from '../dom';
import { definirPanneau } from '../panneaux';
import { demander } from './monde/commun';

definirPanneau({
  nom: 'papier-peint', titre: 'Au rouleau', icone: 'menu-artisan', forme: 'feuille',
  rendre(c) {
    const l = systeme.chezSoi(jeu.compte)?.dedans ? systeme.decorsDeChezSoi(jeu.compte) : [];
    if (!l.length) { c.corps.append(vide('Les pots de peinture sont restés dans l’Arrière-boutique.', 'menu-artisan')); return; }
    const manque = l.filter(d => !d.ouvert).length;
    c.corps.append(
      h('p.papiers__mot', null, fr(manque ? 'Quelles couleurs, chez toi ? Chaque pays que tu libères t’offre son papier peint.' : 'Quelles couleurs, chez toi ? Tu as tous les papiers peints d’Orvane.')),
      // Ceux que l'on a d'abord, dans l'ordre de l'histoire
      h('div.papiers', null, [...l].sort((a, b) => Number(b.ouvert) - Number(a.ouvert)).map(d => {
        const zone = D.zone(d.zone), carre = h('canvas.papier__carre', { width: 156, height: 112, 'aria-hidden': 'true' }) as HTMLCanvasElement;
        if (d.ouvert) void echantillon(d.zone, zone.biome.palette, carre);
        return h('button.papier', {
          type: 'button', 'aria-pressed': String(d.choisi), data: { cle: `papier-${d.zone}`, ...(d.ouvert ? {} : { ferme: 'oui' }) }, 'aria-label': `${zone.nom}${d.choisi ? ', au mur' : d.ouvert ? '' : ', pas encore'}`,
          onclick: () => {
            if (!d.ouvert) { message('Libère d’abord ce pays : on t’y offrira le papier peint.', 'refus'); return; }
            c.fermer(); if (!d.choisi) demander({ quoi: 'chez-soi', pays: d.zone });
          }
        }, carre, h('span', null, d.ouvert ? zone.nom : 'Pas encore'));
      })));
  }
});
