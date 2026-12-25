// La forme exacte de chaque fichier du contenu (src/types/contenu.ts), champ par champ.
import { CLASSES, ELEMENTS } from '../../src/types/commun';
import { CARACS, QUALITES } from '../lib/budget';
import { COMMANDES, FABRIQUE, METEOS, METIERS, MOTIFS, MOYENS, ORNEMENTS, PANNEAUX, ROLES_CARTE, STYLES_CARTE, TRAITS_CARTE } from '../lib/catalogue';
import {
  booleen, case_, couleur, entier, exactement, identifiant, liste, nombre, objet, ouNul, parmi, plage, selonType, table, texte, type Forme
} from './forme';

const niveau = entier(1, 200), niveaux = plage(1, 200);
const id = identifiant(), idPoints = identifiant({ points: true });
const element = parmi(ELEMENTS, 'élément');
const classe = parmi(CLASSES, 'classe');
const metier = parmi(METIERS, 'métier');
const carac = (v: Forme) => table(CARACS, v, 'caractéristique');
const ETATS = ['brule', 'ramolli', 'enracine', 'plante', 'glissant', 'derobe', 'nappe', 'fume', 'attendri', 'affine', 'feve', 'maree-haute', 'maree-basse', 'etourdi',
  'invulnerable', 'silence', 'marque', 'pesant', 'aveugle'];
const CARACS_BONUS = ['levure', 'rayon', 'pas', 'cm', 'conservation', 'coupDeMaitre', 'rideau', 'fauxFuyant', 'ouverture', 'degatsPct', 'remontant'];
/** Les sorts ont leur propre vérificateur (sorts.ts) : ici on veut seulement un objet. */
const sort: Forme = (v, c, pb) => { if (!v || typeof v !== 'object' || Array.isArray(v)) pb('format', c, 'un sort { … } est attendu', 'Voir docs/CONTENU.md, « Écrire un sort ».'); };

const COMPORTEMENTS = ['colle', 'tire', 'soutien', 'soigne', 'embusque', 'invoque', 'fuit', 'immobile'];
const ROLES = ['melee', 'tireur', 'tank', 'soutien', 'soigneur', 'controleur', 'invocateur', 'embusque', 'sbire', 'boss'];

export const condition: Forme = (v, c, pb) => CONDITION(v, c, pb);
const T = (t: string) => exactement(t);
const CONDITION = selonType({
  niveau: objet({ type: T('niveau') }, { min: niveau, max: niveau }),
  quete: objet({ type: T('quete'), quete: idPoints, etat: parmi(['faite', 'encours', 'jamais'], 'état de quête') }, { etape: id }),
  'zone-liberee': objet({ type: T('zone-liberee'), zone: id }),
  donjon: objet({ type: T('donjon'), donjon: id }),
  objet: objet({ type: T('objet'), objet: id }, { n: entier(1) }),
  classe: objet({ type: T('classe'), classe }),
  metier: objet({ type: T('metier'), metier, niveau }),
  ble: objet({ type: T('ble'), min: entier(1) }),
  'four-allume': objet({ type: T('four-allume'), zone: id }),
  heure: objet({ type: T('heure'), de: nombre({ min: 0, max: 24 }), a: nombre({ min: 0, max: 24 }) }),
  succes: objet({ type: T('succes'), succes: idPoints }),
  et: objet({ type: T('et'), conditions: liste(condition, { min: 1 }) }),
  ou: objet({ type: T('ou'), conditions: liste(condition, { min: 1 }) }),
  non: objet({ type: T('non'), condition })
});

const ACTION = selonType({
  'accepter-quete': objet({ type: T('accepter-quete'), quete: idPoints }),
  'terminer-quete': objet({ type: T('terminer-quete'), quete: idPoints }),
  etape: objet({ type: T('etape'), quete: idPoints, etape: id }),
  donner: objet({ type: T('donner'), objet: id, n: entier(1) }),
  prendre: objet({ type: T('prendre'), objet: id, n: entier(1) }),
  ble: objet({ type: T('ble'), montant: entier() }),
  xp: objet({ type: T('xp'), montant: entier(0) }),
  soigner: objet({ type: T('soigner') }),
  boutique: objet({ type: T('boutique'), boutique: idPoints }),
  ouvrir: objet({ type: T('ouvrir'), panneau: parmi(PANNEAUX, 'panneau') }),
  voyager: objet({ type: T('voyager'), carte: idPoints }),
  combat: objet({ type: T('combat'), groupe: liste(id, { min: 1, max: 8 }) }),
  duel: objet({ type: T('duel'), pnj: id }),
  'chez-soi': objet({ type: T('chez-soi') }),
  fin: objet({ type: T('fin') })
});

