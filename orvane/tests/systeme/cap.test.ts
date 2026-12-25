// Le cap : ce qu'attend la quête suivie devient un lieu où marcher, et ce qu'on y cherche.
import { beforeEach, describe, expect, it } from 'vitest';
import { D } from '../../src/donnees';
import { monde } from '../../src/monde';
import { systeme } from '../../src/systeme';
import { ciblesDeQuete } from '../../src/systeme/cap';
import type { Cible } from '../../src/types/api';
import type { ObjectifDef, PnjDef, QueteDef, ZoneDef } from '../../src/types/contenu';
import type { Artisan, Compte } from '../../src/types/etat';
import { aller, creer, donner, ok, preparer, refus } from './contenu';

let compte: Compte, a: Artisan;
/** La Prairie et la Caverne côte à côte : village, champ, porte | camp, porte de la caverne. */
const monter = (changer: (pre: ZoneDef, cav: ZoneDef) => void = () => {}): void => {
  compte = preparer(f => { const pre = f['zones/prairie/zone.json'] as unknown as ZoneDef, cav = f['zones/caverne/zone.json'] as unknown as ZoneDef; pre.bloc = [0, 0]; cav.bloc = [1, 0]; changer(pre, cav); });
  a = creer(compte, { niveau: 6 }); aller(a, 'prairie.village');
};
const prendre = (id: string): void => { a.quetes = {}; delete a.queteSuivie; a.quetes[id] = { etat: 'encours', etape: 'seule', compteurs: [0] }; a.queteSuivie = id; };
const cibles = (id: string): Cible[] => { prendre(id); return ciblesDeQuete(a, id); };
beforeEach(() => monter());

