#!/usr/bin/env node
/** Real persistence/consumer counterexample. Run only inside the owned PostgreSQL wrapper. */
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { createRequire } from 'node:module';
import { execFileSync } from 'node:child_process';
import { existsSync, writeFileSync } from 'node:fs';
import { isAbsolute, resolve } from 'node:path';
import { pathToFileURL } from 'node:url';

const [root, output] = process.argv.slice(2);
assert.ok(isAbsolute(root ?? '') && isAbsolute(output ?? ''));
assert.equal(process.env.NODE_ENV, 'test');
assert.equal(existsSync(output), false, 'Use a new evidence path');
const url = new URL(process.env.TEST_DATABASE_URL ?? 'invalid:');
assert.ok(['postgres:', 'postgresql:'].includes(url.protocol));
assert.ok(['127.0.0.1', 'localhost', '[::1]'].includes(url.hostname));
assert.match(url.pathname, /^\/jiuxiao_test(?:_[a-z0-9-]+)?$/i);
const require = createRequire(resolve(root, 'apps/api/package.json'));
const { Pool } = require('pg');
const load = path => import(pathToFileURL(resolve(root, path)));
const domain = await load('packages/domain/dist/index.js');
const { PostgresNpcMemoryTurnRepository } = await load('apps/api/dist/services/npc-memory-turn-transaction.js');
const { buildNarrativeMemoryContext } = await load('apps/api/dist/services/narrative-memory-context.js');
const { createP1SaveMemoryPolicy, assertP1SaveMemoryPolicy } = await load('apps/api/dist/services/p1-memory-policy.js');
const pool = new Pool({ connectionString: url.href, max: 4 });
const repository = new PostgresNpcMemoryTurnRepository(pool);
const ownerId = `r06-memory-owner-${randomUUID()}`, saveId = `r06-memory-save-${randomUUID()}`;
const npcId = 'npc_memory_fixture', ruleVersion = 'r06-memory-component-fixture-v1';
const policy = createP1SaveMemoryPolicy('continue');
const report = { version: 1, status: 'RUNNING', startedAt: new Date().toISOString(), root,
  head: execFileSync('git', ['rev-parse', 'HEAD'], { cwd: root, encoding: 'utf8' }).trim(),
  tree: execFileSync('git', ['rev-parse', 'HEAD^{tree}'], { cwd: root, encoding: 'utf8' }).trim(),
  worktree: execFileSync('git', ['status', '--porcelain'], { cwd: root, encoding: 'utf8' }).trim(),
  cases: [], limitations: [
    'Real PostgreSQL and real atomic authorized observation/supersession commits; isolated synthetic owner.',
    'Explicitly classified authorization fixture, not a pre-existing signed P1 player journey.',
    'This proves structured context preservation, not model-generated prose or literary superiority.',
    'Temporal candidate is explicitly requested; legacy context format is independently checked for compatibility.',
    'The authorizing event revision and NPC observation minute do not invent an occurrence time for the fact described.',
  ] };
