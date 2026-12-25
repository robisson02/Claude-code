// La fiche d'un groupe de monstres touché sur le terrain : qui, à quel point c'est dur, ce que ça rapporte. Et « Engager ».
import { systeme } from '../../systeme';
import { D } from '../../donnees';
import { jeu } from '../../noyau/jeu';
import { monde } from '../../monde';
import { espaces, nombre } from '../../noyau/textes';
import { iconeElement, iconeObjet, iconeUi } from '../../rendu/icones';
import { CHASSE } from '../../systeme/constantes';
import type { ModuleMonde } from '../../types/api';
import type { EtatGroupe } from '../../types/etat';
import { bouton, jauge, vide } from '../composants';
import { h } from '../dom';
import { definirPanneau } from '../panneaux';
import { casesObjets, demander, faiblesses, fatigue, monstreDe, nomElement, portrait, ruban, scene, tauxConnus, voirMonstre, zoneDeCarte } from './monde/commun';
import { gainsDuGroupe, texteTaux } from './monde/gains';

export interface PropsGroupe { carte: string; groupe: string }
type Note = ReturnType<ModuleMonde['difficulte']>['note'];

const NOTES: Record<Note, { force: number; nom: string; mot: string }> = {
  facile: { force: 1, nom: 'Facile', mot: 'une mise en bouche' },
  equilibre: { force: 2, nom: 'Équilibré', mot: 'un bon plat du jour' },
  rude: { force: 3, nom: 'Rude', mot: 'ça va chauffer' },
  mortel: { force: 4, nom: 'Mortel', mot: 'le plat, c’est toi' }
};

/** Le même groupe, même s'il a grandi ou rétréci avec la brigade depuis que la fiche est ouverte. */
function trouver(p: PropsGroupe): EtatGroupe | null {
  try {
    const l = monde.groupes(jeu.compte, p.carte), debut = p.groupe.split('.').slice(0, 2).join('.');
    return l.find(g => g.uid === p.groupe) ?? l.find(g => g.uid.split('.').slice(0, 2).join('.') === debut) ?? null;
  } catch { return null; }
}
const especes = (g: EtatGroupe): { id: string; n: number }[] => {
  const m = new Map<string, number>();
  for (const x of g.membres) m.set(x.monstre, (m.get(x.monstre) ?? 0) + 1);
  return [...m].map(([id, n]) => ({ id, n }));
};
/** La part des Victuailles à laisser, en mots simples. */
function cout(score: number): string {
  if (score >= 1) return 'Tu y laisserais tout.';
  if (score < .04) return 'Presque rien à y laisser.';
  return `Compte ${Math.round(score * 20) * 5 || 5} % de tes Victuailles.`;
}

