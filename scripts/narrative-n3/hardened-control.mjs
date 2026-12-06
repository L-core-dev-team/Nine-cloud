import { createHash, createPublicKey, verify, randomUUID } from 'node:crypto';
import { readFile, mkdir, open, link, unlink } from 'node:fs/promises';
import { join, dirname } from 'node:path';
import { ownerPin } from '../../apps/api/dist/narrative-engine/experiment/l4e-pilot.js';
import { readSpendLedgerState, withSpendSnapshot } from '../../apps/api/dist/narrative-engine/experiment/l4d-spend-ledger.js';

export const digest = bytes => createHash('sha256').update(bytes).digest('hex');
export const fileSha = async path => digest(await readFile(path));
export const check = (condition, message) => { if (!condition) throw Error(message); };
export const ledgerPath = 'D:/jx-narrative-l4d-run-input-20261130/L4D3-SPEND-LEDGER.json';
export const historical = 'D:/jx-n3-g1-admission-20261202/final-freeze-20261203/formal';
export const ownerPublic = 'D:/jx-narrative-l4e1-pilot-run-20261202/owner-public.pem';
export const generationScope = 'N3H-G0-DEV-v1';
export const reconciliationScope = 'N3H-RECONCILE-G1-03-v1';
const unknownId = '4eee0da3-9041-4f60-b02b-79a0ad688833';
export const legacyReserve = 0.0097515;
export const rates = Object.freeze({
  openai: { input: 0.125 * 7.50 * 1.10, output: 0.50 * 7.50 * 1.10 },
  deepseek: { input: 2, output: 8 },
});
export function quote(provider, input, output) {
  return (rates[provider].input * input + rates[provider].output * output) / 1e6;
}

export function verifySignature(bytes, signature, pem, pin = ownerPin()) {
  const key = createPublicKey(pem);
  check(key.asymmetricKeyType === 'ed25519' && digest(key.export({type:'spki',format:'der'})) === pin &&
    signature.length === 64 && verify(null, bytes, key, signature), 'OWNER_SIGNATURE_REQUIRED');
}

export async function historicalBinding() {
  const dir = join(historical, 'private-journal');
  const reservation = JSON.parse(await readFile(join(dir,'03.reservation.json')));
  const outcome = JSON.parse(await readFile(join(dir,'03.done.json')));
  check(reservation.id === unknownId && reservation.cell === outcome.id && outcome.reason === 'TRANSPORT_OR_RESPONSE_UNKNOWN',
    'HISTORICAL_CALL_BINDING');
  return { callId: unknownId, provider: 'openai', estimate: legacyReserve,
    approvalSha: await fileSha(join(historical,'approval.json')), reservationSha: await fileSha(join(dir,'03.reservation.json')),
    dispatchSha: await fileSha(join(dir,'03.dispatch.json')), outcomeSha: await fileSha(join(dir,'03.done.json')),
    responseSha: await fileSha(join(dir,'03.response.json')) };
}

