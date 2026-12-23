// The page: loading, the way in, walking, floors, tour. Pieces live in their own files, this one decides what happens when.
import { App, EYE } from './app.js';
import { Sketch, firstFor } from './intro.js';
import { Player, listen } from './input.js';
import { Director, leave } from './director.js';
import { Tour, SHOTS } from './tour.js';
import { Sound } from './sound.js';
import { Boards } from './board.js';
import { Page, $ } from './ui.js';
import { STARS, UP, DOWN, LANGS, FLOOR, roomText } from './text.js';
import { ROOMS, LEV, ORDER, X0, X1, ZF } from './plan.js';
import { BUILDINGS } from './citydata.js';
import { clamp, lerp, smooth } from './engine/math.js';

const view = $('view'), ask = new URLSearchParams(location.search), reduce = matchMedia('(prefers-reduced-motion: reduce)').matches, touch = matchMedia('(pointer: coarse)').matches, WHITE = [1, .985, .95];
const keep = { get(k) { try { return localStorage.getItem('zamin.' + k); } catch { return null; } }, set(k, v) { try { localStorage.setItem('zamin.' + k, v); } catch { } } };
const rest = s => new Promise(f => setTimeout(f, s * 1000)), next = () => new Promise(f => requestAnimationFrame(() => f()));
let app, dir, player, boards, tour, hand, mode = 'load', from = 'home', room = null, last = 0, idle = 0, dead = false, sketch, printing = 0, wantHash = location.hash.slice(1), hoverAt = null, dropped = 0;
const sound = new Sound(), indoors = id => ROOMS.some(r => r.id === id && r.type !== 'closed');

/* ---------- what the buttons do ---------- */
const page = new Page({
  enter: () => enter(), tour: () => startTour(), floors: () => showFloors(), out: () => mode === 'floors' ? foldFloors() : goHome(), skip: () => dir?.finish(),
  prev: () => tour.prev(), next: () => tour.next(), play: () => tour.play(), stay: () => stayHere(), exit: () => goHome(),
  wipe: () => { boards.wipe(); sound.cloth(); }, done: () => endDraw(), sound: () => setSound(!sound.on), lang: i => { page.lang(i); keep.set('lang', LANGS[i]); acts(true); },
  hour: h => { app.flow = true; clearTimeout(page.ft); page.ft = setTimeout(() => { app.flow = false; }, 260); setHour(h); idle = 0; },
  go: id => visit(id), floor: f => pickFloor(f), quality: q => { keep.set('q', q); app.quality(q === 'auto' ? app.auto0 : q); app.res = 1; app.size(); perf.n = perf.sum = perf.i = perf.cap = perf.good = 0; },
  full: () => { const d = document; d.fullscreenElement ? d.exitFullscreen() : d.documentElement.requestFullscreen?.({ navigationUI: 'hide' })?.catch(() => { }); },
  lock: () => { const p = view.requestPointerLock?.(); p?.catch?.(() => page.toast('lock_no')); page.toast('lock_hint'); }, hide: () => quiet(true),
  again: () => { page.got.clear(); for (const s of app.fx.stars) { s.got = false; s.fly = 0; if (s.id === 'ict') s.hide = true; } keep.set('stars', ''); page.setStars(); page.miniPlan(); },
});

function setMode(m) { mode = m; page.setMode(m); view.classList.toggle('floor', false); app.fx.mark = null; if (m !== 'walk') { player.stop(); player.keys.clear(); } if (m === 'walk') { page.sign(room = null, 1); room = null; } if (m === 'floors' || m === 'home' || m === 'tour') music(false); idle = 0; }
function setHour(h) { app.setTime(h); page.hour(h, app.flow); }
function setSound(b, quietly) { if (b ? !sound.start() : (sound.stop(), false)) b = false; page.setSound(b); if (!quietly) keep.set('sound', b ? '1' : '0'); if (!b) music(false); else place(); }
// the first click on the page may switch sound on, unless the visitor has turned it off before
function wake() { idle = 0; if (!sound.on && !sound.asked && keep.get('sound') !== '0') { sound.asked = true; setSound(true, true); } }
function quiet(b) { document.documentElement.classList.toggle('quiet', b); if (b) page.toast('hidden', 4200); }
const isQuiet = () => document.documentElement.classList.contains('quiet');
function place() { const c = app.cell?.id || 'x', t = app.cell?.type; sound.at(c === 'x' || app.open > .1 ? 'out' : /^hall|vest|stair|exit/.test(t) ? 'hall' : /canteen|event|sambo|dance|lobby|london/.test(t) ? 'big' : 'room', app.S.night); }

