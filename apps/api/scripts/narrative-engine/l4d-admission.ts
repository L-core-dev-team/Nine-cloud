/**
 * L4d.3 credential and model admission probe.
 *
 * Zero-cost by default: it only calls each provider's public model-list endpoint.
 * A paid generation probe requires both --probe and --allow-paid-probe, uses a
 * synthetic prompt, and never receives holdout prose. Keys are read from the
 * process environment only; nothing is written to the report except key names.
 */
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { createHash } from 'node:crypto';
import { assertOutsideRepo } from '../../src/narrative-engine/experiment/l4d-packet.js';
import { createCallRecorder, type L4dPrice } from '../../src/narrative-engine/experiment/l4d-recording.js';
import { createProviderTransport, type ProviderConfig } from '@jiuxiao/domain/provider-narrative';

const repoRoot = resolve(fileURLToPath(new URL('../../../../', import.meta.url)));
const argv = process.argv.slice(2);
const flag = (name: string) => argv.includes(`--${name}`);
const value = (name: string) => {
  const index = argv.indexOf(`--${name}`);
  return index >= 0 ? argv[index + 1] : undefined;
};
const required = (name: string): string => {
  const found = value(name);
  if (!found) throw new Error(`L4D_ARG_REQUIRED:${name}`);
  return found;
};

type Candidate = ProviderConfig & {
  id: string;
  family: string;
  provider: string;
  modelVersion: string;
  price: L4dPrice;
  budget: { maxCny: number | null; maxCalls: number | null; unlimited: boolean };
};
type ModelDocument = { models: Candidate[] };
type AuditorDocument = { auditor: Candidate & { maxOutputTokens: number } };

const modelsPath = resolve(repoRoot, value('models') ?? 'docs/research/jx-narrative-l4d/L4D-MODEL-CANDIDATES.json');
const auditorPath = resolve(repoRoot, value('auditor') ?? 'docs/research/jx-narrative-l4d/L4D-AUDITOR-CANDIDATE.json');
const outPath = assertOutsideRepo(required('out'), repoRoot);
await mkdir(dirname(outPath), { recursive: true });

const modelDoc = JSON.parse(await readFile(modelsPath, 'utf8')) as ModelDocument;
const auditorDoc = JSON.parse(await readFile(auditorPath, 'utf8')) as AuditorDocument;
const candidates: Candidate[] = [...modelDoc.models, auditorDoc.auditor];
const keyNames = new Set(candidates.map(candidate => candidate.keyEnv));
const report: Record<string, unknown> = {
  schemaVersion: 'jx-narrative-l4d-admission-report-v1',
  status: 'STARTED',
  generatedAt: new Date().toISOString(),
  noPaidProbe: !flag('probe'),
  paidProbeAuthorized: flag('allow-paid-probe'),
  keyNames: [...keyNames],
  note: 'No key value is recorded. Model-list probes do not generate tokens. A paid probe is synthetic-only and never receives holdout prose.',
  providers: {},
};

try {
  for (const candidate of candidates) {
    const keyPresent = Boolean(process.env[candidate.keyEnv]);
    const providerReport: Record<string, unknown> = {
      provider: candidate.provider,
      keyEnv: candidate.keyEnv,
      keyPresent,
      model: candidate.model,
      modelVersion: candidate.modelVersion,
      price: candidate.price,
      priceStatus: 'SNAPSHOT_ONLY_NOT_ACCOUNT_BILLING',
      billingStatus: 'UNKNOWN_NOT_QUERIED',
      priceVerifiedOn: candidate.price.verifiedOn,
      freeTierStatus: 'UNKNOWN_NOT_QUERIED',
    };
    if (!keyPresent) {
      providerReport.status = 'CREDENTIAL_MISSING';
      report.providers = { ...(report.providers as Record<string, unknown>), [candidate.provider]: providerReport };
      continue;
    }
    providerReport.modelList = await probeModelList(candidate).catch(error => ({
      status: 'ERROR',
      error: error instanceof Error ? error.message : 'UNKNOWN',
    }));
    providerReport.status = (providerReport.modelList as { targetListed?: boolean }).targetListed
      ? 'MODEL_LIST_TARGET_PRESENT'
      : 'MODEL_LIST_TARGET_NOT_CONFIRMED';
    if (candidate.provider === 'google') {
      providerReport.dataPolicy = {
        paidTierForPrivateProse: 'REQUIRED',
        freeTierProductImprovement: 'YES_PER_OFFICIAL_PRICING_PAGE',
        privateHoldoutSentToFreeTier: false,
      };
    }
    if (flag('probe')) {
      if (!flag('allow-paid-probe')) throw new Error('L4D_PAID_PROBE_NOT_AUTHORIZED');
      providerReport.paidProbe = await paidProbe(candidate).catch(error => ({
        status: 'ERROR',
        error: error instanceof Error ? error.message : 'UNKNOWN',
      }));
    }
    report.providers = { ...(report.providers as Record<string, unknown>), [candidate.provider]: providerReport };
  }
  const providerRows = Object.values(report.providers as Record<string, { status?: string; modelList?: { status?: string } }>);
  if (providerRows.every(row => row.status === 'CREDENTIAL_MISSING')) report.status = 'NO_CREDENTIALS';
  else if (providerRows.some(row => row.status === 'CREDENTIAL_MISSING')) report.status = 'PARTIAL_CREDENTIALS';
  else if (providerRows.some(row => row.modelList?.status === 'ERROR')) report.status = 'ADMISSION_WITH_ERRORS';
  else report.status = 'ADMISSION_RECORDED';
} catch (error) {
  report.status = 'STOPPED';
  report.error = error instanceof Error ? error.message : 'UNKNOWN';
  await writeFile(outPath, JSON.stringify(report, null, 2) + '\n', 'utf8');
  throw error;
}
await writeFile(outPath, JSON.stringify(report, null, 2) + '\n', 'utf8');
console.log(JSON.stringify({ status: report.status, outPath, providers: Object.keys(report.providers as object) }, null, 2));

