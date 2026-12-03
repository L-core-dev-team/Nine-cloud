"""Read-only forensic replay of the disclosed L4e.1 pilot. Never emit old texts."""
import hashlib
import json
import pathlib
import re
import subprocess
import sys
import zipfile

FROZEN_SHA = '6d4b360053138a81fcc36cb046c92de3a64de55c7325a676be586458ce654a9f'


def sha(value):
    return hashlib.sha256(value).hexdigest()


def main():
    source = pathlib.Path(sys.argv[1]).resolve()
    if sha(source.read_bytes()) != FROZEN_SHA:
        raise SystemExit("Unexpected pilot ZIP")
    with zipfile.ZipFile(source) as bundle:
        files = [item.filename for item in bundle.infolist() if not item.is_dir()]
        lines = bundle.read('00-index/SHA256SUMS.txt').decode('utf8').splitlines()
        assert len(files) == len(set(files)) == 140 and len(lines) == 138
        for line in lines:
            digest, name = line.split('  ', 1)
            assert sha(bundle.read(name)) == digest, name
        # Only the disclosed branch and those three matching product records leave this selector.
        source_input = json.loads(bundle.read('02-inputs/inputs.json'))
        tasks = source_input['pilot']['tasks']
        ids = {task['taskId'] for task in tasks}
        products = {key: source_input['product'][key] for key in ids}
        report = json.loads(bundle.read('07-analysis/unblinded-private.json'))
        grades = {row['rowId']: row for row in report['rows']}
        counts = dict.fromkeys(('N0', 'N1', 'N2'), 0)
        rows = []
        failed = []
        for index in range(1, 19):
            row = json.loads(bundle.read(f'04-journal/{index:02}.done.json'))
            response = json.loads(bundle.read(f'04-journal/{index:02}.response.json'))
            assert row['rowId'] == response['rowId'] and row['taskId'] in ids
            call = response['call']
            text = call['assistantText']
            grade = grades[row['rowId']]
            if row['deliverable'] and grade['fact']['verdict'] == 'CLEAR' and all(
                    item['overall'] >= 4 for item in grade['literary']):
                counts[row['arm']] += 1
            evidence = {
                'cell': index, 'arm': row['arm'], 'slot': row['slot'], 'nonWhitespace': len(re.sub(r'\s', '', row['prose'] or '')),
                'delivery': row['deliverable'], 'failure': row['failure'], 'finish': call['finishReason'],
                'responseSha256': call['responseSha256'], 'requestSha256': call['requestSha256'],
                'beat': (row['metrics'] or {}).get('directorBeat'), 'recalled': (row['metrics'] or {}).get('recalledSignals'),
            }
            if row['arm'] == 'N0':
                events = products[row['taskId']]['receipt']['decision']['events']
                evidence['eventPayloadKeys'] = [sorted(event['payload']) for event in events]
            if any(item['code'] == 'TRACE_MISSING' for item in row['findings']):
                match = re.search(r'<trace>([\s\S]*?)</trace>', text)
                assert match
                trace = json.loads(match[1])
                failed.append({'cell': index, 'text': text, 'statuses': [item['status'] for item in trace['playerAction']]})
            rows.append(evidence)

    worktree = pathlib.Path(__file__).resolve().parents[2]
    replay = subprocess.run(['node', str(worktree / 'scripts/narrative-n3/replay-pilot.mjs')],
                            cwd=worktree, input=json.dumps({'tasks': tasks, 'failed': failed}).encode('utf8'),
                            stdout=subprocess.PIPE, check=True)
    print(json.dumps({'zipSha256': FROZEN_SHA, 'manifestVerified': len(lines), 'rows': rows,
                      'strictDescriptiveFunnel': counts, **json.loads(replay.stdout)}, ensure_ascii=True, indent=2))


if __name__ == '__main__':
    main()
