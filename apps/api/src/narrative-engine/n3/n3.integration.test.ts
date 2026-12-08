import { randomUUID } from 'node:crypto';
import { writeFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { Pool } from 'pg';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import type { ActionIntent, TurnReceipt } from '@jiuxiao/contracts';
import { providerAdapter } from '@jiuxiao/domain/provider-narrative';
import { AuthoritativeGameService } from '../../services/authoritative-game.js';
import { PostgresCloudSaveRepository } from '../../services/postgres-cloud-save-repository.js';
import { createPostgresServerTurnRepository } from '../../services/postgres-server-turn.js';
import { ServerTurnService } from '../../services/server-turn.js';
import { prepareTurnRuntime } from '../../services/turn-runtime.js';
import { createN3TurnHost } from './host.js';
import { NarrativeN3Repository } from './repository.js';
import { fixtureProvider, installOfflineSchema, NarrativeN3Worker } from './runtime.js';
import { compileScene, emptyHistory } from './brief.js';
import { makeAuthorRequest } from './draft.js';
import { n1rPolicy, n3Policy } from './types.js';

const db = process.env.N3_TEST_DATABASE_URL;
const spec = db ? describe : describe.skip;

spec('N3 actual P1 rules, PostgreSQL and asynchronous presentation', () => {
  const pool = new Pool({ connectionString: db });
  const owner = 'n3-test-' + randomUUID();
  const other = 'n3-test-' + randomUUID();
  const narrative = new NarrativeN3Repository(pool, n3Policy, 'json-prose-v1', 500);
  let runtime: ReturnType<typeof prepareTurnRuntime>;
  let host: ReturnType<typeof createN3TurnHost>;
  let games: AuthoritativeGameService;
  beforeAll(async () => {
    const target = new URL(db!);
    if (!['127.0.0.1', '[::1]'].includes(target.hostname) || target.pathname !== '/jiuxiao_n3_test')
      throw Error('N3_TEST_DATABASE_REQUIRED');
    await installOfflineSchema(pool);
    const { loadTurnPlugin } = await import('../../../dist/services/turn-runtime.js');
    const plugin = await loadTurnPlugin(fileURLToPath(new URL('../../../dist/services/p1-prologue-plugin.js', import.meta.url)));
    if (!plugin) throw Error('P1_RULES_UNAVAILABLE');
    runtime = prepareTurnRuntime(plugin);
    host = createN3TurnHost(pool, runtime.rules, narrative);
    games = new AuthoritativeGameService(new PostgresCloudSaveRepository(pool), runtime);
    await pool.query('INSERT INTO auth_accounts(id,email) VALUES($1,$3),($2,$4)', [owner, other, owner + '@example.invalid', other + '@example.invalid']);
  });
  afterAll(() => pool.end());

  async function create() {
    const game = await games.create(owner, randomUUID(), { memoryMode: 'continue' });
    if (game.status !== 'created') throw Error(game.status);
    return game.save;
  }
  function action(saveId: string, revision: number, data: { kind: string; payload: object }) {
    return { ...data, saveId, actorId: 'player', expectedRevision: revision, branchId: 'root', idempotencyKey: randomUUID() } as ActionIntent;
  }
  const text = (text: string) => ({ kind: 'free_text', payload: { text } });
  async function execute(service: ServerTurnService, intent: ActionIntent, requested = true): Promise<TurnReceipt> {
    const result = await service.execute(owner, intent, requested);
    if (result.status !== 'accepted') throw Error(JSON.stringify({ status: result.status, ...(result.status === 'decision' ? { decision: result.receipt.decision } : {}) }));
    return result.receipt;
  }
  async function current(id: string) {
    const data = await games.read(owner, id);
    if (data.status !== 'ready') throw Error('GAME_MISSING');
    return data.save;
  }

  it('Omega preserves the complete person and original author bytes through publication and archive', async () => {
    const save = await create();
    const repo = new NarrativeN3Repository(pool, {...n3Policy,hardened:true}, 'plain-text-v2');
    const candidate = createN3TurnHost(pool,runtime.rules,repo);
    const receipt = await execute(candidate.service,{...action(save.saveId,save.revision,text('对岑九说：这石头怎么办')),actorId:save.state.playerId});
    const target = {save:save.saveId,turn:receipt.idempotencyKey};
    const original = '  潮水落了。\r\n潮水落了。\n';
    let calls = 0;
    const worker = new NarrativeN3Worker(repo,async request => {
      calls++;
      expect(request.data).toContain('一天一趟');
      expect(request.data).not.toContain('可信回执');
      expect(request.protocol).toBe('plain-text-v2');
      return {source:'offline-fixture',raw:{fixture:true},content:original,finish:'stop'};
    });
    await worker.drain(2,target);
    expect(calls).toBe(1);
    const view = await repo.read(owner,target.save,target.turn);
    expect(view?.state).toBe('PUBLISHED');
    expect(view?.artifact?.renderedProse).toBe(original);
    const stored=(await pool.query('SELECT manifest,wire_bytes,wire_kind FROM narrative_n3_private.wire_manifests WHERE save_id=$1 AND request_key=$2',[target.save,target.turn])).rows[0];
    const {hashText}=await import('./settlement.js');
    expect(stored.manifest).toMatchObject({bodyProtocol:'plain-text-v2',scope:{saveId:target.save,deletionEpoch:0},
      wireHash:hashText(stored.wire_bytes.toString('utf8'))});
    expect(stored.wire_kind).toBe('fixture-input');
    expect(stored.manifest.sources.some((ref:{kind:string})=>ref.kind==='content')).toBe(true);
    expect(view?.artifact?.normalization?.method).toBe('identity');
    expect((await repo.archive(owner,target.save,100))?.[0]?.artifact?.renderedProse).toBe(original);
    const hash = view!.artifact!.renderedHash!;
    expect(await repo.markRead(other,target.save,target.turn,hash,1)).toBe(false);
    expect(await repo.markRead(owner,target.save,target.turn,hash,3)).toBe(true);
    expect(await repo.markRead(owner,target.save,target.turn,hash,1)).toBe(true);
    expect((await pool.query('SELECT codepoints FROM narrative_n3_private.read_positions WHERE save_id=$1',[target.save])).rows[0].codepoints).toBe(3);
    expect(await repo.quarantineExpression(owner,target.save,target.turn,hash)).toBe(true);
    expect((await repo.read(owner,target.save,target.turn))?.artifact?.renderedProse).toBe(original);
    expect(await repo.invalidate(owner,target.save)).toBe(true);
    expect((await pool.query('SELECT * FROM narrative_n3_private.read_positions WHERE save_id=$1',[target.save])).rowCount).toBe(0);
  });

  it('withholds a captured draft after its exact expression source is quarantined',async()=>{
    const save=await create();
    const repo=new NarrativeN3Repository(pool,{...n3Policy,hardened:true},'plain-text-v2');
    const turn=createN3TurnHost(pool,runtime.rules,repo).service;
    const request=async(revision:number)=>execute(turn,{...action(save.saveId,revision,{kind:'cultivate',payload:{techniqueId:'tech_breath_basic',minutes:2}}),actorId:save.state.playerId});
    const first=await request(0);
    await new NarrativeN3Worker(repo,fixtureProvider).drain(1,{save:save.saveId,turn:first.idempotencyKey});
    const source=(await repo.read(owner,save.saveId,first.idempotencyKey))!.artifact!;
    const next=await request(1);
    const target={save:save.saveId,turn:next.idempotencyKey};
    const job=await repo.reserve(target);
    if (!job) throw Error('RESERVATION_MISSING');
    expect(job.brief.expression?.publicationHash).toBe(source.renderedHash);
    const author=repo.prepare(job);
    expect(await repo.start(job,author)).toBe(true);
    const reply=await fixtureProvider(author,new AbortController().signal,job.attempt);
    expect(await repo.receive(job,reply)).toBe(true);
    expect(await repo.quarantineExpression(owner,save.saveId,first.idempotencyKey,source.renderedHash!)).toBe(true);
    await repo.acknowledgeSettlement(job.attempt,job.attempt);
    expect(await repo.finishOne(target)).toBe(true);
    expect((await repo.read(owner,target.save,target.turn))?.state).toBe('WITHHELD');
    expect(await repo.reserve(target)).toBeNull();
    const stored=await pool.query('SELECT 1 FROM narrative_n3_private.omega_publications WHERE save_id=$1 AND request_key=$2',[target.save,target.turn]);
    expect(stored.rowCount).toBe(0);
  });

  it('preserves a provider refusal through the Omega worker without a second send', async () => {
    const save = await create();
    const repo = new NarrativeN3Repository(pool, {...n3Policy, hardened: true}, 'plain-text-v2');
    const receipt = await execute(createN3TurnHost(pool, runtime.rules, repo).service,
      {...action(save.saveId, save.revision, text('观察渡船')), actorId: save.state.playerId});
    const target = {save: save.saveId, turn: receipt.idempotencyKey};
    let sends = 0;
    const worker = new NarrativeN3Worker(repo, async () => {
      sends++;
      return {source: 'offline-fixture', raw: {refusal: 'fixture'}, content: '', finish: 'refusal'};
    });
    await worker.drain(2, target);
    const view = await repo.read(owner, target.save, target.turn);
    expect(view?.artifact?.deliveryKind).toBe('FACTUAL_FALLBACK');
    expect(view?.artifact?.diagnostics.map(d => d.code)).toContain('REFUSAL');
    expect(await worker.drain(2, target)).toBe(0);
    expect(sends).toBe(1);
  });

  it('Omega restarts after durable capture and failed accounting with one send',async () => {
    const namespace='n3h_dev_'+randomUUID().replaceAll('-','').slice(0,20);
    await installOfflineSchema(pool,namespace);
    const open=()=>new NarrativeN3Repository(pool,{...n3Policy,hardened:true},'plain-text-v2',5000,namespace);
    const save=await create();
    const repo=open();
    const receipt=await execute(createN3TurnHost(pool,runtime.rules,repo).service,
      {...action(save.saveId,0,text('观察渡船')),actorId:save.state.playerId});
    const target={save:save.saveId,turn:receipt.idempotencyKey};
    let sends=0;
    const seen=new Map<string,string>();
    const send:typeof fixtureProvider=async (...args)=>{ sends++; return fixtureProvider(...args); };
    const crash=new NarrativeN3Worker(repo,send,5000,async(attempt,reply)=>{
      seen.set(attempt,JSON.stringify([reply.content,reply.source]));
      throw Error('INTERRUPTED_AFTER_SETTLEMENT');
    });
    await expect(crash.drain(1,target)).rejects.toThrow('INTERRUPTED_AFTER_SETTLEMENT');
    expect((await repo.read(owner,target.save,target.turn))?.state).toBe('RAW_RECEIVED');
    const restarted=new NarrativeN3Worker(open(),send,5000,async (attempt,reply)=>{
      expect(seen.get(attempt)).toBe(JSON.stringify([reply.content,reply.source]));
      return attempt;
    });
    expect(await restarted.drain(2,target)).toBe(1);
    expect(await restarted.drain(1,target)).toBe(0);
    expect(sends).toBe(1);
    expect((await repo.read(owner,target.save,target.turn))?.state).toBe('PUBLISHED');
    expect((await pool.query(`SELECT attempt::text=settlement_ref AS valid FROM ${namespace}.attempt_cost`)).rows).toEqual([{valid:true}]);
  });

  it('Omega refuses a send whose reservation expires while a second connection waits for its row lock',async () => {
    const save=await create();
    const repo=new NarrativeN3Repository(pool,{...n3Policy,hardened:true},'plain-text-v2',5000);
    const receipt=await execute(createN3TurnHost(pool,runtime.rules,repo).service,
      {...action(save.saveId,0,text('观察渡船')),actorId:save.state.playerId});
    const target={save:save.saveId,turn:receipt.idempotencyKey};
    const job=await repo.reserve(target);
    if (!job) throw Error('RESERVATION_MISSING');
    const blocker=await pool.connect();
    let result:Promise<boolean> | undefined;
    try {
      await blocker.query('BEGIN');
      const pid=(await blocker.query('SELECT pg_backend_pid() AS pid')).rows[0].pid;
      await blocker.query("UPDATE narrative_n3_private.jobs SET lease_until=clock_timestamp()+interval '300 milliseconds' WHERE attempt=$1",[job.attempt]);
      result=repo.start(job,repo.prepare(job));
      const deadline=Date.now()+3000;
      while (!(await pool.query('SELECT 1 FROM pg_stat_activity WHERE $1=ANY(pg_blocking_pids(pid))',[pid])).rowCount) {
        if (Date.now()>deadline) throw Error('SECOND_CONNECTION_DID_NOT_WAIT');
        await blocker.query('SELECT pg_sleep(0.01)');
      }
      await blocker.query('SELECT pg_sleep(greatest(0,extract(epoch FROM lease_until-clock_timestamp()))) FROM narrative_n3_private.jobs WHERE attempt=$1',[job.attempt]);
      await blocker.query('COMMIT');
      expect(await result).toBe(false);
      expect((await pool.query('SELECT attempts FROM narrative_n3_private.jobs WHERE attempt=$1',[job.attempt])).rows[0].attempts).toBe(0);
      expect((await pool.query('SELECT 1 FROM narrative_n3_private.attempt_cost WHERE attempt=$1',[job.attempt])).rowCount).toBe(0);
    } finally { await blocker.query('ROLLBACK'); blocker.release(); await result; }
  });

  it('binds one writer and publishes once despite concurrent finalizers',async()=>{
    const save=await create();
    const policy={...n3Policy,hardened:true as const};
    const repo=new NarrativeN3Repository(pool,policy,'plain-text-v2');
    const namespace='n3h_dev_'+randomUUID().replaceAll('-','').slice(0,20);
    await installOfflineSchema(pool,namespace);
    const contender=new NarrativeN3Repository(pool,policy,'plain-text-v2',30000,namespace);
    const intent={...action(save.saveId,0,text('观察渡船')),actorId:save.state.playerId};
    await expect(execute(createN3TurnHost(pool,runtime.rules,repo,[contender]).service,intent)).rejects.toThrow('OMEGA_WRITER_ALREADY_BOUND');
    expect((await current(save.saveId)).revision).toBe(0);
    const service=createN3TurnHost(pool,runtime.rules,repo).service;
    const receipt=await execute(service,intent),target={save:save.saveId,turn:receipt.idempotencyKey};
    const job=await repo.reserve(target);
    if (!job) throw Error('MISSING_JOB');
    const request=repo.prepare(job);
    expect(await repo.start(job,request)).toBe(true);
    expect(await repo.receive(job,await fixtureProvider(request,new AbortController().signal,job.attempt))).toBe(true);
    const results=await Promise.all([repo.finishOne(target),repo.finishOne(target)]);
    expect(results.sort()).toEqual([false,true]);
    expect(await execute(service,intent)).toEqual(receipt);
    expect((await pool.query('SELECT publication_id FROM narrative_n3_private.omega_publications WHERE save_id=$1',[save.saveId])).rowCount).toBe(1);
    expect(await contender.reserve(target)).toBeNull();
  });

  it('settles erased captured usage by opaque attempt without a worker or original text',async()=>{
    const namespace='n3h_dev_'+randomUUID().replaceAll('-','').slice(0,20);
    await installOfflineSchema(pool,namespace);
    const repo=new NarrativeN3Repository(pool,{...n3Policy,hardened:true},'plain-text-v2',30000,namespace);
    const save=await create();
    const submitted=await execute(createN3TurnHost(pool,runtime.rules,repo).service,
      {...action(save.saveId,0,text('观察渡船')),actorId:save.state.playerId});
    const target={save:save.saveId,turn:submitted.idempotencyKey};
    const job=await repo.reserve(target);
    if (!job) throw Error('NO_RESERVATION');
    expect(await repo.start(job,repo.prepare(job))).toBe(true);
    expect(await repo.invalidate(owner,save.saveId)).toBe(true);
    let calls=0;
    const settle=async (usage:{attempt:string})=>{
      calls++;
      expect(usage).toEqual({attempt:job.attempt,simulated:false,servedModel:'test-only',inputTokens:23,outputTokens:11});
      return usage.attempt;
    };
    expect(await repo.reconcileErasedUsage(job.attempt,settle)).toBe('unknown');
    expect(await repo.receive(job,{source:'official-provider',identity:'accepted',servedModel:'test-only',
      content:'LOCAL_SYNTHETIC_RESPONSE',finish:'stop',raw:{},inputTokens:23,outputTokens:11})).toBe(false);
    expect(await repo.reconcileErasedUsage(job.attempt,settle)).toBe('acknowledged');
    expect(await repo.reconcileErasedUsage(job.attempt,settle)).toBe('acknowledged');
    expect(calls).toBe(1);
    expect(await repo.read(owner,save.saveId,target.turn)).toBeNull();
  });

  it('serializes receive and erase in both lock orders without resurrecting the archive',async()=>{
    for (const receiveFirst of [true,false]) {
      const save=await create();
      const tag='omega-race-'+randomUUID();
      const receivers=new Pool({connectionString:db,application_name:tag+'-receive',max:1});
      const erasers=new Pool({connectionString:db,application_name:tag+'-erase',max:1});
      const open=(p:Pool)=>new NarrativeN3Repository(p,{...n3Policy,hardened:true},'plain-text-v2',30000);
      const repo=open(receivers),eraser=open(erasers);
      const target={save:save.saveId,turn:(await execute(createN3TurnHost(pool,runtime.rules,repo).service,
        {...action(save.saveId,0,text('观察渡船')),actorId:save.state.playerId})).idempotencyKey};
      const job=await repo.reserve(target);
      if (!job) throw Error('MISSING_RESERVED_JOB');
      const request=repo.prepare(job);
      expect(await repo.start(job,request)).toBe(true);
      const reply=await fixtureProvider(request,new AbortController().signal,job.attempt);
      const blocker=await pool.connect();
      const pending:Promise<boolean>[]=[];
      async function awaitRowLock(label:string) {
        const until=Date.now()+4000;
        do {
          const wait=await pool.query("SELECT 1 FROM pg_stat_activity WHERE application_name=$1 AND wait_event_type='Lock'",[tag+label]);
          if (wait.rowCount) return;
          await pool.query('SELECT pg_sleep(0.01)');
        } while(Date.now()<until);
        throw Error('PG_LOCK_WAIT_NOT_OBSERVED '+label);
      }
      try {
        await blocker.query('BEGIN');
        await blocker.query('SELECT 1 FROM narrative_n3_private.jobs WHERE save_id=$1 FOR UPDATE',[target.save]);
        for (const first of [receiveFirst,!receiveFirst]) {
          pending.push(first ? repo.receive(job,reply) : eraser.invalidate(owner,save.saveId));
          await awaitRowLock(first?'-receive':'-erase');
        }
        await blocker.query('COMMIT');
        expect(await Promise.all(pending)).toEqual(receiveFirst?[true,true]:[true,false]);
        expect(await repo.read(owner,target.save,target.turn)).toBeNull();
        expect(await repo.finishOne(target)).toBe(false);
        expect(await repo.reserve(target)).toBeNull();
        for (const table of ['omega_publications','wire_manifests','episodes','read_positions','obligation_versions']) {
          expect((await pool.query(`SELECT 1 FROM narrative_n3_private.${table} WHERE save_id=$1`,[target.save])).rowCount,table).toBe(0);
        }
        expect((await pool.query('SELECT state FROM narrative_n3_private.attempt_cost WHERE attempt=$1',[job.attempt])).rows[0].state).toBe('SIMULATED_ZERO');
      } finally {
        await blocker.query('ROLLBACK');blocker.release();
        await Promise.allSettled(pending);
        await Promise.all([receivers.end(),erasers.end()]);
      }
    }
  });

  it('Omega settles the players request and two competing intentions through the authority and journal',async()=>{
    const {omegaReviewPlugin}=await import('../../services/omega-review-plugin.js');
    const {loadTurnPlugin}=await import('../../../dist/services/turn-runtime.js');
    const base=await loadTurnPlugin(fileURLToPath(new URL('../../../dist/services/p1-prologue-plugin.js',import.meta.url)));
    const candidate=prepareTurnRuntime(await omegaReviewPlugin(base!));
    const service=new AuthoritativeGameService(new PostgresCloudSaveRepository(pool),candidate);
    const created=await service.create(owner,randomUUID(),{memoryMode:'continue'});
    if(created.status!=='created') throw Error(created.status);
    const save=created.save;
    const repo=new NarrativeN3Repository(pool,{...n3Policy,hardened:true},'plain-text-v2');
    const turn=createN3TurnHost(pool,candidate.rules,repo).service;
    const accept={...action(save.saveId,0,text('对岑九说：请替我留绳')),actorId:save.state.playerId};
    const first=await execute(turn,accept);
    const justAccepted=await current(save.saveId);
    const changed={factId:'private-id',holderId:'npc_cenjiu',sourceRef:'private-event',knownAtRevision:1,
      validFrom:0,validUntil:null,mode:'believes' as const,visibility:'holder' as const,summary:'UNAUTHORIZED_SENTINEL'};
    const source={before:save,after:justAccepted,receipt:first,requested:true};
    const wire=(knowledge:typeof changed[])=>makeAuthorRequest(compileScene(source,{...emptyHistory,knowledge},
      {...n3Policy,hardened:true},0,'plain-text-v2'),'plain-text-v2');
    expect(wire([changed,{...changed,factId:'another-private-id'}])).toEqual(wire([]));
    expect(first.decision.status==='accepted' && first.decision.events.map(e=>e.type)).toContain('omega.ferry.speech');
    expect(await execute(turn,accept)).toEqual(first);
    const frozen=(await pool.query('SELECT brief FROM narrative_n3_private.jobs WHERE save_id=$1 AND request_key=$2',
      [save.saveId,first.idempotencyKey])).rows[0].brief;
    expect(frozen.speechEvidence).toContainEqual(expect.objectContaining({kind:"committed",epistemicFrame:"promised",text:"我留到下一趟船。"}));
    for(const speech of frozen.speechEvidence.filter((s:{kind:string})=>s.kind==="eligible")) expect(frozen.feedback).not.toContain(speech.text);
    const constrained={...frozen,promptBudget:{inputTokenUpper:32,outputTokenLimit:2048}};
    expect(()=>makeAuthorRequest(constrained,'plain-text-v2')).toThrow('MANDATORY_INPUT_LIMIT');
    const frame=JSON.parse(makeAuthorRequest(frozen,'plain-text-v2').data).人物可用见闻;
    expect(frame).toContainEqual(expect.objectContaining({人物:'npc_cenjiu',框架:'said',内容:'我留到下一趟船。'}));
    const cultivate={...action(save.saveId,1,{kind:'cultivate',payload:{techniqueId:'tech_breath_basic',minutes:2}}),actorId:save.state.playerId};
    const points=[
      ['narrative_n3_private.jobs','INSERT','save_id'],
      ['turn_requests','INSERT','save_id'],['turn_events','INSERT','save_id'],
      ['npc_authorized_observation_outbox','INSERT','save_id'],['npc_memory_observation_supersessions','INSERT','save_id'],
      ['game_saves','UPDATE','id'],['npc_memory_journals','UPDATE','save_id'],
    ] as const;
    const tag='omega_fault_'+randomUUID().replaceAll('-','');
    const fn='narrative_n3_private.'+tag;
    const quotedSave=(await pool.query('SELECT quote_literal($1::text) AS id',[save.saveId])).rows[0].id as string;
    const snapshot=async()=>Promise.all(points.map(async ([table,,field])=>{
      const row=await pool.query(`SELECT jsonb_agg(to_jsonb(t) ORDER BY to_jsonb(t)::text) AS rows FROM ${table} t WHERE ${field}=$1`,[save.saveId]);
      return row.rows[0].rows;
    }));
    const before=await snapshot();
    await pool.query(`CREATE FUNCTION ${fn}() RETURNS trigger LANGUAGE plpgsql AS $$ BEGIN RAISE EXCEPTION 'OMEGA_INJECTED_FAILURE'; END; $$`);
    try {
      for (const [table,operation,field] of points) {
        await pool.query(`CREATE TRIGGER ${tag} AFTER ${operation} ON ${table} FOR EACH ROW WHEN (NEW.${field}=${quotedSave}) EXECUTE FUNCTION ${fn}()`);
        try {
          await expect(execute(turn,cultivate)).rejects.toThrow('OMEGA_INJECTED_FAILURE');
          expect(await snapshot(),table).toEqual(before);
        } finally { await pool.query(`DROP TRIGGER ${tag} ON ${table}`); }
      }
    } finally { await pool.query(`DROP FUNCTION ${fn}()`); }
    const second=await execute(turn,cultivate);
    if(second.decision.status!=='accepted') throw Error('TURN_REJECTED');
    const grants=await pool.query(`SELECT o.event_revision,o.memory_class,x.superseded_at_revision
      FROM npc_authorized_observation_outbox o LEFT JOIN npc_memory_observation_supersessions x ON x.observation_grant_id=o.grant_id
      WHERE o.save_id=$1 AND o.authorization_policy_version='omega-witnessed-commitment-v1' ORDER BY o.event_revision`,[save.saveId]);
    expect(grants.rows).toEqual([{event_revision:1,memory_class:'current-state',superseded_at_revision:2},
      {event_revision:2,memory_class:'current-state',superseded_at_revision:null}]);
    const historical=await repo.visibleObligationsAt(owner,save.saveId,'root',0,1);
    // Recent episode pressure is synthetic; source, receipt, grants and both commitment versions are real.
    await pool.query(`INSERT INTO narrative_n3_private.episodes(save_id,branch_id,epoch,request_key,revision,kind,source_ref,place_id,actors,data)
      SELECT $1,'root',0,$2,2,'K1','offline-page-'||n,'loc_luhuadu','{}'::text[],
        jsonb_build_object('kind','K1','sourceRef','offline-page-'||n,'revision',2,'gameMinute',600,'actorIds','[]'::jsonb,'placeId','loc_luhuadu','text','隔离分页夹具','subject','still')
      FROM generate_series(1,300) n`,[save.saveId,second.idempotencyKey]);
    expect((await repo.visibleObligationsAt(owner,save.saveId,'root',0,1))?.find(row=>row.id==='omega.ferry.promise')?.state).toBe('OPEN');
    const client=await pool.connect();
    try {
      const h=await repo['history'](client,{...frozen.binding,beforeRevision:1,afterRevision:2},'loc_luhuadu',['npc_cenjiu']);
      expect(h.episodes.length).toBeGreaterThan(0);
      expect(h.episodes.every(ep=>ep.revision===1 && !ep.sourceRef.startsWith('offline-page-'))).toBe(true);
    } finally {client.release()}
    const past=await repo.visibleMemoryAt(owner,save.saveId,'root',0,1);
    const present=await repo.visibleMemoryAt(owner,save.saveId,'root',0,2);
    expect(past?.knowledge).toHaveLength(1);
    expect(past?.knowledge[0]).not.toHaveProperty('supersededAtRevision');
    expect(present?.knowledge.find(v=>v.usageFrame==='said')?.supersededAtRevision).toBe(2);
    const promise=historical?.find(row=>row.id==='omega.ferry.promise');
    expect(promise).toMatchObject({state:'OPEN'});
    expect(promise?.resolutionRef).toBeUndefined();
    const resolved=(await repo.visibleObligationsAt(owner,save.saveId,'root',0,2))?.find(row=>row.id===promise?.id);
    expect(resolved).toMatchObject({sourceRef:promise!.sourceRef,state:'RESOLVED'});
    expect(second.decision.events.some(e=>e.id===resolved?.resolutionRef)).toBe(true);
    expect(await repo.visibleObligationsAt(other,save.saveId,'root',0,1)).toBeNull();
    expect(await repo.visibleObligationsAt(owner,save.saveId,'root',1,1)).toBeNull();
    expect(await repo.visibleObligationsAt(owner,save.saveId,'side',0,1)).toBeNull();
    const allocation=second.decision.events.filter(e=>e.type==='omega.ferry.allocation');
    expect(allocation.map(e=>[e.payload.actor,e.payload.outcome])).toEqual([['npc_cenjiu','awarded'],['omega_quay_keeper','relinquished']]);
    expect(allocation.every(e=>e.beforeRevision===1 && e.afterRevision===2)).toBe(true);
    const target={save:save.saveId,turn:second.idempotencyKey};
    await new NarrativeN3Worker(repo,fixtureProvider).drain(1,target);
    expect((await repo.read(owner,target.save,target.turn))?.state).toBe('PUBLISHED');
    const experience=await repo.publicExperience(owner,save.saveId);
    expect(experience?.story.items[0]?.presentation.status).toBe('published');
    expect(experience?.story.items[0]?.text).toBe((await repo.read(owner,target.save,target.turn))?.artifact?.renderedProse);
    expect(JSON.stringify(experience)).not.toMatch(/omegaDynamics|stateDelta|creationRequestHash/);
    expect(await repo.publicExperience(other,save.saveId)).toBeNull();
    const replay=second.decision.events.reduce(candidate.rules.reduce,justAccepted.state);
    expect(replay).toEqual((await current(save.saveId)).state);
    const playerOnly=second.decision.events.filter(e=>!e.type.startsWith('omega.'));
    const {advanceDynamicsAtTurnEnd}=await import('../../../../../packages/domain/dist/narrative-dynamics.js');
    const afterPlayer=playerOnly.reduce(candidate.rules.reduce,justAccepted.state);
    const due=()=>advanceDynamicsAtTurnEnd(cultivate,justAccepted,afterPlayer,playerOnly,{
      eventIds:second.decision.status==='accepted'?second.decision.events.map(e=>e.id):[],occurredAt:playerOnly[0]!.occurredAt});
    expect(due()).toEqual(due());
    const overdue=structuredClone(afterPlayer);
    const dynamics=overdue.facts.omegaDynamics as {dueMinute:number};
    overdue.facts.gameMinute=dynamics.dueMinute+31;
    const expired=advanceDynamicsAtTurnEnd(cultivate,justAccepted,overdue,playerOnly,{
      eventIds:second.decision.events.map(e=>e.id),occurredAt:playerOnly[0]!.occurredAt});
    expect(expired.map(e=>[e.payload.actor,e.payload.outcome])).toEqual([['omega_quay_keeper','awarded'],['npc_cenjiu','relinquished']]);
    expect(expired.reduce(candidate.rules.reduce,overdue).facts.omegaDynamics).toMatchObject({commitment:{state:'broken'}});
    expect(()=>advanceDynamicsAtTurnEnd(cultivate,justAccepted,afterPlayer,playerOnly,{
      eventIds:playerOnly.map(e=>e.id),occurredAt:playerOnly[0]!.occurredAt})).toThrow('OMEGA_EVENT_CAPACITY');
    const offsite=await service.create(owner,randomUUID(),{memoryMode:'continue'});
    if (offsite.status!=='created') throw Error(offsite.status);
    const depart={...action(offsite.save.saveId,0,{kind:'move',payload:{destinationId:'loc_wangqitai'}}),actorId:offsite.save.state.playerId};
    const moved=await execute(turn,depart);
    expect(moved.decision.status).toBe('accepted');
    const away=await current(offsite.save.saveId);
    expect(away.state.locationId).toBe('loc_wangqitai');
    if (!(away.state.facts.omegaDynamics as {ropeHolder:string|null}).ropeHolder) {
      await execute(turn,{...action(away.saveId,away.revision,{kind:'cultivate',payload:{techniqueId:'tech_breath_basic',minutes:20}}),actorId:away.state.playerId});
    }
    const unseen=await pool.query("SELECT payload->'playerWitness' AS witness FROM turn_events WHERE save_id=$1 AND event_type='omega.ferry.allocation'",[away.saveId]);
    expect(unseen.rows).toEqual([{witness:false},{witness:false}]);
    expect((await repo.publicExperience(owner,away.saveId))!.story.items.every(item=>
      !JSON.stringify(item).includes('omega_quay_keeper'))).toBe(true);
    expect((await current(save.saveId)).state.facts.omegaDynamics).toMatchObject({ropeHolder:'npc_cenjiu',commitment:{state:'fulfilled'}});
  });

  it('T01–T05/T09–T11/T15/T17/T18 captures real product story requests and compares N1-R with N3 on identical inputs', async () => {
    const start = await create();
    const native = createPostgresServerTurnRepository(pool, true);
    const captured: object[] = [];
    const routed = prepareTurnRuntime({
      rules: runtime.rules, grantsForEvent: runtime.rules.grantsForEvent, policyForNpc: runtime.rules.policyForNpc,
      initialState: runtime.initialState,
    }, { story: { enabled: true, timeoutMs: 1000, maxOutputTokens: 2048, retries: 0, primary: providerAdapter({
      protocol: 'openai-chat', model: 'offline-wire-capture', baseUrl: 'https://capture.invalid/v1', keyEnv: 'NARRATIVE_KEY_FIXTURE',
    }, { NARRATIVE_KEY_FIXTURE: 'fixture-placeholder' }, async (url, init) => {
      if (String(url) !== 'https://capture.invalid/v1/chat/completions' || typeof init?.body !== 'string') throw Error('NOT_OFFLINE');
      const wire = JSON.parse(init.body);
      captured.push(JSON.parse(wire.messages[0].content));
      return Response.json({ choices: [{ finish_reason: 'stop', message: { content: '离线保真捕获。' } }],
        usage: { completion_tokens: 8 } });
    }) } });
    const legacy = new ServerTurnService(native, runtime.rules, routed.narrator);
    const turns = [
      text('观察渡船'), text('对岑九说：这石头怎么办'),
      { kind: 'acquire_item', payload: { itemId: 'item_bishuifu', quantity: 1 } },
      text('去渡口作业位'), text('使用避水符在渡口作业位'), text('赶走灰羽鸦'),
      { kind: 'move', payload: { destinationId: 'loc_luhuadu' } }, text('去望气台'),
      { kind: 'observe', payload: { targetId: 'obstacle_rockslide', method: 'scan' } }, text('去芦花渡'),
      { kind: 'cultivate', payload: { techniqueId: 'tech_breath_basic', minutes: 1 } },
      { kind: 'quest', payload: { questId: 'quest_first_clearance', choiceId: 'claim_reward' } },
    ];
    const records: object[] = [];
    let before = start;
    for (const command of turns) {
      const intent = { ...action(start.saveId, before.revision, command), actorId: start.state.playerId };
      const receipt = await execute(legacy, intent);
      const after = await current(start.saveId);
      const input = { before, after, receipt, requested: true };
      const left = compileScene(input, emptyHistory, n1rPolicy, 0);
      const right = compileScene(input, emptyHistory, n3Policy, 0);
      expect(right.facts).toEqual(left.facts);
      expect(right.anchors).toEqual(left.anchors);
      expect(right.promptBudget).toEqual(left.promptBudget);
      expect(left.direction).toBeNull();
      expect(captured.at(-1)).toMatchObject({ role: 'story', receipt, candidates: {} });
      const extra = structuredClone(after);
      extra.state.facts.n3PrivateCanary = 'ä-隐秘未来-priv';
      expect(makeAuthorRequest(compileScene({ ...input, after: extra }, emptyHistory, n3Policy, 0), 'json-prose-v1'))
        .toEqual(makeAuthorRequest(right, 'json-prose-v1'));
      records.push({ before, after, receipt, actualStoryRequest: captured.at(-1), n3Facts: right.facts, n3Feedback: right.feedback });
      if (right.facts.settlementTrace.some(item => item.kind === 'combat.resolved')) {
        expect(right.direction?.primaryFunctions[0]).toBe('crisis');
        expect(new Set(right.facts.settlementTrace.map(item => item.settlementId)).size).toBe(right.facts.settlementTrace.length);
      }
      if (right.facts.settlementTrace.some(item => item.kind === 'item.consumed')) {
        expect(right.facts.resources).toContainEqual(expect.objectContaining({ resourceId: 'item_bishuifu', before: 1, delta: -1, after: 0 }));
        expect(right.anchors.some(anchor => anchor.form === 'resourceBalancePhrase')).toBe(true);
      }
      if (command.kind === 'quest') expect(right.obligations.at(-1)?.state).toBe('RESOLVED');
      before = after;
    }
    expect(captured).toHaveLength(turns.length);
    if (process.env.N3_CAPTURE_FILE) await writeFile(process.env.N3_CAPTURE_FILE,
      JSON.stringify({ control: 'N0-story-fidelity', upstream: 'NO_LIVE_UPSTREAM', records }, null, 2), { flag: 'wx' });
  }, 35_000);

  it('T08/T13/T14/T16 dispatches once; late older publication stays historical; validates withdrawal and crash restart', async () => {
    const save = await create();
    const submit = async (revision: number, word: string) => {
      const intent = { ...action(save.saveId, revision, text(word)), actorId: save.state.playerId };
      return { intent, receipt: await execute(host.service, intent) };
    };
    const initial = { ...action(save.saveId, 0, text('观察渡船')), actorId: save.state.playerId };
    const [winner, concurrent] = await Promise.all([
      host.service.execute(owner, initial, true), host.service.execute(owner, initial, true),
    ]);
    if (winner.status !== 'accepted' || concurrent.status !== 'accepted') throw Error('TURN_RACE_FAILED');
    expect([winner.duplicate, concurrent.duplicate].sort()).toEqual([false, true]);
    const first = { intent: initial, receipt: winner.receipt };
    const dup = await host.service.execute(owner, first.intent, true);
    expect(dup).toMatchObject({ status: 'accepted', duplicate: true, receipt: first.receipt });
    const abandoned = await narrative.reserve();
    if (!abandoned) throw Error('FIRST_RESERVATION_MISSING');
    await pool.query("UPDATE narrative_n3_private.jobs SET lease_until=now()-interval '1 second' WHERE save_id=$1 AND request_key=$2",
      [save.saveId, first.receipt.idempotencyKey]);
    const lease1 = await narrative.reserve();
    if (!lease1) throw Error('FIRST_JOB_MISSING');
    const req1 = narrative.prepare(lease1);
    expect(await narrative.start(abandoned, req1)).toBe(false);
    expect(await narrative.start(lease1, req1)).toBe(true);
    expect(await narrative.start(lease1, req1)).toBe(false);
    const second = await submit(1, '对岑九说：这石头怎么办');
    const lease2 = await narrative.reserve();
    if (!lease2) throw Error('SECOND_JOB_MISSING');
    const req2 = narrative.prepare(lease2);
    expect(await narrative.start(lease2, req2)).toBe(true);
    expect(await narrative.read(owner, save.saveId, second.receipt.idempotencyKey)).toMatchObject({ state: 'IN_FLIGHT', artifact: null });
    await narrative.receive(lease2, await fixtureProvider(req2, new AbortController().signal));
    const restarted = new NarrativeN3Repository(pool, n3Policy, 'json-prose-v1', 500);
    expect(await restarted.finishOne()).toBe(true);
    expect(await restarted.read(owner, save.saveId, second.receipt.idempotencyKey)).toMatchObject({
      state: 'PUBLISHED', isCurrent: true, artifact: { source: 'offline-fixture' }, visual: { integration: 'NOT_INTEGRATED', validThroughRevision: 2 },
    });
    await narrative.receive(lease1, await fixtureProvider(req1, new AbortController().signal));
    expect(await restarted.finishOne()).toBe(true);
    expect(await restarted.read(owner, save.saveId, first.receipt.idempotencyKey)).toMatchObject({ state: 'PUBLISHED', isCurrent: false, visual: null });
    expect(await restarted.read(other, save.saveId, first.receipt.idempotencyKey)).toBeNull();
    const third = await submit(2, '细察渡船');
    const leased = await restarted.reserve();
    if (!leased) throw Error('THIRD_JOB_MISSING');
    const req = restarted.prepare(leased);
    expect(await restarted.start(leased, req)).toBe(true);
    expect(await restarted.invalidate(owner, save.saveId)).toBe(true);
    await restarted.receive(leased, await fixtureProvider(req, new AbortController().signal));
    expect(await restarted.finishOne()).toBe(false);
    expect(await restarted.read(owner, save.saveId, third.receipt.idempotencyKey)).toBeNull();
    expect(await restarted.archive(owner, save.saveId, 100)).toEqual([]);
    expect((await current(save.saveId)).revision).toBe(3);
    const fourth = await submit(3, '对岑九说：你在等谁');
    let callCount = 0;
    const worker = new NarrativeN3Worker(restarted, async () => { callCount++; return new Promise(() => {}); }, 25);
    await worker.drain();
    await worker.drain();
    expect(callCount).toBe(1);
    expect(await restarted.read(owner, save.saveId, fourth.receipt.idempotencyKey)).toMatchObject({
      state: 'OUTCOME_UNKNOWN', binding: { deletionEpoch: 1 }, artifact: { deliveryKind: 'FACTUAL_FALLBACK', source: 'authoritative-feedback' },
    });
  }, 15_000);

  it('T12 runs 100 actual turns and bounds the working index without changing committed history', async () => {
    const save = await create();
    const setup = [{ kind: 'acquire_item', payload: { itemId: 'item_bishuifu', quantity: 1 } },
      text('去渡口作业位'), text('赶走灰羽鸦')];
    for (const [revision, step] of setup.entries()) {
      await execute(host.service, { ...action(save.saveId, revision, step), actorId: save.state.playerId }, false);
    }
    for (let revision = 3; revision < 100; revision++) {
      const command = revision % 2 === 0 ? '对岑九说：你好' : '观察渡船';
      await execute(host.service, { ...action(save.saveId, revision, text(command)), actorId: save.state.playerId }, false);
    }
    const state = await current(save.saveId);
    expect(state.revision).toBe(100);
    const rows = (await pool.query(`SELECT count(*)::int AS rows FROM narrative_n3_private.episodes WHERE save_id=$1`, [save.saveId])).rows;
    expect(rows[0].rows).toBeLessThan(100);
    const latest = await narrative.archive(owner, save.saveId, 101);
    expect(latest).toHaveLength(20);
    expect(latest?.[0]?.binding.afterRevision).toBe(100);
    expect(latest?.every(item => item.state === 'NO_NARRATIVE_REQUIRED')).toBe(true);
    const obligation = (await pool.query('SELECT data FROM narrative_n3_private.obligations WHERE save_id=$1', [save.saveId])).rows[0].data;
    expect(obligation).toMatchObject({ state: 'OPEN', id: 'quest_first_clearance' });
    await execute(host.service, { ...action(save.saveId, 100, { kind: 'quest', payload: {
      questId: 'quest_first_clearance', choiceId: 'claim_reward',
    } }), actorId: save.state.playerId }, false);
    const resolved = (await pool.query('SELECT data FROM narrative_n3_private.obligations WHERE save_id=$1', [save.saveId])).rows[0].data;
    expect(resolved).toMatchObject({ state: 'RESOLVED', sourceRef: obligation.sourceRef });
    const older = await narrative.archive(owner, save.saveId, latest!.at(-1)!.binding.afterRevision);
    expect(older?.[0]?.binding.afterRevision).toBe(80);
    expect((await pool.query('SELECT verify_turn_event_chain($1) AS ok', [save.saveId])).rows[0].ok).toBe(true);
  }, 45_000);
});
