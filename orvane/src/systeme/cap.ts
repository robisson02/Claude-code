// Le cap : où mène la quête suivie. Ce qu'il reste à faire devient un lieu, et ce qu'on y cherche ; la boussole de l'écran le montre.
import { D } from '../donnees';
import { estChezSoi } from '../donnees/chez-soi';
import { monde } from '../monde';
import type { Cap, Cible } from '../types/api';
import type { CarteDef, ObjectifDef, QueteDef, ZoneDef } from '../types/contenu';
import type { Artisan, Compte } from '../types/etat';
import { capDeLaChasse } from './chasse';
import { capDesPrimes } from './primes';
import { brigade } from './compte';
import { visite } from './donjons';
import { compter } from './objets';
import { compteDe } from './outils';
import { aRendre, defQuete, pnjDeFin, progression, quetesARendre, quetesEnCours, quetesProposees, quiDefie, quiMeneA } from './quetes';
import { repere } from './repere';
import { villageDe } from './voyage';

const chez = (pnj: string | undefined): Cible[] => (pnj && D.existe('pnj', pnj) ? [{ cartes: [D.pnj(pnj).carte], pnj }] : []);
const porteDe = (donjon: string | undefined): Cible[] => (donjon && D.existe('donjon', donjon) ? [{ cartes: [D.donjon(donjon).porte.carte], porte: donjon }] : []);
/** On entre avec une clé : si personne ne l'a dans la brigade et qu'aucune visite n'attend, on mène d'abord à qui la vend. */
function entree(donjon: string | undefined, artisan: Artisan): Cible[] {
  const porte = porteDe(donjon), compte = compteDe(artisan);
  if (!porte.length || !donjon) return porte;
  const { cle, zone: pays } = D.donjon(donjon), v = compte && visite(compte);
  if (!D.existe('objet', cle) || (v && v.donjon.id === donjon && v.type !== 'fini') || (compte ? brigade(compte) : [artisan]).some(a => compter(a, cle) > 0)) return porte;
  const guichet = sources(cle, pays, artisan);
  return guichet.length ? guichet : porte;
}
const zone = (id: string | null | undefined): ZoneDef[] => (id && D.existe('zone', id) ? [D.zone(id)] : []);
const DEHORS: readonly CarteDef['role'][] = ['sauvage', 'remarquable', 'entree-donjon', 'ile'];
/** Là où des groupes se promènent, quels qu'ils soient. */
const promenades = (l: readonly ZoneDef[]): Cible[] => { const cartes = l.flatMap(z => z.cartes).filter(c => DEHORS.includes(c.role)).map(c => c.id); return cartes.length ? [{ cartes, monstres: [] }] : []; };