// Hash-bound append slots. Two concurrent successors cannot extend the same predecessor.
async function appendSlot(path, bytes) {
  await mkdir(dirname(path),{recursive:true});
  const temp = path + '.' + randomUUID() + '.tmp';
  const file = await open(temp,'wx');
  try { await file.writeFile(bytes); await file.sync(); } finally { await file.close(); }
  try {
    try { await link(temp,path); }
    catch (error) {
      if (error.code !== 'EEXIST' || !bytes.equals(await readFile(path))) throw Error('ADJUDICATION_FORK');
    }
  } finally { await unlink(temp); }
}
const zero = '0'.repeat(64);
export function decisionStore({ ledgerPath, ownerPublic, pin, bindingForCall, callId = unknownId }) {
  check(/^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/.test(callId),'INVALID_CALL_ID');
  const slot = previous => join(ledgerPath+'.n3h-decisions',callId,previous+'.json');
  async function decisionTip() {
    let previous = zero;
    let last = null;
    const pem = await readFile(ownerPublic);
    while (true) {
      let entry;
      try { entry = await readFile(slot(previous)); } catch (error) { if (error.code === 'ENOENT') return { hash: previous, last }; throw error; }
      const record = JSON.parse(entry);
      const bytes = Buffer.from(record.ticket,'base64');
      verifySignature(bytes,Buffer.from(record.sig,'base64'),pem,pin);
      last = JSON.parse(bytes).adjudication;
      check(last.previous === previous && last.binding.callId === callId,'ADJUDICATION_CHAIN_DRIFT');
      previous = digest(entry);
    }
  }
  async function applyDecision(bytes, sig) {
    verifySignature(bytes,sig,await readFile(ownerPublic),pin);
    const ticket = JSON.parse(bytes);
    const decision = ticket.adjudication;
    check([generationScope,reconciliationScope].includes(ticket.scope) && Date.now() >= Date.parse(ticket.validFrom) &&
      Date.now() < Date.parse(ticket.expiresAt),'AUTHORIZATION_EXPIRED_OR_INVALID');
    check(decision.binding.callId === callId && JSON.stringify(decision.binding) === JSON.stringify(await bindingForCall()),'HISTORICAL_EVIDENCE_DRIFT');
    if (decision.kind === 'REFERENCE_CONFIRMED') {
      const tip = await decisionTip();
      check(ticket.scope === generationScope && tip.hash === decision.previous &&
        ['CONFIRMED_CHARGED','CONFIRMED_NOT_CHARGED'].includes(tip.last?.kind) &&
        tip.last.actualCny === decision.actualCny && await fileSha(tip.last.proof.path) === tip.last.proof.sha,
        'CONFIRMED_REFERENCE_DRIFT');
      return tip.hash;
    }
    const known = ['CONFIRMED_CHARGED','CONFIRMED_NOT_CHARGED'].includes(decision.kind);
    check(known || decision.kind === 'OWNER_ACCEPTED_UNCERTAINTY','INVALID_DECISION');
    if (known) {
      check(decision.proof?.path && await fileSha(decision.proof.path) === decision.proof.sha &&
        ['provider-invoice','provider-usage','provider-support'].includes(decision.proof.kind), 'BILLING_PROOF_REQUIRED');
      check(Number.isFinite(decision.actualCny) && decision.actualCny >= 0 &&
        (decision.kind === 'CONFIRMED_CHARGED' ? decision.actualCny > 0 : decision.actualCny === 0),'DECISION_AMOUNT');
    } else check(ticket.scope === generationScope && decision.actualCny === null && decision.acceptedReserve === legacyReserve && ticket.budgetCny <= 0.30 &&
      ticket.acceptsResidualCharge === true,'UNCERTAINTY_NOT_ACCEPTED');
    const record = Buffer.from(JSON.stringify({ticket:bytes.toString('base64'),sig:sig.toString('base64')}));
    return withSpendSnapshot(ledgerPath,async state => {
      const tip = await decisionTip();
      if (tip.hash === digest(record)) return tip.hash;
      check(tip.hash === decision.previous && (!tip.last || tip.last.kind === 'OWNER_ACCEPTED_UNCERTAINTY'),
        'DECISION_PREDECESSOR');
      const provider = state.providers[decision.binding.provider ?? 'openai'];
      check(await fileSha(ledgerPath) === ticket.openingLedgerSha && provider?.unknownCalls >= 1 &&
        provider.unknownCny >= (decision.binding.estimate ?? legacyReserve), 'OPENING_LEDGER_DRIFT');
      await appendSlot(slot(decision.previous),record);
      return digest(record);
    });
  }
  return {decisionTip,applyDecision};
}
export const {decisionTip,applyDecision} = decisionStore({ledgerPath,ownerPublic,pin:ownerPin(),bindingForCall:historicalBinding});

export function reconciliationFor(callId = unknownId) {
  const bindingForCall = callId === unknownId ? historicalBinding : async () => {
    const state = await readSpendLedgerState(ledgerPath);
    const entry = state.settledAttempts?.[callId];
    check(entry?.cellRef && entry.phase.startsWith('N3H-') && entry.costCny === null,'NO_BOUND_UNKNOWN_CALL');
    return {callId,provider:entry.provider,estimate:entry.estimateCny,phase:entry.phase,cell:entry.cellRef,recordSha:digest(JSON.stringify(entry))};
  };
  return {bindingForCall,...decisionStore({ledgerPath,ownerPublic,pin:ownerPin(),bindingForCall,callId})};
}

// Only confirmed evidence may clear unknown charges from other experiments. An accepted risk is ticket-specific.
export async function otherConfirmedCharges(state) {
  const confirmed=[];
  for (const [id,entry] of Object.entries(state.settledAttempts ?? {})) {
    if (entry.costCny !== null) continue;
    const store = reconciliationFor(id);
    const tip = await store.decisionTip();
    check(tip.last && ['CONFIRMED_NOT_CHARGED','CONFIRMED_CHARGED'].includes(tip.last.kind) &&
      JSON.stringify(tip.last.binding)===JSON.stringify(await store.bindingForCall()) &&
      await fileSha(tip.last.proof.path)===tip.last.proof.sha,'UNRELATED_OR_UNRECONCILED_EXPOSURE');
    confirmed.push({id,tip:tip.hash,provider:entry.provider,reserve:entry.estimateCny,actual:tip.last.actualCny});
  }
  check(state.total.unknownCalls===1+confirmed.length &&
    Math.abs(state.total.unknownCny-legacyReserve-confirmed.reduce((sum,c)=>sum+c.reserve,0))<1e-9,
    'UNBOUND_LEGACY_EXPOSURE');
  return confirmed.sort((a,b)=>a.id.localeCompare(b.id));
}

