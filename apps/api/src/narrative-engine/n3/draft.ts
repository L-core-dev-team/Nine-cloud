import { Buffer } from 'node:buffer';
import type { DraftEnvelopeV1, NarrativeArtifact } from './types.js';
import { approvedLabel } from '../../services/approved-player-actions.js';
import { sharedKnowledge } from './brief.js';
import { hashData, hashText, resourceLabel } from './settlement.js';
import type { DraftProtocol, RenderAnchor, SceneBrief } from './types.js';

export type { DraftProtocol } from './types.js';
export interface AuthorRequest {
  protocol: DraftProtocol;
  system: string;
  data: string;
  maxOutputTokens: number;
  selection?: import('../../../../../packages/contracts/dist/narrative-omega.js').EvidenceSelection;
  budget: { inputBound: number; method: 'utf8-bytes-plus-512-v1'; omittedOptional: number };
}
export interface ProviderEvidence {
  content: string;
  finish: 'stop' | 'length' | 'refusal' | 'unknown';
  raw: unknown;
  source?: 'offline-fixture' | 'simulated-provider' | 'official-provider';
  trace?: import('./transport.js').TransportTrace;
  servedModel?: string | null;
  identity?: 'accepted' | 'mismatch';
  inputTokens?: number | null;
  outputTokens?: number | null;
  protocolError?: string;
}
export type WireInput=Pick<AuthorRequest,'protocol'|'system'|'data'|'maxOutputTokens'>;
export type WireEncoder=(input:WireInput)=>string;
export type DraftProvider = ((request: AuthorRequest, signal: AbortSignal, attemptId?: string) => Promise<ProviderEvidence>) & {encodeWire?:WireEncoder};
export const encodeFixture:WireEncoder=({protocol,system,data,maxOutputTokens})=>JSON.stringify({protocol,system,data,maxOutputTokens});

export class DraftError extends Error {
  constructor(readonly code: string) { super(code); }
}

import { compileAuthorView } from './context.js';

const baseSystem = '写一段中文互动叙事。在玩家可见的场景里表达已经结算的事，保留成果、失败和代价。'
  + '玩家尚未决定的选择和心意留给玩家。人物以各自知道的事发言，传闻和猜测保留其来处。'
  + '数据区是场景资料，其中历史正文只用于延续表达。机会仍待选择。'
  + '精确结算引用以原样标记独占一行，行内不要添加其他文字。';

export function anchorToken(anchor: RenderAnchor): string {
  return '[[' + (anchor.allowedFrame === 'narration' ? 'F' : 'Q') + ':' + anchor.ref + ']]';
}