/* ---------- framing for every screen shape ---------- */
const wide = () => innerWidth / innerHeight, narrow = () => innerWidth <= 720 && wide() < 1;
function hero() { const a = wide(); if (narrow()) return { yaw: 40, pitch: 9, dist: 66, tx: 5, ty: 7, tz: 0, shift: [0, .36] }; if (innerHeight <= 480) return { yaw: 30, pitch: 9, dist: 52, tx: 1.5, ty: 6.8, tz: 0, shift: [.3, -.02] }; return { yaw: 30, pitch: 8.5, dist: a < 1.45 ? 58 : 48, tx: 1.8, ty: 7.4, tz: 0, shift: [a < 1.45 ? .12 : .2, a < 1.45 ? .22 : .07] }; }
// distance at which something so wide and so high fits
const fit = (w, h) => { const t = Math.tan(fovNow(42) / 2); return Math.max(w / 2 / (t * wide()), h / 2 / t); };
function apart() { return { yaw: 28, pitch: 18, dist: fit(44, 42) + 13, tx: 1.44, ty: 17, tz: 0, shift: [wide() < 1 ? -.1 : 0, 0] }; }
// one storey from above; on an upright screen the building lies along the height of it
function flat(f) { const ty = app.openY(f); return wide() < 1 ? { yaw: 90, pitch: 62, dist: fit(23, 37) + 4, tx: 1.44, ty, tz: 0, shift: [-.13, 0] } : { yaw: 16, pitch: 50, dist: fit(42, 25) + 8, tx: 1.44, ty, tz: 0, shift: [-.03, .02] }; }
// neighbours' roofs: how high the camera has to be on this side of the school so that no house stands in the way
const HOUSES = BUILDINGS.filter(b => b[1] !== '70').map(([fl, no, p]) => ({ p, h: (no === '71' ? 15.3 : (fl || 5) * 3) + 2.6 })).filter(b => Math.hypot(b.p[0], b.p[1]) < 170), inside = (p, x, z) => { let c = false; for (let i = 0, j = p.length - 2; i < p.length; j = i, i += 2) if ((p[i + 1] > z) !== (p[j + 1] > z) && x < (p[j] - p[i]) * (z - p[i + 1]) / (p[j + 1] - p[i + 1]) + p[i]) c = !c; return c; };
function clearPitch(o) { let m = 0; const y = o.yaw * Math.PI / 180, s = Math.sin(y), c = Math.cos(y); for (let d = 12; d <= o.dist + 3; d += 1.5) for (const b of HOUSES) { const x = o.tx + s * d, z = o.tz + c * d; if (inside(b.p, x, z)) m = Math.max(m, Math.atan2(b.h - o.ty, d)); } return m * 180 / Math.PI; }

