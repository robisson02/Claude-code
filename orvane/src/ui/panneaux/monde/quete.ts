// Ce que plusieurs panneaux montrent d'une quête : où aller, qui la donne, ses objectifs, ce qu'elle rapporte.
import { systeme } from '../../../systeme';
import { D } from '../../../donnees';
import { monde } from '../../../monde';
import { jeu } from '../../../noyau/jeu';
import { nombre } from '../../../noyau/textes';
import { iconeObjet, iconeUi } from '../../../rendu/icones';
import { bleRecu, xpRecue } from '../../../systeme/niveaux';
import type { ObjectifDef, QueteDef } from '../../../types/contenu';
import type { Artisan } from '../../../types/etat';
import { pastille } from '../../composants';
import { h } from '../../dom';
import { casesObjets, fr, portrait } from './commun';

export const GENRES: Record<QueteDef['type'], { nom: string; icone: string }> = {
  principale: { nom: 'L’histoire', icone: 'menu-monde' }, didacticiel: { nom: 'Premiers pas', icone: 'menu-aide' }, secondaire: { nom: 'Coup de main', icone: 'ui-cm' },
  classe: { nom: 'De classe', icone: 'menu-artisan' }, metier: { nom: 'De métier', icone: 'menu-metiers' }, jour: { nom: 'Du jour', icone: 'menu-calendrier' }
};
export const dernierPas = (artisan: Artisan, id: string): boolean => systeme.quetesARendre(artisan).some(q => q.id === id);

/** Là où il faut aller pour avancer : ici si cela s'y trouve, sinon au plus près, comme la boussole. */
export function lieuDeQuete(artisan: Artisan, q: QueteDef): string | null {
  const cartes = systeme.ciblesDeQuete(artisan, q.id).flatMap(c => c.cartes), ici = artisan.position.carte;
  return cartes.includes(ici) ? ici : monde.route(jeu.compte, ici, cartes)?.but ?? cartes[0] ?? null;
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
    default: return iconeUi(({ parler: 'menu-messages', visiter: 'menu-carte', donjon: 'menu-verrou', voyager: 'ui-pas', niveau: 'ui-xp', commande: 'menu-valider', 'vaincre-groupe': 'ui-epee', duel: 'ui-epee', geste: 'menu-sorts' } as Record<string, string>)[o.type] ?? 'menu-quetes', taille);
  }
}
/** Les objectifs de l'étape en cours, avec leurs compteurs. */
export function objectifs(artisan: Artisan, q: QueteDef): HTMLElement | null {
  const p = systeme.progression(artisan, q.id);
  return p && h('ul.objectifs', null, p.objectifs.map(o => {
    // Dans le sac, ce n'est pas encore donné
    const fait = o.fait >= o.total && !o.aDonner, court = o.total <= 1;
    return h(`li${fait ? '.fait' : ''}`, null, h('span.objectifs__icone', null, iconeObjectif(o.def, 38), fait ? h('span.objectifs__coche', null, iconeUi('menu-valider', 24)) : null),
      h('span.objectifs__texte', null, fr(o.texte), court ? null : h('span.objectifs__barre', { 'aria-hidden': 'true' }, h('span', { style: { width: `${(100 * o.fait) / o.total}%` } }))),
      o.aDonner ? h('b', null, 'à remettre') : court ? (fait ? h('b', null, 'fait') : null) : h('b', null, `${nombre(o.fait)} / ${nombre(o.total)}`));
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
