import assert from 'node:assert/strict';
import { mkdir } from 'node:fs/promises';
import { resolve } from 'node:path';
import { chromium } from 'playwright';
import { captureFilm, installAudioRecorder } from './tianguang-film.mjs';

const origin='http://127.0.0.1:15181';
const dir=resolve(process.argv[2]??'test-results/r3-world');
await mkdir(dir,{recursive:true});
const browser=await chromium.launch({channel:process.platform==='win32'?'msedge':undefined});
try {
  const ctx=await browser.newContext({viewport:{width:1600,height:900},recordVideo:{dir,size:{width:1280,height:720}}});
  await installAudioRecorder(ctx);
  await captureFilm(ctx,origin,dir,async path=>{
    const r=await ctx.request.get(origin+path);
    try {assert.ok(r.ok(),path+' '+r.status());return await r.json();} finally {await r.dispose();}
  },'r3');
  await ctx.close();
} finally {await browser.close();}
