import { describe, expect, it } from 'vitest';
import {
  checkpoints, exactSolutions, factorialMod, factorialModDirect, invmod, isqrt, legendreEuler, mulmod,
  nonResidue, pattern, primesAfter, sieveChunk, tableSize, dabrowskiBound,
} from '../src/brocard.ts';

let seed = 12345;
const rnd = (m: number) => { seed = (seed * 1103515245 + 12345) % 2147483648; return Math.floor((seed / 2147483648) * m); };
const rnd32 = (m: number) => Math.floor(((rnd(65536) * 65536 + rnd(65536)) / 4294967296) * m);

describe('arithmetic', () => {
  it('mulmod is exact for primes up to 2^32', () => {
    for (const p of [1000000007, 2147483659, 4000000007, 4294967291]) {
      for (let i = 0; i < 20000; i++) {
        const a = rnd32(p), b = rnd32(4294967296);
        expect(mulmod(a, b, p)).toBe(Number((BigInt(a) * BigInt(b)) % BigInt(p)));
      }
      expect(mulmod(p - 1, 4294967295, p)).toBe(Number((BigInt(p - 1) * 4294967295n) % BigInt(p)));
    }
  });
  it('nonResidue agrees with Euler’s criterion', () => {
    for (const p of [3, 5, 7, 1000000007, 2147483659, 4000000007, 4294967291]) {
      for (let i = 0; i < 5000; i++) {
        const a = p < 100 ? i % p : rnd32(p);
        expect(nonResidue(a, p)).toBe(legendreEuler(a, p) === -1 ? 1 : 0);
      }
    }
  });
  it('invmod', () => {
    const p = 4000000007;
    for (let i = 1; i < 2000; i++) expect(mulmod(invmod(i * 7919, p), i * 7919, p)).toBe(1);
  });
  it('factorialMod with Wilson reflection equals the direct product', () => {
    const p = 1000003, S = 64;
    const t = checkpoints(p, S, (p - 1) / 2 + S);
    expect(t.length).toBeGreaterThanOrEqual(tableSize(p, S));
    let f = 1;
    for (let n = 1; n < p; n++) {
      f = (f * n) % p;
      if (n % 997 === 0 || n > p - 50 || n < 50 || Math.abs(n - (p - 1) / 2) < 5) expect(factorialMod(n, p, S, t)).toBe(f);
    }
    expect(factorialModDirect(p - 1, p)).toBe(p - 1); // Wilson
    // a large prime: compare against BigInt for small n
    const q = 4000000007, tq = checkpoints(q, 4096, 3_000_000);
    let g = 1n;
    for (let n = 1n; n <= 3_000_000n; n++) g = (g * n) % BigInt(q);
    expect(factorialMod(3_000_000, q, 4096, tq)).toBe(Number(g));
  });
  it('isqrt', () => {
    for (const x of [0n, 1n, 24n, 25n, 26n, 10n ** 40n, 10n ** 41n + 7n, 3n ** 1001n]) {
      const r = isqrt(x);
      expect(r * r <= x && (r + 1n) * (r + 1n) > x).toBe(true);
    }
  });
});

describe('Brocard', () => {
  it('exact search: only n = 4, 5, 7 below 400', () => {
    expect(exactSolutions(1, 400).map(([n, m]) => [n, Number(m)])).toEqual([[4, 5], [5, 11], [7, 71]]);
  });
  it('Berndt–Galway example: 11! + 18² = 6318²', () => {
    expect(exactSolutions(324, 40).map(([n, m]) => [n, Number(m)])).toContainEqual([11, 6318]);
  });
  it('the sieve keeps 4, 5, 7 and rejects everything else below 3000 (40 primes > 3000)', () => {
    const N = 3000, primes = primesAfter(N, 40);
    const starts = primes.map(() => 1); // (lo − 1)! = 0! = 1
    const depth = sieveChunk(1, N + 1, primes, starts, [1], 'depth', { keepDepth: 40 });
    expect(depth.deep.map(([n]) => n)).toEqual([4, 5, 7]);
    const full = sieveChunk(1, N + 1, primes, starts, [1], 'full', { keepDepth: 40, maxFail: 5, keepPasses: 36 });
    expect(full.deep.map(([n]) => n)).toEqual([4, 5, 7]);
    // depth histograms agree between modes; full-mode patterns agree with the direct pattern
    expect(full.depthHist).toEqual(depth.depthHist);
    for (const [n, c, s] of full.many!) {
      const facts = primes.map((p) => factorialModDirect(n, p));
      expect(pattern(n, 1, primes, facts)).toBe(s);
      expect([...s].filter((ch) => ch === '1').length).toBe(c);
    }
  });
  it('chunked sieve with checkpoint starts equals one long chunk', () => {
    const lo = 100001, hi = 140001, primes = primesAfter(1_000_000, 8);
    const starts = primes.map((p) => factorialModDirect(lo - 1, p));
    const one = sieveChunk(lo, hi, primes, starts, [1, 4, 9], 'depth', { keepDepth: 6 });
    const parts = [lo, 113333, 127777, hi];
    const hist = [0, 1, 2].map(() => new Array(9).fill(0));
    const deep: [number, number, number][] = [];
    for (let i = 0; i < 3; i++) {
      const t = primes.map((p) => checkpoints(p, 4096, (p - 1) / 2 + 4096));
      const st = primes.map((p, k) => factorialMod(parts[i] - 1, p, 4096, t[k]));
      const r = sieveChunk(parts[i], parts[i + 1], primes, st, [1, 4, 9], 'depth', { keepDepth: 6 });
      r.depthHist.forEach((h, a) => h.forEach((v, d) => (hist[a][d] += v)));
      deep.push(...r.deep);
    }
    expect(hist).toEqual(one.depthHist);
    expect(deep).toEqual(one.deep);
  });
  it('Dabrowski bound: n! + A = m² forces n < least prime q with (A/q) = −1', () => {
    expect(dabrowskiBound(2)).toBe(3);
    expect(dabrowskiBound(3)).toBe(5);
    for (const A of [2, 3, 5, 6, 7, 8, 10, 11, 12, 13]) {
      const q = dabrowskiBound(A);
      expect(exactSolutions(A, 60).every(([n]) => n < q)).toBe(true);
    }
  });
});
