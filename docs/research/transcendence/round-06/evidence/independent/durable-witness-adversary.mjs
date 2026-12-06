#!/usr/bin/env node
/** Independent R06 adversary: real PG / legal talks / durable heads / competing CAS.
 * No direct inserts or edits to game events, observations, receipts or journals.
 */
import assert from 'node:assert/strict';
import { createHash, randomUUID } from 'node:crypto';
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import { createRequire } from 'node:module';
import { dirname, isAbsolute, resolve } from 'node:path';
import { pathToFileURL } from 'node:url';

assert.equal(process.env.NODE_ENV, 'test');
const [rootArg, outputArg, expectedHead] = process.argv.slice(2);
assert.ok(isAbsolute(rootArg ?? '') && isAbsolute(outputArg ?? ''));
assert.match(expectedHead ?? '', /^[0-9a-f]{40}$/);
const root = resolve(rootArg), output = resolve(outputArg), database = new URL(process.env.TEST_DATABASE_URL ?? 'invalid:');
assert.ok(['postgres:', 'postgresql:'].includes(database.protocol));
assert.ok(['localhost', '127.0.0.1', '[::1]'].includes(database.hostname));
assert.match(database.pathname, /^\/jiuxiao_test(?:_[a-z0-9-]+)?$/i);
assert.equal(database.hash + database.search, '');
const { Pool } = createRequire(resolve(root, 'apps/api/package.json'))('pg');
const pool = new Pool({ connectionString: database.href, max: 6, connectionTimeoutMillis: 4000,
  statement_timeout: 20000, application_name: 'r06-independent-durable-witness' });
const digest = value => createHash('sha256').update(value).digest('hex');
const git = (...args) => execFileSync('git', args, { cwd: root, encoding: 'utf8' }).trim();
const tracked = ['apps/api/src/services/prologue-v13-review-plugin.ts', 'apps/api/src/services/r06-ferry-witness.ts',
  'apps/api/src/services/r06-memory-policy.ts', 'apps/api/src/services/server-turn.ts',
  'apps/api/src/services/npc-memory-turn-transaction.ts', 'apps/api/src/services/postgres-server-turn.ts',
  'apps/api/src/services/narrative-memory-context.ts', 'packages/domain/src/memory/narrative-evidence.ts',
  'packages/domain/src/memory/turn-journal.ts', 'packages/domain/src/event-log.ts',
  'packages/domain/src/prologue-v1-rules.ts', 'packages/content/src/prologue-v13.ts'];
const fingerprint = () => Object.fromEntries(tracked.flatMap(path => [path, path.replace('/src/', '/dist/').replace(/\.ts$/, '.js')])
  .map(path => [path, digest(readFileSync(resolve(root, path)))]));
const report = { agent: '/root/r06_adversary', role: 'NONIMPLEMENTING_ADVERSARY',
  level: 'REAL_POSTGRES_REAL_SERVER_TURN_LEGAL_GAMEPLAY_DETERMINISTIC_NARRATIVE',
  node: process.version, expectedHead, startedAt: new Date().toISOString(),
  testSha256: digest(readFileSync(import.meta.filename)), cases: [],
  limitations: ['Only initial auth-account setup is inserted directly; all game saves/events/outbox/supersessions/journals are written by real game and turn services.',
    'A transparent wrapper pauses one actual current-head SELECT result; it does not replace returned data, rules, reducers or commits.',
    'Narrative uses the actual deterministic authored fallback, with capture of its real authorized context; no model call is made.',
    'No HTTP/browser, T1 host admission, remote mutation, production deployment or human evaluation is claimed.',
    'This probe targets same-value witness renewal and durable eviction/CAS, not the separate before/after-clearance product journey.'] };
