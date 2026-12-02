import { randomUUID } from 'node:crypto';
import { describe, expect, it } from 'vitest';
import {
  ActionIntentSchema, DomainEventSchema,
  type ActionIntent, type DomainEvent, type SaveEnvelope, type TurnReceipt,
} from '@jiuxiao/contracts';
import { prepareTurn, replayEvents } from '@jiuxiao/domain';
import { sceneSpec } from '../../../../packages/scene/src/index.js';
import {
  AuthoritativeGameService, selectReceiptRuntime, type GameRepository,
} from './authoritative-game.js';
import { approvedPlayerActions } from './approved-player-actions.js';
import frozen from './p1-prologue-plugin.js';
import { createPrologueV11ReviewPlugin } from './prologue-v11-review-plugin.js';
import { createPrologueV12ReviewPlugin } from './prologue-v12-review-plugin.js';
import { playerReceipt, worldView } from './player-world-view.js';
import { prepareTurnRuntime } from './turn-runtime.js';

/**
 * Independent R02 counterexamples. G tests create saves and take legal actions
 * through the real decide/reduce/prepareTurn implementations. The in-memory
 * repository only holds initial saves; it does not simulate gameplay.
 * C tests deliberately corrupt real events or privately alter a cloned state
 * to probe a component boundary. They do not establish reachable gameplay,
 * playable re-blocking, late learning, database persistence or browser safety.
 * The prose/knowledge oracles below are not imported from candidate constants.
 */
const original = prepareTurnRuntime(frozen);
const previous = prepareTurnRuntime(createPrologueV11ReviewPlugin(frozen));
const candidate = prepareTurnRuntime(createPrologueV12ReviewPlugin(frozen));
type Runtime = typeof candidate;
const owner = 'r02-independent-counterexamples';

function action(save: SaveEnvelope, kind: ActionIntent['kind'], payload: Record<string, unknown>) {
  return ActionIntentSchema.parse({
    saveId: save.saveId, actorId: save.state.playerId, branchId: 'root',
    expectedRevision: save.revision, idempotencyKey: randomUUID(), kind, payload,
  });
}

async function journey(runtime: Runtime = candidate) {
  const rows = new Map<string, SaveEnvelope>();
  const repo: GameRepository = {
    getForOwner: async (requester, id) => requester === owner ? structuredClone(rows.get(id) ?? null) : null,
    createForOwner: async (requester, save) => {
      if (requester !== owner || rows.has(save.saveId)) return false;
      rows.set(save.saveId, structuredClone(save));
      return true;
    },
  };
  const created = await new AuthoritativeGameService(repo, runtime).create(owner, randomUUID(), {});
  if (created.status !== 'created') throw new Error('Real create failed: ' + created.status);
  const initial = structuredClone(created.save);
  let save = created.save;
  const steps: { action: ActionIntent; receipt: TurnReceipt }[] = [];
  return {
    initial, steps, runtime,
    get save() { return save; },
    async act(kind: ActionIntent['kind'], payload: Record<string, unknown>) {
      const intent = action(save, kind, payload);
      const prepared = await prepareTurn({ intent, save, decide: runtime.rules.decide, reduce: runtime.rules.reduce });
      if (prepared.status !== 'prepared' || prepared.receipt.decision.status !== 'accepted') {
        throw new Error('Expected an actual accepted turn: ' + JSON.stringify(prepared));
      }
      save = prepared.save;
      steps.push({ action: intent, receipt: prepared.receipt });
      return prepared.receipt;
    },
  };
}
type Journey = Awaited<ReturnType<typeof journey>>;

