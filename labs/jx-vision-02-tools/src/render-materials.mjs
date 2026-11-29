import path from 'node:path';
import fs from 'node:fs';
import { startServer, launchBrowser, openPage } from './lib/browser.mjs';
import { captureFrames, encodeVideo, probeVideo, decodeCheck, writeReceipt, ensureDir } from './lib/frames.mjs';

const args = process.argv.slice(2);
const opt = (k, d) => { const i = args.indexOf(`--${k}`); return i >= 0 ? args[i + 1] : d; };
const fps = Number(opt('fps', 24));
const duration = Number(opt('duration', 6));
const outDir = path.resolve(opt('out', 'out/materials'));
const bloom = opt('bloom', '1');
const stills = opt('stills', '0,3,5.6').split(',').map(Number);
const doVideo = opt('video', '1') !== '0';

ensureDir(outDir);
const { server, port } = await startServer();
const browser = await launchBrowser();
const { page } = await openPage(browser, `http://127.0.0.1:${port}/src/materials.html?bloom=${bloom}`, { width: 1280, height: 720 });
await page.waitForFunction(() => window.jx, null, { timeout: 60000 });
const info = await page.evaluate(() => window.jx.info());

const stillDir = ensureDir(path.join(outDir, 'stills'));
const stillFiles = [];
for (const t of stills) {
  await page.evaluate((tt) => window.jx.renderAt(tt), t);
  await page.evaluate(() => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r))));
  const f = path.join(stillDir, `materials_t${t.toFixed(2)}.png`);
  await page.screenshot({ path: f, clip: { x: 0, y: 0, width: 1280, height: 720 } });
  stillFiles.push(f);
}

let capture = null, encode = null, probe = null, decode = null;
if (doVideo) {
  capture = await captureFrames(page, { duration, fps, outDir: path.join(outDir, 'frames') });
  const mp4 = path.join(outDir, 'materials.mp4');
  encode = encodeVideo({ framesDir: path.join(outDir, 'frames'), fps, outFile: mp4 });
  probe = probeVideo(mp4);
  decode = decodeCheck(mp4);
  capture.hashes = capture.hashes.slice(0, 3);
}

const receipt = {
  experiment: 'materials',
  ts: new Date().toISOString(),
  page: { width: 1280, height: 720, bloom: bloom !== '0', three: info },
  stills: stillFiles.map((f) => path.basename(f)),
  capture,
  encode,
  video: probe ? {
    file: 'materials.mp4',
    duration: +probe.format.duration,
    size: +probe.format.size,
    streams: probe.streams.map((s) => ({ codec: s.codec_name, width: s.width, height: s.height, fps: s.r_frame_rate, pix: s.pix_fmt })),
  } : null,
  decode,
  ffmpeg: (await import('node:child_process')).spawnSync('ffmpeg', ['-version'], { encoding: 'utf8' }).stdout.split('\n')[0],
};
writeReceipt(path.join(outDir, 'receipt.json'), receipt);
console.log(JSON.stringify(receipt, null, 2));

await browser.close();
server.close();
