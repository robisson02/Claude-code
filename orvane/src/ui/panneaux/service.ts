// Le Service sans fin : l'étage à cuisiner, les règles déjà en place, et le choix d'une recette et d'une contrainte entre deux étages.
import { systeme } from '../../systeme';
import { jeu } from '../../noyau/jeu';
import { nombre } from '../../noyau/textes';
import { iconeObjet, iconeUi, portraitArtisan } from '../../rendu/icones';
import { SERVICE_SANS_FIN } from '../../systeme/constantes';
import { gainsDuService, type Regle } from '../../systeme/service';
import { confirmer } from '../base/boites';
import { bouton, jauge, titreSection, vide } from '../composants';
import { h, type Enfant } from '../dom';
import { definirPanneau } from '../panneaux';
import { connue } from './monde/betes';
import { demander, fr, portrait, reussi, voirMonstre } from './monde/commun';

/** Le dessin de chaque règle : une icône de l'interface, ou une forme et ses couleurs. */
const DESSINS: Record<string, string | [forme: string, ...couleurs: string[]]> = {
  'pate-levee': ['pate-crue', '#F3DDB0', '#D9A45C'], 'coup-de-feu': 'el-feu', 'cafe-serre': ['tasse', '#F4EFE2', '#5A3416'], 'bonnes-semelles': 'ui-pas', 'longue-cuillere': 'ui-rayon', 'tour-de-main': 'ui-cm', 'croute-doree': ['pain-rond', '#D9973F', '#F3DDB0'],
  'monstres-copieux': ['jambon', '#D98B7E', '#F3E3D3'], 'monstres-epices': ['piment', '#C8321F', '#5C7F3A'], 'service-rapide': ['clochette', '#E3B550', '#8A5A1E'], 'cuisine-etroite': ['souliers', '#7A4A28', '#D9A45C'], 'sans-pain': 'menu-sac', 'vaisselle-fragile': ['creme-bol', '#F4EFE2', '#5C86A8'], 'cuisson-lente': 'ui-sablier'
};
function dessin(id: string, taille: number): HTMLElement {
  const d = DESSINS[id] ?? 'menu-aide';
  return typeof d === 'string' ? iconeUi(d, taille) : iconeObjet({ icone: { forme: d[0], couleurs: d.slice(1) } }, taille);
}
const pct = (k: number): string => `+${Math.round(k * 100)} %`;
/** Les étages jusqu'au prochain boss. */
function escalier(etage: number, record: number): HTMLElement {
  const bas = Math.floor((etage - 1) / SERVICE_SANS_FIN.boss) * SERVICE_SANS_FIN.boss + 1;
  return h('ol.escalier', { 'aria-label': `Étage ${etage}` }, Array.from({ length: SERVICE_SANS_FIN.boss }, (_, i) => {
    const n = bas + i, boss = n % SERVICE_SANS_FIN.boss === 0;
    return h('li', { class: `${n < etage ? 'faite ' : n === etage ? 'ici ' : ''}${boss ? 'boss' : ''}`, 'aria-current': n === etage ? 'step' : null, style: { '--i': i } }, h('span', null, boss ? iconeUi('menu-succes', 26) : null, h('b', null, n)), n === record ? h('small', null, 'record') : null);
  }));
}
const ticket = (r: Regle, contrainte: boolean): HTMLElement => h('li.ticket', { class: contrainte ? 'ticket--contrainte' : '' }, dessin(r.id, 38), h('div', null, h('strong', null, fr(r.nom), r.fois > 1 ? h('b', null, ` ×${r.fois}`) : null), h('p', null, fr(r.texte))));

