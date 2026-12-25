// La chasse aux Tresses d'or : l'indice du moment, la malle au bout, ou une piste à prendre.
import '../styles/chasse.css';
import { systeme } from '../../systeme';
import { son } from '../../audio';
import { D } from '../../donnees';
import { monde } from '../../monde';
import { jeu } from '../../noyau/jeu';
import { coordonnees, dansLaPhrase, somme } from '../../noyau/textes';
import { iconeDecor, iconeObjet, iconeUi } from '../../rendu/icones';
import { CHASSE } from '../../systeme/constantes';
import type { Bord } from '../../types/commun';
import type { EtatChasse } from '../../types/etat';
import { bouton, ligne, titreSection, vide } from '../composants';
import { h, type Enfant } from '../dom';
import { definirPanneau, type Contexte } from '../panneaux';
import { bourse } from './artisan/pieces';
import { fr, nomCarte, nomZone, portrait, reussi, zoneDeCarte } from './monde/commun';

type C = Contexte<{ trouve?: boolean }>;
/** Le sens où l'on marche à l'écran : le nord est en haut à droite. */
const FLECHE: Record<Bord, number> = { N: -27, E: 27, S: 153, O: 207 };
const tresse = (taille: number): HTMLCanvasElement => iconeObjet(D.objet(CHASSE.monnaie), taille);
const majuscule = (t: string): string => t[0]!.toUpperCase() + t.slice(1);
/** « Place du Petit-Feu [0, 3], Faubourguignons » */
function adresse(carte: string): string { const z = zoneDeCarte(carte), xy = monde.coordonnees(carte); return `${nomCarte(carte)}${xy ? ` ${coordonnees(xy)}` : ''}${z ? `, ${nomZone(z)}` : ''}`; }

definirPanneau<{ trouve?: boolean }>({
  nom: 'chasse', titre: 'Chasse aux Tresses d’or', icone: 'menu-oeil', forme: 'feuille',
  rendre(c) {
    if (!jeu.charge || !jeu.compte.artisans.length) { c.corps.append(vide('Il faut d’abord un artisan.', 'menu-artisan')); return; }
    const e = systeme.chasse(jeu.compte);
    c.bande.append(h('div.piste__bourse', null, h('span', null, 'Tes Tresses d’or'), bourse(systeme.compter(jeu.artisan, CHASSE.monnaie), 'Tes Tresses d’or', D.objet(CHASSE.monnaie))));
    if (c.props.trouve && e) c.titre('Un indice !');
    if (e) enChasse(c, e); else aPrendre(c);
  }
});

