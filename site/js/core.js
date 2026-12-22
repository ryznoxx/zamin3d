// Geometry collector shared by the page and by the light baker (tools/bake). It has no browser dependency:
// both sides run the same code and get the same triangles, so baked light can be matched by index.
import { ARTMAP } from './artmap.js';

export const TAU = Math.PI * 2;
export function rng(seed) {
  let s = seed | 0;
  return () => { s = (s + 0x6D2B79F5) | 0; let t = Math.imul(s ^ s >>> 15, 1 | s); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; };
}
export const L = { paint: 0, plaster: 1, marble: 2, greytile: 3, oak: 4, slat: 5, desk: 6, moss: 7, grid: 8, ribbed: 9, sport: 10, tatami: 11, fabric: 12, concrete: 13, granite: 14, asphalt: 15, paving: 16, brick: 17, grass: 18, roof: 19, foliage: 20, parquet: 21, leather: 22 };
export const LAYERS = 23;
// per-vertex material flags, read by the shader
export const F = { ART: 1, EMIS: 2, METAL: 4, GLOSS: 8, LEAF: 16, SWAY: 32, CUT: 64, LIVE: 128 };

const hex = h => [parseInt(h.slice(1, 3), 16), parseInt(h.slice(3, 5), 16), parseInt(h.slice(5, 7), 16)];
// layer, period in metres (one number or [u, v]), tint, roughness, bump, flags, emissive strength
export const mat = (l, s = 1, t = '#ffffff', r = .7, b = 0, f = 0, e = 1) => ({ l, su: Array.isArray(s) ? s[0] : s, sv: Array.isArray(s) ? s[1] : s, t: hex(t), r, b, f, e });
export const tint = (m, t) => ({ ...m, t: hex(t) });
export const artMat = (name, o = {}) => { const a = ARTMAP[name]; if (!a) throw Error('no drawing ' + name); return { l: a[0], art: a, su: 1, sv: 1, t: hex(o.t || '#ffffff'), r: o.r ?? .55, b: 0, f: F.ART | (a[5] ? F.CUT : 0) | (o.f || 0), e: o.e ?? 1, name }; };
export const artAspect = name => ARTMAP[name][3] / ARTMAP[name][4];

const I34 = [1, 0, 0, 0, 1, 0, 0, 0, 1, 0, 0, 0];               // columns: X axis, Y axis, Z axis, origin
export const mul = (a, b) => {
  const r = new Array(12);
  for (let c = 0; c < 4; c++) for (let i = 0; i < 3; i++) r[c * 3 + i] = a[i] * b[c * 3] + a[3 + i] * b[c * 3 + 1] + a[6 + i] * b[c * 3 + 2] + (c === 3 ? a[9 + i] : 0);
  return r;
};
const rad = d => d * Math.PI / 180;
export const T = (x = 0, y = 0, z = 0) => [1, 0, 0, 0, 1, 0, 0, 0, 1, x, y, z];
export const S = (x, y = x, z = x) => [x, 0, 0, 0, y, 0, 0, 0, z, 0, 0, 0];
export const RY = d => { const c = Math.cos(rad(d)), s = Math.sin(rad(d)); return [c, 0, -s, 0, 1, 0, s, 0, c, 0, 0, 0]; };
export const RX = d => { const c = Math.cos(rad(d)), s = Math.sin(rad(d)); return [1, 0, 0, 0, c, s, 0, -s, c, 0, 0, 0]; };
export const RZ = d => { const c = Math.cos(rad(d)), s = Math.sin(rad(d)); return [c, s, 0, -s, c, 0, 0, 0, 1, 0, 0, 0]; };

