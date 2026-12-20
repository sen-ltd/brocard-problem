// node tools/sieve.mts <config> [workers]
// Phase A: checkpoint tables m! mod p (m ≤ min(N, (p−1)/2), every S-th value), cached in runs/ckpt/.
// Phase B: every n ≤ N in tasks of TASK; results stream to runs/<name>.parts.jsonl (resumable).
import { Worker } from 'node:worker_threads';
import { appendFileSync, existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { cpus } from 'node:os';
import { primesAfter } from '../src/brocard.ts';
import { CONFIGS, S, TASK } from './configs.ts';

const cfg = CONFIGS[process.argv[2]];
if (!cfg) throw new Error('config?');
const W = Number(process.argv[3] ?? 11);
const primes = primesAfter(cfg.primesAfter, cfg.K);
if (primes[cfg.K - 1] >= 2 ** 32) throw new Error('primes must be < 2^32');
console.log(`${cfg.name}: N = ${cfg.N}, primes ${primes[0]} … ${primes[cfg.K - 1]}, ${cfg.addends.length} addend(s), mode ${cfg.mode}, ${W} workers, ${cpus().length} cpus`);
const t0 = performance.now();
const el = () => ((performance.now() - t0) / 1000).toFixed(0);
mkdirSync('runs/ckpt', { recursive: true });

const workers: Worker[] = [];
for (let w = 0; w < W; w++) {
  const wk = new Worker(new URL('./sieve-worker.mts', import.meta.url), { workerData: { cfg, primes } });
  wk.on('error', (e) => { console.error('worker error', e); process.exit(1); });
  workers.push(wk);
}
// ---- phase A
const M = (p: number) => Math.min(cfg.N, (p - 1) / 2);
const tables: SharedArrayBuffer[] = new Array(cfg.K);
const file = (p: number) => `runs/ckpt/${cfg.name}-${p}-${S}.bin`;
const groupsTodo: number[] = [];
for (let g = 0; g < cfg.K; g += 4) {
  const ok = primes.slice(g, g + 4).every((p) => existsSync(file(p)));
  if (ok) for (let k = g; k < g + 4; k++) { const b = readFileSync(file(primes[k])); const sab = new SharedArrayBuffer(b.byteLength); new Uint8Array(sab).set(b); tables[k] = sab; }
  else groupsTodo.push(g);
}
console.log(`phase A: ${groupsTodo.length} groups of 4 primes to do`);
await new Promise<void>((resolve) => {
  if (!groupsTodo.length) return resolve();
  let pending = groupsTodo.length, wi = 0;
  const idle = [...workers];
  const send = () => { while (idle.length && groupsTodo.length) { const g = groupsTodo.shift()!; const ps = primes.slice(g, g + 4); idle.shift()!.postMessage({ type: 'ckpt', idx: g, ps, M: Math.max(...ps.map(M)) }); } };
  for (const wk of workers) wk.on('message', function h(m: any) {
    if (m.type !== 'ckpt') return;
    m.buf.forEach((ab: ArrayBuffer, j: number) => {
      const k = m.idx + j; writeFileSync(file(primes[k]), new Uint8Array(ab));
      const sab = new SharedArrayBuffer(ab.byteLength); new Uint8Array(sab).set(new Uint8Array(ab)); tables[k] = sab;
    });
    console.log(`  ckpt group ${m.idx / 4 + 1} done, ${el()} s`);
    idle.push(wk); wk.off('message', h); wk.on('message', h); send();
    if (--pending === 0) resolve();
  });
  void wi;
  send();
});
for (const wk of workers) { wk.removeAllListeners('message'); wk.postMessage({ type: 'tables', tables }); }
console.log(`phase A done, ${el()} s`);
// ---- phase B
const partsFile = `runs/${cfg.name}.parts.jsonl`;
const done = new Map<number, any>();
if (existsSync(partsFile)) for (const line of readFileSync(partsFile, 'utf8').split('\n')) if (line) { const r = JSON.parse(line); done.set(r.lo, r); }
const jobs: { lo: number; hi: number }[] = [];
for (let lo = 1; lo <= cfg.N; lo += TASK) if (!done.has(lo)) jobs.push({ lo, hi: Math.min(cfg.N + 1, lo + TASK) });
const total = jobs.length;
console.log(`phase B: ${total} tasks (${done.size} cached)`);
let finished = 0;
const tB = performance.now();
await new Promise<void>((resolve) => {
  if (!jobs.length) return resolve();
  let active = workers.length;
  for (const wk of workers) {
    const next = () => { const j = jobs.shift(); if (j) wk.postMessage({ type: 'chunk', ...j }); else { if (--active === 0) resolve(); } };
    wk.on('message', (r: any) => {
      delete r.type;
      appendFileSync(partsFile, JSON.stringify(r) + '\n');
      done.set(r.lo, r);
      finished++;
      if (finished % 25 === 0 || finished === total) {
        const e = (performance.now() - tB) / 1000;
        console.log(`  ${finished}/${total} tasks, ${el()} s, eta ${((e / finished) * (total - finished)).toFixed(0)} s`);
      }
      next();
    });
    next();
  }
});
for (const wk of workers) wk.terminate();
// ---- aggregate
const parts = [...done.values()].sort((a, b) => a.lo - b.lo);
const A = cfg.addends.length;
const depthHist = cfg.addends.map(() => new Array(cfg.K + 1).fill(0));
const deep: [number, number, number][] = [];
const passHist = new Array(cfg.K + 1).fill(0);
const many: [number, number, string][] = [];
let mulmods = 0, tests = 0, count = 0;
for (const r of parts) {
  r.depthHist.forEach((h: number[], i: number) => h.forEach((v, d) => (depthHist[i][d] += v)));
  deep.push(...r.deep);
  if (r.passHist) { r.passHist.forEach((v: number, c: number) => (passHist[c] += v)); many.push(...r.many); }
  mulmods += r.mulmods; tests += r.tests; count += r.hi - r.lo;
}
if (count !== cfg.N) throw new Error(`covered ${count} of ${cfg.N}`);
const out = {
  config: cfg, primes, S, covered: count, seconds: Number(el()), workers: W, mulmods, tests,
  depthHist: A === 1 ? depthHist[0] : depthHist,
  deep: deep.sort((a, b) => a[0] - b[0] || a[1] - b[1]),
  ...(cfg.mode === 'full' ? { passHist, many: many.sort((a, b) => a[0] - b[0]) } : {}),
};
writeFileSync(`runs/${cfg.name}.json`, JSON.stringify(out));
const all = deep.filter((d) => d[2] === cfg.K);
console.log(`done ${cfg.name}: ${el()} s, ${mulmods.toExponential(3)} mulmods, ${tests.toExponential(3)} tests; passed all ${cfg.K}:`, all.map(([n, a]) => `${n} (A=${cfg.addends[a]})`).join(', '));
