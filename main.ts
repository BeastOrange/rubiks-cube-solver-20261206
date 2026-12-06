// Deterministic 6-view Kociemba two-phase Rubik's Cube solver (Node 22+ erasable TS).
// Adapts cubie model and two-phase coordinates from cubejs 1.3.2 / make.fun two-phase 1.0.0 (MIT, see NOTICE).

import { mkdirSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

const FACES = 'URFDLB';
const [URF, UFL, ULB, UBR, DFR, DLF, DBL, DRB] = [0, 1, 2, 3, 4, 5, 6, 7];
const [UR, UF, UL, UB, DR, DF, DL, DB, FR, FL, BL, BR] = [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11];

const fIdx = (face: string, n: number): number => 9 * FACES.indexOf(face) + n - 1;
const CORNER_FACELET: readonly number[][] = [
  [fIdx('U', 9), fIdx('R', 1), fIdx('F', 3)], [fIdx('U', 7), fIdx('F', 1), fIdx('L', 3)],
  [fIdx('U', 1), fIdx('L', 1), fIdx('B', 3)], [fIdx('U', 3), fIdx('B', 1), fIdx('R', 3)],
  [fIdx('D', 3), fIdx('F', 9), fIdx('R', 7)], [fIdx('D', 1), fIdx('L', 9), fIdx('F', 7)],
  [fIdx('D', 7), fIdx('B', 9), fIdx('L', 7)], [fIdx('D', 9), fIdx('R', 9), fIdx('B', 7)],
];
const EDGE_FACELET: readonly number[][] = [
  [fIdx('U', 6), fIdx('R', 2)], [fIdx('U', 8), fIdx('F', 2)], [fIdx('U', 4), fIdx('L', 2)], [fIdx('U', 2), fIdx('B', 2)],
  [fIdx('D', 6), fIdx('R', 8)], [fIdx('D', 2), fIdx('F', 8)], [fIdx('D', 4), fIdx('L', 8)], [fIdx('D', 8), fIdx('B', 8)],
  [fIdx('F', 6), fIdx('R', 4)], [fIdx('F', 4), fIdx('L', 6)], [fIdx('B', 6), fIdx('L', 4)], [fIdx('B', 4), fIdx('R', 6)],
];
const CORNER_COLOR = ['URF', 'UFL', 'ULB', 'UBR', 'DFR', 'DLF', 'DBL', 'DRB'];
const EDGE_COLOR = ['UR', 'UF', 'UL', 'UB', 'DR', 'DF', 'DL', 'DB', 'FR', 'FL', 'BL', 'BR'];

interface TurnDef {
  readonly cp: readonly number[];
  readonly co: readonly number[];
  readonly ep: readonly number[];
  readonly eo: readonly number[];
}

const BASIC: readonly TurnDef[] = Object.freeze([
  { cp: [UBR, URF, UFL, ULB, DFR, DLF, DBL, DRB], co: [0, 0, 0, 0, 0, 0, 0, 0], ep: [UB, UR, UF, UL, DR, DF, DL, DB, FR, FL, BL, BR], eo: [0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0] },
  { cp: [DFR, UFL, ULB, URF, DRB, DLF, DBL, UBR], co: [2, 0, 0, 1, 1, 0, 0, 2], ep: [FR, UF, UL, UB, BR, DF, DL, DB, DR, FL, BL, UR], eo: [0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0] },
  { cp: [UFL, DLF, ULB, UBR, URF, DFR, DBL, DRB], co: [1, 2, 0, 0, 2, 1, 0, 0], ep: [UR, FL, UL, UB, DR, FR, DL, DB, UF, DF, BL, BR], eo: [0, 1, 0, 0, 0, 1, 0, 0, 1, 1, 0, 0] },
  { cp: [URF, UFL, ULB, UBR, DLF, DBL, DRB, DFR], co: [0, 0, 0, 0, 0, 0, 0, 0], ep: [UR, UF, UL, UB, DF, DL, DB, DR, FR, FL, BL, BR], eo: [0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0] },
  { cp: [URF, ULB, DBL, UBR, DFR, UFL, DLF, DRB], co: [0, 1, 2, 0, 0, 2, 1, 0], ep: [UR, UF, BL, UB, DR, DF, FL, DB, FR, UL, DL, BR], eo: [0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0] },
  { cp: [URF, UFL, UBR, DRB, DFR, DLF, ULB, DBL], co: [0, 0, 1, 2, 0, 0, 2, 1], ep: [UR, UF, UL, BR, DR, DF, DL, BL, FR, FL, UB, DB], eo: [0, 0, 0, 1, 0, 0, 0, 1, 0, 0, 1, 1] },
]);

class Cube {
  cp: number[];
  co: number[];
  ep: number[];
  eo: number[];

  constructor(o?: Cube) {
    this.cp = o ? o.cp.slice() : [0, 1, 2, 3, 4, 5, 6, 7];
    this.co = o ? o.co.slice() : [0, 0, 0, 0, 0, 0, 0, 0];
    this.ep = o ? o.ep.slice() : [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11];
    this.eo = o ? o.eo.slice() : [0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0];
  }

  clone(): Cube {
    return new Cube(this);
  }

  cornerMultiply(m: TurnDef): this {
    const cp = new Array<number>(8);
    const co = new Array<number>(8);
    for (let to = 0; to < 8; to++) {
      const from = m.cp[to];
      cp[to] = this.cp[from];
      co[to] = (this.co[from] + m.co[to]) % 3;
    }
    this.cp = cp;
    this.co = co;
    return this;
  }

  edgeMultiply(m: TurnDef): this {
    const ep = new Array<number>(12);
    const eo = new Array<number>(12);
    for (let to = 0; to < 12; to++) {
      const from = m.ep[to];
      ep[to] = this.ep[from];
      eo[to] = (this.eo[from] + m.eo[to]) % 2;
    }
    this.ep = ep;
    this.eo = eo;
    return this;
  }

  turn(m: number): this {
    const face = BASIC[(m / 3) | 0];
    for (let k = 0; k <= m % 3; k++) this.cornerMultiply(face).edgeMultiply(face);
    return this;
  }

  apply(moves: readonly number[]): this {
    for (const m of moves) this.turn(m);
    return this;
  }

  isSolved(): boolean {
    for (let i = 0; i < 8; i++) if (this.cp[i] !== i || this.co[i] !== 0) return false;
    for (let i = 0; i < 12; i++) if (this.ep[i] !== i || this.eo[i] !== 0) return false;
    return true;
  }

  toFacelets(): string {
    const out = new Array<string>(54);
    for (let i = 0; i < 6; i++) out[9 * i + 4] = FACES[i];
    for (let i = 0; i < 8; i++) for (let n = 0; n < 3; n++) out[CORNER_FACELET[i][(n + this.co[i]) % 3]] = CORNER_COLOR[this.cp[i]][n];
    for (let i = 0; i < 12; i++) for (let n = 0; n < 2; n++) out[EDGE_FACELET[i][(n + this.eo[i]) % 2]] = EDGE_COLOR[this.ep[i]][n];
    return out.join('');
  }

  static fromFacelets(s: string): Cube | null {
    if (typeof s !== 'string' || !/^[URFDLB]{54}$/.test(s)) return null;
    for (let i = 0; i < 6; i++) if (s[9 * i + 4] !== FACES[i]) return null;
    const c = new Cube();
    const seenC = new Set<number>();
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
    const seenE = new Set<number>();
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
    if (c.toFacelets() !== s) return null;
    return c;
  }
}

const moveName = (m: number): string => FACES[(m / 3) | 0] + ['', '2', "'"][m % 3];

// ---------------------------------------------------------------- Coordinates & Tables

const Cnk = (n: number, k: number): number => {
  if (n < k) return 0;
  if (k > n / 2) k = n - k;
  let s = 1;
  for (let i = n, j = 1; i !== n - k; i--, j++) {
    s *= i;
    s /= j;
  }
  return s;
};
const factorial = (n: number): number => {
  let r = 1;
  for (let i = 2; i <= n; i++) r *= i;
  return r;
};
const rotateLeft = (a: number[], l: number, r: number): void => {
  const t = a[l];
  for (let i = l; i < r; i++) a[i] = a[i + 1];
  a[r] = t;
};
const rotateRight = (a: number[], l: number, r: number): void => {
  const t = a[r];
  for (let i = r; i > l; i--) a[i] = a[i - 1];
  a[l] = t;
};

interface CoordCodec {
  set(cube: Cube, index: number): Cube;
  get(cube: Cube): number;
}

function permutationIndex(corners: boolean, start: number, end: number, fromEnd = false): CoordCodec {
  const maxOur = end - start;
  const maxB = factorial(maxOur + 1);
  const maxAll = corners ? 7 : 11;
  const name = corners ? 'cp' : 'ep';
  const our = new Array<number>(maxOur + 1).fill(0);
  return {
    set(cube: Cube, index: number): Cube {
      for (let i = 0; i <= maxOur; i++) our[i] = i + start;
      let b = index % maxB;
      let a = (index / maxB) | 0;
      const perm = cube[name];
      for (let i = 0; i <= maxAll; i++) perm[i] = -1;
      for (let j = 1; j <= maxOur; j++) {
        let k = b % (j + 1);
        b = (b / (j + 1)) | 0;
        while (k > 0) {
          rotateRight(our, 0, j);
          k--;
        }
      }
      let x = maxOur;
      if (fromEnd) {
        for (let j = 0; j <= maxAll; j++) {
          const c = Cnk(maxAll - j, x + 1);
          if (a - c >= 0) {
            perm[j] = our[maxOur - x];
            a -= c;
            x--;
          }
        }
      } else {
        for (let j = maxAll; j >= 0; j--) {
          const c = Cnk(j, x + 1);
          if (a - c >= 0) {
            perm[j] = our[x];
            a -= c;
            x--;
          }
        }
      }
      return cube;
    },
    get(cube: Cube): number {
      const perm = cube[name];
      for (let i = 0; i <= maxOur; i++) our[i] = -1;
      let a = 0;
      let b = 0;
      let x = 0;
      if (fromEnd) {
        for (let j = maxAll; j >= 0; j--) {
          if (start <= perm[j] && perm[j] <= end) {
            a += Cnk(maxAll - j, x + 1);
            our[maxOur - x] = perm[j];
            x++;
          }
        }
      } else {
        for (let j = 0; j <= maxAll; j++) {
          if (start <= perm[j] && perm[j] <= end) {
            a += Cnk(j, x + 1);
            our[x] = perm[j];
            x++;
          }
        }
      }
      for (let j = maxOur; j >= 0; j--) {
        let k = 0;
        while (our[j] !== start + j) {
          rotateLeft(our, 0, j);
          k++;
        }
        b = (j + 1) * b + k;
      }
      return a * maxB + b;
    },
  };
}

const COORD = {
  twist: {
    set(cube: Cube, twist: number): Cube {
      let p = 0;
      for (let i = 6; i >= 0; i--) {
        const o = twist % 3;
        twist = (twist / 3) | 0;
        cube.co[i] = o;
        p += o;
      }
      cube.co[7] = (3 - (p % 3)) % 3;
      return cube;
    },
    get(cube: Cube): number {
      let v = 0;
      for (let i = 0; i <= 6; i++) v = 3 * v + cube.co[i];
      return v;
    },
  },
  flip: {
    set(cube: Cube, flip: number): Cube {
      let p = 0;
      for (let i = 10; i >= 0; i--) {
        const o = flip % 2;
        flip = (flip / 2) | 0;
        cube.eo[i] = o;
        p += o;
      }
      cube.eo[11] = (2 - (p % 2)) % 2;
      return cube;
    },
    get(cube: Cube): number {
      let v = 0;
      for (let i = 0; i <= 10; i++) v = 2 * v + cube.eo[i];
      return v;
    },
  },
  URFtoDLF: permutationIndex(true, 0, 5),
  URtoUL: permutationIndex(false, 0, 2),
  UBtoDF: permutationIndex(false, 3, 5),
  URtoDF: permutationIndex(false, 0, 5),
  FRtoBR: permutationIndex(false, 8, 11, true),
};

const cornerParity = (cube: Cube): number => {
  let s = 0;
  for (let i = 7; i >= 1; i--) for (let j = i - 1; j >= 0; j--) if (cube.cp[j] > cube.cp[i]) s++;
  return s % 2;
};

const N_TWIST = 2187;
const N_FLIP = 2048;
const N_FRtoBR = 11880;
const N_SLICE1 = 495;
const N_SLICE2 = 24;
const N_URFtoDLF = 20160;
const N_URtoDF = 20160;
const N_URtoUL = 1320;
const N_UBtoDF = 1320;

const PARITY_MOVE: readonly number[][] = [
  [1, 0, 1, 1, 0, 1, 1, 0, 1, 1, 0, 1, 1, 0, 1, 1, 0, 1],
  [0, 1, 0, 0, 1, 0, 0, 1, 0, 0, 1, 0, 0, 1, 0, 0, 1, 0],
];
const MOVES2 = [0, 1, 2, 4, 7, 9, 10, 11, 13, 16];
const IN_MOVES2 = new Uint8Array(18);
for (const m of MOVES2) IN_MOVES2[m] = 1;

const NEXT1 = Array.from({ length: 7 }, (_, last) => {
  const out: number[] = [];
  for (let f = 0; f < 6; f++) if (last === 6 || (f !== last && f !== last - 3)) for (let p = 0; p < 3; p++) out.push(f * 3 + p);
  return Int8Array.from(out);
});
const NEXT2 = Array.from({ length: 7 }, (_, last) =>
  Int8Array.from(MOVES2.filter((m) => last === 6 || (((m / 3) | 0) !== last && ((m / 3) | 0) !== last - 3))),
);

function buildMoveTable(corners: boolean, coord: CoordCodec, size: number): Uint16Array {
  const table = new Uint16Array(size * 18);
  const cube = new Cube();
  const apply = corners ? 'cornerMultiply' : 'edgeMultiply';
  for (let i = 0; i < size; i++) {
    coord.set(cube, i);
    for (let j = 0; j < 6; j++) {
      for (let k = 0; k < 3; k++) {
        cube[apply](BASIC[j]);
        table[i * 18 + j * 3 + k] = coord.get(cube);
      }
      cube[apply](BASIC[j]);
    }
  }
  return table;
}

function bfsPrune1(nA: number, moveA: Uint16Array, nB: number, moveB: Uint16Array): Uint8Array {
  const size = nA * nB;
  const tbl = new Uint8Array(size).fill(255);
  const q = new Uint32Array(size);
  let head = 0;
  let tail = 0;
  tbl[0] = 0;
  q[tail++] = 0;
  while (head < tail) {
    const cur = q[head++];
    const nd = tbl[cur] + 1;
    const a = (cur / nB) | 0;
    const b = cur % nB;
    const baseA = a * 18;
    const baseB = b * 18;
    for (let m = 0; m < 18; m++) {
      const idx = moveA[baseA + m] * nB + moveB[baseB + m];
      if (tbl[idx] === 255) {
        tbl[idx] = nd;
        q[tail++] = idx;
      }
    }
  }
  return tbl;
}

function bfsPrune2(nC: number, moveC: Uint16Array, frtobrMove: Uint16Array): Uint8Array {
  const size = nC * N_SLICE2 * 2;
  const tbl = new Uint8Array(size).fill(255);
  const q = new Uint32Array(size);
  let head = 0;
  let tail = 0;
  tbl[0] = 0;
  q[tail++] = 0;
  while (head < tail) {
    const cur = q[head++];
    const nd = tbl[cur] + 1;
    const parity = cur & 1;
    const cs = cur >> 1;
    const slice = cs % N_SLICE2;
    const c = (cs / N_SLICE2) | 0;
    const baseC = c * 18;
    const baseS = slice * 18;
    for (let k = 0; k < 10; k++) {
      const m = MOVES2[k];
      const idx = ((moveC[baseC + m] * N_SLICE2 + frtobrMove[baseS + m]) << 1) | PARITY_MOVE[parity][m];
      if (tbl[idx] === 255) {
        tbl[idx] = nd;
        q[tail++] = idx;
      }
    }
  }
  return tbl;
}

const twistMove = buildMoveTable(true, COORD.twist, N_TWIST);
const flipMove = buildMoveTable(false, COORD.flip, N_FLIP);
const frtobrMove = buildMoveTable(false, COORD.FRtoBR, N_FRtoBR);
const sliceMove = new Uint16Array(N_SLICE1 * 18);
for (let s = 0; s < N_SLICE1; s++) for (let m = 0; m < 18; m++) sliceMove[s * 18 + m] = (frtobrMove[s * 24 * 18 + m] / 24) | 0;

const urftodlfMove = buildMoveTable(true, COORD.URFtoDLF, N_URFtoDLF);
const urtodfMove = buildMoveTable(false, COORD.URtoDF, N_URtoDF);
const urtoulMove = buildMoveTable(false, COORD.URtoUL, N_URtoUL);
const ubtodfMove = buildMoveTable(false, COORD.UBtoDF, N_UBtoDF);

const merge = new Int32Array(336 * 336);
{
  const a = new Cube();
  const b = new Cube();
  for (let x = 0; x < 336; x++) {
    COORD.URtoUL.set(a, x);
    for (let y = 0; y < 336; y++) {
      COORD.UBtoDF.set(b, y);
      let v = 0;
      for (let i = 0; i < 8; i++) {
        if (a.ep[i] !== -1) {
          if (b.ep[i] !== -1) {
            v = -1;
            break;
          }
          b.ep[i] = a.ep[i];
        }
      }
      merge[x * 336 + y] = v === -1 ? -1 : COORD.URtoDF.get(b);
    }
  }
}

const sliceTwist = bfsPrune1(N_TWIST, twistMove, N_SLICE1, sliceMove);
const sliceFlip = bfsPrune1(N_FLIP, flipMove, N_SLICE1, sliceMove);
const twistFlip = bfsPrune1(N_TWIST, twistMove, N_FLIP, flipMove);
const sliceURFtoDLFParity = bfsPrune2(N_URFtoDLF, urftodlfMove, frtobrMove);
const sliceURtoDFParity = bfsPrune2(N_URtoDF, urtodfMove, frtobrMove);

// ---------------------------------------------------------------- 3-Axis Rotation & Inverse Views

interface FaceBasis {
  n: readonly [number, number, number];
  right: readonly [number, number, number];
  down: readonly [number, number, number];
}
const FACE_BASIS: Record<string, FaceBasis> = {
  U: { n: [0, 1, 0], right: [1, 0, 0], down: [0, 0, 1] },
  R: { n: [1, 0, 0], right: [0, 0, -1], down: [0, -1, 0] },
  F: { n: [0, 0, 1], right: [1, 0, 0], down: [0, -1, 0] },
  D: { n: [0, -1, 0], right: [1, 0, 0], down: [0, 0, -1] },
  L: { n: [-1, 0, 0], right: [0, 0, 1], down: [0, -1, 0] },
  B: { n: [0, 0, -1], right: [-1, 0, 0], down: [0, -1, 0] },
};
const coords: [number, number, number][] = [];
const coordMap = new Map<string, number>();
for (let fi = 0; fi < 6; fi++) {
  const { n, right, down } = FACE_BASIS[FACES[fi]];
  for (let r = 0; r < 3; r++) {
    for (let c = 0; c < 3; c++) {
      const p: [number, number, number] = [
        2 * n[0] + (c - 1) * right[0] + (r - 1) * down[0],
        2 * n[1] + (c - 1) * right[1] + (r - 1) * down[1],
        2 * n[2] + (c - 1) * right[2] + (r - 1) * down[2],
      ];
      coords.push(p);
      coordMap.set(p.join(','), fi * 9 + r * 3 + c);
    }
  }
}
const ROT_PERM = coords.map(([x, y, z]) => coordMap.get(`${y},${z},${x}`)!);
const ROT_FACE: Record<string, string> = { F: 'U', U: 'R', R: 'F', B: 'D', D: 'L', L: 'B' };
const INV_ROT_FACE_IDX = [2, 0, 1, 5, 3, 4];

const rotateFacelets = (s: string): string => {
  const out = new Array<string>(54);
  for (let i = 0; i < 54; i++) out[ROT_PERM[i]] = ROT_FACE[s[i]];
  return out.join('');
};

const invCube = (c: Cube): Cube => {
  const r = new Cube();
  for (let i = 0; i < 8; i++) {
    r.cp[c.cp[i]] = i;
    r.co[c.cp[i]] = (3 - c.co[i]) % 3;
  }
  for (let i = 0; i < 12; i++) {
    r.ep[c.ep[i]] = i;
    r.eo[c.ep[i]] = c.eo[i];
  }
  return r;
};

const unrotateMoves = (moves: number[], k: number): number[] => {
  let res = moves.slice();
  for (let t = 0; t < k; t++) res = res.map((m) => INV_ROT_FACE_IDX[(m / 3) | 0] * 3 + (m % 3));
  return res;
};

const invertMoves = (moves: number[]): number[] => moves.slice().reverse().map((m) => ((m / 3) | 0) * 3 + (2 - (m % 3)));

// ---------------------------------------------------------------- Solver

interface SearchView {
  k: number;
  inv: boolean;
  flip0: number;
  twist0: number;
  slice0: number;
  frtobr0: number;
  parity0: number;
  urftodlf0: number;
  urtoul0: number;
  ubtodf0: number;
  spent: number;
}

function makeViews(c0: Cube): SearchView[] {
  const f0 = c0.toFacelets();
  const f1 = rotateFacelets(f0);
  const f2 = rotateFacelets(f1);
  const c1 = Cube.fromFacelets(f1)!;
  const c2 = Cube.fromFacelets(f2)!;
  const raw: { c: Cube; k: number; inv: boolean }[] = [
    { c: c0, k: 0, inv: false },
    { c: c1, k: 1, inv: false },
    { c: c2, k: 2, inv: false },
    { c: invCube(c0), k: 0, inv: true },
    { c: invCube(c1), k: 1, inv: true },
    { c: invCube(c2), k: 2, inv: true },
  ];
  return raw.map((v) => {
    const frtobr0 = COORD.FRtoBR.get(v.c);
    return {
      k: v.k,
      inv: v.inv,
      flip0: COORD.flip.get(v.c),
      twist0: COORD.twist.get(v.c),
      slice0: (frtobr0 / 24) | 0,
      frtobr0,
      parity0: cornerParity(v.c),
      urftodlf0: COORD.URFtoDLF.get(v.c),
      urtoul0: COORD.URtoUL.get(v.c),
      ubtodf0: COORD.UBtoDF.get(v.c),
      spent: 0,
    };
  });
}

function solveBalanced6(c0: Cube, perViewBudget: number, initialMaxLen = 22): number[] | null {
  if (c0.isSolved()) return [];
  const views = makeViews(c0);

  const path = new Int8Array(64);
  const prevPath = new Int8Array(64).fill(-1);
  const pUrf = new Int32Array(64);
  const pFr = new Int32Array(64);
  const pPar = new Uint8Array(64);
  const pUul = new Int32Array(64);
  const pUdf = new Int32Array(64);

  let valid1 = 0;
  let valid2 = 0;
  let best: number[] | null = null;
  let bestLen = initialMaxLen + 1;
  let curView!: SearchView;

  function phase2(depth: number, togo: number, urtodf: number, urftodlf: number, frtobr: number, parity: number, last: number): boolean {
    const togo1 = togo - 1;
    const next = NEXT2[last];
    const baseU = urtodf * 18;
    const baseC = urftodlf * 18;
    const baseS = frtobr * 18;
    if (togo1 === 0) {
      for (let k = 0; k < next.length; k++) {
        const m = next[k];
        if (urftodlfMove[baseC + m] === 0 && frtobrMove[baseS + m] === 0 && urtodfMove[baseU + m] === 0 && PARITY_MOVE[parity][m] === 0) {
          path[depth] = m;
          return true;
        }
      }
      return false;
    }
    for (let k = 0; k < next.length; k++) {
      const m = next[k];
      const nc = urftodlfMove[baseC + m];
      const ns = frtobrMove[baseS + m];
      const np = PARITY_MOVE[parity][m];
      if (sliceURFtoDLFParity[((nc * N_SLICE2 + ns) << 1) | np] > togo1) continue;
      const nu = urtodfMove[baseU + m];
      if (sliceURtoDFParity[((nu * N_SLICE2 + ns) << 1) | np] > togo1) continue;
      curView.spent++;
      path[depth] = m;
      if (phase2(depth + 1, togo1, nu, nc, ns, np, (m / 3) | 0)) return true;
      if (curView.spent >= perViewBudget) return false;
    }
    return false;
  }

  function startPhase2(d1: number): void {
    let diff = 0;
    while (diff < valid1 && diff < d1 && path[diff] === prevPath[diff]) diff++;
    for (let i = diff; i < d1; i++) {
      const m = path[i];
      pUrf[i + 1] = urftodlfMove[pUrf[i] * 18 + m];
      pFr[i + 1] = frtobrMove[pFr[i] * 18 + m];
      pPar[i + 1] = PARITY_MOVE[pPar[i]][m];
      prevPath[i] = m;
    }
    valid1 = d1;
    if (valid2 > diff) valid2 = diff;

    const urftodlf = pUrf[d1];
    const frtobr = pFr[d1];
    const parity = pPar[d1];
    const d2c = sliceURFtoDLFParity[((urftodlf * N_SLICE2 + frtobr) << 1) | parity];
    if (d1 + d2c >= bestLen) return;

    for (let i = valid2; i < d1; i++) {
      const m = path[i];
      pUul[i + 1] = urtoulMove[pUul[i] * 18 + m];
      pUdf[i + 1] = ubtodfMove[pUdf[i] * 18 + m];
    }
    valid2 = d1;
    const urtodf = merge[pUul[d1] * 336 + pUdf[d1]];
    const d2e = sliceURtoDFParity[((urtodf * N_SLICE2 + frtobr) << 1) | parity];
    const d2min = d2c > d2e ? d2c : d2e;
    if (d1 + d2min >= bestLen) return;

    const last = d1 === 0 ? 6 : (path[d1 - 1] / 3) | 0;
    for (let d2 = d2min; d1 + d2 < bestLen; d2++) {
      const solved =
        d2 === 0
          ? urtodf === 0 && urftodlf === 0 && frtobr === 0 && parity === 0
          : phase2(d1, d2, urtodf, urftodlf, frtobr, parity, last);
      if (solved) {
        let sol = Array.from(path.subarray(0, d1 + d2));
        if (curView.inv) sol = invertMoves(sol);
        sol = unrotateMoves(sol, curView.k);
        if (c0.clone().apply(sol).isSolved()) {
          best = sol;
          bestLen = sol.length;
        }
        return;
      }
      if (curView.spent >= perViewBudget) return;
    }
  }

  function phase1(depth: number, togo: number, flip: number, twist: number, slice: number, last: number): void {
    const togo1 = togo - 1;
    const next = NEXT1[last];
    const baseF = flip * 18;
    const baseT = twist * 18;
    const baseS = slice * 18;
    if (togo1 === 0) {
      for (let k = 0; k < next.length; k++) {
        const m = next[k];
        if (!IN_MOVES2[m] && flipMove[baseF + m] === 0 && twistMove[baseT + m] === 0 && sliceMove[baseS + m] === 0) {
          path[depth] = m;
          startPhase2(depth + 1);
          if (curView.spent >= perViewBudget || depth + 1 >= bestLen) return;
        }
      }
      return;
    }
    for (let k = 0; k < next.length; k++) {
      const m = next[k];
      const nt = twistMove[baseT + m];
      const ns = sliceMove[baseS + m];
      if (sliceTwist[nt * N_SLICE1 + ns] > togo1) continue;
      const nf = flipMove[baseF + m];
      if (sliceFlip[nf * N_SLICE1 + ns] > togo1) continue;
      if (twistFlip[nt * N_FLIP + nf] > togo1) continue;
      curView.spent++;
      path[depth] = m;
      phase1(depth + 1, togo1, nf, nt, ns, (m / 3) | 0);
      if (curView.spent >= perViewBudget || depth >= bestLen) return;
    }
  }

  for (let d1 = 0; d1 < bestLen; d1++) {
    let anyActive = false;
    for (let vi = 0; vi < 6 && d1 < bestLen; vi++) {
      curView = views[vi];
      if (curView.spent >= perViewBudget) continue;
      anyActive = true;
      pUrf[0] = curView.urftodlf0;
      pFr[0] = curView.frtobr0;
      pPar[0] = curView.parity0;
      pUul[0] = curView.urtoul0;
      pUdf[0] = curView.ubtodf0;
      valid1 = 0;
      valid2 = 0;
      prevPath.fill(-1);
      const d0 = Math.max(
        sliceFlip[curView.flip0 * N_SLICE1 + curView.slice0],
        sliceTwist[curView.twist0 * N_SLICE1 + curView.slice0],
        twistFlip[curView.twist0 * N_FLIP + curView.flip0],
      );
      if (d0 === 0 && d1 === 0) startPhase2(0);
      else if (d0 > 0 && d0 <= d1) phase1(0, d1, curView.flip0, curView.twist0, curView.slice0, 6);
    }
    if (!anyActive) break;
  }

  return best;
}

function solveCube(c0: Cube): number[] {
  const primary = solveBalanced6(c0, 1_000_000, 22);
  if (primary !== null && c0.clone().apply(primary).isSolved()) return primary;
  const fallback = solveBalanced6(c0, 10_000_000, 30);
  if (fallback !== null && c0.clone().apply(fallback).isSolved()) return fallback;
  throw new Error('Failed to find a verified solution');
}

// ---------------------------------------------------------------- Entrypoint

const INPUT_DIR = process.env.MAKEFUN_INPUT_DIR ?? '/input';
const OUTPUT_DIR = process.env.MAKEFUN_OUTPUT_DIR ?? '/output';

for (const id of readdirSync(INPUT_DIR).sort()) {
  const facelets = readFileSync(join(INPUT_DIR, id, 'cube.txt'), 'utf8').trim();
  const cube = Cube.fromFacelets(facelets);
  if (cube === null) throw new Error(`${id}/cube.txt names no cube`);
  const moves = solveCube(cube);
  mkdirSync(join(OUTPUT_DIR, id), { recursive: true });
  writeFileSync(join(OUTPUT_DIR, id, 'solution.txt'), moves.map(moveName).join(' ') + '\n');
}