class Part {
  constructor(key, st, room, kind) {
    Object.assign(this, { key, st, room, kind, nv: 0, ni: 0 });
    this.cap = 256; this.pos = new Float32Array(768); this.nrm = new Int8Array(1024); this.uv = new Float32Array(512); this.mat = new Uint8Array(1024); this.tint = new Uint8Array(1024); this.lm = new Float32Array(512); this.ch = new Int32Array(256); this.idx = new Uint32Array(1024);
  }
  growV() { this.cap *= 2; for (const [k, n] of [['pos', 3], ['nrm', 4], ['uv', 2], ['mat', 4], ['tint', 4], ['lm', 2], ['ch', 1]]) { const o = this[k], a = new o.constructor(this.cap * n); a.set(o); this[k] = a; } }
  growI() { const a = new Uint32Array(this.idx.length * 2); a.set(this.idx); this.idx = a; }
}

export class Builder {
  constructor() {
    this.parts = new Map(); this.m = I34; this.stack = []; this.charts = []; this.lights = []; this.portals = []; this.solids = []; this.protos = new Map(); this.part = null; this.chart = -1; this.random = rng(12345); this.st = '1'; this.room = ''; this.occluders = [];
  }
  use(st, room, kind) { const k = st + '|' + room + '|' + kind; let p = this.parts.get(k); if (!p) this.parts.set(k, p = new Part(k, st, room, kind)); this.part = p; this.st = st; this.room = room; return p; }
  kind(kind) { return this.use(this.st, this.room, kind); }
  push(...ms) { this.stack.push(this.m); for (const q of ms) this.m = mul(this.m, q); return this; }
  pop() { this.m = this.stack.pop(); return this; }
  at(x, y, z, ry, f) { this.push(T(x, y, z), RY(ry || 0)); f(this); this.pop(); }
  world(x, y, z) { const m = this.m; return [m[0] * x + m[3] * y + m[6] * z + m[9], m[1] * x + m[4] * y + m[7] * z + m[10], m[2] * x + m[5] * y + m[8] * z + m[11]]; }

  vert(x, y, z, nx, ny, nz, u, v, mt, a = 0, b = 0) {
    const p = this.part, m = this.m; if (p.nv === p.cap) p.growV(); const i = p.nv++;
    p.pos[i * 3] = m[0] * x + m[3] * y + m[6] * z + m[9]; p.pos[i * 3 + 1] = m[1] * x + m[4] * y + m[7] * z + m[10]; p.pos[i * 3 + 2] = m[2] * x + m[5] * y + m[8] * z + m[11];
    let X = m[0] * nx + m[3] * ny + m[6] * nz, Y = m[1] * nx + m[4] * ny + m[7] * nz, Z = m[2] * nx + m[5] * ny + m[8] * nz; const l = 127 / (Math.hypot(X, Y, Z) || 1);
    p.nrm[i * 4] = Math.round(X * l); p.nrm[i * 4 + 1] = Math.round(Y * l); p.nrm[i * 4 + 2] = Math.round(Z * l);
    p.uv[i * 2] = u; p.uv[i * 2 + 1] = v; p.mat[i * 4] = mt.l; p.mat[i * 4 + 1] = mt.f; p.mat[i * 4 + 2] = mt.r * 255; p.mat[i * 4 + 3] = mt.b * 100;
    p.tint[i * 4] = mt.t[0]; p.tint[i * 4 + 1] = mt.t[1]; p.tint[i * 4 + 2] = mt.t[2]; p.tint[i * 4 + 3] = Math.min(255, mt.e * 16);
    p.lm[i * 2] = a; p.lm[i * 2 + 1] = b; p.ch[i] = this.chart; return i;
  }
  tri(a, b, c) { const p = this.part; if (p.ni + 3 > p.idx.length) p.growI(); p.idx[p.ni++] = a; p.idx[p.ni++] = b; p.idx[p.ni++] = c; }
  quadI(a, b, c, d) { this.tri(a, b, c); this.tri(a, c, d); }

