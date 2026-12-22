// Camera moves: a flight along a curve, a turn round the building, a cut through black. Everything runs on frame time.
import { clamp, lerp, smooth } from './engine/math.js';

const turn = (a, b) => ((b - a + 180) % 360 + 360) % 360 - 180;
export const glide = t => t * t * t * (t * (6 * t - 15) + 10), land = t => 1 - Math.pow(1 - t, 3), leave = t => t < .5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2;

export class Director {
  constructor(app) { this.a = app; this.job = null; this.dark = 0; this.goal = 0; this.speed = 4; this.wait = null; }
  get busy() { return !!this.job; }
  // a new move ends the old one; its promise tells whether it got to the end
  run(dur, step) { this.job?.end(false); return new Promise(ok => { this.job = { t: 0, dur: Math.max(.001, dur), step, end: v => { this.job = null; ok(v); } }; }); }
  finish() { const j = this.job; if (j) { j.step(1, 1); j.end(true); } }
  stop() { this.job?.end(false); }
  step(dt) {
    const j = this.job; if (j) { j.t += dt; const u = clamp(j.t / j.dur); j.step(u, dt); if (u >= 1 && this.job === j) j.end(true); }
    if (this.dark !== this.goal) { const d = this.goal - this.dark, s = this.speed * dt; this.dark = Math.abs(d) <= s ? this.goal : this.dark + Math.sign(d) * s; } if (this.dark === this.goal && this.wait) { const w = this.wait; this.wait = null; w(); } this.a.S.fade = [.012, .02, .045, smooth(0, 1, this.dark)];
  }
  fade(to, sec) { this.wait?.(); this.goal = to; this.speed = 1 / Math.max(.01, sec); return new Promise(ok => { this.wait = ok; }); }
  async cut(mid, out = .24, back = .42) { await this.fade(1, out); await mid?.(); await this.fade(0, back); }
  now() { const c = this.a.cam; return { eye: [...c.eye], yaw: c.yaw, pitch: c.pitch, fov: c.fov }; }
  set(k) { const c = this.a.cam; c.eye = [...k.eye]; c.yaw = k.yaw; c.pitch = k.pitch; c.fov = k.fov ?? c.fov; }
  // through all keys at an even pace; looks are blended between neighbouring keys
  fly(keys, dur, { ease = glide, each, lens } = {}) {
    const K = keys.map(k => ({ ...k })); for (let i = 1; i < K.length; i++) { K[i].yaw = K[i - 1].yaw + turn(K[i - 1].yaw, K[i].yaw); K[i].fov ??= K[i - 1].fov; } const at = (i, t) => { const p = K[Math.max(0, i - 1)].eye, a = K[i].eye, b = K[i + 1].eye, q = K[Math.min(K.length - 1, i + 2)].eye; return a.map((v, c) => { const m = (b[c] - p[c]) / 2, n = (q[c] - v) / 2, t2 = t * t, t3 = t2 * t; return (2 * t3 - 3 * t2 + 1) * v + (t3 - 2 * t2 + t) * m + (-2 * t3 + 3 * t2) * b[c] + (t3 - t2) * n; }); };
    const N = 40, L = [0], pts = [K[0].eye]; for (let i = 0; i < K.length - 1; i++) for (let k = 1; k <= N; k++) { const e = at(i, k / N), p = pts[pts.length - 1]; pts.push(e); L.push(L[L.length - 1] + Math.hypot(e[0] - p[0], e[1] - p[1], e[2] - p[2])); } const all = L[L.length - 1], still = all < .05;
    return this.run(dur, (u, dt) => { const w = ease(u); let i, t, eye; if (still) { const x = w * (K.length - 1); i = Math.min(K.length - 2, x | 0); t = x - i; eye = K[i].eye.map((v, c) => lerp(v, K[i + 1].eye[c], t)); } else { const s = w * all; let a = 0, b = L.length - 1; while (b - a > 1) { const m = a + b >> 1; L[m] <= s ? a = m : b = m; } const f = clamp((s - L[a]) / (L[b] - L[a] || 1)); eye = pts[a].map((v, c) => lerp(v, pts[b][c], f)); const x = (a + f) / N; i = Math.min(K.length - 2, x | 0); t = x - i; } const q = smooth(0, 1, t), A = K[i], B = K[i + 1]; this.set({ eye, yaw: lerp(A.yaw, B.yaw, q), pitch: lerp(A.pitch, B.pitch, q), fov: lerp(A.fov, B.fov, q) }); if (lens) this.a.shift = [lerp(lens[0][0], lens[1][0], w), lerp(lens[0][1], lens[1][1], w)]; each?.(u, dt); });
  }
  // the model turns under a camera that keeps looking at it
  around(to, dur, { ease = glide, each } = {}) { const O = this.a.orbit, a = { ...O }, s = this.a.shift, b = { ...a, ...to }, S = to.shift || s; b.yaw = a.yaw + turn(a.yaw, b.yaw); delete b.shift; return this.run(dur, (u, dt) => { const w = ease(u); for (const k in b) O[k] = k === 'dist' ? Math.exp(lerp(Math.log(a[k]), Math.log(b[k]), w)) : lerp(a[k], b[k], w); this.a.shift = [lerp(s[0], S[0], w), lerp(s[1], S[1], w)]; each?.(u, dt); }); }
}
