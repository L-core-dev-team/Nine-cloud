import { readFile, writeFile } from 'node:fs/promises';
import { providerAdapter } from '../../../packages/domain/dist/provider-narrative.js';
import { literaryProviderAdapter } from '../../../apps/api/dist/narrative-literary/adapter.js';

const root = new URL('../../../', import.meta.url);
const ledgerPath = new URL('docs/research/jx-narrative-literary-v2/evidence/experiment-ledger.json', root);
const ledger = JSON.parse(await readFile(ledgerPath, 'utf8'));
if (!process.argv.includes('--live')) {
  console.log(`LIVE_NOT_RUN: ${ledger.generationCount} frozen generations. Run offline-report.mjs to reproduce the plan.`);
  process.exit(0);
}
if (process.env.JX_LIVE_AUTHORIZATION !== 'AUTHORIZE_72_GENERATIONS') throw new Error('LIVE_NOT_AUTHORIZED');
const required = ['JX_LIVE_PROTOCOL', 'JX_LIVE_BASE_URL', 'JX_LIVE_MODEL', 'JX_LIVE_MODEL_VERSION', 'JX_LIVE_MAX_COST_CNY', 'NARRATIVE_KEY_STORY'];
for (const key of required) if (!process.env[key]) throw new Error(`LIVE_CONFIG_MISSING:${key}`);
if (!['openai-chat', 'openai-responses', 'anthropic-messages', 'gemini-content'].includes(process.env.JX_LIVE_PROTOCOL)) throw new Error('LIVE_PROTOCOL_INVALID');
if (!Number.isFinite(Number(process.env.JX_LIVE_MAX_COST_CNY)) || Number(process.env.JX_LIVE_MAX_COST_CNY) <= 0) throw new Error('LIVE_BUDGET_INVALID');
const config = {
  protocol: process.env.JX_LIVE_PROTOCOL,
  baseUrl: process.env.JX_LIVE_BASE_URL,
  model: process.env.JX_LIVE_MODEL,
  keyEnv: 'NARRATIVE_KEY_STORY',
  temperature: 0.8,
};
const adapters = {
  baseline: providerAdapter(config, process.env),
  'jx-v2': literaryProviderAdapter(config, { ...process.env, NARRATIVE_LITERARY_PROFILE: 'jx-v2' }),
};
const results = [];
let failures = 0;
let consecutiveFailures = 0;

async function generate(row) {
  const input = {
    role: 'story',
    receipt: { decision: { status: 'accepted', events: [{ id: row.generationId, type: row.input.event, payload: { facts: row.input.facts } }] } },
    candidates: { director: row.input.playerIntent },
    context: { npcMemories: [], playerConditionLines: [], npcUtterances: [] },
    maxOutputTokens: ledger.outputMaxTokens,
  };
  let lastError;
  for (let attempt = 0; attempt < 2; attempt++) {
    try {
      const output = await adapters[row.arm](input, new AbortController().signal);
      return { ...row, status: 'GENERATED_UNREVIEWED', retry: attempt, output: output.text, outputTokens: output.outputTokens };
    } catch (error) {
      lastError = error instanceof Error ? error.message : 'UNKNOWN_PROVIDER_ERROR';
    }
  }
  return { ...row, status: 'INVALID_AFTER_ONE_RETRY', retry: 1, output: null, error: lastError };
}

for (const row of ledger.generations) {
  const result = await generate(row);
  results.push(result);
  if (result.status === 'GENERATED_UNREVIEWED') {
    consecutiveFailures = 0;
  } else {
    failures++;
    consecutiveFailures++;
  }
  await writeFile(new URL('docs/research/jx-narrative-literary-v2/evidence/live-results.json', root), JSON.stringify({
    status: 'LIVE_PARTIAL_UNREVIEWED',
    model: process.env.JX_LIVE_MODEL,
    modelVersion: process.env.JX_LIVE_MODEL_VERSION,
    temperature: ledger.temperature,
    outputMaxTokens: ledger.outputMaxTokens,
    maxCostCny: Number(process.env.JX_LIVE_MAX_COST_CNY),
    stopConditions: { maxGenerations: 72, maxFailures: 8, maxConsecutiveFailures: 3 },
    results,
  }, null, 2) + '\n');
  if (failures >= 8 || consecutiveFailures >= 3) throw new Error('LIVE_STOP_CONDITION_REACHED');
}
console.log('LIVE_COMPLETE_UNREVIEWED: outputs require frozen two-pass blind reading; cost must be reconciled from the official provider bill.');
