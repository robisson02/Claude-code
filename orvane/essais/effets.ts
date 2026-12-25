// Page d'essai des effets et de ce qui se pose au sol.
//   /essais/effets.html                                   : tout essayer au doigt
//   /essais/effets.html?joue=sort:distance:F:0.6&t=180    : un effet figé à 180 ms
//   /essais/effets.html?joue=sol:nappe:F:ennemi&t=900     : ce qui reste posé au sol (nappe, piege, fournee, graine, ustensile, case:<aspect>), à l'heure voulue
//   /essais/effets.html?planche=impacts                   : une planche de vignettes (liste dans PLANCHES), ou une liste « effet@instant,effet@instant »
// Autres réglages : qualite=basse, reduit=1, carte=champs (sol vert) ou un identifiant de carte, dore=1 (Coup de maître), zoom=1, nu=1 (terrain plat et vide).
import * as Phaser from 'phaser';
import type { ObjetAuSol } from '../src/combat/types';
import type { CarteJouable } from '../src/types/api';
import type { Case, ElementSort } from '../src/types/commun';
import type { EtatId } from '../src/types/contenu';
import { monde } from '../src/monde';
import { D } from '../src/donnees';
import { VueCarte } from '../src/rendu/carte';
import { type Geste, Effets } from '../src/rendu/effets';
import { semer } from '../src/rendu/fx/nuee';
import { chargerAtlas, image } from '../src/rendu/images';
import { ObjetsAuSol } from '../src/rendu/objets-sol';
import { creerEcran } from '../src/rendu/ecran';
import { compterDessins } from './compteur';

