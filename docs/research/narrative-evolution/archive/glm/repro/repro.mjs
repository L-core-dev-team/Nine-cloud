/**
 * N3 reliability minimal synthetic reproduction.
 * No provider API, no API key, no repository write, no literary content.
 */
import net from 'node:net';
import http from 'node:http';
import { mkdir, writeFile, rm } from 'node:fs/promises';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';

const root = 'D:/jx-n3-final-hardening/GLM-reliability';
const work = join(root, 'repro', '_scratch');
const results = {};
await mkdir(work, { recursive: true });

function errShape(error) {
  const cause = error?.cause;
  return {
    name: error?.name ?? null,
    message: String(error?.message ?? error).slice(0, 200),
    code: error?.code ?? null,
    causeName: cause?.name ?? null,
    causeCode: cause?.code ?? null,
    causeMessage: cause?.message ? String(cause.message).slice(0, 200) : null,
    syscall: cause?.syscall ?? error?.syscall ?? null,
    errno: cause?.errno ?? error?.errno ?? null,
  };
}

async function timed(label, fn) {
  const started = performance.now();
  try {
    const value = await fn();
    results[label] = { outcome: 'returned', ms: Math.round(performance.now() - started), value };
  } catch (error) {
    results[label] = { outcome: 'threw', ms: Math.round(performance.now() - started), error: errShape(error) };
  }
}

// 1. TCP accepted, TLS never completes. This simulates a stalled TLS handshake.
{
  const sockets = new Set();
  const server = net.createServer(socket => {
    sockets.add(socket);
    socket.on('error', () => {});
    socket.on('close', () => sockets.delete(socket));
    // Accept and keep the connection open without sending ServerHello.
  });
  await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
  const { port } = server.address();
  await timed('tls_stall_90s_abort', async () => {
    const response = await fetch(`https://127.0.0.1:${port}/v1/responses`, {
      method: 'POST', headers: { 'content-type': 'application/json' }, body: '{}',
      signal: AbortSignal.timeout(90_000),
    });
    return { status: response.status };
  });
  for (const socket of sockets) socket.destroy();
  await new Promise(resolve => server.close(resolve));
}

// 2. HTTP request reaches server; server destroys socket before responding.
{
  const server = http.createServer((req, res) => { req.socket.destroy(); });
  await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
  const { port } = server.address();
  await timed('request_sent_socket_reset', async () => {
    const response = await fetch(`http://127.0.0.1:${port}/v1/responses`, {
      method: 'POST', headers: { 'content-type': 'application/json' }, body: '{}',
      signal: AbortSignal.timeout(90_000),
    });
    return { status: response.status };
  });
  await new Promise(resolve => server.close(resolve));
}

// 3. HTTP 500 with a JSON body: this is an HTTP error, not a transport unknown.
{
  const server = http.createServer((req, res) => {
    res.writeHead(500, { 'content-type': 'application/json' });
    res.end(JSON.stringify({ error: { message: 'synthetic server error' } }));
  });
  await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
  const { port } = server.address();
  await timed('http_500', async () => {
    const response = await fetch(`http://127.0.0.1:${port}/v1/responses`, {
      method: 'POST', headers: { 'content-type': 'application/json' }, body: '{}',
      signal: AbortSignal.timeout(90_000),
    });
    return { status: response.status, body: (await response.text()).length };
  });
  await new Promise(resolve => server.close(resolve));
}

// 4. DeepSeek-style extra key: the strict one-key protocol validator rejects it.
{
  const { parseDraft } = await import(pathToFileURL('D:/Nine-cloud-wt/jx-narrative-n3/apps/api/dist/narrative-engine/n3/draft.js'));
  const raw = JSON.stringify({ prose: '合成正文', 结算: [{ type: 'synthetic' }] });
  const evidence = { content: raw, finish: 'stop', raw };
  try {
    results['protocol_extra_key'] = { outcome: 'returned', value: parseDraft(evidence, 'json-prose-v1') };
  } catch (error) {
    results['protocol_extra_key'] = { outcome: 'threw', error: errShape(error) };
  }
}

// 5. False recovery: a local NOT_RUN capture file is misclassified as a recoverable provider response.
{
  const { inspectInterrupted } = await import(pathToFileURL('D:/jx-n3-g1-admission-20261202/final-freeze-20261203/tools/dispatch.mjs'));
  const packet = join(work, 'inspect-repro');
  await rm(packet, { recursive: true, force: true });
  await mkdir(join(packet, 'private-journal'), { recursive: true });
  await writeFile(join(packet, 'private-journal', '00.response.json'), JSON.stringify({
    capture: { result: 'NOT_RUN', response: null, delivered: null, first: null },
    stop: 'TRANSPORT_OR_RESPONSE_UNKNOWN',
    estimatedChargeCny: null,
    durationMs: 10692,
  }, null, 2));
  results['inspect_not_run'] = await inspectInterrupted({
    packet, ledgerPath: join(work, 'unused-ledger.json'), manifestSha: 'a'.repeat(64),
    ledgerApi: { readSpendLedgerState: async () => ({ reservations: {} }) },
    cells: [{ id: 'reward|M1|N1-R' }],
  });
}

// 6. Spend ledger: unknown settlement is added to both spentCny and unknownCny.
{
  const { initSpendLedger, openSpendLedger, readSpendLedgerState } = await import(pathToFileURL('D:/Nine-cloud-wt/jx-narrative-n3/apps/api/dist/narrative-engine/experiment/l4d-spend-ledger.js'));
  const ledgerPath = join(work, 'ledger-repro.json');
  await rm(ledgerPath, { force: true });
  const caps = { totalCny: 1, totalUnlimited: false, providers: { M1: { maxCny: 1, unlimited: false } } };
  await initSpendLedger({ path: ledgerPath, caps });
  const ledger = await openSpendLedger(ledgerPath, caps);
  const reservation = await ledger.reserve({ provider: 'M1', estimateCny: 0.0125, phase: 'REPRO' });
  await ledger.settle({ id: reservation.id, costCny: null });
  results['ledger_unknown_settlement'] = await readSpendLedgerState(ledgerPath);
}

await mkdir(work, { recursive: true });
const out = join(root, 'repro', 'repro-results.json');
await writeFile(out, JSON.stringify(results, null, 2));
console.log(JSON.stringify(results, null, 2));
await rm(work, { recursive: true, force: true });
