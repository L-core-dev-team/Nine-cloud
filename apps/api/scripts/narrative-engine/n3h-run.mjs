import { readFile, statfs, writeFile } from 'node:fs/promises';
import { join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { NarrativeN3Worker, recoverCapturedAttempt, simulatedProvider } from '../../dist/narrative-engine/n3/runtime.js';
import { httpExchange } from '../../dist/narrative-engine/n3/transport.js';
import { makeWireRequest, wireDraftProvider } from '../../dist/narrative-engine/n3/provider-wire.js';
import { hashData } from '../../dist/narrative-engine/n3/settlement.js';
import { initSpendLedger, openSpendLedger, openForBoundSettlement, readSpendLedgerState, withSpendSnapshot } from '../../dist/narrative-engine/experiment/l4d-spend-ledger.js';
import { check, digest, fileSha, generationScope, historicalBinding, ledgerPath, ownerPublic, pairOrder, quote, rates,
  applyDecision, decisionTip, economicView, otherConfirmedCharges, stopLevel, verifyLedgerContinuation, verifySignature } from '../../../../scripts/narrative-n3/hardened-control.mjs';
import { git, poolForDev, profiles, repositoryFor, runtimeDigest } from './n3h-candidate.mjs';

const windowsValid = t => Date.parse(t.validFrom) <= Date.now() && Date.now() < Date.parse(t.expiresAt);
export const knownCost = (e,cell,simulation) => {
  if (simulation) return 0;
  // Identity/usage are independent. Only quote a tariff that applies to the served identity.
  if (!e || e.protocolError === 'SERVICE_TIER_DRIFT' || !profiles[cell.provider].servedModels.includes(e.servedModel) || e.inputTokens == null || e.outputTokens == null) return null;
  if (cell.provider==='openai' && e.inputTokens>272000) return null; // Outside the frozen tariff tier.
  // Reserve and book using the signed upper tariff. This is not an invoice.
  return quote(cell.provider,e.inputTokens,e.outputTokens);
};
async function verifyHostCells(pool,cells) {
  for (const cell of cells) {
    const repo = repositoryFor(pool,cell);
    const job = (await pool.query('SELECT * FROM '+cell.namespace+'.jobs WHERE save_id=$1 AND request_key=$2',
      [cell.save,cell.turn])).rows[0];
    check(job && job.brief_sha === cell.briefSha && job.binding.receiptId === cell.receipt,'FROZEN_HOST_JOB_DRIFT');
    const request = repo.prepare(job);
    check(hashData(request)===cell.requestSha && hashData(makeWireRequest(profiles[cell.provider],request))===cell.wireSha,
      'HOST_REQUEST_DRIFT');
  }
}

export async function executeDev(dir,mode,simulationProvider = simulatedProvider) {
  const simulation = mode==='simulate';
  check(simulation || simulationProvider === simulatedProvider,'SIMULATION_INJECTION_FORBIDDEN');
  const bytes = await readFile(join(dir,'approval.json'));
  const t = JSON.parse(bytes);
  const ticketSha = digest(bytes);
  const fxMode = ['inspect-fx','verify-fx','run-fx'].includes(mode);
  let fx;
  if (fxMode) {
    const supplement = await readFile(join(dir,'fx-policy-v2.json'));
    fx = JSON.parse(supplement);
    const pem = await readFile(ownerPublic);
    const originalSig = await readFile(join(dir,'approval.sig'));
    verifySignature(bytes,originalSig,pem);
    if (mode !== 'inspect-fx') verifySignature(supplement,await readFile(join(dir,'fx-policy-v2.sig')),pem);
    const previousDecision = digest(Buffer.from(JSON.stringify({ticket:bytes.toString('base64'),sig:originalSig.toString('base64')})));
    check(t.purpose==='G0_DEV_ONLY' && fx.scope==='N3H-G0-DEV-INTERNAL-FX-v2' && fx.approvalSha===ticketSha &&
      fx.planSha===t.planSha && fx.previousDecision===previousDecision && (await decisionTip()).hash===previousDecision &&
      fx.expiresAt===t.expiresAt && fx.internalCnyPerUsd===7.50 && fx.internalCnyPerUsd===t.fxCnyPerUsdUpper &&
      fx.actualPaymentCny==='UNVERIFIED' && fx.ownerAcceptsPaymentDifference===true,'FX_SUPPLEMENT_DRIFT');
  }
  const plan = JSON.parse(await readFile(join(dir,'plan.json')));
  check(t.scope===generationScope && plan.scope===generationScope && t.maxCalls===8 && t.retries===0 &&
    t.budgetCny===0.30 && t.providerIsolation===true && t.maxNewUnknownCalls===1 && t.acceptsResidualCharge===true &&
    windowsValid(t) && await fileSha(join(dir,'plan.json'))===t.planSha && await runtimeDigest()===t.runtimeSha &&
    git('rev-parse','HEAD')===(fx ? fx.commit : t.commit) && git('rev-parse','HEAD^{tree}')===(fx ? fx.tree : t.tree),'FROZEN_BINDING_DRIFT');
  check(hashData(plan.cells)===hashData(pairOrder(plan.cells,plan.salt)) && hashData(plan.rates)===hashData(rates) &&
    hashData(plan.profiles)===hashData(profiles),'PLAN_DRIFT');
  for (const cell of plan.cells) {
    check(cell.estimate===quote(cell.provider,8192,2048) && cell.inputReserve===8192 && cell.outputLimit===2048 &&
      hashData(cell.wire)===cell.wireSha && ['N3-H','N1-R'].includes(cell.route),'CELL_DRIFT');
  }
  check(hashData(t.adjudication.binding)===hashData(await historicalBinding()),'OLD_CALL_DRIFT');
  if (mode==='inspect' || mode==='inspect-fx' || mode==='verify-fx') {
    const ledger = await readSpendLedgerState(ledgerPath);
    const tip = await decisionTip();
    const openingLedgerMatches = await fileSha(ledgerPath)===t.openingLedgerSha;
    if (t.purpose==='G0_DEV_ONLY') {
      check(!git('status','--porcelain'),'CLEAN_SIGNED_BUILD_REQUIRED');
      if (!verifyLedgerContinuation(ledger,t,'N3H-'+ticketSha,plan.cells)) {
        check(openingLedgerMatches,'OPENING_LEDGER_DRIFT');
        check(hashData(await otherConfirmedCharges(ledger))===hashData(t.priorConfirmed),'UNRELATED_HISTORICAL_EXPOSURE');
      }
    }
    const pool = poolForDev();
    try { await verifyHostCells(pool,plan.cells); } finally { await pool.end(); }
    return {frozenBindingsValid:true,purpose:t.purpose,approvalSha:ticketSha,planSha:t.planSha,cells:plan.cells.length,
      commit:fx?.commit ?? t.commit,...(fx ? {internalCnyPerUsd:fx.internalCnyPerUsd,actualPaymentCny:fx.actualPaymentCny,
        supplementSignature:mode==='verify-fx'?'VERIFIED':'NOT_CHECKED',previousDecision:fx.previousDecision} : {}),runtimeSha:t.runtimeSha,openingLedgerMatches,economicView:economicView(ledger,tip.last)};
  }
  check(simulation || mode==='run' || mode==='run-fx' || mode==='recognize','UNKNOWN_MODE');
  let signature;
  let acceptedDecision;
  if (!simulation) {
    check(t.purpose==='G0_DEV_ONLY' && !git('status','--porcelain'),'CLEAN_SIGNED_BUILD_REQUIRED');
    signature = await readFile(join(dir,'approval.sig'));
    verifySignature(bytes,signature,await readFile(ownerPublic));
    if (mode==='recognize') return {decision:await applyDecision(bytes,signature)};
    if (!fx) {
      const effective = Number(process.env.N3H_VERIFIED_EFFECTIVE_FX);
      check(Number.isFinite(effective) && effective>0 && effective<=t.fxCnyPerUsdUpper,'VERIFY_EFFECTIVE_FX');
    }
    check(process.env.N3H_NEW_OPENAI_KEY && process.env.N3H_NEW_DEEPSEEK_KEY,'NEW_PRIVATE_CREDENTIALS_REQUIRED');
    const disks = await Promise.all(['C:/','D:/'].map(path=>statfs(path,{bigint:true})));
    check(disks.every(d=>d.bavail*d.bsize>=10n*1024n**3n),'DISK_LAUNCH_CONDITION');
    await withSpendSnapshot(ledgerPath,async opening=>{
      if (verifyLedgerContinuation(opening,t,'N3H-'+ticketSha,plan.cells)===0) {
        check(await fileSha(ledgerPath)===t.openingLedgerSha,'OPENING_LEDGER_DRIFT');
        check(hashData(await otherConfirmedCharges(opening))===hashData(t.priorConfirmed),'UNRELATED_HISTORICAL_EXPOSURE');
      }
    });
    acceptedDecision = fx ? fx.previousDecision : await applyDecision(bytes,signature);
  } else check(t.purpose==='SIMULATION_ONLY','SIMULATION_TICKET_REQUIRED');

  const ledgerFile = simulation ? join(dir,'zero-simulation-ledger.json') : ledgerPath;
  if (simulation) await initSpendLedger({path:ledgerFile,caps:{currency:'CNY',totalCny:.30,totalUnlimited:false,
    providers:Object.fromEntries(Object.keys(profiles).map(p=>[p,{maxCny:.30,unlimited:false}]))}});
  const phase = 'N3H-'+ticketSha;
  const pool = poolForDev();
  const lock = await pool.connect();
  const results = [];
  const quarantined = new Set();
  let globalStop = false;
  try {
    check((await lock.query("SELECT pg_try_advisory_lock(hashtext('jx-n3h-experiment')) AS ok")).rows[0].ok,'EXPERIMENT_ACTIVE');
    await verifyHostCells(pool,plan.cells);
    try {
      for (const cell of plan.cells) {
        const repo = repositoryFor(pool,cell);
        const target = {save:cell.save,turn:cell.turn};
        const queryJob = async () => (await pool.query('SELECT * FROM '+cell.namespace+'.jobs WHERE save_id=$1 AND request_key=$2',
          [target.save,target.turn])).rows[0];
        let job = await queryJob();
        if (!job || job.brief_sha !== cell.briefSha || hashData(job.brief)!==cell.briefSha || job.binding.receiptId!==cell.receipt) globalStop = true;
        if (globalStop || !windowsValid(t)) { globalStop = true; results.push({id:cell.id,state:'NOT_DISPATCHED_GLOBAL_STOP'}); continue; }
        let state = await readSpendLedgerState(ledgerFile);
        const existing = job.attempt && (state.reservations[job.attempt] ?? state.settledAttempts?.[job.attempt]);
        // A possibly dispatched job is never sent again. Reconcile only the exact durable reservation.
        if (existing) {
          check(existing.cellRef===cell.id && existing.phase===phase && existing.provider===cell.provider && existing.estimateCny===cell.estimate,'RESERVATION_BINDING');
          if (job.attempts > 0) check(job.request_sha === cell.requestSha && hashData(job.request) === cell.requestSha,
            'CAPTURED_REQUEST_DRIFT');
          if (job.evidence) check(job.response_sha === hashData(job.evidence) && job.evidence.trace?.fingerprint === cell.wireSha &&
            job.evidence.trace?.attemptId === job.attempt,'CAPTURED_RESPONSE_DRIFT');
          if (job.state==='IN_FLIGHT' && !job.evidence) await repo.fail(job,'OUTCOME_UNKNOWN','INTERRUPTED_AFTER_SEND');
          if (job.state==='RAW_RECEIVED') {
            await recoverCapturedAttempt(repo,async (id,evidence)=>{
              const ledger=await openForBoundSettlement(ledgerFile);
              await ledger.settle({id,costCny:knownCost(evidence,cell,simulation)});
              return id;
            },target);
            await repo.finishOne(target);
          } else {
          if (state.reservations[job.attempt]) {
            const settlement = await openForBoundSettlement(ledgerFile);
            await settlement.settle({id:job.attempt,costCny:job.attempts===0 ? 0 : knownCost(job.evidence,cell,simulation)});
            if (job.attempts===0) await repo.fail(job,'WITHHELD','STOPPED_BEFORE_SEND');
          }
          await repo.acknowledgeSettlement(job.attempt,job.attempt);
          }
        } else if (job.attempts===0 && !quarantined.has(cell.provider)) {
          if (!simulation) check((await decisionTip()).hash === acceptedDecision,'ADJUDICATION_CHANGED');
          const ledger = await openSpendLedger(ledgerFile);
          const profile = profiles[cell.provider];
          const sender = simulation ? simulationProvider(profile,cell) : wireDraftProvider(profile,httpExchange(profile,{
            kind:'official',credential:()=>process.env[cell.provider==='openai'?'N3H_NEW_OPENAI_KEY':'N3H_NEW_DEEPSEEK_KEY']}));
          const official = async (request,signal,attempt) => {
            check(windowsValid(t),'AUTHORIZATION_EXPIRED');
            const evidence = await sender(request,signal,attempt);
            if (evidence.inputTokens > cell.inputReserve || evidence.outputTokens > cell.outputLimit)
              return {...evidence,protocolError:evidence.protocolError ?? 'METER_OUTSIDE_SIGNED_WINDOW'};
            return evidence;
          };
          const reserve = async (attempt,request) => {
            check(hashData(request)===cell.requestSha && hashData(makeWireRequest(profile,request))===cell.wireSha,'HOST_REQUEST_DRIFT');
            await ledger.reserve({provider:cell.provider,estimateCny:cell.estimate,phase,attemptId:attempt,cellRef:cell.id,guard:s=>{
              if (!simulation) verifyLedgerContinuation(s,t,phase,plan.cells);
              check(windowsValid(t) && !s.breaches.length && Object.keys(s.reservations).length===0,'GLOBAL_ACCOUNTING_STOP');
              const own = Object.values(s.settledAttempts??{}).filter(entry=>entry.phase===phase);
              const opening = simulation ? {spentCny:0,calls:0,unknownCalls:0} : t.openingTotal;
              const priorDelta = Math.max(0,(t.adjudication.actualCny??0)-t.adjudication.binding.estimate) +
                t.priorConfirmed.reduce((sum,c)=>sum+Math.max(0,c.actual-c.reserve),0);
              const providerDelta = t.priorConfirmed.filter(c=>c.provider===cell.provider)
                .reduce((sum,c)=>sum+Math.max(0,c.actual-c.reserve),cell.provider==='openai' ?
                  Math.max(0,(t.adjudication.actualCny??0)-t.adjudication.binding.estimate) : 0);
              check((s.caps.totalUnlimited || s.total.spentCny+priorDelta+cell.estimate<=s.caps.totalCny) &&
                (s.caps.providers[cell.provider].unlimited ||
                  s.providers[cell.provider].spentCny+providerDelta+cell.estimate<=s.caps.providers[cell.provider].maxCny),'ADJUDICATED_CAP_REACHED');
              check(s.total.calls===opening.calls+own.length && own.length<8 &&
                s.total.unknownCalls===opening.unknownCalls+own.filter(e=>e.costCny===null).length &&
                s.total.unknownCalls-opening.unknownCalls<=t.maxNewUnknownCalls &&
                s.total.spentCny-opening.spentCny+cell.estimate<=t.budgetCny,'GLOBAL_RISK_OR_BUDGET');
            }});
          };
          const worker = new NarrativeN3Worker(repo,official,90_000,async (attempt,response)=>{
            await ledger.settle({id:attempt,costCny:knownCost(response,cell,simulation)});
            return attempt;
          },reserve);
          await worker.drain(1,target);
        } else if (job.attempts===0) {results.push({id:cell.id,state:'NOT_DISPATCHED_PROVIDER_STOP'});continue;}
        job = await queryJob();
        state = await readSpendLedgerState(ledgerFile);
        const cost = state.settledAttempts?.[job.attempt];
        if (cost && !simulation && job.evidence && (job.evidence.trace?.attemptId !== job.attempt ||
          job.evidence.trace?.fingerprint !== cell.wireSha || job.response_sha !== hashData(job.evidence))) globalStop = true;
        const level = stopLevel(job.evidence,job.artifact?.diagnostics?.some(x=>x.code==='EVIDENCE_OR_BINDING_DRIFT') ?
          'EVIDENCE_OR_BINDING_DRIFT' : job.state);
        if (level==='GLOBAL' || !cost || cost.costCny>cell.estimate || state.breaches.length ||
          state.total.unknownCalls-(simulation?0:t.openingTotal.unknownCalls)>t.maxNewUnknownCalls) globalStop=true;
        if (level==='PROVIDER') quarantined.add(cell.provider);
        results.push({id:cell.id,state:job.state,attempt:job.attempt,source:job.artifact?.source,
          decision:level,input:job.evidence?.inputTokens,output:job.evidence?.outputTokens,meteredReserveCny:cost?.costCny??null});
      }
    } catch (error) {
      globalStop = true;
      // An interrupted cell can have a durable reservation or dispatch. Recovery inspects it before any new send.
      const reason = /^[A-Z][A-Z_]{2,60}$/.test(error?.message) ? error.message : 'CONTROL_OR_STORAGE_FAILURE';
      const remaining = plan.cells.slice(results.length);
      for (const [index,cell] of remaining.entries())
        results.push({id:cell.id,state:index===0?'HALTED_INSPECT_DURABLE_STATE':'NOT_DISPATCHED_GLOBAL_STOP',reason});
    }
    return {simulation,planned:8,completePairs:plan.cells.filter((_,i)=>i%2===0).filter((_,i)=>
      results.slice(i*2,i*2+2).every(row=>row.state==='PUBLISHED' && row.decision==='NONE')).length,globalStop,results};
  } finally { await lock.query("SELECT pg_advisory_unlock(hashtext('jx-n3h-experiment'))"); lock.release(); await pool.end(); }
}
if (resolve(process.argv[1]??'')===fileURLToPath(import.meta.url)) {
  const mode=process.argv[2], dir=resolve(process.argv[3]);
  const report=await executeDev(dir,mode);
  if (mode==='run' || mode==='run-fx' || mode==='simulate') {
    const path=join(dir,mode+'-result-'+Date.now()+'.json');
    await writeFile(path,JSON.stringify(report,null,2)+'\n',{flag:'wx'});
    console.log(JSON.stringify({path,sha256:await fileSha(path),planned:report.planned,completePairs:report.completePairs,globalStop:report.globalStop}));
  } else console.log(JSON.stringify(report,null,2));
}
