// Page d'essai de la base, des HUD, de l'addition, du titre et de la création (développement seulement).
// Adresse : ?vue=combat&etat=…&niveau=30&brigade=2&clic=sélecteur;sélecteur&calme=1
import { systeme } from '../src/systeme';
import { jeu } from '../src/noyau/jeu';
import { bus } from '../src/noyau/bus';
import { D, installer } from '../src/donnees';
import { ui } from '../src/ui';
import { h } from '../src/ui/dom';
import { definirPanneau, panneauExiste } from '../src/ui/panneaux';
import { montrerBulle } from '../src/ui/base/bulles';
import type { ClasseId } from '../src/types/commun';
import type { DialogueDef, PnjDef } from '../src/types/contenu';
import { contenuDEssai } from './ui-3-contenu';
import { terrain } from './ui-1-terrain';
import { conduire, preparer, servir } from './ui-1-combat';
import { enBalade } from './ui-1-monde';

const q = new URLSearchParams(location.search), nb = (k: string, d: number): number => (q.has(k) ? Number(q.get(k)) : d), F = window as unknown as Record<string, unknown>;
if (!q.has('reel')) installer(contenuDEssai());
jeu.sansSauvegarde();
if (q.has('calme')) document.documentElement.classList.add('calme');

const compte = systeme.nouveauCompte(), vue = q.get('vue') ?? 'exploration';
const EQUIPE: [string, ClasseId, 'f' | 'h', string, string][] = [['Mie-Laine', 'levainqueur', 'f', '#E8B98F', '#6B3A1E'], ['Gaspard', 'merlanceur', 'h', '#C8956B', '#2B211C'], ['Odette', 'patissorcier', 'f', '#F1C9A5', '#C9A26B'], ['Brice', 'traitreur', 'h', '#6B4A2E', '#2B211C']];
if (q.has('classe')) EQUIPE[0]![1] = q.get('classe') as ClasseId;
if (!q.has('vide')) {
  EQUIPE.slice(0, nb('brigade', 1)).forEach(([nom, classe, sexe, peau, cheveux]) => systeme.creerArtisan(compte, { nom, classe, niveau: nb('niveau', 24), apparence: { sexe, peau, cheveux, yeux: '#3B5E3A', tenue: ['#F4EAD6', '#B4623A', '#FFFFFF'] } }));
  compte.brigade = compte.artisans.map(a => a.id);
}
enBalade(compte, q);
jeu.installer(compte);

const PNJ: PnjDef = { id: 'mere-fournil', nom: 'Mère Fournil', titre: 'Boulangère en chef de l’Astrelier', carte: '', dessin: { classe: 'levainqueur', sexe: 'f' }, role: 'marchand', dialogue: 'essai' } as PnjDef;
const DIALOGUE: DialogueDef = {
  id: 'essai', entrees: [{ noeud: 'accueil' }], noeuds: [
    { id: 'accueil', texte: 'Te voilà enfin ! Le four est chaud, la pâte est levée, et les moutons ont encore mangé la moitié du blé. Tu tombes bien : il me faut quelqu’un qui n’a pas peur de se faire bêler dessus.', reponses: [
      { texte: 'Raconte-moi tout.', vers: 'suite' }, { texte: 'Fais-moi voir ta boutique.', actions: [{ type: 'boutique', boutique: 'essai' }] },
      { texte: 'Voilà tes douze œufs, encore tièdes.', condition: { type: 'objet', objet: 'pain-de-route', n: 12 }, actions: [{ type: 'fin' }] },
      { texte: 'Emmène-moi au Grand Étal.', actions: [{ type: 'voyager', carte: 'grand-etal' }] }, { texte: 'Une autre fois !', actions: [{ type: 'fin' }] }] },
    { id: 'suite', qui: 'moi', texte: 'Des moutons ? J’en ai vu trois en venant. Ils jouaient aux cartes.', reponses: [{ texte: 'Continuer', vers: 'fin' }] },
    { id: 'fin', texte: 'C’est bien ce que je disais. Méfie-toi du grand : il triche.', reponses: [{ texte: 'J’y vais de ce pas !', actions: [{ type: 'ble', montant: 25 }, { type: 'fin' }] }] }
  ]
};

// Les panneaux des autres équipes, tant qu'ils ne sont pas écrits : un bouton se montre seulement si son panneau existe.
for (const nom of ['sorts', 'metiers', 'brigade', 'comptoir', 'bestiaire', 'succes', 'commande', 'concours', 'service', 'lexique', 'reglages']) if (!panneauExiste(nom)) definirPanneau({ nom, titre: nom, rendre() {} });
terrain(document.getElementById('terrain')!, vue === 'combat' || vue === 'placement' || vue === 'addition');
ui.monter(document.getElementById('interface')!);
bus.sur('demande', d => { F.demande = d; console.log('demande', JSON.stringify(d)); });
Object.assign(F, { jeu, systeme, D, ui, bus });