async function probeModelList(candidate: Candidate): Promise<Record<string, unknown>> {
  const key = process.env[candidate.keyEnv]!;
  const endpoint = candidate.provider === 'openai'
    ? 'https://api.openai.com/v1/models'
    : candidate.provider === 'deepseek'
      ? 'https://api.deepseek.com/models'
      : 'https://generativelanguage.googleapis.com/v1beta/models';
  const headers: Record<string, string> = candidate.provider === 'google'
    ? { 'x-goog-api-key': key }
    : { authorization: `Bearer ${key}` };
  const response = await fetch(endpoint, { headers, signal: AbortSignal.timeout(15_000) });
  const text = await response.text();
  let body: unknown = null;
  try { body = JSON.parse(text) as unknown; } catch { body = null; }
  const ids = modelIds(body);
  return {
    url: endpoint,
    httpStatus: response.status,
    responseSha256: createHash('sha256').update(text).digest('hex'),
    listedModelCount: ids.length,
    targetListed: ids.includes(candidate.model) || ids.includes(`models/${candidate.model}`),
    targetModel: candidate.model,
  };
}

function modelIds(body: unknown): string[] {
  if (!body || typeof body !== 'object') return [];
  const record = body as Record<string, unknown>;
  const rows = Array.isArray(record.data) ? record.data : Array.isArray(record.models) ? record.models : [];
  return rows.map(row => {
    if (!row || typeof row !== 'object') return '';
    const item = row as Record<string, unknown>;
    return typeof item.id === 'string' ? item.id : typeof item.name === 'string' ? item.name : '';
  }).filter(Boolean);
}

async function paidProbe(candidate: Candidate): Promise<Record<string, unknown>> {
  const maxCost = Number(value('probe-max-cost') ?? '0.1');
  if (!Number.isFinite(maxCost) || maxCost <= 0) throw new Error('L4D_PROBE_BUDGET_INVALID');
  const recorder = createCallRecorder({
    price: candidate.price,
    maxCostCny: maxCost,
    provider: candidate.provider,
    ledger: {
      spentCny: 0,
      sentCalls: 0,
      maxTotalCny: maxCost,
      maxCalls: 1,
      providers: {
        [candidate.provider]: {
          maxCny: candidate.budget.maxCny,
          maxCalls: 1,
          unlimited: candidate.budget.unlimited,
          spentCny: 0,
          sentCalls: 0,
        },
      },
    },
  });
  const transport = createProviderTransport(candidate, process.env, recorder.fetch);
  const output = await transport({
    mode: 'legacy',
    prompt: 'Return exactly this JSON object and nothing else: {"ok":true}',
    maxOutputTokens: 32,
  }, AbortSignal.timeout(30_000));
  const call = recorder.last();
  return {
    status: output.text.includes('"ok"') ? 'PROBE_OK' : 'PROBE_UNEXPECTED_TEXT',
    textSha256: createHash('sha256').update(output.text).digest('hex'),
    servedModel: call?.servedModel ?? null,
    costCny: call?.costCny ?? null,
    callStatus: call?.status ?? null,
    note: 'Synthetic prompt only; no holdout prose, no labels, no task text.',
  };
}
