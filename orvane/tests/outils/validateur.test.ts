// Le validateur : la zone modèle passe sans faute ; une bêtise à la fois, chaque type de faute se voit, au bon endroit, avec de quoi la corriger.
import { describe, expect, it } from 'vitest';
import { valider } from '../../outils/validation/valider';
import { CODES, type Code, type Gravite, type Probleme } from '../../outils/validation/rapport';
import { rediger } from '../../outils/valider-contenu';
import { communs, contenu, copie, MODELE, type Libre } from './aide';

type Fichiers = Record<string, Libre>;
const base = contenu(), Z = `zones/${MODELE}`;
const controler = (f: Fichiers, strict = false): Probleme[] => valider(f, { casting: communs.castings, mecaniques: communs.mecaniques, strict }).rapport.problemes;
const dire = (l: Probleme[]): string => l.map(p => `${p.gravite} ${p.code} ${p.fichier} ${p.ou} : ${p.message}`).join('\n').slice(0, 1500);

it('la zone modèle et les données communes passent sans faute', () => {
  const l = controler(copie(base)).filter(p => p.gravite === 'faute');
  expect(l, dire(l)).toEqual([]);
});

/** [type attendu, gravité, la bêtise, comment la faire, fichier visé, mots du message ou de l'endroit] */
type Cas = [Code, Gravite, string, (f: Fichiers) => void, string, RegExp];
const de = (f: Fichiers, nom: string): Libre => f[`${Z}/${nom}.json`], premier = (f: Fichiers, nom: string, id?: string): Libre => (id ? de(f, nom).find((x: Libre) => x.id === id) : de(f, nom)[0]);
const piece = (f: Fichiers): Libre => de(f, 'objets').find((o: Libre) => o.equipement?.panoplie);
const secret = (o: Libre = {}): Libre => ({ id: `${MODELE}.essai`, nom: 'Essai', zone: MODELE, carte: `${MODELE}.dune-part`, signe: 'coffre', indice: 'Un coffre.', trouve: 'Ouvert.', geste: { type: 'toucher', n: 5 }, recompenses: { ble: 5 }, ...o });
/** Huit réponses de plus au premier échange, chacune à sa condition. */
const huit = (f: Fichiers, condition: (i: number) => Libre): void => { const n = de(f, 'dialogues')[0].noeuds[0]; n.reponses = [...Array.from({ length: 7 }, (_, i) => ({ texte: `Question ${i + 1} ?`, condition: condition(i) })), { texte: 'Au revoir.' }]; };
/** Une quête d'une étape, sans conversation. */
const etape = (f: Fichiers, objectif: Libre, o: Libre = {}): void => { const q = de(f, 'quetes').find((x: Libre) => x.type === 'secondaire'); q.etapes = [{ id: 'e1', texte: 'Essai.', objectifs: [objectif] }]; Object.assign(q, o); };
const deMetier = (f: Fichiers, sorts: Libre[], classe = 'merlanceur'): void => { Object.assign(piece(f).equipement, { condition: { classe: [classe] }, sorts }); };
const cas: Cas[] = [
  ['chargement', 'faute', 'un fichier illisible', f => { f[`${Z}/pnj.json`] = new Error('virgule en trop'); }, 'pnj.json', /virgule en trop/],
  ['chargement', 'faute', 'un fichier que le jeu ne lit pas', f => { f[`${Z}/montres.json`] = []; }, 'montres.json', /fichier inconnu/],
  ['format', 'faute', 'un texte à la place d\'un nombre', f => { premier(f, 'monstres').cm = 'six'; }, 'monstres.json', /cm/],
  ['champ-manquant', 'faute', 'un monstre sans texte', f => { delete premier(f, 'monstres').texte; }, 'monstres.json', /texte/],
  ['champ-inconnu', 'faute', 'un champ mal écrit', f => { premier(f, 'monstres').victualles = 3; }, 'monstres.json', /victualles/],
  ['id', 'faute', 'un identifiant avec un accent', f => { premier(f, 'objets').id = 'bosse-à-infuser'; }, 'objets.json', /bosse-à-infuser/],
  ['id-double', 'faute', 'deux objets du même nom', f => { de(f, 'objets').push(copie(premier(f, 'objets'))); }, 'objets.json', /bosse-a-infuser/],
  ['reference', 'faute', 'un butin qui n\'existe pas', f => { premier(f, 'monstres').butin[0].objet = 'bosse-a-infusser'; }, 'monstres.json', /bosse-a-infuser/],
  ['reference', 'faute', 'un succès qui compte ce que le jeu ne compte pas', f => { premier(f, 'succes').condition = { type: 'compteur', compteur: 'monstre-vaincus', n: 10 }; }, 'succes.json', /monstre-vaincus/],
  ['reference', 'faute', 'un succès impossible à finir', f => { premier(f, 'succes').condition = { type: 'compteur', compteur: 'fours-allumes', n: 400 }; }, 'succes.json', /400, c'est trop/],
  ['icone', 'faute', 'une icône inconnue', f => { premier(f, 'objets').icone.forme = 'licorne'; }, 'objets.json', /licorne/],
  ['dessin', 'faute', 'un monstre que personne n\'a peint', f => { premier(f, 'monstres').dessin = 'dromadaire'; }, 'monstres.json', /dromadaire/],
  ['apparence', 'faute', 'un motif inconnu', f => { piece(f).equipement.apparence.motif = 'zebre'; }, 'objets.json', /zebre/],
  ['budget', 'faute', 'une toque trois fois trop forte', f => { const s = piece(f).equipement.stats; for (const k of Object.keys(s)) s[k] = s[k].map((x: number) => x * 3); }, 'objets.json', /./],
  ['panoplie', 'faute', 'une panoplie qui oublie une pièce', f => { premier(f, 'panoplies').pieces.pop(); }, 'objets.json', /panoplie/],
  ['niveau', 'faute', 'un monstre hors des niveaux de sa zone', f => { premier(f, 'monstres').niveaux = [80, 90]; }, 'monstres.json', /niveau/],
  ['prix', 'faute', 'une boutique qui brade', f => { const b = de(f, 'boutiques').find((x: Libre) => x.id.endsWith('.guichet')); b.articles[0].prix = 1; }, 'boutiques.json', /1 Blé/],
  ['sort', 'faute', 'un sort sans effet', f => { premier(f, 'monstres').sorts[0].effets = []; }, 'monstres.json', /./],
  ['monstre', 'faute', 'un monstre qui tape cinq fois trop fort', f => { delete de(f, 'zone').mordant; premier(f, 'monstres').multiplicateurs.degats = 5; }, 'monstres.json', /./],
  ['boss', 'faute', 'neuf ennemis à la fois', f => { premier(f, 'boss').gardes = ['sucricate', 'scarabeignet'].map(monstre => ({ monstre, n: [4, 4, 4, 4] })); }, 'boss.json', /9 ennemis/],
  ['condition', 'faute', 'une condition jamais vraie', f => { premier(f, 'pnj').condition = { type: 'et', conditions: [{ type: 'niveau', min: 50 }, { type: 'niveau', max: 10 }] }; }, 'pnj.json', /jamais vraie/],
  ['obtention', 'faute', 'une quête demande un objet que personne n\'a', f => { for (const m of de(f, 'monstres')) m.butin = m.butin.filter((b: Libre) => b.objet !== 'feuille-envolee'); }, 'quetes.json', /Feuille envolée/],
  ['quete', 'faute', 'une quête qui s\'attend elle-même', f => { const q = de(f, 'quetes').find((x: Libre) => x.type === 'secondaire'); q.prealables = [{ type: 'quete', quete: q.id, etat: 'faite' }]; }, 'quetes.json', /attend qu'elle-même/],
  ['dialogue', 'faute', 'une réponse qui ne mène nulle part', f => { const n = de(f, 'dialogues').flatMap((d: Libre) => d.noeuds).find((x: Libre) => x.reponses[0]?.vers); n.reponses[0].vers = 'nulle-part'; }, 'dialogues.json', /nulle-part/],
  ['carte', 'faute', 'des monstres dans le village', f => { de(f, 'zone').cartes.find((c: Libre) => c.role === 'village').groupes = { nombre: [2, 3] }; }, 'zone.json', /village/],
  ['secret', 'avertissement', 'un geste répété sans un mot d\'encouragement', f => { f[`${Z}/secrets.json`] = [secret()]; }, 'secrets.json', /bonne voie/],
  ['carte', 'faute', 'un secret dans une salle de donjon', f => { f[`${Z}/secrets.json`] = [secret({ carte: de(f, 'donjons')[0].salles[0].carte.id })]; }, 'secrets.json', /salle de donjon/],
  ['condition', 'faute', 'un signe du soir dont le geste ne marche qu\'à midi', f => { f[`${Z}/secrets.json`] = [secret({ visible: { type: 'heure', de: 19, a: 21 }, quand: { type: 'heure', de: 12, a: 13 } })]; }, 'secrets.json', /ne marche jamais/],
  ['zone-isolee', 'faute', 'un pays sans route', f => { f['zones/patacombes/zone.json'] = { ...copie(de(f, 'zone')), id: 'patacombes', niveaux: [161, 168], bloc: null, monstres: [], rares: [], groupes: [], recoltes: [], donjons: [], passages: [], cartes: de(f, 'zone').cartes.map((c: Libre) => ({ id: c.id.replace(MODELE, 'patacombes'), nom: c.nom, pos: null, role: 'village', traits: c.traits })) }; }, 'patacombes/zone.json', /aucun chemin/],
  ['zone-absente', 'avertissement', 'une quête d\'une zone pas encore écrite', () => {}, 'dialogues.json', /pointe-de-brie/],
  ['recette', 'faute', 'un objet qui sert à se fabriquer', f => { const r = premier(f, 'recettes'); r.ingredients[0].objet = r.objet; }, 'recettes.json', /lui-même/],
  ['calendrier', 'faute', 'un jour sans fête', f => { f['communs/calendrier.json'].splice(100, 1); }, 'calendrier.json', /101/],
  ['grimoire', 'faute', 'un grimoire à qui il manque un sort', f => { f['sorts/merlanceur.json'].pop(); }, 'merlanceur.json', /15 emplacements/],
  ['grimoire', 'faute', 'une recette de famille qui soigne', f => { f['communs/famille.json'][0].sort.effets = [{ type: 'soin', min: 5, max: 8 }]; }, 'famille.json', /soignent/],
  ['grimoire', 'faute', 'un donjon qui garde deux recettes', f => { f['communs/famille.json'][1].donjon = f['communs/famille.json'][0].donjon; }, 'famille.json', /garde déjà/],
  ['grimoire', 'faute', 'une page de famille à moitié vide', f => { f['communs/famille.json'].pop(); }, 'famille.json', /qu'une recette/],
  ['courbes', 'faute', 'une courbe qui redescend', f => { f['communs/courbes.json'].H[50] = 3; }, 'courbes.json', /./],
  ['typographie', 'avertissement', 'une espace ordinaire avant un point d\'exclamation', f => { premier(f, 'monstres').texte = 'Quelle belle bosse !'; }, 'monstres.json', /ins[ée]cable/],
  ['accent', 'avertissement', 'un accent oublié', f => { premier(f, 'monstres').texte = 'Un gateau sur la bosse.'; }, 'monstres.json', /gateau/],
  ['mot-interdit', 'faute', 'un mot venu d\'un autre jeu', f => { premier(f, 'monstres').texte = 'Il ressemble à un bouftou.'; }, 'monstres.json', /bouftou/i],
  ['longueur', 'avertissement', 'un nom à rallonge', f => { premier(f, 'objets').nom = 'La très longue et très vieille bosse à infuser du désert'; }, 'objets.json', /signes/],
  ['budget', 'faute', 'une pièce qui change un sort, ouverte à tous', f => { piece(f).equipement.sorts = [{ sort: 'merlanceur.harpon', rayon: 1 }]; }, 'objets.json', /change un sort sans être réservé/],
  ['budget', 'faute', 'une pièce de métier ouverte à tous', f => { piece(f).equipement.qualite = 'metier'; }, 'objets.json', /pièce de métier sans être réservé/],
  ['budget', 'faute', 'une relance offerte à un sort qui n\'en a pas', f => { deMetier(f, [{ sort: 'merlanceur.harpon', relance: -1 }]); }, 'objets.json', /ne change rien à « Harpon/],
  ['reference', 'faute', 'une pièce qui change le sort d\'un autre métier', f => { deMetier(f, [{ sort: 'levainqueur.fournee', rayon: 1 }]); }, 'objets.json', /levainqueur\.fournee/],
  ['niveau', 'faute', 'une pièce qui change un sort appris bien après elle', f => { deMetier(f, [{ sort: 'merlanceur.raz-de-maree', cm: -1 }]); }, 'objets.json', /s'apprend au niveau 182/],
  ['quete', 'faute', 'un duel contre quelqu\'un sans métier', f => { etape(f, { type: 'duel', pnj: de(f, 'pnj').find((p: Libre) => !p.dessin.classe).id }); }, 'quetes.json', /n'a pas de classe/],
  ['quete', 'faute', 'un duel que personne ne lance', f => { const p = premier(f, 'pnj'); p.dessin = { classe: 'merlanceur', sexe: 'f' }; etape(f, { type: 'duel', pnj: p.id }); }, 'quetes.json', /ne lance ce duel/],
  ['quete', 'faute', 'un geste de métier demandé à tout le monde', f => { etape(f, { type: 'geste', n: 3 }); }, 'quetes.json', /ouverte à toutes les classes/],
  ['quete', 'faute', 'une quête de classe ouverte à tout le monde', f => { etape(f, { type: 'vaincre-groupe', n: 1 }, { type: 'classe', prealables: [] }); }, 'quetes.json', /ouverte à tout le monde/],
  ['dialogue', 'avertissement', 'huit réponses à la fois', f => { huit(f, i => ({ type: 'niveau', min: i + 1 })); }, 'dialogues.json', /8 réponses/],
  ['comptes', 'avertissement', 'un monstre du casting oublié', f => { const m = de(f, 'monstres').pop(); for (const g of de(f, 'zone').groupes) g.composition = g.composition.filter((x: string) => x !== m.id); }, 'monstres.json', /du casting manque/]
];

describe('chaque type de faute', () => {
  const connus = new Set(controler(copie(base)).map(p => `${p.code} ${p.ou}`));
  it.each(cas)('%s (%s) : %s', (code, gravite, _, abimer, fichier, mots) => {
    const f = copie({ ...base }) as Fichiers;
    abimer(f);
    const tous = controler(f), l = tous.filter(p => p.code === code && p.gravite === gravite && p.fichier.endsWith(fichier));
    expect(l.length, dire(tous.filter(p => !connus.has(`${p.code} ${p.ou}`)))).toBeGreaterThan(0);
    expect(l.some(p => mots.test(`${p.ou} ${p.message} ${p.correction}`)), dire(l)).toBe(true);
    for (const p of l) expect(p.correction.length, p.message).toBeGreaterThan(5);
  });
  it('aucun type n\'est oublié ici', () => {
    expect(CODES.filter(c => !cas.some(x => x[0] === c))).toEqual([]);
  });
});

it('des réponses qui s\'excluent ne sont pas trop nombreuses', () => {
  const f = copie({ ...base }) as Fichiers;
  huit(f, i => ({ type: 'niveau', min: i * 10 + 1, max: i * 10 + 10 }));
  expect(controler(f).filter(p => /trop pour un téléphone/.test(p.message))).toEqual([]);
});

it('en mode strict, une zone à écrire est une faute', () => {
  const l = controler(copie(base), true).filter(p => p.gravite === 'faute' && p.code === 'zone-absente');
  expect(l.length).toBeGreaterThan(20);
});

it('la sortie range les fautes par zone et par fichier, avec une phrase pour corriger', () => {
  const f = copie(base) as Fichiers;
  de(f, 'monstres')[0].butin[0].objet = 'bosse-a-infusser';
  const t = rediger(controler(f).filter(p => p.gravite === 'faute'));
  expect(t).toMatch(/== sables-d-olonne : \d+ fautes/);
  expect(t).toContain(`donnees/${Z}/monstres.json`);
  expect(t).toContain('bosse-a-infuser');
});
