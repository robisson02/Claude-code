// Le nid du Moineau-Prix : où il en est, et ce qui en retire des brindilles.
import { D } from '../../donnees';
import { monde } from '../../monde';
import { jeu } from '../../noyau/jeu';
import { pluriel } from '../../noyau/textes';
import { iconeUi } from '../../rendu/icones';
import { systeme } from '../../systeme';
import { jauge, ligne, titreSection, vide } from '../composants';
import { h } from '../dom';
import { definirPanneau } from '../panneaux';
import { fr, portrait } from './monde/commun';

const DESSINS = { fabriquer: 'menu-metiers', vendre: 'menu-comptoir', acheter: 'menu-boutique', livrer: 'menu-calendrier' } as const;

definirPanneau({
  nom: 'nid', titre: 'Le nid du Moineau-Prix', icone: 'menu-monde', forme: 'feuille',
  rendre(c) {
    const v = jeu.charge && jeu.compte.artisans.length ? systeme.implantation(jeu.compte) : null;
    if (!v) { c.corps.append(vide('En haut du beffroi de Grand-Étal, tout est calme. Pour l’instant.', 'menu-monde')); return; }
    const marchand = v.ferme && D.pnj(v.ferme.pnj);
    c.corps.append(
      h('div.nid', null, h('span.nid__oiseau', null, portrait('moineau-prix', 92)), h('div', null, jauge(v.nid, v.plein, { genre: v.fini ? 'vie' : 'quete', texte: null }), h('p', null, fr(v.texte)))),
      marchand ? h('section', null, titreSection('On t’attend'), ligne({ icone: iconeUi('menu-boutique', 40), titre: marchand.nom, detail: fr(`${monde.carte(marchand.carte).nom}, à Grand-Étal`) })) : h('span', { hidden: true }),
      ...(v.fini ? [] : [h('section', null, titreSection('Ce qui fait vivre le marché'), v.gestes.map(g => ligne({
        icone: iconeUi(DESSINS[g.id], 40), titre: g.nom, detail: g.fait ? 'C’est fait pour aujourd’hui' : `${pluriel(g.brindilles, 'brindille')} de moins`, droite: g.fait ? iconeUi('menu-valider', 26) : null, grise: g.fait
      })), h('p.note', null, 'Une fois par jour de jeu chacun. Le temps n’avance que quand tu joues : une longue absence ne lui fait rien gagner.'))]));
  }
});
