// Two-phase solver (Kociemba), fresh implementation, with a model change over
// the plain two-phase search: the core search is length-oriented (it keeps
// the shortest solution found within a fixed node budget), and on top of it
// sit multi-order DFS, multi-axis views, NISS premoves (1-move and 2-move,
// exhaustive where it pays) and tail optimization. All budgets are node
// counts, never the clock, so the run is deterministic.

import { Cube, invertCube, invertMoves, cancelMoves, rotateCube, mapMovesBack } from './cube.js';
import { COORD, T, initTables, cornerParity, IN_MOVES2, MOVES2, NEXT1, NEXT2, N_FLIP, N_PARITY, N_SLICE1, N_SLICE2, PARITY_MOVE } from './tables.js';

// Build the "next moves" lists for a given face order. `order` is a
// permutation of the 6 faces; moves are tried face by face in that order.
// The no-repeat / opposite-face rule is kept.
function buildNext(order) {
  const next1 = Array.from({ length: 7 }, (_, last) => {
    const out = [];
    for (const face of order) {
      if (last === 6 || (face !== last && face !== last - 3)) {
        for (let p = 0; p < 3; p++) out.push(face * 3 + p);
      }
    }
    return Int8Array.from(out);
  });
  const next2 = Array.from({ length: 7 }, (_, last) =>
    Int8Array.from(MOVES2.filter((m) => {
      const face = (m / 3) | 0;
      if (last === 6) return true;
      if (face === last || face === last - 3) return false;
      return true;
    }).sort((a, b) => order.indexOf((a / 3) | 0) - order.indexOf((b / 3) | 0))));
  return { next1, next2 };
}

// Deterministic face orders: rotations and reversals of the default order.
// Each explores a different part of the phase-1 tree.
export const FACE_ORDERS = [
  [0, 1, 2, 3, 4, 5],
  [1, 2, 3, 4, 5, 0],
  [2, 3, 4, 5, 0, 1],
  [3, 4, 5, 0, 1, 2],
  [4, 5, 0, 1, 2, 3],
  [5, 0, 1, 2, 3, 4],
  [5, 4, 3, 2, 1, 0],
  [0, 2, 4, 1, 3, 5],
];

/**
 * Two-phase search on `cube`. Returns {moves, nodes}: the shortest solution
 * found within `maxLength` moves and the `nodes` budget. `faceOrder` drives
 * the DFS move order. Phase-1 heuristic is the max of three pruning tables
 * (UDSliceFlip, UDSliceTwist, TwistFlip); phase-2 uses the combined
 * slice/corner and slice/edge parity tables.
 */
