// Le joueur virtuel : il part du premier niveau et mène toutes les quêtes du jeu, sans écran, avec les vraies règles. Il marche de carte en carte, prend les
// passages ouverts, parle en essayant toutes les réponses, récolte, achète, fabrique et entre dans les donjons avec leur clé. Seuls les combats sont gagnés
// d'office. Il dit ce qui coince : une quête sans fin, un lieu où rien ne mène, un objet que personne ne donne, une corvée trop longue.
//
//   npx tsx outils/parcours.ts [--detail]                    toute l'histoire, avec un Levainqueur
//   npx tsx outils/parcours.ts --classes [--detail]          les quêtes de classe, avec un artisan de chaque métier
import { pathToFileURL } from 'node:url';
import { chargerDisque } from './charge-disque';
import { systeme } from '../src/systeme';
import { gagnerXpMetier } from '../src/systeme/metiers';
import { CHASSE } from '../src/systeme/constantes';
import { quiMeneA } from '../src/systeme/quetes';
import { classeDeQuete } from '../src/systeme/sorts';
import { monde } from '../src/monde';
import { combat, courbe } from '../src/combat';
import { verifierFin } from '../src/combat/chute';
import { E } from '../src/combat/interne';
import { groupeBoss } from '../src/combat/monstres';
import { COMBAT } from './courbes';
import { D, contenuCourant } from '../src/donnees';
import { jeu } from '../src/noyau/jeu';
import type { ArtisanCombat, MonstreCombat } from '../src/combat/types';
import type { ContexteCombat, ResultatFinDeCombat } from '../src/types/api';
import { CLASSES, type Bord, type ClasseId } from '../src/types/commun';
import type { ActionDialogue, BoutiqueDef, MetierId, MoyenVoyage, ObjectifDef, QueteDef, SecretDef } from '../src/types/contenu';
import type { Artisan, Compte } from '../src/types/etat';

export interface Ennui { quete: string; etape: string; quoi: string }
export interface Bilan {
  /** Ce qui empêche de finir une quête. */
  blocages: Ennui[];
  /** Ce qui se fait, mais en y passant trop de temps. */
  corvees: Ennui[];
  /** Quêtes jamais proposées, avec la raison. */
  jamais: { quete: string; raison: string }[];
  finies: string[];
  /** Cartes où l'on ne va jamais, habitants qu'on ne voit jamais. */
  cartesPerdues: string[];
  habitantsPerdus: string[];
  /** Secrets qu'on ne peut plus percer une fois l'histoire finie, avec la raison. */
  secretsPerdus: { secret: string; raison: string }[];
  /** Niveau de l'artisan quand il a pu entrer dans chaque zone pour la première fois. */
  acces: Record<string, number>;
  /** Expérience gagnée hors des quêtes, par niveau : ce qu'il reste à prendre dans les combats libres. */
  appoint: Record<number, number>;
  combats: number;
}

const BORDS: Bord[] = ['N', 'E', 'S', 'O'], HEURE = 60, NIVEAU_MAX = 200, PATIENCE = 60;
/** Au-delà, demander tant de combats pour un seul objet ennuie. */
const COMBATS_SUPPORTABLES = 12;
/** Le geste de son métier, à peu près une fois par combat ordinaire. */
const GESTES_PAR_COMBAT = 1;
const PRE = { nom: 'Pré', lignes: Array<string>(18).fill('.'.repeat(18)), departs: [{ artisans: [4, 6, 8, 10].map((x): [number, number] => [x, 15]), monstres: Array.from({ length: 16 }, (_, i): [number, number] => [1 + 2 * (i % 8), 2 + 2 * Math.floor(i / 8)]) }] };
const rayon = (id: string | undefined): BoutiqueDef['articles'] => D.tout.boutiques.find(b => b.id === id)?.articles ?? [];
const estSalle = (carte: string): boolean => { const r = D.existe('carte', carte) ? D.carte(carte).carte.role : ''; return r === 'salle' || r === 'boss'; };

export class Joueur {
  private partie: Compte = systeme.nouveauCompte();
  get compte(): Compte { return this.partie; }
  /** Des gestes comme « s'équiper » préviennent la partie en cours : c'est toujours celle-ci. */
  set compte(c: Compte) { this.partie = c; jeu.installer(c); }
  readonly bilan: Bilan = { blocages: [], corvees: [], jamais: [], finies: [], cartesPerdues: [], habitantsPerdus: [], secretsPerdus: [], acces: {}, appoint: {}, combats: 0 };
  private graine = 0;
  private q: QueteDef | null = null;
  private readonly vues = new Set<string>();
  private readonly vus = new Set<string>();
  /** `genres` : ne mener que ces quêtes-là. */
  constructor(private readonly dire: (texte: string) => void = () => undefined, classe: ClasseId = 'levainqueur', private readonly genres?: readonly QueteDef['type'][]) {
    jeu.sansSauvegarde();
    this.compte = this.partie;
    systeme.creerArtisan(this.compte, { nom: 'Essai', classe, apparence: { sexe: 'f' } as Artisan['apparence'], niveau: 1 });
  }
  get a(): Artisan { return systeme.brigade(this.compte)[0]!; }

  // --- Aller -----------------------------------------------------------------------------------------------------------------------------------------------

