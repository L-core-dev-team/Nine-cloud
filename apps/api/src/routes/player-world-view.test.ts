
import { Hono } from 'hono';
import { describe, expect, it, vi } from 'vitest';
import { TurnReceiptSchema, type SaveEnvelope, type TurnReceipt } from '@jiuxiao/contracts';
import type { AuthoritativeGameService } from '../services/authoritative-game.js';
import type { ServerTurnService } from '../services/server-turn.js';
import { visibleTurn } from '../services/player-world-view.js';
import { mountGames } from './games.js';
import { mountServerTurnRoutes } from './turns.js';

const key = '11111111-1111-4111-8111-111111111111';
const save: SaveEnvelope = {
  schemaVersion: 1, saveId: 'mine', revision: 1, canonVersion: 'fixture',
  ruleVersion: 'fixture', memoryPolicyVersion: 'fixture',
  state: {
    playerId: 'actor', locationId: 'loc_luhuadu', elapsedMinutes: 15,
    facts: { gameMinute: 315, stamina: 92, clues: ['clue_ferry_stuck'], knownLocations: ['loc_luhuadu', 'item_bishuifu'],
      inventory: [{ itemId: 'item_bishuifu', quantity: 1 }, { itemId: 'future-secret', quantity: 1 }],
      knownTechniques: ['tech_breath_basic', 'future-secret'], injuryFlags: ['future-secret'],
      currentSublocationId: 'future-secret',
      npcPresence: ['npc_cenjiu', 'npc_future_secret'], npcPlans: { private: 'future-secret' },
      locationGraph: [{ from: 'loc_luhuadu', to: 'loc_future_secret', state: 'locked' }] },
  },
};
const receipt: TurnReceipt = {
  idempotencyKey: key, saveId: 'mine', resultingRevision: 1, requestFingerprint: 'sha256:v1:' + 'c'.repeat(64),
  decision: { status: 'accepted', nextRevision: 1, events: [{
    id: '22222222-2222-4222-8222-222222222222', saveId: 'mine', type: 'observe.result', source: 'RULES',
    occurredAt: '2026-11-28T08:00:00.000Z', beforeRevision: 0, afterRevision: 1, ruleVersion: 'fixture',
    payload: { targetId: 'obj_ferry', method: 'scan', result: 'none', clueId: 'future-secret', npcPlans: 'future-secret',
      stateDelta: { timeChange: 15, locationChange: { before: 'future-secret', after: 'loc_luhuadu' }, factChanges: [
        { key: 'clues', before: { present: true, value: [] }, after: { present: true, value: ['clue_ferry_stuck', 'future-secret'] } },
        { key: 'stamina', before: { present: true, value: 95 }, after: { present: true, value: 92 } },
        { key: 'npcPlans', before: { present: false }, after: { present: true, value: 'future-secret' } },
        { key: 'observationLog', before: { present: true, value: [] }, after: { present: true, value: [
          { targetId: 'obj_ferry', method: 'scan', result: 'none', clueId: 'future-secret' },
          { targetId: 'future-secret', method: 'study', result: 'found', clueId: 'future-secret' },
        ] } },
      ] } },
  }] },
};

function fixture() {
  const app = new Hono();
  const game = { status: 'ready', save, latestReceipt: receipt, opening: [], scene: {} } as const;
  const games = {
    read: vi.fn(async (owner: string, id: string) => owner === 'owner' && id === 'mine' ? game : { status: 'not_found' }),
    create: vi.fn(async () => ({ status: 'created', save, duplicate: false })),
  } as unknown as AuthoritativeGameService;
  const execute = vi.fn(async () => ({ status: 'accepted', receipt, duplicate: false, narrative: { status: 'not_requested' } }));
  const turns = { execute } as unknown as ServerTurnService;
  const auth = { resolveOwnerId: async (request: Request) => request.headers.get('x-test-owner') ?? 'owner' };
  mountGames(app, games, auth, turns, undefined, { read: async () => ({ items: [{ receipt, text: null, source: null }], nextBefore: null }) }, async () => receipt);
  mountServerTurnRoutes(app, { service: turns, auth });
  return { app, execute };
}

