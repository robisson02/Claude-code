// PNJ, dialogues, quêtes, boutiques, succès : tout ce qui se dit mène quelque part, et chaque quête peut se finir.
import type { ActionDialogue, Condition, ObjectifDef, QueteDef } from '../../src/types/contenu';
import { COMMANDES } from '../../src/combat/constantes';
import { CLASSES } from '../../src/types/commun';
import { BLE, NIVEAU, NIVEAU_MAX, XP } from '../courbes';
import { dessinsDePersonnages } from '../lib/casting';
import { ensemble, satisfaire } from './conditions';
import { champ, fourchetteDeZone, ref, verifierNiveau, zoneAVenir, type Contexte, type Entree } from './contenu';
import { exigerObjet, type Obtention } from './obtention';
import { suggestion, type Lieu } from './rapport';

/** Toujours possibles, sans passage à trouver. */
const VOYAGES_LIBRES = ['marche', 'four-banal', 'retour-au-four'];

export function verifierHistoires(x: Contexte, o: Obtention): void {
  pnj(x); boutiques(x); dialogues(x); quetes(x, o); succes(x);
}

function pnj(x: Contexte): void {
  const { c, r } = x;
  for (const e of c.pnj.values()) if (e.sain) {
    const p = e.def, l = e.lieu, carte = ref(x, c.cartes, p.carte, champ(l, 'carte'), 'la carte');
    if (carte && e.zone !== 'communs' && carte.zoneId !== e.zone) r.avertir('carte', champ(l, 'carte'), `il habite « ${carte.zoneId} », mais sa fiche est dans « ${e.zone} »`, 'Range-le avec sa zone.');
    ref(x, c.dialogues, p.dialogue, champ(l, 'dialogue'), 'le dialogue');
    if (p.boutique) ref(x, c.boutiques, p.boutique, champ(l, 'boutique'), 'la boutique');
    else if (p.role === 'marchand') r.faute('champ-manquant', champ(l, 'boutique'), 'un marchand sans boutique', 'Ajoute « boutique ».');
    if (!p.dessin.id && !p.dessin.classe) r.faute('dessin', champ(l, 'dessin'), 'on ne sait pas comment le dessiner', 'Donne « id » (personnage du casting) ou « classe » et « sexe ».');
    if (p.dessin.id && p.dessin.classe) r.avertir('dessin', champ(l, 'dessin'), '« id » et « classe » à la fois', 'Garde « id » : la classe ne servirait à rien.');
    // Un personnage peut être peint par la fiche d'une autre zone (Mère Fournil, le Compagnon du Tour), prendre les traits d'une bête du pays, ou ceux d'un sbire déguisé.
    const k = c.casting.get(e.zone), sbire = !!p.dessin.id && c.monstres.get(p.dessin.id)?.def?.zone === null;
    if (p.dessin.id && k && !sbire && ![...c.casting.values()].some(z => dessinsDePersonnages(z).includes(p.dessin.id!)) && !x.dessinsCommuns.has(p.dessin.id)) {
      r.avertir('dessin', champ(l, 'dessin.id'), `aucun dessin prévu pour « ${p.dessin.id} »`, `Dessins du casting : ${dessinsDePersonnages(k).slice(0, 20).join(', ')}. Sinon, choisis une classe.${suggestion(p.dessin.id, dessinsDePersonnages(k))}`);
    }
    if (p.condition) satisfaire(x, p.condition, champ(l, 'condition'));
  }
}

function boutiques(x: Contexte): void {
  const { c, r } = x;
  for (const e of c.boutiques.values()) if (e.sain) {
    if (!e.def.articles.length) r.avertir('obtention', champ(e.lieu, 'articles'), 'la boutique est vide', 'Mets-y des pains, des clés, des outils simples.');
    if (e.def.monnaie) ref(x, c.objets, e.def.monnaie, champ(e.lieu, 'monnaie'), 'la monnaie');
    const vus = new Set<string>();
    e.def.articles.forEach((a, i) => {
      const l = champ(e.lieu, `articles[${i}]`), q = ref(x, c.objets, a.objet, l, 'l\'article');
      if (vus.has(a.objet)) r.faute('format', l, `« ${a.objet} » est en vente deux fois`, 'Une ligne par article.');
      vus.add(a.objet);
      if (q?.sain && q.def.type === 'quete') r.faute('reference', l, 'un objet de quête en vente', 'Il se donne ou se gagne, il ne s\'achète pas.');
      if (a.condition) satisfaire(x, a.condition, champ(l, 'condition'));
    });
    const ouvert = [...c.pnj.values()].some(p => p.sain && p.def.boutique === e.id) || [...c.dialogues.values()].some(d => d.sain && d.def.noeuds.some(n => n.reponses.some(q => q.actions?.some(a => a.type === 'boutique' && a.boutique === e.id))));
    if (!ouvert && e.zone !== 'communs') r.avertir('obtention', e.lieu, 'aucun PNJ n\'ouvre cette boutique', 'Cite-la dans le champ « boutique » d\'un marchand.');
  }
}

