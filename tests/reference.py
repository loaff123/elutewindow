"""Independent interval and direct-optimisation checks for node cli.mjs --batch."""
from collections import Counter
from copy import deepcopy
from itertools import combinations, pairwise
import json
import math
from pathlib import Path
import random
import subprocess

SEED = 576024
TOL = 2e-6
ROUND = 1e-11


def level(p, chart, x):
    return p['a'] + (p['b'] - p['a']) * (x - chart['lo']) / (chart['hi'] - chart['lo'])


def time_domain(c):
    if c['cap'] <= c['dead']:
        return None
    limit = math.log10((c['cap'] - c['dead']) / c['dead']) - c['error']
    left, right = c['lo'], c['hi'] - c['drift']
    for p in c['peaks']:
        if p['b'] > limit + ROUND:
            return None
        if p['a'] > limit and p['a'] != p['b']:
            fraction = (p['a'] - limit) / (p['a'] - p['b'])
            left = max(left, c['lo'] + fraction * (c['hi'] - c['lo']))
    left += c['drift']
    return (min(left, right), right) if left <= right + ROUND else None


def directional_window(c, p, q):
    """Solve the signed threshold directly in fractional blend u on [0, 1]."""
    r = 2 * c['target'] / math.sqrt(c['plates'])
    if r >= 1:
        return []
    # The requirement is A 10^(s u) - B 10^(t u) >= 2r.
    a = (1 - r) * 10 ** (p['a'] - c['error'])
    b = (1 + r) * 10 ** (q['a'] + c['error'])
    s, t = p['b'] - p['a'], q['b'] - q['a']

    def residual(u, at_cut=False):
        first, second = a * 10 ** (s * u), b * 10 ** (t * u)
        value = first - second - 2 * r
        # Preserve an inclusive equality at an endpoint or tangent. Never
        # widen a tangent by applying this slack during the root search.
        if at_cut and abs(value) <= 16 * math.ulp(max(first, second, 2 * r)):
            return 0
        return value

    # A difference of exponentials has at most one isolated stationary point.
    cuts = [0, 1]
    if s * t > 0 and s != t:
        critical = math.log10(b * t / (a * s)) / (s - t)
        if 0 < critical < 1:
            cuts.insert(1, critical)
    good = []
    for low, high in pairwise(cuts):
        f, g = residual(low, True), residual(high, True)
        if f >= 0:
            good.append(low)
        if g >= 0:
            good.append(high)
        if f * g < 0:
            for _ in range(60):
                mid = (low + high) / 2
                if (residual(mid) > 0) == (f > 0):
                    low = mid
                else:
                    high = mid
            good.append((low + high) / 2)
    if not good:
        return []
    # Each positive superlevel set is connected. Both blend extremes must fit.
    span = c['hi'] - c['lo']
    start = c['lo'] + span * min(good) + c['drift']
    end = c['lo'] + span * max(good) - c['drift']
    return [(min(start, end), end)] if start <= end + ROUND else []


def feasible(c, domain):
    windows = [domain]
    for p, q in combinations(c['peaks'], 2):
        allowed = directional_window(c, p, q) + directional_window(c, q, p)
        windows = [(min(x, y), y) for a, b in windows for l, h in allowed
                   if (x := max(a, l)) <= (y := min(b, h)) + ROUND]
        if not windows:
            break
    return sorted(windows)


def score(c, x, details=False):
    """Direct ratios. If order can reverse anywhere, coelution is possible."""
    d, e = c['drift'], c['error']
    logs = {p['name']: (level(p, c, x - d), level(p, c, x + d)) for p in c['peaks']}
    values = {}
    for i, j in combinations(logs, 2):
        (u, v), (w, z) = logs[i], logs[j]
        if u < w:
            u, v, w, z = w, z, u, v
        if min(u - w, v - z) <= 2 * e:
            if not details:
                return 0
            value = 0
        else:
            # For fixed order, the signed resolution has no internal minimum.
            value = min((a - b) / (2 + a + b) for a, b in (
                (10 ** (u - e), 10 ** (w + e)), (10 ** (v - e), 10 ** (z + e))))
        values[frozenset((i, j))] = value * math.sqrt(c['plates']) / 2
    return values if details else min(values.values())


def optimum(c, domain):
    # Subdivide at every possible start/end of overlap. On each remaining
    # positive cell the minimum of the pair scores is quasiconcave. Search
    # directly in x without calling the threshold or interval routines.
    cuts = set(domain)
    for p, q in combinations(c['peaks'], 2):
        left, right = p['a'] - q['a'], p['b'] - q['b']
        if left == right:
            continue
        for bound in (2 * c['error'], -2 * c['error']):
            crossing = c['lo'] + (bound - left) * (c['hi'] - c['lo']) / (right - left)
            for x in (crossing - c['drift'], crossing + c['drift']):
                if domain[0] < x < domain[1]:
                    cuts.add(x)
    best = max(score(c, x) for x in cuts)
    for low, high in pairwise(sorted(cuts)):
        if score(c, (low + high) / 2) == 0:
            continue
        for _ in range(75):
            a, b = (2 * low + high) / 3, (low + 2 * high) / 3
            sa, sb = score(c, a), score(c, b)
            best = max(best, sa, sb)
            if sa < sb:
                low = a
            else:
                high = b
    return best


