// Brocard's problem n! + A = m^2, sieved with quadratic residues.
//
// For a prime p > n, n! + A can only be a square if it is a square mod p, i.e. if the
// Legendre symbol ((n! + A) / p) is 0 or 1. Each prime p > N rules out about half of the
// n ≤ N, so 40 such primes leave about N / 2^40 survivors. Everything here works with
// primes below 2^32 and exact double / Math.imul arithmetic, no BigInt in the hot loops.

const T32 = 4294967296;

/** a·b mod p for 0 ≤ a < p < 2^32, 0 ≤ b < 2^32. Exact: low word via Math.imul, high part via the double product. */
export function mulmod(a: number, b: number, p: number, inv = 1 / p): number {
  const d = a * b;
  const q = Math.floor(d * inv);
  const lo = (Math.imul(a, b) - Math.imul(q, p)) >>> 0; // (a·b − q·p) mod 2^32, exact
  const r = lo + T32 * Math.round((d - q * p - lo) / T32); // the double estimate fixes the high word
  return r < 0 ? r + p : r >= p ? r - p : r;
}

/**
 * Euler/Legendre test for an odd prime p < 2^32 and 0 ≤ a < p:
 * returns 1 if a is a quadratic NON-residue mod p, 0 if a is a residue or a = 0.
 * Binary Jacobi algorithm, branch-light (the sign is kept in bit 0 of t).
 */
export function nonResidue(a: number, p: number): number {
  let n = p, t = 0;
  while (a !== 0) {
    const z = 31 - Math.clz32(a & -a);
    a = a >>> z;
    t ^= z & ((n >>> 1) ^ (n >>> 2)); // (2/n) = −1 iff n ≡ 3, 5 (mod 8)
    const c = a < n ? 1 : 0;
    t ^= c & ((a & n) >>> 1); // reciprocity: flip when both ≡ 3 (mod 4)
    const mn = c ? a : n, mx = c ? n : a;
    a = mx - mn;
    n = mn;
  }
  return t & 1;
}

/** Legendre symbol by Euler's criterion (slow, for tests). */
export function legendreEuler(a: number, p: number): number {
  let r = 1, b = a % p, e = (p - 1) / 2;
  const inv = 1 / p;
  while (e > 0) {
    if (e % 2 === 1) r = mulmod(r, b, p, inv);
    b = mulmod(b, b, p, inv);
    e = Math.floor(e / 2);
  }
  return r === 1 ? 1 : r === 0 ? 0 : -1;
}

/** a^{-1} mod p (extended Euclid on doubles, all values < 2^32). */
export function invmod(a: number, p: number): number {
  let r0 = p, r1 = a % p, s0 = 0, s1 = 1;
  while (r1 !== 0) {
    const q = Math.floor(r0 / r1);
    [r0, r1] = [r1, r0 - q * r1];
    [s0, s1] = [s1, s0 - q * s1];
  }
  if (r0 !== 1) throw new Error(`not invertible: ${a} mod ${p}`);
  return ((s0 % p) + p) % p;
}

export function isPrime(n: number): boolean {
  if (n < 2) return false;
  if (n % 2 === 0) return n === 2;
  if (n % 3 === 0) return n === 3;
  for (let d = 5; d * d <= n; d += 6) if (n % d === 0 || n % (d + 2) === 0) return false;
  return true;
}

/** The K smallest primes greater than N. */
export function primesAfter(N: number, K: number): number[] {
  const out: number[] = [];
  for (let q = N + 1; out.length < K; q++) if (isPrime(q)) out.push(q);
  return out;
}

/** n! mod p by n multiplications. */
export function factorialModDirect(n: number, p: number): number {
  const inv = 1 / p;
  let f = 1 % p;
  for (let i = 2; i <= n; i++) f = mulmod(f, i % p, p, inv);
  return f;
}

/**
 * Checkpoints of m! mod p at m = 0, S, 2S, … up to M. With Wilson's theorem only m ≤ (p − 1)/2 is needed:
 *   n! · (p − 1 − n)! ≡ (−1)^(n+1)  (mod p)
 */
