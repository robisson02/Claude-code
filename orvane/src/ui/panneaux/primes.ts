// Les Mises à prix : les trois affiches du jour, clouées au mur du Brigadier-Chef.
import '../styles/primes.css';
import { systeme } from '../../systeme';
import { son } from '../../audio';
import { D } from '../../donnees';
import { monde } from '../../monde';
import { jeu } from '../../noyau/jeu';
import { coordonnees, nombre } from '../../noyau/textes';
import { iconeObjet, iconeUi } from '../../rendu/icones';
import { CHASSE, PRIME } from '../../systeme/constantes';
import { bleRecu } from '../../systeme/niveaux';
import type { Avis } from '../../types/etat';
import { bouton, vide } from '../composants';
import { ajouter, h } from '../dom';
import { definirPanneau, type Contexte } from '../panneaux';
import { fr, nomCarte, nomZone, portrait, reussi, voirMonstre, zoneDeCarte } from './monde/commun';

type C = Contexte<Record<string, never>>;

definirPanneau({
  nom: 'primes', titre: 'Mises à prix', icone: 'ui-epee', forme: 'feuille',
  rendre(c: C) {
    if (!jeu.charge || !jeu.compte.artisans.length) { c.corps.append(vide('Il faut d’abord un artisan.', 'menu-artisan')); return; }
    const p = systeme.collerAffiches(jeu.compte), l = p?.avis ?? [];
    if (!l.length) { c.corps.append(vide('Aucune affiche au mur. Visite un pays où vivent des monstres rares, et reviens.', 'menu-oeil')); return; }
    const faites = l.filter(a => a.fait).length;
    ajouter(c.corps, [
      h('p.avis__regle', null, fr('Va là où on l’a vu, trouve-le, bats-le : la prime est à toi. Trois nouvelles affiches chaque jour.')),
      h('div.avis__mur', null, l.map((a, k) => affiche(c, a, k))),
      l.length >= PRIME.affiches ? h('p.avis__tresse', null, iconeObjet(D.objet(CHASSE.monnaie), 34), h('span', null, h('strong', null, `${faites} sur ${l.length}`), fr(faites === l.length ? ' : la Tresse d’or est pour toi.' : ' : règle les trois, et gagne une Tresse d’or.')))
        : h('p.avis__tresse', null, iconeUi('menu-oeil', 30), h('span', null, fr('Le mur a encore de la place : va voir d’autres pays, et reviens.')))]);
  }
});

function affiche(c: C, a: Avis, k: number): HTMLElement {
  const { compte, artisan } = jeu, m = D.monstre(a.monstre), z = zoneDeCarte(a.carte), xy = monde.coordonnees(a.carte), suivie = !a.fait && systeme.primeSuivie(compte)?.monstre === a.monstre, ici = artisan.position.carte === a.carte, niveau = systeme.niveauDePrime(compte, a);
  return h('article.avis', { data: { fait: a.fait ? 'oui' : null, suivie: suivie ? 'oui' : null, rang: String(k) } },
    h('p.avis__tete', null, 'Mise à prix'),
    h('button.avis__portrait', { type: 'button', 'aria-label': `${m.nom} : voir sa fiche`, data: { cle: `portrait-${a.monstre}` }, onclick: () => voirMonstre(a.monstre, { niveau }) }, portrait(a.monstre, 104)),
    h('div.avis__texte', null,
      h('h3', null, fr(m.nom)),
      m.recherche ? h('p.avis__motif', null, fr(m.recherche)) : null,
      h('p.avis__ou', null, iconeUi('menu-carte', 20), h('span', null, ici && !a.fait ? 'Ici même. Cherche bien !' : fr(`${nomCarte(a.carte)}${xy ? ` ${coordonnees(xy)}` : ''}${z ? `, ${nomZone(z)}` : ''}`)))),
    h('p.avis__prime', null, h('small', null, `Niveau ${niveau}`), h('strong', null, nombre(bleRecu(compte, systeme.primeDe(compte, a))), iconeUi('ui-ble', 24))),
    a.fait ? h('span.avis__tampon', null, 'Affaire réglée')
      : h('div.avis__bouton', null, suivie
        ? bouton('La boussole y mène', { petit: true, icone: 'menu-valider', cle: `suivre-${a.monstre}`, clic: () => { reussi(systeme.suivrePrime(compte, null)); c.rafraichir(); } })
        : bouton('Y aller', { petit: true, genre: 'principal', icone: 'ui-pas', cle: `suivre-${a.monstre}`, clic: () => { const r = systeme.suivrePrime(compte, a.monstre); reussi(r); if (r.ok) { son.jouer('page'); c.fermer(); } } })));
}
