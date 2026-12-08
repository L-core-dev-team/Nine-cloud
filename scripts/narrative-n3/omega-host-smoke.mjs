import assert from 'node:assert/strict';
import {fork} from 'node:child_process';
import {once} from 'node:events';
import {setTimeout as delay} from 'node:timers/promises';
import {chromium} from 'playwright';

const origin='http://127.0.0.1:19874';
if ((await fetch(origin+'/ready').catch(()=>null)) || (await fetch('http://127.0.0.1:19873/ready').catch(()=>null))) throw Error('TEST_PORT_IN_USE');
const secret=crypto.randomUUID()+crypto.randomUUID();
let errorLog='',host,browser;
async function startHost(operation) {
  host=fork(new URL('./play.mjs',import.meta.url),[],{silent:true,windowsHide:true,env:{
    ...process.env,N3_SESSION_SECRET:secret,JIUXIAO_NARRATIVE_N3:'fixture-omega',JIUXIAO_OMEGA_OPERATION:operation,
    N3_PLAY_PORT:'19874',N3_API_PORT:'19873',
  }});
  host.stdout.resume();
  host.stderr.on('data',chunk=>{errorLog=(errorLog+chunk).slice(-1200)});
  for (let i=0;i<150;i++) {
    if (host.exitCode!==null) throw Error('HOST_EXIT '+errorLog);
    if ((await fetch(origin+'/ready').catch(()=>null))?.ok) return;
    await delay(150);
  }
  throw Error('HOST_NOT_READY');
}
async function stopHost(){
  if(host?.connected && host.exitCode===null){const stopped=once(host,'exit');host.send('stop');await stopped}
}
try {
  await startHost('normal');
  browser=await chromium.launch({headless:true,...(process.env.PLAYWRIGHT_BROWSER_EXECUTABLE
    ? {executablePath:process.env.PLAYWRIGHT_BROWSER_EXECUTABLE}
    : process.platform==='win32'?{channel:'msedge'}:{})});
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
  assert.equal(first.story.items[0].exposed,false);
  const product=await page.context().newPage();
  await product.goto(origin+'/game/'+id);
  const article=product.locator('[data-reading-id="'+first.story.items[0].presentation.turnId+'"]');
  await article.getByText(body,{exact:true}).waitFor();
  assert.match(await article.textContent(),/我留到下一趟船/);
  await product.bringToFront();
  await article.getByText(body,{exact:true}).scrollIntoViewIfNeeded();
  await product.waitForFunction(async path=>(await (await fetch(path)).json()).story.items[0].exposed,path);
  assert.equal((await read()).story.items[0].readCodepoints,0);
  await article.getByRole('button',{name:'标记已读'}).click();
  await article.getByText('已读',{exact:true}).waitFor();
  assert.equal((await read()).story.items[0].readCodepoints,Array.from(body).length);
  await product.reload();
  await article.getByText(body,{exact:true}).waitFor();
  await article.getByText('已读',{exact:true}).waitFor();

  // Replay an out-of-order pending presentation into the real, already-published game view.
  const stale=structuredClone(first);
  Object.assign(stale.story.items[0].presentation,{status:'pending',publication:null});
  stale.story.items[0].text=null;
  const routeUrl='**/api/games/'+id+'/experience';
  const replay=product.waitForResponse(r=>r.url().endsWith('/experience') && r.headers()['x-omega-race']==='fixture');
  await product.route(routeUrl,route=>route.fulfill({json:stale,headers:{'x-omega-race':'fixture'}}));
  await replay;
  await product.evaluate(()=>new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r))));
  assert.equal(await article.getByText(body,{exact:true}).count(),1);
  await product.unroute(routeUrl);
  // A temporary read failure must retain already authorized prose and resume polling.
  const outage=product.waitForResponse(r=>r.url().endsWith('/experience') && r.status()===503);
  await product.route(routeUrl,route=>route.fulfill({status:503,json:{code:'ENV_UNAVAILABLE'}}));
  await outage;
  await product.getByText('卷宗暂时无法更新，正在重试。',{exact:true}).waitFor();
  assert.equal(await article.getByText(body,{exact:true}).count(),1);
  const resumed=product.waitForResponse(r=>r.url().endsWith('/experience') && r.status()===200);
  await product.unroute(routeUrl);
  await resumed;
  await product.getByText('卷宗暂时无法更新，正在重试。',{exact:true}).waitFor({state:'hidden'});
  assert.equal(await article.getByText(body,{exact:true}).count(),1);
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
  if (process.env.OMEGA_ROLLBACK_TEST) {
    const before=await read();
    await stopHost();
    await startHost('read-only');
    const result=await page.request.post(origin+'/api/games/'+id+'/turns',{headers:{Origin:origin},data:{text:'观察渡船',idempotencyKey:crypto.randomUUID(),expectedRevision:before.revision}});
    assert.equal(result.status(),503);
    assert.equal((await result.json()).code,'OMEGA_READ_ONLY');
    assert.deepEqual((await read()).story,before.story);
    await stopHost();
    await startHost('feedback-only');
    const turn=await page.request.post(origin+'/api/games/'+id+'/turns',{headers:{Origin:origin},data:{text:'对岑九说：这石头怎么办',idempotencyKey:crypto.randomUUID(),expectedRevision:before.revision,requestNarrative:true}});
    assert.equal(turn.status(),200);
    const feedback=await read();
    assert.equal(feedback.revision,before.revision+1);
    assert.equal(feedback.story.items[0].presentation.status,'not_requested');
    await stopHost();
    await startHost('normal');
    assert.deepEqual((await read()).story,feedback.story);
    const archive=await page.request.get(path+'/history?before=1&epoch='+first.scope.deletionEpoch);
    assert.equal((await archive.json()).story.items[0].text,body);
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
    rollback:Boolean(process.env.OMEGA_ROLLBACK_TEST),history21:Boolean(process.env.OMEGA_HISTORY_TEST),speechDelivered:true,refresh:true,anonymousDenied:true,erased:true,consumerCheck:Boolean(process.env.OMEGA_CONSUMER_TEST)}));
} finally {
  await browser?.close();
  await stopHost();
}
