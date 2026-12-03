/** Read-only observation of actual API child processes, not a fake runtime.
 * Spawn arguments/return values and all process behaviour are passed unchanged.
 * Never record credentials, cookies, database URLs, or raw source output.
 */
import childProcess from 'node:child_process';
import {syncBuiltinESMExports} from 'node:module';
import {writeFileSync} from 'node:fs';
import {resolve,dirname} from 'node:path';
import assert from 'node:assert/strict';
const evidence = process.env.T1_ADMISSION_EVIDENCE_DIR;
assert.ok(evidence, 'An owned fixture evidence directory is required');
const records = [];
const spawn = childProcess.spawn;
childProcess.spawn = function (...args) {
  const child = Reflect.apply(spawn, this, args);
  const [command, argv, options] = args;
  if (command === process.execPath && Array.isArray(argv) && argv.length === 1
      && argv[0].endsWith('/apps/api/dist/index.js')) {
    const row = {entry: argv[0], flags: {}, actualPid: child.pid};
    for (const key of ['NODE_ENV','NARRATIVE_T1_V2_ENABLED','JIUXIAO_RELEASE_CHANNEL','JIUXIAO_PROLOGUE_V12_REVIEW','STORY_ARCHIVE_ENABLED']) {
      row.flags[key] = options?.env?.[key] ?? null;
    }
    records.push(row);
    let stdout = '', stderr = '';
    child.stdout?.on('data', chunk => { stdout = (stdout + chunk).slice(-65536); });
    child.stderr?.on('data', chunk => { stderr = (stderr + chunk).slice(-65536); });
    child.once('close', (code, signal) => {
      row.exitCode = code; row.signal = signal;
      row.diagnostic = stderr.match(/Error: ([A-Z][A-Z0-9_]+)(?:\s|$)/)?.[1] ?? null;
      row.loadedCandidate = stdout.split(/\r?\n/).flatMap(line => {
        try {
          const parsed = JSON.parse(line);
          if (parsed.event !== 'transcendence_engineering_candidate_loaded') return [];
          return [Object.fromEntries(['event','scope','kind','authority','sourceSha256','semanticSha256'].map(key => [key, parsed[key]]))];
        } catch { return []; }
      }).at(-1) ?? null;
      stdout = ''; stderr = '';
    });
  }
  return child;
};
syncBuiltinESMExports();
process.once('exit', () => {
  writeFileSync(resolve(dirname(evidence), 'host-observation.json'), JSON.stringify({
    format: 'r05-independent-real-host-observation-v1',
    observation: 'Original spawn invoked unchanged; only noncredential flags and actual child close diagnostics recorded.',
    records,
  }, null, 2) + '\n');
});
