// Vérifie à la compilation que chaque module respecte son contrat. Aucun effet à l'exécution.
import type { ModuleCombat, ModuleMonde, ModuleSysteme } from './api';
import { combat } from '../combat';
import { monde } from '../monde';
import { systeme } from '../systeme';

const _combat: ModuleCombat = combat;
const _monde: ModuleMonde = monde;
const _systeme: ModuleSysteme = systeme;
export type Verifie = [typeof _combat, typeof _monde, typeof _systeme];
