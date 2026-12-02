import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { isAbsolute, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { computeRuleSemanticSourceDigest } from './p1-rule-semantic-source-digest.mjs';

export const R03_SOURCE_FORMAT = 'jiuxiao-transcendence-r03-source-v1';
const root = resolve(fileURLToPath(new URL('..', import.meta.url)));

// Retain the entire historical AST manifest and its normalizer. These additional
// byte bindings cover the integrated persistence, observation and view paths,
// including presentation that the historical rule fingerprint deliberately omits.
export const R03_BYTE_SOURCE_FILES = [
  'apps/api/src/index.ts',
  'apps/api/src/routes/games.ts',
  'apps/api/src/services/account-save-lock.ts',
  'apps/api/src/services/author-rules-gate.ts',
  'apps/api/src/services/approved-player-actions.ts',
  'apps/api/src/services/authoritative-game.ts',
  'apps/api/src/services/cloud-save-service.ts',
  'apps/api/src/services/data-policy.ts',
  'apps/api/src/services/npc-memory-turn-transaction.ts',
  'apps/api/src/services/p1-review-rule-approval.ts',
  'apps/api/src/services/player-world-view.ts',
  'apps/api/src/services/policy-cloud-save-repository.ts',
  'apps/api/src/services/postgres-cloud-save-repository.ts',
  'apps/api/src/services/postgres-server-turn.ts',
  'apps/api/src/services/preview-release-runtime.ts',
  'apps/api/src/services/preview-rule-approval.ts',
  'apps/api/src/services/prologue-v11-review-plugin.ts',
  'apps/api/src/services/prologue-v12-observation.ts',
  'apps/api/src/services/prologue-v12-review-plugin.ts',
  'apps/api/src/services/turn-runtime.ts',
  'apps/web/src/routes/CloudGame.tsx',
  'apps/web/src/tianguang/TianguangScene.tsx',
  'apps/web/src/tianguang/director.ts',
  'packages/content/package.json',
  'packages/content/src/canon-runtime.json',
  'packages/content/src/canon-runtime-v1.1-candidate.json',
  'packages/content/src/prologue-v11.ts',
  'packages/content/src/prologue-v12.ts',
  'packages/contracts/src/save.ts',
  'packages/scene/src/index.ts',
  'scripts/p1-frozen-rules.lock.json',
  'scripts/p1-frozen-rules.mjs',
  'scripts/transcendence-r03-source-digest.mjs',
].sort();

export function computeTranscendenceR03SourceDigest(repositoryRoot = root) {
  const legacy = computeRuleSemanticSourceDigest(repositoryRoot);
  const frozen = JSON.parse(readFileSync(resolve(repositoryRoot, 'scripts/p1-frozen-rules.lock.json'), 'utf8'));
  const paths = [...new Set([...R03_BYTE_SOURCE_FILES, ...Object.keys(frozen.files)])].sort();
  const files = paths.map(path => {
    if (isAbsolute(path) || path.split(/[\\/]/).includes('..')) throw Error('R03_SOURCE_PATH_INVALID');
    return { path, sha256: createHash('sha256').update(readFileSync(resolve(repositoryRoot, path))).digest('hex') };
  });
  const input = `${R03_SOURCE_FORMAT}\n${legacy.sha256}\n${files.map(row => `${row.path}\0${row.sha256}`).join('\n')}\n`;
  return {
    format: R03_SOURCE_FORMAT,
    sha256: `sha256:${createHash('sha256').update(input).digest('hex')}`,
    legacy, files,
  };
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  try {
    const actual = computeTranscendenceR03SourceDigest();
    if (process.argv.includes('--check')) {
      const identity = readFileSync(resolve(root, 'apps/api/src/services/transcendence-r03-identity.ts'), 'utf8');
      const expected = /sourceSha256: '(sha256:[0-9a-f]{64})'/.exec(identity)?.[1];
      if (actual.sha256 !== expected) throw Error(`R03_SOURCE_MISMATCH expected=${expected} actual=${actual.sha256}`);
    }
    process.stdout.write(JSON.stringify(actual, null, 2) + '\n');
  } catch (error) {
    process.stderr.write(String(error) + '\n');
    process.exitCode = 1;
  }
}
