import { createHash, randomUUID } from 'node:crypto';
import { readFile } from 'node:fs/promises';
import { describe, expect, it, vi } from 'vitest';
import { ActionIntentSchema, DomainEventSchema, type ActionIntent, type SaveEnvelope, type TurnReceipt } from '@jiuxiao/contracts';
import { PROLOGUE_V12_RULE_VERSION } from '@jiuxiao/content/prologue-v12';
import { prepareTurn, replayEvents } from '@jiuxiao/domain';
import { AuthoritativeGameService, selectGameRuntime, selectReceiptRuntime, type GameRepository } from './authoritative-game.js';
import frozen from './p1-prologue-plugin.js';
import { createPrologueV11ReviewPlugin } from './prologue-v11-review-plugin.js';
import { createPrologueV12ReviewPlugin } from './prologue-v12-review-plugin.js';
import { readPrologueV12Observation } from './prologue-v12-observation.js';
import { prepareTurnRuntime } from './turn-runtime.js';

const old = prepareTurnRuntime(frozen);
const v11 = prepareTurnRuntime(createPrologueV11ReviewPlugin(frozen));
const candidate = prepareTurnRuntime(createPrologueV12ReviewPlugin(frozen));
const owner = 'transcendence-r02-synthetic-owner';
type Runtime = typeof candidate;

function repository() {
  const saves = new Map<string, SaveEnvelope>();
  const repo: GameRepository = {
    getForOwner: async (requester, id) => requester === owner ? structuredClone(saves.get(id) ?? null) : null,
    createForOwner: async (requester, save) => {
      if (requester !== owner || saves.has(save.saveId)) return false;
      saves.set(save.saveId, structuredClone(save));
      return true;
    },
  };
  return { repo, saves };
}

async function created(game: AuthoritativeGameService, key = randomUUID()) {
  const result = await game.create(owner, key, {});
  if (result.status !== 'created') throw new Error(result.status);
  return result.save;
}

function intent(save: SaveEnvelope, kind: ActionIntent['kind'], payload: Record<string, unknown>) {
  return ActionIntentSchema.parse({ saveId: save.saveId, actorId: save.state.playerId,
    branchId: 'root', expectedRevision: save.revision, idempotencyKey: randomUUID(), kind, payload });
}

async function journey(runtime = candidate) {
  const initial = await created(new AuthoritativeGameService(repository().repo, runtime));
  let save = structuredClone(initial);
  const steps: { intent: ActionIntent; receipt: TurnReceipt }[] = [];
  return {
    initial, steps,
    get save() { return save; },
    async act(kind: ActionIntent['kind'], payload: Record<string, unknown>) {
      const action = intent(save, kind, payload);
      const prepared = await prepareTurn({ intent: action, save, decide: runtime.rules.decide, reduce: runtime.rules.reduce });
      if (prepared.status !== 'prepared') throw new Error(JSON.stringify(prepared));
      save = prepared.save;
      steps.push({ intent: action, receipt: prepared.receipt });
      return prepared.receipt;
    },
  };
}

function observation(receipt: TurnReceipt) {
  if (receipt.decision.status !== 'accepted') throw new Error('Expected accepted observation');
  return DomainEventSchema.parse(receipt.decision.events.find(event => event.type === 'observe.result'));
}

const text = (runtime: Runtime, receipt: TurnReceipt) => runtime.narrativeFallback!(receipt, { npcMemories: [] });

async function clearAtFerry(run: Awaited<ReturnType<typeof journey>>) {
  await run.act('move', { destinationId: 'subloc_ferry_berm' });
  await run.act('combat', { targetId: 'npc_shuiyuya' });
  expect(run.save.state.facts).toMatchObject({ ferryState: 'clear', obstacleState: 'cleared' });
}

