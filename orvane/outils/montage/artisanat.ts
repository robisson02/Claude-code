// Récoltes, recettes et boutiques de la zone : tout se déduit des objets déjà montés et des métiers (BIBLE §6).
import { creerAlea } from '../../src/noyau/alea';
import type { MetierId, ObjetDef } from '../../src/types/contenu';
import { insecables } from '../lib/textes';
import { de, idObjet, idPoint, lireLot, type Atelier } from './atelier';
import { slug } from '../validation/forme';

// ---------------------------------------------------------------------------------------------------------------------
// Récoltes
// ---------------------------------------------------------------------------------------------------------------------

/** Les points propres à la zone, puis un point commun par métier (le plus haut palier du niveau) : on trouve partout de quoi travailler. */
export function monterRecoltes(a: Atelier): { ressource: string; densite: number }[] {
  const eau = (a.k.sols ?? []).some(s => s.usage === 'eau'), l: { ressource: string; densite: number }[] = [], siens = new Set<string>();
  for (const r of a.k.recoltes ?? []) {
    const niveau = r.niveau ?? a.n0;
    a.recoltes.push({ id: r.id, nom: insecables(r.nom), metier: r.metier as MetierId, niveau, objet: r.objet?.id ?? r.id, dessin: r.id, repousse: Math.round((180 + 1.8 * niveau) / 10) * 10, quantite: [1, 3] });
    l.push({ ressource: r.id, densite: 3 });
    siens.add(r.metier ?? '');
  }
  for (const metier of ['moissonneur', 'cueilleur', 'pecheur', 'saunier', 'bucheron']) {
    if (metier === 'pecheur' && !eau) continue;
    const r = a.communs.recoltes.filter(x => x.metier === metier && x.niveau <= a.n0 + 2).sort((x, y) => y.niveau - x.niveau)[0];
    if (r) l.push({ ressource: r.id, densite: siens.has(metier) ? 0.5 : 1.5 });
  }
  (a.f.recoltes ?? []).forEach((brut, i) => {
    const m = /^(.*?)(?:\s+(\d+(?:[.,]\d+)?))?$/.exec(brut.trim())!, ressource = idPoint(a, m[1]!, `recoltes[${i}]`), densite = Number((m[2] ?? '1').replace(',', '.')), deja = l.find(x => x.ressource === ressource);
    if (deja) deja.densite = densite; else l.push({ ressource, densite });
  });
  return l.filter(x => x.densite > 0);
}

// ---------------------------------------------------------------------------------------------------------------------
// Recettes
// ---------------------------------------------------------------------------------------------------------------------

export const METIER: Record<string, MetierId> = {
  toque: 'couturier', tablier: 'couturier', medaille: 'orfevre', bague: 'orfevre', ceinture: 'sabotier', sabots: 'sabotier', outil: 'outilleur', mascotte: 'eleveur', monture: 'eleveur', consommable: 'cuisinier'
};
/** Les fabrications communes de chaque métier, avec le niveau où l'on sait les faire. */
export const BASES: Record<string, [string, number][]> = {
  couturier: [['ficelle-de-cuisine', 1], ['toile-a-torchon', 20], ['toile-ciree', 60]], orfevre: [['ficelle-de-cuisine', 1], ['chainette-de-fer-blanc', 20], ['caramel-a-sertir', 130]],
  sabotier: [['ficelle-de-cuisine', 1], ['semelle-de-liege', 50]], outilleur: [['ficelle-de-cuisine', 1], ['feuille-de-fer-blanc', 20], ['feuille-d-etain', 90], ['plaque-de-cuivre', 170]],
  eleveur: [['ficelle-de-cuisine', 1], ['patee-maison', 10]], cuisinier: [['sel-gris', 1]]
};
export const dernier = <T extends readonly [string, number]>(l: readonly T[], niveau: number): string | undefined => l.filter(([, n]) => n <= niveau).at(-1)?.[0];

