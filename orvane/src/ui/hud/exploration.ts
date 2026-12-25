// Le HUD d'exploration : qui tu es, où tu es, ta quête, et la barre des panneaux. Le terrain reste libre entre les pièces.
import '../styles/hud.css';
import './plus';
import { D } from '../../donnees';
import { estChezSoi } from '../../donnees/chez-soi';
import { monde } from '../../monde';
import { bus } from '../../noyau/bus';
import { jeu } from '../../noyau/jeu';
import { coordonnees, dansLaPhrase, nombre, nombreCourt } from '../../noyau/textes';
import { iconeDecor, iconeUi, portraitArtisan, portraitMonstre } from '../../rendu/icones';
import { systeme } from '../../systeme';
import { CHASSE } from '../../systeme/constantes';
import type { Artisan, Avis, EtatChasse } from '../../types/etat';
import { h } from '../dom';
import { fr, jauge } from '../composants';
import { couche } from '../base/couches';
import { infobulle } from '../base/bulles';
import { ouvrirPanneau, panneauExiste } from '../panneaux';
import { nouvelles } from './plus';
import { creerBoussole, objectifVise } from './boussole';
import { partie, poserAttribut, poserStyle, poserTexte } from './outils';

interface Hud { racine: HTMLElement; maj(): void; fermer(): void }
let hud: Hud | null = null;
/** Des sorts gagnés que le joueur n'a pas encore regardés. */
let sortsNeufs = 0;
bus.sur('niveau:gagne', n => { sortsNeufs += n.sorts.length; });

const BARRE = [
  { nom: 'sac', texte: 'Sac', icone: 'menu-sac', compte: (a: Artisan) => a.sac.filter(o => o.nouveau).length },
  { nom: 'artisan', texte: 'Artisan', icone: 'menu-artisan', compte: (a: Artisan) => systeme.caracteristiques(a).capital.reste },
  { nom: 'sorts', texte: 'Sorts', icone: 'menu-sorts', compte: () => sortsNeufs },
  { nom: 'quetes', texte: 'Quêtes', icone: 'menu-quetes', compte: (a: Artisan) => systeme.quetesARendre(a).length },
  { nom: 'carte', texte: 'Carte', icone: 'menu-monde', compte: () => 0 },
  { nom: 'plus', texte: 'Plus', icone: 'menu-plus', compte: (a: Artisan) => nouvelles(jeu.compte, a) }
];
const MOMENTS = { aube: 'l’aube', jour: 'le jour', soir: 'le soir', nuit: 'la nuit' };
const allure = (a: Artisan): string => JSON.stringify([a.id, a.apparence, Object.values(a.equipement).map(o => o?.ref)]);

