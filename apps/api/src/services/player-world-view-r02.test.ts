import { describe, expect, it } from 'vitest';
import { Hono } from 'hono';
import { SaveEnvelopeSchema, TurnReceiptSchema, type SaveEnvelopeV3, type TurnReceiptV2 } from '@jiuxiao/contracts';
import { createP1SaveMemoryPolicy } from './p1-memory-policy.js';
import { playerReceipt, worldView } from './player-world-view.js';
import type { AuthoritativeGameService } from './authoritative-game.js';
import { mountGames } from '../routes/games.js';

const candidate = 'prologue-v1.2-transcendence-r02-candidate';
const clueIds = ['clue_ferry_stuck', 'clue_rockslide', 'clue_ferry_scrubbed', 'clue_wrong_way', 'clue_crow_nest'];
// Synthetic sparse envelopes exercise the projection boundary; the end-to-end
// journey separately reaches these states through the real candidate rules.
function fixture(ruleVersion = candidate): SaveEnvelopeV3 {
  const memoryPolicy = createP1SaveMemoryPolicy('continue');
  return SaveEnvelopeSchema.parse({
    schemaVersion: 3, saveId: 'view-save', ruleVersion, canonVersion: 'prologue-canon-v1.1-candidate',
    canonArtifactHash: 'sha256:' + 'a'.repeat(64), memoryPolicyVersion: memoryPolicy.policyVersion,
    memoryMode: 'continue', memoryPolicy, branchId: 'root', parentBranchId: null, forkRevision: 0,
    createdPolicyVersion: memoryPolicy.policyVersion, sourceMigrationId: null, revision: 5,
    state: { playerId: 'player', locationId: 'loc_luhuadu', elapsedMinutes: 60,
      facts: { gameMinute: 360, currentSublocationId: null, clues: clueIds,
        knownLocations: ['loc_luhuadu'], questState: { status: 'completed', rewardClaimed: false },
        ferryState: 'clear', obstacleState: 'cleared', npcPresence: [] } },
  }) as SaveEnvelopeV3;
}
function observed(save = fixture()): TurnReceiptV2 {
  return TurnReceiptSchema.parse({
    idempotencyKey: '11111111-1111-4111-8111-111111111111', saveId: save.saveId,
    branchId: 'root', rulesVersion: candidate, clockMinute: 360, rng: { seed: null, draws: 0 },
    requestFingerprint: 'sha256:v1:' + 'b'.repeat(64), resultingRevision: save.revision,
    decision: { status: 'accepted', outcome: 'success', nextRevision: save.revision, events: [{
      id: '22222222-2222-4222-8222-222222222222', saveId: save.saveId, branchId: 'root',
      ruleVersion: candidate, source: 'RULES', type: 'observe.result',
      beforeRevision: save.revision - 1, afterRevision: save.revision, occurredAt: '2026-12-02T00:00:00.000Z',
      payload: { targetId: 'obj_ferry', method: 'scan', result: 'none',
        observation: { schemaVersion: 1, atRevision: save.revision, condition: 'ferry_clear' } },
    }] },
  }) as TurnReceiptV2;
}

