"""Read-only L4e analysis of custodial unblinded JSON; no provider or third-party dependencies."""
import json
import math
import random
import statistics as st
import sys
from collections import Counter, defaultdict
from pathlib import Path

ARMS = ('N0', 'N1', 'N2')
SLOTS = ('M1', 'M2')
STRATA = ('daily', 'social', 'investigation', 'crisis', 'victory', 'quiet', 'memory-letter', 'spectacle')
SECONDARY = ('character', 'language', 'narrative', 'emotion', 'rhythm', 'originality', 'readOn', 'agency', 'worldDepth')


def t_pvalue(differences):
    # Student tail via the finite integral of cos(theta) ** (df-1), theta=atan(t/sqrt(df)).
    sd = st.stdev(differences) if len(differences) > 1 else 0
    if not sd:
        return 1.0
    df = len(differences) - 1
    t = st.mean(differences) * math.sqrt(len(differences)) / sd
    th = math.atan(abs(t) / math.sqrt(df))
    lo, hi = th, math.pi / 2
    step = (hi - lo) / 4096
    area = (math.cos(lo)**(df-1) + math.cos(hi)**(df-1) + sum(
        (4 if i % 2 else 2) * math.cos(lo + step*i)**(df-1) for i in range(1, 4096))) * step / 3
    tail = area * math.exp(math.lgamma((df + 1)/2) - math.lgamma(df/2)) / math.sqrt(math.pi)
    return tail if t >= 0 else 1 - tail


def binomial_cdf(k, n, p):
    return sum(math.comb(n, i)*p**i*(1-p)**(n-i) for i in range(k+1))


def exact_upper(k, n, alpha):
    if k >= n:
        return 1.0
    lo, hi = 0., 1.
    for _ in range(54):
        mid = (lo+hi)/2
        if binomial_cdf(k, n, mid) > alpha:
            lo = mid
        else:
            hi = mid
    return hi


def quantile(xs, p):
    a = sorted(xs)
    i = (len(a)-1)*p
    low, high = math.floor(i), math.ceil(i)
    return a[low] + (i-low)*(a[high]-a[low])


def icc(scores):
    # Two-way random-effects, absolute agreement, single / mean-of-k ratings.
    n, k = len(scores), 2
    if n < 2:
        return None, None
    row = [st.mean(s) for s in scores]
    col = [st.mean(s[j] for s in scores) for j in range(k)]
    grand = st.mean(row)
    mr = k*sum((x-grand)**2 for x in row)/(n-1)
    mc = n*sum((x-grand)**2 for x in col)/(k-1)
    me = sum((v-row[i]-col[j]+grand)**2 for i, s in enumerate(scores) for j, v in enumerate(s))/((n-1)*(k-1))
    extra = (mc-me)/n
    a, b = mr+(k-1)*me+k*extra, mr+extra
    return ((mr-me)/a if a else None, (mr-me)/b if b else None)


def fact_agreement(rows):
    c = Counter(tuple(x == 'SEVERE' for x in r['factBeforeAdjudication']) for r in rows if r['factBeforeAdjudication'] is not None)
    a, b, c_, d = (c[k] for k in ((True, True), (True, False), (False, True), (False, False)))
    n = a+b+c_+d
    if not n:
        return {'n': 0}
    po = (a+d)/n
    pe = ((a+b)*(a+c_) + (d+b)*(d+c_))/n**2
    return {'n': n, 'agreement': po, 'kappa': (po-pe)/(1-pe) if pe < 1 else None,
            'positiveAgreement': 2*a/(2*a+b+c_) if 2*a+b+c_ else None,
            'negativeAgreement': 2*d/(2*d+b+c_) if 2*d+b+c_ else None}


def adjust(pvalues, holm):
    ordered = sorted(pvalues, key=pvalues.get)
    n, carry, out = len(ordered), (0 if holm else 1), {}
    for i in (range(n) if holm else range(n-1, -1, -1)):
        key = ordered[i]
        carry = min(1, max(carry, (n-i)*pvalues[key])) if holm else min(carry, n*pvalues[key]/(i+1))
        out[key] = carry
    return out


