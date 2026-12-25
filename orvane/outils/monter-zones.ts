// npm run monter : monte les zones à partir du casting (docs/casting/), des fiches d'auteur (donnees/fiches/), de boss (docs/boss/) et de métier (docs/classes/).
//
//   npm run monter                         toutes les fiches écrites
//   npm run monter -- sables-d-olonne      une ou plusieurs zones
//   npm run monter -- --verifier           n'écrit rien : dit si donnees/zones/ est à jour (code 1 sinon)
//   npm run monter -- <zone> --lire        affiche la zone montée, à relire (--lire=dialogues,quetes : ces rubriques-là)
//
// N'écrit un fichier que si son contenu change. Une fiche fautive n'est pas montée : l'ancienne version reste en place.
// Une faute de docs/boss/ n'arrête pas l'auteur d'une zone (elle a un boss provisoire), une faute de docs/classes/ non plus (Grand-Étal se monte sans ce
// métier) ; elles comptent quand on monte tout, ou avec --verifier.
import { existsSync, readdirSync, readFileSync, rmSync } from 'node:fs';
import { basename, join } from 'node:path';
import { mecaniquesConnues } from '../src/combat/boss/index';
import type { MonstreDef, ObjetDef, RessourceRecolteDef } from '../src/types/contenu';
import { lireFichesBoss } from './montage/boss-seul';
import { lireFichesClasses } from './montage/classes';
import { dire } from './montage/carnet';
import { lireZone, RUBRIQUES, type Rubrique } from './montage/lecture';
import { monter, type Montage } from './montage/monter';
import type { Communs, ZoneOrdre } from './montage/atelier';
import { lireCastings, lireDossier, lireFiches } from './lib/fichiers';
import { DONNEES, ecrireJson, joliJson, lanceDirectement, lireJson } from './lib/json';
import { suggestion } from './validation/rapport';

/** Ce que toutes les zones partagent, lu sur le disque. */
export function lireCommuns(): Communs {
  const fiches = Object.values(lireFiches()) as { pnj?: Record<string, { nom?: string }>; secondaires?: { titre?: string }[] }[];
  const gens = new Map(fiches.flatMap(f => Object.entries(f.pnj ?? {})).flatMap(([id, p]): [string, string][] => (p?.nom ? [[id, p.nom]] : []))), titres = fiches.flatMap(f => (f.secondaires ?? []).flatMap(q => q.titre ?? []));
  const fichesClasses = lireFichesClasses(), grimoires = Object.fromEntries(Object.entries(lireDossier(join(DONNEES, 'sorts'))).map(([nom, v]) => [basename(nom, '.json'), v])) as NonNullable<Communs['grimoires']>;
  for (const f of Object.values(fichesClasses) as { quetes?: { titre?: string }[] }[]) if (Array.isArray(f.quetes)) titres.push(...f.quetes.flatMap(q => q?.titre ?? []));
  const commun = <T>(nom: string): T => lireJson<T>(join(DONNEES, 'communs', `${nom}.json`));
  // Une quête peut donner une Tresse d'or ; ce qu'elles paient ne se trouve que chez Ella Trouvé (docs/chasse.json)
  const tresses = existsSync(join(DONNEES, 'communs', 'chasse', 'objets.json')) ? commun<ObjetDef[]>('chasse/objets').filter(o => o.type === 'divers') : [];
  return {
    objets: [...commun<ObjetDef[]>('objets'), ...tresses], recoltes: commun<RessourceRecolteDef[]>('recoltes'), sbires: commun<MonstreDef[]>('sbires'), ordre: commun<ZoneOrdre[]>('zones-ordre'), mecaniques: mecaniquesConnues(), castings: lireCastings().fiches,
    fichesBoss: lireFichesBoss(), fichesClasses, classes: commun<NonNullable<Communs['classes']>>('classes'), grimoires, gens, titres
  };
}

