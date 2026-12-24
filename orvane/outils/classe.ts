// npm run classe : relit la fiche d'un métier (docs/classes/<classe>.json) sans rien écrire dans donnees/.
//
//   npm run classe -- levainqueur            monte la fiche en mémoire chez son maître, contrôle le tout, puis joue ses cinq quêtes du niveau 12 au 200
//   npm run classe -- levainqueur --lire     affiche en plus ses pièces, ses quêtes et ses dialogues, à relire à voix haute
//   npm run classe -- levainqueur --detail   raconte ce que fait le joueur virtuel
//
// Sort en erreur (code 1) s'il reste une faute ou si une quête ne se finit pas. Quand tout va bien : « npm run monter -- grand-etal » écrit le résultat.
import { join } from 'node:path';
import { mecaniquesConnues } from '../src/combat/boss/index';
import { construire } from '../src/donnees/charge';
import { installer } from '../src/donnees/index';
import { CLASSES, type ClasseId } from '../src/types/commun';
import type { DialogueDef, ObjetDef, PanoplieDef, PnjDef, QueteDef } from '../src/types/contenu';
import { dessinsCommuns, imagesPeintes, lireDonnees } from './lib/fichiers';
import { DONNEES, lanceDirectement, lireJson } from './lib/json';
import { dire } from './montage/carnet';
import { PAYS_DES_MAITRES } from './montage/classes';
import { lireZone } from './montage/lecture';
import { monter, type Montage } from './montage/monter';
import type { Communs } from './montage/atelier';
import { lireCommuns } from './monter-zones';
import { Joueur } from './parcours';
import { rediger } from './valider-contenu';
import { suggestion, type Probleme } from './validation/rapport';
import { valider } from './validation/valider';

/** Tout le contenu du jeu, avec Grand-Étal tel que ce montage le donne. */
export function avecLePays(m: Montage): Record<string, unknown> {
  const dossier = `zones/${m.zone}/`, l = Object.fromEntries(Object.entries(lireDonnees()).filter(([f]) => !f.startsWith(dossier)));
  for (const [nom, v] of m.fichiers) l[dossier + nom] = v;
  return l;
}
/** Grand-Étal monté avec ces fiches de métier-là. */
export function monterMaitres(communs: Communs, fichesClasses: Record<string, unknown>): Montage {
  return monter(communs.castings.find(k => k.zone === PAYS_DES_MAITRES)!, lireJson(join(DONNEES, 'fiches', `${PAYS_DES_MAITRES}.json`)), { ...communs, fichesClasses });
}
const controler = (fichiers: Record<string, unknown>, communs: Communs): Probleme[] => valider(fichiers, { casting: communs.castings, strict: false, mecaniques: mecaniquesConnues(), dessinsCommuns: dessinsCommuns(), dessins: imagesPeintes() }).rapport.problemes;

/** Ce que la fiche ajoute au pays : ses pièces, ses quêtes, leurs dialogues et celui du maître. */
function apport(avec: Montage, sans: Montage, maitre: string): Map<string, unknown> {
  const liste = <T>(m: Montage, n: string): T[] => (m.fichiers.get(`${n}.json`) as T[] | undefined) ?? [];
  const neufs = <T extends { id: string }>(n: string): T[] => { const deja = new Set(liste<T>(sans, n).map(x => x.id)); return liste<T>(avec, n).filter(x => !deja.has(x.id)); };
  const quetes = neufs<QueteDef>('quetes'), dialogues = neufs<DialogueDef>('dialogues'), pnj = liste<PnjDef>(avec, 'pnj').filter(p => p.id === maitre), sien = liste<DialogueDef>(avec, 'dialogues').filter(d => pnj.some(p => p.dialogue === d.id));
  return new Map<string, unknown>([['zone.json', avec.fichiers.get('zone.json')], ['objets.json', neufs<ObjetDef>('objets')], ['panoplies.json', neufs<PanoplieDef>('panoplies')], ['quetes.json', quetes], ['pnj.json', pnj], ['dialogues.json', [...sien, ...dialogues]]]);
}

if (lanceDirectement(import.meta)) {
  const args = process.argv.slice(2), classe = args.find(a => !a.startsWith('-')) as ClasseId | undefined, options = ['--lire', '--detail'], inconnu = args.find(a => a.startsWith('-') && !options.includes(a));
  if (inconnu || !classe || !CLASSES.includes(classe)) {
    console.error(inconnu ? `Option inconnue : ${inconnu}. Il y a ${options.join(' et ')}.` : `Quelle classe ?${classe ? suggestion(classe, CLASSES) : ''} Il y a : ${CLASSES.join(', ')}.`);
    process.exit(2);
  }
  const communs = lireCommuns(), fiches = communs.fichesClasses ?? {}, fichier = `docs/classes/${classe}.json`;
  if (fiches[classe] === undefined) { console.error(`${fichier} n'existe pas encore. Modèle : docs/classes/levainqueur.json ; guide : docs/CONTENU.md, « Les métiers ».`); process.exit(2); }
  // D'abord avec les autres métiers, pour voir les noms pris deux fois ; puis seule, pour ne montrer que ses problèmes à elle.
  const ensemble = monterMaitres(communs, fiches), siennes = [...ensemble.fautesClasses, ...ensemble.carnet.fautes].filter(r => r.fichier === fichier || r.fichier === ensemble.carnet.fichier);
  const seul = monterMaitres(communs, { [classe]: fiches[classe] }), sans = monterMaitres(communs, {});
  if (siennes.length || !seul.fichiers.size) {
    console.log(`\n${fichier} : ${siennes.length} faute${siennes.length > 1 ? 's' : ''}`);
    for (const r of siennes) console.log(dire(r));
    process.exit(1);
  }
  for (const r of seul.carnet.conseils.filter(x => x.fichier === fichier)) console.log(dire(r));
  const fichiers = avecLePays(seul), cle = (p: Probleme): string => [p.fichier, p.ou.replace(/\[\d+\]/g, '[]'), p.message].join('|'), connus = new Set(controler(avecLePays(sans), communs).map(cle)), neufs = controler(fichiers, communs).filter(p => !connus.has(cle(p)));
  if (neufs.length) console.log(rediger(neufs));
  if (args.includes('--lire')) console.log(lireZone(apport(seul, sans, (fiches[classe] as { maitre: string }).maitre), ['objets', 'quetes', 'dialogues']));
  installer(construire(fichiers));
  const b = new Joueur(args.includes('--detail') ? t => console.log(t) : undefined, classe, ['classe']).jouer();
  const pb = [...b.blocages.map(x => `bloquée : ${x.quete} [${x.etape}] ${x.quoi}`), ...b.corvees.map(x => `corvée : ${x.quete} [${x.etape}] ${x.quoi}`), ...b.jamais.map(x => `jamais proposée : ${x.quete} (${x.raison})`)], fautes = neufs.filter(p => p.gravite === 'faute').length;
  console.log(`\n${b.finies.length} quêtes jouées jusqu'au bout, ${b.combats} combats.${pb.map(x => `\n  ${x}`).join('')}`);
  console.log(`${fichier} : ${fautes} faute${fautes > 1 ? 's' : ''}, ${neufs.length - fautes} avertissement${neufs.length - fautes > 1 ? 's' : ''}.`);
  process.exit(fautes || pb.length ? 1 : 0);
}
