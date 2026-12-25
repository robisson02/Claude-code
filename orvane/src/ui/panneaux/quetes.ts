// Le carnet de quêtes : l'histoire principale chapitre par chapitre, les bons en cours, ceux qui attendent, ceux qui sont faits.
import { systeme } from '../../systeme';
import { D } from '../../donnees';
import { jeu } from '../../noyau/jeu';
import { coordonnees, nombre } from '../../noyau/textes';
import { iconeUi } from '../../rendu/icones';
import { nomPnj, pnjDeFin } from '../../systeme/quetes';
import type { QueteDef } from '../../types/contenu';
import type { Artisan, Compte } from '../../types/etat';
import ordre from '../../../donnees/communs/zones-ordre.json';
import { bouton, jauge, ligne, onglets, pastille, titreSection, vide } from '../composants';
import { h, type Enfant } from '../dom';
import { definirPanneau, ouvrirPanneau, type Contexte } from '../panneaux';
import { fr, niveauxDe, nomCarte, nomZone, portrait, reussi, zoneDeCarte } from './monde/commun';
import { dernierPas, GENRES, lieuDeQuete, objectifs, recompenses } from './monde/quete';
import { monde } from '../../monde';

type Onglet = 'encours' | 'histoire' | 'proposees' | 'faites';
type C = Contexte<{ quete?: string; onglet?: Onglet }>;

const ou = (carte: string): string => { try { return coordonnees(monde.coordonnees(carte)); } catch { return ''; } };
const adresse = (carte: string | null): string => {
  if (!carte) return 'quelque part en Orvane';
  const z = zoneDeCarte(carte), c = ou(carte);
  return `${nomCarte(carte)}${c ? ` ${c}` : ''}${z ? `, ${nomZone(z)}` : ''}`;
};
const voirLieu = (carte: string | null): void => { if (carte) void ouvrirPanneau('carte', { carte }); };

definirPanneau<{ quete?: string; onglet?: Onglet }>({
  nom: 'quetes', titre: 'Le carnet de quêtes', icone: 'menu-quetes',
  rendre(c) {
    if (!jeu.charge || !jeu.compte.artisans.length) { c.corps.append(vide('Il faut d’abord un artisan.', 'menu-artisan')); return; }
    const compte = jeu.compte, moi = jeu.artisan, encours = systeme.quetesEnCours(moi), proposees = systeme.quetesProposees(compte, moi), faites = D.tout.quetes.filter(q => moi.quetes[q.id]?.etat === 'faite');
    const actif = (c.etat.onglet as Onglet | undefined) ?? c.props.onglet ?? (encours.length || c.props.quete || systeme.chasse(jeu.compte) || systeme.primeSuivie(jeu.compte) ? 'encours' : proposees.length ? 'proposees' : 'histoire');
    c.bande.append(onglets<Onglet>([
      { id: 'encours', texte: 'En cours', badge: encours.length || null }, { id: 'histoire', texte: 'L’histoire' }, { id: 'proposees', texte: 'À prendre' }, { id: 'faites', texte: 'Faites' }
    ], actif, o => { c.etat.onglet = o; c.rafraichir(); c.corps.scrollTop = 0; }));
    if (actif === 'encours') enCours(c, moi, encours);
    else if (actif === 'histoire') histoire(c, compte, moi);
    else if (actif === 'proposees') aPrendre(c, moi, proposees);
    else dejaFaites(c, moi, faites);
  }
});

// --- En cours : des bons de commande pincés sur le rail -----------------------------------------------------------------

