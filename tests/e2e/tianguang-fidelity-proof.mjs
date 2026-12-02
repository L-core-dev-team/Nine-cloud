// Read the same server save through the frozen A+ client and both new compositions.
import assert from 'node:assert/strict';
import { mkdir,writeFile } from 'node:fs/promises';
import { join,resolve } from 'node:path';
import { chromium } from 'playwright';
import { captureBaseline,chooseArt,digest,settleFrame } from './tianguang-art-review.mjs';
const out=resolve(process.argv[2]),origin='http://127.0.0.1:15179';
await mkdir(out,{recursive:true});
const browser=await chromium.launch({channel:process.platform==='win32'?'msedge':undefined});
try{
 const context=await browser.newContext({viewport:{width:1600,height:900},hasTouch:true});
 const page=await context.newPage();
 await page.goto(origin+'/new?scene.tianguang=1');
 await page.getByRole('button',{name:'下一步'}).click();
 await page.getByRole('button',{name:'下一步'}).click();
 const created=page.waitForResponse(r=>new URL(r.url()).pathname==='/api/games'&&r.request().method()==='POST');
 await page.getByTestId('create-server-game').click();
 const game='/api/games/'+(await (await created).json()).save.saveId;
 const scene=page.getByTestId('tianguang-scene');
 await scene.waitFor();
 async function view(){const r=await context.request.get(origin+game+'/view');assert.ok(r.ok());return r.json();}
 const initial=await view(),state=digest(JSON.stringify(initial));
 await captureBaseline({page,context,origin,game,out,stand:initial.sceneSpec.stand});
 const shots=[];
 for(const direction of ['fidelity','afterlight']){
   await chooseArt(page,direction);await settleFrame(page);
   const camera=await scene.getAttribute('data-camera');
   assert.equal(camera,'approach');
   await page.screenshot({path:join(out,direction+'.png')});
   assert.equal(digest(JSON.stringify(await view())),state);
   shots.push({direction,camera,state});
 }
 await chooseArt(page,'fidelity');
 await page.setViewportSize({width:390,height:844});
 const input=page.getByTestId('p2-action-input');
 await input.tap();
 await input.fill('观察渡口的落石'.repeat(13));
 await page.setViewportSize({width:390,height:494});
 await input.scrollIntoViewIfNeeded();assert.ok(await input.evaluate(el=>el===document.activeElement));
 await page.screenshot({path:join(out,'keyboard-viewport.png')});
 const submit=page.getByTestId('p2-submit-action');await submit.scrollIntoViewIfNeeded();
 const reach=await submit.evaluate(el=>{const r=el.getBoundingClientRect(),x=r.x+r.width/2,y=r.y+r.height/2;return {x,y,reachable:el.contains(document.elementFromPoint(x,y))};});
 assert.ok(reach.reachable,'short viewport submit blocked');
 assert.equal(digest(JSON.stringify(await view())),state);
 await page.setViewportSize({width:1600,height:900});
 async function turn(text){
   await input.fill(text);
   const sent=page.waitForResponse(r=>new URL(r.url()).pathname===game+'/turns' && r.request().method()==='POST');
   await submit.click();const response=await sent;assert.ok(response.ok());
   return response.json();
 }
 await turn('去那边');await page.getByRole('heading',{name:'再说具体一点'}).waitFor();
 assert.equal((await view()).revision,initial.revision);
 await page.screenshot({path:join(out,'clarification.png')});
 await turn('去望气台');
 await page.locator('[data-testid=tianguang-scene][data-place=loc_wangqitai]').waitFor();
 const blocked=await turn('去芦花渡');
 assert.ok(JSON.stringify(blocked).includes('RULE_ROAD_BLOCKED'),'expected authorized blocked-route receipt');
 const after=await view();assert.equal(after.sceneSpec.stand.placeId,'loc_wangqitai');
 await page.locator('[data-testid=tianguang-scene][data-revision="'+after.revision+'"]').waitFor();
 await page.screenshot({path:join(out,'blocked-route.png')});
 await writeFile(join(out,'proof.json'),JSON.stringify({state,stand:initial.sceneSpec.stand,shots,clarification:{revision:initial.revision},failedTravel:{code:'RULE_ROAD_BLOCKED',stand:after.sceneSpec.stand},keyboard:{simulation:'focused editable control, reduced layout viewport, desktop Edge touch emulation',reach}},null,2));
}finally{await browser.close();}
