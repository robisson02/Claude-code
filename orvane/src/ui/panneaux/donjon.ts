// La porte d'un donjon : ce qui attend derrière, la clé, le Service du soir et les défis. Et « Entrer ».
import { systeme } from '../../systeme';
import { CONST } from '../../combat/constantes';
import { D } from '../../donnees';
import { jeu } from '../../noyau/jeu';
import { deQui } from '../../noyau/textes';
import { iconeUi } from '../../rendu/icones';
import { SERVICE_DU_SOIR } from '../../systeme/constantes';
import { bleRecu } from '../../systeme/niveaux';
import type { DonjonDef } from '../../types/contenu';
import { confirmer } from '../base/boites';
import { bouton, caseObjet, ligne, pastille, titreSection, vide } from '../composants';
import { h } from '../dom';
import { definirPanneau, ouvrirPanneau } from '../panneaux';
import { ouTrouver } from './artisan/objets';
import { connue } from './monde/betes';
import { decor, demander, fatigue, fr, meneur, monstreDe, nomCarte, portrait, reussi, ruban, scene, voirMonstre, voirObjet } from './monde/commun';
import { cadeaux } from './monde/quete';

/** Les monstres d'une salle pour la brigade du moment, un portrait par espèce. */
function dansLaSalle(d: DonjonDef, i: number, taille: number): { id: string; n: number }[] {
  const g = d.salles[i]!.groupes, l = g[Math.min(taille, g.length) - 1] ?? g[0] ?? [], m = new Map<string, number>();
  for (const id of l) if (monstreDe(id)) m.set(id, (m.get(id) ?? 0) + 1);
  return [...m].map(([id, n]) => ({ id, n }));
}
const pct = (k: number): string => `+${Math.round((k - 1) * 100)} %`;

