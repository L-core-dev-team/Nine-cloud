#!/usr/bin/env node
/** Real main UI + cookie-authenticated API + disposable PostgreSQL + both
 * reviewed repository providers. Media timing adversaries are labelled below. */
import assert from 'node:assert/strict';
import {createHash,randomUUID} from 'node:crypto';
import {mkdir,readFile,writeFile} from 'node:fs/promises';
import {join,resolve} from 'node:path';
import {chromium} from 'playwright';

const out=resolve(process.argv[2]),origin=process.argv[3]??'http://127.0.0.1:15175';
assert.equal(origin,'http://127.0.0.1:15175');
assert.equal(process.env.NODE_ENV,'test');
await mkdir(out,{recursive:true});
const args=JSON.parse(process.env.PLAYWRIGHT_CHROMIUM_ARGS??'[]').filter(arg=>arg!=='--disable-web-security');
const browser=await chromium.launch({executablePath:process.env.PLAYWRIGHT_BROWSER_EXECUTABLE,args,headless:true});
const context=await browser.newContext({viewport:{width:1280,height:960}});
await context.addInitScript(()=>{
  localStorage.setItem('jx.tianguang.quality','webgl2');
  window.r05DecodeEvents=[];window.r05HoldFlock=false;window.r05ReleaseDecodes=[];
  const decode=HTMLImageElement.prototype.decode;
  HTMLImageElement.prototype.decode=function(...args){
    const path=new URL(this.src).pathname;
    return Reflect.apply(decode,this,args).then(value=>{
      if(window.r05HoldFlock&&path.endsWith('/detail.flock.webp')){
        const record={path,status:'real-decoded-held',width:this.naturalWidth};window.r05DecodeEvents.push(record);
        return new Promise(resolve=>window.r05ReleaseDecodes.push(()=>{record.status='released';resolve(value);}));
      }
      return value;
    });
  };
});
const page=await context.newPage();page.setDefaultTimeout(25_000);
const checks=[],turns=[],errors=[],reads=[],releasePending=[];
let game,saveId,phase='create',capturedDrop;
const hash=value=>createHash('sha256').update(value).digest('hex');
const report={status:'RUNNING',startedAt:new Date().toISOString(),browser:browser.version(),checks,turns,errors,
  externalModel:'NOT_RUN',generatedImage:'NOT_RUN',humanPlaytest:'NOT_RUN',
  scope:'Actual main UI in explicit VITE_R05_EXPERIENCE candidate mode; no companion server or mocked backend'};
page.on('pageerror',error=>errors.push(error.message));
page.on('request',request=>{const path=new URL(request.url()).pathname;if(request.method()==='GET'&&path.startsWith('/api/games/'))reads.push(path);});
async function saveReport(){await writeFile(join(out,'browser-result.json'),JSON.stringify({...report,phase},null,2)+'\n');}
async function check(name,ok,details={},level='real browser + authenticated HTTP + PostgreSQL'){
  checks.push({name,status:ok?'PASS':'FAIL',level,...details});await saveReport();assert.ok(ok,name);console.log('PASS '+name);
}
async function request(path,data){
  const response=data===undefined?await context.request.get(origin+path):await context.request.post(origin+path,{data,headers:{origin}});
  assert.ok(response.ok(),path+' HTTP '+response.status()+' '+await response.text());return response.json();
}
const read=()=>request(game+'/experience');
async function atRevision(revision){
  await page.waitForFunction(rev=>document.querySelector('[data-testid="p2-revision"]')?.textContent===String(rev),revision);
  await page.getByTestId('p2-action-input').waitFor({state:'visible'});
}
async function choose(predicate){
  const experience=await read(),action=experience.actions.find(predicate);assert.ok(action,'Actual authorized action required');
  const proposal=experience.integrations.genesis.opportunities.find(item=>item.actionId===action.id);assert.ok(proposal);
  let button=page.locator('[data-opportunity-id]').filter({hasText:proposal.title}).first();
  if(!await button.count()){
    await page.getByRole('button',{name:'更多行动',exact:true}).click();
    button=page.getByRole('dialog').getByRole('button',{name:proposal.title,exact:true});
  }
  await button.click();return {experience,action,proposal};
}
async function submit(expectedStatus=200){
  const result=page.waitForResponse(response=>response.request().method()==='POST'&&
    [game+'/turns','/api/turns'].includes(new URL(response.url()).pathname));
  await page.getByTestId('p2-submit-action').click();const response=await result,body=await response.json();
  assert.equal(response.status(),expectedStatus,JSON.stringify(body));
  if(expectedStatus===200){
    assert.equal(body.receipt.decision.status,'accepted',JSON.stringify(body));
    assert.equal(body.narrative.source,'deterministic');await atRevision(body.receipt.resultingRevision);
    turns.push({revision:body.receipt.resultingRevision,route:new URL(response.url()).pathname.replace(saveId,'<save>'),
      eventTypes:body.receipt.decision.events.map(event=>event.type),receiptSha256:hash(JSON.stringify(body.receipt)),narrativeSource:body.narrative.source});
  }
  return {body,request:response.request().postDataJSON()};
}
async function action(text){await page.getByTestId('p2-action-input').fill(text);return submit();}
async function displayed(){
  await page.locator('[data-testid="r05-visual"][data-status="displayed"][data-tier="T1"]').waitFor({timeout:60_000});
  return page.locator('.r05-visual-stage').screenshot();
}
async function capture(name){await page.screenshot({path:join(out,name+'.png'),fullPage:true});}
function deferred(){let resolve;const promise=new Promise(yes=>{resolve=yes;});return {promise,resolve};}