export function monterRecettes(a: Atelier): void {
  const alea = creerAlea(`recettes/${a.zone}`), dedans = (id: string | undefined): id is string => !!id && a.objets.has(id);
  const ordinaires = a.adversaires.filter(m => !m.rare).map(m => m.ressource?.id).filter(dedans), rares = a.adversaires.filter(m => m.rare).map(m => m.ressource?.id).filter(dedans);
  const recoltes = a.recoltes.map(r => ({ objet: r.objet, niveau: Math.max(a.n0, r.niveau) }));
  const commune = (metier: string, niveau: number): string => a.communs.recoltes.filter(r => r.metier === metier && r.niveau <= Math.min(niveau, a.n0 + 2)).sort((x, y) => y.niveau - x.niveau)[0]?.objet ?? 'avoine-folle';
  let tourA = 0, tourR = 0;
  /** Le i-ème ingrédient tournant : chaque bête et chaque récolte du pays passe à son tour. */
  const bete = (): string => ordinaires.length ? ordinaires[tourA++ % ordinaires.length]! : commune('cueilleur', a.n0);
  const recolte = (niveau: number, metier = 'moissonneur'): string => { const l = recoltes.filter(r => r.niveau <= niveau); return l.length ? l[tourR++ % l.length]!.objet : commune(metier, niveau); };
  const debris = [...new Set(a.sbires.flatMap(s => s.butin.map(b => b.objet)))].filter(id => { const o = a.objets.get(id); return !!o && o.sousType === 'monstre' && o.niveau <= a.n1; });

  const ecrire = (o: ObjetDef, metier: MetierId, quantite: number, brut: [string | undefined, number][]) => {
    const l = new Map<string, number>();
    for (const [id, n] of brut) if (id && id !== o.id) l.set(id, Math.max(l.get(id) ?? 0, n));
    if (l.size < 2) l.set('sel-gris', 1);
    // Un équipement coûte au moins le sixième de son prix en ingrédients : sans bêtes au pays (Grand-Étal), on en demande plus.
    const vaut = [...l].reduce((s, [id, n]) => s + (a.objets.get(id)?.prix ?? 0) * n, 0), vise = o.prix * quantite * 0.18;
    if (o.equipement && vaut > 0 && vaut < vise) for (const [id, n] of l) l.set(id, Math.min(12, Math.ceil(n * vise / vaut)));
    a.recettes.push({ id: `recette.${o.id}`, metier, niveau: o.niveau, objet: o.id, quantite, ingredients: [...l].map(([objet, n]) => ({ objet, n })), xp: Math.round((10 + o.niveau) * (0.6 + 0.2 * l.size)) });
  };
  // Une pièce de métier ne se fabrique pas : seul le maître la donne.
  for (const o of a.propres.filter(x => x.equipement?.qualite !== 'metier')) {
    const nouveau = (a.f.nouveaux ?? []).find(n => (n.id ?? slug(n.nom)) === o.id), champ = nouveau ? `nouveaux[${a.f.nouveaux!.indexOf(nouveau)}]` : `objets.${o.id}`;
    const eq = o.equipement, L = o.niveau;
    if (Array.isArray(nouveau?.recette)) {
      const metier = METIER[eq?.emplacement ?? o.type] ?? (o.type === 'cle' ? 'outilleur' : 'cuisinier');
      ecrire(o, metier, o.type === 'consommable' ? 2 : 1, nouveau.recette.map((t, i) => { const g = lireLot(a, t, `${champ}.recette[${i}]`); return [g.objet, g.n]; }));
      continue;
    }
    if (nouveau?.recette === false || (nouveau?.sur && eq)) continue;
    if (eq && (eq.panoplie || nouveau)) {
      const metier = METIER[eq.emplacement]!, base = dernier(BASES[metier]!, L);
      if (eq.qualite === 'boss') {
        const i = a.boss.findIndex((_, n) => [a.k.panoplieBoss, a.k.panoplieBossFinal][n]?.id === eq.panoplie), boss = a.boss[Math.max(0, i)]?.ressource?.id;
        ecrire(o, metier, 1, [[boss, 2], [bete(), alea.entier(3, 4)], [rares.length ? rares[0] : recolte(L), 1], [base, 2], [debris.length ? debris[tourA % debris.length] : undefined, 2]]);
      } else if (eq.qualite === 'artisan') ecrire(o, metier, 1, [[bete(), alea.entier(3, 4)], [bete(), 2], [recolte(L), alea.entier(2, 4)], [base, 2],
        [eq.emplacement === 'tablier' ? rares[0] : eq.emplacement === 'toque' && commune('saunier', L) === 'craie-d-ardoise' ? 'craie-d-ardoise' : undefined, 1]]);
      else ecrire(o, metier, 1, [[bete(), alea.entier(2, 3)], [recolte(L), 3], [base, 1], [bete(), 1]]);
    } else if (o.type === 'cle') {
      const croute = o.icone.forme === 'cle-croute' || L < 20;
      ecrire(o, croute ? 'cuisinier' : 'outilleur', 1, [[L < 10 ? 'ficelle-de-cuisine' : croute ? 'pate-a-cle' : 'ebauche-de-cle', 1], [bete(), 2], [recolte(L), 2]]);
    } else if (o.type === 'consommable') {
      const soin = o.consommable!.effets[0]?.type === 'soin', pain = o.consommable!.usage === 'les-deux';
      if (pain) ecrire(o, 'cuisinier', 4, [[commune('moissonneur', L), 3], [recolte(L), 2], [bete(), 1]]);
      else if (soin) ecrire(o, 'cuisinier', 2, [[recolte(L, 'cueilleur'), 3], [commune('cueilleur', L), 2], [bete(), 1]]);
      else ecrire(o, 'cuisinier', 1, [[recolte(L), 3], [bete(), 2], [commune('moissonneur', L), 2], ['sel-gris', 1]]);
    }
  }
  // Rien ne reste sur les bras : une ressource qui ne sert nulle part rejoint la recette la plus courte.
  const servis = new Set([...a.recettes.flatMap(r => r.ingredients.map(g => g.objet)), ...a.annonces.filter(q => !q.classe).flatMap(q => q.faire.flat()).map(t => /^rapporter\s+(\S+)/.exec(t.trim())?.[1] ?? '')]);
  for (const o of a.propres) if (o.type === 'ressource' && !servis.has(o.id)) {
    const des = o.sousType === 'boss' ? a.n1 : Math.max(a.n0, a.recoltes.find(r => r.objet === o.id)?.niveau ?? a.n0);
    const r = a.recettes.filter(x => x.niveau >= des && x.ingredients.length < 7).sort((x, y) => x.ingredients.length - y.ingredients.length || y.niveau - x.niveau)[0];
    if (r) { r.ingredients.push({ objet: o.id, n: o.sousType === 'boss' ? 1 : 2 }); r.xp = Math.round((10 + r.niveau) * (0.6 + 0.2 * r.ingredients.length)); }
  }
}