function creer(): Hud {
  const ouvrir = (nom: string, props?: unknown) => { if (nom === 'sorts') sortsNeufs = 0; void ouvrirPanneau(nom, props); maj(); };

  // --- En haut à gauche : l'artisan et sa brigade ---
  const portrait = h('span.medaillon__portrait'), niveau = h('b.medaillon__niveau'), nom = h('strong.profil__nom'), vie = h('span'), xp = h('span');
  const profil = h('button.profil', { type: 'button', onclick: () => ouvrir('artisan') }, h('span.medaillon', null, portrait, h('span.medaillon__cadre'), niveau), h('span.profil__texte', null, nom, vie, xp));
  const equipe = h('div.equipe', { role: 'group', 'aria-label': 'Ta brigade' });
  // --- En haut à droite : le lieu, l'heure, la bourse ---
  const pays = h('strong.lieu__nom'), coord = h('span.lieu__coord'), astre = h('span.lieu__astre', { 'aria-hidden': 'true' }), heure = h('span'), ciel = h('span.lieu__heure', null, astre, heure), ble = h('span.lieu__ble');
  const lieu = h('button.lieu', { type: 'button', onclick: () => ouvrir('carte') }, pays, h('span.lieu__ligne', null, coord, ciel), ble);
  // --- La quête suivie ---
  const suivi = h('button.suivi', { type: 'button', onclick: () => { if (systeme.chasse(jeu.compte)?.suivie) ouvrir('chasse'); else if (systeme.primeSuivie(jeu.compte)) ouvrir('primes'); else ouvrir('quetes', jeu.artisan.queteSuivie ? { quete: jeu.artisan.queteSuivie } : {}); } });
  // --- La barre ---
  const outils = BARRE.map((o, i) => {
    const badge = h('span.badge', { hidden: true }), b = h('button.outil', { type: 'button', 'aria-label': o.texte, 'aria-keyshortcuts': String(i + 1), data: { cle: `outil-${o.nom}` }, onclick: () => ouvrir(o.nom) }, h('span.rond', null, iconeUi(o.icone, 36), badge), h('span.outil__nom', null, o.texte));
    infobulle(b, () => `${o.texte} (touche ${i + 1})`);
    return { ...o, b, badge };
  });
  const barre = h('nav.barre', { 'aria-label': 'Panneaux', data: { occupe: 'oui' } }, outils.map(o => o.b));
  const racine = h('div.he', null, h('div.he__gauche', null, profil, equipe), h('div.he__droite', null, lieu, suivi), creerBoussole(() => bientot()), barre);

  const dPortrait = partie(portrait), dVie = partie(vie), dXp = partie(xp), dEquipe = partie(equipe), dBle = partie(ble), dSuivi = partie(suivi);

  /** Une piste de Tresses d'or prend la place de la quête : par où, et jusqu'à quoi. */
  function majPiste(e: EtatChasse, ici: string): void {
    const i = systeme.indice(jeu.compte), titre = !i ? 'Au bout de la piste' : i.manque && i.manque !== ici ? 'Trop loin !' : `Indice ${i.trouves + 1} sur ${i.total}`;
    const texte = fr(!i ? `Affronte ${dansLaPhrase(D.monstre(CHASSE.malle).nom)}` : i.manque ? i.manque === ici ? `C’est ici : ${i.nom}` : `Reviens ici : ${D.carte(i.manque).carte.nom}` : `Vers ${i.vers}, jusqu’à voir : ${i.nom}`);
    suivi.hidden = false; poserAttribut(suivi, 'data-prete', null);
    dSuivi(`piste/${titre}/${texte}/${e.malle?.carte}`, () => [i ? iconeDecor(i.decor, 34) : iconeUi('menu-coffre', 26), h('span.suivi__texte', null, h('strong', null, titre), h('span', null, texte))]);
    poserAttribut(suivi, 'aria-label', `Chasse aux Tresses d’or. ${titre}. ${texte}`);
  }
  /** Un monstre mis à prix que l'on suit : qui, et où. */
  function majPrime(a: Avis, ici: string): void {
    const { nom } = D.monstre(a.monstre), texte = fr(a.carte === ici ? 'Quelque part ici : ouvre l’œil' : `Vu ici : ${D.carte(a.carte).carte.nom}`);
    suivi.hidden = false; poserAttribut(suivi, 'data-prete', null);
    dSuivi(`prime/${a.monstre}/${texte}`, () => [portraitMonstre(D.monstre(a.monstre).dessin ?? a.monstre, 34), h('span.suivi__texte', null, h('strong', null, fr(nom)), h('span', null, texte))]);
    poserAttribut(suivi, 'aria-label', `Mise à prix : ${nom}. ${texte}`);
  }
  function majQuete(a: Artisan): void {
    const e = systeme.chasse(jeu.compte), avis = systeme.primeSuivie(jeu.compte);
    if (e?.suivie) { majPiste(e, a.position.carte); return; }
    if (avis) { majPrime(avis, a.position.carte); return; }
    const id = a.queteSuivie, p = id && D.existe('quete', id) ? systeme.progression(a, id) : null, prete = !!id && systeme.quetesARendre(a).some(q => q.id === id);
    // La même chose que la boussole, si elle montre l'un des objectifs ; sinon le premier qui manque
    const l = p?.objectifs ?? [], vise = l[objectifVise() ?? -1], suite = vise && (vise.fait < vise.total || vise.aDonner) ? vise : l.find(o => o.fait < o.total) ?? l[l.length - 1];
    suivi.hidden = !p || !panneauExiste('quetes');
    if (!p || !id) return;
    poserAttribut(suivi, 'data-prete', prete ? 'oui' : null);
    const texte = prete ? 'C’est fait : va le dire !' : suite ? fr(suite.texte) : fr(p.etape.texte), compte = !prete && suite && suite.total > 1 ? `${nombre(suite.fait)}/${nombre(suite.total)}` : '';
    dSuivi(`${id}/${texte}/${compte}/${prete}`, () => [iconeUi(prete ? 'menu-succes' : 'menu-quetes', 26), h('span.suivi__texte', null, h('strong', null, fr(D.quete(id).nom)), h('span', null, texte, compte ? h('b', null, ` ${compte}`) : null))]);
    poserAttribut(suivi, 'aria-label', `Quête suivie : ${D.quete(id).nom}. ${texte} ${compte}`);
  }

  function maj(): void {
    if (!jeu.charge || !jeu.compte.artisans.length) return;
    const { compte, artisan: a } = jeu, max = systeme.caracteristiques(a).victuaillesMax, progres = systeme.progresNiveau(a), autres = systeme.brigade(compte).filter(x => x !== a);
    dPortrait(allure(a), () => portraitArtisan(a, 64));
    poserTexte(niveau, String(a.niveau));
    poserTexte(nom, a.nom);
    dVie(`${Math.round(a.victuailles)}/${max}`, () => jauge(a.victuailles, max, { genre: 'vie', ...(max >= 1000 && innerWidth < 420 ? { texte: nombre(a.victuailles) } : {}) }));
    dXp(progres.part.toFixed(3), () => jauge(progres.xp, progres.total, { genre: 'xp', texte: fr(`${Math.floor(100 * progres.part)} % XP`) }));
    poserAttribut(profil, 'aria-label', `${a.nom}, niveau ${a.niveau}, ${Math.round(a.victuailles)} Victuailles sur ${max}`);
    equipe.hidden = !autres.length;
    dEquipe(JSON.stringify(autres.map(x => [allure(x), x.niveau, Math.round(100 * x.victuailles / systeme.caracteristiques(x).victuaillesMax)])), () => autres.map(x => h('button.equipier', {
      type: 'button', 'aria-label': `${x.nom}, niveau ${x.niveau}`, data: { cle: `equipier-${x.id}` }, style: { '--vie': Math.min(1, x.victuailles / systeme.caracteristiques(x).victuaillesMax) }, onclick: () => ouvrir('brigade')
    }, h('span.equipier__portrait', null, portraitArtisan(x, 34)))));

    const { carte } = a.position, zone = D.existe('carte', carte) ? monde.zoneDe(carte) : null, xy = compte.options.coordonnees ? monde.coordonnees(carte) : null, t = monde.heure(compte.monde.temps), v = systeme.visite(compte), donjon = v?.dedans ? v : null, chezSoi = estChezSoi(carte), endroit = fr(donjon?.donjon.nom ?? (chezSoi ? D.carte(carte).carte.nom : zone?.nom) ?? 'Orvane');
    poserTexte(pays, endroit);
    poserTexte(coord, donjon ? donjon.type === 'boss' ? 'Salle du boss' : fr(`Salle ${Math.min(donjon.salle + 1, donjon.total)} sur ${donjon.total}`) : coordonnees(xy));
    // Dans un donjon, pas de ciel : la place va au numéro de la salle.
    ciel.hidden = !!donjon;
    poserTexte(heure, fr(`${Math.floor(t.heure)} h`));
    poserAttribut(astre, 'data-moment', t.moment);
    // Le soleil fait sa course de 6 h à 21 h ; la lune prend la suite.
    poserStyle(astre, '--course', String(Math.round(((t.heure + 24 - 6) % 24) / 15 * 100) / 100));
    dBle(String(a.ble), () => [nombreCourt(a.ble), iconeUi('ui-ble', 22), h('span.lu', null, ' Blé')]);
    poserAttribut(lieu, 'aria-label', `${endroit}${donjon ? `, ${coord.textContent}` : xy ? `, coordonnées ${xy.join(', ')}` : ''}, ${Math.floor(t.heure)} heures, ${MOMENTS[t.moment]}. ${nombre(a.ble)} Blé. Ouvrir la carte`);
    majQuete(a);
    for (const o of outils) {
      const n = o.compte(a);
      o.b.hidden = !panneauExiste(o.nom);
      o.badge.hidden = !n;
      if (n) poserTexte(o.badge, n > 99 ? '99+' : String(n));
      poserAttribut(o.b, 'aria-label', n ? `${o.texte} (${n})` : o.texte);
    }
  }
  // Les comptes changent parfois dix fois dans la même action : un seul dessin par image.
  let prevu = 0;
  const bientot = () => { if (!prevu) prevu = requestAnimationFrame(() => { prevu = 0; maj(); }); };
  const lacher = [bus.sur('compte:change', bientot), bus.sur('artisan:change', bientot), bus.sur('quete:change', bientot), bus.sur('niveau:gagne', bientot)];
  const touches = (e: KeyboardEvent) => {
    if (e.defaultPrevented || e.ctrlKey || e.metaKey || e.altKey || couche('hud').inert || (e.target as Element | null)?.matches?.('input, textarea, select')) return;
    const o = /^[1-6]$/.test(e.key) ? outils[Number(e.key) - 1] : undefined;
    if (o && !o.b.hidden) { e.preventDefault(); o.b.click(); }
  };
  addEventListener('keydown', touches);
  return { racine, maj, fermer() { removeEventListener('keydown', touches); cancelAnimationFrame(prevu); lacher.forEach(f => f()); racine.classList.add('part'); racine.inert = true; setTimeout(() => racine.remove(), 240); } };
}

export function hudExploration(visible: boolean): void {
  document.documentElement.classList.toggle('en-balade', visible);
  if (!visible) { hud?.fermer(); hud = null; return; }
  if (!hud) { hud = creer(); couche('hud').append(hud.racine); }
  hud.maj();
}
export const majHud = (): void => hud?.maj();
