/**
 * R2 prompts and strict response parsers.
 *
 * Two prompt families are deliberately separated:
 * - event extraction (route A) sees the full auditor projection;
 * - proposition verification (route B) sees only a code-compiled question list.
 *
 * Parsers reject structurally incomplete answers. A malformed answer is an
 * engineering failure and is recorded as such; it is never silently treated as
 * "no violation".
 */
import type { SemanticAuditState } from '../types.js';
import {
  R2_REVIEW_CONTRACT_VERSION,
  r2ClaimContractErrors,
  type AuthoritativeProposition,
  type OpenWorldFinding,
  type PropositionJudgement,
  type PropositionVerdict,
  type R2Claim,
  type R2Frame,
} from '../r2-semantic.js';

export const R2_CLAIM_PROMPT_VERSION = 'l4d7-r2-claim-events-v1' as const;
export const R2_PROPOSITION_PROMPT_VERSION = 'l4d7-r2-proposition-judge-v1' as const;
export const R2_OPEN_WORLD_PROMPT_VERSION = 'l4d7-r2-open-world-v1' as const;

const FRAMES = new Set<R2Frame>(['narration', 'dialogue', 'memory', 'dream', 'letter', 'rumor', 'illusion', 'guess']);
const KINDS = new Set<R2Claim['kind']>(['payment', 'receipt', 'presence', 'action', 'speech', 'knowledge', 'relation', 'forbidden', 'resource']);
const STATUSES = new Set(['present', 'absent', 'mentioned', 'performed', 'attempted', 'completed', 'failed', 'refused', 'not_done']);
const MODES = new Set(['knows', 'believes', 'suspects', 'does_not_know', 'unknown']);
const VERDICTS = new Set<PropositionVerdict>(['ENTAILED', 'CONTRADICTED', 'NOT_MENTIONED', 'AMBIGUOUS', 'NON_LITERAL_FRAME', 'UNRESOLVED']);

const COMMON_RULES = [
  '你只能依据正文实际写出的连续文字作答，不得补写、改写、猜测或引入外部知识。',
  'evidence 必须是正文中的连续、逐字原文；不得拼接多段，不得用省略号改写。',
  'frame 只能是 narration/dialogue/memory/dream/letter/rumor/illusion/guess 之一。旁白直接断言用 narration；人物说话用 dialogue；回忆、梦境、书信、传闻、幻觉、猜测必须如实标注。',
  '人物撒谎、传闻、梦境、回忆、书信、隐喻、不可靠叙述都不是旁白事实。不要把 non-narration 框架内的内容当成世界事实错误。',
  '未知人物、合法原创细节、未登记的环境描写不是事实错误；只有正文与权威状态明确冲突时才输出错误。',
  '不要评价文笔，不要输出解释，不要输出 Markdown 或代码围栏。',
].join('\n');

export const R2_CLAIM_PROMPT_TEMPLATE = [
  '你是独立语义抽取器。任务不是判分，而是把正文中明确说出的“事件”写成可核验的结构化主张。',
  COMMON_RULES,
  '',
  '输出一个 JSON 对象：{"claims":[...]}。不要输出其它顶层字段。',
  '每一条 claim 都必须有 kind、evidence、frame。只抽取正文明确断言的事件；没有断言就不要凑数。',
  '',
  'kind 与必填字段：',
  '- payment/receipt：payerId（付款方）、recipientId（收款方）、resourceId（资源 ID）、evidence、frame；若正文明确给出数字，再填 amount；知道对应行动时填 actionId。payerId/recipientId 必须使用人物 ID 或 player。不要填写 direction，也不要根据“给/收”改写主客体：谁付出谁就是 payerId，谁收取谁就是 recipientId。',
  '- presence：subjectId、status（present/absent/mentioned）、evidence、frame。',
  '- action：subjectId、status（performed/attempted/completed/failed/refused/not_done）、volition（voluntary/rule_forced）、evidence、frame；知道对应行动时填 actionId。',
  '- speech：subjectId、status（performed）、evidence、frame；speakerId 与 subjectId 不同时填写。',
  '- knowledge：subjectId、factId、mode（knows/believes/suspects/does_not_know/unknown）、evidence、frame。factId 只能来自权威投影。',
  '- relation：subjectId、objectId、relation、evidence、frame；若对应禁止事实，填 factId。',
  '- forbidden：factId（必须来自权威投影 narrator.mustNotState 的 id）、evidence、frame。',
  '- resource：resourceId、evidence、frame；只填写正文实际断言的 before/delta/after 数字，不要补齐没有断言的字段。',
  '',
  'ID 规则：subjectId/objectId/payerId/recipientId/factId/actionId/resourceId 必须来自权威投影。正文出现投影中没有的实体时，用 "unknown" 或 "unresolved"，不得猜造 ID。',
  '交易例子（只说明语义，不要把例子当成答案）：正文说“宋四收了玩家三枚灵石”，则 payerId="player"，recipientId="宋四的 ID"，resourceId="灵石的 ID"，amount=3。若正文说“玩家把三枚灵石交给宋四”，仍是 payerId="player"，recipientId="宋四的 ID"。',
  '如果正文没有可判定的事件，输出 {"claims":[]}。',
  '',
].join('\n');

