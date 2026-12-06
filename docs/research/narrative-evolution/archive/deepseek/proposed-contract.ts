// N3 生成协议修复 · 提议契约与纯函数参考（仓库外设计原型，供 Codex 直接落地）
// 目标：单层机器格式（纯文本 + 锚点行），零转义；信封只做无损归一化；模型身份降级为证据。
// 本文件不是正式工程修改，仅作为 §6.3 的类型/接口与 §5.2 解析链的参考实现。

import { Buffer } from 'node:buffer';

// ---- 协议 ----
export type DraftProtocol = 'plain-text-v1' | 'json-prose-v1'; // 默认 plain-text-v1

// ---- 锚点（不变，沿用 RenderAnchor）----
export interface RenderAnchor {
  ref: string;
  settlementId: string;
  factRef: string;
  form: 'resourceBalancePhrase' | 'quotedUtterance' | 'resultPhrase';
  renderedText: string;
  required: boolean;
  allowedFrame: 'narration' | 'authorized_utterance';
  speakerId?: string;
}

// ---- 适配层：模型身份是证据，不是内容闸门 ----
export type ModelVerdict = 'exact' | 'alias' | 'absent';

export interface ProviderEvidence {
  content: string;
  finish: 'stop' | 'length' | 'refusal' | 'unknown';
  raw: unknown;
  servedModel: string | null;
  modelVerdict: ModelVerdict;
  usage: { outputTokens: number | null };
}

// ---- 信封归一化：只做无损变换 ----
export type EnvelopeTransform = 'none' | 'trim' | 'fence-strip';
export interface NormalizedEnvelope {
  content: string;
  transform: EnvelopeTransform;
}

const FENCE = /^\s*```(?:json)?\s*([\s\S]*?)\s*```\s*$/u;

/** 仅剥离最外层 Markdown 围栏与首尾空白；对 JSON 载荷无损。绝不改正文字节。 */
export function normalizeEnvelope(raw: string): NormalizedEnvelope {
  const fenced = FENCE.exec(raw);
  if (fenced) return { content: fenced[1]!, transform: 'fence-strip' };
  const trimmed = raw.trim();
  if (trimmed !== raw) return { content: trimmed, transform: 'trim' };
  return { content: raw, transform: 'none' };
}

// ---- 解析链：确定性修复 / 无损提取 / 非法内容拒绝 的边界 ----
export class DraftError extends Error {
  constructor(readonly code: string) { super(code); }
}

export interface DraftEnvelopeV1 { prose: string }

const MAX_OUTPUT_BYTES = 32_000;
const ILLEGAL_CONTENT = /[\uD800-\uDFFF]/u;

/** 非法内容边界：孤立代理项、NUL、超长。必须在任何归一化之前执行。 */
function assertLegalContent(content: string): void {
  if (Buffer.byteLength(content) > MAX_OUTPUT_BYTES || ILLEGAL_CONTENT.test(content) || content.includes('\0')) {
    throw new DraftError('OUTPUT_LIMIT');
  }
}

function structuralProse(decoded: unknown): string {
  if (!decoded || typeof decoded !== 'object' || Array.isArray(decoded)
    || Object.keys(decoded).length !== 1 || !('prose' in decoded) || typeof (decoded as { prose?: unknown }).prose !== 'string') {
    throw new DraftError('SCHEMA_INVALID');
  }
  return (decoded as { prose: string }).prose;
}

/**
 * 替换 draft.ts 的 parseDraft：
 * - finish 分类与非法内容边界不变（硬拒）；
 * - 纯文本零转义直接返回；
 * - JSON 变体只做无损信封归一化（围栏/首尾空白），JSON.parse 失败仍硬拒，绝不修补字符串转义。
 */
export function parseDelivery(response: ProviderEvidence, protocol: DraftProtocol): DraftEnvelopeV1 {
  if (response.finish === 'length') throw new DraftError('TRUNCATED');
  if (response.finish === 'refusal') throw new DraftError('REFUSAL');
  if (response.finish !== 'stop') throw new DraftError('TRANSPORT_UNKNOWN');
  if (typeof response.content !== 'string' || !response.content.trim()) throw new DraftError('OUTPUT_EMPTY');
  assertLegalContent(response.content);

  if (protocol === 'plain-text-v1') return { prose: response.content.trim() };

  const envelope = normalizeEnvelope(response.content);
  let decoded: unknown;
  try { decoded = JSON.parse(envelope.content); } catch { throw new DraftError('SCHEMA_INVALID'); }
  const prose = structuralProse(decoded);
  if (!prose.trim()) throw new DraftError('OUTPUT_EMPTY');
  assertLegalContent(prose);
  return { prose: prose.trim() };
}

// ---- 模型身份降级（替换 provider-wire.ts 的硬门禁）----
export function modelVerdict(servedModel: string | null, servedModels: readonly string[]): ModelVerdict {
  if (!servedModel) return 'absent';
  return servedModels.includes(servedModel) ? 'exact' : 'alias';
}
