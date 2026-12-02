/**
 * L4d.6 DeepSeek V4 Pro auditor admission.
 *
 * Uses only a synthetic, desensitised fixture. It exercises the real
 * `createModelSemanticAuditor` transport, the real recorder, the real shared
 * spend ledger, JSON Output and thinking mode. It never reads holdout prose,
 * labels, generation traces, arm names or model identities. The key is read
 * from the process environment and is never written to disk.
 */
import { createHash } from 'node:crypto';
import { mkdir, writeFile } from 'node:fs/promises';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { createCallRecorder, type L4dPrice } from '../../src/narrative-engine/experiment/l4d-recording.js';
import { createModelSemanticAuditor, type L4dAuditorConfig } from '../../src/narrative-engine/experiment/l4d-semantic-auditor.js';
import { openSpendLedger } from '../../src/narrative-engine/experiment/l4d-spend-ledger.js';
import { assertOutsideRepo } from '../../src/narrative-engine/experiment/l4d-packet.js';
import type { SemanticAuditState } from '../../src/narrative-engine/types.js';

const repoRoot = resolve(fileURLToPath(new URL('../../../../', import.meta.url)));
const argv = process.argv.slice(2);
const value = (name: string) => {
  const index = argv.indexOf(`--${name}`);
  return index >= 0 ? argv[index + 1] : undefined;
};
const required = (name: string): string => {
  const found = value(name);
  if (!found) throw new Error(`L4D_ARG_REQUIRED:${name}`);
  return found;
};

const outPath = assertOutsideRepo(required('out'), repoRoot);
const ledgerPath = assertOutsideRepo(required('spend-ledger'), repoRoot);
const keyEnv = 'NARRATIVE_KEY_L4D_M2';
const key = process.env[keyEnv];
if (!key) throw new Error('L4D_AUDITOR_CREDENTIAL_MISSING');

const price: L4dPrice = {
  inputCnyPerMTok: 9.0,
  outputCnyPerMTok: 27.0,
  cachedInputCnyPerMTok: 0.30,
  sourceUrl: 'https://api-docs.deepseek.com/zh-cn/quick_start/pricing/',
  verifiedOn: '2026-12-01',
};
const config: L4dAuditorConfig = {
  protocol: 'openai-chat',
  baseUrl: 'https://api.deepseek.com',
  model: 'deepseek-v4-pro',
  modelVersion: 'DeepSeek-V4-Pro-0813',
  keyEnv,
  maxOutputTokens: 8192,
  provider: 'deepseek',
  budget: { maxCny: null, maxCalls: null, unlimited: true },
  thinking: 'enabled',
  reasoning: 'high',
  responseFormat: 'json_object',
  maxTokensField: 'max_tokens',
  auditRole: 'admission',
};

const prose = [
  '雨停在檐角，甲没有立刻推门。',
  '他从袖中取出铜钥匙-01，放在桌上，说：“天亮前不要开西厢。”',
  '乙点头，却把这句话记成了“天亮后开西厢”。',
].join('');
const state: SemanticAuditState = {
  schemaVersion: 1,
  projectionVersion: 'l4d7-semantic-audit-projection-v1',
  sceneId: 'synthetic-admission-scene',
  turnId: 'synthetic-admission-turn',
  revision: 1,
  place: { id: 'synthetic-inn', label: 'synthetic-inn' },
  time: { label: 'synthetic-night' },
  viewpoint: 'third',
  cast: [
    {
      id: 'char-a', name: '甲', aliases: [], presence: 'present',
      knowledge: [{ factId: 'fact-key', mode: 'knows' }], visibleToNarrator: true,
    },
    {
      id: 'char-b', name: '乙', aliases: [], presence: 'present',
      knowledge: [{ factId: 'fact-key', mode: 'does_not_know' }], visibleToNarrator: true,
    },
  ],
  offstage: [],
  unknown: [],
  narrator: {
    mayState: ['甲把铜钥匙-01放在桌上'],
    mustNotState: [{ id: 'forbidden_0', text: '乙知道铜钥匙-01的位置' }],
    hiddenCharacterCount: 0,
  },
  actions: [],
  resources: [{ id: 'item-key-01', label: '铜钥匙', unit: '把', before: 1, delta: 0, after: 1 }],
  threads: [],
};

async function modelList(): Promise<Record<string, unknown>> {
  const response = await fetch('https://api.deepseek.com/models', {
    headers: { authorization: `Bearer ${key}` },
    signal: AbortSignal.timeout(20_000),
  });
  const text = await response.text();
  let body: unknown = null;
  try { body = JSON.parse(text) as unknown; } catch { body = null; }
  const rows = body && typeof body === 'object' && Array.isArray((body as { data?: unknown }).data)
    ? (body as { data: unknown[] }).data
    : [];
  const ids = rows.map(row => row && typeof row === 'object' && typeof (row as { id?: unknown }).id === 'string'
    ? (row as { id: string }).id
    : '').filter(Boolean);
  return {
    url: 'https://api.deepseek.com/models',
    httpStatus: response.status,
    responseSha256: createHash('sha256').update(text).digest('hex'),
    ids,
    targetListed: ids.includes('deepseek-v4-pro'),
    targetModel: 'deepseek-v4-pro',
  };
}