let journal = domain.createNpcMemoryJournal(saveId, 0), save, closedGrant;
const receipts = [];
const queryLog = [];
const reader = async (...args) => {
  queryLog.push({ npcId: args[2], throughRevision: args[5] ?? null });
  return repository.getAuthorizedObservationPage(...args);
};
async function commit(summary, memoryClass, channel = 'witnessed', supersedes) {
  const revision = receipts.length + 1;
  const event = { id: randomUUID(), saveId, branchId: 'root', type: 'talk.occurred', beforeRevision: revision - 1,
    afterRevision: revision, occurredAt: '2026-12-06T00:00:00.000Z', source: 'RULES', ruleVersion,
    payload: { npcId, topicTag: 'topic_gate', outcome: 'idle' } };
  const prepared = domain.prepareNpcMemoryTurn({ journal, saveId, beforeRevision: revision - 1, afterRevision: revision,
    events: [event], observedAtMinute: revision * 15,
    grantsForEvent: current => [{ npcId, eventId: current.id, channel, memoryClass,
      authorizationPolicyVersion: 'r06-memory-component-fixture-v1', authorizedFields: ['summary'],
      authorizedFacts: { summary }, visibleSummary: summary }], policyForNpc: () => 'continue-v1',
    ...(supersedes ? { supersessionsForEvent: () => [{ npcId, observationGrantId: supersedes,
      kind: 'premise-revised', reason: '同一NPC获得门已打开的新见证。', policyVersion: 'r06-memory-component-fixture-v1' }] } : {}),
  });
  assert.equal(prepared.status, 'prepared');
  save = { schemaVersion: 2, saveId, revision, ruleVersion, canonVersion: 'r06-memory-fixture-canon',
    memoryPolicyVersion: policy.policyVersion, memoryMode: 'continue', memoryPolicy: policy,
    state: { playerId: 'player_memory_fixture', locationId: 'gate', elapsedMinutes: revision * 15,
      facts: { gameMinute: revision * 15 } } };
  const receipt = { saveId, idempotencyKey: randomUUID(), requestFingerprint: `sha256:v1:${'a'.repeat(64)}`,
    branchId: 'root', rulesVersion: ruleVersion, clockMinute: revision * 15, rng: { seed: null, draws: 0 },
    resultingRevision: revision, decision: { status: 'accepted', outcome: 'success', events: [event], nextRevision: revision } };
  const result = await repository.commitAcceptedTurn({ ownerId, expectedRevision: revision - 1, save, receipt, events: [event],
    previousJournal: journal, nextJournal: prepared.journal, authorizedObservations: prepared.authorizedObservations,
    authorizedSupersessions: prepared.authorizedSupersessions });
  assert.equal(result.kind, 'committed'); journal = result.journal; receipts.push(receipt);
  return prepared.authorizedObservations[0].grantId;
}
async function check(name, fn) {
  try { const details = await fn(); report.cases.push({ name, status: 'PASS', ...details }); }
  catch (error) { report.cases.push({ name, status: 'FAIL', error: error.message }); }
}
const contextAt = (revision, temporal = true) => buildNarrativeMemoryContext({ ownerId, receipt: receipts[revision - 1], save,
  readAuthorizedPage: reader, ...(temporal ? { semantics: 'authorized-temporal-r06-v1', assertMemoryPolicy: assertP1SaveMemoryPolicy } : {}) });
