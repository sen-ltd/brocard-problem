import './style.css';
import data from '../runs/page.json';
import type { Job, Result } from './worker.ts';

type Check = { id: string; what: string; ok: boolean; detail: string };
type Run = { name: string; N: number; primes: number[]; seconds: number; workers: number; mulmods: number; tests: number; depthHist: number[]; maxDepth: number };
const checks = data.checks as Check[];
const runs = data.runs as Run[];
const $ = <T extends HTMLElement>(id: string) => document.getElementById(id) as T;
const fmt = (n: number) => n.toLocaleString('en-US');
const COLORS = ['#338ced', '#e76624']; // categorical slots 1, 2 (dark)
const LABEL = ['10⁹ run · Berndt–Galway primes', '4·10⁹ run · Peters primes'];
const pat = (s: string) => [...s].map((c) => (c === '1' ? '<span class="y">█</span>' : '<span class="n">·</span>')).join('');

// ---------------------------------------------------------------- lede
{
  const ok = checks.filter((c) => c.ok).length;
  const [bg, pt] = runs;
  $('lede').innerHTML =
    `Here every n ≤ <b>${fmt(bg.N)}</b> was tested against Berndt–Galway's primes (${Math.round(bg.seconds / 60)} min) and every n ≤ <b>${fmt(pt.N)}</b> against Peters' ` +
    `(${Math.round(pt.seconds / 60)} min, ${pt.workers} threads of a shared Mac). In both runs only <b>4, 5, 7</b> pass all 40. ` +
    `The deepest other n pass the first <b>${bg.maxDepth}</b> and <b>${pt.maxDepth}</b> primes. ${ok} of ${checks.length} published claims check out.`;
  $('checks').innerHTML = checks
    .map((c) => `<div class="claim">${c.ok ? '<span class="ok">✓</span>' : '<span class="ng">✗</span>'} <b>${c.id}</b> <span class="src">${c.what}</span><div class="res">${c.detail}</div></div>`)
    .join('');
}

// ---------------------------------------------------------------- side tables
{
  const sols = data.sols as { A: number; n: number; m: string; how: string }[];
  let h = '<tr><th class="r">A</th><th class="r">n</th><th class="r">m</th><th>A square?</th></tr>';
  for (const s of sols) {
    const r = Math.sqrt(s.A);
    h += `<tr class="${s.n === 11 ? 'hit' : ''}"><td class="num">${fmt(s.A)}</td><td class="num">${s.n}</td><td class="num">${BigInt(s.m).toLocaleString('en-US')}</td><td>${Number.isInteger(r) ? `${r}²` : '<span class="dim">no</span>'}</td></tr>`;
  }
  $('sols').innerHTML = h;
  $('solsNote').innerHTML =
    `${sols.length} solutions; the largest n is 11 (11! + 18² = 6318²). Non-square A: complete, since n must be below the least prime q with (A/q) = −1 (Dabrowski). ` +
    `Square A = s²: exact for n ≤ 1000, and no survivor of 40 primes for n ≤ ${fmt(data.squaresRun.N)}.`;
  const rec = data.ptRec as [number, number][];
  h = '<tr><th>d</th><th class="r">first n &gt; 7 passing the first d primes</th><th class="r">n / 2^d</th></tr>';
  for (const [n, d] of rec) h += `<tr><td>${d}</td><td class="num">${fmt(n)}</td><td class="num">${(n / 2 ** d).toFixed(2)}</td></tr>`;
  $('rec').innerHTML = h;
  type P = { n: number; pattern: string; passes: number; lead: number };
  const rows: [string, P][] = [];
  for (const p of (data.ptPat ?? []) as P[]) rows.push(['4·10⁹', p]);
  for (const p of (data.bgPat ?? []) as P[]) rows.push(['10⁹', p]);
  rows.sort((a, b) => b[1].lead - a[1].lead || a[1].n - b[1].n);
  h = '<tr><th>run</th><th class="r">n</th><th class="r">lead</th><th class="r">total</th><th>pattern over the 40 primes</th></tr>';
  for (const [r, p] of rows.slice(0, 14)) h += `<tr><td>${r}</td><td class="num">${fmt(p.n)}</td><td class="num">${p.lead}</td><td class="num">${p.passes}</td><td class="pat">${pat(p.pattern)}</td></tr>`;
  $('deep').innerHTML = h;
}

