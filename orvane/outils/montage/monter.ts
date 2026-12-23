// Le montage d'une zone : le casting et la fiche d'auteur entrent, les fichiers de donnees/zones/<zone>/ sortent. Fonction pure et déterministe.
import type { BossDef, MonstreDef } from '../../src/types/contenu';
import type { Casting } from '../lib/casting';
import type { Forme } from '../validation/forme';
import { ouvrirAtelier, type Atelier, type Communs } from './atelier';
import { monterBoutiques, monterRecettes, monterRecoltes } from './artisanat';
import { Carnet, parmi } from './carnet';
import { creatureDuCasting, creatureInvitee, monterBoss, monterMonstre } from './creatures';
import { BOSS, deplier, DONJON, FICHE, type Fiche, type FicheBoss, type FicheDonjon, type FicheMonstre } from './fiche';
import { annoncerQuetes, monterPnj, monterQuetes } from './histoires';
import { choisirSbires, monterDonjons, monterSucces, monterZone, niveauDeDonjon } from './monde';
import { butinBoss, butinDe, butinEcrit, monterObjets } from './objets';

export interface Montage {
  zone: string; carnet: Carnet;
  /** Nom du fichier (« zone.json ») → contenu. Vide si la fiche a une faute. */
  fichiers: Map<string, unknown>;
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
  const carnet = new Carnet(fichier), rate: Montage = { zone: k.zone, carnet, fichiers: new Map() };
  FICHE(brut, '', (_, c, m, x) => carnet.faute(c, m, versGuide(x)));
  if (carnet.fautes.length) return rate;
  const f = deplier(brut as Fiche, carnet), a: Atelier = ouvrirAtelier(k, f, carnet, communs);
  if (f.zone !== k.zone) carnet.faute('zone', `la fiche dit « ${f.zone} », son fichier « ${k.zone} »`, `Écris "zone": "${k.zone}".`);
  const fichesBoss = parId<FicheBoss>(f.boss, a.boss.map(b => b.id), 'sorts', BOSS, 'boss', carnet), fichesDonjon = parId<FicheDonjon>(f.donjon, a.donjons.map(d => d.id), 'texte', DONJON, 'donjon', carnet);
  if (carnet.fautes.length) return rate;

  annoncerQuetes(a);
  a.sbires = choisirSbires(a);
  monterObjets(a);
  offrirCompagnon(a);
  const recoltes = monterRecoltes(a);
  monterRecettes(a);
  monterBoutiques(a);

  // Les bêtes du pays, puis les invités
  const niveaux: [number, number] = [a.n0, a.n1], monstres: MonstreDef[] = [];
  const poser = (creature: ReturnType<typeof creatureDuCasting>, fiche: FicheMonstre | undefined, champ: string, rang: number, invite: boolean): MonstreDef | null => {
    if (!fiche) { carnet.faute(champ, `« ${creature.nom} » n'est pas décrit`, 'Ajoute { "texte": "…", "repliques": ["…"], "sorts": [{ "cm": 3, "effets": ["degats"] }] }.'); return null; }
    const ecrit = butinEcrit(a, fiche.butin, `${champ}.butin`), calcule = butinDe(a, creature.id, rang, !!creature.rare), butin = [...calcule.filter(b => !ecrit.some(x => x.objet === b.objet)), ...ecrit];
    if (invite && !butin.length) { const debris = a.sbires[rang % Math.max(1, a.sbires.length)]?.butin[0]; if (debris) butin.push({ ...debris }); else if (a.recoltes[0]) butin.push({ objet: a.recoltes[0].objet, taux: 30 }); }
    return monterMonstre(creature, fiche, champ, { zone: a.zone, niveaux, dessins: a.dessins, butin }, carnet);
  };
  for (const id of Object.keys(f.monstres ?? {})) if (!a.adversaires.some(m => m.id === id)) carnet.faute(`monstres.${id}`, `« ${id} » n'est pas un monstre de cette zone`, parmi(id, a.adversaires.map(m => m.id), 'Monstres du casting'));
  a.adversaires.forEach((m, i) => { const x = poser(creatureDuCasting(m), f.monstres?.[m.id], `monstres.${m.id}`, i, false); if (x) monstres.push(x); });
  const elementBoss = [...fichesBoss.values()][0]?.element as never, invites = k.invites ?? [];
  for (const id of Object.keys(f.invites ?? {})) if (!invites.some(m => m.id === id)) carnet.faute(`invites.${id}`, `« ${id} » n'est pas un invité de cette zone`, parmi(id, invites.map(m => m.id), 'Invités du casting'));
  invites.forEach((m, i) => { if (f.invites?.[m.id]) { const x = poser(creatureInvitee(m, elementBoss), f.invites[m.id], `invites.${m.id}`, i, true); if (x) monstres.push(x); } });

