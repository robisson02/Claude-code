// D'où vient chaque objet, et à partir de quel niveau on peut l'avoir : butin, récolte, fabrication, boutique, quête, donjon, dialogue.
// Le niveau d'un objet fabriqué est celui de sa recette ou de son ingrédient le plus tardif : on cherche le point fixe.
import { CHASSE } from '../../src/systeme/constantes';
import { BLE } from '../courbes';
import { champ, niveauDeZone, type Contexte } from './contenu';
import { niveauDeCondition } from './conditions';
import type { Lieu } from './rapport';

export interface Source { niveau: number; besoins: string[]; dit: string }
export interface Obtention {
  sources: Map<string, Source[]>;
  /** Niveau minimal pour l'avoir ; Infinity si personne ne peut. */
  niveau(objet: string): number;
  /** « le butin de Bouc-émissaire (niveau 13) » : la source la plus précoce. */
  dit(objet: string): string;
  /** Niveau minimal où l'on rencontre ce monstre ; Infinity s'il n'est nulle part. */
  monstre(id: string): number;
  recolte(id: string): number;
  boutiqueOuverte(id: string): number;
}

export function calculerObtention(x: Contexte): Obtention {
  const { c } = x, sources = new Map<string, Source[]>();
  const ajouter = (objet: string, niveau: number, dit: string, besoins: string[] = []) => {
    if (niveau === Infinity) return;
    let l = sources.get(objet);
    if (!l) sources.set(objet, (l = []));
    l.push({ niveau, besoins, dit });
  };

  // Où l'on rencontre chaque monstre
  const lieux = new Map<string, number>(), voir = (id: string, n: number) => { lieux.set(id, Math.min(lieux.get(id) ?? Infinity, n)); };
  const zonesSaines = [...c.zones.values()].filter(z => z.sain).map(z => z.def);
  for (const z of zonesSaines) {
    for (const id of [...z.monstres, ...z.rares]) voir(id, Math.max(niveauDeZone(c, z.id), c.monstres.get(id)?.def.niveaux?.[0] ?? 1));
    // Une carte envahie attire tous les sbires des enseignes.
    if (z.cartes.some(k => k.groupes?.envahie)) for (const m of c.monstres.values()) if (m.sain && m.def.zone === null) voir(m.id, niveauDeZone(c, z.id));
  }
  for (const d of c.donjons.values()) if (d.sain) {
    for (const s of d.def.salles) for (const id of s.groupes.flat()) voir(id, d.def.niveau);
    const b = c.boss.get(d.def.boss);
    voir(d.def.boss, d.def.niveau);
    if (b?.sain) for (const g of b.def.gardes) voir(g.monstre, d.def.niveau);
  }
  for (const b of c.boss.values()) if (b.sain && b.zone === 'grand-etal') voir(b.id, b.def.niveaux[0]);
  // Tant que toutes les zones ne sont pas là, les sbires, boutiques et récoltes communes sont supposés présents quelque part.
  const complet = c.ordre.length > 0 && c.ordre.every(o => c.zones.has(o.id));
  if (!complet) for (const m of c.monstres.values()) if (m.sain && m.zone === 'communs') voir(m.id, 10);
  // Un PNJ parle depuis sa carte ; ses actions valent à partir du niveau de sa zone et de ses conditions.
  const parle = new Map<string, number>();
  for (const p of c.pnj.values()) if (p.sain) {
    const n = Math.max(niveauDeZone(c, c.cartes.get(p.def.carte)?.zoneId ?? p.def.carte.split('.')[0]!), niveauDeCondition(x, p.def.condition));
    parle.set(p.def.dialogue, Math.min(parle.get(p.def.dialogue) ?? Infinity, n));
  }
  for (const q of c.quetes.values()) if (q.sain) for (const e of q.def.etapes) if (e.dialogue) parle.set(e.dialogue, Math.min(parle.get(e.dialogue) ?? Infinity, q.def.niveau));
  const boutiques = new Map<string, number>();
  const ouvrir = (id: string, n: number) => { boutiques.set(id, Math.min(boutiques.get(id) ?? Infinity, n)); };
  for (const p of c.pnj.values()) if (p.sain && p.def.boutique) ouvrir(p.def.boutique, parle.get(p.def.dialogue) ?? niveauDeZone(c, p.zone));
  for (const d of c.dialogues.values()) if (d.sain) {
    const depuis = parle.get(d.id);
    if (depuis === undefined) continue;
    for (const n of d.def.noeuds) for (const q of n.reponses) for (const a of q.actions ?? []) {
      const niveau = Math.max(depuis, niveauDeCondition(x, q.condition));
      if (a.type === 'donner') ajouter(a.objet, niveau, 'un cadeau dans un dialogue');
      if (a.type === 'boutique') ouvrir(a.boutique, niveau);
      if (a.type === 'combat') for (const m of a.groupe) voir(m, niveau);
    }
  }
  if (!complet) for (const b of c.boutiques.values()) if (b.zone === 'communs') ouvrir(b.id, Math.min(boutiques.get(b.id) ?? Infinity, 1));
  const vend = (b: string, dit: string) => {
    const e = c.boutiques.get(b), n = boutiques.get(b);
    if (e?.sain && n !== undefined) for (const a of e.def.articles) ajouter(a.objet, Math.max(n, niveauDeCondition(x, a.condition)), dit);
  };
  // Les Tresses d'or sortent de la malle, au bout d'une chasse : dès qu'une personne donne des pistes.
  for (const d of c.dialogues.values()) if (d.sain && parle.has(d.id) && c.objets.has(CHASSE.monnaie) && d.def.noeuds.some(n => n.reponses.some(q => q.actions?.some(a => a.type === 'ouvrir' && a.panneau === 'chasse')))) {
    ajouter(CHASSE.monnaie, parle.get(d.id)!, 'la Malle-Honnête'); voir(CHASSE.malle, parle.get(d.id)!);
  }
  for (const b of c.boutiques.values()) if (b.sain) vend(b.id, `la boutique « ${b.def.nom} »`);

  for (const m of [...c.monstres.values(), ...c.boss.values()]) if (m.sain) {
    const n = lieux.get(m.id);
    if (n === undefined) continue;
    for (const b of m.def.butin) ajouter(b.objet, b.quete ? Math.max(n, c.quetes.get(b.quete)?.def.niveau ?? 1) : n, `le butin de « ${m.def.nom} »`);
  }
  const recoltes = new Map<string, number>();
  for (const e of c.recoltes.values()) if (e.sain) {
    let n = Infinity;
    for (const z of zonesSaines) if (z.recoltes.some(k => k.ressource === e.id) || z.cartes.some(k => k.recoltes?.some(q => q.ressource === e.id))) n = Math.min(n, niveauDeZone(c, z.id));
    if (e.zone === 'communs' && !complet) n = 1;
    if (n === Infinity) continue;
    recoltes.set(e.id, Math.max(n, e.def.niveau));
    ajouter(e.def.objet, Math.max(n, e.def.niveau), `la récolte « ${e.def.nom} »`);
  }
  for (const q of c.recettes.values()) if (q.sain) ajouter(q.def.objet, q.def.niveau, `la recette « ${q.id} »`, q.def.ingredients.map(i => i.objet));
  for (const q of c.quetes.values()) if (q.sain) {
    const { objets = [], choix = [], feve } = q.def.recompenses;
    for (const o of [...objets, ...choix]) ajouter(o.objet, q.def.niveau, `la quête « ${q.def.nom} »`);
    if (feve) ajouter(feve, q.def.niveau, `la quête « ${q.def.nom} »`);
  }
  for (const d of c.donjons.values()) if (d.sain) {
    for (const o of d.def.premierPassage.objets ?? []) ajouter(o.objet, d.def.niveau, `le premier passage de « ${d.def.nom} »`);
    if (d.def.premierPassage.feve) ajouter(d.def.premierPassage.feve, d.def.niveau, `le premier passage de « ${d.def.nom} »`);
  }

  for (const s of c.secrets.values()) if (s.sain) for (const o of s.def.recompenses.objets ?? []) ajouter(o.objet, Math.max(niveauDeZone(c, s.def.zone), niveauDeCondition(x, s.def.quand), niveauDeCondition(x, s.def.visible)), `le secret « ${s.def.nom} »`);

  const niveaux = new Map<string, number>(), meilleure = new Map<string, Source>();
  for (let change = true, tour = 0; change && tour < 60; tour++) {
    change = false;
    for (const [objet, l] of sources) for (const s of l) {
      const n = Math.max(s.niveau, ...s.besoins.map(b => niveaux.get(b) ?? Infinity));
      if (n < (niveaux.get(objet) ?? Infinity)) { niveaux.set(objet, n); meilleure.set(objet, s); change = true; }
    }
  }
  return {
    sources, niveau: id => niveaux.get(id) ?? Infinity,
    dit: id => { const s = meilleure.get(id); return s ? `${s.dit}, au niveau ${niveaux.get(id)}` : 'aucune source'; },
    monstre: id => lieux.get(id) ?? Infinity, recolte: id => recoltes.get(id) ?? Infinity, boutiqueOuverte: id => boutiques.get(id) ?? Infinity
  };
}

