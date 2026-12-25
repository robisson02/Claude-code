// La scène de combat : Mise en place, tour du joueur, tour des autres, et chaque événement du moteur montré dans l'ordre.
// Aucune règle ici : tout vient de src/combat, et l'écran ne montre que ce que la brigade a le droit de voir.
import type { ActionsHudCombat, ApercuDeplacement, ApercuSort, CarteJouable, ContexteCombat, InfosCombat, ResultatFinDeCombat } from '../types/api';
import type { Case, ElementSort } from '../types/commun';
import type { SortDef } from '../types/contenu';
import type { ArtisanCombat, Combattant, EtatCombat, Evenement, MonstreCombat, ObjetAuSol, OptionsCombat, ResultatAction } from '../combat/types';
import { pasPour, son } from '../audio';
import { combat, combatPlus, nomEtat } from '../combat';
import { D } from '../donnees';
import { jeu } from '../noyau/jeu';
import { nombre } from '../noyau/textes';
import { type ArtisanVu, apparenceArtisan } from '../rendu/artisan';
import type { StyleCalque } from '../rendu/calques';
import { DEBORD_COMBAT } from '../rendu/camera';
import type { VueCarte } from '../rendu/carte';
import type { Apparence } from '../rendu/creature';
import { Effets, type Geste, TEINTE_ELEMENT } from '../rendu/effets';
import type { SuiteGestes } from '../rendu/gestes';
import { apparenceCreature, apparenceRenfort, chargerCreatures, dessinRenfort } from '../rendu/monstres';
import { ObjetsAuSol } from '../rendu/objets-sol';
import { type Pion, directionDe } from '../rendu/pion';
import { systeme } from '../systeme';
import { ui } from '../ui';
import { ETATS_BONS, texteBonus } from '../ui/hud/mots';
import { signesDe } from './marques';
import type { Plateau, Tenant } from './plateau';

export interface DemandeCombat {
  carte: CarteJouable;
  /** Là où se trouve le groupe : les places de départ se choisissent autour. */
  autour: Case;
  artisans: ArtisanCombat[];
  monstres: MonstreCombat[];
  options: OptionsCombat['options'];
  contexte: ContexteCombat;
  /** Mécanique de boss demandée. */
  boss?: string;
  /** Concours, duel : l'allure des artisans d'en face. */
  dessins?: Record<string, ArtisanVu>;
}

const memes = (a: Case, b: Case): boolean => a[0] === b[0] && a[1] === b[1];
const cle = (c: Case): string => `${c[0]},${c[1]}`;
const dormir = (ms: number): Promise<void> => new Promise(f => setTimeout(f, ms));
const ROUGE = 0xff6a55, VERT = 0x8df07a, BLEU = 0x8fd2ff, OR = 0xffd23f, CREME = 0xfff2d6, GRIS = 0xd6cfc2;
/** Atteinte d'un ennemi qu'on regarde, et cases changées par un boss. */
const ATTEINTE: StyleCalque = { teinte: 0xffa25c, fond: 0.24, bord: 0.6, rang: 0.8 }, MUR: StyleCalque = { teinte: 0x6b4a32, fond: 0.95, bord: 1, motif: 'hachures', rang: 0.7 }, TROU: StyleCalque = { teinte: 0x120d14, fond: 0.92, bord: 0.6, rang: 0.7 };

export class SceneCombat implements Tenant {
  private etat!: EtatCombat;
  /** Ce qui est montré en ce moment : la vue de la brigade, rattrapée événement par événement. */
  private vu!: EtatCombat;
  private vue!: VueCarte;
  private effets!: Effets;
  private objets!: ObjetsAuSol;
  private demande!: DemandeCombat;
  private readonly infos: InfosCombat = { moi: null, choisi: null, apercu: null, message: '', occupe: true, temps: null, regarde: null, accelere: false };
  private vise: Case | null = null;
  private pas = new Map<string, ApercuDeplacement>();
  private visables = new Map<string, { case: Case; vue: boolean; visable: boolean; raison: string | null }>();
  private etiquetes: Pion[] = [];
  private finDeTour: (() => void) | null = null;
  private depart: (() => void) | null = null;
  private aAgi = false;
  private arrete = false;
  private hudSale = false;
  private hudQuand = 0;
  private lignes0: string[] = [];
  /** Le sol au dernier quadrillage dessiné. */
  private quadrille = '';
  private annonces: string[] = [];
  /** Animations légères en cours : on les laisse finir avant la suite. */
  private legeres: Promise<unknown>[] = [];
  private readonly dernierPas = new Map<Pion, string>();
  private readonly allures = new Map<string, string>();

  constructor(private readonly p: Plateau) {}

  // =====================================================================================================================
  // Le déroulé
  // =====================================================================================================================
  /** Joue un combat entier, de la Mise en place à l'addition. */
  async jouer(d: DemandeCombat): Promise<ResultatFinDeCombat> {
    this.demande = d;
    await this.p.voiler(140);
    this.p.tenir(null);
    ui.hudExploration(false);
    this.etat = combat.creerCombat({
      carte: combat.carteDeCombat(d.carte, d.autour), graine: Math.floor(Math.random() * 2 ** 31), ...(d.boss ? { boss: d.boss } : {}), artisans: d.artisans, monstres: d.monstres, options: { commande: 'auto', ...d.options }
    });
    for (const a of this.etat.avertissements) console.warn('[combat]', a);
    this.vu = this.voir(); this.lignes0 = [...this.etat.carte.lignes];
    son.preparer('combat'); son.musique(this.etat.boss ? 'boss' : 'combat');
    const vue = await this.p.ouvrir(d.carte);
    if (!vue) throw new Error('Une autre carte est passée devant le combat');
    this.vue = vue; this.effets = new Effets(vue); this.objets = new ObjetsAuSol(vue);
    vue.camera.debord = DEBORD_COMBAT;
    await this.peupler();
    const o = jeu.charge ? jeu.compte.options : null;
    this.infos.accelere = !!o?.accelerer;
    ui.hudCombat(this.vu, this.actions);
    this.p.tenir(this);
    this.grille();
    await this.miseEnPlace();
    await this.boucle();
    return this.finir();
  }

  private voir(): EtatCombat { return combat.vuePour(this.etat, 'artisans'); }
  private get vitesse(): number { return this.infos.accelere ? 2.4 : jeu.charge ? jeu.compte.options.vitesseMonstres : 1; }
  private attendre(ms: number): Promise<void> { return dormir(ms / this.vue.vitesse); }
  /** Une animation ne bloque jamais le combat plus longtemps que prévu. */
  private borner(p: Promise<unknown>, ms = 3500): Promise<unknown> { return Promise.race([p, dormir(ms)]); }
  private leger(p: Promise<unknown>): void { this.legeres.push(p); }
  private async calmer(): Promise<void> { const l = this.legeres; this.legeres = []; if (l.length) await this.borner(Promise.all(l), 2200); }