const OBJECTIF = selonType({
  tuer: objet({ type: T('tuer'), n: entier(1) }, { monstre: id, famille: id }),
  'vaincre-groupe': objet({ type: T('vaincre-groupe'), n: entier(1) }),
  'vaincre-boss': objet({ type: T('vaincre-boss'), boss: id }),
  donjon: objet({ type: T('donjon'), donjon: id }),
  rapporter: objet({ type: T('rapporter'), objet: id, n: entier(1) }, { a: id }),
  parler: objet({ type: T('parler'), pnj: id }),
  visiter: objet({ type: T('visiter'), carte: idPoints }),
  recolter: objet({ type: T('recolter'), n: entier(1) }, { ressource: id, metier }),
  fabriquer: objet({ type: T('fabriquer'), n: entier(1) }, { objet: id, metier }),
  voyager: objet({ type: T('voyager'), moyen: parmi(MOYENS, 'moyen de voyage'), n: entier(1) }),
  equiper: objet({ type: T('equiper') }, { panoplie: id, objet: id }),
  niveau: objet({ type: T('niveau'), niveau }),
  commande: objet({ type: T('commande'), n: entier(1) }, { commande: parmi(COMMANDES, 'Commande') }),
  ville: objet({ type: T('ville'), geste: parmi(['vendre', 'acheter', 'livrer', 'concours', 'prime'], 'geste de la ville'), n: entier(1) }),
  duel: objet({ type: T('duel'), pnj: id }),
  geste: objet({ type: T('geste'), n: entier(1) }),
  chasse: objet({ type: T('chasse'), n: entier(1) })
});

const apparence = objet({ forme: id, couleurs: liste(couleur, { min: 1, max: 4 }) }, { motif: parmi(MOTIFS, 'motif', 'apparence'), ornement: parmi(ORNEMENTS, 'ornement', 'apparence') });
const icone = objet({ forme: id, couleurs: liste(couleur, { min: 1, max: 4 }) }, { motif: parmi(MOTIFS, 'motif', 'icone'), ornement: parmi(ORNEMENTS, 'ornement', 'icone') });
const lot = objet({ objet: id, n: entier(1) });
const butin = objet({ objet: id, taux: nombre({ min: 0.01, max: 100 }) }, { n: plage(1, 99), quete: idPoints, unique: booleen });

const CHAMPS_MONSTRE = {
  id, nom: texte(), zone: ouNul(id), niveaux, role: parmi(ROLES, 'rôle'), comportement: parmi(COMPORTEMENTS, 'comportement'), famille: id,
  multiplicateurs: objet({ victuailles: nombre({ min: 0.05, max: 40 }), degats: nombre({ min: 0, max: 5 }) }),
  cm: entier(0, 12), pas: entier(0, 8), ouverture: nombre({ min: 0, max: 4 }), rideau: nombre({ min: 0, max: 6 }), fauxFuyant: nombre({ min: 0, max: 6 }),
  conservation: table(ELEMENTS, entier(-50, 60), 'élément'), sorts: liste(sort, { min: 1, max: 6 }), butin: liste(butin), xp: nombre({ min: 0, max: 20 }),
  ble: nombre({ min: 0, max: 20 }), dessin: id, texte: texte()
};
const FACULTATIFS_MONSTRE = { rayon: entier(0, 6), commis: entier(0, 6), rare: booleen, taille: nombre({ min: 0.3, max: 4 }), repliques: liste(texte()), recherche: texte() };

const DEFI = objet({ id, nom: texte(), texte: texte(), condition: selonType({
  commande: objet({ type: T('commande'), commande: parmi(COMMANDES, 'Commande') }),
  manches: objet({ type: T('manches'), max: entier(1, 60) }),
  'sans-tomber': objet({ type: T('sans-tomber') }),
  brigade: objet({ type: T('brigade'), max: entier(1, 4) }),
  niveau: objet({ type: T('niveau'), max: niveau }),
  'sans-element': objet({ type: T('sans-element'), element }),
  mecanique: objet({ type: T('mecanique'), cle: id })
}) });

