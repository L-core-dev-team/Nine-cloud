import assert from 'node:assert/strict';
import { spawn, execFileSync } from 'node:child_process';
import { createHash, randomBytes, randomUUID } from 'node:crypto';
import { once } from 'node:events';
import { createServer, request } from 'node:http';
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { extname, join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { setTimeout as delay } from 'node:timers/promises';
import verify from './confirmed-turn-recovery.cjs';

const host = '127.0.0.1';
const sha = bytes => createHash('sha256').update(bytes).digest('hex');

export async function openAdmissionCheck(root, temp, admin, evidenceDir, legacyRoot = root,
  mode = 'historical-preview-browser') {
  assert.ok(['historical-preview-browser', 'r03-boundary', 'r05-boundary', 'r06-boundary'].includes(mode), 'Unknown T1 admission mode');
  const boundaryRound = { 'r03-boundary': 'R03', 'r05-boundary': 'R05', 'r06-boundary': 'R06' }[mode];
  const engineeringBoundary = boundaryRound !== undefined;
  if (engineeringBoundary) {
    assert.notEqual(process.env.NODE_ENV, 'production', `${boundaryRound} boundary fixture is test-only`);
    assert.equal(legacyRoot, root, `${boundaryRound} boundary controls must exercise this same source tree`);
  }
  mkdirSync(evidenceDir, { recursive: true });
  const dist = join(root, 'apps/web/dist');
  if (!engineeringBoundary) assert.ok(existsSync(join(dist, 'index.html')));
  let child, apiPort;
  const secret = randomBytes(32).toString('hex');
  const server = createServer((req, res) => {
    const path = new URL(req.url, 'http://localhost').pathname;
    if (path.startsWith('/api/')) {
      const proxy = request({ host, port: apiPort, path: req.url, headers: req.headers, method: req.method },
        upstream => { res.writeHead(upstream.statusCode, upstream.headers); upstream.pipe(res); });
      proxy.on('error', () => res.writeHead(502).end());
      req.pipe(proxy);
      return;
    }
    const file = /^\/assets\/[\w.-]+$/.test(path) ? path.slice(1) : path.startsWith('/game/') ? 'index.html' : '';
    if (!file || !existsSync(join(dist, file))) return res.writeHead(404).end();
    const contentType = { '.html': 'text/html; charset=utf-8', '.js': 'application/javascript', '.css': 'text/css', '.woff2': 'font/woff2' }[extname(file)];
    if (contentType) res.setHeader('Content-Type', contentType);
    res.end(readFileSync(join(dist, file)));
  });
  server.listen(0, host);
  await once(server, 'listening');
  const origin = 'http://' + host + ':' + server.address().port;
  const safeEnv = Object.fromEntries(Object.entries(process.env).filter(([key]) =>
    /^(SystemRoot|PATH|PATHEXT|TEMP|TMP|USERPROFILE|LOCALAPPDATA|APPDATA|ComSpec|WINDIR)$/i.test(key)));
  const plugin = join(root, 'apps/api/dist/services/p1-prologue-plugin.js');
  const { playerReceipt } = await import(pathToFileURL(join(root, 'apps/api/dist/services/player-world-view.js')).href);
  const approval = join(temp, 'approval.json');
  let token, legacy;
  const evidence = { ...(engineeringBoundary ? { scope: `${boundaryRound}_T1_ADMISSION_BOUNDARY`, mode } : {}),
    source: {}, negative: [], modelCalls: 0 };
  async function stop() {
    if (!child || child.exitCode !== null || child.signalCode !== null) return;
    const ended = once(child, 'exit');
    child.kill();
    await ended;
  }
  async function start(source, settings) {
    if (engineeringBoundary) assert.ok(settings.NODE_ENV === undefined || settings.NODE_ENV === 'test');
    await stop();
    const reserv = createServer().listen(0, host);
    await once(reserv, 'listening');
    apiPort = reserv.address().port;
    await new Promise(done => reserv.close(done));
    child = spawn(process.execPath, [join(source, 'apps/api/dist/index.js')], {
      cwd: source, env: { ...safeEnv, NODE_ENV: 'test', API_HOST: host, API_PORT: String(apiPort),
        AUTH_ENABLED: 'true', AUTH_MAILER: 'smtp', SMTP_URL: 'smtp://127.0.0.1:1', AUTH_SECRET: secret,
        AUTH_MAIL_FROM: 'fixture@example.invalid', AUTH_PUBLIC_ORIGIN: origin, ...settings },
      stdio: ['ignore', 'pipe', 'pipe'], windowsHide: true,
    });
    let stdout = '', stderr = '';
    child.stdout.on('data', chunk => { stdout += chunk; });
    child.stderr.on('data', chunk => { stderr += chunk; });
    for (let attempt = 0; attempt < 150; attempt++) {
      if (child.exitCode !== null) {
        // Only emit the application's checked diagnostic code from this subprocess.
        const code = stderr.match(/Error: ([A-Z0-9_]+)/)?.[1] ?? 'API_START_FAILED';
        throw Error(code);
      }
      try {
        if ((await fetch('http://' + host + ':' + apiPort + '/ready')).ok) {
          const event = engineeringBoundary ? 'transcendence_engineering_candidate_loaded' : 'preview_rules_loaded';
          return stdout.split(/\r?\n/).filter(line => line.includes('"event":"' + event + '"')).map(line => JSON.parse(line)).at(-1);
        }
      } catch { /* wait for listening */ }
      await delay(80);
    }
    throw Error('API_READY_TIMEOUT');
  }
  async function api(path, method = 'GET', data) {
    const res = await fetch(origin + path, {
      method, headers: { Origin: origin, ...(token ? { Cookie: 'jx_session=' + token } : {}),
        ...(data ? { 'Content-Type': 'application/json' } : {}) },
      ...(data ? { body: JSON.stringify(data) } : {}),
    });
    return { status: res.status, cookie: res.headers.get('set-cookie'), body: await res.json() };
  }
  const game = save => '/api/games/' + save;
  async function create() {
    const res = await api('/api/games', 'POST', { idempotencyKey: randomUUID(), choices: {} });
    assert.equal(res.status, 201, JSON.stringify(res.body));
    return res.body.save;
  }
  async function action(save, key, revision, text) {
    const response = await api(game(save) + '/turns', 'POST', { text, idempotencyKey: key, expectedRevision: revision, requestNarrative: true });
    assert.equal(response.status, 200, JSON.stringify(response.body));
    assert.equal(response.body.receipt.decision.status, 'accepted', JSON.stringify(response.body));
    return response.body;
  }
  async function narration(save, key, expected) {
    for (let i = 0; i < 80; i++) {
      const result = await api(game(save) + '/turns/' + key + '/narration');
      assert.equal(result.status, 200);
      assert.equal(result.body.turnId, key);
      if (result.body.status === expected) return result.body;
      if (!['pending', 'running'].includes(result.body.status)) throw Error('UNEXPECTED_PUBLICATION_'+result.body.status);
      await delay(125);
    }
    throw Error('PUBLICATION_TIMEOUT');
  }
  async function legacyBytes(save, key) {
    return (await admin.query('SELECT r.result::text AS receipt, n.narrative_text AS body, n.source '
      + 'FROM turn_requests r JOIN story_narratives n USING(save_id,idempotency_key) '
      + 'WHERE r.save_id=$1 AND r.idempotency_key=$2', [save, key])).rows[0];
  }
  const identity = save => Object.fromEntries(['ruleVersion', 'canonVersion', 'memoryPolicyVersion', 'canonArtifactHash'].map(k => [k, save[k]]));
  return {
    async beforeInstall(legacyUrl) {
      const loaded = await start(legacyRoot, { DATABASE_URL: legacyUrl, STORY_ARCHIVE_ENABLED: 'true',
        TURN_RULES_MODULE: join(legacyRoot, 'apps/api/dist/services/p1-prologue-plugin.js') });
      if (engineeringBoundary) {
        // The caller selects exactly one reviewed candidate. Never infer a newer
        // identity from the running host or accept either historical identity.
        const candidates = {
          'r03-boundary': ['transcendence-r03-identity.js', 'TRANSCENDENCE_R03_ENGINEERING_IDENTITY'],
          'r05-boundary': ['transcendence-r05-identity.js', 'TRANSCENDENCE_R05_ENGINEERING_IDENTITY'],
          'r06-boundary': ['transcendence-r06-identity.js', 'TRANSCENDENCE_R06_ENGINEERING_IDENTITY'],
        };
        const [file, symbol] = candidates[mode];
        const candidate = (await import(pathToFileURL(join(root, 'apps/api/dist/services', file)).href))[symbol];
        assert.equal(loaded?.event, 'transcendence_engineering_candidate_loaded');
        for (const [key, value] of Object.entries(candidate)) assert.equal(loaded[key], value);
        evidence.source.engineeringCandidate = loaded;
      }
      const guest = await api('/api/auth/guest', 'POST', {});
      assert.equal(guest.status, 201, JSON.stringify(guest.body));
      token = /^jx_session=([^;]+)/.exec(guest.cookie)?.[1];
      assert.ok(token);
      const save = await create();
      const key = randomUUID();
      const old = await action(save.saveId, key, 0, '对岑九说：这石头怎么办');
      assert.equal(old.receipt.resultingRevision, 1);
      assert.equal(old.narrative.status, 'received');
      const story = await api(game(save.saveId) + '/story');
      assert.equal(story.status, 200);
      assert.equal(story.body.items[0].text, old.narrative.text);
      legacy = { save, key, receipt: old.receipt, story: story.body.items[0], stored: await legacyBytes(save.saveId, key) };
      assert.ok(legacy.stored?.receipt);
      if (engineeringBoundary) evidence.preFenceControl = { status: 'PASS', runtime: 'ordinary-engineering-review',
        ruleVersion: save.ruleVersion, revision: old.receipt.resultingRevision, retainedNarrative: 'received' };
      await stop();
    },
    async afterInstall(env, renderer, installation) {
      const issuer = engineeringBoundary ? `PROJECT TRANSCENDENCE ${boundaryRound} - synthetic refusal fixture`
        : 'Linjiangxian (Codex) - isolated candidate';
      execFileSync(process.execPath, [join(root, 'scripts/write-preview-rule-approval.mjs'), '--plugin', plugin,
        '--out', approval, '--issued-by', issuer, '--days', '2'], { cwd: root });
      const approved = JSON.parse(readFileSync(approval, 'utf8'));
      const config = { DATABASE_URL: env.T1_RUNTIME_URL, NARRATIVE_WORKER_DATABASE_URL: env.T1_WORKER_URL,
        NARRATIVE_T1_V2_ENABLED: 'true', NARRATIVE_MAX_UTF16: '8000', NARRATIVE_MAX_UTF8: '24000',
        JIUXIAO_RELEASE_CHANNEL: 'preview-1', TURN_RULES_MODULE: plugin, TURN_RULES_APPROVAL_PATH: approval,
        NARRATIVE_RENDERER_VERSION: renderer };
      async function valid(settings = {}) {
        const loaded = await start(root, { ...config, ...settings });
        assert.equal(loaded?.event, 'preview_rules_loaded');
        assert.equal(loaded.pluginSha256, approved.pluginSha256);
        assert.equal(loaded.semanticSha256, approved.semanticSha256);
        evidence.source.loaded = loaded;
      }
      async function rejected(label, settings, expected) {
        await assert.rejects(start(root, { ...config, ...settings }), { message: expected });
        evidence.negative.push({ label, diagnostic: expected });
      }
      if (engineeringBoundary) {
        // This candidate has no host-preview approval. Exercise the unchanged
        // real index.ts refusals; do not turn this into the historical A/B/C
        // browser admission/recovery positive path below.
        const storedCounts = async () => (await admin.query(`SELECT
          (SELECT count(*)::int FROM game_saves) AS saves,
          (SELECT count(*)::int FROM turn_requests) AS receipts,
          (SELECT count(*)::int FROM turn_events) AS events,
          (SELECT count(*)::int FROM narrative_receipt_ownership) AS ownership,
          (SELECT count(*)::int FROM narrative_generation_requests) AS generations`)).rows[0];
        const before = await storedCounts();
        await rejected('ordinary engineering review with T1',
          { JIUXIAO_RELEASE_CHANNEL: '', TURN_RULES_APPROVAL_PATH: '' },
          'NARRATIVE_T1_ISOLATED_PAIRED_RUNTIME_REQUIRED');
        await rejected('v1.2 with T1', { JIUXIAO_PROLOGUE_V12_REVIEW: 'true' },
          'NARRATIVE_T1_ISOLATED_PAIRED_RUNTIME_REQUIRED');
        if (mode === 'r06-boundary') await rejected('v1.3 with T1', { JIUXIAO_PROLOGUE_V13_REVIEW: 'true' },
          'NARRATIVE_T1_ISOLATED_PAIRED_RUNTIME_REQUIRED');
        await rejected(`historical host approval on the ${boundaryRound} tree`, {}, 'PREVIEW_RULE_SEMANTIC_MISMATCH');
        const after = await storedCounts();
        assert.deepEqual(after, before);
        evidence.source.historicalApproval = approved;
        evidence.installation = installation;
        evidence.rejectedHostRowCounts = { unchanged: true, before, after };
        evidence.historicalPreviewBrowser = { status: `NOT_RUN_ON_${boundaryRound}`,
          reason: 'The preserved historical mode requires its own matching implementation identity.' };
        writeFileSync(join(evidenceDir, `${boundaryRound.toLowerCase()}-admission-boundary.json`), JSON.stringify(evidence, null, 2) + '\n');
        console.log(JSON.stringify({ scope: `${boundaryRound}_T1_ADMISSION_BOUNDARY`, ordinaryReview: 'PASS',
          hostRefusals: evidence.negative.length, rowCountsUnchanged: true,
          t1BrowserPositive: `NOT_RUN_ON_${boundaryRound}`, modelCalls: 0 }));
        return;
      }
      await rejected('missing approval', { TURN_RULES_APPROVAL_PATH: '' }, 'NARRATIVE_AUTHORIZED_RULES_REQUIRED');
      await rejected('legacy host after the fence', { NARRATIVE_T1_V2_ENABLED: 'false' }, 'LEGACY_WRITER_DISABLED_BY_DURABLE_FENCE');
      const rejectedApprovals = [
        ['expired', { ...approved, issuedAt: '2026-01-01T00:00:00Z', expiresAt: '2026-01-02T00:00:00Z' }, 'PREVIEW_RULE_APPROVAL_INVALID'],
        ['plugin', { ...approved, pluginSha256: 'sha256:' + '0'.repeat(64) }, 'PREVIEW_RULE_PLUGIN_HASH_MISMATCH'],
        ['identity', { ...approved, semanticSha256: 'sha256:' + '0'.repeat(64) }, 'PREVIEW_RULE_APPROVAL_INVALID'],
      ];
      for (const [label, artifact, code] of rejectedApprovals) {
        const path = join(temp, label + '.json');
        writeFileSync(path, JSON.stringify(artifact));
        await rejected(label, { TURN_RULES_APPROVAL_PATH: path }, code);
      }
      await rejected('mismatched renderer fence', { NARRATIVE_RENDERER_VERSION: renderer + '-wrong' }, 'NARRATIVE_WRITER_FENCE_UNPROVEN');
      await valid();

      const runA = await create(), keyA = randomUUID();
      const a = await action(runA.saveId, keyA, 0, '对岑九说：这石头怎么办');
      assert.equal(a.narrative.status, 'pending');
      const aPublished = await narration(runA.saveId, keyA, 'received');
      const published = (await admin.query(
        'SELECT g.id, g.state, a.id AS attempt_id, p.id AS publication_id FROM narrative_generation_requests g '
        + 'JOIN narrative_attempts a ON a.generation_id=g.id '
        + 'JOIN narrative_publications p ON p.generation_id=g.id '
        + 'WHERE g.save_id=$1 AND g.request_key=$2', [runA.saveId, keyA])).rows;
      assert.equal(published.length, 1);
      assert.equal(published[0].state, 'published');
      assert.equal(aPublished.source, 'deterministic');
      evidence.A = { save: runA.saveId, identity: identity(runA), receipt: a.receipt, source: aPublished.source, bodySha: sha(aPublished.text), published };

      const old = await api(game(legacy.save.saveId) + '/receipts/' + legacy.key);
      assert.equal(old.body.status, 'confirmed');
      const expectedVisible = playerReceipt(legacy.receipt);
      assert.deepEqual(old.body.receipt, expectedVisible);
      const retained = await api(game(legacy.save.saveId) + '/story');
      assert.equal(retained.status, 200);
      assert.deepEqual(retained.body.items[0], { ...legacy.story, receipt: expectedVisible });
      const legacyReplay = await action(legacy.save.saveId, legacy.key, 0, '对岑九说：这石头怎么办');
      assert.equal(legacyReplay.duplicate, true);
      assert.deepEqual(legacyReplay.receipt, expectedVisible);
      assert.equal(legacyReplay.narrative.status, 'ownership_unknown');
      assert.equal((await admin.query('SELECT count(*)::int AS n FROM narrative_generation_requests WHERE save_id=$1 AND request_key=$2',
        [legacy.save.saveId, legacy.key])).rows[0].n, 0);
      const keyB = randomUUID();
      const b = await action(legacy.save.saveId, keyB, 1, '去渡口作业位');
      assert.equal(b.receipt.resultingRevision, 2);
      const savedB = await api(game(legacy.save.saveId));
      assert.deepEqual(identity(savedB.body.save), identity(legacy.save));
      await narration(legacy.save.saveId, keyB, 'received');
      const oldAfter = await api(game(legacy.save.saveId) + '/receipts/' + legacy.key);
      assert.deepEqual(oldAfter.body.receipt, expectedVisible);
      assert.deepEqual(await legacyBytes(legacy.save.saveId, legacy.key), legacy.stored);
      const storyAfter = await api(game(legacy.save.saveId) + '/story');
      assert.deepEqual(storyAfter.body.items[0], { ...legacy.story, receipt: expectedVisible });
      evidence.B = { save: legacy.save.saveId, identity: identity(legacy.save), legacyCommit: execFileSync('git', ['rev-parse', 'HEAD'], { cwd: legacyRoot, encoding: 'utf8' }).trim(),
        oldKey: legacy.key, nextKey: keyB, finalRevision: savedB.body.save.revision, oldReceipt: old.body.receipt, legacyBodySha: sha(legacy.story.text), storedReceiptSha: sha(legacy.stored.receipt) };

      // A tiny valid body cap forces failure inside the real publication worker.
      // Restore the usual cap by restarting the same candidate on the same DB.
      await valid({ NARRATIVE_MAX_UTF16: '1' });
      const c = await create();
      async function publication(key) {
        const result = await admin.query(
          'SELECT g.id, g.state AS generation, count(a.id)::integer AS attempts FROM narrative_generation_requests g '
          + 'LEFT JOIN narrative_attempts a ON a.generation_id=g.id WHERE g.save_id=$1 AND g.request_key=$2 GROUP BY g.id',
          [c.saveId, key]);
        return result.rows;
      }
      const tested = await verify({ root, origin, evidenceDir, scope: 'normal-admission-recovery', saveId: c.saveId, token,
        inspect: key => verify.inspectDatabase(admin, c.saveId, key, publication),
        async finishFirst(key) {
          const state = await narration(c.saveId, key, 'failed');
          const rows = await publication(key);
          assert.equal(rows.length, 1);
          assert.equal(rows[0].attempts, 1);
          await valid();
          return { ...state, generationRows: rows, bodySha: null };
        },
        async finishNext(key) {
          const state = await narration(c.saveId, key, 'received');
          const rows = await publication(key);
          assert.equal(rows.length, 1);
          assert.equal(rows[0].attempts, 1);
          return { status: state.status, bodySha: sha(state.text), generationRows: rows };
        },
      });
      evidence.C = { save: c.saveId, identity: identity(c), revisions: [tested.r, tested.first.revision, tested.next.revision] };
      evidence.source.approval = approved;
      evidence.installation = installation;
      writeFileSync(join(evidenceDir, 'normal-admission.json'), JSON.stringify(evidence, null, 2) + '\n');
      console.log(JSON.stringify({ scope: 'NORMAL_T1_HTTP', A: 'PASS', B: 'PASS', C: 'PASS', revisions: evidence.C.revisions, modelCalls: 0 }));
    },
    async close() {
      try { await stop(); } finally {
        server.closeAllConnections();
        await new Promise(done => server.close(done));
      }
    },
  };
}