  private async miseEnPlace(): Promise<void> {
    const d = this.etat.carte.departs[this.etat.depart]!, premier = this.etat.combattants.find(c => c.genre === 'artisan' && c.controle === 'joueur') ?? this.etat.combattants.find(c => c.genre === 'artisan');
    // Chacun prend d'abord la meilleure place ; libre au joueur d'en changer
    for (const c of this.etat.combattants) if (c.genre === 'artisan') combat.iaPlace(this.etat, c.id);
    this.vu = this.voir(); this.synchroniser();
    this.vue.calques.poser('departs-amis', d.artisans, 'departAmi'); this.vue.calques.poser('departs-ennemis', d.monstres, 'departEnnemi');
    this.vue.degager([...d.artisans, ...d.monstres]);
    this.infos.moi = premier?.id ?? null; this.infos.occupe = false;
    this.cadrer(true); this.choisirAPlacer(this.infos.moi); this.majHud();
    await this.p.devoiler(220);
    // Le tout premier combat commence aussitôt : on découvre les Pas et les sorts, le reste viendra après
    if (this.demande.contexte.special === 'didacticiel' && premier?.niveau === 1) {
      combat.choisirCommande(this.etat, null);
      const r = combat.commencer(this.etat);
      this.vue.calques.effacer('departs-amis', 'departs-ennemis'); this.vue.degager([]);
      if (r.ok) { this.infos.occupe = true; this.infos.moi = null; await this.attendre(400); await this.montrer(r); this.p.marges(); this.cadrer(); return; }
    }
    if (this.etat.boss) { const b = this.etat.combattants.find(c => c.boss); if (b) ui.annonce(b.nom, D.existe('boss', b.monstre ?? '') ? D.boss(b.monstre!).titre : '', 'boss'); }
    await new Promise<void>(f => { this.depart = f; });
    this.vue.calques.effacer('departs-amis', 'departs-ennemis'); this.vue.degager([]);
  }
  private choisirAPlacer(id: string | null): void {
    this.infos.moi = id;
    for (const p of this.vue.pions.values()) p.anneau(true, p.id === id);
  }

  private async boucle(): Promise<void> {
    while (this.etat.phase === 'combat' && !this.arrete) {
      const id = combat.actif(this.etat), c = id ? combat.trouver(this.etat, id) : null;
      if (!id || !c) { console.error('[combat] personne ne joue', this.etat.indexActif, this.etat.frise); break; }
      if (c.genre === 'artisan' && c.controle === 'joueur') await this.monTour(c);
      else await this.tourDesAutres(c);
    }
  }
  private async tourDesAutres(c: Combattant): Promise<void> {
    this.infos.moi = null; this.infos.occupe = true; this.infos.temps = null; this.vue.vitesse = this.vitesse;
    this.majHud();
    await this.attendre(180);
    const avant = this.etat.tourNumero, r = combat.iaJoue(this.etat, c.id);
    if (!r.ok) console.error('[combat] l’ordinateur ne sait pas jouer', c.id, r.raison);
    await this.montrer(r);
    // Un tour qui ne finit pas de lui-même est fini d'office : le combat ne se bloque jamais
    if (this.etat.phase === 'combat' && this.etat.tourNumero === avant && combat.actif(this.etat) === c.id) await this.montrer(combat.finDuTour(this.etat, c.id));
  }
  private async monTour(c: Combattant): Promise<void> {
    const total = combat.tempsDuTour(this.etat), pion = this.vue.pions.get(c.id);
    this.vue.vitesse = 1; this.aAgi = false;
    Object.assign(this.infos, { moi: c.id, choisi: null, apercu: null, message: '', occupe: false, regarde: null, temps: this.etat.minuteur.actif && total > 0 ? { reste: total, total } : null });
    son.jouer('tour');
    if (pion) this.enEntier(pion, 70);
    await new Promise<void>(f => { this.finDeTour = f; this.preparer(); this.majHud(); });
    this.finDeTour = null; this.nettoyer(); this.infos.moi = null; this.infos.temps = null; this.majHud();
  }
  /** Le tour est-il encore à moi ? Sinon, la boucle reprend. */
  private suite(): void {
    const id = combat.actif(this.etat), c = id ? combat.trouver(this.etat, id) : null;
    if (this.etat.phase !== 'combat' || c?.id !== this.infos.moi || c?.controle !== 'joueur') { const f = this.finDeTour; this.finDeTour = null; f?.(); return; }
    this.infos.occupe = false; this.preparer(); this.majHud();
  }

  private async finir(): Promise<ResultatFinDeCombat> {
    this.nettoyer(); this.infos.moi = null; this.infos.occupe = true; this.infos.temps = null;
    const gagne = this.etat.resultat?.vainqueur === 'artisans';
    son.musique(null); son.jouer(gagne ? 'victoire' : 'defaite');
    this.vue.vitesse = 1; this.cadrer();
    for (const c of this.etat.combattants) if (c.vivant && c.genre !== 'ustensile' && (c.camp === 'artisans') === gagne) void this.vue.pions.get(c.id)?.animer('victoire');
    await dormir(gagne ? 950 : 700);
    const r = systeme.finDeCombat(jeu.compte, this.etat, this.demande.contexte);
    await ui.addition(r, this.etat);
    ui.hudCombat(null);
    this.p.tenir(null);
    this.effets.detruire(); this.objets.detruire();
    return r;
  }

