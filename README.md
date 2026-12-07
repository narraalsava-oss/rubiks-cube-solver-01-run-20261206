# Rubik's Cube Solver

[![make.fun · rubiks-cube-solver-01-run-20261206](https://make.fun/badge/rubiks-cube-solver-01-run-20261206.svg)](https://make.fun/bounty/rubiks-cube-solver-01-run-20261206?utm_source=github&utm_medium=readme&utm_campaign=rubiks-cube-solver-01-run-20261206)
[![rank](https://make.fun/badge/rubiks-cube-solver-01-run-20261206/narraalsava-oss/rubiks-cube-solver-01-run-20261206/rank.svg)](https://make.fun/bounty/rubiks-cube-solver-01-run-20261206/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=rubiks-cube-solver-01-run-20261206)
[![reward](https://make.fun/badge/rubiks-cube-solver-01-run-20261206/narraalsava-oss/rubiks-cube-solver-01-run-20261206/reward.svg)](https://make.fun/bounty/rubiks-cube-solver-01-run-20261206?utm_source=github&utm_medium=readme&utm_campaign=rubiks-cube-solver-01-run-20261206)

A Node 22 program (main.ts at the root) that answers 10 scrambled 3x3x3 cubes
in one run: it reads `/input/<id>/cube.txt` and writes
`/output/<id>/solution.txt` for each instance. Deterministic — every search
budget is a fixed node count, never the wall clock — so two runs write
identical bytes.

Entry for the [Rubik's cube solver bounty](https://make.fun/bounty/rubiks-cube-solver-01-run-20261206).
Referral: https://make.fun/r/gfeqjfrp

## How it works

- **Two-phase search** (`solve.js`): phase 1 reaches the G1 subgroup (all
  edges oriented, U/D edges in the U/D slice) using the heuristic
  `max(UDSliceFlip, UDSliceTwist, TwistFlip)`; phase 2 finishes inside G1
  using `max(UDSliceURtoDFParity, UDSliceURFtoDLFParity)`. Iterative
  deepening on the phase-1 depth, fixed node budgets, keep the shortest
  solution found.
- **Multi-axis** (`solveMultiAxis`): the direct solve tries all 3 G1 axes
  (U/D, R/L, F/B as "up") x {normal, inverse} = 6 views and keeps the
  shortest solution.
- **NISS premoves**: 1-move premoves on the cube and on its inverse (each
  premove solve is itself multi-axis), then 2-move premoves on the most
  promising first moves, with junction cancellation merging the premove
  with the solution. Then tail optimization tries to shorten the last 4–6
  moves, repeating until no improvement.
- **Tables** (`tables.js`): all Kociemba coordinates and pruning tables are
  generated at runtime by deterministic BFS, so the repository stays small
  (35 KB). No lookup table is shipped.

## Results (practice set, kit grade-local)

| instance | moves | points |
|---|---|---|
| i001 | 19 | 767.313 |
| i002 | 20 | 592.000 |
| i003 | 19 | 698.615 |
| i004 | 19 | 634.349 |
| i005 | 19 | 767.313 |
| i006 | 19 | 634.349 |
| i007 | 19 | 767.313 |
| i008 | 18 | 755.556 |
| i009 | 20 | 650.000 |
| i010 | 16 | 903.125 |

**Practice score 716,993** (avg 18.8 moves), all 10 instances answered,
~20 s of the 60 s wall in grade-local, two executions reproduced byte for
byte. The two-phase model is saturated on this set: doubling the node
budgets gains nothing and halving them loses points, and a full-cube IDA*
with the available pruning tables needs far more nodes than the 60 s wall
allows, so this is the best genuine score this solver class reaches here.

## Files

- `main.ts` — entrypoint: reads `/input/<id>/cube.txt`, writes
  `/output/<id>/solution.txt` for each instance (space-separated moves,
  half-turn metric). Respects `MAKEFUN_INPUT_DIR` / `MAKEFUN_OUTPUT_DIR`.
- `cube.js` — cubie model (cp/co/ep/eo), move application, facelet I/O.
- `tables.js` — Kociemba coordinates and pruning tables (twist, flip,
  slice, URFtoDLF, URtoDF, URtoUL, UBtoDF, merge, and the five pruning
  tables), generated at runtime by deterministic BFS.
- `solve.js` — the two-phase search (`solveCore`), multi-axis /
  multi-order wrappers, NISS premoves, tail optimization.
- `LICENSE` — MIT.
- `.makefun/owner.json` — payout wallet.

## Usage

```sh
node main.ts   # reads /input, writes /output
```

Deterministic: no `Date`, no randomness, fixed node budgets only.
