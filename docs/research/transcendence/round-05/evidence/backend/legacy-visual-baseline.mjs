import assert from 'node:assert/strict';
import { spawn, execFileSync } from 'node:child_process';
import { createWriteStream } from 'node:fs';
import { readFile, writeFile, mkdir } from 'node:fs/promises';
import { createRequire } from 'node:module';
import { join, resolve, isAbsolute } from 'node:path';

const [repoArg, outArg, browserConfig] = process.argv.slice(2);
assert.ok(repoArg && outArg && browserConfig && [repoArg, outArg, browserConfig].every(isAbsolute));
const repo = resolve(repoArg), out = resolve(outArg);
const git = (...args) => execFileSync('git', args, { cwd: repo, encoding: 'utf8' }).trim();
assert.equal(git('rev-parse', 'HEAD'), '79dedeeac185d84abdf39c21a492ed048fbd87fd');
assert.equal(git('status', '--porcelain'), '');
await mkdir(out);
const report = { status: 'RUNNING', startedAt: new Date().toISOString(),
  source: { commit: git('rev-parse', 'HEAD'), tree: git('rev-parse', 'HEAD^{tree}'), clean: true },
  browser: null, externalModel: 'NOT_RUN', generatedImage: 'NOT_RUN', http: [], errors: [] };
const osEnvironment = Object.fromEntries(Object.entries(process.env).filter(([key]) =>
  /^(PATH|HOME|TMPDIR|TMP|TEMP|LD_LIBRARY_PATH|FONTCONFIG_PATH)$/i.test(key)));
