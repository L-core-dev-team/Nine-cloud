import { apiRequestUrl } from './api-url';

// This transport follows the existing cloud identity and URL boundary. Card routes
// also return arrays, 204 and binary data, so cloudRequest cannot consume them.
export class CardHttpError extends Error {
  constructor(readonly status: number, readonly code?: string) { super(`CARD_HTTP_${status}`); }
}
export type ParsedCardFile = { kind: string; format: string; document: Record<string, unknown> | null; name: string; warnings: string[]; assetRefs: string[] };
export type ImportItem = { id: string; filename: string; kind: string; error: string | null; sha256: string; parsed?: ParsedCardFile | null; duplicate?: boolean };
export type CardItem = { name?: string; id: string; import_id: string; parent_id: string | null; metadata: { source: string; notes: string; links: { importId: string; uri: string }[] }; parsed?: ParsedCardFile };
export type CardModelStatus = {mode:'synthetic'|'provider';available:boolean;reason?:string;choices?:CardModelStatus[];baseUrl?:string;binding?:string;model?:string;protocol?:string;contextWindow?:number;maxOutputTokens?:number;counting?:string;remainingCalls?:number};
export type SessionItem = { id: string; card_id: string; revision: number; title?:string; archived?:boolean; character_name?:string; members?:string[]; last_played?:string; previous_id?:string|null; fork_source?:string|null; fork_revision?:number|null; next_id?:string|null; request_count?:number; greeting?: string };
export type PersonaItem = { id: string; version_id: string; name: string; is_default: boolean };
export type GroupMember = {id:string;card_id:string;ordinal:number;display_name:string};
export type GroupHistoryItem = {key:string;action:string;resulting_revision:number;mode:string;selected:string[];ordinal:number;participant_id:string;body:string};
export type RecentRequest = RequestItem & { action: string; expected_revision: number };
export type HistoryItem = { key: string; action: string; narrative: string; resulting_revision: number };
export type RequestItem = { key: string; status: 'unknown' | 'pending' | 'completed' | 'failed'; error?: string | null; narrative?: string | null; resulting_revision?: number | null; expires_at?: string | null; model_snapshot?: CardModelStatus | null };

async function bytesBounded(response: Response, limit: number): Promise<Uint8Array> {
  if (!response.body) return new Uint8Array();
  const reader = response.body.getReader(), chunks: Uint8Array[] = [];
  let size = 0;
  try { while (true) { const part = await reader.read(); if (part.done) break; size += part.value.length; if (size > limit) { await reader.cancel(); throw new Error('CARD_RESPONSE_TOO_LARGE'); } chunks.push(part.value); } }
  finally { reader.releaseLock(); }
  const result = new Uint8Array(size); let offset = 0;
  for (const chunk of chunks) { result.set(chunk, offset); offset += chunk.length; }
  return result;
}
const object = (v: unknown): v is Record<string, unknown> => !!v && typeof v === 'object' && !Array.isArray(v);

