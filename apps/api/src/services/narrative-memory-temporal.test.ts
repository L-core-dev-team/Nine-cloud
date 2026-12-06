import { describe, expect, it, vi } from 'vitest';
import type { DomainEvent, SaveEnvelopeV2, TurnReceipt } from '@jiuxiao/contracts';
import {
  AUTHORIZED_TEMPORAL_MEMORY_VERSION, createNpcMemoryJournal, prepareNpcMemoryTurn,
  formatTemporalMemoryObservation, type AuthorizedRecallObservation, type MemoryClass,
} from '@jiuxiao/domain';
import { NarrativeScheduler, type NarrativeContext, type RoleAdapter } from './narrative-scheduler.js';
import { providerAdapter } from './provider-narrative.js';
import { buildNarrativeMemoryContext, type AuthorizedObservationPageReader } from './narrative-memory-context.js';
import { assertP1SaveMemoryPolicy, createP1SaveMemoryPolicy } from './p1-memory-policy.js';

const npcId = 'npc_temporal', saveId = 'temporal-memory-fixture', ruleVersion = 'temporal-memory-fixture-v1';
const uid = (n: number) => `00000000-0000-4000-8000-${String(n).padStart(12, '0')}`;
function receipt(revision = 3, minute = 45): TurnReceipt {
  const event: DomainEvent = { id: uid(900 + revision), saveId, branchId: 'root', type: 'talk.occurred',
    beforeRevision: revision - 1, afterRevision: revision, occurredAt: '2026-12-06T00:00:00.000Z', source: 'RULES',
    ruleVersion, payload: { npcId, topicTag: 'topic_gate', outcome: 'idle' } };
  return { saveId, idempotencyKey: uid(800 + revision), requestFingerprint: `sha256:v1:${'a'.repeat(64)}`,
    branchId: 'root', rulesVersion: ruleVersion, clockMinute: minute, rng: { seed: null, draws: 0 },
    resultingRevision: revision, decision: { status: 'accepted', outcome: 'success', nextRevision: revision, events: [event] } };
}
function save(mode: 'continue' | 'forgetting' = 'continue', revision = 3): SaveEnvelopeV2 {
  const memoryPolicy = createP1SaveMemoryPolicy(mode);
  return { schemaVersion: 2, saveId, revision, ruleVersion, canonVersion: 'fixture-canon',
    memoryPolicyVersion: memoryPolicy.policyVersion, memoryMode: mode, memoryPolicy,
    state: { playerId: 'player', locationId: 'gate', elapsedMinutes: 0, facts: {} } };
}
function row(id: number, revision: number, summary: string, memoryClass: MemoryClass = 'current-state', topicTag = 'topic_gate', minute = 0): AuthorizedRecallObservation {
  const event: DomainEvent = { id: uid(id), saveId, branchId: 'root', type: 'talk.occurred', beforeRevision: revision - 1,
    afterRevision: revision, occurredAt: '2026-12-06T00:00:00.000Z', source: 'RULES', ruleVersion,
    payload: { npcId, topicTag, outcome: 'idle' } };
  const prepared = prepareNpcMemoryTurn({ journal: createNpcMemoryJournal(saveId, revision - 1), saveId,
    beforeRevision: revision - 1, afterRevision: revision, events: [event], observedAtMinute: minute,
    policyForNpc: () => 'continue-v1', grantsForEvent: () => [{ npcId, eventId: event.id, channel: 'witnessed',
      authorizationPolicyVersion: 'temporal-fixture-authorization', memoryClass, authorizedFields: ['summary', 'topicTag'],
      authorizedFacts: { summary, topicTag }, visibleSummary: summary }] });
  if (prepared.status !== 'prepared') throw Error('fixture preparation failed');
  return { ...prepared.authorizedObservations[0]!, supersessions: [] };
}
const reader = (rows: AuthorizedRecallObservation[]) => vi.fn<AuthorizedObservationPageReader>(async (_owner, _save, _npc, _cursor, _limit, through) => ({
  items: rows.filter(item => item.eventRevision <= (through ?? Infinity)), nextCursor: null,
}));
const build = (rows: AuthorizedRecallObservation[], turn = receipt(), envelope = save()) => buildNarrativeMemoryContext({
  ownerId: 'owner', receipt: turn, save: envelope, readAuthorizedPage: reader(rows), semantics: AUTHORIZED_TEMPORAL_MEMORY_VERSION,
});
const scheduler = (adapter: RoleAdapter) => new NarrativeScheduler({ story: { enabled: true, timeoutMs: 1000, maxOutputTokens: 10, retries: 0, primary: adapter } }, 10);

