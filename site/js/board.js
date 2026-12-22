// Writing on the class boards: a finger or the mouse is followed onto the board in the room, strokes go to a canvas laid over it.
import { dot, sub, cross, norm } from './engine/math.js';
import { ROOMS } from './plan.js';

const KIND = { primary: [4.15, .98, 3, 1.2, 1], senior: [4.35, 1, 3, 1.2, 0], it: [null, 1, 2.4, 1.2, 0] };
const CHALK = [['white', '#f6f6f0'], ['yellow', '#ffe07a'], ['pink', '#ffa6bd'], ['sky', '#9fd6ff']], PEN = [['black', '#23262e'], ['blue', '#1d4fc4'], ['red', '#d2342f'], ['green', '#1f9150']];

export class Boards {
  constructor(app) { this.a = app; this.all = new Map(); this.cur = null; }
  has(id) { return !!KIND[ROOMS.find(r => r.id === id)?.type]; }
  // the board of a room: its lower left corner, both edges, and where to stand
  spec(id) {
    const r = this.a.rooms.get(id), k = KIND[ROOMS.find(q => q.id === id).type], [s0, t, w, h, chalk] = k, D = r.iz1 - r.iz0, s = s0 === null ? .5 : D - s0, front = r.z0 > 0 || r.iz0 > 0, y = r.y + t, off = .032, o = front ? [r.ix0 + off, y, r.iz0 + D - s] : [r.ix1 - off, y, r.iz1 - D + s], u = [0, 0, front ? -w : w], v = [0, h, 0]; return { id, o, u, v, w, h, chalk: !!chalk, n: front ? [1, 0, 0] : [-1, 0, 0], yaw: front ? -90 : 90, inks: chalk ? CHALK : PEN };
  }
  // far enough back for the board to fill the screen
  stand(q, aspect, fovY, below) { const t = Math.tan(fovY / 2), part = aspect < .8 ? .7 : 1, wide = q.w * part * 1.08 / 2 / (t * aspect), tall = q.h * 1.45 / 2 / t, d = Math.min(5.2, Math.max(wide, tall, 1.3)), m = part < 1 ? .5 * part + .02 : .5; return { eye: [q.o[0] + q.n[0] * d, q.o[1] + q.h * .5 - below * d * t, q.o[2] + q.u[2] * m], yaw: q.yaw, pitch: 0 }; }
  open(id) { let b = this.all.get(id); if (!b) { const q = this.spec(id), W = this.a.q.level ? 1536 : 1024, c = document.createElement('canvas'); c.width = W; c.height = Math.round(W * q.h / q.w); b = { ...q, canvas: c, g: c.getContext('2d'), dirty: true, light: q.chalk ? .62 : .74, ink: q.inks[0][0], used: false }; this.all.set(id, b); } this.cur = b; this.a.S.board = b; return b; }
  // shows what was written earlier when the visitor comes back
  see(id) { const b = this.all.get(id); this.a.S.board = b?.used || (b && b === this.cur && this.on) ? b : null; }
  uv(px, py) { const b = this.cur, { o, d } = this.a.ray(px, py), k = dot(d, b.n); if (k > -1e-3) return null; const t = dot(sub(b.o, o), b.n) / k; if (t < 0) return null; const p = sub([o[0] + d[0] * t, o[1] + d[1] * t, o[2] + d[2] * t], b.o); return [dot(p, b.u) / (b.w * b.w), dot(p, b.v) / (b.h * b.h)]; }
  down(px, py) { const q = this.uv(px, py); this.last = null; if (!q || q[0] < 0 || q[0] > 1 || q[1] < 0 || q[1] > 1) return false; this.pen = true; this.move(px, py); return true; }
  move(px, py) { if (!this.pen) return 0; const q = this.uv(px, py), b = this.cur; if (!q) return 0; const x = q[0] * b.canvas.width, y = (1 - q[1]) * b.canvas.height, p = this.last || [x - .5, y]; this.last = [x, y]; this.line(p[0], p[1], x, y); return Math.hypot(x - p[0], y - p[1]); }
  up() { this.pen = false; this.last = null; }
  line(x0, y0, x1, y1) {
    const b = this.cur, g = b.g, c = b.inks.find(i => i[0] === b.ink)[1], k = b.canvas.width / 1536; b.used = true; b.dirty = true;
    if (!b.chalk) { g.globalCompositeOperation = 'source-over'; g.globalAlpha = .95; g.strokeStyle = c; g.lineWidth = 9 * k; g.lineCap = g.lineJoin = 'round'; g.beginPath(); g.moveTo(x0, y0); g.lineTo(x1, y1); g.stroke(); g.globalAlpha = 1; return; }
    const s = this.stamp(c), R = 7.5 * k, l = Math.hypot(x1 - x0, y1 - y0), n = Math.max(1, Math.ceil(l / (2.1 * k))); for (let i = 0; i < n; i++) { const t = (i + .5) / n, a = Math.random() * 6.3, x = x0 + (x1 - x0) * t, y = y0 + (y1 - y0) * t; g.setTransform(Math.cos(a) * R / 24, Math.sin(a) * R / 24, -Math.sin(a) * R / 24, Math.cos(a) * R / 24, x, y); g.globalAlpha = .34; g.drawImage(s, -24, -24); } g.setTransform(1, 0, 0, 1, 0, 0); g.globalAlpha = 1;
  }
  stamp(c) { this.st ||= {}; if (this.st[c]) return this.st[c]; const m = document.createElement('canvas'); m.width = m.height = 48; const g = m.getContext('2d'); g.fillStyle = c; for (let i = 0; i < 260; i++) { const a = Math.random() * 6.3, r = 23 * Math.sqrt(Math.random()), w = 1 + Math.random() * 3.2; g.globalAlpha = .35 + Math.random() * .65; g.fillRect(24 + Math.cos(a) * r - w / 2, 24 + Math.sin(a) * r - w / 2, w, w); } return this.st[c] = m; }
  // the board after the cloth: its own colour with faint swirls of dust
  clean(b) {
    if (b.fresh) return b.fresh; const m = document.createElement('canvas'), W = m.width = b.canvas.width, H = m.height = b.canvas.height, g = m.getContext('2d'); g.fillStyle = b.chalk ? '#254f3f' : '#ececea'; g.fillRect(0, 0, W, H); if (!b.chalk) return b.fresh = m;
    for (let i = 0; i < 46; i++) { const x = Math.random() * W, y = Math.random() * H, r = H * (.12 + Math.random() * .34), k = 1.6 + Math.random() * 3, up = i % 3; g.setTransform(k, 0, 0, 1, x, y); g.rotate((Math.random() - .5) * .5); const q = g.createRadialGradient(0, 0, 0, 0, 0, r), c = up ? '214,232,222' : '16,48,36', a = up ? .035 + Math.random() * .05 : .10; q.addColorStop(0, `rgba(${c},${a})`); q.addColorStop(.6, `rgba(${c},${a * .55})`); q.addColorStop(1, `rgba(${c},0)`); g.fillStyle = q; g.fillRect(-r, -r, 2 * r, 2 * r); } g.setTransform(1, 0, 0, 1, 0, 0); return b.fresh = m;
  }
  // a damp cloth from left to right: the lesson that was on the board goes too
  wipe() { const b = this.cur, g = b.g, W = b.canvas.width, H = b.canvas.height, m = this.clean(b), t0 = performance.now(); let x = 0; b.used = true; this.up(); const step = () => { const u = Math.min(1, (performance.now() - t0) / 520), n = Math.round(W * u); g.globalAlpha = 1; g.globalCompositeOperation = 'source-over'; if (n > x) g.drawImage(m, x, 0, n - x, H, x, 0, n - x, H); x = n; b.dirty = true; if (u < 1) requestAnimationFrame(step); }; step(); }
}
