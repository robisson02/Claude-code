// Le montage d'une zone : le casting et la fiche d'auteur entrent, les fichiers de donnees/zones/<zone>/ sortent. Fonction pure et déterministe.
import type { BossDef, MonstreDef } from '../../src/types/contenu';
import type { BossCasting, Casting } from '../lib/casting';
import type { Forme } from '../validation/forme';
import { ouvrirAtelier, type Atelier, type Communs } from './atelier';
import { monterBoutiques, monterRecettes, monterRecoltes } from './artisanat';
import { ficheProvisoire, reunirBoss } from './boss-seul';
import { lireMetiers, monterMetiers, PAYS_DES_MAITRES, situer } from './classes';
import { Carnet, parmi, type Remarque } from './carnet';
import { creatureDuCasting, creatureInvitee, monterBoss, monterMonstre } from './creatures';
import { deplier, DONJON, FICHE, type Fiche, type FicheBoss, type FicheDonjon, type FicheMonstre } from './fiche';
import { annoncerQuetes, monterPnj, monterQuetes } from './histoires';
import { choisirSbires, monterDonjons, monterSucces, monterZone, niveauDeDonjon } from './monde';
import { butinBoss, butinDe, butinEcrit, monterObjets } from './objets';
import { monterSecrets } from './secrets';

export interface Montage {
  zone: string; carnet: Carnet;
  /** Nom du fichier (« zone.json ») → contenu. Vide si la fiche a une faute. */
  fichiers: Map<string, unknown>;
  /** Les fautes de docs/boss/, qui n'est pas à l'auteur de la zone : elle est montée quand même, avec un boss provisoire. */
  fautesBoss: Remarque[];
  /** Les fautes de docs/classes/ : la zone est montée sans ces métiers-là. */
  fautesClasses: Remarque[];
}

/** Une fiche par boss ou par donjon : directement dans le champ s'il n'y en a qu'un, sinon rangées par identifiant. */
function parId<T>(v: unknown, ids: string[], marque: string, forme: Forme, champ: string, k: Carnet): Map<string, T> {
  const r = new Map<string, T>(), o = (v ?? {}) as Record<string, unknown>, signaler = (chemin: string) => (_: string, c: string, m: string, x: string) => k.faute(c || chemin, m, versGuide(x));
  if (v !== undefined && (typeof v !== 'object' || v === null || Array.isArray(v))) { k.faute(champ, 'un objet { … } est attendu', `Voir docs/CONTENU.md, « ${champ} ».`); return r; }
  if (ids.length === 1 && (marque in o || !(ids[0]! in o))) { if (v === undefined) return r; forme(o, champ, signaler(champ)); r.set(ids[0]!, o as T); return r; }
  for (const [id, x] of Object.entries(o)) {
    if (!ids.includes(id)) { k.faute(`${champ}.${id}`, `« ${id} » n'est pas dans le casting`, parmi(id, ids, 'Attendus')); continue; }
    forme(x, `${champ}.${id}`, signaler(`${champ}.${id}`));
    r.set(id, x as T);
  }
  return r;
}
const versGuide = (t: string): string => t.replace('src/types/contenu.ts', 'docs/CONTENU.md');

/** Les invités qui n'ont pas besoin de fiche : ils ne sont là que pour prêter leurs traits à un Commis. */
const commisDe = (l: MonstreDef[]): Set<string> => new Set(l.flatMap(m => m.sorts.flatMap(s => s.effets.map(e => e.commis?.dessin ?? ''))));

export function monter(k: Casting, brut: unknown, communs: Communs, fichier = `donnees/fiches/${k.zone}.json`): Montage {
  const m = assembler(k, brut, communs, fichier), fautives = new Set(m.carnet.fautes.map(r => /^docs\/classes\/(.+)\.json$/.exec(r.fichier)?.[1]).filter(c => c !== undefined));
  if (!fautives.size) return m;
  const saines = Object.fromEntries(Object.entries(communs.fichesClasses ?? {}).filter(([c]) => !fautives.has(c)));
  return { ...assembler(k, brut, { ...communs, fichesClasses: saines }, fichier), fautesClasses: m.carnet.fautes.filter(r => r.fichier !== fichier) };
}

