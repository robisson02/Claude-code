// Rendre la main : fabriquer un son se fait en petites tranches, posées dans les creux entre deux images. Un travail est une
// fonction génératrice qui s'arrête (yield) tous les quelques dixièmes de milliseconde ; derouler() décide quand reprendre.

/** Durée d'une tranche, en millisecondes. */
const TRANCHE = 4;
/** Échantillons traités d'une traite dans un long calcul : peu, car un calcul tout neuf tourne d'abord dix fois plus lentement. */
export const PAQUET = 4096;

/** Attend le prochain creux ; renvoie l'instant où il faudra rendre la main. */
const creux = (presse: boolean): Promise<number> => new Promise(ok => {
  const pour = (ms: number) => { ok(performance.now() + ms); };
  if (presse) setTimeout(pour, 0, 2 * TRANCHE);
  // Le jeu occupe tout : on prend quand même une tranche de temps en temps, sinon rien ne serait jamais prêt.
  else if (typeof requestIdleCallback === 'function') requestIdleCallback(d => { pour(d.didTimeout ? TRANCHE : Math.max(1, Math.min(2 * TRANCHE, d.timeRemaining() - 3))); }, { timeout: 60 });
  else setTimeout(pour, 12, TRANCHE);
});

/** Déroule un travail sans gêner l'image. `presse` : on attend ce son pour le jouer, les pauses se font courtes. */
export async function derouler<T>(travail: Generator<unknown, T, unknown>, presse: () => boolean = () => false): Promise<T> {
  let fin = presse() ? performance.now() + 2 * TRANCHE : await creux(false), valeur: unknown;
  for (;;) {
    const r = travail.next(valeur);
    if (r.done) return r.value;
    valeur = undefined;
    if (r.value instanceof Promise) { valeur = await r.value; fin = await creux(presse()); } else if (performance.now() >= fin) fin = await creux(presse());
  }
}
/** Dans un travail : attend une promesse et rend sa valeur. */
export function* attendre<T>(p: Promise<T>): Generator<Promise<T>, T, unknown> { return (yield p) as T; }
/** Déroule d'une traite (tests). */
export function dUneTraite<T>(travail: Generator<unknown, T, unknown>): T {
  for (;;) { const r = travail.next(); if (r.done) return r.value; }
}
/** Coupe [de, a[ en paquets : à parcourir en rendant la main après chacun. */
export function* paquets(de: number, a: number, taille = PAQUET): Generator<readonly [number, number], void> {
  for (let i = de; i < a; i += taille) yield [i, Math.min(a, i + taille)];
}
