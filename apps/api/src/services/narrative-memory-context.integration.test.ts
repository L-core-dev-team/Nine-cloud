import { mkdtemp, readFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { resolve, join } from 'node:path';
import { spawnSync } from 'node:child_process';
import { describe, expect, it } from 'vitest';

const suite = process.env.TEST_DATABASE_URL ? describe : describe.skip;
suite('temporal narrative context over actual authorized PostgreSQL records', () => {
  it('preserves six source/time/ownership/history properties through the actual repositories and consumers', async () => {
    const root = resolve(import.meta.dirname, '../../../..');
    const directory = await mkdtemp(join(tmpdir(), 'jiuxiao-r06-memory-check-'));
    const output = join(directory, 'result.json');
    try {
      const child = spawnSync(process.execPath, [
        resolve(root, 'docs/research/transcendence/round-06/evidence/memory/temporal-pg-probe.mjs'), root, output,
      ], { cwd: root, env: { ...process.env, NODE_ENV: 'test' }, encoding: 'utf8', timeout: 30_000 });
      const report = JSON.parse(await readFile(output, 'utf8'));
      expect({ exit: child.status, status: report.status, cases: report.cases }, child.stderr)
        .toMatchObject({ exit: 0, status: 'PASS', cases: Array.from({ length: 6 }, () => ({ status: 'PASS' })) });
      expect(report.cases).toHaveLength(6);
    } finally {
      await rm(directory, { recursive: true, force: true });
    }
  }, 35_000);
});
