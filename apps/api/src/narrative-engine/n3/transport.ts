import { createHash, randomUUID } from 'node:crypto';
import { hashData, hashText } from './settlement.js';
import type { WireProfile } from './provider-wire.js';

export interface TransportTrace {
  attemptId: string; fingerprint: string; endpoint: string; requestedModel: string;
  wireHash?: string;
  startedAt: string; headersAt: string | null; completedAt: string;
  status: number | null; serverId: string | null; problem: string | null;
  node: string; undici: string | null;
}
export interface ExchangeReply {
  transportVersion: 1;
  source: 'official-provider' | 'simulated-provider';
  trace: TransportTrace;
  body: string;
  capture?: {
    receivedBytes: number; prefixBytes:number; prefixSha256:string | null; prefixBase64:string | null;
    complete:boolean; decoding:'utf8' | 'invalid' | 'unavailable'; redacted:boolean;
  };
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
    const serialized=JSON.stringify(wire);
    const trace: TransportTrace = { attemptId, fingerprint: hashData(wire),wireHash:hashText(serialized), endpoint, requestedModel: profile.requestedModel,
      startedAt: new Date().toISOString(), headersAt: null, completedAt: '', status: null, serverId: null, problem: null,
      node: process.version, undici: process.versions.undici ?? null };
    const headers: Record<string,string> = { 'Content-Type': 'application/json' };
    if (profile.kind === 'responses') headers['X-Client-Request-Id'] = attemptId;
    let body = '';
    const limit = 4 * 1024 * 1024;
    const chunks:Buffer[] = [];
    let receivedBytes = 0;
    let prefixBytes = 0;
    let complete = false;
    let decoding: 'utf8' | 'invalid' | 'unavailable' = 'unavailable';
    try {
      if (connection.kind === 'official') {
        const secret = connection.credential();
        if (!secret) throw Error('CREDENTIAL_UNAVAILABLE');
        headers.Authorization = 'Bearer ' + secret;
      }
      const send = connection.kind === 'official' ? fetch : connection.fetch;
      const response = await send(endpoint, { method: 'POST', redirect: 'error', headers, body: serialized, signal });
      trace.headersAt = new Date().toISOString();
      trace.status = response.status;
      const serverId = response.headers.get('x-request-id') ?? response.headers.get('x-ds-trace-id');
      trace.serverId = serverId && /^[a-zA-Z0-9:_-]{1,160}$/.test(serverId) ? serverId : null;
      const reader = response.body?.getReader();
      if (reader) {
        try {
          while (true) {
            const part = await reader.read();
            if (part.done) { complete = true; break; }
            receivedBytes += part.value.byteLength;
            const prefix = part.value.subarray(0,limit-prefixBytes);
            if (prefix.length) chunks.push(Buffer.from(prefix));
            prefixBytes += prefix.length;
            if (receivedBytes > limit) {
              trace.problem = 'RESPONSE_SIZE_LIMIT';
              await reader.cancel();
              break;
            }
          }
        } catch (error) { trace.problem ??= safeCause(error); if (trace.problem === 'TRANSPORT_UNKNOWN') trace.problem = 'RESPONSE_INCOMPLETE'; }
        finally { reader.releaseLock(); }
      } else { complete = true; }
      const bytes = Buffer.concat(chunks,prefixBytes);
      try {
        body = new TextDecoder('utf-8',{fatal:true,ignoreBOM:true}).decode(bytes);
        decoding = 'utf8';
      } catch { decoding = 'invalid'; trace.problem ??= 'INVALID_UTF8'; }
      // Only a complete, checked payload is eligible for private raw-byte retention on a credentialed connection.
      const secret = headers.Authorization?.slice(7);
      if (secret && (!complete || bytes.includes(Buffer.from(secret)) || trace.serverId?.includes(secret))) {
        trace.serverId = null;
        body = ''; trace.problem = 'CREDENTIAL_REFLECTION';
      } else if (!response.ok && !trace.problem) trace.problem = response.status === 429 ? 'RATE_LIMIT' : 'HTTP_ERROR';
    } catch (error) {
      trace.problem = safeCause(error);
      if (trace.headersAt && trace.problem === 'TRANSPORT_UNKNOWN') trace.problem = 'RESPONSE_INCOMPLETE';
    }
    trace.completedAt = new Date().toISOString();
    const redacted = trace.problem === 'CREDENTIAL_REFLECTION';
    const bytes = Buffer.concat(chunks,prefixBytes);
    // PostgreSQL jsonb cannot represent an embedded NUL. The byte evidence still preserves this malformed envelope.
    if (body.includes('\0')) { body = ''; trace.problem ??= 'INVALID_ENVELOPE'; }
    const capture = {receivedBytes,prefixBytes:redacted ? 0 : prefixBytes,complete,decoding,redacted,
      prefixSha256:redacted ? null : createHash('sha256').update(bytes).digest('hex'),
      prefixBase64:redacted ? null : bytes.toString('base64')};
    return { transportVersion: 1, capture, source: connection.kind === 'official' ? 'official-provider' : 'simulated-provider', trace, body };
  };
}
