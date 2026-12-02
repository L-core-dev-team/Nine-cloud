/**
 * L4 narrative state contract.
 *
 * This module deliberately does not read the database and does not mutate a
 * save. It consumes an already-authorized world projection (R1 WorldView or a
 * test fixture) and returns a pure, deterministic narrative state.
 */

export type Viewpoint = 'second' | 'first' | 'third';

/** `unknown` is not `does_not_know` and is not `offstage`. */
export type Presence = 'present' | 'offstage' | 'unknown';

/**
 * Lifecycle is deliberately separate from presence. A dead character can be
 * present as a body, a memory, a letter, a dream or an authorized spirit while
 * still being unable to take ordinary living action.
 */
export type EntityLifecycle = 'alive' | 'dead' | 'undead' | 'spirit' | 'unknown';

export type EpistemicMode = 'knows' | 'believes' | 'suspects' | 'does_not_know' | 'unknown';

/**
 * `public` may be shown to the narrator/model; `private` may be summarized as a
 * behavior hint; `hidden` is never sent to the model. A hidden fact can still be
 * used by deterministic validation after generation.
 */
export type KnowledgeVisibility = 'public' | 'private' | 'hidden';

export type IntentMode = 'do' | 'refrain' | 'attempt' | 'plan' | 'wish';

export type ActionStatus = 'completed' | 'attempted' | 'failed' | 'refused' | 'not_done';

export type KnowledgeEntry = {
  factId: string;
  mode: EpistemicMode;
  /** Where the knowledge came from; presentation-only, never authoritative. */
  source?: string;
  visibility?: KnowledgeVisibility;
  /** An explicitly safe sentence that can inform behavior without revealing the fact itself. */
  promptHint?: string;
};

export type CharacterState = {
  id: string;
  name: string;
  aliases: readonly string[];
  presence: Presence;
  locationId?: string;
  lifecycle?: EntityLifecycle;
  knowledge: readonly KnowledgeEntry[];
  /** Set false when even the character's name is hidden from the current narrator. */
  visibleToNarrator?: boolean;
};

export type SceneAction = {
  intentId: string;
  actor: 'player' | 'npc';
  mode: IntentMode;
  status: ActionStatus;
  summary: string;
  /**
   * `rule_forced` is used only when a settled rule engine result caused the
   * body to move without player consent. Poetry may describe it, but it must
   * not be audited as voluntary player agency.
   */
  volition?: 'voluntary' | 'rule_forced';
  /** Explicit settlement direction for payment/receipt; never inferred from prose. */
  direction?: 'give' | 'receive';
  /**
   * Optional settled transfer parties. This is authoritative event data, not a
   * prose interpretation: R2 uses it for multi-party claims that a player-only
   * `direction` cannot express.
   */
  payment?: {
    payerId: string;
    recipientId: string;
    resourceId?: string;
    amount?: number;
  };
  /**
   * A required `do` action must reach `completed`; an optional one may fail.
   * A `refrain` action must not reach `completed` or `attempted`.
   */
  required: boolean;
  /** Phrases that would turn a refusal/absence into the opposite action. */
  negativeCues?: readonly string[];
};

export type ResourceLine = {
  id: string;
  label: string;
  unit: string;
  before: number;
  delta: number;
  after: number;
};

export type ThreadState = {
  id: string;
  label: string;
  status: 'open' | 'closed';
  openedAtSceneId: string;
  lastTouchedAtSceneId?: string;
  ownerNpcId?: string;
};

export type MemorySignalKind =
  | 'event'
  | 'relationship'
  | 'promise'
  | 'debt'
  | 'foreshadow'
  | 'place'
  | 'voice'
  | 'fact';

export type MemoryTier = 'active' | 'skeletal' | 'echo' | 'dormant';

/**
 * A long-lived literary signal. Signals survive the recent-prose window, but
 * they are still presentation data, not new world facts.
 */
