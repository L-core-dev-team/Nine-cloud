/**
 * L4d anonymous packet, score freeze and unblinding.
 *
 * The packet never contains arm, model, task, row or blind ids. The label map
 * is a separate file outside the repository. Scores are frozen by hash before
 * the map is opened; changing a score file after the lock breaks unblinding.
 */
import { createHash } from 'node:crypto';
import { readFile, writeFile, mkdir } from 'node:fs/promises';
import { dirname, isAbsolute, relative, resolve } from 'node:path';
import type { L4dBlindKey, L4dJournal, L4dRow } from './l4d-runner.js';

export type L4dPacket = {
  schemaVersion: 'jx-narrative-l4d-packet-v1';
  status: 'ANONYMISED_UNREVIEWED';
  instructions: string;
  units: readonly {
    unitId: string;
    variants: readonly { label: string; text: string }[];
  }[];
};

export type L4dPacketMap = {
  salt: string;
  units: Record<string, { label: string; blindId: string; rowId: string }[]>;
};

export type L4dScoreFile = {
  reviewerId: string;
  scores: readonly {
    unitId: string;
    label: string;
    literary: number;
    /** Optional pre-registered secondary dimensions, each 1-5. */
    character?: number;
    prose?: number;
    agency?: number;
    world?: number;
  }[];
};

export type L4dScoreLock = {
  schemaVersion: 'jx-narrative-l4d-score-lock-v1';
  status: 'SCORES_FROZEN';
  packetSha256: string;
  frozenAt: string;
  reviewers: readonly { reviewerId: string; file: string; fileSha256: string; scoreCount: number }[];
};

const sha = (value: string | Buffer) => createHash('sha256').update(value).digest('hex');

export function assertOutsideRepo(path: string, repoRoot: string): string {
  const rel = relative(resolve(repoRoot), resolve(path));
  if (rel === '' || (!rel.startsWith('..') && !isAbsolute(rel))) throw new Error('L4D_PRIVATE_PATH_INSIDE_REPOSITORY');
  return resolve(path);
}

/**
 * Build a scene-level anonymous packet. Each task is one unit; arms are
 * shuffled per unit so a reviewer cannot learn "the third one is C".
 */
export function buildPacket(input: {
  journal: L4dJournal;
  blindKey: L4dBlindKey;
  salt: string;
}): { packet: L4dPacket; map: L4dPacketMap; leaks: string[] } {
  const groups = new Map<string, L4dRow[]>();
  for (const row of Object.values(input.journal.rows)) {
    if (!row.output || !row.output.prose.trim()) continue;
    if (!['GENERATED_UNREVIEWED', 'REPAIRED_UNREVIEWED'].includes(row.status)) continue;
    const key = `${row.taskId}|${row.sample}`;
    if (!groups.has(key)) groups.set(key, []);
    groups.get(key)!.push(row);
  }
  const units: { unitId: string; variants: readonly { label: string; text: string }[] }[] = [];
  const map: L4dPacketMap = { salt: input.salt, units: {} };
  const keys = [...groups.keys()].sort((a, b) => sha(`${input.salt}|${a}`).localeCompare(sha(`${input.salt}|${b}`)));
  for (const key of keys) {
    const rows = groups.get(key)!;
    const ordered = rows
      .map(row => ({ row, order: sha(`${input.salt}|${key}|${row.blindId ?? row.rowId}`) }))
      .sort((a, b) => a.order.localeCompare(b.order));
    const unitId = `U_${sha(`${input.salt}|unit|${key}`).slice(0, 10)}`;
    const labels = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ'.split('');
    if (ordered.length > labels.length) throw new Error('L4D_PACKET_TOO_MANY_VARIANTS');
    const variants: { label: string; text: string }[] = [];
    const mapped: { label: string; blindId: string; rowId: string }[] = [];
    for (const [index, entry] of ordered.entries()) {
      const label = labels[index]!;
      variants.push({ label, text: entry.row.output!.prose });
      mapped.push({ label, blindId: entry.row.blindId ?? entry.row.rowId, rowId: entry.row.rowId });
    }
    units.push({ unitId, variants });
    map.units[unitId] = mapped;
  }
  const packet: L4dPacket = {
    schemaVersion: 'jx-narrative-l4d-packet-v1',
    status: 'ANONYMISED_UNREVIEWED',
    instructions: '逐场先按 1–5 分独立评分，再在同 unit 内比较。不要猜测臂、模型或作者；不要修改原文。',
    units,
  };
  return { packet, map, leaks: leakCheck(packet) };
}

function leakCheck(packet: L4dPacket): string[] {
  const structural = JSON.stringify(packet);
  const patterns = [
    /"arm"\s*:/i,
    /"modelId"\s*:/i,
    /"taskId"\s*:/i,
    /"rowId"\s*:/i,
    /"blindId"\s*:/i,
    /\b(?:D1|D2)\b/,
  ];
  const leaks = patterns.filter(pattern => pattern.test(structural)).map(pattern => pattern.source);
  // A bare A/B/C label is expected; arm names and task ids are not.
  return leaks;
}

