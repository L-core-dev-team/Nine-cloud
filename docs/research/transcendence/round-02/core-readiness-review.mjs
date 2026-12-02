import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import { spawn } from 'node:child_process';
import { once } from 'node:events';
import { readFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import { setTimeout as delay } from 'node:timers/promises';

const root = resolve(process.argv[2] ?? './Nine-cloud-r02');
const source = await readFile(resolve(root, 'scripts/dev/transcendence-r02.mjs'), 'utf8');
const start = source.indexOf('async function ready(');
const end = source.indexOf('\nconst cluster =', start);
assert(start >= 0 && end > start, 'Read only the reviewed readiness helper; never run the host');
const readySource = source.slice(start, end);
assert(readySource.includes('ownedListeners.has(port)'));
// Execute only this bounded helper from the reviewed local source. No API, PG,
// migrations, fixed product port, browser or model is launched by this probe.
const guardedReady = new Function('delay', 'return (' + readySource + ')')(delay);
async function previousReady(url, child) {
  for (let n = 0; n < 160 && child.exitCode === null; n++) {
    try { if ((await fetch(url, { signal: AbortSignal.timeout(500) })).ok) return; } catch {}
    await delay(125);
  }
  throw Error('Host not ready');
}

const unrelated = createServer((_request, response) => response.end('unrelated fixture'));
unrelated.listen(0, '127.0.0.1');
await once(unrelated, 'listening');
const unrelatedUrl = 'http://127.0.0.1:' + unrelated.address().port + '/ready';
const child = spawn(process.execPath, ['-e', 'setTimeout(()=>process.exit(7),150)'], { stdio: 'ignore' });
child.ownedListeners = new Set();
const stopped = once(child, 'exit');
await previousReady(unrelatedUrl, child);
await assert.rejects(guardedReady(unrelatedUrl, child), /Host not ready/);
const [unboundExitCode] = await stopped;
await new Promise(resolve => unrelated.close(resolve));

const owned = spawn(process.execPath, ['--input-type=module', '-e', `
  import { createServer } from 'node:http';
  const server=createServer((_request,response)=>response.end('owned fixture'));
  server.listen(0,'127.0.0.1',()=>process.send({kind:'r02-owned-listener',port:server.address().port}));
  process.once('SIGINT',()=>server.close(()=>process.exit(0)));
`], { stdio: ['ignore', 'ignore', 'ignore', 'ipc'] });
owned.ownedListeners = new Set();
owned.on('message', message => { if (message.kind === 'r02-owned-listener') owned.ownedListeners.add(message.port); });
const [message] = await once(owned, 'message');
await guardedReady('http://127.0.0.1:' + message.port + '/ready', owned);
const closed = once(owned, 'exit');
owned.kill('SIGINT');
await closed;
console.log(JSON.stringify({
  priorHelperAcceptedUnrelatedServer: true,
  unboundCandidateExitCode: unboundExitCode,
  updatedHelperRejectedUnrelatedServer: true,
  updatedHelperAcceptedOwnListeningChild: true,
  randomLoopbackFixturesOnly: true,
}));
