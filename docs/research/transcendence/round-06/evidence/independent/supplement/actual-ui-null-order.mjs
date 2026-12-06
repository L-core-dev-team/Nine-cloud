#!/usr/bin/env node
/** Actual immutable CloudGame + Chromium + controlled HTTP fixture delivery.
 * Real captured R9 wire is supplied by another agent. No API/PG/auth/model claim.
 */
import assert from 'node:assert/strict';
import { spawn, execFileSync } from 'node:child_process';
import { once } from 'node:events';
import { createServer } from 'node:net';
import { createRequire } from 'node:module';
import { createHash } from 'node:crypto';
import { readFileSync, writeFileSync, createWriteStream } from 'node:fs';
import { resolve } from 'node:path';

assert.equal(process.env.NODE_ENV, 'test');
const out = resolve(import.meta.dirname), workspace = resolve(out, '../..');
const root = resolve(workspace, 'Nine-cloud-r06-independent'), webRoot = resolve(root, 'apps/web');
const { chromium } = createRequire(resolve(root, 'package.json'))('playwright');
const sha = value => createHash('sha256').update(value).digest('hex');
const mainHead = '484fc551afb518f21834d0d8d1af7516b2ac2114';
assert.equal(execFileSync('git', ['rev-parse', 'HEAD'], { cwd: root, encoding: 'utf8' }).trim(), mainHead);
const files = ['apps/web/src/experience-client.ts', 'apps/web/src/routes/CloudGame.tsx',
  'apps/web/src/cloud-sync.ts', 'apps/web/src/cloud-game-cache-bridge.ts', 'apps/web/src/turn-narration.ts'];
const fingerprint = () => Object.fromEntries(files.map(file => [file, sha(readFileSync(resolve(root, file)))]));
const published = JSON.parse(readFileSync(resolve(out, 'wire-original-r09.json'), 'utf8'));
const empty = JSON.parse(readFileSync(resolve(out, 'wire-r09-null-latest.json'), 'utf8'));
const saveId = published.identity.saveId, turnId = published.game.latestReceipt.idempotencyKey;
const body = published.story.items.find(row => row.receipt.idempotencyKey === turnId).text;
assert.ok(body); assert.equal(empty.story.items.find(row => row.receipt.idempotencyKey === turnId).text, null);
const owner = 'r06-independent-ui-fixture-owner', errors = [], apiRequests = [], checks = [];
const report = { agent: '/root/r06_adversary', mainHead, node: process.version, startedAt: new Date().toISOString(),
  level: 'ACTUAL_CHROMIUM_CLOUDGAME_WITH_DECLARED_CAPTURE_DERIVED_HTTP_FIXTURES', testSha256: sha(readFileSync(import.meta.filename)),
  sourceBefore: fingerprint(), checks, apiRequests, errors,
  fixtures: { publishedSha256: sha(readFileSync(resolve(out, 'wire-original-r09.json'))),
    nullVariantSha256: sha(readFileSync(resolve(out, 'wire-r09-null-latest.json'))) },
  limitations: ['Actual CloudGame, readExperience, revision cursor, IndexedDB bridge, refresh handler and React rendering are used without replacement.',
    'Auth/session and experience/narration HTTP are explicitly controlled fixtures; this is not a real authenticated API or PostgreSQL test.',
    'Null is a declared mutation of a real captured public response. No stale-null backend response is claimed to have occurred naturally.',
    'This verifies the real UI merge path and its ordinary refresh mutual exclusion, not a fabricated direct invocation of React internals.',
    'No external model, production service, browser session belonging to another agent, or paid resource is used.'] };
