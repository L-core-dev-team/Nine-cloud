import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { createRequire } from 'node:module';
import { randomUUID } from 'node:crypto';
import { mkdirSync, readFileSync, writeFileSync, copyFileSync } from 'node:fs';
import { resolve } from 'node:path';

const root = resolve(import.meta.dirname, '../..');
execFileSync(process.execPath, [resolve(root, 'scripts/assert-test-database.mjs')], { stdio: 'inherit' });
const base = new URL(process.env.TEST_DATABASE_URL);
assert.ok(['localhost', '127.0.0.1', '[::1]'].includes(base.hostname), 'Upgrade simulation requires loopback PostgreSQL');
const require = createRequire(resolve(root, 'packages/db/package.json'));
const { Pool } = require('pg');
const { drizzle } = require('drizzle-orm/node-postgres');
const { migrate } = require('drizzle-orm/node-postgres/migrator');
const migrations = resolve(root, 'packages/db/drizzle');
const journal = JSON.parse(readFileSync(resolve(migrations, 'meta/_journal.json'), 'utf8'));
const runId = randomUUID();
const output = resolve(root, 'test-results/migration-upgrade', runId);
const admin = new Pool({ connectionString: base.toString(), max: 1 });
const created = new Set();
const evidence = [];

function historicalFolder(lastIndex) {
  const folder = resolve(output, `through-${lastIndex}`);
  mkdirSync(resolve(folder, 'meta'), { recursive: true });
  const entries = journal.entries.filter(entry => entry.idx <= lastIndex);
  writeFileSync(resolve(folder, 'meta/_journal.json'), JSON.stringify({ ...journal, entries }));
  for (const entry of entries) copyFileSync(resolve(migrations, entry.tag + '.sql'), resolve(folder, entry.tag + '.sql'));
  return folder;
}
async function hasRecallSchema(pool) {
  return (await pool.query("SELECT EXISTS(SELECT 1 FROM pg_attribute WHERE attrelid='public.npc_authorized_observation_outbox'::regclass AND attname='memory_class' AND NOT attisdropped) AS column_present, to_regclass('public.npc_memory_observation_supersessions') IS NOT NULL AS table_present")).rows[0];
}

