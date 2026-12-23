// Un vrai combat, conduit comme le fera la scène : de quoi voir le HUD dans tous ses états (développement seulement).
import { combat } from '../src/combat';
import { verifierFin } from '../src/combat/chute';
import { E } from '../src/combat/interne';
import type { CarteCombat, EtatCombat } from '../src/combat/types';
import { D } from '../src/donnees';
import { jeu } from '../src/noyau/jeu';
import { systeme } from '../src/systeme';
import { ui } from '../src/ui';
import type { ActionsHudCombat, InfosCombat, Refus } from '../src/types/api';
import type { Case } from '../src/types/commun';

const T = 18, NB = [5, 6, 7, 8, 9, 10, 11, 12];
const salle = (): CarteCombat => ({
  nom: 'Salle d’essai', lignes: Array.from({ length: T }, (_, y) => Array.from({ length: T }, (__, x) => ([[4, 5], [13, 5], [8, 7], [4, 12]].some(k => k[0] === x && k[1] === y) ? '#' : '.')).join('')),
  departs: [{ artisans: NB.map(x => [x, 11] as Case), monstres: [[8, 8], [9, 8], [7, 9], [10, 7], [6, 8], [11, 8], [5, 7], [12, 7]] }]
});
export interface Reglages { monstres: number; boss: string | null; zone: string; minuteur: boolean; commande: string | null }

export function preparer(o: Reglages): EtatCombat {
  const tous = systeme.brigade(jeu.compte), boss = o.boss ? D.boss(o.boss) : null, niveau = Math.max(1, tous[0]!.niveau);
  const fiches = D.tout.monstres.filter(m => m.zone === o.zone && !('rare' in m && m.rare)), i = (k: number) => fiches[k % Math.max(1, fiches.length)]!;
  const etat = combat.creerCombat({
    carte: salle(), graine: 7, ...(boss ? { boss: boss.mecanique } : {}), artisans: tous.map(a => systeme.preparerCombat(a, 'joueur')),
    monstres: boss ? combat.groupeBoss(boss, tous.length) : Array.from({ length: o.monstres }, (_, k) => combat.instancierMonstre(i(k), niveau, `m${k + 1}`)),
    options: { minuteur: o.minuteur, donjon: !!boss, commande: 'auto' }
  });
  if (o.commande) { if (etat.commande && !etat.commande.proposees.includes(o.commande)) etat.commande.proposees[0] = o.commande; combat.choisirCommande(etat, o.commande); }
  return etat;
}

