import { sceneSpec } from '@jiuxiao/scene';
import { companionFrame, acceptCompanionStudy, createStudyWindow } from './r3-companion.js';
import { ferrymanActivity, R3_RULE_VERSION } from './r3-world.js';
import { createHash, randomUUID } from 'node:crypto';
import { readFile } from 'node:fs/promises';
import { describe, expect, it, vi } from 'vitest';
import { ActionIntentSchema, type ActionIntent, type SaveEnvelope } from '@jiuxiao/contracts';
import { PROLOGUE_V11_CONTENT_PACK, PROLOGUE_V11_RULE_VERSION } from '@jiuxiao/content/prologue-v11';
import { createNpcMemoryJournal, prepareNpcMemoryTurn, prepareTurn, type AuthorizedRecallObservation } from '@jiuxiao/domain';
import { Hono } from 'hono';
import { mountGames } from '../routes/games.js';
import { approvedPlayerActions } from './approved-player-actions.js';
import { ENVOY, WAIT_FOR_ENVOY, recordPatrol } from './r3-world-social.js';
import { AuthoritativeGameService, selectGameRuntime, type GameRepository } from './authoritative-game.js';
import { worldView } from './player-world-view.js';
import frozen from './p1-prologue-plugin.js';
import { createPrologueV11ReviewPlugin } from './prologue-v11-review-plugin.js';
import { prepareTurnRuntime } from './turn-runtime.js';

const oldRuntime = prepareTurnRuntime(frozen);
const candidate = prepareTurnRuntime(createPrologueV11ReviewPlugin(frozen));
const owner = 'prologue-v11-review-owner';

function games(preferred = candidate) {
  const rows = new Map<string, SaveEnvelope>();
  const repo: GameRepository = {
    async getForOwner(requestedOwner, saveId) {
      return requestedOwner === owner ? structuredClone(rows.get(saveId) ?? null) : null;
    },
    async createForOwner(requestedOwner, save) {
      if (requestedOwner !== owner || rows.has(save.saveId)) return false;
      rows.set(save.saveId, structuredClone(save));
      return true;
    },
  };
  return {
    before: new AuthoritativeGameService(repo, oldRuntime),
    after: new AuthoritativeGameService(repo, preferred, [oldRuntime]),
  };
}

async function act(runtime: typeof candidate, save: SaveEnvelope, kind: ActionIntent['kind'], payload: Record<string, unknown>, key = randomUUID()) {
  const intent = ActionIntentSchema.parse({ saveId: save.saveId, actorId: save.state.playerId, branchId: 'root',
    expectedRevision: save.revision, idempotencyKey: key, kind, payload });
  const prepared = await prepareTurn({ intent, save, decide: runtime.rules.decide, reduce: runtime.rules.reduce });
  if (prepared.status !== 'prepared') throw new Error(JSON.stringify(prepared));
  return prepared;
}

async function createdSave(game: AuthoritativeGameService, key: string): Promise<SaveEnvelope> {
  const created = await game.create(owner, key, {});
  if (created.status !== 'created') throw new Error(created.status);
  return created.save;
}

