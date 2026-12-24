// La fiche d'un objet : ce qu'il vaut, ce qu'il change, où le trouver, ce qu'on peut en faire.
import '../styles/artisan.css';
import { systeme } from '../../systeme';
import { CONST } from '../../combat';
import { objetDeCombat } from '../../combat/objets';
import { contenuCourant } from '../../donnees';
import { jeu } from '../../noyau/jeu';
import { message } from '../../noyau/bus';
import { nombre, pluriel } from '../../noyau/textes';
import type { CaracObjet, ObjetDef } from '../../types/contenu';
import type { Artisan, Emplacement, InstanceObjet } from '../../types/etat';
import { iconeObjet, iconeSort } from '../../rendu/icones';
import { ajouter, h } from '../dom';
import { QUALITES, bouton, caseObjet, ecart, fr, jauge, ligne, pastille, prix, titreSection } from '../composants';
import { definirPanneau, ouvrirPanneau, panneauExiste, type Contexte } from '../panneaux';
import { choisir, confirmer } from '../base/boites';
import { NOMS_GENRES, NOMS_PLACES, iconeCarac, nomCarac, nomDeClasse, sensCarac, signe, texteAiguisage, texteStat, triees, unite, type Stats } from './artisan/mots';
import { changement, effetConso, genreObjet, limiteEnCombat, ouTrouver, placeActuelle, placeVisee, placesDe, sertA } from './artisan/objets';
import { blocPanoplie } from './artisan/panoplie';
import { surPatere } from './artisan/patere';
import { blocFriandise, blocRepas, donnerABete } from './artisan/repas';
import { aLEtabli, aPayer, compter, dire, etatDe, retexter } from './artisan/pieces';

/** `uid` : un exemplaire à soi ; `ref` : la fiche générale. `contexte.boutique` : le marchand ouvert, à qui l'on peut vendre. */
interface Props { uid?: string; ref?: string; contexte?: { boutique?: string } | string }
interface Etat { place?: Emplacement; vendre: number; tout: boolean }
interface Trouve { inst: InstanceObjet; lieu: 'sac' | 'porte' | 'reserve' }

/** L'exemplaire demandé : sur soi, au garde-manger, chez un autre artisan ou sur le Comptoir. */
function trouver(a: Artisan, uid: string): Trouve | null {
  const sac = a.sac.find(o => o.uid === uid);
  if (sac) return { inst: sac, lieu: 'sac' };
  const place = placeActuelle(a, uid);
  if (place) return { inst: a.equipement[place]!, lieu: 'porte' };
  const c = jeu.compte, ailleurs = [...c.gardeManger.objets, ...c.artisans.flatMap(x => [...Object.values(x.equipement), ...x.sac]), ...c.monde.comptoir.annonces.map(x => x.objet)].find(o => o?.uid === uid);
  return ailleurs ? { inst: ailleurs, lieu: 'reserve' } : null;
}

definirPanneau<Props>({
  nom: 'fiche-objet', titre: 'Objet', forme: 'feuille',
  rendre(c) {
    const a = jeu.artisan, e = etatDe<Etat>(c, { vendre: 1, tout: false });
    const t = c.props.uid ? trouver(a, c.props.uid) : null, ref = t?.inst.ref ?? c.props.ref;
    // L'objet vient d'être vendu, jeté ou mangé jusqu'au dernier : la fiche n'a plus rien à dire.
    if (!ref || (c.props.uid && !t && !c.props.ref)) { requestAnimationFrame(c.fermer); return; }
    const def = systeme.objet(ref), eq = def.equipement, inst = t?.inst;
    c.titre(fr(def.nom));
    ajouter(c.corps, [tete(def, inst, a, t?.lieu), eq ? equipement(c, e, a, def, t) : consommable(a, def), systeme.estBete(def) ? blocRepas(c, a, def, t?.lieu === 'reserve' ? undefined : inst) : def.repas ? blocFriandise(def) : null, prixEtBesoins(a, def, t, e.place), eq?.panoplie ? blocPanoplie(a, eq.panoplie) : null, pistes(def, a, e, c)]);
    actions(c, e, a, def, t);
  }
});

