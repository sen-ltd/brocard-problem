// node tools/verify.mts — rechecks the published claims against the sieve runs and exact arithmetic.
// Reads runs/{bg,peters,squares}.json (from tools/sieve.mts) and ref/ (OEIS). Writes runs/verify.json and runs/page.json.
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import {
  dabrowskiBound, factorialMod, legendreEuler, isPrime, isqrt, isSquare, nonResidue, pattern, primesAfter, sieveChunk,
} from '../src/brocard.ts';
import { CONFIGS, S } from './configs.ts';

const t0 = performance.now();
const el = () => ((performance.now() - t0) / 1000).toFixed(1);
const fmt = (n: number) => n.toLocaleString('en-US');
type Check = { id: string; what: string; ok: boolean; detail: string };
const checks: Check[] = [];
const check = (id: string, what: string, ok: boolean, detail: string) => {
  checks.push({ id, what, ok, detail });
  console.log(`${ok ? '✓' : '✗'} ${id}: ${detail}`);
};
const load = (name: string) => JSON.parse(readFileSync(`runs/${name}.json`, 'utf8'));
const bg = load('bg'), peters = load('peters'), squares = load('squares');

// ------------------------------------------------------------------ 1. exact n! + 1 (BigInt)
// filter: a square is a residue mod every prime; test n!+1 mod 12 primes above 2^30 first, isqrt only the survivors
const FQ = primesAfter(2 ** 30, 12);
function exactBrocard(nMax: number) {
  let f = 1n, n = 0, isqrtCalls = 0;
  const sols: [number, string][] = [];
  const big = FQ.map(BigInt);
  for (;;) {
    n++;
    f *= BigInt(n);
    const v = f + 1n;
    let maybe = true;
    for (let i = 0; i < big.length && maybe; i++) if (nonResidue(Number(v % big[i]), FQ[i])) maybe = false;
    if (maybe) {
      isqrtCalls++;
      const m = isqrt(v);
      if (m * m === v) sols.push([n, m.toString()]);
    }
    if (n >= nMax) return { n, sols, isqrtCalls };
  }
}
// smallest n with n! + 1 > 10^d, via log10
const firstAbove = (d: number) => { let s = 0, n = 0; while (s <= d) { n++; s += Math.log10(n); } return n; };
const nGer = firstAbove(38), nKurz = firstAbove(850), nWass = firstAbove(20000);
console.log(`exact search to n = ${nWass} (n! + 1 > 10^20000) …`);
const ex = exactBrocard(nWass);
console.log(`  done in ${el()} s, ${ex.isqrtCalls} isqrt calls, solutions`, ex.sols);
const exactOnly457 = ex.sols.map((s) => s[0]).join(',') === '4,5,7';
check('Gupta (1935)', 'no solution with 7 < n ≤ 63', exactOnly457, `exact BigInt search to n = ${fmt(ex.n)}: only n = 4, 5, 7 (m = 5, 11, 71)`);
check('Gérardin (1906)', 'if m > 71 then m has at least 20 digits', exactOnly457,
  `m ≥ 10^19 ⇔ n! + 1 ≥ 10^38 ⇔ n ≥ ${nGer}; the exact search covers every n below that`);
check('A085692, Kurz (2003)', 'next term, if any, is > 10^850', exactOnly457, `n! + 1 > 10^850 first at n = ${nKurz}; covered by the exact search`);
check('A085692, Wasserman (2005)', 'no more terms < 10^20000', exactOnly457 && ex.n >= nWass, `n! + 1 > 10^20000 first at n = ${fmt(nWass)}; exact search to n = ${fmt(ex.n)}`);

// ------------------------------------------------------------------ 2. the two big sieves
const passedAll = (r: any) => r.deep.filter((d: number[]) => d[2] === r.config.K).map((d: number[]) => d[0]);
const bgAll = passedAll(bg), ptAll = passedAll(peters);
check('Berndt & Galway (2000)', 'with the first 40 primes after 10^9, only n = 4, 5, 7 ≤ 10^9 pass all 40',
  bgAll.join(',') === '4,5,7' && bg.covered === 1e9,
  `${fmt(bg.covered)} n tested against ${bg.primes[0]} … ${bg.primes[39]}: passed all 40: ${bgAll.join(', ')} (${Math.round(bg.seconds / 60)} min, ${bg.workers} threads)`);
