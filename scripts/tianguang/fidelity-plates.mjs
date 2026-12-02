/** Repaint our archived canvas sources in Chromium. Stop before any interface
 * drawing. Only landscape glyphs remain in the words plate. No archived
 * screenshot is sampled, and the reference exhibition has no save API. */
import { chromium } from 'playwright';
import { readFile, writeFile, mkdir } from 'node:fs/promises';
import { createHash } from 'node:crypto';
import { resolve, join } from 'node:path';

const root = resolve(import.meta.dirname, '../..');
const lab = join(root, 'docs/design/JX-VISION-02/claude-proposal/lab');
const target = join(root, 'art/tianguang/runtime/fidelity');
const manifestPath = join(root, 'art/tianguang/manifest.json');
const stops = {scroll:'// --- inscription', light:'// typography:', words:'// writing:', field:'// labels:', dawn:'// ---------- UI'};
const browser = await chromium.launch({channel:process.platform === 'win32'?'msedge':undefined});
const page = await browser.newPage();
page.on('pageerror',e=>console.error(e.message));
const only = process.argv.find(arg => arg.startsWith('--only='))?.slice(7);
const variantFilter = process.argv.find(arg => arg.startsWith('--variant='))?.slice(10);
if (only && !Object.hasOwn(stops, only)) throw Error('Unknown painting: ' + only);
const files = [];
await mkdir(target, {recursive:true});
function before(source, marker) {
  const end = source.indexOf(marker);
  if (end < 0) throw Error('Drawing boundary missing: ' + marker);
  return source.slice(0,end);
}
await page.route('http://atelier.local/**', async route => {
  const url = new URL(route.request().url());
  if (/^\/js\/(sky|paint)\.js$/.test(url.pathname)) {
    return route.fulfill({contentType:'text/javascript',body:await readFile(join(lab,url.pathname.slice(1)))});
  }
  const key = url.pathname.slice(1);
  const html = await readFile(join(lab,key+'.html'),'utf8');
  let script = html.split('<script type="module">')[1].split('</script>')[0];
  if (key === 'dawn') {
    script = before(script,'if (!bare) {').replace('post(1922, 60,','post(1712, 60,')
      .replace('view = { s: 0.8, ox: 0, oy: 0 }','view = { s: 0.8, ox: 0, oy: 68 }')
      .replace("const nearBank = (x) => 575", "const nearBank = (x) => 554")
      .replace("rgb(plume, 0.8)", "rgb(plume, 0.22)")
      .replace(/\{ const pr = rng\(31\);[\s\S]*?(?=\/\/ reed beds)/, '')
      .replace("for (let x = -10; x <= 2010; x += 20) ctx.lineTo(x, 948", "for (let x = -10; x <= 2010; x += 20) ctx.lineTo(x, 1018")
      .replace("ctx.moveTo(-10, 1000); for", "ctx.moveTo(-10, 1079); for")
      .replace("ctx.lineTo(2010, 1010); ctx.lineTo(-10, 1010);", "ctx.lineTo(2010, 1079); ctx.lineTo(-10, 1079);")
      .replace('// the platform floor:',"if(mode==='desktop'){ctx.fillStyle='#080808';ctx.beginPath();ctx.moveTo(0,940);ctx.lineTo(1712,952);ctx.lineTo(1712,985);ctx.lineTo(0,977);ctx.fill();}\n// the platform floor:")
      .replace('ctx.putImageData(im, 0, 0);', 'for(let j=0;j<d.length;j+=4){d[j]=Math.min(255,d[j]*1.08);d[j+1]=Math.min(255,d[j+1]*1.15);d[j+2]*=.79;}ctx.putImageData(im, 0, 0);');
  }
  else script = before(script,stops[key]);
  if (key === 'words') script = script.split('\n').filter(line => !line.includes("fillText('渡口那边本该有船")).join('\n');
  if (key === 'scroll' && url.searchParams.has('world')) {
    // The concept painting fixes a blocked berth, two people and a flight of
    // crows. Remove all actors, blockage and suggested route in the live ink
    // landscape. Authorized objects are laid back by SceneSpec.
    if(url.searchParams.get('time')==='day') {
      script=script.replace('const SUN = time',"const SUN = time === 'day' ? (mode === 'phone' ? [205,180] : [845,184]) : time")
        .replace('const silkTop = time',"const silkTop = time === 'day' ? [204,216,208] : time")
        .replace('const silkBot = time',"const silkBot = time === 'day' ? [223,219,191] : time");
    }
    const cut = (a,b) => { const i=script.indexOf(a), j=script.indexOf(b,i); if(i<0||j<0)throw Error(a); script=script.slice(0,i)+script.slice(j); };
    cut('for (let i = 0; i < 18; i++)','reeds(ctx, R, { x0: 1080');
    cut('// the ferry and two figures','reeds(ctx, R, { x0: -20');
    cut('const bx = 170','reeds(ctx, R, { x0: -10');
  }
  // Use locally installed, legally renderable CJK fonts when the original
  // experiment's npm font packages are absent. No system font is exported.
  const fontCss = '@font-face{font-family:"Noto Serif SC";src:local("SimSun")}@font-face{font-family:"LXGW WenKai";src:local("KaiTi")}@font-face{font-family:"Zhi Mang Xing";src:local("STKaiti")}';
  await route.fulfill({contentType:'text/html;charset=utf-8',body:'<!doctype html><meta charset=utf-8><style>body{margin:0;background:#08090d}'+fontCss+'</style><div id=stage></div><canvas id=c></canvas><div id=ui></div><script type="module">'+script+'\ndocument.title="ready";</script>'});
});
async function save(name, bytes) {
  await writeFile(join(target,name),bytes);
  files.push({path:'fidelity/'+name,bytes:bytes.length,sha256:createHash('sha256').update(bytes).digest('hex')});
}
try {
  for(const key of only ? [only] : Object.keys(stops)) {
    for(const mode of ['desktop','phone']) {
      const variants=key==='scroll'?['study','dawn','day','dusk','night']:['study'];
      for(const variant of variants) {
        if(variantFilter && variantFilter!==variant) continue;
        const params = new URLSearchParams({mode,shot:'wide',stage:'result',minute:'330',bare:'1',az:key==='dawn'?'80':'74',k:'0.15'});
        if(variant!=='study') {params.set('world','1');params.set('time',variant);}
        await page.goto('http://atelier.local/'+key+'?'+params);
        await page.waitForFunction(()=>document.title==='ready',{},{timeout:60000});
        const data = await page.locator('canvas').evaluate((src,{mode,key})=>{
          const canvas=document.createElement('canvas');
          canvas.width=mode==='phone'?390:1600;canvas.height=mode==='phone'?844:900;
          const ctx=canvas.getContext('2d');
          ctx.fillStyle=key==='scroll'?'#19212b':'#08090d';
          ctx.fillRect(0,0,canvas.width,canvas.height);ctx.drawImage(src,0,0,canvas.width,canvas.height);
          return canvas.toDataURL('image/webp',0.94).split(',')[1];
        },{mode,key});
        await save([key,variant,mode].join('-')+'.webp',Buffer.from(data,'base64'));
      }
    }
  }
  const portrait = await readFile(join(root,'docs/design/JX-VISION-02/final/frames/talk.webp'));
  if (!only) await save('cenjiu-dawn.webp',portrait);
  const manifest=JSON.parse(await readFile(manifestPath,'utf8'));
  manifest.files=[...manifest.files.filter(entry=>!files.some(file=>file.path===entry.path)),...files];
  await writeFile(manifestPath,JSON.stringify(manifest,null,2)+'\n');
  console.log('Published',files.length,'painting layers');
} finally {await browser.close();}
