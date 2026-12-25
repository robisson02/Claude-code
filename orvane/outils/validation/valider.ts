// Toutes les vérifications, dans l'ordre. Sans accès au disque : les essais et outils/valider-contenu.ts lui donnent les fichiers.
import { verifierCommuns, verifierComptes } from './comptes';
import type { Casting } from '../lib/casting';
import { lireContenu, type Contexte } from './contenu';
import { verifierFamille } from './famille';
import { verifierMonde } from './monde';
import { verifierMonstres } from './monstres';
import { verifierObjets } from './objets';
import { calculerObtention, verifierObtention } from './obtention';
import { verifierHistoires } from './quetes';
import { Rapport } from './rapport';
import { verifierSecrets } from './secrets';
import { verifierTextes } from './textes';

export interface OptionsValidation {
  /** Fiches de docs/casting/. */
  casting?: Casting[];
  /** Le jeu doit être complet : les zones encore à écrire sont des fautes. */
  strict?: boolean;
  /** Mécaniques écrites dans src/combat/boss ; vide : on ne vérifie pas. */
  mecaniques?: readonly string[];
  /** Noms des décors et sols communs déjà dessinés. */
  dessinsCommuns?: Iterable<string>;
  /** Image peinte → son atlas (src/rendu/atlas.json). */
  dessins?: Iterable<[string, string]>;
}

/** `fichiers` : chemin (relatif à donnees/) → contenu JSON, ou une Error si le fichier ne se lit pas. */
export function valider(fichiers: Record<string, unknown>, o: OptionsValidation = {}): { rapport: Rapport; contexte: Contexte } {
  const r = new Rapport(), casting = o.casting ?? [];
  const contexte: Contexte = {
    c: lireContenu(fichiers, casting, r), r, strict: !!o.strict, mecaniques: o.mecaniques ?? [], dessinsCommuns: new Set(o.dessinsCommuns ?? []), dessins: new Map(o.dessins ?? []), casting: casting.length > 0
  };
  const obtention = calculerObtention(contexte);
  verifierMonde(contexte);
  verifierMonstres(contexte);
  verifierFamille(contexte);
  verifierObjets(contexte);
  verifierHistoires(contexte, obtention);
  verifierObtention(contexte, obtention);
  verifierSecrets(contexte, obtention);
  verifierCommuns(contexte, obtention);
  verifierComptes(contexte);
  verifierTextes(contexte);
  return { rapport: r, contexte };
}
