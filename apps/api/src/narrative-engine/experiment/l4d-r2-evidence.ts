/**
 * Private R2 evidence bundle writer.
 *
 * The bundle is the replayable record: provider request/response text, assistant
 * answer, usage, finish reason, config hash, parsed report and per-call cost.
 * It must live outside the public repository. Writes are atomic and never retry
 * a provider call; a failed evidence write is surfaced to the operator.
 */
import { createHash } from 'node:crypto';
import { mkdir, open, rename, rm } from 'node:fs/promises';
import { basename, dirname, join } from 'node:path';
import type { L4dCallRecord } from './l4d-recording.js';

export type R2EvidenceBundle = {
  schemaVersion: 'jx-narrative-l4d7-r2-evidence-bundle-v1';
  generatedAt: string;
  report: unknown;
  calls: readonly L4dCallRecord[];
};

export type R2EvidenceIo = {
  mkdir: typeof mkdir;
  open: typeof open;
  rename: typeof rename;
  rm: typeof rm;
};

const DEFAULT_IO: R2EvidenceIo = { mkdir, open, rename, rm };

export async function writeR2EvidenceBundle(
  input: { path: string; report: unknown; calls: readonly L4dCallRecord[] },
  io: R2EvidenceIo = DEFAULT_IO,
): Promise<{ path: string; sha256: string; calls: number }> {
  validateCalls(input.calls);
  const bundle: R2EvidenceBundle = {
    schemaVersion: 'jx-narrative-l4d7-r2-evidence-bundle-v1',
    generatedAt: new Date().toISOString(),
    report: input.report,
    calls: input.calls,
  };
  const text = JSON.stringify(bundle, null, 2) + '\n';
  const target = input.path;
  const temp = join(dirname(target), `.${basename(target)}.tmp-${process.pid}-${Date.now()}-${Math.random().toString(16).slice(2)}`);
  await io.mkdir(dirname(target), { recursive: true });
  let handle: Awaited<ReturnType<typeof open>> | null = null;
  try {
    handle = await io.open(temp, 'w');
    await handle.writeFile(text, 'utf8');
    // fsync the file before rename so a crash cannot publish a truncated bundle.
    await handle.sync();
    await handle.close();
    handle = null;
    await io.rename(temp, target);
  } catch (error) {
    if (handle) await handle.close().catch(() => undefined);
    await io.rm(temp, { force: true }).catch(() => undefined);
    throw new Error(`L4D_R2_EVIDENCE_WRITE_FAILED:${error instanceof Error ? error.message : 'UNKNOWN'}`);
  }
  return { path: target, sha256: createHash('sha256').update(text).digest('hex'), calls: input.calls.length };
}

export function validateCalls(calls: readonly L4dCallRecord[]): void {
  const ids = new Set<string>();
  for (const [index, call] of calls.entries()) {
    if (call.sequence !== index + 1) throw new Error(`L4D_R2_EVIDENCE_SEQUENCE:${index + 1}:${call.sequence}`);
    if (!call.callId || ids.has(call.callId)) throw new Error(`L4D_R2_EVIDENCE_CALL_ID:${index + 1}`);
    ids.add(call.callId);
    if (!call.requestSha256 || call.requestSha256.length !== 64) throw new Error(`L4D_R2_EVIDENCE_REQUEST_SHA:${index + 1}`);
    if (call.status === 'SENT_OK') {
      if (call.responseText === null || call.responseBody === null) throw new Error(`L4D_R2_EVIDENCE_RESPONSE_MISSING:${index + 1}`);
      if (call.responseSha256 === null || call.responseSha256.length !== 64) throw new Error(`L4D_R2_EVIDENCE_RESPONSE_SHA:${index + 1}`);
      if (call.costCny === null) throw new Error(`L4D_R2_EVIDENCE_COST_UNKNOWN:${index + 1}`);
      if (call.usage.outputTokens === null) throw new Error(`L4D_R2_EVIDENCE_USAGE_MISSING:${index + 1}`);
    }
    if (call.status === 'NOT_SENT' && call.responseText !== null) throw new Error(`L4D_R2_EVIDENCE_UNSENT_RESPONSE:${index + 1}`);
    if (call.responseText !== null) {
      const sha = createHash('sha256').update(call.responseText).digest('hex');
      if (sha !== call.responseSha256) throw new Error(`L4D_R2_EVIDENCE_RESPONSE_HASH:${index + 1}`);
    }
  }
}

export function evidenceReportConsistency(report: { efficiency?: { totalCalls?: number; totalCostCny?: number } }, calls: readonly L4dCallRecord[]): void {
  if (report.efficiency?.totalCalls !== undefined && report.efficiency.totalCalls !== calls.length) {
    throw new Error(`L4D_R2_EVIDENCE_REPORT_CALLS:${report.efficiency.totalCalls}:${calls.length}`);
  }
  const cost = calls.reduce((sum, call) => sum + (call.costCny ?? 0), 0);
  const reported = report.efficiency?.totalCostCny;
  if (reported !== undefined && Math.abs(reported - cost) > 1e-9) {
    throw new Error(`L4D_R2_EVIDENCE_REPORT_COST:${reported}:${cost}`);
  }
}