definirPanneau<PropsGroupe>({
  nom: 'fiche-groupe', titre: 'Au menu', icone: 'ui-epee', forme: 'feuille',
  rendre(c) {
    const g = jeu.charge ? trouver(c.props) : null;
    if (!g) {
      c.corps.append(vide('Ce groupe est déjà parti. Il reviendra : ils reviennent toujours.', 'menu-oeil'));
      c.pied.append(bouton('Fermer', { genre: 'discret', clic: c.fermer }));
      return;
    }
    const compte = jeu.compte, moi = jeu.artisan, tous = systeme.brigade(compte), nb = g.membres.length, l = especes(g), premier = monstreDe(l[0]!.id);
    c.titre(nb === 1 ? premier?.nom ?? 'Un monstre' : l.length === 1 ? `${nb} × ${premier?.nom}` : `${nb} monstres au menu`);

    // Qui est là : comme sur une photo de groupe, ceux du fond d'abord
    const fond = nb > 4 ? Math.floor(nb / 2) : 0, taille = fond ? (nb > 6 ? 72 : 80) : [0, 132, 118, 104, 84][nb]!;
    const figure = (m: EtatGroupe['membres'][number], i: number) => {
      const d = monstreDe(m.monstre);
      return h('button.figure', { type: 'button', 'aria-label': `${d?.nom ?? 'Monstre'}, niveau ${m.niveau}${d?.rare ? ', rare' : ''} : voir sa fiche`, onclick: () => voirMonstre(m.monstre, { niveau: m.niveau, devant: true }), data: { cle: `membre-${i}` } },
        h('span.figure__ombre', { 'aria-hidden': 'true' }), portrait(m.monstre, taille, { miroir: i % 2 === 1 }), d?.rare ? h('span.figure__rare', null, iconeUi('ui-xp', 30)) : null, nb > 1 ? h('span.figure__niveau', null, m.niveau) : null);
    };
    const rang = g.membres.map(figure), decor = scene(premier?.zone ?? zoneDeCarte(c.props.carte),
      h('div.figures', null, fond ? h('div.figures__rang.figures__rang--fond', null, rang.slice(nb - fond)) : null, h('div.figures__rang', null, rang.slice(0, nb - fond))),
      ruban(nb === 1 ? `Niveau ${g.membres[0]!.niveau}` : `Niveau total ${g.membres.reduce((s, m) => s + m.niveau, 0)}`, g.rare));
    const qui = h('ul.especes', null, l.map(({ id, n }) => {
      const d = monstreDe(id), f = d ? faiblesses(d).craint.slice(0, 2) : [];
      return h('li', null, h('strong', null, d?.nom ?? 'Monstre inconnu', n > 1 ? h('b', null, ` × ${n}`) : null), h('i', { 'aria-hidden': 'true' }),
        h('span', null, f.length ? ['craint ', f.map(([e]) => h('span', { title: nomElement(e) }, iconeElement(e, 22), h('span.lu', null, nomElement(e))))] : 'ne craint rien'));
    }));

    // À quel point c'est dur
    const { note, score } = monde.difficulte(compte, g), N = NOTES[note];
    const dur = h(`div.difficulte.difficulte--${note}`, null,
      h('span.piments', { role: 'img', 'aria-label': `Difficulté : ${N.force} piment${N.force > 1 ? 's' : ''} sur 4` }, [1, 2, 3, 4].map(i => h(`span${i > N.force ? '.eteint' : ''}`, null, iconeObjet({ icone: { forme: 'piment', couleurs: ['#D42A1C', '#4C7A34'] } }, 34)))),
      h('p', null, h('strong', null, N.nom), h('span', null, espaces(N.mot)), h('small', null, espaces(cout(score)))));
    const soin = fatigue(Math.max(.5, Math.min(.9, score)));

    // Ce que ça rapporte
    const gains = gainsDuGroupe(compte, moi, g, c.props.carte), connu = (ids: string[]) => ids.some(id => { const d = monstreDe(id); return !!d && tauxConnus(d, compte.bestiaire[id]?.vaincus ?? 0); });
    const cachee = gains.butin.some(b => !connu(b.de));
    const rapport = h('div.chiffres', null,
      h('dl', null,
        h('div', null, h('dt', null, iconeUi('ui-xp', 30), h('span', null, 'XP')), h('dd', null, nombre(gains.xp))),
        h('div', null, h('dt', null, iconeUi('ui-ble', 30), h('span', null, 'Blé')), h('dd', null, nombre(gains.ble))),
        gains.prime ? h('div.chiffres__plus', null, h('dt', null, iconeUi('ui-ble', 30), h('span', null, 'Prime')), h('dd', null, `+${nombre(gains.prime)}`)) : null,
        gains.tresses ? h('div.chiffres__plus', null, h('dt', null, iconeObjet(D.objet(CHASSE.monnaie), 30), h('span', null, 'Tresses')), h('dd', null, nombre(gains.tresses))) : gains.prime ? null : h('div', { class: gains.arrivage ? 'chiffres__plus' : '' }, h('dt', null, iconeUi('ui-sablier', 30), h('span', null, 'Arrivage')), h('dd', null, `+${gains.arrivage} %`))),
      h('p', null, espaces(`${tous.length > 1 ? `Pour ${moi.nom}. ` : ''}${gains.prime ? 'Cette tête-là est mise à prix.' : gains.tresses ? 'La piste s’arrête ici, et la malle le sait.' : gains.arrivage >= 100 ? 'C’est le meilleur moment : il n’attendra pas mieux.' : 'Plus un groupe attend, plus il rapporte.'}`)));
    const butin = gains.butin.length ? h('section.butin', null, h('h3.titre-section', null, h('span', null, 'Butin possible')),
      casesObjets(gains.butin.map(b => ({ objet: b.objet, sous: connu(b.de) ? texteTaux(b.chance) : '?', coin: b.quete ? h('span.coin-quete', { title: 'Pour une quête' }, iconeUi('menu-quetes', 20), h('span.lu', null, 'pour une quête')) : null })), 54),
      cachee ? h('p.note', null, espaces('Les « ? » se dévoilent en battant ces monstres plusieurs fois.')) : null) : null;

    c.corps.append(h('div.deux', null, h('div', null, decor, qui), h('div', null, dur, soin, rapport, butin)));
    c.pied.append(
      bouton('Laisser passer', { genre: 'discret', clic: c.fermer, cle: 'laisser' }),
      bouton('Engager', { genre: 'principal', icone: 'ui-epee', cle: 'engager', clic: () => { c.fermer(); demander({ quoi: 'engager', groupe: g.uid }); } }));
  }
});
