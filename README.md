# brocard-problem

4! + 1 = 5², 5! + 1 = 11², 7! + 1 = 71². Brocard asked in 1876 (and Ramanujan again in 1913) whether

  **n! + 1 = m²**

has any other solutions. Nobody knows. Computer searches have found none up to 10^15 (Epstein & Glickman, 2020).

This repository is a quadratic-residue sieve in plain TypeScript (no BigInt in the hot loops, no native code). It reruns two published searches **with the same 40 primes**: Berndt & Galway's n ≤ 10^9 (2000) and Tim Peters' n ≤ 4·10^9 (2006, in OEIS A085692). It also rechecks the other published claims about the problem and about its variant n! + A = m².

Demo: https://sen.ltd/portfolio/brocard-problem/

![screenshot](assets/screenshot.png)

## Results

- **Berndt & Galway (2000) rerun:** every n ≤ 10^9 against the first 40 primes after 10^9 (1,000,000,007 … 1,000,000,801). Only **n = 4, 5, 7** pass all 40. The run took 31 min on 4 worker threads of a shared Mac: 3.2·10^10 modular multiplications and 1.0·10^10 residue tests.
- **Tim Peters (2006, A085692) rerun:** every n ≤ 4·10^9 against the 40 smallest primes above 4·10^9 (4,000,000,007 … 4,000,000,861). Again only **4, 5, 7**. 37 min on 7 threads.
- **Peters' 40 primes were only just enough.** **n = 1,819,128,840 passes 39 of the 40**. It passes the first 38 in a row and fails only #39 (4,000,000,831). With 38 primes it would have survived. Below 4·10^9 the expected number of n with 38 leading passes is 0.0146, and with ≥ 39 of 40 in total 0.149. So this n is a roughly 1-in-70 event. It was rechecked by plain multiplication 1·2·…·n mod p for all 40 primes (no tables, no Wilson; `logs/direct-peters.log`) and with Euler's criterion in place of the Jacobi symbol. The next deepest is n = 922,720,286: 35 in a row, then 5 failures.
- With Berndt–Galway's primes the deepest n ≤ 10^9 is 263,625,955 (28 in a row). Counting every prime, 102 n pass ≥ 36 of 40 (expected 92.9 for Binomial(40, ½)) and 13 pass 37 (expected 9.7), the first being 24,806,658. None passes 38 (expected 0.7).
- **The primes behave like independent fair coins.** For every d with ≥ 100 expected, the number of n passing the first d primes is within 2.3σ of (N − 3)/2^d.
- **Matson (2017)** reports "the first n to pass 38/40 is 208,463,325,489" and "three n pass 39/40" below 10^12. That only fits "passed the first 38", a search that stops at the first failure: 10^12/2^38 = 3.6 such n are expected, and the first should appear near 2^38 ≈ 2.7·10^11. Counting passes over all 40 primes instead, about 747 n ≤ 10^12 would pass ≥ 38, the first near 1.3·10^9. Matson's table of the first 40 primes after 10^12 is correct.
- **Epstein & Glickman (2020)** quote "1 in 500 trillion" for their 49/50 n. That is 2^49 ≈ 563 trillion, so it is the same reading: the first 49 primes passed. Their n ≈ 6·10^14 is out of reach here.
- **Exact BigInt search:** n! + 1 for every n ≤ 5,983, where n! + 1 first exceeds 10^20000. Only 4, 5, 7. That covers Gupta (1935, n ≤ 63), Gérardin (1906, "m has ≥ 20 digits", i.e. n ≥ 34), Kurz (2003, > 10^850) and Wasserman (2005, < 10^20000).
- **n! + A = m², 2 ≤ A ≤ 2500:** 286 solutions, with largest n = **11 (11! + 18² = 6318²)**. Non-square A is complete by Dabrowski's bound; the largest bound needed is q = 31 (A = 399), and the largest n for non-square A is 8. For the 49 squares A = s², 2 ≤ s ≤ 50, there is no new solution up to n ≤ 10^7, 100× Berndt–Galway's 10^5. Each s has zero or one solution, as they found.
- **OEIS A232802** (solutions with x ≤ 11, n = 1 … 82): all 82 terms match. Counting every x gives the same numbers. Its comment says Berndt and Galway found 11 to be the largest x "for n in 1 … 2500". That is true, but the paper only searched the 49 squares. The other 2,450 n are settled here by Dabrowski's bound.

**19 of 19 checks pass** (`runs/verify.json`). Nothing published turned out wrong. The finds are the 39-of-40 near miss and the reading of "38/40".

| | claim | result |
|---|---|---|
| ✓ | Berndt & Galway: n ≤ 10^9, 40 primes after 10^9 | only 4, 5, 7 |
| ✓ | Peters (A085692): n ≤ 4·10^9, 40 primes after 4·10^9 | only 4, 5, 7, but 1,819,128,840 passes 39 |
| ✓ | Steinerberger (A085692): a(4) > (10^9)! | follows |
| ✓ | Gupta, Gérardin, Kurz, Wasserman | exact search to n = 5,983 |
| ✓ | Matson: Table 1, the first 40 primes after 10^12 | all prime, none skipped |
| ✓ | Matson: "38/40", "39/40" | consistent only with leading passes |
| ✓ | Epstein & Glickman: "49/50, 1 in 500 trillion" | = 2^49, leading passes |
| ✓ | Berndt & Galway: n! + s², s ≤ 50, largest n = 11 | holds to n ≤ 10^7 |
| ✓ | A232802: 82 terms | all match |
| ✓ | A232802 comment: x ≤ 11 for n ≤ 2500 | true; the paper searched only squares |
| ✓ | coin-flip and binomial models | within 2.3σ |

