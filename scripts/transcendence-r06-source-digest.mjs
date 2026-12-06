import { createHash } from 'node:crypto';
import { lstatSync, readFileSync, readdirSync } from 'node:fs';
import { isAbsolute, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { computeTranscendenceR05SourceDigest } from './transcendence-r05-source-digest.mjs';

const root = resolve(fileURLToPath(new URL('..', import.meta.url)));
export const R06_SOURCE_FORMAT = 'jiuxiao-transcendence-r06-source-v1';
// This identity covers the integrated product implementation, not only frozen
// rules. Enumerate production trees so a newly imported helper cannot silently
// escape an old hand-maintained filename list. Tests and the pin itself have
// separate reviewed Git identities; adding a regression does not change runtime.
export const R06_RUNTIME_TREES = [
  'apps/api/src', 'apps/web/src', 'packages/contracts/src', 'packages/content/src',
  'packages/domain/src', 'packages/world/src', 'packages/scene/src', 'packages/db/src',
  'packages/db/drizzle', 'packages/db/pending',
];
export const R06_RUNTIME_MANIFESTS = [
  'apps/api/package.json', 'apps/web/package.json', 'packages/contracts/package.json',
  'packages/content/package.json', 'packages/domain/package.json', 'packages/world/package.json',
  'packages/scene/package.json', 'packages/db/package.json', 'pnpm-lock.yaml',
  'scripts/build/t1-admission-mode.mjs', 'scripts/build/t1-authority-ci.mjs',
  'tests/e2e/t1-admission.mjs', 'scripts/transcendence-r06-source-digest.mjs',
];
const ownPin = 'apps/api/src/services/transcendence-r06-identity.ts';
const isTest = path => /(?:^|\/)(?:__tests__|__snapshots__)(?:\/|$)|\.(?:test|spec)\.[cm]?[jt]sx?$/.test(path);

function productionPaths(repositoryRoot, directory) {
  const found = [];
  for (const name of readdirSync(resolve(repositoryRoot, directory)).sort()) {
    const path = `${directory}/${name}`;
    if (path === ownPin || isTest(path)) continue;
    const info = lstatSync(resolve(repositoryRoot, path));
    if (info.isSymbolicLink()) throw Error(`R06_SOURCE_SYMLINK_REJECTED ${path}`);
    if (info.isDirectory()) found.push(...productionPaths(repositoryRoot, path));
    else if (info.isFile()) found.push(path);
    else throw Error(`R06_SOURCE_FILE_REQUIRED ${path}`);
  }
  return found;
}

export function computeTranscendenceR06SourceDigest(repositoryRoot = root) {
  const previous = computeTranscendenceR05SourceDigest(repositoryRoot);
  const paths = [...new Set([
    ...previous.files.map(row => row.path), ...previous.legacy.files.map(row => row.path),
    ...R06_RUNTIME_MANIFESTS, ...R06_RUNTIME_TREES.flatMap(path => productionPaths(repositoryRoot, path)),
  ])].sort();
  const files = paths.map(path => {
    if (isAbsolute(path) || path.split(/[\\/]/).includes('..') || path === ownPin) throw Error('R06_SOURCE_PATH_INVALID');
    return { path, sha256: createHash('sha256').update(readFileSync(resolve(repositoryRoot, path))).digest('hex') };
  });
  const input = `${R06_SOURCE_FORMAT}\n${previous.sha256}\n${files.map(row => `${row.path}\0${row.sha256}`).join('\n')}\n`;
  return { format: R06_SOURCE_FORMAT, sha256: `sha256:${createHash('sha256').update(input).digest('hex')}`,
    priorDigest: previous.sha256, legacy: previous.legacy, files };
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  try {
    const actual = computeTranscendenceR06SourceDigest();
    if (process.argv.includes('--check')) {
      const identity = readFileSync(resolve(root, ownPin), 'utf8');
      const expected = /sourceSha256: '(sha256:[0-9a-f]{64})'/.exec(identity)?.[1];
      if (actual.sha256 !== expected) throw Error(`R06_SOURCE_MISMATCH expected=${expected} actual=${actual.sha256}`);
    }
    process.stdout.write(JSON.stringify(actual, null, 2) + '\n');
  } catch (error) {
    process.stderr.write(String(error) + '\n');
    process.exitCode = 1;
  }
}