// ---------------------------------------------------------------------------------------------------------------------
// Boutiques
// ---------------------------------------------------------------------------------------------------------------------

/** L'étal du marchand (vivres, trouvailles de l'auteur, de quoi fabriquer) et le guichet du gardien, qui vend la clé. */
export function monterBoutiques(a: Atelier): void {
  const vivres = (test: (o: ObjetDef) => boolean, n: number) => a.communs.objets.filter(o => o.type === 'consommable' && o.niveau <= a.n1 && test(o)).sort((x, y) => y.niveau - x.niveau).slice(0, n).map(o => o.id).reverse();
  const soin = (o: ObjetDef) => o.consommable!.effets[0]?.type === 'soin';
  const base = [...vivres(o => soin(o) && o.consommable!.usage === 'les-deux', 2), ...vivres(o => soin(o) && o.consommable!.usage === 'hors-combat', 1), 'retour-au-four'];
  const trouvailles = a.propres.filter(o => { const n = (a.f.nouveaux ?? []).find(x => (x.id ?? slug(x.nom)) === o.id); return n && (n.vendu ?? o.type === 'consommable'); }).map(o => o.id);
  const outils = ['ficelle-de-cuisine', 'sel-gris', ...(a.n1 >= 20 ? ['ebauche-de-cle'] : a.n1 >= 10 ? ['pate-a-cle'] : [])];
  const personnes = [...new Set([...(a.k.pnj ?? []).map(p => p.id), ...Object.keys(a.f.pnj ?? {})])].map(id => ({ id, k: a.k.pnj?.find(p => p.id === id), f: a.f.pnj?.[id] }));
  let etals = 0, guichets = 0;
  for (const p of personnes) {
    const role = p.f?.role ?? p.k?.role, champ = `pnj.${p.id}.vend`, vend = p.f?.vend ?? [], nom = p.f?.nom ?? p.k?.nom ?? p.id;
    if (role !== 'marchand' && role !== 'donjon' && !vend.length) continue;
    const commune = vend.length === 1 ? /^boutique\s+(\S+)$/.exec(vend[0]!.trim())?.[1] : undefined;
    if (commune) { a.tient.set(p.id, commune); continue; }
    const cles = role === 'donjon' ? a.donjons.filter(d => a.donjons.length < 2 || d.carte === (p.f?.carte ?? p.k?.carte)).map(d => d.cle?.id).filter(id => !!id) as string[] : [];
    if (role === 'marchand' && etals && !vend.length) { a.carnet.faute(champ, `« ${nom} » n'a rien à vendre`, 'Le premier marchand de la zone a un étal tout prêt ; les suivants disent ce qu\'ils vendent : "vend": ["objet", "objet prix 40"].'); continue; }
    const articles = (role === 'marchand' && !etals ? [...base, ...trouvailles, ...outils] : cles).map((objet): { objet: string; prix?: number } => ({ objet }));
    vend.forEach((brut, i) => {
      const m = /^(.*?)(?:\s+prix\s+(\d+))?$/.exec(brut.trim())!, objet = idObjet(a, m[1]!, `${champ}[${i}]`), deja = articles.find(x => x.objet === objet);
      if (deja) { if (m[2]) deja.prix = Number(m[2]); } else articles.push({ objet, ...(m[2] ? { prix: Number(m[2]) } : {}) });
    });
    if (!articles.length) continue;
    const id = role === 'marchand' && !etals ? `${a.zone}.etal` : role === 'donjon' && !guichets ? `${a.zone}.guichet` : `${a.zone}.chez-${p.id}`;
    if (role === 'marchand') etals++; else if (role === 'donjon') guichets++;
    a.boutiques.push({ id, nom: insecables(`${role === 'donjon' ? 'Le guichet' : 'L\'étal'} ${de(nom)}`), articles, rachete: role === 'marchand' ? 'tout' : ['ressource'] });
    a.tient.set(p.id, id);
  }
}
