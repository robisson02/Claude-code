// Ce que les panneaux disent d'un objet : rayon du sac, comparaison avec ce qu'on porte, où le trouver, ce qu'il fait quand on l'utilise.
import { systeme } from '../../../systeme';
import { CHASSE, EMPLACEMENTS, METIERS, PAIN_DE_ROUTE, PLACES } from '../../../systeme/constantes';
import { nomEtat, valeurPain } from '../../../combat';
import type { ObjetDeCombat } from '../../../combat/objets';
import { D } from '../../../donnees';
import { iconeObjet, iconeUi, portraitMonstre } from '../../../rendu/icones';
import { aQui, nombre, pluriel, sansAccents, somme } from '../../../noyau/textes';
import type { ButinDef, CaracObjet, EffetConso, EmplacementObjet, MonstreDef, ObjetDef } from '../../../types/contenu';
import type { Artisan, Compte, Emplacement, InstanceObjet } from '../../../types/etat';
import { h } from '../../dom';
import { caseObjet, fr } from '../../composants';
import { NOMS_GENRES, ORDRE, nomCarac, signe, unite, valeursDe, type Stats } from './mots';
import { aLEtabli } from './pieces';

// ---------------------------------------------------------------------------------------------------------------------
// Rayons, tri
// ---------------------------------------------------------------------------------------------------------------------

export type Rayon = 'equipement' | 'ressources' | 'consommables' | 'quete';
export function rayonDe(def: ObjetDef): Rayon {
  if (def.type === 'equipement') return 'equipement';
  if (def.type === 'consommable' || def.type === 'epice' || def.type === 'cle') return 'consommables';
  return def.type === 'quete' ? 'quete' : 'ressources';
}
export type Tri = 'recent' | 'niveau' | 'prix' | 'nom';
export const TRIS: [Tri, string][] = [['recent', 'Les plus récents'], ['niveau', 'Niveau'], ['prix', 'Prix'], ['nom', 'Nom']];

export interface Rangee { inst: InstanceObjet; def: ObjetDef }
export const rangees = (liste: readonly InstanceObjet[]): Rangee[] => liste.map(inst => ({ inst, def: systeme.objet(inst.ref) }));
export function trier(l: Rangee[], tri: Tri): Rangee[] {
  // Une pile qui grossit garde sa place dans le sac : ce qui est marqué « nouveau » passe donc devant.
  if (tri === 'recent') return [...l].reverse().sort((a, b) => Number(!!b.inst.nouveau) - Number(!!a.inst.nouveau));
  const nom = (a: Rangee, b: Rangee) => a.def.nom.localeCompare(b.def.nom, 'fr');
  if (tri === 'nom') return [...l].sort(nom);
  if (tri === 'niveau') return [...l].sort((a, b) => b.def.niveau - a.def.niveau || nom(a, b));
  const prix = new Map(l.map(r => [r, systeme.prixObjet(r.inst)]));
  return [...l].sort((a, b) => prix.get(b)! - prix.get(a)! || nom(a, b));
}
/** Tous les mots tapés doivent se trouver quelque part. */
export function cherche(texte: string, voulu: string): boolean {
  const t = sansAccents(texte);
  return sansAccents(voulu).split(/\s+/).every(m => t.includes(m));
}

export const NOMS_RAYONS: Record<ObjetDef['type'], string> = {
  equipement: 'Équipement', ressource: 'Ressource', consommable: 'Consommable', quete: 'Objet de quête', cle: 'Clé', epice: 'Épice', divers: 'Divers'
};
const SOUS_TYPES: Record<string, string> = { recolte: 'Récolte', monstre: 'Prise sur un monstre', fabrication: 'Fabrication', boss: 'Prise sur un boss', friandise: 'Friandise' };
export const genreObjet = (def: ObjetDef): string => (def.type === 'ressource' && SOUS_TYPES[def.sousType ?? '']) || NOMS_RAYONS[def.type];
/** Un objet en une ligne, pour choisir sans ouvrir sa fiche : « Toque, niveau 8 : Victuailles 30 à 44, Flambée 12 à 16 ». */
export function enBref(def: ObjetDef): string {
  const eq = def.equipement;
  if (!eq) return genreObjet(def);
  const stats = ORDRE.flatMap(c => { const p = eq.stats[c]; return p ? [`${nomCarac(c)} ${p[0] === p[1] ? signe(p[0], unite(c)) : `${nombre(p[0])} à ${nombre(p[1])}${unite(c)}`}`] : []; });
  return `${NOMS_GENRES[eq.emplacement][0]}, niveau ${def.niveau}${stats.length ? ` : ${stats.slice(0, 4).join(', ')}${stats.length > 4 ? '…' : ''}` : ''}`;
}

