import type { Pool } from 'pg';
import { isDeepStrictEqual } from 'node:util';
import { TurnReceiptSchema, type TurnReceipt } from '@jiuxiao/contracts';

import { R3_RULE_VERSION } from './r3-world.js';
const erasedText='〔本段存文已由玩家删除〕';
/** Stores only the exact text returned by a host narrator after a committed receipt. */
export class StoryArchive {
 constructor(private readonly pool:Pool, private readonly localR3=false) {}
 async retain(receipt:TurnReceipt, source:'model'|'deterministic', render:()=>Promise<string>|string):Promise<string> {
  if(receipt.decision.status!=='accepted') throw new Error('STORY_REQUIRES_ACCEPTED_RECEIPT');
  const committed=await this.pool.query('SELECT result FROM turn_requests WHERE save_id=$1 AND idempotency_key=$2',[receipt.saveId,receipt.idempotencyKey]);
  if(!committed.rows[0] || !isDeepStrictEqual(TurnReceiptSchema.parse(committed.rows[0].result),receipt))throw new Error('STORY_RECEIPT_MISMATCH');
  const prior=await this.pool.query('SELECT narrative_text FROM story_narratives WHERE save_id=$1 AND idempotency_key=$2',[receipt.saveId,receipt.idempotencyKey]);
  if(prior.rows[0])return prior.rows[0].narrative_text;
  const text=await render();
  if(typeof text!=='string'||!text.trim()||text.length>100000)throw new Error('INVALID_STORY_TEXT');
  await this.pool.query('INSERT INTO story_narratives(save_id,idempotency_key,revision,narrative_text,source) VALUES($1,$2,$3,$4,$5) ON CONFLICT DO NOTHING',[receipt.saveId,receipt.idempotencyKey,receipt.resultingRevision,text,source]);
  const winner=await this.pool.query('SELECT narrative_text FROM story_narratives WHERE save_id=$1 AND idempotency_key=$2',[receipt.saveId,receipt.idempotencyKey]);
  if(!winner.rows[0])throw new Error('STORY_NOT_SAVED');
  return winner.rows[0].narrative_text;
 }
 // An elected local R3 erasure removes prose only. Reserve every committed
 // request key before deleting, so a concurrent retain or a later replay
 // cannot repopulate a forgotten passage. Rules and witnesses keep their IDs.
 async erase(owner:string,id:string,revision:number) {
  if(!this.localR3 || !['development','test'].includes(process.env.NODE_ENV??''))return 'unavailable';
  const db=await this.pool.connect();
  try {
    await db.query('BEGIN');
    const saved=await db.query('SELECT revision,rule_version FROM game_saves WHERE id=$1 AND owner_id=$2 FOR UPDATE',[id,owner]);
    const row=saved.rows[0];
    if(!row || row.rule_version!==R3_RULE_VERSION){await db.query('ROLLBACK');return 'not_found';}
    if(row.revision!==revision){await db.query('ROLLBACK');return 'conflict';}
    const reserve=`INSERT INTO story_narratives(save_id,idempotency_key,revision,narrative_text,source)
      SELECT save_id,idempotency_key,(result->>'resultingRevision')::int,$3,'deterministic' FROM turn_requests
      WHERE save_id=$1 AND result->'decision'->>'status'='accepted' AND (result->>'resultingRevision')::int<=$2
      ON CONFLICT DO NOTHING`;
    await db.query(reserve,[id,revision,erasedText]);
    await db.query('DELETE FROM story_narratives WHERE save_id=$1 AND revision<=$2 AND narrative_text<>$3',[id,revision,erasedText]);
    await db.query(reserve,[id,revision,erasedText]);
    await db.query('COMMIT');return 'erased';
  } catch(error){await db.query('ROLLBACK');throw error;} finally {db.release();}
 }
 async read(ownerId:string,saveId:string,throughRevision:number,before?:number) {
  const boundary=Math.min(throughRevision,before??throughRevision);
  const rows=await this.pool.query(`SELECT r.result,n.narrative_text,n.source FROM turn_requests r
   JOIN game_saves s ON s.id=r.save_id LEFT JOIN story_narratives n ON n.save_id=r.save_id AND n.idempotency_key=r.idempotency_key
   WHERE s.id=$1 AND s.owner_id=$2 AND r.result->'decision'->>'status'='accepted'
    AND (r.result->>'resultingRevision')::int <= $3
    AND NOT EXISTS(SELECT 1 FROM cloud_archive_trash t WHERE t.save_id=s.id)
   ORDER BY r.expected_revision DESC,r.idempotency_key DESC LIMIT 101`,[saveId,ownerId,boundary]);
  const descending: {receipt:TurnReceipt;text:string|null;source:string|null}[]=[];
  let bytes=64; // Envelope/cursor/comma margin below cloudRequest's 1 MB UTF-8 limit.
  for(const row of rows.rows.slice(0,100)) {
    const item={receipt:TurnReceiptSchema.parse(row.result),text:row.narrative_text===erasedText?null:row.narrative_text??null,source:row.narrative_text===erasedText?null:row.source??null};
    const size=Buffer.byteLength(JSON.stringify(item),'utf8')+1;
    if(bytes+size>850_000) {
      if(!descending.length)throw new Error('STORY_ENTRY_TOO_LARGE');
      break;
    }
    descending.push(item);bytes+=size;
  }
  const hasMore=rows.rows.length>descending.length;
  const items=descending.reverse();
  const erased=this.localR3 ? await this.pool.query('SELECT max(n.revision) AS revision FROM story_narratives n JOIN game_saves s ON s.id=n.save_id WHERE s.owner_id=$1 AND s.id=$2 AND n.narrative_text=$3',[ownerId,saveId,erasedText]) : null;
  const through=erased?.rows[0]?.revision;
  // Recheck after the page read in case consent changed between the queries.
  if(typeof through==='number')for(const item of items)if(item.receipt.resultingRevision<=through){item.text=null;item.source=null;}
  return {items,...(typeof through==='number'?{erasedThrough:through}:{}),nextBefore:hasMore?items[0]!.receipt.resultingRevision-1:null};
 }
}
