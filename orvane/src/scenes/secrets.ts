// Les secrets à l'écran : le signe posé sur la carte, la lueur quand on s'en approche, le geste, puis le coffre. Les règles sont dans src/systeme/secrets.ts.
import type { CarteJouable } from '../types/api';
import type { Case } from '../types/commun';
import type { SecretDef } from '../types/contenu';
import { son } from '../audio';
import { type PoseSecret, ecart, tailleSigne } from '../monde/secrets';
import { jeu } from '../noyau/jeu';
import type { Objet, VueCarte } from '../rendu/carte';
import { PLAN } from '../rendu/constantes';
import { Effets } from '../rendu/effets';
import { objetPeint } from '../rendu/icones';
import { type Image, image } from '../rendu/images';
import type { Pion } from '../rendu/pion';
import { systeme } from '../systeme';
import type { SuiteSecret } from '../systeme/secrets';
import { retenirAnnonces, ui } from '../ui';

export interface SecretVu { pose: PoseSecret; essai: ReturnType<typeof systeme.essaiSecret>; objet: Objet | null; image: Phaser.GameObjects.Image | null; angle: number | null; lueur: number }

/** À combien de cases le signe se met à briller, et d'où compte un tour. */
const PRES = 7, TOUR = 6;
const tremble = (o: Phaser.GameObjects.Image, force: number): void => {
  const x = o.x;
  o.scene.tweens.killTweensOf(o);
  o.scene.tweens.add({ targets: o, x: x + force, duration: 55, yoyo: true, repeat: 3, ease: 'Sine.inOut', onComplete: () => o.setX(x), onStop: () => o.setX(x) });
};

/** Les images des signes de la carte : les peintes sont déjà dans leur atlas, les icônes d'objets se préparent dans leurs couleurs. */
export async function preparerSignes(scene: Phaser.Scene, poses: readonly PoseSecret[]): Promise<Map<string, Image>> {
  const l = new Map<string, Image>();
  await Promise.all(poses.map(async ({ def, decor }) => {
    if (decor >= 0) return;
    const peinte = !def.couleurs && image(def.signe);
    if (peinte) { l.set(def.id, peinte); return; }
    const cle = `signe:${def.id}`, toile = def.couleurs ? await objetPeint(def.signe.slice(2), def.couleurs as [string, string?]) : null;
    if (!toile) return;
    if (!scene.textures.exists(cle)) scene.textures.addCanvas(cle, toile);
    l.set(def.id, { nom: '__BASE', cle, x: 0, y: 0, w: toile.width, h: toile.height, tl: toile.width, th: toile.height, piedX: toile.width / 2, base: toile.width * 0.6 });
  }));
  return l;
}

export class Secrets {
  private vus: SecretVu[] = [];
  private vue: VueCarte | null = null;
  private carte: CarteJouable | null = null;
  private effets: Effets | null = null;
  private derniere: Case | null = null;
  private signes = new Map<string, Image>();

  poser(vue: VueCarte, carte: CarteJouable, poses: readonly PoseSecret[], signes: Map<string, Image>): void {
    this.vider();
    this.signes = signes;
    if (!poses.length) return;
    this.vue = vue; this.carte = carte;
    this.vus = poses.map(pose => ({ pose, essai: systeme.essaiSecret(), objet: null, image: null, angle: null, lueur: 0 }));
    this.montrer();
  }
  vider(): void { this.effets?.detruire(); this.effets = null; this.vus = []; this.vue = null; this.carte = null; this.derniere = null; }