/** Compare le montage avec le disque ; écrit ce qui a changé et retire ce qui ne sert plus, sauf en simple vérification. */
export function deposer(m: Montage, ecrire = true): string[] {
  const dossier = join(DONNEES, 'zones', m.zone), change: string[] = [];
  for (const [nom, valeur] of m.fichiers) {
    const chemin = join(dossier, nom);
    if (existsSync(chemin) && readFileSync(chemin, 'utf8') === joliJson(valeur)) continue;
    change.push(nom);
    if (ecrire) ecrireJson(chemin, valeur);
  }
  if (existsSync(dossier)) for (const nom of readdirSync(dossier)) if (nom.endsWith('.json') && !m.fichiers.has(nom)) { change.push(`${nom} (retiré)`); if (ecrire) rmSync(join(dossier, nom)); }
  return change;
}

if (lanceDirectement(import.meta)) {
  const args = process.argv.slice(2), verifier = args.includes('--verifier'), lecture = args.find(a => /^--lire(=|$)/.test(a)), inconnu = args.find(a => a.startsWith('-') && a !== '--verifier' && a !== lecture);
  if (inconnu) { console.error(`Option inconnue : ${inconnu}. Il y a --verifier et --lire.`); process.exit(2); }
  const rubriques = (lecture?.split('=')[1] ?? RUBRIQUES.join(',')).split(',') as Rubrique[], perdue = rubriques.find(r => !RUBRIQUES.includes(r));
  if (perdue) { console.error(`Rubrique inconnue : ${perdue}. Il y a : ${RUBRIQUES.join(', ')}.`); process.exit(2); }
  const fiches = new Map(Object.entries(lireFiches()).map(([nom, v]) => [basename(nom, '.json'), v])), voulues = args.filter(a => !a.startsWith('-')), communs = lireCommuns();
  for (const z of voulues) if (!fiches.has(z)) {
    const prevue = communs.castings.some(k => k.zone === z);
    console.error(prevue ? `La fiche donnees/fiches/${z}.json n'existe pas encore. Modèle : donnees/fiches/sables-d-olonne.json ; guide : docs/CONTENU.md.` : `Aucune zone « ${z} ».${suggestion(z, communs.castings.map(k => k.zone))}`);
    process.exit(2);
  }
  let fautes = 0, vieilles = 0;
  for (const [zone, brut] of [...fiches].filter(([z]) => !voulues.length || voulues.includes(z)).sort(([a], [b]) => a.localeCompare(b))) {
    const fichier = `donnees/fiches/${zone}.json`, k = communs.castings.find(c => c.zone === zone);
    if (brut instanceof Error || !k) {
      fautes++;
      console.log(`\n${zone} : ${brut instanceof Error ? `${fichier} est illisible : ${brut.message}` : `aucune fiche de casting docs/casting/${zone}.json`}`);
      continue;
    }
    const m = monter(k, brut, communs, fichier), n = m.carnet.fautes.length;
    if (n) {
      fautes += n;
      console.log(`\n${zone} : ${n} faute${n > 1 ? 's' : ''}, zone non montée`);
      for (const r of m.carnet.remarques) console.log(dire(r));
      continue;
    }
    const change = deposer(m, !verifier);
    vieilles += change.length;
    console.log(`\n${zone} : ${!change.length ? 'à jour' : verifier ? `pas à jour (${change.join(', ')}). Lance « npm run monter ${zone} ».` : `écrit ${change.join(', ')}`}`);
    for (const r of m.carnet.conseils) console.log(dire(r));
    if (m.fautesBoss.length) {
      if (!voulues.length || verifier) fautes += m.fautesBoss.length;
      console.log('  Dans la fiche du boss (docs/boss/), qui n\'est pas à toi :');
      for (const r of m.fautesBoss) console.log(dire(r));
    }
    if (m.fautesClasses.length) {
      if (!voulues.length || verifier) fautes += m.fautesClasses.length;
      console.log('  Dans des fiches de métier (docs/classes/), montées plus tard :');
      for (const r of m.fautesClasses) console.log(dire(r));
    }
    if (lecture) console.log(lireZone(m.fichiers, rubriques));
  }
  if (!fiches.size) console.log('Aucune fiche dans donnees/fiches/. Guide : docs/CONTENU.md.');
  else console.log(`\n${fautes ? `${fautes} faute${fautes > 1 ? 's' : ''}.` : verifier ? 'Vérification finie.' : 'Montage fini. Contrôle : « npm run valider ».'}`);
  process.exit(fautes || (verifier && vieilles) ? 1 : 0);
}
