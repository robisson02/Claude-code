// La Commande du jour : l'éphéméride des 366 fêtes gourmandes, une livraison par jour, et un bonus jusqu'à minuit.
import { systeme } from '../../systeme';
import { son } from '../../audio';
import { horloge } from '../../noyau/horloge';
import { jeu } from '../../noyau/jeu';
import { nombre } from '../../noyau/textes';
import { iconeUi } from '../../rendu/icones';
import { COMMANDE_DU_JOUR } from '../../systeme/constantes';
import { xpCombat } from '../../systeme/courbes';
import { xpRecue } from '../../systeme/niveaux';
import type { JourCalendrier } from '../../types/contenu';
import { message } from '../base/messages';
import { bouton, boutonRond, caseObjet, jauge, ligne, titreSection, vide } from '../composants';
import { h } from '../dom';
import { definirPanneau, ouvrirPanneau } from '../panneaux';
import { ouTrouver } from './artisan/objets';
import { fr, reussi, voirObjet } from './monde/commun';

type Bonus = JourCalendrier['bonus'];
const BONUS: Record<Bonus['type'], [icone: string, quoi: string, detail: string]> = {
  xp: ['ui-xp', 'd’XP', 'à chaque combat et à chaque quête'], ble: ['ui-ble', 'de Blé', 'à la fin des combats et des quêtes'],
  recolte: ['menu-metiers', 'de récolte', 'sur tout ce que tu cueilles'], butin: ['menu-coffre', 'de butin', 'pour trouver des objets sur les monstres']
};
const mot = (b: Bonus): string => `+${b.pct} % ${BONUS[b.type][1]}`;
const mois = (d: Date): string => d.toLocaleDateString('fr-FR', { month: 'long' });
const jourEtMois = (d: Date): string => `${d.getDate() === 1 ? '1er' : d.getDate()} ${mois(d)}`;
/** Temps qui reste avant minuit, à la louche. */
function avantMinuit(d: Date): string {
  const minutes = 1440 - d.getHours() * 60 - d.getMinutes(), heures = Math.floor(minutes / 60);
  return heures ? `encore ${heures} h ${minutes % 60 ? String(minutes % 60).padStart(2, '0') : ''}`.trim() : `encore ${minutes} min`;
}

