// Les six Fèves légendaires (BIBLE §10) : le monteur les crée et les donne, même si la fiche de la zone n'en dit rien.
import type { CaracObjet, ObjetDef } from '../../src/types/contenu';
import { composer } from '../lib/budget';
import { insecables } from '../lib/textes';

interface Feve { id: string; nom: string; texte: string; couleurs: string[]; parts: Partial<Record<CaracObjet, number>>; fixes?: Partial<Record<CaracObjet, number>>; /** Gagnée en battant ce boss, et non à la fin du chapitre. */ boss?: string }
const FEVES: Record<string, Feve> = {
  'causses-croutes': { id: 'feve-de-la-flambee', nom: 'Fève de la Flambée', couleurs: ['#E8632C', '#FFD9A0'], parts: { F: 3, levure: 1 }, texte: 'Une petite flamme de porcelaine. Elle est restée mille ans dans une galette, et la galette est toujours tiède.' },
  'monts-d-or': { id: 'feve-de-l-eaudace', nom: 'Fève de l\'Eaudace', couleurs: ['#3FA7D6', '#E4F4FB'], parts: { E: 3, fauxFuyant: 1 }, fixes: { rayon: 1 }, texte: 'Une goutte en porcelaine. Posée au bord d\'une table, elle saute toujours la première.' },
  'purenees': { id: 'feve-du-terroir', nom: 'Fève du Terroir', couleurs: ['#7A9A3A', '#EADFB8'], parts: { T: 3, victuailles: 2, rideau: 1 }, texte: 'Une motte de terre vernie. Enterrée par mégarde, elle a donné un jardin ; depuis, on la range en hauteur.' },
  'bayou-baisse': { id: 'feve-du-souffle', nom: 'Fève du Soufflé', couleurs: ['#BFD9E6', '#F7FBFF'], parts: { S: 3, ouverture: 1 }, fixes: { pas: 1 }, texte: 'Un nuage de porcelaine. Ne claque pas la porte : il retombe.' },
  'patacombes': { id: 'feve-de-l-eclair', nom: 'Fève de l\'Éclair', couleurs: ['#F2C230', '#FFF6D0'], parts: { C: 3, coupDeMaitre: 1 }, fixes: { cm: 1 }, texte: 'Un éclair qui ne fond pas et ne se mange pas. Trois gourmands ont vérifié, trois dents s\'en souviennent.' },
  'grand-fournil': { id: 'feve-de-la-couronne', nom: 'Fève de la Couronne', couleurs: ['#E8B93A', '#C0392B', '#FFF3C4'], parts: { toutes: 3, victuailles: 1, levure: 1 }, fixes: { cm: 1, pas: 1 }, boss: 'ele-clair', texte: 'La toute première fève, de la toute première galette. Qui la trouve porte la couronne pour la journée, et fait la vaisselle.' }
};

export function feveDe(zone: string, niveau: number): { objet: ObjetDef; boss?: string } | null {
  const f = FEVES[zone];
  return f ? {
    objet: {
      id: f.id, nom: f.nom, type: 'equipement', niveau, prix: 0, texte: insecables(f.texte), icone: { forme: 'feve', couleurs: f.couleurs },
      equipement: { emplacement: 'feve', stats: composer(niveau, 'feve', 'feve', f.parts, f.fixes), qualite: 'feve' }
    }, ...(f.boss ? { boss: f.boss } : {})
  } : null;
}
export const FEVES_DE_ZONES = Object.keys(FEVES);
