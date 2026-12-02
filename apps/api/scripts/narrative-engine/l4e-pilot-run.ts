import { execFileSync } from 'node:child_process';
import { open, mkdir, readFile, readdir, realpath, lstat, unlink } from 'node:fs/promises';
import { isAbsolute, join, relative, resolve, sep } from 'node:path';
import { fileURLToPath } from 'node:url';
import { openSpendLedger, readSpendLedgerState } from '../../src/narrative-engine/experiment/l4d-spend-ledger.js';
import { authorizedTicket, BUDGET, digest, dispatch, estimate, HEX, operational, ownerPin, persistCell, PILOT, pilotPlan, preview, ROUTES,
  type Inputs, type LiveRow, type TokenBound } from '../../src/narrative-engine/experiment/l4e-pilot.js';
import { mapCommitment, packets, sealReviews, unblind, type ReviewInput, type Lock } from '../../src/narrative-engine/experiment/l4e-review.js';
import { SLOTS } from '../../src/narrative-engine/experiment/l4e.js';

const root = await realpath(fileURLToPath(new URL('../../../../', import.meta.url)));
const within = (from: string, to: string) => { const r = relative(from, to); return !r || (!isAbsolute(r) && r !== '..' && !r.startsWith(`..${sep}`)); };
const read = async <T>(file: string): Promise<T> => JSON.parse((await readFile(file)).toString('utf8'));
async function emit(dir: string, name: string, value: unknown) {
  const f = await open(join(dir, name), 'wx', 0o600);
  try { await f.writeFile(JSON.stringify(value, null, 2) + '\n'); await f.sync(); } finally { await f.close(); }
}
const git = (...args: string[]) => execFileSync('git', ['-C', root, ...args], { encoding: 'utf8' }).trim();
const need = (cond: unknown, error: string): void => { if (!cond) throw new Error(error); };
async function external(p: string, kind: 'dir' | 'file') {
  need(typeof p === 'string' && isAbsolute(p) && resolve(p) === p, 'L4E1_ABSOLUTE_PATH');
  const st = await lstat(p);
  const actual = await realpath(p);
  need(!within(root, actual) && !st.isSymbolicLink() && (kind === 'dir' ? st.isDirectory() : st.isFile()) && (kind !== 'file' || st.nlink === 1), 'L4E1_EXTERNAL_PRIVATE_PATH');
  return actual;
}
const artifact = (base: string, file: string) => external(join(base, file), 'file');
async function optional<T>(dir: string, name: string): Promise<T | null> {
  try { return await read<T>(await artifact(dir, name)); }
  catch (error) { if ((error as NodeJS.ErrnoException).code === 'ENOENT') return null; throw error; }
}
async function exclusive<T>(dir: string, action: () => Promise<T>) {
  const path = join(dir, 'generation-process.lock');
  const lock = await open(path, 'wx', 0o600);
  try { await lock.writeFile(`${process.pid}\n`); await lock.sync(); return await action(); }
  finally { await lock.close(); await unlink(path); }
}
const [command, location, arg, extra] = process.argv.slice(2);
if (extra || !location || !['preflight', 'run', 'pack', 'freeze', 'unblind', 'status'].includes(command ?? '')) throw new Error('usage: l4e-pilot-run.ts preflight|run|pack|freeze|unblind|status PRIVATE_DIR [seed-for-preflight-only]');
const dir = await external(location, 'dir');
const inRaw = await readFile(await artifact(dir, 'inputs.json'));
const input = JSON.parse(inRaw.toString('utf8')) as Inputs;
const seedText = command === 'preflight' ? arg : (await read<{ seed: string }>(await artifact(dir, 'plan.json'))).seed;
need(seedText && HEX.test(seedText) && (command === 'preflight' || arg === undefined), 'L4E1_PLAN_SEED');
const seed = seedText!;
const plan = pilotPlan(input, seed);
const task = (cell: typeof plan[number]) => input.pilot.tasks.find(t => t.taskId === cell.taskId)!;
const manifest = { experiment: PILOT, inputSha256: digest(inRaw), seed, plan };
const name = (idx: number, type: string) => `${String(idx + 1).padStart(2, '0')}.${type}.json`;

