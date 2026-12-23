// Floor plan: storeys, room rectangles, doors, windows. X runs along the facade (right when facing it), +Z is the street.
// The outside is measured on two photographs: ten window columns 3 m apart, then a set-back end bay on the right; storeys 1.2 to 1.4 times the bay.
// Which room sits where is a plausible layout. Columns are numbered 3..12 from the left, 14 is the stair window at the back of the end bay.
export const X0 = -15.92, X1 = 18.8, ZF = 7.5, ZB = -7.5, XL = -15.62, XR = 18.5, IZ = 7.2, CZ = 1.46, HP = .06;
export const XM = 15.42, XE = 15.28, ZG = 6.2, ZE = 5.9;     // where the main front ends, the partition behind it, the front of the end bay and its inner face
export const P = k => -18.77 + 3 * k;                       // pier centres = partition lines, k = 2..11
export const COLS = [3, 4, 5, 6, 7, 8, 9, 10, 11, 12];
export const WIN = k => k === 14 ? 16.19 : -21 + 3 * (k - 1), WW = 1.46, WH = 1.7, SILL = .9;
export const LEV = {
  b: { y: -2.95, H: 3.3, c: 3.12, n: 0 }, 1: { y: .65, H: 3.7, c: 3.25, n: 1 }, 2: { y: 4.7, H: 3.4, c: 3.25, n: 2 }, 3: { y: 8.4, H: 3.4, c: 3.25, n: 3 }, 4: { y: 12.1, H: 3.4, c: 3.25, n: 4 },
};
export const ORDER = ['b', '1', '2', '3', '4'];
// id, storey, x0, x1, z0, z1, type, options. conf: 'photo' = look taken from photographs, 'guess' = the room is known to exist, its look is not
const F = [CZ, IZ], R = [-IZ, -CZ], E = [CZ, ZE];
export const ROOMS = [
  // ground floor
  ['lobby', '1', P(8), XE, -CZ, IZ, 'lobby', { conf: 'photo' }],
  ['hall1', '1', XL, P(8), -CZ, CZ, 'hall1', { conf: 'photo' }], ['vest1', '1', XE, XR, -CZ, CZ, 'vest', { conf: 'guess' }],
  ['office', '1', P(6), P(8), ...F, 'office', { conf: 'photo', pl: 2 }], ['meeting', '1', P(3), P(6), ...F, 'meeting', { conf: 'photo', pl: 1 }], ['director', '1', XL, P(3), ...F, 'director', { conf: 'photo', pl: 0 }],
  ['prep', '1', P(3), P(6), ...R, 'primary', { conf: 'photo', pl: 3, art: 'wall_a', board: 'chalk_uz', seed: 3 }], ['store1', '1', P(2), P(3), ...R, 'closed', {}], ['wc1', '1', P(6), P(7), ...R, 'wc', { conf: 'guess', pl: 25 }],
  ['exit1', '1', P(7), P(8), ...R, 'exit', { conf: 'guess' }], ['staff', '1', P(8), XE, ...R, 'staff', { conf: 'guess', pl: 23 }], ['st1', '1', XE, XR, ...E, 'closed', {}],
  // second floor: primary school and the London wall
  ['london', '2', P(8), XE, -CZ, IZ, 'london', { conf: 'photo' }], ['hall2', '2', XL, P(8), -CZ, CZ, 'hall2', { conf: 'photo' }], ['vest2', '2', XE, XR, -CZ, CZ, 'vest', { conf: 'guess' }],
  ['c1a', '2', P(5), P(8), ...F, 'primary', { conf: 'photo', pl: 4, art: 'wall_b', board: 'chalk_ru', poster: 'p_ru', seed: 11 }], ['c2a', '2', P(2), P(5), ...F, 'primary', { conf: 'photo', pl: 6, art: 'wall_d', board: 'chalk_en', poster: 'p_en', seed: 13 }], ['st2', '2', XL, P(2), ...F, 'closed', {}],
  ['c3a', '2', P(3), P(6), ...R, 'primary', { conf: 'photo', pl: 8, art: 'wall_c', board: 'chalk_uz', poster: 'p_mult', seed: 15 }], ['st2b', '2', P(2), P(3), ...R, 'closed', {}], ['wc2', '2', P(6), P(7), ...R, 'wc', { conf: 'guess', pl: 25 }],
  ['c4a', '2', P(7), P(10), ...R, 'primary', { conf: 'photo', pl: 9, art: 'wall_b', board: 'chalk_en', poster: 'p_en', seed: 16, door: 3.62 }], ['medic', '2', P(10), XE, ...R, 'medic', { conf: 'guess', pl: 24 }], ['st2c', '2', XE, XR, ...E, 'closed', {}],
  // third floor: IT and robotics
  ['hall3', '3', XL, XE, -CZ, CZ, 'hall3', { conf: 'photo' }], ['vest3', '3', XE, XR, -CZ, CZ, 'vest', { conf: 'guess' }],
  ['it', '3', P(8), XE, ...F, 'it', { conf: 'photo', pl: 17 }], ['robot', '3', P(5), P(8), ...F, 'robot', { conf: 'photo', pl: 18 }], ['c5a', '3', P(2), P(5), ...F, 'senior', { conf: 'photo', pl: 10, board: 'wb_virus', poster: 'p_solar', seed: 21 }], ['st3', '3', XL, P(2), ...F, 'closed', {}],
  ['c8a', '3', P(3), P(6), ...R, 'senior', { conf: 'photo', pl: 13, board: 'wb_virus', poster: 'p_solar', seed: 24 }], ['st3b', '3', P(2), P(3), ...R, 'closed', {}], ['wc3', '3', P(6), P(7), ...R, 'wc', { conf: 'guess', pl: 25 }], ['c9a', '3', P(7), P(10), ...R, 'senior', { conf: 'photo', pl: 14, board: 'wb_code', poster: 'p_table', seed: 25 }], ['st3c', '3', P(10), XE, ...R, 'closed', {}], ['st3d', '3', XE, XR, ...E, 'closed', {}],
  // fourth floor: dance studio and more classes
  ['hall4', '4', XL, XE, -CZ, CZ, 'hall4', { conf: 'photo' }], ['vest4', '4', XE, XR, -CZ, CZ, 'vest', { conf: 'guess' }],
  ['dance', '4', P(8), XE, ...F, 'dance', { conf: 'photo', pl: 19 }], ['c10a', '4', P(5), P(8), ...F, 'senior', { conf: 'photo', pl: 15, board: 'wb_sat', poster: 'p_table', seed: 31 }], ['c11a', '4', P(2), P(5), ...F, 'senior', { conf: 'photo', pl: 16, board: 'wb_sat', poster: 'p_en', seed: 32 }], ['st4', '4', XL, P(2), ...F, 'closed', {}],
  ['c7a', '4', P(3), P(6), ...R, 'senior', { conf: 'photo', pl: 12, board: 'wb_sat', poster: 'p_table', seed: 23 }], ['st4b', '4', P(2), P(3), ...R, 'closed', {}], ['wc4', '4', P(6), P(7), ...R, 'wc', { conf: 'guess', pl: 25 }], ['c6a', '4', P(7), P(10), ...R, 'senior', { conf: 'photo', pl: 11, board: 'wb_code', poster: 'p_en', seed: 22 }], ['chess', '4', P(10), XE, ...R, 'chess', { conf: 'guess', pl: 26 }], ['st4c', '4', XE, XR, ...E, 'closed', {}],
  // basement
  ['vestb', 'b', XE, XR, -CZ, ZE, 'vestb', { conf: 'guess' }], ['canteen', 'b', P(8), XE, -IZ, IZ, 'canteen', { conf: 'photo', pl: 20 }], ['event', 'b', P(4), P(8), -IZ, IZ, 'event', { conf: 'photo', pl: 22 }], ['sambo', 'b', XL, P(4), -CZ, IZ, 'sambo', { conf: 'photo', pl: 21 }], ['stb', 'b', P(2), P(4), ...R, 'closed', {}],
].map(([id, st, x0, x1, z0, z1, type, o]) => ({ id, st, x0, x1, z0, z1, type, ...o }));
export const STAIRS = [{ id: 'A', x0: XE, x1: XR, dir: 1 }, { id: 'B', x0: XL, x1: P(2), dir: -1 }];     // both behind the corridor, z -7.2 .. -1.46