/** Un objet demandé à un niveau donné : il doit pouvoir s'obtenir avant. */
export function exigerObjet(x: Contexte, o: Obtention, objet: string, niveau: number, l: Lieu, quoi: string): void {
  const e = x.c.objets.get(objet);
  if (!e?.sain) return;
  const n = o.niveau(objet);
  if (n === Infinity) {
    // Un butin de sbire attend le premier donjon : ce n'est pas la faute de celui qui s'en sert.
    const commun = e.zone === 'communs' && !x.strict && x.c.ordre.some(z => !x.c.zones.has(z.id));
    x.r[commun ? 'avertir' : 'faute']('obtention', l, `${quoi} demande « ${e.def.nom} », que personne ne peut obtenir`, 'Donne-lui une source : butin, récolte, recette, boutique ou récompense.');
  } else if (n > niveau) x.r.faute('obtention', l, `${quoi} demande « ${e.def.nom} » au niveau ${niveau}, mais on ne l'a qu'au niveau ${n} (${o.dit(objet)})`, `Demande autre chose, passe au niveau ${n}, ou ajoute une source plus tôt.`);
}

/** Chaque bête doit trouver à manger au niveau où on l'emmène. */
function elevage({ c, r }: Contexte, o: Obtention): void {
  const objets = [...c.objets.values()].flatMap(e => (e.sain ? [e] : [])), plats = objets.filter(e => e.def.repas);
  if (plats.length) for (const e of objets) if (e.def.equipement?.mascotte || e.def.equipement?.monture) {
    const n = Math.min(...plats.filter(p => p.def.repas!.jusqua >= e.def.niveau).map(p => o.niveau(p.id)), Infinity);
    if (n > e.def.niveau + 5) r.avertir('obtention', e.lieu, n === Infinity ? 'aucune friandise ne lui convient' : `sa première friandise ne s'obtient qu'au niveau ${n}`, 'Ajoute une friandise à docs/elevage.json.');
  }
}
/** Un métier d'artisanat s'apprend dès le niveau 1 : il lui faut une recette de débutant. */
function debuts({ c, r }: Contexte): void {
  if (!c.ordre.length || c.ordre.some(z => !c.zones.has(z.id))) return;
  for (const m of c.metiers.values()) if (m.sain && m.def.genre === 'artisanat' && ![...c.recettes.values()].some(q => q.sain && q.def.metier === m.id && q.def.niveau === 1)) {
    r.faute('recette', m.lieu, `aucune recette de niveau 1 : on ne peut pas débuter comme ${m.def.nom}`, 'Ajoute une recette de débutant à donnees/communs/recettes.json.');
  }
}

