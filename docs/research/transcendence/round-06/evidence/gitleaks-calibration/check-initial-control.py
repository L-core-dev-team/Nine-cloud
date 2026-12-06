#!/usr/bin/env python3
"""Preserve and diagnose the initial negative fixture's upstream non-matches."""
import collections
import json
from pathlib import Path
import subprocess
import sys
import tempfile
from calibrate import HEAD, LINE, UUID, git, record_scan, sha

root, binary = map(lambda p: Path(p).resolve(), sys.argv[1:])
out = Path(__file__).resolve().parent
allowed = collections.defaultdict(set)
for r in json.loads((out / 'before.report.json').read_text()):
    blob = subprocess.check_output(['git', 'show', r['Commit'] + ':' + r['File']], cwd=root)
    allowed[r['File']].add(LINE.fullmatch(blob.decode().splitlines()[r['StartLine'] - 1]).groups())
previous = json.loads((out / 'initial-low-entropy-control-changed-value.report.json').read_text())
with tempfile.TemporaryDirectory(prefix='r06-initial-scanner-control-') as tmp:
    fixture = Path(tmp)
    config = fixture / 'original-config.toml'
    config.write_bytes(subprocess.check_output(['git', 'show', HEAD + ':.gitleaks.toml'], cwd=root))
    git(fixture, 'init', '--quiet')
    git(fixture, 'config', 'user.name', 'R06 synthetic scanner fixture')
    git(fixture, 'config', 'user.email', 'fixture@example.invalid')
    git(fixture, 'config', 'commit.gpgsign', 'false')
    git(fixture, 'commit', '--quiet', '--allow-empty', '-m', 'Empty fixture')
    base = git(fixture, 'rev-parse', 'HEAD').strip()
    for path in sorted(allowed):
        target = fixture / path
        target.parent.mkdir(parents=True, exist_ok=True)
        lines = []
        for field, value in sorted(allowed[path]):
            h = sha((path + field + value + 'changed-value').encode())
            value = (h[:8] + '-' + h[8:12] + '-4' + h[13:16] + '-8' + h[17:20] + '-' + h[20:32]) if UUID.fullmatch(value) else h
            lines.append('  ' + json.dumps(field) + ': ' + json.dumps(value) + ',')
        target.write_text('\n'.join(lines) + '\n')
        git(fixture, 'add', path)
    git(fixture, 'commit', '--quiet', '-m', 'Recreate initial synthetic negative control')
    head = git(fixture, 'rev-parse', 'HEAD').strip()
    code, observed = record_scan(binary, fixture, config, base + '..' + head, out, 'initial-control-original-config')
    def positions(rows):
        return {(x['File'], x['StartLine'], x['RuleID']) for x in rows}
    assert code == 1 and positions(observed) == positions(previous), 'new exceptions changed initial control detection'
    result = {'status': 'PASS', 'meaning': 'initial fixture non-matches also occur without R06 allowlists',
              'initialExpected': sum(map(len, allowed.values())), 'originalConfigDetected': len(observed),
              'calibratedConfigDetected': len(previous), 'findingPositionsEqual': True,
              'notAProductFailure': True, 'notEvidenceOfAllowlistWeakening': True}
    (out / 'initial-control-diagnostic.json').write_text(json.dumps(result, indent=2) + '\n')
    print(json.dumps(result))