function assembler(k: Casting, brut: unknown, communs: Communs, fichier: string): Montage {
  const carnet = new Carnet(fichier, [], situer(fichier)), fautesBoss: Remarque[] = [], rate: Montage = { zone: k.zone, carnet, fichiers: new Map(), fautesBoss, fautesClasses: [] };
  FICHE(brut, '', (_, c, m, x) => carnet.faute(c, m, versGuide(x)));
  if (carnet.fautes.length) return rate;
  const f = deplier(brut as Fiche, carnet), a: Atelier = ouvrirAtelier(k, f, carnet, communs);
  if (f.zone !== k.zone) carnet.faute('zone', `la fiche dit « ${f.zone} », son fichier « ${k.zone} »`, `Écris "zone": "${k.zone}".`);
  const secret = k.bossSecret, niveauSecret: [number, number] = [secret?.niveau ?? 200, secret?.niveau ?? 200], aLui = new Set(secret?.invites?.map(i => i.id));
  const reunis = reunirBoss([...a.boss, ...(secret ? [secret] : [])], parId<unknown>(f.boss, a.boss.map(b => b.id), 'sorts', () => {}, 'boss', carnet), f.invites ?? {}, communs.fichesBoss, carnet), fichesDonjon = parId<FicheDonjon>(f.donjon, a.donjons.map(d => d.id), 'texte', DONJON, 'donjon', carnet);
  if (carnet.fautes.length) return rate;

  if (a.zone === PAYS_DES_MAITRES) a.metiers = lireMetiers(a, communs);
  annoncerQuetes(a);
  a.sbires = choisirSbires(a);
  monterObjets(a);
  monterMetiers(a);
  offrirCompagnon(a);
  const recoltes = monterRecoltes(a);
  monterRecettes(a);
  monterBoutiques(a);

  // Les bêtes du pays, puis les invités
  const niveaux: [number, number] = [a.n0, a.n1], monstres: MonstreDef[] = [];
  /** Range les remarques d'une fiche réunie : celles de la zone dans son carnet, les fautes de docs/boss/ à part (ses conseils sont pour l'équipe des boss). */
  const verser = (ici: Carnet): boolean => { for (const r of ici.remarques) if (r.fichier === fichier) carnet.remarques.push(r); else if (r.gravite === 'faute') fautesBoss.push(r); return !ici.fautes.length; };
  const poser = (creature: ReturnType<typeof creatureDuCasting>, fiche: FicheMonstre | undefined, champ: string, rang: number, invite: boolean, carnet = a.carnet): MonstreDef | null => {
    if (!fiche) { carnet.faute(champ, `« ${creature.nom} » n'est pas décrit`, 'Ajoute { "texte": "…", "repliques": ["…"], "sorts": [{ "cm": 3, "effets": ["degats"] }] }.'); return null; }
    const ecrit = butinEcrit({ ...a, carnet }, fiche.butin, `${champ}.butin`), calcule = butinDe(a, creature.id, rang, !!creature.rare), butin = [...calcule.filter(b => !ecrit.some(x => x.objet === b.objet)), ...ecrit];
    if (invite && !butin.length) { const debris = a.sbires[rang % Math.max(1, a.sbires.length)]?.butin[0]; if (debris) butin.push({ ...debris }); else if (a.recoltes[0]) butin.push({ objet: a.recoltes[0].objet, taux: 30 }); }
    return monterMonstre(creature, fiche, champ, { zone: a.zone, niveaux: aLui.has(creature.id) ? niveauSecret : niveaux, dessins: a.dessins, butin }, carnet);
  };
  for (const id of Object.keys(f.monstres ?? {})) if (!a.adversaires.some(m => m.id === id)) carnet.faute(`monstres.${id}`, `« ${id} » n'est pas un monstre de cette zone`, parmi(id, a.adversaires.map(m => m.id), 'Monstres du casting'));
  a.adversaires.forEach((m, i) => { const x = poser(creatureDuCasting(m), f.monstres?.[m.id], `monstres.${m.id}`, i, false); if (x) monstres.push(x); });
  const invites = k.invites ?? [];
  for (const [id, s] of reunis.invites) {
    const i = invites.findIndex(m => m.id === id);
    if (i < 0) s.k.faute(`invites.${id}`, `« ${id} » n'est pas un invité de cette zone`, parmi(id, invites.map(m => m.id), 'Invités du casting'));
    const x = i < 0 || s.k.fautes.length ? null : poser(creatureInvitee(invites[i]!, s.element as never), s.fiche, `invites.${id}`, i, true, s.k);
    if (verser(s.k) && x) monstres.push(x);
  }

  // Les boss
  const gardes = new Map([...monstres, ...communs.sbires].map(m => [m.id, m])), ordinaires = monstres.filter(m => !m.rare && a.adversaires.some(x => x.id === m.id)), boss: BossDef[] = [];
  const poserBoss = (b: BossCasting, i: number, n: number, defis: string[]): void => {
    const s = reunis.boss.get(b.id), gains = butinBoss(a, b.id, i);
    const batir = (fiche: FicheBoss, ici: Carnet): BossDef | null => (ici.fautes.length ? null : monterBoss(b, fiche, 'boss', {
      // Celui d'une ville sans niveaux revient toute l'aventure, au niveau de qui le défie
      zone: a.zone, niveaux: i < 0 || a.niveaux ? [n, n] : [n, 200], dessins: a.dessins, butin: [...gains, ...butinEcrit({ ...a, carnet: ici }, fiche.butin, 'boss.butin')], defis, secret: i < 0, gardesPossibles: gardes,
      gardesParDefaut: i < 0 ? [] : ordinaires.slice(i * 2, i * 2 + 2).map(m => m.id), mecaniques: communs.mecaniques
    }, ici));
    const vrai = s ? batir(s.fiche, s.k) : null;
    if (s && verser(s.k) && vrai) { boss.push(vrai); return; }
    if (s?.k.fautes.some(r => r.fichier === fichier)) return;
    carnet.conseil(a.boss.length > 1 ? `boss.${b.id}` : 'boss', `docs/boss/${b.id}.json ${s ? 'a une faute' : 'n\'est pas encore là'} : un boss provisoire garde la place de « ${b.nom} »`, 'Rien à faire : l\'équipe des boss écrit cette fiche, la zone la prendra au prochain montage.');
    const doublure = batir(ficheProvisoire(k, defis), new Carnet(fichier));
    if (doublure) boss.push(doublure);
  };
  a.boss.forEach((b, i) => poserBoss(b, i, a.donjons.length ? niveauDeDonjon(a, i) : a.n1, a.donjons[i]?.defis ?? []));
  const annonces = [...boss];
  if (secret) poserBoss(secret, -1, secret.niveau, secret.defis ?? []);

  // Un invité écrit par la zone sert quelque part : garde du boss, combat d'un dialogue, Commis ; sinon il attend dans le donjon. Ceux de docs/boss/ sont appelés par leur boss.
  const commis = commisDe([...monstres, ...boss]), cites = new Set([...boss.flatMap(b => b.gardes.map(g => g.monstre)), ...commis]), ecrits = JSON.stringify([f.pnj, f.chapitre, f.secondaires, [...fichesDonjon.values()].map(d => d.groupes)]);
  const libres = monstres.filter(m => reunis.invites.get(m.id)?.appele === false && !cites.has(m.id) && !ecrits.includes(m.id));

  monterQuetes(a);
  monterPnj(a);
  const secrets = monterSecrets(a), donjons = monterDonjons(a, monstres, fichesDonjon, libres), zone = monterZone(a, monstres, recoltes), succes = monterSucces(a, zone, annonces, boss.find(b => b.secret));
  if (carnet.fautes.length) return rate;
  // Après les groupes et les salles : le mordant change ce que coûte un combat, pas qui sort avec qui.
  if (zone.mordant) for (const m of monstres) if (a.adversaires.some(x => x.id === m.id)) m.multiplicateurs.degats = Math.round(m.multiplicateurs.degats * zone.mordant * 100) / 100;
  const listes: [string, unknown[]][] = [
    ['monstres', monstres], ['boss', boss], ['objets', a.propres], ['panoplies', a.panoplies], ['recettes', a.recettes], ['recoltes', a.recoltes], ['pnj', a.pnj], ['dialogues', a.dialogues], ['quetes', a.quetes],
    ['donjons', donjons], ['boutiques', a.boutiques], ['succes', succes], ['secrets', secrets]
  ];
  return { zone: k.zone, carnet, fautesBoss, fautesClasses: [], fichiers: new Map<string, unknown>([['zone.json', zone], ...listes.filter(([, l]) => l.length).map(([n, l]) => [`${n}.json`, l] as [string, unknown])]) };
}