try {
  report.database = (await pool.query("SELECT version() AS version,current_setting('transaction_isolation') AS isolation")).rows[0];
  await pool.query('INSERT INTO auth_accounts(id,email) VALUES($1,$2)', [ownerId, `${ownerId}@fixture.invalid`]);
  await pool.query(`INSERT INTO game_saves(id,owner_id,revision,schema_version,canon_version,rule_version,memory_policy_version,memory_mode,memory_policy,snapshot)
    VALUES($1,$2,0,2,$3,$4,$5,$6,$7::jsonb,$8::jsonb)`, [saveId, ownerId, 'r06-memory-fixture-canon', ruleVersion,
    policy.policyVersion, 'continue', JSON.stringify(policy), JSON.stringify({ playerId: 'player_memory_fixture', locationId: 'gate', elapsedMinutes: 0, facts: { gameMinute: 0 } })]);
  closedGrant = await commit('topic_gate：门仍关闭。', 'current-state');
  await commit('topic_gate：门已打开。', 'current-state', 'witnessed', closedGrant);
  await commit('topic_gate：有人说起旧事。', 'unclassified');
  await commit('topic_gate：早年曾有人在门外等候。', 'historical-event', 'reported');
  await commit('topic_gate：我觉得这扇门令人不安。', 'subjective-belief');
  const original = (await pool.query('SELECT result::text FROM turn_requests WHERE save_id=$1 ORDER BY idempotency_key', [saveId])).rows;
  const originalRows = (await pool.query('SELECT grant_id,summary,memory_class FROM npc_authorized_observation_outbox WHERE save_id=$1 ORDER BY event_revision', [saveId])).rows;

  await check('aligned-real-consumers-preserve-superseded-state', async () => {
    // Explicit recall uses R-1. The R3 talk is unclassified, so classed current-state evidence in both paths is exactly R1/R2.
    const recalledRows = (await repository.getAuthorizedObservationPage(ownerId, saveId, npcId, undefined, 100, 2)).items;
    const current = domain.recallAuthorizedObservations(recalledRows, { query: 'topic_gate', slot: 'current-state', throughRevision: 2, gameMinute: 45 });
    assert.equal(current.status, 'complete'); assert.equal(current.authorizedFacts.summary, 'topic_gate：门已打开。');
    const context = await contextAt(3);
    const observations = context.npcMemories[0].observations;
    report.consumerObservation = { explicitCurrentSummary: current.authorizedFacts.summary,
      ordinarySummaries: observations.map(row => ({ summary: row.summary, evidence: row.evidence ?? null })) };
    const closed = observations.find(row => row.summary === 'topic_gate：门仍关闭。');
    assert.equal(closed.evidence?.status, 'superseded', 'Superseded current-state reaches ordinary narration without a supersession qualifier');
    assert.equal(closed.evidence.supersededAtRevision, 2);
    assert.equal(observations.find(row => row.summary === 'topic_gate：门已打开。').evidence.status, 'last-observed');
    return { explicitThroughRevision: 2, narrativeThroughRevision: context.memoryEvidence.throughRevision };
  });
  await check('replay-before-invalidation-does-not-learn-the-future', async () => {
    const first = await contextAt(1);
    assert.equal(first.npcMemories[0].observations.length, 1);
    assert.equal(first.npcMemories[0].observations[0].evidence?.status, 'last-observed');
    assert.equal(first.npcMemories[0].observations[0].evidence.supersededAtRevision, undefined);
    assert.equal(first.memoryEvidence.throughRevision, 1);
    assert.ok(queryLog.some(query => query.throughRevision === 1));
    return { onlySourceRevision: 1 };
  });
  await check('history-belief-unclassified-and-acquisition-time-remain-distinct', async () => {
    const context = await contextAt(5), rows = context.npcMemories[0].observations;
    const historical = rows.find(row => row.summary.includes('早年'));
    assert.equal(historical.evidence?.status, 'historical');
    assert.equal(historical.evidence.channel, 'reported');
    assert.equal(historical.evidence.eventRevision, 4); assert.equal(historical.evidence.observedAtMinute, 60);
    assert.equal(Object.hasOwn(historical.evidence, 'occurredAtMinute'), false);
    assert.equal(rows.find(row => row.summary.includes('不安')).evidence.status, 'belief');
    assert.equal(rows.find(row => row.summary.includes('有人说起')).evidence.status, 'unclassified');
    assert.match(domain.formatTemporalMemoryObservation(rows.find(row => row.summary.includes('门仍关闭'))), /不能再当作眼前的事实/);
    assert.match(domain.formatTemporalMemoryObservation(rows.find(row => row.summary.includes('门已打开'))), /不能据此断言眼下未变/);
    return { reportedFactOccurrenceTime: 'UNKNOWN', actualAcquisitionMinute: 60 };
  });
  await check('legacy-output-remains-the-original-unversioned-shape', async () => {
    const context = await contextAt(3, false);
    assert.deepEqual(Object.keys(context), ['npcMemories']);
    assert.ok(context.npcMemories[0].observations.every(row => Object.keys(row).sort().join(',') === 'accessibility,summary'));
    return { legacyContextVersionChanged: false };
  });
  await check('reload-and-ownership-use-real-persisted-authorized-rows', async () => {
    const fresh = new PostgresNpcMemoryTurnRepository(pool);
    const before = await contextAt(3);
    const after = await buildNarrativeMemoryContext({ ownerId, receipt: receipts[2], save,
      semantics: 'authorized-temporal-r06-v1', assertMemoryPolicy: assertP1SaveMemoryPolicy,
      readAuthorizedPage: fresh.getAuthorizedObservationPage.bind(fresh) });
    assert.deepEqual(after, before);
    assert.deepEqual(await fresh.getAuthorizedObservationPage('other-owner', saveId, npcId, undefined, 100, 3), { items: [], nextCursor: null });
    assert.deepEqual(await fresh.getAuthorizedObservationPage(ownerId, saveId, 'other-npc', undefined, 100, 3), { items: [], nextCursor: null });
    return { reloadUsesDatabase: true, unauthorizedRows: 0 };
  });
  await check('context-read-does-not-rewrite-receipts-or-previous-observations', async () => {
    assert.deepEqual((await pool.query('SELECT result::text FROM turn_requests WHERE save_id=$1 ORDER BY idempotency_key', [saveId])).rows, original);
    assert.deepEqual((await pool.query('SELECT grant_id,summary,memory_class FROM npc_authorized_observation_outbox WHERE save_id=$1 ORDER BY event_revision', [saveId])).rows, originalRows);
    return { receipts: 5, observations: 5, supersessions: Number((await pool.query('SELECT count(*) FROM npc_memory_observation_supersessions WHERE save_id=$1', [saveId])).rows[0].count) };
  });
  report.status = report.cases.length === 6 && report.cases.every(row => row.status === 'PASS') ? 'PASS' : 'FAIL';
} catch (error) { report.status = 'SETUP_FAILED'; report.error = String(error); }
finally { await pool.end(); report.completedAt = new Date().toISOString(); writeFileSync(output, JSON.stringify(report, null, 2) + '\n'); }
console.log(JSON.stringify({ status: report.status, cases: report.cases.map(({ name, status }) => ({ name, status })), output }));
if (report.status !== 'PASS') process.exitCode = 1;