  /** Toutes les cartes où mènent la marche et les passages ouverts, depuis ici et depuis les fours allumés. */
  atteintes(): Set<string> {
    const vues = new Set<string>([this.a.position.carte, ...this.compte.monde.fours]);
    for (const c of vues) {
      for (const b of BORDS) { const v = monde.voisine(c, b); if (v) vues.add(v); }
      for (const p of monde.passages(this.compte, c)) if (p.possible && p.passage.vers && !estSalle(p.passage.vers) && (p.passage.prix ?? 0) <= this.a.ble) vues.add(p.passage.vers);
    }
    for (const c of vues) { this.vues.add(c); if (D.existe('carte', c)) this.bilan.acces[monde.zoneDe(c).id] ??= this.a.niveau; }
    return vues;
  }
  private aller(carte: string): string | null {
    if (this.a.position.carte !== carte) {
      if (!this.atteintes().has(carte)) return `« ${carte} » : aucun chemin n'y mène`;
      const r = systeme.arriver(this.compte, { carte });
      if (!r.ok) return r.raison ?? 'voyage refusé';
    }
    if (D.carte(carte).carte.role === 'village') systeme.allumerFour(this.compte, carte);
    return null;
  }
  private trouver(id: string): string | null {
    if (!D.existe('pnj', id)) return `l'habitant « ${id} » n'existe pas`;
    const p = D.pnj(id), la = () => !p.condition || systeme.evaluer(p.condition, this.compte, this.a);
    for (let h = 0; h < 24 && !la(); h++) systeme.avancerTemps(this.compte, HEURE);
    return la() ? this.aller(p.carte) : `« ${p.nom} » n'est pas là : ${systeme.expliquer(p.condition!, this.compte, this.a)}`;
  }

  // --- Parler ---------------------------------------------------------------------------------------------------------------------------------------------

  /** Parle à quelqu'un en essayant toutes les réponses, jusqu'à celle qui mène au but. La partie garde ce chemin-là, et lui seul. */
  private converser(id: string, but: (c: Compte, effets: readonly ActionDialogue[]) => boolean): string | null {
    const absent = this.trouver(id);
    if (absent) return absent;
    this.vus.add(id);
    const debut = structuredClone(this.compte), moi = (c: Compte): Artisan => systeme.brigade(c)[0]!, d = systeme.dialogue(debut, moi(debut), D.pnj(id));
    if (but(debut, [])) { this.compte = debut; return null; }
    const pile: { c: Compte; noeud?: string }[] = [{ c: debut }], vus = new Set<string>();
    let essais = 0;
    while (pile.length && essais < 600) {
      const { c, noeud } = pile.pop()!, n = systeme.noeudDialogue(c, moi(c), d, noeud);
      if (!n) continue;
      for (const r of n.reponses) {
        const k = structuredClone(c);
        essais++;
        const { effets } = r.actions ? systeme.executer(k, moi(k), r.actions) : { effets: [] };
        if (but(k, effets)) { this.compte = k; return null; }
        const cle = `${r.vers}|${JSON.stringify(moi(k).quetes)}|${moi(k).sac.length}`;
        if (r.vers && !r.actions?.some(x => x.type === 'fin') && !vus.has(cle)) { vus.add(cle); pile.push({ c: k, noeud: r.vers }); }
      }
    }
    return `aucune réponse de « ${D.pnj(id).nom} » ne fait avancer`;
  }

  // --- Se battre ------------------------------------------------------------------------------------------------------------------------------------------

  /** Un vrai combat, gagné sans être joué : le butin, l'expérience et les quêtes se comptent comme d'habitude. */
  private gagner(monstres: MonstreCombat[], contexte: ContexteCombat, options: Record<string, unknown> = {}, commande?: string, artisans?: ArtisanCombat[]): ResultatFinDeCombat | null {
    for (let essai = 0; essai < 80; essai++) {
      const etat = combat.creerCombat({
        carte: PRE, graine: `parcours-${++this.graine}`, artisans: artisans ?? systeme.brigade(this.compte).map(a => systeme.preparerCombat(a, 'ia')), monstres: structuredClone(monstres), ...(contexte.boss ? { boss: contexte.boss } : {}),
        options: { ...(commande ? {} : { commande: 'aucune' }), ...options }
      } as never), e = E(etat);
      if (commande && !combat.choisirCommande(etat, commande).ok) continue;
      combat.commencer(etat);
      for (const c of e.combattants) if (c.camp === 'monstres') { c.vivant = false; c.victuailles = 0; }
      e.interne.gestes = { [this.a.id]: GESTES_PAR_COMBAT };
      verifierFin(e, []);
      this.bilan.combats++;
      const r = systeme.finDeCombat(this.compte, etat, contexte);
      this.a.victuailles = systeme.caracteristiques(this.a).victuaillesMax;
      return r;
    }
    return null;
  }
  /** Bat des groupes qui conviennent, là où ils se promènent vraiment, jusqu'à ce que `fini` soit vrai. Rend le nombre de combats, ou la raison de l'échec. */
  private chasser(bon: (monstre: string) => boolean, fini: () => boolean, max: number, commande?: string): number | string {
    const zones = D.tout.zones.filter(z => [...z.monstres, ...z.rares, ...z.groupes.flatMap(g => g.composition)].some(bon)), ici = this.q?.zone;
    if (!zones.length) return 'aucun pays ne l\'abrite';
    // Le pays de la quête d'abord, puis ceux à sa mesure : personne ne va faire ses gammes chez des monstres de cent niveaux de plus
    const ecart = ([a, b]: readonly [number, number] = [1, 200]): number => Math.max(a - this.a.niveau, this.a.niveau - b, 0);
    zones.sort((x, y) => Number(y.id === ici) - Number(x.id === ici) || ecart(x.niveaux ?? undefined) - ecart(y.niveaux ?? undefined));
    const ouvertes = this.atteintes();
    let faits = 0, raison = 'on ne peut pas y aller';
    for (const z of zones) {
      const cartes = z.cartes.map(c => c.id).filter(c => ouvertes.has(c));
      if (!cartes.length) continue;
      raison = 'il ne se montre jamais';
      for (let tour = 0; tour < PATIENCE; tour++) {
        for (const c of cartes) for (const g of monde.groupes(this.compte, c).filter(g => g.membres.some(m => bon(m.monstre)))) {
          this.aller(c);
          this.gagner(g.membres.map((m, i) => combat.instancierMonstre(D.monstre(m.monstre), m.niveau, `${m.monstre}-${i}`)), { carteId: c, groupe: g.uid, arrivage: 0, bonusCommande: {} }, {}, commande);
          faits++;
          if (fini()) return faits;
          if (faits >= max) return `toujours pas après ${faits} combats`;
        }
        for (const c of cartes) for (const g of monde.groupes(this.compte, c)) monde.groupeVaincu(this.compte, c, g.uid);
        systeme.avancerTemps(this.compte, 5 * HEURE);
      }
    }
    return raison;
  }
  private donjon(id: string): string | null {
    const d = D.donjon(id), cle = D.existe('objet', d.cle) ? this.obtenir(d.cle, 1) : null;
    if (cle) return `la clé « ${d.cle} » : ${cle}`;
    const porte = this.aller(d.porte.carte);
    if (porte) return porte;
    const r = systeme.entrerDonjon(this.compte, id, 0);
    if (!r.ok) return r.raison ?? 'porte fermée';
    for (let i = 0; i < 20; i++) {
      const c = systeme.combatDonjon(this.compte);
      if (!c) break;
      this.gagner(c.monstres, c.contexte, c.options as Record<string, unknown>);
      if (systeme.salleSuivante(this.compte).type === 'fini') return null;
    }
    return 'le donjon ne finit pas';
  }

