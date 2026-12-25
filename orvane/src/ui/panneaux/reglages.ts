// Les réglages : le son, le combat, l'écran, le rythme, et la sauvegarde qu'on emporte ou qu'on efface.
import { systeme } from '../../systeme';
import { son } from '../../audio';
import { CONST } from '../../combat/constantes';
import { jeu } from '../../noyau/jeu';
import { exporterCode, importerCode, stockage } from '../../noyau/stockage';
import { pluriel } from '../../noyau/textes';
import { iconeUi } from '../../rendu/icones';
import type { Compte, OptionsJeu } from '../../types/etat';
import { COUP_DE_POUCE } from '../../systeme/constantes';
import { confirmer } from '../base/boites';
import { message } from '../base/messages';
import { bouton, interrupteur, titreSection } from '../composants';
import { h, type Enfant } from '../dom';
import { definirPanneau } from '../panneaux';
import { nomDeClasse } from './artisan/mots';
import { demander, fr } from './monde/commun';

/** Le numéro du fichier VERSION, posé par la construction (vite.config.ts). */
declare const __VERSION__: string;
const version = typeof __VERSION__ === 'string' ? __VERSION__ : '';

/** Un choix parmi quelques-uns, côte à côte, avec une phrase qui explique celui qu'on a pris. */
function reglette<T extends string | number | boolean>(titre: string, options: readonly (readonly [valeur: T, nom: string, detail?: string])[], actuel: T, changer: (v: T) => void): HTMLElement {
  const detail = h('p.reglette__dit', { 'aria-live': 'polite' }), dire = (v: T) => { detail.textContent = fr(options.find(o => o[0] === v)?.[2] ?? ''); detail.hidden = !detail.textContent; };
  const boutons = options.map(([v, nom]) => h('button', { type: 'button', role: 'radio', 'aria-checked': String(v === actuel), data: { cle: `${titre}-${v}` }, onclick: () => { boutons.forEach((b, i) => b.setAttribute('aria-checked', String(options[i]![0] === v))); dire(v); changer(v); } }, nom));
  dire(actuel);
  return h('div.reglette', { role: 'radiogroup', 'aria-label': titre }, h('strong', null, titre), h('div.reglette__choix', null, boutons), detail);
}
/** Un curseur de volume : le pouce est un petit pain. */
function curseur(titre: string, icone: string, valeur: number, bouger: (v: number) => void, lacher?: () => void): HTMLElement {
  const v = Math.round(valeur * 100), nombre = h('output', null, `${v} %`), e = h('input', { type: 'range', min: 0, max: 100, step: 5, value: v, 'aria-label': titre, style: { '--v': `${v}%` }, data: { cle: titre },
    oninput: () => { const n = Number(e.value); e.style.setProperty('--v', `${n}%`); nombre.textContent = n ? fr(`${n} %`) : 'coupé'; bouger(n / 100); }, onchange: () => lacher?.() }) as HTMLInputElement;
  if (!v) nombre.textContent = 'coupé';
  return h('label.curseur', null, iconeUi(icone, 36), h('strong', null, titre), nombre, e);
}

const RYTHMES = [[1, 'Classique', 'Le vrai chemin de l’apprenti : long, et chaque niveau compte.'], [3, 'Rapide', 'Trois fois plus d’XP. Pour qui n’a que la pause de midi.'], [8, 'Découverte', 'Huit fois plus d’XP. Pour suivre l’histoire et voir du pays.']] as const;
const quiEstLa = (c: Compte): string => c.artisans.map(a => `${a.nom}, ${nomDeClasse(a)} de niveau ${a.niveau}`).join(' ; ');

/** Recopie un texte ; le presse-papiers peut être interdit, alors on le sélectionne pour le joueur. */
async function copier(zone: HTMLTextAreaElement): Promise<void> {
  zone.focus(); zone.select();
  try { await navigator.clipboard.writeText(zone.value); message('Copié. Colle-le dans un endroit sûr : un message à toi-même, une note…', 'succes'); }
  catch { if (document.execCommand('copy')) message('Copié. Garde-le dans un endroit sûr.', 'succes'); else message('Le texte est sélectionné : copie-le à la main.', 'info'); }
}

/** Vrai du premier tour à l'addition : la régie ignore alors toute demande, et changer de partie laisserait la brigade sans artisans. */
const enCombat = (): boolean => document.documentElement.classList.contains('en-combat');
/** Le combat a pu commencer sous les réglages déjà ouverts (on marche vers un groupe) : on regarde encore au moment d'agir. */
function refuse(): boolean { const oui = enCombat(); if (oui) message('Finis d’abord ton combat.', 'refus'); return oui; }

