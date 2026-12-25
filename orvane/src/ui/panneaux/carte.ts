// La carte du monde : on la fait glisser, on zoome, on touche un pays ou une carte pour savoir ce qui s'y trouve.
import { systeme } from '../../systeme';
import { D } from '../../donnees';
import { noeud } from '../../monde/graphe';
import { jeu } from '../../noyau/jeu';
import { iconeObjet, iconeUi } from '../../rendu/icones';
import { CHASSE } from '../../systeme/constantes';
import { defQuete } from '../../systeme/quetes';
import type { CarteDef } from '../../types/contenu';
import { aide } from '../base/bulles';
import { bouton, boutonRond, jauge, pastille } from '../composants';
import { bus, message } from '../../noyau/bus';
import { coordonnees, dansLaPhrase, pluriel } from '../../noyau/textes';
import { h, mouvementReduit, remplacer } from '../dom';
import { definirPanneau, ouvrirPanneau } from '../panneaux';
import { fr, imageSol, niveauxDe, nomCarte, portrait, voirMonstre, voirObjet } from './monde/commun';
import { lieuAu, pays, paysAu, placeDe, type Lieu, type Pays } from './monde/geographie';
import { COTE, embrumer, MER, peindreMonde, solDe, U } from './monde/peinture';
import { lieuDeQuete } from './monde/quete';
import { villageDe } from '../../systeme/voyage';

interface Vue { x: number; y: number; z: number }

/** La toile du monde se garde d'une ouverture à l'autre ; elle ne change que quand un pays est libéré. */
let peinte: { cle: string; toile: Promise<HTMLCanvasElement> } | null = null;
function toileDuMonde(liste: Pays[], liberees: string[]): Promise<HTMLCanvasElement> {
  const cle = `${liberees.sort().join()}/${D.tout.cartes.length}`;
  if (peinte?.cle !== cle) peinte = { cle, toile: peindreMonde(liste, new Set(liberees)) };
  return peinte.toile;
}

const ZMAX = 132, LOIN = 41, HORS: Record<string, { ou: string; icone: () => HTMLElement }> = {
  astrelier: { ou: 'ciel', icone: () => iconeUi('ui-xp', 38) },
  patacombes: { ou: 'sous', icone: () => iconeObjet({ icone: { forme: 'os', couleurs: ['#F1E2C2'] } }, 38) },
  'grand-fournil': { ou: 'fond', icone: () => iconeUi('el-feu', 38) }
};
const ROLES: Record<CarteDef['role'], string> = { village: 'le village', sauvage: 'terrain sauvage', 'entree-donjon': 'l’entrée du donjon', remarquable: 'un lieu à voir', salle: 'une salle', boss: 'la salle du boss', interieur: 'un intérieur', ile: 'une île' };

