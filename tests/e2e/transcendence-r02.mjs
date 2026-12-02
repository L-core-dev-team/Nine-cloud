#!/usr/bin/env node
/** Real UI → HTTP → PostgreSQL journey; transport adversaries are labelled separately. */
import assert from 'node:assert/strict';
import { mkdir, writeFile } from 'node:fs/promises';
import { resolve, join } from 'node:path';
import { randomUUID } from 'node:crypto';
import { chromium } from 'playwright';

const origin = process.argv[3] ?? 'http://127.0.0.1:15175';
assert.equal(origin, 'http://127.0.0.1:15175', 'Only the owned local candidate host is allowed');
const out = resolve(process.argv[2] ?? 'test-results/transcendence-r02');
await mkdir(out, { recursive: true });
const args = JSON.parse(process.env.PLAYWRIGHT_CHROMIUM_ARGS ?? '[]');
assert.ok(Array.isArray(args) && args.every(value => typeof value === 'string'));
const browser = await chromium.launch({ executablePath: process.env.PLAYWRIGHT_BROWSER_EXECUTABLE, args, headless: true });
const context = await browser.newContext({ viewport: { width: 1280, height: 900 } });
await context.addInitScript(() => localStorage.setItem('jx.tianguang.quality', 'webgl2'));
const page = await context.newPage();
page.setDefaultTimeout(20_000);
const errors = [], checks = [], turns = [];
page.on('pageerror', error => errors.push(error.message));
const report = { status: 'RUNNING', startedAt: new Date().toISOString(), browser: browser.version(),
  externalModel: 'NOT_RUN', generatedImage: 'NOT_RUN', checks, turns, errors };
const request = async (path, data) => {
  const response = data === undefined ? await context.request.get(origin + path)
    : await context.request.post(origin + path, { data, headers: { origin } });
  assert.ok(response.ok(), path + ': ' + response.status() + ' ' + (response.ok() ? '' : await response.text()));
  return response.json();
};
let game;
const scene = page.getByTestId('tianguang-scene');
const condition = receipt => receipt.decision.events?.find(event => event.type === 'observe.result')?.payload.observation?.condition;
const read = () => request(game);
const view = () => request(game + '/view');
const archive = () => request(game + '/story');
function record(name, scope, detail = {}) { checks.push({ name, scope, status: 'PASS', ...detail }); console.log('PASS ' + name); }
async function action(text) {
  const before = (await read()).save.revision;
  await page.getByTestId('p2-action-input').fill(text);
  const received = page.waitForResponse(response => response.request().method() === 'POST' && new URL(response.url()).pathname === game + '/turns');
  await page.getByTestId('p2-submit-action').click();
  const response = await received, body = await response.json();
  assert.ok(response.ok(), JSON.stringify(body));
  assert.equal(body.receipt.decision.status, 'accepted', JSON.stringify(body));
  assert.equal(body.receipt.resultingRevision, before + 1);
  await page.locator('[data-testid="tianguang-scene"][data-revision="' + (before + 1) + '"]').waitFor();
  turns.push({ saveId: body.receipt.saveId, text, receipt: body.receipt, narrative: body.narrative });
  return body;
}
async function capture(name) {
  await page.locator('[data-testid="tianguang-scene"][data-tier="T1"]').waitFor({ timeout: 60_000 });
  const current = await view();
  assert.equal(await scene.getAttribute('data-revision'), String(current.revision));
  const expected = [...new Set(current.sceneSpec.anchors.filter(anchor => anchor.kind === 'fact').map(anchor => anchor.objectId))].sort();
  await page.waitForFunction(expected => {
    const actual = [...document.querySelectorAll('[data-anchor-object]')].map(el => el.dataset.anchorObject).sort();
    return JSON.stringify(actual) === JSON.stringify(expected);
  }, expected);
  await page.screenshot({ path: join(out, name + '.png'), fullPage: true });
  await page.screenshot({ path: join(out, name + '.jpg'), type: 'jpeg', quality: 70, fullPage: true });
  return current;
}