/** Un compagnon que personne ne donne finit en récompense de la dernière quête secondaire. */
function offrirCompagnon(a: Atelier): void {
  const c = a.k.compagnon;
  if (!c || !a.objets.has(c.id) || a.f.compagnon?.sur) return;
  // Donné par une réponse (« {donner fennectar} ») ou gagné dans une quête ?
  const gains = [a.f.chapitre, ...(a.f.secondaires ?? [])].flatMap(q => [...(q?.gagne?.objets ?? []), ...(q?.gagne?.choix ?? [])]);
  if (gains.some(t => t.split(/\s+/)[0] === c.id) || new RegExp(`donner ${c.id}\\b`).test(JSON.stringify([a.f.chapitre, a.f.secondaires, a.f.pnj]))) return;
  // La première quête secondaire à sa portée ; sinon la dernière.
  const niveau = a.objets.get(c.id)!.niveau, siennes = a.annonces.filter(x => !x.classe), q = siennes.find(x => x.champ !== 'chapitre' && x.niveau >= niveau) ?? siennes.at(-1);
  if (!q) return;
  const l = a.cadeaux.get(q.id) ?? { objets: [] };
  l.objets.push(c.id); a.cadeaux.set(q.id, l);
  a.carnet.conseil('compagnon', `« ${c.nom} » sera la récompense de « ${q.titre} »`, `Le casting dit : « ${c.obtention ?? '?'} ». Pour le donner ailleurs, écris « ${c.id} » dans « gagne.objets » d'une quête, ou "sur": "monstre 1%".`);
}