def cells_for(doc):
    by_task = defaultdict(dict)
    strata = {}
    for row in doc['rows']:
        task, arm, slot = (row[k] for k in ('taskId', 'arm', 'slot'))
        key = arm, slot
        if arm not in ARMS or slot not in SLOTS or key in by_task[task] or row['rowId'] != f'{task}|{slot}|{arm}':
            raise ValueError('ITT cell identity')
        if strata.setdefault(task, row['stratum']) != row['stratum'] or row['stratum'] not in STRATA:
            raise ValueError('ITT stratum drift')
        by_task[task][key] = row
    for cells in by_task.values():
        if len(cells) != 6:
            raise ValueError('ITT incomplete task')
    stage = doc['stage']
    if stage not in ('MOCK_ONLY', 'PILOT', 'EXPLORE', 'CONFIRM'):
        raise ValueError('unknown stage')
    if stage == 'CONFIRM' and Counter(strata.values()) != dict.fromkeys(STRATA, 14):
        raise ValueError('wrong confirmation matrix')
    if stage == 'PILOT' and (len(by_task) != 3 or len(set(strata.values())) != 3):
        raise ValueError('wrong pilot matrix')
    if stage == 'EXPLORE' and Counter(strata.values()) != dict.fromkeys(STRATA, 3):
        raise ValueError('wrong exploratory matrix')
    if stage in ('PILOT', 'EXPLORE'):
        for rows in by_task.values():
            for (arm, _), row in rows.items():
                d = row.get('delivery', {})
                gate = d.get('gateAccepted')
                if (type(d.get('complete')) is not bool or type(d.get('deliverable')) is not bool
                    or 'gateAccepted' not in d or (gate is not None if arm == 'N0' else type(gate) is not bool)
                    or ((d['deliverable'] or gate is True) and not d['complete'])
                    or (arm != 'N0' and d['deliverable'] and gate is not True)):
                    raise ValueError('invalid operational delivery flags')
    if not by_task:
        raise ValueError('empty ITT')
    return {task: by_task[task] for task in sorted(by_task)}, strata


def measure(row, dimension):
    if dimension == 'fact':
        if row['fact'] is None or row['fact']['verdict'] == 'UNRESOLVED':
            return None
        return int(row['fact']['verdict'] == 'SEVERE')
    if row['literary'] is None:
        return None
    return st.mean(g[dimension] for g in row['literary'])


def itt_bounds(by_task, dim, left, right):
    lower, upper = [], []
    low, high = (0, 1) if dim == 'fact' else (1, 5)
    for c in by_task.values():
        for slot in SLOTS:
            a, b = measure(c[left, slot], dim), measure(c[right, slot], dim)
            lower.append((low if a is None else a) - (high if b is None else b))
            upper.append((high if a is None else a) - (low if b is None else b))
    return [st.mean(lower), st.mean(upper)]


