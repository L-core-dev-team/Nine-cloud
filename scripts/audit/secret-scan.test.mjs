import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { copyFileSync, mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import test from 'node:test';

const sourceRoot = resolve(import.meta.dirname, '../..');

test('the real scanner accepts clean commits and rejects a synthetic credential without echoing it', t => {
  const root = mkdtempSync(join(tmpdir(), 'jx-credential-guard-'));
  t.after(() => rmSync(root, { recursive: true, force: true }));
  const run = (tool, ...args) => spawnSync(tool, args, { cwd: root, encoding: 'utf8', timeout: 30_000 });
  const git = (...args) => {
    const result = run('git', ...args);
    assert.equal(result.status, 0, 'isolated Git command succeeded');
    return result.stdout.trim();
  };
  git('init', '--quiet');
  git('config', 'user.name', 'Synthetic CI fixture');
  git('config', 'user.email', 'fixture@example.invalid');
  git('config', 'commit.gpgsign', 'false');
  git('commit', '--quiet', '--allow-empty', '-m', 'Fixture baseline');
  const base = git('rev-parse', 'HEAD');
  const script = 'scripts/audit/secret-scan.mjs';
  mkdirSync(join(root, 'scripts', 'audit'), { recursive: true });
  for (const file of ['.gitleaks.toml', script]) copyFileSync(resolve(sourceRoot, file), join(root, file));
  const scan = () => run(process.execPath, script, '--base', base, '--head', 'HEAD');
  writeFileSync(join(root, 'fixture.txt'), 'Ordinary fixture contents\n');
  git('add', 'fixture.txt');
  git('commit', '--quiet', '-m', 'Add ordinary synthetic data');
  const clean = scan();
  assert.equal(clean.status, 0, clean.stdout + clean.stderr);
  assert.match(clean.stdout, /Secret scan passed/);

  // Construct an inert matching value only in the ephemeral fixture repository.
  const value = ['ghp', 'h12JT84bgQX6AX2bx5hz8jmPZAY29BvrQvfs'].join('_');
  writeFileSync(join(root, 'fixture.txt'), 'github_token = "' + value + '"\n');
  git('add', 'fixture.txt');
  git('commit', '--quiet', '-m', 'Add a synthetic negative test');
  const failed = scan();
  const output = failed.stdout + failed.stderr;
  assert.equal(failed.status, 1, 'guard exits nonzero');
  assert.ok(!output.includes(value), 'synthetic credential was redacted');
  assert.match(output, /leaks found: 1/);
  assert.match(output, /Secret scan failed/);

  git('commit', '--quiet', '--allow-empty', '-m', 'Clean tip following the negative fixture');
  const newRef = run(process.execPath, script, '--base', '0'.repeat(40), '--head', 'HEAD');
  assert.equal(newRef.status, 1, 'first push scans all reachable commits');
  assert.ok(!(newRef.stdout + newRef.stderr).includes(value));

  const missingBase = 'unresolvable-baseline-' + process.pid;
  const badBase = spawnSync(process.execPath, [script, '--head', 'HEAD'], {
    cwd: root, encoding: 'utf8', env: { ...process.env, SECRET_SCAN_BASE: missingBase },
  });
  assert.equal(badBase.status, 1);
  assert.match(badBase.stderr, /base commit is not available/);
  assert.ok(!(badBase.stderr + badBase.stdout).includes(missingBase));

  const missingExecutable = 'synthetic-private-environment-value-' + process.pid;
  const badTool = spawnSync(process.execPath, [script, '--base', base, '--head', 'HEAD'], {
    cwd: root, encoding: 'utf8', env: { ...process.env, GITLEAKS_BIN: missingExecutable },
  });
  assert.equal(badTool.status, 1);
  assert.ok(!(badTool.stderr + badTool.stdout).includes(missingExecutable));
});

test('R02 evidence exception is limited to its rule, exact paths and whole UUID request-ID lines', t => {
  const root = mkdtempSync(join(tmpdir(), 'jx-r02-credential-boundary-'));
  t.after(() => rmSync(root, { recursive: true, force: true }));
  const run = (tool, ...args) => spawnSync(tool, args, { cwd: root, encoding: 'utf8', timeout: 30_000 });
  const git = (...args) => {
    const result = run('git', ...args);
    assert.equal(result.status, 0, 'isolated Git command succeeded');
    return result.stdout.trim();
  };
  git('init', '--quiet');
  git('config', 'user.name', 'Synthetic CI fixture');
  git('config', 'user.email', 'fixture@example.invalid');
  git('config', 'commit.gpgsign', 'false');
  git('commit', '--quiet', '--allow-empty', '-m', 'Fixture baseline');
  const script = 'scripts/audit/secret-scan.mjs';
  mkdirSync(join(root, 'scripts', 'audit'), { recursive: true });
  for (const file of ['.gitleaks.toml', script]) copyFileSync(resolve(sourceRoot, file), join(root, file));
  const evidence = 'docs/research/transcendence/round-02/evidence/';
  // Inert fixed high-entropy fixtures: no live account or credential exists.
  const requestId = ['49f3a2c7', 'd810', '4a65', 'b928', 'ef016b7c35d2'].join('-');
  const nonUuid = ['a9N4cx8D7tF2', 'k6Q3bH5wR0mP1sV9'].join('');
  const providerToken = ['ghp', 'h12JT84bgQX6AX2bx5hz8jmPZAY29BvrQvfs'].join('_');
  const line = '  "idempotencyKey": "' + requestId + '",\n';
  const cases = [
    ...['final-browser', 'browser-first-dom-whitespace-fail', 'browser-intermediate-before-label-review']
      .map(name => ({ name: 'known receipt file ' + name, file: evidence + name + '.json', text: line, status: 0 })),
    { name: 'another field in same file', file: evidence + 'final-browser.json', text: '"api_key": "' + requestId + '"\n', status: 1 },
    { name: 'non UUID value', file: evidence + 'final-browser.json', text: '"idempotencyKey": "' + nonUuid + '"\n', status: 1 },
    { name: 'another path', file: evidence + 'another-browser.json', text: line, status: 1 },
    { name: 'extra field on same line', file: evidence + 'final-browser.json', text: line.trim() + ' "api_key": "' + nonUuid + '"\n', status: 1 },
    { name: 'another credential rule in same file', file: evidence + 'final-browser.json', text: line + '"github_token": "' + providerToken + '"\n', status: 1 },
  ];
  for (const entry of cases) {
    const base = git('rev-parse', 'HEAD');
    mkdirSync(resolve(root, entry.file, '..'), { recursive: true });
    writeFileSync(join(root, entry.file), entry.text);
    git('add', entry.file);
    git('commit', '--quiet', '--allow-empty', '-m', 'Synthetic boundary: ' + entry.name);
    const result = run(process.execPath, script, '--base', base, '--head', 'HEAD');
    assert.equal(result.status, entry.status, entry.name);
    for (const value of [requestId, nonUuid, providerToken]) {
      assert.ok(!(result.stdout + result.stderr).includes(value), 'scanner output remains redacted');
    }
  }
});