describe('R02 public knowledge and current observation projection', () => {
  it('retires only the two obstruction claims after the publicly known completion, keeping knowledge intact', () => {
    const save = fixture();
    const before = JSON.stringify(save);
    const view = worldView(save);
    expect(view.knownFacts.map(f => f.id)).toEqual(clueIds);
    expect(view.currentFacts.map(f => f.id)).toEqual(clueIds.slice(2));
    expect(view.obstacleCleared).toBe(true);
    expect(view).toMatchObject({ saveId: save.saveId, ruleVersion: candidate,
      canonVersion: save.canonVersion, canonArtifactHash: save.canonArtifactHash });
    expect(JSON.stringify(save)).toBe(before);
  });

  it('does not reveal private obstruction changes before public knowledge or consult them after completion', () => {
    for (const status of ['unavailable', 'completed']) {
      const hidden = fixture();
      hidden.state.facts.questState = { status, rewardClaimed: false };
      const blocked = structuredClone(hidden);
      blocked.state.facts.ferryState = 'aground';
      blocked.state.facts.obstacleState = 'blocked';
      expect(worldView(hidden)).toEqual(worldView(blocked));
      if (status === 'unavailable') expect(worldView(hidden).currentFacts.map(f => f.id)).toEqual(clueIds);
    }
  });

  it('keeps the legacy v1 and v1.1 projection meaning instead of upgrading their rules implicitly', () => {
    for (const version of ['prologue-v1-candidate-20261005', 'prologue-v1.1']) {
      const view = worldView(fixture(version));
      expect(view.currentFacts).toEqual(view.knownFacts);
      expect(view.currentObservation).toBeNull();
    }
  });

  it('names the v1.2 rockslide object without asserting obstruction, while retaining legacy labels', () => {
    for (const version of [candidate, 'prologue-v1-candidate-20261005', 'prologue-v1.1']) {
      const save = fixture(version);
      save.state.locationId = 'loc_wangqitai';
      for (const condition of ['blocked', 'cleared']) {
        save.state.facts.obstacleState = condition;
        const object = worldView(save).visibleObjects.find(item => item.id === 'obstacle_rockslide');
        expect(object?.label).toBe(version === candidate ? '渡槽落石' : '落石堵渡');
      }
      // Public completion is also not a naming switch. One identity is used
      // before and after observation; neither hidden state nor history is renamed.
      save.state.facts.questState = { status: 'unavailable', rewardClaimed: false };
      expect(worldView(save).visibleObjects.find(item => item.id === 'obstacle_rockslide')?.label)
        .toBe(version === candidate ? '渡槽落石' : '落石堵渡');
    }
  });

  it('projects the immutable observation stamp and binds the current view to its exact receipt', () => {
    const save = fixture(), receipt = observed(save);
    const projected = playerReceipt(receipt);
    expect(projected.decision.status === 'accepted' && projected.decision.events[0]!.payload.observation)
      .toEqual({ schemaVersion: 1, atRevision: 5, condition: 'ferry_clear' });
    expect(worldView(save, receipt).currentObservation).toMatchObject({
      schemaVersion: 1, atRevision: 5, condition: 'ferry_clear', targetId: 'obj_ferry', method: 'scan',
      eventId: '22222222-2222-4222-8222-222222222222', turnId: receipt.idempotencyKey,
    });
  });

  it('does not use an old observation, another save, branch or rule version as a fresh perception', () => {
    const save = fixture(), receipt = observed(save);
    expect(worldView({ ...save, revision: 6 }, receipt).currentObservation).toBeNull();
    expect(worldView({ ...save, saveId: 'other-save' }, receipt).currentObservation).toBeNull();
    expect(worldView({ ...save, branchId: 'other-branch' }, receipt).currentObservation).toBeNull();
    expect(worldView({ ...save, ruleVersion: 'prologue-v1.1' }, receipt).currentObservation).toBeNull();
    expect(worldView(save).currentObservation).toBeNull();
  });

  it('treats blocked or invalid stamps as unknown without deleting history or converting none to absence', () => {
    const save = fixture(), receipt = observed(save);
    if (receipt.decision.status !== 'accepted') throw Error('fixture');
    const payload = receipt.decision.events[0]!.payload;
    for (const patch of [
      { result: 'blocked', blockedReason: 'too_dark' },
      { observation: { schemaVersion: 1, atRevision: 4, condition: 'ferry_clear' } },
      { observation: { schemaVersion: 1, atRevision: 5, condition: 'rockslide_cleared' } },
    ]) {
      const invalid = structuredClone(receipt);
      if (invalid.decision.status !== 'accepted') throw Error('fixture');
      invalid.decision.events[0]!.payload = { ...payload, ...patch };
      expect(worldView(save, invalid).currentObservation).toBeNull();
      const projected = playerReceipt(invalid);
      expect(projected.decision.status === 'accepted' && projected.decision.events[0]!.payload.observation).toBeUndefined();
    }
    expect(worldView(save, receipt).currentObservation?.condition).toBe('ferry_clear');
    expect(worldView(save, receipt).knownFacts.map(f => f.id)).toEqual(clueIds);
  });

  it('delivers the split knowledge, current receipt and exact scope through the real HTTP projection route', async () => {
    const save = fixture(), receipt = observed(save), app = new Hono();
    const games = { read: async (owner: string, id: string) => owner === 'owner' && id === save.saveId
      ? { status: 'ready', save, latestReceipt: receipt, opening: [], scene: {} }
      : { status: 'not_found' } } as unknown as AuthoritativeGameService;
    mountGames(app, games, { resolveOwnerId: async () => 'owner' });
    const response = await app.request('/api/games/' + save.saveId + '/view');
    expect(response.status).toBe(200);
    const body = await response.json();
    expect(body.knownFacts.map((fact: { id: string }) => fact.id)).toContain('clue_ferry_stuck');
    expect(body.factExcerpts.clue_ferry_stuck).toContain('渡槽淤了半尺，水发黄。');
    expect(body.sceneSpec.anchors.map((anchor: { factId?: string }) => anchor.factId)).not.toContain('clue_ferry_stuck');
    expect(body.currentObservation).toMatchObject({ condition: 'ferry_clear', atRevision: 5, turnId: receipt.idempotencyKey });
    expect(body.sceneSpec.stand).toMatchObject({ saveId: body.saveId, ruleVersion: body.ruleVersion,
      canonVersion: body.canonVersion, canonArtifactHash: body.canonArtifactHash, revision: body.revision });
    save.revision++;
    expect((await (await app.request('/api/games/' + save.saveId + '/view')).json()).currentObservation).toBeNull();
  });

  it('keeps the HTTP clearance plate independent of undisclosed state changes', async () => {
    const save = fixture(), app = new Hono();
    const games = { read: async () => ({ status: 'ready', save, latestReceipt: null, opening: [], scene: {} }) } as unknown as AuthoritativeGameService;
    mountGames(app, games, { resolveOwnerId: async () => 'owner' });
    const read = async () => (await app.request('/api/games/' + save.saveId + '/view')).json();
    for (const status of ['unavailable', 'completed']) {
      save.state.facts.questState = { status, rewardClaimed: false };
      save.state.facts.obstacleState = 'blocked';
      save.state.facts.ferryState = 'aground';
      const before = await read();
      save.state.facts.obstacleState = 'cleared';
      save.state.facts.ferryState = 'clear';
      expect(await read()).toEqual(before);
      expect(before.sceneSpec.clearance).toBe(status === 'completed');
    }
  });
});
