// Page d'essai des panneaux du monde (développement seulement).
// Adresse : ?panneau=fiche-groupe&rang=3&brigade=2&props={…}&cas=porte,cle&clic=sélecteur;sélecteur&calme=1&vide=1
// rang : la zone où l'on en est (ordre de zones-ordre.json) ; vide : un compte tout neuf ; reel : le contenu du jeu, sans les fiches ; cas : voir SITUATIONS.
import { systeme } from '../src/systeme';
import { jeu } from '../src/noyau/jeu';
import { bus } from '../src/noyau/bus';
import { D, installer } from '../src/donnees';
import { monde } from '../src/monde';
import '../src/ui/styles/base.css';
import { installerCouches } from '../src/ui/base/couches';
import { message } from '../src/ui/base/messages';
import { ouvrirPanneau, panneauExiste } from '../src/ui/panneaux';
import ordre from '../donnees/communs/zones-ordre.json';
import type { Compte } from '../src/types/etat';
import { contenuDEssai } from './ui-3-contenu';

import.meta.glob('../src/ui/panneaux/{quetes,carte,voyage,bestiaire,fiche-monstre,fiche-groupe,donjon,succes,commande,lexique,reglages,concours,service}.ts', { eager: true });

const q = new URLSearchParams(location.search), nb = (k: string, d: number): number => (q.has(k) ? Number(q.get(k)) : d), F = window as unknown as Record<string, unknown>;
if (!q.has('reel')) installer(contenuDEssai());
jeu.sansSauvegarde();
if (q.has('calme')) document.documentElement.classList.add('calme');

const compte = systeme.nouveauCompte(), rang = nb('rang', 4), zones = ordre.map(z => z.id).filter(z => D.existe('zone', z)), ici = zones[rang] ?? zones[0], brigade = nb('brigade', 1);
const niveau = nb('niveau', ici ? Math.round(((D.zone(ici).niveaux?.[0] ?? 12) + (D.zone(ici).niveaux?.[1] ?? 12)) / 2) : 1);
const NOMS = [['Mie-Laine', 'levainqueur'], ['Gaspard', 'merlanceur'], ['Odette', 'legumancien'], ['Brice', 'traitreur']] as const;
NOMS.slice(0, Math.max(1, brigade)).forEach(([nom, classe], i) => systeme.creerArtisan(compte, { nom, classe, niveau, apparence: { sexe: i % 2 ? 'h' : 'f', peau: '#E8B98F', cheveux: '#6B3A1E', yeux: '#3B5E3A', tenue: ['#F4EAD6', '#B4623A', '#FFFFFF'] } }));
compte.brigade = compte.artisans.map(a => a.id);
jeu.installer(compte);
if (ici && !q.has('vide')) avancer(compte);

/** Un compte qui a déjà bien voyagé : tout ce qui précède `rang` est fait. */
function avancer(c: Compte): void {
  const a = c.artisans[0]!, village = (z: string) => D.zone(z).cartes.find(k => k.role === 'village')!.id;
  c.monde.temps = 5230;
  zones.slice(0, rang + 1).forEach((id, i) => {
    const z = D.zone(id), fini = i < rang, n = fini ? z.cartes.length : 5;
    for (const k of [...z.cartes].sort((x, y) => Number(y.role === 'village') - Number(x.role === 'village')).slice(0, n)) if (!c.monde.cartesVues.includes(k.id)) c.monde.cartesVues.push(k.id);
    c.monde.fours.push(village(id));
    z.monstres.forEach((m, k) => { if (fini || k < 3) c.bestiaire[m] = { vu: true, vaincus: fini ? 14 - k * 3 : k ? 0 : 3 }; });
    if (fini) {
      c.monde.zonesLiberees[id] = true;
      for (const d of z.donjons) { c.monde.donjonsFinis[d] = { fois: 1 + (i % 3), meilleurDifficulte: i % 3, defis: D.boss(D.donjon(d).boss).defis.slice(0, 1).map(x => x.id) }; c.bestiaire[D.donjon(d).boss] = { vu: true, vaincus: 1 + (i % 3) }; }
      for (const x of c.artisans) for (const k of D.tout.quetes.filter(x2 => x2.zone === id)) if (k.type === 'principale' || i % 2) x.quetes[k.id] = { etat: 'faite', etape: k.etapes.at(-1)!.id, compteurs: [], fin: i + 1 };
    }
  });
  for (const x of c.artisans) { x.position = { carte: village(ici!), case: [6, 6], regard: 'SE' }; x.ble = nb('ble', 1840); }
  c.artisans.forEach((x, i) => { x.victuailles = Math.round(systeme.caracteristiques(x).victuaillesMax * nb('vie', 1) * (1 - i * .1)); });
  c.compteurs['groupes-vaincus'] = 137; c.compteurs['fours-allumes'] = rang + 1; c.compteurs['commandes-reussies'] = 12;
  const quetes = D.tout.quetes.filter(k => k.zone === ici);
  for (const k of quetes.slice(0, 3)) systeme.accepterQuete(c, a, k.id);
  const princ = quetes.find(k => k.type === 'principale');
  if (princ && a.quetes[princ.id]) { a.quetes[princ.id]!.etape = princ.etapes[1]!.id; a.quetes[princ.id]!.compteurs = princ.etapes[1]!.objectifs.map((_, i) => 4 - i * 3); systeme.suivreQuete(a, princ.id); }
  for (const s of D.tout.succes.filter((_, i) => i % 5 === 0).slice(0, rang * 6)) c.succes[s.id] = { obtenu: 1 };
}

