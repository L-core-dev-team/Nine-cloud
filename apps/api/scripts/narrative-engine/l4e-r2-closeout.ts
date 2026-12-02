// Offline, read-only replay of the already completed B/C R2 competition.
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { join } from 'node:path';
import { isDeepStrictEqual } from 'node:util';
import { sha256 } from '../../src/narrative-engine/experiment/l4d-contract.js';
import { type R2Case, type R2Report, evaluateR2Reviewer } from '../../src/narrative-engine/experiment/l4d-r2-eval.js';
import { createCallRecorder, type L4dCallRecord, type L4dPrice } from '../../src/narrative-engine/experiment/l4d-recording.js';
import { createR2Reviewer, type R2ModelConfig } from '../../src/narrative-engine/experiment/l4d-r2-reviewer.js';
import { evidenceReportConsistency } from '../../src/narrative-engine/experiment/l4d-r2-evidence.js';

const [r2, ledgerPath, ...extra] = process.argv.slice(2);
assert(r2 && ledgerPath && !extra.length, 'usage: l4e-r2-closeout.ts <R2-directory> <existing-ledger>');
const text = (name: string) => readFile(join(r2, name), 'utf8');
const json = async (name: string) => JSON.parse(await text(name));
const approval = await json('R2-LAUNCH-APPROVAL.json');
const candidateText = await text('R2-COMPETITION-LAUNCH-CANDIDATE.json');
const candidate = JSON.parse(candidateText);
const casesText = await text('vdev-r2-cases.json');
const cases: R2Case[] = JSON.parse(casesText);
const freeze = await json('VDEV-R2-FREEZE.json');
const ledger = JSON.parse(await readFile(ledgerPath, 'utf8'));
assert.equal(approval.pair, 'B+C');
assert.equal(approval.candidateSha256, sha256(candidateText));
assert.equal(approval.casesSha256, sha256(casesText));
assert.equal(freeze.finalCasesFile.sha256, approval.casesSha256);
assert.equal(freeze.notVFinal, true);
const models = await json('deepseek-models-20261202.json');
assert(models.data.some((m: { id: string }) => m.id === 'deepseek-flash'));
const summaries = [];
for (const [suffix, route, n] of [['b', 'B_PROPOSITIONS', 1], ['c', 'C_HYBRID', 2]] as const) {
  const base = `auditor-r2-${suffix}`;
  const report: R2Report = await json(`${base}.json`);
  const calls: L4dCallRecord[] = await json(`${base}-calls.json`);
  const bundle = await json(`${base}-evidence.json`);
  assert(isDeepStrictEqual(bundle.report, report) && isDeepStrictEqual(bundle.calls, calls));
  assert.equal(report.contract.codeCommit, approval.codeHead);
  assert.equal(report.caseSetSha256, sha256(casesText));
  assert.equal(report.thresholds.passed, false);
  assert.equal(calls.length, cases.length * n);
  evidenceReportConsistency(report, calls);
  const config: R2ModelConfig & { price: L4dPrice } = await json(`config-route${n}.json`);
  assert.equal(new Set(calls.map(call => call.callId)).size, calls.length);
  let i = 0;
  // No fallback to a real network implementation, and no process.env read.
  const fetchImpl: typeof fetch = async (url, init) => {
    const call = calls[i++];
    assert(call && call.responseText && typeof init?.body === 'string');
    assert.equal(String(url), 'https://api.deepseek.com/v1/chat/completions');
    assert.equal(sha256(init.body), call.requestSha256);
    assert.deepEqual(JSON.parse(init.body), call.requestBody);
    const body = JSON.parse(init.body);
    assert.equal(body.temperature, 0.1);
    assert.deepEqual(body.thinking, { type: 'disabled' });
    assert.deepEqual(body.response_format, { type: 'json_object' });
    assert.equal(body.max_tokens, 2048);
    assert.equal(sha256(call.responseText), call.responseSha256);
    const response = JSON.parse(call.responseText);
    assert.deepEqual(response, call.responseBody);
    assert.equal(response.choices[0].message.content, call.assistantText);
    assert.equal(response.choices[0].finish_reason, 'stop');
    assert(!response.choices[0].message.reasoning_content);
    assert.equal(call.status, 'SENT_OK');
    assert.equal(response.model, 'deepseek-flash');
    assert.equal(call.servedModel, response.model);
    assert(call.usage.reasoningTokens == null || call.usage.reasoningTokens === 0);
    assert.equal(call.httpStatus, 200);
    return new Response(call.responseText, { status: 200 });
  };
  const recorder = createCallRecorder({ fetchImpl, price: config.price, maxCalls: calls.length, maxCostCny: null });
  const reviewer = createR2Reviewer(route, { config, env: { [config.keyEnv]: 'offline-replay' }, recorder });
  const replay = await evaluateR2Reviewer({ reviewer, route, cases, reviewerLabel: report.reviewer, fixtureOnly: true, recorder });
  assert.equal(i, calls.length);
  for (const key of ['hard', 'soft', 'coverage', 'hardFalsePositiveRate', 'endToEnd', 'categories', 'diagnostics'] as const) {
    assert.deepEqual(replay[key], report[key], key);
  }
  const strip = ({ latencyMs, ...row }: R2Report['cases'][number]) => row;
  replay.cases.forEach((row, index) => {
    const recorded = report.cases[index]!;
    assert.deepEqual(strip({ ...row, costCny: recorded.costCny }), strip(recorded));
    assert(Math.abs(row.costCny - recorded.costCny) < 1e-10);
  });
  const costs = calls.reduce((sum, row) => sum + row.costCny!, 0);
  assert(Math.abs(costs - report.efficiency.totalCostCny) < 1e-10);
  // The historical prose report calls these single-call; code uses per-case elapsed time.
  const latency = report.cases.map(row => row.latencyMs).sort((a, b) => a - b);
  const callLatency = calls.map(row => row.latencyMs).sort((a, b) => a - b);
  const percentile = (p: number, rows = latency) => rows[Math.ceil(p * rows.length) - 1]!;
  assert(Math.abs(percentile(.5) - report.efficiency.p50LatencyMs) < 1e-8);
  assert(Math.abs(percentile(.95) - report.efficiency.p95LatencyMs) < 1e-8);
  summaries.push({ route, complete: replay.coverage.completeCases, hard: replay.hard, hardFPR: replay.hardFalsePositiveRate,
    detectedHardInstances: replay.cases.filter(row => row.evaluated).reduce((a, x) => a + x.hardTp.length, 0),
    expectedHardInstances: cases.reduce((a, x) => a + (x.expectedHardCategories?.length ?? 0), 0),
    detectedHardCases: replay.endToEnd.detectedExpectedHardCases, calls: calls.length, costCny: costs,
    unresolvedCases: replay.diagnostics.auditInconclusiveCases, unknownFactTP: replay.diagnostics.unknownFactTruePositiveCases,
    unknownFactFP: replay.diagnostics.unknownFactFalsePositiveCases,
    caseP50Ms: percentile(.5), caseP95Ms: percentile(.95), callP50Ms: percentile(.5, callLatency), callP95Ms: percentile(.95, callLatency) });
}
const expense = summaries.reduce((sum, row) => sum + row.costCny, 0);
const calls = summaries.reduce((sum, row) => sum + row.calls, 0);
assert(Math.abs(candidate.budget.ledger.inheritedTotalCny + expense - ledger.total.spentCny) < 1e-10);
assert.equal(candidate.budget.ledger.inheritedCalls + calls, ledger.total.calls);
assert.deepEqual(ledger.breaches, []);
assert.equal(ledger.total.reservedCny, 0);
assert.equal(ledger.total.unknownCalls, 0);
console.log(JSON.stringify({ evidence: 'ORIGINAL_RESPONSES_REPLAYED_OFFLINE', newProviderCalls: 0, newProviderCostCny: 0,
  candidateSha256: approval.candidateSha256, bookSha256: freeze.finalCasesFile.sha256, summaries, expense, calls,
  ledgerTotalCny: ledger.total.spentCny, ledgerTotalCalls: ledger.total.calls }, null, 2));
