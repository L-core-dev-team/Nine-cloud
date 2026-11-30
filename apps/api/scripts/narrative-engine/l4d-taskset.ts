/**
 * L4d independent-author handoff CLI.
 *
 * The private taskset is read from an external path. This tool prints only
 * validation, counts and hashes; it never copies task text into the repository.
 */
import { readFile, writeFile, mkdir } from 'node:fs/promises';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { L4D_STRATA, sha256, validateTaskSet, type L4dTaskSet, type L4dTaskSetMode } from '../../src/narrative-engine/experiment/l4d-contract.js';
import { assertOutsideRepo } from '../../src/narrative-engine/experiment/l4d-packet.js';

const repoRoot = resolve(fileURLToPath(new URL('../../../../', import.meta.url)));
const argv = process.argv.slice(2);
const value = (name: string) => {
  const index = argv.indexOf(`--${name}`);
  return index >= 0 ? argv[index + 1] : undefined;
};
const inputPath = value('validate') ?? value('sha');
if (!inputPath) throw new Error('L4D_TASKSET_INPUT_REQUIRED');
assertOutsideRepo(inputPath, repoRoot);
const text = await readFile(inputPath, 'utf8');
const parsed = JSON.parse(text) as L4dTaskSet;
const modeText = value('mode') ?? 'formal';
if (modeText !== 'formal' && modeText !== 'pilot') throw new Error('L4D_TASKSET_MODE_INVALID');
const mode = modeText as Extract<L4dTaskSetMode, 'formal' | 'pilot'>;
const hash = sha256(text);
const errors = validateTaskSet(parsed, mode);
const counts = Object.fromEntries(L4D_STRATA.map(stratum => [stratum, parsed.tasks.filter(task => task.stratum === stratum).length]));
if (argv.includes('--sha')) {
  console.log(JSON.stringify({ sha256: hash, bytes: Buffer.byteLength(text), tasks: parsed.tasks.length, errors }, null, 2));
  process.exit(errors.length ? 1 : 0);
}
if (errors.length) {
  console.log(JSON.stringify({ status: 'INVALID', errors, counts }, null, 2));
  process.exit(1);
}
const manifest = {
  schemaVersion: 'jx-narrative-l4d-taskset-manifest-v1',
  mode,
  tasksetSha256: hash,
  bytes: Buffer.byteLength(text),
  taskCount: parsed.tasks.length,
  counts,
  disclosure: parsed.disclosure,
  adoptionEligible: parsed.adoptionEligible,
  independence: parsed.independence,
  note: 'Manifest only. The private taskset remains outside the repository.',
};
const out = value('manifest');
if (out) {
  const target = resolve(repoRoot, out);
  await mkdir(dirname(target), { recursive: true });
  await writeFile(target, JSON.stringify(manifest, null, 2) + '\n', 'utf8');
}
console.log(JSON.stringify({ status: 'VALID', ...manifest }, null, 2));