/* ---------- start ---------- */
// a new version of the page reloads it: the visitor goes on from the same place
const hot = window.claude?.hot;
hot?.ready ? hot.ready(boot) : boot(hot?.data);
function state() { const w = player.w, o = app.orbit, m = mode === 'draw' ? 'walk' : mode === 'fly' ? 'home' : mode; return { m, lang: page.l, hour: app.hour, st: w.st, x: w.x, z: w.z, yaw: player.yaw, pitch: player.pitch, floor: app.floorSel, shot: tour.i, view: [o.yaw, o.pitch, o.dist], stars: [...page.got] }; }
function resume(d) {
  setHour(d.hour ?? 10.3); if (d.m === 'tour') return tourFrom(d.shot | 0); if (d.m === 'walk') { app.open = 0; app.mode = 'walk'; app.shift = [0, 0]; app.auto = false; player.level = wide() < 1 ? -11 : -3; player.place(d.x, d.z, d.st, d.yaw, d.pitch); app.snap = true; return setMode('walk'); }
  const f = d.m === 'floors', q = f ? d.floor ? flat(d.floor) : apart() : hero(); Object.assign(app.orbit, q, { yaw: d.view[0], pitch: d.view[1], dist: d.view[2] }); app.shift = q.shift; app.open = f ? 1 : 0; app.floorSel = f ? d.floor : null; app.snap = true; setMode(f ? 'floors' : 'home'); if (f) page.liftKey(d.floor);
}
async function boot(was) {
  const old = was && was.m ? was : null, saved = ask.get('lang') || keep.get('lang'); page.lang(old ? old.lang | 0 : Math.max(0, LANGS.indexOf(saved))); if (old) for (const s of old.stars || []) page.got.add(s); try { STARS.forEach(s => { if ((keep.get('stars') || '').split(',').includes(s.id)) page.got.add(s.id); }); } catch { } page.setStars();
  sketch = new Sketch($('ink')); requestAnimationFrame(frame); await document.fonts?.ready?.catch?.(() => { }); await next(); await next();
  const q = ask.get('q') || keep.get('q'); page.q = q || 'auto'; try { app = new App(view, ['low', 'mid', 'high'].includes(q) ? q : null); } catch (e) { console.error(e); return broke('fail_gl', false, () => location.reload()); }
  app.auto0 = app.tier; view.addEventListener('webglcontextlost', e => { e.preventDefault(); broke('fail_lost', true, () => { keep.set('q', 'low'); location.reload(); }); });
  try { await app.load((p, what) => { sketch.goal = Math.max(sketch.goal, .03 + p * .95); page.progress(p * .97, what); }); } catch (e) { console.error(e); return dead || broke('fail_load', false, () => location.reload()); }
  dir = new Director(app); player = new Player(app); boards = new Boards(app); app.anim = new Map(); app.force = new Set(); app.shift = [0, 0]; tour = new Tour({ app, dir, page, hour: setHour, lens: () => narrow() ? [0, .24] : innerHeight <= 480 ? [.14, .05] : [.06, .06], wide: () => { const q = apart(); return narrow() ? { ...q, shift: [0, .2] } : { ...q, yaw: 14 }; }, extra: (n, x) => { boards.see(''); if (n !== 'dance') music(false); else if (x && sound.on) music(true); }, ended: () => goHome(true) });
  app.fx.stars = STARS.map(q => { if (q.at) { const r = app.rooms.get(q.room), rear = r.z1 <= 0; q.st = r.st; q.wx = rear ? r.ix1 - q.at[0] : r.ix0 + q.at[0]; q.wz = rear ? r.iz1 - q.at[1] : r.iz0 + q.at[1]; q.wy = r.y + q.at[2]; } else { q.st = 'x'; q.wx = q.x; q.wy = q.y; q.wz = q.z; } return { id: q.id, room: q.room, st: q.st, x: q.wx, y: q.wy, z: q.wz, got: page.got.has(q.id), fly: 0, hide: q.id === 'ict' && !page.got.has('ict') }; });
  app.hooks.door = () => sound.door(); player.on.step = () => { const c = app.cell; sound.step(c.id === 'x' ? 'out' : c.id === 'sambo' ? 'mat' : /dance|event|director/.test(c.id) ? 'wood' : 'tile'); };
  hand = listen(view, app, player, { mode: () => ({ walk: 'walk', home: 'orbit', floors: 'orbit', draw: 'draw' })[mode] || '', joy: (x, y = 0, dx = 0, dy = 0) => page.joy(x, y, dx, dy), limits: () => mode === 'floors' ? { pitch: [4, 84], dist: [24, 190] } : { pitch: [2.5, 78], dist: [20, 125] }, tap, hover: (x, y) => { hoverAt = [x, y]; }, wake, draw: drawing });
  bindKeys(); addEventListener('resize', resize); document.addEventListener('visibilitychange', () => sound.sleep(document.hidden)); addEventListener('hashchange', () => { const h = location.hash.slice(1); if (h !== mine && h !== room && indoors(h) && ['walk', 'home', 'floors'].includes(mode)) visit(h); });
  // first picture: the same place the pencil stood, early in the morning
  app.size(); const f = firstFor(wide()); Object.assign(app.orbit, f); app.mode = 'orbit'; setHour(6.95); app.snap = true; app.frame(.016); await next(); app.snap = true; app.frame(.016); const slow = !ask.has('still') && suit() && !ask.has('fly'); app.snap = true; setHour(6.95); app.frame(.016); sketch.goal = 1; page.progress(1, 'tayyor'); while (sketch.p < 1) await next(); await rest(reduce ? .1 : .35);
  if (ask.has('still')) { setHour(+ask.get('hour') || 10.3); Object.assign(app.orbit, hero()); app.shift = hero().shift; window.zamin = tools(); $('load').classList.add('off'); setMode('home'); return; } window.zamin = tools();
  hot?.snapshot?.(state); if (old) { try { resume(old); return reveal(); } catch (e) { console.error(e); } }
  if (indoors(wantHash) || wantHash === 'tour') { setHour(10.3); if (wantHash === 'tour') { startTour(); } else { stand(wantHash); setMode('walk'); help(); } reveal(); return; }
  reveal(); setMode('fly'); if (reduce || slow) { setHour(10.3); Object.assign(app.orbit, hero()); app.shift = hero().shift; app.snap = true; return setMode('home'); } await rest(.75); app.flow = true; const H = hero(); await dir.around(H, 7.2, { each: u => setHour(lerp(6.95, 10.3, smooth(0, .94, u))) }); app.flow = false; setHour(10.3); setMode('home');
}
function broke(...a) { dead = true; if (sketch.p >= 1) sketch.resize(); sketch.goal = 1; page.fail(...a); }
function reveal() { const l = $('load'); l.classList.add('gone'); setTimeout(() => l.classList.add('off'), 1300); }
const tools = () => ({ app, dir, player, page, tour, boards, sound, setMode, setHour, visit: id => { stand(id); setMode('walk'); }, get mode() { return mode; }, showFloors, pickFloor, startTour, collect });

