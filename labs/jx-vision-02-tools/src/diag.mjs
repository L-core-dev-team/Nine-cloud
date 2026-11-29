import { startServer, launchBrowser } from './lib/browser.mjs';
import { chromium } from 'playwright-core';

const { server, port } = await startServer();
const browser = await launchBrowser();
const context = await browser.newContext({ viewport: { width: 640, height: 360 } });
const page = await context.newPage();
page.on('console', (m) => console.log('[console]', m.type(), m.text()));
page.on('pageerror', (e) => console.log('[pageerror]', e.message, e.stack?.split('\n')[1]));
page.on('requestfailed', (r) => console.log('[reqfail]', r.url(), r.failure()?.errorText));
page.on('response', (r) => { if (r.status() >= 400) console.log('[http]', r.status(), r.url()); });
await page.goto(`http://127.0.0.1:${port}/src/probe-tsl.html`, { waitUntil: 'load' });
await page.waitForTimeout(8000);
console.log('jx type:', await page.evaluate(() => typeof window.jx));
console.log('errors:', await page.evaluate(() => window.__errs || null));
await browser.close();
server.close();
