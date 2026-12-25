// Ce qu'un module de boss voit du combat, et ce qu'il peut y faire. Une action impossible ne fait rien : jamais d'erreur.
import { D } from '../../donnees';
import type { Case } from '../../types/commun';
import type { Brique, MonstreDef } from '../../types/contenu';
import { aleaDe, arrondi, borne, copie, copieCase, distance, estCase, meme, prochainId, typo } from '../base';
import { heureDePointe } from '../constantes';
import { effacerTraces } from '../chute';
import { nombre, orienter, trouver, vivantsDe } from '../combattants';
import { entrerDansLaFrise } from '../commis';
import { calculerDegats, infliger, soigner } from '../degats';
import { entreeCase } from '../deplacement';
import { contexte, pousser } from '../effets';
import { appliquerRetrait, filtrerEtats, poserEtat } from '../etats';
import { casesZone, normaliserZone, occupantReel, plusProche, praticable, terrain } from '../grille';
import type { Acteur, Etat, ObjetSol } from '../interne';
import { modifierActeur } from '../modificateurs';
import { acteurDeMonstre, adaptationBoss, convertirPuissance, instancierMonstre } from '../monstres';
import { retirerObjet } from '../poses';
import { normaliserBriques } from '../sorts';
import type { ActionsBoss, Combattant, ContexteBoss, Evenement } from '../types';
import { apresDeplacement, avertir } from './crochets';

/** Monstres debout au plus, renforts compris. */
const MONSTRES_DEBOUT_MAX = 14;

export interface Liaison {
  ctx: ContexteBoss;
  /** Le même, dont les actions ne font rien (aperçus et calculs de l'IA). */
  muet: ContexteBoss;
  /** Événements de l'action en cours. */
  ev: Evenement[];
}
const liaisons = new WeakMap<Etat, Liaison>();

/** Fiche passe-partout d'un renfort dont le contenu n'existe pas encore : le combat reste jouable. */
function ficheDeSecours(id: string): MonstreDef {
  const nom = id.charAt(0).toUpperCase() + id.slice(1).replace(/-/g, ' ');
  return {
    id, nom, zone: null, niveaux: [1, 200], role: 'sbire', comportement: 'colle', famille: 'sbire', multiplicateurs: { victuailles: 0.6, degats: 0.6 }, cm: 4, pas: 3,
    ouverture: 0.8, rideau: 0.8, fauxFuyant: 0.8, conservation: {}, butin: [], xp: 0, ble: 0, dessin: id, texte: '',
    sorts: [{
      id: id + '.coup', nom: 'Coup de corne', niveau: 1, element: 'T', cm: 3, rayon: { min: 1, max: 1, modifiable: false }, lancer: 'libre', vue: true,
      cible: 'ennemi', parTour: 1, parCible: 0, relance: 0, relanceInitiale: 0, maitre: 5, zone: { forme: 'case', taille: 0 }, touche: 'ennemis',
      effets: [{ type: 'degats', puissance: 1 }]
    }]
  };
}
/** La case elle-même si elle est libre, sinon la case libre la plus proche (à `rayon` cases au plus). */
export function caseLibreProche(etat: Etat, cs: Case, rayon: number): Case | null {
  const libre = (c: Case) => praticable(etat, c[0], c[1]) && !occupantReel(etat, c);
  for (let r = 0; r <= rayon; r++) for (let dx = -r; dx <= r; dx++) {
    const reste = r - Math.abs(dx);
    for (const dy of reste ? [-reste, reste] : [0]) { const c: Case = [cs[0] + dx, cs[1] + dy]; if (libre(c)) return c; }
  }
  return null;
}

