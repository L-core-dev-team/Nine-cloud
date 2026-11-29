/**
 * Build the anonymised reading packet from a completed journal, for L3c independent blind review.
 *
 * The packet contains prose, scene numbers and per-scene randomised labels only. It never contains
 * arm, track or sample names, and the label→blindId map is written next to the (outside-repository) key.
 *
 * Usage: node blind-packet.mjs [--journal <path>] [--key <path>] [--out <path>] [--map <path>]
 */
import { createHash, randomBytes } from 'node:crypto';
import { readFile, writeFile } from 'node:fs/promises';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = new URL('../../../', import.meta.url);
const sha = value => createHash('sha256').update(value).digest('hex');
const arg = (name, fallback) => { const i = process.argv.indexOf(`--${name}`); return i > 0 ? process.argv[i + 1] : fallback; };

const journalPath = arg('journal', fileURLToPath(new URL('docs/research/jx-narrative-literary-v2/evidence/live-journal.json', root)));
const keyPath = arg('key', process.env.JX_LIVE_BLIND_KEY_PATH);
if (!keyPath) throw new Error('BLIND_KEY_PATH_MISSING');
const outPath = arg('out', fileURLToPath(new URL('docs/research/jx-narrative-literary-v2/evidence/live-packet.json', root)));
const mapPath = arg('map', join(dirname(keyPath), 'jx-packet-map.json'));

const journal = JSON.parse(await readFile(journalPath, 'utf8'));
const key = JSON.parse(await readFile(keyPath, 'utf8'));
const salt = randomBytes(16).toString('hex');

const trajectories = new Map();
for (const [slot, entry] of Object.entries(key)) {
  const row = journal.rows?.[entry.blindId];
  if (!row || row.status !== 'GENERATED_UNREVIEWED' || typeof row.output !== 'string') continue;
  const pair = `${entry.trackId}/${entry.sample}`;
  if (!trajectories.has(pair)) trajectories.set(pair, new Map());
  const scenes = trajectories.get(pair);
  if (!scenes.has(entry.scene)) scenes.set(entry.scene, []);
  scenes.get(entry.scene).push({ blindId: entry.blindId, arm: entry.arm, text: row.output, slot });
}

const labelMap = {};
const pairs = [];
for (const [pair, scenes] of trajectories) {
  const pairId = `pair_${sha(`${pair}|${salt}`).slice(0, 8)}`;
  const rendered = [...scenes.entries()].sort((a, b) => a[0] - b[0]).map(([scene, variants]) => ({
    scene,
    variants: variants
      .map(variant => ({ variant, order: sha(`${salt}|${pair}|${scene}|${variant.blindId}`) }))
      .sort((a, b) => a.order.localeCompare(b.order))
      .map(({ variant }, index) => { const label = 'AB'[index % 2]; labelMap[`${pairId}|${scene}|${label}`] = variant.blindId; return { label, text: variant.text }; }),
  }));
  pairs.push({ pairId, scenes: rendered });
}

const packet = {
  schemaVersion: 'jx-literary-reading-packet-v1',
  status: 'ANONYMISED_UNREVIEWED',
  instructions: '同一 pairId、同一 scene 下有两段文本，标签 A/B 逐场随机，不能据标签推断同一作者。按 evaluation-v2.md 双遍盲读，先给绝对分，再在同场比较；不要修改原文。',
  pairs,
};
await writeFile(outPath, JSON.stringify(packet, null, 2) + '\n');
await writeFile(mapPath, JSON.stringify({ salt, labelMap }, null, 2) + '\n');

const leaks = /baseline|jx-v2|daily-human|after-combat|resource-conflict/.test(JSON.stringify(packet));
const scenes = pairs.reduce((n, p) => n + p.scenes.length, 0);
const variants = pairs.reduce((n, p) => n + p.scenes.reduce((m, s) => m + s.variants.length, 0), 0);
console.log(JSON.stringify({ status: packet.status, pairs: pairs.length, scenes, variants, leaks, out: outPath, mapOutsideRepo: mapPath }, null, 2));
if (leaks) process.exit(1);