  // =====================================================================================================================
  // Les personnages
  // =====================================================================================================================
  private async allure(c: Combattant): Promise<Apparence | null> {
    const scene = this.p.scene, a = c.genre === 'artisan' ? jeu.compte.artisans.find(x => x.id === c.id) : this.demande.dessins?.[c.id];
    if (a) return apparenceArtisan(scene, a);
    if (c.genre === 'commis' || c.genre === 'ustensile') {
      if (!c.monstre) { await chargerCreatures(scene, [dessinRenfort(c.nom, c.dessin)]); return apparenceRenfort(c.nom, c.dessin, c.taille); }
    }
    if (c.dessin) await chargerCreatures(scene, [c.dessin]);
    return apparenceCreature(c.monstre, c.dessin, c.taille) ?? apparenceRenfort(c.nom, null, c.taille);
  }
  private async peupler(): Promise<void> {
    await chargerCreatures(this.p.scene, this.vu.combattants.flatMap(c => c.dessin ?? []));
    await Promise.all(this.vu.combattants.map(c => this.faireVenir(c)));
    this.synchroniser();
  }
  private signature(c: Combattant): string { return `${c.monstre}/${c.dessin}/${c.taille}`; }
  private async faireVenir(c: Combattant, ou?: Case): Promise<Pion | null> {
    const a = await this.allure(c), place = ou ?? c.case;
    if (!a || !place || this.vue.detruite) return null;
    this.allures.set(c.id, this.signature(c));
    const pion = this.vue.ajouter(c.id, a, { case: place, camp: c.camp === 'artisans' ? 'ami' : 'ennemi', regard: directionDe(c.orientation) });
    pion.anneau(c.genre !== 'ustensile');
    this.garnir(pion, c);
    return pion;
  }
  private garnir(pion: Pion, c: Combattant): void {
    const garde = c.boucliers.reduce((n, b) => n + b.restant, 0);
    pion.barreDeVie(c.victuailles / Math.max(1, c.victuaillesMax), garde / Math.max(1, c.victuaillesMax));
    pion.marqueurs(signesDe(c));
    pion.transparence(c.etats.some(e => e.etat === 'derobe') ? 0.5 : 1);
  }
  /** Remet tout le monde à sa place exacte : ce qu'une animation aurait oublié est rattrapé ici. */
  private synchroniser(): void {
    const la = new Set<string>(), actif = this.etat.phase === 'combat' ? combat.actif(this.etat) : null;
    for (const c of this.vu.combattants) {
      if (!c.vivant || !c.case) continue;
      la.add(c.id);
      const pion = this.vue.pions.get(c.id);
      if (!pion || this.allures.get(c.id) !== this.signature(c)) { void this.faireVenir(c); continue; }
      if (!memes(pion.case, c.case)) pion.placer(c.case);
      if (!pion.enMarche) pion.orienter(directionDe(c.orientation));
      this.garnir(pion, c);
      if (this.etat.phase !== 'miseEnPlace') pion.anneau(c.genre !== 'ustensile', c.id === actif);
    }
    for (const id of [...this.vue.pions.keys()]) if (!la.has(id)) this.vue.retirer(id);
    this.objets.maj(this.vu.sol);
    this.majBoss();
  }
  private majBoss(): void {
    const { calques } = this.vue, a = this.vu.boss?.annonces ?? [];
    for (const n of this.annonces) if (!a.some(x => `annonce-${x.id}` === n)) calques.effacer(n);
    this.annonces = a.map(x => { const n = `annonce-${x.id}`; calques.poser(n, x.cases, x.type); return n; });
    // Un boss a pu bâtir un mur ou ouvrir un trou
    const murs: Case[] = [], trous: Case[] = [];
    const { lignes } = this.vu.carte;
    let ouvert = false;
    lignes.forEach((l, y) => { if (l !== this.lignes0[y]) for (let x = 0; x < l.length; x++) if (l[x] !== this.lignes0[y]![x]) { if (l[x] === '.') ouvert = true; else (l[x] === '~' ? trous : murs).push([x, y]); } });
    // Un décor brisé disparaît ; ce qui en reste debout se voit encore
    if (ouvert) for (const c of this.vue.casser(([x, y]) => lignes[y]?.[x] === '.' && this.lignes0[y]![x] !== '.')) if (lignes[c[1]]?.[c[0]] === '#') murs.push(c);
    calques.poser('boss-murs', murs, MUR); calques.poser('boss-trous', trous, TROU);
    if (this.quadrille && lignes.join() !== this.quadrille) this.grille();
  }
  private grille(): void {
    const { lignes } = this.vu.carte, o = this.demande.autour, l: Case[] = [];
    this.quadrille = lignes.join();
    lignes.forEach((s, y) => { for (let x = 0; x < s.length; x++) if (s[x] === '.' && Math.abs(x - o[0]) + Math.abs(y - o[1]) < 26) l.push([x, y]); });
    this.vue.calques.grille(l);
  }
  private cadrer(vite = false): void {
    this.p.marges();
    const d = this.etat.phase === 'miseEnPlace' ? this.etat.carte.departs[this.etat.depart]! : null, { camera } = this.vue;
    const l = [...this.vu.combattants.flatMap(c => (c.vivant && c.case ? [c.case] : [])), ...(d ? [...d.artisans, ...d.monstres] : [])].map(c => this.vue.point(c));
    // Un boss est bien plus haut que sa case : son visage compte aussi
    for (const p of this.vue.pions.values()) l.push({ x: p.tete.x, y: p.tete.y + 66 });
    camera.suivre(null);
    camera.cadrer(l, { marge: 62, zoomMax: camera.zoomNormal() * 1.08 });
    if (vite) camera.poser(camera.centre.x, camera.centre.y, camera.zoom);
  }

  /** Montre quelqu'un de la tête aux pieds, sous la barre du boss. */
  private enEntier(p: Pion, marge: number): void { const { camera } = this.vue; camera.montrer(p.coeur, marge); camera.contenir(p.boite); }

