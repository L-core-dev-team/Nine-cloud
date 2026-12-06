import type { TurnReceipt } from '@jiuxiao/contracts';
import { isMemoryClass, type MemoryClass } from './policy.js';
import {
  assertAuthorizedObservationOutboxRecord,
  assertAuthorizedObservationSupersessionRecord,
  type AuthorizedRecallObservation,
} from './turn-journal.js';

/** Explicit candidate context; legacy narrative and stored T1 v1 snapshots keep their original shape. */
export const AUTHORIZED_TEMPORAL_MEMORY_VERSION = 'authorized-temporal-r06-v1' as const;
export type NarrativeMemoryEvidenceScope = {
  version: typeof AUTHORIZED_TEMPORAL_MEMORY_VERSION;
  saveId: string;
  branchId: 'root';
  rulesVersion: string;
  throughRevision: number;
  gameMinute: number;
};
export type NarrativeMemoryEvidenceStatus = 'historical' | 'last-observed' | 'superseded' | 'belief' | 'unclassified';
export type NarrativeObservationEvidence = {
  grantId: string;
  npcId: string;
  eventId: string;
  /** Revision of the authorizing event, not an inferred date of the fact described. */
  eventRevision: number;
  /** When the NPC received the authorized observation; reported events may describe older facts. */
  observedAtMinute: number;
  channel: 'witnessed' | 'reported';
  authorizationPolicyVersion: string;
  memoryClass: MemoryClass;
  status: NarrativeMemoryEvidenceStatus;
  supersededAtRevision?: number;
  supersededByEventId?: string;
};

const uuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const nonempty = (value: unknown, max: number): value is string => typeof value === 'string' && !!value.trim() && value.length <= max;
const integer = (value: unknown, min = 0): value is number => Number.isSafeInteger(value) && (value as number) >= min;
function exactKeys(value: object, required: readonly string[], optional: readonly string[] = []): boolean {
  return required.every(key => Object.hasOwn(value, key))
    && Object.keys(value).every(key => required.includes(key) || optional.includes(key));
}

export function assertNarrativeMemoryEvidenceScope(value: unknown, receipt: TurnReceipt): asserts value is NarrativeMemoryEvidenceScope {
  if (!value || typeof value !== 'object' || Array.isArray(value)
    || !exactKeys(value, ['version', 'saveId', 'branchId', 'rulesVersion', 'throughRevision', 'gameMinute'])) {
    throw Error('INVALID_NARRATIVE_MEMORY_EVIDENCE');
  }
  const scope = value as NarrativeMemoryEvidenceScope;
  if (scope.version !== AUTHORIZED_TEMPORAL_MEMORY_VERSION || !nonempty(scope.saveId, 200)
    || scope.branchId !== 'root' || !nonempty(scope.rulesVersion, 200)
    || !integer(scope.throughRevision, 1) || !integer(scope.gameMinute)
    || receipt.decision.status !== 'accepted' || !('clockMinute' in receipt)
    || receipt.saveId !== scope.saveId || receipt.branchId !== scope.branchId
    || receipt.rulesVersion !== scope.rulesVersion || receipt.resultingRevision !== scope.throughRevision
    || receipt.clockMinute !== scope.gameMinute) throw Error('INVALID_NARRATIVE_MEMORY_EVIDENCE');
}

