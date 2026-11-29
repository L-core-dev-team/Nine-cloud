import { OfflineAudioContext, OscillatorNode, GainNode } from 'node-web-audio-api';
import RAPIER from '@dimforge/rapier3d-compat';
import fs from 'node:fs';

// --- Web Audio offline render ---
const sr = 48000, dur = 0.5;
const ctx = new OfflineAudioContext(2, Math.round(sr * dur), sr);
const osc = new OscillatorNode(ctx, { frequency: 440, type: 'sine' });
const g = new GainNode(ctx, { gain: 0.25 });
osc.connect(g).connect(ctx.destination);
osc.start(0); osc.stop(dur);
const buf = await ctx.startRendering();
const ch = buf.getChannelData(0);
let peak = 0, sum = 0;
for (let i = 0; i < ch.length; i++) { peak = Math.max(peak, Math.abs(ch[i])); sum += ch[i] * ch[i]; }
console.log('audio', { sr: buf.sampleRate, len: buf.length, channels: buf.numberOfChannels, peak: +peak.toFixed(4), rms: +Math.sqrt(sum / ch.length).toFixed(4) });

// zero-crossing frequency estimate
let zc = 0; for (let i = 1; i < ch.length; i++) if (ch[i - 1] < 0 && ch[i] >= 0) zc++;
console.log('audio est Hz', (zc / dur).toFixed(1));

// --- Rapier ---
await RAPIER.init();
const world = new RAPIER.World({ x: 0, y: -9.81, z: 0 });
world.timestep = 1 / 120;
const ground = world.createRigidBody(RAPIER.RigidBodyDesc.fixed().setTranslation(0, 0, 0));
world.createCollider(RAPIER.ColliderDesc.cuboid(10, 0.5, 10), ground);
const rb = world.createRigidBody(RAPIER.RigidBodyDesc.dynamic().setTranslation(0, 5, 0));
world.createCollider(RAPIER.ColliderDesc.ball(0.4).setRestitution(0.2), rb);
const y0 = rb.translation().y;
for (let i = 0; i < 240; i++) world.step();
const y1 = rb.translation().y;
console.log('rapier', { y0, y1: +y1.toFixed(3), resting: Math.abs(y1 - 0.9) < 0.05, version: RAPIER.version?.() });
fs.writeFileSync('src/probe-out.json', JSON.stringify({ audio: { peak, rms: Math.sqrt(sum / ch.length) }, rapier: { y1 } }, null, 2));