export function solveCore(cube, { maxLength = 22, nodes = Infinity, faceOrder = FACE_ORDERS[0] } = {}) {
  initTables();
  const { next1: NEXT1o, next2: NEXT2o } = buildNext(faceOrder);
  const flip0 = COORD.flip.get(cube);
  const twist0 = COORD.twist.get(cube);
  const frtobr0 = COORD.FRtoBR.get(cube);
  const slice0 = (frtobr0 / 24) | 0;
  const parity0 = cornerParity(cube);
  const urftodlf0 = COORD.URFtoDLF.get(cube);
  const urtoul0 = COORD.URtoUL.get(cube);
  const ubtodf0 = COORD.UBtoDF.get(cube);

  const flipT = T.flip, twistT = T.twist, sliceMoveT = T.sliceMove;
  const frtobrT = T.FRtoBR, urtodfT = T.URtoDF, urftodlfT = T.URFtoDLF;
  const urtoulT = T.URtoUL, ubtodfT = T.UBtoDF, mergeT = T.merge;
  const sliceFlipT = T.sliceFlip, sliceTwistT = T.sliceTwist, twistFlipT = T.twistFlip;
  const sliceURtoDFT = T.sliceURtoDFParity, sliceURFtoDLFT = T.sliceURFtoDLFParity;
  const parityMove = PARITY_MOVE;

  const path = new Int8Array(64);
  let best = null;
  let bestLen = maxLength + 1;
  let spent = 0;
  let stop = false;

  const h1 = (flip, twist, slice) => {
    const a = sliceFlipT[N_SLICE1 * flip + slice];
    const b = sliceTwistT[N_SLICE1 * twist + slice];
    const c = twistFlipT[twist * N_FLIP + flip];
    return a > b ? (a > c ? a : c) : (b > c ? b : c);
  };
  const h2 = (urtodf, urftodlf, frtobr, parity) => {
    const a = sliceURtoDFT[(N_SLICE2 * urtodf + frtobr) * 2 + parity];
    const b = sliceURFtoDLFT[(N_SLICE2 * urftodlf + frtobr) * 2 + parity];
    return a > b ? a : b;
  };

  function phase2(depth, togo, urtodf, urftodlf, frtobr, parity, last) {
    if (++spent > nodes) { stop = true; return false; }
    const d2 = h2(urtodf, urftodlf, frtobr, parity);
    if (togo === 0) return d2 === 0;
    if (d2 > togo) return false;
    const next = NEXT2o[last];
    for (let k = 0; k < next.length; k++) {
      const m = next[k];
      path[depth] = m;
      if (phase2(depth + 1, togo - 1, urtodfT[urtodf * 18 + m], urftodlfT[urftodlf * 18 + m], frtobrT[frtobr * 18 + m], parityMove[parity][m], (m / 3) | 0)) return true;
      if (stop) return false;
    }
    return false;
  }

  function startPhase2(d1) {
    let urftodlf = urftodlf0;
    let frtobr = frtobr0;
    let parity = parity0;
    let urtoul = urtoul0;
    let ubtodf = ubtodf0;
    for (let i = 0; i < d1; i++) {
      const m = path[i];
      urftodlf = urftodlfT[urftodlf * 18 + m];
      frtobr = frtobrT[frtobr * 18 + m];
      parity = parityMove[parity][m];
      urtoul = urtoulT[urtoul * 18 + m];
      ubtodf = ubtodfT[ubtodf * 18 + m];
    }
    const urtodf = mergeT[urtoul * 336 + ubtodf];
    if (urtodf < 0) return;
    const last = d1 === 0 ? 6 : (path[d1 - 1] / 3) | 0;
    const d2min = h2(urtodf, urftodlf, frtobr, parity);
    for (let d2 = d2min; d1 + d2 < bestLen; d2++) {
      if (phase2(d1, d2, urtodf, urftodlf, frtobr, parity, last)) {
        best = Array.from(path.subarray(0, d1 + d2));
        bestLen = d1 + d2;
        return;
      }
      if (stop) return;
    }
  }

  function phase1(depth, togo, flip, twist, slice, last) {
    if (++spent > nodes) { stop = true; return; }
    if (togo === 0) {
      if (h1(flip, twist, slice) === 0 && (depth === 0 || !IN_MOVES2[path[depth - 1]])) startPhase2(depth);
      return;
    }
    if (h1(flip, twist, slice) > togo) return;
    const next = NEXT1o[last];
    for (let k = 0; k < next.length; k++) {
      const m = next[k];
      path[depth] = m;
      phase1(depth + 1, togo - 1, flipT[flip * 18 + m], twistT[twist * 18 + m], sliceMoveT[slice * 18 + m], (m / 3) | 0);
      if (stop) return;
    }
  }

  for (let d1 = 0; d1 < bestLen && !stop; d1++) phase1(0, d1, flip0, twist0, slice0, 6);
  return { moves: best, nodes: Math.min(spent, nodes) };
}

/**
 * Solve with several face orders and keep the shortest solution.
 * `totalNodes` is split evenly across the orders.
 */
export function solveMultiOrder(cube, { maxLength = 22, totalNodes = 10000000, orders = FACE_ORDERS } = {}) {
  initTables();
  let best = null;
  let bestLen = maxLength + 1;
  let totalSpent = 0;
  const perOrder = Math.max(1, Math.floor(totalNodes / orders.length));
  for (const faceOrder of orders) {
    const r = solveCore(cube, { maxLength: bestLen - 1, nodes: perOrder, faceOrder });
    totalSpent += r.nodes;
    if (r.moves && r.moves.length < bestLen) {
      best = r.moves;
      bestLen = r.moves.length;
    }
  }
  return { moves: best, nodes: totalSpent };
}

/**
 * Multi-axis solver: all 3 G1 axes (U/D, R/L, F/B as "up") x {normal,
 * inverse} = 6 orientations, keep the shortest solution. `nodesPerView` is
 * the fixed node budget for EACH orientation (deterministic).
 */
export function solveMultiAxis(cube, { maxLength = 22, nodesPerView = 10000000, orders = FACE_ORDERS } = {}) {
  initTables();
  let best = null;
  let bestLen = maxLength + 1;
  let totalSpent = 0;
  const inv = invertCube(cube);
  for (let axis = 0; axis < 3; axis++) {
    for (let inverse = 0; inverse < 2; inverse++) {
      const src = inverse ? inv : cube;
      const rotated = rotateCube(src, axis);
      const r = solveMultiOrder(rotated, { maxLength: bestLen - 1, totalNodes: nodesPerView, orders });
      totalSpent += r.nodes;
      if (r.moves) {
        let sol = mapMovesBack(r.moves, axis);
        if (inverse) sol = invertMoves(sol);
        if (sol.length < bestLen) {
          best = sol;
          bestLen = sol.length;
        }
      }
    }
  }
  return { moves: best, nodes: totalSpent };
}

/**
 * Tail optimization: try to replace the last k moves of a solution with a
 * shorter sequence. For k = 4..6, take the cube after the first (L-k) moves
 * and solve it with maxLength k-1; if a shorter tail is found, splice it in.
 */
