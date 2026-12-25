// Un étal : des articles à acheter, chez un marchand ou au Comptoir. On touche, on règle la quantité, on paie.
import { systeme } from '../../../systeme';
import { jeu } from '../../../noyau/jeu';
import { nombre, somme } from '../../../noyau/textes';
import type { Resultat } from '../../../types/api';
import type { ObjetDef } from '../../../types/contenu';
import type { Artisan } from '../../../types/etat';
import { iconeObjet } from '../../../rendu/icones';
import { h, remplacer, type Enfant } from '../../dom';
import { bouton, boutonRond, filtres, fr, prix, recherche, vide } from '../../composants';
import { ouvrirPanneau, type Contexte } from '../../panneaux';
import { NOMS_GENRES } from './mots';
import { cherche, effetConso, genreObjet } from './objets';
import { aPayer, bourse, choix, compter, dire, parLots, refaire, remplirPied, retexter } from './pieces';
import { enteteObjet, valeursPrevues } from './recette';

export interface Article { def: ObjetDef; prix: number; stock: number | null; raison?: string; /** Écart de prix depuis hier : 0,04 pour + 4 %. */ tendance?: () => number }
type Ordre = 'etal' | 'niveau' | 'prix' | 'nom';
export interface EtatEtal { article: string; n: number; sorte: string; ordre: Ordre; mots: string; montres: number }
export const etalVide = (ordre: Ordre = 'etal'): EtatEtal => ({ article: '', n: 1, sorte: 'tout', ordre, mots: '', montres: 0 });

/** Plus d'articles que cela : on propose de chercher et de trier. */
const LONG = 12, LOT_MAX = 999, POUR_TOI = 'pour-toi';
const SORTES: [string, string][] = [['consommable', 'À manger'], ['equipement', 'Équipement'], ['epice', 'Épices'], ['ressource', 'Ressources'], ['cle', 'Clés'], ['divers', 'Divers']];
const ORDRES: Record<Ordre, string> = { etal: 'Étal', niveau: 'Niveau', prix: 'Prix', nom: 'Nom' };

interface Options { genre: 'boutique' | 'comptoir'; large: boolean; /** Ce qui paie ici, à la place du Blé. */ monnaie?: ObjetDef; acheter: (ref: string, n: number) => Resultat; contexte?: unknown; accueil: string; vide: string }