export function assertNarrativeObservationEvidence(value: unknown, scope: NarrativeMemoryEvidenceScope, npcId: string): asserts value is NarrativeObservationEvidence {
  if (!value || typeof value !== 'object' || Array.isArray(value)
    || !exactKeys(value, ['grantId', 'npcId', 'eventId', 'eventRevision', 'observedAtMinute', 'channel',
      'authorizationPolicyVersion', 'memoryClass', 'status'], ['supersededAtRevision', 'supersededByEventId'])) {
    throw Error('INVALID_NARRATIVE_MEMORY_EVIDENCE');
  }
  const evidence = value as NarrativeObservationEvidence;
  if (!nonempty(evidence.grantId, 2000) || !nonempty(evidence.npcId, 200) || evidence.npcId !== npcId || !uuid.test(evidence.eventId)
    || !integer(evidence.eventRevision, 1) || evidence.eventRevision > scope.throughRevision
    || !integer(evidence.observedAtMinute) || evidence.observedAtMinute > scope.gameMinute
    || !['witnessed', 'reported'].includes(evidence.channel)
    || !nonempty(evidence.authorizationPolicyVersion, 200) || !isMemoryClass(evidence.memoryClass)) {
    throw Error('INVALID_NARRATIVE_MEMORY_EVIDENCE');
  }
  const expected = evidence.memoryClass === 'historical-event' ? 'historical'
    : evidence.memoryClass === 'subjective-belief' ? 'belief'
      : evidence.memoryClass === 'unclassified' ? 'unclassified'
        : evidence.supersededAtRevision === undefined ? 'last-observed' : 'superseded';
  if (evidence.status !== expected) throw Error('INVALID_NARRATIVE_MEMORY_EVIDENCE');
  if (evidence.status === 'superseded') {
    if (!integer(evidence.supersededAtRevision, evidence.eventRevision + 1)
      || evidence.supersededAtRevision > scope.throughRevision
      || typeof evidence.supersededByEventId !== 'string' || !uuid.test(evidence.supersededByEventId)) {
      throw Error('INVALID_NARRATIVE_MEMORY_EVIDENCE');
    }
  } else if (Object.hasOwn(evidence, 'supersededAtRevision') || Object.hasOwn(evidence, 'supersededByEventId')) {
    throw Error('INVALID_NARRATIVE_MEMORY_EVIDENCE');
  }
}

/** Only frozen NPC-authorized rows enter here; this function never reauthorizes raw world events. */
export function narrativeObservationEvidence(row: AuthorizedRecallObservation, scope: NarrativeMemoryEvidenceScope): NarrativeObservationEvidence {
  const { supersessions, ...outbox } = row;
  assertAuthorizedObservationOutboxRecord(outbox);
  if (row.saveId !== scope.saveId || row.branchId !== scope.branchId
    || !Array.isArray(supersessions) || supersessions.length > 1
    || (supersessions.length > 0 && row.memoryClass !== 'current-state')) {
    throw Error('INVALID_NARRATIVE_MEMORY_EVIDENCE');
  }
  const supersession = supersessions[0];
  if (supersession) {
    assertAuthorizedObservationSupersessionRecord(supersession);
    if (supersession.saveId !== row.saveId || supersession.branchId !== row.branchId
      || supersession.npcId !== row.npcId || supersession.observationGrantId !== row.grantId
      || supersession.supersededAtRevision <= row.eventRevision
      || supersession.supersededAtRevision > scope.throughRevision) throw Error('INVALID_NARRATIVE_MEMORY_EVIDENCE');
  }
  const status: NarrativeMemoryEvidenceStatus = row.memoryClass === 'historical-event' ? 'historical'
    : row.memoryClass === 'subjective-belief' ? 'belief'
      : row.memoryClass === 'unclassified' ? 'unclassified' : supersession ? 'superseded' : 'last-observed';
  const evidence: NarrativeObservationEvidence = {
    grantId: row.grantId, npcId: row.npcId, eventId: row.eventId, eventRevision: row.eventRevision,
    observedAtMinute: row.observedAtMinute, channel: row.channel,
    authorizationPolicyVersion: row.authorizationPolicyVersion, memoryClass: row.memoryClass, status,
    ...(supersession ? { supersededAtRevision: supersession.supersededAtRevision,
      supersededByEventId: supersession.supersededByEventId } : {}),
  };
  assertNarrativeObservationEvidence(evidence, scope, row.npcId);
  return evidence;
}

/** Candidate-only presentation. It adds temporal qualification without editing the stored summary or receipt. */
export function formatTemporalMemoryObservation(observation: { summary: string; evidence: NarrativeObservationEvidence }): string {
  const { summary, evidence } = observation;
  if (!nonempty(summary, 4000)) throw Error('INVALID_NARRATIVE_MEMORY_EVIDENCE');
  switch (evidence.status) {
    case 'historical': return `曾有这样一件事：${summary}`;
    case 'last-observed': return `我上次获知的是：${summary}那是当时的情形，不能据此断言眼下未变。`;
    case 'superseded': return `我先前记下过：${summary}后来已有更新的见证，这段旧记忆不能再当作眼前的事实。`;
    case 'belief': return `我当时的想法是：${summary}这是我的看法，并不等于已经核实的事实。`;
    case 'unclassified': return `我还记得一些话：${summary}但仅凭这段旧话，我不能确认事情是否如此。`;
    default: throw Error('INVALID_NARRATIVE_MEMORY_EVIDENCE');
  }
}
