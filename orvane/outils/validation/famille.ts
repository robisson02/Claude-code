// Les recettes de famille : des sorts communs à tous les métiers, deux par page, chacun gardé par le boss d'un donjon.
import { champ, fourchetteDeZone, ref, type Contexte } from './contenu';
import { verifierSort } from './sorts';

export function verifierFamille(x: Contexte): void {
  const { c, r } = x, donjons = new Map<string, string>(), pages = new Map<number, { base?: string; declinaison?: string }>(), noms = new Map<string, string>();
  for (const g of c.grimoire.values()) for (const p of g.paires) for (const s of [p?.base, p?.declinaison]) if (typeof s?.nom === 'string') noms.set(s.nom.toLowerCase(), s.id);
  for (const e of c.famille.values()) if (e.sain) {
    const { id, donjon, sort: s } = e.def, l = e.lieu, quoi = s.declinaisonDe ? 'declinaison' : 'base';
    if (s.id !== id) r.faute('id', champ(l, 'sort.id'), `« ${s.id} » n'est pas le sort de la recette « ${id} »`, 'Donne-leur le même identifiant.');
    for (const p of verifierSort(s, 'famille')) r.signaler(p.gravite, 'grimoire', champ(l, `sort${p.ou ? `.${p.ou}` : ''}`), p.message, p.correction);
    const nom = String(s.nom).toLowerCase(), autre = noms.get(nom);
    if (autre) r.avertir('grimoire', champ(l, 'sort.nom'), `« ${s.nom} » est aussi le nom de ${autre}`, 'Un nom par sort.');
    noms.set(nom, id);

    const page = pages.get(s.emplacement!) ?? {};
    if (page[quoi]) r.faute('grimoire', champ(l, 'sort.emplacement'), `la page ${s.emplacement} a déjà « ${page[quoi]} »`, 'Deux recettes par page : une base et sa déclinaison.');
    pages.set(s.emplacement!, { ...page, [quoi]: id });

    // Un boss, une recette ; et dès la première victoire, tout le monde peut s'en servir.
    const deja = donjons.get(donjon), d = ref(x, c.donjons, donjon, champ(l, 'donjon'), 'le donjon');
    if (deja) r.faute('grimoire', champ(l, 'donjon'), `« ${donjon} » garde déjà « ${deja} »`, 'Un donjon ne garde qu\'une recette.');
    donjons.set(donjon, id);
    const depuis = d?.sain ? fourchetteDeZone(c, d.def.zone)?.[0] ?? 1 : null;
    if (d?.sain && !(s.niveau >= depuis! && s.niveau <= d.def.niveau)) r.faute('grimoire', champ(l, 'sort.niveau'), `niveau ${s.niveau}, pour un donjon de niveau ${d.def.niveau}`, `Entre ${depuis} et ${d.def.niveau} : la recette sert dès la victoire.`);
  }
  for (const [n, p] of pages) {
    const l = c.famille.get((p.base ?? p.declinaison)!)!.lieu;
    if (!p.base || !p.declinaison) r.faute('grimoire', l, `la page ${n} n'a qu'une recette`, 'Deux recettes par page : une base et sa déclinaison.');
    else if (c.famille.get(p.declinaison)!.def.sort.declinaisonDe !== p.base) r.faute('grimoire', c.famille.get(p.declinaison)!.lieu, 'sa déclinaison ne dit pas de quel sort elle vient', `Écris "declinaisonDe": "${p.base}".`);
  }
}
