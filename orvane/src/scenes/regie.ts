// La régie : qui tient l'écran (titre, exploration, combat), et la réponse à chaque demande de l'interface.
import type { ContexteCombat, Demande, ResultatFinDeCombat } from '../types/api';
import type { BossDef, MoyenVoyage } from '../types/contenu';
import type { Artisan } from '../types/etat';
import { combat } from '../combat';
import { groupeBoss } from '../combat/monstres';
import type { ArtisanCombat } from '../combat/types';
import { D } from '../donnees';
import { estChezSoi } from '../donnees/chez-soi';
import { monde } from '../monde';
import { bus } from '../noyau/bus';
import { jeu } from '../noyau/jeu';
import { nombre } from '../noyau/textes';
import { son } from '../audio';
import { artisanDePnj } from '../rendu/artisan';
import { systeme } from '../systeme';
import { ui } from '../ui';
import { type DemandeCombat, SceneCombat } from './combat';
import { Exploration } from './exploration';
import type { Plateau } from './plateau';

/** Là où se jouent les matchs que l'on ne peut pas jouer sur place. */
const ARENE = 'grand-etal.arene';
const borner = (v: number, a: number, b: number): number => Math.max(a, Math.min(b, v)), dormir = (ms: number): Promise<void> => new Promise(f => setTimeout(f, ms));

export class Regie {
  readonly exploration: Exploration;
  combat: SceneCombat | null = null;
  ou: 'titre' | 'exploration' | 'combat' = 'titre';
  private enCours = false;

  constructor(private readonly p: Plateau) {
    this.exploration = new Exploration(p);
    bus.sur('demande', d => { void this.repondre(d); });
    bus.sur('compte:change', () => this.reglerSon());
    this.reglerSon();
  }
  private reglerSon(): void { const o = jeu.charge ? jeu.compte.options : null; if (o) son.volumes(o.volumeMusique, o.volumeSons); }

  /** L'écran titre, au démarrage ou en quittant la partie. */
  async titre(): Promise<void> {
    this.ou = 'titre'; this.exploration.partir(); ui.hudExploration(false); son.ambiance(null); son.musique('titre');
    await ui.ouvrir('titre');
  }

  private async repondre(d: Demande): Promise<void> {
    if (d.quoi === 'montrer') { if (this.ou === 'exploration' && this.exploration.carte?.id === d.carte && d.case) this.exploration.montrer(d.case); else await ui.ouvrir('carte', { carte: d.carte }); return; }
    if (d.quoi === 'engager') { this.rejoindre(d.groupe); return; }
    if (d.quoi === 'marcher') { if (this.ou === 'exploration') this.exploration.marcher(); return; }
    if (!(await this.libre())) { console.warn('[régie] déjà occupée, demande ignorée', d); return; }
    this.enCours = true;
    try {
      switch (d.quoi) {
        case 'titre': void this.titre(); break;
        case 'jouer': case 'quitter-donjon': await this.explorer(); break;
        case 'voyager':
          // Le panneau de voyage a déjà payé et déplacé la brigade ; un habitant qui propose un voyage n'a rien fait
          if (jeu.artisan.position.carte !== d.carte || d.case) { const r = systeme.arriver(jeu.compte, { carte: d.carte, ...(d.case ? { case: d.case } : {}) }); if (!r.ok) { ui.message(r.raison!, 'refus'); break; } }
          if (this.ou === 'exploration' && d.moyen !== 'pnj') await this.exploration.embarquerPour(d.moyen); else son.jouer('porte');
          await this.explorer(true, d.moyen === 'pnj' ? undefined : d.moyen); break;
        case 'chez-soi': {
          const { compte } = jeu, dedans = !!systeme.chezSoi(compte)?.dedans, r = d.pays ? systeme.repeindreChezSoi(compte, d.pays) : dedans ? systeme.sortirDeChezSoi(compte) : systeme.entrerChezSoi(compte);
          if (!r.ok) { ui.message(r.raison!, 'refus'); break; }
          if (d.pays) son.jouer('recolte-cueilleur'); else if (this.ou === 'exploration' && !dedans) await this.exploration.pousserLaPorte(); else son.jouer('porte');
          this.ou = 'exploration'; await this.exploration.entrer(d.pays || dedans ? { arrivee: false } : { par: 'porte' }); break;
        }
        case 'combat': await this.combatVoulu(d.groupe); break;
        case 'entrer-donjon': await this.donjon(); break;
        case 'service': await this.service(); break;
        case 'concours': await this.concours(d.adversaire); break;
        case 'duel': await this.duel(d.pnj); break;
      }
    } catch (e) { console.error('[régie]', d, e); ui.message('Quelque chose a brûlé en cuisine. La partie est sauvée : on reprend.', 'refus'); await this.explorer().catch(x => console.error(x)); } finally { this.enCours = false; }
  }

