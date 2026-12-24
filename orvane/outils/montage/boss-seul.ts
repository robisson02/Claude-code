// docs/boss/<id>.json : la fiche d'un boss (section « boss ») et les invités qu'il appelle (« invites »), écrite par l'équipe des boss.
// Une seule fiche par boss, deux usages : les essais de combat la montent seule (monterBossSeul), la zone la reprend (reunirBoss).
import { join } from 'node:path';
import type { BossDef, MonstreDef } from '../../src/types/contenu';
import { adversaires, bossDe, donjonsDe, tousLesBossDe, type BossCasting, type Casting } from '../lib/casting';
import { lireCastings, lireDossier } from '../lib/fichiers';
import { RACINE } from '../lib/json';
import { slug, type Forme } from '../validation/forme';
import { Carnet } from './carnet';
import { creatureDuCasting, creatureInvitee, lireDefi, monterBoss, monterMonstre } from './creatures';
import { BOSS, MONSTRE, type FicheBoss, type FicheMonstre } from './fiche';

export interface FicheBossSeule { boss: FicheBoss; invites?: Record<string, FicheMonstre> }
export interface BossSeul { boss: BossDef | null; monstres: MonstreDef[]; carnet: Carnet }

export const lireFichesBoss = (): Record<string, unknown> => Object.fromEntries(Object.entries(lireDossier(join(RACINE, 'docs', 'boss'))).map(([nom, v]) => [nom.replace(/\.json$/, ''), v]));

/** Le boss, ses invités, et des doublures sans caractère pour les monstres de la zone (rôle, taille et élément du casting) tant que leur fiche n'existe pas. */
export function monterBossSeul(id: string, brut: unknown, castings: Casting[], sbires: MonstreDef[], mecaniques: string[] = []): BossSeul {
  const carnet = new Carnet(`docs/boss/${id}.json`), rien: BossSeul = { boss: null, monstres: [], carnet };
  const k = castings.find(c => tousLesBossDe(c).some(b => b.id === id)), f = brut as FicheBossSeule;
  if (brut instanceof Error) { carnet.faute('', `illisible : ${brut.message}`); return rien; }
  if (!k) { carnet.faute('', `aucun boss « ${id} » dans docs/casting/`); return rien; }
  if (!f?.boss) { carnet.faute('boss', 'la section « boss » manque', 'Écris { "boss": { … }, "invites": { … } }.'); return rien; }
  (BOSS as Forme)(f.boss, 'boss', (_, c, m, x) => carnet.faute(c, m, x));
  if (carnet.fautes.length) return rien;
  const secret = k.bossSecret?.id === id ? k.bossSecret : null, rang = bossDe(k).findIndex(b => b.id === id), b = secret ?? bossDe(k)[rang]!, [n0, n1] = k.niveaux ?? [1, 200], n = secret?.niveau ?? (rang < bossDe(k).length - 1 ? Math.max(n0, n1 - 4) : n1);
  const dessins = [...(k.monstres ?? []).map(m => m.id), ...tousLesBossDe(k).map(x => x.id), ...(k.invites ?? []).map(i => i.id)], options = { zone: k.zone, niveaux: [n0, n1] as [number, number], dessins, butin: [] };
  const monstres: MonstreDef[] = [];
  for (const m of adversaires(k)) {
    const loin = m.role === 'tireur' || m.role === 'controleur' || m.role === 'soigneur', x = monterMonstre(creatureDuCasting(m), { texte: 'Doublure.', sorts: [loin ? 'Coup de loin | 3 cm, 1-5 : degats' : 'Coup de près | 3 cm : degats'] }, `doublure.${m.id}`, options, carnet);
    if (x) monstres.push(x);
  }
  for (const i of k.invites ?? []) {
    const fiche = f.invites?.[i.id];
    if (!fiche) continue;
    const x = monterMonstre(creatureInvitee(i, (fiche.element ?? f.boss.element) as never), fiche, `invites.${i.id}`, options, carnet);
    if (x) monstres.push(x);
  }
  for (const i of Object.keys(f.invites ?? {})) if (!(k.invites ?? []).some(x => x.id === i)) carnet.faute(`invites.${i}`, `« ${i} » n'est pas un invité de ${k.zone}`, `Invités : ${(k.invites ?? []).map(x => x.id).join(', ') || 'aucun'}.`);
  const boss = monterBoss(b, f.boss, 'boss', {
    ...options, secret: !!secret, niveaux: secret || k.niveaux ? [n, n] : [1, 200], defis: secret?.defis ?? donjonsDe(k)[rang]?.defis ?? [], gardesPossibles: new Map([...monstres, ...sbires].map(m => [m.id, m])),
    gardesParDefaut: [], mecaniques
  }, carnet);
  return { boss, monstres, carnet };
}

export const tousLesBossSeuls = (sbires: MonstreDef[], mecaniques: string[] = []): Map<string, BossSeul> => {
  const { fiches } = lireCastings();
  return new Map(Object.entries(lireFichesBoss()).map(([id, brut]) => [id, monterBossSeul(id, brut, fiches, sbires, mecaniques)]));
};

// ---------------------------------------------------------------------------------------------------------------------
// Les boss d'une zone
// ---------------------------------------------------------------------------------------------------------------------

