// Une partie en cours pour essayer le HUD d'exploration : un lieu, une heure, une quête, du neuf dans le sac.
import { D } from '../src/donnees';
import { systeme } from '../src/systeme';
import type { Compte } from '../src/types/etat';

export function enBalade(c: Compte, q: URLSearchParams): void {
  const zone = D.zone([q.get('zone') ?? '', 'pres-sales'].find(z => D.existe('zone', z)) ?? D.tout.zones[0]!.id), village = zone.cartes.find(k => k.role === 'village') ?? zone.cartes[0]!, a = c.artisans[0];
  c.monde.temps = 1440 * 3 + Number(q.get('heure') ?? 10) * 60;
  c.monde.cartesVues = zone.cartes.slice(0, 4).map(k => k.id);
  c.artisans.forEach((x, i) => { x.position = { carte: q.get('carte') ?? village.id, case: [6, 6], regard: 'SE' }; x.ble = 12450; x.victuailles = Math.round(systeme.caracteristiques(x).victuaillesMax * (1 - .22 * (i + 1))); });
  if (!a) return;
  // &donjon=1 (deuxième salle) ou &donjon=boss
  const donjon = D.tout.donjons.find(d => d.zone === zone.id) ?? D.tout.donjons[0];
  if (q.has('donjon') && donjon) {
    const n = q.get('donjon') === 'boss' ? donjon.salles.length : Number(q.get('donjon'));
    c.monde.donjonEnCours = { donjon: donjon.id, salle: n, difficulte: 0, debut: 0 } as never;
    for (const x of c.artisans) x.position.carte = (donjon.salles[n]?.carte ?? donjon.sallesBoss).id;
  }
  a.xp += Math.round(systeme.progresNiveau(a).total * .63);
  for (const [ref, n] of [['pain-de-route', 4], ['mie-tendre', 2]] as const) if (D.existe('objet', ref)) systeme.recevoir(c, a, [{ uid: ref, ref, n, nouveau: true }]);
  const quete = D.tout.quetes.find(k => k.zone === zone.id);
  if (!quete || q.has('sansquete')) return;
  const etape = q.has('prete') ? quete.etapes.at(-1)! : quete.etapes[1] ?? quete.etapes[0]!;
  a.quetes[quete.id] = { etat: 'encours', etape: etape.id, compteurs: etape.objectifs.map((_, i) => (q.has('prete') ? 99 : i ? 0 : 4)) };
  systeme.suivreQuete(a, quete.id);
}
