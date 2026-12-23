// Page d'essai des panneaux de l'artisan (développement seulement) : un compte bien rempli, sans sauvegarde.
// ?panneau=sac&props={"uid":"…"}&niveau=62&vide=1 (artisan tout neuf)&gros=1 (300 objets)&etape=… (sélecteurs à toucher, séparés par « | »)
import { systeme } from '../src/systeme';
import { jeu } from '../src/noyau/jeu';
import { bus } from '../src/noyau/bus';
import { contenuCourant } from '../src/donnees';
import { ui } from '../src/ui';
import { xpMetierNiveau } from '../src/systeme/metiers';
import { ouvrirPanneau } from '../src/ui/panneaux';
import type { CaracObjet, EmplacementObjet, ObjetDef, PanoplieDef, SortDef } from '../src/types/contenu';
import type { ClasseId } from '../src/types/commun';

const P = new URLSearchParams(location.search), c = contenuCourant();

// --- Contenu d'essai : les zones (et leurs panoplies) ne sont pas encore écrites -------------------------------------
type Eq = NonNullable<ObjetDef['equipement']>;
const NOMS: Record<EmplacementObjet, [string, string, string]> = {
  toque: ['Calot', 'calot', 'Il tient tout seul, même par grand vent.'], tablier: ['Tablier', 'tablier', 'Les taches racontent toute une carrière.'], medaille: ['Médaille', 'medaille', 'Premier prix d’un concours où il était seul.'],
  bague: ['Alliance', 'anneau', 'Du fer-blanc, mais avec du sentiment.'], ceinture: ['Ceinture', 'ceinture', 'Un cran de plus après les fêtes.'], sabots: ['Bottes', 'bottes', 'Elles connaissent le chemin du marché.'],
  outil: ['Couteau', 'couteau', 'Il tranche les débats.'], mascotte: ['Poussin', 'oeuf', 'Il pépie quand le four est chaud.'], monture: ['Âne-anis', 'sabot-corne', 'Il avance quand il veut. Il veut souvent.'], feve: ['Fève', 'feve', 'Petite, dure, et pleine de promesses.']
};
const f = (n: number): [number, number] => [Math.max(1, Math.round(n * .75)), Math.max(1, Math.round(n * 1.15))];
function piece(id: string, e: EmplacementObjet, suffixe: string, niveau: number, qualite: Eq['qualite'], stats: [CaracObjet, number][], couleurs: string[], plus: Partial<Eq> = {}): ObjetDef {
  const [nom, forme, texte] = NOMS[e], fixes = new Set(['cm', 'pas', 'rayon', 'commis']);
  const def: ObjetDef = {
    id, nom: `${nom} ${suffixe}`, type: 'equipement', niveau, prix: Math.round(30 + niveau * niveau * (qualite === 'commun' ? .7 : 1.4)), texte, icone: { forme, couleurs },
    equipement: { emplacement: e, qualite, stats: Object.fromEntries(stats.map(([k, v]) => [k, fixes.has(k) ? [v, v] : f(v)])), ...plus }
  };
  c.objets.set(id, def);
  return def;
}
function panoplie(id: string, nom: string, niveau: number, pieces: ObjetDef[], bonus: PanoplieDef['bonus']): void {
  for (const p of pieces) p.equipement!.panoplie = id;
  c.panoplies.set(id, { id, nom, niveau, pieces: pieces.map(p => p.id), bonus });
}
const attaque = (nom: string, element: SortDef['element'], cm = 4): SortDef => ({
  id: 'outil.essai', nom, niveau: 1, element, cm, rayon: { min: 1, max: 1, modifiable: false }, lancer: 'libre', vue: true, cible: 'ennemi', parTour: 1, parCible: 1, relance: 0, relanceInitiale: 0, maitre: 15,
  zone: { forme: 'case', taille: 0 }, touche: 'ennemis', effets: [{ type: 'degats', element: element as 'T', puissance: 1.1 }]
});
const PRE: [string, string] = ['#7FA04A', '#F2EBDC'], LIE: [string, string] = ['#8E2A2B', '#E3B04B'], BLEU: [string, string] = ['#3F6B8E', '#E9DDC2'];
panoplie('essai-pre-sale', 'Panoplie du Pré-Salé', 40, [
  piece('essai-calot-pre', 'toque', 'du Pré-Salé', 40, 'soigne', [['victuailles', 70], ['T', 14], ['rideau', 3]], PRE),
  piece('essai-tablier-pre', 'tablier', 'du Pré-Salé', 42, 'soigne', [['victuailles', 90], ['T', 12], ['conservationE', 4]], PRE),
  piece('essai-ceinture-pre', 'ceinture', 'du Pré-Salé', 40, 'soigne', [['T', 16], ['F', 10], ['fauxFuyant', 3]], PRE),
  piece('essai-bottes-pre', 'sabots', 'du Pré-Salé', 41, 'soigne', [['victuailles', 50], ['T', 10], ['pas', 1]], PRE),
  piece('essai-bague-pre', 'bague', 'du Pré-Salé', 40, 'soigne', [['T', 18], ['levure', 4]], PRE),
  piece('essai-medaille-pre', 'medaille', 'du Pré-Salé', 43, 'soigne', [['T', 12], ['F', 12], ['ouverture', 60]], PRE)
], { 2: { T: 8 }, 3: { T: 12, victuailles: 30 }, 4: { T: 18, victuailles: 40, rideau: 3 }, 5: { T: 24, victuailles: 60, rideau: 5, levure: 4 }, 6: { T: 30, victuailles: 90, rideau: 6, levure: 8, cm: 1 } });
panoplie('essai-faubourg', 'Panoplie du Faubourguignon', 60, [
  piece('essai-tablier-lie', 'tablier', 'du Faubourguignon', 60, 'artisan', [['victuailles', 120], ['F', 22], ['T', 14], ['conservationF', 5]], LIE),
  piece('essai-bague-lie', 'bague', 'du Faubourguignon', 60, 'artisan', [['F', 24], ['coupDeMaitre', 3], ['savoirFaire', 6]], LIE),
  piece('essai-calot-lie', 'toque', 'du Faubourguignon', 62, 'artisan', [['victuailles', 80], ['F', 20], ['rayon', 1]], LIE)
], { 2: { F: 14, victuailles: 25 }, 3: { F: 26, victuailles: 60, coupDeMaitre: 3 } });
panoplie('essai-prix', 'Panoplie de Lézard-Prix', 55, [
  piece('essai-couteau-prix', 'outil', 'du Lézard-Prix', 55, 'boss', [['T', 24], ['F', 14], ['cm', 1]], ['#4F8F5A', '#E3B04B'], { outil: { famille: 'couteau', attaque: attaque('Coupe franche', 'T') } }),
  piece('essai-medaille-prix', 'medaille', 'du Lézard-Prix', 56, 'boss', [['T', 20], ['victuailles', 90], ['ristourne', 10], ['ouverture', 40]], ['#4F8F5A', '#E3B04B']),
  piece('essai-ceinture-prix', 'ceinture', 'du Lézard-Prix', 55, 'boss', [['victuailles', 110], ['T', 18], ['fauxFuyant', 5]], ['#4F8F5A', '#E3B04B'], { condition: { affinite: { T: 180 } } })
], { 2: { T: 16, victuailles: 40 }, 3: { T: 30, victuailles: 90, levure: 5 } });
piece('essai-poussin', 'mascotte', 'sablé', 30, 'soigne', [['victuailles', 40], ['savoirFaire', 5]], ['#E9C46A', '#B4623A'], { mascotte: { dessin: 'poussin' } });
piece('essai-ane', 'monture', 'de foire', 60, 'artisan', [['victuailles', 60], ['fauxFuyant', 4]], ['#8A7A62', '#E3B04B'], { monture: { dessin: 'ane', vitesse: 1.5 } });
piece('essai-fouet', 'outil', 'de cérémonie', 60, 'artisan', [['S', 26], ['victuailles', 60]], BLEU, { outil: { famille: 'fouet', attaque: attaque('Coup de fouet', 'S', 3), classes: ['patissorcier'] } });
piece('essai-bottes-90', 'sabots', 'de grande tournée', 90, 'artisan', [['T', 34], ['victuailles', 120], ['pas', 1]], BLEU);
(['F', 'E', 'T', 'S', 'C', 'toutes'] as const).forEach((e, i) => piece(`essai-feve-${e}`, 'feve', ['de la Flambée', 'de l’Eaudace', 'du Terroir', 'du Soufflé', 'de l’Éclair', 'de la Couronne'][i]!, 60, 'feve', e === 'toutes' ? [['toutes', 20], ['victuailles', 120]] : [[e, 60], ['levure', 6]], [['#E2571E', '#2F86C9', '#8A6A2B', '#3FA08A', '#D9A514', '#F2EBDC'][i]!, '#E9C46A']));
const cahier: ObjetDef = { id: 'essai-cahier', nom: 'Cahier de recettes taché', type: 'quete', niveau: 1, prix: 0, texte: 'La page du milieu sent encore la vanille.', icone: { forme: 'livre', couleurs: ['#8E3B2F', '#E3B04B'] } };
c.objets.set(cahier.id, cahier);
for (const [n, titre] of [['a', 'Mitron d’argent'], ['b', 'Terreur des étals'], ['c', 'Croûte que croûte']] as const) c.succes.set(`essai-${n}`, { id: `essai-${n}`, nom: titre, categorie: 'artisan', texte: 'Succès d’essai.', condition: { type: 'compteur', compteur: 'rien', n: 99 }, points: 10, titre });
c.monstres.set('mouton-sale', { ...(c.monstres.get('mouton-sale') ?? {}), id: 'mouton-sale', nom: 'Mouton salé', zone: null, niveaux: [38, 44], role: 'melee', comportement: 'colle', famille: 'mouton', multiplicateurs: { victuailles: 1, degats: 1 }, cm: 6, pas: 3, ouverture: 1, rideau: 1, fauxFuyant: 1, conservation: {}, sorts: [], butin: [{ objet: 'sel-gris', taux: 45 }, { objet: 'essai-bague-pre', taux: 1.5 }], xp: 1, ble: 1, dessin: 'mouton-sale', texte: '' });

