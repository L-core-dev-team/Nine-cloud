// Recover the two film/lighting deliverables without replaying the completed camera matrix.
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { mkdir, writeFile } from 'node:fs/promises';
import { join, resolve } from 'node:path';
import { chromium } from 'playwright';
import { artDirections, chooseArt, digest, settleFrame } from './tianguang-art-review.mjs';
import { captureFilm, installAudioRecorder } from './tianguang-film.mjs';

const origin = process.argv[3];
assert.equal(origin,'http://127.0.0.1:15179','Use the disposable QA host');
const out=resolve(process.argv[2]);
await mkdir(join(out,'daylight'),{recursive:true});
const executablePath=process.env.PLAYWRIGHT_BROWSER_EXECUTABLE;
const browser=await chromium.launch({executablePath,channel:!executablePath && process.platform==='win32'?'msedge':undefined,
  args:process.platform==='win32'?['--use-angle=d3d11','--force_high_performance_gpu']:[]});

async function read(context,path) {
  const res=await context.request.get(origin+path);
  assert.ok(res.ok(),path+' returned '+res.status());
  try {return await res.json();} finally {await res.dispose();}
}

async function captureDaylight(context) {
  const page=await context.newPage();
  const scene=page.getByTestId('tianguang-scene');
  try {
    await page.goto(origin+'/new?scene.tianguang=1');
    await page.getByRole('button',{name:'下一步'}).click();
    await page.getByRole('button',{name:'下一步'}).click();
    const created=page.waitForResponse(r=>new URL(r.url()).pathname==='/api/games'&&r.request().method()==='POST');
    await page.getByTestId('create-server-game').click();
    const {save}=await (await created).json();
    const game='/api/games/'+save.saveId+'/view';
    await scene.waitFor();
    async function turn(text) {
      const rev=Number(await scene.getAttribute('data-revision'));
      await page.getByTestId('p2-action-input').fill(text);
      await page.getByTestId('p2-submit-action').click();
      await page.locator('[data-testid=tianguang-scene][data-revision="'+(rev+1)+'"]').waitFor({timeout:15000});
      return read(context,game);
    }
    await turn('去望气台');
    let view=await turn('观察落石堵渡');
    const tools=scene.getByRole('button',{name:'镜与声'});
    await tools.click();
    await scene.getByRole('button',{name:'远望',exact:true}).click();
    await tools.click();
    const results=[];
    for(const [label,minute] of [['dawn',0],['noon',720],['dusk',1035],['night',1200]]) {
      while(view.sceneSpec.stand.gameMinute<minute) {
        const before=view.sceneSpec.stand.gameMinute;
        // Share the film guest; honor the normal per-account turn rate.
        await page.waitForTimeout(2200);
        view=await turn('细察落石堵渡');
        assert.ok(view.sceneSpec.stand.gameMinute>before,'Accepted turn must advance the clock');
      }
      const spec=view.sceneSpec;
      assert.equal(spec.stand.placeId,'loc_wangqitai');
      const state=digest(JSON.stringify(view));
      for(const direction of artDirections) {
        await chooseArt(page,direction);
        await settleFrame(page);
        assert.equal(await scene.getAttribute('data-camera'),'wide');
        await page.screenshot({path:join(out,'daylight',label+'-'+direction+'.png')});
        assert.equal(digest(JSON.stringify(await read(context,game))),state);
      }
      results.push({label,clock:spec.time.clock,minute:spec.stand.gameMinute,revision:view.revision,
        sun:spec.light.sun,camera:'wide',directions:artDirections,stateSha256:state});
      await writeFile(join(out,'daylight','daylight.json'),JSON.stringify(results,null,2));
      console.log('Captured',label,spec.time.clock);
    }
  } catch(error) {
    await page.screenshot({path:join(out,'daylight','failure.png')}).catch(()=>{});
    console.error((await page.locator('body').innerText()).slice(-1800));
    throw error;
  } finally {await page.close();}
}

try {
  const context=await browser.newContext({viewport:{width:1600,height:900},recordVideo:{dir:out,size:{width:1280,height:720}}});
  try {
    await installAudioRecorder(context);
    const phase=process.argv[4] || 'all';
    if(!['all','film','combat','daylight'].includes(phase))throw Error('Unknown capture phase');
    if(phase!=='daylight'){
      for(const route of phase==='combat'?['combat']:['observation','combat'])
        await captureFilm(context,origin,join(out,route),path=>read(context,path),route);
      const playlist=join(out,'walk-concat.txt');
      await writeFile(playlist,"file 'observation/walk.mp4'\nfile 'combat/walk.mp4'\n");
      execFileSync('ffmpeg',['-v','error','-y','-f','concat','-safe','1','-i',playlist,'-c','copy','-movflags','+faststart',join(out,'walk.mp4')],{windowsHide:true});
    }
    if(phase==='all'||phase==='daylight')await captureDaylight(context);
  } finally {await context.close();}
} finally {await browser.close();}
