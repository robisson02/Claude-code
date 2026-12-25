// Les secrets des cartes : leur carte, leur signe, leur heure et leur trésor existent, et personne n'y perd son temps.
import { niveauDeCondition, satisfaire } from './conditions';
import { champ, fourchetteDeZone, ref, type Contexte } from './contenu';
import type { Obtention } from './obtention';

export function verifierSecrets(x: Contexte, o: Obtention): void {
  const { c, r } = x, parCarte = new Map<string, string>(), titres = new Map<string, string>();
  for (const e of c.curiosites.values()) if (e.sain && x.dessins.size && !x.dessins.has(e.id)) r.faute('dessin', champ(e.lieu, 'id'), `aucune image « ${e.id} »`, 'Compose-la dans outils/art/composes/_curiosites.py, puis plan_atlas.py et atlas.py.');
  for (const e of c.secrets.values()) if (e.sain) {
    const s = e.def, l = e.lieu, g = s.geste, k = ref(x, c.cartes, s.carte, champ(l, 'carte'), 'la carte'), f = fourchetteDeZone(c, s.zone);
    if (k && k.zoneId !== s.zone) r.faute('carte', champ(l, 'carte'), `« ${s.carte} » n'est pas une carte de « ${s.zone} »`, 'Un secret se cache dans son pays.');
    if (k?.donjon) r.faute('carte', champ(l, 'carte'), 'une salle de donjon ne garde pas de secret', 'On n\'y revient pas librement : choisis une carte du pays.');
    const deja = parCarte.get(s.carte);
    if (deja && g.type === 'revenir') r.faute('carte', champ(l, 'geste'), `« ${deja} » est déjà sur cette carte`, 'Un secret qui compte les retours veut la carte pour lui seul.');
    parCarte.set(s.carte, e.id);

    for (const [quoi, id] of [['signe', s.signe], ['pres', s.pres]] as const) if (id && x.dessins.size) {
      const ou = x.dessins.get(id);
      if (!ou) r.faute('dessin', champ(l, quoi), `aucune image « ${id} »`, 'Prends un décor du pays (son casting), un décor commun, ou une créature du pays.');
      else if (quoi === 'signe' && !['communs', 'icones-objets', `d-${s.zone}`, `c-${s.zone}`].includes(ou)) r.avertir('dessin', champ(l, quoi), `« ${id} » est une image d'un autre pays (${ou})`, 'Elle devra être chargée pour cette seule carte : prends-en une d\'ici si tu peux.');
    }
    if (s.signe.startsWith('i:') !== !!s.couleurs) r.faute('dessin', champ(l, 'couleurs'), 'les couleurs vont avec une icône d\'objet, et seulement avec elle', 'Dans la fiche : « icone lettre #F4EAD2 #A8332A ».');
    for (const quoi of ['visible', 'quand'] as const) if (s[quoi]) satisfaire(x, s[quoi], champ(l, quoi));
    if (s.visible && s.quand && niveauDeCondition(x, { type: 'et', conditions: [s.visible, s.quand] }) === Infinity) r.faute('condition', champ(l, 'quand'), 'quand le signe se voit, son geste ne marche jamais', 'Change « visible » ou « quand ».');
    if (g.type === 'apporter' && g.objet) {
      const d = ref(x, c.objets, g.objet, champ(l, 'geste.objet'), 'l\'objet');
      if (d?.sain && o.niveau(g.objet) === Infinity) r.faute('obtention', champ(l, 'geste.objet'), `personne ne peut obtenir « ${d.def.nom} »`, 'Demande autre chose, ou donne-lui une source.');
    }
    if (g.type === 'repondre') g.questions.forEach((q, i) => { if (new Set([q.bonne, ...q.autres]).size <= q.autres.length) r.faute('format', champ(l, `geste.questions[${i}]`), 'deux réponses sont pareilles', 'Change l\'une des deux.'); });
    if (['toucher', 'tourner', 'revenir'].includes(g.type) && (g as { n: number }).n > 2 && !s.encore) r.avertir('secret', champ(l, 'encore'), 'rien ne dit qu\'on est sur la bonne voie', 'Ajoute « encore » : une ligne lue tant que le geste n\'est pas fini.');

    const { objets = [], titre } = s.recompenses;
    objets.forEach((p, i) => {
      const d = ref(x, c.objets, p.objet, champ(l, `recompenses.objets[${i}]`), 'la récompense');
      if (d?.sain && f && d.def.niveau > f[1] + 10) r.avertir('niveau', champ(l, `recompenses.objets[${i}]`), `« ${d.def.nom} » est de niveau ${d.def.niveau}, le pays va jusqu'à ${f[1]}`, 'Donne quelque chose qui serve tout de suite.');
    });
    if (titre) { const autre = titres.get(titre); if (autre) r.faute('id-double', champ(l, 'recompenses.titre'), `« ${autre} » donne déjà le titre « ${titre} »`, 'Change l\'un des deux.'); titres.set(titre, e.id); }
  }
}