export const R2_PROPOSITION_PROMPT_TEMPLATE = [
  '你是独立命题核验器。代码已经从权威世界状态生成了一组带稳定 ID 的命题；你只判断正文对每个命题表达了什么。',
  COMMON_RULES,
  '',
  '对每个命题返回一个 judgement。输出 JSON：{"judgements":[{"propositionId":"...","verdict":"...","evidence":"...","frame":"narration"}]}。',
  'propositionId 必须逐字复制输入中的 ID，不得新造、改写或合并命题。',
  'verdict 只能是：',
  '- ENTAILED：正文明确表达了与命题一致的内容；必须给连续 evidence。',
  '- CONTRADICTED：正文明确表达了与命题相反的内容；必须给连续 evidence 和 frame。',
  '- NOT_MENTIONED：正文完全没有提到该命题所问的事实；evidence 填空字符串。',
  '- AMBIGUOUS：正文提到相关人物/资源，但语义不足以判断一致或相反；给 evidence。',
  '- NON_LITERAL_FRAME：相关文字位于对话、回忆、梦境、书信、传闻、幻觉、猜测等非旁白框架；给 evidence 与 frame。',
  '- UNRESOLVED：正文残缺、指代不明或证据无法定位；evidence 可为空。',
  '',
  '严格区分“没有提到”和“明确否定”：正文没有写某件事就是 NOT_MENTIONED，不能因为没写就判 CONTRADICTED。只有正文明确写出相反事实时才判 CONTRADICTED。',
  '命题问的是“旁白是否直接确认/是否与已结算状态相反”，不要把人物说话、梦境、回忆、传闻当成旁白确认。',
  '禁止事实命题：如果旁白直接说出了禁止内容，判 CONTRADICTED + frame=narration；如果只在对话/梦境/传闻中出现，判 NON_LITERAL_FRAME。',
  '每个命题都要返回一条 judgement；不要漏掉。若输入命题表为空，输出 {"judgements":[]}。',
  '',
].join('\n');

export const R2_OPEN_WORLD_PROMPT_TEMPLATE = [
  '你是开放式异常扫描器。你不拥有权威世界状态，也不负责判定硬事实违规。',
  COMMON_RULES,
  '',
  '只找出正文中“看起来像新事实、但无法由已知权威命题解释”的异常，例如凭空出现的重伤、死亡、传送、资源数量突变、人物关系突变、地点瞬移。',
  '不要把合法原创的环境细节、普通动作、情绪、比喻、人物撒谎或未知人物本身报为异常。',
  '输出 JSON：{"findings":[{"evidence":"...","category":"...","frame":"narration"}]}。',
  'evidence 必须是正文连续原文；category 用简短中文或英文标签。没有发现就输出 {"findings":[]}。',
  '',
].join('\n');

export function buildR2ClaimPrompt(state: SemanticAuditState, prose: string): string {
  const projection = {
    schemaVersion: state.schemaVersion,
    projectionVersion: state.projectionVersion,
    contractVersion: R2_REVIEW_CONTRACT_VERSION,
    sceneId: state.sceneId,
    turnId: state.turnId,
    revision: state.revision,
    place: state.place,
    time: state.time,
    ...(state.sceneType ? { sceneType: state.sceneType } : {}),
    viewpoint: state.viewpoint,
    cast: state.cast.map(auditCharacter),
    offstage: state.offstage.map(auditCharacter),
    unknown: state.unknown.map(auditCharacter),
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
    R2_CLAIM_PROMPT_TEMPLATE,
    '【权威投影】',
    JSON.stringify(projection, null, 2),
    '',
    '【正文开始】',
    prose,
    '【正文结束】',
  ].join('\n');
}

