// Le compte, ses artisans et leur brigade.
import { D } from '../donnees';
import { CLASSES, type ClasseId } from '../types/commun';
import type { Resultat } from '../types/api';
import type { ObjetDef } from '../types/contenu';
import { VERSION_SAUVEGARDE, type ApparenceArtisan, type Artisan, type Compte, type EtatMonde, type OptionsJeu } from '../types/etat';
import { caracteristiques, pieces } from './caracteristiques';
import { ARTISANS_MAX, BRIGADE_MAX, CHEZ_SOI, NIVEAU_MAX, NOM_MAX, PAINS_AU_DEPART, PAIN_DE_ROUTE } from './constantes';
import { xpNiveau } from './courbes';
import { nomClasse } from './equipement';
import { signalerPour } from './evenements';
import { mettreAuSac, ranger, tirerObjet } from './objets';
import { entier, estObjet, graineNeuve, refus } from './outils';
import { capitalVide } from './points';
import { annoncer, changement, grouper } from './signaux';
import { titres } from './succes';
import { carteDeDepart, caseDArrivee, dansUnDonjon } from './voyage';

export const optionsParDefaut = (): OptionsJeu => ({
  volumeMusique: 0.6, volumeSons: 0.8, minuteur: true, accelerer: false, animationsReduites: 'systeme', qualite: 'auto', rythmeXp: 1, coordonnees: true, boussole: true,
  bonusCommande: 'savoirFaire', coupDePouce: true, vitesseMonstres: 1, tailleTexte: 'normale', economie: false
});
/** Le monde au premier matin : 8 heures. */
export const nouveauMonde = (): EtatMonde => ({
  temps: 480, zonesLiberees: {}, fours: [], cartesVues: [], recoltes: {}, groupes: {}, donjonsFinis: {}, coffresOuverts: {},
  comptoir: { annonces: [], cours: {}, dernierPassage: 480 }, serviceSansFin: { meilleurEtage: 0 },
  concours: { cote: 1000, victoires: 0, defaites: 0, serie: 0 }, commandeDuJour: { jour: 0, faite: false }
});
export const nouveauCompte = (): Compte => ({
  version: VERSION_SAUVEGARDE, creeLe: new Date().toISOString(), artisans: [], actif: 0, brigade: [], gardeManger: { ble: 0, objets: [] }, monde: nouveauMonde(),
  succes: {}, compteurs: {}, bestiaire: {}, objetsVus: {}, options: optionsParDefaut()
});

// ---------------------------------------------------------------------------------------------------------------------
// Créer un artisan
// ---------------------------------------------------------------------------------------------------------------------

const COULEUR = /^#[0-9a-f]{3,8}$/i;
const APPARENCE: Omit<ApparenceArtisan, 'sexe' | 'coiffure'> = { peau: '#E3BC94', cheveux: '#6B4A2E', yeux: '#4A3222', tenue: ['#F4EBDD', '#FFFDF8', '#FFFFFF'] };
export function apparenceSure(v: unknown): ApparenceArtisan {
  const o = estObjet(v) ? v : {}, couleur = (x: unknown, defaut: string) => (typeof x === 'string' && COULEUR.test(x) ? x : defaut), t = Array.isArray(o.tenue) ? o.tenue : [];
  return {
    ...o, sexe: o.sexe === 'f' ? 'f' : 'h', peau: couleur(o.peau, APPARENCE.peau), cheveux: couleur(o.cheveux, APPARENCE.cheveux), yeux: couleur(o.yeux, APPARENCE.yeux),
    tenue: [couleur(t[0], APPARENCE.tenue[0]), couleur(t[1], APPARENCE.tenue[1]), couleur(t[2], APPARENCE.tenue[2])]
  };
}
/** Un nom propre : sans caractère invisible, espaces simples, 20 signes au plus. */
export function nomSur(v: unknown, classe: ClasseId): string {
  const propre = (typeof v === 'string' ? v : '').replace(/[\p{C}\p{Zl}\p{Zp}]/gu, '').replace(/\s+/g, ' ').trim();
  return [...propre].slice(0, NOM_MAX).join('').trim() || nomClasse(classe);
}
export function idNeuf(compte: Compte): string {
  let n = entier(compte.compteurs['artisans-crees'], 0);
  do n++; while (compte.artisans.some(a => a.id === `artisan-${n}`));
  compte.compteurs['artisans-crees'] = n;
  return `artisan-${n}`;
}