describe('ce que la quête attend', () => {
  it('devient quelqu\'un, une carte, une porte, des monstres ou une récolte', () => {
    expect(cibles('q-parler')).toEqual([{ cartes: ['prairie.village'], pnj: 'marchande' }]);
    expect(cibles('q-visiter')).toEqual([{ cartes: ['prairie.champ'] }]);
    donner(a, 'cle-moulin');
    expect(cibles('q-donjon')).toEqual([{ cartes: ['prairie.porte'], porte: 'moulin' }]);
    expect(cibles('q-boss')).toEqual([{ cartes: ['prairie.porte'], porte: 'moulin' }]);
    expect(cibles('q-tuer')).toEqual([{ cartes: ['prairie.champ', 'prairie.porte'], monstres: ['mulot'] }]);
    expect(cibles('q-groupe')).toEqual([{ cartes: ['prairie.champ', 'prairie.porte'], monstres: [] }]);
  });

  it('mène à qui vend la clé, puis à la porte dès qu\'on l\'a dans la brigade', () => {
    const guichet = [{ cartes: ['prairie.village'], pnj: 'marchande', etal: true, achat: 'cle-moulin' }], porte = [{ cartes: ['prairie.porte'], porte: 'moulin' }];
    expect(cibles('q-donjon')).toEqual(guichet); expect(cibles('q-boss')).toEqual(guichet);
    const b = creer(compte, { nom: 'Bis', niveau: 6 }); systeme.definirBrigade(compte, [a.id, b.id]);
    donner(b, 'cle-moulin');
    expect(cibles('q-donjon'), 'un équipier l\'a dans son sac').toEqual(porte);
    aller(a, 'prairie.porte'); ok(systeme.entrerDonjon(compte, 'moulin', 0)); systeme.sortirDonjon(compte);
    expect(cibles('q-donjon'), 'la visite reste ouverte : la clé est déjà payée').toEqual(porte);
    systeme.quitterDonjon(compte);
    expect(cibles('q-donjon')).toEqual(guichet);
  });

  it('mène le geste du métier vers les monstres à sa mesure', () => {
    // Niveau 6 : la Prairie (1 à 10) ; niveau 12 : les deux ; niveau 25 : la Caverne (10 à 30)
    expect(cibles('q-metier')).toEqual([{ cartes: ['prairie.champ', 'prairie.porte'], monstres: [] }]);
    a.niveau = 12;
    expect(cibles('q-metier')).toEqual([{ cartes: ['caverne.porte', 'prairie.champ', 'prairie.porte'], monstres: [] }]);
    a.niveau = 25;
    expect(cibles('q-metier')).toEqual([{ cartes: ['caverne.porte'], monstres: [] }]);
  });

  it('laisse de côté les monstres rares quand une famille suffit', () => {
    expect(cibles('q-famille').flatMap(c => c.monstres)).toEqual(['mulot']);
  });

  it('cherche un objet là où il tombe, puis ramène à qui le demande', () => {
    expect(cibles('q-rapporter')).toEqual([{ cartes: ['prairie.champ', 'prairie.porte'], monstres: ['mulot'] }]);
    donner(a, 'oreille', 2);
    expect(ciblesDeQuete(a, 'q-rapporter')).toEqual([{ cartes: ['prairie.village'], pnj: 'boulanger' }]);
  });

  it('mène à qui attend le lot même quand l\'histoire continue après', () => {
    // Tout est dans le sac, mais rien n'est encore remis : l'étape n'est pas la dernière, et c'est la marchande qu'il faut aller voir
    compte = preparer(f => { (f['zones/prairie/quetes.json'] as QueteDef[]).push({ ...D.quete('q-rapporter'), id: 'q-panier', etapes: [
      { id: 'panier', texte: '', objectifs: [{ type: 'rapporter', objet: 'oreille', n: 2, a: 'marchande' }, { type: 'rapporter', objet: 'farine', n: 1, a: 'marchande' }] }, { id: 'dire', texte: '', objectifs: [{ type: 'parler', pnj: 'boulanger' }] }
    ] }); });
    a = creer(compte, { niveau: 6 }); aller(a, 'prairie.village');
    a.quetes['q-panier'] = { etat: 'encours', etape: 'panier', compteurs: [0, 0] }; a.queteSuivie = 'q-panier';
    donner(a, 'farine', 1);
    expect(ciblesDeQuete(a, 'q-panier'), 'il manque les oreilles : on ne montre que les mulots').toEqual([{ cartes: ['prairie.champ', 'prairie.porte'], monstres: ['mulot'] }]);
    donner(a, 'oreille', 2);
    expect(ciblesDeQuete(a, 'q-panier')[0]).toEqual({ cartes: ['prairie.village'], pnj: 'marchande', objectif: 0 });
    expect(systeme.cap(compte, a, () => true)?.cible).toMatchObject({ cartes: ['prairie.village'], pnj: 'marchande' });
  });

  it('montre qui donne une quête pas encore prise, et à qui rendre une quête finie', () => {
    expect(ciblesDeQuete(a, 'q-tuer')).toEqual([{ cartes: ['prairie.village'], pnj: 'boulanger' }]);
    prendre('q-tuer'); a.quetes['q-tuer']!.compteurs = [3];
    expect(ciblesDeQuete(a, 'q-tuer')).toEqual([{ cartes: ['prairie.village'], pnj: 'boulanger' }]);
  });

  it('montre sur soi la pièce à mettre quand elle est au sac, sinon où la trouver', () => {
    prendre('q-equiper');
    const [toque, ...autres] = D.panoplie('paille').pieces;
    donner(a, toque!, 1);
    expect(ciblesDeQuete(a, 'q-equiper')).toEqual([{ cartes: ['prairie.village'], porter: toque }]);
    // Portée : ce sont les autres pièces que l'on cherche
    ok(systeme.equiper(a, a.sac.find(o => o.ref === toque)!.uid));
    expect(ciblesDeQuete(a, 'q-equiper').some(c => c.porter)).toBe(false);
    donner(a, autres[0]!, 1);
    expect(ciblesDeQuete(a, 'q-equiper')).toEqual([{ cartes: ['prairie.village'], porter: autres[0] }]);
  });

  it('trouve d\'abord les ingrédients, et ne mène à l\'établi que quand tout est réuni', () => {
    const etape = (objectifs: ObjectifDef[]) => {
      compte = preparer(f => { (f['zones/prairie/quetes.json'] as QueteDef[]).push({ ...D.quete('q-parler'), id: 'q-cuire', etapes: [{ id: 'seule', texte: '', objectifs }] }); });
      a = creer(compte, { niveau: 6 }); aller(a, 'prairie.village'); a.sac = [];
      a.quetes['q-cuire'] = { etat: 'encours', etape: 'seule', compteurs: objectifs.map(() => 0) }; a.queteSuivie = 'q-cuire';
    };
    const vise = () => ciblesDeQuete(a, 'q-cuire'), etabli = () => vise().map(c => !!c.etabli);
    // Trois pains de route, deux par fournée : il faut quatre farines
    etape([{ type: 'fabriquer', objet: 'pain-de-route', n: 3 }]);
    expect(vise()).toContainEqual({ cartes: ['prairie.village'], pnj: 'marchande', etal: true, achat: 'farine' });
    expect(vise().some(c => c.monstres?.includes('epi'))).toBe(true); expect(etabli()).not.toContain(true);
    donner(a, 'farine', 3); expect(etabli(), 'il en manque une').not.toContain(true);
    donner(a, 'farine', 1); expect(etabli()).toEqual([true]);
    // Acheter quelque chose, et cette farine : un seul étal, avec le nom de ce qu'on y prend
    etape([{ type: 'ville', geste: 'acheter', n: 1 }, { type: 'fabriquer', objet: 'pain-de-route', n: 1 }]);
    expect(vise().filter(c => c.pnj)).toEqual([{ cartes: ['prairie.village'], pnj: 'marchande', etal: true, achat: 'farine', objectif: 1 }]);
    // Un ingrédient se fabrique lui aussi : on remonte à ce qu'il lui faut
    etape([{ type: 'fabriquer', objet: 'soupe', n: 1 }]);
    donner(a, 'sel', 2); expect(vise().map(c => c.achat ?? c.monstres?.[0]).sort()).toEqual(['epi', 'farine', 'mulot']);
    donner(a, 'farine', 3); expect(vise().map(c => c.monstres?.[0])).toEqual(['mulot']);
    donner(a, 'poil', 1); expect(etabli()).toEqual([true]);
    // Un objet à rapporter que l'on ne peut que fabriquer se cherche de la même façon
    etape([{ type: 'rapporter', objet: 'pate', n: 1 }]); donner(a, 'farine', 3);
    expect(vise().map(c => c.monstres?.[0])).toEqual(['mulot']); donner(a, 'poil', 1); expect(etabli()).toEqual([true]);
  });

  it('reste au pays de la quête pour l\'établi et les étals, même si un autre village est plus près', () => {
    compte = preparer(f => {
      (f['zones/caverne/zone.json'] as unknown as ZoneDef).cartes.find(c => c.id === 'caverne.camp')!.role = 'village';
      const q = f['zones/prairie/quetes.json'] as QueteDef[], parler = q.find(x => x.id === 'q-parler')!;
      q.push({ ...parler, id: 'q-cuire', etapes: [{ id: 'seule', texte: '', objectifs: [{ type: 'fabriquer', objet: 'pain-de-route', n: 1 }] }] });
      const marchand = (f['zones/prairie/pnj.json'] as PnjDef[]).find(p => p.id === 'marchande')!;
      (f['zones/caverne/pnj.json'] as PnjDef[]).push({ ...marchand, id: 'colporteur', carte: 'caverne.camp' });
    });
    a = creer(compte, { niveau: 6 }); aller(a, 'prairie.porte'); prendre('q-cuire'); a.sac = [];
    expect(ciblesDeQuete(a, 'q-cuire').filter(c => c.etal).map(c => c.pnj)).toEqual(['marchande']);
    donner(a, 'farine', 2);
    expect(ciblesDeQuete(a, 'q-cuire')).toEqual([{ cartes: ['prairie.village'], etabli: true }]);
    // Dans un autre village, l'établi d'ici fait l'affaire
    aller(a, 'caverne.camp');
    expect(ciblesDeQuete(a, 'q-cuire')[0]!.cartes.sort()).toEqual(['caverne.camp', 'prairie.village']);
  });

  it('dit quel objectif sert la cible, quand il en reste plusieurs', () => {
    a.quetes['q-principale'] = { etat: 'encours', etape: 'chasser', compteurs: [0, 0] };
    const l = ciblesDeQuete(a, 'q-principale');
    expect(new Set(l.map(c => c.objectif))).toEqual(new Set([0, 1]));
    a.quetes['q-principale'].compteurs = [2, 0];
    expect(ciblesDeQuete(a, 'q-principale').map(c => c.objectif)).toEqual([undefined]);
  });

  it('mène aux marchands du pays pour acheter ou vendre', () => {
    expect(cibles('q-acheter')).toEqual([{ cartes: ['prairie.village'], pnj: 'marchande', etal: true }]);
    expect(cibles('q-vendre')).toEqual([{ cartes: ['prairie.village'], pnj: 'marchande', etal: true }]);
  });

  it('ramène au village quand rien ne se montre du doigt, et ne dit rien d\'une quête inconnue', () => {
    expect(cibles('q-niveau')).toEqual([{ cartes: ['prairie.village'] }]);
    expect(ciblesDeQuete(a, 'jamais-vue')).toEqual([]);
  });

  it('ne montre que ce qui reste à faire', () => {
    a.quetes['q-principale'] = { etat: 'encours', etape: 'chasser', compteurs: [2, 0] };
    expect(ciblesDeQuete(a, 'q-principale').map(c => c.monstres)).toEqual([[]]);
  });
});

