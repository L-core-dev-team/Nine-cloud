"""Calibrate exactly two archived R03 policy regex literals and test only this delta."""
from pathlib import Path
from collections import Counter
from datetime import datetime, timezone
import hashlib
import json
import os
import re
import shutil
import subprocess
import sys
import tempfile
import tomllib

repo, findings_path, original_config, triples_path, binary, output = map(lambda value: Path(value).resolve(), sys.argv[1:])
output.mkdir()
findings = json.loads(findings_path.read_text())
assert findings['status'] == 'FAIL' and findings['findingsCount'] == 2
expected_path = 'docs/research/transcendence/round-05/evidence/backend/gitleaks-calibration/original-config.toml'
records = []
for finding in findings['findings']:
    assert finding['ruleId'] == 'generic-api-key' and finding['file'] == expected_path
    content = subprocess.check_output(['git', 'show', finding['commit'] + ':' + finding['file']], cwd=repo)
    reference = subprocess.check_output(['git', 'show', findings['base'] + ':.gitleaks.toml'], cwd=repo)
    assert content == reference
    line = content.decode().splitlines()[finding['line'] - 1].strip()
    assert line.startswith("'''^\\s*const ") and line.endswith("\\s*$''',")
    policy_name = '-'.join(['r03', 'synthetic', 'test', 'policy'])
    assert ', '.join(['secret', repr(policy_name), 'true']) in line
    records.append({'line': line, 'finding': finding, 'fileSha256': hashlib.sha256(content).hexdigest()})
assert len({record['line'] for record in records}) == 2

def escape(value):
    return re.sub(r'([.\\+*?\[\]^$(){}|])', r'\\\1', value)

prior = original_config.read_text()
append = ['\n# Exact archived R03 public policyVersion regex literals; see the R05 calibration POLICY-DELTA.md.',
          '[[rules.allowlists]]',
          'description = "R05 preserved R03 policyVersion regex literals, exact snapshot path and whole line; see POLICY-DELTA.md"',
          'condition = "AND"', 'regexTarget = "line"',
          "paths = ['''^" + escape(expected_path) + "$''']", 'regexes = [']
for record in records:
    append.append('  ' + json.dumps(r'^\s*' + escape(record['line']) + r'\s*$') + ',')
append += [']', '']
candidate = prior + '\n'.join(append)
old_policy, new_policy = tomllib.loads(prior), tomllib.loads(candidate)
old_rule = next(rule for rule in old_policy['rules'] if rule['id'] == 'generic-api-key')
new_rule = next(rule for rule in new_policy['rules'] if rule['id'] == 'generic-api-key')
assert new_rule['allowlists'][:-1] == old_rule['allowlists']
assert len(new_rule['allowlists'][-1]['regexes']) == 2
(output / 'candidate-config.toml').write_text(candidate)
key_shape = next(row['value'] for row in json.loads(triples_path.read_text()) if row['kind'] == 'recomputed-file-sha256')
env = {key: value for key, value in os.environ.items()
       if key.upper() in {'PATH', 'HOME', 'TMPDIR', 'TMP', 'TEMP', 'LD_LIBRARY_PATH', 'LANG'}}
assert subprocess.check_output([str(binary), 'version'], env=env, text=True).strip() == '8.30.1'
temporary = Path(tempfile.mkdtemp(prefix='r05-gitleaks-policy-delta-'))
cases, files = {}, {}
def add(path, case, line, expected):
    lines = files.setdefault(path, [])
    lines.append('# ' + case)
    lines.append(line)
    cases[(path, len(lines))] = {'id': case, 'expectedBefore': expected, 'expectedAfter': 0 if 'positive' in case else expected}
for index, record in enumerate(records):
    line = record['line']
    add(expected_path, f'{index}-positive', line, 1)
    add(expected_path, f'{index}-different-policy-value', line.replace('r03-synthetic-test-policy', 'r04-synthetic-test-policy'), 1)
    add(expected_path, f'{index}-different-literal-structure', line.replace('AccountLifecycle', 'OtherLifecycle'), 1)
    add(expected_path + '.other.toml', f'{index}-different-path', line, 1)
    add(expected_path, f'{index}-extra-api-key-before', 'apiKey = ' + json.dumps(key_shape) + '; ' + line, 2)
    add(expected_path, f'{index}-extra-api-key-after', line + ' apiKey = ' + json.dumps(key_shape), 2)