  /** Un signe peut n'apparaître qu'à son heure : on le pose, on le retire. */
  private montrer(): void {
    const { vue, carte } = this;
    if (!vue || !carte) return;
    for (const v of this.vus) {
      const { pose } = v, la = systeme.secretVisible(jeu.compte, jeu.artisan, pose.def);
      if (pose.decor >= 0) { const d = carte.decors[pose.decor]!; v.image = la ? vue.decors.find(o => o.pose.id === d.id && o.pose.case[0] === d.case[0] && o.pose.case[1] === d.case[1])?.image ?? null : null; continue; }
      if (la === !!v.objet) continue;
      if (!la) { const o = v.objet!; v.objet = v.image = null; vue.scene.tweens.add({ targets: [o.image, o.ombre].filter(x => !!x), alpha: 0, duration: 500, onComplete: () => o.detruire() }); continue; }
      const im = this.signes.get(pose.def.id); if (!im) continue;
      v.objet = vue.poser(im, pose.case, { hauteur: tailleSigne(pose.def)[1], k: 0.5 });
      v.image = v.objet.image;
    }
  }

  /** Un signe posé barre sa case. */
  obstacle([x, y]: Case): boolean { return this.vus.some(v => v.objet && v.pose.case[0] === x && v.pose.case[1] === y); }
  /** Le signe sous le doigt. Un grand décor ne se vise qu'en son milieu : on doit pouvoir marcher derrière. */
  viser(m: { x: number; y: number }, marge: number, c: Case | null): SecretVu | undefined {
    return this.vus.find(v => {
      if (!v.image) return false;
      if (c && ecart(v.pose, c) === 0) return true;
      const b = v.image.getBounds(), l = v.objet ? marge : -b.width * 0.18;
      return m.x > b.x - l && m.x < b.right + l && m.y > b.y - l && m.y < b.bottom + marge;
    });
  }
  /** Celui près duquel on se tient, pour attendre ou tourner. */
  private pres(c: Case, d: number): SecretVu[] { return this.vus.filter(v => v.image && ecart(v.pose, c) <= d); }

  /** L'artisan passe d'une case à l'autre : peut-être tourne-t-il autour de quelque chose. */
  pas(c: Case, moi: Pion): void {
    const avant = this.derniere;
    this.derniere = c;
    for (const v of this.vus) {
      if (!v.image || v.pose.def.geste.type !== 'tourner' || ecart(v.pose, c) > TOUR) { v.angle = null; continue; }
      const [l, h] = v.pose.emprise, a = Math.atan2(c[1] - (v.pose.case[1] - (h - 1) / 2), c[0] - (v.pose.case[0] - (l - 1) / 2));
      if (v.angle !== null && avant) {
        const d = Math.atan2(Math.sin(a - v.angle), Math.cos(a - v.angle)), suite = systeme.tournerSecret(jeu.compte, jeu.artisan, v.pose.def, v.essai, d);
        if (suite) this.suivre(v, suite, moi);
      }
      v.angle = a;
    }
  }
  /** Une seconde passe. `bouge` : l'artisan a changé de place, ou fait autre chose. */
  seconde(s: number, moi: Pion, bouge: boolean): void {
    if (!this.vue) return;
    this.montrer();
    for (const v of this.vus) {
      const c = moi.case, loin = ecart(v.pose, c), trouve = systeme.secretTrouve(jeu.compte, v.pose.def.id);
      if (trouve || !v.image) continue;
      if (loin <= PRES && (v.lueur -= s) <= 0) { v.lueur = 5; this.briller(v); }
      const suite = systeme.attendreSecret(jeu.compte, jeu.artisan, v.pose.def, v.essai, s, bouge || loin > 2);
      if (suite) this.suivre(v, suite, moi);
    }
  }
  /** Trois petits éclats, l'un après l'autre : on les voit même si un arbre passe devant. */
  private briller(v: SecretVu): void {
    const eclat = image('fx-impact'), { vue } = this;
    if (!eclat || !vue || !v.image) return;
    const b = v.image.getBounds();
    for (let k = 0; k < 3; k++) {
      const taille = (40 - 9 * k) / eclat.w, o = vue.scene.add.image(b.centerX + (Math.random() - 0.5) * b.width * 0.6, b.y + b.height * (0.2 + 0.45 * Math.random()), eclat.cle, eclat.nom)
        .setDepth(PLAN.dessus).setAlpha(0).setScale(taille * 0.3).setAngle(45 * Math.random());
      vue.scene.tweens.add({ targets: o, alpha: { from: 0, to: 1 }, scale: taille, angle: o.angle + 50, duration: 340, hold: 130, delay: k * 230, yoyo: true, ease: 'Sine.out', onComplete: () => o.destroy() });
    }
  }

