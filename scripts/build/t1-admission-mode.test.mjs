import assert from 'node:assert/strict';
import test from 'node:test';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { readT1AdmissionMode } from './t1-admission-mode.mjs';

const modes = [
  ['T1_ADMISSION_BROWSER', 'historical-preview-browser'], ['T1_ADMISSION_R03_BOUNDARY', 'r03-boundary'],
  ['T1_ADMISSION_R05_BOUNDARY', 'r05-boundary'], ['T1_ADMISSION_R06_BOUNDARY', 'r06-boundary'],
];

test('no admission flag retains the component-only run; false never selects a mode', () => {
  assert.equal(readT1AdmissionMode({}), undefined);
  assert.equal(readT1AdmissionMode(Object.fromEntries(modes.map(([flag]) => [flag, 'false']))), undefined);
});
for (const [flag, mode] of modes) {
  test(`${mode} requires its own exact explicit true flag`, () => {
    assert.equal(readT1AdmissionMode({ [flag]: 'true' }), mode);
    for (const invalid of ['TRUE', '1', '', 'true ', false, true]) assert.throws(() => readT1AdmissionMode({ [flag]: invalid }), /ADMISSION_FLAG_INVALID/);
  });
}
for (let left = 0; left < modes.length; left++) for (let right = left + 1; right < modes.length; right++) {
  test(`${modes[left][1]} and ${modes[right][1]} cannot borrow each other's path`, () => {
    assert.throws(() => readT1AdmissionMode({ [modes[left][0]]: 'true', [modes[right][0]]: 'true' }), /T1_ADMISSION_MODES_EXCLUSIVE/);
  });
}
test('all engineering boundary modes reject production', () => {
  for (const [flag] of modes.slice(1)) assert.throws(() => readT1AdmissionMode({ [flag]: 'true', NODE_ENV: 'production' }), /TEST_CONTEXT_REQUIRED/);
});
test('the actual CLI refuses mixed current and historical flags before database setup', () => {
  const environment = { ...process.env, T1_ADMISSION_R06_BOUNDARY: 'true', T1_ADMISSION_BROWSER: 'true' };
  delete environment.TEST_DATABASE_URL;
  const result = spawnSync(process.execPath, [fileURLToPath(new URL('./t1-authority-ci.mjs', import.meta.url))], { env: environment, encoding: 'utf8' });
  assert.notEqual(result.status, 0);
  assert.match(result.stderr, /T1_ADMISSION_MODES_EXCLUSIVE/);
  assert.doesNotMatch(result.stderr, /Invalid URL|ECONNREFUSED/);
});
