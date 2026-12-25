// La boutique d'un marchand : son étal, et ce qu'il rachète.
import { son } from '../../audio';
import '../styles/artisan.css';
import { systeme } from '../../systeme';
import { grouper } from '../../systeme/signaux';
import { jeu } from '../../noyau/jeu';
import { message } from '../../noyau/bus';
import { nombre, pluriel } from '../../noyau/textes';
import type { Artisan, InstanceObjet } from '../../types/etat';
import { iconeObjet } from '../../rendu/icones';
import { h, type Enfant } from '../dom';
import { bouton, boutonRond, filtres, fr, onglets, prix, vide } from '../composants';
import { definirPanneau, ouvrirPanneau, type Contexte } from '../panneaux';
import { confirmer } from '../base/boites';
import { etal, etalVide, type EtatEtal } from './artisan/etal';
import { meilleures, rangees, rayonDe, trier, type Rayon } from './artisan/objets';
import { compteurPanier, contenu, grillePanier, panierVide, vider, type Panier } from './artisan/panier';
import { aPayer, bourse, deuxColonnes, dire, etatDe, refaire, remplirPied, retexter } from './artisan/pieces';

interface Etat extends EtatEtal, Panier { onglet: 'acheter' | 'vendre'; rayon: Rayon | 'tout' }
const RAYONS: [Rayon, string][] = [['equipement', 'Équipement'], ['ressources', 'Ressources'], ['consommables', 'Consommables']];

definirPanneau<{ boutique: string }>({
  nom: 'boutique', titre: 'Boutique', icone: 'menu-boutique', forme: 'large',
  rendre(c) {
    const b = systeme.boutique(c.props.boutique), a = jeu.artisan, e = etatDe<Etat>(c, { ...etalVide(), ...panierVide(), onglet: 'acheter', rayon: 'tout' }), large = deuxColonnes(c);
    c.titre(fr(b.nom));
    if (b.rachete.length) c.bande.append(onglets<Etat['onglet']>([{ id: 'acheter', texte: 'Acheter' }, { id: 'vendre', texte: 'Vendre' }], e.onglet, o => { Object.assign(e, { onglet: o, montres: 0 }); c.rafraichir(); c.corps.scrollTop = 0; }));
    if (e.onglet === 'vendre' && b.rachete.length) { vendre(c, e, a, b.rachete, large); return; }
    etal(c, e, b.articles.map(x => ({ def: x.objet, prix: x.prix, stock: x.stock, raison: x.raison })), {
      genre: 'boutique', large, ...(b.monnaie ? { monnaie: b.monnaie } : {}), contexte: { boutique: c.props.boutique }, acheter: (ref, n) => systeme.acheter(jeu.compte, a, c.props.boutique, ref, n),
      accueil: 'Bonjour ! Touche un article pour le voir de près.', vide: 'Le marchand déballe encore ses caisses. Repasse un peu plus tard.'
    });
  }
});

// ---------------------------------------------------------------------------------------------------------------------
// Vendre au marchand
// ---------------------------------------------------------------------------------------------------------------------

