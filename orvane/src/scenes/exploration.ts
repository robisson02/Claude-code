// L'exploration : marcher, parler, récolter, prendre un passage, toucher un groupe. Une carte à la fois.
import type { Cap, CarteJouable, Cible, EtapeRoute } from '../types/api';
import type { Bord, Case, Direction } from '../types/commun';
import type { MoyenVoyage, PassageDef, PnjDef } from '../types/contenu';
import type { Artisan, EtatGroupe } from '../types/etat';
import { GESTES, pasPour, son } from '../audio';
import { D } from '../donnees';
import { estChezSoi } from '../donnees/chez-soi';
import { monde } from '../monde';
import { bus } from '../noyau/bus';
import { jeu } from '../noyau/jeu';
import { coordonnees, deQui, nombre } from '../noyau/textes';
import { type ArtisanVu, apparenceArtisan, artisanDePnj, oublierArtisans } from '../rendu/artisan';
import type { DecorVu, Objet, VueCarte } from '../rendu/carte';
import { Compagnon } from '../rendu/compagnon';
import type { Apparence } from '../rendu/creature';
import type { SuiteGestes } from '../rendu/gestes';
import { profondeur } from '../rendu/constantes';
import { image } from '../rendu/images';
import { imageDecor } from '../rendu/pose';
import { apparenceCreature, apparenceMascotte, apparenceMonture, apparenceNef, chargerCompagnons, chargerCreatures } from '../rendu/monstres';
import { NEF } from '../rendu/montures';
import type { Pion } from '../rendu/pion';
import { systeme } from '../systeme';
import { CHASSE } from '../systeme/constantes';
import { montrerRepere, retenirAnnonces, suivreRepere, ui } from '../ui';
import { type Chose, ChezSoi } from './chez-soi';
import { cortege } from './compagnons';
import { imageDuCap, motDuCap } from './guide';
import { Marche } from './marche';
import { Passants } from './passants';
import { Piste } from './piste';
import type { Plateau, Tenant } from './plateau';
import { decorNomme } from '../monde/decors';
import { aPied, autourDe, secretsDe } from '../monde/secrets';
import { preparerSignes, Secrets, type SecretVu } from './secrets';
import { arriver, partir } from './voyages';

/** Ce qui dessine chaque moyen de voyage ; les ponts et les bords n'ont rien de plus que le terrain. */
const DESSINS: Partial<Record<MoyenVoyage, string>> = {
  'passe-plat': 'passe-plat', 'monte-plats': 'monte-plats', toboggan: 'toboggan', 'four-banal': 'four-banal', 'grande-pelle': 'grande-pelle', sieste: 'banc', barque: 'barque', cloche: 'cloche-voyage', escalier: 'escalier',
  'tapis-roulant': 'tapis-roulant', chariot: 'chariot', porte: 'porte-salle', pont: 'pancarte', marche: 'pancarte'
};
const OPPOSE: Record<Bord, Bord> = { N: 'S', S: 'N', E: 'O', O: 'E' };
/** Où l'on regarde en entrant par un bord. */
const ENTREE: Record<Bord, Direction> = { N: 'SO', S: 'NE', E: 'NO', O: 'SE' };
const NOTES = { facile: 0xb8f0a0, equilibre: 0xfff2d6, rude: 0xffb45c, mortel: 0xff6f5c } as const;
const memes = (a: Case, b: Case): boolean => a[0] === b[0] && a[1] === b[1];
const loin = (a: Case, b: Case): number => Math.abs(a[0] - b[0]) + Math.abs(a[1] - b[1]);

/** Le temps de lire « +2 Avoine folle » et l'XP avant que l'épingle de la boussole revienne au-dessus. */
const LECTURE = 1900;
interface GroupeVu { etat: EtatGroupe; pions: Pion[]; maison: Case; rayon: number; prochain: number }
interface Attendu { def: PnjDef; case: Case; regard: Direction }
interface HabitantVu extends Attendu { pion: Pion }
interface RecolteVue { uid: string; objet: Objet; pleine: boolean; case: Case; dessin: Case }
/** `decor` : la porte est déjà dessinée dans le décor de la carte ; c'est lui que le doigt vise. */
interface PassageVu { def: PassageDef; case: Case; acces: Case; possible: boolean; raison?: string; objet: Objet | null; decor?: Phaser.GameObjects.Image }

/** L'établi du village : on y fabrique, on y assaisonne. */
interface EtabliVu { case: Case; image: Phaser.GameObjects.Image }

/** Ce que montre la boussole : un point du monde (null : il n'est plus là), et comment y aller. `signe` : la cible porte déjà un signe au-dessus d'elle. */
interface Vise { point(): { x: number; y: number } | null; aller(): void; signe?: boolean }
/** On ne dit qu'une fois comment s'arrêter. */
let averti = false;

export class Exploration implements Tenant {
  carte: CarteJouable | null = null;
  private vue: VueCarte | null = null;
  private moi: Pion | null = null;
  private suiveurs: Pion[] = [];
  /** Les dernières cases du meneur : la brigade marche dans ses pas. */
  private trace: Case[] = [];
  /** Cases entre deux artisans de la file. */
  private ecart = 1;
  private foulee = false;
  private readonly habitants = new Map<string, HabitantVu>();
  /** Ceux dont on prépare le dessin : ils arrivent. */
  private readonly enChemin = new Set<string>();
  private readonly groupes = new Map<string, GroupeVu>();
  private readonly recoltes = new Map<string, RecolteVue>();
  /** Millisecondes pendant lesquelles la boussole laisse lire ce que l'on vient de cueillir. */
  private discret = 0;
  private passages: PassageVu[] = [];
  private etabli: EtabliVu | null = null;
  private vise: Vise | null = null;
  /** Ce que sert la boussole, et la marche qui y mène de carte en carte. */
  private cap: Cap | null = null;
  private readonly marche = new Marche();
  /** Le four où sortir pour la quête suivie, quand la route passe par là. */
  private fourVoulu: string | null = null;
  private readonly secrets = new Secrets();
  private piste: Piste | null = null;
  /** Ce qu'on fera une fois arrivé. */
  private intention: (() => void) | null = null;
  /** Où l'on marche ; et le numéro de la marche en cours. */
  private but: Case | null = null;
  private trajet = 0;
  private occupe = false;
  private entree = 0;
  private seconde = 0;
  private derniereCase: Case | null = null;
  private signature = '';
  /** La taille des mascottes la dernière fois qu'on les a vues. */
  private readonly grandeurs = new Map<string, number>();
  private readonly passants: Passants;
  /** Les murs, les meubles et les bêtes de l'Arrière-boutique. */
  private readonly chezSoi: ChezSoi;
  private readonly quitter: (() => void)[] = [];

  constructor(private readonly p: Plateau) {
    this.passants = new Passants(p, c => this.obstacle(c)); this.chezSoi = new ChezSoi(p, c => this.obstacle(c));
    this.quitter.push(
      bus.sur('compte:change', () => { this.aRafraichir = true; }), bus.sur('artisan:change', () => { this.aRafraichir = true; }),
      bus.sur('zone:liberee', z => { this.recits.push({ zone: z.zone, libre: true }); }), bus.sur('carte:entree', c => { if (c.pays) this.recits.push({ zone: D.carte(c.carte).zone, libre: false }); })
    );
  }
  private aRafraichir = false;
  /** Les pays découverts ou libérés depuis la dernière carte : on les raconte dès qu'elle s'éclaire. */
  private recits: { zone: string; libre: boolean }[] = [];
  /** L'artisan a changé de case depuis la dernière seconde. */
  private bouge = false;

