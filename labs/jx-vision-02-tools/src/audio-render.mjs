// Original procedural sound design for JX-VISION-02.
// Pure Web Audio (node-web-audio-api) offline rendering: deterministic, no samples.
// Layers: jade chime (modal), bronze bell (inharmonic + beating), spirit vortex
// (Strouhal-inspired band-pass sweep), sky thunder (brown noise + convolution tail),
// wind/water bed. Exports 24 s master + per-layer stems as 48 kHz / 16-bit WAV.
import fs from 'node:fs';
import path from 'node:path';
import { OfflineAudioContext } from 'node-web-audio-api';
import { mulberry32 } from './lib/terrain.mjs';
import { ensureDir } from './lib/frames.mjs';

const SR = 48000;
const DUR = 24;
const OUT = path.resolve('out/audio');
ensureDir(OUT);

function wav16(file, channels) {
  const n = channels[0].length;
  const buf = Buffer.alloc(44 + n * channels.length * 2);
  buf.write('RIFF', 0); buf.writeUInt32LE(36 + n * channels.length * 2, 4); buf.write('WAVE', 8);
  buf.write('fmt ', 12); buf.writeUInt32LE(16, 16); buf.writeUInt16LE(1, 20);
  buf.writeUInt16LE(channels.length, 22); buf.writeUInt32LE(SR, 24);
  buf.writeUInt32LE(SR * channels.length * 2, 28); buf.writeUInt16LE(channels.length * 2, 32);
  buf.writeUInt16LE(16, 34); buf.write('data', 36); buf.writeUInt32LE(n * channels.length * 2, 40);
  let o = 44;
  for (let i = 0; i < n; i++) for (let c = 0; c < channels.length; c++) {
    let v = Math.max(-1, Math.min(1, channels[c][i]));
    buf.writeInt16LE(Math.round(v * 32767), o); o += 2;
  }
  fs.writeFileSync(file, buf);
  return buf.length;
}

function stats(channels) {
  let peak = 0, sum = 0, dc = 0; const n = channels[0].length;
  for (const d of channels) for (let i = 0; i < n; i++) {
    const v = d[i]; peak = Math.max(peak, Math.abs(v)); sum += v * v; dc += v;
  }
  return { peak: +peak.toFixed(4), rms: +Math.sqrt(sum / (n * channels.length)).toFixed(4), dc: +(dc / (n * channels.length)).toFixed(6) };
}

function goertzel(d, freq, from, to) {
  const w = 2 * Math.PI * freq / SR, cw = Math.cos(w), coeff = 2 * cw;
  let s0 = 0, s1 = 0, s2 = 0;
  for (let i = from; i < to; i++) { s0 = d[i] + coeff * s1 - s2; s2 = s1; s1 = s0; }
  return Math.sqrt(Math.max(0, s1 * s1 + s2 * s2 - coeff * s1 * s2)) / (to - from);
}

