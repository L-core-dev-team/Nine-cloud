import { randomUUID } from 'node:crypto';
import { setTimeout as delay } from 'node:timers/promises';
import { Pool } from 'pg';
import { afterAll, describe, expect, it } from 'vitest';
import type { ActionIntent, SaveEnvelope, WorldState } from '@jiuxiao/contracts';
import { PolicyCloudSaveRepository } from './policy-cloud-save-repository.js';
import { PostgresCloudSaveRepository } from './postgres-cloud-save-repository.js';
import { createPostgresServerTurnRepository } from './postgres-server-turn.js';
import { ServerTurnService, type ServerTurnRules } from './server-turn.js';
import type { DataPolicy } from './data-policy.js';

const suite = process.env.TEST_DATABASE_URL ? describe : describe.skip;

function deferred() {
  let resolve!: () => void;
  const promise = new Promise<void>(done => { resolve = done; });
  return { promise, resolve };
}

/** Observe real PostgreSQL sessions; only the selected post-query barrier is artificial. */
function observedPool(pool: Pool, after?: (sql: string) => Promise<void>) {
  const connected = deferred();
  const session = { pid: 0, connected: connected.promise };
  const wrapped = {
    query: pool.query.bind(pool),
    async connect() {
      const client = await pool.connect();
      session.pid = Number((await client.query('SELECT pg_backend_pid() AS pid')).rows[0].pid);
      connected.resolve();
      return new Proxy(client, {
        get(target, property) {
          if (property === 'query') return async (sql: string, values?: unknown[]) => {
            const result = await target.query(sql, values);
            await after?.(sql.replace(/\s+/g, ' ').trim());
            return result;
          };
          const value = Reflect.get(target, property);
          return typeof value === 'function' ? value.bind(target) : value;
        },
      });
    },
  } as unknown as Pool;
  return { pool: wrapped, session };
}

function settled<T>(promise: Promise<T>) {
  let done = false;
  const result = promise.then(
    value => { done = true; return { status: 'fulfilled' as const, value }; },
    reason => { done = true; return { status: 'rejected' as const, reason }; },
  );
  return { result, done: () => done };
}

async function blockedOrFinished(pool: Pool, pid: number, finished: () => boolean, blocker: number) {
  const deadline = Date.now() + 4_000;
  while (!finished()) {
    const row = (await pool.query('SELECT $2::int = ANY(pg_blocking_pids($1)) AS blocked', [pid, blocker])).rows[0];
    if (row.blocked) return;
    if (Date.now() >= deadline) throw Error('Synthetic concurrency barrier was not reached');
    await delay(10);
  }
}

