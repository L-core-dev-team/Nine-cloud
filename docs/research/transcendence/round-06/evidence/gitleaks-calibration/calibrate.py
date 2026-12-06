#!/usr/bin/env python3
"""Narrow R06 false-positive calibration; never prints matched values.

Requires the fixed Git objects, original browser captures, built runtime files,
and the preserved redacted before.report.json. This is not a final-range scan.
"""
import argparse
import collections
import hashlib
import json
from pathlib import Path
import re
import subprocess
import tempfile

BASE = '2608cda256b157c54394993561111ce4f9539d3c'
HEAD = '8e74a5fd0d54bc633e3d0c0cbe553e2a7355768e'
ORIGINAL_CONFIG_SHA = 'd9eecea79006d2d131b6f10fb4ae5cf97d2435896fee0ea9df4d4f4e73f4866a'
UUID = re.compile(r'[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}')
LINE = re.compile(r'\s*"([^"]+)": "([^"]+)",?\s*')
SUFFIX = 'docs/research/transcendence/round-06/evidence/independent/supplement/'
FIXTURES = 'tests/fixtures/transcendence-r06/'
ORIGINS = {
    FIXTURES + 'experience-r01-aground.json': ('second', 'experience-r01-aground.json'),
    FIXTURES + 'experience-r04-blocked.json': ('second', 'experience-r04-blocked.json'),
    FIXTURES + 'experience-r07-clear.json': ('second', 'experience-r07-clear.json'),
    FIXTURES + 'experience-r10-clear-talk.json': ('second', 'experience-r10-clear-talk.json'),
    SUFFIX + 'wire-original-r01.json': ('first', 'experience-r01-aground.json'),
    SUFFIX + 'wire-original-r09.json': ('first', 'experience-r09-clear-observation.json'),
    SUFFIX + 'wire-original-r11.json': ('first', 'experience-r11-clear-talk.json'),
    SUFFIX + 'wire-second-r08.json': ('second', 'experience-r08-clear-observation.json'),
    SUFFIX + 'wire-second-r10.json': ('second', 'experience-r10-clear-talk.json'),
    SUFFIX + 'wire-r09-null-latest.json': ('first', 'experience-r09-clear-observation.json'),
    SUFFIX + 'wire-r09-opposing-prose.json': ('first', 'experience-r09-clear-observation.json'),
}
DIGEST_FILES = {
    'docs/research/transcendence/round-06/evidence/t1-revalidation/before-inputs.json',
    'docs/research/transcendence/round-06/evidence/t1-revalidation/after-inputs.json',
}
MUTATIONS = {SUFFIX + 'wire-r09-null-latest.json', SUFFIX + 'wire-r09-opposing-prose.json'}


def sha(data):
    return hashlib.sha256(data).hexdigest()


def run(args, cwd):
    return subprocess.run(args, cwd=cwd, capture_output=True, text=True, check=False)


def git(root, *args):
    result = run(['git', *args], root)
    if result.returncode:
        raise RuntimeError('Git command failed; no content echoed')
    return result.stdout


def receipts(doc):
    return [doc['game']['latestReceipt']] + [x['receipt'] for x in doc['story']['items']]


