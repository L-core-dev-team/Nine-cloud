import { dedicatedBytes } from '../../scripts/tianguang/profile.mjs';
import { contrastFrames } from './tianguang-contrast.mjs';
import assert from 'node:assert/strict';
import { mkdir, writeFile } from 'node:fs/promises';
import { resolve, join } from 'node:path';
import { randomUUID } from 'node:crypto';
import { chromium } from 'playwright';

const origin = process.argv[3] || 'http://127.0.0.1:15174';
assert.ok(['http://127.0.0.1:15174','http://127.0.0.1:15175'].includes(origin));
const out = resolve(process.argv[2] || 'test-results/tianguang');
await mkdir(out,{recursive:true});
const executablePath = process.env.PLAYWRIGHT_BROWSER_EXECUTABLE;
const browser = await chromium.launch({executablePath,
  channel: process.platform==='win32' && !executablePath ? 'msedge' : undefined,
  args: process.platform==='win32'?['--use-angle=d3d11','--force_high_performance_gpu']:[]});
const context = await browser.newContext({viewport:{width:1600,height:900},recordVideo:{dir:out,size:{width:1280,height:720}}});
// Record only the game's Web Audio master, with no microphone or OS loopback access.
await context.addInitScript(() => {
  const connect = AudioNode.prototype.connect;
  AudioNode.prototype.connect = function(...args) {
    if (args[0] instanceof AudioDestinationNode && !window.stopSceneAudio) {
      const tap = this.context.createMediaStreamDestination();
      connect.call(this,tap);
      const recorder = new MediaRecorder(tap.stream);
      const chunks = [];
      recorder.ondataavailable = event => chunks.push(event.data);
      window.stopSceneAudio = () => new Promise(resolve => {
        recorder.onstop = async () => {
          const bytes = new Uint8Array(await new Blob(chunks).arrayBuffer());
          resolve(Array.from(bytes));
        };
        recorder.stop();
      });
      window.sceneAudioStartedAt=Date.now();
      recorder.start();
    }
    return Reflect.apply(connect,this,args);
  };
});
const page=await context.newPage();
const gpuBaseline=await dedicatedBytes(browser);
const errors=[];
const diagnostics=[];
page.on('console',m=>{if(m.type()==='warning'||m.type()==='error')diagnostics.push(m.text().slice(0,350));});
page.on('pageerror', e=>errors.push(e.message));
const request = async (path, data) => {
  const response=await (data ? context.request.post(origin+path,{data,headers:{origin}}) : context.request.get(origin+path));
  assert.ok(response.ok(),path+' '+response.status()+' '+(response.ok()?'':await response.text()));
  return response.json();
};
try {
  await page.goto(origin+'/new?scene.tianguang=1');
  await page.getByRole('button',{name:'下一步'}).click();
  await page.getByRole('button',{name:'下一步'}).click();
  const created=page.waitForResponse(r=>r.request().method()==='POST'&&new URL(r.url()).pathname==='/api/games');
  const entered=performance.now();
  await page.getByTestId('create-server-game').click();
  const createResponse=await created;
  assert.ok(createResponse.ok(),'game creation HTTP '+createResponse.status());
  const {save}=await createResponse.json();
  let game='/api/games/'+save.saveId;
  const scene=page.getByTestId('tianguang-scene');
  await scene.waitFor();
  const entryMs=Math.round(performance.now()-entered);
  const action=async(text)=>{
    const before=Number(await scene.getAttribute('data-revision'));
    await page.getByTestId('p2-action-input').fill(text);
    await page.getByTestId('p2-submit-action').click();
    await page.locator('[data-testid="tianguang-scene"][data-revision="'+(before+1)+'"]').waitFor({timeout:15000});
  };
  async function suggestion(kind) {
    const {actions} = await request(game+'/action-suggestions');
    const choice=actions.find(item=>item.kind===kind);
    assert.ok(choice, JSON.stringify(actions.map(item=>[item.kind,item.label])));
    let button=page.getByRole('button',{name:choice.label,exact:true});
    if (!(await button.isVisible())) {
      await page.getByRole('button',{name:'更多行动',exact:true}).click();
      button=page.getByRole('dialog').getByRole('button',{name:choice.label,exact:true});
    }
    await button.click();
    const revision=Number(await scene.getAttribute('data-revision'));
    await page.getByTestId('p2-submit-action').click();
    await page.locator('[data-testid="tianguang-scene"][data-revision="'+(revision+1)+'"]').waitFor();
  }
  const record=[];
  const perf=[];
  async function cameras(prefix) {
    for(const [id,label] of [['wide','远望'],['approach','平视'],['interaction','近景'],['detail','细察']]) {
      await scene.getByRole('button',{name:'镜与声'}).click();
      await page.evaluate(()=>{
        window.frameIntervals=[]; let prev=performance.now();
        function sample(t){if(t>prev)window.frameIntervals.push(t-prev);prev=t;window.frameHandle=requestAnimationFrame(sample);}
        window.frameHandle=requestAnimationFrame(sample);
      });
      const start=performance.now();
      await scene.getByRole('button',{name:label,exact:true}).click();
      await scene.getByRole('button',{name:'镜与声'}).click();
      await page.locator('[data-testid="tianguang-scene"][data-camera="'+id+'"]:is([data-tier=T1],[data-tier=T2])').waitFor();
      const clickToReadyMs=Math.round(performance.now()-start);
      const frameIntervals=await page.evaluate(()=>{cancelAnimationFrame(window.frameHandle);return window.frameIntervals;});
      perf.push({place:prefix,camera:id,clickToReadyMs,frameIntervals});
      await capture(prefix+'-'+id);
    }
    await scene.getByRole('button',{name:'镜与声'}).click();
    await scene.getByRole('button',{name:'跟随回合切镜'}).click();
    await scene.getByRole('button',{name:'镜与声'}).click();
  }
  async function capture(label, anchors=false) {
    await page.locator('[data-testid="tianguang-scene"]:is([data-tier="T1"],[data-tier="T2"])').waitFor();
    const spec=(await request(game+'/view')).sceneSpec;
    const stand=spec.stand;
    const expected=[...new Set(spec.anchors.filter(a=>a.kind==='fact').map(a=>a.objectId))].sort();
    assert.equal(await scene.getAttribute('data-place'), stand.placeId);
    for (const [width,height] of [[390,844],[834,1194],[1600,900]]) {
      await page.setViewportSize({width,height});
      await page.evaluate(()=>new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r))));
      const hits=await scene.locator('[data-anchor-object]').evaluateAll(nodes=>nodes.map(el=>{
        const box=el.getBoundingClientRect();const x=box.left+box.width/2,y=box.top+box.height/2;
        return {id:el.dataset.anchorObject,w:box.width,h:box.height,x,y,reachable:el.contains(document.elementFromPoint(x,y))};
      }));
      assert.deepEqual(hits.map(h=>h.id).sort(),expected);
      if(anchors) assert.ok(hits.length,'Expected at least one authorized fact anchor');
      for(const h of hits) assert.ok(h.w>=44&&h.h>=44&&h.x>=22&&h.x<=width-22&&h.y>=22&&h.y<=height-22&&h.reachable,JSON.stringify(h));
      await page.screenshot({path:join(out,label+'-'+width+'.png')});
      if(label==='overlook') await contrastFrames(page,out);
      record.push({label,width,height,stand,mode:await scene.getAttribute('data-mode'),tier:await scene.getAttribute('data-tier'),hits});
    }
  }
  await capture('arrival');
  await scene.getByRole('button',{name:'镜与声'}).click();
  await scene.getByRole('button',{name:'听山水'}).click();
  await scene.locator('[data-sound-status="on"]').waitFor();
  await scene.getByRole('button',{name:'镜与声'}).click();
  await cameras('ferry');
  await action('对岑九说：这石头怎么办');
  await capture('talk');
  await action('去望气台');
  await action('观察落石堵渡');
  await capture('overlook',true);
  await scene.locator('[data-state-layer=flock]').waitFor();
  await cameras('platform');
  await scene.locator('[data-anchor-object]').first().click();
  await scene.locator('[data-fact-id]').first().click();
  const passage=page.locator('.tg-quote').first();
  await passage.click();
  const sent=page.waitForRequest(req=>req.method()==='POST' && /\/turns$/.test(new URL(req.url()).pathname));
  await action('细察落石堵渡');
  const turn=(await sent).postDataJSON();
  const encoded=JSON.stringify(turn);
  assert.ok(encoded.includes('quoteSpan')&&encoded.includes('clue_rockslide'),'missing signed passage citation');
  await action('去芦花渡');
  assert.equal((await request(game+'/view')).sceneSpec.clearance,true);
  await suggestion('quest');
  await writeFile(join(out,'scene-audio.webm'),Buffer.from(await page.evaluate(()=>window.stopSceneAudio())));
  await action('去望气台'); await action('去折桂坪');
  await capture('ridge');
  await cameras('settlement');
  await scene.getByRole('button',{name:'读',exact:true}).click();
  assert.equal(await scene.getAttribute('data-mode'),'du');
  await page.reload(); await scene.waitFor();
  assert.equal(await scene.getAttribute('data-place'),'loc_zheguiping');
  const revision=await scene.getAttribute('data-revision');
  await page.locator('.story-help summary').click();
  await page.getByRole('button',{name:'切回原行旅界面'}).click();
  assert.equal(await scene.count(),0);
  assert.equal(String((await request(game)).save.revision),revision);
  const second=(await request('/api/games',{idempotencyKey:randomUUID(),choices:{memoryMode:'continue'}})).save;
  game='/api/games/'+second.saveId;
  await page.emulateMedia({reducedMotion:'reduce'});
  await page.goto(origin+'/game/'+second.saveId+'?scene.tianguang=1');
  await scene.waitFor();
  await action('对岑九说：这石头怎么办');
  await suggestion('acquire_item');
  await action('去渡口作业位');
  await action('使用避水符在渡口作业位');
  await action('赶走灰羽鸦');
  assert.equal(await scene.getAttribute('data-mode'),'dou');
  const gpuResident=await dedicatedBytes(browser);
  await capture('combat');
  assert.equal(await scene.locator('[data-state-layer=flock]').count(),0);
  await scene.getByRole('button',{name:'镜与声'}).click();
  // Force both device loss paths on the real combat screen. The same turn input
  // and authorized DOM evidence must remain available after the canvas drops out.
  async function measureLoss(tier) {
    assert.equal(await scene.getAttribute('data-tier'),tier);
    const fallbackMs=await scene.evaluate(async (el,tier)=>{
      const canvas=el.querySelector('.tg-canvas');
      const start=performance.now();
      if(tier==='T2') canvas.getContext('webgpu').getConfiguration().device.destroy();
      else canvas.getContext('webgl2').getExtension('WEBGL_lose_context').loseContext();
      while(el.dataset.tier!=='T0' && performance.now()-start<1200)
        await new Promise(resolve=>requestAnimationFrame(resolve));
      return el.dataset.tier==='T0' ? performance.now()-start : null;
    },tier);
    assert.ok(fallbackMs!==null && fallbackMs<=1000,tier+' fallback '+fallbackMs);
    assert.ok(await page.getByTestId('p2-action-input').isEnabled());
    return fallbackMs;
  }
  const loss={T2:await measureLoss('T2')};
  await scene.getByRole('combobox',{name:'画面'}).selectOption('webgl2');
  await page.locator('[data-testid=tianguang-scene][data-tier=T1]').waitFor();
  loss.T1=await measureLoss('T1');
  await writeFile(join(out,'desktop-context-loss.json'),JSON.stringify(loss,null,2));
  await scene.getByRole('combobox',{name:'画面'}).selectOption('text');
  await page.locator('[data-testid=tianguang-scene][data-tier=T0]').waitFor();
  await scene.getByRole('button',{name:'镜与声'}).click();
  await suggestion('quest');
  await page.reload();await scene.waitFor();
  assert.equal(await scene.getAttribute('data-quality'),'text');
  const combatView=await request(game+'/view');
  assert.equal(combatView.quest[0].rewardClaimed,true);
  assert.equal(combatView.sceneSpec.clearance,true);
  const resources=await page.evaluate(()=>performance.getEntriesByType('resource').filter(e=>new URL(e.name).pathname.startsWith('/tianguang/')).reduce((sum,e)=>sum+e.transferSize,0));
  const ax=await page.locator('main').ariaSnapshot();
  assert.ok(ax.includes('接下来，你想怎么做'));
  await writeFile(join(out,'accessibility.txt'),ax);
  // Separate normal-speed, fixed-viewport replay on the same authorized save.
  // Keep the evidence video and the game sound as independent recordings.
  const filmStart=Date.now();
  const film=await context.newPage();
  await film.setViewportSize({width:1600,height:900});
  await film.goto(origin+'/game/'+save.saveId+'?scene.tianguang=1');
  const filmScene=film.getByTestId('tianguang-scene');
  const panel=filmScene.getByRole('button',{name:'镜与声'});
  await panel.click();
  await filmScene.getByRole('combobox',{name:'画面'}).selectOption('auto');
  await filmScene.getByRole('button',{name:'听山水'}).click();
  await filmScene.locator('[data-sound-status=on]').waitFor();
  await panel.click();
  const filmOffsetMs=await film.evaluate(()=>window.sceneAudioStartedAt)-filmStart;
  for(const [name,place] of [['去望气台','loc_wangqitai'],['去芦花渡','loc_luhuadu']]){
    await film.waitForTimeout(2200);
    await film.getByTestId('p2-action-input').pressSequentially(name,{delay:190});
    await film.getByTestId('p2-submit-action').click();
    await film.locator('[data-testid=tianguang-scene][data-place="'+place+'"]').waitFor();
  }
  await film.waitForTimeout(2700);
  await film.getByTestId('p2-action-input').fill('对岑九说：这石头怎么办');
  await film.getByTestId('p2-submit-action').click();
  await film.locator('[data-testid=tianguang-scene][data-mode=tan]').waitFor();
  await film.waitForTimeout(2400);
  const demoAudio=await film.evaluate(()=>window.stopSceneAudio());
  await writeFile(join(out,'walk-audio.webm'),Buffer.from(demoAudio));
  const video=film.video();
  await film.close();
  await video.saveAs(join(out,'walk-video.webm'));
  await writeFile(join(out,'walk.json'),JSON.stringify({audioOffsetMs:filmOffsetMs},null,2));
  assert.deepEqual(errors,[]);
  await writeFile(join(out,'journey.json'),JSON.stringify({record,errors,perf,sceneResourceTransferBytes:resources,
    rollbackRevision:revision,combatReward:true,entryMs,gpuProcessDedicatedBytes:{blank:gpuBaseline,afterTurns:gpuResident},fixture:'two real local saves, all turns and rewards submitted in the browser'},null,2));

} catch(e) {
  await page.screenshot({path:join(out,'failure.png')}).catch(()=>{});
  console.error(await page.getByTestId('tianguang-scene').evaluate(s=>({...s.dataset})).catch(()=>null),diagnostics.slice(-12));
  console.error((await page.locator('body').innerText().catch(()=>'' )).slice(-2200), errors);
  throw e;
} finally {await context.close();await browser.close();}
