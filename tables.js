// Kociemba coordinates, move tables and pruning tables (fresh implementation
// of the standard two-phase coordinate system). Every table is generated at
// runtime by deterministic BFS, so the repository stays small; initTables()
// is called once per run and its cost counts against the 60 s wall.
//
// Coordinates:
//   twist  0..2186   corner twists (base-3 of co[0..6])
//   flip   0..2047   edge flips (base-2 of eo[0..10])
//   FRtoBR 0..11879  slice-edge arrangement: slice position (0..494) * 24
//                    + permutation of the 4 slice edges (0..23)
//   slice  0..494    position of the 4 slice edges among the 12 edge slots
//   URFtoDLF 0..20159 arrangement of corners 0..5
//   URtoDF   0..20159 arrangement of edges 0..5
//   URtoUL   0..1319  arrangement of edges 0..2
//   UBtoDF   0..1319  arrangement of edges 3..5
//   parity 0..1       corner permutation parity
// Phase-2 moves (G1): U U2 U' R2 F2 D D2 D' L2 B2.

import { Cube } from './cube.js';

export const N_TWIST = 2187;
export const N_FLIP = 2048;
export const N_FRtoBR = 11880;
export const N_SLICE1 = 495;
export const N_SLICE2 = 24;
export const N_URFtoDLF = 20160;
export const N_URtoDF = 20160;
export const N_URtoUL = 1320;
export const N_UBtoDF = 1320;
export const N_PARITY = 2;

export const MOVES2 = [0, 1, 2, 4, 7, 9, 10, 11, 13, 16];
export const IN_MOVES2 = new Uint8Array(18);
for (const m of MOVES2) IN_MOVES2[m] = 1;

const Cnk = (n, k) => {
  if (n < k || k < 0) return 0;
  if (k > n / 2) k = n - k;
  let s = 1;
  for (let i = n, j = 1; i > n - k; i--, j++) { s *= i; s /= j; }
  return s;
};
const factorial = (n) => { let r = 1; for (let i = 2; i <= n; i++) r *= i; return r; };
const rotL = (a, l, r) => { const t = a[l]; for (let i = l; i < r; i++) a[i] = a[i + 1]; a[r] = t; };
const rotR = (a, l, r) => { const t = a[r]; for (let i = r; i > l; i--) a[i] = a[i - 1]; a[l] = t; };

// Partial-permutation coordinate: the arrangement of the cubies start..end.
// index = a * maxB + b, where a is the combination index of the slots they
// occupy and b is their order (Lehmer code) within those slots.
function permCoord(corners, start, end, fromEnd = false) {
  const nOur = end - start;
  const maxB = factorial(nOur + 1);
  const nAll = corners ? 7 : 11;
  const key = corners ? 'cp' : 'ep';
  const our = new Array(nOur + 1).fill(0);
  return {
    set(cube, index) {
      for (let i = 0; i <= nOur; i++) our[i] = i + start;
      let b = index % maxB;
      let a = (index / maxB) | 0;
      const perm = cube[key];
      for (let i = 0; i <= nAll; i++) perm[i] = -1;
      for (let j = 1; j <= nOur; j++) {
        let k = b % (j + 1);
        b = (b / (j + 1)) | 0;
        while (k > 0) { rotR(our, 0, j); k--; }
      }
      let x = nOur;
      if (fromEnd) {
        for (let j = 0; j <= nAll; j++) {
          const c = Cnk(nAll - j, x + 1);
          if (a - c >= 0) { perm[j] = our[nOur - x]; a -= c; x--; }
        }
      } else {
        for (let j = nAll; j >= 0; j--) {
          const c = Cnk(j, x + 1);
          if (a - c >= 0) { perm[j] = our[x]; a -= c; x--; }
        }
      }
      return cube;
    },
    get(cube) {
      const perm = cube[key];
      for (let i = 0; i <= nOur; i++) our[i] = -1;
      let a = 0, b = 0, x = 0;
      if (fromEnd) {
        for (let j = nAll; j >= 0; j--) {
          if (start <= perm[j] && perm[j] <= end) {
            a += Cnk(nAll - j, x + 1);
            our[nOur - x] = perm[j];
            x++;
          }
        }
      } else {
        for (let j = 0; j <= nAll; j++) {
          if (start <= perm[j] && perm[j] <= end) {
            a += Cnk(j, x + 1);
            our[x] = perm[j];
            x++;
          }
        }
      }
      for (let j = nOur; j >= 0; j--) {
        let k = 0;
        while (our[j] !== start + j) { rotL(our, 0, j); k++; }
        b = (j + 1) * b + k;
      }
      return a * maxB + b;
    },
  };
}

