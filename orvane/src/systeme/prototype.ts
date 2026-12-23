// L'artisan du premier prototype (clé « orvane-proto-1 ») rejoint le vrai jeu avec son niveau, ses points, son Blé et ses Pains.
import { CLASSES, ELEMENTS, type ClasseId } from '../types/commun';
import type { Compte } from '../types/etat';
import { caracteristiques } from './caracteristiques';
import { creerArtisan, nouveauCompte } from './compte';
import { BLE_MAX, NIVEAU_MAX, PAIN_DE_ROUTE } from './constantes';
import { xpNiveau } from './courbes';
import { compter, mettreAuSac } from './objets';
import { borner, entier, estObjet } from './outils';
import { capitalTotal, capitalUtilise, capitalVide, repartir } from './points';
import { connu, deCote, type Brut } from './reparation';
import { caseDArrivee } from './voyage';

/** Sa courbe : 40 n + 20 n² pour passer du niveau n au suivant. */
const marche = (n: number): number => 40 * n + 20 * n * n;
function ancienTotal(niveau: number): number { let t = 0; for (let k = 1; k < niveau; k++) t += marche(k); return t; }
const carteDIle = (ile: string): string => `astrelier.${ile}`;

export function importerPrototype(lu: Brut, note: (t: string) => void): Compte {
  const compte = nouveauCompte(), p = lu.profil as Brut, reglages = estObjet(lu.reglages) ? lu.reglages : {};
  const classe = CLASSES.includes(p.classe as ClasseId) ? (p.classe as ClasseId) : CLASSES[0]!, xp = entier(p.xp, 0);
  let niveau = entier(p.niveau, 0, 0, NIVEAU_MAX);
  if (!niveau) for (niveau = 1; niveau < NIVEAU_MAX && xp >= ancienTotal(niveau + 1);) niveau++;
  const a = creerArtisan(compte, { nom: typeof p.nom === 'string' ? p.nom : '', classe, niveau, apparence: { sexe: p.sexe === 'f' ? 'f' : 'h', peau: String(p.peau), cheveux: String(p.poils), yeux: '', tenue: ['', '', ''] } });
  // La même avance dans le niveau, sur la nouvelle courbe.
  if (niveau < NIVEAU_MAX) a.xp = xpNiveau(niveau) + Math.floor(borner((xp - ancienTotal(niveau)) / marche(niveau), 0, 0.999) * (xpNiveau(niveau + 1) - xpNiveau(niveau)));
  a.ble = entier(p.ble, 0, 0, BLE_MAX);

  const carac = estObjet(p.carac) ? p.carac : {}, affinites = estObjet(carac.affinites) ? carac.affinites : null;
  if (affinites) {
    const capital = capitalVide();
    for (const e of ELEMENTS) capital.affinites[e] = entier(affinites[e], 0, 0, capitalTotal(NIVEAU_MAX));
    capital.victuailles = entier(carac.victuailles, 0, 0, capitalTotal(NIVEAU_MAX));
    if (capitalUtilise(capital) <= capitalTotal(niveau)) a.capital = capital; else repartir(a);
  } else repartir(a);
  if (estObjet(p.choix)) for (const [e, choix] of Object.entries(p.choix)) if (/^\d+$/.test(e) && (choix === 'base' || choix === 'declinaison')) a.sorts[Number(e)] = choix;

  for (const [cle, v] of Object.entries(estObjet(p.sac) ? p.sac : {})) {
    const ref = cle.replace(/^sac\./, ''), n = entier(v, 0, 0, 1e6) - (ref === PAIN_DE_ROUTE ? compter(a, ref) : 0);
    if (n > 0 && !mettreAuSac(compte, a, { uid: ref, ref, n }, false)) deCote(compte).objets.push({ uid: ref, ref, n });
  }
  const lieu = estObjet(p.monde) ? p.monde : {}, ici = typeof lieu.ile === 'string' ? carteDIle(lieu.ile) : null;
  for (const ile of Object.keys(estObjet(lieu.fours) ? lieu.fours : {})) if (connu('carte', carteDIle(ile))) compte.monde.fours.push(carteDIle(ile));
  for (const ile of Object.keys(estObjet(lieu.visitees) ? lieu.visitees : {})) if (connu('carte', carteDIle(ile))) compte.monde.cartesVues.push(carteDIle(ile));
  if (ici && connu('carte', ici)) a.position = { carte: ici, case: caseDArrivee(ici), regard: 'SE' };
  const four = compte.monde.fours.includes(a.position.carte) ? a.position.carte : compte.monde.fours[0];
  if (four) a.dernierFour = four;
  for (const [compteur, v] of [['combats', p.combats], ['victoires', p.victoires]] as const) { const n = entier(v, 0); if (n) compte.compteurs[compteur] = n; }

  const o = compte.options;
  if (reglages.minuteur === false) o.minuteur = false;
  if (reglages.accelere === true) o.accelerer = true;
  if (typeof reglages.reduit === 'boolean') o.animationsReduites = reglages.reduit;
  if (reglages.bonus === 'ristourne') o.bonusCommande = 'ristourne';
  a.victuailles = caracteristiques(a).victuaillesMax;
  note(`${a.nom} arrive du premier prototype, au niveau ${a.niveau}. Bienvenue à Orvane !`);
  return compte;
}
