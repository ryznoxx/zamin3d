// Floor plan: storeys, room rectangles, doors, windows. X runs along the facade (right when facing it), +Z is the street.
// Known to be off: photographs show 10 window columns and a set-back end bay, and storeys 1.4 times the bay; the model has 14 columns.
// which room sits where is a plausible layout.
export const X0 = -22.25, X1 = 22.25, ZF = 7.5, ZB = -7.5, XL = -21.95, XR = 21.95, IZ = 7.2, CZ = 1.46, HP = .06;
export const P = k => -18.77 + 3 * k;                       // pier centres = partition lines, k = 0..12
export const WIN = k => -21 + 3 * (k - 1), WW = 1.46, WH = 1.7, SILL = .9;
export const LEV = {
  b: { y: -2.95, H: 3.3, c: 3.12, n: 0 }, 1: { y: .65, H: 3.7, c: 3.25, n: 1 }, 2: { y: 4.7, H: 3.1, c: 2.92, n: 2 }, 3: { y: 8.1, H: 3.1, c: 2.92, n: 3 }, 4: { y: 11.5, H: 3.1, c: 2.92, n: 4 },
};
export const ORDER = ['b', '1', '2', '3', '4'];
// id, storey, x0, x1, z0, z1, type, options. conf: 'photo' = look taken from photographs, 'guess' = the room is known to exist, its look is not
const F = [CZ, IZ], R = [-IZ, -CZ];
export const ROOMS = [
  // ground floor
  ['lobby', '1', P(8), P(12), -CZ, IZ, 'lobby', { conf: 'photo' }],
  ['hall1', '1', XL, P(8), -CZ, CZ, 'hall1', { conf: 'photo' }], ['vest1', '1', P(12), XR, -CZ, CZ, 'vest', { conf: 'guess' }],
  ['office', '1', P(4), P(8), ...F, 'office', { conf: 'photo', pl: 2 }], ['meeting', '1', P(1), P(4), ...F, 'meeting', { conf: 'photo', pl: 1 }], ['director', '1', XL, P(1), ...F, 'director', { conf: 'photo', pl: 0 }],
  ['medic', '1', P(12), XR, ...F, 'medic', { conf: 'guess', pl: 24 }],
  ['prep', '1', P(0), P(3), ...R, 'primary', { conf: 'photo', pl: 3, art: 'wall_a', board: 'chalk_uz', seed: 3 }], ['staff', '1', P(3), P(6), ...R, 'staff', { conf: 'guess', pl: 23 }], ['wc1', '1', P(6), P(7), ...R, 'wc', { conf: 'guess', pl: 25 }],
  ['exit1', '1', P(7), P(8), ...R, 'exit', { conf: 'guess' }], ['store1', '1', P(8), P(12), ...R, 'closed', {}],
  // second floor: primary school and the London wall
  ['london', '2', P(8), P(12), -CZ, IZ, 'london', { conf: 'photo' }], ['hall2', '2', XL, P(8), -CZ, CZ, 'hall2', { conf: 'photo' }], ['vest2', '2', P(12), XR, -CZ, CZ, 'vest', { conf: 'guess' }],
  ['c1a', '2', P(5), P(8), ...F, 'primary', { conf: 'photo', pl: 4, art: 'wall_b', board: 'chalk_ru', poster: 'p_ru', seed: 11 }], ['c1b', '2', P(2), P(5), ...F, 'primary', { conf: 'photo', pl: 5, art: 'wall_c', board: 'chalk_uz', poster: 'p_uz', seed: 12 }], ['c2a', '2', XL, P(2), ...F, 'primary', { conf: 'photo', pl: 6, art: 'wall_d', board: 'chalk_en', poster: 'p_en', seed: 13 }],
  ['c2b', '2', P(0), P(3), ...R, 'primary', { conf: 'photo', pl: 7, art: 'wall_c', board: 'chalk_uz', poster: 'p_mult', seed: 14 }], ['c3a', '2', P(3), P(6), ...R, 'primary', { conf: 'photo', pl: 8, art: 'wall_a', board: 'chalk_ru', poster: 'p_ru', seed: 15 }], ['wc2', '2', P(6), P(7), ...R, 'wc', { conf: 'guess', pl: 25 }],
  ['c4a', '2', P(7), P(10), ...R, 'primary', { conf: 'photo', pl: 9, art: 'wall_b', board: 'chalk_en', poster: 'p_en', seed: 16, door: 3.62 }], ['chess', '2', P(10), P(12), ...R, 'chess', { conf: 'guess', pl: 26 }], ['med2', '2', P(12), XR, ...F, 'closed', {}],
  // third floor: IT and robotics
  ['hall3', '3', XL, P(12), -CZ, CZ, 'hall3', { conf: 'photo' }], ['vest3', '3', P(12), XR, -CZ, CZ, 'vest', { conf: 'guess' }],
  ['it', '3', P(8), P(12), ...F, 'it', { conf: 'photo', pl: 17 }], ['robot', '3', P(5), P(8), ...F, 'robot', { conf: 'photo', pl: 18 }], ['c5a', '3', P(2), P(5), ...F, 'senior', { conf: 'photo', pl: 10, board: 'wb_virus', poster: 'p_solar', seed: 21 }], ['c6a', '3', XL, P(2), ...F, 'senior', { conf: 'photo', pl: 11, board: 'wb_code', poster: 'p_en', seed: 22 }],
  ['c7a', '3', P(0), P(3), ...R, 'senior', { conf: 'photo', pl: 12, board: 'wb_sat', poster: 'p_table', seed: 23 }], ['c8a', '3', P(3), P(6), ...R, 'senior', { conf: 'photo', pl: 13, board: 'wb_virus', poster: 'p_solar', seed: 24 }], ['wc3', '3', P(6), P(7), ...R, 'wc', { conf: 'guess', pl: 25 }], ['c9a', '3', P(7), P(10), ...R, 'senior', { conf: 'photo', pl: 14, board: 'wb_code', poster: 'p_table', seed: 25 }], ['st3', '3', P(10), P(12), ...R, 'closed', {}], ['st3b', '3', P(12), XR, ...F, 'closed', {}],
  // fourth floor: dance studio and the oldest classes
  ['hall4', '4', XL, P(12), -CZ, CZ, 'hall4', { conf: 'photo' }], ['vest4', '4', P(12), XR, -CZ, CZ, 'vest', { conf: 'guess' }],
  ['dance', '4', P(8), P(12), ...F, 'dance', { conf: 'guess', pl: 19 }], ['c10a', '4', P(5), P(8), ...F, 'senior', { conf: 'photo', pl: 15, board: 'wb_sat', poster: 'p_table', seed: 31 }], ['c11a', '4', P(2), P(5), ...F, 'senior', { conf: 'photo', pl: 16, board: 'wb_sat', poster: 'p_en', seed: 32 }], ['st4', '4', XL, P(2), ...F, 'closed', {}],
  ['st4b', '4', P(0), P(6), ...R, 'closed', {}], ['wc4', '4', P(6), P(7), ...R, 'wc', { conf: 'guess', pl: 25 }], ['st4c', '4', P(7), P(12), ...R, 'closed', {}], ['st4d', '4', P(12), XR, ...F, 'closed', {}],
  // basement
  ['vestb', 'b', P(12), XR, -CZ, IZ, 'vestb', { conf: 'guess' }], ['canteen', 'b', P(7), P(12), -IZ, IZ, 'canteen', { conf: 'photo', pl: 20 }], ['event', 'b', P(2), P(7), -IZ, IZ, 'event', { conf: 'photo', pl: 22 }], ['sambo', 'b', XL, P(2), -CZ, IZ, 'sambo', { conf: 'photo', pl: 21 }], ['stb', 'b', P(0), P(2), ...R, 'closed', {}],
].map(([id, st, x0, x1, z0, z1, type, o]) => ({ id, st, x0, x1, z0, z1, type, ...o }));
export const STAIRS = [{ id: 'A', x0: P(12), x1: XR, dir: 1 }, { id: 'B', x0: XL, x1: P(0), dir: -1 }];     // both behind the corridor, z -7.2 .. -1.46

