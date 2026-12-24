// Tout ce qui arrive dans le jeu passe ici : compteurs, bestiaire, quêtes, succès.
import { D } from '../donnees';
import type { EvenementJeu } from '../types/api';
import type { Artisan, Compte, InstanceObjet } from '../types/etat';
import { brigade } from './compte';
import { suivreLeNid } from './implantation';
import { mettreAuSac } from './objets';
import { compteDe, entier } from './outils';
import { avancerQuetes } from './quetes';
import { changement, grouper, queteChangee } from './signaux';
import { verifierSucces } from './succes';

export function compterFois(compte: Compte, compteur: string, n = 1): void {
  const plus = entier(n, 0);
  if (compteur && plus) compte.compteurs[compteur] = entier(compte.compteurs[compteur], 0) + plus;
}
/** Un monstre rencontré : sa fiche s'ouvre au bestiaire. Vrai la première fois. */
export function rencontrer(compte: Compte, monstre: string): boolean {
  if (!D.existe('monstre', monstre) || compte.bestiaire[monstre]?.vu) return false;
  compte.bestiaire[monstre] = { vu: true, vaincus: entier(compte.bestiaire[monstre]?.vaincus, 0) };
  return true;
}

/** Les compteurs des succès : leur liste fait foi pour le contenu. */
function compter(compte: Compte, e: EvenementJeu): void {
  const plus = (compteur: string, n?: number) => compterFois(compte, compteur, n);
  switch (e.type) {
    case 'monstre-vaincu': {
      const n = entier(e.n, 0);
      if (!D.existe('monstre', e.monstre) || !n) return;
      const def = D.monstre(e.monstre);
      rencontrer(compte, e.monstre);
      compte.bestiaire[e.monstre]!.vaincus += n;
      plus('monstres-vaincus', n); plus(`famille:${def.famille}`, n);
      if (def.rare) plus('monstres-rares', n);
      return;
    }
    case 'groupe-vaincu': plus('groupes-vaincus'); return;
    case 'boss-vaincu': plus('boss-vaincus'); plus(`boss:${e.boss}`); return;
    case 'donjon-fini': plus('donjons-finis'); plus(`donjon:${e.donjon}`); if (e.difficulte > 0) plus('donjons-du-soir'); return;
    case 'objet-obtenu': if (D.existe('objet', e.objet)) compte.objetsVus[e.objet] = true; return;
    case 'recolte': plus('recoltes', e.n); plus(`recoltes:${e.metier}`, e.n); return;
    case 'fabrication': plus('fabrications', e.n); plus(`fabrications:${e.metier}`, e.n); return;
    case 'carte-visitee':
      if (D.existe('carte', e.carte) && !compte.monde.cartesVues.includes(e.carte)) { compte.monde.cartesVues.push(e.carte); plus('cartes-visitees'); }
      return;
    case 'pnj-parle': if (!compte.compteurs[`pnj:${e.pnj}`]) { plus(`pnj:${e.pnj}`); plus('pnj-rencontres'); } return;
    case 'voyage': plus('voyages'); plus(`voyages:${e.moyen}`); return;
    case 'commande-reussie': plus('commandes-reussies'); plus(`commandes-reussies:${e.commande}`); return;
    case 'defi': plus('defis'); return;
    case 'vente': plus('ventes'); plus('ble-gagne', e.ble); return;
    case 'duel-gagne': plus('duels-gagnes'); plus(`duel:${e.pnj}`); return;
    case 'geste': plus(`gestes:${e.classe}`, e.n); return;
    case 'compteur': plus(e.compteur, e.n); return;
    // Équipement, niveaux et métiers se lisent directement sur l'artisan.
    default: return;
  }
}

/** Un événement pour ces artisans-là : compté une fois pour le compte, puis dans les quêtes de chacun. Renvoie les quêtes modifiées. */
export function signalerPour(compte: Compte, artisans: readonly Artisan[], evenement: EvenementJeu): string[] {
  return grouper('evenement', () => {
    compter(compte, evenement);
    suivreLeNid(compte, evenement);
    changement('evenement');
    const quetes = new Set<string>();
    for (const a of artisans) for (const id of avancerQuetes(compte, a, evenement)) quetes.add(id);
    for (const id of quetes) queteChangee(id);
    verifierSucces(compte);
    return [...quetes];
  });
}
/** Ce que l'artisan qui mène fait lui-même ; le reste (combats, cartes, voyages, rencontres) vaut pour toute la brigade. */
const PERSONNELS: readonly EvenementJeu['type'][] = ['objet-obtenu', 'recolte', 'fabrication', 'equipement', 'niveau', 'metier', 'vente'];
export function signaler(compte: Compte, evenement: EvenementJeu): string[] {
  const tous = brigade(compte);
  return signalerPour(compte, PERSONNELS.includes(evenement.type) ? tous.slice(0, 1) : tous, evenement);
}

/** Met des objets au sac et le fait savoir (quêtes, collections). Renvoie ceux qui existent ; `quetes` reçoit les quêtes que cela fait avancer. */
export function recevoir(compte: Compte, artisan: Artisan, objets: readonly InstanceObjet[], quetes?: Set<string>): InstanceObjet[] {
  return grouper('objet', () => {
    const recus = objets.filter(o => mettreAuSac(compte, artisan, o));
    for (const o of recus) {
      changement('objet', artisan);
      for (const q of signalerPour(compte, [artisan], { type: 'objet-obtenu', objet: o.ref, n: o.n })) quetes?.add(q);
    }
    return recus;
  });
}
export function ajouterObjet(artisan: Artisan, inst: InstanceObjet): void {
  const compte = compteDe(artisan);
  if (compte) recevoir(compte, artisan, [inst]);
  else if (mettreAuSac(null, artisan, inst)) changement('objet', artisan);
}