  // --- Entrer sur une carte -----------------------------------------------------------------------------------------------
  /** Montre la carte où se trouve l'artisan qui mène. `par` : le moyen de voyage qui nous amène (on en ressort sous les yeux du joueur). */
  async entrer(o: { arrivee?: boolean; par?: MoyenVoyage } = {}): Promise<void> {
    const n = ++this.entree, a = jeu.artisan, p = this.p;
    this.occupe = true; this.intention = null;
    if (!estChezSoi(a.position.carte) && !jeu.compte.monde.cartesVues.includes(a.position.carte)) systeme.arriver(jeu.compte, { ...a.position });   // le tout premier pas du jeu
    await p.voiler();
    if (n !== this.entree) return;
    let carte: CarteJouable;
    try { carte = monde.carte(a.position.carte); } catch (e) {
      console.error('[exploration] carte illisible', a.position.carte, e);
      systeme.arriver(jeu.compte, { carte: systeme.lieuDeRepos(jeu.compte, a) }); carte = monde.carte(jeu.artisan.position.carte);
    }
    this.vider();
    p.tenir(null);
    const brigade = systeme.brigade(jeu.compte), groupes = monde.groupes(jeu.compte, carte.id), habitants = attendus(carte);
    const secrets = secretsDe(carte), dessins = [...secrets.flatMap(s => (s.def.couleurs ? [] : s.def.signe)), ...groupes.flatMap(g => g.membres.map(m => (D.existe('monstre', m.monstre) ? D.monstre(m.monstre).dessin : m.monstre))), ...habitants.flatMap(q => q.def.dessin.id ?? [])];
    const [vue, moi, vus, signes] = await Promise.all([
      p.ouvrir(carte), Promise.all(brigade.map(b => apparenceArtisan(p.scene, b))),
      Promise.all(habitants.map(q => this.habiller(q.def))), preparerSignes(p.scene, secrets), chargerCreatures(p.scene, dessins), chargerCompagnons(p.scene, [...cortege(brigade).dessins, ...(carte.flot ? [NEF.dessin] : [])])
    ]);
    if (!vue || n !== this.entree) return;
    if (estChezSoi(carte.id)) { await this.chezSoi.venir(vue, carte); if (n !== this.entree) return; }
    this.vue = vue; this.carte = carte; this.piste = new Piste(vue, carte);
    this.passages = this.poserPassages(vue, carte);
    this.etabli = this.poserEtabli(vue, carte);
    this.poserRecoltes(vue, carte);
    this.secrets.poser(vue, carte, secrets, signes);
    habitants.forEach((q, i) => this.ajouterHabitant(vue, q, vus[i] ?? null));
    this.poserBrigade(vue, carte, brigade, moi);
    for (const g of groupes) this.ajouterGroupe(vue, carte, g);
    this.montrerSorties(vue, carte);
    this.majSignaux();
    oublierArtisans(p.scene, [...brigade, ...this.chezSoi.hotes, ...habitants.filter(q => q.def.dessin.classe).map(q => artisanDePnj(q.def.dessin))]);
    p.tenir(this);
    ui.hudExploration(true);
    this.viserLaQuete();
    p.marges();
    const q = this.moi!.pieds;
    vue.camera.poser(q.x, q.y - 30, vue.camera.zoomNormal());
    vue.camera.suivre(() => (this.moi ? { x: this.moi.pieds.x, y: this.moi.pieds.y - 30 } : null));
    p.ciel?.heure(monde.heure(jeu.compte.monde.temps).heure);
    this.ambiance(carte);
    if (p.village?.fete) void this.passants.venir(vue, carte);
    this.occupe = false; this.derniereCase = this.moi!.case; this.signature = signatureBrigade();
    // On marche encore vers le même but : on continue, le temps de sortir de l'engin
    if (this.recits.length || ui.ouvert() || !this.marche.continuer(this.cap, a)) this.marche.arreter(); else setTimeout(() => { if (n === this.entree && !this.occupe) this.vise?.aller(); }, o.par && !p.reduit ? 1000 : 0);
    if (o.par && !p.reduit) {
      const d = this.passages.find(q => q.def.moyen === o.par && memes(q.acces, this.moi!.case));
      void arriver(o.par, { vue, pions: [this.moi!, ...this.suiveurs], passage: d?.case ?? null, engin: d?.objet?.image ?? null });
    }
    // On peut déjà jouer pendant que l'image s'éclaire
    void p.devoiler().then(() => {
      if (n !== this.entree) return;
      if (this.recits.length) { void this.raconter(); return; }
      if (o.arrivee === false) return;
      if (estChezSoi(carte.id)) { ui.arrivee(carte.nom, 'On est bien, chez soi'); return; }
      const z = D.zone(carte.zone), c = monde.coordonnees(carte.id);
      ui.arrivee(carte.nom, `${z.nom}${c && jeu.compte.options.coordonnees !== false ? ` ${coordonnees(c)}` : ''}`);
    });
  }

  /** Le récit d'un pays se lit à son rythme ; la boussole redit ensuite où aller. */
  private async raconter(): Promise<void> {
    for (const r of this.recits.splice(0)) await ui.pays(r.zone, r.libre);
    montrerRepere(null);
    if (this.carte) this.viserLaQuete();
  }

  /** Rend le plateau : on part au combat ou au titre. */
  partir(): void { this.entree++; this.marche.arreter(); this.vider(); if (this.p.estTenuPar(this)) this.p.tenir(null); }
  detruire(): void { this.partir(); this.quitter.forEach(f => f()); }
  private vider(): void {
    this.moi = null; this.suiveurs = []; this.trace = []; this.habitants.clear(); this.groupes.clear(); this.recoltes.clear(); this.passages = []; this.etabli = null; this.intention = null; this.but = null; this.trajet++; this.vise = null; montrerRepere(null); this.secrets.vider(); this.piste?.detruire(); this.piste = null;
    this.vue = null; this.carte = null; this.passants.partir(); this.chezSoi.partir();
  }

  private ambiance(c: CarteJouable): void {
    const z = D.zone(c.zone), v = this.p.village;
    if (estChezSoi(c.id)) { son.musique('paisible'); son.ambiance('four'); son.moment(monde.heure(jeu.compte.monde.temps).moment); return; }
    // Un village que tient une Enseigne se tait ; libéré, on y entend le marché
    son.musique(c.role === 'salle' || c.role === 'boss' ? 'donjon' : z.id === 'astrelier' || z.id === 'grand-etal' ? z.id : c.sombre || v?.tenu ? 'sombre' : c.role === 'village' ? 'paisible' : z.musique || 'sauvage');
    son.ambiance(v?.fete ? 'marche' : z.ambiance ?? z.biome.style);
    son.moment(monde.heure(jeu.compte.monde.temps).moment);
  }