const q = new URLSearchParams(location.search), num = (n: string, d: number) => Number(q.get(n) ?? d), E: ElementSort[] = ['F', 'E', 'T', 'S', 'C', 'N'];
const ETATS: EtatId[] = ['brule', 'ramolli', 'enracine', 'plante', 'glissant', 'derobe', 'nappe', 'fume', 'attendri', 'affine', 'feve', 'maree-haute', 'maree-basse', 'etourdi', 'invulnerable', 'silence', 'marque', 'pesant', 'aveugle'];
const a = (l: string[], t: number[]) => l.flatMap(x => t.map(k => `${x}@${k}`));
const PLANCHES: Record<string, string[]> = {
  impacts: a(E.map(e => `impact:${e}:0.45`), [50, 130, 250, 430]), forts: a(E.map(e => `impact:${e}:1`), [50, 130, 250, 430]), maitre: a(E.map(e => `maitre:${e}:0.7`), [50, 130, 250, 430]),
  corps: a(E.map(e => `sort:corps:${e}:0.5`), [60, 90, 125, 200]), distance: a(E.map(e => `sort:distance:${e}:0.5`), [100, 180, 260, 340]), zone: a(E.map(e => `sort:zone:${e}:0.5`), [140, 300, 420, 560]),
  soutien: a(E.map(e => `sort:soutien:${e}`), [80, 180, 320, 480]), pose: a(E.map(e => `sort:pose:${e}`), [90, 180, 280, 420]),
  vie: ['soin@120', 'soin@300', 'soin@550', 'soin@850', 'bouclier@100', 'bouclier@230', 'bouclier@420', 'bouclier@750', 'chute@60', 'chute@180', 'chute@400', 'chute@750', 'chute:grand@60', 'chute:grand@300', 'chute:grand@650', 'chute:grand@950', 'apparition@80', 'apparition@200', 'apparition@320', 'apparition@520', 'ecrasement@60', 'ecrasement@200', 'rebond:C@60', 'rebond:F@110'],
  sol: E.map(e => `sol:nappe:${e}@1500`).concat(E.map(e => `sol:nappe:${e}:ennemi@1500`), ['sol:nappe:N:soin@1500', 'sol:nappe:F:dernier@2500', 'sol:piege:T@1500', 'sol:piege:E:carre@1500', 'sol:fournee:F:2@1500', 'sol:fournee:S:1@1500', 'sol:graine:T:1@1500', 'sol:graine:C:1@1500', 'sol:ustensile:E@1500']),
  cases: ['danger', 'sur', 'brulure', 'glace', 'danger:parking', 'parking', 'plaque', 'ombre', 'lumiere', 'lumiere-basse', 'rayon-de-soleil', 'volet-ferme', 'cordon-de-volet', 'etiquette-invendu', 'taupiniere-marchande', 'taupiniere-marchande-ouverte', 'brique-de-lait', 'lanterne-allumee', 'lanterne-eteinte', 'coup-de-coeur', 'arrivage-perceuse', 'case-basse', 'mot-inconnu', 'courant-d-air', 'etal-rouvert', 'brasero', 'butte-rocher', 'gros-lot-colis', 'rocher-de-la-salle', 'tas-de-pommes-de-terre', 'nid-tas-de-brindilles', 'pont-de-caramel', 'pont-de-caramel-fendu', 'danger-moutarde', 'sur-bulle', 'eau-du-circuit-est', 'fil-mycelium', 'terre-nette', 'gueule-noire', 'abri-menton', 'danger-soldes'].map(x => `sol:case:${x}@1500`),
  etale: a(['sol:nappe:E~0,0', 'sol:nappe:F~0,0', 'sol:nappe:N~0,0', 'sol:fournee:F:3'], [60, 140, 240, 420]),
  etats: ETATS.flatMap(e => [`etat:${e}@220`, `etat:${e}@600`]), nappes: a(E.map(e => `poser:nappe:${e}`), [60, 160, 320]).concat(a(['poser:piege:T', 'poser:fournee:F', 'poser:graine:T', 'poser:ustensile:N'], [160, 340])),
  gestes: a(['lucidite>lui', 'voeux-offerts>zone', 'courant>lui', 'ole-torchon>lui', 'boutique-ouvre>lui', 'champi-gnon>lui', 'garde>lui', 'compte>lui', 'fil-coupe>lui', 'pousse-boutique>zone', 'ficelle-casse>lui', 'dechire-carton>lui', 'dechire-film>lui', 'dechire-blister>lui', 'dechire-polystyrene>lui', 'dechire-bulle>lui', 'dechire-sachet>lui', 'biscuit-sort>lui', 'boite-pliee>lui', 'renvoi-film>lui', 'sachet-vole'].map(n => `boss:${n}`), [110, 240, 400]),
  gestes2: a(['bulle-pop>zone', 'colis-tombe>zone', 'carton-livre>lui', 'volet-ouvert>zone', 'grille>lui', 'miettes>lui', 'brume-tombe>zone', 'brume-dissipee>lui', 'oreilles>lui', 'rire-apaise>lui', 'hurle-le-tube>zone', 'hurle-larsen>lui', 'rire-etrangle', 'chute-objet>lui', 'poudre-miettes>lui', 'chute-brindille>lui', 'envol-moineau', 'tic-du-pied>lui', 'garde-balancier>lui', 'sac-vole>lui', 'sac-en-joue>lui', 'rat-fle>zone', 'recrache>zone', 'trone-casse>lui', 'sac-rendu>lui'].map(n => `boss:${n}`), [110, 240, 400]),
  boss: ['hurlement', 'coup-de-soldes', 'etiquette', 'rate', 'grignote', 'terre-sortie', 'terre-plonge', 'terre-creuse', 'ruee', 'eblouie', 'choc-bosse', 'terrain:plein', 'terrain:vide', 'cloche', 'porte', 'filet', 'saut', 'appel', 'vague', 'inconnu'].flatMap(b => [`boss:${b}@160`, `boss:${b}@360`])
};