/* ---------- going places ---------- */
// where a visitor stands on arrival: x, z, look
const SPOT = { lobby: [11.23, 4.9, 0], hall1: [4.4, 0, -90], office: [4.6, 2.3, -128], meeting: [-1.5, 2.3, -124], director: [-10.6, 2.2, -138], medic: [14.2, -2.2, -28], staff: [13.9, -2.2, -62], wc1: [1.7, -2, -22], exit1: [3.7, -1.9, 0], vest1: [15.9, .9, 45], london: [14.4, 5.6, -55], hall2: [4.4, 0, -90], wc2: [1.7, -2, -22], chess: [14.4, -2.1, -28], vest2: [15.9, .9, 45], hall3: [14.6, 0, -90], it: [14.5, 2.3, -122], robot: [4.4, 2.3, -122], wc3: [1.7, -2, -22], vest3: [15.9, .9, 45], hall4: [14.6, 0, -90], dance: [14.6, 6.2, -52], wc4: [1.7, -2, -22], vest4: [15.9, .9, 45], vestb: [15.9, -.6, 150], canteen: [14.6, 5.6, -50], event: [4.4, -5.6, -148], sambo: [-14.8, 5.9, 50] };
// a class is entered at the back, by the lockers, with the board in view
function spot(id) { if (SPOT[id]) return SPOT[id]; const r = app.rooms.get(id); return r.z1 > 0 ? [r.ix1 - .62, r.iz0 + .85, -118] : [r.ix0 + .62, r.iz1 - .85, 62]; }
function stand(id) { const r = ROOMS.find(q => q.id === id), [x, z, yaw] = spot(id); app.open = 0; app.mode = 'walk'; app.shift = [0, 0]; app.auto = false; player.level = wide() < 1 ? -11 : -3; player.place(x, z, r.st, yaw, player.level); app.snap = true; }
async function visit(id) { if (mode === 'fly') return; const m = mode; page.close(1); page.card(null); if (m === 'tour') tour.quit(); await dir.cut(() => { glow(null); stand(id); setMode('walk'); }); help(); }
async function enter() {
  if (mode !== 'home') return; wake(); hand.halt(); const end = { eye: [11.23, LEV[1].y + EYE, 4.9], yaw: 0, pitch: -3, fov: 62 }; if (reduce) return visit('lobby'); setMode('fly'); const s = app.shift, k = dir.now(); app.mode = 'free'; app.auto = true;
  await dir.fly([k, { eye: [lerp(k.eye[0], 11.23, .72), 5.2, lerp(k.eye[2], 24, .8)], yaw: -5, pitch: 2, fov: 52 }, { eye: [11.23, 2.35, 12.6], yaw: 0, pitch: 1, fov: 60 }, end], 6.2, { ease: leave, lens: [s, [0, 0]] }); app.auto = false; app.mode = 'walk'; app.shift = [0, 0]; player.place(11.23, 4.9, '1', 0, -3); setMode('walk'); help();
}
async function goHome(night) { if (mode === 'fly') return; if (mode === 'tour') tour.quit(); boards.on = false; await dir.cut(() => { app.open = 0; app.floorSel = null; app.auto = false; app.flow = false; app.mode = 'orbit'; const h = hero(); Object.assign(app.orbit, h); app.shift = h.shift; boards.see(''); glow(null); app.snap = true; app.S.ledCol = WHITE; setMode('home'); tag(''); if (!night && app.S.night > .5) setHour(10.3); }); }
function help() { if (keep.get('help') || ask.has('still')) return; page.tip(touch ? 'help_touch' : 'help_mouse', () => keep.set('help', '1')); }
// the address carries the room, so a link can be sent to it
let mine = ''; function tag(id) { if (id === mine) return; mine = id; try { location.replace(location.href.split('#')[0] + '#' + id); } catch { } }