export async function writePacket(input: {
  packet: L4dPacket;
  map: L4dPacketMap;
  packetPath: string;
  mapPath: string;
  repoRoot: string;
}): Promise<{ packetSha256: string }> {
  if (input.packet.units.some(unit => unit.variants.length < 3)) throw new Error('L4D_PACKET_UNIT_TOO_SMALL');
  assertOutsideRepo(input.mapPath, input.repoRoot);
  await mkdir(dirname(input.packetPath), { recursive: true });
  await mkdir(dirname(input.mapPath), { recursive: true });
  const text = JSON.stringify(input.packet, null, 2) + '\n';
  await writeFile(input.packetPath, text, 'utf8');
  await writeFile(input.mapPath, JSON.stringify(input.map, null, 2) + '\n', 'utf8');
  return { packetSha256: sha(text) };
}

export function scoreFileStats(text: string): { scoreCount: number; scores: L4dScoreFile['scores'] } {
  const parsed = JSON.parse(text) as unknown;
  if (!parsed || typeof parsed !== 'object') throw new Error('L4D_SCORE_FILE_INVALID');
  const record = parsed as Record<string, unknown>;
  if ('arm' in record || 'modelId' in record || 'taskId' in record) throw new Error('L4D_SCORE_FILE_LEAKS_IDENTITY');
  if (typeof record.reviewerId !== 'string' || !record.reviewerId.trim()) throw new Error('L4D_SCORE_REVIEWER_MISSING');
  if (!Array.isArray(record.scores)) throw new Error('L4D_SCORE_FILE_INVALID');
  const seen = new Set<string>();
  const scores: L4dScoreFile['scores'][number][] = [];
  for (const score of record.scores) {
    if (!score || typeof score !== 'object') throw new Error('L4D_SCORE_FILE_INVALID');
    const row = score as Record<string, unknown>;
    if ('arm' in row || 'modelId' in row || 'taskId' in row || 'blindId' in row) throw new Error('L4D_SCORE_FILE_LEAKS_IDENTITY');
    if (typeof row.unitId !== 'string' || typeof row.label !== 'string') throw new Error('L4D_SCORE_UNIT_INVALID');
    if (!Number.isInteger(row.literary) || (row.literary as number) < 1 || (row.literary as number) > 5) throw new Error('L4D_SCORE_LITERARY_INVALID');
    for (const key of ['character', 'prose', 'agency', 'world'] as const) {
      if (row[key] !== undefined && (!Number.isInteger(row[key]) || (row[key] as number) < 1 || (row[key] as number) > 5)) throw new Error(`L4D_SCORE_${key.toUpperCase()}_INVALID`);
    }
    const key = `${row.unitId}|${row.label}`;
    if (seen.has(key)) throw new Error(`L4D_SCORE_DUPLICATE:${key}`);
    seen.add(key);
    scores.push({
      unitId: row.unitId,
      label: row.label,
      literary: row.literary as number,
      ...(row.character === undefined ? {} : { character: row.character as number }),
      ...(row.prose === undefined ? {} : { prose: row.prose as number }),
      ...(row.agency === undefined ? {} : { agency: row.agency as number }),
      ...(row.world === undefined ? {} : { world: row.world as number }),
    });
  }
  return { scoreCount: scores.length, scores };
}

export async function freezeScores(input: {
  packetPath: string;
  reviewerFiles: readonly { reviewerId: string; file: string }[];
  outPath: string;
  repoRoot: string;
  minimumReviewers?: number;
  now?: Date;
}): Promise<L4dScoreLock> {
  assertOutsideRepo(input.outPath, input.repoRoot);
  const minimumReviewers = input.minimumReviewers ?? 2;
  if (input.reviewerFiles.length < minimumReviewers) throw new Error(`L4D_REVIEWERS_INSUFFICIENT:${input.reviewerFiles.length}<${minimumReviewers}`);
  const packetText = await readFile(input.packetPath, 'utf8');
  const packet = JSON.parse(packetText) as L4dPacket;
  const expected = new Set(packet.units.flatMap(unit => unit.variants.map(variant => `${unit.unitId}|${variant.label}`)));
  const reviewers: L4dScoreLock['reviewers'][number][] = [];
  for (const reviewer of input.reviewerFiles) {
    assertOutsideRepo(reviewer.file, input.repoRoot);
    const text = await readFile(reviewer.file, 'utf8');
    const stats = scoreFileStats(text);
    const actual = new Set(stats.scores.map(score => `${score.unitId}|${score.label}`));
    if (actual.size !== expected.size || [...expected].some(key => !actual.has(key))) {
      throw new Error(`L4D_SCORE_INCOMPLETE:${reviewer.reviewerId}`);
    }
    const parsed = JSON.parse(text) as { reviewerId: string };
    if (parsed.reviewerId !== reviewer.reviewerId) throw new Error(`L4D_REVIEWER_ID_MISMATCH:${reviewer.reviewerId}`);
    reviewers.push({
      reviewerId: reviewer.reviewerId,
      file: reviewer.file,
      fileSha256: sha(text),
      scoreCount: stats.scoreCount,
    });
  }
  if (new Set(reviewers.map(row => row.reviewerId)).size !== reviewers.length) throw new Error('L4D_REVIEWER_DUPLICATE');
  const lock: L4dScoreLock = {
    schemaVersion: 'jx-narrative-l4d-score-lock-v1',
    status: 'SCORES_FROZEN',
    packetSha256: sha(packetText),
    frozenAt: (input.now ?? new Date()).toISOString(),
    reviewers,
  };
  await mkdir(dirname(input.outPath), { recursive: true });
  await writeFile(input.outPath, JSON.stringify(lock, null, 2) + '\n', 'utf8');
  return lock;
}

