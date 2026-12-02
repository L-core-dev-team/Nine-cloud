import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { execFileSync } from 'node:child_process';
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';

const root = resolve(process.argv[2] ?? '/workspace/scratch/914b19e157a8/Nine-cloud-r01-observation');
const load = file => import(pathToFileURL(resolve(root, file)).href);
const { prepareTurn } = await load('packages/domain/dist/index.js');
const { default: frozen } = await load('apps/api/dist/services/p1-prologue-plugin.js');
const { prepareTurnRuntime } = await load('apps/api/dist/services/turn-runtime.js');
const { createPrologueV11ReviewPlugin } = await load('apps/api/dist/services/prologue-v11-review-plugin.js');
const { AuthoritativeGameService } = await load('apps/api/dist/services/authoritative-game.js');
const results = [];

async function game(runtime, key) {
  const rows = new Map();
  const service = new AuthoritativeGameService({
    getForOwner: async (_owner, id) => rows.get(id) ?? null,
    createForOwner: async (_owner, save) => { rows.set(save.saveId, structuredClone(save)); return true; },
  }, runtime);
  const created = await service.create('r02-independent-synthetic-owner', key, {});
  assert.equal(created.status, 'created');
  let save = created.save;
  return {
    get save() { return save; },
    async act(kind, payload) {
      const before = save.revision;
      const prepared = await prepareTurn({
        intent: { saveId: save.saveId, actorId: save.state.playerId, branchId: 'root', expectedRevision: before,
          idempotencyKey: randomUUID(), kind, payload },
        save, decide: runtime.rules.decide, reduce: runtime.rules.reduce,
      });
      assert.equal(prepared.status, 'prepared', JSON.stringify(prepared));
      assert.equal(prepared.receipt.decision.status, 'accepted');
      save = prepared.save;
      assert.equal(save.revision, before + 1);
      return prepared.receipt;
    },
  };
}

function check(version, name, oracle, details) {
  try { oracle(); results.push({ version, name, status: 'PASS', ...details }); }
  catch (error) { results.push({ version, name, status: 'FAIL', message: error.message, ...details }); }
}

for (const [version, runtime] of [
  ['v1', prepareTurnRuntime(frozen)], ['v1.1', prepareTurnRuntime(createPrologueV11ReviewPlugin(frozen))],
]) {
  const first = await game(runtime, `${version}-clear-first`);
  await first.act('move', { destinationId: 'subloc_ferry_berm' });
  await first.act('combat', { targetId: 'npc_shuiyuya' });
  assert.equal(first.save.state.facts.ferryState, 'clear');
  assert.equal(first.save.state.facts.obstacleState, 'cleared');
  for (const [target, obsolete, condition] of [
    ['obj_ferry', '靠不上岸', 'ferry_clear'], ['obstacle_rockslide', '堆在渡槽口', 'rockslide_cleared'],
  ]) {
    if (target === 'obstacle_rockslide') await first.act('move', { destinationId: 'loc_wangqitai' });
    assert.equal(first.save.state.facts.observationLog.some(entry => entry.targetId === target), false);
    const receipt = await first.act('observe', { targetId: target, method: 'scan' });
    const event = receipt.decision.events.find(row => row.type === 'observe.result');
    const text = runtime.narrativeFallback(receipt, { npcMemories: [] });
    check(version, `G1 ${target}: new observation must not assert obsolete blockage`, () => {
      assert.equal(text.includes(obsolete), false, `new current observation still says ${obsolete}`);
      assert.equal(event.payload.observation?.condition, condition);
    }, { revision: first.save.revision, text, observation: event.payload.observation ?? null });
  }

  const repeated = await game(runtime, `${version}-observe-first`);
  const old = await repeated.act('observe', { targetId: 'obj_ferry', method: 'scan' });
  const oldJson = JSON.stringify(old);
  const oldText = runtime.narrativeFallback(old, { npcMemories: [] });
  await repeated.act('move', { destinationId: 'subloc_ferry_berm' });
  await repeated.act('combat', { targetId: 'npc_shuiyuya' });
  const renewed = await repeated.act('observe', { targetId: 'obj_ferry', method: 'scan' });
  const renewedEvent = renewed.decision.events.find(row => row.type === 'observe.result');
  const renewedText = runtime.narrativeFallback(renewed, { npcMemories: [] });
  check(version, 'G2 repeated observation must convey present clearance despite known clue', () => {
    assert.match(renewedText, /通行已经恢复|不再搁浅|已(?:经)?疏通|已经打通/, 'no positive current clearance is conveyed');
    assert.equal(renewedEvent.payload.observation?.condition, 'ferry_clear');
  }, { revision: repeated.save.revision, text: renewedText, observation: renewedEvent.payload.observation ?? null });
  check(version, 'control: immutable historical receipt and prose stay unchanged', () => {
    assert.equal(JSON.stringify(old), oldJson);
    assert.equal(runtime.narrativeFallback(old, { npcMemories: [] }), oldText);
    assert.match(oldText, /靠不上岸/);
  }, {});

  const stable = await game(runtime, `${version}-stable`);
  await stable.act('observe', { targetId: 'obj_ferry', method: 'study' });
  await stable.act('observe', { targetId: 'obj_ferry_gear', method: 'study' });
  await stable.act('move', { destinationId: 'subloc_ferry_berm' });
  await stable.act('combat', { targetId: 'npc_shuiyuya' });
  check(version, 'control: clearing does not erase stable clues', () => {
    assert.ok(stable.save.state.facts.clues.includes('clue_ferry_scrubbed'));
    assert.ok(stable.save.state.facts.clues.includes('clue_wrong_way'));
  }, {});
}
const failed = results.filter(row => row.status === 'FAIL').length;
console.log(JSON.stringify({ probe: 'r02-independent-preimplementation-oracles',
  testedCommit: execFileSync('git', ['rev-parse', 'HEAD'], { cwd: root, encoding: 'utf8' }).trim(),
  scope: 'real create/prepareTurn/decide/reduce and deterministic prose, in-memory repository; no state mutation, HTTP, PG, browser or model',
  passed: results.length - failed, failed, results }, null, 2));
process.exitCode = failed ? 1 : 0;