// openings. ax 'z': the wall is a plane z = c and the opening spans x a0..a1; ax 'x': plane x = c, spans z. Heights from the storey floor.
const O = []; const add = (st, ax, c, a0, a1, y0, y1, kind, o = {}) => O.push({ st, ax, c, a0, a1, y0, y1, kind, ...o });
const door = (st, c, x, id, o = {}) => add(st, 'z', c, x - (o.w || .92) / 2, x + (o.w || .92) / 2, 0, o.h || 2.12, 'door', { id, ...o });
// class doors stand next to the board end (local a = 1.7 from the board wall); front rooms have the board at low x, rear rooms at high x
const near = (r, a) => r.z0 > 0 ? r.x0 + (r.x0 === XL ? 0 : HP) + a : r.x1 - HP - a;
for (const r of ROOMS) {
  const wall = r.z0 === CZ ? CZ : r.z1 === -CZ ? -CZ : null; if (wall === null) continue;
  if (r.type === 'primary' || r.type === 'senior') door(r.st, wall, r.door ?? near(r, 1.72), r.id, { look: r.type === 'primary' ? 'kids' : 'white', into: 1 });
  else if (['office', 'meeting', 'director', 'staff', 'medic', 'it', 'robot', 'dance', 'chess'].includes(r.type)) door(r.st, wall, r.id === 'it' || r.id === 'dance' ? 14.2 : near(r, 1.3), r.id, { look: 'white', into: 1 });
  else if (r.type === 'wc') door(r.st, wall, (r.x0 + r.x1) / 2, r.id, { look: 'white', w: .82, into: 1 });
  else if (r.type === 'closed') { door(r.st, wall, near(r, 1.3), r.id, { look: 'white', shut: 1 }); }
  else if (r.type === 'exit') add(r.st, 'z', wall, r.x0 + .3, r.x1 - .3, 0, 2.6, 'open');
}
add('1', 'z', -7.35, P(7.5) - .8, P(7.5) + .8, 0, 2.3, 'gdoor', { id: 'yard', w: 1.6 });                         // back door to the pitch
add('1', 'z', 7.35, 10.33, 12.13, 0, 2.3, 'gdoor', { id: 'main', w: 1.8 });                                      // main entrance under the slat strip
for (const st of ORDER) { for (const s of STAIRS) if (!(st === 'b' && s.id === 'B')) add(st, 'z', -CZ, s.x0 + (s.id === 'A' ? HP + .1 : .1), s.x1 - (s.id === 'A' ? .1 : HP + .1), 0, 2.75, 'open'); }
add('b', 'z', -CZ, XL + .1, P(2) - HP - .1, 0, 2.6, 'open');
add('b', 'x', XE, 2.2, 4.0, 0, 2.3, 'door2', { id: 'canteen', look: 'white', w: 1.8 }); add('b', 'x', P(8), -.9, .9, 0, 2.3, 'door2', { id: 'event', look: 'white', w: 1.8 }); add('b', 'x', P(4), 2.0, 3.8, 0, 2.3, 'door2', { id: 'sambo', look: 'white', w: 1.8 });
// open passages between corridor pieces and halls: whole width
add('1', 'x', P(8), -CZ + HP, CZ - HP, 0, 3.7, 'open', { full: 1 }); add('1', 'x', XE, -CZ + HP, CZ - HP, 0, 3.7, 'open', { full: 1 }); add('2', 'x', P(8), -CZ + HP, CZ - HP, 0, 3.4, 'open', { full: 1 }); add('2', 'x', XE, -CZ + HP, CZ - HP, 0, 3.4, 'open', { full: 1 }); add('3', 'x', XE, -CZ + HP, CZ - HP, 0, 3.4, 'open', { full: 1 }); add('4', 'x', XE, -CZ + HP, CZ - HP, 0, 3.4, 'open', { full: 1 });
const well = (c, k, st) => c < 0 && (k === 3 || k === 14) && st !== '4';
for (const st of ['2', '3', '4']) for (const k of [...COLS, 14]) for (const c of [7.35, -7.35]) { if (k === 14 && c > 0) continue; const w = well(c, k, st); add(st, 'z', c, WIN(k), WIN(k) + WW, w ? 2.15 : SILL, w ? 3.3 : SILL + WH, 'win', { k, well: w }); }
// the end bay has one small window a storey
for (const st of ['2', '3', '4']) add(st, 'z', 6.05, 15.86, 17.36, 1.75, 2.3, 'low', { k: 15 });
// ground floor: glass only by the entrance, single windows in the dark wall to the left of it, ordinary windows behind
export const SHOP = [[P(8) + .24, P(9) - .24], [P(9) + .24, 10.27], [12.19, 15.0]];
for (const [a, z] of SHOP) add('1', 'z', 7.35, a, z, .08, 3.2, 'shop', {});
for (const k of COLS) if (k < 10) add('1', 'z', 7.35, WIN(k), WIN(k) + WW, SILL, SILL + WH, 'win', { k });
for (const k of [...COLS, 14]) if (k !== 9) { const w = k === 3 || k === 14; add('1', 'z', -7.35, WIN(k), WIN(k) + WW, w ? 2.45 : SILL, w ? 3.7 : SILL + WH, 'win', { k, well: w }); }
// basement: high clerestory windows at the back
for (const k of COLS) add('b', 'z', -7.35, WIN(k), WIN(k) + WW, 2.52, 3.05, 'low', { k });
export const OPEN = O;

// Letters of the sign over the entrance, measured on a photograph: left and right edge in cap heights from the emblem's centre
export const SIGN = [['Z', -5.58, -4.765], ['A', -4.623, -3.803], ['M', -3.65, -2.667], ['I', -2.525, -2.208], ['N', -2.066, -1.268], ['M', 1.279, 2.262], ['A', 2.415, 3.246], ['K', 3.399, 4.197], ['T', 4.339, 5.14], ['A', 5.29, 6.11], ['B', 6.26, 7.03], ['I', 7.18, 7.5]];
