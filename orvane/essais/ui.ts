// Page d'essai de l'interface (développement seulement) : les pièces communes et les icônes.
import { definirPanneau, installerPanneaux, ouvrirPanneau } from '../src/ui/panneaux';
import { h } from '../src/ui/dom';
import * as C from '../src/ui/composants';
import { iconeObjet, iconeSort, nomsIcones } from '../src/rendu/icones';
import objets from '../donnees/communs/objets.json';
import type { ObjetDef, SortDef } from '../src/types/contenu';

const O = objets as unknown as ObjetDef[];
const TEINTES = [['#D9A24A', '#8C4A1E'], ['#F2E3C2', '#C9803A'], ['#6E8B3D', '#C94F3D'], ['#3F5F7F', '#E8D9B8'], ['#8E3B2F', '#E3B04B'], ['#EDE6DA', '#6FA0BF'], ['#5B3A22', '#D9C08A'], ['#9C4F8B', '#F0D9A6']];
definirPanneau({
  nom: 'essai', titre: 'Le sac de l’essai', icone: 'menu-sac',
  rendre(c) {
    const o = (c.etat.onglet as string) ?? 'pieces';
    c.bande.append(C.onglets([{ id: 'pieces', texte: 'Pièces', icone: 'menu-artisan' }, { id: 'objets', texte: 'Objets', icone: 'menu-sac', badge: 3 }, { id: 'sorts', texte: 'Sorts', icone: 'menu-sorts' }], o as 'pieces', x => { c.etat.onglet = x; c.rafraichir(); }));
    if (o === 'pieces') {
      c.corps.append(C.titreSection('Victuailles et expérience', 'niv. 42'), C.jauge(320, 480, { genre: 'vie', bouclier: 90 }), C.jauge(1250, 4000), C.jauge(30, 100, { genre: 'metier' }),
        C.titreSection('Le matériel'), h('div.grille-objets', null, O.slice(0, 14).map((d, i) => C.caseObjet(d, { n: i * 7 + 1, choisi: i === 2, nouveau: i === 4 })), C.caseObjet(null, { vide: 'Toque' })),
        C.titreSection('Des lignes'), C.ligne({ icone: iconeObjet(O[3]!, 40), titre: O[3]!.nom, detail: O[3]!.texte, droite: C.prix(1240), clic() {} }), C.ligne({ icone: iconeObjet(O[8]!, 40), titre: O[8]!.nom, detail: 'Ressource, niveau 12', droite: C.ecart(12), clic() {}, choisi: true }),
        C.interrupteur('Minuteur', true, () => {}, 'Un tour dure 45 secondes'), C.interrupteur('Animations réduites', false, () => {}),
        C.titreSection('L’ardoise'), C.ardoise(h('strong', null, 'Croissant de lune'), h('p', null, 'Inflige de 24 à 31 dégâts de Flambée. ', C.element('F'), C.element('E'), C.element('T'), C.element('S'), C.element('C'), C.element('N'))),
        h('p', { style: 'margin:12px 0;display:flex;gap:6px;flex-wrap:wrap' }, C.pastille('Prête', 'ok'), C.pastille('Il manque 3 œufs', 'non'), C.pastille('Rare', 'or'), C.pastille('Niveau 12', 'nuit'), C.pastille('Brigade')),
        C.quantite(4, 20, () => {}), C.recherche('', () => {}), h('p', { style: 'display:flex;gap:8px;flex-wrap:wrap;margin-top:12px' }, C.bouton('Annuler', { genre: 'discret' }), C.bouton('Petit', { petit: true }), C.bouton('Jeter', { genre: 'danger' }), C.bouton('Grisé', { desactive: true }), C.bouton('Ardoise', { genre: 'ardoise' })));
      c.pied.append(C.bouton('Fermer', { genre: 'discret', clic: c.fermer }), C.bouton('Équiper', { genre: 'principal', icone: 'menu-valider' }));
    } else if (o === 'objets') {
      c.corps.append(h('div.grille-objets', null, nomsIcones('i:').map((f, i) => h('span', { title: f }, iconeObjet({ icone: { forme: f, couleurs: TEINTES[i % TEINTES.length]! } }, 54)))));
    } else c.corps.append(h('div.grille-objets', null, nomsIcones('s:').map(n => { const m = /^(\w+)-(\d+)$/.exec(n); return iconeSort((m ? { id: n, nom: n, classe: m[1], emplacement: +m[2]!, effets: [], rayon: { max: 1 } } : { id: n, nom: n, effets: [], icone: n, rayon: { max: 1 } }) as unknown as SortDef, 54); })), h('div.grille-objets', { style: 'margin-top:16px' }, nomsIcones('u:').map(n => C.boutonRond(n, n, () => {}))));
  }
});
(window as unknown as { pret: boolean }).pret = true;
installerPanneaux(document.getElementById('interface')!);
void ouvrirPanneau('essai');
if (location.search.includes('onglet=')) setTimeout(() => (document.querySelector(`[data-cle="onglet-${new URLSearchParams(location.search).get('onglet')}"]`) as HTMLElement)?.click(), 50);