/** Un duel oppose deux artisans : la personne qu'on défie a une classe, et son dessin la montre. */
function maitre(x: Contexte, id: string, l: Lieu): void {
  const p = ref(x, x.c.pnj, id, l, 'le maître du duel');
  if (p?.sain && !p.def.dessin.classe) x.r.faute('quete', l, `« ${p.def.nom} » n'a pas de classe : aucun duel possible`, 'Son « dessin » doit donner « classe » et « sexe » ; ou défie quelqu\'un d\'autre.');
}
const DUEL = (id: string) => (a: ActionDialogue): boolean => a.type === 'duel' && a.pnj === id;

/** Ce qu'une action de dialogue cite. */
function action(x: Contexte, a: ActionDialogue, l: Lieu): void {
  const { c, r } = x;
  if (a.type === 'accepter-quete' || a.type === 'terminer-quete' || a.type === 'etape') {
    const q = ref(x, c.quetes, a.quete, l, 'la quête');
    if (a.type === 'etape' && q?.sain && !q.def.etapes.some(e => e.id === a.etape)) r.faute('dialogue', l, `la quête « ${q.id} » n'a pas d'étape « ${a.etape} »`, `Étapes : ${q.def.etapes.map(e => e.id).join(', ')}.${suggestion(a.etape, q.def.etapes.map(e => e.id))}`);
  }
  if (a.type === 'donner' || a.type === 'prendre') ref(x, c.objets, a.objet, l, 'l\'objet');
  if (a.type === 'boutique') ref(x, c.boutiques, a.boutique, l, 'la boutique');
  if (a.type === 'voyager') ref(x, c.cartes, a.carte, l, 'la carte');
  if (a.type === 'combat') for (const m of a.groupe) if (!c.boss.has(m)) ref(x, c.monstres, m, l, 'le monstre');
  if (a.type === 'duel') maitre(x, a.pnj, l);
}