// openings. ax 'z': the wall is a plane z = c and the opening spans x a0..a1; ax 'x': plane x = c, spans z. Heights from the storey floor.
const O = []; const add = (st, ax, c, a0, a1, y0, y1, kind, o = {}) => O.push({ st, ax, c, a0, a1, y0, y1, kind, ...o });
const door = (st, c, x, id, o = {}) => add(st, 'z', c, x - (o.w || .92) / 2, x + (o.w || .92) / 2, 0, o.h || 2.12, 'door', { id, ...o });
// class doors stand next to the board end (local a = 1.7 from the board wall); front rooms have the board at low x, rear rooms at high x
const near = (r, a) => r.z0 > 0 ? r.x0 + (r.x0 === XL ? 0 : HP) + a : r.x1 - HP - a;
for (const r of ROOMS) {
  const wall = r.z0 === CZ ? CZ : r.z1 === -CZ ? -CZ : null; if (wall === null) continue;
  if (r.type === 'primary' || r.type === 'senior') door(r.st, wall, r.door ?? near(r, 1.72), r.id, { look: r.type === 'primary' ? 'kids' : 'white', into: 1 });
  else if (['office', 'meeting', 'director', 'staff', 'medic', 'it', 'robot', 'dance', 'chess'].includes(r.type)) door(r.st, wall, r.id === 'office' ? 0 : r.id === 'it' ? 14.6 : r.id === 'dance' ? 14.6 : r.id === 'medic' ? 19.9 : near(r, 1.3), r.id, { look: 'white', into: 1 });
  else if (r.type === 'wc') door(r.st, wall, (r.x0 + r.x1) / 2, r.id, { look: 'white', w: .82, into: 1 });
  else if (r.type === 'closed') { door(r.st, wall, near(r, 1.3), r.id, { look: 'white', shut: 1 }); }
  else if (r.type === 'exit') add(r.st, 'z', wall, r.x0 + .3, r.x1 - .3, 0, 2.6, 'open');
}
add('1', 'z', -7.35, P(7.5) - .8, P(7.5) + .8, 0, 2.3, 'gdoor', { id: 'yard', w: 1.6 });                         // back door to the pitch
add('1', 'z', 7.35, 10.33, 12.13, 0, 2.3, 'gdoor', { id: 'main', w: 1.8 });                                      // main entrance under the slat strip
for (const st of ORDER) { for (const s of STAIRS) if (!(st === 'b' && s.id === 'B')) add(st, 'z', -CZ, s.x0 + (s.id === 'A' ? HP + .1 : .1), s.x1 - (s.id === 'A' ? .1 : HP + .1), 0, 2.75, 'open'); }
add('b', 'z', -CZ, XL + .1, P(0) - HP - .1, 0, 2.6, 'open');
add('b', 'x', P(12), 2.2, 4.0, 0, 2.3, 'door2', { id: 'canteen', look: 'white', w: 1.8 }); add('b', 'x', P(7), -.9, .9, 0, 2.3, 'door2', { id: 'event', look: 'white', w: 1.8 }); add('b', 'x', P(2), 2.0, 3.8, 0, 2.3, 'door2', { id: 'sambo', look: 'white', w: 1.8 });
// open passages between corridor pieces and halls: whole width
add('1', 'x', P(8), -CZ + HP, CZ - HP, 0, 3.7, 'open', { full: 1 }); add('1', 'x', P(12), -CZ + HP, CZ - HP, 0, 3.7, 'open', { full: 1 }); add('2', 'x', P(8), -CZ + HP, CZ - HP, 0, 3.1, 'open', { full: 1 }); add('2', 'x', P(12), -CZ + HP, CZ - HP, 0, 3.1, 'open', { full: 1 }); add('3', 'x', P(12), -CZ + HP, CZ - HP, 0, 3.1, 'open', { full: 1 }); add('4', 'x', P(12), -CZ + HP, CZ - HP, 0, 3.1, 'open', { full: 1 });
for (const st of ['2', '3', '4']) for (let k = 1; k <= 14; k++) for (const c of [7.35, -7.35]) { const well = c < 0 && (k === 1 || k === 14) && st !== '4'; add(st, 'z', c, WIN(k), WIN(k) + WW, well ? 2.15 : SILL, well ? 3.3 : SILL + WH, 'win', { k, well }); }
// ground floor: glazed shop front on the street side, ordinary windows behind
export const SHOP = []; for (let k = 0; k <= 13; k++) { const a = k === 0 ? X0 + .55 : P(k - 1) + .24, z = k === 13 ? X1 - 2.6 : P(k) - .24; if (k === 10 || k === 11) continue; SHOP.push([a, z]); }
SHOP.push([P(9) + .24, 10.27], [12.19, P(11) - .24]); SHOP.sort((a, b) => a[0] - b[0]);
for (const [a, z] of SHOP) add('1', 'z', 7.35, a, z, .08, 3.2, 'shop', {});
for (let k = 1; k <= 14; k++) if (!(WIN(k) > P(7) - .5 && WIN(k) < P(8))) { const well = k === 1 || k === 14; add('1', 'z', -7.35, WIN(k), WIN(k) + WW, well ? 2.45 : SILL, well ? 3.7 : SILL + WH, 'win', { k, well }); }
// basement: high clerestory windows at the back
for (let k = 1; k <= 13; k++) add('b', 'z', -7.35, WIN(k), WIN(k) + WW, 2.52, 3.05, 'low', { k });
export const OPEN = O;

// Letters of the sign over the entrance, measured on a photograph: left and right edge in cap heights from the emblem's centre
export const SIGN = [['Z', -5.58, -4.765], ['A', -4.623, -3.803], ['M', -3.65, -2.667], ['I', -2.525, -2.208], ['N', -2.066, -1.268], ['M', 1.279, 2.262], ['A', 2.415, 3.246], ['K', 3.399, 4.197], ['T', 4.339, 5.14], ['A', 5.29, 6.11], ['B', 6.26, 7.03], ['I', 7.18, 7.5]];
