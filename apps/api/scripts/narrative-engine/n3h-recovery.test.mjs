import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp,readFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { poolForDev,compileCandidate,profiles,repositoryFor } from './n3h-candidate.mjs';
import { executeDev,knownCost } from './n3h-run.mjs';
import { initSpendLedger,openSpendLedger } from '../../dist/narrative-engine/experiment/l4d-spend-ledger.js';
import { simulatedProvider } from '../../dist/narrative-engine/n3/runtime.js';
import { acceptsVisualCallback } from '../../dist/narrative-engine/n3/extension-contract.js';

async function prepare() {
  const dir=join(await mkdtemp(join(tmpdir(),'n3h-recovery-')),'simulation');
  const ticket=await compileCandidate(dir,true);
  const {cells}=JSON.parse(await readFile(join(dir,'plan.json')));
  const pool=poolForDev();
  const path=join(dir,'zero-simulation-ledger.json');
  await initSpendLedger({path,caps:{currency:'CNY',totalCny:.30,totalUnlimited:false,
    providers:Object.fromEntries(Object.keys(profiles).map(p=>[p,{maxCny:.30,unlimited:false}]))}});
  const ledger=await openSpendLedger(path);
  async function claim(cell) {
    const repo=repositoryFor(pool,cell);
    const target={save:cell.save,turn:cell.turn};
    const job=await repo.reserve(target);
    assert.ok(job);
    const request=repo.prepare(job);
    const reserve=()=>ledger.reserve({provider:cell.provider,cellRef:cell.id,estimateCny:cell.estimate,phase:'N3H-'+ticket.approvalSha,attemptId:job.attempt});
    const send=()=>repo.start(job,request);
    const evidence=()=>simulatedProvider(profiles[cell.provider])(request,new AbortController().signal,job.attempt);
    return {repo,target,job,request,reserve,send,evidence};
  }
  return {dir,cells,pool,ledger,claim};
}

test('real P1 outboxes recover the reservation, send, raw, settlement and publication boundaries',async()=>{
  const {dir,cells,pool,ledger,claim}=await prepare();
  try {
    for (const cell of cells) {
      const data = JSON.parse((cell.wire.input ?? cell.wire.messages)[1].content);
      assert.ok(data.相关往事.length > 0 && data.结算.length > 0);
      assert.equal((cell.wire.input ?? cell.wire.messages)[0].content.includes('直接返回正文'),true);
      assert.ok(!cell.wire.response_format && !cell.wire.text);
      assert.ok(data.引用.every(anchor=>!anchor.必需));
      if (cell.scene === 'watch-and-practice') assert.ok(data.当场所见 && data.规则变化.length >= 2);
      if (cell.scene === 'ferryman-remembers') {
        assert.ok(data.相关往事.some(row=>row.经历.includes('岑九')));
        assert.ok(data.引用.every(row=>row.说话人==='岑九' && !row.内容.startsWith('岑九说')));
      }
      assert.equal(data.补充?.some(row=>row.导演?.可取的写法) ?? false,cell.route==='N3-H');
    }
    const opened=await claim(cells[0]);
    // Worker died before financial reservation. Replace only the provably unsent expired lease.
    await pool.query('UPDATE '+cells[0].namespace+".jobs SET lease_until=now()-interval '1 second' WHERE attempt=$1",[opened.job.attempt]);
    // Received and saved, not settled. The experiment may not publish yet.
    const received=await claim(cells[1]); await received.reserve(); assert.ok(await received.send());
    await received.repo.receive(received.job,await received.evidence());
    assert.equal(await received.repo.finishOne(received.target),false);
    // Settled, not published.
    const settled=await claim(cells[2]);await settled.reserve();assert.ok(await settled.send());
    await settled.repo.receive(settled.job,await settled.evidence());await ledger.settle({id:settled.job.attempt,costCny:0});
    // Multiple reservation windows below are isolated individually by resolving the captured rows before opening new calls.
    await ledger.settle({id:received.job.attempt,costCny:0});
    await received.repo.acknowledgeSettlement(received.job.attempt,received.job.attempt);
    const winners=await Promise.all([received.repo.finishOne(received.target),received.repo.finishOne(received.target)]);
    assert.equal(winners.filter(Boolean).length,1);
    // Interrupt after fee settlement but before publication, then recover on the same host.
    const first=await executeDev(dir,'simulate');
    assert.equal(first.completePairs,4);assert.equal(first.globalStop,false);
    const second=await executeDev(dir,'simulate');
    assert.deepEqual(second,first);assert.equal((await ledger.snapshot()).total.calls,8);
    const countBefore=(await pool.query('SELECT count(*)::int AS n FROM '+cells[1].namespace+'.episodes WHERE save_id=$1',[cells[1].save])).rows[0].n;
    const view=await received.repo.read(cells[1].owner,cells[1].save,cells[1].turn);
    assert.ok(acceptsVisualCallback(view,view.visual));
    assert.equal((await received.repo.archive(cells[1].owner,cells[1].save,2147483648)).some(row=>row.state==='PUBLISHED'),true);
    assert.equal((await pool.query('SELECT count(*)::int AS n FROM '+cells[1].namespace+'.episodes WHERE save_id=$1',[cells[1].save])).rows[0].n,countBefore);
    assert.equal(await received.repo.read('irrelevant-owner',cells[1].save,cells[1].turn),null);
    assert.ok(await received.repo.invalidate(cells[1].owner,cells[1].save));
    for (const cell of cells.filter(c=>c.save===cells[1].save)) {
      assert.equal(await repositoryFor(pool,cell).read(cell.owner,cell.save,cell.turn),null);
    }
    assert.equal(await received.repo.receive(received.job,await received.evidence()),false);
    assert.ok(!acceptsVisualCallback(await received.repo.read(cells[1].owner,cells[1].save,cells[1].turn),view.visual));
    await assert.rejects(executeDev(dir,'simulate'),/FROZEN_HOST_JOB_DRIFT/);
    const watch=await pool.query('SELECT kind,count(*)::int AS n FROM n3h_dev_rules.watch_events WHERE save_id=$1 GROUP BY kind',[cells[1].save]);
    assert.equal(watch.rows.length,2);assert.ok(watch.rows.every(row=>row.n===1));
  } finally {await pool.end();}
});