function dialogues(x: Contexte): void {
  const { c, r } = x, cites = new Set<string>();
  for (const p of c.pnj.values()) if (p.sain) cites.add(p.def.dialogue);
  for (const q of c.quetes.values()) if (q.sain) for (const e of q.def.etapes) if (e.dialogue) cites.add(e.dialogue);
  for (const e of c.dialogues.values()) if (e.sain) {
    const d = e.def, l = e.lieu, noeuds = new Map(d.noeuds.map(n => [n.id, n]));
    if (noeuds.size !== d.noeuds.length) r.faute('id-double', champ(l, 'noeuds'), 'deux nœuds ont le même identifiant', 'Renomme l\'un des deux.');
    if (!cites.has(d.id)) r.avertir('dialogue', l, 'personne ne dit ce dialogue', 'Cite-le dans un PNJ ou dans une étape de quête.');
    d.entrees.forEach((n, i) => {
      const ou = champ(l, `entrees[${i}]`);
      if (!noeuds.has(n.noeud)) r.faute('dialogue', ou, `le nœud « ${n.noeud} » n'existe pas`, `Nœuds : ${[...noeuds.keys()].join(', ')}.${suggestion(n.noeud, noeuds.keys())}`);
      if (n.condition) satisfaire(x, n.condition, champ(ou, 'condition'));
      else if (i < d.entrees.length - 1) r.faute('dialogue', ou, 'une entrée sans condition cache toutes celles d\'après', 'Mets-la en dernier : on prend la première entrée dont la condition est vraie.');
    });
    if (d.entrees.at(-1)?.condition) r.faute('dialogue', champ(l, 'entrees'), 'si aucune condition n\'est vraie, le PNJ reste muet', 'Finis par une entrée sans condition.');
    // Les nœuds accessibles, puis ceux d'où l'on peut sortir.
    const vus = new Set<string>(), file = d.entrees.map(n => n.noeud).filter(n => noeuds.has(n));
    while (file.length) { const id = file.pop()!; if (vus.has(id)) continue; vus.add(id); for (const q of noeuds.get(id)!.reponses) if (q.vers && noeuds.has(q.vers)) file.push(q.vers); }
    const sortie = new Set(d.noeuds.filter(n => !n.reponses.length || n.reponses.some(q => !q.vers || q.actions?.some(a => ['fin', 'combat', 'duel', 'voyager', 'boutique', 'ouvrir'].includes(a.type)))).map(n => n.id));
    for (let change = true; change;) { change = false; for (const n of d.noeuds) if (!sortie.has(n.id) && n.reponses.some(q => q.vers && sortie.has(q.vers))) { sortie.add(n.id); change = true; } }
    for (const n of d.noeuds) {
      const ou = champ(l, `noeuds › ${n.id}`);
      if (!vus.has(n.id)) r.avertir('dialogue', ou, 'aucune réponse ne mène à ce nœud', 'Relie-le par « vers », ou retire-le.');
      else if (!sortie.has(n.id)) r.faute('dialogue', ou, 'on tourne en rond sans pouvoir s\'en aller', 'Ajoute une réponse sans « vers » : elle ferme le dialogue.');
      const phrases = new Set(n.reponses.map(q => q.texte)).size, questions = phrases > 7 ? ensemble(x, n.reponses) : phrases;
      if (n.reponses.filter(q => !q.condition).length > 4 || questions > 7) r.avertir('dialogue', ou, `${questions} réponses : trop pour un téléphone`, 'Quatre au plus : regroupe-les.');
      if (n.reponses.length && n.reponses.every(q => q.condition)) r.avertir('dialogue', ou, 'toutes ses réponses ont une condition : on pourrait rester bloqué', 'Garde une réponse sans condition.');
      n.reponses.forEach((q, i) => {
        const la = champ(ou, `reponses[${i}]`);
        if (q.vers && !noeuds.has(q.vers)) r.faute('dialogue', la, `elle mène au nœud « ${q.vers} », qui n'existe pas`, `Nœuds : ${[...noeuds.keys()].join(', ')}.${suggestion(q.vers, noeuds.keys())}`);
        if (q.condition) satisfaire(x, q.condition, champ(la, 'condition'));
        q.actions?.forEach((a, k) => action(x, a, champ(la, `actions[${k}]`)));
        const prend = q.actions?.filter(a => a.type === 'prendre' || (a.type === 'ble' && a.montant < 0)) ?? [];
        if (prend.length && !q.condition) r.avertir('dialogue', la, 'elle prend quelque chose sans vérifier qu\'on l\'a', 'Ajoute une condition « objet » ou « ble » sur la réponse.');
      });
    }
  }
}

/** Réservée à une classe, directement ou dans un « et ». */
const reservee = (l: readonly Condition[]): boolean => l.some(k => k.type === 'classe' || (k.type === 'et' && reservee(k.conditions)));