try{
  await page.goto(origin+'/new?scene.tianguang=1');
  await page.getByRole('button',{name:'下一步',exact:true}).click();await page.getByRole('button',{name:'下一步',exact:true}).click();
  const created=page.waitForResponse(response=>response.request().method()==='POST'&&new URL(response.url()).pathname==='/api/games');
  await page.getByTestId('create-server-game').click();const response=await created;assert.ok(response.ok());
  const body=await response.json();saveId=body.save.saveId;game='/api/games/'+saveId;await atRevision(0);
  const initial=await read();const cookies=(await context.cookies(origin)).filter(cookie=>cookie.name==='jx_session');
  await check('One real HttpOnly session serves the main world and both repository providers',cookies.length===1&&cookies[0].httpOnly&&
    initial.integrations.genesis.providerVersion==='genesis-public-opportunities-r05-v1'&&initial.integrations.visual.providerVersion==='yingjie-public-visual-r05-v1');
  await check('The opted-in main UI reads one experience endpoint, without split game/view/story/action reads',
    reads.length>0&&reads.every(path=>path.endsWith('/experience')),{pageReadPaths:reads.map(path=>path.replace(saveId,'<save>'))});

  phase='captured-opportunity-cas';
  const stale=await choose(action=>action.kind==='move'&&action.text==='去望气台');
  const external=await request(game+'/turns',{text:'观察渡船',expectedRevision:0,idempotencyKey:randomUUID(),requestNarrative:false});
  assert.equal(external.receipt.resultingRevision,1);
  await page.getByRole('button',{name:'重读当前经历',exact:true}).click();await atRevision(1);
  const refused=await submit(409);assert.equal(refused.body.code,'REVISION_CONFLICT');
  await check('A chosen opportunity retains its old revision after refresh and is not silently promoted',
    refused.request.expectedRevision===stale.experience.revision&&(await read()).revision===1,{selectedRevision:0,currentRevision:1});

  phase='typed-opportunity-dropped-response';
  const picked=await choose(action=>action.kind==='acquire_item');const dropDone=deferred();
  const dropRoute=async route=>{
    if(route.request().method()!=='POST')return route.continue();
    const response=await route.fetch();capturedDrop={body:await response.json(),request:route.request().postDataJSON()};
    assert.ok(response.ok());assert.equal(capturedDrop.body.receipt.decision.status,'accepted');
    await route.abort('failed');dropDone.resolve();await page.unroute('**/api/turns',dropRoute);
  };
  await page.route('**/api/turns',dropRoute);await page.getByTestId('p2-submit-action').click();await dropDone.promise;
  await page.getByRole('button',{name:'核对本次提交',exact:true}).waitFor();
  const recovered=page.waitForResponse(response=>response.request().method()==='POST'&&new URL(response.url()).pathname==='/api/turns');
  await page.getByRole('button',{name:'核对本次提交',exact:true}).click();const recoveryResponse=await recovered,recovery=await recoveryResponse.json();
  assert.ok(recoveryResponse.ok());await atRevision(2);
  await check('A real typed opportunity survives a lost committed response through the existing pending journal',
    capturedDrop.request.intent.kind===picked.action.intent.kind&&
    JSON.stringify(capturedDrop.request.intent.payload)===JSON.stringify(picked.action.intent.payload)&&
    JSON.stringify(recovery.receipt)===JSON.stringify(capturedDrop.body.receipt)&&(await read()).revision===2,
    {route:'/api/turns',kind:picked.action.intent.kind,settledRevision:2});

  phase='unknown-then-observed-picture';
  await choose(action=>action.kind==='move'&&action.text==='去望气台');await submit();
  const unknown=await read();
  await check('At the actual platform an unobserved obstruction stays text-only in the main UI',
    unknown.view.place.id==='loc_wangqitai'&&!unknown.view.currentFacts.some(fact=>fact.id==='clue_rockslide')&&
    unknown.integrations.visual.eligible===false&&await page.locator('.r05-visual-stage canvas').count()===0,
    {revision:unknown.revision,reason:unknown.integrations.visual.reason});
  const observed=await action('观察渡槽落石');const blocked=await read();const blockedPixels=await displayed();
  await writeFile(join(out,'blocked-canvas.png'),blockedPixels);await capture('blocked-main');
  await check('The first real observation joins the authoritative receipt, Genesis memory and actual GPU frame',
    blocked.integrations.visual.eligible&&blocked.integrations.visual.layers.length===1&&
    blocked.integrations.genesis.memories.some(memory=>memory.turnId===observed.body.receipt.idempotencyKey)&&
    await page.locator('.r05-visual-layer').count()===1&&blockedPixels.byteLength>10_000,
    {revision:blocked.revision,canvasSha256:hash(blockedPixels),bytes:blockedPixels.byteLength});
  const remembered=blocked.story.items.find(item=>item.receipt.idempotencyKey===observed.body.receipt.idempotencyKey);

  phase='late-real-decoded-layer';
  await page.evaluate(()=>{window.r05HoldFlock=true;});
  await action('观察渡槽落石');
  await page.waitForFunction(()=>window.r05DecodeEvents.some(row=>row.status==='real-decoded-held'&&row.width>0));
  const heldRefresh=deferred(),releaseRefresh=deferred(),refreshDelivered=deferred();releasePending.push(releaseRefresh.resolve);
  const slowRefresh=async route=>{
    const response=await route.fetch(),bytes=await response.body();heldRefresh.resolve();
    await releaseRefresh.promise;await route.fulfill({response,body:bytes});refreshDelivered.resolve();
  };
  await page.route('**'+game+'/experience',slowRefresh);
  const acknowledged=page.waitForResponse(response=>response.request().method()==='POST'&&new URL(response.url()).pathname===game+'/turns');
  const bypassPending=action('去芦花渡');void bypassPending.catch(()=>{});
  const confirmedBypass=await (await acknowledged).json();await heldRefresh.promise;
  await page.waitForFunction(revision=>!!document.querySelector(`[data-story-revision="${revision}"]`),confirmedBypass.receipt.resultingRevision);
  await check('A newer accepted clearance receipt retires the old visual before a slow experience refresh returns',
    await page.getByTestId('r05-visual').count()===0&&confirmedBypass.receipt.decision.events.some(event=>event.type==='quest.completed'),
    {confirmedRevision:confirmedBypass.receipt.resultingRevision},'real committed receipt; genuine subsequent experience response temporarily held');
  releaseRefresh.resolve();await refreshDelivered.promise;await page.unroute('**'+game+'/experience',slowRefresh);
  const bypass=await bypassPending;
  assert.ok(bypass.body.receipt.decision.events.some(event=>event.type==='quest.completed'));
  await action('去望气台');const clear=await read(),clearPixels=await displayed();
  await page.evaluate(()=>{window.r05HoldFlock=false;for(const release of window.r05ReleaseDecodes.splice(0))release();});
  await page.waitForFunction(()=>window.r05DecodeEvents.every(row=>row.status==='released'));
  await page.waitForTimeout(150);const afterLate=await displayed();
  await writeFile(join(out,'clear-canvas.png'),afterLate);await capture('clear-main');
  const decodeEvents=await page.evaluate(()=>window.r05DecodeEvents);
  await check('A genuinely decoded old bird layer cannot overlay the later cleared current frame',
    clear.view.obstacleCleared&&clear.integrations.visual.layers.length===0&&await page.locator('.r05-visual-layer').count()===0&&
    hash(clearPixels)===hash(afterLate)&&decodeEvents.length>0&&decodeEvents.every(row=>row.width>0&&row.status==='released'),
    {decodeEvents,currentRevision:clear.revision,clearCanvasSha256:hash(afterLate)},'real media decode completion delayed by browser test harness; actual GPU frame and real game turns');
  const laterObservation=await action('观察渡槽落石');const current=await read();
  const old=current.story.items.find(item=>item.receipt.idempotencyKey===observed.body.receipt.idempotencyKey);
  await check('New clear observation and old blocked history coexist without rewriting the original receipt or prose',
    laterObservation.body.receipt.decision.events.some(event=>event.payload?.observation?.condition==='rockslide_cleared')&&
    JSON.stringify(old)===JSON.stringify(remembered)&&!current.view.currentFacts.some(fact=>fact.id==='clue_rockslide'),
    {historicalRevision:remembered.receipt.resultingRevision,currentRevision:current.revision});

  phase='reload-and-replay';
  const revision=current.revision;await page.reload();await atRevision(revision);await displayed();
  const replay=await request('/api/turns',{...capturedDrop.request,requestNarrative:false});
  await check('Reload restores the same integrated world and a vanished opportunity replays only its old receipt',
    replay.receipt.idempotencyKey===capturedDrop.body.receipt.idempotencyKey&&replay.receipt.resultingRevision===2&&(await read()).revision===revision&&
    await page.locator('[data-testid="r05-memories"]').count()===1,{currentRevision:revision,replayedRevision:2});
  await page.getByTestId('r05-memories').locator('summary').click();
  await page.getByRole('button',{name:'回看这段经历',exact:true}).first().click();
  await check('Reading an old memory does not select an old current scene or execute another turn',
    (await read()).revision===revision&&await page.getByTestId('r05-visual').getAttribute('data-revision')===String(revision));

  phase='real-session-revocation-before-late-200';
  const held=deferred(),release=deferred(),delivered=deferred();releasePending.push(release.resolve);
  const delayRoute=async route=>{
    const response=await route.fetch(),bytes=await response.body();assert.equal(response.status(),200);held.resolve();
    await release.promise;try{await route.fulfill({response,body:bytes});report.latePrivateDelivery='fulfilled';}catch{report.latePrivateDelivery='cancelled-after-revocation';}finally{delivered.resolve();}
  };
  await page.route('**'+game+'/experience',delayRoute);
  await page.getByRole('button',{name:'重读当前经历',exact:true}).click();await held.promise;
  const loggedOut=await context.request.post(origin+'/api/auth/logout',{headers:{origin}});assert.ok(loggedOut.ok());
  const denied=page.waitForResponse(response=>new URL(response.url()).pathname==='/api/auth/session'&&response.status()===401);
  await page.evaluate(()=>window.dispatchEvent(new Event('focus')));await denied;
  await page.waitForFunction(()=>!document.querySelector('[data-testid="p2-revision"]')&&!document.querySelector('[data-testid="r05-visual"]'));
  release.resolve();await delivered.promise;await page.waitForTimeout(150);await page.unroute('**'+game+'/experience',delayRoute);
  await check('A real revoked cookie session retires the UI epoch before an earlier private HTTP 200 can return',
    await page.locator('[data-testid="r05-visual"], [data-testid="r05-memories"], .story-history-entry').count()===0&&
    await page.locator('.story-header h1').textContent()==='行旅');
  await capture('session-retired');
  const anonymous=await context.request.get(origin+game+'/experience');
  await check('The integrated endpoint denies the revoked session and exposes neither provider payload',anonymous.status()===401);
  await check('The actual browser journey has no uncaught page errors',errors.length===0,{errors});
  report.status='PASS';
}catch(error){report.status='FAIL';report.error=String(error);process.exitCode=1;try{await capture('failure');}catch{}}
finally{
  for(const release of releasePending)release();
  try{await page.evaluate(()=>{for(const release of window.r05ReleaseDecodes??[])release();});}catch{}
  report.completedAt=new Date().toISOString();await saveReport();await context.close();await browser.close();
  console.log(JSON.stringify({status:report.status,checks:checks.length,phase,error:report.error}));
}
