# Continuous separation windows under bounded error

A pair can pass at both ends of an interval and coelute between them. Another pitfall is to subtract separate peak-time bounds. This implicitly puts two compounds in different solvent blends at once. The [core tests](evidence/core.json) include overlapping marginal time bands with a simultaneous worst resolution of 4.478.

## Model and implementation

The [linear solvent strength model](https://www.sciencedirect.com/science/article/pii/S0021967318302279) motivates interpolating log₁₀ k between two compositions. It is an approximation. For a chosen setting x the actual blend y is anywhere in [x−d,x+d], wholly inside calibration. Each compound's log value at y may move independently by ±e. These are bounds, with no probability attached.

Use retention time t = t₀(1+k), full baseline width 4t/√N for a Gaussian peak and Rs = 2|t₂−t₁|/(w₁+w₂). See IUPAC's [plate number](https://goldbook.iupac.org/terms/view/P04694) and [peak resolution](https://media.iupac.org/publications/analytical_compendium/Cha09sec2310.pdf). All peaks share one plate count. Equal-height traces illustrate location and width only. The cap applies to the latest possible apex, independent of the worst separation.

1. The latest time occurs at the lowest allowed B and upper log error. It is nonincreasing in x. One bisection finds the allowed time domain or proves it empty.
2. For a proposed order, move the later log value down by e and the earlier up by e. Call these a and b. The order can guarantee positive separation only where a > b, an interval. On it set g = ln(1+10ᵃ) − ln(1+10ᵇ). The worst fixed-blend resolution for this order is (√N/2) tanh(g/2). This follows by dividing time difference and sum by the earlier time.
3. Let p and q be the nonnegative rates of decrease of a and b. The derivative of g has the sign of q(1+10⁻ᵃ) − p(1+10⁻ᵇ). The derivative of that expression is ln(10) pq (10⁻ᵃ − 10⁻ᵇ) ≤ 0. Thus the signed gap has at most one interior maximum unless constant. Its minimum over an ordered interval occurs at an end. Bisect to locate the peak and both level crossings.
4. Shrink each positive interval by d on **each side** before combining the two orders. Intersect across all pairs and the time domain. Repeating the feasibility query with 46 bisections on Rs finds a maximum of the lower envelope even with disjoint windows. The returned representative is a midpoint of a widest surviving interval. Multiple maxima may exist.
5. Independently evaluate the point with both blend extremes. If the worst order reverses, use an intervening crossing or smaller log shifts to exhibit coelution. The witness records actual B and an offset added to the first member of the reported pair and subtracted from the second. Other log shifts are zero. The latest possible apex shown alongside can require a different error combination.

The CLI and editor share engine.mjs and parse.mjs. There are O(n²) pair models. With m pairs, intersecting growing interval lists costs up to O(m²) per level plus root searches. The plot samples the curves and includes window edges, midpoints and the best point. Display pixels never determine feasibility. Extreme changes in retention can compress the simulated trace. Bounds use binary64, 55 root iterations, log-gap tolerance 1e−14, cap relative slack 2e−14 at endpoints and interval contact tolerance 1e−12 percentage points. An isolated maximum within log tolerance is treated as contact. Near-flat, nearly tangent or sub-tolerance cases are numerically ill-conditioned. This is not an exact arithmetic certificate.

## What the data can support

[Isocratic Retention Database](https://www.retentionprediction.org/hplc/database/), IDs 35 and 126, has six common compositions from 10 through 60% B. These are separate retention observations under the source conditions. For each interior composition, leave its values out and predict them from the two neighbouring values. Use the same illustrative N = 10000, t₀ = 1 min, zero error allowances and Rs target 1.5 in both columns.

| B (%) | Interpolated Rs | Rs implied by held-out log k |
|---:|---:|---:|
| 20 | 0.342 | 1.379 |
| 30 | 2.196 | 2.541 |
| 40 | 2.364 | 2.298 |
| 50 | 0.853 | 1.899 |

The 50% classification changes. Mean absolute error over eight log predictions is 0.06071, maximum 0.09228. Even using each pair's larger absolute residual as an error radius after the fact gives a zero lower bound in all four tests. A wide independent box can be very conservative. This retrospective choice cannot calibrate future errors. The four overlapping trials are a counterexample to relying on interpolation alone. Neither column is an experimentally measured resolution. No mixture was run or instrument validated. [Detailed results](evidence/holdout.json).

The source CSV checksum and attribution accompany the [extract](data/retention.json). RetentionPrediction.org, Paul Boswell and colleagues, [CC BY-NC-SA 3.0 US](https://creativecommons.org/licenses/by-nc-sa/3.0/us/). The two rows were aligned on common concentrations, converted to percent and used to derive the holdout table and record, shared on the same terms. To verify a matching downloaded CSV, run `python3 tests/source.py < isocratic_database.csv`. Runtime and Pages use no database records.

## Independent checks and comparisons

- [Reference](evidence/oracle.json), Python 3.12.14, seed 576024. The second solver isolates stationary points of the exponential difference directly and searches for the optimum in composition space between order changes. 300 generated and 17 constructed cases. 164 feasible with 293 windows, 91 missed the target, 62 failed time. Maximum endpoint deviation 3.27×10⁻¹³ percentage points and maximum Rs deviation 1.13×10⁻¹⁰, below the preselected 2×10⁻⁶ tolerance. The checker also reconstructed witness times and widths. Six altered reports failed both checks.
- [Panel](evidence/bench.json), seed 917664. 160 generated charts with 3–7 peaks and the same composition, time and error budgets across methods. Both grids also receive exact time endpoints. Each screen uses the same point evaluator. 103 charts have at least one window. The one-point grid missed 2 of 184 windows but never missed every window on one chart. The 0.1-point grid missed none. The largest losses in best Rs were 0.6322 and 0.0847 respectively. In a separate designed case the coarse grid missed the only window, 56.45119–56.51703. Neither grid locates boundaries.
- On Linux x64, AMD EPYC 9V74, Node 24.22.3 the continuous solver took 780 ms total on that panel versus 84 ms and 675 ms for the grids. These single passes include checks in the screens and use different amounts of computation. No speed advantage is claimed. Stress used 32 parallel lines, one warm-up and 16 timed solves. Nearest-rank p95 was 85.12 ms and peak RSS through stress 59.40 MiB, within 1000 ms and 300 MiB. This does not bound all inputs.
- [Product checks](evidence/browser.txt). Chromium at 1280, 390 and 320 CSS pixels, four axe scans each, seven strict JSON replays and two CSV comparisons per width. Browser emulation does not test physical mobile devices or screen readers. The editor does not upload input. Playwright and playwright-core are Apache-2.0, axe-core MPL-2.0, optional macOS fsevents MIT, all development only. Chromium comes from the host.
- Review exposed false negatives at exact score and time equality, and a reversed singleton interval accepted by a tolerant report comparison. The suite retains all three regressions. CLI verification now checks the full parsed report exactly. Browser import deliberately recomputes from input only. Rebuild with the commands in README.