function quetes(x: Contexte, o: Obtention): void {
  const { c, r } = x;
  // Une quête qui s'attend elle-même, directement ou par un détour, ne commence jamais.
  const exige = (q: QueteDef): string[] => {
    const l: string[] = [], voir = (k: QueteDef['prealables'][number]) => { if (k.type === 'quete' && k.etat !== 'jamais') l.push(k.quete); else if (k.type === 'et') k.conditions.forEach(voir); };
    q.prealables.forEach(voir);
    return l;
  };
  const boucle = (depart: string): boolean => {
    const vus = new Set<string>(), file = [depart];
    while (file.length) { const q = c.quetes.get(file.pop()!); if (!q?.sain) continue; for (const id of exige(q.def)) { if (id === depart) return true; if (!vus.has(id)) { vus.add(id); file.push(id); } } }
    return false;
  };
  const chapitres = new Map<number, string>();
  for (const e of c.quetes.values()) if (e.sain) {
    const q = e.def, l = e.lieu;
    if (e.zone !== 'communs' && q.zone !== e.zone) r.faute('quete', champ(l, 'zone'), `zone « ${q.zone} », mais le fichier est dans « ${e.zone} »`, `Écris « ${e.zone} ».`);
    if (e.zone !== 'communs') verifierNiveau(x, e.zone, q.niveau, champ(l, 'niveau'), 'quête');
    ref(x, c.pnj, q.donneur, champ(l, 'donneur'), 'le donneur');
    q.prealables.forEach((k, i) => {
      const n = satisfaire(x, k, champ(l, `prealables[${i}]`));
      if (n !== Infinity && n > q.niveau) r.avertir('quete', champ(l, `prealables[${i}]`), `ce préalable n'est possible qu'au niveau ${n}, la quête est de niveau ${q.niveau}`, 'Monte le niveau de la quête, ou change de préalable.');
    });
    if (boucle(q.id)) r.faute('quete', champ(l, 'prealables'), 'cette quête attend qu\'elle-même soit faite', 'Casse la boucle des préalables.');
    if (q.type === 'principale') {
      if (!q.chapitre) r.faute('champ-manquant', champ(l, 'chapitre'), 'un chapitre de l\'histoire sans numéro', 'Ajoute « chapitre » : le rang de la zone dans zones-ordre.json (1 à 27).');
      else {
        const rang = c.ordre.findIndex(z => z.id === e.zone) + 1;
        if (rang && q.chapitre !== rang) r.faute('quete', champ(l, 'chapitre'), `chapitre ${q.chapitre}, mais « ${e.zone} » est la zone ${rang}`, `Mets ${rang}.`);
        if (chapitres.has(q.chapitre)) r.faute('quete', champ(l, 'chapitre'), `le chapitre ${q.chapitre} existe déjà (« ${chapitres.get(q.chapitre)} »)`, 'Un chapitre par zone : fais de celle-ci une quête secondaire.');
        chapitres.set(q.chapitre, q.id);
      }
      if (e.zone !== 'communs' && fourchetteDeZone(c, e.zone) && !q.etapes.at(-1)!.objectifs.concat(q.etapes.at(-2)?.objectifs ?? []).some(b => b.type === 'vaincre-boss' || b.type === 'donjon')) r.avertir('quete', champ(l, 'etapes'), 'le chapitre ne finit pas au donjon', 'Le boss vaincu libère la zone (BIBLE §8) : finis par « donjon » ou « vaincre-boss ».');
      // « Retourne voir ton donneur » ne compte pas : ce n'est que la remise des prix.
      const etapes = q.etapes.length - Number(q.etapes.at(-1)!.objectifs.every(b => b.type === 'parler' && b.pnj === q.donneur));
      if (etapes < 3 || etapes > 6) r.avertir('quete', champ(l, 'etapes'), `${etapes} étape(s) pour un chapitre`, 'De trois à six (BIBLE §8).');
    }
    if (q.type === 'classe' && !reservee(q.prealables)) r.faute('quete', champ(l, 'prealables'), 'une quête de classe ouverte à tout le monde', 'Ajoute le préalable { "type": "classe", "classe": "levainqueur" }.');
    const ids = new Set<string>(), f = fourchetteDeZone(c, e.zone);
    q.etapes.forEach((p, i) => {
      const ou = champ(l, `etapes › ${p.id}`);
      if (ids.has(p.id)) r.faute('id-double', ou, `l'étape « ${p.id} » est citée deux fois`, 'Un identifiant par étape.');
      ids.add(p.id);
      if (p.dialogue) {
        ref(x, c.dialogues, p.dialogue, champ(ou, 'dialogue'), 'le dialogue');
        if (!p.objectifs.some(b => b.type === 'parler' || b.type === 'rapporter' || b.type === 'duel')) r.avertir('dialogue', champ(ou, 'dialogue'), 'ce dialogue ne sera jamais dit : l\'étape n\'envoie parler à personne', 'Ajoute un objectif « parler », ou retire le dialogue.');
      }
      for (const b of p.objectifs) if (b.type === 'duel') {
        const d = p.dialogue ? c.dialogues.get(p.dialogue) : undefined;
        if (!p.dialogue || (d?.sain && !d.def.noeuds.some(n => n.reponses.some(k => k.actions?.some(DUEL(b.pnj)))))) r.faute('quete', ou, 'aucune réponse ne lance ce duel', `Donne à l'étape un dialogue avec une réponse { "actions": [{ "type": "duel", "pnj": "${b.pnj}" }] }.`);
      }
      // Un chapitre s'étale sur toute la zone : ses dernières étapes se jouent aux derniers niveaux.
      const n = q.type === 'principale' && f ? Math.round(q.niveau + (f[1] - q.niveau) * (q.etapes.length > 1 ? i / (q.etapes.length - 1) : 1)) : q.niveau;
      p.objectifs.forEach((b, k) => objectif(x, o, e, b, n, champ(ou, `objectifs[${k}]`)));
    });
    recompenses(x, e);
  }
}