export type MemorySignal = {
  kind: MemorySignalKind;
  id: string;
  label: string;
  sceneId: string;
  status?: 'open' | 'closed';
  ownerNpcId?: string;
  revision?: number;
  /** Hidden signals never enter the provider projection. */
  visibility?: KnowledgeVisibility;
  /** 1 (a passing detail) to 5 (an irreversible debt or promise). Default 3. */
  importance?: number;
  /** The place where the signal was first observed, not the scene id. */
  placeId?: string;
  /** A concrete recurring token (a bowl of noodles, half a coin) for later recall. */
  symbolicToken?: string;
  /** Two versions of one fact stay separate; the host decides when to merge. */
  versionOf?: string;
  /** Set by the host or by `evolveMemoryHierarchy`; recall treats dormant as cold. */
  tier?: MemoryTier;
  /** How many later scenes actually touched this signal; presentation-only. */
  interactionCount?: number;
};

export type NarrativeState = {
  schemaVersion: 1;
  sceneId: string;
  turnId: string;
  revision: number;
  place: { id: string; label: string };
  time: { label: string };
  sceneType?: string;
  viewpoint: Viewpoint;
  cast: readonly CharacterState[];
  offstage: readonly CharacterState[];
  /** Characters whose location/presence is genuinely unresolved. */
  unknown: readonly CharacterState[];
  narrator: {
    /** Facts the narrator may state as settled. */
    mayState: readonly string[];
    /** Facts the narrator must not state, even if a character suspects them. */
    mustNotState: readonly string[];
    /** IDs withheld from the prompt; safe to mention as a boundary, not as content. */
    withheldFactIds?: readonly string[];
  };
  actions: readonly SceneAction[];
  resources: readonly ResourceLine[];
  threads: readonly ThreadState[];
  memorySignals?: readonly MemorySignal[];
  /** Host-authorized, observable details; the director may not invent beyond these. */
  environmentAnchors?: readonly EnvironmentAnchor[];
  /** World-side events already pending in the authorized projection. */
  pendingEvents?: readonly PendingNarrativeEvent[];
  /** Host clock in world minutes; used only for scheduling, never for new facts. */
  worldMinute?: number;
  /** Recent beat labels for continuity; the host owns this short editorial history. */
  recentBeats?: readonly string[];
  voice?: {
    style?: string;
    motifs?: readonly string[];
    samples?: readonly string[];
  };
};

/** Structural subset of R1 `WorldView`; avoids importing an unmerged branch. */
export type WorldViewLike = {
  revision: number;
  place: { id: string; label: string };
  gameMinute?: number | null;
  /**
   * `undefined` means the host did not provide a presence projection.
   * An empty array is meaningful only together with `presenceAuthority: 'complete'`.
   */
  presentNpcs?: readonly { id: string; label: string }[];
  /**
   * `complete` means `presentNpcs` is authoritative even when empty.
   * `unavailable` (or omitted) means missing characters are `unknown`, not `offstage`.
   */
  presenceAuthority?: 'complete' | 'unavailable';
  knownFacts?: readonly { id: string; label: string }[];
};

export type CharacterSeed = {
  id: string;
  name: string;
  aliases?: readonly string[];
  locationId?: string;
  lifecycle?: EntityLifecycle;
  knowledge?: readonly KnowledgeEntry[];
  visibleToNarrator?: boolean;
};

export type SceneIntent = {
  id: string;
  text: string;
  mode: IntentMode;
  /** Status already settled by the receipt; never inferred from prose. */
  status: ActionStatus;
  /** Explicit payment/receipt direction, when the settlement provides one. */
  direction?: 'give' | 'receive';
  required?: boolean;
  negativeCues?: readonly string[];
};

/**
 * An environmental detail the host has actually authorized. The director may
 * select it; it may never invent snow, blood, thunder or a formation that is not
 * visible at this place and time.
 */
export type EnvironmentAnchor = {
  id?: string;
  text: string;
  source: 'observed' | 'settled' | 'authorized';
  placeId?: string;
  visible?: boolean;
};

export type PendingNarrativeEvent = {
  id: string;
  kind: 'conflict' | 'ritual' | 'social' | 'mystery' | 'loss' | 'travel' | 'discovery';
  participantIds?: readonly string[];
  placeId?: string;
  dueMinute?: number;
  stakes?: 'low' | 'mid' | 'high';
};

