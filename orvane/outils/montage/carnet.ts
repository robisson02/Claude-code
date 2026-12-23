// Le carnet du monteur : chaque erreur de fiche s'écrit avec son fichier, son champ, ce qui ne va pas et comment corriger.
import { suggestion } from '../validation/rapport';

export interface Remarque { gravite: 'faute' | 'conseil'; champ: string; message: string; correction: string }

export class Carnet {
  readonly remarques: Remarque[] = [];
  constructor(readonly fichier: string) {}
  faute(champ: string, message: string, correction = ''): void { this.remarques.push({ gravite: 'faute', champ, message, correction }); }
  conseil(champ: string, message: string, correction = ''): void { this.remarques.push({ gravite: 'conseil', champ, message, correction }); }
  get fautes(): Remarque[] { return this.remarques.filter(r => r.gravite === 'faute'); }
  get conseils(): Remarque[] { return this.remarques.filter(r => r.gravite === 'conseil'); }
}

export const dire = (r: Remarque, fichier: string): string => `${fichier} › ${r.champ || 'la fiche'}\n    ${r.message}.${r.correction ? ` ${r.correction}` : ''}`;

/** « Voulais-tu écrire « pousse » ? Connus : attire, pousse… » */
export const parmi = (mot: string, liste: Iterable<string>, quoi = 'Permis'): string => {
  const l = [...liste], s = suggestion(mot, l).trim();
  return s || (l.length ? `${quoi} : ${l.slice(0, 30).join(', ')}${l.length > 30 ? '…' : ''}.` : '');
};