definirPanneau<{ carte?: string; zone?: string }>({
  nom: 'carte', titre: 'La carte d’Orvane', icone: 'menu-monde', forme: 'large', fige: true,
  rendre(c) {
    const compte = jeu.charge ? jeu.compte : null, moi = compte?.artisans.length ? jeu.artisan : null, liste = pays(), vues = new Set(compte?.monde.cartesVues ?? []), fours = new Set(compte?.monde.fours ?? []);
    const ici = moi ? placeDe(liste, systeme.carteDehors(moi)) : null, suivie = moi?.queteSuivie ? defQuete(moi.queteSuivie) : null, but = moi && suivie ? placeDe(liste, lieuDeQuete(moi, suivie) ?? '') : null;
    const demande = c.props.carte ? placeDe(liste, c.props.carte) : null, zone = liste.find(p => p.id === c.props.zone);
    const plan = h('div.monde__plan', { style: { '--demi': String(7.5 + MER) } }), mer = h('div.monde__mer', { 'aria-hidden': 'true' }), fiche = h('aside.monde__fiche', { hidden: true, 'aria-label': 'Ce pays' }), attente = h('p.monde__attente', null, 'La carte se déplie…');
    const cadre = h('div.monde', { tabindex: '0', role: 'group', 'aria-label': 'Carte du monde. Les flèches la déplacent, plus et moins changent le zoom.' }, mer, plan, attente, fiche);
    c.corps.append(cadre);

    // --- La vue ---------------------------------------------------------------------------------------------------------
    const depart = demande ?? (zone?.bloc ? { x: 3 * zone.bloc[0], y: 3 * zone.bloc[1] } : null) ?? ici, centre = depart && !Number.isNaN(depart.x) ? depart : { x: 0, y: 0 };
    const gardee = c.etat.vue as Vue | undefined, vue: Vue = gardee && !demande && !zone ? gardee : { x: centre.x, y: centre.y, z: 0 };
    let l = 0, t = 0, image = 0;
    const zmin = () => Math.min(l, t) / 16.6;
    function montrer(): void {
      image = 0;
      // Un peu de mer en plus tout autour : un nom caché sous un médaillon ou un bouton se dégage en tirant la carte
      const demi = 7.5 + MER, air = 84 / vue.z, bx = Math.max(0, demi - l / (2 * vue.z)) + air, by = Math.max(0, demi - t / (2 * vue.z)) + air, p = vue.z * 2.7;
      vue.x = Math.max(-bx, Math.min(bx, vue.x)); vue.y = Math.max(-by, Math.min(by, vue.y));
      const x = l / 2 - vue.x * vue.z, y = t / 2 - vue.y * vue.z, reste = (v: number) => (((v + 400) % p) + p) % p;
      plan.style.transform = `translate(${x}px, ${y}px)`;
      mer.style.transform = `translate(${reste(x)}px, ${reste(y)}px)`;
      if (plan.dataset.z !== String(vue.z)) { plan.dataset.z = String(vue.z); plan.style.setProperty('--z', String(vue.z)); mer.style.backgroundSize = `${p}px`; plan.classList.toggle('monde__plan--loin', vue.z < LOIN); }
      c.etat.vue = { ...vue };
    }
    const bientot = () => { image ||= requestAnimationFrame(montrer); };
    /** Change de zoom en gardant sous le doigt ce qui s'y trouve. */
    function zoomer(k: number, px = l / 2, py = t / 2): void {
      const z = Math.max(zmin(), Math.min(ZMAX, vue.z * k));
      vue.x += (px - l / 2) * (1 / vue.z - 1 / z); vue.y += (py - t / 2) * (1 / vue.z - 1 / z); vue.z = z;
      bientot();
    }
    let vol = 0;
    const arreter = () => { cancelAnimationFrame(vol); vol = 0; };
    function aller(x: number, y: number, z = vue.z): void {
      arreter();
      const d = { ...vue }, t0 = performance.now(), duree = mouvementReduit() ? 0 : 340;
      const pas = (n: number) => { const u = duree ? Math.min(1, (n - t0) / duree) : 1, e = 1 - (1 - u) ** 3; vue.x = d.x + (x - d.x) * e; vue.y = d.y + (y - d.y) * e; vue.z = d.z + (z - d.z) * e; montrer(); vol = u < 1 ? requestAnimationFrame(pas) : 0; };
      pas(t0);
    }
    const mesurer = () => {
      const r = cadre.getBoundingClientRect(); l = r.width; t = r.height;
      if (!l || !t) return;
      if (!vue.z) vue.z = depart && !Number.isNaN(depart.x) ? Math.max(zmin(), Math.min(62, Math.max(l / 8.2, 44))) : zmin();
      vue.z = Math.max(zmin(), vue.z); montrer();
    };
    const guetteur = new ResizeObserver(mesurer);
    guetteur.observe(cadre);
    c.quitter(() => { guetteur.disconnect(); arreter(); cancelAnimationFrame(image); });

    // --- Les gestes -------------------------------------------------------------------------------------------------------
    const doigts = new Map<number, { x: number; y: number }>();
    let bouge = 0, elan = { x: 0, y: 0, t: 0 };
    const lieuDe = (e: MouseEvent) => { const r = cadre.getBoundingClientRect(); return { x: e.clientX - r.left, y: e.clientY - r.top }; }, hors = (e: Event) => e.target instanceof Element && !!e.target.closest('.monde__fiche, .monde__outils');
    cadre.addEventListener('pointerdown', e => { if (hors(e) || e.button) return; arreter(); if (!doigts.size) bouge = 0; doigts.set(e.pointerId, lieuDe(e)); elan = { x: 0, y: 0, t: e.timeStamp }; });
    cadre.addEventListener('pointermove', e => {
      const a = doigts.get(e.pointerId), p = lieuDe(e);
      if (!a) return;
      if (doigts.size > 1) {
        const [, q] = [...doigts].find(([i]) => i !== e.pointerId)!, avant = Math.hypot(a.x - q.x, a.y - q.y), apres = Math.hypot(p.x - q.x, p.y - q.y);
        vue.x -= (p.x - a.x) / 2 / vue.z; vue.y -= (p.y - a.y) / 2 / vue.z; bouge = 99;
        if (avant > 8) zoomer(apres / avant, (p.x + q.x) / 2, (p.y + q.y) / 2);
      } else {
        vue.x -= (p.x - a.x) / vue.z; vue.y -= (p.y - a.y) / vue.z; bouge += Math.hypot(p.x - a.x, p.y - a.y);
        const dt = Math.max(1, e.timeStamp - elan.t); elan = { x: elan.x * .6 + ((p.x - a.x) / dt) * .4, y: elan.y * .6 + ((p.y - a.y) / dt) * .4, t: e.timeStamp };
        bientot();
      }
      if (bouge > 7 && !cadre.hasPointerCapture(e.pointerId)) { cadre.setPointerCapture(e.pointerId); cadre.classList.add('monde--glisse'); }
      doigts.set(e.pointerId, p);
    });
    const lacher = (e: PointerEvent) => {
      if (!doigts.delete(e.pointerId) || doigts.size) return;
      cadre.classList.remove('monde--glisse');
      if (bouge < 8 || mouvementReduit() || e.timeStamp - elan.t > 60 || Math.hypot(elan.x, elan.y) < .12) return;
      let avant = performance.now();
      const suivre = (n: number) => { const dt = Math.min(40, n - avant), f = .995 ** dt; avant = n; vue.x -= (elan.x * dt) / vue.z; vue.y -= (elan.y * dt) / vue.z; elan.x *= f; elan.y *= f; montrer(); vol = Math.hypot(elan.x, elan.y) > .02 ? requestAnimationFrame(suivre) : 0; };
      vol = requestAnimationFrame(suivre);
    };
    cadre.addEventListener('pointerup', lacher); cadre.addEventListener('pointercancel', lacher);
    // Un glissement n'est pas un toucher : il n'ouvre rien
    cadre.addEventListener('click', e => { if (bouge > 7 && !hors(e)) { e.stopPropagation(); e.preventDefault(); } bouge = 0; }, true);
    cadre.addEventListener('click', e => {
      if (hors(e) || (e.target as Element).closest('button')) return;
      const p = lieuDe(e), x = vue.x + (p.x - l / 2) / vue.z, y = vue.y + (p.y - t / 2) / vue.z, q = paysAu(liste, x, y);
      if (q && x > -7.7 && x < 7.7 && y > -7.7 && y < 7.7) choisir(q, lieuAu(q, x, y)); else fermer();
    });
    cadre.addEventListener('wheel', e => { if (hors(e)) return; e.preventDefault(); arreter(); const p = lieuDe(e); zoomer(Math.exp(-e.deltaY * (e.deltaMode ? .05 : .0016)), p.x, p.y); }, { passive: false });
    cadre.addEventListener('keydown', e => {
      const pas = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] }[e.key], saut = 1.6;
      if (hors(e)) return;
      if (pas) aller(vue.x + pas[0]! * saut, vue.y + pas[1]! * saut); else if (e.key === '+' || e.key === '=') zoomer(1.3); else if (e.key === '-') zoomer(1 / 1.3); else return;
      e.preventDefault();
    });

    // --- Ce qui se pose dessus ----------------------------------------------------------------------------------------------
    const place = (x: number, y: number) => ({ style: { '--x': String(x), '--y': String(y) } });
    const choix = h('span.monde__choix', { hidden: true, 'aria-hidden': 'true' }), grille = h('span.monde__grille', { hidden: true, 'aria-hidden': 'true' });
    plan.append(grille, choix);
    const visite = (p: Pays): boolean => ici?.pays === p || (p.lieux.length ? p.lieux.some(q => vues.has(q.id)) : [...vues].some(v => D.existe('carte', v) && D.carte(v).zone === p.id));
    const etat = (p: Pays): 'libre' | 'tenu' | 'inconnu' => (compte?.monde.zonesLiberees[p.id] ? 'libre' : !visite(p) ? 'inconnu' : enPaix(p.id) ? 'libre' : 'tenu');
    const DIT = { libre: 'libéré', tenu: 'encore tenu par une Enseigne', inconnu: 'jamais visité' };
    for (const p of liste) {
      const e = etat(p), la = ici?.pays === p, texte = `${fr(p.nom)}, ${niveauxDe(p.niveaux)}, ${e === 'libre' && enPaix(p.id) ? 'en paix' : DIT[e]}${la ? ', tu es ici' : ''}`;
      if (!p.bloc) {
        const m = HORS[p.id];
        if (m) cadre.append(h(`button.monde__medaillon.monde__medaillon--${m.ou}`, { type: 'button', 'aria-label': texte, class: e === 'inconnu' ? 'monde__medaillon--inconnu' : '', data: { cle: p.id }, onclick: () => choisir(p, null) },
          h('span.monde__rond', { style: { 'background-image': imageSol(solDe(p.id)) } }, m.icone()), h('span.monde__mot', null, ...couper(fr(p.nom))), la ? h('span.monde__toque', null, '') : null));
        continue;
      }
      plan.append(h('button.monde__nom', { type: 'button', 'aria-label': texte, class: `monde__nom--${e}${la ? ' monde__nom--ici' : ''}`, data: { cle: p.id }, onclick: () => choisir(p, null), ...place(3 * p.bloc[0], 3 * p.bloc[1] + (la && ici.y <= 3 * p.bloc[1] ? .6 : -1.3)) },
        h(`strong${p.niveaux ? '' : '.toujours'}`, null, ...couper(fr(p.nom))), p.niveaux ? h('small', null, `${p.niveaux[0]} à ${p.niveaux[1]}`) : null));
      for (const q of p.lieux) if (vues.has(q.id)) {
        if (aUnFour(q.id)) plan.append(h(`span.monde__repere.monde__repere--four${fours.has(q.id) ? '' : '.eteint'}`, { 'aria-hidden': 'true', ...place(q.x, q.y - .34) }, iconeUi('el-feu', 24)));
        const d = q.role === 'entree-donjon' ? D.tout.donjons.find(x => x.porte.carte === q.id) : null, fini = d && (compte?.monde.donjonsFinis[d.id]?.fois ?? 0) > 0;
        if (d) plan.append(h(`span.monde__repere.monde__repere--donjon${fini ? '.fini' : ''}`, { 'aria-hidden': 'true', ...place(q.x, q.y) }, portrait(d.boss, 34, { silhouette: !fini })));
      }
    }
    if (but && !Number.isNaN(but.x)) plan.append(h(`span.monde__but${ici && ici.x === but.x && ici.y === but.y ? '.monde__but--cote' : ''}`, { 'aria-hidden': 'true', ...place(but.x, but.y) }, iconeUi('menu-quetes', 30)));
    const drapeau = compte && moi ? placeDe(liste, systeme.repere(compte) ?? '') : null;
    if (drapeau && !Number.isNaN(drapeau.x)) plan.append(h('span.monde__but.monde__but--repere', { 'aria-hidden': 'true', ...place(drapeau.x, drapeau.y) }, iconeUi('ui-pas', 28)));
    // Le monstre mis à prix que l'on suit
    const recherche = compte && moi ? placeDe(liste, systeme.primeSuivie(compte)?.carte ?? '') : null;
    if (recherche && !Number.isNaN(recherche.x)) plan.append(h('span.monde__but.monde__but--prime', { 'aria-hidden': 'true', ...place(recherche.x, recherche.y) }, iconeUi('ui-epee', 28)));
    // La piste des Tresses d'or : d'où elle part, et par où
    const e = compte && moi ? systeme.chasse(compte) : null, trace = e ? placeDe(liste, e.malle?.carte ?? (e.indice!.manque ? e.indice!.carte : e.indice!.depuis)) : null;
    if (e && trace && !Number.isNaN(trace.x)) plan.append(h(`span.monde__but.monde__but--piste${ici && ici.x === trace.x && ici.y === trace.y ? '.monde__but--cote' : ''}`, { 'aria-hidden': 'true', data: { vers: e.indice && !e.indice.manque ? e.indice.bord : null }, ...place(trace.x, trace.y) }, iconeObjet(D.objet(CHASSE.monnaie), 28)));
    if (ici && !Number.isNaN(ici.x)) plan.append(h('span.monde__toque', { 'aria-hidden': 'true', ...place(ici.x, ici.y) }));
    cadre.append(h('div.monde__outils', null,
      boutonRond('menu-plus', 'Zoomer', () => zoomer(1.45), { taille: 48 }), boutonRond('menu-moins', 'Dézoomer', () => zoomer(1 / 1.45), { taille: 48 }),
      ici ? boutonRond('menu-artisan', 'Me retrouver', () => { if (Number.isNaN(ici.x)) choisir(ici.pays, null); else aller(ici.x, ici.y, Math.max(vue.z, 56)); }, { taille: 48 }) : null,
      aide(h('ul.monde__legende', null,
        h('li', null, h('span.monde__toque', null), 'toi'), h('li', null, iconeUi('menu-quetes', 24), 'ta quête suivie'), h('li', null, iconeUi('ui-pas', 24), 'ton repère : la boussole y mène'), h('li', null, iconeObjet(D.objet(CHASSE.monnaie), 24), 'ta piste de Tresses d’or'), h('li', null, iconeUi('ui-epee', 24), 'le monstre mis à prix que tu suis'), h('li', null, iconeUi('el-feu', 24), 'un Four banal allumé'),
        h('li', null, iconeUi('menu-oeil', 24), 'un portrait : le boss du donjon'), h('li', null, iconeUi('menu-valider', 24), 'pays fleuri : libéré'), h('li', null, iconeUi('menu-verrou', 24), 'pays terne : tenu par une Enseigne')), 'Légende')));

    // --- La fiche du pays touché ------------------------------------------------------------------------------------------------
    function fermer(): void { fiche.hidden = true; choix.hidden = grille.hidden = true; cadre.classList.remove('monde--fiche'); for (const b of cadre.querySelectorAll('[aria-current]')) b.removeAttribute('aria-current'); }
    function choisir(p: Pays, q: Lieu | null): void {
      fermer();
      cadre.querySelector(`[data-cle="${p.id}"]`)?.setAttribute('aria-current', 'true');
      remplacer(fiche, ficheDuPays(p, q, { etat: etat(p), vues, fours, ici: ici?.pays === p, quete: but?.pays === p ? suivie?.nom ?? null : null }, fermer, c));
      fiche.hidden = false; fiche.scrollTop = 0; cadre.classList.add('monde--fiche');
      if (!p.bloc) return;
      grille.hidden = false; grille.style.setProperty('--x', String(3 * p.bloc[0])); grille.style.setProperty('--y', String(3 * p.bloc[1]));
      if (q) { choix.hidden = false; choix.style.setProperty('--x', String(q.x)); choix.style.setProperty('--y', String(q.y)); }
      // La fiche ne doit pas cacher ce qu'on vient de toucher
      const r = fiche.getBoundingClientRect(), bas = r.width > l * .9, z = Math.max(vue.z, Math.min(LOIN + 3, ZMAX)), x = q?.x ?? 3 * p.bloc[0], y = q?.y ?? 3 * p.bloc[1];
      aller(x + (bas ? 0 : r.width / 2 / z), y + (bas ? r.height / 2 / z : 0), z);
    }

    toileDuMonde(liste, Object.keys(compte?.monde.zonesLiberees ?? {})).then(toile => {
      if (!cadre.isConnected) return;
      const poser = (k: HTMLCanvasElement, classe: string) => { k.className = classe; k.style.setProperty('--k', String(COTE / k.width / U)); k.setAttribute('aria-hidden', 'true'); plan.prepend(k); };
      poser(embrumer(liste, vues), 'monde__toile monde__vapeur'); poser(toile, 'monde__toile');
      attente.remove();
    }, () => { attente.textContent = 'La carte est restée collée au plan de travail. Ferme-la et rouvre-la.'; });
    mesurer();
    if (demande) choisir(demande.pays, demande.pays.lieux.find(q => q.id === c.props.carte) ?? null); else if (zone) choisir(zone, null);
  }
});