// ---------------------------------------------------------------------------------------------------------------------
// Porter, comparer
// ---------------------------------------------------------------------------------------------------------------------

export const placesDe = (def: ObjetDef): readonly Emplacement[] => (def.equipement ? PLACES[def.equipement.emplacement] ?? [] : []);
export const placeActuelle = (a: Artisan, uid: string): Emplacement | undefined => EMPLACEMENTS.find(p => a.equipement[p]?.uid === uid);
/** L'emplacement auquel comparer : celui qu'on a choisi, le premier libre, sinon le premier. */
export function placeVisee(a: Artisan, def: ObjetDef, voulue?: Emplacement): Emplacement | undefined {
  const l = placesDe(def);
  return voulue && l.includes(voulue) ? voulue : l.find(p => !a.equipement[p]) ?? l[0];
}
/** Ce que l'artisan gagne et perd, tout compris (panoplies, effets des affinités), en portant `inst` à cette place ; null : la vider. */
export function changement(a: Artisan, place: Emplacement, inst: InstanceObjet | null): [CaracObjet, number, number][] {
  const equipement = { ...a.equipement };
  if (inst) {
    const deja = placeActuelle(a, inst.uid);
    if (deja) delete equipement[deja];
    equipement[place] = inst;
  } else delete equipement[place];
  const avant = valeursDe(systeme.caracteristiques(a)), apres = valeursDe(systeme.caracteristiquesAvec(a, { equipement }));
  return (Object.keys(apres) as CaracObjet[]).flatMap(c => ((apres[c] ?? 0) !== (avant[c] ?? 0) ? [[c, avant[c] ?? 0, apres[c] ?? 0] as [CaracObjet, number, number]] : []));
}
/** Pièces du sac que « Équiper le mieux » porterait : elles reçoivent une flèche verte. Refait seulement quand quelque chose a bougé. */
const memoire = new WeakMap<Artisan, { cle: string; uids: ReadonlySet<string> }>();
export function meilleures(a: Artisan): ReadonlySet<string> {
  const portes = new Set(EMPLACEMENTS.flatMap(p => a.equipement[p]?.uid ?? []));
  const cle = [a.niveau, JSON.stringify(a.capital), JSON.stringify(a.sorts), ...portes, '|', ...a.sac.filter(o => o.stats).map(o => o.uid + (o.epices?.length ?? ''))].join();
  const deja = memoire.get(a);
  if (deja?.cle === cle) return deja.uids;
  const uids = new Set(systeme.meilleurEquipement(a).map(x => x.uid).filter(u => !portes.has(u)));
  memoire.set(a, { cle, uids });
  return uids;
}

/** Case d'un équipement ou d'une pile, avec son niveau et ses repères. */
export function caseDuSac(r: Rangee, o: { clic: () => void; cle: string; mieux?: boolean; grise?: boolean; choisi?: boolean; taille?: number }): HTMLButtonElement {
  const b = caseObjet(r.def, {
    inst: r.inst, clic: o.clic, long: o.clic, cle: o.cle, grise: o.grise, choisi: o.choisi, taille: o.taille,
    coin: [r.def.equipement ? h('span.case-objet__niv', { 'aria-hidden': 'true' }, r.def.niveau) : null, o.mieux ? h('span.case-objet__mieux', { 'aria-label': 'mieux que ce que tu portes' }) : null,
      r.inst.epices?.length ? h('span.case-objet__epice', { 'aria-hidden': 'true' }) : null]
  });
  b.title = r.def.nom;
  return b;
}

// ---------------------------------------------------------------------------------------------------------------------
// Consommables
// ---------------------------------------------------------------------------------------------------------------------