export class CardImportClient {
  constructor(readonly owner: string, readonly signal?: AbortSignal) { if (!owner.trim()) throw new Error('AUTH_REQUIRED'); }
  private async request(path: string, method = 'GET', body?: unknown, kind: 'json' | 'empty' | 'binary' = 'json'): Promise<unknown> {
    const deadline = AbortSignal.timeout(35_000);
    const signal = this.signal ? AbortSignal.any([deadline, this.signal]) : deadline;
    const response = await fetch(apiRequestUrl(`/api/card-import${path}`), {
      method, credentials: 'include', cache: 'no-store', signal,
      headers: { 'x-jiuxiao-account': this.owner, ...(body === undefined ? {} : { 'content-type': 'application/json' }) },
      ...(body === undefined ? {} : { body: JSON.stringify(body) }),
    });
    const identity = await fetch(apiRequestUrl('/api/auth/session'), {credentials:'include',cache:'no-store',signal});
    const current = identity.ok ? await identity.json() as {account?:{id?:string}} : null;
    if (current?.account?.id !== this.owner) {
      // A write may already have committed before this separate identity check.
      throw new CardHttpError(401, method === 'GET' ? 'ACCOUNT_MISMATCH' : 'WRITE_IDENTITY_UNCONFIRMED');
    }
    if (!response.ok) {
      let data: unknown; try { data = JSON.parse(new TextDecoder().decode(await bytesBounded(response, 4096))); } catch { data = null; }
      const value = object(data) ? data.error : undefined;
      throw new CardHttpError(response.status, typeof value === 'string' && /^[A-Z_]{1,60}$/.test(value) ? value : undefined);
    }
    if (kind === 'empty') { if (response.status !== 204) throw new Error('INVALID_CARD_RESPONSE'); return; }
    // History can contain 100 long actions and responses. JSON escaping may
    // expand the wire representation beyond the original character counts.
    const bytes = await bytesBounded(response, path.includes('/backup?') ? 64*1024*1024 : kind === 'binary' ? 8 * 1024 * 1024 : (path.includes('/history?') || path.includes('/group-history?')) ? 32_000_000 : 4_000_000);
    if (kind === 'binary') return bytes;
    return JSON.parse(new TextDecoder('utf-8', { fatal: true }).decode(bytes)) as unknown;
  }
  private async list<T>(path: string): Promise<T[]> { const value = await this.request(path); if (!Array.isArray(value)) throw new Error('INVALID_CARD_RESPONSE'); return value as T[]; }
  private async item<T>(path: string, method = 'GET', body?: unknown): Promise<T> { const value = await this.request(path, method, body); if (!object(value)) throw new Error('INVALID_CARD_RESPONSE'); return value as T; }
  modelStatus() { return this.item<CardModelStatus>('/model'); }
  imports() { return this.list<ImportItem>('/imports'); }
  import(id: string) { return this.item<ImportItem>(`/imports/${encodeURIComponent(id)}`); }
  async upload(file: File, kind: 'card' | 'worldbook' | 'attachment') {
    if (!file.size || file.size > 8 * 1024 * 1024) throw new Error('FILE_SIZE');
    const bytes = new Uint8Array(await file.arrayBuffer()); let binary = '';
    for (let i = 0; i < bytes.length; i += 8192) binary += String.fromCharCode(...bytes.subarray(i, i + 8192));
    return this.item<ImportItem>('/imports', 'POST', { filename: file.name, kind, bytesBase64: btoa(binary), rightsConfirmed: true });
  }
  cards() { return this.list<CardItem>('/cards'); }
  async library(query:string,after?:string){const params=new URLSearchParams({q:query});if(after)params.set('after',after);const value=await this.item<{items:CardItem[];nextCursor:string|null}>(`/library/page?${params}`);if(!Array.isArray(value.items)||!(value.nextCursor===null||typeof value.nextCursor==='string'))throw new Error('INVALID_CARD_RESPONSE');return value;}
  globalBooks(){return this.list<{import_id:string}>('/worldbooks/global');}
  setGlobal(id:string,enabled:boolean){return this.item<{id:string;enabled:boolean}>(`/worldbooks/${encodeURIComponent(id)}/global`,'PUT',{enabled});}
  replaceGlobal(oldId:string,newId:string){return this.item<{oldId:string;newId:string}>('/worldbooks/global/replace','POST',{oldId,newId});}
  editWorldbook(id:string,changes:Record<string,unknown>){return this.item<ImportItem>(`/imports/${encodeURIComponent(id)}/worldbook-versions`,'POST',{changes});}
  editCard(id:string,changes:Record<string,unknown>){return this.item<CardItem>(`/cards/${encodeURIComponent(id)}/versions`,'POST',{changes});}
  async exportCard(id:string,format:'v2'|'v3'|'png'){return await this.request(`/cards/${encodeURIComponent(id)}/export?format=${format}`,'GET',undefined,'binary') as Uint8Array;}
  card(id: string) { return this.item<CardItem>(`/cards/${encodeURIComponent(id)}`); }
  confirm(input: { importId: string; parentId: string | null; source: string; notes: string; links: { importId: string; uri: string }[] }) { return this.item<CardItem>('/cards', 'POST', input); }
  settings(id:string,patch:{title?:string;archived?:boolean}) {
    return this.item<{id:string}>(`/sessions/${encodeURIComponent(id)}/settings`,'PUT',patch);
  }
  backup(id:string,whole:boolean) {return this.item<Record<string,unknown>>('/sessions/'+encodeURIComponent(id)+'/backup?scope='+(whole?'whole':'lineage'));}
  previewBackup(file:unknown) {return this.item<{title:string;volumes:number;turns:number;files:number}>('/story-backups/preview','POST',file);}
  restoreBackup(file:unknown) {return this.item<{id:string}>('/story-backups/restore','POST',file);}
  branch(id:string,key:string,revision:number,title:string) {
    return this.item<{id:string}>(`/sessions/${encodeURIComponent(id)}/branch`,'POST',{key,revision,title});
  }
  continueVolume(id:string,revision:number) {
    return this.item<{id:string}>(`/sessions/${encodeURIComponent(id)}/continue`,'POST',{expectedRevision:revision});
  }
  sessions() { return this.list<SessionItem>('/sessions'); }
  personas() { return this.list<PersonaItem>('/personas'); }
  createSession(id: string, cardId: string, options: {personaVersionId?:string|null;greetingIndex:number;recursiveWorldbook:boolean}) { return this.item<SessionItem>('/sessions', 'POST', { id, cardId, ...options }); }
  createGroup(id:string,cardIds:string[],personaVersionId:string|null,recursiveWorldbook:boolean){return this.item<SessionItem>('/group-sessions','POST',{id,cardIds,personaVersionId,recursiveWorldbook});}
  group(id:string){return this.list<GroupMember>(`/sessions/${encodeURIComponent(id)}/group`);}
  groupStrategy(id:string){return this.item<{strategy:'manual'|'auto'}>(`/sessions/${encodeURIComponent(id)}/group-strategy`);}
  setGroupStrategy(id:string,strategy:'manual'|'auto'){return this.item<{strategy:'manual'|'auto'}>(`/sessions/${encodeURIComponent(id)}/group-strategy`,'PUT',{strategy});}
  groupHistory(id:string,after:number){return this.list<GroupHistoryItem>(`/sessions/${encodeURIComponent(id)}/group-history?after=${after}`);}
  groupAction(id:string,body:{idempotencyKey:string;expectedRevision:number;action:string;mode:'manual'|'auto'|'multi';participantIds:string[];requireAllSelected?:boolean;modelBinding?:string}){return this.item<RequestItem>(`/sessions/${encodeURIComponent(id)}/group-actions`,'POST',body);}
  requests(id:string) { return this.list<RecentRequest>(`/sessions/${encodeURIComponent(id)}/requests`); }
  session(id: string) { return this.item<SessionItem>(`/sessions/${encodeURIComponent(id)}`); }
  history(id: string, after: number) { return this.list<HistoryItem>(`/sessions/${encodeURIComponent(id)}/history?after=${after}`); }
  action(id: string, body: { idempotencyKey: string; expectedRevision: number; action: string; modelBinding?: string }) { return this.item<RequestItem>(`/sessions/${encodeURIComponent(id)}/actions`, 'POST', body); }
  requestStatus(id: string, key: string) { return this.item<RequestItem>(`/sessions/${encodeURIComponent(id)}/requests/${encodeURIComponent(key)}`); }
  recover(id: string, key: string) { return this.item<RequestItem>(`/sessions/${encodeURIComponent(id)}/requests/${encodeURIComponent(key)}/recover`, 'POST'); }
  async remove(type: 'imports' | 'cards' | 'sessions', id: string) { await this.request(`/${type}/${encodeURIComponent(id)}`, 'DELETE', undefined, 'empty'); }
  async original(id: string) { return await this.request(`/imports/${encodeURIComponent(id)}/original`, 'GET', undefined, 'binary') as Uint8Array; }
  /** Server-made JPEG thumbnail (immutable, privately cacheable). Read-only, so it uses the HTTP cache. */
  async thumbnail(id: string): Promise<Blob> {
    const deadline = AbortSignal.timeout(20_000);
    const signal = this.signal ? AbortSignal.any([deadline, this.signal]) : deadline;
    const response = await fetch(apiRequestUrl(`/api/card-import/imports/${encodeURIComponent(id)}/thumbnail`), {
      credentials: 'include', cache: 'default', signal,
      headers: { 'x-jiuxiao-account': this.owner },
    });
    if (!response.ok) {
      let data: unknown; try { data = JSON.parse(new TextDecoder().decode(await bytesBounded(response, 4096))); } catch { data = null; }
      const value = object(data) ? data.error : undefined;
      throw new CardHttpError(response.status, typeof value === 'string' && /^[A-Z_]{1,60}$/.test(value) ? value : undefined);
    }
    if (!(response.headers.get('content-type') ?? '').startsWith('image/jpeg')) throw new CardHttpError(415, 'THUMBNAIL_UNAVAILABLE');
    return new Blob([await bytesBounded(response, 1024 * 1024) as BlobPart], { type: 'image/jpeg' });
  }
}