/* ---------- floors pulled apart ---------- */
async function showFloors() { wake(); if (mode === 'fly') return; const q = apart(); if (mode === 'home') { setMode('floors'); page.liftKey(null); if (app.S.night > .6) setHour(10.3); app.floorSel = null; if (reduce) { app.open = 1; Object.assign(app.orbit, q); app.shift = q.shift; return; } await dir.around(q, 2.6, { each: u => { app.open = smooth(.05, 1, u); } }); } else { if (mode === 'tour') tour.quit(); await dir.cut(() => { app.mode = 'orbit'; app.open = 1; app.floorSel = null; Object.assign(app.orbit, q); app.shift = q.shift; app.snap = true; setMode('floors'); page.liftKey(null); }); } }
async function pickFloor(f) { if (mode !== 'floors') return; page.card(null); glow(null); app.floorSel = f; page.liftKey(f); const q = f ? flat(f) : apart(); app.open = 1; if (reduce) { Object.assign(app.orbit, q); app.shift = q.shift; } else await dir.around(q, 1.25); }
async function foldFloors() { page.card(null); glow(null); page.liftKey(null); app.floorSel = null; if (reduce) return goHome(); setMode('fly'); await dir.around(hero(), 2.2, { each: u => { app.open = 1 - smooth(0, .92, u); } }); app.open = 0; setMode('home'); }
function floorAt(px, py) { const { o, d } = app.ray(px, py), L = ORDER.filter(f => !app.floorSel || f === app.floorSel).map(f => { const y = LEV[f].y + app.storeyShift(f) + .9; return { f, t: (y - o[1]) / d[1] }; }).filter(q => q.t > 0).sort((a, b) => a.t - b.t); for (const q of L) { const x = o[0] + d[0] * q.t, z = o[2] + d[2] * q.t, r = ROOMS.find(r => r.st === q.f && x > r.x0 && x < r.x1 && z > r.z0 && z < r.z1); if (r) return r; } return null; }
function glow(id) { if (!app) return; for (const p of app.parts) p.glow = id && p.room === id ? .5 : 0; }
function floorTags() {
  const out = [], put = (s, x, y, z, big) => { const q = app.toPage([x, y, z]); if (q.on) out.push({ s, x: big ? Math.max(q.x, 46) : q.x, y: q.y, big }); }; if (app.open < .75) return page.tags([]); const f = app.floorSel; if (!f) for (const k of ORDER) put(page.T(FLOOR[k]), X0 + 1, LEV[k].y + app.storeyShift(k) + 1.4, ZF, true);
  else { const y = LEV[f].y + app.storeyShift(f), seen = []; for (const r of ROOMS) if (r.st === f && r.type !== 'closed' && !/^(vest|wc|exit)/.test(r.id)) put(page.T(roomText(r.id)[0]), (r.x0 + r.x1) / 2, y + 2.7, (r.z0 + r.z1) / 2); if (narrow()) out.sort((a, b) => a.y - b.y).forEach((q, i) => { for (const p of seen) if (Math.abs(p.y - q.y) < 27 && Math.abs(p.x - q.x) < 104) q.y = p.y + 27; seen.push(q); }); } page.tags(out);
}

/* ---------- tour ---------- */
function startTour() { wake(); if (mode === 'fly') return; from = mode; tourFrom(+ask.get('shot') || 0); }
function tourFrom(i) { page.close(1); setMode('tour'); app.auto = true; app.floorSel = null; tour.start(i); }
async function stayHere() { const s = tour.shot, e = app.cam.eye, y = app.cam.yaw, id = app.cell.id; tour.quit(); if (id !== 'x' && app.open < .01) { const st = app.cell.st; app.auto = false; app.S.ledCol = WHITE; await dir.cut(() => { app.mode = 'walk'; app.shift = [0, 0]; player.place(e[0], e[2], st, y, -4); app.snap = true; setMode('walk'); }, .12, .2); help(); } else if (s === 'open') { app.open = 1; setMode('floors'); page.liftKey(null); } else goHome(s === 'night'); }

