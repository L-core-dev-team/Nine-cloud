// Deterministic rockfall simulation with Rapier (Node, no browser).
// - trimesh terrain sampled from the shared terrainHeight()
// - 360 convex-hull rocks, 120 Hz fixed step, 24 Hz trajectory sampling
// - two independent runs compared byte-for-byte for determinism
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import RAPIER from '@dimforge/rapier3d-compat';
import { terrainHeight, mulberry32 } from './lib/terrain.mjs';
import { ensureDir } from './lib/frames.mjs';

const OUT = path.resolve('out/physics');
const DURATION = 10;
const FPS = 24;
const STEP = 1 / 120;
const N_ROCKS = 360;
const N_SHAPES = 16;
const ARCH_PTS = 16;

await RAPIER.init();

function buildTerrain(size = 72, seg = 128) {
  const verts = new Float32Array((seg + 1) * (seg + 1) * 3);
  let k = 0;
  for (let j = 0; j <= seg; j++) {
    for (let i = 0; i <= seg; i++) {
      const x = -size / 2 + (i / seg) * size;
      const z = -size / 2 + (j / seg) * size;
      verts[k++] = x; verts[k++] = terrainHeight(x, z); verts[k++] = z;
    }
  }
  const idx = new Uint32Array(seg * seg * 6);
  let m = 0;
  for (let j = 0; j < seg; j++) {
    for (let i = 0; i < seg; i++) {
      const a = j * (seg + 1) + i, b = a + 1, c = a + seg + 1, d = c + 1;
      idx[m++] = a; idx[m++] = c; idx[m++] = b;
      idx[m++] = b; idx[m++] = c; idx[m++] = d;
    }
  }
  return { verts, idx };
}

function makeShapes(seed) {
  const rnd = mulberry32(seed);
  const shapes = [];
  for (let s = 0; s < N_SHAPES; s++) {
    const pts = new Float32Array(ARCH_PTS * 3);
    for (let i = 0; i < ARCH_PTS; i++) {
      const u = rnd() * 2 - 1;
      const th = rnd() * Math.PI * 2;
      const r = Math.sqrt(1 - u * u);
      const rad = 0.72 + rnd() * 0.28;
      pts[i * 3] = Math.cos(th) * r * rad;
      pts[i * 3 + 1] = u * rad * 0.82;
      pts[i * 3 + 2] = Math.sin(th) * r * rad;
    }
    shapes.push(pts);
  }
  return shapes;
}

function quatFrom(rnd) {
  const u1 = rnd(), u2 = rnd() * Math.PI * 2, u3 = rnd() * Math.PI * 2;
  const s1 = Math.sqrt(1 - u1), s2 = Math.sqrt(u1);
  return { x: s1 * Math.sin(u2), y: s1 * Math.cos(u2), z: s2 * Math.sin(u3), w: s2 * Math.cos(u3) };
}