/** Les cartes où ces monstres se promènent. Les sbires n'ont pas de pays : on les trouve sur les cartes envahies, d'où ils chassent les bêtes du pays tant qu'il n'est pas libéré. */
function chasse(ids: readonly string[], ici: string | null, artisan: Artisan): Cible[] {
  return ids.flatMap(id => {
    // Au bout de son donjon ; sans donjon, chez qui le défie
    if (D.existe('boss', id)) { const d = D.tout.donjons.find(x => x.boss === id); return d ? entree(d.id, artisan) : quiMeneA(`combat:${id}`).flatMap(p => chez(p)); }
    if (!D.existe('monstre', id)) return [];
    const m = D.monstre(id), libre = !!compteDe(artisan)?.monde.zonesLiberees[m.zone ?? ''], cartes = zone(m.zone ?? ici).flatMap(z => z.cartes).filter(c => DEHORS.includes(c.role) && (m.zone ? libre || !c.groupes?.envahie : c.groupes?.envahie)).map(c => c.id);
    return cartes.length ? [{ cartes, monstres: [id] }] : [];
  });
}
/** Chez qui un sbire attend qu'on le démasque, dans le pays de la quête. */
function surParole(monstre: string, ici: string | null, artisan: Artisan): Cible[] {
  const compte = compteDe(artisan);
  return compte ? quiDefie(compte, artisan, monstre).filter(p => zone(ici).some(z => z.cartes.some(c => c.id === D.pnj(p).carte))).flatMap(p => chez(p)) : [];
}
function cueillette(ressource: string, ici: string | null): Cible[] {
  const pays = [...zone(ici), ...D.tout.zones.filter(z => z.id !== ici)].filter(z => z.cartes.some(c => c.recoltes?.some(r => r.ressource === ressource)) || z.recoltes.some(r => r.ressource === ressource));
  const cartes = pays.slice(0, 1).flatMap(z => z.cartes.filter(c => monde.pousses(c.id).some(r => r.ressource === ressource)).map(c => c.id));
  return cartes.length ? [{ cartes, ressource }] : [];
}
/** Où un objet se trouve : sur des monstres, dans la nature, sur un étal, sinon en le fabriquant. Le pays de la quête d'abord. */
function sources(objet: string, ici: string | null, artisan: Artisan, n = 1, dejaVus: readonly string[] = []): Cible[] {
  const porteurs = D.tout.monstres.filter(m => m.butin.some(b => b.objet === objet)), duPays = porteurs.filter(m => m.zone === ici);
  const chasser = chasse((duPays.length ? duPays : porteurs.filter(m => !m.rare)).map(m => m.id), ici, artisan);
  const cueillir = D.tout.recoltes.filter(r => r.objet === objet).flatMap(r => cueillette(r.id, ici));
  const vendeurs = D.tout.boutiques.filter(b => b.articles.some(a => a.objet === objet)).flatMap(b => D.tout.pnj.filter(p => p.boutique === b.id)), voisins = vendeurs.filter(p => zone(ici).some(z => z.cartes.some(c => c.id === p.carte)));
  const etals = (voisins.length ? voisins : vendeurs).flatMap(p => chez(p.id)).map((c): Cible => ({ ...c, etal: true, achat: objet }));
  const tout = [...chasser, ...cueillir, ...etals];
  return tout.length ? tout : D.tout.recettes.some(r => r.objet === objet) && !dejaVus.includes(objet) ? confection(objet, n, ici, artisan, dejaVus) : [];
}
/** De quoi fabriquer : les ingrédients qui manquent se trouvent d'abord ; tout réuni, on mène à l'établi. */
function confection(objet: string | undefined, n: number, ici: string | null, artisan: Artisan, dejaVus: readonly string[] = []): Cible[] {
  const r = D.tout.recettes.find(x => x.objet === objet), fois = r ? Math.ceil(n / Math.max(1, r.quantite)) : 0;
  const manque = (r?.ingredients ?? []).flatMap(i => { const x = i.n * fois - compter(artisan, i.objet); return x > 0 ? sources(i.objet, ici, artisan, x, [...dejaVus, r!.objet]) : []; });
  return manque.length ? manque : atelier(ici, artisan);
}
/** Ce qu'il faut porter : c'est déjà dans le sac, ou bien là où on se le procure. */
function habits(o: Extract<ObjectifDef, { type: 'equiper' }>, ici: string | null, artisan: Artisan): Cible[] {
  const voulus = o.objet ? [o.objet] : o.panoplie && D.existe('panoplie', o.panoplie) ? D.panoplie(o.panoplie).pieces : [], auSac = voulus.find(v => compter(artisan, v) > 0);
  return auSac ? [{ cartes: [artisan.position.carte], porter: auSac }] : voulus.filter(v => !Object.values(artisan.equipement).some(p => p?.ref === v)).flatMap(v => sources(v, ici, artisan));
}
/** Qui tient boutique dans le pays de la quête. */
const marchands = (ici: string | null): Cible[] => zone(ici).flatMap(z => D.tout.pnj.filter(p => p.boutique && z.cartes.some(c => c.id === p.carte)).flatMap(p => chez(p.id))).map(c => ({ ...c, etal: true }));
/** Chaque village a son établi : celui où l'on est, ou ceux du pays de la quête. On n'envoie pas au loin qui débute, même si c'est plus court. */
function atelier(ici: string | null, artisan: Artisan): Cible[] {
  // Chez soi, on a le sien
  if (estChezSoi(artisan.position.carte)) return [{ cartes: [artisan.position.carte], etabli: true }];
  const villages = (l: readonly ZoneDef[]) => l.flatMap(z => z.cartes.filter(c => c.role === 'village').map(c => c.id)), tous = villages(D.tout.zones), pays = villages(zone(ici));
  return [{ cartes: pays.length ? tous.filter(c => pays.includes(c) || c === artisan.position.carte) : tous, etabli: true }];
}

