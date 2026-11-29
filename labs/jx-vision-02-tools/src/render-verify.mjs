// Frame-exact reproducibility check: render the same 1 s window twice for a
// canvas scene (UI) and a 3D scene (rockfall), compare per-frame SHA-256 and
// the encoded MP4 hashes. This is the evidence behind the "repeatable render"
// claim in the handoff.
import fs from 'node:fs';
import path from 'node:path';
import { startServer, launchBrowser, openPage } from './lib/browser.mjs';
import { captureFrames, encodeVideo, probeVideo, decodeCheck, writeReceipt, ensureDir, sha256 } from './lib/frames.mjs';

const OUT = path.resolve('out/pipeline');
ensureDir(OUT);
const fps = 24, duration = 1.0, start = 3.0;

const { server, port } = await startServer();
const browser = await launchBrowser();
const base = `http://127.0.0.1:${port}`;

async function run(pagePath, tag) {
  const { page } = await openPage(browser, `${base}/${pagePath}`, { width: 1280, height: 720 });
  await page.waitForFunction(() => window.jxReady === true || window.jx, null, { timeout: 90000 });
  const a = await captureFrames(page, { duration, fps, start, outDir: path.join(OUT, `${tag}-a`) });
  const b = await captureFrames(page, { duration, fps, start, outDir: path.join(OUT, `${tag}-b`) });
  const same = a.hashes.every((h, i) => h.sha256 === b.hashes[i].sha256);
  const mp4a = path.join(OUT, `${tag}-a.mp4`), mp4b = path.join(OUT, `${tag}-b.mp4`);
  encodeVideo({ framesDir: path.join(OUT, `${tag}-a`), fps, outFile: mp4a, crf: 14 });
  encodeVideo({ framesDir: path.join(OUT, `${tag}-b`), fps, outFile: mp4b, crf: 14 });
  const probe = probeVideo(mp4a);
  const decode = decodeCheck(mp4a);
  return {
    tag,
    frames: a.frames,
    framesIdentical: same,
    firstFrame: a.hashes[0].sha256.slice(0, 16),
    lastFrame: a.hashes[a.hashes.length - 1].sha256.slice(0, 16),
    avgFrameMs: a.avgFrameMs,
    mp4: {
      shaA: sha256(mp4a), shaB: sha256(mp4b),
      identical: sha256(mp4a) === sha256(mp4b),
      bytes: fs.statSync(mp4a).size,
      duration: +probe.format.duration,
      codec: probe.streams[0].codec_name,
    },
    decode,
  };
}

const ui = await run('src/ui.html', 'ui');
const rock = await run('src/physics.html', 'rockfall');

const report = {
  experiment: 'repeatable-render',
  ts: new Date().toISOString(),
  fps, duration, start,
  scenes: [ui, rock],
  environment: {
    node: process.version,
    platform: `${process.platform} ${process.arch}`,
    chromium: 'Playwright Chromium 1248 (SwiftShader WebGL2)',
    ffmpeg: '8.1.1 gyan full',
  },
};
writeReceipt(path.join(OUT, 'verify.json'), report);
console.log(JSON.stringify(report, null, 2));

await browser.close();
server.close();