function tete(def: ObjetDef, inst: InstanceObjet | undefined, a: Artisan, lieu: Trouve['lieu'] | undefined): HTMLElement {
  const eq = def.equipement, n = inst?.n ?? systeme.compter(a, def.id);
  return h('header.objet__tete', null,
    h(`div.objet__plat.objet__plat--${eq?.qualite ?? 'commun'}`, null, iconeObjet(def, 78)),
    h('div.objet__dit', null,
      eq ? h(`span.pastille.pastille--q.q--${eq.qualite}`, null, QUALITES[eq.qualite]) : null, pastille(`Niveau ${def.niveau}`),
      pastille(eq ? NOMS_GENRES[eq.emplacement][0] : genreObjet(def)), lieu === 'porte' ? pastille('Porté', 'or') : null, !eq && n ? pastille(`${nombre(n)} ${lieu === 'reserve' ? 'en réserve' : 'dans le sac'}`, 'nuit') : null,
      def.texte ? h('p.objet__texte', null, fr(def.texte)) : null));
}

// ---------------------------------------------------------------------------------------------------------------------
// L'équipement : valeurs, jet, comparaison
// ---------------------------------------------------------------------------------------------------------------------

function equipement(c: Contexte<Props>, e: Etat, a: Artisan, def: ObjetDef, t: Trouve | null): HTMLElement[] {
  const eq = def.equipement!, inst = t?.inst, places = placesDe(def), place = placeVisee(a, def, e.place), porte = t?.lieu === 'porte';
  const autre = place && !porte ? a.equipement[place] : undefined, stats: Stats = inst ? systeme.statsObjet(inst) : {}, contre: Stats = autre ? systeme.statsObjet(autre) : {};
  const epices = new Map((inst?.epices ?? []).map(x => [x.carac, x.valeur])), repas: Stats = inst && systeme.estBete(def) ? systeme.croissance(inst).gain : {}, l: HTMLElement[] = [];
  if (inst && Object.values(eq.stats).some(p => p && p[0] !== p[1])) {
    const q = Math.round(systeme.qualiteJet(inst) * 100);
    l.push(h('div.jet', null, h('span', null, 'Qualité du jet'), jauge(q, 100, { texte: `${q} %` })));
  }

  // À quoi on le compare
  if (inst && !porte && place) l.push(h('div.compare', null,
    autre ? caseObjet(systeme.objet(autre.ref), { inst: autre, taille: 46, cle: 'contre', clic: () => { void ouvrirPanneau('fiche-objet', { uid: autre.uid }); } }) : null,
    h('span.compare__texte', null, h('small', null, autre ? 'Comparé à ce que tu portes' : 'Emplacement libre'), h('strong', null, autre ? fr(systeme.objet(autre.ref).nom) : NOMS_PLACES[place])),
    places.length > 1 && places.length < 4 ? h('span.compare__places', { role: 'group', 'aria-label': 'Emplacement' }, places.map((p, i) => bouton(String(i + 1), { genre: p === place ? 'ardoise' : 'discret', petit: true, presse: p === place, cle: `place-${p}`, etiquette: `${NOMS_PLACES[p]} ${i + 1}`, clic: () => { e.place = p; c.rafraichir(); } }))) : null));

  // Ligne à ligne : la valeur, sa place entre le plus bas et le plus haut, l'écart avec l'objet porté
  const plages = eq.stats, toutes = new Set<CaracObjet>([...Object.keys(plages), ...epices.keys(), ...(autre ? Object.keys(contre) : [])] as CaracObjet[]);
  const lignes = triees(Object.fromEntries([...toutes].map(x => [x, 1])) as Stats).map(([x]) => {
    const p = plages[x], v = stats[x] ?? 0, u = unite(x), epice = epices.get(x), mange = repas[x], d = v - (contre[x] ?? 0), absente = !p && !epice;
    return h(`div.stat${absente ? '.stat--absente' : ''}`, { title: fr(sensCarac(x)) }, iconeCarac(x, 24),
      h('span.stat__nom', null, nomCarac(x), inst && p && p[0] !== p[1] ? h('span.stat__plage', null, p[0], h('span.stat__regle', { 'aria-hidden': 'true' }, h('i', { style: { width: `${Math.max(0, Math.min(100, 100 * (v - (epice ?? 0) - (mange ?? 0) - p[0]) / (p[1] - p[0])))}%` } })), p[1]) : null),
      h('span.stat__valeur', null, absente ? '–' : inst ? signe(v, u) : p![0] === p![1] ? signe(p![0], u) : `${nombre(p![0])} à ${nombre(p![1])}${u}`, epice ? h('small', { title: 'grâce aux épices' }, ` (${signe(epice)})`) : null, mange ? h('small', { title: 'grâce à ses repas' }, ` (${signe(mange, u)})`) : null),
      inst && !porte ? h('span.stat__ecart', { 'aria-label': d ? `écart ${signe(d, u)}` : 'pareil' }, ecart(d, u) ?? '=') : null);
  });
  if (lignes.length) l.push(h(`div.stats${inst && !porte ? '' : '.stats--simple'}`, null, lignes));

  // Une monture, une mascotte : ce qu'on en voit sur la carte
  if (eq.monture) l.push(titreSection('Sur la carte'), h('p.page-sort__note', null, fr(`Tu la chevauches hors combat. Quand tu mènes la brigade, tout le monde avance ${String(eq.monture.vitesse).replace('.', ',')} fois plus vite.`)));
  if (eq.mascotte) l.push(titreSection('Sur la carte'), h('p.page-sort__note', null, 'Elle trotte à tes pieds. Touche-la pour lui faire plaisir.'));

  // Une pièce de métier change des sorts de la classe
  const change = (eq.sorts ?? []).flatMap(b => { const s = contenuCourant().sorts.get(b.sort); return s ? [{ b, s }] : []; });
  if (change.length) l.push(titreSection('Ce qu’elle change à tes sorts'), h('div', null, change.map(({ b, s }) => {
    const autre = [...contenuCourant().sorts.values()].find(x => x.declinaisonDe === s.id);
    return ligne({ icone: iconeSort(s, 40), titre: fr(autre ? `${s.nom} ou ${autre.nom}` : s.nom), detail: fr(texteAiguisage(systeme.aiguisagePour(a, b))), cle: `sort-${s.id}`, clic: () => { void ouvrirPanneau('fiche-sort', { sort: s.id }); } });
  })));

  // Le vrai bilan, panoplies comprises
  const d = inst && place && !porte ? changement(a, place, inst) : porte ? changement(a, placeActuelle(a, inst!.uid)!, null) : [];
  if (d.length) l.push(titreSection(porte ? 'Si tu l’enlèves' : 'Sur toi, tout compris'), h('div.total', null, triees(Object.fromEntries(d.map(([x, avant, apres]) => [x, apres - avant])) as Stats).map(([x, v]) =>
    h(`span.total__un${v < 0 ? '.total__un--perte' : ''}`, null, iconeCarac(x, 20), texteStat(x, v)))));

  const attaque = eq.outil ? systeme.coupPour(a, def) : null;
  if (attaque) l.push(titreSection('L’attaque de cet outil'), ligne({
    icone: iconeObjet(def, 40), titre: fr(attaque.nom), cle: 'attaque', detail: `${attaque.cm} CM, Rayon ${attaque.rayon.max}. ${eq.outil!.suitLaMain ? 'Elle frappe dans ton élément le plus fort.' : 'C’est ton Coup d’outil tant que tu le portes.'}`, clic: () => { void ouvrirPanneau('fiche-sort', { sort: attaque }); }
  }));
  if (inst?.epices?.length) l.push(titreSection('Assaisonné avec'), h('div.faits', null, inst.epices.map(x => pastille([iconeCarac(x.carac, 18), systeme.texteEpice(x.carac, x.valeur)], 'or'))));
  return l;
}

