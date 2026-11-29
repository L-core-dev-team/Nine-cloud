#!/usr/bin/env node
// Restarts the real review API against one disposable migrated PostgreSQL database.
const assert = require('node:assert/strict');
const { spawn, execFileSync } = require('node:child_process');
const { createHash, randomBytes, randomUUID } = require('node:crypto');
const { createRequire } = require('node:module');
const { once } = require('node:events');
const net = require('node:net');
const { readFile } = require('node:fs/promises');
const { join, resolve } = require('node:path');
const { chromium } = require('playwright');
const { setTimeout: delay } = require('node:timers/promises');

const root = resolve(__dirname, '../..');
const file = join(root, 'apps/api/dist/index.js');
const plugin = join(root, 'apps/api/dist/services/p1-prologue-plugin.js');
const { Pool } = createRequire(join(root, 'apps/api/package.json'))('pg');
const legacyRule = 'prologue-v1-candidate-20261005';
const nextRule = 'prologue-v1.1';

const syntheticEnvironment = Object.fromEntries(Object.entries(process.env).filter(([key]) =>
  /^(PATH|SYSTEMROOT|WINDIR|COMSPEC|TEMP|TMP|TMPDIR)$/i.test(key)));

async function apiPort() {
  const server = net.createServer().listen(0, '127.0.0.1');
  await once(server, 'listening');
  const { port } = server.address();
  server.close();
  await once(server, 'close');
  return port;
}

async function ready(origin, child, output) {
  for (let i = 0; i < 100; i += 1) {
    if (child.exitCode !== null || child.signalCode !== null) break;
    const response = await fetch(origin + '/ready', { signal: AbortSignal.timeout(500) }).catch(() => null);
    if (response?.ok) return;
    await delay(100);
  }
  throw new Error('Candidate API failed readiness: ' + output());
}

async function stop(child) {
  if (!child || child.exitCode !== null || child.signalCode !== null) return;
  const timer = new AbortController();
  const exited = once(child, 'exit');
  child.kill();
  try {
    if (await Promise.race([exited.then(() => true), delay(5_000, false, { signal: timer.signal })])) return;
    child.kill('SIGKILL');
    await exited;
  } finally {
    timer.abort();
  }
}

async function removeFixture(pool, owner) {
  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    await client.query("SELECT set_config('jiuxiao.account_erasure_operation', 'test-cleanup', true)");
    const ids = (await client.query('SELECT id FROM game_saves WHERE owner_id=$1', [owner])).rows.map(row => row.id);
    for (const table of ['npc_authorized_observation_outbox', 'npc_memory_journals', 'turn_events', 'turn_requests']) {
      await client.query('DELETE FROM ' + table + ' WHERE save_id=ANY($1::text[])', [ids]);
    }
    await client.query('DELETE FROM game_saves WHERE owner_id=$1 AND id=ANY($2::text[])', [owner, ids]);
    await client.query('DELETE FROM auth_sessions WHERE owner_id=$1', [owner]);
    await client.query('DELETE FROM auth_accounts WHERE id=$1', [owner]);
    await client.query('DELETE FROM account_rate_limits WHERE key=$1', [createHash('sha256').update('turn\0' + owner).digest('hex')]);
    await client.query('COMMIT');
  } catch (error) {
    await client.query('ROLLBACK');
    throw error;
  } finally {
    client.release();
  }
}