const GENANTS = new Set(['brule', 'ramolli', 'enracine', 'fume', 'attendri', 'affine', 'feve', 'etourdi', 'silence', 'marque', 'pesant', 'aveugle']);
/** « Rend 24 Victuailles », « +10 Levure pendant 3 tours »… */
export function effetConso(e: EffetConso, a: Artisan, ref: string): string {
  const v = e.valeur ?? e.pct ?? 0, duree = e.minutes ? ` pendant ${pluriel(e.minutes, 'minute')}` : e.tours ? ` pendant ${pluriel(e.tours, 'tour')}` : '';
  switch (e.type) {
    case 'soin': return `Rend ${pluriel(ref === PAIN_DE_ROUTE ? valeurPain(a.niveau) : v, 'Victuaille')}`;
    case 'soinPct': return `Rend ${e.pct ?? v} % de tes Victuailles`;
    case 'rassasie': return 'Rend toutes tes Victuailles';
    case 'bonus': {
      const c = e.carac === 'degatsPct' ? 'levure' : e.carac === 'conservation' ? null : e.carac as CaracObjet;
      return e.carac === 'degatsPct' ? `${signe(v)} % de dégâts${duree}` : c ? `${signe(v, unite(c))} ${nomCarac(c)}${duree}` : `${signe(v)} % de Conservation dans tous les éléments${duree}`;
    }
    case 'degats': return `Inflige ${nombre(v)} dégâts à un ennemi`;
    case 'etat': return `${GENANTS.has(e.etat!) ? 'Un ennemi devient' : 'Tu deviens'} ${nomEtat[e.etat!] ?? e.etat}${duree}`;
    case 'teleport': return 'Te ramène au dernier four visité';
    case 'xpMetier': return `+${nombre(v)} XP de métier (${METIERS[e.metier as keyof typeof METIERS]?.nom ?? 'métier'})`;
    default: return '';
  }
}
/** Tout ce qui rend des Victuailles est un repas : les repas partagent leur limite, quelle que soit la sorte de pain. */
export const limiteEnCombat = (o: ObjetDeCombat): string => (o.repas ? `${pluriel(o.parCombat, 'repas', 'repas')} par combat, toutes sortes comprises` : `${o.parCombat} fois par combat`);

// ---------------------------------------------------------------------------------------------------------------------
// Où le trouver
// ---------------------------------------------------------------------------------------------------------------------

export interface Piste { icone: HTMLElement; titre: string; detail: string; panneau?: string; props?: unknown }
const zoneDe = (id: string | null): string => (id && D.existe('zone', id) ? D.zone(id).nom : 'partout dans Orvane');
const tauxLisible = (b: ButinDef): string => (b.taux >= 10 ? `${Math.round(b.taux)} %` : `${String(Math.round(b.taux * 10) / 10).replace('.', ',')} %`);