// Delay delivery of genuine deterministic prose. This emulates the client's
// pending-publication transport contract; it does not enable or test T1 workers.
let deferNext = false;
const deferred = new Map();
await page.route('**/api/games/*/turns', async route => {
  if (!deferNext || route.request().method() !== 'POST') return route.continue();
  deferNext = false;
  const response = await route.fetch(), body = await response.json();
  assert.ok(body.narrative?.text, 'Expected real deterministic prose before delaying its delivery');
  let release;
  const ready = new Promise(resolve => { release = resolve; });
  deferred.set(body.receipt.idempotencyKey, { body, ready, release, delivered: false });
  await route.fulfill({ response, json: { ...body, narrative: { status: 'pending', turnId: body.receipt.idempotencyKey } } });
});
await page.route('**/api/games/*/story*', async route => {
  const response = await route.fetch(), body = await response.json();
  if (Array.isArray(body.items)) body.items = body.items.map(row => deferred.has(row.receipt?.idempotencyKey)
    && !deferred.get(row.receipt.idempotencyKey).delivered ? { ...row, text: null } : row);
  await route.fulfill({ response, json: body });
});
await page.route('**/api/games/*/turns/*/narration', async route => {
  const key = new URL(route.request().url()).pathname.split('/').at(-2), pending = deferred.get(key);
  if (!pending) return route.continue();
  await pending.ready;
  await route.fulfill({ json: { turnId: key, status: 'received', text: pending.body.narrative.text, source: 'deterministic' } });
});
async function releaseProse(key) {
  const pending = deferred.get(key);
  pending.delivered = true; pending.release();
  await page.waitForFunction(({ key, text }) => [...document.querySelectorAll('[data-reading-id]')]
    .some(el => el.getAttribute('data-reading-id') === key && el.textContent.replace(/\s+/g, '').includes(text.replace(/\s+/g, ''))),
    { key, text: pending.body.narrative.text });
}