function enCours(c: C, moi: Artisan, liste: QueteDef[]): void {
  const piste = systeme.chasse(jeu.compte), i = systeme.indice(jeu.compte);
  if (piste) c.corps.append(ligne({ icone: portrait('malle-honnete', 40), titre: 'Chasse aux Tresses d’or', detail: `${i ? `Indice ${i.trouves + 1} sur ${i.total}` : 'La malle t’attend'}${piste.suivie ? ', la boussole suit la piste' : ''}`, cle: 'chasse', clic: () => void ouvrirPanneau('chasse') }));
  const avis = systeme.primeSuivie(jeu.compte);
  if (avis) c.corps.append(ligne({ icone: portrait(avis.monstre, 40), titre: `Mise à prix : ${D.monstre(avis.monstre).nom}`, detail: 'La boussole y mène', cle: 'primes', clic: () => void ouvrirPanneau('primes') }));
  if (!liste.length) { c.corps.append(vide('Aucun bon en attente. Va parler aux habitants : ils ont toujours besoin d’un coup de main.', 'menu-messages')); return; }
  const ouvert = (c.etat.ouvert as string | null | undefined) === undefined ? c.props.quete ?? liste[0]!.id : c.etat.ouvert as string | null;
  c.corps.append(h('div.rail', null, liste.map(q => bon(c, moi, q, q.id === ouvert))));
}

function bon(c: C, moi: Artisan, q: QueteDef, ouvert: boolean): HTMLElement {
  const p = systeme.progression(moi, q.id)!, suivie = systeme.queteMontree(jeu.compte, moi) === q.id, rendre = dernierPas(moi, q.id), g = GENRES[q.type], rang = q.etapes.indexOf(p.etape) + 1, lieu = lieuDeQuete(moi, q);
  const faits = p.objectifs.reduce((s, o) => s + o.fait / Math.max(1, o.total), 0), tete = h('button.bon__tete', { type: 'button', 'aria-expanded': String(ouvert), data: { cle: `bon-${q.id}` }, onclick: () => { c.etat.ouvert = ouvert ? null : q.id; c.rafraichir(); } },
    iconeUi(g.icone, 40), h('span', null, h('strong', null, fr(q.nom)), h('small', null, `${g.nom}, niveau ${q.niveau}${q.zone ? `, ${nomZone(q.zone)}` : ''}`)),
    rendre ? pastille('À rendre', 'ok') : suivie ? pastille('Suivie', 'or') : null);
  if (!ouvert) return h(`article.bon${suivie ? '.bon--suivi' : ''}`, null, tete, h('div.bon__trait', { 'aria-hidden': 'true' }, h('span', { style: { width: `${Math.round((100 * (rang - 1 + faits / Math.max(1, p.objectifs.length))) / q.etapes.length)}%` } })));
  const abandon = c.etat.abandon === q.id;
  return h(`article.bon.bon--ouvert${suivie ? '.bon--suivi' : ''}`, null, tete,
    h('p.bon__etape', null, h('span', null, `Étape ${rang} sur ${q.etapes.length}`), fr(p.etape.texte)),
    rendre ? h('p.bon__rendre', null, iconeUi('menu-valider', 28), h('span', null, `C’est fait ! Retourne voir ${fr(nomPnj(pnjDeFin(q)[0] ?? q.donneur))}.`)) : objectifs(moi, q),
    h('dl.bon__infos', null, info('Donnée par', D.existe('pnj', q.donneur) ? qui(q.donneur) : 'quelqu’un'), info('Prochain lieu', adresse(lieu))),
    h('h4', null, 'À la clé'), recompenses(q),
    abandon ? h('div.bon__abandon', { role: 'alert' }, h('p', null, fr('Abandonner ce bon ? Ce qui est déjà fait sera perdu.')), h('div.boutons', null, bouton('Je continue', { genre: 'cuivre', petit: true, cle: 'garder', clic: () => { c.etat.abandon = null; c.rafraichir(); } }),
      bouton('Abandonner', { genre: 'danger', petit: true, cle: 'oui-abandon', clic: () => { c.etat.abandon = null; reussi(systeme.abandonnerQuete(moi, q.id)); c.rafraichir(); } })))
      : h('div.boutons', null,
        bouton(suivie ? 'Ne plus suivre' : 'Suivre', { genre: suivie ? 'discret' : 'principal', petit: true, icone: 'menu-oeil', cle: `suivre-${q.id}`, clic: () => { reussi(systeme.suivreQuete(moi, suivie ? null : q.id)); } }),
        lieu ? bouton('Voir sur la carte', { petit: true, icone: 'menu-carte', cle: `lieu-${q.id}`, clic: () => voirLieu(lieu) }) : null,
        q.type === 'principale' || q.type === 'didacticiel' ? null : bouton('Abandonner', { genre: 'discret', petit: true, cle: `abandon-${q.id}`, clic: () => { c.etat.abandon = q.id; c.rafraichir(); } })));
}
const info = (quoi: string, valeur: Enfant): HTMLElement => h('div', null, h('dt', null, quoi), h('dd', null, valeur));
function qui(id: string): string { const p = D.pnj(id); return fr(`${p.nom}${p.titre ? `, ${p.titre}` : ''}`); }

