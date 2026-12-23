// Musiques et bruitages. SQUELETTE.
export const son = {
  musique(_id: string | null): void {},
  jouer(_effet: string, _opts?: { volume?: number; delai?: number }): void {},
  volumes(_musique: number, _sons: number): void {},
  /** À appeler au premier geste du joueur (les navigateurs bloquent le son avant). */
  debloquer(): void {}
};
export type ModuleSon = typeof son;