describe('prologue-v1.1 isolated review candidate', () => {
  it('resolves mixed saves by version and exact candidate artifact without changing existing saves or creation keys', async () => {
    const { before, after } = games();
    const legacy = await createdSave(before, 'already-issued');
    expect(await after.create(owner, 'already-issued', {})).toMatchObject({ status: 'created', duplicate: true, save: legacy });
    const newer = await createdSave(after, 'newly-issued');
    const rawArtifact = await readFile(new URL('../../../../packages/content/src/canon-runtime-v1.1-candidate.json', import.meta.url));
    const digest = 'sha256:' + createHash('sha256').update(rawArtifact).digest('hex');
    expect(newer).toMatchObject({ schemaVersion: 3, ruleVersion: PROLOGUE_V11_RULE_VERSION, canonArtifactHash: digest });
    expect(selectGameRuntime(legacy, candidate, [oldRuntime])).toBe(oldRuntime);
    expect(selectGameRuntime(newer, candidate, [oldRuntime])).toBe(candidate);
    expect(selectGameRuntime({ ...newer, canonVersion: legacy.canonVersion }, candidate, [oldRuntime])).toBeUndefined();
    if (newer.schemaVersion !== 3) throw new Error('unexpected candidate envelope');
    expect(selectGameRuntime({ ...newer, canonArtifactHash: 'sha256:' + '0'.repeat(64) }, candidate, [oldRuntime])).toBeUndefined();
    expect(await after.read('different-owner', newer.saveId)).toEqual({ status: 'not_found' });
  });

  it('uses the ward only for new saves while preserving consumed inventory and event identity', async () => {
    const { before, after } = games();
    const legacy = await createdSave(before, 'legacy');
    const newer = await createdSave(after, 'newer');
    for (const [save, runtime, expected] of [[legacy, oldRuntime, 'clear_wounded'], [newer, candidate, 'clear']] as const) {
      const acquired = await act(runtime, save, 'acquire_item', { itemId: 'item_bishuifu', quantity: 1 });
      const hill = await act(runtime, acquired.save, 'move', { destinationId: 'loc_wangqitai' });
      const moved = await act(runtime, hill.save, 'move', { destinationId: 'subloc_reef_ledge' });
      const consumed = await act(runtime, moved.save, 'use_item', { itemId: 'item_bishuifu', targetId: 'subloc_reef_ledge' });
      expect(consumed.save.state.facts).toMatchObject({ inventory: [], effectFlags: ['effect_ward_water'] });
      const settled = runtime === candidate
        ? await act(runtime, consumed.save, 'free_text', { text: '赶走灰羽鸦' })
        : await act(runtime, consumed.save, 'combat', { targetId: 'npc_shuiyuya' });
      expect(settled.receipt.decision).toMatchObject({
        status: 'accepted', events: [{ type: 'combat.resolved', ruleVersion: save.ruleVersion, payload: { outcome: expected } },
          { type: 'quest.completed', ruleVersion: save.ruleVersion }],
      });
      expect(settled.save.state.facts).toMatchObject({ inventory: [], effectFlags: ['effect_ward_water'] });
      expect(settled.save.state.facts.injuryFlags).toEqual(expected === 'clear' ? [] : ['crow_scratch']);
    }
  });

  it('keeps an unarmed character wounded and continues enforcing retreat when a ward is active', async () => {
    const { after } = games();
    const fresh = await createdSave(after, 'candidate');
    const hill = await act(candidate, fresh, 'move', { destinationId: 'loc_wangqitai' });
    const moved = await act(candidate, hill.save, 'move', { destinationId: 'subloc_reef_ledge' });
    const unprepared = await act(candidate, moved.save, 'combat', { targetId: 'npc_shuiyuya' });
    expect(unprepared.save.state.facts.injuryFlags).toEqual(['crow_scratch']);

    const exhausted = { ...moved.save, state: { ...moved.save.state,
      facts: { ...moved.save.state.facts, stamina: 0, spiritStamina: 0, effectFlags: ['effect_ward_water'] } } };
    const retreat = await act(candidate, exhausted, 'combat', { targetId: 'npc_shuiyuya' });
    expect(retreat.receipt.decision).toMatchObject({ status: 'accepted', outcome: 'legal_failure', code: 'RULE_COMBAT_RETREAT' });
  });

  it('cannot rediscover a blocked crossing after combat cleared it without an observation', async () => {
    const start = await createdSave(games().after, 'combat-first');
    const ledge = await act(candidate, start, 'move', { destinationId: 'subloc_ferry_berm' });
    const combat = await act(candidate, ledge.save, 'combat', { targetId: 'npc_shuiyuya' });
    const ferry = await act(candidate, combat.save, 'move', { destinationId: 'loc_luhuadu' });
    const obsoleteQuestion = ActionIntentSchema.parse({ saveId: ferry.save.saveId, actorId: ferry.save.state.playerId,
      expectedRevision: ferry.save.revision, idempotencyKey: randomUUID(), kind: 'talk',
      payload: { npcId: 'npc_cenjiu', utterance: '这石头怎么办' } });
    expect(candidate.rules.decide(obsoleteQuestion, ferry.save)).toMatchObject({
      status: 'rejected', code: 'ENV_TARGET_ALREADY_RESOLVED', revision: ferry.save.revision,
    });
    const hill = await act(candidate, ferry.save, 'move', { destinationId: 'loc_wangqitai' });
    for (const [save, targetId] of [[ferry.save, 'obj_ferry'], [hill.save, 'obstacle_rockslide']] as const) {
      expect(save.state.facts.obstacleState).toBe('cleared');
      expect(save.state.facts.clues).not.toContain('clue_rockslide');
      const intent = ActionIntentSchema.parse({ saveId: save.saveId, actorId: save.state.playerId,
        branchId: 'root', expectedRevision: save.revision, idempotencyKey: randomUUID(), kind: 'observe',
        payload: { targetId, method: 'scan' } });
      expect(candidate.rules.decide(intent, save)).toMatchObject({ status: 'rejected', code: 'ENV_TARGET_ALREADY_RESOLVED' });
      expect(candidate.actionSuggestions?.(save).some(a => a.id === 'observe:' + targetId + ':scan')).toBe(false);
    }
    const hull = await act(candidate, ferry.save, 'observe', { targetId: 'obj_ferry', method: 'study' });
    expect(hull.save.state.facts.clues).toContain('clue_ferry_scrubbed');
  });

  it('projects and settles a recorded departure even while crows remain at the ferry', async () => {
    const start = await createdSave(games().after, 'absent');
    const save = { ...start, state: { ...start.state, facts: { ...start.state.facts, npcPresence: ['npc_shuiyuya'] } } };
    expect(worldView(save).presentNpcs.map(n => n.id)).toEqual(['npc_shuiyuya']);
    expect(candidate.actionSuggestions?.(save).some(a => a.id.startsWith('talk:npc_cenjiu'))).toBe(false);
    const intent = ActionIntentSchema.parse({ saveId: save.saveId, actorId: save.state.playerId, branchId: 'root',
      expectedRevision: save.revision, idempotencyKey: randomUUID(), kind: 'talk',
      payload: { npcId: 'npc_cenjiu', utterance: '有别的路吗' } });
    expect(candidate.rules.decide(intent, save)).toMatchObject({status: 'rejected', code: 'AUTH_NPC_ABSENT'});
  });

  it('owns one canonical label per clue and refuses the development plugin in production', () => {
    expect(PROLOGUE_V11_CONTENT_PACK.entries.filter(entry => entry.kind === 'clue').map(entry => [entry.id, entry.content.name]))
      .toEqual([
        ['clue_ferry_stuck', '渡槽淤浅'], ['clue_ferry_scrubbed', '船底芦籽'], ['clue_wrong_way', '舟具反捆'],
        ['clue_rockslide', '落石堵槽'], ['clue_crow_nest', '石缝新草'],
      ]);
    vi.stubEnv('NODE_ENV', 'production');
    try {
      expect(() => createPrologueV11ReviewPlugin(frozen)).toThrow('PROLOGUE_V11_REQUIRES_REVIEW_RUNTIME');
    } finally {
      vi.unstubAllEnvs();
    }
  });
});

