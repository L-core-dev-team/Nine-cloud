import type { Hono } from 'hono';
import type { CloudSaveRouteAuth } from './saves.js';
import { isClarificationId } from './turn-http.js';
import { playerReceipt } from '../services/player-world-view.js';
import { narrationStatus, type NarrativePublicationRepository } from '../services/narrative-publication-repository.js';

const notFound = { code: 'NOT_FOUND' } as const;

/** Owner identity comes from the verified session. Requests read existing work only. */
export function mountNarrativePublications(app: Hono, auth: CloudSaveRouteAuth, repository: NarrativePublicationRepository) {
  for (const [path, kind] of [
    ['/api/games/:saveId/presentations', 'history'],
    ['/api/games/:saveId/receipts/:key/presentation', 'presentation'],
    ['/api/games/:saveId/sources/:key', 'source'],
    ['/api/games/:saveId/turns/:turnId/narration', 'narration'],
  ] as const) app.get(path, async c => {
    c.header('Cache-Control', 'private, no-store');
    c.header('Vary', 'Cookie, Authorization, X-Jiuxiao-Account');
    try {
      const owner = await auth.resolveOwnerId(c.req.raw);
      const expected = c.req.header('x-jiuxiao-account');
      if (!owner || (expected !== undefined && owner !== expected)) return c.json({ code: 'UNAUTHENTICATED' }, 401);
      const save = c.req.param('saveId');
      if (!save || save.length > 200) return c.json(notFound, 404);
      if (kind === 'history') {
        const cursor = c.req.query('beforeRevision');
        if (cursor !== undefined && (!/^\d{1,10}$/.test(cursor) || Number(cursor) > 2147483647)) {
          return c.json({ code: 'INVALID_CURSOR' }, 400);
        }
        const history = await repository.history(owner, save, cursor === undefined ? undefined : Number(cursor));
        if (!history) return c.json(notFound, 404);
        return c.json({
          ...history,
          items: history.items.map(item => ({ ...item, receipt: playerReceipt(item.receipt) })),
        });
      }
      const key = (kind === 'narration' ? c.req.param('turnId') : c.req.param('key')) ?? '';
      if (!key || key.length > 128 || (kind === 'narration' && !isClarificationId(key))) return c.json(notFound, 404);
      if (kind === 'source') {
        const source = await repository.source(owner, save, key);
        return source ? c.json(source) : c.json(notFound, 404);
      }
      const presentation = await repository.presentation(owner, save, key);
      if (!presentation) return c.json(notFound, 404);
      return c.json(kind === 'narration' ? narrationStatus(key, presentation) : presentation);
    } catch (error) {
      return c.json({ code: error instanceof Error && error.message === 'NARRATIVE_BODY_CORRUPT'
        ? 'NARRATIVE_BODY_CORRUPT' : 'NARRATIVE_UNAVAILABLE' }, 503);
    }
  });
}
