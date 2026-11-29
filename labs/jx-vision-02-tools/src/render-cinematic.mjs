import path from 'node:path';
import { startServer, launchBrowser, openPage } from './lib/browser.mjs';
import { captureFrames, encodeVideo, probeVideo, decodeCheck, writeReceipt, ensureDir } from './lib/frames.mjs';

const args = process.argv.slice(2);
const opt = (k, d) => { const i = args.indexOf(`--${k}`); return i >= 0 ? args[i + 1] : d; };
const fps = Number(opt('fps', 24));
const duration = Number(opt('duration', 10));
const outDir = path.resolve(opt('out', 'out/cinematic'));
const stills = opt('stills', '1.0,3.6,6.2,7.9,9.2').split(',').map(Number);
const doVideo = opt('video', '1') !== '0';

ensureDir(outDir);
const { server, port } = await startServer();
const browser = await launchBrowser();
const { page } = await openPage(browser, `http://127.0.0.1:${port}/src/cinematic.html`, { width: 1280, height: 720 });
await page.waitForFunction(() => window.jx, null, { timeout: 90000 });
const info = await page.evaluate(() => window.jx.info());

ensureDir(path.join(outDir, 'stills'));
for (const t of stills) {
  await page.evaluate((tt) => window.jx.renderAt(tt), t);
  await page.evaluate(() => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r))));
  await page.screenshot({ path: path.join(outDir, 'stills', `cinematic_t${t.toFixed(2)}.png`), clip: { x: 0, y: 0, width: 1280, height: 720 } });
}

let capture = null, encode = null, probe = null, decode = null;
if (doVideo) {
  capture = await captureFrames(page, { duration, fps, outDir: path.join(outDir, 'frames') });
  const mp4 = path.join(outDir, 'cinematic.mp4');
  encode = encodeVideo({ framesDir: path.join(outDir, 'frames'), fps, outFile: mp4 });
  probe = probeVideo(mp4);
  decode = decodeCheck(mp4);
  capture.hashes = capture.hashes.slice(0, 3);
}

const receipt = {
  experiment: 'cinematic-camera-timeline',
  ts: new Date().toISOString(),
  info,
  capture,
  encode,
  video: probe ? {
    file: 'cinematic.mp4',
    duration: +probe.format.duration,
    size: +probe.format.size,
    streams: probe.streams.map((s) => ({ codec: s.codec_name, width: s.width, height: s.height, fps: s.r_frame_rate, pix: s.pix_fmt })),
  } : null,
  decode,
};
writeReceipt(path.join(outDir, 'receipt.json'), receipt);
console.log(JSON.stringify(receipt, null, 2));

await browser.close();
server.close();
