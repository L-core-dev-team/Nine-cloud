// Run during an exclusive maintenance window on an isolated integration copy.
import { createHash } from 'node:crypto';
import { readFile } from 'node:fs/promises';
import { createRequire } from 'node:module';
import { pathToFileURL } from 'node:url';
const {Pool}=createRequire(new URL('../../packages/db/package.json',import.meta.url))('pg');
const expected='63e7e8e5fa3c3b9180d46cc15669bd162c1deb901544f798040359e6861f4863';
const digest=s=>createHash('sha256').update(s).digest('hex');
export async function backfill(url,source){
  const target=new URL(url);
  if(!['postgres:','postgresql:'].includes(target.protocol)||target.hostname!=='127.0.0.1'||!/^\/jiuxiao_test_[a-z0-9_]+$/.test(target.pathname)||target.search||target.hash)throw Error('ISOLATED_COPY_REQUIRED');
  const sql=await readFile(source,'utf8');
  if(digest(sql.replaceAll('\r\n','\n'))!==expected)throw Error('CHECKPOINT_SOURCE_CHANGED');
  const pool=new Pool({connectionString:url});
  const c=await pool.connect();
  try{
    await c.query('BEGIN');
    await c.query('LOCK TABLE drizzle.__drizzle_migrations IN ACCESS EXCLUSIVE MODE');
    const log=(await c.query('SELECT hash,created_at::text AS stamp FROM drizzle.__drizzle_migrations ORDER BY created_at')).rows;
    const installed=log.filter(r=>r.stamp==='1795305600000');
    const catalog=(await c.query("SELECT to_regclass('public.turn_event_chain_checkpoints') AS tab,to_regprocedure('public.verify_turn_event_chain_incremental(text,integer)') AS fn")).rows[0];
    if(installed.length){
      if(installed.length!==1||![expected,digest(sql.replace(/\r?\n/g,'\r\n'))].includes(installed[0].hash)||!catalog.tab||!catalog.fn)throw Error('CHECKPOINT_HISTORY_DRIFT');
      await c.query('COMMIT');return 'ALREADY_APPLIED';
    }
    const prior=await readFile(new URL('../../packages/db/drizzle/0031_card_session_volumes.sql',import.meta.url),'utf8');
    const volume=log.filter(r=>r.stamp==='1795392000000');
    if(volume.length!==1||![digest(prior.replaceAll('\r\n','\n')),digest(prior.replace(/\r?\n/g,'\r\n'))].includes(volume[0].hash)||catalog.tab||catalog.fn)throw Error('UNRECOGNIZED_SCHEMA_OR_HISTORY');
    await c.query('SET LOCAL search_path TO public,pg_catalog');
    for(const statement of sql.split('--> statement-breakpoint'))await c.query(statement);
    await c.query('INSERT INTO drizzle.__drizzle_migrations(hash,created_at) VALUES($1,$2)',[digest(sql),1795305600000]);
    await c.query('COMMIT');return 'APPLIED_EXACT_0030';
  }catch(e){await c.query('ROLLBACK');throw e;}
  finally{c.release();await pool.end();}
}
if(process.argv[1]&&import.meta.url===pathToFileURL(process.argv[1]).href)
 console.log(await backfill(process.env.DATABASE_URL,new URL('../../packages/db/drizzle/0030_turn_event_chain_checkpoint.sql',import.meta.url)));