/** `reste` : combien il en manque encore. */
function ciblesDe(o: ObjectifDef, q: QueteDef, artisan: Artisan, reste: number): Cible[] {
  switch (o.type) {
    case 'parler': case 'duel': return chez(o.pnj);
    case 'visiter': return [{ cartes: [o.carte] }];
    case 'rapporter': return compter(artisan, o.objet) >= o.n ? chez(o.a ?? q.donneur) : sources(o.objet, q.zone, artisan, o.n - compter(artisan, o.objet));
    case 'tuer': {
      const defi = o.monstre ? surParole(o.monstre, q.zone, artisan) : [];
      if (defi.length) return defi;
      return chasse(o.monstre ? [o.monstre] : D.tout.monstres.filter(m => !m.rare && m.famille === o.famille && (m.zone === q.zone || !m.zone)).map(m => m.id), q.zone, artisan);
    }
    case 'vaincre-groupe': return promenades(zone(q.zone));
    // Le geste du métier se fait dans n'importe quel combat : on mène aux monstres à sa mesure
    case 'geste': return promenades(D.tout.zones.filter(z => z.niveaux && z.niveaux[0] <= artisan.niveau + 2 && z.niveaux[1] >= artisan.niveau - 3));
    case 'vaincre-boss': return chasse([o.boss], q.zone, artisan);
    case 'donjon': return entree(o.donjon, artisan);
    case 'recolter': return o.ressource ? cueillette(o.ressource, q.zone) : [];
    case 'fabriquer': return confection(o.objet, reste, q.zone, artisan);
    case 'voyager': return D.tout.zones.flatMap(z => z.passages).filter(p => p.moyen === o.moyen).map(p => ({ cartes: [p.carte], passage: p.id }));
    case 'equiper': return habits(o, q.zone, artisan);
    // Une piste ouverte passe avant la quête (capDeLaChasse) : ici, il reste à en demander une
    case 'chasse': return quiMeneA('ouvrir:chasse').flatMap(p => chez(p));
    case 'ville': return o.geste === 'acheter' || o.geste === 'vendre' ? marchands(q.zone) : o.geste === 'concours' || o.geste === 'prime' ? quiMeneA(o.geste === 'prime' ? 'ouvrir:primes' : 'ouvrir:concours').flatMap(p => chez(p)) : [];
    default: return [];
  }
}
/** Ce que la quête attend encore, dans l'ordre des objectifs ; prête à rendre, celui ou celle à qui la dire ; pas encore prise, qui la donne. */
export function ciblesDeQuete(artisan: Artisan, id: string): Cible[] {
  const q = defQuete(id), p = q && progression(artisan, id);
  if (!q) return [];
  if (!p) return chez(q.donneur);
  if (aRendre(artisan, id)) return [...chez(pnjDeFin(q)[0]), ...chez(q.donneur)].slice(0, 1);
  // Ce qui manque d'abord ; tout réuni, ceux à qui le remettre
  const manque = p.objectifs.filter(o => o.fait < o.total), suite = manque.length ? manque : p.objectifs.filter(o => o.aDonner);
  const reste = suite.flatMap(o => ciblesDe(o.def, q, artisan, o.total - o.fait).map((c): Cible => (suite.length > 1 ? { ...c, objectif: p.objectifs.indexOf(o) } : c)));
  // « Acheter quelque chose » et « acheter ce sel » chez la même personne : le second dit tout
  if (reste.length) return reste.filter(c => !c.etal || c.achat || !reste.some(d => d.achat && d.pnj === c.pnj));
  const village = q.zone ? villageDe(q.zone) : null;
  return village ? [{ cartes: [village] }] : [];
}

