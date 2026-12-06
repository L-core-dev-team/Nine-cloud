#!/usr/bin/env node
/** Actual R06 UI -> authenticated HTTP -> owned PostgreSQL -> pinned providers.
 * A delayed real media decode is the sole transport/timing adversary below.
 * This implementation-agent journey is not an independent review or playtest. */
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { mkdir, writeFile } from 'node:fs/promises';
import { join, resolve } from 'node:path';
import { chromium } from 'playwright';

const out = resolve(process.argv[2]), origin = process.argv[3] ?? 'http://127.0.0.1:15176';
assert.equal(origin, 'http://127.0.0.1:15176', 'Only the owned R06 local host is allowed');
assert.equal(process.env.NODE_ENV, 'test');
await mkdir(out, { recursive: true });
const requestedArgs = JSON.parse(process.env.PLAYWRIGHT_CHROMIUM_ARGS ?? '[]');
assert.ok(Array.isArray(requestedArgs) && requestedArgs.every(value => typeof value === 'string'));
const args = requestedArgs.filter(arg => arg !== '--disable-web-security');
const browser = await chromium.launch({ executablePath: process.env.PLAYWRIGHT_BROWSER_EXECUTABLE, args, headless: true });
const context = await browser.newContext({ viewport: { width: 1280, height: 960 } });
await context.addInitScript(() => {
  localStorage.setItem('jx.tianguang.quality', 'webgl2');
  window.r06HoldFlock = false; window.r06DecodeEvents = []; window.r06ReleaseDecodes = [];
  const decode = HTMLImageElement.prototype.decode;
  HTMLImageElement.prototype.decode = function (...args) {
    const path = new URL(this.src).pathname;
    return Reflect.apply(decode, this, args).then(value => {
      if (window.r06HoldFlock && path.endsWith('/detail.flock.webp')) {
        const record = { path, status: 'real-decoded-held', width: this.naturalWidth };
        window.r06DecodeEvents.push(record);
        return new Promise(resolve => window.r06ReleaseDecodes.push(() => { record.status = 'released'; resolve(value); }));
      }
      return value;
    });
  };
});
const page = await context.newPage(); page.setDefaultTimeout(30_000);
const checks = [], turns = [], errors = [], reads = [];
const report = { status: 'RUNNING', startedAt: new Date().toISOString(), browser: browser.version(), browserArgs: args,
  checks, turns, errors, externalModel: 'NOT_RUN', generatedImage: 'NOT_RUN', humanPlaytest: 'NOT_RUN',
  independentReview: 'NOT_CLAIMED', scope: 'Actual main UI with VITE_R06_EXPERIENCE, real cookie auth/API/owned PostgreSQL, two pinned repository providers' };