/** Une piste est ouverte : ce qu'on cherche, et par où. */
function enChasse(c: C, e: EtatChasse): void {
  const i = systeme.indice(jeu.compte), total = systeme.indicesEnTout(e), ici = jeu.artisan.position.carte;
  c.corps.append(
    h('ol.piste__pas', { 'aria-label': `${e.trouves} indices trouvés sur ${total}` }, Array.from({ length: total }, (_, k) => h('li', { class: k < e.trouves ? 'fait' : k === e.trouves ? 'ici' : '' }, k < e.trouves ? iconeUi('menu-valider', 18) : String(k + 1))), h('li.piste__bout', { class: e.malle ? 'ici' : '' }, tresse(24))),
    i ? carton(iconeDecor(i.decor, 132), [
      h('p.piste__vers', null, h('span.piste__fleche', { 'aria-hidden': 'true', style: { '--sens': `${FLECHE[i.bord]}deg` } }), fr(majuscule(`vers ${i.vers}`))),
      h('p.piste__quoi', null, 'jusqu’à voir', h('strong', null, fr(i.nom)))
    ]) : carton(portrait(CHASSE.malle, 132), [h('p.piste__vers', null, 'Au bout de la piste'), h('p.piste__quoi', null, 'cherche', h('strong', null, D.monstre(CHASSE.malle).nom))]),
    h('p.piste__ou', null, fr(e.malle ? e.malle.carte === ici ? 'Elle est juste là. Touche-la, elle déteste ça.' : `Elle t’attend ici : ${adresse(e.malle.carte)}.` : e.indice!.manque ? `Trop loin ! C’était ici : ${adresse(e.indice!.carte)}.` : systeme.decorCherche(jeu.compte, ici) ? 'Marche tout droit. Touche le décor pour fouiller.' : `Pars d’ici : ${adresse(i!.depuis)}. Puis marche tout droit, et touche le décor pour fouiller.`)));
  if (c.etat.laisser) {
    c.corps.append(h('div.piste__laisser', { role: 'alert' }, h('p', null, fr(e.trouves ? `Laisser cette piste ? ${e.trouves > 1 ? 'Les indices trouvés seront perdus' : 'L’indice trouvé sera perdu'}.` : 'Laisser cette piste ?')), h('div.piste__boutons', null,
      bouton('Je continue', { genre: 'cuivre', petit: true, cle: 'garder', clic: () => { c.etat.laisser = false; c.rafraichir(); } }),
      bouton('La laisser', { genre: 'danger', petit: true, cle: 'oui-laisser', clic: () => { c.etat.laisser = false; reussi(systeme.abandonnerChasse(jeu.compte)); c.rafraichir(); } }))));
    return;
  }
  c.corps.append(h('div.piste__boutons', null,
    bouton(e.suivie ? 'En route !' : 'Suivre la piste', { genre: 'principal', icone: 'ui-pas', cle: 'suivre-piste', clic: () => { reussi(systeme.suivreChasse(jeu.compte, true)); c.fermer(); } }),
    e.suivie && jeu.artisan.queteSuivie ? bouton('Suivre ma quête', { petit: true, icone: 'menu-quetes', cle: 'suivre-quete', clic: () => { reussi(systeme.suivreChasse(jeu.compte, false)); c.fermer(); } }) : null,
    bouton('Laisser la piste', { genre: 'discret', petit: true, cle: 'laisser-piste', clic: () => { c.etat.laisser = true; c.rafraichir(); } })));
}
const carton = (image: HTMLElement, mots: Enfant): HTMLElement => h('div.piste__carton', null, h('span.piste__image', null, image), h('div', null, mots));

/** Aucune piste : la règle du jeu, et deux longueurs au choix. */
function aPrendre(c: C): void {
  const prendre = (longue: boolean) => { const r = systeme.commencerChasse(jeu.compte, longue); reussi(r); if (r.ok) son.jouer('page'); c.rafraichir(); c.corps.scrollTop = 0; };
  c.corps.append(
    h('ol.piste__regle', null, ([['ui-pas', 'Un indice donne une direction et un décor. Marche tout droit.'], ['menu-oeil', 'Tu vois le décor ? Touche-le : on fouille, et l’indice suivant sort.'], ['menu-coffre', 'Au bout, une malle bien gardée. Elle rend ses Tresses d’or après un combat.']] as const).map(([i, t]) => h('li', null, iconeUi(i, 34), h('span', null, fr(t))))),
    h('section', null, titreSection('Prendre une piste'), [false, true].map(longue => ligne({
      icone: h(`span.piste__lot${longue ? '.piste__lot--grand' : ''}`, null, Array.from({ length: longue ? 3 : 1 }, () => tresse(longue ? 30 : 42))), titre: longue ? 'Une grande chasse' : 'Une petite chasse',
      detail: `${systeme.indicesEnTout({ longue })} indices, puis ${somme(CHASSE.tresses[longue ? 1 : 0], D.objet(CHASSE.monnaie).nom)}`, droite: iconeUi('menu-valider', 26), cle: longue ? 'grande-chasse' : 'petite-chasse', clic: () => prendre(longue)
    }))),
    h('p.piste__note', null, fr(`Les Tresses d’or s’échangent chez ${dansLaPhrase('Ella Trouvé')}, à la Bonne Descente, à Grand-Étal. En brigade, chacun reçoit les siennes.`)));
}