  // =====================================================================================================================
  // Mon tour : marcher, viser, confirmer
  // =====================================================================================================================
  private nettoyer(): void {
    this.vue.calques.effacer('pas', 'pas-risque', 'portee', 'portee-cachee', 'zone', 'viseur', 'regarde', 'rideaux'); this.vue.calques.chemin(null);
    for (const p of this.etiquetes) if (!p.detruit) { p.etiquette(null); p.viser(false); }
    this.etiquetes = []; this.pas.clear(); this.visables.clear(); this.vise = null; this.infos.apercu = null; this.infos.choisi = null; this.vue.degager([]);
  }
  /** Dessine ce qu'on peut faire : les Pas, ou la portée du sort choisi. */
  private preparer(): void {
    const { moi, choisi } = this.infos, { calques } = this.vue; if (!moi || this.infos.occupe) return;
    this.nettoyer(); this.infos.choisi = choisi;
    if (choisi) {
      const r = combat.casesVisables(this.etat, moi, choisi);
      for (const c of r.cases) this.visables.set(cle(c.case), c);
      calques.poser('portee', r.cases.filter(c => c.visable).map(c => c.case), 'portee');
      calques.poser('portee-cachee', r.cases.filter(c => !c.visable).map(c => c.case), 'porteeCachee');
      this.vue.degager(r.cases.filter(c => c.visable).map(c => c.case));
      if (!r.cases.some(c => c.visable)) this.infos.message = r.raison ?? 'Personne à portée : avance, ou change de sort.';
    } else {
      const l = combat.deplacementsPossibles(this.etat, moi);
      for (const a of l) this.pas.set(cle(a.case), a);
      calques.poser('pas', l.filter(a => !a.rideau.length).map(a => a.case), 'pas'); calques.poser('pas-risque', l.filter(a => a.rideau.length).map(a => a.case), 'pasRisque');
      this.vue.degager(l.map(a => a.case));
    }
  }
  private oublierApercu(): void {
    this.vue.calques.effacer('zone', 'viseur', 'rideaux'); this.vue.calques.chemin(null);
    for (const p of this.etiquetes) if (!p.detruit) { p.etiquette(null); p.viser(false); }
    this.etiquetes = []; this.infos.apercu = null; this.vise = null;
  }
  /** Montre ce que donnerait ce geste sur cette case. Faux si l'on ne peut pas. */
  private viser(c: Case, muet = false): boolean {
    const { moi, choisi } = this.infos, { calques } = this.vue; if (!moi) return false;
    const refuser = (raison: string): false => { this.oublierApercu(); if (!muet) { this.infos.message = raison; son.jouer('refus'); } return false; };
    if (choisi) {
      const v = this.visables.get(cle(c));
      if (!v) return refuser('Hors de portée.');
      if (!v.visable) return refuser(v.raison ?? 'Impossible de viser cette case.');
      const a = combat.apercuSort(this.etat, moi, choisi, c);
      if (!a.ok) return refuser(a.raison);
      this.oublierApercu(); this.vise = c; this.infos.apercu = a; this.infos.message = '';
      const amis = a.cibles.length ? a.cibles.every(x => x.allie) : this.sort(moi, choisi)?.touche === 'allies';
      calques.poser('zone', a.zone.length ? a.zone : [c], amis ? 'zoneAmie' : 'zone'); calques.poser('viseur', [c], 'viseur');
      this.etiqueter(a);
      return true;
    }
    const a = this.pas.get(cle(c));
    if (!a) return refuser('Trop loin pour tes Pas.');
    this.oublierApercu(); this.vise = c; this.infos.apercu = a; this.infos.message = '';
    calques.chemin(a.chemin, a.rideau.length ? 0xffc14d : 0x4ff08c); calques.poser('viseur', [c], 'viseur');
    if (a.rideau.length) calques.poser('rideaux', a.rideau.map(r => r.case), 'cible');
    return true;
  }
  /** Les dégâts prévus, au-dessus de chaque cible. */
  private etiqueter(a: ApercuSort): void {
    for (const x of a.cibles) {
      const p = this.vue.pions.get(x.id); if (!p) continue;
      const plage = (o: { min: number; max: number }, s: string): string => (o.min === o.max ? `${s}${o.min}` : `${s}${o.min} à ${o.max}`);
      const t = x.degats ? `${plage(x.degats, '−')}${x.tombe === 'sur' ? ' !!' : x.tombe ? ' !' : ''}` : x.soin ? plage(x.soin, '+') : x.bouclier ? `+${x.bouclier}` : x.raison ? 'Aucun effet' : null;
      if (!t) continue;
      p.etiquette(t, x.degats ? (x.allie ? 0xffb45c : ROUGE) : x.soin ? VERT : BLEU, 17); p.viser(true); this.etiquetes.push(p);
    }
  }
  private sort(id: string, sortId: string): SortDef | undefined { return combat.trouver(this.etat, id)?.sorts.find(s => s.id === sortId); }

  private async agir(f: () => ResultatAction): Promise<void> {
    if (this.infos.occupe || !this.infos.moi) return;
    const r = f();
    if (!r.ok) { this.infos.message = r.raison; son.jouer('refus'); this.majHud(); return; }
    this.aAgi = true; this.nettoyer(); this.infos.message = '';
    await this.montrer(r);
    this.suite();
  }
  private terminer(absent = false): void { const { moi } = this.infos; if (moi) void this.agir(() => combat.finDuTour(this.etat, moi, absent && !this.aAgi ? { absent: true } : {})); }

  private readonly actions: ActionsHudCombat = {
    choisirSort: id => {
      if (this.infos.occupe || !this.infos.moi) return;
      this.infos.message = ''; this.infos.choisi = this.infos.choisi === id ? null : id; this.infos.regarde = null;
      this.preparer();
      // Un sort qui ne vise que soi : l'aperçu est déjà là, il ne reste qu'à confirmer
      const seules = [...this.visables.values()].filter(c => c.visable);
      if (this.infos.choisi && seules.length === 1) this.viser(seules[0]!.case, true);
      this.majHud();
    },
    valider: () => {
      const { apercu: a, moi } = this.infos, c = this.vise; if (!a || !moi || !c) return;
      void this.agir(() => ('sortId' in a ? combat.lancer(this.etat, moi, a.sortId, c) : combat.deplacer(this.etat, moi, a.case)));
    },
    annuler: () => { this.infos.choisi = null; this.infos.message = ''; this.oublierApercu(); this.preparer(); this.majHud(); },
    finDuTour: () => this.terminer(),
    objet: ref => { const { moi } = this.infos; if (moi) void this.agir(() => combat.utiliserObjet(this.etat, moi, ref)); },
    actionBoss: id => { const { moi } = this.infos; if (moi) void this.agir(() => combat.actionBoss(this.etat, moi, id)); },
    accelerer: v => { this.infos.accelere = v; if (!this.infos.moi) this.vue.vitesse = this.vitesse; this.majHud(); },
    choisirCommande: id => { const r = combat.choisirCommande(this.etat, id); if (r.ok) son.jouer('craie'); else this.infos.message = r.raison; this.vu = this.voir(); this.majHud(); },
    bonusCommande: (id, quoi) => { combat.choisirBonusCommande(this.etat, id, quoi); this.demande.contexte.bonusCommande[id] = quoi; this.vu = this.voir(); this.majHud(); },
    envoyer: () => {
      if (this.etat.phase !== 'miseEnPlace' || this.infos.occupe) return;
      const r = combat.commencer(this.etat);
      if (!r.ok) { this.infos.message = r.raison; this.majHud(); return; }
      this.infos.occupe = true; this.infos.moi = null;
      this.vue.calques.effacer('departs-amis', 'departs-ennemis');
      void this.montrer(r).then(() => { this.p.marges(); this.cadrer(); const f = this.depart; this.depart = null; f?.(); });
    },
    abandonner: () => { void this.rendreSonTablier(); },
    confierAIA: (id, oui) => {
      const c = combat.trouver(this.etat, id); if (!c) return;
      c.controle = oui ? 'ia' : 'joueur'; this.vu = this.voir(); this.majHud();
      if (oui && this.infos.moi === id && !this.infos.occupe) this.suite();
    },
    regarder: id => this.regarder(id)
  };
  /** Abandonner : toute la brigade rentre. Une animation en cours finit d'abord. */
  private async rendreSonTablier(): Promise<void> {
    for (let i = 0; i < 60 && this.infos.occupe; i++) await dormir(100);
    if (this.etat.phase === 'miseEnPlace') { this.infos.moi = null; combat.commencer(this.etat); const f = this.depart; this.depart = null; setTimeout(() => f?.(), 0); }
    for (const c of [...this.etat.combattants]) if (c.genre === 'artisan' && c.vivant && this.etat.phase === 'combat') combat.abandonner(this.etat, c.id);
    this.vu = this.voir(); this.arrete = true;
    const f = this.finDeTour; this.finDeTour = null; f?.();
  }
  private regarder(id: string | null): void {
    const c = id ? this.vu.combattants.find(x => x.id === id) : null;
    this.infos.regarde = c?.id ?? null;
    this.vue.calques.effacer('regarde');
    if (c?.case && this.etat.phase === 'combat') {
      const p = this.vue.pions.get(c.id); if (p) this.enEntier(p, 80);
      if (c.camp === 'monstres' && this.infos.moi && !this.infos.choisi) this.vue.calques.poser('regarde', combat.deplacementsPossibles(this.vu, c.id, { sansRideau: true }).map(a => a.case), ATTEINTE);
    }
    this.majHud();
  }