suite('account quota across archive and rules writers (isolated PostgreSQL)', () => {
  const pool = new Pool({ connectionString: process.env.TEST_DATABASE_URL, max: 8, connectionTimeoutMillis: 3_000 });
  const owners: string[] = [];
  const policy: DataPolicy = {
    version: 'synthetic-concurrency-only', expiresAt: '2099-01-01T00:00:00Z', approvedBy: ['Bird', 'LYL'],
    maxSaves: 20, perSaveBytes: 10_000, totalBytes: 10_000, trashRetentionDays: 1, backupPolicy: 'synthetic-only',
  };
  const rules: ServerTurnRules = {
    ruleVersion: 'quota-fixture', canonVersion: 'quota-fixture', memoryPolicyVersion: 'quota-fixture',
    decide: (action, save) => ({ status: 'accepted', nextRevision: save.revision + 1, events: [{
      id: randomUUID(), saveId: action.saveId, type: 'fixture.quota-growth', source: 'RULES', ruleVersion: save.ruleVersion,
      beforeRevision: save.revision, afterRevision: save.revision + 1, occurredAt: '2026-12-01T00:00:00Z', payload: {},
    }] }),
    reduce: state => grownState(state),
    grantsForEvent: () => [], policyForNpc: () => 'exact-recall-v1',
  };
  function grownState(state: WorldState): WorldState {
    return { ...state, elapsedMinutes: state.elapsedMinutes + 1,
      facts: { ...state.facts, gameMinute: Number(state.facts.gameMinute) + 1, growth: 'g'.repeat(700) } };
  }
  function envelope(saveId: string, archive = false): SaveEnvelope {
    return { schemaVersion: 1, saveId, revision: 0, canonVersion: 'quota-fixture', ruleVersion: 'quota-fixture',
      memoryPolicyVersion: 'quota-fixture', state: { playerId: 'fixture-player', locationId: 'fixture-gate', elapsedMinutes: 0,
        facts: archive ? { gameMinute: 0, archiveKind: 'local-untrusted-v1', padding: 'a'.repeat(700) } : { gameMinute: 0, padding: 'b'.repeat(300) } } };
  }
  async function fixture() {
    const owner = `quota-concurrency-${randomUUID()}`;
    owners.push(owner);
    await pool.query('INSERT INTO auth_accounts(id,email) VALUES($1,$2)', [owner, `${owner}@fixture.invalid`]);
    const save = envelope(`turn-${randomUUID()}`);
    await new PostgresCloudSaveRepository(pool, true).createForOwner(owner, save);
    return { owner, save };
  }
  async function payloadBytes(state: WorldState) {
    return Number((await pool.query('SELECT octet_length($1::jsonb::text) AS bytes', [JSON.stringify(state)])).rows[0].bytes);
  }
  afterAll(async () => {
    const client = await pool.connect();
    try {
      await client.query('BEGIN');
      await client.query("SELECT set_config('jiuxiao.account_erasure_operation','test-cleanup',true)");
      await client.query('DELETE FROM turn_events WHERE save_id IN (SELECT id FROM game_saves WHERE owner_id = ANY($1::text[]))', [owners]);
      await client.query('DELETE FROM turn_requests WHERE save_id IN (SELECT id FROM game_saves WHERE owner_id = ANY($1::text[]))', [owners]);
      await client.query('DELETE FROM game_saves WHERE owner_id = ANY($1::text[])', [owners]);
      await client.query('DELETE FROM auth_accounts WHERE id = ANY($1::text[])', [owners]);
      await client.query('COMMIT');
    } catch (error) { await client.query('ROLLBACK'); throw error; }
    finally { client.release(); await pool.end(); }
  });

  it.each(['archive', 'turn'] as const)('keeps the shared byte quota when %s reads usage first', async firstWriter => {
    const { owner, save } = await fixture();
    const archive = envelope(`archive-${randomUUID()}`, true);
    const baseBytes = await payloadBytes(save.state);
    const growth = await payloadBytes(grownState(save.state)) - baseBytes;
    const archiveBytes = await payloadBytes(archive.state);
    // Either write fits independently, but their combined growth must not commit.
    const totalBytes = baseBytes + Math.max(growth, archiveBytes) + Math.floor(Math.min(growth, archiveBytes) / 2);
    const limited = { ...policy, perSaveBytes: totalBytes, totalBytes };
    const usageRead = deferred(), releaseUsage = deferred();
    let paused = false;
    const first = observedPool(pool, async sql => {
      if (!paused && sql.startsWith('SELECT count(*)::int AS count') && sql.includes('sum(octet_length(snapshot::text)')) {
        paused = true; usageRead.resolve(); await releaseUsage.promise;
      }
    });
    const second = observedPool(pool);
    const archivePool = firstWriter === 'archive' ? first.pool : second.pool;
    const turnPool = firstWriter === 'turn' ? first.pool : second.pool;
    const writeArchive = () => new PolicyCloudSaveRepository(archivePool, limited).createForOwner(owner, archive);
    const service = new ServerTurnService(createPostgresServerTurnRepository(turnPool, true, () => limited), rules);
    const intent: ActionIntent = { kind: 'move', saveId: save.saveId, actorId: 'fixture-player', expectedRevision: 0,
      idempotencyKey: randomUUID(), payload: { destinationId: 'fixture-gate' } };
    const writeTurn = () => service.execute(owner, intent);
    const firstOperation = settled(firstWriter === 'archive' ? writeArchive() : writeTurn());
    let secondOperation: ReturnType<typeof settled<unknown>> | undefined;
    try {
      await Promise.race([usageRead.promise, firstOperation.result.then(result => {
        if (!paused) throw result.status === 'rejected' ? result.reason : Error('First writer did not reach its usage read');
      })]);
      secondOperation = settled(firstWriter === 'archive' ? writeTurn() : writeArchive());
      await Promise.race([second.session.connected, secondOperation.result.then(result => {
        if (!second.session.pid) throw result.status === 'rejected' ? result.reason : Error('Second writer did not connect');
      })]);
      await blockedOrFinished(pool, second.session.pid, secondOperation.done, first.session.pid);
    } finally {
      releaseUsage.resolve();
      await firstOperation.result;
      await secondOperation?.result;
    }
    const outcomes = await Promise.all([firstOperation.result, secondOperation!.result]);
    const usage = Number((await pool.query('SELECT sum(octet_length(snapshot::text)) AS bytes FROM game_saves WHERE owner_id=$1', [owner])).rows[0].bytes);
    expect(usage).toBeLessThanOrEqual(totalBytes);
    expect(outcomes.filter(result => result.status === 'fulfilled')).toHaveLength(1);
    const rejected = outcomes.filter(result => result.status === 'rejected');
    expect(rejected).toHaveLength(1);
    expect(rejected[0]!.reason.message).toBe(firstWriter === 'archive' ? 'CLOUD_QUOTA_EXCEEDED' : 'CAPACITY_EXCEEDED');
    const storedRevision = Number((await pool.query('SELECT revision FROM game_saves WHERE id=$1', [save.saveId])).rows[0].revision);
    const committed = (await pool.query('SELECT count(*)::int AS count FROM turn_requests WHERE save_id=$1', [save.saveId])).rows[0].count;
    expect(committed).toBe(storedRevision);
  }, 10_000);

  it('orders live-account and save locks consistently with account lifecycle operations', async () => {
    const { owner } = await fixture();
    const archive = envelope(`archive-${randomUUID()}`, true);
    await new PolicyCloudSaveRepository(pool, policy).createForOwner(owner, archive);
    const lifecycle = await pool.connect();
    const replacement = observedPool(pool);
    let operation: ReturnType<typeof settled<unknown>> | undefined;
    let lifecycleLock: PromiseSettledResult<unknown> | undefined;
    try {
      await lifecycle.query('BEGIN');
      const lifecyclePid = Number((await lifecycle.query('SELECT pg_backend_pid() AS pid')).rows[0].pid);
      // The real account-deletion service takes these account -> save locks in this order.
      await lifecycle.query('SELECT id FROM auth_accounts WHERE id=$1 AND closed_at IS NULL FOR UPDATE', [owner]);
      operation = settled(new PolicyCloudSaveRepository(replacement.pool, policy).replaceForOwner({
        ownerId: owner, saveId: archive.saveId, expectedRevision: 0, next: { ...archive, revision: 1 },
      }));
      await replacement.session.connected;
      await blockedOrFinished(pool, replacement.session.pid, operation.done, lifecyclePid);
      lifecycleLock = (await Promise.allSettled([lifecycle.query('SELECT id FROM game_saves WHERE owner_id=$1 ORDER BY id FOR UPDATE', [owner])]))[0];
    } finally { await lifecycle.query('ROLLBACK'); lifecycle.release(); }
    const result = await operation!.result;
    expect(lifecycleLock?.status).toBe('fulfilled');
    expect(result).toMatchObject({ status: 'fulfilled', value: { kind: 'updated' } });
  }, 10_000);
});
