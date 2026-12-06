import { readFile, writeFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import { check, fileSha, reconciliationFor, ledgerPath, reconciliationScope } from './hardened-control.mjs';

// This utility has no provider adapter. The signed document can adjudicate one archived call only.
const [mode, path, proofKind, proofFile, amount, callId] = process.argv.slice(2);
if (mode === 'prepare') {
  const actualCny = Number(amount);
  check(['provider-invoice','provider-usage','provider-support'].includes(proofKind) && proofFile && amount &&
    Number.isFinite(actualCny) && actualCny >= 0, 'PROVIDER_EVIDENCE_AND_CNY_REQUIRED');
  const store = reconciliationFor(callId);
  const decision = { scope:reconciliationScope, validFrom:new Date().toISOString(),
    expiresAt:new Date(Date.now()+72*3600_000).toISOString(), openingLedgerSha:await fileSha(ledgerPath),
    adjudication:{binding:await store.bindingForCall(),previous:(await store.decisionTip()).hash,
      kind:actualCny>0?'CONFIRMED_CHARGED':'CONFIRMED_NOT_CHARGED',actualCny,
      proof:{kind:proofKind,path:resolve(proofFile),sha:await fileSha(proofFile)}} };
  await writeFile(path, JSON.stringify(decision,null,2)+'\n',{flag:'wx'});
  console.log(JSON.stringify({decisionSha:await fileSha(path),actualCny}));
} else if (mode === 'apply') {
  const bytes = await readFile(path);
  check(JSON.parse(bytes).scope === reconciliationScope,'RECONCILIATION_ONLY');
  console.log(JSON.stringify({commitment:await reconciliationFor(JSON.parse(bytes).adjudication.binding.callId).applyDecision(bytes,await readFile(process.argv[4]))}));
} else throw Error('PREPARE_OR_APPLY_REQUIRED');
