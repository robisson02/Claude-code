// Le carnet du monteur : chaque erreur de fiche s'écrit avec son fichier, son champ, ce qui ne va pas et comment corriger.
import { suggestion } from '../validation/rapport';

export interface Remarque { gravite: 'faute' | 'conseil'; fichier: string; champ: string; message: string; correction: string }
type Lieu = Pick<Remarque, 'fichier' | 'champ'>;

export class Carnet {
  /** `situer` : dans quel fichier, et sous quel nom, l'auteur retrouvera un champ (une fiche de boss réunit deux fichiers). */
  constructor(readonly fichier: string, readonly remarques: Remarque[] = [], private readonly situer: (champ: string) => Lieu = champ => ({ fichier, champ })) {}
  private noter(gravite: Remarque['gravite'], champ: string, message: string, correction: string): void { this.remarques.push({ gravite, ...this.situer(champ), message, correction }); }
  faute(champ: string, message: string, correction = ''): void { this.noter('faute', champ, message, correction); }
  conseil(champ: string, message: string, correction = ''): void { this.noter('conseil', champ, message, correction); }
  get fautes(): Remarque[] { return this.remarques.filter(r => r.gravite === 'faute'); }
  get conseils(): Remarque[] { return this.remarques.filter(r => r.gravite === 'conseil'); }
}

export const dire = (r: Remarque): string => `${r.fichier} › ${r.champ || 'la fiche'}\n    ${r.message}.${r.correction ? ` ${r.correction}` : ''}`;

/** « Voulais-tu écrire « pousse » ? Connus : attire, pousse… » */
export const parmi = (mot: string, liste: Iterable<string>, quoi = 'Permis'): string => {
  const l = [...liste], s = suggestion(mot, l).trim();
  return s || (l.length ? `${quoi} : ${l.slice(0, 30).join(', ')}${l.length > 30 ? '…' : ''}.` : '');
};
