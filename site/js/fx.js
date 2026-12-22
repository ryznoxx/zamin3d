// Small things that move: the gold stars and the ring that marks where a tap will take you.
import { Builder, mat, L, F } from './core.js';
import { pack } from './build.js';

export function fxParts() {
  const B = new Builder(), gold = mat(L.paint, 1, '#ffbe2e', .22, 0, F.METAL | F.EMIS, .55), mark = mat(L.paint, 1, '#ffffff', .5, 0, F.EMIS, 1.3), out = [];
  B.use('fx', 'star', 'prop'); const p = []; for (let i = 0; i < 10; i++) { const a = -Math.PI / 2 + i * Math.PI / 5, r = i % 2 ? .072 : .17; p.push([Math.cos(a) * r, -Math.sin(a) * r]); }
  for (const s of [1, -1]) for (let i = 0; i < 10; i++) { // ten facets a side, each with its own normal
    const a = p[i], b = p[(i + 1) % 10], z = s * .055, u = [a[0], a[1], -z], v = [b[0], b[1], -z], n = [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]], l = Math.hypot(...n) * Math.sign(n[2] * s || 1); for (let c = 0; c < 3; c++) n[c] /= l;
    const q = [B.vert(0, 0, z, ...n, 0, 0, gold), B.vert(a[0], a[1], 0, ...n, 0, 0, gold), B.vert(b[0], b[1], 0, ...n, 0, 0, gold)]; const w = (a[0] * b[1] - a[1] * b[0]) * s > 0; w ? B.tri(q[0], q[1], q[2]) : B.tri(q[0], q[2], q[1]); }
  out.push(pack(B.part)); B.use('fx', 'ring', 'prop'); const N = 40; for (let i = 0; i < N; i++) { const a = i / N * Math.PI * 2, b = (i + 1) / N * Math.PI * 2, q = [[.2, a], [.2, b], [.25, b], [.25, a]].map(([r, t]) => B.vert(Math.cos(t) * r, 0, Math.sin(t) * r, 0, 1, 0, 0, 0, mark)); B.quadI(q[0], q[1], q[2], q[3]); }
  out.push(pack(B.part)); return out;
}