const QUALITES = ['commun', 'soigne', 'artisan', 'boss', 'metier', 'feve'];
const simple = (a: ObjetDef, b: ObjetDef): number => QUALITES.indexOf(a.equipement!.qualite) - QUALITES.indexOf(b.equipement!.qualite) || a.id.localeCompare(b.id);
/** La tenue du premier jour : l'outil de sa classe et un tablier, de niveau 1, s'ils existent. */
function tenueDeDepart(classe: ClasseId): ObjetDef[] {
  const sans = D.tout.objets.filter(o => o.equipement && o.niveau === 1 && !o.equipement.condition?.affinite && !o.equipement.condition?.sexe
    && (!o.equipement.condition?.classe || o.equipement.condition.classe.includes(classe)) && (!o.equipement.outil?.classes || o.equipement.outil.classes.includes(classe)));
  const reserve = (o: ObjetDef) => Number(!!(o.equipement!.outil?.classes ?? o.equipement!.condition?.classe));
  return (['outil', 'tablier'] as const).flatMap(place => sans.filter(o => o.equipement!.emplacement === place).sort((a, b) => reserve(b) - reserve(a) || simple(a, b)).slice(0, 1));
}

export function peutCreerArtisan(compte: Compte): Resultat {
  return compte.artisans.length >= ARTISANS_MAX ? refus(`Ton compte a déjà ses ${ARTISANS_MAX} artisans.`) : { ok: true };
}
/** Un artisan complet, prêt à jouer. Compte plein (voir peutCreerArtisan) : rien ne change, l'artisan qui mène est renvoyé. */
export function creerArtisan(compte: Compte, o: { nom: string; classe: ClasseId; apparence: ApparenceArtisan; niveau?: number }): Artisan {
  const peut = peutCreerArtisan(compte);
  if (!peut.ok) { annoncer(peut.raison!, 'refus'); return artisanActif(compte); }
  const classe = CLASSES.includes(o.classe) ? o.classe : CLASSES[0]!, niveau = entier(o.niveau, 1, 1, NIVEAU_MAX), carte = carteDeDepart();
  const artisan: Artisan = {
    id: idNeuf(compte), nom: nomSur(o.nom, classe), classe, apparence: apparenceSure(o.apparence), niveau, xp: xpNiveau(niveau), capital: capitalVide(), sorts: {}, barre: [],
    equipement: {}, sac: [], ble: 0, metiers: {}, quetes: {}, position: { carte, case: caseDArrivee(carte), regard: 'SE' }, victuailles: 1, aide: false,
    creeLe: new Date().toISOString(), tempsDeJeu: 0
  };
  return grouper('creation', () => {
    for (const def of tenueDeDepart(classe)) {
      artisan.equipement[def.equipement!.emplacement as 'outil' | 'tablier'] = tirerObjet(def.id, graineNeuve(compte, `depart/${artisan.id}/${def.id}`));
      compte.objetsVus[def.id] = true;
    }
    mettreAuSac(compte, artisan, { uid: PAIN_DE_ROUTE, ref: PAIN_DE_ROUTE, n: PAINS_AU_DEPART }, false);
    artisan.victuailles = caracteristiques(artisan).victuaillesMax;
    compte.artisans.push(artisan);
    if (compte.artisans.length === 1) { compte.actif = 0; compte.brigade = [artisan.id]; }
    changement('creation', artisan);
    return artisan;
  });
}

// ---------------------------------------------------------------------------------------------------------------------
// Mener, composer la brigade
// ---------------------------------------------------------------------------------------------------------------------

/** L'artisan qui mène. Un compte sans artisan passe d'abord par la création. */
export function artisanActif(compte: Compte): Artisan {
  const a = compte.artisans[compte.actif] ?? compte.artisans[0];
  if (!a) throw new Error('Ce compte n\'a pas encore d\'artisan');
  return a;
}
/** Niveau moyen, pour des adversaires à sa mesure. */
export const niveauMoyen = (artisans: readonly Artisan[]): number => Math.round(artisans.reduce((s, a) => s + a.niveau, 0) / artisans.length) || 1;
/** Le niveau que mérite la brigade : à mi-chemin entre son plus fort et sa moyenne. Trois débutants derrière un maître n'adoucissent pas l'épreuve. */
export const niveauDEpreuve = (artisans: readonly Artisan[]): number => Math.round((Math.max(1, ...artisans.map(a => a.niveau)) + niveauMoyen(artisans)) / 2);
/** La brigade, le meneur en premier. */
export function brigade(compte: Compte): Artisan[] {
  if (!compte.artisans.length) return [];
  const chef = artisanActif(compte), autres = compte.brigade.flatMap(id => compte.artisans.find(a => a.id === id && a !== chef) ?? []);
  return [chef, ...new Set(autres)].slice(0, BRIGADE_MAX);
}

