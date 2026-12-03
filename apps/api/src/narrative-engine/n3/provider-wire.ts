import { DraftError, type DraftProvider, type DraftProtocol, type ProviderEvidence } from './draft.js';

export type WireProfile =
  | { kind: 'responses'; requestedModel: string; servedModels: readonly string[]; format: 'schema' | 'plain-text' }
  | { kind: 'chat'; requestedModel: string; servedModels: readonly string[]; format: 'json-object' | 'plain-text'; temperature: number };
type Envelope = Record<string, unknown>;
type Exchange = (wire: Envelope, signal: AbortSignal) => Promise<unknown>;

const object = (value: unknown): Envelope => value && typeof value === 'object' && !Array.isArray(value) ? value as Envelope : {};
const array = (value: unknown): unknown[] => Array.isArray(value) ? value : [];
const text = (value: unknown): string => typeof value === 'string' ? value : '';

const proseSchema = {
  type: 'object', properties: { prose: { type: 'string' } }, required: ['prose'], additionalProperties: false,
};

export function makeWireRequest(profile: WireProfile, request: Parameters<DraftProvider>[0]): Envelope {
  const protocol: DraftProtocol = profile.format === 'plain-text' ? 'plain-text-v1' : 'json-prose-v1';
  if (request.protocol !== protocol) throw new DraftError('DRAFT_PROTOCOL_DRIFT');
  const messages = [{ role: 'system', content: request.system }, { role: 'user', content: request.data }];
  const structured = profile.format !== 'plain-text';
  return profile.kind === 'responses' ? {
    model: profile.requestedModel, input: messages, reasoning: { effort: 'none' },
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
  return async (request, signal): Promise<ProviderEvidence> => {
    const raw = await exchange(makeWireRequest(profile, request), signal);
    const data = object(raw);
    if (!profile.servedModels.includes(text(data.model))) return { raw, finish: 'unknown', content: '' };
    const usage = object(data.usage);
    const reported = profile.kind === 'responses' ? usage.output_tokens : usage.completion_tokens;
    if (typeof reported === 'number' && reported > request.maxOutputTokens) return { raw, finish: 'length', content: '' };
    if (profile.kind === 'chat') {
      const choice = object(array(data.choices)[0]);
      const message = object(choice.message);
      const reason = choice.finish_reason;
      const finish = message.refusal || reason === 'content_filter' ? 'refusal'
        : reason === 'length' ? 'length' : reason === 'stop' && !message.tool_calls ? 'stop' : 'unknown';
      return { raw, content: text(message.content), finish };
    }
    const items = array(data.output).map(object);
    const parts = items.filter(item => item.type === 'message').flatMap(item => array(item.content).map(object));
    const reason = object(data.incomplete_details).reason;
    const finish = parts.some(part => part.type === 'refusal') || reason === 'content_filter' ? 'refusal'
      : reason === 'max_output_tokens' ? 'length'
      : data.status === 'completed' && items.every(item => item.type === 'message' || item.type === 'reasoning') ? 'stop' : 'unknown';
    return { raw, content: parts.filter(part => part.type === 'output_text').map(part => text(part.text)).join(''), finish };
  };
}