export function etal(c: Contexte<unknown>, e: EtatEtal, articles: readonly Article[], o: Options): void {
  const a = jeu.artisan, sortes = SORTES.filter(([id]) => articles.some(x => x.def.type === id)), hote = h('div'), cote = h('section.etal-choix', { 'aria-label': 'En main' });
  const pris = () => articles.find(x => x.def.id === e.article), { monnaie } = o, avoir = monnaie ? systeme.compter(a, monnaie.id) : a.ble;
  // Ce qui irait mieux que ce qu'on porte, à portée de bourse : un repère sur l'article, et son propre filtre.
  const mieux = systeme.bonsAchats(a, articles.filter(x => x.stock !== 0 && !x.raison), avoir), genres = [{ id: 'tout', texte: 'Tout' }, ...(mieux.size ? [{ id: POUR_TOI, texte: 'Pour toi' }] : []), ...(sortes.length > 1 ? sortes.map(([id, texte]) => ({ id, texte })) : [])];
  if (!genres.some(g => g.id === e.sorte)) e.sorte = 'tout';
  const changer = (plus: Partial<EtatEtal>) => { Object.assign(e, { montres: 0 }, plus); c.rafraichir(); };

  // Toucher un article ne redessine que ce qui en parle : l'étal peut être long.
  const enMain = () => {
    const x = pris(), max = x ? Math.max(1, Math.min(x.stock ?? LOT_MAX, Math.floor(avoir / x.prix), LOT_MAX)) : 1, raison = !x ? undefined : x.raison ?? (avoir < x.prix ? `Il te manque ${somme(x.prix - avoir, monnaie?.nom)}.` : undefined);
    e.n = Math.min(Math.max(1, e.n), max);
    const texte = () => ['Acheter', aPayer(x!.prix * e.n, monnaie)], payer = x ? bouton(texte(), { genre: 'principal', cle: 'acheter', desactive: !!raison, raison, clic: () => { const n = e.n; if (dire(o.acheter(x.def.id, n), `${n > 1 ? `${nombre(n)} × ` : ''}${x.def.nom} : dans ton sac.`, 'ble')) e.n = 1; } }) : null;
    const agir: Enfant[] = [raison ? h('p.pied__refus', null, fr(raison)) : null, x && !raison && max > 1 ? compter(e.n, max, { cle: 'combien', poser: n => { e.n = n; }, suivre: () => retexter(payer!, texte()), redessiner: enMain }) : null, payer];
    if (o.large) {
      refaire(cote, x ? [h('h3.recette-ouverte__nom', null, fr(x.def.nom)), enteteObjet(x.def, 1, o.contexte), valeursPrevues(a, x.def), x.def.equipement ? h('p.etal-choix__note', null, 'La qualité de son jet se découvre à l’achat.') : null, h('div.recette-ouverte__pied', null, agir)] : vide(o.accueil, 'menu-boutique'));
    } else remplirPied(c, x ? [h('div.pied__objet', null, iconeObjet(x.def, 44), h('span', null, h('strong', null, fr(x.def.nom)), h('small', null, fr(enBref(a, x.def)))), boutonRond('menu-oeil', fr(`Voir la fiche : ${x.def.nom}`), () => { void ouvrirPanneau('fiche-objet', { ref: x.def.id, contexte: o.contexte }); }, { taille: 30, cle: 'fiche' })), agir] : null);
  };
  const toucher = (ref: string) => {
    e.article = e.article === ref ? '' : ref;
    e.n = 1;
    for (const b of hote.querySelectorAll<HTMLElement>('.article')) b.setAttribute('aria-pressed', String(b.dataset.cle === `article-${e.article}`));
    enMain();
    cote.scrollTop = 0;
  };
  const remplir = () => {
    const nom = (x: Article, y: Article) => x.def.nom.localeCompare(y.def.nom, 'fr');
    const vus = articles.filter(x => (e.sorte === 'tout' || (e.sorte === POUR_TOI ? mieux.has(x.def.id) : x.def.type === e.sorte)) && (!e.mots || cherche(`${x.def.nom} ${x.def.equipement ? NOMS_GENRES[x.def.equipement.emplacement].join(' ') : genreObjet(x.def)}`, e.mots)));
    if (e.ordre === 'nom') vus.sort(nom); else if (e.ordre === 'prix') vus.sort((x, y) => x.prix - y.prix || nom(x, y)); else if (e.ordre === 'niveau') vus.sort((x, y) => y.def.niveau - x.def.niveau || nom(x, y));
    // Ce qu'on ne peut pas encore acheter reste visible, au bout de l'étal.
    else vus.sort((x, y) => Number(!!x.raison && avoir >= x.prix) - Number(!!y.raison && avoir >= y.prix));
    const grille = h('div.etal__rayons');
    remplacer(hote, vus.length ? grille : vide(articles.length ? 'Rien ne correspond. Change le filtre ou la recherche.' : o.vide, 'menu-boutique'));
    parLots(c, grille, vus, x => article(x, avoir, monnaie, mieux.has(x.def.id), x.def.id === e.article, () => toucher(x.def.id)), 36);
  };
  const devant = h(`section.etal.etal--${o.genre}`, { 'aria-label': 'Articles' }, h('div.etal__auvent', { 'aria-hidden': 'true' }), h('div.etal__bourse', null, bourse(avoir, monnaie ? `Tes ${somme(2, monnaie.nom).slice(2)}` : undefined, monnaie)),
    h('div.etal__outils', null,
      genres.length > 1 ? filtres(genres, e.sorte, sorte => changer({ sorte })) : null,
      articles.length > LONG ? h('div.outils-liste', null, recherche(e.mots, t => { e.mots = t; e.montres = 0; remplir(); }, 'Chercher'), choix('Trier par', (Object.keys(ORDRES) as Ordre[]).filter(x => x !== 'etal' || o.genre === 'boutique').map(x => [x, ORDRES[x]] as const), e.ordre, ordre => changer({ ordre }), 'ordre')) : null),
    hote);
  c.corps.append(o.large ? h('div.colonnes', null, cote, devant) : devant);
  remplir();
  enMain();
}

function article(x: Article, avoir: number, monnaie: ObjetDef | undefined, mieux: boolean, choisi: boolean, clic: () => void): HTMLElement {
  const { def } = x, ferme = !!x.raison && avoir >= x.prix, t = x.tendance ? Math.round(x.tendance() * 100) : 0;
  return h(`button.article.q--${def.equipement?.qualite ?? 'commun'}${ferme ? '.article--ferme' : ''}`, { type: 'button', 'aria-pressed': String(choisi), data: { cle: `article-${def.id}` }, onclick: clic },
    h('span.article__image', null, iconeObjet(def, 62), h('span.case-objet__niv', { 'aria-label': `niveau ${def.niveau}` }, def.niveau), mieux ? h('span.case-objet__mieux', { 'aria-label': 'mieux que ce que tu portes' }) : null),
    h('span.article__prix', null, prix(x.prix, { trop: avoir < x.prix, monnaie })),
    h('strong', null, fr(def.nom)),
    x.stock !== null || t ? h('small', null, x.stock !== null ? (x.stock ? `reste ${nombre(x.stock)}` : 'épuisé') : null, t ? h(`span.tendance${t > 0 ? '.tendance--haut' : '.tendance--bas'}`, { 'aria-label': `, ${t > 0 ? 'en hausse' : 'en baisse'} de ${Math.abs(t)} % depuis hier` }, `${Math.abs(t)} %`) : null) : null);
}

/** Une ligne pour se décider : son effet, son emplacement, ou à quoi il sert. */
function enBref(a: Artisan, def: ObjetDef): string {
  if (def.equipement) return `${NOMS_GENRES[def.equipement.emplacement][0]} de niveau ${def.niveau}. Son jet se découvre à l’achat.`;
  if (def.epice) return `${systeme.texteEpice(def.epice.carac, def.epice.valeur)} sur un équipement, si l’Assaisonnement réussit.`;
  const l = def.consommable?.effets.map(x => effetConso(x, a, def.id)).filter(Boolean) ?? [];
  return l.length ? `${l.join('. ')}.` : def.texte || genreObjet(def);
}
