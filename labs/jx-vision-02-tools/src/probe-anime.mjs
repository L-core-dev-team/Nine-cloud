import { startServer, launchBrowser } from './lib/browser.mjs';

const { server, port } = await startServer();
const base = `http://127.0.0.1:${port}`;
const browser = await launchBrowser();
const page = await browser.newPage({ viewport: { width: 640, height: 360 } });
page.on('pageerror', (e) => console.log('PAGEERROR', e.message));
await page.goto(`${base}/src/probe-anime.html`, { waitUntil: 'load' });
await page.waitForFunction(() => window.jxProbe, null, { timeout: 15000 });
const r = await page.evaluate(() => window.jxProbe);
console.log(JSON.stringify(r, null, 2));
await browser.close();
server.close();