  // --- Les doigts --------------------------------------------------------------------------------------------------------
  private sous(px: number, py: number): { case: Case | null; pion: Pion | null } {
    const m = this.vue.camera.versMonde(px, py), marge = 6 / this.vue.camera.zoom;
    return { case: this.vue.caseEn(m.x, m.y), pion: this.vue.pionEn(m.x, m.y, marge) };
  }
  /** La case voulue : le corps touché si l'on peut le viser, sinon le sol sous le doigt. */
  private voulue(px: number, py: number): { case: Case | null; pion: Pion | null } {
    const s = this.sous(px, py);
    if (this.infos.choisi) {
      if (s.pion && this.visables.get(cle(s.pion.case))?.visable) return { case: s.pion.case, pion: s.pion };
      return s;
    }
    // Le sol passe devant un corps qui ne fait que déborder sur la case
    if (s.case && this.pas.has(cle(s.case)) && (!s.pion || !memes(s.pion.case, s.case))) return { case: s.case, pion: null };
    return s;
  }
  readonly gestes: SuiteGestes = {
    toucher: (x, y) => {
      if (this.etat.phase === 'miseEnPlace') return this.placer(x, y);
      const s = this.voulue(x, y), { moi, occupe } = this.infos;
      if (!moi || occupe) { this.regarder(s.pion && s.pion.id !== this.infos.regarde ? s.pion.id : null); return; }
      if (s.case && this.vise && memes(this.vise, s.case) && this.infos.apercu) { this.actions.valider(); return; }
      if (!this.infos.choisi && s.pion) { son.jouer('toucher'); this.oublierApercu(); this.regarder(s.pion.id === this.infos.regarde ? null : s.pion.id); return; }
      if (this.infos.regarde) this.regarder(null);
      if (!s.case) { this.actions.annuler(); return; }
      if (this.viser(s.case)) son.jouer('toucher');
      this.majHud();
    },
    appuiLong: (x, y) => {
      const s = this.sous(x, y), o = s.case && this.vu.sol.find(q => q.cases.some(c => memes(c, s.case!)));
      if (s.pion) this.regarder(s.pion.id);
      else if (o) ui.message(o.texte ?? `${o.nom} : ${o.reste > 0 ? `encore ${o.reste} tour${o.reste > 1 ? 's' : ''}` : 'jusqu’au prochain passage'}.`, 'info');
    },
    glisser: (dx, dy) => { this.vue.camera.suivre(null); this.vue.camera.glisser(dx, dy); },
    lacher: (x, y) => this.vue.camera.lacher(x, y),
    pincer: (f, x, y) => this.vue.camera.pincer(f, x, y),
    survol: q => {
      if (!q || !this.infos.moi || this.infos.occupe || this.etat.phase !== 'combat') return;
      const s = this.voulue(q.x, q.y); this.vue.pointee = s.case;
      if (!s.case || (this.vise && memes(this.vise, s.case))) return;
      if ((this.infos.choisi && this.visables.get(cle(s.case))?.visable) || (!this.infos.choisi && this.pas.has(cle(s.case)) && !s.pion)) { this.viser(s.case, true); this.majHud(); }
      else if (this.infos.apercu) { this.oublierApercu(); this.majHud(); }
    }
  };
  private placer(x: number, y: number): void {
    const s = this.sous(x, y), d = this.etat.carte.departs[this.etat.depart]!, artisan = s.pion && this.etat.combattants.find(c => c.id === s.pion!.id && c.genre === 'artisan');
    if (this.infos.occupe) return;
    const surDepart = s.case && d.artisans.some(c => memes(c, s.case!));
    if (artisan && artisan.id !== this.infos.moi && artisan.controle === 'joueur') { son.jouer('toucher'); this.choisirAPlacer(artisan.id); this.majHud(); return; }
    if (surDepart && this.infos.moi) {
      const r = combat.placer(this.etat, this.infos.moi, s.case!);
      if (!r.ok) { this.infos.message = r.raison; son.jouer('refus'); this.majHud(); return; }
      son.jouer('toucher'); this.infos.message = '';
      this.vu = this.voir();
      for (const e of r.evenements) if (e.type === 'placement') void this.vue.pions.get(e.id)?.bondir(e.case, { duree: 230, haut: 26 });
      this.majHud(); return;
    }
    if (s.pion) { this.regarder(s.pion.id === this.infos.regarde ? null : s.pion.id); return; }
    this.regarder(null);
  }

  // =====================================================================================================================
  // Chaque image
  // =====================================================================================================================
  maj(_t: number, dt: number): void {
    // Le Minuteur ne court que quand on peut agir
    const t = this.infos.temps;
    if (t && this.infos.moi && !this.infos.occupe && this.etat.phase === 'combat' && !ui.ouvert()) {
      const avant = Math.ceil(t.reste); t.reste -= Math.min(dt, 250) / 1000;
      const ici = Math.ceil(t.reste);
      if (ici !== avant) { this.hudSale = true; if (ici === 10) son.jouer('dix-secondes'); else if (ici > 0 && ici <= 5) son.jouer('tic'); }
      if (t.reste <= 0) { this.infos.temps = null; ui.message('Le temps est écoulé.', 'info'); this.terminer(true); }
    }
    for (const p of this.vue.pions.values()) if (p.enMarche) {
      const c = `${Math.round(p.cx)},${Math.round(p.cy)}`;
      if (this.dernierPas.get(p) !== c) { this.dernierPas.set(p, c); son.jouer(pasPour(this.vue.carte.matieres[Math.round(p.cy)]?.[Math.round(p.cx)] ?? '')); }
    }
    if (this.hudSale && (this.hudQuand += dt) > 70) { this.hudSale = false; this.hudQuand = 0; ui.majCombat(this.vu, this.infos); }
  }
  private majHud(): void { this.hudSale = false; this.hudQuand = 0; ui.majCombat(this.vu, this.infos); }
  recadrer(): void { if (this.vue && !this.vue.detruite) this.cadrer(true); }