async function renderScene(solo = null) {
  const ctx = new OfflineAudioContext(2, DUR * SR, SR);
  const rnd = mulberry32(20261129);
  const on = (layer) => !solo || solo === layer;

  function noiseBuffer(seconds, channels = 1, kind = 'white') {
    const len = Math.floor(seconds * SR);
    const buf = ctx.createBuffer(channels, len, SR);
    for (let ch = 0; ch < channels; ch++) {
      const d = buf.getChannelData(ch);
      let b0 = 0, b1 = 0, b2 = 0, last = 0;
      for (let i = 0; i < len; i++) {
        const w = rnd() * 2 - 1;
        if (kind === 'brown') { last = (last + 0.02 * w) / 1.02; d[i] = last * 3.2; }
        else if (kind === 'pink') {
          b0 = 0.99765 * b0 + w * 0.0990460;
          b1 = 0.96300 * b1 + w * 0.2965164;
          b2 = 0.57000 * b2 + w * 1.0526913;
          d[i] = (b0 + b1 + b2 + w * 0.1848) * 0.22;
        } else d[i] = w;
      }
    }
    return buf;
  }

  function impulseResponse(seconds, decay = 1.35) {
    const len = Math.floor(seconds * SR);
    const buf = ctx.createBuffer(2, len, SR);
    const r = mulberry32(4242);
    for (let ch = 0; ch < 2; ch++) {
      const d = buf.getChannelData(ch);
      let lp = 0;
      for (let i = 0; i < len; i++) {
        const t = i / SR;
        const n = (r() * 2 - 1) * Math.exp(-t * decay);
        lp = lp * 0.72 + n * 0.28;
        d[i] = lp * (ch ? 0.92 : 1.0);
      }
    }
    return buf;
  }

  const master = ctx.createGain(); master.gain.value = 1.42;
  const comp = ctx.createDynamicsCompressor();
  comp.threshold.value = -18; comp.knee.value = 18; comp.ratio.value = 3.0;
  comp.attack.value = 0.006; comp.release.value = 0.24;
  master.connect(comp); comp.connect(ctx.destination);
  const verb = ctx.createConvolver(); verb.buffer = impulseResponse(4.0);
  const verbGain = ctx.createGain(); verbGain.gain.value = 0.26;
  verb.connect(verbGain); verbGain.connect(master);

  function bus(layer, pan = 0, send = 0.25) {
    const g = ctx.createGain(); g.gain.value = 1;
    if (!on(layer)) { g.gain.value = 0; return { input: g }; }
    const p = ctx.createStereoPanner(); p.pan.value = pan;
    g.connect(p); p.connect(master);
    if (send > 0) { const s = ctx.createGain(); s.gain.value = send; p.connect(s); s.connect(verb); }
    return { input: g };
  }

  // 玉磬
  function jade(t0, f0 = 1046.5, amp = 0.55, pan = 0.15) {
    const b = bus('jade', pan, 0.42);
    const ratios = [1, 2.76, 5.40, 8.93, 13.3];
    const gains = [1, 0.55, 0.30, 0.14, 0.06];
    const decays = [2.6, 1.9, 1.2, 0.75, 0.45];
    ratios.forEach((r, i) => {
      const o = ctx.createOscillator(); o.type = 'sine'; o.frequency.value = f0 * r;
      const g = ctx.createGain();
      g.gain.setValueAtTime(0.0001, t0);
      g.gain.exponentialRampToValueAtTime(amp * gains[i] * 0.5, t0 + 0.004 + i * 0.001);
      g.gain.exponentialRampToValueAtTime(0.0001, t0 + decays[i]);
      o.connect(g); g.connect(b.input);
      o.start(t0); o.stop(t0 + decays[i] + 0.05);
    });
    const n = ctx.createBufferSource(); n.buffer = noiseBuffer(0.06);
    const hp = ctx.createBiquadFilter(); hp.type = 'highpass'; hp.frequency.value = 3200;
    const ng = ctx.createGain();
    ng.gain.setValueAtTime(amp * 0.16, t0);
    ng.gain.exponentialRampToValueAtTime(0.0001, t0 + 0.05);
    n.connect(hp); hp.connect(ng); ng.connect(b.input); n.start(t0);
  }

  // 青铜钟
  function bronze(t0, f0 = 146.8, amp = 0.42, pan = -0.12) {
    const b = bus('bronze', pan, 0.5);
    const ratios = [1, 2.0, 2.41, 3.0, 4.17, 5.43];
    const gains = [1, 0.62, 0.44, 0.30, 0.18, 0.09];
    const decays = [7.5, 5.6, 4.4, 3.4, 2.2, 1.4];
    ratios.forEach((r, i) => {
      for (const det of [-0.35, 0.35]) {
        const o = ctx.createOscillator(); o.type = 'sine'; o.frequency.value = f0 * r + det * (i === 0 ? 1 : 0.3);
        const g = ctx.createGain();
        g.gain.setValueAtTime(0.0001, t0);
        g.gain.exponentialRampToValueAtTime(amp * gains[i] * 0.33, t0 + 0.01 + i * 0.004);
        g.gain.exponentialRampToValueAtTime(0.0001, t0 + decays[i]);
        o.connect(g); g.connect(b.input); o.start(t0); o.stop(t0 + decays[i] + 0.1);
      }
    });
    const n = ctx.createBufferSource(); n.buffer = noiseBuffer(0.12);
    const bp = ctx.createBiquadFilter(); bp.type = 'bandpass'; bp.frequency.value = 900; bp.Q.value = 0.8;
    const ng = ctx.createGain(); ng.gain.setValueAtTime(amp * 0.12, t0);
    ng.gain.exponentialRampToValueAtTime(0.0001, t0 + 0.1);
    n.connect(bp); bp.connect(ng); ng.connect(b.input); n.start(t0);
  }

  // 灵气涡流
  function vortex(t0, dur = 3.4, f1 = 210, f2 = 980, amp = 0.30, pan = -0.05) {
    amp *= 8.5; // narrow-band noise loses ~18 dB; compensate at the layer
    const b = bus('vortex', pan, 0.35);
    const n = ctx.createBufferSource(); n.buffer = noiseBuffer(dur + 0.1); n.loop = true;
    const bp = ctx.createBiquadFilter(); bp.type = 'bandpass'; bp.Q.value = 9;
    bp.frequency.setValueAtTime(f1, t0);
    bp.frequency.exponentialRampToValueAtTime(f2, t0 + dur * 0.8);
    bp.frequency.exponentialRampToValueAtTime(f1 * 1.5, t0 + dur);
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, t0);
    g.gain.exponentialRampToValueAtTime(amp, t0 + dur * 0.45);
    g.gain.exponentialRampToValueAtTime(amp * 0.55, t0 + dur * 0.8);
    g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
    const lfo = ctx.createOscillator(); lfo.frequency.value = 5.1;
    const lg = ctx.createGain(); lg.gain.value = amp * 0.18;
    lfo.connect(lg); lg.connect(g.gain);
    n.connect(bp); bp.connect(g); g.connect(b.input);
    n.start(t0); lfo.start(t0); n.stop(t0 + dur + 0.05); lfo.stop(t0 + dur + 0.05);
  }

  // 天象雷
  function thunder(t0, amp = 0.42) {
    const b = bus('thunder', 0.0, 0.55);
    const n = ctx.createBufferSource(); n.buffer = noiseBuffer(6.0, 1, 'brown');
    const lp = ctx.createBiquadFilter(); lp.type = 'lowpass'; lp.Q.value = 0.6;
    lp.frequency.setValueAtTime(1400, t0);
    lp.frequency.exponentialRampToValueAtTime(90, t0 + 5.2);
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, t0);
    g.gain.exponentialRampToValueAtTime(amp, t0 + 0.05);
    g.gain.exponentialRampToValueAtTime(amp * 0.5, t0 + 0.55);
    g.gain.exponentialRampToValueAtTime(amp * 0.22, t0 + 2.2);
    g.gain.exponentialRampToValueAtTime(0.0001, t0 + 5.6);
    n.connect(lp); lp.connect(g); g.connect(b.input); n.start(t0);
    const c = ctx.createBufferSource(); c.buffer = noiseBuffer(0.5);
    const hp = ctx.createBiquadFilter(); hp.type = 'highpass'; hp.frequency.value = 700;
    const cg = ctx.createGain(); cg.gain.setValueAtTime(amp * 0.5, t0);
    cg.gain.exponentialRampToValueAtTime(0.0001, t0 + 0.35);
    c.connect(hp); hp.connect(cg); cg.connect(b.input); c.start(t0);
  }

  // 风水环境床
  function ambience(t0, dur, amp = 0.13) {
    const b = bus('ambience', 0, 0.18);
    for (const [pan, rate] of [[-0.45, 0.037], [0.45, 0.029]]) {
      const n = ctx.createBufferSource(); n.buffer = noiseBuffer(dur + 1, 1, 'pink'); n.loop = true;
      const lp = ctx.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 520; lp.Q.value = 0.4;
      const hp = ctx.createBiquadFilter(); hp.type = 'highpass'; hp.frequency.value = 90;
      const g = ctx.createGain();
      g.gain.setValueAtTime(0.0001, t0);
      g.gain.linearRampToValueAtTime(amp, t0 + 3.0);
      g.gain.setValueAtTime(amp, t0 + dur - 3.2);
      g.gain.linearRampToValueAtTime(0.0001, t0 + dur);
      const lfo = ctx.createOscillator(); lfo.frequency.value = rate;
      const lg = ctx.createGain(); lg.gain.value = amp * 0.35;
      lfo.connect(lg); lg.connect(g.gain);
      const p = ctx.createStereoPanner(); p.pan.value = pan;
      n.connect(hp); hp.connect(lp); lp.connect(g); g.connect(p); p.connect(b.input);
      n.start(t0); lfo.start(t0); n.stop(t0 + dur + 0.2); lfo.stop(t0 + dur + 0.2);
    }
    for (let i = 0; i < 14; i++) {
      const t = t0 + 2 + rnd() * (dur - 5);
      const f = 900 + rnd() * 900;
      const o = ctx.createOscillator(); o.type = 'sine';
      o.frequency.setValueAtTime(f * 1.5, t);
      o.frequency.exponentialRampToValueAtTime(f, t + 0.03);
      const g = ctx.createGain();
      g.gain.setValueAtTime(0.0001, t);
      g.gain.exponentialRampToValueAtTime(amp * 0.30, t + 0.005);
      g.gain.exponentialRampToValueAtTime(0.0001, t + 0.16);
      o.connect(g); g.connect(b.input); o.start(t); o.stop(t + 0.2);
    }
  }

  ambience(0, 24, 0.075);
  jade(1.05, 1046.5, 0.50, 0.18);
  jade(2.35, 1568.0, 0.28, -0.22);
  vortex(4.0, 3.4, 200, 980, 0.30, -0.08);
  bronze(7.0, 146.8, 0.40, -0.14);
  thunder(9.4, 0.38);
  jade(13.2, 1318.5, 0.36, 0.22);
  jade(13.9, 1760.0, 0.22, -0.30);
  vortex(16.0, 2.2, 260, 760, 0.17, 0.10);
  bronze(18.6, 110.0, 0.26, 0.16);

  const t0 = Date.now();
  const buf = await ctx.startRendering();
  return { buf, renderMs: Date.now() - t0 };
}

