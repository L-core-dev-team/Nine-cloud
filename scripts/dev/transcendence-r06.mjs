#!/usr/bin/env node
/** Owned, disposable PostgreSQL + real API/Vite host. Never accepts an external DB URL. */
import assert from 'node:assert/strict';
import { execFileSync, spawn } from 'node:child_process';
import { createHash, randomBytes } from 'node:crypto';
import { once } from 'node:events';
import { access, mkdtemp, mkdir, readFile, readdir, realpath, rm, writeFile } from 'node:fs/promises';
import { createWriteStream } from 'node:fs';
import { createRequire } from 'node:module';
import { createServer } from 'node:net';
import { tmpdir } from 'node:os';
import { isAbsolute, join, relative, resolve, sep } from 'node:path';
import { setTimeout as delay } from 'node:timers/promises';

const root = resolve(import.meta.dirname, '../..');
const mode = process.argv[2] ?? '--verify';
assert.ok(['--verify', '--serve', '--integration', '--probe'].includes(mode), 'Use --verify, --serve, --integration or --probe');
assert.notEqual(process.env.NODE_ENV, 'production', 'Local candidate only');
const bin = process.env.JIUXIAO_TEST_PG_BIN;
assert.ok(bin && isAbsolute(bin), 'JIUXIAO_TEST_PG_BIN must be the absolute directory containing initdb and postgres');
for (const name of ['initdb', 'postgres']) await access(join(bin, name));
for(const name of ['JIUXIAO_R06_GENESIS_ROOT','JIUXIAO_R06_YINGJIE_ROOT']) {
  assert.ok(isAbsolute(process.env[name]??''),'Both local reviewed provider roots are required');
}
const out = resolve(process.argv[3] ?? 'test-results/transcendence-r06');
const probeArgs = process.argv.slice(4);
if (mode === '--probe') {
  assert.ok(probeArgs[0] && isAbsolute(probeArgs[0]) && /\.(mjs|cjs|js)$/.test(probeArgs[0]),
    'A probe requires an absolute local Node script path');
  await access(probeArgs[0]);
}
await mkdir(out, { recursive: true });
assert.equal((await readdir(out)).length, 0, 'Use a fresh output directory; preserve prior failures/evidence');
const require = createRequire(join(root, 'apps/api/package.json'));
const workspaceBindings = {};
for (const name of ['@jiuxiao/contracts', '@jiuxiao/domain', '@jiuxiao/content', '@jiuxiao/scene']) {
  const entry = await realpath(require.resolve(name));
  assert.ok(entry.startsWith(join(await realpath(root), 'packages') + sep), name + ' resolved outside this worktree');
  workspaceBindings[name] = entry;
}
const sha256 = value => createHash('sha256').update(value).digest('hex');
function gitIdentity(directory) {
  const git = args => execFileSync('git', args, { cwd: directory, encoding: 'utf8' }).trim();
  return { directory, head: git(['rev-parse', 'HEAD']), tree: git(['rev-parse', 'HEAD^{tree}']),
    trackedChanges: git(['status', '--short', '--untracked-files=no']) };
}
async function runtimeInputs() {
  const inputs = {};
  async function scan(directory) {
    for (const entry of (await readdir(directory, { withFileTypes: true })).sort((a, b) => a.name.localeCompare(b.name))) {
      const path = join(directory, entry.name);
      if (entry.isDirectory()) await scan(path);
      else if (entry.isFile()) inputs[relative(root, path)] = sha256(await readFile(path));
    }
  }
  for (const directory of ['apps/api/dist', 'packages/contracts/dist', 'packages/domain/dist', 'packages/content/dist', 'packages/scene/dist'])
    await scan(join(root, directory));
  for (const path of ['scripts/dev/transcendence-r06.mjs', 'tests/e2e/transcendence-r06.mjs', 'pnpm-lock.yaml'])
    inputs[path] = sha256(await readFile(join(root, path)));
  for (const [name, variable] of [['genesis', 'JIUXIAO_R06_GENESIS_ROOT'], ['visual', 'JIUXIAO_R06_YINGJIE_ROOT']])
    inputs[name + ':packages/runtime-r06/index.mjs'] = sha256(await readFile(join(process.env[variable], 'packages/runtime-r06/index.mjs')));
  return inputs;
}
// Do not inherit credentials, production connection settings, feature flags or model providers.
const env = Object.fromEntries(Object.entries(process.env).filter(([key]) =>
  /^(PATH|PATHEXT|SYSTEMROOT|WINDIR|COMSPEC|TEMP|TMP|TMPDIR|HOME|USERPROFILE|APPDATA|LOCALAPPDATA|LD_LIBRARY_PATH|FONTCONFIG_PATH)$/i.test(key)));
