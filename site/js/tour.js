// The two-minute tour: every shot is a slow move between two or three camera places, with its own hour and lights.
import { TOUR } from './text.js';
import { ROOMS } from './plan.js';
import { glide } from './director.js';
import { orbitEye } from './intro.js';
import { lerp, smooth } from './engine/math.js';

const at = (eye, yaw, pitch, fov = 58) => ({ eye, yaw, pitch, fov }), orb = (yaw, pitch, dist, tx, ty, tz, fov = 42) => { const o = { yaw, pitch, dist, tx, ty, tz }; return { eye: orbitEye(o), yaw: -yaw, pitch: -pitch, fov }; };
const even = t => t < .12 ? t * t / .2112 : t > .88 ? 1 - (1 - t) * (1 - t) / .2112 : (t - .06) / .88; // steady, soft at both ends
// name, seconds, hour (or from and to), camera places
export const SHOTS = [
  ['street', 9, [7.4, 8.6], [orb(38, 5.5, 45, 1.5, 7, 0), orb(24, 9, 41, 2, 7.3, 0)]],
  ['door', 8, 9, [at([7.4, 1.75, 18.6], 9, 9, 54), at([9.6, 1.9, 14], 4, 6.5, 56), at([11.23, 2.25, 9.6], 0, 1, 60)]],
  ['lobby', 8, 9.6, [at([14.4, 2.2, 6.3], -40, -2), at([12.4, 2.2, 5.1], -29, -1)]],
  ['meeting', 7.5, 10.2, [at([-1.6, 2.35, 2.4], -124, -7), at([-3.2, 2.25, 2.2], -108, -5)]],
  ['london', 8.5, 10.6, [at([14.6, 6.3, 6.4], -56, -2), at([10.2, 6.3, 5.2], -14, 1)]],
  ['primary', 8, 9.4, [at([4.6, 6.35, 6.5], -58, -9), at([2.9, 6.3, 5.6], -72, -7)]],
  ['it', 8, 11, [at([14.7, 10.2, 1.9], -124, -10), at([12.2, 10, 2.6], -100, -8)]],
  ['robot', 8, 11.4, [at([4.7, 10.1, 2.2], -128, -11), at([1.6, 9.85, 3.1], -168, -9)]],
  ['senior', 7.5, 10, [at([4.7, 13.8, 6.5], -60, -8), at([2.3, 13.7, 5.6], -72, -5)]],
  ['dance', 8.5, 10.2, [at([14.8, 13.6, 6.4], -50, -4), at([11.4, 13.6, 5.2], -26, -3)], 'music'],
  ['canteen', 8, 11.8, [at([14.7, -1.3, 6.2], -44, -5), at([11.6, -1.35, 3.2], -58, -5)]],
  ['event', 8, 12, [at([4.5, -1.2, -5.9], -148, -5), at([1, -1.3, -3.2], -160, -4)]],
  ['sambo', 7.5, 12, [at([-14.9, -1.3, 6.3], 52, -7), at([-13, -1.35, 5.2], 44, -5)]],
  ['open', 10.5, 10.4, 'open'],
  ['night', 10, [18.4, 20.2], [orb(14, 7, 48, 2.5, 7, 0), orb(27, 4.5, 39, 3.5, 6.8, 0)]],
];
export const COUNT = ROOMS.filter(r => r.type !== 'closed').length;

export class Tour {
  constructor(o) { Object.assign(this, o); this.i = -1; this.paused = false; this.live = false; }
  start(i = 0) { this.live = true; this.paused = false; this.page.tourCount(SHOTS.length); this.page.setPlay(true); return this.go(i); }
  async go(i, quick) {
    const n = this.token = {}; if (i < 0) i = 0; if (i >= SHOTS.length) return this.over(); const [name, dur, hour, keys, extra] = SHOTS[i], { app, dir, page } = this; this.dir.stop(); await dir.fade(1, quick ? .16 : .32); if (this.token !== n) return; this.i = i; this.extra?.(name, extra); page.caption(TOUR[name], { n: COUNT }); page.tourAt(i, 0);
    const H = Array.isArray(hour) ? hour : [hour, hour]; this.hour(H[0]); app.shift = this.lens(); app.open = 0; app.floorSel = null; app.flow = H[0] !== H[1]; app.snap = true; const step = (u, dt) => { if (this.token !== n) return; page.tourAt(i, u); if (H[0] !== H[1]) this.hour(lerp(H[0], H[1], smooth(0, 1, u))); };
    let run; if (keys === 'open') { app.mode = 'orbit'; const q = this.wide(); Object.assign(app.orbit, q); run = () => dir.run(dur, (u, dt) => { app.open = app.reduce ? 1 : glide(Math.min(1, u * 2.1)); app.orbit.yaw = q.yaw + (app.reduce ? 0 : u * 34); app.orbit.ty = q.ty; step(u, dt); }); } else { app.mode = 'free'; const K = app.reduce ? [keys[keys.length - 1], keys[keys.length - 1]] : keys; dir.set(K[0]); run = () => dir.fly(K, dur, { ease: even, each: step }); }
    const p = run(); dir.fade(0, quick ? .25 : .5); const done = await p; if (done && this.token === n && this.live) return this.go(i + 1);
  }
  play(b = this.paused) { this.paused = !b; this.page.setPlay(b); }
  next() { this.play(true); return this.go(this.i + 1, 1); } prev() { this.play(true); return this.go(this.i - 1, 1); }
  over() { this.live = false; this.token = null; this.ended?.(); }
  quit() { this.live = false; this.token = null; this.dir.stop(); }
  get shot() { return SHOTS[this.i]?.[0]; }
}
