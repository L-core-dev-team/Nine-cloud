import assert from 'node:assert/strict';
import { mkdir, writeFile } from 'node:fs/promises';
import { resolve, join } from 'node:path';
import { randomUUID } from 'node:crypto';
import { chromium } from 'playwright';

const origin = 'http://127.0.0.1:15174';
const out = resolve(process.argv[2] || 'test-results/tianguang');
await mkdir(out,{recursive:true});
const browser = await chromium.launch({executablePath:process.env.PLAYWRIGHT_BROWSER_EXECUTABLE,
  args: process.platform==='win32'?['--use-angle=d3d11','--force_high_performance_gpu']:[]});
const context = await browser.newContext({viewport:{width:1600,height:900},recordVideo:{dir:out,size:{width:1280,height:720}}});
const page=await context.newPage();
const errors=[];
page.on('pageerror', e=>errors.push(e.message));
const request = async (path, data) => {
  const response=await (data ? context.request.post(origin+path,{data,headers:{origin}}) : context.request.get(origin+path));
  assert.ok(response.ok(),path+' '+response.status()+' '+(response.ok()?'':await response.text()));
  return response.json();
};
try {
  await request('/api/auth/guest',{});
  const {save}=await request('/api/games',{idempotencyKey:randomUUID(),choices:{memoryMode:'continue'}});
  const game='/api/games/'+save.saveId;
  await page.goto(origin+'/game/'+save.saveId+'?scene.tianguang=1');
  const scene=page.getByTestId('tianguang-scene');
  await scene.waitFor();
  const action=async(text)=>{
    const before=Number(await scene.getAttribute('data-revision'));
    await page.getByTestId('p2-action-input').fill(text);
    await page.getByTestId('p2-submit-action').click();
    await page.locator('[data-testid="tianguang-scene"][data-revision="'+(before+1)+'"]').waitFor({timeout:15000});
  };
  const record=[];
  async function capture(label, anchors=false) {
    await page.locator('[data-testid="tianguang-scene"]:is([data-tier="T1"],[data-tier="T2"])').waitFor();
    const stand=(await request(game+'/view')).sceneSpec.stand;
    assert.equal(await scene.getAttribute('data-place'), stand.placeId);
    for (const [width,height] of [[390,844],[834,1194],[1600,900]]) {
      await page.setViewportSize({width,height});
      await page.evaluate(()=>new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r))));
      const hits=await scene.locator('[data-anchor-object]').evaluateAll(nodes=>nodes.map(el=>{
        const box=el.getBoundingClientRect();const x=box.left+box.width/2,y=box.top+box.height/2;
        return {id:el.dataset.anchorObject,w:box.width,h:box.height,x,y,reachable:el.contains(document.elementFromPoint(x,y))};
      }));
      if(anchors) assert.ok(hits.length,'Expected at least one authorized fact anchor');
      for(const h of hits) assert.ok(h.w>=44&&h.h>=44&&h.x>=22&&h.x<=width-22&&h.y>=22&&h.y<=height-22&&h.reachable,JSON.stringify(h));
      await page.screenshot({path:join(out,label+'-'+width+'.png')});
      record.push({label,width,height,stand,mode:await scene.getAttribute('data-mode'),tier:await scene.getAttribute('data-tier'),hits});
    }
  }
  await capture('arrival');
  await scene.getByRole('button',{name:'镜与声'}).click();
  await scene.getByRole('button',{name:'听山水'}).click();
  await scene.locator('[data-sound-status="on"]').waitFor();
  await scene.getByRole('button',{name:'收声'}).click();
  await scene.getByRole('button',{name:'镜与声'}).click();
  await action('对岑九说：这石头怎么办');
  await capture('talk');
  await action('去望气台');
  await action('观察落石堵渡');
  await capture('overlook',true);
  await scene.locator('[data-anchor-object]').first().click();
  await scene.locator('[data-fact-id]').first().click();
  await action('细察落石堵渡');
  await action('去芦花渡');
  const gameState=(await request(game)).save;
  const reward=await request('/api/turns',{intent:{saveId:save.saveId,actorId:save.state.playerId,expectedRevision:gameState.revision,idempotencyKey:randomUUID(),branchId:'root',kind:'quest',payload:{questId:'quest_first_clearance',choiceId:'claim_reward'}},requestNarrative:false});
  assert.equal(reward.receipt.decision.status,'accepted');
  await page.reload(); await scene.waitFor();
  await action('去望气台'); await action('去折桂坪');
  await capture('ridge');
  await scene.getByRole('button',{name:'读',exact:true}).click();
  assert.equal(await scene.getAttribute('data-mode'),'du');
  await page.reload(); await scene.waitFor();
  assert.equal(await scene.getAttribute('data-place'),'loc_zheguiping');
  assert.deepEqual(errors,[]);
  await writeFile(join(out,'journey.json'),JSON.stringify({record,errors,fixture:'real local guest and authoritative save; reward claimed through HTTP'},null,2));
} catch(e) {
  await page.screenshot({path:join(out,'failure.png')}).catch(()=>{});
  console.error((await page.locator('body').innerText().catch(()=>'' )).slice(-2200), errors);
  throw e;
} finally {await context.close();await browser.close();}
