// Les cases habillées : une seule passe peint tout ce qui recouvre le sol (nappes, zones, dangers des boss), quel que soit leur nombre.
// Chaque case connaît ses voisines : le nuanceur en tire un contour net, un bord de matière irrégulier et une surface qui bouge.
import * as Phaser from 'phaser';
import type { Case } from '../../types/commun';
import { DEMI_H, DEMI_L } from '../constantes';
import { creerBruitSol } from '../sol/donnees-sol';
import { type Contexte, Porteur, type Rendu, type TextureGL } from './lot';

/** Les matières que sait peindre le nuanceur. */
export const GENRE = { liquide: 0, feu: 1, terre: 2, vent: 3, sucre: 4, fumee: 5, glace: 6, danger: 7, ombre: 8, lumiere: 9, plaque: 10, zone: 11, asphalte: 12, points: 13, ciel: 14, eau: 15, voile: 16 } as const;
export type Genre = keyof typeof GENRE;
/** L'habit d'une région : matière, deux couleurs, opacité, et le contour. */
export interface Habit {
  genre: Genre; vif: number; sombre: number; alpha: number; trait: number; alphaTrait: number;
  /** dents : le contour montre les crocs (danger pour les artisans) ; vacille : la lumière tremble. */
  variante?: 'dents' | 'vacille';
}
const VARIANTES = { dents: 128, vacille: 255 } as const;

// --- Le bruit : deux champs doux et des alvéoles, répétables --------------------------------------------------------------
const BRUIT = 'fx-bruit', COTE = 256, ALVEOLES = 11;
export function creerBruit(scene: Phaser.Scene): void {
  const t = scene.textures;
  if (t.exists(BRUIT)) return;
  // Rouge et vert reprennent le bruit du sol peint : la rive que l'on anime tombe exactement sur la rive peinte
  const s = creerBruitSol(), o = new Uint8Array(COTE * COTE * 4), n = ALVEOLES, pas = COTE / n, px = new Float32Array(n * n), py = new Float32Array(n * n);
  let g = 7919; const al = () => (g = (g * 16807) % 2147483647) / 2147483647;
  for (let i = 0; i < n * n; i++) { px[i] = 0.12 + 0.76 * al(); py[i] = 0.12 + 0.76 * al(); }
  for (let y = 0; y < COTE; y++) for (let x = 0; x < COTE; x++) {
    const fx = x / pas, fy = y / pas, i = Math.floor(fx), j = Math.floor(fy); let a = 9, b = 9;
    for (let v = -1; v <= 1; v++) for (let u = -1; u <= 1; u++) { const k = ((j + v + n) % n) * n + (i + u + n) % n, dx = i + u + px[k]! - fx, dy = j + v + py[k]! - fy, d = Math.sqrt(dx * dx + dy * dy); if (d < a) { b = a; a = d; } else if (d < b) b = d; }
    const q = (y * COTE + x) * 4; o[q] = s[q + 2]!; o[q + 1] = s[q]!; o[q + 2] = Math.min(255, (b - a) * 300); o[q + 3] = 255;
  }
  t.addUint8Array(BRUIT, o, COTE, COTE)?.setFilter(Phaser.Textures.FilterMode.LINEAR);
}