  // --- Peupler ------------------------------------------------------------------------------------------------------------
  private poserBrigade(vue: VueCarte, carte: CarteJouable, brigade: readonly Artisan[], vus: readonly (Apparence | null)[]): void {
    // Ni sur un habitant, ni juste devant ou derrière lui : l'un cacherait l'autre
    const cache = (x: Case) => [...this.habitants.values()].some(h => h.case[0] - x[0] === h.case[1] - x[1] && Math.abs(h.case[0] - x[0]) < 2);
    // Une barque prend autant de place qu'une monture
    const { suite, allure, ecart: serre } = cortege(brigade), ecart = carte.flot ? 2 : serre, nef = carte.flot ? apparenceNef() : null, prises: Case[] = [], prise = (x: Case) => this.obstacle(x) || prises.some(q => loin(q, x) < ecart);
    const libre = (c: Case) => monde.caseLibre(carte, c, x => prise(x) || cache(x)) ?? monde.caseLibre(carte, c, prise) ?? carte.depart, depart = libre(brigade[0]!.position.case);
    brigade.forEach((a, i) => {
      const v = vus[i]; if (!v) return;
      const { monture, mascotte, tailles } = suite[i]!, c = i ? libre(depart) : depart, pion = vue.ajouter(a.id, v, { case: c, camp: 'ami', regard: a.position.regard, monture: monture ? apparenceMonture(monture, tailles.monture) : null, nef });
      pion.allure = allure;
      const m = mascotte ? apparenceMascotte(mascotte, tailles.mascotte) : null;
      if (m) pion.compagnon = new Compagnon(vue, pion, m, x => vue.terrain(x) === 'sol' && !this.obstacle(x), (x, y) => vue.cache(x, y, m.hauteur * 0.8, m.hauteur));
      // Elle vient de grandir : elle s'en réjouit
      const cle = `${a.id}/${mascotte}`, avant = this.grandeurs.get(cle);
      if (mascotte) this.grandeurs.set(cle, tailles.mascotte);
      if (avant !== undefined && avant < tailles.mascotte) pion.compagnon?.sauter();
      prises.push(c);
      if (i) this.suiveurs.push(pion); else { this.moi = pion; pion.anneau(true); }
    });
    this.trace = [...prises].reverse(); this.ecart = ecart;
    this.noterPosition();
  }
  private habiller(def: PnjDef): Promise<Apparence | null> { return def.dessin.classe ? apparenceArtisan(this.p.scene, artisanDePnj(def.dessin)) : Promise.resolve(null); }
  private ajouterHabitant(vue: VueCarte, q: Attendu, vu: Apparence | null): Pion | null {
    const { def } = q, a = def.dessin.id ? apparenceCreature(null, def.dessin.id, def.dessin.taille ?? 1.05) : vu;
    if (!a) return null;
    const pion = vue.ajouter(`pnj:${def.id}`, a, { case: q.case, camp: 'neutre', regard: q.regard, echelle: def.dessin.id ? 1 : def.dessin.taille ?? 1, nef: vue.flots(q.case) ? apparenceNef() : null });
    pion.etiquette(def.nom, 0xffe9bd, 12.5);
    this.habitants.set(def.id, { def, pion, case: q.case, regard: q.regard });
    return pion;
  }
  /** Une quête rendue, une heure qui sonne : des gens arrivent et d'autres s'en vont, sans qu'on ait à ressortir de la carte. */
  private accorderHabitants(vue: VueCarte, carte: CarteJouable): void {
    const la = attendus(carte), ids = new Set(la.map(q => q.def.id)), partis = [...this.habitants.values()].filter(h => !ids.has(h.def.id));
    for (const { def, pion } of partis) {
      this.habitants.delete(def.id);
      const adieu = () => { if (vue.pions.get(pion.id) === pion) vue.retirer(pion.id); };
      if (this.p.reduit) adieu(); else void pion.emporter(p => ({ alpha: 1 - p }), 420).then(adieu);
    }
    if (partis.length) { this.ecarterNoms(); this.viserLaQuete(); }
    for (const q of la) if (!this.habitants.has(q.def.id) && !this.enChemin.has(q.def.id)) void this.accueillir(vue, carte, q);
  }
  private async accueillir(vue: VueCarte, carte: CarteJouable, q: Attendu): Promise<void> {
    const { id, dessin } = q.def;
    this.enChemin.add(id);
    try {
      const [vu] = await Promise.all([this.habiller(q.def), chargerCreatures(this.p.scene, dessin.id ? [dessin.id] : [])]);
      if (this.vue !== vue || this.habitants.has(id) || !attendus(carte).some(x => x.def.id === id)) return;
      // Quelqu'un est déjà sur sa case : il se met juste à côté
      const pris = [this.moi, ...this.suiveurs, ...[...this.groupes.values()].flatMap(g => g.pions)].flatMap(p => (p ? [p.case, p.prochaineCase()] : []));
      const gene = (c: Case) => this.obstacle(c) || pris.some(p => memes(p, c)), place = gene(q.case) ? monde.caseLibre(carte, q.case, c => gene(c) || vue.flots(c) !== vue.flots(q.case)) ?? q.case : q.case;
      const pion = this.ajouterHabitant(vue, { ...q, case: place }, vu);
      if (pion && !this.p.reduit) void pion.emporter(p => ({ alpha: p }), 420).then(() => { if (!pion.detruit) pion.atterrir(); });
      this.majSignaux(); this.viserLaQuete();
    } finally { this.enChemin.delete(id); }
  }
  /** Deux noms qui se couvrent : celui du fond monte d'une ligne. Il laisse voir aussi le nom d'un décor, et le signe d'un voisin. */
  private ecarterNoms(): void {
    const poses: { x: number; y: number; l: number; h: number }[] = [...(this.vue?.cartouches ?? [])];
    for (const { pion } of [...this.habitants.values()].sort((a, b) => b.pion.pieds.y - a.pion.pieds.y)) {
      const c = pion.cartouche; if (!c) continue;
      let h = 0;
      for (let i = 0; i < 4; i++) { const q = poses.find(o => Math.abs(o.x - c.x) < (o.l + c.l) / 2 + 4 && Math.abs(o.y - (c.y - h)) < Math.max(o.h, c.h) * 0.86); if (!q) break; h = c.y - q.y + Math.max(q.h, c.h) * 0.9; }
      pion.hausse = h; poses.push({ ...c, y: c.y - h });
      if (pion.signale) poses.push({ x: c.x, y: c.y - h - 26, l: 16, h: 26 });
    }
  }
  private ajouterGroupe(vue: VueCarte, carte: CarteJouable, g: EtatGroupe): void {
    const place = carte.groupes.find(x => x.uid === g.uid.split('.')[0]), prises = [...this.groupes.values()].flatMap(x => x.pions.map(q => q.case)), pions: Pion[] = [];
    // Six bêtes sur la même place : quatre suffisent à dire « ils sont nombreux », le chef devant
    g.membres.slice(0, 4).forEach((m, i) => {
      const a = apparenceCreature(m.monstre); if (!a) return;
      const c = monde.caseLibre(carte, i ? [g.case[0] - (i & 1), g.case[1] - (i >> 1 & 1)] : g.case, x => this.obstacle(x) || vue.flots(x) || prises.some(q => memes(q, x)) || (this.moi ? memes(this.moi.case, x) : false)); if (!c) return;
      prises.push(c);
      const pion = vue.ajouter(`g:${g.uid}:${i}`, a, { case: c, camp: 'ennemi', regard: (['SO', 'SE', 'SO', 'NE'] as const)[(i + g.membres.length) % 4], echelle: i ? 0.86 : 1 });
      pions.push(pion);
    });
    if (!pions.length) return;
    const v: GroupeVu = { etat: g, pions, maison: place?.maison ?? g.case, rayon: place?.rayon ?? 3, prochain: vue.scene.time.now + 1500 + Math.random() * 5000 };
    this.groupes.set(g.uid, v);
    this.etiqueterGroupe(v);
  }
  private etiqueterGroupe(g: GroupeVu): void {
    const d = monde.difficulte(jeu.compte, g.etat), total = g.etat.membres.reduce((s, m) => s + m.niveau, 0), n = g.etat.membres.length, arrivage = monde.arrivage(g.etat, jeu.compte.monde.temps);
    g.pions[0]!.etiquette(n > 1 ? `Niveau ${total} (×${n})` : `Niveau ${total}`, g.etat.rare ? 0xffd23f : NOTES[d.note], 12.5);
    // Une étoile d'or par tranche d'Arrivage ; les rares en ont une grande, d'une autre couleur
    g.pions[0]!.marqueurs([...(g.etat.rare ? [{ fx: 'etoile', teinte: 0xff9a3d }] : []), ...Array.from({ length: Math.floor(arrivage / 34) + (arrivage >= 5 ? 1 : 0) }, () => ({ fx: 'etoile' }))]);
  }

  private poserPassages(vue: VueCarte, carte: CarteJouable): PassageVu[] {
    const porte = D.zone(carte.zone).biome.decors.find(d => d.usage === 'donjon')?.id;
    return monde.passages(jeu.compte, carte.id).map(q => {
      const nom = q.passage.moyen === 'porte' && this.versDonjon(q.passage) && porte && image(porte) ? porte : DESSINS[q.passage.moyen], im = nom ? imageDecor(nom, carte.zone) : undefined;
      const vu = { def: q.passage, case: q.case, acces: q.acces, possible: q.possible, raison: q.raison };
      const decor = nom ? vue.decors.find(({ pose: { id, case: [x, y], emprise: [l, h] } }) => id === nom && q.case[0] <= x && q.case[0] > x - l && q.case[1] <= y && q.case[1] > y - h) : undefined;
      if (decor) return { ...vu, objet: null, decor: decor.image };
      return { ...vu, objet: im ? vue.poser(im, q.case, { k: 0, hauteur: Math.min(im.h / 3.2, 170) }) : null };
    });
  }
  private poserEtabli(vue: VueCarte, carte: CarteJouable): EtabliVu | null {
    const c = monde.etabli(carte.id), decor = c && vue.decors.find(d => d.pose.id === 'etabli' && memes(d.pose.case, c));
    if (!decor) return null;
    vue.nommer('Établi', decor.image);
    return { case: c, image: decor.image };
  }
  private versDonjon(d: PassageDef): string | null { return D.tout.donjons.find(x => x.salles.some(s => s.carte.id === d.vers) || x.sallesBoss.id === d.vers)?.id ?? null; }

  /** Les ressources ; une fois cueillies, il n'en reste que du chaume, une souche, des ronds dans l'eau… */
  private poserRecoltes(vue: VueCarte, carte: CarteJouable): void {
    for (const r of monde.pointsDeRecolte(jeu.compte, carte.id)) {
      const im = image(r.pleine ? r.ressource.dessin : `reste-${r.ressource.metier}`); if (!im) continue;
      const lieu = carte.recoltes.find(x => x.uid === r.uid)?.eau ?? r.case, vu = this.recoltes.get(r.uid);
      if (vu && vu.pleine === r.pleine) continue;
      vu?.objet.detruire();
      this.recoltes.set(r.uid, { uid: r.uid, objet: vue.poser(im, lieu, { hauteur: Math.min(im.h / 3.2, 75), k: 0.5, ombre: r.pleine }), pleine: r.pleine, case: r.case, dessin: lieu });
    }
  }
  private montrerSorties(vue: VueCarte, carte: CarteJouable): void { vue.calques.poser('sorties', carte.sorties.flatMap(s => s.cases), 'sortie'); }