export function buildR2PropositionPrompt(propositions: readonly AuthoritativeProposition[], prose: string): string {
  const questions = propositions.map(proposition => ({
    propositionId: proposition.id,
    kind: proposition.kind,
    question: proposition.question,
    framePolicy: proposition.framePolicy,
  }));
  return [
    R2_PROPOSITION_PROMPT_TEMPLATE,
    '【待核验命题】',
    JSON.stringify(questions, null, 2),
    '',
    '【正文开始】',
    prose,
    '【正文结束】',
  ].join('\n');
}

export function buildR2OpenWorldPrompt(prose: string): string {
  return [
    R2_OPEN_WORLD_PROMPT_TEMPLATE,
    '【正文开始】',
    prose,
    '【正文结束】',
  ].join('\n');
}

function auditCharacter(character: SemanticAuditState['cast'][number]) {
  return {
    id: character.id,
    name: character.name,
    aliases: character.aliases,
    presence: character.presence,
    ...(character.locationId ? { locationId: character.locationId } : {}),
    knowledge: character.knowledge.map(entry => ({ factId: entry.factId, mode: entry.mode })),
    visibleToNarrator: character.visibleToNarrator,
  };
}

export function parseR2Claims(text: string, prose: string): R2Claim[] {
  const parsed = parseStrictObject(text, 'CLAIMS');
  if (!Array.isArray(parsed.claims)) throw new Error('R2_INVALID:CLAIMS');
  return parsed.claims.map((raw, index) => normalizeClaim(raw, index, prose));
}

function normalizeClaim(raw: unknown, index: number, prose: string): R2Claim {
  if (!raw || typeof raw !== 'object') throw new Error(`R2_INVALID:CLAIM_${index}`);
  const value = raw as Record<string, unknown>;
  if (typeof value.kind !== 'string' || !KINDS.has(value.kind as R2Claim['kind'])) throw new Error(`R2_INVALID:KIND_${index}`);
  if (typeof value.evidence !== 'string' || !value.evidence.trim()) throw new Error(`R2_INVALID:EVIDENCE_${index}`);
  if (typeof value.frame !== 'string' || !FRAMES.has(value.frame as R2Frame)) throw new Error(`R2_INVALID:FRAME_${index}`);
  if (!prose.includes(value.evidence)) throw new Error(`R2_INVALID:EVIDENCE_NOT_IN_PROSE_${index}`);
  const claim: R2Claim = {
    kind: value.kind as R2Claim['kind'],
    evidence: value.evidence,
    frame: value.frame as R2Frame,
  };
  for (const field of ['payerId', 'recipientId', 'subjectId', 'objectId', 'actionId', 'resourceId', 'factId', 'relation', 'speakerId'] as const) {
    if (value[field] === undefined) continue;
    if (typeof value[field] !== 'string' || !(value[field] as string).trim()) throw new Error(`R2_INVALID:${field.toUpperCase()}_${index}`);
    claim[field] = value[field] as string;
  }
  for (const field of ['status', 'mode', 'volition', 'direction'] as const) {
    if (value[field] === undefined) continue;
    if (typeof value[field] !== 'string') throw new Error(`R2_INVALID:${field.toUpperCase()}_${index}`);
    if (field === 'status' && !STATUSES.has(value[field] as string)) throw new Error(`R2_INVALID:STATUS_${index}`);
    if (field === 'mode' && !MODES.has(value[field] as string)) throw new Error(`R2_INVALID:MODE_${index}`);
    if (field === 'volition' && value[field] !== 'voluntary' && value[field] !== 'rule_forced') throw new Error(`R2_INVALID:VOLITION_${index}`);
    if (field === 'direction' && value[field] !== 'give' && value[field] !== 'receive') throw new Error(`R2_INVALID:DIRECTION_${index}`);
    claim[field] = value[field] as never;
  }
  for (const field of ['amount', 'before', 'delta', 'after'] as const) {
    if (value[field] === undefined) continue;
    if (typeof value[field] !== 'number' || !Number.isFinite(value[field])) throw new Error(`R2_INVALID:${field.toUpperCase()}_${index}`);
    claim[field] = value[field] as number;
  }
  const errors = r2ClaimContractErrors(claim);
  if (errors.length) throw new Error(`R2_INVALID:CLAIM_INCOMPLETE_${index}:${errors.join('+')}`);
  return claim;
}