  // Flat patch: corner o, edge vectors U and V (seen from the front: right and up). uv in metres / period, or an art rectangle.
  patch(o, U, V, mt, { nu = 1, nv = 1, rot = 0, uo, vo, art = [0, 0, 1, 1], chart, s0 = 0, t0 = 0, skin } = {}) { // skin: painted on a wall, so the light baker looks through it
    if (skin) (this.part.dec ||= []).push([this.part.ni, this.part.ni + nu * nv * 6]);
    const lu = Math.hypot(...U), lv = Math.hypot(...V), nx = (U[1] * V[2] - U[2] * V[1]) / (lu * lv), ny = (U[2] * V[0] - U[0] * V[2]) / (lu * lv), nz = (U[0] * V[1] - U[1] * V[0]) / (lu * lv);
    if (uo === undefined) { uo = mt.art ? 0 : this.random(); vo = mt.art ? 0 : this.random(); }
    const old = this.chart; if (chart !== undefined) this.chart = chart; const base = this.part.nv, A = mt.art;
    for (let j = 0; j <= nv; j++) for (let i = 0; i <= nu; i++) {
      const a = i / nu, b = j / nv; let u, v;
      if (A) { u = (A[1] + (art[0] + (art[2] - art[0]) * a) * A[3]) / 2048; v = (A[2] + (1 - (art[1] + (art[3] - art[1]) * b)) * A[4]) / 2048; } else if (rot) { u = uo + b * lv / mt.su; v = vo + a * lu / mt.sv; } else { u = uo + a * lu / mt.su; v = vo - b * lv / mt.sv; }
      this.vert(o[0] + U[0] * a + V[0] * b, o[1] + U[1] * a + V[1] * b, o[2] + U[2] * a + V[2] * b, nx, ny, nz, u, v, mt, chart !== undefined ? s0 + a * lu : a, chart !== undefined ? t0 + b * lv : b);
    }
    for (let j = 0; j < nv; j++) for (let i = 0; i < nu; i++) { const q = base + j * (nu + 1) + i; this.quadI(q, q + 1, q + nu + 2, q + nu + 1); }
    this.chart = old;
  }
  // Box standing on y, centred on cx, cz. o: { t, b, f, k, l, r } per-face material or null, rot: grain along the long side, sub: metres between light samples
  box(cx, y, cz, w, h, d, mt, o = {}) {
    const x0 = cx - w / 2, x1 = cx + w / 2, y1 = y + h, z0 = cz - d / 2, z1 = cz + d / 2, sub = o.sub || .55, n = a => Math.max(1, Math.min(24, Math.round(a / sub))), g = k => o[k] === undefined ? mt : o[k], rot = o.rot ? 1 : 0; let q;
    if (q = g('f')) this.patch([x0, y, z1], [w, 0, 0], [0, h, 0], q, { nu: n(w), nv: n(h), rot });
    if (q = g('k')) this.patch([x1, y, z0], [-w, 0, 0], [0, h, 0], q, { nu: n(w), nv: n(h), rot });
    if (q = g('r')) this.patch([x1, y, z1], [0, 0, -d], [0, h, 0], q, { nu: n(d), nv: n(h), rot: rot && d > h });
    if (q = g('l')) this.patch([x0, y, z0], [0, 0, d], [0, h, 0], q, { nu: n(d), nv: n(h), rot: rot && d > h });
    if (q = g('t')) this.patch([x0, y1, z1], [w, 0, 0], [0, 0, -d], q, { nu: n(w), nv: n(d), rot: o.rot && w >= d ? 1 : 0 });
    if (q = g('b')) this.patch([x0, y, z0], [w, 0, 0], [0, 0, d], q, { nu: n(w), nv: n(d), rot: o.rot && w >= d ? 1 : 0 });
  }
  // Box with softened edges (one chamfer, smooth normals): cushions, chairs, car bodies
  soft(cx, y, cz, w, h, d, c, mt) {
    const X = w / 2, Y = h / 2, Z = d / 2, cy = y + h / 2, id = {}, su = mt.su, sv = mt.sv, uo = this.random(), vo = this.random();
    const v = (ax, sx, sy, sz) => { const k = ax + ',' + sx + ',' + sy + ',' + sz; if (id[k] !== undefined) return id[k]; const px = sx * (ax === 0 ? X : X - c), py = sy * (ax === 1 ? Y : Y - c), pz = sz * (ax === 2 ? Z : Z - c); const u = ax === 0 ? pz : px, q = ax === 1 ? pz : py; return id[k] = this.vert(cx + px, cy + py, cz + pz, ax === 0 ? sx : 0, ax === 1 ? sy : 0, ax === 2 ? sz : 0, uo + u / su, vo - q / sv, mt, .5, .5); };
    const Q = (a, b, e, f, flip) => flip ? this.quadI(a, f, e, b) : this.quadI(a, b, e, f);
    for (const s of [-1, 1]) { Q(v(2, -1, -1, s), v(2, 1, -1, s), v(2, 1, 1, s), v(2, -1, 1, s), s < 0); Q(v(0, s, -1, 1), v(0, s, -1, -1), v(0, s, 1, -1), v(0, s, 1, 1), s < 0); Q(v(1, -1, s, 1), v(1, 1, s, 1), v(1, 1, s, -1), v(1, -1, s, -1), s < 0); }
    for (const a of [-1, 1]) for (const b of [-1, 1]) {
      Q(v(0, a, -1, b), v(0, a, 1, b), v(2, a, 1, b), v(2, a, -1, b), a * b < 0); Q(v(1, -1, a, b), v(2, -1, a, b), v(2, 1, a, b), v(1, 1, a, b), a * b < 0); Q(v(0, a, b, -1), v(0, a, b, 1), v(1, a, b, 1), v(1, a, b, -1), a * b > 0);
      for (const s of [-1, 1]) { const p = [v(0, a, b, s), v(1, a, b, s), v(2, a, b, s)]; a * b * s > 0 ? this.tri(p[0], p[1], p[2]) : this.tri(p[0], p[2], p[1]); }
    }
  }
  cyl(cx, y, cz, r, h, mt, { n = 12, r2 = r, top = 1, bot = 0, nv = 1, cap } = {}) {
    const b = this.part.nv, k = (r - r2) / h, uo = this.random();
    for (let j = 0; j <= nv; j++) for (let i = 0; i <= n; i++) { const a = i / n * TAU, s = Math.sin(a), c = Math.cos(a), R = r + (r2 - r) * j / nv; this.vert(cx + s * R, y + h * j / nv, cz + c * R, s, k, c, uo + i / n * TAU * r / mt.su, -h * j / nv / mt.sv, mt); }
    for (let j = 0; j < nv; j++) for (let i = 0; i < n; i++) { const q = b + j * (n + 1) + i; this.quadI(q, q + 1, q + n + 2, q + n + 1); }
    if (top) this.disc(cx, y + h, cz, r2, cap || mt, n, 1); if (bot) this.disc(cx, y, cz, r, cap || mt, n, -1);
  }
  disc(cx, y, cz, r, mt, n = 16, up = 1) {
    const A = mt.art, uv = (s, c) => A ? [(A[1] + (.5 + s * .5) * A[3]) / 2048, (A[2] + (.5 + c * .5) * A[4]) / 2048] : [s * r / mt.su, c * r / mt.sv], c0 = this.vert(cx, y, cz, 0, up, 0, ...uv(0, 0), mt), b = this.part.nv;
    for (let i = 0; i <= n; i++) { const a = i / n * TAU, s = Math.sin(a), c = Math.cos(a); this.vert(cx + s * r, y, cz + c * r, 0, up, 0, ...uv(s, c), mt); }
    for (let i = 0; i < n; i++) up > 0 ? this.tri(c0, b + i, b + i + 1) : this.tri(c0, b + i + 1, b + i);
  }
  // Pipe along a polyline
  tube(pts, r, mt, n = 6, closed = 0) {
    const N = pts.length, b = this.part.nv; let pu = null;
    for (let i = 0; i < N; i++) {
      const a = pts[i ? i - 1 : closed ? N - 1 : 0], c = pts[i < N - 1 ? i + 1 : closed ? 0 : N - 1]; let t = [c[0] - a[0], c[1] - a[1], c[2] - a[2]]; const l = Math.hypot(...t) || 1; t = t.map(q => q / l);
      let u = pu || (Math.abs(t[1]) < .9 ? [0, 1, 0] : [1, 0, 0]); const k = u[0] * t[0] + u[1] * t[1] + u[2] * t[2]; u = [u[0] - t[0] * k, u[1] - t[1] * k, u[2] - t[2] * k]; let q = Math.hypot(...u); if (q < 1e-3) { u = [t[1], t[2], t[0]]; q = Math.hypot(...u); } u = u.map(e => e / q); pu = u; const w = [t[1] * u[2] - t[2] * u[1], t[2] * u[0] - t[0] * u[2], t[0] * u[1] - t[1] * u[0]], R = Array.isArray(r) ? r[i] : r;
      for (let j = 0; j <= n; j++) { const e = j / n * TAU, s = Math.sin(e), d = Math.cos(e), x = u[0] * d + w[0] * s, y = u[1] * d + w[1] * s, z = u[2] * d + w[2] * s; this.vert(pts[i][0] + x * R, pts[i][1] + y * R, pts[i][2] + z * R, x, y, z, j / n * TAU * R / mt.su, i * .3 / mt.sv, mt, .5, .5); }
    }
    const M = closed ? N : N - 1; for (let i = 0; i < M; i++) for (let j = 0; j < n; j++) { const p = b + i * (n + 1) + j, q = b + ((i + 1) % N) * (n + 1) + j; this.quadI(p, p + 1, q + 1, q); }
  }
  bar(a, b, r, mt, n = 6) { this.tube([a, b], r, mt, n); }
  ball(cx, cy, cz, r, mt, { n = 12, m = 8, sy = 1, wob } = {}) {
    const b = this.part.nv, G = mt.globe; for (let j = 0; j <= m; j++) for (let i = 0; i <= n; i++) { const a = i / n * TAU, e = j / m * Math.PI, s = Math.sin(e), x = Math.sin(a) * s, y = -Math.cos(e), z = Math.cos(a) * s, k = wob ? wob(x, y, z) : 1; this.vert(cx + x * r * k, cy + y * r * sy * k, cz + z * r * k, x, y / sy, z, G ? (G[1] + i / n * G[3]) / 2048 : i / n * TAU * r / mt.su, G ? (G[2] + (1 - j / m) * G[4]) / 2048 : -j / m * Math.PI * r / mt.sv, mt, .5, .5); }
    for (let j = 0; j < m; j++) for (let i = 0; i < n; i++) { const q = b + j * (n + 1) + i; if (j) this.tri(q, q + 1, q + n + 1 + 1); if (j < m - 1) this.tri(q, q + n + 2, q + n + 1); else if (j) this.tri(q, q + n + 2, q + n + 1); }
  }
  lathe(pr, mt, n = 14, cx = 0, cz = 0) {
    const b = this.part.nv, N = pr.length; for (let j = 0; j < N; j++) { const p = pr[Math.max(0, j - 1)], q = pr[Math.min(N - 1, j + 1)]; let nr = q[1] - p[1], ny = p[0] - q[0]; const l = Math.hypot(nr, ny) || 1; nr /= l; ny /= l; for (let i = 0; i <= n; i++) { const a = i / n * TAU, s = Math.sin(a), c = Math.cos(a); this.vert(cx + s * pr[j][0], pr[j][1], cz + c * pr[j][0], s * nr, ny, c * nr, i / n * 1.2 / mt.su, pr[j][1] / mt.sv, mt); } }
    for (let j = 0; j < N - 1; j++) for (let i = 0; i < n; i++) { const q = b + j * (n + 1) + i; this.quadI(q, q + 1, q + n + 2, q + n + 1); }
  }
  // Triangulated outline in the XY plane pushed along +Z: letters, silhouettes
  slab(tris, rim, depth, front, side) {
    for (let i = 0; i < tris.length; i += 6) { const v = k => this.vert(tris[i + k], tris[i + k + 1], depth, 0, 0, 1, tris[i + k] / front.su, tris[i + k + 1] / front.sv, front, .5, .5); const a = v(0), b = v(2), c = v(4); const area = (tris[i + 2] - tris[i]) * (tris[i + 5] - tris[i + 1]) - (tris[i + 3] - tris[i + 1]) * (tris[i + 4] - tris[i]); area > 0 ? this.tri(a, b, c) : this.tri(a, c, b); }
    for (const r of rim) for (let i = 0; i < r.length; i += 2) { const x0 = r[i], y0 = r[i + 1], j = (i + 2) % r.length, x1 = r[j], y1 = r[j + 1]; this.patch([x0, y0, 0], [x1 - x0, y1 - y0, 0], [0, 0, depth], side, {}); }
  }
  // Repeated furniture: built once, copied with a transform (each copy still gets its own baked light)
  proto(name, f) { this.protos.set(name, { f }); }
  put(name, x = 0, y = 0, z = 0, ry = 0, o = {}) {
    const pr = this.protos.get(name); if (!pr) throw Error('no proto ' + name);
    if (!pr.part) { const keep = [this.part, this.m, this.chart]; pr.part = new Part(name, '', '', ''); this.part = pr.part; this.m = I34; this.chart = -1; const r = this.random; this.random = rng(name.length * 77 + name.charCodeAt(0)); pr.f(this); this.random = r; [this.part, this.m, this.chart] = keep; }
    this.push(T(x, y, z), RY(ry)); if (o.s) this.push(Array.isArray(o.s) ? S(...o.s) : S(o.s)); const p = pr.part, m = this.m, q = this.part, b = q.nv; while (q.nv + p.nv > q.cap) q.growV(); while (q.ni + p.ni > q.idx.length) q.growI();
    for (let i = 0; i < p.nv; i++) { const X = p.pos[i * 3], Y = p.pos[i * 3 + 1], Z = p.pos[i * 3 + 2], j = b + i; q.pos[j * 3] = m[0] * X + m[3] * Y + m[6] * Z + m[9]; q.pos[j * 3 + 1] = m[1] * X + m[4] * Y + m[7] * Z + m[10]; q.pos[j * 3 + 2] = m[2] * X + m[5] * Y + m[8] * Z + m[11]; const a = p.nrm[i * 4], c = p.nrm[i * 4 + 1], d = p.nrm[i * 4 + 2]; let nx = m[0] * a + m[3] * c + m[6] * d, ny = m[1] * a + m[4] * c + m[7] * d, nz = m[2] * a + m[5] * c + m[8] * d; const l = 127 / (Math.hypot(nx, ny, nz) || 1); q.nrm[j * 4] = Math.round(nx * l); q.nrm[j * 4 + 1] = Math.round(ny * l); q.nrm[j * 4 + 2] = Math.round(nz * l); }
    q.uv.set(p.uv.subarray(0, p.nv * 2), b * 2); q.mat.set(p.mat.subarray(0, p.nv * 4), b * 4); q.tint.set(p.tint.subarray(0, p.nv * 4), b * 4); q.lm.set(p.lm.subarray(0, p.nv * 2), b * 2); q.ch.fill(-1, b, b + p.nv);
    if (o.t) { const k = hex(o.t), from = o.from ? hex(o.from) : null; for (let i = b; i < b + p.nv; i++) if (!from || (q.tint[i * 4] === from[0] && q.tint[i * 4 + 1] === from[1] && q.tint[i * 4 + 2] === from[2])) { q.tint[i * 4] = k[0]; q.tint[i * 4 + 1] = k[1]; q.tint[i * 4 + 2] = k[2]; } }
    for (let i = 0; i < p.ni; i++) q.idx[q.ni + i] = p.idx[i] + b; q.nv += p.nv; q.ni += p.ni; if (o.s) this.pop(); this.pop();
    if (o.solid) this.block(x, z, o.solid[0], o.solid[1], ry, y);
  }
  // What a walking visitor bumps into: a rectangle on the floor plan
  block(x, z, w, d, ry = 0, y = null, h = 1.2) { const c = Math.abs(Math.cos(rad(ry))), s = Math.abs(Math.sin(rad(ry))), p = this.world(x, 0, z), W = w * c + d * s, D = w * s + d * c, r = Math.abs(this.m[0]) > .7; this.solids.push([this.st, p[0] - (r ? W : D) / 2, p[2] - (r ? D : W) / 2, p[0] + (r ? W : D) / 2, p[2] + (r ? D : W) / 2]); }

