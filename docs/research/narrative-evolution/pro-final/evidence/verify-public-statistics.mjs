// Recomputes the eight public score rows, not private drafts or original ratings.
// Run: node <this-file> <Nine-cloud-git-checkout>
import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import assert from 'node:assert/strict';
const repo = process.argv[2] ?? process.cwd();
const commit = '84e9ade85748113081987a1c2fe2ac962eb15421';
const path = 'docs/research/narrative-evolution/archive/g0/N3H-G0-DEV-FINAL-COMPARATIVE-VERDICT.md';
const bytes = execFileSync('git', ['-C', repo, 'show', `${commit}:${path}`], { maxBuffer: 1024 * 1024 });
const sha256 = createHash('sha256').update(bytes).digest('hex');
assert.equal(sha256, 'f93f42bda6f0f4e870b98045a876ed06b4f8350098284cd816d5ca67dd173d04');
const rows = bytes.toString('utf8').split(/\r?\n/).filter(x => /^\| [1-4][AB] \|/.test(x)).map(line => {
  const c = line.split('|').map(x => x.trim());
  const score = x => x.split('/').map(n => Number(n.trim()));
  return { id: c[1], model: c[2], arm: c[3], draft: score(c[4]), delivered: score(c[5]) };
});
assert.equal(rows.length, 8);
for (const row of rows) for (const score of [row.draft, row.delivered]) {
  assert.equal(score.length, 10); assert.ok(score.every(n => Number.isInteger(n) && n >= 1 && n <= 5));
}
const means = (arm, stage) => Array.from({ length: 10 }, (_, d) => rows.filter(r => r.arm === arm).reduce((s, r) => s + r[stage][d], 0) / 4);
const overallDeltas = [1, 2, 3, 4].map(n => {
  const pair = rows.filter(x => x.id.startsWith(String(n)));
  return pair.find(x => x.arm === 'N3-H').delivered[0] - pair.find(x => x.arm === 'N1-R').delivered[0];
});
assert.deepEqual(overallDeltas, [1, 0, 1, 0]);
const deliveredN1 = means('N1-R', 'delivered');
const draftN1 = means('N1-R', 'draft');
const h = means('N3-H', 'delivered');
console.log(JSON.stringify({
  source: { commit, path, sha256 },
  scope: 'Public frozen table arithmetic only; no private raw originals and no new evaluation.',
  dimensions: ['overall', 'character', 'language', 'narrative', 'emotion', 'rhythm', 'originality', 'read_on', 'agency', 'world'],
  rows, means: { n1rDraft: draftN1, n1rDelivered: deliveredN1, n3hDraft: means('N3-H', 'draft'), n3hDelivered: h },
  overallDeltas, overallMeanDelta: overallDeltas.reduce((a, b) => a + b) / 4,
  renderingContributionToArmDifference: deliveredN1.map((v, i) => draftN1[i] - v),
  factualLabelsAsReported: { CLEAR: 0, NON_SEVERE: 1, SEVERE: 0, UNRESOLVED: 7 },
  restrictions: [
    'Two scenes, two model identities, one externally forwarded review; not an independent human panel.',
    'Unresolved cases are neither confirmed errors nor verified passes.',
    'Historical N1/N2 and N3-H are not interchangeable randomized controls.',
    'No inferential p-value, power estimate, universal superiority, or zero-risk claim is made.',
  ],
}, null, 2));
