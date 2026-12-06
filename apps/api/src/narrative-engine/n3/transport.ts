import { randomUUID } from 'node:crypto';
import { hashData } from './settlement.js';
import type { WireProfile } from './provider-wire.js';

export interface TransportTrace {
  attemptId: string; fingerprint: string; endpoint: string; requestedModel: string;
  startedAt: string; headersAt: string | null; completedAt: string;
  status: number | null; serverId: string | null; problem: string | null;
  node: string; undici: string | null;
}
export interface ExchangeReply {
  transportVersion: 1;
  source: 'official-provider' | 'simulated-provider';
  trace: TransportTrace;
  body: string;
}

export function safeCause(error: unknown): string {
  const object = error as { cause?: {code?: unknown}; code?: unknown; name?: unknown } | null;
  const code = object?.cause?.code ?? object?.code;
  const known = ['ENOTFOUND','EAI_AGAIN','ECONNREFUSED','ECONNRESET','ETIMEDOUT','UND_ERR_SOCKET',
    'UND_ERR_CONNECT_TIMEOUT','UND_ERR_HEADERS_TIMEOUT','UND_ERR_BODY_TIMEOUT','ERR_TLS_CERT_ALTNAME_INVALID',
    'CERT_HAS_EXPIRED','UNABLE_TO_VERIFY_LEAF_SIGNATURE','DEPTH_ZERO_SELF_SIGNED_CERT','ERR_SSL_WRONG_VERSION_NUMBER',
    'UND_ERR_PRX_TLS','ERR_PROXY_CONNECTION_FAILED'];
  if (typeof code === 'string' && known.includes(code)) return code;
  return object?.name === 'TimeoutError' ? 'TIMEOUT' : object?.name === 'AbortError' ? 'CANCELLED' : 'TRANSPORT_UNKNOWN';
}

export function httpExchange(profile: WireProfile, connection:
  { kind: 'official'; credential: () => string } | { kind: 'simulated'; fetch: typeof fetch }) {
  const endpoint = profile.kind === 'responses' ? 'https://api.openai.com/v1/responses' : 'https://api.deepseek.com/chat/completions';
  return async (wire: Record<string, unknown>, signal: AbortSignal, attemptId: string = randomUUID()): Promise<ExchangeReply> => {
    const trace: TransportTrace = { attemptId, fingerprint: hashData(wire), endpoint, requestedModel: profile.requestedModel,
      startedAt: new Date().toISOString(), headersAt: null, completedAt: '', status: null, serverId: null, problem: null,
      node: process.version, undici: process.versions.undici ?? null };
    const headers: Record<string,string> = { 'Content-Type': 'application/json' };
    if (profile.kind === 'responses') headers['X-Client-Request-Id'] = attemptId;
    let body = '';
    let bodyBytes = 0;
    try {
      if (connection.kind === 'official') {
        const secret = connection.credential();
        if (!secret) throw Error('CREDENTIAL_UNAVAILABLE');
        headers.Authorization = 'Bearer ' + secret;
      }
      const send = connection.kind === 'official' ? fetch : connection.fetch;
      const response = await send(endpoint, { method: 'POST', redirect: 'error', headers, body: JSON.stringify(wire), signal });
      trace.headersAt = new Date().toISOString();
      trace.status = response.status;
      const serverId = response.headers.get('x-request-id') ?? response.headers.get('x-ds-trace-id');
      trace.serverId = serverId && /^[a-zA-Z0-9:_-]{1,160}$/.test(serverId) ? serverId : null;
      const reader = response.body?.getReader();
      if (reader) {
        const decoder = new TextDecoder();
        try {
          while (true) {
            const part = await reader.read();
            if (part.done) break;
            bodyBytes += part.value.byteLength;
            if (bodyBytes > 4 * 1024 * 1024) {
              trace.problem = 'RESPONSE_SIZE_LIMIT';
              await reader.cancel();
              break;
            }
            body += decoder.decode(part.value, { stream:true });
          }
          body += decoder.decode();
        } catch (error) { trace.problem = safeCause(error); if (trace.problem === 'TRANSPORT_UNKNOWN') trace.problem = 'RESPONSE_INCOMPLETE'; }
        finally { reader.releaseLock(); }
      }
      if (headers.Authorization && (body.includes(headers.Authorization.slice(7)) || trace.serverId?.includes(headers.Authorization.slice(7)))) {
        trace.serverId = null;
        body = ''; trace.problem = 'CREDENTIAL_REFLECTION';
      } else if (!response.ok) trace.problem = response.status === 429 ? 'RATE_LIMIT' : 'HTTP_ERROR';
    } catch (error) {
      trace.problem = safeCause(error);
      if (trace.headersAt && trace.problem === 'TRANSPORT_UNKNOWN') trace.problem = 'RESPONSE_INCOMPLETE';
    }
    trace.completedAt = new Date().toISOString();
    return { transportVersion: 1, source: connection.kind === 'official' ? 'official-provider' : 'simulated-provider', trace, body };
  };
}