const children = new Set();
const streams = [];
function start(command, args, name, extraEnv = {}, cwd = root, ipc = false) {
  const log = createWriteStream(join(out, name + '.log'));
  streams.push(log);
  const child = spawn(command, args, { cwd, env: { ...env, ...extraEnv }, stdio: ['ignore', 'pipe', 'pipe', ...(ipc ? ['ipc'] : [])] });
  child.ownedListeners = new Set();
  child.on('message', message => { if (message?.kind === 'r06-owned-listener') child.ownedListeners.add(message.port); });
  child.stdout.pipe(log, { end: false });
  child.stderr.pipe(log, { end: false });
  child.once('error', error => { log.write(String(error)); });
  children.add(child);
  return child;
}
async function run(command, args, name, extraEnv = {}) {
  const child = start(command, args, name, extraEnv);
  const [code] = await once(child, 'exit');
  assert.equal(code, 0, name + ' failed; see ' + join(out, name + '.log'));
}
async function freePort() {
  const socket = createServer();
  socket.listen(0, '127.0.0.1');
  await once(socket, 'listening');
  const port = socket.address().port;
  await new Promise(resolve => socket.close(resolve));
  return port;
}
async function ready(url, child) {
  // A pre-existing service on a fixed port must never impersonate this process.
  const port = Number(new URL(url).port);
  for (let n = 0; n < 160 && child.exitCode === null; n++) {
    try { if (child.ownedListeners.has(port) && (await fetch(url, { signal: AbortSignal.timeout(500) })).ok) return; } catch {}
    await delay(125);
  }
  throw Error('Host not ready: ' + url + '; inspect logs');
}
const cluster = await mkdtemp(join(tmpdir(), 'jx-transcendence-r06-'));
// Test-only preload reports successful binds over this child's private IPC channel.
const listenerHook = join(cluster, 'listener-hook.mjs');
await writeFile(listenerHook, `import { Server } from 'node:net';
const listen = Server.prototype.listen;
Server.prototype.listen = function (...args) {
  this.once('listening', () => { const address = this.address();
    if (address && typeof address === 'object') process.send?.({ kind: 'r06-owned-listener', port: address.port });
  });
  return Reflect.apply(listen, this, args);
};\n`);
let interrupted = false;
const interrupt = () => { interrupted = true; for (const child of children) child.kill('SIGINT'); };
process.once('SIGINT', interrupt);
process.once('SIGTERM', interrupt);
const metadata = { mode, startedAt: new Date().toISOString(), node: process.version, nodeExecutable: process.execPath,
  status: 'RUNNING', main: gitIdentity(root), workspaceBindings,
  providers: { genesis: gitIdentity(process.env.JIUXIAO_R06_GENESIS_ROOT), visual: gitIdentity(process.env.JIUXIAO_R06_YINGJIE_ROOT) },
  candidateFlags: { JIUXIAO_PROLOGUE_V13_REVIEW: true, VITE_R06_EXPERIENCE: true },
  externalModel: 'NOT_RUN', newArtwork: 'NOT_RUN', humanPlaytest: 'NOT_RUN' };
