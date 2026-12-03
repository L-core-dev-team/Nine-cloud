import { createHash, randomBytes } from 'node:crypto';
import { execFileSync } from 'node:child_process';
import { mkdir, readFile, stat, writeFile } from 'node:fs/promises';
import { join, resolve } from 'node:path';
import { compileG1, g1Rubric } from '../../apps/api/dist/narrative-engine/n3/g1-plan.js';

const [inputPath, destination] = process.argv.slice(2);
if (!inputPath || !destination) throw Error('Usage: preflight-g1.mjs <private packet> <new private output directory>');
if ((await stat(inputPath)).size > 32_000_000) throw Error('PACKET_LIMIT');
const root = new URL('../../', import.meta.url);
const git = (...args) => execFileSync('git', args, { cwd: root, encoding: 'utf8' }).trim();
if (git('status', '--porcelain')) throw Error('UNCOMMITTED_CANDIDATE');
const sha = value => createHash('sha256').update(value).digest('hex');
const bytes = await readFile(inputPath);
const input = JSON.parse(bytes);
const salt = randomBytes(32).toString('hex');
const plan = compileG1(input.cases, input.models, salt);
const output = resolve(destination);
await mkdir(output);
const wire = JSON.stringify({ salt, cells: plan.cells });
await writeFile(join(output, 'wire-private.json'), wire, { flag: 'wx', mode: 0o600 });
const cells = plan.cells.map(({ id, route, model, topic, sourceInputSha, historySha, commonSha, wireSha,
  estimatedInputUpper, inputTokenUpper, outputTokenLimit, estimateCny }) => ({
  id, route, model, topic, sourceInputSha, historySha, commonSha, wireSha, estimatedInputUpper, inputTokenUpper, outputTokenLimit, estimateCny,
}));
const runtimeFiles = ['g1-plan', 'brief', 'draft', 'provider-wire', 'settlement', 'types'];
const compiledRuntime = Object.fromEntries(await Promise.all(runtimeFiles.map(async name => [name,
  sha(await readFile(new URL('../../apps/api/dist/narrative-engine/n3/' + name + '.js', import.meta.url))),
])));
const manifest = { schemaVersion: 1, status: 'OFFLINE_PREFLIGHT_PENDING_INDEPENDENT_APPROVAL', compiledRuntime,
  candidateCommit: git('rev-parse', 'HEAD'), candidateTree: git('rev-parse', 'HEAD^{tree}'), inputSha256: sha(bytes),
  wireFileSha256: sha(wire), rubricSha256: sha(JSON.stringify(g1Rubric)),
  modelAndTariffSha256: sha(JSON.stringify(input.models)), randomizationCommitment: sha(salt),
  cells, worstCny: plan.worstCny, proposedCapCny: g1Rubric.planned.cnyCap, withinProposedCap: plan.withinProposedCap,
  paidCalls: 0, signature: null };
const manifestText = JSON.stringify(manifest, null, 2) + '\n';
await writeFile(join(output, 'manifest.json'), manifestText, { flag: 'wx', mode: 0o600 });
if (!plan.withinProposedCap) process.exitCode = 2;
console.log(JSON.stringify({ manifestSha256: sha(manifestText), candidateCommit: manifest.candidateCommit,
  cells: cells.length, worstCny: plan.worstCny, withinProposedCap: plan.withinProposedCap }));