function objectif(x: Contexte, o: Obtention, e: Entree<QueteDef>, b: ObjectifDef, niveau: number, l: Lieu): void {
  const { c, r } = x;
  const ouvre = (panneau: string): boolean => [...x.c.dialogues.values()].some(d => d.sain && d.def.noeuds.some(k => k.reponses.some(q => q.actions?.some(a => a.type === 'ouvrir' && a.panneau === panneau))));
  const impossible = (message: string, correction: string) => { r.faute('quete', l, `cet objectif est impossible : ${message}`, correction); };
  switch (b.type) {
    case 'tuer': {
      if (!b.monstre && !b.famille) { r.faute('quete', l, 'vaincre qui ?', 'Ajoute « monstre » ou « famille ».'); return; }
      if (b.monstre) {
        const m = ref(x, c.monstres, b.monstre, l, 'le monstre') ?? ref(x, c.boss, b.monstre, l, 'le monstre'), n = o.monstre(b.monstre);
        if (m?.sain && n === Infinity && !(m.def.zone === null && !x.strict)) impossible(`« ${b.monstre} » n'est nulle part`, 'Mets-le dans un groupe de la zone ou une salle de donjon.');
        else if (n !== Infinity && n > niveau + 3) r.avertir('niveau', l, `« ${b.monstre} » se rencontre au niveau ${n}, on le demande au niveau ${niveau}`, 'Choisis un monstre plus jeune, ou monte le niveau de la quête.');
        const rare = m?.sain && m.def.rare;
        if (rare && b.n > 1) r.avertir('quete', l, `${b.n} monstres rares à trouver`, 'Un seul suffit : il faut déjà le croiser.');
      } else if (![...c.monstres.values()].some(m => m.sain && m.def.famille === b.famille && o.monstre(m.id) !== Infinity)) impossible(`aucun monstre de la famille « ${b.famille} »`, `Familles : ${[...new Set([...c.monstres.values()].filter(m => m.sain).map(m => m.def.famille))].join(', ')}.`);
      if (b.n > 20) r.avertir('quete', l, `${b.n} monstres à vaincre`, 'Au-delà de 12, on s\'ennuie : varie plutôt les objectifs.');
      return;
    }
    case 'vaincre-boss': { const m = ref(x, c.boss, b.boss, l, 'le boss'); if (m?.sain && o.monstre(b.boss) === Infinity) impossible('aucun donjon ne mène à ce boss', 'Cite-le dans donjons.json.'); return; }
    case 'donjon': { ref(x, c.donjons, b.donjon, l, 'le donjon'); return; }
    case 'rapporter': {
      const k = ref(x, c.objets, b.objet, l, 'l\'objet');
      ref(x, c.pnj, b.a ?? e.def.donneur, champ(l, 'a'), 'le PNJ');
      if (!k?.sain) return;
      exigerObjet(x, o, b.objet, niveau, l, 'la quête');
      // Un butin de quête ne tombe que pour sa quête.
      const butins = [...c.monstres.values(), ...c.boss.values()].filter(m => m.sain).flatMap(m => m.def.butin.filter(d => d.objet === b.objet && d.quete));
      if (butins.length && butins.every(d => d.quete !== e.id) && o.sources.get(b.objet)?.length === butins.length) impossible(`« ${k.def.nom} » ne tombe que pour la quête « ${butins[0]!.quete} »`, `Mets "quete": "${e.id}" dans le butin.`);
      return;
    }
    case 'parler': { ref(x, c.pnj, b.pnj, l, 'le PNJ'); return; }
    case 'visiter': { ref(x, c.cartes, b.carte, l, 'la carte'); return; }
    case 'recolter': {
      if (!b.ressource && !b.metier) { r.faute('quete', l, 'récolter quoi ?', 'Ajoute « ressource » ou « metier ».'); return; }
      if (!b.ressource) return;
      // On peut citer le point de récolte ou l'objet qu'il donne.
      const point = c.recoltes.get(b.ressource) ?? [...c.recoltes.values()].find(k => k.sain && k.def.objet === b.ressource) ?? ref(x, c.recoltes, b.ressource, l, 'la récolte');
      if (!point?.sain) return;
      const n = o.recolte(point.id);
      if (n === Infinity) impossible(`« ${point.def.nom} » ne pousse nulle part`, 'Ajoute-la aux récoltes de zone.json.');
      else if (n > niveau) r.faute('quete', l, `« ${point.def.nom} » se récolte au niveau ${n} de métier, on la demande au niveau ${niveau}`, 'Demande une récolte plus facile, ou monte le niveau de la quête.');
      return;
    }
    case 'fabriquer': {
      if (!b.objet && !b.metier) { r.faute('quete', l, 'fabriquer quoi ?', 'Ajoute « objet » ou « metier ».'); return; }
      if (b.objet && ref(x, c.objets, b.objet, l, 'l\'objet')) {
        const q = [...c.recettes.values()].find(k => k.sain && k.def.objet === b.objet);
        if (!q) impossible(`« ${b.objet} » n'a pas de recette`, 'Écris-la dans recettes.json.'); else exigerObjet(x, o, b.objet, niveau, l, 'la quête');
      }
      return;
    }
    case 'voyager': if (!VOYAGES_LIBRES.includes(b.moyen) && ![...c.zones.values()].some(z => z.sain && z.def.passages.some(p => p.moyen === b.moyen)) && !(c.ordre.some(z => !c.zones.has(z.id)) && !x.strict)) impossible(`aucun passage « ${b.moyen} »`, 'Ajoute-en un, ou change de moyen.'); return;
    case 'equiper': {
      if (!b.objet && !b.panoplie) { r.faute('quete', l, 'porter quoi ?', 'Ajoute « objet » ou « panoplie ».'); return; }
      if (b.objet && ref(x, c.objets, b.objet, l, 'l\'objet')) exigerObjet(x, o, b.objet, niveau, l, 'la quête');
      if (b.panoplie) { const p = ref(x, c.panoplies, b.panoplie, l, 'la panoplie'); if (p?.sain) for (const id of p.def.pieces) exigerObjet(x, o, id, niveau, l, 'la quête'); }
      return;
    }
    case 'duel': { maitre(x, b.pnj, l); return; }
    case 'geste': {
      if (!reservee(e.def.prealables)) impossible('le geste d\'un métier, dans une quête ouverte à toutes les classes', 'Réserve la quête à une classe, ou change d\'objectif.');
      if (b.n > GESTES_MAX) r.avertir('quete', l, `${b.n} gestes à faire`, `Au-delà de ${GESTES_MAX}, c'est une corvée.`);
      return;
    }
    case 'ville': if (b.geste === 'prime' && !ouvre('primes')) impossible('personne ne montre les affiches', 'Une réponse de dialogue doit ouvrir le panneau « primes » : {ouvrir primes}.'); return;
    case 'chasse': {
      if (!ouvre('chasse')) impossible('personne ne donne de piste', 'Une réponse de dialogue doit ouvrir le panneau : {ouvrir chasse}.');
      if (b.n > 2) r.avertir('quete', l, `${b.n} chasses à finir`, 'Une chasse demande une bonne marche : une suffit, deux au plus.');
      return;
    }
    default:
  }
}

