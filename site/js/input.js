// Hands and feet: a visitor who walks, and a camera that circles the building.
import { clamp, lerp } from './engine/math.js';
import { ROOMS, OPEN, STAIRS, LEV, ORDER, X0, X1, XL, XR, IZ, HP, CZ } from './plan.js';
import { FLIGHTS } from './rooms.js';
import { EYE } from './app.js';

const D = Math.PI / 180, wrap = a => ((a + 180) % 360 + 360) % 360 - 180;
const inside = (st, x, z) => ROOMS.some(r => r.st === st && x > r.x0 + HP && x < r.x1 - HP && z > r.z0 + HP && z < r.z1 - HP) || STAIRS.some(s => x > s.x0 && x < s.x1 && z < -CZ && z > -IZ);
const gap = (st, x, z) => OPEN.some(o => o.st === st && ['door', 'door2', 'gdoor', 'open'].includes(o.kind) && !o.shut && (o.ax === 'z' ? x > o.a0 && x < o.a1 && Math.abs(z - o.c) < .5 : z > o.a0 && z < o.a1 && Math.abs(x - o.c) < .5));

export class Player {
  constructor(app) { this.a = app; this.w = app.walk; this.yaw = 0; this.pitch = 0; this.eye = EYE; this.v = [0, 0]; this.keys = new Set(); this.joy = [0, 0]; this.path = null; this.goal = null; this.bob = 0; this.gait = 0; this.fov = 62; this.fovT = 62; this.on = {}; this.climbing = false; this.level = -3; }
  place(x, z, st, yaw = 0, pitch = -3) { this.w.place(x, z, st); this.yaw = yaw; this.pitch = pitch; this.eye = this.w.y + EYE; this.v = [0, 0]; this.stop(); this.look = null; this.fovT = this.fov = 62; this.camera(); }
  stop() { this.path = null; this.then = null; this.climbing = false; this.a.fx.ring = null; }
  camera() { const c = this.a.cam, b = this.a.reduce ? 0 : Math.sin(this.gait * 3.6) * .016 * this.bob; c.eye = [this.w.x, this.eye + b, this.w.z]; c.yaw = this.yaw; c.pitch = this.pitch; c.fov = this.fov; }
  turn(dx, dy) { this.yaw = wrap(this.yaw + dx); this.pitch = clamp(this.pitch + dy, -78, 78); this.look = null; this.busy = .7; }
  face(yaw, pitch) { this.look = [yaw, pitch]; }
  // to a point on this storey; `then` runs on arrival, unless the visitor goes elsewhere meanwhile
  goto(x, z, then) { const p = this.w.path(x, z); if (!p || !p.length) return false; this.path = p; this.then = then; this.climbing = false; const e = p[p.length - 1]; this.a.fx.ring = { x: e[0], y: this.w.y, z: e[1], t: 0 }; this.len = p.reduce((s, q, i) => s + Math.hypot(q[0] - (i ? p[i - 1][0] : this.w.x), q[1] - (i ? p[i - 1][1] : this.w.z)), 0); return true; }
  stairs() { const c = this.a.cell; return c?.stair ? c.stair : null; }
  // one storey up or down the staircase the visitor stands on or beside
  climb(up) {
    const w = this.w, id = this.stairs() || (w.x > 0 ? 'A' : 'B'); let f; for (const q of FLIGHTS) if (q.id === id) { const m = w.y; if (up ? m >= q.y0 - .3 && m < q.y1 - .3 : m > q.y0 + .3 && m <= q.y1 + .3) f = q; } if (!f) return false;
    const k = (f.x1 - f.x0) / 4, a = f.mid + f.first * k, b = f.mid - f.first * k, zl = f.zs - f.run - .5, half = f.y0 + f.n * f.rise, P = up ? [[a, -2.05], [a, zl], [b, zl], [b, -2.05], [b, -.9]] : [[b, -2.05], [b, zl], [a, zl], [a, -2.05], [a, -.9]]; const past = up ? w.y > half - .1 : w.y < half + .1, low = up ? w.y > f.y0 + .1 : w.y < f.y1 - .1; if (past && w.z < -2.3) P.splice(0, 2); else if (low && w.z < -2.3) P.splice(0, 1);
    this.path = P; this.then = null; this.climbing = true; this.len = 9; this.a.fx.ring = null; return true;
  }
  canClimb() { const c = this.a.cell, w = this.w; if (!c || c.id === 'x') return null; const near = c.stair || (c.type === 'vest' || c.type === 'vestb') || (/^hall|sambo/.test(c.id) && w.x < -12.5 && w.z < 1.5); if (!near) return null; return { up: w.y < LEV[4].y - .4, down: w.y > LEV.b.y + .4 }; }
  key(e, down) { const m = { KeyW: 'f', ArrowUp: 'f', KeyS: 'b', ArrowDown: 'b', KeyA: 'l', KeyD: 'r', ArrowLeft: 'tl', ArrowRight: 'tr', KeyQ: 'tl', KeyE: 'tr', ShiftLeft: 'run', ShiftRight: 'run' }[e.code]; if (!m) return false; down ? this.keys.add(m) : this.keys.delete(m); return true; }
  step(dt) {
    const K = this.keys, w = this.w; let f = (K.has('f') ? 1 : 0) - (K.has('b') ? 1 : 0) - this.joy[1], s = (K.has('r') ? 1 : 0) - (K.has('l') ? 1 : 0) + this.joy[0]; const tr = (K.has('tr') ? 1 : 0) - (K.has('tl') ? 1 : 0); if (tr) { this.yaw = wrap(this.yaw + tr * 92 * dt); this.look = null; } this.busy = Math.max(0, (this.busy || 0) - dt);
    const l = Math.hypot(f, s); if (l > 1) { f /= l; s /= l; } if (l > .05) this.stop(); let vx = 0, vz = 0; const run = K.has('run') ? 1.9 : 1;
    if (l > .05) { const v = 2.5 * run, c = Math.cos(this.yaw * D), n = Math.sin(this.yaw * D); vx = (n * f + c * s) * v; vz = (-c * f + n * s) * v; }
    else if (this.path) {
      let p = this.path[0], dx = p[0] - w.x, dz = p[1] - w.z, d = Math.hypot(dx, dz); while (d < (this.path.length > 1 ? .28 : .1)) { this.path.shift(); if (!this.path.length) break; p = this.path[0]; dx = p[0] - w.x; dz = p[1] - w.z; d = Math.hypot(dx, dz); }
      if (!this.path.length) { const f = this.then; this.stop(); f?.(); }
      else { const v = clamp(2 + this.len * .13, 2.2, 4.6) * (this.path.length === 1 ? clamp(d * 1.8, .35, 1) : 1); vx = dx / d * v; vz = dz / d * v; if (!this.busy) { const to = Math.atan2(dx, -dz) / D, e = wrap(to - this.yaw); this.yaw = wrap(this.yaw + e * (1 - Math.exp(-dt * 3.4))); const tilt = this.climbing ? clamp((this.path.length > 3 || this.path.length === 2 ? 1 : .2) * (this.lastY < w.y - 1e-4 ? 9 : this.lastY > w.y + 1e-4 ? -16 : 0), -16, 10) : this.level; this.pitch += (tilt - this.pitch) * (1 - Math.exp(-dt * 1.8)); } }
    }
    if (this.look) { const [y, p] = this.look, e = wrap(y - this.yaw), k = 1 - Math.exp(-dt * 3.6); this.yaw = wrap(this.yaw + e * k); this.pitch += (p - this.pitch) * k; if (Math.abs(e) < .3 && Math.abs(p - this.pitch) < .3) this.look = null; }
    const k = 1 - Math.exp(-dt * 11); this.v[0] += (vx - this.v[0]) * k; this.v[1] += (vz - this.v[1]) * k; const x0 = w.x, z0 = w.z; this.lastY = w.y; if (Math.hypot(...this.v) > .02) w.move(this.v[0] * dt, this.v[1] * dt); const went = Math.hypot(w.x - x0, w.z - z0);
    if (this.path && went < .15 * dt) { this.stuck = (this.stuck || 0) + dt; if (this.stuck > 1.1) { this.stuck = 0; this.stop(); } } else this.stuck = 0;
    this.gait += went; this.bob += (clamp(went / dt / 2.2) - this.bob) * (1 - Math.exp(-dt * 8)); const n = Math.floor(this.gait / .74); if (n !== this.steps) { this.steps = n; if (went) this.on.step?.(); }
    this.eye += (w.y + EYE - this.eye) * (1 - Math.exp(-dt * 13)); this.fov += (this.fovT - this.fov) * (1 - Math.exp(-dt * 9)); this.camera(); this.moving = went > 0;
  }
  // where a tap on the picture points to: the floor, or the foot of the wall that was hit
  aim(px, py) {
    const { o, d } = this.a.ray(px, py), w = this.w, out = w.st === '0'; if (d[1] > -.012 && !out) { const L = 30, h = Math.hypot(d[0], d[2]) || 1; return this.before(d[0] / h, d[2] / h, L); } const y = out || (w.st === '1' && Math.abs(w.z) > 7.6) ? 0 : w.y, t = (o[1] - y) / -d[1]; if (!(t > 0)) return null; const dist = Math.min(t * Math.hypot(d[0], d[2]), out ? 60 : 32), h = Math.hypot(d[0], d[2]) || 1; return this.before(d[0] / h, d[2] / h, dist);
  }
  before(ux, uz, dist) { const w = this.w; if (w.st === '0' || Math.abs(w.z) > 7.6) return [w.x + ux * dist, w.z + uz * dist]; let r = 0, bad = 0; for (let s = .1; s <= dist; s += .1) { const x = w.x + ux * s, z = w.z + uz * s; if (w.st === '1' && (Math.abs(z) > 7.75 || x < X0 || x > X1)) { r = s; bad = 0; continue; } if (inside(w.st, x, z) || gap(w.st, x, z)) { r = s; bad = 0; } else if ((bad += .1) > .25) return [w.x + ux * Math.max(0, r - .3), w.z + uz * Math.max(0, r - .3)]; } return [w.x + ux * dist, w.z + uz * dist]; }
}

