// L'interface du jeu (contrat ModuleUI) : les couches de l'écran, les panneaux, les HUD, les messages et les conversations.
import './styles.css';
import './styles/base.css';
import { son } from '../audio';
import type { ModuleUI } from '../types/api';
import { bus } from '../noyau/bus';
import { jeu } from '../noyau/jeu';
import { pluriel } from '../noyau/textes';
import { D } from '../donnees';
import { fermerPanneau, garderPanneaux, ouvrirPanneau, panneauOuvert, retourPanneau } from './panneaux';
import { ecouterTouchers } from './bruits';
import { fr } from './composants';
import { h } from './dom';
import { installerCouches } from './base/couches';
import { suivreReglages } from './base/mouvement';
export { retenirAnnonces } from './base/annonces';
export { entete, zoneLibre } from './base/couches';
export { montrerRepere, suivreRepere } from './hud/boussole';
import { message } from './base/messages';
import { annonce, annoncesDites, arrivee } from './base/annonces';
import { annoncerBoite, boiteOuverte, choisir, confirmer, fermerBoite, montrerCuriosite } from './base/boites';
import { fermerBulle } from './base/bulles';
import { chargement } from './base/chargement';
import { dialogue, dialogueOuvert, quitterDialogue } from './base/dialogue';
import { addition, additionOuverte, fermerAddition } from './hud/addition';
import { annulerGeste, hudCombat, majCombat } from './hud/combat';
import { journal } from './hud/journal';
import { hudExploration, majHud } from './hud/exploration';
import { cadeaux } from './panneaux/monde/quete';

// Chaque panneau est un fichier qui s'inscrit lui-même (definirPanneau).
import.meta.glob('./panneaux/*.ts', { eager: true });

/** Ce qui se consulte en plein combat ou devant l'addition. Le reste ferait voyager la brigade ou viderait son sac au mauvais moment. */
const EN_SERVICE = new Set(['fiche-monstre', 'fiche-sort', 'fiche-objet', 'bestiaire', 'journal', 'lexique', 'reglages', 'titre', 'creation']);
const occupe = (): string | null => (additionOuverte() ? 'Règle d’abord l’addition.' : document.documentElement.classList.contains('en-combat') ? 'Finis d’abord ton service.' : null);

