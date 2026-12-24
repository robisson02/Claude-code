// Le sac : l'artisan en pied avec ce qu'il porte, puis tout ce qu'il transporte.
import { son } from '../../audio';
import '../styles/artisan.css';
import { systeme } from '../../systeme';
import { jeu } from '../../noyau/jeu';
import { message } from '../../noyau/bus';
import { nombre, pluriel } from '../../noyau/textes';
import { ELEMENTS } from '../../types/commun';
import type { EmplacementObjet } from '../../types/contenu';
import type { Artisan, Emplacement } from '../../types/etat';
import { iconeObjet, iconeUi, portraitArtisan } from '../../rendu/icones';
import { h, remplacer } from '../dom';
import { bouton, caseObjet, element, filtres, fr, onglets, recherche, vide } from '../composants';
import { definirPanneau, ouvrirPanneau } from '../panneaux';
import { FEVES, NOMS_GENRES, NOMS_PLACES, nomDeClasse, ombrePlace } from './artisan/mots';
import { TRIS, caseDuSac, cherche, meilleures, rangees, rayonDe, trier, type Rayon, type Tri } from './artisan/objets';
import { portemanteau } from './artisan/patere';
import { bourse, choix, deuxColonnes, estCouche, etatDe, parLots } from './artisan/pieces';

const RAYONS: { id: Rayon; texte: string; vide: string }[] = [
  { id: 'equipement', texte: 'Équipement', vide: 'Pas d’équipement dans le sac. Les établis en fabriquent, les monstres en laissent parfois.' },
  { id: 'ressources', texte: 'Ressources', vide: 'Aucune ressource. Récolte sur les cartes, ou bats-toi : tout se cuisine.' },
  { id: 'consommables', texte: 'Consommables', vide: 'Rien à croquer, et c’est bien triste. Les marchands vendent des Pains de route.' },
  { id: 'quete', texte: 'Quête', vide: 'Aucun objet de quête sur toi.' }
];
const GAUCHE: readonly Emplacement[] = ['toque', 'tablier', 'ceinture', 'sabots'], DROITE: readonly Emplacement[] = ['medaille', 'bague1', 'bague2', 'outil'];
const genreDePlace = (p: Emplacement): EmplacementObjet => (p.startsWith('bague') ? 'bague' : p.startsWith('feve') ? 'feve' : p as EmplacementObjet);

interface Etat { onglet: Rayon; genre: EmplacementObjet | 'tout'; sorte: string; tri: Tri; mots: string; montres: number }

