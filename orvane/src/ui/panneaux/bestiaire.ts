// Le bestiaire : un livre, une page par pays. Les bêtes jamais croisées restent en silhouette.
import { systeme } from '../../systeme';
import { jeu } from '../../noyau/jeu';
import { nombre, sansAccents } from '../../noyau/textes';
import { iconeElement, iconeUi } from '../../rendu/icones';
import type { MonstreDef } from '../../types/contenu';
import { bouton, jauge, recherche, vide } from '../composants';
import { h, mouvementReduit } from '../dom';
import { definirPanneau, ouvrirPanneau } from '../panneaux';
import { connue, pagesDuBestiaire, SBIRES, vaincus, type PageBetes } from './monde/betes';
import { faiblesses, fr, imageSol, niveauxDe, nomElement, portrait, ruban, scene, voirMonstre, zoneDeCarte } from './monde/commun';
import { solDe } from './monde/peinture';

/** La carte d'une bête : son portrait, son nom, combien on en a battu, et ce qu'elle craint. */
function vignette(m: MonstreDef): HTMLElement {
  const vue = connue(m.id), n = vaincus(m.id), craint = vue ? faiblesses(m).craint[0] : undefined;
  return h(`button.bete${vue ? '' : '.bete--inconnue'}${m.rare ? '.bete--rare' : ''}`, { type: 'button', data: { cle: `bete-${m.id}` }, 'aria-label': vue ? `${m.nom}${m.rare ? ', rare' : ''}, ${n} battus${craint ? `, craint ${nomElement(craint[0])}` : ''}` : 'Bête inconnue', onclick: () => voirMonstre(m.id) },
    h('span.bete__cadre', null, portrait(m.id, 78, { silhouette: !vue }), craint ? h('span.bete__craint', { title: `Craint ${nomElement(craint[0])}` }, iconeElement(craint[0], 24)) : null, m.rare ? h('span.bete__rare', null, iconeUi('ui-xp', 26)) : null),
    h('strong', null, vue ? fr(m.nom) : '? ? ?'), h('small', null, n ? `${nombre(n)} battu${n > 1 ? 's' : ''}` : vue ? 'jamais battu' : 'à découvrir'));
}

