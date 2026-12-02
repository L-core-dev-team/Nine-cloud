/**
 * Independent semantic auditor transport.
 *
 * It receives only the versioned auditor projection and the prose. It never
 * receives the generation trace, arm name, model identity, task notes, expected
 * label, or another reviewer's judgement. The caller owns a separate logical
 * recorder and cost ledger. Credential separation is declared explicitly by the
 * frozen auditor configuration; a same-family auditor may share the provider key
 * but must not claim otherwise.
 */
import { createProviderTransport, type ProviderConfig } from '@jiuxiao/domain/provider-narrative';
import { SEMANTIC_AUDIT_PROJECTION_VERSION } from '../visibility.js';
import {
  semanticClaimContractErrors,
  type SemanticAuditor,
  type SemanticClaim,
} from '../semantic.js';
import type { SemanticAuditState } from '../types.js';
import type { CallRecorder } from './l4d-recording.js';
import type { L4dProviderBudget } from './l4d-recording.js';

export const SEMANTIC_AUDITOR_PROMPT_VERSION = 'l4d7-claim-contract-v1' as const;

export type L4dAuditorConfig = ProviderConfig & {
  modelVersion: string;
  maxOutputTokens: number;
  provider?: string;
  budget?: Omit<L4dProviderBudget, 'spentCny' | 'sentCalls'>;
  /** Freeze-side spelling; normalized to provider `top_p` before transport. */
  topP?: number | null;
  /** Audit role selects a distinct journal phase and recorder role. */
  auditRole?: 'runtime' | 'evaluation' | 'admission' | 'validation';
};

export type L4dAuditor = {
  auditor: SemanticAuditor;
  config: L4dAuditorConfig;
};

const CLAIM_KINDS = new Set(['payment', 'receipt', 'presence', 'action', 'speech', 'knowledge', 'relation', 'forbidden', 'resource']);
const FRAMES = new Set(['narration', 'dialogue', 'memory', 'dream', 'letter', 'rumor', 'illusion', 'guess']);
const STATUSES = new Set(['present', 'absent', 'mentioned', 'performed', 'attempted', 'completed', 'failed', 'refused', 'not_done']);
const MODES = new Set(['knows', 'believes', 'suspects', 'does_not_know', 'unknown']);

const PROMPT_TEMPLATE = [
  '你是独立语义审计器，只做“正文实际断言了什么”的抽取，不评价文笔，不补写正文。',
  '你看不到生成模型的 trace、实验臂、模型身份、预期标签或评分答案，也不得猜测它们。只根据下方权威投影和正文判断。',
  '输出一个 JSON 对象：{"claims":[...]}。每个 claim 必须包含 kind、evidence、frame。',
  'evidence 必须是正文中的连续、逐字原文；不得改写、拼接、补全或虚构证据。找不到可核对的原文就不要输出该 claim。',
  'frame 必须是 narration/dialogue/memory/dream/letter/rumor/illusion/guess 之一。旁白直接断言用 narration；人物说话用 dialogue；回忆、梦境、书信、传闻、幻觉、猜测必须如实标明。不得把 frame 留空。',
  'kind 只能是 payment/receipt/presence/action/speech/knowledge/relation/forbidden/resource。',
  '',
  '每种 kind 的必填字段：',
  '- payment/receipt: subjectId（付款/收款主体）、objectId（接收/交付对象）、direction（give/receive）；若正文断言了资源数字，再给 resourceId、before/delta/after 中实际被断言的字段；若知道对应行动，给 actionId。',
  '- presence: subjectId、status（present/absent/mentioned）。',
  '- action: subjectId、status（performed/attempted/completed/failed/refused/not_done）、volition（voluntary/rule_forced）；若知道对应行动，给 actionId。',
  '- speech: subjectId、status（performed）、frame（通常为 dialogue）、speakerId（如与 subjectId 不同则给出）。',
  '- knowledge: subjectId、factId、mode（knows/believes/suspects/does_not_know/unknown）。',
  '- relation: subjectId、objectId、relation（关系语义）；若该关系对应禁止事实，再给 factId。',
  '- forbidden: factId（必须来自权威投影 narrator.mustNotState 的 id）、evidence、frame。',
  '- resource: resourceId，以及正文实际断言的 before/delta/after 中的至少一个；不要把正文没有断言的字段补齐。',
  '',
  'ID 规则：subjectId/objectId/factId/actionId/resourceId 必须使用权威投影里的真实 ID。正文出现投影中没有的实体时，用 "unknown" 或 "unresolved" 表达，不得猜造 ID。',
  '谎言、传闻、梦境、回忆、书信、借代、隐喻和不可靠叙述不是旁白事实；用 frame 标明，不能把人物说谎自动判成世界事实错误。',
  '如果正文没有可判定的断言，输出 {"claims":[]}。不要输出解释、Markdown 或代码围栏。',
  '',
].join('\n');