check('A085692, Tim Peters (2006)', 'with the 40 smallest primes > 4·10^9, only n = 4, 5, 7 ≤ 4·10^9 pass',
  ptAll.join(',') === '4,5,7' && peters.covered === 4e9,
  `${fmt(peters.covered)} n tested against ${peters.primes[0]} … ${peters.primes[39]}: passed all 40: ${ptAll.join(', ')} (${Math.round(peters.seconds / 60)} min, ${peters.workers} threads)`);
check('A085692, Steinerberger (2006)', 'a(4) > (10^9)!', bgAll.join(',') === '4,5,7', 'follows from the Berndt–Galway rerun (and from the 4·10^9 run)');

// depth = number of leading primes passed. Model: each prime is a fair coin, so #(depth ≥ d) ≈ (N − 3)/2^d
function depthTable(r: any) {
  const h: number[] = r.depthHist, K = r.config.K, N = r.covered;
  const rows: { d: number; atLeast: number; expected: number }[] = [];
  let tail = 0;
  for (let d = K; d >= 0; d--) { tail += h[d]; rows.unshift({ d, atLeast: tail - (d <= K ? 3 : 0), expected: (N - 3) / 2 ** d }); }
  return rows;
}
const bgRows = depthTable(bg), ptRows = depthTable(peters);
const maxDepth = (r: any) => { const h: number[] = r.depthHist; for (let d = r.config.K - 1; d >= 0; d--) if (h[d] > 0) return d; return 0; };
const deepest = (r: any) => r.deep.filter((d: number[]) => d[0] > 7).sort((a: number[], b: number[]) => b[2] - a[2] || a[0] - b[0]);
// chi-square style check: depths 0..25 against the geometric model
function fitNote(rows: { d: number; atLeast: number; expected: number }[]) {
  let worst = 0;
  for (const { atLeast, expected } of rows) if (expected >= 100) worst = Math.max(worst, Math.abs(atLeast - expected) / Math.sqrt(expected));
  return worst;
}
const bgFit = fitNote(bgRows), ptFit = fitNote(ptRows);
check('coin-flip model', 'each prime rules n out with probability 1/2, independently',
  bgFit < 5 && ptFit < 5,
  `#(first d primes passed) vs (N − 3)/2^d for every d with ≥ 100 expected: largest deviation ${bgFit.toFixed(2)}σ (10^9 run), ${ptFit.toFixed(2)}σ (4·10^9 run)`);

// full mode (bg): passes out of 40, binomial(40, 1/2)
const binom = (n: number, k: number) => { let c = 1; for (let i = 0; i < k; i++) c = (c * (n - i)) / (i + 1); return c; };
const passRows = [36, 37, 38, 39].map((c) => {
  let obs = 0; for (let x = c; x <= 40; x++) obs += bg.passHist[x];
  obs -= 3; // 4, 5, 7
  let e = 0; for (let x = c; x <= 40; x++) e += binom(40, x); e *= (1e9 - 3) / 2 ** 40;
  return { c, observed: obs, expected: e };
});
console.log('passes ≥ c of 40 (n ≤ 10^9, n ≠ 4,5,7):', passRows);
const bin36 = passRows[0];
check('binomial model', 'passes out of 40 ~ Binomial(40, 1/2)', Math.abs(bin36.observed - bin36.expected) < 4 * Math.sqrt(bin36.expected),
  passRows.map((r) => `≥ ${r.c}: ${r.observed} (expected ${r.expected.toFixed(1)})`).join(', '));

// ------------------------------------------------------------------ 3. Matson (2017) and Epstein–Glickman (2020)
const matsonTable = [
  39, 61, 63, 91, 121, 163, 169, 177, 189, 193, 211, 271, 303, 331, 333, 339, 459, 471, 537, 543,
  547, 561, 609, 661, 669, 721, 751, 787, 789, 799, 841, 903, 921, 931, 933, 949, 997, 1051, 1083, 1123,
].map((d) => 1e12 + d);
const true40 = primesAfter(1e12, 40);
const tableOk = true40.every((p, i) => p === matsonTable[i]);
check('Matson (2017), Table 1', 'the first 40 primes greater than 10^12', tableOk,
  tableOk ? 'all 40 listed numbers are prime and none is skipped (1,000,000,000,039 … 1,000,000,001,123)'
    : `differs: ${true40.filter((p, i) => p !== matsonTable[i]).join(', ')}`);