function creerActions(etat: Etat, l: { ev: Evenement[] }): ActionsBoss {
  const boss = () => trouver(etat, etat.boss!.boss)!;
  const vivant = (id: string): Acteur | null => { const c = trouver(etat, id); return c && c.vivant ? c : null; };
  const nombreSur = (v: number) => (Number.isFinite(v) ? Math.max(0, arrondi(v)) : 0);
  const majJauges = () => {
    const b = etat.boss!, e: Evenement = { type: 'boss-jauges', jauges: copie(b.jauges), consigne: b.consigne };
    if (l.ev[l.ev.length - 1]?.type === 'boss-jauges') l.ev.pop();
    l.ev.push(e);
  };
  const arriver = (c: Acteur) => { if (etat.phase === 'combat') { entreeCase(etat, c, l.ev); apresDeplacement(etat, c, l.ev); } };

  return {
    degats(cible, valeur, element, o = {}) {
      const c = vivant(cible), b = boss();
      if (!c) return;
      const jet = nombreSur(o.puissance ? valeur * (b.interne.reference?.degats ?? 0) : valeur), sort = o.sort ?? null;
      const v = calculerDegats(b, c, jet, { element, sort, dist: 0, baisse: false });
      infliger(etat, c, v, { source: b.id, sortId: sort?.id ?? null, element, sort, ...(o.raison ? { raison: typo(o.raison) } : {}) }, l.ev);
    },
    soin(cible, valeur, raison) {
      const c = vivant(cible);
      if (!c) return;
      if (raison && c.case) l.ev.push({ type: 'boss-effet', effet: 'soin', vers: [copieCase(c.case)], texte: typo(raison) });
      // Un artisan soigné par la mécanique ne rate pas « Sans sel » : personne de la brigade n'a soigné.
      soigner(etat, c.camp === 'artisans' ? null : boss(), c, nombreSur(valeur), {}, l.ev);
    },
    etat(cible, nom, tours, couches) {
      const c = vivant(cible), b = boss();
      // Le Brûlé d'un boss fait, à chaque tour et par couche, un quart de son coup de référence.
      const valeur = nom === 'brule' && b.interne.reference ? Math.max(1, arrondi(b.interne.reference.degats * 0.25)) : undefined;
      if (c) poserEtat(etat, b.id, c, { etat: nom, tours, ...(couches ? { couches } : {}), ...(valeur ? { valeur } : {}) }, l.ev, null);
    },
    retirerEtat(cible, nom) { const c = vivant(cible); if (c) filtrerEtats(c, e => e.etat !== nom, l.ev); },
    retrait(cible, quoi, n) { const c = vivant(cible); if (c) appliquerRetrait(etat, c, quoi, nombreSur(n), l.ev); },
    invoquer(monstre, cs, o = {}) {
      const b = boss(), place = estCase(cs) ? caseLibreProche(etat, cs, 4) : null;
      if (!place || etat.combattants.filter(k => k.vivant && k.genre === 'monstre').length >= MONSTRES_DEBOUT_MAX) return null;
      const connu = D.existe('monstre', monstre), def = connu ? D.monstre(monstre) : D.existe('boss', monstre) ? D.boss(monstre) : ficheDeSecours(monstre);
      if (def.id === monstre && !connu && !D.existe('boss', monstre)) avertir(etat, 'Fiche de monstre absente : « ' + monstre + ' » (renfort de secours)');
      // Un renfort suit la brigade comme les Victuailles de son boss, sauf facteur donné : seuls les coups du boss lui-même s'alourdissent davantage.
      const f = adaptationBoss(nombre(etat, 'artisan')).victuailles, id = def.id + '.' + prochainId(etat);
      const m = instancierMonstre(def, o.niveau ?? borne(b.niveau, def.niveaux[0], def.niveaux[1]), id, { victuailles: o.victuailles ?? f, degats: f });
      const k = acteurDeMonstre(o.nom ? { ...m, nom: typo(o.nom) } : m, id, etat.options);
      modifierActeur(etat.options.modificateurs, k);
      k.interne.multDegats *= 1 + heureDePointe(etat.manche) / 100;
      k.maitre = o.maitre ?? null;
      k.boss = false;
      Object.assign(k.interne, { renfortBoss: true, xp: 0, ble: 0, butin: [] });
      k.case = place;
      const e = plusProche(etat, k.camp, place, Infinity);
      if (e) orienter(k, e.case!);
      etat.combattants.push(k);
      if (etat.phase === 'combat') entrerDansLaFrise(etat, k, o.maitre ?? b.id);
      l.ev.push({ type: 'invoque', id, maitre: k.maitre, nom: k.nom, case: copieCase(place), victuailles: k.victuailles, dessin: k.dessin });
      arriver(k);
      return id;
    },
    retirer(id, raison) {
      const c = vivant(id);
      if (!c) return;
      if (raison) l.ev.push({ type: 'boss-effet', effet: 'depart', de: c.case ? copieCase(c.case) : null, texte: typo(raison) });
      c.vivant = false;
      c.case = null;
      l.ev.push({ type: 'quitte', id });
      effacerTraces(etat, c, l.ev);
    },
    deplacer(id, chemin) {
      const c = vivant(id);
      if (!c?.case) return;
      const fait = [copieCase(c.case)], trajet = [copieCase(c.case)];
      const vider = () => { if (fait.length > 1) l.ev.push({ type: 'deplacement', id, chemin: fait.splice(0, fait.length) }); fait.length = 0; if (c.case) fait.push(copieCase(c.case)); };
      for (const v of chemin) {
        if (!c.vivant || !estCase(v) || meme(v, c.case)) continue;
        if (distance(v, c.case!) !== 1 || !praticable(etat, v[0], v[1]) || occupantReel(etat, v)) break;
        orienter(c, v);
        c.case = copieCase(v);
        fait.push(copieCase(v));
        trajet.push(copieCase(v));
        if (entreeCase(etat, c, l.ev, vider)) break;
      }
      vider();
      if (trajet.length > 1) apresDeplacement(etat, c, l.ev, trajet);
    },
    teleporter(id, cs) {
      const c = vivant(id), place = c && estCase(cs) && !meme(cs, c.case) ? caseLibreProche(etat, cs, 3) : null;
      if (!c || !place) return;
      c.case = place;
      l.ev.push({ type: 'apparition', id, case: copieCase(place) });
      arriver(c);
    },
    pousser(cible, dir, cases) {
      const c = vivant(cible), b = boss();
      if (!c?.case || (!dir[0] && !dir[1])) return;
      const sort = { id: 'boss.poussee', nom: b.nom, element: 'N' as const, zone: normaliserZone(), touche: 'ennemis' as const, effets: [] };
      pousser(contexte(etat, b, sort, copieCase(c.case), copieCase(b.case ?? c.case), false, l.ev, null, null), c, nombreSur(cases), [Math.sign(dir[0]), Math.sign(dir[1])]);
    },
    poserCase(cs, o) {
      const b = boss(), effets = copie(o.effets ?? []) as Brique[], id = 'o' + prochainId(etat), tours = nombreSur(o.tours);
      if (b.interne.reference) convertirPuissance(effets, b.interne.reference);
      const element = effets.find(x => x.element)?.element ?? 'N', cases = o.cases?.length ? o.cases.map(copieCase) : [copieCase(cs)];
      const objet: ObjetSol = {
        id, quoi: 'case-speciale', poseur: b.id, camp: b.camp, sortId: null, nom: typo(o.texte || o.aspect), element, case: copieCase(cs), cases,
        tours, reste: tours, declenche: o.declenche ?? (effets.length ? 'debut' : null), zone: normaliserZone(), touche: o.touche ?? 'ennemis',
        effets: normaliserBriques(effets, element), cache: false, entite: null, aspect: o.aspect, texte: typo(o.texte), origine: copieCase(cs), maitre: 0, emplacement: null,
        declenches: {}, commis: null, renfort: null, bloque: !!o.bloque && !cases.some(k => occupantReel(etat, k))
      };
      etat.sol.push(objet);
      l.ev.push({
        type: 'pose', objet: id, quoi: 'case-speciale', case: copieCase(cs), cases: cases.map(copieCase), poseur: b.id, camp: b.camp, tours, cache: false, entite: null,
        sortId: null, aspect: o.aspect
      });
      return id;
    },
    retirerCase(objet) { if (etat.sol.some(o => o.id === objet && o.quoi === 'case-speciale')) retirerObjet(etat, objet, l.ev, 'boss'); },
    annoncer(a) {
      const annonce = { id: a.id, texte: typo(a.texte), cases: a.cases.map(copieCase), type: a.type, tour: etat.manche + Math.max(0, Math.round(a.dansTours) || 0) };
      // Déjà affichée telle quelle : rien à redire (l'écran s'arrête sur chaque annonce).
      if (etat.boss!.annonces.some(x => x.id === a.id && JSON.stringify(x) === JSON.stringify(annonce))) return;
      etat.boss!.annonces = [...etat.boss!.annonces.filter(x => x.id !== a.id), annonce];
      l.ev.push({ type: 'boss-annonce', annonce: copie(annonce) });
    },
    jauge(j) {
      // Un maximum nul retire la jauge.
      const liste = etat.boss!.jauges, i = liste.findIndex(x => x.id === j.id), prete = { ...copie(j), nom: typo(j.nom), ...(j.texte ? { texte: typo(j.texte) } : {}) };
      if (j.max <= 0) { if (i < 0) return; liste.splice(i, 1); } else if (i < 0) liste.push(prete); else liste[i] = prete;
      majJauges();
    },
    consigne(texte) { const t = typo(texte); if (etat.boss!.consigne !== t) { etat.boss!.consigne = t; majJauges(); } },
    phase(n) {
      const eb = etat.boss!;
      if (eb.phase === n) return;
      eb.phase = n;
      const b = boss(), p = b.monstre && D.existe('boss', b.monstre) ? D.boss(b.monstre).phases[n - 1] : undefined;
      l.ev.push({ type: 'boss-phase', phase: n, nom: typo(p?.nom ?? 'Phase ' + n), annonce: typo(p?.annonce ?? b.nom + ' change de recette !') });
    },
    effet(effet, o = {}) {
      l.ev.push({ type: 'boss-effet', effet, ...(o.de ? { de: copieCase(o.de) } : {}), ...(o.vers ? { vers: o.vers.map(copieCase) } : {}), ...(o.texte ? { texte: typo(o.texte) } : {}) });
    },
    terrain(cs, type) {
      const ligne = estCase(cs) ? etat.carte.lignes[cs[1]] : undefined;
      if (ligne === undefined || cs[0] < 0 || cs[0] >= etat.carte.largeur || terrain(etat, cs) === type || (type !== 'sol' && occupantReel(etat, cs))) return;
      etat.carte.lignes[cs[1]] = ligne.slice(0, cs[0]) + (type === 'sol' ? '.' : type === 'plein' ? '#' : '~') + ligne.slice(cs[0] + 1);
      if (type === 'plein') etat.carte.decors[cs[0] + ',' + cs[1]] = 'bloc'; else delete etat.carte.decors[cs[0] + ',' + cs[1]];
      // Une marée ne se joue pas case par case : les changements qui se suivent ne font qu'un effet à l'écran.
      const dernier = l.ev[l.ev.length - 1], effet = 'terrain:' + type;
      if (dernier?.type === 'boss-effet' && dernier.effet === effet) dernier.vers!.push(copieCase(cs)); else l.ev.push({ type: 'boss-effet', effet, vers: [copieCase(cs)] });
    }
  };
}