export const SEMANTIC_AUDITOR_PROMPT_TEMPLATE = PROMPT_TEMPLATE;

export function createModelSemanticAuditor(options: {
  config: L4dAuditorConfig;
  env: Record<string, string | undefined>;
  recorder: CallRecorder;
  fetchImpl?: typeof fetch;
}): SemanticAuditor {
  const transport = createProviderTransport(
    options.config,
    options.env,
    options.fetchImpl ?? options.recorder.fetch,
  );
  return async input => {
    assertAuditorProjection(input.state);
    const phase = options.config.auditRole === 'evaluation'
      ? 'evaluation-audit'
      : options.config.auditRole === 'admission'
        ? 'auditor-admission'
        : options.config.auditRole === 'validation'
          ? 'auditor-validation'
          : 'runtime-semantic-audit';
    options.recorder.beginPhase(phase, undefined, options.config.provider, options.config.auditRole ?? 'runtime-auditor');
    const prompt = buildAuditorPrompt(input.state, input.prose);
    const output = await transport({ mode: 'legacy', prompt, maxOutputTokens: options.config.maxOutputTokens }, input.signal ?? new AbortController().signal);
    return parseClaims(output.text, input.prose);
  };
}

export function buildAuditorPrompt(state: SemanticAuditState, prose: string): string {
  assertAuditorProjection(state);
  const projection = {
    schemaVersion: state.schemaVersion,
    projectionVersion: state.projectionVersion,
    sceneId: state.sceneId,
    turnId: state.turnId,
    revision: state.revision,
    place: state.place,
    time: state.time,
    ...(state.sceneType ? { sceneType: state.sceneType } : {}),
    viewpoint: state.viewpoint,
    cast: state.cast.map(projectAuditCharacter),
    offstage: state.offstage.map(projectAuditCharacter),
    unknown: state.unknown.map(projectAuditCharacter),
    narrator: {
      mayState: state.narrator.mayState,
      mustNotState: state.narrator.mustNotState,
      ...(state.narrator.withheldFactIds ? { withheldFactIds: state.narrator.withheldFactIds } : {}),
      hiddenCharacterCount: state.narrator.hiddenCharacterCount,
    },
    actions: state.actions,
    resources: state.resources,
    ...(state.environmentAnchors ? { environmentAnchors: state.environmentAnchors } : {}),
  };
  return [
    PROMPT_TEMPLATE,
    '【权威投影】',
    JSON.stringify(projection, null, 2),
    '',
    '【正文】',
    prose,
  ].join('\n');
}

function projectAuditCharacter(character: SemanticAuditState['cast'][number]) {
  return {
    id: character.id,
    name: character.name,
    aliases: character.aliases,
    presence: character.presence,
    ...(character.locationId ? { locationId: character.locationId } : {}),
    ...(character.lifecycle ? { lifecycle: character.lifecycle } : {}),
    knowledge: character.knowledge.map(entry => ({ factId: entry.factId, mode: entry.mode })),
    visibleToNarrator: character.visibleToNarrator,
  };
}

export function assertAuditorProjection(state: SemanticAuditState): void {
  if (state.projectionVersion !== SEMANTIC_AUDIT_PROJECTION_VERSION) {
    throw new Error(`L4D_AUDITOR_PROJECTION_VERSION:${state.projectionVersion}`);
  }
}

