// Les secrets d'une zone : deux trouvailles cachées sur ses cartes (docs/CONTENU.md, « Les secrets »).
import type { GesteSecret, SecretDef } from '../../src/types/contenu';
import { insecables } from '../lib/textes';
import { slug } from '../validation/forme';
import { partDeQuete, xpDeZone } from '../validation/quetes';
import { BLE, XP } from '../courbes';
import { ICONES } from '../lib/catalogue';
import { parmi } from './carnet';
import { idCarte, lireCondition, lireLot, lireQuantite, type Atelier } from './atelier';
import type { FicheSecret } from './fiche';

/** Une trouvaille vaut un peu moins de la moitié d'une petite quête. */
const PART = 0.4;
const GESTES = '« toucher x3 », « attendre 60 » (secondes), « tourner x3 », « apporter ressource », « apporter sable-fin x2 », « revenir x4 », ou « repondre » avec des « questions »';

function lireGeste(a: Atelier, s: FicheSecret, champ: string): GesteSecret {
  const [verbe = '', ...mots] = s.geste.trim().split(/\s+/), { reste, n } = lireQuantite(mots.join(' ')), fois = n?.[0] ?? 1, seul = !reste;
  if (s.questions && verbe !== 'repondre') a.carnet.faute(`${champ}.questions`, 'des questions sans personne pour y répondre', 'Écris "geste": "repondre", ou retire « questions ».');
  switch (verbe) {
    case 'toucher': if (seul && fois <= 12) return { type: verbe, n: fois }; break;
    case 'attendre': if (/^\d+$/.test(reste) && Number(reste) >= 5 && Number(reste) <= 90) return { type: verbe, secondes: Number(reste) }; break;
    case 'tourner': if (seul && fois <= 7) return { type: verbe, n: fois }; break;
    case 'revenir': if (seul && fois >= 2 && fois <= 6) return { type: verbe, n: fois }; break;
    case 'apporter': if (reste) return reste === 'ressource' ? { type: verbe, n: fois } : { type: verbe, ...lireLot(a, mots.join(' '), `${champ}.geste`) }; break;
    case 'repondre': {
      const questions = (s.questions ?? []).map((q, i) => { if (q.length < 3 || q.length > 5) a.carnet.faute(`${champ}.questions[${i}]`, 'une question, la bonne réponse, puis une à trois mauvaises', 'Écris [« Question ? », « la bonne », « une autre », « une autre »].'); return { texte: insecables(q[0] ?? ''), bonne: insecables(q[1] ?? ''), autres: q.slice(2).map(t => insecables(t)) }; });
      if (questions.length) return { type: verbe, questions };
      a.carnet.faute(`${champ}.questions`, 'il n\'y a rien à répondre', 'Ajoute "questions": [["Question ?", "la bonne réponse", "une autre", "une autre"]].');
      return { type: 'toucher', n: 1 };
    }
    default:
  }
  a.carnet.faute(`${champ}.geste`, `geste illisible : « ${s.geste} »`, `Écris ${GESTES}.`);
  return { type: 'toucher', n: 1 };
}

export function monterSecrets(a: Atelier): SecretDef[] {
  const vus = new Set<string>(), decors = (a.k.decors ?? []).map(d => d.id);
  /** Le nom court d'un décor du pays mène au dessin entier : « mouillette-levee » → « steppe-tartare-mouillette-levee ». */
  const dessin = (brut: string): string => decors.find(d => d === brut || d === `${a.zone}-${brut}`) ?? brut;
  /** « icone lettre #F4EAD2 #2F6B57 » : un objet posé par terre, dans ses couleurs. */
  const signe = (brut: string, champ: string): Pick<SecretDef, 'signe' | 'couleurs'> => {
    const [mot, forme = '', ...couleurs] = brut.trim().split(/\s+/);
    if (mot !== 'icone') return { signe: dessin(brut) };
    if (!ICONES.includes(forme)) a.carnet.faute(champ, `aucune icône « ${forme} »`, parmi(forme, ICONES, 'Icônes'));
    if (!couleurs.length || couleurs.length > 2 || couleurs.some(c => !/^#[0-9a-f]{6}$/i.test(c))) a.carnet.faute(champ, 'une ou deux couleurs sont attendues', 'Écris « icone lettre #F4EAD2 #A8332A ».');
    return { signe: `i:${forme}`, couleurs };
  };
  return (a.f.secrets ?? []).map((s, i): SecretDef => {
    const champ = `secrets[${i}]`, id = `${a.zone}.${s.id ?? slug(s.nom)}`, g = s.gagne ?? {}, moyen = Math.round((a.n0 + a.n1) / 2), xp = Math.round(g.xp ?? xpDeZone([a.n0, a.n1]) * partDeQuete(false, [a.n0, a.n1]) * PART);
    if (vus.has(id)) a.carnet.faute(champ, `deux secrets s'appellent « ${s.nom} »`, 'Change l\'un des deux noms.');
    vus.add(id);
    return {
      id, nom: insecables(s.nom), zone: a.zone, carte: idCarte(a, s.carte, `${champ}.carte`), ...signe(s.signe, `${champ}.signe`), ...(s.pres ? { pres: dessin(s.pres) } : {}),
      ...(s.visible ? { visible: lireCondition(a, s.visible, `${champ}.visible`) } : {}), ...(s.quand ? { quand: lireCondition(a, s.quand, `${champ}.quand`) } : {}),
      indice: insecables(s.indice), geste: lireGeste(a, s, champ), ...(s.encore ? { encore: insecables(s.encore) } : {}), trouve: insecables(s.trouve),
      recompenses: {
        xp, ble: Math.round(g.ble ?? (xp / XP(moyen)) * BLE(moyen)), ...(g.objets?.length ? { objets: g.objets.map((o, j) => lireLot(a, o, `${champ}.gagne.objets[${j}]`)) } : {}),
        ...(g.titre ? { titre: insecables(g.titre) } : {})
      }
    };
  });
}