export function cardError(error: unknown): string {
  if (error instanceof CardHttpError) {
    const messages: Record<string, string> = {
      MODEL_OUTCOME_UNKNOWN:'此卷仍有供应商结果待核实，暂时不能分叉、续卷或制作可恢复备份。请保留原请求键。',
      INVALID_STORY_BACKUP:'备份版本、完整性或故事引用不符合要求。仅支持完整故事备份。', STORY_BACKUP_TOO_LARGE:'备份超过 64 MiB，请选择分支单线备份。',
      VOLUME_CONTINUED:'本卷已续写，请进入续卷继续。',
      SESSION_LIMIT: '此会话已达上限，历史仍可阅读。请新建会话继续游玩。',
      MODEL_PROVIDER_FAILED:'供应商调用未完成，不会自动重试；请保留原请求标识。', MODEL_CONTEXT_LIMIT:'必要上下文超过模型预算，未发送模型请求。', MODEL_NOT_AUTHORIZED:'此账号没有宿主模型使用资格。', MODEL_APPROVAL_REQUIRED:'外部模型调用待授权。', MODEL_APPROVAL_EXPIRED:'外部模型调用授权已过期。', MODEL_CREDENTIAL_MISSING:'本机宿主尚未配置凭据。', MODEL_CONFIG_INVALID:'本机模型配置缺失或无效。', MODEL_BINDING_CHANGED:'模型配置已变化，请重新读取会话后确认。', MODEL_APPROVAL_CHANGED:'授权配置已变化，需由宿主重新确认。', MODEL_CALL_LIMIT:'获准调用次数已用尽。', MODEL_CONCURRENCY_LIMIT:'模型已有进行中的调用，请稍后主动提交。', GENERATION_EXPIRED:'请求已过期，未再生成。', WORLDBOOK_UNSUPPORTED_KEY:'该世界书包含暂不支持的关键词（包括正则），请修改后再试。', WORLDBOOK_UNSUPPORTED_FEATURE:'该世界书包含暂不支持的高级功能，请修改后再试。', WORLDBOOK_UNSUPPORTED_GROUP:'该世界书的分组设置暂不支持。', WORLDBOOK_RECURSION_LIMIT:'世界书递归超过安全限制，未生成回复。', GROUP_OUTPUT_INCOMPLETE:'严格多人回复缺少选中角色或含重复角色，本轮未保存。', GROUP_OUTPUT_INVALID:'模型回复的角色归属无法确认，未保存任何发言。', WRITE_IDENTITY_UNCONFIRMED: '操作后未能确认账号，请用原账号核对结果。', AUTH_REQUIRED: '请重新登录。', ACCOUNT_MISMATCH: '账号已变化，请重新打开角色卡。', ORIGIN_REJECTED: '请求来源不被允许。', NOT_FOUND: '资料不存在或不属于当前账号。', RESOURCE_IN_USE: '资料仍被其他卡片或版本引用，不能删除。', CONFIRMATION_CONFLICT: '该导入项已有不同的确认结果，请核对已有卡片。', MISSING_OR_DUPLICATE_ASSET: '请为每个资源地址选择对应的导入文件。', ATTACHMENT_NOT_FOUND: '绑定的附件不可用，请重新选择。', MODEL_NOT_CONFIGURED: '角色卡模型尚未配置。', REQUEST_PENDING: '此会话已有待处理请求；如原请求标识已丢失，目前无法在此页面恢复。', REVISION_CONFLICT: '会话已更新，请重新读取历史。', RATE_LIMITED: '请求过于频繁，请稍后再试。', IMPORT_QUOTA: '导入空间已满。', SESSION_QUOTA: '会话数量已达上限。', CARD_NOT_READY: '此文件无法确认为角色卡。' };
    return (error.code && messages[error.code]) || `请求未完成（${error.code || error.status}）。`;
  }
  return error instanceof Error && error.message === 'FILE_SIZE' ? '请选择不超过 8 MiB 的非空文件。' : '请求未完成，请检查网络后核对结果。';
}