// ---------------------------------------------------------------- chart: #(depth ≥ d) on a log scale, with (N − 3)/2^d
const cv = $<HTMLCanvasElement>('chart');
const series = runs.map((r) => {
  const pts: { d: number; v: number; e: number }[] = [];
  let tail = 0;
  for (let d = r.depthHist.length - 1; d >= 0; d--) { tail += r.depthHist[d]; pts.unshift({ d, v: tail - 3, e: (r.N - 3) / 2 ** d }); }
  return pts;
});
const W = cv.width, H = cv.height, L = 78, R = 40, T = 18, B = 76;
const X = (d: number) => L + (d / 40) * (W - L - R);
const YMAX = 32, Y = (v: number) => T + (1 - Math.log2(v) / YMAX) * (H - T - B);
function draw(hi: { s: number; d: number } | null) {
  const g = cv.getContext('2d')!;
  g.clearRect(0, 0, W, H);
  g.font = '22px ui-monospace, Menlo, monospace';
  g.strokeStyle = '#34373e'; g.lineWidth = 1; g.fillStyle = '#9c9fa6';
  for (let e = 0; e <= YMAX; e += 4) {
    g.beginPath(); g.moveTo(L, Y(2 ** e)); g.lineTo(W - R, Y(2 ** e)); g.stroke();
    g.textAlign = 'right'; g.fillText(e === 0 ? '1' : `2^${e}`, L - 10, Y(2 ** e) + 7);
  }
  g.textAlign = 'center';
  for (let d = 0; d <= 40; d += 5) g.fillText(String(d), X(d), H - B + 28);
  g.fillText('d = number of leading primes passed', (L + W - R) / 2, H - 8);
  // the near miss
  const nm = series[1][38];
  if (nm && nm.v > 0) { g.textAlign = 'right'; g.fillStyle = '#ecebe7'; g.font = '20px ui-sans-serif, system-ui, sans-serif'; g.fillText('n = 1,819,128,840 passes 38 in a row ↓', X(38) + 10, Y(2 ** 6)); g.font = '22px ui-monospace, Menlo, monospace'; }
  series.forEach((pts, s) => {
    // expected: thin dashed
    g.setLineDash([8, 6]); g.strokeStyle = COLORS[s]; g.globalAlpha = 0.55; g.lineWidth = 2;
    g.beginPath();
    pts.forEach((p, i) => { const y = Y(Math.max(p.e, 2 ** -0.2)); if (p.e < 0.5) return; i ? g.lineTo(X(p.d), y) : g.moveTo(X(p.d), y); });
    g.stroke(); g.setLineDash([]); g.globalAlpha = 1;
    // observed: dots with a surface ring
    for (const p of pts) {
      if (p.v <= 0) continue;
      const on = hi && hi.s === s && hi.d === p.d;
      g.beginPath(); g.arc(X(p.d), Y(p.v), on ? 8 : 5.5, 0, 7);
      g.fillStyle = COLORS[s]; g.fill(); g.lineWidth = 2; g.strokeStyle = '#1d1f23'; g.stroke();
    }
    // direct labels along the lines: 10⁹ below its line, 4·10⁹ above
    const at = pts[12];
    g.fillStyle = '#ecebe7'; g.textAlign = s === 0 ? 'right' : 'left'; g.font = '21px ui-sans-serif, system-ui, sans-serif';
    g.fillText(s === 0 ? '10⁹ run' : '4·10⁹ run', X(at.d) + (s === 0 ? -16 : 16), Y(at.v) + (s === 0 ? 34 : -22));
    g.font = '22px ui-monospace, Menlo, monospace';
  });
}
draw(null);
$('legend').innerHTML =
  LABEL.map((l, i) => `<span><i style="background:${COLORS[i]}"></i>${l}</span>`).join('') +
  '<span><i class="dash"></i>expected (N − 3) / 2^d</span>';
$('chartNote').textContent =
  'Each dot counts the n (other than 4, 5, 7) whose n! + 1 is a residue for the first d primes. If each prime were an independent fair coin, the count would be (N − 3)/2^d — the dashed lines. The dots stay on them until the counts get down to single digits.';
