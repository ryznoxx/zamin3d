// Which rooms can be seen: walk through open doors and windows, narrowing the view to each opening.
import { ROOMS, OPEN, STAIRS, LEV, ORDER, XL, XR, IZ, CZ, P, HP } from './plan.js';
import { project } from './engine/math.js';

export const CELLS = new Map();
for (const r of ROOMS) CELLS.set(r.id, { id: r.id, st: r.st, x0: r.x0, x1: r.x1, z0: r.z0, z1: r.z1, y0: LEV[r.st].y, y1: LEV[r.st].y + LEV[r.st].H, links: [], type: r.type });
for (const s of STAIRS) for (const st of ORDER) CELLS.set('st' + s.id + st, { id: 'st' + s.id + st, st, x0: s.x0, x1: s.x1, z0: -IZ, z1: -CZ, y0: LEV[st].y, y1: LEV[st].y + LEV[st].H + .3, links: [], stair: s.id, type: 'stair' });
CELLS.set('x', { id: 'x', st: 'x', links: [] });
const near = (o, side) => { const m = (o.a0 + o.a1) / 2; for (const c of CELLS.values()) { if (c.st !== o.st) continue; if (o.ax === 'z') { if (m > c.x0 && m < c.x1 && Math.abs((side > 0 ? c.z0 : c.z1) - o.c) < .4) return c; } else if (m > c.z0 && m < c.z1 && Math.abs((side > 0 ? c.x0 : c.x1) - o.c) < .4) return c; } return CELLS.get('x'); };
export const LINKS = OPEN.map((o, i) => { const a = near(o, -1), b = near(o, 1), y = LEV[o.st].y, l = { o, i, a, b, y0: y + o.y0, y1: y + (o.full ? LEV[o.st].H : o.y1), win: ['win', 'shop', 'low'].includes(o.kind), door: null }; a.links.push(l); b.links.push(l); return l; });
for (const s of STAIRS) for (let i = 0; i < 4; i++) { const a = CELLS.get('st' + s.id + ORDER[i]), b = CELLS.get('st' + s.id + ORDER[i + 1]), l = { up: 1, a, b }; a.links.push(l); b.links.push(l); }

export function cellAt(x, y, z) { // y is the eye
  if (y < 15.6) for (const c of CELLS.values()) if (c.id !== 'x' && x > c.x0 - .08 && x < c.x1 + .08 && z > c.z0 - .08 && z < c.z1 + .08 && y > c.y0 && y < c.y1 + .1) return c;
  return CELLS.get('x');
}
function rect(l, vp, eye) {
  const o = l.o, q = o.ax === 'z' ? [[o.a0, l.y0, o.c], [o.a1, l.y0, o.c], [o.a0, l.y1, o.c], [o.a1, l.y1, o.c]] : [[o.c, l.y0, o.a0], [o.c, l.y0, o.a1], [o.c, l.y1, o.a0], [o.c, l.y1, o.a1]]; const d = Math.abs((o.ax === 'z' ? eye[2] : eye[0]) - o.c), e = o.ax === 'z' ? eye[0] : eye[2]; if (d < .5 && e > o.a0 - .4 && e < o.a1 + .4) return [-1, -1, 1, 1];
  let x0 = 9, y0 = 9, x1 = -9, y1 = -9, behind = 0; for (const p of q) { const r = project(vp, p); if (r[3] < .02) { behind++; continue; } x0 = Math.min(x0, r[0]); x1 = Math.max(x1, r[0]); y0 = Math.min(y0, r[1]); y1 = Math.max(y1, r[1]); } if (behind === 4) return null; if (behind) return [-1, -1, 1, 1]; return [Math.max(-1, x0), Math.max(-1, y0), Math.min(1, x1), Math.min(1, y1)];
}
export function visible(cell, eye, vp, isOpen, maxDepth = 7) {
  const seen = new Set([cell.id]), all = [-1, -1, 1, 1], out = { cells: seen, outside: cell.id === 'x', through: new Map([[cell.id, all]]) }, T = out.through, wide = (id, q) => { const a = T.get(id); T.set(id, a ? [Math.min(a[0], q[0]), Math.min(a[1], q[1]), Math.max(a[2], q[2]), Math.max(a[3], q[3])] : q); }; // through: the piece of the screen in which each room shows
  const go = (c, r, d, from) => { if (d > maxDepth) return; for (const l of c.links) { if (l === from) continue; const n = l.a === c ? l.b : l.a; if (l.up) { if (d < 3 && !seen.has(n.id)) { seen.add(n.id); wide(n.id, r); go(n, r, d + 2, l); } continue; } if (!l.win && !isOpen(l)) continue;
    const o = l.o, side = (o.ax === 'z' ? eye[2] : eye[0]) - o.c, toB = l.a === c; if (c.id === 'x' || d === 0) { if (Math.abs(side) > .5 && (toB ? side > 0 : side < 0)) continue; } if (c.id === 'x') { const dx = (o.a0 + o.a1) / 2 - (o.ax === 'z' ? eye[0] : eye[2]); if (Math.hypot(dx, side) > (l.o.kind === 'low' ? 14 : 75)) continue; }
    let q = rect(l, vp, eye); if (!q) continue; q = [Math.max(q[0], r[0]), Math.max(q[1], r[1]), Math.min(q[2], r[2]), Math.min(q[3], r[3])]; if (q[2] - q[0] < .002 || q[3] - q[1] < .002) continue; wide(n.id, q); if (n.id === 'x') { out.outside = true; continue; } seen.add(n.id); go(n, q, d + 1, l); } };
  go(cell, [-1, -1, 1, 1], 0, null); return out;
}
