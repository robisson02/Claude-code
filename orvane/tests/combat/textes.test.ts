// Tout ce que le moteur et les modules de boss écrivent à l'écran : bon français, typographie, ni mot d'un autre jeu ni vraie marque.
// Un nouveau module de boss est contrôlé tout seul, dès que sa fiche existe (fiches-boss.ts ou donnees/).
import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';
import { beforeAll, describe, test } from 'vitest';
import { verifierAccents, verifierMots, verifierTexte } from '../../outils/lib/textes';
import { combat, combatPlus, COMMANDES, MODIFICATEURS, nomEtat } from '../../src/combat';
import { contenuCourant } from '../../src/donnees';
import { combatDeBoss, toutInstaller } from './brigade';
import { actif, chemin, jouer } from './fiches';

beforeAll(() => { toutInstaller(); });

const affiche = (t: string) => t.replace(/\u202F/g, '\u00A0');
const fautes = (ou: string, t: string | undefined | null, nom = false): string[] => (t ? verifierTexte(affiche(t), { nom }).map(d => ou + ' : ' + d.message) : []);

/** Les phrases écrites dans le code : une chaîne avec une espace, ou un mot à majuscule. */
function phrases(fichier: string): string[] {
  const code = readFileSync(fichier, 'utf8').replace(/\/\*[\s\S]*?\*\//g, '').replace(/(^|\s)\/\/.*$/gm, '$1');
  return [...code.matchAll(/'((?:[^'\\\n]|\\.)*)'/g)].map(m => m[1]!.replace(/\\'/g, '\'')).filter(t => / /.test(t.trim()) || /^[A-ZÀÉÊ][a-zà-ÿ]/.test(t));
}

describe('les textes du moteur', () => {
  test('ni mot d\'un autre jeu, ni marque, ni accent oublié dans le code', () => {
    // Le vérificateur ne parle qu'aux auteurs du contenu.
    const dossier = chemin('src/combat'), l: string[] = [];
    let n = 0;
    for (const f of readdirSync(dossier, { recursive: true }) as string[]) if (f.endsWith('.ts') && f !== 'verifier.ts') for (const t of phrases(dossier + '/' + f)) {
      n++;
      for (const d of [...verifierMots(t), ...verifierAccents(t)]) l.push(f + ' : ' + d.message);
    }
    assert.ok(n > 150, n + ' phrases lues');
    assert.deepEqual(l, []);
  });
  test('Commandes, règles spéciales et états ont un nom et une phrase bien écrits', () => {
    const l: string[] = [];
    for (const c of Object.values(COMMANDES)) l.push(...fautes(c.nom, c.nom, true), ...fautes(c.nom, c.regle));
    for (const m of Object.values(MODIFICATEURS)) l.push(...fautes(m.nom, m.nom, true), ...fautes(m.nom, m.texte));
    for (const n of Object.values(nomEtat)) l.push(...fautes(n, n));
    assert.deepEqual(l, []);
  });
  test('pendant un combat de boss : consignes, jauges, annonces, effets, boutons, raisons', () => {
    const l = new Set<string>();
    for (const boss of contenuCourant().boss.values()) for (const n of [1, 3]) {
      const e = combatDeBoss(boss, n, { graine: 11 }), dire = (ou: string, t?: string | null) => fautes(boss.id + ', ' + ou, t).forEach(x => l.add(x));
      jouer(e, {
        surveiller: (x, evs) => {
          const b = x.boss, a = actif(x);
          dire('consigne', b?.consigne);
          for (const j of b?.jauges ?? []) { dire('jauge', j.nom); dire('jauge', j.texte); }
          for (const k of b?.annonces ?? []) dire('annonce', k.texte);
          for (const o of x.sol) if (o.quoi === 'case-speciale') { dire('case', o.nom); dire('case', o.texte); }
          for (const v of evs) {
            if (v.type === 'boss-effet') dire('effet', v.texte);
            if (v.type === 'boss-phase') { dire('phase', v.nom); dire('phase', v.annonce); }
            if (v.type === 'degats') dire('raison', v.raison);
            if (v.type === 'commande') dire('Commande', v.raison);
          }
          if (a?.genre !== 'artisan') return;
          for (const q of combatPlus.actionsDuBoss(x as never, a.id)) { dire('bouton', q.nom); dire('bouton', q.texte); dire('bouton', q.raison); }
          for (const q of combat.barre(x as never, a.id)) dire('barre', q.raison);
        }
      });
    }
    assert.deepEqual([...l], []);
  });
});
