/**
 * L4d experiment contract.
 *
 * This module is deliberately pure: it validates a task set, builds the exact
 * product-baseline RoleInput for arm A, and states the engine switches for
 * B/C/D1/D2. It performs no provider call and writes no file.
 */
import { createHash } from 'node:crypto';
import type { TurnReceipt } from '@jiuxiao/contracts';
import type { RoleAdapter } from '@jiuxiao/domain/narrative-scheduler';
import { projectNarrativeState } from '../project.js';
import type {
  NarrativeState,
  NarrativeTrace,
  SceneAction,
  SceneInput,
  WorldViewLike,
} from '../types.js';

export const L4D_TASKSET_SCHEMA = 'jx-narrative-l4d-taskset-v1';
export const L4D_ARMS = ['A', 'B', 'C', 'D1', 'D2'] as const;
export type L4dArm = (typeof L4D_ARMS)[number];
export const L4D_FORMAL_ARMS: readonly L4dArm[] = ['A', 'B', 'C'];
export const L4D_STRATA = [
  'daily',
  'social',
  'investigation',
  'crisis',
  'victory',
  'quiet',
  'memory-letter',
  'spectacle',
] as const;
export type L4dStratum = (typeof L4D_STRATA)[number];

export const L4D_MIN_TASKS = 24;
export const L4D_MIN_PER_STRATUM = 3;
export const L4D_PILOT_TASKS = 3;

export type L4dIndependence = {
  preparedBy: string;
  preparedWithout: readonly string[];
  noAccessToImplementation: boolean;
  noAccessToPriorHoldout: boolean;
};

export type L4dProductContext = {
  npcMemories?: readonly {
    npcId: string;
    observations: readonly { summary: string; accessibility: number }[];
  }[];
  playerConditionLines?: readonly string[];
  npcUtterances?: readonly { npcId: string; line: string }[];
};

export type L4dTask = {
  taskId: string;
  stratum: L4dStratum;
  /** Product event vocabulary already emitted by the settled rules. */
  eventType: string;
  world: WorldViewLike;
  scene: SceneInput;
  /** Optional product-only authorized context. Never arm-specific prose. */
  productContext?: L4dProductContext;
  notes?: string;
};

export type L4dTaskSet = {
  schemaVersion: typeof L4D_TASKSET_SCHEMA;
  status: 'DRAFT' | 'FROZEN' | 'MOCK_ONLY';
  disclosure: 'PRIVATE' | 'PUBLIC';
  adoptionEligible: boolean;
  independence: L4dIndependence;
  tasks: readonly L4dTask[];
};

export type L4dTaskSetMode = 'formal' | 'pilot' | 'mock';

export type L4dArmConfig = {
  arm: L4dArm;
  useEngine: boolean;
  director: boolean;
  memoryRecall: { budget: number } | null;
  literaryAudit: boolean;
  strictSemantic: boolean;
  strictActionDirection: boolean;
  strictActionCues: boolean;
  runtimeSemanticAuditor: boolean;
};

export type BaselineRoleInput = Parameters<RoleAdapter>[0];

export function sha256(value: string): string {
  return createHash('sha256').update(value).digest('hex');
}

function uuidFromHash(hash: string): string {
  const hex = hash.padEnd(32, '0').slice(0, 32).split('');
  hex[12] = '4';
  hex[16] = '8';
  const text = hex.join('');
  return `${text.slice(0, 8)}-${text.slice(8, 12)}-${text.slice(12, 16)}-${text.slice(16, 20)}-${text.slice(20, 32)}`;
}

export function buildArmConfig(arm: L4dArm): L4dArmConfig {
  const base = {
    useEngine: true,
    strictSemantic: true,
    strictActionDirection: true,
    strictActionCues: true,
    runtimeSemanticAuditor: true,
  } as const;
  if (arm === 'A') {
    return {
      arm,
      useEngine: false,
      director: false,
      memoryRecall: null,
      literaryAudit: false,
      strictSemantic: false,
      strictActionDirection: false,
      strictActionCues: false,
      runtimeSemanticAuditor: false,
    };
  }
  if (arm === 'B') {
    return { arm, ...base, director: false, memoryRecall: null, literaryAudit: false };
  }
  if (arm === 'C') {
    return { arm, ...base, director: true, memoryRecall: { budget: 24 }, literaryAudit: true };
  }
  if (arm === 'D1') {
    return { arm, ...base, director: true, memoryRecall: null, literaryAudit: false };
  }
  return { arm, ...base, director: false, memoryRecall: { budget: 24 }, literaryAudit: false };
}