Record depth with Peters' primes, in order of n (first n > 7 that passes the first d primes): 8 (2), 10 (3), 17 (4), 65 (6), 310 (7), 559 (8), 1,034 (10), 1,143 (11), 4,888 (13), 32,734 (16), 148,000 (22), 6,739,110 (29), 922,720,286 (35), 1,819,128,840 (38).


## How it works

### 1. The test

If n! + 1 = m² and p > n is prime, then n! + 1 is a square mod p: the Legendre symbol ((n! + 1)/p) is 1 (or 0). For a "random" residue that happens half the time. So each prime above N rules out about half of the n ≤ N, and K primes leave about N/2^K. Berndt and Galway used the first 40 primes after 10^9. The primes must exceed n, because for p ≤ n, n! ≡ 0 and n! + 1 ≡ 1 is always a square.

### 2. n! mod p for every n, with 32-bit primes

For each prime the sieve walks f ← f·n mod p for n = 1, 2, 3, …. With p < 2^32 the product has 64 bits, so `mulmod` takes the low 32 bits exactly from `Math.imul` and the high part from the double product, then corrects by ±p. One chain is latency-bound (~26 ns per step on this machine under load), so four primes are walked in the same loop and their chains overlap (~12 ns per step each).

The quadratic-residue test is a binary Jacobi symbol in 32-bit integer operations, with the sign kept in one bit (`nonResidue`). It is still the expensive part: about 0.5 µs, against ~12 ns per multiplication.

### 3. Wilson's theorem halves the precomputation

The work is split into tasks of 2^20 n, and each task needs (lo − 1)! mod p to start. A first pass stores m! mod p for every 4,096th m, but only up to m = (p − 1)/2. Wilson's theorem, (p − 1)! ≡ −1, gives

  n! · (p − 1 − n)! ≡ (−1)^(n+1)  (mod p),

so n! for n > p/2 is one modular inverse away from a small factorial. With p just above N, that halves the first pass.

### 4. Short-circuit vs counting every prime

Berndt–Galway, Matson and Epstein–Glickman stop at the first prime that rules n out, and this sieve does too (the `depth` mode). The depth of n is the number of leading primes it passes. The sieve also stops walking a sub-chunk of 65,536 n once all of them are ruled out, so on average a sub-chunk only walks about 17 of the 40 primes.

The 10^9 run uses `full` mode instead. Every n is tested until it has failed 5 primes, so the total number of passes out of 40 is known for every n that passes at least 36. That separates two ways to read a claim like "passed 38/40", and only one of them fits the published numbers (see below).

### 5. n! + A = m²

If A is not a square, there is a prime q with (A/q) = −1. For n ≥ q, n! ≡ 0 (mod q), so n! + A ≡ A is not a square mod q. Hence every solution has n < q (Dabrowski, 1996), and an exact BigInt search below q is complete. If A = s² is a square there is no such bound. For those A the sieve runs with all 50 addends s² at once, n ≤ 10^7, and exact BigInt arithmetic for n ≤ 1000.

## Run it

```sh
npm install
npm test                        # 10 tests
npm run dev                     # the demo
node tools/sieve.mts squares 2  # n! + s², s ≤ 50, n ≤ 10^7 (8 min on 2 threads)
node tools/sieve.mts bg 4       # n ≤ 10^9, Berndt–Galway primes, full mode
node tools/sieve.mts peters 7   # n ≤ 4·10^9, Peters primes
node tools/verify.mts           # the checks; writes runs/verify.json and runs/page.json
```

The sieve caches the checkpoint tables in `runs/ckpt/` (not in git, about 80 MB for the 4·10^9 run) and streams task results to `runs/<name>.parts.jsonl`, so an interrupted run resumes. Logs of the runs used here are in `logs/`.

## Files

- `src/brocard.ts` — `mulmod`, `nonResidue` (Jacobi), Wilson-reflected `factorialMod`, the chunk sieve, exact BigInt search, Dabrowski's bound
- `tools/sieve.mts`, `tools/sieve-worker.mts`, `tools/configs.ts` — the parallel runs
- `tools/verify.mts` — the published claims, rechecked
- `ref/` — OEIS entries A085692, A146968, A216071, A232802 (CC BY-SA 4.0, oeis.org)
- `runs/` — results: `bg.json`, `peters.json`, `squares.json`, `verify.json`

## References

- B. C. Berndt, W. F. Galway, On the Brocard–Ramanujan Diophantine equation n! + 1 = m², *Ramanujan J.* 4 (2000), 41–42.
- R. D. Matson, Brocard's problem 4th solution search utilizing quadratic residues, *Unsolved Problems in Number Theory, Logic and Cryptography* (2017).
- A. Epstein, J. Glickman, [github.com/jhg023/brocard](https://github.com/jhg023/brocard) (2020).
- A. Dabrowski, On the Diophantine equation x! + A = y², *Nieuw Arch. Wisk.* 14 (1996), 321–324.
- OEIS [A085692](https://oeis.org/A085692), [A146968](https://oeis.org/A146968), [A216071](https://oeis.org/A216071), [A232802](https://oeis.org/A232802).

## License

MIT © 2026 SEN LLC

<!-- sen-publish:links -->
## Links

- 🌐 Demo: https://sen.ltd/portfolio/brocard-problem/
- 📝 記事: https://qiita.com/sen-ltd/items/adf29166ac41a6287dd4
<!-- /sen-publish:links -->
