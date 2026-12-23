// Writes the scene for the light baker: node export.mjs <outDir>
import fs from 'fs'; import { build } from '../../site/js/build.js'; import { F } from '../../site/js/core.js'; import { OPEN, LEV } from '../../site/js/plan.js';
const out = process.argv[2]; fs.mkdirSync(out, { recursive: true }); const { B, meta } = build(), ST = ['b', '1', '2', '3', '4', 'x']; const pos = [], leafPos = [], info = [], leafInfo = [], uvs = [], shells = {}, verts = {}; for (const s of ST) { shells[s] = []; verts[s] = { p: new Float32Array((B.vcount[s] || 0) * 3), n: new Float32Array((B.vcount[s] || 0) * 3), k: new Uint8Array(B.vcount[s] || 0), nb: [] }; }
const shut = new Set(meta.doors.filter(d => d.shut).map(d => d.st + '|' + d.key));
for (const p of B.parts.values()) {
  if (!p.ni) continue; const xf = p.xf, w = xf ? i => { const x = p.pos[i * 3], y = p.pos[i * 3 + 1], z = p.pos[i * 3 + 2]; return [0, 1, 2].map(c => xf[c] * x + xf[3 + c] * y + xf[6 + c] * z + xf[9 + c]); } : i => [p.pos[i * 3], p.pos[i * 3 + 1], p.pos[i * 3 + 2]], wn = i => { const x = p.nrm[i * 4] / 127, y = p.nrm[i * 4 + 1] / 127, z = p.nrm[i * 4 + 2] / 127; return xf ? [0, 1, 2].map(c => xf[c] * x + xf[3 + c] * y + xf[6 + c] * z) : [x, y, z]; };
  const dec = p.dec || [], isDec = i => dec.some(d => i >= d[0] && i < d[1]), solid = p.kind === 'shell' || p.kind === 'prop' || p.kind === 'leaf' || (p.kind === 'dyn' && shut.has(p.st + '|' + p.room)); const A = p.kind === 'shell' ? B.atlas[p.st] : null;
  let cen = null, cnt = null; if (!A && p.kind !== 'glass') { cen = new Float64Array(p.nv * 3); cnt = new Uint16Array(p.nv); }
  for (let i = 0; i < p.ni; i += 3) {
    const a = p.idx[i], b = p.idx[i + 1], c = p.idx[i + 2], P = [w(a), w(b), w(c)], fl = p.mat[a * 4 + 1], d = isDec(i);
    if (cen) { const m = [0, 1, 2].map(k => (P[0][k] + P[1][k] + P[2][k]) / 3); for (const q of [a, b, c]) { cnt[q]++; for (let k = 0; k < 3; k++) cen[q * 3 + k] += m[k]; } verts[p.st].nb.push(p.vbase + a, p.vbase + b, p.vbase + c); }
    if (solid && !d && !((fl & F.CUT) && p.kind !== 'leaf')) { const leaf = p.kind === 'leaf'; (leaf ? leafPos : pos).push(...P[0], ...P[1], ...P[2]); (leaf ? leafInfo : info).push(p.mat[a * 4], fl, 0, 0, p.tint[a * 4], p.tint[a * 4 + 1], p.tint[a * 4 + 2], 0); if (!leaf) uvs.push(p.uv[a * 2], p.uv[a * 2 + 1], p.uv[b * 2], p.uv[b * 2 + 1], p.uv[c * 2], p.uv[c * 2 + 1]); }
    if (A && !d) { const N = [wn(a), wn(b), wn(c)], q = [a, b, c].map(v => [p.lmu[v * 2] / 65535 * A.w, p.lmu[v * 2 + 1] / 65535 * A.h]); shells[p.st].push(...P[0], ...P[1], ...P[2], ...N[0], ...N[1], ...N[2], ...q[0], ...q[1], ...q[2]); }
  }
  if (cen) { const V = verts[p.st]; for (let i = 0; i < p.nv; i++) { const j = p.vbase + i, P = w(i), N = wn(i); let k = 0; if (cnt[i]) { const d = [0, 1, 2].map(c => cen[i * 3 + c] / cnt[i] - P[c]), g = d[0] * N[0] + d[1] * N[1] + d[2] * N[2]; for (let c = 0; c < 3; c++) d[c] -= N[c] * g; const l = Math.hypot(...d); k = l ? Math.min(.25, .05 / l) : 0; for (let c = 0; c < 3; c++) P[c] += d[c] * k; } for (let c = 0; c < 3; c++) { V.p[j * 3 + c] = P[c]; V.n[j * 3 + c] = N[c]; } V.k[j] = p.kind === 'cap' ? 2 : p.kind === 'leaf' ? 1 : 0; } }
}
const wr = (n, a) => fs.writeFileSync(`${out}/${n}`, Buffer.from(a.buffer, a.byteOffset, a.byteLength)); wr('pos.f32', Float32Array.from(pos)); wr('leaf.f32', Float32Array.from(leafPos)); wr('info.u8', Uint8Array.from(info)); wr('leafinfo.u8', Uint8Array.from(leafInfo)); wr('uv.f32', Float32Array.from(uvs));
for (const s of ST) { wr(`shell-${s}.f32`, Float32Array.from(shells[s])); wr(`vp-${s}.f32`, verts[s].p); wr(`vn-${s}.f32`, verts[s].n); wr(`vk-${s}.u8`, verts[s].k); wr(`vi-${s}.u32`, Uint32Array.from(verts[s].nb)); }
wr('lights.f32', Float32Array.from(B.lights.flatMap(l => [...l.c, ...l.u, ...l.v, ...l.e, l.g === 'ext' ? 1 : 0, ST.indexOf(l.st)])));
// windows and glazed doors, sampled directly as the source of daylight
wr('portals.f32', Float32Array.from(OPEN.filter(o => ['win', 'shop', 'low', 'gdoor'].includes(o.kind)).flatMap(o => [(o.a0 + o.a1) / 2, LEV[o.st].y + (o.y0 + o.y1) / 2, o.c - Math.sign(o.c) * .138, (o.a1 - o.a0) / 2, 0, 0, 0, (o.y1 - o.y0) / 2, 0])));
fs.writeFileSync(`${out}/meta.json`, JSON.stringify({ atlas: B.atlas, vcount: B.vcount, charts: B.charts.map(c => [c.st, c.x, c.y, c.tw, c.th]) })); fs.writeFileSync(`${out}/meta.txt`, ST.map(s => `${s} ${B.atlas[s]?.w || 0} ${B.atlas[s]?.h || 0} ${B.vcount[s] || 0}`).join('\n'));
console.log('tris', pos.length / 9, 'leaf', leafPos.length / 9, 'lights', B.lights.length, JSON.stringify(B.atlas));
