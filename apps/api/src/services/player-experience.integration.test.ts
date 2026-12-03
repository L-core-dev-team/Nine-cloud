import { randomUUID } from 'node:crypto';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { Hono } from 'hono';
import { Pool } from 'pg';
import { PlayerExperienceSchema, type PlayerExperience } from '@jiuxiao/contracts';
import { AuthoritativeGameService } from './authoritative-game.js';
import { PostgresCloudSaveRepository } from './postgres-cloud-save-repository.js';
import { createPostgresServerTurnRepository } from './postgres-server-turn.js';
import { ServerTurnService } from './server-turn.js';
import { StoryArchive } from './story-archive.js';
import { prepareTurnRuntime } from './turn-runtime.js';
import { createPrologueV12ReviewPlugin } from './prologue-v12-review-plugin.js';
import frozen from './p1-prologue-plugin.js';
import { mountGames } from '../routes/games.js';
import { mountServerTurnRoutes } from '../routes/turns.js';

const databaseUrl = process.env.TEST_DATABASE_URL;
describe.skipIf(!databaseUrl)('R05 coherent player experience on owned PostgreSQL and real v1.2 rules', () => {
  const pool = new Pool({ connectionString: databaseUrl, max: 6 });
  const saves = new PostgresCloudSaveRepository(pool, true);
  const turnRepository = createPostgresServerTurnRepository(pool, true);
  // Component tests instantiate the same versioned rules used by existing rule
  // tests; this is not evidence that a host engineering/deployment gate passed.
  const runtime = prepareTurnRuntime(createPrologueV12ReviewPlugin(frozen));
  const games = new AuthoritativeGameService(saves, runtime);
  const turns = new ServerTurnService(turnRepository, runtime.rules);
  const archive = new StoryArchive(pool);
  const owners: string[] = [], ids: string[] = [];
  const app = new Hono();
  const auth = { resolveOwnerId: async (request: Request) => request.headers.get('x-synthetic-owner') };
  // This test-only in-process identity resolver does not establish cookie authentication.
  mountGames(app, games, auth, turns, undefined, archive, turnRepository.getReceiptForOwner);
  mountServerTurnRoutes(app, { auth, service: turns });
  beforeAll(async () => { await pool.query('SELECT 1'); });
  afterAll(async () => {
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
  async function fixture(profile = false) {
    const owner = 'r05-experience-' + randomUUID(); owners.push(owner);
    await pool.query('INSERT INTO auth_accounts(id,email) VALUES($1,$2)', [owner, owner + '@fixture.invalid']);
    const headers = { 'x-synthetic-owner': owner, 'content-type': 'application/json' };
    const created = await app.request('/api/games', { method: 'POST', headers,
      body: JSON.stringify({ idempotencyKey: randomUUID(), choices: profile ? { characterProfile: { name: '渡口旅人', goal: '寻找能回去的路' } } : {} }) });
    expect(created.status).toBe(201);
    const body = await created.json();
    const saveId: string = body.save.saveId; ids.push(saveId);
    const url = '/api/games/' + saveId;
    const read = async (suffix = ''): Promise<PlayerExperience> => {
      const response = await app.request(url + '/experience' + suffix, { headers });
      expect(response.status, JSON.stringify(await response.clone().json())).toBe(200);
      expect(response.headers.get('Cache-Control')).toBe('private, no-store');
      return PlayerExperienceSchema.parse(await response.json());
    };
    const act = async (frame: PlayerExperience, id: string, key = randomUUID()) => {
      const action = frame.actions.find(action => action.id === id);
      expect(action, 'The action must come from the real authorized experience').toBeDefined();
      const input = action!.intent ? {
        intent: { ...action!.intent, saveId, actorId: frame.game.save.state.playerId, branchId: 'root',
          expectedRevision: frame.revision, idempotencyKey: key }, requestNarrative: false,
      } : { text: action!.text, expectedRevision: frame.revision, idempotencyKey: key, requestNarrative: false };
      // Existing main client already uses the typed route for these three proposals.
      // Do not invent new NLU aliases for frozen rules just to make a text-only test pass.
      const path = action!.intent ? '/api/turns' : url + '/turns';
      const response = await app.request(path, { method: 'POST', headers, body: JSON.stringify(input) });
      expect(response.status, JSON.stringify(await response.clone().json())).toBe(200);
      const body = await response.json(); expect(body.status, JSON.stringify(body)).toBe('accepted');
      return { body, input, path, action: action! };
    };
    return { owner, saveId, headers, url, read, act };
  }

  it('returns one closed identity and public profile, rejects foreign/unauthenticated scopes and malformed cursors', async () => {
    const f = await fixture(true), frame = await f.read();
    expect(frame.game.characterProfile).toEqual({ name: '渡口旅人', goal: '寻找能回去的路' });
    expect(frame.identity).toMatchObject({ saveId: f.saveId, branchId: 'root' });
    expect(frame.game.save.revision).toBe(frame.revision);
    expect(frame.view.sceneSpec?.stand.revision).toBe(frame.revision);
    expect(frame.story).toEqual({ items: [], nextBefore: null });
    expect(new Set(frame.actions.map(a => a.id)).size).toBe(frame.actions.length);
    expect(JSON.stringify(frame)).not.toMatch(/creationRequestHash|collectedSources|npcPresence|npcPlans|"ferryState"|"obstacleState"/);
    expect((await app.request(f.url + '/experience')).status).toBe(401);
    expect((await app.request(f.url + '/experience', { headers: { 'x-synthetic-owner': 'foreign' } })).status).toBe(404);
    expect((await app.request(f.url + '/experience', { headers: { ...f.headers, 'x-jiuxiao-account': 'foreign' } })).status).toBe(401);
    expect((await app.request(f.url + '/experience?before=-1', { headers: f.headers })).status).toBe(400);
    expect((await app.request(f.url + '/experience?before=1.5', { headers: f.headers })).status).toBe(400);
    for (const altered of [
      { ...frame, revision: frame.revision + 1 },
      { ...frame, identity: { ...frame.identity, saveId: 'another-save' } },
      { ...frame, view: { ...frame.view, canonArtifactHash: 'sha256:' + '0'.repeat(64) } },
    ]) expect(PlayerExperienceSchema.safeParse(altered).success).toBe(false);
  });

  it('keeps a concurrent late narrative out of an old snapshot and admits it on refresh at the same game revision', async () => {
    const f = await fixture();
    await f.act(await f.read(), 'observe:obj_ferry:scan');
    const before = await f.read(), last = before.story.items.at(-1)!;
    expect(last.text).toBeNull();
    const receipt = await turnRepository.getReceiptForOwner(f.owner, f.saveId, last.receipt.idempotencyKey);
    if (!receipt) throw Error('EXPECTED_COMMITTED_RECEIPT');
    let reached!: () => void, proceed!: () => void;
    const atStory = new Promise<void>(resolve => { reached = resolve; });
    const resumed = new Promise<void>(resolve => { proceed = resolve; });
    const read = games.readExperience(f.owner, f.saveId, {
      read: archive.read.bind(archive),
      async readInSnapshot(client, ...args) { reached(); await resumed; return archive.readInSnapshot(client, ...args); },
    });
    try {
      await Promise.race([atStory, read.then(() => { throw Error('SNAPSHOT_FINISHED_BEFORE_STORY_BARRIER'); })]);
      // The independent writer really commits before the old snapshot's story SELECT.
      await archive.retain(receipt, 'deterministic', () => '晚些落笔，记下的仍是刚才渡口这一眼。');
    } finally { proceed(); }
    const old = await read;
    expect(old.status).toBe('ready');
    if (old.status !== 'ready') throw Error('EXPECTED_EXPERIENCE');
    expect(old.experience.story.items.at(-1)?.text).toBeNull();
    const fresh = await f.read();
    expect(fresh.revision).toBe(before.revision);
    expect(fresh.view).toEqual(before.view);
    expect(fresh.story.items.at(-1)).toMatchObject({ text: '晚些落笔，记下的仍是刚才渡口这一眼。', source: 'deterministic' });
    expect(await archive.read(f.owner, f.saveId, fresh.revision)).toMatchObject({ items: [{ text: '晚些落笔，记下的仍是刚才渡口这一眼。' }] });
  });

  it('retries the original committed receipt after its opportunity disappears and rejects a fresh stale command', async () => {
    const f = await fixture(), before = await f.read();
    const acquire = before.actions.find(action => action.kind === 'acquire_item');
    if (!acquire) throw Error('EXPECTED_REAL_ACQUISITION');
    const sent = await f.act(before, acquire.id), fresh = await f.read();
    expect(fresh.actions.some(action => action.id === acquire.id)).toBe(false);
    const retry = await app.request(sent.path, { method: 'POST', headers: f.headers, body: JSON.stringify(sent.input) });
    expect(retry.status).toBe(200);
    const duplicate = await retry.json();
    expect(duplicate.duplicate).toBe(true);
    expect(duplicate.receipt).toEqual(sent.body.receipt);
    expect((await f.read()).revision).toBe(fresh.revision);
    const staleInput = 'intent' in sent.input ? { ...sent.input, intent: { ...sent.input.intent, idempotencyKey: randomUUID() } }
      : { ...sent.input, idempotencyKey: randomUUID() };
    const stale = await app.request(sent.path, { method: 'POST', headers: f.headers, body: JSON.stringify(staleInput) });
    expect(stale.status).toBe(409);
    expect((await pool.query('SELECT count(*)::int AS n FROM turn_requests WHERE save_id=$1', [f.saveId])).rows[0].n).toBe(1);
  });

  it('plays through clearance and a fresh observation without stale scene anchors or revision disagreement', async () => {
    const f = await fixture();
    await f.act(await f.read(), 'move:subloc_ferry_berm');
    await f.act(await f.read(), 'combat:npc_shuiyuya');
    await f.act(await f.read(), 'return-to-location');
    await f.act(await f.read(), 'observe:obj_ferry:scan');
    const fresh = await f.read();
    expect(fresh.revision).toBe(4);
    expect(fresh.view.currentObservation).toMatchObject({ condition: 'ferry_clear', atRevision: 4 });
    expect(fresh.view.sceneSpec).toMatchObject({ clearance: true, stand: { revision: 4 } });
    expect(fresh.view.sceneSpec?.anchors.some(anchor => anchor.kind === 'fact' && anchor.factId === 'clue_ferry_stuck')).toBe(false);
    expect(fresh.story.items.map(item => item.receipt.resultingRevision)).toEqual([1, 2, 3, 4]);
    const historical = await f.read('?before=2');
    expect(historical.revision).toBe(4); // Pagination does not pretend to rewind the current world.
    expect(historical.story.items.map(item => item.receipt.resultingRevision)).toEqual([1, 2]);
    expect(historical.view).toEqual(fresh.view);
    const reloaded = new AuthoritativeGameService(new PostgresCloudSaveRepository(pool, true), runtime);
    const result = await reloaded.readExperience(f.owner, f.saveId, archive);
    expect(result.status === 'ready' && result.experience).toEqual(fresh);
  });

  it('runs integrations only on a detached public core and fails oversized integrations explicitly', async () => {
    const f = await fixture(), decorated = new Hono();
    mountGames(decorated, games, auth, undefined, undefined, archive, undefined, core => {
      core.identity.saveId = 'attempt-to-change-authority';
      expect(JSON.stringify(core)).not.toContain('creationRequestHash');
      return { genesis: { observedRevision: core.revision } };
    });
    const response = await decorated.request(f.url + '/experience', { headers: f.headers });
    expect(response.status).toBe(200);
    const body = await response.json();
    expect(body.identity.saveId).toBe(f.saveId);
    expect(body.integrations).toEqual({ genesis: { observedRevision: 0 } });
    const oversized = new Hono();
    mountGames(oversized, games, auth, undefined, undefined, archive, undefined,
      () => ({ genesis: { text: '大'.repeat(400_000) } }));
    expect((await oversized.request(f.url + '/experience', { headers: f.headers })).status).toBe(503);
  });
});
