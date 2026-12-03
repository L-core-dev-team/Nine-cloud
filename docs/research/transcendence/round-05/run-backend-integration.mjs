import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { resolve } from 'node:path';
import { once } from 'node:events';

// Run through scripts/dev/transcendence-r02.mjs --probe. It creates and owns the
// PostgreSQL cluster; this script never discovers or accepts production data.
const root = resolve(import.meta.dirname, '../../../..');
const url = new URL(process.env.TEST_DATABASE_URL ?? '');
assert.equal(url.hostname, '127.0.0.1');
assert.equal(url.pathname, '/jiuxiao_test_transcendencer02');
assert.equal(process.env.NODE_ENV, 'test');
const test = spawn(process.execPath, [resolve(root, 'node_modules/vitest/vitest.mjs'), 'run',
  'src/services/player-experience.integration.test.ts'], {
  cwd: resolve(root, 'apps/api'), env: process.env, stdio: 'inherit',
});
const [code] = await once(test, 'exit');
assert.equal(code, 0, 'R05 experience integration failed');