  // =====================================================================================================================
  // Montrer ce qui vient d'arriver
  // =====================================================================================================================
  private async montrer(r: ResultatAction): Promise<void> {
    const final = this.voir(), l = combat.evenementsPour(this.etat, r.evenements ?? [], 'artisans');
    this.infos.occupe = true; this.majHud();
    for (let i = 0; i < l.length && !this.arrete; i++) {
      const e = l[i]!;
      try { ui.noterCombat(e, this.vu, final); this.rattraper(e, final); await this.borner(this.animer(e, l[i + 1], final), 6000); } catch (x) { console.error('[combat] événement', e.type, x); }
      this.hudSale = true;
    }
    await this.calmer();
    if (this.arrete) return;
    this.vu = final; this.synchroniser(); this.majHud();
  }

  /** Fait avancer l'état montré d'un seul événement : la frise et les barres suivent l'image. */
  private rattraper(e: Evenement, final: EtatCombat): void {
    const v = this.vu, qui = (id: string | null | undefined) => v.combattants.find(c => c.id === id);
    switch (e.type) {
      case 'debut': v.phase = 'combat'; v.frise = [...e.frise]; v.indexActif = -1; v.commande = final.commande; v.minuteur = final.minuteur; break;
      case 'manche': v.manche = e.n; break;
      case 'tour': { if (!v.frise.includes(e.id)) v.frise = [...final.frise]; v.indexActif = v.frise.indexOf(e.id); v.manche = e.manche; const c = qui(e.id); if (c) { c.cm = e.cm; c.pas = e.pas; } break; }
      case 'deplacement': { const c = qui(e.id); if (c) { c.pas = Math.max(0, c.pas - (e.chemin.length - 1)); c.case = e.chemin[e.chemin.length - 1] ?? c.case; } break; }
      case 'pousse': case 'attire': case 'ramene': { const c = qui(e.cible); if (c) c.case = e.chemin[e.chemin.length - 1] ?? c.case; break; }
      case 'bond': case 'dans-le-dos': { const c = qui(e.id); if (c) c.case = e.vers; break; }
      case 'echange': { const a = qui(e.id), b = qui(e.avec); if (a) a.case = e.vers; if (b) b.case = e.de; break; }
      case 'apparition': case 'revele': { const c = qui(e.id); if (c) c.case = e.case; break; }
      case 'rideau': { const c = qui(e.id); if (c) { c.cm = Math.max(0, c.cm - e.cmPerdus); c.pas = Math.max(0, c.pas - e.pasPerdus); } break; }
      case 'lancer': { const c = qui(e.id); if (c) c.cm = Math.max(0, c.cm - e.cm); break; }
      case 'objet': { const c = qui(e.id); if (c) { c.cm = Math.max(0, c.cm - e.cm); c.objets[e.ref] = e.reste; } break; }
      case 'degats': {
        const c = qui(e.cible); if (!c) break;
        c.victuailles = e.victuailles; c.entame = Math.max(0, c.victuaillesMax - e.max);
        let a = e.absorbe; for (const b of c.boucliers) { const x = Math.min(a, b.restant); b.restant -= x; a -= x; }
        c.boucliers = c.boucliers.filter(b => b.restant > 0); break;
      }
      case 'soin': { const c = qui(e.cible); if (c) c.victuailles = e.victuailles; break; }
      case 'bouclier': { const c = qui(e.cible); if (c) c.boucliers.push({ valeur: e.valeur, restant: e.valeur, tours: e.tours, source: e.source }); break; }
      case 'etat': { const c = qui(e.cible); if (c) { c.etats = c.etats.filter(x => x.etat !== e.etat); if (e.action === 'pose') c.etats.push({ etat: e.etat, tours: e.tours, couches: e.couches, source: e.source }); } break; }
      case 'retrait': { const c = qui(e.cible); if (c) c[e.quoi] = Math.max(0, c[e.quoi] - e.n); break; }
      case 'gain-cm': { const c = qui(e.cible); if (c) c.cm += e.n; break; }
      case 'tombe': case 'quitte': { const c = qui(e.id); if (c) c.vivant = false; break; }
      case 'invoque': {
        const c = final.combattants.find(x => x.id === e.id);
        if (c && !qui(e.id)) v.combattants.push({ ...combat.cloner({ ...final, combattants: [c] }).combattants[0]!, victuailles: e.victuailles, case: e.case, vivant: true });
        v.frise = final.frise.filter(id => qui(id)?.vivant); break;
      }
      case 'pose': {
        const o = final.sol.find(x => x.id === e.objet), s = e.poseur && e.sortId ? this.sort(e.poseur, e.sortId) : undefined;
        if (!v.sol.some(x => x.id === e.objet)) v.sol.push(o ?? ({ id: e.objet, quoi: e.quoi, poseur: e.poseur, camp: e.camp, sortId: e.sortId, nom: s?.nom ?? '', element: s?.element ?? 'N', case: e.case, cases: e.cases, tours: e.tours, reste: e.tours, declenche: null, zone: null, touche: null, effets: [], cache: e.cache, entite: e.entite, aspect: e.aspect } satisfies ObjetAuSol));
        break;
      }
      case 'cuisson': { const o = v.sol.find(x => x.id === e.objet); if (o) o.reste = e.reste; break; }
      case 'disparait': v.sol = v.sol.filter(x => x.id !== e.objet); break;
      case 'commande': if (v.commande && e.respectee === false) { v.commande.respectee = false; v.commande.raison = e.raison ?? null; } break;
      case 'boss-phase': if (v.boss) v.boss.phase = e.phase; break;
      case 'boss-annonce': if (v.boss) v.boss.annonces = [...v.boss.annonces.filter(a => a.id !== e.annonce.id), e.annonce]; break;
      case 'boss-jauges': if (v.boss) { v.boss.jauges = e.jauges; v.boss.consigne = e.consigne; } break;
      case 'boss-effet': if (e.effet.startsWith('terrain:')) v.carte.lignes = [...final.carte.lignes]; break;
      default: break;
    }
  }
  private relire(id: string): void { const p = this.vue.pions.get(id), c = this.vu.combattants.find(x => x.id === id); if (p && c) this.garnir(p, c); }