  /** Laisse finir ce qui est en route (une carte qui s'ouvre) au lieu d'oublier la demande. */
  private async libre(): Promise<boolean> { for (let i = 0; i < 40 && this.enCours; i++) await dormir(100); return !this.enCours; }

  /** Ferme ce qui restait ouvert en marchant, et attend la réponse si un panneau demande quelque chose avant de se fermer (« Tes points ») : on se bat avec ce qu'on vient de choisir. */
  private async tableRase(): Promise<void> {
    for (let i = 0; i < 6 && ui.ouvert() !== 'boite' && ui.fermer(); i++) await dormir(0);
    while (ui.ouvert() === 'boite') await dormir(80);
  }

  /** Montre la carte où se trouve la brigade. Une visite de donjon en cours reprend là où elle en était. */
  private async explorer(arrivee = true, par?: MoyenVoyage): Promise<void> {
    if (systeme.visite(jeu.compte)?.dedans) { await this.donjon(true); return; }
    this.ou = 'exploration';
    await this.exploration.entrer({ arrivee, ...(par ? { par } : {}) });
  }

  // --- Les combats --------------------------------------------------------------------------------------------------------
  private artisans(): ArtisanCombat[] { return systeme.brigade(jeu.compte).map(a => systeme.preparerCombat(a, a.aide ? 'ia' : 'joueur')); }
  private bonus(): Record<string, 'savoirFaire' | 'ristourne'> { return Object.fromEntries(systeme.brigade(jeu.compte).map(a => [a.id, jeu.compte.options.bonusCommande])); }

  private async livrer(d: DemandeCombat): Promise<ResultatFinDeCombat> {
    // Un panneau resté ouvert cacherait le combat
    for (let i = 0; i < 6 && ui.fermer(); i++);
    this.exploration.partir(); this.ou = 'combat'; son.ambiance(null);
    this.combat = new SceneCombat(this.p);
    try { return await this.combat.jouer(d); } finally { this.combat = null; ui.hudCombat(null); }
  }

  /** « Engager » : on marche jusqu'au groupe, et le service commence. */
  private rejoindre(uid: string): void {
    if (this.ou !== 'exploration') return;
    if (!this.exploration.rejoindre(uid, () => { void this.engager(uid); })) ui.message('Impossible de les rejoindre d’ici.', 'refus');
  }
  private async engager(uid: string): Promise<void> {
    if (!(await this.libre())) return;
    await this.tableRase();
    const g = this.exploration.groupe(uid), carte = this.exploration.carte;
    if (!g || !carte || this.ou !== 'exploration') return;
    this.enCours = true;
    try {
      const monstres = g.membres.map((m, i) => combat.instancierMonstre(D.monstre(m.monstre), m.niveau, `${m.monstre}-${i + 1}`)), rare = g.rare;
      const r = await this.livrer({
        carte, autour: g.case, artisans: this.artisans(), monstres, options: { minuteur: jeu.compte.options.minuteur, arrivage: monde.arrivage(g, jeu.compte.monde.temps) },
        contexte: { carteId: carte.id, groupe: uid, arrivage: monde.arrivage(g, jeu.compte.monde.temps), bonusCommande: this.bonus() }
      });
      if (r.victoire && rare) ui.message('Une rareté de plus au bestiaire !', 'succes');
      await this.apres(r);
    } catch (e) { console.error('[régie] combat', e); ui.message('Le combat a été interrompu.', 'refus'); await this.explorer(false); } finally { this.enCours = false; }
  }
  private async apres(r: ResultatFinDeCombat, contexte?: ContexteCombat): Promise<void> {
    await this.explorer(!r.victoire);
    if (!r.victoire) ui.message(`La brigade se réveille près du four, au chaud. Mange un morceau avant d’y retourner.${contexte ? this.pouce(contexte) : ''}`, 'info');
  }
  /** Ce que la défaite a coûté à ceux d'en face, s'ils reviennent moins forts. */
  private pouce(c: ContexteCombat): string { const n = systeme.coupDePouce(jeu.compte, c); return n ? ` En face aussi, on a laissé des plumes : ${n} % de force en moins au prochain essai.` : ''; }

