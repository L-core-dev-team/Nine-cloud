import { dedicatedBytes, profile } from './profile.mjs';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { resolve, join } from 'node:path';
import { mkdir, writeFile } from 'node:fs/promises';
import { pathToFileURL } from 'node:url';
import { chromium } from 'playwright';
import { PROLOGUE_PLACES, sunAtGameMinute } from '../../packages/world/dist/index.js';

const root = resolve(import.meta.dirname, '../..');
const web = resolve(root,'apps/web');
const vitePath = createRequire(join(web,'package.json')).resolve('vite');
const { createServer } = await import(pathToFileURL(vitePath).href);
const [outPath,placeId='loc_wangqitai',camera='approach',mode='actual'] = process.argv.slice(2);
if (!outPath || !Object.hasOwn(PROLOGUE_PLACES,placeId) || !['wide','approach','interaction','detail'].includes(camera) ||
    !['actual','fixture'].includes(mode)) throw Error('Usage: node x3-capture.mjs outputDir [placeId] [camera] [actual|fixture]');
const out = resolve(outPath);
await mkdir(out,{recursive:true});
const vite = await createServer({root:web,server:{host:'127.0.0.1',port:0},logLevel:'warn'});
await vite.listen();
const port = vite.httpServer.address().port;
let browser;
try {
  browser = await chromium.launch({channel:'chromium',executablePath:process.env.PLAYWRIGHT_BROWSER_EXECUTABLE,
    args:process.platform==='win32'?['--use-angle=d3d11','--force_high_performance_gpu','--force-color-profile=srgb']:['--force-color-profile=srgb']});
  const clocks = [370,500,700,860,1030,1110];
  const frames = clocks.map(gameMinute=>({placeId,camera,gameMinute,sun:sunAtGameMinute(gameMinute,PROLOGUE_PLACES[placeId])}));
  const backends = [];
  const profileTier=process.argv[6];
  for (const [preference,expected] of [['text','T0'],['webgl2','T1'],['auto','T2']]) {
    if(profileTier && expected!==profileTier) continue;
    const page = await browser.newPage({viewport:{width:960,height:540},deviceScaleFactor:1});
    const errors = [];
    page.on('pageerror',error=>errors.push(String(error)));
    page.on('console',m=>{if(m.type()==='error')errors.push(m.text());});
    await page.route('**/__x3',r=>r.fulfill({contentType:'text/html',
      body:'<html style="margin:0"><body style="margin:0"><canvas id="plate" style="display:block;width:100vw;height:100vh"></canvas></body></html>'}));
    await page.goto('http://127.0.0.1:'+port+'/__x3');
    if(mode==='fixture') {
      const images = await page.evaluate(()=>{
        const c=document.createElement('canvas'); c.width=256;c.height=144; const g=c.getContext('2d');
        return ['#a07c55','#8080ff','#aa856a','#555555','#010101','#665544','#a8896f','#cca155','#907f60','#a88970','#655c55','#353b52'].map(color=>{
          g.fillStyle=color;g.fillRect(0,0,256,144);return c.toDataURL().split(',')[1];
        });
      });
      const suffixes=['.webp','.normal.png','.albedo.webp','.depth.png','.mask.png','.light-0300.webp','.light-0350.webp','.light-0570.webp','.light-0840.webp','.light-1010.webp','.light-1055.webp','.light-1170.webp'];
      await page.route('**/tianguang/'+placeId+'/'+camera+'.*',r=>{
        const suffix=new URL(r.request().url()).pathname.split('/').at(-1).slice(camera.length);
        return r.fulfill({body:Buffer.from(images[suffixes.indexOf(suffix)],'base64'),contentType:'image/png'});
      });
    }
    const blankBytes = profileTier ? await dedicatedBytes(browser) : null;
    const tier = await page.evaluate(async({frame,preference})=>{
      const {mountTianguangRenderer}=await import('/src/tianguang/renderer.ts');
      window.stage=await mountTianguangRenderer(document.querySelector('#plate'),frame,
        {prefer:preference,onTier:t=>document.body.dataset.tier=t});
      return document.body.dataset.tier;
    },{frame:frames[0],preference});
    assert.equal(tier,expected,JSON.stringify(errors));
    if(tier!=='T0') {
      for(const frame of frames){
        await page.evaluate(async frame=>{
          await window.stage.update(frame);
          await new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r)));
        },frame);
        await page.screenshot({path:join(out,tier+'-'+frame.gameMinute+'.png')});
      }
      if(profileTier) await writeFile(join(out,'profile.json'),JSON.stringify(await profile(page,browser,frames,tier,blankBytes),null,2));
      // Changing to an undisclosed or unknown location must clear GPU output immediately.
      assert.equal(await page.evaluate(async frame=>{
        await window.stage.update({...frame,placeId:'unknown'});
        return document.body.dataset.tier;
      },frames[0]),'T0');
    }
    const modules = await page.evaluate(()=>performance.getEntriesByType('resource').map(r=>r.name));
    if(tier==='T0')assert.ok(!modules.some(s=>s.includes('three_webgpu') || s.includes('renderer-gpu')));
    backends.push({preference,tier,errors});
    await page.evaluate(()=>window.stage.dispose());
    await page.close();
  }
  await writeFile(join(out,'capture.json'),JSON.stringify({mode,placeId,camera,width:960,height:540,frames,backends},null,2));
  console.log(JSON.stringify(backends));
} finally {await browser?.close();await vite.close();}
