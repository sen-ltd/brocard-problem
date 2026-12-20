import { exactSolutions, factorialModDirect, pattern, primesAfter } from './brocard.ts';

export interface Job { n: number; set: 'next' | 'bg' | 'peters' }
export interface Result { n: number; primes: number[]; pattern: string; exact: boolean | null; ms: number }

self.onmessage = (e: MessageEvent<Job>) => {
  const { n, set } = e.data;
  const t0 = performance.now();
  const base = set === 'bg' ? 1e9 : set === 'peters' ? 4e9 : n;
  const primes = primesAfter(base, 40);
  const facts = primes.map((p) => factorialModDirect(n, p));
  const pat = pattern(n, 1, primes, facts);
  const exact = n <= 3000 ? exactSolutions(1, n).some(([k]) => k === n) : null;
  (self as unknown as Worker).postMessage({ n, primes, pattern: pat, exact, ms: performance.now() - t0 } satisfies Result);
};