  /** Un combat lancé par une conversation. À l'Astrelier, on s'entraîne : perdre ne coûte rien. */
  private async combatVoulu(ids: readonly string[]): Promise<void> {
    const a = jeu.artisan, carte = monde.carte(a.position.carte), boss = ids.map(id => (D.existe('boss', id) ? D.boss(id) : null)).find(Boolean) as BossDef | undefined, compte = new Map<string, number>();
    const monstres = ids.filter(id => D.existe('monstre', id) && !D.existe('boss', id)).map(id => {
      const def = D.monstre(id), n = (compte.get(id) ?? 0) + 1; compte.set(id, n);
      return combat.instancierMonstre(def, borner(a.niveau, def.niveaux[0], def.niveaux[1]), `${id}-${n}`);
    });
    // Un boss défié de vive voix vient avec sa garde ; le Moineau-Prix, au niveau de celui qui mène
    if (boss) monstres.push(...(boss.id === 'moineau-prix' ? systeme.combatImplantation(jeu.compte)?.monstres ?? [] : groupeBoss(boss, this.artisans().length)));
    if (!monstres.length) { ui.message('Personne ne répond à l’appel.', 'info'); return; }
    const contexte: ContexteCombat = { carteId: carte.id, arrivage: 0, bonusCommande: this.bonus(), ...(boss ? { boss: boss.id } : {}), ...(carte.zone === 'astrelier' ? { special: 'didacticiel' as const } : {}) };
    const r = await this.livrer({
      carte, autour: a.position.case, artisans: this.artisans(), monstres, ...(boss ? { boss: boss.mecanique } : {}), options: { minuteur: jeu.compte.options.minuteur, ...systeme.avecCoupDePouce(jeu.compte, contexte) }, contexte
    });
    await this.apres(r, contexte);
  }