/** Recette, boutiques, récoltes, monstres, quêtes, donjons. Un monstre jamais croisé garde son secret : on ne donne que sa région. */
export function ouTrouver(compte: Compte, a: Artisan, ref: string): Piste[] {
  const l: Piste[] = [], plusTard: Piste[] = [], def = systeme.objet(ref);
  if (ref === CHASSE.monnaie) {
    const ella = D.tout.pnj.find(p => p.dialogue && p.boutique && D.tout.boutiques.some(b => b.id === p.boutique && b.monnaie === ref)), vue = ella && !!compte.compteurs[`pnj:${ella.id}`];
    l.push({ icone: portraitMonstre(D.monstre(CHASSE.malle).dessin, 40, { silhouette: !compte.bestiaire[CHASSE.malle]?.vu }), titre: 'Au bout d’une chasse', detail: vue ? 'Prends une piste, elle mène à une malle' : ella ? `Demande une piste ${aQui(ella.nom)}, ${zoneDe(D.carte(ella.carte).zone)}` : 'Une piste mène à une malle', ...(vue ? { panneau: 'chasse' } : ella ? { panneau: 'carte', props: { carte: ella.carte } } : {}) });
  }
  for (const r of D.tout.recettes) if (r.objet === ref) {
    const m = systeme.metier(r.metier), n = systeme.niveauMetier(a, r.metier);
    // Hors de portée pour l'instant : on dit d'abord où l'acheter
    (n >= r.niveau ? l : plusTard).push({ icone: iconeObjet(m, 40), titre: `À fabriquer : ${m.nom}`, detail: `Recette de niveau ${r.niveau} (tu es au niveau ${n})`, panneau: 'etabli', props: { metier: r.metier, recette: r.id, lecture: !aLEtabli() } });
  }
  for (const r of D.tout.recoltes) if (r.objet === ref) {
    const m = systeme.metier(r.metier);
    l.push({ icone: iconeObjet(def, 40), titre: r.nom, detail: `À récolter, ${m.nom} de niveau ${r.niveau}`, panneau: 'metiers', props: { metier: r.metier } });
  }
  for (const b of D.tout.boutiques) {
    const article = b.articles.find(x => x.objet === ref);
    if (!article) continue;
    const tenue = D.tout.pnj.find(p => p.boutique === b.id), lieu = tenue ? D.carte(tenue.carte) : null;
    l.push({ icone: iconeUi('menu-boutique', 40), titre: b.nom, detail: `${somme(article.prix ?? def.prix, b.monnaie && D.objet(b.monnaie).nom)}${lieu ? ` ; ${lieu.carte.nom}, ${zoneDe(lieu.zone)}` : ''}`, ...(tenue ? { panneau: 'carte', props: { carte: tenue.carte } } : {}) });
  }
  l.push(...plusTard);
  const betes: MonstreDef[] = [...D.tout.monstres, ...D.tout.boss];
  for (const m of betes) {
    const b = m.butin.find(x => x.objet === ref);
    if (!b) continue;
    const vu = compte.bestiaire[m.id]?.vu, ou = `${zoneDe(m.zone)}, niveau ${m.niveaux[0]}${m.niveaux[1] > m.niveaux[0] ? ` à ${m.niveaux[1]}` : ''}`;
    l.push(vu
      ? { icone: portraitMonstre(m.dessin || m.id, 40), titre: m.nom, detail: `${tauxLisible(b)} de chances, ${ou}`, panneau: 'fiche-monstre', props: { monstre: m.id } }
      : { icone: portraitMonstre(m.dessin || m.id, 40, { silhouette: true }), titre: 'Un monstre que tu n’as pas encore croisé', detail: ou });
  }
  for (const q of D.tout.quetes) if ([...(q.recompenses.objets ?? []), ...(q.recompenses.choix ?? [])].some(o => o.objet === ref) || q.recompenses.feve === ref) {
    l.push({ icone: iconeUi('menu-quetes', 40), titre: q.nom, detail: `Récompense de quête${q.type === 'classe' ? ' de classe' : ''}, niveau ${q.niveau}` });
  }
  for (const d of D.tout.donjons) if (d.premierPassage.objets?.some(o => o.objet === ref) || d.premierPassage.feve === ref) {
    l.push({ icone: iconeUi('menu-succes', 40), titre: d.nom, detail: `Première victoire du donjon, niveau ${d.niveau}` });
  }
  for (const s of D.tout.secrets) if (s.recompenses.objets?.some(o => o.objet === ref) && !systeme.secretTrouve(compte, s.id)) {
    l.push({ icone: iconeUi('menu-coffre', 40), titre: 'Un secret bien gardé', detail: `Quelque part : ${zoneDe(s.zone)}` });
  }
  return l.map(p => ({ ...p, titre: fr(p.titre), detail: fr(p.detail) }));
}

/** Les recettes qui se servent de cet objet. */
export const sertA = (ref: string): { nom: string; metier: string; niveau: number; id: string; objet: ObjetDef }[] => D.tout.recettes
  .filter(r => r.ingredients.some(i => i.objet === ref) && D.existe('objet', r.objet)).sort((a, b) => a.niveau - b.niveau)
  .map(r => ({ nom: systeme.objet(r.objet).nom, metier: systeme.metier(r.metier).nom, niveau: r.niveau, id: r.id, objet: systeme.objet(r.objet) }));

/** Bonus d'une panoplie, ligne par ligne : ce que vaut chaque nombre de pièces. */
export const lignesPanoplie = (id: string): { n: number; bonus: Stats }[] => (D.existe('panoplie', id)
  ? Object.entries(D.panoplie(id).bonus).map(([n, bonus]) => ({ n: +n, bonus: bonus as Stats })).sort((a, b) => a.n - b.n) : []);
export const genreDe = (def: ObjetDef): EmplacementObjet | undefined => def.equipement?.emplacement;