  /** Un boss sans donjon se défie de vive voix : il faut que quelqu'un mène à lui. */
  private defier(boss: string): string | null {
    const mene = (d: { reponses: readonly { actions?: readonly ActionDialogue[] }[] }[]) => d.some(n => n.reponses.some(r => r.actions?.some(x => x.type === 'combat' && x.groupe.includes(boss)))), raisons: string[] = [];
    for (const p of D.tout.pnj.filter(p => mene(contenuCourant().dialogues.get(p.dialogue)?.noeuds ?? []))) {
      const r = this.converser(p.id, (_, effets) => effets.some(x => x.type === 'combat' && x.groupe.includes(boss)));
      if (r) { raisons.push(r); continue; }
      const c = boss === 'moineau-prix' ? systeme.combatImplantation(this.compte) : { monstres: groupeBoss(D.boss(boss), systeme.brigade(this.compte).length), contexte: { carteId: this.a.position.carte, boss, arrivage: 0 } as ContexteCombat, options: {} };
      if (!c) return 'il ne répond pas au défi';
      this.gagner(c.monstres, c.contexte, c.options as Record<string, unknown>);
      return null;
    }
    return raisons.join(' ; ') || 'personne ne mène à lui';
  }
  /** Le duel se lance de vive voix, chez le maître ; seul le meneur y va. */
  private duel(pnj: string, fait: () => boolean): string | null {
    const r = this.converser(pnj, (_, effets) => effets.some(x => x.type === 'duel' && x.pnj === pnj)), c = r ? null : systeme.combatDuel(this.compte, pnj);
    if (!c) return r ?? 'le maître ne relève pas le défi';
    this.gagner(c.monstres, c.contexte, c.options as Record<string, unknown>, undefined, c.artisans);
    return fait() ? null : 'le duel gagné ne compte pas';
  }

  /** Une Mise à prix : les affiches demandées de vive voix, puis le premier monstre du mur, là où il se cache. */
  private arreter(): string | null {
    const qui = quiMeneA('ouvrir:primes')[0], refus = !qui ? 'personne ne montre les affiches' : this.converser(qui, (_, effets) => effets.some(x => x.type === 'ouvrir' && x.panneau === 'primes'));
    if (refus) return refus;
    const a = systeme.collerAffiches(this.compte)?.avis.find(x => !x.fait);
    if (!a) return 'aucune affiche au mur';
    const loin = this.aller(a.carte), g = loin ? null : monde.groupes(this.compte, a.carte).find(x => systeme.avisDuGroupe(this.compte, a.carte, x.uid));
    if (!g) return loin ?? 'le monstre de l\'affiche n\'est pas là';
    this.gagner(g.membres.map((x, i) => combat.instancierMonstre(D.monstre(x.monstre), x.niveau, `${x.monstre}-${i}`)), { carteId: a.carte, groupe: g.uid, arrivage: 0, bonusCommande: {} });
    return null;
  }

