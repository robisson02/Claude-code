// Le Comptoir : acheter au cours du jour, mettre en vente, suivre ses annonces.
import '../styles/artisan.css';
import { systeme } from '../../systeme';
import { COMPTOIR } from '../../systeme/constantes';
import { grouper } from '../../systeme/signaux';
import { jeu } from '../../noyau/jeu';
import { nombre, pluriel } from '../../noyau/textes';
import type { Annonce } from '../../types/etat';
import { h, type Enfant } from '../dom';
import { bouton, caseObjet, filtres, fr, onglets, prix, recherche, titreSection, vide } from '../composants';
import { definirPanneau, ouvrirPanneau, type Contexte } from '../panneaux';
import { etal, etalVide, type EtatEtal } from './artisan/etal';
import { caseDuSac, cherche, genreObjet, meilleures, rangees, rayonDe, trier, type Rayon } from './artisan/objets';
import { deuxColonnes, dire, etatDe, parLots, refaire, remplirPied } from './artisan/pieces';
import { attenteLisible, enVente, lotAVendre, tendances, venteVide, type EtatVente } from './artisan/vente';

type Onglet = 'acheter' | 'vendre' | 'annonces';
interface Etat extends EtatEtal { onglet: Onglet; tourne: boolean; vente: EtatVente; rayon: Rayon | 'tout'; motsVente: string }
const RAYONS: [Rayon, string][] = [['equipement', 'Équipement'], ['ressources', 'Ressources'], ['consommables', 'Consommables']];

definirPanneau<{ onglet?: Onglet }>({
  nom: 'comptoir', titre: 'Comptoir', icone: 'menu-comptoir', forme: 'large',
  rendre(c) {
    const { compte } = jeu, e = etatDe<Etat>(c, { ...etalVide('niveau'), onglet: c.props.onglet ?? 'acheter', tourne: false, vente: venteVide(), rayon: 'tout', motsVente: '' }), large = deuxColonnes(c);
    // Une seule fois par visite : les acheteurs passés pendant qu'on était ailleurs.
    if (!e.tourne) { e.tourne = true; systeme.tournerComptoir(compte); }
    const vendues = compte.monde.comptoir.annonces.filter(x => x.vendu !== undefined).length;
    c.bande.append(onglets<Onglet>([{ id: 'acheter', texte: 'Acheter' }, { id: 'vendre', texte: 'Vendre' }, { id: 'annonces', texte: 'Mes annonces', badge: vendues || null }], e.onglet, o => { Object.assign(e, { onglet: o, montres: 0 }); c.rafraichir(); c.corps.scrollTop = 0; }));
    if (e.onglet === 'vendre') { vendre(c, e, large); return; }
    if (e.onglet === 'annonces') { annonces(c, e); return; }
    const t = tendances(compte);
    etal(c, e, systeme.articlesDuComptoir(compte).map(x => ({ def: x.objet, prix: x.prix, stock: x.stock, tendance: () => t(x.objet.id) })), {
      genre: 'comptoir', large, acheter: (ref, n) => systeme.acheterAuComptoir(compte, jeu.artisan, ref, n),
      accueil: 'Les artisans d’Orvane vendent ici ce qu’ils ont en trop. Les prix bougent chaque jour.', vide: 'Personne ne vend rien aujourd’hui. Repasse demain.'
    });
  }
});

/** Au téléphone, le lot se règle sur sa propre feuille. */
definirPanneau<{ uid: string }>({
  nom: 'fiche-vente', titre: 'Mettre en vente', icone: 'menu-comptoir', forme: 'feuille',
  rendre(c) {
    const inst = jeu.artisan.sac.find(o => o.uid === c.props.uid);
    if (!inst) { requestAnimationFrame(c.fermer); return; }
    const e = etatDe(c, { vente: venteVide() }), hote = h('div.lot');
    c.corps.append(hote);
    lotAVendre(e.vente, inst, (corps, pied) => { refaire(hote, corps); remplirPied(c, pied); }, c.fermer);
  }
});

// ---------------------------------------------------------------------------------------------------------------------
// Vendre
// ---------------------------------------------------------------------------------------------------------------------

