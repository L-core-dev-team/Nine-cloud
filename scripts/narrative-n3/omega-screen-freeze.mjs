// Offline construction only. This command has no provider or ledger dispatch entry point.
import assert from 'node:assert/strict';
import {createHash,randomUUID} from 'node:crypto';
import {execFileSync} from 'node:child_process';
import {mkdir,readFile,writeFile} from 'node:fs/promises';
import {createRequire} from 'node:module';
import {resolve,join} from 'node:path';
import {fileURLToPath,pathToFileURL} from 'node:url';

assert.equal(process.argv.length,4,'usage: omega-screen-freeze.mjs BASELINE NEW_PRIVATE_DIRECTORY');
const root=fileURLToPath(new URL('../../',import.meta.url)),base=resolve(process.argv[2]),out=resolve(process.argv[3]);
const git=(dir,...args)=>execFileSync('git',['-C',dir,...args],{encoding:'utf8'}).trim();
const hSha='76994714fedaaea683fc3ee64c0cb87ad6293983';
assert.equal(git(base,'rev-parse','HEAD'),hSha);
assert.equal(git(base,'status','--porcelain','--untracked-files=no'),'');
assert.notEqual(git(root,'rev-parse','--abbrev-ref','HEAD'),'main');
assert.equal(git(root,'status','--porcelain'),'','commit the candidate before freezing its requests');
assert.ok(!out.toLowerCase().startsWith(resolve(root).toLowerCase()));
await mkdir(out,{recursive:false});
const hash=bytes=>createHash('sha256').update(bytes).digest('hex');
const mod=(dir,path)=>import(pathToFileURL(join(dir,'apps/api/dist',path+'.js')));
const {Pool}=createRequire(new URL('../../apps/api/package.json',import.meta.url))('pg');
const db=new URL(process.env.N3_TEST_DATABASE_URL);
assert.ok(db.hostname==='127.0.0.1' && db.pathname==='/jiuxiao_n3_test');
const pool=new Pool({connectionString:db.href,max:2});
const n3='narrative-engine/n3/';
const {installOfflineSchema}=await mod(root,n3+'runtime');
const {createN3TurnHost}=await mod(root,n3+'host');
const {PostgresCloudSaveRepository}=await mod(root,'services/postgres-cloud-save-repository');
const {AuthoritativeGameService}=await mod(root,'services/authoritative-game');
const {prepareTurnRuntime,loadTurnPlugin}=await mod(root,'services/turn-runtime');
const runtime=prepareTurnRuntime(await loadTurnPlugin(join(root,'apps/api/dist/services/p1-prologue-plugin.js')));
const talk=utterance=>({kind:'talk',payload:{npcId:'npc_cenjiu',utterance}});
const observe=(targetId,method)=>({kind:'observe',payload:{targetId,method}});
const practice=minutes=>({kind:'cultivate',payload:{techniqueId:'tech_breath_basic',minutes}});
const scenes=[
  ['quiet', [talk('今天船上忙吗')]],
  ['refusal',[observe('obj_ferry','scan'),talk('有别的路吗')]],
  ['material',[{kind:'acquire_item',payload:{itemId:'item_bishuifu',quantity:1}},
    {kind:'free_text',payload:{text:'去渡口作业位'}},{kind:'free_text',payload:{text:'使用避水符在渡口作业位'}}]],
  ['time',[practice(2),practice(3)]],
  ['revisit',[observe('obj_ferry','scan'),practice(1),observe('obj_ferry','study')]],
  ['knowledge',[observe('obj_ferry_gear','study'),talk('不要去望气台')]],
];
const profiles=[
  {kind:'responses',requestedModel:'gpt-6-luna',servedModels:['gpt-6-luna'],serviceTier:'default'},
  {kind:'chat',requestedModel:'deepseek-flash',servedModels:['deepseek-flash'],temperature:.8},
];
const peerRoot=resolve(process.env.OMEGA_CONSUMERS_ROOT ?? join(root,'..'));
const consumers={};
for (const name of ['Nine-cloud-Yingjie','Nine-cloud-Genesis-of-Destiny']) {
  const dir=join(peerRoot,name);
  assert.equal(git(dir,'status','--porcelain'),'');
  consumers[name]=git(dir,'rev-parse','HEAD');
}
const termsPath='docs/research/narrative-evolution/omega-implementation/screen-terms-v2.json';
const terms=await readFile(join(root,termsPath));
await writeFile(join(out,'terms.json'),terms,{flag:'wx'});
const previewNamespaces=[];
async function arm(dir,name,protocol) {
  const namespace='n3h_dev_'+randomUUID().replaceAll('-','').slice(0,20);
  await installOfflineSchema(pool,namespace);
  previewNamespaces.push(namespace);
  const {NarrativeN3Repository}=await mod(dir,n3+'repository');
  const {n3Policy}=await mod(dir,n3+'types');
  const {makeAuthorRequest}=await mod(dir,n3+'draft');
  const {makeWireRequest}=await mod(dir,n3+'provider-wire');
  return {name,protocol,namespace,repo:new NarrativeN3Repository(pool,{...n3Policy,hardened:true},protocol,30000,namespace),
    compile(brief,model){
      const profile={...model,format:protocol==='plain-text-v2'?protocol:'plain-text'};
      const encode=req=>JSON.stringify(makeWireRequest(profile,req));
      return encode(makeAuthorRequest(brief,protocol,encode));
    }};
}
try {
  const owner='omega-freeze-'+randomUUID();
  await pool.query('INSERT INTO auth_accounts(id,email) VALUES($1,$2)',[owner,owner+'@example.invalid']);
  const arms=[await arm(base,'N3-H','plain-text-v1'),await arm(root,'Omega','plain-text-v2')];
  const service=createN3TurnHost(pool,runtime.rules,arms[1].repo,[arms[0].repo]).service;
  const games=new AuthoritativeGameService(new PostgresCloudSaveRepository(pool),runtime);
  const cells=[],bindings=[];
  for (const [index,[name,actions]] of scenes.entries()) {
    const {save}=await games.create(owner,randomUUID(),{memoryMode:'continue'});
    const trace=[];
    for (const [revision,action] of actions.entries()) {
      const intent={...action,actorId:save.state.playerId,saveId:save.saveId,branchId:'root',expectedRevision:revision,idempotencyKey:randomUUID()};
      const last=revision===actions.length-1;
      const result=await service.execute(owner,intent,last);
      assert.equal(result.status,'accepted',name+' '+revision+' '+result.status);
      trace.push({intent,receipt:result.receipt});
    }
    const {receipt}=trace.at(-1),key=receipt.idempotencyKey;
    if(name==='refusal') assert.ok(receipt.decision.events.some(e=>e.payload.outcome==='refuse'));
    if(name==='knowledge') {
      const observation=trace[0].receipt.decision.events.find(e=>e.type.startsWith('observe.'));
      assert.ok(observation);
      const witness=await pool.query('SELECT grant_id FROM npc_authorized_observation_outbox WHERE save_id=$1 AND event_id=$2 AND npc_id=$3',[save.saveId,observation.id,'npc_cenjiu']);
      assert.equal(witness.rowCount,0,'private observation has an NPC grant');
    }
    const record=JSON.stringify(trace);
    await writeFile(join(out,name+'-authority.json'),record,{flag:'wx'});
    const briefs=[];
    for(const a of arms) {
      const {rows:[job]}=await pool.query('SELECT * FROM '+a.namespace+'.jobs WHERE save_id=$1 AND request_key=$2',[save.saveId,key]);
      assert.equal(job.state,'QUEUED',name+' '+a.name+' '+job.state);
      assert.equal(job.attempts,0);
      briefs.push(job.brief);
      const file=name+'-'+a.name+'-brief.json';
      const bytes=JSON.stringify(job.brief);
      await writeFile(join(out,file),bytes,{flag:'wx'});
      assert.equal(hash(await readFile(join(out,file))),hash(bytes));
      bindings.push({scene:name,arm:a.name,protocol:a.protocol,briefFile:file,briefSha256:hash(bytes)});
    }
    assert.equal(briefs[0].binding.receiptId,briefs[1].binding.receiptId);
    bindings.push({scene:name,traceSha256:hash(record),receiptDigest:briefs[0].binding.receiptId});
    for(const [m,profile] of profiles.entries()){
      for (const i of (index+m)%2?[1,0]:[0,1]) {
        const a=arms[i],wire=a.compile(briefs[i],profile),bytes=Buffer.byteLength(wire);
        assert.ok(bytes+512<=8192,'WIRE_BUDGET '+name);
        const filename=[name,profile.requestedModel,a.name].join('-')+'.json';
        await writeFile(join(out,filename),wire,{flag:'wx'});
        cells.push({order:cells.length+1,scene:name,arm:a.name,model:profile.requestedModel,file:filename,bytes,wireSha256:hash(wire),
          inputReserve:8192,maxOutputTokens:JSON.parse(wire).max_output_tokens??JSON.parse(wire).max_tokens});
      }
    }
    // This freeze has zero dispatch authority. The preview jobs never become runnable on restart.
    for(const a of arms) await pool.query("UPDATE "+a.namespace+".jobs SET state='WITHHELD' WHERE save_id=$1 AND state='QUEUED' AND attempts=0",[save.saveId]);
  }
  assert.equal(cells.length,24);
  for (const binding of bindings.filter(row=>row.traceSha256)) assert.equal(hash(await readFile(join(out,binding.scene+'-authority.json'))),binding.traceSha256);
  for (const cell of cells) {
    const bytes=await readFile(join(out,cell.file));
    const request=JSON.parse(bytes);
    assert.equal(hash(bytes),cell.wireSha256);
    assert.equal(bytes.length,cell.bytes);
    assert.equal(request.model,cell.model);
    assert.equal(cell.maxOutputTokens,2048);
    const pair=cells.filter(c=>c.model===cell.model && c.scene===cell.scene);
    assert.deepEqual(pair.map(c=>c.arm).sort(),['N3-H','Omega']);
  }
  const runtimeHashes={};
  for(const [name,dir] of [['control',base],['candidate',root]]) {
    const files={};
    for(const file of ['brief','draft','provider-wire','repository',...(name==='candidate'?['context']:[])])
      files[file]=hash(await readFile(join(dir,'apps/api/dist',n3+file+'.js')));
    runtimeHashes[name]=files;
  }
  const manifest={version:2,consumers,profiles,termsSha256:hash(terms),runtimeHashes,controlProfile:'exact-N3-H',controlCommit:hSha,candidateCommit:git(root,'rev-parse','HEAD'),
    state:'OFFLINE_PROPOSAL',authorizedCalls:0,authorizedSpend:0,readerAssignment:'PENDING',bindings,cells};
  const bytes=JSON.stringify(manifest,null,2)+'\n';
  await writeFile(join(out,'manifest.json'),bytes,{flag:'wx'});
  console.log(JSON.stringify({directory:out,manifestSha256:hash(bytes),cells:cells.length,paired:12,dispatches:0}));
} finally {
  try {
    for (const namespace of previewNamespaces)
      await pool.query("UPDATE "+namespace+".jobs SET state='WITHHELD' WHERE state='QUEUED' AND attempts=0");
  } finally {await pool.end()}
}
