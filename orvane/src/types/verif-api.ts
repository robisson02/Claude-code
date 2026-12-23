// Vérifie à la compilation que chaque module respecte son contrat. Aucun effet à l'exécution.
import type { ModuleCombat, ModuleMonde, ModuleSysteme, ModuleUI } from './api';
import { combat } from '../combat';
import { monde } from '../monde';
import { systeme } from '../systeme';
import type { ui } from '../ui';

const _combat: ModuleCombat = combat;
const _monde: ModuleMonde = monde;
const _systeme: ModuleSysteme = systeme;
type _UI = typeof ui extends ModuleUI ? true : never;
const _ui: _UI = true;
export type Verifie = [typeof _combat, typeof _monde, typeof _systeme, typeof _ui];