// ---------------------------------------------------------------------------------------------------------------------
// Le reste
// ---------------------------------------------------------------------------------------------------------------------

function consommable(a: Artisan, def: ObjetDef): HTMLElement[] {
  const co = def.consommable, l: string[] = [];
  if (co) {
    l.push(...co.effets.map(x => effetConso(x, a, def.id)));
    const enCombat = objetDeCombat(def.id);
    if (enCombat) l.push(`En combat : ${CONST.OBJETS.cm} CM, une fois par tour, ${limiteEnCombat(enCombat)}${co.usage === 'combat' ? ' (inutile en dehors)' : ''}`);
  }
  if (def.epice) l.push(`Ajoute ${systeme.texteEpice(def.epice.carac, def.epice.valeur)} à un équipement, si l’Assaisonnement réussit`);
  return l.length ? [h('ul.effets-objet', null, l.filter(Boolean).map(x => h('li', null, fr(x))))] : [];
}

function prixEtBesoins(a: Artisan, def: ObjetDef, t: Trouve | null, voulue?: Emplacement): HTMLElement {
  const l: HTMLElement[] = [], inst = t?.inst, k = def.equipement?.condition;
  if (def.equipement) {
    l.push(pastille(`Niveau ${def.niveau} pour le porter`, a.niveau >= def.niveau ? 'ok' : 'non'));
    for (const classes of [k?.classe, def.equipement.outil?.classes]) if (classes?.length) l.push(pastille(`Réservé : ${classes.map(x => nomDeClasse({ classe: x, apparence: a.apparence })).join(', ')}`, classes.includes(a.classe) ? 'ok' : 'non'));
    // Ce que l'objet (ou celui qu'il remplace) apporte lui-même ne compte pas.
    const place = inst && t?.lieu === 'porte' ? placeActuelle(a, inst.uid) : placeVisee(a, def, voulue), { [place!]: _, ...autres } = a.equipement;
    const affinites = systeme.caracteristiquesAvec(a, { equipement: autres }).affinites;
    for (const [x, v] of Object.entries(k?.affinite ?? {})) l.push(pastille(`${nombre(v!)} en ${nomCarac(x as CaracObjet)} (tu as ${nombre(affinites[x as 'F'])} sans lui)`, affinites[x as 'F'] >= v! ? 'ok' : 'non'));
    if (k?.sexe) l.push(pastille(k.sexe === 'f' ? 'Pour les artisanes' : 'Pour les artisans', k.sexe === a.apparence.sexe ? 'ok' : 'non'));
  }
  const pend = inst && t?.lieu !== 'reserve' ? surPatere(a, inst.uid) : null;
  if (pend) l.push(pastille(pend, 'or'));
  const vaut = inst ? systeme.prixObjet(inst) : def.prix;
  l.push(pastille(vaut > 0 ? ['Vaut ', prix(vaut)] : 'Ne se vend pas'));
  return h('div.faits', null, l);
}