const VUES: Record<string, () => void | Promise<void>> = {
  messages() {
    ui.hudExploration(true);
    ui.message('Tu reçois 3 × Farine de blé tendre.', 'butin'); ui.message('Nouvelle quête : « Compter les moutons »', 'quete');
    ui.message('Pas assez de coups de main (3 CM)', 'refus'); ui.message('Pas assez de coups de main (3 CM)', 'refus'); ui.message('Partie sauvegardée.', 'info'); ui.message('Four allumé : tu pourras y revenir.', 'succes');
  },
  annonce() {
    ui.hudExploration(true);
    const g = (q.get('genre') ?? 'niveau') as 'niveau', t = { niveau: ['Niveau 25 !', 'Mie-Laine gagne 5 points à placer et le sort « Coup de feu »'], succes: ['Le comble du boulanger', 'Succès obtenu'], zone: ['Zone libérée !', 'Les Prés-Salés'], boss: ['Lézard-Prix est vaincu', 'Tout a disparu, même lui'], quete: ['Compter les moutons', 'Quête terminée'] }[g]!;
    ui.annonce(t[0]!, t[1], g);
  },
  arrivee() { ui.hudExploration(true); ui.arrivee('La Place aux Miettes', 'Prés-Salés, [4, −2]'); },
  boite() { ui.hudExploration(true); void ui.confirmer('Abandonner le combat ? La brigade repart au dernier four, et le butin reste ici.', { titre: 'Rendre son tablier', oui: 'Abandonner', non: 'Continuer', danger: true }).then(v => { F.reponse = v; }); },
  choisir() {
    ui.hudExploration(true);
    void ui.choisir('Où vas-tu ?', [{ id: 'a', texte: 'Le Fournil', detail: 'À 3 cartes, 12 Blé', icone: 'menu-monde' }, { id: 'b', texte: 'La Place aux Miettes', detail: 'À 7 cartes, 28 Blé', icone: 'menu-monde' }, { id: 'c', texte: 'Le Grand Étal', detail: 'Il faut 40 Blé', icone: 'menu-verrou', desactive: true }], { texte: 'Le Four banal est chaud.' }).then(v => { F.reponse = v; });
  },
  bulle() { ui.hudExploration(true); const b = h('div', { style: 'position:absolute;left:60%;top:60%;width:52px;height:52px;border-radius:50%;background:#B4623A' }); document.getElementById('interface')!.append(b); montrerBulle(b, [h('strong', null, 'Fait main'), h('p', null, 'Finir le combat sans manger de Pain de route. Bonus : + 20 % d’XP.')]); },
  /** &pnj=identifiant : un vrai habitant et sa vraie conversation (avec &reel) */
  dialogue() { ui.hudExploration(true); const vrai = q.has('pnj') ? D.pnj(q.get('pnj')!) : null; void ui.dialogue(vrai ?? PNJ, vrai ? systeme.dialogue(jeu.compte, jeu.artisan, vrai) : DIALOGUE).then(() => { F.reponse = 'fini'; }); },
  chargement() { ui.chargement('On enfourne les Prés-Salés…', q.has('part') ? nb('part', .5) : undefined); },
  exploration() { ui.hudExploration(true); },
  /** &etat= tour | sort | apercu | marche | autre | refus | presse | regarde | ratee ; &boss=lezard-prix ; &sort=3 (rang dans la barre) ; &monstres=4 */
  combat() {
    const a = jeu.compte.artisans, e = preparer({ monstres: nb('monstres', 4), boss: q.get('boss'), zone: q.get('zone') ?? 'pres-sales', minuteur: !q.has('sansminuteur'), commande: q.get('commande') });
    if (q.has('objets')) for (const x of a) x.sac.push({ uid: `pain-${x.id}`, ref: 'pain-de-route', n: 5 } as never);
    const c = conduire(e), etat = q.get('etat') ?? 'tour';
    F.combat = c; F.etat = e;
    document.querySelector<HTMLElement>('[data-cle="envoyer"]')?.click();
    const moi = e.combattants.find(x => x.id === c.infos.moi), sort = moi?.sorts[nb('sort', 1)];
    if (q.has('etats') && moi) { moi.etats.push({ etat: 'brule', tours: 2, couches: 1, source: null }, { etat: 'nappe', tours: 1, couches: 1, source: null }); moi.boucliers.push({ valeur: 60, restant: 45, tours: 2, source: null }); moi.victuailles = Math.round(moi.victuaillesMax * .62); }
    if (etat === 'sort' && sort) c.infos.choisi = sort.id;
    if (etat === 'apercu' && sort) { c.infos.choisi = sort.id; c.apercuSort(sort.id); }
    if (etat === 'marche') c.apercuMarche();
    if (etat === 'autre') { c.infos.moi = null; c.infos.temps = null; const i = e.frise.findIndex(id => e.combattants.find(x => x.id === id)?.camp === 'monstres'); e.indexActif = i; }
    if (etat === 'presse') c.infos.temps = { reste: 7, total: 45 };
    if (etat === 'regarde') c.infos.regarde = e.combattants.find(x => x.camp === 'monstres' && x.genre !== 'ustensile')?.id ?? null;
    if (etat === 'ratee' && e.commande) { e.commande.respectee = false; e.commande.raison = 'Sans contact : Mie-Laine a fini son tour au contact.'; }
    c.maj();
    if (etat === 'autre') ui.majCombat(e, { ...c.infos, moi: null });
  },
  /** &ratee, &abandon, &commandeRatee, &fete (zone libérée, succès, bestiaire), &gain=1 (de quoi monter de niveau) */
  addition() { const e = preparer({ monstres: nb('monstres', 4), boss: null, zone: q.get('zone') ?? 'pres-sales', minuteur: false, commande: q.get('commande') ?? 'a-la-chaine' }); if (q.has('gain')) for (const a of jeu.compte.artisans) a.xp += Math.round(systeme.progresNiveau(a).total * .36); conduire(e); servir(e, q); },
  titre() { void ui.ouvrir('titre'); },
  /** &pas=metier | allure | nom : les pas suivants s'atteignent par les onglets. */
  creation() { void ui.ouvrir('titre'); void ui.ouvrir('creation'); document.querySelector<HTMLElement>(`[data-cle="onglet-${q.get('pas') ?? 'metier'}"]`)?.click(); },
  placement() { const e = preparer({ monstres: nb('monstres', 4), boss: q.get('boss'), zone: q.get('zone') ?? 'pres-sales', minuteur: true, commande: q.get('commande') }); F.combat = conduire(e); F.etat = e; }
};

