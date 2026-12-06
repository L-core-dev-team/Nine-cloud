import assert from 'node:assert/strict';
import { fork } from 'node:child_process';
import { randomBytes } from 'node:crypto';
import { once } from 'node:events';
import { setTimeout as delay } from 'node:timers/promises';
import { poolForDev } from '../../apps/api/scripts/narrative-engine/n3h-candidate.mjs';
import { chromium } from 'playwright';

const origin = 'http://127.0.0.1:19784';
const session = randomBytes(32).toString('hex');
const browser = await chromium.launch({headless:true,channel:'msedge'});
const page = await browser.newPage();
const results = {};
let host;

async function start(mode) {
  const child = fork(new URL('./play.mjs',import.meta.url),[],{silent:true,windowsHide:true,env:{...process.env,
    JIUXIAO_NARRATIVE_N3:mode,N3_PLAY_PORT:'19784',N3_API_PORT:'19783',N3_SESSION_SECRET:session,
    N3_TEST_DATABASE_URL:'postgresql://postgres:n3local@127.0.0.1:15574/jiuxiao_n3_test'}});
  host = child;
  child.stdout.resume();
  let diagnostics = '';
  child.stderr.on('data',b=>{ diagnostics = (diagnostics+b.toString()).slice(-1200); });
  for (let n=0;n<150;n++) {
    if (child.exitCode !== null) throw Error('HOST_EXIT:'+child.exitCode+' '+diagnostics);
    if ((await fetch(origin+'/ready').catch(()=>null))?.ok) return;
    await delay(150);
  }
  throw Error('HOST_NOT_READY');
}
async function stop() {
  if (!host || host.exitCode !== null) return;
  const exited = once(host,'exit');
  host.send('stop');
  await exited;
}
async function play(mode) {
  await start(mode);
  await page.goto(origin);
  await page.locator('#new').click();
  await page.waitForFunction(()=>document.querySelector('#location').textContent.includes('修订 0'))
    .catch(async error=>{ throw Error('CREATE_SAVE_UI: '+await page.locator('#status').textContent(),{cause:error}); });
  const save = await page.evaluate(()=>sessionStorage.getItem('n3-active-save'));
  await page.locator('#action').fill('观察渡船');
  await page.locator('#send').click();
  await page.waitForFunction(()=>document.querySelector('#status').textContent.includes('PUBLISHED'));
  const path = origin+'/api/games/'+save+'/narrative/n3/archive';
  const read = async()=> (await page.request.get(path)).json();
  const first = (await read()).items[0];
  assert.equal(first.artifact.source,'simulated-provider');
  assert.equal(first.artifact.deliveryKind,'LITERARY');
  assert.equal(first.binding.afterRevision,1);
  assert.equal(first.isCurrent,true);
  assert.ok(first.factualFeedback.length>0 && first.scope.worldId);
  assert.equal(first.visual.binding.receiptId,first.binding.receiptId);
  await page.reload();
  await page.waitForFunction(()=>document.querySelector('#status').textContent.includes('PUBLISHED'));
  assert.equal((await read()).items[0].artifact.renderedHash,first.artifact.renderedHash);
  const pool=poolForDev();
  try {
    const cost=await pool.query(`SELECT c.state,c.settlement_ref=c.attempt::text AS settled,c.request_sha=j.request_sha AS bound
      FROM narrative_n3_private.jobs j JOIN narrative_n3_private.attempt_cost c USING(attempt)
      WHERE j.save_id=$1 AND j.binding->>'receiptId'=$2`,[save,first.binding.receiptId]);
    assert.deepEqual(cost.rows,[{state:'SIMULATED_ZERO',settled:true,bound:true}]);
  } finally {await pool.end();}
  results[mode]={revision:1,accounting:'SIMULATED_ZERO_SETTLED',source:first.artifact.source,receipt:first.binding.receiptId,refresh:true};
  await stop();
  return {save,path,first};
}
try {
  const old = await play('simulated-n3h');
  await start('off');
  assert.equal((await page.request.get(old.path)).status(),404);
  assert.equal((await (await page.request.get(origin+'/api/games/'+old.save)).json()).save.revision,1);
  results.off={originalSaveReadable:true,narrativeRoute:404};
  await stop();
  await start('simulated-n3h');
  assert.equal((await (await page.request.get(old.path)).json()).items[0].artifact.renderedHash,old.first.artifact.renderedHash);
  await page.reload();
  await page.waitForFunction(()=>document.querySelector('#status').textContent.includes('PUBLISHED'));
  page.once('dialog',dialog=>dialog.accept());
  const erased = page.waitForResponse(response=>response.url()===old.path && response.request().method()==='DELETE');
  await page.locator('#erase').click();
  assert.equal((await erased).status(),204);
  assert.equal((await (await page.request.get(old.path)).json()).items.length,0);
  assert.equal((await (await page.request.get(origin+'/api/games/'+old.save)).json()).save.revision,1);
  results.restore={previousArchiveReadable:true,erasure:true,worldRevision:1};
  await stop();
  await play('simulated-n1r');
  console.log(JSON.stringify(results,null,2));
} finally { await stop(); await browser.close(); }
