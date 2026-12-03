// Exercise the checked-out T1 source with a disposable database and distinct logins.
// The two pending SQL files are installed explicitly in this fixture only.
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { createRequire } from 'node:module';
import { createHash, randomBytes } from 'node:crypto';
import { mkdtempSync, readFileSync, rmSync, existsSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { resolve, join } from 'node:path';
const root=resolve(import.meta.dirname,'../..');
const base=new URL(process.env.TEST_DATABASE_URL || '');
if (!['postgresql:','postgres:'].includes(base.protocol) || !['127.0.0.1','localhost'].includes(base.hostname) ||
    base.pathname!=='/jiuxiao_test' || base.search || base.hash) throw Error('T1_DEDICATED_LOOPBACK_TEST_REQUIRED');
if (process.env.GITHUB_ACTIONS!=='true' && process.env.T1_DEDICATED_LOCAL_CLUSTER!=='true') throw Error('T1_EXPLICIT_SANDBOX_REQUIRED');
const require=createRequire(join(root,'packages/db/package.json'));
const {Pool}=require('pg');
const {drizzle}=require('drizzle-orm/node-postgres');
const {migrate}=require('drizzle-orm/node-postgres/migrator');
const browserAdmission = process.env.T1_ADMISSION_BROWSER === 'true';
const r03Boundary = process.env.T1_ADMISSION_R03_BOUNDARY === 'true';
const r05AdmissionFlag = process.env.T1_ADMISSION_R05_BOUNDARY;
if (r05AdmissionFlag !== undefined && !['false', 'true'].includes(r05AdmissionFlag)) throw Error('T1_R05_ADMISSION_FLAG_INVALID');
const r05Boundary = r05AdmissionFlag === 'true';
if ([browserAdmission, r03Boundary, r05Boundary].filter(Boolean).length > 1) throw Error('T1_ADMISSION_MODES_EXCLUSIVE');
if (r03Boundary && process.env.NODE_ENV === 'production') throw Error('T1_R03_TEST_CONTEXT_REQUIRED');
if (r05Boundary && process.env.NODE_ENV === 'production') throw Error('T1_R05_TEST_CONTEXT_REQUIRED');
const admissionEnabled = browserAdmission || r03Boundary || r05Boundary;
const suffix=randomBytes(8).toString('hex'), name='jiuxiao_test_t1'+suffix;
const tmp=mkdtempSync(join(tmpdir(),'jiuxiao-t1-'));
const admin=new Pool({connectionString:base.href,max:1}), roles=[];
let admission;
let fixture,created=false,primary;
const cleanup=[];
const env={...process.env};
const roleNames=['runtime','worker','operator','erasure','schema_owner','lock_owner'].map(s=>'jiuxiao_narrative_'+s);
const run=(cmd,args,cwd)=>execFileSync(cmd,args,{cwd,env,stdio:'inherit',timeout:180000,windowsHide:true});
async function createLogin(name, url) {
  const secret = randomBytes(24).toString('hex');
  await admin.query("CREATE ROLE " + name + " LOGIN NOSUPERUSER NOBYPASSRLS NOCREATEROLE NOCREATEDB PASSWORD '" + secret + "'");
  roles.push(name);
  const login = new URL(url);
  login.username = name;
  login.password = secret;
  return login.href;
}
async function grantGameAccess(role, legacy) {
  // Fixture-only grants for the ordinary auth and game paths. Publication rights
  // come from 0028; the runtime never owns the schema or issues writer proof.
  await fixture.query(
    'GRANT SELECT ON auth_accounts,auth_sessions,game_saves,cloud_archive_trash,turn_requests,turn_events,'
    + 'npc_memory_journals,npc_authorized_observation_outbox,npc_memory_observation_supersessions,story_narratives TO ' + role + ';'
    + 'GRANT SELECT,INSERT,UPDATE ON account_rate_limits TO ' + role + ';'
    + 'GRANT UPDATE(last_seen_at) ON auth_accounts TO ' + role + ';'
    + 'GRANT INSERT ON game_saves,turn_requests,turn_events,npc_memory_journals,npc_authorized_observation_outbox TO ' + role + ';'
    + 'GRANT UPDATE(revision,schema_version,canon_version,canon_artifact_hash,rule_version,memory_policy_version,memory_mode,'
    + 'memory_policy,branch_id,parent_branch_id,fork_revision,created_policy_version,source_migration_id,snapshot,updated_at) ON game_saves TO ' + role + ';'
    + 'GRANT UPDATE(narrative_status,narrative_attempt_id,narrative_updated_at) ON turn_requests TO ' + role + ';'
    + 'GRANT UPDATE(schema_version,revision,payload,updated_at) ON npc_memory_journals TO ' + role + ';'
    + 'GRANT EXECUTE ON FUNCTION public.verify_turn_event_chain_incremental(text,integer) TO ' + role + ';'
    + 'GRANT SELECT,INSERT,UPDATE(verified_sequence,verified_hash,incremental_checks,full_audit_at,updated_at) ON turn_event_chain_checkpoints TO ' + role + ';'
    + (legacy ? 'GRANT INSERT ON auth_accounts,auth_sessions,story_narratives TO ' + role + ';GRANT DELETE ON auth_sessions TO ' + role + ';' : ''));
}

try {
  assert.equal((await admin.query('SELECT current_database() db')).rows[0].db,'jiuxiao_test');
  await admin.query('CREATE DATABASE '+name);created=true;
  const url=new URL(base);url.pathname='/'+name;
  fixture=new Pool({connectionString:url.href,max:1});
  await migrate(drizzle(fixture),{migrationsFolder:join(root,'packages/db/drizzle')});
  const installation = { automaticMigrations: (await fixture.query(
    'SELECT count(*)::int AS n FROM drizzle.__drizzle_migrations')).rows[0].n,
    pending: ['0027_narrative_publication.sql', '0028_narrative_ownership.sql'].map(name => ({
      name, sha256: createHash('sha256').update(readFileSync(join(root, 'packages/db/pending', name))).digest('hex'),
    })), explicit: true, database: 'disposable fixture' };
  for (const role of roleNames) {
    if (!(await admin.query('SELECT 1 FROM pg_roles WHERE rolname=$1',[role])).rowCount) {
      await admin.query('CREATE ROLE '+role+' NOLOGIN');roles.push(role);
    }
  }
  const retired='t1_retired_'+suffix;
  if (admissionEnabled) {
    const { openAdmissionCheck } = await import('../../tests/e2e/t1-admission.mjs');
    const legacyUrl = await createLogin(retired, url);
    await grantGameAccess(retired, true);
    admission = await openAdmissionCheck(root, tmp, fixture,
      resolve(process.env.T1_ADMISSION_EVIDENCE_DIR ?? join(root, 'test-results/t1-admission')),
      resolve(process.env.T1_ADMISSION_LEGACY_ROOT ?? root),
      r05Boundary ? 'r05-boundary' : r03Boundary ? 'r03-boundary' : 'historical-preview-browser');
    await admission.beforeInstall(legacyUrl);
    await admin.query('ALTER ROLE ' + retired + ' NOLOGIN');
    await fixture.query('DROP OWNED BY ' + retired);
    assert.equal((await admin.query('SELECT count(*)::int AS n FROM pg_stat_activity WHERE usename=$1', [retired])).rows[0].n, 0);
  } else {
    await admin.query('CREATE ROLE ' + retired + ' NOLOGIN');
    roles.push(retired);
  }
  const cli=await fixture.connect();
  try{
    await cli.query('BEGIN');
    await cli.query("SELECT set_config('jiuxiao.retired_writer_roles',$1,true)",[retired]);
    await cli.query(readFileSync(join(root,'packages/db/pending/0027_narrative_publication.sql'),'utf8'));
    const next=readFileSync(join(root,'packages/db/pending/0028_narrative_ownership.sql'),'utf8');
    await cli.query('SAVEPOINT old_writer_probe');
    await cli.query('GRANT UPDATE(revision) ON public.game_saves TO '+retired);
    await assert.rejects(cli.query(next),/NARRATIVE_OLD_ROLE_STILL_PRIVILEGED/);
    await cli.query('ROLLBACK TO SAVEPOINT old_writer_probe');
    // Seed a legitimate pre-V2 pending job using the 0027 constraints. Never
    // install the managed-write triggers ahead of outstanding legacy work.
    await cli.query('SAVEPOINT old_task_probe');
    await cli.query(`INSERT INTO auth_accounts(id,email) VALUES('t1-old','old@example.invalid');
      INSERT INTO game_saves(id,owner_id,revision,schema_version,canon_version,rule_version,memory_policy_version,snapshot)
        VALUES('t1-old-save','t1-old',1,1,'fixture','fixture','fixture','{}');
      INSERT INTO turn_requests(save_id,idempotency_key,expected_revision,result)
        VALUES('t1-old-save','00000000-0000-4000-8000-000000000001',0,
          '{"saveId":"t1-old-save","idempotencyKey":"00000000-0000-4000-8000-000000000001","resultingRevision":1,"decision":{"status":"accepted"}}');
      WITH seed AS(SELECT result,jsonb_build_object('format','authority-context-v1','policySurface','p5-narrative',
        'receipt',result,'hints','{}'::jsonb,'rendererVersion','t1-old') ctx FROM turn_requests WHERE save_id='t1-old-save')
      INSERT INTO narrative_context_snapshots(id,save_id,request_key,owner_id,branch_id,receipt_sha,context,context_sha)
        SELECT '00000000-0000-4000-8000-000000000002','t1-old-save','00000000-0000-4000-8000-000000000001','t1-old','root',
        encode(sha256(convert_to(result::text,'UTF8')),'hex'),ctx,encode(sha256(convert_to(ctx::text,'UTF8')),'hex') FROM seed;
      INSERT INTO narrative_generation_requests(id,context_id,save_id,request_key,generation_key,publication_key)
        VALUES(gen_random_uuid(),'00000000-0000-4000-8000-000000000002','t1-old-save','00000000-0000-4000-8000-000000000001','initial-v1','initial-v1')`);
    await assert.rejects(cli.query(next),/NARRATIVE_0022_UNFINISHED_GENERATIONS/);
    await cli.query('ROLLBACK TO SAVEPOINT old_task_probe');
    assert.equal((await cli.query("SELECT to_regclass('public.narrative_writer_fence') AS relation")).rows[0].relation,null);
    await cli.query(next);
    await cli.query('COMMIT');
  }catch(error){await cli.query('ROLLBACK');throw error;}finally{cli.release();}
  env.T1_ADMIN_URL=url.href;env.T1_TEST_RETIRED=retired;
  for (const kind of ['operator','runtime','worker','erasure']){
    const role = 't1_' + kind + '_' + suffix;
    env['T1_' + kind.toUpperCase() + '_URL'] = await createLogin(role, url);
    await admin.query('GRANT jiuxiao_narrative_' + kind + ' TO ' + role);
    if (admissionEnabled && kind === 'runtime') await grantGameAccess(role, false);
  }
  if (admissionEnabled) {
    const operator = new Pool({ connectionString: env.T1_OPERATOR_URL, max: 1 });
    const renderer = 'isolated-p1-renderer-v2';
    try {
      await operator.query("INSERT INTO public.narrative_writer_fence(singleton,protocol_version,phase,fleet_manifest_sha,"
        + "renderer_version,old_writer_drained,old_role_revoked,valid_until,retired_roles,drain_evidence_sha) "
        + "VALUES(true,2,'managed',repeat('a',64),$1,true,true,now()+interval '1 hour',ARRAY[$2]::text[],repeat('b',64))",
        [renderer, retired]);
    } finally { await operator.end(); }
    await admission.afterInstall(env, renderer, installation);
  } else {
    const build = join(root, 'apps/api/dist/index.js');
    if (!existsSync(build)) throw Error('T1_CANDIDATE_BUILD_REQUIRED');
    run(process.execPath,[join(root,'node_modules/vitest/vitest.mjs'),'run',
      'src/services/narrative-publication.integration.test.ts','--maxWorkers=1'],join(root,'apps/api'));
  }
} catch(error){primary=error;}
finally {
  for(const op of [
    async()=>{await admission?.close();},
    async()=>{if(fixture) await fixture.end();},
    async()=>{if(created) await admin.query('DROP DATABASE '+name);},
    ...roles.reverse().map(role=>async()=>{await admin.query('DROP ROLE '+role);}),
    async()=>admin.end(),
    async()=>rmSync(tmp,{recursive:true,force:true})
  ]) {try{await op();}catch(error){cleanup.push(error);}}
}
if(primary || cleanup.length) throw new AggregateError([...(primary?[primary]:[]),...cleanup],'T1 isolated verification or cleanup failed');