  /** Les signes au-dessus des habitants. */
  private majSignaux(): void {
    for (const h of this.habitants.values()) {
      const m = systeme.marqueurPnj(jeu.compte, jeu.artisan, h.def.id);
      h.pion.signal(m === 'a-prendre' ? '!' : m === 'a-rendre' ? '?' : m === 'etape' ? '…' : null, m === 'a-rendre' ? 0x8df07a : m === 'etape' ? 0x9fd8ff : 0xffd23f);
    }
    this.ecarterNoms();
  }

  // --- Marcher ------------------------------------------------------------------------------------------------------------
  private obstacle(c: Case): boolean {
    for (const h of this.habitants.values()) if (memes(h.case, c)) return true;
    for (const r of this.recoltes.values()) if (r.dessin === r.case && r.pleine && memes(r.case, c)) return true;
    return this.secrets.obstacle(c) || this.chezSoi.obstacle(c);
  }
  private aller(vers: Case, puis: (() => void) | null = null, contre: boolean | 'face' = false): boolean {
    const { carte, moi, vue } = this;
    if (!carte || !moi || !vue || this.occupe) return false;
    const de = moi.prochaineCase(); let chemin: Case[] | null = null;
    if (contre) {
      const pres = ([[1, 0], [0, 1], [-1, 0], [0, -1]] as const).map(([x, y]): Case => [vers[0] + x, vers[1] + y]);
      // Pour parler, on se met côte à côte à l'écran : ni devant, ni derrière
      const cotes = contre === 'face' ? ([[1, -1], [-1, 1]] as const).map(([x, y]): Case => [vers[0] + x, vers[1] + y]) : [];
      if (!moi.enMarche && (cotes.length ? cotes : pres).some(c => memes(c, moi.case))) { puis?.(); return true; }
      for (const l of [cotes, pres]) {
        // Pour parler à quelqu'un du quai, on ne monte pas en barque
        const bons = l.filter(c => vue.flots(c) === vue.flots(vers));
        for (const c of bons.length ? bons : l) if (vue.terrain(c) === 'sol' && !this.obstacle(c)) { const k = memes(c, de) ? [de] : monde.chemin(carte, de, c, x => this.obstacle(x)); if (k && (!chemin || k.length < chemin.length)) chemin = k; }
        if (chemin) break;
      }
    } else chemin = monde.chemin(carte, de, vers, x => this.obstacle(x));
    if (!chemin) return false;
    const but = chemin[chemin.length - 1]!, n = this.entree, k = ++this.trajet;
    this.intention = puis; this.but = but;
    vue.calques.poser('destination', [but], 'destination');
    vue.camera.suivre(() => (this.moi ? { x: this.moi.pieds.x, y: this.moi.pieds.y - 30 } : null));
    const suite = moi.bifurquer(chemin);
    this.suivreTrace(chemin);
    void suite.then(() => {
      // Un autre toucher a changé la route, on est déjà emporté ailleurs, ou quelqu'un d'autre mène : ce trajet-là ne compte plus
      if (n !== this.entree || k !== this.trajet || this.occupe || !this.moi || !memes(this.moi.case, but) || this.moi.id !== jeu.artisan.id) return;
      this.but = null;
      this.vue?.calques.poser('destination', [], 'destination');
      const f = this.intention; this.intention = null;
      this.noterPosition();
      if (f) f(); else this.sortie(but);
    });
    return true;
  }
  /** La brigade suit, un pas derrière l'autre. */
  private suivreTrace(chemin: readonly Case[]): void {
    const de = chemin[0]!, k = this.trace.findIndex(c => memes(c, de)), piste = [...(k >= 0 ? this.trace.slice(0, k) : this.trace), ...chemin];
    this.trace = piste.slice(-24);
    this.suiveurs.forEach((s, i) => {
      const but = piste.length - 1 - (i + 1) * this.ecart; if (but < 0) return;
      const ici = s.prochaineCase(); let d = -1;
      for (let j = but; j >= 0; j--) if (memes(piste[j]!, ici)) { d = j; break; }
      const route = d >= 0 ? piste.slice(d, but + 1) : (this.carte && monde.chemin(this.carte, ici, piste[but]!, x => this.obstacle(x))) || [ici];
      if (route.length > 1) setTimeout(() => { if (!s.detruit) void s.bifurquer(route); }, 110 * (i + 1) / s.allure);
    });
  }
  private noterPosition(): void {
    const { moi, carte } = this, chef = jeu.artisan;
    // Quelqu'un d'autre vient de prendre la route, ou la brigade est déjà loin : ce n'est plus leur carte
    if (!moi || !carte || moi.id !== chef.id || chef.position.carte !== carte.id) return;
    for (const a of systeme.brigade(jeu.compte)) a.position = { carte: carte.id, case: [...moi.case], regard: moi.regard };
  }
  /** Toute la brigade s'arrête à la case qu'elle allait atteindre : c'est là qu'elle reviendra. */
  halte(): void {
    const { moi, vue } = this; if (!moi || !vue || this.occupe) return;
    this.marche.arreter(); this.trajet++; this.but = null; this.intention = null;
    vue.calques.poser('destination', [], 'destination');
    for (const q of [moi, ...this.suiveurs]) q.arreter();
    this.noterPosition();
  }

  /** Une case de bord : on passe chez le voisin, à la même hauteur. */
  private sortie(c: Case): void {
    const s = this.carte?.sorties.find(x => x.cases.some(q => memes(q, c)));
    if (s) void this.rattraper(this.changer(s.vers, s.bord, c));
  }
  /** Une carte qui refuse de s'ouvrir ne laisse pas l'écran noir : on reprend près du four. */
  private async rattraper(voyage: Promise<void>): Promise<void> {
    try { await voyage; } catch (e) {
      console.error('[exploration] voyage interrompu', e);
      ui.message('Quelque chose a brûlé en cuisine. La partie est sauvée : on reprend.', 'refus');
      systeme.arriver(jeu.compte, { carte: systeme.lieuDeRepos(jeu.compte, jeu.artisan) });
      await this.entrer().catch(x => { console.error('[exploration] le four non plus', x); this.occupe = false; });
    }
  }
  private async changer(vers: string, bord: Bord, c: Case): Promise<void> {
    if (this.occupe || !this.carte) return;
    this.occupe = true;
    let la: Case | undefined;
    try {
      const v = monde.carte(vers), porte = v.sorties.find(s => s.vers === this.carte!.id && s.bord === OPPOSE[bord]) ?? v.sorties.find(s => s.vers === this.carte!.id) ?? v.sorties.find(s => s.bord === OPPOSE[bord]);
      // Les cases des deux bords se correspondent rang par rang : on ressort en face de l'endroit d'où l'on vient
      const rang = this.carte.sorties.find(s => s.bord === bord)?.cases.findIndex(q => memes(q, c)) ?? 0;
      la = porte?.cases[Math.max(0, Math.min(rang, porte.cases.length - 1))];
    } catch (e) { console.error('[exploration] voisine illisible', vers, e); }
    const de = this.carte.id, r = systeme.arriver(jeu.compte, { carte: vers, ...(la ? { case: la } : {}), regard: ENTREE[OPPOSE[bord]], moyen: 'marche' });
    this.occupe = false;
    if (!r.ok) { ui.message(r.raison!, 'refus'); return; }
    const secret = systeme.revenirSecret(jeu.compte, jeu.artisan, vers, de);
    if (secret) this.marche.arreter();
    if (secret?.suite.quoi === 'trouve') retenirAnnonces('secret', true, true);
    await this.entrer();
    if (secret && this.moi) void this.secrets.arriver(secret.def, secret.suite, this.moi); else retenirAnnonces('secret', false);
  }

