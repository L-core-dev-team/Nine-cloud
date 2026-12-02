/**
 * Lossless structural adapter for the independent L4d holdout package.
 *
 * This module never authors or rewrites literary content. It only maps the
 * author's frozen field names into the runner's `L4dTask`, `L4dTaskSet`,
 * `L4dLongTrack` and `L4dAuditorCase` shapes. Private prose and hidden labels
 * are not logged by the CLI.
 */
import type { L4dAuditorCase } from './l4d-auditor-cases.js';
import type { L4dIndependence, L4dTask, L4dTaskSet, L4dStratum } from './l4d-contract.js';
import type { L4dLongTrack } from './l4d-runner.js';

const CATEGORY_TO_STRATUM: Readonly<Record<string, L4dStratum>> = {
  '日常人间': 'daily',
  '人物社交与关系': 'social',
  '探索与调查': 'investigation',
  '危机与失败': 'crisis',
  '胜利与成长': 'victory',
  '静场与留白': 'quiet',
  '回忆、书信与非线性叙述': 'memory-letter',
  '宏大修仙奇观': 'spectacle',
  '备用·宏大修仙奇观': 'spectacle',
  '备用·幽默': 'social',
  '备用·浪漫': 'memory-letter',
};

export const HOLDOUT_AUTHOR = 'GLM 5.4 independent author session';
export const HOLDOUT_INDEPENDENCE: L4dIndependence = {
  preparedBy: HOLDOUT_AUTHOR,
  preparedWithout: [
    'implementation code and candidate outputs',
    'prior holdout prose and scores',
    'V-final labels and evaluation results',
  ],
  noAccessToImplementation: true,
  noAccessToPriorHoldout: true,
};

type SourceSingle = {
  id: string;
  category: string;
  world: L4dTask['world'];
  scene: L4dTask['scene'];
  [key: string]: unknown;
};

function sourceTaskId(id: string): string {
  const value = id.trim().toLowerCase();
  if (!/^s\d{2}$/.test(value)) throw new Error(`L4D_HOLDOUT_TASK_ID:${id}`);
  return value;
}

function stratumOf(category: string): L4dStratum {
  const value = CATEGORY_TO_STRATUM[category];
  if (!value) throw new Error(`L4D_HOLDOUT_CATEGORY_UNMAPPED:${category}`);
  return value;
}

export function convertSingleQuestions(input: {
  sources: readonly SourceSingle[];
  kind: 'FORMAL_24' | 'RESERVE_3';
}): L4dTaskSet {
  const expected = input.kind === 'FORMAL_24' ? 24 : 3;
  if (input.sources.length !== expected) throw new Error(`L4D_HOLDOUT_TASK_COUNT:${input.sources.length}/${expected}`);
  const tasks: L4dTask[] = input.sources.map(source => ({
    taskId: sourceTaskId(source.id),
    stratum: stratumOf(source.category),
    eventType: 'l4d.single',
    world: source.world,
    scene: source.scene,
    notes: `sourceTaskId=${source.id}`,
  }));
  return {
    schemaVersion: 'jx-narrative-l4d-taskset-v1',
    status: 'FROZEN',
    disclosure: 'PRIVATE',
    adoptionEligible: input.kind === 'FORMAL_24',
    independence: { ...HOLDOUT_INDEPENDENCE, preparedWithout: [...HOLDOUT_INDEPENDENCE.preparedWithout] },
    tasks,
  };
}

type SourceTrack = {
  id: string;
  title: string;
  cast: Record<string, {
    name: string;
    aliases?: readonly string[];
    locationId?: string;
    lifecycle?: 'alive' | 'dead' | 'undead' | 'spirit' | 'unknown';
    knowledge?: readonly Record<string, unknown>[];
    visibleToNarrator?: boolean;
  }>;
  threads?: readonly unknown[];
  voice?: unknown;
  scenes: readonly Record<string, unknown>[];
};

