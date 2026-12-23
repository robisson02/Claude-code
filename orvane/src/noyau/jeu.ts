// L'état courant du jeu : le compte chargé, la sauvegarde automatique, les signaux de changement.
import { bus } from './bus';
import { stockage } from './stockage';
import { systeme } from '../systeme';
import type { Artisan, Compte } from '../types/etat';

let compte: Compte | null = null;
let minuterie: ReturnType<typeof setTimeout> | null = null;
let sauvegardeActive = true;

export const jeu = {
  get compte(): Compte { if (!compte) throw new Error('Aucun compte chargé'); return compte; },
  get charge(): boolean { return compte !== null; },
  get artisan(): Artisan { return systeme.artisanActif(jeu.compte); },
  /** Charge la sauvegarde (ou en crée une). Renvoie les réparations faites. */
  charger(): string[] {
    // Dans l'ordre : la sauvegarde, sa copie de secours, ce qu'on peut relire d'un texte abîmé, l'artisan du premier prototype.
    const json = stockage.lire('compte') ?? stockage.texte('compte');
    const r = (json ? systeme.chargerCompte(json) : systeme.importerAncien()) ?? { compte: systeme.nouveauCompte(), reparations: [] };
    compte = r.compte;
    return r.reparations;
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
    return compte ? stockage.ecrire('compte', compte) : false;
  },
  /** Pour les essais : ne pas écrire de sauvegarde. */
  sansSauvegarde(): void { sauvegardeActive = false; }
};

if (typeof window !== 'undefined') {
  addEventListener('pagehide', () => jeu.sauver());
  document.addEventListener('visibilitychange', () => { if (document.hidden) jeu.sauver(); });
}