/** Build the product's actual `story` RoleInput from neutral, already-settled state. */
export function buildBaselineRoleInput(task: L4dTask, maxOutputTokens: number): BaselineRoleInput {
  const state = projectNarrativeState(task.world, task.scene);
  const currentRevision = task.world.revision;
  const beforeRevision = Math.max(0, currentRevision - 1);
  const actions = state.actions.map(action => ({
    intentId: action.intentId,
    actor: action.actor,
    mode: action.mode,
    status: action.status,
    summary: action.summary,
  }));
  const facts = [...new Set([...state.narrator.mayState, ...actions.map(action => action.summary)])];
  const eventHash = sha256(`${task.taskId}|${task.scene.sceneId}|${currentRevision}`);
  const saveHash = sha256(task.taskId);
  const eventId = uuidFromHash(eventHash);
  const receipt: TurnReceipt = {
    idempotencyKey: uuidFromHash(sha256(`${eventHash}|idempotency`)),
    saveId: `save_${saveHash.slice(0, 12)}`,
    requestFingerprint: `sha256:v1:${sha256(JSON.stringify({ taskId: task.taskId, scene: task.scene.sceneId, revision: currentRevision }))}`,
    branchId: 'root',
    rulesVersion: 'l4d-task-v1',
    clockMinute: task.world.gameMinute ?? 0,
    rng: { seed: `sha256:v1:${sha256(`${task.taskId}|rng`).slice(0, 32)}`, draws: 1 },
    decision: {
      status: 'accepted',
      outcome: 'success',
      events: [{
        id: eventId,
        saveId: `save_${saveHash.slice(0, 12)}`,
        branchId: 'root',
        type: task.eventType,
        beforeRevision,
        afterRevision: currentRevision,
        occurredAt: '2026-01-01T00:00:00.000Z',
        source: 'RULES',
        ruleVersion: 'l4d-task-v1',
        payload: { facts, actions },
      }],
      nextRevision: currentRevision,
    },
    resultingRevision: currentRevision,
  };
  const npcMemories = task.productContext?.npcMemories?.map(row => ({
    npcId: row.npcId,
    observations: row.observations.map(observation => ({ ...observation })),
  })) ?? state.cast.map(character => ({
    npcId: character.id,
    observations: character.knowledge.map(entry => ({
      summary: entry.promptHint ?? `${entry.factId}=${entry.mode}`,
      accessibility: entry.visibility === 'hidden' ? 0 : 1,
    })),
  }));
  const input: BaselineRoleInput = {
    role: 'story',
    receipt,
    candidates: { director: task.scene.task ?? '' },
    context: {
      npcMemories,
      playerConditionLines: [...(task.productContext?.playerConditionLines ?? [])],
      npcUtterances: (task.productContext?.npcUtterances ?? []).map(row => ({ npcId: row.npcId, line: row.line })),
    },
    maxOutputTokens,
  };
  return input;
}

/**
 * A weak baseline guard: every settled narration fact and player action summary
 * must appear in the actual product input. Otherwise arm A is not the product.
 */
export function baselineCoverage(task: L4dTask, maxOutputTokens: number): { ok: boolean; missing: string[] } {
  const state = projectNarrativeState(task.world, task.scene);
  const text = JSON.stringify(buildBaselineRoleInput(task, maxOutputTokens));
  const required = [
    ...state.narrator.mayState,
    ...state.actions.map(action => action.summary),
  ].filter(value => value.trim().length >= 2);
  return {
    ok: required.every(value => text.includes(value)),
    missing: required.filter(value => !text.includes(value)),
  };
}

/** A settled trace for evaluation; it never reads a model's self-reported trace. */
export function authoritativeTrace(state: NarrativeState): NarrativeTrace {
  const player = state.actions.find(action => action.actor === 'player');
  if (!player) throw new Error('L4D_AUTHORITATIVE_TRACE: player action missing');
  return {
    present: state.cast.map(character => character.id),
    mentionedAbsent: [],
    speaking: [],
    knowledgeUsed: [],
    playerAction: { intentId: player.intentId, status: player.status },
    resources: state.resources.map(line => ({
      id: line.id,
      before: line.before,
      delta: line.delta,
      after: line.after,
    })),
    threads: state.threads.map(thread => thread.id),
  };
}

export function playerActionOf(state: NarrativeState): SceneAction {
  const player = state.actions.find(action => action.actor === 'player');
  if (!player) throw new Error('L4D_PLAYER_ACTION_MISSING');
  return player;
}

