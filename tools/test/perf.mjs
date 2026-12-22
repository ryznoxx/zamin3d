// What one frame costs: draw calls, triangles and script time per place, for a phone (light quality) or a computer (full quality).
// node tools/test/perf.mjs <phone|desk>      Script time is measured with the GL calls stubbed out and the processor slowed down 4 times.
import { open } from './lib.mjs';
const phone = (process.argv[2] || 'phone') === 'phone', P = await open({ w: phone ? 390 : 1440, h: phone ? 844 : 900, dpr: phone ? 3 : 1, touch: phone, query: 'still=1&q=' + (phone ? 'low' : 'high') }), { pg } = P; await P.ready(); console.log('ready after', Date.now() - P.t0, 'ms');
await pg.evaluate(() => {
  const a = zamin.app, gl = a.r.gl, f = a.frame.bind(a); a.frame = () => { }; window.C = { n: 0, t: 0, p: 0, tex: 0, u: 0 }; const G = WebGL2RenderingContext.prototype; const tri = (m, c) => m === gl.TRIANGLES ? c / 3 : c - 2;
  gl.drawElements = (m, c) => { C.n++; C.t += tri(m, c); }; gl.drawArrays = (m, s, c) => { C.n++; C.t += tri(m, c); }; gl.drawArraysInstanced = (m, s, c, i) => { C.n++; C.t += tri(m, c) * i; }; gl.drawElementsInstanced = (m, c, t, o, i) => { C.n++; C.t += tri(m, c) * i; }; const up = G.useProgram; gl.useProgram = p => { C.p++; up.call(gl, p); }; const bt = G.bindTexture; gl.bindTexture = (a, b) => { C.tex++; bt.call(gl, a, b); };
  window.measure = n => { for (let i = 0; i < 4; i++) f(.016); C.n = C.t = C.p = C.tex = 0; const S = []; for (let i = 0; i < n; i++) { const t = performance.now(); f(.016); S.push(performance.now() - t); } S.sort((x, y) => x - y); const r = q => Math.round(q / n); return { calls: r(C.n), ktris: Math.round(C.t / n / 1000), programs: r(C.p), textures: r(C.tex), ms: +S[n >> 1].toFixed(2), worst: +S[n - 1].toFixed(1) }; };
});
const cdp = await P.cx.newCDPSession(pg); await cdp.send('Emulation.setCPUThrottlingRate', { rate: 4 });
const L = [['home', 'zamin.setMode("home")'], ['front yard', 'zamin.visit("lobby"); zamin.player.place(9.5, 26, "0", 0, 0)'], ...['lobby', 'hall1', 'director', 'london', 'hall2', 'c1b', 'hall3', 'it', 'robot', 'c7a', 'dance', 'c10a', 'canteen', 'event', 'sambo'].map(i => [i, `zamin.visit("${i}")`]), ['floors', 'zamin.setMode("floors"); zamin.app.mode = "orbit"; zamin.app.open = 1; zamin.app.floorSel = null'], ['one floor', 'zamin.app.floorSel = "3"']];
for (const [n, c] of L) console.log(n.padEnd(11), JSON.stringify(await pg.evaluate(c => { (0, eval)(c); return measure(24); }, c)).replace(/["{}]/g, '').replace(/,/g, '  '));
console.log('done in', ((Date.now() - P.t0) / 1000).toFixed(0), 's', P.log.filter(l => !/ReadPixels|GPU stall/.test(l)).slice(0, 3)); await P.close();