export type SceneInput = {
  sceneId: string;
  turnId: string;
  /** Human-readable time label; R1 owns the clock. */
  timeLabel: string;
  viewpoint?: Viewpoint;
  sceneType?: string;
  /** The literary task, not a plot outline. */
  task?: string;
  /** Facts that the narrator may state in this scene. */
  narratorMayState?: readonly string[];
  /** Facts that must stay out of narration (NPC knowledge boundaries). */
  narratorMustNotState?: readonly string[];
  /** IDs withheld from the prompt. */
  withheldFactIds?: readonly string[];
  intent: SceneIntent;
  /** Optional action records; when absent, the intent becomes the single player action. */
  actions?: readonly SceneAction[];
  characters: readonly CharacterSeed[];
  /** Negative/unknown presence refinements. `present` must come from R1. */
  presence?: Readonly<Record<string, Presence>>;
  resources?: readonly ResourceLine[];
  threads?: readonly ThreadState[];
  memorySignals?: readonly MemorySignal[];
  voice?: NarrativeState['voice'];
  /** Host-authorized, observable details; never inferred from prose. */
  environmentAnchors?: readonly EnvironmentAnchor[];
  /** World-side opportunities already known to the host. */
  pendingEvents?: readonly PendingNarrativeEvent[];
  /** Optional editorial history; not a world fact. */
  recentBeats?: readonly string[];
};

/** Read-only view of a scene-local knowledge/presence ledger. */
export type NarrativeStateSource = {
  knowledgeFor(npcId: string): readonly KnowledgeEntry[];
  presenceFor(npcId: string): Presence | undefined;
};

export type NarrativeTrace = {
  present: readonly string[];
  mentionedAbsent: readonly string[];
  speaking: readonly { npcId: string; mode: 'truth' | 'lie' | 'mistake' | 'rumor' }[];
  knowledgeUsed: readonly { npcId: string; factId: string; mode: EpistemicMode }[];
  playerAction: { intentId: string; status: ActionStatus; evidence?: string };
  resources: readonly { id: string; before: number; delta: number; after: number }[];
  threads: readonly string[];
};

/**
 * What a provider is allowed to see. Hidden knowledge and hidden characters are
 * removed before this object is constructed; prompt text is not the only
 * confidentiality boundary.
 */
export type PromptKnowledge = {
  factId: string;
  mode: EpistemicMode;
  hint?: string;
};

export type PromptCharacter = {
  id: string;
  name: string;
  aliases: readonly string[];
  presence: Presence;
  knowledge: readonly PromptKnowledge[];
  hiddenKnowledgeCount: number;
};

export type NarrativePromptState = {
  schemaVersion: 1;
  sceneId: string;
  turnId: string;
  revision: number;
  place: { id: string; label: string };
  time: { label: string };
  viewpoint: Viewpoint;
  cast: readonly PromptCharacter[];
  offstage: readonly PromptCharacter[];
  unknown: readonly PromptCharacter[];
  narrator: {
    mayState: readonly string[];
    withheldCount: number;
    hiddenCharacterCount: number;
  };
  actions: readonly SceneAction[];
  resources: readonly ResourceLine[];
  threads: readonly ThreadState[];
  memorySignals?: readonly MemorySignal[];
  voice?: NarrativeState['voice'];
};

/**
 * Semantic-auditor projection. This is deliberately a separate, minimal,
 * versioned contract from `NarrativePromptState`: the generator projection
 * withholds exactly the facts the auditor must check. It contains no generation
 * trace, arm, model identity, expected label, or future plot.
 */
export type SemanticAuditKnowledge = {
  factId: string;
  mode: EpistemicMode;
};

export type SemanticAuditCharacter = {
  id: string;
  name: string;
  aliases: readonly string[];
  presence: Presence;
  locationId?: string;
  lifecycle?: EntityLifecycle;
  /** Fact IDs and modes only; hints and sources are not audit evidence. */
  knowledge: readonly SemanticAuditKnowledge[];
  visibleToNarrator: boolean;
};