  /** Une chasse aux Tresses d'or : une piste demandée de vive voix, chaque décor fouillé, puis la malle. */
  private pister(fait: () => boolean): string | null {
    for (let k = 0; k < 6 && !fait(); k++) {
      const qui = quiMeneA('ouvrir:chasse')[0], refus = !qui ? 'personne ne donne de piste' : systeme.chasse(this.compte) ? null
        : this.converser(qui, (_, effets) => effets.some(x => x.type === 'ouvrir' && x.panneau === 'chasse')) ?? (r => (r.ok ? null : r.raison ?? 'pas de piste'))(systeme.commencerChasse(this.compte, false));
      if (refus) return refus;
      for (let c = systeme.chasse(this.compte); c?.indice; c = systeme.chasse(this.compte)) {
        const x = this.aller(c.indice.carte) ?? (r => (r.ok ? null : r.raison ?? 'fouille refusée'))(systeme.fouiller(this.compte, this.a, c.indice.decor));
        if (x) return x;
      }
      const m = systeme.chasse(this.compte)?.malle, g = m && monde.groupes(this.compte, m.carte).find(x => x.membres[0]!.monstre === CHASSE.malle), loin = m ? this.aller(m.carte) : null;
      if (!m || !g) return 'aucune malle au bout de la piste';
      if (loin) return loin;
      this.gagner(g.membres.map((x, i) => combat.instancierMonstre(D.monstre(x.monstre), x.niveau, `${x.monstre}-${i}`)), { carteId: m.carte, groupe: g.uid, arrivage: 0, bonusCommande: {} });
    }
    return fait() ? null : 'la malle ouverte ne compte pas';
  }

  // --- Trouver un objet ------------------------------------------------------------------------------------------------------------------------------------

  private readonly metiers = new Map<string, number>();
  private savoir(metier: MetierId, niveau: number): void {
    if (systeme.niveauMetier(this.a, metier) >= niveau) return;
    const n = this.q ? Math.max(1, this.q.niveau) : this.a.niveau;
    if (this.q && niveau > Math.max(1, n)) this.corvee(`demande ${metier} au niveau ${niveau}, alors que la quête est de niveau ${n}`);
    this.metiers.set(metier, niveau);
    for (let i = 0; i < 4000 && systeme.niveauMetier(this.a, metier) < niveau; i++) gagnerXpMetier(this.compte, this.a, metier, 200);
  }
  /** Réunit n exemplaires d'un objet par un vrai moyen du jeu : boutique, récolte, butin, recette. Rend la raison de l'échec, ou null. */
  obtenir(ref: string, n: number, pile: readonly string[] = []): string | null {
    const manque = () => n - systeme.compter(this.a, ref), ici = this.q?.zone;
    if (manque() <= 0) return null;
    if (!D.existe('objet', ref)) return `l'objet « ${ref} » n'existe pas`;
    if (pile.includes(ref) || pile.length > 5) return 'sa recette tourne en rond';
    const raisons: string[] = [], zoneDuPnj = (id: string) => monde.zoneDe(D.pnj(id).carte).id;
    const butin = (m: { butin: readonly { objet: string; quete?: string }[] }) => m.butin.some(b => b.objet === ref && (!b.quete || this.a.quetes[b.quete]?.etat === 'encours'));
    const moyens: { pres: boolean; rang: number; faire: () => string | null }[] = [];
    for (const p of D.tout.pnj) {
      if (!rayon(p.boutique).some(x => x.objet === ref)) continue;
      moyens.push({ pres: zoneDuPnj(p.id) === ici, rang: 2, faire: () => {
        const absent = this.trouver(p.id);
        if (absent) return absent;
        for (let i = 0; i < 30 && manque() > 0; i++) {
          const x = systeme.boutique(p.boutique!).articles.find(y => y.objet.id === ref);
          if (!x) return 'plus en rayon';
          this.a.ble += x.prix * manque();
          const r = systeme.acheter(this.compte, this.a, p.boutique!, ref, Math.min(manque(), x.stock ?? 99, 99));
          if (!r.ok) { if (x.stock === 0) systeme.avancerTemps(this.compte, 24 * HEURE); else return r.raison ?? 'vente refusée'; }
        }
        return manque() > 0 ? 'stock trop petit' : null;
      } });
    }
    for (const r of D.tout.recoltes) if (r.objet === ref) for (const z of D.tout.zones.filter(z => z.recoltes.some(x => x.ressource === r.id))) moyens.push({ pres: z.id === ici, rang: 0, faire: () => this.recolter(x => x === r.id, () => manque() <= 0, z.id) });
    const zones = D.tout.zones.filter(z => [...z.monstres, ...z.rares].some(m => D.existe('monstre', m) && butin(D.monstre(m))));
    if (zones.length) moyens.push({ pres: zones.some(z => z.id === ici), rang: 1, faire: () => {
      const r = this.chasser(m => D.existe('monstre', m) && butin(D.monstre(m)), () => manque() <= 0, 80);
      if (typeof r === 'string') return r;
      if (r > COMBATS_SUPPORTABLES) this.corvee(`${r} combats pour ${n} × « ${D.objet(ref).nom} »`);
      return null;
    } });
    for (const d of D.tout.donjons) if ((D.existe('boss', d.boss) && butin(D.boss(d.boss))) || d.salles.some(s => s.groupes.flat().some(m => D.existe('monstre', m) && butin(D.monstre(m))))) moyens.push({ pres: d.zone === ici, rang: 4, faire: () => {
      if (pile.includes(`donjon:${d.id}`)) return 'il faut déjà l\'avoir pour l\'avoir';
      for (let i = 0; i < 12 && manque() > 0; i++) { const e = this.donjon(d.id); if (e) return e; }
      return manque() > 0 ? 'le donjon ne le donne pas' : null;
    } });
    for (const r of D.tout.recettes) if (r.objet === ref) moyens.push({ pres: false, rang: 3, faire: () => {
      this.savoir(r.metier, r.niveau);
      const fois = Math.ceil(manque() / Math.max(1, r.quantite));
      for (const i of r.ingredients) { const e = this.obtenir(i.objet, i.n * fois, [...pile, ref]); if (e) return `« ${i.objet} » : ${e}`; }
      const f = systeme.fabriquer(this.compte, this.a, r.id, fois);
      return f.ok ? null : f.raison ?? 'recette refusée';
    } });
    moyens.sort((x, y) => Number(y.pres) - Number(x.pres) || x.rang - y.rang);
    for (const m of moyens) { const e = m.faire(); if (!e) return null; raisons.push(e); }
    return moyens.length ? raisons.slice(0, 3).join(' ; ') : 'personne ne le donne';
  }
  private recolter(bon: (ressource: string, metier: MetierId) => boolean, fini: () => boolean, zone?: string | null): string | null {
    const ouvertes = this.atteintes(), cartes = D.tout.zones.flatMap(z => z.cartes.map(c => ({ z: z.id, c: c.id }))).filter(x => ouvertes.has(x.c)).sort((x, y) => Number(y.z === zone) - Number(x.z === zone));
    let tours = 0;
    for (; tours < 40; tours++) {
      let vu = false;
      for (const { c, z } of cartes) {
        if (zone && z !== zone && vu) break;
        for (const p of monde.pointsDeRecolte(this.compte, c)) if (bon(p.ressource.id, p.ressource.metier)) {
          vu = true;
          if (!p.pleine) continue;
          this.savoir(p.ressource.metier, p.ressource.niveau);
          this.aller(c);
          systeme.recolter(this.compte, this.a, c, p.uid);
          if (fini()) { if (tours > 6) this.corvee(`${tours} repousses à attendre`); return null; }
        }
      }
      if (!vu) return 'il n\'en pousse nulle part où l\'on puisse aller';
      systeme.avancerTemps(this.compte, 5 * HEURE);
    }
    return 'il en pousse trop peu';
  }