  /* ---- light-mapped surfaces ---- */
  newChart(w, h, dens) { const id = this.charts.length; this.charts.push({ st: this.st, w, h, d: dens }); return id; }
  // A rectangle with openings. o: lower-left corner as the viewer sees it, u: unit vector to the viewer's right, v: up.
  // bands: [[t0, t1, material, {rot}]], holes: [[s0, s1, t0, t1]]
  sheet(o, u, v, w, h, bands, holes = [], dens = 14) {
    const chart = this.newChart(w, h, dens), S0 = new Set([0, w]), T0 = new Set([0, h]); for (const q of holes) { S0.add(Math.max(0, q[0])); S0.add(Math.min(w, q[1])); T0.add(Math.max(0, q[2])); T0.add(Math.min(h, q[3])); } for (const b of bands) { T0.add(Math.max(0, b[0])); T0.add(Math.min(h, b[1])); }
    const ss = [...S0].sort((a, b) => a - b), ts = [...T0].sort((a, b) => a - b), uo = this.random(), vo = this.random();
    for (let j = 0; j < ts.length - 1; j++) for (let i = 0; i < ss.length - 1; i++) {
      const s0 = ss[i], s1 = ss[i + 1], t0 = ts[j], t1 = ts[j + 1]; if (s1 - s0 < 1e-4 || t1 - t0 < 1e-4) continue; const sm = (s0 + s1) / 2, tm = (t0 + t1) / 2; if (holes.some(q => sm > q[0] && sm < q[1] && tm > q[2] && tm < q[3])) continue;
      const b = bands.find(q => tm >= q[0] && tm <= q[1]); if (!b || !b[2]) continue; const m = b[2], e = b[3] || {}; let opt;
      if (m.art) opt = { chart, s0, t0, art: [s0 / w, (t0 - b[0]) / (b[1] - b[0]), s1 / w, (t1 - b[0]) / (b[1] - b[0])] }; else opt = { chart, s0, t0, rot: e.rot, uo: (e.uo ?? uo) + (e.rot ? t0 / m.su : s0 / m.su), vo: (e.vo ?? vo) + (e.rot ? s0 / m.sv : -t0 / m.sv) };
      this.patch([o[0] + u[0] * s0 + v[0] * t0, o[1] + u[1] * s0 + v[1] * t0, o[2] + u[2] * s0 + v[2] * t0], u.map(q => q * (s1 - s0)), v.map(q => q * (t1 - t0)), m, opt);
    }
    const n = [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]]; return { o, u, v, n, w, h, chart, holes, st: this.st, room: this.room };
  }
  // Something flat stuck to a sheet: it takes the sheet's own light
  decal(W, s, t, w, h, mt, off = .006, rot) { const o = W.o, u = W.u, v = W.v, n = W.n, q0 = this.part.ni; this.patch([0, 1, 2].map(i => o[i] + u[i] * s + v[i] * t + n[i] * off), u.map(q => q * w), v.map(q => q * h), mt, { chart: W.chart, s0: s, t0: t, rot }); (this.part.dec ||= []).push([q0, this.part.ni]); }
  // Local frame on a sheet: x right, y up, z out of the wall
  on(W, s, t, f) { const o = W.o, u = W.u, v = W.v, n = W.n; this.push([...u, ...v, ...n, ...[0, 1, 2].map(i => o[i] + u[i] * s + v[i] * t)]); f(this); this.pop(); }

  // Linear or flat lamp: c centre, U and V half-size vectors, facing U x V. group: which switch it hangs on
  lamp(c, U, V, power, color = [1, .97, .92], group = 'led') { const w = (x, y, z) => { const m = this.m; return [m[0] * x + m[3] * y + m[6] * z, m[1] * x + m[4] * y + m[7] * z, m[2] * x + m[5] * y + m[8] * z]; }; this.lights.push({ st: this.st, room: this.room, c: this.world(...c), u: w(...U), v: w(...V), e: color.map(q => q * power), g: group }); }

  /* ---- finishing: lightmap atlas per storey, vertex-light offsets ---- */
  finish(sizes = {}) {
    this.atlas = {}; const by = {}; this.charts.forEach((c, i) => (by[c.st] ||= []).push(i));
    for (const st in by) {
      const W = sizes[st] || 2048; let H; const ids = by[st]; for (const i of ids) { const c = this.charts[i]; c.tw = Math.max(2, Math.ceil(c.w * c.d)) + 4; c.th = Math.max(2, Math.ceil(c.h * c.d)) + 4; c.flip = c.th > c.tw && c.th <= W; if (c.flip) [c.tw, c.th] = [c.th, c.tw]; }
      ids.sort((a, b) => this.charts[b].th - this.charts[a].th || this.charts[b].tw - this.charts[a].tw || a - b); let sky = [[0, 0, W]]; H = 0;
      for (const i of ids) { const c = this.charts[i], w = c.tw; let best = null; for (let k = 0; k < sky.length; k++) { const x = sky[k][0]; if (x + w > W) break; let y = 0, rem = w, j = k; while (rem > 0) { y = Math.max(y, sky[j][1]); rem -= sky[j][2]; j++; } if (!best || y < best[1]) best = [x, y]; } const [bx, y] = best, cut = bx + w, out = []; for (const s of sky) { const e = s[0] + s[2]; if (e <= bx || s[0] >= cut) out.push(s); else { if (s[0] < bx) out.push([s[0], s[1], bx - s[0]]); if (e > cut) out.push([cut, s[1], e - cut]); } } out.push([bx, y + c.th, w]); out.sort((a, b) => a[0] - b[0]); sky = out; c.x = bx; c.y = y; H = Math.max(H, y + c.th); }
      H = Math.ceil(H / 64) * 64; this.atlas[st] = { w: W, h: H, use: ids.reduce((s, i) => s + this.charts[i].tw * this.charts[i].th, 0) / W / H };
    }
    this.vcount = {};
    for (const p of this.parts.values()) {
      if (p.kind === 'shell') { const A = this.atlas[p.st], o = p.lmu = new Uint16Array(p.nv * 2); for (let i = 0; i < p.nv; i++) { const c = this.charts[p.ch[i]]; let a = 2 + p.lm[i * 2] / c.w * ((c.flip ? c.th : c.tw) - 4), b = 2 + p.lm[i * 2 + 1] / c.h * ((c.flip ? c.tw : c.th) - 4); if (c.flip) [a, b] = [b, a]; o[i * 2] = Math.round((c.x + a) / A.w * 65535); o[i * 2 + 1] = Math.round((c.y + b) / A.h * 65535); } }
      else if (p.kind !== 'glass') { p.vbase = this.vcount[p.st] || 0; this.vcount[p.st] = p.vbase + p.nv; }
    }
    return this;
  }
}
