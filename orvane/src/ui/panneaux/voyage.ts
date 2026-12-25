// Voyager d'un Four banal à l'autre : on choisit où sortir, on paie un peu de Blé, et la brigade arrive toute chaude.
import { systeme } from '../../systeme';
import { D } from '../../donnees';
import { monde } from '../../monde';
import { jeu } from '../../noyau/jeu';
import { nombre, pluriel } from '../../noyau/textes';
import { iconeObjet, iconeUi, portraitArtisan } from '../../rendu/icones';
import { bouton, ligne, pastille, prix, titreSection, vide } from '../composants';
import { h } from '../dom';
import { definirPanneau, ouvrirPanneau } from '../panneaux';
import { decor, demander, imageSol, meneur, niveauxDe, nomCarte, nomZone, paletteDe, reussi, ruban, scene, zoneDeCarte } from './monde/commun';
import { solDe } from './monde/peinture';

interface Four { carte: string; zone: string; nom: string; niveaux: string; pas: number | null; prix: number }

/** Les fours où l'on peut sortir, du plus proche au plus lointain. Celui de l'Arrière-boutique mène aussi à celui du village où l'on a laissé sa porte. */
function fours(de: string, chezSoi: boolean): Four[] {
  const a = monde.coordonnees(de);
  return jeu.compte.monde.fours.filter(k => (chezSoi || k !== de) && D.existe('carte', k)).map(k => {
    const zone = zoneDeCarte(k)!, b = monde.coordonnees(k);
    return { carte: k, zone, nom: nomZone(zone), niveaux: niveauxDe(D.zone(zone).niveaux), pas: a && b ? Math.abs(a[0] - b[0]) + Math.abs(a[1] - b[1]) : null, prix: monde.prixVoyage(de, k) };
  }).sort((x, y) => x.prix - y.prix || x.nom.localeCompare(y.nom, 'fr'));
}

/** `quete` : le four où sortir pour la quête suivie. */
definirPanneau<{ vers?: string; quete?: string }>({
  nom: 'voyage', titre: 'Le Four banal', icone: 'el-feu', forme: 'feuille',
  rendre(c) {
    if (!meneur()) { c.corps.append(vide('Le four est chaud, mais il n’y a encore personne pour y passer.', 'el-feu')); c.pied.append(bouton('Fermer', { genre: 'discret', clic: c.fermer })); return; }
    const compte = jeu.compte, moi = jeu.artisan, de = systeme.carteDehors(moi), chezSoi = de !== moi.position.carte, pret = chezSoi || compte.monde.fours.includes(de), liste = fours(de, chezSoi);
    const choisi = liste.find(f => f.carte === ((c.etat.vers as string | undefined) ?? c.props.vers)) ?? (pret ? liste[0] : undefined), trop = !!choisi && choisi.prix > moi.ble;
    const retour = moi.sac.find(x => x.ref === 'retour-au-four');

    const decorum = !pret ? h('div.voyage__loin', null, decor('four-pain', 74), h('p', null, h('strong', null, 'Tu es trop loin d’un four.'), 'Va toucher un Four banal pour passer par les autres. Il y en a un dans chaque village.'))
      : choisi ? scene(choisi.zone,
        h('div.voyage__scene', null, h('span.voyage__qui', null, h('span.figure__ombre'), portraitArtisan(moi, 112, { cadrage: 'entier' })), h('span.voyage__four', null, h('span.figure__ombre'), decor('four-pain', 128), h('span.voyage__lueur'))),
        ruban(choisi.nom)) : null;
    if (!liste.length) { c.corps.append(...(decorum ? [decorum] : []), vide('Ce four est encore tout seul. Allume celui d’un autre village, et le pain circulera entre les deux.', 'el-feu')); c.pied.append(bouton('Fermer', { genre: 'discret', clic: c.fermer })); return; }

    c.corps.append(h('div.deux', null, h('div', null, decorum), h('div', null,
      titreSection('Où veux-tu sortir ?', h('span.voyage__bourse', null, prix(moi.ble))),
      trop ? h('p.note.voyage__manque', null, `Il te manque ${nombre(choisi.prix - moi.ble)} Blé pour ${choisi.nom}.`) : null,
      h('div.voyage__liste', null, liste.map(f => ligne({
        icone: h('span.voyage__sol', { style: { 'background-image': imageSol(solDe(f.zone)), '--dominante': paletteDe(f.zone).dominante } }, iconeUi('el-feu', 28)),
        titre: f.carte === c.props.quete ? h('span.voyage__quete', null, f.nom, pastille('Ta quête', 'quete')) : f.nom, detail: `${liste.some(x => x !== f && x.zone === f.zone) ? `${nomCarte(f.carte)}, ` : ''}${f.niveaux}${f.pas === null ? '' : `, à ${pluriel(f.pas, 'carte')}`}`.replace(/^./, m => m.toUpperCase()), droite: prix(f.prix, { trop: f.prix > moi.ble }),
        choisi: f === choisi, cle: `four-${f.carte}`, clic: () => { c.etat.vers = f.carte; c.rafraichir(); }
      }))))));

    c.pied.append(bouton('Sur la carte', { genre: 'discret', icone: 'menu-monde', cle: 'carte', clic: () => void ouvrirPanneau('carte', { carte: choisi?.carte ?? de }) }));
    if (!pret && retour) c.pied.append(h('button.bouton.bouton--principal', { type: 'button', data: { cle: 'retour' }, onclick: () => {
      const r = systeme.utiliserObjet(compte, moi, retour.uid);
      if (reussi(r)) { c.fermer(); demander({ quoi: 'voyager', carte: moi.position.carte, moyen: 'retour-au-four' }); }
    } }, iconeObjet(D.objet('retour-au-four'), 30), h('span', null, 'Rentrer au four')));
    else c.pied.append(bouton(choisi && pret ? h('span.voyage__partir', null, 'Voyager', prix(choisi.prix)) : 'Voyager', {
      genre: 'principal', icone: 'el-feu', cle: 'partir', desactive: !pret || !choisi || trop, raison: !pret ? 'Il faut être près d’un Four banal allumé.' : trop ? 'Il te manque du Blé pour aller si loin.' : 'Choisis d’abord un four.',
      clic: () => { if (choisi && reussi(systeme.voyagerParFour(compte, choisi.carte))) { c.fermer(); demander({ quoi: 'voyager', carte: choisi.carte, moyen: 'four-banal' }); } }
    }));
    // Ouvert depuis la carte : le four demandé se montre tout de suite
    if (!c.etat.vu) { c.etat.vu = true; if (c.props.vers) requestAnimationFrame(() => c.corps.querySelector('.voyage__liste [aria-pressed="true"]')?.scrollIntoView({ block: 'center' })); }
  }
});