if (q.has('reduit')) document.documentElement.classList.add('calme'); // le réglage « animations réduites » de l'interface
const nom = q.get('planche'), planche = nom ? PLANCHES[nom] ?? nom.split(',') : null, boite = document.getElementById('t')!, menu = document.getElementById('m')!;
if (planche) boite.classList.add('vignette');
const ecran = creerEcran('t', {
  async create(this: Phaser.Scene) {
    const id = q.get('carte') ?? 'sables-d-olonne.dune-part', vraie = id.includes('.'), carte: CarteJouable = vraie ? monde.carte(id) : await (await fetch(`/essais/cartes/${id}.json`)).json(), biome = { ...D.zone(vraie ? carte.zone : 'sables-d-olonne').biome, ...(vraie ? {} : { flancs: 'terre' }) };
    if (q.has('nu')) { carte.decors = []; carte.relief = carte.relief.map(l => l.map(() => 0)); } // un terrain plat et vide, pour bien voir
    await chargerAtlas(this, ['c-pres-sales', 'c-sables-d-olonne', 'c-gorges-du-lardon', 'c-grande-savarine', 'c-monts-d-or', 'c-nationale-sept-epices', 'icones-objets']);
    const v = await VueCarte.ouvrir(this, carte, biome, { qualite: (q.get('qualite') ?? 'haute') as 'haute', densite: ecran.densite }), fx = new Effets(v), sol = new ObjetsAuSol(v);
    // Un coin bien dégagé, près du milieu
    const plein = new Set(carte.decors.filter(d => d.bloquant).map(d => d.case.join())), libre = (c: Case) => v.terrain(c) === 'sol' && !plein.has(c.join()), mx = carte.boite.x + carte.boite.w / 2, my = carte.boite.y + carte.boite.h / 2;
    let C: Case = carte.depart, mieux = -1e9;
    for (let y = 3; y < carte.hauteur - 3; y++) for (let x = 3; x < carte.largeur - 3; x++) { let n = 0; for (let j = -4; j <= 4; j++) for (let i = -4; i <= 4; i++) if (Math.abs(i) + Math.abs(j) < 6 && libre([x + i, y + j])) n++; const p = v.point([x, y]), s = n * 6 - Math.hypot(p.x - mx, p.y - my) * 0.06 - 8 * Math.abs(v.relief([x, y]) - v.relief([x + 2, y - 2])); if (s > mieux) { mieux = s; C = [x, y]; } }
    // dc=-4,4 : décale la scène de quelques cases
    const dc = (q.get('dc') ?? (vraie ? '0,0' : '-4,3')).split(',').map(Number); C = [C[0] + dc[0]!, C[1] + dc[1]!];
    const e = num('ecart', 1), A: Case = [Math.round(C[0] - e), Math.round(C[1] + e)], B: Case = [Math.round(C[0] + e), Math.round(C[1] - e)];
    const moi = v.ajouter('moi', { avant: image('bouc-emissaire')!, hauteur: 88 }, { case: A, camp: 'ami', regard: 'NE' }), lui = v.ajouter('lui', { avant: image(q.get('cible') ?? 'mouton-sale')!, hauteur: num('taille', 84) }, { case: B, camp: 'ennemi', regard: 'SO' });
    moi.orienter('NE'); lui.orienter('SO'); moi.anneau(true); lui.anneau(true); lui.barreDeVie(0.6); moi.barreDeVie(1);
    const m = v.point(C); v.camera.debord = 400; v.camera.poser(m.x, m.y - 34, num('zoom', planche ? 1 : 1.05));
    const croix = (c: Case, n: number): Case[] => { const o: Case[] = []; for (let y = -n; y <= n; y++) for (let x = -n; x <= n; x++) if (Math.abs(x) + Math.abs(y) <= n && libre([c[0] + x, c[1] + y])) o.push([c[0] + x, c[1] + y]); return o; };
    const zone = croix(B, num('rayon', 1));

    let serie = 0;
    const jouer = async (s: string): Promise<void> => {
      const n = serie;
      const [verbe, x = '', y = '', z = ''] = s.split(':'), el = (E.includes(x as 'F') ? x : 'N') as ElementSort;
      switch (verbe) {
        case 'impact': case 'maitre': fx.impact(lui.coeur, el, Number(y || 0.5), verbe === 'maitre' || q.has('dore')); break;
        case 'sort': {
          const g: Geste = { de: moi.coeur, vers: x === 'soutien' && q.has('soi') ? moi.coeur : lui.coeur, element: y as ElementSort, genre: x as Geste['genre'], maitre: q.has('dore'), cases: zone, sortId: 'essai' };
          await fx.lancer(g); if (n !== serie) return;
          if (x === 'corps' || x === 'distance') fx.impact(lui.coeur, y as ElementSort, Number(z || 0.5), q.has('dore')); else if (x === 'zone' && z) fx.impact(lui.coeur, y as ElementSort, Number(z), q.has('dore')); break;
        }
        case 'soin': fx.soin(lui.coeur, 0.5); break; case 'bouclier': fx.bouclier(lui.pieds); break; case 'etat': fx.etat(lui.coeur, x as EtatId); break;
        case 'poser': fx.poser(x === 'nappe' ? zone : [C], y as ElementSort, x as ObjetAuSol['quoi']); break;
        case 'ecrasement': fx.ecrasement(lui.coeur); break; case 'chute': fx.chute(lui.pieds, x === 'grand'); break; case 'apparition': fx.apparition(lui.pieds); break;
        case 'rebond': await fx.rebond(moi.coeur, lui.coeur, el); break; case 'boss': { const [nom = '', ou = ''] = s.slice(5).split('>'); await fx.boss(nom, moi.pieds, ou === 'lui' ? [B] : ou === 'moi' ? [A] : ou === 'zone' || (!ou && /terre|terrain|vague|appel|filet|ruee|choc|saut|inconnu/.test(nom)) ? zone : []); break; }
        case 'sol': sol.maj(s.slice(4).split('+').map((d, i) => objet(d, i))); break;
        case 'rien': break;
      }
    };
    /** Un objet au sol écrit en court : nappe:F:ennemi, fournee:F:2, case:danger… ; « ~4,-2 » le décale de quelques cases. */
    const objet = (d: string, i: number): ObjetAuSol => {
      const [mots = '', decale = '0,0'] = d.split('~'), [ex = 0, ey = 0] = decale.split(',').map(Number), [quoi = 'nappe', x = 'F', ...reste] = mots.split(':'), special = quoi === 'case', plus = reste.join(':'), n = parseInt(plus) || 0, ici: Case = !d.includes('~') && (quoi === 'nappe' || quoi === 'ustensile') ? B : C, ou: Case = [ici[0] + ex, ici[1] + ey], large = num('rayon', 1);
      return {
        id: `${d}-${i}`, quoi: (special ? 'case-speciale' : quoi) as ObjetAuSol['quoi'], poseur: 'moi', camp: special || plus.includes('ennemi') ? 'monstres' : 'artisans', sortId: 'essai', nom: d, element: (special ? 'N' : x) as ElementSort, case: ou,
        cases: quoi === 'nappe' ? (plus.includes('terrain') ? croix(ou, 9) : croix(ou, large)) : special && !/taup|cordon|etiq|brique|lanterne|coeur|arrivage|etal|brasero|rocher|lot|pommes|nid|pont|bulle|gueule/.test(x + plus) ? croix(ou, large) : [ou], tours: plus.includes('dernier') ? 2 : n || 2, reste: plus.includes('dernier') ? 1 : n || 2, declenche: null,
        zone: quoi === 'piege' ? { forme: plus.includes('carre') ? 'carre' : plus.includes('croix') ? 'croix' : 'case', taille: 1 } : quoi === 'fournee' ? { forme: 'croix', taille: 2 } : quoi === 'ustensile' ? { forme: 'rond', taille: 1, tailleMin: 1 } : null,
        touche: plus.includes('soin') ? 'allies' : 'ennemis', effets: special ? [{ type: 'degats' } as never] : [], cache: quoi === 'piege', entite: null, ...(special ? { aspect: [x, ...reste].join(':') } : {})
      };
    };
    /** Remet tout à zéro, joue l'effet et l'arrête à l'instant voulu. */
    const figer = async (s: string, t: number): Promise<void> => {
      serie++; fx.vider(); fx.figer(true); sol.vider(); sol.figer(true); semer(num('graine', 7)); void jouer(s);
      for (let k = 0; k < t; k += 16) { fx.avancer(Math.min(16, t - k)); sol.avancer(Math.min(16, t - k)); await null; }
    };
    const dessins = compterDessins(this.game);
    let n = 0, somme = 0, lent = 0, plus = 0;
    this.events.on('update', (t: number, dt: number) => { v.maj(t, dt); n++; somme += dt; lent = Math.max(lent, dt); plus = Math.max(plus, fx.vivantes); });
    Object.assign(window, { v, fx, sol, ecran, jouer, figer, zone, A, B, C, moi, lui, mesures: () => ({ images: Math.round(1000 * n / somme), objets: this.children.length, dessins: dessins(), vivantes: fx.vivantes, auPlus: plus }) });

    if (planche) {
      const [w, h] = [300, 240], cols = num('colonnes', Math.max(1, Math.floor(innerWidth / w))), p = Object.assign(document.createElement('canvas'), { id: 'p', width: cols * w, height: Math.ceil(planche.length / cols) * h }), g = p.getContext('2d')!;
      document.body.append(p); g.font = '600 12px system-ui'; let i = -1;
      const suivant = async () => { if (++i < planche.length) { const [s, t] = planche[i]!.split('@'); await figer(s!, Number(t ?? 150)); } else Object.assign(window, { pret: true }); };
      await suivant();
      this.game.events.on('postrender', () => {
        if (i >= planche.length) return;
        const X = i % cols * w, Y = Math.floor(i / cols) * h; g.drawImage(this.game.canvas, X, Y, w, h);
        g.fillStyle = 'rgba(0,0,0,.6)'; const l = `${planche[i]!}  ·${fx.vivantes}`; g.fillRect(X, Y, g.measureText(l).width + 10, 17); g.fillStyle = '#fff'; g.fillText(l, X + 5, Y + 12.5); g.strokeStyle = '#000'; g.strokeRect(X + 0.5, Y + 0.5, w - 1, h - 1);
        void suivant();
      });
      return;
    }
    if (q.has('joue')) { if (q.has('t')) await figer(q.get('joue')!, num('t', 0)); else { const boucle = () => { void jouer(q.get('joue')!); setTimeout(boucle, num('tous', 1400)); }; boucle(); } }
    else {
      const bouton = (t: string, f: () => void) => { const b = document.createElement('button'); b.textContent = t; b.onclick = f; menu.append(b); };
      let el: ElementSort = 'F'; const choix = document.createElement('select'); for (const x of E) choix.append(new Option(x, x)); choix.onchange = () => { el = choix.value as ElementSort; }; menu.append(choix);
      for (const x of ['corps', 'distance', 'zone', 'soutien', 'pose']) bouton(x, () => void jouer(`sort:${x}:${el}:0.5`));
      bouton('maître', () => void jouer(`maitre:${el}:0.8`)); for (const x of ['soin', 'bouclier', 'chute', 'apparition', 'ecrasement']) bouton(x, () => void jouer(x)); bouton('nappe', () => void jouer(`poser:nappe:${el}`)); bouton('rebond', () => void jouer(`rebond:${el}`));
      const AU_SOL = ['nappe', 'nappe:ennemi', 'piege:croix', 'fournee:2', 'fournee:1', 'graine:1', 'ustensile'], CASES = PLANCHES['cases']!.map(x => x.split('@')[0]!); let p1 = 0, p2 = 0;
      bouton('au sol', () => { const [quoi, ...r] = AU_SOL[p1++ % AU_SOL.length]!.split(':'); void jouer(`sol:${[quoi, el, ...r].join(':')}`); }); bouton('case de boss', () => void jouer(CASES[p2++ % CASES.length]!)); bouton('sol net', () => sol.maj([]));
      let k = 0; bouton('état suivant', () => void jouer(`etat:${ETATS[k++ % ETATS.length]}`)); let b = 0; const tousBoss = PLANCHES['boss']!.filter((_, i) => !(i & 1)); bouton('boss suivant', () => void jouer(tousBoss[b++ % tousBoss.length]!.split('@')[0]!));
    }
    setTimeout(() => Object.assign(window, { pret: true }), 200);
  }
});
