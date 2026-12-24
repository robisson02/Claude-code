// npm run valider : relit tout le contenu du jeu et dit, zone par zone, ce qui ne va pas et comment le corriger.
//
//   npm run valider                       tout
//   npm run valider -- --zone <id>        une seule zone (ou « communs », « sorts »)
//   npm run valider -- --strict           pour la fabrication finale : les avertissements comptent comme des fautes, les zones manquantes aussi
//   npm run valider -- --json             la liste des problèmes en JSON
//
// Sort en erreur (code 1) s'il reste une faute : le jeu casserait ou tromperait le joueur.
import { mecaniquesConnues } from '../src/combat/boss/index';
import { dessinsCommuns, imagesPeintes, lireCastings, lireDonnees } from './lib/fichiers';
import { lanceDirectement } from './lib/json';
import { suggestion, type Probleme } from './validation/rapport';
import { valider } from './validation/valider';

const pluriel = (n: number, mot: string): string => `${n} ${mot}${n > 1 ? 's' : ''}`;

/** Le compte rendu lisible : une zone, un fichier, puis chaque problème et sa correction. */
export function rediger(problemes: readonly Probleme[], couleurs = false): string {
  const teinte = (code: string, t: string) => (couleurs ? `\u001B[${code}m${t}\u001B[0m` : t);
  const lignes: string[] = [], zones = new Map<string, Probleme[]>();
  for (const p of problemes) { const l = zones.get(p.zone); if (l) l.push(p); else zones.set(p.zone, [p]); }
  for (const [zone, l] of [...zones].sort(([a], [b]) => a.localeCompare(b))) {
    const fautes = l.filter(p => p.gravite === 'faute').length;
    lignes.push('', teinte('1', `== ${zone} : ${pluriel(fautes, 'faute')}, ${pluriel(l.length - fautes, 'avertissement')} ==`));
    const fichiers = new Map<string, Probleme[]>();
    for (const p of l) { const f = fichiers.get(p.fichier); if (f) f.push(p); else fichiers.set(p.fichier, [p]); }
    for (const [fichier, ps] of [...fichiers].sort(([a], [b]) => a.localeCompare(b))) {
      lignes.push(teinte('36', `  donnees/${fichier}`));
      for (const p of [...ps].sort((a, b) => (a.gravite === b.gravite ? 0 : a.gravite === 'faute' ? -1 : 1))) {
        lignes.push(`    ${p.gravite === 'faute' ? teinte('31', 'FAUTE') : teinte('33', 'à voir')}  ${p.ou ? `${p.ou} : ` : ''}${p.message}`, `           → ${p.correction}`);
      }
    }
  }
  return lignes.join('\n');
}

if (lanceDirectement(import.meta)) {
  const args = process.argv.slice(2), connus = ['--zone', '--json', '--strict'];
  const option = (nom: string): boolean => args.includes(nom);
  const i = args.indexOf('--zone'), zone = i >= 0 ? args[i + 1] : undefined;
  const inconnu = args.find((a, k) => a.startsWith('-') ? !connus.includes(a) : args[k - 1] !== '--zone');
  if (inconnu || (i >= 0 && (!zone || zone.startsWith('-')))) {
    console.error(inconnu ? `Option inconnue : ${inconnu}.${suggestion(inconnu, connus)}` : 'Il manque le nom de la zone après --zone.');
    console.error('Options : --zone <id>, --json, --strict.');
    process.exit(2);
  }
  const strict = option('--strict'), casting = lireCastings();
  const { rapport, contexte } = valider(lireDonnees(), { casting: casting.fiches, strict, mecaniques: mecaniquesConnues(), dessinsCommuns: dessinsCommuns(), dessins: imagesPeintes() });
  for (const k of casting.illisibles) rapport.avertir('chargement', { zone: 'casting', fichier: `../${k.fichier}`, ou: '' }, `fiche illisible : ${k.erreur}`, 'Corrige-la (docs/CASTING.md) : sans elle, on ne peut pas comparer les noms.');
  const problemes = rapport.problemes.filter(p => !zone || p.zone === zone);
  const fautes = problemes.filter(p => p.gravite === 'faute').length, avis = problemes.length - fautes, { c } = contexte;
  if (zone && !c.zones.has(zone) && !['communs', 'sorts', 'casting'].includes(zone)) {
    console.error(`La zone « ${zone} » n'est pas dans donnees/zones/.${suggestion(zone, [...c.zones.keys(), ...c.ordre.map(o => o.id)])}`);
    process.exit(2);
  }
  if (option('--json')) console.log(JSON.stringify({ fautes, avertissements: avis, problemes }, null, 1));
  else {
    if (problemes.length) console.log(rediger(problemes, !!process.stdout.isTTY));
    console.log(`\n${pluriel(c.fichiers, 'fichier')} : ${c.zones.size} zone(s) sur ${c.ordre.length || '?'}, ${c.cartes.size} cartes, ${c.monstres.size} monstres, ${c.boss.size} boss, ${c.objets.size} objets, `
      + `${c.recettes.size} recettes, ${c.quetes.size} quêtes, ${c.pnj.size} PNJ, ${[...c.grimoire.values()].reduce((s, g) => s + g.paires.length * 2, 0)} sorts de classe.`);
    console.log(`${zone ? `Zone « ${zone} » : ` : ''}${pluriel(fautes, 'faute')}, ${pluriel(avis, 'avertissement')}${strict ? ' (contrôle strict : tout compte)' : ''}.`);
  }
  process.exit(fautes || (strict && avis) ? 1 : 0);
}