// --- Le nuanceur ------------------------------------------------------------------------------------------------------------
const TETE = `#pragma phaserTemplate(shaderName)
#ifdef GL_FRAGMENT_PRECISION_HIGH
precision highp float;
#else
precision mediump float;
#endif
varying vec2 vCase; varying vec4 vCoin, vCotes, vCoins, vTrait, vVif, vSombre;
`;
const SOMMETS = `${TETE}
uniform mat4 uProjectionMatrix;
attribute vec4 inPlace, inCoin, inCotes, inCoins, inTrait, inVif, inSombre;
void main() {
  gl_Position = uProjectionMatrix * vec4(inPlace.xy, 1., 1.);
  vCase = inPlace.zw; vCoin = inCoin; vCotes = inCotes; vCoins = inCoins; vTrait = inTrait; vVif = inVif; vSombre = inSombre;
}`;
const POINTS = `${TETE}
uniform sampler2D uMainSampler[1];
uniform float uTemps;
uniform float uPixel;   // un point d'écran, en parts de case
vec3 vif, sombre, clair; float t, creux;
const vec3 BLANC = vec3(1.);
const vec2 JOUR = vec2(.075, .03);   // vers la lumière : en haut à gauche de l'écran

vec3 N(vec2 p) { return texture2D(uMainSampler[0], p).rgb; }

// Distance au bord de la région, en cases ; R arrondit les coins sortants.
float bord(vec2 l, float R) {
  vec2 m = 1. - l, e = vec2(min(vCotes.w > .5 ? l.x : 9., vCotes.y > .5 ? m.x : 9.), min(vCotes.x > .5 ? l.y : 9., vCotes.z > .5 ? m.y : 9.));
  float d = R - length(max(R - e, 0.));
  if (vCoins.x > .5) d = min(d, length(vec2(m.x, l.y)));
  if (vCoins.y > .5) d = min(d, length(m));
  if (vCoins.z > .5) d = min(d, length(vec2(l.x, m.y)));
  if (vCoins.w > .5) d = min(d, length(l));
  return d;
}
float rive(vec2 l, vec2 c, float e, float ampleur) { return bord(l, .38) - .012 - creux - ampleur * N(c / e + t * vec2(.006, .004)).r; }

vec4 liquide(vec2 l, vec2 c) {
  float d = rive(l, c, 4.1, .17), a = smoothstep(0., .03 + uPixel, d);
  float pente = smoothstep(0., .15, d) - smoothstep(0., .15, rive(l - JOUR, c - JOUR, 4.1, .17));
  float r = abs(N(c / 2.7 + t * vec2(.020, -.013)).r - N(c / 3.1 - t * vec2(.015, .019)).g), ride = smoothstep(.09, 0., r), fond = smoothstep(.02, .42, d);
  vec3 col = mix(mix(vif, BLANC, .16), mix(sombre, vif, .38), fond);
  col = mix(col, clair, ride * (.30 + .35 * fond));
  col = mix(col, BLANC, smoothstep(0., .02, d) * smoothstep(.075, .03, d) * .55);
  col = mix(col, pente > 0. ? BLANC : sombre * .6, min(1., abs(pente) * 1.1));
  return vec4(col * a, a) * .88;
}
vec4 feu(vec2 l, vec2 c) {
  vec3 n = N(c / 4.6 + t * vec2(.003, .002));
  float d = rive(l, c, 3.3, .15), a = smoothstep(0., .04 + uPixel, d), souffle = N(c / 3.4 - t * vec2(.030, .022)).g;
  float fente = 1. - smoothstep(.03, .30, n.b), chaud = fente * (.30 + .95 * smoothstep(.3, .72, souffle)), croute = smoothstep(.1, .8, n.b);
  vec3 col = mix(sombre, vif * .62, croute * .35 + .3 * souffle);
  col = mix(col, vif, min(1., chaud));
  col += clair * chaud * chaud * .5;
  float lis = (1. - smoothstep(0., .17, d)) * (.62 + .38 * sin(t * 5. + souffle * 14.));
  col = mix(col, mix(vif, vec3(1., .9, .52), lis), lis * .9);
  return vec4(col * a, a) * .92;
}
vec4 terre(vec2 l, vec2 c) {
  float k = .5 + .5 * sin(t * .45 + 5. * N(c / 9.).r);
  vec3 p = N(c / 1.9), q = N((c - JOUR) / 1.9);
  float h = mix(p.r, p.g, k), d = rive(l, c, 3.1, .18), a = smoothstep(0., .03 + uPixel, d);
  float pente = (smoothstep(0., .17, d) - smoothstep(0., .17, rive(l - JOUR, c - JOUR, 3.1, .18))) * .8 + (h - mix(q.r, q.g, k)) * 2.1;
  vec3 col = mix(sombre, vif, .34 + .62 * h);
  col = mix(col, sombre * .7, (1. - smoothstep(.0, .12, N(c / 3.7).b)) * .45);
  col = mix(col, pente > 0. ? clair : sombre * .5, min(1., abs(pente) * .85));
  return vec4(col * a, a) * .93;
}
vec4 vent(vec2 l, vec2 c) {
  vec3 n = N(c / 6.3 + t * vec2(.012, -.008));
  vec2 f = (n.rg - .5) * 1.5;
  float s = N((c + f * 1.1) / 3.7 + t * vec2(.055, -.022)).g, s2 = N(vec2(c.x + c.y, (c.x - c.y) * 1.9) / 7. + f * .3 + vec2(t * .05, 0.)).r;
  float volute = smoothstep(.40, .74, s * .55 + s2 * .5), a = smoothstep(-.02, .26, bord(l, .5) - creux - .1 * n.g) * (.32 + .60 * volute);
  return vec4(mix(mix(sombre, vif, .62), BLANC, volute * .85) * a, a);
}
vec4 fumee(vec2 l, vec2 c) {
  vec3 n = N(c / 7.1 + t * vec2(.010, .007));
  vec2 f = c + (n.rg - .5) * 1.7;
  vec2 va = t * vec2(.028, -.016);
  float h = N(f / 3.3 + va).r * .62 + N(f / 1.7 - va).g * .38, h2 = N((f - JOUR * 1.6) / 3.3 + va).r * .62 + N((f - JOUR * 1.6) / 1.7 - va).g * .38;
  float a = smoothstep(-.02, .28, bord(l, .5) - creux - .12 * n.g) * (.40 + .52 * smoothstep(.3, .62, h)), pente = (h - h2) * 3.2;
  vec3 col = mix(sombre, vif, .5 + .5 * smoothstep(.25, .7, h));
  col = mix(col, pente > 0. ? BLANC : sombre, min(1., abs(pente)));
  return vec4(col * a, a);
}
vec4 sucre(vec2 l, vec2 c) {
  vec3 n = N(c / 4.4);
  float d = rive(l, c, 3.7, .14), a = smoothstep(0., .03 + uPixel, d), pente = smoothstep(0., .13, d) - smoothstep(0., .13, rive(l - JOUR, c - JOUR, 3.7, .14));
  float joint = 1. - smoothstep(.02, .11, n.b), pas = floor(t * 9.), al = fract(sin(pas * 12.9898) * 437.585);
  vec3 col = mix(mix(sombre, vif, .55), vif, smoothstep(.25, .75, n.r));
  col = mix(col, clair, joint * .5);
  col = mix(col, pente > 0. ? BLANC : sombre, min(1., abs(pente)));
  float arc = smoothstep(.034, .004, abs(N(c / 3.1 + vec2(al, fract(al * 7.3))).r - .5)) * smoothstep(.42, .58, N(c / 5. + al * 3.).g);
  return vec4(mix(col, BLANC, arc) * a, a) * (.80 + .2 * arc);
}
vec4 glace(vec2 l, vec2 c) {
  vec3 n = N(c / 5.6);
  float d = rive(l, c, 2.9, .10), a = smoothstep(0., .02 + uPixel, d);
  float f = 1. - smoothstep(.0, .05, n.b), o = 1. - smoothstep(.0, .09, N((c - vec2(.05, .02)) / 5.6).b);
  vec3 col = mix(vif, BLANC, .18 + .5 * smoothstep(.3, .75, n.r));
  col = mix(col, sombre, o * .42); col = mix(col, BLANC, f * .9);
  col = mix(col, BLANC, (1. - smoothstep(0., .2, d)) * .75);
  float bande = smoothstep(.86, 1., sin((c.x * 1.3 + c.y * .5) * 1.7 - t * .8)) * (.4 + .6 * n.g);
  return vec4(mix(col, BLANC, bande * .7) * a, a) * .84;
}
vec4 danger(vec2 l, vec2 c) {
  float h = abs(fract(c.y * 3. - t * .3) - .5) * 2., raie = smoothstep(.46, .46 + uPixel * 7., h), bat = .74 + .26 * sin(t * 4.2);
  float a = (.30 + .42 * raie) * bat * smoothstep(0., .05, bord(l, .1) - creux);
  return vec4(mix(sombre, vif, .35 + .6 * raie) * a, a);
}
vec4 ombre(vec2 l, vec2 c) {
  float a = smoothstep(0., .34, bord(l, .5) - creux - .14 * N(c / 3.3 + t * vec2(.004, .002)).r) * .56;
  return vec4(mix(sombre, vif, .25 * N(c / 4. - t * .006).g) * a, a);
}
vec4 lumiere(vec2 l, vec2 c) {
  // Une flaque de soleil : pleine au milieu, des rais plus clairs qui glissent, rien de sombre
  float a = smoothstep(-.02, .3, bord(l, .5) - creux), v = .94 + .06 * sin(t * 1.7 + c.x), u = (c.x - c.y) * .5;
  if (vSombre.a > .8) v = .35 + .5 * step(.38, N(vec2(floor(t * 11.) * .137, .31)).g) + .15 * sin(t * 9.);
  float rais = smoothstep(.35, .65, N(vec2(u / 2.1 + t * .008, .37)).r) * .6 + smoothstep(.4, .62, N(vec2(u / .9 - t * .011, .71)).g) * .4;
  return vec4(mix(vif, BLANC, .25 * rais) * a * v * (.30 + .30 * rais), a * .10 * v);
}
vec4 plaque(vec2 l, vec2 c) {
  float e = bord(l, .07), a = smoothstep(.05, .05 + uPixel * 1.5, e - creux), brosse = N(vec2(c.x * 1.7, c.y * .16)).g, r = .39;
  vec3 col = mix(sombre, vif, .35 + .55 * brosse);
  vec2 q = min(l, 1. - l);
  col = mix(col, l.x + l.y < 1. ? clair : sombre, (1. - smoothstep(.09, .12, min(q.x, q.y))) * .55);
  vec2 k = abs(l - .5) - .33; float v = length(k), rivet = 1. - smoothstep(.05, .05 + uPixel * 2., v);
  col = mix(col, sombre * .5, (1. - smoothstep(.05, .1, length(k - vec2(.012)))) * .8); col = mix(col, mix(vif, BLANC, .15 + .7 * smoothstep(.05, .0, length(k * sign(l - .5) + .016))), rivet);
  col += clair * smoothstep(.9, 1., sin((c.x + c.y) * 1.1 - t * .9)) * .35;
  return vec4(col * a, a) * .96;
}
vec4 zone(vec2 l, vec2 c) {
  float h = abs(fract((c.x + c.y) * 2.5) - .5) * 2., a = (.13 + .10 * smoothstep(.6, .75, h)) * smoothstep(0., .04, bord(l, .1) - creux);
  return vec4(vif * a, a);
}
vec4 asphalte(vec2 l, vec2 c) {
  float a = smoothstep(.0, .03, bord(l, .12) - .02 - creux) * .86, g = N(c * .8).g, x = min(l.x, 1. - l.x), ligne = (1. - smoothstep(.055, .055 + uPixel * 1.5, x)) * smoothstep(.07, .1, min(l.y, 1. - l.y)) * smoothstep(.2, .45, N(c * .5 + .3).r + .1);
  return vec4(mix(mix(sombre, vif, .2 + .5 * g), vec3(.96, .95, .9), ligne * .9) * a, a);
}
vec4 points(vec2 l, vec2 c) {
  vec2 q = fract(l * 3.) - .5;
  float a = (.18 + .5 * (1. - smoothstep(.17, .17 + uPixel * 4., length(q))) * (.72 + .28 * sin(t * 2.2 - (c.x + c.y) * 1.2))) * smoothstep(0., .04, bord(l, .1) - creux);
  return vec4(vif * a, a);
}

// La lumière du moment, posée sur toute la carte : vif au soleil, sombre à l'ombre des nuages. vTrait : contraste, rais du soir, nuages dans le ciel.
vec4 ciel(vec2 c) {
  vec2 d = c / 41. + t * vec2(.0052, -.0021);
  float h = N(d).r * .60 + N(d * 2.3 + .37).g * .27 + N(d * 5.3 + .11).r * .13, o = smoothstep(.36, .64, h + (vTrait.b - .5) * .7);
  vec3 col = mix(vif, sombre, o * vTrait.r);
  float u = c.x * .34 - c.y * .94, r = smoothstep(.50, .74, N(vec2(u / 15. + t * .0006, .21)).r * .72 + N(vec2(u / 5.1, .67)).g * .28);
  col += vec3(.13, .075, .02) * r * vTrait.g * (1. - .6 * o);
  return vec4(col + (fract(sin(dot(gl_FragCoord.xy, vec2(12.9898, 78.233))) * 43758.5453) - .5) / 255., 1.);
}
float coins(vec4 w, vec2 l) { return mix(mix(w.x, w.y, l.x), mix(w.z, w.w, l.x), l.y); }
// Un trait de lumière par carreau, couché sur l'écran : il s'allume, glisse, s'éteint.
float reflets(vec2 e, vec2 k, float vite) {
  vec2 g = e * k; float rang = floor(g.y), sens = mod(rang, 2.) * 2. - 1.;
  g.x += rang * .37 + t * vite * sens;
  vec2 i = vec2(floor(g.x), rang), h = N(i * vec2(.1371, .2113) + .5).rg * 1.6 - .3, f = fract(g) - .5 - vec2((h.x - .5) * .36, (h.y - .5) * .5);
  float vie = max(0., sin(t * (.55 + .5 * h.y) + (i.x * 2.4 + i.y * 1.7 + h.x * 6.))); vie *= vie;
  return smoothstep(1., .35, length(vec2(f.x / (.10 + .24 * vie), f.y / .15))) * vie;
}
// L'eau qui bouge, par-dessus l'eau peinte. vCoins, vTrait : part d'eau aux quatre coins de la case, ici et un peu plus bas (la berge de devant cache l'eau).
vec4 eau(vec2 l, vec2 c) {
  float w, w2; vec3 o = vCotes.xyz;   // o : jusqu'où les trois cases de devant (à droite, à gauche, en bas) cachent l'eau : un ponton, une falaise
  if (vSombre.a > .5) { w = .5 + bord(l, .3); w2 = .5 + bord(l + .24, .3); o = vTrait.xyz; }
  else { w = coins(vCoins, l) + (N(c / 5.3).r - .5) * .35; w2 = coins(vTrait, l) + (N((c + .24) / 5.3).r - .5) * .35; }
  float s = min(w, w2), dedans = smoothstep(.50, .60, s), large = smoothstep(.55, 1., w);
  if (dedans < .004) return vec4(0.);
  // Ce qui se dresse devant couvre son dessus et ses deux flancs. Un cheveu au-dessus de 1 : sur l'arête commune à deux cases d'eau, rien n'est caché
  dedans *= 1. - max(max(step(1.002, l.x + o.x) * step(l.y, l.x), step(1.002, l.y + o.y) * step(l.x, l.y)), step(1.002, l.x + o.z) * step(1.002, l.y + o.z));
  vec3 n = N(c / 9.7 - t * vec2(.006, .009));
  vec2 v = N(c / 6.3 + t * vec2(.013, .009)).rg - .5, e = vec2(c.x - c.y, c.x + c.y) + v * vec2(.6, 1.1);
  // La surface respire : un filet de lumière, large et doux, qui n'est jamais partout à la fois
  float filet = smoothstep(.36, .04, .5 * (N(c / 7.4 + v * .22 + t * vec2(.009, -.005)).b + N(c / 6.1 - v * .22 - t * vec2(.007, .010)).b)) * smoothstep(.40, .66, n.r);
  float q = filet * (.10 + .12 * large); vec4 m = vec4(vif * q, q);
  // Des ombres longues qui passent dessous, puis les reflets
  q = smoothstep(.50, .74, N(vec2(e.x * .05 + t * .008, e.y * .17 - t * .010)).g) * .24 * large; m = m * (1. - q) + vec4(sombre * q, q);
  q = min(1., reflets(e, vec2(.44, .80), .035) * .60 + reflets(e + 3.7, vec2(.86, 1.45), .06) * .42) * (.30 + .70 * large) * (.35 + .65 * smoothstep(.34, .60, n.g)); m = m * (1. - q) + vec4(mix(vif, BLANC, .5) * q, q);
  // Le bord : une vaguelette vient du large, s'amincit, et laisse un peu d'écume
  float p = fract(t * .13 + n.g * 1.3), va = mix(.96, .60, p), trous = smoothstep(.28, .55, N(c / 1.9 + v * .1).r), vague = smoothstep(.060, .01, abs(s - va)) * sin(p * 3.14) * (.35 + .65 * trous);
  float ourlet = smoothstep(.70, .57, s + .035 * sin(t * .9 + n.r * 9.)) * smoothstep(.34, .62, N(c / 1.25 + vec2(t * .006, 0.)).g);
  q = max(vague * .42, ourlet * .60); m = m * (1. - q) + vec4(mix(vif, BLANC, .7) * q, q);
  return m * dedans;
}
// Un voile dans l'air : brume, sable, poudre. Deux nappes glissent l'une sur l'autre. vTrait : densité, bancs (0) ou traînées (1), rafales, vitesse.
vec4 voile(vec2 c) {
  vec2 e = vec2(c.x - c.y, (c.x + c.y) * .5) * .5, k = mix(vec2(.050, .118), vec2(.030, .46), vTrait.g);
  float v = vTrait.r * 4.6;
  vec2 f = vec2(N(e * k * .55 + vec2(-t * v * k.x * .7, .31)).g, N(e * k * .5 + vec2(-t * v * k.x * .5, .77)).r) - .5;
  float a = N(e * k + f * .13 + vec2(-t * v * k.x, t * .004)).r, b = N(e * k * 2.1 - f * .10 + vec2(-t * v * k.x * 2.7, -t * .006)).g, h = a * .66 + b * .34;
  float rafale = mix(1., smoothstep(.34, .62, N(vec2(e.x * .016 - t * v * .014, e.y * .02 + t * .002)).r), vTrait.b);
  float m = smoothstep(.30, .74, h) * vVif.a * rafale;
  return vec4(mix(sombre, vif, smoothstep(.36, .70, h)) * m, m);
}

void main() {
  vec2 l = vCoin.xy, c = vCase;
  float g = floor(vCoin.z * 255. + .5), plein = vCoin.w;
  vif = vVif.bgr; sombre = vSombre.bgr; clair = mix(vif, BLANC, .68); t = uTemps; creux = (1. - plein) * .62;
  if (g > 15.5) { gl_FragColor = voile(c); return; }
  if (g > 14.5) { gl_FragColor = eau(clamp(l, 0., 1.), c) * vVif.a * plein; return; }   // au bord, un point peut être lu un cheveu hors de sa case
  if (g > 13.5) { gl_FragColor = ciel(c); return; }
  vec4 m;
  if (g < .5) m = liquide(l, c); else if (g < 1.5) m = feu(l, c); else if (g < 2.5) m = terre(l, c); else if (g < 3.5) m = vent(l, c);
  else if (g < 4.5) m = sucre(l, c); else if (g < 5.5) m = fumee(l, c); else if (g < 6.5) m = glace(l, c); else if (g < 7.5) m = danger(l, c);
  else if (g < 8.5) m = ombre(l, c); else if (g < 9.5) m = lumiere(l, c); else if (g < 10.5) m = plaque(l, c); else if (g < 11.5) m = zone(l, c);
  else if (g < 12.5) m = asphalte(l, c); else m = points(l, c);
  m *= vVif.a;

  // Un trait fin entre les cases, pour les compter ; puis le contour : filet sombre dehors, ligne vive, lueur vers l'intérieur
  vec3 trait = vTrait.bgr; float force = vTrait.a * smoothstep(.1, .7, plein);
  vec2 n = 1. - l, f = vec2(min(vCotes.w > .5 ? 9. : l.x, vCotes.y > .5 ? 9. : n.x), min(vCotes.x > .5 ? 9. : l.y, vCotes.z > .5 ? 9. : n.y));
  float sep = (1. - smoothstep(.008, .008 + uPixel * 1.4, min(f.x, f.y))) * .42 * force;
  m = m * (1. - sep) + vec4(mix(trait, BLANC, .4) * sep, sep);
  float b = bord(l, .11), loin = bord(l, .5), filet = 1. - smoothstep(.026, .026 + uPixel, b), ligne = (1. - filet) * (1. - smoothstep(.074, .074 + uPixel, b)), lueur = (1. - smoothstep(.06, .26, loin)) * .38 * (1. - ligne) * (1. - filet);
  // Où l'on est le long du contour, en tournant toujours dans le même sens
  vec2 e = vec2(min(vCotes.w > .5 ? l.x : 9., vCotes.y > .5 ? n.x : 9.), min(vCotes.x > .5 ? l.y : 9., vCotes.z > .5 ? n.y : 9.));
  float s = e.y < e.x ? (vCotes.x > .5 && l.y < .5 ? c.x : -c.x) : (vCotes.y > .5 && l.x > .5 ? c.y : -c.y);
  if (g > 10.5 && g < 11.5) { float tiret = smoothstep(.14, .14 + uPixel * 3., abs(fract(s * 2.5 - t * .22) - .5)); filet *= tiret; ligne *= tiret; lueur *= .5; }
  if (abs(vSombre.a - .5) < .1) { float croc = .055 + .115 * (1. - abs(fract(s * 4.) - .5) * 2.); lueur = max(lueur, (1. - smoothstep(croc, croc + uPixel * 1.2, loin)) * (1. - ligne) * (1. - filet)); }
  float af = filet * .72 * force; m = m * (1. - af) + vec4(vec3(.04, .05, .05) * af, af);
  float al = max(ligne, lueur) * force; m = m * (1. - al) + vec4(trait * al, al);
  gl_FragColor = m;
}`;