/** Le groupe à montrer pour la fiche de groupe : celui de l'adresse, un rare s'il est demandé, sinon le premier de la zone. */
function groupeDEssai(): { carte: string; groupe: string } {
  const cartes = D.zone(ici!).cartes.filter(k => k.role !== 'village');
  let vu: { carte: string; groupe: string } | null = null;
  for (const k of cartes) for (const g of monde.groupes(compte, k.id)) {
    const ok = (!q.has('rare') || g.rare) && g.membres.length >= nb('membres', 1);
    if (ok || !vu) vu = { carte: k.id, groupe: g.uid };
    if (ok) { g.depuis = compte.monde.temps - nb('attente', 190); return vu; }
  }
  return vu ?? { carte: '', groupe: '' };
}

/** Ce qui déborde, les cibles trop petites, les textes trop petits : relu par l'outil photo. */
Object.defineProperty(F, 'mesures', {
  get() {
    const p = [...document.querySelectorAll<HTMLElement>('.panneau')].at(-1);
    if (!p) return { rien: true };
    const r = p.getBoundingClientRect(), o: Record<string, string[]> = { debord: [], cibles: [], petits: [] }, nom = (e: Element) => `${e.tagName.toLowerCase()}.${[...e.classList].join('.')} « ${(e.textContent ?? '').trim().slice(0, 26)} »`;
    const defile = (e: Element | null): boolean => { for (let x = e; x && x !== p; x = x.parentElement) if (/auto|scroll|hidden/.test(getComputedStyle(x).overflowX) && !x.classList.contains('panneau__corps')) return true; return false; };
    for (const e of p.querySelectorAll<HTMLElement>('*')) {
      const b = e.getBoundingClientRect();
      if (!b.width || !b.height || e.closest('[aria-hidden="true"], .lu')) continue;
      if ((b.right > r.right + 1 || b.left < r.left - 1) && !defile(e)) o.debord!.push(`${nom(e)} ${Math.round(b.left)}→${Math.round(b.right)}`);
      if (e.matches('button, a, input, select, [role="button"], [tabindex="0"]') && (b.width < 43.5 || b.height < 43.5)) o.cibles!.push(`${nom(e)} ${Math.round(b.width)}×${Math.round(b.height)}`);
      if ([...e.childNodes].some(n => n.nodeType === 3 && n.textContent!.trim()) && parseFloat(getComputedStyle(e).fontSize) < 12.9) o.petits!.push(`${nom(e)} ${getComputedStyle(e).fontSize}`);
    }
    const corps = p.querySelector('.panneau__corps')!;
    return { ...Object.fromEntries(Object.entries(o).map(([k, l]) => [k, [...new Set(l)].slice(0, 12)])), taille: [Math.round(r.width), Math.round(r.height)], corps: [corps.clientHeight, corps.scrollHeight], large: corps.scrollWidth - corps.clientWidth };
  }
});

installerCouches(document.getElementById('interface')!);
bus.sur('demande', d => { F.demande = d; console.log('demande', JSON.stringify(d)); });
bus.sur('message', m => { console.log('message', m.genre, m.texte); message(m.texte, m.genre); });
Object.assign(F, { jeu, systeme, monde, D, ouvrirPanneau, bus });

