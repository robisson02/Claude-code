// docs/classes/<classe>.json : un métier par fiche. Son maître, cinq quêtes, deux panoplies, un outil. Tout se monte à Grand-Étal, où vivent les huit maîtres.
import { join } from 'node:path';
import { CLASSES, type ClasseId } from '../../src/types/commun';
import type { EmplacementObjet } from '../../src/types/contenu';
import { lireDossier } from '../lib/fichiers';
import { RACINE } from '../lib/json';
import { slug } from '../validation/forme';
import type { Atelier, Communs } from './atelier';
import { parmi } from './carnet';
import { CLASSE, deplierClasse, type FicheClasse, type FichePiece } from './fiche';
import { familleOutil, monterNouveau, monterPanoplie, monterPiece } from './objets';

/** Le pays des maîtres : leurs quêtes, leurs pièces et leurs dialogues sont rangés avec les siens. */
export const PAYS_DES_MAITRES = 'grand-etal';
/** Les cinq rendez-vous d'un métier (BIBLE §8) : la leçon, la panoplie, l'outil et son duel, la grande panoplie, le chef-d'œuvre. */
export const NIVEAUX_METIER = [12, 50, 100, 150, 200] as const;

export const lireFichesClasses = (): Record<string, unknown> => Object.fromEntries(Object.entries(lireDossier(join(RACINE, 'docs', 'classes'))).map(([nom, v]) => [nom.replace(/\.json$/, ''), v]));

