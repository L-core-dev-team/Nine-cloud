#!/usr/bin/env python3
"""Read-only research delivery checks; not application tests. Python 3.10+.
Usage: python verify-delivery.py <Nine-cloud> <Nine-cloud-Yingjie> <Nine-cloud-Genesis-of-Destiny>
Git may fetch missing blobs in partial clones; no provider, database or repository mutation.
"""
from pathlib import Path
import hashlib
import json
import re
import subprocess
import sys

base = Path(__file__).resolve().parent.parent
assert len(sys.argv) == 4, 'Provide three Git repositories, in the order documented above.'
repos = dict(zip(['Nine-cloud', 'Nine-cloud-Yingjie', 'Nine-cloud-Genesis-of-Destiny'], map(Path, sys.argv[1:])))
def git(repo, *args):
    return subprocess.check_output(['git', '-C', str(repos[repo]), *args], stderr=subprocess.PIPE)
def digest(data):
    return hashlib.sha256(data).hexdigest()

relative_links = 0
pinned_links = set()
for doc in sorted(base.glob('*.md')):
    text = doc.read_text()
    fences = [line for line in text.splitlines() if line.startswith('```')]
    assert len(fences) % 2 == 0, f'Unclosed code fence: {doc.name}'
    for target in re.findall(r'\]\(([^\s)]+)\)', text):
        if target.startswith(('https://', 'http://', 'mailto:')):
            match = re.match(r'https://github.com/L-core-dev-team/(Nine-cloud(?:-Yingjie|-Genesis-of-Destiny)?)/blob/([a-f0-9]{40})/([^#]+)', target)
            if match:
                pinned_links.add(match.groups())
            continue
        path, _, anchor = target.partition('#')
        resolved = (doc.parent / path).resolve() if path else doc
        assert resolved.is_file(), f'Missing relative target: {doc.name}: {target}'
        if anchor and re.fullmatch(r's\d\d|r06', anchor):
            expected = '## ' + (anchor.upper() if anchor.startswith('s') else anchor)
            assert expected in resolved.read_text().splitlines(), f'Missing anchor: {target}'
        relative_links += 1
    assert not re.search(r'[가-힣]', text), f'Unexpected Korean text: {doc.name}'
    assert '/workspace/' not in text, f'Local research path in published prose: {doc.name}'

for repo, sha, path in sorted(pinned_links):
    git(repo, 'cat-file', '-e', sha + ':' + path)

manifest = json.loads((base/'evidence/core-source-manifest.json').read_text())
for entry in manifest['entries']:
    data = git(entry['repo'], 'show', entry['commit'] + ':' + entry['path'])
    assert digest(data) == entry['sha256'], entry['path']
    assert len(data) == entry['bytes'], entry['path']

baseline = json.loads((base/'evidence/research-baselines.json').read_text())
for entry in baseline['sources']:
    assert git(entry['repo'], 'cat-file', '-t', entry['sha']).decode().strip() == 'commit'
main = (base/'OMEGA-PRO-FINAL-IMPLEMENTATION.md').read_text()
assert re.findall(r'^## (\d+)\.', main, re.M) == [str(n) for n in range(28)]
assert 'IMPLEMENTATION_MAX_AI_SUBAGENTS = 0' in main
assert 'const boundary = readGameMinute(afterPlayer.state)' in main
assert 'next.authorizedSupersessions' in main
assert 'afterPlayer.state.gameMinute' not in main
modules = (base/'PRO-MODULE-DECISIONS.md').read_text()
assert re.findall(r'^## M(\d\d) ', modules, re.M) == [f'{n:02d}' for n in range(1, 29)]
sources = (base/'PRO-SOURCES.md').read_text()
assert re.findall(r'^## S(\d\d)$', sources, re.M) == [f'{n:02d}' for n in range(1, 22)]
assert not re.search(r'LIBRARY_FILE_ID|TODO|TBD', '\n'.join(p.read_text() for p in base.glob('*.md')))

frozen = git('Nine-cloud', 'show', baseline['deliveryBase'] + ':docs/research/narrative-evolution/archive/g0/N3H-G0-DEV-FINAL-COMPARATIVE-VERDICT.md')
assert digest(frozen) == 'f93f42bda6f0f4e870b98045a876ed06b4f8350098284cd816d5ca67dd173d04'
files = json.loads((base/'evidence/deliverable-sha256.json').read_text())
for entry in files['files']:
    assert digest((base/entry['path']).read_bytes()) == entry['sha256'], entry['path']

print(json.dumps({
    'status': 'PASS',
    'scope': 'Research documentation integrity only, not Omega application acceptance',
    'mainSections': 28, 'moduleDecisions': 28, 'externalSources': 21,
    'relativeLinksChecked': relative_links, 'pinnedGithubPathsChecked': len(pinned_links),
    'coreSourceHashesChecked': len(manifest['entries']),
    'baselineCommitsChecked': len(baseline['sources']),
    'deliveryHashesChecked': len(files['files']),
    'frozenG0Sha256': digest(frozen),
}, ensure_ascii=False, indent=2))