  // --- Agir ---------------------------------------------------------------------------------------------------------------
  private async parler(h: HabitantVu): Promise<void> {
    if (!this.moi || this.occupe) return;
    this.occupe = true;
    this.moi.regarderVers(h.case); h.pion.regarderVers(this.moi.case);
    son.jouer('ouvrir');
    try {
      const { compte, artisan } = jeu, fini = ui.dialogue(h.def, systeme.dialogue(compte, artisan, h.def));
      // La boîte de dialogue prend le bas de l'écran : les deux qui se parlent restent visibles au-dessus
      requestAnimationFrame(() => { if (this.occupe) this.p.marges(document.querySelector('.dialogue')); });
      await fini;
    } catch (e) { console.error('[exploration] dialogue', h.def.id, e); } finally { this.occupe = false; }
    this.p.marges();
    h.pion.orienter(h.regard);
    this.rafraichir();
  }
  private async recolter(uid: string): Promise<void> {
    const r = this.recoltes.get(uid), { carte, moi, vue } = this, point = carte && monde.pointsDeRecolte(jeu.compte, carte.id).find(x => x.uid === uid);
    if (!r || !carte || !moi || !vue || !point || this.occupe) return;
    if (!point.pleine) { ui.message('Il n’y a plus rien ici pour le moment. Ça repoussera.', 'info'); return; }
    const peut = systeme.peutRecolter(jeu.artisan, point.ressource);
    if (!peut.ok) { ui.message(peut.raison!, 'refus'); return; }
    this.occupe = true;
    moi.regarderVers(r.dessin);
    const geste = GESTES[point.ressource.metier];
    for (let i = 0; i < 2 && !moi.detruit; i++) { son.jouer(geste); await moi.animer('attaque', { duree: 560, vers: memes(r.dessin, moi.case) ? undefined : r.dessin }); }
    this.occupe = false;
    if (moi.detruit) return;
    const x = systeme.recolter(jeu.compte, jeu.artisan, carte.id, uid);
    if (!x.ok) { ui.message(x.raison ?? 'La récolte a échoué.', 'refus'); return; }
    son.jouer('objet');
    this.discret = LECTURE;
    let k = 0;
    for (const o of x.objets ?? []) vue.flotter(`+${o.n} ${systeme.objet(o.ref).nom}`, moi, { teinte: 0xfff2d6, corps: 15, retard: 160 * k++ });
    if (x.doublon) vue.flotter('Coup d’œil !', moi, { teinte: 0xffd23f, corps: 16, retard: 160 * k++ });
    if (x.xp) vue.flotter(`+${nombre(x.xp)} XP de métier`, moi, { teinte: 0x9fd8ff, corps: 13, retard: 160 * k });
    if (x.niveaux) { son.jouer('niveau'); ui.message(`${D.metier(point.ressource.metier).nom} : niveau ${systeme.niveauMetier(jeu.artisan, point.ressource.metier)} !`, 'succes'); }
    this.poserRecoltes(vue, carte);
  }
  /** Va au plus court sur l'une de ces cases, puis fait le geste ; faux si l'on ne peut pas l'atteindre. */
  private contre(acces: readonly Case[], geste: () => void): boolean {
    const { moi, carte } = this;
    if (!moi || !carte || this.occupe) return false;
    if (!moi.enMarche && acces.some(c => memes(c, moi.case))) { geste(); return true; }
    const de = moi.prochaineCase(), mieux = acces.filter(c => !this.obstacle(c)).map(c => ({ c, pas: memes(c, de) ? 0 : monde.chemin(carte, de, c, x => this.obstacle(x))?.length ?? Infinity })).sort((a, b) => a.pas - b.pas)[0];
    return !!mieux && mieux.pas < Infinity && this.aller(mieux.c, geste);
  }
  /** Va contre un signe, puis le touche. */
  private approcher(s: SecretVu): boolean {
    return this.contre(s.pose.acces, () => { if (this.occupe || !this.moi) return; this.occupe = true; void this.secrets.percer(s, this.moi).catch(e => console.error('[exploration] secret', s.pose.def.id, e)).finally(() => { this.occupe = false; this.rafraichir(); }); });
  }
  /** Va fouiller le décor de la piste, ou son plus proche jumeau si celui-ci ne s'approche pas. Le bon : l'indice suivant, ou la malle. */
  private creuser(d: DecorVu): void {
    const { carte, moi } = this;
    if (!carte || !moi) return;
    const libre = aPied(carte), va = (x: DecorVu | null | undefined): boolean => !!x && this.contre(autourDe(x.pose).filter(libre), () => void this.fouiller(x));
    if (!va(d) && !va(this.piste?.proche(d.pose.id, moi.case))) this.refuser();
  }
  private async fouiller({ pose }: DecorVu): Promise<void> {
    const { moi, vue, carte } = this;
    if (!moi || !vue || !carte || this.occupe) return;
    this.occupe = true;
    try {
      moi.regarderVers(pose.case);
      for (let i = 0; i < 2 && !moi.detruit; i++) { son.jouer(GESTES.saunier); await moi.animer('attaque', { duree: 560, vers: pose.case }); }
      if (moi.detruit || this.vue !== vue) return;
      const r = systeme.fouiller(jeu.compte, jeu.artisan, pose.id);
      if (!r.ok) { ui.message(r.raison!, 'refus'); return; }
      if (r.malle) { await this.deterrer(vue, carte); return; }
      son.jouer('page');
      this.viserLaQuete();
      await ui.ouvrir('chasse', { trouve: true });
    } finally { if (this.vue === vue) this.occupe = false; }
    this.rafraichir();
  }
  /** La malle sort de terre, avec ses gardes s'il y en a. */
  private async deterrer(vue: VueCarte, carte: CarteJouable): Promise<void> {
    const g = monde.groupes(jeu.compte, carte.id).find(x => x.uid.startsWith(`${CHASSE.place}.`));
    if (!g) return;
    await chargerCreatures(this.p.scene, g.membres.map(m => D.monstre(m.monstre).dessin));
    if (this.vue !== vue) return;
    this.ajouterGroupe(vue, carte, g);
    son.jouer('coffre');
    ui.message(`${D.monstre(CHASSE.malle).nom} sort de terre !`, 'quete');
    if (!this.p.reduit) await this.piste?.surgir(this.groupes.get(g.uid)?.pions ?? []);
    this.viserLaQuete();
  }
  /** Va voir une curiosité de près : la première fois elle se présente, ensuite elle redit son mot. */
  private admirer({ pose }: DecorVu): void {
    const def = D.curiosite(pose.id), voir = () => {
      this.moi?.regarderVers(pose.case);
      const r = systeme.voirCuriosite(jeu.compte, jeu.artisan, def.id);
      if (r.nouvelle) void ui.curiosite(def, r).then(() => this.rafraichir()); else { son.jouer('page'); ui.message(`${def.nom}. ${def.texte}`, 'info'); }
    };
    if (this.carte && !this.contre(autourDe(pose).filter(aPied(this.carte)), voir)) this.refuser();
  }
  /** Le geste qu'on fait devant chaque chose de l'Arrière-boutique. */
  private utiliser(q: Chose): void {
    if ('cadre' in q) { this.chezSoi.regarder(q.cadre); return; }
    if ('ami' in q) { const { ami } = q; if (!this.aller(ami.pion.case, () => { if (this.moi) void this.chezSoi.saluer(ami, this.moi); }, 'face')) this.refuser(); return; }
    const { meuble: m } = q;
    if (this.carte && !this.contre(autourDe(m).filter(aPied(this.carte)), () => { const { moi } = this; if (moi) { moi.regarderVers(m.case); void this.chezSoi.servir(m, moi); } })) this.refuser();
  }
  /** Où poser une porte à côté de soi : là où rien ne la cache, plutôt derrière soi que devant. */
  private placeDePorte(vue: VueCarte, carte: CarteJouable, { case: [x, y] }: Pion): Case | null {
    let mieux: Case | null = null, note = Infinity;
    for (let i = -3; i <= 2; i++) for (let j = -3; j <= 2; j++) {
      const c: Case = [x + i, y + j]; if ((!i && !j) || vue.terrain(c) !== 'sol' || vue.flots(c) || this.obstacle(c) || !monde.caseLibre(carte, c) || !memes(monde.caseLibre(carte, c)!, c)) continue;
      const p = vue.point(c), prof = profondeur(c[0], c[1], 1); let cache = 0;
      for (const d of vue.decors) if (d.pose.prof > prof && Math.abs(d.pose.x - p.x) < 220) { const b = d.image.getBounds(); cache += Math.max(0, Math.min(b.right, p.x + 38) - Math.max(b.x, p.x - 38)) * Math.max(0, Math.min(b.bottom, p.y + 6) - Math.max(b.y, p.y - 100)); }
      const n = cache / 300 + Math.hypot(i, j) * 2 + (i + j > 0 ? 3 : 0);
      if (n < note) { note = n; mieux = c; }
    }
    return mieux;
  }
  /** On pose la porte de l'Arrière-boutique à côté de soi, et l'on y entre. */
  async pousserLaPorte(): Promise<void> {
    const { vue, carte, moi } = this, im = image('porte-salle');
    this.marche.arreter();
    const c = vue && moi && carte ? this.placeDePorte(vue, carte, moi) : null;
    if (!vue || !moi || !im || !c || this.p.reduit) { son.jouer('porte'); return; }
    this.occupe = true; moi.regarderVers(c);
    const porte = vue.poser(im, c, { hauteur: 108 }), s = porte.image.scaleY;
    son.jouer('ouvrir');
    await new Promise<void>(fini => { porte.image.setScale(porte.image.scaleX, 0); vue.scene.tweens.add({ targets: porte.image, scaleY: s, duration: 260, ease: 'Back.out', onComplete: () => fini(), onStop: () => fini() }); });
    await this.embarquer('porte', { case: c, objet: porte });
  }
  private async emprunter(q: PassageVu, four?: string): Promise<void> {
    if (this.occupe || !this.carte) return;
    const { def } = q, donjon = this.versDonjon(def);
    this.moi?.regarderVers(q.case);
    if (def.moyen === 'porte' && estChezSoi(this.carte.id)) {
      await this.embarquer('porte', q);
      const r = systeme.sortirDeChezSoi(jeu.compte); if (!r.ok) ui.message(r.raison!, 'refus');
      await this.entrer({ arrivee: false }); return;
    }
    if (def.moyen === 'four-banal') {
      const r = systeme.allumerFour(jeu.compte, this.carte.id);
      if (r.ok && r.nouveau) { son.jouer('four'); ui.annonce('Four allumé !', 'Tu pourras y revenir de partout', 'zone'); }
      const quete = four ?? this.fourVoulu, vers = quete ?? def.vers;
      await ui.ouvrir('voyage', vers && vers !== this.carte.id ? { vers, ...(quete ? { quete } : {}) } : {}); return;
    }
    if (donjon) { await ui.ouvrir('donjon', { donjon }); return; }
    if (!q.possible) { ui.message(q.raison ?? 'Ce passage est fermé.', 'refus'); return; }
    if (def.prix && !(await ui.confirmer(`Ce voyage coûte ${nombre(def.prix)} Blé.`, { titre: def.texte, oui: 'En route !', non: 'Pas maintenant' }))) return;
    await this.embarquer(def.moyen, q);
    const r = systeme.arriver(jeu.compte, { carte: def.vers, ...(def.versCase ? { case: def.versCase } : {}), moyen: def.moyen, ...(def.prix ? { prix: def.prix } : {}) });
    if (!r.ok) ui.message(r.raison!, 'refus');
    await this.entrer(r.ok ? { par: def.moyen } : { arrivee: false });
  }
  /** Le petit geste du départ : on saute dedans, et il nous emporte. */
  private async embarquer(moyen: MoyenVoyage, q: Pick<PassageVu, 'case' | 'objet'> | null): Promise<void> {
    const { vue, moi } = this;
    if (!vue || !moi || this.p.reduit) { son.jouer(moyen === 'four-banal' || moyen === 'retour-au-four' ? 'four' : 'porte'); return; }
    this.occupe = true; this.intention = null; montrerRepere(null);
    await partir(moyen, { vue, pions: [moi, ...this.suiveurs], passage: q?.case ?? null, engin: q?.objet?.image ?? null });
  }
  /** Un voyage décidé ailleurs (panneau des fours, passeur) : la brigade a déjà changé de carte, mais on la voit encore ici. */
  async embarquerPour(moyen: MoyenVoyage): Promise<void> {
    if (moyen === 'retour-au-four') this.marche.arreter();
    const { moi } = this, q = moi && this.passages.find(x => x.def.moyen === moyen && loin(x.acces, moi.case) <= 1);
    if (moi && (q || moyen === 'retour-au-four')) await this.embarquer(moyen, q ?? null); else son.jouer(moyen === 'four-banal' ? 'four' : 'porte');
  }