const lancer = VUES[vue];
if (!lancer) console.error(`Vue inconnue : ${vue}`); else await lancer();
for (const s of (q.get('clic') ?? '').split(';').filter(Boolean)) {
  await new Promise(f => setTimeout(f, 200));
  const e = /^\d+$/.test(s) ? null : document.querySelector<HTMLElement>(s);
  if (/^\d+$/.test(s)) await new Promise(f => setTimeout(f, Number(s))); else if (e) e.click(); else console.error(`Rien à toucher : ${s}`);
}

/** Ce qui déborde, les cibles trop petites, les textes trop petits, la part du terrain visible : relu par l'outil photo. */
Object.defineProperty(F, 'mesures', {
  get() {
    const p = document.getElementById('interface')!, o: Record<string, string[]> = { debord: [], cibles: [], petits: [] }, nom = (e: Element) => `${e.tagName.toLowerCase()}.${[...e.classList].join('.')} « ${(e.textContent ?? '').trim().slice(0, 26)} »`;
    const defile = (e: Element): boolean => { for (let x: Element | null = e.parentElement; x && x !== p; x = x.parentElement) if (/auto|scroll|hidden/.test(getComputedStyle(x).overflowX) && !x.classList.contains('couche')) return true; return false; };
    for (const e of p.querySelectorAll<HTMLElement>('*')) {
      const b = e.getBoundingClientRect();
      if (!b.width || !b.height || e.closest('[aria-hidden="true"], .lu, .annonce, .arrivee')) continue;
      if ((b.right > innerWidth + 1 || b.left < -1 || b.bottom > innerHeight + 1) && !defile(e)) o.debord!.push(`${nom(e)} ${Math.round(b.left)}→${Math.round(b.right)}, bas ${Math.round(b.bottom)}`);
      if (e.matches('button, a, input, select, [role="button"], [tabindex="0"]') && (b.width < 43.5 || b.height < 43.5)) o.cibles!.push(`${nom(e)} ${Math.round(b.width)}×${Math.round(b.height)}`);
      if ([...e.childNodes].some(n => n.nodeType === 3 && n.textContent!.trim()) && parseFloat(getComputedStyle(e).fontSize) < 12.9) o.petits!.push(`${nom(e)} ${getComputedStyle(e).fontSize}`);
    }
    // Une grille de points : combien tombent sur le terrain ?
    let libres = 0, tous = 0;
    for (let x = 6; x < innerWidth; x += 12) for (let y = 6; y < innerHeight; y += 12) { tous++; if (document.elementFromPoint(x, y)?.closest('#terrain')) libres++; }
    return { ...Object.fromEntries(Object.entries(o).map(([k, l]) => [k, [...new Set(l)].slice(0, 12)])), terrainLibre: `${Math.round((100 * libres) / tous)} %`, reponse: F.reponse ?? null };
  }
});
F.pret = true;