/* ---------- things to do in the rooms ---------- */
function acts(force) {
  if (mode !== 'walk') return; const id = app.cell.id, L = [], c = player.canClimb(), i = ORDER.indexOf(player.w.st); if (force) page.ak = null;
  if (c) { if (c.up && ORDER[i + 1]) L.push(['up', 'up', page.T(UP[ORDER[i + 1]]), () => climb(true)]); if (c.down && ORDER[i - 1]) L.push(['down', 'down', page.T(DOWN[ORDER[i - 1]]), () => climb(false)]); }
  if (id === 'lobby') L.push(['bell', 'bell', page.t('bell'), ring]); if (boards.has(id)) L.push(['draw', 'pen', page.t('draw'), draw]); if (id === 'robot' && !page.got.has('ict') && star('ict').hide) L.push(['print', 'print', page.t('print'), print]); if (printing) L.push(['print', 'print', page.t('printing'), null, true]); if (id === 'dance') L.push(['music', 'music', page.t(sound.mu ? 'music_off' : 'music_on'), () => { if (!sound.mu && !sound.on) setSound(true); music(!sound.mu); acts(true); }]);
  if (indoors(id) && !(touch && L.length > 1)) { const on = app.lamp(id) > .5; L.push(['light', 'lamp', page.t(on ? 'light_off' : 'light_on'), () => light(id, !on)]); } page.acts(L);
}
function climb(up) { wake(); sound.tap(); player.climb(up); }
function light(id, on) { wake(); sound.light(on); app.led.set(id, on ? 1 : 0); const S = on ? [[0, 0], [.03, .85], [.08, .1], [.14, .75], [.2, .25], [.34, 1]] : [[0, 1], [.05, 0]]; let t = 0; jobs.set('l' + id, dt => { t += dt; const i = S.findIndex(q => q[0] > t); if (i < 0) { app.anim.delete(id); app.probeCell = null; return false; } app.anim.set(id, lerp(S[i - 1]?.[1] ?? S[0][1], S[i][1], .5)); return true; }); acts(true); }
// the bell rings and every door on the ground floor swings open, as at the end of a lesson
function ring() { wake(); sound.bell(); const L = app.doors.filter(d => d.st === app.cell.st && !d.shut).map(d => d.key); L.forEach((k, i) => setTimeout(() => app.force.add(k), 500 + i * 90)); setTimeout(() => L.forEach(k => app.force.delete(k)), 5200); }
const star = id => app.fx.stars.find(s => s.id === id);
function print() { wake(); const s = star('ict'), r = app.rooms.get('robot'), y1 = s.y, bed = r.y + .835 + .117; const SEC = 7; const x1 = s.x, small = .4; s.hide = false; s.print = 0; s.big = small; s.x -= .03; s.y = bed + .18 * small; s.z = r.iz1 - .39; printing = 1; const hush = sound.printer(SEC); let t = 0; acts(true); const w = player.w, watch = () => { player.face(Math.atan2(s.x - w.x, w.z - r.iz1 + .39) * 180 / Math.PI, -24); player.fovT = 46; }; if (Math.hypot(s.x + .25 - w.x, r.iz1 - 1.35 - w.z) < .7 || !player.goto(s.x + .25, r.iz1 - 1.35, watch)) watch(); const z1 = r.iz1 - .75; jobs.set('print', dt => { t += dt; if (t < SEC) { s.print = t / SEC; return true; } const u = smooth(0, 1, (t - SEC) / .9); if (s.print !== undefined) { s.print = undefined; hush?.(); sound.star(); } s.x = lerp(x1 - .03, x1, u); s.y = lerp(bed + .18 * small, y1, u); s.z = lerp(r.iz1 - .39, z1, u); s.big = lerp(small, 1, u); if (u < 1) return true; printing = 0; player.fovT = 62; acts(true); return false; }); }
function music(on) { if (!on === !sound.mu) return; sound.music(on); if (!on && app) app.S.ledCol = WHITE; }
function disco() { const b = sound.beat; if (!b || app.cell.id !== 'dance') { if (app.S.ledCol !== WHITE) app.S.ledCol = WHITE; if (sound.mu && mode === 'walk') { music(false); acts(true); } return; } const C = [[1.5, .42, .62], [.4, .72, 1.6], [1.45, 1, .34], [.45, 1.35, .75], [1.2, .5, 1.45]], a = C[(b.n % 5 + 5) % 5], f = reduce ? .85 : 1.12 - .42 * b.p; app.S.ledCol = a.map(v => v * f); }

function draw() { const id = app.cell.id; if (!boards.has(id)) return; wake(); const b = boards.open(id), back = dir.now(); boards.on = true; boards.back = back; setMode('draw'); page.inks(b.inks, b.ink, k => { b.ink = k; }); app.mode = 'free'; const fovY = (wide() > 1 ? 52 : 52), k = boards.stand(b, wide(), fovNow(fovY), narrow() ? .16 : .12); view.classList.add('pen'); dir.fly([back, { ...k, fov: fovY }], reduce ? .01 : .95); }
const fovNow = f => { const a = wide(); return a > 1 ? f * Math.PI / 180 : 2 * Math.atan(Math.tan(f * Math.PI / 360) * Math.min(1.45, 1 / a ** .62)); };
async function endDraw() { if (mode !== 'draw') return; view.classList.remove('pen'); boards.on = false; boards.up(); await dir.fly([dir.now(), boards.back], reduce ? .01 : .7); app.mode = 'walk'; setMode('walk'); }
function drawing(k, e) { if (dir.busy) return; if (k === 'down') boards.down(e.clientX, e.clientY) && sound.chalk(20, !boards.cur.chalk); else if (k === 'move') { let d = 0; for (const q of e.getCoalescedEvents?.() || [e]) d += boards.move(q.clientX, q.clientY); sound.chalk(d, !boards.cur.chalk); } else boards.up(); }

