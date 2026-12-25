/**
 * Ce que montre chaque plat des pays, puis chaque clé de donjon : « forme couleur couleur », comme une icône de fiche.
 * Pour un plat, la première couleur est ce qui se mange (la croûte, la soupe, la confiture), la seconde ce qui le porte (le bol, l'assiette, un ruban, un manche).
 * Les dessins viennent d'outils/art/composes/_plats.py et _cles.py. Ce qui n'est pas ici reçoit le dessin de son genre, aux couleurs de son pays ; l'« icone » écrite dans une
 * fiche passe avant tout.
 */
export const DESSINS: Readonly<Record<string, string>> = {
  // Astrelier
  'pain-d-essai': 'pain-rond #D9A24A',
  'soupe-con-de-lait': 'creme-bol #FBF5E6 #D9A441',
  'croute-celeste': 'tourte #DDA648',
  // Grand-Étal
  'petit-pain-presse': 'pain-rond #CF8D3E',
  'soupe-a-l-oseille': 'soupe-veloute #7F9E3C #E8D3A8',
  'tourte-aux-potins': 'tourte #C47A34',
  'tarte-que-jamais': 'tarte #E9B44C #A65A2E',
  // Prés-Salés
  'pain-beche': 'brioche #D08A3C #F4F1EA',
  'veloute-de-trefle-a-quatre-louches': 'soupe-veloute #5E9A3A #EFE6D2',
  'palourdes-aux-aguets': 'coquillages-plat #C8963C #4A7AA0',
  // Faubourguignons
  'pain-pon': 'tartine #D3372B',
  'soupe-a-l-opinion': 'soupe-gratinee #9A5A24 #7A4A2E',
  'pot-au-feu-rouge': 'marmite #D9923E #CF3428',
  // Pointe-de-Brie
  'pain-perdu-en-mer': 'tartine #E08A2E',
  'bouillabaisse-maree': 'soupe-poisson #DE6E2C #3C78A0',
  'filet-de-sole-itude': 'poisson-plat #F08A3C #E8B27A',
  // Sables-d'Olonne
  'sand-wich': 'sandwich #C98A46 #E8C05A',
  'harira-bien-qui-rira-le-dernier': 'soupe-epicee #C8502E #2F7F92',
  'couscous-toujours': 'couscous #B4422A #2F7F92',
  // Causses-Croûtes
  'talon-d-achille': 'quignon #C9873C',
  'soupe-de-pierre': 'soupe-caillou #CF7A34 #8F9C5C',
  'tripoux-de-memoire': 'cocotte #B45A2E #A8573A',
  // Hauts-de-Cuisse
  'mouillette-de-secours': 'mouillettes #E48A32 #C8402E',
  'coup-de-pot-au-feu': 'marmite #E0A24A #5F7A52',
  'omelette-sans-casser-d-oeufs': 'omelette #D8402E #7A4A2E',
  // Forêt-Noire
  'pain-aux-abois': 'miche #8A5228',
  'creme-de-nuit': 'creme-bol #F4EADF #3A3260',
  'civet-c-etait-a-refaire': 'cocotte #7A2A2E #2E5A48',
  // Lac-Tose
  'pain-au-lait-che-vitrine': 'pain-au-lait #DE9A3E #3C78B0',
  'soupe-au-lait': 'creme-bol #FFFBF0 #4A88C0',
  'riz-bien-qui-rira-le-dernier': 'riz #D8602E #E2B640',
  // Monts-d'Or
  'croute-que-croute': 'quignon #B5762E',
  'veloute-tout-terrain': 'soupe-veloute #E0A83C #6A7040',
  'tartifluette': 'gratin #F0BC48 #6A5240',
  // Gorges-du-Lardon
  'pain-de-mie-di-pile': 'pain-de-mie #C98638',
  'soupe-a-l-echo': 'soupe-bol #8FA048 #F3DFC6',
  'petit-sale-aux-lentilles-de-vue': 'cocotte #8A7438 #4A5A80',
  // Grande Savarine
  'pain-tade': 'pain-graines #A8682E',
  'soupe-de-fruits-defendus': 'soupe-fruits #C62E48 #F0DDB8',
  'poulet-yassa-va': 'volaille #E8B23A #2F8A6A',
  // Marais-Chou
  'pain-perdu-de-vue': 'tartine #D9A23A',
  'soupe-de-poireau-en-retard': 'soupe-veloute #A9BE62 #6A5A86',
  'petits-farcis-et-attrapes': 'legumes-farcis #D8402E #46707E',
  // Purenees
  'pain-d-altitude': 'couronne #D29A4A',
  'garbure-a-cuillere-debout': 'marmite #B98A3E #A84632',
  'gratin-du-premier-de-cordee': 'gratin #F0BC48 #B6322C',
  // Nationale Sept-Épices
  'pain-d-epices-de-secours': 'pain-roue #9A5A2A',
  'potage-prioritaire': 'soupe-epicee #E2912E #F0E6CE',
  'chili-con-caravane': 'marmite #B4302A #DDA43A',
  // Îles Flottantes
  'pain-sulaire': 'pain-ile #CB8A3C #5FA8C8',
  'potage-au-long-cours': 'soupiere #CF7A2A #4E86B0',
  'brandade-de-pirates': 'gratin #F0BC48 #35425E',
  // Abyscuits
  'pain-d-abysses': 'pain-epice #7E4726',
  'soupe-de-grand-fond': 'soupe-poisson #4B8BA4 #35425E',
  'plat-de-raie-sistance': 'poisson-plat #D8A25C #3E7F8E',
  // Bayou-Baisse
  'pan-bagnard': 'pain-fourre #D8402E',
  'soupe-a-la-grimace': 'soupe-epicee #A8321E #5E8040',
  'jambala-y-a-plus': 'riz #C23A26 #4C7A46',
  // Steppe Tartare
  'toast-bien-portant': 'tartine #E8B02E',
  'soupe-hunnique': 'marmite #D89A34 #5A5352',
  'steak-ou-double': 'steak #96482E #C98A3A',
  // Mont-Saint-Miche
  'miche-temps': 'miche #C58A3F',
  'soupe-ir-de-bronze': 'soupiere #C58A3F #A8743A',
  'croque-moine': 'croque #E08A80 #8A6A4A',
  // Mer de Crème anglaise
  'pain-de-mie-lord': 'triangles #E89A8E #8FB6C8',
  'velou-the': 'soupe-tasse #A8622E #D9C6E0',
  'cocktail-de-cremevettes': 'coupe-crevettes #F08A72 #B9D6E0',
  'filet-a-l-anglaise': 'poisson-plat #D9A24A #B4322A',
  // Caves de Roquefort-Knox
  'quignon-de-resistance': 'quignon #94602E',
  'soupe-con-de-bleu': 'creme-bol #DDE6E4 #5E84A8',
  'fondue-de-pension': 'fondue #3C78B0 #C23A2A',
  // Patacombes
  'pain-eperdu': 'tartine #B02C50',
  'soupe-terraine': 'soupiere #A87A3A #9A5A48',
  'gratin-tamarre': 'gratin #F0BC48 #7C9A5C',
  // Côte-de-Bœuf
  'pain-de-mer': 'miche #DDB676',
  'pot-au-feu-de-detresse': 'marmite #D08A42 #E2603A',
  'pave-dans-la-mer': 'steak #8E4A34 #5A9AB8',
  // Friches Cassées
  'pain-toufle': 'pantoufle #C98A44 #F6E8C8',
  'veloute-de-feu-vert': 'soupe-veloute #58AE46 #5C5E66',
  'radis-moi-tout': 'legumes-farcis #D23A62 #E8DCC4',
  // Massif Centrale
  'pain-au-chat-colat': 'pain-chocolat #D08A3A',
  'soupe-ape-de-securite': 'marmite #DB9436 #A9ACA8',
  'poule-au-pot-d-echappement': 'volaille #D9602E #8A8E94',
  // Grand Fournil
  'pain-tagruel': 'pain-geant #C5803A #A8432E',
  'soupe-de-midi-a-quatorze-heures': 'soupe-gratinee #C87A2E #3E5A78',
  'daube-du-premier-jour': 'cocotte #8A3A22 #D98A2E',
  // Les clés des donjons, prises au pied de la lettre
  'cle-antimite': 'cle-antimite #E2A93A',
  'cle-des-songes': 'cle-des-songes #EFC04A #4A5FA0',
  'passe-courant': 'passe-courant #EBB24A #3F4450',
  'cle-de-huit': 'cle-de-huit #D98A3A',
  'cle-a-sardines': 'cle-a-sardines #2FA59A',
  'cle-de-croute': 'cle-croute #D9923E',
  'cle-de-cuisse': 'cle-de-cuisse #CB8232',
  'pied-de-biche': 'pied-de-biche #B5702E',
  'paille-partout': 'paille-partout #3F8DB8',
  'cle-de-saint-frusquin': 'cle-de-saint-frusquin #DDA83A #3D5DA8',
  'cle-de-sous-sol': 'cle-de-sous-sol #7F9A44',
  'cle-d-impulsion': 'cle-d-impulsion #3FA67A',
  'cle-des-champs': 'cle-des-champs #9A6AC0',
  'cle-mentine-givree': 'cle-mentine #EE8A2C',
  'cle-a-mollets': 'cle-a-mollets #D2432E #9AA3AA',
  'cleramel': 'cleramel #CB7A26',
  'cle-de-douze': 'cle-de-douze #7FAFB8 #1E3A4A',
  'cle-de-bras': 'cle-de-bras #6FA050 #8A8F96',
  'mot-cle': 'mot-cle #E0A020',
  'cle-de-sole': 'cle-de-sole #A08E6A #6B94A0',
  'cle-sous-la-porte': 'cle-sous-la-porte #E0A83A #7A8088',
  'cle-psydre': 'cle-psydre #4FB3C0 #9A6A3A',
  'cle-a-corned-beef': 'cle-a-corned-beef #C23A2E #8A949C',
  'cle-en-kit': 'cle-en-kit #D9A441',
  'rat-cle': 'rat-cle #8C8680',
  'cle-a-remonter-le-temps': 'cle-a-remonter #D9A23A #7A3E2A',
  'cle-de-contact': 'cle-de-contact #E04A2E #F2B23A'
};