// --- L'histoire : les étals à reconquérir, l'un après l'autre -------------------------------------------------------------

function histoire(c: C, compte: Compte, moi: Artisan): void {
  const toutes = D.tout.quetes.filter(q => q.type === 'principale' || q.type === 'didacticiel'), recits = ordre.filter(z => z.boss.length), liberees = recits.filter(z => compte.monde.zonesLiberees[z.id]).length, total = recits.length;   // un pays sans Enseigne n'a pas de chapitre
  const etat = (id: string): { quetes: QueteDef[]; fini: boolean; encours: QueteDef | null } => {
    // Les premiers pas d'abord, le chapitre ensuite : c'est lui qui donne son nom à l'étape
    const quetes = toutes.filter(q => q.zone === id).sort((a, b) => (a.chapitre ?? 0) - (b.chapitre ?? 0) || a.niveau - b.niveau), chapitres = quetes.filter(q => q.type === 'principale');
    return { quetes, fini: chapitres.length > 0 && chapitres.every(q => moi.quetes[q.id]?.etat === 'faite'), encours: quetes.find(q => moi.quetes[q.id]?.etat === 'encours') ?? null };
  };
  const chapitres = recits.map((z, i) => ({ z, n: i + 1, ...etat(z.id) })), ici = chapitres.find(x => x.encours) ?? chapitres.find(x => !x.fini);
  c.corps.append(h('div.epopee', null,
    h('h3', null, 'La Reconquête des étals'), h('p', null, fr('Les Grandes Enseignes ont cassé les prix, puis tout le reste. À toi de rouvrir les étals, un pays après l’autre.')),
    jauge(liberees, total, { genre: 'quete', texte: `${liberees} pays libéré${liberees > 1 ? 's' : ''} sur ${total}` })));
  c.corps.append(h('ol.chapitres', null, chapitres.map(x => {
    const actuel = x === ici, vu = x.fini || actuel || compte.monde.cartesVues.some(k => zoneDeCarte(k) === x.z.id), libre = !!compte.monde.zonesLiberees[x.z.id], q = x.encours ?? x.quetes[x.quetes.length - 1], boss = x.z.boss[x.z.boss.length - 1];
    const battu = !!boss && (compte.bestiaire[boss]?.vaincus ?? 0) > 0;
    const corps = [
      h(`span.blason${battu ? '' : '.blason--ombre'}`, null, boss ? portrait(boss, 60, { silhouette: !battu }) : null, x.fini ? h('span.sceau', { role: 'img', 'aria-label': 'chapitre fini' }) : null),
      h('span.chapitre__texte', null, h('small', null, `Chapitre ${x.n}`, libre ? h('span.lu', null, ', pays libéré') : null), h('strong', null, fr(vu && q ? q.nom : x.z.nom)),
        h('span', null, vu && q ? `${fr(x.z.nom)}, ${niveauxDe(x.z.niveaux as [number, number] | null)}` : niveauxDe(x.z.niveaux as [number, number] | null).replace(/^n/, 'N')),
        actuel && x.encours ? h('span.chapitre__ici', null, fr(systeme.progression(moi, x.encours.id)?.etape.texte ?? '')) : actuel && x.quetes.length ? h('span.chapitre__ici', null, fr(systeme.empechementQuete(compte, moi, x.quetes.find(k => !moi.quetes[k.id]) ?? x.quetes[0]!) ?? `Va voir ${nomPnj(x.quetes[0]!.donneur)} : ${adresse(D.existe('pnj', x.quetes[0]!.donneur) ? D.pnj(x.quetes[0]!.donneur).carte : null)}.`)) : null)
    ];
    const classe = `chapitre${x.fini ? ' chapitre--fini' : ''}${actuel ? ' chapitre--ici' : ''}${vu ? '' : ' chapitre--loin'}`;
    return h('li', { class: classe }, x.encours ? h('button', { type: 'button', data: { cle: `chapitre-${x.n}` }, onclick: () => { c.etat.onglet = 'encours'; c.etat.ouvert = x.encours!.id; c.rafraichir(); c.corps.scrollTop = 0; } }, corps) : h('div', null, corps));
  })));
}

