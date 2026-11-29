import assert from 'node:assert/strict';
import { writeFile } from 'node:fs/promises';
import { join, resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { chromium } from 'playwright';

const [lab, output] = process.argv.slice(2);
if (!lab || !output) throw Error('Usage: node lab-gpu-baseline.mjs <installed-136-lab> <receipt.json>');
const {startServer} = await import(pathToFileURL(join(resolve(lab), 'src/lib/browser.mjs')).href);
const {server,port} = await startServer(resolve(lab));
const browser = await chromium.launch({channel:'chromium', executablePath:process.env.PLAYWRIGHT_BROWSER_EXECUTABLE, headless:true, args:[
  '--use-gl=angle','--use-angle=d3d11','--force_high_performance_gpu','--force-color-profile=srgb',
]});
try {
  const page = await browser.newPage({viewport:{width:1280,height:720}});
  await page.goto('http://127.0.0.1:'+port+'/src/materials.html');
  const adapter = await page.evaluate(async()=>{
    const canvas = document.createElement('canvas');
    const gl = canvas.getContext('webgl2',{powerPreference:'high-performance'});
    const ext = gl?.getExtension('WEBGL_debug_renderer_info');
    const gpu = await navigator.gpu?.requestAdapter({powerPreference:'high-performance'});
    return { webgl:ext && gl.getParameter(ext.UNMASKED_RENDERER_WEBGL),
      webgpu:gpu?{vendor:gpu.info.vendor,architecture:gpu.info.architecture,description:gpu.info.description}:null };
  });
  console.log(adapter);
  assert.match(adapter.webgl,/RTX 5090/i,'A real RTX 5090 adapter is required for this baseline');
  const results = {};
  for (const scene of ['materials','cinematic']) {
    if(scene!=='materials')await page.goto('http://127.0.0.1:'+port+'/src/'+scene+'.html');
    await page.waitForFunction(()=>window.jx?.renderAt,{},{timeout:90000});
    // Include GPU completion in wall time; rAF numbers alone hide unfinished device work.
    results[scene] = await page.evaluate(async()=>{
      const gl = document.querySelector('canvas').getContext('webgl2');
      const samples = [];
      const pixel = new Uint8Array(4);
      for(let i=0;i<65;i++){
        const start=performance.now(); window.jx.renderAt((i%60)/10); gl.readPixels(640,360,1,1,gl.RGBA,gl.UNSIGNED_BYTE,pixel);
        if(i>=5)samples.push(performance.now()-start);
        await new Promise(requestAnimationFrame);
      }
      samples.sort((a,b)=>a-b);
      return {info:window.jx.info(),frames:samples.length,medianMs:samples[29],p95Ms:samples[56],maxMs:samples.at(-1)};
    });
    console.log(scene,results[scene]);
  }
  await writeFile(output,JSON.stringify({scope:'PR136 isolated scene; desktop only',browser:browser.version(),adapter,viewport:[1280,720],results},null,2)+'\n');
} finally {await browser.close();server.close();}
