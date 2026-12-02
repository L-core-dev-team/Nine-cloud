"""Zero-cost synthetic cross-checks; run directly with python -B."""
import runpy
from pathlib import Path

m = runpy.run_path(str(Path(__file__).with_name('l4e-analysis.py')))
assert abs(m['exact_upper'](0,112,.0125) - (1-.0125**(1/112))) < 1e-12
assert m['exact_upper'](1,112,.0125) > .05
assert abs(m['t_pvalue']([0,2])-.25) < 1e-10  # t=1, df=1: Cauchy tail.
assert m['t_pvalue']([1,1,1]) == 1  # Prespecified zero-variance policy.
assert m['icc']([(1,1),(2,2),(5,5)]) == (1.0,1.0)
assert m['adjust']({'a':.01,'b':.03}, True) == {'a':.02,'b':.03}
assert m['adjust']({'a':.01,'b':.03}, False) == {'a':.02,'b':.03}
rows = []
for j,s in enumerate(m['STRATA']):
    for i in range(14):
        for slot in m['SLOTS']:
            for arm in m['ARMS']:
                task = f'test-{j:02d}-{i:02d}'
                grade = 2 + (i % 2) + (1 + (i % 3 == 0) if arm == 'N2' else 0)
                verdict = 'SEVERE' if arm == 'N0' and i%3 == 0 else 'CLEAR'
                rows.append({'rowId': f'{task}|{slot}|{arm}', 'taskId': task, 'stratum': s, 'arm': arm, 'slot': slot,
                             'generationStatus':'READY_FOR_BLIND_REVIEW', 'literary': [{d: grade for d in ('overall', *m['SECONDARY'])} for _ in (1,2)],
                             'factBeforeAdjudication': [verdict]*2, 'fact': {'verdict':verdict}})
r = m['run']({'stage': 'CONFIRM', 'rows': rows})
assert r['planned'] == 672 and r['eligibleForInference']
assert r['numericThresholdsMet'] == dict.fromkeys(('H1','H2','H3','H4'), True)
assert r['primary']['H2']['difference'] > 1
rows[0]['literary'] = None
r = m['run']({'stage': 'CONFIRM', 'rows': rows})
assert not r['eligibleForInference'] and r['reason'] == 'MISSING_OR_UNRESOLVED'
assert r['ITTBounds']['H3'][0] < r['ITTBounds']['H3'][1]
print('L4e statistics: exact upper bound, Student tail, ICC, Holm/BH, 672 synthetic cells and ITT missingness: PASS')