export function validateTaskSet(input: unknown, mode: L4dTaskSetMode): string[] {
  const errors: string[] = [];
  if (!input || typeof input !== 'object') return ['TASKSET_NOT_OBJECT'];
  const taskset = input as Partial<L4dTaskSet>;
  if (taskset.schemaVersion !== L4D_TASKSET_SCHEMA) errors.push('SCHEMA_VERSION');
  if (taskset.status !== 'FROZEN' && taskset.status !== 'MOCK_ONLY') errors.push('STATUS_NOT_FROZEN');
  if (taskset.disclosure !== 'PRIVATE' && taskset.disclosure !== 'PUBLIC') errors.push('DISCLOSURE');
  if (typeof taskset.adoptionEligible !== 'boolean') errors.push('ADOPTION_ELIGIBLE');
  if (!taskset.independence || typeof taskset.independence !== 'object') errors.push('INDEPENDENCE_MISSING');
  else {
    if (!taskset.independence.preparedBy?.trim()) errors.push('INDEPENDENCE_PREPARED_BY');
    if (!Array.isArray(taskset.independence.preparedWithout) || taskset.independence.preparedWithout.length === 0) errors.push('INDEPENDENCE_PREPARED_WITHOUT');
    if (taskset.independence.noAccessToImplementation !== true) errors.push('INDEPENDENCE_IMPLEMENTATION_ACCESS');
    if (taskset.independence.noAccessToPriorHoldout !== true) errors.push('INDEPENDENCE_PRIOR_HOLDOUT_ACCESS');
  }
  if (!Array.isArray(taskset.tasks)) return [...errors, 'TASKS_MISSING'];
  if (mode === 'formal') {
    if (taskset.status !== 'FROZEN') errors.push('FORMAL_NOT_FROZEN');
    if (taskset.disclosure !== 'PRIVATE') errors.push('FORMAL_NOT_PRIVATE');
    if (taskset.adoptionEligible !== true) errors.push('FORMAL_NOT_ADOPTION_ELIGIBLE');
    if (taskset.tasks.length < L4D_MIN_TASKS) errors.push(`TASK_COUNT_LT_${L4D_MIN_TASKS}`);
  } else if (mode === 'pilot') {
    if (taskset.status !== 'FROZEN') errors.push('PILOT_NOT_FROZEN');
    if (taskset.disclosure !== 'PRIVATE') errors.push('PILOT_NOT_PRIVATE');
    if (taskset.adoptionEligible !== false) errors.push('PILOT_MUST_NOT_BE_ADOPTION_ELIGIBLE');
    if (taskset.tasks.length !== L4D_PILOT_TASKS) errors.push(`PILOT_TASK_COUNT_NE_${L4D_PILOT_TASKS}`);
  } else if (taskset.status !== 'MOCK_ONLY' && taskset.status !== 'FROZEN') {
    errors.push('MOCK_STATUS');
  }
  const ids = new Set<string>();
  const strata = new Map<string, number>();
  for (const [index, task] of taskset.tasks.entries()) {
    const at = `task[${index}]`;
    if (!task || typeof task !== 'object') { errors.push(`${at}.notObject`); continue; }
    if (typeof task.taskId !== 'string' || !/^[a-z0-9][a-z0-9-]{2,63}$/.test(task.taskId)) errors.push(`${at}.taskId`);
    else if (ids.has(task.taskId)) errors.push(`${at}.duplicateId`);
    else ids.add(task.taskId);
    if (!L4D_STRATA.includes(task.stratum)) errors.push(`${at}.stratum`);
    else strata.set(task.stratum, (strata.get(task.stratum) ?? 0) + 1);
    if (typeof task.eventType !== 'string' || !task.eventType.trim()) errors.push(`${at}.eventType`);
    if (!task.scene || typeof task.scene !== 'object') errors.push(`${at}.scene`);
    if (!task.world || typeof task.world !== 'object') errors.push(`${at}.world`);
    if (task.scene && task.world) {
      try {
        projectNarrativeState(task.world, task.scene);
      } catch (error) {
        errors.push(`${at}.state:${error instanceof Error ? error.message : 'INVALID'}`);
      }
      if ((task.scene.task ?? '').trim().length < 12) errors.push(`${at}.literaryTask`);
      if ((task.scene.narratorMayState ?? []).length === 0 && (task.scene.actions ?? []).length === 0) errors.push(`${at}.emptySettlement`);
    }
  }
  if (mode === 'formal') {
    for (const stratum of L4D_STRATA) {
      if ((strata.get(stratum) ?? 0) < L4D_MIN_PER_STRATUM) errors.push(`STRATUM_LT_${L4D_MIN_PER_STRATUM}:${stratum}`);
    }
  }
  return errors;
}
