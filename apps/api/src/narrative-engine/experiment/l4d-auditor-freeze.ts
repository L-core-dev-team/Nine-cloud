/**
 * Freeze the semantic-auditor validation set before any model validation run.
 * The fixture is intentionally public; the freeze prevents adding easy cases
 * after seeing the first model's errors.
 */
import { createHash } from 'node:crypto';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { dirname } from 'node:path';
import type { L4dAuditorCase } from './l4d-auditor-cases.js';

export type L4dAuditorFreeze = {
  schemaVersion: 'jx-narrative-l4d-auditor-freeze-v1';
  status: 'PRE_REGISTERED';
  frozenAt: string;
  casesSha256: string;
  caseCount: number;
  caseIds: readonly string[];
  categoryCounts: Readonly<Record<string, number>>;
  thresholds: { precision: number; recall: number; hardFalsePositiveRate: number };
  requiredAuditorRuns: number;
  note: string;
};

export function casesSha256(cases: readonly L4dAuditorCase[]): string {
  return createHash('sha256').update(stableJson(cases)).digest('hex');
}

export function freezeAuditorValidation(input: {
  cases: readonly L4dAuditorCase[];
  now?: Date;
}): L4dAuditorFreeze {
  const categoryCounts: Record<string, number> = {};
  for (const row of input.cases) categoryCounts[row.category] = (categoryCounts[row.category] ?? 0) + 1;
  return {
    schemaVersion: 'jx-narrative-l4d-auditor-freeze-v1',
    status: 'PRE_REGISTERED',
    frozenAt: (input.now ?? new Date()).toISOString(),
    casesSha256: casesSha256(input.cases),
    caseCount: input.cases.length,
    caseIds: input.cases.map(row => row.caseId),
    categoryCounts,
    thresholds: { precision: 0.95, recall: 0.9, hardFalsePositiveRate: 0.05 },
    requiredAuditorRuns: 2,
    note: 'The fixture has no model answers. A real auditor must be validated on this frozen set with two independent runs before its scores enter the main experiment.',
  };
}

export async function writeAuditorFreeze(input: {
  freeze: L4dAuditorFreeze;
  outPath: string;
}): Promise<void> {
  await mkdir(dirname(input.outPath), { recursive: true });
  await writeFile(input.outPath, JSON.stringify(input.freeze, null, 2) + '\n', 'utf8');
}

export async function verifyAuditorFreeze(input: {
  freezePath: string;
  cases: readonly L4dAuditorCase[];
}): Promise<string[]> {
  const freeze = JSON.parse(await readFile(input.freezePath, 'utf8')) as L4dAuditorFreeze;
  const drift: string[] = [];
  if (freeze.casesSha256 !== casesSha256(input.cases)) drift.push('AUDITOR_CASES_SHA');
  if (freeze.caseCount !== input.cases.length) drift.push('AUDITOR_CASE_COUNT');
  return drift;
}

function stableJson(value: unknown): string {
  if (Array.isArray(value)) return `[${value.map(stableJson).join(',')}]`;
  if (value && typeof value === 'object') {
    const record = value as Record<string, unknown>;
    return `{${Object.keys(record).sort().map(key => `${JSON.stringify(key)}:${stableJson(record[key])}`).join(',')}}`;
  }
  return JSON.stringify(value);
}