function pistes(def: ObjetDef, a: Artisan, e: Etat, c: Contexte<Props>): HTMLElement[] {
  const l = ouTrouver(jeu.compte, a, def.id), sert = sertA(def.id), vus = e.tout ? l : l.slice(0, 4), r: HTMLElement[] = [];
  if (l.length) r.push(titreSection('Où le trouver'), h('div', null, vus.map((p, i) => {
    const va = p.panneau && panneauExiste(p.panneau);
    return ligne({ icone: p.icone, titre: p.titre, detail: p.detail, cle: `piste-${i}`, ...(va ? { clic: () => { void ouvrirPanneau(p.panneau!, p.props); } } : {}) });
  })), ...(vus.length < l.length ? [h('div.faits', null, bouton(`Voir ${pluriel(l.length - vus.length, 'autre')}`, { genre: 'discret', petit: true, clic: () => { e.tout = true; c.rafraichir(); } }))] : []));
  if (sert.length) r.push(titreSection('Sert à fabriquer', String(sert.length)), h('div.sert-a', null, sert.slice(0, 24).map(x => {
    const b = caseObjet(x.objet, { taille: 48, cle: `sert-${x.id}`, clic: () => { void ouvrirPanneau('fiche-objet', { ref: x.objet.id }); }, coin: h('span.case-objet__niv', { 'aria-hidden': 'true' }, x.niveau) });
    b.title = fr(`${x.nom} (${x.metier}, niveau ${x.niveau})`);
    b.setAttribute('aria-label', b.title);
    return b;
  })));
  return r;
}

// ---------------------------------------------------------------------------------------------------------------------
// Ce qu'on peut en faire
// ---------------------------------------------------------------------------------------------------------------------

