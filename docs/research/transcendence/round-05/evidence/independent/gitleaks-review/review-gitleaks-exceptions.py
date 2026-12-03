"""Independent, read-only review of R05 public-evidence scanner exceptions.

Does not edit product/configuration. Temporary Git repositories contain only
already-public reviewed identifiers/file digests, never actual credentials.
"""
from collections import Counter, defaultdict
from datetime import datetime, timezone
from pathlib import Path
import hashlib
import json
import os
import re
import shutil
import subprocess
import sys
import tempfile
import tomllib

repo, original, candidate, findings_path, binary, output = [Path(v).resolve() for v in sys.argv[1:]]
output.mkdir()
digest = lambda b: hashlib.sha256(b).hexdigest()
env = {k: v for k, v in os.environ.items() if k.upper() in {'PATH', 'HOME', 'TMPDIR', 'TMP', 'TEMP', 'LD_LIBRARY_PATH', 'LANG'}}
def command(args, cwd):
    return subprocess.check_output(args, cwd=cwd, env=env, text=True, stderr=subprocess.PIPE).strip()
def literal(value):
    return ''.join(('\\' if c in '.\\+*?[]^$(){}|' else '') + c for c in value)
def row_expression(key, value):
    return r'^\s*' + literal(json.dumps(key)) + ': ' + literal(json.dumps(value)) + r',?\s*$'
def walk(node):
    if isinstance(node, dict):
        yield node
        for value in node.values():
            yield from walk(value)
    elif isinstance(node, list):
        for value in node:
            yield from walk(value)

report = {'format': 'r05-independent-gitleaks-exception-review-v1', 'agent': '/root/r05_independent',
          'role': 'NONIMPLEMENTING_REVIEWER', 'startedAt': datetime.now(timezone.utc).isoformat(), 'status': 'RUNNING',
          'scannerVersion': command([str(binary), 'version'], repo), 'scannerSha256': digest(binary.read_bytes()),
          'originalConfigSha256': digest(original.read_bytes()), 'candidateConfigSha256': digest(candidate.read_bytes()),
          'limitations': ['Tests the new R05 exception scope, not every default scanner heuristic or the older R02/R03 exception design.',
                          'Fixed Git text-diff range; does not certify unscanned future commits or binary asset contents.',
                          'The two same-line controls use public high-entropy digests in a synthetic apiKey field; no real secrets.']}
