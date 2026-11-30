const assert = require('node:assert/strict');
const { createHash } = require('node:crypto');
const { existsSync, mkdirSync, writeFileSync } = require('node:fs');
const { join } = require('node:path');
const { createRequire } = require('node:module');

const sha = value => createHash('sha256').update(value).digest('hex');
function canonical(value) {
  if (Array.isArray(value)) return '[' + value.map(canonical).join(',') + ']';
  if (!value || typeof value !== 'object') return JSON.stringify(value);
  return '{' + Object.keys(value).sort().map(key => JSON.stringify(key) + ':' + canonical(value[key])).join(',') + '}';
}

// Use the built web application and real game routes. Only transport acknowledgement
// loss is injected by the browser, after the actual server has returned a response.
module.exports = async function verifyRecovery({
  root, evidenceDir, scope, origin, saveId, token, inspect, finishFirst, finishNext,
}) {
  const { chromium } = createRequire(join(root, 'package.json'))('playwright');
  const game = '/api/games/' + encodeURIComponent(saveId);
  const databaseBefore = await inspect();
  mkdirSync(evidenceDir, { recursive: true });
  let browser;
  try {
    const edge = 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe';
    const executablePath = process.env.PLAYWRIGHT_BROWSER_EXECUTABLE || (existsSync(edge) ? edge : undefined);
    browser = await chromium.launch({ executablePath, args: ['--disable-background-networking', '--disable-component-update'] });
    const context = await browser.newContext({ viewport: { width: 390, height: 844 }, serviceWorkers: 'block' });
    await context.addCookies([{ name: 'jx_session', value: token, url: origin, httpOnly: true, sameSite: 'Strict' }]);
    let first, next, allowLookup = false;
    const posts = [];
    const keyOf = body => body.idempotencyKey ?? body.intent?.idempotencyKey;
    const revisionOf = body => body.expectedRevision ?? body.intent?.expectedRevision;
    await context.route('**/*', async route => {
      const req = route.request(), url = new URL(req.url());
      if (url.origin !== origin) return route.abort();
      if (!allowLookup && url.pathname.startsWith(game + '/receipts/')) return route.abort();
      const isTurn = req.method() === 'POST' && (url.pathname === game + '/turns' || url.pathname === '/api/turns');
      if (!isTurn) return route.continue();
      const body = req.postDataJSON();
      posts.push({ key: keyOf(body), expectedRevision: revisionOf(body) });
      const upstream = await route.fetch({ maxRetries: 0 });
      const result = { status: upstream.status(), body: await upstream.json() };
      if (posts.length === 1) {
        first = result;
        return route.abort('connectionreset');
      }
      next = result;
      return route.fulfill({ response: upstream });
    });
    const page = await context.newPage();
    page.setDefaultTimeout(12_000);
    const input = page.getByTestId('p2-action-input');
    const submit = page.getByTestId('p2-submit-action');
    async function act(text) {
      await input.fill(text);
      await submit.click();
    }
    const read = async path => {
      const res = await context.request.get(origin + path);
      assert.equal(res.status(), 200, path);
      const bytes = await res.body();
      return { bytes, body: JSON.parse(bytes) };
    };
    function receiptDigests(response) {
      const prefix = '{"status":"confirmed","receipt":';
      const suffix = ',"revision":';
      const wire = response.bytes.toString('utf8');
      assert.ok(wire.startsWith(prefix) && wire.lastIndexOf(suffix) > prefix.length);
      const receiptBytes = wire.slice(prefix.length, wire.lastIndexOf(suffix));
      assert.deepEqual(JSON.parse(receiptBytes), response.body.receipt);
      return { responseSha256: sha(response.bytes), wireReceiptSha256: sha(receiptBytes),
        normalizedReceiptSha256: sha(canonical(response.body.receipt)) };
    }
    await page.goto(origin + '/game/' + saveId);
    await act('对岑九说：这石头怎么办');
    const getResult = page.getByRole('button', { name: '查询行动结果', exact: true });
    await getResult.waitFor();
    assert.equal(first.status, 200);
    assert.equal(first.body.receipt.decision.status, 'accepted');
    const k1 = posts[0].key, r = databaseBefore.revision;
    assert.equal(posts[0].expectedRevision, r);
    assert.equal(first.body.receipt.resultingRevision, r + 1);
    const failed = await finishFirst(k1, first.body);
    const presentationPath = game + '/turns/' + k1 + '/narration';
    const oldPresentation = (await read(presentationPath)).body;
    if (oldPresentation) {
      assert.equal(oldPresentation.turnId, k1);
      assert.equal(oldPresentation.status, 'failed');
    }
    const committed = await inspect(k1);
    assert.equal(committed.revision, r + 1);
    assert.equal(committed.state.minutes, databaseBefore.state.minutes + 15);
    assert.equal(committed.state.stamina, databaseBefore.state.stamina);
    assert.deepEqual(committed.state.inventory, databaseBefore.state.inventory);
    assert.deepEqual(committed.events.map(e => e.id), first.body.receipt.decision.events.map(e => e.id));
    assert.ok(committed.events.length > 0);
    await page.reload();
    await getResult.waitFor();
    await getResult.click();
    await page.getByText('结果待确认，请先查询或核对本次提交。', { exact: true }).waitFor();
    assert.equal(await submit.isDisabled(), true, 'unknown rule result must remain pending');
    assert.equal(posts.length, 1);
    assert.deepEqual(await inspect(k1), committed);
    allowLookup = true;
    // The first click might still be finishing in React while the transport is restored.
    await getResult.click();
    await getResult.waitFor({ state: 'detached' });
    const old = await read(game + '/receipts/' + k1);
    assert.equal(old.body.status, 'confirmed');
    assert.deepEqual(old.body.receipt, first.body.receipt);
    assert.deepEqual(await inspect(k1), committed);
    await page.screenshot({ path: join(evidenceDir, scope + '-recovered.png') });
    const nextResponse = page.waitForResponse(res => res.request().method() === 'POST' &&
      ['/api/turns', game + '/turns'].includes(new URL(res.url()).pathname));
    await act('去渡口作业位');
    await nextResponse;
    assert.equal(posts.length, 2);
    const k2 = posts[1].key;
    assert.notEqual(k1, k2);
    assert.equal(posts[1].expectedRevision, r + 1);
    assert.equal(next.status, 200);
    assert.equal(next.body.receipt.decision.status, 'accepted');
    assert.equal(next.body.receipt.resultingRevision, r + 2);
    const nextPresentation = await finishNext(k2, next.body);
    const after = await inspect(k2);
    assert.equal(after.revision, r + 2);
    assert.equal(after.state.minutes, committed.state.minutes + 15);
    assert.equal(after.state.stamina, committed.state.stamina - 5);
    assert.equal(after.state.spiritStamina, committed.state.spiritStamina);
    assert.deepEqual(after.state.inventory, committed.state.inventory);
    assert.equal(after.state.sublocation, 'subloc_ferry_berm');
    assert.deepEqual(after.events.map(e => e.id), next.body.receipt.decision.events.map(e => e.id));
    const original = await read(game + '/receipts/' + k1);
    const originalState = await inspect(k1);
    assert.deepEqual(original.body.receipt, old.body.receipt);
    assert.deepEqual(originalState.turn, committed.turn);
    if (presentationPath) assert.deepEqual((await read(presentationPath)).body, oldPresentation);
    assert.deepEqual(originalState.events, committed.events);
    assert.equal(after.totalEvents, committed.totalEvents + after.events.length);
    await page.reload();
    await page.getByTestId('p2-action-input').waitFor();
    assert.equal(posts.length, 2);
    await page.screenshot({ path: join(evidenceDir, scope + '-continued.png') });
    const originalReceipt = receiptDigests(old), originalAfterNext = receiptDigests(original);
    assert.equal(originalReceipt.wireReceiptSha256, originalAfterNext.wireReceiptSha256);
    assert.equal(originalReceipt.normalizedReceiptSha256, originalAfterNext.normalizedReceiptSha256);
    const evidence = {
      scope, saveId, r, k1, k2, posts, failed, oldPresentation, nextPresentation,
      before: databaseBefore, first: committed, next: after,
      originalReceipt, originalAfterNext,
      remoteModelCalls: 0, outcome: 'PASS',
    };
    writeFileSync(join(evidenceDir, scope + '.json'), JSON.stringify(evidence, null, 2) + '\n');
    return evidence;
  } finally {
    await browser?.close();
  }
};