def record_scan(binary, root, config, log_opts, out, label):
    args = [str(binary), 'git', '--no-banner', '--redact', '--exit-code', '1',
            '--report-format', 'json', '--report-path', str(out / (label + '.report.json')),
            '--config', str(config), '--log-opts=' + log_opts, str(root)]
    p = run(args, root)
    (out / (label + '.stdout.log')).write_text(p.stdout)
    (out / (label + '.stderr.log')).write_text(p.stderr)
    report_path = out / (label + '.report.json')
    findings = json.loads(report_path.read_text()) if report_path.exists() else None
    if findings is None:
        raise RuntimeError('Scanner produced no report; no content echoed')
    metadata = {'command': args, 'exitCode': p.returncode, 'findings': len(findings),
                'reportSha256': sha(report_path.read_bytes())}
    (out / (label + '.run.json')).write_text(json.dumps(metadata, indent=2) + '\n')
    return p.returncode, findings


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument('--repo', required=True, type=Path)
    ap.add_argument('--captures', required=True, type=Path, help='Original test-results parent')
    ap.add_argument('--compiled-root', required=True, type=Path)
    ap.add_argument('--gitleaks', required=True, type=Path)
    args = ap.parse_args()
    root = args.repo.resolve()
    out = Path(__file__).resolve().parent
    binary = args.gitleaks.resolve()
    config = root / '.gitleaks.toml'
    version = run([str(binary), 'version'], root).stdout.strip()
    assert version == '8.30.1', 'wrong scanner version'
    assert git(root, 'rev-parse', 'HEAD').strip() == HEAD, 'calibration starting head changed'
    old = subprocess.check_output(['git', 'show', HEAD + ':.gitleaks.toml'], cwd=root)
    assert sha(old) == ORIGINAL_CONFIG_SHA, 'original config differs'
    assert config.read_bytes() == old, 'refuse to overwrite other config edits'
    findings = json.loads((out / 'before.report.json').read_text())
    assert len(findings) == 140, 'unexpected initial inventory'
    cache = {}
    reviewed = []
    allowed = collections.defaultdict(set)
    for item in findings:
        assert item['RuleID'] == 'generic-api-key', 'unreviewed scanner rule'
        key = (item['Commit'], item['File'])
        if key not in cache:
            cache[key] = subprocess.check_output(['git', 'show', key[0] + ':' + key[1]], cwd=root)
        blob = cache[key]
        raw_line = blob.decode().splitlines()[item['StartLine'] - 1]
        match = LINE.fullmatch(raw_line)
        assert match, 'finding is not a complete JSON string entry'
        field, value = match.groups()
        doc = json.loads(blob)
        detail = {'file': key[1], 'commit': key[0], 'line': item['StartLine'],
                  'rule': item['RuleID'], 'field': field, 'valueSha256': sha(value.encode()),
                  'lineSha256': sha(raw_line.encode()), 'fileSha256': sha(blob)}
        if key[1] in ORIGINS:
            assert field == 'idempotencyKey' and UUID.fullmatch(value), 'not a public receipt UUID'
            journey, name = ORIGINS[key[1]]
            capture_path = args.captures / ('r06-browser-' + journey) / name
            capture_bytes = capture_path.read_bytes()
            capture = json.loads(capture_bytes)
            assert receipts(doc) == receipts(capture), 'receipt changed from real capture'
            assert value in [r['idempotencyKey'] for r in receipts(capture)], 'UUID not in capture receipts'
            exact_capture = blob == capture_bytes
            assert exact_capture or key[1] in MUTATIONS, 'unexpected fixture bytes'
            detail.update(category='public-receipt-uuid', origin=str(capture_path),
                          originSha256=sha(capture_bytes), exactCapture=exact_capture,
                          allReceiptsUnchanged=True)
        elif key[1] in DIGEST_FILES:
            assert re.fullmatch(r'[0-9a-f]{64}', value), 'not a digest'
            assert doc['compiledAndTestInputs'][field] == value, 'not in compiled input map'
            source = args.compiled_root / field
            assert sha(source.read_bytes()) == value, 'file digest did not recompute'
            detail.update(category='recomputed-file-sha256', origin=str(source),
                          bytes=source.stat().st_size, recomputed=True,
                          capturedHead=doc['head'])
        else:
            raise RuntimeError('Unreviewed finding path; stop without echoing matched value')
        reviewed.append(detail)
        allowed[key[1]].add((field, value))
    categories = dict(collections.Counter(x['category'] for x in reviewed))
    provenance = {'base': BASE, 'head': HEAD, 'gitleaksVersion': version,
                  'findings': len(reviewed), 'categories': categories,
                  'uniquePathKeyValueLines': sum(map(len, allowed.values())),
                  'files': len(allowed), 'reviewed': reviewed}
    (out / 'provenance.json').write_text(json.dumps(provenance, indent=2) + '\n')
    additions = ['\n# R06 exact public receipt UUIDs and recomputed compiled-file digests.',
                 '# Evidence and negative controls: docs/research/transcendence/round-06/evidence/gitleaks-calibration/REVIEW.md',
                 '# Only generic-api-key; each exact path AND complete exact JSON key/value line.\n']
    def escape(value):
        return re.sub(r'([.\^$*+?{}\[\]\\|()])', r'\\\1', value)
    for path in sorted(allowed):
        additions.extend(['[[rules.allowlists]]',
                          'description = "R06 exact reviewed public receipt identifier or recomputed file digest"',
                          'condition = "AND"', 'regexTarget = "line"',
                          "paths = ['''^" + escape(path) + "$''']", 'regexes = ['])
        for field, value in sorted(allowed[path]):
            additions.append("  '''^\\s*\"" + escape(field) + '\": \"' + escape(value) + "\",?\\s*$''',")
        additions.extend([']', ''])
    config.write_bytes(old + ('\n'.join(additions).rstrip() + '\n').encode())
    assert config.read_bytes().startswith(old), 'existing rules altered'
    rc, remaining = record_scan(binary, root, config, BASE + '..' + HEAD, out, 'after')
    assert rc == 0 and not remaining, 'calibrated range still has findings'
    cases = []
    # Every new exact path/key/value line gets all three counterexamples, rather
    # than one representative file standing in for a whole directory.
    for mode in ['exact-reviewed-lines', 'changed-value', 'changed-field', 'changed-path']:
        with tempfile.TemporaryDirectory(prefix='r06-secret-control-') as tmp:
            fixture = Path(tmp)
            git(fixture, 'init', '--quiet')
            git(fixture, 'config', 'user.name', 'R06 synthetic scanner fixture')
            git(fixture, 'config', 'user.email', 'fixture@example.invalid')
            git(fixture, 'config', 'commit.gpgsign', 'false')
            git(fixture, 'commit', '--quiet', '--allow-empty', '-m', 'Empty fixture')
            base = git(fixture, 'rev-parse', 'HEAD').strip()
            expected = set()
            for path in sorted(allowed):
                actual_path = path + '.negative-control.json' if mode == 'changed-path' else path
                target = fixture / actual_path
                target.parent.mkdir(parents=True, exist_ok=True)
                lines = []
                for field, value in sorted(allowed[path]):
                    if mode == 'changed-value':
                        # A random short UUID can fall below the scanner's own
                        # entropy/heuristic filters. Balanced inert hex fixtures
                        # exercise the allowlist boundary deterministically.
                        order = sorted('0123456789abcdef', key=lambda c: sha((path + field + value + mode + c).encode()))
                        h = ''.join(order + list(reversed(order)))
                        value = (h[:8] + '-' + h[8:12] + '-4' + h[13:16] + '-8' + h[17:20] + '-' + h[20:32]) if UUID.fullmatch(value) else h * 2
                    if mode == 'changed-field':
                        field = 'apiKey'
                    lines.append('  ' + json.dumps(field) + ': ' + json.dumps(value) + ',')
                    expected.add((actual_path, len(lines)))
                target.write_text('\n'.join(lines) + '\n')
            git(fixture, 'add', '.')
            git(fixture, 'commit', '--quiet', '-m', 'Synthetic boundary case ' + mode)
            head = git(fixture, 'rev-parse', 'HEAD').strip()
            code, observed = record_scan(binary, fixture, config, base + '..' + head, out, 'control-' + mode)
            actual = {(x['File'], x['StartLine']) for x in observed if x['RuleID'] == 'generic-api-key'}
            if mode == 'exact-reviewed-lines':
                assert code == 0 and not observed, 'exact reviewed lines were not narrowly admitted'
            else:
                assert code == 1 and actual == expected, 'one or more mutated entries escaped detection'
            cases.append({'case': mode, 'exitCode': code, 'expectedFindingLines': 0 if mode == 'exact-reviewed-lines' else len(expected),
                          'actualFindingLines': len(actual), 'allEntriesMatchedExpectation': True})
    result = {'status': 'PASS', 'scope': 'calibration only, not final complete published range',
              'base': BASE, 'head': HEAD, 'gitleaksVersion': version,
              'originalFindings': len(findings), 'remainingFindingsSameRange': 0,
              'exceptionPaths': len(allowed), 'uniquePathKeyValueLines': sum(map(len, allowed.values())),
              'configBeforeSha256': sha(old), 'configAfterSha256': sha(config.read_bytes()),
              'categories': categories, 'controls': cases}
    (out / 'result.json').write_text(json.dumps(result, indent=2) + '\n')
    print(json.dumps(result, indent=2))


if __name__ == '__main__':
    main()