// --- Le lot ------------------------------------------------------------------------------------------------------------------
const NOM = 'CasesOrvane', PAR_LOT = 512, OCTETS = { size: 4, type: 'UNSIGNED_BYTE', normalized: true } as const;
/** Au 256e de point : deux cases voisines donnent exactement les mêmes coins, sinon des points manquent le long de leur arête. */
const caler = (v: number): number => Math.round(v * 256 + 0.237) / 256;
class LotCases extends Phaser.Renderer.WebGL.RenderNodes.BatchHandlerQuad {
  temps = 0; pixel = 0.02;
  constructor(m: Phaser.Renderer.WebGL.RenderNodes.RenderNodeManager) {
    super(m, {
      name: NOM, instancesPerBatch: PAR_LOT, verticesPerInstance: 4, indicesPerInstance: 6, shaderName: 'CASES_ORVANE', vertexSource: SOMMETS, fragmentSource: POINTS, shaderAdditions: [],
      vertexBufferLayout: { usage: 'DYNAMIC_DRAW', layout: [{ name: 'inPlace', size: 4 }, ...['inCoin', 'inCotes', 'inCoins', 'inTrait', 'inVif', 'inSombre'].map(name => ({ name, ...OCTETS }))] }
    } as unknown as Phaser.Types.Renderer.WebGL.RenderNodes.BatchHandlerConfig);
  }
  override setupUniforms(ctx: Contexte): void { super.setupUniforms(ctx); this.programManager.setUniform('uTemps', this.temps); this.programManager.setUniform('uPixel', this.pixel); }
  /** Une case (ou un losange de `n` cases de côté) : son coin du haut, ses deux côtés à l'écran, et ce qu'elle porte. */
  poser(ctx: Contexte, tex: TextureGL, x: number, y: number, ux: number, uy: number, vx: number, vy: number, cx: number, cy: number, genrePlein: number, cotes: number, coins: number, trait: number, vif: number, sombre: number, n = 1): void {
    if (this.instanceCount === 0) this.manager.setCurrentBatchNode(this, ctx);
    this.batchTextures(tex, this.renderOptions);
    const { viewF32: f, viewU32: u } = this.vertexBufferLayout.buffer;
    let o = this.instanceCount * this.floatsPerInstance;
    for (let k = 0; k < 4; k++) {
      const a = k >> 1, b = k === 0 || k === 2 ? 1 : 0;
      f![o] = caler(x + (ux * a + vx * b) * n); f![o + 1] = caler(y + (uy * a + vy * b) * n); f![o + 2] = cx + a * n; f![o + 3] = cy + b * n;
      u![o + 4] = ((a ? 255 : 0) | (b ? 65280 : 0) | genrePlein) >>> 0; u![o + 5] = cotes; u![o + 6] = coins; u![o + 7] = trait; u![o + 8] = vif; u![o + 9] = sombre;
      o += 10;
    }
    this.instanceCount++; this.currentBatchEntry.count++;
    if (this.instanceCount === this.instancesPerBatch) this.run(ctx);
  }
}
function lotDe(r: Rendu): LotCases {
  const n = r.renderNodes;
  if (!n.hasNode(NOM)) n.addNodeConstructor(NOM, LotCases as never);
  return n.getNode(NOM) as unknown as LotCases;
}