describe('le cap', () => {
  it('sans quête, montre qui propose l\'histoire', () => {
    expect(systeme.cap(compte, a)).toEqual({ quete: 'q-principale', etat: 'prendre', cible: { cartes: ['prairie.village'], pnj: 'boulanger' }, route: null });
  });

  it('préfère ce qui se voit ici à un trajet', () => {
    prendre('q-tuer'); aller(a, 'prairie.champ');
    expect(systeme.cap(compte, a)).toMatchObject({ etat: 'suivre', cible: { monstres: ['mulot'] }, route: null });
    // Aucun mulot sur cette carte : on va voir à côté
    expect(systeme.cap(compte, a, () => false)).toMatchObject({ route: { but: 'prairie.porte', cartes: 1, bord: 'E' } });
  });

  it('fait le tour des cartes vides au lieu d\'aller et venir entre deux, puis recommence', () => {
    // Des mulots partout, et nulle part où on les voie : trois cartes en ligne, on ne revient à la première qu'après la dernière
    monter(pre => { const v = pre.cartes.find(c => c.id === 'prairie.village')!; v.role = 'sauvage'; });
    prendre('q-tuer'); aller(a, 'prairie.village');
    const but = (): string | undefined => systeme.cap(compte, a, () => false)?.route?.but, vus: string[] = ['prairie.village'];
    for (let k = 0; k < 4; k++) { const b = but()!; expect(but(), 'demander deux fois ne change rien').toBe(b); vus.push(b); aller(a, b); }
    expect(vus.slice(0, 3)).toEqual(['prairie.village', 'prairie.champ', 'prairie.porte']);
    expect(new Set(vus.slice(1, 4)).size, vus.join(' → ')).toBeGreaterThan(1);
    expect(vus[3]).not.toBe(vus[2]);
    // Plus tard, ou pour une autre étape, on a tout oublié
    aller(a, 'prairie.village'); compte.monde.temps += 1000;
    expect(but()).toBe('prairie.champ');
  });

  it('mène à une récolte là où elle pousse vraiment', () => {
    compte = preparer(f => {
      const pre = f['zones/prairie/zone.json'] as unknown as ZoneDef, q = f['zones/prairie/quetes.json'] as unknown as QueteDef[], parler = q.find(x => x.id === 'q-parler')!;
      pre.bloc = [0, 0]; pre.recoltes = [{ ressource: 'ble-mur', densite: 1 }]; pre.cartes.find(c => c.id === 'prairie.champ')!.recoltes = [];
      q.push({ ...parler, id: 'q-cueillir', etapes: [{ ...parler.etapes[0]!, objectifs: [{ type: 'recolter', ressource: 'ble-mur', n: 1 }] }] });
    });
    a = creer(compte, { niveau: 6 }); aller(a, 'prairie.village');
    expect(monde.pousses('prairie.champ')).toEqual([]);
    const [c] = cibles('q-cueillir');
    expect(c).toMatchObject({ ressource: 'ble-mur' }); expect(c!.cartes).toContain('prairie.porte'); expect(c!.cartes).not.toContain('prairie.champ');
  });

  it('donne le premier pas vers une autre carte, même dans un autre pays', () => {
    prendre('q-parler'); aller(a, 'caverne.porte');
    expect(systeme.cap(compte, a)).toMatchObject({ quete: 'q-parler', cible: { pnj: 'marchande' }, route: { but: 'prairie.village', vers: 'caverne.camp', bord: 'O', cartes: 4 } });
  });

  it('dit quand il ne reste qu\'à rendre', () => {
    prendre('q-tuer'); a.quetes['q-tuer']!.compteurs = [3]; aller(a, 'prairie.champ');
    expect(systeme.cap(compte, a)).toMatchObject({ etat: 'rendre', cible: { pnj: 'boulanger' }, route: { vers: 'prairie.village' } });
  });

  it('le repère posé sur la carte du monde passe avant la quête, et s\'enlève en arrivant', () => {
    prendre('q-parler'); aller(a, 'prairie.village');
    ok(systeme.poserRepere(compte, 'caverne.camp'));
    expect(systeme.repere(compte)).toBe('caverne.camp');
    expect(systeme.cap(compte, a)).toMatchObject({ quete: null, etat: 'repere', cible: { cartes: ['caverne.camp'] }, route: { but: 'caverne.camp', bord: 'E' } });
    for (const c of ['prairie.champ', 'prairie.porte']) { ok(systeme.arriver(compte, { carte: c })); expect(systeme.repere(compte), c).toBe('caverne.camp'); }
    ok(systeme.arriver(compte, { carte: 'caverne.camp' }));
    expect(systeme.repere(compte), 'arrivé').toBeNull();
    expect(systeme.cap(compte, a)).toMatchObject({ quete: 'q-parler' });
    // Quelqu'un d'autre passe devant, et il y est déjà
    const b = creer(compte, { nom: 'Bo' }); aller(b, 'caverne.camp'); aller(a, 'prairie.village');
    ok(systeme.poserRepere(compte, 'caverne.camp')); ok(systeme.mener(compte, b.id));
    expect(systeme.repere(compte), 'déjà là').toBeNull();
    ok(systeme.mener(compte, a.id)); aller(a, 'caverne.camp');
    // On l'enlève aussi à la main ; et il ne se pose ni là où l'on est, ni là où rien ne mène
    ok(systeme.poserRepere(compte, 'prairie.village')); ok(systeme.poserRepere(compte, null));
    expect(systeme.repere(compte)).toBeNull();
    expect(refus(systeme.poserRepere(compte, 'caverne.camp'))).toMatch(/déjà/);
    expect(refus(systeme.poserRepere(compte, 'nulle.part'))).toMatch(/nulle part/);
    monter((_, cav) => { cav.bloc = null; });
    expect(refus(systeme.poserRepere(compte, 'caverne.camp'))).toMatch(/Aucun chemin/);
    // Une partie abîmée : un repère inconnu disparaît
    compte.monde.repere = 'nulle.part';
    expect(systeme.chargerCompte(JSON.stringify(compte)).compte.monde.repere).toBeUndefined();
  });

  it('se tait dans un donjon, et quand rien n\'y mène', () => {
    prendre('q-parler');
    expect(systeme.cap(compte, a)).not.toBeNull();
    donner(a, 'cle-moulin'); aller(a, 'prairie.porte'); ok(systeme.entrerDonjon(compte, 'moulin', 0));
    expect(systeme.cap(compte, a)).toBeNull();
    monter((_, cav) => { cav.bloc = null; });
    prendre('q-parler'); aller(a, 'caverne.camp');
    expect(systeme.cap(compte, a)).toBeNull();
  });

  it('ramène à la porte quand on est sorti souffler, la visite ouverte', () => {
    prendre('q-donjon'); donner(a, 'cle-moulin'); aller(a, 'prairie.porte'); ok(systeme.entrerDonjon(compte, 'moulin', 0));
    expect(systeme.cap(compte, a), 'dedans, on avance de salle en salle').toBeNull();
    ok(systeme.sortirDonjon(compte));
    expect(compte.monde.donjonEnCours).toBeDefined();
    expect(systeme.cap(compte, a)).toMatchObject({ cible: { porte: 'moulin' }, route: null });
    // Au four du village après une défaite : la boussole y remène aussi
    aller(a, 'prairie.village');
    expect(systeme.cap(compte, a)).toMatchObject({ cible: { porte: 'moulin' }, route: { but: 'prairie.porte' } });
  });

  it('ne rappelle pas vers les premiers pas qui a déjà l\'histoire à suivre', () => {
    // « q-seule » est une quête de premiers pas du même niveau : l'histoire passe devant dès qu'elle est plus loin
    compte = preparer(f => {
      const q = f['zones/prairie/quetes.json'] as unknown as { id: string; donneur: string; niveau: number }[];
      q.find(x => x.id === 'q-seule')!.donneur = 'marchande'; q.find(x => x.id === 'q-principale')!.niveau = 5;
    });
    a = creer(compte, { niveau: 1 }); aller(a, 'prairie.village');
    expect(systeme.cap(compte, a)?.quete).toBe('q-seule');
    a.niveau = 6;
    expect(systeme.cap(compte, a)?.quete).toBe('q-principale');
  });
});