  // --- Une étape -------------------------------------------------------------------------------------------------------------------------------------------

  private corvee(quoi: string): void { this.bilan.corvees.push({ quete: this.q?.id ?? '', etape: this.a.quetes[this.q?.id ?? '']?.etape ?? '', quoi }); }
  private realiser(q: QueteDef, o: ObjectifDef, i: number): string | null {
    const e = () => this.a.quetes[q.id]!, etape = e().etape, total = o.type === 'niveau' ? o.niveau : 'n' in o ? o.n : 1;
    const bon = (c: Compte): boolean => { const x = systeme.brigade(c)[0]!.quetes[q.id]!; return x.etat === 'faite' || x.etape !== etape || (x.compteurs[i] ?? 0) >= total; };
    const fait = () => bon(this.compte);
    switch (o.type) {
      case 'parler': return this.converser(o.pnj, bon);
      case 'rapporter': {
        // Tout ce que l'étape demande de rapporter se réunit d'abord : la même personne ne prend pas un lot à moitié
        for (const x of q.etapes.find(y => y.id === etape)!.objectifs) if (x.type === 'rapporter') { const r = this.obtenir(x.objet, x.n); if (r) return r; }
        return this.converser(o.a ?? q.donneur, bon);
      }
      case 'visiter': return this.aller(o.carte);
      case 'niveau': this.monter(o.niveau); return null;
      case 'tuer': case 'vaincre-groupe': {
        const vise = (m: string) => (o.type === 'vaincre-groupe' ? D.zone(q.zone!).monstres.includes(m) : o.monstre ? m === o.monstre : D.existe('monstre', m) && D.monstre(m).famille === o.famille);
        const r = this.chasser(vise, fait, 80);
        if (typeof r === 'number') { if (r > COMBATS_SUPPORTABLES) this.corvee(`${r} combats pour un seul objectif`); return null; }
        const d = D.tout.donjons.find(x => x.salles.some(s => s.groupes.flat().some(vise)));
        if (!d) return r;
        for (let k = 0; k < 6 && !fait(); k++) { const x = this.donjon(d.id); if (x) return x; }
        return fait() ? null : r;
      }
      case 'vaincre-boss': case 'donjon': {
        const d = D.tout.donjons.find(x => (o.type === 'donjon' ? x.id === o.donjon : x.boss === o.boss));
        return d ? this.donjon(d.id) : o.type === 'vaincre-boss' ? this.defier(o.boss) : 'aucun donjon ne correspond';
      }
      case 'recolter': return this.recolter((r, m) => (!o.ressource || r === o.ressource) && (!o.metier || m === o.metier), fait, q.zone);
      case 'fabriquer': {
        const l = D.tout.recettes.filter(r => (!o.objet || r.objet === o.objet) && (!o.metier || r.metier === o.metier)).sort((x, y) => x.niveau - y.niveau);
        if (!l.length) return 'aucune recette';
        const raisons: string[] = [];
        for (const r of l.slice(0, 6)) {
          this.savoir(r.metier, r.niveau);
          for (let k = 0; k < 60 && !fait(); k++) {
            const x = r.ingredients.map(g => this.obtenir(g.objet, g.n, [r.objet])).find(Boolean), f = x ? { ok: false, raison: x } : systeme.fabriquer(this.compte, this.a, r.id, 1);
            if (!f.ok) { raisons.push(f.raison ?? 'refusée'); break; }
          }
          if (fait()) return null;
        }
        return raisons.slice(0, 2).join(' ; ') || 'recette sans effet';
      }
      case 'voyager': return this.voyager(o.moyen, fait);
      case 'equiper': {
        const refs = o.panoplie ? D.panoplie(o.panoplie).pieces : [o.objet!];
        for (const r of refs) {
          const x = this.obtenir(r, 1);
          if (x) return `« ${r} » : ${x}`;
          if (D.objet(r).niveau > this.a.niveau) return `« ${D.objet(r).nom} » se porte au niveau ${D.objet(r).niveau}, la quête commence au niveau ${this.a.niveau}`;
          const y = systeme.equiper(this.a, this.a.sac.find(s => s.ref === r)?.uid ?? '');
          if (!y.ok && !fait()) return y.raison ?? 'ne se porte pas';
        }
        return fait() ? null : 'le porter ne compte pas';
      }
      case 'commande': { const r = this.chasser(m => D.existe('monstre', m) && (!q.zone || D.zone(q.zone).monstres.includes(m)), fait, 40, o.commande ?? 'fait-minute'); return typeof r === 'number' ? null : r; }
      case 'ville': return this.ville(o.geste, fait);
      case 'duel': return this.duel(o.pnj, fait);
      case 'chasse': return this.pister(fait);
      case 'geste': { const r = this.chasser(() => true, fait, 80); if (typeof r === 'string') return r; if (r > COMBATS_SUPPORTABLES) this.corvee(`${r} combats pour faire ${o.n} fois le geste du métier`); return null; }
    }
  }
  private voyager(moyen: MoyenVoyage, fait: () => boolean): string | null {
    if (moyen === 'retour-au-four') { const r = systeme.retourAuFour(this.compte, this.a); return r.ok ? null : r.raison ?? 'refusé'; }
    for (let k = 0; k < 6 && !fait(); k++) {
      const ouvertes = this.atteintes(), ici = this.q?.zone;
      if (moyen === 'four-banal') {
        const l = [...ouvertes].filter(c => D.carte(c).carte.role === 'village').slice(0, 2);
        if (l.length < 2) return 'un seul four à portée';
        for (const c of l) this.aller(c);
        this.a.ble += 5000;
        const r = systeme.voyagerParFour(this.compte, l.find(c => c !== this.a.position.carte)!);
        if (!r.ok) return r.raison ?? 'four refusé';
        continue;
      }
      const l = [...ouvertes].flatMap(c => monde.passages(this.compte, c).filter(p => p.passage.moyen === moyen).map(p => ({ c, p }))).sort((x, y) => Number(monde.zoneDe(y.c).id === ici) - Number(monde.zoneDe(x.c).id === ici));
      const x = l.find(y => y.p.possible);
      if (!x) return l.length ? `« ${l[0]!.p.passage.texte} » reste fermé : ${l[0]!.p.raison}` : `aucun passage « ${moyen} »`;
      const r = this.aller(x.c) ?? (y => (y.ok ? null : y.raison ?? 'refusé'))(systeme.arriver(this.compte, { carte: x.p.passage.vers, moyen, ...(x.p.passage.prix ? { prix: x.p.passage.prix } : {}) }));
      if (r) return r;
    }
    return fait() ? null : 'le voyage ne compte pas';
  }
  private ville(geste: 'vendre' | 'acheter' | 'livrer' | 'concours' | 'prime', fait: () => boolean): string | null {
    for (let k = 0; k < 40 && !fait(); k++) {
      if (geste === 'concours') {
        const c = systeme.concours(this.compte) as { adversaires?: { id: string }[] }, x = c.adversaires?.[0] && systeme.combatConcours(this.compte, c.adversaires[0].id);
        if (!x) return 'personne à défier';
        const f = x as unknown as { monstres: MonstreCombat[]; contexte: ContexteCombat; options?: Record<string, unknown> };
        this.gagner(f.monstres, f.contexte, f.options);
      } else if (geste === 'prime') {
        const e = this.arreter();
        if (e) return e;
      } else if (geste === 'livrer') {
        const c = systeme.commandeDuJour(this.compte), e = this.obtenir(c.objet.id, c.n);
        if (e) return `la commande « ${c.objet.nom} » : ${e}`;
        const r = systeme.livrerCommande(this.compte, this.a) as { ok: boolean; raison?: string };
        if (!r.ok) return r.raison ?? 'livraison refusée';
        if (!fait()) systeme.avancerTemps(this.compte, 24 * HEURE);
      } else {
        const p = D.tout.pnj.find(x => rayon(x.boutique).length && !this.trouver(x.id));
        if (!p) return 'aucune boutique ouverte';
        const article = systeme.boutique(p.boutique!).articles.find(x => x.possible || x.prix > this.a.ble)!;
        this.a.ble += article.prix;
        const r = systeme.acheter(this.compte, this.a, p.boutique!, article.objet.id, 1);
        if (!r.ok) return r.raison ?? 'achat refusé';
        if (geste === 'vendre') { const v = systeme.vendre(this.compte, this.a, this.a.sac.find(s => s.ref === article.objet.id)!.uid, 1); if (!v.ok) return v.raison ?? 'vente refusée'; }
      }
    }
    return fait() ? null : 'le geste ne compte pas';
  }

