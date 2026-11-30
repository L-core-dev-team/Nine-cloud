/**
 * L4d pre-run freeze. It binds the private task set, candidate code, models,
 * sampling, adoption criteria and plan into one manifest. Only hashes and
 * public configuration enter the repository; private task text does not.
 */
import { createHash } from 'node:crypto';
import { access, readFile, writeFile, mkdir } from 'node:fs/promises';
import { dirname } from 'node:path';
import type { L4dTaskSet } from './l4d-contract.js';
import { sha256, validateTaskSet } from './l4d-contract.js';
import type { L4dModel } from './l4d-runner.js';

export type L4dFreeze = {
  schemaVersion: 'jx-narrative-l4d-freeze-v1';
  status: 'FROZEN_BEFORE_LIVE';
  frozenAt: string;
  operator: string;
  tasksetId: string;
  tasksetSha256: string;
  tasksetDisclosure: 'PRIVATE' | 'PUBLIC';
  adoptionEligible: boolean;
  independence: L4dTaskSet['independence'];
  codeCommit: string;
  branch: string;
  promptTemplateHash: string;
  preregistrationPath: string;
  preregistrationSha256: string;
  models: readonly {
    id: string;
    protocol: string;
    model: string;
    modelVersion: string;
    temperature: number | null;
    topP: number | null;
    price: { inputCnyPerMTok: number; outputCnyPerMTok: number; sourceUrl: string; verifiedOn: string };
  }[];
  auditor: { model: string; independentBilling: boolean; separateCredential: boolean };
  arms: readonly string[];
  samples: number;
  maxOutputTokens: number;
  maxPromptChars: number;
  maxCostCny: number | null;
  plan: {
    mainGenerations: number;
    maxRepairs: number;
    runtimeAuditCallsEstimate: number;
    evaluationAuditCalls: number;
  };
  note: string;
};

export function freezeHashInput(input: {
  taskset: L4dTaskSet;
  codeCommit: string;
  branch: string;
  promptTemplateHash: string;
  preregistrationText: string;
  models: readonly L4dModel[];
  auditorModel: string;
  arms: readonly string[];
  samples: number;
  maxOutputTokens: number;
  maxPromptChars: number;
  maxCostCny: number | null;
  operator: string;
}): L4dFreeze {
  const errors = validateTaskSet(input.taskset, 'formal');
  if (errors.length) throw new Error(`L4D_FREEZE_TASKSET_INVALID:${errors.join(',')}`);
  if (!/^[0-9a-f]{7,40}$/.test(input.codeCommit)) throw new Error('L4D_FREEZE_CODE_SHA_INVALID');
  if (!/^[0-9a-f]{64}$/.test(input.promptTemplateHash)) throw new Error('L4D_FREEZE_PROMPT_HASH_INVALID');
  if (!input.operator.trim()) throw new Error('L4D_FREEZE_OPERATOR_REQUIRED');
  if (!input.auditorModel.trim()) throw new Error('L4D_FREEZE_AUDITOR_REQUIRED');
  const mainGenerations = input.taskset.tasks.length * input.models.length * input.arms.length * input.samples;
  return {
    schemaVersion: 'jx-narrative-l4d-freeze-v1',
    status: 'FROZEN_BEFORE_LIVE',
    frozenAt: new Date().toISOString(),
    operator: input.operator,
    tasksetId: sha256(input.taskset.independence.preparedBy).slice(0, 12),
    tasksetSha256: sha256(JSON.stringify(input.taskset)),
    tasksetDisclosure: input.taskset.disclosure,
    adoptionEligible: input.taskset.adoptionEligible,
    independence: input.taskset.independence,
    codeCommit: input.codeCommit,
    branch: input.branch,
    promptTemplateHash: input.promptTemplateHash,
    preregistrationPath: 'docs/research/jx-narrative-l4d/L4D-PREREGISTRATION.md',
    preregistrationSha256: sha256(input.preregistrationText),
    models: input.models.map(model => ({
      id: model.id,
      protocol: model.protocol,
      model: model.model,
      modelVersion: model.modelVersion,
      temperature: model.temperature ?? null,
      topP: model.top_p ?? null,
      price: { ...model.price },
    })),
    auditor: {
      model: input.auditorModel,
      independentBilling: true,
      separateCredential: true,
    },
    arms: [...input.arms],
    samples: input.samples,
    maxOutputTokens: input.maxOutputTokens,
    maxPromptChars: input.maxPromptChars,
    maxCostCny: input.maxCostCny,
    plan: {
      mainGenerations,
      maxRepairs: mainGenerations,
      runtimeAuditCallsEstimate: mainGenerations * 2,
      evaluationAuditCalls: mainGenerations,
    },
    note: 'Only hashes and public configuration are stored here. The private task set remains outside the repository; no paid call is implied by this freeze.',
  };
}

export async function writeFreeze(input: {
  freeze: L4dFreeze;
  outPath: string;
  privateTasksetPath: string;
  repoRoot: string;
  assertOutsideRepo: (path: string, repoRoot: string) => string;
}): Promise<{ written: boolean; reason?: string }> {
  input.assertOutsideRepo(input.privateTasksetPath, input.repoRoot);
  const exists = await access(input.outPath).then(() => true, () => false);
  const text = JSON.stringify(input.freeze, null, 2) + '\n';
  if (exists) {
    const current = JSON.parse(await readFile(input.outPath, 'utf8')) as L4dFreeze;
    if (current.tasksetSha256 !== input.freeze.tasksetSha256
      || current.codeCommit !== input.freeze.codeCommit
      || JSON.stringify(current.models) !== JSON.stringify(input.freeze.models)) {
      throw new Error('L4D_FREEZE_ALREADY_EXISTS');
    }
    return { written: false, reason: 'IDENTICAL_FREEZE_EXISTS' };
  }
  await mkdir(dirname(input.outPath), { recursive: true });
  await writeFile(input.outPath, text, 'utf8');
  return { written: true };
}

export function verifyFreeze(freeze: L4dFreeze, input: {
  taskset: L4dTaskSet;
  preregistrationText: string;
  models: readonly L4dModel[];
}): string[] {
  const drift: string[] = [];
  if (sha256(JSON.stringify(input.taskset)) !== freeze.tasksetSha256) drift.push('TASKSET_SHA');
  if (sha256(input.preregistrationText) !== freeze.preregistrationSha256) drift.push('PREREGISTRATION_SHA');
  if (JSON.stringify(input.models.map(model => ({ id: model.id, model: model.model, modelVersion: model.modelVersion })))
    !== JSON.stringify(freeze.models.map(model => ({ id: model.id, model: model.model, modelVersion: model.modelVersion })))) drift.push('MODEL_SET');
  return drift;
}
