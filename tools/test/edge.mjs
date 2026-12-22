// The less usual ways into the page: links with a room, less motion, a reload by a new version, and things going wrong.
// node tools/test/edge.mjs <hash|reduce|hot|fail> [picture folder]
import { open } from './lib.mjs';
const [, , what = 'hash', dir = ''] = process.argv; let bad = 0, n = 0; const t0 = Date.now();
const ok = (name, v, extra = '') => { n++; if (!v) bad++; console.log((v ? 'ok   ' : 'FAIL ') + what + ': ' + name + (extra !== '' ? '  [' + (typeof extra === 'string' ? extra : JSON.stringify(extra)) + ']' : '')); };
const mode = (P, m, ms = 50000) => P.pg.waitForFunction(m => document.documentElement.dataset.mode === m, m, { timeout: ms, polling: 60 }).then(() => true, () => false);
const idle = P => P.pg.evaluate(() => { const r = zamin.app.r; for (const k of ['frame', 'shadows', 'capture']) r[k] = () => { }; });
const st = P => P.pg.evaluate(() => ({ mode: document.documentElement.dataset.mode, cell: zamin.app.cell?.id, x: +zamin.player.w.x.toFixed(1), z: +zamin.player.w.z.toFixed(1), y: +zamin.player.w.y.toFixed(1), hour: +zamin.app.hour.toFixed(1), open: zamin.app.open, floor: zamin.app.floorSel, stars: zamin.page.got.size, lang: document.documentElement.lang, hash: location.hash }));
const clean = P => P.log.filter(l => !/ReadPixels|GPU stall/.test(l)), still = P => P.pg.waitForFunction(() => !zamin.dir.busy && zamin.dir.dark === 0 && !zamin.player.path, null, { timeout: 15000, polling: 60 }).then(() => true, () => false);
if (what === 'hash') {
  const P = await open({ query: 'q=low', hash: 'it', store: { help: '1' } }); ok('#it opens in the IT room', await mode(P, 'walk')); await idle(P); await P.pg.waitForTimeout(300); let a = await st(P); ok('stands in the IT room', a.cell === 'it' && a.hash === '#it', a);
  await P.pg.evaluate(() => { location.hash = 'c5a'; }); await P.pg.waitForTimeout(400); await still(P); await P.pg.waitForTimeout(300); a = await st(P); ok('another link moves the visitor', a.cell === 'c5a', a);
  await P.pg.evaluate(() => { zamin.player.place(8, 0, '3', 90, 0); }); await P.pg.waitForTimeout(500); a = await st(P); ok('walking changes the address, not the place', a.cell === 'hall3' && a.hash === '#hall3', a); await P.pg.evaluate(() => { location.hash = 'nowhere'; }); await P.pg.waitForTimeout(400); a = await st(P); ok('an unknown link changes nothing', a.cell === 'hall3', a);
  await P.pg.click('#b-out'); ok('home again', await mode(P, 'home', 6000)); a = await st(P); ok('the address is empty at home', a.hash === '', a); ok('console clean', !clean(P).length, clean(P).slice(0, 3)); await P.close();
  const T = await open({ query: 'q=low', hash: 'tour', store: { help: '1' } }); ok('#tour starts the tour', await mode(T, 'tour')); ok('console clean', !clean(T).length, clean(T).slice(0, 3)); await T.close();
}
if (what === 'reduce') {
  const P = await open({ query: 'q=low', reduce: true, store: { help: '1' } }); const s = Date.now(); ok('home without a flight', await mode(P, 'home')); await idle(P); let a = await st(P); ok('it is morning', a.hour === 10.3, [a, Date.now() - s]);
  const y = await P.pg.evaluate(() => zamin.app.orbit.yaw); await P.pg.waitForTimeout(3200); ok('the picture stands still', y === await P.pg.evaluate(() => zamin.app.orbit.yaw));
  await P.pg.click('#b-floors'); await P.pg.waitForTimeout(200); a = await st(P); ok('floors open at once', a.mode === 'floors' && a.open === 1, a); await P.pg.click('#lift button:nth-child(3)'); await P.pg.waitForTimeout(150); a = await st(P); ok('one storey at once', a.floor === '3', a);
  await P.pg.click('#b-out'); ok('folds back', await mode(P, 'home', 6000)); await still(P); await P.pg.click('#b-enter'); ok('walks in', await mode(P, 'walk', 6000)); await still(P); a = await st(P); ok('in the lobby', a.cell === 'lobby', a);
  await P.pg.evaluate(() => zamin.visit('vest1')); await P.pg.waitForTimeout(300); await P.pg.click('#acts [data-a=up]'); await P.pg.waitForTimeout(400); await still(P); a = await st(P); ok('stairs work', a.y > 4, a);
  await P.pg.click('#b-out'); await mode(P, 'home', 6000); await still(P); await P.pg.click('#b-tour'); ok('tour works', await mode(P, 'tour', 5000)); await P.pg.waitForTimeout(1500); const c = await P.pg.evaluate(() => [...zamin.app.cam.eye, zamin.app.cam.yaw]); await P.pg.waitForTimeout(900); ok('tour pictures stand still', JSON.stringify(c) === JSON.stringify(await P.pg.evaluate(() => [...zamin.app.cam.eye, zamin.app.cam.yaw]))); ok('console clean', !clean(P).length, clean(P).slice(0, 3)); await P.close();
}
if (what === 'hot') {
  // stands in for the viewer's own script, which hands the state over from the old version to the new one
  const go = async (data, wait) => { const P = await open({ query: 'q=low', store: { help: '1' } }); await P.cx.addInitScript(d => { window.claude = { hot: { data: d || {}, ready: f => f(d || {}), snapshot: f => { window.snap = f; } } }; }, data); await P.pg.reload({ waitUntil: 'domcontentloaded' }); await P.ready(); await idle(P); if (!data) { await mode(P, 'fly', 5000); await P.pg.waitForTimeout(1200); await P.pg.evaluate(() => zamin.dir.finish()); } ok('opens in ' + wait, await mode(P, wait, 9000)); await P.pg.waitForTimeout(250); return P; };
  let P = await go(null, 'home'); await P.pg.evaluate(() => { zamin.page.lang(1); zamin.setHour(17.5); zamin.visit('robot'); zamin.player.place(-2, 3, '3', 30, -5); zamin.collect(zamin.app.fx.stars[2]); }); await P.pg.waitForTimeout(300); const s1 = await P.pg.evaluate(() => JSON.parse(JSON.stringify(window.snap()))); ok('state is plain data', s1.m === 'walk' && s1.st === '3' && s1.stars.length === 1, s1);
  await P.pg.evaluate(() => { zamin.setMode('home'); zamin.app.open = 1; zamin.app.mode = 'orbit'; zamin.app.floorSel = '2'; zamin.setMode('floors'); }); const s2 = await P.pg.evaluate(() => JSON.parse(JSON.stringify(window.snap()))); await P.close();
  P = await go(s1, 'walk'); let a = await st(P); ok('same place, hour, language and stars', a.cell === 'robot' && Math.abs(a.x + 2) < .2 && a.hour === 17.5 && a.lang === 'ru' && a.stars === 1, a); ok('console clean', !clean(P).length, clean(P).slice(0, 3)); await P.close();
  P = await go(s2, 'floors'); a = await st(P); ok('same storey', a.floor === '2' && a.open === 1, a); await P.close();
}
if (what === 'fail') {
  const text = P => P.pg.evaluate(() => [...document.querySelectorAll('#fail h1, #fail p, #fail button')].map(e => e.textContent)), fail = P => mode(P, 'fail', 30000);
  await Promise.all([
    (async () => { const P = await open({ query: 'q=low', w: 390, h: 844, args: ['--disable-3d-apis'] }); ok('no WebGL: says so', await fail(P), await text(P)); if (dir) await P.shot(dir + '/fail-gl.png'); await P.close(); })(),
    (async () => { const P = await open({ query: 'q=low&still=1' }); await P.ready(); await P.pg.evaluate(() => { document.getElementById('view').getContext('webgl2').getExtension('WEBGL_lose_context').loseContext(); }); ok('lost context: says so', await fail(P), await text(P)); if (dir) await P.shot(dir + '/fail-lost.png'); await P.pg.click('#fail-b'); await P.pg.waitForTimeout(600); ok('the button opens it again', await mode(P, 'home')); await P.close(); })(),
    (async () => { const P = await open({ query: 'q=low&still=1', locale: 'ru-RU' }); await P.pg.route(/\.webp|\.bin|\.json/, r => r.abort()); await P.pg.reload({ waitUntil: 'domcontentloaded' }); ok('files missing: says so', await fail(P), await text(P)); if (dir) await P.shot(dir + '/fail-load.png'); await P.close(); })(),
  ]);
}
console.log(`${what}: ${n - bad}/${n} in ${((Date.now() - t0) / 1000).toFixed(0)} s`); process.exit(bad ? 1 : 0);
