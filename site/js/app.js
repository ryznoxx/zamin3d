// The model itself: loading, light, time of day, cameras, doors. The page around it lives in ui.js.
import { Renderer, noCard } from './engine/render.js';
import * as M from './engine/math.js';
import { sunAt, light } from './engine/sun.js';
import { LAYERS } from './core.js';
import { ART_PAGES } from './artmap.js';
import { ROOMS, LEV, ORDER, P, X0, X1 } from './plan.js';
import { CELLS, LINKS, cellAt, visible } from './vis.js';
import { Walk } from './walk.js';
import { fxParts } from './fx.js';

const { clamp, lerp, smooth, lens } = M, D2R = Math.PI / 180;
const CUT = { b: 2.5, 1: 3.19, 2: 2.62, 3: 2.62, 4: 2.62 }; // where each storey is sliced when the model is opened
const SKIN = new Set(['front', 'back', 'end', 'end2', 'roof', 'shop', 'canopy', 'sign', 'porch']);
export const EYE = 1.6;
const openY = st => .3 + 8.1 * ORDER.indexOf(st); // floor heights when the model is pulled apart, the basement comes up to street level
// how far the eye opens in rooms darker or lighter than the usual one, measured from their pictures
const GAIN = { primary: 1.42, senior: 1.2, canteen: 1.5, event: 2.1, sambo: 1.75, vestb: 1.9, vest: 1.4, chess: 1.1, wc: 1.3, director: 1.25, staff: 1.25, lobby: 1.12, office: .95, medic: .92, robot: .95 };
const IN_SKY = 13; // daylight indoors, in units of the ceiling lamps: they give about 500 lux, an open sky about 15 000
export const TIERS = {
  high: { level: 2, shadow: 4096, msaa: 4, mat: 1024, art: 2048, mirror: .5, env: 256, probe: 128, aniso: 8, px: 3.7e6, dpr: 2 },
  mid: { level: 1, shadow: 2048, msaa: 4, mat: 512, art: 1024, mirror: .4, env: 128, probe: 128, aniso: 4, px: 1.7e6, dpr: 2 },
  low: { level: 0, shadow: 2048, msaa: 2, mat: 512, art: 1024, mirror: 0, env: 128, probe: 64, aniso: 2, px: 9e5, dpr: 1.5 } };