def chart(*lines, **kwargs):
    defaults = dict(lo=20, hi=70, plates=10000, dead=1, cap=100000, target=1.5,
                    drift=0, error=0, peaks=[dict(name=f'P{i}', a=a, b=b)
                                              for i, (a, b) in enumerate(lines)])
    return defaults | kwargs


def cases():
    # Place the optimum exactly halfway between two whole percentages.
    t1, t2 = 1 + 10 ** 1.45, 1 + 10 ** 1.56
    mid = math.sqrt(t1 * t2)
    k = math.log10(mid - 1)
    yield 'narrow', chart((1.45, 1.45), (k + .0255, k - .0245), (1.56, 1.56),
                          target=50 * (mid - t1) / (mid + t1) - .003)
    yield 'reversal', chart((2, -2), (0, 0), error=.02, drift=.5)
    yield 'duplicate', chart((2, 1), (2, 1))
    yield 'overlap', chart((1, 1), (1.5, 1), error=.25)
    yield 'time singleton', chart((2, 0), (0, -2), cap=2)
    yield 'blend singleton', chart((2, 0), (0, -2), drift=25)
    yield 'forced crossing', chart((2, -2), (0, 0), drift=25)
    yield 'time impossible', chart((3, 2), (2, 1), cap=1)
    yield 'resolution limit', chart((4, 4), (-4, -4), target=5, plates=100)
    yield 'flat cap', chart((1, 1), (0, 0), cap=11)
    yield 'flat equality', chart((0, 0), (-1, -1), plates=961, target=4.5)
    yield 'flat equality high', chart((3, 3), (1, 1), plates=529, target=11.25)
    # At x=45 the log k values are 0 and -1 and both log times have
    # the same derivative. This is the only point attaining Rs = 4.5.
    yield 'tangent', chart((.25, -.25), (.375, -2.375), plates=961, target=4.5)
    yield 'parallel', chart((1, -1), (.8, -1.2), error=.05, drift=1)
    yield 'interior', chart((3, -1), (2.99, -3), drift=.15)
    yield 'extreme', chart((4, -4), (0, -1), lo=99, hi=100, plates=200000,
                           target=.01, dead=.01, cap=100000, error=.5)
    yield 'many', chart(*[(2 - i / 8, 1.5 - i / 8) for i in range(32)], target=.01)
    rng = random.Random(SEED)
    for n in range(300):
        low = rng.randrange(100)
        high = rng.randint(low + 1, 100)
        drift = (high - low) * rng.choice([0, .001, .008, .03, .1, .23])
        lines = []
        for _ in range(rng.randint(2, 8)):
            a = round(rng.uniform(-.75, 3.5), 6)
            b = round(max(-4, a - rng.choice([0, rng.uniform(.01, 4), rng.uniform(.1, 2)])), 6)
            lines.append((a, b))
        c = chart(*lines, lo=low, hi=high, drift=drift, cap=100000,
                  dead=rng.choice([.1, .5, 1, 2]), plates=rng.randint(100, 200000),
                  target=rng.choice([.01, .2, 1.5, 2, 5, 20]),
                  error=rng.choice([0, .001, .02, .05, .1, .5]))
        if n % 4 == 0:
            c['cap'] = rng.uniform(.01, 25)
        elif n % 4 == 1:
            x = rng.uniform(low, high - 2 * drift)
            c['cap'] = c['dead'] * (1 + 10 ** (max(level(p, c, x) for p in c['peaks']) + c['error']))
        yield f'seeded-{n}', c


def require(ok, label):
    if not ok:
        raise AssertionError(label)