let game, saveId, phase = 'create', other;
const hash = value => createHash('sha256').update(value).digest('hex');
const canonical = value => JSON.stringify(value, function (_key, item) {
  return item && typeof item === 'object' && !Array.isArray(item) ? Object.fromEntries(Object.keys(item).sort().map(key => [key, item[key]])) : item;
});
page.on('pageerror', error => errors.push(error.message));
page.on('request', request => {
  const path = new URL(request.url()).pathname;
  if (request.method() === 'GET' && path.startsWith('/api/games/')) reads.push(path);
});
async function saveReport() { await writeFile(join(out, 'browser-result.json'), JSON.stringify({ ...report, phase }, null, 2) + '\n'); }
async function check(name, ok, details = {}, layer = 'real browser + authenticated HTTP + owned PostgreSQL') {
  checks.push({ name, status: ok ? 'PASS' : 'FAIL', layer, ...details }); await saveReport();
  assert.ok(ok, name); console.log('PASS ' + name);
}
async function request(path, data) {
  const response = data === undefined ? await context.request.get(origin + path)
    : await context.request.post(origin + path, { data, headers: { origin } });
  assert.ok(response.ok(), path + ' HTTP ' + response.status() + ' ' + (response.ok() ? '' : await response.text()));
  return response.json();
}
const read = () => request(game + '/experience');
async function snapshot(name) {
  const value = await read();
  await writeFile(join(out, name + '.json'), JSON.stringify(value, null, 2) + '\n');
  return value;
}
async function atRevision(revision) {
  await page.waitForFunction(value => document.querySelector('[data-testid="p2-revision"]')?.textContent === String(value), revision);
  await page.getByTestId('p2-action-input').waitFor({ state: 'visible' });
  await page.waitForFunction(() => !document.querySelector('[data-testid="p2-action-input"]')?.disabled);
}
async function choose(predicate) {
  const experience = await read(), action = experience.actions.find(predicate);
  assert.ok(action, 'A real authorized public action is required at revision ' + experience.revision);
  const proposal = experience.integrations.genesis.opportunities.find(item => item.actionId === action.id);
  assert.ok(proposal, 'The real Genesis projection must preserve this action');
  let button = page.locator('[data-opportunity-id]').filter({ hasText: proposal.title }).first();
  if (!await button.count()) {
    await page.getByRole('button', { name: '更多行动', exact: true }).click();
    button = page.getByRole('dialog').getByRole('button', { name: proposal.title, exact: true });
  }
  await button.click(); return { experience, action, proposal };
}
async function submit() {
  const pending = page.waitForResponse(response => response.request().method() === 'POST' &&
    [game + '/turns', '/api/turns'].includes(new URL(response.url()).pathname));
  await page.getByTestId('p2-submit-action').click();
  const response = await pending, body = await response.json(), sent = response.request().postDataJSON();
  assert.equal(response.status(), 200, JSON.stringify(body));
  assert.equal(body.receipt.decision.status, 'accepted', JSON.stringify(body));
  assert.equal(body.narrative.source, 'deterministic');
  await atRevision(body.receipt.resultingRevision);
  const name = 'turn-' + String(body.receipt.resultingRevision).padStart(2, '0') + '.json';
  const route = new URL(response.url()).pathname;
  await writeFile(join(out, name), JSON.stringify({ route, request: sent, response: body }, null, 2) + '\n');
  turns.push({ revision: body.receipt.resultingRevision, route: route.replace(saveId, '<save>'), artifact: name,
    eventTypes: body.receipt.decision.events.map(event => event.type), receiptSha256: hash(canonical(body.receipt)),
    proseSha256: hash(body.narrative.text), narrativeSource: body.narrative.source });
  return { body, request: sent, route };
}
async function offered(predicate) { const chosen = await choose(predicate); return { ...await submit(), chosen }; }
async function action(text) { await page.getByTestId('p2-action-input').fill(text); return submit(); }
async function displayed() {
  await page.locator('[data-testid="r05-visual"][data-status="displayed"][data-tier="T1"]').waitFor({ timeout: 60_000 });
  return page.locator('.r05-visual-stage').screenshot();
}
async function capture(name) { await page.screenshot({ path: join(out, name + '.png'), fullPage: true }); }
const findStory = (experience, key) => experience.story.items.find(item => item.receipt.idempotencyKey === key);
const findMemory = (experience, key) => experience.integrations.genesis.memories.find(item => item.turnId === key);
const ferryEvent = receipt => receipt.decision.events.find(event => event.type === 'talk.occurred' && event.payload.npcId === 'npc_cenjiu');
const condition = receipt => receipt.decision.events.find(event => event.type === 'observe.result')?.payload.observation?.condition;