async function scenario(name, operation) {
  const row = { name, status: 'RUNNING' }; report.cases.push(row);
  try { await operation(row); row.status = 'PASS'; }
  catch (error) { row.status = 'FAIL'; row.error = { name: error.name, message: error.message, stack: error.stack }; }
  console.log(JSON.stringify(row));
  assert.equal(row.status, 'PASS', `Prerequisite scenario failed: ${name}`);
}
const gate = () => { let resolve; const promise = new Promise(done => { resolve = done; }); return { promise, resolve }; };
async function withDeadline(promise, label) {
  let timer;
  try { return await Promise.race([promise, new Promise((_, reject) => { timer = setTimeout(() => reject(Error(label)), 15000); })]); }
  finally { clearTimeout(timer); }
}
try {
  report.head = git('rev-parse', 'HEAD'); report.tree = git('rev-parse', 'HEAD^{tree}');
  assert.equal(report.head, expectedHead);
  assert.equal(git('status', '--porcelain', '--', ...tracked), '', 'Candidate source is not frozen');
  report.sourceBefore = fingerprint();
  report.postgres = (await pool.query('SELECT version() AS version')).rows[0].version;
  const load = path => import(pathToFileURL(resolve(root, path)).href);
  const [cloud, authority, adapter, server, memory, base, candidate, runtimeModule, policy] = await Promise.all([
    'apps/api/dist/services/postgres-cloud-save-repository.js', 'apps/api/dist/services/authoritative-game.js',
    'apps/api/dist/services/postgres-server-turn.js', 'apps/api/dist/services/server-turn.js',
    'apps/api/dist/services/npc-memory-turn-transaction.js', 'apps/api/dist/services/p1-prologue-plugin.js',
    'apps/api/dist/services/prologue-v13-review-plugin.js', 'apps/api/dist/services/turn-runtime.js',
    'apps/api/dist/services/r06-memory-policy.js'].map(load));
  const runtime = runtimeModule.prepareTurnRuntime(candidate.createPrologueV13ReviewPlugin(base.default));
  assert.equal(runtime.rules.ruleVersion, 'prologue-v1.3-transcendence-r06-candidate');
  const owner = randomUUID(), otherOwner = randomUUID();
  await pool.query('INSERT INTO auth_accounts(id,email) VALUES($1,$2),($3,$4)',
    [owner, owner + '@fixture.invalid', otherOwner, otherOwner + '@fixture.invalid']);
  const saves = new cloud.PostgresCloudSaveRepository(pool, true);
  const games = new authority.AuthoritativeGameService(saves, runtime);
  const created = await games.create(owner, randomUUID(), {}); assert.equal(created.status, 'created');
  const saveId = created.save.saveId, npc = 'npc_cenjiu';
  const repository = adapter.createPostgresServerTurnRepository(pool, true);
  const raw = new memory.PostgresNpcMemoryTurnRepository(pool, true);
  let captured;
  const fallback = (receipt, context) => { captured = structuredClone(context); return runtime.narrativeFallback(receipt, context); };
  const turns = new server.ServerTurnService(repository, runtime.rules, undefined, 20000, fallback);
  const newRequest = async (target = npc, utterance = '这石头怎么办') => {
    const save = await saves.getForOwner(owner, saveId); assert.ok(save);
    return { saveId, actorId: save.state.playerId, branchId: 'root', expectedRevision: save.revision,
      idempotencyKey: randomUUID(), kind: 'talk', payload: { npcId: target, utterance } };
  };
  const accepted = async (request, narration = false, service = turns) => {
    const result = await service.execute(owner, request, narration);
    assert.equal(result.status, 'accepted'); assert.equal(result.duplicate, false);
    assert.equal(result.receipt.decision.status, 'accepted'); return result;
  };
  const currentHeads = async (who = owner, target = npc, version = policy.R06_VISIBILITY_POLICY_VERSION, revision) => {
    const save = await saves.getForOwner(owner, saveId);
    return raw.getCurrentObservationHeads(who, saveId, target, version, revision ?? save.revision);
  };
  const immutableReceipt = async request => JSON.stringify((await pool.query(
    'SELECT result FROM turn_requests WHERE save_id=$1 AND idempotency_key=$2', [saveId, request.idempotencyKey])).rows[0]?.result);
  let firstRequest, firstResult, firstContext, firstGrant, firstStored, secondResult;
  await scenario('No prior witness is unknown; first same-location talk authorizes one actual current-state observation', async row => {
    assert.deepEqual(await currentHeads(), []);
    firstRequest = await newRequest(); firstResult = await accepted(firstRequest, true);
    assert.equal(firstResult.narrative.status, 'received'); assert.equal(firstResult.narrative.source, 'deterministic');
    firstContext = structuredClone(captured); firstStored = await immutableReceipt(firstRequest);
    const heads = await currentHeads(); assert.equal(heads.length, 1); firstGrant = heads[0];
    assert.equal(firstGrant.memoryClass, 'current-state'); assert.equal(firstGrant.authorizedFacts.ferryWitness.ferryState, 'aground');
    assert.equal(firstGrant.eventRevision, firstResult.receipt.resultingRevision);
    const evidence = firstContext.npcMemories.flatMap(item => item.observations).find(item => item.evidence?.grantId === firstGrant.grantId)?.evidence;
    assert.equal(evidence.status, 'last-observed');
    row.revision = firstResult.receipt.resultingRevision; row.narrative = firstResult.narrative;
  });
  await scenario('Real unrelated legal interactions evict the old witness from bounded journal without deleting durable knowledge', async row => {
    let journal = await repository.getForOwner(owner, saveId), count = 0;
    const contains = () => journal.memories.some(item => item.observations.some(observation => observation.eventId === firstGrant.eventId));
    assert.equal(contains(), true);
    while (contains() && count < 512) {
      await accepted(await newRequest('npc_shuiyuya', '你好')); count++;
      journal = await repository.getForOwner(owner, saveId);
      if (count % 64 === 0) console.log(JSON.stringify({ phase: 'legal-journal-eviction', actions: count, revision: journal.revision }));
    }
    assert.equal(contains(), false, 'No actual journal eviction was reached');
    const heads = await currentHeads(); assert.equal(heads.length, 1); assert.equal(heads[0].grantId, firstGrant.grantId);
    const persisted = (await pool.query('SELECT count(*)::int AS n FROM npc_authorized_observation_outbox WHERE grant_id=$1', [firstGrant.grantId])).rows[0].n;
    assert.equal(persisted, 1);
    assert.equal((await pool.query('SELECT count(*)::int AS n FROM npc_memory_observation_supersessions WHERE save_id=$1', [saveId])).rows[0].n, 0);
    row.actualLegalCrowTalks = count; row.journalRevision = journal.revision;
    row.journalBytes = Buffer.byteLength(JSON.stringify(journal)); row.durableWitnessStillPresent = true;
  });
  await scenario('Same-value new local witness supersedes an evicted durable predecessor and retains qualified historical narrative', async row => {
    secondResult = await accepted(await newRequest(), true);
    assert.equal(secondResult.narrative.status, 'received'); assert.equal(secondResult.narrative.source, 'deterministic');
    const heads = await currentHeads(); assert.equal(heads.length, 1); assert.notEqual(heads[0].grantId, firstGrant.grantId);
    assert.equal(heads[0].authorizedFacts.ferryWitness.ferryState, 'aground');
    const page = await raw.getAuthorizedObservationPage(owner, saveId, npc, undefined, 100, secondResult.receipt.resultingRevision);
    const old = page.items.find(item => item.grantId === firstGrant.grantId); assert.ok(old);
    assert.equal(old.supersessions.length, 1); assert.equal(old.supersessions[0].supersededAtRevision, secondResult.receipt.resultingRevision);
    const recalled = captured.npcMemories.flatMap(item => item.observations).find(item => item.evidence?.grantId === firstGrant.grantId);
    assert.ok(recalled); assert.equal(recalled.evidence.status, 'superseded');
    assert.match(secondResult.narrative.text, /旧记忆不能再当作眼前的事实/);
    row.newRevision = secondResult.receipt.resultingRevision; row.oldEvidence = recalled.evidence; row.narrative = secondResult.narrative;
  });
  await scenario('Reloaded service retries original receipt with exactly the original temporal context and deterministic text', async row => {
    const reloadedRepo = adapter.createPostgresServerTurnRepository(pool, true);
    const reloadedTurns = new server.ServerTurnService(reloadedRepo, runtime.rules, undefined, 20000, fallback);
    const retry = await reloadedTurns.execute(owner, firstRequest, true);
    assert.equal(retry.status, 'accepted'); assert.equal(retry.duplicate, true); assert.deepEqual(retry.receipt, firstResult.receipt);
    assert.deepEqual(retry.narrative, firstResult.narrative); assert.deepEqual(captured, firstContext);
    assert.equal(await immutableReceipt(firstRequest), firstStored);
    const oldHeads = await currentHeads(owner, npc, policy.R06_VISIBILITY_POLICY_VERSION, firstResult.receipt.resultingRevision);
    assert.equal(oldHeads.length, 1); assert.equal(oldHeads[0].grantId, firstGrant.grantId); assert.deepEqual(oldHeads[0].supersessions, []);
    row.originalReceiptUnchanged = true; row.originalNarrativeUnchanged = true; row.asOfHeads = 1;
  });
  await scenario('Durable head reads cannot cross account, NPC, policy or pre-observation revision', async row => {
    const wrongOwner = await currentHeads(otherOwner), wrongNpc = await currentHeads(owner, 'npc_shuiyuya');
    const wrongPolicy = await currentHeads(owner, npc, 'not-the-authorized-policy');
    const tooEarly = await currentHeads(owner, npc, policy.R06_VISIBILITY_POLICY_VERSION, 0);
    for (const result of [wrongOwner, wrongNpc, wrongPolicy, tooEarly]) assert.deepEqual(result, []);
    row.deniedRows = [wrongOwner.length, wrongNpc.length, wrongPolicy.length, tooEarly.length];
  });
  await scenario('A competing real turn wins after old-head read; stale CAS commits no loser observation or supersession', async row => {
    const loserRequest = await newRequest(), winnerRequest = { ...loserRequest, idempotencyKey: randomUUID() };
    const observed = gate(), release = gate(); let actualRows;
    const delayedRepository = { ...repository, currentObservationHeads: async (...args) => {
      actualRows = await repository.currentObservationHeads(...args); observed.resolve();
      await withDeadline(release.promise, 'HEAD_RESULT_RELEASE_TIMEOUT'); return actualRows;
    } };
    const delayedTurns = new server.ServerTurnService(delayedRepository, runtime.rules);
    const loserPromise = delayedTurns.execute(owner, loserRequest, false);
    let winner;
    try {
      await withDeadline(observed.promise, 'REAL_HEAD_READ_NOT_REACHED');
      assert.equal(actualRows.length, 1); assert.equal(actualRows[0].eventRevision, secondResult.receipt.resultingRevision);
      winner = await accepted(winnerRequest); row.winnerCommittedBeforeLoserResume = true;
    } finally { release.resolve(); }
    const loser = await withDeadline(loserPromise, 'LOSER_DID_NOT_COMPLETE');
    assert.equal(loser.status, 'revision_conflict'); assert.equal(loser.currentRevision, winner.receipt.resultingRevision);
    const counts = (await pool.query(`SELECT
      (SELECT count(*)::int FROM turn_events WHERE save_id=$1 AND idempotency_key=$2) AS loser_events,
      (SELECT count(*)::int FROM turn_requests WHERE save_id=$1 AND idempotency_key=$2) AS loser_receipts,
      (SELECT count(*)::int FROM npc_authorized_observation_outbox WHERE save_id=$1 AND event_revision=$3 AND npc_id=$4) AS winner_observations,
      (SELECT count(*)::int FROM npc_memory_observation_supersessions WHERE save_id=$1 AND superseded_at_revision=$3) AS winner_supersessions`,
      [saveId, loserRequest.idempotencyKey, winner.receipt.resultingRevision, npc])).rows[0];
    assert.deepEqual(counts, { loser_events: 0, loser_receipts: 0, winner_observations: 1, winner_supersessions: 1 });
    const heads = await currentHeads(); assert.equal(heads.length, 1); assert.equal(heads[0].eventRevision, winner.receipt.resultingRevision);
    row.results = { winnerRevision: winner.receipt.resultingRevision, loser, counts };
  });
  report.fullEventHashChainValid = (await pool.query('SELECT verify_turn_event_chain($1) AS valid', [saveId])).rows[0].valid;
  assert.equal(report.fullEventHashChainValid, true);
  assert.equal(await immutableReceipt(firstRequest), firstStored);
  report.status = report.cases.length === 6 && report.cases.every(row => row.status === 'PASS') ? 'PASS' : 'FAIL';
} catch (error) {
  report.status = report.cases.length === 0 ? 'SETUP_OR_CONTROL_FAILED' : 'FAIL';
  report.error = { name: error.name, message: error.message, stack: error.stack };
} finally {
  await pool.end();
  try {
    report.finalHead = git('rev-parse', 'HEAD'); report.sourceAfter = fingerprint();
    report.sourceStable = report.head === report.finalHead && JSON.stringify(report.sourceBefore) === JSON.stringify(report.sourceAfter);
    if (!report.sourceStable) report.status = 'SOURCE_CHANGED';
  } catch (error) { report.finalFingerprintError = error.message; }
  report.completedAt = new Date().toISOString(); mkdirSync(dirname(output), { recursive: true });
  writeFileSync(output, JSON.stringify(report, null, 2) + '\n');
  console.log(JSON.stringify({ status: report.status, cases: report.cases.length, pass: report.cases.filter(row => row.status === 'PASS').length,
    sourceStable: report.sourceStable, error: report.error }));
  if (report.status !== 'PASS') process.exitCode = 1;
}
