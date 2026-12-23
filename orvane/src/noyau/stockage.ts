// Sauvegarde locale : ne plante jamais (navigation privée, stockage plein…), garde une copie de secours.
const CLE = 'orvane';
const memoire = new Map<string, string>();

function lireBrut(cle: string): string | null {
  try { return localStorage.getItem(cle) ?? memoire.get(cle) ?? null; } catch { return memoire.get(cle) ?? null; }
}
function ecrireBrut(cle: string, valeur: string): boolean {
  memoire.set(cle, valeur);
  try { localStorage.setItem(cle, valeur); return true; } catch { return false; }
}

export const stockage = {
  /** Renvoie l'objet sauvé, ou la copie de secours si le principal est abîmé, ou null. */
  lire(nom: string): unknown {
    for (const suffixe of ['', '.secours']) {
      const s = lireBrut(`${CLE}.${nom}${suffixe}`);
      if (!s) continue;
      try { return JSON.parse(s); } catch { /* copie suivante */ }
    }
    return null;
  },
  /** Texte de la sauvegarde principale, même abîmé : le module système sait en récupérer une partie. */
  texte(nom: string): string | null { return lireBrut(`${CLE}.${nom}`); },
  /** Écrit, en gardant l'ancienne version comme secours. Renvoie false si seul le secours en mémoire a marché. */
  ecrire(nom: string, valeur: unknown): boolean {
    const texte = JSON.stringify(valeur);
    const avant = lireBrut(`${CLE}.${nom}`);
    if (avant) ecrireBrut(`${CLE}.${nom}.secours`, avant);
    return ecrireBrut(`${CLE}.${nom}`, texte);
  },
  effacer(nom: string): void {
    memoire.delete(`${CLE}.${nom}`);
    try { localStorage.removeItem(`${CLE}.${nom}`); localStorage.removeItem(`${CLE}.${nom}.secours`); } catch { /* rien */ }
  },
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