/** Une fiche réunie, avec un carnet à elle qui sait dans quel fichier se trouve chaque champ. */
export interface Reunie<T> { fiche: T; k: Carnet; element?: string }
export interface BossReunis { boss: Map<string, Reunie<FicheBoss>>; invites: Map<string, Reunie<FicheMonstre> & { /** Le boss l'appelle : inutile de lui chercher une place. */ appele: boolean }> }

const enObjet = (v: unknown): Record<string, unknown> => (v && typeof v === 'object' && !Array.isArray(v) && !(v instanceof Error) ? v as Record<string, unknown> : {});
const ENTIERE = ['texte', 'sorts', 'phases', 'conseils', 'defis'];

/**
 * docs/boss/<id>.json, que la fiche de zone peut compléter ou corriger champ par champ. Une faute s'écrit avec le fichier où se trouve son champ.
 * Un boss sans fiche n'est pas dans le résultat : un boss provisoire (ficheProvisoire) tiendra sa place, la zone n'attend personne.
 */
export function reunirBoss(liste: readonly BossCasting[], deZone: ReadonlyMap<string, unknown>, invitesDeZone: Readonly<Record<string, unknown>>, fiches: Readonly<Record<string, unknown>>, carnet: Carnet): BossReunis {
  const r: BossReunis = { boss: new Map(), invites: new Map() };
  const reunir = <T>(champ: string, chemin: string, fichier: string | null, la: Record<string, unknown>, ici: Record<string, unknown>, forme: Forme): Reunie<T> => {
    // « boss.sorts[2] » : dans la fiche de zone si elle écrit « sorts », sinon dans docs/boss/.
    const k = new Carnet(carnet.fichier, [], c => {
      const premier = c.slice(champ.length + 1).split(/[.[]/)[0] ?? '';
      return !fichier || premier in ici ? { fichier: carnet.fichier, champ: chemin + c.slice(champ.length) } : { fichier, champ: c };
    });
    const fiche = { ...la, ...ici };
    forme(fiche, champ, (_, c, m, x) => k.faute(c || champ, m, x.replace('src/types/contenu.ts', 'docs/CONTENU.md')));
    return { fiche: fiche as T, k };
  };
  for (const b of liste) {
    const fichier = `docs/boss/${b.id}.json`, brut = fiches[b.id], seule = enObjet(brut), la = enObjet(seule.boss), ici = enObjet(deZone.get(b.id)), chemin = liste.length > 1 ? `boss.${b.id}` : 'boss';
    if (brut instanceof Error) {
      const k = new Carnet(fichier);
      k.faute('', `fichier illisible : ${brut.message}`, 'Vérifie les virgules, les guillemets et les accolades.');
      r.boss.set(b.id, { fiche: {} as FicheBoss, k });
      continue;
    }
    if (seule.boss && ENTIERE.every(c => c in ici)) carnet.conseil(chemin, `${fichier} existe : cette section le remplace en entier`, 'Retire-la, ou n\'y garde que ce qui doit changer.');
    if (Object.keys(la).length || Object.keys(ici).length) r.boss.set(b.id, reunir<FicheBoss>('boss', chemin, seule.boss ? fichier : null, la, ici, BOSS));
    const element = r.boss.get(b.id)?.fiche.element;
    for (const [id, v] of Object.entries(enObjet(seule.invites))) r.invites.set(id, { ...reunir<FicheMonstre>(`invites.${id}`, `invites.${id}`, fichier, enObjet(v), enObjet(invitesDeZone[id]), MONSTRE), appele: true, ...(element ? { element } : {}) });
  }
  const element = [...r.boss.values()][0]?.fiche.element;
  for (const [id, v] of Object.entries(invitesDeZone)) if (!r.invites.has(id)) r.invites.set(id, { ...reunir<FicheMonstre>(`invites.${id}`, `invites.${id}`, null, {}, enObjet(v), MONSTRE), appele: false, ...(element ? { element } : {}) });
  return r;
}

/** De quoi jouer la zone avant que l'équipe des boss ait fini : un boss ordinaire, avec les noms du casting. */
export function ficheProvisoire(k: Casting, defis: readonly string[]): FicheBoss {
  const elements = adversaires(k).map(m => m.element).filter(e => e && e !== 'N') as string[], compte = (e: string) => elements.filter(x => x === e).length;
  const lus = defis.map(lireDefi).map((d, i) => ({ ...d, nom: d.nom && d.nom.length <= 36 ? d.nom : `Défi ${i + 1}` }));
  return {
    element: [...elements].sort((a, b) => compte(b) - compte(a) || a.localeCompare(b))[0] ?? 'T', texte: 'Il se fait attendre. Les gens importants font toujours ça.',
    sorts: ['Coup de patron | 3 cm : degats | Un bon coup, en attendant mieux.', 'Du balai | 4 cm, soi, rond 2 sans-centre, relance 2 : degats | Il fait de la place autour de lui, à deux cases.'],
    phases: [['Tour de chauffe', 'Il s\'échauffe !', 'Un combat ordinaire, en attendant ses vraies règles.']], conseils: ['Il n\'a pas encore de secret : frappe, soigne, recommence.'],
    defis: lus.length === 3 ? lus.map(d => `${d.nom} | ${d.texte} | mecanique ${slug(d.nom)}`) : ['Sur ses deux pieds | Gagner sans qu\'aucun artisan ne tombe. | sans-tomber', 'Service rapide | Gagner en douze manches au plus. | manches 12', 'Tout seul | Gagner avec un seul artisan. | brigade 1']
  };
}
