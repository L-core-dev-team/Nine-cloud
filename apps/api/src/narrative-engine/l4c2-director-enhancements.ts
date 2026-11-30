/**
 * L4c.2 compatibility surface.
 *
 * The original L4c.2 file hard-coded `candidates[0]`, invented sensory facts,
 * mixed stylistic bans into a perspective audit, and used an `interactionCount`
 * field that never affected recall. L4c.3 keeps the public names only as thin
 * adapters over the corrected candidate modules; new code should import
 * `l4c3-literary-system.ts` and `l4c3-audit.ts` directly.
 *
 * @deprecated Use the L4c.3 modules. These wrappers remain for old fixtures.
 */

import type { MemorySignalKind } from './types.js';
import {
  auditNarrativeSurface,
  type LiteraryAuditResult,
} from './l4c3-audit.js';
import {
  compileSceneIntent as compileL4c3SceneIntent,
  evolveMemoryHierarchy as evolveL4c3Memory,
  type BeatKind,
  type CompiledSceneIntent,
  type EnhancedMemorySignal as L4c3EnhancedMemorySignal,
  type SceneCompilerInput as L4c3SceneCompilerInput,
} from './l4c3-literary-system.js';

export type { BeatKind, CompiledSceneIntent };

export type SceneCompilerInput = {
  sceneId: string;
  worldMinute: number;
  /** @deprecated Raw player text is intentionally ignored; use settled actions. */
  playerActionSummary?: string;
  presentNpcIds: readonly string[];
  recentBeats: readonly BeatKind[];
  criticalEventsPending: readonly string[];
  dominantEmotionPrior?: string;
};

/** Compatibility adapter; no raw player text enters the compiled directive. */
export function compileSceneIntent(input: SceneCompilerInput): CompiledSceneIntent {
  const mapped: L4c3SceneCompilerInput = {
    sceneId: input.sceneId,
    worldMinute: input.worldMinute,
    placeId: 'legacy-place',
    presentNpcIds: input.presentNpcIds,
    recentBeats: input.recentBeats,
    playerActions: [{ intentId: 'legacy-intent', mode: 'do', status: 'completed' }],
    pendingEvents: input.criticalEventsPending.map((id, index) => ({
      id,
      // The legacy API only supplies opaque strings. Treat them as critical
      // opportunities, never as proof of a specific event type.
      kind: 'conflict',
      stakes: index === 0 ? 'high' : 'mid',
    })),
    environmentAnchors: [],
  };
  return compileL4c3SceneIntent(mapped);
}

export type PerspectiveViolationKind =
  | 'leak_world_truth'
  | 'infringe_player_autonomy'
  | 'ghost_npc_action'
  | 'forbidden_stylistic_cliche';

export type PerspectiveViolation = {
  kind: PerspectiveViolationKind;
  matchedText: string;
  explanation: string;
  suggestedFix: string;
  severity: 'soft';
};

export type PerspectiveAuditContext = {
  secretWorldTruths: readonly { topic: string; leakKeywords: readonly string[] }[];
  deadNpcNames: readonly string[];
  playerReferenceNames?: readonly string[];
  settledRuleForced?: boolean;
};

export type PerspectiveAuditResult = {
  passed: boolean;
  violations: readonly PerspectiveViolation[];
  /** This adapter never hard-blocks prose. */
  hardBlocked: false;
};

export function auditNarrativePerspectiveAndAutonomy(
  prose: string,
  context: PerspectiveAuditContext,
): PerspectiveAuditResult {
  return legacyAudit(prose, context);
}

function legacyAudit(prose: string, context: PerspectiveAuditContext): PerspectiveAuditResult {
  const result: LiteraryAuditResult = auditNarrativeSurface({
    prose,
    secrets: context.secretWorldTruths.map((secret, index) => ({
      id: `legacy-secret-${index}`,
      topic: secret.topic,
      leakKeywords: secret.leakKeywords,
    })),
    entities: context.deadNpcNames.map((name, index) => ({
      id: `legacy-dead-${index}`,
      name,
      lifecycle: 'dead',
    })),
    ...(context.playerReferenceNames ? { playerReferenceNames: context.playerReferenceNames } : {}),
    ...(context.settledRuleForced ? { settledRuleForced: true } : {}),
  });
  const violations: PerspectiveViolation[] = result.findings.map(finding => ({
    kind: finding.kind === 'secret_review'
      ? 'leak_world_truth'
      : finding.kind === 'autonomy_review'
        ? 'infringe_player_autonomy'
        : finding.kind === 'dead_action_review'
          ? 'ghost_npc_action'
          : 'forbidden_stylistic_cliche',
    matchedText: finding.evidence,
    explanation: finding.explanation,
    suggestedFix: finding.suggestedFix,
    severity: 'soft',
  }));
  return { passed: violations.length === 0, violations, hardBlocked: false };
}

export type MemoryTier = 'active' | 'skeletal' | 'echo' | 'dormant';

/** @deprecated `interactionCount` is mapped to current relevance, not treated as causality. */
export type EnhancedMemorySignal = {
  id: string;
  label: string;
  kind: string;
  importance: number;
  elapsedScenes: number;
  interactionCount: number;
  tier: MemoryTier;
  symbolicToken?: string;
};

export function evolveMemoryHierarchy(
  signals: readonly EnhancedMemorySignal[],
): readonly EnhancedMemorySignal[] {
  const mapped: L4c3EnhancedMemorySignal[] = signals.map(signal => ({
    id: signal.id,
    label: signal.label,
    kind: normalizeKind(signal.kind),
    importance: signal.importance,
    elapsedScenes: signal.elapsedScenes,
    ...(signal.symbolicToken ? { symbolicToken: signal.symbolicToken } : {}),
    currentRelevance: Math.min(2, Math.max(0, signal.interactionCount)),
    tier: signal.tier,
  }));
  const evolved = evolveL4c3Memory(mapped);
  return evolved.map((signal, index) => ({
    id: signal.id,
    label: signal.label,
    kind: signals[index]?.kind ?? signal.kind,
    importance: signal.importance,
    elapsedScenes: signal.elapsedScenes,
    interactionCount: signals[index]?.interactionCount ?? 0,
    tier: signal.tier,
    ...(signal.symbolicToken ? { symbolicToken: signal.symbolicToken } : {}),
  }));
}

function normalizeKind(kind: string): MemorySignalKind {
  const allowed: readonly MemorySignalKind[] = [
    'event', 'relationship', 'promise', 'debt', 'foreshadow', 'place', 'voice', 'fact',
  ];
  return (allowed as readonly string[]).includes(kind) ? kind as MemorySignalKind : 'event';
}