  /** On touche le signe : une question, une chose à donner, ou juste un coup de doigt. */
  async percer(v: SecretVu, moi: Pion): Promise<void> {
    const { compte, artisan } = jeu, { def } = v.pose;
    moi.regarderVers(v.pose.case);
    let suite = systeme.toucherSecret(compte, artisan, def, v.essai);
    if (suite.quoi !== 'indice' && suite.quoi !== 'question') { son.jouer('choc'); if (v.image) tremble(v.image, 2.5); await moi.animer('attaque', { duree: 380, vers: v.pose.case }); }
    while (suite.quoi === 'question' || suite.quoi === 'donner') {
      if (suite.quoi === 'question') {
        const r = await ui.choisir(suite.texte, suite.reponses.map(id => ({ id, texte: id })), { annuler: 'Laisser tomber' });
        if (r === null) return;
        suite = systeme.repondreAuSecret(compte, artisan, def, v.essai, r);
      } else {
        const { n, texte } = suite, ref = await ui.choisir('Que veux-tu donner ?', suite.objets.map(o => ({ id: o.ref, texte: n > 1 ? `${n} × ${o.nom}` : o.nom, detail: `Tu en as ${o.n}.` })), { texte, annuler: 'Rien du tout' });
        if (ref === null) return;
        suite = systeme.donnerAuSecret(compte, artisan, def, ref);
      }
    }
    await this.suivre(v, suite, moi);
  }

  async suivre(v: SecretVu, suite: SuiteSecret, moi: Pion): Promise<void> {
    const { vue } = this, { def } = v.pose;
    // L'indice se lit à son rythme ; ce qui avance passe en haut de l'écran
    if (suite.quoi === 'indice') { son.jouer('page'); await ui.lire('Tiens, tiens…', suite.texte); return; }
    if (suite.quoi === 'avance') { if (v.image) tremble(v.image, 3); if (suite.texte === def.indice) await ui.lire('Tiens, tiens…', suite.texte); else if (suite.texte) ui.message(suite.texte, 'info'); return; }
    if (suite.quoi !== 'trouve') return;
    // Le succès qui va avec attend que le coffre soit ouvert et la page lue
    retenirAnnonces('secret', true, true);
    try { await this.ouvrir(v, suite, moi); } finally { retenirAnnonces('secret', false); }
  }
  private async ouvrir(v: SecretVu, suite: SuiteSecret & { quoi: 'trouve' }, moi: Pion): Promise<void> {
    const { vue } = this, { def } = v.pose;
    if (vue) {
      // Le coffre sort de terre à côté du signe, puis s'ouvre
      const ou = v.pose.acces.find(c => c[0] !== moi.case[0] || c[1] !== moi.case[1]) ?? v.pose.case, im = image('coffre'), p = vue.point(ou);
      this.effets ??= new Effets(vue);
      this.effets.apparition(p);
      if (im) {
        const o = vue.poser(im, ou, { hauteur: 44, k: 0.5 }), taille = o.image.scale;
        o.image.setScale(taille * 0.2);
        vue.scene.tweens.add({ targets: o.image, scale: taille, duration: 420, ease: 'Back.out' });
      }
      await new Promise(f => setTimeout(f, 620));
    }
    son.jouer('coffre');
    await ui.secret(def, suite.gains);
  }
  /** Un secret trouvé en arrivant sur la carte (« revenir »). */
  async arriver(def: SecretDef, suite: SuiteSecret, moi: Pion): Promise<void> { const v = this.vus.find(x => x.pose.def.id === def.id); if (v) await this.suivre(v, suite, moi); else retenirAnnonces('secret', false); }
}
