// Les secrets des cartes : ce qu'on voit, le geste qui perce un signe, le trésor. L'écran ne fait que montrer (src/scenes/secrets.ts).
//
// Un secret trouvé l'est pour tout le compte, une fois pour toutes. Un geste commencé n'est pas gardé : quitter la carte le fait oublier,
// sauf les retours (« revenir »), dont c'est le principe.
import { D } from '../donnees';
import type { SecretDef } from '../types/contenu';
import type { Artisan, Compte, InstanceObjet } from '../types/etat';
import { evaluer } from './conditions';
import { recevoir, signalerPour } from './evenements';
import { bleRecu, gagnerXp, xpRecue } from './niveaux';
import { compter, consommer, creerObjets, defObjet, objet } from './objets';
import { graineNeuve } from './outils';
import { changement, grouper } from './signaux';

/** Où en est le geste commencé sur ce signe. */
export interface EssaiSecret { touches: number; secondes: number; angle: number; question: number }
export const essaiSecret = (): EssaiSecret => ({ touches: 0, secondes: 0, angle: 0, question: 0 });

export interface GainsSecret { xp: number; ble: number; objets: InstanceObjet[]; niveaux: number; titre?: string }
export type SuiteSecret =
  /** À lire, rien d'autre ne se passe. */
  | { quoi: 'indice'; texte: string }
  /** Le geste avance ; `reste` : ce qu'il manque encore. */
  | { quoi: 'avance'; texte?: string; reste: number }
  | { quoi: 'question'; texte: string; reponses: string[] }
  /** Une chose à donner, à choisir dans le sac. */
  | { quoi: 'donner'; texte: string; n: number; objets: { ref: string; nom: string; n: number }[] }
  | { quoi: 'trouve'; gains: GainsSecret };

export const secretTrouve = (compte: Compte, id: string): boolean => compte.monde.coffresOuverts[id] !== undefined;
/** Le signe se voit : trouvé, il reste en place. */
export const secretVisible = (compte: Compte, a: Artisan, s: SecretDef): boolean => secretTrouve(compte, s.id) || evaluer(s.visible, compte, a);
const pret = (compte: Compte, a: Artisan, s: SecretDef): boolean => !secretTrouve(compte, s.id) && evaluer(s.visible, compte, a) && evaluer(s.quand, compte, a);

/** Les secrets du compte, pays par pays : le nom une fois trouvé, l'indice une fois la carte visitée. */
export function secrets(compte: Compte): { zone: string; liste: { def: SecretDef; trouve: boolean; indice: boolean }[] }[] {
  const vues = new Set(compte.monde.cartesVues), parZone = new Map<string, { def: SecretDef; trouve: boolean; indice: boolean }[]>();
  for (const def of D.tout.secrets) {
    const trouve = secretTrouve(compte, def.id);
    parZone.set(def.zone, [...(parZone.get(def.zone) ?? []), { def, trouve, indice: trouve || vues.has(def.carte) }]);
  }
  const rang = (z: string): number => { const n = D.zone(z).niveaux; return n ? n[0] : 12.5; };
  return [...parZone].map(([zone, liste]) => ({ zone, liste })).sort((a, b) => rang(a.zone) - rang(b.zone));
}

function ouvrir(compte: Compte, a: Artisan, s: SecretDef): SuiteSecret {
  return grouper('secret', () => {
    // Noté avant de donner quoi que ce soit : un double toucher ne peut rien doubler.
    compte.monde.coffresOuverts[s.id] = Math.round(compte.monde.temps);
    changement('secret', a);
    const r = s.recompenses, gains: GainsSecret = { xp: xpRecue(compte, r.xp ?? 0), ble: bleRecu(compte, r.ble ?? 0), objets: [], niveaux: 0, ...(r.titre ? { titre: r.titre } : {}) };
    a.ble += gains.ble;
    gains.objets = recevoir(compte, a, (r.objets ?? []).flatMap(l => creerObjets(l.objet, l.n, graineNeuve(compte, `secret/${s.id}`))));
    gains.niveaux = gagnerXp(compte, a, gains.xp).niveaux;
    signalerPour(compte, [a], { type: 'compteur', compteur: 'secrets', n: 1 });
    return { quoi: 'trouve', gains };
  });
}

const question = (s: SecretDef, k: number): SuiteSecret => {
  const g = s.geste as Extract<SecretDef['geste'], { type: 'repondre' }>, q = g.questions[k]!;
  // Toujours dans le même ordre, sans que la bonne soit toujours la première
  return { quoi: 'question', texte: q.texte, reponses: [q.bonne, ...q.autres].sort((x, y) => melange(s.id + x) - melange(s.id + y)) };
};
const melange = (t: string): number => { let h = 7; for (const c of t) h = (h * 31 + c.codePointAt(0)!) % 9973; return h; };

