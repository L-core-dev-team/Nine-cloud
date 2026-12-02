import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';

assert.equal(process.env.NODE_ENV, 'test');
const root = resolve(process.argv[2] ?? './Nine-cloud-r02');
const load = path => import(pathToFileURL(resolve(root, path)).href);
const { default: frozen } = await load('apps/api/dist/services/p1-prologue-plugin.js');
const { createPrologueV11ReviewPlugin } = await load('apps/api/dist/services/prologue-v11-review-plugin.js');
const { createPrologueV12ReviewPlugin } = await load('apps/api/dist/services/prologue-v12-review-plugin.js');
const { prepareTurnRuntime } = await load('apps/api/dist/services/turn-runtime.js');
const { AuthoritativeGameService, selectGameRuntime, selectReceiptRuntime } = await load('apps/api/dist/services/authoritative-game.js');
const { worldView } = await load('apps/api/dist/services/player-world-view.js');
const { prepareTurn } = await load('packages/domain/dist/index.js');
const v12Plugin = createPrologueV12ReviewPlugin(frozen);
assert.equal(Object.hasOwn(v12Plugin, 'reviewApproval'), false);
const old = prepareTurnRuntime(frozen);
const v11 = prepareTurnRuntime(createPrologueV11ReviewPlugin(frozen));
const v12 = prepareTurnRuntime(v12Plugin);
const rows = [];

for (const [label, runtime, actions] of [
  ['v12-ferry-clear', v12, [
    ['observe', { targetId: 'obj_ferry', method: 'scan' }],
    ['move', { destinationId: 'subloc_ferry_berm' }],
    ['combat', { targetId: 'npc_shuiyuya' }],
    ['observe', { targetId: 'obj_ferry', method: 'scan' }],
  ]],
  ['v12-bypass', v12, [
    ['move', { destinationId: 'loc_wangqitai' }],
    ['observe', { targetId: 'obstacle_rockslide', method: 'scan' }],
    ['observe', { targetId: 'obstacle_rockslide', method: 'study' }],
    ['move', { destinationId: 'subloc_reef_ledge' }],
    ['move', { destinationId: 'loc_luhuadu' }],
  ]],
  ['v1-old-receipt', old, [['observe', { targetId: 'obj_ferry', method: 'scan' }]]],
  ['v11-old-receipt', v11, [['observe', { targetId: 'obj_ferry', method: 'scan' }]]],
]) {
  let save;
  const service = new AuthoritativeGameService({
    getForOwner: async () => null,
    createForOwner: async (_owner, created) => { save = created; return true; },
  }, runtime);
  await service.create('cross-review-synthetic', randomUUID(), {});
  assert(save);
  let receipt;
  for (const [kind, payload] of actions) {
    const prepared = await prepareTurn({ save,
      intent: { saveId: save.saveId, actorId: save.state.playerId, branchId: 'root',
        expectedRevision: save.revision, idempotencyKey: randomUUID(), kind, payload },
      decide: runtime.rules.decide, reduce: runtime.rules.reduce,
    });
    assert.equal(prepared.status, 'prepared');
    save = prepared.save;
    receipt = prepared.receipt;
  }
  assert.equal(selectGameRuntime(save, v12, [v11, old]), runtime);
  // This is an explicit invalid-selector input, not a claimed gameplay state.
  assert.equal(selectGameRuntime({ ...save, canonArtifactHash: 'sha256:' + '0'.repeat(64) }, v12, [v11, old]),
    runtime === old ? old : undefined);
  const selected = selectReceiptRuntime(receipt, v12, [v11, old]);
  assert.equal(selected, runtime);
  assert.equal(selected.narrativeFallback(receipt, { npcMemories: [] }), runtime.narrativeFallback(receipt, { npcMemories: [] }));
  if (runtime === v12) {
    assert.equal(save.state.facts.questState.status, 'completed');
    assert.equal(save.state.facts.ferryState, 'clear');
    assert.equal(save.state.facts.obstacleState, 'cleared');
    assert.equal(worldView(save, receipt).obstacleCleared, true);
    assert(!worldView(save, receipt).currentFacts.some(fact => fact.id === 'clue_ferry_stuck' || fact.id === 'clue_rockslide'));
  }
  rows.push({ label, revision: save.revision, receiptRule: receipt.rulesVersion,
    publicClearance: worldView(save, receipt).obstacleCleared,
    events: receipt.decision.events.map(event => event.type), textBound: true });
}

const previous = process.env.NODE_ENV;
try {
  for (const environment of ['production', '', undefined]) {
    if (environment === undefined) delete process.env.NODE_ENV;
    else process.env.NODE_ENV = environment;
    assert.throws(() => createPrologueV12ReviewPlugin(frozen), /PROLOGUE_V12_REQUIRES_REVIEW_RUNTIME/);
  }
} finally { process.env.NODE_ENV = previous; }
console.log(JSON.stringify({ reviewApprovalCopied: false, productionFactoryRejected: true,
  absentAndUnknownEnvRejected: true, actionsUsedOnlyRealRules: true, rows }));