definirPanneau({
  nom: 'sac', titre: 'Sac', icone: 'menu-sac', forme: 'large',
  rendre(c) {
    const a = jeu.artisan, e = etatDe<Etat>(c, { onglet: 'equipement', genre: 'tout', sorte: 'tout', tri: 'recent', mots: '', montres: 0 });
    const tout = rangees(a.sac), mieux = meilleures(a), couche = estCouche(c);
    const changer = (plus: Partial<Etat>) => { Object.assign(e, { montres: 0 }, plus); c.rafraichir(); };

    // --- L'artisan et ses emplacements ---
    const place = (p: Emplacement, extra = ''): HTMLElement => {
      const inst = a.equipement[p], genre = genreDePlace(p), nom = NOMS_PLACES[p];
      const b = inst
        ? caseObjet(systeme.objet(inst.ref), { inst, cle: `place-${p}`, clic: () => { void ouvrirPanneau('fiche-objet', { uid: inst.uid }); } })
        : h('button.case-objet.case-objet--vide', { type: 'button', 'aria-label': `${nom} : rien`, data: { cle: `place-${p}` }, onclick: () => { changer({ onglet: 'equipement', genre }); c.corps.querySelector('.sac__liste')?.scrollIntoView({ block: 'nearest' }); } }, ombrePlace(genre, 40));
      b.title = inst ? systeme.objet(inst.ref).nom : nom;
      if (!inst && tout.some(r => mieux.has(r.inst.uid) && r.def.equipement?.emplacement === genre)) b.append(h('span.case-objet__mieux', { 'aria-label': 'tu as de quoi le remplir' }));
      return h(`div.place${extra}`, null, b);
    };
    const k = systeme.caracteristiques(a), feves = FEVES.some(p => a.equipement[p]) || tout.some(r => r.def.equipement?.emplacement === 'feve');
    const vestiaire = h('section.vestiaire', { 'aria-label': 'Ce que tu portes' },
      couche ? null : h('div.vestiaire__plaque', null, h('div', null, h('strong', null, a.nom), h('small', null, `${nomDeClasse(a)}, niveau ${a.niveau}`)), bourse(a.ble)),
      h('div.vestiaire__scene', null,
        h('div.vestiaire__rang', null, GAUCHE.map(p => place(p))),
        h('div.vestiaire__artisan', null, h('span.vestiaire__socle', { 'aria-hidden': 'true' }), portraitArtisan(a, 210, { cadrage: 'entier', classe: 'vestiaire__portrait' }), place('mascotte', '.place--mascotte'), place('monture', '.place--monture'),
          bouton(mieux.size ? 'Équiper le mieux' : 'Bien équipé', {
            genre: 'principal', petit: true, cle: 'mieux', desactive: !mieux.size, raison: 'Tu portes déjà ce que ton sac a de mieux.',
            clic: () => { const r = systeme.equiperMeilleur(a); if (r.changes) son.jouer('equiper'); message(fr(r.changes ? `${pluriel(r.changes, 'pièce changée', 'pièces changées')} : tout est prêt.` : 'Tu portes déjà ce que ton sac a de mieux.'), 'succes'); }
          })),
        h('div.vestiaire__rang', null, DROITE.map(p => place(p)))),
      feves ? h('div.vestiaire__feves', null, FEVES.map(p => place(p))) : null,
      portemanteau(a),
      resume(a, k));

    // --- Le contenu du sac ---
    const compte = (r: Rayon) => tout.filter(x => rayonDe(x.def) === r), neufs = (r: Rayon) => compte(r).filter(x => x.inst.nouveau).length;
    const rayon = compte(e.onglet), liste = h('div.sac__liste');
    const genres = (Object.keys(NOMS_GENRES) as EmplacementObjet[]).filter(g => g === e.genre || rayon.some(r => r.def.equipement?.emplacement === g));
    const sortes = SORTES[e.onglet]?.filter(s => rayon.some(r => s.garde(r))) ?? [];
    const remplir = () => {
      const filtre = e.onglet === 'equipement' ? (r: typeof rayon[number]) => e.genre === 'tout' || r.def.equipement?.emplacement === e.genre
        : sortes.find(s => s.id === e.sorte)?.garde ?? (() => true);
      const vus = trier(rayon.filter(r => filtre(r) && (!e.mots || cherche(r.def.nom, e.mots))), e.tri), grille = h('div.grille-objets');
      remplacer(liste, vus.length ? grille : vide(rayon.length ? 'Rien ne correspond. Change le filtre ou la recherche.' : RAYONS.find(r => r.id === e.onglet)!.vide, 'menu-sac'));
      parLots(c, grille, vus, r => caseDuSac(r, {
        cle: `sac-${r.inst.uid}`, mieux: mieux.has(r.inst.uid), grise: !!r.def.equipement && !systeme.conditionsPortees(a, r.inst).ok, clic: () => { void ouvrirPanneau('fiche-objet', { uid: r.inst.uid }); }
      }));
    };
    const rayons = onglets(RAYONS.map(r => ({ id: r.id, texte: r.texte, badge: neufs(r.id) || null })), e.onglet, o => changer({ onglet: o, genre: 'tout', sorte: 'tout', mots: '' }));
    if (couche) c.bande.append(bourse(a.ble), rayons);
    const reserve = h('section.reserve', { 'aria-label': 'Ce que tu transportes' },
      couche ? null : h('div.reserve__tete', null, rayons),
      e.onglet === 'equipement' && rayon.length + Number(e.genre !== 'tout') > 1
        ? filtres([{ id: 'tout' as const, texte: `Tout (${nombre(rayon.length)})` }, ...genres.map(g => ({ id: g, texte: NOMS_GENRES[g][1] }))], e.genre, genre => changer({ genre }))
        : sortes.length > 1 ? filtres([{ id: 'tout', texte: `Tout (${nombre(rayon.length)})` }, ...sortes.map(s => ({ id: s.id, texte: s.texte }))], e.sorte, sorte => changer({ sorte })) : null,
      rayon.length > 5 ? h('div.outils-liste', null, recherche(e.mots, t => { e.mots = t; e.montres = 0; remplir(); }, 'Chercher'), choix('Trier par', TRIS, e.tri, tri => changer({ tri }), 'tri')) : null,
      liste);
    deuxColonnes(c);
    c.corps.append(h('div.colonnes', null, vestiaire, reserve));
    remplir();
    // Ce qu'on a eu sous les yeux n'est plus « nouveau » la prochaine fois.
    const vus = rayon.filter(r => r.inst.nouveau).map(r => r.inst.uid);
    if (vus.length) c.quitter(() => { if (c.etat.onglet !== e.onglet || !c.corps.isConnected) systeme.marquerVus(a, vus); });
  }
});