/** Toute l'XP qu'il faut pour monter les niveaux d'une zone. Les quêtes en donnent près de la moitié (BIBLE §2), davantage à la fin du voyage. */
export const xpDeZone = ([bas, haut]: readonly [number, number]): number => { let s = 0; for (let n = bas; n <= haut; n++) s += NIVEAU(n); return s; };
/** La part de cette XP que donne une quête : 22 % le chapitre, 6 % une secondaire. Les niveaux s'allongent en montant : passé le niveau 90, la part grandit jusqu'à 34 % et
 *  11 %, pour que les derniers pays ne deviennent pas une longue suite de combats libres. */
export const partDeQuete = (principale: boolean, [bas, haut]: readonly [number, number]): number => {
  const k = Math.max(0, Math.min(1, ((bas + haut) / 2 - 90) / 106));
  return principale ? 0.22 + 0.12 * k : 0.06 + 0.05 * k;
};
/** Une quête de classe vaut un niveau entier, compté en monstres de son niveau. */
export const xpDeClasse = (niveau: number): number => NIVEAU(Math.min(niveau, NIVEAU_MAX - 1)) / XP(niveau);
/** Un geste par combat, à peu près : au-delà, on ne se bat plus que pour ça. */
const GESTES_MAX = 12;

/** Une quête de zone rapporte une part de la zone, une quête de classe un niveau ; les autres, de 2 à 15 monstres de leur niveau. */
function recompenses(x: Contexte, e: Entree<QueteDef>): void {
  const { c, r } = x, q = e.def, l = champ(e.lieu, 'recompenses'), { xp = 0, ble = 0, objets = [], choix = [] } = q.recompenses;
  const f = fourchetteDeZone(c, e.zone), visee = q.type === 'classe' ? xpDeClasse(q.niveau) : f ? xpDeZone(f) * partDeQuete(q.type === 'principale', f) / XP(q.niveau) : 5;
  const combats = xp / XP(q.niveau), bles = ble / BLE(q.niveau), haut = Math.max(q.type === 'principale' ? visee * 1.9 : visee * 2.5, 4), bas = Math.min(visee * 0.4, 1.5);
  if (!xp) { if (q.type !== 'didacticiel' && q.niveau < NIVEAU_MAX) r.avertir('quete', champ(l, 'xp'), 'aucune XP', `Environ ${Math.round(XP(q.niveau) * visee)} (${visee.toFixed(1)} monstres de niveau ${q.niveau}).`); }
  else if (combats > haut * 2) r.faute('quete', champ(l, 'xp'), `${xp} XP : autant que ${Math.round(combats)} monstres`, `Environ ${Math.round(XP(q.niveau) * visee)}, ${Math.round(XP(q.niveau) * haut)} au plus.`);
  else if (combats > haut || (combats < bas && q.type !== 'didacticiel')) r.avertir('quete', champ(l, 'xp'), `${xp} XP : autant que ${combats.toFixed(1)} monstre(s) de niveau ${q.niveau}`, `Environ ${Math.round(XP(q.niveau) * visee)}.`);
  if (bles > haut * 2) r.avertir('quete', champ(l, 'ble'), `${ble} Blé : autant que ${Math.round(bles)} monstres`, `${Math.round(BLE(q.niveau) * haut)} au plus.`);
  for (const [k, lots] of [['objets', objets], ['choix', choix]] as const) lots.forEach((p, i) => {
    const d = ref(x, c.objets, p.objet, champ(l, `${k}[${i}]`), 'la récompense');
    if (d?.sain && e.zone !== 'communs' && d.def.niveau > q.niveau + 10) r.avertir('niveau', champ(l, `${k}[${i}]`), `« ${d.def.nom} » est de niveau ${d.def.niveau}, la quête de niveau ${q.niveau}`, 'Donne quelque chose qui serve tout de suite.');
  });
  if (q.recompenses.feve) ref(x, c.objets, q.recompenses.feve, champ(l, 'feve'), 'la Fève');
}