definirPanneau<{ donjon: string }>({
  nom: 'donjon', titre: 'Le donjon', icone: 'menu-verrou', forme: 'feuille',
  rendre(c) {
    const d = D.existe('donjon', c.props.donjon) ? D.donjon(c.props.donjon) : null;
    if (!d || !meneur()) { c.corps.append(vide(d ? 'Il faut au moins un artisan pour pousser cette porte.' : 'Cette porte est peinte sur le mur. Bien peinte, d’ailleurs.', 'menu-verrou')); c.pied.append(bouton('Fermer', { genre: 'discret', clic: c.fermer })); return; }
    const compte = jeu.compte, moi = jeu.artisan, tous = systeme.brigade(compte), boss = monstreDe(d.boss), fini = compte.monde.donjonsFinis[d.id], fois = fini?.fois ?? 0, battu = fois > 0;
    const v = systeme.visite(compte), enCours = v && v.type !== 'fini' ? v : null, ici = enCours?.donjon.id === d.id ? enCours : null, ailleurs = enCours && !ici ? enCours : null, devant = moi.position.carte === d.porte.carte;
    const ouverte = systeme.difficulteOuverte(compte, d.id), dur = ici ? ici.difficulte : Math.min(ouverte, (c.etat.dur as number | undefined) ?? 0);
    c.titre(fr(d.nom));

    const entree = scene(d.zone, h('div.porte', null, decor('lanterne', 38), h('button.porte__boss', { type: 'button', 'aria-label': battu ? `Fiche du boss : ${boss?.nom ?? ''}` : 'Fiche du boss, encore dans l’ombre', onclick: () => voirMonstre(d.boss, { devant: battu }) }, h('span.figure__ombre'), portrait(d.boss, 168, { silhouette: !battu })), decor('lanterne', 38)),
      battu ? h('span.pose__battu', null, h('b', null, fois), h('span', null, 'fois fini')) : null, ruban(`Niveau ${d.niveau}`, battu));
    entree.classList.add('scene--nuit');

    // Une visite qui attend
    const pouce = ici ? systeme.coupDePouce(compte, { donjon: { id: d.id, salle: ici.salle, difficulte: ici.difficulte } }) : 0;
    const reprise = ici ? h('div.visite', null, h('strong', null, `Visite en cours : ${ici.type === 'boss' ? 'la salle du boss' : `salle ${ici.salle + 1} sur ${ici.total}`}`), h('p', null, ici.dedans ? 'Tu peux aller souffler dehors : tu reviendras ici, sans nouvelle clé.' : 'Tu reprends au même endroit, sans nouvelle clé.'),
      pouce ? h('p', null, h('b', null, fr(`Coup de pouce : après tes essais perdus, ceux d’en face ont ${pouce} % de force en moins.`))) : null,
      bouton('Abandonner la visite', { genre: 'danger', petit: true, cle: 'abandonner', clic: () => void confirmer('La clé est déjà cassée dans la serrure : il en faudra une autre.', { titre: 'Abandonner la visite ?', oui: 'Abandonner', non: 'Continuer', danger: true }).then(oui => { if (oui) { systeme.quitterDonjon(compte); if (ici.dedans) { c.fermer(); demander({ quoi: 'quitter-donjon' }); } } }) }))
      : ailleurs ? h('div.visite', null, h('strong', null, 'Une autre visite est en cours'), h('p', null, 'Finis-la ou abandonne-la avant d’entrer ici.'), bouton(fr(ailleurs.donjon.nom), { petit: true, cle: 'autre', clic: () => void ouvrirPanneau('donjon', { donjon: ailleurs.donjon.id }) })) : null;

    // Les salles, dans l'ordre
    const etape = ici ? ici.salle : -1, salles = h('ol.salles', null, d.salles.map((s, i) => h('li', { class: i < etape ? 'faite' : i === etape ? 'ici' : '' }, h('span.salles__rang', null, i < etape ? iconeUi('menu-valider', 22) : i + 1), h('strong', null, fr(s.carte.nom)),
      h('span.salles__betes', null, dansLaSalle(d, i, tous.length).slice(0, 3).map(({ id, n }) => h('button', { type: 'button', 'aria-label': connue(id) ? `${n} × ${monstreDe(id)!.nom}` : 'Bête inconnue', onclick: () => voirMonstre(id) }, portrait(id, 40, { silhouette: !connue(id) }), n > 1 ? h('b', null, `×${n}`) : null))))),
      h('li.salles__fin', { class: etape === d.salles.length ? 'ici' : '' }, h('span.salles__rang', null, iconeUi('menu-succes', 24)), h('strong', null, fr(d.sallesBoss.nom)), h('span', null, battu ? fr(boss?.nom ?? 'Le boss') : 'Quelqu’un t’attend')));

    // La clé
    const cle = D.existe('objet', d.cle) ? D.objet(d.cle) : null, porteur = cle ? tous.find(a => systeme.compter(a, d.cle) > 0) : undefined, pistes = cle && !porteur ? ouTrouver(compte, moi, d.cle).slice(0, 3) : [];
    const serrure = !cle || ici ? null : h('section', null, titreSection('La clé'), h('div.cle', { class: porteur ? 'cle--la' : '' }, caseObjet(cle, { taille: 58, grise: !porteur, clic: () => voirObjet(d.cle) }),
      h('p', null, h('strong', null, fr(cle.nom)), porteur ? pastille(tous.length > 1 && porteur !== moi ? `Dans le sac ${deQui(porteur.nom)}` : 'Dans ton sac', 'ok') : pastille('Il te la faut pour entrer', 'non'), h('small', null, 'Elle se casse dans la serrure : une clé, une visite.'))),
      pistes.length ? h('div.pistes', null, pistes.map(p => ligne({ icone: p.icone, titre: p.titre, detail: p.detail.replace(/(niveau) (\d+) à (\d)/, '$1\u00a0$2\u00a0à\u00a0$3'), ...(p.panneau ? { clic: () => void ouvrirPanneau(p.panneau!, p.props) } : {}) }))) : null);

    // Le Service du soir
    const S = CONST.SERVICE_DU_SOIR, tuile = (i: number) => {
      const ferme = i > ouverte || (!!ici && i !== dur), fait = battu && i <= (fini?.meilleurDifficulte ?? 0);
      return h('button.service', { type: 'button', role: 'radio', 'aria-checked': String(i === dur), 'aria-disabled': ferme ? 'true' : null, data: { cle: `dur-${i}` }, 'aria-label': `${i ? `Service du soir ${i}` : 'Service du midi'}${ferme ? ', pas encore ouvert' : fait ? ', déjà réussi' : ''}`, onclick: () => { if (!ferme) { c.etat.dur = i; c.rafraichir(); } } },
        h('span.service__lunes', null, i ? Array.from({ length: i }, () => h('i')) : h('i.soleil')), h('strong', null, i ? `Soir ${i}` : 'Midi'), ferme && !ici ? iconeUi('menu-verrou', 24) : fait ? iconeUi('menu-valider', 24) : null);
    };
    const soir = h('section', null, titreSection('Le service'), h('div.services', { role: 'radiogroup', 'aria-label': 'Difficulté' }, Array.from({ length: SERVICE_DU_SOIR.max + 1 }, (_, i) => tuile(i))),
      h('p.service__dit', null, dur ? [`Victuailles des monstres ${pct(S.victuailles[dur]!)}, leurs coups ${pct(S.degats[dur]!)}.`, h('br'), h('b', null, `XP et Blé ${pct(1 + SERVICE_DU_SOIR.gains * dur)}, butin ${pct(1 + SERVICE_DU_SOIR.butin * dur)}.`)]
        : battu ? 'Le donjon comme la première fois. Essaie donc le Service du soir : plus dur, mieux payé.' : 'Finis-le une fois, et le Service du soir s’ouvrira : plus dur, mieux payé.'));

    // Les défis, la première visite
    const defis = boss && 'defis' in boss && boss.defis.length ? h('section', null, titreSection('Les défis du chef', h('small.au-niveau', null, `${fini?.defis.length ?? 0} sur ${boss.defis.length}`)), h('ul.epreuves', null, boss.defis.map(x => {
      const fait = !!fini?.defis.includes(x.id);
      return h('li', { class: fait ? 'fait' : '' }, h('span.epreuves__etoile', null, iconeUi('ui-xp', 34)), h('div', null, h('strong', null, fr(x.nom), h('span.lu', null, fait ? ', réussi' : '')), h('p', null, fr(x.texte))));
    }))) : null;
    // La première victoire se récompense une fois par artisan
    const p = d.premierPassage, recu = !!compte.compteurs[`passage:${d.id}:${moi.id}`], premiere = !recu ? h('section', null, titreSection(tous.length > 1 ? `Première victoire ${deQui(moi.nom)}` : 'Pour ta première victoire'),
      cadeaux({ ...p, ...(p.ble ? { ble: bleRecu(compte, p.ble) } : {}) }), h('p.note', null, 'Et une pièce de la panoplie du boss, c’est promis.')) : null;
    // La recette de famille : une seule fois pour tout le compte
    const r = systeme.recetteDuDonjon(d.id), recette = r && !systeme.recetteTrouvee(compte, r) ? h('section', { data: { famille: '' } }, titreSection('Une recette de famille'), h('p.note', null, moi.niveau >= r.sort.niveau
      ? 'Le boss garde un sort pour tous les métiers. Bats-le, et toute la famille le saura.' : `Le boss garde un sort pour tous les métiers. Il se lit à partir du niveau ${r.sort.niveau}.`)) : null;

    c.corps.append(h('div.deux', null, h('div', null, entree, h('p.bete-texte', null, fr(d.texte))), h('div', null, reprise, ici?.dedans ? null : fatigue(.75), porteur ? null : serrure, h('section', null, titreSection('Le parcours'), salles), porteur ? serrure : null, soir, defis, premiere, recette)));

    if (ici?.dedans) c.pied.append(bouton('Rester', { genre: 'discret', clic: c.fermer }), bouton('Faire une pause', { genre: 'principal', icone: 'ui-pas', cle: 'sortir', clic: () => { if (reussi(systeme.sortirDonjon(compte))) { c.fermer(); demander({ quoi: 'quitter-donjon' }); } } }));
    else if (!devant) c.pied.append(h('p.pied-mot', null, `La porte est ici : ${nomCarte(d.porte.carte)}`), bouton('Y aller', { genre: 'principal', icone: 'menu-monde', cle: 'porte', clic: () => void ouvrirPanneau('carte', { carte: d.porte.carte }) }));
    else c.pied.append(bouton('Pas encore', { genre: 'discret', clic: c.fermer }), bouton(ici ? 'Reprendre' : 'Entrer', { genre: 'principal', icone: 'menu-verrou', cle: 'entrer', clic: () => { if (reussi(systeme.entrerDonjon(compte, d.id, dur))) { c.fermer(); demander({ quoi: 'entrer-donjon', donjon: d.id, difficulte: dur }); } } }));
  }
});