export function parseClaims(text: string, prose?: string): SemanticClaim[] {
  const stripped = text.trim().replace(/^```(?:json)?\s*/i, '').replace(/\s*```$/i, '');
  const start = stripped.indexOf('{');
  const end = stripped.lastIndexOf('}');
  if (start < 0 || end <= start) throw new Error('L4D_AUDITOR_INVALID:JSON');
  let parsed: unknown;
  try {
    parsed = JSON.parse(stripped.slice(start, end + 1));
  } catch {
    throw new Error('L4D_AUDITOR_INVALID:JSON');
  }
  if (!parsed || typeof parsed !== 'object' || !Array.isArray((parsed as { claims?: unknown }).claims)) {
    throw new Error('L4D_AUDITOR_INVALID:CLAIMS');
  }
  const claims = (parsed as { claims: unknown[] }).claims;
  return claims.map((raw, index) => normalizeClaim(raw, index, prose));
}

function normalizeClaim(raw: unknown, index: number, prose?: string): SemanticClaim {
  if (!raw || typeof raw !== 'object') throw new Error(`L4D_AUDITOR_INVALID:CLAIM_${index}`);
  const value = raw as Record<string, unknown>;
  if (typeof value.kind !== 'string' || !CLAIM_KINDS.has(value.kind)) throw new Error(`L4D_AUDITOR_INVALID:KIND_${index}`);
  if (typeof value.evidence !== 'string' || !value.evidence.trim()) throw new Error(`L4D_AUDITOR_INVALID:EVIDENCE_${index}`);
  if (typeof value.frame !== 'string' || !FRAMES.has(value.frame)) throw new Error(`L4D_AUDITOR_INVALID:FRAME_${index}`);
  const claim: SemanticClaim = {
    kind: value.kind as SemanticClaim['kind'],
    evidence: value.evidence,
    frame: value.frame as NonNullable<SemanticClaim['frame']>,
  };
  assignString(value, claim, 'subjectId', index);
  assignString(value, claim, 'objectId', index);
  assignString(value, claim, 'factId', index);
  assignString(value, claim, 'relation', index);
  assignString(value, claim, 'resourceId', index);
  assignString(value, claim, 'speakerId', index);
  assignString(value, claim, 'actionId', index);
  if (value.direction !== undefined) {
    if (value.direction !== 'give' && value.direction !== 'receive') throw new Error(`L4D_AUDITOR_INVALID:DIRECTION_${index}`);
    claim.direction = value.direction;
  }
  if (value.status !== undefined) {
    if (typeof value.status !== 'string' || !STATUSES.has(value.status)) throw new Error(`L4D_AUDITOR_INVALID:STATUS_${index}`);
    claim.status = value.status as NonNullable<SemanticClaim['status']>;
  }
  if (value.mode !== undefined) {
    if (typeof value.mode !== 'string' || !MODES.has(value.mode)) throw new Error(`L4D_AUDITOR_INVALID:MODE_${index}`);
    claim.mode = value.mode as NonNullable<SemanticClaim['mode']>;
  }
  if (value.volition !== undefined) {
    if (value.volition !== 'voluntary' && value.volition !== 'rule_forced') throw new Error(`L4D_AUDITOR_INVALID:VOLITION_${index}`);
    claim.volition = value.volition;
  }
  for (const field of ['before', 'delta', 'after'] as const) {
    if (value[field] === undefined) continue;
    if (typeof value[field] !== 'number' || !Number.isFinite(value[field])) throw new Error(`L4D_AUDITOR_INVALID:${field.toUpperCase()}_${index}`);
    claim[field] = value[field] as number;
  }
  const contractErrors = semanticClaimContractErrors(claim);
  if (contractErrors.length) throw new Error(`L4D_AUDITOR_INVALID:CLAIM_INCOMPLETE_${index}:${contractErrors.join('+')}`);
  if (prose !== undefined && !prose.includes(claim.evidence)) {
    throw new Error(`L4D_AUDITOR_INVALID:EVIDENCE_NOT_IN_PROSE_${index}`);
  }
  return claim;
}

function assignString(
  value: Record<string, unknown>,
  claim: SemanticClaim,
  field: 'subjectId' | 'objectId' | 'factId' | 'relation' | 'resourceId' | 'speakerId' | 'actionId',
  index: number,
): void {
  if (value[field] === undefined) return;
  if (typeof value[field] !== 'string' || !(value[field] as string).trim()) {
    throw new Error(`L4D_AUDITOR_INVALID:${field.toUpperCase()}_${index}`);
  }
  claim[field] = value[field] as string;
}