const log = createWriteStream(join(out, 'owned-host.log'));
const host = spawn(process.execPath, [join(repo, 'scripts/dev/transcendence-r02.mjs'), '--serve', join(out, 'host')], {
  cwd: repo, env: { ...osEnvironment, NODE_ENV: 'test', JIUXIAO_TEST_PG_BIN: process.env.JIUXIAO_TEST_PG_BIN },
  stdio: ['ignore', 'pipe', 'pipe'], detached: true,
});
host.stdout.pipe(log, { end: false }); host.stderr.pipe(log, { end: false });
let hostDone = false;
const hostExited = new Promise(resolve => host.once('exit', (code, signal) => { hostDone = true; resolve({ code, signal }); }));
let browser, context, page;
const origin = 'http://127.0.0.1:15175';
try {
  await new Promise((resolve, reject) => {
    let text = '';
    const timer = setTimeout(() => reject(Error('OWNED_HOST_START_TIMEOUT')), 45_000);
    const check = bytes => { text += bytes; if (text.includes('Isolated R02 candidate:')) { clearTimeout(timer); resolve(); } };
    host.stdout.on('data', check);
    host.once('error', error => { clearTimeout(timer); reject(error); });
    hostExited.then(() => { clearTimeout(timer); reject(Error('OWNED_HOST_EXITED_BEFORE_READY')); });
  });
  const require = createRequire(join(repo, 'package.json'));
  const { chromium } = require('playwright');
  const config = JSON.parse(await readFile(browserConfig, 'utf8'));
  // Same-origin UI/API needs ordinary browser origin checks. The serverless
  // package's permissive CORS flag is unnecessary for this verification.
  const browserArgs = config.args.filter(arg => arg !== '--disable-web-security');
  report.removedBrowserArgs = ['--disable-web-security'];
  browser = await chromium.launch({ executablePath: config.executablePath, args: browserArgs, headless: true });
  console.log('Browser launched');
  report.browser = browser.version();
  context = await browser.newContext({ viewport: { width: 1280, height: 900 } });
  await context.addInitScript(() => localStorage.setItem('jx.tianguang.quality', 'webgl2'));
  page = await context.newPage(); page.setDefaultTimeout(20_000);
  page.on('pageerror', error => report.errors.push(error.message));
  page.on('response', response => {
    const path = new URL(response.url()).pathname;
    if (path.startsWith('/api/auth/') || path.startsWith('/tianguang/loc_wangqitai/')) {
      report.http.push({ method: response.request().method(), path, status: response.status(),
        origin: response.request().headers().origin ?? null });
    }
  });
  await page.goto(origin + '/new?scene.tianguang=1');
  console.log('New-game UI loaded');
  await page.getByRole('button', { name: '下一步' }).click();
  await page.getByRole('button', { name: '下一步' }).click();
  const creating = page.waitForResponse(response => response.request().method() === 'POST' && new URL(response.url()).pathname === '/api/games');
  await page.getByTestId('create-server-game').click();
  const creation = await creating;
  assert.ok(creation.ok());
  const created = await creation.json();
  console.log('Real guest and game created');
  assert.equal(created.save.ruleVersion, 'prologue-v1.2-transcendence-r02-candidate');
  const game = '/api/games/' + created.save.saveId;
  await page.getByTestId('tianguang-scene').waitFor();
  await page.getByTestId('p2-action-input').fill('去望气台');
  const turning = page.waitForResponse(response => response.request().method() === 'POST' && new URL(response.url()).pathname === game + '/turns');
  await page.getByTestId('p2-submit-action').click();
  const turnResponse = await turning;
  assert.ok(turnResponse.ok());
  const turn = await turnResponse.json();
  console.log('Real move returned', turn.status);
  assert.equal(turn.status, 'accepted');
  assert.equal(turn.receipt.resultingRevision, 1);
  const scene = page.locator('[data-testid="tianguang-scene"][data-place="loc_wangqitai"][data-revision="1"][data-tier="T1"]');
  await scene.waitFor({ timeout: 60_000 });
  console.log('Unobserved Wangqitai rendered at T1');
  const viewResponse = await context.request.get(origin + game + '/view'); assert.ok(viewResponse.ok());
  const view = await viewResponse.json();
  assert.equal(view.place.id, 'loc_wangqitai');
  assert.equal(view.revision, 1);
  assert.deepEqual(view.knownFacts, []);
  assert.deepEqual(view.currentFacts, []);
  assert.equal(view.currentObservation, null);
  assert.equal(view.sceneSpec.clearance, false);
  assert.deepEqual(view.sceneSpec.anchors.filter(anchor => anchor.kind === 'fact'), []);
  await page.waitForFunction(() => {
    const image = document.querySelector('[data-testid="tianguang-scene"] img.tg-plate');
    return image?.complete && image.naturalWidth > 0;
  });
  const dom = await scene.evaluate(element => ({
    place: element.dataset.place, revision: element.dataset.revision, tier: element.dataset.tier,
    camera: element.dataset.camera, quality: element.dataset.quality,
    plates: [...element.querySelectorAll('img.tg-plate')].map(image => ({
      path: new URL(image.src).pathname, complete: image.complete, width: image.naturalWidth,
      height: image.naturalHeight, visibility: getComputedStyle(image).visibility,
    })),
    factAnchors: [...element.querySelectorAll('[data-anchor-object]')].map(node => node.dataset.anchorObject),
    canvases: [...element.querySelectorAll('canvas')].map(canvas => ({ width: canvas.width, height: canvas.height })),
  }));
  assert.equal(dom.tier, 'T1');
  assert.equal(dom.plates[0]?.path, '/tianguang/loc_wangqitai/approach.webp');
  assert.equal(dom.plates[0]?.visibility, 'visible');
  assert.deepEqual(dom.factAnchors, []);
  report.finding = { status: 'REPRODUCED', scope: 'Real Chromium UI → HTTP → owned PostgreSQL, no observation action',
    ruleVersion: view.ruleVersion, saveId: view.saveId, revision: view.revision,
    publicWitness: { knownFacts: [], currentFacts: [], currentObservation: null, factAnchors: [] },
    rendered: dom,
    limitation: 'Shows that an unwitnessed state-specific base plate is rendered; it is not a universal information-flow proof or a production observation.' };
  await writeFile(join(out, 'view.json'), JSON.stringify(view, null, 2) + '\n');
  await writeFile(join(out, 'turn.json'), JSON.stringify(turn, null, 2) + '\n');
  await writeFile(join(out, 'dom.json'), JSON.stringify(dom, null, 2) + '\n');
  await writeFile(join(out, 'scene.html'), await scene.evaluate(element => element.outerHTML));
  await scene.screenshot({ path: join(out, 'unobserved-wangqitai-scene.png'), timeout: 15_000 });
  await page.screenshot({ path: join(out, 'unobserved-wangqitai-page.png'), fullPage: true, timeout: 15_000 });
  assert.deepEqual(report.errors, []);
  assert.equal(git('status', '--porcelain'), '');
  report.status = 'PASS';
} catch (error) {
  report.status = 'FAIL'; report.error = String(error); report.stack = error.stack;
  if (page) await page.screenshot({ path: join(out, 'failure.png'), fullPage: true, timeout: 5_000 }).catch(error => { report.screenshotError=String(error); });
  process.exitCode = 1;
} finally {
  await context?.close().catch(() => {}); await browser?.close().catch(() => {});
  if (!hostDone) host.kill('SIGINT');
  const killer = setTimeout(() => { if (!hostDone) process.kill(-host.pid, 'SIGKILL'); }, 10_000);
  report.hostExit = await hostExited; clearTimeout(killer);
  log.end();
  report.completedAt = new Date().toISOString();
  report.source.cleanAfter = git('status', '--porcelain') === '';
  try { report.ownedHostResult = JSON.parse(await readFile(join(out, 'host/host-result.json'), 'utf8')); } catch {}
  await writeFile(join(out, 'result.json'), JSON.stringify(report, null, 2) + '\n');
  console.log(JSON.stringify({ status: report.status, finding: report.finding?.status, browser: report.browser,
    hostExit: report.hostExit, sourceCleanAfter: report.source.cleanAfter, error: report.error }));
}
