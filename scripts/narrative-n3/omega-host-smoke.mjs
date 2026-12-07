import assert from 'node:assert/strict';
import {fork} from 'node:child_process';
import {once} from 'node:events';
import {setTimeout as delay} from 'node:timers/promises';
import {chromium} from 'playwright';

const origin='http://127.0.0.1:19874';
if ((await fetch(origin+'/ready').catch(()=>null)) || (await fetch('http://127.0.0.1:19873/ready').catch(()=>null))) throw Error('TEST_PORT_IN_USE');
const host=fork(new URL('./play.mjs',import.meta.url),[],{silent:true,windowsHide:true,env:{
  ...process.env,JIUXIAO_NARRATIVE_N3:'fixture-omega',N3_PLAY_PORT:'19874',N3_API_PORT:'19873',
}});
host.stdout.resume();
let errorLog='';
host.stderr.on('data',chunk=>{errorLog=(errorLog+chunk).slice(-1200)});
let browser;
try {
  for (let i=0;i<150;i++) {
    if (host.exitCode!==null) throw Error('HOST_EXIT '+errorLog);
    if ((await fetch(origin+'/ready').catch(()=>null))?.ok) break;
    await delay(150);
  }
  browser=await chromium.launch({headless:true,channel:'msedge'});
  const context=await browser.newContext();
  const page=await context.newPage();
  await page.goto(origin);
  await page.locator('#new').click();
  await page.waitForFunction(()=>document.querySelector('#location').textContent.includes('修订 0'));
  await page.locator('#action').fill('对岑九说：请替我留绳');
  await page.locator('#send').click();
  await page.waitForFunction(()=>document.querySelector('#status').textContent==='published').catch(async err=>{
    throw Error('PUBLICATION_WAIT '+await page.locator('#status').textContent()+' '+errorLog,{cause:err});
  });
  const body=await page.locator('#prose').textContent();
  assert.ok(body?.includes('模拟供应商'));
  assert.match(await page.locator('#feedback').textContent(),/我留到下一趟船/);
  const id=await page.evaluate(()=>sessionStorage.getItem('n3-active-save'));
  const path=origin+'/api/games/'+id+'/experience';
  const read=async()=>{const r=await page.request.get(path);assert.equal(r.status(),200);return r.json()};
  const first=await read();
  assert.equal(first.story.items[0].text,body);
  const promiseUrl=path+'/obligations?branch=root&epoch='+first.scope.deletionEpoch+'&revision=1';
  const promiseResponse=await page.request.get(promiseUrl);
  assert.equal(promiseResponse.status(),200);
  assert.ok((await promiseResponse.json()).items.some(row=>row.id==='omega.ferry.promise' && row.state==='OPEN'));
  assert.doesNotMatch(JSON.stringify(first),/omegaDynamics|stateDelta|creationRequestHash/);
  const stranger=await browser.newContext();
  assert.equal((await stranger.request.get(path)).status(),401);
  await stranger.close();
  await page.reload();
  await page.waitForFunction(()=>document.querySelector('#status').textContent==='published');
  assert.equal(await page.locator('#prose').textContent(),body);
  if (process.env.OMEGA_CAPTURE_PATH) await page.screenshot({path:process.env.OMEGA_CAPTURE_PATH});
  const product=await page.context().newPage();
  await product.goto(origin+'/game/'+id);
  const article=product.locator('[data-reading-id="'+first.story.items[0].presentation.turnId+'"]');
  await article.getByText(body,{exact:true}).waitFor();
  assert.match(await article.textContent(),/我留到下一趟船/);
  await product.reload();
  await article.getByText(body,{exact:true}).waitFor();

  if (process.env.OMEGA_CONSUMER_TEST) {
    const {checkExternalConsumers}=await import('./omega-consumer-smoke.mjs');
    await checkExternalConsumers(first,page,origin,read);
  }
  if (process.env.OMEGA_HISTORY_TEST) {
    const count=await product.evaluate(async ({id,revision})=>{
      let current=revision;
      while (current<21) {
        const response=await fetch('/api/games/'+id+'/turns',{method:'POST',headers:{'Content-Type':'application/json'},
          body:JSON.stringify({text:'观察渡船',idempotencyKey:crypto.randomUUID(),expectedRevision:current,requestNarrative:false})});
        const turn=await response.json();
        if (!response.ok || turn.status!=='accepted' || turn.receipt.resultingRevision!==current+1)
          throw Error('HISTORY_FIXTURE_TURN '+current+' '+response.status+' '+turn.status);
        current=turn.receipt.resultingRevision;
      }
      return current;
    },{id,revision:(await read()).revision});
    assert.equal(count,21);
    await product.reload();
    const older=product.getByRole('button',{name:'读取更早回合'});
    await older.waitFor();
    assert.equal(await article.count(),0);
    await older.click();
    await article.getByText(body,{exact:true}).waitFor();
    assert.equal(await product.locator('[data-reading-id]').count(),21);
    assert.equal(await older.count(),0);
  }
  await product.close();
  page.once('dialog',dialog=>dialog.accept());
  const erasure=page.waitForResponse(r=>r.request().method()==='DELETE');
  await page.locator('#erase').click();
  assert.equal((await erasure).status(),204);
  const after=await read();
  assert.deepEqual(after.story.items,[]);
  assert.equal((await page.request.get(promiseUrl)).status(),404);
  assert.ok(after.scope.deletionEpoch>first.scope.deletionEpoch);
  console.log(JSON.stringify({mode:'offline',rule:first.identity.ruleVersion,publication:first.story.items[0].presentation.publication,
    history21:Boolean(process.env.OMEGA_HISTORY_TEST),speechDelivered:true,refresh:true,anonymousDenied:true,erased:true,consumerCheck:Boolean(process.env.OMEGA_CONSUMER_TEST)}));
} finally {
  await browser?.close();
  if (host.exitCode===null && host.connected) {const stopped=once(host,'exit');host.send('stop');await stopped}
}
