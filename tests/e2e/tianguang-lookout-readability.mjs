import assert from 'node:assert/strict';
import { mkdir } from 'node:fs/promises';
import { resolve,join } from 'node:path';
import { chromium } from 'playwright';
import { artDirections,chooseArt,settleFrame } from './tianguang-art-review.mjs';
import { contrastFrames } from './tianguang-contrast.mjs';
const out=resolve(process.argv[2]),origin='http://127.0.0.1:15179';
const browser=await chromium.launch({channel:process.platform==='win32'?'msedge':undefined});
try{
 const page=await browser.newPage({viewport:{width:1600,height:900}});
 await page.goto(origin+'/new?scene.tianguang=1');
 for(let i=0;i<2;i++)await page.getByRole('button',{name:'下一步'}).click();
 await page.getByTestId('create-server-game').click();
 const scene=page.getByTestId('tianguang-scene');await scene.waitFor();
 for(const action of ['对岑九说：这石头怎么办','去望气台','观察落石堵渡']){
   const rev=Number(await scene.getAttribute('data-revision'));
   await page.getByTestId('p2-action-input').fill(action);await page.getByTestId('p2-submit-action').click();
   await page.locator('[data-testid=tianguang-scene][data-revision="'+(rev+1)+'"]').waitFor();
 }
 assert.equal(await scene.getAttribute('data-place'),'loc_wangqitai');
 for(const art of artDirections){
   await chooseArt(page,art);const dir=join(out,art);await mkdir(dir,{recursive:true});
   for(const [width,height] of [[390,844],[834,1194],[1600,900]]){
     await page.setViewportSize({width,height});await settleFrame(page);
     await page.screenshot({path:join(dir,'lookout-'+width+'.png')});await contrastFrames(page,dir);
   }
 }
}finally{await browser.close();}