  /** Salle après salle, jusqu'au boss. Entre deux salles on peut ouvrir son sac, ou revenir plus tard sans repayer. `reprise` : la partie rouvre au milieu d'une visite. */
  private async donjon(reprise = false): Promise<void> {
    for (;;) {
      const v = systeme.visite(jeu.compte), c = systeme.combatDonjon(jeu.compte);
      // Plus personne à combattre : la visite est finie, on ressort devant la porte
      if (!v || !c) { if (v) systeme.salleSuivante(jeu.compte); break; }
      const carte = monde.carte(c.contexte.carteId);
      if (reprise) {
        reprise = false; this.ou = 'exploration';
        await this.exploration.entrer({ arrivee: false });
        if (!(await this.continuer(v.type === 'boss' ? 'Derrière la porte, le patron des lieux' : `Salle ${v.salle + 1} sur ${v.total}`))) { systeme.sortirDonjon(jeu.compte); break; }
      }
      ui.arrivee(carte.nom, `${v.donjon.nom}, ${v.type === 'boss' ? 'dernière salle' : `salle ${v.salle + 1} sur ${v.total}`}`);
      const r = await this.livrer({ carte, autour: carte.departs[0]?.monstres[0] ?? carte.depart, artisans: this.artisans(), monstres: c.monstres, options: c.options, contexte: c.contexte, ...(c.contexte.boss ? { boss: D.boss(c.contexte.boss).mecanique } : {}) });
      if (!r.victoire) { await this.exploration.entrer(); this.ou = 'exploration'; ui.message(`La brigade se réveille au four. La visite reste ouverte : reviens quand tu veux.${this.pouce(c.contexte)}`, 'info'); return; }
      const s = systeme.salleSuivante(jeu.compte);
      if (s.type === 'fini') break;
      if (!(await this.continuer(s.type === 'boss' ? 'Derrière la porte, le patron des lieux' : `Salle ${s.salle + 1} sur ${v.total}`))) { systeme.sortirDonjon(jeu.compte); break; }
    }
    this.ou = 'exploration';
    await this.exploration.entrer();
  }
  /** Ce qu'il reste de Victuailles à chacun, pour choisir en connaissance de cause. */
  private forces(): string {
    const l = systeme.brigade(jeu.compte), reste = (a: Artisan) => `${nombre(a.victuailles)} Victuailles sur ${nombre(systeme.caracteristiques(a).victuaillesMax)}`;
    return l.length === 1 ? `Il te reste ${reste(l[0]!)}.` : `${l.map(a => `${a.nom} : ${reste(a)}`).join('. ')}.`;
  }
  private async continuer(titre: string): Promise<boolean> {
    for (;;) {
      const k = await ui.choisir(titre, [
        { id: 'oui', texte: 'On continue', detail: 'La brigade pousse la porte.', icone: 'ui-epee' }, { id: 'sac', texte: 'Ouvrir le sac', detail: 'Le temps de manger un morceau.', icone: 'menu-sac' },
        { id: 'non', texte: 'Souffler dehors', detail: 'La visite reste ouverte, sans repayer la clé.', icone: 'menu-retour' }
      ], { annuler: null, texte: this.forces() });
      if (k !== 'sac') return k === 'oui';
      await ui.ouvrir('sac');
    }
  }

  private async service(): Promise<void> {
    const c = systeme.combatService(jeu.compte);
    if (!c) { ui.message('Aucun service en cours.', 'info'); return; }
    const carte = monde.carte(c.contexte.carteId);
    await this.livrer({ carte, autour: carte.departs[0]?.monstres[0] ?? carte.depart, artisans: this.artisans(), monstres: c.monstres, options: c.options, contexte: c.contexte, ...(c.contexte.boss ? { boss: D.boss(c.contexte.boss).mecanique } : {}) });
    await this.explorer(false);
    void ui.ouvrir('service');
  }
  private async concours(adversaire?: string): Promise<void> {
    const c = adversaire ? systeme.combatConcours(jeu.compte, adversaire) : null;
    if (!c) { void ui.ouvrir('concours'); return; }
    const { position } = jeu.artisan, ici = monde.carte(position.carte), carte = ici.flot || estChezSoi(ici.id) ? monde.carte(ARENE) : ici;
    if (ici.flot) ui.message('Personne ne se bat en barque : le match se joue à l’arène de Grand-Étal.', 'info');
    await this.livrer({ carte, autour: ici.flot ? carte.depart : position.case, artisans: c.artisans, monstres: c.monstres, options: c.options, contexte: c.contexte, dessins: c.dessins });
    await this.explorer(false);
    void ui.ouvrir('concours');
  }
  /** Seul à seul contre un maître du métier. Après, on se retrouve face à face : gagné, la conversation reprend d'elle-même. */
  private async duel(pnj: string): Promise<void> {
    const c = systeme.combatDuel(jeu.compte, pnj), a = jeu.artisan;
    if (!c) { ui.message('Personne ne relève le défi.', 'info'); return; }
    const r = await this.livrer({
      carte: monde.carte(a.position.carte), autour: a.position.case, artisans: c.artisans, monstres: c.monstres, options: c.options, contexte: c.contexte,
      dessins: { [c.monstres[0]!.uid]: artisanDePnj(D.pnj(pnj).dessin) }
    });
    await this.explorer(false);
    if (r.victoire) this.exploration.saluer(pnj); else ui.message(`Perdu pour cette fois, et rien de cassé. Le duel reste ouvert : reviens quand tu veux.${this.pouce(c.contexte)}`, 'info');
  }
}
