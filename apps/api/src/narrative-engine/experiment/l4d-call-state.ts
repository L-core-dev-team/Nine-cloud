import { randomUUID } from 'node:crypto';
import { mkdir, open, realpath, rename, rm } from 'node:fs/promises';
import { dirname } from 'node:path';

async function createSyncedJson(path: string, value: object): Promise<void> {
  const file = await open(path, 'wx');
  try {
    await file.writeFile(JSON.stringify(value, null, 2) + '\n', 'utf8');
    await file.sync();
  } finally {
    await file.close();
  }
}

export async function writeL4dCheckpoint(path: string, value: object): Promise<void> {
  await mkdir(dirname(path), { recursive: true });
  const temp = path + '.' + randomUUID() + '.tmp';
  try {
    await createSyncedJson(temp, value);
    await rename(temp, path);
  } finally {
    await rm(temp, { force: true });
  }
}

/** Final holdout is one-shot even if the owner crashes before recording results. */
export async function claimL4dFinalAudit(path: string, claim: object): Promise<void> {
  await mkdir(dirname(path), { recursive: true });
  try {
    await createSyncedJson(path, claim);
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code === 'EEXIST') {
      throw new Error('L4D_FINAL_AUDIT_ALREADY_CLAIMED');
    }
    throw error;
  }
}

/** The shared, already-opened spend ledger fixes the registry location across runs.
 * This marker survives settlement and is never replaced by a report.
 */
export async function claimSharedFinalSet(ledgerPath: string, caseSha: string, receipt: string): Promise<void> {
  if (!/^[0-9a-f]{64}$/.test(caseSha)) throw new Error('L4D_FINAL_AUDIT_BAD_SET_HASH');
  const ledger = await realpath(ledgerPath);
  await claimL4dFinalAudit(ledger + '.final-sets/' + caseSha + '.json', {
    status: 'FINAL_AUDIT_STARTED', caseSetSha256: caseSha, receipt, startedAt: new Date().toISOString(),
  });
}
