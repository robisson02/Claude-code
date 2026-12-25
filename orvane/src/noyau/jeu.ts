// L'état courant du jeu : le compte chargé, la sauvegarde automatique, les signaux de changement.
import { bus } from './bus';
import { stockage } from './stockage';
import { systeme } from '../systeme';
import type { Artisan, Compte } from '../types/etat';

let compte: Compte | null = null;
let minuterie: ReturnType<typeof setTimeout> | null = null;
let sauvegardeActive = true;
/** L'appareil refuse d'enregistrer : on le dit la première fois, puis on le rappelle tant que ça dure. */
const RAPPEL = 10 * 60_000;
let refuseDepuis = 0, dernierRappel = 0;
function prevenir(ecrite: boolean): void {
  const t = Date.now(), premiere = !refuseDepuis;
  if (ecrite) { refuseDepuis = 0; return; }
  refuseDepuis ||= t;
  if (!premiere && t - dernierRappel < RAPPEL) return;
  dernierRappel = t;
  bus.emettre('sauvegarde:refusee', { premiere });
}

export const jeu = {
  get compte(): Compte { if (!compte) throw new Error('Aucun compte chargé'); return compte; },
  get charge(): boolean { return compte !== null; },
  get artisan(): Artisan { return systeme.artisanActif(jeu.compte); },
  /** Faux quand l'appareil a refusé la dernière sauvegarde : la partie ne tient qu'en mémoire. */
  get enregistre(): boolean { return !refuseDepuis; },
  /** Charge la sauvegarde (ou en crée une). Renvoie les réparations faites. */
  charger(): string[] {
    // Dans l'ordre : la sauvegarde, sa copie de secours, ce qu'on peut relire d'un texte abîmé, l'artisan du premier prototype.
    const lu = stockage.lire('compte'), json = lu ?? stockage.texte('compte');
    let r = (json ? systeme.chargerCompte(json) : systeme.importerAncien()) ?? { compte: systeme.nouveauCompte(), reparations: [] }, relais = !!lu && stockage.abimee('compte');
    // On ne congédie jamais son dernier artisan : une partie sans personne a perdu sa liste, et la copie de secours la retrouve
    const copie = r.compte.artisans.length ? null : stockage.secours('compte');
    if (copie) try { const s = systeme.chargerCompte(copie); if (s.compte.artisans.length) { r = s; relais = true; } } catch { /* la copie ne vaut pas mieux */ }
    compte = r.compte;
    return relais && compte.artisans.length ? ['Ta sauvegarde était abîmée. Sa copie de secours a pris le relais : tu repars d’un peu plus tôt.', ...r.reparations] : r.reparations;
  },
  installer(c: Compte): void { compte = c; bus.emettre('compte:change', { raison: 'installation' }); },
  /** À appeler après toute modification : prévient l'interface et sauve bientôt. */
  changement(raison: string): void {
    bus.emettre('compte:change', { raison });
    if (!sauvegardeActive || minuterie) return;
    minuterie = setTimeout(() => { minuterie = null; jeu.sauver(); }, 1500);
  },
  sauver(): boolean {
    if (minuterie) { clearTimeout(minuterie); minuterie = null; }
    if (!compte) return false;
    const ecrite = stockage.ecrire('compte', compte);
    prevenir(ecrite);
    return ecrite;
  },
  /** Pour les essais : ne pas écrire de sauvegarde. */
  sansSauvegarde(): void { sauvegardeActive = false; }
};

// En quittant la page, ou en la laissant de côté : tout de suite, sans attendre la minuterie.
if (typeof window !== 'undefined') {
  const partir = () => { if (sauvegardeActive) jeu.sauver(); };
  addEventListener('pagehide', partir);
  document.addEventListener('visibilitychange', () => { if (document.hidden) partir(); });
}