const master = await renderScene(null);
const L = master.buf.getChannelData(0), R = master.buf.getChannelData(1);
const masterBytes = wav16(path.join(OUT, 'jx-soundscape-24s.wav'), [L, R]);

const layers = ['jade', 'bronze', 'vortex', 'thunder', 'ambience'];
const stems = {};
for (const name of layers) {
  const s = await renderScene(name);
  const ch = [s.buf.getChannelData(0), s.buf.getChannelData(1)];
  const bytes = wav16(path.join(OUT, `stem-${name}.wav`), ch);
  stems[name] = { file: `stem-${name}.wav`, bytes, ...stats(ch) };
}

const win = (t, len = 0.5) => [Math.floor(t * SR), Math.floor((t + len) * SR)];
const jadeWin = win(1.1, 1.0);
const bellWin = win(7.05, 1.2);
const partials = (f0, ratios, [a, b]) => ratios.map((r) => ({
  ratio: r, hz: +(f0 * r).toFixed(1), mag: +goertzel(L, f0 * r, a, b).toFixed(5),
}));
const band = (f, [a, b]) => +goertzel(L, f, a, b).toFixed(5);

const report = {
  experiment: 'procedural-audio',
  ts: new Date().toISOString(),
  engine: 'node-web-audio-api (Web Audio API, Rust)',
  sampleRate: SR, duration: DUR, channels: 2,
  renderMs: master.renderMs,
  master: { file: 'jx-soundscape-24s.wav', bytes: masterBytes, ...stats([L, R]) },
  stems,
  partialChecks: {
    jade_f0_1046_5: partials(1046.5, [1, 2.76, 5.4, 8.93], jadeWin),
    bronze_f0_146_8: partials(146.8, [1, 2.0, 2.41, 3.0, 4.17, 5.43], bellWin),
  },
  vortexSweep: {
    early: { at: 4.6, hz300: band(300, win(4.6, 0.25)), hz600: band(600, win(4.6, 0.25)), hz900: band(900, win(4.6, 0.25)) },
    late: { at: 6.4, hz300: band(300, win(6.4, 0.25)), hz600: band(600, win(6.4, 0.25)), hz900: band(900, win(6.4, 0.25)) },
  },
  note: 'No samples used; all layers synthesized from oscillators + seeded noise. Stems are solo renders of the same graph.',
};
fs.writeFileSync(path.join(OUT, 'audio-report.json'), JSON.stringify(report, null, 2));
console.log(JSON.stringify(report, null, 2));