/** Comme sur les vraies cartes : sans article, et les noms longs sur deux lignes. */
function couper(entier: string): (string | HTMLElement)[] {
  const nom = entier.replace(/^(Les |Le |La |L’)/, ''), mots = nom.split(' ');
  if (nom.length < 17 || mots.length < 2) return [nom];
  let k = 1;
  for (let i = 1; i < mots.length; i++) if (Math.abs(mots.slice(0, i).join(' ').length - nom.length / 2) < Math.abs(mots.slice(0, k).join(' ').length - nom.length / 2)) k = i;
  return [mots.slice(0, k).join(' '), h('br'), mots.slice(k).join(' ')];
}

function ficheDuPays(p: Pays, q: Lieu | null, s: { etat: 'libre' | 'tenu' | 'inconnu'; vues: Set<string>; fours: Set<string>; ici: boolean; quete: string | null }, fermer: () => void, panneau: { fermer(): void; rafraichir(): void }): HTMLElement[] {
  const z = D.existe('zone', p.id) ? D.zone(p.id) : null, compte = jeu.charge ? jeu.compte : null, cartes = z?.cartes ?? [], vues = cartes.filter(k => s.vues.has(k.id)).length, connue = q && s.vues.has(q.id);
  const tete = h('header.pays__tete', null, h('div', null, h('h3', null, fr(p.nom)), h('p', null, `${niveauxDe(p.niveaux).replace(/^./, m => m.toUpperCase())}${z?.sousTitre ? fr(`. ${z.sousTitre}`) : ''}`)), boutonRond('menu-fermer', 'Fermer la fiche', fermer, { taille: 44 }));
  const etats = h('p.pays__etats', null, s.etat === 'libre' ? pastille(enPaix(p.id) ? 'En paix' : 'Libéré', 'ok') : s.etat === 'tenu' ? pastille('Tenu par une Enseigne', 'non') : pastille('Jamais visité', 'nuit'), s.ici ? pastille('Tu es ici', 'or') : null, s.quete ? pastille(fr(`Quête : ${s.quete}`), 'or') : null);
  const lieu = q ? h('p.pays__lieu', null, h('strong', null, connue ? nomCarte(q.id) : 'Une carte jamais vue'), ` ${coordonnees([q.x, q.y])}`, h('span', null, connue ? `${ROLES[q.role]}${aUnFour(q.id) ? (s.fours.has(q.id) ? ', four allumé' : ', four éteint') : ''}` : 'va y faire un tour pour savoir')) : null;
  if (!z || !compte) return [tete, etats, ...(lieu ? [lieu] : [])];
  const four = [q?.id, ...cartes.map(k => k.id)].find(k => k && s.fours.has(k)), monstres = [...z.monstres, ...z.rares];
  const corps: (HTMLElement | null)[] = [
    tete, etats, lieu,
    h('div.pays__actions', null, ...versLa(q?.id ?? villageDe(p.id), panneau), four && !moiLa(four) ? bouton('Voyager ici', { petit: true, icone: 'el-feu', clic: () => void ouvrirPanneau('voyage', { vers: four }) }) : null, monstres.length ? bouton('Bestiaire', { petit: true, icone: 'menu-bestiaire', clic: () => void ouvrirPanneau('bestiaire', { zone: p.id }) }) : null),
    s.etat === 'inconnu' ? null : h('p.pays__recit', null, fr(s.etat === 'libre' && z.texteLiberee ? z.texteLiberee : z.texteArrivee)),
    cartes.length ? jauge(vues, cartes.length, { genre: 'quete', texte: `${vues} carte${vues > 1 ? 's' : ''} vue${vues > 1 ? 's' : ''} sur ${cartes.length}` }) : null,
    monstres.length ? h('div.pays__rang', { 'aria-label': 'Monstres' }, monstres.map(m => { const vu = compte.bestiaire[m]?.vu; return h('button', { type: 'button', 'aria-label': vu && D.existe('monstre', m) ? fr(D.monstre(m).nom) : 'Monstre inconnu', onclick: () => voirMonstre(m) }, portrait(m, 44, { silhouette: !vu })); })) : null,
    z.recoltes.length && s.etat !== 'inconnu' ? h('div.pays__rang.pays__rang--recoltes', { 'aria-label': 'Récoltes' }, z.recoltes.map(k => { const o = D.tout.recoltes.find(x => x.id === k.ressource), def = o && D.existe('objet', o.objet) ? D.objet(o.objet) : null; return def ? h('button', { type: 'button', 'aria-label': fr(o!.nom), title: fr(o!.nom), onclick: () => voirObjet(def.id) }, iconeObjet(def, 34)) : null; })) : null,
    ...z.donjons.filter(d => D.existe('donjon', d)).map(id => { const d = D.donjon(id), fait = compte.monde.donjonsFinis[id]?.fois ?? 0; return h('button.pays__donjon', { type: 'button', onclick: () => void ouvrirPanneau('donjon', { donjon: id }) }, portrait(d.boss, 44, { silhouette: !fait }), h('span', null, h('strong', null, fr(d.nom)), h('small', null, fait ? `fini ${fait} fois` : 'donjon pas encore fini')), iconeUi('ui-pas', 24)); })
  ];
  return corps.filter((x): x is HTMLElement => x !== null);
}
/** Marcher jusque-là : la boussole mène à la carte touchée, sinon au village du pays. */
function versLa(carte: string | null, panneau: { fermer(): void; rafraichir(): void }): HTMLElement[] {
  if (!carte || moiLa(carte) || !jeu.compte.artisans.length || systeme.visite(jeu.compte)?.dedans) return [];
  if (systeme.repere(jeu.compte) === carte) return [bouton('Enlever le repère', { petit: true, icone: 'menu-fermer', cle: 'repere', clic: () => { systeme.poserRepere(jeu.compte, null); panneau.rafraichir(); } })];
  const r = systeme.routeVers(jeu.compte, carte);
  return r ? [bouton('Y aller', { genre: 'principal', petit: true, icone: 'ui-pas', cle: 'repere', etiquette: `Y aller, à ${pluriel(r.cartes, 'carte')}`, clic: () => {
    if (systeme.poserRepere(jeu.compte, carte).ok) { panneau.fermer(); message(fr(`En route vers ${dansLaPhrase(D.carte(carte).carte.nom)}, à ${pluriel(r.cartes, 'carte')}. Touche le paysage pour t’arrêter.`), 'info'); bus.emettre('demande', { quoi: 'marcher' }); }
  } })] : [];
}
/** Aucune Enseigne n'a jamais tenu ce pays : rien à y libérer. */
const enPaix = (id: string): boolean => D.existe('zone', id) && !D.zone(id).texteLiberee;
const aUnFour = (carte: string): boolean => { try { return noeud(carte).passages.some(p => p.moyen === 'four-banal'); } catch { return false; } };
const moiLa = (carte: string): boolean => { const a = jeu.charge ? systeme.artisanActif(jeu.compte) : null; return !!a && systeme.carteDehors(a) === carte; };