  private travailler(t: EtabliVu): void {
    if (!this.aller(t.case, () => { this.moi?.regarderVers(t.case); void ui.ouvrir('etabli'); }, true)) this.refuser();
  }
  /** Va parler à cette personne, si elle est sur la carte. */
  saluer(pnj: string): void { const h = this.habitants.get(pnj); if (h) this.aborder(h); }
  private aborder(h: HabitantVu): void { if (!this.aller(h.case, () => void this.parler(h), 'face')) this.refuser(); }
  private cueillir(r: RecolteVue): void { if (!this.aller(r.case, () => void this.recolter(r.uid), r.dessin === r.case && r.pleine)) this.refuser(); }
  private passer(q: PassageVu, four?: string): void { if (!this.aller(q.acces, () => void this.rattraper(this.emprunter(q, four)))) this.refuser(); }

  // --- La boussole de quête -----------------------------------------------------------------------------------------------
  /** Où se voit, sur cette carte, ce qu'attend la quête ; null si rien ne s'y montre. */
  private trouver(c: Cible): Vise | null {
    const { moi, carte } = this;
    if (!moi || !carte) return null;
    const pres = (a: { case: Case }, b: { case: Case }) => loin(a.case, moi.case) - loin(b.case, moi.case);
    if (c.decor) { const d = this.piste?.proche(c.decor, moi.case), q = d?.pose; return d && q ? { point: () => ({ x: q.x - q.piedX + q.w / 2, y: q.y - q.h }), aller: () => this.creuser(d) } : null; }
    if (c.pnj) { const h = this.habitants.get(c.pnj); return h ? { point: () => ({ x: h.pion.pieds.x, y: h.pion.dessus }), aller: () => this.aborder(h), ...(!c.etal && systeme.marqueurPnj(jeu.compte, jeu.artisan, c.pnj) ? { signe: true } : {}) } : null; }
    if (c.porte || c.passage) { const q = this.passages.find(p => (c.porte ? this.versDonjon(p.def) === c.porte : p.def.id === c.passage)); return q ? this.viserPassage(q) : null; }
    if (c.porter) { const o = jeu.artisan.sac.find(x => x.ref === c.porter); return o ? { point: () => (this.moi ? { x: this.moi.pieds.x, y: this.moi.boite.y } : null), aller: () => void ui.ouvrir('fiche-objet', { uid: o.uid }) } : null; }
    if (c.etabli) { const t = this.etabli, b = t?.image.getBounds(); return t && b ? { point: () => ({ x: b.centerX, y: b.top - 18 }), aller: () => this.travailler(t) } : null; }
    if (c.monstres) {
      const g = [...this.groupes.values()].filter(x => !c.monstres!.length || x.etat.membres.some(m => c.monstres!.includes(m.monstre))).sort((a, b) => pres(a.pions[0]!, b.pions[0]!))[0], chef = g?.pions[0];
      return chef ? { point: () => (chef.detruit ? null : { x: chef.pieds.x, y: chef.dessus }), aller: () => void ui.ouvrir('fiche-groupe', { carte: carte.id, groupe: g!.etat.uid }) } : null;
    }
    const la = new Set(c.ressource ? monde.pointsDeRecolte(jeu.compte, carte.id).filter(r => r.ressource.id === c.ressource).map(r => r.uid) : []);
    const r = [...this.recoltes.values()].filter(x => x.pleine && la.has(x.uid)).sort(pres)[0];
    if (!r) return null;
    const b = r.objet.image.getBounds();
    return { point: () => ({ x: b.centerX, y: b.top }), aller: () => this.cueillir(r) };
  }
  private viserPassage(q: PassageVu, four?: string): Vise {
    const b = (q.objet?.image ?? q.decor)?.getBounds(), p = this.vue!.point(q.case), haut = b ? { x: b.centerX, y: b.top } : { x: p.x, y: p.y - 40 };
    return { point: () => haut, aller: () => this.passer(q, four) };
  }
  /** Le premier pas vers une autre carte : un passage, ou le milieu du bord. */
  private viserPas(r: EtapeRoute): Vise | null {
    if (r.passage) { const q = this.passages.find(p => p.def.id === r.passage); return q ? this.viserPassage(q, r.four) : null; }
    const cases = this.carte?.sorties.find(s => s.bord === r.bord && s.vers === r.vers)?.cases ?? [], milieu = cases[cases.length >> 1];
    if (!milieu || !this.vue) return null;
    const p = this.vue.point(milieu);
    return { point: () => ({ x: p.x, y: p.y - 12 }), aller: () => { const moi = this.moi; if (moi && !moi.enMarche && cases.some(c => memes(c, moi.case))) this.sortie(moi.case); else if (![milieu, ...cases].some(c => this.aller(c))) this.refuser(); } };
  }
  /** Relit la quête suivie et pose la boussole sur ce qu'elle attend. */
  private viserLaQuete(): void {
    const cap = this.carte && (jeu.compte.options.boussole || systeme.repere(jeu.compte) || systeme.chasse(jeu.compte)?.suivie || systeme.primeSuivie(jeu.compte)) ? systeme.cap(jeu.compte, jeu.artisan, c => !!this.trouver(c)) : null, vise = cap && (cap.route ? this.viserPas(cap.route) : this.trouver(cap.cible));
    this.vise = vise; this.cap = vise && cap; this.fourVoulu = cap?.route?.four ?? null;
    montrerRepere(cap && vise ? { cle: JSON.stringify([this.carte!.id, cap]), texte: motDuCap(cap), ...(cap.cible.objectif === undefined ? {} : { objectif: cap.cible.objectif }), ...(cap.cible.porter && !cap.route ? { geste: 'la regarder' } : {}), image: () => imageDuCap(cap), aller: () => { if (this.occupe) return; if (this.aRafraichir) this.viserLaQuete(); son.jouer('toucher'); if (this.suivre() && !averti) { averti = true; ui.message('En route ! Touche le paysage pour t’arrêter.', 'info'); } } } : null);
  }
  /** Suit la boussole, de carte en carte ; vrai si la route est longue. */
  private suivre(): boolean {
    const { cap, vise } = this, longue = !!cap && this.marche.partir(cap, jeu.artisan);
    vise?.aller();
    return longue;
  }
  /** « Y aller », depuis la carte du monde : on part tout de suite vers le repère qui vient d'être posé. */
  marcher(): void { if (this.occupe || !this.carte) return; this.viserLaQuete(); this.suivre(); }

