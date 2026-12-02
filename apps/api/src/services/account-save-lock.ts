import type { PoolClient } from 'pg';

/**
 * All writers that can increase an owner's saved bytes share this transaction
 * lock, before taking account or save row locks. A quota read and its write must
 * be serialized across archive uploads and authoritative turns alike.
 */
export async function lockAccountSaveWrites(client: Pick<PoolClient, 'query'>, ownerId: string): Promise<void> {
  await client.query('SELECT pg_advisory_xact_lock(hashtextextended($1, 874312))', [ownerId]);
}
