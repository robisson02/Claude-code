// Ce que le validateur a trouvé : des fautes (le jeu casserait ou tromperait le joueur) et des avertissements (à regarder).

export type Gravite = 'faute' | 'avertissement';

export const CODES = [
  'chargement', 'format', 'champ-manquant', 'champ-inconnu', 'id', 'id-double', 'reference', 'icone', 'dessin', 'apparence', 'budget', 'panoplie', 'niveau', 'prix', 'sort', 'monstre', 'boss', 'condition',
  'obtention', 'quete', 'dialogue', 'carte', 'zone-isolee', 'zone-absente', 'recette', 'calendrier', 'grimoire', 'courbes', 'typographie', 'accent', 'mot-interdit', 'longueur', 'comptes', 'secret'] as const;
export type Code = (typeof CODES)[number];

export interface Probleme {
  gravite: Gravite;
  code: Code;
  /** « pres-sales », « communs », « sorts »… : sert à grouper. */
  zone: string;
  /** Chemin relatif à donnees/. */
  fichier: string;
  /** L'entrée en cause et, si utile, le champ : « bouc-emissaire › sorts[1].cm ». */
  ou: string;
  message: string;
  /** Une phrase pour corriger. */
  correction: string;
}

export interface Lieu { zone: string; fichier: string; ou: string }

export class Rapport {
  readonly problemes: Probleme[] = [];

  signaler(gravite: Gravite, code: Code, lieu: Lieu, message: string, correction: string): void {
    this.problemes.push({ gravite, code, zone: lieu.zone, fichier: lieu.fichier, ou: lieu.ou, message, correction });
  }
  faute(code: Code, lieu: Lieu, message: string, correction: string): void { this.signaler('faute', code, lieu, message, correction); }
  avertir(code: Code, lieu: Lieu, message: string, correction: string): void { this.signaler('avertissement', code, lieu, message, correction); }

  get fautes(): Probleme[] { return this.problemes.filter(p => p.gravite === 'faute'); }
  get avertissements(): Probleme[] { return this.problemes.filter(p => p.gravite === 'avertissement'); }
}

/** L'identifiant le plus proche dans une liste, pour dire « voulais-tu écrire… ? ». Vide si rien ne ressemble. */
export function plusProche(mot: string, liste: Iterable<string>): string {
  let mieux = '', ecart = Math.max(2, Math.floor(mot.length / 3)) + 1;
  for (const x of liste) {
    if (Math.abs(x.length - mot.length) >= ecart) continue;
    const d = distance(mot, x);
    if (d < ecart) { ecart = d; mieux = x; }
  }
  return mieux;
}
export const suggestion = (mot: string, liste: Iterable<string>): string => {
  const p = plusProche(mot, liste);
  return p ? ` Voulais-tu écrire « ${p} » ?` : '';
};

function distance(a: string, b: string): number {
  let avant = Array.from({ length: b.length + 1 }, (_, i) => i);
  for (let i = 1; i <= a.length; i++) {
    const ligne = [i];
    for (let j = 1; j <= b.length; j++) ligne[j] = Math.min(avant[j]! + 1, ligne[j - 1]! + 1, avant[j - 1]! + (a[i - 1] === b[j - 1] ? 0 : 1));
    avant = ligne;
  }
  return avant[b.length]!;
}