export type SemanticAuditForbiddenFact = {
  /** Stable scene-local ID referenced by a forbidden claim. */
  id: string;
  text: string;
};

export type SemanticAuditState = {
  schemaVersion: 1;
  projectionVersion: 'l4d7-semantic-audit-projection-v1';
  sceneId: string;
  turnId: string;
  revision: number;
  place: { id: string; label: string };
  time: { label: string };
  sceneType?: string;
  viewpoint: Viewpoint;
  cast: readonly SemanticAuditCharacter[];
  offstage: readonly SemanticAuditCharacter[];
  unknown: readonly SemanticAuditCharacter[];
  narrator: {
    mayState: readonly string[];
    /** The auditor needs the forbidden text, unlike the generator projection. */
    mustNotState: readonly SemanticAuditForbiddenFact[];
    withheldFactIds?: readonly string[];
    hiddenCharacterCount: number;
  };
  actions: readonly SceneAction[];
  resources: readonly ResourceLine[];
  environmentAnchors?: readonly EnvironmentAnchor[];
};

export type NarrativeMemoryEntry = {
  commitId: string;
  sceneId: string;
  turnId: string;
  revision: number;
  prose: string;
  factLabels: readonly string[];
  threadIds: readonly string[];
  styleNotes?: readonly string[];
  signals?: readonly MemorySignal[];
};

export type ViolationSeverity = 'hard' | 'soft';

export type Violation = {
  code:
    | 'PROSE_EMPTY'
    | 'TRACE_MISSING'
    | 'TRACE_INVALID'
    | 'SYSTEM_TOKEN'
    | 'VIEWPOINT_DRIFT'
    | 'ABSENT_NAME'
    | 'ABSENT_ACTION'
    | 'FORBIDDEN_FACT'
    | 'CAST_EXTRA'
    | 'UNVERIFIED_PRESENCE'
    | 'SPEAKER_NOT_PRESENT'
    | 'KNOWLEDGE_VIOLATION'
    | 'UNVERIFIED_KNOWLEDGE'
    | 'UNVERIFIED_RELATION'
    | 'ACTION_INVERSION'
    | 'ACTION_EVIDENCE_MISSING'
    | 'ACTION_CUE'
    | 'ACTION_DIRECTION'
    | 'RESOURCE_MISMATCH'
    | 'AUDIT_INCONCLUSIVE'
    | 'CLAIM_INCOMPLETE'
    | 'THREAD_UNKNOWN'
    | 'NARRATIVE_REVIEW'
    | 'PROMPT_TOO_LARGE';
  severity: ViolationSeverity;
  message: string;
  detail?: string;
};

export type ParsedScene = {
  prose: string;
  trace: NarrativeTrace | null;
  traceError?: string;
};

/** One provider attempt, kept so an experiment can inspect the text before and after repair. */
export type SceneAttempt = {
  phase: 'initial' | 'repair';
  prose: string;
  trace: NarrativeTrace | null;
  violations: readonly Violation[];
  outputTokens: number | null;
};

export type SceneResult = {
  status: 'accepted' | 'repaired' | 'rejected';
  state: NarrativeState;
  promptState: NarrativePromptState;
  prompt: string;
  prose: string;
  trace: NarrativeTrace | null;
  violations: readonly Violation[];
  /** Number of provider calls, including repair. */
  providerCalls: number;
  outputTokens: number | null;
  /** Initial generation and, when it happened, the repaired generation. */
  attempts: readonly SceneAttempt[];
  /** Local-only accounting; no private prompt content is exposed. */
  metrics?: {
    promptChars: number;
    recalledSignals: number;
    deferredSignals: number;
    directorBeat?: string;
    recallBudget?: number;
    recallMandatoryIds?: readonly string[];
    recallBudgetExceeded?: boolean;
  };
  /** Accepted/repaired prose is staged; the host commits it after its own save commit. */
  stagedMemory: NarrativeMemoryEntry | null;
};
