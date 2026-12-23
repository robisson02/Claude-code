// Contenu d'essai des panneaux du monde : les fiches de docs/casting changées en vrai contenu, tant que donnees/zones/ est vide.
import { construire, type Contenu } from '../src/donnees/charge';
import { creerAlea } from '../src/noyau/alea';
import ancien from '../ancien/monde.json';

/* eslint-disable @typescript-eslint/no-explicit-any */
type J = any;
const COMMUNS = import.meta.glob('../donnees/{communs,sorts}/*.json', { eager: true, import: 'default' }) as Record<string, J>;
const FICHES = import.meta.glob('../docs/casting/[!_]*.json', { eager: true, import: 'default' }) as Record<string, J>;
const STYLE: Record<string, string> = {
  astrelier: 'ile', 'grand-etal': 'ville', 'pres-sales': 'champs', faubourguignons: 'ville', 'pointe-de-brie': 'cote', 'sables-d-olonne': 'desert', 'causses-croutes': 'plateau', 'hauts-de-cuisse': 'landes',
  'foret-noire': 'foret', 'lac-tose': 'lac', 'monts-d-or': 'montagne', 'gorges-du-lardon': 'canyon', 'grande-savarine': 'savane', 'marais-chou': 'marais', purenees: 'neige', 'nationale-sept-epices': 'route',
  'iles-flottantes': 'archipel', abyscuits: 'abysses', 'bayou-baisse': 'mangrove', 'steppe-tartare': 'steppe', 'mont-saint-miche': 'baie', 'caves-de-roquefort-knox': 'caves', patacombes: 'catacombes',
  'cote-de-boeuf': 'falaises', 'friches-cassees': 'friches', 'massif-centrale': 'beton', 'grand-fournil': 'fournil'
};
/** Matière peinte de chaque sol de base (les vraies fiches de biome la diront). */
const SOLS: Record<string, string> = {
  astrelier: 'plancher', 'grand-etal': 'paves', 'pres-sales': 'herbe', faubourguignons: 'paves', 'pointe-de-brie': 'creme', 'sables-d-olonne': 'sable', 'causses-croutes': 'craquele', 'hauts-de-cuisse': 'mousse', 'foret-noire': 'feuilles',
  'lac-tose': 'creme', 'monts-d-or': 'foin', 'gorges-du-lardon': 'terre', 'grande-savarine': 'paille', 'marais-chou': 'boue', purenees: 'neige', 'nationale-sept-epices': 'terre', 'iles-flottantes': 'neige', abyscuits: 'eau',
  'bayou-baisse': 'boue', 'steppe-tartare': 'paille', 'mont-saint-miche': 'sable', 'caves-de-roquefort-knox': 'ardoise', patacombes: 'dalles', 'cote-de-boeuf': 'briques', 'friches-cassees': 'beton', 'massif-centrale': 'beton', 'grand-fournil': 'tomettes'
};
const PARENT: Record<string, string> = { patacombes: 'grand-etal', 'grand-fournil': 'massif-centrale' };
const OPPOSE: Record<string, string> = { F: 'E', E: 'C', T: 'S', S: 'F', C: 'T' };
const EMPLACEMENT: Record<string, string> = { toque: 'toque', tablier: 'tablier', medaille: 'medaille', bague: 'anneau', ceinture: 'ceinture', sabots: 'sabots', outil: 'couteau' };
const FORME: Record<string, string> = { toque: 'h:toque-avant', tablier: 'tablier', medaille: 'medaille', bague: 'bague', ceinture: 'ceinture', sabots: 'sabots', outil: 'pince' };
const slug = (t: string): string => t.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
const phrase = (t: string): string => { const x = t.trim(); return x.charAt(0).toUpperCase() + x.slice(1); };