export async function unblind(input: {
  packetPath: string;
  mapPath: string;
  blindKeyPath?: string;
  lockPath: string;
  outPath: string;
  repoRoot: string;
}): Promise<Record<string, unknown>> {
  assertOutsideRepo(input.outPath, input.repoRoot);
  assertOutsideRepo(input.mapPath, input.repoRoot);
  if (input.blindKeyPath) assertOutsideRepo(input.blindKeyPath, input.repoRoot);
  const [packetText, mapText, lockText] = await Promise.all([
    readFile(input.packetPath, 'utf8'),
    readFile(input.mapPath, 'utf8'),
    readFile(input.lockPath, 'utf8'),
  ]);
  const lock = JSON.parse(lockText) as L4dScoreLock;
  if (lock.status !== 'SCORES_FROZEN') throw new Error('L4D_SCORES_NOT_FROZEN');
  if (sha(packetText) !== lock.packetSha256) throw new Error('L4D_PACKET_CHANGED_AFTER_SCORE_FREEZE');
  const packet = JSON.parse(packetText) as L4dPacket;
  const unitLabels = new Map(packet.units.map(unit => [unit.unitId, new Set(unit.variants.map(variant => variant.label))]));
  const map = JSON.parse(mapText) as L4dPacketMap;
  const blindKey = input.blindKeyPath
    ? JSON.parse(await readFile(input.blindKeyPath, 'utf8')) as Record<string, { blindId: string; arm: string; modelId: string; rowId: string }>
    : null;
  const blindByBlindId = blindKey
    ? new Map(Object.values(blindKey).map(entry => [entry.blindId, entry]))
    : null;
  const scores: Record<string, unknown>[] = [];
  for (const reviewer of lock.reviewers) {
    const text = await readFile(reviewer.file, 'utf8');
    if (sha(text) !== reviewer.fileSha256) throw new Error(`L4D_SCORE_FILE_CHANGED:${reviewer.reviewerId}`);
    const parsed = scoreFileStats(text);
    for (const score of parsed.scores) {
      const labels = unitLabels.get(score.unitId);
      if (!labels?.has(score.label)) throw new Error(`L4D_SCORE_UNIT_UNKNOWN:${score.unitId}/${score.label}`);
      const mapping = map.units[score.unitId]?.find(row => row.label === score.label);
      if (!mapping) throw new Error(`L4D_MAP_MISSING:${score.unitId}/${score.label}`);
      const blind = blindByBlindId?.get(mapping.blindId);
      scores.push({
        reviewerId: reviewer.reviewerId,
        unitId: score.unitId,
        label: score.label,
        blindId: mapping.blindId,
        rowId: mapping.rowId,
        ...(blind ? { arm: blind.arm, modelId: blind.modelId } : {}),
        literary: score.literary,
        ...(score.character === undefined ? {} : { character: score.character }),
        ...(score.prose === undefined ? {} : { prose: score.prose }),
        ...(score.agency === undefined ? {} : { agency: score.agency }),
        ...(score.world === undefined ? {} : { world: score.world }),
      });
    }
  }
  const byArm: Record<string, { count: number; literaryMean: number | null }> = {};
  if (blindKey) {
    const groups = new Map<string, number[]>();
    for (const score of scores) {
      if (typeof score.arm !== 'string' || typeof score.literary !== 'number') continue;
      const bucket = groups.get(score.arm) ?? [];
      bucket.push(score.literary);
      groups.set(score.arm, bucket);
    }
    for (const [arm, values] of groups) {
      byArm[arm] = { count: values.length, literaryMean: values.reduce((a, b) => a + b, 0) / values.length };
    }
  }
  const opened = { schemaVersion: 'jx-narrative-l4d-unblind-v1', packetSha256: lock.packetSha256, map, scores, byArm };
  await mkdir(dirname(input.outPath), { recursive: true });
  await writeFile(input.outPath, JSON.stringify(opened, null, 2) + '\n', 'utf8');
  return opened;
}