function sauvegarde(fermer: () => void, dansLeJeu: boolean): HTMLElement {
  if (enCombat()) return h('section', null, titreSection('Ta partie'), h('p.note', null, 'Finis d’abord ton combat. Ensuite, tu pourras l’exporter, l’importer ou l’effacer ici.'));
  const compte = jeu.compte, atelier = h('div.sauvegarde');
  const montrer = (...quoi: Enfant[]) => { atelier.replaceChildren(h('div.sauvegarde__boite', null, ...quoi)); atelier.scrollIntoView({ block: 'nearest' }); };
  /** La partie en cours est gardée à part quand une autre prend sa place ; pas quand on l'efface. */
  const installer = (c: Compte, dit: string, garder = compte.artisans.length > 0) => {
    if (refuse()) return;
    if (garder) { jeu.sauver(); stockage.mettreDeCote('compte'); }
    jeu.installer(c); jeu.sauver(); fermer(); demander({ quoi: 'titre' }); message(dit, 'succes');
  };
  const exporter = async () => {
    const zone = h('textarea', { readonly: true, rows: 4, 'aria-label': 'Ta sauvegarde', spellcheck: 'false' }) as HTMLTextAreaElement;
    zone.value = await exporterCode(compte);
    montrer(h('p', null, 'Voilà toute ta partie, en un seul texte. Recopie-le sur un autre téléphone pour y continuer.'), zone, bouton('Copier le texte', { genre: 'principal', large: true, cle: 'copier', clic: () => void copier(zone) }));
  };
  const importer = () => {
    const zone = h('textarea', { rows: 4, placeholder: 'Colle ici ton texte de sauvegarde', 'aria-label': 'Sauvegarde à reprendre', spellcheck: 'false', autocapitalize: 'off' }) as HTMLTextAreaElement;
    const reprendre = async () => {
      if (!zone.value.trim()) return message('Colle d’abord ton texte de sauvegarde.', 'refus');
      try {
        const brut = zone.value.trim(), lu = systeme.chargerCompte(brut.startsWith('{') ? brut : await importerCode(brut)), qui = quiEstLa(lu.compte);
        if (!qui) return message('Il n’y a aucun artisan dans ce texte. Est-il entier ?', 'refus');
        if (await confirmer(fr(`Dans cette sauvegarde : ${qui}.${!compte.artisans.length ? '' : jeu.sauver() ? ' Elle prendra la place de ta partie actuelle, qui sera gardée à part.' : ' Elle prendra la place de ta partie actuelle, et cet appareil ne peut pas la garder : exporte-la d’abord.'}`), { titre: 'Reprendre cette partie ?', oui: 'Reprendre', danger: compte.artisans.length > 0 })) installer(lu.compte, lu.reparations.length ? `Partie reprise. ${lu.reparations[0]}` : 'Partie reprise. Bon retour en cuisine !');
      } catch { message('Ce texte n’est pas une sauvegarde d’Orvane, ou il en manque un bout.', 'refus'); }
    };
    montrer(h('p', null, 'Colle le texte que tu avais copié, du premier au dernier caractère.'), zone, bouton('Reprendre cette partie', { genre: 'principal', large: true, cle: 'reprendre', clic: () => void reprendre() }));
    zone.focus();
  };
  const dAvant = stockage.deCote('compte');
  const revenir = async () => {
    try {
      const lu = systeme.chargerCompte(dAvant), qui = quiEstLa(lu.compte);
      if (await confirmer(fr(`Dans la partie d’avant : ${qui}. Celle d’aujourd’hui sera gardée à part à son tour.`), { titre: 'Changer de partie ?', oui: 'Changer' })) installer(lu.compte, 'Te revoilà dans ta partie d’avant.');
    } catch { message('La partie d’avant ne se lit plus.', 'refus'); }
  };
  const effacer = async () => {
    if (!await confirmer(fr(`${pluriel(compte.artisans.length, 'artisan')} : ${quiEstLa(compte)}. Tout partira à la plonge.`), { titre: 'Effacer ta partie ?', oui: 'Effacer', non: 'Garder', danger: true })) return;
    if (!await confirmer('Personne ne pourra la retrouver, pas même Mère Fournil. Vraiment ?', { titre: 'Tout effacer pour de bon ?', oui: 'Oui, tout effacer', non: 'Non, je garde', danger: true })) return;
    if (refuse()) return;
    stockage.effacer('compte');
    installer(systeme.nouveauCompte(), 'Tout est effacé. Le plan de travail est propre.', false);
  };
  return h('section', null, titreSection('Ta partie'), h('p.note', null, jeu.enregistre ? 'Elle s’enregistre toute seule, sur cet appareil seulement.' : 'Cet appareil refuse de l’enregistrer : exporte-la avant de fermer le jeu, sinon elle sera perdue.'), h('div.rangee', null,
    compte.artisans.length ? bouton('Exporter', { icone: 'menu-coffre', cle: 'exporter', clic: () => void exporter() }) : null, bouton('Importer', { icone: 'menu-sac', cle: 'importer', clic: importer })),
    dAvant ? h('div.rangee', null, bouton('Revenir à la partie d’avant', { genre: 'discret', cle: 'avant', clic: () => void revenir() })) : null, atelier,
    compte.artisans.length ? h('div.rangee', null, dansLeJeu ? bouton('Écran titre', { genre: 'ardoise', cle: 'titre', clic: () => { if (refuse()) return; jeu.sauver(); fermer(); demander({ quoi: 'titre' }); } }) : null, bouton('Tout effacer', { genre: 'danger', cle: 'effacer', clic: () => void effacer() })) : null);
}

