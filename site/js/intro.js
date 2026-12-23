// While the model loads, the school is drawn in ballpoint on squared paper, from the very spot where the 3D camera will stand.
import { lens, lookAt, perspective, mulM, project, add, clamp } from './engine/math.js';
import { OPEN, SHOP, LEV, WIN, WW, P, X0, X1, XM, ZF, ZG, ZB, SIGN } from './plan.js';
import { GLYPHS } from './letters.js';

export const FIRST = { yaw: 17, pitch: 4.5, dist: 46, tx: 1.8, ty: 7.6, tz: 2 }; // orbit the drawing and the first 3D frame share
export const firstFor = a => a < .8 ? { ...FIRST, yaw: 12, dist: 68, ty: 7, tx: 2 } : a < 1.25 ? { ...FIRST, dist: 56 } : FIRST;
export const orbitEye = o => { const p = o.pitch * Math.PI / 180, y = o.yaw * Math.PI / 180; return [o.tx + Math.sin(y) * Math.cos(p) * o.dist, o.ty + Math.sin(p) * o.dist, o.tz + Math.cos(y) * Math.cos(p) * o.dist]; };

const INK = '#2247b4', SOFT = '#7d97d6', SUN = '#f0a92c', LIT = '#ffc83d';

// strokes in school coordinates: [time from, time to, colour, width, points]
function strokes() {
  const S = [], add = (a, b, c, w, ...p) => S.push([a, b, c, w, p]), f = ZF, box = (a, b, c, w, x0, y0, x1, y1, z) => { const d = (b - a) / 4; add(a, a + d, c, w, [x0, y0, z], [x0, y1, z]); add(a + d, a + 2 * d, c, w, [x0, y1, z], [x1, y1, z]); add(a + 2 * d, a + 3 * d, c, w, [x1, y1, z], [x1, y0, z]); add(a + 3 * d, b, c, w, [x1, y0, z], [x0, y0, z]); };
  // ground and outline; the end bay on the right stands back
  const g = ZG, YC = 16.18, YT = 16.78, o = .38; add(0, .05, INK, 1.5, [-46, 0, f + 6], [46, 0, f + 6]); add(.03, .08, INK, 1.7, [X0, 0, f], [X0, YC, f]); add(.06, .12, INK, 1.7, [XM, 0, f], [XM, YC, f]); add(.08, .13, INK, 1.7, [X1, 0, g], [X1, YC, g]); add(.10, .15, INK, 1.7, [X1, 0, ZB], [X1, YC, ZB]); add(.10, .14, SOFT, 1, [X1, .62, g], [X1, .62, ZB]); add(.12, .15, SOFT, 1, [17.85, 4.7, g], [17.85, YC, g]);
  for (const y of [YC, YT]) { add(.12, .19, INK, 1.6, [X0 - o, y, f + o], [XM + o, y, f + o]); add(.18, .19, INK, 1.4, [XM + o, y, f + o], [XM + o, y, g + o]); add(.18, .2, INK, 1.6, [XM + o, y, g + o], [X1 + o, y, g + o]); add(.19, .22, INK, 1.4, [X1 + o, y, g + o], [X1 + o, y, ZB - o]); } for (const [x, z] of [[X0 - o, f + o], [XM + o, f + o], [X1 + o, g + o]]) add(.2, .22, INK, 1.3, [x, YC, z], [x, YT, z]);
  add(.2, .23, INK, 1.4, [XM + .2, YT, g - .6], [XM + .2, 18.9, g - .6], [X1 - .3, 18.9, g - .6], [X1 - .3, YT, g - .6]);
  // canopy
  const c = f + 1.8, d = g + 1.8; for (const y of [3.85, 4.7]) { add(.2, .27, INK, 1.7, [X0, y, c], [XM, y, c]); add(.26, .28, INK, 1.4, [XM, y, c], [XM, y, d], [X1, y, d]); add(.29, .31, INK, 1.2, [X1, y, d], [X1, y, g]); } for (const [x, z] of [[X0, c], [XM, c], [X1, d]]) add(.28, .3, INK, 1.4, [x, 3.85, z], [x, 4.7, z]);
  // slats
  [[-15.4, 3], [P(2) - .15, 4], [P(10) + .15, 4], [14.76, 4]].forEach(([x, n], k) => { for (let i = 0; i < n; i++) for (const e of [-.1, .1]) add(.3 + k * .02 + i * .008, .36 + k * .02 + i * .008, e < 0 ? INK : SOFT, 1, [x + (i - (n - 1) / 2) * .285 + e, 4.72, f + .07], [x + (i - (n - 1) / 2) * .285 + e, YC, f + .07]); });
  // windows, column by column
  for (const o of OPEN) if (o.kind === 'win' && o.c > 0) { const y0 = LEV[o.st].y + o.y0, y1 = LEV[o.st].y + o.y1, t = .36 + (o.k - 3) * .042 + (4 - +o.st) * .012, ty = y1 - .43; box(t, t + .035, INK, 1.25, o.a0, y0, o.a1, y1, f); add(t + .03, t + .04, SOFT, 1, [o.a0, ty, f], [o.a1, ty, f]); for (const s of [1, 2]) add(t + .035, t + .045, SOFT, 1, [o.a0 + WW * s / 3, y0, f], [o.a0 + WW * s / 3, ty, f]); }
  // shop front, door, steps
  SHOP.forEach(([a, b], i) => { const t = .62 + i * .014; box(t, t + .03, INK, 1.2, a, .73, b, 3.8, f); add(t + .02, t + .035, SOFT, 1, [a, 2.85, f], [b, 2.85, f]); }); box(.8, .85, INK, 1.6, 10.33, .65, 12.13, 2.95, f); add(.84, .86, INK, 1.2, [11.23, .65, f], [11.23, 2.95, f]);
  for (let i = 0; i < 5; i++) add(.82 + i * .008, .86 + i * .008, i ? SOFT : INK, 1.1, [3.5, .65 - i * .13, 9.75 + i * .31], [15.3, .65 - i * .13, 9.75 + i * .31]); add(.86, .88, INK, 1.2, [3.5, 0, 11.3], [3.5, .65, 9.75], [3.5, .65, f]); add(.86, .88, INK, 1.2, [15.3, 0, 11.3], [15.3, .65, 9.75], [15.3, .65, f]);
  // the sign
  const cap = .77, ex = 9.3, z = c + .04; const ring = []; for (let i = 0; i <= 28; i++) { const a = i / 28 * Math.PI * 2; ring.push([ex + Math.sin(a) * .64, 4.36 + Math.cos(a) * .64, z]); } add(.86, .9, INK, 1.7, ...ring); add(.89, .91, INK, 1, ...ring.map(p => [ex + (p[0] - ex) * .72, 4.36 + (p[1] - 4.36) * .72, z]));
  SIGN.forEach(([ch, l, r], i) => { const g = GLYPHS[ch]; let lo = 9, hi = -9; for (let k = 0; k < g.t.length; k += 2) { lo = Math.min(lo, g.t[k]); hi = Math.max(hi, g.t[k]); } const s = (r - l) / (hi - lo); for (const q of g.r) { const p = []; for (let k = 0; k < q.length; k += 2) p.push([ex + (l + (q[k] - lo) * s) * cap, 3.925 + q[k + 1] * cap, z]); p.push(p[0]); add(.885 + i * .009, .9 + i * .009, INK, 1.5, ...p); } });
  return S;
}
// panes that light up as loading goes on
const panes = () => { const L = []; for (const o of OPEN) if (o.kind === 'win' && o.c > 0) { const y = LEV[o.st].y; L.push([.42 + (o.k * 7 % 14) / 14 * .5 + (+o.st) * .008, o.a0, y + o.y0, o.a1, y + o.y1]); } SHOP.forEach(([a, b], i) => L.push([.72 + (i * 5 % 13) * .018, a, .73, b, 3.8])); return L; };

