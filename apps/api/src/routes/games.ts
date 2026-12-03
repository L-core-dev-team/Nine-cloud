import { companionFrame } from '../services/r3-companion.js';
import { R3_RULE_VERSION, assertWorldMemory, testimony } from '../services/r3-world.js';
import { sceneSpec } from '@jiuxiao/scene';
import { TurnCommitOutcomeUnknown } from '../services/npc-memory-turn-transaction.js';
import type { StoryArchive } from '../services/story-archive.js';
import type { Hono } from 'hono';
import { ActionIntentSchema, TurnReceiptSchema, type TurnReceipt } from '@jiuxiao/contracts';
import { PROLOGUE_V1_CONTENT_PACK } from '@jiuxiao/content/p1-review-candidate';
import { readGameMinute } from '@jiuxiao/domain';
import { readJson, type CloudSaveRouteAuth } from './saves.js';
import { isClarificationId, serverTurnHttpResponse } from './turn-http.js';
import type { AuthoritativeGameService } from '../services/authoritative-game.js';
import { consumeAccountQuota } from '../services/account-rate-limit.js';
import { CloudCapacityError } from '../services/cloud-save-service.js';
import { NPC_MEMORY_RECALL_POLICY, resolveNpcMemoryRecall, type AuthorizedRecallPageReader } from '../services/npc-memory-recall.js';
import type { ServerTurnService } from '../services/server-turn.js';
import { playerReceipt, playerSave, worldView } from '../services/player-world-view.js';
import { SaveSchemaNotReadyError } from '../services/save-storage-contract.js';

