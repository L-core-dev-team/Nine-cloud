"""Review fixed findings and propose exact path/key/value allowlist rows.

This script writes only its new output directory. Applying the candidate config
to a repository is a separate, explicit step. No matched values are printed.
"""
from pathlib import Path
from collections import defaultdict, Counter
from datetime import datetime, timezone
import hashlib
import json
import re
import subprocess
import sys
import tomllib

repo, findings_file, original_file, output = map(lambda x: Path(x).resolve(), sys.argv[1:])
output.mkdir()
original = original_file.read_text()
report = json.loads(findings_file.read_text())
assert report['status'] == 'FINDINGS' and report['findingsCount'] == len(report['findings'])
uuid = re.compile(r'[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}')
triples, reviews, types = {}, [], Counter()
for finding in report['findings']:
    assert finding['ruleId'] == 'generic-api-key'
    assert finding['startLine'] == finding['endLine']
    content = subprocess.check_output(['git', 'show', finding['commit'] + ':' + finding['file']], cwd=repo)
    document = json.loads(content)
    line = content.decode().splitlines()[finding['startLine'] - 1]
    single = json.loads('{' + line.strip().rstrip(',') + '}')
    assert len(single) == 1
    key, value = next(iter(single.items()))
    assert isinstance(key, str) and isinstance(value, str)
    if key == 'idempotencyKey' and uuid.fullmatch(value):
        kind = 'public-receipt-uuid'
        paths = []
        def visit(node, path):
            if isinstance(node, dict):
                for field, item in node.items():
                    child = path + '.' + field
                    if field == key and item == value:
                        assert 'saveId' in node and 'resultingRevision' in node and 'decision' in node
                        paths.append(child)
                    visit(item, child)
            elif isinstance(node, list):
                for index, item in enumerate(node):
                    visit(item, path + '[' + str(index) + ']')
        visit(document, '$')
        assert paths
        proof = {'jsonReceiptPaths': paths}
    else:
        assert Path(finding['file']).name in {'runtime-files-before.json', 'runtime-files-after.json'}
        assert re.fullmatch(r'[0-9a-f]{64}', value)
        referent = (repo / key).resolve()
        assert referent.is_relative_to(repo) and referent.is_file()
        paths = []
        def visit_digest(node, path):
            if isinstance(node, dict):
                for field, item in node.items():
                    child = path + '.' + field
                    if field == key and item == value:
                        paths.append(child)
                    visit_digest(item, child)
            elif isinstance(node, list):
                for index, item in enumerate(node):
                    visit_digest(item, path + '[' + str(index) + ']')
        visit_digest(document, '$')
        assert paths
        assert hashlib.sha256(referent.read_bytes()).hexdigest() == value
        kind = 'recomputed-file-sha256'
        proof = {'referent': key, 'jsonDigestPaths': paths, 'currentFileBytesMatch': True}
    types[kind] += 1
    identity = (finding['file'], key, value)
    triples[identity] = {'path': finding['file'], 'field': key, 'value': value, 'kind': kind}
    reviews.append({**finding, 'classification': kind, 'matchedValue': 'WITHHELD',
                    'fileSha256': hashlib.sha256(content).hexdigest(), **proof})

def quote_regex(value):
    return re.sub(r'([.\\+*?\[\]^$(){}|])', r'\\\1', value)

by_path = defaultdict(list)
for triple in sorted(triples.values(), key=lambda item: (item['path'], item['field'], item['value'])):
    by_path[triple['path']].append(triple)
blocks = ['\n# R05 exact public-receipt UUIDs and recomputed source-file digests.\n'
          '# Review and adversarial controls: docs/research/transcendence/round-05/evidence/backend/gitleaks-calibration/REVIEW.md\n'
          '# Each exception binds one exact archive path AND a complete JSON key/value line.\n']
for path, rows in sorted(by_path.items()):
    block = ['[[rules.allowlists]]',
             'description = "R05 exact reviewed public identifier or file digest; see gitleaks-calibration/REVIEW.md"',
             'condition = "AND"', 'regexTarget = "line"',
             "paths = ['''^" + quote_regex(path) + "$''']", 'regexes = [']
    for row in rows:
        expression = r'^\s*' + quote_regex(json.dumps(row['field'])) + ': ' + quote_regex(json.dumps(row['value'])) + r',?\s*$'
        assert "'''" not in expression
        row['lineRegex'] = expression
        block.append("  '''" + expression + "''',")
    block += [']', '']
    blocks.append('\n'.join(block))
candidate = original + '\n'.join(blocks)
parsed = tomllib.loads(candidate)
old_parsed = tomllib.loads(original)
old_rule = next(rule for rule in old_parsed['rules'] if rule['id'] == 'generic-api-key')
new_rule = next(rule for rule in parsed['rules'] if rule['id'] == 'generic-api-key')
assert new_rule['allowlists'][:len(old_rule['allowlists'])] == old_rule['allowlists']
assert len(new_rule['allowlists']) - len(old_rule['allowlists']) == len(by_path)
(output / 'candidate-config.toml').write_text(candidate)
# This transient file contains public values needed by the controlled Git probe.
# It is deliberately not a published report; the committed config is the exact-value record.
(output / 'triples-runtime.json').write_text(json.dumps(list(triples.values()), indent=2) + '\n')
review = {'format': 'r05-exact-gitleaks-calibration-review-v1', 'reviewedAt': datetime.now(timezone.utc).isoformat(),
          'base': report['base'], 'head': report['head'], 'originalFindings': len(reviews),
          'findingClasses': dict(types), 'exactPaths': len(by_path), 'exactTriples': len(triples),
          'originalConfigSha256': hashlib.sha256(original.encode()).hexdigest(),
          'candidateConfigSha256': hashlib.sha256(candidate.encode()).hexdigest(),
          'newExceptionShape': 'exact path AND anchored complete JSON field/exact-value row',
          'pathOrRuleExclusionsAdded': [], 'matchedValuesPublishedInReport': False, 'findings': reviews}
(output / 'review.json').write_text(json.dumps(review, ensure_ascii=False, indent=2) + '\n')
print(json.dumps({key: review[key] for key in ['originalFindings', 'findingClasses', 'exactPaths', 'exactTriples']}))
