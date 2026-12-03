"""Independently test the two literal policy rows introduced by audit archiving.

No product or configuration edits. Preserve the previous R05 evidence as-is.
"""
from collections import defaultdict
from datetime import datetime, timezone
from pathlib import Path
import hashlib
import json
import os
import shutil
import subprocess
import sys
import tempfile
import tomllib

repo, binary, output = [Path(value).resolve() for value in sys.argv[1:]]
output.mkdir()
fixed = 'c7425162c94da34f5c3f05b6512cc8b7ae9b2214'
archive = 'docs/research/transcendence/round-05/evidence/backend/gitleaks-calibration/original-config.toml'
env = {k: v for k, v in os.environ.items() if k.upper() in {'PATH', 'HOME', 'TMPDIR', 'TMP', 'TEMP', 'LD_LIBRARY_PATH', 'LANG'}}
def git(directory, *args):
    return subprocess.check_output(['git', *args], cwd=directory, env=env).decode().strip()
def literal(text):
    return ''.join(('\\' if c in '.\\+*?[]^$(){}|' else '') + c for c in text)
hash_bytes = lambda value: hashlib.sha256(value).hexdigest()
old = subprocess.check_output(['git', 'show', fixed + ':.gitleaks.toml'], cwd=repo)
new = (repo / '.gitleaks.toml').read_bytes()
source = subprocess.check_output(['git', 'show', fixed + ':' + archive], cwd=repo)
assert hash_bytes(old) == '2bea626c1ac9bb445d75318c0f3a92a77891f05a3226507e57e9e422221c9717'
assert hash_bytes(source) == '111fadd4a81df19fd3ebfc0c640c068b09fd8a300a76afce73cd4f266d7bde94'
rows = [source.decode().splitlines()[number - 1].strip() for number in [31, 32]]
result = {'format': 'r05-independent-archived-policy-delta-v1', 'agent': '/root/r05_independent',
          'status': 'RUNNING', 'startedAt': datetime.now(timezone.utc).isoformat(),
          'priorConfigSha256': hash_bytes(old), 'candidateConfigSha256': hash_bytes(new),
          'originalArchivedConfigSha256': hash_bytes(source), 'sourceCommit': fixed, 'sourceLines': [31, 32],
          'scannerSha256': hash_bytes(binary.read_bytes()), 'scope': 'Only the new exact archive path / two literal policy rows; previous 12 paths / 96 JSON rows remain unchanged.'}
temporary = None
try:
    result['scannerVersion'] = subprocess.check_output([str(binary), 'version'], env=env, text=True).strip()
    assert result['scannerVersion'] == '8.30.1'
    before, after = tomllib.loads(old.decode()), tomllib.loads(new.decode())
    before_allow = before['rules'][0]['allowlists']
    after_allow = after['rules'][0]['allowlists']
    assert len(after_allow) == len(before_allow) + 1
    added = after_allow[-1]
    after['rules'][0]['allowlists'] = after_allow[:-1]
    assert before == after
    assert set(added) == {'description', 'condition', 'regexTarget', 'paths', 'regexes'}
    assert added['condition'] == 'AND' and added['regexTarget'] == 'line'
    assert added['paths'] == ['^' + literal(archive) + '$']
    assert len(added['regexes']) == 2
    assert set(added['regexes']) == {r'^\s*' + literal(row) + r'\s*$' for row in rows}
    result['deltaExactlyMatchesTwoArchivedPublicRows'] = True
    temporary = Path(tempfile.mkdtemp(prefix='r05-independent-policy-delta-'))
    old_path, new_path = temporary / 'before.toml', temporary / 'after.toml'
    old_path.write_bytes(old); new_path.write_bytes(new)
    fixtures = temporary / 'fixtures'; fixtures.mkdir()
    git(fixtures, 'init', '--quiet')
    git(fixtures, 'config', 'user.name', 'R05 independent policy scanner control')
    git(fixtures, 'config', 'user.email', 'r05-independent@example.invalid')
    (fixtures / 'README.md').write_text('Synthetic public policy controls.\n')
    git(fixtures, 'add', 'README.md'); git(fixtures, 'commit', '--quiet', '-m', 'baseline')
    base = git(fixtures, 'rev-parse', 'HEAD')
    extra = hashlib.sha256(b'R05 public, deliberately synthetic extra-field control').hexdigest()
    grouped, controls = defaultdict(list), []
    for number, row in enumerate(rows):
        variants = [
            ('exact-public-row', archive, row, False),
            ('different-path', 'unreviewed/' + archive, row, True),
            ('different-policy-value', archive, row.replace('r03-synthetic', 'r05-synthetic'), True),
            ('another-match-before', archive, '"apiKey": "' + extra + '", ' + row, True),
            ('another-match-after', archive, row + ' "apiKey": "' + extra + '"', True),
        ]
        for category, path, line, detect in variants:
            grouped[path].append(line)
            controls.append({'id': str(number) + ':' + category, 'category': category, 'path': path,
                             'line': len(grouped[path]), 'shouldDetect': detect})
    for path, lines in grouped.items():
        target = fixtures / path; target.parent.mkdir(parents=True, exist_ok=True)
        target.write_text('\n'.join(lines) + '\n')
    git(fixtures, 'add', '--all'); git(fixtures, 'commit', '--quiet', '-m', 'ten public policy boundary controls')
    head = git(fixtures, 'rev-parse', 'HEAD')
    counts = {}
    for label, config in [('before', old_path), ('after', new_path)]:
        raw_path = temporary / (label + '.json')
        args = [str(binary), 'git', '--no-banner', '--no-color', '--redact=100', '--exit-code', '1',
                '--config', str(config), '--log-opts=' + base + '..' + head,
                '--report-format', 'json', '--report-path', str(raw_path), str(fixtures)]
        with (output / (label + '.log')).open('wb') as log:
            status = subprocess.run(args, cwd=fixtures, env=env, stdout=log, stderr=subprocess.STDOUT).returncode
        raw = json.loads(raw_path.read_text())
        assert status == 1
        counts[label] = defaultdict(list)
        for f in raw:
            assert f['RuleID'] == 'generic-api-key'
            counts[label][(f['File'], f['StartLine'])].append((f['RuleID'], f['StartColumn'], f['EndColumn']))
        result[label] = {'exitCode': status, 'findingsCount': len(raw), 'command': args}
    for control in controls:
        position = control['path'], control['line']
        a, b = sorted(counts['before'][position]), sorted(counts['after'][position])
        assert a
        assert a == b if control['shouldDetect'] else not b
        if control['category'].startswith('another-match-'):
            assert len(a) == 2
        control['beforeMatches'], control['afterMatches'], control['status'] = len(a), len(b), 'PASS'
    assert len(controls) == 10
    result['controls'] = controls
    result['positiveCases'], result['negativeCases'] = 2, 8
    result['status'] = 'PASS'
except Exception as error:
    result['status'], result['errorType'] = 'FAIL', type(error).__name__
    raise
finally:
    if temporary:
        shutil.rmtree(temporary)
    result['temporaryRepositoryRemoved'] = temporary is None or not temporary.exists()
    result['completedAt'] = datetime.now(timezone.utc).isoformat()
    (output / 'review.json').write_text(json.dumps(result, indent=2) + '\n')
    print(json.dumps({k: result[k] for k in ['status', 'candidateConfigSha256', 'temporaryRepositoryRemoved']}))