cv.addEventListener('mousemove', (e) => {
  const rect = cv.getBoundingClientRect();
  const mx = ((e.clientX - rect.left) / rect.width) * W, my = ((e.clientY - rect.top) / rect.height) * H;
  let best: { s: number; d: number; dist: number } | null = null;
  series.forEach((pts, s) => pts.forEach((p) => {
    if (p.v <= 0) return;
    const dist = Math.hypot(X(p.d) - mx, Y(p.v) - my);
    if (dist < 30 && (!best || dist < best.dist)) best = { s, d: p.d, dist };
  }));
  const tip = $('tip');
  if (!best) { tip.hidden = true; draw(null); return; }
  const b = best as { s: number; d: number };
  const p = series[b.s][b.d];
  draw(b);
  tip.hidden = false;
  tip.innerHTML = `${LABEL[b.s]}<br>first ${p.d} primes passed: <b>${fmt(p.v)}</b> n<br>expected ${p.e >= 10 ? fmt(Math.round(p.e)) : p.e.toFixed(2)}`;
  tip.style.left = `${Math.min(e.clientX - rect.left + 14, rect.width - 270)}px`;
  tip.style.top = `${e.clientY - rect.top + 14}px`;
});
cv.addEventListener('mouseleave', () => { $('tip').hidden = true; draw(null); });
{
  let h = '<tr><th>d</th><th class="r">10⁹ run</th><th class="r">expected</th><th class="r">4·10⁹ run</th><th class="r">expected</th></tr>';
  for (let d = 0; d <= 40; d++) {
    const a = series[0][d], b = series[1][d];
    const e = (x: number) => (x >= 10 ? fmt(Math.round(x)) : x.toFixed(3));
    h += `<tr><td>${d}</td><td class="num">${fmt(a.v)}</td><td class="num">${e(a.e)}</td><td class="num">${fmt(b.v)}</td><td class="num">${e(b.e)}</td></tr>`;
  }
  $('depthTable').innerHTML = h;
}

// ---------------------------------------------------------------- tester
let worker: Worker | null = null;
const chips: [number, string][] = [[4, ''], [5, ''], [7, ''], [8, ''], [11, ''], [12345, ''], [1000000, '']];
for (const [n] of chips) {
  const b = document.createElement('button');
  b.textContent = fmt(n);
  b.onclick = () => test(n);
  $('chips').appendChild(b);
}
const LIMIT = 5_000_000;
function test(n?: number) {
  const inp = $<HTMLInputElement>('num');
  if (n !== undefined) inp.value = String(n);
  const v = Number(inp.value.replace(/[,_\s]/g, ''));
  if (!Number.isInteger(v) || v < 1 || v > LIMIT) { inp.classList.add('bad'); $('out').innerHTML = `<p class="dim">Enter an integer 1 ≤ n ≤ ${fmt(LIMIT)}.</p>`; return; }
  inp.classList.remove('bad');
  const set = $<HTMLSelectElement>('set').value as Job['set'];
  history.replaceState(null, '', `#${v}${set === 'next' ? '' : `,${set}`}`);
  $('out').innerHTML = '<p class="dim">computing n! mod p for 40 primes…</p>';
  worker?.terminate();
  worker = new Worker(new URL('./worker.ts', import.meta.url), { type: 'module' });
  worker.onmessage = (e: MessageEvent<Result>) => show(e.data);
  worker.postMessage({ n: v, set } satisfies Job);
}
function show(r: Result) {
  const lead = r.pattern.indexOf('0') < 0 ? 40 : r.pattern.indexOf('0');
  const passes = [...r.pattern].filter((c) => c === '1').length;
  const cells = [...r.pattern].map((c, k) => {
    const cls = k < lead ? 'y' : c === '1' ? 'y' : 'n';
    return `<span class="${cls}" title="p = ${fmt(r.primes[k])}: n! + 1 is ${c === '1' ? 'a residue' : 'a non-residue'}">${k + 1}</span>`;
  }).join('');
  const verdict = lead === 40
    ? `<b class="ok">passes all 40</b> — ${r.exact === true ? `and ${r.n}! + 1 really is a square` : r.exact === false ? 'but exact arithmetic says it is not a square' : 'a candidate'}`
    : `<b class="ng">ruled out</b> by prime #${lead + 1} (${fmt(r.primes[lead])}): n! + 1 is not a square mod p`;
  $('out').innerHTML =
    `<p>n = <b>${fmt(r.n)}</b> · ${verdict}</p><div class="cells">${cells}</div>` +
    `<div class="stats"><div><span class="k">leading passes</span><b>${lead}</b></div><div><span class="k">passes of 40</span><b>${passes}</b></div>` +
    `<div><span class="k">primes</span><b>${fmt(r.primes[0])}…</b></div><div><span class="k">time</span><b>${(r.ms / 1000).toFixed(2)} s</b></div></div>` +
    `<p class="small dim">Blue = n! + 1 is a quadratic residue mod that prime (consistent with a square), orange = non-residue (impossible). A search stops at the first orange cell.</p>`;
}
$('go').onclick = () => test();
$('num').addEventListener('keydown', (e) => { if (e.key === 'Enter') test(); });
{
  const [h, s] = location.hash.slice(1).split(',');
  if (s === 'bg' || s === 'peters') $<HTMLSelectElement>('set').value = s;
  test(h && /^\d+$/.test(h) ? Number(h) : undefined);
}
