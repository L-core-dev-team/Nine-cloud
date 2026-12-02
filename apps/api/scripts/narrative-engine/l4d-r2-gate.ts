/**
 * R2 candidate gate CLI. Formal mode checks approval, clean worktree and the
 * actual report contents. `--candidate-only` is a dry-run that still validates
 * evidence and reports the missing approval instead of pretending it passed.
 */
import { execFileSync } from 'node:child_process';
import { resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { verifyR2Gate } from '../../src/narrative-engine/experiment/l4d-r2-gate.js';

const repoRoot = resolve(fileURLToPath(new URL('../../../../', import.meta.url)));
const argv = process.argv.slice(2);
const value = (name: string) => {
  const index = argv.indexOf(`--${name}`);
  return index >= 0 ? argv[index + 1] : undefined;
};
const candidate = value('candidate');
if (!candidate) throw new Error('L4D_R2_GATE_CANDIDATE_REQUIRED');
const candidatePath = resolve(repoRoot, candidate);
let worktreeClean = false;
let headCommit: string | undefined;
try {
  worktreeClean = execFileSync('git', ['status', '--porcelain'], { cwd: repoRoot, encoding: 'utf8' }).trim() === '';
  headCommit = execFileSync('git', ['rev-parse', 'HEAD'], { cwd: repoRoot, encoding: 'utf8' }).trim();
} catch {
  worktreeClean = false;
  headCommit = undefined;
}
const result = await verifyR2Gate({
  candidatePath,
  repoRoot,
  worktreeClean,
  headCommit,
  requireApproved: !argv.includes('--candidate-only'),
});
console.log(JSON.stringify({ candidatePath, worktreeClean, headCommit, ...result }, null, 2));
if (result.status !== 'PASS') process.exitCode = 1;
