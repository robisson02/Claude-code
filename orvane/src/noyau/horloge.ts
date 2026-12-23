// Le temps du jeu : une journée dure 24 minutes réelles (1 440 secondes de jeu). Il n'avance que quand on joue.
export const JOURNEE = 1440;

export const horloge = {
  /** Secondes de jeu entre deux appels, plafonnées (retour d'arrière-plan). */
  delta(dernier: number, maintenant: number, plafond = 5): number {
    return Math.min(plafond, Math.max(0, (maintenant - dernier) / 1000));
  },
  heure(temps: number): number { return ((temps % JOURNEE) / JOURNEE) * 24; },
  moment(temps: number): 'aube' | 'jour' | 'soir' | 'nuit' {
    const h = horloge.heure(temps);
    if (h >= 5 && h < 8) return 'aube';
    if (h >= 8 && h < 18) return 'jour';
    if (h >= 18 && h < 21) return 'soir';
    return 'nuit';
  },
  jour(temps: number): number { return Math.floor(temps / JOURNEE) + 1; },
  /** Jour réel de l'année (1 à 366), pour la Commande du jour. */
  jourReel(d = new Date()): number {
    const debut = new Date(d.getFullYear(), 0, 0);
    return Math.floor((d.getTime() - debut.getTime() - (d.getTimezoneOffset() - debut.getTimezoneOffset()) * 60000) / 86400000);
  }
};