describe('prologue-v1.2 observation candidate', () => {
  it('observes both cleared subjects for the first time without manufacturing obsolete clues', async () => {
    const run = await journey();
    await clearAtFerry(run);
    const before = structuredClone(run.save);
    const ferry = await run.act('free_text', { text: '观察渡船' });
    expect(observation(ferry).payload).toMatchObject({ result: 'none',
      observation: { schemaVersion: 1, atRevision: run.save.revision, condition: 'ferry_clear' } });
    expect(observation(ferry).payload).not.toHaveProperty('clueId');
    expect(run.save.state.facts.clues).not.toContain('clue_ferry_stuck');
    expect(run.save.state.elapsedMinutes - before.state.elapsedMinutes).toBe(15);
    expect(Number(before.state.facts.stamina) - Number(run.save.state.facts.stamina)).toBe(3);
    expect(text(candidate, ferry)).toContain('不再搁浅');
    expect(text(candidate, ferry)).not.toContain('靠不上岸');
    await run.act('move', { destinationId: 'loc_wangqitai' });
    const rock = await run.act('observe', { targetId: 'obstacle_rockslide', method: 'scan' });
    expect(readPrologueV12Observation(observation(rock))).toEqual({
      schemaVersion: 1, atRevision: run.save.revision, condition: 'rockslide_cleared',
    });
    expect(run.save.state.facts.clues).not.toContain('clue_rockslide');
    expect(text(candidate, rock)).toContain('不再阻断');
    expect(text(candidate, rock)).not.toContain('堆在渡槽口');
  });

  it.each([
    ['obj_ferry', 'ferry_aground', 'ferry_clear', 'clue_ferry_stuck'],
    ['obstacle_rockslide', 'rockslide_blocked', 'rockslide_cleared', 'clue_rockslide'],
  ] as const)('records a new state on repeated %s observations while retaining the historical clue', async (target, blocked, clear, clue) => {
    const run = await journey();
    if (target === 'obstacle_rockslide') await run.act('move', { destinationId: 'loc_wangqitai' });
    const first = await run.act('observe', { targetId: target, method: 'scan' });
    expect(observation(first).payload).toMatchObject({ result: 'found', clueId: clue, observation: { condition: blocked } });
    const bytes = JSON.stringify(first), firstText = text(candidate, first);
    const repeated = await run.act('observe', { targetId: target, method: 'scan' });
    expect(observation(repeated).payload).toMatchObject({ result: 'none', observation: { condition: blocked } });
    await run.act('move', { destinationId: target === 'obj_ferry' ? 'subloc_ferry_berm' : 'subloc_reef_ledge' });
    await run.act('combat', { targetId: 'npc_shuiyuya' });
    const later = await run.act('observe', { targetId: target, method: 'scan' });
    expect(observation(later).payload).toMatchObject({ result: 'none', observation: { condition: clear } });
    expect(run.save.state.facts.clues).toContain(clue);
    expect(JSON.stringify(first)).toBe(bytes);
    expect(text(candidate, first)).toBe(firstText);
    expect(text(candidate, later)).not.toBe(firstText);
  });

  it('retains stable study discoveries across a legal bypass and gives a target-neutral repeated-gear result', async () => {
    const run = await journey();
    await run.act('observe', { targetId: 'obj_ferry', method: 'study' });
    await run.act('observe', { targetId: 'obj_ferry_gear', method: 'study' });
    await run.act('move', { destinationId: 'loc_wangqitai' });
    await run.act('observe', { targetId: 'obstacle_rockslide', method: 'scan' });
    await run.act('observe', { targetId: 'obstacle_rockslide', method: 'study' });
    const known = structuredClone(run.save.state.facts.clues);
    await run.act('move', { destinationId: 'subloc_reef_ledge' });
    await run.act('move', { destinationId: 'loc_luhuadu' });
    expect(run.save.state.facts.obstacleState).toBe('cleared');
    const ship = await run.act('observe', { targetId: 'obj_ferry', method: 'study' });
    expect(observation(ship).payload).toMatchObject({ result: 'none', observation: { condition: 'ferry_clear' } });
    const gear = await run.act('observe', { targetId: 'obj_ferry_gear', method: 'study' });
    expect(observation(gear).payload.result).toBe('none');
    expect(observation(gear).payload).not.toHaveProperty('observation');
    expect(text(candidate, gear)).toBe('这次没有发现新的线索。');
    expect(text(candidate, gear)).not.toContain('石头');
    expect(run.save.state.facts.clues).toEqual(known);
    expect(known).toEqual(expect.arrayContaining(['clue_ferry_scrubbed', 'clue_wrong_way', 'clue_crow_nest']));
  });

  it('can still discover stable ship and stone details for the first time after clearance', async () => {
    const run = await journey();
    await clearAtFerry(run);
    const ship = await run.act('observe', { targetId: 'obj_ferry', method: 'study' });
    expect(observation(ship).payload).toMatchObject({ result: 'found', clueId: 'clue_ferry_scrubbed', observation: { condition: 'ferry_clear' } });
    expect(text(candidate, ship)).toContain('芦籽');
    await run.act('move', { destinationId: 'loc_wangqitai' });
    const stone = await run.act('observe', { targetId: 'obstacle_rockslide', method: 'study' });
    expect(observation(stone).payload).toMatchObject({ result: 'found', clueId: 'clue_crow_nest', observation: { condition: 'rockslide_cleared' } });
    expect(text(candidate, stone)).toContain('干草');
  });

  it('keeps a first nighttime observation unknown even when the hidden authoritative condition is clear', async () => {
    const run = await journey();
    await clearAtFerry(run);
    // Reach night through real accepted actions, without patching the snapshot.
    while (Number(run.save.state.facts.gameMinute) < 1020) {
      await run.act('observe', { targetId: 'obj_ferry', method: 'scan' });
    }
    await run.act('move', { destinationId: 'loc_wangqitai' });
    const dark = await run.act('observe', { targetId: 'obstacle_rockslide', method: 'scan' });
    expect(observation(dark).payload).toMatchObject({ result: 'blocked', blockedReason: 'too_dark' });
    expect(observation(dark).payload).not.toHaveProperty('observation');
    expect(readPrologueV12Observation(observation(dark))).toBeUndefined();
    expect(run.save.state.facts.clues).not.toContain('clue_rockslide');
    expect(text(candidate, dark)).toBe('光线不足，这次没能辨清眼前的细节。');
  });

  it('refuses a remote target before creating any observation evidence', async () => {
    const run = await journey();
    const result = await prepareTurn({ intent: intent(run.save, 'observe', { targetId: 'obstacle_rockslide', method: 'scan' }),
      save: run.save, decide: candidate.rules.decide, reduce: candidate.rules.reduce });
    expect(result).toMatchObject({ status: 'recorded', receipt: { resultingRevision: 0,
      decision: { status: 'rejected', code: 'AUTH_UNAUTHORIZED_TARGET' } } });
    expect(run.save).toEqual(run.initial);
  });

  it('replays immutable witness-bearing events exactly and returns an old receipt unchanged on retry', async () => {
    const run = await journey();
    await run.act('observe', { targetId: 'obj_ferry', method: 'scan' });
    await clearAtFerry(run);
    await run.act('observe', { targetId: 'obj_ferry', method: 'scan' });
    await run.act('move', { destinationId: 'loc_wangqitai' });
    await run.act('observe', { targetId: 'obstacle_rockslide', method: 'scan' });
    const events = run.steps.flatMap(step => step.receipt.decision.status === 'accepted'
      ? step.receipt.decision.events.map(event => DomainEventSchema.parse(event)) : []);
    expect(replayEvents(run.initial, events, candidate.rules.reduce)).toEqual(run.save);
    const prior = run.steps[0]!;
    const retried = await prepareTurn({ intent: prior.intent, save: run.save, priorReceipt: prior.receipt,
      decide: candidate.rules.decide, reduce: candidate.rules.reduce });
    expect(retried).toEqual({ status: 'duplicate', receipt: prior.receipt });
    expect(observation(prior.receipt).payload.observation).toMatchObject({ condition: 'ferry_aground', atRevision: 1 });
  });

  it('rejects a missing, mismatched or revision-shifted witness during replay', async () => {
    const run = await journey();
    const receipt = await run.act('observe', { targetId: 'obj_ferry', method: 'scan' });
    const event = observation(receipt);
    for (const changed of [undefined, { schemaVersion: 1, atRevision: 1, condition: 'ferry_clear' },
      { schemaVersion: 1, atRevision: 2, condition: 'ferry_aground' }]) {
      const forged = { ...event, payload: { ...event.payload, observation: changed } };
      expect(() => candidate.rules.reduce(run.initial.state, forged)).toThrow('PROLOGUE_V12_OBSERVATION_INVALID');
    }
  });

  it('selects three save versions and pins the actual reused Canon artifact for the new version', async () => {
    const { repo, saves } = repository();
    const oldGame = new AuthoritativeGameService(repo, old);
    const middleGame = new AuthoritativeGameService(repo, v11, [old]);
    const newGame = new AuthoritativeGameService(repo, candidate, [v11, old]);
    const legacy = await created(oldGame, 'legacy'), middle = await created(middleGame, 'middle'), latest = await created(newGame, 'latest');
    expect(await newGame.create(owner, 'legacy', {})).toMatchObject({ status: 'created', duplicate: true, save: legacy });
    expect(await newGame.create(owner, 'middle', {})).toMatchObject({ status: 'created', duplicate: true, save: middle });
    const bytes = await readFile(new URL('../../../../packages/content/src/canon-runtime-v1.1-candidate.json', import.meta.url));
    const hash = 'sha256:' + createHash('sha256').update(bytes).digest('hex');
    expect(latest).toMatchObject({ schemaVersion: 3, ruleVersion: PROLOGUE_V12_RULE_VERSION, canonArtifactHash: hash });
    expect(selectGameRuntime(legacy, candidate, [v11, old])).toBe(old);
    expect(selectGameRuntime(middle, candidate, [v11, old])).toBe(v11);
    expect(selectGameRuntime(latest, candidate, [v11, old])).toBe(candidate);
    expect(await newGame.readCandidateCanon(owner, latest.saveId)).toMatchObject({ artifactHash: hash });
    if (latest.schemaVersion !== 3) throw new Error('Expected V3');
    const invalid = { ...latest, canonArtifactHash: ('sha256:' + '0'.repeat(64)) as `sha256:${string}` };
    expect(selectGameRuntime(invalid, candidate, [v11, old])).toBeUndefined();
    saves.set(latest.saveId, invalid);
    expect(await newGame.readCandidateCanon(owner, latest.saveId)).toBeNull();
    expect(selectGameRuntime({ ...latest, canonVersion: legacy.canonVersion }, candidate, [v11, old])).toBeUndefined();
  });

  it.each([['v1', old], ['v1.1', v11]] as const)('keeps %s receipts on their original fallback after the host selects v1.2', async (_version, runtime) => {
    const run = await journey(runtime);
    await clearAtFerry(run);
    const receipt = await run.act('observe', { targetId: 'obj_ferry', method: 'scan' });
    const previous = text(runtime, receipt), bytes = JSON.stringify(receipt);
    const selected = selectReceiptRuntime(receipt, candidate, [v11, old]);
    expect(selected).toBe(runtime);
    expect(text(selected!, receipt)).toBe(previous);
    expect(previous).toContain('靠不上岸'); // Characterize the frozen legacy behavior, not a v1.2 claim.
    expect(JSON.stringify(receipt)).toBe(bytes);
    expect(() => text(candidate, receipt)).toThrow('PROLOGUE_V12_RECEIPT_REQUIRED');
  });

  it('keeps the v1.1 consumed-ward behavior and ordinary action suggestions in v1.2', async () => {
    const run = await journey();
    await run.act('acquire_item', { itemId: 'item_bishuifu', quantity: 1 });
    await run.act('move', { destinationId: 'loc_wangqitai' });
    await run.act('move', { destinationId: 'subloc_reef_ledge' });
    await run.act('use_item', { itemId: 'item_bishuifu', targetId: 'subloc_reef_ledge' });
    const combat = await run.act('free_text', { text: '赶走灰羽鸦' });
    expect(combat.decision).toMatchObject({ status: 'accepted', events: [
      { type: 'combat.resolved', ruleVersion: PROLOGUE_V12_RULE_VERSION, payload: { outcome: 'clear' } },
      { type: 'quest.completed', ruleVersion: PROLOGUE_V12_RULE_VERSION },
    ] });
    expect(run.save.state.facts).toMatchObject({ inventory: [], effectFlags: ['effect_ward_water'], injuryFlags: [] });
    expect(candidate.actionSuggestions!(run.save).some(row => row.kind === 'observe')).toBe(true);
  });

  it.each([
    ['blocked', 'scan', '观察'], ['blocked', 'study', '细察'],
    ['clear', 'scan', '观察'], ['clear', 'study', '细察'],
  ] as const)('accepts old and neutral names for the same %s %s action without merging their request identities', async (state, method, verb) => {
    const run = await journey();
    if (state === 'clear') await clearAtFerry(run);
    await run.act('move', { destinationId: 'loc_wangqitai' });
    const oldInput = intent(run.save, 'free_text', { text: `${verb}落石堵渡` });
    const neutralInput = { ...oldInput, payload: { text: `${verb}渡槽落石` } };
    const original = await prepareTurn({ intent: oldInput, save: run.save,
      decide: candidate.rules.decide, reduce: candidate.rules.reduce });
    const neutral = await prepareTurn({ intent: neutralInput, save: run.save,
      decide: candidate.rules.decide, reduce: candidate.rules.reduce });
    expect(original.status).toBe('prepared');
    expect(neutral.status).toBe('prepared');
    if (original.status !== 'prepared' || neutral.status !== 'prepared') throw new Error('Expected both aliases to execute');
    expect(observation(neutral.receipt).payload).toEqual(observation(original.receipt).payload);
    expect(observation(neutral.receipt).payload).toMatchObject({ targetId: 'obstacle_rockslide', method });
    expect(neutral.save).toEqual(original.save);
    expect(neutral.receipt.requestFingerprint).not.toBe(original.receipt.requestFingerprint);
    expect(await prepareTurn({ intent: neutralInput, save: original.save, priorReceipt: original.receipt,
      decide: candidate.rules.decide, reduce: candidate.rules.reduce })).toEqual({ status: 'idempotency-conflict' });
  });

  it('emits executable neutral observation suggestions without changing v1.1 suggestions', async () => {
    const run = await journey();
    await run.act('move', { destinationId: 'loc_wangqitai' });
    const suggestions = candidate.actionSuggestions!(run.save).filter(row => row.id.startsWith('observe:obstacle_rockslide:'));
    expect(suggestions.map(row => [row.id, row.label, row.text])).toEqual([
      ['observe:obstacle_rockslide:scan', '观察渡槽落石', '观察渡槽落石'],
      ['observe:obstacle_rockslide:study', '细察渡槽落石', '细察渡槽落石'],
    ]);
    for (const suggestion of suggestions) {
      const prepared = await prepareTurn({ intent: intent(run.save, 'free_text', { text: suggestion.text }),
        save: run.save, decide: candidate.rules.decide, reduce: candidate.rules.reduce });
      expect(prepared.status).toBe('prepared');
      if (prepared.status !== 'prepared') throw new Error('Expected suggested action to execute');
      expect(observation(prepared.receipt).payload).toMatchObject({ targetId: 'obstacle_rockslide', method: suggestion.id.split(':').at(-1) });
    }
    const legacy = await journey(v11);
    await legacy.act('move', { destinationId: 'loc_wangqitai' });
    expect(v11.actionSuggestions!(legacy.save).filter(row => row.id.startsWith('observe:obstacle_rockslide:'))
      .map(row => row.text)).toEqual(['观察落石堵渡', '细察落石堵渡']);
  });

  it.each(['观察', '细察'])('retains existing whitespace and punctuation handling for %s with either target name', async verb => {
    const run = await journey();
    await run.act('move', { destinationId: 'loc_wangqitai' });
    const action = intent(run.save, 'free_text', { text: ` \t${verb}\t　落石堵渡　！？ \n` });
    const original = await prepareTurn({ intent: action, save: run.save,
      decide: candidate.rules.decide, reduce: candidate.rules.reduce });
    const neutral = await prepareTurn({ intent: { ...action, payload: { text: ` \t${verb}\t　渡槽落石　！？ \n` } }, save: run.save,
      decide: candidate.rules.decide, reduce: candidate.rules.reduce });
    expect(original.status).toBe('prepared');
    expect(neutral.status).toBe('prepared');
    if (original.status !== 'prepared' || neutral.status !== 'prepared') throw new Error('Expected both formatted aliases to execute');
    expect(observation(neutral.receipt).payload).toEqual(observation(original.receipt).payload);
  });

  it('does not turn an unavailable neutral target or a quoted NPC utterance into an observation', async () => {
    const run = await journey();
    const unavailable = await prepareTurn({ intent: intent(run.save, 'free_text', { text: '观察渡槽落石' }),
      save: run.save, decide: candidate.rules.decide, reduce: candidate.rules.reduce });
    expect(unavailable.status).toBe('recorded');
    const plugin = createPrologueV12ReviewPlugin(frozen);
    let parsed: ActionIntent | undefined;
    const decision = plugin.resolveFreeText!(intent(run.save, 'free_text', { text: '对岑九说：观察渡槽落石' }) as Extract<ActionIntent, { kind: 'free_text' }>,
      run.save, (action, save) => { parsed = action; return plugin.rules!.decide(action, save); });
    expect(parsed).toMatchObject({ kind: 'talk', payload: { npcId: 'npc_cenjiu', utterance: '观察渡槽落石' } });
    expect(decision.status).toBe('accepted');
    if (decision.status === 'accepted') expect(decision.events.some(event => event.type === 'observe.result')).toBe(false);
  });

  it('keeps the inherited parser entry limits when resolving the neutral alias', async () => {
    const run = await journey();
    await run.act('move', { destinationId: 'loc_wangqitai' });
    const plugin = createPrologueV12ReviewPlugin(frozen);
    const action = intent(run.save, 'free_text', { text: '观察渡槽落石' }) as Extract<ActionIntent, { kind: 'free_text' }>;
    for (const invalid of [
      { ...action, payload: { text: ' '.repeat(4000) + action.payload.text } },
      { ...action, expectedRevision: action.expectedRevision - 1 },
    ]) {
      const decide = vi.fn(plugin.rules!.decide);
      expect(plugin.resolveFreeText!(invalid, run.save, decide).status).toBe('clarify');
      expect(decide).not.toHaveBeenCalled();
    }
    const decide = vi.fn(plugin.rules!.decide);
    // The inherited decision schema rejects a self-reference; preserve that
    // failure instead of allowing the candidate alias to execute an action.
    expect(() => plugin.resolveFreeText!({ ...action, clarificationOf: action.idempotencyKey }, run.save, decide))
      .toThrow('A clarification cannot point to itself');
    expect(decide).not.toHaveBeenCalled();
  });

  it('rejects unknown or ambiguous receipt versions and cannot create this review plugin in production', async () => {
    const run = await journey();
    const receipt = await run.act('observe', { targetId: 'obj_ferry', method: 'scan' });
    expect(selectReceiptRuntime(receipt, old, [v11])).toBeUndefined();
    expect(selectReceiptRuntime(receipt, candidate, [candidate])).toBeUndefined();
    vi.stubEnv('NODE_ENV', 'production');
    try { expect(() => createPrologueV12ReviewPlugin(frozen)).toThrow('PROLOGUE_V12_REQUIRES_REVIEW_RUNTIME'); }
    finally { vi.unstubAllEnvs(); }
  });
});