function vendre(c: Contexte<{ boutique: string }>, e: Etat, a: Artisan, rachete: string[] | 'tout', large: boolean): void {
  const vendables = rangees(a.sac).filter(r => (rachete === 'tout' || rachete.includes(r.def.type)) && systeme.prixDeRachat(r.inst) > 0), rayons = RAYONS.filter(([id]) => vendables.some(r => rayonDe(r.def) === id));
  if (!rayons.some(([id]) => id === e.rayon)) e.rayon = 'tout';
  const vus = trier(vendables.filter(r => e.rayon === 'tout' || rayonDe(r.def) === e.rayon), 'recent'), sac = a.sac, mieux = meilleures(a), cote = h('section.etal-choix', { 'aria-label': 'Ticket de caisse' });
  const vente = async (): Promise<void> => {
    const l = contenu(e, sac), chers = l.filter(x => x.inst.epices?.length || mieux.has(x.inst.uid) || systeme.pateresDe(a, x.inst.uid).length || ['artisan', 'boss', 'feve'].includes(systeme.objet(x.inst.ref).equipement?.qualite ?? ''));
    if (chers.length && !await confirmer(`${chers.slice(0, 4).map(x => systeme.objet(x.inst.ref).nom).join(', ')}${chers.length > 4 ? ` et ${pluriel(chers.length - 4, 'autre')}` : ''} : une belle pièce vendue ne revient pas.`, { titre: chers.length > 1 ? 'Vendre aussi ces belles pièces ?' : 'Vendre cette belle pièce ?', oui: 'Vendre', non: 'Garder', danger: true })) return;
    const total = grouper('vente', () => l.reduce((s, x) => { const r = systeme.vendre(jeu.compte, a, x.inst.uid, x.n); return s + (r.ok || dire(r) ? r.ble ?? 0 : 0); }, 0));
    vider(e);
    if (total) son.jouer('ble'), message(fr(`Vendu ! +${nombre(total)} Blé.`), 'succes');
  };
  const caisse = () => {
    const l = contenu(e, sac), total = somme(l), dernier = l.find(x => x.inst.uid === e.dernier)?.inst;
    const texte = (t: number) => [l.length > 1 ? `Vendre (${l.length})` : 'Vendre', aPayer(t)], b = bouton(texte(total), { genre: 'principal', cle: 'vendre', clic: () => { void vente(); } });
    const agir: Enfant[] = [compteurPanier(e, sac, () => { grille.marquer(); caisse(); }, () => retexter(b, texte(somme(contenu(e, sac))))), b];
    if (large) {
      refaire(cote, l.length ? [recu(l, total), h('div.recette-ouverte__pied', null, agir)] : vide('Touche ce que tu veux vendre. Le marchand donne un cinquième du prix.', 'menu-sac'));
    } else remplirPied(c, l.length ? [dernier ? enTete(dernier, c.props.boutique) : null, agir] : h('p.pied__note', null, 'Coche ce que tu veux vendre. Le marchand donne un cinquième du prix.'));
  };
  const grille = grillePanier(c, e, vus, { cle: 'vendre', mieux, tient: r => systeme.pateresDe(a, r.inst.uid).length > 0, dessous: r => h('span.case-et-prix__prix', null, prix(systeme.prixDeRachat(r.inst))), change: caisse });
  const droite = h('section.a-vendre', { 'aria-label': 'Ton sac' },
    rayons.length > 1 ? filtres([{ id: 'tout' as const, texte: 'Tout' }, ...rayons.map(([id, texte]) => ({ id, texte }))], e.rayon, rayon => { e.rayon = rayon; vider(e); e.montres = 0; c.rafraichir(); }) : null,
    vus.length ? [h('div.a-vendre__tete', null, bourse(a.ble), bouton('Tout cocher', { genre: 'discret', petit: true, cle: 'tout', clic: () => grille.tout() })), grille.hote]
      : vide('Rien ici n’intéresse ce marchand.', 'menu-sac'));
  c.corps.append(large ? h('div.colonnes', null, cote, droite) : droite);
  caisse();
}
const somme = (l: { inst: InstanceObjet; n: number }[]): number => l.reduce((s, x) => s + systeme.prixDeRachat(x.inst) * x.n, 0);
/** Le dernier objet touché, au pied du panneau. */
const enTete = (inst: InstanceObjet, boutique: string): HTMLElement => {
  const def = systeme.objet(inst.ref);
  return h('div.pied__objet', null, iconeObjet(def, 44), h('span', null, h('strong', null, fr(def.nom)), h('small', null, 'Le marchand en donne ', prix(systeme.prixDeRachat(inst)), inst.n > 1 ? ' pièce.' : '.')),
    boutonRond('menu-oeil', fr(`Voir la fiche : ${def.nom}`), () => { void ouvrirPanneau('fiche-objet', { uid: inst.uid, contexte: { boutique } }); }, { taille: 30, cle: 'fiche' }));
};
const recu = (l: { inst: InstanceObjet; n: number }[], total: number): HTMLElement => h('div.recu', null, h('h3', null, 'Ticket de caisse'),
  h('ul', null, l.slice(0, 30).map(x => h('li', null, h('span', null, `${x.n > 1 ? `${nombre(x.n)} × ` : ''}${fr(systeme.objet(x.inst.ref).nom)}`), h('i', { 'aria-hidden': 'true' }), h('b', null, nombre(systeme.prixDeRachat(x.inst) * x.n)))), l.length > 30 ? h('li', null, h('span', null, `et ${pluriel(l.length - 30, 'autre')}`)) : null),
  h('p', null, h('span', null, 'Total'), prix(total)));