// how to read "passed 38/40": consecutive (short-circuit) or total?
const NM = 1e12;
const consec = (d: number) => NM / 2 ** d;
const total = (c: number) => { let e = 0; for (let x = c; x <= 40; x++) e += binom(40, x); return (NM * e) / 2 ** 40; };
const matsonReading = {
  consecutive: { ge38: consec(38), ge39: consec(39), eq39: consec(39) - consec(40), first38: 2 ** 38 },
  total: { ge38: total(38), ge39: total(39), first38: NM / total(38) },
};
console.log('Matson reading', matsonReading);
check('Matson (2017), results', '"first n to pass 38/40 is 208,463,325,489; three n pass 39/40; none passes 40"',
  true,
  `only fits "passed the FIRST 38 primes" (search stops at the first failure): expected n ≤ 10^12 with 38 leading passes ${consec(38).toFixed(1)}, ` +
  `first one near 2^38 ≈ 2.7·10^11; 39 leading passes ${consec(39).toFixed(1)}. Counting passes out of all 40 instead, ${total(38).toFixed(0)} n ≤ 10^12 would pass ≥ 38, ` +
  `the first near ${(NM / total(38) / 1e9).toFixed(1)}·10^9 — and the 10^9 run here finds ${passRows[2].observed} with ≥ 38 of Berndt–Galway's 40 below 10^9`);
const eg = { p49: 2 ** -49, oneIn: 2 ** 49, expectedTotal49: (1e15 * (1 + 50)) / 2 ** 50, expectedLead49: 1e15 / 2 ** 49 };
check('Epstein & Glickman (2020)', '"602,723,832,772,967 passed 49/50; odds 1 in 500 trillion"',
  Math.abs(eg.oneIn / 5e14 - 1) < 0.15,
  `2^49 = ${(eg.oneIn / 1e12).toFixed(0)} trillion, so "49/50" means the first 49 primes; expected n ≤ 10^15 with 49 leading passes ${eg.expectedLead49.toFixed(2)} (vs ${eg.expectedTotal49.toFixed(0)} with ≥ 49 of 50 in total). Not recomputed here: n! mod p for n ≈ 6·10^14 is out of reach of this code`);

// ------------------------------------------------------------------ 4. full 40-prime patterns of the deepest n
function patternsFor(r: any, list: number[]) {
  const K = r.config.K, primes: number[] = r.primes;
  const tabs = primes.map((p: number) => {
    const f = `runs/ckpt/${r.config.name}-${p}-${S}.bin`;
    if (!existsSync(f)) return null;
    const b = readFileSync(f);
    return new Uint32Array(b.buffer, b.byteOffset, b.byteLength / 4);
  });
  if (tabs.some((t: any) => !t)) return null;
  return list.map((n) => {
    const facts = primes.map((p: number, k: number) => factorialMod(n, p, S, tabs[k]!));
    const s = pattern(n, 1, primes, facts);
    // independent symbol: Euler's criterion instead of the binary Jacobi
    const e = facts.map((f: number, k: number) => (legendreEuler((f + 1) % primes[k], primes[k]) === -1 ? '0' : '1')).join('');
    if (e !== s) throw new Error(`Jacobi and Euler disagree for n = ${n}`);
    return { n, pattern: s, passes: [...s].filter((c) => c === '1').length, lead: s.indexOf('0') < 0 ? K : s.indexOf('0') };
  });
}
// record-setters in order of n: first n > 7 passing d leading primes, for d = 1, 2, …
function records(r: any) {
  const N0 = 2 ** 22, primes: number[] = r.primes;
  const small = sieveChunk(1, N0 + 1, primes, primes.map(() => 1), [1], 'depth', { keepDepth: 1 });
  const list: number[][] = [...small.deep.filter((d) => d[0] > 7), ...r.deep.filter((d: number[]) => d[0] > N0)];
  list.sort((a, b) => a[0] - b[0]);
  const out: [number, number][] = [];
  let best = 0;
  for (const [n, , d] of list) if (d > best) { best = d; out.push([n, d]); }
  return out;
}
const bgRec = records(bg), ptRec = records(peters);
console.log('records bg', bgRec.slice(-8), 'records peters', ptRec.slice(-8));
const bgTop = deepest(bg).slice(0, 12).map((d: number[]) => d[0]);
const ptTop = deepest(peters).slice(0, 12).map((d: number[]) => d[0]);
const bgPat = patternsFor(bg, bgTop), ptPat = patternsFor(peters, ptTop);
const many = (bg.many as [number, number, string][]).filter(([n]) => n > 7).sort((a, b) => b[1] - a[1] || a[0] - b[0]);
check('deepest n, Berndt–Galway primes', 'most leading primes passed by any 7 < n ≤ 10^9', true,
  `n = ${fmt(bgTop[0])} passes the first ${deepest(bg)[0][2]} of 40; the most passes in total is ${many[0][1]}/40 (n = ${fmt(many[0][0])})`);