  private async animer(e: Evenement, apres: Evenement | undefined, final: EtatCombat): Promise<void> {
    const { vue, effets } = this, pion = (id: string | null | undefined): Pion | null => (id ? vue.pions.get(id) ?? null : null), bruit = (delai = 0) => son.jouer(son.effetPour(e), delai ? { delai } : undefined);
    const dire = (p: Pion | null, t: string, teinte: number, corps = 16): void => { if (p) vue.flotter(t, p, { teinte, corps }); };
    // Ce qui déplace ou change de main attend que les coups d'avant se voient
    if (['tour', 'fin-tour', 'deplacement', 'lancer', 'bond', 'echange', 'dans-le-dos', 'boss-phase', 'manche', 'fin', 'boss-effet'].includes(e.type)) await this.calmer();
    switch (e.type) {
      case 'debut': bruit(); await this.attendre(200); return;
      case 'manche': if (e.n > 1) bruit(); return;
      // Annoncée une fois ; ensuite, le compteur de manches dit où on en est.
      case 'heure-de-pointe':
        if (!e.debut) return;
        bruit();
        ui.annonce('C’est l’heure de pointe !', `Désormais, à chaque manche, tous les coups font ${e.pct} % de plus. Des deux côtés !`, 'boss');
        await this.attendre(1100);
        return;
      case 'tour': {
        for (const p of vue.pions.values()) { const c = this.vu.combattants.find(x => x.id === p.id); p.anneau(c?.genre !== 'ustensile', p.id === e.id); }
        const p = pion(e.id), c = this.vu.combattants.find(x => x.id === e.id);
        vue.vitesse = c?.genre === 'artisan' && c.controle === 'joueur' ? 1 : this.vitesse;
        this.p.marges();
        if (p) this.enEntier(p, 62);
        await this.attendre(140); return;
      }
      case 'fin-tour': pion(e.id)?.anneau(true, false); return;
      case 'deplacement': { const p = pion(e.id); if (!p) return; vue.camera.montrer(vue.point(e.chemin[e.chemin.length - 1]!), 60); await p.marcher(e.chemin); return; }
      case 'pousse': case 'attire': case 'ramene': { const p = pion(e.cible); bruit(); if (p) await p.glisser([p.case, ...e.chemin]); return; }
      case 'bond': case 'dans-le-dos': { const p = pion(e.id); bruit(); if (p) await p.bondir(e.vers); return; }
      case 'echange': { bruit(); await Promise.all([pion(e.id)?.bondir(e.vers), pion(e.avec)?.bondir(e.de)]); return; }
      case 'rideau': { bruit(); const p = pion(e.id); dire(p, `Rideau : ${[e.cmPerdus && `−${e.cmPerdus} CM`, e.pasPerdus && `−${e.pasPerdus} Pas`].filter(Boolean).join(', ') || 'passé !'}`, 0xffc14d, 15); await this.attendre(220); return; }
      case 'bute': {
        const p = pion(e.id), cache = !!e.contre && this.vu.combattants.some(x => x.id === e.contre && !x.case);
        bruit(); if (p) this.leger(p.animer('coup'));
        dire(p, e.rideau ? 'Retenu !' : cache ? 'Il y a quelqu’un !' : 'Bloqué', cache ? 0xffb45c : GRIS, cache ? 16 : 14); await this.attendre(cache ? 320 : 160); return;
      }
      case 'revele': { const p = pion(e.id); bruit(); if (p) { p.placer(e.case); p.transparence(0.6); } else { const c = this.vu.combattants.find(x => x.id === e.id); if (c) await this.faireVenir(c, e.case); } await this.attendre(120); return; }
      case 'lancer': await this.jeter(e); return;
      case 'degats': {
        const p = pion(e.cible), force = Math.min(1, e.perdu / Math.max(1, e.max) * 2.4), c = this.vu.combattants.find(x => x.id === e.cible);
        bruit();
        if (p) {
          if (e.perdu > 0 || e.absorbe > 0) { effets.impact(p.coeur, e.element, force, e.maitre); this.leger(p.animer('coup', { duree: 300 })); }
          if (e.perdu > 0) vue.flotter(`−${nombre(e.perdu)}`, p, { teinte: e.maitre ? OR : c?.camp === 'artisans' ? ROUGE : 0xffffff, corps: e.maitre ? 32 : 23 + 6 * force });
          else dire(p, e.absorbe > 0 ? `(${nombre(e.absorbe)})` : e.raison ?? '0', e.absorbe > 0 ? BLEU : GRIS, 17);
          if (e.perdu > 0 && e.raison) dire(p, e.raison, CREME, 13);
          if (e.maitre || force > 0.7) vue.camera.secouer(e.maitre ? 5 : 3);
        }
        this.relire(e.cible);
        await this.attendre(apres?.type === 'degats' ? 45 : 150); return;
      }
      case 'soin': { const p = pion(e.cible); bruit(); if (p) { effets.soin(p.coeur, Math.min(1, e.valeur / Math.max(1, e.max) * 2)); dire(p, `+${nombre(e.valeur)}`, VERT, 22); } this.relire(e.cible); await this.attendre(110); return; }
      case 'bouclier': { const p = pion(e.cible); bruit(); if (p && !e.total) dire(p, 'Effacé : bouclier', 0xffb45c, 15); else if (p) { effets.bouclier(p.coeur); dire(p, `+${nombre(e.valeur)}`, BLEU, 20); } this.relire(e.cible); await this.attendre(110); return; }
      case 'ecrasement': { const p = pion(e.cible); bruit(); if (p) { effets.ecrasement(p.pieds); this.leger(p.animer('coup')); } vue.camera.secouer(4); await this.attendre(90); return; }
      case 'resiste': bruit(); dire(pion(e.cible), 'Résiste', GRIS, 15); return;
      case 'etat': {
        const p = pion(e.cible);
        if (e.action === 'pose') { bruit(); if (p) { effets.etat(p.coeur, e.etat); dire(p, nomEtat[e.etat] + (e.couches > 1 ? ` ×${e.couches}` : ''), ETATS_BONS.includes(e.etat) ? VERT : 0xffb45c, 15); } await this.attendre(60); }
        else if (e.efface) { bruit(); dire(p, `Effacé : ${nomEtat[e.etat]}`, ETATS_BONS.includes(e.etat) ? 0xffb45c : VERT, 15); await this.attendre(60); }
        this.relire(e.cible); return;
      }
      case 'retrait': bruit(); dire(pion(e.cible), e.n > 0 ? `−${e.n} ${e.quoi === 'cm' ? 'CM' : 'Pas'}` : 'Esquivé', e.n > 0 ? BLEU : GRIS, 17); await this.attendre(50); return;
      case 'bonus': if (e.action === 'pose' || e.efface) { bruit(); dire(pion(e.cible), `${e.efface ? 'Effacé : ' : ''}${texteBonus(e.carac, e.valeur)}`, (e.valeur >= 0) === !e.efface ? VERT : 0xffb45c, 15); await this.attendre(50); } return;
      case 'gain-cm': bruit(); dire(pion(e.cible), `+${e.n} CM`, BLEU, 17); return;
      case 'entame': bruit(); return;
      case 'rebond': { const a = pion(e.de), b = pion(e.vers); if (a && b) await effets.rebond(a.coeur, b.coeur, 'C'); return; }
      case 'renforce': bruit(); dire(pion(e.id), 'Renforcé !', VERT, 15); return;
      case 'maree': bruit(); return;
      case 'pose': { const o = this.vu.sol.find(x => x.id === e.objet); bruit(); effets.poser(e.cases, o?.element ?? 'N', e.quoi); this.objets.maj(this.vu.sol); if (e.entite) { const c = final.combattants.find(x => x.id === e.entite); if (c && !pion(c.id)) { const q = { ...c, vivant: true, case: e.case }; if (!this.vu.combattants.some(x => x.id === c.id)) this.vu.combattants.push(q); const p = await this.faireVenir(q, e.case); if (p) this.leger(p.animer('apparition')); } } await this.attendre(120); return; }
      case 'cuisson': this.objets.maj(this.vu.sol); return;
      case 'declenchement': {
        bruit(); const o = this.vu.sol.find(x => x.id === e.objet), ici = pion(e.cible)?.pieds ?? (e.case ? vue.point(e.case) : null);
        if (ici) { effets.impact(ici, o?.element ?? 'N', 0.6); if (e.quoi === 'piege') vue.flotter('Piège !', ici, { teinte: ROUGE, corps: 17 }); }
        await this.attendre(130); return;
      }
      case 'disparait': this.objets.maj(this.vu.sol); return;
      case 'invoque': {
        bruit(); const c = this.vu.combattants.find(x => x.id === e.id), p = c && await this.faireVenir(c, e.case);
        effets.apparition(vue.point(e.case)); if (p) await p.animer('apparition'); return;
      }
      case 'apparition': {
        bruit(); effets.apparition(vue.point(e.case)); let p = pion(e.id);
        if (p) p.placer(e.case); else { const c = this.vu.combattants.find(x => x.id === e.id) ?? final.combattants.find(x => x.id === e.id); p = c ? await this.faireVenir(c, e.case) : null; }
        if (p) await p.animer('apparition'); return;
      }
      case 'tombe': {
        const p = pion(e.id); bruit(); if (!p) return;
        const grand = !!this.vu.combattants.find(x => x.id === e.id)?.boss;
        p.barreDeVie(null); p.marqueurs([]); p.anneau(false);
        effets.chute(p.pieds, grand); if (grand) vue.camera.secouer(9);
        this.leger(p.animer('chute', { garder: true }).then(() => { if (vue.pions.get(e.id) === p) vue.retirer(e.id); }));
        await this.attendre(grand ? 700 : 240); return;
      }
      case 'objet': { bruit(); const p = pion(e.id); dire(p, systeme.objet(e.ref).nom, CREME, 15); if (p) await p.animer('incantation', { duree: 420 }); return; }
      case 'quitte': vue.retirer(e.id); return;
      case 'absent': return;
      case 'commande': if (e.respectee === false) { bruit(); ui.message(`Commande ratée. ${e.raison ?? ''}`, 'info'); } return;
      case 'boss-phase': bruit(); vue.camera.secouer(7); if (e.nom || e.annonce) ui.annonce(e.nom || `Phase ${e.phase}`, e.annonce, 'boss'); await this.attendre(1100); return;
      case 'boss-annonce': bruit(); this.majBoss(); if (e.annonce.cases[0]) vue.camera.montrer(vue.point(e.annonce.cases[0]), 50); await this.attendre(420); return;
      case 'boss-jauges': return;
      case 'boss-effet': {
        bruit(); const de = e.de ? vue.point(e.de) : null, boss = pion(this.vu.boss?.boss);
        if (e.texte) dire(boss, e.texte, CREME, 15);
        if (e.effet.startsWith('terrain:')) this.majBoss();
        await effets.boss(e.effet, de, e.vers ?? []); return;
      }
      default: return;
    }
  }