// Pointer, wheel and keys. `mode()` is 'walk', 'orbit' or '' (busy); the callbacks do the rest
export function listen(el, app, player, H) {
  const P = new Map(); let pinch = 0, vel = [0, 0], joyId = null, lookId = null; const O = app.orbit, J = H.joy;
  const orbit = (dx, dy) => { const k = .28 * Math.min(1, 900 / el.clientHeight); O.yaw -= dx * k; O.pitch = clamp(O.pitch + dy * k * .8, H.limits().pitch[0], H.limits().pitch[1]); vel = [dx * k, dy * k * .8]; }, zoom = f => { const [a, b] = H.limits().dist; O.dist = clamp(O.dist * f, a, b); H.zoomed?.(); }, pan = (dx, dy) => { const s = O.dist / el.clientHeight * .85, y = O.yaw * D; O.tx = clamp(O.tx - Math.cos(y) * dx * s, -26, 26); O.tz = clamp(O.tz + Math.sin(y) * dx * s, -20, 20); O.ty = clamp(O.ty + dy * s, -6, 30); };
  el.addEventListener('pointerdown', e => { if (e.button === 2 && e.pointerType === 'mouse' && H.mode() !== 'orbit') return; H.wake?.(e); try { el.setPointerCapture(e.pointerId); } catch { } P.set(e.pointerId, { x: e.clientX, y: e.clientY, x0: e.clientX, y0: e.clientY, t: performance.now(), d: 0, b: e.button, type: e.pointerType }); vel = [0, 0]; if (H.mode() === 'draw') { H.draw('down', e); return; } if (e.pointerType !== 'mouse' && H.mode() === 'walk') { if (joyId === null && e.clientX < innerWidth * .42 && e.clientY > innerHeight * .34) joyId = e.pointerId; else if (lookId === null) lookId = e.pointerId; } });
  el.addEventListener('pointermove', e => {
    const p = P.get(e.pointerId), m = H.mode(); if (!p) { if (e.pointerType === 'mouse') { if (document.pointerLockElement === el) player.turn(e.movementX * .11, -e.movementY * .11); else H.hover?.(e.clientX, e.clientY); } return; } const dx = e.clientX - p.x, dy = e.clientY - p.y; p.x = e.clientX; p.y = e.clientY; p.d += Math.hypot(dx, dy); if (m === 'draw') { H.draw('move', e); return; }
    if (m === 'walk') { if (e.pointerId === joyId) { const X = p.x - p.x0, Y = p.y - p.y0, l = Math.hypot(X, Y), R = 46; if (p.d > 9) { const k = l > R ? R / l : 1; player.joy = [clamp(X / R, -1, 1), clamp(Y / R, -1, 1)]; const q = Math.hypot(...player.joy); if (q > 1) player.joy = player.joy.map(v => v / q); J(p.x0, p.y0, X * k, Y * k); } } else if (document.pointerLockElement === el) player.turn(e.movementX * .11, -e.movementY * .11); else if (p.d > 4) { const k = (e.pointerType === 'mouse' ? .16 : .24) * Math.min(1.3, 800 / Math.min(innerWidth, innerHeight * 1.6)); player.turn(-dx * k, dy * k); } }
    else if (m === 'orbit') { if (P.size === 2) { const [a, b] = [...P.values()], q = Math.hypot(a.x - b.x, a.y - b.y); if (pinch) zoom(pinch / q); pinch = q; pan(dx / 2, dy / 2); } else if (p.b === 2 || e.shiftKey) pan(dx, dy); else if (p.d > 3) { orbit(dx, dy); H.turned?.(); } }
  });
  const up = e => { const p = P.get(e.pointerId); if (!p) return; P.delete(e.pointerId); pinch = 0; if (H.mode() === 'draw') { H.draw('up', e); return; } if (e.pointerId === joyId) { joyId = null; player.joy = [0, 0]; J(null); } if (e.pointerId === lookId) lookId = null; if (e.type === 'pointerup' && p.b === 0 && p.d < (p.type === 'mouse' ? 5 : 12) && performance.now() - p.t < 450) H.tap(e.clientX, e.clientY); };
  el.addEventListener('pointerup', up); el.addEventListener('pointercancel', up); el.addEventListener('contextmenu', e => e.preventDefault());
  el.addEventListener('wheel', e => { e.preventDefault(); H.wake?.(e); const k = Math.exp(clamp(e.deltaY * (e.deltaMode ? 30 : 1), -160, 160) * .0011), m = H.mode(); if (m === 'orbit') zoom(k); else if (m === 'walk') player.fovT = clamp(player.fovT * k, 28, 74); }, { passive: false });
  addEventListener('blur', () => { player.keys.clear(); player.joy = [0, 0]; J(null); });
  return { coast(dt) { if (P.size || H.mode() !== 'orbit' || app.reduce) return; const k = Math.exp(-dt * 4.2); vel = vel.map(v => v * k); if (Math.abs(vel[0]) + Math.abs(vel[1]) > .01) { O.yaw -= vel[0] * dt * 60 * .9; O.pitch = clamp(O.pitch + vel[1] * dt * 60 * .5, ...H.limits().pitch); } }, held: () => P.size > 0, halt() { vel = [0, 0]; } };
}
