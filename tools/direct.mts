// node tools/direct.mts <config> <n> [<n> …] — n! mod p for the config's 40 primes by plain multiplication
// from 1 to n (no checkpoint table, no Wilson reflection, no chunking), in parallel; prints the pattern.
import { Worker, isMainThread, parentPort, workerData } from 'node:worker_threads';
import { checkpoints4, pattern, primesAfter } from '../src/brocard.ts';
import { CONFIGS } from './configs.ts';

if (isMainThread) {
  const cfg = CONFIGS[process.argv[2]];
  const ns = process.argv.slice(3).map(Number);
  const primes = primesAfter(cfg.primesAfter, cfg.K);
  const t0 = performance.now();
  for (const n of ns) {
    const facts: number[] = new Array(cfg.K);
    await Promise.all(Array.from({ length: cfg.K / 4 }, (_, g) => new Promise<void>((res, rej) => {
      const w = new Worker(new URL(import.meta.url), { workerData: { ps: primes.slice(4 * g, 4 * g + 4), n } });
      w.on('message', (f: number[]) => { f.forEach((x, j) => (facts[4 * g + j] = x)); res(); });
      w.on('error', rej);
    })));
    const s = pattern(n, 1, primes, facts);
    console.log(`${n}: ${s} lead ${s.indexOf('0') < 0 ? cfg.K : s.indexOf('0')} total ${[...s].filter((c) => c === '1').length} (${((performance.now() - t0) / 1000).toFixed(0)} s)`);
  }
} else {
  const { ps, n } = workerData as { ps: number[]; n: number };
  const t = checkpoints4(ps, n, n); // [0!, n!]
  parentPort!.postMessage(t.map((x) => x[1]));
}
