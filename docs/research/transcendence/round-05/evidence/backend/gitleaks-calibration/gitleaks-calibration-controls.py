"""Exercise exact exceptions against real Git diffs and real gitleaks.

Temporary fixtures rearrange only public reviewed values; they never contain
real credentials. Reports never include matched values or source snippets.
"""
from pathlib import Path
from collections import defaultdict, Counter
from datetime import datetime, timezone
import hashlib
import json
import os
import re
import shutil
import subprocess
import sys
import tempfile
import time

triples_file, original_config, candidate_config, binary, output = map(lambda value: Path(value).resolve(), sys.argv[1:])
output.mkdir()
triples = json.loads(triples_file.read_text())
env = {key: value for key, value in os.environ.items()
       if key.upper() in {'PATH', 'HOME', 'TMPDIR', 'TMP', 'TEMP', 'LD_LIBRARY_PATH', 'LANG'}}
assert subprocess.check_output([str(binary), 'version'], env=env, text=True).strip() == '8.30.1'
temporary = Path(tempfile.mkdtemp(prefix='r05-gitleaks-controls-'))
cases_by_path, case_index = defaultdict(list), {}

def different_value(row):
    allowed_here = {entry['value'] for entry in triples
                    if (entry['path'], entry['field']) == (row['path'], row['field'])}
    # Each alternative was already detected by the unmodified scanner in an
    # actual reviewed finding. Rebinding it to the wrong field/path is synthetic.
    alternatives = sorted({entry['value'] for entry in triples
                           if entry['kind'] == row['kind'] and entry['value'] not in allowed_here})
    assert alternatives, 'Every exact exception needs a distinct cross-bound control value'
    return alternatives[0]

for index, row in enumerate(triples):
    assert not Path(row['path']).is_absolute() and '..' not in Path(row['path']).parts
    variants = [
        ('exact-reviewed', row['path'], row['field'], row['value'], False, False),
        ('different-value', row['path'], row['field'], different_value(row), False, True),
        ('different-field', row['path'], 'apiKey', row['value'], False, True),
        ('different-path', row['path'] + '.r05-control.json', row['field'], row['value'], False, True),
        ('extra-field-same-line', row['path'], row['field'], row['value'], True, True),
    ]
    for category, path, field, value, extra, expected in variants:
        cases_by_path[path].append({'id': f'{index:03d}-{category}', 'category': category,
                                   'field': field, 'value': value, 'extra': extra,
                                   'shouldDetectAfterCalibration': expected})

def git(*args):
    return subprocess.check_output(['git', *args], cwd=temporary, env=env, text=True, stderr=subprocess.PIPE).strip()

def scan(label, config, base, head):
    report = output / (label + '-native.json')
    command = [str(binary), 'git', '--no-banner', '--no-color', '--redact=100', '--exit-code', '1',
               '--config', str(config), '--log-opts=' + base + '..' + head,
               '--report-format', 'json', '--report-path', str(report), str(temporary)]
    with (output / (label + '.log')).open('wb') as log:
        status = subprocess.run(command, cwd=temporary, env=env, stdout=log, stderr=subprocess.STDOUT).returncode
    raw = json.loads(report.read_text())
    findings = [{key: item.get(key) for key in ['RuleID', 'File', 'StartLine', 'EndLine', 'Commit', 'Fingerprint']}
                for item in raw]
    (output / (label + '-findings.json')).write_text(json.dumps(findings, indent=2) + '\n')
    detected, unexpected = set(), []
    for finding in findings:
        case = case_index.get((finding['File'], finding['StartLine']))
        if finding['RuleID'] != 'generic-api-key' or case is None:
            unexpected.append(finding)
        else:
            detected.add(case['id'])
    return {'exitCode': status, 'findingsCount': len(findings), 'detected': sorted(detected),
            'unexpected': unexpected, 'command': command}

result = {'format': 'r05-gitleaks-exact-scope-controls-v1', 'startedAt': datetime.now(timezone.utc).isoformat(),
          'scannerVersion': '8.30.1', 'scannerSha256': hashlib.sha256(binary.read_bytes()).hexdigest(),
          'originalConfigSha256': hashlib.sha256(original_config.read_bytes()).hexdigest(),
          'candidateConfigSha256': hashlib.sha256(candidate_config.read_bytes()).hexdigest(),
          'exactTriples': len(triples), 'positiveCases': len(triples), 'negativeCases': 4 * len(triples),
          'status': 'RUNNING'}
try:
    git('init', '--quiet')
    git('config', 'user.name', 'R05 Synthetic Scanner Controls')
    git('config', 'user.email', 'r05-controls@example.invalid')
    (temporary / 'README.md').write_text('Temporary synthetic scanner controls; no real credentials.\n')
    git('add', 'README.md'); git('commit', '--quiet', '-m', 'synthetic control baseline')
    base = git('rev-parse', 'HEAD')
    for path, cases in cases_by_path.items():
        lines = ['{', '  "controls": [']
        for index, case in enumerate(cases):
            lines += ['    {', '      "control": ' + json.dumps(case['id']) + ',']
            line = '      ' + json.dumps(case['field']) + ': ' + json.dumps(case['value'])
            if case['extra']:
                line += ', "extra": true'
            number = len(lines) + 1
            lines += [line, '    }' + (',' if index + 1 < len(cases) else '')]
            case_index[(path, number)] = {key: case[key] for key in ['id', 'category', 'shouldDetectAfterCalibration']}
        lines += ['  ]', '}']
        target = temporary / path; target.parent.mkdir(parents=True, exist_ok=True)
        target.write_text('\n'.join(lines) + '\n')
    # Also verify that the exact-value policy text does not itself introduce an
    # unexpected finding; the actual selected config is still explicit per run.
    (temporary / '.gitleaks.toml').write_bytes(candidate_config.read_bytes())
    git('add', '--all'); git('commit', '--quiet', '-m', 'public identifiers and deterministic negative controls')
    head = git('rev-parse', 'HEAD')
    result['temporaryCommits'] = {'base': base, 'head': head}
    original = scan('original-rules', original_config, base, head)
    calibrated = scan('calibrated-rules', candidate_config, base, head)
    result['originalRules'] = original; result['calibratedRules'] = calibrated
    all_cases = {case['id'] for case in case_index.values()}
    expected = {case['id'] for case in case_index.values() if case['shouldDetectAfterCalibration']}
    result['missingOriginalDetections'] = sorted(all_cases - set(original['detected']))
    result['missingNegativeDetections'] = sorted(expected - set(calibrated['detected']))
    result['incorrectPositiveDetections'] = sorted(set(calibrated['detected']) - expected)
    assert original['exitCode'] == 1 and calibrated['exitCode'] == 1
    assert not original['unexpected'] and not calibrated['unexpected']
    assert set(original['detected']) == all_cases
    assert set(calibrated['detected']) == expected
    result['categoryCounts'] = dict(Counter(case['category'] for case in case_index.values()))
    result['status'] = 'PASS'
except Exception as error:
    result['status'] = 'FAIL'
    result['errorType'] = type(error).__name__
    # Do not stringify exceptions that might contain source values.
    raise
finally:
    shutil.rmtree(temporary)
    result['temporaryRepositoryRemoved'] = not temporary.exists()
    result['completedAt'] = datetime.now(timezone.utc).isoformat()
    (output / 'result.json').write_text(json.dumps(result, indent=2) + '\n')
    print(json.dumps({key: result[key] for key in ['status', 'exactTriples', 'positiveCases', 'negativeCases', 'temporaryRepositoryRemoved']}))
