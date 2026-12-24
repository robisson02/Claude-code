// Un nouvel artisan, en trois pas : son métier, son allure, son nom. L'aperçu suit chaque choix.
import '../styles/creation.css';
import { D } from '../../donnees';
import { bus, message } from '../../noyau/bus';
import { jeu } from '../../noyau/jeu';
import { chargerArtisans } from '../../rendu/artisan';
import { iconeSort, iconeUi, portraitArtisan } from '../../rendu/icones';
import { systeme } from '../../systeme';
import type { ClasseId, Sexe } from '../../types/commun';
import type { ApparenceArtisan, OptionsJeu } from '../../types/etat';
import { aide } from '../base/bulles';
import { bouton, element, fr, onglets, pastille } from '../composants';
import { h, type Enfant } from '../dom';
import { definirPanneau, fermerPanneau, ouvrirPanneau, panneauExiste, type Contexte } from '../panneaux';
import { allureDuMetier, CHEMISES, CHEVEUX, difficulte, DIFFICULTES, elementsForts, GALONS, nomAuHasard, ORDRE, PEAUX, sortsPhares, TABLIERS, YEUX, type Teinte } from './creation/metiers';

type Pas = 'metier' | 'allure' | 'nom';
interface Brouillon { pas: Pas; classe: ClasseId; apparence: ApparenceArtisan; retouche: boolean; nom: string; rythme: OptionsJeu['rythmeXp'] | null }
const neuf = (): Brouillon => { const sexe: Sexe = Math.random() < .5 ? 'f' : 'h'; return { pas: 'metier', classe: ORDRE[0]!, apparence: allureDuMetier(ORDRE[0]!, sexe), retouche: false, nom: nomAuHasard(sexe, '', Math.random()), rythme: null }; };
/** Gardé si l'on ferme par mégarde ; vidé quand l'artisan est créé. */
let b: Brouillon | null = null;

const PAS: { id: Pas; texte: string }[] = [{ id: 'metier', texte: '1. Métier' }, { id: 'allure', texte: '2. Allure' }, { id: 'nom', texte: '3. Nom' }];
const RYTHMES: { n: OptionsJeu['rythmeXp']; nom: string; texte: string }[] = [
  { n: 1, nom: 'Classique', texte: 'Le grand voyage, à feu doux.' }, { n: 3, nom: 'Rapide', texte: 'On avance sans traîner.' }, { n: 8, nom: 'Découverte', texte: 'Pour tout goûter, vite.' }
];
const ELEMENTS: Record<string, string> = { F: 'Flambée', E: 'Eaudace', T: 'Terroir', S: 'Soufflé', C: 'Éclair' };
const nomDeClasse = (d: Brouillon): string => { const c = D.classe(d.classe); return d.apparence.sexe === 'f' ? c.feminin : c.nom; };

/** Le personnage est au milieu de sa toile : si la colonne du centre est vide, il n'est pas encore peint. */
const peint = (c: HTMLCanvasElement): boolean => c.getContext('2d')!.getImageData(c.width >> 1, 0, 1, c.height).data.some(v => v > 0);

/** L'artisan sur son estrade. Le nouveau dessin se pose sur l'ancien, retiré une fois couvert : rien ne clignote. */
function scene(d: Brouillon, avant: HTMLElement | null, dessus: Enfant): HTMLElement {
  const e = avant ?? h('div.estrade', null, h('span.estrade__lueur'), h('span.estrade__bois'), h('div.estrade__artisan'), h('div.estrade__dessus'));
  const place = e.querySelector('.estrade__artisan')!, ancien = [...place.children], dessin = portraitArtisan({ classe: d.classe, apparence: d.apparence }, 340, { cadrage: 'entier' });
  e.style.setProperty('--metier', D.classe(d.classe).couleur);
  place.append(dessin);
  // L'ancien personnage reste tant que la planche du nouveau est en route (huit secondes au plus).
  let essais = 0;
  const relever = () => { if (dessin.isConnected && !peint(dessin) && essais++ < 130) setTimeout(relever, 60); else ancien.forEach(x => x.remove()); };
  if (ancien.length) setTimeout(relever, 110);
  // Et l'autre moitié de la planche, femme ou homme, arrive d'avance.
  void chargerArtisans([d.classe]);
  e.querySelector('.estrade__dessus')!.replaceChildren(...[dessus].flat(3).filter((x): x is HTMLElement => x instanceof HTMLElement));
  return e;
}

