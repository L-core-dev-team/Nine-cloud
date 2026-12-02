import { chromium } from 'playwright';
import assert from 'node:assert/strict';
import { mkdir,writeFile } from 'node:fs/promises';
import { resolve,join } from 'node:path';
const out=resolve(process.argv[2]);
await mkdir(out,{recursive:true});
const browser=await chromium.launch({channel:process.platform==='win32'?'msedge':undefined});
const page=await browser.newPage();
const errors=[];page.on('pageerror',error=>errors.push(error.message));
try {
 for(const [width,height] of [[1600,900],[834,1194],[390,844]]) {
  await page.setViewportSize({width,height});
  for(const study of ['scroll','light','words','field','dawn','talk']){
   await page.goto('http://127.0.0.1:15178/atelier/?study='+study);
   await page.locator('#painting').evaluate(el=>el.decode());await page.evaluate(()=>document.fonts.ready);
   await page.screenshot({path:join(out,study+'-'+width+'.png')});
   await page.locator('#line').fill('岑九');await page.locator('#line').press('Enter');
   assert.equal(await page.locator('#passage').textContent(),'船没坏。水浅了。');
   assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
   if(study==='scroll'){
     for(const label of ['行囊','人物','舆图','卷宗']){
       await page.getByRole('button',{name:label,exact:true}).click();
       await page.getByRole('dialog').getByRole('heading',{name:label}).waitFor();
       await page.keyboard.press('Escape');
       assert.equal(await page.getByRole('dialog').count(),0);
     }
   }
   await page.locator('summary').click();await page.getByRole('link',{name:'青绿山河手卷'}).focus();
   await page.keyboard.press('Escape');assert.equal(await page.locator('details').getAttribute('open'),null);
  }
 }
 assert.deepEqual(errors,[]);await writeFile(join(out,'receipt.json'),JSON.stringify({viewports:[[1600,900],[834,1194],[390,844]],studies:6,errors}));
} finally {await browser.close();}