describe('player view HTTP boundaries', () => {
  it('only projects discovered clues and local NPCs and checks owners on view and receipts', async () => {
    const { app } = fixture();
    const result = await app.request('/api/games/mine/view');
    expect(result.headers.get('Cache-Control')).toBe('no-store');
    const view = await result.json();
    expect(view).toMatchObject({ gameMinute: 315, knownFacts: [{ id: 'clue_ferry_stuck' }],
      knownPlaces: [{ id: 'loc_luhuadu' }], presentNpcs: [{ id: 'npc_cenjiu' }] });
    expect(JSON.stringify(view)).not.toContain('secret');
    expect((await app.request('/api/games/mine/view', { headers: { 'x-test-owner': 'other' } })).status).toBe(404);
    expect((await app.request('/api/games/other/view')).status).toBe(404);
    expect((await app.request('/api/games/mine/receipts/' + key, { headers: { 'x-test-owner': 'other' } })).status).toBe(404);
  });

  it('filters mixed effects, invalid counts and embedded locations before exposing a raw receipt', () => {
    if (receipt.decision.status !== 'accepted') throw Error('expected accepted fixture');
    const first = receipt.decision.events[0]!;
    const raw = { ...receipt, decision: { ...receipt.decision, events: [{ ...first, type: 'item.consumed',
      payload: { itemId: 'item_bishuifu', quantity: 1, effect: ['effect_ward_water', 'future-secret'],
        kecCount: 'future-secret', stateDelta: first.payload.stateDelta } }] } } as TurnReceipt;
    const { visibleEvents } = visibleTurn(raw);
    expect(visibleEvents[0]?.payload).toMatchObject({ itemId: 'item_bishuifu', quantity: 1,
      effect: ['effect_ward_water'], stateDelta: { locationChange: null } });
    expect(JSON.stringify(visibleEvents)).not.toContain('future-secret');
  });

  it('filters the compatibility save, recovery, history and both turn HTTP routes', async () => {
    const { app } = fixture();
    for (const path of ['/api/games/mine', '/api/games/mine/receipts/' + key, '/api/games/mine/story']) {
      const result = await app.request(path);
      expect(result.status).toBe(200);
      const data = await result.json();
      expect(JSON.stringify(data)).not.toMatch(/future[_-]secret|locationGraph|npcPlans/);
      expect(TurnReceiptSchema.safeParse(data.latestReceipt ?? data.receipt ?? data.items[0].receipt).success).toBe(true);
    }
    for (const [path, body] of [
      ['/api/games/mine/turns', { text: '看渡槽', expectedRevision: 1, idempotencyKey: key }],
      ['/api/turns', { intent: { saveId: 'mine', actorId: 'actor', expectedRevision: 1,
        idempotencyKey: key, kind: 'observe', payload: { targetId: 'obj_ferry', method: 'scan' } } }],
    ] as const) {
      const send = (value: unknown) => app.request(path, { method: 'POST', body: JSON.stringify(value) });
      const result = await send(body);
      expect(result.status).toBe(200);
      const data = await result.json();
      expect(data.visibleDelta).toMatchObject([{ timeChange: 15, factChanges: [
        { key: 'clues', after: { value: ['clue_ferry_stuck'] } },
        { key: 'stamina' },
        { key: 'observationLog', after: { value: [{ targetId: 'obj_ferry', method: 'scan', result: 'none' }] } },
      ] }]);
      expect(data.visibleEvents).toHaveLength(1);
      expect(JSON.stringify(data)).not.toMatch(/future[_-]secret|npcPlans/);
      const invalid = 'intent' in body
        ? { intent: { ...body.intent, clarificationOf: 'legacy-key' } }
        : { ...body, clarificationOf: 'legacy-key' };
      expect((await send(invalid)).status).toBe(400);
    }
    expect(receipt.decision.status === 'accepted' && receipt.decision.events[0]?.payload.clueId).toBe('future-secret');
  });
});