// Ignore only this signed phase's own journal entries and their exact financial effects.
export function openingStructure(state,phase) {
  const {updatedAt,total,providers,reservations,settledAttempts,...fixed}=state;
  const previous=Object.entries(settledAttempts ?? {}).filter(([,entry])=>entry.phase!==phase);
  return digest(JSON.stringify([fixed,previous]));
}
export function verifyLedgerContinuation(state,ticket,phase,cells) {
  check(openingStructure(state,phase)===ticket.openingStructure,'OPENING_STRUCTURE_DRIFT');
  const expected=structuredClone(ticket.openingProviders);
  const total=structuredClone(ticket.openingTotal);
  const seen=new Set();
  const apply=(entry,pending)=>{
    const cell=cells.find(c=>c.id===entry.cellRef);
    check(cell && cell.provider===entry.provider && cell.estimate===entry.estimateCny && !seen.has(cell.id),
      'PHASE_RESERVATION_DRIFT');
    seen.add(cell.id);
    for (const counters of [total,expected[entry.provider]]) {
      counters.calls++;
      if (pending) counters.reservedCny+=entry.estimateCny;
      else {
        counters.spentCny+=entry.costCny ?? entry.estimateCny;
        if (entry.costCny===null) { counters.unknownCalls++; counters.unknownCny+=entry.estimateCny; }
      }
    }
  };
  for (const entry of Object.values(state.settledAttempts ?? {})) if (entry.phase===phase) apply(entry,false);
  for (const entry of Object.values(state.reservations)) {
    check(entry.phase===phase,'UNRELATED_RESERVATION');
    apply(entry,true);
  }
  const same=(a,b)=>b && Object.keys(a).length===Object.keys(b).length &&
    Object.keys(a).every(k=>Number.isFinite(b[k]) && Math.abs(a[k]-b[k])<1e-9);
  check(same(total,state.total) && Object.keys(expected).length===Object.keys(state.providers).length &&
    Object.keys(expected).every(p=>same(expected[p],state.providers[p])),'LEDGER_COUNTER_DRIFT');
  return seen.size;
}

export function economicView(state, decision) {
  const confirmed = decision?.kind === 'CONFIRMED_CHARGED' || decision?.kind === 'CONFIRMED_NOT_CHARGED';
  const booked = state.total.spentCny;
  const unresolved = state.total.unknownCny - (confirmed ? legacyReserve : 0);
  return { historicallyBookedCny: booked, historicalUnknownCny: state.total.unknownCny,
    reconciledBookedCny: booked + (confirmed ? decision.actualCny - legacyReserve : 0),
    unresolvedReservedCny: Math.max(0,unresolved), inFlightCny: state.total.reservedCny,
    legacyActualCny: confirmed ? decision.actualCny : null };
}

export function pairOrder(cells, salt) {
  const rank = text => digest(salt+'|'+text);
  const scenes = [...new Set(cells.map(c => c.scene))].sort((a,b)=>rank(a).localeCompare(rank(b)));
  check(scenes.length === 2 && cells.length === 8 && new Set(cells.map(c=>c.id)).size===8,'G0_SIZE');
  const providers = ['openai','deepseek'].sort((a,b)=>rank(a).localeCompare(rank(b)));
  return [0,1,2,3].flatMap(i => {
    const scene = scenes[(i + Math.floor(i/2)) % 2];
    const provider = providers[i % 2];
    const pair = cells.filter(c=>c.scene===scene && c.provider===provider);
    check(pair.length===2 && new Set(pair.map(c=>c.route)).size===2,'PAIR_MISSING');
    check(pair[0].commonSha === pair[1].commonSha && pair[0].receipt === pair[1].receipt,'PAIR_AUTHORITY_DRIFT');
    return pair.sort((a,b)=>rank(a.id).localeCompare(rank(b.id)));
  });
}

export function stopLevel(evidence, publication) {
  if (evidence?.trace?.problem === 'CREDENTIAL_REFLECTION' || publication === 'EVIDENCE_OR_BINDING_DRIFT') return 'GLOBAL';
  if (publication === 'OUTCOME_UNKNOWN' || evidence?.protocolError === 'SERVICE_TIER_DRIFT' || !evidence || evidence.identity !== 'accepted' || evidence.inputTokens == null || evidence.outputTokens == null ||
    evidence.inputTokens > 8192 || evidence.outputTokens > 2048 || evidence.trace?.problem) return 'PROVIDER';
  return publication === 'PUBLISHED' ? 'NONE' : 'CELL';
}
