// Le vrai monde, tel qu'il est écrit dans donnees/ (complet ou non) : chaque carte se fait, et le graphe ne se plaint de rien.
import { existsSync, readdirSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { beforeAll, describe, expect, it } from 'vitest';
import { chargerDisque } from '../../outils/charge-disque';
import { combat } from '../../src/combat';
import { D, installer } from '../../src/donnees';
import { monde } from '../../src/monde';
import { genererEnDetail } from '../../src/monde/generateur';
import { contexteDe, graphe } from '../../src/monde/graphe';
import { image } from '../../src/rendu/images';
import { imageDecor } from '../../src/rendu/pose';
import { matiere } from '../../src/rendu/sol/matieres';
import { compteDe } from './outils';

const dossier = fileURLToPath(new URL('../../donnees/zones', import.meta.url));
const sols = fileURLToPath(new URL('../../public/ressources/sols', import.meta.url));
// Une zone en cours d'écriture n'a pas encore sa fiche : on attend qu'elle soit là
const zones = existsSync(dossier) ? readdirSync(dossier).filter(z => existsSync(`${dossier}/${z}/zone.json`)) : [];

describe.skipIf(!zones.length)(`les zones écrites (${zones.length})`, () => {
  let ids: string[] = [];
  beforeAll(() => { installer(chargerDisque()); ids = monde.toutesLesCartes().map(c => c.id); });

  it('chaque carte tient toutes les promesses', () => {
    expect(ids.length).toBeGreaterThan(0);
    // Dans un plan fait main, ce qui cloche vient du dessin : c'est au validateur du contenu de le dire
    expect(ids.flatMap(id => { const c = contexteDe(id), d = genererEnDetail(c); return !c.plan && (d.defauts.length || d.essai < 0) ? [`${id} : ${d.defauts.join(' ; ') || 'carte de secours'}`] : []; })).toEqual([]);
  });

  it('chaque groupe a des monstres connus, chaque récolte sa ressource', () => {
    const c = compteDe(16, 16);
    for (const id of ids) {
      for (const g of monde.groupes(c, id)) { expect(g.membres.length, id).toBeGreaterThan(0); expect(monde.difficulte(c, g).score).toBeGreaterThan(0); }
      expect(monde.pointsDeRecolte(c, id).length, id).toBe(monde.carte(id).recoltes.length);
      for (const p of monde.passages(c, id)) expect(p.passage.texte, id).toBeTruthy();
    }
  });

  it('ce qu\'un pays annonce y pousse vraiment, sur une carte au moins', () => {
    const pousse = (carte: string, r: string): number => monde.carte(carte).recoltes.filter(x => x.ressource === r).length;
    expect(D.tout.zones.flatMap(z => z.recoltes.filter(r => !z.cartes.some(c => pousse(c.id, r.ressource))).map(r => `${z.id} : ${r.ressource}`))).toEqual([]);
    // Et l'on sait où sans dessiner la carte : de quoi mener la boussole
    expect(D.tout.zones.flatMap(z => z.cartes.flatMap(c => monde.pousses(c.id).filter(r => !pousse(c.id, r.ressource)).map(r => `${c.id} : ${r.ressource}`)))).toEqual([]);
  });

  it.skipIf(!zones.includes('grand-etal'))('le Moineau-Prix, qui revient toute l\'aventure, est au niveau de qui le défie', () => {
    expect([12, 15, 60, 200].map(niveau => combat.groupeBoss(D.boss('moineau-prix'), 1, { niveau })[0]!.niveau)).toEqual([15, 15, 60, 200]);
  });

  // Une récolte sans image ne se voit pas, ne se touche pas et la boussole l'ignore : les trente communes l'ont été longtemps
  it('tout ce que le monde montre a un dessin', () => {
    const nus = new Set<string>(), sans = (quoi: string, id: string, ok: unknown): void => { if (!ok) nus.add(`${quoi} ${id}`); };
    for (const id of ids) {
      const c = monde.carte(id);
      for (const d of c.decors) sans('décor', `${d.id} (${c.zone})`, imageDecor(d.id, c.zone, d.variante));
      for (const m of new Set(c.matieres.flat())) if (m) { const t = matiere(m); sans('sol', m, t && (!t.texture || existsSync(`${sols}/${t.texture}.webp`))); }
    }
    for (const r of D.tout.recoltes) { sans('récolte', r.id, image(r.dessin)); sans('reste', r.metier, image(`reste-${r.metier}`)); }
    for (const m of D.tout.monstres) sans('créature', m.id, image(m.dessin ?? m.id));
    for (const p of D.tout.pnj) if (p.dessin.id) sans('personnage', p.id, image(p.dessin.id));
    for (const s of D.tout.secrets) if (s.signe && !s.couleurs) sans('signe', s.signe, image(s.signe));
    // Une mascotte ou une monture n'a pas d'icône à elle : c'est la bête que l'on montre
    for (const o of D.tout.objets) {
      const b = o.equipement?.mascotte ?? o.equipement?.monture, f = o.icone.forme;
      if (b) sans('bête', b.dessin, image(`k:${b.dessin}`)); else sans('icône', f, [`i:${f}`, `o:${f}`, `h:${f}-avant`].some(image));
    }
    expect([...nus]).toEqual([]);
  });

  it('un artisan qui débute trouve à sa taille en sortant du premier village', () => {
    for (const z of D.tout.zones.filter(q => q.niveaux?.[0] === 1)) {
      const village = z.cartes.find(c => c.role === 'village')!, voisines = Object.values(graphe().noeuds.get(village.id)!.voisines);
      expect(voisines.length, z.id).toBeGreaterThan(0);
      const notes = voisines.flatMap(id => Array.from({ length: 40 }, (_, k) => { const c = compteDe(1); c.monde.temps = 1000 + 977 * k; return monde.groupes(c, id).map(g => monde.difficulte(c, g).note); }).flat());
      expect(notes.filter(n => n === 'mortel').length / notes.length, `${z.id} : part de groupes mortels pour un niveau 1 seul`).toBeLessThan(0.2);
    }
  });
});