if (command === 'preflight') {
  const requests = [];
  for (const cell of plan) requests.push({ rowId: cell.rowId, ...await preview(cell, task(cell), input.product[cell.taskId]!) });
  await emit(dir, 'preflight-private.json', requests);
  await emit(dir, 'plan.json', manifest);
  console.log(JSON.stringify({ experiment: PILOT, planned: 18, inputSha256: manifest.inputSha256, providerCalls: 0 }));
} else {
  const serializedPlan = await read(await artifact(dir, 'plan.json'));
  need(JSON.stringify(serializedPlan) === JSON.stringify(manifest), 'L4E1_PLAN_DRIFT');
  const receiptDir = join(dir, 'journal');
  const journal = async () => external(receiptDir, 'dir');
  async function collect(allowMissing: boolean) {
    const j = await journal();
    const rows: LiveRow[] = [];
    for (let i = 0; i < plan.length; i++) {
      const row = await optional<LiveRow>(j, name(i, 'done'));
      if (!row) { need(allowMissing, 'L4E1_INCOMPLETE_JOURNAL'); continue; }
      const pending = await optional<{ rowId: string }>(j, name(i, 'dispatch'));
      const prepared = await optional<LiveRow>(j, name(i, 'response'));
      need(row.rowId === plan[i]!.rowId && pending?.rowId === row.rowId && JSON.stringify(prepared) === JSON.stringify(row), 'L4E1_JOURNAL_DRIFT');
      rows.push(row);
    }
    return rows;
  }
  if (command === 'run') await exclusive(dir, async () => {
    need(!(await optional(dir, 'generation-lock.json')), 'L4E1_GENERATION_ALREADY_FROZEN');
    // The trust root is never read from the packet or the Operator environment.
    const pin = ownerPin();
    if (!pin) throw new Error('L4E1_OWNER_PIN_NOT_PROVISIONED');
    const candidateRel = 'docs/research/jx-narrative-l4e/L4E1-PILOT-CANDIDATE.json';
    const [candidate, raw, sig, pem, boundsRaw, rosterRaw] = await Promise.all([
      readFile(join(root, candidateRel)), readFile(await artifact(dir, 'approval.json')), readFile(await artifact(dir, 'approval.sig')),
      readFile(await artifact(dir, 'owner-public.pem')), readFile(await artifact(dir, 'bounds.json')), readFile(await artifact(dir, 'review-roster.json')),
    ]);
    const ticket = authorizedTicket(raw, sig, pem, pin);
    need(ticket.codeCommit === git('rev-parse', 'HEAD') && !git('status', '--porcelain', '--untracked-files=all')
      && ticket.candidateSha256 === digest(candidate) && ticket.packetSha256 === manifest.inputSha256 && ticket.seed === seed
      && ticket.boundsSha256 === digest(boundsRaw) && ticket.reviewRosterSha256 === digest(rosterRaw)
      && ticket.journalPath === receiptDir, 'L4E1_FROZEN_ARTIFACT_DRIFT');
    const candidateDoc = JSON.parse(candidate.toString('utf8')) as { experiment: string; status: string; files: Record<string, string> };
    need(candidateDoc.experiment === PILOT && candidateDoc.status === 'LOCAL_VERIFIED_NOT_APPROVED', 'L4E1_CANDIDATE_IDENTITY');
    for (const [path, hash] of Object.entries(candidateDoc.files)) need(within(root, resolve(root, path)) && digest(await readFile(join(root, path))) === hash, 'L4E1_SOURCE_DRIFT');
    const roster = JSON.parse(rosterRaw.toString('utf8')) as { literary: string[]; fact: string[]; adjudicator: string; operator: string };
    need(roster.literary?.length === 2 && roster.fact?.length === 2 && new Set([...roster.literary, ...roster.fact, roster.adjudicator, roster.operator,
      input.pilot.authorId, input.pilot.verifierId]).size === 8 && [...roster.literary, ...roster.fact, roster.adjudicator, roster.operator].every(id => /^[a-z0-9][a-z0-9-]{2,63}$/.test(id)), 'L4E1_ROSTER');
    const bound = JSON.parse(boundsRaw.toString('utf8')) as Record<string, TokenBound>;
    need(Object.keys(bound).length === 18, 'L4E1_BOUND_COVERAGE');
    const budget = { M1: 0, M2: 0 };
    for (const c of plan) {
      const b = bound[c.rowId]!;
      budget[c.slot] += estimate(b, ticket.tariffs[c.slot]);
      need((await preview(c, task(c), input.product[c.taskId]!)).requestSha256 === b.requestSha256, 'L4E1_BOUND_NOT_FOR_REQUEST');
    }
    need(budget.M1 <= BUDGET.M1 && budget.M2 <= BUDGET.M2 && budget.M1 + budget.M2 <= BUDGET.total, 'L4E1_PHASE_BUDGET');
    const ledgerPath = await external(ticket.ledgerPath, 'file');
    need(!within(dir, ledgerPath), 'L4E1_LEDGER_MUST_BE_SHARED');
    const ledger = await openSpendLedger(ledgerPath);
    const before = await ledger.snapshot();
    need(before.total.unknownCalls === 0 && before.total.unknownCny === 0 && Number.isFinite(before.total.spentCny), 'L4E1_SHARED_UNKNOWN_COST');
    const validCap = (unlimited: boolean, cap: number | null) => unlimited === true ? cap === null : unlimited === false && typeof cap === 'number' && Number.isFinite(cap) && cap > 0;
    need(validCap(before.caps.totalUnlimited, before.caps.totalCny) && SLOTS.every(s => {
      const cap = before.caps.providers[ROUTES[s].provider];
      const state = before.providers[ROUTES[s].provider];
      return cap && validCap(cap.unlimited, cap.maxCny) && state && Number.isFinite(state.spentCny) && state.spentCny >= 0;
    }), 'L4E1_SHARED_LIMITS');
    const keys = Object.fromEntries(SLOTS.map(s => [s, process.env[ROUTES[s].config.keyEnv]]));
    need(SLOTS.every(s => typeof keys[s] === 'string' && keys[s]!.trim() && !/[\r\n\0]/.test(keys[s]!)), 'L4E1_NO_ADMITTED_CREDENTIAL');
    try { await mkdir(receiptDir, { mode: 0o700 }); } catch (e) { if ((e as NodeJS.ErrnoException).code !== 'EEXIST') throw e; }
    const j = await journal();
    const binding = { approvalSha256: digest(raw), inputSha256: digest(inRaw), reviewRosterSha256: ticket.reviewRosterSha256, path: j };
    const prior = await optional(j, 'binding.json');
    if (prior) need(JSON.stringify(prior) === JSON.stringify(binding), 'L4E1_JOURNAL_BOUND_TO_OTHER_APPROVAL');
    else {
      need((await readdir(j)).length === 0 && digest(await readFile(ledgerPath)) === ticket.ledgerOpeningSha256, 'L4E1_LEDGER_OPENING_DRIFT');
      await emit(j, 'binding.json', binding);
    }
    const completed = await collect(true);
    // Scan the entire journal before dispatching anything. Any uncertain send fails closed.
    for (let i = 0; i < plan.length; i++) if (!completed.some(r => r.rowId === plan[i]!.rowId)) {
      need(!(await optional(j, name(i, 'dispatch'))) && !(await optional(j, name(i, 'response'))), 'L4E1_UNCERTAIN_SEND_NO_REPLAY');
    }
    need(completed.every(r => r.estimatedChargeCny !== null && r.failure !== 'MODEL_MISMATCH'), 'L4E1_PRIOR_CALL_REQUIRES_OWNER');
    for (let i = 0; i < plan.length; i++) {
      const cell = plan[i]!;
      if (completed.some(r => r.rowId === cell.rowId)) continue;
      const row = await persistCell({
        mark: async () => {
          need(Date.parse(ticket.expiresAt) > Date.now(), 'L4E1_APPROVAL_EXPIRED');
          const state = await readSpendLedgerState(ledgerPath);
          need(!state.total.unknownCalls && !state.total.unknownCny && !Object.keys(state.reservations).length && !state.breaches.length, 'L4E1_SHARED_LEDGER_UNCLEAR');
          // Exclusive marker is fsynced before reserve or network: an ambiguous crash never resends.
          await emit(j, name(i, 'dispatch'), { rowId: cell.rowId, at: new Date().toISOString(), requestSha256: bound[cell.rowId]!.requestSha256 });
        },
        reserve: () => ledger.reserve({ provider: ROUTES[cell.slot].provider, estimateCny: estimate(bound[cell.rowId]!, ticket.tariffs[cell.slot]), phase: `${PILOT}:${cell.rowId}` }),
        saveResponse: value => emit(j, name(i, 'response'), value), settle: (id, costCny) => ledger.settle({ id, costCny }),
        finish: value => emit(j, name(i, 'done'), value),
      }, beforeSend => dispatch({ cell, task: task(cell), product: input.product[cell.taskId]!, key: keys[cell.slot]!,
        bound: bound[cell.rowId]!, tariff: ticket.tariffs[cell.slot], fetcher: (url, init) => {
          need(Date.parse(ticket.expiresAt) > Date.now(), 'L4E1_APPROVAL_EXPIRED_AFTER_RESERVE');
          return fetch(url, init);
        }, beforeSend }));
      completed.push(row);
      need(row.estimatedChargeCny !== null && row.failure !== 'MODEL_MISMATCH', 'L4E1_CALL_REQUIRES_OWNER');
    }
    console.log(JSON.stringify({ stage: 'PILOT', operations: operational(plan, completed) }));
  }); else if (command === 'status') {
    const exists = await lstat(receiptDir).then(() => true, (e: NodeJS.ErrnoException) => { if (e.code === 'ENOENT') return false; throw e; });
    const rows = exists ? await collect(true) : [];
    const j = exists ? await journal() : null;
    const unfinished = [];
    for (let i = 0; i < plan.length; i++) if (!rows.some(r => r.rowId === plan[i]!.rowId)) {
      unfinished.push({ rowId: plan[i]!.rowId, state: j && await optional(j, name(i, 'dispatch')) ? 'POSSIBLY_SENT_DO_NOT_RETRY' : 'UNSENT' });
    }
    console.log(JSON.stringify({ stage: 'PILOT', operations: operational(plan, rows), unfinished }));
  } else await exclusive(dir, async () => {
    const observed = await collect(true);
    // A stopped pilot stays in ITT. Only abandon by explicitly freezing the snapshot as-is;
    // the generation command refuses any subsequent dispatch once this file exists.
    const j = await journal();
    const current = [];
    const rows: LiveRow[] = [];
    for (let i = 0; i < plan.length; i++) {
      const c = plan[i]!;
      const row = observed.find(r => r.rowId === c.rowId) ?? await optional<LiveRow>(j, name(i, 'response'));
      const status = observed.some(r => r.rowId === c.rowId) ? 'DONE' : row ? 'RESPONSE_UNSETTLED' : await optional(j, name(i, 'dispatch')) ? 'POSSIBLY_SENT' : 'UNSENT';
      need(!row || (row.rowId === c.rowId && row.arm === c.arm && row.slot === c.slot && row.taskId === c.taskId), 'L4E1_ROW_DRIFT');
      current.push({ rowId: c.rowId, status, hash: row ? digest(JSON.stringify(row)) : null });
      rows.push(row ? (status === 'DONE' ? row : { ...row, deliverable: false, failure: 'RESPONSE_UNSETTLED' })
        : { ...c, status: 'LOCAL_ERROR', prose: '', trace: null, findings: [], metrics: null, promptChars: 0, call: null,
            complete: false, gateAccepted: c.arm === 'N0' ? null : false, deliverable: false, failure: status, estimatedChargeCny: null, chargeBasis: null });
    }
    const snapshot = await optional(dir, 'generation-lock.json');
    if (command === 'pack') need(!snapshot, 'L4E1_GENERATION_ALREADY_FROZEN');
    else need(JSON.stringify(snapshot) === JSON.stringify(current), 'L4E1_GENERATION_LOCK_DRIFT');
    const salt = await read<{ literary: string; fact: string }>(await artifact(dir, 'salts-private.json'));
    const p = packets(input.pilot, plan, rows, salt.literary, salt.fact);
    if (command === 'pack') {
      await emit(dir, 'generation-lock.json', current);
      await emit(dir, 'literary-packet.json', p.literary);
      await emit(dir, 'fact-packet.json', p.fact);
      await emit(dir, 'map-private.json', p.map);
      await emit(dir, 'packet-commitment.json', { map: mapCommitment(p.map) });
    } else {
      const binding = await read<{ reviewRosterSha256: string }>(await artifact(await journal(), 'binding.json'));
      const rosterRaw = await readFile(await artifact(dir, 'review-roster.json'));
      need(digest(rosterRaw) === binding.reviewRosterSha256, 'L4E1_ROSTER_DRIFT');
      const roster = JSON.parse(rosterRaw.toString('utf8')) as { literary: string[]; fact: string[]; adjudicator: string; operator: string };
      const packetCommitment = await read<{ map: string }>(await artifact(dir, 'packet-commitment.json'));
      for (const [file, expected] of [['literary-packet.json', p.literary], ['fact-packet.json', p.fact], ['map-private.json', p.map]] as const) {
        need(JSON.stringify(await read(await artifact(dir, file))) === JSON.stringify(expected), 'L4E1_DISTRIBUTED_PACKET_DRIFT');
      }
      const scoresRaw = await readFile(await artifact(dir, 'scores-private.json'));
      const reviewed = JSON.parse(scoresRaw.toString('utf8')) as Pick<ReviewInput, 'literarySheets' | 'factSheets' | 'adjudication'>;
      need(JSON.stringify(reviewed.literarySheets.map(x => x.reviewerId)) === JSON.stringify(roster.literary)
        && JSON.stringify(reviewed.factSheets.map(x => x.reviewerId)) === JSON.stringify(roster.fact)
        && (!reviewed.adjudication || reviewed.adjudication.reviewerId === roster.adjudicator), 'L4E1_PANEL_NOT_FROZEN');
      const review: ReviewInput = { literary: p.literary, fact: p.fact, ...reviewed, mapCommitment: packetCommitment.map,
        excludedReviewerIds: [input.pilot.authorId, input.pilot.verifierId, roster.operator] };
      if (command === 'freeze') await emit(dir, 'review-lock.json', { scoresSha256: digest(scoresRaw), lock: sealReviews(review) });
      else {
        const frozen = await read<{ scoresSha256: string; lock: Lock }>(await artifact(dir, 'review-lock.json'));
        need(frozen.scoresSha256 === digest(scoresRaw), 'L4E1_SCORE_BYTES_DRIFT');
        const decoded = unblind(review, frozen.lock, p.map).map((r, i) => ({ ...r, stratum: task(r).stratum,
          generationStatus: rows[i]!.status, delivery: { complete: rows[i]!.complete, gateAccepted: rows[i]!.gateAccepted, deliverable: rows[i]!.deliverable } }));
        await emit(dir, 'unblinded-private.json', { stage: 'PILOT', rows: decoded, operations: operational(plan, rows) });
      }
    }
  });
}