/** Les bêtes que les quêtes en cours de la brigade viennent chercher sur cette carte : une liste par objectif, où n'importe laquelle convient ; la quête suivie d'abord. */
export function proies(compte: Compte, carte: string): string[][] {
  return brigade(compte).flatMap(a => quetesEnCours(a).flatMap(q => (progression(a, q.id)?.objectifs ?? []).flatMap(o => {
    if (o.fait >= o.total || (o.def.type !== 'tuer' && o.def.type !== 'rapporter')) return [];
    const cibles = ciblesDe(o.def, q, a, o.total - o.fait), ici = cibles.filter(c => c.cartes.includes(carte)).flatMap(c => c.monstres ?? []);
    // Ce qui se cueille ou s'achète aussi n'a pas besoin qu'une bête vienne exprès
    return ici.length && cibles.every(c => c.monstres) ? [ici] : [];
  })));
}

/** Les cartes où l'on vient de chercher en vain ce qu'attend l'étape : la boussole fait le tour du pays, au lieu d'aller et venir entre deux cartes vides. */
const recherches = new WeakMap<Compte, { cle: string; vaines: Map<string, number> }>();
/** Secondes de jeu avant d'y retourner : les groupes et les récoltes sont revenus. */
const OUBLI = 300;

/** Vers où marcher : le repère posé sur la carte du monde, la chasse aux Tresses d'or ou la Mise à prix que l'on suit, puis la quête ; sans elle, qui propose la suite de l'histoire. `present` dit si la cible se voit vraiment sur cette carte. */
export function cap(compte: Compte, artisan: Artisan, present: (c: Cible) => boolean = () => true): Cap | null {
  // Dans un donjon, on avance de salle en salle ; dehors, même avec une visite ouverte, la boussole ramène à la porte
  if (visite(compte)?.dedans) return null;
  const suivie = artisan.queteSuivie && progression(artisan, artisan.queteSuivie) ? artisan.queteSuivie : null, ici = artisan.position.carte;
  const but = repere(compte), chemin = but && monde.route(compte, ici, [but]);
  if (but && chemin) return { quete: null, etat: 'repere', cible: { cartes: [but] }, route: chemin };
  const piste = capDeLaChasse(compte, ici) ?? capDesPrimes(compte, ici);
  if (piste) return piste;
  // Les premiers pas laissés de côté ne rappellent pas en arrière qui a déjà pris l'histoire
  const suite = suivie ? undefined : quetesProposees(compte, artisan).filter(q => (q.type === 'didacticiel' || q.type === 'principale') && chez(q.donneur).length).sort((a, b) => b.niveau - a.niveau)[0], quete = suivie ?? suite?.id;
  if (!quete) return null;
  const cibles = ciblesDeQuete(artisan, quete), rendre = !!suivie && quetesARendre(artisan).some(q => q.id === quete), commun = { quete, etat: suite ? 'prendre' : rendre ? 'rendre' : 'suivre' } as const;
  // Ici d'abord : ce qui se voit sur la carte passe avant un trajet
  const la = cibles.find(c => c.cartes.includes(ici) && present(c));
  if (la) return { ...commun, cible: la, route: null };
  const cle = `${artisan.id}/${quete}/${artisan.quetes[quete]?.etape ?? ''}`, { temps } = compte.monde;
  let r = recherches.get(compte);
  if (r?.cle !== cle) recherches.set(compte, (r = { cle, vaines: new Map() }));
  const { vaines } = r;
  for (const [c, t] of vaines) if (t > temps || temps - t > OUBLI) vaines.delete(c);
  if (cibles.some(c => c.cartes.includes(ici))) vaines.set(ici, temps);
  const trajet = (sauf: (c: string) => boolean) => cibles.flatMap(cible => { const r = monde.route(compte, ici, cible.cartes.filter(c => c !== ici && !sauf(c))); return r ? [{ cible, route: r }] : []; }).sort((a, b) => a.route.cartes - b.route.cartes)[0];
  let t = trajet(c => vaines.has(c));
  // Tout le pays est vu : on repart pour un tour
  if (!t && vaines.size) { vaines.clear(); t = trajet(() => false); }
  return t ? { ...commun, ...t } : null;
}
