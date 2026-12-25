// Ce qu'une zone doit contenir : tout ce que son casting annonce, sous le même nom, et assez de choses à faire.
// Et les tables communes : calendrier, courbes, ordre des zones.
import { calculerCourbes, verifierCourbes } from '../courbes';
import { adversaires, bossDe, donjonsDe, panopliesDeBoss, tousLesBossDe } from '../lib/casting';
import { champ, ref, type Contexte, type Entree, type Table } from './contenu';
import type { Obtention } from './obtention';
import type { Lieu } from './rapport';

/** Zones d'histoire, sans le lot habituel de bêtes, de recettes et de quêtes. */
const A_PART = ['grand-etal', 'grand-fournil', 'patacombes', 'astrelier'];

export function verifierComptes(x: Contexte): void {
  const { c, r } = x;
  for (const e of c.zones.values()) {
    const l = e.lieu, zone = e.id, k = c.casting.get(zone);
    const deZone = <T>(t: Table<T>): Entree<T>[] => [...t.values()].filter(d => d.zone === zone);
    if (k) {
      const present = (table: ReadonlyMap<string, Entree<unknown>>, d: { id: string; nom: string } | undefined, quoi: string, fichier: string, correction = 'Tout le casting sera peint : écris sa fiche.') => {
        if (!d) return;
        const t = table.get(d.id), nom = (t?.def as { nom?: string } | undefined)?.nom;
        if (!t) r.avertir('comptes', { zone, fichier: `zones/${zone}/${fichier}.json`, ou: d.id }, `${quoi} « ${d.nom} » (${d.id}) du casting manque`, correction);
        else if (nom !== undefined && nom !== d.nom) r.avertir('comptes', champ(t.lieu, 'nom'), `« ${nom} », mais le casting dit « ${d.nom} »`, 'Reprends le nom du casting : il est définitif.');
      };
      for (const m of adversaires(k)) { present(c.monstres, m, 'le monstre', 'monstres'); present(c.objets, m.ressource, 'la ressource', 'objets'); }
      // Un invité arrive avec la mécanique de son boss, ou prête ses traits à un Commis.
      const traits = new Set([...c.monstres.values(), ...c.boss.values()].flatMap(m => (m.sain && m.zone === zone ? m.def.sorts.flatMap(s => s.effets.map(b => b.commis?.dessin)) : [])));
      if (bossDe(k).some(b => x.mecaniques.includes(b.id))) for (const m of k.invites ?? []) if (!m.auSol && !traits.has(m.id)) present(c.monstres, m, 'l\'invité', 'monstres', `Décris-le avec son boss, dans docs/boss/${bossDe(k)[0]!.id}.json (« invites »).`);
      for (const b of tousLesBossDe(k)) { present(c.boss, b, 'le boss', 'boss'); present(c.objets, b.ressource, 'la ressource du boss', 'objets'); }
      for (const p of k.recoltes ?? []) { present(c.recoltes, p, 'le point de récolte', 'recoltes'); present(c.objets, p.objet, 'la récolte', 'objets'); }
      for (const p of k.cartes ?? []) present(c.cartes, p, 'la carte', 'zone');
      for (const p of k.pnj ?? []) present(c.pnj, p, 'le personnage', 'pnj');
      for (const d of donjonsDe(k)) { present(c.donjons, d, 'le donjon', 'donjons'); present(c.objets, d.cle, 'la clé', 'objets'); }
      present(c.panoplies, k.panoplie, 'la panoplie', 'panoplies'); for (const p of panopliesDeBoss(k)) present(c.panoplies, p, 'la panoplie du boss', 'panoplies');
      if (k.compagnon && ![...c.objets.values()].some(o => o.sain && (o.def.equipement?.mascotte?.dessin === k.compagnon!.id || o.def.equipement?.monture?.dessin === k.compagnon!.id))) {
        r.avertir('comptes', { zone, fichier: `zones/${zone}/objets.json`, ou: k.compagnon.id }, `personne ne donne « ${k.compagnon.nom} »`, 'Écris-le comme un équipement : mascotte ou monture.');
      }
    }
    if (A_PART.includes(zone) || k?.paisible || !e.sain) continue;
    const objets = deZone(c.objets).filter(o => o.sain).map(o => o.def), equipements = objets.filter(o => o.equipement).length, monstres = deZone(c.monstres).filter(m => m.sain).map(m => m.def);
    const compter = (n: number, [bas, haut]: [number, number], quoi: string, fichier: string, conseil: string) => {
      if (n < bas || n > haut) r.avertir('comptes', { zone, fichier: `zones/${zone}/${fichier}.json`, ou: '' }, `${n} ${quoi}`, `${conseil} (de ${bas} à ${haut}).`);
    };
    compter(monstres.filter(m => !m.rare).length, [5, 8], 'monstre(s) ordinaire(s)', 'monstres', 'Cinq par zone');
    compter(monstres.filter(m => m.rare).length, [1, 2], 'monstre(s) rare(s)', 'monstres', 'Un par zone');
    compter(deZone(c.boss).filter(b => !(b.sain && b.def.secret)).length, [1, 1], 'boss', 'boss', 'Un par zone');
    compter(objets.length - equipements, [14, 40], 'ressource(s) et objet(s) divers', 'objets', 'Environ 25');
    compter(equipements, [11, 22], 'équipement(s)', 'objets', 'De 12 à 20');
    compter(deZone(c.recettes).length, [13, 28], 'recette(s)', 'recettes', 'De 15 à 25');
    const quetes = deZone(c.quetes).filter(q => q.sain).map(q => q.def);
    if (!quetes.some(q => q.type === 'principale')) r.avertir('comptes', { zone, fichier: `zones/${zone}/quetes.json`, ou: '' }, 'pas de chapitre de l\'histoire', 'Une quête « principale » par zone (BIBLE §8).');
    compter(quetes.filter(q => q.type !== 'principale').length, [2, 6], 'quête(s) secondaire(s)', 'quetes', 'De 2 à 4');
    // Ceux qui ne viennent que le temps d'une quête ne comptent pas.
    compter(deZone(c.pnj).filter(p => !p.def?.condition).length, [4, 12], 'PNJ toujours là', 'pnj', 'Environ 5');
    if (!deZone(c.pnj).some(p => p.sain && p.def.boutique)) r.avertir('comptes', { zone, fichier: `zones/${zone}/pnj.json`, ou: '' }, 'aucun marchand', 'Un village sans boutique, ça n\'existe pas.');
    compter(deZone(c.donjons).length, [1, 2], 'donjon(s)', 'donjons', 'Un par zone');
    if (e.sain && !k && !x.casting) continue;
    if (!k) r.avertir('comptes', l, 'pas de fiche de casting pour cette zone', `Écris docs/casting/${zone}.json (docs/CASTING.md).`);
  }
}