module.exports.inspectDatabase = async (pool, saveId, key, publication) => {
  const save = (await pool.query(
    'SELECT revision, rule_version, canon_version, snapshot FROM game_saves WHERE id=$1', [saveId])).rows[0];
  const snapshot = save.snapshot.state ?? save.snapshot;
  const facts = snapshot.facts;
  const totalEvents = (await pool.query(
    'SELECT count(*)::int AS n FROM turn_events WHERE save_id=$1', [saveId])).rows[0].n;
  const events = key ? (await pool.query(
    'SELECT id, event_type FROM turn_events WHERE save_id=$1 AND idempotency_key=$2 ORDER BY sequence', [saveId, key])).rows : [];
  const turn = key ? (await pool.query(
    'SELECT expected_revision, narrative_status, narrative_attempt_id FROM turn_requests WHERE save_id=$1 AND idempotency_key=$2',
    [saveId, key])).rows : [];
  if (key && publication) turn.push(await publication(key));
  return { revision: save.revision, ruleVersion: save.rule_version, canonVersion: save.canon_version,
    state: { minutes: facts.gameMinute, stamina: facts.stamina, spiritStamina: facts.spiritStamina,
      inventory: facts.inventory, location: snapshot.locationId, sublocation: facts.currentSublocationId,
      worldStateSha256: sha(canonical(snapshot)) }, totalEvents, events, turn };
};