// --- Les régions ----------------------------------------------------------------------------------------------------------------
const VOISINES: Case[] = [[0, -1], [1, 0], [0, 1], [-1, 0]], DIAGONALES: Case[] = [[1, -1], [1, 1], [-1, 1], [-1, -1]];
/** Un ensemble de cases préparé une fois : places, voisinages, et distance au centre (la matière s'étale depuis là). */
export class Region {
  readonly n: number;
  readonly place: Float32Array; readonly cotes: Uint32Array; readonly coins: Uint32Array;
  /** Plus grande distance au centre, en cases. */
  readonly portee: number;
  constructor(readonly cases: readonly Case[], centre: Case, point: (c: Case) => { x: number; y: number }) {
    const n = (this.n = cases.length), la = new Set(cases.map(c => c[1] * 4096 + c[0]));
    this.place = new Float32Array(n * 5); this.cotes = new Uint32Array(n); this.coins = new Uint32Array(n);
    const dans = (c: Case, d: Case) => la.has((c[1] + d[1]) * 4096 + c[0] + d[0]);
    let loin = 0;
    cases.forEach((c, i) => {
      const p = point(c), e = Math.hypot(c[0] - centre[0], c[1] - centre[1]);
      this.place[i * 5] = p.x; this.place[i * 5 + 1] = p.y; this.place[i * 5 + 2] = c[0]; this.place[i * 5 + 3] = c[1]; this.place[i * 5 + 4] = e; loin = Math.max(loin, e);
      let a = 0, b = 0;
      for (let k = 0; k < 4; k++) {
        if (!dans(c, VOISINES[k]!)) a |= 255 << (k * 8);
        // Un coin rentrant : la diagonale manque, mais pas les deux voisines
        const u = VOISINES[k]!, v = VOISINES[(k + 1) % 4]!;
        if (dans(c, u) && dans(c, v) && !dans(c, DIAGONALES[k]!)) b |= 255 << (k * 8);
      }
      this.cotes[i] = a; this.coins[i] = b;
    });
    this.portee = loin;
  }
}