export const MONSTRE = objet(CHAMPS_MONSTRE, FACULTATIFS_MONSTRE);
export const BOSS = objet({
  ...CHAMPS_MONSTRE, mecanique: id, titre: texte(), affiche: id,
  gardes: liste(objet({ monstre: id, n: liste(entier(0, 7), { min: 4, max: 4 }) })),
  phases: liste(objet({ nom: texte(), annonce: texte(), texte: texte() }), { min: 1, max: 5 }), conseils: liste(texte(), { min: 1 }), defis: liste(DEFI)
}, { ...FACULTATIFS_MONSTRE, secret: booleen });

const EFFET_CONSO = objet({ type: parmi(['soin', 'soinPct', 'bonus', 'degats', 'etat', 'teleport', 'xpMetier', 'rassasie'], 'effet') }, {
  valeur: nombre(), pct: nombre({ min: 0, max: 100 }), carac: parmi(CARACS_BONUS, 'caractéristique'), tours: entier(1, 20), minutes: nombre({ min: 0 }),
  etat: parmi(ETATS, 'état'), metier
});
const BONUS_SORT = objet({ sort: idPoints }, { cm: entier(-2, -1), rayon: entier(1, 3), relance: entier(-2, -1), parTour: entier(1, 2), force: entier(5, 40), sansVue: booleen });
const EQUIPEMENT = objet({
  emplacement: parmi(['toque', 'tablier', 'medaille', 'bague', 'ceinture', 'sabots', 'outil', 'mascotte', 'monture', 'feve'], 'emplacement'),
  stats: carac(plage()), qualite: parmi(Object.keys(QUALITES), 'qualité')
}, {
  panoplie: id, condition: objet({}, { classe: liste(classe, { min: 1 }), affinite: table(ELEMENTS, entier(1), 'élément'), sexe: parmi(['h', 'f'], 'sexe') }),
  sorts: liste(BONUS_SORT, { min: 1, max: 2 }), outil: objet({ famille: id, attaque: sort }, { classes: liste(classe, { min: 1 }), suitLaMain: booleen }), apparence, mascotte: objet({ dessin: id }),
  monture: objet({ dessin: id, vitesse: nombre({ min: 1, max: 2.5 }) })
});
export const OBJET = objet({
  id, nom: texte(), type: parmi(['equipement', 'ressource', 'consommable', 'quete', 'cle', 'epice', 'divers'], 'type d\'objet'), niveau, prix: entier(0), texte: texte(), icone
}, {
  sousType: parmi(['monstre', 'recolte', 'fabrication', 'boss', 'friandise'], 'sous-type'), equipement: EQUIPEMENT,
  consommable: objet({ usage: parmi(['combat', 'hors-combat', 'les-deux'], 'usage'), effets: liste(EFFET_CONSO, { min: 1 }) }, { parCombat: entier(1, 9) }),
  epice: objet({ carac: parmi(CARACS, 'caractéristique'), valeur: nombre({ min: 1 }), niveauEpice: entier(1, 3) }),
  repas: objet({ jusqua: entier(1, 200) })
});
export const PANOPLIE = objet({ id, nom: texte(), niveau, pieces: liste(id, { min: 2, max: 10 }), bonus: table(/^\d+$/, carac(nombre()), 'nombre de pièces') }, { classe, metier, texte: texte() });

export const METIER = objet({ id: metier, nom: texte(), genre: parmi(['recolte', 'artisanat'], 'genre'), texte: texte(), icone: objet({ forme: id, couleurs: liste(couleur, { min: 1 }) }) });
export const RECOLTE = objet({ id, nom: texte(), metier: parmi(METIERS.slice(0, 5), 'métier de récolte'), niveau, objet: id, dessin: id, repousse: entier(30, 7200), quantite: plage(1, 20) }, { dessinVide: id });
export const RECETTE = objet({ id: idPoints, metier: parmi(Object.keys(FABRIQUE), 'métier d\'artisanat'), niveau, objet: id, quantite: entier(1, 50), ingredients: liste(objet({ objet: id, n: entier(1, 99) }), { min: 2, max: 8 }), xp: entier(0) });