  /** Va au contact d'un groupe ; faux si l'on ne peut pas l'atteindre. */
  rejoindre(uid: string, puis: () => void): boolean {
    const g = this.groupes.get(uid);
    if (!g) return false;
    g.prochain = Infinity; this.marche.arreter();
    return this.aller(g.pions[0]!.case, () => { this.moi?.regarderVers(g.pions[0]!.case); puis(); }, true);
  }
  groupe(uid: string): EtatGroupe | null { return this.groupes.get(uid)?.etat ?? null; }
  get position(): Case { return this.moi?.case ?? jeu.artisan.position.case; }

  /** Montre un lieu de cette carte. */
  montrer(c: Case): void { const v = this.vue; if (!v) return; v.camera.suivre(null); const q = v.point(c); v.camera.aller(q.x, q.y); v.calques.poser('montre', [c], 'cible'); setTimeout(() => v.calques.poser('montre', [], 'cible'), 3500); }

  // --- Doigts -------------------------------------------------------------------------------------------------------------
  private viser(px: number, py: number): { habitant?: HabitantVu; groupe?: GroupeVu; recolte?: RecolteVue; cherche?: DecorVu; passage?: PassageVu; etabli?: EtabliVu; chez?: Chose; secret?: SecretVu; curiosite?: DecorVu; mascotte?: Pion; passant?: Pion; case: Case | null } {
    const v = this.vue!, m = v.camera.versMonde(px, py), marge = 9 / v.camera.zoom, c = v.caseEn(m.x, m.y), flaneur = (q: Pion) => q.id.startsWith('passant:') || q.id.startsWith('bete:') || q.id.startsWith('ami:');
    const h = v.pionEn(m.x, m.y, marge, q => q !== this.moi && !this.suiveurs.includes(q) && !flaneur(q));
    if (h?.id.startsWith('pnj:')) return { habitant: this.habitants.get(h.id.slice(4)), case: c };
    if (h?.id.startsWith('g:')) { const g = [...this.groupes.values()].find(x => x.pions.includes(h)); if (g) return { groupe: g, case: c }; }
    const dans = (o: Pick<Objet, 'image'> | null | undefined): boolean => { if (!o) return false; const b = o.image.getBounds(); return m.x > b.x - marge && m.x < b.right + marge && m.y > b.y - marge && m.y < b.bottom + marge; };
    const recolte = [...this.recoltes.values()].filter(r => (c && memes(r.dessin, c)) || dans(r.objet)).sort((a, b) => b.objet.image.depth - a.objet.image.depth)[0];
    // Le décor de la piste, sauf si une récolte pousse devant
    const cherche = this.piste?.sous(m.x, m.y);
    if (cherche && !(recolte && recolte.objet.image.depth > cherche.image.depth)) return { cherche, case: c };
    if (recolte && (recolte.pleine || (c && memes(recolte.dessin, c)))) return { recolte, case: c };
    // Un portrait accroché tout contre la porte ou le four : leur image déborde sur lui, c'est lui que l'on vise
    const chez = this.chezSoi.viser(m, marge), devant = (q: { case: Case; acces?: Case } | null) => !!q && !!c && (memes(q.case, c) || (!!q.acces && memes(q.acces, c)));
    if (chez && 'cadre' in chez && ![...this.passages, this.etabli].some(devant)) return { chez, case: c };
    const image = (q: PassageVu) => q.objet?.image ?? q.decor;
    const passage = this.passages.filter(q => (c && (memes(q.case, c) || memes(q.acces, c))) || dans(q.objet ?? (q.decor && { image: q.decor }))).sort((a, b) => (image(b)?.depth ?? 0) - (image(a)?.depth ?? 0))[0];
    if (passage) return { passage, case: c };
    if (this.etabli && ((c && memes(c, this.etabli.case)) || dans(this.etabli))) return { etabli: this.etabli, case: c };
    if (chez) return { chez, case: c };
    const secret = this.secrets.viser(m, marge, c);
    if (secret) return { secret, case: c };
    const curiosite = v.decorSous(m.x, m.y, id => D.existe('curiosite', id));
    if (curiosite) return { curiosite, case: c };
    const mascotte = [this.moi, ...this.suiveurs].find(q => q?.compagnon?.contient(m.x, m.y, 2));
    if (mascotte) return { mascotte, case: c };
    const passant = v.pionEn(m.x, m.y, 2, flaneur);
    return passant ? { passant, case: c } : { case: c };
  }

  readonly gestes: SuiteGestes = {
    toucher: (x, y) => {
      this.marche.arreter();
      if (this.occupe || !this.vue || !this.carte || !this.moi) return;
      const q = this.viser(x, y);
      if (q.habitant) { this.aborder(q.habitant); return; }
      if (q.groupe) { void ui.ouvrir('fiche-groupe', { carte: this.carte.id, groupe: q.groupe.etat.uid }); return; }
      if (q.recolte) { this.cueillir(q.recolte); return; }
      if (q.cherche) { this.creuser(q.cherche); return; }
      if (q.passage) { this.passer(q.passage); return; }
      if (q.etabli) { this.travailler(q.etabli); return; }
      if (q.chez) { this.utiliser(q.chez); return; }
      if (q.secret && this.approcher(q.secret)) return;
      if (q.curiosite) { this.admirer(q.curiosite); return; }
      if (q.mascotte && !this.moi.enMarche) { son.jouer('calin'); q.mascotte.compagnon!.sauter(); return; }
      if (q.passant?.id.startsWith('bete:')) { son.jouer('calin'); void q.passant.animer('victoire', { duree: 620 }); return; }
      if (q.passant && !this.moi.enMarche) { const mot = this.passants.saluer(q.passant, this.moi); if (mot) { son.jouer('toucher'); this.moi.regarderVers(q.passant.case); ui.message(`« ${mot} »`, 'info'); return; } }
      let c = q.case;
      if (!c || this.vue.terrain(c) !== 'sol' || this.obstacle(c)) {
        // Un peu à côté : la case libre la plus proche, si elle est vraiment toute proche
        const m = this.vue.camera.versMonde(x, y), vise: Case = c ?? [Math.round(m.x / 64 + m.y / 32), Math.round(m.y / 32 - m.x / 64)], pres = monde.caseLibre(this.carte, vise, k => this.obstacle(k));
        c = pres && loin(pres, vise) <= 3 ? pres : null;
      }
      if (!c) { this.refuser(); return; }
      if (memes(c, this.moi.case) && !this.moi.enMarche) { this.sortie(c); return; }
      son.jouer('toucher');
      if (!this.aller(c)) this.refuser();
    },
    appuiLong: (x, y) => {
      if (this.occupe || !this.vue || !this.carte) return;
      const q = this.viser(x, y);
      if (q.groupe) void ui.ouvrir('fiche-groupe', { carte: this.carte.id, groupe: q.groupe.etat.uid });
      else if (q.recolte) { const d = monde.pointsDeRecolte(jeu.compte, this.carte.id).find(r => r.uid === q.recolte!.uid)?.ressource; if (d) ui.message(`${d.nom} : ${D.metier(d.metier).nom}, niveau ${d.niveau}.`, 'info'); }
      else if (q.passage) ui.message(q.passage.def.texte, 'info');
      else if (q.etabli) ui.message('L’établi du village : on y fabrique, on y assaisonne.', 'info');
      else if (q.habitant) ui.message(q.habitant.def.titre ? `${q.habitant.def.nom}, ${q.habitant.def.titre}.` : q.habitant.def.nom, 'info');
      else if (q.mascotte) { const b = systeme.brigade(jeu.compte), i = b.findIndex(a => a.id === q.mascotte!.id); if (i >= 0) ui.message(`${cortege(b).suite[i]!.nom}, la mascotte ${deQui(b[i]!.nom)}.`, 'info'); }
      else { const m = this.vue.camera.versMonde(x, y), d = this.vue.decorSous(m.x, m.y, id => !!decorNomme(id)); if (d) ui.message(`${decorNomme(d.pose.id)!.nom}.`, 'info'); }
    },
    glisser: (dx, dy) => { const c = this.vue?.camera; if (c) { c.suivre(null); c.glisser(dx, dy); } },
    lacher: (x, y) => this.vue?.camera.lacher(x, y),
    pincer: (f, x, y) => this.vue?.camera.pincer(f, x, y),
    survol: p => {
      const v = this.vue; if (!v || !p) { this.p.scene.game.canvas.style.cursor = ''; v?.calques.poser('survol', [], 'viseur'); return; }
      const q = this.viser(p.x, p.y), sur = !!(q.habitant || q.groupe || q.recolte || q.cherche || q.passage || q.etabli || q.chez || q.secret || q.curiosite || ((q.mascotte || q.passant) && !this.moi?.enMarche));
      this.p.scene.game.canvas.style.cursor = sur ? 'pointer' : '';
      v.pointee = q.case; v.calques.poser('survol', !sur && q.case && v.terrain(q.case) === 'sol' ? [q.case] : [], 'viseur');
    }
  };
  /** Le bruit d'un pas : le sien, ou celui de sa monture (une case sur deux : elle va vite). */
  private pas(moi: Pion, sol: string): void {
    const b = moi.monture?.apparence;
    if (moi.aFlot) { this.foulee = !this.foulee; if (this.foulee) son.jouer('pas-eau'); return; }
    if (!b) { son.jouer(pasPour(sol)); return; }
    this.foulee = !this.foulee;
    if (this.foulee) son.jouer(b.roule ? 'roues' : b.flotte ? 'pas-eau' : 'trot');
  }
  private refuser(): void { this.marche.arreter(); ui.message('Impossible d’aller là.', 'refus'); }

