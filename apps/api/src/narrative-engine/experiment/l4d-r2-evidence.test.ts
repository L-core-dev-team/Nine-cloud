import { mkdtemp, readFile, stat } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { createCallRecorder, isTruncatedCall, type L4dPrice } from './l4d-recording.js';
import { evidenceReportConsistency, validateCalls, writeR2EvidenceBundle, type R2EvidenceIo } from './l4d-r2-evidence.js';

const price: L4dPrice = { inputCnyPerMTok: 1, outputCnyPerMTok: 1, sourceUrl: 'https://example.invalid', verifiedOn: '2026-12-02' };

async function call() {
  const recorder = createCallRecorder({
    fetchImpl: (async () => new Response(JSON.stringify({
      model: 'synthetic',
      choices: [{ message: { content: '{"claims":[]}' }, finish_reason: 'stop' }],
      usage: { prompt_tokens: 2, completion_tokens: 2 },
    }))) as unknown as typeof fetch,
    price,
    maxCostCny: null,
  });
  recorder.beginPhase('r2-evaluation-claims', price, 'deepseek', 'evaluation-claims', 'config-sha');
  await recorder.fetch('https://example.invalid', { method: 'POST', body: JSON.stringify({ model: 'x', max_tokens: 8, messages: [] }) });
  return recorder.last()!;
}

describe('R2 private evidence bundle', () => {
  it('writes a replayable bundle and a real content hash', async () => {
    const dir = await mkdtemp(join(tmpdir(), 'l4d-r2-evidence-'));
    const path = join(dir, 'bundle.json');
    const record = await call();
    const result = await writeR2EvidenceBundle({ path, report: { efficiency: { totalCalls: 1, totalCostCny: record.costCny } }, calls: [record] });
    expect(result.calls).toBe(1);
    const text = await readFile(path, 'utf8');
    expect(result.sha256).toHaveLength(64);
    expect(JSON.parse(text).calls[0].assistantText).toBe('{"claims":[]}');
  });

  it('does not leave a published partial bundle when the write fails', async () => {
    const dir = await mkdtemp(join(tmpdir(), 'l4d-r2-evidence-'));
    const path = join(dir, 'bundle.json');
    const failing: R2EvidenceIo = {
      mkdir: async () => undefined as never,
      open: async () => { throw new Error('ENOSPC'); },
      rename: async () => undefined,
      rm: async () => undefined,
    };
    await expect(writeR2EvidenceBundle({ path, report: {}, calls: [await call()] }, failing))
      .rejects.toThrow('L4D_R2_EVIDENCE_WRITE_FAILED');
    await expect(stat(path)).rejects.toMatchObject({ code: 'ENOENT' });
  });

  it('rejects a cost-unknown record, truncated response or mismatched response hash', async () => {
    const record = await call();
    expect(() => validateCalls([{ ...record, costCny: null }])).toThrow('L4D_R2_EVIDENCE_COST_UNKNOWN');
    expect(() => validateCalls([{ ...record, responseText: null }])).toThrow('L4D_R2_EVIDENCE_RESPONSE_MISSING');
    expect(() => validateCalls([{ ...record, responseText: 'different' }])).toThrow('L4D_R2_EVIDENCE_RESPONSE_HASH');
  });

  it('records an output-bound truncation as evidence instead of clean JSON', async () => {
    const record = await call();
    const truncated = {
      ...record,
      assistantText: '',
      finishReason: 'length',
      outputBound: 8,
      usage: { ...record.usage, outputTokens: 8, reasoningTokens: 8 },
    };
    expect(isTruncatedCall(truncated)).toBe(true);
    expect(() => validateCalls([truncated])).not.toThrow();
  });

  it('rejects a report whose call count or cost disagrees with the bundle', async () => {
    const record = await call();
    expect(() => evidenceReportConsistency({ efficiency: { totalCalls: 2 } }, [record])).toThrow('L4D_R2_EVIDENCE_REPORT_CALLS');
    expect(() => evidenceReportConsistency({ efficiency: { totalCostCny: 99 } }, [record])).toThrow('L4D_R2_EVIDENCE_REPORT_COST');
  });
});
