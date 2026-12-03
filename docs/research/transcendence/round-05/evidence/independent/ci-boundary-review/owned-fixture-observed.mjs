// Reproduce the existing T1 checks using only a newly created, owned PostgreSQL.
// Usage: JIUXIAO_TEST_PG_BIN=/absolute/pg/bin node t1-owned-boundary.mjs \
//   <absolute-main-root> <new-output-dir> <r03-boundary|r05-boundary>
// Build/install the selected checkout first. Never pass a production connection.
import assert from 'node:assert/strict';
import { spawn, execFileSync } from 'node:child_process';
import { once } from 'node:events';
import { appendFileSync, constants, existsSync } from 'node:fs';
import { access, mkdir, mkdtemp, realpath, rm, writeFile } from 'node:fs/promises';
import { createRequire } from 'node:module';
import { createServer } from 'node:net';
import { isAbsolute, join, resolve } from 'node:path';
import { setTimeout as delay } from 'node:timers/promises';

const [repoArg, outArg, mode, ...extra] = process.argv.slice(2);
assert.notEqual(process.env.NODE_ENV, 'production', 'T1_OWNED_FIXTURE_NONPRODUCTION_REQUIRED');
assert.ok(repoArg && isAbsolute(repoArg) && outArg && extra.length === 0 &&
  ['r03-boundary', 'r05-boundary'].includes(mode),
  'Usage: <absolute-main-root> <new-output-dir> <r03-boundary|r05-boundary>');
assert.ok(process.env.JIUXIAO_TEST_PG_BIN && isAbsolute(process.env.JIUXIAO_TEST_PG_BIN),
  'JIUXIAO_TEST_PG_BIN must be an absolute directory containing initdb and postgres');
const repo = await realpath(repoArg);
const bin = await realpath(process.env.JIUXIAO_TEST_PG_BIN);
for (const name of ['initdb', 'postgres']) await access(join(bin, name), constants.X_OK);
await access(join(repo, 'scripts/build/t1-authority-ci.mjs'));
await access(join(repo, 'apps/api/dist/index.js'));
// Atomic creation refuses an existing directory, file or symlink; no output is overwritten.
await mkdir(resolve(outArg));
const out = await realpath(resolve(outArg));
const log = join(out, 'run.log');
const evidenceDir = join(out, 'admission');
const env = Object.fromEntries(Object.entries(process.env).filter(([key]) =>
  /^(PATH|HOME|TMPDIR|TMP|TEMP|LD_LIBRARY_PATH)$/i.test(key)));
const children = [];
let cluster, interrupted;
const result = { format: 'transcendence-r05-owned-t1-boundary-v1', mode, repo, out,
  startedAt: new Date().toISOString(), commands: [], status: 'RUNNING' };
const record = value => { const text = String(value); appendFileSync(log, text); process.stdout.write(text); };
const git = (...args) => execFileSync('git', args, { cwd: repo, encoding: 'utf8' }).trim();

function stop(entry, signal) {
  if (entry.done || !entry.child.pid) return;
  try {
    // Each spawned group belongs to this helper, including the fixture's children.
    if (process.platform === 'win32') entry.child.kill(signal);
    else process.kill(-entry.child.pid, signal);
  } catch (error) { if (error.code !== 'ESRCH') throw error; }
}
function start(command, args, extraEnv = {}) {
  if (interrupted) throw Error('T1_OWNED_FIXTURE_INTERRUPTED: ' + interrupted);
  record('\nCOMMAND ' + JSON.stringify([command, ...args]) + '\n');
  const child = spawn(command, args, { cwd: repo, env: { ...env, ...extraEnv },
    detached: process.platform !== 'win32', stdio: ['ignore', 'pipe', 'pipe'] });
  const entry = { child, done: false };
  entry.finished = new Promise(resolveFinished => {
    child.once('error', error => { entry.error = error; });
    child.once('close', (code, signal) => {
      entry.done = true;
      resolveFinished({ code, signal, error: entry.error });
    });
  });
  child.stdout.on('data', record); child.stderr.on('data', record);
  children.push(entry);
  return entry;
}
async function run(command, args, extraEnv = {}) {
  const status = await start(command, args, extraEnv).finished;
  result.commands.push({ command: [command, ...args], code: status.code, signal: status.signal,
    ...(status.error ? { error: String(status.error) } : {}) });
  record('COMMAND_EXIT ' + JSON.stringify(status) + '\n');
  if (status.error) throw status.error;
  assert.equal(status.code, 0, 'Fixture command failed: ' + command);
}
const signalHandlers = new Map(['SIGINT', 'SIGTERM'].map(signal => {
  const handler = () => { interrupted = signal; for (const entry of children) stop(entry, 'SIGINT'); };
  process.once(signal, handler);
  return [signal, handler];
}));

