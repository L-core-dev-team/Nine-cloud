import { readFile, writeFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { createHash } from 'node:crypto';
import { stripTypeScriptTypes } from 'node:module';

const [sourcePath, outputPath] = process.argv.slice(2);
if (!sourcePath || !outputPath) throw Error('usage: node client-boundaries-probe.mjs SOURCE_TS OUTPUT_JSON');
const root = resolve(process.env.R05_MAIN_CHECKOUT ?? process.cwd());
const source = await readFile(resolve(sourcePath), 'utf8');
const contracts = pathToFileURL(resolve(root, 'packages/contracts/dist/index.js')).href;
const js = stripTypeScriptTypes(source, { mode: 'strip' }).replace("from '@jiuxiao/contracts'", `from '${contracts}'`);
const { readExperience } = await import('data:text/javascript;base64,' + Buffer.from(js).toString('base64'));
const fixtures = await Promise.all(['r0', 'r1-unobserved', 'r2-blocked', 'r4-cleared'].map(async id =>
  JSON.parse(await readFile(resolve(root, `apps/web/src/test-fixtures/experience-r05/fixture-${id}-experience.json`), 'utf8'))));
const [r0, r1, r2, r4] = fixtures;
const rows = [];
function check(name, value, expected) {
  let actual = 'accept', error = null;
  try { readExperience(value, r0.identity.saveId); } catch (caught) { actual = 'reject'; error = caught.message; }
  rows.push({ name, expected, actual, passed: actual === expected, error });
}
for (const [i, value] of fixtures.entries()) check('captured-valid-' + [0, 1, 2, 4][i], value, 'accept');
const typed = structuredClone(r0); typed.integrations.genesis.opportunities.find(item => item.intent).intent.payload.quantity = 999;
check('typed-payload-replaced', typed, 'reject');
const preview = structuredClone(r2); preview.integrations.genesis.memories[0].textPreview = '凭空获得了一件新物品。';
check('preview-invented', preview, 'reject');
const sourceIdentity = structuredClone(r2); sourceIdentity.integrations.genesis.memories[0].source.identity.saveId = 'game-' + 'b'.repeat(64);
check('memory-source-save-replaced', sourceIdentity, 'reject');
const sourceEvent = structuredClone(r2); sourceEvent.integrations.genesis.memories[0].source.events[0].eventId = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa';
check('memory-source-event-replaced', sourceEvent, 'reject');
const unsupported = structuredClone(r1); unsupported.integrations.visual = structuredClone(r2.integrations.visual);
unsupported.integrations.visual.sourceRevision = unsupported.revision;
unsupported.integrations.visual.frame.gameMinute = unsupported.view.sceneSpec.stand.gameMinute;
unsupported.integrations.visual.frame.sublocationId = unsupported.view.sceneSpec.stand.sublocationId;
unsupported.integrations.visual.frame.sun = { altitudeDeg: unsupported.view.sceneSpec.light.sun.altitudeDeg, azimuthDeg: unsupported.view.sceneSpec.light.sun.azimuthDeg };
check('blocked-picture-with-no-current-witness', unsupported, 'reject');
const missingFlock = structuredClone(r2); missingFlock.integrations.visual.layers = [];
check('blocked-flock-missing', missingFlock, 'reject');
const oldFlock = structuredClone(r4); oldFlock.integrations.visual.layers = structuredClone(r2.integrations.visual.layers);
check('cleared-old-flock', oldFlock, 'reject');
const report = { scope: 'Frontend parser component replay of actual captured public packets; no HTTP/DB/browser in this probe',
  sourceSha256: createHash('sha256').update(source).digest('hex'), probeSha256: createHash('sha256').update(await readFile(import.meta.filename)).digest('hex'),
  count: rows.length, passed: rows.filter(row => row.passed).length, failed: rows.filter(row => !row.passed).length, rows };
await writeFile(resolve(outputPath), JSON.stringify(report, null, 2) + '\n');
console.log(JSON.stringify({ sourceSha256: report.sourceSha256, passed: report.passed, failed: report.failed, outputPath }));
process.exitCode = report.failed ? 1 : 0;
