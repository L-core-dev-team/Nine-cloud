#!/usr/bin/env node
/** Independent legal long-session / serialized-event replay test.
 * It intentionally has no database, narrator, browser or host-admission claim.
 * Explicit v12/v13 selection prevents accidental testing of a different rule.
 */
import assert from 'node:assert/strict';
import { createHash, randomUUID } from 'node:crypto';
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import { dirname, isAbsolute, resolve } from 'node:path';
import { pathToFileURL } from 'node:url';

const [rootArg, outputArg, mode, expectedHead, stopArg = '2050'] = process.argv.slice(2);
assert.ok(isAbsolute(rootArg ?? '') && isAbsolute(outputArg ?? ''));
assert.ok(['v12', 'v13'].includes(mode));
assert.match(expectedHead ?? '', /^[0-9a-f]{40}$/);
assert.equal(process.env.NODE_ENV, 'test');
const root = resolve(rootArg), output = resolve(outputArg), stop = Number(stopArg);
assert.ok(Number.isSafeInteger(stop) && stop > 2048 && stop <= 12000);
const digest = value => createHash('sha256').update(value).digest('hex');
const jsonDigest = value => digest(JSON.stringify(value));
const command = (...args) => execFileSync('git', args, { cwd: root, encoding: 'utf8' }).trim();
const tracked = ['packages/domain/src/prologue-v1-rules.ts', 'packages/domain/src/event-log.ts',
  'packages/domain/src/state-delta.ts', 'packages/contracts/src/prologue.ts',
  `apps/api/src/services/prologue-${mode}-review-plugin.ts`,
  'apps/api/src/services/p1-rule-semantic-functions.ts', 'apps/api/src/services/p1-memory-policy.ts',
  'apps/api/src/services/turn-runtime.ts', 'apps/api/src/services/authoritative-game.ts',
  ...(mode === 'v13' ? ['packages/content/src/prologue-v13.ts', 'apps/api/src/services/r06-ferry-witness.ts',
    'apps/api/src/services/r06-memory-policy.ts', 'apps/api/src/services/prologue-v13-observation.ts'] : [])];
const fingerprint = () => Object.fromEntries(tracked.flatMap(path => [path, path.replace('/src/', '/dist/').replace(/\.ts$/, '.js')])
  .map(path => [path, digest(readFileSync(resolve(root, path)))]));
const report = { agent: '/root/r06_adversary', role: 'NONIMPLEMENTING_ADVERSARY',
  level: 'REAL_RULES_THEN_SERIALIZED_EVENT_REPLAY_NO_DATABASE', node: process.version,
  expectedHead, selectedMode: mode, requestedTransitions: stop, completedTransitions: 0,
  replayedTransitions: 0, startedAt: new Date().toISOString(),
  testSha256: digest(readFileSync(import.meta.filename)), checkpoints: [],
  limitations: ['Every successful transition starts from the real initial save and uses original rule decisions and reducers.',
    'A fresh runtime replays the JSON-round-tripped complete emitted event sequence from the initial save after generation ends.',
    'This is domain and persistence-format replay validation, not actual PostgreSQL persistence, HTTP, browser or model execution.',
    'No historical author approval, T1 host admission, merge or deployment is implied.'] };