export function mountGames(
  app: Hono,
  service: AuthoritativeGameService,
  auth: CloudSaveRouteAuth,
  turns?: ServerTurnService,
  memoryRecall?: { reader: AuthorizedRecallPageReader },
  storyArchive?: Pick<StoryArchive,'read'> & Partial<Pick<StoryArchive,'erase'>>,
  readReceipt?: (owner: string, saveId: string, key: string) => Promise<TurnReceipt | null>,
) {
  // Recovery is read-only. Absence is NOT proof that an in-flight turn was never sent.
  if (readReceipt) app.get('/api/games/:saveId/receipts/:key', async c => {
    const owner = await resolveOwner(c.req.raw, c.req.header('x-jiuxiao-account'), auth);
    if (!owner) return c.json({ code: 'UNAUTHENTICATED' }, 401);
    if (!/^[a-f\d]{8}(-[a-f\d]{4}){3}-[a-f\d]{12}$/i.test(c.req.param('key'))) return c.json({ code: 'INVALID_TURN' }, 400);
    try {
      const game = await service.read(owner, c.req.param('saveId'));
      if (game.status === 'not_found') return c.json({ code: 'NOT_FOUND' }, 404);
      const raw = await readReceipt(owner, game.save.saveId, c.req.param('key'));
      const receipt = raw ? TurnReceiptSchema.parse(raw) : null;
      if (receipt && (receipt.saveId !== game.save.saveId || receipt.idempotencyKey !== c.req.param('key'))) throw Error('INVALID_RECEIPT');
      c.header('Cache-Control', 'private, no-store');
      return c.json({ status: receipt ? 'confirmed' : 'unknown', receipt: receipt ? playerReceipt(receipt) : null, revision: game.save.revision });
    } catch { return c.json({ code: 'GAME_UNAVAILABLE' }, 503); }
  });
  app.get('/api/games/:saveId', async c => {
    const owner = await resolveOwner(c.req.raw, c.req.header('x-jiuxiao-account'), auth);
    if (!owner) return c.json({ code: 'UNAUTHENTICATED' }, 401);
    try {
      const result = await service.read(owner, c.req.param('saveId'));
      if (result.status === 'not_found') return c.json({ code: 'NOT_FOUND' }, 404);
      c.header('Cache-Control', 'no-store');
      return c.json({ save: playerSave(result.save), characterProfile: result.characterProfile,
        latestReceipt: result.latestReceipt ? playerReceipt(result.latestReceipt) : null,
        opening: result.opening, scene: result.scene, worldView: worldView(result.save) });
    } catch (error) {
      if (error instanceof SaveSchemaNotReadyError) return c.json({ code: 'SAVE_SCHEMA_NOT_READY' }, 503);
      return c.json({ code: 'GAME_UNAVAILABLE' }, 503);
    }
  });

  app.get('/api/games/:saveId/canon', async c => {
    const owner = await resolveOwner(c.req.raw, c.req.header('x-jiuxiao-account'), auth);
    if (!owner) return c.json({ code: 'UNAUTHENTICATED' }, 401);
    try {
      const canon = await service.readCandidateCanon(owner, c.req.param('saveId'));
      if (!canon) return c.json({ code: 'NOT_FOUND' }, 404);
      c.header('Cache-Control', 'private, no-store');
      return c.json(canon);
    } catch { return c.json({ code: 'CANON_UNAVAILABLE' }, 503); }
  });

  app.get('/api/games/:saveId/view', async c => {
    const owner = await resolveOwner(c.req.raw, c.req.header('x-jiuxiao-account'), auth);
    if (!owner) return c.json({ code: 'UNAUTHENTICATED' }, 401);
    try {
      const game = await service.read(owner, c.req.param('saveId'));
      if (game.status === 'not_found') return c.json({ code: 'NOT_FOUND' }, 404);
      c.header('Cache-Control', 'no-store');
      const view = worldView(game.save);
      // This seed is for presentation only and is derived from an already public save ID.
      const known = new Set(view.knownFacts.map(fact => fact.id));
      const factExcerpts = Object.fromEntries(PROLOGUE_V1_CONTENT_PACK.entries.flatMap(entry =>
        entry.kind === 'clue' && known.has(entry.id) ? [[entry.id, entry.content.text]] : []));
      const frame = view.gameMinute === null ? null :
        sceneSpec({ ...view, visibleFlock: Array.isArray(game.save.state.facts.npcPresence) &&
          game.save.state.facts.npcPresence.includes('npc_shuiyuya') &&
          (view.place.id === 'loc_luhuadu' || (view.place.id === 'loc_wangqitai' && known.has('clue_rockslide'))),
          obstacleCleared: view.quest.length > 0 && game.save.state.facts.obstacleState === 'cleared', gameMinute: view.gameMinute }, game.save.saveId, view.r3World === true);
      return c.json({...view,factExcerpts,sceneSpec:frame,...(frame && view.r3World ? {
        companion:companionFrame(game.save.saveId,view,frame,game.latestReceipt)
      }:{})});
    } catch (error) {
      if (error instanceof SaveSchemaNotReadyError) return c.json({ code: 'SAVE_SCHEMA_NOT_READY' }, 503);
      return c.json({ code: 'GAME_UNAVAILABLE' }, 503);
    }
  });

  if(storyArchive?.erase) app.delete('/api/games/:saveId/story',async c=>{
    const owner=await resolveOwner(c.req.raw,c.req.header('x-jiuxiao-account'),auth);
    if(!owner)return c.json({code:'UNAUTHENTICATED'},401);
    const body=await readJson(c.req.raw);
    if(!body.ok || !body.value || typeof body.value!=='object' || !('confirm' in body.value) || body.value.confirm!=='erase-prose' ||
      !('revision' in body.value) || typeof body.value.revision!=='number' || !Number.isSafeInteger(body.value.revision) || body.value.revision<0)
      return c.json({code:'INVALID_ERASURE'},400);
    const revision=body.value.revision;
    const status=await storyArchive.erase!(owner,c.req.param('saveId'),revision);
    c.header('Cache-Control','private, no-store');
    if(status==='erased')return c.json({erasedThrough:revision});
    if(status==='conflict')return c.json({code:'REVISION_CONFLICT'},409);
    return c.json({code:'NOT_FOUND'},404);
  });

  app.get('/api/games/:saveId/story', async c => {
    const owner=await resolveOwner(c.req.raw,c.req.header('x-jiuxiao-account'),auth);
    if(!owner)return c.json({code:'UNAUTHENTICATED'},401);
    if(!storyArchive)return c.json({code:'STORY_HISTORY_DISABLED'},503);
    const raw=c.req.query('before');const before=raw===undefined?undefined:Number(raw);
    if(before!==undefined&&(!Number.isSafeInteger(before)||before<0))return c.json({code:'INVALID_STORY_CURSOR'},400);
    try {
      const result=await service.read(owner,c.req.param('saveId'));
      if(result.status==='not_found')return c.json({code:'NOT_FOUND'},404);
      c.header('Cache-Control','no-store');
      const history = await storyArchive.read(owner, result.save.saveId, result.save.revision, before);
      return c.json({ ...history, items: history.items.map(item => ({ ...item, receipt: playerReceipt(item.receipt) })) });
    }catch{return c.json({code:'STORY_UNAVAILABLE'},503);}
  });

  app.get('/api/games/:saveId/action-suggestions', async c => {
    const owner = await resolveOwner(c.req.raw, c.req.header('x-jiuxiao-account'), auth);
    if (!owner) return c.json({ code: 'UNAUTHENTICATED' }, 401);
    try {
      const result = await service.actionSuggestions(owner, c.req.param('saveId'));
      if (result.status === 'rules_not_ready') return c.json({ code: 'RULES_NOT_READY' }, 503);
      if (result.status === 'not_found') return c.json({ code: 'NOT_FOUND' }, 404);
      return c.json(result);
    } catch {
      return c.json({ code: 'GAME_UNAVAILABLE' }, 503);
    }
  });

  // P4: read-only authorized memory recall. It never writes state, grants, or receipts.
  if (memoryRecall) app.get('/api/games/:saveId/npcs/:npcId/memory-recall', async c => {
    const owner = await resolveOwner(c.req.raw, c.req.header('x-jiuxiao-account'), auth);
    if (!owner) return c.json({ code: 'UNAUTHENTICATED' }, 401);
    if (!await consumeAccountQuota(owner, 'recall', 60, 3_600_000)) return c.json({ code: 'RATE_LIMITED' }, 429);
    const npcId = c.req.param('npcId');
    if (!npcId.trim() || npcId.length > 200) return c.json({ code: 'NOT_FOUND' }, 404);
    const utterance = c.req.query('utterance');
    if (typeof utterance !== 'string' || !utterance.trim() || utterance.length > 8_000) return c.json({ recall: null });
    try {
      const game = await service.read(owner, c.req.param('saveId'));
      if (game.status === 'not_found') return c.json({ code: 'NOT_FOUND' }, 404);
      if (!worldView(game.save).presentNpcs.some(npc => npc.id === npcId)) return c.json({ recall: null });
      // P4 plan B (2026-10-10): v2 forgetting saves answer through the decay gate.
      // Old v1-artifact forgetting saves cannot upgrade (pinned at creation), so
      // they are still refused honestly instead of silently degrading.
      if ('memoryMode' in game.save && game.save.memoryMode === 'forgetting'
        && game.save.memoryPolicy.retrievalVersion !== NPC_MEMORY_RECALL_POLICY.retrievalVersion) {
        return c.json({ code: 'RECALL_MODE_UNAVAILABLE' }, 503);
      }
      const save = game.save;
      // The current committed revision is the recall boundary. The read is a partial
      // TurnReceipt projection; resolveNpcMemoryRecall only consumes these fields.
      if (save.schemaVersion === 3 && save.branchId !== 'root') return c.json({recall:null});
      const requestedBranch = c.req.query('branchId');
      if (requestedBranch !== undefined && requestedBranch !== 'root') return c.json({code:'GAME_CHANGED'},409);
      const receipt = {
        saveId: save.saveId, branchId: 'root' as const, resultingRevision: save.revision,
        ...(save.schemaVersion === 1 ? {} : { clockMinute: readGameMinute(save.state) }),
      } as TurnReceipt;
      const r3 = save.ruleVersion === R3_RULE_VERSION;
      if (r3 && c.req.query('revision') !== undefined && c.req.query('revision') !== String(save.revision))
        return c.json({ code: 'GAME_CHANGED' }, 409);
      if (r3 && save.schemaVersion===3) assertWorldMemory(save);
      const recall = await resolveNpcMemoryRecall({ reader: memoryRecall.reader, ownerId: owner, save, receipt, npcId, utterance, ...(r3 ? {boundary:'after-commit' as const} : {}) });
      if (r3) {
        c.header('Cache-Control','private, no-store');
        const evidence = recall?.kind === 'evidence' && recall.recall.status === 'complete' ? recall.recall : null;
        const facts = evidence?.authorizedFacts;
        const line = facts?.summary;
        const identity = {revision:save.revision, branchId:save.schemaVersion===3?save.branchId:'root'};
        if (typeof line !== 'string' || !evidence) return c.json({...identity,basis:'uncertain',
          reply:recall?.kind === 'deterministic' ? recall.text : '一时记不真切。'});
        if (recall?.kind === 'evidence' && recall.provenance) return c.json({...identity,reply:line,...recall.provenance});
        const direct = line === testimony('obstacle_rockslide') || line === testimony('player_warning');
        return c.json({...identity,reply:line,basis:direct ? 'direct-exchange' : 'witnessed',confidence:1,sourceEventId:evidence.eventId});

      }
      return c.json({ recall });
    } catch (error) {
      if (error instanceof SaveSchemaNotReadyError) return c.json({ code: 'SAVE_SCHEMA_NOT_READY' }, 503);
      return c.json({ code: 'GAME_UNAVAILABLE' }, 503);
    }
  });

  if (turns) app.post('/api/games/:saveId/turns', async c => {
    const owner = await resolveOwner(c.req.raw, c.req.header('x-jiuxiao-account'), auth);
    if (!owner) return c.json({ code: 'UNAUTHENTICATED' }, 401);
    if (!await consumeAccountQuota(owner, 'turn', 30, 60_000)) return c.json({ code: 'RATE_LIMITED' }, 429);
    const body = await readJson(c.req.raw, 65_536);
    if (!body.ok) return c.json({ code: body.status === 413 ? 'REQUEST_TOO_LARGE' : 'INVALID_TURN' }, body.status);
    const value = body.value as Record<string, unknown> | null;
    if (!value || typeof value !== 'object' || Array.isArray(value)
      || Object.keys(value).some(key => !['text', 'expectedRevision', 'idempotencyKey', 'clarificationOf', 'requestNarrative', 'evidence'].includes(key))
      || typeof value.text !== 'string' || !value.text.trim() || value.text.length > 8_000
      || !Number.isSafeInteger(value.expectedRevision) || (value.expectedRevision as number) < 0
      || typeof value.idempotencyKey !== 'string'
      || (value.clarificationOf !== undefined && !isClarificationId(value.clarificationOf))
      || (value.requestNarrative !== undefined && typeof value.requestNarrative !== 'boolean')) {
      return c.json({ code: 'INVALID_TURN' }, 400);
    }
    try {
      const game = await service.read(owner, c.req.param('saveId'));
      if (game.status === 'not_found') return c.json({ code: 'NOT_FOUND' }, 404);
      const intent = ActionIntentSchema.safeParse({
        kind: 'free_text',
        saveId: game.save.saveId,
        actorId: game.save.state.playerId,
        // P2 gameplay currently supports only the root branch in ActionIntentSchema.
        branchId: 'root',
        expectedRevision: value.expectedRevision,
        idempotencyKey: value.idempotencyKey,
        ...(value.clarificationOf ? { clarificationOf: value.clarificationOf } : {}),
        ...(value.evidence === undefined ? {} : { evidence: value.evidence }),
        payload: { text: value.text },
      });
      if (!intent.success) return c.json({ code: 'INVALID_TURN' }, 400);
      const result = await turns.execute(owner, intent.data, value.requestNarrative !== false, c.req.raw.signal);
      const response = serverTurnHttpResponse(result);
      return c.json(response.body, response.status);
    } catch (error) {
      if (error instanceof TurnCommitOutcomeUnknown) {
        return c.json({ code: 'TURN_COMMIT_OUTCOME_UNKNOWN', saveId: error.saveId,
          requestKey: error.requestKey, recovery: 'query_original_receipt' }, 503);
      }
      if (error instanceof SaveSchemaNotReadyError) return c.json({ code: 'SAVE_SCHEMA_NOT_READY' }, 503);
      return c.json({ code: 'TURN_UNAVAILABLE' }, 503);
    }
  });

  app.post('/api/games', async c => {
    const owner = await resolveOwner(c.req.raw, c.req.header('x-jiuxiao-account'), auth);
    if (!owner) return c.json({ code: 'UNAUTHENTICATED' }, 401);
    const body = await readJson(c.req.raw, 16_384);
    if (!body.ok) return c.json({ code: 'INVALID_GAME' }, body.status);
    const value = body.value as Record<string, unknown> | null;
    if (!value || typeof value !== 'object' || Array.isArray(value)
      || Object.keys(value).some(key => !['idempotencyKey', 'choices'].includes(key))
      || typeof value.idempotencyKey !== 'string' || !/^\w[\w-]{7,199}$/.test(value.idempotencyKey)
      || !value.choices || typeof value.choices !== 'object' || Array.isArray(value.choices)) {
      return c.json({ code: 'INVALID_GAME' }, 400);
    }
    try {
      const result = await service.create(owner, value.idempotencyKey, value.choices as Record<string, unknown>);
      if (result.status === 'rules_not_ready') return c.json({ code: 'RULES_NOT_READY' }, 503);
      if (result.status === 'invalid_character_profile') return c.json({ code: 'INVALID_CHARACTER_PROFILE' }, 400);
      if (result.status === 'invalid_memory_mode') return c.json({ code: 'INVALID_MEMORY_MODE' }, 400);
      if (result.status === 'conflict') return c.json({ code: 'IDEMPOTENCY_CONFLICT' }, 409);
      return c.json({ ...result, save: playerSave(result.save), worldView: worldView(result.save) }, result.duplicate ? 200 : 201);
    } catch (error) {
      if (error instanceof CloudCapacityError) return c.json({ code: 'CAPACITY_EXCEEDED' }, 413);
      if (error instanceof Error && error.message === 'DATA_POLICY_NOT_READY') return c.json({ code: 'DATA_POLICY_NOT_READY' }, 503);
      if (error instanceof SaveSchemaNotReadyError) return c.json({ code: 'SAVE_SCHEMA_NOT_READY' }, 503);
      return c.json({ code: 'GAME_UNAVAILABLE' }, 503);
    }
  });
}

async function resolveOwner(request: Request, expected: string | undefined, auth: CloudSaveRouteAuth): Promise<string | null> {
  let owner: string | null;
  try { owner = await auth.resolveOwnerId(request); } catch { owner = null; }
  return owner && owner.trim() && owner.length <= 200 && (expected === undefined || expected === owner) ? owner : null;
}
