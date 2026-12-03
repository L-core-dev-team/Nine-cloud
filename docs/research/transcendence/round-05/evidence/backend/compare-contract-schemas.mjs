import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';

// Compares definitions, not textual key ordering or added schema exports.
const repo = resolve(process.argv[2] ?? process.cwd());
const baseline = process.argv[3] ?? '69b541b66ec24f2b4b36f251f24586e0cab10e47';
const path = 'packages/contracts/contract-schema.snapshot.json';
const beforeBytes = execFileSync('git', ['show', `${baseline}:${path}`], { cwd: repo });
const afterBytes = readFileSync(resolve(repo, path));
const before = JSON.parse(beforeBytes), after = JSON.parse(afterBytes);
const normalize = value => Array.isArray(value) ? value.map(normalize) :
  value && typeof value === 'object' ? Object.fromEntries(Object.keys(value).sort().map(key => [key, normalize(value[key])])) : value;
const same = (left, right) => JSON.stringify(normalize(left)) === JSON.stringify(normalize(right));
const originalNames = Object.keys(before.schemas).sort(), candidateNames = Object.keys(after.schemas).sort();
const removed = originalNames.filter(name => !Object.hasOwn(after.schemas, name));
const changed = originalNames.filter(name => Object.hasOwn(after.schemas, name) && !same(before.schemas[name], after.schemas[name]));
const added = candidateNames.filter(name => !Object.hasOwn(before.schemas, name));
const sha = bytes => 'sha256:' + createHash('sha256').update(bytes).digest('hex');
const report = {
  format: 'r05-contract-compatibility-v1',
  baseline, path, checkedAt: new Date().toISOString(),
  baselineSnapshotHash: sha(beforeBytes), candidateSnapshotHash: sha(afterBytes),
  originalCount: originalNames.length, candidateCount: candidateNames.length,
  removedOriginalSchemas: removed, changedOriginalSchemas: changed, addedSchemas: added,
  formatUnchanged: same(before.format, after.format), zodUnchanged: same(before.zod, after.zod),
  status: removed.length === 0 && changed.length === 0 && same(before.format, after.format) && same(before.zod, after.zod) ? 'PASS' : 'FAIL',
};
console.log(JSON.stringify(report, null, 2));
assert.equal(report.status, 'PASS');
assert.equal(report.originalCount, 26);
assert.deepEqual(added, ['ExperienceIdentitySchema', 'ExperienceStorySchema', 'ExperienceViewSchema', 'PlayerActionSuggestionSchema', 'PlayerExperienceSchema']);