export const COORD = {
  twist: {
    set(cube, v) {
      let parity = 0;
      for (let i = 6; i >= 0; i--) { const o = v % 3; v = (v / 3) | 0; cube.co[i] = o; parity += o; }
      cube.co[7] = (3 - (parity % 3)) % 3;
      return cube;
    },
    get(cube) { let v = 0; for (let i = 0; i <= 6; i++) v = 3 * v + cube.co[i]; return v; },
  },
  flip: {
    set(cube, v) {
      let parity = 0;
      for (let i = 10; i >= 0; i--) { const o = v % 2; v = (v / 2) | 0; cube.eo[i] = o; parity += o; }
      cube.eo[11] = (2 - (parity % 2)) % 2;
      return cube;
    },
    get(cube) { let v = 0; for (let i = 0; i <= 10; i++) v = 2 * v + cube.eo[i]; return v; },
  },
  FRtoBR: permCoord(false, 8, 11, true),
  URFtoDLF: permCoord(true, 0, 5),
  URtoDF: permCoord(false, 0, 5),
  URtoUL: permCoord(false, 0, 2),
  UBtoDF: permCoord(false, 3, 5),
};

export function cornerParity(cube) {
  let s = 0;
  for (let i = 7; i >= 1; i--)
    for (let j = i - 1; j >= 0; j--)
      if (cube.cp[j] > cube.cp[i]) s++;
  return s % 2;
}

export const PARITY_MOVE = [
  [1, 0, 1, 1, 0, 1, 1, 0, 1, 1, 0, 1, 1, 0, 1, 1, 0, 1],
  [0, 1, 0, 0, 1, 0, 0, 1, 0, 0, 1, 0, 0, 1, 0, 0, 1, 0],
];

// Moves allowed after a move of face `last` (no face twice running, opposite
// faces only in the order U D, R L, F B). Index 6 = "no previous move".
export const NEXT1 = Array.from({ length: 7 }, (_, last) => {
  const out = [];
  for (let face = 0; face < 6; face++)
    if (last === 6 || (face !== last && face !== last - 3))
      for (let p = 0; p < 3; p++) out.push(face * 3 + p);
  return Int8Array.from(out);
});
export const NEXT2 = Array.from({ length: 7 }, (_, last) =>
  Int8Array.from(MOVES2.filter((m) => last === 6 || (((m / 3) | 0) !== last && ((m / 3) | 0) !== last - 3))));

export const T = {};

function moveTable(corners, coord, size) {
  const table = new Int32Array(size * 18);
  const cube = new Cube();
  const apply = corners ? 'quarter' : 'quarter';
  void apply;
  for (let i = 0; i < size; i++) {
    COORD[coord].set(cube, i);
    for (let j = 0; j < 6; j++) {
      for (let k = 0; k < 3; k++) {
        if (corners) cube.quarter(j);
        else cube.quarter(j);
        table[i * 18 + j * 3 + k] = COORD[coord].get(cube);
      }
      cube.quarter(j);
    }
  }
  return table;
}

// BFS pruning table over `size` states with the given moves. `next(i, m)` is
// the successor state. Queue-based: each state is expanded once.
function pruningTable(size, moves, next) {
  const table = new Uint8Array(size).fill(255);
  table[0] = 0;
  const queue = new Int32Array(size);
  let head = 0, tail = 0, done = 1;
  queue[tail++] = 0;
  let depth = 0;
  while (done < size) {
    depth++;
    const levelEnd = tail;
    while (head < levelEnd) {
      const i = queue[head++];
      for (const m of moves) {
        const j = next(i, m);
        if (table[j] === 255) {
          table[j] = depth;
          queue[tail++] = j;
          done++;
        }
      }
    }
    if (head === tail && done < size) throw new Error('pruning BFS stalled');
  }
  return table;
}

