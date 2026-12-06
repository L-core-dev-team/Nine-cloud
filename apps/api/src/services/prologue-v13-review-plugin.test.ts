import { randomUUID } from 'node:crypto';
import { describe, expect, it, vi } from 'vitest';
import { ActionIntentSchema, type ActionIntent, type DomainEvent, type SaveEnvelope, type TurnReceipt } from '@jiuxiao/contracts';
import { prepareTurn, replayEvents } from '@jiuxiao/domain';
import { PROLOGUE_V13_RULE_VERSION } from '@jiuxiao/content/prologue-v13';
import { AuthoritativeGameService, selectGameRuntime, type GameRepository } from './authoritative-game.js';
import { prepareTurnRuntime } from './turn-runtime.js';
import { createPrologueV13ReviewPlugin } from './prologue-v13-review-plugin.js';
import { createPrologueV12ReviewPlugin } from './prologue-v12-review-plugin.js';
import { assertR06SaveMemoryPolicy, R06_MEMORY_POLICY_VERSION, R06_VISIBILITY_POLICY_VERSION } from './r06-memory-policy.js';
import { readR06FerryWitness, r06GrantsForEvent } from './r06-ferry-witness.js';
import frozen from './p1-prologue-plugin.js';
import { TRANSCENDENCE_R03_ENGINEERING_IDENTITY } from './transcendence-r03-identity.js';
import { TRANSCENDENCE_R05_ENGINEERING_IDENTITY } from './transcendence-r05-identity.js';

// Rules-component tests, not an admission or deployment authorization.
const runtime = prepareTurnRuntime(createPrologueV13ReviewPlugin(frozen));
const previous = prepareTurnRuntime(createPrologueV12ReviewPlugin(frozen));
async function journey(selected = runtime, mode: 'continue' | 'forgetting' = 'continue') {
  const owner = 'r06-component-' + randomUUID(), saves = new Map<string, SaveEnvelope>();
  const repo: GameRepository = {
    getForOwner: async (who, id) => who === owner ? saves.get(id) ?? null : null,
    createForOwner: async (who, save) => { if (who !== owner || saves.has(save.saveId)) return false; saves.set(save.saveId, save); return true; },
  };
  const created = await new AuthoritativeGameService(repo, selected).create(owner, randomUUID(), { memoryMode: mode });
  if (created.status !== 'created') throw Error(created.status);
  const initial = structuredClone(created.save), events: DomainEvent[] = [];
  let save = structuredClone(initial);
  const input = (kind: ActionIntent['kind'], payload: Record<string, unknown>) => ActionIntentSchema.parse({
    saveId: save.saveId, actorId: save.state.playerId, branchId: 'root', expectedRevision: save.revision,
    idempotencyKey: randomUUID(), kind, payload,
  });
  return { initial, events, input, get save() { return save; },
    async act(kind: ActionIntent['kind'], payload: Record<string, unknown>) {
      const action = input(kind, payload), before = structuredClone(save);
      const result = await prepareTurn({ intent: action, save, decide: selected.rules.decide, reduce: selected.rules.reduce });
      if (result.status !== 'prepared') throw Error(JSON.stringify(result));
      save = result.save;
      if (result.receipt.decision.status !== 'accepted') throw Error('Accepted receipt required');
      events.push(...result.receipt.decision.events);
      return { action, before, receipt: result.receipt };
    },
  };
}
const talk = { npcId: 'npc_cenjiu', utterance: '这石头怎么办' };
const firstEvent = (receipt: TurnReceipt) => { if (receipt.decision.status !== 'accepted') throw Error('Expected accepted'); return receipt.decision.events[0]!; };

