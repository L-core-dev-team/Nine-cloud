import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { mkdir, writeFile } from 'node:fs/promises';
import { join } from 'node:path';

const baselineSha = '19ade80d7ce2c78f86c21d1d17e1606163361f2b';
const baseline = 'http://127.0.0.1:15176';
export const artDirections = ['atlas','fidelity','afterlight'];
export const digest = value => createHash('sha256').update(value).digest('hex');

export async function chooseArt(page, style) {
  const scene = page.getByTestId('tianguang-scene');
  if (await scene.getAttribute('data-art') !== style) {
    const panel = scene.getByRole('button',{name:'镜与声'});
    await panel.click();
    await scene.getByRole('combobox',{name:'画境'}).selectOption(style);
    await panel.click();
  }
  await page.locator('[data-testid="tianguang-scene"][data-art="'+style+'"]').waitFor();
}

export async function settleFrame(page) {
  await page.waitForFunction(() => {
    const scene=document.querySelector('[data-testid="tianguang-scene"]');
    if(scene?.dataset.shot==='lookout') {
      const canvas=scene.querySelector('[data-lookout-ready=true]');
      const portrait=scene.clientWidth/scene.clientHeight<.8;
      if(!canvas || canvas.dataset.portrait!==String(portrait) || canvas.width!==(portrait?390:1600)) return false;
      const rgba=canvas.getContext('2d').getImageData(canvas.width>>1,canvas.height>>2,1,1).data;
      return rgba[3]===255 && rgba[0]+rgba[1]+rgba[2]>8;
    }
    return scene?.dataset.tier==='2D' ? !!scene.querySelector('[data-artwork]') :
      ['T1','T2'].includes(scene?.dataset.tier);
  });
  await page.evaluate(async () => {
    const scene = document.querySelector('[data-testid="tianguang-scene"]');
    await Promise.all([...scene.querySelectorAll('img')].map(image=>image.decode()));
    await document.fonts.ready;
    await new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve)));
  });
}

// The old app serves only its own HTML, code and art. All gameplay reads go
// to the authenticated QA account. Nothing reaches the older database.
export async function captureBaseline({page,context,origin,game,out,stand}) {
  const reference = await context.newPage();
  const sources = ['tianguang/TianguangScene.tsx','tianguang/tianguang.css','tianguang/renderer.ts',
    'tianguang/director.ts','tianguang/Soundscape.tsx','routes/CloudGame.tsx','components/GameShell.tsx',
    'components/game-shell.css','components/story-first.css'];
  const checkedSources = {};
  const reads = new Set();
  try {
    for (const file of sources) {
      const source = execFileSync('git',['show',baselineSha+':apps/web/src/'+file],{encoding:'utf8'}).replaceAll('\r\n','\n');
      const served = await fetch(baseline+'/src/'+file+'?raw');
      assert.ok(served.ok,'baseline source unavailable '+file);
      const match = (await served.text()).match(/^export default ("(?:[^"\\]|\\.)*")/);
      assert.ok(match,'unexpected Vite raw module '+file);
      assert.equal(digest(JSON.parse(match[1]).replaceAll('\r\n','\n')),digest(source),'baseline source drift '+file);
      checkedSources[file] = digest(source);
    }
    await reference.route(baseline+'/api/**',async route=>{
      const req = route.request();
      const url = new URL(req.url());
      if (req.method() !== 'GET') return route.abort('blockedbyclient');
      reads.add(url.pathname.replace(game,'/api/games/<review-save>'));
      const response = await context.request.get(origin+url.pathname+url.search);
      await route.fulfill({response});
      await response.dispose();
    });
    await reference.goto(baseline+game.replace('/api/games/','/game/')+'?scene.tianguang=1');
    const old = reference.getByTestId('tianguang-scene');
    await old.waitFor();
    await reference.locator('[data-testid=tianguang-scene]:is([data-tier=T2],[data-tier=T1])').waitFor();
    assert.equal(await old.getAttribute('data-revision'),String(stand.revision));
    assert.equal(await old.getAttribute('data-place'),stand.placeId);
    await chooseArt(reference,'atlas');
    await chooseArt(page,'atlas');
    const dir=join(out,'baseline');
    await mkdir(dir,{recursive:true});
    for (const surface of [reference,page]) {
      await surface.setViewportSize({width:1600,height:900});
      await settleFrame(surface);
      const label = surface === reference ? 'r2-a-plus' : 'atlas';
      await surface.screenshot({path:join(dir,label+'.png')});
      await surface.locator('.tg-stage').screenshot({path:join(dir,label+'-stage.png')});
    }
    const src = await old.locator('.tg-plate').getAttribute('src');
    const plate = await fetch(baseline+src);
    const gitBytes = execFileSync('git',['show',baselineSha+':art/tianguang/runtime/'+src.slice('/tianguang/'.length)]);
    const bytes = Buffer.from(await plate.arrayBuffer());
    assert.equal(digest(bytes),digest(gitBytes));
    assert.equal(await old.getAttribute('data-camera'),await page.getByTestId('tianguang-scene').getAttribute('data-camera'));
    await writeFile(join(dir,'identity.json'),JSON.stringify({baselineSha,checkedSources,
      plate:{path:src,sha256:digest(bytes)},stand,camera:await old.getAttribute('data-camera'),reads:[...reads].sort()},null,2));
    await chooseArt(page,'atlas');
  } finally { await reference.close(); }
}
