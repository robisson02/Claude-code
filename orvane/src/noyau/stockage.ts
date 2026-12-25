// Sauvegarde locale : ne plante jamais (navigation privée, stockage plein…), garde une copie de secours.
const CLE = 'orvane';
/** Ce que l'appareil a refusé d'écrire : plus récent que ce qu'il garde. */
const memoire = new Map<string, string>();
/** La copie de secours a cet âge au moins (en millisecondes) quand on la refait : trop fraîche, elle aurait les mêmes défauts que la sauvegarde. */
const SECOURS = 5 * 60_000;
const secouru = new Map<string, number>();
/** Ce que cette fenêtre a lu ou écrit en dernier ('' : rien). Absent quand l'appareil ne rend pas mot pour mot ce qu'on lui confie : on ne compare alors plus. */
const connu = new Map<string, string>();

function lireBrut(cle: string): string | null {
  try { return memoire.get(cle) ?? localStorage.getItem(cle); } catch { return null; }
}
function ecrireBrut(cle: string, valeur: string): boolean {
  try { localStorage.setItem(cle, valeur); memoire.delete(cle); return true; } catch { memoire.set(cle, valeur); return false; }
}
/** Ce que l'appareil garde vraiment, sans regarder la mémoire. */
function garde(cle: string): string | null { try { return localStorage.getItem(cle); } catch { return null; } }
function oublier(cle: string): void { memoire.delete(cle); try { localStorage.removeItem(cle); } catch { /* rien */ } }
const lisible = (texte: string): boolean => { try { JSON.parse(texte); return true; } catch { return false; } };

export const stockage = {
  /** Renvoie l'objet sauvé, ou la copie de secours si le principal est abîmé, ou null. */
  lire(nom: string): unknown {
    connu.set(`${CLE}.${nom}`, garde(`${CLE}.${nom}`) ?? '');
    for (const suffixe of ['', '.secours']) {
      const s = lireBrut(`${CLE}.${nom}${suffixe}`);
      if (!s) continue;
      try { return JSON.parse(s); } catch { /* copie suivante */ }
    }
    return null;
  },
  /** Texte de la sauvegarde principale, même abîmé : le module système sait en récupérer une partie. */
  texte(nom: string): string | null { return lireBrut(`${CLE}.${nom}`); },
  /** La sauvegarde est là, mais son texte ne se lit plus. */
  abimee(nom: string): boolean { const t = lireBrut(`${CLE}.${nom}`); return !!t && !lisible(t); },
  /** Une autre fenêtre du jeu a enregistré depuis notre dernière lecture ou écriture : écrire maintenant effacerait du plus récent. */
  autrui(nom: string): boolean { const cle = `${CLE}.${nom}`, c = connu.get(cle), g = c === undefined ? null : garde(cle); return !!g && g !== c; },
  /** Texte de la copie de secours, ou null. */
  secours(nom: string): string | null { return lireBrut(`${CLE}.${nom}.secours`); },
  /**
   * Écrit, et refait la copie de secours de temps en temps, avec la version d'avant si elle est lisible.
   * Renvoie false si l'appareil refuse : la valeur ne tient alors qu'en mémoire, jusqu'à la fermeture du jeu.
   */
  ecrire(nom: string, valeur: unknown, maintenant = Date.now()): boolean {
    const cle = `${CLE}.${nom}`, texte = JSON.stringify(valeur), avant = garde(cle);
    if (avant === texte) { connu.set(cle, texte); return true; }
    const poser = (): boolean => { if (!ecrireBrut(cle, texte)) return false; if (garde(cle) === texte) connu.set(cle, texte); else connu.delete(cle); return true; };
    if (avant && maintenant - (secouru.get(cle) ?? -Infinity) >= SECOURS && lisible(avant) && ecrireBrut(`${cle}.secours`, avant)) secouru.set(cle, maintenant);
    if (poser()) return true;
    // Plein ? Une copie laisse sa place à la vraie sauvegarde.
    for (const copie of [`${cle}.secours`, `${cle}.avant`]) {
      const t = garde(copie);
      if (!t) continue;
      oublier(copie);
      if (poser()) return true;
      ecrireBrut(copie, t);
    }
    return false;
  },
  /** Garde à part la partie en cours, avant d'en installer une autre ; faux si l'appareil refuse. `deCote` rend son texte, ou null. */
  mettreDeCote(nom: string): boolean { const t = lireBrut(`${CLE}.${nom}`); return !!t && lisible(t) && ecrireBrut(`${CLE}.${nom}.avant`, t); },
  deCote(nom: string): string | null { return lireBrut(`${CLE}.${nom}.avant`); },
  effacer(nom: string): void { for (const suffixe of ['', '.secours', '.avant']) oublier(`${CLE}.${nom}${suffixe}`); secouru.delete(`${CLE}.${nom}`); },
  /** Texte brut de l'ancien prototype (clé « orvane-proto-1 »), pour l'importer. */
  ancien(): unknown {
    const s = lireBrut('orvane-proto-1');
    try { return s ? JSON.parse(s) : null; } catch { return null; }
  }
};

/** Code de sauvegarde à copier (compressé, base64), et son contraire. */
export async function exporterCode(valeur: unknown): Promise<string> {
  const texte = JSON.stringify(valeur);
  if (typeof CompressionStream === 'undefined') return 'O1:' + btoa(unescape(encodeURIComponent(texte)));
  const flux = new Blob([texte]).stream().pipeThrough(new CompressionStream('gzip'));
  const octets = new Uint8Array(await new Response(flux).arrayBuffer());
  let b = '';
  for (let i = 0; i < octets.length; i += 0x8000) b += String.fromCharCode(...octets.subarray(i, i + 0x8000));
  return 'O2:' + btoa(b);
}
export async function importerCode(code: string): Promise<unknown> {
  const c = code.trim();
  if (c.startsWith('O1:')) return JSON.parse(decodeURIComponent(escape(atob(c.slice(3)))));
  if (!c.startsWith('O2:')) throw new Error('Ce code n\'est pas une sauvegarde d\'Orvane.');
  const b = atob(c.slice(3));
  const octets = Uint8Array.from(b, x => x.charCodeAt(0));
  const flux = new Blob([octets]).stream().pipeThrough(new DecompressionStream('gzip'));
  return JSON.parse(await new Response(flux).text());
}
