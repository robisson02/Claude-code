// La brigade : qui travaille et dans quel ordre, qui se repose, qui se bat tout seul. On y embauche, on y dit au revoir.
import '../styles/artisan.css';
import { systeme } from '../../systeme';
import { ARTISANS_MAX, BRIGADE_MAX } from '../../systeme/constantes';
import { D } from '../../donnees';
import { jeu } from '../../noyau/jeu';
import { nombre, pluriel } from '../../noyau/textes';
import type { Artisan } from '../../types/etat';
import { iconeUi, portraitArtisan } from '../../rendu/icones';
import { h, type Enfant } from '../dom';
import { bouton, fr, interrupteur, jauge, pastille, titreSection } from '../composants';
import { definirPanneau, ouvrirPanneau, panneauExiste } from '../panneaux';
import { choisir, confirmer } from '../base/boites';
import { nomDeClasse } from './artisan/mots';
import { deuxColonnes, dire, etatDe } from './artisan/pieces';

const RANGS = ['mène la brigade', 'suit en 2e', 'suit en 3e', 'suit en 4e'];
const lieu = (a: Artisan): string | null => (D.existe('carte', a.position.carte) ? D.carte(a.position.carte).carte.nom ?? null : null);

definirPanneau<{ /** L'artisan dont la fiche s'ouvre ; sinon, celui qui mène. */ choisi?: string }>({
  nom: 'brigade', titre: 'Brigade', icone: 'menu-brigade', forme: 'large',
  rendre(c) {
    const { compte } = jeu, membres = systeme.brigade(compte), ids = membres.map(a => a.id), repos = compte.artisans.filter(a => !membres.includes(a)), e = etatDe(c, { choisi: c.props.choisi ?? ids[0]! });
    const a = compte.artisans.find(x => x.id === e.choisi) ?? membres[0]!, rang = membres.indexOf(a), f = a.apparence.sexe === 'f', il = f ? 'elle' : 'il', large = deuxColonnes(c), peut = systeme.peutCreerArtisan(compte);
    e.choisi = a.id;
    const ranger = (l: string[], dit: string) => dire(systeme.definirBrigade(compte, l), dit, 'valider');
    const embaucher = () => { if (!peut.ok) dire(peut); else if (panneauExiste('creation')) void ouvrirPanneau('creation', {}); };
    const appeler = async (): Promise<void> => {
      if (!repos.length) { embaucher(); return; }
      const id = repos.length === 1 ? repos[0]!.id : await choisir('Qui rejoint la brigade ?', repos.map(x => ({ id: x.id, texte: x.nom, detail: `${nomDeClasse(x)}, niveau ${x.niveau}` })), { annuler: 'Personne' });
      const x = repos.find(r => r.id === id);
      if (x) { e.choisi = x.id; ranger([...ids, x.id], `${x.nom} rejoint la brigade.`); }
    };

    // --- Les postes ---
    const poste = (x: Artisan, i: number): HTMLElement => h(`button.poste${i === 0 ? '.poste--chef' : ''}`, { type: 'button', 'aria-pressed': String(x === a), 'aria-label': `${x.nom}, ${nomDeClasse(x)} de niveau ${x.niveau}, ${i < 0 ? 'au repos' : RANGS[i]}${x.aide ? ', aide automatique' : ''}`, data: { cle: `artisan-${x.id}` }, onclick: () => { e.choisi = x.id; c.rafraichir(); } },
      h('span.poste__image', null, portraitArtisan(x, 150, { cadrage: 'entier' })), i === 0 ? h('span.poste__toque', { 'aria-hidden': 'true' }) : i > 0 ? h('span.poste__rang', { 'aria-hidden': 'true' }, i + 1) : null, x.aide ? h('span.poste__aide', { title: 'Aide automatique' }, iconeUi('menu-aide', 20)) : null,
      h('strong', { style: { '--n': String(x.nom.length) } }, x.nom), h('small', null, `niv. ${x.niveau}`));
    const libre = (texte: string, etiquette: string, cle: string, clic: () => void): HTMLElement => h('button.poste.poste--libre', { type: 'button', 'aria-label': etiquette, data: { cle }, onclick: clic }, h('span.poste__image', null, iconeUi('menu-plus', 34)), h('strong', null, texte));
    const deplacer = (vers: number) => { const l = ids.filter(x => x !== a.id); l.splice(vers, 0, a.id); ranger(l, `${a.nom} ${RANGS[vers]}.`); };
    const ordre = h('div.postes__ordre', null, h('span', null, h('strong', null, a.nom), ` ${rang < 0 ? 'se repose' : RANGS[rang]}`), rang >= 0 && membres.length > 1 ? [
      bouton('Avancer', { genre: 'discret', petit: true, cle: 'avancer', desactive: !rang, raison: 'Devant, il n’y a que la route.', clic: () => deplacer(rang - 1) }),
      bouton('Reculer', { genre: 'discret', petit: true, cle: 'reculer', desactive: rang === membres.length - 1, raison: 'Derrière, il n’y a personne.', clic: () => deplacer(rang + 1) })] : null);
    const equipe = h('section', { 'aria-label': 'Les postes' },
      titreSection('Au travail', `${membres.length} sur ${BRIGADE_MAX}`),
      h('div.postes.postes--service', null, membres.map(poste), membres.length < BRIGADE_MAX ? libre('Libre', 'Poste libre : appeler un artisan', 'libre', () => { void appeler(); }) : null), ordre,
      titreSection('Au repos', `${compte.artisans.length} sur ${pluriel(ARTISANS_MAX, 'artisan')}`),
      h('div.postes', null, repos.map(x => poste(x, -1)), peut.ok && panneauExiste('creation') ? libre('Recruter', 'Créer un nouvel artisan', 'creer', embaucher) : null,
        !repos.length && !peut.ok ? h('p.postes__rien', null, 'Tout le monde est au travail.') : null));

    // --- L'artisan choisi ---
    const k = systeme.caracteristiques(a), p = systeme.progresNiveau(a), ou = rang < 0 ? lieu(a) : null;
    const partir = async (): Promise<void> => {
      if (await confirmer(`${a.nom} rend son tablier pour de bon. Ses affaires et ${a.ble ? `ses ${nombre(a.ble)} Blé` : 'ses outils'} iront au garde-manger, mais son niveau et ses métiers seront perdus.`, { titre: `Congédier ${a.nom} ?`, oui: 'Congédier', non: 'Garder', danger: true })) dire(systeme.supprimerArtisan(compte, a.id), `${a.nom} est ${f ? 'partie' : 'parti'} cuisiner ailleurs.`);
    };
    const actions: Enfant[] = [
      rang > 0 ? bouton('Mener', { genre: 'principal', icone: 'menu-artisan', cle: 'mener', etiquette: fr(`${a.nom} mène la brigade`), clic: () => { dire(systeme.mener(compte, a.id), `${a.nom} mène la brigade.`, 'valider'); } }) : null,
      rang < 0 && membres.length < BRIGADE_MAX ? bouton('Dans la brigade', { genre: 'principal', cle: 'prendre', clic: () => { ranger([...ids, a.id], `${a.nom} rejoint la brigade.`); } }) : null,
      rang < 0 ? bouton('Partir seul', { genre: 'cuivre', cle: 'seul', etiquette: fr(`Jouer ${a.nom}, sans la brigade`), clic: () => { dire(systeme.mener(compte, a.id), `${a.nom} reprend la route en solo.`, 'valider'); } }) : null,
      rang >= 0 && membres.length > 1 ? bouton('Au repos', { genre: 'ardoise', cle: 'repos', clic: () => { ranger(ids.filter(x => x !== a.id), `${a.nom} va se reposer.`); } }) : null
    ].filter(Boolean);
    const fiche = h('section.employe', { 'aria-label': a.nom, data: { sujet: a.id } },
      h('header.employe__tete', null, h('span.employe__buste', null, portraitArtisan(a, 74)), h('div', null, h('h3', null, a.nom), h('p', null, `${nomDeClasse(a)} de niveau ${a.niveau}`), a.titre ? pastille(fr(a.titre), 'or') : null)),
      h('dl.employe__jauges', null, h('dt', { title: 'Victuailles' }, iconeUi('coeur', 26), h('span.lu', null, 'Victuailles')), h('dd', null, jauge(Math.min(a.victuailles, k.victuaillesMax), k.victuaillesMax, { genre: 'vie' })), h('dt', { title: 'XP' }, iconeUi('ui-xp', 26), h('span.lu', null, 'XP')), h('dd', null, jauge(p.xp, p.total, { texte: `${Math.floor(p.part * 100)} %` }))),
      ou ? h('p.employe__lieu', null, iconeUi('menu-carte', 24), fr(`T’attend ici : ${ou}`)) : null,
      interrupteur('Aide automatique', !!a.aide, v => systeme.confier(a, v), a.aide ? `En combat, ${il} joue ${f ? 'toute seule' : 'tout seul'}.` : `En combat, c’est toi qui joues pour ${f ? 'elle' : 'lui'}.`),
      large ? h('div.recette-ouverte__pied', null, actions.length ? actions : h('p.pied__note', null, `${f ? 'Elle' : 'Il'} mène la brigade, ${f ? 'seule' : 'seul'} pour le moment.`)) : null,
      compte.artisans.length > 1 ? h('div.actions-fines', null, bouton('Congédier', { genre: 'discret', petit: true, cle: 'congedier', clic: () => { void partir(); } })) : null);
    if (!large && actions.length) c.pied.append(...(actions as Node[]));
    c.corps.append(h('div.colonnes', null, large ? [fiche, equipe] : [equipe, fiche]));
  }
});