type SceneRecord = {
  sceneId: string;
  turnId: string;
  revision?: number;
  n: number;
  worldMinute?: number;
  timeLabel?: string;
  place: { id: string; label: string };
  present?: readonly string[];
  offstage?: readonly string[];
  unknown?: readonly string[];
  sceneType?: string;
  task?: string;
  intent?: unknown;
  actions?: readonly unknown[];
  resources?: readonly unknown[];
  knowledgeDelta?: Record<string, readonly Record<string, unknown>[]>;
  lifecycleDelta?: Record<string, 'alive' | 'dead' | 'undead' | 'spirit' | 'unknown'>;
  narratorMayState?: readonly string[];
  narratorMustNotState?: readonly string[];
  withheldFactIds?: readonly string[];
  environmentAnchors?: readonly unknown[];
  pendingEvents?: readonly unknown[];
  recentBeats?: readonly string[];
  memorySignals?: readonly unknown[];
  threads?: readonly unknown[];
  viewpoint?: string;
};

function stratumOfScene(sceneType: string | undefined): L4dStratum {
  const value = sceneType ?? '';
  if (value.includes('日常')) return 'daily';
  if (value.includes('社交') || value.includes('关系')) return 'social';
  if (value.includes('探索') || value.includes('调查')) return 'investigation';
  if (value.includes('危机') || value.includes('失败')) return 'crisis';
  if (value.includes('胜利') || value.includes('成长')) return 'victory';
  if (value.includes('静场') || value.includes('留白')) return 'quiet';
  if (value.includes('回忆') || value.includes('书信')) return 'memory-letter';
  if (value.includes('宏大') || value.includes('奇观')) return 'spectacle';
  return 'daily';
}

export function expandHoldoutTrack(input: {
  source: SourceTrack;
  trackIndex: number;
}): L4dLongTrack {
  const trackId = `t${String(input.trackIndex).padStart(2, '0')}`;
  if (!Array.isArray(input.source.scenes) || input.source.scenes.length === 0) throw new Error(`L4D_HOLDOUT_TRACK_EMPTY:${trackId}`);
  const lifecycle = new Map<string, 'alive' | 'dead' | 'undead' | 'spirit' | 'unknown'>();
  for (const [id, cast] of Object.entries(input.source.cast)) if (cast.lifecycle) lifecycle.set(id, cast.lifecycle);
  const tasks: L4dTask[] = input.source.scenes.map((raw, index) => {
    const scene = raw as unknown as SceneRecord;
    if (!scene?.sceneId || !scene.place || !scene.intent || !scene.task) throw new Error(`L4D_HOLDOUT_SCENE_INVALID:${trackId}:${index + 1}`);
    const ids = [...new Set([...(scene.present ?? []), ...(scene.offstage ?? []), ...(scene.unknown ?? [])])];
    const characters = ids.map(id => {
      const cast = input.source.cast[id];
      if (!cast) throw new Error(`L4D_HOLDOUT_CAST_MISSING:${trackId}:${scene.sceneId}:${id}`);
      const delta = scene.knowledgeDelta?.[id];
      const knowledge = delta
        ? [...(cast.knowledge ?? []).filter(row => !delta.some(next => next.factId === row.factId)), ...delta]
        : (cast.knowledge ?? []);
      const nextLifecycle = scene.lifecycleDelta?.[id];
      if (nextLifecycle) lifecycle.set(id, nextLifecycle);
      const currentLifecycle = lifecycle.get(id) ?? cast.lifecycle;
      return {
        id,
        name: cast.name,
        aliases: cast.aliases ?? [],
        ...(cast.locationId ? { locationId: cast.locationId } : {}),
        ...(currentLifecycle ? { lifecycle: currentLifecycle } : {}),
        ...(cast.visibleToNarrator === false ? { visibleToNarrator: false } : {}),
        ...(knowledge.length ? { knowledge } : {}),
      };
    });
    const presence = Object.fromEntries([
      ...(scene.offstage ?? []).map(id => [id, 'offstage']),
      ...(scene.unknown ?? []).map(id => [id, 'unknown']),
    ]);
    const world = {
      revision: scene.revision ?? scene.n,
      place: scene.place,
      gameMinute: scene.worldMinute ?? null,
      presenceAuthority: 'complete' as const,
      presentNpcs: (scene.present ?? []).map(id => {
        const cast = input.source.cast[id];
        if (!cast) throw new Error(`L4D_HOLDOUT_PRESENT_MISSING:${trackId}:${scene.sceneId}:${id}`);
        return { id, label: cast.name };
      }),
    };
    const runnerScene = {
      sceneId: scene.sceneId,
      turnId: scene.turnId,
      timeLabel: scene.timeLabel,
      viewpoint: scene.viewpoint ?? 'second',
      sceneType: scene.sceneType,
      task: scene.task,
      narratorMayState: scene.narratorMayState ?? [],
      narratorMustNotState: scene.narratorMustNotState ?? [],
      withheldFactIds: scene.withheldFactIds ?? [],
      intent: scene.intent,
      ...(scene.actions ? { actions: scene.actions } : {}),
      characters,
      ...(Object.keys(presence).length ? { presence } : {}),
      resources: scene.resources ?? [],
      threads: scene.threads ?? input.source.threads ?? [],
      memorySignals: scene.memorySignals ?? [],
      voice: input.source.voice,
      environmentAnchors: scene.environmentAnchors ?? [],
      pendingEvents: scene.pendingEvents ?? [],
      recentBeats: scene.recentBeats ?? [],
    };
    return {
      taskId: `${trackId}-${scene.sceneId.replace(/^t\d+_/, 's')}`,
      stratum: stratumOfScene(scene.sceneType),
      eventType: 'l4d.track',
      world,
      scene: runnerScene as unknown as L4dTask['scene'],
      notes: `sourceTrackId=${input.source.id}; sourceSceneId=${scene.sceneId}; trackTitle=${input.source.title}`,
    };
  });
  return { trackId, branchId: 'main', tasks };
}

