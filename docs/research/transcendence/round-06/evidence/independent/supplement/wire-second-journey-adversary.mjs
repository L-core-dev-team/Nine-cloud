#!/usr/bin/env node
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { readFileSync, writeFileSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
const base = resolve(import.meta.dirname), workspace = resolve(base, '../..');
const sha = value => createHash('sha256').update(value).digest('hex');
const paths = { main: resolve(workspace, 'Nine-cloud-r06-independent/apps/web/src/experience-client.ts'),
  genesis: resolve(workspace, 'Nine-cloud-Genesis-r06/packages/runtime-r06/index.mjs'),
  visual: resolve(workspace, 'Nine-cloud-Yingjie-r06/packages/runtime-r06/index.mjs') };
const expected = { main: '19ed446b0a327cf3648806a64112802e9ab4f3c728632075ddc71d312b177fd0',
  genesis: '49778ca520d38da3082d38ca80d827340e18dfbc3ced4d809033241c9acbbd6d',
  visual: 'bbbcbd185c5ae358812633fc134d038aa549d727deac933e6314f33759cb50a6' };
const fingerprint = () => Object.fromEntries(Object.entries(paths).map(([name, path]) => [name, sha(readFileSync(path))]));
const report = { agent: '/root/r06_adversary', level: 'SECOND_REAL_BROWSER_WIRE_DERIVED_PROVIDER_AND_CLIENT_COMPONENT',
  startedAt: new Date().toISOString(), node: process.version, testSha256: sha(readFileSync(import.meta.filename)), cases: [],
  limitations: ['The second actual browser journey belongs to /root/r06_publication, not this agent.',
    'Both contradictory prose variants are deliberate test mutations; no original receipt or world view is changed.',
    'Component/provider transformation and validation only; no new authenticated HTTP, PG transaction or model call.'] };
function check(name, action) { const row = { name, status: 'RUNNING' }; report.cases.push(row);
  try { action(row); row.status = 'PASS'; } catch (error) { row.status = 'FAIL'; row.error = { name: error.name, message: error.message }; }
  console.log(JSON.stringify(row)); }
try {
  report.sourceBefore = fingerprint(); assert.deepEqual(report.sourceBefore, expected);
  assert.equal(execFileSync('git', ['rev-parse', 'HEAD'], { cwd: resolve(workspace, 'Nine-cloud-r06-independent'), encoding: 'utf8' }).trim(), '484fc551afb518f21834d0d8d1af7516b2ac2114');
  const [client, genesis, visual] = await Promise.all(Object.values(paths).map(path => import(pathToFileURL(path).href)));
  const [r8, r10] = [8, 10].map(revision => JSON.parse(readFileSync(resolve(base, `wire-second-r${String(revision).padStart(2, '0')}.json`), 'utf8')));
  report.fixtures = [8, 10].map(revision => { const file = `wire-second-r${String(revision).padStart(2, '0')}.json`; return { file, sha256: sha(readFileSync(resolve(base, file))) }; });
  const reproject = raw => { const { integrations: _unused, ...core } = structuredClone(raw);
    return { ...core, integrations: { genesis: genesis.projectExperience(core, core.identity), visual: visual.projectVisual(core, core.identity) } }; };
  const memory = (wire, revision) => wire.integrations.genesis.memories.find(item => item.revision === revision);
  const receiptHashes = wire => wire.story.items.map(item => sha(JSON.stringify(item.receipt)));
  check('Actual second journey contains both distinct historical witnesses; opposite late prose cannot swap their meanings', row => {
    assert.deepEqual(reproject(r10).integrations, r10.integrations); client.readExperience(r10, r10.identity.saveId);
    assert.equal(memory(r10, 1).title, '渡口交谈 · 当时仍搁浅'); assert.equal(memory(r10, 10).title, '渡口交谈 · 当时已脱浅');
    const changed = structuredClone(r10);
    const old = changed.story.items.find(item => item.receipt.resultingRevision === 1);
    const recent = changed.story.items.find(item => item.receipt.resultingRevision === 10);
    old.text = '反向迟到正文：最初见到的渡船已经脱浅。'; old.source = 'model';
    recent.text = '反向迟到正文：清障后新见到的船仍然搁浅。'; recent.source = 'model';
    const actual = reproject(changed); client.readExperience(actual, actual.identity.saveId);
    assert.deepEqual(receiptHashes(actual), receiptHashes(r10)); assert.deepEqual(actual.view, r10.view);
    assert.deepEqual(memory(actual, 1), memory(r10, 1)); assert.deepEqual(memory(actual, 10), memory(r10, 10));
    row.titles = [memory(actual, 1).title, memory(actual, 10).title]; row.memoryWindow = actual.integrations.genesis.memoryWindow;
    row.originalReceiptsUnchanged = true;
  });
  check('Actual second R8 clear visual and old aground memorial both survive contrary prose for the whole story page', row => {
    assert.deepEqual(reproject(r8).integrations, r8.integrations); client.readExperience(r8, r8.identity.saveId);
    const changed = structuredClone(r8);
    for (const item of changed.story.items) { item.text = '反向测试正文：落石尚在，不能确认已清障。'; item.source = 'model'; }
    const actual = reproject(changed); client.readExperience(actual, actual.identity.saveId);
    assert.deepEqual(receiptHashes(actual), receiptHashes(r8)); assert.deepEqual(actual.integrations.visual, r8.integrations.visual);
    assert.equal(actual.integrations.visual.frame.cleared, true); assert.deepEqual(memory(actual, 1), memory(r8, 1));
    row.revision = 8; row.visualReason = actual.integrations.visual.reason; row.oldTitle = memory(actual, 1).title;
  });
  report.status = report.cases.length === 2 && report.cases.every(row => row.status === 'PASS') ? 'PASS' : 'FAIL';
} catch (error) { report.status = 'SETUP_OR_CONTROL_FAILED'; report.error = { name: error.name, message: error.message, stack: error.stack }; }
finally {
  report.sourceAfter = fingerprint(); report.sourceStable = JSON.stringify(report.sourceBefore) === JSON.stringify(report.sourceAfter);
  if (!report.sourceStable) report.status = 'SOURCE_CHANGED'; report.completedAt = new Date().toISOString();
  writeFileSync(resolve(base, 'wire-second-journey-result.json'), JSON.stringify(report, null, 2) + '\n');
  console.log(JSON.stringify({ status: report.status, cases: report.cases.length, sourceStable: report.sourceStable, error: report.error }));
  if (report.status !== 'PASS') process.exitCode = 1;
}