definirPanneau({
  nom: 'service', titre: 'Le Service sans fin', icone: 'ui-sablier',
  rendre(c) {
    if (!jeu.charge || !jeu.compte.artisans.length) { c.corps.append(vide('Le premier client attend déjà. Il manque juste quelqu’un en cuisine.', 'ui-sablier')); return; }
    const compte = jeu.compte, v = systeme.serviceSansFin(compte), S = SERVICE_SANS_FIN, etage = v.etage ?? 1, plus = etage - 1, e = c.etat as { recette?: string; contrainte?: string };
    const fiche = (nom: string, valeur: Enfant, plusClair = false) => h('div', { class: plusClair ? 'addition__plus' : '' }, h('dt', null, nom), h('dd', null, valeur));
    const tete = h('div.tour', null, h('p.tour__etage', null, h('span', null, v.etage || !v.meilleurEtage ? 'Étage' : 'Ton record'), h('b', null, v.etage ?? (v.meilleurEtage || 1))), escalier(etage, v.meilleurEtage), h('p.tour__record', null, v.etage && v.meilleurEtage ? `Ton record : étage ${v.meilleurEtage}` : 'Un boss que tu connais, tous les cinq étages'));

    if (!v.etage) {
      c.corps.append(tete, h('ol.regles', null, [
        ['ui-epee', `Des clients de ton niveau, de plus en plus coriaces : ${pct(S.victuailles)} de Victuailles à chaque étage.`], ['menu-sorts', 'Entre deux étages, prends une recette qui t’aide et une contrainte qui te gêne. Tu les gardes jusqu’au bout.'],
        ['coeur', `Tu souffles un peu : ${Math.round(S.repos * 100)} % de tes Victuailles reviennent. À la première défaite, on ferme.`]].map(([i, t]) => h('li', null, iconeUi(i!, 40), h('p', null, fr(t!))))));
      c.pied.append(bouton('Ouvrir la cuisine', { genre: 'principal', large: true, icone: 'ui-epee', cle: 'commencer', clic: () => { if (reussi(systeme.commencerService(compte))) { c.fermer(); demander({ quoi: 'service' }); } } }));
    } else {
      const combat = v.choix ? null : systeme.combatService(compte), clients = new Map<string, number>();
      for (const m of combat?.monstres ?? []) clients.set(m.def.id, (clients.get(m.def.id) ?? 0) + 1);
      const chiffres = h('div.addition', null, h('dl', null, fiche('Victuailles', pct(S.victuailles * plus)), fiche('Leurs coups', pct(S.degats * plus)), fiche('Tes gains', pct(gainsDuService(compte) - 1), true)), h('p', null, 'Par rapport à un combat ordinaire de ton niveau.'));
      const choix = v.choix, rayon = (titre: string, cle: 'recette' | 'contrainte', l: Regle[]) => h('section', null, titreSection(titre), h('div.menus', { role: 'radiogroup', 'aria-label': titre }, l.map(r => h('button.menu', {
        type: 'button', role: 'radio', 'aria-checked': String(e[cle] === r.id), class: `menu--${cle}`, data: { cle: `${cle}-${r.id}` }, onclick: () => { e[cle] = r.id; c.rafraichir(); }
      }, dessin(r.id, 50), h('strong', null, fr(r.nom)), h('span', null, fr(r.texte)), r.fois ? h('small', null, `déjà ${r.fois} fois`) : null))));
      c.corps.append(tete, ...(choix ? [rayon('Une recette, pour t’aider', 'recette', choix.recettes), rayon('Une contrainte, pour corser', 'contrainte', choix.contraintes)] : []),
        ...(clients.size ? [h('section', null, titreSection('Les clients de l’étage'), h('div.clients', null, [...clients].map(([id, n]) => h('button', { type: 'button', 'aria-label': connue(id) ? `${n} × ${combat!.monstres.find(m => m.def.id === id)!.def.nom}` : `${n} × bête inconnue`, onclick: () => voirMonstre(id) }, portrait(id, 74, { silhouette: !connue(id) }), n > 1 ? h('b', null, `×${n}`) : null))))] : []),
        h('section', null, titreSection('Cet étage'), chiffres),
        h('section', null, titreSection('Ta brigade'), h('div.forme', null, systeme.brigade(compte).map(a => { const max = systeme.caracteristiques(a).victuaillesMax; return h('div', null, portraitArtisan(a, 42), h('strong', null, a.nom), jauge(a.victuailles, max, { genre: 'vie', texte: `${nombre(a.victuailles)} / ${nombre(max)}` })); }))),
        ...(v.recettes.length ? [h('section', null, titreSection('Déjà en place'), h('ul.tickets', null, v.recettes.map(r => ticket(r, false)), v.contraintes.map(r => ticket(r, true))))] : []));
      const pret = !choix || (choix.recettes.some(r => r.id === e.recette) && choix.contraintes.some(r => r.id === e.contrainte));
      c.pied.append(bouton('Fermer la cuisine', { genre: 'discret', cle: 'arreter', clic: () => void confirmer(plus ? `Tes étages comptent : ${plus} de faits. La prochaine fois, on repartira du premier.` : 'Tu n’as encore servi aucun étage.', { titre: 'Arrêter le service ?', oui: 'Arrêter', non: 'Continuer', danger: true }).then(oui => { if (oui) reussi(systeme.arreterService(compte)); }) }),
        bouton(pret ? `Servir l’étage ${etage}` : 'À toi de choisir', { genre: pret ? 'principal' : 'ardoise', cle: 'servir', desactive: !pret, raison: 'Prends une recette et une contrainte.', clic: () => {
          if (choix && !reussi(systeme.choisirService(compte, e.recette!, e.contrainte!))) return;
          delete e.recette; delete e.contrainte;
          c.fermer(); demander({ quoi: 'service' });
        } }));
    }
    if (v.palmares.length) c.corps.append(h('section', null, titreSection('Les plus longs services'), h('ol.classement', null, v.palmares.map((p, i) => h('li', { class: i < 3 ? `classement__podium classement__podium--${i + 1}` : '' }, h('span.classement__rang', null, i + 1), h('strong', null, fr(p.artisans.map(a => `${a.nom} (${a.niveau})`).join(', '))), h('b', null, `étage ${p.etage}`))))));
  }
});