try {
  for (const kind of ['upgrade', 'fresh']) {
    const name = `jiuxiao_test_security${kind}-${runId}`;
    assert.match(name, /^jiuxiao_test_security(?:upgrade|fresh)-[a-f0-9-]{36}$/);
    await admin.query(`CREATE DATABASE "${name}"`); created.add(name);
    const url = new URL(base); url.pathname = '/' + name;
    const pool = new Pool({ connectionString: url.toString(), max: 1 });
    try {
      if (kind === 'upgrade') {
        await migrate(drizzle(pool), { migrationsFolder: historicalFolder(19) });
        assert.deepEqual(await hasRecallSchema(pool), { column_present: false, table_present: false });
        await pool.query("INSERT INTO auth_accounts(id,email) VALUES('upgrade-preserve','migration@example.invalid')");
        const before = (await pool.query("SELECT to_jsonb(a) AS row FROM auth_accounts a WHERE id='upgrade-preserve'")).rows[0].row;
        // The frozen historical journal reproduces the non-monotonic timestamp bug.
        await migrate(drizzle(pool), { migrationsFolder: historicalFolder(20) });
        const historical = await hasRecallSchema(pool);
        assert.deepEqual(historical, { column_present: false, table_present: false }, 'Historical 0020 must reproduce its skipped upgrade');
        await migrate(drizzle(pool), { migrationsFolder: historicalFolder(26) });
        await pool.query("INSERT INTO game_saves(id,owner_id,revision,schema_version,canon_version,rule_version,memory_policy_version,snapshot) VALUES('old-save','upgrade-preserve',0,1,'c','r','m',$1::jsonb)",[JSON.stringify({playerId:'p',locationId:'old',elapsedMinutes:0,facts:{}})]);
        const oldRow=(await pool.query("SELECT to_jsonb(s) AS row FROM game_saves s WHERE id='old-save'")).rows[0].row;
        assert.ok(!Object.hasOwn(oldRow,'character_profile'));
        await migrate(drizzle(pool), { migrationsFolder: migrations });
        assert.deepEqual((await pool.query("SELECT to_jsonb(s) AS row FROM game_saves s WHERE id='old-save'")).rows[0].row,{...oldRow,character_profile:null});
        assert.deepEqual((await pool.query("SELECT to_jsonb(a) AS row FROM auth_accounts a WHERE id='upgrade-preserve'")).rows[0].row, before, 'Upgrade must preserve the existing account');
        evidence.push({ kind, historicalRecallSchemaMissing: true, existingAccountPreserved: true });
      } else {
        await migrate(drizzle(pool), { migrationsFolder: migrations });
        evidence.push({ kind });
      }
      assert.deepEqual(await hasRecallSchema(pool), { column_present: true, table_present: true }, 'Current migrations must install the recall schema');
      const column=(await pool.query("SELECT data_type,is_nullable,column_default FROM information_schema.columns WHERE table_schema='public' AND table_name='game_saves' AND column_name='character_profile'")).rows;
      assert.deepEqual(column,[{data_type:'jsonb',is_nullable:'YES',column_default:null}]);
      // A disposable event-trigger fixture proves PUBLIC revocation leaves its
      // owner and installed DDL trigger usable; no production table is touched.
      await pool.query("CREATE FUNCTION public.rls_auto_enable() RETURNS event_trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog AS 'BEGIN RETURN; END'; CREATE EVENT TRIGGER security_fixture_ddl ON ddl_command_end EXECUTE FUNCTION public.rls_auto_enable()");
      const publicExecute = async () => (await pool.query("SELECT EXISTS(SELECT 1 FROM pg_proc p, LATERAL aclexplode(coalesce(p.proacl,acldefault('f',p.proowner))) a WHERE p.oid='public.rls_auto_enable()'::regprocedure AND a.grantee=0 AND a.privilege_type='EXECUTE') AS allowed")).rows[0].allowed;
      assert.equal(await publicExecute(), true);
      await pool.query(readFileSync(resolve(migrations, '0022_function_scope_hardening.sql'), 'utf8'));
      assert.equal(await publicExecute(), false);
      await pool.query('CREATE TABLE public.security_fixture_trigger_probe(id integer); DROP TABLE public.security_fixture_trigger_probe');
      assert.equal((await pool.query("SELECT evtenabled FROM pg_event_trigger WHERE evtname='security_fixture_ddl'")).rows[0].evtenabled, 'O');
      const beforeCount = (await pool.query('SELECT count(*)::int AS count FROM drizzle.__drizzle_migrations')).rows[0].count;
      await migrate(drizzle(pool), { migrationsFolder: migrations });
      assert.equal((await pool.query('SELECT count(*)::int AS count FROM drizzle.__drizzle_migrations')).rows[0].count, beforeCount, 'Repeated migration must not apply 0020 twice');
      const functions = await pool.query("SELECT proname,proconfig FROM pg_proc p JOIN pg_namespace n ON n.oid=p.pronamespace WHERE n.nspname='public' AND proname IN ('append_turn_event_hash','verify_turn_event_chain','validate_npc_memory_observation_supersession') ORDER BY proname");
      assert.equal(functions.rows.length, 3);
      for (const fn of functions.rows) assert.ok(fn.proconfig?.includes('search_path=pg_catalog, public, pg_temp'), fn.proname);
      const incremental = (await pool.query("SELECT p.proconfig, EXISTS(SELECT 1 FROM LATERAL aclexplode(coalesce(p.proacl,acldefault('f',p.proowner))) a WHERE a.grantee=0 AND a.privilege_type='EXECUTE') AS public_execute FROM pg_proc p WHERE p.oid='public.verify_turn_event_chain_incremental(text,integer)'::regprocedure")).rows[0];
      assert.ok(incremental?.proconfig?.includes('search_path=pg_catalog, public, pg_temp'), 'verify_turn_event_chain_incremental search_path');
      assert.equal(incremental.public_execute, false, 'verify_turn_event_chain_incremental must not be executable by PUBLIC');
      if (kind === 'fresh' && journal.entries.at(-1).tag.startsWith('0030_')) {
        const rollback = readFileSync(resolve(root, 'docs/execution/JX-VISION-02/migrations/rollback-0030.sql'), 'utf8');
        const client = await pool.connect();
        try {
          await client.query("INSERT INTO drizzle.__drizzle_migrations(hash,created_at) VALUES ('later-test-row',1795305600001)");
          await assert.rejects(client.query(rollback), /Expected reviewed migration 0030/);
          await client.query('ROLLBACK');
          assert.equal((await client.query("DELETE FROM drizzle.__drizzle_migrations WHERE hash='later-test-row'")).rowCount, 1);
          await client.query(rollback);
          assert.equal((await client.query("SELECT to_regclass('public.turn_event_chain_checkpoints') AS name")).rows[0].name, null);
        } finally { client.release(); }
        await migrate(drizzle(pool), { migrationsFolder: migrations });
        assert.equal((await pool.query('SELECT count(*)::int AS n FROM drizzle.__drizzle_migrations')).rows[0].n, beforeCount);
        assert.ok((await pool.query("SELECT to_regclass('public.turn_event_chain_checkpoints') AS name")).rows[0].name);
      }
    } finally { await pool.end(); }
  }
  mkdirSync(resolve(root, 'test-results'), { recursive: true });
  writeFileSync(resolve(root, 'test-results/security-migration-upgrade.json'), JSON.stringify({ productionAcceptance: false, evidence, repeatedMigrationIdempotent: true, recallSchemaPresent: true, fixedFunctionPaths: true, publicExecuteRevoked: true, installedEventTriggerPreserved: true }, null, 2));
  console.log('Fresh and existing-0019 PostgreSQL migrations passed; skipped-0020 reproduced, repaired, and repeated without data loss.');
} finally {
  for (const name of created) {
    assert.match(name, /^jiuxiao_test_security(?:upgrade|fresh)-[a-f0-9-]{36}$/);
    await admin.query(`DROP DATABASE "${name}"`);
  }
  await admin.end();
}
