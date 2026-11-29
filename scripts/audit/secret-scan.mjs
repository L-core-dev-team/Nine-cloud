#!/usr/bin/env node
// Secret scan of a commit range with the pinned gitleaks release (governance §5.2).
//
//   node scripts/audit/secret-scan.mjs                 # origin/main..HEAD
//   node scripts/audit/secret-scan.mjs --base <sha> --head <sha>
//   node scripts/audit/secret-scan.mjs --full          # every ref (weekly job)
//
// Fails closed: a missing or different gitleaks version, an unknown base commit or
// any finding exits non-zero. Findings are always redacted, so CI logs never carry
// the matched value. By default the scanner prints only a count.
import { spawnSync } from 'node:child_process';
import { resolve } from 'node:path';

export const GITLEAKS_VERSION = '8.30.1';
const root = resolve(import.meta.dirname, '../..');
const args = process.argv.slice(2);
const option = name => {
  const index = args.indexOf(name);
  return index >= 0 ? args[index + 1] : undefined;
};
const full = args.includes('--full');
const bin = process.env.GITLEAKS_BIN || 'gitleaks';

function git(...gitArgs) {
  const result = spawnSync('git', gitArgs, { cwd: root, encoding: 'utf8' });
  return result.status === 0 ? result.stdout.trim() : undefined;
}

function fail(message) {
  console.error(`Secret scan failed: ${message}`);
  process.exit(1);
}

const version = spawnSync(bin, ['version'], { encoding: 'utf8' });
if (version.status !== 0) fail(`gitleaks could not start. Install the pinned ${GITLEAKS_VERSION} release.`);
if (version.stdout.trim().replace(/^v/, '') !== GITLEAKS_VERSION) {
  fail(`gitleaks must match pinned release ${GITLEAKS_VERSION}.`);
}

let logOpts;
let label;
if (full) {
  logOpts = '--all';
  label = 'all refs';
} else {
  const head = git('rev-parse', '--verify', '--end-of-options', `${option('--head') ?? process.env.SECRET_SCAN_HEAD ?? 'HEAD'}^{commit}`);
  if (!head) fail('head commit is not available.');
  const requestedBase = option('--base') ?? process.env.SECRET_SCAN_BASE ?? 'origin/main';
  if (!requestedBase || /^0+$/.test(requestedBase)) {
    // A newly created ref has no previous commit; scan the pushed head commit itself.
    logOpts = `-1 ${head}`;
    label = `${head.slice(0, 12)} (new ref)`;
  } else {
    const base = git('rev-parse', '--verify', '--end-of-options', `${requestedBase}^{commit}`);
    if (!base) fail(`base ${requestedBase} is not available; fetch full history (actions/checkout fetch-depth: 0).`);
    const mergeBase = git('merge-base', base, head);
    if (!mergeBase) fail('no merge base between the selected commits.');
    logOpts = `${mergeBase}..${head}`;
    label = `${mergeBase.slice(0, 12)}..${head.slice(0, 12)}`;
  }
}

const scan = spawnSync(bin, [
  'git', '--no-banner', '--redact', '--exit-code', '1',
  '--config', resolve(root, '.gitleaks.toml'),
  `--log-opts=${logOpts}`,
  root,
], { encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] });
const output = (scan.stdout ?? '') + (scan.stderr ?? '');
const count = /leaks found: ([0-9]+)(?:\D|$)/i.exec(output)?.[1];
if (count !== undefined) console.log(`leaks found: ${Number(count)}`);
if (scan.status !== 0) fail(`gitleaks reported findings or an error in ${label} (exit ${scan.status}). Do not paste the value anywhere; rotate any real secret, and allowlist only a proven false positive in .gitleaks.toml with a reason.`);
console.log(`Secret scan passed: gitleaks ${GITLEAKS_VERSION} found no leaks in ${label}.`);