function metier(d: Brouillon, choisir: (c: ClasseId) => void): Enfant {
  const c = D.classe(d.classe), n = difficulte(d.classe), forts = elementsForts(d.classe);
  return [
    h('div.metiers-ruban', { role: 'radiogroup', 'aria-label': 'Métier' }, ORDRE.filter(id => D.tout.classes.some(x => x.id === id)).map(id => h('button.metier-rond', {
      type: 'button', role: 'radio', 'aria-checked': String(id === d.classe), 'aria-label': D.classe(id).nom, tabindex: id === d.classe ? '0' : '-1', data: { cle: `metier-${id}` }, style: { '--metier': D.classe(id).couleur }, onclick: () => choisir(id)
    }, portraitArtisan({ classe: id, apparence: allureDuMetier(id, d.apparence.sexe) }, 46)))),
    h('p.metier__role', null, c.role),
    h('ul.metier__faits', null,
      forts.length ? h('li', null, h('span', null, 'Éléments'), h('b', null, forts.map(e => pastille([element(e, 20), ELEMENTS[e]]))), aide([h('p', null, 'Ses premiers sorts y frappent le plus fort. Plus tard, chaque métier en apprend dans les cinq éléments.')], 'À propos des éléments')) : null,
      h('li', null, h('span', null, 'Difficulté'), h('b.toques', { 'aria-label': `${n} sur 3` }, [1, 2, 3].map(i => h('img', { src: './ressources/ui/toque-or.webp', alt: '', class: i > n ? 'toque--vide' : null }))), h('small', null, DIFFICULTES[n]))),
    h('div.metier__mecanique', null, h('strong', null, fr(c.mecanique.nom)), h('p', null, fr(c.mecanique.texte))),
    h('h3.titre-section', null, h('span', null, 'Trois sorts pour commencer')),
    h('ul.phares', null, sortsPhares(d.classe).map(s => h('li', null, h('button.phare', { type: 'button', data: { cle: `phare-${s.id}` }, onclick: () => { if (panneauExiste('fiche-sort')) void ouvrirPanneau('fiche-sort', { sort: s.id }); } }, iconeSort(s, 50), h('span', null, h('strong', null, fr(s.nom)), h('small', null, fr(s.texte ?? '')))))))
  ];
}

function allure(d: Brouillon, changer: (a: Partial<ApparenceArtisan>) => void): Enfant {
  const { apparence: a } = d, base = allureDuMetier(d.classe, a.sexe), tenue = (i: 0 | 1 | 2, v: string): Partial<ApparenceArtisan> => ({ tenue: a.tenue.map((x, k) => (k === i ? v : x)) as ApparenceArtisan['tenue'] });
  const rangee = (titre: string, liste: readonly Teinte[], valeur: string, duMetier: string, poser: (v: string) => void) => {
    // La teinte du métier reste toujours proposée, même absente de la palette ; celle d'un métier quitté aussi, tant qu'elle est portée.
    const plus = ([[duMetier, 'Couleur du métier'], [valeur, 'Couleur gardée']] as Teinte[]).filter(([v], k, l) => !liste.some(([x]) => x === v) && l.findIndex(([x]) => x === v) === k), tout = [...plus, ...liste];
    return h('div.teintes', { role: 'radiogroup', 'aria-label': titre }, h('span.teintes__titre', null, titre, h('small', null, tout.find(([v]) => v === valeur)![1])), h('div.teintes__liste', null, tout.map(([v, nom]) => h('button.teinte', {
      type: 'button', role: 'radio', 'aria-checked': String(v === valeur), 'aria-label': nom, title: nom, data: { cle: `${titre}-${v}` }, style: { '--teinte': v }, onclick: () => poser(v)
    }, v === valeur ? iconeUi('menu-valider', 22) : null))));
  };
  return [
    h('div.bascule.bascule--creation', { role: 'radiogroup', 'aria-label': 'Femme ou homme' }, ([['f', 'Artisane'], ['h', 'Artisan']] as const).map(([s, nom]) => h('button.bascule__choix', { type: 'button', role: 'radio', 'aria-checked': String(a.sexe === s), data: { cle: `sexe-${s}` }, onclick: () => changer({ sexe: s }) }, h('strong', null, nom)))),
    rangee('Peau', PEAUX, a.peau, base.peau, v => changer({ peau: v })), rangee('Cheveux', CHEVEUX, a.cheveux, base.cheveux, v => changer({ cheveux: v })), rangee('Yeux', YEUX, a.yeux, base.yeux, v => changer({ yeux: v })),
    rangee('Tablier', TABLIERS, a.tenue[0], base.tenue[0], v => changer(tenue(0, v))), rangee('Chemise', CHEMISES, a.tenue[1], base.tenue[1], v => changer(tenue(1, v))), rangee('Galon', GALONS, a.tenue[2], base.tenue[2], v => changer(tenue(2, v)))
  ];
}

