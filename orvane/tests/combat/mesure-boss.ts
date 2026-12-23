// Mesure un boss : npx tsx tests/combat/mesure-boss.ts <id du boss> [combats=20] [soir=0 à 3] [v=…] [d=…]
// 1 à 4 artisans de son niveau, tous joués par l'ordinateur. `v` et `d` remplacent les multiplicateurs de sa fiche (Victuailles, dégâts)
// pour chercher le bon réglage. Contenu : donnees/, complété par les fiches d'essai.
import { serviceDuSoir } from '../../src/combat';
import { contenuCourant } from '../../src/donnees';
import { chargerDisque } from '../../outils/charge-disque';
import { mesurer } from './brigade';
import * as essai from './fiches-boss';

const [id = 'vivaloup', ...reste] = process.argv.slice(2), lu = Object.fromEntries(reste.map(a => a.split('='))) as Record<string, string>;
const nombre = (cle: string, sinon: number) => { const x = Number(lu[cle]); return Number.isFinite(x) ? x : sinon; };
const combats = nombre('combats', 20), difficulte = nombre('soir', 0);
chargerDisque();
const c = contenuCourant();
for (const f of Object.values(essai)) { if (f.role === 'boss') { if (!c.boss.has(f.id)) c.boss.set(f.id, f as never); } else if (!c.monstres.has(f.id)) c.monstres.set(f.id, f); }
const fiche = c.boss.get(id);
if (!fiche) { console.error('Boss inconnu : ' + id + '. Connus : ' + [...c.boss.keys()].join(', ')); process.exit(1); }
const m = fiche.multiplicateurs, boss = { ...fiche, multiplicateurs: { victuailles: nombre('v', m.victuailles), degats: nombre('d', m.degats) } };
c.boss.set(id, boss);
console.log(boss.nom + ', niveau ' + boss.niveaux[1] + ', Victuailles ×' + boss.multiplicateurs.victuailles + ', dégâts ×' + boss.multiplicateurs.degats + ', ' + combats
  + ' combats par brigade' + (difficulte ? ', Service du soir ' + difficulte : ''));
for (let n = 1; n <= 4; n++) {
  const debut = performance.now(), r = mesurer(boss, n, combats, { difficulte, options: serviceDuSoir(difficulte) });
  console.log('  ' + n + (n > 1 ? ' artisans' : ' artisan ') + ' : ' + Math.round(r.victoires * 100) + ' % de victoires, ' + r.manches.toFixed(1) + ' manches, '
    + Math.round(r.reste * 100) + ' % de Victuailles restantes, ' + Math.round((performance.now() - debut) / combats) + ' ms par combat'
    + (r.avertissements.length ? '\n    ' + r.avertissements.join('\n    ') : ''));
}
