import { httpExchange, safeCause } from './transport.js';
import { wireDraftProvider, type WireProfile } from './provider-wire.js';
import { readFile } from 'node:fs/promises';
import type { Pool } from 'pg';
import { DraftError, type DraftProvider, type DraftProtocol } from './draft.js';
import { narrativeSpace, NarrativeN3Repository, type JobTarget } from './repository.js';
import { n1rPolicy, n3Policy, type NarrativePolicy } from './types.js';

type SettleCapture = (attempt: string, response: Awaited<ReturnType<DraftProvider>>) => Promise<string>;

/** A settlement implementation must be idempotent for the exact attempt and usage payload. */
export async function recoverCapturedAttempt(repository: NarrativeN3Repository, settle?: SettleCapture, target?: JobTarget) {
  const captured = await repository.pendingCapture(target);
  if (!captured) return false;
  if (!settle) throw Error('CAPTURE_SETTLEMENT_REQUIRED');
  const receipt = await settle(captured.attempt,captured.response);
  await repository.acknowledgeSettlement(captured.attempt,receipt);
  await repository.finishOne(captured.target);
  return true;
}

export class NarrativeN3Worker {
  constructor(private readonly repository: NarrativeN3Repository, private readonly provider: DraftProvider,
    private readonly timeoutMs = 15_000,
    private readonly settle?: (attemptId: string, result: Awaited<ReturnType<DraftProvider>>) => Promise<string>,
    private readonly reserveFee?: (attemptId: string, request: ReturnType<NarrativeN3Repository['prepare']>) => Promise<void>) {}

  async drain(limit = 8, target?: JobTarget): Promise<number> {
    let processed = 0;
    for (; processed < limit; processed++) {
      if (await recoverCapturedAttempt(this.repository,this.settle,target)) continue;
      if (await this.repository.finishOne(target)) continue;
      const job = await this.repository.reserve(target);
      if (!job) break;
      let request;
      try { request = this.repository.prepare(job,this.provider.encodeWire); }
      catch (error) {
        await this.repository.fail(job, 'WITHHELD', error instanceof DraftError ? error.code : 'AUTHOR_VIEW_UNAVAILABLE');
        continue;
      }
      if (this.reserveFee) await this.reserveFee(job.attempt, request);
      if (!await this.repository.start(job, request,this.provider.encodeWire)) {
        if (this.reserveFee) throw Error('FENCED_BEFORE_SEND');
        continue;
      }
      const controller = new AbortController();
      let timer: ReturnType<typeof setTimeout> | undefined;
      const heartbeat = setInterval(() => { void this.repository.renew(job).then(owned => {
        if (!owned) controller.abort();
      }).catch(() => controller.abort()); }, this.repository.renewalInterval);
      let received = false;
      const intake = Promise.resolve().then(() => this.provider(request, controller.signal, job.attempt)).then(async response => {
        const captured = await this.repository.receive(job, response);
        received = true;
        if (this.settle && captured) await recoverCapturedAttempt(this.repository,this.settle,{save:job.save_id,turn:job.request_key});
        if (this.settle && !captured) await this.repository.acknowledgeSettlement(job.attempt, await this.settle(job.attempt, response));
      });
      try {
        await Promise.race([
          intake,
          new Promise<never>((_, reject) => {
            timer = setTimeout(() => {
              const error = new DOMException('Provider deadline elapsed', 'TimeoutError');
              controller.abort(error);
              reject(error);
            }, this.timeoutMs);
          }),
        ]);
      } catch (error) {
        if (received) throw error; // A captured response is recoverable without another external request.
        await this.repository.fail(job, 'OUTCOME_UNKNOWN', safeCause(error));
      } finally { clearInterval(heartbeat); if (timer) clearTimeout(timer); }
      await this.repository.finishOne(target);
    }
    return processed;
  }
}

export const fixtureProvider: DraftProvider = async request => {
  const scene = JSON.parse(request.data) as { 引用: { 标记: string; 必需: boolean }[] };
  const lines = ['【离线叙事夹具】这段文字用于验证回合交付。'];
  lines.push(...(scene.引用 ?? []).filter(row => row.必需).map(row => row.标记));
  const prose = lines.join('\n\n');
  const content = request.protocol === 'json-prose-v1' ? JSON.stringify({ prose }) : prose;
  return { content, finish: 'stop', raw: { fixture: true, content }, source: 'offline-fixture' };
};