export class Sketch {
  constructor(canvas) { this.c = canvas; this.g = canvas.getContext('2d'); this.p = 0; this.goal = .02; this.S = strokes(); this.W = panes(); this.t = 0; this.resize(); }
  resize() { const d = Math.min(2, devicePixelRatio || 1), w = innerWidth, h = innerHeight; this.d = d; this.c.width = w * d; this.c.height = h * d; const o = firstFor(w / h), cam = { fov: 42, yaw: -o.yaw, pitch: -o.pitch }, { fy, f } = lens(cam, w / h), e = orbitEye(o); this.vp = mulM(perspective(fy, w / h, .3, 1000), lookAt(e, add(e, f))); this.done = 0; this.g.lineJoin = 'round'; this.paint(0, this.p); }
  at(p) { const q = project(this.vp, p); return [(q[0] + 1) / 2 * this.c.width, (1 - q[1]) / 2 * this.c.height]; }
  // everything whose time lies between two moments; a line half drawn before is carried on from where it stopped
  paint(a, b) {
    if (b <= a && b > 0) return; const g = this.g, d = this.d; if (a === 0) g.clearRect(0, 0, this.c.width, this.c.height); if (!this.pr || a === 0) this.pr = this.S.map(s => s[4].map(p => this.at(p)));
    g.globalCompositeOperation = 'multiply'; for (const [t, x0, y0, x1, y1] of this.W) { if (t > b || t + .06 < a) continue; const u0 = clamp((a - t) / .06), u1 = clamp((b - t) / .06), n = 9; g.strokeStyle = LIT; g.lineWidth = 3.1 * d * Math.min(1.2, innerWidth / 1100 + .35); g.globalAlpha = .55; for (let i = Math.ceil(u0 * n - 1e-6); i < u1 * n; i++) { const s = (i + .5) / n, w = x1 - x0, h = y1 - y0, j = Math.sin(i * 9.1 + x0 * 3.7) * .03; const p = this.at([x0 + w * clamp(s * 1.25 - .25 + j), y0 + h * .04, ZF]), q = this.at([x0 + w * clamp(s * 1.25 + j), y1 - h * .04, ZF]); g.beginPath(); g.moveTo(...p); g.lineTo(...q); g.stroke(); } }
    this.S.forEach(([t0, t1, col, w], i) => { if (t0 > b || t1 < a) return; const P = this.pr[i], u0 = clamp((a - t0) / (t1 - t0)), u1 = clamp((b - t0) / (t1 - t0)); if (u1 <= u0) return; let L = 0; const l = []; for (let k = 1; k < P.length; k++) l.push(Math.hypot(P[k][0] - P[k - 1][0], P[k][1] - P[k - 1][1])); for (const q of l) L += q; if (L < .5) return; g.strokeStyle = col; g.globalAlpha = col === INK ? .86 : .7; g.lineWidth = w * d * (innerWidth < 700 ? .72 : 1);
      const over = P.length === 2 ? Math.min(5 * d, L * .04) : 0, on = (r, pass) => { let s = r * L, k = 0; while (k < l.length - 1 && s > l[k]) s -= l[k++]; const [x0, y0] = P[k], [x1, y1] = P[k + 1], q = l[k] || 1, ux = (x1 - x0) / q, uy = (y1 - y0) / q, e = (r * 2 - 1) * over, w = (Math.sin(r * L / (31 * d) + i * 2.3 + pass * 4) * .5 + Math.sin(r * L / (11 * d) + i) * .22) * d * (P.length > 2 ? .25 : .8) + pass * .55 * d; return [x0 + ux * (s + e) - uy * w, y0 + uy * (s + e) + ux * w]; };
      const stops = []; let s = 0; for (const q of l) { const n = Math.max(1, Math.ceil(q / (16 * d))); for (let m = 0; m < n; m++) { const r = (s + q * m / n) / L; if (r > u0 && r < u1) stops.push(r); } s += q; } stops.push(u1);
      for (const pass of [0, 1]) { if (pass && col !== INK) break; g.beginPath(); g.moveTo(...on(u0, pass)); for (const r of stops) g.lineTo(...on(r, pass)); g.stroke(); g.globalAlpha *= .5; } });
    this.sun(a, b); g.globalAlpha = 1; g.globalCompositeOperation = 'source-over';
  }
  sun(a, b) { // on narrow pages it hangs below the words, not behind them
    const g = this.g, d = this.d, w = innerWidth, r = Math.max(20, Math.min(44, w * .045)), under = document.querySelector('#load header')?.getBoundingClientRect().bottom || 0, x = (w < 700 ? w * .8 : w * .76) * d, y = (w < 700 ? Math.max(innerHeight * .15, under + r * 2 + 6) : innerHeight * .17) * d, u0 = clamp((a - .3) / .4), u1 = clamp((b - .3) / .4); if (u1 <= u0) return; g.strokeStyle = SUN; g.globalAlpha = .8; g.lineWidth = 2.4 * d; const R = r * d; if (u0 < .5) { g.beginPath(); for (let i = 0; i <= 40; i++) { const t = i / 40 * .5; if (t < u0 || t > u1) continue; const q = i / 40 * Math.PI * 4.1; const k = R * (1 - i / 40 * .45); g.lineTo(x + Math.cos(q) * k, y + Math.sin(q) * k); } g.stroke(); } for (let i = 0; i < 11; i++) { const t = .5 + i / 11 * .5; if (t < u0 || t >= u1) continue; const q = i / 11 * Math.PI * 2 + .2, l = i % 2 ? 1.75 : 2; g.beginPath(); g.moveTo(x + Math.cos(q) * R * 1.3, y + Math.sin(q) * R * 1.3); g.lineTo(x + Math.cos(q + .05) * R * l, y + Math.sin(q + .05) * R * l); g.stroke(); } }
  // follows real progress; never jumps, never stands quite still
  step(dt) { this.t += dt; const k = this.goal >= 1 ? 1.15 : .55, v = Math.min(this.goal, this.p + dt * k * Math.max(.12, Math.min(1, (this.goal - this.p) * 3 + .1))); if (v > this.p) { const a = this.p; this.p = v; this.paint(a || 1e-6, v); } return this.p; }
}