definirPanneau({
  // Figé : un curseur qu'on tient ne doit pas être redessiné sous le doigt.
  nom: 'reglages', titre: 'Réglages', icone: 'menu-reglages', fige: true,
  rendre(c) {
    if (!jeu.charge) return;
    const compte = jeu.compte, o = compte.options, changer = (x: Partial<OptionsJeu>) => systeme.changerOptions(compte, x), volumes = () => son.volumes(o.volumeMusique, o.volumeSons);
    // La scène de combat ne lit ces deux leviers qu'au premier tour.
    const ensuite = enCombat() ? ' Pris en compte au prochain combat.' : '';
    const levier = (texte: string, cle: 'minuteur' | 'accelerer' | 'coordonnees' | 'boussole' | 'coupDePouce' | 'economie', detail: string): HTMLElement => { const b = interrupteur(texte, o[cle], () => { changer({ [cle]: !o[cle] }); b.setAttribute('aria-checked', String(o[cle])); }, detail); return b; };
    c.corps.append(
      h('section', null, titreSection('Le son'), curseur('Musique', 'menu-son', o.volumeMusique, v => { changer({ volumeMusique: v }); volumes(); }), curseur('Bruits de cuisine', 'menu-messages', o.volumeSons, v => { changer({ volumeSons: v }); volumes(); }, () => son.jouer('ble'))),
      h('section', null, titreSection('En combat'), levier('Minuteur', 'minuteur', `${CONST.MINUTEUR_S} secondes par tour. Coupé, chaque tour dure le temps que tu veux.${ensuite}`), levier('Accélérer', 'accelerer', `Les coups et les déplacements s’enchaînent plus vite.${ensuite}`),
        levier('Coup de pouce', 'coupDePouce', fr(`Après une défaite, un donjon, un boss ou un maître revient un peu moins fort : ${COUP_DE_POUCE.pct} % par essai perdu, ${COUP_DE_POUCE.pct * COUP_DE_POUCE.max} % au plus.${ensuite}`)),
        reglette('Vitesse des monstres', [[1, 'Normale', 'On a le temps de voir venir.'], [2, 'Double', 'Ils jouent leur tour deux fois plus vite.']], o.vitesseMonstres, v => changer({ vitesseMonstres: v })),
        reglette('Une Commande tenue te donne', [['savoirFaire', 'Plus d’XP', 'Ton choix habituel. Il se change encore avant chaque combat.'], ['ristourne', 'Plus de butin', 'Ton choix habituel. Il se change encore avant chaque combat.']], o.bonusCommande, v => changer({ bonusCommande: v }))),
      h('section', null, titreSection('À l’écran'), reglette<boolean | 'systeme'>('Animations', [['systeme', 'Auto', 'Comme le réglage de ton appareil.'], [false, 'Toutes', 'Ça mijote, ça fume, ça bouge.'], [true, 'Réduites', 'Moins de mouvement, pour les yeux fatigués.']], o.animationsReduites, v => changer({ animationsReduites: v })),
        reglette('Taille du texte', [['normale', 'Normale'], ['grande', 'Grande', 'Des lettres plus grandes dans tous les panneaux.']], o.tailleTexte, v => changer({ tailleTexte: v })),
        reglette('Beauté de l’image', [['auto', 'Auto', 'Le jeu choisit ce que ton appareil supporte.'], ['haute', 'Haute', 'Toutes les lumières et toutes les ombres.'], ['normale', 'Normale', 'Un bon équilibre.'], ['basse', 'Légère', 'Pour les appareils modestes et les petites batteries.']], o.qualite, v => changer({ qualite: v })),
        levier('Économiser la batterie', 'economie', 'Trente images par seconde au plus : c’est moins fluide, mais ton appareil chauffe moins et tient plus longtemps.'),
        levier('Boussole de quête', 'boussole', 'Un médaillon montre où mène ta quête. Touche-le : ton artisan y marche, de carte en carte.'),
        levier('Coordonnées', 'coordonnees', 'Ta position sur le quadrillage, à côté du nom du lieu.')),
      h('section', null, titreSection('Ton rythme'), reglette('Tu gagnes de l’XP', RYTHMES, o.rythmeXp, v => changer({ rythmeXp: v }))),
      sauvegarde(c.fermer, !document.querySelector('[data-panneau="titre"]')), version ? h('p.note.numero', null, `Orvane, version ${version}`) : '');
  }
});
