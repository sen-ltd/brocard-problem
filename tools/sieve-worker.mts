import { parentPort, workerData } from 'node:worker_threads';
import { checkpoints4, factorialMod, sieveChunk, type ChunkStats } from '../src/brocard.ts';
import { C, S } from './configs.ts';

const { cfg, primes } = workerData as { cfg: any; primes: number[] };
let tables: Uint32Array[] | null = null;

parentPort!.on('message', (msg: any) => {
  if (msg.type === 'ckpt') {
    // phase A: checkpoint tables for 4 primes
    const t = checkpoints4(msg.ps, S, msg.M);
    parentPort!.postMessage({ type: 'ckpt', idx: msg.idx, buf: t.map((x) => x.buffer) }, t.map((x) => x.buffer as ArrayBuffer));
    return;
  }
  if (msg.type === 'tables') { tables = msg.tables.map((b: SharedArrayBuffer) => new Uint32Array(b)); return; }
  // phase B: [lo, hi) in sub-chunks of C
  const { lo, hi } = msg;
  const agg: ChunkStats = { lo, hi, depthHist: cfg.addends.map(() => new Array(cfg.K + 1).fill(0)), deep: [], mulmods: 0, tests: 0 };
  if (cfg.mode === 'full') { agg.passHist = new Array(cfg.K + 1).fill(0); agg.many = []; }
  for (let a = lo; a < hi; a += C) {
    const b = Math.min(hi, a + C);
    const starts = primes.map((p, k) => factorialMod(a - 1, p, S, tables![k]));
    const r = sieveChunk(a, b, primes, starts, cfg.addends, cfg.mode, cfg);
    r.depthHist.forEach((h, i) => h.forEach((v, d) => (agg.depthHist[i][d] += v)));
    agg.deep.push(...r.deep);
    if (r.passHist) { r.passHist.forEach((v, c) => (agg.passHist![c] += v)); agg.many!.push(...r.many!); }
    agg.mulmods += r.mulmods; agg.tests += r.tests;
  }
  parentPort!.postMessage({ type: 'chunk', ...agg });
});