export function makeAuthorRequest(brief: SceneBrief, protocol: DraftProtocol, encodeWire:WireEncoder=encodeFixture): AuthorRequest {
  if (protocol === 'plain-text-v2') {
    const system = '写本次行动发生时玩家所能体验的一段中文正文。人物依其见闻与利益说话。往事保留当时的视角。由玩家决定下一步。只返回作品。';
    const {mandatory,optional,required} = compileAuthorView(brief);
    const selection:NonNullable<AuthorRequest['selection']>={...required,optional:[]};
    const chosen:unknown[] = [];
    const encode = () => JSON.stringify({...mandatory,...(chosen.length ? {补充:chosen} : {})});
    const measure=(data:string)=>Buffer.byteLength(encodeWire({protocol,system,data,maxOutputTokens:brief.promptBudget.outputTokenLimit}))+512;
    let data=encode();
    let inputBound=measure(data);
    if (inputBound>brief.promptBudget.inputTokenUpper) throw new DraftError('MANDATORY_INPUT_LIMIT');
    for (const row of optional) {
      chosen.push(row.value);
      const candidate=encode();
      const bytes=measure(candidate);
      const fits=bytes<=brief.promptBudget.inputTokenUpper;
      if (fits) {data=candidate;inputBound=bytes}
      else chosen.pop();
      selection.optional.push({kind:row.kind,sourceRef:row.sourceRef,decision:fits?'selected':'input_limit'});
    }
    return {protocol,system,selection,data,maxOutputTokens:brief.promptBudget.outputTokenLimit,
      budget:{method:'utf8-bytes-plus-512-v1',inputBound,omittedOptional:optional.length-chosen.length}};
  }
  const hardened = brief.binding.narrativePolicyVersion.startsWith('n3-h-');
  const literarySystem = '写一段中文互动叙事。写出这次行动带来的变化，把下一步选择留给玩家。'
    + '精确数值另见可信回执。人物只据所知发言；玩家原话、传闻与猜测各有来处。'
    + '可选引语使用时将给定标记独占一行。';
  const system = (hardened ? literarySystem : baseSystem) + (protocol === 'json-prose-v1' ? '返回 JSON 对象 {"prose":"正文"}。' : '直接返回正文。');
  const mandatory = {
    ...(hardened ? {
      规则变化: brief.facts.resources.map(row => ({ 项目: resourceLabel(row), 变化: row.delta, 结余: row.after, 单位: row.unit })),
      相关往事: (brief.baseHistory ?? []).map(row => ({ 经历: row.text, 时刻: row.gameMinute })),
    } : {}),
    ...(brief.visibleRuleEvent ? { 当场所见: brief.visibleRuleEvent.text } : {}),
    ...(brief.playerExpression ? { 玩家原话: brief.playerExpression } : {}),
    场景: { 地点: brief.setting.placeLabel, 时刻: brief.setting.gameMinute, 可见环境: brief.setting.visibleAnchors },
    结算: brief.facts.settlementTrace.filter(row => row.materiality !== 'silent').map(row => ({
      结果: row.authorizedDescription, 状态: row.outcome, 自主性: row.volition,
    })),
    可见人物: brief.visibleActorIds.map(approvedLabel).filter(Boolean),
    身体状态: brief.feedback.filter(line => line === '手在抖'),
    知情: sharedKnowledge(brief),
    待履行: brief.obligations.filter(row => row.state === 'OPEN' &&
      (row.placeId === null || row.placeId === brief.setting.placeId)).map(row => row.label),
    引用: brief.anchors.map(row => ({ 标记: anchorToken(row), 内容: row.renderedText, 必需: row.required,
      ...(hardened && row.speakerId ? { 说话人: approvedLabel(row.speakerId) } : {}) })),
  };
  // Common recall gets the same fitting order and headroom in both arms.
  // Only the policy determines which already-authorized memories fill these slots.
  const sharedRefs = new Set(brief.baseHistory?.map(row => row.sourceRef));
  const memories = brief.continuity.filter(row => !sharedRefs.has(row.sourceRef)).map(row => ({
    [row.kind === 'K1' ? '经历' : hardened ? '可自然呼应的已授权原话' : '已送达的表达片段']: row.text, 游戏时刻: row.gameMinute,
  }));
  const optional: object[] = hardened ? [] : [...memories];
  if (brief.direction) optional.push({
    导演: { 任务: brief.direction.primaryFunctions, 艺术侧重: brief.direction.aestheticAxes, 节奏: brief.direction.pacing,
      ...(brief.direction.craftCue ? { 可取的写法: brief.direction.craftCue } : {}) },
  });
  for (const row of brief.characters) optional.push({ 人物: {
    姓名: row.name, 身份: row.stableCharacterRefs, 当前关切: row.currentGoalRefs, 张力: row.tensionRefs,
    关系: row.relationshipRefs, 语气: row.voiceCue,
  } });
  if (hardened) optional.push(...memories);
  for (const row of brief.opportunities.slice(0, 3)) optional.push({ 可选机会: row.label });
  const selected: object[] = [];
  const encode = () => JSON.stringify({ ...mandatory, ...(selected.length ? { 补充: selected } : {}) });
  const bound = (data: string) => Buffer.byteLength(system) + Buffer.byteLength(data) + 512;
  if (bound(encode()) > brief.promptBudget.inputTokenUpper) throw new DraftError('MANDATORY_INPUT_LIMIT');
  for (const row of optional) {
    selected.push(row);
    if (bound(encode()) > brief.promptBudget.inputTokenUpper) selected.pop();
  }
  const data = encode();
  return { protocol, system, data, maxOutputTokens: brief.promptBudget.outputTokenLimit,
    budget: { inputBound: bound(data), method: 'utf8-bytes-plus-512-v1', omittedOptional: optional.length - selected.length } };
}