describe('explicit candidate temporal NPC narrative context', () => {
  it('matches an authorized structured topic without leaking its internal cue into prose or changing legacy retrieval', async () => {
    const rows = [row(1, 1, '岑九见到渡船仍搁浅。'), row(2, 2, '与渡口无关的另一件事。', 'historical-event', 'other_topic')];
    const read = reader(rows);
    const temporal = await buildNarrativeMemoryContext({ ownerId: 'owner', receipt: receipt(), save: save(), readAuthorizedPage: read,
      semantics: AUTHORIZED_TEMPORAL_MEMORY_VERSION });
    expect(temporal.npcMemories[0]?.observations.map(item => item.summary)).toEqual(['岑九见到渡船仍搁浅。']);
    expect(temporal.npcMemories[0]?.observations[0]?.evidence).toMatchObject({ npcId, memoryClass: 'current-state', status: 'last-observed', eventRevision: 1 });
    expect(JSON.stringify(temporal)).not.toContain('topic_gate');
    expect(read.mock.calls[0]?.[5]).toBe(3);
    expect(await buildNarrativeMemoryContext({ ownerId: 'owner', receipt: receipt(), save: save(), readAuthorizedPage: read })).toEqual({ npcMemories: [] });
  });

  it('keeps all observations in the original decay sequence even when only one structured topic matches', async () => {
    const rows = [row(1, 1, '岑九见到渡船仍搁浅。'), ...Array.from({ length: 16 }, (_, n) => row(n + 2, 2,
      '后来获知的无关事情。', 'historical-event', 'other_topic'))];
    const context = await build(rows, receipt(2, 0), save('forgetting', 2));
    expect(context.npcMemories[0]?.observations).toHaveLength(1);
    expect(context.npcMemories[0]?.observations[0]?.accessibility).toBe(0.5);
    expect(context.npcMemories[0]?.observations[0]?.summary).toBe(rows[0]!.summary);
  });

  it('allows a new pinned policy only on the explicit semantic version and never silently changes memory mode', async () => {
    const input = { ownerId: 'owner', receipt: receipt(), save: save(), readAuthorizedPage: reader([]), assertMemoryPolicy: assertP1SaveMemoryPolicy };
    await expect(buildNarrativeMemoryContext(input)).rejects.toThrow('NARRATIVE_MEMORY_SEMANTICS_REQUIRED');
    await expect(buildNarrativeMemoryContext({ ...input, semantics: 'unknown' as never })).rejects.toThrow('NARRATIVE_MEMORY_SEMANTICS_UNAVAILABLE');
    await expect(buildNarrativeMemoryContext({ ...input, save: save('forgetting'), semantics: AUTHORIZED_TEMPORAL_MEMORY_VERSION,
      assertMemoryPolicy: () => 'continue' })).rejects.toThrow('NARRATIVE_MEMORY_POLICY_MISMATCH');
    expect((await buildNarrativeMemoryContext({ ...input, semantics: AUTHORIZED_TEMPORAL_MEMORY_VERSION })).memoryEvidence?.version)
      .toBe(AUTHORIZED_TEMPORAL_MEMORY_VERSION);
  });

  it('refuses unbound NPC, scope, future observation and incomplete supersession metadata', async () => {
    const original = row(1, 1, '旧时门关闭。');
    const mutations = [
      { ...original, npcId: 'other-npc' }, { ...original, saveId: 'other-save' },
      { ...original, observedAtMinute: 46 }, { ...original, supersessions: undefined },
      { ...original, supersessions: [{ saveId, branchId: 'root', npcId, observationGrantId: original.grantId,
        supersededByEventId: uid(2), supersededAtRevision: 4, kind: 'premise-revised', reason: 'later', policyVersion: 'fixture' }] },
    ];
    for (const item of mutations) {
      await expect(buildNarrativeMemoryContext({ ownerId: 'owner', receipt: receipt(), save: save(),
        semantics: AUTHORIZED_TEMPORAL_MEMORY_VERSION, readAuthorizedPage: async () => ({ items: [item as AuthorizedRecallObservation], nextCursor: null }) }))
        .rejects.toThrow();
    }
  });

  it('binds the versioned context to the exact receipt before dispatching any adapter', async () => {
    const context = await build([row(1, 1, '旧时门关闭。')]);
    const call = vi.fn<RoleAdapter>(async () => ({ text: 'candidate', outputTokens: 1 }));
    const mutations = [ { saveId: 'other-save' }, { rulesVersion: 'other-rule' }, { throughRevision: 2 }, { gameMinute: 44 }, { branchId: 'other' } ];
    for (const delta of mutations) {
      const altered = { ...context, memoryEvidence: { ...context.memoryEvidence!, ...delta } } as NarrativeContext;
      await expect(scheduler(call).run(receipt(), new AbortController().signal, altered)).rejects.toThrow('INVALID_NARRATIVE_MEMORY_EVIDENCE');
    }
    expect(call).not.toHaveBeenCalled();
    await scheduler(call).run(receipt(), new AbortController().signal, context);
    expect(call).toHaveBeenCalledOnce();
  });

  it('rejects source reassignment, false current-state status, future invalidation, unknown fields and duplicate grants', async () => {
    const context = await build([row(1, 1, '旧时门关闭。')]);
    const call = vi.fn<RoleAdapter>(async () => ({ text: 'candidate', outputTokens: 1 }));
    const mutate = (fn: (item: any) => void) => { const clone = structuredClone(context); fn(clone.npcMemories[0]!.observations[0]); return clone; };
    const malformed = [
      mutate(item => { item.evidence.npcId = 'other'; }),
      mutate(item => { item.evidence.status = 'historical'; }),
      mutate(item => { item.evidence.eventRevision = 4; }),
      mutate(item => { item.evidence.status = 'superseded'; item.evidence.supersededAtRevision = 4; item.evidence.supersededByEventId = uid(2); }),
      mutate(item => { item.evidence.hidden = 'should not be accepted'; }),
      mutate(item => { item.evidence.memoryClass = 'historical-event'; item.evidence.status = 'historical'; item.evidence.supersededAtRevision = 2; }),
    ];
    const duplicated = structuredClone(context) as any; duplicated.npcMemories[0].observations.push(structuredClone(duplicated.npcMemories[0].observations[0]));
    malformed.push(duplicated);
    for (const item of malformed) await expect(scheduler(call).run(receipt(), new AbortController().signal, item)).rejects.toThrow('INVALID_NARRATIVE_MEMORY_EVIDENCE');
    expect(call).not.toHaveBeenCalled();
  });

  it('transmits temporal evidence and qualifications only in the new candidate protocol context', async () => {
    const context = await build([row(1, 1, '岑九见到渡船仍搁浅。')]);
    const fetcher = vi.fn<typeof fetch>().mockResolvedValue(Response.json({ choices: [{ message: { content: 'synthetic response' } }] }));
    const adapter = providerAdapter({ protocol: 'openai-chat', baseUrl: 'https://fixture.invalid', model: 'fixture', keyEnv: 'NARRATIVE_KEY_STORY' },
      { NARRATIVE_KEY_STORY: 'synthetic' }, fetcher);
    await scheduler(adapter).run(receipt(), new AbortController().signal, context);
    const body = JSON.parse(String(fetcher.mock.calls[0]![1]?.body));
    const prompt = JSON.parse(body.messages[0].content);
    expect(prompt.memoryEvidence).toEqual(context.memoryEvidence);
    expect(prompt.npcMemories[0].observations[0].summary).toBe('岑九见到渡船仍搁浅。');
    expect(prompt.instruction).toContain('不能据此断言现在未变');
    expect(prompt.instruction).toContain('均不可冒充所述事实的实际发生时间');
    expect(formatTemporalMemoryObservation(context.npcMemories[0]!.observations[0] as Required<typeof context.npcMemories[number]['observations'][number]>))
      .toContain('不能据此断言眼下未变');
  });

  it('describes supersession without inventing a changed value when a newer witness reconfirms it', async () => {
    const original = row(1, 1, '岑九见到渡船仍搁浅。');
    const replacement = row(2, 2, original.summary);
    original.supersessions = [{ saveId, branchId: 'root', npcId, observationGrantId: original.grantId,
      supersededByEventId: replacement.eventId, supersededAtRevision: 2, kind: 'premise-revised',
      reason: 'A newer local witness reconfirms the same value.', policyVersion: 'fixture' }];
    const context = await build([original, replacement]);
    const previous = context.npcMemories[0]!.observations.find(item => item.evidence?.eventRevision === 1)!;
    const text = formatTemporalMemoryObservation({ summary: previous.summary, evidence: previous.evidence! });
    expect(text).toContain('后来已有更新的见证');
    expect(text).not.toContain('情况已经改变');
    expect(context.npcMemories[0]!.observations.find(item => item.evidence?.eventRevision === 2)?.evidence?.status).toBe('last-observed');
  });
});