function run(seed) {
  const world = new RAPIER.World({ x: 0, y: -9.81, z: 0 });
  world.timestep = STEP;
  const { verts, idx } = buildTerrain();
  const ground = world.createRigidBody(RAPIER.RigidBodyDesc.fixed());
  world.createCollider(RAPIER.ColliderDesc.trimesh(verts, idx).setFriction(1.0), ground);

  const rnd = mulberry32(seed);
  const shapes = makeShapes(seed ^ 0x9e3779b9);
  const rocks = [];
  for (let i = 0; i < N_ROCKS; i++) {
    const col = i % 18, row = Math.floor(i / 18);
    const x = -18.7 + col * 2.2 + (rnd() - 0.5) * 0.5;
    const z = -15.3 + row * 1.7 + (rnd() - 0.5) * 0.4;
    const y = terrainHeight(x, z) + 6 + rnd() * 15;
    const s = 0.24 + Math.pow(rnd(), 1.7) * 0.62;
    const si = i % N_SHAPES;
    const pts = shapes[si];
    const scaled = new Float32Array(pts.length);
    for (let p = 0; p < pts.length; p += 3) {
      scaled[p] = pts[p] * s; scaled[p + 1] = pts[p + 1] * s; scaled[p + 2] = pts[p + 2] * s;
    }
    const q = quatFrom(rnd);
    const rb = world.createRigidBody(
      RAPIER.RigidBodyDesc.dynamic()
        .setTranslation(x, y, z)
        .setRotation(q)
        .setLinearDamping(0.02)
        .setAngularDamping(0.12)
        .setCcdEnabled(true),
    );
    world.createCollider(
      RAPIER.ColliderDesc.convexHull(scaled)
        .setDensity(2.65).setFriction(0.92).setRestitution(0.04),
      rb,
    );
    rocks.push({ rb, s, si, radius: s * 1.0, x0: x, y0: y, z0: z });
  }

  const frames = DURATION * FPS;
  const data = new Float32Array(frames * N_ROCKS * 7);
  const keSamples = [];
  let minClear = 1e9, below = 0;
  const stepsPerFrame = Math.round(1 / (STEP * FPS));

  for (let f = 0; f < frames; f++) {
    for (let s = 0; s < stepsPerFrame; s++) world.step();
    for (let i = 0; i < N_ROCKS; i++) {
      const r = rocks[i];
      const p = r.rb.translation(), q = r.rb.rotation();
      const o = (f * N_ROCKS + i) * 7;
      data[o] = p.x; data[o + 1] = p.y; data[o + 2] = p.z;
      data[o + 3] = q.x; data[o + 4] = q.y; data[o + 5] = q.z; data[o + 6] = q.w;
      if (f % 12 === 0) {
        const clear = p.y - terrainHeight(p.x, p.z);
        if (clear < minClear) minClear = clear;
        if (clear < -r.radius * 0.75) below++;
      }
    }
    if (f % 12 === 0) {
      let ke = 0;
      for (const r of rocks) {
        const v = r.rb.linvel();
        ke += 0.5 * v.x * v.x + 0.5 * v.y * v.y + 0.5 * v.z * v.z;
      }
      keSamples.push({ t: +(f / FPS).toFixed(2), ke: +ke.toFixed(2) });
    }
  }

  let resting = 0;
  for (const r of rocks) {
    const v = r.rb.linvel(), w = r.rb.angvel();
    if (Math.hypot(v.x, v.y, v.z) < 0.08 && Math.hypot(w.x, w.y, w.z) < 0.18) resting++;
  }

  const finals = rocks.map((r) => {
    const p = r.rb.translation();
    return [p.x, p.y, p.z];
  });

  return { data, rocks, resting, keSamples, minClear, below, finals, shapes };
}

const t0 = Date.now();
const a = run(20261129);
const b = run(20261129);
const simMs = Date.now() - t0;

const bufA = Buffer.from(a.data.buffer, a.data.byteOffset, a.data.byteLength);
const bufB = Buffer.from(b.data.buffer, b.data.byteOffset, b.data.byteLength);
const hashA = crypto.createHash('sha256').update(bufA).digest('hex');
const hashB = crypto.createHash('sha256').update(bufB).digest('hex');
let maxDelta = 0;
for (let i = 0; i < a.data.length; i++) maxDelta = Math.max(maxDelta, Math.abs(a.data[i] - b.data[i]));

ensureDir(OUT);
fs.writeFileSync(path.join(OUT, 'traj.bin'), bufA);

const manifest = {
  experiment: 'rockfall-rapier',
  ts: new Date().toISOString(),
  engine: 'rapier3d-compat 0.21.0',
  fps: FPS,
  frames: DURATION * FPS,
  rocks: N_ROCKS,
  shapes: N_SHAPES,
  archPoints: ARCH_PTS,
  step: STEP,
  duration: DURATION,
  layout: 'frame-major, 7 floats per rock: x y z qx qy qz qw',
  archetypes: a.shapes.map((p) => Array.from(p)),
  instances: a.rocks.map((r) => ({ s: +r.s.toFixed(4), si: r.si })),
  checks: {
    restingFraction: +(a.resting / N_ROCKS).toFixed(3),
    minClearance: +a.minClear.toFixed(3),
    belowTerrainSamples: a.below,
    keStart: a.keSamples[1]?.ke ?? null,
    keMid: a.keSamples[a.keSamples.length >> 1]?.ke ?? null,
    keEnd: a.keSamples[a.keSamples.length - 1]?.ke ?? null,
  },
  determinism: {
    runA: hashA,
    runB: hashB,
    identical: hashA === hashB && maxDelta === 0,
    maxDelta,
  },
  simMs,
};
fs.writeFileSync(path.join(OUT, 'rocks.json'), JSON.stringify(manifest, null, 2));
console.log(JSON.stringify({ ...manifest, archetypes: `[${N_SHAPES} shapes]`, instances: `[${N_ROCKS}]` }, null, 2));