try {
  const inputs = await runtimeInputs();
  metadata.runtimeInputSha256 = sha256(JSON.stringify(inputs));
  await writeFile(join(out, 'runtime-inputs.json'), JSON.stringify(inputs, null, 2) + '\n');
  await run(join(bin, 'initdb'), ['-D', join(cluster, 'data'), '-A', 'trust', '-U', 'postgres', '--no-locale', '-E', 'UTF8'], 'initdb');
  const port = await freePort();
  const pg = start(join(bin, 'postgres'), ['-D', join(cluster, 'data'), '-h', '127.0.0.1', '-p', String(port), '-c', 'unix_socket_directories='], 'postgres');
  const require = createRequire(join(root, 'apps/api/package.json'));
  const { Pool } = require('pg');
  const admin = new Pool({ connectionString: 'postgresql://postgres@127.0.0.1:' + port + '/postgres', connectionTimeoutMillis: 500 });
  try {
    let available = false;
    for (let n = 0; n < 80 && pg.exitCode === null; n++) {
      try {
        const row = (await admin.query("SELECT version() AS version, current_setting('data_directory') AS directory, current_user AS owner")).rows[0];
        assert.equal(resolve(row.directory), join(cluster, 'data'), 'Unexpected PostgreSQL process; refusing mutations');
        assert.equal(row.owner, 'postgres');
        assert.equal(pg.exitCode, null);
        metadata.postgres = row.version; available = true; break;
      } catch (error) { if (error?.code === 'ERR_ASSERTION') throw error; }
      await delay(125);
    }
    assert.ok(available, 'Owned PostgreSQL did not start');
    await admin.query('CREATE DATABASE jiuxiao_test_transcendencer06');
  } finally { await admin.end(); }
  const database = 'postgresql://postgres@127.0.0.1:' + port + '/jiuxiao_test_transcendencer06';
  const dbEnv = { NODE_ENV: 'test', DATABASE_URL: database, TEST_DATABASE_URL: database };
  await run(process.execPath, ['scripts/assert-test-database.mjs'], 'database-guard', dbEnv);
  await run('pnpm', ['--filter', '@jiuxiao/db', 'db:migrate'], 'migrate', dbEnv);
  if (mode === '--integration') {
    await run('pnpm', ['--filter', '@jiuxiao/api', 'test:integration'], 'integration', dbEnv);
  } else if (mode === '--probe') {
    // R03 independent probes use this same owned-database boundary. No external
    // database URL or caller credentials are forwarded into the child process.
    await run(process.execPath, probeArgs, 'probe', dbEnv);
  } else {
    const origin = 'http://127.0.0.1:15176', apiOrigin = 'http://127.0.0.1:18746';
    const api = start(process.execPath, ['--import', listenerHook, 'apps/api/dist/index.js'], 'api', {
      ...dbEnv, API_HOST: '127.0.0.1', API_PORT: '18746', AUTH_ENABLED: 'true', STORY_ARCHIVE_ENABLED: 'true',
      AUTH_PUBLIC_ORIGIN: origin, AUTH_SECRET: randomBytes(32).toString('hex'), AUTH_MAIL_FROM: 'r06@example.invalid',
      AUTH_MAILER: 'smtp', SMTP_URL: 'smtp://127.0.0.1:1',
      TURN_RULES_MODULE: join(root, 'apps/api/dist/services/p1-prologue-plugin.js'), JIUXIAO_PROLOGUE_V13_REVIEW: 'true',
      JIUXIAO_R06_GENESIS_ROOT:process.env.JIUXIAO_R06_GENESIS_ROOT,JIUXIAO_R06_YINGJIE_ROOT:process.env.JIUXIAO_R06_YINGJIE_ROOT,
    }, root, true);
    await ready(apiOrigin + '/ready', api);
    const web = start(process.execPath, ['--import', listenerHook, 'node_modules/vite/bin/vite.js', '--host', '127.0.0.1', '--port', '15176', '--strictPort'],
      'vite', { VITE_R06_EXPERIENCE:'true',VITE_JX_TIANGUANG: '1', JIUXIAO_API_TARGET: apiOrigin }, join(root, 'apps/web'), true);
    await ready(origin + '/api/auth/providers', web);
    console.log('Isolated R06 candidate: ' + origin + '/new?scene.tianguang=1');
    metadata.origin = origin;
    if (mode === '--verify') {
      await run(process.execPath, ['tests/e2e/transcendence-r06.mjs', out, origin], 'browser', {
        NODE_ENV:'test',
        PLAYWRIGHT_BROWSER_EXECUTABLE: process.env.PLAYWRIGHT_BROWSER_EXECUTABLE,
        PLAYWRIGHT_CHROMIUM_ARGS: process.env.PLAYWRIGHT_CHROMIUM_ARGS,
      });
    } else {
      const [code] = await Promise.race([once(api, 'exit'), once(web, 'exit')]);
      assert.ok(interrupted || code === 0, 'A local host process exited');
    }
  }
  metadata.runtimeInputSha256After = sha256(JSON.stringify(await runtimeInputs()));
  assert.equal(metadata.runtimeInputSha256After, metadata.runtimeInputSha256, 'Runtime inputs changed during verification');
  metadata.status = 'PASS';
} catch (error) {
  metadata.status = 'FAIL'; metadata.error = String(error);
  console.error(error);
  process.exitCode = 1;
} finally {
  for (const child of children) if (child.exitCode === null && child.signalCode === null) child.kill('SIGINT');
  await Promise.all([...children].map(async child => {
    if (child.exitCode !== null || child.signalCode !== null) return;
    await Promise.race([once(child, 'exit'), delay(5000)]);
    if (child.exitCode === null && child.signalCode === null) { child.kill('SIGKILL'); await once(child, 'exit'); }
  }));
  for (const stream of streams) stream.end();
  await rm(cluster, { recursive: true, force: true });
  metadata.ownedProcessesStopped = [...children].every(child => child.exitCode !== null || child.signalCode !== null);
  metadata.ownedClusterRemoved = true;
  metadata.completedAt = new Date().toISOString();
  await writeFile(join(out, 'host-result.json'), JSON.stringify(metadata, null, 2) + '\n');
  console.log(JSON.stringify(metadata));
}