const SORTES: Partial<Record<Rayon, { id: string; texte: string; garde: (r: ReturnType<typeof rangees>[number]) => boolean }[]>> = {
  ressources: [
    { id: 'recolte', texte: 'Récoltes', garde: r => r.def.sousType === 'recolte' }, { id: 'monstre', texte: 'Sur les monstres', garde: r => r.def.sousType === 'monstre' || r.def.sousType === 'boss' },
    { id: 'fabrication', texte: 'Fabrications', garde: r => r.def.sousType === 'fabrication' }, { id: 'friandise', texte: 'Friandises', garde: r => !!r.def.repas }, { id: 'divers', texte: 'Divers', garde: r => r.def.type === 'divers' }
  ],
  consommables: [
    { id: 'manger', texte: 'À manger', garde: r => r.def.type === 'consommable' }, { id: 'epice', texte: 'Épices', garde: r => r.def.type === 'epice' }, { id: 'cle', texte: 'Clés', garde: r => r.def.type === 'cle' }
  ]
};

/** Les valeurs qui comptent, d'un coup d'œil ; toucher ouvre le détail. */
function resume(a: Artisan, k: ReturnType<typeof systeme.caracteristiques>): HTMLElement {
  const v = (icone: HTMLElement, valeur: string, nom: string) => h('span.valeurs__une', { title: nom }, icone, h('span.lu', null, `${nom} : `), h('b', null, valeur));
  return h('button.valeurs', { type: 'button', 'aria-label': 'Voir mes caractéristiques', data: { cle: 'valeurs' }, onclick: () => { void ouvrirPanneau('artisan', {}); } },
    v(iconeUi('coeur', 20), `${nombre(Math.min(a.victuailles, k.victuaillesMax))}/${nombre(k.victuaillesMax)}`, 'Victuailles'), v(iconeUi('ui-cm', 20), String(k.cm), 'CM'), v(iconeUi('ui-pas', 20), String(k.pas), 'Pas'),
    ELEMENTS.map(x => v(element(x, 18), nombre(k.affinites[x]), systeme.texteEpice(x, 0).split(' ')[0]!)),
    k.capital.reste ? h('span.valeurs__points', null, iconeObjet({ icone: { forme: 'levain-pot', couleurs: ['#EAD9B0', '#C98A3E'] } }, 20), pluriel(k.capital.reste, 'point')) : null);
}
