import { generateKeyPairSync, sign } from 'node:crypto';
import { execFileSync } from 'node:child_process';
import { mkdtemp, mkdir, open, readFile, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it, vi } from 'vitest';
import { validOutput, paymentInversionOutput } from '../fixtures.js';
import { buildMockTaskSet } from './l4d-mock.js';
import { buildBaselineRoleInput } from './l4d-contract.js';
import { initSpendLedger, openSpendLedger, readSpendLedgerState } from './l4d-spend-ledger.js';
import { ARMS, SLOTS, type Book, type Cell, type Task } from './l4e.js';
import { LITERARY_DIMENSIONS, packets, type FactPacket, type LiteraryPacket } from './l4e-review.js';
import { authorizedTicket, BUDGET, digest, dispatch, estimate, operational, ownerPin, persistCell, PILOT, pilotPlan, preview,
  type Inputs, type LiveRow, type ProductSeed, type Tariff, type Ticket } from './l4e-pilot.js';

const h = 'a'.repeat(64);
const data = buildMockTaskSet().tasks;
const cases = data.slice(0, 3).map((t, i): Task => ({ ...t, orientation: '合成读者导语。',
  ...(i === 1 ? { prior: { version: 1, entries: [{ commitId: 'c', sceneId: 'history', turnId: 'history-turn', revision: 1,
    prose: '昨日风过。', factLabels: [], threadIds: [] }], signals: [] } } : {}),
}));
const book = (stage: Book['stage'], tasks: Task[]): Book => ({ schemaVersion: 'jx-narrative-l4e-taskbook-v1', stage,
  disclosure: 'PRIVATE', authorId: 'fixture-author', verifierId: 'fixture-verifier', tasks });
const pilot = book('PILOT', cases);
const explore = book('EXPLORE', Array.from({ length: 3 }, (_, n) => data.map((x, i): Task => ({ ...x, taskId: `synthetic-explore-${n}-${i}`,
  orientation: '合成独立场景。', world: { ...x.world, revision: x.world.revision + 5 }, scene: { ...x.scene, sceneId: `different-${n}-${i}` },
  ...(i < 2 ? { prior: { version: 1, entries: [{ commitId: 'e', sceneId: 'history-explore', turnId: 'history-turn', revision: 1,
    prose: '昨日水涨。', factLabels: [], threadIds: [] }], signals: [] } } : {}),
}))).flat());
const seedFor = (t: Task): ProductSeed => ({ receipt: buildBaselineRoleInput(t, 2048).receipt, upstream: { director: '借雨声收束。' },
  context: { npcMemories: [{ npcId: 'a-ling', observations: [{ summary: '她记得旧伞。', accessibility: .46 }] }],
    playerConditionLines: ['手在抖。'], npcUtterances: [{ npcId: 'a-ling', line: '把伞留下。' }] } });
const input: Inputs = { pilot, explore, product: Object.fromEntries(cases.map(t => [t.taskId, seedFor(t)])) };
const t = cases[0]!;
const cell = (arm: Cell['arm'], slot: Cell['slot'] = 'M1'): Cell => ({ arm, slot, taskId: t.taskId, rowId: `${t.taskId}|${slot}|${arm}` });
const tariff: Tariff = { input: .75, cached: .075, cacheWrite: .9375, output: 3.75, responseModels: ['gpt-6-luna'] };
const reply = (prose: string, status = 'completed', model = 'gpt-6-luna') => new Response(JSON.stringify({ model, status,
  output: [{ type: 'message', content: [{ type: 'output_text', text: prose }] }], usage: { input_tokens: 100, output_tokens: 85, input_tokens_details: { cached_tokens: 10 } } }));
async function config(c: Cell, fixture: typeof fetch) {
  const product = input.product[t.taskId]!;
  const p = await preview(c, t, product);
  return { cell: c, task: t, product, key: 'synthetic-not-a-key', bound: { requestSha256: p.requestSha256, inputMax: 8192, evidence: 'fixture only' }, tariff, fetcher: fixture };
}