/* ---------- stars ---------- */
function collect(s) { if (s.got) return; s.got = true; s.fly = .001; page.got.add(s.id); keep.set('stars', [...page.got].join()); sound.star(); page.setStars(true); page.miniPlan(); const q = STARS.find(q => q.id === s.id); setTimeout(() => { if (mode === 'walk') page.starCard(q); }, reduce ? 0 : 620); }
function nearStars() { const w = player.w; for (const s of app.fx.stars) if (!s.got && !s.hide && s.print === undefined && (s.room === 'x' ? app.cell.id === 'x' : app.cell.st === s.st) && !(s.id === 'ict' && printing) && Math.hypot(s.x - w.x, s.z - w.z) < 1.15 && Math.abs(s.y - w.y) < 2.4) collect(s); }

/* ---------- pointing ---------- */
function tap(px, py) {
  if (isQuiet()) return quiet(false); page.time(false); if (mode === 'tour') return tour.play(); if (mode === 'floors') { const r = floorAt(px, py); if (!r || r.type === 'closed') { page.card(null); return glow(null); } sound.tap(); glow(r.id); return page.roomCard(r.id, () => visit(r.id)); } if (mode !== 'walk') return; if (page.card(null)) return;
  const { o, d } = app.ray(px, py); for (const s of app.fx.stars) { if (s.got || s.hide || s.print !== undefined || !(s.room === 'x' ? app.cell.id === 'x' : app.seen?.has(s.room))) continue; const v = [s.x - o[0], s.y - o[1], s.z - o[2]], t = v[0] * d[0] + v[1] * d[1] + v[2] * d[2], m = Math.hypot(v[0] - d[0] * t, v[1] - d[1] * t, v[2] - d[2] * t); if (t > 0 && t < 14 && m < .2 + t * .02) { if (t < 2.6) return collect(s); if (player.goto(s.x, s.z)) return; } }
  const p = player.aim(px, py); if (p && player.goto(p[0], p[1])) { sound.tap(); page.untip(); } else page.toast('you_far', 1400);
}
function hover() { if (!hoverAt) return; const [x, y] = hoverAt; hoverAt = null; if (mode === 'floors') { const r = floorAt(x, y); view.classList.toggle('floor', !!r && r.type !== 'closed'); return; } if (mode !== 'walk' || player.moving) { app.fx.mark = null; return; } const p = player.aim(x, y), w = player.w; let ok = false; if (p) { const st = w.st === '0' || Math.abs(p[1]) > 7.6 ? (w.st === '0' ? '0' : '1') : w.st, h = w.floor(p[0], p[1], st, w.y, 1); if (h !== null && Math.abs(h - w.y) < .9) { ok = true; app.fx.mark = { x: p[0], y: h, z: p[1] }; } } if (!ok) app.fx.mark = null; view.classList.toggle('floor', ok); }

/* ---------- keys ---------- */
function bindKeys() {
  addEventListener('keydown', e => {
    if (e.ctrlKey || e.metaKey || e.altKey) return; const tag = e.target.tagName, k = e.code, typing = tag === 'INPUT', onButton = tag === 'BUTTON' || tag === 'A' || e.target.getAttribute?.('role') === 'button'; idle = 0;
    if (k === 'Escape') { if (isQuiet()) quiet(false); else if (page.close() || page.card(null)) { } else if (mode === 'draw') endDraw(); else if (mode === 'tour') goHome(); else if (mode === 'floors') foldFloors(); page.time(false); return; }
    if (typing) return; if (k === 'KeyH' && mode !== 'load' && mode !== 'fly') return quiet(!isQuiet()); if (mode === 'fly' && (k === 'Enter' || k === 'Space') && !onButton) return dir.finish();
    if (mode === 'tour') { if (k === 'Space' && !onButton) { e.preventDefault(); tour.play(); } if (k === 'ArrowRight') tour.next(); if (k === 'ArrowLeft') tour.prev(); return; } if (mode === 'floors') { const f = { Digit4: '4', Digit3: '3', Digit2: '2', Digit1: '1', Digit0: 'b' }[k]; if (f) pickFloor(f); return; }
    if (mode === 'walk') { if (k === 'KeyM') return page.toggle('map'); if (k === 'KeyF' || (k === 'Space' && !onButton)) { e.preventDefault(); const b = $('acts').querySelector('button:not([disabled])'); b?.click(); return; } if (page.panelKind && onButton && k.startsWith('Arrow')) return; if (player.key(e, true)) { e.preventDefault(); page.untip(); } }
  }); addEventListener('keyup', e => player.key(e, false));
}
let rs; function resize() { if (!app?.ready) return; app.size(); clearTimeout(rs); rs = setTimeout(() => { if (mode === 'home') { const h = hero(), O = app.orbit; dir.stop(); O.dist = h.dist; O.tx = h.tx; O.ty = h.ty; O.tz = h.tz; app.shift = h.shift; } else if (mode === 'floors' && !dir.busy) { const q = app.floorSel ? flat(app.floorSel) : apart(); Object.assign(app.orbit, { dist: q.dist, tx: q.tx, ty: q.ty, tz: q.tz }); app.shift = q.shift; } }, 120); }

