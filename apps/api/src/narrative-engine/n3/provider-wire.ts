import type { ExchangeReply } from './transport.js';
import { DraftError, type DraftProvider, type DraftProtocol, type ProviderEvidence, type WireInput } from './draft.js';

export type WireProfile =
  | { kind: 'responses'; requestedModel: string; servedModels: readonly string[]; format: 'schema' | 'plain-text' | 'plain-text-v2'; serviceTier?: 'default' }
  | { kind: 'chat'; requestedModel: string; servedModels: readonly string[]; format: 'json-object' | 'plain-text' | 'plain-text-v2'; temperature: number };
type Envelope = Record<string, unknown>;
type Exchange = (wire: Envelope, signal: AbortSignal, attemptId?: string) => Promise<unknown>;

const object = (value: unknown): Envelope => value && typeof value === 'object' && !Array.isArray(value) ? value as Envelope : {};
const array = (value: unknown): unknown[] => Array.isArray(value) ? value : [];
const text = (value: unknown): string => typeof value === 'string' ? value : '';

const proseSchema = {
  type: 'object', properties: { prose: { type: 'string' } }, required: ['prose'], additionalProperties: false,
};

export function makeWireRequest(profile: WireProfile, request: WireInput): Envelope {
  const protocol: DraftProtocol = profile.format === 'plain-text-v2' ? 'plain-text-v2' : profile.format === 'plain-text' ? 'plain-text-v1' : 'json-prose-v1';
  if (request.protocol !== protocol) throw new DraftError('DRAFT_PROTOCOL_DRIFT');
  const messages = [{ role: 'system', content: request.system }, { role: 'user', content: request.data }];
  const structured = protocol === 'json-prose-v1';
  return profile.kind === 'responses' ? {
    model: profile.requestedModel, input: messages, reasoning: { effort: 'none' },
    ...(profile.serviceTier ? { service_tier: profile.serviceTier } : {}),
    max_output_tokens: request.maxOutputTokens, store: false, stream: false,
    ...(structured ? { text: { format: { type: 'json_schema', name: 'n3_draft_v1', strict: true, schema: proseSchema } } } : {}),
  } : {
    model: profile.requestedModel, messages, thinking: { type: 'disabled' }, stream: false,
    max_tokens: request.maxOutputTokens, temperature: profile.temperature,
    ...(structured ? { response_format: { type: 'json_object' } } : {}),
  };
}

/** The exchange is injected. The isolated host only uses fixtureProvider and has no vendor credentials or network client. */
export function wireDraftProvider(profile: WireProfile, exchange: Exchange): DraftProvider {
  const send:DraftProvider=async (request, signal, attemptId): Promise<ProviderEvidence> => {
    const raw = await exchange(makeWireRequest(profile, request), signal, attemptId);
    const reply = object(raw).transportVersion === 1 ? raw as ExchangeReply : undefined;
    let data = object(raw);
    let problem = reply?.trace.problem;
    if (reply) {
      try { data = object(JSON.parse(reply.body)); }
      catch { problem ??= 'RESPONSE_PARSE_ERROR'; data = {}; }
    }
    const servedModel = text(data.model) || null;
    const usage = object(data.usage);
    const tokens = (value: unknown) => typeof value === 'number' && Number.isSafeInteger(value) && value >= 0 ? value : null;
    const inputTokens = tokens(profile.kind === 'responses' ? usage.input_tokens : usage.prompt_tokens);
    const outputTokens = tokens(profile.kind === 'responses' ? usage.output_tokens : usage.completion_tokens);
    if (profile.kind === 'responses' && profile.serviceTier && data.service_tier != null && data.service_tier !== profile.serviceTier)
      problem ??= 'SERVICE_TIER_DRIFT';
    const base = { raw, servedModel, inputTokens, outputTokens,
      identity: servedModel && profile.servedModels.includes(servedModel) ? 'accepted' as const : 'mismatch' as const,
      ...(reply ? { source: reply.source, trace: reply.trace } : {}) };
    if (problem) return { ...base, protocolError: problem, finish: 'unknown', content: '' };
    const reported = profile.kind === 'responses' ? usage.output_tokens : usage.completion_tokens;
    if (typeof reported === 'number' && reported > request.maxOutputTokens) return { ...base, finish: 'length', content: '' };
    if (profile.kind === 'chat') {
      const choice = object(array(data.choices)[0]);
      const message = object(choice.message);
      const reason = choice.finish_reason;
      const finish = message.refusal || reason === 'content_filter' ? 'refusal'
        : reason === 'length' ? 'length' : reason === 'stop' && !message.tool_calls ? 'stop' : 'unknown';
      return { ...base, content: text(message.content), finish };
    }
    const items = array(data.output).map(object);
    const parts = items.filter(item => item.type === 'message').flatMap(item => array(item.content).map(object));
    const reason = object(data.incomplete_details).reason;
    const finish = parts.some(part => part.type === 'refusal') || reason === 'content_filter' ? 'refusal'
      : reason === 'max_output_tokens' ? 'length'
      : data.status === 'completed' && items.every(item => item.type === 'message' || item.type === 'reasoning') ? 'stop' : 'unknown';
    return { ...base, content: parts.filter(part => part.type === 'output_text').map(part => text(part.text)).join(''), finish };
  };
  send.encodeWire=request=>JSON.stringify(makeWireRequest(profile,request));
  return send;
}