const started = performance.now();
try {
  report.head = command('rev-parse', 'HEAD');
  report.tree = command('rev-parse', 'HEAD^{tree}');
  assert.equal(report.head, expectedHead, 'Candidate identity changed before independent acceptance');
  report.trackedSourceDiff = command('status', '--porcelain', '--', ...tracked);
  assert.equal(report.trackedSourceDiff, '', 'Candidate source is not frozen');
  report.sourceBefore = fingerprint();
  const load = path => import(pathToFileURL(resolve(root, path)).href);
  const [domain, contracts, base, candidate, oldPolicy, runtimeModule, authority] = await Promise.all([
    'packages/domain/dist/index.js', 'packages/contracts/dist/index.js', 'apps/api/dist/services/p1-prologue-plugin.js',
    `apps/api/dist/services/prologue-${mode}-review-plugin.js`, 'apps/api/dist/services/p1-memory-policy.js',
    'apps/api/dist/services/turn-runtime.js', 'apps/api/dist/services/authoritative-game.js'].map(load));
  const create = candidate[mode === 'v13' ? 'createPrologueV13ReviewPlugin' : 'createPrologueV12ReviewPlugin'];
  assert.equal(typeof create, 'function');
  const runtime = runtimeModule.prepareTurnRuntime(create(base.default));
  const saveId = randomUUID(), ownerId = randomUUID();
  const memoryPolicy = mode === 'v13' ? runtime.createMemoryPolicy('continue') : oldPolicy.createP1SaveMemoryPolicy('continue');
  const initial = contracts.SaveEnvelopeSchema.parse({ schemaVersion: 3, saveId, revision: 0,
    ruleVersion: runtime.rules.ruleVersion, canonVersion: runtime.rules.canonVersion,
    canonArtifactHash: await authority.computeCanonRuntimeArtifactHash(runtime.rules.canonVersion),
    memoryPolicyVersion: runtime.rules.memoryPolicyVersion, memoryMode: 'continue', memoryPolicy,
    branchId: 'root', parentBranchId: null, forkRevision: 0, createdPolicyVersion: memoryPolicy.policyVersion,
    sourceMigrationId: null, state: runtime.initialState({ ownerId, saveId, choices: {} }) });
  report.ruleVersion = initial.ruleVersion;
  assert.equal(initial.ruleVersion, mode === 'v13' ? 'prologue-v1.3-transcendence-r06-candidate' : 'prologue-v1.2-transcendence-r02-candidate');
  const tape = [], seenIds = new Set(), traceHash = createHash('sha256');
  let save = initial, maxLogEntries = 0, maxPayloadBytes = 0, firstProjectionBoundary;
  for (let n = 1; n <= stop; n++) {
    const before = save;
    const intent = { saveId, actorId: save.state.playerId, branchId: 'root', expectedRevision: save.revision,
      idempotencyKey: randomUUID(), kind: 'talk', payload: { npcId: 'npc_cenjiu', utterance: '这石头怎么办' } };
    const result = await domain.prepareTurn({ intent, save, decide: runtime.rules.decide.bind(runtime.rules),
      reduce: runtime.rules.reduce.bind(runtime.rules) });
    if (result.status !== 'prepared') {
      report.boundary = { turn: n, status: result.status, decision: result.receipt?.decision };
      break;
    }
    assert.equal(result.receipt.decision.status, 'accepted');
    assert.equal(result.receipt.resultingRevision, n);
    const events = result.receipt.decision.events;
    assert.ok(events.some(event => event.type === 'talk.occurred'));
    for (const event of events) {
      assert.equal(event.ruleVersion, initial.ruleVersion);
      assert.equal(seenIds.has(event.id), false, 'Duplicate event ID in complete trace');
      seenIds.add(event.id);
      maxPayloadBytes = Math.max(maxPayloadBytes, Buffer.byteLength(JSON.stringify(event.payload)));
    }
    const interaction = events.find(event => event.type === 'talk.occurred');
    const delta = interaction.payload.stateDelta.factChanges.find(change => change.key === 'npcInteractionLog');
    assert.ok(delta, 'An accepted talk must record its interaction projection change');
    assert.deepEqual(delta.before, { present: true, value: before.state.facts.npcInteractionLog });
    assert.deepEqual(delta.after, { present: true, value: result.save.state.facts.npcInteractionLog });
    save = result.save;
    assert.equal(save.revision, n);
    assert.equal(save.state.locationId, 'loc_luhuadu');
    assert.equal(save.state.facts.gameMinute, initial.state.facts.gameMinute + n * 15);
    const logEntries = save.state.facts.npcInteractionLog.length;
    maxLogEntries = Math.max(maxLogEntries, logEntries);
    if (mode === 'v13') assert.equal(logEntries, Math.min(256, n));
    const serialized = JSON.stringify(events);
    const expectedSaveSha256 = jsonDigest(save);
    tape.push({ serialized, expectedSaveSha256 });
    traceHash.update(serialized + '\n');
    report.completedTransitions = n;
    if (n === 257 && mode === 'v13') firstProjectionBoundary = { before: structuredClone(before), events: JSON.parse(serialized) };
    if ([1, 255, 256, 257, 1727, 1728, 2048, 2049, stop].includes(n) || n % 1000 === 0) {
      const point = { turn: n, revision: save.revision, interactionLog: logEntries,
        gameMinute: save.state.facts.gameMinute, eventPayloadBytes: Buffer.byteLength(JSON.stringify(interaction.payload)),
        stateSha256: expectedSaveSha256, elapsedMs: Math.round(performance.now() - started) };
      report.checkpoints.push(point); console.log(JSON.stringify({ phase: 'prepare', ...point }));
    }
  }
  report.maxInteractionLog = maxLogEntries;
  report.maxEventPayloadBytes = maxPayloadBytes;
  report.serializedTraceSha256 = traceHash.digest('hex');
  report.serializedEventCount = seenIds.size;
  report.finalRevision = save.revision;
  report.finalStateSha256 = jsonDigest(save);
  const replayRuntime = runtimeModule.prepareTurnRuntime(create(base.default));
  let reloaded = contracts.SaveEnvelopeSchema.parse(JSON.parse(JSON.stringify(initial)));
  for (const row of tape) {
    reloaded = domain.replayEvents(reloaded, JSON.parse(row.serialized), replayRuntime.rules.reduce.bind(replayRuntime.rules));
    assert.equal(jsonDigest(reloaded), row.expectedSaveSha256, `Serialized replay diverged at revision ${reloaded.revision}`);
    report.replayedTransitions++;
  }
  assert.deepEqual(reloaded, save);
  report.replayFinalStateSha256 = jsonDigest(reloaded);
  if (firstProjectionBoundary) {
    const corrupted = structuredClone(firstProjectionBoundary.events);
    const interaction = corrupted.find(event => event.type === 'talk.occurred');
    const change = interaction.payload.stateDelta.factChanges.find(row => row.key === 'npcInteractionLog');
    change.before.value = change.before.value.slice(-255);
    let caught;
    try { domain.replayEvents(firstProjectionBoundary.before, corrupted, replayRuntime.rules.reduce.bind(replayRuntime.rules)); }
    catch (error) { caught = { name: error.name, message: error.message }; }
    report.shortenedBeforeNegativeControl = caught ?? null;
    assert.equal(caught?.message, 'DELTA_FACT_CONFLICT', 'Replay must reject the truncated before-state counterexample');
  }
  report.status = report.completedTransitions === stop && report.replayedTransitions === stop ? 'PASS' : 'FAIL';
} catch (error) {
  report.status = report.completedTransitions === 0 ? 'SETUP_OR_CONTROL_FAILED' : 'FAIL';
  report.error = { name: error.name, message: error.message, stack: error.stack };
} finally {
  try {
    report.finalHead = command('rev-parse', 'HEAD');
    report.sourceAfter = fingerprint();
    report.sourceStable = report.head === report.finalHead && JSON.stringify(report.sourceBefore) === JSON.stringify(report.sourceAfter);
    if (!report.sourceStable) report.status = 'SOURCE_CHANGED';
  } catch (error) { report.finalFingerprintError = error.message; }
  report.elapsedMs = Math.round(performance.now() - started);
  report.completedAt = new Date().toISOString();
  mkdirSync(dirname(output), { recursive: true }); writeFileSync(output, JSON.stringify(report, null, 2) + '\n');
  console.log(JSON.stringify({ status: report.status, completed: report.completedTransitions, replayed: report.replayedTransitions,
    boundary: report.boundary, error: report.error, sourceStable: report.sourceStable, elapsedMs: report.elapsedMs }));
  if (report.status !== 'PASS') process.exitCode = 1;
}