export function checkpoints(p: number, S: number, M: number): Uint32Array {
  const out = new Uint32Array(Math.floor(M / S) + 1);
  const inv = 1 / p;
  let f = 1;
  out[0] = 1;
  for (let m = 1; m <= M; m++) {
    f = mulmod(f, m, p, inv);
    if (m % S === 0) out[m / S] = f;
  }
  return out;
}

/** m! mod p from the checkpoint table (m ≤ (len − 1)·S + S − 1). */
function fromTable(m: number, p: number, S: number, table: Uint32Array, inv: number): number {
  const j = Math.min(Math.floor(m / S), table.length - 1);
  let f = table[j];
  for (let i = j * S + 1; i <= m; i++) f = mulmod(f, i, p, inv);
  return f;
}

/** n! mod p for 0 ≤ n < p, using the table for m ≤ (p−1)/2 and Wilson's reflection above it. */
export function factorialMod(n: number, p: number, S: number, table: Uint32Array): number {
  const inv = 1 / p;
  if (n <= (p - 1) / 2) return fromTable(n, p, S, table, inv);
  const m = p - 1 - n;
  const g = invmod(fromTable(m, p, S, table, inv), p);
  return n % 2 === 1 ? g : (p - g) % p; // (−1)^(n+1)
}

/** Table length needed so factorialMod works for every n < p. */
export function tableSize(p: number, S: number): number {
  return Math.floor((p - 1) / 2 / S) + 1;
}

export type Mode = 'depth' | 'full';
export interface ChunkStats {
  lo: number;
  hi: number;
  /** depthHist[a][d] = number of n whose first failing prime (0-based) is d; d = K means "passed all K" */
  depthHist: number[][];
  /** (n, addend index, depth) for depth ≥ keepDepth */
  deep: [number, number, number][];
  /** full mode: passHist[c] = number of n with exactly c passes among those with < maxFail failures */
  passHist?: number[];
  /** full mode: (n, passes, failure mask as a string of 0/1) for n with passes ≥ keepPasses */
  many?: [number, number, string][];
  mulmods: number;
  tests: number;
}

/**
 * Sieve n in [lo, hi) (1 ≤ lo) against `primes` (each > hi), for every addend A in `addends`:
 * test ((n! + A)/p) for the primes in order. 'depth' stops at the first failure (Berndt–Galway style
 * short-circuit); 'full' keeps going until maxFail failures and counts the passes.
 * starts[k] = (lo − 1)! mod primes[k]. Primes are walked 4 at a time so the multiply chains overlap.
 */