  // --- Toute l'histoire ------------------------------------------------------------------------------------------------------------------------------------

  monter(niveau: number): void {
    while (this.a.niveau < niveau) {
      const n = this.a.niveau, faut = systeme.xpNiveau(n + 1) - this.a.xp;
      systeme.gagnerXp(this.compte, this.a, Math.max(1, faut));
      this.bilan.appoint[n] = (this.bilan.appoint[n] ?? 0) + Math.max(0, faut);
      if (this.a.niveau === n) { this.a.niveau = n + 1; }
    }
  }
  /** Qui se montre en ce moment, dans tous les lieux ouverts. */
  private regarder(): void {
    const ouvertes = this.atteintes();
    for (const p of D.tout.pnj) if (ouvertes.has(p.carte) && !this.vus.has(p.id) && (!p.condition || systeme.evaluer(p.condition, this.compte, this.a))) this.vus.add(p.id);
  }
  private mener(q: QueteDef): string | null {
    this.q = q;
    const pris = this.converser(q.donneur, c => systeme.brigade(c)[0]!.quetes[q.id]?.etat === 'encours');
    if (pris) return `la prendre : ${pris}`;
    this.monter(q.niveau);
    for (let k = 0; k < 60; k++) {
      const e = this.a.quetes[q.id]!;
      if (e.etat === 'faite') return null;
      this.regarder();
      const p = systeme.progression(this.a, q.id)!, reste = p.objectifs.map((o, i) => (o.def.type === 'rapporter' ? (e.compteurs[i] ?? 0) : o.fait) < o.total), i = p.objectifs.findIndex((o, k) => reste[k] && o.def.type !== 'parler' && o.def.type !== 'rapporter'), j = i >= 0 ? i : reste.indexOf(true);
      if (j >= 0) {
        const r = this.realiser(q, p.objectifs[j]!.def, j);
        if (r) return `« ${p.objectifs[j]!.texte} » : ${r}`;
      } else {
        const finie = (c: Compte): boolean => systeme.brigade(c)[0]!.quetes[q.id]!.etat === 'faite', l = [...new Set([q.donneur, ...p.etape.objectifs.flatMap(o => (o.type === 'parler' ? [o.pnj] : []))])], raisons: string[] = [];
        for (const pnj of l) { const r = this.converser(pnj, finie); if (!r) break; raisons.push(r); }
        if (!finie(this.compte)) return `la rendre : ${raisons.join(' ; ')}`;
      }
    }
    return 'on tourne en rond';
  }
  /** Un secret, avec les vraies règles : on y va, on attend la bonne heure, on fait le geste. */
  private percer(s: SecretDef): string | null {
    const e = systeme.essaiSecret(), g = s.geste, fait = (): boolean => systeme.secretTrouve(this.compte, s.id), jour = Math.ceil(this.compte.monde.temps / 1440) * 1440;
    const y = this.aller(s.carte);
    if (y) return y;
    if (g.type === 'apporter') { const o = this.obtenir(g.objet ?? 'farine-de-mie', g.n) ?? null; if (o && g.objet) return `« ${g.objet} » : ${o}`; if (this.aller(s.carte)) return 'le chemin du retour manque'; }
    for (let h = 0; h < 24 && !fait(); h++) {
      this.compte.monde.temps = Math.max(this.compte.monde.temps, jour) + 60;
      if (!systeme.secretVisible(this.compte, this.a, s)) continue;
      if (g.type === 'toucher') for (let i = 0; i < g.n; i++) systeme.toucherSecret(this.compte, this.a, s, e);
      else if (g.type === 'attendre') for (let i = 0; i <= g.secondes; i++) systeme.attendreSecret(this.compte, this.a, s, e, 1, false);
      else if (g.type === 'tourner') for (let i = 0; i <= g.n * 8; i++) systeme.tournerSecret(this.compte, this.a, s, e, Math.PI / 4);
      else if (g.type === 'repondre') { if (systeme.toucherSecret(this.compte, this.a, s, e).quoi === 'question') for (const q of g.questions) systeme.repondreAuSecret(this.compte, this.a, s, e, q.bonne); }
      else if (g.type === 'apporter') { const d = systeme.toucherSecret(this.compte, this.a, s, e); if (d.quoi === 'donner') systeme.donnerAuSecret(this.compte, this.a, s, d.objets[0]!.ref); }
      else {
        const voisine = BORDS.map(b => monde.voisine(s.carte, b)).find(Boolean);
        if (!voisine) return 'aucune carte voisine d\'où revenir';
        for (let i = 0; i < g.n; i++) { systeme.revenirSecret(this.compte, this.a, voisine, s.carte); systeme.revenirSecret(this.compte, this.a, s.carte, voisine); }
      }
    }
    return fait() ? null : `${g.type} : le geste ne donne rien, à aucune heure${s.quand ? ` (${systeme.expliquer(s.quand, this.compte, this.a)})` : s.visible ? ` (${systeme.expliquer(s.visible, this.compte, this.a)})` : ''}`;
  }
  /** Celles qu'il compte mener : pas les commandes du jour, ni les quêtes des autres métiers. */
  private voulue(q: QueteDef): boolean { return q.type !== 'jour' && (!this.genres || this.genres.includes(q.type)) && (classeDeQuete(q) ?? this.a.classe) === this.a.classe; }
  /** Sans l'histoire à mener, le monde avance comme si elle l'avait été : les pays de niveau inférieur sont libres, leurs donjons finis. */
  private avancerLeMonde(): void {
    const { zonesLiberees, donjonsFinis } = this.compte.monde;
    for (const z of D.tout.zones) if (z.niveaux && z.niveaux[1] <= this.a.niveau) zonesLiberees[z.id] = true;
    for (const d of D.tout.donjons) if (d.niveau <= this.a.niveau) donjonsFinis[d.id] ??= { fois: 1, meilleurDifficulte: 0, defis: [] };
  }
  jouer(): Bilan {
    const laissees = new Set<string>();
    for (;;) {
      this.regarder();
      if (this.genres && !this.genres.includes('principale')) this.avancerLeMonde();
      const q = systeme.quetesProposees(this.compte, this.a).filter(x => this.voulue(x) && !laissees.has(x.id)).sort((x, y) => x.niveau - y.niveau || Number(y.type === 'principale') - Number(x.type === 'principale'))[0];
      if (!q) { if (this.a.niveau >= NIVEAU_MAX) break; this.monter(this.a.niveau + 1); continue; }
      const avant = this.bilan.combats, r = this.mener(q);
      this.dire(`${r ? '✗' : '✓'} ${String(q.niveau).padStart(3)}  ${q.id}  (${this.bilan.combats - avant} combats)${r ? '\n        ' + r : ''}`);
      if (!r) this.bilan.finies.push(q.id);
      else {
        this.bilan.blocages.push({ quete: q.id, etape: this.a.quetes[q.id]?.etape ?? '', quoi: r });
        laissees.add(q.id);
        // La suite de l'histoire ne doit pas se taire pour autant
        this.a.quetes[q.id] = { ...(this.a.quetes[q.id] ?? { etape: '', compteurs: [] }), etat: 'faite' } as never;
        systeme.quitterDonjon(this.compte);
      }
      // Le sac ne sert qu'à la quête en cours : on garde ce qu'elle a donné, pas trois cents butins
      if (this.a.sac.length > 260) this.a.sac.splice(0, this.a.sac.length - 160);
    }
    this.atteintes();
    const b = this.bilan;
    b.jamais = D.tout.quetes.filter(q => this.voulue(q) && !this.a.quetes[q.id]).map(q => ({ quete: q.id, raison: systeme.empechementQuete(this.compte, this.a, q) ?? 'proposée, jamais prise' }));
    if (this.genres) return b;
    b.cartesPerdues = monde.toutesLesCartes().map(c => c.id).filter(c => !this.vues.has(c) && !estSalle(c));
    // Qui n'est là que la nuit n'est pas perdu : on va l'attendre chez lui
    b.habitantsPerdus = D.tout.pnj.filter(p => !this.vus.has(p.id) && this.trouver(p.id)).map(p => p.id);
    b.secretsPerdus = D.tout.secrets.flatMap(x => { const raison = this.percer(x); return raison ? [{ secret: x.id, raison }] : []; });
    return b;
  }
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const t0 = Date.now(), detail = process.argv.includes('--detail');
  chargerDisque();
  const dire = detail ? (x: string) => console.log(x) : undefined, titre = (t: string, l: readonly string[]) => { console.log(`\n${t} : ${l.length}`); for (const x of l) console.log('  ' + x); };
  if (process.argv.includes('--classes')) {
    let mal = 0;
    for (const classe of CLASSES) {
      if (detail) console.log(`\n== ${classe}`);
      const b = new Joueur(dire, classe, ['classe']).jouer(), pb = [...b.blocages.map(x => `bloquée : ${x.quete} [${x.etape}] ${x.quoi}`), ...b.corvees.map(x => `corvée : ${x.quete} [${x.etape}] ${x.quoi}`), ...b.jamais.map(x => `jamais proposée : ${x.quete} : ${x.raison}`)];
      mal += pb.length;
      console.log(`${classe} : ${b.finies.length} quêtes menées à bien, ${b.combats} combats${pb.map(x => `\n  ${x}`).join('')}`);
    }
    process.exit(mal ? 1 : 0);
  }
  const j = new Joueur(dire), b = j.jouer();
  titre('Quêtes bloquées', b.blocages.map(x => `${x.quete} [${x.etape}] ${x.quoi}`));
  titre('Corvées', b.corvees.map(x => `${x.quete} [${x.etape}] ${x.quoi}`));
  titre('Quêtes jamais proposées', b.jamais.map(x => `${x.quete} : ${x.raison}`));
  titre('Cartes où rien ne mène', b.cartesPerdues);
  titre('Habitants qu\'on ne voit jamais', b.habitantsPerdus);
  titre('Secrets qu\'on ne peut pas percer', b.secretsPerdus.map(x => `${x.secret} : ${x.raison}`));
  titre('Entrée dans les pays', D.tout.zones.map(z => `${z.id} : ${b.acces[z.id] ? `niveau ${b.acces[z.id]}` : 'jamais'}${z.niveaux ? ` (pays de niveau ${z.niveaux.join(' à ')})` : ''}`));
  titre('Combats libres qu\'il faut entre les quêtes, seul', D.tout.zones.filter(z => z.niveaux).sort((x, y) => x.niveaux![0] - y.niveaux![0]).map(z => {
    let xp = 0, combats = 0;
    for (let n = z.niveaux![0]; n <= z.niveaux![1]; n++) { const m = b.appoint[n] ?? 0; xp += m; combats += m / (COMBAT * courbe('XP', n)); }
    return `${z.id} : ${Math.round(combats)}`;
  }));
  console.log(`\n${b.finies.length} quêtes menées à bien, ${b.combats} combats, ${((Date.now() - t0) / 1000).toFixed(0)} s`);
  process.exit(0);
}
