import assert from 'node:assert/strict';
import {readFile,writeFile,mkdir,copyFile} from 'node:fs/promises';
import {join} from 'node:path';
import {spawnSync} from 'node:child_process';
import {backfill} from '../../scripts/dev/card-checkpoint-backfill.mjs';

export async function checkMigrationMatrix({root,dir,first,connection,password,ok}){
  const sql=join(root,'packages/db/drizzle'),out=join(dir,'matrix');
  await mkdir(join(out,'meta'),{recursive:true});
  const journal=JSON.parse(await readFile(join(sql,'meta/_journal.json'),'utf8'));
  const checkpoint={idx:30,version:'7',when:1795305600000,tag:'0030_turn_event_chain_checkpoint',breakpoints:true};
  const all=[...journal.entries,checkpoint].sort((a,b)=>a.idx-b.idx);
  const source=join(root,'tests/integration/fixtures',checkpoint.tag+'.sql');
  for(const entry of all)await copyFile(entry.idx===30?source:join(sql,entry.tag+'.sql'),join(out,entry.tag+'.sql'));
  const config=join(dir,'matrix.config.cjs');
  await writeFile(config,'module.exports={dialect:"postgresql",out:'+JSON.stringify(out)+',dbCredentials:{url:process.env.DATABASE_URL}}');
  async function migrate(url,entries){
    await writeFile(join(out,'meta/_journal.json'),JSON.stringify({...journal,entries}));
    const run=spawnSync(process.execPath,[join(root,'packages/db/node_modules/drizzle-kit/bin.cjs'),'migrate','--config',config],{cwd:join(root,'packages/db'),env:{...process.env,DATABASE_URL:url},timeout:120000,encoding:'utf8',windowsHide:true});
    if(run.status!==0)throw Error('Drizzle migration failed: '+(run.stdout+run.stderr).replaceAll(password,'[redacted]'));
  }
  for(const prior of [29,30,31]){
    const name='jiuxiao_test_matrix_'+prior;
    await first.admin.query('CREATE DATABASE '+name);
    const url='postgresql://fixture_installer:'+password+'@127.0.0.1:'+first.db.port+'/'+name;
    const p=connection(first.db,name);
    await migrate(url,all.filter(e=>e.idx<=prior && !(prior===31&&e.idx===30)));
    await migrate(url,all);
    const check=async()=>Boolean((await p.query("SELECT to_regclass('public.turn_event_chain_checkpoints') AS tab")).rows[0].tab);
    assert.equal(await check(),prior!==31);
    if(prior===31){
      assert.equal(await backfill(url,source),'APPLIED_EXACT_0030');
      assert.equal(await backfill(url,source),'ALREADY_APPLIED');
      await migrate(url,all);
    }
    assert.ok(await check());
    assert.equal((await p.query('SELECT count(*)::int AS n FROM drizzle.__drizzle_migrations WHERE created_at IN (1795305600000,1795392000000,1795478400000)')).rows[0].n,3);
    await p.query('SELECT previous_id,fork_source FROM card_import.sessions LIMIT 0');
    ok('drizzle-kit matrix starting at '+prior+(prior===31?' detects skipped 0030, exact transactional backfill and repeat':' installs integrated schema'));
  }
}
