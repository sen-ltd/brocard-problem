// The sieve runs. Each one is a published search redone with the same primes.
export interface Config {
  name: string;
  N: number; // test every n in [1, N]
  primesAfter: number; // use the K smallest primes above this
  K: number;
  addends: number[]; // test n! + A for each A
  mode: 'depth' | 'full';
  keepDepth: number;
  maxFail?: number;
  keepPasses?: number;
  what: string;
}
const squares = Array.from({ length: 50 }, (_, i) => (i + 1) ** 2);
export const CONFIGS: Record<string, Config> = {
  bg: {
    name: 'bg', N: 1e9, primesAfter: 1e9, K: 40, addends: [1], mode: 'full', keepDepth: 24, maxFail: 5, keepPasses: 35,
    what: 'Berndt & Galway (2000): n ≤ 10^9, the first 40 primes after 10^9. Full mode: every n is tested until it fails 5 primes, so the number of passes out of 40 is known for every n with ≥ 36.',
  },
  peters: {
    name: 'peters', N: 4e9, primesAfter: 4e9, K: 40, addends: [1], mode: 'depth', keepDepth: 26,
    what: 'Tim Peters (2006, OEIS A085692): n ≤ 4·10^9, the 40 smallest primes larger than 4·10^9. Short-circuit mode: each n stops at its first failing prime.',
  },
  squares: {
    name: 'squares', N: 1e7, primesAfter: 1e7, K: 40, addends: squares, mode: 'depth', keepDepth: 22,
    what: 'n! + s² = m² for s = 1 … 50 (Berndt & Galway searched n ≤ 10^5), here n ≤ 10^7 with the first 40 primes after 10^7.',
  },
  tiny: {
    name: 'tiny', N: 2e6, primesAfter: 2e6, K: 40, addends: [1], mode: 'full', keepDepth: 14, maxFail: 5, keepPasses: 30,
    what: 'smoke test',
  },
};
export const S = 4096; // checkpoint spacing
export const C = 65536; // sub-chunk: unit of early termination
export const TASK = 2 ** 20; // n per worker task
