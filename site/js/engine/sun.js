// Sun over Tashkent (41.21 N, 69.19 E, UTC+5) in the school's axes: the street front looks at azimuth 122 degrees.
import { mix3, smooth, clamp } from './math.js';
export function sunAt(hour, day = 263) { const B = 2 * Math.PI * (day - 81) / 364, eot = 9.87 * Math.sin(2 * B) - 7.53 * Math.cos(B) - 1.5 * Math.sin(B), t = hour + (4 * (69.19 - 75) + eot) / 60, H = (t - 12) * 15 * Math.PI / 180, dec = 23.45 * Math.PI / 180 * Math.sin(2 * Math.PI * (284 + day) / 365), la = 41.21 * Math.PI / 180, sh = Math.sin(la) * Math.sin(dec) + Math.cos(la) * Math.cos(dec) * Math.cos(H), h = Math.asin(sh); let A = Math.acos(clamp((Math.sin(dec) - sh * Math.sin(la)) / (Math.cos(h) * Math.cos(la)), -1, 1)); if (H > 0) A = 2 * Math.PI - A; const a = A - 32 * Math.PI / 180; return { h: h * 180 / Math.PI, az: A * 180 / Math.PI, dir: [Math.cos(h) * Math.cos(a), sh, Math.cos(h) * Math.sin(a)] }; }
// colours by sun height: [height, sun colour, zenith, horizon near the sun, horizon away from it, sky light colour, sky light level]
const K = [
  [-18, [0, 0, 0], [.0035, .006, .016], [.013, .015, .026], [.009, .012, .024], [.55, .7, 1], .04],
  [-7, [0, 0, 0], [.020, .034, .084], [.17, .10, .085], [.038, .046, .084], [.6, .72, 1], .055],
  [-1, [.5, .16, .05], [.11, .19, .40], [1.0, .48, .22], [.24, .25, .37], [.72, .78, 1], .20],
  [4, [2.3, 1.10, .48], [.20, .37, .76], [1.55, .95, .54], [.52, .57, .74], [.86, .88, 1], .46],
  [12, [3.2, 2.35, 1.6], [.23, .49, 1.08], [1.55, 1.32, 1.06], [.86, 1.02, 1.26], [.90, .95, 1.03], .74],
  [28, [3.45, 3.10, 2.72], [.22, .54, 1.26], [1.50, 1.56, 1.60], [1.08, 1.32, 1.60], [.91, .98, 1.08], .96],
  [60, [3.6, 3.42, 3.2], [.20, .52, 1.30], [1.42, 1.58, 1.72], [1.16, 1.42, 1.72], [.91, .98, 1.09], 1.08]];
export function light(sun) { const h = sun.h; let i = 0; while (i < K.length - 2 && h > K[i + 1][0]) i++; const a = K[i], b = K[i + 1], t = clamp((h - a[0]) / (b[0] - a[0])); return { sunCol: mix3(a[1], b[1], t), skyTop: mix3(a[2], b[2], t), skyHor: mix3(a[3], b[3], t), skyAnti: mix3(a[4], b[4], t), skyCol: mix3(a[5], b[5], t), level: a[6] + (b[6] - a[6]) * t, night: 1 - smooth(-9, 1, h), lamps: 1 - smooth(-3.5, 5, h), sun: smooth(-.6, 1.2, h) }; }