definirPanneau<{ zone?: string }>({
  nom: 'bestiaire', titre: 'Le bestiaire', icone: 'menu-bestiaire', forme: 'plein',
  rendre(c) {
    const pages = pagesDuBestiaire(), e = c.etat as { zone?: string; mot?: string; x?: number }, ici = jeu.charge && jeu.compte.artisans.length ? zoneDeCarte(systeme.carteDehors(jeu.artisan)) : null;
    if (!pages.length) { c.corps.append(vide('Le livre est encore blanc. Les bêtes d’Orvane n’ont pas fini de poser.', 'menu-bestiaire')); return; }
    const p = pages.find(x => x.id === (e.zone ?? c.props.zone ?? ici)) ?? pages[0]!, i = pages.indexOf(p), toutes = pages.flatMap(x => [...x.betes, ...x.boss]), vues = toutes.filter(m => connue(m.id));
    const tourner = (q: PageBetes | undefined) => { if (!q) return; e.zone = q.id; e.mot = ''; c.rafraichir(); c.corps.scrollTop = 0; };

    // En haut : chercher, puis la tranche du livre
    c.bande.append(recherche(e.mot ?? '', t => { e.mot = t; c.rafraichir(); }, 'Chercher une bête'));
    if (e.mot?.trim()) {
      const mot = sansAccents(e.mot.trim()).toLowerCase(), l = vues.filter(m => sansAccents(`${m.nom} ${m.famille}`).toLowerCase().includes(mot));
      c.corps.append(l.length ? h('div.betes', null, l.map(vignette)) : vide('Aucune bête connue ne répond à ce nom. Il faut d’abord en croiser une.', 'menu-bestiaire'));
      return;
    }
    const tranche = h('nav.tranche', { 'aria-label': 'Les pays', onscroll: () => { e.x = tranche.scrollLeft; } }, pages.map(q => h('button', { type: 'button', 'aria-current': q === p ? 'page' : null, 'aria-label': `${q.nom}, ${niveauxDe(q.niveaux)}`, data: { cle: `page-${q.id}` }, onclick: () => tourner(q) },
      h('span', { style: { 'background-image': imageSol(q.id === SBIRES ? 'acier' : solDe(q.id)) }, class: [...q.betes, ...q.boss].some(m => connue(m.id)) ? '' : 'vierge' }, q.id === SBIRES ? iconeUi('ui-epee', 26) : null), h('small', null, q.niveaux ? `${q.niveaux[0]}` : q.id === SBIRES ? 'tous' : '★'))));
    c.bande.append(tranche);
    requestAnimationFrame(() => {
      const a = tranche.querySelector<HTMLElement>('[aria-current]');
      if (!a) return;
      tranche.scrollLeft = e.x ?? 0;
      tranche.scrollTo({ left: a.offsetLeft - (tranche.clientWidth - a.offsetWidth) / 2, behavior: e.x === undefined || mouvementReduit() ? 'instant' : 'smooth' });
    });

    // La page : le boss au milieu, les autres dessous
    const membres = [...p.betes, ...p.boss], su = membres.filter(m => connue(m.id)).length, une = p.boss.length === 1;
    const affiche = p.boss.length ? scene(p.boss[0]!.zone, h('div.vedettes', null, p.boss.map(b => {
      const vue = connue(b.id);
      return h('button.vedette', { type: 'button', data: { cle: `bete-${b.id}` }, 'aria-label': vue ? `${b.nom}, boss` : 'Boss inconnu', onclick: () => voirMonstre(b.id) }, h('span.figure__ombre'), portrait(b.id, une ? 158 : 124, { silhouette: !vue }), une ? null : h('span.vedette__nom', null, vue ? fr(b.nom) : '? ? ?'));
    })), une ? ruban(connue(p.boss[0]!.id) ? fr(p.boss[0]!.nom) : 'Un boss t’attend') : null) : null;
    c.corps.append(h('article.page', null,
      h('header.page__tete', null, h('button', { type: 'button', 'aria-label': 'Page d’avant', 'aria-disabled': i ? null : 'true', data: { cle: 'avant' }, onclick: () => tourner(pages[i - 1]) }, iconeUi('menu-retour', 30)),
        h('div', null, h('h3', null, p.nom), h('p', null, `${niveauxDe(p.niveaux).replace(/^./, m => m.toUpperCase())}, ${su} sur ${membres.length} ${su > 1 ? 'connues' : 'connue'}`)),
        h('button.apres', { type: 'button', 'aria-label': 'Page d’après', 'aria-disabled': i < pages.length - 1 ? null : 'true', data: { cle: 'apres' }, onclick: () => tourner(pages[i + 1]) }, iconeUi('menu-retour', 30, { miroir: true }))),
      affiche, h('div.betes', null, p.betes.map(vignette)),
      p.betes.some(m => connue(m.id)) ? h('p.note.page__note', null, 'La pastille montre l’élément que la bête craint le plus.') : null,
      p.id === SBIRES ? null : h('div.page__pied', null, bouton('Voir ce pays sur la carte', { genre: 'discret', petit: true, icone: 'menu-monde', clic: () => void ouvrirPanneau('carte', { zone: p.id }) }))));
    c.pied.append(h('div.livre', null, jauge(vues.length, toutes.length, { genre: 'quete', texte: `${nombre(vues.length)} bêtes connues sur ${nombre(toutes.length)}` })));

    // Tourner la page au doigt
    let x0 = 0, y0 = 0;
    const bas = (v: PointerEvent) => { x0 = v.clientX; y0 = v.clientY; }, haut = (v: PointerEvent) => { const dx = v.clientX - x0; if (Math.abs(dx) > 70 && Math.abs(dx) > 2.2 * Math.abs(v.clientY - y0)) tourner(pages[i + (dx < 0 ? 1 : -1)]); };
    c.corps.addEventListener('pointerdown', bas); c.corps.addEventListener('pointerup', haut);
    c.quitter(() => { c.corps.removeEventListener('pointerdown', bas); c.corps.removeEventListener('pointerup', haut); });
  }
});
