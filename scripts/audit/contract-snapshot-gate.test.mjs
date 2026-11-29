import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { copyFileSync, mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import test from 'node:test';
import { SNAPSHOT_PATH, evaluateChangedFiles } from './contract-snapshot-gate.mjs';

test('an unchanged snapshot passes', () => {
  assert.equal(evaluateChangedFiles(['packages/contracts/src/save.ts']).ok, true);
});

test('a changed snapshot needs an ADR or migration note in the same range', () => {
  assert.equal(evaluateChangedFiles([SNAPSHOT_PATH, 'packages/contracts/src/save.ts']).ok, false);
  assert.equal(evaluateChangedFiles([SNAPSHOT_PATH, 'docs/execution/JX-VISION-02/ci-guards.md']).ok, false);
  assert.equal(evaluateChangedFiles([SNAPSHOT_PATH, 'docs/adr/0012-存档格式.md']).ok, true);
  assert.equal(evaluateChangedFiles([SNAPSHOT_PATH, 'docs/execution/JX-VISION-02/migrations/0031-x.md']).ok, true);
  assert.equal(evaluateChangedFiles([SNAPSHOT_PATH, 'packages/db/drizzle/0031_x.sql']).ok, true);
  assert.equal(evaluateChangedFiles([SNAPSHOT_PATH, 'packages/db/drizzle/meta/_journal.json']).ok, false);
});

test('the gate reads real Git paths and refuses unpaired changes and deleted snapshots', t => {
  const repo = mkdtempSync(join(tmpdir(), 'jx-contract-guard-'));
  t.after(() => rmSync(repo, { recursive: true, force: true }));
  const run = (tool, args) => spawnSync(tool, args, { cwd: repo, encoding: 'utf8', timeout: 30_000 });
  const git = (...args) => {
    const result = run('git', args);
    assert.equal(result.status, 0, result.stderr);
    return result.stdout.trim();
  };
  git('init', '--quiet');
  git('config', 'user.name', 'Synthetic CI fixture');
  git('config', 'user.email', 'fixture@example.invalid');
  git('config', 'commit.gpgsign', 'false');
  git('commit', '--quiet', '--allow-empty', '-m', 'Initial fixture');
  const base = git('rev-parse', 'HEAD');
  const script = 'scripts/audit/contract-snapshot-gate.mjs';
  for (const directory of ['scripts/audit', 'packages/contracts', 'docs/adr']) {
    mkdirSync(join(repo, directory), { recursive: true });
  }
  copyFileSync(new URL('./contract-snapshot-gate.mjs', import.meta.url), join(repo, script));
  const check = () => run(process.execPath, [script, '--base', base, '--head', 'HEAD']);
  writeFileSync(join(repo, SNAPSHOT_PATH), '{}\n');
  git('add', SNAPSHOT_PATH);
  git('commit', '--quiet', '-m', 'Change only the snapshot');
  const unpaired = check();
  assert.equal(unpaired.status, 1, unpaired.stderr);
  assert.match(unpaired.stderr, /without an ADR/);

  git('commit', '--quiet', '--allow-empty', '-m', 'An unrelated tip');
  assert.equal(run(process.execPath, [script, '--base', '0'.repeat(40), '--head', 'HEAD']).status, 1);

  const note = 'docs/adr/0012-存档格式.md';
  writeFileSync(join(repo, note), '# Synthetic compatibility note\n');
  git('add', note);
  git('commit', '--quiet', '-m', 'Record synthetic rationale');
  const paired = check();
  assert.equal(paired.status, 0, paired.stderr);
  assert.match(paired.stdout, /存档格式/);

  git('rm', '--quiet', SNAPSHOT_PATH);
  // The start revision for this test already contains the baseline snapshot.
  const beforeDelete = git('rev-parse', 'HEAD');
  git('commit', '--quiet', '-m', 'Delete the snapshot');
  const removed = run(process.execPath, [script, '--base', beforeDelete, '--head', 'HEAD']);
  assert.equal(removed.status, 1, removed.stderr);
  assert.match(removed.stderr, /snapshot deleted/);
});
