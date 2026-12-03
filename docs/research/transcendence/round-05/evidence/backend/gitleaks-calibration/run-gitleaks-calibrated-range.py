"""Run a fixed Git range with the installed scanner; emit only redacted metadata."""
from pathlib import Path
from datetime import datetime, timezone
import hashlib
import json
import os
import re
import subprocess
import sys
import time

name, repo_arg, base, head, output_arg, binary_arg, config_arg = sys.argv[1:]
repo, out, binary = Path(repo_arg).resolve(), Path(output_arg).resolve(), Path(binary_arg).resolve()
assert re.fullmatch(r'[a-z]+', name)
assert all(re.fullmatch(r'[0-9a-f]{40}', commit) for commit in (base, head))
git = lambda *args: subprocess.check_output(['git', *args], cwd=repo, text=True).strip()
assert git('merge-base', base, head) == base
env = {key: value for key, value in os.environ.items()
       if key.upper() in {'PATH', 'HOME', 'TMPDIR', 'TMP', 'TEMP', 'LD_LIBRARY_PATH', 'LANG'}}
version = subprocess.check_output([str(binary), 'version'], env=env, text=True).strip()
assert version == '8.30.1'
native_report = out / (name + '-native-report.json')
command = [str(binary), 'git', '--no-banner', '--no-color', '--redact=100',
           '--exit-code', '1', '--report-format', 'json', '--report-path', str(native_report),
           '--log-opts=' + base + '..' + head]
config = None
if config_arg != '-':
    config = Path(config_arg).resolve()
    command += ['--config', str(config)]
else:
    # These provider ranges intentionally use the pinned binary's default rules.
    assert not (repo / '.gitleaks.toml').exists()
assert not (repo / '.gitleaksignore').exists()
command.append(str(repo))
started = datetime.now(timezone.utc).isoformat()
t0 = time.monotonic()
with (out / ('gitleaks-' + name + '.log')).open('wb') as log:
    process = subprocess.run(command, cwd=repo, env=env, stdout=log, stderr=subprocess.STDOUT)
raw = json.loads(native_report.read_text()) if native_report.exists() else None
findings = None if raw is None else [{
    'ruleId': item.get('RuleID'), 'file': item.get('File'),
    'startLine': item.get('StartLine'), 'endLine': item.get('EndLine'),
    'commit': item.get('Commit'), 'fingerprint': item.get('Fingerprint'),
} for item in raw]
# Never publish matched values, source snippets, author emails, or native reports.
result = {
    'format': 'r05-fixed-range-gitleaks-v1', 'repository': name,
    'base': base, 'head': head, 'range': base + '..' + head,
    'headTree': git('rev-parse', head + '^{tree}'),
    'commitCount': int(git('rev-list', '--count', base + '..' + head)),
    'scannerVersion': version, 'scannerSha256': hashlib.sha256(binary.read_bytes()).hexdigest(),
    'config': 'upstream-default' if config is None else 'explicit exact-scope calibration config; content hash recorded',
    'configSha256': None if config is None else hashlib.sha256(config.read_bytes()).hexdigest(),
    'pathExclusionsAdded': [], 'baselineIgnoreFile': None,
    'startedAt': started, 'durationSeconds': round(time.monotonic() - t0, 3),
    'exitCode': process.returncode,
    'status': 'PASS' if process.returncode == 0 and findings == [] else
              'FINDINGS' if process.returncode == 1 and findings else 'ERROR',
    'findingsCount': None if findings is None else len(findings),
    'findings': findings,
    'scopeLimit': 'Only the fixed commit range; Git text diffs, not future commits or binary image semantics.',
    'command': command,
}
(out / ('gitleaks-' + name + '.json')).write_text(json.dumps(result, ensure_ascii=False, indent=2) + '\n')
print(json.dumps({key: result[key] for key in ['repository', 'status', 'exitCode', 'findingsCount', 'durationSeconds']}))
sys.exit(0 if result['status'] == 'PASS' else 1)