describe('R3 isolated authority',()=>{
  const runtime=prepareTurnRuntime(createPrologueV11ReviewPlugin(frozen,true));
  it('applies the duty schedule to actions, scene and direct settlement without changing old saves',async()=>{
    const initial=await createdSave(games(runtime).after,'r3-duty');
    const absent={...initial,state:{...initial.state,facts:{...initial.state.facts,gameMinute:660}}};
    expect(initial.ruleVersion).toBe(R3_RULE_VERSION);
    expect(ferrymanActivity(659)).toBeTruthy();
    expect(ferrymanActivity(660)).toBeNull();
    expect(ferrymanActivity(780)).toBeTruthy();
    expect(worldView(absent).presentNpcs.map(n=>n.id)).not.toContain('npc_cenjiu');
    expect(runtime.actionSuggestions!(absent).some(a=>a.kind==='talk')).toBe(false);
    const intent=ActionIntentSchema.parse({saveId:absent.saveId,actorId:absent.state.playerId,expectedRevision:0,
      idempotencyKey:randomUUID(),kind:'talk',payload:{npcId:'npc_cenjiu',utterance:'这石头怎么办'}});
    expect(runtime.rules.decide(intent,absent)).toMatchObject({status:'rejected',code:'ENV_NPC_ABSENT'});
    expect(selectGameRuntime(initial,candidate)).toBeUndefined();
    const old=await createdSave(games().after,'old');
    expect(worldView({...old,state:{...old.state,facts:{...old.state.facts,gameMinute:660}}}).presentNpcs.map(n=>n.id)).toContain('npc_cenjiu');
  });
  it('restricts hearing and sight to public moments, rejects stale visual results',async()=>{
    const initial=await createdSave(games(runtime).after,'r3-sight');
    const talk=await act(runtime,initial,'talk',{npcId:'npc_cenjiu',utterance:'这石头怎么办'});
    if(talk.receipt.decision.status!=='accepted')throw Error('talk failed');
    const grant=runtime.rules.grantsForEvent(talk.receipt.decision.events[0]!);
    expect(grant[0]).toMatchObject({channel:'witnessed',memoryClass:'historical-event',authorizedFields:['summary']});
    expect(grant[0]?.authorizedFacts).toEqual({summary:'你问过落石挡道的事。'});
    const hill=await act(runtime,talk.save,'move',{destinationId:'loc_wangqitai'});
    if(hill.receipt.decision.status!=='accepted')throw Error('travel failed');
    expect(runtime.rules.grantsForEvent(hill.receipt.decision.events[0]!)).toEqual([]);
    const view=worldView(hill.save), spec=sceneSpec({...view,gameMinute:view.gameMinute!},hill.save.saveId,true);
    const frame=companionFrame(hill.save.saveId,view,spec,hill.receipt)!;
    expect(frame.visual.trigger).toBe('arrival');
    expect(frame.literature.knownFacts).not.toContain('private-name');
    expect(acceptCompanionStudy(frame,{verified:true,revisionKey:frame.revisionKey,subjects:frame.subjects})).toBe(true);
    expect(acceptCompanionStudy(frame,{verified:true,revisionKey:'previous',subjects:frame.subjects})).toBe(false);
    expect(acceptCompanionStudy(frame,{verified:true,revisionKey:frame.revisionKey,subjects:['npc_cenjiu']})).toBe(false);
    expect(acceptCompanionStudy(frame,null)).toBe(false);
    const result = {revisionKey:frame.revisionKey, subjects:frame.subjects, verified:true, assetId:'fixture:lookout'};
    const later = {...frame,revisionKey:'new-stand'};
    let release!: (value:typeof result) => void;
    const delayed = new Promise<typeof result>(resolve => {release=resolve;});
    const window = createStudyWindow(async request => request === frame ? delayed : {...result,revisionKey:request.revisionKey});
    const first = window.update(frame);
    await window.update(later);
    release(result);
    await first;
    expect(window.assetFor(frame)).toBeNull();
    expect(window.assetFor(later)).toBe(result.assetId);
    window.close();
    expect(window.assetFor(later)).toBeNull();
    const stalled=createStudyWindow(()=>new Promise(()=>{}),5);
    await stalled.update(frame);
    expect(stalled.assetFor(frame)).toBeNull();
    const failed=createStudyWindow(async()=>{throw new Error('offline');});
    await failed.update(frame);
    expect(failed.assetFor(frame)).toBeNull();
    const native=createStudyWindow();
    await native.update(frame);
    expect(native.assetFor(frame)).toBeNull();
  });
});