/** Rejoint celui qui mène, et ressortira avec lui de l'Arrière-boutique. */
const suivre = (artisan: Artisan, chef: Artisan): void => {
  artisan.position = { ...chef.position, case: [...chef.position.case] };
  if (chef.dehors) artisan.dehors = { ...chef.dehors, case: [...chef.dehors.case] }; else delete artisan.dehors;
};
/** Compose la brigade ; le premier mène, les autres le rejoignent. */
export function definirBrigade(compte: Compte, ids: readonly string[]): Resultat {
  const membres = [...new Set(ids)].map(id => compte.artisans.find(a => a.id === id));
  if (!membres.length || membres.includes(undefined)) return refus('Il faut au moins un artisan du compte dans la brigade.');
  if (membres.length > BRIGADE_MAX) return refus(`Une brigade compte ${BRIGADE_MAX} artisans au plus.`);
  if (dansUnDonjon(compte)) return refus('La brigade ne change pas au milieu d\'un donjon.');
  const [chef, ...autres] = membres as Artisan[];
  grouper('brigade', () => {
    compte.actif = compte.artisans.indexOf(chef!);
    compte.brigade = membres.map(a => a!.id);
    changement('brigade', chef);
    for (const a of autres) { suivre(a, chef!); changement('brigade', a); }
    // Ils arrivent sur sa carte : une étape qui leur demandait d'y venir est faite
    if (compte.monde.cartesVues.includes(chef!.position.carte)) signalerPour(compte, autres, { type: 'carte-visitee', carte: chef!.position.carte });
    dejaAuRepere(compte, chef!);
  });
  return { ok: true };
}
/** L'artisan qui passe devant se tient déjà sur la carte du repère : on y est. */
function dejaAuRepere(compte: Compte, chef: Artisan): void {
  if (compte.monde.repere !== chef.position.carte) return;
  delete compte.monde.repere;
  changement('repere');
}
/** Fait mener un artisan : un équipier passe devant ; un autre artisan part seul, d'où il s'était arrêté. */
export function mener(compte: Compte, id: string): Resultat {
  const i = compte.artisans.findIndex(a => a.id === id), chef = compte.artisans[i];
  if (!chef) return refus('Cet artisan n\'existe pas.');
  const membres = brigade(compte), equipier = membres.includes(chef);
  if (!equipier && dansUnDonjon(compte)) return refus('La brigade ne change pas au milieu d\'un donjon.');
  compte.actif = i;
  compte.brigade = equipier ? [id, ...membres.filter(a => a !== chef).map(a => a.id)] : [id];
  changement('brigade', chef);
  dejaAuRepere(compte, chef);
  return { ok: true };
}
/** Un artisan rend son tablier : ses affaires et son Blé vont au garde-manger. */
export function supprimerArtisan(compte: Compte, id: string): Resultat {
  const a = compte.artisans.find(x => x.id === id);
  if (!a) return refus('Cet artisan n\'existe pas.');
  if (compte.artisans.length === 1) return refus('C\'est ton seul artisan : crées-en un autre avant de le laisser partir.');
  if (compte.monde.donjonEnCours?.artisans.includes(id)) return refus('Cet artisan a un donjon en cours.');
  const chef = artisanActif(compte);
  for (const o of [...pieces(a.equipement).map(([, x]) => x), ...a.sac]) ranger(compte.gardeManger.objets, o);
  compte.gardeManger.ble += a.ble;
  // Les clefs restent sur le crochet
  if (a.quetes[CHEZ_SOI.quete]?.etat === 'faite') compte.compteurs[CHEZ_SOI.clef] = 1;
  compte.artisans = compte.artisans.filter(x => x !== a);
  compte.brigade = compte.brigade.filter(x => x !== id);
  // Si c'était le meneur, l'équipier suivant prend sa place.
  const meneur = chef !== a ? chef : compte.artisans.find(x => x.id === compte.brigade[0]) ?? compte.artisans[0]!;
  compte.actif = compte.artisans.indexOf(meneur);
  if (!compte.brigade.includes(meneur.id)) compte.brigade = [meneur.id];
  changement('artisan-parti');
  return { ok: true };
}

// ---------------------------------------------------------------------------------------------------------------------
// Petits réglages
// ---------------------------------------------------------------------------------------------------------------------

export function changerOptions(compte: Compte, options: Partial<OptionsJeu>): void {
  Object.assign(compte.options, options);
  changement('options');
}
/** Aide automatique : l'ordinateur joue cet artisan au combat. */
export function confier(artisan: Artisan, aide: boolean): void {
  artisan.aide = aide;
  changement('aide', artisan);
}
export function choisirTitre(compte: Compte, artisan: Artisan, titre: string | null): Resultat {
  if (titre && !titres(compte, artisan).includes(titre)) return refus('Ce titre n\'est pas encore gagné.');
  if (titre) artisan.titre = titre; else delete artisan.titre;
  changement('titre', artisan);
  return { ok: true };
}