function sorts(id: string, textes: string[], element: string): J[] {
  return (textes ?? []).map((t, i) => {
    const m = /^(?:«\s*)?([^:»]{3,44})(?:\s*»)?\s*:\s*(.+)$/s.exec(t);
    return {
      id: `${id}.${slug(m?.[1] ?? `sort-${i + 1}`)}`, nom: (m?.[1] ?? `Coup ${i + 1}`).trim(), niveau: 1, element: i === 1 ? 'N' : element, cm: 3 - (i % 2), rayon: { min: i ? 1 : 1, max: i ? 4 : 1, modifiable: false }, lancer: 'libre', vue: true, cible: 'ennemi',
      parTour: 2, parCible: 0, relance: i === 2 ? 3 : 0, relanceInitiale: 0, maitre: 5, zone: { forme: i === 2 ? 'croix' : 'case', taille: i === 2 ? 1 : 0 }, touche: 'ennemis',
      effets: [{ type: 'degats', puissance: i === 2 ? 1.3 : 0.9 }, ...(i === 1 ? [{ type: 'pousse', cases: 2 }] : [])], texte: phrase(m?.[2] ?? t)
    };
  });
}

export function contenuDEssai(): Contenu {
  const f: Record<string, J> = { ...COMMUNS }, ordre = Object.entries(COMMUNS).find(([k]) => k.endsWith('zones-ordre.json'))![1] as J[];
  const enseignes = new Map<string, J>((ancien as J).zones.map((z: J) => [z.nom, z.enseigne])), succes: J[] = [], tousLesMonstres: string[] = [];
  ordre.forEach((o, rang) => {
    const z = Object.entries(FICHES).find(([k]) => k.endsWith(`/${o.id}.json`))?.[1];
    if (!z) return;
    const al = creerAlea(`essai/${o.id}`), d = `donnees/zones/${o.id}/`, n: [number, number] = o.niveaux ?? [1, 1], objets: J[] = [];
    const objet = (r: J, plus: J): void => { objets.push({ id: r.id, nom: r.nom, niveau: n[0], prix: 4 + n[0] * 2, texte: `On en trouve ici : ${z.nom}.`, icone: { forme: r.icone ?? 'carton', couleurs: r.couleurs ?? ['#C9973F'] }, ...plus }); };
    const sol = (u: string): string[] => z.sols.filter((s: J) => s.usage === u).map((s: J) => s.id);
    const village = z.cartes.find((c: J) => c.role === 'village') ?? z.cartes[0], parent = PARENT[o.id];
    const cartes = z.cartes.map((c: J) => ({ id: c.id, nom: c.nom, pos: o.bloc ? c.pos : null, role: c.role, traits: c.traits, texte: c.texte, ...(c.sorties ? { sorties: c.sorties } : {}) }));
    if (!o.bloc) for (const c of cartes) {
      const p = z.cartes.find((x: J) => x.id === c.id).pos, v = (dx: number, dy: number) => z.cartes.find((x: J) => x.pos && p && x.pos[0] === p[0] + dx && x.pos[1] === p[1] + dy)?.id ?? null;
      if (p) c.sorties = { N: v(0, -1), E: v(1, 0), S: v(0, 1), O: v(-1, 0) };
    }
    const donjons: J[] = !z.donjon ? [] : Array.isArray(z.donjon) ? z.donjon : [z.donjon], boss: J[] = Array.isArray(z.boss) ? z.boss : z.boss ? [z.boss] : [];
    const communs = z.monstres.filter((m: J) => !m.rare), rares = z.monstres.filter((m: J) => m.rare);
    f[d + 'zone.json'] = {
      id: o.id, nom: z.nom, sousTitre: z.ambiance.split(/[,;.]/)[0], niveaux: o.niveaux, bloc: o.bloc, ...(parent ? { parent } : {}),
      biome: {
        palette: z.palette, sols: { base: SOLS[o.id] ?? sol('base')[0], secondaires: sol('secondaire'), chemin: sol('chemin')[0], ...(sol('eau')[0] ? { eau: sol('eau')[0] } : {}) }, flancs: 'roche',
        decors: z.decors.map((x: J) => ({ id: x.id, usage: x.usage, hauteur: x.hauteur, densite: 1, bloquant: x.bloquant })), lumiere: z.lumiere, style: STYLE[o.id]
      },
      cartes, passages: parent ? [{ id: `${o.id}.escalier`, moyen: 'escalier', carte: Object.entries(FICHES).find(([k]) => k.endsWith(`/${parent}.json`))![1].cartes.find((c: J) => c.role === 'remarquable').id, vers: village.id, texte: 'Descendre' }] : o.id === 'grand-etal' ? cartes.filter((_: unknown, i: number) => i % 5 === 4 || !i).slice(0, 2).map((k: J) => ({ id: `${k.id}.four`, moyen: 'four-banal', carte: k.id, vers: k.id, texte: 'Le Four banal' })) : [],
      monstres: communs.map((m: J) => m.id), rares: rares.map((m: J) => m.id), groupes: o.niveaux ? communs.map((m: J, i: number) => ({ composition: i % 2 ? [m.id, communs[(i + 1) % communs.length].id] : [m.id], poids: 1 })) : [],
      recoltes: z.recoltes.map((r: J) => ({ ressource: r.id, densite: 1 })), donjons: donjons.map(x => x.id), musique: '', texteArrivee: z.ambiance, texteLiberee: z.liberee ?? ''
    };
    f[d + 'monstres.json'] = z.monstres.map((m: J, i: number) => {
      objet(m.ressource, { type: 'ressource', sousType: 'monstre' });
      if (o.niveaux && !m.rare) tousLesMonstres.push(m.id);
      const piece = z.panoplie ? Object.entries(z.panoplie.pieces)[i % 6] : null, bas = Math.min(n[1], n[0] + Math.floor(i * (n[1] - n[0]) / 8));
      return {
        id: m.id, nom: m.nom, zone: o.id, niveaux: [bas, Math.min(n[1], bas + 3)], role: m.role, comportement: m.comportement, famille: m.famille, multiplicateurs: { victuailles: m.rare ? 2 : m.role === 'tank' ? 1.4 : 1, degats: m.rare ? 1.4 : m.role === 'tank' ? 0.75 : 0.9 },
        cm: 6, pas: m.role === 'tank' ? 3 : 4, ouverture: 1, rideau: 1, fauxFuyant: 0.6, conservation: { [m.element]: 30, [OPPOSE[m.element] ?? 'F']: -20, [al.choix(['F', 'E', 'T', 'S', 'C'])!]: 10 }, sorts: sorts(m.id, m.sorts, m.element),
        butin: [
          { objet: m.ressource.id, taux: m.rare ? 100 : 60, n: [1, 2] }, ...(piece && o.niveaux ? [{ objet: `${z.panoplie.id}-${piece[0]}`, taux: 1.6 }] : []), ...(donjons[0]?.cle && i === 2 ? [{ objet: donjons[0].cle.id, taux: 9 }] : []), ...(m.rare ? [{ objet: 'pain-de-route', taux: 45, n: [2, 4] }] : [])
        ],
        xp: m.rare ? 3 : 1, ble: m.rare ? 4 : 1, rare: m.rare, dessin: m.id, taille: m.taille, texte: m.jeu
      };
    });
    const ens = enseignes.get(z.nom), meca = String(ens?.mecanique ?? '').split(/(?<=[.!?])\s+/).filter(Boolean);
    f[d + 'boss.json'] = boss.map((b, k) => {
      if (b.ressource) objet(b.ressource, { type: 'ressource', sousType: 'boss' });
      const defis: string[] = donjons[k]?.defis ?? [];
      return {
        id: b.id, nom: b.nom, zone: o.id, niveaux: [n[1], n[1]], role: 'boss', comportement: 'colle', famille: 'enseigne', multiplicateurs: { victuailles: 9, degats: 1.3 }, cm: 8, pas: 4, ouverture: 1.2, rideau: 1.4, fauxFuyant: 1, conservation: { F: 10, E: 10, T: 10, S: 10, C: -15 },
        sorts: sorts(b.id, ['Coup d’éclat : frappe tout ce qui se trouve devant lui.', 'Tête de rayon : repousse de deux cases, et tout le monde se retrouve au fond du magasin.', 'Tout doit disparaître : une grande zone, annoncée un tour à l’avance.'], 'C'),
        butin: [{ objet: b.ressource?.id ?? 'pain-de-route', taux: 100, n: [1, 2] }, ...(z.panoplieBoss ? Object.keys(z.panoplieBoss.pieces).map(p => ({ objet: `${z.panoplieBoss.id}-${p}`, taux: 14 })) : [])],
        xp: 9, ble: 9, dessin: b.id, taille: b.taille, texte: ens?.forme_boss ?? b.titre, mecanique: b.id, titre: b.titre, affiche: b.id, gardes: [{ monstre: 'tete-de-gondole', n: [0, 1, 1, 2] }],
        phases: [{ nom: 'Ouverture', annonce: 'Bienvenue, bienvenue !', texte: meca[0] ?? 'Il attend, et il compte.' }, { nom: 'Coup de feu', annonce: 'Tout doit disparaître !', texte: meca[1] ?? 'Il frappe plus vite et plus loin.' }],
        conseils: meca.slice(2, 5).length ? meca.slice(2, 5) : ['Regarde les cases qui clignotent : c’est là qu’il frappera au tour suivant.', 'Garde un sort pour le repousser.'],
        defis: defis.map((t, i) => { const m = /^([^:]{3,40})\s*:\s*(.+)$/s.exec(t); return { id: `${b.id}.defi-${i + 1}`, nom: m?.[1] ?? `Défi ${i + 1}`, texte: phrase(m?.[2] ?? t), condition: { type: 'mecanique', cle: `d${i}` } }; })
      };
    });
    for (const p of [z.panoplie, z.panoplieBoss]) if (p) for (const [quoi, nom] of Object.entries(p.pieces as Record<string, string>)) {
      objets.push({ id: `${p.id}-${quoi}`, nom, type: 'equipement', niveau: n[1], prix: 60 + n[1] * 12, texte: '', icone: { forme: quoi === 'toque' ? 'tissu' : FORME[quoi] ?? 'tissu', couleurs: p.couleurs }, equipement: { emplacement: EMPLACEMENT[quoi] === 'anneau' ? 'bague' : quoi, stats: { F: [2, 4], victuailles: [8, 14] }, qualite: p === z.panoplieBoss ? 'boss' : 'commun', panoplie: p.id } });
    }
    for (const p of [z.panoplie, z.panoplieBoss]) if (p) (f[d + 'panoplies.json'] ??= []).push({ id: p.id, nom: p.nom, niveau: n[1], pieces: Object.keys(p.pieces).map(k => `${p.id}-${k}`), bonus: { 2: { victuailles: 10 } } });
    f[d + 'pnj.json'] = z.pnj.map((p: J) => ({ id: p.id, nom: p.nom, titre: p.titre, carte: p.carte, role: p.role, dessin: {}, dialogue: '' }));
    f[d + 'recoltes.json'] = z.recoltes.map((r: J) => { objet(r.objet, { type: 'ressource', sousType: 'recolte' }); return { id: r.id, nom: r.nom, metier: r.metier, niveau: r.niveau, objet: r.objet.id, dessin: r.id, repousse: 300, quantite: [1, 3] }; });
    f[d + 'donjons.json'] = donjons.map((q, k) => {
      const salle = (nom: string, s: number | 'boss'): J => ({ id: `${o.id}.${s === 'boss' ? 'boss' : 'salle'}-${k}${s}`, nom, pos: null, role: s === 'boss' ? 'boss' : 'salle', traits: [] });
      if (q.cle) objet({ ...q.cle, icone: 'cle', couleurs: [z.palette.accent, z.palette.dominante] }, { type: 'cle', texte: 'Elle ouvre une fois la porte du donjon, puis elle se brise.' });
      return {
        id: q.id, zone: o.id, nom: q.nom, niveau: n[1], cle: q.cle?.id ?? '', porte: { carte: q.carte ?? village.id }, salles: q.salles.map((nom: string, i: number) => ({ carte: salle(nom, i), groupes: [1, 2, 3, 4].map(t => Array.from({ length: t + 1 }, (_, m) => communs[(i + m) % communs.length].id)) })),
        boss: boss[k]?.id ?? boss[0]?.id ?? 'boss', sallesBoss: salle(q.salleBoss, 'boss'), premierPassage: { ble: 100 * n[1], titre: `Vainqueur : ${boss[k]?.nom ?? ''}`, objets: [{ objet: boss[k]?.ressource?.id ?? 'pain-de-route', n: 3 }], feve: z.feve?.id }, texte: `Il se dit que ${q.nom} ne ferme jamais. Même la nuit.`
      };
    });
    const ch = z.quetes?.chapitre, cartesDe = (t: string): string => z.cartes.find((c: J) => t.includes(c.nom.replace(/^(Le |La |Les |L')/, '')))?.id ?? village.id;
    const objectif = (t: string, i: number, total: number): J => (i === total - 1 && boss[0] ? { type: 'vaincre-boss', boss: boss[0].id } : i % 4 === 1 && communs[0] ? { type: 'tuer', monstre: communs[i % communs.length].id, n: 6 } : i % 4 === 2 ? { type: 'visiter', carte: cartesDe(t) } : i % 4 === 3 && communs[1] ? { type: 'rapporter', objet: communs[1].ressource.id, n: 4 } : { type: 'parler', pnj: z.pnj[(i + 1) % z.pnj.length].id });
    const avant = rang ? ordre[rang - 1]!.id : null;
    f[d + 'quetes.json'] = [
      ...(ch ? [{
        id: `${o.id}.chapitre`, nom: ch.titre, type: 'principale', zone: o.id, niveau: n[0], donneur: z.pnj.some((p: J) => p.id === ch.donneur) ? ch.donneur : z.pnj[0].id, prealables: avant ? [{ type: 'quete', quete: `${avant}.chapitre`, etat: 'faite' }] : [], resume: ch.etapes[0], chapitre: rang + 1,
        etapes: ch.etapes.map((t: string, i: number) => ({ id: `e${i + 1}`, texte: t, objectifs: [objectif(t, i, ch.etapes.length), ...(i === 1 && communs[2] ? [{ type: 'rapporter', objet: communs[2].ressource.id, n: 3 }] : [])] })), recompenses: { xp: 400 + n[0] * 90, ble: 60 + n[0] * 22, objets: [{ objet: 'pain-de-route', n: 5 }], titre: `Ami de ${z.nom}` }
      }] : []),
      ...(z.quetes?.secondaires ?? []).map((q: J, i: number) => ({
        id: `${o.id}.${slug(q.titre)}`, nom: q.titre, type: i === 2 ? 'metier' : 'secondaire', zone: o.id, niveau: n[0] + i, donneur: z.pnj.some((p: J) => p.id === q.donneur) ? q.donneur : z.pnj[0].id, prealables: [], resume: q.resume,
        etapes: [{ id: 'e1', texte: q.resume, objectifs: [objectif(q.resume, i + 1, 9), ...(i === 1 && z.recoltes[0] ? [{ type: 'recolter', ressource: z.recoltes[0].id, n: 5 }] : [])] }, { id: 'e2', texte: 'Tout raconter, sans rien oublier.', objectifs: [{ type: 'parler', pnj: z.pnj.some((p: J) => p.id === q.donneur) ? q.donneur : z.pnj[0].id }] }],
        recompenses: { xp: 120 + n[0] * 30, ble: 30 + n[0] * 9, ...(i === 0 && z.panoplie ? { choix: Object.keys(z.panoplie.pieces).slice(0, 3).map(p => ({ objet: `${z.panoplie.id}-${p}`, n: 1 })) } : { objets: [{ objet: communs[i % communs.length]?.ressource.id ?? 'pain-de-route', n: 5 }] }) }
      }))
    ];
    f[d + 'objets.json'] = objets;
    if (o.niveaux) {
      succes.push({ id: `lib-${o.id}`, nom: `${z.nom} respire`, categorie: 'monde', texte: `Libérer cette zone : ${z.nom}.`, condition: { type: 'zone-liberee', zone: o.id }, points: 10, titre: `Libérateur : ${z.nom}` });
      succes.push({ id: `bes-${o.id}`, nom: `Le carnet de ${z.nom}`, categorie: 'combat', texte: `Vaincre chaque monstre de cette zone : ${z.nom}.`, condition: { type: 'monstres', monstres: communs.map((m: J) => m.id) }, points: 5 });
      succes.push({ id: `tou-${o.id}`, nom: `Tour complet : ${z.nom}`, categorie: 'monde', texte: `Mettre le pied sur les neuf cartes de cette zone : ${z.nom}.`, condition: { type: 'cartes', cartes: z.cartes.map((c: J) => c.id) }, points: 5 });
      if (z.panoplie) succes.push({ id: `pan-${o.id}`, nom: z.panoplie.nom, categorie: 'collection', texte: 'Porter les six pièces de cette panoplie en même temps.', condition: { type: 'panoplie', panoplie: z.panoplie.id }, points: 5 });
      for (const [k, q] of donjons.entries()) (f[d + 'boss.json'][k]?.defis ?? []).forEach((x: J) => succes.push({ id: `def-${x.id}`, nom: x.nom, categorie: 'donjon', texte: x.texte, condition: { type: 'defi', donjon: q.id, defi: x.id }, points: 10 }));
      succes.push({ id: `que-${o.id}`, nom: ch?.titre ?? z.nom, categorie: 'quete', texte: `Finir le chapitre ${rang + 1} de « La Reconquête des étals ».`, condition: { type: 'quete', quete: `${o.id}.chapitre` }, points: 10 });
    }
  });
  for (const niv of [10, 25, 50, 75, 100, 125, 150, 175, 200]) succes.push({ id: `niv-${niv}`, nom: niv === 200 ? 'Meilleur ouvrier d’Orvane' : `Déjà ${niv} fournées`, categorie: 'artisan', texte: `Atteindre le niveau ${niv}.`, condition: { type: 'niveau', niveau: niv }, points: niv >= 100 ? 10 : 5, ...(niv === 200 ? { titre: 'Meilleur ouvrier d’Orvane' } : {}) });
  for (const m of COMMUNS[Object.keys(COMMUNS).find(k => k.endsWith('/metiers.json'))!] as J[]) for (const niv of [25, 100]) succes.push({ id: `met-${m.id}-${niv}`, nom: `${m.nom}, ${niv === 100 ? 'la main d’or' : 'le bon geste'}`, categorie: 'metier', texte: `Porter ce métier au niveau ${niv} : ${m.nom}.`, condition: { type: 'metier', metier: m.id, niveau: niv }, points: niv === 100 ? 10 : 5 });
  for (const [c, n, nom, texte] of [['groupes-vaincus', 10, 'Premiers coups de feu', 'Vaincre 10 groupes.'], ['groupes-vaincus', 250, 'Le service continue', 'Vaincre 250 groupes.'], ['groupes-vaincus', 2000, 'Increvable', 'Vaincre 2 000 groupes.'], ['commandes-reussies', 25, 'À vos ordres', 'Réussir 25 Commandes.'], ['fours-allumes', 10, 'Il fait bon ici', 'Allumer 10 Fours banals.'], ['commandes-du-jour', 7, 'Une semaine bien remplie', 'Livrer 7 Commandes du jour.']] as const) succes.push({ id: `cpt-${c}-${n}`, nom, categorie: c.startsWith('fours') ? 'monde' : c === 'commandes-du-jour' ? 'insolite' : 'combat', texte, condition: { type: 'compteur', compteur: c, n }, points: 5 });
  succes.push({ id: 'cache-1', nom: 'Le comble du boulanger', categorie: 'insolite', texte: 'Rester une minute devant un four, sans rien faire.', condition: { type: 'compteur', compteur: 'devant-le-four', n: 1 }, points: 5, cache: true }, { id: 'cache-2', nom: 'Mouton numéro quarante-deux', categorie: 'insolite', texte: 'Compter les moutons sans bâiller.', condition: { type: 'compteur', compteur: 'moutons', n: 1 }, points: 5, cache: true, titre: 'Insomniaque' });
  f['donnees/communs/succes.json'] = succes;
  return construire(f);
}