/** On touche le signe. */
export function toucherSecret(compte: Compte, a: Artisan, s: SecretDef, e: EssaiSecret): SuiteSecret {
  if (secretTrouve(compte, s.id)) return { quoi: 'indice', texte: `« ${s.nom} » : tu as déjà trouvé ce secret.` };
  const indice: SuiteSecret = { quoi: 'indice', texte: s.indice }, g = s.geste;
  if (!pret(compte, a, s)) return indice;
  switch (g.type) {
    case 'toucher':
      e.touches++;
      return e.touches >= g.n ? ouvrir(compte, a, s) : { quoi: 'avance', texte: e.touches === 1 && g.n > 1 ? s.indice : s.encore, reste: g.n - e.touches };
    case 'apporter': {
      const choix = g.objet ? (compter(a, g.objet) >= g.n ? [g.objet] : []) : [...new Set(a.sac.filter(o => defObjet(o.ref)?.type === 'ressource' && compter(a, o.ref) >= g.n).map(o => o.ref))];
      return choix.length ? { quoi: 'donner', texte: s.indice, n: g.n, objets: choix.map(ref => ({ ref, nom: objet(ref).nom, n: compter(a, ref) })).sort((x, y) => y.n - x.n) } : indice;
    }
    case 'repondre': return question(s, e.question);
    default: return indice;
  }
}
/** On lui donne un objet du sac. */
export function donnerAuSecret(compte: Compte, a: Artisan, s: SecretDef, ref: string): SuiteSecret {
  const g = s.geste;
  if (g.type !== 'apporter' || !pret(compte, a, s) || (g.objet && g.objet !== ref) || (!g.objet && defObjet(ref)?.type !== 'ressource') || !consommer(a, ref, g.n)) return { quoi: 'indice', texte: s.indice };
  return ouvrir(compte, a, s);
}
/** On répond à sa question. */
export function repondreAuSecret(compte: Compte, a: Artisan, s: SecretDef, e: EssaiSecret, reponse: string): SuiteSecret {
  const g = s.geste;
  if (g.type !== 'repondre' || !pret(compte, a, s)) return { quoi: 'indice', texte: s.indice };
  if (reponse !== g.questions[e.question]?.bonne) { e.question = 0; return { quoi: 'indice', texte: s.encore ?? 'Rien ne bouge.' }; }
  e.question++;
  return e.question >= g.questions.length ? ouvrir(compte, a, s) : question(s, e.question);
}
/** Du temps passe tout près de lui, sans bouger ; `bouge` remet le sablier à zéro. */
export function attendreSecret(compte: Compte, a: Artisan, s: SecretDef, e: EssaiSecret, secondes: number, bouge: boolean): SuiteSecret | null {
  const g = s.geste;
  if (g.type !== 'attendre' || bouge || !pret(compte, a, s)) { e.secondes = 0; return null; }
  const avant = e.secondes;
  e.secondes += secondes;
  if (e.secondes >= g.secondes) return ouvrir(compte, a, s);
  // Aux deux tiers, un encouragement : on sait qu'on a raison d'attendre
  return avant < g.secondes * 0.6 && e.secondes >= g.secondes * 0.6 ? { quoi: 'avance', texte: s.encore, reste: Math.ceil(g.secondes - e.secondes) } : null;
}
/** On marche autour de lui : `angle`, en radians, signé. Revenir sur ses pas défait le tour. */
export function tournerSecret(compte: Compte, a: Artisan, s: SecretDef, e: EssaiSecret, angle: number): SuiteSecret | null {
  const g = s.geste, tour = 2 * Math.PI;
  if (g.type !== 'tourner' || !pret(compte, a, s)) { e.angle = 0; return null; }
  const avant = Math.floor((Math.abs(e.angle) + 0.35) / tour);
  e.angle += angle;
  const tours = Math.floor((Math.abs(e.angle) + 0.35) / tour);
  if (tours >= g.n) return ouvrir(compte, a, s);
  return tours > avant ? { quoi: 'avance', texte: s.encore, reste: g.n - tours } : null;
}

/** Combien de fois de suite chaque compte est entré sur sa carte par le même côté. */
const retours = new WeakMap<Compte, { carte: string; de: string; n: number }>();
/** On arrive à pied sur une carte, depuis une autre. */
export function revenirSecret(compte: Compte, a: Artisan, carte: string, de: string): { def: SecretDef; suite: SuiteSecret } | null {
  const l = D.tout.secrets.filter(s => s.geste.type === 'revenir'), v = retours.get(compte);
  // L'aller-retour se fait entre deux cartes : le retour chez la voisine ne rompt pas la série
  if (v && v.carte === de && v.de === carte) return null;
  const n = v && v.carte === carte && v.de === de ? v.n + 1 : 1;
  retours.set(compte, { carte, de, n });
  const def = l.find(s => s.carte === carte && pret(compte, a, s));
  if (!def || def.geste.type !== 'revenir') return null;
  if (n >= def.geste.n) return { def, suite: ouvrir(compte, a, def) };
  return n > 1 ? { def, suite: { quoi: 'avance', texte: def.encore, reste: def.geste.n - n } } : null;
}