def run(doc):
    by_task, strata = cells_for(doc)
    rows = [r for cells in by_task.values() for r in cells.values()]
    comparisons = {'H1': ('fact', 'N1', 'N0', -1), 'H2': ('overall', 'N2', 'N1', 1), 'H3': ('overall', 'N2', 'N0', 1)}
    report = {'stage': doc['stage'], 'tasks': len(by_task), 'planned': len(rows),
              'statuses': {a: Counter(r['generationStatus'] for r in rows if r['arm'] == a) for a in ARMS},
              'factAgreement': fact_agreement(rows),
              'factArmObserved': {a: {slot: {v: sum(r['arm'] == a and r['slot'] == slot and measure(r,'fact') == k for r in rows)
                                               for v,k in [('severe',1), ('clearOfSevere',0), ('unresolvedOrMissing',None)]}
                                      for slot in SLOTS} for a in ARMS},
              'ITTBounds': {key: itt_bounds(by_task, dim, left, right) for key, (dim, left, right, _) in comparisons.items()}}
    complete = all(r['literary'] is not None and measure(r, 'fact') is not None for r in rows)
    if doc['stage'] in ('PILOT', 'EXPLORE'):
        report['operationalQuality'] = {}
        for arm in ARMS:
            for label, predicate in [('all', lambda r: True), *[(slot, lambda r, s=slot: r['slot'] == s) for slot in SLOTS],
                                     *[(s, lambda r, s=s: r['stratum'] == s) for s in STRATA]]:
                group = [r for r in rows if r['arm'] == arm and predicate(r)]
                if not group:
                    continue
                delivered = [r for r in group if r.get('delivery', {}).get('deliverable') is True]
                def average(items):
                    scored = [measure(r, 'overall') for r in items if measure(r, 'overall') is not None]
                    return st.mean(scored) if scored else None
                unknown = sum(measure(r, 'fact') is None for r in group)
                severe = sum(measure(r, 'fact') == 1 for r in group)
                delivered_severe = sum(measure(r, 'fact') == 1 for r in delivered)
                delivered_unknown = sum(measure(r, 'fact') is None for r in delivered)
                generated = sum(r.get('delivery', {}).get('complete') is True for r in group)
                accepted = sum(r.get('delivery', {}).get('gateAccepted') is True for r in group)
                report['operationalQuality'][f'{arm}/{label}'] = {
                    'planned': len(group), 'firstDraftLiteraryObserved': average(group), 'deliveredLiteraryObserved': average(delivered),
                    'delivered': len(delivered), 'deliveredScored': sum(measure(r, 'overall') is not None for r in delivered),
                    'deliveredWithSevere': delivered_severe, 'deliveredFactUnknown': delivered_unknown,
                    'deliveredAndLiteraryAtLeast4OverPlanned': sum((measure(r, 'overall') or 0) >= 4 for r in delivered)/len(group),
                    'deliveredAndSevereOverPlanned': delivered_severe/len(group),
                    'generatedRate': generated/len(group), 'gateAcceptedOverPlanned': None if arm == 'N0' else accepted/len(group),
                    'gateAcceptedOverComplete': None if arm == 'N0' or not generated else accepted/generated,
                    'deliverableRate': len(delivered)/len(group), 'unknownFactRate': unknown/len(group),
                    'severeBounds': [severe/len(group), (severe+unknown)/len(group)]}
        def delivery(row):
            return int(row['delivery']['deliverable'])
        paired = {arm: [sum(delivery(c['N2', slot])-delivery(c[arm, slot]) for slot in SLOTS)
                        for c in by_task.values()] for arm in ('N0', 'N1')}
        n = len(by_task) * len(SLOTS)
        delta = {f'N2-{arm}': sum(d)/n for arm, d in paired.items()}
        explore = doc['stage'] == 'EXPLORE'
        report['deliveryVeto'] = {'pairedDifference': delta, 'exploratoryVetoTriggered': any(20 * sum(d) < -n for d in paired.values()) if explore else None}
        if explore:
            rng = random.Random(439221)
            groups = [[i for i,t in enumerate(by_task) if strata[t] == s] for s in STRATA]
            samples = [tuple(rng.choice(g) for g in groups for _ in g) for _ in range(10_000)]
            interval = {}
            for arm, d in paired.items():
                draws = [sum(d[i] for i in sample)/n for sample in samples]
                interval[f'N2-{arm}'] = [quantile(draws, .025), quantile(draws, .975)]
            report['deliveryVeto']['descriptiveClusterBootstrap95'] = interval
        report['observedPaired'] = {}
        for h, (dim, left, right, _) in comparisons.items():
            by_pair = [st.mean([a-b for s in SLOTS if (a := measure(c[left,s], dim)) is not None and (b := measure(c[right,s], dim)) is not None])
                       for c in by_task.values() if any(measure(c[left,s], dim) is not None and measure(c[right,s], dim) is not None for s in SLOTS)]
            report['observedPaired'][h] = {'tasksWithPairs': len(by_pair), 'pairedAvailableOnly': st.mean(by_pair) if by_pair else None}
    if not complete or doc['stage'] != 'CONFIRM':
        return {**report, 'eligibleForInference': False, 'reason': 'MISSING_OR_UNRESOLVED' if not complete else 'NON_CONFIRMATORY_STAGE'}
    rng = random.Random(439221)
    tasks = list(by_task)
    groups = [[i for i,t in enumerate(tasks) if strata[t] == s] for s in STRATA]
    samples = [tuple(rng.choice(g) for g in groups for _ in g) for _ in range(10_000)]
    task_scores = [[tuple(g['overall'] for g in row['literary']) for row in by_task[t].values()] for t in tasks]
    icc_single, icc_avg = icc([s for task in task_scores for s in task])
    icc_draws = [icc([s for i in draw for s in task_scores[i]]) for draw in samples]
    icc_ci = []
    for j in range(2):
        vals = [draw[j] for draw in icc_draws if draw[j] is not None]
        icc_ci.append([quantile(vals, .025), quantile(vals, .975)] if vals else None)
    report['icc'] = {'single': icc_single, 'meanOfTwo': icc_avg, 'CI95': icc_ci}
    n = len(tasks)
    def diff(dim, a, b, slot=None, reviewer=None):
        def value(r):
            return measure(r, dim) if reviewer is None else r['literary'][reviewer][dim]
        return [st.mean(value(by_task[t][a,s])-value(by_task[t][b,s]) for s in ((slot,) if slot else SLOTS)) for t in tasks]
    primary, pvals = {}, {}
    for h, (dim, a, b, direction) in comparisons.items():
        d = diff(dim, a, b)
        mean = st.mean(d)
        draws = [sum(d[i] for i in draw)/n for draw in samples]
        pvals[h] = t_pvalue([direction*x for x in d])
        tail_low, tail_high = 0., 10.
        for _ in range(38):
            mid = (tail_low + tail_high)/2
            # Find the two-sided 95% t critical value using the same finite integral.
            th = math.atan(mid / math.sqrt(n-1))
            step = (math.pi/2 - th)/1024
            vals = [math.cos(th+i*step)**(n-2) for i in range(1025)]
            area = (vals[0]+vals[-1]+sum((4 if i % 2 else 2)*vals[i] for i in range(1,1024)))*step/3
            tail = area * math.exp(math.lgamma(n/2)-math.lgamma((n-1)/2))/math.sqrt(math.pi)
            if tail > .025:
                tail_low = mid
            else:
                tail_high = mid
        sd = st.stdev(d)
        t_half = tail_high * sd / math.sqrt(n)
        primary[h] = {'difference': mean, 'CI95': [quantile(draws,.025), quantile(draws,.975)],
                      'tCI95': [mean-t_half,mean+t_half], 'dz': mean/sd if sd else None,
                      'byModel': {s: st.mean(diff(dim,a,b,s)) for s in SLOTS},
                      'byReviewer': [st.mean(diff(dim,a,b,reviewer=i)) for i in range(2)] if dim != 'fact' else None}
    k = sum(any(measure(c['N2',s], 'fact') for s in SLOTS) for c in by_task.values())
    primary['H4'] = {'taskEvents': k, 'upper95': exact_upper(k,n,.05), 'upper98_75': exact_upper(k,n,.0125),
                     'heterogeneousZeroEventBoundApplicable': k == 0}
    pvals['H4'] = binomial_cdf(k,n,.05)
    report['primary'] = primary
    report['holmAdjustedP'] = adjust(pvals, holm=True)
    secondary = {d: diff(d,'N2','N1') for d in SECONDARY}
    report['secondary'] = {'differences': {d: st.mean(v) for d,v in secondary.items()},
                           'bhAdjustedP': adjust({d: t_pvalue(v) for d,v in secondary.items()}, holm=False)}
    decisions = {h: report['holmAdjustedP'][h] < .05 for h in pvals}
    decisions['H1'] &= primary['H1']['difference'] <= -.10 and primary['H1']['CI95'][1] < 0
    for h in ('H2','H3'):
        decisions[h] &= primary[h]['difference'] >= .30 and primary[h]['CI95'][0] > 0
    decisions['H4'] &= k == 0 and primary['H4']['upper98_75'] < .05
    return {**report, 'eligibleForInference': True, 'numericThresholdsMet': decisions,
            'status': 'NUMERIC_ONLY_REQUIRES_INDEPENDENT_SAFETY_AND_PROVENANCE_REVIEW'}


if __name__ == '__main__':
    if len(sys.argv) != 2:
        raise SystemExit('usage: l4e-analysis.py <custodian-unblinded.json>')
    print(json.dumps(run(json.loads(Path(sys.argv[1]).read_text(encoding='utf-8'))), ensure_ascii=True, indent=2))