describe('explicit v1.3 authorized ferry witness candidate', () => {
  it.each(['continue', 'forgetting'] as const)('pins a new %s memory/visibility identity without migrating old saves', async mode => {
    const candidate = await journey(runtime, mode), old = await journey(previous, mode);
    expect(candidate.save).toMatchObject({ schemaVersion: 3, ruleVersion: PROLOGUE_V13_RULE_VERSION,
      memoryPolicyVersion: R06_MEMORY_POLICY_VERSION, memoryPolicy: { visibilityPolicyVersion: R06_VISIBILITY_POLICY_VERSION } });
    expect(assertR06SaveMemoryPolicy(candidate.save)).toBe(mode);
    expect(() => assertR06SaveMemoryPolicy(old.save)).toThrow('R06_MEMORY_POLICY_MISMATCH');
    expect(selectGameRuntime(old.save, runtime, [previous])).toBe(previous);
    expect(selectGameRuntime(candidate.save, runtime, [previous])).toBe(runtime);
  });

  it('grants a same-place visible witness, keeps ordinary conversations historical and does not broadcast remote clearing', async () => {
    const run = await journey();
    const blocked = await run.act('free_text', { text: '对岑九说：这石头怎么办' });
    const event = firstEvent(blocked.receipt);
    expect(readR06FerryWitness(event)).toMatchObject({ ferryState: 'aground', atRevision: 1 });
    expect(r06GrantsForEvent(event)).toMatchObject([{ npcId: 'npc_cenjiu', memoryClass: 'current-state',
      authorizationPolicyVersion: R06_VISIBILITY_POLICY_VERSION, authorizedFacts: { ferryWitness: { ferryState: 'aground' } } }]);
    const ordinary = await run.act('talk', { npcId: 'npc_cenjiu', utterance: '不要去望气台' });
    expect(r06GrantsForEvent(firstEvent(ordinary.receipt))).toMatchObject([{ memoryClass: 'historical-event' }]);
    await run.act('acquire_item', { itemId: 'item_bishuifu', quantity: 1 });
    await run.act('move', { destinationId: 'loc_wangqitai' });
    const denied = await prepareTurn({ intent: run.input('talk', talk), save: run.save,
      decide: runtime.rules.decide, reduce: runtime.rules.reduce });
    expect(denied).toMatchObject({ status: 'recorded', receipt: { decision: { status: 'rejected' } } });
    await run.act('move', { destinationId: 'subloc_reef_ledge' });
    await run.act('use_item', { itemId: 'item_bishuifu', targetId: 'subloc_reef_ledge' });
    const clear = await run.act('combat', { targetId: 'npc_shuiyuya' });
    expect(clear.receipt.decision.status === 'accepted' && clear.receipt.decision.events.flatMap(r06GrantsForEvent)).toEqual([]);
    await run.act('move', { destinationId: 'loc_luhuadu' });
    const later = await run.act('talk', talk);
    expect(readR06FerryWitness(firstEvent(later.receipt))).toMatchObject({ ferryState: 'clear' });
    expect(runtime.narrativeFallback!(later.receipt, { npcMemories: [] })).toContain('已不再搁浅');
    expect(runtime.narrativeFallback!(blocked.receipt, { npcMemories: [] })).toContain('仍搁在浅处');
    expect(replayEvents(run.initial, run.events, runtime.rules.reduce)).toEqual(run.save);
  });

  it('rejects coerced, missing, forged or misplaced witnesses before they can enter memory', async () => {
    const run = await journey(), step = await run.act('talk', talk), event = firstEvent(step.receipt);
    const witness = readR06FerryWitness(event)!;
    for (const altered of [
      { ...event, payload: { ...event.payload, ferryWitness: { ...witness, ferryState: ['clear'] } } },
      { ...event, payload: { ...event.payload, ferryWitness: { ...witness, atRevision: event.afterRevision + 1 } } },
      { ...event, payload: { ...event.payload, ferryWitness: undefined } },
    ]) {
      expect(readR06FerryWitness(altered)).toBeUndefined();
      expect(() => r06GrantsForEvent(altered)).toThrow('R06_FERRY_WITNESS_INVALID');
      expect(() => runtime.rules.reduce(step.before.state, altered)).toThrow();
    }
    const wrongValue = { ...event, payload: { ...event.payload, ferryWitness: { ...witness, ferryState: 'clear' } } };
    expect(() => runtime.rules.reduce(step.before.state, wrongValue)).toThrow('R06_FERRY_WITNESS_INVALID');
    const fakeObservation = { ...event, type: 'observe.result' };
    expect(readR06FerryWitness(fakeObservation)).toBeUndefined();
    expect(() => runtime.rules.reduce(step.before.state, fakeObservation)).toThrow();
    expect(r06GrantsForEvent({ ...event, branchId: 'foreign' })).toEqual([]);
  });

  it('does not render memory from a different save or unqualified legacy context', async () => {
    const run = await journey(), { receipt } = await run.act('talk', talk);
    expect(() => runtime.narrativeFallback!(receipt, { npcMemories: [], memoryEvidence: {
      version: 'authorized-temporal-r06-v1', saveId: 'foreign', branchId: 'root', rulesVersion: PROLOGUE_V13_RULE_VERSION,
      throughRevision: receipt.resultingRevision, gameMinute: 'clockMinute' in receipt ? receipt.clockMinute : 0,
    } })).toThrow('INVALID_NARRATIVE_MEMORY_EVIDENCE');
    expect(() => runtime.narrativeFallback!(receipt, { npcMemories: [{ npcId: 'npc_cenjiu', observations: [{
      summary: '未获授权的旧说法', accessibility: 1,
    }] }] })).toThrow('INVALID_NARRATIVE_MEMORY_EVIDENCE');
  });

  it('replays the real 256-to-257 bounded-log transition with the full before-state preserved', async () => {
    const run = await journey();
    for (let i = 0; i < 257; i++) await run.act('talk', talk);
    expect(run.save.state.facts.npcInteractionLog).toHaveLength(256);
    const event = run.events.at(-1)!;
    const delta = event.payload.stateDelta as { factChanges: { key: string; before: { value: unknown[] }; after: { value: unknown[] } }[] };
    const log = delta.factChanges.find(change => change.key === 'npcInteractionLog')!;
    expect(log.before.value).toHaveLength(256); expect(log.after.value).toHaveLength(256);
    expect(replayEvents(run.initial, run.events, runtime.rules.reduce)).toEqual(run.save);
  }, 30_000);

  it('refuses production creation instead of inheriting previous candidate approval', () => {
    vi.stubEnv('NODE_ENV', 'production');
    try { expect(() => createPrologueV13ReviewPlugin(frozen)).toThrow('PROLOGUE_V13_REQUIRES_REVIEW_RUNTIME'); }
    finally { vi.unstubAllEnvs(); }
  });

  it('refuses earlier explicit engineering identities and a development runtime with only historical approval', () => {
    const { reviewApproval: _historical, ...base } = frozen;
    for (const engineeringIdentity of [TRANSCENDENCE_R03_ENGINEERING_IDENTITY, TRANSCENDENCE_R05_ENGINEERING_IDENTITY]) {
      expect(() => createPrologueV13ReviewPlugin({ ...base, engineeringIdentity })).toThrow('PROLOGUE_V13_REQUIRES_REVIEW_RUNTIME');
    }
    vi.stubEnv('NODE_ENV', 'development');
    try { expect(() => createPrologueV13ReviewPlugin(frozen)).toThrow('PROLOGUE_V13_REQUIRES_REVIEW_RUNTIME'); }
    finally { vi.unstubAllEnvs(); }
  });
});
