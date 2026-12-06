import { randomUUID } from 'node:crypto';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { Pool } from 'pg';
import { ActionIntentSchema, type ActionIntent, type SaveEnvelope } from '@jiuxiao/contracts';
import { canonicalJson } from '@jiuxiao/domain';
import { AuthoritativeGameService } from './authoritative-game.js';
import { PostgresCloudSaveRepository } from './postgres-cloud-save-repository.js';
import { PostgresNpcMemoryTurnRepository } from './npc-memory-turn-transaction.js';
import { createPostgresServerTurnRepository } from './postgres-server-turn.js';
import { ServerTurnService } from './server-turn.js';
import { StoryArchive } from './story-archive.js';
import type { NarrativeContext } from './narrative-scheduler.js';
import { prepareTurnRuntime } from './turn-runtime.js';
import { createPrologueV13ReviewPlugin } from './prologue-v13-review-plugin.js';
import { buildNarrativeMemoryContext } from './narrative-memory-context.js';
import { assertR06SaveMemoryPolicy, R06_VISIBILITY_POLICY_VERSION } from './r06-memory-policy.js';
import frozen from './p1-prologue-plugin.js';

const databaseUrl = process.env.TEST_DATABASE_URL;
describe.skipIf(!databaseUrl)('R06 real-rule witness transactions on PostgreSQL', () => {
  const pool = new Pool({ connectionString: databaseUrl, max: 6 });
  const saves = new PostgresCloudSaveRepository(pool, true);
  const repository = createPostgresServerTurnRepository(pool, true);
  const observations = new PostgresNpcMemoryTurnRepository(pool, true);
  const runtime = prepareTurnRuntime(createPrologueV13ReviewPlugin(frozen));
  const games = new AuthoritativeGameService(saves, runtime), archive = new StoryArchive(pool);
  const contexts = new Map<string, NarrativeContext>(), owners: string[] = [], ids: string[] = [];
  const turns = new ServerTurnService(repository, runtime.rules, undefined, 20_000, (receipt, context) => {
    contexts.set(receipt.idempotencyKey, structuredClone(context));
    return archive.retain(receipt, 'deterministic', () => runtime.narrativeFallback!(receipt, context));
  });
  beforeAll(async () => { await pool.query('SELECT 1'); });
  afterAll(async () => {
    await pool.query('DROP TRIGGER IF EXISTS r06_test_reject_supersession ON npc_memory_observation_supersessions');
    await pool.query('DROP FUNCTION IF EXISTS r06_test_reject_supersession()');
    const client = await pool.connect();
    try {
      await client.query('BEGIN');
      await client.query("SELECT set_config('jiuxiao.account_erasure_operation','test-cleanup',true)");
      await client.query('DELETE FROM turn_events WHERE save_id=ANY($1::text[])', [ids]);
      await client.query('DELETE FROM turn_requests WHERE save_id=ANY($1::text[])', [ids]);
      await client.query('DELETE FROM game_saves WHERE id=ANY($1::text[]) AND owner_id=ANY($2::text[])', [ids, owners]);
      await client.query('DELETE FROM auth_accounts WHERE id=ANY($1::text[])', [owners]);
      await client.query('COMMIT');
    } catch (error) { await client.query('ROLLBACK'); throw error; }
    finally { client.release(); await pool.end(); }
  });
  async function fixture(mode: 'continue' | 'forgetting' = 'continue') {
    const owner = 'r06-witness-' + randomUUID(); owners.push(owner);
    await pool.query('INSERT INTO auth_accounts(id,email) VALUES($1,$2)', [owner, owner + '@fixture.invalid']);
    const result = await games.create(owner, randomUUID(), { memoryMode: mode });
    if (result.status !== 'created') throw Error(result.status);
    const id = result.save.saveId; ids.push(id);
    const load = async () => (await repository.loadSave(owner, id))!;
    const input = (save: SaveEnvelope, kind: ActionIntent['kind'], payload: Record<string, unknown>) => ActionIntentSchema.parse({
      saveId: id, actorId: save.state.playerId, branchId: 'root', expectedRevision: save.revision,
      idempotencyKey: randomUUID(), kind, payload,
    });
    const act = async (kind: ActionIntent['kind'], payload: Record<string, unknown>, narrative = true) => {
      const request = input(await load(), kind, payload), value = await turns.execute(owner, request, narrative);
      expect(value, JSON.stringify(value)).toMatchObject({ status: 'accepted', duplicate: false });
      if (value.status !== 'accepted') throw Error(value.status);
      if (narrative) expect(value.narrative, JSON.stringify(value.narrative)).toMatchObject({ status: 'received', source: 'deterministic' });
      return { request, value, context: contexts.get(request.idempotencyKey) };
    };
    const heads = async (revision?: number) => observations.getCurrentObservationHeads(owner, id, 'npc_cenjiu',
      R06_VISIBILITY_POLICY_VERSION, revision ?? (await load()).revision);
    return { owner, id, load, input, act, heads };
  }
  const talk = { npcId: 'npc_cenjiu', utterance: '这石头怎么办' };

  it('learns clearance only in a later same-place conversation and preserves old receipt, story and authorized history', async () => {
    const f = await fixture(), first = await f.act('free_text', { text: '对岑九说：这石头怎么办' });
    const original = canonicalJson(first.value.receipt), originalText = first.value.narrative;
    const storedText = async () => (await pool.query('SELECT result::text AS value FROM turn_requests WHERE save_id=$1 AND idempotency_key=$2',
      [f.id, first.request.idempotencyKey])).rows[0].value;
    const originalStoredText = await storedText();
    expect(first.context?.npcMemories[0]?.observations[0]).toMatchObject({ evidence: { status: 'last-observed', eventRevision: 1 } });
    const originalHead = (await f.heads())[0]!;
    expect(originalHead.authorizedFacts.ferryWitness).toMatchObject({ ferryState: 'aground' });
    await f.act('acquire_item', { itemId: 'item_bishuifu', quantity: 1 });
    await f.act('move', { destinationId: 'loc_wangqitai' });
    await f.act('observe', { targetId: 'obstacle_rockslide', method: 'scan' });
    await f.act('move', { destinationId: 'subloc_reef_ledge' });
    await f.act('use_item', { itemId: 'item_bishuifu', targetId: 'subloc_reef_ledge' });
    await f.act('combat', { targetId: 'npc_shuiyuya' });
    expect((await f.load()).state.facts.ferryState).toBe('clear');
    // Actual combat/quest commits have not broadcast their hidden state to the absent NPC.
    expect(await f.heads()).toEqual([originalHead]);
    await f.act('move', { destinationId: 'loc_luhuadu' });
    expect(await f.heads()).toEqual([originalHead]);
    const later = await f.act('talk', talk), current = await f.load();
    const head = await f.heads();
    expect(head).toHaveLength(1);
    expect(head[0]).toMatchObject({ eventRevision: later.value.receipt.resultingRevision,
      authorizedFacts: { ferryWitness: { ferryState: 'clear' } } });
    expect(later.context?.npcMemories[0]?.observations).toEqual(expect.arrayContaining([
      expect.objectContaining({ evidence: expect.objectContaining({ status: 'superseded', grantId: originalHead.grantId }) }),
      expect.objectContaining({ evidence: expect.objectContaining({ status: 'last-observed', grantId: head[0]!.grantId }) }),
    ]));
    expect(later.value.narrative).toMatchObject({ status: 'received', text: expect.stringContaining('旧记忆不能再当作眼前的事实') });
    expect(canonicalJson(first.value.receipt)).toBe(original);
    expect(await f.heads(1)).toEqual([originalHead]);
    if (current.schemaVersion !== 3) throw Error('V3 required');
    const historical = await buildNarrativeMemoryContext({ ownerId: f.owner, save: current, receipt: first.value.receipt,
      readAuthorizedPage: repository.getAuthorizedObservationPage, semantics: 'authorized-temporal-r06-v1',
      assertMemoryPolicy: assertR06SaveMemoryPolicy });
    expect(historical).toEqual(first.context && { npcMemories: first.context.npcMemories, memoryEvidence: first.context.memoryEvidence });
    const replay = await turns.execute(f.owner, first.request, true);
    expect(replay).toMatchObject({ status: 'accepted', duplicate: true, narrative: originalText });
    expect(replay.status === 'accepted' && canonicalJson(replay.receipt)).toBe(original);
    expect(await storedText()).toBe(originalStoredText);
    expect((await f.load()).revision).toBe(current.revision);
    const story = await archive.read(f.owner, f.id, current.revision);
    expect(story.items.find(item => item.receipt.idempotencyKey === first.request.idempotencyKey)?.text)
      .toBe('text' in originalText ? originalText.text : undefined);
    expect((await pool.query('SELECT verify_turn_event_chain($1) AS valid', [f.id])).rows[0].valid).toBe(true);
  });

  it('keeps owner, NPC, policy and revision scopes on durable current observation queries', async () => {
    const f = await fixture(); await f.act('talk', talk);
    expect(await observations.getCurrentObservationHeads('foreign-owner', f.id, 'npc_cenjiu', R06_VISIBILITY_POLICY_VERSION, 1)).toEqual([]);
    expect(await observations.getCurrentObservationHeads(f.owner, f.id, 'npc_shuiyuya', R06_VISIBILITY_POLICY_VERSION, 1)).toEqual([]);
    expect(await observations.getCurrentObservationHeads(f.owner, f.id, 'npc_cenjiu', 'foreign-policy', 1)).toEqual([]);
    expect(await f.heads(0)).toEqual([]);
    await f.act('move', { destinationId: 'loc_wangqitai' });
    const before = await f.load(), denied = await turns.execute(f.owner, f.input(before, 'talk', talk), true);
    expect(denied).toMatchObject({ status: 'decision', receipt: { decision: { status: 'rejected', code: 'AUTH_NPC_ABSENT' } } });
    expect((await f.load()).revision).toBe(before.revision);
    expect(await f.heads()).toHaveLength(1);
  });

  it('rolls back save, event, receipt, journal, grant and supersession together when supersession persistence fails', async () => {
    const f = await fixture(); await f.act('talk', talk);
    const before = await f.load(), head = await f.heads(), journal = await repository.getForOwner(f.owner, f.id);
    const request = f.input(before, 'talk', talk);
    await pool.query("CREATE FUNCTION r06_test_reject_supersession() RETURNS trigger LANGUAGE plpgsql AS $$ BEGIN IF NEW.save_id=TG_ARGV[0] THEN RAISE EXCEPTION 'r06 injected supersession failure'; END IF; RETURN NEW; END; $$");
    // saveId is generated by the real game creator as game-<hex>; never caller SQL.
    expect(f.id).toMatch(/^game-[a-f0-9]{64}$/);
    await pool.query(`CREATE TRIGGER r06_test_reject_supersession BEFORE INSERT ON npc_memory_observation_supersessions FOR EACH ROW EXECUTE FUNCTION r06_test_reject_supersession('${f.id}')`);
    try { await expect(turns.execute(f.owner, request, true)).rejects.toThrow('r06 injected supersession failure'); }
    finally {
      await pool.query('DROP TRIGGER r06_test_reject_supersession ON npc_memory_observation_supersessions');
      await pool.query('DROP FUNCTION r06_test_reject_supersession()');
    }
    expect(await f.load()).toEqual(before); expect(await f.heads()).toEqual(head);
    expect(await repository.getForOwner(f.owner, f.id)).toEqual(journal);
    expect(await repository.getReceiptForOwner(f.owner, f.id, request.idempotencyKey)).toBeNull();
    const rows = await observations.getAuthorizedObservationPage(f.owner, f.id, 'npc_cenjiu', undefined, 100, 2);
    expect(rows.items).toHaveLength(1);
    expect((await pool.query('SELECT count(*)::int AS n FROM turn_events WHERE save_id=$1', [f.id])).rows[0].n).toBe(1);
    const retry = await turns.execute(f.owner, request, true);
    expect(retry).toMatchObject({ status: 'accepted', duplicate: false, receipt: { resultingRevision: 2 } });
    expect(await f.heads()).toHaveLength(1);
  });

  it('retains the forgetting policy while qualifying the same-value newer witness', async () => {
    const f = await fixture('forgetting'); await f.act('talk', talk);
    const second = await f.act('talk', talk);
    expect(assertR06SaveMemoryPolicy(await f.load())).toBe('forgetting');
    expect(second.context?.npcMemories[0]?.observations).toEqual(expect.arrayContaining([
      expect.objectContaining({ evidence: expect.objectContaining({ status: 'superseded' }) }),
    ]));
    expect(second.value.narrative).toMatchObject({ text: expect.stringContaining('后来已有更新的见证') });
    expect(second.value.narrative).not.toMatchObject({ text: expect.stringContaining('情况已经改变') });
  });
});
