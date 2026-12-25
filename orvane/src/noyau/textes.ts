// Petits outils de texte français.
const NBSP = '\u00A0';
const NNBSP = '\u202F';

/** Espaces insécables avant ; : ! ? % » et après « (et espace fine avant ; ! ?). */
export function espaces(t: string): string {
  return t
    .replace(/ ([;!?])/g, NNBSP + '$1')
    .replace(/ ([:%»€])/g, NBSP + '$1')
    .replace(/« /g, '«' + NBSP)
    .replace(/(\d) (\d{3})/g, '$1' + NNBSP + '$2');
}

/** 12345 → « 12 345 » (espace fine insécable). */
export function nombre(n: number): string {
  const s = Math.round(n).toString();
  return s.replace(/\B(?=(\d{3})+(?!\d))/g, NNBSP);
}

/** Grands nombres courts : 12 400 → « 12,4 k », 3 200 000 → « 3,2 M ». */
export function nombreCourt(n: number): string {
  if (Math.abs(n) < 10000) return nombre(n);
  const u: [number, string][] = [[1e9, 'Md'], [1e6, 'M'], [1e3, 'k']];
  for (const [v, s] of u) if (Math.abs(n) >= v) return (n / v).toFixed(n / v < 100 ? 1 : 0).replace('.', ',').replace(',0', '') + NBSP + s;
  return nombre(n);
}

export const pluriel = (n: number, singulier: string, plur = singulier + 's') => `${nombre(n)} ${Math.abs(n) > 1 ? plur : singulier}`;
/** Une somme : « 40 Blé », ou dans la monnaie d'un marchand « 3 Tresses d'or » (le premier mot prend le pluriel). */
export const somme = (n: number, monnaie?: string): string => (monnaie ? pluriel(n, monnaie, monnaie.replace(/^\S*[^\ssxz](?=\s|$)/, m => `${m}s`)) : `${nombre(n)} Blé`);

/** On dit « Mère Fournil », mais « le Professeur Couenne ». */
const avecArticle = (nom: string): string => (/^(Professeur|Docteur|Capitaine) /.test(nom) ? 'Le ' + nom : nom);
/** Un nom propre au milieu d'une phrase : « Le Vivaloup » → « le Vivaloup ». */
export const dansLaPhrase = (brut: string): string => avecArticle(brut).replace(/^(Le|La|Les|Un|Une|Des)(?= )|^L(?=['’])/, a => a.toLowerCase());
/** « à » devant un nom : « Le Petit Chapon » → « au Petit Chapon », « Les Coucous » → « aux Coucous », « La Mouette » → « à la Mouette ». */
export const aQui = (brut: string): string => {
  const nom = avecArticle(brut);
  return /^Le /i.test(nom) ? 'au ' + nom.slice(3) : /^Les /i.test(nom) ? 'aux ' + nom.slice(4) : 'à ' + dansLaPhrase(nom);
};
/** « de » devant un nom : « du Petit Chapon », « des Coucous », « de la Mouette », « d'Alba ». */
export const deQui = (brut: string): string => {
  const nom = avecArticle(brut);
  return /^Le /i.test(nom) ? 'du ' + nom.slice(3) : /^Les /i.test(nom) ? 'des ' + nom.slice(4)
    : /^(La |L['’])/.test(nom) || !/^[aeiouyhâàäéèêëîïôöùûüœæ]/i.test(nom) ? 'de ' + dansLaPhrase(nom) : "d'" + nom;
};

export const esc = (s: unknown) => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]!));

/** « Ébauche » → « ebauche » (recherche, identifiants). */
export const sansAccents = (s: string) => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();

export function duree(secondes: number): string {
  const s = Math.max(0, Math.round(secondes));
  const h = Math.floor(s / 3600), m = Math.floor((s % 3600) / 60), r = s % 60;
  if (h) return `${h}${NBSP}h${NBSP}${String(m).padStart(2, '0')}`;
  if (m) return r && m < 10 ? `${m}${NBSP}min${NBSP}${r}${NBSP}s` : `${m}${NBSP}min`;
  return `${r}${NBSP}s`;
}
/** Des coordonnées de carte, partout écrites pareil : « [4, −2] ». */
export const coordonnees = (c: readonly [number, number] | null | undefined): string => (c ? `[${c.map(n => String(n).replace('-', '−')).join(', ')}]` : '');