/** La scène de remplacement : les gestes du HUD agissent vraiment sur l'état, sans animation. */
export function conduire(etat: EtatCombat): { infos: InfosCombat; maj(): void; apercuSort(id: string): void; apercuMarche(): void } {
  const infos: InfosCombat = { moi: null, choisi: null, apercu: null, message: '', occupe: false, temps: etat.minuteur.actif ? { reste: 32, total: 45 } : null, regarde: null, accelere: false };
  let vise: Case | null = null;
  const actif = () => combat.trouver(etat, combat.actif(etat) ?? ''), ok = (r: { ok: boolean } | Refus) => { if (!r.ok) infos.message = (r as Refus).raison; else infos.message = ''; };
  const maj = () => {
    const a = etat.phase === 'combat' ? actif() : null;
    infos.moi = a?.genre === 'artisan' && a.controle === 'joueur' ? a.id : null;
    if (etat.phase === 'combat') infos.temps = etat.minuteur.actif && infos.moi ? infos.temps ?? { reste: 45, total: 45 } : null;
    ui.majCombat(etat, infos);
  };
  const vider = () => { infos.choisi = null; infos.apercu = null; vise = null; };
  const autres = () => { for (let n = 0; n < 60 && etat.phase === 'combat' && !(actif()?.genre === 'artisan' && actif()?.controle === 'joueur'); n++) combat.iaJoue(etat, actif()!.id); };
  const conduite = {
    infos, maj,
    apercuSort(id: string) {
      const moi = combat.actif(etat)!, vis = combat.casesVisables(etat, moi, id).cases.filter(c => c.visable);
      let meilleur: InfosCombat['apercu'] = null, n = -1;
      for (const c of vis) { const a = combat.apercuSort(etat, moi, id, c.case); if (a.ok && a.cibles.length > n) { n = a.cibles.length; meilleur = a; vise = c.case; } }
      infos.apercu = meilleur;
    },
    apercuMarche() { const l = combat.deplacementsPossibles(etat, combat.actif(etat)!); infos.apercu = l.sort((a, b) => b.perte.cm - a.perte.cm || b.cout - a.cout)[0] ?? null; }
  };
  const actions: ActionsHudCombat = {
    choisirSort(id) { if (infos.choisi === id) vider(); else { vider(); infos.choisi = id; conduite.apercuSort(id); } maj(); },
    valider() {
      const a = infos.apercu, moi = combat.actif(etat)!;
      if (a && 'sortId' in a) ok(combat.lancer(etat, moi, a.sortId, vise!)); else if (a) ok(combat.deplacer(etat, moi, a.case));
      vider(); maj();
    },
    annuler() { vider(); infos.message = ''; maj(); },
    finDuTour() { combat.finDuTour(etat, combat.actif(etat)!); vider(); autres(); maj(); },
    objet(ref) { ok(combat.utiliserObjet(etat, combat.actif(etat)!, ref)); maj(); },
    actionBoss(id) { ok(combat.actionBoss(etat, combat.actif(etat)!, id)); maj(); },
    accelerer(v) { infos.accelere = v; maj(); },
    choisirCommande(id) { ok(combat.choisirCommande(etat, id)); maj(); },
    bonusCommande(id, quoi) { ok(combat.choisirBonusCommande(etat, id, quoi)); maj(); },
    envoyer() { ok(combat.commencer(etat)); autres(); maj(); },
    abandonner() { ui.hudCombat(null); },
    confierAIA(id, oui) { combat.trouver(etat, id)!.controle = oui ? 'ia' : 'joueur'; maj(); },
    regarder(id) { infos.regarde = id; maj(); }
  };
  ui.hudCombat(etat, actions);
  if (etat.phase === 'combat') autres();
  maj();
  return conduite;
}

/** La fin du service : tout un camp tombe d'un coup, et le compte est réglé comme en vrai. Le reste (niveau, quête, succès) vient de l'adresse. */
export function servir(etat: EtatCombat, q: URLSearchParams): void {
  const camp = q.has('ratee') ? 'artisans' : 'monstres', l = etat.combattants.filter(c => c.camp === camp && c.genre !== 'ustensile');
  document.querySelector<HTMLElement>('[data-cle="envoyer"]')?.click();
  if (q.has('abandon')) combat.abandonner(etat, etat.combattants.find(c => c.genre === 'artisan')!.id);
  else { for (const c of l) { c.vivant = false; c.victuailles = 0; } verifierFin(E(etat), []); }
  etat.manche = 6; etat.resultat!.manche = 6;
  if (q.has('commandeRatee') && etat.resultat!.addition.commande) Object.assign(etat.resultat!.addition.commande, { respectee: false, appliquee: false, raison: 'Mie-Laine a fini son tour au contact.' });
  const r = systeme.finDeCombat(jeu.compte, etat, { carteId: jeu.artisan.position.carte, arrivage: 0, bonusCommande: {} });
  if (q.has('fete')) Object.assign(r, { zoneLiberee: 'pres-sales', succes: D.tout.succes.slice(0, 2), bestiaire: [...new Set(etat.combattants.flatMap(c => (c.monstre ? [c.monstre] : [])))].slice(0, 3) });
  void ui.addition(r, etat).then(() => { (window as unknown as Record<string, unknown>).reponse = 'rangée'; ui.hudCombat(null); });
}
