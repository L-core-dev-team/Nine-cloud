import { createHash, randomUUID } from 'node:crypto';
import { readFile } from 'node:fs/promises';
import { describe, expect, it, vi } from 'vitest';
import { ActionIntentSchema, type ActionIntent, type SaveEnvelope } from '@jiuxiao/contracts';
import { PROLOGUE_V11_CONTENT_PACK, PROLOGUE_V11_RULE_VERSION } from '@jiuxiao/content/prologue-v11';
import { prepareTurn } from '@jiuxiao/domain';
import { AuthoritativeGameService, selectGameRuntime, type GameRepository } from './authoritative-game.js';
import { worldView } from './player-world-view.js';
import frozen from './p1-prologue-plugin.js';
import { createPrologueV11ReviewPlugin } from './prologue-v11-review-plugin.js';
import { prepareTurnRuntime } from './turn-runtime.js';

const oldRuntime = prepareTurnRuntime(frozen);
const candidate = prepareTurnRuntime(createPrologueV11ReviewPlugin(frozen));
const owner = 'prologue-v11-review-owner';

function games() {
  const rows = new Map<string, SaveEnvelope>();
  const repo: GameRepository = {
    async getForOwner(requestedOwner, saveId) {
      return requestedOwner === owner ? structuredClone(rows.get(saveId) ?? null) : null;
    },
    async createForOwner(requestedOwner, save) {
      if (requestedOwner !== owner || rows.has(save.saveId)) return false;
      rows.set(save.saveId, structuredClone(save));
      return true;
    },
  };
  return {
    before: new AuthoritativeGameService(repo, oldRuntime),
    after: new AuthoritativeGameService(repo, candidate, [oldRuntime]),
  };
}

async function act(runtime: typeof candidate, save: SaveEnvelope, kind: ActionIntent['kind'], payload: Record<string, unknown>) {
  const intent = ActionIntentSchema.parse({ saveId: save.saveId, actorId: save.state.playerId, branchId: 'root',
    expectedRevision: save.revision, idempotencyKey: randomUUID(), kind, payload });
  const prepared = await prepareTurn({ intent, save, decide: runtime.rules.decide, reduce: runtime.rules.reduce });
  if (prepared.status !== 'prepared') throw new Error(JSON.stringify(prepared));
  return prepared;
}

async function createdSave(game: AuthoritativeGameService, key: string): Promise<SaveEnvelope> {
  const created = await game.create(owner, key, {});
  if (created.status !== 'created') throw new Error(created.status);
  return created.save;
}

