export * from "./narrative-omega.js";

/** Player-facing N3 data contract. IDs and revision always refer to a settled turn. */
export interface NarrativeTurnBinding {
  schemaVersion: 1;
  saveId: string;
  branchId: string;
  turnId: string;
  receiptId: string;
  beforeRevision: number;
  afterRevision: number;
  rulesVersion: string;
  canonVersion: string;
  visibilityVersion: string;
  narrativePolicyVersion: string;
  deletionEpoch: number;
}

export interface NarrativeSettlement {
  settlementId: string;
  eventRef: string;
  actorId: string | null;
  targetIds: readonly string[];
  kind: string;
  outcome: 'completed' | 'attempted' | 'failed' | 'refused' | 'not_done' | 'unknown';
  volition: 'voluntary' | 'rule_forced' | 'unknown';
  materiality: 'essential' | 'supporting' | 'silent';
  authorizedDescription: string;
  provenance: readonly string[];
}

export interface ResourceSettlement {
  settlementId: string;
  holderId: string;
  resourceId: string;
  dimension: 'item_stack' | 'stamina' | 'spirit_stamina' | 'cultivation_progress' | 'currency';
  unit: string;
  before: number;
  delta: number;
  after: number;
}

export interface NarrativeFacts {
  settlementTrace: readonly NarrativeSettlement[];
  resources: readonly ResourceSettlement[];
  location: { before: string; after: string };
  gameMinute: number;
}

export interface DraftEnvelopeV1 { prose: string }

export interface NarrativeArtifact {
  binding: NarrativeTurnBinding;
  draftHash: string | null;
  renderedHash: string | null;
  renderedProse?: string;
  receiptTraceRef: string;
  renderEvidence: readonly { anchorRef: string; startUtf16: number; endUtf16: number }[];
  essentialOutcomeCoverage: readonly {
    settlementId: string;
    status: 'reference_rendered' | 'judgment_required' | 'required_reference_missing';
  }[];
  deliveryKind: 'LITERARY' | 'FACTUAL_FALLBACK' | 'NO_NARRATIVE_REQUIRED' | 'WITHHELD';
  diagnostics: readonly { code: string; severity: 'hard' | 'soft' | 'unknown' }[];
  providerEvidenceRef?: string;
  normalization?: { rawContentHash: string; normalizedProseHash: string; changed: boolean; method: 'trim' | 'json-prose-and-trim' | 'identity' };
  source: 'offline-fixture' | 'simulated-provider' | 'official-provider' | 'authoritative-feedback';
}

export type NarrativeDeliveryState =
  | 'QUEUED' | 'DISPATCH_RESERVED' | 'IN_FLIGHT' | 'RAW_RECEIVED' | 'RENDER_VALIDATED' | 'PUBLISHED'
  | 'NO_NARRATIVE_REQUIRED' | 'FACTUAL_FALLBACK' | 'WITHHELD' | 'STALE' | 'CANCELLED' | 'OUTCOME_UNKNOWN';

export interface NarrativeSceneScopeV1 {
  worldId: string;
  sceneId: string;
  narrativeTaskId: string;
}

export interface VisualSceneIntent {
  schemaVersion: 1;
  integration: 'NOT_INTEGRATED';
  // Prior v1 records may omit scope. Current adapters require it for callbacks.
  scope?: NarrativeSceneScopeV1;
  binding: NarrativeTurnBinding;
  placeId: string;
  visibleActorIds: readonly string[];
  visibleAnchors: readonly string[];
  actionResults: readonly string[];
  gameMinute: number;
  validThroughRevision: number;
}

export interface NarrativePresentationPort {
  schemaVersion: 1;
  scope?: NarrativeSceneScopeV1;
  binding: NarrativeTurnBinding;
  state: NarrativeDeliveryState;
  isCurrent: boolean;
  factualFeedback: readonly string[];
  artifact: NarrativeArtifact | null;
  visual: VisualSceneIntent | null;
}