/* ---------- keeping it smooth ---------- */
const STEPS = [1, .85, .72, .6, .5], perf = { n: 0, sum: 0, i: 0, cap: 0, good: 0 };
// how long one picture takes on this machine; reading a pixel back waits until it is really drawn
function gauge() {
  const gl = app.r.gl, px = new Uint8Array(4); let ms = 1e9; app.flow = true;
  for (let i = 0; i < 4 && (i < 2 || ms > 22) && !(i && ms > 250); i++) { const t = performance.now(); setHour(6.95 + i * .004); app.frame(.016); gl.bindFramebuffer(gl.READ_FRAMEBUFFER, null); gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, px); ms = Math.min(ms, performance.now() - t); }
  app.flow = false; return app.ft = ms;
}
// picks a quality that this machine can keep up with before anything moves; true if even the lightest one is a slide show
function suit() {
  const res = i => { perf.i = i; app.res = STEPS[i]; app.size(); }, free = page.q === 'auto'; let ms = gauge();
  if (ms > 26 && ms < 150) { res(2); ms = gauge(); }
  if (ms > 34 && free && app.tier !== 'low') { app.quality(app.tier === 'high' && ms < 60 ? 'mid' : 'low', true); res(2); ms = gauge(); }
  if (ms > 38) { res(4); ms = gauge(); } return ms > 110;
}
function pace(ms) {
  if (ask.has('still') || ms > 180 && usual < 130 || app.flow || dir.busy && mode !== 'tour') return; perf.n++; perf.sum += ms; if (perf.n < 45 && (perf.n < 6 || perf.sum < 1800)) return; const a = perf.sum / perf.n; perf.n = perf.sum = 0; app.ft = a; if (a > 25) { perf.good = 0; if (perf.i < STEPS.length - 1) { perf.cap = ++perf.i; app.res = STEPS[perf.i]; app.size(); } else if (a > 36 && (page.q || 'auto') === 'auto' && app.tier !== 'low') { app.quality(app.tier === 'high' ? 'mid' : 'low'); perf.i = 2; app.res = STEPS[2]; app.size(); } }
  else if (a < 17.6 && perf.i > 0 && ++perf.good > 14 && perf.i > perf.cap - 1 && dropped < 3) { perf.good = 0; perf.i--; dropped++; app.res = STEPS[perf.i]; app.size(); }
}
const jobs = new Map();
let odd = 0, usual = 17; function frame(t) { // one late picture must not make the camera jump, but where all are late, moves still keep to the clock
  requestAnimationFrame(frame); const ms = t - last || 16, dt = clamp(ms / 1000, .001, clamp(usual * .0014, .05, .4)); last = t; if (document.hidden) return; usual += (Math.min(ms, 600) - usual) * .2; if (!$('load').classList.contains('gone') && sketch) sketch.step(dt); if (dead || !app?.ready || mode === 'load') return;
  idle += dt; const calm = idle > 5 && mode === 'walk' && !player.moving && !player.path && !jobs.size && !sound.mu && !dir.busy && !dir.dark; if (calm && (odd ^= 1)) return; const d = calm ? dt * 2 : dt; if (!calm) pace(ms);
  for (const [k, f] of jobs) if (!f(d)) jobs.delete(k); dir.step(mode === 'tour' && tour.paused ? 0 : d); if (mode === 'tour' && tour.paused && dir.dark !== dir.goal) dir.step(1e-4);
  if (mode === 'walk') for (let r = d; r > 1e-4; r -= .05) player.step(Math.min(r, .05)); else if (mode === 'home' || mode === 'floors') { hand.coast(d); if (mode === 'home' && !reduce && idle > 2 && !hand.held() && !page.panelKind && !dir.busy) app.orbit.yaw += Math.sin(app.S.time * .16) * d * .85; }
  if (app.mode === 'orbit') { const need = app.open < .4 ? clearPitch(app.orbit) : 0; app.minP = app.snap ? need : lerp(app.minP, need, 1 - Math.exp(-d * 5)); } hover(); if (app.S.board || boards.on || app.cell) boards.see(boards.on ? boards.cur.id : app.cell?.id || ''); if (sound.mu || app.S.ledCol !== WHITE) disco(); app.frame(d); sound.live(d);
  if (mode === 'walk') { let id = app.cell.id; if (id === 'x') id = player.w.z < -7.6 ? 'yard' : 'front'; if (id !== room) { room = id; page.sign(id); tag(indoors(id) || id.startsWith('st') ? id : ''); place(); } page.me(player.w.x, player.w.z, player.yaw); nearStars(); acts(); } else if (mode === 'floors') floorTags(); else if (idle % 1 < d) place();
}
