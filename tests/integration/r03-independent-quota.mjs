#!/usr/bin/env node
/**
 * Independent R03 PostgreSQL probe. Run only through an owned disposable test
 * database. The argv repository supplies its own built production modules.
 * No gameplay rule, reducer, SQL result or stored save is mocked. Query barriers
 * pause after real queries so pg_blocking_pids can establish the actual schedule.
 * Synthetic accounts, mail delivery callbacks and a test quota are fixtures;
 * they are not production policy approval, external mail, T1 or browser evidence.
 */
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { createHash, randomBytes, randomUUID } from 'node:crypto';
import { existsSync, readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { isAbsolute, resolve } from 'node:path';
import { setTimeout as delay } from 'node:timers/promises';
import { pathToFileURL } from 'node:url';

assert.equal(process.env.NODE_ENV, 'test', 'Independent probe requires NODE_ENV=test');
assert.ok(process.argv[2] && isAbsolute(process.argv[2]), 'Pass an absolute built repository root');
const repo = resolve(process.argv[2]);
const dbUrl = new URL(process.env.TEST_DATABASE_URL ?? 'invalid:');
assert.ok(['postgres:', 'postgresql:'].includes(dbUrl.protocol));
assert.ok(['127.0.0.1', 'localhost', '[::1]'].includes(dbUrl.hostname), 'Loopback test database only');
assert.match(dbUrl.pathname, /^\/jiuxiao_test(?:_[a-z0-9-]+)?$/i);
assert.equal(dbUrl.search + dbUrl.hash, '');
const require = createRequire(resolve(repo, 'apps/api/package.json'));
const { Pool } = require('pg');
const load = path => import(pathToFileURL(resolve(repo, path)).href);
const productionFiles = [
  'apps/api/src/services/account-save-lock.ts',
  'apps/api/src/services/postgres-cloud-save-repository.ts',
  'apps/api/src/services/postgres-server-turn.ts',
  'apps/api/src/services/npc-memory-turn-transaction.ts',
  'apps/api/src/services/server-turn.ts',
  'apps/api/src/services/prologue-v12-review-plugin.ts',
  'apps/api/src/services/prologue-v12-observation.ts',
  'apps/api/src/services/account-lifecycle.ts',
  'apps/api/src/services/story-archive.ts',
];
const files = [...productionFiles, ...productionFiles.map(path => path.replace('/src/', '/dist/').replace(/\.ts$/, '.js'))];
const fingerprints = () => Object.fromEntries(files.map(path => [path, existsSync(resolve(repo, path))
  ? createHash('sha256').update(readFileSync(resolve(repo, path))).digest('hex') : null]));
const startFiles = fingerprints();
const identity = {
  repository: repo,
  head: execFileSync('git', ['rev-parse', 'HEAD'], { cwd: repo, encoding: 'utf8' }).trim(),
  tree: execFileSync('git', ['rev-parse', 'HEAD^{tree}'], { cwd: repo, encoding: 'utf8' }).trim(),
  runtimeFiles: startFiles,
};
const [cloud, service, authority, turnRepo, turnService, runtimeModule, candidateModule, frozenModule, domain, lifecycleModule, auth, storyModule, views] = await Promise.all([
  load('apps/api/dist/services/postgres-cloud-save-repository.js'),
  load('apps/api/dist/services/cloud-save-service.js'),
  load('apps/api/dist/services/authoritative-game.js'),
  load('apps/api/dist/services/postgres-server-turn.js'),
  load('apps/api/dist/services/server-turn.js'),
  load('apps/api/dist/services/turn-runtime.js'),
  load('apps/api/dist/services/prologue-v12-review-plugin.js'),
  load('apps/api/dist/services/p1-prologue-plugin.js'),
  load('packages/domain/dist/index.js'),
  load('apps/api/dist/services/account-lifecycle.js'),
  load('apps/api/dist/services/email-auth.js'),
  load('apps/api/dist/services/story-archive.js'),
  load('apps/api/dist/services/player-world-view.js'),
]);
const { PolicyCloudSaveRepository } = await load('apps/api/dist/services/policy-cloud-save-repository.js');
const runtime = runtimeModule.prepareTurnRuntime(candidateModule.createPrologueV12ReviewPlugin(frozenModule.default));
assert.equal(runtime.rules.ruleVersion, 'prologue-v1.2-transcendence-r02-candidate');
const pool = new Pool({ connectionString: dbUrl.href, max: 12, connectionTimeoutMillis: 3000,
  statement_timeout: 8000, application_name: 'r03-independent-probe' });
const policy = totalBytes => ({
  version: 'r03-independent-synthetic-quota', expiresAt: '2099-01-01T00:00:00Z',
  // Repository policy injection is a test fixture, not a parsed/signed production policy.
  approvedBy: ['synthetic-probe-only'], maxSaves: 20, perSaveBytes: totalBytes, totalBytes,
  trashRetentionDays: 1, backupPolicy: 'owned-disposable-test-database-only',
});
const results = [];

function deferred() {
  let resolve;
  const promise = new Promise(done => { resolve = done; });
  return { promise, resolve };
}
function settled(promise) {
  let done = false;
  const result = promise.then(value => { done = true; return { status: 'fulfilled', value }; },
    reason => { done = true; return { status: 'rejected', reason }; });
  return { result, done: () => done };
}
function brief(outcome) {
  if (outcome.status === 'rejected') return { status: 'rejected', error: outcome.reason?.message,
    sqlstate: outcome.reason?.code ?? null };
  const value = outcome.value;
  return { status: 'fulfilled', result: value?.status ?? value?.kind ?? value,
    duplicate: value?.duplicate ?? null, revision: value?.receipt?.resultingRevision ?? null };
}
async function bounded(promise, label, milliseconds = 6500) {
  let timer;
  try { return await Promise.race([promise, new Promise((_, reject) => {
    timer = setTimeout(() => reject(Error('Timed out: ' + label)), milliseconds);
  })]); } finally { clearTimeout(timer); }
}
function observedPool(afterQuery) {
  const connected = deferred();
  const session = { pid: 0, connected: connected.promise };
  const wrapped = {
    query: pool.query.bind(pool),
    async connect() {
      const client = await pool.connect();
      session.pid = Number((await client.query('SELECT pg_backend_pid() AS pid')).rows[0].pid);
      connected.resolve();
      return new Proxy(client, { get(target, key) {
        if (key === 'query') return async (sql, values) => {
          const result = await target.query(sql, values);
          if (typeof sql === 'string') await afterQuery?.(sql.replace(/\s+/g, ' ').trim(), result);
          return result;
        };
        const value = Reflect.get(target, key);
        return typeof value === 'function' ? value.bind(target) : value;
      } });
    },
  };
  return { pool: wrapped, session };
}
async function waitBlockedOrFinished(session, operation, blocker) {
  await bounded(Promise.race([session.connected, operation.result]), 'second transaction connection');
  const deadline = Date.now() + 5000;
  while (!operation.done()) {
    const row = (await pool.query(`SELECT $2::int=ANY(pg_blocking_pids($1)) AS blocked,
      (SELECT wait_event FROM pg_stat_activity WHERE pid=$1) AS wait_event`, [session.pid, blocker])).rows[0];
    if (row.blocked) return { blockedByFirst: true, waitEvent: row.wait_event };
    assert.ok(Date.now() < deadline, 'Second operation neither completed nor waited on the first transaction');
    await delay(10);
  }
  return { blockedByFirst: false, completedBeforeRelease: true };
}
async function fixture(label) {
  const owner = randomUUID(), email = `${label}-${owner}@fixture.invalid`;
  await pool.query('INSERT INTO auth_accounts(id,email) VALUES($1,$2)', [owner, email]);
  const repo = new cloud.PostgresCloudSaveRepository(pool, true);
  const created = await new authority.AuthoritativeGameService(repo, runtime).create(owner, randomUUID(), {});
  assert.equal(created.status, 'created');
  return { owner, email, save: created.save, repo };
}
function action(save, kind, payload, key = randomUUID()) {
  return { saveId: save.saveId, actorId: save.state.playerId, branchId: 'root',
    expectedRevision: save.revision, idempotencyKey: key, kind, payload };
}
function turnServiceFor(db = pool, quota, fallback) {
  return new turnService.ServerTurnService(
    turnRepo.createPostgresServerTurnRepository(db, true, quota ? () => quota : undefined),
    runtime.rules, undefined, 10000, fallback,
  );
}
function archiveFor(owner, padding = 6000) {
  const prefix = createHash('sha256').update(owner).digest('hex').slice(0, 16);
  return { schemaVersion: 1, saveId: `archive-${prefix}-${randomUUID()}`, revision: 0,
    canonVersion: 'independent-archive-fixture', ruleVersion: 'independent-archive-fixture',
    memoryPolicyVersion: 'independent-archive-fixture', state: { playerId: 'synthetic-archive-player',
      locationId: 'synthetic-archive', elapsedMinutes: 0,
      facts: { archiveKind: 'local-untrusted-v1', localArchive: { name: 'R03 disposable fixture' }, padding: 'x'.repeat(padding) } } };
}
function archiveService(db = pool, quota = policy(1_000_000)) {
  return new service.CloudSaveService(new PolicyCloudSaveRepository(db, quota), true, true);
}
async function usage(owner) {
  return Number((await pool.query(`SELECT coalesce(sum(octet_length(snapshot::text)
    +coalesce(octet_length(memory_policy::text),0)+coalesce(octet_length(character_profile::text),0)),0)::int AS bytes
    FROM game_saves WHERE owner_id=$1`, [owner])).rows[0].bytes);
}
async function payloadBytes(save) {
  return Number((await pool.query(`SELECT (octet_length($1::jsonb::text)
    +coalesce(octet_length($2::jsonb::text),0))::int AS bytes`,
  [JSON.stringify(save.state), save.schemaVersion === 1 ? null : JSON.stringify(save.memoryPolicy)])).rows[0].bytes);
}
async function persisted(saveId) {
  return (await pool.query(`SELECT revision,snapshot,
    (SELECT count(*)::int FROM turn_requests WHERE save_id=$1) AS requests,
    (SELECT count(*)::int FROM turn_events WHERE save_id=$1) AS events,
    (SELECT count(*)::int FROM npc_authorized_observation_outbox WHERE save_id=$1) AS observations,
    (SELECT count(*)::int FROM npc_memory_observation_supersessions WHERE save_id=$1) AS supersessions,
    (SELECT count(*)::int FROM story_narratives WHERE save_id=$1) AS stories,
    (SELECT revision FROM npc_memory_journals WHERE save_id=$1) AS journal_revision,
    (SELECT payload FROM npc_memory_journals WHERE save_id=$1) AS journal
    FROM game_saves WHERE id=$1`, [saveId])).rows[0] ?? null;
}
function counts(row) {
  if (!row) return null;
  return Object.fromEntries(['revision', 'requests', 'events', 'observations', 'supersessions', 'stories', 'journal_revision'].map(key => [key, row[key]]));
}
function accepted(result) { assert.equal(result.status, 'accepted'); return result.receipt; }
async function check(name, run) {
  const evidence = {};
  try { await run(evidence); results.push({ name, status: 'PASS', evidence }); }
  catch (error) { results.push({ name, status: 'FAIL', evidence,
    error: { message: String(error?.message ?? error).slice(0, 2000), sqlstate: error?.code ?? null } }); }
  console.log(JSON.stringify({ case: results.at(-1) }));
}

try {
  const version = (await pool.query('SELECT version() AS version')).rows[0].version;
  for (const firstWriter of ['archive', 'turn']) await check(`Q: real v1.2 scan and archive, ${firstWriter} reads usage first`, async evidence => {
    const game = await fixture('quota'), other = await fixture('other-owner-control');
    const archive = archiveFor(game.owner);
    const intent = action(game.save, 'observe', { targetId: 'obj_ferry', method: 'scan' });
    const prepared = await domain.prepareTurn({ intent, save: game.save, decide: runtime.rules.decide, reduce: runtime.rules.reduce });
    assert.equal(prepared.status, 'prepared');
    const base = await usage(game.owner), growth = await payloadBytes(prepared.save) - await payloadBytes(game.save);
    const archiveBytes = await payloadBytes(archive);
    assert.ok(growth > 0 && archiveBytes > 0);
    const limit = base + Math.max(growth, archiveBytes) + Math.floor(Math.min(growth, archiveBytes) / 2);
    const quota = policy(limit);
    const reached = deferred(), release = deferred();
    let paused = false;
    const first = observedPool(async sql => {
      if (!paused && sql.startsWith('SELECT count(*)::int AS count') && sql.includes('sum(octet_length(snapshot::text)')) {
        paused = true; reached.resolve(); await release.promise;
      }
    });
    const second = observedPool();
    const archiveDb = firstWriter === 'archive' ? first.pool : second.pool;
    const turnDb = firstWriter === 'turn' ? first.pool : second.pool;
    const writeArchive = () => archiveService(archiveDb, quota).create(game.owner, archive);
    const writeTurn = () => turnServiceFor(turnDb, quota).execute(game.owner, intent);
    const op1 = settled(firstWriter === 'archive' ? writeArchive() : writeTurn());
    let op2;
    try {
      await bounded(Promise.race([reached.promise, op1.result.then(value => {
        if (!paused) throw Error('No usage barrier: ' + JSON.stringify(brief(value)));
      })]), 'first real usage SELECT');
      op2 = settled(firstWriter === 'archive' ? writeTurn() : writeArchive());
      evidence.schedule = await waitBlockedOrFinished(second.session, op2, first.session.pid);
      const otherResult = await bounded(turnServiceFor().execute(other.owner,
        action(other.save, 'observe', { targetId: 'obj_ferry', method: 'scan' })), 'different-owner real scan while first owner remains paused');
      accepted(otherResult);
      evidence.otherOwnerCompletedBeforeRelease = true;
    } finally { release.resolve(); await op1.result; if (op2) await op2.result; }
    assert.ok(op2, 'Second real operation must start');
    const outcomes = await Promise.all([op1.result, op2.result]);
    const stored = await persisted(game.save.saveId), finalBytes = await usage(game.owner);
    evidence.quota = { base, actualScanGrowth: growth, archiveBytes, limit, finalBytes };
    evidence.outcomes = outcomes.map(brief);
    evidence.gameplay = counts(stored);
    assert.ok(finalBytes <= limit, `Persisted account bytes ${finalBytes} exceeded quota ${limit}`);
    assert.equal(outcomes.filter(row => row.status === 'fulfilled').length, 1);
    assert.equal(outcomes.filter(row => row.status === 'rejected').length, 1);
    const failure = outcomes.find(row => row.status === 'rejected');
    assert.equal(failure.reason.message, firstWriter === 'archive' ? 'CLOUD_QUOTA_EXCEEDED' : 'CAPACITY_EXCEEDED');
    if (firstWriter === 'archive') {
      assert.deepEqual(counts(stored), { revision: 0, requests: 0, events: 0, observations: 0,
        supersessions: 0, stories: 0, journal_revision: null });
      assert.deepEqual(stored.snapshot, game.save.state);
    } else {
      assert.equal(stored.revision, 1); assert.equal(stored.requests, 1); assert.equal(stored.events, 1);
      assert.equal(stored.journal_revision, 1);
      assert.equal(await game.repo.getForOwner(game.owner, archive.saveId), null);
    }
  });

  await check('D: actual verified account deletion competes with archive-only replacement', async evidence => {
    const game = await fixture('delete-lock-order');
    const archive = archiveFor(game.owner, 32), archiveApi = archiveService();
    assert.equal((await archiveApi.create(game.owner, archive)).kind, 'created');
    // A real v1.2 turn gives deletion actual receipt/event/journal data to erase.
    accepted(await turnServiceFor().execute(game.owner,
      action(game.save, 'observe', { targetId: 'obj_ferry', method: 'scan' })));
    const token = randomBytes(32).toString('base64url'), sessionHash = auth.hashToken(token);
    await pool.query("INSERT INTO auth_sessions(token_hash,owner_id,expires_at) VALUES($1,$2,now()+interval '1 day')", [sessionHash, game.owner]);
    const mail = new Map();
    const secret = 'r03-independent-synthetic-account-secret'.repeat(2);
    const sent = async (address, code) => { mail.set(address, code); };
    const normalLifecycle = new lifecycleModule.AccountLifecycle(pool, sent, secret, 'r03-synthetic-test-policy', true);
    const begun = await normalLifecycle.begin(game.owner, sessionHash, 'delete');
    assert.equal((await normalLifecycle.verify(game.owner, sessionHash, begun.operationId, mail.get(game.email))).phase, 'ready');
    const reached = deferred(), release = deferred(); let paused = false;
    const replacement = observedPool(async sql => {
      if (!paused && sql.startsWith('SELECT revision, schema_version') && sql.includes('FROM game_saves') && sql.includes('FOR UPDATE')) {
        paused = true; reached.resolve(); await release.promise;
      }
    });
    const deletion = observedPool();
    const lifecycle = new lifecycleModule.AccountLifecycle(deletion.pool, sent, secret, 'r03-synthetic-test-policy', true);
    const next = { ...archive, revision: 1, state: { ...archive.state, elapsedMinutes: 1 } };
    const replace = settled(archiveService(replacement.pool).replace(game.owner, archive.saveId, 0, next));
    let erase;
    try {
      await bounded(Promise.race([reached.promise, replace.result.then(value => {
        if (!paused) throw Error('No archive row lock barrier: ' + JSON.stringify(brief(value)));
      })]), 'actual archive row lock');
      erase = settled(lifecycle.complete(game.owner, sessionHash, begun.operationId, 'DELETE_ACCOUNT'));
      evidence.schedule = await waitBlockedOrFinished(deletion.session, erase, replacement.session.pid);
    } finally { release.resolve(); await replace.result; if (erase) await erase.result; }
    assert.ok(erase);
    const outcomes = await Promise.all([replace.result, erase.result]);
    evidence.outcomes = outcomes.map(brief);
    evidence.remainingAccount = (await pool.query('SELECT 1 FROM auth_accounts WHERE id=$1', [game.owner])).rowCount;
    evidence.remainingSaves = (await pool.query('SELECT 1 FROM game_saves WHERE owner_id=$1', [game.owner])).rowCount;
    assert.equal(outcomes[0].status, 'fulfilled', 'Archive replacement must complete without a lock-order victim');
    assert.equal(outcomes[0].value.kind, 'updated');
    assert.equal(outcomes[1].status, 'fulfilled', 'Verified deletion must complete without a deadlock victim');
    assert.equal(outcomes[1].value.status, 'account_deleted');
    assert.equal(evidence.remainingAccount, 0); assert.equal(evidence.remainingSaves, 0);
  });

  await check('A: cancel a real NPC-memory turn after SQL writes, then retry/idempotency/rejection', async evidence => {
    const game = await fixture('cancel-atomicity'), normal = turnServiceFor();
    accepted(await normal.execute(game.owner, action(game.save, 'observe', { targetId: 'obj_ferry', method: 'scan' })));
    const before = await persisted(game.save.saveId), beforeSave = await game.repo.getForOwner(game.owner, game.save.saveId);
    const reached = deferred(), release = deferred(); let paused = false;
    const committing = observedPool(async sql => {
      if (!paused && sql.startsWith('INSERT INTO npc_memory_journals')) {
        paused = true; reached.resolve(); await release.promise;
      }
    });
    const intent = action(beforeSave, 'talk', { npcId: 'npc_cenjiu', utterance: '等风吹过。' });
    const cancel = new AbortController();
    const operation = settled(turnServiceFor(committing.pool).execute(game.owner, intent, false, cancel.signal));
    try {
      await bounded(Promise.race([reached.promise, operation.result.then(value => {
        if (!paused) throw Error('No journal insertion barrier: ' + JSON.stringify(brief(value)));
      })]), 'real pending journal insert');
      assert.deepEqual(await persisted(game.save.saveId), before, 'Uncommitted state must remain invisible to another PostgreSQL session');
      cancel.abort();
    } finally { release.resolve(); await operation.result; }
    const cancelled = await operation.result;
    evidence.cancelled = brief(cancelled);
    assert.equal(cancelled.status, 'rejected');
    assert.equal(cancelled.reason.message, 'TURN_CANCELLED_BEFORE_COMMIT');
    assert.deepEqual(await persisted(game.save.saveId), before, 'Rollback must remove snapshot, receipt, events and memory writes together');
    const lockAvailable = (await pool.query('SELECT pg_try_advisory_xact_lock(hashtextextended($1,874312)) AS available', [game.owner])).rows[0].available;
    assert.equal(lockAvailable, true);
    const retried = await normal.execute(game.owner, intent);
    const receipt = accepted(retried);
    assert.equal(retried.duplicate, false);
    const committed = await persisted(game.save.saveId);
    assert.equal(committed.revision, 2); assert.equal(committed.journal_revision, 2);
    assert.ok(committed.observations > before.observations, 'A real direct NPC interaction must create authorized memory evidence');
    const duplicate = await normal.execute(game.owner, intent);
    assert.equal(duplicate.status, 'accepted'); assert.equal(duplicate.duplicate, true);
    assert.deepEqual(duplicate.receipt, receipt);
    assert.deepEqual(await persisted(game.save.saveId), committed);
    const changed = await normal.execute(game.owner, { ...intent, payload: { ...intent.payload, utterance: '换一句话。' } });
    assert.equal(changed.status, 'idempotency_conflict');
    const stale = await normal.execute(game.owner, { ...intent, idempotencyKey: randomUUID() });
    assert.equal(stale.status, 'revision_conflict');
    assert.deepEqual(await persisted(game.save.saveId), committed);
    const current = await game.repo.getForOwner(game.owner, game.save.saveId);
    const rejected = await normal.execute(game.owner, action(current, 'observe', { targetId: 'obstacle_rockslide', method: 'scan' }));
    assert.equal(rejected.status, 'decision'); assert.equal(rejected.receipt.decision.status, 'rejected');
    const afterRejection = await persisted(game.save.saveId);
    assert.deepEqual(afterRejection.snapshot, committed.snapshot);
    assert.deepEqual(afterRejection.journal, committed.journal);
    assert.equal(afterRejection.events, committed.events);
    assert.equal(afterRejection.observations, committed.observations);
    assert.equal(afterRejection.requests, committed.requests + 1, 'A rejected decision intentionally stores its own receipt');
    evidence.before = counts(before); evidence.afterRetry = counts(committed); evidence.afterRejection = counts(afterRejection);
    evidence.ownerLockReleased = lockAvailable;
  });

  await check('S: actual delayed deterministic story write stays historical while v1.2 turns continue', async evidence => {
    const game = await fixture('story-concurrency');
    const archive = new storyModule.StoryArchive(pool);
    const rendering = deferred(), release = deferred();
    const oldIntent = action(game.save, 'observe', { targetId: 'obj_ferry', method: 'scan' });
    const fallback = async (receipt, context) => archive.retain(receipt, 'deterministic', async () => {
      if (receipt.idempotencyKey === oldIntent.idempotencyKey) { rendering.resolve(); await release.promise; }
      return runtime.narrativeFallback(receipt, context);
    });
    const turns = turnServiceFor(pool, undefined, fallback);
    const oldOperation = settled(turns.execute(game.owner, oldIntent, true));
    let currentReceipt, beforeLate;
    try {
      await bounded(Promise.race([rendering.promise, oldOperation.result.then(value => {
        throw Error('Old body did not reach its actual render barrier: ' + JSON.stringify(brief(value)));
      })]), 'post-commit deterministic story renderer');
      for (const [kind, payload] of [
        ['move', { destinationId: 'subloc_ferry_berm' }],
        ['combat', { targetId: 'npc_shuiyuya' }],
        ['observe', { targetId: 'obj_ferry', method: 'scan' }],
      ]) {
        const save = await game.repo.getForOwner(game.owner, game.save.saveId);
        currentReceipt = accepted(await bounded(turns.execute(game.owner, action(save, kind, payload), kind === 'observe'), 'new turn while old prose remains pending'));
      }
      const save = await game.repo.getForOwner(game.owner, game.save.saveId);
      beforeLate = views.worldView(save, currentReceipt);
      assert.equal(beforeLate.currentObservation.condition, 'ferry_clear');
      assert.equal((await persisted(game.save.saveId)).stories, 1);
      evidence.newRevisionBeforeOldBody = save.revision;
    } finally { release.resolve(); await oldOperation.result; }
    const old = await oldOperation.result;
    assert.equal(old.status, 'fulfilled'); accepted(old.value);
    assert.match(old.value.narrative.text, /尚未恢复通行|靠不上岸/);
    const latest = await game.repo.latestReceiptForOwner(game.owner, game.save.saveId);
    assert.deepEqual(latest, currentReceipt);
    assert.deepEqual(views.worldView(await game.repo.getForOwner(game.owner, game.save.saveId), latest), beforeLate);
    const rows = (await pool.query('SELECT revision,narrative_text FROM story_narratives WHERE save_id=$1 ORDER BY revision', [game.save.saveId])).rows;
    assert.deepEqual(rows.map(row => row.revision), [1, 4]);
    assert.match(rows[0].narrative_text, /尚未恢复通行|靠不上岸/);
    assert.match(rows[1].narrative_text, /不再搁浅|通行已经恢复/);
    evidence.storyRevisions = rows.map(row => row.revision);
    evidence.currentCondition = beforeLate.currentObservation.condition;
    evidence.gameplay = counts(await persisted(game.save.saveId));
  });

  assert.deepEqual(fingerprints(), startFiles, 'Production source/dist bytes changed while this probe ran');
  const failed = results.filter(result => result.status === 'FAIL').length;
  console.log(JSON.stringify({ probe: 'r03-independent-real-pg-v12-integration', identity, postgres: version,
    scope: 'Real PostgreSQL, actual v1.2 rules/ServerTurnService, archive-only service, account lifecycle, NPC memory transaction, deterministic StoryArchive; controlled after-query/render barriers; no HTTP/browser/T1/external model or mail',
    tested: results.length, passed: results.length - failed, failed, results,
    notRun: ['production', 'T1 plus v1.2 (entry refused)', 'ambiguous COMMIT transport failure', 'browser', 'real mail', 'human experience'],
  }, null, 2));
  process.exitCode = failed ? 1 : 0;
} finally { await pool.end(); }
