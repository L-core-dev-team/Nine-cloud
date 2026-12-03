// Local R2 guest host. The container's data survives restarts; all published ports use loopback.
import { spawn, spawnSync } from 'node:child_process';
import { randomBytes } from 'node:crypto';
import { once } from 'node:events';
import { resolve, join } from 'node:path';
import { setTimeout as delay } from 'node:timers/promises';

const root = resolve(import.meta.dirname, '../..');
const pnpm = process.env.npm_execpath;
if (!pnpm || !/pnpm\.(?:c?js|mjs)$/.test(pnpm) || process.env.NODE_ENV === 'production') {
  throw Error('Use pnpm dev:tianguang in the local review workspace');
}
const env = Object.fromEntries(Object.entries(process.env).filter(([key]) =>
  /^(PATH|PATHEXT|SYSTEMROOT|WINDIR|COMSPEC|TEMP|TMP|HOME|USERPROFILE|APPDATA|LOCALAPPDATA|PROGRAMFILES|PROGRAMFILES\(X86\))$/i.test(key)));
const options = { env, cwd: root, windowsHide: true };
function run(file, args, extra = {}) {
  const job = spawnSync(file, args, { ...options, encoding: 'utf8', ...extra });
  if (job.error || job.status !== 0) throw Error(file + ' failed: ' + (job.error?.message || job.stderr || job.status));
  return job.stdout?.trim() ?? '';
}

const r3 = process.argv.includes('--r3');
const verify = process.argv[2] === '--verify';
const qa = verify || process.argv[2] === '--qa-host';
const webPort = r3 ? (qa ? '15189' : '15181') : (qa ? '15179' : '15180');
const apiPort = r3 ? (qa ? '18759' : '18751') : (qa ? '18749' : '18750');
const stage = r3 ? (qa ? 'r3-world-qa' : 'r3-world-dev') : (qa ? 'r2-fidelity-qa' : 'r2-closeout-dev');
const name = qa ? 'jx-' + stage + '-' + randomBytes(6).toString('hex') :
  (r3 ? 'jx-r3-world-dev-pg' : 'jx-closeout-dev-pg');
const label = 'org.jiuxiao.stage';
const exists = run('docker', ['ps', '-aq', '--filter', 'name=^/' + name + '$']);
if (!exists) {
  const password = randomBytes(24).toString('hex');
  run('docker', ['run', '-d', ...(qa ? ['--rm'] : []), '--label', label + '=' + stage, '--name', name,
    '--env', 'POSTGRES_PASSWORD', '--env', 'POSTGRES_DB=jiuxiao_test', '-p', '127.0.0.1::5432', 'postgres:17-alpine'],
    { env: { ...env, POSTGRES_PASSWORD: password } });
}
const [container] = JSON.parse(run('docker', ['inspect', name]));
if (container.Config.Labels[label] !== stage || container.Config.Image !== 'postgres:17-alpine' ||
    container.HostConfig.PortBindings['5432/tcp']?.[0]?.HostIp !== '127.0.0.1') throw Error('Unexpected R2 container identity');
if (!container.State.Running) run('docker', ['start', name]);
const port = run('docker', ['port', name, '5432/tcp']).match(/^127\.0\.0\.1:(\d+)$/)?.[1];
if (!port) throw Error('R2 database must use a private loopback port');
const pass = container.Config.Env.find(value => value.startsWith('POSTGRES_PASSWORD='))?.slice(18);
if (!pass || !/^[0-9a-f]{48}$/.test(pass)) throw Error('R2 database credential mismatch');
for (let n = 0; n < 40; n++) {
  if (spawnSync('docker', ['exec', name, 'pg_isready', '-U', 'postgres'], options).status === 0) break;
  await delay(250);
}
const database = 'postgresql://postgres:' + pass + '@127.0.0.1:' + port + '/jiuxiao_test';
run(process.execPath, [pnpm, '--filter', '@jiuxiao/api...', 'build'], { stdio: 'inherit' });
run(process.execPath, [pnpm, '--filter', '@jiuxiao/db', 'db:migrate'], { stdio: 'inherit', env: { ...env, DATABASE_URL: database } });
const origin = 'http://127.0.0.1:'+webPort;
const apiOrigin = 'http://127.0.0.1:'+apiPort;
const api = spawn(process.execPath, ['apps/api/dist/index.js'], { ...options, stdio: 'inherit', env: {
  ...env, JIUXIAO_R3_WORLD: r3 ? 'true' : 'false', NODE_ENV: 'test', API_HOST: '127.0.0.1', API_PORT: apiPort, AUTH_ENABLED: 'true',
  STORY_ARCHIVE_ENABLED:'true', AUTH_PUBLIC_ORIGIN: origin, AUTH_SECRET: randomBytes(32).toString('hex'), DATABASE_URL: database,
  AUTH_MAIL_FROM: 'r2@example.invalid', AUTH_MAILER: 'smtp', SMTP_URL: 'smtp://127.0.0.1:1',
  TURN_RULES_MODULE: join(root, 'apps/api/dist/services/p1-prologue-plugin.js'), JIUXIAO_PROLOGUE_V11_REVIEW: 'true',
} });
let web, journey;
const stop = () => { api.kill(); web?.kill(); journey?.kill(); };
process.once('SIGINT', stop);
process.once('SIGTERM', stop);
async function ready(url, child) {
  for (let i = 0; i < 80 && child.exitCode === null; ++i) {
    try { if ((await fetch(url, {signal: AbortSignal.timeout(500)})).ok) return; } catch {}
    await delay(125);
  }
  throw Error('Unable to start R2 host at ' + url);
}
try {
  await ready(apiOrigin + '/ready', api);
  web = spawn(process.execPath, ['node_modules/vite/bin/vite.js','--host','127.0.0.1','--port',webPort,'--strictPort'],
    { ...options, cwd: join(root,'apps/web'), stdio: 'inherit', env: { ...env, VITE_JX_R3_WORLD:r3?'1':'0', VITE_JX_TIANGUANG:'1', JIUXIAO_API_TARGET: apiOrigin } });
  await ready(origin + '/api/auth/providers', web);
  console.log((r3?'R3':'R2')+' local playtest: ' + origin + '/new?scene.tianguang=1');
  const exits=[once(api,'exit'),once(web,'exit')];
  if (verify) {
    const entry = r3 ? 'r3-world.mjs' : process.argv[4] === '--media' ? 'tianguang-media.mjs' : 'tianguang-journey.mjs';
    journey=spawn(process.execPath,['tests/e2e/'+entry,process.argv[3] || 'test-results/tianguang',origin],
      {...options,stdio:'inherit',env:{...env,PLAYWRIGHT_BROWSER_EXECUTABLE:process.env.PLAYWRIGHT_BROWSER_EXECUTABLE,
        JX_REVIEW_BASELINE:process.env.JX_REVIEW_BASELINE==='1'?'1':'0'}});
    exits.push(once(journey,'exit'));
  }
  const [code] = await Promise.race(exits);
  process.exitCode = code ?? 0;
} finally {
  stop();
  if(qa) run('docker',['stop',name]);
}
