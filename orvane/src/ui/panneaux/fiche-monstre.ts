// La fiche complète d'un monstre : à quoi il ressemble, ce qu'il craint, comment il se bat, ce qu'il laisse. Et le plan des boss.
import '../../systeme';
import { D } from '../../donnees';
import { jeu } from '../../noyau/jeu';
import { nombre, pluriel } from '../../noyau/textes';
import { iconeElement, iconeSort, iconeUi } from '../../rendu/icones';
import type { Sort } from '../../combat/interne';
import { compteurDefi } from '../../systeme/fin-de-combat';
import { bouton, pastille, titreSection, vide } from '../composants';
import { h } from '../dom';
import { definirPanneau, ouvrirPanneau } from '../panneaux';
import { chiffres, connue, effetsDuSort, gardes, regleDuSort, vaincus } from './monde/betes';
import { casesObjets, ELEMENTS, estBoss, fr, monstreDe, niveauxDe, nomElement, nomZone, portrait, ruban, scene, tauxConnus, VICTOIRES_TAUX, voirMonstre } from './monde/commun';
import { texteTaux } from './monde/gains';

/** `devant` : on l'a sous les yeux (groupe touché, donjon) ; sa fiche s'ouvre même au premier regard. */
export interface PropsMonstre { monstre: string; niveau?: number; devant?: boolean }

