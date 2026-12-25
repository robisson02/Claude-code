// La feuille « Plus » : tout ce qui n'a pas sa place dans la barre du bas. Une tuile par panneau, avec sa nouvelle du jour.
import { definirPanneau, ouvrirPanneau, panneauExiste } from '../panneaux';
import { h } from '../dom';
import { fr } from '../composants';
import { iconeDecor, iconeUi } from '../../rendu/icones';
import { demander, portrait } from '../panneaux/monde/commun';
import { nombre, pluriel } from '../../noyau/textes';
import { jeu } from '../../noyau/jeu';
import { systeme } from '../../systeme';
import type { Demande } from '../../types/api';
import type { Artisan, Compte } from '../../types/etat';

interface Tuile { nom: string; titre: string; /** Une icône de l'interface, le portrait d'un monstre, ou un décor. */ icone: string | { monstre: string } | { decor: string }; /** Ce qu'elle demande aux scènes, au lieu d'ouvrir le panneau de son nom. */ demande?: Demande; detail(c: Compte, a: Artisan): string; vif?(c: Compte, a: Artisan): boolean; si?(c: Compte): boolean }
const vendues = (c: Compte): number => c.monde.comptoir.annonces.filter(a => a.vendu !== undefined).length;
const TUILES: Tuile[] = [
  { nom: 'commande', titre: 'Commande du jour', icone: 'menu-calendrier', detail: c => (systeme.commandeDuJour(c).faite ? 'Livrée, à demain !' : `À livrer : ${systeme.commandeDuJour(c).objet.nom}`), vif: c => !systeme.commandeDuJour(c).faite },
  { nom: 'metiers', titre: 'Métiers', icone: 'menu-metiers', detail: (_, a) => { const l = Object.values(a.metiers); return l.length ? `Meilleur : niveau ${Math.max(...l.map(m => m!.niveau))}` : 'Récolter, fabriquer'; } },
  { nom: 'brigade', titre: 'Brigade', icone: 'menu-brigade', detail: c => pluriel(c.brigade.length, 'artisan') },
  { nom: 'comptoir', titre: 'Comptoir', icone: 'menu-comptoir', detail: c => (vendues(c) ? `${pluriel(vendues(c), 'vente')} à encaisser` : 'Vendre aux autres'), vif: c => vendues(c) > 0, si: c => c.monde.cartesVues.some(k => k.startsWith('grand-etal.')) },
  { nom: 'bestiaire', titre: 'Bestiaire', icone: 'menu-bestiaire', detail: () => 'Qui craint quoi' },
  { nom: 'succes', titre: 'Succès', icone: 'menu-succes', detail: c => { const { points, total } = systeme.pointsDeSucces(c); return `${nombre(points)} points sur ${nombre(total)}`; } },
  { nom: 'chez-soi', titre: 'Arrière-boutique', icone: { decor: 'porte-salle' }, demande: { quoi: 'chez-soi' }, detail: c => (systeme.chezSoi(c)?.dedans ? 'Ressortir où tu étais' : 'Rentrer chez toi'), vif: c => !c.compteurs['chez-soi'], si: c => !!systeme.chezSoi(c) },
  { nom: 'concours', titre: 'Concours', icone: 'ui-epee', detail: c => `Cote ${nombre(c.monde.concours.cote)}` },
  { nom: 'service', titre: 'Service sans fin', icone: 'ui-sablier', detail: c => (c.monde.serviceSansFin.meilleurEtage ? `Record : étage ${c.monde.serviceSansFin.meilleurEtage}` : 'Jusqu’où tiendras-tu ?') },
  { nom: 'chasse', titre: 'Tresses d’or', icone: { monstre: 'malle-honnete' }, detail: c => { const i = systeme.indice(c); return i ? `Indice ${i.trouves + 1} sur ${i.total}` : systeme.chasse(c) ? 'La malle t’attend !' : 'Prendre une piste'; }, vif: c => !!systeme.chasse(c)?.malle, si: c => !!c.compteurs['pnj:ella-trouve'] || !!systeme.chasse(c) },
  { nom: 'primes', titre: 'Mises à prix', icone: { monstre: 'mouton-a-cinq-pattes' }, detail: c => { const l = systeme.primes(c)?.avis ?? []; return systeme.affichesNeuves(c) ? 'De nouvelles affiches' : `${l.filter(a => a.fait).length} sur ${l.length} réglées`; }, vif: c => systeme.affichesNeuves(c), si: c => !!c.compteurs['pnj:brigadier-chef'] },
  { nom: 'nid', titre: 'Le nid', icone: { monstre: 'moineau-prix' }, detail: c => { const n = systeme.implantation(c)!; return n.fini ? 'Il est fini, on t’attend !' : `${pluriel(n.nid, 'brindille')} sur ${n.plein}`; }, vif: c => !!systeme.implantation(c)?.fini, si: c => !!systeme.implantation(c) },
  { nom: 'lexique', titre: 'Lexique', icone: 'menu-aide', detail: () => 'Tous les mots du jeu' },
  { nom: 'reglages', titre: 'Réglages', icone: 'menu-reglages', detail: () => 'Son, vitesse, sauvegarde' }
];
const montrable = (t: Tuile, c: Compte): boolean => (!!t.demande || panneauExiste(t.nom)) && (t.si?.(c) ?? true);
export const nouvelles = (c: Compte, a: Artisan): number => TUILES.filter(t => montrable(t, c) && t.vif?.(c, a)).length;

definirPanneau({
  nom: 'plus', titre: 'Et aussi…', icone: 'menu-plus', forme: 'feuille',
  rendre(c) {
    const { compte, artisan } = jeu;
    c.corps.append(h('div.tuiles', null, TUILES.filter(t => montrable(t, compte)).map(t => h('button.tuile', {
      type: 'button', data: { cle: `tuile-${t.nom}` }, onclick: () => { c.fermer(); if (t.demande) demander(t.demande); else void ouvrirPanneau(t.nom); }
    }, h('span.tuile__icone', null, typeof t.icone === 'string' ? iconeUi(t.icone, 42) : 'decor' in t.icone ? iconeDecor(t.icone.decor, 42) : portrait(t.icone.monstre, 44)), h('strong', null, t.titre), h('small', null, fr(t.detail(compte, artisan))), t.vif?.(compte, artisan) ? h('span.tuile__neuf', { 'aria-label': 'du nouveau' }) : null))));
  }
});
