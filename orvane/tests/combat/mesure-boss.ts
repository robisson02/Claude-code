// Mesure un boss : npx tsx tests/combat/mesure-boss.ts <id du boss> [combats=20] [soir=0 à 3] [niveau=…] [v=…] [d=…]
// 1 à 4 artisans de son niveau, tous joués par l'ordinateur : toujours la même équipe, équipée selon les courbes. C'est un premier regard ; pour juger un
// boss, préfère de vraies équipes : npm run simuler -- --zone <zone> --boss --brigade 2 --equipement vrai. `v` et `d` remplacent les multiplicateurs de sa fiche (Victuailles, dégâts)
// pour chercher le bon réglage ; `niveau`, pour un boss qui se bat au niveau de l'artisan. Contenu : donnees/, complété par les fiches d'essai.
import { serviceDuSoir } from '../../src/combat';
import { mesurer, toutInstaller } from './brigade';

const [id = 'vivaloup', ...reste] = process.argv.slice(2), lu = Object.fromEntries(reste.map(a => a.split('='))) as Record<string, string>;
const nombre = (cle: string, sinon: number) => { const x = Number(lu[cle]); return Number.isFinite(x) ? x : sinon; };
const combats = nombre('combats', 20), difficulte = nombre('soir', 0);
const c = toutInstaller();
const fiche = c.boss.get(id);
if (!fiche) { console.error('Boss inconnu : ' + id + '. Connus : ' + [...c.boss.keys()].join(', ')); process.exit(1); }
const m = fiche.multiplicateurs, niveau = nombre('niveau', fiche.niveaux[1]), boss = { ...fiche, niveaux: [niveau, niveau] as [number, number], multiplicateurs: { victuailles: nombre('v', m.victuailles), degats: nombre('d', m.degats) } };
c.boss.set(id, boss);
console.log(boss.nom + ', niveau ' + boss.niveaux[1] + ', Victuailles ×' + boss.multiplicateurs.victuailles + ', dégâts ×' + boss.multiplicateurs.degats + ', ' + combats
  + ' combats par brigade' + (difficulte ? ', Service du soir ' + difficulte : ''));
for (let n = 1; n <= 4; n++) {
  const debut = performance.now(), r = mesurer(boss, n, combats, { difficulte, options: serviceDuSoir(difficulte) });
  console.log('  ' + n + (n > 1 ? ' artisans' : ' artisan ') + ' : ' + Math.round(r.victoires * 100) + ' % de victoires, ' + r.manches.toFixed(1) + ' manches, '
    + Math.round(r.reste * 100) + ' % de Victuailles restantes, ' + Math.round((performance.now() - debut) / combats) + ' ms par combat'
    + (r.avertissements.length ? '\n    ' + r.avertissements.join('\n    ') : ''));
}
