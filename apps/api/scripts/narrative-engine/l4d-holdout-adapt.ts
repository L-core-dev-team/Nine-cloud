/**
 * Adapt the independent GLM 5.4 holdout package to the L4d runner.
 *
 * This CLI reads private task files and writes private runner inputs outside
 * the repository. It deliberately prints only counts and hashes, never task
 * prose, hidden labels or fact-table values.
 */
import { createHash } from 'node:crypto';
import { mkdir, readFile, readdir, writeFile } from 'node:fs/promises';
import { join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { projectNarrativeState } from '../../src/narrative-engine/project.js';
import type { L4dTaskSet } from '../../src/narrative-engine/experiment/l4d-contract.js';
import { validateTaskSet, baselineCoverage } from '../../src/narrative-engine/experiment/l4d-contract.js';
import { convertSingleQuestions, expandHoldoutTrack, countTrackScenes } from '../../src/narrative-engine/experiment/l4d-holdout.js';
import { assertOutsideRepo } from '../../src/narrative-engine/experiment/l4d-packet.js';
import type { L4dLongTrack } from '../../src/narrative-engine/experiment/l4d-runner.js';

const repoRoot = resolve(fileURLToPath(new URL('../../../../', import.meta.url)));
const argv = process.argv.slice(2);
const value = (name: string) => {
  const index = argv.indexOf(`--${name}`);
  return index >= 0 ? argv[index + 1] : undefined;
};
const required = (name: string) => {
  const found = value(name);
  if (!found) throw new Error(`L4D_ADAPT_ARG_REQUIRED:${name}`);
  return found;
};

const holdoutRoot = resolve(required('holdout'));
const outDir = assertOutsideRepo(required('out'), repoRoot);
const freezePath = join(holdoutRoot, '07-冻结清单', 'SHA256-FREEZE.json');
const freeze = JSON.parse(await readFile(freezePath, 'utf8')) as {
  counts: Record<string, number>;
  files: { path: string; sha256: string; bytes: number }[];
};

const hashFile = async (path: string) => {
  const bytes = await readFile(path);
  return { sha256: createHash('sha256').update(bytes).digest('hex'), bytes: bytes.length };
};

const sourceErrors: string[] = [];
for (const entry of freeze.files) {
  const path = join(holdoutRoot, entry.path);
  try {
    const actual = await hashFile(path);
    if (actual.sha256 !== entry.sha256) sourceErrors.push(`SHA:${entry.path}`);
    if (actual.bytes !== entry.bytes) sourceErrors.push(`BYTES:${entry.path}`);
  } catch {
    sourceErrors.push(`MISSING:${entry.path}`);
  }
}
if (sourceErrors.length) throw new Error(`L4D_HOLDOUT_FREEZE_MISMATCH:${sourceErrors.join(',')}`);

const singleDir = join(holdoutRoot, '03-题面', '单场');
const singleFiles = (await readdir(singleDir)).filter(name => name.endsWith('.json')).sort();
const singles: Record<string, unknown>[] = [];
for (const name of singleFiles) {
  const raw = JSON.parse(await readFile(join(singleDir, name), 'utf8')) as Record<string, unknown>[];
  if (!Array.isArray(raw)) throw new Error(`L4D_ADAPT_SINGLE_NOT_ARRAY:${name}`);
  singles.push(...raw);
}
const formalSources = singles.filter(row => /^S(0[1-9]|1\d|2[0-4])$/.test(String(row.id)));
const reserveSources = singles.filter(row => /^S2[5-7]$/.test(String(row.id)));
const formal = convertSingleQuestions({ sources: formalSources as never, kind: 'FORMAL_24' });
const reserve = convertSingleQuestions({ sources: reserveSources as never, kind: 'RESERVE_3' });
const formalErrors = validateTaskSet(formal, 'formal');
if (formalErrors.length) throw new Error(`L4D_ADAPT_FORMAL_INVALID:${formalErrors.join(',')}`);
const reserveErrors = validateTaskSet(reserve, 'pilot');
if (reserveErrors.length) throw new Error(`L4D_ADAPT_RESERVE_INVALID:${reserveErrors.join(',')}`);
for (const task of [...formal.tasks, ...reserve.tasks]) {
  const coverage = baselineCoverage(task, 1800);
  if (!coverage.ok) throw new Error(`L4D_ADAPT_BASELINE_COVERAGE:${task.taskId}:${coverage.missing.join('|')}`);
}

const trackDir = join(holdoutRoot, '03-题面', '轨迹');
const trackFiles = (await readdir(trackDir)).filter(name => name.endsWith('.json')).sort();
const tracks: L4dLongTrack[] = [];
const trackSceneCounts: Record<string, number> = {};
const seenTaskIds = new Set<string>();
for (const [index, name] of trackFiles.entries()) {
  const source = JSON.parse(await readFile(join(trackDir, name), 'utf8')) as { id: string; scenes: unknown[] };
  const numeric = Number(source.id.replace(/^T/, ''));
  if (!Number.isSafeInteger(numeric) || numeric < 1) throw new Error(`L4D_ADAPT_TRACK_ID:${name}`);
  const track = expandHoldoutTrack({ source: source as never, trackIndex: numeric });
  if (track.tasks.length !== source.scenes.length) throw new Error(`L4D_ADAPT_TRACK_SCENES:${track.trackId}`);
  trackSceneCounts[track.trackId] = track.tasks.length;
  for (const task of track.tasks) {
    if (seenTaskIds.has(task.taskId)) throw new Error(`L4D_ADAPT_DUPLICATE_TASK:${task.taskId}`);
    seenTaskIds.add(task.taskId);
    try {
      projectNarrativeState(task.world, task.scene);
    } catch (error) {
      throw new Error(`L4D_ADAPT_TRACK_PROJECTION:${task.taskId}:${error instanceof Error ? error.message : 'INVALID'}`);
    }
    const coverage = baselineCoverage(task, 1800);
    if (!coverage.ok) throw new Error(`L4D_ADAPT_TRACK_COVERAGE:${task.taskId}:${coverage.missing.join('|')}`);
  }
  tracks.push(track);
}
if (tracks.length !== 8) throw new Error(`L4D_ADAPT_TRACK_COUNT:${tracks.length}/8`);
if (countTrackScenes(tracks) !== 50) throw new Error(`L4D_ADAPT_SCENE_COUNT:${countTrackScenes(tracks)}/50`);

await mkdir(outDir, { recursive: true });
const writeJson = async (name: string, value: unknown) => {
  const path = join(outDir, name);
  const text = JSON.stringify(value, null, 2) + '\n';
  await writeFile(path, text, 'utf8');
  return { path, ...(await hashFile(path)) };
};
const formalWrite = await writeJson('taskset.json', formal);
const reserveWrite = await writeJson('reserve-tasks.json', reserve);
const tracksWrite = await writeJson('long-tracks.json', tracks);

const converterPath = fileURLToPath(import.meta.url);
const converter = await hashFile(converterPath);
const manifest = {
  schemaVersion: 'jx-narrative-l4d-holdout-adaptation-v1',
  generatedAt: new Date().toISOString(),
  holdoutRoot,
  sourceFreeze: { path: freezePath, sha256: (await hashFile(freezePath)).sha256 },
  sourceFiles: freeze.files.length,
  sourceCounts: freeze.counts,
  converter: { path: 'apps/api/scripts/narrative-engine/l4d-holdout-adapt.ts', sha256: converter.sha256 },
  outputs: {
    formalTaskset: { path: formalWrite.path, sha256: formalWrite.sha256, taskCount: formal.tasks.length },
    reserveTaskset: { path: reserveWrite.path, sha256: reserveWrite.sha256, taskCount: reserve.tasks.length },
    longTracks: { path: tracksWrite.path, sha256: tracksWrite.sha256, trackCount: tracks.length, sceneCount: countTrackScenes(tracks) },
  },
  taskIdMap: formal.tasks.map((task, index) => ({ sourceId: String(formalSources[index]!.id), taskId: task.taskId })),
  reserveIdMap: reserve.tasks.map((task, index) => ({ sourceId: String(reserveSources[index]!.id), taskId: task.taskId })),
  trackSceneCounts,
  invariants: [
    'world, scene, task text, actions, resources, knowledge and constraints copied without rewrite',
    'formal 24 and reserve 3 kept in separate files',
    'eight tracks kept separate; no cross-track concatenation',
    'long tracks use 50 scenes as delivered; no synthetic 80-scene extension',
  ],
  caveats: [
    'source fact tables and V-final labels are not read by this adapter',
    'literary quality is not validated by structure; only contract and engine projection',
  ],
};
const manifestWrite = await writeJson('adaptation-manifest.json', manifest);
console.log(JSON.stringify({
  status: 'ADAPTED',
  sourceFiles: freeze.files.length,
  formal: { tasks: formal.tasks.length, sha256: formalWrite.sha256 },
  reserve: { tasks: reserve.tasks.length, sha256: reserveWrite.sha256 },
  tracks: { tracks: tracks.length, scenes: countTrackScenes(tracks), sha256: tracksWrite.sha256 },
  manifest: { path: manifestWrite.path, sha256: manifestWrite.sha256 },
}, null, 2));