def check_point(c, point, dom, expected):
    x = point['x']
    require(dom[0] - ROUND <= x <= dom[1] + ROUND, 'best outside time domain')
    pair_scores = score(c, x, details=True)
    actual = min(pair_scores.values())
    require(abs(point['rs'] - actual) < TOL, 'score at reported optimum')
    require(abs(actual - expected) < TOL, 'suboptimal point')
    pair = frozenset(point['pair'])
    require(pair in pair_scores and abs(pair_scores[pair] - actual) < TOL, 'limiting pair')
    nominal = score(c | dict(error=0, drift=0), x)
    require(abs(point['nominal'] - nominal) < TOL, 'nominal score')
    peaks = {p['name']: p for p in point['peaks']}
    require(len(c['peaks']) == len(peaks) == len(point['peaks']), 'peak count')
    w = point['witness']
    require(abs(w['blend']-x) <= c['drift']+ROUND, 'witness blend')
    require(0 <= w['offset'] <= c['error'], 'witness offset')
    actual_peaks = {p['name']: p for p in w['peaks']}
    first, second = point['pair']
    require(set(actual_peaks) == set(peaks), 'witness set')
    u, v = [actual_peaks[n] for n in point['pair']]
    rs = 2 * abs(u['time']-v['time']) / (u['width']+v['width'])
    require(abs(rs-actual)<TOL, 'witness resolution')
    last = 0
    for p in c['peaks']:
        adjustment = {first:w['offset'], second:-w['offset']}.get(p['name'],0)
        t = c['dead']*(1+10**(level(p,c,w['blend'])+adjustment))
        witness_peak = actual_peaks[p['name']]
        require(abs(t-witness_peak['time'])<TOL, 'witness retention')
        require(abs(4*t/math.sqrt(c['plates'])-witness_peak['width'])<TOL, 'witness width')
        time = c['dead'] * (1 + 10 ** level(p, c, x))
        low = c['dead'] * (1 + 10 ** (level(p, c, x + c['drift']) - c['error']))
        high = c['dead'] * (1 + 10 ** (level(p, c, x - c['drift']) + c['error']))
        last = max(last, high)
        for key, value in dict(time=time, low=low, high=high, width=4*time/math.sqrt(c['plates'])).items():
            require(abs(peaks[p['name']][key] - value) < TOL, key)
    require(abs(point['last'] - last) < TOL and last <= c['cap'] + TOL, 'latest apex')
    return max(abs(v - expected) for v in (actual, point['rs']))


def compare(c, result, dom, windows, best):
    status = 'time' if dom is None else 'ok' if windows else 'target'
    require(result['input'] == c, 'input')
    require(result['status'] == status, 'status')
    require(len(result['windows']) == len(windows), 'window count')
    if dom is None:
        require(result['domain'] is None and result['best'] is None, 'empty domain')
        return 0, 0
    largest = 0
    for a, b in zip([dom] + windows, [result['domain']] + result['windows'], strict=True):
        require(len(b) == 2 and b[0] <= b[1], 'invalid interval')
        largest = max(largest, abs(a[0] - b[0]), abs(a[1] - b[1]))
    require(largest < TOL, f'intervals {windows} vs {result["windows"]}')
    return largest, check_point(c, result['best'], dom, best)


def cli(op, obj):
    return subprocess.run(['node', 'cli.mjs', op], cwd=Path(__file__).resolve().parents[1],
                          input=json.dumps(obj, separators=(',', ':')), text=True,
                          capture_output=True, timeout=60)


def controls(c, result):
    dom = time_domain(c)
    windows, best = feasible(c, dom), optimum(c, dom)
    require(len(windows) == 1 and math.ceil(windows[0][0]) > windows[0][1], 'narrow fixture')
    require(cli('--verify', result).returncode == 0, 'valid replay')
    mutations = [('windows', 0, 0), ('best', 'rs'), ('best', 'x'),
                 ('best', 'peaks', 0, 'width'), ('domain', 1), ('best','witness','peaks',0,'time')]
    for path in mutations:
        corrupt = deepcopy(result)
        field = corrupt
        for key in path[:-1]:
            field = field[key]
        field[path[-1]] += .01
        replay = cli('--verify', corrupt)
        require(replay.returncode != 0 and 'differs' in replay.stderr, f'replay accepted {path}')
        try:
            compare(c, corrupt, dom, windows, best)
        except AssertionError:
            continue
        raise AssertionError(f'reference accepted {path}')
    return len(mutations)


def main():
    samples = list(cases())
    run = cli('--batch', [c for name, c in samples])
    require(run.returncode == 0, run.stderr)
    results = json.loads(run.stdout)
    counts = Counter()
    endpoint_error = score_error = 0
    for (name, c), result in zip(samples, results, strict=True):
        dom = time_domain(c)
        windows = feasible(c, dom) if dom else []
        if name.startswith('flat equality'):
            require(windows == [(20, 70)], name)
        if name == 'tangent':
            require(len(windows) == 1 and all(abs(x - 45) < ROUND for x in windows[0]), name)
        best = optimum(c, dom) if dom else None
        try:
            de, ds = compare(c, result, dom, windows, best)
        except AssertionError as exc:
            raise AssertionError(f'{name}: {exc}; input {json.dumps(c)}') from exc
        endpoint_error, score_error = max(de, endpoint_error), max(ds, score_error)
        counts[result['status']] += 1
        counts['windows'] += len(windows)
        counts['multiple'] += int(len(windows) > 1)
        counts['zero_optima'] += int(best == 0)
    rejected = controls(samples[0][1], results[0])
    print(json.dumps(dict(seed=SEED, cases=len(samples), **counts, max_endpoint_error=endpoint_error,
                          max_rs_error=score_error, corruptions_rejected=rejected,
                          narrow=results[0]['windows'][0]), separators=(',', ':')))


if __name__ == '__main__':
    main()