function identite(d: Brouillon, rafraichir: () => void): Enfant {
  const rythme = d.rythme ?? jeu.compte.options.rythmeXp, premier = !jeu.compte.artisans.length;
  return [
    h('label.nom-artisan', null, h('span', null, 'Son nom'), h('span.nom-artisan__champ', null,
      h('input', { type: 'text', value: d.nom, maxlength: 20, autocomplete: 'off', autocapitalize: 'words', spellcheck: 'false', enterkeyhint: 'done', data: { cle: 'nom' }, oninput: (e: Event) => { d.nom = (e.target as HTMLInputElement).value; } }),
      bouton('Un autre', { petit: true, genre: 'cuivre', cle: 'nom-hasard', etiquette: 'Proposer un autre nom', clic: () => { d.nom = nomAuHasard(d.apparence.sexe, d.nom, Math.random()); rafraichir(); } }))),
    h('h3.titre-section', null, h('span', null, 'Rythme d’expérience')),
    h('div.rythmes', { role: 'radiogroup', 'aria-label': 'Rythme d’expérience' }, RYTHMES.map(r => h('button.rythme', { type: 'button', role: 'radio', 'aria-checked': String(r.n === rythme), data: { cle: `rythme-${r.n}` }, onclick: () => { d.rythme = r.n; rafraichir(); } },
      h('b', null, `×${r.n}`), h('span', null, h('strong', null, r.nom), h('small', null, r.texte))))),
    h('p.rythmes__note', null, premier ? 'Tu pourras en changer dans les réglages.' : 'Il vaut pour tous tes artisans. Tu peux en changer dans les réglages.')
  ];
}

function finir(d: Brouillon): void {
  const { compte } = jeu, peut = systeme.peutCreerArtisan(compte);
  if (!peut.ok) return message(peut.raison ?? 'Ton compte est complet.', 'refus');
  if (!d.nom.trim()) return message('Donne-lui un nom : c’est écrit sur le tablier.', 'refus');
  const premier = !compte.artisans.length, artisan = systeme.creerArtisan(compte, { nom: d.nom, classe: d.classe, apparence: d.apparence });
  if (d.rythme) systeme.changerOptions(compte, { rythmeXp: d.rythme });
  if (!premier) { const r = systeme.mener(compte, artisan.id); if (!r.ok) message(r.raison ?? '', 'refus'); }
  b = null;
  jeu.changement('creation');
  jeu.sauver();
  if (!fermerPanneau('titre')) fermerPanneau('creation');
  bus.emettre('demande', { quoi: 'jouer' });
}