export function sieveChunk(
  lo: number,
  hi: number,
  primes: number[],
  starts: number[],
  addends: number[],
  mode: Mode,
  opts: { keepDepth: number; maxFail?: number; keepPasses?: number },
): ChunkStats {
  const K = primes.length, A = addends.length, L = hi - lo;
  if (K % 4 !== 0) throw new Error('primes.length must be a multiple of 4');
  const maxFail = opts.maxFail ?? 5;
  const keepPasses = opts.keepPasses ?? K;
  // state per (n, addend): depth mode: 255 = alive, else first failing prime index.
  // full mode: fails count in `fails`, first failure in `first`.
  const first = new Uint8Array(L * A).fill(255);
  const fails = mode === 'full' ? new Uint8Array(L * A) : null;
  const mask = mode === 'full' ? new Uint32Array(L * A * 2) : null; // 64-bit failure mask (K ≤ 64)
  let alive = L * A; // depth: not yet failed; full: fewer than maxFail failures
  let lastAlive = L - 1;
  let mulmods = 0, tests = 0;
  for (let g = 0; g < K && alive > 0; g += 4) {
    const p0 = primes[g], p1 = primes[g + 1], p2 = primes[g + 2], p3 = primes[g + 3];
    const i0 = 1 / p0, i1 = 1 / p1, i2 = 1 / p2, i3 = 1 / p3;
    let a0 = starts[g], a1 = starts[g + 1], a2 = starts[g + 2], a3 = starts[g + 3];
    const end = lo + lastAlive;
    let newLast = -1;
    for (let n = lo; n <= end; n++) {
      let d: number, q: number, l: number, r: number;
      d = a0 * n; q = Math.floor(d * i0); l = (Math.imul(a0, n) - Math.imul(q, p0)) >>> 0; r = l + T32 * Math.round((d - q * p0 - l) / T32); a0 = r < 0 ? r + p0 : r >= p0 ? r - p0 : r;
      d = a1 * n; q = Math.floor(d * i1); l = (Math.imul(a1, n) - Math.imul(q, p1)) >>> 0; r = l + T32 * Math.round((d - q * p1 - l) / T32); a1 = r < 0 ? r + p1 : r >= p1 ? r - p1 : r;
      d = a2 * n; q = Math.floor(d * i2); l = (Math.imul(a2, n) - Math.imul(q, p2)) >>> 0; r = l + T32 * Math.round((d - q * p2 - l) / T32); a2 = r < 0 ? r + p2 : r >= p2 ? r - p2 : r;
      d = a3 * n; q = Math.floor(d * i3); l = (Math.imul(a3, n) - Math.imul(q, p3)) >>> 0; r = l + T32 * Math.round((d - q * p3 - l) / T32); a3 = r < 0 ? r + p3 : r >= p3 ? r - p3 : r;
      const base = (n - lo) * A;
      let any = false;
      for (let ai = 0; ai < A; ai++) {
        const idx = base + ai;
        if (mode === 'depth') {
          if (first[idx] !== 255) continue;
          const ad = addends[ai];
          for (let j = 0; j < 4; j++) {
            const p = j === 0 ? p0 : j === 1 ? p1 : j === 2 ? p2 : p3;
            const f = j === 0 ? a0 : j === 1 ? a1 : j === 2 ? a2 : a3;
            let x = f + (ad % p);
            if (x >= p) x -= p;
            tests++;
            if (nonResidue(x, p)) { first[idx] = g + j; alive--; break; }
          }
          if (first[idx] === 255) any = true;
        } else {
          if (fails![idx] >= maxFail) continue;
          const ad = addends[ai];
          for (let j = 0; j < 4; j++) {
            const p = j === 0 ? p0 : j === 1 ? p1 : j === 2 ? p2 : p3;
            const f = j === 0 ? a0 : j === 1 ? a1 : j === 2 ? a2 : a3;
            let x = f + (ad % p);
            if (x >= p) x -= p;
            tests++;
            if (nonResidue(x, p)) {
              const k = g + j;
              if (first[idx] === 255) first[idx] = k;
              mask![idx * 2 + (k >> 5)] |= 1 << (k & 31);
              if (++fails![idx] >= maxFail) { alive--; break; }
            }
          }
          if (fails![idx] < maxFail) any = true;
        }
      }
      if (any) newLast = n - lo;
    }
    mulmods += 4 * (end - lo + 1);
    lastAlive = newLast;
  }
  const depthHist: number[][] = addends.map(() => new Array(K + 1).fill(0));
  const deep: [number, number, number][] = [];
  const passHist = mode === 'full' ? new Array(K + 1).fill(0) : undefined;
  const many: [number, number, string][] | undefined = mode === 'full' ? [] : undefined;
  for (let i = 0; i < L; i++) {
    for (let ai = 0; ai < A; ai++) {
      const idx = i * A + ai;
      const dep = first[idx] === 255 ? K : first[idx];
      depthHist[ai][dep]++;
      if (dep >= opts.keepDepth) deep.push([lo + i, ai, dep]);
      if (mode === 'full' && fails![idx] < maxFail) {
        const c = K - fails![idx];
        passHist![c]++;
        if (c >= keepPasses) {
          let s = '';
          for (let k = 0; k < K; k++) s += (mask![idx * 2 + (k >> 5)] >>> (k & 31)) & 1 ? '0' : '1';
          many!.push([lo + i, c, s]);
        }
      }
    }
  }
  return { lo, hi, depthHist, deep, passHist, many, mulmods, tests };
}

/** For one n: the pass/fail string over all primes (1 = (n!+A)/p ∈ {0, 1}). */
export function pattern(_n: number, A: number, primes: number[], facts: number[]): string {
  let s = '';
  for (let k = 0; k < primes.length; k++) {
    const p = primes[k];
    let x = facts[k] + (A % p);
    if (x >= p) x -= p;
    s += nonResidue(x, p) ? '0' : '1';
  }
  return s;
}

