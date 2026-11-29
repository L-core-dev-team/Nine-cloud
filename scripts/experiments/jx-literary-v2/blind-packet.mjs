/**
 * Build the anonymised reading packet from a completed journal, for L3c independent blind review.
 *
 * Two views, both anonymous:
 *  - trajectory: one fixed label per (pair, arm) covering scenes 1..N, so a reader follows one arm end to end;
 *  - scene: two variants labelled A/B, randomised per scene, for paired comparison.
 * No view contains arm, track or sample names. The label→blindId map is written outside the repository,
 * and an explicit --map inside the repository is refused before anything is written.
 *
 * Usage: node blind-packet.mjs [--journal <path>] [--key <path>] [--out <path>] [--map <path>]
 */
import { createHash, randomBytes } from 'node:crypto';
import { readFile, writeFile } from 'node:fs/promises';
import { dirname, isAbsolute, join, relative, resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const sha = value => createHash('sha256').update(value).digest('hex');
export const root = new URL('../../../', import.meta.url);
export const repoRoot = fileURLToPath(root);
const ARM_PATTERN = /baseline|jx-v2|daily-human|after-combat|resource-conflict/;

/** The unblinding map must resolve outside the repository; a substring test can be bypassed by dist/ or a sibling name. */
export function assertMapOutsideRepo(mapPath) {
  const rel = relative(resolve(repoRoot), resolve(mapPath));
  if (rel === '' || (!rel.startsWith('..') && !isAbsolute(rel))) throw new Error('BLIND_MAP_INSIDE_REPOSITORY');
  return resolve(mapPath);
}

/** Build both views from a journal and its blind key. Pure: no file access, deterministic for a given salt. */
export function buildPacket({ journal, key, salt }) {
  const pairs = new Map(); // pair -> arm -> scene -> { blindId, text }
  for (const entry of Object.values(key)) {
    const row = journal.rows?.[entry.blindId];
    if (!row || row.status !== 'GENERATED_UNREVIEWED' || typeof row.output !== 'string') continue;
    const pair = `${entry.trackId}/${entry.sample}`;
    if (!pairs.has(pair)) pairs.set(pair, new Map());
    const arms = pairs.get(pair);
    if (!arms.has(entry.arm)) arms.set(entry.arm, new Map());
    arms.get(entry.arm).set(entry.scene, { blindId: entry.blindId, text: row.output });
  }

  const labelMap = { trajectory: {}, scene: {} };
  const rendered = [];
  for (const [pair, arms] of pairs) {
    const pairId = `pair_${sha(`${pair}|${salt}`).slice(0, 8)}`;
    const sceneCount = Math.max(...[...arms.values()].flatMap(scenes => [...scenes.keys()]));
    // Fixed trajectory labels: order by the scene-1 blind id so the label never depends on the arm name.
    const ordered = [...arms.entries()].sort((a, b) => {
      const keyOf = ([, scenes]) => sha(`${salt}|${pair}|traj|${scenes.get(1)?.blindId ?? scenes.keys().next().value}`);
      return keyOf(a).localeCompare(keyOf(b));
    });
    const trajectories = ordered.map(([arm, scenes], index) => {
      const label = `T${index + 1}`;
      const present = [...scenes.keys()].sort((a, b) => a - b);
      const missingScenes = Array.from({ length: sceneCount }, (_, i) => i + 1).filter(scene => !scenes.has(scene));
      labelMap.trajectory[`${pairId}|${label}`] = { arm, blindIds: present.map(scene => scenes.get(scene).blindId) };
      return { label, sceneCount, complete: missingScenes.length === 0, missingScenes, scenes: present.map(scene => ({ scene, text: scenes.get(scene).text })) };
    });
    const scenes = [];
    for (let scene = 1; scene <= sceneCount; scene++) {
      const variants = ordered.map(([, scenesMap]) => scenesMap.get(scene)).filter(Boolean)
        .map(variant => ({ variant, order: sha(`${salt}|${pair}|${scene}|${variant.blindId}`) }))
        .sort((a, b) => a.order.localeCompare(b.order));
      if (!variants.length) continue;
      scenes.push({
        scene,
        variants: variants.map(({ variant }, index) => { const label = 'ABCD'[index]; labelMap.scene[`${pairId}|${scene}|${label}`] = variant.blindId; return { label, text: variant.text }; }),
      });
    }
    rendered.push({ pairId, sceneCount, trajectoriesComplete: trajectories.every(t => t.complete), trajectories, scenes });
  }

  const packet = {
    schemaVersion: 'jx-literary-reading-packet-v2',
    status: 'ANONYMISED_UNREVIEWED',
    instructions: '两种读法都可用的匿名材料。按 T 标签连续读完一条轨迹的六场（同一臂，不跨臂混读）；再在同一 pairId、同一 scene 下比较 A/B 两段（A/B 逐场随机，与 T 标签互不对应）。按 evaluation-v2.md 双遍盲读，先绝对分再同场比较；不要修改原文。',
    pairs: rendered,
  };
  const structural = JSON.stringify({
    pairs: rendered.map(p => p.pairId),
    trajectories: rendered.flatMap(p => p.trajectories.map(t => t.label)),
    labels: rendered.flatMap(p => p.scenes.flatMap(s => s.variants.map(v => v.label))),
  });
  return { packet, labelMap, leaks: ARM_PATTERN.test(structural) };
}

async function main() {
  const arg = (name, fallback) => { const i = process.argv.indexOf(`--${name}`); return i > 0 ? process.argv[i + 1] : fallback; };
  const journalPath = arg('journal', fileURLToPath(new URL('docs/research/jx-narrative-literary-v2/evidence/live-journal.json', root)));
  const keyPath = arg('key', process.env.JX_LIVE_BLIND_KEY_PATH);
  if (!keyPath) throw new Error('BLIND_KEY_PATH_MISSING');
  const outPath = arg('out', fileURLToPath(new URL('docs/research/jx-narrative-literary-v2/evidence/live-packet.json', root)));
  const mapPath = assertMapOutsideRepo(arg('map', join(dirname(keyPath), 'jx-packet-map.json')));

  const journal = JSON.parse(await readFile(journalPath, 'utf8'));
  const key = JSON.parse(await readFile(keyPath, 'utf8'));
  const salt = randomBytes(16).toString('hex');
  const { packet, labelMap, leaks } = buildPacket({ journal, key, salt });
  await writeFile(outPath, JSON.stringify(packet, null, 2) + '\n');
  await writeFile(mapPath, JSON.stringify({ salt, ...labelMap }, null, 2) + '\n');

  const scenes = packet.pairs.reduce((n, p) => n + p.scenes.length, 0);
  const variants = packet.pairs.reduce((n, p) => n + p.scenes.reduce((m, s) => m + s.variants.length, 0), 0);
  const incomplete = packet.pairs.filter(p => !p.trajectoriesComplete).flatMap(p => p.trajectories.filter(t => !t.complete).map(t => `${p.pairId}/${t.label}:${t.missingScenes.join(',')}`));
  console.log(JSON.stringify({ status: packet.status, pairs: packet.pairs.length, scenes, variants, trajectories: packet.pairs.reduce((n, p) => n + p.trajectories.length, 0), incomplete, leaks, out: outPath, mapOutsideRepo: mapPath }, null, 2));
  if (leaks) process.exit(1);
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  main().catch(error => { console.error(error?.message ?? String(error)); process.exit(1); });
}