await writeFile(log, 'Owned PostgreSQL T1 fixture; synthetic data; explicitly selected R03/R05 boundary mode.\n');
try {
  result.head = git('rev-parse', 'HEAD');
  result.tree = git('rev-parse', 'HEAD^{tree}');
  result.worktreeStatus = git('status', '--porcelain=v1', '--untracked-files=all');
  cluster = await mkdtemp(join(out, 'pg-'));
  const data = join(cluster, 'data');
  await run(join(bin, 'initdb'), ['-D', data, '-A', 'trust', '-U', 'postgres', '--no-locale', '-E', 'UTF8']);
  const listener = createServer(); listener.listen(0, '127.0.0.1'); await once(listener, 'listening');
  const port = listener.address().port; await new Promise(done => listener.close(done));
  const pg = start(join(bin, 'postgres'), ['-D', data, '-h', '127.0.0.1', '-p', String(port),
    '-c', 'unix_socket_directories=']);
  const require = createRequire(join(repo, 'apps/api/package.json'));
  const { Pool } = require('pg');
  const admin = new Pool({ connectionString: `postgresql://postgres@127.0.0.1:${port}/postgres`,
    connectionTimeoutMillis: 500, query_timeout: 2000 });
  try {
    let ready = false;
    for (let n = 0; n < 80 && !pg.done && !interrupted; n++) {
      try {
        const row = (await admin.query("SELECT version() AS version, current_setting('data_directory') AS directory, current_setting('transaction_isolation') AS isolation, current_user AS owner")).rows[0];
        assert.equal(await realpath(row.directory), await realpath(data));
        assert.equal(row.owner, 'postgres'); assert.equal(pg.done, false);
        result.database = row;
        record('DATABASE_IDENTITY ' + JSON.stringify(row) + '\n'); ready = true; break;
      } catch (error) { if (error?.code === 'ERR_ASSERTION') throw error; }
      await delay(100);
    }
    assert.ok(ready, 'Owned PostgreSQL did not start or its identity was not verified');
    // The original CI guard requires exactly this database name and loopback URL.
    await admin.query('CREATE DATABASE jiuxiao_test');
  } finally { await admin.end(); }
  const url = `postgresql://postgres@127.0.0.1:${port}/jiuxiao_test`;
  const dbEnv = { NODE_ENV: 'test', DATABASE_URL: url, TEST_DATABASE_URL: url };
  await run(process.execPath, ['scripts/assert-test-database.mjs'], dbEnv);
  await run('pnpm', ['--filter', '@jiuxiao/db', 'db:migrate'], dbEnv);
  await run(process.execPath, ['--import', "/workspace/scratch/914b19e157a8/r05-independent/observe-t1-host-processes.mjs", 'scripts/build/t1-authority-ci.mjs'], {
    ...dbEnv, T1_DEDICATED_LOCAL_CLUSTER: 'true', T1_ADMISSION_EVIDENCE_DIR: evidenceDir,
    ...(mode === 'r05-boundary' ? { T1_ADMISSION_R05_BOUNDARY: 'true' } : { T1_ADMISSION_R03_BOUNDARY: 'true' }),
  });
  if (interrupted) throw Error('T1_OWNED_FIXTURE_INTERRUPTED: ' + interrupted);
  result.status = 'PASS';
} catch (error) {
  result.status = 'FAIL'; result.error = String(error);
  record('FIXTURE_FAILED ' + String(error) + '\n');
  process.exitCode = 1;
} finally {
  try {
    for (const entry of children) stop(entry, 'SIGINT');
    await Promise.all(children.map(async entry => {
      if (entry.done) return;
      const timer = setTimeout(() => stop(entry, 'SIGKILL'), 5000);
      try { await entry.finished; } finally { clearTimeout(timer); }
    }));
    if (cluster) {
      await rm(cluster, { recursive: true, force: true });
      result.cleanup = { ownedClusterRemoved: !existsSync(cluster), directory: cluster };
      assert.equal(result.cleanup.ownedClusterRemoved, true);
      record('OWNED_CLUSTER_REMOVED\n');
    }
  } catch (error) {
    result.status = 'FAIL'; result.cleanupError = String(error); process.exitCode = 1;
    record('CLEANUP_FAILED ' + String(error) + '\n');
  }
  for (const [signal, handler] of signalHandlers) process.removeListener(signal, handler);
  result.completedAt = new Date().toISOString();
  await writeFile(join(out, 'result.json'), JSON.stringify(result, null, 2) + '\n');
  record('FIXTURE_RESULT ' + JSON.stringify({ status: result.status, mode, out,
    ownedClusterRemoved: result.cleanup?.ownedClusterRemoved }) + '\n');
}
