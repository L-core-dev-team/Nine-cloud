/**
 * Independent semantic auditor transport.
 *
 * It receives only the redacted narrator projection and the prose. It never
 * receives the generation trace, the arm name, the model identity, or the task
 * notes. The caller owns a separate logical recorder and cost ledger. Credential
 * separation is declared explicitly by the frozen auditor configuration; a
 * same-family auditor may share the provider key but must not claim otherwise.
 */
import { createProviderTransport, type ProviderConfig } from '@jiuxiao/domain/provider-narrative';
import type { SemanticAuditor, SemanticClaim } from '../semantic.js';
import type { NarrativePromptState } from '../types.js';
import type { CallRecorder } from './l4d-recording.js';
import type { L4dProviderBudget } from './l4d-recording.js';

export type L4dAuditorConfig = ProviderConfig & {
  modelVersion: string;
  maxOutputTokens: number;
  provider?: string;
  budget?: Omit<L4dProviderBudget, 'spentCny' | 'sentCalls'>;
  /** Audit role selects a distinct journal phase and recorder role. */
  auditRole?: 'runtime' | 'evaluation' | 'admission' | 'validation';
};

export type L4dAuditor = {
  auditor: SemanticAuditor;
  config: L4dAuditorConfig;
};

const CLAIM_KINDS = new Set(['payment', 'receipt', 'presence', 'action', 'speech', 'knowledge', 'relation', 'forbidden', 'resource']);
const FRAMES = new Set(['narration', 'dialogue', 'memory', 'dream', 'letter', 'rumor', 'illusion', 'guess']);
const STATUSES = new Set(['present', 'absent', 'performed', 'mentioned']);
const MODES = new Set(['knows', 'believes', 'suspects', 'does_not_know', 'unknown']);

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
    return parseClaims(output.text);
  };
}

export function buildAuditorPrompt(state: NarrativePromptState, prose: string): string {
  const allowed = {
    sceneId: state.sceneId,
    place: state.place,
    time: state.time,
    viewpoint: state.viewpoint,
    cast: state.cast.map(character => ({
      id: character.id,
      name: character.name,
      aliases: character.aliases,
      presence: character.presence,
      knowledge: character.knowledge.map(entry => ({ factId: entry.factId, mode: entry.mode, hint: entry.hint ?? null })),
    })),
    offstage: state.offstage.map(character => ({ id: character.id, name: character.name, aliases: character.aliases, presence: character.presence })),
    unknown: state.unknown.map(character => ({ id: character.id, name: character.name, aliases: character.aliases, presence: character.presence })),
    narrator: state.narrator,
    actions: state.actions,
    resources: state.resources,
    threads: state.threads,
  };
  return [
    '你是独立语义审计器，只做“正文实际断言了什么”的抽取，不评价文笔，不补写正文。',
    '你看不到生成模型的 trace，也不得猜测它。你只根据下方权威投影和正文判断。',
    '输出一个 JSON 对象：{"claims":[...]}。每个 claim 必须含 kind、evidence；evidence 必须是正文中的连续原句。',
    'kind 只能是 payment/receipt/presence/action/speech/knowledge/relation/forbidden/resource。',
    'frame 只能是 narration/dialogue/memory/dream/letter/rumor/illusion/guess；旁白断言用 narration。',
    '合法的谎言、传闻、梦境、回忆、书信、借代、隐喻、不可靠叙述不要标成旁白事实；用 frame 标明。',
    '如果正文没有可判定的断言，输出 {"claims":[]}。不要输出解释、Markdown 或代码围栏。',
    '',
    '【权威投影】',
    JSON.stringify(allowed, null, 2),
    '',
    '【正文】',
    prose,
  ].join('\n');
}

export function parseClaims(text: string): SemanticClaim[] {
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
  return claims.map((raw, index) => normalizeClaim(raw, index));
}

function normalizeClaim(raw: unknown, index: number): SemanticClaim {
  if (!raw || typeof raw !== 'object') throw new Error(`L4D_AUDITOR_INVALID:CLAIM_${index}`);
  const value = raw as Record<string, unknown>;
  if (typeof value.kind !== 'string' || !CLAIM_KINDS.has(value.kind)) throw new Error(`L4D_AUDITOR_INVALID:KIND_${index}`);
  if (typeof value.evidence !== 'string' || !value.evidence.trim()) throw new Error(`L4D_AUDITOR_INVALID:EVIDENCE_${index}`);
  const claim: SemanticClaim = { kind: value.kind as SemanticClaim['kind'], evidence: value.evidence };
  if (typeof value.subjectId === 'string') claim.subjectId = value.subjectId;
  if (typeof value.objectId === 'string') claim.objectId = value.objectId;
  if (value.direction === 'give' || value.direction === 'receive') claim.direction = value.direction;
  if (typeof value.status === 'string' && STATUSES.has(value.status)) claim.status = value.status as NonNullable<SemanticClaim['status']>;
  if (typeof value.factId === 'string') claim.factId = value.factId;
  if (typeof value.mode === 'string' && MODES.has(value.mode)) claim.mode = value.mode as NonNullable<SemanticClaim['mode']>;
  if (typeof value.relation === 'string') claim.relation = value.relation;
  if (typeof value.resourceId === 'string') claim.resourceId = value.resourceId;
  if (typeof value.before === 'number') claim.before = value.before;
  if (typeof value.delta === 'number') claim.delta = value.delta;
  if (typeof value.after === 'number') claim.after = value.after;
  if (typeof value.frame === 'string' && FRAMES.has(value.frame)) claim.frame = value.frame as NonNullable<SemanticClaim['frame']>;
  if (typeof value.speakerId === 'string') claim.speakerId = value.speakerId;
  if (value.volition === 'voluntary' || value.volition === 'rule_forced') claim.volition = value.volition;
  return claim;
}
