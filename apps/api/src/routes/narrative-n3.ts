import type { Hono } from 'hono';
import type { CloudSaveRouteAuth } from './saves.js';
import type { NarrativeN3Repository } from '../narrative-engine/n3/repository.js';

export function mountNarrativeN3(app: Hono, auth: CloudSaveRouteAuth,
  repository: Pick<NarrativeN3Repository, 'read' | 'archive' | 'invalidate'> & Partial<Pick<NarrativeN3Repository,'publicExperience'|'markRead'|'visibleObligationsAt'>>) {
  const path = '/api/games/:saveId/narrative/n3' as const;

  if (repository.markRead) app.post('/api/games/:saveId/experience/read',async c=>{
    const owner=await auth.resolveOwnerId(c.req.raw).catch(()=>null);
    if (!owner) return c.json({code:'UNAUTHENTICATED'},401);
    const record=await c.req.json().catch(()=>null);
    const uuid=/^[a-f\d]{8}(?:-[a-f\d]{4}){3}-[a-f\d]{12}$/i;
    if (!record || !uuid.test(record.turnId) || !uuid.test(record.publicationId) ||
        !/^sha256:[0-9a-f]{64}$/.test(record.contentHash) || !Number.isSafeInteger(record.codepoints) ||
        record.codepoints<0 || !Number.isSafeInteger(record.epoch) || record.epoch<0) return c.json({code:'INVALID_PROGRESS'},400);
    try {
      const accepted=await repository.markRead!(owner,c.req.param('saveId'),record.turnId,record.contentHash,record.codepoints,
        {epoch:record.epoch,id:record.publicationId});
      return accepted ? c.json({accepted:true}) : c.json({code:'PROGRESS_UNAVAILABLE'},409);
    } catch { return c.json({code:'EXPERIENCE_UNAVAILABLE'},503); }
  });
  if (repository.visibleObligationsAt) app.get('/api/games/:saveId/experience/obligations',async c=>{
    const owner=await auth.resolveOwnerId(c.req.raw).catch(()=>null);
    if (!owner) return c.json({code:'UNAUTHENTICATED'},401);
    const {branch,epoch,revision}=c.req.query();
    if (!branch || !/^\d{1,10}$/.test(epoch??'') || !/^\d{1,10}$/.test(revision??''))
      return c.json({code:'INVALID_SCOPE'},400);
    try {
      const items=await repository.visibleObligationsAt!(owner,c.req.param('saveId'),branch,Number(epoch),Number(revision));
      c.header('Cache-Control','no-store');
      return items ? c.json({branch,epoch:Number(epoch),throughRevision:Number(revision),items}) : c.json({code:'NOT_FOUND'},404);
    } catch { return c.json({code:'EXPERIENCE_UNAVAILABLE'},503); }
  });
  if (repository.publicExperience) app.get('/api/games/:saveId/experience',async c=>{
    const owner=await auth.resolveOwnerId(c.req.raw).catch(()=>null);
    if (!owner) return c.json({code:'UNAUTHENTICATED'},401);
    try {
      const experience=await repository.publicExperience!(owner,c.req.param('saveId'));
      c.header('Cache-Control','no-store');
      return experience ? c.json(experience) : c.json({code:'NOT_FOUND'},404);
    } catch { return c.json({code:'EXPERIENCE_UNAVAILABLE'},503); }
  });
  if (repository.publicExperience) app.get('/api/games/:saveId/experience/history',async c=>{
    const owner=await auth.resolveOwnerId(c.req.raw).catch(()=>null);
    if (!owner) return c.json({code:'UNAUTHENTICATED'},401);
    const {before,epoch}=c.req.query();
    if (!/^\d{1,10}$/.test(before??'') || !/^\d{1,10}$/.test(epoch??'')) return c.json({code:'INVALID_CURSOR'},400);
    try {
      const data=await repository.publicExperience!(owner,c.req.param('saveId'),Number(before));
      c.header('Cache-Control','no-store');
      if (!data || Number(epoch)!==data.scope.deletionEpoch) return c.json({code:'NOT_FOUND'},404);
      return c.json({scope:data.scope,revision:data.revision,story:data.story});
    } catch { return c.json({code:'EXPERIENCE_UNAVAILABLE'},503); }
  });
  app.get(`${path}/archive`, async c => {
    const owner = await auth.resolveOwnerId(c.req.raw).catch(() => null);
    if (!owner) return c.json({ code: 'UNAUTHENTICATED' }, 401);
    const cursor = c.req.query('before');
    const before = cursor === undefined ? 2147483648 : Number(cursor);
    if (!Number.isSafeInteger(before) || before < 0 || before > 2147483648) return c.json({ code: 'INVALID_CURSOR' }, 400);
    try {
      const items = await repository.archive(owner, c.req.param('saveId'), before);
      if (!items) return c.json({ code: 'NOT_FOUND' }, 404);
      c.header('Cache-Control', 'no-store');
      return c.json({ schemaVersion: 1, items, before: items.length === 20 ? items.at(-1)?.binding.afterRevision : null });
    } catch { return c.json({ code: 'NARRATIVE_UNAVAILABLE' }, 503); }
  });

  app.get(`${path}/:key`, async c => {
    const owner = await auth.resolveOwnerId(c.req.raw).catch(() => null);
    if (!owner) return c.json({ code: 'UNAUTHENTICATED' }, 401);
    const key = c.req.param('key');
    if (!/^[a-f\d]{8}(-[a-f\d]{4}){3}-[a-f\d]{12}$/iu.test(key)) return c.json({ code: 'INVALID_TURN' }, 400);
    try {
      const result = await repository.read(owner, c.req.param('saveId'), key);
      if (!result) return c.json({ code: 'NOT_FOUND' }, 404);
      c.header('Cache-Control', 'no-store');
      return c.json(result);
    } catch { return c.json({ code: 'NARRATIVE_UNAVAILABLE' }, 503); }
  });

  app.delete(`${path}/archive`, async c => {
    const owner = await auth.resolveOwnerId(c.req.raw).catch(() => null);
    if (!owner) return c.json({ code: 'UNAUTHENTICATED' }, 401);
    try {
      if (!await repository.invalidate(owner, c.req.param('saveId'))) return c.json({ code: 'NOT_FOUND' }, 404);
      c.header('Cache-Control', 'no-store');
      return c.body(null, 204);
    } catch { return c.json({ code: 'NARRATIVE_UNAVAILABLE' }, 503); }
  });
}
