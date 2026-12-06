#!/usr/bin/env node
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { readFileSync, writeFileSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';

const base = resolve(import.meta.dirname), workspace = resolve(base, '../..');
const roots = { main: resolve(workspace, 'Nine-cloud-r06-independent'),
  genesis: resolve(workspace, 'Nine-cloud-Genesis-r06'), visual: resolve(workspace, 'Nine-cloud-Yingjie-r06') };
const pins = {
  main: { head: '484fc551afb518f21834d0d8d1af7516b2ac2114', file: 'apps/web/src/experience-client.ts', sha256: '19ed446b0a327cf3648806a64112802e9ab4f3c728632075ddc71d312b177fd0' },
  genesis: { head: '2b3acd5adfbb492214fcd0317b6b89e19a11984d', file: 'packages/runtime-r06/index.mjs', sha256: '49778ca520d38da3082d38ca80d827340e18dfbc3ced4d809033241c9acbbd6d' },
  visual: { head: '5b1e4485477211474992f8b85173d5083333b94c', file: 'packages/runtime-r06/index.mjs', sha256: 'bbbcbd185c5ae358812633fc134d038aa549d727deac933e6314f33759cb50a6' },
};
const hash = value => createHash('sha256').update(value).digest('hex');
const hashObject = value => hash(JSON.stringify(value));
function fingerprint() { return Object.fromEntries(Object.entries(pins).map(([key, pin]) => [key, {
  head: execFileSync('git', ['rev-parse', 'HEAD'], { cwd: roots[key], encoding: 'utf8' }).trim(),
  entrySha256: hash(readFileSync(resolve(roots[key], pin.file))) }])); }
const report = { agent: '/root/r06_adversary', level: 'CAPTURED_REAL_HTTP_WIRE_DERIVED_PROVIDER_AND_ACTUAL_CLIENT_COMPONENT',
  startedAt: new Date().toISOString(), node: process.version, testSha256: hash(readFileSync(import.meta.filename)),
  pins, cases: [], limitations: ['Original HTTP captures were acquired by /root/r06_publication; this agent did not perform that browser journey.',
    'Contradictory/null prose variants are explicit test mutations of captured public wire, not responses observed from the real backend.',
    'Receipts, public world state, rule identity, revision and authorized actions remain unchanged in every prose mutation.',
    'The cursor handles world revision admission only; accepting an equal-revision response does not itself prove UI text loss.'] };
function check(name, operation) { const row = { name, status: 'RUNNING' }; report.cases.push(row);
  try { operation(row); row.status = 'PASS'; } catch (error) { row.status = 'FAIL'; row.error = { name: error.name, message: error.message }; }
  console.log(JSON.stringify(row)); }
try {
  report.before = fingerprint();
  for (const [key, pin] of Object.entries(pins)) {
    assert.equal(report.before[key].head, pin.head); assert.equal(report.before[key].entrySha256, pin.sha256);
  }
  const [client, genesis, visual] = await Promise.all(Object.entries(pins).map(([key, pin]) => import(pathToFileURL(resolve(roots[key], pin.file)).href)));
  const originals = [1, 9, 11].map(revision => { const path = resolve(base, `wire-original-r${String(revision).padStart(2, '0')}.json`);
    const raw = readFileSync(path); return { path, sha256: hash(raw), value: JSON.parse(raw) }; });
  report.fixtures = originals.map(row => ({ file: row.path, sha256: row.sha256, revision: row.value.revision }));
  const [r1, r9, r11] = originals.map(row => row.value), saveId = r1.identity.saveId;
  const reproject = raw => { const copy = structuredClone(raw); const { integrations: _ignored, ...core } = copy;
    return { ...core, integrations: { genesis: genesis.projectExperience(core, core.identity), visual: visual.projectVisual(core, core.identity) } }; };
  const receiptHashes = value => value.story.items.map(item => [item.receipt.idempotencyKey, hashObject(item.receipt)]);
  const memoryAt = (value, revision) => value.integrations.genesis.memories.find(row => row.revision === revision);
  check('Locked providers reproduce all three captured integrations and the actual client accepts them', row => {
    for (const value of [r1, r9, r11]) {
      assert.deepEqual(reproject(value).integrations, value.integrations);
      assert.equal(client.readExperience(value, saveId).revision, value.revision);
    }
    assert.equal(memoryAt(r1, 1).title, '渡口交谈 · 当时仍搁浅');
    assert.deepEqual(memoryAt(r9, 1), memoryAt(r1, 1));
    assert.equal(r9.integrations.visual.eligible, true); assert.equal(r9.integrations.visual.frame.cleared, true);
    row.validatedRevisions = [1, 9, 11]; row.oldMemoryUnchangedAtR9 = true;
  });
  check('Contradictory late prose at R1 cannot rewrite its aground witness inside the current R9 clear view', row => {
    const changed = structuredClone(r9), item = changed.story.items.find(item => item.receipt.resultingRevision === 1);
    item.text = '迟到的测试正文声称：那次交谈时船早已脱浅，旧搁浅见证不存在。'; item.source = 'model';
    const actual = reproject(changed), parsed = client.readExperience(actual, saveId);
    assert.deepEqual(receiptHashes(actual), receiptHashes(r9)); assert.deepEqual(actual.view, r9.view);
    assert.deepEqual(memoryAt(actual, 1), memoryAt(r9, 1)); assert.deepEqual(actual.integrations.visual, r9.integrations.visual);
    assert.deepEqual(parsed.integrations.visual.frame, r9.integrations.visual.frame);
    row.mutation = { revision: 1, text: item.text, source: item.source };
    row.oldTitle = memoryAt(actual, 1).title; row.currentVisual = actual.integrations.visual.reason;
  });
  check('Opposing prose for every stored story does not alter public opportunities, R1 witness or current clear visual', row => {
    const changed = structuredClone(r9);
    for (const item of changed.story.items) { item.text = '反向测试正文：渡槽仍被落石堵住，眼下并未清障。'; item.source = 'model'; }
    const actual = reproject(changed); client.readExperience(actual, saveId);
    assert.deepEqual(receiptHashes(actual), receiptHashes(r9)); assert.deepEqual(actual.view, r9.view);
    assert.deepEqual(actual.integrations.genesis.opportunities, r9.integrations.genesis.opportunities);
    assert.deepEqual(memoryAt(actual, 1), memoryAt(r9, 1)); assert.deepEqual(actual.integrations.visual, r9.integrations.visual);
    writeFileSync(resolve(base, 'wire-r09-opposing-prose.json'), JSON.stringify(actual, null, 2) + '\n');
    row.changedTextRows = actual.story.items.length; row.currentVisual = actual.integrations.visual.reason;
  });
  check('R11 clear witness ignores opposing prose while the real bounded omission of R1 remains explicit', row => {
    const changed = structuredClone(r11), item = changed.story.items.find(item => item.receipt.resultingRevision === 11);
    assert.ok(item); item.text = '迟到的反向测试正文：这次船仍搁浅，清障从未发生。'; item.source = 'model';
    const actual = reproject(changed); client.readExperience(actual, saveId);
    assert.deepEqual(receiptHashes(actual), receiptHashes(r11));
    assert.deepEqual(memoryAt(actual, 11), memoryAt(r11, 11)); assert.equal(memoryAt(actual, 11).title, '渡口交谈 · 当时已脱浅');
    assert.equal(memoryAt(r11, 1), undefined); assert.equal(memoryAt(actual, 1), undefined);
    assert.ok(actual.story.items.some(item => item.receipt.resultingRevision === 1));
    assert.deepEqual(actual.integrations.genesis.memoryWindow, r11.integrations.genesis.memoryWindow);
    row.newTitle = memoryAt(actual, 11).title; row.memoryWindow = actual.integrations.genesis.memoryWindow;
    row.r1FullStoryStillPresent = true;
  });
  check('Actual client admits both equal-revision publication directions; world rollback and ownership epoch checks remain separate', row => {
    const changed = structuredClone(r9), item = changed.story.items.find(item => item.receipt.resultingRevision === 9);
    item.text = null; item.source = null; const nullWire = reproject(changed);
    const empty = client.readExperience(nullWire, saveId), published = client.readExperience(r9, saveId);
    const positive = client.createExperienceCursor(), reverse = client.createExperienceCursor();
    assert.equal(positive.accept(positive.begin(), empty), true); assert.equal(positive.accept(positive.begin(), published), true);
    assert.equal(reverse.accept(reverse.begin(), published), true); assert.equal(reverse.accept(reverse.begin(), empty), true);
    assert.equal(reverse.accept(reverse.begin(), client.readExperience(r1, saveId)), false);
    const oldTicket = reverse.begin(); reverse.invalidate(); assert.equal(reverse.accept(oldTicket, published), false);
    assert.deepEqual(empty.view, published.view); assert.equal(empty.integrations.visual.token, published.integrations.visual.token);
    writeFileSync(resolve(base, 'wire-r09-null-latest.json'), JSON.stringify(nullWire, null, 2) + '\n');
    row.nullThenPublishedAccepted = true; row.publishedThenNullAccepted = true;
    row.classification = 'CURSOR_ADMISSION_IS_NOT_UI_OVERWRITE; actual CloudGame merge path requires separate observation';
  });
  report.status = report.cases.length === 5 && report.cases.every(row => row.status === 'PASS') ? 'PASS' : 'FAIL';
} catch (error) { report.status = 'SETUP_OR_CONTROL_FAILED'; report.error = { name: error.name, message: error.message, stack: error.stack }; }
finally {
  report.after = fingerprint(); report.sourceStable = JSON.stringify(report.before) === JSON.stringify(report.after);
  if (!report.sourceStable) report.status = 'SOURCE_CHANGED'; report.completedAt = new Date().toISOString();
  writeFileSync(resolve(base, 'wire-provider-result.json'), JSON.stringify(report, null, 2) + '\n');
  console.log(JSON.stringify({ status: report.status, cases: report.cases.length, sourceStable: report.sourceStable, error: report.error }));
  if (report.status !== 'PASS') process.exitCode = 1;
}