describe('playable R3 ferry patrol', () => {
  const runtime = prepareTurnRuntime(createPrologueV11ReviewPlugin(frozen,true));
  it('keeps an earlier R3 memory policy and its old saves independently playable', async () => {
    const legacy = prepareTurnRuntime(createPrologueV11ReviewPlugin(frozen,true,true));
    const old = await createdSave(games(legacy).after,'old-r3');
    expect(selectGameRuntime(old,runtime,[legacy])).toBe(legacy);
    expect(old.memoryPolicyVersion).toBe('r3-valley-memory-v1');
    const heard = await act(legacy,old,'talk',{npcId:'npc_cenjiu',utterance:'这石头怎么办'});
    expect(heard.save.state.facts.r3Patrol).toBeUndefined();
    expect(approvedPlayerActions(heard.save).some(a=>a.id==='wait:envoy')).toBe(false);
  });
  it('commits a source conversation, carries it through three shifts, and recalls only the authorized report over HTTP',async () => {
    let save = await createdSave(games(runtime).after,'three-place-patrol');
    let journal = createNpcMemoryJournal(save.saveId,0);
    const evidence: AuthorizedRecallObservation[] = [];
    const repo: GameRepository = {
      getForOwner: async (who,id) => who === owner && id === save.saveId ? structuredClone(save) : null,
      createForOwner: async () => false,
    };
    const app = new Hono();
    mountGames(app,new AuthoritativeGameService(repo,runtime),{resolveOwnerId:async () => owner},undefined,{
      reader:async(who,id,npc,_cursor,_limit,revision) => ({items:evidence.filter(e =>
        who===owner && id===e.saveId && e.npcId===npc && e.eventRevision<=revision!),nextCursor:null})
    });
    const recallPath = (npc:string,subject:string) => '/api/games/'+save.saveId+'/npcs/'+npc+
      '/memory-recall?utterance='+encodeURIComponent('你还记得'+subject+'？')+'&revision='+save.revision;
    const prior = async (npc:string,subject:string) => (await app.request(recallPath(npc,subject))).json();
    const turn = async (kind:ActionIntent['kind'],payload:Record<string,unknown>) => {
      const key = ('00000000-0000-4000-8000-'+String(save.revision+1).padStart(12,'0')) as ReturnType<typeof randomUUID>;
      const settled = await act(runtime,save,kind,payload,key);
      if (settled.receipt.decision.status !== 'accepted') throw Error(JSON.stringify(settled.receipt.decision));
      const {events} = settled.receipt.decision;
      const memory = prepareNpcMemoryTurn({journal,saveId:save.saveId,beforeRevision:save.revision,afterRevision:settled.save.revision,
        observedAtMinute:Number(settled.save.state.facts.gameMinute),events,grantsForEvent:runtime.rules.grantsForEvent,
        policyForNpc:npc => runtime.rules.policyForNpc(npc,save)});
      journal=memory.journal;
      evidence.push(...memory.authorizedObservations.map(row=>({...row,supersessions:[]})));
      save=JSON.parse(JSON.stringify(settled.save));
      return events;
    };
    const text = (value:string) => turn('free_text',{text:value});
    expect(await prior(ENVOY,'落石')).toEqual({recall:null});
    const [source] = await text('对岑九说：这石头怎么办');
    expect(await prior('npc_cenjiu','落石')).toMatchObject({basis:'direct-exchange',sourceEventId:source!.id,confidence:1});
    await turn('move',{destinationId:'subloc_ferry_berm'});
    await turn('combat',{targetId:'npc_shuiyuya'});
    await turn('quest',{questId:'quest_first_clearance',choiceId:'claim_reward'});
    await turn('move',{destinationId:'loc_luhuadu'});
    expect(approvedPlayerActions(save).some(a => a.text === WAIT_FOR_ENVOY)).toBe(true);
    const beforeDawn=structuredClone(save);
    // The seed is fixed by save and source event. Missed conversations retry the following dawn.
    for(let attempt=0; attempt<12 && !evidence.some(e=>e.npcId===ENVOY);attempt++) await text(WAIT_FOR_ENVOY);
    expect(worldView(save).talkableNpcs?.map(n=>n.id)).toContain(ENVOY);
    const handoff = evidence.find(e=>e.npcId===ENVOY)!;
    const event = {id:handoff.eventId,saveId:save.saveId,source:'RULES' as const,ruleVersion:save.ruleVersion,
      type:'r3.patrol.waited',branchId:'root' as const,beforeRevision:beforeDawn.revision,afterRevision:beforeDawn.revision+1,
      occurredAt:'2026-12-02T00:00:00.000Z',payload:{stateDelta:{timeChange:Number(save.state.facts.gameMinute)-Number(beforeDawn.state.facts.gameMinute),
        locationChange:null,factChanges:[]}}};
    expect(recordPatrol(event,beforeDawn).payload).toHaveProperty('r3Report');
    const withoutFerryman = {...beforeDawn,state:{...beforeDawn.state,facts:{...beforeDawn.state.facts,npcPresence:[]}}};
    expect(recordPatrol(event,withoutFerryman).payload).not.toHaveProperty('r3Report');
    if(beforeDawn.schemaVersion!==3) throw Error('v3 expected');
    const forgot = {...beforeDawn,memoryMode:'forgetting' as const,state:{...beforeDawn.state,facts:{...beforeDawn.state.facts,
      r3Patrol:{...(beforeDawn.state.facts.r3Patrol as Record<string,unknown>),seen:100}}}};
    expect(recordPatrol(event,forgot).payload).not.toHaveProperty('r3Report');
    const expected={basis:'reported',sourceNpcId:'npc_cenjiu',sourceEventId:source!.id,confidence:.8};
    expect(await prior(ENVOY,'落石')).toMatchObject(expected);
    expect(await prior(ENVOY,'来历')).toMatchObject({basis:'uncertain'});
    expect(await prior(ENVOY,'姓名')).toMatchObject({basis:'uncertain'});
    await text('对分舵查渡人说：今日往哪里走');
    for(const place of ['loc_wangqitai','loc_zheguiping']){
      await turn('move',{destinationId:place});
      expect(await prior(ENVOY,'落石')).toEqual({recall:null});
      await text(WAIT_FOR_ENVOY);
      expect(worldView(save)).toMatchObject({place:{id:place},talkableNpcs:[{id:ENVOY}]});
      expect(await prior(ENVOY,'落石')).toMatchObject(expected);
      expect(await prior('npc_cenjiu','落石')).toEqual({recall:null});
    }
    expect(evidence.filter(row=>row.npcId===ENVOY && row.authorizedFacts.sourceEventId===source!.id)).toHaveLength(1);
    expect((await app.request(recallPath(ENVOY,'落石')+'&branchId=other')).status).toBe(409);
    if(save.schemaVersion!==3)throw Error('v3 expected');
    save={...save,branchId:'side',parentBranchId:'root',forkRevision:save.revision};
    expect(await prior(ENVOY,'落石')).toEqual({recall:null});
  });
});
