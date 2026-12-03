import assert from 'node:assert/strict';
import { mkdir, writeFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import { chromium } from 'playwright';
import { captureFilm, installAudioRecorder } from './tianguang-film.mjs';

const origin=process.argv[3]??'http://127.0.0.1:15181';
assert.ok(['http://127.0.0.1:15181','http://127.0.0.1:15189'].includes(origin),'R3验收只连接本机试玩或隔离验收宿主');
const dir=resolve(process.argv[2]??'test-results/r3-world');
await mkdir(dir,{recursive:true});
const browser=await chromium.launch({channel:process.platform==='win32'?'msedge':undefined});
try {
  const ctx=await browser.newContext({viewport:{width:1600,height:900},recordVideo:{dir,size:{width:1280,height:720}}});
  await installAudioRecorder(ctx);
  const saveId=await captureFilm(ctx,origin,dir,async path=>{
    const r=await ctx.request.get(origin+path);
    try {assert.ok(r.ok(),path+' '+r.status());return await r.json();} finally {await r.dispose();}
  },'r3');
  const page=await ctx.newPage();
  await page.goto(origin+'/game/'+saveId+'?scene.tianguang=1');
  const scene=page.getByTestId('tianguang-scene');
  await scene.waitFor();
  const get=async path=>{const r=await ctx.request.get(origin+'/api/games/'+saveId+path);try{assert.ok(r.ok());return await r.json();}finally{await r.dispose();}};
  await scene.getByRole('button',{name:'打开行旅卷宗'}).click();
  const dialog=page.getByRole('dialog');
  await dialog.getByText('本机副本',{exact:true}).click();
  assert.equal(await dialog.getByRole('button',{name:'删除本机副本'}).count(),0);
  assert.ok((await get('/story')).items.every(e=>e.text===null));
  await page.keyboard.press('Escape');
  async function move(text){
    const before=Number(await scene.getAttribute('data-revision'));
    await page.getByTestId('p2-action-input').fill(text);
    await page.getByTestId('p2-submit-action').click();
    await page.locator('[data-testid=tianguang-scene][data-revision="'+(before+1)+'"]').waitFor();
    return get('/view');
  }
  let view=await move('去望气台');view=await move('去芦花渡');
  for(let n=0;n<24 && view.gameMinute%1440<660;n++){
    view=await move('去望气台');view=await move('去芦花渡');
  }
  assert.ok(view.gameMinute%1440>=660 && view.gameMinute%1440<780);
  assert.ok(!view.presentNpcs.some(n=>n.id==='npc_cenjiu'));
  assert.ok(!(await get('/action-suggestions')).actions.some(a=>a.id.startsWith('talk:npc_cenjiu')));
  assert.equal(await scene.getByRole('button',{name:'谈',exact:true}).count(),0);
  const denied=await get('/npcs/npc_cenjiu/memory-recall?utterance='+encodeURIComponent('还记得落石？'));
  assert.equal(denied.recall,null);
  await page.screenshot({path:resolve(dir,'absent.png')});
  // Exercise the fallback in the same browser with the same server save.
  await page.goto(origin+'/game/'+saveId+'?scene.tianguang=0');
  await page.getByTestId('p2-action-input').waitFor();
  assert.equal(await page.getByTestId('tianguang-scene').count(),0);
  assert.deepEqual(await get('/view'),view);
  await page.setViewportSize({width:390,height:844});
  await page.goto(origin+'/game/'+saveId+'?scene.tianguang=1');await scene.waitFor();
  const read=scene.getByRole('button',{name:'观',exact:true});
  await read.focus();await page.keyboard.press('Enter');
  const practice=scene.getByRole('button',{name:'调息一刻'});
  const place=await scene.locator('.tg-place').boundingBox();
  const caption=await scene.locator('.r3-body figcaption').boundingBox();
  assert.ok(place && caption && place.y+place.height+4<=caption.y,
    'The place and weather inscription needs its own space above the breathing instruction');
  assert.ok(await practice.evaluate(el=>{
    const r=el.getBoundingClientRect();
    return r.left>=0 && r.right<=innerWidth && el.contains(document.elementFromPoint(r.x+r.width/2,r.y+r.height/2));
  }));
  for(const button of await scene.locator('.tg-chrome nav button, .tg-tools > button').all()) {
    assert.ok(await button.evaluate(el=>{
      const b=el.getBoundingClientRect();
      return el.contains(document.elementFromPoint(b.x+b.width/2,b.y+b.height/2));
    }),await button.textContent());
  }
  await practice.focus();await page.keyboard.press('Enter');
  assert.ok(await page.getByTestId('p2-action-input').evaluate(el=>el===document.activeElement));
  await page.screenshot({path:resolve(dir,'mobile-layout.png')});
  await scene.getByRole('button',{name:'游',exact:true}).click();
  const frameTiming=await page.evaluate(()=>new Promise(resolve=>{
    const intervals=[];let last;
    function tick(now){
      if(last!==undefined) intervals.push(now-last);
      last=now;
      if(intervals.length<120){requestAnimationFrame(tick);return;}
      intervals.sort((a,b)=>a-b);
      resolve({frames:intervals.length,medianMs:intervals[60],p95Ms:intervals[114],maxMs:intervals[119]});
    }
    requestAnimationFrame(tick);
  }));
  await writeFile(resolve(dir,'live-checks.json'),JSON.stringify({absentMinute:view.gameMinute,revision:view.revision,
    frameTiming,keyboardPracticeFocus:true,mobile:'desktop Edge viewport simulation',publicViewIdenticalAfterFallback:true,erasedTextAbsentAfterReload:true,
    importedCopyRemovedAfterReload:true,heardConversation:true},null,2));
  await page.close();
  await ctx.close();
} finally {await browser.close();}