try {
  await page.goto(origin + '/new?scene.tianguang=1');
  await page.getByRole('button', { name: '下一步' }).click();
  await page.getByRole('button', { name: '下一步' }).click();
  const creating = page.waitForResponse(response => response.request().method() === 'POST' && new URL(response.url()).pathname === '/api/games');
  await page.getByTestId('create-server-game').click();
  const created = await (await creating).json();
  assert.equal(created.save.ruleVersion, 'prologue-v1.2-transcendence-r02-candidate');
  game = '/api/games/' + created.save.saveId;
  await scene.waitFor();
  await capture('01-arrival');

  deferNext = true;
  const before = await action('观察渡船');
  assert.equal(condition(before.receipt), 'ferry_aground');
  const old = deferred.get(before.receipt.idempotencyKey).body;
  const oldReceipt = JSON.stringify(old.receipt), oldText = old.narrative.text;
  const blockedView = await view();
  assert.ok(blockedView.currentFacts.some(f => f.id === 'clue_ferry_stuck'));
  assert.ok(blockedView.sceneSpec.anchors.some(a => a.factId === 'clue_ferry_stuck'));
  await action('去渡口作业位');
  await action('赶走灰羽鸦');
  const after = await action('观察渡船');
  assert.equal(condition(after.receipt), 'ferry_clear');
  assert.ok(after.narrative.text.includes('不再搁浅'));
  assert.ok(!after.narrative.text.includes('靠不上岸'));
  const clearView = await capture('02-ferry-clear');
  assert.equal(clearView.currentObservation.condition, 'ferry_clear');
  assert.ok(clearView.knownFacts.some(f => f.id === 'clue_ferry_stuck'));
  assert.ok(!clearView.currentFacts.some(f => f.id === 'clue_ferry_stuck'));
  assert.ok(!clearView.sceneSpec.anchors.some(a => a.factId === 'clue_ferry_stuck'));
  assert.equal(clearView.sceneSpec.clearance, true);
  record('Observed blockage then clearance yields current clear prose and no stale anchor', 'real UI + HTTP + PostgreSQL');

  await scene.getByRole('button', { name: '读', exact: true }).click();
  await releaseProse(before.receipt.idempotencyKey);
  assert.ok((await page.locator('[data-testid="p2-narrative"]').allTextContents()).join('').replace(/\s+/g, '').includes(after.narrative.text.replace(/\s+/g, '')));
  assert.equal((await view()).currentObservation.condition, 'ferry_clear');
  const oldStored = (await archive()).items.find(row => row.receipt.idempotencyKey === before.receipt.idempotencyKey);
  assert.equal(JSON.stringify(oldStored.receipt), oldReceipt);
  assert.equal(oldStored.text, oldText);
  record('Late old prose fills its historical row without changing current perception', 'browser transport adversary over real stored receipt/prose');

  assert.equal(condition((await action('观察渡船')).receipt), 'ferry_clear');
  await action('去望气台');
  assert.equal(condition((await action('观察落石堵渡')).receipt), 'rockslide_cleared');
  assert.equal(condition((await action('观察渡槽落石')).receipt), 'rockslide_cleared');
  await scene.getByRole('button', { name: '游', exact: true }).click();
  const atRock = await capture('03-rockslide-clear');
  assert.equal(atRock.visibleObjects.find(object => object.id === 'obstacle_rockslide')?.label, '渡槽落石');
  assert.ok(!(await scene.locator('.tg-word').allTextContents()).includes('落石堵渡'));
  record('Neutral current object label and new/old input aliases agree after clearance', 'real UI + HTTP + PostgreSQL; screenshot review regression');
  assert.ok(!atRock.knownFacts.some(f => f.id === 'clue_rockslide'));
  assert.ok(!atRock.sceneSpec.anchors.some(a => a.factId === 'clue_rockslide'));
  await action('去芦花渡');
  assert.equal((await view()).currentObservation, null);
  await page.reload(); await scene.waitFor();
  const reloaded = await capture('04-reloaded-history');
  assert.equal(reloaded.revision, 9);
  assert.ok(reloaded.knownFacts.some(f => f.id === 'clue_ferry_stuck'));
  assert.ok(!reloaded.currentFacts.some(f => f.id === 'clue_ferry_stuck'));
  const replayedOld = (await archive()).items.find(row => row.receipt.idempotencyKey === before.receipt.idempotencyKey);
  assert.equal(JSON.stringify(replayedOld.receipt), oldReceipt);
  assert.equal(replayedOld.text, oldText);
  record('Repeated and cross-place observations, reload and historical receipt/prose remain consistent', 'real UI + HTTP + PostgreSQL');

  const firstSave = created.save.saveId, firstView = await view();
  const second = (await request('/api/games', { idempotencyKey: randomUUID(), choices: { memoryMode: 'continue' } })).save;
  game = '/api/games/' + second.saveId;
  await page.goto(origin + '/game/' + second.saveId + '?scene.tianguang=1'); await scene.waitFor();
  await action('去渡口作业位'); await action('赶走灰羽鸦');
  deferNext = true;
  const fresh = await action('观察渡船');
  assert.equal(condition(fresh.receipt), 'ferry_clear');
  await releaseProse(fresh.receipt.idempotencyKey);
  assert.equal((await read()).save.revision, 3);
  assert.ok(!((await view()).knownFacts.some(f => f.id === 'clue_ferry_stuck')));
  record('First observation after clearance grants no obsolete clue; late text at the same revision appears', 'real UI + HTTP + PostgreSQL; text delivery delayed in browser');
  await action('观察渡船'); await action('去望气台');
  for (let n = 0; n < 2; n++) {
    const result = await action('观察落石堵渡');
    assert.equal(condition(result.receipt), 'rockslide_cleared');
    assert.ok(!result.narrative.text.includes('堆在渡槽口'));
  }
  await action('去芦花渡'); await action('对岑九说：你好');
  const secondView = await capture('05-clear-before-first-observation');
  assert.equal(secondView.revision, firstView.revision);
  assert.equal(secondView.place.id, firstView.place.id);
  assert.notEqual(secondView.saveId, firstView.saveId);
  record('Clear-before-first-observation succeeds at both targets and repeats', 'real UI + HTTP + PostgreSQL');

  // The payload comes from an actual different save at the same revision/place.
  const wrongView = origin + '/api/games/' + second.saveId + '/view';
  await page.route(wrongView, route => route.fulfill({ json: firstView }));
  await page.reload();
  await page.getByTestId('p2-cloud-game').waitFor();
  await page.getByTestId('p2-action-input').waitFor();
  await page.waitForFunction(() => document.querySelector('[data-testid="p2-revision"]')?.textContent === '9');
  assert.equal(await scene.count(), 0);
  assert.equal((await read()).save.saveId, second.saveId);
  record('Same-place same-revision cross-save view fails closed to text', 'browser transport adversary using a real other-save payload', { firstSave, secondSave: second.saveId });
  await page.unroute(wrongView);
  await page.route(wrongView, route => route.fulfill({ json: { ...blockedView, saveId: second.saveId,
    sceneSpec: { ...blockedView.sceneSpec, stand: { ...blockedView.sceneSpec.stand, saveId: second.saveId } } } }));
  await page.reload(); await page.getByTestId('p2-cloud-game').waitFor();
  await page.waitForFunction(() => document.querySelector('[data-testid="p2-revision"]')?.textContent === '9');
  assert.equal(await scene.count(), 0);
  record('A delayed older revision cannot restore a blocked current scene', 'browser transport adversary');
  await page.unroute(wrongView);
  await page.reload(); await scene.waitFor(); await capture('06-restored-correct-scope');

  // Actual WebGL renderer and image files, with only one image response delayed.
  // This is a renderer boundary test, not a fabricated gameplay reblocking event.
  const renderPage = await context.newPage();
  await renderPage.goto(origin + '/');
  await renderPage.evaluate(async () => {
    const { mountTianguangRenderer } = await import('/src/tianguang/renderer.ts');
    document.body.replaceChildren();
    const canvas = document.createElement('canvas'); canvas.style.cssText = 'width:640px;height:360px'; document.body.append(canvas);
    const frame = { placeId: 'loc_luhuadu', camera: 'approach', cleared: false, gameMinute: 350,
      sun: { altitudeDeg: 8, azimuthDeg: 90 } };
    window.r02Render = { canvas, frame, tiers: [] };
    window.r02Render.engine = await mountTianguangRenderer(canvas, frame, { prefer: 'webgl2', onTier: tier => window.r02Render.tiers.push(tier) });
  });
  assert.equal(await renderPage.evaluate(() => window.r02Render.tiers.at(-1)), 'T1');
  let releaseImage, requestedImage;
  const imageReady = new Promise(resolve => { requestedImage = resolve; });
  const imageGate = new Promise(resolve => { releaseImage = resolve; });
  await renderPage.route('**/tianguang/loc_luhuadu/wide.webp', async route => {
    const response = await route.fetch(); requestedImage(); await imageGate; await route.fulfill({ response });
  });
  await renderPage.evaluate(() => { window.r02Render.old = window.r02Render.engine.update({ ...window.r02Render.frame, camera: 'wide' }); });
  await imageReady;
  await renderPage.evaluate(async () => { await window.r02Render.engine.update({ ...window.r02Render.frame, cleared: true, camera: 'detail' }); });
  const stable = await renderPage.locator('canvas').screenshot();
  releaseImage();
  await renderPage.evaluate(async () => { await window.r02Render.old; });
  const afterLate = await renderPage.locator('canvas').screenshot();
  assert.deepEqual(afterLate, stable, 'Old delayed texture changed the newer rendered frame');
  await writeFile(join(out, '07-late-image-current-frame.png'), afterLate);
  await renderPage.evaluate(() => window.r02Render.engine.dispose()); await renderPage.close();
  record('Late old image cannot replace the newer actual WebGL frame', 'real Chromium/WebGL renderer boundary with delayed local image');

  assert.deepEqual(errors, []);
  report.status = 'PASS';
} catch (error) {
  report.status = 'FAIL'; report.error = String(error); report.stack = error.stack;
  await page.screenshot({ path: join(out, 'failure.png'), fullPage: true }).catch(() => {});
  process.exitCode = 1;
  console.error(error);
} finally {
  for (const pending of deferred.values()) pending.release();
  report.completedAt = new Date().toISOString();
  await writeFile(join(out, 'browser-result.json'), JSON.stringify(report, null, 2) + '\n');
  await context.close(); await browser.close();
  console.log(JSON.stringify({ status: report.status, checks: checks.length, turns: turns.length, browser: report.browser, error: report.error }));
}
