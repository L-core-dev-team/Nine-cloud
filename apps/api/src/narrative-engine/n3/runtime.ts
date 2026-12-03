import { readFile } from 'node:fs/promises';
import type { Pool } from 'pg';
import { DraftError, type DraftProvider, type DraftProtocol } from './draft.js';
import { NarrativeN3Repository } from './repository.js';
import { n1rPolicy, n3Policy, type NarrativePolicy } from './types.js';

export class NarrativeN3Worker {
  constructor(private readonly repository: NarrativeN3Repository, private readonly provider: DraftProvider,
    private readonly timeoutMs = 15_000) {}

  async drain(limit = 8): Promise<number> {
    let processed = 0;
    for (; processed < limit; processed++) {
      if (await this.repository.finishOne()) continue;
      const job = await this.repository.reserve();
      if (!job) break;
      let request;
      try { request = this.repository.prepare(job); }
      catch (error) {
        await this.repository.fail(job, 'WITHHELD', error instanceof DraftError ? error.code : 'AUTHOR_VIEW_UNAVAILABLE');
        continue;
      }
      if (!await this.repository.start(job, request)) continue;
      const controller = new AbortController();
      let timer: ReturnType<typeof setTimeout> | undefined;
      try {
        const result = await Promise.race([
          this.provider(request, controller.signal),
          new Promise<never>((_, reject) => {
            timer = setTimeout(() => { controller.abort(); reject(Error('deadline')); }, this.timeoutMs);
          }),
        ]);
        await this.repository.receive(job, result);
      } catch {
        await this.repository.fail(job, 'OUTCOME_UNKNOWN', 'TRANSPORT_UNKNOWN');
      } finally { if (timer) clearTimeout(timer); }
      await this.repository.finishOne();
    }
    return processed;
  }
}

export const fixtureProvider: DraftProvider = async request => {
  const scene = JSON.parse(request.data) as { 引用: { 标记: string; 必需: boolean }[] };
  const lines = ['【离线叙事夹具】这段文字用于验证回合交付。'];
  lines.push(...scene.引用.filter(row => row.必需).map(row => row.标记));
  const prose = lines.join('\n\n');
  const content = request.protocol === 'json-prose-v1' ? JSON.stringify({ prose }) : prose;
  return { content, finish: 'stop', raw: { fixture: true, content } };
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
  if (route === 'fixture-n3') {
    const disabled = new Set((env.JIUXIAO_N3_DISABLE_STRATEGIES ?? '').split(',').filter(Boolean));
    if ([...disabled].some(name => !['characters', 'opportunities', 'director', 'enhancedRecall'].includes(name))) throw Error('N3_UNKNOWN_STRATEGY');
    return { ...n3Policy, characters: !disabled.has('characters'), opportunities: !disabled.has('opportunities'),
      director: !disabled.has('director'), enhancedRecall: !disabled.has('enhancedRecall') };
  }
  if (route === 'fixture-n1r') return n1rPolicy;
  throw Error('N3_UNAPPROVED_MODE');
}

export async function installOfflineSchema(pool: Pool) {
  const identity = (await pool.query('SELECT current_database() AS name')).rows[0];
  if (identity?.name !== 'jiuxiao_n3_test') throw Error('N3_ISOLATED_DATABASE_REQUIRED');
  const sql = await readFile(new URL('../../../src/narrative-engine/n3/schema.sql', import.meta.url), 'utf8');
  await pool.query(sql);
}

export function offlineProtocol(env: NodeJS.ProcessEnv): DraftProtocol {
  const value = env.JIUXIAO_N3_DRAFT_PROTOCOL ?? 'json-prose-v1';
  if (value !== 'json-prose-v1' && value !== 'plain-text-v1') throw Error('N3_UNAPPROVED_PROTOCOL');
  return value;
}