function vendre(c: Contexte<unknown>, e: Etat, large: boolean): void {
  const { compte } = jeu, a = jeu.artisan, { cours } = systeme.comptoir(compte), vendables = rangees(a.sac).filter(r => cours(r.inst.ref) > 0), rayons = RAYONS.filter(([id]) => vendables.some(r => rayonDe(r.def) === id));
  if (!rayons.some(([id]) => id === e.rayon)) e.rayon = 'tout';
  const mieux = meilleures(a), hote = h('div'), cote = h('section.lot', { 'aria-label': 'Le lot' });
  const lot = () => {
    const inst = large ? a.sac.find(o => o.uid === e.vente.uid) : undefined;
    if (inst) lotAVendre(e.vente, inst, (corps, pied) => refaire(cote, [corps, h('div.recette-ouverte__pied', null, pied)]), () => { e.vente.uid = ''; });
    else refaire(cote, vide('Touche ce que tu veux vendre. Le cours du jour est écrit dessous.', 'menu-sac'));
  };
  const remplir = () => {
    const vus = trier(vendables.filter(r => (e.rayon === 'tout' || rayonDe(r.def) === e.rayon) && (!e.motsVente || cherche(`${r.def.nom} ${genreObjet(r.def)}`, e.motsVente))), 'recent'), grille = h('div.grille-objets.grille-panier');
    refaire(hote, vus.length ? grille : vide(vendables.length ? 'Rien ne correspond.' : 'Ton sac n’a rien qui se vende.', 'menu-sac'));
    parLots(c, grille, vus, r => h('div.case-et-prix', null, caseDuSac(r, {
      cle: `lot-${r.inst.uid}`, mieux: mieux.has(r.inst.uid), choisi: large && r.inst.uid === e.vente.uid, clic: () => {
        if (!large) { void ouvrirPanneau('fiche-vente', { uid: r.inst.uid }); return; }
        e.vente = { ...venteVide(), ...(e.vente.uid === r.inst.uid ? {} : { uid: r.inst.uid, n: Math.min(r.inst.n, 100) }) };
        for (const b of grille.querySelectorAll<HTMLElement>('.case-objet')) b.setAttribute('aria-pressed', String(b.dataset.cle === `lot-${e.vente.uid}`));
        lot();
      }
    }), h('span.case-et-prix__prix', null, prix(systeme.prixConseille(compte, r.inst, 1)))));
  };
  const droite = h('section.a-vendre', { 'aria-label': 'Ton sac' },
    rayons.length > 1 ? filtres([{ id: 'tout' as const, texte: 'Tout' }, ...rayons.map(([id, texte]) => ({ id, texte }))], e.rayon, rayon => { e.rayon = rayon; e.montres = 0; c.rafraichir(); }) : null,
    vendables.length > 12 ? h('div.outils-liste', null, recherche(e.motsVente, t => { e.motsVente = t; e.montres = 0; remplir(); }, 'Chercher dans ton sac')) : null, hote);
  if (large) { lot(); c.corps.append(h('div.colonnes', null, cote, droite)); } else c.corps.append(droite);
  remplir();
}

// ---------------------------------------------------------------------------------------------------------------------
// Mes annonces
// ---------------------------------------------------------------------------------------------------------------------

type Offre = Annonce & { net: number; attente: number };
function annonces(c: Contexte<unknown>, e: Etat): void {
  const { compte } = jeu, l = systeme.comptoir(compte).annonces as Offre[], vendues = l.filter(x => x.vendu !== undefined), ouvertes = l.filter(x => x.vendu === undefined), retirer = (x: Offre) => systeme.retirerAnnonce(compte, jeu.artisan, x.uid);
  const offre = (x: Offre): Enfant => {
    const def = systeme.objet(x.objet.ref), vendu = x.vendu !== undefined;
    return h(`li.offre${vendu ? '.offre--vendue' : ''}`, null,
      caseObjet(def, { inst: { ...x.objet, nouveau: false }, taille: 58, cle: `offre-${x.uid}`, clic: () => { void ouvrirPanneau('fiche-objet', { uid: x.objet.uid }); } }),
      h('div.offre__dit', null, h('strong', null, fr(`${x.objet.n > 1 ? `${nombre(x.objet.n)} × ` : ''}${def.nom}`)),
        vendu ? h('small', null, prix(x.net), ' t’attendent au garde-manger.') : [h('small.offre__prix', null, prix(x.prix), x.net < x.prix ? h('span', null, `, dont ${nombre(x.net)} pour toi`) : null), h('small', null, attenteLisible(x.attente))]),
      vendu ? h('span.offre__tampon', { 'aria-hidden': 'true' }, 'Vendu') : bouton('Retirer', { genre: 'discret', petit: true, cle: `retirer-${x.uid}`, etiquette: fr(`Retirer de la vente : ${def.nom}`), clic: () => { dire(retirer(x), `${def.nom} : de retour dans ton sac.`, 'objet'); } }));
  };
  if (!l.length) {
    c.corps.append(vide('Tu n’as rien en vente. Mets un premier lot sur ton étal !', 'menu-comptoir'));
    remplirPied(c, bouton('Choisir quoi vendre', { genre: 'principal', cle: 'choisir', clic: () => { Object.assign(e, { onglet: 'vendre', montres: 0 }); c.rafraichir(); } }));
    return;
  }
  if (vendues.length) c.corps.append(h('div.offres__tete', null, titreSection('Ventes conclues', prix(vendues.reduce((s, x) => s + x.net, 0))),
    bouton('Débarrasser', { genre: 'discret', petit: true, cle: 'debarrasser', etiquette: 'Débarrasser l’étal des ventes conclues', clic: () => { grouper('comptoir', () => { for (const x of vendues) dire(retirer(x)); }); } })), h('ul.offres', null, vendues.map(offre)));
  c.corps.append(titreSection('Sur ton étal', `${pluriel(enVente(compte).length, 'annonce')} sur ${COMPTOIR.annoncesMax}`), ouvertes.length ? h('ul.offres', null, ouvertes.map(offre)) : h('p.offres__rien', null, 'Ton étal est vide pour le moment.'));
}
