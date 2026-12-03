import { createHash, createPublicKey, verify } from 'node:crypto';
import { ownerPin } from '../experiment/l4e-pilot.js';

const sha = /^[a-f0-9]{64}$/u;
const gitId = /^[a-f0-9]{40}$/u;
export const stageCaps = Object.freeze({ G1: { calls: 32, spend: 1 }, G2: { calls: 16, spend: .60 } });

const boundHashes = [
  'candidateManifestSha256', 'newTaskPacketCommitment', 'pairAndBlindRosterSha256', 'reviewRubricSha256',
  'perCellBoundsSha256', 'providerEvidenceAndTariffsSha256', 'sharedLedgerOpeningSha256', 'randomizationCommitment',
] as const;

/** Offline validation of a future N3 ticket. This function cannot reserve, dispatch, or sign. */
export function verifyN3Plan(bytes: Buffer, signature: Buffer, publicKey: Buffer,
  expected: { stage: keyof typeof stageCaps; commit: string; tree: string; manifest: string }, now = Date.now()) {
  if (bytes.byteLength > 16_384 || signature.byteLength !== 64) throw Error('N3_APPROVAL_FORMAT');
  const key = createPublicKey(publicKey);
  const pin = createHash('sha256').update(key.export({ type: 'spki', format: 'der' })).digest('hex');
  if (pin !== ownerPin() || key.asymmetricKeyType !== 'ed25519' || !verify(null, bytes, key, signature))
    throw Error('N3_APPROVAL_UNTRUSTED');

  const data: unknown = JSON.parse(bytes.toString('utf8'));
  if (!data || typeof data !== 'object' || Array.isArray(data)) throw Error('N3_APPROVAL_FORMAT');
  const ticket = data as Record<string, unknown>;
  const policy = stageCaps[expected.stage];
  const expiry = typeof ticket.expiresAt === 'string' ? Date.parse(ticket.expiresAt) : NaN;
  if (!policy || ticket.schemaVersion !== 1 || ticket.experiment !== 'JX-NARRATIVE-N3' ||
      ticket.authorization !== 'N3_LOCAL_ISOLATED_STAGE_ONLY' || ticket.stage !== expected.stage ||
      ticket.ownerPublicKeyPin !== pin || !Number.isFinite(expiry) || expiry <= now ||
      !gitId.test(expected.commit) || !gitId.test(expected.tree) || ticket.candidateCommit !== expected.commit ||
      ticket.candidateTree !== expected.tree || ticket.candidateManifestSha256 !== expected.manifest ||
      !boundHashes.every(field => typeof ticket[field] === 'string' && sha.test(ticket[field])) ||
      ticket.approvedMaxCalls !== policy.calls || typeof ticket.approvedMaxSpendCny !== 'number' ||
      !Number.isFinite(ticket.approvedMaxSpendCny) || ticket.approvedMaxSpendCny <= 0 || ticket.approvedMaxSpendCny > policy.spend) {
    throw Error('N3_APPROVAL_SCOPE');
  }
  return ticket;
}