// --- Le compte -------------------------------------------------------------------------------------------------------
const compte = systeme.nouveauCompte(), neuf = P.has('vide');
const APPARENCES = [['#E3BC94', '#6B4A2E', '#4A3222'], ['#F1D2B4', '#C9772E', '#3F6B8E'], ['#8A5A3A', '#2B1C14', '#3A2416'], ['#C68E62', '#E6CF8E', '#4F7F3B'], ['#5F3B25', '#1E1612', '#2B1C14']] as const;
const naitre = (nom: string, classe: ClasseId, sexe: 'h' | 'f', niveau: number, i: number) => systeme.creerArtisan(compte, {
  nom, classe, niveau, apparence: { sexe, peau: APPARENCES[i]![0], cheveux: APPARENCES[i]![1], yeux: APPARENCES[i]![2], tenue: ['#B4623A', '#FFFDF8', '#FFFFFF'] }
});
jeu.sansSauvegarde();
const moi = naitre('Josette', (P.get('classe') as ClasseId) ?? 'levainqueur', 'f', Number(P.get('niveau') ?? (neuf ? 1 : 62)), 0);
jeu.installer(compte);
if (!neuf) {
  const firmin = naitre('Firmin', 'merlanceur', 'h', 58, 1), odette = naitre('Odette', 'patissorcier', 'f', 60, 2);
  naitre('Anselme', 'bouchevalier', 'h', 12, 3);
  systeme.definirBrigade(compte, [moi.id, firmin.id, odette.id]);
  systeme.confier(odette, true);
  moi.ble = 48250; firmin.ble = 3120; compte.gardeManger.ble = 120000;
  systeme.placerPoint(moi, 'T', 100); systeme.placerPoint(moi, 'F', 60); systeme.placerPoint(moi, 'victuailles', 40);
  const donner = (ref: string, n = 1) => systeme.recevoir(compte, moi, systeme.creerObjets(ref, n, `essai/${ref}`));
  for (const id of ['essai-tablier-pre', 'essai-ceinture-pre', 'essai-bottes-pre', 'essai-bague-pre', 'essai-couteau-prix', 'essai-poussin']) { donner(id); systeme.equiper(moi, moi.sac.find(o => o.ref === id)!.uid); }
  if (P.has('feves')) for (const e of ['F', 'T', 'toutes']) { donner(`essai-feve-${e}`); systeme.equiper(moi, moi.sac.find(o => o.ref === `essai-feve-${e}`)!.uid); }
  for (const id of ['essai-calot-pre', 'essai-tablier-lie', 'essai-medaille-prix', 'essai-ceinture-prix', 'essai-fouet', 'essai-bottes-90', 'essai-ane', 'toque-d-apprenti', 'cordon-d-apprenti', 'sabots-d-apprenti', 'poele-du-dimanche', 'rape-a-rancune']) donner(id);
  donner('essai-bague-lie', 2);
  c.objets.forEach(o => { if (o.type === 'ressource' && o.niveau <= 90) donner(o.id, 3 + (o.id.length * 37) % 140); });
  c.objets.forEach(o => { if (o.type === 'consommable' && o.niveau <= 70) donner(o.id, 1 + (o.id.length * 7) % 12); if (o.type === 'epice' && o.epice!.niveauEpice < 3 && o.id.length % 2) donner(o.id, 1 + o.id.length % 5); });
  donner('essai-cahier');
  systeme.marquerVus(moi, moi.sac.slice(6).map(o => o.uid));
  for (const [m, n] of [['moissonneur', 34], ['cueilleur', 22], ['cuisinier', 41], ['outilleur', 28], ['couturier', 12]] as const) moi.metiers[m] = { niveau: n, xp: Math.round(xpMetierNiveau(n) + (xpMetierNiveau(n + 1) - xpMetierNiveau(n)) * (n % 7) / 8) };
  compte.artisans.forEach((x, i) => { x.xp = Math.round(systeme.xpNiveau(x.niveau) + (systeme.xpNiveau(x.niveau + 1) - systeme.xpNiveau(x.niveau)) * (.64 - .17 * i)); });
  for (const id of ['essai-a', 'essai-b', 'essai-c']) compte.succes[id] = { obtenu: 1 };
  compte.bestiaire['mouton-sale'] = { vu: true, vaincus: 12 };
  compte.monde.temps = 5 * 1440 + 700;
  compte.monde.comptoir.dernierPassage = compte.monde.temps;
  for (const [ref, n, k] of [['avoine-folle', 30, 1], ['sel-gris', 20, 1.4], ['essai-tablier-lie', 1, 1]] as const) {
    if (ref.startsWith('essai')) donner(ref);
    const o = moi.sac.filter(x => x.ref === ref).at(-1)!;
    const m = Math.min(n, o.n); systeme.mettreEnVente(compte, moi, o.uid, m, Math.round(systeme.prixConseille(compte, o, m) * k));
  }
  compte.monde.comptoir.annonces[0]!.vendu = compte.monde.temps - 200;
  for (const [ref, n] of [['essai-bottes-pre', 1], ['orge-perlee', 60], ['pain-de-route', 12], ['fagot-de-four', 45]] as const) { donner(ref, n); const o = moi.sac.filter(x => x.ref === ref).at(-1)!; systeme.deposer(compte, moi, o.uid, Math.min(n, o.n)); }
  if (P.has('gros')) for (let i = 0; i < 260; i++) systeme.recevoir(compte, moi, systeme.creerObjets(['essai-bague-pre', 'essai-calot-lie', 'essai-medaille-pre', 'essai-bague-lie', 'essai-ceinture-pre'][i % 5]!, 1, `gros/${i}`));
  moi.victuailles = Math.round(systeme.caracteristiques(moi).victuaillesMax * .7);
}