describe('prologue-v1.1 isolated review candidate', () => {
  it('resolves mixed saves by version and exact candidate artifact without changing existing saves or creation keys', async () => {
    const { before, after } = games();
    const legacy = await createdSave(before, 'already-issued');
    expect(await after.create(owner, 'already-issued', {})).toMatchObject({ status: 'created', duplicate: true, save: legacy });
    const newer = await createdSave(after, 'newly-issued');
    const rawArtifact = await readFile(new URL('../../../../packages/content/src/canon-runtime-v1.1-candidate.json', import.meta.url));
    const digest = 'sha256:' + createHash('sha256').update(rawArtifact).digest('hex');
    expect(newer).toMatchObject({ schemaVersion: 3, ruleVersion: PROLOGUE_V11_RULE_VERSION, canonArtifactHash: digest });
    expect(selectGameRuntime(legacy, candidate, [oldRuntime])).toBe(oldRuntime);
    expect(selectGameRuntime(newer, candidate, [oldRuntime])).toBe(candidate);
    expect(selectGameRuntime({ ...newer, canonVersion: legacy.canonVersion }, candidate, [oldRuntime])).toBeUndefined();
    if (newer.schemaVersion !== 3) throw new Error('unexpected candidate envelope');
    expect(selectGameRuntime({ ...newer, canonArtifactHash: 'sha256:' + '0'.repeat(64) }, candidate, [oldRuntime])).toBeUndefined();
    expect(await after.read('different-owner', newer.saveId)).toEqual({ status: 'not_found' });
  });

  it('uses the ward only for new saves while preserving consumed inventory and event identity', async () => {
    const { before, after } = games();
    const legacy = await createdSave(before, 'legacy');
    const newer = await createdSave(after, 'newer');
    for (const [save, runtime, expected] of [[legacy, oldRuntime, 'clear_wounded'], [newer, candidate, 'clear']] as const) {
      const acquired = await act(runtime, save, 'acquire_item', { itemId: 'item_bishuifu', quantity: 1 });
      const hill = await act(runtime, acquired.save, 'move', { destinationId: 'loc_wangqitai' });
      const moved = await act(runtime, hill.save, 'move', { destinationId: 'subloc_reef_ledge' });
      const consumed = await act(runtime, moved.save, 'use_item', { itemId: 'item_bishuifu', targetId: 'subloc_reef_ledge' });
      expect(consumed.save.state.facts).toMatchObject({ inventory: [], effectFlags: ['effect_ward_water'] });
      const settled = runtime === candidate
        ? await act(runtime, consumed.save, 'free_text', { text: '赶走灰羽鸦' })
        : await act(runtime, consumed.save, 'combat', { targetId: 'npc_shuiyuya' });
      expect(settled.receipt.decision).toMatchObject({
        status: 'accepted', events: [{ type: 'combat.resolved', ruleVersion: save.ruleVersion, payload: { outcome: expected } },
          { type: 'quest.completed', ruleVersion: save.ruleVersion }],
      });
      expect(settled.save.state.facts).toMatchObject({ inventory: [], effectFlags: ['effect_ward_water'] });
      expect(settled.save.state.facts.injuryFlags).toEqual(expected === 'clear' ? [] : ['crow_scratch']);
    }
  });

  it('keeps an unarmed character wounded and continues enforcing retreat when a ward is active', async () => {
    const { after } = games();
    const fresh = await createdSave(after, 'candidate');
    const hill = await act(candidate, fresh, 'move', { destinationId: 'loc_wangqitai' });
    const moved = await act(candidate, hill.save, 'move', { destinationId: 'subloc_reef_ledge' });
    const unprepared = await act(candidate, moved.save, 'combat', { targetId: 'npc_shuiyuya' });
    expect(unprepared.save.state.facts.injuryFlags).toEqual(['crow_scratch']);

    const exhausted = { ...moved.save, state: { ...moved.save.state,
      facts: { ...moved.save.state.facts, stamina: 0, spiritStamina: 0, effectFlags: ['effect_ward_water'] } } };
    const retreat = await act(candidate, exhausted, 'combat', { targetId: 'npc_shuiyuya' });
    expect(retreat.receipt.decision).toMatchObject({ status: 'accepted', outcome: 'legal_failure', code: 'RULE_COMBAT_RETREAT' });
  });

  it('cannot rediscover a blocked crossing after combat cleared it without an observation', async () => {
    const start = await createdSave(games().after, 'combat-first');
    const ledge = await act(candidate, start, 'move', { destinationId: 'subloc_ferry_berm' });
    const combat = await act(candidate, ledge.save, 'combat', { targetId: 'npc_shuiyuya' });
    const ferry = await act(candidate, combat.save, 'move', { destinationId: 'loc_luhuadu' });
    const obsoleteQuestion = ActionIntentSchema.parse({ saveId: ferry.save.saveId, actorId: ferry.save.state.playerId,
      expectedRevision: ferry.save.revision, idempotencyKey: randomUUID(), kind: 'talk',
      payload: { npcId: 'npc_cenjiu', utterance: '这石头怎么办' } });
    expect(candidate.rules.decide(obsoleteQuestion, ferry.save)).toMatchObject({
      status: 'rejected', code: 'ENV_TARGET_ALREADY_RESOLVED', revision: ferry.save.revision,
    });
    const hill = await act(candidate, ferry.save, 'move', { destinationId: 'loc_wangqitai' });
    for (const [save, targetId] of [[ferry.save, 'obj_ferry'], [hill.save, 'obstacle_rockslide']] as const) {
      expect(save.state.facts.obstacleState).toBe('cleared');
      expect(save.state.facts.clues).not.toContain('clue_rockslide');
      const intent = ActionIntentSchema.parse({ saveId: save.saveId, actorId: save.state.playerId,
        branchId: 'root', expectedRevision: save.revision, idempotencyKey: randomUUID(), kind: 'observe',
        payload: { targetId, method: 'scan' } });
      expect(candidate.rules.decide(intent, save)).toMatchObject({ status: 'rejected', code: 'ENV_TARGET_ALREADY_RESOLVED' });
      expect(candidate.actionSuggestions?.(save).some(a => a.id === 'observe:' + targetId + ':scan')).toBe(false);
    }
    const hull = await act(candidate, ferry.save, 'observe', { targetId: 'obj_ferry', method: 'study' });
    expect(hull.save.state.facts.clues).toContain('clue_ferry_scrubbed');
  });

  it('projects and settles a recorded departure even while crows remain at the ferry', async () => {
    const start = await createdSave(games().after, 'absent');
    const save = { ...start, state: { ...start.state, facts: { ...start.state.facts, npcPresence: ['npc_shuiyuya'] } } };
    expect(worldView(save).presentNpcs.map(n => n.id)).toEqual(['npc_shuiyuya']);
    expect(candidate.actionSuggestions?.(save).some(a => a.id.startsWith('talk:npc_cenjiu'))).toBe(false);
    const intent = ActionIntentSchema.parse({ saveId: save.saveId, actorId: save.state.playerId, branchId: 'root',
      expectedRevision: save.revision, idempotencyKey: randomUUID(), kind: 'talk',
      payload: { npcId: 'npc_cenjiu', utterance: '有别的路吗' } });
    expect(candidate.rules.decide(intent, save)).toMatchObject({status: 'rejected', code: 'AUTH_NPC_ABSENT'});
  });

  it('owns one canonical label per clue and refuses the development plugin in production', () => {
    expect(PROLOGUE_V11_CONTENT_PACK.entries.filter(entry => entry.kind === 'clue').map(entry => [entry.id, entry.content.name]))
      .toEqual([
        ['clue_ferry_stuck', '渡槽淤浅'], ['clue_ferry_scrubbed', '船底芦籽'], ['clue_wrong_way', '舟具反捆'],
        ['clue_rockslide', '落石堵槽'], ['clue_crow_nest', '石缝新草'],
      ]);
    vi.stubEnv('NODE_ENV', 'production');
    try {
      expect(() => createPrologueV11ReviewPlugin(frozen)).toThrow('PROLOGUE_V11_REQUIRES_REVIEW_RUNTIME');
    } finally {
      vi.unstubAllEnvs();
    }
  });
});
