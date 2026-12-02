#!/usr/bin/env node
/** Characterize real rule/presentation behavior; no database, model or network calls. */
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { existsSync } from 'node:fs';
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';

const root = resolve(process.argv[2] ?? '.');
const load = path => import(pathToFileURL(resolve(root, path)).href);
const { prepareTurn } = await load('packages/domain/dist/index.js');
const { default: frozen } = await load('apps/api/dist/services/p1-prologue-plugin.js');
const { prepareTurnRuntime } = await load('apps/api/dist/services/turn-runtime.js');
const { AuthoritativeGameService } = await load('apps/api/dist/services/authoritative-game.js');
const runtimes = [['prologue-v1', prepareTurnRuntime(frozen)]];
if (existsSync(resolve(root, 'apps/api/dist/services/prologue-v11-review-plugin.js'))) {
  const { createPrologueV11ReviewPlugin } = await load('apps/api/dist/services/prologue-v11-review-plugin.js');
  runtimes.push(['prologue-v1.1', prepareTurnRuntime(createPrologueV11ReviewPlugin(frozen))]);
}

let sequence = 0;
const rows = [];
for (const [version, runtime] of runtimes) {
  const service = new AuthoritativeGameService({ getForOwner: async () => null, createForOwner: async () => true }, runtime);
  const created = await service.create('r01-synthetic-owner', 'clear-before-observe-' + version, {});
  assert.equal(created.status, 'created');
  let save = created.save;
  const act = async (kind, payload) => {
    const intent = { saveId: save.saveId, actorId: save.state.playerId, branchId: 'root',
      expectedRevision: save.revision, idempotencyKey: '00000000-0000-4000-8000-' + String(++sequence).padStart(12, '0'), kind, payload };
    const result = await prepareTurn({ intent, save, decide: runtime.rules.decide, reduce: runtime.rules.reduce });
    assert.equal(result.status, 'prepared', JSON.stringify(result));
    save = result.save;
    return result.receipt;
  };
  await act('move', { destinationId: 'subloc_ferry_berm' });
  await act('combat', { targetId: 'npc_shuiyuya' });
  assert.equal(save.state.facts.ferryState, 'clear');
  assert.equal(save.state.facts.obstacleState, 'cleared');
  const ferryReceipt = await act('observe', { targetId: 'obj_ferry', method: 'scan' });
  const ferryText = runtime.narrativeFallback(ferryReceipt, { npcMemories: [] });
  const ferryClue = ferryReceipt.decision.events.find(event => event.type === 'observe.result')?.payload.clueId;
  rows.push({ version, observation: 'first ferry scan after clearance', revision: save.revision,
    state: { ferryState: save.state.facts.ferryState, obstacleState: save.state.facts.obstacleState },
    clueId: ferryClue, text: ferryText, staleBlockedAssertion: ferryText.includes('靠不上岸') });

  if (existsSync(resolve(root, 'apps/api/dist/services/player-world-view.js'))) {
    const { worldView } = await load('apps/api/dist/services/player-world-view.js');
    const { sceneSpec } = await load('packages/scene/dist/index.js');
    const view = worldView(save);
    rows.at(-1).sceneAnchors = sceneSpec({ ...view, obstacleCleared: true }, 'r01-fixed-seed').anchors
      .filter(anchor => anchor.kind === 'fact').map(({ factId, label }) => ({ factId, label }));
  }
  await act('move', { destinationId: 'loc_wangqitai' });
  const rockReceipt = await act('observe', { targetId: 'obstacle_rockslide', method: 'scan' });
  const rockText = runtime.narrativeFallback(rockReceipt, { npcMemories: [] });
  rows.push({ version, observation: 'first rockslide scan after clearance', revision: save.revision,
    state: { ferryState: save.state.facts.ferryState, obstacleState: save.state.facts.obstacleState },
    clueId: rockReceipt.decision.events.find(event => event.type === 'observe.result')?.payload.clueId,
    text: rockText, staleBlockedAssertion: rockText.includes('堆在渡槽口') });
}

console.log(JSON.stringify({ probe: 'transcendence-r01-observation-staleness',
  testedCommit: execFileSync('git', ['rev-parse', 'HEAD'], { cwd: root, encoding: 'utf8' }).trim(),
  status: rows.every(row => row.staleBlockedAssertion) ? 'INCONSISTENCY_REPRODUCED' : 'BEHAVIOR_CHANGED_REVIEW_REQUIRED',
  scope: 'real deterministic rules and fallback; in-memory repository; no HTTP, database, external model or generated image', rows }, null, 2));