definirPanneau({
  nom: 'commande', titre: 'La Commande du jour', icone: 'menu-calendrier',
  rendre(c) {
    if (!jeu.charge || !jeu.compte.artisans.length) { c.corps.append(vide('Le livreur attend que quelqu’un ouvre la boutique.', 'menu-calendrier')); return; }
    const compte = jeu.compte, moi = jeu.artisan, ce = new Date(), k = systeme.commandeDuJour(compte, ce);
    const livreur = systeme.brigade(compte).find(a => systeme.compter(a, k.objet.id) >= k.n) ?? moi, ai = Math.min(k.n, systeme.compter(livreur, k.objet.id)), pret = ai >= k.n;

    // L'éphéméride
    const feuillet = h('div.ephemeride', null, h('div.ephemeride__tete', null, h('i'), h('span', null, mois(ce)), h('i')), h('div.ephemeride__jour', null, h('b', null, ce.getDate()), h('span', null, ce.toLocaleDateString('fr-FR', { weekday: 'long' }))),
      h('h3', null, fr(k.fete)), h('p', null, fr(k.texte)), k.faite ? h('span.ephemeride__livree', null, 'Livrée') : null);

    // Ce qu'on demande, ce qu'on reçoit
    const pistes = pret || k.faite ? [] : ouTrouver(compte, moi, k.objet.id).slice(0, 4);
    const demande = h('section', null, titreSection(k.faite ? 'C’est livré, merci' : 'On te demande'), h('div.demande', null, caseObjet(k.objet, { n: k.n, taille: 74, clic: () => voirObjet(k.objet.id) }),
      h('div', null, h('strong', null, `${k.n} × ${fr(k.objet.nom)}`), k.faite ? h('p', null, 'Une autre commande arrive demain matin.') : [jauge(ai, k.n, { genre: 'quete' }), h('p', null, pret ? (livreur === moi ? 'Tout est dans ton sac.' : `Tout est dans le sac de ${livreur.nom}.`) : `Il t’en manque ${k.n - ai}.`)])),
      pistes.length ? h('details.ou', null, h('summary', null, iconeUi('menu-oeil', 26), 'Où en trouver ?'), h('div.pistes', null, pistes.map(p => ligne({ icone: p.icone, titre: p.titre, detail: p.detail, ...(p.panneau ? { clic: () => void ouvrirPanneau(p.panneau!, p.props) } : {}) })))) : null);
    const [icone, , detail] = BONUS[k.bonus.type];
    const recu = h('section', null, titreSection(k.faite ? 'Ton bonus' : 'En échange'), k.faite ? null : h('div.recompenses__nombres', null, h('span', null, iconeUi('ui-ble', 26), h('b', null, nombre(k.ble)), ' Blé'),
      moi.niveau < 200 ? h('span', null, iconeUi('ui-xp', 26), h('b', null, nombre(xpRecue(compte, COMMANDE_DU_JOUR.combats * xpCombat(moi.niveau)))), ' XP') : null),
      h('div.bonus-jour', { class: k.faite ? 'bonus-jour--actif' : '' }, iconeUi(icone, 46), h('p', null, h('strong', null, mot(k.bonus)), h('span', null, `${detail}, pour tous tes artisans`), h('small', null, k.faite ? `Actif jusqu’à minuit, ${avantMinuit(ce)}.` : 'De la livraison jusqu’à minuit.'))));

    // Le calendrier : un mois à la fois
    const e = c.etat as { mois?: number; choisi?: number }, m = e.mois ?? ce.getMonth(), an = ce.getFullYear(), premier = new Date(an, m, 1), jours = new Date(an, m + 1, 0).getDate(), choisi = Math.min(jours, e.choisi ?? (m === ce.getMonth() ? ce.getDate() : 1));
    const tourner = (n: number) => { son.jouer('page'); e.mois = (m + n + 12) % 12; delete e.choisi; c.rafraichir(); };
    const grille = h('div.mois', { role: 'group', 'aria-label': mois(premier) }, ['lun.', 'mar.', 'mer.', 'jeu.', 'ven.', 'sam.', 'dim.'].map(j => h('span.mois__nom', { 'aria-hidden': 'true' }, j)), Array.from({ length: jours }, (_, i) => {
      const d = new Date(an, m, i + 1), f = systeme.ficheDuJour(d), livre = systeme.commandeDuJour(compte, d).faite, auj = horloge.jourReel(d) === horloge.jourReel(ce);
      return h('button.mois__jour', { type: 'button', class: `${auj ? 'mois__jour--auj ' : ''}${livre ? 'mois__jour--livre' : ''}`, 'aria-pressed': String(i + 1 === choisi), 'aria-label': `${jourEtMois(d)} : ${f.fete}, ${mot(f.bonus)}${livre ? ', livrée' : ''}${auj ? ', aujourd’hui' : ''}`, data: { cle: `jour-${i + 1}` },
        ...(i ? {} : { style: { 'grid-column': (d.getDay() + 6) % 7 + 1 } }), onclick: () => { e.choisi = i + 1; c.rafraichir(); } }, h('b', null, i + 1), iconeUi(livre ? 'menu-valider' : BONUS[f.bonus.type][0], 20));
    }));
    const vu = new Date(an, m, choisi), f = systeme.commandeDuJour(compte, vu);
    const calendrier = h('section', null, titreSection('Les fêtes gourmandes'), h('div.page__tete', null, boutonRond('menu-retour', 'Mois précédent', () => tourner(-1), { taille: 48, cle: 'avant' }), h('div', null, h('h3.mois__titre', null, mois(premier))), boutonRond('menu-retour', 'Mois suivant', () => tourner(1), { taille: 48, cle: 'apres' })),
      grille, h('div.fete', { 'aria-live': 'polite' }, caseObjet(f.objet, { n: f.n, taille: 56, clic: () => voirObjet(f.objet.id) }), h('div', null, h('small', null, jourEtMois(vu)), h('strong', null, fr(f.fete)), h('p', null, fr(f.texte)), h('p.fete__bonus', null, iconeUi(BONUS[f.bonus.type][0], 22), mot(f.bonus)))));

    c.corps.append(feuillet, demande, recu, calendrier);
    if (!k.faite) c.pied.append(bouton(pret ? 'Livrer la commande' : `${ai} sur ${k.n} dans ton sac`, { genre: pret ? 'principal' : 'ardoise', icone: pret ? 'menu-sac' : '', large: true, cle: 'livrer', ...(pret ? {} : { desactive: true, raison: `Il te manque ${k.n - ai} × ${fr(k.objet.nom)}.` }), clic: () => {
      const r = systeme.livrerCommande(compte, livreur, ce);
      if (reussi(r)) son.jouer('tampon'), message(`Commande livrée ! ${nombre(r.ble ?? 0)} Blé, et ${mot(k.bonus)} jusqu’à minuit.`, 'succes');
    } }));
    // À minuit, on tourne la page.
    const minuit = setTimeout(c.rafraichir, new Date(an, ce.getMonth(), ce.getDate() + 1).getTime() - ce.getTime() + 1000);
    c.quitter(() => clearTimeout(minuit));
  }
});