// --- À prendre : chez qui aller -------------------------------------------------------------------------------------------

function aPrendre(c: C, moi: Artisan, liste: QueteDef[]): void {
  if (!liste.length) { c.corps.append(vide('Personne n’a besoin de toi pour l’instant. Prends quelques niveaux, ou pousse jusqu’au pays voisin.', 'menu-messages')); return; }
  const ici = zoneDeCarte(systeme.carteDehors(moi)), zones = [...new Set(liste.map(q => q.zone))].sort((a, b) => Number(b === ici) - Number(a === ici));
  c.corps.append(h('p.note', null, fr('Va parler à celui qui a besoin de toi : c’est lui qui donne le bon.')));
  for (const z of zones) {
    const l = liste.filter(q => q.zone === z);
    c.corps.append(titreSection(nomZone(z), z === ici ? 'tu y es' : nombre(l.length)), h('div.attentes', null, l.map(q => {
      const carte = D.existe('pnj', q.donneur) ? D.pnj(q.donneur).carte : null, g = GENRES[q.type], detail = c.etat.detail === q.id;
      return h('article.attente', { class: detail ? 'attente--ouverte' : '' }, h('button.attente__tete', { type: 'button', 'aria-expanded': String(detail), data: { cle: `att-${q.id}` }, onclick: () => { c.etat.detail = detail ? null : q.id; c.rafraichir(); } },
        iconeUi(g.icone, 38), h('span', null, h('strong', null, fr(q.nom)), h('small', null, fr(`${nomPnj(q.donneur)}, ${nomCarte(carte)}`))), h('b', null, `niv. ${q.niveau}`)),
      detail ? h('div.attente__detail', null, h('p', null, fr(q.resume)), recompenses(q), carte ? h('div.boutons', null, bouton('Voir sur la carte', { petit: true, icone: 'menu-carte', cle: `ou-${q.id}`, clic: () => voirLieu(carte) })) : null) : null);
    })));
  }
}

// --- Faites ---------------------------------------------------------------------------------------------------------------

function dejaFaites(c: C, moi: Artisan, liste: QueteDef[]): void {
  if (!liste.length) { c.corps.append(vide('Rien de fini pour le moment. Chaque bon rendu viendra s’empiler ici.', 'menu-quetes')); return; }
  const parZone = new Map<string | null, QueteDef[]>(), toutes = systeme.quetesPour(moi);
  for (const q of liste) parZone.set(q.zone, [...(parZone.get(q.zone) ?? []), q]);
  const rang = (z: string | null) => ordre.findIndex(o => o.id === z);
  c.corps.append(h('p.note', null, `${nombre(liste.length)} quête${liste.length > 1 ? 's' : ''} finie${liste.length > 1 ? 's' : ''}, sur ${nombre(toutes.length)}.`));
  for (const [z, l] of [...parZone].sort((a, b) => rang(b[0]) - rang(a[0]))) {
    c.corps.append(titreSection(nomZone(z), `${l.length} sur ${toutes.filter(q => q.zone === z).length}`), h('ul.faites', null, l.map(q => h('li', null, h('span.faites__sceau', { 'aria-hidden': 'true' }), h('span', null, h('strong', null, fr(q.nom)), h('small', null, GENRES[q.type].nom))))));
  }
}