// --- L'écran ---------------------------------------------------------------------------------------------------------
ui.monter(document.getElementById('interface')!);
bus.sur('message', m => console.info(`[message ${m.genre}] ${m.texte}`));
Object.assign(window, { jeu, systeme, compte, moi, ouvrirPanneau });
const props = P.get('props') ? JSON.parse(P.get('props')!) : {};
if (props.ref && P.has('porte')) props.uid = Object.values(moi.equipement).find(o => o?.ref === props.ref)?.uid;
if (props.ref && P.has('ausac')) props.uid = moi.sac.find(o => o.ref === props.ref)?.uid;
if (P.get('fond')) void ouvrirPanneau(P.get('fond')!, {});
void ouvrirPanneau(P.get('panneau') ?? 'sac', props);
const attendre = (ms: number) => new Promise(r => setTimeout(r, ms));
for (const s of (P.get('etape') ?? '').split('|').filter(Boolean)) { await attendre(60); const e = document.querySelector<HTMLElement>(s); if (e) e.click(); else console.error(`introuvable : ${s}`); }
if (P.get('defile')) { await attendre(60); const corps = [...document.querySelectorAll('.panneau__corps')].at(-1)!; corps.scrollTop = Number(P.get('defile')); }
(window as unknown as { pret: boolean }).pret = true;