function events(receipt: TurnReceipt): DomainEvent[] {
  if (receipt.decision.status !== 'accepted') throw new Error('Expected accepted receipt');
  return receipt.decision.events.map(event => DomainEventSchema.parse(event));
}
function observed(receipt: TurnReceipt) {
  const found = events(receipt).filter(event => event.type === 'observe.result');
  expect(found).toHaveLength(1);
  return found[0]!;
}
const prose = (runtime: Runtime, receipt: TurnReceipt) => runtime.narrativeFallback!(receipt, { npcMemories: [] });
const ids = (facts: readonly { id: string }[]) => facts.map(fact => fact.id);
function scene(save: SaveEnvelope, receipt?: TurnReceipt) {
  const view = worldView(save, receipt);
  if (view.gameMinute === null) throw new Error('Real save has no public clock');
  return sceneSpec({ ...view, gameMinute: view.gameMinute }, 'independent-fixed-seed');
}
async function clearFerry(run: Journey) {
  await run.act('move', { destinationId: 'subloc_ferry_berm' });
  await run.act('combat', { targetId: 'npc_shuiyuya' });
  expect(run.save.state.facts).toMatchObject({
    ferryState: 'clear', obstacleState: 'cleared', questState: { status: 'completed' },
  });
}
async function idle(run: Journey) {
  return run.act('talk', { npcId: 'npc_cenjiu', utterance: '等风吹过。' });
}

