import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { once } from 'node:events';
import { writeFile } from 'node:fs/promises';
import { setTimeout as delay } from 'node:timers/promises';
import { chromium } from 'playwright';

const origin = 'http://127.0.0.1:' + (process.env.N3_PLAY_PORT ?? 18974);
const sessionSecret = 'n3-e2e-test-secret-never-used-outside-loopback';
let host;
async function boot(mode, protocol = 'json-prose-v1') {
  host = spawn(process.execPath, ['scripts/narrative-n3/play.mjs'], {
    env: { ...process.env, JIUXIAO_NARRATIVE_N3: mode, JIUXIAO_N3_DRAFT_PROTOCOL: protocol, N3_SESSION_SECRET: sessionSecret },
    stdio: ['ignore', 'pipe', 'pipe', 'ipc'], windowsHide: true,
  });
  let log = '';
  host.stdout.on('data', line => { log += line; });
  host.stderr.on('data', line => { log += line; });
  for (let attempt = 0; attempt < 120; attempt++) {
    if (host.exitCode !== null) break;
    if (await fetch(origin + '/ready').then(r => r.ok, () => false)) return;
    await delay(100);
  }
  throw Error('Host unavailable: ' + log);
}
async function stop() {
  if (!host || host.exitCode !== null) return;
  const exited = once(host, 'exit');
  host.send('stop');
  await exited;
}

let browser;
const rows = [];
try {
  await boot('fixture-n3');
  browser = await chromium.launch(process.env.PLAYWRIGHT_BROWSER_EXECUTABLE
    ? { executablePath: process.env.PLAYWRIGHT_BROWSER_EXECUTABLE } : {});
  const page = await browser.newPage({ acceptDownloads: true });
  const errors = [];
  page.on('pageerror', error => errors.push(error.message));
  await page.goto(origin);
  await page.getByRole('button', { name: '开始新存档' }).click();
  await page.waitForFunction(() => document.getElementById('location').textContent.includes('修订 0'));

  async function latest() {
    return page.evaluate(async () => {
      const save = sessionStorage.getItem('n3-active-save');
      const game = await fetch('/api/games/' + save).then(r => r.json());
      const receipt = game.latestReceipt;
      const url = '/api/games/' + save + '/narrative/n3/' + receipt.idempotencyKey;
      return { save, receipt, url, view: await fetch(url).then(r => r.json()) };
    });
  }
  async function acted(step, revision, click) {
    if (click) await page.getByRole('button', { name: step, exact: true }).click();
    else {
      await page.getByRole('textbox', { name: '行动', exact: true }).fill(step);
      await page.getByRole('button', { name: '提交', exact: true }).click();
    }
    await page.waitForFunction(value => document.getElementById('location').textContent.endsWith('修订 ' + value), revision);
    await page.waitForFunction(() => document.getElementById('status').textContent === 'PUBLISHED');
    const result = await latest();
    assert.equal(result.receipt.resultingRevision, revision);
    assert.equal(result.view.binding.afterRevision, revision);
    assert.deepEqual(result.view.scope, { worldId: 'world_jiuxiao', sceneId: result.view.visual.placeId,
      narrativeTaskId: result.view.binding.turnId });
    assert.equal(result.view.visual.integration, 'NOT_INTEGRATED');
    assert.equal(result.view.artifact.source, 'offline-fixture');
    assert.ok((await page.locator('#prose').textContent()).includes('离线叙事夹具'));
    rows.push({ revision, eventTypes: result.receipt.decision.events.map(event => event.type),
      deliveryState: result.view.state, renderedHash: result.view.artifact.renderedHash });
    return result;
  }
  const first = await acted('观察渡船', 1);
  await acted('拾取避水符', 2, true);
  await acted('去渡口作业位', 3);
  await acted('使用避水符在渡口作业位', 4);
  const fight = await acted('赶走灰羽鸦', 5, true);
  assert.ok(fight.receipt.decision.events.some(event => event.type === 'combat.resolved'));
  await acted('返回芦花渡', 6, true);
  const last = await acted('对岑九说：这石头怎么办', 7);
  assert.ok(last.view.artifact.renderEvidence.length > 0);
  const earlier = await page.evaluate(path => fetch(path).then(r => r.json()), first.url);
  assert.equal(earlier.isCurrent, false);
  assert.equal(earlier.visual, null);
  await page.reload();
  await page.waitForFunction(() => document.getElementById('status').textContent === 'PUBLISHED');
  assert.equal((await latest()).view.artifact.renderedHash, last.view.artifact.renderedHash);

  const [download] = await Promise.all([page.waitForEvent('download'), page.getByRole('button', { name: '导出卷宗' }).click()]);
  assert.equal(download.suggestedFilename(), 'jiuxiao-n3-archive.json');
  page.once('dialog', dialog => dialog.accept());
  await page.getByRole('button', { name: '清空叙事卷宗' }).click();
  await page.waitForFunction(() => document.getElementById('status').textContent === '卷宗已清空。');
  assert.equal(await page.evaluate(path => fetch(path).then(r => r.status), last.url), 404);
  const saved = await page.evaluate(id => fetch('/api/games/' + id).then(r => r.json()), last.save);
  assert.equal(saved.save.revision, 7);

  await stop();
  await boot('off');
  const rollback = await page.evaluate(async (id) => {
    const path = '/api/games/' + id;
    const sent = await fetch(path + '/turns', { method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ text: '细察渡船', expectedRevision: 7, idempotencyKey: crypto.randomUUID() }) });
    const result = await sent.json();
    const n3 = await fetch(path + '/narrative/n3/archive');
    return { body: result, ns: n3.status };
  }, last.save);
  assert.equal(rollback.body.status, 'accepted');
  assert.equal(rollback.body.receipt.resultingRevision, 8);
  assert.equal(rollback.body.presentation, undefined);
  assert.equal(rollback.ns, 404);
  assert.equal(rollback.body.narrative.source, 'deterministic');

  await stop();
  await boot('fixture-n1r', 'plain-text-v1');
  await page.reload();
  await page.waitForFunction(() => document.getElementById('location').textContent.endsWith('修订 8'));
  const control = await acted('对岑九说：不要去望气台', 9);
  assert.equal(control.view.binding.narrativePolicyVersion, 'n3-policy-v2/N1-R/0000/plain-text-v1');
  assert.ok(control.view.factualFeedback.some(line => line.includes('拒绝')));
  assert.deepEqual(errors, []);
  if (process.env.N3_E2E_EVIDENCE_FILE) await writeFile(process.env.N3_E2E_EVIDENCE_FILE,
    JSON.stringify({ rows, refresh: 'PASS', export: 'PASS', erase: 'PASS', disabledRestart: 'PASS', rollbackRevision: 8, n1rPlainText: 'PASS' }, null, 2), { flag: 'wx' });
  console.log('N3 browser E2E passed: N3 and N1-R on signed-rule turns, refresh, export, erase, and rollback on the same save.');
} finally {
  await browser?.close();
  await stop();
}