export function verifierObtention(x: Contexte, o: Obtention): void {
  const { c, r } = x;
  for (const q of c.recettes.values()) if (q.sain) q.def.ingredients.forEach((i, k) => exigerObjet(x, o, i.objet, q.def.niveau, champ(q.lieu, `ingredients[${k}]`), 'la recette'));
  for (const d of c.donjons.values()) if (d.sain) exigerObjet(x, o, d.def.cle, d.def.niveau, champ(d.lieu, 'cle'), 'le donjon');

  elevage(x, o); debuts(x);
  const servis = new Set<string>();
  for (const q of c.recettes.values()) if (q.sain) for (const i of q.def.ingredients) servis.add(i.objet);
  for (const q of c.quetes.values()) if (q.sain) for (const e of q.def.etapes) for (const b of e.objectifs) if ((b.type === 'rapporter' || b.type === 'fabriquer') && b.objet) servis.add(b.objet);
  for (const d of c.dialogues.values()) if (d.sain) for (const n of d.def.noeuds) for (const q of n.reponses) for (const a of q.actions ?? []) if (a.type === 'prendre') servis.add(a.objet);
  for (const j of c.calendrier?.jours ?? []) servis.add(j.objet);
  for (const s of c.secrets.values()) if (s.sain && s.def.geste.type === 'apporter' && s.def.geste.objet) servis.add(s.def.geste.objet);
  for (const e of c.objets.values()) if (e.sain) {
    const incomplet = e.zone === 'communs' && !x.strict && c.ordre.some(z => !c.zones.has(z.id));
    if (o.niveau(e.id) === Infinity && !incomplet) r.avertir('obtention', e.lieu, 'personne ne peut l\'obtenir', 'Ajoute-le à un butin, une recette, une boutique ou une récompense ; sinon, retire-le.');
    if (e.def.type === 'ressource' && !e.def.repas && !servis.has(e.id) && !incomplet) r.avertir('obtention', e.lieu, 'cette ressource ne sert à rien', 'Emploie-la dans une recette ou une quête.');
    const n = o.niveau(e.id);
    if (e.zone !== 'communs' && n !== Infinity && e.def.type !== 'quete' && n > e.def.niveau + 5) r.avertir('obtention', e.lieu, `objet de niveau ${e.def.niveau}, qu'on n'obtient qu'au niveau ${n} (${o.dit(e.id)})`, 'Rapproche les deux niveaux.');
  }

  // Acheter pour revendre ne doit jamais rapporter (les marchands rachètent à 20 %, 115 % du prix au plus pour un bon jet).
  const achat = new Map<string, number>();
  for (const b of c.boutiques.values()) if (b.sain) b.def.articles.forEach((a, i) => {
    const e = c.objets.get(a.objet);
    if (!e?.sain) return;
    const p = a.prix ?? e.def.prix, l = champ(b.lieu, `articles[${i}]`);
    // Payé en Tresses d'or : son prix ne se compare pas à du Blé
    if (b.def.monnaie) { if (!a.prix) r.faute('prix', l, `« ${e.def.nom} » n'a pas de prix dans la monnaie de cet étal`, 'Donne-lui un prix.'); return; }
    if (!p) r.faute('prix', l, `« ${e.def.nom} » est vendu 0 Blé`, 'Donne-lui un prix.');
    else if (p < e.def.prix * 0.25) r.faute('prix', l, `« ${e.def.nom} » coûte ${p} Blé ici, et se revend ${Math.round(e.def.prix * 0.23)}`, `Vends-le au moins ${Math.ceil(e.def.prix * 0.5)}.`);
    achat.set(a.objet, Math.min(achat.get(a.objet) ?? Infinity, p));
  });
  for (const q of c.recettes.values()) if (q.sain) {
    const e = c.objets.get(q.def.objet), cout = q.def.ingredients.reduce((s, i) => s + (achat.get(i.objet) ?? Infinity) * i.n, 0);
    if (e?.sain && cout < e.def.prix * q.def.quantite * 0.23 - BLE(e.def.niveau) * 0.02) r.faute('prix', champ(q.lieu, 'ingredients'), `tout s'achète pour ${Math.round(cout)} Blé et se revend ${Math.round(e.def.prix * q.def.quantite * 0.2)} : du Blé sans fin`, 'Ajoute un ingrédient qui ne se vend pas, ou des quantités.');
  }
}