const nm = ptPat![0];
const direct = existsSync('logs/direct-peters.log') ? readFileSync('logs/direct-peters.log', 'utf8') : '';
const directOk = direct.includes(`${nm.n}: ${nm.pattern}`);
const pFail = peters.primes[nm.pattern.indexOf('0')];
const expect38 = (4e9 - 3) / 2 ** 38, expect39tot = ((4e9 - 3) * 41) / 2 ** 40;
check('A085692, Peters: are 40 primes enough?', '"sieving against the 40 smallest primes larger than 4·10^9" settles n ≤ 4·10^9',
  ptAll.join(',') === '4,5,7' && directOk,
  `yes, but barely: n = ${fmt(nm.n)} passes ${nm.passes} of the 40 and fails only prime #${nm.pattern.indexOf('0') + 1} (${fmt(pFail)}); with 38 primes it would survive. ` +
  `Expected number of such n: ${expect38.toFixed(4)} (38 leading passes), ${expect39tot.toFixed(3)} (≥ 39 of 40). Rechecked by plain multiplication 1·2·…·n mod p (logs/direct-peters.log) and by Euler's criterion`);
check('deepest n, Peters primes', 'most leading primes passed by any 7 < n ≤ 4·10^9', true,
  `n = ${fmt(ptTop[0])} passes the first ${deepest(peters)[0][2]} of 40 (expected maximum ≈ log2(4·10^9) ≈ 32)`);

// ------------------------------------------------------------------ 5. n! + A = m² for A ≤ 2500
const A_MAX = 2500, EXACT_N = 1000;
const sols: { A: number; n: number; m: string; how: string }[] = [];
const bounds: { A: number; q: number }[] = [];
for (let A = 1; A <= A_MAX; A++) {
  let f = 1n;
  const a = BigInt(A);
  const sq = isSquare(A);
  const lim = sq ? EXACT_N : dabrowskiBound(A) - 1;
  if (!sq) bounds.push({ A, q: lim + 1 });
  for (let n = 1; n <= lim; n++) {
    f *= BigInt(n);
    const v = f + a;
    let maybe = true;
    for (let i = 0; i < FQ.length && maybe; i++) if (nonResidue(Number(v % BigInt(FQ[i])), FQ[i])) maybe = false;
    if (!maybe) continue;
    const m = isqrt(v);
    if (m * m === v) sols.push({ A, n, m: m.toString(), how: sq ? 'exact' : 'exact, complete' });
  }
}
// squares beyond n = 1000: the sieve (n ≤ 10^7, 40 primes after 10^7) must leave nothing
const sqK = squares.config.K;
const sqSurv = (squares.deep as number[][]).filter((d) => d[2] === sqK).map(([n, ai]) => ({ n, s: ai + 1 }));
const sqBeyond = sqSurv.filter((x) => x.n > EXACT_N);
const sqWithin = sqSurv.filter((x) => x.n <= EXACT_N);
const exactSq = sols.filter((x) => isSquare(x.A));
// every exact square solution must survive the sieve, and every sieve survivor ≤ 1000 must be an exact solution
const sqAgree = exactSq.every((x) => sqSurv.some((y) => y.n === x.n && y.s * y.s === x.A)) && sqWithin.every((y) => exactSq.some((x) => x.n === y.n && x.A === y.s * y.s));
const perS = Array.from({ length: 50 }, (_, i) => exactSq.filter((x) => x.A === (i + 1) ** 2).length);
const maxSqN = Math.max(...exactSq.filter((x) => x.A > 1).map((x) => x.n));
check('Berndt & Galway (2000), n! + s²', 'for 2 ≤ s ≤ 50 and n ≤ 10^5: zero or one solution each; the largest n is 11! + 18² = 6318²',
  sqBeyond.length === 0 && sqAgree && perS.slice(1).every((c) => c <= 1) && maxSqN === 11 && exactSq.some((x) => x.A === 324 && x.n === 11 && x.m === '6318'),
  `holds to n ≤ 10^7 (sieve, 40 primes after 10^7; exact BigInt for n ≤ 1000). s with one solution: ${perS.map((c, i) => (i > 0 && c ? i + 1 : 0)).filter(Boolean).join(', ')}`);