/** Les compteurs que tient src/systeme : un nom qui n'y est pas ne monterait jamais. */
export const COMPTEURS = ['combats', 'victoires', 'defaites', 'monstres-vaincus', 'monstres-rares', 'groupes-vaincus', 'boss-vaincus', 'donjons-finis', 'donjons-du-soir', 'defis', 'recoltes', 'fabrications',
  'assaisonnements', 'assaisonnements-reussis', 'cartes-visitees', 'pnj-rencontres', 'fours-allumes', 'voyages', 'commandes-reussies', 'commandes-du-jour', 'quetes-faites', 'ventes', 'achats', 'ble-gagne',
  'secrets', 'service-etages', 'service-etage', 'concours-matchs', 'concours-victoires', 'concours-cote', 'artisans-crees', 'duels-gagnes', 'repas-donnes', 'betes-grandies', 'curiosites',
  'indices', 'chasses', 'chasses-longues', 'primes', 'primes-du-jour', 'chez-soi', 'papiers-peints'] as const;

/** Un compteur connu, et un nombre qu'on peut atteindre. */
function compteur(x: Contexte): (nom: string, n: number, l: Lieu) => void {
  const { c, r } = x, sains = <T>(t: ReadonlyMap<string, Entree<T>>): T[] => [...t.values()].flatMap(e => (e.sain ? [e.def] : [])), metiers = sains(c.metiers), boss = sains(c.boss);
  const de = (genre: string) => metiers.filter(m => m.genre === genre).map(m => m.id);
  const cartes = [...c.cartes.values()].filter(k => k.sain), moyens = sains(c.zones).flatMap(z => z.passages).map(p => p.moyen);
  const plafonds: Record<string, number> = {
    'cartes-visitees': cartes.length, 'pnj-rencontres': c.pnj.size, 'fours-allumes': sains(c.zones).reduce((s, z) => s + (z.passages.filter(p => p.moyen === 'four-banal').length || Number(z.cartes.some(k => k.role === 'village'))), 0), secrets: c.secrets.size, curiosites: c.curiosites.size, 'papiers-peints': sains(c.zones).filter(z => z.biome.style !== 'mer').length, defis: boss.reduce((s, b) => s + b.defis.length, 0)
  };
  // « famille:pain », « boss:rat-co », « defi:rat-co:rien-a-rafler » : ce qui peut suivre
  const suites: Record<string, readonly string[]> = {
    famille: [...sains(c.monstres), ...boss].map(m => m.famille), boss: [...c.boss.keys()], donjon: [...c.donjons.keys()], pnj: [...c.pnj.keys()], recoltes: de('recolte'), fabrications: de('artisanat'),
    voyages: [...VOYAGES_LIBRES, ...moyens], 'commandes-reussies': Object.keys(COMMANDES), 'quetes-faites': sains(c.quetes).map(q => q.type), defi: boss.flatMap(b => b.defis.map(d => `${b.id}:${d.id}`)),
    duel: sains(c.pnj).filter(p => p.dessin.classe).map(p => p.id), gestes: CLASSES, curiosite: [...c.curiosites.keys()]
  };
  return (nom, n, l) => {
    const i = nom.indexOf(':'), liste = i < 0 ? COMPTEURS : suites[nom.slice(0, i)], suite = nom.slice(i + 1);
    if (!liste) r.faute('reference', l, `aucun compteur ne commence par « ${nom.slice(0, i)}: »`, `Débuts possibles : ${Object.keys(suites).join(', ')}.`);
    else if (!(liste as readonly string[]).includes(suite)) r.faute('reference', l, `le jeu ne compte pas « ${nom} »`, `Vérifie le nom.${suggestion(suite, liste)}`);
    else if (n > (plafonds[nom] ?? Infinity)) r.faute('reference', l, `« ${nom} » ne peut pas dépasser ${plafonds[nom]} : ${n}, c'est trop`, `${plafonds[nom]} au plus.`);
  };
}