/** Où l'auteur retrouve un champ : « classes.levainqueur.quetes[1].titre » est dans docs/classes/levainqueur.json, sous « quetes[1].titre ». */
export function situer(fichier: string): (champ: string) => { fichier: string; champ: string } {
  return champ => { const m = /^classes\.([^.[]+)\.?(.*)$/.exec(champ); return m ? { fichier: `docs/classes/${m[1]}.json`, champ: m[2]! } : { fichier, champ }; };
}
export const champDe = (classe: string, reste = ''): string => `classes.${classe}${reste && `.${reste}`}`;

/** Les fiches bien formées, dans l'ordre des classes. Une fiche fautive est dite dans le carnet, et laissée de côté. */
export function lireMetiers(a: Atelier, communs: Communs): FicheClasse[] {
  const l: FicheClasse[] = [], fiches = communs.fichesClasses ?? {};
  for (const nom of Object.keys(fiches)) if (!CLASSES.includes(nom as ClasseId)) a.carnet.faute(champDe(nom), `aucune classe « ${nom} »`, parmi(nom, CLASSES, 'Les classes'));
  for (const classe of CLASSES) {
    const brut = fiches[classe], racine = champDe(classe), avant = a.carnet.fautes.length;
    if (brut === undefined) continue;
    if (brut instanceof Error) { a.carnet.faute(racine, `fichier illisible : ${brut.message}`, 'Vérifie les virgules, les guillemets et les accolades.'); continue; }
    CLASSE(brut, racine, (_, c, m, x) => a.carnet.faute(c || racine, m, x.replace('src/types/contenu.ts', 'docs/CONTENU.md')));
    if (a.carnet.fautes.length > avant) continue;
    const f = deplierClasse(brut as FicheClasse, racine, a.carnet), maitres = (a.k.pnj ?? []).filter(p => p.classe);
    if (f.classe !== classe) a.carnet.faute(champDe(classe, 'classe'), `la fiche dit « ${f.classe} », son fichier « ${classe} »`, `Écris "classe": "${classe}".`);
    if (maitres.find(p => p.id === f.maitre)?.classe !== classe) a.carnet.faute(champDe(classe, 'maitre'), `« ${f.maitre} » n'est pas le maître de cette classe`, `Mets « ${maitres.find(p => p.classe === classe)?.id ?? '?'} ».`);
    if (a.carnet.fautes.length === avant) l.push(f);
  }
  return l;
}

/** « Bonnet de nuit blanche | bonnet pois, change fournee rayon+1 | Une phrase. » : le nom, l'allure et ce que la pièce change, puis le texte. */
export function lirePieceMetier(a: Atelier, brut: string | FichePiece, champ: string): FichePiece {
  if (typeof brut !== 'string') { if (!brut.nom) a.carnet.faute(`${champ}.nom`, 'cette pièce n\'a pas de nom', 'Le casting ne connaît pas les pièces de métier : écris « nom ».'); return brut; }
  const l = brut.split('|').map(t => t.trim()), [nom = '', reglages = '', texte = ''] = l, change: string[] = [], allure: string[] = [];
  if (l.length !== 3 || !nom || !texte) { a.carnet.faute(champ, `pièce illisible : « ${brut} »`, 'Écris « Nom | allure | Une phrase. », avec si besoin « , change <sort> rayon+1 » après l\'allure.'); return { nom: nom || '?', texte: '?' }; }
  for (const t of reglages.split(',').map(x => x.trim()).filter(Boolean)) if (/^change\s/.test(t)) change.push(t.slice(7).trim()); else allure.push(t);
  return { nom, texte, ...(allure.length ? { allure: allure.join(' ') } : {}), ...(change.length ? { change } : {}) };
}

/** Les pièces, les panoplies et l'outil de chaque métier ; chacun devient la récompense de sa quête. */
export function monterMetiers(a: Atelier): void {
  for (const f of a.metiers) {
    const { classe } = f, champ = champDe(classe);
    /** `rang` : la quête qui le donne. */
    const donner = (rang: number, objets: string[]): void => { const id = a.annonces.find(q => q.champ === `${champ}.quetes[${rang}]`)?.id; if (id) a.cadeaux.set(id, { objets: [...(a.cadeaux.get(id)?.objets ?? []), ...objets] }); };
    for (const [rang, niveau] of [[1, 50], [3, 150]] as const) {
      const p = f.panoplies[`${niveau}`], ici = `${champ}.panoplies.${niveau}`, id = slug(p.nom);
      const pieces = Object.fromEntries(Object.entries(p.pieces).map(([e, brut]) => [e, lirePieceMetier(a, brut, `${ici}.pieces.${e}`)])) as Partial<Record<EmplacementObjet, FichePiece>>;
      if (a.panoplies.some(x => x.id === id)) a.carnet.faute(`${ici}.nom`, `« ${p.nom} » existe déjà`, 'Donne-lui un autre nom.');
      donner(rang, monterPanoplie(a, { id, nom: p.nom, couleurs: p.couleurs, pieces: Object.fromEntries(Object.entries(pieces).map(([e, x]) => [e, x.nom ?? '?'])) }, { ...p, pieces: pieces as Record<string, FichePiece> }, ici, { qualite: 'metier', niveau, classe }));
    }
    const o = f.outil, id = slug(o.nom);
    donner(2, [monterPiece(a, {
      id, nom: o.nom, emplacement: 'outil', niveau: 100, qualite: 'metier', couleurs: o.couleurs ?? f.panoplies['50'].couleurs, profil: o.profil, famille: familleOutil(o.famille), champ: `${champ}.outil`, classe,
      piece: { texte: o.texte, allure: o.allure, plus: o.plus, change: o.change }, ...(o.coup ? { coup: o.coup } : {})
    }).id]);
    (f.nouveaux ?? []).forEach((n, i) => {
      const ici = `${champ}.nouveaux[${i}]`;
      if (/^(pain|soupe|plat|ressource|mascotte)\b/.test(n.genre)) { a.carnet.faute(`${ici}.genre`, `« ${n.genre} » dans une fiche de métier`, 'Un maître donne un objet de quête (« quete »), un souvenir (« divers ») ou une pièce qui se porte.'); return; }
      monterNouveau(a, n, ici, { plats: 0, pieces: 0 }, classe);
    });
  }
}