export function initTables() {
  if (T.ready) return;
  T.twist = moveTable(true, 'twist', N_TWIST);
  T.flip = moveTable(false, 'flip', N_FLIP);
  T.FRtoBR = moveTable(false, 'FRtoBR', N_FRtoBR);
  T.URFtoDLF = moveTable(true, 'URFtoDLF', N_URFtoDLF);
  T.URtoDF = moveTable(false, 'URtoDF', N_URtoDF);
  T.URtoUL = moveTable(false, 'URtoUL', N_URtoUL);
  T.UBtoDF = moveTable(false, 'UBtoDF', N_UBtoDF);
  // Slice-position move table (495 x 18), derived from FRtoBR with the
  // slice permutation fixed at 0: the slice position after a move does not
  // depend on the permutation within the slice.
  T.sliceMove = new Int32Array(N_SLICE1 * 18);
  for (let s = 0; s < N_SLICE1; s++)
    for (let m = 0; m < 18; m++)
      T.sliceMove[s * 18 + m] = (T.FRtoBR[s * 24 * 18 + m] / 24) | 0;
  // Merge table: (URtoUL in G1, UBtoDF in G1) -> URtoDF. In G1 the three
  // edges of each group sit among the 8 U/D slots, so their coordinates are
  // < 336 = C(8,3) * 3!.
  T.merge = new Int32Array(336 * 336);
  const a = new Cube(), b = new Cube();
  for (let x = 0; x < 336; x++) {
    for (let y = 0; y < 336; y++) {
      COORD.URtoUL.set(a, x);
      COORD.UBtoDF.set(b, y);
      let bad = false;
      for (let i = 0; i < 8; i++) {
        if (a.ep[i] !== -1) {
          if (b.ep[i] !== -1) { bad = true; break; }
          b.ep[i] = a.ep[i];
        }
      }
      T.merge[x * 336 + y] = bad ? -1 : COORD.URtoDF.get(b);
    }
  }
  const all = Array.from({ length: 18 }, (_, m) => m);
  T.sliceTwist = pruningTable(N_SLICE1 * N_TWIST, all, (i, m) => {
    const slice = i % N_SLICE1, twist = (i / N_SLICE1) | 0;
    return T.twist[twist * 18 + m] * N_SLICE1 + T.sliceMove[slice * 18 + m];
  });
  T.sliceFlip = pruningTable(N_SLICE1 * N_FLIP, all, (i, m) => {
    const slice = i % N_SLICE1, flip = (i / N_SLICE1) | 0;
    return T.flip[flip * 18 + m] * N_SLICE1 + T.sliceMove[slice * 18 + m];
  });
  T.twistFlip = pruningTable(N_TWIST * N_FLIP, all, (i, m) => {
    const flip = i % N_FLIP, twist = (i / N_FLIP) | 0;
    return T.twist[twist * 18 + m] * N_FLIP + T.flip[flip * 18 + m];
  });
  T.sliceURFtoDLFParity = pruningTable(N_SLICE2 * N_URFtoDLF * N_PARITY, MOVES2, (i, m) => {
    const parity = i % 2, slice = ((i / 2) | 0) % N_SLICE2, c = (i / 2 / N_SLICE2) | 0;
    return (T.URFtoDLF[c * 18 + m] * N_SLICE2 + T.FRtoBR[slice * 18 + m]) * 2 + PARITY_MOVE[parity][m];
  });
  T.sliceURtoDFParity = pruningTable(N_SLICE2 * N_URtoDF * N_PARITY, MOVES2, (i, m) => {
    const parity = i % 2, slice = ((i / 2) | 0) % N_SLICE2, c = (i / 2 / N_SLICE2) | 0;
    return (T.URtoDF[c * 18 + m] * N_SLICE2 + T.FRtoBR[slice * 18 + m]) * 2 + PARITY_MOVE[parity][m];
  });
  T.ready = true;
}