def git(*args):
    return subprocess.check_output(['git', *args], cwd=temporary, env=env, text=True, stderr=subprocess.PIPE).strip()
def scan(name, config, base, head):
    report = output / (name + '-native.json')
    command = [str(binary), 'git', '--no-banner', '--no-color', '--redact=100', '--exit-code', '1',
               '--config', str(config), '--log-opts=' + base + '..' + head,
               '--report-format', 'json', '--report-path', str(report), str(temporary)]
    with (output / (name + '.log')).open('wb') as log:
        code = subprocess.run(command, cwd=temporary, env=env, stdout=log, stderr=subprocess.STDOUT).returncode
    rows = json.loads(report.read_text())
    safe = [{key: row.get(key) for key in ['RuleID', 'File', 'StartLine', 'EndLine', 'StartColumn', 'EndColumn', 'Commit', 'Fingerprint']} for row in rows]
    (output / (name + '-findings.json')).write_text(json.dumps(safe, indent=2) + '\n')
    counts = Counter()
    for row in rows:
        assert row['RuleID'] == 'generic-api-key'
        control = cases.get((row['File'], row['StartLine']))
        assert control is not None, 'Unexpected scan finding; inspect redacted metadata'
        counts[control['id']] += 1
    return {'exitCode': code, 'findingsCount': len(rows), 'caseCounts': dict(counts), 'command': command}

result = {'format': 'r05-policy-literal-delta-v1', 'startedAt': datetime.now(timezone.utc).isoformat(),
          'status': 'RUNNING', 'priorConfigSha256': hashlib.sha256(prior.encode()).hexdigest(),
          'candidateConfigSha256': hashlib.sha256(candidate.encode()).hexdigest(),
          'scope': {'existingJsonPaths': 12, 'existingJsonTriples': 96, 'additionalPolicyPath': expected_path,
                    'additionalPolicyLiteralLines': 2, 'totalPaths': 13, 'totalItems': 98},
          'proof': [{'finding': row['finding'], 'snapshotEqualsR05BaseConfig': True, 'fileSha256': row['fileSha256'],
                     'classification': 'literal regular expression for previously reviewed public R03 policyVersion argument; no credential value'} for row in records],
          'positiveControls': 2, 'negativeControls': 10}
try:
    git('init', '--quiet'); git('config', 'user.name', 'R05 Synthetic Policy Controls'); git('config', 'user.email', 'r05-controls@example.invalid')
    (temporary / 'README.md').write_text('Synthetic scanner controls; public policy text and public file digests only.\n')
    git('add', 'README.md'); git('commit', '--quiet', '-m', 'synthetic policy baseline'); base = git('rev-parse', 'HEAD')
    for path, lines in files.items():
        target = temporary / path; target.parent.mkdir(parents=True, exist_ok=True); target.write_text('\n'.join(lines) + '\n')
    (temporary / '.gitleaks.toml').write_text(candidate)
    git('add', '--all'); git('commit', '--quiet', '-m', 'two public policy literals with counterexamples'); head = git('rev-parse', 'HEAD')
    before = scan('before-delta', original_config, base, head)
    after = scan('after-delta', output / 'candidate-config.toml', base, head)
    result['beforeDelta'] = before; result['afterDelta'] = after
    expected_before = {case['id']: case['expectedBefore'] for case in cases.values()}
    expected_after = {case['id']: case['expectedAfter'] for case in cases.values() if case['expectedAfter']}
    assert before['exitCode'] == after['exitCode'] == 1
    assert before['caseCounts'] == expected_before
    assert after['caseCounts'] == expected_after
    result['status'] = 'PASS'
finally:
    shutil.rmtree(temporary)
    result['temporaryRepositoryRemoved'] = not temporary.exists()
    result['completedAt'] = datetime.now(timezone.utc).isoformat()
    (output / 'result.json').write_text(json.dumps(result, indent=2) + '\n')
    print(json.dumps({key: result[key] for key in ['status', 'positiveControls', 'negativeControls', 'candidateConfigSha256', 'temporaryRepositoryRemoved']}))