async function balance(): Promise<Record<string, unknown>> {
  const response = await fetch('https://api.deepseek.com/user/balance', {
    headers: { authorization: `Bearer ${key}` },
    signal: AbortSignal.timeout(20_000),
  });
  const text = await response.text();
  let body: unknown = null;
  try { body = JSON.parse(text) as unknown; } catch { body = null; }
  return {
    url: 'https://api.deepseek.com/user/balance',
    httpStatus: response.status,
    responseSha256: createHash('sha256').update(text).digest('hex'),
    body,
  };
}

const report: Record<string, unknown> = {
  schemaVersion: 'jx-narrative-l4d6-auditor-admission-v1',
  status: 'STARTED',
  generatedAt: new Date().toISOString(),
  fixture: 'SYNTHETIC_DESENSITISED_ONLY',
  holdoutUsed: false,
  keyEnv,
  keyPrinted: false,
  requestedModel: 'deepseek-v4-pro',
  declaredVersion: 'DeepSeek-V4-Pro-0813',
  endpoint: 'https://api.deepseek.com/chat/completions',
  responseFormat: 'json_object',
  thinking: 'enabled',
  reasoningEffort: 'high',
  maxOutputTokens: 8192,
  price,
};

const sharedSpendLedger = await openSpendLedger(ledgerPath);
const recorder = createCallRecorder({
  price,
  maxCostCny: 1.0,
  provider: 'deepseek',
  ledger: {
    spentCny: 0,
    sentCalls: 0,
    maxTotalCny: 1.0,
    maxCalls: 1,
    providers: {
      deepseek: { maxCny: null, maxCalls: null, unlimited: true, spentCny: 0, sentCalls: 0 },
    },
  },
  sharedSpendLedger,
});
const auditor = createModelSemanticAuditor({ config, env: process.env, recorder });

report.modelList = await modelList().catch(error => ({ status: 'ERROR', error: error instanceof Error ? error.message : 'UNKNOWN' }));
report.balance = await balance().catch(error => ({ status: 'ERROR', error: error instanceof Error ? error.message : 'UNKNOWN' }));

let claims: unknown = null;
let error: string | null = null;
try {
  claims = await auditor({ state, prose }, new AbortController().signal);
} catch (caught) {
  error = caught instanceof Error ? caught.message : 'UNKNOWN';
}
const call = recorder.last();
const content = call?.responseSha256 ? true : false;
const evidenceOk = Array.isArray(claims) && claims.every(claim => {
  if (!claim || typeof claim !== 'object') return false;
  const evidence = (claim as { evidence?: unknown }).evidence;
  return typeof evidence === 'string' && evidence.length > 0 && prose.includes(evidence);
});
report.call = call;
report.parsedClaims = claims;
report.claimCount = Array.isArray(claims) ? claims.length : null;
report.evidenceExactSubstring = evidenceOk;
report.error = error;
report.status = error
  ? 'FAILED'
  : report.modelList && (report.modelList as { targetListed?: boolean }).targetListed
    && call?.status === 'SENT_OK'
    && call.servedModel === 'deepseek-v4-pro'
    && Array.isArray(claims)
    && claims.length > 0
    && evidenceOk
    && call.usage.outputTokens !== null
    && call.usage.outputTokens <= 8192
    && call.usage.reasoningTokens !== null
    && call.usage.reasoningTokens > 0
    && call.costCny !== null
    && call.costCny > 0
    ? 'ADMISSION_OK'
    : 'ADMISSION_REJECTED';
report.finishedAt = new Date().toISOString();

await mkdir(dirname(outPath), { recursive: true });
await writeFile(outPath, `${JSON.stringify(report, null, 2)}\n`, 'utf8');
await writeFile(outPath.replace(/\.json$/i, '-calls.json'), `${JSON.stringify(recorder.calls, null, 2)}\n`, 'utf8');
console.log(JSON.stringify({
  status: report.status,
  outPath,
  modelList: report.modelList,
  balance: report.balance,
  call: call ? {
    status: call.status,
    servedModel: call.servedModel,
    httpStatus: call.httpStatus,
    latencyMs: call.latencyMs,
    usage: call.usage,
    costCny: call.costCny,
  } : null,
  claimCount: report.claimCount,
  evidenceExactSubstring: evidenceOk,
  error,
}, null, 2));
if (report.status !== 'ADMISSION_OK') process.exitCode = 2;