try {
  await page.goto(origin + '/new?scene.tianguang=1');
  await page.getByRole('button', { name: '下一步', exact: true }).click();
  await page.getByRole('button', { name: '下一步', exact: true }).click();
  const pending = page.waitForResponse(response => response.request().method() === 'POST' && new URL(response.url()).pathname === '/api/games');
  await page.getByTestId('create-server-game').click();
  const createdResponse = await pending; assert.ok(createdResponse.ok());
  const created = await createdResponse.json(); saveId = created.save.saveId; game = '/api/games/' + saveId;
  await atRevision(0); const initial = await snapshot('experience-r00-created');
  const cookies = (await context.cookies(origin)).filter(cookie => cookie.name === 'jx_session');
  await check('A real UI-created R06 continue save uses one HttpOnly session and both pinned providers',
    created.save.ruleVersion === 'prologue-v1.3-transcendence-r06-candidate' && created.save.memoryMode === 'continue' &&
    created.save.memoryPolicyVersion === 'r06-witness-memory-policy-v1' && cookies.length === 1 && cookies[0].httpOnly &&
    initial.integrations.genesis.providerVersion === 'genesis-public-opportunities-r06-v1' &&
    initial.integrations.visual.providerVersion === 'yingjie-public-visual-r06-v1', { identity: initial.identity });

  phase = 'first-direct-ferry-witness';
  const oldTalk = await offered(action => action.id === 'talk:npc_cenjiu:obstacle_rockslide');
  const oldKey = oldTalk.body.receipt.idempotencyKey, first = await snapshot('experience-r01-aground');
  const oldStory = structuredClone(findStory(first, oldKey)), oldMemory = structuredClone(findMemory(first, oldKey));
  const witness = ferryEvent(oldTalk.body.receipt).payload.ferryWitness;
  await check('The first selected real talk opportunity commits an aground witness and explicitly historical Genesis memory',
    witness.ferryState === 'aground' && witness.locationId === 'loc_luhuadu' && witness.atRevision === 1 &&
    witness.observedAtMinute === oldTalk.body.receipt.clockMinute && oldMemory.title === '渡口交谈 · 当时仍搁浅' &&
    oldMemory.textSource === 'deterministic' && oldMemory.textPreview.includes('此为那次交谈的见证') &&
    oldTalk.body.narrative.text.startsWith('岑九指向浅水里的船：这次见到的船，仍搁在浅处。') &&
    first.integrations.visual.eligible === false,
    { historicalTurnId: oldKey, historicalRevision: 1, witness, receiptSha256: hash(canonical(oldStory.receipt)), proseSha256: hash(oldStory.text) });

  phase = 'move-and-first-platform-observation';
  const pickup = await offered(action => action.kind === 'acquire_item' && action.intent?.payload.itemId === 'item_bishuifu');
  assert.equal(pickup.route, '/api/turns');
  await offered(action => action.kind === 'move' && action.text === '去望气台');
  const unobserved = await read();
  await check('Leaving the witness behind does not manufacture a current platform observation or image',
    unobserved.view.place.id === 'loc_wangqitai' && !unobserved.view.currentFacts.some(row => row.id === 'clue_rockslide') &&
    unobserved.integrations.visual.eligible === false && canonical(findMemory(unobserved, oldKey)) === canonical(oldMemory),
    { revision: unobserved.revision, visualReason: unobserved.integrations.visual.reason });
  const observation = await action('观察渡槽落石');
  const blocked = await snapshot('experience-r04-blocked'), pixels = await displayed();
  await writeFile(join(out, 'blocked-canvas.png'), pixels); await capture('blocked-main');
  await check('A first real R06 observation admits the reviewed blocked detail and live bird layer',
    condition(observation.body.receipt) === 'rockslide_blocked' && blocked.integrations.visual.eligible &&
    blocked.integrations.visual.layers.length === 1 && blocked.view.currentFacts.some(row => row.id === 'clue_rockslide') &&
    blocked.view.sceneSpec.anchors.some(row => row.kind === 'fact' && row.factId === 'clue_rockslide') &&
    await page.locator('.r05-visual-layer').count() === 1 && pixels.byteLength > 10_000,
    { revision: blocked.revision, canvasSha256: hash(pixels), bytes: pixels.byteLength });

  phase = 'actual-ward-and-remote-clearance';
  await page.evaluate(() => { window.r06HoldFlock = true; });
  await action('去礁石小径');
  await page.waitForFunction(() => window.r06DecodeEvents.some(row => row.status === 'real-decoded-held' && row.width > 0));
  await action('使用避水符在礁石小径');
  const combat = await action('赶走灰羽鸦');
  const cleared = await snapshot('experience-r07-clear'), clearPixels = await displayed();
  await page.evaluate(() => { window.r06HoldFlock = false; for (const release of window.r06ReleaseDecodes.splice(0)) release(); });
  await page.waitForFunction(() => window.r06DecodeEvents.every(row => row.status === 'released'));
  await page.waitForTimeout(150); const afterLatePixels = await displayed();
  const decodes = await page.evaluate(() => window.r06DecodeEvents);
  await writeFile(join(out, 'clear-canvas.png'), afterLatePixels); await capture('clear-main');
  await check('Actual ward consumption and reef combat clear the world without inventing a remote ferry conversation',
    combat.body.receipt.decision.events.some(row => row.type === 'combat.resolved' && row.payload.outcome === 'clear') &&
    combat.body.receipt.decision.events.some(row => row.type === 'quest.completed') &&
    combat.body.receipt.decision.events.every(row => row.payload.ferryWitness === undefined) &&
    cleared.view.obstacleCleared && cleared.integrations.visual.eligible && cleared.integrations.visual.layers.length === 0 &&
    !cleared.view.currentFacts.some(row => ['clue_rockslide', 'clue_ferry_stuck'].includes(row.id)) &&
    !cleared.view.sceneSpec.anchors.some(row => row.kind === 'fact' && ['clue_rockslide', 'clue_ferry_stuck'].includes(row.factId)) &&
    canonical(findStory(cleared, oldKey)) === canonical(oldStory) && canonical(findMemory(cleared, oldKey)) === canonical(oldMemory),
    { revision: cleared.revision, sublocation: cleared.view.sublocationId });
  await check('Genuinely decoded old flock layers cannot overlay the R06 cleared frame',
    decodes.length > 0 && decodes.every(row => row.width > 0 && row.status === 'released') &&
    await page.locator('.r05-visual-layer').count() === 0 && hash(clearPixels) === hash(afterLatePixels),
    { decodes, canvasSha256: hash(afterLatePixels), revision: cleared.revision },
    'real decoded media completion held by browser harness; actual turns, HTTP bytes and rendered GPU frame');

  phase = 'clear-observation-and-return-without-new-knowledge';
  const clearObservation = await action('观察渡槽落石');
  const newView = await snapshot('experience-r08-clear-observation'); await displayed();
  await check('New clear observation and current clear image coexist with the unchanged old aground talk',
    condition(clearObservation.body.receipt) === 'rockslide_cleared' && newView.integrations.visual.frame.cleared === true &&
    canonical(findMemory(newView, oldKey)) === canonical(oldMemory) && canonical(findStory(newView, oldKey)) === canonical(oldStory),
    { historicalRevision: 1, currentRevision: newView.revision });
  await offered(action => action.kind === 'move' && action.text === '去芦花渡');
  const returned = await snapshot('experience-r09-returned-before-talk');
  await check('Returning to the ferry stays text-only and does not rewrite the old witness before a new talk',
    returned.view.place.id === 'loc_luhuadu' && returned.integrations.visual.eligible === false &&
    returned.story.items.filter(item => item.receipt.decision.events.some(row => row.payload.ferryWitness !== undefined)).length === 1 &&
    canonical(findStory(returned, oldKey)) === canonical(oldStory) && canonical(findMemory(returned, oldKey)) === canonical(oldMemory),
    { revision: returned.revision, visualReason: returned.integrations.visual.reason });

  phase = 'new-direct-clear-witness';
  const newTalk = await offered(action => action.id === 'talk:npc_cenjiu:obstacle_rockslide');
  const current = await snapshot('experience-r10-clear-talk'), newKey = newTalk.body.receipt.idempotencyKey;
  const newWitness = ferryEvent(newTalk.body.receipt).payload.ferryWitness, newMemory = findMemory(current, newKey);
  await page.getByTestId('r05-memories').locator('summary').click();
  const oldCard = page.locator(`[data-memory-turn="${oldKey}"]`), newCard = page.locator(`[data-memory-turn="${newKey}"]`);
  await oldCard.waitFor(); await newCard.waitFor(); await capture('both-historical-witnesses');
  const newProse = newTalk.body.narrative.text;
  await check('A new same-place clear talk gives current clear prose, qualified past memory and two distinct historical cards',
    newWitness.ferryState === 'clear' && newWitness.observedAtMinute === newTalk.body.receipt.clockMinute &&
    newWitness.atRevision === current.revision && newProse.startsWith('岑九望了望岸边：这次见到的船，已不再搁浅。') &&
    newProse.includes('岑九在芦花渡与你交谈时，看见渡船仍搁在浅处。') &&
    (newProse.includes('这段旧记忆不能再当作眼前的事实') || newProse.includes('那是当时的情形，不能据此断言眼下未变')) &&
    newMemory.title === '渡口交谈 · 当时已脱浅' && canonical(findMemory(current, oldKey)) === canonical(oldMemory) &&
    canonical(findStory(current, oldKey)) === canonical(oldStory) &&
    (await oldCard.textContent()).includes('当时仍搁浅') && (await newCard.textContent()).includes('当时已脱浅'),
    { revision: current.revision, oldTurnId: oldKey, newTurnId: newKey, currentProseSha256: hash(newProse) });
  await page.waitForFunction(({ key, prose }) => [...document.querySelectorAll('[data-reading-id]')]
    .some(row => row.getAttribute('data-reading-id') === key && row.textContent.replace(/\s+/g, '').includes(prose.replace(/\s+/g, ''))),
    { key: newKey, prose: newProse });

  phase = 'reload-and-original-request-replay';
  await page.reload(); await atRevision(current.revision);
  const reloaded = await snapshot('experience-r10-reloaded');
  const replay = await request(oldTalk.route, oldTalk.request);
  const recovered = await request(game + '/receipts/' + oldKey), afterReplay = await read();
  await check('Reload and the exact old request retry retain the old receipt/prose and do not advance or reclassify the world',
    canonical(findMemory(reloaded, oldKey)) === canonical(oldMemory) && canonical(findMemory(reloaded, newKey)) === canonical(newMemory) &&
    canonical(replay.receipt) === canonical(oldTalk.body.receipt) && replay.narrative.text === oldTalk.body.narrative.text &&
    recovered.status === 'confirmed' && canonical(recovered.receipt) === canonical(oldTalk.body.receipt) &&
    afterReplay.revision === current.revision && canonical(findStory(afterReplay, oldKey)) === canonical(oldStory) &&
    await page.getByTestId('r05-memories').count() === 1,
    { oldRevision: 1, currentRevision: current.revision, receiptSha256: hash(canonical(replay.receipt)), proseSha256: hash(replay.narrative.text) });

  phase = 'foreign-cookie-boundary';
  other = await browser.newContext();
  const anonymous = await other.request.get(origin + game + '/experience');
  assert.equal(anonymous.status(), 401);
  const guest = await other.request.post(origin + '/api/auth/guest', { data: {}, headers: { origin } });
  assert.ok(guest.ok(), await guest.text());
  const denied = [];
  for (const path of [game + '/experience', game + '/story', game + '/receipts/' + oldKey]) {
    const response = await other.request.get(origin + path), body = await response.text();
    denied.push({ endpoint: path.replace(saveId, '<save>').replace(oldKey, '<old-key>'), status: response.status(), bodySha256: hash(body) });
    assert.equal(response.status(), 404); assert(!body.includes('ferryWitness') && !body.includes('integrations'));
  }
  const deniedWrite = await other.request.post(origin + oldTalk.route, { data: oldTalk.request, headers: { origin } });
  await check('A separate real guest cookie cannot read either provider, old story/receipt or replay the owner action',
    deniedWrite.status() === 404 && (await read()).revision === current.revision,
    { unauthenticatedStatus: anonymous.status(), foreignReads: denied, foreignRetryStatus: deniedWrite.status() },
    'real separate browser cookie jar + native guest auth + authenticated HTTP + owned PostgreSQL');
  await check('The opted-in main page reads integrated snapshots and has no uncaught browser errors',
    reads.length > 0 && reads.every(path => path.endsWith('/experience')) && errors.length === 0,
    { pageReadPaths: reads.map(path => path.replace(saveId, '<save>')), errors });
  report.status = 'PASS';
} catch (error) {
  report.status = 'FAIL'; report.error = String(error); report.errorStack = error?.stack; process.exitCode = 1;
  try { await capture('failure'); } catch {}
} finally {
  try { await page.evaluate(() => { for (const release of window.r06ReleaseDecodes ?? []) release(); }); } catch {}
  report.completedAt = new Date().toISOString(); await saveReport();
  if (other) await other.close(); await context.close(); await browser.close();
  console.log(JSON.stringify({ status: report.status, checks: checks.length, phase, error: report.error }));
}