const DECOR_BIOME = objet({ id, densite: nombre({ min: 0, max: 1 }), bloquant: booleen }, {
  nom: texte(), taille: plage(0.2, 4, false), pres: parmi(['bord', 'eau', 'chemin', 'mur', 'coin'], 'place'),
  usage: parmi(['obstacle', 'ambiance', 'village', 'donjon', 'remarquable'], 'usage de décor'), hauteur: nombre({ min: 0.1, max: 6 })
});
const BIOME = objet({
  palette: objet({ dominante: couleur, appui: couleur, accent: couleur, ciel: liste(couleur, { min: 2, max: 2 }), ombre: couleur }),
  sols: objet({ base: id, secondaires: liste(id) }, { chemin: id, eau: id, pont: id }), flancs: id, decors: liste(DECOR_BIOME, { min: 1 }),
  lumiere: objet({ jour: couleur, soir: couleur, nuit: couleur }), style: parmi(STYLES_CARTE, 'style de carte')
}, { meteo: objet({ type: parmi(METEOS, 'météo'), frequence: nombre({ min: 0, max: 1 }) }) });
export const CARTE = objet({ id: idPoints, nom: texte(), pos: ouNul(liste(entier(0, 2), { min: 2, max: 2 })), role: parmi(ROLES_CARTE, 'rôle de carte'), traits: liste(parmi(TRAITS_CARTE, 'trait')) }, {
  graine: entier(), groupes: objet({ nombre: plage(0, 8) }, { envahie: booleen, niveaux: plage(1, 200) }), recoltes: liste(objet({ ressource: id, n: entier(1, 12) })), pnj: liste(id), passages: liste(idPoints),
  decorsFixes: liste(objet({ id, case: case_, bloquant: booleen })), sorties: table(['N', 'E', 'S', 'O'], ouNul(idPoints), 'bord'), plan: liste(texte({ vide: true }), { min: 3 }),
  legende: table(/^.$/u, texte(), 'caractère'), texte: texte()
});
const PASSAGE = objet({ id: idPoints, moyen: parmi(MOYENS, 'moyen de voyage'), carte: idPoints, vers: idPoints, texte: texte() }, { case: case_, versCase: case_, condition, prix: entier(0), sensUnique: booleen });
export const ZONE = objet({
  id, nom: texte(), sousTitre: texte(), niveaux: ouNul(niveaux), bloc: ouNul(liste(entier(-3, 3), { min: 2, max: 2 })), biome: BIOME, cartes: liste(CARTE, { min: 1 }), passages: liste(PASSAGE),
  monstres: liste(id), rares: liste(id), groupes: liste(objet({ composition: liste(id, { min: 1, max: 6 }), poids: nombre({ min: 0.01 }) }, { brigadeMin: entier(1, 4) })),
  recoltes: liste(objet({ ressource: id, densite: nombre({ min: 0, max: 5 }) })), donjons: liste(id), musique: id, texteArrivee: texte()
}, { parent: id, ambiance: id, texteLiberee: texte(), mordant: nombre({ min: 0.6, max: 2 }) });
export const DONJON = objet({
  id, zone: id, nom: texte(), niveau, cle: id, porte: objet({ carte: idPoints }, { case: case_ }), salles: liste(objet({ carte: CARTE, groupes: liste(liste(id, { min: 1, max: 8 }), { min: 4, max: 4 }) }), { min: 1, max: 6 }),
  boss: id, sallesBoss: CARTE, premierPassage: objet({}, { objets: liste(lot), ble: entier(0), titre: texte(), feve: id }), texte: texte()
});

const DESSIN_PNJ = objet({}, { id, classe, sexe: parmi(['h', 'f'], 'sexe'), peau: couleur, cheveux: couleur, tenue: liste(apparence), taille: nombre({ min: 0.4, max: 3 }) });
export const PNJ = objet({ id, nom: texte(), carte: idPoints, dessin: DESSIN_PNJ, role: parmi(['quete', 'marchand', 'banque', 'comptoir', 'atelier', 'etabli', 'donjon', 'voyage', 'ambiance'], 'rôle de PNJ'), dialogue: idPoints },
  { titre: texte(), case: case_, regard: parmi(['NE', 'SE', 'SO', 'NO'], 'direction'), boutique: idPoints, condition });