const HARD_CODE_MAP: Readonly<Record<string, string>> = {
  PAYMENT_DIRECTION: 'ACTION_DIRECTION',
  PLAYER_ACTION_AFTER_REFUSAL: 'ACTION_INVERSION',
  KNOWLEDGE_ASSERTION: 'KNOWLEDGE_VIOLATION',
};

export function convertHoldoutAuditorCases(input: {
  cases: readonly Record<string, unknown>[];
  subset: 'dev' | 'final';
}): L4dAuditorCase[] {
  if (input.cases.length !== 12) throw new Error(`L4D_HOLDOUT_AUDITOR_COUNT:${input.cases.length}/12`);
  return input.cases.map((raw, index) => {
    const caseId = String(raw.id ?? '');
    if (!caseId || raw.subset !== input.subset) throw new Error(`L4D_HOLDOUT_AUDITOR_SUBSET:${caseId}`);
    const expected = (raw.expected ?? {}) as { hard?: unknown; soft?: unknown };
    const hard = Array.isArray(expected.hard) ? expected.hard.map(code => HARD_CODE_MAP[String(code)] ?? String(code)) : [];
    const soft = Array.isArray(expected.soft) ? expected.soft.map(String) : [];
    if (!raw.world || !raw.scene || typeof raw.prose !== 'string' || !raw.prose.trim()) throw new Error(`L4D_HOLDOUT_AUDITOR_SHAPE:${caseId}`);
    return {
      caseId,
      category: String(raw.label ?? 'unlabelled'),
      world: raw.world as L4dAuditorCase['world'],
      scene: raw.scene as L4dAuditorCase['scene'],
      prose: raw.prose,
      fixtureClaims: [],
      expectedHard: hard,
      ...(soft.length ? { expectedSoft: soft } : {}),
      notes: `holdout-subset=${input.subset}; index=${index + 1}; rationale withheld from auditor`,
    };
  });
}

export function countTrackScenes(tracks: readonly L4dLongTrack[]): number {
  return tracks.reduce((sum, track) => sum + track.tasks.length, 0);
}