definirPanneau<PropsMonstre>({
  nom: 'fiche-monstre', titre: 'Bestiaire', icone: 'menu-bestiaire', forme: 'feuille',
  rendre(c) {
    const m = monstreDe(c.props.monstre);
    if (!m) { c.corps.append(vide('Cette bête n’est dans aucun livre.', 'menu-bestiaire')); c.pied.append(bouton('Fermer', { genre: 'discret', clic: c.fermer })); return; }
    const boss = estBoss(m) ? m : null, vue = connue(m.id) || !!c.props.devant, n = vaincus(m.id), niveau = Math.max(m.niveaux[0], Math.min(m.niveaux[1], c.props.niveau ?? Math.round((m.niveaux[0] + m.niveaux[1]) / 2)));
    c.titre(vue ? fr(m.nom) : 'Bête inconnue');

    const pose = scene(m.zone, h('div.pose', null, h('span.figure__ombre', { 'aria-hidden': 'true' }), portrait(m.id, 186, { silhouette: !vue })),
      m.rare ? h('span.pose__etoile', { title: 'Rare' }, iconeUi('ui-xp', 40), h('span.lu', null, 'Rare')) : null,
      n ? h('span.pose__battu', null, h('b', null, nombre(n)), h('span', null, n > 1 ? 'battus' : 'battu')) : null,
      vue && m.repliques?.length ? h('q.pose__replique', null, fr(m.repliques[n % m.repliques.length]!)) : null,
      ruban(m.niveaux[0] === 1 && m.niveaux[1] === 200 ? 'Tous niveaux' : `Niveau${m.niveaux[0] === m.niveaux[1] ? '' : 'x'} ${niveauxDe(m.niveaux).replace(/^\D+/, '')}`, !!boss || !!m.rare));
    const ou = m.zone && D.existe('zone', m.zone) ? m.zone : null, pied = () => {
      if (ou) c.pied.append(bouton('Son pays', { genre: 'discret', icone: 'menu-monde', cle: 'pays', clic: () => void ouvrirPanneau('carte', { zone: ou }) }));
      const d = boss ? D.tout.donjons.find(x => x.boss === boss.id) : null;
      c.pied.append(d ? bouton('Son donjon', { genre: 'principal', icone: 'menu-verrou', cle: 'donjon', clic: () => void ouvrirPanneau('donjon', { donjon: d.id }) }) : bouton('Fermer', { genre: 'cuivre', cle: 'fermer', clic: c.fermer }));
    };
    const nature = h('p.bete-nature', null, boss && vue ? pastille(fr(boss.titre), 'non') : m.rare ? pastille('Rare', 'or') : null, pastille(ou ? nomZone(ou) : 'Envoyé par les Enseignes', ''));
    if (!vue) {
      c.corps.append(h('div.deux', null, h('div', null, pose, nature), h('div', null, h('p.bete-texte', null, 'Tu ne l’as encore jamais croisée. On en parle à voix basse, et personne n’est d’accord sur le nombre de dents.'), h('p.note.page__note', null, 'Un premier combat remplira cette page. Quelques victoires de plus, et tu sauras tout de son butin.'))));
      pied(); return;
    }

    // Ce qu'il craint, ce qu'il encaisse
    const tuiles = h('ul.craintes', null, ELEMENTS.map(e => {
      const v = Math.round(m.conservation[e] ?? 0), genre = v < 0 ? 'craint' : v > 0 ? 'tient' : 'normal';
      return h(`li.crainte.crainte--${genre}`, { style: { '--el': `var(--${e})` } }, iconeElement(e, 34), h('span.lu', null, `${nomElement(e)} : `), h('strong', null, v ? `${v < 0 ? '+' : '−'}${Math.abs(v)} %` : 'normal'), h('small', null, nomElement(e)));
    }));
    const k = chiffres(m, niveau), plein = k ? h('dl.fiche-chiffres', null,
      ...([['coeur', nombre(k.victuailles), 'Victuailles'], ['ui-cm', String(k.cm), 'CM'], ['ui-pas', String(k.pas), 'Pas'], ...(k.rayon ? [['ui-rayon', `+${k.rayon}`, 'Rayon']] : [])] as [string, string, string][]).map(([i, v, mot]) => h('div', null, h('dt', null, iconeUi(i, 28), h('span', null, mot)), h('dd', null, v)))) : null;

    // Le plan d'un boss : ses phases, puis les conseils
    const suite = boss ? gardes(boss) : [], plan = boss ? h('section.plan-boss', null, titreSection('Comment il se bat'),
      boss.phases.length ? h('ol.phases', null, boss.phases.map((p, i) => h('li', null, h('span.phases__rang', { 'aria-hidden': 'true' }, i + 1), h('div', null, h('strong', null, fr(p.nom)), h('p', null, fr(p.texte)))))) : null,
      boss.conseils.length ? h('div.conseils', null, h('h4', null, 'Le conseil du chef'), h('ul', null, boss.conseils.map(t => h('li', null, fr(t))))) : null,
      suite.length ? h('div.gardes', null, h('h4', null, 'Il ne vient pas seul'), h('div', null, suite.map(g => h('button', { type: 'button', onclick: () => voirMonstre(g.id) }, portrait(g.id, 54), h('span', null, `${g.n} × ${fr(monstreDe(g.id)?.nom ?? '')}`))))) : null) : null;

    // Ses défis : ceux d'un boss de donjon sont à la porte du donjon ; les autres se lisent ici.
    const libre = boss && !D.tout.donjons.some(d => d.boss === boss.id), tenu = (id: string) => (jeu.compte.compteurs[compteurDefi(m.id, id)] ?? 0) > 0;
    const defis = libre && boss.defis.length ? h('section', null, titreSection('Les défis du chef', h('small.au-niveau', null, `${boss.defis.filter(x => tenu(x.id)).length} sur ${boss.defis.length}`)), h('ul.epreuves', null, boss.defis.map(x =>
      h('li', { class: tenu(x.id) ? 'fait' : '' }, h('span.epreuves__etoile', null, iconeUi('ui-xp', 34)), h('div', null, h('strong', null, fr(x.nom), h('span.lu', null, tenu(x.id) ? ', réussi' : '')), h('p', null, fr(x.texte))))))) : null;

    const sorts = (k?.sorts ?? []) as Sort[], coups = sorts.length ? h('section', null, titreSection('Ses coups', h('small.au-niveau', null, `au niveau ${niveau}`)), h('ul.coups', null, sorts.map(s => h('li', { style: { '--el': `var(--${s.element})` } },
      h('span.coups__icone', null, iconeSort(s, 48)), h('div', null, h('strong', null, fr(s.nom)), h('span.coups__effet', null, effetsDuSort(s)), h('small', null, regleDuSort(s))), h('span.coups__cm', { title: `${s.cm} coups de main` }, h('b', null, s.cm), iconeUi('ui-cm', 20), h('span.lu', null, ' coups de main')))))) : null;

    const connus = tauxConnus(m, n), reste = VICTOIRES_TAUX - n, butin = m.butin.length ? h('section', null, titreSection('Son butin'),
      casesObjets(m.butin.map(b => ({ objet: b.objet, sous: connus ? texteTaux(b.taux) : '?', coin: b.quete ? h('span.coin-quete', { title: 'Pour une quête' }, iconeUi('menu-quetes', 20)) : null })), 54),
      connus ? null : h('p.note', null, m.rare || boss ? 'Une première victoire dévoilera les chances.' : `Encore ${pluriel(reste, 'victoire')} pour connaître les chances.`)) : null;

    c.corps.append(h('div.deux', null,
      h('div', null, pose, nature),
      h('div', null, h('p.bete-texte', null, fr(m.texte)), titreSection('Tes coups lui font', h('small.au-niveau', null, 'selon le goût')), tuiles, plein, plan, defis, coups, butin)));
    pied();
  }
});