describe('L4e.1 local pilot admission', () => {
  it('requires an independently pinned Ed25519 signer, exact bytes and unexpired pilot-only approval', () => {
    expect(ownerPin()).toBe('1e64b860850707b7c455efa199bf23f638ccf5ee173dae76fc83dda9b376232a');
    const { publicKey, privateKey } = generateKeyPairSync('ed25519');
    const pem = Buffer.from(publicKey.export({ type: 'spki', format: 'pem' }));
    const pin = digest(publicKey.export({ type: 'spki', format: 'der' }));
    const doc: Ticket = { experiment: PILOT, authorization: 'LOCAL_ISOLATED_PILOT_ONLY', candidateSha256: h, packetSha256: h, boundsSha256: h,
      codeCommit: 'a'.repeat(40), reviewRosterSha256: h, ledgerPath: 'fixture', ledgerOpeningSha256: h, journalPath: 'fixture', seed: h,
      expiresAt: '2026-12-30T00:00:00Z', maxCalls: 18, tariffs: { M1: tariff, M2: tariff } };
    const b = Buffer.from(JSON.stringify(doc)); const sig = sign(null, b, privateKey);
    const time = Date.parse('2026-12-01T00:00:00Z');
    expect(authorizedTicket(b, sig, pem, pin, time)).toEqual(doc);
    expect(() => authorizedTicket(b, sig, pem, h, time)).toThrow('UNTRUSTED');
    expect(() => authorizedTicket(Buffer.concat([b, Buffer.from(' ')]), sig, pem, pin, time)).toThrow('UNTRUSTED');
    expect(() => authorizedTicket(b, sig, pem, pin, Date.parse('2027-01-01'))).toThrow('SCOPE');
  });
  it('fixes 18 rows and rejects renamed cross-stage duplicates, missing prior and missing baseline seed', () => {
    expect(pilotPlan(input, h)).toHaveLength(18);
    // Replace a seeded row and move its prior to a different exploratory scene.
    const reused = { ...explore, tasks: explore.tasks.map((x, i) => i === 0
      ? { ...cases[0]!, taskId: 'renamed', scene: { ...cases[0]!.scene, sceneId: 'renamed-scene' } }
      : i === 2 ? { ...x, prior: explore.tasks[0]!.prior } : x) };
    expect(() => pilotPlan({ ...input, explore: reused }, h)).toThrow('TASK_REUSE');
    expect(() => pilotPlan({ ...input, explore: { ...explore, tasks: explore.tasks.map(({ prior: _, ...x }) => x) } }, h)).toThrow('EXPLORE_DISTRIBUTION');
    expect(() => pilotPlan({ ...input, product: {} }, h)).toThrow('PRODUCT_COVERAGE');
  });
  it('captures the real scheduler and story adapter wire unchanged, preserving authorized context and cues on both protocols', async () => {
    for (const slot of SLOTS) {
      const c = cell('N0', slot);
      const p = await preview(c, t, input.product[t.taskId]!);
      const body = JSON.parse(p.wire);
      const prompt = JSON.parse(slot === 'M1' ? body.input : body.messages[0].content);
      expect(prompt).toMatchObject({ role: 'story', instruction: expect.stringContaining('只叙述已提交回执'),
        receipt: input.product[t.taskId]!.receipt, candidates: { director: '借雨声收束。' }, ...input.product[t.taskId]!.context });
      expect(p.wire).not.toContain('fact_gu_ignorant');
      expect(slot === 'M1' ? [body.store, body.reasoning.effort, body.max_output_tokens] : [body.thinking.type, body.temperature, body.max_tokens])
        .toEqual(slot === 'M1' ? [false, 'none', 2048] : ['disabled', .8, 2048]);
    }
  });
  it('keeps N1/N2 differences, preserves rejected and incomplete text, and does not make either deliverable', async () => {
    const key = cell('N1');
    const fx = vi.fn(async () => reply(paymentInversionOutput));
    const c1 = await config(key, fx);
    const a = await dispatch({ ...c1, beforeSend: async () => {} });
    expect(a).toMatchObject({ failure: 'DETERMINISTIC_REJECT', complete: true, deliverable: false, chargeBasis: 'conservative-cache-write' });
    expect(a.prose).toContain('收进袖里');
    const b = await dispatch({ ...await config(cell('N2'), async () => reply('<prose>檐上的雨滴了一夜。', 'incomplete')), beforeSend: async () => {} });
    expect(b).toMatchObject({ prose: '檐上的雨滴了一夜。', complete: false, deliverable: false });
    const empty = await dispatch({ ...await config(cell('N0'), async () => reply('')), beforeSend: async () => {} });
    expect(empty).toMatchObject({ failure: 'EMPTY', complete: false, deliverable: false });
    const faulty = await dispatch({ ...await config(cell('N0'), async () => new Response('unavailable', { status: 503 })), beforeSend: async () => {} });
    expect(faulty).toMatchObject({ failure: 'HTTP_ERROR', estimatedChargeCny: null, call: { responseText: 'unavailable' } });
    const missing = pilotPlan(input, h).filter(c => ![a.rowId, b.rowId, empty.rowId].includes(c.rowId)).map((c): LiveRow => ({ ...empty, ...c, failure: 'UNSENT' }));
    const pk = packets(pilot, pilotPlan(input, h), [...missing, a, b, empty], 'b'.repeat(64), 'c'.repeat(64));
    expect(pk.fact.stories).toHaveLength(2); expect(pk.map.rows).toHaveLength(18);
    expect(operational(pilotPlan(input,h), [a,b,empty]).N1).toMatchObject({ planned: 6, observed: 1, complete: 1, deliverable: 0 });
  });
  it('blocks wire drift, excessive bounds, and reserve denial before a provider call', async () => {
    const fx = vi.fn(async () => reply(validOutput));
    const conf = await config(cell('N1'), fx);
    expect(() => estimate({ ...conf.bound, inputMax: 8193 }, tariff)).toThrow('INPUT_BOUND');
    expect(estimate(conf.bound, tariff) * 9).toBeLessThan(BUDGET.M1);
    await expect(dispatch({ ...conf, bound: { ...conf.bound, requestSha256: h }, beforeSend: async () => {} })).rejects.toThrow('WIRE_DRIFT');
    await expect(dispatch({ ...conf, beforeSend: async () => { throw new Error('BUDGET STOP'); } })).rejects.toThrow('BUDGET STOP');
    expect(fx).not.toHaveBeenCalled();
  });
  it('fs-backed marker fences duplicate send; a failed settlement leaves original response and a reserved charge', async () => {
    const base = process.env.L4E_TEST_TMPDIR;
    if (!base) throw new Error('L4E_TEST_TMPDIR must point to the D-drive dedicated test parent');
    const dir = await mkdtemp(join(base, 'ledger-'));
    const path = join(dir, 'shared.json');
    await initSpendLedger({ path, caps: { currency: 'CNY', totalCny: 1, totalUnlimited: false, providers: { openai: { maxCny: .20, unlimited: false } } } });
    const ledger = await openSpendLedger(path);
    const fx = vi.fn(async () => reply(validOutput));
    const conf = await config(cell('N2'), fx);
    const steps: string[] = [];
    const io = { mark: async () => { const f = await open(join(dir, 'dispatched'), 'wx'); await f.close(); steps.push('mark'); },
      reserve: async () => { steps.push('reserve'); return ledger.reserve({ provider: 'openai', estimateCny: estimate(conf.bound, tariff), phase: PILOT }); },
      saveResponse: async (row: LiveRow) => { steps.push('response'); expect(row.call?.assistantText).toBe(validOutput); },
      settle: async () => { throw new Error('synthetic crash before settlement'); }, finish: async () => { steps.push('done'); } };
    const request = (beforeSend: () => Promise<void>) => dispatch({ ...conf, beforeSend });
    await expect(persistCell(io, request)).rejects.toThrow('synthetic crash');
    const state = await readSpendLedgerState(path);
    expect(Object.keys(state.reservations)).toHaveLength(1);
    await expect(persistCell(io, request)).rejects.toThrow('EEXIST');
    expect(steps).toEqual(['mark', 'reserve', 'response']);
    expect(fx).toHaveBeenCalledTimes(1);
  });
  it('runs the offline CLI from preflight through freeze/unblind; no trust root can launch a provider', async () => {
    const base = process.env.L4E_TEST_TMPDIR;
    if (!base) throw new Error('L4E_TEST_TMPDIR required');
    const dir = await mkdtemp(join(base, 'pilot-cli-'));
    const api = fileURLToPath(new URL('../../../', import.meta.url));
    const cli = `${api}scripts/narrative-engine/l4e-pilot-run.ts`;
    const tsx = `${api}node_modules/tsx/dist/cli.mjs`;
    // Whitelist the child environment: never forward any provider credentials.
    const env = Object.fromEntries(['PATH', 'SystemRoot', 'WINDIR', 'TEMP', 'TMP'].flatMap(k => process.env[k] ? [[k, process.env[k]!]] : []));
    env.TEMP = dir; env.TMP = dir;
    const invoke = (command: string, ...args: string[]) => execFileSync(process.execPath, [tsx, cli, command, dir, ...args], { cwd: api, env, encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] });
    const put = (name: string, value: unknown) => writeFile(join(dir, name), JSON.stringify(value), { flag: 'wx' });
    const get = async <T>(name: string): Promise<T> => JSON.parse(await readFile(join(dir, name), 'utf8'));
    await put('inputs.json', input);
    expect(JSON.parse(invoke('preflight', h))).toMatchObject({ planned: 18, providerCalls: 0 });
    expect(JSON.parse(invoke('status')).unfinished).toHaveLength(18);
    expect(() => invoke('run')).toThrow('ENOENT'); // Trust root pinned; run still fails closed without a signed approval file.
    const roster = { operator: 'fixture-operator', literary: ['lit-reviewer-a', 'lit-reviewer-b'], fact: ['fact-reviewer-a', 'fact-reviewer-b'], adjudicator: 'fact-reviewer-c' };
    await put('review-roster.json', roster);
    await put('salts-private.json', { literary: 'b'.repeat(64), fact: 'c'.repeat(64) });
    await mkdir(join(dir, 'journal'));
    await put('journal/binding.json', { reviewRosterSha256: digest(JSON.stringify(roster)) });
    const plan = pilotPlan(input, h);
    const index = plan.findIndex(r => r.rowId === cell('N2').rowId);
    const file = String(index + 1).padStart(2, '0');
    const response = await dispatch({ ...await config(cell('N2'), async () => reply(validOutput)), beforeSend: async () => {} });
    expect(response.deliverable).toBe(true);
    await put(`journal/${file}.dispatch.json`, { rowId: response.rowId });
    await put(`journal/${file}.response.json`, response); // Simulate a stop before settlement.
    invoke('pack');
    const literary = await get<LiteraryPacket>('literary-packet.json');
    const fact = await get<FactPacket>('fact-packet.json');
    expect(literary.units.flatMap(x => x.stories).map(x => x.prose)).toEqual([response.prose]);
    expect(fact.stories).toHaveLength(1);
    expect(fact.stories[0]!.id).not.toBe(literary.units[0]!.stories[0]!.id);
    expect(() => invoke('run')).toThrow('L4E1_GENERATION_ALREADY_FROZEN');
    const grades = Object.fromEntries(LITERARY_DIMENSIONS.map(key => [key, 3]));
    await put('scores-private.json', {
      literarySheets: roster.literary.map(reviewerId => ({ schemaVersion: 'jx-l4e-literary-scores-v1', reviewerId,
        scores: [{ id: literary.units[0]!.stories[0]!.id, grades }] })),
      factSheets: roster.fact.map(reviewerId => ({ schemaVersion: 'jx-l4e-fact-scores-v1', reviewerId,
        scores: [{ id: fact.stories[0]!.id, verdict: 'CLEAR', findings: [] }] })),
    });
    expect(() => invoke('unblind')).toThrow('review-lock.json');
    invoke('freeze');
    const scorePath = join(dir, 'scores-private.json');
    const bytes = await readFile(scorePath, 'utf8');
    await writeFile(scorePath, `${bytes}\n`);
    expect(() => invoke('unblind')).toThrow('L4E1_SCORE_BYTES_DRIFT');
    await writeFile(scorePath, bytes);
    invoke('unblind');
    const report = await get<{ rows: { literary: unknown | null; delivery: { deliverable: boolean } }[] }>('unblinded-private.json');
    expect(report.rows).toHaveLength(18);
    expect(report.rows.filter(r => r.literary !== null)).toHaveLength(1);
    expect(report.rows.some(r => r.delivery.deliverable)).toBe(false);
  }, 30_000);
});
