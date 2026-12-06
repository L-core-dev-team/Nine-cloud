import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { cpSync, mkdirSync, mkdtempSync, readFileSync, realpathSync, rmSync, symlinkSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { tmpdir } from 'node:os';
import { dirname, isAbsolute, join, relative, resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { computeTranscendenceR06SourceDigest } from './transcendence-r06-source-digest.mjs';

const root = resolve(fileURLToPath(new URL('..', import.meta.url)));
const out = resolve(process.argv[2] ?? 'test-results/transcendence-r06-identity');
mkdirSync(out, { recursive: true });
assert.notEqual(process.env.NODE_ENV, 'production');
process.env.NODE_ENV = 'test';
const digest = computeTranscendenceR06SourceDigest(root);
const services = join(root, 'apps/api/dist/services');
const loadBuilt = name => import(pathToFileURL(join(services, name + '.js')).href);
const { TRANSCENDENCE_R06_ENGINEERING_IDENTITY: identity } = await loadBuilt('transcendence-r06-identity');
const { P1_REVIEW_RULE_APPROVAL: historical } = await loadBuilt('p1-review-rule-approval');
const { TRANSCENDENCE_R05_ENGINEERING_IDENTITY: previousIdentity } = await loadBuilt('transcendence-r05-identity');
const { P1_RULE_SEMANTIC_INPUTS: inputs } = await loadBuilt('p1-prologue-plugin');
const { createP1RuleSemanticDependencies: dependencies } = await loadBuilt('p1-rule-semantic-functions');
const { computeRuleSemanticDigest: semantic } = await loadBuilt('rule-semantic-fingerprint');
const { loadTurnPlugin } = await loadBuilt('turn-runtime');
const report = { format: 'transcendence-r06-identity-check-v1', startedAt: new Date().toISOString(),
  status: 'RUNNING', checks: [], source: digest, identity };
const check = (name, details = {}) => report.checks.push({ name, status: 'PASS', ...details });
assert.equal(digest.sha256, identity.sourceSha256);
assert.notEqual(digest.priorDigest, previousIdentity.sourceSha256);
assert.notEqual(identity.scope, previousIdentity.scope);
assert.equal(semantic(dependencies({ ...inputs, implementationFingerprint: digest.sha256 })), identity.semanticSha256);
const oldActual = semantic(dependencies({ ...inputs, implementationFingerprint: digest.legacy.sha256 }));
assert.notEqual(oldActual, historical.semanticSha256);
check('new source and aggregate pins match; historical aggregate does not approve the integrated implementation', {
  historicalExpected: historical.semanticSha256, historicalActual: oldActual,
});
const loaded = await loadTurnPlugin(join(services, 'p1-prologue-plugin.js'));
assert.equal(loaded.reviewApproval, undefined);
assert.deepEqual(loaded.engineeringIdentity, identity);
check('actual freshly built loader returns R06 engineering identity without historical approval');
for (const path of ['apps/api/src/services/transcendence-r03-identity.ts',
  'apps/api/src/services/transcendence-r05-identity.ts', 'scripts/transcendence-r03-source-digest.mjs',
  'scripts/transcendence-r05-source-digest.mjs']) {
  const baseline = execFileSync('git', ['show', '2608cda256b157c54394993561111ce4f9539d3c:' + path], { cwd: root });
  assert.deepEqual(readFileSync(join(root, path)), baseline, path);
}
check('historical R03 and R05 identity and digest implementations retain their exact bytes');
const requiredR06 = ['apps/api/src/services/prologue-v13-review-plugin.ts',
  'apps/api/src/services/prologue-v13-observation.ts', 'apps/api/src/services/r06-ferry-witness.ts',
  'apps/api/src/services/r06-memory-policy.ts', 'apps/api/src/services/experience-provider-r06-pins.ts',
  'apps/api/src/services/narrative-memory-context.ts', 'apps/api/src/services/narrative-publication-repository.ts',
  'packages/domain/src/memory/narrative-evidence.ts', 'packages/domain/src/narrative-scheduler.ts',
  'packages/domain/src/provider-narrative.ts', 'packages/content/src/prologue-v13.ts',
  'apps/api/package.json', 'packages/content/package.json', 'apps/web/src/routes/CloudGame.tsx'];
const included = new Set(digest.files.map(file => file.path));
for (const path of requiredR06) assert.ok(included.has(path), 'R06 production source omitted: ' + path);
check('memory, witness, publication, provider, rule and product manifests are raw bound', { requiredR06 });

const frozen = JSON.parse(readFileSync(join(root, 'scripts/p1-frozen-rules.lock.json'), 'utf8'));
const preserved = [...new Set([...Object.keys(frozen.files),
  'apps/api/src/services/p1-review-rule-approval.ts', 'scripts/p1-rule-semantic-source-digest.mjs',
  'scripts/p1-frozen-rules.lock.json', 'scripts/p1-frozen-rules.mjs',
  'packages/content/src/prologue-v11.ts', 'packages/content/src/prologue-v12.ts',
  'packages/content/src/canon-runtime.json', 'packages/content/src/canon-runtime-v1.1-candidate.json'])];
for (const path of preserved) {
  const baseline = execFileSync('git', ['show', '7e4d7ae1d2a7bd2eb65b597910e344fee1ee23cd:' + path], { cwd: root });
  assert.deepEqual(readFileSync(join(root, path)), baseline, path);
}
check('frozen rules, historical approval, original normalizer and content bytes remain unchanged', { files: preserved });
const require = createRequire(join(root, 'apps/api/package.json'));
const modulePaths = ['contracts', 'domain', 'content', 'scene'].map(name => {
  const path = realpathSync(require.resolve('@jiuxiao/' + name));
  const within = relative(join(root, 'packages'), path);
  assert.ok(!isAbsolute(within) && within !== '..' && !within.startsWith('../') && !within.startsWith('..\\'),
    'workspace module must resolve inside this checkout');
  return { name, path, sha256: createHash('sha256').update(readFileSync(path)).digest('hex') };
});
check('actual workspace package resolution stays in this independently installed checkout', { modulePaths });
const artifacts = ['turn-runtime', 'transcendence-r06-identity', 'account-save-lock',
  'npc-memory-turn-transaction', 'postgres-cloud-save-repository', 'postgres-server-turn',
  'prologue-v11-review-plugin', 'prologue-v12-review-plugin', 'prologue-v12-observation', 'player-world-view',
  'prologue-v13-review-plugin', 'prologue-v13-observation', 'r06-ferry-witness', 'r06-memory-policy',
  'narrative-memory-context', 'narrative-publication-repository', 'experience-provider-r06-pins'];
report.builtArtifacts = artifacts.map(name => ({ path: 'apps/api/dist/services/' + name + '.js',
  sha256: createHash('sha256').update(readFileSync(join(services, name + '.js'))).digest('hex') }));

// This fixture deliberately retains the candidate's built modules/dependencies:
// changed source must be rejected before the loader even imports the plugin.
// It is an identity negative control, not a gameplay test of a rebuilt mutant.
const fixture = mkdtempSync(join(tmpdir(), 'jx-r06-source-mutation-'));
try {
  for (const path of new Set([...digest.legacy.files, ...digest.files].map(row => row.path))) {
    mkdirSync(dirname(join(fixture, path)), { recursive: true });
    cpSync(join(root, path), join(fixture, path));
  }
  cpSync(join(root, 'apps/api/dist'), join(fixture, 'apps/api/dist'), { recursive: true });
  symlinkSync(join(root, 'node_modules'), join(fixture, 'node_modules'), 'junction');
  symlinkSync(join(root, 'apps/api/node_modules'), join(fixture, 'apps/api/node_modules'), 'junction');
  for (const name of ['contracts', 'content', 'domain', 'scene', 'world', 'db']) {
    mkdirSync(join(fixture, 'packages', name), { recursive: true });
    symlinkSync(join(root, 'packages', name, 'dist'), join(fixture, 'packages', name, 'dist'), 'junction');
  }
  const driver = join(fixture, 'check-loader.mjs');
  writeFileSync(driver, `import assert from 'node:assert/strict';
import {fileURLToPath} from 'node:url';
import {loadTurnPlugin} from './apps/api/dist/services/turn-runtime.js';
const path = fileURLToPath(new URL('./apps/api/dist/services/p1-prologue-plugin.js', import.meta.url));
if (process.argv[2] === 'reject') {
 let imported = false;
 await assert.rejects(loadTurnPlugin(path, async () => { imported = true; return {}; }), /R06_SOURCE_MISMATCH/);
 assert.equal(imported, false);
 console.log('SOURCE_MUTATION_REJECTED_BEFORE_PLUGIN_IMPORT');
} else {
 const plugin = await loadTurnPlugin(path);
 assert.equal(plugin.reviewApproval, undefined);
 assert.equal(plugin.engineeringIdentity.scope, 'transcendence-r06-consequence-integrity');
 console.log('UNMODIFIED_FIXTURE_ACCEPTED');
}
`);
  const run = mode => execFileSync(process.execPath, [driver, mode], {
    cwd: fixture, env: { ...process.env, NODE_ENV: 'test' }, encoding: 'utf8', timeout: 30_000,
  });
  assert.match(run('accept'), /UNMODIFIED_FIXTURE_ACCEPTED/);
  check('unmodified disposable source/build fixture is accepted by its real loader');
  const mutations = [
    { path: 'apps/api/src/services/account-save-lock.ts', from: '874312', to: '874313', legacyUnchanged: true },
    { path: 'apps/api/src/services/p1-prologue-plugin.ts', from: '这次观察没有得到新线索。', to: '被篡改的旧观察正文。', legacyUnchanged: true },
    { path: 'packages/contracts/src/save.ts', from: 'z.literal(SAVE_SCHEMA_VERSION)', to: 'z.literal(30)', legacyUnchanged: true },
    { path: 'apps/web/src/tianguang/director.ts', from: '!currentIds.has(anchor.factId)', to: 'currentIds.has(anchor.factId)', legacyUnchanged: true },
    { path: 'packages/content/src/canon-runtime.json', append: '\n', legacyUnchanged: true },
    { path: 'packages/domain/src/memory/narrative-evidence.ts', from: 'authorized-temporal-r06-v1', to: 'unauthorized-temporal-r06-v1', legacyUnchanged: true },
    { path: 'apps/api/src/services/r06-memory-policy.ts', from: 'r06-witness-memory-policy-v1', to: 'unreviewed-memory-policy-v1', legacyUnchanged: true },
    { path: 'apps/api/src/services/r06-ferry-witness.ts', append: '\n// identity mutation fixture\n', legacyUnchanged: true },
    { path: 'apps/api/src/services/prologue-v13-review-plugin.ts', append: '\n// identity mutation fixture\n', legacyUnchanged: true },
    { path: 'apps/api/src/services/experience-provider-r06-pins.ts', append: '\n// identity mutation fixture\n', legacyUnchanged: true },
  ];
  for (const mutation of mutations) {
    const path = join(fixture, mutation.path), before = readFileSync(path, 'utf8');
    if (mutation.from) assert.ok(before.includes(mutation.from), 'mutation target exists: ' + mutation.path);
    const after = mutation.append ? before + mutation.append : before.replace(mutation.from, mutation.to);
    assert.notEqual(after, before);
    writeFileSync(path, after);
    const changed = computeTranscendenceR06SourceDigest(fixture);
    assert.notEqual(changed.sha256, digest.sha256);
    if (mutation.legacyUnchanged) assert.equal(changed.legacy.sha256, digest.legacy.sha256);
    assert.match(run('reject'), /SOURCE_MUTATION_REJECTED_BEFORE_PLUGIN_IMPORT/);
    check('raw-bound mutation is rejected by real loader before import', {
      path: mutation.path, changedSourceSha256: changed.sha256, historicalAstUnchanged: mutation.legacyUnchanged,
    });
    writeFileSync(path, before);
  }
  const added = join(fixture, 'apps/api/src/services/r06-unreviewed-added-helper.ts');
  writeFileSync(added, 'export const unreviewed = true;\n');
  assert.notEqual(computeTranscendenceR06SourceDigest(fixture).sha256, digest.sha256);
  assert.match(run('reject'), /SOURCE_MUTATION_REJECTED_BEFORE_PLUGIN_IMPORT/);
  check('a newly added production helper cannot escape the current source manifest');
  rmSync(added);
  assert.equal(computeTranscendenceR06SourceDigest(fixture).sha256, digest.sha256);
} catch (error) {
  report.status = 'FAIL'; report.error = String(error); report.completedAt = new Date().toISOString();
  writeFileSync(join(out, 'identity-result.json'), JSON.stringify(report, null, 2) + '\n');
  throw error;
} finally {
  rmSync(fixture, { recursive: true, force: true });
}
report.status = 'PASS'; report.completedAt = new Date().toISOString();
writeFileSync(join(out, 'identity-result.json'), JSON.stringify(report, null, 2) + '\n');
console.log(JSON.stringify({ status: report.status, checks: report.checks.length,
  sourceSha256: identity.sourceSha256, semanticSha256: identity.semanticSha256,
  legacyAstEntries: digest.legacy.files.length, rawBoundFiles: digest.files.length }));
