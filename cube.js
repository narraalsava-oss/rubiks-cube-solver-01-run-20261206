// Cubie model of the 3x3x3 cube (fresh implementation of the standard Kociemba
// cubie representation). Faces in order U, R, F, D, L, B. A move is an integer
// face*3 + power (0 = quarter turn clockwise as seen from outside that face,
// 1 = half turn, 2 = counter-clockwise quarter turn) in the half-turn metric.
//
// Corner slots: URF UFL ULB UBR DFR DLF DBL DRB (0..7).
// Edge slots:   UR UF UL UB DR DF DL DB FR FL BL BR (0..11).
// cp[i] = which corner cubie sits in slot i; co[i] = its twist (0..2).
// ep[i] = which edge cubie sits in slot i; eo[i] = its flip (0..1).

export const FACES = 'URFDLB';
export const moveName = (m) => FACES[(m / 3) | 0] + ['', '2', "'"][m % 3];

export function parseMoves(text) {
  const out = [];
  for (const tok of String(text).split(/\s+/)) {
    if (tok === '') continue;
    const m = /^([URFDLB])([2']?)$/.exec(tok);
    if (m === null) return null;
    out.push(FACES.indexOf(m[1]) * 3 + (m[2] === '' ? 0 : m[2] === '2' ? 1 : 2));
  }
  return out;
}

// The six quarter turns as cubie permutations + orientation deltas.
// cp[to] = the corner that moves INTO slot `to` (i.e. new[to] = old[cp[to]]).
const QUARTER = [
  // U
  { cp: [3, 0, 1, 2, 4, 5, 6, 7], co: [0, 0, 0, 0, 0, 0, 0, 0],
    ep: [3, 0, 1, 2, 4, 5, 6, 7, 8, 9, 10, 11], eo: [0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0] },
  // R
  { cp: [4, 1, 2, 0, 7, 5, 6, 3], co: [2, 0, 0, 1, 1, 0, 0, 2],
    ep: [8, 1, 2, 3, 11, 5, 6, 7, 4, 9, 10, 0], eo: [0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0] },
  // F
  { cp: [1, 5, 2, 3, 0, 4, 6, 7], co: [1, 2, 0, 0, 2, 1, 0, 0],
    ep: [0, 9, 2, 3, 4, 8, 6, 7, 1, 5, 10, 11], eo: [0, 1, 0, 0, 0, 1, 0, 0, 1, 1, 0, 0] },
  // D
  { cp: [0, 1, 2, 3, 5, 6, 7, 4], co: [0, 0, 0, 0, 0, 0, 0, 0],
    ep: [0, 1, 2, 3, 5, 6, 7, 4, 8, 9, 10, 11], eo: [0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0] },
  // L
  { cp: [0, 2, 6, 3, 4, 1, 5, 7], co: [0, 1, 2, 0, 0, 2, 1, 0],
    ep: [0, 1, 10, 3, 4, 5, 9, 7, 8, 2, 6, 11], eo: [0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0] },
  // B
  { cp: [0, 1, 3, 7, 4, 5, 2, 6], co: [0, 0, 1, 2, 0, 0, 2, 1],
    ep: [0, 1, 2, 11, 4, 5, 6, 10, 8, 9, 3, 7], eo: [0, 0, 0, 1, 0, 0, 0, 1, 0, 0, 1, 1] },
];

export class Cube {
  constructor(o) {
    this.cp = o ? o.cp.slice() : [0, 1, 2, 3, 4, 5, 6, 7];
    this.co = o ? o.co.slice() : [0, 0, 0, 0, 0, 0, 0, 0];
    this.ep = o ? o.ep.slice() : [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11];
    this.eo = o ? o.eo.slice() : [0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0];
  }
  clone() { return new Cube(this); }

  // Apply one quarter turn of `face` (0..5) to this cube.
  quarter(face) {
    const q = QUARTER[face];
    const cp = new Array(8), co = new Array(8);
    for (let to = 0; to < 8; to++) { cp[to] = this.cp[q.cp[to]]; co[to] = (this.co[q.cp[to]] + q.co[to]) % 3; }
    const ep = new Array(12), eo = new Array(12);
    for (let to = 0; to < 12; to++) { ep[to] = this.ep[q.ep[to]]; eo[to] = (this.eo[q.ep[to]] + q.eo[to]) % 2; }
    this.cp = cp; this.co = co; this.ep = ep; this.eo = eo;
    return this;
  }

  // Apply move number m (face*3 + power).
  turn(m) {
    const face = (m / 3) | 0;
    const times = (m % 3) + 1;
    for (let k = 0; k < times; k++) this.quarter(face);
    return this;
  }
  apply(moves) { for (const m of moves) this.turn(m); return this; }

  isSolved() {
    for (let i = 0; i < 8; i++) if (this.cp[i] !== i || this.co[i] !== 0) return false;
    for (let i = 0; i < 12; i++) if (this.ep[i] !== i || this.eo[i] !== 0) return false;
    return true;
  }
}

// Facelet tables: for corner slot i, the three facelet indices (in Kociemba
// order U,R,F,D,L,B x 9) of its U/D, then other two colours; for edge slot i,
// the two facelet indices.
const fidx = (face, n) => 9 * FACES.indexOf(face) + n - 1;
const CORNER_FACELET = [
  [fidx('U', 9), fidx('R', 1), fidx('F', 3)], [fidx('U', 7), fidx('F', 1), fidx('L', 3)],
  [fidx('U', 1), fidx('L', 1), fidx('B', 3)], [fidx('U', 3), fidx('B', 1), fidx('R', 3)],
  [fidx('D', 3), fidx('F', 9), fidx('R', 7)], [fidx('D', 1), fidx('L', 9), fidx('F', 7)],
  [fidx('D', 7), fidx('B', 9), fidx('L', 7)], [fidx('D', 9), fidx('R', 9), fidx('B', 7)],
];
const EDGE_FACELET = [
  [fidx('U', 6), fidx('R', 2)], [fidx('U', 8), fidx('F', 2)], [fidx('U', 4), fidx('L', 2)], [fidx('U', 2), fidx('B', 2)],
  [fidx('D', 6), fidx('R', 8)], [fidx('D', 2), fidx('F', 8)], [fidx('D', 4), fidx('L', 8)], [fidx('D', 8), fidx('B', 8)],
  [fidx('F', 6), fidx('R', 4)], [fidx('F', 4), fidx('L', 6)], [fidx('B', 6), fidx('L', 4)], [fidx('B', 4), fidx('R', 6)],
];
const CORNER_COLOR = ['URF', 'UFL', 'ULB', 'UBR', 'DFR', 'DLF', 'DBL', 'DRB'];
const EDGE_COLOR = ['UR', 'UF', 'UL', 'UB', 'DR', 'DF', 'DL', 'DB', 'FR', 'FL', 'BL', 'BR'];

export function toFacelets(c) {
  const out = new Array(54);
  for (let i = 0; i < 6; i++) out[9 * i + 4] = FACES[i];
  for (let i = 0; i < 8; i++)
    for (let n = 0; n < 3; n++)
      out[CORNER_FACELET[i][(n + c.co[i]) % 3]] = CORNER_COLOR[c.cp[i]][n];
  for (let i = 0; i < 12; i++)
    for (let n = 0; n < 2; n++)
      out[EDGE_FACELET[i][(n + c.eo[i]) % 2]] = EDGE_COLOR[c.ep[i]][n];
  return out.join('');
}

export function fromFacelets(s) {
  if (typeof s !== 'string' || !/^[URFDLB]{54}$/.test(s)) return null;
  for (let i = 0; i < 6; i++) if (s[9 * i + 4] !== FACES[i]) return null;
  const c = new Cube();
  const seenC = new Set();
  for (let i = 0; i < 8; i++) {
    let ori = 0;
    while (ori < 3 && s[CORNER_FACELET[i][ori]] !== 'U' && s[CORNER_FACELET[i][ori]] !== 'D') ori++;
    if (ori === 3) return null;
    const col1 = s[CORNER_FACELET[i][(ori + 1) % 3]];
    const col2 = s[CORNER_FACELET[i][(ori + 2) % 3]];
    const j = CORNER_COLOR.findIndex((cc) => cc[0] === s[CORNER_FACELET[i][ori]] && cc[1] === col1 && cc[2] === col2);
    if (j < 0 || seenC.has(j)) return null;
    seenC.add(j);
    c.cp[i] = j;
    c.co[i] = ori;
  }
  const seenE = new Set();
  for (let i = 0; i < 12; i++) {
    const a = s[EDGE_FACELET[i][0]];
    const b = s[EDGE_FACELET[i][1]];
    let j = EDGE_COLOR.findIndex((ec) => ec[0] === a && ec[1] === b);
    let o = 0;
    if (j < 0) {
      j = EDGE_COLOR.findIndex((ec) => ec[0] === b && ec[1] === a);
      o = 1;
    }
    if (j < 0 || seenE.has(j)) return null;
    seenE.add(j);
    c.ep[i] = j;
    c.eo[i] = o;
  }
  if (toFacelets(c) !== s) return null;
  return c;
}

// Inverse of a cube: cp'[cp[i]] = i with co negated; ep'[ep[i]] = i, eo kept.
export function invertCube(c) {
  const inv = new Cube();
  for (let i = 0; i < 8; i++) { inv.cp[c.cp[i]] = i; inv.co[c.cp[i]] = (3 - c.co[i]) % 3; }
  for (let i = 0; i < 12; i++) { inv.ep[c.ep[i]] = i; inv.eo[c.ep[i]] = c.eo[i]; }
  return inv;
}

// Inverse of a move list: reverse order, invert each move.
export function invertMoves(moves) {
  return moves.slice().reverse().map((m) => {
    const face = (m / 3) | 0, p = m % 3;
    return face * 3 + (p === 0 ? 2 : p === 2 ? 0 : 1);
  });
}

// Merge/cancel adjacent moves on the same face with a stack (quarter counts
// add mod 4). Also cleans up same-face neighbours inside a solution.
export function cancelMoves(moves) {
  const stack = [];
  const q = [1, 2, 3];
  for (const m of moves) {
    const face = (m / 3) | 0, p = m % 3;
    const top = stack.length ? stack[stack.length - 1] : -1;
    if (top >= 0 && ((top / 3) | 0) === face) {
      const sum = (q[top % 3] + q[p]) % 4;
      if (sum === 0) stack.pop();
      else stack[stack.length - 1] = face * 3 + (sum === 1 ? 0 : sum === 2 ? 1 : 2);
    } else stack.push(m);
  }
  return stack;
}

// --- Whole-cube rotations for multi-axis solving. ---
// Two-phase is defined with U/D as the special axis; rotating the cube so
// R/L or F/B is "up" gives a different G1 subgroup and often a much shorter
// solution. A rotation moves each sticker to a new facelet position AND
// relabels its colour by the face map, so the rotated cube is a standard
// cube (centres on home faces) viewed with the new axis up. Solving it and
// mapping the moves back (inverse face map, same powers) solves the original.
//
// Geometry: right-handed frame x = R, y = U, z = F. faceletGeom gives the 3D
// position and outward normal of facelet (face, row, col), with row 0 the
// top as the face is seen from outside and col 0 its left.
const FACE_NORMAL = [[0, 1, 0], [1, 0, 0], [0, 0, 1], [0, -1, 0], [-1, 0, 0], [0, 0, -1]];
function faceletGeom(face, row, col) {
  switch (face) {
    case 0: return [[col - 1, 1, row - 1], [0, 1, 0]];    // U
    case 1: return [[1, 1 - row, 1 - col], [1, 0, 0]];   // R
    case 2: return [[col - 1, 1 - row, 1], [0, 0, 1]];   // F
    case 3: return [[col - 1, -1, 1 - row], [0, -1, 0]]; // D
    case 4: return [[-1, 1 - row, col - 1], [-1, 0, 0]]; // L
    case 5: return [[1 - col, 1 - row, -1], [0, 0, -1]]; // B
    default: throw new Error('bad face');
  }
}
const gkey = (p, n) => `${p[0]},${p[1]},${p[2]}|${n[0]},${n[1]},${n[2]}`;
const glookup = new Map();
for (let face = 0; face < 6; face++)
  for (let row = 0; row < 3; row++)
    for (let col = 0; col < 3; col++) {
      const [p, n] = faceletGeom(face, row, col);
      glookup.set(gkey(p, n), face * 9 + row * 3 + col);
    }

// Rotations: axis 0 identity, 1 = R/L up (R -> U, about the F axis),
// 2 = F/B up (U -> F, about the R axis).
const MATS = [
  (v) => [v[0], v[1], v[2]],
  (v) => [-v[1], v[0], v[2]],
  (v) => [v[0], v[2], -v[1]],
];
function faceMapOf(M) {
  const out = [];
  for (let face = 0; face < 6; face++) {
    const n = M(FACE_NORMAL[face]);
    out.push(FACE_NORMAL.findIndex((nn) => nn[0] === n[0] && nn[1] === n[1] && nn[2] === n[2]));
  }
  return out;
}
const FACE_MAPS = MATS.map(faceMapOf);
export { FACE_MAPS };
const FACE_MAPS_INV = FACE_MAPS.map((fm) => {
  const inv = new Array(6);
  for (let i = 0; i < 6; i++) inv[fm[i]] = i;
  return inv;
});
function faceletPerm(M) {
  const perm = new Array(54);
  for (let i = 0; i < 54; i++) {
    const face = (i / 9) | 0, row = ((i % 9) / 3) | 0, col = i % 3;
    const [p, n] = faceletGeom(face, row, col);
    const j = glookup.get(gkey(M(p), M(n)));
    if (j === undefined) throw new Error(`no target for facelet ${i}`);
    perm[i] = j;
  }
  return perm;
}
const PERMS = MATS.map(faceletPerm);

// Rotate a cube so the given axis is "up" (0 = U/D, 1 = R/L, 2 = F/B).
export function rotateCube(cube, axis) {
  if (axis === 0) return cube.clone();
  const s = toFacelets(cube);
  const perm = PERMS[axis];
  const fm = FACE_MAPS[axis];
  const relabel = (ch) => FACES[fm[FACES.indexOf(ch)]];
  const out = new Array(54);
  for (let i = 0; i < 54; i++) out[perm[i]] = relabel(s[i]);
  const r = fromFacelets(out.join(''));
  if (r === null) throw new Error(`rotation axis ${axis} produced no cube`);
  return r;
}

// Map a move list found in the rotated frame back to the original frame.
export function mapMovesBack(moves, axis) {
  if (axis === 0) return moves.slice();
  const inv = FACE_MAPS_INV[axis];
  return moves.map((m) => inv[(m / 3) | 0] * 3 + (m % 3));
}
