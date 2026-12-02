/**
 * L4d cross-journal spend-ledger CLI.
 *
 * init      create the external authorisation envelope; refuses to overwrite
 * show      print aggregate spend, reservations and caps
 * record    add a known external charge (for example an admission probe)
 * reconcile convert crashed reservations to unknown spent cost
 */
import { resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  initSpendLedger,
  openSpendLedger,
  readSpendLedgerState,
  reconcileSpendLedgerFile,
  type L4dSpendCaps,
} from '../../src/narrative-engine/experiment/l4d-spend-ledger.js';
import { assertOutsideRepo } from '../../src/narrative-engine/experiment/l4d-packet.js';

const repoRoot = resolve(fileURLToPath(new URL('../../../../', import.meta.url)));
const argv = process.argv.slice(2);
const command = argv[0];
const value = (name: string) => {
  const index = argv.indexOf(`--${name}`);
  return index >= 0 ? argv[index + 1] : undefined;
};
const required = (name: string): string => {
  const found = value(name);
  if (!found) throw new Error(`L4D_ARG_REQUIRED:${name}`);
  return found;
};
const money = (name: string): number => {
  const parsed = Number(required(name));
  if (!Number.isFinite(parsed) || parsed <= 0) throw new Error(`L4D_ARG_MONEY_INVALID:${name}`);
  return parsed;
};

const path = assertOutsideRepo(required('path'), repoRoot);
if (command === 'init') {
  const providers: L4dSpendCaps['providers'] = {};
  const openaiCap = value('openai-cap');
  const googleCap = value('google-cap');
  const deepseekCap = value('deepseek-cap');
  if (openaiCap) providers.openai = { maxCny: money('openai-cap'), unlimited: false };
  if (googleCap) providers.google = { maxCny: money('google-cap'), unlimited: false };
  if (deepseekCap === 'UNLIMITED') providers.deepseek = { maxCny: null, unlimited: true };
  else if (deepseekCap) providers.deepseek = { maxCny: money('deepseek-cap'), unlimited: false };
  if (Object.keys(providers).length !== 3) throw new Error('L4D_SPEND_LEDGER_PROVIDERS_REQUIRED');
  const totalRaw = required('total');
  const caps: L4dSpendCaps = {
    currency: 'CNY',
    totalCny: totalRaw === 'UNLIMITED' ? null : money('total'),
    totalUnlimited: totalRaw === 'UNLIMITED',
    providers,
  };
  const opening: Record<string, number> = {};
  for (const provider of Object.keys(providers)) {
    const raw = value(`${provider}-spent`);
    if (raw === undefined) continue;
    const parsed = Number(raw);
    if (!Number.isFinite(parsed) || parsed < 0) throw new Error(`L4D_SPEND_LEDGER_OPENING_INVALID:${provider}`);
    opening[provider] = parsed;
  }
  const state = await initSpendLedger({ path, caps, openingProviderSpendCny: opening });
  console.log(JSON.stringify({ status: 'SPEND_LEDGER_INITIALISED', path, caps: state.caps, spent: state.total.spentCny }, null, 2));
} else if (command === 'show') {
  const state = await readSpendLedgerState(path);
  console.log(JSON.stringify(state, null, 2));
} else if (command === 'record') {
  const ledger = await openSpendLedger(path);
  const provider = required('provider');
  const cost = Number(required('cost-cny'));
  const calls = value('calls') === undefined ? 1 : Number(value('calls'));
  await ledger.recordExternal({ provider, costCny: cost, calls, note: value('note') });
  const state = await ledger.snapshot();
  console.log(JSON.stringify({ status: 'SPEND_RECORDED', provider, costCny: cost, calls, totalSpentCny: state.total.spentCny }, null, 2));
} else if (command === 'reconcile') {
  const count = await reconcileSpendLedgerFile(path);
  console.log(JSON.stringify({ status: 'SPEND_RESERVATIONS_RECONCILED', count }, null, 2));
} else {
  throw new Error('L4D_SPEND_LEDGER_COMMAND_INVALID');
}