function actions(c: Contexte<Props>, e: Etat, a: Artisan, def: ObjetDef, t: Trouve | null): void {
  if (!t || t.lieu === 'reserve') return;
  const { inst } = t, eq = def.equipement, compte = jeu.compte, fines: HTMLElement[] = [];
  const boutique = typeof c.props.contexte === 'object' ? c.props.contexte.boutique : undefined, etal = boutique ? systeme.boutique(boutique) : null;
  const rachat = systeme.prixDeRachat(inst), prend = !!etal && t.lieu === 'sac' && rachat > 0 && (etal.rachete === 'tout' || etal.rachete.includes(def.type));
  if (prend) {
    e.vendre = Math.min(e.vendre, inst.n);
    const texte = () => [inst.n > 1 ? `Vendre ${nombre(e.vendre)}` : 'Vendre', aPayer(rachat * e.vendre)], b = bouton(texte(), { genre: 'principal', cle: 'vendre', clic: () => { const r = systeme.vendre(compte, a, inst.uid, e.vendre); dire(r, `Vendu : ${def.nom}. +${nombre(r.ble ?? 0)} Blé.`, 'ble'); } });
    if (inst.n > 1) c.pied.append(compter(e.vendre, inst.n, { cle: 'combien', poser: n => { e.vendre = n; }, suivre: () => retexter(b, texte()), redessiner: c.rafraichir }));
    c.pied.append(b);
  }
  if (eq) {
    const place = placeVisee(a, def, e.place);
    if (t.lieu === 'porte') c.pied.append(bouton('Enlever', { genre: 'ardoise', cle: 'enlever', clic: () => { const p = placeActuelle(a, inst.uid); if (p) dire(systeme.desequiper(a, p), undefined, 'equiper'); } }));
    else {
      const ok = systeme.conditionsPortees(a, inst);
      if (!ok.ok) c.pied.append(h('p.pied__refus', null, ok.raison));
      c.pied.append(bouton(place && a.equipement[place] ? 'Équiper à la place' : 'Équiper', {
        genre: prend ? 'cuivre' : 'principal', icone: 'menu-valider', cle: 'equiper', desactive: !ok.ok, raison: ok.raison, clic: () => { if (dire(systeme.equiper(a, inst.uid, place), `${def.nom} : équipé.`, 'equiper')) c.fermer(); }
      }));
    }
    fines.push(bouton('Assaisonner', { genre: 'discret', petit: true, cle: 'assaisonner', clic: () => { void ouvrirPanneau('etabli', { onglet: 'assaisonnement', objet: inst.uid, lecture: !aLEtabli() }); } }));
  }
  if (def.consommable && def.consommable.usage !== 'combat') c.pied.append(bouton('Utiliser', { genre: prend ? 'cuivre' : 'principal', cle: 'utiliser', clic: () => { if (dire(systeme.utiliserObjet(compte, a, inst.uid), undefined, def.consommable?.effets.some(x => x.type === 'xpMetier') ? 'page' : 'croquer')) message(fr(`${def.nom} : c’est avalé.`), 'succes'); } }));
  if (objetDeCombat(def.id)) fines.push(bouton('Placer dans la barre', { genre: 'discret', petit: true, cle: 'barre', clic: () => { void ouvrirPanneau('sorts', { onglet: 'barre', choisi: def.id }); } }));
  if (def.repas) c.pied.append(bouton('Donner à une bête', { genre: prend ? 'cuivre' : 'principal', cle: 'nourrir', clic: () => { void donnerABete(a, inst); } }));
  if (def.epice) c.pied.append(bouton('Assaisonner un équipement', { genre: 'principal', cle: 'epicer', clic: () => { void ouvrirPanneau('etabli', { onglet: 'assaisonnement', epice: inst.uid, lecture: !aLEtabli() }); } }));
  // Ce qui n'a pas de prix (Fève, pièce de métier) ne se retrouverait nulle part : on ne le jette pas.
  if (t.lieu === 'sac' && def.type !== 'quete' && def.type !== 'cle' && !(eq && !def.prix)) fines.push(bouton('Jeter', { genre: 'discret', petit: true, cle: 'jeter', clic: () => { void jeter(a, def, inst); } }));
  if (fines.length) c.corps.append(h('div.actions-fines', null, fines));
}

async function jeter(a: Artisan, def: ObjetDef, inst: InstanceObjet): Promise<void> {
  const n = inst.n;
  if (n > 1) {
    const v = await choisir('Jeter', [{ id: '1', texte: 'En jeter un seul' }, { id: String(n), texte: `Jeter les ${nombre(n)}` }], { texte: `${def.nom} : ce qui est jeté est perdu.`, annuler: 'Garder' });
    if (v && systeme.retirerObjet(a, inst.uid, Number(v))) message(fr(`${def.nom} : jeté.`));
  } else if (await confirmer(`${def.nom} : ce qui est jeté est perdu pour de bon.${surPatere(a, inst.uid) ? ' Cette pièce fait partie d’une tenue gardée au portemanteau.' : ''}`, { titre: 'Jeter cet objet ?', oui: 'Jeter', non: 'Garder', danger: true })) {
    if (systeme.retirerObjet(a, inst.uid, 1)) message(fr(`${def.nom} : jeté.`));
  }
}