export class App {
  constructor(canvas, tier) {
    const mob = matchMedia('(pointer: coarse)').matches, mem = navigator.deviceMemory || (mob ? 4 : 8), cores = navigator.hardwareConcurrency || 4; this.soft = noCard(canvas); this.tier = tier || (this.soft ? 'low' : mob ? (mem >= 6 && cores >= 8 ? 'mid' : 'low') : cores <= 4 || mem <= 4 ? 'mid' : 'high'); this.q = { ...TIERS[this.tier] }; this.canvas = canvas; this.r = new Renderer(canvas, this.q); this.mob = mob;
    this.S = { time: 0, exposure: .4, sunDir: [0, 1, 0], sunCol: [3, 3, 3], skyTop: [.2, .3, .7], skyHor: [.8, .9, 1], skyAnti: [.7, .8, .9], skyCol: [1, 1, 1], ledCol: [1, .985, .95], night: 0, cloud: .55, disc: 1, sun: 1, lamps: 0, screens: 1, fog: [.0016, 60, 0, 1], bloom: .16, vignette: .55, sat: 1.03, fade: [0, 0, 0, 0], shadowRev: 0, room: p => this.roomLight(p) };
    this.hour = 10.3; this.mode = 'orbit'; this.orbit = { yaw: 32, pitch: 13, dist: 46, tx: 1.5, ty: 7.2, tz: 0, fov: 42 }; this.cam = { eye: [0, 10, 60], yaw: 0, pitch: 0, fov: 42 }; this.open = 0; this.openT = 0; this.floorSel = null; this.led = new Map(); this.inside = 0; this.res = 1; this.ft = 16; this.hooks = {}; this.doors = []; this.look = { yaw: 0, pitch: -2 }; this.reduce = matchMedia('(prefers-reduced-motion: reduce)').matches; this.probeCell = null; this.envFace = -1; this.floorA = Object.fromEntries(ORDER.map(k => [k, 1])); this.fx = { stars: [], ring: null, mark: null }; this.shT = 0; this.shift = [0, 0]; this.minP = 0;
  }
  async load(on) {
    const r = this.r, gl = r.gl, q = this.q; r.mats = r.array(q.mat, LAYERS, gl.SRGB8_ALPHA8); r.hgts = r.array(Math.min(512, q.mat), LAYERS, gl.R8); r.arts = r.array(q.art, ART_PAGES, gl.SRGB8_ALPHA8); for (const a of [r.mats, r.arts, r.hgts]) { gl.bindTexture(gl.TEXTURE_2D_ARRAY, a.t); }
    let done = 0; const jobs = [], tick = (w, what) => { done += w; on(Math.min(1, done / total), what); }, img = async (u, size) => { const b = await (await fetch(u)).blob(), o = { premultiplyAlpha: 'none', colorSpaceConversion: 'none' }; let m; try { m = await createImageBitmap(b, o); } catch { m = await createImageBitmap(b); } if (size && m.width !== size) { let k; try { k = await createImageBitmap(m, { ...o, resizeWidth: size, resizeHeight: size, resizeQuality: 'high' }); } catch { } if (!k || k.width !== size) { const c = document.createElement('canvas'); c.width = c.height = size; const x = c.getContext('2d'); x.imageSmoothingQuality = 'high'; x.drawImage(m, 0, 0, size, size); k = c; } m.close?.(); m = k; } return m; }, pad = i => String(i).padStart(2, '0'); let total = 0; const add = (w, f) => { total += w; jobs.push(f); };
    add(6, async () => { const d = await geometry(); this.meta = d.meta; this.pending = d.parts; tick(6, 'bino'); });
    for (let i = 0; i < LAYERS; i++) add(.5, async () => { const [a, b] = await Promise.all([img(`tex/m${pad(i)}.webp`, q.mat), img(`tex/h${pad(i)}.webp`, r.hgts.size)]); r.layer(r.mats, i, a); r.layer(r.hgts, i, b); a.close?.(); b.close?.(); tick(.5, 'material'); });
    for (let i = 0; i < ART_PAGES; i++) add(1, async () => { const a = await img(`tex/a${i}.webp`, q.art); r.layer(r.arts, i, a); a.close?.(); tick(1, 'rasm'); });
    let lm = null; add(1, async () => { try { const a = await fetch('lm/index.json'); if (a.ok) lm = await a.json(); } catch { } tick(1, 'yorugʻlik'); if (lm) await Promise.all(Object.entries(lm).map(async ([st, o]) => { const [a, b, c] = await Promise.all([img(`lm/${st}-led.webp`), img(`lm/${st}-sky.webp`), img(`lm/${st}-v.webp`)]); r.lightmap(st, a, b, c, o.rows, o.sc); a.close(); b.close(); c.close(); })); });
    await Promise.all(jobs.map(f => f())); r.mips(r.mats); r.mips(r.hgts); r.mips(r.arts); while (this.pending.length) { const t = performance.now(); while (this.pending.length && performance.now() - t < 14) r.addPart(this.pending.shift()); await new Promise(f => setTimeout(f)); }
    this.setup(); on(1, 'tayyor');
  }
  setup() {
    const m = this.meta; this.rooms = new Map(m.rooms.map(r => [r.id, r])); this.doors = m.doors.map(d => ({ ...d, a: 0, t: 0, parts: ['dyn', 'glass'].map(k => this.r.parts.get(`${d.st}|${d.key}|${k}`)).filter(Boolean) })); for (const l of LINKS) l.doors = this.doors.filter(d => d.st === l.o.st && d.ax === l.o.ax && d.c === l.o.c && Math.abs(d.a0 - l.o.a0) < .01);
    for (const d of this.doors) { const l = LINKS.find(q => q.doors.includes(d)); d.cells = l ? [l.a.id, l.b.id] : []; this.pose(d); } this.walk = new Walk(m.solids, o => { const l = LINKS.find(q => q.o === o); return !l || !l.doors.length || l.doors.some(d => Math.abs(d.a) > .45); }); this.parts = [...this.r.parts.values()]; const fr = new Map(m.frames.map(f => { const l = LINKS.find(q => !q.up && q.o.st === f.st && q.o.ax === f.ax && q.o.c === f.c && Math.abs(q.o.a0 - f.a0) < .01); return [f.st + f.key, l ? [l.a.id, l.b.id] : []]; })); for (const p of this.parts) if (p.st !== 'x') { if (p.room.startsWith('frame')) p.gate = fr.get(p.st + p.room); else if (p.room.startsWith('door')) p.gate = this.doors.find(d => d.parts.includes(p))?.cells || []; } this.setTime(this.hour); this.ready = true; const [st, rg, pit] = fxParts().map(q => this.r.addPart(q)); this.fx.star = st; this.fx.disc = rg; this.fx.pit = pit; pit.clay = 1; }
  pose(d) { const a = d.open * D2R * d.a, c = Math.cos(a), s = Math.sin(a), x = d.xf, r = new Float32Array(16); const R = [c, 0, -s, 0, 1, 0, s, 0, c]; for (let j = 0; j < 3; j++) for (let i = 0; i < 3; i++) r[j * 4 + i] = x[i] * R[j * 3] + x[3 + i] * R[j * 3 + 1] + x[6 + i] * R[j * 3 + 2]; r[12] = x[9]; r[13] = x[10]; r[14] = x[11]; r[15] = 1; for (const p of d.parts) p.model = r; }
  setTime(h) { this.hour = h; const s = this.sun = sunAt(h), l = this.li = light(s), S = this.S; S.sunDir = s.dir; S.sunCol = l.sunCol; S.skyTop = l.skyTop; S.skyHor = l.skyHor; S.skyAnti = l.skyAnti; S.skyCol = l.skyCol; S.night = l.night; S.lamps = l.lamps; S.sun = l.sun; S.disc = l.sun; this.envDirty = true; this.probeCell = null; }
  lamp(id) { const v = this.led.get(id); return v === undefined ? 1 : v; }
  roomLight(p) {
    const l = this.li, dim = this.extDim ?? 1; if (p.clay) return { led: 0, sky: l.level * 1.1, on: 0 }; if (p.st === 'fx') return { led: 1.1 + .4 * l.level, sky: .5, on: 1 }; if (p.st === 'x') return { led: l.lamps * 1.7, sky: l.level * dim, on: 1 }; const c = p.cells ? null : this.rooms.get(p.room), led = this.lampA(p.room) * (1 - .45 * (1 - this.inside) * l.lamps), z = c ? (c.z0 > 0 ? 1 : c.z1 < 0 ? -1 : .3) : 0, k = Math.max(0, l.sun * this.S.sunDir[2] * z) * .9; return { led, sky: p.kind === 'glass' ? l.level * dim : l.level * dim * IN_SKY * (1 + k), on: this.lampA(p.room) };
  }
  lampA(id) { const r = this.anim?.get(id); return r ?? this.lamp(id); }
  /* ---------- camera ---------- */
  matrices() { const c = this.cam, a = this.canvas.width / this.canvas.height, { fy, f } = lens(c, a), out = this.mode !== 'walk' && !this.isIn; this.fy = fy; this.S.eye = c.eye; this.S.view = M.lookAt(c.eye, M.add(c.eye, f)); this.S.proj = M.perspective(fy, a, out ? .3 : .045, 1400); this.S.proj[8] = -this.shift[0]; this.S.proj[9] = -this.shift[1]; this.fwd = f; this.vp = M.mulM(this.S.proj, this.S.view); }
  // page pixels to a ray, a point to page pixels
  ray(px, py) { const w = this.canvas.clientWidth, h = this.canvas.clientHeight, x = px / w * 2 - 1, y = 1 - py / h * 2, I = M.invert(this.vp), at = z => { const v = [0, 1, 2, 3].map(i => I[i] * x + I[4 + i] * y + I[8 + i] * z + I[12 + i]); return [v[0] / v[3], v[1] / v[3], v[2] / v[3]]; }, o = this.cam.eye; return { o, d: M.norm(M.sub(at(1), at(-1))) }; }
  toPage(p) { const q = M.project(this.vp, p); return { x: (q[0] + 1) / 2 * this.canvas.clientWidth, y: (1 - q[1]) / 2 * this.canvas.clientHeight, on: q[3] > .05 && Math.abs(q[0]) < 1.05 && Math.abs(q[1]) < 1.05, w: q[3] }; }
  orbitCam() { const o = this.orbit, P = Math.max(o.pitch, this.minP), p = P * D2R, y = o.yaw * D2R, c = this.cam; c.eye = [o.tx + Math.sin(y) * Math.cos(p) * o.dist, o.ty + Math.sin(p) * o.dist, o.tz + Math.cos(y) * Math.cos(p) * o.dist]; c.yaw = -o.yaw; c.pitch = -P; c.fov = o.fov; }
  openY(st) { return openY(st); }
  storeyShift(st) { return st === 'x' ? 0 : (openY(st) - LEV[st].y) * this.open; }
  /* ---------- one frame ---------- */
  frame(dt) {
    if (!this.ready) return; const S = this.S, r = this.r; S.time += dt; this.hooks.move?.(dt); if (this.mode === 'orbit') this.orbitCam(); this.stepDoors(dt); this.matrices(); const eye = this.cam.eye, dolly = this.open > .001; const cell = dolly ? CELLS.get('x') : cellAt(...eye); this.cell = cell; this.isIn = cell.id !== 'x'; const isOpen = l => l.o?.kind === 'open' || !l.doors.length || l.doors.some(d => Math.abs(d.a) > .02 || d.glass); let L = [];
    S.tall = this.open > .02; S.clay = smooth(.12, .8, this.open); S.casters = dolly ? 'o' + this.open.toFixed(3) + ORDER.map(k => this.floorA[k] > .5 ? 1 : 0).join('') : '';
    if (dolly) {
      const sel = this.floorSel, gone = smooth(0, .55, this.open), k = this.snap ? 1 : 1 - Math.exp(-dt * 7), cut = smooth(.1, .5, this.open); for (const f of ORDER) { const t = !sel || sel === f ? 1 : 0; this.floorA[f] += (t - this.floorA[f]) * k; if (Math.abs(t - this.floorA[f]) < .004) this.floorA[f] = t; }
      for (const p of this.parts) {
        if (p.st === 'x') { p.dy = 0; p.cut = undefined; p.fade = SKIN.has(p.room) ? gone : 0; if (p.fade > .985 || (p.kind === 'glass' && p.fade > .3)) continue; L.push(p); continue; }
        const V = LEV[p.st], lid = V.c - (V.c - CUT[p.st]) * cut, dy = this.storeyShift(p.st); p.fade = 1 - this.floorA[p.st]; if (p.fade > .985) continue; p.dy = p.room === 'cut' ? dy - (V.c - lid) : dy; p.cut = p.kind === 'cap' ? undefined : V.y + dy + lid + .001; if (p.room === 'cut' && this.open < .06) continue; L.push(p);
      } if (this.open > .3) L.push(this.fx.pit); S.outside = true; this.seen = null;
    }
    else { const v = visible(cell, eye, this.vp, isOpen); S.outside = v.outside;
      // on a phone the furniture behind the windows is left out while the street is wide
      const bare = this.q.level < 1 && cell.id === 'x' && Math.hypot(Math.max(0, Math.abs(eye[0]) - 22), Math.max(0, Math.abs(eye[2]) - 7.5)) > 30;
      for (const p of this.parts) { p.dy = 0; p.fade = 0; p.cut = undefined; if (p.st === 'x') { if (v.outside) L.push(p); } else if (bare && p.kind === 'prop') { continue; } else if (p.kind === 'cap') { continue; } else if (p.gate) { if (p.gate.some(c => v.cells.has(c))) L.push(p); } else if (v.cells.has(p.room)) L.push(p); } this.seen = v.cells; }
    // exposure follows the place and the hour
    this.inside += ((this.isIn ? 1 : 0) - this.inside) * Math.min(1, dt * 3.2); const l = this.li, sunL = l.sun * (l.sunCol[0] + l.sunCol[1] + l.sunCol[2]) / 3 * Math.max(.25, S.sunDir[1], S.sunDir[2] * .8); const outE = clamp(.92 / (l.level * .9 + sunL * .62 + .03), .27, 2), led = this.isIn ? this.lampA(cell.id) : 1, gain = GAIN[cell.type] || GAIN[cell.id] || 1, inE = lerp(clamp(.42 / (l.level * .22 + .02), 1, 4.2), .92 * gain, led); const tE = lerp(outE, inE, this.inside); S.exposure += (tE - S.exposure) * (this.snap ? 1 : Math.min(1, dt * 3.5)); this.extDim = lerp(1, clamp(outE * 1.75 / inE, .2, 1), this.inside); S.bloom = lerp(.12, .2, Math.max(this.inside, l.lamps)); S.fog = [.0015 + .0012 * l.lamps, 70, 0, this.inside > .5 ? .8 : 1]; S.vignette = this.inside > .5 ? .5 : .38; this.snap = false;
    this.effects(dt, L, dolly); S.shadowHold = this.q.level < 2 && S.time - this.shT < .12; if (r.shadows(S, this.parts.filter(p => p.kind !== 'cap'))) this.shT = S.time; this.probes(cell, L); this.mirrorFor(cell, L); r.frame(S, L);
  }
  // stars and the walking marks
  effects(dt, L, dolly) {
    const f = this.fx, t = this.S.time; f.on ||= []; for (const s of f.stars) {
      if (s.hide || (s.got && !s.fly)) continue; const out = s.room === 'x', seen = dolly ? !out && this.floorA[s.st] > .5 && this.open > .6 : out ? this.S.outside : this.seen?.has(s.room); if (!seen) continue; const p = s.part ||= { ...f.star, key: 'fx|' + s.id, room: s.room, gate: null }; let k = dolly ? 3.4 : s.big || 1, y = s.y + (dolly ? this.storeyShift(s.st) + .9 : 0) + (s.print ? 0 : Math.sin(t * 1.7 + s.x) * .035); let a = s.print ? s.turn || 0 : t * 1.35 + s.z; if (s.fly) { s.fly += dt * 1.6; if (s.fly > 2) { s.fly = 0; continue; } const u = s.fly - 1; k *= 1 + .8 * Math.sin(u * Math.PI) - u * .9; y += u * u * 1.1; a += u * 14; }
      const c = Math.cos(a) * k, n = Math.sin(a) * k; p.model = new Float32Array([c, 0, -n, 0, 0, k, 0, 0, n, 0, c, 0, s.x, y, s.z, 1]); const R = .2 * k; p.lo = [s.x - R, y - R, s.z - R]; p.hi = [s.x + R, y + R, s.z + R]; p.dy = 0; p.fade = 0; p.cut = s.print !== undefined && !dolly ? y - .18 * k + .36 * k * s.print : undefined; L.push(p); }
    const g = f.ring; if (g && !dolly) { g.t += dt; const p = g.part ||= { ...f.disc, key: 'fx|ring', room: '' }, k = 1 + .22 * Math.sin(g.t * 5) + 1.2 * Math.max(0, .25 - g.t), R = .4; p.model = new Float32Array([k, 0, 0, 0, 0, 1, 0, 0, 0, 0, k, 0, g.x, g.y + .012, g.z, 1]); p.lo = [g.x - R, g.y, g.z - R]; p.hi = [g.x + R, g.y + .03, g.z + R]; L.push(p); }
    // a paler ring under the mouse: a click here leads there
    const h = f.mark; if (h && !dolly && !g) { const p = f.markPart ||= { ...f.disc, key: 'fx|mark', room: '' }, k = .72, R = .3; p.model = new Float32Array([k, 0, 0, 0, 0, 1, 0, 0, 0, 0, k, 0, h.x, h.y + .012, h.z, 1]); p.lo = [h.x - R, h.y, h.z - R]; p.hi = [h.x + R, h.y + .03, h.z + R]; p.fade = .5; L.push(p); }
  }
  probes(cell, L) {
    const S = this.S; if (this.envDirty || this.envFace >= 0) { // the street as seen in glass and floors; while time runs, one side per frame
      let only; if (this.envFace < 0) { this.envDirty = false; if (this.flow && !this.snap) this.envFace = 0; } if (this.envFace >= 0) { only = this.envFace++; if (this.envFace > 5) this.envFace = -1; } const far = this.q.level < 1 ? ['cityF', 'treesF', 'cars'] : []; S.outside = true; S.plain = 1; S.probeBox = null; const e = this.extDim; this.extDim = 1; this.r.gl.frontFace(this.r.gl.CCW); this.r.capture(this.r.env, S, [6, 5.5, 13], this.parts.filter(p => p.st === 'x' && !SKIN.has(p.room) && !far.includes(p.room)), only); this.extDim = e; S.plain = 0; }
    if (this.open > .001) { S.probeBox = null; S.outside = true; return; }
    if (cell.id === 'x' || cell.stair && this.probeCell === cell.stair) { if (cell.id === 'x') { S.probeBox = null; } S.outside = this.outsideOf(L); return; }
    const key = cell.stair || cell.id; if (this.probeCell !== key) { this.probeCell = key; const R = this.rooms.get(cell.id), b = R ? [R.ix0, R.y, R.iz0, R.ix1, R.y + R.h, R.iz1] : [cell.x0, cell.y0, cell.z0, cell.x1, cell.y1, cell.z1], pos = [(b[0] + b[3]) / 2, b[1] + 1.55, (b[2] + b[5]) / 2]; S.probeBox = null; S.plain = 1; S.outside = true; const near = this.parts.filter(p => (p.st === cell.st && this.seen?.has(p.room) && p.kind !== 'cap') || (p.st === 'x' && !['cityF', 'treesF'].includes(p.room))); this.r.capture(this.r.roomEnv, S, pos, near); S.plain = 0; this.box = b; } S.probeBox = this.box; S.outside = this.outsideOf(L);
  }
  outsideOf(L) { return L.some(p => p.st === 'x'); }
  mirrorFor(cell, L) { const S = this.S; S.mirror = null; S.mirrorList = null; if (!this.q.mirror || this.open > .001) return; if (cell.id === 'dance') { const z = this.rooms.get('dance').iz0 + .022; S.mirror = [0, 0, 1, z]; this.r.mirrorScale(this.q.level > 1 ? 1.4 : this.q.mirror * 1.8); } else if (cell.id !== 'x' && !cell.stair) { const y = LEV[cell.st].y; if (this.cam.eye[1] > y + .2) { S.mirror = [0, 1, 0, y]; this.r.mirrorScale(this.q.mirror); } } if (S.mirror) S.mirrorList = L.filter(p => p.st !== 'x' || !['cityF', 'treesF', 'groundf', 'groundn'].includes(p.room)); }
  stepDoors(dt) { const e = this.cam.eye, w = this.mode === 'walk' || this.auto; let mv = false; for (const d of this.doors) { let t = 0; if (this.force?.has(d.id) || this.force?.has(d.key)) t = 1; else if (w && !d.shut && Math.abs(e[1] - 1.6 - LEV[d.st].y) < 1.2) { const a = d.ax === 'z' ? e[0] - (d.a0 + d.a1) / 2 : e[2] - (d.a0 + d.a1) / 2, b = (d.ax === 'z' ? e[2] : e[0]) - d.c; t = Math.abs(a) < d.w / 2 + .75 && Math.abs(b) < (d.t ? 2.3 : 1.75) ? 1 : 0; } if (this.ajar) t = Math.max(t, d.shut ? 0 : this.ajar); if (t !== d.t) { if (t && !d.t) this.hooks.door?.(d); d.t = t; } if (Math.abs(d.a - d.t) > .001) { const k = 1 - Math.exp(-dt * 5.2); d.a += (d.t - d.a) * k; if (Math.abs(d.a - d.t) < .003) d.a = d.t; this.pose(d); mv = true; } } if (mv) this.moved = true; }
  quality(name) { this.tier = name; const k = TIERS[name]; this.q = { ...this.q, level: k.level, msaa: k.msaa, mirror: k.mirror, px: k.px, dpr: k.dpr }; this.r.setQuality(this.q); this.probeCell = null; this.size(); }
  size() { const c = this.canvas, w = c.clientWidth || innerWidth, h = c.clientHeight || innerHeight, d = Math.min(devicePixelRatio || 1, this.q.dpr); let W = w * d, H = h * d; const k = Math.min(1, Math.sqrt(this.q.px / (W * H))); W = Math.max(2, Math.round(W * k)); H = Math.max(2, Math.round(H * k)); if (c.width !== W || c.height !== H) { c.width = W; c.height = H; } this.r.resize(Math.max(2, Math.round(W * this.res)), Math.max(2, Math.round(H * this.res))); }
}
async function geometry() { try { const w = new Worker(new URL('./worker.js', import.meta.url), { type: 'module' }); return await new Promise((ok, no) => { const t = setTimeout(() => no(Error('slow')), 60000); w.onmessage = e => { clearTimeout(t); ok(e.data); w.terminate(); }; w.onerror = e => { clearTimeout(t); no(e); }; w.postMessage(0); }); } catch { const { build, pack } = await import('./build.js'); const { B, meta } = build(); return { meta, parts: [...B.parts.values()].filter(p => p.ni).map(pack) }; } }
