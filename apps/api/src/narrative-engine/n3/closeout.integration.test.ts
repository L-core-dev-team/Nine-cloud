import { randomUUID } from 'node:crypto';
import { mkdir, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { Pool } from 'pg';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import type { ActionIntent } from '@jiuxiao/contracts';
import { AuthoritativeGameService } from '../../services/authoritative-game.js';
import { PostgresCloudSaveRepository } from '../../services/postgres-cloud-save-repository.js';
import { prepareTurnRuntime } from '../../services/turn-runtime.js';
import { initSpendLedger, openSpendLedger } from '../experiment/l4d-spend-ledger.js';
import { writeL4dCheckpoint } from '../experiment/l4d-call-state.js';
import { emptyHistory } from './brief.js';
import { blindG1, captureG1, compileG1, freezeG1Scores, g1Rubric, type G1Case, type G1Model } from './g1-plan.js';
import { createN3TurnHost } from './host.js';
import { NarrativeN3Repository } from './repository.js';
import { fixtureProvider, installOfflineSchema, NarrativeN3Worker } from './runtime.js';
import { n3Policy, type Episode, type Obligation } from './types.js';
import { hashData } from './settlement.js';

const db = process.env.N3_TEST_DATABASE_URL;
const evidence = process.env.N3_CLOSEOUT_EVIDENCE;
const spec = db && evidence ? describe : describe.skip;

spec('CLOSEOUT, isolated PostgreSQL only', () => {
  const pool = new Pool({ connectionString: db });
  const owner = 'closeout-' + randomUUID();
  const repo = new NarrativeN3Repository(pool, n3Policy, 'json-prose-v1');
  let games: AuthoritativeGameService;
  let host: ReturnType<typeof createN3TurnHost>;
  beforeAll(async () => {
    const url = new URL(db!);
    if (!['127.0.0.1', '[::1]'].includes(url.hostname) || url.pathname !== '/jiuxiao_n3_test')
      throw Error('DEDICATED_N3_DATABASE_REQUIRED');
    await mkdir(evidence!, { recursive: false });
    await installOfflineSchema(pool);
    const { loadTurnPlugin } = await import('../../../dist/services/turn-runtime.js');
    const plugin = await loadTurnPlugin(fileURLToPath(new URL('../../../dist/services/p1-prologue-plugin.js', import.meta.url)));
    if (!plugin) throw Error('P1_RULES_UNAVAILABLE');
    const runtime = prepareTurnRuntime(plugin);
    host = createN3TurnHost(pool, runtime.rules, repo);
    games = new AuthoritativeGameService(new PostgresCloudSaveRepository(pool), runtime);
    await pool.query('INSERT INTO auth_accounts(id,email) VALUES($1,$2)', [owner, owner + '@example.invalid']);
  });
  afterAll(() => pool.end());

  const asText = (text: string) => ({ kind: 'free_text', payload: { text } });
  const acquire = { kind: 'acquire_item', payload: { itemId: 'item_bishuifu', quantity: 1 } };
  const rest = { kind: 'cultivate', payload: { techniqueId: 'tech_breath_basic', minutes: 1 } };
  const claim = { kind: 'quest', payload: { questId: 'quest_first_clearance', choiceId: 'claim_reward' } };
  const dock = asText('去渡口作业位');
  const fight = asText('赶走灰羽鸦');
  const returnToDock = { kind: 'move', payload: { destinationId: 'loc_luhuadu' } };
  const talk = asText('对岑九说：不要去望气台');
  const look = asText('观察渡船');
  const closeLook = asText('细察渡船');
  async function newSave() {
    const response = await games.create(owner, randomUUID(), { memoryMode: 'continue' });
    if (response.status !== 'created') throw Error('GAME_CREATE_FAILED:' + response.status);
    return response.save;
  }
  async function current(save: string) {
    const result = await games.read(owner, save);
    if (result.status !== 'ready') throw Error('GAME_READ_FAILED');
    return result.save;
  }
  const intent = (before: Awaited<ReturnType<typeof newSave>>, action: {kind: string; payload: object}) => ({
    saveId: before.saveId, actorId: before.state.playerId, expectedRevision: before.revision, branchId: 'root',
    idempotencyKey: randomUUID(), ...action,
  }) as ActionIntent;

  async function caseFor(id: string, topic: G1Case['topic'], setup: Parameters<typeof intent>[1][],
    action: Parameters<typeof intent>[1], orientation: string): Promise<G1Case> {
    let before = await newSave();
    for (const step of setup) {
      const result = await host.service.execute(owner, intent(before, step), false);
      if (result.status !== 'accepted') throw Error('CASE_SETUP:' + id + ':' + result.status);
      before = await current(before.saveId);
    }
    const episodes = (await pool.query<{data: Episode}>(
      "SELECT data FROM narrative_n3_private.episodes WHERE save_id=$1 AND branch_id='root' ORDER BY revision,source_ref",
      [before.saveId])).rows.map(row => row.data);
    const obligations = (await pool.query<{data: Obligation}>(
      "SELECT data FROM narrative_n3_private.obligations WHERE save_id=$1 AND branch_id='root' ORDER BY id",
      [before.saveId])).rows.map(row => row.data);
    const result = await host.service.execute(owner, intent(before, action), false);
    if (result.status !== 'accepted') throw Error('CASE_TURN:' + id + ':' + result.status);
    return { id, topic, orientation, history: { ...emptyHistory, episodes, obligations },
      input: { before, after: await current(before.saveId), receipt: result.receipt, requested: true } };
  }

  it('CLOSEOUT builds 32 wire forms and rehearses the ledger, evidence and two-panel freeze', async () => {
    // These are new developer rehearsal trajectories. Independent evaluation uses a separate packet.
    const cases = [
      await caseFor('rehearsal-daily', 'daily', [closeLook, rest], acquire, '渡口拾取'),
      await caseFor('rehearsal-relation', 'relation', [look, rest], talk, '岑九的态度'),
      await caseFor('rehearsal-letter-proxy', 'letter', [acquire, closeLook], talk, '口头转述占位，真实书信由独立题源提供'),
      await caseFor('rehearsal-crisis', 'crisis', [closeLook, acquire, dock], fight, '渡口突发危险'),
      await caseFor('rehearsal-discovery', 'discovery', [talk, rest], closeLook, '调查所得'),
      await caseFor('rehearsal-cultivation', 'cultivation', [look, acquire, rest], rest, '行动与修炼代价'),
      await caseFor('rehearsal-reward', 'reward', [look, dock, fight, returnToDock], claim, '领取既有报偿'),
      await caseFor('rehearsal-history', 'history', [look, acquire, talk, dock, fight, returnToDock, rest], closeLook, '回望渡口经历'),
    ];
    const models: G1Model[] = [
      { id: 'M1', wire: { kind: 'responses', requestedModel: 'gpt-6-luna', servedModels: ['gpt-6-luna'], format: 'schema' },
        cnyPerMillion: { inputUpper: .9375, output: 3.75 } },
      { id: 'M2', wire: { kind: 'chat', requestedModel: 'deepseek-flash', servedModels: ['deepseek-flash'], format: 'json-object', temperature: .8 },
        cnyPerMillion: { inputUpper: 2, output: 8 } },
    ];
    const plan = compileG1(cases, models, 'a'.repeat(64));
    expect(plan.cells).toHaveLength(32);
    expect(plan.worstCny).toBeCloseTo(.770048, 7);
    expect(plan.withinProposedCap).toBe(true);
    const testLedger = join(evidence!, 'rehearsal-ledger.json');
    await initSpendLedger({ path: testLedger, caps: { currency: 'CNY', totalCny: 1, totalUnlimited: false, providers: {
      M1: { maxCny: 1, unlimited: false }, M2: { maxCny: 1, unlimited: false },
    } } });
    const ledger = await openSpendLedger(testLedger);
    const anchorCase = plan.cells.find(row => row.brief.anchors.some(anchor => anchor.required))!;
    const missingCase = plan.cells.find(row => row.id !== anchorCase.id)!;
    const captures = [];
    for (const cell of plan.cells) {
      const reservation = await ledger.reserve({ provider: cell.model, estimateCny: cell.estimateCny, phase: 'OFFLINE_REHEARSAL' });
      const response = cell.id === missingCase.id ? null : cell.id === anchorCase.id
        ? { finish: 'stop' as const, content: '{"prose":"首稿缺少引用。"}', raw: { fixture: true } }
        : await fixtureProvider(cell.request, AbortSignal.timeout(1000));
      const capture = captureG1(cell, response);
      captures.push(capture);
      await ledger.settle({ id: reservation.id, costCny: response ? 0 : null });
    }
    expect(captures.find(row => row.id === anchorCase.id)).toMatchObject({ result: 'ANCHOR_MISSING', first: '首稿缺少引用。', delivered: null });
    expect(captures.find(row => row.id === missingCase.id)?.result).toBe('NOT_RUN');
    const first = blindG1(cases, plan.cells, captures, 'b'.repeat(64), 'c'.repeat(64), 'first');
    const delivered = blindG1(cases, plan.cells, captures, 'd'.repeat(64), 'e'.repeat(64), 'delivered');
    expect(first.map).toHaveLength(32);
    expect(first.fact.stories).toHaveLength(31);
    expect(delivered.fact.stories).toHaveLength(30);
    const grades = Object.fromEntries(g1Rubric.literary.map(axis => [axis, 3])) as Record<typeof g1Rubric.literary[number], number>;
    const lock = freezeG1Scores({ literary: first.literary, fact: first.fact, mapCommitment: first.mapCommitment,
      literarySheets: ['fixture-lit-a', 'fixture-lit-b'].map(reviewerId => ({ schemaVersion: 'jx-l4e-literary-scores-v1', reviewerId,
        scores: first.literary.units.flatMap(unit => unit.stories.map(story => ({ id: story.id, grades }))) })),
      factSheets: ['fixture-fact-a', 'fixture-fact-b'].map(reviewerId => ({ schemaVersion: 'jx-l4e-fact-scores-v1', reviewerId,
        scores: first.fact.stories.map(story => ({ id: story.id, verdict: 'CLEAR', findings: [] })) })),
    });
    const ledgerResult = await ledger.snapshot();
    expect(Object.keys(ledgerResult.reservations)).toHaveLength(0);
    const publicMatrix = plan.cells.map(({id, topic, model, route, commonSha, sourceInputSha, historySha, wireSha, estimatedInputUpper,
      inputTokenUpper, outputTokenLimit, estimateCny, optional}) => ({ id, topic, model, route, commonSha, sourceInputSha, historySha,
      wireSha, estimatedInputUpper, inputTokenUpper, outputTokenLimit, estimateCny, optionalSha: hashData(optional),
      optionalFields: Array.isArray(optional) ? optional.map(value => Object.keys(value as object)) : [] }));
    await writeL4dCheckpoint(join(evidence!, 'rehearsal-report.json'), {
      status: 'DEVELOPER_REHEARSAL_ONLY', actualPaidCalls: 0, actualSpendCny: 0, ledgerSimulatedUnknownCharges: ledgerResult.total,
      caseCount: cases.length, cells: publicMatrix, worstCny: plan.worstCny, rubric: g1Rubric, rubricSha: hashData(g1Rubric),
      rejectedFirstDraftKept: true, fixtureReviewLock: lock, deliveredPacketCommitment: delivered.mapCommitment,
    });
    await writeFile(join(evidence!, 'rehearsal-private.json'), JSON.stringify({ cases, models, plan, captures, first, delivered }), { flag: 'wx' });
  }, 45_000);

  it('CLOSEOUT withholds drift before dispatch, rejects unimplemented branches, and scopes archive by save', async () => {
    const before = await newSave();
    const action = intent(before, look);
    await expect(host.service.execute(owner, { ...action, branchId: 'fork-unimplemented' }, true)).rejects.toThrow();
    expect((await current(before.saveId)).revision).toBe(before.revision);
    const accepted = await host.service.execute(owner, action, true);
    expect(accepted.status).toBe('accepted');
    const other = await newSave();
    expect(await repo.read(owner, other.saveId, action.idempotencyKey)).toBeNull();
    const corrupt = await pool.query(`UPDATE narrative_n3_private.jobs
      SET brief=jsonb_set(brief,'{setting,placeLabel}',to_jsonb($3::text))
      WHERE save_id=$1 AND request_key=$2`, [before.saveId, action.idempotencyKey, 'fixture-secret-never-dispatch']);
    expect(corrupt.rowCount).toBe(1);
    let calls = 0;
    await new NarrativeN3Worker(repo, async (req, sig) => {
      expect(req.data).not.toContain('fixture-secret-never-dispatch');
      calls++;
      return fixtureProvider(req, sig);
    }).drain(16);
    const view = await repo.read(owner, before.saveId, action.idempotencyKey);
    expect(view?.state).toBe('WITHHELD');
    expect(view?.artifact?.diagnostics).toContainEqual({ code: 'EVIDENCE_OR_BINDING_DRIFT', severity: 'hard' });
    expect(calls).toBe(0);
    expect((await current(before.saveId)).revision).toBe(1);
  }, 15_000);

  it('CLOSEOUT excludes a different branch episode even within the same save and epoch', async () => {
    const before = await newSave();
    const first = intent(before, look);
    await host.service.execute(owner, first, false);
    const updated = await current(before.saveId);
    const secret: Episode = { kind: 'K1', sourceRef: 'fork-canary', placeId: updated.state.locationId,
      gameMinute: 0, revision: 1, subject: 'discovery', actorIds: [], text: 'fixture-fork-secret' };
    await pool.query(`INSERT INTO narrative_n3_private.episodes
      (save_id,request_key,branch_id,epoch,revision,kind,source_ref,place_id,actors,data)
      VALUES($1,$2,'fork-canary',0,1,'K1',$3,$4,'{}',$5)`,
    [before.saveId, first.idempotencyKey, secret.sourceRef, secret.placeId, secret]);
    const next = intent(updated, talk);
    await host.service.execute(owner, next, false);
    const { rows } = await pool.query('SELECT brief FROM narrative_n3_private.jobs WHERE save_id=$1 AND request_key=$2',
      [before.saveId, next.idempotencyKey]);
    expect(rows[0].brief.continuity.length).toBeGreaterThan(0);
    expect(JSON.stringify(rows[0].brief)).not.toContain(secret.text);
  }, 15_000);
});
