// Le programme graphique qui peint le sol d'une carte, une seule fois : pour chaque point de l'écran, il cherche ce qu'on y voit
// (dessus d'une case, flanc d'un palier, berge, vide), mélange les matières peintes, puis pose lumière et ombres.

/** Côté des grilles de données (cases −12 à 53) : pas une puissance de deux, donc ni répétition ni réduction. */
export const COTE_DONNEES = 66;
export const DECALAGE_DONNEES = 12;

export const PEINTRE = `
#pragma phaserTemplate(shaderName)
#ifdef GL_FRAGMENT_PRECISION_HIGH
precision highp float;
#else
precision mediump float;
#endif
uniform sampler2D uM0, uM1, uM2, uM3, uM4, uM5, uFlanc, uPoidsA, uPoidsB, uCases, uBruit;
// par matière : 1/période, tournée vers l'écran (1), droite (0) ou un carreau par case (−1), irrégularité du bord, grain
uniform vec4 uP0, uP1, uP2, uP3, uP4, uP5, uPF;
uniform vec3 uT0, uT1, uT2, uT3, uT4, uT5, uTF, uTeinte;
uniform vec2 uOrigine, uTaille;
uniform vec4 uBornes;     // u min, u max, v min, v max du terrain, en cases
uniform float uHaut, uBas, uPalier, uEauDouce, uRugueux, uDedans;
varying vec2 outTexCoord;
const float N = ${COTE_DONNEES}.0;
const float DEC = ${DECALAGE_DONNEES}.0;
const vec3 LUM = vec3(.30, .59, .11);
const float PAS = .25;
const float BIAIS = -.9;

vec2 versCase(vec2 p) { return vec2(p.y / 16. + p.x / 32., p.y / 16. - p.x / 32.) * .5; }
vec4 donnees(vec2 c) { vec2 i = floor(c + .5) + DEC + .5; return texture2D(uCases, vec2(i.x, N - i.y) / N); }
vec3 poids(sampler2D s, vec2 c) { vec2 i = c + 1. + DEC; return texture2D(s, vec2(i.x, N - i.y) / N).rgb; }
vec3 bruit(vec2 c, float e) { return texture2D(uBruit, c / e).rgb; }

// Part d'eau en un point : une berge en pente douce, ou bien (canaux, falaises) le bord des cases.
float partEau(vec2 c) {
  vec3 b = bruit(c, 5.3), p = poids(uPoidsB, c);
  if (uEauDouce > .5 && p.b < .5) return smoothstep(.43, .57, p.g + (b.z - .5) * .35);
  return step(2.5, floor(donnees(c + (b.xy - .5) * uRugueux).r * 4.25 + .5));
}
// Hauteur du terrain, en paliers. dur : planches et autres sols à bord net.
float hauteur(vec2 c, out float dur) {
  vec3 b = bruit(c, 5.3);
  vec4 k = donnees(c + (b.xy - .5) * uRugueux), brut = donnees(c);
  dur = step(.5, brut.b);
  if (dur > .5) k = brut;
  float t = floor(k.r * 4.25 + .5), r = floor(k.g * 4.25 + .5);
  if (t < .5) return uBas;
  if (dur > .5) return r;
  return r - .55 * partEau(c);
}
float hauteur(vec2 c) { float d; return hauteur(c, d); }

float hasard(vec2 c) { return fract(sin(dot(c, vec2(12.9898, 78.233))) * 43758.5453); }
vec3 texturer(sampler2D s, vec2 c, vec4 p, float n) {
  float tourne = max(p.y, 0.);
  vec2 g = mix(c, vec2(c.x - c.y, c.x + c.y) * .7071, tourne) * p.x;
  vec3 a = texture2D(s, g, BIAIS).rgb;
  if (p.y < .5) return p.y < -.5 ? a * (.91 + .17 * hasard(floor(c + .5))) : a;
  vec2 g2 = vec2(.8 * g.x - .6 * g.y, .6 * g.x + .8 * g.y) * .81 + .37;
  vec3 b = texture2D(s, g2, BIAIS).rgb;
  return mix(a, b, smoothstep(.42, .58, n));
}
void couvrir(inout vec3 col, inout float lum, sampler2D s, vec2 c, vec4 p, vec3 teinte, float w, float n, float n2) {
  vec3 m = texturer(s, c, p, n) * teinte;
  float l = dot(m, LUM), a = w + (n2 - .5) * p.z * .9 * step(.004, w) + (l - lum) * p.w * .7 * step(.004, w);
  float net = smoothstep(.43, .57, a);
  col *= 1. - .34 * smoothstep(.12, .46, a) * (1. - net) * step(.004, w);   // la matière du dessus a une épaisseur : elle ourle d'ombre celle du dessous
  col = mix(col, m, net);
  lum = mix(lum, l, net);
}
vec3 matieres(vec2 c, float dur, vec3 b) {
  float n = bruit(c, 9.).r, n2 = mix(b.g, bruit(c + 7., 1.7).b, .45);
  vec3 col = texturer(uM0, c, uP0, n) * uT0;
  float lum = dot(col, LUM);
  vec3 wa = poids(uPoidsA, c), wb = poids(uPoidsB, c);
  couvrir(col, lum, uM1, c, uP1, uT1, wa.r, n, n2);
  couvrir(col, lum, uM2, c, uP2, uT2, wa.g, n, n2);
  couvrir(col, lum, uM3, c, uP3, uT3, wa.b, n, 1. - n2);
  // L'eau suit exactement la berge que hauteur() creuse ; juste avant elle, le sol est mouillé
  if (uEauDouce > .5) col *= 1. - .26 * smoothstep(.16, .44, wb.g + (bruit(c, 5.3).z - .5) * .35) * (1. - wb.b);
  col = mix(col, texturer(uM4, c, uP4, n) * uT4, partEau(c));
  vec3 d = texturer(uM5, c, uP5, n) * uT5;
  return mix(col, d, dur);
}

void main(void) {
  vec2 P = uOrigine + vec2(outTexCoord.x, 1. - outTexCoord.y) * uTaille;
  // On descend le long du regard, du plus haut (le plus près de l'œil) au plus bas.
  float h = uHaut, H = uHaut, dur = 0., touche = 0.;
  vec2 c = versCase(P);
  for (int i = 0; i < 44; i++) {
    if (h < uBas - .01) break;
    c = versCase(P + vec2(0., h * uPalier));
    H = hauteur(c, dur);
    if (H >= h - .002) { touche = 1.; break; }
    h -= PAS;
  }
  vec3 col; float alpha = 1.;
  if (H <= uBas + .01) touche = 0.;
  // Point exact : le dessus à la hauteur H, ou un flanc entre h et h + PAS
  vec2 cd = versCase(P + vec2(0., H * uPalier));
  float dur2, Hd = hauteur(cd, dur2);
  bool dessus = h > uHaut - .01 || (abs(Hd - H) < .04 && H < h + PAS + .03);
  if (!dessus) {
    float bas = h, haut = h + PAS;
    for (int i = 0; i < 6; i++) {
      float m = (bas + haut) * .5, x;
      if (hauteur(versCase(P + vec2(0., m * uPalier)), x) >= m) bas = m; else haut = m;
    }
    h = bas; c = versCase(P + vec2(0., h * uPalier)); H = hauteur(c, dur);
    dessus = uEauDouce > .5 && H - h < .14 && dur < .5;   // une berge descend en pente douce : ce n'est pas un mur
  } else { c = cd; H = Hd; h = H; dur = dur2; }

  vec3 b = bruit(c, 3.1);
  vec3 sol = matieres(c, dur, b);
  // Le flanc : roche ou terre, éclairé à gauche, sombre à droite, avec une frange de la matière du dessus
  vec2 f = c - floor(c + .5);
  float droite = step(f.y, f.x);
  vec2 cf = vec2(mix(c.x, c.y, droite) + droite * .5, -h * .42);
  vec3 flanc = texture2D(uFlanc, cf * uPF.x, BIAIS).rgb * uTF;
  flanc = mix(flanc, texture2D(uFlanc, cf * uPF.x * 1.9 + .3, BIAIS).rgb * uTF, .35);
  float profond = H - h;
  flanc *= mix(1.02, .62, droite) * (1. - .34 * smoothstep(0., 1.6, profond)) * (.86 + .28 * b.b);
  float frange = smoothstep(.04, -.04, profond - .16 - .42 * bruit(vec2(cf.x * 3., 2.), 3.).g);
  flanc = mix(flanc, sol * mix(.86, .62, droite), frange * (1. - dur));
  flanc = mix(flanc, sol * mix(.62, .42, droite), dur);

  // L'eau peinte : claire au bord, profonde au large, écume à la rive
  vec3 onde = poids(uPoidsB, c);
  float w = uEauDouce > .5 ? onde.g + (bruit(c, 5.3).z - .5) * .35 : 0.;
  float mouille = partEau(c) * (1. - dur);
  float large = uEauDouce > .5 ? smoothstep(.5, 1.05, w) : .7;
  vec3 eau = mix(sol * 1.30 + .05, sol * .84, large);
  float ecume = smoothstep(.045, .0, abs(w - .555 - .03 * b.r)) * uEauDouce * (1. - onde.b);
  eau = mix(eau, vec3(.96, .98, .97), ecume * .75);
  sol = mix(sol, eau, mouille);

  // Lumière sur le dessus : arête claire au bord d'un à-pic, pied d'un mur assombri, ombre portée vers la droite
  float devant = min(hauteur(c + vec2(.07, .0)), hauteur(c + vec2(.0, .07)));
  float arete = step(.6, H - devant) * (1. - mouille);
  float pied = 0.;
  pied += step(.3, hauteur(c - vec2(.10, .0)) - H) * .5 + step(.3, hauteur(c - vec2(.0, .10)) - H) * .5;
  pied += step(.3, hauteur(c - vec2(.24, .0)) - H) * .3 + step(.3, hauteur(c - vec2(.0, .24)) - H) * .3;
  float ombre = 0.;
  for (int i = 1; i <= 6; i++) { float t = float(i) * .16; ombre += step(t * 1.15 + .08, hauteur(c - vec2(t, .12 * t)) - H); }
  sol *= (1. - .26 * clamp(pied, 0., 1.)) * (1. - .30 * smoothstep(0., 3., ombre));
  sol = mix(sol, sol * 1.22 + .03, arete * .8);

  col = dessus ? sol : flanc;
  // Grandes nappes de lumière tiède et froide : jamais deux coins de la même couleur
  float g1 = bruit(c + 3., 31.).r, g2 = bruit(c - 5., 17.).g;
  col *= mix(vec3(.92, .97, 1.04), vec3(1.08, 1.03, .92), smoothstep(.3, .7, g1)) * (.89 + .22 * smoothstep(.25, .75, g2));
  col *= uTeinte;
  // Le vide avale ce qui s'enfonce
  float brume = 1. - touche;
  if (uBas < -1.) brume = max(brume, smoothstep(-.4, uBas + .8, h));
  // Au-delà du terrain, tout se perd dans la couleur du fond
  vec2 uv = vec2(c.x - c.y, c.x + c.y);
  float dehors = max(max(uBornes.x - .5 - uv.x, uv.x - uBornes.y - .5), max(uBornes.z - .5 - uv.y, uv.y - uBornes.w - .5));
  brume = max(brume, smoothstep(uDedans, 5.2, dehors + (b.r - .5) * 1.6));
  alpha = 1. - brume;
  gl_FragColor = vec4(clamp(col, 0., 1.) * alpha, alpha);
}
`;
