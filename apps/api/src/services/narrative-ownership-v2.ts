import { randomUUID } from 'node:crypto';
import type { PoolClient } from 'pg';
import type { TurnReceipt } from '@jiuxiao/contracts';
import type { AcceptedTurnCommitInput } from './npc-memory-turn-transaction.js';
import { narrationStatus, seedNarrativeInTransaction, type NarrativePublicationRepository,
  type NarrationStatus } from './narrative-publication-repository.js';

/** REVIEW DRAFT. SQL proposal must be separately approved and installed. No historical inference. */
export const NARRATIVE_V2_BUDGET = Object.freeze({
  workerExecutionMs: 120_000, leaseMs: 150_000,
  maxAttempts: 3, contextVersion: 'authority-context-v1', protocolVersion: 2,
});
export interface NarrativeV2Port {
  register(c: PoolClient, commit: AcceptedTurnCommitInput & { requestNarrative?: boolean; cancellation?: AbortSignal }): Promise<void>;
  read(owner: string, receipt: TurnReceipt): Promise<NarrationStatus>;
}

/** Rechecked under a shared DB lock by each T1/claim/publish, never a process-global switch.
 * Attestation is issued only after inventory, traffic fence, role revocation and old writer drain.
 * Heartbeats alone are NOT proof that all instances are compatible. */
export async function requireWriterFence(c: PoolClient,rendererVersion:string) {
  const gate = (await c.query('SELECT protocol_version FROM public.lock_narrative_writer_fence_v2($1)',[rendererVersion])).rows[0];
  if (!gate) throw Error('NARRATIVE_WRITER_FENCE_UNPROVEN');
}

export function createNarrativeV2Port(rendererVersion: string,
  repository: NarrativePublicationRepository): NarrativeV2Port {
  if (!rendererVersion.trim()) throw Error('NARRATIVE_RENDERER_VERSION_REQUIRED');
  return {
    async register(c, commit) {
      await requireWriterFence(c,rendererVersion);
      if (commit.cancellation?.aborted) throw Error('TURN_CANCELLED_BEFORE_COMMIT');
      const branch = commit.save.schemaVersion === 3 ? commit.save.branchId : 'root';
      if (branch !== 'root') throw Error('NARRATIVE_BRANCH_NOT_SUPPORTED');
      // No ON CONFLICT: a duplicate must have returned the original receipt before this callback.
      const generationId = commit.requestNarrative === true ? randomUUID() : null;
      const row = (await c.query(`INSERT INTO public.narrative_receipt_ownership
        (owner_id,save_id,request_key,receipt_sha,protocol_version,ownership,request_narrative,
         renderer_version,context_version,branch_id,generation_id)
        SELECT $1,$2,$3,encode(sha256(convert_to(result::text,'UTF8')),'hex'),2,$4,$5,$6,$7,'root',$8
        FROM public.turn_requests WHERE save_id=$2 AND idempotency_key=$3
        RETURNING receipt_sha`, [commit.ownerId, commit.save.saveId, commit.receipt.idempotencyKey,
        commit.requestNarrative === true ? 'managed' : 'suppressed', commit.requestNarrative === true,
        rendererVersion, NARRATIVE_V2_BUDGET.contextVersion, generationId])).rows[0];
      if (!row) throw Error('NARRATIVE_RECEIPT_MISSING');
      if (generationId) {
        await seedNarrativeInTransaction(c, { ownerId: commit.ownerId,
          receipt: commit.receipt, save: commit.save, rendererVersion, generationId });
      }
      // A deferred constraint validates managed->G, suppressed->no G at COMMIT.
    },
    async read(owner, receipt) {
      const state = await repository.presentation(owner, receipt.saveId, receipt.idempotencyKey, receipt);
      if (!state) throw Error('NARRATIVE_NOT_FOUND');
      return narrationStatus(receipt.idempotencyKey, state);
    },
  };
}
