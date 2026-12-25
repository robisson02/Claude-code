// Les réponses d'une conversation : celles qu'on peut donner, et celles qu'on pourrait donner un jour, grisées avec leur raison.
import type { ActionDialogue, Condition, NoeudDialogue } from '../../types/contenu';

export interface ReponseMontree { texte: string; vers: string | null; actions: ActionDialogue[]; raison: string | null }

type Reponse = NoeudDialogue['reponses'][number];
/** Ce que le joueur peut réunir de lui-même. Le reste (quêtes, succès, classe…) reste caché : le montrer gâcherait l'histoire. */
const A_ANNONCER = new Set<Condition['type']>(['objet', 'metier', 'ble', 'four-allume', 'zone-liberee', 'donjon', 'heure']);

/** Vrai si tout ce qui manque mérite d'être annoncé. */
function annoncable(c: Condition, remplie: (c: Condition) => boolean): boolean {
  if (remplie(c)) return true;
  if (c.type === 'et' || c.type === 'ou') return c.conditions.every(x => annoncable(x, remplie));
  // Un niveau maximal dépassé ne se rattrape pas.
  if (c.type === 'niveau') return c.min !== undefined && remplie({ type: 'niveau', max: c.max ?? Infinity });
  return A_ANNONCER.has(c.type);
}

/** `possibles` : le même nœud, préparé par les systèmes (avec au moins une réponse). */
export function reponsesMontrees(brut: NoeudDialogue, possibles: NoeudDialogue, remplie: (c: Condition) => boolean, expliquer: (c: Condition) => string | null): ReponseMontree[] {
  const nette = (r: Reponse, raison: string | null): ReponseMontree => ({ texte: r.texte, vers: r.vers ?? null, actions: r.actions ?? [], raison });
  // Une même phrase peut avoir plusieurs variantes selon la condition : on n'en montre qu'une, et la bonne d'abord.
  const ouverte = (r: Reponse) => !r.condition || remplie(r.condition), dites = new Set(brut.reponses.filter(ouverte).map(r => r.texte));
  const grisees = brut.reponses.filter(r => r.condition && !ouverte(r) && !dites.has(r.texte) && annoncable(r.condition, remplie) && dites.add(r.texte));
  if (!grisees.length) return possibles.reponses.map(r => nette(r, null));
  const l = brut.reponses.flatMap(r => (ouverte(r) ? [nette(r, null)] : grisees.includes(r) ? [nette(r, expliquer(r.condition!))] : []));
  return l.some(r => !r.raison) ? l : [...l, ...possibles.reponses.map(r => nette(r, null))];
}

/** L'icône d'une réponse : ce qu'elle va faire, d'un coup d'œil. */
export function iconeReponse(r: Pick<ReponseMontree, 'vers' | 'actions'>): string {
  const t = new Set(r.actions.map(a => a.type)), ordre: [ActionDialogue['type'], string][] = [
    ['accepter-quete', 'menu-quetes'], ['terminer-quete', 'menu-succes'], ['combat', 'ui-epee'], ['duel', 'ui-epee'], ['boutique', 'menu-boutique'], ['voyager', 'menu-monde'], ['chez-soi', 'menu-monde'], ['soigner', 'coeur'],
    ['prendre', 'menu-sac'], ['donner', 'menu-sac'], ['ouvrir', 'menu-metiers']
  ];
  return ordre.find(([a]) => t.has(a))?.[1] ?? (r.vers === null ? 'menu-retour' : 'menu-messages');
}
