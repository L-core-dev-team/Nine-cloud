import { randomBytes, randomUUID } from 'node:crypto';
import { execFileSync } from 'node:child_process';
import { readdir, mkdir, readFile, writeFile } from 'node:fs/promises';
import { join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { Pool } from 'pg';
import { loadTurnPlugin, prepareTurnRuntime } from '../../dist/services/turn-runtime.js';
import { AuthoritativeGameService } from '../../dist/services/authoritative-game.js';
import { PostgresCloudSaveRepository } from '../../dist/services/postgres-cloud-save-repository.js';
import { createN3TurnHost } from '../../dist/narrative-engine/n3/host.js';
import { NarrativeN3Repository, narrativeSpace } from '../../dist/narrative-engine/n3/repository.js';
import { installOfflineSchema } from '../../dist/narrative-engine/n3/runtime.js';
import { n1rPolicy, n3Policy } from '../../dist/narrative-engine/n3/types.js';
import { makeAuthorRequest } from '../../dist/narrative-engine/n3/draft.js';
import { makeWireRequest } from '../../dist/narrative-engine/n3/provider-wire.js';
import { hashData } from '../../dist/narrative-engine/n3/settlement.js';
import { check, decisionTip, digest, fileSha, generationScope, historicalBinding, ledgerPath,
  legacyReserve, openingStructure, otherConfirmedCharges, pairOrder, quote, rates } from '../../../../scripts/narrative-n3/hardened-control.mjs';

export const root = fileURLToPath(new URL('../../../../',import.meta.url));
export const git = (...args) => execFileSync('git',args,{cwd:root,encoding:'utf8'}).trim();
export function poolForDev() {
  const connectionString = process.env.N3_TEST_DATABASE_URL ?? 'postgresql://postgres:n3local@127.0.0.1:15574/jiuxiao_n3_test';
  const url = new URL(connectionString);
  check(['postgresql:','postgres:'].includes(url.protocol) && url.hostname === '127.0.0.1' && url.port === '15574' &&
    url.pathname === '/jiuxiao_n3_test' && !url.search && !url.hash,'DEDICATED_HOST_REQUIRED');
  return new Pool({connectionString});
}
export const profiles = {
  openai: {kind:'responses',requestedModel:'gpt-6-luna',servedModels:['gpt-6-luna'],serviceTier:'default',format:'plain-text'},
  deepseek: {kind:'chat',requestedModel:'deepseek-flash',servedModels:['deepseek-flash'],format:'plain-text',temperature:0.8},
};
export const repositoryFor = (pool, lane) => new NarrativeN3Repository(pool,
  {...(lane.route === 'N3-H' ? n3Policy : n1rPolicy),hardened:true},'plain-text-v1',30_000,narrativeSpace(lane.namespace));
export async function runtimeDigest() {
  const rows = [];
  for (const dir of ['apps/api/dist','packages/contracts/dist','packages/content/dist','packages/domain/dist']) {
    for (const entry of await readdir(join(root,dir),{recursive:true})) {
      if (entry.endsWith('.js') || entry.endsWith('.json')) rows.push([dir+'/'+entry.replaceAll('\\','/'),await fileSha(join(root,dir,entry))]);
    }
  }
  return hashData(rows.sort(([a],[b])=>a.localeCompare(b)));
}
const note = (path,value) => writeFile(path, JSON.stringify(value,null,2)+'\n',{flag:'wx'});

export async function compileCandidate(dir, rehearsal=false) {
  await mkdir(dir,{recursive:false});
  const pool = poolForDev();
  try {
    const plugin = await loadTurnPlugin(join(root,'apps/api/dist/services/p1-prologue-plugin.js'));
    check(plugin,'SIGNED_P1_REQUIRED');
    const runtime = prepareTurnRuntime(plugin);
    const owner = 'n3h-dev-'+randomUUID();
    await pool.query('INSERT INTO auth_accounts(id,email) VALUES($1,$2)',[owner,owner+'@example.invalid']);
    const lanes = [];
    for (const provider of Object.keys(profiles)) for (const route of ['N1-R','N3-H']) {
      const namespace = 'n3h_dev_'+randomBytes(10).toString('hex');
      await installOfflineSchema(pool,namespace);
      lanes.push({provider, route, namespace});
    }
    const repos = lanes.map(lane=>repositoryFor(pool,lane));
    const host = createN3TurnHost(pool,runtime.rules,repos[0],repos.slice(1));
    const games = new AuthoritativeGameService(new PostgresCloudSaveRepository(pool),runtime);
    const cases = [
      {scene:'watch-and-practice',setup:['观察渡船'],action:{kind:'cultivate',payload:{techniqueId:'tech_breath_basic',minutes:2}}},
      {scene:'ferryman-remembers',setup:['对岑九说：不要去望气台','细察渡船'],action:{kind:'talk',payload:{npcId:'npc_cenjiu',utterance:'早些时候跟你说过望气台的事。你还记得吗？'}}},
    ];
    const cells = [];
    for (const task of cases) {
      const creation = await games.create(owner,randomUUID(),{memoryMode:'continue'});
      check(creation.status === 'created','DEV_SAVE');
      const save = creation.save.saveId;
      const actorId = creation.save.state.playerId;
      let revision = creation.save.revision;
      let turn;
      for (const action of [...task.setup.map(text=>({kind:'free_text',payload:{text}})),task.action]) {
        turn = randomUUID();
        const result = await host.service.execute(owner,{...action,saveId:save,actorId,expectedRevision:revision,
          branchId:'root',idempotencyKey:turn},action === task.action);
        check(result.status==='accepted','DEV_ACTION_NOT_ACCEPTED:'+task.scene);
        revision = result.receipt.resultingRevision;
      }
      for (const lane of lanes) {
        const {rows:[job]} = await pool.query('SELECT * FROM '+narrativeSpace(lane.namespace)+'.jobs WHERE save_id=$1 AND request_key=$2',[save,turn]);
        check(job.state === 'QUEUED','HOST_JOB_NOT_QUEUED');
        const request = makeAuthorRequest(job.brief,'plain-text-v1');
        const wire = makeWireRequest(profiles[lane.provider],request);
        const {补充: _extras,...common} = JSON.parse(request.data);
        const inputBytes = Buffer.byteLength(JSON.stringify(wire));
        check(inputBytes+512 <= 8192,'CONDITIONAL_WINDOW_EXCEEDED');
        cells.push({...lane,id:[task.scene,lane.provider,lane.route].join('/'),scene:task.scene,owner,save,turn,
          receipt:job.binding.receiptId,briefSha:job.brief_sha,requestSha:hashData(request),wireSha:hashData(wire),
          commonSha:hashData(common),inputBytes,inputReserve:8192,outputLimit:2048,estimate:quote(lane.provider,8192,2048),wire});
      }
    }
    const salt = randomBytes(32).toString('hex');
    const plan = {scope:generationScope,designation:'DEVELOPMENT_EXPOSED',salt,cells:pairOrder(cells,salt),profiles,rates};
    await note(join(dir,'plan.json'),plan);
    const openingBytes = await readFile(ledgerPath);
    const opening = JSON.parse(openingBytes);
    const priorConfirmed = await otherConfirmedCharges(opening);
    check(!Object.keys(opening.reservations).length && !opening.breaches.length,
      'UNRELATED_OR_UNRECONCILED_EXPOSURE');
    const historicalTip = await decisionTip();
    const alreadyConfirmed = ['CONFIRMED_CHARGED','CONFIRMED_NOT_CHARGED'].includes(historicalTip.last?.kind);
    const ticket = {scope:generationScope,purpose:rehearsal?'SIMULATION_ONLY':'G0_DEV_ONLY',commit:git('rev-parse','HEAD'),
      tree:git('rev-parse','HEAD^{tree}'),runtimeSha:await runtimeDigest(),planSha:await fileSha(join(dir,'plan.json')),
      validFrom:new Date().toISOString(),expiresAt:new Date(Date.now()+72*3600_000).toISOString(),budgetCny:0.30,
      estimatesCny:plan.cells.reduce((sum,c)=>sum+c.estimate,0),fxCnyPerUsdUpper:7.50,acceptsResidualCharge:true,
      costPolicy:'Conditional 8192 input assumption, 2048 output cap. Series at peak CNY rates; USD reserve includes 10% regional premium. In-flight billing can exceed the local dispatch threshold.',
      maxCalls:8,retries:0,providerIsolation:true,maxNewUnknownCalls:1,openingLedgerSha:digest(openingBytes),
      openingTotal:opening.total,openingStructure:openingStructure(opening,null),priorConfirmed,openingProviders:opening.providers,
      adjudication:{binding:await historicalBinding(),kind:alreadyConfirmed?'REFERENCE_CONFIRMED':'OWNER_ACCEPTED_UNCERTAINTY',acceptedReserve:legacyReserve,
        actualCny:alreadyConfirmed?historicalTip.last.actualCny:null,previous:historicalTip.hash},credentials:'Fresh owner-provided credentials only, never the exposed G1 credentials.'};
    check(ticket.estimatesCny<=ticket.budgetCny,'G0_BUDGET');
    await note(join(dir,'approval.json'),ticket);
    return {cells:8,estimate:ticket.estimatesCny,approvalSha:await fileSha(join(dir,'approval.json'))};
  } finally { await pool.end(); }
}
if (resolve(process.argv[1]??'') === fileURLToPath(import.meta.url)) {
  check(process.argv[2]==='prepare' && process.argv[3],'USAGE_PREPARE_NEW_DIRECTORY');
  check(!git('status','--porcelain') || process.argv[4]==='--simulation-only','COMMIT_CANDIDATE_FIRST');
  console.log(JSON.stringify(await compileCandidate(resolve(process.argv[3]),process.argv[4]==='--simulation-only')));
}
