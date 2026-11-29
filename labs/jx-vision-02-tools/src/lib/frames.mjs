// Frame-by-frame deterministic capture + FFmpeg encode + receipts.
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { spawnSync } from 'node:child_process';

export function sha256(file) {
  return crypto.createHash('sha256').update(fs.readFileSync(file)).digest('hex');
}

export function ensureDir(dir) {
  fs.mkdirSync(dir, { recursive: true });
  return dir;
}

export async function captureFrames(page, { duration, fps, outDir, prefix = 'frame', start = 0 }) {
  ensureDir(outDir);
  const total = Math.round(duration * fps);
  const hashes = [];
  const times = [];
  const t0 = Date.now();
  for (let i = 0; i < total; i++) {
    const t = start + i / fps;
    const s = Date.now();
    await page.evaluate((tt) => window.jx.renderAt(tt), t);
    await page.evaluate(() => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r))));
    const file = path.join(outDir, `${prefix}_${String(i + 1).padStart(5, '0')}.png`);
    await page.screenshot({ path: file, clip: { x: 0, y: 0, width: page.viewportSize().width, height: page.viewportSize().height } });
    hashes.push({ i: i + 1, t: +t.toFixed(4), sha256: sha256(file), ms: Date.now() - s });
    times.push(Date.now() - s);
  }
  const totalMs = Date.now() - t0;
  const sorted = [...times].sort((a, b) => a - b);
  return {
    frames: total,
    fps,
    duration,
    totalMs,
    avgFrameMs: +(totalMs / total).toFixed(1),
    p95FrameMs: sorted[Math.floor(sorted.length * 0.95)] ?? null,
    hashes,
  };
}

export function encodeVideo({ framesDir, prefix = 'frame', fps, outFile, audioFile = null, crf = 16 }) {
  ensureDir(path.dirname(outFile));
  const args = ['-y', '-framerate', String(fps), '-i', path.join(framesDir, `${prefix}_%05d.png`)];
  if (audioFile) args.push('-i', audioFile);
  args.push(
    '-c:v', 'libx264', '-preset', 'slow', '-crf', String(crf),
    '-pix_fmt', 'yuv420p', '-movflags', '+faststart',
  );
  if (audioFile) args.push('-c:a', 'aac', '-b:a', '192k', '-shortest');
  args.push(outFile);
  const r = spawnSync('ffmpeg', args, { encoding: 'utf8', maxBuffer: 64 * 1024 * 1024 });
  if (r.status !== 0) throw new Error(`ffmpeg failed: ${r.stderr?.slice(-2000)}`);
  return { command: ['ffmpeg', ...args].join(' '), stderrTail: r.stderr.slice(-800) };
}

export function probeVideo(file) {
  const r = spawnSync('ffprobe', [
    '-v', 'error', '-print_format', 'json', '-show_format', '-show_streams', file,
  ], { encoding: 'utf8' });
  if (r.status !== 0) throw new Error(r.stderr);
  return JSON.parse(r.stdout);
}

export function decodeCheck(file) {
  const r = spawnSync('ffmpeg', ['-v', 'error', '-i', file, '-f', 'null', '-'], { encoding: 'utf8' });
  return { status: r.status, errors: (r.stderr || '').trim().split('\n').filter(Boolean).slice(0, 10) };
}

export function writeReceipt(file, obj) {
  ensureDir(path.dirname(file));
  fs.writeFileSync(file, JSON.stringify(obj, null, 2));
}