test('after send without a durable reply, quarantine the provider; preserve other complete pairs',async()=>{
  const {dir,cells,pool,ledger,claim}=await prepare();
  try {
    const lost=await claim(cells[0]);await lost.reserve();assert.ok(await lost.send());
    // Even if the external response had arrived in process memory, a crash here has the same durable evidence.
    await lost.evidence();
    const report=await executeDev(dir,'simulate');
    assert.equal(report.results[0].state,'OUTCOME_UNKNOWN');
    assert.equal(report.results[1].state,'NOT_DISPATCHED_PROVIDER_STOP');
    assert.equal(report.completePairs,2);assert.equal(report.globalStop,false);
    const before=(await ledger.snapshot()).total.calls;
    assert.equal(before,5);
    const late=await lost.evidence();
    assert.equal(await lost.repo.receive(lost.job,late),false);
    assert.equal((await lost.repo.read(cells[0].owner,cells[0].save,cells[0].turn)).artifact.deliveryKind,'FACTUAL_FALLBACK');
    const resumed=await executeDev(dir,'simulate');
    assert.equal(resumed.completePairs,2);
    assert.equal((await ledger.snapshot()).total.calls,before);
  } finally {await pool.end();}
});

test('an over-window response remains in raw evidence, stops its provider and earns no complete pair',async()=>{
  const {dir,cells,pool}=await prepare();
  try {
    const report=await executeDev(dir,'simulate',(profile,cell)=>async (...args)=>{
      const response=await simulatedProvider(profile)(...args);
      if (cell.id===cells[0].id) response.inputTokens=8193;
      return response;
    });
    assert.equal(report.results[0].input,8193);
    assert.equal(report.results[0].decision,'PROVIDER');
    assert.notEqual(report.results[0].state,'PUBLISHED');
    assert.equal(report.completePairs,2);
    assert.equal(report.globalStop,false);
  } finally {await pool.end();}
});

test('durably reserved, before send, recovers at zero; a held slot cannot be counted as delivery',async()=>{
  const {dir,cells,pool,ledger,claim}=await prepare();
  try {
    const unsent=await claim(cells[0]);await unsent.reserve();
    const report=await executeDev(dir,'simulate');
    assert.equal(report.results[0].state,'WITHHELD');
    assert.equal((await ledger.snapshot()).settledAttempts[unsent.job.attempt].costCny,0);
    assert.equal((await pool.query('SELECT attempts FROM '+cells[0].namespace+'.jobs WHERE attempt=$1',[unsent.job.attempt])).rows[0].attempts,0);
    const fee=knownCost({servedModel:'gpt-6-luna',inputTokens:22000,outputTokens:2048,protocolError:'SCHEMA_INVALID'},
      {provider:'openai'},false);
    assert.ok(fee>cells.find(c=>c.provider==='openai').estimate);
  } finally {await pool.end();}
});