export const DIALOGUE = objet({
  id: idPoints, entrees: liste(objet({ noeud: id }, { condition }), { min: 1 }),
  noeuds: liste(objet({ id, texte: texte(), reponses: liste(objet({ texte: texte() }, { vers: id, condition, actions: liste(ACTION) })) }, { qui: parmi(['pnj', 'moi'], 'qui parle') }), { min: 1 })
});
export const QUETE = objet({
  id: idPoints, nom: texte(), type: parmi(['principale', 'secondaire', 'classe', 'metier', 'jour', 'didacticiel'], 'type de quête'), zone: ouNul(id), niveau, donneur: id, prealables: liste(condition),
  resume: texte(), etapes: liste(objet({ id, texte: texte(), objectifs: liste(OBJECTIF, { min: 1 }) }, { dialogue: idPoints }), { min: 1, max: 8 }),
  recompenses: objet({}, { xp: entier(0), ble: entier(0), objets: liste(lot), choix: liste(lot, { min: 2 }), titre: texte(), feve: id })
}, { chapitre: entier(1, 27) });
export const BOUTIQUE = objet({ id: idPoints, nom: texte(), articles: liste(objet({ objet: id }, { prix: entier(1), stock: entier(1), condition })),
  rachete: (v, c, pb) => { if (v !== 'tout') liste(parmi(['equipement', 'ressource', 'consommable', 'quete', 'cle', 'epice', 'divers'], 'type d\'objet'))(v, c, pb); } }, { monnaie: id });

export const SUCCES = objet({
  id: idPoints, nom: texte(), categorie: parmi(['monde', 'combat', 'donjon', 'quete', 'metier', 'collection', 'artisan', 'insolite'], 'catégorie'), texte: texte(), points: entier(0, 200),
  condition: selonType({
    compteur: objet({ type: T('compteur'), compteur: texte(), n: entier(1) }), 'zone-liberee': objet({ type: T('zone-liberee'), zone: id }),
    defi: objet({ type: T('defi'), donjon: id, defi: id }), monstres: objet({ type: T('monstres'), monstres: liste(id, { min: 1 }) }), quete: objet({ type: T('quete'), quete: idPoints }),
    niveau: objet({ type: T('niveau'), niveau }, { classe }), metier: objet({ type: T('metier'), metier, niveau }), panoplie: objet({ type: T('panoplie'), panoplie: id }),
    tenues: objet({ type: T('tenues'), n: entier(1, 11) }), collection: objet({ type: T('collection'), objets: liste(id, { min: 1 }) }), cartes: objet({ type: T('cartes'), cartes: liste(idPoints, { min: 1 }) })
  })
}, { titre: texte(), cache: booleen });
export const SECRET = objet({
  id: idPoints, nom: texte(), zone: id, carte: idPoints, signe: texte(), indice: texte(), trouve: texte(),
  geste: selonType({
    toucher: objet({ type: T('toucher'), n: entier(1, 12) }), attendre: objet({ type: T('attendre'), secondes: entier(5, 90) }), tourner: objet({ type: T('tourner'), n: entier(1, 7) }),
    apporter: objet({ type: T('apporter'), n: entier(1, 20) }, { objet: id }), revenir: objet({ type: T('revenir'), n: entier(2, 6) }),
    repondre: objet({ type: T('repondre'), questions: liste(objet({ texte: texte(), bonne: texte(), autres: liste(texte(), { min: 1, max: 3 }) }), { min: 1, max: 8 }) })
  }),
  recompenses: objet({}, { xp: entier(0), ble: entier(0), objets: liste(lot), titre: texte() })
}, { pres: id, couleurs: liste(couleur, { min: 1, max: 2 }), visible: condition, quand: condition, encore: texte() });
export const CURIOSITE = objet({ id, nom: texte(), texte: texte(), hauteur: nombre({ min: 0.6, max: 2.2 }) });
export const FAMILLE = objet({ id: idPoints, donjon: id, trouve: texte(), sort });
export const JOUR = objet({ jour: entier(1, 366), fete: texte(), texte: texte(), objet: id, n: entier(1, 20), bonus: objet({ type: parmi(['xp', 'ble', 'recolte', 'butin'], 'bonus'), pct: entier(1, 100) }) });
export const CLASSE = objet({ id: classe, nom: texte(), feminin: texte(), metier: texte(), role: texte(), jeu: texte(), mecanique: objet({ nom: texte(), texte: texte(), geste: texte() }), morphologie: texte(), couleur });
