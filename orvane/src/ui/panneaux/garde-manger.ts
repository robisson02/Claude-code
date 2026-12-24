// Le garde-manger : le sac d'un côté, de l'autre les étagères, communes à tous les artisans du compte.
import { son } from '../../audio';
import '../styles/artisan.css';
import { systeme } from '../../systeme';
import { grouper } from '../../systeme/signaux';
import { jeu } from '../../noyau/jeu';
import { nombre, pluriel } from '../../noyau/textes';
import type { InstanceObjet } from '../../types/etat';
import { iconeObjet, iconeUi } from '../../rendu/icones';
import { h, remplacer, type Enfant } from '../dom';
import { bouton, boutonRond, fr, prix, recherche, vide } from '../composants';
import { definirPanneau, ouvrirPanneau } from '../panneaux';
import { cherche, genreObjet, rangees, rayonDe, trier, type Rangee, type Rayon } from './artisan/objets';
import { compteurPanier, contenu, grillePanier, panierVide, vider, type Grille, type Panier } from './artisan/panier';
import { choix, deuxColonnes, dire, etatDe, garderDefilement, remplirPied, saisieBle } from './artisan/pieces';

type Cote = 'sac' | 'coffre';
interface Etat { sac: Panier; coffre: Panier; rayon: Rayon | 'tout'; mots: string; /** Le côté dont on compte le Blé. */ ble: Cote | ''; montant: number; /** Ce qui vient de changer de côté. */ arrive: { cote: Cote; refs: Set<string> } | null }

const RAYONS: [Rayon | 'tout', string][] = [['tout', 'Tout'], ['equipement', 'Équipement'], ['ressources', 'Ressources'], ['consommables', 'Consommables'], ['quete', 'Quête']];
const NOMS: Record<Cote, string> = { sac: 'Ton sac', coffre: 'Les étagères' }, VERBES: Record<Cote, string> = { sac: 'Déposer', coffre: 'Reprendre' }, FACE: Record<Cote, Cote> = { sac: 'coffre', coffre: 'sac' };
const ORDRE_RAYONS: Rayon[] = ['equipement', 'consommables', 'ressources', 'quete'];