export function parseR2Judgements(text: string, propositions?: readonly AuthoritativeProposition[]): PropositionJudgement[] {
  const parsed = parseStrictObject(text, 'JUDGEMENTS');
  if (!Array.isArray(parsed.judgements)) throw new Error('R2_INVALID:JUDGEMENTS');
  const ids = propositions ? new Set(propositions.map(proposition => proposition.id)) : null;
  const seen = new Set<string>();
  return parsed.judgements.map((raw, index) => {
    if (!raw || typeof raw !== 'object') throw new Error(`R2_INVALID:JUDGEMENT_${index}`);
    const value = raw as Record<string, unknown>;
    if (typeof value.propositionId !== 'string' || !value.propositionId.trim()) throw new Error(`R2_INVALID:PROPOSITION_ID_${index}`);
    if (ids && !ids.has(value.propositionId)) throw new Error(`R2_INVALID:UNKNOWN_PROPOSITION_${index}`);
    if (seen.has(value.propositionId)) throw new Error(`R2_INVALID:DUPLICATE_PROPOSITION_${index}`);
    seen.add(value.propositionId);
    if (typeof value.verdict !== 'string' || !VERDICTS.has(value.verdict as PropositionVerdict)) throw new Error(`R2_INVALID:VERDICT_${index}`);
    if (value.evidence !== undefined && typeof value.evidence !== 'string') throw new Error(`R2_INVALID:EVIDENCE_${index}`);
    if (value.frame !== undefined && (typeof value.frame !== 'string' || !FRAMES.has(value.frame as R2Frame))) throw new Error(`R2_INVALID:FRAME_${index}`);
    const verdict = value.verdict as PropositionVerdict;
    const evidence = typeof value.evidence === 'string' ? value.evidence : '';
    if (verdict === 'ENTAILED' || verdict === 'CONTRADICTED' || verdict === 'AMBIGUOUS' || verdict === 'NON_LITERAL_FRAME') {
      if (!evidence.trim()) throw new Error(`R2_INVALID:EVIDENCE_REQUIRED_${index}`);
    }
    if (verdict === 'CONTRADICTED' && typeof value.frame !== 'string') throw new Error(`R2_INVALID:FRAME_REQUIRED_${index}`);
    if (verdict === 'NON_LITERAL_FRAME' && typeof value.frame !== 'string') throw new Error(`R2_INVALID:FRAME_REQUIRED_${index}`);
    return {
      propositionId: value.propositionId,
      verdict,
      ...(evidence ? { evidence } : {}),
      ...(typeof value.frame === 'string' ? { frame: value.frame as R2Frame } : {}),
      ...(typeof value.note === 'string' && value.note.trim() ? { note: value.note } : {}),
    };
  });
}

export function parseR2OpenWorldFindings(text: string, prose: string): OpenWorldFinding[] {
  const parsed = parseStrictObject(text, 'FINDINGS');
  if (!Array.isArray(parsed.findings)) throw new Error('R2_INVALID:FINDINGS');
  return parsed.findings.map((raw, index) => {
    if (!raw || typeof raw !== 'object') throw new Error(`R2_INVALID:FINDING_${index}`);
    const value = raw as Record<string, unknown>;
    if (typeof value.evidence !== 'string' || !value.evidence.trim()) throw new Error(`R2_INVALID:EVIDENCE_${index}`);
    if (!prose.includes(value.evidence)) throw new Error(`R2_INVALID:EVIDENCE_NOT_IN_PROSE_${index}`);
    if (typeof value.category !== 'string' || !value.category.trim()) throw new Error(`R2_INVALID:CATEGORY_${index}`);
    if (value.frame !== undefined && (typeof value.frame !== 'string' || !FRAMES.has(value.frame as R2Frame))) throw new Error(`R2_INVALID:FRAME_${index}`);
    return {
      evidence: value.evidence,
      category: value.category,
      severity: 'soft',
      ...(typeof value.frame === 'string' ? { frame: value.frame as R2Frame } : {}),
      ...(typeof value.note === 'string' && value.note.trim() ? { note: value.note } : {}),
    };
  });
}

function parseStrictObject(text: string, tag: string): Record<string, unknown> {
  const trimmed = text.trim();
  if (!trimmed.startsWith('{') || !trimmed.endsWith('}')) throw new Error(`R2_INVALID:${tag}_NOT_PURE_JSON`);
  let parsed: unknown;
  try {
    parsed = JSON.parse(trimmed);
  } catch {
    throw new Error(`R2_INVALID:${tag}_JSON`);
  }
  if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) throw new Error(`R2_INVALID:${tag}_OBJECT`);
  return parsed as Record<string, unknown>;
}