temp = None
try:
    assert report['scannerVersion'] == '8.30.1'
    original_config = tomllib.loads(original.read_text())
    candidate_config = tomllib.loads(candidate.read_text())
    assert len(original_config['rules']) == len(candidate_config['rules']) == 1
    assert original_config['rules'][0]['id'] == candidate_config['rules'][0]['id'] == 'generic-api-key'
    prior = len(original_config['rules'][0]['allowlists'])
    new_allowlists = candidate_config['rules'][0]['allowlists'][prior:]
    stripped = json.loads(json.dumps(candidate_config))
    stripped['rules'][0]['allowlists'] = stripped['rules'][0]['allowlists'][:prior]
    assert stripped == original_config, 'Unrelated scanner configuration changed'

    findings_report = json.loads(findings_path.read_text())
    findings = findings_report['findings']
    assert findings_report['findingsCount'] == len(findings) == 105
    triples = {}
    proof_counts = Counter()
    content_cache = {}
    proofs = []
    for item in findings:
        assert item['ruleId'] == 'generic-api-key' and item['startLine'] == item['endLine']
        identity = item['commit'] + ':' + item['file']
        if identity not in content_cache:
            content_cache[identity] = command(['git', 'show', identity], repo)
        content = content_cache[identity]
        line = content.splitlines()[item['startLine'] - 1]
        row = json.loads('{' + line.strip().rstrip(',') + '}')
        assert len(row) == 1
        field, value = next(iter(row.items()))
        assert isinstance(value, str)
        document = json.loads(content)
        if field == 'idempotencyKey':
            assert re.fullmatch(r'[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}', value)
            containers = [x for x in walk(document) if x.get(field) == value]
            assert containers and all(isinstance(x.get('saveId'), str) and isinstance(x.get('resultingRevision'), int)
                                      and 'decision' in x for x in containers)
            kind = 'public-receipt-uuid'
        else:
            assert Path(item['file']).name in {'runtime-files-before.json', 'runtime-files-after.json'}
            assert re.fullmatch('[a-f0-9]{64}', value)
            referent = (repo / field).resolve()
            assert referent.is_relative_to(repo) and referent.is_file()
            assert digest(referent.read_bytes()) == value, 'Recorded file fingerprint did not reproduce'
            assert document['files'][field] == value
            kind = 'recomputed-file-sha256'
        proof_counts[kind] += 1
        triples[(item['file'], field, value)] = {'path': item['file'], 'field': field, 'value': value, 'kind': kind}
        proofs.append({'commit': item['commit'], 'file': item['file'], 'line': item['startLine'],
                       'classification': kind, 'publicValueSha256': digest(value.encode())})
    assert proof_counts == {'public-receipt-uuid': 31, 'recomputed-file-sha256': 74}
    assert len(triples) == 96
    expected = defaultdict(set)
    for row in triples.values():
        expected[row['path']].add(row_expression(row['field'], row['value']))
    assert len(new_allowlists) == len(expected) == 12
    for allow in new_allowlists:
        assert set(allow) == {'description', 'condition', 'regexTarget', 'paths', 'regexes'}
        assert allow['condition'] == 'AND' and allow['regexTarget'] == 'line'
        assert len(allow['paths']) == 1
        paths = [path for path in expected if allow['paths'][0] == '^' + literal(path) + '$']
        assert len(paths) == 1
        assert len(allow['regexes']) == len(expected[paths[0]])
        assert set(allow['regexes']) == expected.pop(paths[0])
    assert not expected
    report['sourceReview'] = {'findingsIndependentlyReclassified': len(findings), 'classCounts': dict(proof_counts),
                             'exactTriples': len(triples), 'exactPaths': 12, 'otherConfigUnchanged': True,
                             'allNewExceptionsEqualDerivedExactRows': True}
    (output / 'source-proofs.json').write_text(json.dumps(proofs, indent=2) + '\n')

    def scan(label, directory, config, base, head):
        native = output / (label + '-native.json')
        args = [str(binary), 'git', '--no-banner', '--no-color', '--redact=100', '--exit-code', '1',
                '--config', str(config), '--log-opts=' + base + '..' + head,
                '--report-format', 'json', '--report-path', str(native), str(directory)]
        with (output / (label + '.log')).open('wb') as log:
            status = subprocess.run(args, cwd=directory, env=env, stdout=log, stderr=subprocess.STDOUT).returncode
        raw = json.loads(native.read_text())
        normalized = [{k: f[k] for k in ['RuleID', 'File', 'StartLine', 'EndLine', 'StartColumn', 'EndColumn', 'Commit']} for f in raw]
        # Exact source values are already in the explicitly reviewed config.
        # The independent result needs positions/counts, not redacted source snippets.
        native.unlink()
        (output / (label + '-findings.json')).write_text(json.dumps(normalized, indent=2) + '\n')
        return {'exitCode': status, 'findingsCount': len(raw), 'command': args}, normalized

    base, head = findings_report['base'], findings_report['head']
    old_range, old_findings = scan('fixed-range-original', repo, original, base, head)
    new_range, new_findings = scan('fixed-range-candidate', repo, candidate, base, head)
    assert old_range['exitCode'] == 1 and old_range['findingsCount'] == 105
    assert {(f['Commit'], f['File'], f['StartLine']) for f in old_findings} == {(f['commit'], f['file'], f['startLine']) for f in findings}
    assert new_range['exitCode'] == 0 and not new_findings
    report['fixedRange'] = {'base': base, 'head': head, 'headTree': command(['git', 'rev-parse', head + '^{tree}'], repo),
                            'original': old_range, 'candidate': new_range}

    temp = Path(tempfile.mkdtemp(prefix='r05-independent-scanner-'))
    def git(*args):
        return command(['git', *args], temp)
    git('init', '--quiet')
    git('config', 'user.name', 'R05 Independent Synthetic Scanner Review')
    git('config', 'user.email', 'r05-independent@example.invalid')
    (temp / 'README.md').write_text('Disposable independent scanner review; public identifiers only.\n')
    git('add', 'README.md'); git('commit', '--quiet', '-m', 'baseline')
    control_base = git('rev-parse', 'HEAD')
    rows = sorted(triples.values(), key=lambda x: (x['path'], x['field'], x['value']))
    reviewed = set(triples)
    public_paths = sorted({row['path'] for row in rows})
    lines_by_path = defaultdict(list)
    cases = []
    def add(index, category, path, text, should_detect):
        assert not Path(path).is_absolute() and '..' not in Path(path).parts
        lines_by_path[path].append(text)
        cases.append({'caseId': str(index) + ':' + category, 'category': category, 'path': path,
                      'line': len(lines_by_path[path]), 'shouldDetect': should_detect})
    for i, row in enumerate(rows):
        path, field, value = row['path'], row['field'], row['value']
        extra_value = next(r['value'] for r in rows if r['kind'] == 'recomputed-file-sha256' and r['value'] != value)
        text = json.dumps(field) + ': ' + json.dumps(value)
        other = next(r['value'] for r in rows if r['kind'] == row['kind'] and (path, field, r['value']) not in reviewed)
        cross_path = next(p for p in public_paths if (p, field, value) not in reviewed)
        add(i, 'exact-public-row', path, text, False)
        add(i, 'same-value-other-field', path, '"apiKey": ' + json.dumps(value), True)
        add(i, 'different-reviewed-value', path, json.dumps(field) + ': ' + json.dumps(other), True)
        add(i, 'other-path', 'unreviewed/' + path, text, True)
        add(i, 'path-suffix', path + '.extra.json', text, True)
        add(i, 'other-allowlisted-path', cross_path, text, True)
        add(i, 'same-line-secret-after', path, text + ', "apiKey": ' + json.dumps(extra_value), True)
        add(i, 'same-line-secret-before', path, '"apiKey": ' + json.dumps(extra_value) + ', ' + text, True)
    for path, lines in lines_by_path.items():
        target = temp / path
        target.parent.mkdir(parents=True, exist_ok=True)
        target.write_text('\n'.join(lines) + '\n')
    git('add', '--all'); git('commit', '--quiet', '-m', 'independent public-value boundary cases')
    control_head = git('rev-parse', 'HEAD')
    old_control, old_raw = scan('controls-original', temp, original, control_base, control_head)
    new_control, new_raw = scan('controls-candidate', temp, candidate, control_base, control_head)
    assert old_control['exitCode'] == new_control['exitCode'] == 1
    old_by_position, new_by_position = defaultdict(list), defaultdict(list)
    for raw, by_position in [(old_raw, old_by_position), (new_raw, new_by_position)]:
        for finding in raw:
            assert finding['RuleID'] == 'generic-api-key'
            by_position[(finding['File'], finding['StartLine'])].append((finding['RuleID'], finding['StartColumn'], finding['EndColumn']))
    case_positions = {(case['path'], case['line']) for case in cases}
    assert len(case_positions) == len(cases) == 768
    assert set(old_by_position).issubset(case_positions) and set(new_by_position).issubset(case_positions)
    failed = []
    for case in cases:
        position = (case['path'], case['line'])
        old_matches, new_matches = sorted(old_by_position[position]), sorted(new_by_position[position])
        case['baselineMatches'] = len(old_matches)
        case['candidateMatches'] = len(new_matches)
        case['status'] = 'PASS' if old_matches and (old_matches == new_matches if case['shouldDetect'] else not new_matches) else 'FAIL'
        if case['category'].startswith('same-line-secret-') and len(old_matches) < 2:
            case['status'] = 'FAIL'
        if case['status'] != 'PASS':
            failed.append(case['caseId'])
    (output / 'control-cases.json').write_text(json.dumps(cases, indent=2) + '\n')
    report['independentControls'] = {'temporaryBase': control_base, 'temporaryHead': control_head,
                                     'positiveCases': 96, 'negativeCases': 672, 'categories': dict(Counter(c['category'] for c in cases)),
                                     'sameLineControlsPreserveBothDetectedMatches': not any(c['status'] != 'PASS' for c in cases if c['category'].startswith('same-line-secret-')),
                                     'original': old_control, 'candidate': new_control, 'failed': failed}
    assert not failed, 'At least one independent control failed its baseline or calibrated expectation'
    report['status'] = 'PASS'
except Exception as error:
    report['status'] = 'FAIL'
    report['errorType'] = type(error).__name__
    report['error'] = str(error) if isinstance(error, AssertionError) else 'See execution log; no source values copied into summary'
    raise
finally:
    if temp is not None:
        shutil.rmtree(temp)
    report['temporaryRepositoryRemoved'] = temp is None or not temp.exists()
    report['completedAt'] = datetime.now(timezone.utc).isoformat()
    (output / 'review.json').write_text(json.dumps(report, indent=2) + '\n')
    print(json.dumps({k: report[k] for k in ['status', 'scannerVersion', 'candidateConfigSha256', 'temporaryRepositoryRemoved']}))
