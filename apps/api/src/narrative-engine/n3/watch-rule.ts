import type { PoolClient } from 'pg';
import type { TurnInput } from './brief.js';
import { hashData } from './settlement.js';

// Isolated, non-Canon rule extension. A watchkeeper rings once at the end of a watch.
// The clock advances through accepted P1 actions. A literary response cannot trigger this rule.
export const watchVersion = 'n3h-development-ferry-watch-v1';
export type WatchObservation = { event: 'BELL_SOUNDED'; actor: '值渡记时人'; minute: number; sourceRef: string };

export async function advanceWatch(client: PoolClient, input: TurnInput): Promise<WatchObservation | null> {
  const { after, receipt, before } = input;
  if (!('clockMinute' in receipt) || receipt.decision.status !== 'accepted') return null;
  const branch = after.schemaVersion === 3 ? after.branchId : 'root';
  const minute = receipt.clockMinute;
  const params = [after.saveId,branch,watchVersion,receipt.idempotencyKey,after.revision,minute,hashData(receipt)];
  const start = await client.query(`INSERT INTO n3h_dev_rules.watch_events
    (save_id,branch_id,rule_version,turn_id,revision,minute,receipt_sha,kind,due)
    VALUES($1,$2,$3,$4,$5,$6::int,$7,'WATCH_BEGAN',$6::int+2) ON CONFLICT DO NOTHING RETURNING due`,params);
  if (start.rowCount) return null;
  const end = await client.query(`INSERT INTO n3h_dev_rules.watch_events
    (save_id,branch_id,rule_version,turn_id,revision,minute,receipt_sha,kind,due)
    SELECT $1,$2,$3,$4,$5,$6,$7,'BELL_SOUNDED',due FROM n3h_dev_rules.watch_events
    WHERE save_id=$1 AND branch_id=$2 AND rule_version=$3 AND kind='WATCH_BEGAN' AND due<=$6
    ON CONFLICT DO NOTHING RETURNING receipt_sha`,params);
  if (!end.rowCount || before.state.locationId !== 'loc_luhuadu' || after.state.locationId !== 'loc_luhuadu') return null;
  return { event: 'BELL_SOUNDED', actor: '值渡记时人', minute, sourceRef: hashData([watchVersion, ...params]) };
}
