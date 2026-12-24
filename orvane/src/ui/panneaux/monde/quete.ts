// Ce que plusieurs panneaux montrent d'une quête : où aller, qui la donne, ses objectifs, ce qu'elle rapporte.
import { systeme } from '../../../systeme';
import { D } from '../../../donnees';
import { jeu } from '../../../noyau/jeu';
import { nombre } from '../../../noyau/textes';
import { iconeObjet, iconeUi } from '../../../rendu/icones';
import { bleRecu, xpRecue } from '../../../systeme/niveaux';
import { pnjDeFin } from '../../../systeme/quetes';
import { villageDe } from '../../../systeme/voyage';
import type { ObjectifDef, QueteDef } from '../../../types/contenu';
import type { Artisan } from '../../../types/etat';
import { pastille } from '../../composants';
import { h } from '../../dom';
import { casesObjets, fr, portrait } from './commun';

export const GENRES: Record<QueteDef['type'], { nom: string; icone: string }> = {
  principale: { nom: 'L’histoire', icone: 'menu-monde' }, didacticiel: { nom: 'Premiers pas', icone: 'menu-aide' }, secondaire: { nom: 'Coup de main', icone: 'ui-cm' },
  classe: { nom: 'De classe', icone: 'menu-artisan' }, metier: { nom: 'De métier', icone: 'menu-metiers' }, jour: { nom: 'Du jour', icone: 'menu-calendrier' }
};
export const dernierPas = (artisan: Artisan, id: string): boolean => { const p = systeme.progression(artisan, id); return !!p && p.derniere && p.complete; };

const cartePnj = (id: string | undefined): string | null => (id && D.existe('pnj', id) ? D.pnj(id).carte : null);
const carteMonstre = (zone: string | null): string | null => (zone && D.existe('zone', zone) ? D.zone(zone).cartes.find(c => c.role === 'sauvage')?.id ?? null : null);
/** La carte où mène un objectif, quand il y en a une. */
function lieuObjectif(o: ObjectifDef, q: QueteDef, artisan: Artisan): string | null {
  switch (o.type) {
    case 'parler': return cartePnj(o.pnj);
    case 'visiter': return o.carte;
    case 'rapporter': {
      if (systeme.compter(artisan, o.objet) >= o.n) return cartePnj(o.a ?? q.donneur);
      return carteMonstre(D.tout.monstres.find(m => m.zone && m.butin.some(b => b.objet === o.objet))?.zone ?? q.zone);
    }
    case 'tuer': return carteMonstre((o.monstre && D.existe('monstre', o.monstre) ? D.monstre(o.monstre).zone : null) ?? q.zone);
    case 'vaincre-groupe': return carteMonstre(q.zone);
    case 'vaincre-boss': return D.tout.donjons.find(d => d.boss === o.boss)?.porte.carte ?? null;
    case 'donjon': return D.existe('donjon', o.donjon) ? D.donjon(o.donjon).porte.carte : null;
    case 'ville': return o.geste === 'concours' && D.existe('carte', 'grand-etal.arene') ? 'grand-etal.arene' : null;
    case 'recolter': return carteMonstre(D.tout.zones.find(z => z.recoltes.some(r => r.ressource === o.ressource))?.id ?? q.zone);
    default: return null;
  }
}
/** Là où il faut aller pour avancer : le premier objectif pas encore fait, sinon celui à qui la rendre. */
export function lieuDeQuete(artisan: Artisan, q: QueteDef): string | null {
  const p = systeme.progression(artisan, q.id);
  if (!p) return cartePnj(q.donneur);
  if (p.derniere && p.complete) return cartePnj(pnjDeFin(q)[0]) ?? cartePnj(q.donneur);
  for (const o of p.objectifs) if (o.fait < o.total) { const l = lieuObjectif(o.def, q, artisan); if (l) return l; }
  return q.zone ? villageDe(q.zone) : cartePnj(q.donneur);
}

function iconeObjectif(o: ObjectifDef, taille: number): HTMLElement {
  const objet = (id: string | undefined) => (id && D.existe('objet', id) ? iconeObjet(D.objet(id), taille) : null);
  switch (o.type) {
    case 'tuer': return o.monstre ? portrait(o.monstre, taille) : iconeUi('ui-epee', taille);
    case 'vaincre-boss': return portrait(o.boss, taille);
    case 'rapporter': return objet(o.objet) ?? iconeUi('menu-sac', taille);
    case 'recolter': return objet(D.tout.recoltes.find(r => r.id === o.ressource)?.objet) ?? iconeUi('menu-metiers', taille);
    case 'fabriquer': return objet(o.objet) ?? iconeUi('menu-metiers', taille);
    case 'equiper': return objet(o.objet) ?? iconeUi('menu-artisan', taille);
    case 'ville': return iconeUi(o.geste === 'concours' ? 'ui-epee' : 'ui-ble', taille);
    default: return iconeUi(({ parler: 'menu-messages', visiter: 'menu-carte', donjon: 'menu-verrou', voyager: 'ui-pas', niveau: 'ui-xp', commande: 'menu-valider', 'vaincre-groupe': 'ui-epee' } as Record<string, string>)[o.type] ?? 'menu-quetes', taille);
  }
}
/** Les objectifs de l'étape en cours, avec leurs compteurs. */
export function objectifs(artisan: Artisan, q: QueteDef): HTMLElement | null {
  const p = systeme.progression(artisan, q.id);
  return p && h('ul.objectifs', null, p.objectifs.map(o => {
    const fait = o.fait >= o.total, court = o.total <= 1;
    return h(`li${fait ? '.fait' : ''}`, null, h('span.objectifs__icone', null, iconeObjectif(o.def, 38), fait ? h('span.objectifs__coche', null, iconeUi('menu-valider', 24)) : null),
      h('span.objectifs__texte', null, fr(o.texte), court ? null : h('span.objectifs__barre', { 'aria-hidden': 'true' }, h('span', { style: { width: `${(100 * o.fait) / o.total}%` } }))),
      court ? (fait ? h('b', null, 'fait') : null) : h('b', null, `${nombre(o.fait)} / ${nombre(o.total)}`));
  }));
}
/** Ce qu'on reçoit à la fin : XP, Blé, objets, objet au choix, titre, Fève. */
export const recompenses = (q: QueteDef): HTMLElement => cadeaux({ ...q.recompenses, ...(q.recompenses.xp ? { xp: xpRecue(jeu.compte, q.recompenses.xp) } : {}), ...(q.recompenses.ble ? { ble: bleRecu(jeu.compte, q.recompenses.ble) } : {}) });
/** XP, Blé, objets et titre, tels qu'on les recevra. */
export function cadeaux(r: QueteDef['recompenses']): HTMLElement {
  const choix = r.choix ?? [], simples = [...(r.objets ?? []), ...(choix.length === 1 ? choix : []), ...(r.feve ? [{ objet: r.feve, n: 1 }] : [])];
  return h('div.recompenses', null,
    h('div.recompenses__nombres', null, r.xp ? h('span', null, iconeUi('ui-xp', 26), h('b', null, nombre(r.xp)), ' XP') : null, r.ble ? h('span', null, iconeUi('ui-ble', 26), h('b', null, nombre(r.ble)), ' Blé') : null,
      r.titre ? pastille(fr(`Titre : ${r.titre}`), 'or') : null),
    simples.length ? casesObjets(simples, 50) : null,
    choix.length > 1 ? h('div', null, h('p.note', null, 'Un de ces objets, au choix :'), casesObjets(choix, 50)) : null);
}