// ---------------------------------------------------------------- exact arithmetic (BigInt)

export function isqrt(x: bigint): bigint {
  if (x < 2n) return x;
  // Newton from above: start at a power of two ≥ √x, then decrease monotonically
  let r = 1n << BigInt(Math.ceil(x.toString(2).length / 2));
  for (;;) {
    const y = (r + x / r) >> 1n;
    if (y >= r) return r;
    r = y;
  }
}

/** All (n, m) with n! + A = m², 1 ≤ n ≤ nMax, by exact arithmetic. */
export function exactSolutions(A: number, nMax: number): [number, bigint][] {
  const out: [number, bigint][] = [];
  let f = 1n;
  const a = BigInt(A);
  for (let n = 1; n <= nMax; n++) {
    f *= BigInt(n);
    const v = f + a;
    // cheap filter: squares mod 63·64·65·11
    const r = Number(v % 2882880n);
    if (!sqMask[r]) continue;
    const m = isqrt(v);
    if (m * m === v) out.push([n, m]);
  }
  return out;
}
const sqMask = (() => {
  const M = 2882880, m = new Uint8Array(M);
  for (let i = 0; i < M; i++) m[(i * i) % M] = 1;
  return m;
})();

/** Least prime q with (A/q) = −1 (A not a square). Dabrowski: every solution of n! + A = m² has n < q. */
export function dabrowskiBound(A: number): number {
  for (let q = 2; ; q++) {
    if (!isPrime(q)) continue;
    if (q === 2) {
      // A is a square mod 2 always; but mod 4/8 is not a Legendre symbol — skip q = 2
      continue;
    }
    if (A % q !== 0 && nonResidue(A % q, q)) return q;
  }
}

export const isSquare = (A: number) => Number.isInteger(Math.sqrt(A)) && Math.round(Math.sqrt(A)) ** 2 === A;

/** checkpoints() for 4 primes at once (independent multiply chains run interleaved). */
export function checkpoints4(ps: number[], S: number, M: number): Uint32Array[] {
  const [p0, p1, p2, p3] = ps, i0 = 1 / p0, i1 = 1 / p1, i2 = 1 / p2, i3 = 1 / p3;
  const len = Math.floor(M / S) + 1;
  const o = ps.map(() => new Uint32Array(len));
  for (const t of o) t[0] = 1;
  let a0 = 1, a1 = 1, a2 = 1, a3 = 1;
  for (let j = 0; j + 1 < len; j++) {
    const end = (j + 1) * S;
    for (let n = j * S + 1; n <= end; n++) {
      let d: number, q: number, l: number, r: number;
      d = a0 * n; q = Math.floor(d * i0); l = (Math.imul(a0, n) - Math.imul(q, p0)) >>> 0; r = l + T32 * Math.round((d - q * p0 - l) / T32); a0 = r < 0 ? r + p0 : r >= p0 ? r - p0 : r;
      d = a1 * n; q = Math.floor(d * i1); l = (Math.imul(a1, n) - Math.imul(q, p1)) >>> 0; r = l + T32 * Math.round((d - q * p1 - l) / T32); a1 = r < 0 ? r + p1 : r >= p1 ? r - p1 : r;
      d = a2 * n; q = Math.floor(d * i2); l = (Math.imul(a2, n) - Math.imul(q, p2)) >>> 0; r = l + T32 * Math.round((d - q * p2 - l) / T32); a2 = r < 0 ? r + p2 : r >= p2 ? r - p2 : r;
      d = a3 * n; q = Math.floor(d * i3); l = (Math.imul(a3, n) - Math.imul(q, p3)) >>> 0; r = l + T32 * Math.round((d - q * p3 - l) / T32); a3 = r < 0 ? r + p3 : r >= p3 ? r - p3 : r;
    }
    o[0][j + 1] = a0; o[1][j + 1] = a1; o[2][j + 1] = a2; o[3][j + 1] = a3;
  }
  return o;
}