definirPanneau({
  nom: 'garde-manger', titre: 'Garde-manger', icone: 'menu-coffre', forme: 'large',
  rendre(c) {
    const { compte } = jeu, a = jeu.artisan, e = etatDe<Etat>(c, { sac: panierVide(), coffre: panierVide(), rayon: 'tout', mots: '', ble: '', montant: 1, arrive: null }), large = deuxColonnes(c);
    const listes: Record<Cote, InstanceObjet[]> = { sac: a.sac, coffre: compte.gardeManger.objets }, ble: Record<Cote, number> = { sac: a.ble, coffre: compte.gardeManger.ble };
    const grilles: Partial<Record<Cote, Grille>> = {}, hotes: Record<Cote, HTMLElement> = { sac: h('div.volet__liste'), coffre: h('div.volet__liste') }, bourses: Partial<Record<Cote, HTMLElement>> = {};

    // Un seul côté à la fois : on dépose, ou on reprend.
    const choisir = (cote: Cote, quoi: 'objets' | 'ble') => {
      vider(e[FACE[cote]]);
      if (quoi === 'ble') { vider(e[cote]); e.ble = e.ble === cote ? '' : cote; e.montant = Math.max(1, ble[cote]); } else e.ble = '';
      for (const k of ['sac', 'coffre'] as const) { grilles[k]?.marquer(); bourses[k]?.setAttribute('aria-pressed', String(e.ble === k)); }
      pied();
    };
    const passer = (cote: Cote, l: { inst: InstanceObjet; n: number }[]) => {
      const agir = cote === 'sac' ? systeme.deposer : systeme.reprendre, passes = new Set<string>();
      grouper('garde-manger', () => { for (const x of l) { const { ref } = x.inst; if (!dire(agir(compte, a, x.inst.uid, x.n))) break; passes.add(ref); } });
      vider(e[cote]);
      if (passes.size) son.jouer('objet');
      if (passes.size) e.arrive = { cote: FACE[cote], refs: passes };
    };
    const pied = () => {
      const cote: Cote = Object.keys(e.coffre.choisis).length || e.ble === 'coffre' ? 'coffre' : 'sac';
      if (e.ble) {
        const max = ble[cote], verser = (n: number) => { if (dire((cote === 'sac' ? systeme.deposerBle : systeme.reprendreBle)(compte, a, n), `${nombre(n)} Blé ${cote === 'sac' ? 'au garde-manger' : 'dans ta bourse'}.`, 'ble')) e.ble = ''; };
        remplirPied(c, max ? [h('div.pied__objet', null, iconeUi('ui-ble', 44), h('span', null, h('strong', null, `${VERBES[cote]} du Blé`), h('small', null, cote === 'sac' ? 'Il servira à tous tes artisans.' : 'Il ira dans ta bourse.'))),
          saisieBle('Combien de Blé', Math.min(e.montant, max), max, [['La moitié', max / 2], ['Tout', max]], { cle: 'ble', poser: n => { e.montant = n; }, redessiner: pied }), bouton(VERBES[cote], { genre: 'principal', cle: 'agir', clic: () => verser(Math.min(e.montant, max)) })]
          : h('p.pied__note', null, cote === 'sac' ? 'Ta bourse est vide.' : 'Il n’y a pas de Blé sur les étagères.'));
        return;
      }
      const l = contenu(e[cote], listes[cote]), dernier = l.find(x => x.inst.uid === e[cote].dernier)?.inst ?? (l.length === 1 ? l[0]!.inst : undefined);
      if (l.length) { remplirPied(c, [dernier ? enMain(dernier) : h('p.pied__note', null, `${pluriel(l.length, 'pile')} en main.`), compteurPanier(e[cote], listes[cote], () => { grilles[cote]?.marquer(); pied(); }), bouton(l.length > 1 ? `${VERBES[cote]} (${l.length})` : VERBES[cote], { genre: 'principal', cle: 'agir', clic: () => passer(cote, l) })]); return; }
      const ressources = a.sac.filter(o => systeme.objet(o.ref).type === 'ressource');
      remplirPied(c, [h('p.pied__note', null, 'Touche un objet, ou ton Blé, pour le changer de côté.'), ressources.length ? bouton(`Ranger mes ressources (${ressources.length})`, { genre: 'cuivre', cle: 'ranger', clic: () => passer('sac', ressources.map(inst => ({ inst, n: inst.n }))) }) : null]);
    };

    const vus = (cote: Cote): Rangee[] => {
      const l = rangees(listes[cote]).filter(r => (e.rayon === 'tout' || rayonDe(r.def) === e.rayon) && (!e.mots || cherche(`${r.def.nom} ${genreObjet(r.def)}`, e.mots)));
      return cote === 'sac' ? trier(l, 'recent') : trier(l, 'nom').sort((x, y) => ORDRE_RAYONS.indexOf(rayonDe(x.def)) - ORDRE_RAYONS.indexOf(rayonDe(y.def)));
    };
    const remplir = (cote: Cote) => {
      const l = vus(cote), grille = grilles[cote] = grillePanier({ corps: hotes[cote], quitter: c.quitter }, e[cote], l, { cle: cote, tient: r => cote === 'sac' && systeme.pateresDe(a, r.inst.uid).length > 0, change: () => choisir(cote, 'objets') });
      remplacer(hotes[cote], l.length ? grille.hote : vide(e.mots || e.rayon !== 'tout' ? 'Rien ne correspond.' : cote === 'sac' ? 'Ton sac est vide. Tout est bien rangé.' : 'Les étagères sont vides. Range ici ce qui pèse dans ton sac.', cote === 'sac' ? 'menu-sac' : 'menu-coffre'));
    };
    const volet = (cote: Cote): HTMLElement => h(`section.volet.volet--${cote}`, { 'aria-label': NOMS[cote] },
      h('header.volet__tete', null, h('h3', null, NOMS[cote]), h('small', null, nombre(listes[cote].length)),
        h('button.volet__tout', { type: 'button', data: { cle: `${cote}-tout` }, 'aria-label': `Tout cocher : ${NOMS[cote]}`, hidden: !listes[cote].length, onclick: () => grilles[cote]!.tout() }, 'Tout'),
        bourses[cote] = h('button.bourse', { type: 'button', 'aria-pressed': String(e.ble === cote), 'aria-label': `${VERBES[cote]} du Blé : il y en a ${nombre(ble[cote])}`, data: { cle: `${cote}-ble` }, onclick: () => choisir(cote, 'ble') }, prix(ble[cote]))),
      hotes[cote]);

    c.bande.append(h('div.outils-liste', null, recherche(e.mots, t => { e.mots = t; for (const k of ['sac', 'coffre'] as const) { e[k].montres = 0; remplir(k); } }, 'Chercher partout'),
      choix('Rayon', RAYONS, e.rayon, rayon => { Object.assign(e, { rayon }); e.sac.montres = e.coffre.montres = 0; c.rafraichir(); }, 'rayon')));
    c.corps.append(h(`div.volets${large ? '.volets--cote' : ''}`, null, volet('sac'), volet('coffre')));
    for (const k of ['sac', 'coffre'] as const) { remplir(k); garderDefilement(c, hotes[k], `y-${k}`); }
    pied();
    if (e.arrive) {
      const { cote, refs } = e.arrive, uids = new Set(listes[cote].filter(o => refs.has(o.ref)).map(o => o.uid)), arrives = [...hotes[cote].querySelectorAll<HTMLElement>('.case-objet')].filter(b => uids.has(b.dataset.uid!));
      for (const b of arrives) b.classList.add('case-objet--arrive');
      arrives[0]?.scrollIntoView({ block: 'nearest' });
      e.arrive = null;
    }
  }
});

const enMain = (inst: InstanceObjet): Enfant => {
  const def = systeme.objet(inst.ref);
  return h('div.pied__objet', null, iconeObjet(def, 44), h('span', null, h('strong', null, fr(def.nom)), h('small', null, `${genreObjet(def)}, niveau ${def.niveau}`)),
    boutonRond('menu-oeil', fr(`Voir la fiche : ${def.nom}`), () => { void ouvrirPanneau('fiche-objet', { uid: inst.uid }); }, { taille: 30, cle: 'fiche' }));
};