async function main() {
  execFileSync(process.execPath, [join(root, 'scripts/assert-test-database.mjs')], { windowsHide: true, stdio: 'inherit' });
  const databaseUrl = process.env.TEST_DATABASE_URL;
  const pool = new Pool({ connectionString: databaseUrl, max: 2, connectionTimeoutMillis: 3_000 });
  const port = await apiPort();
  const origin = 'http://127.0.0.1:' + port;
  const owner = 'v11-compat-e2e-' + randomUUID();
  const token = randomBytes(32).toString('base64url');
  const secret = randomBytes(32).toString('hex');
  const headers = { 'content-type': 'application/json', cookie: 'jx_session=' + token, origin };
  let child, web, browser;
  let seeded = false;

  async function boot(v11) {
    let logs = '';
    child = spawn(process.execPath, [file], {
      cwd: root, windowsHide: true,
      stdio: ['ignore', 'ignore', 'pipe'],
      env: {
        ...syntheticEnvironment,
        NODE_ENV: 'test', API_HOST: '127.0.0.1', API_PORT: String(port),
        AUTH_ENABLED: 'true', AUTH_PUBLIC_ORIGIN: origin, AUTH_SECRET: secret,
        AUTH_MAIL_FROM: 'v11-compat@example.invalid', AUTH_MAILER: 'smtp', SMTP_URL: 'smtp://127.0.0.1:1',
        DATABASE_URL: databaseUrl, TURN_RULES_MODULE: plugin,
        JIUXIAO_PROLOGUE_V11_REVIEW: String(v11),
      },
    });
    child.stderr.on('data', chunk => { logs = (logs + chunk.toString()).slice(-8000); });
    await ready(origin, child, () => logs);
  }

  async function request(path, expected, body) {
    const response = await fetch(origin + path, {
      headers, signal: AbortSignal.timeout(10_000),
      ...(body ? { method: 'POST', body: JSON.stringify(body) } : {}),
    });
    const text = await response.text();
    assert.equal(response.status, expected, text);
    return JSON.parse(text);
  }

  async function create(key, status = 201) {
    return request('/api/games', status, { idempotencyKey: key, choices: { memoryMode: 'continue' } });
  }

  function intent(save, kind, payload) {
    return { saveId: save.saveId, actorId: save.state.playerId, expectedRevision: save.revision,
      idempotencyKey: randomUUID(), branchId: 'root', kind, payload };
  }

  async function turn(action, duplicate = false) {
    const result = await request('/api/turns', 200, { intent: action, requestNarrative: false });
    assert.equal(result.status, 'accepted');
    assert.equal(result.duplicate, duplicate);
    return result.receipt;
  }

  async function stored(save) {
    const result = await pool.query(
      'SELECT rule_version, canon_version, canon_artifact_hash, memory_policy_version, snapshot, revision FROM game_saves WHERE id=$1 AND owner_id=$2',
      [save.saveId, owner]);
    assert.equal(result.rowCount, 1);
    return result.rows[0];
  }

  try {
    await pool.query('INSERT INTO auth_accounts(id,email) VALUES($1,$2)', [owner, owner + '@example.invalid']);
    seeded = true;
    await pool.query("INSERT INTO auth_sessions(token_hash,owner_id,expires_at) VALUES($1,$2,now()+interval '1 hour')",
      [createHash('sha256').update(token).digest('hex'), owner]);

    await boot(false);
    const oldKey = 'v11-old-' + randomUUID();
    const { save: old } = await create(oldKey);
    assert.equal(old.ruleVersion, legacyRule);
    const oldAction = intent(old, 'move', { destinationId: 'loc_wangqitai' });
    const oldReceipt = await turn(oldAction);
    assert.equal(oldReceipt.rulesVersion, legacyRule);
    const oldStored = await stored(old);
    assert.equal(oldStored.revision, 1);

    await stop(child);
    await boot(true);
    assert.deepEqual(await stored(old), oldStored, 'Changing the default runtime must not rewrite historical saves');
    const replayCreate = await create(oldKey, 200);
    assert.equal(replayCreate.duplicate, true);
    assert.equal(replayCreate.save.saveId, old.saveId);
    assert.equal(replayCreate.save.ruleVersion, legacyRule);
    assert.deepEqual(await turn(oldAction, true), oldReceipt);
    assert.deepEqual(await stored(old), oldStored, 'Old receipt retry must not advance historical state');

    const oldRead = await request('/api/games/' + old.saveId, 200);
    await request('/api/games/' + old.saveId + '/canon', 404);
    const oldFollowUp = intent(oldRead.save, 'observe', { targetId: 'obstacle_rockslide', method: 'scan' });
    assert.equal((await turn(oldFollowUp)).rulesVersion, legacyRule);
    const oldView = await request('/api/games/' + old.saveId + '/view', 200);
    assert.deepEqual(oldView.knownFacts, [{ id: 'clue_rockslide', label: '望气台 · 环视' }]);
    const oldAfter = await stored(old);
    for (const key of ['rule_version', 'canon_version', 'canon_artifact_hash', 'memory_policy_version']) {
      assert.equal(oldAfter[key], oldStored[key]);
    }
    assert.equal(oldAfter.revision, 2);

    const { save: fresh } = await create('v11-new-' + randomUUID());
    assert.notEqual(fresh.saveId, old.saveId);
    assert.equal(fresh.ruleVersion, nextRule);
    assert.notEqual(fresh.canonVersion, old.canonVersion);
    const rawCanon = await readFile(join(root, 'packages/content/src/canon-runtime-v1.1-candidate.json'));
    assert.equal(fresh.canonArtifactHash, 'sha256:' + createHash('sha256').update(rawCanon).digest('hex'));
    const canon = await request('/api/games/' + fresh.saveId + '/canon', 200);
    assert.equal(canon.activeVersion, '1.1-candidate');
    assert.equal(canon.artifactHash, fresh.canonArtifactHash);
    assert.deepEqual(canon.entries, JSON.parse(rawCanon.toString('utf8')).entries);
    const unseen = await request('/api/games/' + fresh.saveId + '/view', 200);
    assert.deepEqual(unseen.knownFacts, []);

    const freshAction = intent(fresh, 'observe', { targetId: 'obj_ferry', method: 'scan' });
    const freshReceipt = await turn(freshAction);
    assert.equal(freshReceipt.rulesVersion, nextRule);
    const seen = await request('/api/games/' + fresh.saveId + '/view', 200);
    assert.deepEqual(seen.knownFacts, [{ id: 'clue_ferry_stuck', label: '渡槽淤浅' }]);
    assert(seen.sceneSpec.anchors.some(anchor => anchor.factId === 'clue_ferry_stuck'));

    const freshStored = await stored(fresh);
    assert.deepEqual(await turn(freshAction, true), freshReceipt);
    assert.deepEqual(await stored(fresh), freshStored);
    assert.equal(freshStored.revision, 1);

    const counts = await pool.query(
      'SELECT save_id, count(*)::int AS requests FROM turn_requests WHERE save_id=ANY($1::text[]) GROUP BY save_id',
      [[old.saveId, fresh.saveId]]);
    assert.deepEqual(new Map(counts.rows.map(row => [row.save_id, row.requests])), new Map([[old.saveId, 2], [fresh.saveId, 1]]));
    const webPort = await apiPort();
    const webOrigin = 'http://127.0.0.1:' + webPort;
    const webRoot = join(root, 'apps/web');
    let webLogs = '';
    web = spawn(process.execPath, [join(webRoot, 'node_modules/vite/bin/vite.js'),
      'preview', '--host', '127.0.0.1', '--port', String(webPort), '--strictPort'], {
      cwd: webRoot, windowsHide: true, stdio: ['ignore', 'ignore', 'pipe'],
      env: { ...syntheticEnvironment, JIUXIAO_API_TARGET: origin },
    });
    web.stderr.on('data', chunk => { webLogs = (webLogs + chunk.toString()).slice(-8000); });
    await ready(webOrigin, web, () => webLogs);
    const browserExecutable = process.env.PLAYWRIGHT_BROWSER_EXECUTABLE;
    browser = await chromium.launch(browserExecutable ? { executablePath: browserExecutable } : {});
    const context = await browser.newContext({ viewport: { width: 390, height: 844 } });
    await context.addCookies([{ name: 'jx_session', value: token, url: webOrigin, httpOnly: true }]);
    const page = await context.newPage();
    for (const save of [fresh, old]) {
      await page.goto(webOrigin + '/game/' + save.saveId);
      await page.locator('.story-help summary').click();
      await page.getByRole('button', { name: '阅读世界资料' }).click();
      await page.getByRole('heading', { name: '世界设定', exact: true }).waitFor();
      const candidate = page.getByText('当前存档使用 Canon 1.1 审阅候选。', { exact: true });
      if (save === fresh) await candidate.waitFor();
      else await page.getByText('正文收录已审核设定；画卷另列视觉素材，二者各守其界。', { exact: true }).waitFor();
      await page.locator('.worldbook-entry-title').first().waitFor();
      assert.equal(await candidate.count(), save === fresh ? 1 : 0);
      await page.getByRole('button', { name: '返回当前行旅' }).click();
      await page.waitForURL(webOrigin + '/game/' + save.saveId);
    }
    console.log('Prologue compatibility passed: mixed saved rules, idempotent receipts and the correct Canon reader in Chromium.');
  } finally {
    try {
      await browser?.close();
      await stop(web);
      await stop(child);
      if (seeded) await removeFixture(pool, owner);
    } finally {
      await pool.end();
    }
  }
}

main().catch(error => {
  console.error(error);
  process.exitCode = 1;
});