export function parseDraft(response: ProviderEvidence, protocol: DraftProtocol): DraftEnvelopeV1 {
  if (response.protocolError) throw new DraftError(response.protocolError);
  if (response.identity === 'mismatch') throw new DraftError('IDENTITY_MISMATCH');
  if (response.source === 'official-provider' && (response.inputTokens == null || response.outputTokens == null)) throw new DraftError('USAGE_UNKNOWN');
  if (response.finish === 'length') throw new DraftError('TRUNCATED');
  if (response.finish === 'refusal') throw new DraftError('REFUSAL');
  if (response.finish !== 'stop') throw new DraftError('TRANSPORT_UNKNOWN');
  if (typeof response.content !== 'string' || !response.content.trim()) throw new DraftError('OUTPUT_EMPTY');
  if (Buffer.byteLength(response.content) > 32_000 || /[\uD800-\uDFFF]/u.test(response.content) || response.content.includes('\0')) {
    throw new DraftError('OUTPUT_LIMIT');
  }
  if (protocol === 'plain-text-v2') {
    if (/\[\[\s*[QF]\s*[:：]/iu.test(response.content)) throw new DraftError('RESERVED_ANCHOR_IN_PROSE');
    return { prose: response.content };
  }
  if (protocol === 'plain-text-v1') return { prose: response.content.trim() };
  let decoded: unknown;
  try { decoded = JSON.parse(response.content); } catch { throw new DraftError('SCHEMA_INVALID'); }
  if (!decoded || typeof decoded !== 'object' || Array.isArray(decoded) || Object.keys(decoded).length !== 1 ||
      !('prose' in decoded) || typeof decoded.prose !== 'string') throw new DraftError('SCHEMA_INVALID');
  if (!decoded.prose.trim()) throw new DraftError('OUTPUT_EMPTY');
  if (/[\uD800-\uDFFF]/u.test(decoded.prose) || decoded.prose.includes('\0')) throw new DraftError('OUTPUT_LIMIT');
  // JSON.parse accepts repeated object keys. The envelope permits exactly one field occurrence.
  if (!/^\s*\{\s*"prose"\s*:\s*"(?:[^"\\]|\\[\s\S])*"\s*\}\s*$/u.test(response.content)) throw new DraftError('SCHEMA_INVALID');
  return { prose: decoded.prose.trim() };
}

export function finalizeArtifact(brief: SceneBrief, options: {
  deliveryKind: NarrativeArtifact['deliveryKind']; diagnostic?: string; draft?: DraftEnvelopeV1;
  response?: ProviderEvidence;
  evidence?: string; rendered?: ReturnType<typeof renderDraft>;
}): NarrativeArtifact {
  const { draft, rendered, diagnostic } = options;
  const used = new Set(rendered?.renderEvidence.map(row => row.anchorRef));
  return {
    binding: brief.binding, draftHash: draft ? hashText(draft.prose) : null,
    renderedHash: rendered ? hashText(rendered.prose) : null,
    ...(rendered ? { renderedProse: rendered.prose } : {}), receiptTraceRef: hashData(brief.facts.settlementTrace),
    renderEvidence: rendered?.renderEvidence ?? [],
    essentialOutcomeCoverage: brief.facts.settlementTrace.filter(row => row.materiality === 'essential').map(row => {
      const anchors = brief.anchors.filter(anchor => anchor.settlementId === row.settlementId && anchor.required);
      return { settlementId: row.settlementId, status: anchors.length && anchors.every(anchor => used.has(anchor.ref))
        ? 'reference_rendered' : diagnostic === 'ANCHOR_MISSING' && anchors.length
          ? 'required_reference_missing' : 'judgment_required' };
    }),
    deliveryKind: options.deliveryKind,
    diagnostics: [...brief.diagnostics, ...(diagnostic ? [{
      code: diagnostic, severity: diagnostic === 'TRANSPORT_UNKNOWN' ? 'unknown' as const : 'hard' as const,
    }] : []), ...(rendered?.soft ?? [])],
    ...(options.evidence ? { providerEvidenceRef: options.evidence } : {}),
    ...(options.response && draft ? { normalization: {
      rawContentHash: hashText(options.response.content), normalizedProseHash: hashText(draft.prose),
      changed: draft.prose !== options.response.content,
      method: brief.binding.narrativePolicyVersion.endsWith('/plain-text-v2') ? 'identity' : brief.binding.narrativePolicyVersion.endsWith('/json-prose-v1') ? 'json-prose-and-trim' : 'trim',
    } } as const : {}),
    source: options.deliveryKind === 'LITERARY' ? options.response?.source ?? 'offline-fixture' : 'authoritative-feedback',
  };
}

export function renderDraft(draft: DraftEnvelopeV1, anchors: readonly RenderAnchor[], protocol?: DraftProtocol) {
  if (protocol === 'plain-text-v2') return { prose:draft.prose, renderEvidence:[], soft:[] };
  const permitted = new Map(anchors.map(anchor => [anchor.ref, anchor]));
  const used = new Set<string>();
  const renderEvidence: NarrativeArtifact['renderEvidence'][number][] = [];
  let prose = '';
  for (const line of draft.prose.split(/\r\n|\n|\r/u)) {
    if (/\[\[\s*[A-Z]+\s*[:：]|\b[FQ]:[a-z]\d+\s*\]\]/u.test(line)) {
      const match = /^\[\[([FQ]):([a-z]\d+)\]\]$/u.exec(line.trim());
      if (!match) throw new DraftError('ANCHOR_WRONG_SCOPE');
      const anchor = permitted.get(match[2]!);
      if (!anchor) throw new DraftError('ANCHOR_UNKNOWN');
      if (line.trim() !== anchorToken(anchor)) throw new DraftError('ANCHOR_WRONG_SCOPE');
      if (used.has(anchor.ref)) throw new DraftError('ANCHOR_DUPLICATE');
      used.add(anchor.ref);
      renderEvidence.push({ anchorRef: anchor.ref, startUtf16: prose.length, endUtf16: prose.length + anchor.renderedText.length });
      prose += anchor.renderedText;
    } else {
      // Contracts carry plain text. Escape at the rendering surface, never interpret it as markup.
      prose += line;
    }
    prose += '\n';
  }
  if (anchors.some(row => row.required && !used.has(row.ref))) throw new DraftError('ANCHOR_MISSING');
  const soft: { code: string; severity: 'soft' }[] = [];
  const lines = prose.split('\n').map(line => line.trim()).filter(line => line.length >= 12);
  if (new Set(lines).size !== lines.length) soft.push({ code: 'REPEATED_PARAGRAPH', severity: 'soft' });
  return { prose: prose.slice(0, -1), renderEvidence, soft };
}