  // Les boss
  const gardes = new Map([...monstres, ...communs.sbires].map(m => [m.id, m])), ordinaires = monstres.filter(m => !m.rare && a.adversaires.some(x => x.id === m.id)), boss: BossDef[] = [];
  a.boss.forEach((b, i) => {
    const champ = a.boss.length > 1 ? `boss.${b.id}` : 'boss', fiche = fichesBoss.get(b.id), n = a.donjons.length ? niveauDeDonjon(a, i) : a.n1;
    if (!fiche) { carnet.faute(champ, `« ${b.nom} » n'est pas décrit`, 'Ajoute « element », « texte », « sorts », « phases », « conseils » et « defis ».'); return; }
    const d = monterBoss(b, fiche, champ, {
      zone: a.zone, niveaux: [n, n], dessins: a.dessins, butin: [...butinBoss(a, b.id, i), ...butinEcrit(a, fiche.butin, `${champ}.butin`)], defis: a.donjons[i]?.defis ?? [], gardesPossibles: gardes,
      gardesParDefaut: ordinaires.slice(i * 2, i * 2 + 2).map(m => m.id), mecaniques: communs.mecaniques
    }, carnet);
    if (d) boss.push(d);
  });

  // Un invité sert quelque part : garde du boss, combat d'un dialogue, Commis ; sinon il attend dans le donjon.
  const commis = commisDe([...monstres, ...boss]), cites = new Set([...boss.flatMap(b => b.gardes.map(g => g.monstre)), ...commis]), ecrits = JSON.stringify([f.pnj, f.chapitre, f.secondaires, [...fichesDonjon.values()].map(d => d.groupes)]);
  for (const m of invites) if (!f.invites?.[m.id] && !commis.has(m.id)) carnet.faute(`invites.${m.id}`, `« ${m.nom} » n'est pas décrit`, 'C\'est un invité du casting : décris-le comme un monstre (avec « role », « element » et « famille »), ou donne ses traits au Commis d\'un sort ("commis": { "dessin": … }).');
  const libres = monstres.filter(m => invites.some(x => x.id === m.id) && !cites.has(m.id) && !ecrits.includes(m.id));

  monterQuetes(a);
  monterPnj(a);
  const donjons = monterDonjons(a, monstres, fichesDonjon, libres), zone = monterZone(a, monstres, recoltes), succes = monterSucces(a, zone, boss);
  if (carnet.fautes.length) return rate;
  const listes: [string, unknown[]][] = [
    ['monstres', monstres], ['boss', boss], ['objets', a.propres], ['panoplies', a.panoplies], ['recettes', a.recettes], ['recoltes', a.recoltes], ['pnj', a.pnj], ['dialogues', a.dialogues], ['quetes', a.quetes],
    ['donjons', donjons], ['boutiques', a.boutiques], ['succes', succes]
  ];
  return { zone: k.zone, carnet, fichiers: new Map<string, unknown>([['zone.json', zone], ...listes.filter(([, l]) => l.length).map(([n, l]) => [`${n}.json`, l] as [string, unknown])]) };
}

/** Un compagnon que personne ne donne finit en récompense de la dernière quête secondaire. */
function offrirCompagnon(a: Atelier): void {
  const c = a.k.compagnon;
  if (!c || !a.objets.has(c.id) || a.f.compagnon?.sur) return;
  // Donné par une réponse (« {donner fennectar} ») ou gagné dans une quête ?
  const gains = [a.f.chapitre, ...(a.f.secondaires ?? [])].flatMap(q => [...(q?.gagne?.objets ?? []), ...(q?.gagne?.choix ?? [])]);
  if (gains.some(t => t.split(/\s+/)[0] === c.id) || new RegExp(`donner ${c.id}\\b`).test(JSON.stringify([a.f.chapitre, a.f.secondaires, a.f.pnj]))) return;
  // La première quête secondaire à sa portée ; sinon la dernière.
  const niveau = a.objets.get(c.id)!.niveau, q = a.annonces.find(x => x.champ !== 'chapitre' && x.niveau >= niveau) ?? a.annonces.at(-1);
  if (!q) return;
  const l = a.cadeaux.get(q.id) ?? { objets: [] };
  l.objets.push(c.id); a.cadeaux.set(q.id, l);
  a.carnet.conseil('compagnon', `« ${c.nom} » sera la récompense de « ${q.titre} »`, `Le casting dit : « ${c.obtention ?? '?'} ». Pour le donner ailleurs, écris « ${c.id} » dans « gagne.objets » d'une quête, ou "sur": "monstre 1%".`);
}
