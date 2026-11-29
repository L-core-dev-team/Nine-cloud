import { startServer, launchBrowser, openPage } from './lib/browser.mjs';

const { server, port } = await startServer();
const browser = await launchBrowser();
const { page } = await openPage(browser, `http://127.0.0.1:${port}/src/probe-tsl.html`, { width: 640, height: 360 });
await page.waitForFunction(() => window.jx, null, { timeout: 60000 });
const out = await page.evaluate(async () => {
  const stats0 = window.jx.pixels();
  window.jx.renderAt(2.0);
  await new Promise((r) => requestAnimationFrame(r));
  const stats1 = window.jx.pixels();
  const data = window.jx.canvas.toDataURL('image/png');
  return { compileMs: window.jx.compileMs, stats0, stats1, dataUrlLen: data.length, head: data.slice(0, 30) };
});
console.log(JSON.stringify(out, null, 2));
if (out.dataUrlLen < 1000) throw new Error('blank canvas');
const b64 = out.head; // only head printed
await browser.close();
server.close();
