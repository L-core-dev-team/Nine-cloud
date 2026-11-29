// One entry point for the whole animation lab: render every experiment and
// write a manifest with hashes, versions and probe data.
//   node src/render-all.mjs              # full re-render (~8-10 min on SwiftShader)
//   node src/render-all.mjs --assemble   # no rendering, rebuild manifest from existing outputs
import fs from 'node:fs';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { sha256, probeVideo, ensureDir, writeReceipt } from './lib/frames.mjs';

const ROOT = process.cwd();
const assemble = process.argv.includes('--assemble');
const only = (() => {
  const i = process.argv.indexOf('--only');
  return i >= 0 ? process.argv[i + 1].split(',') : null;
})();

const STEPS = [
  { id: 'materials', script: 'src/render-materials.mjs', args: ['--duration', '6', '--out', 'out/materials'], file: 'out/materials/materials.mp4' },
  { id: 'cinematic', script: 'src/render-cinematic.mjs', args: ['--duration', '10', '--out', 'out/cinematic'], file: 'out/cinematic/cinematic.mp4' },
  { id: 'ui', script: 'src/render-ui.mjs', args: ['--duration', '12', '--out', 'out/ui'], file: 'out/ui/ui-forms.mp4' },
  { id: 'physics', script: 'src/render-physics.mjs', args: ['--duration', '8', '--out', 'out/physics'], file: 'out/physics/rockfall.mp4' },
];

const results = [];
for (const step of STEPS) {
  if (only && !only.includes(step.id)) continue;
  if (!assemble) {
    console.log(`\n=== ${step.id} ===`);
    const r = spawnSync(process.execPath, [step.script, ...step.args], { stdio: 'inherit' });
    if (r.status !== 0) throw new Error(`${step.id} failed with ${r.status}`);
  }
  const file = path.join(ROOT, step.file);
  if (!fs.existsSync(file)) { console.warn(`missing ${step.file}`); continue; }
  const probe = probeVideo(file);
  results.push({
    id: step.id,
    file: step.file,
    bytes: fs.statSync(file).size,
    sha256: sha256(file),
    duration: +probe.format.duration,
    video: probe.streams.filter((s) => s.codec_type === 'video').map((s) => ({
      codec: s.codec_name, width: s.width, height: s.height, fps: s.r_frame_rate, pix: s.pix_fmt,
    })),
    audio: probe.streams.filter((s) => s.codec_type === 'audio').map((s) => ({ codec: s.codec_name, hz: s.sample_rate, ch: s.channels })),
  });
}

// 附加：声轨与 A/V 合成、OCIO 报告
const extra = [
  'out/audio/jx-soundscape-24s.wav',
  'out/av/ui-sound-12s.mp4',
  'out/ocio/hdr-test.exr',
].map((f) => {
  const p = path.join(ROOT, f);
  return fs.existsSync(p) ? { file: f, bytes: fs.statSync(p).size, sha256: sha256(p) } : { file: f, missing: true };
});

const pkg = JSON.parse(fs.readFileSync(path.join(ROOT, 'package.json'), 'utf8'));
const ff = spawnSync('ffmpeg', ['-version'], { encoding: 'utf8' }).stdout.split('\n')[0];
const manifest = {
  lab: 'jx-anim-tools',
  task: 'JX-VISION-02 advanced animation / procedural art / cinematic performance tool reserve',
  ts: new Date().toISOString(),
  engine: {
    node: process.version,
    platform: `${process.platform} ${process.arch}`,
    ffmpeg: ff,
    chromium: 'Playwright Chromium 1248 · SwiftShader WebGL2',
  },
  deps: pkg.dependencies,
  renders: results,
  extras: extra,
  notes: [
    'All frames captured via page.evaluate(renderAt) + double rAF + screenshot; no wall-clock animation.',
    'x264 crf16, yuv420p, faststart; decode checked with ffmpeg -f null.',
    'Per-frame hashes available in each out/<experiment>/receipt.json.',
  ],
};
ensureDir(path.join(ROOT, 'out/pipeline'));
writeReceipt(path.join(ROOT, 'out/pipeline/manifest.json'), manifest);
console.log(JSON.stringify(manifest, null, 2));