function succes(x: Contexte): void {
  const { c, r } = x, compte = compteur(x), complet = c.ordre.every(z => c.zones.has(z.id));
  // Les succès communs parlent du monde entier : on les vérifie quand toutes les zones sont là.
  for (const e of c.succes.values()) if (e.sain && (complet || e.zone !== 'communs')) {
    const k = e.def.condition, l = champ(e.lieu, 'condition');
    if (k.type === 'compteur') compte(k.compteur, k.n, l);
    if (k.type === 'zone-liberee' && !c.zones.has(k.zone) && !zoneAVenir(c, k.zone)) ref(x, c.zones, k.zone, l, 'la zone');
    if (k.type === 'defi') {
      const d = ref(x, c.donjons, k.donjon, l, 'le donjon'), b = d?.sain ? c.boss.get(d.def.boss) : undefined;
      if (b?.sain && !b.def.defis.some(f => f.id === k.defi)) r.faute('reference', l, `le défi « ${k.defi} » n'existe pas`, `Défis : ${b.def.defis.map(f => f.id).join(', ')}.`);
    }
    if (k.type === 'monstres') for (const m of k.monstres) if (!c.boss.has(m)) ref(x, c.monstres, m, l, 'le monstre');
    if (k.type === 'quete') ref(x, c.quetes, k.quete, l, 'la quête');
    if (k.type === 'panoplie') ref(x, c.panoplies, k.panoplie, l, 'la panoplie');
    if (k.type === 'collection') for (const id of k.objets) ref(x, c.objets, id, l, 'l\'objet');
    if (k.type === 'cartes') for (const id of k.cartes) ref(x, c.cartes, id, l, 'la carte');
  }
}