export function tailOptimize(cube, moves, { nodes = 200000 } = {}) {
  initTables();
  let best = moves;
  let improved = true;
  while (improved) {
    improved = false;
    const L = best.length;
    for (let k = 4; k <= 6 && k < L; k++) {
      const prefix = best.slice(0, L - k);
      const c2 = cube.clone().apply(prefix);
      const r = solveCore(c2, { maxLength: k - 1, nodes, faceOrder: FACE_ORDERS[0] });
      if (r.moves && r.moves.length < k) {
        const cand = cancelMoves([...prefix, ...r.moves]);
        if (cand.length < best.length) {
          best = cand;
          improved = true;
          break;
        }
      }
    }
  }
  return best;
}

/**
 * The full solver: direct multi-axis solve, then NISS premoves.
 *
 * Phase A: direct multi-axis two-phase solve -> best B.
 * Phase B: every 1-move premove P on the cube and on its inverse: solve
 *   P(C) looking for a solution that beats B after junction cancellation.
 * Phase C: 2-move premoves: every pair (p1, p2) with p2 on a different
 *   face than p1, on the cube and on its inverse, with a small budget,
 *   looking to beat B by 2 (so P+S with cancellation beats B).
 * Phase D: tail optimization on the best solution found.
 *
 * Every budget is a fixed node count, so the whole run is deterministic.
 */
export function solveFull(cube, {
  maxLength = 22,
  directNodesPerView = 2000000,
  premoveNodes = 300000,
  premoveNodesPerView = 0,
  premove2Nodes = 100000,
  tailNodes = 200000,
  orders = FACE_ORDERS.slice(0, 1),
  topFirst = 6,
} = {}) {
  initTables();
  let totalSpent = 0;
  let best = null;
  let bestLen = maxLength + 1;

  // Phase A: direct solve.
  const direct = solveMultiAxis(cube, { maxLength, nodesPerView: directNodesPerView, orders });
  totalSpent += direct.nodes;
  if (direct.moves) { best = direct.moves; bestLen = direct.moves.length; }

  // Helper: solve a premoved cube. When premoveNodesPerView > 0 the premove
  // solve itself is multi-axis (6 views), which is much stronger than a
  // single-axis solve and is what cracks the hard cubes; otherwise it is a
  // single-axis solve with a fixed node budget.
  const solvePre = (c2, bound) => {
    if (premoveNodesPerView > 0) {
      return solveMultiAxis(c2, { maxLength: bound, nodesPerView: premoveNodesPerView, orders });
    }
    return solveCore(c2, { maxLength: bound, nodes: premoveNodes, faceOrder: orders[0] });
  };

  // Phase B: 1-move premoves on the cube and on its inverse.
  const preLen = new Array(18).fill(Infinity);
  const preLenInv = new Array(18).fill(Infinity);
  const inv = invertCube(cube);
  for (let p = 0; p < 18; p++) {
    const c2 = cube.clone().turn(p);
    const r = solvePre(c2, bestLen - 1);
    totalSpent += r.nodes;
    if (r.moves) {
      preLen[p] = r.moves.length;
      const combined = cancelMoves([p, ...r.moves]);
      if (combined.length < bestLen) { best = combined; bestLen = combined.length; }
    }
  }
  for (let p = 0; p < 18; p++) {
    const c2 = inv.clone().turn(p);
    const r = solvePre(c2, bestLen - 1);
    totalSpent += r.nodes;
    if (r.moves) {
      preLenInv[p] = r.moves.length;
      const combined = invertMoves(cancelMoves([p, ...r.moves]));
      if (combined.length < bestLen) { best = combined; bestLen = combined.length; }
    }
  }

  // Phase C: 2-move premoves. Rank first moves by their 1-move result and
  // extend the most promising ones with every second move on another face.
  const ranked = [];
  for (let p = 0; p < 18; p++) if (preLen[p] < Infinity) ranked.push([preLen[p], p, false]);
  for (let p = 0; p < 18; p++) if (preLenInv[p] < Infinity) ranked.push([preLenInv[p], p, true]);
  ranked.sort((a, b) => a[0] - b[0]);
  const tried = new Set();
  for (const [, p1, useInv] of ranked.slice(0, topFirst)) {
    const base = useInv ? inv : cube;
    const f1 = (p1 / 3) | 0;
    for (let p2 = 0; p2 < 18; p2++) {
      const f2 = (p2 / 3) | 0;
      if (f2 === f1) continue;
      const key = `${useInv ? 1 : 0}:${p1}:${p2}`;
      if (tried.has(key)) continue;
      tried.add(key);
      const c3 = base.clone().turn(p1).turn(p2);
      const r = solveCore(c3, { maxLength: bestLen - 2, nodes: premove2Nodes, faceOrder: orders[0] });
      totalSpent += r.nodes;
      if (r.moves) {
        let combined = cancelMoves([p1, p2, ...r.moves]);
        if (useInv) combined = invertMoves(combined);
        if (combined.length < bestLen) { best = combined; bestLen = combined.length; }
      }
    }
  }

  // Phase D: tail optimization.
  if (best) {
    best = tailOptimize(cube, best, { nodes: tailNodes });
    bestLen = best.length;
  }

  return { moves: best, nodes: totalSpent };
}
