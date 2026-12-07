// Rubik's Cube solver entry: optimal-oriented two-phase (Kociemba) with
// multi-order DFS, multi-axis views, NISS premoves and tail optimization.
// Reads /input/<id>/cube.txt (or MAKEFUN_INPUT_DIR) and writes
// /output/<id>/solution.txt for each instance. Deterministic: every budget
// is a fixed node count, never the wall clock.
import { mkdirSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { fromFacelets, moveName } from './cube.js';
import { solveFull, solveCore, FACE_ORDERS } from './solve.js';

// Fixed node budgets (deterministic). Tuned on the practice set: the whole
// run takes ~17 s on this machine, well inside the 60 s wall, and the score
// is saturated here — doubling the budgets gains nothing, halving them loses
// points, and more face orders dilute the search.
const BUDGET = {
  directNodesPerView: 750000,
  premoveNodesPerView: 75000,
  premove2Nodes: 50000,
  tailNodes: 75000,
  orders: FACE_ORDERS.slice(0, 1),
  topFirst: 3,
};

const I = process.env.MAKEFUN_INPUT_DIR ?? '/input';
const O = process.env.MAKEFUN_OUTPUT_DIR ?? '/output';

for (const id of readdirSync(I).sort()) {
  const cube = fromFacelets(readFileSync(join(I, id, 'cube.txt'), 'utf8').trim());
  if (cube === null) throw new Error(`${id}/cube.txt names no cube`);
  let moves = null;
  try {
    moves = solveFull(cube, BUDGET).moves;
  } catch {
    moves = null;
  }
  if (moves === null) {
    // Fallback: a plain bounded two-phase solve must answer every cube.
    try {
      moves = solveCore(cube, { maxLength: 22, nodes: 5000000, faceOrder: FACE_ORDERS[0] }).moves;
    } catch {
      moves = null;
    }
  }
  mkdirSync(join(O, id), { recursive: true });
  writeFileSync(join(O, id, 'solution.txt'), (moves ?? []).map(moveName).join(' ') + '\n');
}