definirPanneau({
  nom: 'creation', titre: 'Un nouvel artisan', icone: 'menu-artisan', forme: 'ecran', fige: true,
  rendre(c: Contexte<unknown>) {
    const d = (b ??= neuf()), avant = c.etat.scene as HTMLElement | undefined, i = PAS.findIndex(p => p.id === d.pas), aller = (p: Pas) => { d.pas = p; c.rafraichir(); c.corps.scrollTop = 0; c.corps.querySelector('.creation__choix')?.scrollTo(0, 0); };
    const choisir = (classe: ClasseId) => { d.classe = classe; d.apparence = d.retouche ? { ...d.apparence } : allureDuMetier(classe, d.apparence.sexe); c.rafraichir(); };
    const changer = (a: Partial<ApparenceArtisan>) => { Object.assign(d.apparence, a); if (!a.sexe) d.retouche = true; c.rafraichir(); };
    const tourner = (n: number) => choisir(ORDRE[(ORDRE.indexOf(d.classe) + n + ORDRE.length) % ORDRE.length]!);
    const hasard = () => { const un = (l: readonly Teinte[]) => l[Math.floor(Math.random() * l.length)]![0]; changer({ peau: un(PEAUX), cheveux: un(CHEVEUX), yeux: un(YEUX), tenue: [un(TABLIERS), un(CHEMISES), un(GALONS)] }); };
    const fleche = (n: -1 | 1) => h('button.estrade__fleche', { type: 'button', 'aria-label': n < 0 ? 'Métier précédent' : 'Métier suivant', data: { sens: n < 0 ? 'avant' : 'apres', cle: `fleche${n}` }, onclick: () => tourner(n) }, h('img', { src: './ressources/ui/fleche.webp', alt: '' }));
    const plaque = h('div.estrade__plaque', null, h('strong', null, d.pas === 'nom' && d.nom.trim() ? d.nom : nomDeClasse(d)), h('small', null, d.pas === 'nom' ? nomDeClasse(d) : D.classe(d.classe).metier));
    const estrade = scene(d, avant ?? null, [d.pas === 'metier' ? [fleche(-1), fleche(1)] : [], d.pas === 'allure' ? bouton('Au hasard', { petit: true, cle: 'hasard', clic: hasard }) : [], plaque]);
    c.etat.scene = estrade;
    if (!avant) glisser(estrade, n => { if (b?.pas === 'metier') tourner(n); });
    c.bande.append(onglets(PAS, d.pas, aller));
    const choix = h('div.creation__choix', null, d.pas === 'metier' ? metier(d, choisir) : d.pas === 'allure' ? allure(d, changer) : identite(d, c.rafraichir));
    c.corps.append(h('div.creation', { data: { pas: d.pas } }, estrade, choix));
    const choisie = c.corps.querySelector<HTMLElement>('.metier-rond[aria-checked="true"]'), ruban = choisie?.parentElement;
    if (ruban) ruban.scrollLeft = choisie.offsetLeft - ruban.clientWidth / 2 + choisie.offsetWidth / 2;
    if (i > 0) c.pied.append(bouton('Retour', { genre: 'discret', cle: 'retour', clic: () => aller(PAS[i - 1]!.id) }));
    c.pied.append(i < 2 ? bouton(i ? 'Suite' : fr(`Devenir ${nomDeClasse(d).toLowerCase()}`), { genre: 'principal', cle: 'suite', clic: () => aller(PAS[i + 1]!.id) }) : bouton(fr('En cuisine !'), { genre: 'principal', cle: 'finir', clic: () => finir(d) }));
    // Une teinte choisie en bas de la liste ne doit pas la renvoyer en haut. En dernier : le pied change la hauteur de la liste.
    choix.scrollTop = Number(c.etat.y) || 0;
    c.quitter(() => { c.etat.y = choix.scrollTop; });
  }
});

/** Glisser le doigt sur l'estrade : le métier d'à côté. */
function glisser(e: HTMLElement, tourner: (n: -1 | 1) => void): void {
  let x = 0, suivi = -1;
  e.addEventListener('pointerdown', p => { x = p.clientX; suivi = p.pointerId; });
  e.addEventListener('pointerup', p => { const d = p.clientX - x; if (p.pointerId === suivi && Math.abs(d) > 42) tourner(d < 0 ? 1 : -1); suivi = -1; });
}
