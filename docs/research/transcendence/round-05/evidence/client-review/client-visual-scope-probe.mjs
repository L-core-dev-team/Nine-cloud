import { readFile, writeFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { createHash } from 'node:crypto';
import { stripTypeScriptTypes } from 'node:module';
const [sourcePath, outputPath] = process.argv.slice(2);
if (!sourcePath || !outputPath) throw Error('usage: node client-visual-scope-probe.mjs SOURCE_TS OUTPUT_JSON');
const root = resolve(process.env.R05_MAIN_CHECKOUT ?? process.cwd()), source = await readFile(resolve(sourcePath), 'utf8');
const js = stripTypeScriptTypes(source, { mode: 'strip' }).replace("from '@jiuxiao/contracts'",
  `from '${pathToFileURL(resolve(root, 'packages/contracts/dist/index.js')).href}'`);
const { readExperience } = await import('data:text/javascript;base64,' + Buffer.from(js).toString('base64'));
const fixture = async id => JSON.parse(await readFile(resolve(root, `apps/web/src/test-fixtures/experience-r05/fixture-${id}-experience.json`), 'utf8'));
const r2 = await fixture('r2-blocked'), r4 = await fixture('r4-cleared');
const read = value => readExperience(value, r2.identity.saveId), rows = [];
function check(name, run) {
  let passed = false, error = null;
  try { passed = run() === true; } catch (caught) { error = caught.message; }
  rows.push({ name, passed, error });
}
for (const key of ['ruleVersion', 'canonVersion', 'canonArtifactHash']) {
  const input = structuredClone(r2), replacement = key === 'canonArtifactHash' ? 'sha256:' + 'b'.repeat(64) : 'unreviewed-candidate';
  const change = node => {
    if (!node || typeof node !== 'object') return;
    for (const [name, value] of Object.entries(node)) {
      if (name === key || (key === 'ruleVersion' && name === 'rulesVersion')) node[name] = replacement;
      else change(value);
    }
  };
  change(input); const token = JSON.parse(input.integrations.visual.token); change(token);
  input.integrations.visual.token = JSON.stringify(token);
  check('reject-consistent-unreviewed-' + key, () => { try { read(input); return false; } catch { return true; } });
  input.integrations.visual = { schemaVersion: 1, providerVersion: r2.integrations.visual.providerVersion,
    identity: input.identity, sourceRevision: input.revision, eligible: false, reason: 'UNREVIEWED_RULE_IDENTITY' };
  check('keep-text-for-unreviewed-' + key, () => read(input).integrations.visual.eligible === false);
}
check('old-provider-token-cannot-reuse-different-frame', () => {
  const input = structuredClone(r4); input.integrations.visual.token = r2.integrations.visual.token;
  const normalized = read(input).integrations.visual.token;
  return normalized !== read(r2).integrations.visual.token && normalized === read(r4).integrations.visual.token;
});
check('same-frame-ignores-opaque-token-churn', () => {
  const input = structuredClone(r2); input.integrations.visual.token = 'another opaque reference';
  return read(input).integrations.visual.token === read(r2).integrations.visual.token;
});
const report = { scope: 'Actual captured public packets at frontend parser; controlled wire changes, no HTTP/DB/browser in probe',
  sourceSha256: createHash('sha256').update(source).digest('hex'), probeSha256: createHash('sha256').update(await readFile(import.meta.filename)).digest('hex'),
  count: rows.length, passed: rows.filter(row => row.passed).length, failed: rows.filter(row => !row.passed).length, rows };
await writeFile(resolve(outputPath), JSON.stringify(report, null, 2) + '\n');
console.log(JSON.stringify({ sourceSha256: report.sourceSha256, passed: report.passed, failed: report.failed, outputPath }));
process.exitCode = report.failed ? 1 : 0;