/** Les cases où il y a de l'eau, et la part d'eau à chacun de leurs coins (ici, et un quart de case plus bas). */
export class Rive {
  readonly n: number;
  /** Par case : centre à l'écran, coordonnées, part d'opacité. */
  readonly place: Float32Array; readonly ici: Uint32Array; readonly bas: Uint32Array; readonly cotes: Uint32Array;
  constructor(l: readonly { X: number; Y: number; cx: number; cy: number; plein: number; ici: number; bas: number; cotes: number }[], readonly nette: boolean) {
    const n = (this.n = l.length); this.place = new Float32Array(n * 5); this.ici = new Uint32Array(n); this.bas = new Uint32Array(n); this.cotes = new Uint32Array(n);
    l.forEach((c, i) => { this.place.set([c.X, c.Y, c.cx, c.cy, c.plein], i * 5); this.ici[i] = c.ici; this.bas[i] = c.bas; this.cotes[i] = c.cotes; });
  }
}

/** Quatre nombres de 0 à 1 dans un entier, comme les lit le nuanceur. */
const octets = (r: number, g: number, b: number, a: number): number => (Math.round(r * 255) | Math.round(g * 255) << 8 | Math.round(b * 255) << 16 | Math.round(a * 255) << 24) >>> 0;

/** Le pinceau : il habille des régions. Un seul pour tout le jeu, valable pendant qu'un tapis se dessine. */
class Pinceau {
  private lot!: LotCases; private ctx!: Contexte; private tex!: TextureGL;
  private a = 1; private b = 0; private c = 0; private d = 1; private e = 0; private f = 0; private x0 = 0; private y0 = 0; private x1 = 0; private y1 = 0;
  ouvrir(r: Rendu, ctx: Contexte, tex: TextureGL, temps: number): this {
    const cam = ctx.camera!, m = (cam.getViewMatrix(!ctx.useCanvas) as Phaser.GameObjects.Components.TransformMatrix).matrix, v = cam.worldView;
    this.lot = lotDe(r); this.ctx = ctx; this.tex = tex; this.lot.temps = temps;
    this.a = m[0]!; this.b = m[1]!; this.c = m[2]!; this.d = m[3]!; this.e = m[4]!; this.f = m[5]!;
    this.lot.pixel = 1 / (28.6 * Math.max(0.05, Math.hypot(this.a, this.b)));
    this.x0 = v.x - DEMI_L; this.y0 = v.y - DEMI_H; this.x1 = v.x + v.width + DEMI_L; this.y1 = v.y + v.height + DEMI_H;
    return this;
  }
  /** Fait bouger l'eau d'une rive. `vif` : la couleur des reflets ; `sombre` : celle des creux. */
  eau(r: Rive, vif: number, sombre: number, alpha: number): void {
    const { a, b, c, d, e, f } = this, q = r.place, ux = a * DEMI_L + c * DEMI_H, uy = b * DEMI_L + d * DEMI_H, vx = -a * DEMI_L + c * DEMI_H, vy = -b * DEMI_L + d * DEMI_H, v = (Math.round(alpha * 255) << 24 | vif) >>> 0, s = ((r.nette ? 255 : 0) << 24 | sombre) >>> 0;
    for (let i = 0; i < r.n; i++) {
      const o = i * 5, X = q[o]!, Y = q[o + 1]!;
      if (X < this.x0 || X > this.x1 || Y < this.y0 || Y > this.y1) continue;
      const Y0 = Y - DEMI_H;
      this.lot.poser(this.ctx, this.tex, a * X + c * Y0 + e, b * X + d * Y0 + f, ux, uy, vx, vy, q[o + 2]! - 0.5, q[o + 3]! - 0.5, GENRE.eau << 16 | Math.round(q[o + 4]! * 255) << 24, r.cotes[i]!, r.ici[i]!, r.bas[i]!, v, s);
    }
  }
  /** Le losange qui contient tout un cadre du monde. */
  private couvrir(genre: number, x: number, y: number, w: number, h: number, trait: number, vif: number, sombre: number): void {
    const { a, b, c, d, e, f } = this, n = w / (DEMI_L * 2) + h / (DEMI_H * 2) + 1, X = x + w / 2, Y = y + h / 2 - n * DEMI_H, cx = Y / (DEMI_H * 2) + X / (DEMI_L * 2), cy = Y / (DEMI_H * 2) - X / (DEMI_L * 2);
    this.lot.poser(this.ctx, this.tex, a * X + c * Y + e, b * X + d * Y + f, a * DEMI_L + c * DEMI_H, b * DEMI_L + d * DEMI_H, -a * DEMI_L + c * DEMI_H, -b * DEMI_L + d * DEMI_H, cx, cy, (genre << 16 | 255 << 24) >>> 0, 0, 0, trait, vif, sombre, n);
  }
  /** Couvre un cadre de la lumière du moment (couleurs déjà divisées par deux : voir lumiere.ts). `contraste`, `rais`, `nuages` : de 0 à 1. */
  ciel(x: number, y: number, w: number, h: number, vif: number, sombre: number, contraste: number, rais: number, nuages: number): void {
    this.couvrir(GENRE.ciel, x, y, w, h, octets(contraste, rais, nuages, 1), (255 << 24 | vif) >>> 0, (255 << 24 | sombre) >>> 0);
  }
  /** Étend un voile sur toute la vue. `file` : des bancs (0) aux traînées (1) ; `rafales`, `vitesse`, `alpha` : de 0 à 1. */
  voile(vif: number, sombre: number, alpha: number, file: number, rafales: number, vitesse: number): void {
    if (alpha > 0.004) this.couvrir(GENRE.voile, this.x0, this.y0, this.x1 - this.x0, this.y1 - this.y0, octets(vitesse, file, rafales, 1), (Math.round(alpha * 255) << 24 | vif) >>> 0, (255 << 24 | sombre) >>> 0);
  }
  /** Habille une région. `etale` : où en est la matière, qui part du centre (0 : rien ; 1 : partout) ; `plein` : ce qu'il en reste quand elle s'épuise. */
  region(r: Region, h: Habit, etale: number, plein = 1): void {
    const { place: q, cotes, coins } = r, { a, b, c, d, e, f } = this, g = GENRE[h.genre] << 16, sombre = ((h.variante ? VARIANTES[h.variante] : 0) << 24 | h.sombre) >>> 0, vif = (Math.round(h.alpha * 255) << 24 | h.vif) >>> 0, trait = (Math.round(h.alphaTrait * 255) << 24 | h.trait) >>> 0;
    const front = etale * (r.portee + 1.4), ux = a * DEMI_L + c * DEMI_H, uy = b * DEMI_L + d * DEMI_H, vx = -a * DEMI_L + c * DEMI_H, vy = -b * DEMI_L + d * DEMI_H;
    for (let i = 0; i < r.n; i++) {
      const o = i * 5, X = q[o]!, Y = q[o + 1]!, p = etale >= 1 ? plein : Math.min(1, Math.max(0, (front - q[o + 4]!) / 1.4)) * plein;
      if (p <= 0.01 || X < this.x0 || X > this.x1 || Y < this.y0 || Y > this.y1) continue;
      const Y0 = Y - DEMI_H;
      this.lot.poser(this.ctx, this.tex, a * X + c * Y0 + e, b * X + d * Y0 + f, ux, uy, vx, vy, q[o + 2]! - 0.5, q[o + 3]! - 0.5, g | Math.round(p * 255) << 24, cotes[i]!, coins[i]!, trait, vif, sombre);
    }
  }
}
const pinceau = new Pinceau();
export type { Pinceau };

/** Un tapis : un seul objet dans la liste d'affichage, un seul appel de dessin pour toutes ses régions. */
export abstract class Tapis extends Porteur {
  /** L'heure du tapis, en secondes. */
  temps = 0;
  private readonly bruit: Phaser.Textures.Texture;
  constructor(scene: Phaser.Scene, profondeur: number, horsListe = false) { super(scene, profondeur, horsListe); creerBruit(scene); this.bruit = scene.textures.get(BRUIT); }
  protected abstract habiller(p: Pinceau): void;
  protected dessiner(r: Rendu, ctx: Contexte): void { this.habiller(pinceau.ouvrir(r, ctx, this.bruit.source[0]!.glTexture!, this.temps)); }
}
