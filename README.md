# Rubik's Cube Solver (`rubiks-cube-solver-01`)

[![Bounty](https://make.fun/bounty/rubiks-cube-solver-01-run-20261206/BeastOrange/rubiks-cube-solver-20261206/badge.svg)](https://make.fun/bounty/rubiks-cube-solver-01-run-20261206)
[![Rank](https://make.fun/bounty/rubiks-cube-solver-01-run-20261206/BeastOrange/rubiks-cube-solver-20261206/rank.svg)](https://make.fun/bounty/rubiks-cube-solver-01-run-20261206/leaderboard)
[![Reward](https://make.fun/bounty/rubiks-cube-solver-01-run-20261206/BeastOrange/rubiks-cube-solver-20261206/reward.svg)](https://make.fun/bounty/rubiks-cube-solver-01-run-20261206)

A deterministic 3x3x3 Rubik's Cube solver in TypeScript for Node 22+ targeting minimal half-turn metric (HTM) move counts.

## How It Works

1. **Runtime Table Generation**: Builds Kociemba two-phase move tables (`twist`, `flip`, `FRtoBR`, `URFtoDLF`, `URtoDF`, `URtoUL`, `UBtoDF`, plus coordinate merge) and BFS pruning tables (`sliceTwist`, `sliceFlip`, `twistFlip`, `sliceURFtoDLFParity`, `sliceURtoDFParity`) once at startup in ~1.6 seconds with zero external dependencies.
2. **Balanced 6-View Two-Phase Search**: Searches all 6 symmetric perspectives of the cube (3 rotational axes: UD, RL, FB × forward and inverse cube) with interleaved Phase 1 depth (`d1 = 0, 1, 2, ...`), leaf zero-checks, and short-circuited pruning. Each view receives a deterministic node-count budget of `1,000,000` accepted nodes (`6,000,000` per cube), continuously tightening `bestLen` across all views and falling back to a guaranteed solve if needed.
3. **Verification & Determinism**: Replays every candidate solution on the initial `Cube` state before writing `solution.txt`. Uses node counts exclusively (no wall-clock reads or unseeded randomness), guaranteeing byte-identical outputs across runs.

## Run Locally

```bash
mkdir -p /tmp/rubiks-out
MAKEFUN_INPUT_DIR=/path/to/practice/input \
MAKEFUN_OUTPUT_DIR=/tmp/rubiks-out \
node main.ts
```