describe('R02 independent legal journeys (G1–G6)', () => {
  it.each([
    ['obj_ferry', 'ferry_clear', 'clue_ferry_stuck', /不再搁浅|通行已经恢复/, '靠不上岸'],
    ['obstacle_rockslide', 'rockslide_cleared', 'clue_rockslide', /不再阻断|通路已经打通/, '堆在渡槽口'],
  ] as const)('G1: clear first, then first scan of %s yields current clearance without obsolete discovery', async (target, condition, staleClue, present, obsolete) => {
    const run = await journey();
    await clearFerry(run);
    if (target === 'obstacle_rockslide') await run.act('move', { destinationId: 'loc_wangqitai' });
    expect((run.save.state.facts.observationLog as { targetId: string }[]).some(row => row.targetId === target)).toBe(false);
    const receipt = await run.act('observe', { targetId: target, method: 'scan' });
    expect(observed(receipt).payload).toMatchObject({ result: 'none', observation: { condition, atRevision: run.save.revision } });
    expect(prose(candidate, receipt)).toMatch(present);
    expect(prose(candidate, receipt)).not.toContain(obsolete);
    const view = worldView(run.save, receipt);
    expect(ids(view.knownFacts)).not.toContain(staleClue);
    expect(view.currentObservation).toMatchObject({ condition, targetId: target });
    expect(scene(run.save, receipt).anchors.map(anchor => anchor.id)).not.toContain('fact:' + staleClue);
  });

  it.each([
    ['obj_ferry', 'ferry_aground', 'ferry_clear', 'clue_ferry_stuck'],
    ['obstacle_rockslide', 'rockslide_blocked', 'rockslide_cleared', 'clue_rockslide'],
  ] as const)('G2/G4: observe %s, clear, observe again; history remains but its old condition is not current', async (target, oldCondition, newCondition, historicalClue) => {
    const run = await journey();
    if (target === 'obstacle_rockslide') await run.act('move', { destinationId: 'loc_wangqitai' });
    const first = await run.act('observe', { targetId: target, method: 'scan' });
    const serialized = JSON.stringify(first), oldProse = prose(candidate, first);
    expect(worldView(run.save, first).currentObservation?.condition).toBe(oldCondition);
    const beforeAnchors = scene(run.save, first).anchors.map(anchor => anchor.id);
    expect(beforeAnchors).toContain('fact:' + historicalClue);
    await run.act('move', { destinationId: target === 'obj_ferry' ? 'subloc_ferry_berm' : 'subloc_reef_ledge' });
    await run.act('combat', { targetId: 'npc_shuiyuya' });
    const receipt = await run.act('observe', { targetId: target, method: 'scan' });
    expect(observed(receipt).payload).toMatchObject({ result: 'none', observation: { condition: newCondition } });
    const view = worldView(run.save, receipt);
    expect(ids(view.knownFacts)).toContain(historicalClue);
    expect(ids(view.currentFacts)).not.toContain(historicalClue);
    expect(scene(run.save, receipt).anchors.map(anchor => anchor.id)).not.toContain('fact:' + historicalClue);
    expect(JSON.stringify(first)).toBe(serialized);
    expect(prose(candidate, first)).toBe(oldProse);
    expect(worldView(run.save, first).currentObservation).toBeNull();
    const prior = run.steps.find(step => step.receipt === first)!;
    expect(await prepareTurn({ intent: prior.action, save: run.save, priorReceipt: first,
      decide: candidate.rules.decide, reduce: candidate.rules.reduce })).toEqual({ status: 'duplicate', receipt: first });
  });

  it('G3: three stable discoveries survive actual clearing and a later unrelated turn', async () => {
    const run = await journey();
    await run.act('observe', { targetId: 'obj_ferry', method: 'study' });
    await run.act('observe', { targetId: 'obj_ferry_gear', method: 'study' });
    await run.act('move', { destinationId: 'loc_wangqitai' });
    await run.act('observe', { targetId: 'obstacle_rockslide', method: 'study' });
    await run.act('move', { destinationId: 'subloc_reef_ledge' });
    await run.act('combat', { targetId: 'npc_shuiyuya' });
    await run.act('move', { destinationId: 'loc_luhuadu' });
    const talk = await idle(run);
    const stable = ['clue_ferry_scrubbed', 'clue_wrong_way', 'clue_crow_nest'];
    expect(ids(worldView(run.save, talk).knownFacts)).toEqual(expect.arrayContaining(stable));
    expect(ids(worldView(run.save, talk).currentFacts)).toEqual(expect.arrayContaining(stable));
    expect(worldView(run.save, talk).currentObservation).toBeNull();
    const studyAgain = await run.act('observe', { targetId: 'obj_ferry_gear', method: 'study' });
    expect(observed(studyAgain).payload.result).toBe('none');
    expect(prose(candidate, studyAgain)).not.toContain('石头');
    expect(run.save.state.facts.clues).toEqual(expect.arrayContaining(stable));
  });

  it.each([['v1', original], ['v1.1', previous], ['v1.2', candidate]] as const)(
    'G4: %s events replay exactly and historical receipt dispatch retains the original meaning', async (_name, runtime) => {
      const run = await journey(runtime);
      const first = await run.act('observe', { targetId: 'obj_ferry', method: 'scan' });
      const frozenText = prose(runtime, first), serialized = JSON.stringify(first);
      await clearFerry(run);
      const last = await run.act('observe', { targetId: 'obj_ferry', method: 'scan' });
      expect(replayEvents(run.initial, run.steps.flatMap(step => events(step.receipt)), runtime.rules.reduce)).toEqual(run.save);
      const selected = selectReceiptRuntime(first, candidate, [previous, original]);
      expect(selected).toBe(runtime);
      expect(prose(selected!, first)).toBe(frozenText);
      expect(JSON.stringify(first)).toBe(serialized);
      expect(prose(runtime, last)).not.toBe('');
      if (runtime !== candidate) {
        expect(() => prose(candidate, first)).toThrow('PROLOGUE_V12_RECEIPT_REQUIRED');
        expect(observed(first).payload).not.toHaveProperty('observation');
      }
    },
  );

  it.each([false, true])('G5: real idle-talk journey to dusk yields unknown, with earlier clearance=%s', async wasCleared => {
    const run = await journey();
    if (wasCleared) await clearFerry(run);
    let talks = 0;
    const startingStamina = run.save.state.facts.stamina;
    while (Number(run.save.state.facts.gameMinute) < 1005) {
      await idle(run);
      if (++talks > 47) throw new Error('Talk must advance the real clock');
    }
    expect(talks).toBe(wasCleared ? 44 : 47);
    expect(run.save.state.facts.stamina).toBe(startingStamina);
    await run.act('move', { destinationId: 'loc_wangqitai' });
    expect(run.save.state.facts.gameMinute).toBe(1020);
    const receipt = await run.act('observe', { targetId: 'obstacle_rockslide', method: 'scan' });
    expect(observed(receipt).payload).toMatchObject({ result: 'blocked', blockedReason: 'too_dark' });
    expect(observed(receipt).payload).not.toHaveProperty('observation');
    const text = prose(candidate, receipt);
    expect(text).toMatch(/不足|辨不清|没能辨清/);
    expect(text).not.toMatch(/不再阻断|通路已经打通|仍堵在/);
    const view = worldView(run.save, receipt);
    expect(view.currentObservation).toBeNull();
    expect(ids(view.knownFacts)).not.toContain('clue_rockslide');
    // Unknown perception does not erase the player's earlier public action.
    expect(view.obstacleCleared).toBe(wasCleared);
    expect(replayEvents(run.initial, run.steps.flatMap(step => events(step.receipt)), candidate.rules.reduce)).toEqual(run.save);
  });

  it('G6: an unrelated revision retires only freshness, not acquired knowledge, and a repeat renews perception', async () => {
    const run = await journey();
    const first = await run.act('observe', { targetId: 'obj_ferry', method: 'scan' });
    const learned = structuredClone(run.save.state.facts.clues);
    const talk = await idle(run);
    expect(worldView(run.save, talk).currentObservation).toBeNull();
    expect(worldView(run.save, first).currentObservation).toBeNull();
    expect(ids(worldView(run.save, talk).currentFacts)).toContain('clue_ferry_stuck');
    expect(scene(run.save, talk).anchors.map(anchor => anchor.id)).toContain('fact:clue_ferry_stuck');
    const repeat = await run.act('observe', { targetId: 'obj_ferry', method: 'scan' });
    expect(observed(repeat).payload.result).toBe('none');
    expect(worldView(run.save, repeat).currentObservation).toMatchObject({ condition: 'ferry_aground', atRevision: run.save.revision });
    expect(run.save.state.facts.clues).toEqual(learned);
    expect(prose(candidate, repeat)).toMatch(/仍搁在|尚未恢复通行/);
  });

  it('G-scope: another real save at the same revision and an inaccessible actual target cannot acquire this witness', async () => {
    const left = await journey(), right = await journey();
    const leftReceipt = await left.act('observe', { targetId: 'obj_ferry', method: 'scan' });
    await right.act('observe', { targetId: 'obj_ferry', method: 'scan' });
    expect(left.save.revision).toBe(right.save.revision);
    expect(left.save.saveId).not.toBe(right.save.saveId);
    expect(worldView(right.save, leftReceipt).currentObservation).toBeNull();
    const denied = await prepareTurn({
      intent: action(right.save, 'observe', { targetId: 'obstacle_rockslide', method: 'study' }),
      save: right.save, decide: candidate.rules.decide, reduce: candidate.rules.reduce,
    });
    expect(denied).toMatchObject({ status: 'recorded', receipt: {
      resultingRevision: right.save.revision, decision: { status: 'rejected', code: 'AUTH_UNAUTHORIZED_TARGET' },
    } });
    expect(right.save.state.facts.clues).not.toContain('clue_crow_nest');
  });
});

