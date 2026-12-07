import { spawn } from 'node:child_process';
import { randomBytes } from 'node:crypto';
import { readFile, realpath, stat } from 'node:fs/promises';
import { createReadStream } from 'node:fs';
import { relative, resolve, sep, extname, isAbsolute } from 'node:path';
import { createServer, request as httpRequest } from 'node:http';
import { fileURLToPath } from 'node:url';

const port = Number(process.env.N3_PLAY_PORT ?? 18974);
const apiPort = Number(process.env.N3_API_PORT ?? 18973);
if (![port, apiPort].every(value => Number.isInteger(value) && value >= 1024 && value <= 65535) || port === apiPort)
  throw Error('Select two distinct local ports');
const origin = 'http://127.0.0.1:' + port;
const root = new URL('../../', import.meta.url);
const route = process.env.JIUXIAO_NARRATIVE_N3 ?? 'fixture-n3';
if (!['fixture-omega','fixture-n3','fixture-n1r','simulated-n3h','simulated-n1r','off'].includes(route)) throw Error('N3 fixture modes only');
const database = process.env.N3_TEST_DATABASE_URL;
if (!database) throw Error('N3_TEST_DATABASE_URL is required');
const target = new URL(database);
if (!['127.0.0.1','[::1]'].includes(target.hostname) || target.pathname !== '/jiuxiao_n3_test')
  throw Error('N3 requires the dedicated local database');

const assets = new Map(await Promise.all([
  ['/', 'play.html', 'text/html'],
  ['/play.js', 'play.js', 'text/javascript'],
].map(async ([path, file, type]) => [path, [await readFile(new URL(file, import.meta.url)), type]])));

const webDist=fileURLToPath(new URL('apps/web/dist/',root));
const webTypes={'.html':'text/html; charset=utf-8','.js':'text/javascript','.css':'text/css','.svg':'image/svg+xml',
  '.png':'image/png','.webp':'image/webp','.woff2':'font/woff2','.json':'application/json','.avif':'image/avif'};
async function serveWeb(path,response) {
  const filename=path.startsWith('/game/')?'index.html':decodeURIComponent(path.slice(1));
  const base=await realpath(webDist);
  const file=await realpath(resolve(base,filename));
  const local=relative(base,file);
  if (local==='..' || local.startsWith('..'+sep) || isAbsolute(local) || !(await stat(file)).isFile()) throw Error('NOT_FOUND');
  response.writeHead(200,{'Content-Type':webTypes[extname(file)]??'application/octet-stream','Cache-Control':'no-store','X-Content-Type-Options':'nosniff'});
  createReadStream(file).on('error',()=>response.destroy()).pipe(response);
}
const server = createServer((request, response) => {
  const url = new URL(request.url ?? '/', origin);
  if (url.origin !== origin) { response.writeHead(403).end(); return; }
  const asset = url.pathname === '/ready' || url.pathname.startsWith('/api/') ? undefined : assets.get(url.pathname);
  if (asset && request.method === 'GET') {
    response.writeHead(200, { 'Content-Type': asset[1] + '; charset=utf-8', 'Cache-Control': 'no-store',
      'Content-Security-Policy': "default-src 'self'; script-src 'self'; style-src 'unsafe-inline'; base-uri 'none'; frame-ancestors 'none'" });
    response.end(asset[0]);
    return;
  }
  if (url.pathname !== '/ready' && !url.pathname.startsWith('/api/')) {
    if (route==='fixture-omega' && request.method==='GET' && /^\/(game|assets|fonts|media|tianguang)\//.test(url.pathname)) {
      void serveWeb(url.pathname,response).catch(()=>response.writeHead(404).end());
    } else response.writeHead(404).end();
    return;
  }
  const forwarded = httpRequest({ hostname: '127.0.0.1', port: apiPort, path: url.pathname + url.search,
    method: request.method, headers: { ...request.headers, host: '127.0.0.1:' + apiPort } },
  incoming => { response.writeHead(incoming.statusCode ?? 502, incoming.headers); incoming.pipe(response); });
  forwarded.on('error', () => { response.writeHead(502).end(); });
  response.on('close', () => forwarded.destroy());
  request.pipe(forwarded);
});
await new Promise((resolve, reject) => { server.once('error', reject); server.listen(port, '127.0.0.1', resolve); });
const child = spawn(process.execPath, [fileURLToPath(new URL('apps/api/dist/index.js', root))], {
  cwd: fileURLToPath(root),
  // A narrow environment keeps any production provider, auth and release configuration outside the fixture.
  env: { Path: process.env.Path ?? process.env.PATH ?? '', SystemRoot: process.env.SystemRoot,
    TEMP: process.env.TEMP, TMP: process.env.TMP, NODE_ENV: 'test', API_HOST: '127.0.0.1', API_PORT: String(apiPort),
    DATABASE_URL: database, TURN_RULES_MODULE: fileURLToPath(new URL('apps/api/dist/services/p1-prologue-plugin.js', root)),
    AUTH_ENABLED: 'true', AUTH_PUBLIC_ORIGIN: origin, AUTH_SECRET: process.env.N3_SESSION_SECRET ?? randomBytes(32).toString('hex'),
    AUTH_MAILER: 'smtp', AUTH_MAIL_FROM: 'n3-fixture@example.invalid', SMTP_URL: 'smtp://127.0.0.1:1',
    JIUXIAO_OMEGA_OPERATION:process.env.JIUXIAO_OMEGA_OPERATION, JIUXIAO_NARRATIVE_N3: route, JIUXIAO_N3_DRAFT_PROTOCOL: process.env.JIUXIAO_N3_DRAFT_PROTOCOL,
    JIUXIAO_N3_DISABLE_STRATEGIES: process.env.JIUXIAO_N3_DISABLE_STRATEGIES,
  }, stdio: 'inherit', windowsHide: true,
});
child.on('error', error => { server.close(); console.error(error.message); process.exitCode = 1; });
child.on('exit', code => { server.close(); process.exitCode = code ?? 0; });
function stop() { child.kill(); server.close(); }
process.once('SIGINT', stop);
process.once('SIGTERM', stop);
console.log(origin + ' ' + route);

process.on('message', value => { if (value === 'stop') { process.disconnect?.(); stop(); } });
