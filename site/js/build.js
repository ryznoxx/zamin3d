import { Builder } from './core.js';
import { register } from './props.js';
import { buildInterior } from './rooms.js';
import { buildOutside } from './outside.js';

export function build() {
  const B = new Builder(); register(B); const { doors, info, frames } = buildInterior(B); buildOutside(B); B.finish();
  return { B, meta: { doors, frames, rooms: info, solids: B.solids, atlas: B.atlas, vcount: B.vcount } };
}
// interleaved: position f32x3, normal i8x4, uv f32x2, material u8x4, tint u8x4, lightmap or card coordinate u16x2 (36 bytes)
export function pack(p) {
  const n = p.nv, vb = new ArrayBuffer(n * 36), f = new Float32Array(vb), b = new Uint8Array(vb), s = new Uint16Array(vb), i8 = new Int8Array(vb), lo = [1e9, 1e9, 1e9], hi = [-1e9, -1e9, -1e9], xf = p.xf;
  for (let i = 0; i < n; i++) {
    const o = i * 9, q = i * 36; for (let c = 0; c < 3; c++) f[o + c] = p.pos[i * 3 + c]; i8[q + 12] = p.nrm[i * 4]; i8[q + 13] = p.nrm[i * 4 + 1]; i8[q + 14] = p.nrm[i * 4 + 2]; f[o + 4] = p.uv[i * 2]; f[o + 5] = p.uv[i * 2 + 1]; for (let c = 0; c < 4; c++) { b[q + 24 + c] = p.mat[i * 4 + c]; b[q + 28 + c] = p.tint[i * 4 + c]; }
    if (p.lmu) { s[i * 18 + 16] = p.lmu[i * 2]; s[i * 18 + 17] = p.lmu[i * 2 + 1]; } else { s[i * 18 + 16] = Math.max(0, Math.min(1, p.lm[i * 2])) * 65535; s[i * 18 + 17] = Math.max(0, Math.min(1, p.lm[i * 2 + 1])) * 65535; }
    let x = p.pos[i * 3], y = p.pos[i * 3 + 1], z = p.pos[i * 3 + 2]; if (xf) { x += xf[9]; y += xf[10]; z += xf[11]; } if (x < lo[0]) lo[0] = x; if (y < lo[1]) lo[1] = y; if (z < lo[2]) lo[2] = z; if (x > hi[0]) hi[0] = x; if (y > hi[1]) hi[1] = y; if (z > hi[2]) hi[2] = z;
  }
  if (xf) for (const c of [0, 2]) { lo[c] = xf[9 + c] - 1.1; hi[c] = xf[9 + c] + 1.1; }
  return { key: p.key, st: p.st, room: p.room, kind: p.kind, nv: n, ni: p.ni, vbase: p.vbase ?? -1, xf: xf || null, lo, hi, vb, ib: n < 65536 ? new Uint16Array(p.idx.subarray(0, p.ni)) : new Uint32Array(p.idx.subarray(0, p.ni)) };
}