const rien = (): void => undefined;
const ACTIONS_MUETTES: ActionsBoss = {
  degats: rien, soin: rien, etat: rien, retirerEtat: rien, retrait: rien, invoquer: () => null, retirer: rien, deplacer: rien, teleporter: rien, pousser: rien,
  poserCase: () => '', retirerCase: rien, annoncer: rien, jauge: rien, consigne: rien, phase: rien, effet: rien, terrain: rien
};

export function lier(etat: Etat): Liaison {
  let l = liaisons.get(etat);
  if (l) return l;
  const neuve = { ev: [] as Evenement[] } as Liaison;
  const contexteAvec = (actions: ActionsBoss): ContexteBoss => ({
    etat: etat as unknown as ContexteBoss['etat'],
    get boss() { return trouver(etat, etat.boss!.boss) as unknown as Combattant; },
    get memoire() { return etat.boss!.memoire; },
    actions, alea: aleaDe(etat),
    vivants: camp => vivantsDe(etat, camp) as unknown as Combattant[],
    distance,
    libre: c => praticable(etat, c[0], c[1]) && !occupantReel(etat, c),
    casesDe: (forme, centre, orientation) => casesZone(etat, forme, centre, centre, orientation).map(z => z.case)
  });
  neuve.ctx = contexteAvec(creerActions(etat, neuve));
  neuve.muet = contexteAvec(ACTIONS_MUETTES);
  l = neuve;
  liaisons.set(etat, l);
  return l;
}
