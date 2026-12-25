// Les textes du contenu : longueur pour un téléphone, typographie, accents, mots interdits, noms donnés deux fois.
import type { BossDef, MonstreDef, SortDef } from '../../src/types/contenu';
import { verifierMots, verifierTexte } from '../lib/textes';
import { champ, type Contexte, type Entree, type Table } from './contenu';
import type { Lieu } from './rapport';
import { parcourir } from './sorts';

/** Longueurs conseillées, en signes ; le double est une faute. docs/CONTENU.md les reprend. */
export const LONGUEURS = {
  nom: 36, nomSort: 32, titre: 54, texteObjet: 160, texteMonstre: 240, texteSort: 150, replique: 70, recherche: 90, sousTitre: 90, arrivee: 260, liberee: 320, carte: 200, passage: 70,
  donjon: 260, noeud: 280, reponse: 60, resume: 280, etape: 210, phase: 170, conseil: 170, nomDefi: 44, defi: 150, succes: 130, fete: 40, indice: 230, encore: 120, trouve: 300, question: 160, long: 400, definition: 260
} as const;
type Longueur = keyof typeof LONGUEURS;

export function verifierTextes(x: Contexte): void {
  const { c, r } = x;
  const lire = (l: Lieu, chemin: string, t: string | undefined, max: Longueur, nom = false): void => {
    if (typeof t !== 'string' || !t) return;
    const ou = champ(l, chemin), limite = LONGUEURS[max];
    for (const d of verifierTexte(t, { nom, zone: l.zone })) r.signaler(d.grave ? 'faute' : 'avertissement', d.code, ou, d.message, d.correction);
    if (t.length > limite * 2) r.faute('longueur', ou, `${t.length} signes : bien trop long pour un téléphone`, `${limite} au plus.`);
    else if (t.length > limite) r.avertir('longueur', ou, `${t.length} signes`, `${limite} au plus : on lit debout, dans le bus.`);
  };
  const tous = <T>(table: Table<T>, f: (d: T, l: Lieu, e: Entree<T>) => void): void => { for (const e of table.values()) if (e.sain) f(e.def, e.lieu, e); };
  const sorts = (l: Lieu, liste: readonly SortDef[]): void => liste.forEach((s, i) => { lire(l, `sorts[${i}].nom`, s.nom, 'nomSort', true); lire(l, `sorts[${i}].texte`, s.texte, 'texteSort'); });
  const monstre = (m: MonstreDef | BossDef, l: Lieu): void => {
    lire(l, 'nom', m.nom, 'nom', true); lire(l, 'texte', m.texte, 'texteMonstre'); sorts(l, m.sorts);
    m.repliques?.forEach((t, i) => { lire(l, `repliques[${i}]`, t, 'replique'); });
    lire(l, 'recherche', m.recherche, 'recherche');
  };

  tous(c.monstres, monstre);
  tous(c.boss, (b, l) => {
    monstre(b, l); lire(l, 'titre', b.titre, 'titre');
    b.phases.forEach((p, i) => { lire(l, `phases[${i}].nom`, p.nom, 'nom'); lire(l, `phases[${i}].annonce`, p.annonce, 'phase'); lire(l, `phases[${i}].texte`, p.texte, 'phase'); });
    b.conseils.forEach((t, i) => { lire(l, `conseils[${i}]`, t, 'conseil'); });
    b.defis.forEach((d, i) => { lire(l, `defis[${i}].nom`, d.nom, 'nomDefi'); lire(l, `defis[${i}].texte`, d.texte, 'defi'); });
  });
  tous(c.objets, (o, l) => {
    lire(l, 'nom', o.nom, 'nom', true); lire(l, 'texte', o.texte, 'texteObjet');
    if (o.equipement?.outil) { lire(l, 'equipement.outil.attaque.nom', o.equipement.outil.attaque.nom, 'nomSort', true); lire(l, 'equipement.outil.attaque.texte', o.equipement.outil.attaque.texte, 'texteSort'); }
  });
  tous(c.panoplies, (p, l) => { lire(l, 'nom', p.nom, 'nom', true); lire(l, 'texte', p.texte, 'texteObjet'); });
  tous(c.recoltes, (p, l) => { lire(l, 'nom', p.nom, 'nom', true); });
  tous(c.metiers, (m, l) => { lire(l, 'nom', m.nom, 'nom'); lire(l, 'texte', m.texte, 'long'); });
  tous(c.classes, (k, l) => { for (const n of ['nom', 'feminin', 'metier', 'role', 'jeu', 'morphologie'] as const) lire(l, n, k[n], 'long'); lire(l, 'mecanique.nom', k.mecanique.nom, 'nom'); lire(l, 'mecanique.texte', k.mecanique.texte, 'long'); lire(l, 'mecanique.geste', k.mecanique.geste, 'titre'); });
  tous(c.zones, (z, l) => {
    lire(l, 'nom', z.nom, 'nom', true); lire(l, 'sousTitre', z.sousTitre, 'sousTitre'); lire(l, 'texteArrivee', z.texteArrivee, 'arrivee'); lire(l, 'texteLiberee', z.texteLiberee, 'liberee');
    z.biome.decors.forEach((d, i) => lire(l, `biome.decors[${i}].nom`, d.nom, 'titre', true));
    for (const p of z.passages) lire(l, `passages › ${p.id} › texte`, p.texte, 'passage');
  });
  for (const k of c.cartes.values()) { lire(k.lieu, 'nom', k.def.nom, 'nom', true); lire(k.lieu, 'texte', k.def.texte, 'carte'); }
  tous(c.donjons, (d, l) => { lire(l, 'nom', d.nom, 'nom', true); lire(l, 'texte', d.texte, 'donjon'); lire(l, 'premierPassage.titre', d.premierPassage.titre, 'titre'); });
  tous(c.pnj, (p, l) => { lire(l, 'nom', p.nom, 'nom', true); lire(l, 'titre', p.titre, 'titre'); });
  tous(c.dialogues, (d, l) => {
    for (const n of d.noeuds) { lire(l, `noeuds › ${n.id}`, n.texte, 'noeud'); n.reponses.forEach((q, i) => { lire(l, `noeuds › ${n.id} › reponses[${i}]`, q.texte, 'reponse'); }); }
  });
  tous(c.quetes, (q, l) => {
    lire(l, 'nom', q.nom, 'titre'); lire(l, 'resume', q.resume, 'resume'); lire(l, 'recompenses.titre', q.recompenses.titre, 'titre');
    for (const e of q.etapes) lire(l, `etapes › ${e.id}`, e.texte, 'etape');
  });
  tous(c.boutiques, (b, l) => { lire(l, 'nom', b.nom, 'nom'); });
  tous(c.succes, (s, l) => { lire(l, 'nom', s.nom, 'titre'); lire(l, 'texte', s.texte, 'succes'); lire(l, 'titre', s.titre, 'titre'); });
  tous(c.secrets, (s, l) => {
    lire(l, 'nom', s.nom, 'titre'); lire(l, 'indice', s.indice, 'indice'); lire(l, 'encore', s.encore, 'encore'); lire(l, 'trouve', s.trouve, 'trouve'); lire(l, 'recompenses.titre', s.recompenses.titre, 'titre');
    if (s.geste.type === 'repondre') s.geste.questions.forEach((q, i) => { lire(l, `geste.questions[${i}]`, q.texte, 'question'); [q.bonne, ...q.autres].forEach(t => { lire(l, `geste.questions[${i}]`, t, 'reponse'); }); });
  });
  tous(c.curiosites, (k, l) => { lire(l, 'nom', k.nom, 'nom', true); lire(l, 'texte', k.texte, 'encore'); });
  tous(c.famille, (f, l) => {
    lire(l, 'trouve', f.trouve, 'trouve'); lire(l, 'sort.change', f.sort.change, 'texteSort'); sorts(champ(l, 'sort'), [f.sort]);
    parcourir(f.sort.effets, (b, ou) => { if (b.commis) { lire(l, `sort.${ou}.commis.nom`, b.commis.nom, 'nom', true); sorts(champ(l, `sort.${ou}.commis`), b.commis.sorts ?? []); } });
  });
  // Les nombres du lexique sont lus dans le code au moment d'afficher : « {PIEGES_PAR_POSEUR} ».
  for (const m of c.lexique?.mots ?? []) { const l = champ(c.lexique!.lieu, m.id); lire(l, 'mot', m.mot, 'nom'); lire(l, 'def', m.def.replace(/\{[^}]*\}/g, '3'), 'definition'); }
  for (const j of c.calendrier?.jours ?? []) { const l = champ(c.calendrier!.lieu, `jour ${j.jour}`); lire(l, 'fete', j.fete, 'fete'); lire(l, 'texte', j.texte, 'texteObjet'); }

  // Le grimoire garde ses textes d'origine (l'écran met les espaces) : on n'y cherche que les mots interdits.
  for (const g of c.grimoire.values()) for (const p of g.paires) for (const s of [p?.base, p?.declinaison]) {
    if (typeof s?.nom !== 'string' || typeof s.texte !== 'string') continue;
    for (const d of [...verifierMots(s.nom, { nom: true }), ...verifierMots(s.texte)]) if (d.grave) r.faute(d.code, { ...g.lieu, ou: s.id }, d.message, d.correction);
  }

  // Deux choses différentes, un seul nom : on ne sait plus laquelle on cherche.
  const uniques = <T extends { nom: string }>(table: Table<T>, quoi: string, parZone = false): void => {
    const vus = new Map<string, string>();
    tous(table, (d, l, e) => {
      const cle = (parZone ? `${e.zone}|` : '') + d.nom.toLowerCase(), deja = vus.get(cle);
      if (deja) r.avertir('id-double', champ(l, 'nom'), `« ${d.nom} » : ${quoi} « ${deja} » s'appelle déjà ainsi`, 'Change l\'un des deux noms.');
      else vus.set(cle, e.id);
    });
  };
  uniques(c.objets, 'l\'objet'); uniques(c.monstres, 'le monstre'); uniques(c.pnj, 'le PNJ', true); uniques(c.quetes, 'la quête'); uniques(c.panoplies, 'la panoplie'); uniques(c.donjons, 'le donjon');
  uniques(c.succes, 'le succès'); uniques(c.curiosites, 'la curiosité'); uniques(c.secrets, 'le secret');
  // Le nom d'une curiosité sert d'indice à la chasse aux Tresses d'or : une carte du même nom enverrait ailleurs.
  const simple = (t: string): string => t.toLowerCase().replace(/^(le|la|les|l['’]|un|une|du) ?/, '').replace(/[- ]/g, ' '), lieux = new Map([...c.cartes.values()].map(k => [simple(k.def.nom), k.def.id]));
  tous(c.curiosites, (k, l) => { const la = lieux.get(simple(k.nom)); if (la) r.avertir('id-double', champ(l, 'nom'), `« ${k.nom} » : la carte « ${la} » s'appelle presque ainsi`, 'Change le nom de la curiosité.'); });
}