export function offlinePolicy(env: NodeJS.ProcessEnv, hostname: string, databaseUrl: string): NarrativePolicy | undefined {
  const route = env.JIUXIAO_NARRATIVE_N3;
  if (route === undefined || route === '' || route === 'off') return undefined;
  const target = new URL(databaseUrl);
  if (!['test', 'development'].includes(env.NODE_ENV ?? '') || !['127.0.0.1', '::1'].includes(hostname) ||
      !['postgresql:', 'postgres:'].includes(target.protocol) || !['127.0.0.1', '[::1]'].includes(target.hostname) ||
      target.pathname !== '/jiuxiao_n3_test' || target.search || target.hash ||
      env.JIUXIAO_RELEASE_CHANNEL || env.NARRATIVE_CONFIG_PATH || env.STORY_ARCHIVE_ENABLED === 'true' ||
      env.SUPABASE_AUTH_ENABLED === 'true' || env.AUTH_MAIL_PREFLIGHT === 'true') {
    throw Error('N3_ISOLATED_HOST_REQUIRED');
  }
  if (route === 'fixture-omega') return {...n3Policy,hardened:true};
  if (route === 'simulated-n3h' || route === 'simulated-n1r') return {
    ...(route === 'simulated-n3h' ? n3Policy : n1rPolicy), hardened: true,
  };
  if (route === 'fixture-n3') {
    const disabled = new Set((env.JIUXIAO_N3_DISABLE_STRATEGIES ?? '').split(',').filter(Boolean));
    if ([...disabled].some(name => !['characters', 'opportunities', 'director', 'enhancedRecall'].includes(name))) throw Error('N3_UNKNOWN_STRATEGY');
    return { ...n3Policy, characters: !disabled.has('characters'), opportunities: !disabled.has('opportunities'),
      director: !disabled.has('director'), enhancedRecall: !disabled.has('enhancedRecall') };
  }
  if (route === 'fixture-n1r') return n1rPolicy;
  throw Error('N3_UNAPPROVED_MODE');
}

export async function installOfflineSchema(pool: Pool, namespace = 'narrative_n3_private') {
  const identity = (await pool.query('SELECT current_database() AS name')).rows[0];
  if (identity?.name !== 'jiuxiao_n3_test') throw Error('N3_ISOLATED_DATABASE_REQUIRED');
  const sql = await readFile(new URL('../../../src/narrative-engine/n3/schema.sql', import.meta.url), 'utf8');
  await pool.query(sql.replaceAll('narrative_n3_private', narrativeSpace(namespace)));
}

export function offlineProtocol(env: NodeJS.ProcessEnv): DraftProtocol {
  if (env.JIUXIAO_NARRATIVE_N3 === 'fixture-omega') {
    if (env.JIUXIAO_N3_DRAFT_PROTOCOL && env.JIUXIAO_N3_DRAFT_PROTOCOL !== 'plain-text-v2') throw Error('N3_UNAPPROVED_PROTOCOL');
    return 'plain-text-v2';
  }
  const value = env.JIUXIAO_N3_DRAFT_PROTOCOL ?? (env.JIUXIAO_NARRATIVE_N3?.startsWith('simulated-') ? 'plain-text-v1' : 'json-prose-v1');
  if (value !== 'json-prose-v1' && value !== 'plain-text-v1') throw Error('N3_UNAPPROVED_PROTOCOL');
  return value;
}

export function simulatedProvider(profile: WireProfile): DraftProvider {
  const mock: typeof fetch = async (_url, init) => {
    const body = JSON.parse(String(init?.body));
    const structured = Boolean(body.text?.format || body.response_format);
    const prose = '【模拟供应商】本回合已结算，具体变化见可信回执。';
    const content = structured ? JSON.stringify({ prose }) : prose;
    const data = profile.kind === 'responses'
      ? { model: body.model, status: 'completed', output: [{ type: 'message', content: [{ type: 'output_text', text: content }] }],
        usage: { input_tokens: 100, output_tokens: 24 } }
      : { model: body.model, choices: [{ finish_reason: 'stop', message: { content } }], usage: { prompt_tokens: 100, completion_tokens: 24 } };
    return Response.json(data, { headers: { 'x-request-id': 'isolated-simulator' } });
  };
  return wireDraftProvider(profile, httpExchange(profile, { kind: 'simulated', fetch: mock }));
}