  /** Un sort : le geste du lanceur, puis l'effet jusqu'à la cible. */
  private async jeter(e: Extract<Evenement, { type: 'lancer' }>): Promise<void> {
    const { vue } = this, p = vue.pions.get(e.id), s = this.sort(e.id, e.sortId), c = this.vu.combattants.find(x => x.id === e.id); if (!p) return;
    const vers = e.case ?? c?.case ?? p.case, sol = vue.point(vers), cible = [...vue.pions.values()].find(q => q !== p && memes(q.case, vers)), pose = s?.effets.some(b => b.type === 'pose' || b.type === 'invoque') ?? false;
    const genre: Geste['genre'] = !s || memes(vers, p.case) || s.touche === 'allies' ? 'soutien' : pose && !s.effets.some(b => b.type === 'degats') ? 'pose' : s.rayon.max <= 1 && !s.zone.taille ? 'corps' : s.zone.taille > 0 || s.zone.forme !== 'case' ? 'zone' : 'distance';
    const cases = s ? combatPlus.casesZone(this.vu, s.zone, p.case, vers, c?.orientation).map(x => x.case) : [vers], element: ElementSort = e.element;
    vue.camera.montrer(sol, 56);
    vue.flotter(e.maitre ? `${e.nom} !` : e.nom, p, { teinte: e.maitre ? OR : TEINTE_ELEMENT[element], corps: e.maitre ? 19 : 15, duree: 1500 });
    if (c?.etats.some(x => x.etat === 'derobe')) p.transparence(0.8);
    this.leger(p.animer(genre === 'corps' ? 'attaque' : 'incantation', { ...(memes(vers, p.case) ? {} : { vers }) }));
    son.jouer(son.effetPour(e), { delai: genre === 'corps' ? 60 : 120 });
    await this.attendre(genre === 'corps' ? 130 : 260);
    if (e.cache) return;
    await this.borner(this.effets.lancer({ de: p.coeur, vers: cible ? cible.coeur : { x: sol.x, y: sol.y - 14 }, element, genre, maitre: e.maitre, cases, sortId: e.sortId }), 1600);
  }
}
