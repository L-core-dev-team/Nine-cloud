/**
 * L4 narrative state contract.
 *
 * This module deliberately does not read the database and does not mutate a
 * save. It consumes an already-authorized world projection (R1 WorldView or a
 * test fixture) and returns a pure, deterministic narrative state.
 */

export type Viewpoint = 'second' | 'first' | 'third';

/** `unknown` is not `does_not_know`: absence of a record is not negative knowledge. */
export type Presence = 'present' | 'offstage' | 'unknown';

export type EpistemicMode = 'knows' | 'believes' | 'suspects' | 'does_not_know' | 'unknown';

export type IntentMode = 'do' | 'refrain' | 'attempt' | 'plan' | 'wish';

export type ActionStatus = 'completed' | 'attempted' | 'failed' | 'refused' | 'not_done';

export type KnowledgeEntry = {
  factId: string;
  mode: EpistemicMode;
  /** Where the knowledge came from; presentation-only, never authoritative. */
  source?: string;
};

export type CharacterState = {
  id: string;
  name: string;
  aliases: readonly string[];
  presence: Presence;
  locationId?: string;
  knowledge: readonly KnowledgeEntry[];
};

export type SceneAction = {
  intentId: string;
  actor: 'player' | 'npc';
  mode: IntentMode;
  status: ActionStatus;
  summary: string;
  /**
   * A required `do` action must reach `completed`; an optional one may fail.
   * A `refrain` action must not reach `completed` or `attempted`.
   */
  required: boolean;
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

export type NarrativeState = {
  schemaVersion: 1;
  sceneId: string;
  turnId: string;
  revision: number;
  place: { id: string; label: string };
  time: { label: string };
  viewpoint: Viewpoint;
  cast: readonly CharacterState[];
  offstage: readonly CharacterState[];
  narrator: {
    /** Facts the narrator may state as settled. */
    mayState: readonly string[];
    /** Facts the narrator must not state, even if a character suspects them. */
    mustNotState: readonly string[];
  };
  actions: readonly SceneAction[];
  resources: readonly ResourceLine[];
  threads: readonly ThreadState[];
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
  presentNpcs: readonly { id: string; label: string }[];
  knownFacts?: readonly { id: string; label: string }[];
};

export type CharacterSeed = {
  id: string;
  name: string;
  aliases?: readonly string[];
  locationId?: string;
  knowledge?: readonly KnowledgeEntry[];
};

export type SceneIntent = {
  id: string;
  text: string;
  mode: IntentMode;
  /** Status already settled by the receipt; never inferred from prose. */
  status: ActionStatus;
  required?: boolean;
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
  intent: SceneIntent;
  /** Optional action records; when absent, the intent becomes the single player action. */
  actions?: readonly SceneAction[];
  characters: readonly CharacterSeed[];
  /** Explicit presence overrides; R1 presentNpcs wins for `present`. */
  presence?: Readonly<Record<string, Presence>>;
  resources?: readonly ResourceLine[];
  threads?: readonly ThreadState[];
  voice?: NarrativeState['voice'];
};

/** Read-only view of a scene-local knowledge/presence ledger. */
export type NarrativeStateSource = {
  knowledgeFor(npcId: string): readonly KnowledgeEntry[];
  presenceFor(npcId: string): Presence | undefined;
};

export type NarrativeTrace = {  present: readonly string[];
  mentionedAbsent: readonly string[];
  speaking: readonly { npcId: string; mode: 'truth' | 'lie' | 'mistake' | 'rumor' }[];
  knowledgeUsed: readonly { npcId: string; factId: string; mode: EpistemicMode }[];
  playerAction: { intentId: string; status: ActionStatus; evidence?: string };
  resources: readonly { id: string; before: number; delta: number; after: number }[];
  threads: readonly string[];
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
    | 'CAST_EXTRA'
    | 'SPEAKER_NOT_PRESENT'
    | 'KNOWLEDGE_VIOLATION'
    | 'UNVERIFIED_KNOWLEDGE'
    | 'ACTION_INVERSION'
    | 'ACTION_EVIDENCE_MISSING'
    | 'RESOURCE_MISMATCH'
    | 'THREAD_UNKNOWN'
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

export type SceneResult = {
  status: 'accepted' | 'repaired' | 'rejected';
  state: NarrativeState;
  prompt: string;
  prose: string;
  trace: NarrativeTrace | null;
  violations: readonly Violation[];
  /** Number of provider calls, including repair. */
  providerCalls: number;
  outputTokens: number | null;
};