export function verifierCommuns(x: Contexte, o: Obtention): void {
  const { c, r } = x;
  if (c.courbes) {
    const faux = verifierCourbes(c.courbes.def);
    for (const m of faux) r.faute('courbes', c.courbes.lieu, m, 'Relance « npm run courbes ».');
    if (!faux.length && JSON.stringify(c.courbes.def) !== JSON.stringify(calculerCourbes())) r.avertir('courbes', c.courbes.lieu, 'le fichier ne correspond plus aux formules', 'Relance « npm run courbes » : ce fichier ne s\'écrit pas à la main.');
  }
  if (!c.calendrier) return;
  const vus = new Map<number, string>(), fetes = new Map<string, number>(), l = c.calendrier.lieu;
  for (const j of c.calendrier.jours) {
    const ou: Lieu = { ...l, ou: `jour ${j.jour}` };
    if (vus.has(j.jour)) r.faute('calendrier', ou, `deux fêtes le même jour (« ${vus.get(j.jour)} » et « ${j.fete} »)`, 'Une fête par jour.');
    vus.set(j.jour, j.fete);
    if (fetes.has(j.fete)) r.avertir('calendrier', ou, `« ${j.fete} » se fête aussi le jour ${fetes.get(j.fete)}`, 'Invente une autre fête.');
    fetes.set(j.fete, j.jour);
    const d = ref(x, c.objets, j.objet, ou, 'l\'objet à livrer');
    if (d?.sain) {
      if (d.zone !== 'communs' || d.def.equipement || d.def.type === 'quete') r.avertir('calendrier', ou, `« ${d.def.nom} » n'est pas à la portée de tous`, 'Demande un objet commun, simple à trouver.');
      else if (o.niveau(j.objet) === Infinity) r.faute('obtention', ou, `personne ne peut avoir « ${d.def.nom} »`, 'Demande un autre objet.');
    }
    if (j.bonus.pct > 60) r.avertir('calendrier', ou, `bonus de ${j.bonus.pct} %`, 'De 10 à 50 %.');
  }
  const manquants = Array.from({ length: 366 }, (_, i) => i + 1).filter(n => !vus.has(n));
  if (manquants.length) r.faute('calendrier', l, `${manquants.length} jour(s) sans fête : ${manquants.slice(0, 12).join(', ')}${manquants.length > 12 ? '…' : ''}`, 'Le jour 1 est le 1er janvier, le jour 60 le 29 février, le jour 366 le 31 décembre.');
}