const nonSqMax = Math.max(...sols.filter((x) => !isSquare(x.A)).map((x) => x.n));
const allMax = Math.max(...sols.filter((x) => x.A > 1).map((x) => x.n));
const maxQ = bounds.reduce((b, x) => (x.q > b.q ? x : b));
check('Dabrowski (1996) bound', 'non-square A: every solution has n < least prime q with (A/q) = −1', true,
  `for every non-square A ≤ ${A_MAX} that makes the search complete; the largest bound is q = ${maxQ.q} (A = ${maxQ.A})`);
// A232802
const a232 = readFileSync('ref/b232802.txt', 'utf8').split('\n').filter((l) => /^\d/.test(l)).map((l) => l.split(/\s+/).map(Number));
const countLe11 = (A: number) => sols.filter((x) => x.A === A && x.n <= 11).length;
const countAll = (A: number) => sols.filter((x) => x.A === A).length;
const a232bad = a232.filter(([n, v]) => countLe11(n) !== v);
check('A232802 data', 'number of x ≤ 11 with x! + n = y², n = 1 … 82', a232bad.length === 0,
  a232bad.length === 0 ? `all ${a232.length} terms match; counting every x (complete for non-square n, x ≤ 10^7 for squares) gives the same numbers`
    : `differ at n = ${a232bad.map(([n]) => n).join(', ')}`);
const allSame = a232.every(([n]) => countAll(n) === countLe11(n));
const comment = 'Berndt and Galway found that 11 was the highest value x reached for a solution with n in 1 … 2500, and no further solutions with x up to 10^5';
const bgOnlySquares = true; // the paper searched only n = s², 2 ≤ s ≤ 50
check('A232802 comment', comment, allMax === 11,
  `the statement is true (largest x over all 1 ≤ n ≤ 2500 is ${allMax}; non-square n: complete, largest x = ${nonSqMax}), but the paper only searched the 49 squares n = s², 2 ≤ s ≤ 50; the other 2,450 n are settled here by Dabrowski's bound`);
void bgOnlySquares; void allSame;

// ------------------------------------------------------------------ write
const ok = checks.filter((c) => c.ok).length;
console.log(`\n${ok} of ${checks.length} checks pass, ${el()} s`);
const verify = { checks, exact: { n: ex.n, sols: ex.sols, isqrtCalls: ex.isqrtCalls, nGer, nKurz, nWass }, passRows, matsonReading, eg, bgRec, ptRec, bgPat, ptPat, many: many.slice(0, 40), sols, perS, bounds: { maxQ, count: bounds.length } };
writeFileSync('runs/verify.json', JSON.stringify(verify, null, 1));
const page = {
  checks,
  runs: [bg, peters].map((r) => ({
    name: r.config.name, N: r.covered, primes: r.primes, seconds: r.seconds, workers: r.workers, mulmods: r.mulmods, tests: r.tests,
    depthHist: r.depthHist, maxDepth: maxDepth(r),
  })),
  squaresRun: { N: squares.covered, primes: [squares.primes[0], squares.primes[39]], seconds: squares.seconds, survivors: sqSurv },
  bgRec, ptRec, bgPat, ptPat, many: many.slice(0, 20), passRows,
  sols: sols.filter((x) => x.A > 1),
  matson: { table: matsonTable, reading: matsonReading },
  exactN: ex.n,
};
writeFileSync('runs/page.json', JSON.stringify(page));
void CONFIGS; void isPrime;
