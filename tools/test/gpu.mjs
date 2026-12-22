// What the picture costs to draw, pass by pass. Here the processor plays the graphics card, so only the proportions mean something.
// node tools/test/gpu.mjs <low|mid|high> [width height] [place,place…]
import { open } from './lib.mjs';
const [tier = 'low', w = 720, h = 405, only] = process.argv.slice(2), P = await open({ w: +w, h: +h, dpr: 1, query: 'still=1&q=' + tier }), { pg } = P; await P.ready();
await pg.evaluate(() => {
  const a = zamin.app, r = a.r, gl = r.gl, f = a.frame.bind(a), px = new Uint8Array(4); a.frame = () => { }; const sync = () => { gl.bindFramebuffer(gl.READ_FRAMEBUFFER, null); gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, px); };
  const T = {}; let nest = null; const wrap = (o, k, name) => { const g = o[k]; o[k] = function (...q) { if (nest) return g.apply(this, q); const n = name(q); sync(); const t = performance.now(); nest = n; const v = g.apply(this, q); nest = null; sync(); T[n] = (T[n] || 0) + performance.now() - t; return v; }; };
  wrap(r, 'scene', q => q[4] === 1 ? 'probe' : q[4] === 2 ? 'mirror' : 'main'); wrap(r, 'shadows', () => 'shadow');
  window.cost = n => { for (let i = 0; i < 3; i++) { a.snap = true; f(.016); } for (const k in T) delete T[k]; const S = []; for (let i = 0; i < n; i++) { sync(); const t = performance.now(); f(.016); sync(); S.push(performance.now() - t); } S.sort((x, y) => x - y); const o = { all: +S[n >> 1].toFixed(1) }; let s = 0; for (const k in T) { o[k] = +(T[k] / n).toFixed(1); s += T[k] / n; } o.post = +(S.reduce((x, y) => x + y, 0) / n - s).toFixed(1); return o; };
});
const L = [['home', 'zamin.setMode("home")'], ['front yard', 'zamin.visit("lobby"); zamin.player.place(9.5, 26, "0", 0, 0)'], ...['lobby', 'hall2', 'c1b', 'it', 'dance', 'canteen'].map(i => [i, `zamin.visit("${i}")`]), ['floors', 'zamin.setMode("floors"); zamin.app.mode = "orbit"; zamin.app.open = 1; zamin.app.floorSel = null']];
for (const [n, c] of L) if (!only || only.split(',').includes(n)) console.log(tier.padEnd(5), n.padEnd(11), JSON.stringify(await pg.evaluate(c => { (0, eval)(c); return cost(5); }, c)).replace(/["{}]/g, '').replace(/,/g, '  '));
console.log(P.log.filter(l => !/ReadPixels|GPU stall/.test(l)).slice(0, 3)); await P.close();