  // --- Vivre --------------------------------------------------------------------------------------------------------------
  maj(t: number, dt: number): void {
    const { vue, moi, carte } = this;
    if (!vue || !moi || !carte) return;
    if (!this.derniereCase || !memes(this.derniereCase, [Math.round(moi.cx), Math.round(moi.cy)])) {
      this.derniereCase = [Math.round(moi.cx), Math.round(moi.cy)];
      if (moi.enMarche) this.pas(moi, carte.matieres[this.derniereCase[1]]?.[this.derniereCase[0]] ?? '');
      this.secrets.pas(this.derniereCase, moi); this.bouge = true;
    }
    const la = this.vise?.point();
    this.discret -= dt;
    if (la) suivreRepere(vue.camera.versPage(la.x, la.y), t, !!this.vise!.signe || this.discret > 0); else if (this.vise) this.viserLaQuete();
    if (!this.occupe) for (const g of this.groupes.values()) if (t > g.prochain) this.promener(g, t);
    this.passants.maj(t); this.chezSoi.maj(t);
    this.seconde += dt;
    if (this.seconde < 1000) return;
    const s = this.seconde / 1000; this.seconde = 0;
    systeme.avancerTemps(jeu.compte, Math.min(s, 5));
    const h = monde.heure(jeu.compte.monde.temps);
    this.p.ciel?.heure(h.heure); son.moment(h.moment);
    ui.majHud();
    this.secrets.seconde(Math.min(s, 5), moi, this.bouge || moi.enMarche);
    if (!this.occupe) this.piste?.seconde(s, moi.case);
    this.bouge = false;
    this.rafraichir();
  }
  /** Remet l'écran d'accord avec le compte : signes, récoltes, groupes, tenue. */
  rafraichir(): void {
    const { vue, carte } = this;
    if (!vue || !carte || this.occupe) return;
    if (this.p.aRepeindre && !ui.ouvert()) { this.noterPosition(); void this.entrer(); return; }
    this.poserRecoltes(vue, carte);
    const la = monde.groupes(jeu.compte, carte.id), ids = new Set(la.map(g => g.uid));
    for (const [uid, g] of this.groupes) if (!ids.has(uid)) { g.pions.forEach(q => vue.retirer(q.id)); this.groupes.delete(uid); }
    for (const g of la) if (!this.groupes.has(g.uid)) this.ajouterGroupeCharge(vue, carte, g);
    this.accorderHabitants(vue, carte);
    if (!this.aRafraichir) return;
    this.aRafraichir = false;
    this.majSignaux();
    this.viserLaQuete();
    for (const g of this.groupes.values()) this.etiqueterGroupe(g);
    const s = signatureBrigade(), neuve = s !== this.signature;
    this.signature = s;
    // Un artisan resté ailleurs mène maintenant : on le rejoint où il s'était arrêté
    if (neuve && jeu.artisan.position.carte !== carte.id) void this.entrer();
    else if (this.chezSoi.perime) void this.entrer({ arrivee: false });
    else if (neuve) void this.rhabiller();
  }
  private ajouterGroupeCharge(vue: VueCarte, carte: CarteJouable, g: EtatGroupe): void {
    void chargerCreatures(this.p.scene, g.membres.map(m => D.monstre(m.monstre).dessin)).then(() => { if (this.vue === vue && !this.groupes.has(g.uid)) this.ajouterGroupe(vue, carte, g); });
  }
  /** La tenue, le chef ou la brigade ont changé : on redessine sans changer de carte. */
  private async rhabiller(): Promise<void> {
    const vue = this.vue, brigade = systeme.brigade(jeu.compte), [vus] = await Promise.all([Promise.all(brigade.map(b => apparenceArtisan(this.p.scene, b as ArtisanVu))), chargerCompagnons(this.p.scene, [...cortege(brigade).dessins, ...(this.carte?.flot ? [NEF.dessin] : [])])]);
    if (!vue || this.vue !== vue || !this.carte) return;
    const { but, intention, moi } = this, ici = moi?.prochaineCase(), regard = moi?.regard;
    this.trajet++;
    for (const q of [this.moi, ...this.suiveurs]) if (q) vue.retirer(q.id);
    this.moi = null; this.suiveurs = []; this.but = null;
    // On marchait peut-être : on repart d'où l'on est, vers le même but
    if (ici && regard) for (const a of brigade) a.position = { ...a.position, case: [...ici], regard };
    this.poserBrigade(vue, this.carte, brigade, vus);
    if (but && !this.occupe) this.aller(but, intention);
  }
  private promener(g: GroupeVu, t: number): void {
    const { carte, vue } = this;
    if (!carte || !vue) return;
    g.prochain = t + 4000 + Math.random() * 6500;
    const chef = g.pions[0]!, r = Math.max(1, Math.min(4, g.rayon)), but: Case = [g.maison[0] + Math.round((Math.random() * 2 - 1) * r), g.maison[1] + Math.round((Math.random() * 2 - 1) * r)], prises: Case[] = [...this.groupes.values()].filter(x => x !== g).flatMap(x => x.pions.map(q => q.case));
    const occupee = (x: Case) => this.obstacle(x) || vue.flots(x) || prises.some(q => memes(q, x)) || carte.sorties.some(s => s.cases.some(q => memes(q, x)));
    g.pions.forEach((q, i) => {
      const vers = monde.caseLibre(carte, i ? [but[0] - (i & 1), but[1] - (i >> 1 & 1)] : but, occupee); if (!vers) return;
      const k = monde.chemin(carte, q.case, vers, x => this.obstacle(x) || vue.flots(x));
      if (!k || k.length < 2 || k.length > 8) { prises.push(q.case); return; }
      prises.push(vers);
      setTimeout(() => { if (!q.detruit) void q.marcher(k, 430); }, i * 260);
    });
    g.etat.case = [...chef.case];
  }
  recadrer(): void { if (this.moi && this.vue) this.vue.camera.poser(this.moi.pieds.x, this.moi.pieds.y - 30); }
}

/** Les habitants dont c'est le moment d'être là : leur condition (quête, heure, pays libéré…) est remplie. */
const attendus = (carte: CarteJouable): Attendu[] =>
  carte.pnj.flatMap(q => (D.existe('pnj', q.id) ? [{ ...q, def: D.pnj(q.id) }] : [])).filter(q => !q.def.condition || systeme.evaluer(q.def.condition, jeu.compte, jeu.artisan));
const signatureBrigade = (): string => JSON.stringify(systeme.brigade(jeu.compte).map(a => [a.id, a.apparence, Object.values(a.equipement ?? {}).map(o => (o ? `${o.ref}${o.repas ? `+${systeme.croissance(o).fois}` : ''}` : ''))]));