describe('R02 independent component counterfactuals (not playable paths)', () => {
  const corruptions: [string, (event: DomainEvent) => void][] = [
    ['false condition', event => { (event.payload.observation as Record<string, unknown>).condition = 'ferry_clear'; }],
    ['missing witness', event => { delete event.payload.observation; }],
    ['late revision', event => { (event.payload.observation as Record<string, unknown>).atRevision = 2; }],
    ['extra hidden field', event => { (event.payload.observation as Record<string, unknown>).secret = 'unapproved'; }],
    ['wrong target', event => { event.payload.targetId = 'obstacle_rockslide'; }],
    ['stamp on stable gear', event => { event.payload.targetId = 'obj_ferry_gear'; }],
    ['wrong clue', event => { event.payload.clueId = 'clue_crow_nest'; }],
    ['none still grants clue', event => { event.payload.result = 'none'; }],
    ['daytime blocked', event => { event.payload.result = 'blocked'; event.payload.blockedReason = 'too_dark'; delete event.payload.observation; }],
    ['wrong branch', event => { event.branchId = 'invented-branch'; }],
    ['wrong save', event => { event.saveId = 'another-save'; }],
    ['wrong source', event => { event.source = 'NARRATIVE' as DomainEvent['source']; }],
  ];
  it.each(corruptions)('C-witness: real replay rejects %s rather than authorizing a current fact', async (_name, corrupt) => {
    const run = await journey();
    const receipt = await run.act('observe', { targetId: 'obj_ferry', method: 'scan' });
    const event = structuredClone(observed(receipt));
    corrupt(event);
    expect(() => replayEvents(run.initial, [event], candidate.rules.reduce)).toThrow();
  });

  it.each([
    ['wrong clue ID', { clueId: 'clue_crow_nest' }],
    ['scan has no discovery binding', { method: 'scan' }],
    ['wrong clue level', { clueLevel: 1 }],
  ] as const)('C-prose: a forged stable-target receipt with %s cannot publish an unrelated clue', async (_name, patch) => {
    const run = await journey();
    const receipt = await run.act('observe', { targetId: 'obj_ferry_gear', method: 'study' });
    expect(observed(receipt).payload).toMatchObject({ result: 'found', clueId: 'clue_wrong_way', clueLevel: 2 });
    const forged = structuredClone(receipt);
    if (forged.decision.status !== 'accepted') throw new Error('Expected accepted receipt');
    Object.assign(forged.decision.events[0]!.payload, patch);
    expect(() => prose(candidate, forged)).toThrow('PROLOGUE_V12_OBSERVATION_INVALID');
    expect(() => replayEvents(run.initial, events(forged), candidate.rules.reduce)).toThrow('PROLOGUE_V12_OBSERVATION_INVALID');
  });

  it.each([false, true])('C-hidden: changing only undisclosed obstruction fields leaves projection/actions identical, public completion=%s', async completed => {
    const run = await journey();
    await run.act('observe', { targetId: 'obj_ferry', method: 'scan' });
    if (completed) await clearFerry(run);
    const originalSave = run.save;
    const counterfactual = structuredClone(originalSave);
    // Deliberately not claimed to be a reachable rule state: quest and private
    // obstruction invariants may disagree. This isolates read-side dependence.
    counterfactual.state.facts.ferryState = completed ? 'aground' : 'clear';
    counterfactual.state.facts.obstacleState = completed ? 'blocked' : 'cleared';
    expect(worldView(counterfactual)).toEqual(worldView(originalSave));
    expect(scene(counterfactual)).toEqual(scene(originalSave));
    expect(approvedPlayerActions(counterfactual)).toEqual(approvedPlayerActions(originalSave));
  });

  it('C-version: a mixed-version receipt cannot be dispatched and a forged branch cannot become current', async () => {
    const run = await journey();
    const receipt = await run.act('observe', { targetId: 'obj_ferry', method: 'scan' });
    const mixed = structuredClone(receipt);
    if (mixed.decision.status !== 'accepted') throw new Error('Expected accepted receipt');
    mixed.decision.events[0]!.ruleVersion = previous.rules.ruleVersion;
    expect(selectReceiptRuntime(mixed, candidate, [previous, original])).toBeUndefined();
    const branched = structuredClone(receipt);
    if (!('branchId' in branched)) throw new Error('Expected V2 receipt');
    branched.branchId = 'invented-branch';
    expect(worldView(run.save, branched).currentObservation).toBeNull();
    const publicReceipt = playerReceipt(receipt);
    expect(JSON.stringify(publicReceipt)).not.toContain('"ferryState"');
    expect(JSON.stringify(publicReceipt)).not.toContain('"obstacleState"');
  });
});