// ?monde=1 : la toile de la carte du monde toute seule
if (q.has('monde')) void (async () => {
  const { pays } = await import('../src/ui/panneaux/monde/geographie'), { peindreMonde, embrumer } = await import('../src/ui/panneaux/monde/peinture'), l = pays(), t = performance.now();
  const c = await peindreMonde(l, new Set(q.has('libre') ? l.map(p => p.id) : Object.keys(compte.monde.zonesLiberees)));
  console.error('peint en', Math.round(performance.now() - t), 'ms');
  const boite = document.createElement('div'); boite.style.cssText = "position:absolute;inset:0;background:url('/ressources/sols/creme.webp') 0 0/280px;z-index:9";
  for (const k of q.has('brume') ? [c, embrumer(l, new Set(compte.monde.cartesVues))] : [c]) { k.style.cssText = `position:absolute;left:${nb('x', 0)}px;top:${nb('y', 0)}px;width:${nb('taille', 1000)}px;height:${nb('taille', 1000)}px`; boite.append(k); }
  document.body.append(boite);
})();

const panneau = q.get('panneau') ?? 'fiche-groupe', demandes = q.has('props') ? JSON.parse(q.get('props')!) as Record<string, unknown> : null;

/** Les situations de l'adresse (?cas=porte,cle) : elles s'appliquent dans l'ordre, avant d'ouvrir le panneau. */
const SITUATIONS: Record<string, () => void> = {
  combat: () => { document.documentElement.classList.add('en-combat'); },
  personne: () => { compte.artisans.length = 0; compte.brigade.length = 0; },
  porte: () => { for (const a of compte.artisans) a.position.carte = donjon().porte.carte; },
  cle: () => donner(donjon().cle, 1),
  visite: () => { SITUATIONS.porte!(); SITUATIONS.cle!(); systeme.entrerDonjon(compte, donjon().id, 0); compte.monde.donjonEnCours!.salle = Math.min(2, donjon().salles.length); },
  pause: () => { SITUATIONS.visite!(); systeme.sortirDonjon(compte); },
  loin: () => { for (const a of compte.artisans) a.position.carte = D.zone(ici!).cartes.find(k => k.role !== 'village')!.id; },
  commande: () => { const c = systeme.commandeDuJour(compte); donner(c.objet.id, c.n); },
  rendre: () => { const a = compte.artisans[0]!, k = D.tout.quetes.find(x => x.zone === ici && x.type === 'principale')!, e = k.etapes.at(-1)!; a.quetes[k.id] = { etat: 'encours', etape: e.id, compteurs: e.objectifs.map(o => ('n' in o ? Number(o.n) : 1)) }; },
  concours: () => { compte.monde.concours = { cote: 1240, victoires: 9, defaites: 3, serie: 4 }; },
  service: () => {
    systeme.commencerService(compte);
    const s = compte.monde.serviceSansFin!, gens = compte.artisans.map(a => ({ nom: a.nom, classe: a.classe, niveau: a.niveau }));
    s.meilleurEtage = 9;
    Object.assign(s, { palmares: [{ etage: 9, temps: 10, artisans: gens }, { etage: 4, temps: 4, artisans: gens.slice(0, 1) }] });
    s.enCours = { etage: 7, recettes: ['pate-levee', 'cafe-serre', 'pate-levee', 'coup-de-feu', 'croute-doree'], contraintes: ['monstres-epices', 'vaisselle-fragile', 'monstres-epices', 'cuisson-lente', 'service-rapide'] };
  },
  etage: () => { SITUATIONS.service!(); const e = compte.monde.serviceSansFin!.enCours!; e.recettes.push('coup-de-feu'); e.contraintes.push('sans-pain'); }
};
const donjon = () => D.donjon(typeof demandes?.donjon === 'string' ? demandes.donjon : D.zone(ici!).donjons[0]!);
const donner = (ref: string, n: number): void => void systeme.ajouterObjet(compte.artisans[0]!, { uid: ref, ref, n });
for (const nom of (q.get('cas') ?? '').split(',').filter(Boolean)) if (Object.hasOwn(SITUATIONS, nom)) SITUATIONS[nom]!(); else console.error(`Situation inconnue : ${nom}`);

const props = demandes ?? (panneau === 'fiche-groupe' ? groupeDEssai() : {});
if (!panneauExiste(panneau)) console.error(`Panneau pas encore écrit : ${panneau}`);
void ouvrirPanneau(panneau, props);
const clics = (q.get('clic') ?? '').split(';').filter(Boolean);
(async () => {
  for (const s of clics) {
    await new Promise(f => setTimeout(f, 180));
    const e = /^y=/.test(s) ? null : document.querySelector<HTMLElement>(s);
    if (e) e.click(); else if (/^y=/.test(s)) [...document.querySelectorAll('.panneau__corps')].at(-1)!.scrollTop = Number(s.slice(2)); else console.error(`Rien à toucher : ${s}`);
  }
  F.pret = true;
})();