const deferred = () => { let resolve; const promise = new Promise(done => { resolve = done; }); return { promise, resolve }; };
const oldNullRequested = deferred(), releaseOldNull = deferred();
let phase = 'initial-null', browser, child, childExit, page, port, log;
const delay = ms => new Promise(done => setTimeout(done, ms));
async function check(name, operation) {
  const row = { name, status: 'RUNNING' }; checks.push(row);
  try { await operation(row); row.status = 'PASS'; } catch (error) { row.status = 'FAIL'; row.error = { name: error.name, message: error.message }; }
  console.log(JSON.stringify(row)); assert.equal(row.status, 'PASS', name);
}
async function ready(origin) {
  for (let n = 0; n < 120; n++) {
    if (child.exitCode !== null) throw Error('OWNED_VITE_EXITED');
    try { if ((await fetch(origin, { signal: AbortSignal.timeout(500) })).ok) return; } catch {}
    await delay(100);
  }
  throw Error('OWNED_VITE_NOT_READY');
}
try {
  const socket = createServer(); socket.listen(0, '127.0.0.1'); await once(socket, 'listening');
  port = socket.address().port; await new Promise(done => socket.close(done));
  const origin = `http://127.0.0.1:${port}`;
  const env = Object.fromEntries(Object.entries(process.env).filter(([key]) => /^(PATH|HOME|LD_LIBRARY_PATH|FONTCONFIG_PATH|TMPDIR|TEMP|TMP)$/i.test(key)));
  log = createWriteStream(resolve(out, 'actual-ui-vite.log'));
  child = spawn(process.execPath, [resolve(webRoot, 'node_modules/vite/bin/vite.js'), '--host', '127.0.0.1', '--port', String(port), '--strictPort'],
    { cwd: webRoot, env: { ...env, NODE_ENV: 'test', VITE_R06_EXPERIENCE: 'true', JIUXIAO_BUILD_TARGET: 'test' }, stdio: ['ignore', 'pipe', 'pipe'] });
  childExit = once(child, 'exit'); child.stdout.pipe(log, { end: false }); child.stderr.pipe(log, { end: false });
  await ready(origin);
  const browserConfig = JSON.parse(readFileSync(resolve(workspace, 'Nine-cloud-r06/test-results/r06-browser-first/browser-config.json'), 'utf8'));
  assert.equal(browserConfig.executablePath, '/tmp/chromium');
  const args = browserConfig.args.filter(arg => arg !== '--disable-web-security');
  browser = await chromium.launch({ executablePath: browserConfig.executablePath, args, headless: true });
  report.browser = browser.version(); report.browserArgs = args;
  const context = await browser.newContext({ viewport: { width: 1280, height: 960 } });
  await context.addInitScript(() => localStorage.setItem('jx.tianguang.quality', 'webgl2'));
  page = await context.newPage(); page.setDefaultTimeout(25000);
  page.on('pageerror', error => errors.push(error.message));
  await page.route('**/api/**', async route => {
    const request = route.request(), path = new URL(request.url()).pathname;
    apiRequests.push({ phase, method: request.method(), path: path.replace(saveId, '<save>').replace(turnId, '<turn>') });
    const respond = value => route.fulfill({ status: 200, contentType: 'application/json', headers: { 'cache-control': 'no-store' }, body: JSON.stringify(value) });
    if (path === '/api/auth/session') return respond({ account: { id: owner } });
    if (path === `/api/games/${saveId}/experience`) {
      assert.equal(request.headers()['x-jiuxiao-account'], owner);
      if (phase === 'initial-null') return respond(empty);
      if (phase === 'published') return respond(published);
      if (phase === 'late-null') { oldNullRequested.resolve(); await releaseOldNull.promise; return respond(empty); }
      throw Error('UNEXPECTED_EXPERIENCE_PHASE');
    }
    if (path === `/api/games/${saveId}/turns/${turnId}/narration`) return respond({ turnId, status: 'not_requested' });
    errors.push('UNEXPECTED_API_PATH:' + path); return route.fulfill({ status: 404, contentType: 'application/json', body: '{"code":"NOT_FOUND"}' });
  });
  await page.goto(`${origin}/game/${saveId}?scene.tianguang=1`);
  const reload = page.getByRole('button', { name: '重读当前经历', exact: true });
  const history = page.locator(`[data-story-revision="9"]`), memory = page.locator(`[data-memory-turn="${turnId}"]`);
  await page.waitForFunction(() => document.querySelector('[data-testid="p2-revision"]')?.textContent === '9');
  await page.waitForFunction(() => !document.querySelector('[data-testid="p2-action-input"]')?.disabled);
  await page.locator('[data-testid="r05-memories"] > summary').click();
  await check('Actual CloudGame starts with the admitted null story at unchanged real R9 identity', async row => {
    assert.match(await history.textContent(), /原剧情尚未留存/); assert.match(await memory.textContent(), /原文尚未留存/);
    assert.equal(await page.getByTestId('r05-visual').getAttribute('data-revision'), '9');
    assert.equal(await page.getByTestId('r05-visual').getAttribute('data-reason'), 'PUBLIC_CLEARANCE');
    row.storyText = await history.textContent(); row.memoryText = await memory.textContent();
  });
  phase = 'published';
  await reload.click();
  await page.waitForFunction(({ id, text }) => document.querySelector(`[data-story-revision="9"]`)?.textContent?.includes(text)
    && document.querySelector(`[data-memory-turn="${id}"]`)?.textContent?.includes(text), { id: turnId, text: body.split('\n')[0] });
  await page.waitForFunction(() => !document.querySelector('[data-testid="p2-action-input"]')?.disabled);
  const publishedDom = { story: await history.textContent(), memory: await memory.textContent(),
    visualPlate: await page.getByTestId('r05-visual').getAttribute('data-plate') };
  await check('Real refresh accepts same-revision late publication and updates both prose and memory preview', async row => {
    for (const line of body.split('\n')) assert.ok(publishedDom.story.includes(line));
    assert.ok(publishedDom.memory.includes(body.split('\n')[0])); assert.match(publishedDom.visualPlate, /wangqitai-cleared\/detail$/);
    row.actual = publishedDom;
  });
  phase = 'late-null'; await reload.click(); await oldNullRequested.promise;
  await check('The ordinary refresh entrance disables another refresh while its response is held', async row => {
    assert.equal(await reload.isDisabled(), true);
    row.heldActualExperienceRequest = true; row.reloadDisabled = true;
  });
  releaseOldNull.resolve();
  await page.waitForFunction(() => !document.querySelector('[data-testid="p2-action-input"]')?.disabled);
  await check('An older null/source-null response at the same revision cannot erase actual displayed prose or preview', async row => {
    const actual = { story: await history.textContent(), memory: await memory.textContent(),
      visualPlate: await page.getByTestId('r05-visual').getAttribute('data-plate') };
    assert.deepEqual(actual, publishedDom); assert.equal(await page.getByTestId('p2-revision').textContent(), '9');
    assert.match(await page.locator('[data-memory-turn]').filter({ hasText: '当时仍搁浅' }).textContent(), /当时仍搁浅/);
    row.actual = actual; row.hypothesis = 'NULL_ERASURE_NOT_REPRODUCED; existing CloudGame retention protects both views';
  });
  await page.screenshot({ path: resolve(out, 'actual-ui-after-late-null.png'), fullPage: true });
  assert.deepEqual(errors, []);
  report.status = checks.length === 4 && checks.every(row => row.status === 'PASS') ? 'PASS' : 'FAIL';
} catch (error) {
  report.status = checks.length === 0 ? 'SETUP_OR_CONTROL_FAILED' : 'FAIL';
  report.error = { name: error.name, message: error.message, stack: error.stack };
  if (page) { try { await page.screenshot({ path: resolve(out, 'actual-ui-failure.png'), fullPage: true }); } catch {} }
} finally {
  releaseOldNull.resolve(); await browser?.close();
  if (child && child.exitCode === null) {
    child.kill('SIGINT'); const stopped = await Promise.race([childExit.then(() => true), delay(5000).then(() => false)]);
    if (!stopped) { child.kill('SIGKILL'); await childExit; }
  }
  log?.end(); report.sourceAfter = fingerprint(); report.sourceStable = JSON.stringify(report.sourceBefore) === JSON.stringify(report.sourceAfter);
  if (!report.sourceStable) report.status = 'SOURCE_CHANGED'; report.completedAt = new Date().toISOString();
  writeFileSync(resolve(out, 'actual-ui-null-order-result.json'), JSON.stringify(report, null, 2) + '\n');
  console.log(JSON.stringify({ status: report.status, checks: checks.length, sourceStable: report.sourceStable, error: report.error }));
  if (report.status !== 'PASS') process.exitCode = 1;
}