/** Les grands moments s'annoncent d'eux-mêmes : personne n'a besoin de les demander. */
function ecouter(): void {
  bus.sur('message', m => message(m.texte, m.genre));
  bus.sur('sauvegarde:refusee', s => void sansSauvegarde(s.premiere));
  bus.sur('sauvegarde:ailleurs', () => void partieAilleurs());
  bus.sur('niveau:gagne', n => {
    const a = jeu.compte.artisans.find(x => x.id === n.id), sorts = n.sorts.length ? ` et ${n.sorts.length > 1 ? `${n.sorts.length} nouveaux sorts` : `le sort « ${n.sorts[0]!.nom} »`}` : '';
    annonce(`Niveau ${n.niveau} !`, `${a?.nom ?? 'Ton artisan'} gagne ${pluriel(n.points, 'point')} à placer${sorts}`, 'niveau', 'niveau');
  });
  bus.sur('succes:obtenu', s => annonce(s.succes.nom, 'Succès obtenu', 'succes', 'succes'));
  bus.sur('zone:liberee', z => { if (D.existe('zone', z.zone)) annonce('Zone libérée !', D.zone(z.zone).nom, 'zone', 'zone-liberee'); });
  // Une même action peut finir une quête et en ouvrir une autre : on n'entend que le plus beau.
  let entendu = -1;
  bus.sur('quete:pas', q => {
    if (entendu < 0) queueMicrotask(() => { const [bruit] = PAS[entendu]!; entendu = -1; if (bruit === 'valider' && document.documentElement.classList.contains('en-combat')) return; son.jouer(bruit); });
    entendu = Math.max(entendu, PAS.findIndex(([, pas]) => pas === q.pas));
  });
}
/** L'appareil refuse d'enregistrer : la partie ne tient qu'en mémoire, et le joueur doit le savoir avant de fermer le jeu. */
async function sansSauvegarde(premiere: boolean): Promise<void> {
  if (!premiere) return message('Ta partie ne s’enregistre toujours pas. Exporte-la dans les Réglages avant de fermer le jeu.', 'refus');
  const texte = 'Cet appareil refuse de la garder, souvent parce qu’il est plein ou en navigation privée. Exporte-la dans les Réglages, sinon tout sera perdu en fermant le jeu.';
  if (await confirmer(texte, { titre: 'Ta partie ne s’enregistre pas', oui: 'Exporter', non: 'Plus tard' })) void ouvrirPanneau('reglages');
}
/** La même partie est ouverte deux fois : cette fenêtre-ci est en retard, et n'a plus qu'à relire la sauvegarde. */
async function partieAilleurs(): Promise<void> {
  son.musique(null); son.ambiance(null);
  const texte = 'Ta partie vient d’être enregistrée dans une autre fenêtre du jeu. Celle-ci s’est arrêtée, pour ne rien effacer.';
  await choisir('Ta partie est ouverte ailleurs', [{ id: 'ici', texte: 'Reprendre ici', detail: 'Le jeu se rouvre, avec ta partie la plus récente.', icone: 'menu-retour' }], { texte, annuler: null });
  location.reload();
}
/** Le bruit de chaque pas d'une quête, du plus discret au plus beau. */
const PAS = [['valider', 'etape'], ['quete-acceptee', 'prise'], ['quete-finie', 'finie']] as const;

export const ui: ModuleUI = {
  monter(racine) { installerCouches(racine); ecouterTouchers(racine); suivreReglages(); ecouter(); garderPanneaux(nom => (EN_SERVICE.has(nom) ? null : occupe())); },
  // Une scène sait ce qu'elle fait : elle ouvre toujours.
  ouvrir: (nom, props) => ouvrirPanneau(nom, props, true),
  fermer: () => fermerPanneau(undefined, true),
  ouvert: () => (boiteOuverte() ? 'boite' : panneauOuvert() ?? (additionOuverte() ? 'addition' : dialogueOuvert() ? 'dialogue' : null)),
  retour: () => fermerBulle() || fermerBoite() || retourPanneau() || fermerAddition() || quitterDialogue() || annulerGeste(),
  hudExploration, majHud,
  hudCombat, majCombat,
  noterCombat: (e, etat, apres) => journal().noter(e, etat, apres),
  message, confirmer, choisir, dialogue, arrivee,
  annonce: (titre, sousTitre, genre) => annonce(titre, sousTitre, genre),
  lire: (titre, texte, bouton) => annoncerBoite(titre, h('p.boite__texte', null, fr(texte)), bouton),
  pays(zone, libre) {
    const z = D.zone(zone), texte = libre ? z.texteLiberee : z.texteArrivee;
    if (!texte) return Promise.resolve();
    if (libre) { annoncesDites(['zone']); son.jouer('zone-liberee'); }   // la boîte le dit déjà
    return annoncerBoite(z.nom, [h(`p.boite__sous${libre ? '.boite__sous--libre' : ''}`, null, libre ? 'Zone libérée !' : fr(z.sousTitre)), h('p.boite__texte', null, fr(texte))], libre ? 'Ça fait plaisir !' : 'En route !');
  },
  curiosite: montrerCuriosite,
  secret: (def, g) => annoncerBoite(def.nom, [
    h('p.boite__texte', null, fr(def.trouve)),
    cadeaux({ xp: g.xp, ble: g.ble, objets: g.objets.map(o => ({ objet: o.ref, n: o.n })), ...(g.titre ? { titre: g.titre } : {}) })
  ], 'Je prends !'),
  addition, chargement
};
